import * as THREE from '/vendor/three.module.js';

// Original stylized Three.js character for a fictional museum role.
// No personal photographs, voice cloning, likeness data, or private information.
const $ = id => document.getElementById(id);
const canvas = $('scene');
const viewport = $('viewport');
let renderer;
let avatar;
let head;
let eyes = [];
let mouth;
let leftArm;
let stars;
let orbitRing;
let speakingUntil = 0;
let wavingUntil = 0;
let yaw = -0.16;
let dragging = false;
let dragX = 0;
let lastReply = '';
let aiEnabled = false;
let chatBusy = false;
const turns = [];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x141528);
scene.fog = new THREE.FogExp2(0x141528, 0.032);
const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 75);
camera.position.set(0, 2.5, 7.9);
camera.lookAt(0, 2.08, 0);
const clock = new THREE.Clock();

function material(hex, metalness = 0, roughness = 0.65, emissive = 0x000000) {
  return new THREE.MeshStandardMaterial({ color: hex, metalness, roughness, emissive });
}
function shape(parent, geometry, mat, x, y, z, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}
function sphere(parent, mat, x, y, z, sx, sy = sx, sz = sx) {
  return shape(parent, new THREE.SphereGeometry(1, 24, 18), mat, x, y, z, sx, sy, sz);
}
function tube(parent, points, radius, mat) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  return shape(parent, new THREE.TubeGeometry(curve, 24, radius, 7, false), mat, 0, 0, 0);
}
function createWorld() {
  scene.add(new THREE.HemisphereLight(0xc4b3ff, 0x30222a, 2.25));
  const key = new THREE.DirectionalLight(0xffdfc9, 3.1);
  key.position.set(-3.5, 7, 6);
  scene.add(key);
  const rim = new THREE.PointLight(0x9476ff, 3.6, 10);
  rim.position.set(3, 4, -2);
  scene.add(rim);
  const ground = material(0x1c1832, 0.14, .58);
  shape(scene, new THREE.CylinderGeometry(2.05, 2.18, .22, 64), ground, 0, -0.13, 0);
  const gold = material(0xbfa467, 0.72, 0.35, 0x17100b);
  shape(scene, new THREE.TorusGeometry(1.95, .025, 8, 96), gold, 0, -.005, 0).rotation.x = Math.PI / 2;
  shape(scene, new THREE.CylinderGeometry(1.1, 1.25, .16, 48), material(0x58406a,.35,.4), 0, .03, 0);
  shape(scene, new THREE.TorusGeometry(1.19, .023, 8, 72), gold, 0, .11, 0).rotation.x = Math.PI/2;
  const arch = new THREE.Group();
  arch.position.set(0, 2.4, -2);
  scene.add(arch);
  shape(arch, new THREE.TorusGeometry(2.33, .028, 10, 120), material(0x7658bd,.55,.42,0x2b1762),0,0,0);
  shape(arch, new THREE.TorusGeometry(2.22, .014, 8, 120), material(0xe7c88e,.72,.35,0x39280c),0,0,.02);
  orbitRing = shape(scene,new THREE.TorusGeometry(1.44,.012,6,100), material(0xd2bb83,.4,.38,0x22170e),0,2.18,0);
  orbitRing.rotation.x = Math.PI/2.6;

  const positions = [];
  const colors = [];
  let seed = 71;
  const rand = () => { seed = (seed*16807)%2147483647; return (seed-1)/2147483646; };
  for (let i=0;i<180;i++) {
    const r = 2.4 + rand()*4.3;
    const a = rand()*Math.PI*2;
    positions.push(Math.cos(a)*r, rand()*5.7-.5, Math.sin(a)*r-1.6);
    const tint = new THREE.Color().setHSL(.70+rand()*.13, .52+rand()*.23, .60+rand()*.22);
    colors.push(tint.r,tint.g,tint.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  stars = new THREE.Points(geometry, new THREE.PointsMaterial({vertexColors:true,size:.042,transparent:true,opacity:.8,sizeAttenuation:true,depthWrite:false}));
  scene.add(stars);
}
function createAvatar() {
  avatar = new THREE.Group();
  scene.add(avatar);
  const skin = material(0xdba58f,0,.85);
  const blush = material(0xd58b91,0,.8);
  const hair = material(0x49303c,0,.78);
  const hairLight = material(0x725060,0,.72);
  const gown = material(0x5e3b70,.12,.64);
  const panel = material(0x34264c,.23,.48);
  const lace = material(0xeed7ba,.12,.54);
  const metal = material(0xd8b76d,.8,.28,0x1b1000);
  const jewel = material(0x61c9d7,.5,.25,0x103a4a);
  const shoe = material(0x1a1730,.3,.6);
  // Fabric + limbs.
  shape(avatar,new THREE.CylinderGeometry(.36,.95,1.72,40),gown,0,1.04,0);
  shape(avatar,new THREE.CylinderGeometry(.33,.7,1.51,36),panel,0,.99,.05,.9,1,1);
  shape(avatar,new THREE.CylinderGeometry(.54,.38,1.08,32),gown,0,2.20,0);
  shape(avatar,new THREE.CylinderGeometry(.19,.21,.21,20),skin,0,2.86,0);
  shape(avatar,new THREE.CylinderGeometry(.42,.48,.055,36),metal,0,1.93,.03);
  shape(avatar,new THREE.ConeGeometry(.26,.45,24),lace,0,2.26,.41);
  sphere(avatar,metal,0,2.21,.54,.084);
  sphere(avatar,jewel,0,2.21,.585,.051);
  for (const side of [-1,1]) {
    shape(avatar,new THREE.CylinderGeometry(.15,.18,.52,18),panel,side*.29,.44,.06);
    sphere(avatar,shoe,side*.28,.17,.23,.22,.13,.36);
    const arm = new THREE.Group();
    arm.position.set(side*.51,2.62,0);
    avatar.add(arm);
    shape(arm,new THREE.CylinderGeometry(.18,.12,.75,24),gown,side*.055,-.38,0);
    sphere(arm,skin,side*.065,-.80,.045,.12,.15,.12);
    shape(arm,new THREE.CylinderGeometry(.185,.21,.09,24),lace,side*.055,-.70,0);
    if(side===-1) leftArm = arm;
    else arm.rotation.z=-.12;
  }
  head = new THREE.Group();
  head.position.set(0,3.08,0);
  avatar.add(head);
  sphere(head,hair,0,.095,-.15,.49,.58,.45);
  sphere(head,skin,0,0,.09,.392,.48,.345);
  sphere(head,hair,0,.39,-.015,.445,.20,.38);
  // Side locks, asymmetric to keep the character recognizably stylized rather than photoreal.
  for(const side of [-1,1]) {
    sphere(head,hair,side*.375,-.08,-.035,.155,.43,.21);
    sphere(head,hairLight,side*.38,-.25,-.002,.09,.31,.16);
    sphere(head,skin,side*.40,-.03,.095,.065,.12,.055);
  }
  sphere(head,hair,-.22,.30,.335,.21,.13,.10);
  sphere(head,hair,.19,.31,.28,.22,.11,.11);
  const white = material(0xf4e9e5,0,.75);
  const iris = material(0x6594a3,0,.2);
  const pupil = material(0x171a2f,0,.2);
  for(const side of [-1,1]) {
    const eye = new THREE.Group();
    eye.position.set(side*.174,.052,.392);
    head.add(eye);
    sphere(eye,white,0,0,0,.089,.062,.031);
    sphere(eye,iris,side*.007,-.005,.025,.044,.044,.023);
    sphere(eye,pupil,side*.007,-.004,.046,.024,.031,.013);
    eyes.push(eye);
    tube(head,[[side*.09,.19,.395],[side*.16,.22,.406],[side*.24,.18,.36]],.012,hair);
    sphere(head,blush,side*.265,-.096,.35,.086,.045,.018);
  }
  sphere(head,skin,0,-.06,.437,.06,.09,.064);
  mouth = tube(head,[[-.085,-.205,.406],[0,-.226,.443],[.085,-.205,.406]],.014,material(0x914954,0,.5));
  // Royal crest.
  shape(head,new THREE.TorusGeometry(.34,.034,10,40),metal,0,.55,-.005).rotation.x=Math.PI/2;
  for(let i=-2;i<=2;i++) {
    const x=i*.145;
    shape(head,new THREE.ConeGeometry(.070,i===0?.30:.20,12),metal,x,.66+(i===0?.04:0),.01);
    sphere(head,jewel,x,.72+(i===0?.10:0),.068,.030);
  }
  sphere(head,jewel,0,.59,.335,.058,.08,.023);
}
function initGraphics() {
  try {
    renderer = new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.8));
    renderer.setSize(viewport.clientWidth,viewport.clientHeight,false);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    createWorld();createAvatar();
    const resize = () => {
      const width=Math.max(1,viewport.clientWidth),height=Math.max(1,viewport.clientHeight);
      camera.aspect=width/height;camera.updateProjectionMatrix();renderer.setSize(width,height,false);
    };
    if('ResizeObserver' in window)new ResizeObserver(resize).observe(viewport);
    else window.addEventListener('resize',resize);
    resize();
    let frame=0;
    const animate=()=>{
      requestAnimationFrame(animate);
      if(document.hidden)return;
      const t=clock.getElapsedTime();
      if(!reduceMotion) {
        avatar.position.y=Math.sin(t*1.2)*.026;
        head.rotation.y=Math.sin(t*.7)*.07;
        head.rotation.z=Math.sin(t*.5)*.015;
        stars.rotation.y=t*.005;
        orbitRing.rotation.z=t*.12;
      }
      avatar.rotation.y=yaw;
      const blinking = reduceMotion ? false : (t%5.3<.12);
      eyes.forEach(eye=>eye.scale.y=blinking?.09:1);
      const speaking = performance.now()<speakingUntil;
      mouth.scale.y=speaking?1.65:1;
      if(leftArm) leftArm.rotation.z=(performance.now()<wavingUntil) ? .75+Math.sin(t*13)*.25 : -.1;
      renderer.render(scene,camera);
      frame++;
    };
    animate();
  } catch(error) {
    $('scene-message').textContent='3D rendering is unavailable in this browser. Text conversation remains available.';
    canvas.style.display='none';
    console.warn('Three.js curator setup failed:',error);
  }
}
canvas.addEventListener('pointerdown',e=>{dragging=true;dragX=e.clientX;try{canvas.setPointerCapture(e.pointerId)}catch{}});
canvas.addEventListener('pointermove',e=>{if(!dragging)return;yaw+=(e.clientX-dragX)*.012;dragX=e.clientX});
canvas.addEventListener('pointerup',()=>dragging=false);
canvas.addEventListener('pointercancel',()=>dragging=false);
canvas.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){yaw-=.15;e.preventDefault()}if(e.key==='ArrowRight'){yaw+=.15;e.preventDefault()}});
$('wave').onclick=()=>{wavingUntil=performance.now()+1900};
$('turn').onclick=()=>{yaw+=Math.PI};
$('reset-camera').onclick=()=>{yaw=-.16};

