import * as THREE from './vendor/three.module.js';
import { PARTS, PART_MAP, CATEGORIES, createPartMesh, partIcon } from './catalog.js';
import { createMachine } from './machine.js';
import { DEMOS } from './presets.js';
import { parseCommand, SpeechController } from './voice.js';
import { SoftwareRenderer } from './software-renderer.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clone = value => JSON.parse(JSON.stringify(value));
const RAD = Math.PI / 180;
const STORE_KEY = 'contraption-lab-machine-v1';
const MAX_PARTS = 220;
// In a hall painting, the museum owns Space and arrow keys for walking.
const museumFrame = (() => {
  try { return Boolean(window.frameElement?.closest('.canvas-slot')); }
  catch { return false; }
})();
document.documentElement.classList.toggle('museum-workshop', museumFrame);
const icons = {
  play:'<path d="m8 5 11 7-11 7Z" fill="currentColor" stroke="none"/>',
  pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  reset:'<path d="M4 11a8 8 0 1 1 2 6M4 5v6h6"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4M12 17h.01"/>',
  sound:'<path d="M11 5 6 9H3v6h3l5 4ZM15 9a5 5 0 0 1 0 6M18 6a9 9 0 0 1 0 12"/>',
  mute:'<path d="M11 5 6 9H3v6h3l5 4ZM16 9l6 6m0-6-6 6"/>',
  mic:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/>',
  search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  grid:'<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  save:'<path d="M5 3h12l4 4v14H3V3ZM7 3v6h10V3M7 21v-7h10v7"/>',
  folder:'<path d="M3 19V5h7l2 3h9v11Z"/>',
  plus:'<path d="M12 4v16M4 12h16"/>',
  cursor:'<path d="m4 3 6 18 3-7 7-3Z"/>',
  rope:'<path d="M5 4c12 0 14 16 4 16S2 6 12 6s10 14 5 14"/>',
  link:'<path d="m9 15 6-6M8 17l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M16 7l1-1a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0" transform="translate(0 0) scale(.95)"/>',
  undo:'<path d="M8 4 3 9l5 5M3 9h10a6 6 0 0 1 0 12"/>',
  rotate:'<path d="M4 10a8 8 0 1 1 3 9M4 4v6h6"/>',
  copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 5V3H3v13h2"/>',
  trash:'<path d="M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',
  flag:'<path d="M5 22V3h14l-3 5 3 5H5"/>',
  speed:'<path d="M4 18a10 10 0 1 1 16 0M12 13l5-5"/><circle cx="12" cy="13" r="1.5"/>',
  enter:'<path d="M20 4v9H5m5-5-5 5 5 5"/>'
};
function icon(name) { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.grid}</svg>`; }
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
$('voiceStatus').setAttribute('aria-live', 'polite');
$('helpDialog').setAttribute('aria-labelledby', 'helpTitle');
$('helpDialog').querySelector('h2').id = 'helpTitle';

let machine, renderer, scene, camera, raycaster, board, selectionBox, ghost, ghostType;
let layout, running = false, speed = 1, gravity = 9.8, snap = true, zoom = 1, selected = null, tool = 'select', placement = null;
let currentCategory = 'All', pointerWorld = { x: 0, y: 11 }, pointerInside = false, drag = null, connectionStart = null;
let undoStack = [], redoStack = [], idCounter = 100, toastTimer, soundEnabled = false, audioContext;
let accumulator = 0, previousFrame = performance.now(), frameCount = 0, ready = false, storageWarning = false, softwareMode = false;
const meshes = new Map(), trailMeshes = new Map(), linkMeshes = new Map(), particles = [], eventIds = new Set();
const pointPlane = new THREE.Plane(new THREE.Vector3(0,0,1),0);
const temp = new THREE.Vector3();
const temp2 = new THREE.Vector3();
const soundKinds = new Set(['goal','activate','fire','pop','explosion']);
const poweredTypes = new Set(['fan','vacuum','magnet','motor','generator','solar-panel','flashlight','lightbulb','mouse-motor','monkey-bike','conveyor','windmill','gear','teapot','magnifier']);
const triggerTypes = new Set(['switch','plunger','cannon','dynamite','rocket','bellows','boxing-glove','scissors','jack-in-box','bell','goal','teapot']);

function toast(message, error=false) {
  $('toast').textContent = message;
  $('toast').className = `toast show${error ? ' error' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>$('toast').classList.remove('show'), error ? 6500 : 3500);
  $('lastEvent').textContent = message;
  return !error;
}
function setReady() {
  ready = true; $('loading').hidden = true; $('runButton').disabled = false;
  $('engineDot').classList.add('ready'); $('engineStatus').textContent = softwareMode ? 'Jolt ready · software view' : 'Jolt physics ready';
}
function fatal(err) {
  console.error(err); $('loading').hidden = true; $('fatalError').hidden = false;
  $('fatalMessage').textContent = 'Please reload in a browser with WebGL 2 and WebAssembly enabled. ' + (err?.message || 'Unable to initialize the scene.');
}
function persist() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(layout)); }
  catch { if(!storageWarning) { storageWarning=true; toast('Browser storage is unavailable. Use Save to keep your machine.', true); } }
}
function normalizeLayout(data) {
  if(!data || typeof data !== 'object' || !Array.isArray(data.parts) || data.parts.length > MAX_PARTS) throw new Error(`A machine can contain at most ${MAX_PARTS} parts.`);
  const ids = new Set();
  const parts = data.parts.map(p => {
    if(!p || typeof p.id!=='string' || !/^[\w-]{1,64}$/.test(p.id) || ids.has(p.id) || !Object.hasOwn(PART_MAP,p.type) || ['rope','belt'].includes(p.type)) throw new Error('The machine contains an unknown or duplicate part.');
    if(![p.x,p.y,p.angle ?? 0].every(Number.isFinite)) throw new Error('Part coordinates must be numbers.');
    ids.add(p.id);
    return {id:p.id,type:p.type,x:clamp(p.x,-19,19),y:clamp(p.y,0,26),angle:clamp(p.angle??0,-20*Math.PI,20*Math.PI),...(typeof p.powered==='boolean'?{powered:p.powered}:{}),...(Number.isFinite(p.vx)?{vx:clamp(p.vx,-40,40)}:{}),...(Number.isFinite(p.vy)?{vy:clamp(p.vy,-40,40)}:{}),...(Number.isFinite(p.angular)?{angular:clamp(p.angular,-30,30)}:{}),...(Number.isFinite(p.mass)?{mass:clamp(p.mass,.01,100)}:{}),...(Number.isFinite(p.strength)?{strength:clamp(p.strength,0,5)}:{}),...(Number.isFinite(p.gravityFactor)?{gravityFactor:clamp(p.gravityFactor,-3,3)}:{})};
  });
  if(data.links && (!Array.isArray(data.links) || data.links.length>400)) throw new Error('Too many connections.');
  const linkIds=new Set();
  const links=(data.links||[]).map((l,i)=>{
    if(!l || !['rope','belt'].includes(l.type) || !ids.has(l.a)||!ids.has(l.b)||l.a===l.b) throw new Error('A connection has a missing endpoint.');
    const id=`link-${i}`; linkIds.add(id);
    return {id,type:l.type,a:l.a,b:l.b,...(Number.isFinite(l.length)?{length:clamp(l.length,.1,60)}:{})};
  });
  return {version:1,title:typeof data.title==='string'?data.title.slice(0,120):'My contraption',parts,links,demo:typeof data.demo==='string'&&Object.hasOwn(DEMOS,data.demo)?data.demo:'custom',gravity:Number.isFinite(data.gravity)?clamp(data.gravity,0,20):9.8};
}
function newId(prefix='part') { let id; do { id=`${prefix}-${++idCounter}`; } while(layout?.parts.some(p=>p.id===id)); return id; }
function saveHistory() { undoStack.push(clone(layout)); if(undoStack.length>60) undoStack.shift(); redoStack=[]; }
function resetSimulation(announce=false) {
  if(!ready && !machine) return;
  running=false; accumulator=0; machine.load(layout); machine.setGravity(gravity);
  eventIds.clear(); $('successCard').hidden=true; $('gravityInput').value=gravity; $('gravityValue').textContent=gravity.toFixed(1); updatePlayUI(); reconcileMeshes(true); buildLabels();
  if(announce) toast('Reset to your original construction.');
}
function ensureEdit() { if(running || machine.time>0) resetSimulation(); }
function commit(mutator, message) {
  if(!ready) return;
  ensureEdit(); saveHistory(); mutator(layout); layout.gravity=gravity;
  resetSimulation(); persist(); updateInspector();
  if(message) toast(message);
}
function changeLayout(next, message, remember=true) {
  if(remember && layout) saveHistory();
  layout=normalizeLayout(next); gravity=layout.gravity; selected=null; setTool('select');
  $('gravityInput').value=gravity; $('gravityValue').textContent=gravity.toFixed(1);
  resetSimulation(); updateMachineHeading(); persist(); updateInspector();
  if(message) toast(message);
}
function loadDemo(id, remember=true) {
  if(!machine)return;
  const demo=DEMOS[id]; if(!demo) return;
  const next=clone(demo); next.demo=id; next.title=demo.name||demo.title||'My contraption'; next.gravity=9.8;
  changeLayout(next,ready?`${demo.name||'Workbench'} is ready.`:null,remember);
}
function updateMachineHeading() {
  const meta=DEMOS[layout.demo];
  $('demoSelect').value=meta?layout.demo:'blank';
  $('machineTitle').textContent=meta?.title||'What happens next?';
  $('machineSubtitle').textContent=meta?.subtitle||'Give your ideas a nudge. See where they take you.';
  $('goalText').innerHTML='';
  const b=document.createElement('b'); b.textContent='The mission: ';
  $('goalText').append(b,document.createTextNode(meta?.goal||'make something wonderful happen.'));
  const index=['domino','balloon','cannon'].indexOf(layout.demo);
  $('stageHeading').querySelector('.experiment-tag').innerHTML=`<span></span> ${index>=0?`EXPERIMENT 00${index+1}`:'YOUR NEXT INVENTION'}`;
}
function undo() { if(!undoStack.length) return toast('Nothing to undo yet.'); ensureEdit(); redoStack.push(clone(layout)); layout=undoStack.pop(); gravity=layout.gravity??9.8; resetSimulation(); updateMachineHeading(); updateInspector(); persist(); toast('Undone.'); }
function redo() { if(!redoStack.length) return toast('Nothing to redo yet.'); ensureEdit(); undoStack.push(clone(layout)); layout=redoStack.pop(); gravity=layout.gravity??9.8; resetSimulation(); updateMachineHeading(); updateInspector(); persist(); toast('Redone.'); }

