(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const TAU = Math.PI * 2;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const paletteMap = {
    aurora: ['#72f5d6','#b8ffc7','#9ba7ff','#ef9ade','#7ae3ef'],
    fire: ['#ff603d','#ffb24d','#ffe5a0','#ff3b77','#ff805c'],
    ocean: ['#3b9cf9','#5ae7fa','#c7f4ff','#667cfb','#61c8fc'],
    rose: ['#ff6baf','#f0a9ff','#ffc4d8','#b49bfc','#f789c5'],
    rainbow: ['#fe797f','#ffcd69','#baff9e','#68eddc','#8da0ff','#e39cfa'],
    silver: ['#e9f5ff','#8aadc5','#ffffff','#c7d0e8','#86c7cf']
  };
  const rgba = (hex) => [parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255];
  const palettes = Object.fromEntries(Object.entries(paletteMap).map(([k,v]) => [k,v.map(rgba)]));
  let current = {...SwarmCommands.defaults};
  let mode = 'sandbox', paused = reducedMotion, aiReady = false, replies = true;
  let microphoneLevel = 0, voiceState = 'idle', voiceIsConnecting = false, voiceAttempt = 0;
  let choreography = null, stageIndex = 0, stageElapsed = 0, simTime = 0;
  let toastTimer, lastTime = performance.now(), frameCount = 0, frameStamp = lastTime;
  let engine, voice;
  const log = [];
  const safeStorage = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k,v) { try { localStorage.setItem(k,v); } catch {} }
  };
  function toast(message, ms=4200) {
    $('toast').textContent = message;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms);
  }
  class ParticleEngine {
    constructor(canvas,count) {
      this.canvas = canvas;
      this.count = count;
      this.yaw = -.18; this.pitch = .68;
      this.targetYaw = -.18; this.targetPitch = .68;
      this.zoom = 1;
      this.pulse = 0;
      this.error = 1;
      this.config = {...current};
      this.flat = false;
      this.spinPhase = 0;
      this.motionPhase = 0;
      this.gl = canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,premultipliedAlpha:false,powerPreference:'high-performance'});
      this.contextLost = false;
      if (this.gl) this.initGL();
      else this.ctx = canvas.getContext('2d');
      this.allocate(count);
      this.resize();
      this.setConfig(current);
      window.addEventListener('resize', () => this.resize());
      canvas.addEventListener('webglcontextlost', e => {e.preventDefault();this.contextLost=true;toast('Graphics paused. Waiting for your browser to restore the canvas.',7000);});
      canvas.addEventListener('webglcontextrestored', () => {this.initGL();this.contextLost=false;this.allocate(this.count);this.setConfig(this.config);});
      let drag = null;
      canvas.addEventListener('pointerdown',e => {if(e.button!==0)return;drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
      canvas.addEventListener('pointermove',e => {if(!drag)return;this.targetYaw+=(e.clientX-drag.x)*.006;this.targetPitch=clamp(this.targetPitch+(e.clientY-drag.y)*.005,-1.35,1.35);drag={x:e.clientX,y:e.clientY};});
      canvas.addEventListener('pointerup', () => {drag=null;});
      canvas.addEventListener('pointercancel', () => {drag=null;});
      canvas.addEventListener('wheel', e => {e.preventDefault();this.zoom=clamp(this.zoom*Math.exp(-e.deltaY*.001),.5,1.9);},{passive:false});
    }
    shader(type, source) {
      const g=this.gl,s=g.createShader(type);
      g.shaderSource(s,source);g.compileShader(s);
      if(!g.getShaderParameter(s,g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s));
      return s;
    }
    initGL() {
      const g=this.gl;
      const vs=this.shader(g.VERTEX_SHADER,`attribute vec3 a_position;attribute vec3 a_color;attribute vec2 a_seed;
        uniform vec2 u_resolution;uniform vec2 u_center;uniform vec2 u_camera;uniform float u_zoom;uniform float u_dpr;uniform float u_glow;uniform float u_pulse;
        varying vec3 v_color;varying float v_alpha;
        void main(){float cy=cos(u_camera.x),sy=sin(u_camera.x),cp=cos(u_camera.y),sp=sin(u_camera.y);
        vec3 p=vec3(a_position.x*cy+a_position.z*sy,a_position.y,-a_position.x*sy+a_position.z*cy);
        p=vec3(p.x,p.y*cp-p.z*sp,p.y*sp+p.z*cp);float perspective=5.8/max(1.0,5.8+p.z);
        vec2 pixel=u_center+vec2(p.x,-p.y)*u_zoom*perspective;
        gl_Position=vec4(pixel.x/u_resolution.x*2.0-1.0,1.0-pixel.y/u_resolution.y*2.0,0.0,1.0);
        gl_PointSize=clamp((1.4+a_seed.x*2.6)*u_dpr*perspective*(.55+u_glow*.5)*(1.0+u_pulse*.35),1.0,24.0);
        v_color=a_color;v_alpha=(.4+a_seed.y*.6)*(.65+u_glow*.35);}`);
      const fs=this.shader(g.FRAGMENT_SHADER,`precision mediump float;varying vec3 v_color;varying float v_alpha;
        void main(){vec2 uv=gl_PointCoord*2.0-1.0;float d=dot(uv,uv);if(d>1.0)discard;
        float light=exp(-d*4.5)*.82+exp(-d*23.0)*.18;gl_FragColor=vec4(v_color,light*v_alpha);}`);
      const p=g.createProgram();g.attachShader(p,vs);g.attachShader(p,fs);g.linkProgram(p);
      if(!g.getProgramParameter(p,g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
      this.program=p;g.useProgram(p);
      this.loc={};
      for(const a of ['position','color','seed']) this.loc[a]=g.getAttribLocation(p,'a_'+a);
      for(const u of ['resolution','center','camera','zoom','dpr','glow','pulse'])this.loc[u]=g.getUniformLocation(p,'u_'+u);
      this.positionBuffer=g.createBuffer();this.colorBuffer=g.createBuffer();this.seedBuffer=g.createBuffer();
      g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE);g.disable(g.DEPTH_TEST);
    }
    allocate(count) {
      this.count = count;
      this.positions=new Float32Array(count*3);this.velocities=new Float32Array(count*3);
      this.targets=new Float32Array(count*3);this.colors=new Float32Array(count*3);this.colorTargets=new Float32Array(count*3);
      this.seeds=new Float32Array(count*4);this.glSeeds=new Float32Array(count*2);
      let seed=7219;
      const rand=() => {seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
      for(let i=0;i<count;i++){
        for(let j=0;j<4;j++)this.seeds[i*4+j]=rand();
        const a=rand()*TAU,r=Math.pow(rand(),.5)*2.4;
        this.positions[i*3]=Math.cos(a)*r;this.positions[i*3+1]=(rand()-.5)*.5;this.positions[i*3+2]=Math.sin(a)*r;
        this.glSeeds[i*2]=rand();this.glSeeds[i*2+1]=rand();
      }
      if(this.gl&&!this.contextLost){const g=this.gl;g.bindBuffer(g.ARRAY_BUFFER,this.positionBuffer);g.bufferData(g.ARRAY_BUFFER,this.positions,g.DYNAMIC_DRAW);g.bindBuffer(g.ARRAY_BUFFER,this.colorBuffer);g.bufferData(g.ARRAY_BUFFER,this.colors,g.DYNAMIC_DRAW);g.bindBuffer(g.ARRAY_BUFFER,this.seedBuffer);g.bufferData(g.ARRAY_BUFFER,this.glSeeds,g.STATIC_DRAW);}
      this.setConfig(this.config);
      this.colors.set(this.colorTargets);
      $('particleReadout').textContent=`${count.toLocaleString()} particles · ${this.gl?'WebGL':'Canvas 2D'}`;
    }
    resize(){
      const r=this.canvas.getBoundingClientRect();this.width=r.width;this.height=r.height;this.dpr=Math.min(devicePixelRatio||1,2);
      this.canvas.width=Math.round(r.width*this.dpr);this.canvas.height=Math.round(r.height*this.dpr);
      this.mobile=r.width<=760;
      this.center=[r.width*(this.mobile?.5:.6),this.mobile?r.height*.47:(r.height-200)*.5];
      this.baseZoom=this.mobile?Math.min(r.width*.21,r.height*.14):Math.min(r.width*.18,(r.height-400)*.31);
      if(this.gl)this.gl.viewport(0,0,this.canvas.width,this.canvas.height);
    }
    textPoints(text){
      const c=document.createElement('canvas');c.width=1100;c.height=240;
      const ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';
      const t=(text||'ECHO').slice(0,36);let size=160;ctx.font=`700 ${size}px system-ui,sans-serif`;
      size=Math.min(160,1000/Math.max(1,ctx.measureText(t).width)*size);ctx.font=`700 ${size}px system-ui,sans-serif`;
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(t,550,120);
      const pixels=ctx.getImageData(0,0,c.width,c.height).data,pts=[];
      for(let y=0;y<c.height;y+=3)for(let x=0;x<c.width;x+=3)if(pixels[(y*c.width+x)*4+3]>128)pts.push([(x-550)/245,(120-y)/245]);
      return pts.length?pts:[[0,0]];
    }
    setConfig(config){
      const previous=this.config||{};
      this.config={...config};
      this.flat=['heart','butterfly','text'].includes(config.formation);
      if(previous.formation!==config.formation){this.targetYaw=this.flat?0:-.18;this.targetPitch=this.flat?.02:config.formation==='helix'?.15:.64;if(this.flat)this.spinPhase=0;}
      const textPts=config.formation==='text'?this.textPoints(config.text):null;
      const palette=palettes[config.palette]||palettes.aurora;
      for(let i=0;i<this.count;i++){
        const s=i*4,a=this.seeds[s],b=this.seeds[s+1],c=this.seeds[s+2],d=this.seeds[s+3];
        let x=0,y=0,z=0,t=a*TAU,r;
        switch(config.formation){
          case 'galaxy': r=Math.pow(b,.6)*1.95;t=(i%5)*TAU/5+r*2.6+(a-.5)*(.3+.55*b);x=Math.cos(t)*r;z=Math.sin(t)*r;y=(c-.5)*(.14+.18*(1-b));break;
          case 'torus': r=1.32+Math.cos(b*TAU)*.3;x=Math.cos(t)*r;z=Math.sin(t)*r;y=Math.sin(b*TAU)*.3+(c-.5)*.05;break;
          case 'sphere': {const yy=b*2-1,rr=Math.sqrt(1-yy*yy)*(1.2+c*.2);x=Math.cos(t)*rr;y=yy*(1.2+c*.2);z=Math.sin(t)*rr;break;}
          case 'helix': t=b*TAU*2.5+(i%2)*Math.PI;y=(b-.5)*3.1;r=.65+(a-.5)*.12;x=Math.cos(t)*r;z=Math.sin(t)*r;if(i%7===0){x*=c;z*=c;}break;
          case 'heart': {r=.65+Math.sqrt(b)*.35;x=1.55*Math.pow(Math.sin(t),3)*r;y=(1.3*Math.cos(t)-.5*Math.cos(2*t)-.2*Math.cos(3*t)-.1*Math.cos(4*t))*r+.2;z=(c-.5)*.22;break;}
          case 'butterfly': r=(Math.exp(Math.cos(t))-2*Math.cos(4*t)+Math.pow(Math.sin(t/12),5))*.53;const w=.5+Math.sqrt(b)*.5;x=Math.sin(t)*r*w;y=Math.cos(t)*r*w;z=(c-.5)*.16;break;
          case 'wave': x=(a-.5)*3.6;z=(b-.5)*2.1;y=Math.sin(x*2.8+z*1.2)*.36+(c-.5)*.05;break;
          case 'vortex': y=(b-.5)*2.9;r=.18+Math.pow(b,1.7)*1.38;t=a*.5+b*TAU*5+(i%3)*TAU/3;x=Math.cos(t)*r;z=Math.sin(t)*r;break;
          case 'cube': x=(a-.5)*2.2;y=(b-.5)*2.2;z=(c-.5)*2.2;if(i%3===0)x=i%2?1.1:-1.1;else if(i%3===1)y=i%2?1.1:-1.1;else z=i%2?1.1:-1.1;break;
          case 'text': {const p=textPts[Math.min(textPts.length-1,Math.floor(a*textPts.length))];x=p[0]+(b-.5)*.012;y=p[1]+(c-.5)*.012;z=(d-.5)*.11;break;}
        }
        if(config.groups>1){
          const group=i%config.groups,angle=group*TAU/config.groups+Math.PI*.5;
          const factor=config.groups<=3?.48:.38;
          x=x*factor+Math.cos(angle)*1.28;y=y*factor+Math.sin(angle)*1.05;z=z*factor;
        }
        const k=i*3;this.targets[k]=x;this.targets[k+1]=y;this.targets[k+2]=z;
        const hue=(a*.35+b*.65)*(palette.length-1),h=Math.floor(hue),f=hue-h;
        for(let j=0;j<3;j++)this.colorTargets[k+j]=palette[h][j]*(1-f)+palette[Math.min(h+1,palette.length-1)][j]*f;
      }
    }
    update(dt, animate){
      this.yaw+=(this.targetYaw-this.yaw)*Math.min(1,dt*9);this.pitch+=(this.targetPitch-this.pitch)*Math.min(1,dt*9);
      this.pulse+=(microphoneLevel-this.pulse)*Math.min(1,dt*12);
      if(!animate)return;
      const cfg=this.config,step=dt*60,drag=Math.pow(.86,step);
      this.spinPhase+=dt*cfg.spin*.22;this.motionPhase+=dt*cfg.speed;
      const phase=this.spinPhase,co=Math.cos(phase),si=Math.sin(phase),time=this.motionPhase;
      const stretch=cfg.scale*(1+this.pulse*.18),offsetX=cfg.x*1.5,offsetY=cfg.y*1.2;
      const noise=cfg.turbulence*.34;
      let error=0,samples=0;
      for(let i=0;i<this.count;i++){
        const k=i*3,s=i*4,a=this.seeds[s],b=this.seeds[s+1],c=this.seeds[s+2];
        let tx=this.targets[k],ty=this.targets[k+1],tz=this.targets[k+2];
        if(this.flat){const ox=tx;tx=tx*co-ty*si;ty=ox*si+ty*co;}else{const ox=tx;tx=tx*co+tz*si;tz=-ox*si+tz*co;}
        if(cfg.formation==='wave')ty+=Math.sin(time*1.3+tx*2.5+tz)*.24;
        if(cfg.formation==='butterfly')tz+=Math.sin(time*1.5)*Math.abs(tx)*.18;
        if(cfg.formation==='heart'){const beat=1+Math.pow(Math.max(0,Math.sin(time*2)),8)*.055;tx*=beat;ty*=beat;}
        tx=tx*stretch+offsetX+Math.sin(time*.8+a*TAU+ty)*noise;
        ty=ty*stretch+offsetY+Math.cos(time*.65+b*TAU+tz)*noise;
        tz=tz*stretch+Math.sin(time*.7+c*TAU+tx)*noise;
        this.velocities[k]=(this.velocities[k]+(tx-this.positions[k])*.026*step)*drag;
        this.velocities[k+1]=(this.velocities[k+1]+(ty-this.positions[k+1])*.026*step)*drag;
        this.velocities[k+2]=(this.velocities[k+2]+(tz-this.positions[k+2])*.026*step)*drag;
        for(let j=0;j<3;j++){this.positions[k+j]+=this.velocities[k+j]*step;this.colors[k+j]+=(this.colorTargets[k+j]-this.colors[k+j])*.045*step;}
        if(i%149===0){error+=Math.hypot(tx-this.positions[k],ty-this.positions[k+1],tz-this.positions[k+2]);samples++;}
      }
      this.error=error/Math.max(1,samples);
    }
    render(){
      if(this.contextLost)return;
      if(this.gl){
        const g=this.gl,l=this.loc;g.useProgram(this.program);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);
        g.uniform2f(l.resolution,this.canvas.width,this.canvas.height);g.uniform2f(l.center,this.center[0]*this.dpr,this.center[1]*this.dpr);
        g.uniform2f(l.camera,this.yaw,this.pitch);g.uniform1f(l.zoom,this.baseZoom*this.zoom*this.dpr);g.uniform1f(l.dpr,this.dpr);
        g.uniform1f(l.glow,this.config.glow);g.uniform1f(l.pulse,this.pulse);
        g.bindBuffer(g.ARRAY_BUFFER,this.positionBuffer);g.bufferSubData(g.ARRAY_BUFFER,0,this.positions);g.enableVertexAttribArray(l.position);g.vertexAttribPointer(l.position,3,g.FLOAT,false,0,0);
        g.bindBuffer(g.ARRAY_BUFFER,this.colorBuffer);g.bufferSubData(g.ARRAY_BUFFER,0,this.colors);g.enableVertexAttribArray(l.color);g.vertexAttribPointer(l.color,3,g.FLOAT,false,0,0);
        g.bindBuffer(g.ARRAY_BUFFER,this.seedBuffer);g.enableVertexAttribArray(l.seed);g.vertexAttribPointer(l.seed,2,g.FLOAT,false,0,0);
        g.drawArrays(g.POINTS,0,this.count);
      }else if(this.ctx){
        const ctx=this.ctx;ctx.clearRect(0,0,this.canvas.width,this.canvas.height);ctx.globalCompositeOperation='lighter';
        const cy=Math.cos(this.yaw),sy=Math.sin(this.yaw),cp=Math.cos(this.pitch),sp=Math.sin(this.pitch);
        const stride=Math.max(1,Math.ceil(this.count/4500));
        for(let i=0;i<this.count;i+=stride){const k=i*3,x=this.positions[k]*cy+this.positions[k+2]*sy,z=-this.positions[k]*sy+this.positions[k+2]*cy,y=this.positions[k+1]*cp-z*sp,zz=this.positions[k+1]*sp+z*cp,f=5.8/Math.max(1.0,5.8+zz);ctx.fillStyle=`rgba(${Math.round(this.colors[k]*255)},${Math.round(this.colors[k+1]*255)},${Math.round(this.colors[k+2]*255)},.55)`;ctx.beginPath();ctx.arc((this.center[0]+x*this.baseZoom*this.zoom*f)*this.dpr,(this.center[1]-y*this.baseZoom*this.zoom*f)*this.dpr,1.1*this.dpr*f,0,TAU);ctx.fill();}
      }
    }
    burst(){for(let i=0;i<this.count;i++){const k=i*3;for(let j=0;j<3;j++)this.velocities[k+j]+=(this.positions[k+j]||.01)*.045;}}
  }
  function getState(){return {...current,mode,objective:mode==='trials'&&!game.finished?missions[game.index].description:null};}
  function refreshScene(){
    $('sceneSub').textContent=`${current.formation} / ${current.palette} / ${current.groups===1?'One swarm':current.groups+' swarms'}`;
    $('groupsValue').textContent=String(current.groups).padStart(2,'0');
    $('energyValue').textContent=current.speed.toFixed(1)+'×';
    $('coherenceValue').textContent=Math.round((1-current.turbulence)*100)+'%';
    document.querySelectorAll('[data-preset]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.preset===current.formation)));
    const dots=$('paletteDots');dots.replaceChildren();for(const color of paletteMap[current.palette]){const el=document.createElement('i');el.style.background=color;dots.append(el);}
  }
  function setStage(index){
    stageIndex=index;stageElapsed=0;current={...choreography.steps[index]};engine.setConfig(current);refreshScene();
    $('sceneTitle').textContent=choreography.title;
    $('timeline').replaceChildren();
    if(choreography.steps.length>1)choreography.steps.forEach((s,i)=>{const el=document.createElement('span');el.className='step'+(i===index?' active':'');el.textContent=`${i+1} · ${s.formation}`;el.title=`${s.holdSeconds} seconds`;if(i===index)el.setAttribute('aria-current','step');$('timeline').append(el);});
  }
  function applyPlan(raw,source='local'){
    const plan=SwarmCommands.normalizePlan(raw,current);
    choreography=plan;setStage(0);
    if(paused&&!reducedMotion){paused=false;updatePause();}
    log.push({source,title:plan.title,time:Date.now()});if(log.length>12)log.shift();
    if(plan.say)toast(plan.say,3500);
    return {ok:true,state:getState(),stages:plan.steps.length};
  }
  const presets={
    galaxy:{formation:'galaxy',palette:'aurora',speed:.8,spin:.35,turbulence:.12},
    butterfly:{formation:'butterfly',palette:'aurora',speed:1,spin:0,turbulence:.08},
    torus:{formation:'torus',palette:'ocean',speed:.7,spin:.4,turbulence:.1},
    helix:{formation:'helix',palette:'rainbow',speed:1,spin:.4,turbulence:.06},
    heart:{formation:'heart',palette:'rose',speed:1,spin:0,turbulence:.07}
  };
  const presetTitles={galaxy:'A galaxy, all your own.',butterfly:'A flutter made of light.',torus:'A quiet orbit around nothing.',helix:'A living strand of color.',heart:'A thousand little heartbeats.'};
  function usePreset(name){applyPlan({title:presetTitles[name],say:'',steps:[{...SwarmCommands.defaults,...presets[name]}]},'preset');}
  const surprises=[
    {title:'From deep water to first light.',say:'Three shapes. One little journey.',steps:[{formation:'wave',palette:'ocean',speed:.7,spin:0,holdSeconds:5},{formation:'vortex',palette:'aurora',speed:1.6,spin:1.2,holdSeconds:5},{formation:'butterfly',palette:'rainbow',speed:1,spin:0,holdSeconds:5}]},
    {title:'The universe sends a love note.',say:'Three galaxies, a heart, and a hello.',steps:[{formation:'galaxy',palette:'ocean',groups:3,holdSeconds:5},{formation:'heart',palette:'rose',groups:1,spin:0,holdSeconds:5},{formation:'text',palette:'silver',text:'HELLO',spin:0,holdSeconds:7}]},
    {title:'Small things, extraordinary patterns.',say:'A rainbow helix blooms into a constellation.',steps:[{formation:'helix',palette:'rainbow',spin:-.6,holdSeconds:5},{formation:'sphere',palette:'aurora',groups:3,spin:.3,holdSeconds:5},{formation:'torus',palette:'fire',groups:1,spin:.6,holdSeconds:5}]}
  ];
  let surpriseIndex=0;
  const missions=[
    {title:'The quiet orbit',description:'Make one blue ring. Slow its energy to 0.6× or less, then let it settle.',hint:'One blue ring, slow down',check:s=>s.formation==='torus'&&s.palette==='ocean'&&s.groups===1&&s.speed<=.6},
    {title:'Three little hearts',description:'Split the swarm into three pink hearts. Keep them together long enough to resonate.',hint:'Three pink hearts',check:s=>s.formation==='heart'&&s.palette==='rose'&&s.groups===3},
    {title:'A different direction',description:'Make one rainbow helix. Give it a counterclockwise spin.',hint:'One rainbow helix, counterclockwise',check:s=>s.formation==='helix'&&s.palette==='rainbow'&&s.groups===1&&s.spin<-.1},
    {title:'A message in the dark',description:'Write ECHO in silver particles. Stop the rotation so the word can settle.',hint:'Spell ECHO in silver, stop rotating',check:s=>s.formation==='text'&&s.text.trim().toUpperCase()==='ECHO'&&s.palette==='silver'&&Math.abs(s.spin)<.05},
    {title:'Stillness, together',description:'Bring everyone into one glowing sphere. Freeze its energy, spin, and turbulence.',hint:'One sphere, freeze',check:s=>s.formation==='sphere'&&s.groups===1&&s.speed===0&&s.spin===0&&s.turbulence===0}
  ];
  const game={index:0,score:0,totalTime:0,trialTime:0,resonance:0,hints:0,finished:false,advanceIn:0};
  function setMode(next){
    mode=next;$('sandboxBtn').setAttribute('aria-pressed',String(next==='sandbox'));$('trialsBtn').setAttribute('aria-pressed',String(next==='trials'));
    $('hero').classList.toggle('hidden',next!=='sandbox');$('missionCard').classList.toggle('hidden',next!=='trials');
    $('controlReadout').classList.toggle('hidden',next==='trials');
    if(next==='trials'){Object.assign(game,{index:0,score:0,totalTime:0,trialTime:0,resonance:0,hints:0,finished:false,advanceIn:0});usePreset('galaxy');if(paused&&!reducedMotion){paused=false;updatePause();}updateMission();toast('Echo trials started. Shape the swarm to match each objective.');}
  }
  function updateMission(){
    const m=missions[game.index];$('missionNumber').textContent=`Echo trial ${String(game.index+1).padStart(2,'0')} / 05`;
    $('missionTitle').textContent=m.title;$('missionDesc').textContent=m.description;$('missionStatus').textContent='Waiting for your command';
    $('score').textContent=game.score.toLocaleString();$('hintBtn').textContent='Show a hint';
    $('missionDots').querySelectorAll('i').forEach((el,i)=>el.classList.toggle('done',i<game.index));
  }
  function updateGame(dt){
    if(mode!=='trials'||game.finished||paused)return;
    game.totalTime+=dt;game.trialTime+=dt;
    $('timer').textContent=Math.floor(game.totalTime/60)+':'+String(Math.floor(game.totalTime%60)).padStart(2,'0');
    if(game.advanceIn>0){game.advanceIn-=dt;if(game.advanceIn<=0){if(game.index===missions.length-1){game.finished=true;choreography=null;$('timeline').replaceChildren();$('missionNumber').textContent='All five trials complete';$('missionTitle').textContent='You speak fluent stardust.';$('missionDesc').textContent=`Five formations, one conductor. You earned ${game.score.toLocaleString()} points in ${Math.round(game.totalTime)} seconds.`;$('missionStatus').textContent='A little universe, in harmony.';$('hintBtn').textContent='Play again';$('missionDots').querySelectorAll('i').forEach(i=>i.classList.add('done'));toast('All trials complete. Beautifully conducted.',6000);engine.burst();}else{game.index++;game.trialTime=0;game.resonance=0;game.hints=0;updateMission();}}return;}
    const match=missions[game.index].check(current);
    const settled=engine.error<.22;
    if(match&&settled)game.resonance=Math.min(2,game.resonance+dt);else game.resonance=Math.max(0,game.resonance-dt*1.5);
    const pc=Math.round(game.resonance/2*100);$('missionFill').style.width=pc+'%';$('missionProgress').setAttribute('aria-valuenow',String(pc));
    $('missionStatus').textContent=match?(settled?'Resonating… hold the shape':'The particles are finding their places…'):'Waiting for your command';
    if(game.resonance>=2){const points=Math.max(250,Math.round(1000-game.trialTime*4-game.hints*100));game.score+=points;$('score').textContent=game.score.toLocaleString();$('missionStatus').textContent=`In harmony. +${points} points`;$('missionDots').children[game.index].classList.add('done');toast(`Trial complete. +${points} points`,2200);game.advanceIn=2.2;}
  }
  function updatePause(){
    $('pauseBtn').setAttribute('aria-pressed',String(paused));$('pauseBtn').setAttribute('aria-label',paused?'Resume particles':'Pause particles');$('pauseBtn').title=paused?'Resume particles (Space)':'Pause particles (Space)';$('pausedTag').classList.toggle('hidden',!paused);
    $('pauseBtn').innerHTML=paused?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m8 4 12 8-12 8V4Z"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 5v14M16 5v14"/></svg>';
  }
  function resetUniverse(){choreography=null;engine.zoom=1;engine.targetYaw=-.18;engine.targetPitch=.68;usePreset('galaxy');toast('A fresh little universe.');}
  function status(update){
    voiceState=update.state||'idle';voiceIsConnecting=!!voice?.connecting||['connecting','checking'].includes(voiceState);
    const active=!!voice?.connected;
    $('voiceBtn').classList.toggle('active',!!active);$('voiceBtn').classList.toggle('connecting',voiceIsConnecting);
    $('voiceLabel').textContent=voiceIsConnecting?'Connecting…':active?'Disconnect voice':'Connect voice';
    $('voiceBtn').disabled=false;
    $('statusText').textContent=update.message||'Ready for a little magic.';
    $('statusDot').classList.toggle('online',!!active);$('engineDot').classList.toggle('online',aiReady);
    $('engineLabel').textContent=voice?.mode==='realtime'&&active?'OPENAI LIVE':voice?.mode==='browser'&&active?'BROWSER VOICE':aiReady?'OPENAI READY':'LOCAL PLAY';
    $('privacyText').textContent=active?(voice?.mode==='realtime'?'Mic on · audio goes to OpenAI':'Mic on · browser speech service'):voiceIsConnecting?'Connecting voice…':'Mic is off · nothing is being recorded';
    $('waveform').classList.toggle('active',!!active);
    if(voiceState==='error'){toast(update.message||'Voice could not connect. You can still type.',6000);if(update.code?.startsWith('microphone_'))showMicrophoneHelp(update);}
  }
  function showMicrophoneHelp(update={}){
    $('micHelpMessage').textContent=update.message||'Microphone access can be blocked by the embedded page, Chrome, or macOS.';
    const list=$('micHelpSteps');list.replaceChildren();
    const steps=update.help?.length?update.help:[
      'Open this game in its own tab, outside the preview.',
      'In Chrome, open the controls beside the address, choose Site settings, and set Microphone to Allow. Reload the game.',
      'On a Mac, open System Settings → Privacy & Security → Microphone and enable Google Chrome. Restart Chrome if requested.'
    ];
    for(const text of steps){const li=document.createElement('li');li.textContent=text;list.append(li);}
    // A downloaded or srcdoc preview has no useful standalone page URL. Send it
    // to the museum; retain the current origin for real museum/dev game pages.
    let direct='https://digital-pensieve.fly.dev/visualizations/echo-swarm.html';
    try{
      const here=new URL(location.href);
      const secure=here.protocol==='https:'||(here.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(here.hostname));
      if(secure&&here.pathname.endsWith('/visualizations/echo-swarm.html')){here.search='';here.hash='';direct=here.href;}
    }catch{}
    $('micOpenLink').href=direct;
    $('micOpenLink').hidden=!update.openInNewTab&&update.openInNewTab!==undefined;
    $('micRetryBtn').hidden=!!voice?.connected;
    if(!$('micHelpDialog').open)$('micHelpDialog').showModal();
  }
  async function checkHealth(){
    const h=await voice.health();aiReady=!!h?.configured&&!h?.protectionRequired;
    const protection=h?.protectionRequired;
    $('setupNote').textContent=protection?(h.message||'Add a game access code to the backend to enable OpenAI.') : aiReady?'OpenAI is configured. Connect voice to begin. Audio is sent only while connected.':'OpenAI is not connected yet. Local commands work now. Add your API key as a server secret to enable live AI voice.';
    $('engineLabel').textContent=aiReady?'OPENAI READY':'LOCAL PLAY';$('engineDot').classList.toggle('online',aiReady);
    return h;
  }
  async function submit(text){
    if(!text.trim())return;
    const control=text.trim().toLowerCase();
    if(['pause','pause game'].includes(control)){paused=true;updatePause();return;}
    if(['resume','resume game','unpause'].includes(control)){paused=false;updatePause();return;}
    if(control==='reset'){resetUniverse();return;}
    $('sendBtn').disabled=true;
    try{await voice.command(text);}catch(e){toast(e.message||'That command did not arrive. Please try again.');}
    finally{$('sendBtn').disabled=false;}
  }
  async function toggleVoice(){
    if(voice.connected||voice.connecting||voiceIsConnecting){voiceAttempt++;voice.stop();microphoneLevel=0;status({state:'idle',message:'Microphone disconnected. Type or try another shape.'});return;}
    const attempt=++voiceAttempt;
    status({state:'checking',message:'Checking voice connection…'});
    try{
      const h=await checkHealth();
      if(attempt!==voiceAttempt||document.hidden)return;
      if(h?.accessCodeRequired&&!$('accessInput').value.trim()){status({state:'idle',message:'Enter the game access code in Voice settings.'});if(!$('settingsDialog').open)$('settingsDialog').showModal();toast('Enter the game access code, then connect voice.');return;}
      await voice.start();
    }catch(e){if(attempt===voiceAttempt&&e.name!=='AbortError')status({state:'error',message:e.message||'Voice could not connect. Please try typing.'});}
    finally{if(attempt===voiceAttempt&&!voice.connected&&!voice.connecting&&voiceIsConnecting)status({state:'idle',message:'Microphone off. Typed commands and presets are ready.'});}
  }
  try{
    engine=new ParticleEngine($('swarm'),innerWidth<760?6000:12000);
  }catch(e){
    console.error('Particle renderer:',e);
    const msg=document.createElement('p');msg.className='fallback-message';msg.textContent='Your browser could not start the particle renderer. Try enabling hardware acceleration or opening this game in another browser.';$('app').append(msg);
    return;
  }
  $('qualityInput').value=String(engine.count);
  voice=new SwarmVoice({apiPrefix:'/api/echo-swarm',getState,applyPlan,interpretLocal:text=>SwarmCommands.interpret(text,current),onStatus:status,
    onTranscript:(text,role)=>{if(role==='user'){$('statusText').textContent='Heard: “'+text+'”';}else if(role==='assistant'&&text){toast(text,4200);}},
    onLevel:level=>{microphoneLevel=clamp(level,0,1);}});
  // Only non-secret preferences persist. The game access code stays in memory.
  const savedBackend=safeStorage.get('pensieve-echo-swarm-backend')||'';
  $('backendInput').value=savedBackend;
  try{voice.configure({baseUrl:savedBackend,accessCode:'',spokenReplies:replies});}
  catch{safeStorage.set('pensieve-echo-swarm-backend','');$('backendInput').value='';voice.configure({baseUrl:'',accessCode:'',spokenReplies:replies});}
  document.querySelectorAll('[data-preset]').forEach(b=>b.addEventListener('click',()=>usePreset(b.dataset.preset)));
  document.querySelectorAll('[data-command]').forEach(b=>b.addEventListener('click',()=>submit(b.dataset.command)));
  $('surpriseBtn').addEventListener('click',()=>{
    const p=surprises[surpriseIndex++%surprises.length];
    applyPlan({...p,steps:p.steps.map(s=>({...SwarmCommands.defaults,...s}))},'preset');
  });
  $('commandForm').addEventListener('submit',e=>{e.preventDefault();const t=$('commandInput').value;$('commandInput').value='';submit(t);});
  $('voiceBtn').addEventListener('click',toggleVoice);
  $('pauseBtn').addEventListener('click',()=>{paused=!paused;updatePause();});
  $('resetBtn').addEventListener('click',resetUniverse);
  $('sandboxBtn').addEventListener('click',()=>setMode('sandbox'));
  $('trialsBtn').addEventListener('click',()=>setMode('trials'));
  $('hintBtn').addEventListener('click',()=>{if(game.finished){setMode('trials');return;}if(!game.hints)game.hints=1;const hint=missions[game.index].hint;toast('Try saying: “'+hint+'”',8000);$('commandInput').value=hint;$('commandInput').focus();});
  $('settingsBtn').addEventListener('click',()=>{$('settingsDialog').showModal();checkHealth().catch(()=>{});});
  $('howBtn').addEventListener('click',()=>$('helpDialog').showModal());
  $('micHelpBtn').addEventListener('click',()=>showMicrophoneHelp({openInNewTab:true}));
  $('micRetryBtn').addEventListener('click',()=>{$('micHelpDialog').close();toggleVoice();});
  document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>$(b.dataset.close).close()));
  document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}}));
  function setReplies(value){replies=!!value;voice.setReplies(replies);$('repliesBtn').setAttribute('aria-pressed',String(replies));$('repliesInput').checked=replies;}
  $('repliesBtn').addEventListener('click',()=>{setReplies(!replies);toast(replies?'AI spoken replies are on.':'AI spoken replies are muted.');});
  $('saveSettingsBtn').addEventListener('click',async()=>{
    const base=$('backendInput').value.trim();
    if(base){try{const u=new URL(base);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)))throw new Error();if(u.username||u.password||u.search||u.hash)throw new Error();}catch{toast('Use an HTTPS backend URL, or localhost for development.');return;}}
    voiceAttempt++;voice.stop();setReplies($('repliesInput').checked);
    try{voice.configure({baseUrl:base,accessCode:$('accessInput').value.trim(),spokenReplies:replies});}catch(e){toast(e.message);return;}safeStorage.set('pensieve-echo-swarm-backend',base);
    const n=Number($('qualityInput').value);if(n!==engine.count)engine.allocate(n);
    $('saveSettingsBtn').disabled=true;
    try{await checkHealth();toast(aiReady?'Settings saved. OpenAI is ready to connect.':'Settings saved. Local play is ready.');}catch{toast('Settings saved. Backend is not reachable yet.');}finally{$('saveSettingsBtn').disabled=false;}
  });
  document.addEventListener('keydown',e=>{
    if(e.target.closest('input,textarea,select,[contenteditable="true"]')||document.querySelector('dialog[open]'))return;
    if(e.code==='Space'){e.preventDefault();paused=!paused;updatePause();}
    else if(e.key.toLowerCase()==='m'){e.preventDefault();toggleVoice();}
    else if(/^[1-5]$/.test(e.key))usePreset(['galaxy','butterfly','torus','helix','heart'][Number(e.key)-1]);
  });
  window.addEventListener('pagehide',()=>{voiceAttempt++;voice.stop();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){voiceAttempt++;voice.stop();microphoneLevel=0;}lastTime=performance.now();});
  refreshScene();updatePause();
  if(reducedMotion)toast('Motion starts paused to respect your preference. Press Play when you are ready.',6500);
  // The local HTML file needs no network to render or use presets and typed commands.
  if(location.protocol!=='file:')checkHealth().catch(()=>{aiReady=false;});
  else $('setupNote').textContent='Local HTML mode. Set an HTTPS backend URL to use OpenAI, or deploy the included project.';
  function frame(now){
    requestAnimationFrame(frame);
    if(document.hidden){lastTime=now;return;}
    const dt=Math.min(.04,Math.max(.001,(now-lastTime)/1000));lastTime=now;
    if(!paused){simTime+=dt;if(choreography){stageElapsed+=dt;if(stageIndex<choreography.steps.length-1&&stageElapsed>=current.holdSeconds)setStage(stageIndex+1);}}
    engine.update(dt,!paused);engine.render();updateGame(dt);
    frameCount++;if(now-frameStamp>=1000){$('fpsReadout').textContent=Math.round(frameCount*1000/(now-frameStamp))+' FPS';frameCount=0;frameStamp=now;}
    const level=engine.pulse;
    $('waveform').querySelectorAll('i').forEach((b,i)=>{const wave=(.25+.75*Math.abs(Math.sin(i*1.15+simTime*3)));b.style.height=(4+level*25*wave)+'px';});
  }
  requestAnimationFrame(frame);
  // Read-only diagnostics for QA and museum embedding; no privileged capabilities.
  Object.defineProperty(window,'echoSwarm',{value:Object.freeze({getState:()=>({...getState(),paused,stageIndex,stages:choreography?.steps.length||0,particles:engine.count,renderer:engine.gl?'webgl':'canvas2d',settlingError:engine.error,voiceMode:voice.mode,connected:voice.connected,game:{...game}})}),writable:false});
})();
