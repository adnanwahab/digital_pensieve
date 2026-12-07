import { createEngine } from './engine.js';
import { SPELLS, COMBOS, initialState, applyCommand, describeState } from './spells.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const isEmbedded = (()=>{try{return window.self!==window.top;}catch{return true;}})();
$('#embeddedLaunch').hidden = !isEmbedded;
$('#noticeOpenFullPage').hidden = !isEmbedded;
const icons = {
  dragon:'<path d="m4 18 3-6-3-5 6 2 4-5 1 5 5-2-2 5 3 4-6-1-3 5-2-4-6 2Z"/><path d="m8 13 5-2 2 3m-2-3 3-2"/>',
  tornado:'<path d="M3 5h18M5 9h14M7 13h10M9 17h6m-4 4h2"/>',
  shield:'<path d="M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-5"/>',
  galaxy:'<ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-35 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(35 12 12)"/><circle cx="12" cy="12" r="2"/>',
  orb:'<circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="4" ry="8"/><path d="M4 12h16"/>',
  fire:'<path d="M13 2c1 7-4 6-3 10-2-1-3-3-3-3s-4 5-2 9c3 6 13 4 14-2 1-4-2-7-3-8 0 4-2 4-2 4 1-4 1-6-1-10Z"/><path d="M10 21c-3-5 1-6 2-8 0 3 4 5 2 8"/>',
  snow:'<path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4M20 14l-4 1 1 4M4 14l4 1-1 4M20 10l-4-1 1-4"/>',
  bolt:'<path d="m14 2-9 12h6l-1 8 9-12h-6l1-8Z"/>',
  scatter:'<circle cx="12" cy="12" r="2"/><path d="m8 8-5-5m0 4V3h4m9 5 5-5m-4 0h4v4M8 16l-5 5m0-4v4h4m9-5 5 5m-4 0h4v-4"/>',
  gather:'<circle cx="12" cy="12" r="2"/><path d="m3 3 5 5m-4 0h4V4m13-1-5 5m0-4v4h4M3 21l5-5m-4 0h4v4m13 1-5-5m0 4v-4h4"/>',
  mic:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M6 10v2a6 6 0 0 0 12 0v-2m-6 8v3m-3 0h6"/>',
  sound:'<path d="m11 4-5 4H3v8h3l5 4V4Zm4 4a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute:'<path d="m11 4-5 4H3v8h3l5 4V4Zm5 5 5 6m0-6-5 6"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.2 9a3 3 0 0 1 5.8 1c0 2-3 2-3 4m0 3h.01"/>',
  fullscreen:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  reset:'<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
  pause:'<path d="M8 4v16m8-16v16"/>',
  play:'<path d="m7 3 14 9-14 9V3Z"/>',
  cursor:'<path d="m4 3 5 17 3-7 7-3L4 3Zm8 10 5 6"/>',
  aether:'<path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.aether}</svg>`;
$$('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
$('#soundButton').innerHTML = icon('mute');
$('#helpButton').innerHTML = icon('help');
$('#fullscreenButton').innerHTML = icon('fullscreen');

let engine = null;
let state = { ...initialState };
let tab = 'form';
let paused = false;
let soundOn = false;
let audioContext;
let recognition;
let listening = false;
let microphoneWanted = false;
let startingRecognition = false;
let recognitionRestart = null;
let finalizedResults = new Set();
let pendingFreeze = 0;
let castRevision = 0;
let engineReady = false;
let discoverySet = new Set();
try { discoverySet = new Set(JSON.parse(localStorage.getItem('voice-sorcerer-discoveries-v1') || '[]')); } catch {}
const knownComboIds = new Set(COMBOS.map(c => c.id));
discoverySet = new Set([...discoverySet].filter(id => knownComboIds.has(id)));

const cardSets = {
  form:[
    {name:'Dragon',hint:'“form a dragon”',command:'form a dragon',icon:'dragon',key:'1',isActive:s=>s.form==='dragon'},
    {name:'Tornado',hint:'“summon a tornado”',command:'summon a tornado',icon:'tornado',key:'2',isActive:s=>s.form==='tornado'},
    {name:'Shield',hint:'“shield”',command:'shield',icon:'shield',key:'3',isActive:s=>s.form==='shield'},
    {name:'Galaxy',hint:'“galaxy”',command:'galaxy',icon:'galaxy',key:'4',isActive:s=>s.form==='galaxy'}
  ],
  element:[
    {name:'Fire',hint:'“ignite”',command:'ignite',icon:'fire',isActive:s=>s.element==='fire'},
    {name:'Frost',hint:'“freeze”',command:'freeze',icon:'snow',isActive:s=>s.element==='ice'},
    {name:'Lightning',hint:'“lightning”',command:'lightning',icon:'bolt',isActive:s=>s.element==='lightning'},
    {name:'Aether',hint:'clear the element',command:'aether',icon:'aether',isActive:s=>s.element==='aether'}
  ],
  force:[
    {name:'Vortex',hint:'“add a tornado”',command:'add a tornado',icon:'tornado',isActive:s=>s.force==='vortex'},
    {name:'Scatter',hint:'“scatter”',command:'scatter',icon:'scatter',isActive:s=>s.force==='repel'},
    {name:'Gather',hint:'“gather”',command:'gather',icon:'gather',isActive:s=>s.force==='attract'},
    {name:'Stillness',hint:'clear the force',command:'calm',icon:'orb',isActive:s=>s.force==='none'}
  ]
};

function renderCards(){
  const grid = $('#spellGrid');
  grid.innerHTML='';
  for(const card of cardSets[tab]){
    const button=document.createElement('button');
    button.className=`spell-card${card.isActive(state)?' active':''}`;
    button.setAttribute('aria-pressed',String(card.isActive(state)));
    button.innerHTML=`<span class="spell-card-icon">${icon(card.icon)}</span><span><span class="spell-card-title">${card.name}</span><small>${card.hint}</small></span>${card.key?`<kbd>${card.key}</kbd>`:''}`;
    button.addEventListener('click',()=>cast(card.command));
    grid.append(button);
  }
}
const titleCase=value=>value ? value.charAt(0).toUpperCase()+value.slice(1):'None';
function updateUI(){
  const desc=describeState(state);
  $('#sceneTitle').textContent=desc.title;
  $('#sceneSubtitle').textContent=desc.subtitle;
  $('#activeForm').textContent=titleCase(state.form);
  $('#activeElement').textContent=titleCase(state.element);
  $('#activeForce').textContent=({none:'None',repel:'Repulsion',attract:'Attraction',vortex:'Vortex'})[state.force];
  $('#liveState').textContent=state.frozen?'FROZEN':paused?'PAUSED':'FLOWING';
  $('#liveState').classList.toggle('frozen',state.frozen);
  $('#freezeLabel').textContent=state.frozen?'Release time':'Freeze time';
  $('#freezeButton').classList.toggle('active',state.frozen);
  $('#freezeButton').setAttribute('aria-pressed',String(state.frozen));
  $('#sceneEyebrow').textContent=state.frozen?'A MOMENT, HELD FOREVER':state.force!=='none'?'MAGIC IN MOTION':'YOUR CREATION';
  $('#discoveryCount').textContent=discoverySet.size;
  const countButton=$('#discoveriesButton');
  countButton.lastElementChild.textContent=` / ${COMBOS.length}`;
  countButton.setAttribute('aria-label',`${discoverySet.size} of ${COMBOS.length} combinations discovered`);
  renderCards();
}
function toast(message,type='normal'){
  $('#toastText').textContent=message;
  $('#castToast').className=`cast-toast ${type}`;
  $('#toastIcon').textContent=type==='error'?'◇':'✦';
}
function notice(message){
  $('#systemNoticeText').textContent=message;
  $('#systemNotice').hidden=false;
}
function soundCast(kind='aether'){
  if(!soundOn)return;
  try{
    audioContext ||= new (window.AudioContext||window.webkitAudioContext)();
    audioContext.resume();
    const now=audioContext.currentTime;
    const freq=({fire:130.81,ice:523.25,lightning:369.99,aether:261.63})[kind]||261.63;
    [1,1.5,2].forEach((ratio,i)=>{
      const osc=audioContext.createOscillator();
      const gain=audioContext.createGain();
      osc.type='sine';osc.frequency.setValueAtTime(freq*ratio*.9,now);osc.frequency.exponentialRampToValueAtTime(freq*ratio,now+.18);
      gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.035/(i+1),now+.04);gain.gain.exponentialRampToValueAtTime(.0001,now+1.4);
      osc.connect(gain);gain.connect(audioContext.destination);osc.start(now+i*.035);osc.stop(now+1.5);
    });
  }catch{}
}
function cast(text,{fresh=false}={}){
  if(!text.trim())return;
  const result=applyCommand(text,fresh?{...initialState,burst:state.burst}:state);
  if(!result.recognized){toast(result.message||'Try “dragon”, “shield”, “tornado”, “ignite”, or “freeze”.','error');return;}
  const revision=++castRevision;
  cancelAnimationFrame(pendingFreeze);
  if(paused){paused=false;engine?.setPaused(false);updatePause();}
  // A compound spell must form its new sculpture before freezing it. Count
  // animation time, with the same frame clamp as the engine, rather than wall
  // time so a slow or hidden tab cannot freeze a half-formed recipe.
  if(result.state.frozen && (result.state.form!==state.form || result.state.force!==state.force)){
    state={...result.state,frozen:false};
    engine?.setSpell(state);updateUI();soundCast('ice');
    toast(`Forming ${titleCase(state.form)}… then holding it in ice.`);
    let elapsed=0,last=performance.now();
    const settle=(now)=>{
      if(revision!==castRevision)return;
      if(!document.hidden&&!paused)elapsed+=Math.min((now-last)/1000,.04);
      last=now;
      if(elapsed<1.8){pendingFreeze=requestAnimationFrame(settle);return;}
      finishCast(result);
    };
    pendingFreeze=requestAnimationFrame(settle);
    return;
  }
  finishCast(result);
}
function finishCast(result){
  state={...result.state};
  engine?.setSpell(state);
  soundCast(state.element);
  let message=result.message||result.title||'Spell cast.';
  let type='normal';
  if(result.combo && !discoverySet.has(result.combo.id)){
    discoverySet.add(result.combo.id);
    try{localStorage.setItem('voice-sorcerer-discoveries-v1',JSON.stringify([...discoverySet]));}catch{}
    message=`Discovered ${result.combo.name} · ${result.combo.description}`;
    type='new-combo';
  }
  toast(message,type);
  updateUI();
  if($('#discoveriesDialog').open)renderDiscoveries();
}

$$('[data-tab]').forEach(button=>button.addEventListener('click',()=>{
  tab=button.dataset.tab;
  $$('[data-tab]').forEach(b=>b.setAttribute('aria-selected',String(b===button)));
  $('#spellGrid').setAttribute('aria-labelledby',button.id);
  renderCards();
}));
$$('[data-tab]').forEach(button=>button.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();const tabs=$$('[data-tab]');const i=tabs.indexOf(button);
  const next=event.key==='Home'?0:event.key==='End'?2:(i+(event.key==='ArrowRight'?1:2))%3;
  tabs[next].click();tabs[next].focus();
}));
$('#freezeButton').addEventListener('click',()=>cast(state.frozen?'thaw':'freeze'));
$('#resetButton').addEventListener('click',()=>cast('reset'));
$('#power').addEventListener('input',event=>{const n=Number(event.target.value);$('#powerValue').textContent=`${n}%`;engine?.setPower(n/100);});
$('#commandForm').addEventListener('submit',event=>{event.preventDefault();cast($('#commandInput').value);$('#commandInput').value='';});
$$('[data-recipe]').forEach(button=>button.addEventListener('click',()=>{
  const command=({'dragon fire':'form a dragon and ignite','tornado ice':'summon a tornado and freeze','shield lightning':'shield and lightning'})[button.dataset.recipe];
  cast(command,{fresh:true});
}));

