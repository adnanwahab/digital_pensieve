document.body.classList.toggle('embedded', window.top !== window);
import { ParticleEngine } from './particles.js?v=1';
import { SCENES, DIAGRAM_NODES, generateShape } from './shapes.js?v=1';

const $ = selector => document.querySelector(selector);
const sceneById = Object.assign(Object.create(null), Object.fromEntries(SCENES.map(scene => [scene.id, scene])));
const ICONS = {
  presence: '<path d="M8 10a4 5 0 1 1 8 0c0 3-2 6-4 6s-4-3-4-6Zm-4 13v-2c0-3 3-5 6-5m4 0c3 0 6 2 6 5v2M10 9h.1M14 9h.1M11 12h2"/>',
  forest: '<path d="m7 4-5 9h3l-3 5h10l-3-5h3ZM17 2l-5 9h3l-3 5h10l-3-5h3ZM7 18v4M17 16v6"/>',
  galaxy: '<ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(-30 12 12)"/><ellipse cx="12" cy="12" rx="7" ry="10" transform="rotate(50 12 12)"/><circle cx="12" cy="12" r="2"/>',
  ocean: '<path d="M2 14c3-7 7 5 10-2s7-5 10 0M2 19c4-5 6 5 10 0s7 3 10-1M3 10l4-2"/><circle cx="17" cy="5" r="3"/>',
  phoenix: '<path d="m12 19-3-7L2 3l1 9 6 3m3 4 3-7 7-9-1 9-6 3M12 19v3M9 21l3-2 3 2M10 11l2-4 2 4M12 7l3-1"/>',
  constellation: '<path d="m5 5 7 7 7-7M12 12l8 7M12 12l-8 7M5 5l14 0"/><circle cx="12" cy="12" r="2.5"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="4" cy="19" r="2"/><circle cx="20" cy="19" r="2"/>'
};
const SUBTITLES = {
  presence: ['YOUR COMPANION', 'A thousand little sparks. One space to be yourself.'],
  forest: ['A PLACE TO REMEMBER', 'Soft light between the trees. A path that feels like home.'],
  galaxy: ['A WORLD WITHIN', 'Every possibility, another star. Let your thoughts wander.'],
  ocean: ['ROOM TO BREATHE', 'Moonlight on the water. A little space between the waves.'],
  phoenix: ['A NEW BEGINNING', 'The same little sparks. An entirely different story.'],
  constellation: ['A THOUGHT, CONNECTED', 'People, places, feelings. A map of what a memory holds.']
};
const state = { scene: 'presence', count: matchMedia('(max-width:800px)').matches ? 32768 : 65536, energy:.35, glow:1, palette:'aurora', speed:1, autoRotate:true, reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches, freeze:false, aiEnabled:false, spoken:false, busy:false, ready:false };
let engine, generation = 0, shapeCache = new Map(), history = [], journeyTimer = null, journeyIndex = 0, toastTimer;
const STORAGE_KEY = 'living-pensieve-moments-v1';
let moments = [];
try { const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); moments = Array.isArray(saved) ? saved.filter(x => x && typeof x.id === 'string' && typeof x.name === 'string' && sceneById[x.scene]).slice(0,40) : []; } catch { /* Browser storage can be disabled. */ }

