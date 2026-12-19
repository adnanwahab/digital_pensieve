import { POKEMON, TYPE_COLORS } from './data/pokemon.js';
import { VoiceController, normalizeSpeech, matchPokemon, parseCommand } from './voice.js';
import { OpenAIVoiceController } from './openai-voice.js';

const $ = id => document.getElementById(id);
const BY_ID = new Map(POKEMON.map(p => [p.id, p]));
const STORAGE_KEY = 'kanto-voice-v1';
const MOVES = { electric:'Thunderbolt',fire:'Flamethrower',water:'Hydro Pump',grass:'Razor Leaf',poison:'Poison Cloud',bug:'Silver Wind',normal:'Swift',flying:'Gust',ground:'Earthquake',rock:'Rock Slide',fighting:'Focus Blast',psychic:'Psychic',ghost:'Shadow Ball',ice:'Ice Beam',dragon:'Dragon Pulse',fairy:'Moonblast',steel:'Flash Cannon' };
const MOODS = {electric:'A little voice. A lot of energy.',fire:'A thousand sparks, waiting for your word.',water:'Let your voice make a few waves.',grass:'A little wild. A little wonderful.',psychic:'A thought taking shape in the dark.',ghost:'Some things are better left shimmering.',ice:'A moment of magic, frozen in light.',dragon:'Legends begin with a name.',bug:'Small wonders. Thousands of wings.',normal:'An old friend, in a whole new light.'};
let saved = {};
try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch {}
const state = { selected:BY_ID.get(25),mode:'explore',collected:new Set(Array.isArray(saved.collected) ? saved.collected.filter(id => BY_ID.has(id)) : []),best:Math.max(0,Number(saved.best)||0),sound:false,spin:false,quality:innerWidth < 720 ? 'low' : 'high',collectedOnly:false,engine:null,engineReady:false,selectionSeq:0 };
let run = null, toastTimer = 0, soundContext = null;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const bars = Array.from({length:23},(_,i) => { const b=document.createElement('i'); b.style.height=`${3+Math.sin(i*1.7)**2*8}px`; $('voice-wave').append(b); return b; });

function persist(){ try { localStorage.setItem(STORAGE_KEY,JSON.stringify({collected:[...state.collected],best:state.best})); } catch {} }
function say(message){ $('voice-status').textContent=message; }
function toast(message,duration=3200){ clearTimeout(toastTimer); $('toast').textContent=message; $('toast').hidden=false; toastTimer=setTimeout(()=>{ $('toast').hidden=true; },duration); }
function pad(id){return String(id).padStart(3,'0');}
function niceType(type){return type.charAt(0).toUpperCase()+type.slice(1);}
function setTextWithPeriod(el,text){ el.replaceChildren(document.createTextNode(text)); if(/[.!?]$/.test(text))return; const s=document.createElement('span');s.className='name-period';s.textContent='.';el.append(s); }
function sound(kind='select'){
  if(!state.sound)return;
  try{
    soundContext ||= new (window.AudioContext||window.webkitAudioContext)();
    if(soundContext.state==='suspended')soundContext.resume().catch(()=>{});
    const t=soundContext.currentTime;
    const notes=kind==='correct'?[523.25,659.25,783.99,1046.5]:kind==='attack'?[150,220,330,660]:kind==='miss'?[220,164.81]:[440,659.25];
    notes.forEach((f,i)=>{const o=soundContext.createOscillator(),g=soundContext.createGain();o.type=kind==='attack'?'triangle':'sine';o.frequency.setValueAtTime(f,t+i*.075);if(kind==='attack')o.frequency.exponentialRampToValueAtTime(f*1.4,t+i*.075+.22);g.gain.setValueAtTime(.0001,t+i*.075);g.gain.exponentialRampToValueAtTime(.055,t+i*.075+.015);g.gain.exponentialRampToValueAtTime(.0001,t+i*.075+.25);o.connect(g);g.connect(soundContext.destination);o.start(t+i*.075);o.stop(t+i*.075+.27);o.onended=()=>{o.disconnect();g.disconnect();};});
  }catch{}
}

