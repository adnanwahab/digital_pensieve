import { personalities, scenes, createEngine } from './engine.js';

const $ = (id) => document.getElementById(id);
const engine = createEngine();
const storageKey = 'quip-banter/v1';
const heatDescriptions = ['A little warmth. A generous sense of humor.', 'A raised eyebrow. A well-placed jab.', 'Extra bite. Still all in good fun.'];
const sceneSubtitles = {coffee:'Two opinions. One very overpriced latte.',office:'This meeting could have been a comeback.',date:'A little chemistry. A lot of plausible deniability.',dinner:'Good taste is up for discussion.',group:'The group chat has entered its golden era.'};
const state = { personality:'jules', scene:'coffee', heat:1, messages:[], pending:false, autoplay:false, sound:false };
let generation = 0;
let replyTimer;
let autoTimer;
let toastTimer;
let audioContext;
let autoExchanges = 0;
let suggestionOffset = 0;

function avatar(id) {
  const palettes = { jules:['#e7bf8d','#b06a40','#39352d'], nova:['#c9b8e8','#f3be9c','#3e283e'], kit:['#a8c6eb','#cb8f63','#40352c'], zig:['#ebbeae','#a66b4a','#302e2a'], you:['#d4cbec','#edbf9f','#68516c'] };
  const [bg, skin, hair] = palettes[id] || palettes.you;
  const path = (d, fill, extra='') => `<path d="${d}" fill="${fill}" ${extra}/>`;
  let details = '';
  if (id === 'jules') details = path('M26 37C18 16 36 9 51 13c16 1 22 10 19 23L60 23 39 26 30 39Z',hair) + '<g fill="none" stroke="#37372f" stroke-width="1.8"><rect x="28" y="38" width="17" height="12" rx="4"/><rect x="51" y="38" width="17" height="12" rx="4"/><path d="M45 42h6m-23-1-5-2m44 2 6-2"/></g>';
  if (id === 'nova') details = path('M22 57C12 40 18 19 34 15c11-13 34-3 38 12 10 10 11 22 2 39L62 61 62 29c-6 7-19 8-27 3l-2 30Z',hair) + '<path d="m31 37 8-2m16 0 8 3" fill="none" stroke="#502c43" stroke-width="2.2" stroke-linecap="round"/>';
  if (id === 'kit') details = path('M25 35c-10-12 2-15 3-20 3 5 5 2 8-5 4 5 8 4 11-1 2 7 8 1 15 6 14 3 13 13 7 22l-8-13c-12 6-19 5-28 3l-5 13Z',hair) + '<path d="m30 37 9-2m17 0 7 3" fill="none" stroke="#59402f" stroke-width="2" stroke-linecap="round"/>';
  if (id === 'zig') details = path('m22 36-5-12 11-1-3-12 14 4 4-12 9 12L65 8l1 13 14 2-8 13-12-10-24 3-8 12Z',hair) + '<g fill="none" stroke="#302e2a" stroke-width="2"><circle cx="36" cy="43" r="9"/><circle cx="59" cy="43" r="9"/><path d="M45 42h5m-23-1-5-3m46 3 6-2"/></g>';
  if (id === 'you') details = path('M23 36c-4-14 1-25 15-24 16-8 35 4 33 23l-12-9-8 7-15-8-8 16Z',hair) + '<path d="m29 37 10-2m16 0 8 3" fill="none" stroke="#765969" stroke-width="2" stroke-linecap="round"/>';
  const shirt = {jules:'#5b6b57',nova:'#806397',kit:'#3b6d8c',zig:'#d5b550',you:'#89739d'}[id] || '#89739d';
  const eyeY = id === 'nova' ? 43 : 44;
  return `<svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="48" fill="${bg}"/>${path('M12 96c0-24 18-33 36-33s36 9 36 33Z',shirt)}${path('M39 58h18v17c-5 7-13 7-18 0Z',skin)}<ellipse cx="25" cy="45" rx="5" ry="7" fill="${skin}"/><ellipse cx="70" cy="45" rx="5" ry="7" fill="${skin}"/>${path('M26 29c3-17 41-17 43 2l-2 22c-2 13-12 21-20 21s-20-8-21-21Z',skin)}<circle cx="36" cy="${eyeY}" r="1.7" fill="#302e2a"/><circle cx="59" cy="${eyeY}" r="1.7" fill="#302e2a"/><path d="m47 45-2 9h5" fill="none" stroke="#734b3888" stroke-width="1.5" stroke-linecap="round"/><path d="M39 61q8 ${id==='kit'?'6':'3'} 17-2" fill="none" stroke="#513c34" stroke-width="1.8" stroke-linecap="round"/>${details}${id==='jules'?path('m33 74 12 7-8 15H25Z','#e4ddc5')+path('m61 74-12 7 8 15h14Z','#e4ddc5'):''}${id==='nova'?'<circle cx="24" cy="55" r="3" fill="#d8f499"/><circle cx="71" cy="55" r="3" fill="#d8f499"/>':''}</svg>`;
}