function initScene() {
  scene=new THREE.Scene(); scene.background=new THREE.Color('#263944');
  const context=$('scene').getContext('webgl2',{antialias:true,alpha:false,powerPreference:'default'});
  if(context) renderer=new THREE.WebGLRenderer({canvas:$('scene'),context,antialias:true,alpha:false});
  else {softwareMode=true;renderer=new SoftwareRenderer({canvas:$('scene')});}
  renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.outputColorSpace=THREE.SRGBColorSpace; renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.35;
  camera=new THREE.OrthographicCamera(-20,20,13,-13,.1,150);
  camera.position.set(2.5,13.2,65); camera.lookAt(0,10.5,0); raycaster=new THREE.Raycaster();
  scene.add(new THREE.HemisphereLight('#d3eaf5','#243540',2.2));
  const key=new THREE.DirectionalLight('#fff2d7',3.7); key.position.set(-14,25,30); key.castShadow=true;
  key.shadow.mapSize.set(2048,2048); Object.assign(key.shadow.camera,{left:-24,right:24,top:28,bottom:-12,near:.5,far:90});
  key.shadow.normalBias=.035; key.shadow.bias=-.0001; key.shadow.radius=3; scene.add(key);
  const fill=new THREE.DirectionalLight('#8acddc',1.4);fill.position.set(19,4,15);scene.add(fill);
  board=new THREE.Group(); scene.add(board);
  const backing=new THREE.Mesh(new THREE.PlaneGeometry(120,80),new THREE.MeshStandardMaterial({color:'#253c47',roughness:1}));
  backing.position.set(0,13,-.91);backing.receiveShadow=true;board.add(backing);
  const minor=[],major=[];
  for(let x=-40;x<=40;x++){let a=x%5===0?major:minor;a.push(x,-10,-.885,x,42,-.885);}
  for(let y=-10;y<=42;y++){let a=y%5===0?major:minor;a.push(-40,y,-.885,40,y,-.885);}
  [[minor,'#354d59',.7],[major,'#49626c',.48]].forEach(([pts,color,opacity])=>{
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
    board.add(new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color,transparent:true,opacity})));
  });
  const railMat=new THREE.MeshStandardMaterial({color:'#50616a',metalness:.65,roughness:.5});
  const floor=new THREE.Mesh(new THREE.BoxGeometry(40,1,2),railMat);floor.position.set(0,-.58,0);floor.receiveShadow=true;floor.castShadow=true;board.add(floor);
  const lip=new THREE.Mesh(new THREE.BoxGeometry(40,.09,.12),new THREE.MeshStandardMaterial({color:'#e2ba78',metalness:.5,roughness:.45}));lip.position.set(0,-.04,.98);board.add(lip);
  for(const x of [-19.6,19.6]){
    const rail=new THREE.Mesh(new THREE.BoxGeometry(.18,24,.25),railMat);rail.position.set(x,11.6,-.5);board.add(rail);
    for(const y of [1,6,11,16,21]){
      const screw=new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,.1,12),new THREE.MeshStandardMaterial({color:'#92a8b1',metalness:.8,roughness:.35}));screw.rotation.x=Math.PI/2;screw.position.set(x,y,-.31);board.add(screw);
    }
  }
  const boxGeo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1,-1,0),new THREE.Vector3(1,-1,0),new THREE.Vector3(1,1,0),new THREE.Vector3(-1,1,0)]);
  selectionBox=new THREE.LineLoop(boxGeo,new THREE.LineBasicMaterial({color:'#e2f899',transparent:true,opacity:.9,depthTest:false}));selectionBox.visible=false;selectionBox.renderOrder=10;scene.add(selectionBox);
  new ResizeObserver(resizeScene).observe($('stage'));resizeScene();
}
function resizeScene() {
  if(!renderer)return;const rect=$('stage').getBoundingClientRect();const aspect=rect.width/rect.height;
  const h=Math.max(24.5,40/aspect);camera.left=-h*aspect/2;camera.right=h*aspect/2;camera.top=h/2;camera.bottom=-h/2;camera.zoom=zoom;camera.updateProjectionMatrix();
  renderer.setSize(rect.width,rect.height,false);
}
function disposeMesh(mesh) { if(!mesh)return;scene.remove(mesh);mesh.traverse(o=>{o.geometry?.dispose();if(o.material){for(const m of (Array.isArray(o.material)?o.material:[o.material]))m.dispose();}}); }
function createVisual(actor) {
  const mesh=createPartMesh(actor.def||PART_MAP[actor.type]);mesh.userData.actorId=actor.id;
  mesh.traverse(child=>{if(child.isMesh){child.castShadow=true;child.receiveShadow=true;}});
  if(['fan','vacuum','bellows','teapot'].includes(actor.type)){
    const flow=new THREE.Group();flow.name='airflow';mesh.add(flow);mesh.userData.flow=flow;
    const coords=[];for(let i=0;i<18;i++){const x=1+(i%6)*.8,y=(Math.floor(i/6)-1)*.36;coords.push(x,y,.35,x+.24,y,.35);}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
    flow.add(new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:'#a4e7e3',transparent:true,opacity:.35,depthWrite:false})));flow.userData.noPick=true;
  }
  if(['flashlight','lightbulb','magnifier'].includes(actor.type)){
    const beam=new THREE.Mesh(new THREE.PlaneGeometry(actor.type==='lightbulb'?4:6,actor.type==='lightbulb'?4:1.1),new THREE.MeshBasicMaterial({color:'#ffe3a1',transparent:true,opacity:.055,depthWrite:false}));
    beam.position.set(actor.type==='lightbulb'?0:3.5,0,-.4);beam.userData.noPick=true;mesh.add(beam);mesh.userData.beam=beam;
  }
  scene.add(mesh);meshes.set(actor.id,mesh);return mesh;
}
function clearTrails() { for(const t of trailMeshes.values())disposeMesh(t.line);trailMeshes.clear();for(const p of particles)disposeMesh(p.mesh);particles.length=0; }
function reconcileMeshes(reset=false) {
  if(!machine||!scene)return;
  if(reset){for(const m of meshes.values())disposeMesh(m);meshes.clear();for(const l of linkMeshes.values())disposeMesh(l);linkMeshes.clear();clearTrails();}
  for(const [id,mesh] of meshes)if(!machine.actors.has(id)){disposeMesh(mesh);meshes.delete(id);const tr=trailMeshes.get(id);if(tr){disposeMesh(tr.line);trailMeshes.delete(id);}}
  for(const [id,actor] of machine.actors)if(!meshes.has(id)&&!actor.hidden)createVisual(actor);
  $('partCount').textContent=`${layout.parts.length} ${layout.parts.length===1?'part':'parts'} · ${layout.links.length} ${layout.links.length===1?'link':'links'}`;
  syncVisuals(0);
}
function syncVisuals(dt) {
  if(!machine)return;
  for(const [id,actor] of machine.actors) {
    let mesh=meshes.get(id);if(!mesh&&!actor.hidden)mesh=createVisual(actor);if(!mesh)continue;
    mesh.visible=!actor.hidden;
    const s=actor.state||actor.start;
    if(!s)continue;
    if(drag?.id!==id)mesh.position.set(s.x,s.y,0);mesh.rotation.z=s.angle||0;
    const spinner=mesh.userData.spinner;
    if(spinner && running && actor.powered)spinner.rotation.z-=dt*5*speed;
    const actuator=mesh.userData.actuator;
    if(actuator){if(!actuator.userData.restPosition){actuator.userData.restPosition=actuator.position.clone();actuator.userData.restRotation=actuator.rotation.z;}const pulse=actor.flash||0,motion=actuator.userData.motion||{axis:'x',amount:.55};actuator.position.copy(actuator.userData.restPosition);actuator.rotation.z=actuator.userData.restRotation;const amount=Math.sin(clamp(pulse,0,1)*Math.PI)*motion.amount;if(motion.axis==='rotationZ')actuator.rotation.z+=amount;else actuator.position[motion.axis]+=amount;}
    if(mesh.userData.flow){mesh.userData.flow.visible=running&&!!(actor.powered||actor.flash);mesh.userData.flow.position.x=(machine.time*3*(actor.type==='vacuum'?-1:1))%.8;}
    if(mesh.userData.beam)mesh.userData.beam.visible=!!actor.powered;
    if(mesh.userData.flame)mesh.userData.flame.visible=!!(actor.powered||actor.type==='candle');
    if(running&&actor.body?.dynamic&&s.speed>1.2&&['marble','bowling','basketball','tennis','baseball','superball','rocket','balloon'].includes(actor.type))addTrail(id,s,actor.def?.color||'#f5ab72');
  }
  updateLinks();updateSelection();updateLabels();
}
function addTrail(id,s,color) {
  let tr=trailMeshes.get(id);
  if(!tr){const geo=new THREE.BufferGeometry();const line=new THREE.Line(geo,new THREE.LineBasicMaterial({color,transparent:true,opacity:.3}));scene.add(line);tr={line,points:[],last:0};trailMeshes.set(id,tr);}
  if(machine.time-tr.last<.035)return;tr.last=machine.time;tr.points.push(new THREE.Vector3(s.x,s.y,-.3));if(tr.points.length>38)tr.points.shift();tr.line.geometry.dispose();tr.line.geometry=new THREE.BufferGeometry().setFromPoints(tr.points);
}
function updateLinks() {
  const active=new Set();
  for(const l of machine.links){if(l.cut)continue;const a=machine.actors.get(l.a),b=machine.actors.get(l.b);if(!a?.state||!b?.state||a.hidden||b.hidden)continue;active.add(l.id);
    let line=linkMeshes.get(l.id);if(!line){line=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:l.type==='rope'?'#d8b77c':'#8dd4c9',transparent:true,opacity:.85}));scene.add(line);linkMeshes.set(l.id,line);}
    const p=a.state,q=b.state;const len=Math.hypot(q.x-p.x,q.y-p.y);const slack=l.type==='rope'?Math.min(.65,len*.055):-.18;
    const curve=new THREE.QuadraticBezierCurve3(new THREE.Vector3(p.x,p.y,.55),new THREE.Vector3((p.x+q.x)/2,(p.y+q.y)/2-slack,.55),new THREE.Vector3(q.x,q.y,.55));
    line.geometry.dispose();line.geometry=new THREE.BufferGeometry().setFromPoints(curve.getPoints(28));
    line.material.color.set(l.type==='rope'?'#d8b77c':a.powered||a.fired?'#e2f899':'#65918e');
  }
  for(const [id,line]of linkMeshes)if(!active.has(id)){disposeMesh(line);linkMeshes.delete(id);}
}
function updateSelection() {
  const actor=selected&&machine.actors.get(selected),mesh=selected&&meshes.get(selected);
  selectionBox.visible=!!actor&&!!mesh&&!actor.hidden&&tool==='select';
  if(selectionBox.visible){const def=actor.def;const w=(def.width||def.radius*2||1)/2+.14,h=(def.height||def.radius*2||1)/2+.14;selectionBox.scale.set(w,h,1);selectionBox.position.set(mesh.position.x,mesh.position.y,1.2);selectionBox.rotation.z=mesh.rotation.z;}
}
function buildLabels() {
  $('worldLabels').replaceChildren();const meta=DEMOS[layout.demo];if(!meta?.labels)return;
  for(const label of meta.labels){const el=document.createElement('div');el.className='world-label';el.dataset.actor=label.id||'';el.dataset.x=label.x;el.dataset.y=label.y;const b=document.createElement('b');b.textContent=String($('worldLabels').children.length+1);el.append(b,document.createTextNode(label.text));$('worldLabels').append(el);}
}
function updateLabels() {
  if(!camera)return;const rect=$('stage').getBoundingClientRect();
  for(const el of $('worldLabels').children){temp.set(Number(el.dataset.x),Number(el.dataset.y),.5).project(camera);el.style.left=`${(temp.x*.5+.5)*rect.width}px`;el.style.top=`${(-temp.y*.5+.5)*rect.height}px`;el.classList.toggle('complete',eventIds.has(el.dataset.actor));}
}
function burst(x,y,color='#e2f899',amount=28) {
  if(!scene)return;const geo=new THREE.SphereGeometry(.055,5,4);
  for(let i=0;i<amount;i++){const mesh=new THREE.Mesh(geo.clone(),new THREE.MeshBasicMaterial({color,transparent:true}));mesh.position.set(x,y,.8);scene.add(mesh);const a=Math.random()*Math.PI*2,s=1.5+Math.random()*5;particles.push({mesh,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:1.1+Math.random()*.7,max:1.8});}geo.dispose();
  while(particles.length>450){const p=particles.shift();disposeMesh(p.mesh);}
}
function updateParticles(dt) { for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.vy-=3*dt;p.mesh.position.x+=p.vx*dt;p.mesh.position.y+=p.vy*dt;p.mesh.material.opacity=Math.max(0,p.life/p.max);if(p.life<=0){disposeMesh(p.mesh);particles.splice(i,1);}} }
function onMachineEvent(event) {
  if(event.id)eventIds.add(event.id);$('lastEvent').textContent=event.text||'Something happened.';
  if(['goal','pop','explosion','fire'].includes(event.type))burst(event.x||0,event.y||0,event.color|| (event.type==='explosion'?'#ff9261':'#e2f899'),event.type==='goal'?85:25);
  if(soundEnabled&&soundKinds.has(event.type))sound(event.type);
  if(event.type==='goal'){$('successCard').hidden=false;$('successText').textContent=`${event.text||'Mission complete.'} ${machine.time.toFixed(2)} seconds. Reset to try again, or add your own twist.`;$('goalText').textContent='Mission accomplished. Keep experimenting.';$('stage').dataset.goal='complete';}
}
function sound(type) {
  try{audioContext??=new (window.AudioContext||window.webkitAudioContext)();if(audioContext.state==='suspended')audioContext.resume();const now=audioContext.currentTime;const notes=type==='goal'?[523.25,659.25,783.99,1046.5]:[type==='pop'?650:type==='fire'?190:type==='explosion'?70:340];
    notes.forEach((f,i)=>{const osc=audioContext.createOscillator(),gain=audioContext.createGain();osc.type=type==='explosion'?'triangle':'sine';osc.frequency.setValueAtTime(f,now+i*.09);if(type!=='goal')osc.frequency.exponentialRampToValueAtTime(f*.45,now+.3);gain.gain.setValueAtTime(.0001,now+i*.09);gain.gain.exponentialRampToValueAtTime(.06,now+i*.09+.015);gain.gain.exponentialRampToValueAtTime(.0001,now+i*.09+.65);osc.connect(gain);gain.connect(audioContext.destination);osc.start(now+i*.09);osc.stop(now+i*.09+.7);});
  }catch{/* Sound is optional. */}
}