function icon(id) { return `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>`; }
function toast(text) { clearTimeout(toastTimer); $('#toast').textContent=text; $('#toast').classList.add('visible'); toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3800); }
function showDialog(id) { const d=$(id); if(!d.open) d.showModal(); }
function addMessage(role, content, pending=false) {
  const article=document.createElement('article'); article.className=`message ${role}${pending?' pending':''}`;
  if(role!=='notice'){const label=document.createElement('div');label.className='message-label';label.textContent=role==='user'?'YOU':state.aiEnabled?'PENSIEVE':'PENSIEVE · GUIDED';article.append(label);}
  const text=document.createElement('p');text.textContent=content;article.append(text);$('#messages').append(article);
  while($('#messages').children.length>36) $('#messages').firstElementChild.remove();
  $('#messages').scrollTop=$('#messages').scrollHeight; return article;
}
function targetFor(scene, count=state.count) {
  const key=`${scene}:${count}`;
  if(!shapeCache.has(key)) shapeCache.set(key,generateShape(scene,count,42));
  const raw=shapeCache.get(key);
  if(state.palette==='aurora') return raw;
  const data=raw.slice();
  for(let i=0;i<data.length;i+=8){
    const l=Math.max(raw[i+4],raw[i+5],raw[i+6]); const y=(raw[i+1]+2.4)/4.8;
    if(state.palette==='ocean'){data[i+4]=.19*l+.14*y;data[i+5]=.53*l+.30*y;data[i+6]=.9*l;}
    else {data[i+4]=.95*l;data[i+5]=(.25+.5*y)*l;data[i+6]=(.13+.35*(1-y))*l;}
  }
  return data;
}
function syncOptions() {
  engine?.setOptions({...state,hue:0,autoRotate:state.autoRotate && state.scene!=='constellation'});
  $('#energy').value=Math.round(state.energy*100);$('#energy-value').textContent=`${Math.round(state.energy*100)}%`;
  $('#glow').value=Math.round(state.glow*100);$('#glow-value').textContent=`${Math.round(state.glow*100)}%`;
  $('#auto-rotate').checked=state.autoRotate;$('#reduce-motion').checked=state.reducedMotion;
  document.querySelectorAll('[data-palette]').forEach(b=>{const active=b.dataset.palette===state.palette;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  $('#pause-button').innerHTML=`<svg><use href="#i-${state.freeze?'play':'pause'}"/></svg>`;
  $('#pause-button').classList.toggle('active',state.freeze);$('#pause-button').setAttribute('aria-label',state.freeze?'Resume particles':'Pause particles');$('#pause-button').title=state.freeze?'Resume':'Pause';
}
function updateSceneUI() {
  const scene=sceneById[state.scene];$('#scene-title').textContent=scene.label;$('#scene-type').textContent=SUBTITLES[state.scene][0];$('#scene-description').textContent=SUBTITLES[state.scene][1];
  document.querySelectorAll('.world-card').forEach(b=>{const active=b.dataset.scene===state.scene;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  $('#diagram-labels').hidden=state.scene!=='constellation';
  document.title=`${scene.label} · Living Pensieve`;
}
function chooseScene(id,{manual=true,labels=[]}={}) {
  if(!sceneById[id]) return;
  if(manual) stopJourney();
  state.scene=id;state.freeze=false;
  if(state.ready){engine.setTarget(targetFor(id));if(id==='constellation') engine.resetCamera();}
  syncOptions();updateSceneUI();
  const spans=$('#diagram-labels').children;
  DIAGRAM_NODES.forEach((node,i)=>{if(spans[i]) spans[i].textContent=i>0 && labels[i-1] ? String(labels[i-1]).slice(0,32) : node.label;});
}
async function initEngine(){
  const own=++generation;state.ready=false;$('#quality').disabled=true;$('#stage-loader').classList.remove('loaded');
  if(engine) engine.dispose();
  engine=new ParticleEngine($('#particles'),{
    onStatus(info){if(own!==generation)return;$('#renderer-label').textContent=info.fallback?info.backend.replace(' compatibility',''):info.backend;$('#renderer-badge').title=info.fallback?info.reason: 'Positions and velocities updated by a WebGPU compute shader';$('#particle-count').textContent=`${info.count.toLocaleString()} living particles${info.fallback?' · compatibility':''}`;$('#render-details').textContent=info.fallback?`${info.backend} is active with ${info.count.toLocaleString()} particles because ${info.reason} WebGPU compute is used automatically when a compatible adapter is available.`:`WebGPU compute is active. ${info.count.toLocaleString()} particles update their positions, velocities, and colors on the GPU, then render directly from the same buffers. No per-frame particle readback.`;},
    onError(error){console.error('Particle renderer:',error);toast('The renderer is recovering. Compatibility mode may be used.');},
    onStats(info){$('#performance').textContent=`${info.fps} FPS${state.freeze?' · paused':''}`;}
  });
  try { await engine.init(targetFor(state.scene));if(own!==generation)return;state.ready=true;engine.setTarget(targetFor(state.scene));syncOptions();$('#stage-loader').classList.add('loaded'); }
  catch(error){console.error(error);$('#stage-loader').replaceChildren(Object.assign(document.createElement('p'),{textContent:'This browser could not start a graphics renderer. Try a current browser with graphics acceleration enabled.'}));$('#renderer-label').textContent='Renderer unavailable';}
  finally{if(own===generation)$('#quality').disabled=false;}
}

SCENES.forEach(scene=>{const button=document.createElement('button');button.className='world-card';button.dataset.scene=scene.id;button.style.setProperty('--scene-color',scene.color);button.setAttribute('aria-label',`Become ${scene.label}`);button.innerHTML=icon(scene.id)+`<span>${scene.label}</span>`;button.addEventListener('click',()=>chooseScene(scene.id));$('#worlds').append(button);});
$('#diagram-labels').replaceChildren(...DIAGRAM_NODES.map(n=>Object.assign(document.createElement('span'),{textContent:n.label})));

function guidedReply(message){
  const text=message.toLowerCase();
  if(/\b(freeze|pause|hold still)\b/.test(text)){state.freeze=true;syncOptions();return {reply:'A moment, held in light. Say “resume” when you’re ready.'};}
  if(/\b(resume|unfreeze|keep moving)\b/.test(text)){state.freeze=false;syncOptions();return {reply:'Back into motion. Every little spark finds its way.'};}
  if(/\b(scatter|explode|burst|disperse)\b/.test(text)){state.freeze=false;syncOptions();engine?.burst();return {reply:'Watch the little pieces drift apart, then find one another again.'};}
  if(/\b(brighter|more glow|more light)\b/.test(text)){state.glow=Math.min(2,state.glow+.3);syncOptions();return {reply:'A little more light. You can also change the atmosphere in settings.'};}
  if(/\b(dimmer|less glow|less light)\b/.test(text)){state.glow=Math.max(.4,state.glow-.3);syncOptions();return {reply:'Softer light. A quieter space for your thoughts.'};}
  let scene=null, palette=state.palette, energy=state.energy;
  if(/\b(forest|tree|trees|woods|grove|garden|fireflies|firefly|nature)\b/.test(text)) scene='forest';
  else if(/\b(ocean|sea|beach|water|wave|waves|shore|coast|lake|river)\b/.test(text)) scene='ocean';
  else if(/\b(galaxy|galaxies|cosmos|universe|space|planets|stars|nebula)\b/.test(text)) scene='galaxy';
  else if(/\b(phoenix|bird|birds|wings|fly|flight|dragon)\b/.test(text)) scene='phoenix';
  else if(/\b(diagram|map|connections|connect|connects|connected|network|constellation|ideas)\b/.test(text)) scene='constellation';
  else if(/\b(presence|human|face|character|companion|yourself|person|home)\b/.test(text)) scene='presence';
  if(/\b(calm|quiet|peaceful|soft|gentle|slower|relax)\b/.test(text)) energy=.12;
  if(/\b(energetic|faster|wild|vivid|exciting|storm)\b/.test(text)) energy=.85;
  if(/\b(blue|moonlight|cyan|cool|cooler)\b/.test(text)) palette='ocean';
  if(/\b(orange|gold|warm|warmer|sunset|fire|ember)\b/.test(text)) palette='ember';
  if(/\b(rainbow|aurora|multicolor|multicolored)\b/.test(text)) palette='aurora';
  state.energy=energy;
  const changedPalette=palette!==state.palette;state.palette=palette;
  if(scene){chooseScene(scene);const replies={presence:'Here I am again, a familiar shape made of little sparks. What would you like to imagine next?',forest:'A grove of luminous trees, with fireflies between the branches. You can walk around this little memory by dragging the scene.',galaxy:'Let’s give those possibilities some space. Every spiral carries a thousand small beginnings.',ocean:'A quiet moon, the light on the waves. Try “warmer” for a sunset feeling, or “calmer” for a softer rhythm.',phoenix:'The same light, finding its wings. A phoenix is one of the six shapes this guided experience can become.',constellation:'Here’s an illustrative memory map: people, places, feelings, details, what came before, and what might follow. Each connection is made of particles.'};return {reply:replies[scene]};}
  if(changedPalette){if(state.ready)engine.setTarget(targetFor(state.scene));syncOptions();return {reply:`The light is changing. ${palette==='ember'?'A little warmth, like the last light of the day.':palette==='ocean'?'Cool blues, like moonlight on the water.':'The whole rainbow, moving together.'}`};}
  syncOptions();
  if(energy!==.35 && /\b(calm|quiet|peaceful|soft|gentle|slower|relax|energetic|faster|wild|vivid|exciting|storm)\b/.test(text)) return {reply:energy<.3?'Let the particles settle into a gentler rhythm.':'A little more energy. The world is waking up.'};
  if(/\b(sad|tired|overwhelmed|anxious|lonely)\b/.test(text)) return {reply:'We can make a little room for that feeling. Try “a quiet ocean” or “a forest full of fireflies” and choose the atmosphere that feels right to you.'};
  return {reply:'In guided mode, I can turn your words into a forest, ocean, galaxy, phoenix, memory map, or luminous character. Give me a place or a feeling—try “a calm ocean at sunset.”'};
}
async function processMessage(value){
  const message=value.trim().slice(0,1500);if(!message)return;
  if(state.busy){toast('One thought at a time. A reply is on its way.');return;}
  stopJourney();cancelSpeech();state.busy=true;$('#send-button').disabled=true;$('#suggestions').hidden=true;
  const prior=history.slice(-12);addMessage('user',message);history.push({role:'user',content:message});
  $('#message-input').value='';$('#message-input').style.height='44px';
  if(recActive) try{recognition.abort();}catch{}
  const localControl=/^(?:please\s+)?(?:freeze|pause(?: the particles)?|hold still|resume|unfreeze|keep moving|scatter|explode|burst|disperse|brighter|more glow|more light|dimmer|less glow|less light)[.!?\s]*$/i.test(message);
  let pending;
  try{
    let result;
    if(state.aiEnabled&&!localControl){pending=addMessage('assistant','Thinking in little sparks…',true);const response=await fetch('/api/living-pensieve/conversation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message,history:prior,scene:state.scene}),signal:AbortSignal.timeout(30000)});const body=await response.json();if(!response.ok)throw new Error(body.error?.message||'AI conversation is unavailable. Try a scene below.');result=body;state.energy=result.energy;state.palette=result.palette;chooseScene(result.scene,{labels:result.labels});}
    else result=guidedReply(message);
    pending?.remove();const replyMessage=addMessage('assistant',result.reply);if(localControl&&state.aiEnabled)replyMessage.querySelector('.message-label').textContent='PENSIEVE · CONTROLS';history.push({role:'assistant',content:result.reply});history=history.slice(-12);
    if(state.spoken) speak(result.reply);
  }catch(error){pending?.remove();addMessage('notice',error.name==='TimeoutError'?'The reply took too long. Your scene controls are still ready to explore.':error.message);}
  finally{state.busy=false;$('#send-button').disabled=false;if(desiredListening && !speaking)scheduleRecognition();}
}
$('#message-form').addEventListener('submit',event=>{event.preventDefault();processMessage($('#message-input').value);});
$('#message-input').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();processMessage(event.target.value);}});
$('#message-input').addEventListener('input',event=>{event.target.style.height='44px';event.target.style.height=Math.min(90,event.target.scrollHeight)+'px';});
document.querySelectorAll('[data-prompt]').forEach(b=>b.addEventListener('click',()=>processMessage(b.dataset.prompt)));

function setPalette(value){state.palette=value;if(state.ready)engine.setTarget(targetFor(state.scene));syncOptions();}
$('#settings-button').onclick=()=>showDialog('#settings-dialog');$('#mode-info-button').onclick=()=>showDialog('#settings-dialog');
document.querySelectorAll('[data-close]').forEach(button=>button.onclick=()=>button.closest('dialog').close());
document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}}));
$('#quality').value=state.count;
$('#quality').addEventListener('change',()=>{state.count=Number($('#quality').value);shapeCache.clear();initEngine();});
$('#energy').addEventListener('input',()=>{state.energy=Number($('#energy').value)/100;syncOptions();});
$('#glow').addEventListener('input',()=>{state.glow=Number($('#glow').value)/100;syncOptions();});
$('#auto-rotate').addEventListener('change',()=>{state.autoRotate=$('#auto-rotate').checked;syncOptions();});
$('#reduce-motion').addEventListener('change',()=>{state.reducedMotion=$('#reduce-motion').checked;if(state.reducedMotion)stopJourney();syncOptions();});
document.querySelectorAll('[data-palette]').forEach(b=>b.onclick=()=>setPalette(b.dataset.palette));
$('#pause-button').onclick=()=>{state.freeze=!state.freeze;syncOptions();};$('#burst-button').onclick=()=>{state.freeze=false;syncOptions();engine?.burst();};$('#reset-button').onclick=()=>{engine?.resetCamera();toast('Back to the beginning.');};
$('#fullscreen-button').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('Fullscreen is unavailable in this view. Open the app in its own tab.');}};
document.addEventListener('fullscreenchange',()=>{$('#fullscreen-button').setAttribute('aria-label',document.fullscreenElement?'Exit fullscreen':'Enter fullscreen');});
function stopJourney(){if(journeyTimer){clearInterval(journeyTimer);journeyTimer=null;}$('#journey-button').innerHTML='<svg><use href="#i-play"/></svg><span>Take a journey</span>';}
$('#journey-button').onclick=()=>{if(journeyTimer){stopJourney();return;}if(state.reducedMotion){toast('Turn off reduced motion to start the journey.');return;}journeyIndex=SCENES.findIndex(x=>x.id===state.scene);$('#journey-button').innerHTML='<svg><use href="#i-pause"/></svg><span>Pause journey</span>';toast('A little journey through six worlds. Choose any form to stop.');const step=()=>{journeyIndex=(journeyIndex+1)%SCENES.length;chooseScene(SCENES[journeyIndex].id,{manual:false});};step();journeyTimer=setInterval(step,10000);};