function currentPerson() { return personalities.find(p => p.id === state.personality) || personalities[0]; }
function currentScene() { return scenes.find(s => s.id === state.scene) || scenes[0]; }
function ping(kind='reply') {
  if (!state.sound) return;
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(kind === 'send' ? 390 : 590, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(kind === 'send' ? 520 : 790, audioContext.currentTime+.1);
    gain.gain.setValueAtTime(.035,audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+.14);
    oscillator.connect(gain); gain.connect(audioContext.destination);
    oscillator.start(); oscillator.stop(audioContext.currentTime+.15);
  } catch { /* Sound is optional in browsers without Web Audio. */ }
}
function toast(text) {
  clearTimeout(toastTimer);
  $('toast').textContent = text;
  $('toast').classList.add('visible');
  toastTimer = setTimeout(() => $('toast').classList.remove('visible'),2800);
}
function persist() {
  try { localStorage.setItem(storageKey,JSON.stringify({personality:state.personality,scene:state.scene,heat:state.heat,messages:state.messages.slice(-100)})); } catch { /* App works if browser storage is full or disabled. */ }
}
function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (!saved || !personalities.some(p=>p.id===saved.personality) || !scenes.some(s=>s.id===saved.scene)) return;
    state.personality=saved.personality; state.scene=saved.scene;
    state.heat = [0,1,2].includes(saved.heat) ? saved.heat : 1;
    if (Array.isArray(saved.messages)) state.messages=saved.messages.filter(m=>m && ['user','assistant'].includes(m.role) && typeof m.text==='string' && m.text.length<=1000).slice(-100);
    if (state.messages.at(-1)?.role === 'user') state.messages.pop();
  } catch { /* Start fresh if storage is unavailable or invalid. */ }
}
function renderControls() {
  $('partners').replaceChildren(...personalities.map(person => {
    const button=document.createElement('button');
    button.className=`partner-button${person.id===state.personality?' selected':''}`;
    button.setAttribute('aria-pressed',String(person.id===state.personality));
    button.title=person.description || person.tagline;
    button.innerHTML=`<span class="avatar">${avatar(person.id)}</span><span class="partner-copy"><strong></strong><span></span></span><span class="partner-select" aria-hidden="true"></span>`;
    button.querySelector('strong').textContent=person.name;
    button.querySelector('.partner-copy>span').textContent=person.tagline;
    button.addEventListener('click',()=>{
      if(state.personality===person.id)return;
      state.personality=person.id;
      newConversation();
    });
    return button;
  }));
  $('scene').value=state.scene;
  $('scene-description').textContent=currentScene().description;
  document.querySelectorAll('[data-heat]').forEach(button=>{
    const active=Number(button.dataset.heat)===state.heat;
    button.classList.toggle('selected',active); button.setAttribute('aria-pressed',String(active));
  });
  $('heat-description').textContent=heatDescriptions[state.heat];
  $('conversation-title').textContent=currentScene().name;
  $('conversation-subtitle').textContent=sceneSubtitles[state.scene];
  $('partner-avatar').innerHTML=avatar(state.personality);
  $('partner-label').textContent=currentPerson().name.toUpperCase();
  $('you-avatar').innerHTML=avatar('you');
  $('typing-label').textContent=`${currentPerson().name} is plotting a comeback…`;
  $('stage-caption').textContent=state.heat===2?'NO EGOS WERE HARMED. PROBABLY.':state.heat===0?'A LITTLE WIT. A LOT OF HEART.':'A BATTLE OF WITS. MOSTLY.';
}
function messageElement(message) {
  const row=document.createElement('div');
  row.className=`message ${message.role==='user'?'user':'assistant'}`;
  const face=document.createElement('span'); face.className='avatar'; face.innerHTML=avatar(message.role==='user'?'you':state.personality);
  const body=document.createElement('div');body.className='message-body';
  const name=document.createElement('div');name.className='message-name';name.textContent=message.role==='user'?(message.auto?'You, on autopilot':'You'):currentPerson().name;
  const text=document.createElement('p');text.className='message-text';text.textContent=message.text;
  body.append(name,text);row.append(face,body);return row;
}
function scrollToLatest() { const el=$('chat-scroll'); el.scrollTop=el.scrollHeight; }
function updateStats() {
  const count=state.messages.filter(m=>m.role==='user').length;
  $('round-count').textContent=`${count} ${count===1?'exchange':'exchanges'}`;
  $('vibe-label').textContent=count>11?'Comedically compatible':count>6?'A worthy rivalry':count>2?'The plot thickens':'Potentially iconic';
  $('suggestions-label').textContent=count?'A LITTLE INSPIRATION':'NEED AN OPENING?';
}
function addMessage(message) {
  state.messages.push(message);
  if(state.messages.length>100) {
    state.messages=state.messages.slice(-100);
    $('messages').firstElementChild?.remove();
  }
  $('messages').append(messageElement(message));
  updateStats();persist();scrollToLatest();
}
function renderSuggestions() {
  const hasUser=state.messages.some(m=>m.role==='user');
  let lines = !hasUser && suggestionOffset===0 ? currentScene().suggestions : engine.suggest({personality:state.personality,scene:state.scene,heat:state.heat,history:state.messages,offset:suggestionOffset});
  if(!Array.isArray(lines)||!lines.length)lines=currentScene().suggestions;
  $('suggestions').replaceChildren(...lines.slice(0,3).map(line=>{
    const button=document.createElement('button'); button.className='suggestion';button.textContent=line;button.disabled=state.pending||state.autoplay;
    button.addEventListener('click',()=>sendMessage(line));return button;
  }));
}
function updateComposer() {
  const input=$('message-input');
  $('send-button').disabled=!input.value.trim()||state.pending||state.autoplay;
  $('character-count').textContent=`${input.value.length} / 400`;
  input.style.height='auto';input.style.height=`${Math.min(input.scrollHeight,115)}px`;
  input.disabled=state.autoplay;
  input.placeholder=state.autoplay?'Enjoy the show. Pause to jump in…':'Your move. Make it a good one…';
  document.querySelectorAll('.suggestion').forEach(button=>button.disabled=state.pending||state.autoplay);
  $('shuffle-button').disabled=state.pending||state.autoplay;
}
function setPending(value) {
  state.pending=value;$('typing').hidden=!value;updateComposer();scrollToLatest();
}
function sendMessage(raw,auto=false) {
  const text=raw.trim().slice(0,400);
  if(!text||state.pending||(!auto&&state.autoplay))return;
  const token=generation;
  addMessage({role:'user',text,...(auto?{auto:true}:{})});
  $('message-input').value='';ping('send');setPending(true);
  replyTimer=setTimeout(()=>{
    if(token!==generation)return;
    let reply;
    try { reply=engine.reply({text,personality:state.personality,scene:state.scene,heat:state.heat,history:state.messages}); }
    catch { reply={text:'I had a devastating comeback, but it asked for a moment to compose itself.'}; }
    setPending(false);addMessage({role:'assistant',text:reply.text});ping();suggestionOffset=0;renderSuggestions();
    if(state.autoplay) {
      autoExchanges++;
      if(autoExchanges>=10){stopAutoplay();toast('Intermission. Your wit has the floor.');}
      else scheduleAutoplay();
    }
  },650+Math.min(text.length*4,550));
}
function stopAutoplay() {
  state.autoplay=false;clearTimeout(autoTimer);renderAutoplay();updateComposer();renderSuggestions();
}
function renderAutoplay() {
  const button=$('autoplay-button');button.classList.toggle('playing',state.autoplay);
  button.setAttribute('aria-pressed',String(state.autoplay));
  button.querySelector('use').setAttribute('href',state.autoplay?'#i-pause':'#i-play');
  button.querySelector('span').textContent=state.autoplay?'Pause the sparring':'Watch them spar';
}
function scheduleAutoplay() {
  const token=generation;
  clearTimeout(autoTimer);
  autoTimer=setTimeout(()=>{
    if(!state.autoplay||token!==generation||state.pending)return;
    const suggestions=engine.suggest({personality:state.personality,scene:state.scene,heat:state.heat,history:state.messages,offset:autoExchanges});
    sendMessage(suggestions[autoExchanges%suggestions.length],true);
  },1800);
}
function newConversation({initial=false}={}) {
  generation++;clearTimeout(replyTimer);clearTimeout(autoTimer);state.pending=false;state.autoplay=false;suggestionOffset=0;
  engine.reset();
  if(!initial||!state.messages.length)state.messages=[{role:'assistant',text:currentScene().openings[state.personality]}];
  $('messages').replaceChildren(...state.messages.map(messageElement));
  $('typing').hidden=true;
  $('message-input').value='';
  renderControls();renderAutoplay();updateStats();renderSuggestions();updateComposer();persist();scrollToLatest();
}