function renderPalette() {
  const query=$('partSearch').value.trim().toLowerCase();$('partsGrid').replaceChildren();
  const list=PARTS.filter(p=>(currentCategory==='All'||p.category===currentCategory)&&(!query||[p.name,p.description,...(p.aliases||[])].join(' ').toLowerCase().includes(query)));
  for(const p of list){const btn=document.createElement('button');btn.className='part-card'+(placement===p.id?' active':'');btn.dataset.part=p.id;btn.title=`${p.name} — ${p.description}`;btn.setAttribute('aria-label',`Place ${p.name}`);btn.style.setProperty('--part-color',typeof p.color==='number'?`#${p.color.toString(16).padStart(6,'0')}`:p.color||'#ffb875');btn.innerHTML=partIcon(p.id);const name=document.createElement('span');name.className='part-name';name.textContent=p.name;btn.append(name);btn.draggable=true;btn.addEventListener('click',()=>choosePart(p.id));btn.addEventListener('dragstart',ev=>{ev.dataTransfer.setData('text/contraption-part',p.id);choosePart(p.id);});$('partsGrid').append(btn);}
  $('noParts').hidden=list.length>0;$('paletteCount').textContent=PARTS.length;
}
function initPalette() {
  const categories=['All',...new Set(PARTS.map(p=>p.category))];
  for(const c of categories){const btn=document.createElement('button');btn.textContent=c;btn.className=c==='All'?'active':'';btn.setAttribute('aria-pressed',c==='All');btn.onclick=()=>{currentCategory=c;$('categories').querySelectorAll('button').forEach(b=>{b.classList.toggle('active',b===btn);b.setAttribute('aria-pressed',b===btn);});renderPalette();};$('categories').append(btn);}
  $('partSearch').oninput=renderPalette;renderPalette();
}
function setTool(next) {
  tool=next;placement=null;connectionStart=null;ghostType=null;if(ghost){disposeMesh(ghost);ghost=null;}
  ['select','rope','belt'].forEach(t=>{const b=$(t+'Tool');b.classList.toggle('active',next===t);b.setAttribute('aria-pressed',next===t);});
  $('connectionHint').hidden=!['rope','belt'].includes(next);$('connectionHint').textContent=`${next==='rope'?'Rope':'Drive / power link'}: choose the first part.`;
  $('scene').style.cursor=next==='select'?'default':'crosshair';renderPalette();
}
function choosePart(type) {
  if(!ready)return;
  if(['rope','belt'].includes(type)){setTool(type);toast(`Click two parts to connect a ${type}.`);return;}
  setTool('place');placement=type;selected=null;updateInspector();renderPalette();ghost=createPartMesh(PART_MAP[type]);ghostType=type;
  ghost.traverse(child=>{if(child.material){const mats=Array.isArray(child.material)?child.material:[child.material];for(const m of mats){m.transparent=true;m.opacity=.45;m.depthWrite=false;}}});ghost.position.set(pointerWorld.x,pointerWorld.y,0);ghost.visible=pointerInside;scene.add(ghost);
  $('partsPanel').classList.remove('open');toast(`${PART_MAP[type].name}: click the board to place. Shift-click to keep placing.`);
}
function snapValue(v){return snap?Math.round(v*4)/4:v;}
function placePart(type,x,y,count=1) {
  if(!Object.hasOwn(PART_MAP,type))return false;
  if(['rope','belt'].includes(type)){setTool(type);return true;}
  if(layout.parts.length+count>MAX_PARTS)return toast(`This workshop holds ${MAX_PARTS} parts. Remove a few first.`,true);
  const def=PART_MAP[type],spacing=type==='domino'?.9:Math.max(1,(def.width||1)+.3),perRow=Math.max(1,Math.floor(34/spacing));
  const rowHeight=(def.height||1)+.5,rows=Math.ceil(count/perRow),startY=clamp(y,.3,24-(rows-1)*rowHeight);
  const additions=[];
  for(let i=0;i<count;i++){const col=i%perRow,row=Math.floor(i/perRow),rowCount=Math.min(perRow,count-row*perRow),rowStart=clamp(x,-18,18-(rowCount-1)*spacing),px=rowStart+col*spacing;
    additions.push({id:newId(),type,x:clamp(snapValue(px),-18,18),y:clamp(snapValue(startY+row*rowHeight),.3,24),angle:type==='ramp'?-.17:0});}
  selected=additions.at(-1).id;commit(l=>l.parts.push(...additions),`Placed ${count===1?`a ${def.name.toLowerCase()}`:`${count} ${def.name.toLowerCase()} parts`}.`);return true;
}
function pick(clientX,clientY) {
  const rect=$('scene').getBoundingClientRect();raycaster.setFromCamera(new THREE.Vector2((clientX-rect.left)/rect.width*2-1,-(clientY-rect.top)/rect.height*2+1),camera);
  const hits=raycaster.intersectObjects([...meshes.values()].filter(m=>m.visible),true);
  for(const h of hits){let o=h.object,skip=false;while(o&&!o.userData.actorId){if(o.userData.noPick){skip=true;break;}o=o.parent;}if(o&&!skip)return o.userData.actorId;}return null;
}
function worldPoint(clientX,clientY) { const rect=$('scene').getBoundingClientRect();raycaster.setFromCamera(new THREE.Vector2((clientX-rect.left)/rect.width*2-1,-(clientY-rect.top)/rect.height*2+1),camera);raycaster.ray.intersectPlane(pointPlane,temp2);return{x:clamp(temp2.x,-19,19),y:clamp(temp2.y,.1,25)}; }
function selectPart(id) { selected=id;updateInspector();updateSelection(); }
function updateInspector() {
  const cfg=layout?.parts.find(p=>p.id===selected);$('inspector').hidden=!cfg||tool==='place';if(!cfg)return;
  const d=PART_MAP[cfg.type];$('selectedName').textContent=d.name;$('selectedIcon').innerHTML=partIcon(d.id);$('selectedDescription').textContent=d.description;
  $('partX').value=cfg.x.toFixed(2);$('partY').value=cfg.y.toFixed(2);$('partAngle').value=Math.round(cfg.angle/RAD);
  $('powerLabel').hidden=!poweredTypes.has(d.id);$('partPowered').checked=cfg.powered??machine.actors.get(cfg.id)?.powered??false;
  $('triggerButton').textContent=triggerTypes.has(d.id)||poweredTypes.has(d.id)?'Activate this part':'Give it a nudge';
}
function moveSelected(dx,dy) { if(!selected)return toast('Select a part first.',true);commit(l=>{const p=l.parts.find(p=>p.id===selected);if(p){p.x=clamp(p.x+dx,-18,18);p.y=clamp(p.y+dy,.2,24);}},'Moved.'); }
function rotateSelected(deg) { if(!selected)return toast('Select a part first.',true);commit(l=>{const p=l.parts.find(p=>p.id===selected);if(p)p.angle+=deg*RAD;},`Rotated ${deg}°.`); }
function deleteSelected() { if(!selected)return toast('Select a part first.',true);const id=selected;commit(l=>{l.parts=l.parts.filter(p=>p.id!==id);l.links=l.links.filter(k=>k.a!==id&&k.b!==id);selected=null;},'Part removed. Undo brings it back.'); }
function duplicateSelected() { const p=layout.parts.find(p=>p.id===selected);if(!p)return;if(layout.parts.length>=MAX_PARTS)return toast('The workbench is full.',true);const copy={...p,id:newId(),x:clamp(p.x+1.5,-18,18),y:clamp(p.y+.5,.2,24)};selected=copy.id;commit(l=>l.parts.push(copy),'Duplicated.'); }
function connectParts(a,b,type) {
  if(a===b)return toast('Choose two different parts.',true);
  if(layout.links.some(l=>l.type===type&&((l.a===a&&l.b===b)||(type==='rope'&&l.a===b&&l.b===a))))return toast('These parts are already connected.',true);
  const aa=layout.parts.find(p=>p.id===a),bb=layout.parts.find(p=>p.id===b);if(!aa||!bb)return toast('Both parts need to be on the board.',true);
  commit(l=>l.links.push({id:newId('link'),type,a,b}),`${PART_MAP[aa.type].name} connected to ${PART_MAP[bb.type].name} with ${type==='belt'?'a drive / power link':'a rope'}.`);
}

