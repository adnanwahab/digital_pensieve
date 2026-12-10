(() => {
"use strict";
const $ = id => document.getElementById(id);
const viewport = $("viewport");
const background = $("environment");
let particleCanvas = $("particles");
const graphCanvas = $("history");
const bg = background.getContext("2d");
const graph = graphCanvas.getContext("2d");
const countSelect = $("particleCount");
const sliderNames = ["magnet", "direction", "fuel", "permeability", "flow", "noise"];
const descriptions = [
  "Unbiased wandering with stochastic kicks. Illustrative, not a calibrated Brownian-dynamics solver.",
  "One external directional field guides the population. Real magnetic microrobot behavior depends on material, device shape and medium.",
  "Agents are biased toward a target coordinate. The sensing and guidance are abstractions, not demonstrated autonomous cognition.",
  "Synthetic circulating flow about the target. This is a mathematical behavior study, not a biomedical mechanism.",
  "Two programmable response groups head toward separate field centers. Individual-to-individual communication is not simulated.",
  "FICTIONAL FUTURE: idealized autonomous tissue repair. No such general-purpose repair swarm is clinically established."
];
const state = {
  magnet: 0.62, direction: 0, fuel: 0.60, permeability: 0.32, flow: 0.25, noise: 0.48,
  count: 250000, actual: 0, program: 1, barriers: true, trails: false,
  speculative: false, targetX: 0.84, targetY: 0.50, running: true, seconds: 0
};
const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (reducedMotion) state.running = false;
let width = 900, height = 540, pixelRatio = 1;
let gpu = null, backend = "starting", cpu = null, cpuCtx = null;
let redraw = true, frame = 0, previous = performance.now(), fpsSum = 0, fpsFrames = 0;
let history = [], seed = 42, lastError = "";
let initialized = false;
const zeros = new Uint32Array(4);
function formatted(n) { return Math.round(n).toLocaleString("en-US"); }
function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
function status(s) { $("status").textContent = s; }
function toast(s) { $("toast").textContent = s; }
function rng(seedValue) {
  let a = seedValue >>> 0;
  return () => {
    a += 0x6D2B79F5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeAgents(n) {
  const r = rng(seed++);
  const values = new Float32Array(n * 8);
  for (let i = 0; i < n; i++) {
    const p = i * 8;
    values[p] = r() < 0.85 ? 0.018 + r() * 0.27 : 0.31 + r() * 0.40;
    values[p + 1] = 0.022 + r() * 0.956;
    values[p + 2] = (r() - 0.5) * 0.0016;
    values[p + 3] = (r() - 0.5) * 0.0016;
    values[p + 4] = r();
    values[p + 5] = r();
    values[p + 6] = 1; // cargo indicates whether a target proximity event has occurred
    values[p + 7] = 0;
  }
  return values;
}
function resetMetrics() {
  $("near").textContent = "—";
  $("crossed").textContent = "—";
  $("delivered").textContent = "—";
  history = [];
  drawHistory();
}
function updateCountLabel() {
  $("activeCount").textContent = formatted(state.actual) + " active agents";
  $("capacityNote").textContent = backend === "webgpu"
    ? "GPU compute + GPU point rendering; 2,000,000 agents uses substantial memory and work per frame."
    : "CPU fallback: actually simulating " + formatted(state.actual) + " agents (not the selected millions).";
}
function updateScience() {
  $("grounded").classList.toggle("selected", !state.speculative);
  $("future").classList.toggle("selected", state.speculative);
  $("grounded").setAttribute("aria-pressed", String(!state.speculative));
  $("future").setAttribute("aria-pressed", String(state.speculative));
  $("modeBadge").textContent = state.speculative ? "Speculative future" : "Research-inspired";
  $("modeBadge").className = "tag " + (state.speculative ? "future" : "live");
  const futureOption = $("program").querySelector('option[value="5"]');
  futureOption.disabled = !state.speculative;
  if (!state.speculative && state.program === 5) {
    state.program = 1;
    $("program").value = "1";
  }
  $("evidenceNote").textContent = state.speculative
    ? "What-if modeling: autonomous repair and arbitrary collective coordination are not established capabilities."
    : "Real research mechanisms; the simulation's movements and percentages are invented illustrative behavior.";
  $("scienceTitle").textContent = state.speculative ? "FUTURE CONCEPT — NOT DEMONSTRATED IN PATIENTS" : "RESEARCH-INSPIRED PRINCIPLES";
  $("scienceText").textContent = state.speculative
    ? "Real experiments explore magnetic actuation, chemically driven motion and barrier penetration. Programmable general-purpose diagnostic-and-repair swarms do not exist as proven clinical technology. This mode is imaginative, not predictive."
    : "Experimental papers demonstrate specific microrobot and nanomotor mechanisms, primarily in controlled systems or animal models. Our particle forces, membrane response and delivery encounters are simplified animations, not laboratory or clinical predictions.";
  $("programNote").textContent = descriptions[state.program];
  redraw = true;
}
function syncUI() {
  sliderNames.forEach(name => {
    const v = state[name];
    const el = $(name);
    if (name === "direction") {
      el.value = String(Math.round(v));
      $(name + "Val").textContent = Math.round(v) + "°";
    } else if (name === "flow") {
      el.value = String(Math.round(v * 100));
      $(name + "Val").textContent = Math.round(v * 100) + "%";
    } else {
      el.value = String(Math.round(v * 100));
      $(name + "Val").textContent = Math.round(v * 100) + "%";
    }
  });
  $("program").value = String(state.program);
  $("play").textContent = state.running ? "Ⅱ Pause simulation" : "▶ Resume simulation";
  $("barriers").textContent = state.barriers ? "Membranes: on" : "Membranes: off";
  $("barriers").classList.toggle("selected", state.barriers);
  $("barriers").setAttribute("aria-pressed", String(state.barriers));
  $("trails").textContent = state.trails ? "Trails: on" : "Trails: off";
  $("trails").classList.toggle("selected", state.trails);
  $("trails").setAttribute("aria-pressed", String(state.trails));
  $("targetPosition").textContent = "Target " + Math.round(state.targetX * 100) + "%, " + Math.round(state.targetY * 100) + "%";
  updateScience();
  drawEnvironment();
}
function resize() {
  const r = viewport.getBoundingClientRect();
  const w = Math.max(260, Math.round(r.width));
  const h = Math.max(220, Math.round(r.height));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (w === width && h === height && dpr === pixelRatio && initialized) return;
  width = w; height = h; pixelRatio = dpr;
  for (const canvas of [background, particleCanvas]) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  bg.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (cpuCtx) cpuCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawEnvironment();
  redraw = true;
}
function membraneX(index, y) {
  return (index === 0 ? 0.35 : 0.65) +
    (index === 0 ? 0.017 * Math.sin(y * 13 + state.seconds * 0.22)
                 : 0.014 * Math.sin(y * 10 - state.seconds * 0.19));
}
function drawEnvironment() {
  if (!width || !height) return;
  bg.clearRect(0, 0, width, height);
  const grd = bg.createLinearGradient(0, 0, width, height);
  grd.addColorStop(0, "#071723"); grd.addColorStop(0.6, "#10253b"); grd.addColorStop(1, "#071d2a");
  bg.fillStyle = grd; bg.fillRect(0, 0, width, height);
  bg.fillStyle = "rgba(55,132,142,.045)";
  bg.fillRect(0, 0, width * 0.35, height);
  bg.fillStyle = "rgba(167,94,162,.045)";
  bg.fillRect(width * 0.35, 0, width * 0.30, height);
  bg.fillStyle = "rgba(206,163,92,.06)";
  bg.fillRect(width * 0.65, 0, width * 0.35, height);
  bg.strokeStyle = "rgba(83,167,179,.11)";
  bg.lineWidth = 1;
  for (let x = 0; x < width; x += 40) {bg.beginPath();bg.moveTo(x,0);bg.lineTo(x,height);bg.stroke();}
  for (let y = 0; y < height; y += 40) {bg.beginPath();bg.moveTo(0,y);bg.lineTo(width,y);bg.stroke();}
  const targetX = state.targetX * width, targetY = state.targetY * height;
  const size = Math.min(width,height);
  const halo = bg.createRadialGradient(targetX,targetY,0,targetX,targetY,size*.21);
  halo.addColorStop(0,"rgba(237,193,91,.23)");
  halo.addColorStop(0.42,"rgba(234,172,65,.09)");
  halo.addColorStop(1,"rgba(234,172,65,0)");
  bg.fillStyle = halo;bg.beginPath();bg.arc(targetX,targetY,size*.21,0,Math.PI*2);bg.fill();
  bg.strokeStyle = "#eac17c";bg.lineWidth = 1.8;
  bg.setLineDash([6,5]);bg.beginPath();bg.arc(targetX,targetY,0.065*size,0,Math.PI*2);bg.stroke();bg.setLineDash([]);
  bg.fillStyle = "#ffdb99";bg.beginPath();bg.arc(targetX,targetY,3.5,0,Math.PI*2);bg.fill();
  bg.font = "11px system-ui";bg.fillStyle = "#edcf9c";
  bg.fillText("TARGET REGION",clamp(targetX+12,12,width-125),clamp(targetY-12,22,height-18));
  if(state.barriers){
    [0,1].forEach(index => {
      const poreY = index === 0 ? 0.33 : 0.67;
      const poreR = .035 + state.permeability * .055;
      bg.lineWidth = Math.max(7, width*.011);
      bg.strokeStyle = index === 0 ? "rgba(91,170,199,.8)" : "rgba(142,121,194,.78)";
      bg.shadowBlur = 12;bg.shadowColor = index === 0 ? "#4aa8bb" : "#746cc0";
      for (const [start,end] of [[0,poreY-poreR],[poreY+poreR,1]]) {
        bg.beginPath();
        for(let y=Math.max(0,start);y<=Math.min(1,end)+.004;y+=.006) {
          const x=membraneX(index,y)*width;
          if(y===Math.max(0,start))bg.moveTo(x,y*height);else bg.lineTo(x,y*height);
        }
        bg.stroke();
      }
      bg.shadowBlur=0;
      bg.strokeStyle=index===0?"rgba(100,235,240,.4)":"rgba(187,170,244,.45)";
      bg.lineWidth=1.2;
      const cx=membraneX(index,poreY)*width, cy=poreY*height;
      bg.beginPath();bg.arc(cx,cy,9,0,Math.PI*2);bg.stroke();
    });
  }
  bg.fillStyle="#8bb8cc";bg.font="bold 11px system-ui";
  bg.fillText("SOURCE FLUID",12,height-19);
  bg.fillText("TISSUE INTERFACE",width*.37,height-19);
  const angle = state.direction*Math.PI/180, ax=width*.50,ay=height*.12;
  const reach=35+state.magnet*38;
  const tx=ax+Math.cos(angle)*reach,ty=ay+Math.sin(angle)*reach;
  bg.strokeStyle="#69e7de";bg.fillStyle="#69e7de";bg.lineWidth=2;
  bg.beginPath();bg.moveTo(ax,ay);bg.lineTo(tx,ty);bg.stroke();
  const head=Math.atan2(ty-ay,tx-ax);
  bg.beginPath();bg.moveTo(tx,ty);bg.lineTo(tx-11*Math.cos(head-.5),ty-11*Math.sin(head-.5));bg.lineTo(tx-11*Math.cos(head+.5),ty-11*Math.sin(head+.5));bg.closePath();bg.fill();
  bg.font="10px system-ui";bg.fillText("B FIELD",clamp(ax+9,8,width-70),Math.max(14,ay-15));
}
function addHistory(nearCount) {
  if (!state.actual) return;
  history.push(clamp(nearCount / state.actual * 100,0,100));
  if(history.length>100)history.shift();
  drawHistory();
}
function drawHistory(){
  const w=graphCanvas.width,h=graphCanvas.height;
  graph.clearRect(0,0,w,h);
  graph.fillStyle="#091d2d";graph.fillRect(0,0,w,h);
  graph.strokeStyle="#2c5163";graph.lineWidth=1;
  for(let i=1;i<=3;i++){graph.beginPath();graph.moveTo(0,i*h/4);graph.lineTo(w,i*h/4);graph.stroke();}
  if(history.length<2)return;
  const max=Math.max(10,Math.ceil(Math.max(...history)/10)*10);
  graph.beginPath();
  graph.lineWidth=3;graph.strokeStyle="#6ae4d5";
  history.forEach((value,i)=>{
    const x=i/(Math.max(99,history.length-1))*(w-16)+6;
    const y=h-10-(value/max)*(h-23);
    if(i===0)graph.moveTo(x,y);else graph.lineTo(x,y);
  });
  graph.stroke();
  graph.fillStyle="#b9e4e5";graph.font="12px system-ui";
  graph.fillText(history[history.length-1].toFixed(2)+"% near target",12,17);
}
function displayCounts(near, across, encounters) {
  near=Math.min(state.actual,Math.round(near));
  across=Math.min(state.actual,Math.round(across));
  encounters=Math.min(state.actual,Math.round(encounters));
  $("near").textContent=formatted(near);
  $("crossed").textContent=formatted(across);
  $("delivered").textContent=formatted(encounters);
  addHistory(near);
}
function makeCpu(reason) {
  backend="cpu";
  gpu=null;
  const clone=particleCanvas.cloneNode(false);
  particleCanvas.replaceWith(clone);particleCanvas=clone;
  particleCanvas.width=Math.round(width*pixelRatio);
  particleCanvas.height=Math.round(height*pixelRatio);
  cpuCtx=particleCanvas.getContext("2d",{alpha:true});
  cpu=makeAgents(Math.min(12000,state.count));
  state.actual=cpu.length/8;
  resize();
  cpuCtx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
  $("engine").textContent="CPU fallback · "+formatted(state.actual);
  $("engine").className="tag";
  status("WebGPU unavailable ("+reason+"). This live CPU fallback simulates "+formatted(state.actual)+" agents, not millions.");
  updateCountLabel();resetMetrics();redraw=true;
}
function buildGpuBuffers(){
  if(!gpu)return;
  const {device,compute,render,trailsRender,uniform,stats}=gpu;
  const maxCount=Math.floor(device.limits.maxStorageBufferBindingSize/32);
  const actual=Math.min(state.count,maxCount);
  if(actual<1)throw Error("Insufficient GPU storage limit");
  if(gpu.buffs) gpu.buffs.forEach(b=>b.destroy());
  const bytes=actual*32;
  gpu.buffs=[0,1].map(()=>device.createBuffer({size:bytes,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST}));
  const particles=makeAgents(actual);
  for(const b of gpu.buffs)device.queue.writeBuffer(b,0,particles);
  gpu.computeGroups=gpu.buffs.map((b,i)=>device.createBindGroup({
    layout:compute.getBindGroupLayout(0),entries:[
      {binding:0,resource:{buffer:b}},
      {binding:1,resource:{buffer:gpu.buffs[1-i]}},
      {binding:2,resource:{buffer:uniform}},
      {binding:3,resource:{buffer:stats}}
    ]
  }));
  gpu.renderGroups=gpu.buffs.map(b=>device.createBindGroup({
    layout:gpu.renderBindings,
    entries:[{binding:0,resource:{buffer:b}},{binding:1,resource:{buffer:uniform}}]
  }));
  gpu.ping=0;
  gpu.generation++;
  state.actual=actual;state.seconds=0;resetMetrics();updateCountLabel();redraw=true;
  if(actual<state.count)toast("GPU device storage limit capped the actual particle population at "+formatted(actual)+".");
  else toast("GPU population initialized: "+formatted(actual)+" independent agent states.");
}
async function startGPU(){
  if(!navigator.gpu)throw Error("navigator.gpu unsupported");
  const adapter=await navigator.gpu.requestAdapter({powerPreference:"high-performance"});
  if(!adapter)throw Error("No WebGPU adapter");
  const device=await adapter.requestDevice();
  const ctx=particleCanvas.getContext("webgpu");
  if(!ctx)throw Error("Unable to create WebGPU canvas context");
  const format=navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({device,format,alphaMode:"premultiplied"});
  const computeModule=device.createShaderModule({code:$("computeWGSL").textContent});
  const renderSource=$("renderWGSL").textContent;
  const renderModule=device.createShaderModule({code:renderSource +
    "\n@vertex fn vertexTrail(@builtin(vertex_index) vi: u32) -> VertexOut {\n"+
    "  let a = agents[vi / 2u];\n"+
    "  let p = select(a.pos, a.pos - a.vel * 15.0, (vi % 2u) == 0u);\n"+
    "  var result: VertexOut;\n"+
    "  result.position = vec4<f32>(2.0 * p.x - 1.0, 1.0 - 2.0 * p.y, 0.0, 1.0);\n"+
    "  result.color = vec4<f32>(0.09, 0.43, 0.44, 0.13);\n"+
    "  return result;\n"+
    "}\n"});
  const blend={
    color:{srcFactor:"one",dstFactor:"one",operation:"add"},
    alpha:{srcFactor:"one",dstFactor:"one",operation:"add"}
  };
  const compute=await device.createComputePipelineAsync({
    layout:"auto",compute:{module:computeModule,entryPoint:"step"}
  });
  // Explicit shared pipeline layout is required: "auto" layouts cannot share bind groups.
  const renderBindings=device.createBindGroupLayout({entries:[
    {binding:0,visibility:GPUShaderStage.VERTEX,buffer:{type:"read-only-storage"}},
    {binding:1,visibility:GPUShaderStage.VERTEX,buffer:{type:"uniform"}}
  ]});
  const sharedRenderLayout=device.createPipelineLayout({bindGroupLayouts:[renderBindings]});
  const targets=[{format,blend}];
  const render=await device.createRenderPipelineAsync({
    layout:sharedRenderLayout,vertex:{module:renderModule,entryPoint:"vertex"},
    fragment:{module:renderModule,entryPoint:"fragment",targets},
    primitive:{topology:"point-list"}
  });
  const trailsRender=await device.createRenderPipelineAsync({
    layout:sharedRenderLayout,vertex:{module:renderModule,entryPoint:"vertexTrail"},
    fragment:{module:renderModule,entryPoint:"fragment",targets},
    primitive:{topology:"line-list"}
  });
  gpu={
    device,ctx,format,compute,render,trailsRender,renderBindings,
    uniform:device.createBuffer({size:64,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),
    stats:device.createBuffer({size:16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST}),
    readback:device.createBuffer({size:16,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST}),
    pending:false,ping:0,buffs:null,generation:0,computeGroups:[],renderGroups:[]
  };
  backend="webgpu";cpuCtx=null;cpu=null;
  buildGpuBuffers();
  $("engine").textContent="WebGPU compute · active";
  $("engine").className="tag live";
  status("GPU compute and GPU rendering active. Choose 1M or 2M to increase simulation size; reduce count if performance drops.");
  device.lost.then(info=>{
    if(backend==="webgpu"&&gpu&&gpu.device===device){
      makeCpu("GPU device lost: "+String(info.reason||"unknown"));
    }
  });
}
function updateUniform(dt){
  const p=new Float32Array(16);
  p[0]=dt;p[1]=state.seconds;p[2]=state.magnet;p[3]=state.direction*Math.PI/180;
  p[4]=state.fuel;p[5]=state.permeability;p[6]=state.program;p[7]=state.barriers?1:0;
  p[8]=state.targetX;p[9]=state.targetY;p[10]=0.33;p[11]=0.67;
  p[12]=state.actual;p[13]=state.flow;p[14]=state.noise;p[15]=state.speculative?1:0;
  gpu.device.queue.writeBuffer(gpu.uniform,0,p);
}
function renderGPU(dt){
  if(!gpu)return;
  updateUniform(dt);
  const {device,ctx,compute,render,trailsRender}=gpu;
  const encoder=device.createCommandEncoder();
  if(state.running){
    device.queue.writeBuffer(gpu.stats,0,zeros);
    const pass=encoder.beginComputePass();
    pass.setPipeline(compute);
    pass.setBindGroup(0,gpu.computeGroups[gpu.ping]);
    pass.dispatchWorkgroups(Math.ceil(state.actual/256));
    pass.end();
    gpu.ping=1-gpu.ping;
  }
  const view=ctx.getCurrentTexture().createView();
  const pass=encoder.beginRenderPass({
    colorAttachments:[{view,loadOp:"clear",storeOp:"store",clearValue:{r:0,g:0,b:0,a:0}}]
  });
  pass.setBindGroup(0,gpu.renderGroups[gpu.ping]);
  if(state.trails){
    pass.setPipeline(trailsRender);
    pass.draw(state.actual*2);
  }
  pass.setPipeline(render);
  pass.draw(state.actual);
  pass.end();
  let sample=false;
  if(state.running&&frame%45===0&&!gpu.pending){
    encoder.copyBufferToBuffer(gpu.stats,0,gpu.readback,0,16);
    sample=true;gpu.pending=true;
  }
  device.queue.submit([encoder.finish()]);
  if(sample){
    const activeGpu=gpu, generation=activeGpu.generation;
    activeGpu.readback.mapAsync(GPUMapMode.READ).then(()=>{
      const v=new Uint32Array(activeGpu.readback.getMappedRange());
      const values=[v[0],v[1],v[2]];
      activeGpu.readback.unmap();
      activeGpu.pending=false;
      if(backend==="webgpu"&&gpu===activeGpu&&generation===activeGpu.generation){
        displayCounts(...values.map(x=>x*128));
      }
    }).catch(e=>{
      if(gpu===activeGpu)activeGpu.pending=false;
      if(backend==="webgpu")status("GPU telemetry unavailable: "+String(e.message||e));
    });
  }
}
function hash(v){return v-Math.floor(v);}
function simCPU(dt){
  if(!cpu||!cpuCtx)return;
  const ctx=cpuCtx,n=state.actual;
  ctx.clearRect(0,0,width,height);
  const mx=Math.cos(state.direction*Math.PI/180),my=Math.sin(state.direction*Math.PI/180);
  const t=state.seconds;
  const targetX=state.targetX,targetY=state.targetY;
  let near=0,across=0,delivered=0;
  if(state.trails){ctx.strokeStyle="rgba(77,185,190,.09)";ctx.lineWidth=1;ctx.beginPath();}
  for(let i=0;i<n;i++){
    const p=i*8;
    let x=cpu[p],y=cpu[p+1],vx=cpu[p+2],vy=cpu[p+3],s=cpu[p+4];
    const oldX=x,oldY=y;
    const wx=(hash(Math.sin(s*1234+i*.15+t*3)*12345)-.5);
    const wy=(hash(Math.sin(s*424+i*.7+t*2.5)*54321)-.5);
    const h=s*6.28318+t*.32;
    let hx=Math.cos(h)*(1-state.magnet*.85)+mx*state.magnet*.85;
    let hy=Math.sin(h)*(1-state.magnet*.85)+my*state.magnet*.85;
    const hm=Math.hypot(hx,hy)||1;hx/=hm;hy/=hm;
    const dx=targetX-x,dy=targetY-y,dist=Math.hypot(dx,dy)||.0001;
    let fx=hx*state.fuel*.00043+mx*state.magnet*.0006+wx*(.00035+state.noise*.0014)+state.flow*.00032;
    let fy=hy*state.fuel*.00043+my*state.magnet*.0006+wy*(.00035+state.noise*.0014);
    if(state.program===0){fx+=wx*.0006;fy+=wy*.0006;}
    if(state.program===1){fx+=mx*state.magnet*.00085;fy+=my*state.magnet*.00085;}
    if(state.program===2){fx+=dx/dist*.0014;fy+=dy/dist*.0014;}
    if(state.program===3){fx+=-dy/dist*.0018;fy+=dx/dist*.0018;}
    if(state.program===4){
      const qx=s>.5?.78:.57,qy=s>.5?.73:.29;
      const ddx=qx-x,ddy=qy-y,dd=Math.hypot(ddx,ddy)||1;
      fx+=ddx/dd*.00125;fy+=ddy/dd*.00125;
    }
    if(state.program===5&&state.speculative){fx+=dx/dist*.002;fy+=dy/dist*.002;if(dist<.085){fx*=.04;fy*=.04;}}
    vx=clamp((vx+fx*dt)*.987,-.012,.012);
    vy=clamp((vy+fy*dt)*.987,-.012,.012);
    let nx=x+vx*dt,ny=y+vy*dt;
    if(state.barriers){
      for(let b=0;b<2;b++){
        const bx=membraneX(b,y),poreY=b===0?.33:.67,pore=.035+state.permeability*.055;
        if((x-bx)*(nx-bx)<0){
          const seep=hash(Math.sin(s*1000+b+Math.floor(t*4))*123.45)<state.permeability*.26;
          if(Math.abs(ny-poreY)>=pore&&!seep){nx=x;vx=-vx*.65;}
        }
      }
    }
    if(nx<.007||nx>.993){vx=-vx*.78;nx=clamp(nx,.007,.993);}
    if(ny<.012||ny>.988){vy=-vy*.78;ny=clamp(ny,.012,.988);}
    if(Math.hypot(nx-targetX,ny-targetY)<.065)cpu[p+6]=0;
    cpu[p]=nx;cpu[p+1]=ny;cpu[p+2]=vx;cpu[p+3]=vy;
    if(Math.hypot(nx-targetX,ny-targetY)<.088)near++;
    if(nx>.65)across++;
    if(cpu[p+6]<.5)delivered++;
    if(state.trails && i%3===0){ctx.moveTo(oldX*width,oldY*height);ctx.lineTo(nx*width,ny*height);}
  }
  if(state.trails)ctx.stroke();
  for(let j=0;j<3;j++){
    ctx.fillStyle=j===0?"rgba(83,236,221,.48)":j===1?"rgba(245,191,99,.58)":"rgba(202,150,252,.65)";
    for(let i=0;i<n;i++){
      const p=i*8;
      const group=cpu[p+6]<.5?2:cpu[p]>.66?1:0;
      if(group===j)ctx.fillRect(cpu[p]*width,cpu[p+1]*height,1.6,1.6);
    }
  }
  if(frame%45===0)displayCounts(near,across,delivered);
}
function reseed(){
  state.seconds=0;resetMetrics();
  if(backend==="webgpu"&&gpu)buildGpuBuffers();
  if(backend==="cpu"){cpu=makeAgents(Math.min(12000,state.count));state.actual=cpu.length/8;updateCountLabel();}
  redraw=true;
}
function cpuCountChange(){
  cpu=makeAgents(Math.min(12000,state.count));
  state.actual=cpu.length/8;state.seconds=0;resetMetrics();updateCountLabel();redraw=true;
  status("CPU fallback: "+formatted(state.actual)+" agents are physically simulated. The GPU million-particle setting is not being emulated.");
}
function setBackendCount(){
  state.count=Number(countSelect.value);
  if(backend==="webgpu"){try{buildGpuBuffers();}catch(e){makeCpu(String(e.message||e));}}
  else if(backend==="cpu"){cpuCountChange();}
}
function preset(which){
  if(which==="magnetic"){state.program=1;state.magnet=.95;state.direction=0;state.fuel=.55;state.permeability=.43;state.flow=.12;}
  if(which==="chemical"){state.program=0;state.magnet=0;state.fuel=.95;state.permeability=.72;state.flow=0;state.noise=.67;}
  if(which==="barrier"){state.program=2;state.magnet=.42;state.fuel=.7;state.permeability=.08;state.flow=.20;}
  if(which==="orbit"){state.program=3;state.magnet=.24;state.fuel=.65;state.permeability=.74;state.flow=.08;}
  syncUI();reseed();toast("Preset loaded: "+which+". Experiment with the sliders to change the response.");
}
function bindEvents(){
  sliderNames.forEach(name=>{
    $(name).addEventListener("input",e=>{
      state[name]=name==="direction"?Number(e.target.value):Number(e.target.value)/100;
      $(name+"Val").textContent=String(Math.round(Number(e.target.value)))+(name==="direction"?"°":"%");
      drawEnvironment();redraw=true;
    });
  });
  $("grounded").onclick=()=>{state.speculative=false;updateScience();};
  $("future").onclick=()=>{state.speculative=true;updateScience();};
  $("program").onchange=e=>{state.program=Number(e.target.value);updateScience();};
  countSelect.onchange=setBackendCount;
  $("play").onclick=()=>{state.running=!state.running;$("play").textContent=state.running?"Ⅱ Pause simulation":"▶ Resume simulation";redraw=true;};
  $("reset").onclick=()=>{reseed();toast("Particle states reset with a new deterministic seed.");};
  $("barriers").onclick=()=>{state.barriers=!state.barriers;syncUI();};
  $("trails").onclick=()=>{state.trails=!state.trails;syncUI();};
  document.querySelectorAll("[data-preset]").forEach(b=>b.addEventListener("click",()=>preset(b.dataset.preset)));
  let dragging=false;
  function moveTarget(e) {
    const rect=viewport.getBoundingClientRect();
    state.targetX=clamp((e.clientX-rect.left)/rect.width,.04,.96);
    state.targetY=clamp((e.clientY-rect.top)/rect.height,.05,.95);
    $("targetPosition").textContent="Target "+Math.round(state.targetX*100)+"%, "+Math.round(state.targetY*100)+"%";
    drawEnvironment();redraw=true;
  }
  viewport.addEventListener("pointerdown",e=>{dragging=true;viewport.setPointerCapture(e.pointerId);moveTarget(e);});
  viewport.addEventListener("pointermove",e=>{if(dragging)moveTarget(e);});
  viewport.addEventListener("pointerup",()=>dragging=false);
  viewport.addEventListener("pointercancel",()=>dragging=false);
  if("ResizeObserver" in window)new ResizeObserver(resize).observe(viewport);
  window.addEventListener("resize",resize);
}
function loop(now){
  const elapsed=clamp(now-previous,0,120);
  previous=now;
  const dt=clamp(elapsed/16.667,.25,1.6);
  if(state.running)state.seconds+=Math.min(elapsed,40)/1000;
  frame++;
  try{
    if(state.running||redraw){
      if(backend==="webgpu")renderGPU(dt);
      else if(backend==="cpu")simCPU(dt);
      redraw=false;
    }
    if(state.running&&frame%12===0)drawEnvironment();
    if(state.running){
      fpsSum+=elapsed;fpsFrames++;
      if(fpsSum>=900){$("fps").textContent=String(Math.round(fpsFrames*1000/fpsSum));fpsSum=0;fpsFrames=0;}
    }
  }catch(e){
    lastError=String(e.message||e);
    if(backend==="webgpu")makeCpu("WebGPU render issue: "+lastError);
    else status("Simulation issue: "+lastError);
  }
  requestAnimationFrame(loop);
}
async function initialize(){
  bindEvents();
  resize();
  initialized=true;
  syncUI();
  if(reducedMotion)toast("Reduced-motion preference respected: simulation starts paused.");
  try{await startGPU();}
  catch(e){makeCpu(String(e.message||e));}
  previous=performance.now();
  requestAnimationFrame(loop);
}
initialize();
})();