for(const scene of scenes){const option=document.createElement('option');option.value=scene.id;option.textContent=scene.label||scene.name;$('scene').append(option);}
$('scene').addEventListener('change',event=>{state.scene=event.target.value;newConversation();});
document.querySelectorAll('[data-heat]').forEach(button=>button.addEventListener('click',()=>{
  state.heat=Number(button.dataset.heat);renderControls();renderSuggestions();persist();
}));
$('reset-button').addEventListener('click',()=>{newConversation();toast('Clean slate. Questionable intentions.');});
$('message-form').addEventListener('submit',event=>{event.preventDefault();sendMessage($('message-input').value);});
$('message-input').addEventListener('input',updateComposer);
$('message-input').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();sendMessage(event.target.value);}});
$('shuffle-button').addEventListener('click',()=>{suggestionOffset++;renderSuggestions();});
$('autoplay-button').addEventListener('click',()=>{
  if(state.autoplay){stopAutoplay();return;}
  if(state.pending){toast('Let that comeback land first.');return;}
  state.autoplay=true;autoExchanges=0;renderAutoplay();updateComposer();scheduleAutoplay();
});
$('sound-button').addEventListener('click',()=>{
  state.sound=!state.sound;
  $('sound-button').setAttribute('aria-label',state.sound?'Turn sound off':'Turn sound on');
  $('sound-button').title=state.sound?'Turn sound off':'Turn sound on';
  $('sound-button').setAttribute('aria-pressed',String(state.sound));
  $('sound-button').querySelector('use').setAttribute('href',state.sound?'#i-volume':'#i-muted');ping();
  toast(state.sound?'A little sound, for the punchlines.':'Quietly devastating. Sound off.');
});
$('save-button').addEventListener('click',()=>{
  const heading=`QUIP — A little back & forth.\n${currentScene().name} · You & ${currentPerson().name} · ${['Warm','Cheeky','Spicy'][state.heat]}\n${new Date().toLocaleString()}\n${'─'.repeat(48)}\n\n`;
  const transcript=state.messages.map(m=>`${m.role==='user'?'You':currentPerson().name}: ${m.text}`).join('\n\n');
  const url=URL.createObjectURL(new Blob([heading+transcript+'\n\nStay sharp. Stay kind. — Quip'],{type:'text/plain;charset=utf-8'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download=`quip-${state.personality}-${state.scene}-${new Date().toISOString().slice(0,10)}.txt`;document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('That exchange is a keeper. Saved.');
});
$('how-button').addEventListener('click',()=>$('how-dialog').showModal());
for(const id of ['close-dialog','lets-play'])$(id).addEventListener('click',()=>$('how-dialog').close());
$('how-dialog').addEventListener('click',event=>{if(event.target===$('how-dialog')){const rect=event.target.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)event.target.close();}});
window.addEventListener('pagehide',()=>{if(state.autoplay)stopAutoplay();persist();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state.autoplay)stopAutoplay();});
restore();newConversation({initial:true});