function initPointers() {
  const canvas=$('scene');
  canvas.addEventListener('pointermove',event=>{
    pointerInside=true;pointerWorld=worldPoint(event.clientX,event.clientY);$('cursorCoords').textContent=`X ${pointerWorld.x.toFixed(1)} · Y ${pointerWorld.y.toFixed(1)}`;
    if(ghost){ghost.visible=true;ghost.position.set(snapValue(pointerWorld.x),snapValue(pointerWorld.y),0);ghost.rotation.z=ghostType==='ramp'?-.17:0;}
    if(drag){const x=clamp(snapValue(pointerWorld.x-drag.offset.x),-18,18),y=clamp(snapValue(pointerWorld.y-drag.offset.y),.2,24);drag.next={x,y};drag.moved=Math.abs(x-drag.original.x)+Math.abs(y-drag.original.y)>.02;const mesh=meshes.get(drag.id);if(mesh)mesh.position.set(x,y,0);$('partX').value=x.toFixed(2);$('partY').value=y.toFixed(2);updateSelection();}
  });
  canvas.addEventListener('pointerleave',()=>{pointerInside=false;if(ghost)ghost.visible=false;});
  canvas.addEventListener('pointerdown',event=>{
    if(!ready||event.button!==0)return;canvas.focus();pointerWorld=worldPoint(event.clientX,event.clientY);
    if(tool==='place'&&placement){const type=placement;placePart(type,pointerWorld.x,pointerWorld.y);if(!event.shiftKey){setTool('select');updateInspector();}return;}
    const id=pick(event.clientX,event.clientY);
    if(['rope','belt'].includes(tool)){if(!id)return toast('Click a part to attach the connection.',true);if(!connectionStart){connectionStart=id;selectPart(id);$('connectionHint').textContent=`Now choose the second part for the ${tool}.`;}else{const a=connectionStart;connectParts(a,id,tool);setTool('select');selectPart(id);}return;}
    if(!id){selectPart(null);return;}
    ensureEdit();selectPart(id);const p=layout.parts.find(p=>p.id===id);if(!p)return;
    drag={id,original:{x:p.x,y:p.y},offset:{x:pointerWorld.x-p.x,y:pointerWorld.y-p.y},moved:false};canvas.setPointerCapture(event.pointerId);canvas.style.cursor='grabbing';
  });
  function finishDrag(event){if(!drag)return;const done=drag;drag=null;if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);canvas.style.cursor='default';if(done.moved&&done.next)commit(l=>{const p=l.parts.find(p=>p.id===done.id);if(p)Object.assign(p,done.next);});else syncVisuals(0);}
  canvas.addEventListener('pointerup',finishDrag);canvas.addEventListener('pointercancel',finishDrag);
  canvas.addEventListener('contextmenu',e=>{e.preventDefault();setTool('select');updateInspector();});
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*(e.deltaY>0?.93:1.07),.6,2.5);resizeScene();},{passive:false});
  canvas.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';});
  canvas.addEventListener('drop',e=>{e.preventDefault();const type=e.dataTransfer.getData('text/contraption-part');if(Object.hasOwn(PART_MAP,type)){const p=worldPoint(e.clientX,e.clientY);placePart(type,p.x,p.y);setTool('select');updateInspector();}});
}
function updatePlayUI() {
  $('runButton').innerHTML=icon(running?'pause':'play')+`<span>${running?'Pause machine':machine?.time>0?'Resume machine':'Run machine'}</span><kbd>SPACE</kbd>`;
  $('runState').textContent=running?'IN MOTION':machine?.time>0?'PAUSED':'BUILD MODE';$('stage').classList.toggle('running',running);
  $('buildMode').classList.toggle('active',!running);$('testMode').classList.toggle('active',running);$('buildMode').setAttribute('aria-pressed',!running);$('testMode').setAttribute('aria-pressed',running);
  if(!machine?.goalReached)$('stage').dataset.goal='pending';
}
function run(next=!running) { if(!ready)return;setTool('select');if(next&&machine.time===0)machine.start();running=next;accumulator=0;updatePlayUI();if(soundEnabled&&audioContext?.state==='suspended')audioContext.resume(); }
function stepOne() { if(!ready)return;if(running)run(false);if(machine.time===0)machine.start();for(let i=0;i<4;i++)machine.step(1/120);reconcileMeshes();updatePlayUI(); }
function activatePart(id) { const a=machine.actors.get(id);if(!a)return toast('Select a part to activate.',true);if(!running)run(true);if(poweredTypes.has(a.type)&&machine.setPower)machine.setPower(id,true);else if(triggerTypes.has(a.type)||poweredTypes.has(a.type))machine.activate(id);else if(a.body?.dynamic)machine.world.impulse(a.body,2*(a.def.mass||1),3*(a.def.mass||1));else return toast('This structural part stays fixed. Try a moving part.',true);toast(`Activated ${a.def.name.toLowerCase()}.`); }