function persistMoments(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(moments));return true;}catch{toast('This browser could not save the moment. Storage may be full or blocked.');return false;}}
function updateMemories(){
  $('#memory-count').textContent=moments.length;const list=$('#memory-list');list.replaceChildren();
  if(!moments.length){const empty=document.createElement('div');empty.className='memory-empty';empty.innerHTML='<svg><use href="#i-bookmark"/></svg>Your first little world is waiting.<br>Save a moment you’d like to return to.';list.append(empty);return;}
  [...moments].reverse().forEach(moment=>{const row=document.createElement('div');row.className='memory-item';const load=document.createElement('button');load.className='memory-load';load.innerHTML=icon(moment.scene);const label=document.createElement('span');label.textContent=moment.name;const meta=document.createElement('small');const date=new Date(moment.created);meta.textContent=`${sceneById[moment.scene].label} · ${Number.isFinite(date.getTime())?date.toLocaleDateString(undefined,{month:'short',day:'numeric'}):'Saved moment'}`;label.append(meta);load.append(label);load.onclick=()=>{state.energy=Number.isFinite(moment.energy)?Math.max(0,Math.min(1,moment.energy)):.35;state.glow=Number.isFinite(moment.glow)?Math.max(.4,Math.min(2,moment.glow)):1;state.palette=['aurora','ocean','ember'].includes(moment.palette)?moment.palette:'aurora';chooseScene(moment.scene);$('#memories-dialog').close();toast(`Returned to “${moment.name}”.`);};const remove=document.createElement('button');remove.className='icon-button';remove.setAttribute('aria-label',`Delete moment ${moment.name}`);remove.innerHTML='<svg><use href="#i-trash"/></svg>';remove.onclick=()=>{const previous=moments;moments=moments.filter(m=>m.id!==moment.id);if(!persistMoments())moments=previous;updateMemories();};row.append(load,remove);list.append(row);});
}
function openSave(){if($('#memories-dialog').open)$('#memories-dialog').close();$('#moment-name').value=sceneById[state.scene].label;showDialog('#save-dialog');$('#moment-name').select();}
$('#memories-button').onclick=()=>{updateMemories();showDialog('#memories-dialog');};$('#save-button').onclick=openSave;$('#save-in-memories').onclick=openSave;
$('#save-form').addEventListener('submit',event=>{event.preventDefault();const name=$('#moment-name').value.trim();if(!name)return;if(moments.length>=40){toast('Your collection is full. Remove a moment to save another.');return;}const item={id:crypto.randomUUID(),name,scene:state.scene,palette:state.palette,energy:state.energy,glow:state.glow,created:new Date().toISOString()};moments.push(item);if(persistMoments()){$('#save-dialog').close();updateMemories();toast('A little moment, saved.');}else moments.pop();});

