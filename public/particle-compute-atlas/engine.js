import {initialState} from './registry.js';
import {COMMON,CLEAR,binShader,fieldShader,particleShader,renderShader,fieldRenderShader,STATS} from './shaders.js';
export class AtlasEngine {
 constructor(canvas,{onError=console.error}={}){this.canvas=canvas;this.onError=onError;this.cache=new Map();this.diagnostics=[];this.buffers=[];this.frame=0;this.time=0;this.camera=[1,1,0,0];this.pointer=[0,0,0,0];this.disposed=false;this.repairs=0;}
 async init(){
  if(!navigator.gpu)throw Error('WebGPU is unavailable. Open this HTTPS exhibit in a WebGPU-capable browser. No CPU simulation is being presented as GPU compute.');
  this.adapter=await navigator.gpu.requestAdapter();if(!this.adapter)throw Error('No WebGPU adapter is available.');
  const features=this.adapter.features.has('timestamp-query')?['timestamp-query']:[];
  this.device=await this.adapter.requestDevice({requiredFeatures:features});this.info=this.adapter.info;
  this.device.addEventListener('uncapturederror',e=>{this.diagnostics.push({type:'error',message:e.error.message});this.onError(e.error);});
  this.device.lost.then(info=>{if(this.disposed)return;this.lost=true;this.onError(Error('GPU device lost: '+info.message+'. Use Recover GPU to reconnect.'));});
  this.context=this.canvas.getContext('webgpu');if(!this.context)throw Error('WebGPU canvas unavailable.');this.format=navigator.gpu.getPreferredCanvasFormat();
  const device=this.device,C=GPUShaderStage.COMPUTE;
  this.layout=device.createBindGroupLayout({entries:Array.from({length:9},(_,binding)=>({binding,visibility:C,buffer:{type:binding===0?'uniform':[1,5,8].includes(binding)?'read-only-storage':'storage'}}))});
  this.pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[this.layout]});
  this.renderLayout=device.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:'uniform'}},{binding:1,visibility:GPUShaderStage.VERTEX,buffer:{type:'read-only-storage'}},{binding:2,visibility:GPUShaderStage.FRAGMENT,buffer:{type:'read-only-storage'}}]});
  this.clear=await this.compute(CLEAR,'clear bins and deposits');
  this.statPipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module:await this.shader(STATS,'GPU statistics'),entryPoint:'main'}});
  if(features.length){this.queries=device.createQuerySet({type:'timestamp',count:2});this.queryBuffer=device.createBuffer({size:16,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC});}
  this.resize();return this;
 }
 async shader(code,label){const module=this.device.createShaderModule({code,label});const info=await module.getCompilationInfo();this.diagnostics.push(...info.messages.map(m=>({label,type:m.type,line:m.lineNum,message:m.message})));const errors=info.messages.filter(m=>m.type==='error');if(errors.length)throw Error(label+': '+errors.map(e=>`line ${e.lineNum} ${e.message}`).join('; '));return module;}
 async compute(code,label){return this.device.createComputePipelineAsync({label,layout:this.pipelineLayout,compute:{module:await this.shader(code,label),entryPoint:'main'}});}
 async renderPipeline(mode,field=false){const module=await this.shader(field?fieldRenderShader(mode):renderShader(mode),mode.id+(field?' field display':' particle display'));return this.device.createRenderPipelineAsync({layout:this.device.createPipelineLayout({bindGroupLayouts:[this.renderLayout]}),vertex:{module,entryPoint:'vs'},fragment:{module,entryPoint:'fs',targets:[{format:this.format,...(field?{}:{blend:{color:{srcFactor:'one',dstFactor:mode.blend==='alpha'?'one-minus-src-alpha':'one',operation:'add'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha',operation:'add'}}})}]},primitive:{topology:'triangle-list'}});}
 async compile(mode){if(this.cache.has(mode.id)){const hit=this.cache.get(mode.id);this.cache.delete(mode.id);this.cache.set(mode.id,hit);return hit;}const promise=(async()=>({bin:await this.compute(binShader(mode),mode.id+' deposition'),field:await this.compute(fieldShader(mode),mode.id+' field'),particle:await this.compute(particleShader(mode),mode.id+' update'),render:await this.renderPipeline(mode),fieldRender:mode.fieldStyle?await this.renderPipeline(mode,true):null}))();this.cache.set(mode.id,promise);while(this.cache.size>64)this.cache.delete(this.cache.keys().next().value);try{return await promise;}catch(e){this.cache.delete(mode.id);throw e;}}
 buffer(size,usage,label){const b=this.device.createBuffer({size,usage,label});this.buffers.push(b);return b;}
 group(layout,buffers){return this.device.createBindGroup({layout,entries:buffers.map((buffer,binding)=>({binding,resource:{buffer}}))});}
 async setMode(mode,n,seed,controls,targets){
  const pipelines=await this.compile(mode);while(this.reading)await new Promise(r=>setTimeout(r,5));await this.device.queue.onSubmittedWorkDone();this.releaseBuffers();this.mode=mode;this.n=n;this.controls=[...controls];this.seed=seed;this.pipelines=pipelines;
  const U=GPUBufferUsage,S=U.STORAGE|U.COPY_DST|U.COPY_SRC;
  this.uniform=this.buffer(80,U.UNIFORM|U.COPY_DST,'parameters');this.particles=[this.buffer(n*48,S,'particles A'),this.buffer(n*48,S,'particles B')];
  this.counts=this.buffer(4096*4,S,'64² cell counts');this.slots=this.buffer(4096*32*4,S,'bounded neighbor indices');
  this.fields=[this.buffer(16384*16,S,'field A'),this.buffer(16384*16,S,'field B')];this.deposits=this.buffer(16640*16,S,'atomic field and mass deposits');this.targets=this.buffer(n*16,S,'target points');
  this.statsBuffer=this.buffer(256,S,'GPU reductions');this.statsRead=this.buffer(256,U.MAP_READ|U.COPY_DST,'statistics readback');
  if(this.queries)this.timeRead=this.buffer(16,U.MAP_READ|U.COPY_DST,'timestamp readback');
  this.groups=[0,1].map(i=>this.group(this.layout,[this.uniform,this.particles[i],this.particles[1-i],this.counts,this.slots,this.fields[i],this.fields[1-i],this.deposits,this.targets]));
  this.renderGroups=[0,1].map(i=>this.group(this.renderLayout,[this.uniform,this.particles[i],this.fields[i]]));
  this.statGroups=[0,1].map(i=>this.group(this.statPipeline.getBindGroupLayout(0),[this.particles[i],this.statsBuffer,this.counts,this.deposits]));
  this.camera[2]=mode.dimension===3?.12:0;this.camera[3]=mode.dimension===3?.12:0;this.reset(seed,controls,targets);this.resize();
 }
 reset(seed=this.seed,controls=this.controls,targets){this.seed=seed;this.controls=[...controls];const state=initialState(this.mode,this.n,seed,controls);for(const b of this.particles)this.device.queue.writeBuffer(b,0,state.data);for(const b of this.fields)this.device.queue.writeBuffer(b,0,state.field);if(targets)this.setTargets(targets);this.device.queue.writeBuffer(this.deposits,16639*16+4,new Uint32Array([0]));this.frame=0;this.time=0;this.lastStats=null;this.repairs=0;}
 setTargets(targets){this.device.queue.writeBuffer(this.targets,0,targets);}
 writeUniform(dt){const b=new ArrayBuffer(80),f=new Float32Array(b),u=new Uint32Array(b);f[0]=dt;f[1]=this.time;u[2]=this.n;u[3]=this.frame;f.set(this.controls,4);f.set(this.pointer,12);f.set(this.camera,16);this.device.queue.writeBuffer(this.uniform,0,b);}
 pass(encoder,pipeline,group,n,timing=null){const cp=encoder.beginComputePass(timing&&this.queries?{timestampWrites:{querySet:this.queries,...(timing==='start'?{beginningOfPassWriteIndex:0}:{endOfPassWriteIndex:1})}}:{});cp.setPipeline(pipeline);cp.setBindGroup(0,group);cp.dispatchWorkgroups(Math.ceil(n/64));cp.end();}
 step(dt=1/60,render=true){if(this.lost||!this.mode)return;dt=Math.min(1/30,Math.max(0,dt));this.writeUniform(dt);const e=this.device.createCommandEncoder();if(dt>0){const g=this.groups[this.frame%2];this.pass(e,this.clear,g,16640,'start');this.pass(e,this.pipelines.bin,g,this.n);this.pass(e,this.pipelines.field,g,16384);this.pass(e,this.pipelines.particle,g,this.n,'end');if(this.queries)e.resolveQuerySet(this.queries,0,2,this.queryBuffer,0);this.frame++;this.time+=dt;}
 if(render)this.render(e);this.device.queue.submit([e.finish()]);}
 render(e){const pass=e.beginRenderPass({colorAttachments:[{view:this.context.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',clearValue:{r:.009,g:.018,b:.038,a:1}}]});const g=this.renderGroups[this.frame%2];pass.setBindGroup(0,g);if(this.pipelines.fieldRender){pass.setPipeline(this.pipelines.fieldRender);pass.draw(6);}pass.setPipeline(this.pipelines.render);pass.draw(6,this.n);pass.end();}
 async stats(){while(this.reading)await new Promise(r=>setTimeout(r,5));if(!this.mode)return this.lastStats;this.reading=true;const generation=this.particles[0];try{
  const e=this.device.createCommandEncoder();e.clearBuffer(this.statsBuffer);this.pass(e,this.statPipeline,this.statGroups[this.frame%2],this.n);e.copyBufferToBuffer(this.statsBuffer,0,this.statsRead,0,256);if(this.queries&&this.frame>0)e.copyBufferToBuffer(this.queryBuffer,0,this.timeRead,0,16);this.device.queue.submit([e.finish()]);await this.statsRead.mapAsync(GPUMapMode.READ);const a=new Uint32Array(this.statsRead.getMappedRange().slice(0));this.statsRead.unmap();let gpuMs=null;if(this.queries&&this.frame>0){await this.timeRead.mapAsync(GPUMapMode.READ);const q=new BigUint64Array(this.timeRead.getMappedRange().slice(0));this.timeRead.unmap();gpuMs=Number(q[1]-q[0])/1e6;}
  if(generation!==this.particles[0])return null;this.lastStats={active:a[0],mass:a[1]/256,speed:a[2]/1024/this.n,repairs:a[3],species:Array.from(a.slice(4,12)),histogram:Array.from(a.slice(20,40)),state:a[12]/128/this.n-2,energy:a[13]/1024/this.n,trait:a[14]/1024/this.n,maxBin:a[15],overflow:a[16],gpuMs,frame:this.frame,time:this.time};return this.lastStats;
 }finally{this.reading=false;}}
 async snapshotField(){await this.device.queue.onSubmittedWorkDone();const b=this.device.createBuffer({size:16384*16,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});const e=this.device.createCommandEncoder();e.copyBufferToBuffer(this.fields[this.frame%2],0,b,0,16384*16);this.device.queue.submit([e.finish()]);await b.mapAsync(GPUMapMode.READ);const data=new Float32Array(b.getMappedRange().slice(0));b.unmap();b.destroy();return data;}
 async snapshot(){await this.device.queue.onSubmittedWorkDone();const b=this.device.createBuffer({size:this.n*48,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});const e=this.device.createCommandEncoder();e.copyBufferToBuffer(this.particles[this.frame%2],0,b,0,this.n*48);this.device.queue.submit([e.finish()]);await b.mapAsync(GPUMapMode.READ);const data=new Float32Array(b.getMappedRange().slice(0));b.unmap();b.destroy();return data;}
 resize(){const r=this.canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);this.canvas.width=Math.max(1,Math.round(r.width*dpr));this.canvas.height=Math.max(1,Math.round(r.height*dpr));this.camera[0]=r.width/Math.max(1,r.height);if(this.context)this.context.configure({device:this.device,format:this.format,alphaMode:'opaque',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});}
 async pixels(canvas=this.canvas){
  if(canvas===this.canvas)this.step(0,true);
  const width=canvas.width,height=canvas.height,row=Math.ceil(width*4/256)*256,context=canvas.getContext('webgpu');
  const buffer=this.device.createBuffer({size:row*height,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  const encoder=this.device.createCommandEncoder();encoder.copyTextureToBuffer({texture:context.getCurrentTexture()},{buffer,bytesPerRow:row,rowsPerImage:height},{width,height});this.device.queue.submit([encoder.finish()]);await buffer.mapAsync(GPUMapMode.READ);
  const raw=new Uint8Array(buffer.getMappedRange()),data=new Uint8ClampedArray(width*height*4);const bgra=(context.getConfiguration?.()?.format||this.format).startsWith('bgra');
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const a=y*row+x*4,b=(y*width+x)*4;data[b]=raw[a+(bgra?2:0)];data[b+1]=raw[a+1];data[b+2]=raw[a+(bgra?0:2)];data[b+3]=255;}
  buffer.unmap();buffer.destroy();return {width,height,data};
 }
 async screenshot(canvas=this.canvas){const pixels=await this.pixels(canvas),copy=document.createElement('canvas');copy.width=pixels.width;copy.height=pixels.height;copy.getContext('2d').putImageData(new ImageData(pixels.data,pixels.width,pixels.height),0,0);return new Promise(resolve=>copy.toBlob(resolve,'image/png'));}

 releaseBuffers(){for(const b of this.buffers)b.destroy();this.buffers=[];}
 async dispose(){this.disposed=true;try{await this.device?.queue.onSubmittedWorkDone();}catch{}this.releaseBuffers();this.queries?.destroy();this.queryBuffer?.destroy();this.cache.clear();this.context?.unconfigure();this.device?.destroy();}
}