let voiceProvider='browser', voice=null, voiceStatus='idle', configState='loading', configAttempt=0;
let openAIConfig={configured:false,maxSeconds:8,maxAudioBytes:524288,accessCodeRequired:false};
function showVoiceRecovery(details={}){
  if(openaiVoice.active)openaiVoice.stop('OpenAI voice cancelled while microphone help is open.');
  if(details.message)$('voice-error-detail').textContent=details.message;
  const code=[details.provider==='openai'?'OpenAI':'Browser',details.stage,details.code].filter(Boolean).join(' · ');
  $('voice-error-code').hidden=!details.code;$('voice-error-code').textContent=code;
  setTextWithPeriod($('voice-recovery-title'),details.stage==='capture'?'Microphone access needs a change':'Let’s check your voice input');
  try{$('voice-embed-tip').hidden=window.self===window.top;}catch{$('voice-embed-tip').hidden=false;}
  pauseRun('voice-dialog');
  if(!$('voice-recovery-dialog').open)$('voice-recovery-dialog').showModal();
}
function renderVoiceControls(status=voiceStatus){
  const openai=voiceProvider==='openai',capturing=status==='starting'||status==='listening';
  const label=openai?(status==='listening'?'Finish & send':status==='processing'?'Cancel request':status==='starting'?'Cancel':'Record command'):(status==='starting'?'Cancel':status==='listening'?'Stop mic':'Enable mic');
  $('mic-button').setAttribute('aria-pressed',String(capturing));
  $('mic-button').setAttribute('aria-label',label);
  $('mic-button-label').textContent=label;
  $('mic-state-dot').classList.toggle('active',capturing);
  $('voice-wave').classList.toggle('active',status==='listening');
  $('voice-cancel-button').hidden=!(openai&&status==='listening');
  $('provider-browser').setAttribute('aria-pressed',String(!openai));
  $('provider-openai').setAttribute('aria-pressed',String(openai));
  $('voice-provider-status').textContent=openai?(configState==='loading'?'Checking OpenAI…':configState==='failed'?'OpenAI service unreachable':!openAIConfig.configured?'OpenAI not configured':!openaiVoice.supported?'Audio recording unsupported':`OpenAI ready · ${openAIConfig.maxSeconds}s clips${openAIConfig.accessCodeRequired?' · access code':''}`):(browserVoice.supported?'Browser voice · continuous listening':'Browser speech unavailable · try OpenAI or type');
}
const voiceCallbacks=provider=>({
  onTranscript(text,final){if(provider!==voiceProvider)return;if(final){say(`Heard “${text}”`);handleCommand(text,'voice');}else say(`Listening: ${text}`);},
  onState(details){
    if(provider!==voiceProvider)return;
    const {state:status,message}=details;voiceStatus=status;renderVoiceControls(status);
    if(status==='starting'||status==='processing')pauseRun('voice-service');else resumeRun('voice-service');
    if(message)say(message);
    if(status==='error'||status==='unsupported'){
      toast(message||'Voice input is unavailable. You can still type every command.',6000);
      if(details.stage==='capture'||details.stage==='recognition')showVoiceRecovery(details);
      else if(details.stage==='consent'||details.stage==='access'||details.stage==='config'||/access[_-]code/.test(details.code||'')){openVoiceSetup();$('openai-config-detail').textContent=message;}
    }
  },
  onEnergy(energy){if(provider!==voiceProvider)return;state.engine?.setEnergy(energy);bars.forEach((b,i)=>{b.style.height=`${3+Math.sin(i*1.4+performance.now()*.005)**2*(5+energy*65)}px`;});}
});
const browserVoice=new VoiceController(voiceCallbacks('browser'));
const openaiVoice=new OpenAIVoiceController(voiceCallbacks('openai'));
voice=browserVoice;
function selectVoiceProvider(provider){
  if(provider===voiceProvider){if(provider==='openai'){if(openaiVoice.active)openaiVoice.stop('OpenAI voice cancelled while changing its settings.');openVoiceSetup();}return;}
  voice.stop('Voice engine changed. Microphone is off.');
  voiceProvider=provider;voice=provider==='openai'?openaiVoice:browserVoice;voiceStatus='idle';
  resumeRun('voice-service');renderVoiceControls();
  say(provider==='openai'?'OpenAI voice uses one short command at a time. Press Record command to begin.':'Browser voice selected. Press Enable mic when you’re ready.');
  if(provider==='openai')openVoiceSetup();
}
function renderOpenAISetup(){
  $('voice-access-code-label').hidden=!openAIConfig.accessCodeRequired;
  $('openai-record-button').disabled=!openAIConfig.configured||!openaiVoice.supported||configState!=='ready';
  $('openai-config-detail').textContent=configState==='loading'?'Checking the museum’s voice service…':configState==='failed'?'The museum voice service could not be reached. Check again, or use Browser voice and typed commands.':!openAIConfig.configured?'OpenAI voice is not configured on this museum server yet. Browser voice and typed commands still work.':!openaiVoice.supported?'This browser cannot record an audio clip. Use Browser voice or typed commands.':`Ready${openAIConfig.model?` · ${openAIConfig.model}`:''} · maximum ${openAIConfig.maxSeconds} seconds per command.`;
}
async function loadOpenAIConfig(){
  const attempt=++configAttempt,abort=new AbortController();configState='loading';renderOpenAISetup();renderVoiceControls();
  $('openai-refresh-button').disabled=true;const timeout=setTimeout(()=>abort.abort(),8000);
  try{
    const response=await fetch('/api/kanto-voice/config',{credentials:'same-origin',cache:'no-store',signal:abort.signal});
    if(!response.ok)throw new Error('config-unavailable');
    const result=await response.json();if(attempt!==configAttempt)return;
    openaiVoice.setConfig(result);openAIConfig=openaiVoice.config;configState='ready';
  }catch{if(attempt!==configAttempt)return;openAIConfig={...openAIConfig,configured:false};openaiVoice.setConfig(openAIConfig);configState='failed';}
  finally{clearTimeout(timeout);if(attempt===configAttempt){$('openai-refresh-button').disabled=false;renderOpenAISetup();renderVoiceControls();}}
}
function openVoiceSetup(){
  renderOpenAISetup();pauseRun('voice-dialog');
  if(!$('voice-setup-dialog').open)$('voice-setup-dialog').showModal();
}
async function recordOpenAI(){
  if(!$('openai-consent').checked){toast('Check the audio consent box before recording.');$('openai-consent').focus();return;}
  if(openAIConfig.accessCodeRequired&&!$('voice-access-code').value.trim()){toast('Enter the museum voice access code.');$('voice-access-code').focus();return;}
  $('voice-setup-dialog').close();
  await openaiVoice.start({consent:$('openai-consent').checked,accessCode:$('voice-access-code').value});
}