// Voice is opt-in. Recognition may be provided remotely by the browser.
const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
let recognition=null,recActive=false,desiredListening=false,speaking=false,recognitionTimer,microphoneStream,audioContext,analyser,audioSamples,speechTimer,voiceAttempts=0,voiceEpoch=0;
function voiceStatus(text,error=false){$('#voice-state').hidden=!text;$('#voice-state').textContent=text;$('#voice-state').classList.toggle('error',error);}
function updateVoiceUI(){$('#voice-button').classList.toggle('listening',desiredListening);$('#voice-button-label').textContent=desiredListening?'Finish conversation':'Start conversation';$('#speaker-button').setAttribute('aria-pressed',String(state.spoken));$('#speaker-button').setAttribute('aria-label',state.spoken?'Disable spoken replies':'Enable spoken replies');$('#speaker-button').title=state.spoken?'Spoken replies on':'Spoken replies off';}
function scheduleRecognition(){clearTimeout(recognitionTimer);if(desiredListening&&!speaking&&!state.busy)recognitionTimer=setTimeout(startRecognition,300);}
function startRecognition(){if(!desiredListening||recActive||speaking||state.busy)return;try{recognition.start();recActive=true;voiceStatus('Listening… describe a world, or say “show me a forest.”');}catch(error){if(error.name!=='InvalidStateError'){stopListening();voiceStatus('Voice could not start. You can keep typing below.',true);}}}
function stopListening(){voiceEpoch++;desiredListening=false;clearTimeout(recognitionTimer);if(recognition)try{recognition.abort();}catch{}microphoneStream?.getTracks().forEach(t=>t.stop());microphoneStream=null;if(audioContext){audioContext.close().catch(()=>{});audioContext=null;}analyser=null;engine?.setAudioLevel(0);updateVoiceUI();}
function cancelSpeech(){clearTimeout(speechTimer);speaking=false;if('speechSynthesis' in window)window.speechSynthesis.cancel();}
function speak(text){if(!state.spoken||!('speechSynthesis' in window))return;cancelSpeech();speaking=true;if(recActive)try{recognition.abort();}catch{}const utterance=new SpeechSynthesisUtterance(text);utterance.rate=.94;utterance.pitch=1;utterance.volume=.8;utterance.lang='en-US';const voices=speechSynthesis.getVoices();const voice=voices.find(v=>v.lang.startsWith('en')&&/Samantha|Natural|Google US/i.test(v.name));if(voice)utterance.voice=voice;const finish=()=>{clearTimeout(speechTimer);speaking=false;scheduleRecognition();};utterance.onend=finish;utterance.onerror=finish;speechSynthesis.speak(utterance);speechTimer=setTimeout(()=>{speechSynthesis.cancel();finish();},25000);}
if(Recognition){recognition=new Recognition();recognition.lang='en-US';recognition.continuous=false;recognition.interimResults=true;recognition.onresult=event=>{let final='',interim='';for(let i=event.resultIndex;i<event.results.length;i++){if(event.results[i].isFinal)final+=event.results[i][0].transcript;else interim+=event.results[i][0].transcript;}if(interim)voiceStatus(`Hearing: ${interim}`);if(final.trim()){voiceAttempts=0;voiceStatus(`You said: ${final.trim()}`);processMessage(final);}};recognition.onend=()=>{recActive=false;scheduleRecognition();};recognition.onerror=event=>{if(event.error==='aborted')return;if(event.error==='no-speech'&&++voiceAttempts<3){voiceStatus('Still here. Say a place, or a feeling.');return;}const explanations={'not-allowed':'Microphone access was blocked. Allow the microphone for this site in your browser’s site settings, then try again.','service-not-allowed':'Your browser blocked speech recognition. Try Chrome in a normal tab, or use typed controls.','audio-capture':'No microphone was available. Check your input device and try again.','network':'The browser’s speech service could not connect. Typed controls still work.','no-speech':'No speech was detected. Press Start conversation when you’re ready.'};stopListening();voiceStatus(explanations[event.error]||'Speech recognition stopped. You can still type a thought.',true);};}
$('#voice-button').onclick=async()=>{
  if(desiredListening){stopListening();cancelSpeech();voiceStatus('Conversation paused. Your world is still here.');return;}
  if(!Recognition){voiceStatus('Speech recognition is not available in this browser. Use the typed controls, or open this app in a browser that supports it.',true);return;}
  if(!window.isSecureContext){voiceStatus('Voice needs an HTTPS page. Open the hosted app directly.',true);return;}
  const epoch=++voiceEpoch;stopJourney();desiredListening=true;voiceAttempts=0;state.spoken=true;updateVoiceUI();voiceStatus('Waiting for microphone permission…');
  try {if(navigator.mediaDevices?.getUserMedia){const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});if(epoch!==voiceEpoch||!desiredListening){stream.getTracks().forEach(t=>t.stop());return;}microphoneStream=stream;const Audio=window.AudioContext||window.webkitAudioContext;if(Audio){audioContext=new Audio();await audioContext.resume();analyser=audioContext.createAnalyser();analyser.fftSize=512;audioContext.createMediaStreamSource(stream).connect(analyser);audioSamples=new Float32Array(analyser.fftSize);}}startRecognition();}
  catch(error){stopListening();voiceStatus(error.name==='NotAllowedError'?'Microphone permission was declined. Allow this site’s microphone in your browser settings, or keep typing.':'The microphone could not start. Check your input device, or keep typing.',true);}
};
$('#speaker-button').onclick=()=>{if(!('speechSynthesis' in window)){toast('Spoken replies are unavailable in this browser.');return;}state.spoken=!state.spoken;if(!state.spoken){cancelSpeech();scheduleRecognition();}updateVoiceUI();toast(state.spoken?'Spoken replies enabled.':'Spoken replies muted.');};

