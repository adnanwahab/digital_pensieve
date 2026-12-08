import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three-r186/three.webgpu.min.js';
import {catalog,loadMode} from '../public/particle-compute-atlas/registry.js';
import {ThreeAtlasRenderer,PARTICLE_STRIDE,FIELD_BYTES,particleFunctionSource,fieldFunctionSource,cameraState} from '../public/particle-universe/three-renderer.js';

function fakeView({count=4096,field=false,frame=0}={}){
 const events=[],gpu=new Map(),canvas={width:800,height:500,getBoundingClientRect(){return {width:800,height:500};}};
 const device={queue:{submit(commands){events.push(['submit',commands]);},async onSubmittedWorkDone(){events.push(['drained']);}},createCommandEncoder(){const ops=[];return {copyBufferToBuffer(...args){ops.push(args);events.push(['copy',...args]);},finish(){return ops;}};},destroy(){throw Error('A renderer must never destroy the engine device');}};
 const engine={device,n:count,frame,time:1,camera:[1.6,1,0,0],controls:[1,2,3,4,5,6,7,8],mode:{id:'test-mode',dimension:2,...(field?{fieldStyle:'test'}:{})},particles:[{size:count*48,name:'A'},{size:count*48,name:'B'}],fields:[{size:FIELD_BYTES,name:'field A'},{size:FIELD_BYTES,name:'field B'}]};
 const view=new ThreeAtlasRenderer(engine,canvas);
 view.renderer={backend:{isWebGPUBackend:true,device,get(attribute){return gpu.get(attribute)||{};},destroyAttribute(attribute){events.push(['destroy-storage',attribute]);gpu.delete(attribute);}},render(scene){for(const object of scene.children)for(const attribute of Object.values(object.geometry?.attributes||{}))if(attribute.isStorageBufferAttribute&&!gpu.has(attribute))gpu.set(attribute,{buffer:{size:attribute.array.byteLength,name:attribute.name}});events.push(['draw']);},setPixelRatio(){},setSize(){},dispose(){events.push(['dispose-renderer']);}};
 return {view,engine,events,gpu};
}

test('Three view uses the full GPU particle record and current ping-pong parity',()=>{
 for(const n of [4096,16384,32768,65536])for(const frame of [0,1]){
  const {view,engine,events}=fakeView({count:n,frame});assert.equal(view.render(),true);
  const copy=events.find(e=>e[0]==='copy');assert.equal(copy[1],engine.particles[frame]);assert.equal(copy[2],0);assert.equal(copy[4],0);assert.equal(copy[5],n*48);
  assert.equal(PARTICLE_STRIDE,48);assert.equal(view.particleAttribute.count,n*3);assert.equal(view.particleAttribute.itemSize,4);
  assert.ok(view.particleAttribute.array.every(x=>x===0),'CPU storage remains a zero allocation; state arrives by GPU copy');
  assert.deepEqual(events.slice(-3).map(e=>e[0]),['copy','submit','draw']);assert.equal(view.copiedBytes,n*48);
 }
});

test('Three draws persistent field state from the same compute frame without flipping Y',()=>{
 const {view,engine,events}=fakeView({field:true,frame:1});view.render();
 const copies=events.filter(e=>e[0]==='copy');assert.equal(copies.length,2);assert.equal(copies[1][1],engine.fields[1]);assert.equal(copies[1][5],128*128*16);assert.equal(view.copiedBytes,engine.n*48+FIELD_BYTES);
 assert.equal(view.fieldAttribute.count,128*128);
 const plane=view.scene.children.find(x=>x.renderOrder===-10);assert.ok(plane.isMesh);assert.equal(plane.geometry.parameters.width,2);assert.equal(plane.geometry.parameters.height,2);
});

test('switching count or mode releases old Three storage and keeps compute buffers',async()=>{
 const {view,engine,gpu,events}=fakeView({field:true});view.render();assert.equal(gpu.size,2);
 const originalParticles=[...engine.particles];const oldParticleStorage=view.particleGPUBuffer;
 engine.n=16384;engine.particles=[{size:16384*48},{size:16384*48}];engine.mode={id:'another-mode',dimension:3};view.render();
 assert.equal(gpu.size,1,'only current particle storage remains');assert.notEqual(view.particleGPUBuffer,oldParticleStorage);assert.equal(view.scene.children.length,1);assert.equal(events.filter(e=>e[0]==='destroy-storage').length,2);
 assert.equal(originalParticles[0].size,4096*48);assert.equal(engine.particles[0].size,16384*48);
 await view.dispose();assert.equal(gpu.size,0);assert.equal(engine.device,view.engine.device);assert.ok(events.some(e=>e[0]==='dispose-renderer'));await view.dispose();
 assert.throws(()=>view.render(),/disposed/);
});