function resolveTarget(target) { if(!target||target==='selected'||target==='it')return selected;const ids=layout.parts.filter(p=>p.type===target);return ids.some(p=>p.id===selected)?selected:ids.at(-1)?.id||null; }
function dispatch(action) {
  if(!ready)return toast('The physics engine is still loading.');
  if(action.type==='sequence'){for(const a of action.actions)if(dispatch(a)===false)return false;return true;}
  if(action.type==='unknown')return toast(action.message||'Try “place a ball at 0 10”.',true);
  switch(action.type){
    case 'place':{
      let x=action.x??pointerWorld.x,y=action.y??pointerWorld.y;
      if(action.location){const loc=action.location;if(loc.includes('left'))x=-12;else if(loc.includes('right'))x=12;else if(loc.includes('center')||loc.includes('middle'))x=0;if(loc.includes('top'))y=17;else if(loc.includes('bottom'))y=4;else if(loc.includes('center')||loc.includes('middle'))y=11;}
      if(action.relative){const id=resolveTarget(action.relative.target),p=layout.parts.find(p=>p.id===id);if(!p)return toast('Place or select the reference part first.',true);x=p.x;y=p.y;const a=PART_MAP[action.partId],b=PART_MAP[p.type];const dx=((a?.width||1)+(b?.width||1))/2+.6,dy=((a?.height||1)+(b?.height||1))/2+.5;const dir=action.relative.direction;if(['above','up','top'].includes(dir))y+=dy;else if(['below','under','down','bottom'].includes(dir))y-=dy;else if(dir.includes('left'))x-=dx;else if(dir.includes('right'))x+=dx;}
      setTool('select');if(placePart(action.partId,x,y,action.count||1)===false)return false;updateInspector();break;
    }
    case 'rotate':{const id=resolveTarget(action.target);if(!id)return toast('Choose a part to rotate first.',true);selectPart(id);rotateSelected(action.angle);break;}
    case 'move':{const id=resolveTarget(action.target);if(!id)return toast('Choose a part to move first.',true);selectPart(id);moveSelected(action.dx||0,action.dy||0);break;}
    case 'select':{const id=resolveTarget(action.target);if(!id)return toast('That part is not on the board yet.',true);setTool('select');selectPart(id);toast(`Selected ${PART_MAP[layout.parts.find(p=>p.id===id).type].name.toLowerCase()}.`);break;}
    case 'delete':{const id=resolveTarget(action.target);if(!id)return toast('Choose a part to delete first.',true);selectPart(id);deleteSelected();break;}
    case 'activate':{const id=resolveTarget(action.target);if(!id)return toast('Choose a part to activate first.',true);activatePart(id);break;}
    case 'power':{const id=resolveTarget(action.target);if(!id)return toast('That device is not on the board.',true);if((running||machine.time>0)&&machine.setPower){machine.setPower(id,!!action.value);toast(`Device switched ${action.value?'on':'off'}.`);}else commit(l=>{l.parts.find(p=>p.id===id).powered=!!action.value;},'Starting power updated.');break;}
    case 'connect':{const a=resolveTarget(action.a),b=resolveTarget(action.b);if(!a||!b)return toast('Place both parts before connecting them.',true);connectParts(a,b,action.kind||'belt');break;}
    case 'run':run(true);toast('Machine running.');break;
    case 'pause':run(false);toast('Machine paused.');break;
    case 'reset':resetSimulation(true);updateMachineHeading();break;
    case 'undo':undo();break;case 'redo':redo();break;
    case 'clear':loadDemo('blank');break;
    case 'gravity':setGravity(action.value);toast(`Gravity set to ${gravity.toFixed(1)}.`);break;
    case 'speed':speed=action.value;$('speedSelect').value=speed;toast(`Playback at ${speed}× speed.`);break;
    case 'demo':loadDemo(action.id);break;
    case 'tool':setTool(action.tool);toast(`Click two parts to connect a ${action.tool}.`);break;
    case 'help':$('helpDialog').showModal();break;
    default:toast('Try “place a bowling ball at 0 15”.',true);
  }
  return true;
}
function submitCommand(text) { if(!text.trim())return;const action=parseCommand(text,{parts:PARTS});dispatch(action);if(action.type!=='unknown')$('commandInput').value=''; }
function setGravity(value) { gravity=clamp(Number(value)||0,0,20);$('gravityInput').value=gravity;$('gravityValue').textContent=gravity.toFixed(1);machine?.setGravity(gravity);if(layout){layout.gravity=gravity;persist();} }

