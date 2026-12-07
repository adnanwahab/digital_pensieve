/** Voice Sorcerer — Three.js r180 WebGPU + TSL compute.
 * A million independent particles occupy persistent GPU storage. A spring to a
 * target sculpture, damping, turbulence, pointer fields and composable forces
 * are integrated on the GPU; no JavaScript particle loop runs in animation.
 */
import * as THREE from 'three/webgpu';
import { Fn, If, uniform, instancedArray, instanceIndex, vec3, vec4, float, mix, hash, uint, uv } from 'three/tsl';
import { dragonTargets } from './engine-shapes.js';

const CAPACITY=1_000_000;
const FORM={dragon:0,orb:1,shield:2,tornado:3,galaxy:4};
const FORCE={none:0,vortex:1,repel:2,attract:3};
const ELEMENT={aether:0,fire:1,ice:2,lightning:3};
const PALETTES={aether:['#3ffff1','#9173ff'],fire:['#ffb526','#ff3159'],ice:['#ddfcff','#3e8fff'],lightning:['#f2e5ff','#9a4aff']};
const TAU=Math.PI*2;

export async function createEngine({canvas,onStats=()=>{},onStatus=()=>{},onError=()=>{}}) {
  if(!canvas) throw new Error('A canvas is required.');
  let adapter=null,device=null;
  if(navigator.gpu && window.isSecureContext) {
    try {
      onStatus('Opening the WebGPU spell chamber…');
      adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
      if(adapter) device=await adapter.requestDevice();
    } catch(error) {console.warn('WebGPU is unavailable; using the visual fallback.',error);}
  }
  if(!device) return createFallback({canvas,onStats,onStatus,onError});
  try {
    return await createGPU({canvas,device,onStats,onStatus,onError});
  } catch(error) {
    device.destroy();
    throw error;
  }
}

function makeWorld(renderer,canvas) {
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(42,1,.1,180);
  const target=new THREE.Vector3(0,.5,0);
  camera.position.set(6.6,4.1,16.7);camera.lookAt(target);
  renderer.setClearColor(0x030a13,1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.05;
  const decorations=new THREE.Group();scene.add(decorations);
  const ringMaterial=new THREE.LineBasicMaterial({color:0x258d91,transparent:true,opacity:.22,depthWrite:false});
  for(const [radius,offset] of [[4.8,0],[5.08,.02],[5.75,.01],[3.8,.03]]) {
    const points=[];
    for(let i=0;i<257;i++) {const a=i/256*TAU;points.push(new THREE.Vector3(Math.cos(a)*radius,-2.35+offset,Math.sin(a)*radius));}
    const ring=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),ringMaterial);
    decorations.add(ring);
  }
  const segments=[];
  for(let i=0;i<80;i++) {
    const a=i/80*TAU,r0=i%5===0?5.24:5.44,r1=5.65;
    segments.push(new THREE.Vector3(Math.cos(a)*r0,-2.3,Math.sin(a)*r0),new THREE.Vector3(Math.cos(a)*r1,-2.3,Math.sin(a)*r1));
  }
  decorations.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(segments),ringMaterial));
  const stars=new Float32Array(1800*3);
  let seed=91;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return(seed>>>0)/4294967296;};
  for(let i=0;i<1800;i++){stars[i*3]=(rand()-.5)*90;stars[i*3+1]=(rand()-.4)*55;stars[i*3+2]=-12-rand()*65;}
  const starGeometry=new THREE.BufferGeometry();starGeometry.setAttribute('position',new THREE.BufferAttribute(stars,3));
  scene.add(new THREE.Points(starGeometry,new THREE.PointsMaterial({color:0x518d9b,size:.028,transparent:true,opacity:.45,depthWrite:false})));
  let zoom=1;
  function resize(){const width=canvas.clientWidth||innerWidth,height=canvas.clientHeight||innerHeight;camera.aspect=width/height;camera.updateProjectionMatrix();renderer.setSize(width,height,false);}
  function setCameraPreset(preset){
    if(preset==='close'){zoom=.77;}else if(preset==='wide'){zoom=1.2;}else{zoom=1;}
    camera.position.set(6.6*zoom,4.1*zoom,16.7*zoom);camera.lookAt(target);
  }
  resize();
  return {scene,camera,decorations,resize,setCameraPreset};
}