test('missing or undersized compute state fails before a GPU submission',()=>{
 const {view,engine,events}=fakeView();engine.particles[0].size=4;
 assert.throws(()=>view.render(),/missing or too small/);assert.equal(events.filter(e=>e[0]==='submit').length,0);
 const second=fakeView({field:true});second.engine.fields[0].size=4;
 assert.throws(()=>second.view.render(),/field buffer is missing or too small/);assert.equal(second.events.filter(e=>e[0]==='submit').length,0);
});

test('all existing semantic particle colors, accretion sizes and field colors adapt to Three node functions',async()=>{
 for(const {id} of catalog){const mode=await loadMode(id);
  for(const kind of ['color','size']){const source=particleFunctionSource(mode,kind);assert.match(source,/fn universe(?:Color|Size)\(/);assert.doesNotMatch(source,/\bme\.(?:pos|vel|aux)\b/);assert.doesNotMatch(source,/\bp\.(?:controls|extra|count|time|camera)\b/);assert.equal(typeof THREE.TSL.wgslFn(source),'function');}
  if(mode.fieldStyle){const source=fieldFunctionSource(mode);assert.match(source,/fn universeFieldColor/);assert.doesNotMatch(source,/\bf\b/);assert.equal(typeof THREE.TSL.wgslFn(source),'function');}
 }
 const planet=await loadMode('planet-formation');assert.match(particleFunctionSource(planet,'size'),/particleAttributes\.w/);
 const consensus=await loadMode('social-consensus');assert.match(particleFunctionSource(consensus,'color'),/particleAttributes\.x/);
});

test('custom node helpers preserve live control uniforms and reject unsupported signatures',()=>{
 const mode={id:'custom',color:'fn color(me:Particle)->vec4f{return vec4f(me.pos.xyz*p.controls.x,p.time/f32(p.count));}',fieldColor:'fn fieldColor(f:vec4f)->vec4f{return f*p.extra.x;}'};
 assert.match(particleFunctionSource(mode),/particlePosition\.xyz\*knobs\.x/);assert.match(particleFunctionSource(mode),/clock\/f32\(particleCount\)/);assert.match(fieldFunctionSource(mode),/sampleValue\*extras\.x/);
 assert.throws(()=>particleFunctionSource({id:'bad',color:'a malformed shader'}),/unsupported Three.js color/);
 assert.throws(()=>fieldFunctionSource({id:'bad',fieldColor:'a malformed shader'}),/unsupported Three.js field-color/);
});

test('orthographic orbit camera numerically matches the compute engine projection',()=>{
 const positions=[[.4,-.2,.3],[-.65,.6,-.4],[0,0,0]];
 for(const aspect of [.6,1,1.8])for(const yaw of [0,.4,-1.2])for(const pitch of [0,.3,-.7]){
  const zoom=1.3,state=cameraState([aspect,zoom,yaw,pitch]);const camera=new THREE.OrthographicCamera(-state.halfWidth,state.halfWidth,state.halfHeight,-state.halfHeight,.01,20);camera.zoom=zoom;camera.position.set(...state.position);camera.up.set(...state.up);camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  for(const [x,y,z] of positions){const rotatedX=x*Math.cos(yaw)+z*Math.sin(yaw),rotatedZ=-x*Math.sin(yaw)+z*Math.cos(yaw),rotatedY=y*Math.cos(pitch)-rotatedZ*Math.sin(pitch);const p=new THREE.Vector3(x,y,z).project(camera);assert.ok(Math.abs(p.x-rotatedX/Math.max(1,aspect)*zoom)<1e-10);assert.ok(Math.abs(p.y-rotatedY*Math.min(1,aspect)*zoom)<1e-10);}
 }
 assert.equal(cameraState([NaN,-2,NaN,NaN],2).aspect,2);assert.equal(cameraState([1,-2]).zoom,1);
});