let overlayFrame;
function updateOverlay(time){
  if(!document.hidden){
    let level=0;if(analyser&&audioSamples){analyser.getFloatTimeDomainData(audioSamples);let sum=0;for(const value of audioSamples)sum+=value*value;level=Math.min(1,Math.sqrt(sum/audioSamples.length)*4);}
    // TTS has no accessible waveform; a gentle speaking pulse is explicitly visual.
    if(speaking)level=Math.max(level,.12+.10*Math.sin(time*.009));engine?.setAudioLevel(level);
    if(state.scene==='constellation'&&engine?.running){const m=engine.camera();DIAGRAM_NODES.forEach((node,i)=>{const [x,y,z]=node.position;const w=m[3]*x+m[7]*y+m[11]*z+m[15];const nx=(m[0]*x+m[4]*y+m[8]*z+m[12])/w;const ny=(m[1]*x+m[5]*y+m[9]*z+m[13])/w;const label=$('#diagram-labels').children[i];label.style.left=`${(nx*.5+.5)*100}%`;label.style.top=`${(.5-ny*.5)*100}%`;label.style.transform='translate(-50%,calc(-50% - 25px))';label.style.visibility=w>.2?'visible':'hidden';});}
  }
  overlayFrame=requestAnimationFrame(updateOverlay);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(desiredListening){stopListening();cancelSpeech();voiceStatus('Voice paused while the app is in the background.');}stopJourney();}});
window.addEventListener('pagehide',()=>{stopListening();cancelSpeech();stopJourney();});
async function loadConfig(){try{const r=await fetch('/api/living-pensieve/config',{signal:AbortSignal.timeout(8000)});if(r.ok){const config=await r.json();state.aiEnabled=config.aiEnabled===true;}}catch{/* Guided controls remain available. */}$('#conversation-mode').textContent=state.aiEnabled?'AI connected':'Guided mode';$('#conversation-mode').classList.toggle('ai',state.aiEnabled);if(state.aiEnabled){$('#about-mode-title').textContent='AI conversation';$('#about-mode-text').textContent='Your conversation is interpreted by OpenAI. The response chooses from six procedural particle forms and adjusts their energy and colors. Typed and spoken prompts share the same conversation.';}}
updateMemories();updateSceneUI();syncOptions();updateVoiceUI();loadConfig();initEngine();overlayFrame=requestAnimationFrame(updateOverlay);