async function createGPU({canvas,device,onStats,onStatus,onError}) {
  const renderer=new THREE.WebGPURenderer({canvas,device,antialias:false,alpha:false});
  await renderer.init();
  if(!renderer.backend.isWebGPUBackend) throw new Error('The renderer could not start its WebGPU backend.');
  const world=makeWorld(renderer,canvas),{scene,camera}=world;
  onStatus('Assembling one million particles…');
  // Vec4 explicitly follows storage alignment; 16 MB per million-element buffer.
  const targets=instancedArray(dragonTargets(CAPACITY),'vec4');
  const positions=instancedArray(CAPACITY,'vec4');
  const velocities=instancedArray(CAPACITY,'vec4');
  const uniforms={
    time:uniform(0),dt:uniform(1/60),form:uniform(0),force:uniform(0),element:uniform(0),
    power:uniform(.65),burst:uniform(0),pointer:uniform(new THREE.Vector3()),pointerActive:uniform(0),
    colorA:uniform(new THREE.Color(PALETTES.aether[0])),colorB:uniform(new THREE.Color(PALETTES.aether[1])),
    opacity:uniform(.062)
  };
  let count=CAPACITY,paused=false,frozen=false,disposed=false,failed=false,simTime=0,burst=0;
  let state={form:'dragon',force:'none',element:'aether',frozen:false,burst:0};
  const init=Fn(()=>{
    positions.element(instanceIndex).assign(vec4(targets.element(instanceIndex).xyz,1));
    velocities.element(instanceIndex).assign(vec4(0,0,0,0));
  })().compute(CAPACITY);

  const targetShape=Fn(()=>{
    const base=targets.element(instanceIndex);
    const u=hash(instanceIndex.add(uint(17))),v=hash(instanceIndex.add(uint(399))),w=hash(instanceIndex.add(uint(8191)));
    const angle=u.mul(TAU),z=v.mul(2).sub(1),r=float(1).sub(z.mul(z)).max(0).sqrt();
    const time=uniforms.time;
    const goal=base.xyz.toVar();
    If(uniforms.form.equal(0),()=>{
      // Wing membranes and bones flap together. Small breathing motions keep
      // the dragon alive without spending CPU time deforming its vertices.
      If(base.w.equal(1),()=>{
        goal.y.addAssign(time.mul(1.7).sin().mul(base.x.abs()).mul(.18));
        goal.z.addAssign(time.mul(1.7).cos().mul(base.x.abs()).mul(.06));
      });
      goal.y.addAssign(time.mul(.8).sin().mul(.09));
    });
    If(uniforms.form.equal(1),()=>{
      const rr=w.mul(.16).add(.84).mul(3.2);
      goal.assign(vec3(angle.cos().mul(r),z,angle.sin().mul(r)).mul(rr));
    });
    If(uniforms.form.equal(2),()=>{
      // Layered spherical shell, rather than a solid ball.
      const rr=float(3.35).add(w.mul(8).floor().mul(.035));
      goal.assign(vec3(angle.cos().mul(r),z,angle.sin().mul(r)).mul(rr));
    });
    If(uniforms.form.equal(3),()=>{
      const height=v.mul(6.3).sub(2.4),rr=v.mul(v).mul(3.3).add(.28).mul(w.mul(.24).add(.76));
      const a=angle.add(time.mul(1.9)).add(v.mul(9));
      goal.assign(vec3(a.cos().mul(rr),height,a.sin().mul(rr)));
    });
    If(uniforms.form.equal(4),()=>{
      const rr=v.sqrt().mul(5.2),a=u.mul(4).floor().mul(Math.PI/2).add(rr.mul(.92)).add(w.sub(.5).mul(.42)).add(time.mul(.11));
      goal.assign(vec3(a.cos().mul(rr),w.sub(.5).mul(.25).add(time.add(rr).sin().mul(.06)),a.sin().mul(rr)));
    });
    If(uniforms.force.equal(1),()=>{
      const angle=time.mul(uniforms.power.mul(.45).add(.3)).add(goal.y.mul(.1));
      const oldX=goal.x.toVar(),oldZ=goal.z.toVar();
      goal.x.assign(oldX.mul(angle.cos()).add(oldZ.mul(angle.sin())));
      goal.z.assign(oldZ.mul(angle.cos()).sub(oldX.mul(angle.sin())));
    });
    return goal;
  });

  const update=Fn(()=>{
    const p=positions.element(instanceIndex),v=velocities.element(instanceIndex);
    const goal=targetShape().toVar(),dt=uniforms.dt;
    const seed=hash(instanceIndex.add(uint(197))).mul(TAU);
    const t=uniforms.time;
    const force=goal.sub(p.xyz).mul(uniforms.power.mul(21).add(12)).toVar();
    const turbulence=vec3(p.y.mul(1.3).add(t).add(seed).sin(),p.z.mul(1.1).sub(t.mul(.8)).add(seed).cos(),p.x.mul(.9).add(t.mul(.7)).add(seed).sin());
    force.addAssign(turbulence.mul(.26));
    If(uniforms.force.equal(1),()=>{
      // Tangential acceleration plus a weak lift creates a real vortex, while
      // the target spring retains enough structure to recognize combinations.
      force.addAssign(vec3(p.z.negate(),p.x.add(seed).sin().mul(.6),p.x).mul(uniforms.power.mul(5).add(3)));
    });
    If(uniforms.force.equal(2),()=>{
      force.addAssign(p.xyz.div(p.xyz.length().add(.12)).mul(18));
    });
    If(uniforms.force.equal(3),()=>{
      force.subAssign(p.xyz.mul(9));
    });
    If(uniforms.element.equal(1),()=>{
      force.addAssign(turbulence.mul(4.5));force.y.addAssign(2.8);
    });
    If(uniforms.element.equal(3),()=>{
      force.addAssign(vec3(t.mul(38).add(seed.mul(4)).sin(),t.mul(43).add(seed.mul(6)).cos(),t.mul(33).add(seed.mul(9)).sin()).mul(14));
    });
    If(uniforms.pointerActive.greaterThan(.5),()=>{
      const delta=uniforms.pointer.sub(p.xyz),dist=delta.length().max(.2);
      force.addAssign(delta.div(dist).mul(float(35).div(dist.mul(dist).add(1))));
    });
    v.xyz.addAssign(force.mul(dt));
    If(uniforms.burst.greaterThan(.001),()=>{
      v.xyz.addAssign(p.xyz.add(vec3(.001,.001,.001)).normalize().mul(uniforms.burst));
    });
    const damping=uniforms.element.equal(2).select(float(7),float(3.8));
    v.xyz.mulAssign(damping.mul(dt).negate().exp());
    const speed=v.xyz.length();
    If(speed.greaterThan(26),()=>{v.xyz.mulAssign(float(26).div(speed));});
    p.xyz.addAssign(v.xyz.mul(dt));
  });
  let compute=update().compute(count);
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(3),3));geometry.setDrawRange(0,1);
  const material=new THREE.PointsNodeMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  material.positionNode=positions.element(instanceIndex).xyz;
  const hue=hash(instanceIndex.add(uint(911)));
  material.colorNode=mix(uniforms.colorA,uniforms.colorB,hue.mul(.85));
  material.opacityNode=uniforms.opacity;
  const cloud=new THREE.Points(geometry,material);cloud.count=count;cloud.frustumCulled=false;scene.add(cloud);

  // A sparse second pass adds a soft halo without drawing one million quads.
  const haloCount=12000;
  const haloMaterial=new THREE.SpriteNodeMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  haloMaterial.positionNode=positions.element(instanceIndex.mul(uint(83))).xyz;
  haloMaterial.colorNode=mix(uniforms.colorA,uniforms.colorB,hash(instanceIndex));
  haloMaterial.scaleNode=float(.055);
  haloMaterial.opacityNode=float(1).sub(uv().sub(.5).length().mul(2)).max(0).pow(3).mul(.10);
  const halo=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),haloMaterial,haloCount);halo.frustumCulled=false;scene.add(halo);

  const errorHandler=(event)=>{if(!failed && !disposed){failed=true;renderer.setAnimationLoop(null);onError(new Error(`WebGPU stopped: ${event.error?.message||'GPU validation error'}`));}};
  device.addEventListener('uncapturederror',errorHandler);
  renderer.onDeviceLost=(info)=>{if(!disposed){failed=true;renderer.setAnimationLoop(null);onError(new Error(`GPU connection lost. Reload to restart. ${info.message||''}`));}};
  device.pushErrorScope('validation');
  let scopeOpen=true;
  try {
    await renderer.computeAsync(init);
    await renderer.computeAsync(compute);
    await renderer.compileAsync(scene,camera);
    await renderer.renderAsync(scene,camera);
    const validation=await device.popErrorScope();scopeOpen=false;
    if(validation) throw new Error(validation.message);
  } catch(error) {
    disposed=true;
    if(scopeOpen) await device.popErrorScope().catch(()=>{});
    device.removeEventListener('uncapturederror',errorHandler);
    scene.traverse(object=>{object.geometry?.dispose();if(object.material){for(const mat of Array.isArray(object.material)?object.material:[object.material])mat.dispose();}});
    renderer.dispose();
    throw error;
  }
  onStatus('WebGPU compute · one million particles');
  onStats({fps:0,count,backend:'webgpu'});
  let last=performance.now(),statsAt=last,frames=0;
  renderer.setAnimationLoop(()=>{
    if(disposed||failed)return;
    try {
      const now=performance.now(),dt=Math.min((now-last)/1000,.04);last=now;
      if(!paused&&!frozen&&!document.hidden){
        simTime+=dt;uniforms.time.value=simTime;uniforms.dt.value=dt;
        uniforms.burst.value=burst;burst=0;renderer.compute(compute);
      }
      renderer.render(scene,camera);
      frames++;
      if(now-statsAt>600){onStats({fps:Math.round(frames*1000/(now-statsAt)),count,backend:'webgpu'});frames=0;statsAt=now;}
    }catch(error){if(!failed){failed=true;renderer.setAnimationLoop(null);onError(error);}}
  });
  const resize=()=>world.resize();window.addEventListener('resize',resize);
  return {
    setSpell(next){
      if(next.burst!==undefined && next.burst!==state.burst) burst=17;
      state={...state,...next};frozen=!!state.frozen;
      uniforms.form.value=FORM[state.form]??0;uniforms.force.value=FORCE[state.force]??0;uniforms.element.value=ELEMENT[state.element]??0;
      const palette=PALETTES[state.element]||PALETTES.aether;uniforms.colorA.value.set(palette[0]);uniforms.colorB.value.set(palette[1]);
    },
    async setCount(next){count=[250000,500000,1000000].includes(Number(next))?Number(next):CAPACITY;cloud.count=count;compute=update().compute(count);halo.count=Math.min(haloCount,Math.floor(count/83));uniforms.opacity.value=.062*Math.sqrt(CAPACITY/count);onStats({fps:0,count,backend:'webgpu'});return count;},
    setPaused(value){paused=!!value;},
    setPower(value){uniforms.power.value=Math.max(0,Math.min(1,Number(value)||0));},
    setPointer({x=0,y=0,active=false}){
      // NDC values in [-1,1], projected into the sculpture's world plane.
      const point=new THREE.Vector3(x,y,.5).unproject(camera),direction=point.sub(camera.position).normalize();
      const distance=(0-camera.position.z)/direction.z;
      uniforms.pointer.value.copy(camera.position).addScaledVector(direction,distance);uniforms.pointerActive.value=active?1:0;
    },
    setCameraPreset:world.setCameraPreset,resize,
    getInfo(){return{count,backend:'webgpu',capacity:CAPACITY,compute:true,paused,frozen};},
    dispose(){disposed=true;renderer.setAnimationLoop(null);window.removeEventListener('resize',resize);device.removeEventListener('uncapturederror',errorHandler);scene.traverse(object=>{object.geometry?.dispose();if(object.material){for(const mat of Array.isArray(object.material)?object.material:[object.material])mat.dispose();}});renderer.dispose();device.destroy();}
  };
}