function updateCollection(){ $('collection-count').textContent=state.collected.size; }
function createCard(p){
  const b=document.createElement('button');b.className='dex-card';b.dataset.id=p.id;b.type='button';
  b.setAttribute('aria-label',`#${pad(p.id)} ${p.name}${state.collected.has(p.id)?', collected':''}`);
  b.setAttribute('aria-pressed',String(p.id===state.selected.id));b.classList.toggle('selected',p.id===state.selected.id);
  const n=document.createElement('span');n.className='dex-card-id';n.textContent=pad(p.id);
  const img=document.createElement('img');img.src=p.sprite;img.alt='';img.width=72;img.height=72;img.loading='lazy';img.draggable=false;
  const title=document.createElement('span');title.className='dex-card-name';title.textContent=p.name;
  b.append(n,img,title);
  if(state.collected.has(p.id)){const mark=document.createElement('span');mark.className='collected-mark';mark.textContent='✦';mark.setAttribute('aria-hidden','true');b.append(mark);}
  b.addEventListener('click',()=>{if(state.mode==='explore')summon(p);});
  return b;
}
function renderDex(){
  const query=normalizeSpeech($('dex-search').value).replace(/^number\s+/,'');
  const filtered=POKEMON.filter(p=> (!state.collectedOnly||state.collected.has(p.id)) && (!query || (String(p.id)===query || pad(p.id)===query || normalizeSpeech([p.name,...p.types,...(p.aliases||[])].join(' ')).includes(query))));
  const frag=document.createDocumentFragment();filtered.forEach(p=>frag.append(createCard(p)));$('dex-grid').replaceChildren(frag);
  $('dex-results').textContent=`${filtered.length} POKÉMON`;
  $('dex-empty').hidden=filtered.length!==0;
  $('dex-empty-detail').textContent=state.collectedOnly&&state.collected.size===0?'Identify a Pokémon in Mystery run to collect it.':'Try a different name, number, or type.';
  $('collected-filter').setAttribute('aria-pressed',String(state.collectedOnly));
}
function updateDexSelection(){document.querySelectorAll('.dex-card').forEach(b=>{const on=Number(b.dataset.id)===state.selected.id;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on));});}
function renderPokemonInfo(hidden=false){
  const p=state.selected;
  $('dex-number').textContent=hidden?'MYSTERY ENCOUNTER · ???':`KANTO · #${pad(p.id)}`;
  setTextWithPeriod($('pokemon-name'),hidden?'Who’s that Pokémon?':p.name);
  $('pokemon-description').textContent=hidden?'One silhouette. One name. Your move.':(MOODS[p.types[0]]||'An old friend, made of a thousand little lights.');
  $('type-chips').replaceChildren();
  const types=hidden?['unknown']:p.types;
  types.forEach(type=>{const chip=document.createElement('span');chip.className='type-chip';chip.style.setProperty('--type',TYPE_COLORS[type]||'#7be3df');chip.textContent=type==='unknown'?'MYSTERY TYPE':type.toUpperCase();$('type-chips').append(chip);});
  $('stage-counter').replaceChildren(document.createTextNode(`${pad(p.id)} `));const total=document.createElement('span');total.textContent='/ 150';$('stage-counter').append(total);
  $('attack-label').textContent=MOVES[p.types[0]]||'Swift';
  $('evolve-button').disabled=p.evolvesTo.length===0;
  $('evolve-button').title=p.evolvesTo.length?'Evolve this Pokémon':'No further evolution in the original 150';
  document.documentElement.style.setProperty('--type',TYPE_COLORS[p.types[0]]||'#d8ff74');
  $('particle-canvas').setAttribute('aria-label',hidden?'A mystery Pokémon silhouette made of particles':`${p.name}, formed from thousands of colorful particles. Move your pointer to stir them.`);
}
async function summon(p,{quiet=false,hidden=false}={}){
  if(!p)return false;
  if(!quiet&&openaiVoice.active)openaiVoice.stop('Voice clip cancelled because another Pokémon was selected.');
  const seq=++state.selectionSeq;
  state.selected=p;renderPokemonInfo(hidden);updateDexSelection();
  if(state.engine){
    try{state.engine.setPaused(false);state.engine.setHidden(hidden);await state.engine.setPokemon(p,{hidden});}
    catch(e){if(seq===state.selectionSeq){toast('That particle shape could not load. Try another Pokémon.');say('Shape loading failed. Please try another Pokémon.');}console.error('Pokémon load failed',e);return false;}
  }
  if(seq!==state.selectionSeq)return false;
  if(!quiet){sound('select');say(`${p.name}, I choose you! Try “attack”, “evolve”, or “explode”.`);}
  return true;
}
function setMode(mode){
  if(mode!==state.mode&&openaiVoice.active)openaiVoice.stop('Voice clip cancelled because the game mode changed.');
  state.mode=mode;
  const challenge=mode==='challenge';
  document.querySelector('.app-shell').classList.toggle('challenge-mode',challenge);
  $('explore-tab').classList.toggle('active',!challenge);$('explore-tab').setAttribute('aria-pressed',String(!challenge));
  $('challenge-tab').classList.toggle('active',challenge);$('challenge-tab').setAttribute('aria-pressed',String(challenge));
  $('dex-panel').hidden=challenge;$('challenge-panel').hidden=!challenge;
  $('explore-actions').hidden=challenge;$('challenge-actions').hidden=!challenge;$('stage-navigation').hidden=challenge;
  $('command-input').placeholder=challenge?'Say or type your Pokémon guess…':'Say “Pikachu, I choose you!”';
}
async function explore(){
  if(run)run.active=false;
  run=null;setMode('explore');$('round-banner').hidden=true;
  $('results-dialog').close();
  await summon(state.selected,{quiet:true});renderDex();
  say('Playground is open. Say any Pokémon’s name, or choose one from the Pokédex.');
}
function attack(element=state.selected.types[0],label=MOVES[element]||'Swift'){
  if(state.mode!=='explore')return;
  state.engine?.setPaused(false);state.engine?.attack(element);sound('attack');
  say(`${state.selected.name}, use ${label}!`);toast(`${state.selected.name} used ${label}!`,1800);
}
async function evolve(){
  if(state.mode!=='explore')return;
  const choices=state.selected.evolvesTo.map(id=>BY_ID.get(id)).filter(Boolean);
  if(!choices.length){toast(`${state.selected.name} has no further evolution in the original 150.`);return;}
  const transform=async p=>{ $('evolution-dialog').close();state.engine?.burst();await summon(p);sound('correct');toast(`Your Pokémon evolved into ${p.name}!`); };
  if(choices.length===1){await transform(choices[0]);return;}
  $('evolution-choices').replaceChildren();
  choices.forEach(p=>{const b=document.createElement('button');b.className='evolution-choice';const image=document.createElement('img');image.src=p.sprite;image.alt='';const label=document.createElement('span');label.textContent=p.name;b.append(image,label);b.addEventListener('click',()=>transform(p));$('evolution-choices').append(b);});
  $('evolution-dialog').showModal();say('Eevee has three evolutions. Choose Vaporeon, Jolteon, or Flareon.');
}
function randomPokemon(){ let p;do{p=POKEMON[Math.floor(Math.random()*POKEMON.length)];}while(p.id===state.selected.id);return p; }
function shuffle(items){const arr=[...items];for(let i=arr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]];}return arr;}
function renderRun(){
  if(!run)return;
  $('run-score').textContent=run.score.toLocaleString();$('best-score').textContent=`BEST ${state.best.toLocaleString()}`;
  $('combo-label').textContent=run.streak>1?`${run.streak} in a row · +${(run.streak-1)*30} bonus`:run.streak===1?'One caught. Keep going!':'Start your streak';
  $('round-number').textContent=`Encounter ${run.index+1} of ${run.rounds.length}`;
  $('round-markers').replaceChildren();run.rounds.forEach((p,i)=>{const mark=document.createElement('span');const result=run.results[i];mark.className=`round-marker ${result?(result.correct?'correct':'missed'):i===run.index?'current':''}`;mark.textContent=result?(result.correct?'✓':'·'):String(i+1);mark.title=result?`${p.name}: ${result.correct?'collected':'missed'}`:`Encounter ${i+1}`;$('round-markers').append(mark);});
}
async function startChallenge(force=false){
  if(!state.engineReady){toast('The particle stage is still getting ready. Try again in a moment.');return;}
  if(run?.active&&!force)return;
  $('results-dialog').close();$('evolution-dialog').close();
  if(run)run.active=false;
  run={active:true,rounds:shuffle(POKEMON).slice(0,10),index:0,score:0,streak:0,results:[],resolved:false,loading:true,hints:0,wrong:0,deadline:0,started:0,pauses:new Set(),pauseStarted:0};
  setMode('challenge');await beginRound();
}
async function beginRound(){
  const current=run;if(!current?.active)return;
  current.resolved=false;current.loading=true;current.hints=0;current.wrong=0;current.pauses.clear();
  $('round-banner').hidden=true;$('challenge-hint').hidden=true;$('challenge-hint').textContent='';
  $('hint-button').hidden=false;$('hint-button').disabled=false;$('hint-button').textContent='Reveal a hint';$('skip-button').hidden=false;$('next-round-button').hidden=true;
  $('challenge-instruction').textContent='Name the silhouette before time runs out.';$('command-input').value='';
  $('round-timer').textContent='30s';$('timer-bar').style.width='100%';$('timer-bar').style.background='var(--lime)';
  renderRun();
  const loaded=await summon(current.rounds[current.index],{quiet:true,hidden:true});
  if(run!==current||!current.active)return;
  if(!loaded){current.loading=false;resolveRound(false,'Shape unavailable — skipped.');return;}
  current.loading=false;current.started=performance.now();current.deadline=current.started+30000;
  if(document.hidden)pauseRun('visibility');
  if($('help-dialog').open)pauseRun('help');
  if($('voice-setup-dialog').open||$('voice-recovery-dialog').open)pauseRun('voice-dialog');
  if(voiceStatus==='starting'||voiceStatus==='processing')pauseRun('voice-service');
  say(`Encounter ${current.index+1}: who’s that Pokémon? Say its name or type a guess.`);
}
function pauseRun(reason){if(!run?.active||run.resolved||run.loading)return;if(!run.pauses.size)run.pauseStarted=performance.now();run.pauses.add(reason);}
function resumeRun(reason){if(!run?.pauses.has(reason))return;run.pauses.delete(reason);if(!run.pauses.size){const dt=performance.now()-run.pauseStarted;run.deadline+=dt;run.started+=dt;}}
function hint(){
  if(!run?.active||run.resolved||run.loading)return;
  run.hints=Math.min(2,run.hints+1);const p=run.rounds[run.index];
  $('challenge-hint').hidden=false;
  $('challenge-hint').textContent=run.hints===1?`Type: ${p.types.map(niceType).join(' / ')}. A hint costs 120 points.`:`Starts with “${p.name[0]}” and has ${p.name.replace(/[^a-z]/gi,'').length} letters. Type: ${p.types.map(niceType).join(' / ')}.`;
  $('hint-button').textContent=run.hints===1?'One more hint':'Hints revealed';$('hint-button').disabled=run.hints>=2;
  say($('challenge-hint').textContent);
}
function guess(p){
  if(!run?.active||run.resolved||run.loading)return;
  if(p.id===run.rounds[run.index].id){resolveRound(true);}
  else{run.wrong++;run.streak=0;sound('miss');renderRun();say(`Not ${p.name}. Try again — 50 points off this encounter.`);toast(`Not ${p.name}. Look closely and try again!`,2200);}
}
function resolveRound(correct,reason=''){
  if(!run?.active||run.resolved||run.loading)return;
  run.resolved=true;run.loading=false;const p=run.rounds[run.index];
  const scoringTime=run.pauses.size?run.pauseStarted:performance.now();
  const elapsed=Math.max(0,Math.min(30,(scoringTime-run.started)/1000));
  const points=correct?Math.max(100,Math.round(700-elapsed*12-run.hints*120-run.wrong*50))+run.streak*30:0;
  if(correct){run.streak++;run.score+=points;state.collected.add(p.id);persist();updateCollection();sound('correct');state.engine?.attack(p.types[0]);}
  else{run.streak=0;sound('miss');}
  run.results[run.index]={id:p.id,correct,points};
  state.engine?.setHidden(false);renderPokemonInfo(false);renderRun();
  $('round-banner').hidden=false;$('round-banner-icon').textContent=correct?'✦':'◌';
  $('round-banner-title').textContent=correct?`It’s ${p.name}!`:`Meet ${p.name}.`;
  $('round-banner-detail').textContent=correct?`+${points.toLocaleString()} points · added to your collection`:reason||'A new face to remember for next time.';
  $('challenge-instruction').textContent=correct?'You got it. Another little legend collected.':'Now you know. The next one is yours.';
  $('hint-button').hidden=true;$('skip-button').hidden=true;$('next-round-button').hidden=false;
  $('next-round-button').textContent=run.index===9?'See your results':'Next encounter';
  say(correct?`${p.name}! +${points} points. Say “next” for the next encounter.`:`It was ${p.name}. Say “next” to continue.`);
}
async function nextRound(){
  if(!run?.active||!run.resolved)return;
  if(openaiVoice.active)openaiVoice.stop('Voice clip cancelled before the next encounter.');
  if(run.index===run.rounds.length-1){finishRun();return;}
  run.index++;await beginRound();
}
function finishRun(){
  if(!run)return;run.active=false;
  const correct=run.results.filter(r=>r.correct).length;
  const isBest=run.score>state.best;state.best=Math.max(state.best,run.score);persist();
  setTextWithPeriod($('results-title'),correct>=8?'A true Kanto expert':correct>=4?'Nicely done, trainer':'Every legend starts here');
  $('results-score').textContent=run.score.toLocaleString();
  $('results-summary').textContent=`${correct} of 10 identified · ${state.collected.size} of 150 collected${isBest?' · A new personal best!':''}`;
  $('results-pokemon').replaceChildren();run.results.forEach(r=>{const p=BY_ID.get(r.id),img=document.createElement('img');img.src=p.sprite;img.alt=`${p.name}: ${r.correct?'collected':'missed'}`;img.title=img.alt;if(!r.correct)img.className='missed';$('results-pokemon').append(img);});
  $('results-dialog').showModal();sound('correct');
}
setInterval(()=>{
  if(!run?.active||run.resolved||run.loading)return;
  if(run.pauses.size){$('round-timer').textContent='Paused';return;}
  const remaining=Math.max(0,(run.deadline-performance.now())/1000);
  $('round-timer').textContent=`${Math.ceil(remaining)}s`;$('timer-bar').style.width=`${remaining/30*100}%`;
  document.querySelector('.timer-track').setAttribute('aria-valuenow',String(Math.ceil(remaining)));
  $('timer-bar').style.background=remaining<7?'#ff9986':'var(--lime)';
  if(remaining<=0)resolveRound(false,'Time’s up — another little legend to learn.');
},100);