function renderDiscoveries(){
  const grid=$('#discoveryGrid');grid.innerHTML='';
  for(const combo of COMBOS){
    const found=discoverySet.has(combo.id);
    const article=document.createElement('article');article.className=`discovery-item${found?' discovered':''}`;
    const tag=document.createElement('div');tag.className='discovery-state';tag.textContent=found?'DISCOVERED':'WAITING TO BE DISCOVERED';
    const h3=document.createElement('h3');h3.textContent=found?combo.name:'An unknown magic';
    const p=document.createElement('p');p.textContent=found?combo.description:(Array.isArray(combo.recipe)?combo.recipe.join(' + '):combo.recipe);
    const btn=document.createElement('button');btn.textContent=found?'Cast again':`Try ${Array.isArray(combo.recipe)?combo.recipe.join(' + '):combo.recipe}`;
    btn.addEventListener('click',()=>{$('#discoveriesDialog').close();cast(combo.command,{fresh:true});});
    article.append(tag,h3,p,btn);grid.append(article);
  }
}
function openDiscoveries(){renderDiscoveries();$('#discoveriesDialog').showModal();}
$('#discoveriesButton').addEventListener('click',openDiscoveries);
$('#allDiscoveriesButton').addEventListener('click',openDiscoveries);
$('#helpButton').addEventListener('click',()=>$('#helpDialog').showModal());
$$('[data-close-dialog]').forEach(button=>button.addEventListener('click',()=>document.getElementById(button.dataset.closeDialog).close()));
$$('dialog').forEach(dialog=>dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}));
$('#noticeClose').addEventListener('click',()=>$('#systemNotice').hidden=true);
$('#soundButton').addEventListener('click',()=>{soundOn=!soundOn;$('#soundButton').setAttribute('aria-pressed',String(soundOn));$('#soundButton').setAttribute('aria-label',soundOn?'Mute spell sounds':'Enable spell sounds');$('#soundButton').innerHTML=icon(soundOn?'sound':'mute');if(soundOn)soundCast();});
$('#fullscreenButton').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{notice('Fullscreen is unavailable in this preview. Open the app directly to use it.');}});
function updatePause(){$('#pauseButton').setAttribute('aria-pressed',String(paused));$('#pauseLabel').textContent=paused?'Resume simulation':'Pause simulation';$('#pauseButton').firstElementChild.innerHTML=icon(paused?'play':'pause');updateUI();}
$('#pauseButton').addEventListener('click',()=>{paused=!paused;engine?.setPaused(paused);updatePause();});
$('#quality').addEventListener('change',async event=>{
  if(!engine)return;
  const select=event.target;select.disabled=true;toast('Reweaving the particle field…');
  try{await engine.setCount(Number(select.value));engine.setSpell(state);toast('Particle field ready. Keep experimenting.');}catch(error){notice(`Could not change particle quality: ${error.message}`);}finally{select.disabled=false;}
});