function initUI() {
  $('runButton').onclick=()=>run();$('resetButton').onclick=()=>{resetSimulation(true);updateMachineHeading();};$('buildMode').onclick=()=>{resetSimulation();updateMachineHeading();};$('testMode').onclick=()=>run(true);$('stepButton').onclick=stepOne;
  $('demoSelect').onchange=e=>loadDemo(e.target.value);$('clearButton').onclick=()=>loadDemo('blank');
  $('selectTool').onclick=()=>{setTool('select');updateInspector();};$('ropeTool').onclick=()=>setTool('rope');$('beltTool').onclick=()=>setTool('belt');
  $('undoButton').onclick=undo;$('redoButton').onclick=redo;
  $('snapButton').onclick=()=>{snap=!snap;$('snapButton').classList.toggle('active',snap);$('snapButton').setAttribute('aria-pressed',snap);toast(`Grid snapping ${snap?'on':'off'}.`);};
  $('zoomIn').onclick=()=>{zoom=clamp(zoom*1.15,.6,2.5);resizeScene();};$('zoomOut').onclick=()=>{zoom=clamp(zoom/1.15,.6,2.5);resizeScene();};$('fitButton').onclick=()=>{zoom=1;resizeScene();};
  $('closeInspector').onclick=()=>selectPart(null);$('rotateLeft').onclick=()=>rotateSelected(15);$('rotateRight').onclick=()=>rotateSelected(-15);$('deleteButton').onclick=deleteSelected;$('duplicateButton').onclick=duplicateSelected;
  for(const [input,key]of [['partX','x'],['partY','y'],['partAngle','angle']])$(input).onchange=()=>{const n=Number($(input).value);if(!Number.isFinite(n))return updateInspector();commit(l=>{const p=l.parts.find(p=>p.id===selected);if(p)p[key]=key==='angle'?n*RAD:clamp(n,key==='x'?-18:.2,key==='x'?18:24);});};
  $('partPowered').onchange=e=>commit(l=>{const p=l.parts.find(p=>p.id===selected);if(p)p.powered=e.target.checked;});$('triggerButton').onclick=()=>activatePart(selected);
  $('gravityInput').oninput=e=>setGravity(e.target.value);$('speedSelect').onchange=e=>{speed=Number(e.target.value);};
  $('dismissSuccess').onclick=()=>$('successCard').hidden=true;
  $('showParts').onclick=()=>$('partsPanel').classList.add('open');$('hideParts').onclick=()=>$('partsPanel').classList.remove('open');
  for(const id of ['helpButton','homeButton','shortcutsButton'])$(id).onclick=()=>$('helpDialog').showModal();
  for(const id of ['closeHelp','letsBuild'])$(id).onclick=()=>$('helpDialog').close();
  $('helpDialog').addEventListener('click',e=>{if(e.target===$('helpDialog')){const r=$('helpDialog').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('helpDialog').close();}});
  $('retryButton').onclick=()=>location.reload();
  $('soundButton').onclick=()=>{soundEnabled=!soundEnabled;$('soundButton').innerHTML=icon(soundEnabled?'sound':'mute');$('soundButton').setAttribute('aria-label',soundEnabled?'Mute sound effects':'Enable sound effects');$('soundButton').title=soundEnabled?'Mute sound effects':'Enable sound effects';if(soundEnabled)sound('activate');toast(`Sound effects ${soundEnabled?'on':'off'}.`);};$('soundButton').innerHTML=icon('mute');
  $('saveButton').onclick=()=>{const blob=new Blob([JSON.stringify({...layout,gravity},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='my-contraption.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);toast('Machine file downloaded.');};
  $('loadButton').onclick=()=>$('fileInput').click();$('fileInput').onchange=async()=>{const file=$('fileInput').files[0];if(!file)return;try{if(file.size>512000)throw new Error('Choose a machine file smaller than 500 KB.');const data=normalizeLayout(JSON.parse(await file.text()));changeLayout(data,'Your machine is back on the workbench.');}catch(err){toast(err.message||'That machine file could not be opened.',true);}finally{$('fileInput').value='';}};
  $('commandForm').onsubmit=e=>{e.preventDefault();submitCommand($('commandInput').value);};document.querySelectorAll('[data-command]').forEach(b=>b.onclick=()=>{submitCommand(b.dataset.command);});
  const speech=new SpeechController({onTranscript(text,final){$('commandInput').value=text;},onState(status,message){const listening=status==='listening'||status==='starting';$('micButton').classList.toggle('listening',listening);$('micButton').setAttribute('aria-label',listening?'Stop voice control':'Start voice control');$('voiceStatus').textContent=message|| (listening?'Listening…':'Click the mic to speak, or type below');if(status==='error')toast(message,true);},onCommand:submitCommand});
  if(!speech.supported){$('micButton').classList.add('unavailable');$('voiceStatus').textContent='Voice needs Chrome or Edge. Typed commands work here.';}
  $('micButton').onclick=()=>{if(!speech.supported){toast('Voice recognition is unavailable in this browser. Type the same command below.',true);$('commandInput').focus();}else speech.toggle();};
  window.addEventListener('pagehide',()=>speech.stop());
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||!ready||$('helpDialog').open||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName))return;
    if(museumFrame&&(e.code==='Space'||e.code.startsWith('Arrow')))return;
    if(e.code==='Space'){if(['BUTTON','A'].includes(document.activeElement.tagName))return;e.preventDefault();run();}
    else if(e.key==='Escape'){setTool('select');selectPart(null);$('partsPanel').classList.remove('open');}
    else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();deleteSelected();}
    else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();}
    else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='d'){e.preventDefault();duplicateSelected();}
    else if(e.key.toLowerCase()==='r')rotateSelected(e.shiftKey?-15:15);
    else if(e.key==='ArrowLeft'){e.preventDefault();moveSelected(-.25,0);}
    else if(e.key==='ArrowRight'){e.preventDefault();moveSelected(.25,0);}
    else if(e.key==='ArrowUp'){e.preventDefault();moveSelected(0,.25);}
    else if(e.key==='ArrowDown'){e.preventDefault();moveSelected(0,-.25);}
  });
  document.addEventListener('visibilitychange',()=>{accumulator=0;previousFrame=performance.now();if(document.hidden&&running){run(false);toast('Paused while you were away.');}});
}
function frame(now) {
  const dt=Math.min((now-previousFrame)/1000,.075);previousFrame=now;
  try {
    if(ready&&running){accumulator=Math.min(accumulator+dt*speed,.12);let n=0;while(accumulator>=1/120&&n<16){machine.step(1/120);accumulator-=1/120;n++;}}
    if(ready){syncVisuals(dt);updateParticles(dt);$('elapsed').textContent=machine.time.toFixed(2).padStart(5,'0');}
    renderer?.render(scene,camera);
  }catch(error){console.error('Simulation paused',error);running=false;updatePlayUI();toast('Simulation paused after an error. Reset the machine to continue.',true);}
  requestAnimationFrame(frame);
}

async function boot() {
  try {
    initPalette();initScene();initUI();initPointers();requestAnimationFrame(frame);
    machine=await createMachine({onEvent:onMachineEvent});
    let saved=null;try{const raw=localStorage.getItem(STORE_KEY);if(raw)saved=normalizeLayout(JSON.parse(raw));}catch{/* Invalid or unavailable storage does not block the workshop. */}
    if(saved)changeLayout(saved,null,false);else loadDemo('domino',false);
    setReady();updateMachineHeading();updatePlayUI();
  }catch(err){fatal(err);}
}
boot();