async function handleCommand(raw,source='typed'){
  const text=raw.trim();if(!text)return;
  if(source!=='voice'&&openaiVoice.active)openaiVoice.stop('Voice clip cancelled because a typed command was submitted.');
  const cmd=parseCommand(text,POKEMON);
  if(cmd?.type==='stop'&&cmd.target==='voice'){voice.stop();return;}
  if(cmd?.type==='explore'){await explore();return;}
  if(cmd?.type==='challenge'){await startChallenge();return;}
  if(state.mode==='challenge'){
    if(cmd?.type==='hint'){hint();return;}
    if(cmd?.type==='skip'){if(run&&!run.resolved)resolveRound(false,'Encounter skipped.');else await nextRound();return;}
    if(cmd?.type==='next'){if(run?.resolved)await nextRound();else say('Finish this encounter, or say “skip” to reveal it.');return;}
    const guessPokemon=matchPokemon(text,POKEMON);
    if(guessPokemon){if(run?.resolved)say('This one is revealed. Say “next” to continue.');else guess(guessPokemon);return;}
    say('Try a Pokémon name, “hint”, or “skip”. You can type your guess below.');toast('Name the Pokémon, or ask for a hint.');return;
  }
  if(!cmd){say(`Couldn’t match “${text.slice(0,65)}”. Try a Pokémon name, number, or “attack”.`);toast('Try a Pokémon name, “evolve”, “attack”, or “random”.');return;}
  if(cmd.pokemon&&cmd.type!=='summon'){await summon(cmd.pokemon);}
  switch(cmd.type){
    case 'summon': await summon(cmd.pokemon); if($('evolution-dialog').open)$('evolution-dialog').close();break;
    case 'attack': attack(cmd.element||state.selected.types[0],cmd.move||MOVES[state.selected.types[0]]||'Swift');break;
    case 'evolve':await evolve();break;
    case 'random':await summon(randomPokemon());break;
    case 'next':await summon(BY_ID.get(state.selected.id%150+1));break;
    case 'previous':await summon(BY_ID.get((state.selected.id+148)%150+1));break;
    case 'burst':state.engine?.setPaused(false);state.engine?.burst();sound('attack');say('Scattered into stardust. Say “gather” to bring them home.');break;
    case 'gather':state.engine?.setPaused(false);state.engine?.gather();say('A thousand pieces, back together.');break;
    case 'spin':state.spin=true;state.engine?.setPaused(false);state.engine?.setSpin(true);$('spin-button').setAttribute('aria-pressed','true');say('Taking a spin. Say “stop” to settle the particles.');break;
    case 'stop':state.spin=false;state.engine?.setSpin(false);state.engine?.setPaused(true);$('spin-button').setAttribute('aria-pressed','false');say('Particles paused. Say a Pokémon name or “gather” to resume.');break;
    case 'catch':toast('Identify Pokémon in Mystery run to add them to your collection.');await startChallenge();break;
    case 'hint':case 'skip':toast('Hints and skips are available in Mystery run.');break;
    default:say('Try a Pokémon name, “attack”, “evolve”, or “random”.');
  }
}
async function toggleMic(){
  if(voiceProvider==='openai'){
    if(openaiVoice.recording){openaiVoice.finish();return;}
    if(openaiVoice.active){openaiVoice.stop();return;}
    if(configState!=='ready'||!openAIConfig.configured||!$('openai-consent').checked||(openAIConfig.accessCodeRequired&&!$('voice-access-code').value.trim())){openVoiceSetup();return;}
    await recordOpenAI();return;
  }
  if(voice.active)voice.stop();else await voice.start();
}
function openHelp(){pauseRun('help');$('help-dialog').showModal();}
$('command-form').addEventListener('submit',e=>{e.preventDefault();const t=$('command-input').value;$('command-input').value='';if(!t.trim()&&run?.resolved){nextRound();return;}handleCommand(t);});
$('mic-button').addEventListener('click',toggleMic);
$('provider-browser').addEventListener('click',()=>selectVoiceProvider('browser'));
$('provider-openai').addEventListener('click',()=>selectVoiceProvider('openai'));
$('voice-cancel-button').addEventListener('click',()=>openaiVoice.stop('Recording discarded. Microphone is off.'));
$('voice-help-button').addEventListener('click',()=>showVoiceRecovery());
$('openai-record-button').addEventListener('click',recordOpenAI);
$('openai-refresh-button').addEventListener('click',loadOpenAIConfig);
$('voice-retry-button').addEventListener('click',()=>{$('voice-recovery-dialog').close();toggleMic();});
$('voice-try-openai').addEventListener('click',()=>{$('voice-recovery-dialog').close();selectVoiceProvider('openai');});
for(const id of ['voice-setup-dialog','voice-recovery-dialog'])$(id).addEventListener('close',()=>{if(!$('voice-setup-dialog').open&&!$('voice-recovery-dialog').open)resumeRun('voice-dialog');});
$('dex-search').addEventListener('input',renderDex);
$('collected-filter').addEventListener('click',()=>{state.collectedOnly=!state.collectedOnly;renderDex();});
$('attack-button').addEventListener('click',()=>attack());
$('evolve-button').addEventListener('click',evolve);
$('burst-button').addEventListener('click',()=>handleCommand('explode'));
$('random-button').addEventListener('click',()=>summon(randomPokemon()));
$('previous-button').addEventListener('click',()=>handleCommand('previous'));
$('next-button').addEventListener('click',()=>handleCommand('next'));
$('explore-tab').addEventListener('click',()=>{if(state.mode!=='explore')explore();});
$('challenge-tab').addEventListener('click',()=>startChallenge());
$('dex-challenge-button').addEventListener('click',()=>startChallenge());
$('hint-button').addEventListener('click',hint);
$('skip-button').addEventListener('click',()=>resolveRound(false,'Encounter skipped.'));
$('next-round-button').addEventListener('click',nextRound);
$('end-run-button').addEventListener('click',explore);
$('play-again-button').addEventListener('click',()=>startChallenge(true));
$('results-explore-button').addEventListener('click',explore);
$('help-button').addEventListener('click',openHelp);$('commands-button').addEventListener('click',openHelp);
$('help-done-button').addEventListener('click',()=>$('help-dialog').close());
$('help-dialog').addEventListener('close',()=>resumeRun('help'));
$('results-dialog').addEventListener('close',()=>{if(state.mode==='challenge'&&!run?.active)explore();});
for(const b of document.querySelectorAll('.close-dialog'))b.addEventListener('click',()=>b.closest('dialog').close());
for(const d of document.querySelectorAll('dialog'))d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}});
$('sound-button').addEventListener('click',()=>{state.sound=!state.sound;$('sound-button').setAttribute('aria-pressed',String(state.sound));$('sound-button').setAttribute('aria-label',state.sound?'Turn sound off':'Turn sound on');sound();toast(state.sound?'Sound effects on':'Sound effects off',1600);});
$('spin-button').addEventListener('click',()=>{state.spin=!state.spin;state.engine?.setPaused(false);state.engine?.setSpin(state.spin);$('spin-button').setAttribute('aria-pressed',String(state.spin));$('spin-button').setAttribute('aria-label',state.spin?'Turn rotation off':'Turn rotation on');});
$('quality-button').addEventListener('click',()=>{state.quality=state.quality==='high'?'low':'high';state.engine?.setQuality(state.quality);$('quality-button').textContent=state.quality==='high'?'HQ':'LQ';toast(state.quality==='high'?'High particle detail':'Lighter particle detail',1600);});
addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.repeat)return;
  if(document.querySelector('dialog[open]'))return;
  if(/input|textarea|select/i.test(e.target.tagName)||e.target.isContentEditable)return;
  const key=e.key.toLowerCase();
  if(key==='/'){e.preventDefault();(state.mode==='explore'?$('dex-search'):$('command-input')).focus();return;}
  if(key==='m'){e.preventDefault();toggleMic();return;}
  if(state.mode==='challenge'){if(key==='h')hint();if(key==='enter'&&run?.resolved)nextRound();return;}
  const map={a:'attack',e:'evolve',b:'explode',g:'gather',r:'random',arrowright:'next',arrowleft:'previous'};
  if(map[key]){e.preventDefault();handleCommand(map[key]);}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pauseRun('visibility');}else{resumeRun('visibility');}});