function updateVoice(){
  $('#micButton').classList.toggle('listening',listening);
  $('#micButton').setAttribute('aria-pressed',String(microphoneWanted));
  $('#micButton').setAttribute('aria-label',microphoneWanted?'Stop voice recognition':'Start voice recognition');
  $('#voiceWave').classList.toggle('active',listening);
  if(listening){$('#voiceTitle').textContent='Speak your spell.';$('#voiceStatus').textContent='Listening… “form a dragon”, “ignite”, “freeze”.';}
  else if(startingRecognition){$('#voiceTitle').textContent='Opening your microphone…';$('#voiceStatus').textContent='Allow microphone access when your browser asks.';}
  else{$('#voiceTitle').textContent='The aether is listening.';$('#voiceStatus').textContent='Enable your mic, or type a spell below.';}
}
function stopRecognition(){microphoneWanted=false;startingRecognition=false;listening=false;clearTimeout(recognitionRestart);try{recognition?.abort();}catch{}updateVoice();}
function microphonePolicyBlocked(){
  try{
    const policy=document.permissionsPolicy||document.featurePolicy;
    return typeof policy?.allowsFeature==='function' && !policy.allowsFeature('microphone');
  }catch{return false;}
}
function microphonePolicyAllowsStart(){
  if(!microphonePolicyBlocked())return true;
  stopRecognition();
  notice(isEmbedded
    ? 'This museum preview does not have microphone permission. Select the painting in the museum, or open the full page and enable voice there. Chrome’s site setting cannot override an iframe permissions policy.'
    : 'This page’s permissions policy blocks microphone access. You can keep playing with typed spells.');
  $('#noticeOpenFullPage').hidden=false;
  $('#voiceStatus').textContent='Microphone blocked by this page’s permissions policy. Typed spells still work.';
  return false;
}
function setupRecognition(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){notice('Speech recognition is not available in this browser. Try Chrome or Edge, or cast with the spellbook and typed commands.');return false;}
  recognition=new SR();recognition.lang='en-US';recognition.continuous=true;recognition.interimResults=true;recognition.maxAlternatives=1;
  recognition.onstart=()=>{if(!microphoneWanted){recognition.abort();return;}finalizedResults=new Set();startingRecognition=false;listening=true;updateVoice();};
  recognition.onresult=event=>{
    if(!microphoneWanted)return;
    let interim='';
    for(let i=event.resultIndex;i<event.results.length;i++){
      const text=event.results[i][0].transcript.trim();
      if(event.results[i].isFinal){
        if(!finalizedResults.has(i)){finalizedResults.add(i);cast(text);}
        $('#voiceStatus').textContent=`Heard: “${text}”`;
      }else interim+=text;
    }
    if(interim)$('#voiceStatus').textContent=`“${interim}”`;
  };
  recognition.onerror=event=>{
    if(event.error==='aborted'&&!microphoneWanted)return;
    if(event.error==='no-speech'){$('#voiceStatus').textContent='Still listening. Try “summon a tornado”.';return;}
    if((event.error==='not-allowed'||event.error==='service-not-allowed')&&!microphonePolicyAllowsStart())return;
    const messages={
      'not-allowed':isEmbedded
        ? 'Microphone access was denied in this player. Open the full page, allow microphone access in the site controls beside your address bar, then try again. Typed spells still work.'
        : 'Microphone permission was denied. Allow microphone access in the site controls beside your address bar, then try again. You can also type spells.',
      'service-not-allowed':'Your browser blocked its speech service. Open the app directly in Chrome or Edge, or use typed spells.',
      'audio-capture':'No microphone is available. Check your input device, or use typed spells.',
      network:'The browser speech service could not connect. Check your connection, or use typed spells.',
      'language-not-supported':'English speech recognition is not available here. You can still use the spellbook or typed spells.'
    };
    stopRecognition();notice(messages[event.error]||`Voice stopped (${event.error}). You can keep playing with typed spells.`);
    $('#voiceStatus').textContent='Voice unavailable. Type a spell to keep playing.';
  };
  recognition.onend=()=>{
    listening=false;startingRecognition=false;updateVoice();
    if(microphoneWanted&&!document.hidden){recognitionRestart=setTimeout(()=>{if(!microphoneWanted||!microphonePolicyAllowsStart())return;try{startingRecognition=true;recognition.start();updateVoice();}catch{stopRecognition();}},400);}
  };
  return true;
}
function toggleVoice(){
  if(microphoneWanted){stopRecognition();return;}
  if(!window.isSecureContext){notice('Voice recognition needs HTTPS or localhost. Use the hosted app, or type a spell.');return;}
  if(!microphonePolicyAllowsStart())return;
  if(!recognition&&!setupRecognition())return;
  microphoneWanted=true;startingRecognition=true;updateVoice();
  try{recognition.start();}catch(error){stopRecognition();notice(`Could not start voice recognition: ${error.message}`);}
}
$('#micButton').addEventListener('click',toggleVoice);
$('#micShortcut').addEventListener('click',toggleVoice);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopRecognition();});
window.addEventListener('keydown',event=>{
  if(event.repeat||event.ctrlKey||event.altKey||event.metaKey||/INPUT|TEXTAREA|SELECT|BUTTON/.test(event.target.tagName)||$('dialog[open]'))return;
  const key=event.key.toLowerCase();
  if(key===' '){event.preventDefault();cast(state.frozen?'thaw':'freeze');}
  else if(key==='m'){event.preventDefault();toggleVoice();}
  else if(key==='r')cast('reset');
  else if(key==='v')cast('add a tornado');
  else if(key==='x')cast('scatter');
  else if(key==='g')cast('gather');
  else if(['1','2','3','4'].includes(key))cast(cardSets.form[Number(key)-1].command);
});
const canvas=$('#world');
let pointerDown=false;
function pointer(event,active){const r=canvas.getBoundingClientRect();engine?.setPointer({x:(event.clientX-r.left)/r.width*2-1,y:-((event.clientY-r.top)/r.height*2-1),active});}
canvas.addEventListener('pointerdown',event=>{pointerDown=true;canvas.setPointerCapture(event.pointerId);pointer(event,true);});
canvas.addEventListener('pointermove',event=>{if(pointerDown)pointer(event,true);});
canvas.addEventListener('pointerup',event=>{pointerDown=false;pointer(event,false);});
canvas.addEventListener('pointercancel',event=>{pointerDown=false;pointer(event,false);});
window.addEventListener('resize',()=>engine?.resize());
window.addEventListener('pagehide',event=>{stopRecognition();if(!event.persisted){cancelAnimationFrame(pendingFreeze);engine?.dispose();audioContext?.close();}});