// The reduced WebGL path is explicitly a visual fallback. It never claims to
// integrate one million particles or to run a WebGPU compute shader.
async function createFallback({canvas,onStats,onStatus,onError}) {
  const {WebGLRenderer}=await import('three/webgl');
  const renderer=new WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
  const world=makeWorld(renderer,canvas),{scene,camera}=world;
  const capacity=75000,targets=dragonTargets(capacity),base=new Float32Array(capacity*3),tags=new Float32Array(capacity),seeds=new Float32Array(capacity);
  for(let i=0;i<capacity;i++){base[i*3]=targets[i*4];base[i*3+1]=targets[i*4+1];base[i*3+2]=targets[i*4+2];tags[i]=targets[i*4+3];seeds[i]=i;}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(base,3));geometry.setAttribute('aTag',new THREE.BufferAttribute(tags,1));geometry.setAttribute('aSeed',new THREE.BufferAttribute(seeds,1));
  const uniforms={uTime:{value:0},uForm:{value:0},uPrevious:{value:0},uMorph:{value:1},uForce:{value:0},uElement:{value:0},uPower:{value:.65},uBurst:{value:0},uColorA:{value:new THREE.Color(PALETTES.aether[0])},uColorB:{value:new THREE.Color(PALETTES.aether[1])},uPointer:{value:new THREE.Vector3()},uPointerActive:{value:0}};
  const material=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute float aTag;attribute float aSeed;
      uniform float uTime,uForm,uPrevious,uMorph,uForce,uElement,uPower,uBurst,uPointerActive;
      uniform vec3 uPointer;
      varying float vSeed;
      float hash(float x){return fract(sin(x*.1031+7.13)*43758.5453);}
      vec3 shape(float form){
        float u=hash(aSeed),v=hash(aSeed+197.),w=hash(aSeed+8191.);float a=u*6.2831853,z=v*2.-1.,r=sqrt(max(0.,1.-z*z));
        vec3 p=position;
        if(form<.5){if(aTag>.5&&aTag<1.5){p.y+=sin(uTime*1.7)*abs(p.x)*.18;p.z+=cos(uTime*1.7)*abs(p.x)*.06;}p.y+=sin(uTime*.8)*.09;}
        else if(form<1.5){p=vec3(cos(a)*r,z,sin(a)*r)*(2.7+w*.5);}
        else if(form<2.5){p=vec3(cos(a)*r,z,sin(a)*r)*(3.35+floor(w*8.)*.035);}
        else if(form<3.5){float rr=(.28+v*v*3.3)*(.76+w*.24),ang=a+uTime*1.9+v*9.;p=vec3(cos(ang)*rr,v*6.3-2.4,sin(ang)*rr);}
        else {float rr=sqrt(v)*5.2,ang=floor(u*4.)*1.570796+rr*.92+(w-.5)*.42+uTime*.11;p=vec3(cos(ang)*rr,(w-.5)*.25,sin(ang)*rr);}
        return p;
      }
      void main(){
        vec3 p=mix(shape(uPrevious),shape(uForm),smoothstep(0.,1.,uMorph));float seed=hash(aSeed+53.)*6.283;
        if(uForce>.5&&uForce<1.5){float a=sin(uTime*.65+p.y*.25)*.45*uPower; p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;}
        if(uForce>1.5&&uForce<2.5)p*=1.2;
        if(uForce>2.5)p*=.77;
        if(uElement>.5&&uElement<1.5)p+=vec3(sin(uTime*3.+seed),sin(uTime*4.+seed),cos(uTime*3.2+seed))*.08;
        if(uElement>2.5)p+=vec3(sin(uTime*38.+seed),cos(uTime*43.+seed),sin(uTime*33.+seed))*.06;
        if(uPointerActive>.5){vec3 delta=uPointer-p;float d=length(delta)+.01;p+=delta/d*(1./(1.+d*d));}
        p+=normalize(p+vec3(.001))*uBurst;
        vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(26./-mv.z,1.,3.5);vSeed=hash(aSeed+911.);
      }`,
    fragmentShader:`uniform vec3 uColorA,uColorB;varying float vSeed;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;gl_FragColor=vec4(mix(uColorA,uColorB,vSeed*.85),(.5+.5*(1.-r))*.38);}`
  });
  const cloud=new THREE.Points(geometry,material);cloud.frustumCulled=false;scene.add(cloud);
  let count=capacity,paused=false,frozen=false,disposed=false,simTime=0,burstAt=-10,transition=1;
  let state={form:'dragon',element:'aether',force:'none',frozen:false,burst:0};
  onStatus('WebGL visual fallback · reduced particle count');onStats({fps:0,count,backend:'webgl'});
  let last=performance.now(),statsAt=last,frames=0;
  renderer.setAnimationLoop(()=>{
    if(disposed)return;
    try{
      const now=performance.now(),dt=Math.min((now-last)/1000,.04);last=now;
      if(!paused&&!frozen&&!document.hidden){simTime+=dt;transition=Math.min(1,transition+dt*.8);uniforms.uTime.value=simTime;uniforms.uMorph.value=transition;uniforms.uBurst.value=Math.max(0,1-(simTime-burstAt)/1.4)*1.8;}
      renderer.render(scene,camera);frames++;
      if(now-statsAt>600){onStats({fps:Math.round(frames*1000/(now-statsAt)),count,backend:'webgl'});frames=0;statsAt=now;}
    }catch(error){renderer.setAnimationLoop(null);onError(error);}
  });
  const resize=()=>world.resize();window.addEventListener('resize',resize);
  return{
    setSpell(next){const oldForm=state.form;if(next.burst!==undefined&&next.burst!==state.burst)burstAt=simTime;state={...state,...next};frozen=!!state.frozen;if(state.form!==oldForm){uniforms.uPrevious.value=FORM[oldForm]??0;transition=0;}uniforms.uForm.value=FORM[state.form]??0;uniforms.uForce.value=FORCE[state.force]??0;uniforms.uElement.value=ELEMENT[state.element]??0;const palette=PALETTES[state.element]||PALETTES.aether;uniforms.uColorA.value.set(palette[0]);uniforms.uColorB.value.set(palette[1]);},
    async setCount(next){count=Math.round(Math.max(250000,Math.min(CAPACITY,Number(next)||CAPACITY))/CAPACITY*capacity);geometry.setDrawRange(0,count);onStats({fps:0,count,backend:'webgl'});return count;},
    setPaused(value){paused=!!value;},setPower(value){uniforms.uPower.value=Math.max(0,Math.min(1,Number(value)||0));},
    setPointer({x=0,y=0,active=false}){const point=new THREE.Vector3(x,y,.5).unproject(camera),direction=point.sub(camera.position).normalize();const distance=-camera.position.z/direction.z;uniforms.uPointer.value.copy(camera.position).addScaledVector(direction,distance);uniforms.uPointerActive.value=active?1:0;},
    setCameraPreset:world.setCameraPreset,resize,getInfo(){return{count,backend:'webgl',capacity,compute:false,paused,frozen};},
    dispose(){disposed=true;renderer.setAnimationLoop(null);window.removeEventListener('resize',resize);scene.traverse(object=>{object.geometry?.dispose();if(object.material){for(const mat of Array.isArray(object.material)?object.material:[object.material])mat.dispose();}});renderer.dispose();}
  };
}