addEventListener('pagehide',()=>{voice.stop();state.engine?.setPaused(true);});
addEventListener('pageshow',()=>state.engine?.setPaused(false));

updateCollection();renderDex();renderPokemonInfo();$('quality-button').textContent=state.quality==='high'?'HQ':'LQ';renderVoiceControls();loadOpenAIConfig();
if(!voice.supported){$('mic-button').setAttribute('aria-label','Show voice input support information');say('Browser speech recognition is unavailable. Select OpenAI voice if configured, type commands, or use the Pokédex.');}
async function initEngine(){
  try{
    const {createParticleStage}=await import('./particles.js');
    state.engine=await createParticleStage({canvas:$('particle-canvas'),onStatus:info=>{
      $('engine-label').textContent=`${info.renderer.toUpperCase()} · ${Number(info.particles||0).toLocaleString()} PARTICLES`;
      $('engine-label').title=info.message||(info.renderer==='Canvas'?'Graphics acceleration is unavailable here; using a lighter Canvas renderer.':'Particles rendered on your device');
    }});
    state.engine.setQuality(state.quality);
    await summon(state.selected,{quiet:true});
    state.engineReady=true;$('stage-loader').hidden=true;
    if(reducedMotion){state.engine.setSpin(false);state.engine.setPaused(true);$('stage-hint').textContent='REDUCED MOTION · CHOOSE A POKÉMON OR USE AN ACTION TO ANIMATE';}
  }catch(e){console.error('Particle stage initialization failed',e);$('stage-loader').querySelector('p').textContent='The graphics stage could not start. Please reload, or try a browser with WebGL support.';$('stage-loader').querySelector('.loader-orbit').hidden=true;$('engine-label').textContent='GRAPHICS UNAVAILABLE';say('Graphics could not initialize. Reload this page to try again.');}
}
initEngine();
// A small read-only diagnostic surface for browser verification; no microphone content is stored.
window.kantoDiagnostics={getState:()=>({mode:state.mode,selectedId:state.mode==='explore'||run?.resolved?state.selected.id:null,roster:POKEMON.length,collected:state.collected.size,ready:state.engineReady,renderer:state.engine?.getStats(),voice:{provider:voiceProvider,status:voiceStatus,openAIConfigured:openAIConfig.configured,browserSupported:browserVoice.supported,recordingSupported:openaiVoice.supported},round:run?{index:run.index,resolved:run.resolved,active:run.active,score:run.score}:null}),version:'1.1.0'};