updateUI();
const engineTimeout=setTimeout(()=>{if(!engineReady){$('#loading').classList.add('done');notice('The graphics engine is taking longer than expected. If the scene stays empty, try refreshing or check graphics acceleration in your browser.');}},22000);
try{
  engine=await createEngine({
    canvas,
    onStats:stats=>{
      $('#particleCount').textContent=Number(stats.count||0).toLocaleString('en-US');
      $('#fps').textContent=Number.isFinite(stats.fps)?Math.round(stats.fps):'—';
      const isGPU=String(stats.backend).toLowerCase().includes('webgpu');
      $('#backendText').textContent=isGPU?'WEBGPU COMPUTE':'WEBGL PREVIEW';
      $('#backendBadge').classList.toggle('fallback',!isGPU);
      $('#quality').title=isGPU?'Actual simulated GPU particle count':'WebGL preview uses a reduced particle count';
    },
    onStatus:message=>{$('#loadingMessage').textContent=message;if(/fallback|unavailable|reduced|WebGL/i.test(message))notice(message);},
    onError:error=>{notice(error.message||String(error));$('#loading').classList.add('done');}
  });
  engineReady=true;clearTimeout(engineTimeout);
  engine.setSpell(state);engine.setPower(Number($('#power').value)/100);
  $('#quality').disabled=false;$('#pauseButton').disabled=false;
  $('#loading').classList.add('done');
}catch(error){clearTimeout(engineTimeout);$('#loading').classList.add('done');$('#backendText').textContent='GRAPHICS UNAVAILABLE';$('#backendBadge').classList.add('fallback');notice(`Graphics could not start: ${error.message}. Open Help for browser setup tips.`);console.error(error);}

// Read-only status for diagnostics; no audio or transcript is exposed or saved.
window.voiceSorcerer={getState:()=>({...state}),getEngineInfo:()=>engine?.getInfo(),getDiscoveries:()=>[...discoverySet]};