function append(role, content, note='') {
  const item=document.createElement('div');
  item.className='message '+(role==='user'?'user':'curator');
  const who=document.createElement('span');
  who.className='who';
  who.textContent=role==='user'?'You':(note||'Fictional empress curator');
  item.append(who, document.createTextNode(content));
  $('messages').appendChild(item);
  $('messages').scrollTop=$('messages').scrollHeight;
}
function guidedReply(message){
  const t=message.toLowerCase();
  if(/(real|actually|know her|lauren whiting|her opinion|she think|love me|relationship|contact her|where is she)/.test(t)){
    return 'I’m a fictional museum curator, not the real Lauren Whiting. I don’t know her thoughts or feelings. But we can explore your idea together through art, writing, and the exhibits.';
  }
  if(/(flag|ctf|stripe|rot13|recon|sanitize|password|security|puzzle)/.test(t)){
    return 'Our four-sided Empress Protocol is a creative security puzzle. Begin with ROT13, then practice safe rendering, recording consent, and file verification. The exhibit is at /visualizations/empress-protocol-ctf.html. Which flag are you working on?';
  }
  if(/(essay|write|writing|persuad|argument|speech)/.test(t)){
    return 'Try an opening image, one clear thesis, two concrete examples, and the strongest objection you can answer fairly. For your essay, what change in the world matters most—and what would persuade someone who disagrees?';
  }
  if(/(art|drawing|paint|laugh|funny|rena|picture)/.test(t)){
    return 'A great visual joke joins two ideas that ordinarily never meet: a solemn monarch with a silly predicament. What if the official museum guide were an octopus wearing eight tiny crowns?';
  }
  if(/(podcast|cordelia|voice|speak|audio)/.test(t)){
    return 'Open with a question, tell a short surprising story, and close with one idea the listener can repeat. What is the one discovery your audience should remember after 60 seconds?';
  }
  if(/(exhibit|museum|gallery|pensieve|explore|tour|recommend)/.test(t)){
    return 'Start with the Empress Protocol if you want a challenge, or Living Pensieve if you want to turn an idea into a glowing world. For broader exploration, open /gallery.html. Are you in the mood for art, puzzles, or immersive simulations?';
  }
  if(/(city|future|helios|civic|simulate|policy|world)/.test(t)){
    return 'A compelling future needs both imagination and a way to test its consequences. We could sketch a small neighborhood, simulate several outcomes, and compare what residents gain or lose. What assumption would you test first?';
  }
  if(/(privacy|consent|trust|memory)/.test(t)){
    return 'The difference between a memory, a recording, and a simulation is important. A good museum labels what is known, imagined, and uncertain—and never treats someone else’s life as an exhibit without permission. What should this artifact preserve?';
  }
  return 'I’m listening. As your fictional curator, I’d begin by asking: what is the most surprising part of that idea, and how would we make it visible as an exhibit? We can turn it into a story, a drawing, or a small simulation.';
}
const conversationEndpoint='/api/empress-curator/conversation';
async function getMode() {
  try{
    const response=await fetch('/api/empress-curator/config',{cache:'no-store'});
    if(!response.ok)throw new Error('not available');
    const data=await response.json();
    aiEnabled=data.aiEnabled===true;
    $('mode').textContent=aiEnabled?'AI conversation available · fictional character':'Guided conversation · on-device replies';
    $('status').textContent=aiEnabled?'Sending a message uses the museum’s OpenAI-powered server.':'Guided responses run locally in your browser.';
  }catch{
    aiEnabled=false;
    $('mode').textContent='Guided conversation · on-device replies';
    $('status').textContent='AI server unavailable; local guided conversation works.';
  }
}
async function aiReply(message, history) {
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),18000);
  try {
    const r=await fetch(conversationEndpoint,{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({message,history}),
      signal:controller.signal
    });
    const data=await r.json().catch(()=>({}));
    if(!r.ok||typeof data.reply!=='string'||!data.reply.trim()) throw new Error(data.error?.message || 'AI conversation unavailable');
    return data.reply;
  }finally{clearTimeout(timeout)}
}
async function sendMessage(message) {
  const text=message.trim();
  if(!text||chatBusy)return;
  if(text.length>1200){$('status').textContent='Please shorten the message to 1,200 characters.';return}
  chatBusy=true;$('send').disabled=true;
  const history=turns.slice(-8);
  append('user',text);turns.push({role:'user',content:text});
  $('status').textContent='The curator is thinking…';
  let reply,source;
  if(aiEnabled){
    try{reply=await aiReply(text,history);source='AI fictional curator'}
    catch(e){
      aiEnabled=false;reply=guidedReply(text);source='Guided fallback';
      $('mode').textContent='Guided conversation · AI temporarily unavailable';
      $('status').textContent='AI request failed; using local guided replies. No transcript was saved by the exhibit.';
    }
  } else {reply=guidedReply(text);source='Guided fictional curator'}
  append('assistant',reply,source);turns.push({role:'assistant',content:reply});
  lastReply=reply;
  speakingUntil=performance.now()+1100;
  wavingUntil=performance.now()+900;
  if(aiEnabled||source!=='Guided fallback') $('status').textContent=aiEnabled?'AI response received. No conversation history is stored by the exhibit.':'Guided response · conversation remains in this page.';
  chatBusy=false;$('send').disabled=false;
  $('input').focus();
}
$('chat-form').addEventListener('submit',e=>{e.preventDefault();const value=$('input').value;$('input').value='';sendMessage(value)});
$('input').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('chat-form').requestSubmit()}});
document.querySelectorAll('[data-prompt]').forEach(b=>b.addEventListener('click',()=>sendMessage(b.dataset.prompt)));
$('hear').onclick=()=>{
  if(!lastReply||!('speechSynthesis' in window)){ $('status').textContent='No reply to read, or speech synthesis is unavailable.';return; }
  speechSynthesis.cancel();
  const utterance=new SpeechSynthesisUtterance(lastReply);
  utterance.rate=.95;utterance.pitch=1;utterance.volume=.9;
  utterance.onstart=()=>{speakingUntil=Number.POSITIVE_INFINITY};
  utterance.onend=()=>{speakingUntil=0};
  utterance.onerror=()=>{speakingUntil=0};
  speechSynthesis.speak(utterance);
};
// Dictation is explicitly opt-in and depends on the browser's speech service.
const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
let recognition=null;
$('dictate').onclick=()=>{
  if(!Recognition){$('status').textContent='Speech recognition is unavailable here. Please type instead.';return}
  if(recognition){recognition.stop();return}
  try{
    const session=new Recognition();
    recognition=session;
    session.lang='en-US';session.continuous=false;session.interimResults=false;
    session.onresult=e=>{
      let text='';
      for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)text+=e.results[i][0].transcript+' ';
      if(text){$('input').value=($('input').value?$('input').value+' ':'')+text.trim();$('input').focus()}
    };
    session.onerror=e=>{$('status').textContent='Dictation unavailable ('+e.error+'). You can type instead.'};
    session.onend=()=>{recognition=null;$('dictate').textContent='🎙 Dictate'};
    session.start();
    $('dictate').textContent='Stop dictation';
    $('status').textContent='Listening with browser speech recognition. Click Stop dictation when done.';
  }catch(e){recognition=null;$('status').textContent='Microphone could not start. Please type your message.'}
};
window.addEventListener('pagehide',()=>{
  if(recognition){try{recognition.stop()}catch{}}
  if('speechSynthesis' in window)speechSynthesis.cancel();
});
append('assistant','Welcome to the Digital Pensieve. I’m Empress Curator Lauren Whiting—a fictional guide, not the real person. Shall we explore the four flags, workshop a new idea, or choose an artwork to visit?','Fictional curator · introduction');
initGraphics();getMode();
