import { createGame, HEROES, ABILITIES } from './combat.js';
import { createBattleScene } from './scene.js';
import { createAudio } from './audio.js';
import { createVoice } from './voice.js';

// Keep movement, guard and attack inside the focused game when played on a museum wall.
window.claimsMuseumKeys = true;

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const icon = (name, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const number = n => Math.round(n).toLocaleString('en-US');
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const elapsed = t => `${Math.floor(t / 60).toString().padStart(2, '0')}:${Math.floor(t % 60).toString().padStart(2, '0')}`;
const escapeHTML = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalize = s => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const elements = { physical:{icon:'swords',color:'#e7c997'}, fire:{icon:'flame',color:'#f7aa75'}, water:{icon:'water',color:'#8acfe8'}, wind:{icon:'wind',color:'#9edbc5'}, earth:{icon:'earth',color:'#d8bd91'}, ice:{icon:'ice',color:'#b0e6ed'}, lightning:{icon:'bolt',color:'#c5b3f5'}, light:{icon:'feather',color:'#edda9e'}, heal:{icon:'heart',color:'#99d9b8'} };
const game = createGame({ difficulty:'normal', seed:42 });
const audio = createAudio();
let scene = null;
let loaded = false;
let lastFrame = 0;
let uiClock = 0;
let fpsClock = 0;
let frames = 0;
let lastSelected = -1;
let lastStatus = 'ready';
let selectedFilter = 'genis';
let activeDialog = null;
let resumeAfterDialog = false;
let toastTimer = 0;
let announceTimer = 0;
let resultTimer = 0;
let currentVoiceState = 'idle';
let pointerAttack = false;
let pointerGuard = false;
let joystick = { x:0, z:0, pointer:null };
const pressed = new Set();
const floatingNumbers = [];
const logLines = [];
let boundPhrases = {};
try { const data = JSON.parse(localStorage.getItem('last-seraph-incantations') || '{}'); if(data && typeof data === 'object' && !Array.isArray(data)) boundPhrases = Object.fromEntries(Object.entries(data).filter(([k,v])=>k.length <= 80 && ABILITIES[v]).slice(0,24)); } catch { /* Private browsing can disable storage. */ }

function portrait(id) {
  const cfg = {
    lloyd:{hair:'#655041',light:'#8b6750',coat:'#ad4b46',trim:'#e6c797',back:'#3f4240'},
    genis:{hair:'#d2e5e5',light:'#f1f2df',coat:'#478ca2',trim:'#bcdac6',back:'#234653'},
    colette:{hair:'#e9c789',light:'#fff0b9',coat:'#e9e0c4',trim:'#bda46e',back:'#41453b'},
    raine:{hair:'#d7e3df',light:'#f2f3e3',coat:'#8d749e',trim:'#d5dcbf',back:'#363e51'},
  }[id];
  const hair = id==='lloyd'
    ? '<path d="m13 31-3-14 8 2 1-12 9 6 6-10 5 12 11-5-2 12 8 6-5 8-5-12-9 3-8-4-6 9Z" fill="'+cfg.hair+'"/><path d="m16 22 5-7 4 6 8-12 3 12 10-6-4 10-14-3Z" fill="'+cfg.light+'"/>'
    : id==='colette'
    ? '<path d="M12 27C9 0 55 0 53 29l4 25-11-2-1-19-27 2-3 17-10 1Z" fill="'+cfg.hair+'"/><path d="M15 23C16 3 49 6 49 25l-13-6-1 10-10-12-6 15Z" fill="'+cfg.light+'"/>'
    : id==='genis'
    ? '<path d="M10 24Q12 5 33 7q24 1 22 25l-8 12-2-17-9-6 1 13-9-10-4 9-9 10Z" fill="'+cfg.hair+'"/><path d="m13 24 9-13 8 1-9 18 13-16 9 2-3 12 6-7 6 7-5-15-22-6Z" fill="'+cfg.light+'"/>'
    : '<path d="M11 23Q14 6 33 7q22 0 22 26l-8 27-10-13-18 10-10-9Z" fill="'+cfg.hair+'"/><path d="M13 25Q14 9 35 10q18 0 18 22L42 20l-4 10-8-10-8 14-4-7Z" fill="'+cfg.light+'"/>';
  return `<svg viewBox="0 0 64 72" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path fill="${cfg.back}" d="M0 0h64v72H0z"/><path fill="none" stroke="#dbe8ce" opacity=".12" d="m0 58 64-42M0 18l64 43M32 0v72"/><circle cx="33" cy="29" r="24" fill="none" stroke="#e4dfb0" opacity=".16"/><path d="M5 72q1-22 16-23l24 0q13 3 15 23" fill="${cfg.coat}"/><path d="m20 49 12 14 13-14-8-5-10 0Z" fill="#efc3a4"/><path d="m16 50 14 22h-8L10 54m37-4L33 72h9l12-18" fill="${cfg.trim}"/><path d="M17 24q0-15 15-15 17 0 17 17v10q-2 15-17 17-13-3-15-17Z" fill="#f4d2b4"/><ellipse cx="15" cy="34" rx="4" ry="6" fill="#e5b995"/><ellipse cx="49" cy="34" rx="4" ry="6" fill="#e5b995"/>${hair}<path d="m21 32 6 1m10 0 6-1" stroke="#443b36" stroke-width="1.4" fill="none"/><ellipse cx="25" cy="36" rx="1.7" ry="2.4" fill="${id==='colette'?'#427c94':'#4d6c75'}"/><ellipse cx="40" cy="36" rx="1.7" ry="2.4" fill="${id==='colette'?'#427c94':'#4d6c75'}"/><path d="M29 44q4 2 7-1" fill="none" stroke="#b98470" stroke-width="1"/><path d="M33 37v3" stroke="#d1a187" fill="none"/>${id==='lloyd'?'<path d="m15 29 5-4 25 1 6 5" fill="none" stroke="#c95b4a" stroke-width="3"/>':''}${id==='raine'?'<path d="M21 35h8v4h-8Zm15 0h8v4h-8Zm-7 1h7" stroke="#736779" fill="none" stroke-width=".8"/>':''}<path d="M0 69h64v3H0z" fill="${cfg.trim}" opacity=".2"/></svg>`;
}

function buildParty() {
  $('#party-cards').innerHTML = HEROES.map((h,i)=>`<button class="party-card${i===0?' selected':''}" data-hero="${i}" style="--hero-color:${h.color}" aria-label="Control ${h.name}" aria-pressed="${i===0}"><span class="hero-portrait">${portrait(h.id)}<span class="hero-index">${i+1}</span></span><span class="hero-info"><span class="hero-heading"><span class="hero-name">${h.name}</span><span class="hero-role">${h.role}</span></span><span class="hero-meter-row"><span class="meter-label">HP</span><span class="hero-meter hp-meter"><i></i></span></span><span class="hero-meter-row"><span class="meter-label">TP</span><span class="hero-meter tp-meter"><i></i></span></span><span class="hero-hp-text">${number(h.maxHp)} / ${number(h.maxHp)}</span></span><span class="hero-casting" style="transform:scaleX(0)"></span><span class="hero-status-badge" hidden></span></button>`).join('');
  $('#character-labels').innerHTML = HEROES.map(h=>`<div class="character-label" data-label="${h.id}"><span class="you-tag" hidden>YOU</span>${h.name.toUpperCase()}<span class="label-cast"></span></div>`).join('');
  $$('.party-card').forEach(button=>button.addEventListener('click',()=>selectHero(Number(button.dataset.hero))));
  $('#spell-filters').innerHTML = HEROES.map(h=>`<button data-filter="${h.id}" class="${h.id===selectedFilter?'active':''}">${h.name}</button>`).join('');
  $$('[data-filter]').forEach(button=>button.addEventListener('click',()=>{selectedFilter=button.dataset.filter;renderSpells();}));
  $('#incantation-ability').innerHTML = Object.values(ABILITIES).map(a=>`<option value="${a.id}">${HEROES.find(h=>h.id===a.actor).name} · ${a.name}</option>`).join('');
  $('#incantation-ability').value = 'indignation';
}

function buildQuickArtes() {
  const h = game.state.party[game.state.selected];
  $('#arte-buttons').innerHTML = h.abilities.map((id,i)=>{const a=ABILITIES[id],e=elements[a.element];return `<button class="action-button arte-button" data-ability="${id}" style="--arte-color:${e.color}" title="${a.name} — ${a.description} (${a.cost} TP)"><span class="cooldown-overlay"></span><kbd>${['Q','E','R'][i]}</kbd>${icon(e.icon,'ability-icon')}<span>${a.name}<small>${a.cost} TP · ${a.castTime}s cast</small></span><b class="cooldown-label"></b></button>`;}).join('');
  $$('.arte-button').forEach(button=>button.addEventListener('click',()=>doAction(()=>game.cast(button.dataset.ability))));
  $('#attack-subtitle').textContent = {lloyd:'Twin blades',genis:'Kendama',colette:'Chakrams',raine:'Light staff'}[h.id];
  lastSelected = game.state.selected;
}

function selectHero(index) {
  const result = game.selectHero(index);
  if(!result.ok) return toast(result.reason);
  pressed.clear(); pointerGuard = false; pointerAttack = false;
  updateHUD(true);
  if($('#spell-drawer').open) renderItems();
}

function toast(message, duration=3400) {
  $('#toast').textContent=message; $('#toast').classList.add('visible');
  if(activeDialog){const dialog=$(`#${activeDialog}`);let notice=dialog.querySelector('.dialog-notice');if(!notice){notice=document.createElement('p');notice.className='dialog-notice';notice.setAttribute('role','status');dialog.append(notice);}notice.textContent=message;}
  $('#a11y-status').textContent=message;
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),duration);
}
function announce(title, subtitle='', duration=2600) {
  $('#announcer').replaceChildren();
  if(subtitle){const s=document.createElement('small');s.textContent=subtitle;$('#announcer').append(s);}
  const h=document.createElement('strong');h.textContent=title;$('#announcer').append(h);
  $('#announcer').classList.add('visible');
  clearTimeout(announceTimer);announceTimer=setTimeout(()=>$('#announcer').classList.remove('visible'),duration);
}
function doAction(fn,{quiet=false,close=false}={}) {
  if(!loaded)return {ok:false,reason:'The arena is still loading.'};
  if(close && activeDialog) closeDialog(activeDialog);
  const result=fn();
  if(result && !result.ok && !quiet) toast(result.reason);
  updateHUD();return result;
}

function openDialog(id,tab) {
  const dialog=$(`#${id}`);
  if(activeDialog===id){ if(tab) setTab(tab);return; }
  const wasPlaying=resumeAfterDialog || game.state.status==='playing';
  if(activeDialog){const old=$(`#${activeDialog}`);old.close();}
  clearInput();
  resumeAfterDialog=wasPlaying;
  if(game.state.status==='playing')game.setPaused(true);
  activeDialog=id;dialog.showModal();
  if(id==='spell-drawer'){setTab(tab||'artes');renderSpells();renderItems();}
  updateHUD();
}
function closeDialog(id=activeDialog) {
  if(!id)return;
  $(`#${id}`).close();
  if(activeDialog===id){activeDialog=null;if(resumeAfterDialog && game.state.status==='paused')game.setPaused(false);resumeAfterDialog=false;}
  clearInput();updateHUD();
  $('#battle-canvas').focus({preventScroll:true});
}
function setTab(tab) {
  $$('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  ['artes','items','voice'].forEach(t=>$(`#tab-${t}`).hidden=t!==tab);
  $('#drawer-title').textContent={artes:'The artes grimoire',items:'A little help from friends',voice:'Speak your magic'}[tab];
  if(tab==='items')renderItems();
  if(tab==='voice')renderCustomPhrases();
}
function renderSpells() {
  const term=normalize($('#spell-search').value);
  $$('[data-filter]').forEach(b=>b.classList.toggle('active',b.dataset.filter===selectedFilter));
  const entries=Object.values(ABILITIES).filter(a=>a.actor===selectedFilter && (!term || normalize(a.name+' '+a.element+' '+a.description).includes(term)));
  const battleAvailable=['playing','paused'].includes(game.state.status);
  $('#spell-list').innerHTML=entries.length?entries.map(a=>{
    const e=elements[a.element],owner=game.state.party.find(h=>h.id===a.actor);
    const cooldown=owner.cooldowns[a.id]||0;
    const status=!battleAvailable?'Enter battle to cast':!owner.alive?'Companion is down':owner.cast?`Casting ${owner.cast.name}`:cooldown>0?`${Math.ceil(cooldown)}s cooldown`:owner.tp<a.cost?'Needs an Orange Gel':`${a.castTime}s cast · ${a.cooldown}s recovery`;
    return `<button class="spell-row" data-cast="${a.id}" style="--arte-color:${e.color}"${!battleAvailable?' disabled':''}>${icon(e.icon)}<span class="spell-row-body"><span class="spell-row-head"><strong>${a.name}</strong><span>${a.cost} TP</span></span><p>${a.description}</p><small>${status}</small></span></button>`;
  }).join(''):'<p class="empty-search">No artes match that search.</p>';
  $$('[data-cast]').forEach(button=>button.addEventListener('click',()=>doAction(()=>game.cast(button.dataset.cast),{close:true})));
}
function renderItems() {
  const s=game.state,available=['playing','paused'].includes(s.status);
  const items=[{id:'apple',name:'Apple Gel',description:'Restore 40% of the selected hero’s HP.',color:'#bdca86'},{id:'orange',name:'Orange Gel',description:'Restore 60% of the selected hero’s TP.',color:'#dbb978'},{id:'life',name:'Life Bottle',description:'Revive a fallen hero with 40% HP.',color:'#b6b9e5'}];
  $('#item-list').innerHTML=items.map(item=>`<button class="item-row" data-item="${item.id}" style="--item-color:${item.color}"${!available||s.items[item.id]<=0?' disabled':''}>${icon('potion')}<div><strong>${item.name}</strong><p>${item.description}</p></div><b>×${s.items[item.id]}</b></button>`).join('');
  $('#item-hero-select').innerHTML=s.party.map((h,i)=>`<button data-item-hero="${i}" class="${s.selected===i?'active':''}">${h.name}<br><small>${h.alive?number(h.hp)+' HP':'FALLEN'}</small></button>`).join('');
  $$('[data-item]').forEach(b=>b.addEventListener('click',()=>doAction(()=>game.useItem(b.dataset.item),{close:true})));
  $$('[data-item-hero]').forEach(b=>b.addEventListener('click',()=>selectHero(Number(b.dataset.itemHero))));
}
function renderCustomPhrases() {
  $('#custom-phrases').replaceChildren();
  for(const [phrase,id] of Object.entries(boundPhrases)){
    const row=document.createElement('div');row.className='custom-phrase';
    const text=document.createElement('span');text.textContent=`“${phrase}” · ${ABILITIES[id].name}`;
    const remove=document.createElement('button');remove.textContent='×';remove.setAttribute('aria-label',`Remove ${phrase}`);
    remove.addEventListener('click',()=>{delete boundPhrases[phrase];savePhrases();renderCustomPhrases();});
    row.append(text,remove);$('#custom-phrases').append(row);
  }
}
function savePhrases() {try{localStorage.setItem('last-seraph-incantations',JSON.stringify(boundPhrases));return true;}catch{return false;}}

function updateHUD(force=false) {
  const s=game.state,hero=s.party[s.selected],playing=s.status==='playing';
  if(lastSelected!==s.selected || force)buildQuickArtes();
  document.body.dataset.battleStatus=s.status;
  document.body.classList.toggle('is-ready',s.status==='ready');
  $('#intro-panel').inert=s.status!=='ready'||!loaded;
  $('#battle-sidebar').inert=s.status==='ready';
  if(lastStatus!==s.status){lastStatus=s.status;$('#a11y-status').textContent=`Battle ${s.status}.`;}
  const pct=clamp(s.boss.hp/s.boss.maxHp,0,1);
  $('#boss-health-fill').style.transform=`scaleX(${pct})`;$('#boss-health-ghost').style.transform=`scaleX(${pct})`;
  $('#boss-health').setAttribute('aria-valuenow',String(Math.round(pct*100)));
  $('#boss-phase').textContent=`PHASE ${['I','II','III'][s.boss.phase-1]} / III`;
  $('#boss-hp-text').textContent=s.status==='ready'?'THE FINAL ENCOUNTER':`${number(s.boss.hp)} / ${number(s.boss.maxHp)}`;
  $('#boss-subtitle').textContent=s.boss.staggered>0?'STAGGERED · +40% DAMAGE':s.status==='ready'?'An oath, broken by eternity.':`BREAK ${Math.floor(s.boss.stagger)}% · ${s.boss.phaseName}`;
  $('#boss-cast').hidden=!s.boss.cast;
  if(s.boss.cast){$('#boss-cast-name').textContent=s.boss.cast.name;$('#boss-cast-fill').style.transform=`scaleX(${clamp(1-s.boss.cast.remaining/s.boss.cast.duration,0,1)})`;}
  $$('.party-card').forEach((card,i)=>{
    const h=s.party[i];
    card.classList.toggle('selected',s.selected===i);card.classList.toggle('fallen',!h.alive);card.classList.toggle('low-hp',h.hp/h.maxHp<.3);card.classList.toggle('guarding',h.guarding);
    card.setAttribute('aria-pressed',String(s.selected===i));card.setAttribute('aria-label',`${h.name}, ${h.alive?number(h.hp)+' HP, '+Math.floor(h.tp)+' TP':'fallen'}. Press ${i+1} to control.`);
    card.querySelector('.hp-meter i').style.transform=`scaleX(${h.hp/h.maxHp})`;
    card.querySelector('.tp-meter i').style.transform=`scaleX(${h.tp/h.maxTp})`;
    card.querySelector('.hero-hp-text').textContent=h.alive?`${number(h.hp)} / ${number(h.maxHp)}`:'FALLEN';
    card.querySelector('.hero-casting').style.transform=`scaleX(${h.cast?clamp(1-h.cast.remaining/h.cast.duration,0,1):0})`;
    const badge=card.querySelector('.hero-status-badge');badge.hidden=!(h.cast||h.guarding||s.buff>0);badge.textContent=h.cast?'CASTING':h.guarding?'GUARD':s.buff>0?'HOLY SONG':'';
    const label=$(`[data-label="${h.id}"]`);label.classList.toggle('selected',s.selected===i);label.querySelector('.you-tag').hidden=s.selected!==i||s.status==='ready';label.querySelector('.label-cast').textContent=h.cast?h.cast.name:!h.alive?'FALLEN':'';
  });
  $$('.arte-button').forEach(b=>{
    const a=ABILITIES[b.dataset.ability],cooldown=hero.cooldowns[a.id]||0;
    b.disabled=!playing||!hero.alive||!!hero.cast||cooldown>0||hero.tp<a.cost;
    b.classList.toggle('cooling',cooldown>0);
    b.querySelector('.cooldown-overlay').style.transform=`scaleY(${clamp(cooldown/a.cooldown,0,1)})`;
    b.querySelector('.cooldown-label').textContent=cooldown>0?`${Math.ceil(cooldown)}s`:hero.tp<a.cost?'LOW TP':'';
  });
  $('#attack-button').disabled=!playing||!hero.alive||!!hero.cast;
  $('#dodge-button').disabled=!playing||!hero.alive||(hero.cooldowns.dodge||0)>0;
  $('#guard-button').disabled=!playing||!hero.alive||!!hero.cast;
  $('#guard-button').classList.toggle('active',hero.guarding);
  $('#guard-button').setAttribute('aria-pressed',String(hero.guarding));
  $('#pause-toggle').disabled=!['playing','paused'].includes(s.status);
  $('#unison-button').disabled=!playing||s.unison<100||s.party.some(h=>!h.alive);
  $('#unison-button').classList.toggle('ready',s.unison>=100);
  $('#unison-value').textContent=s.unison>=100?'READY':`${Math.floor(s.unison)}%`;
  $('#unison-progress').style.strokeDashoffset=String(175.93*(1-s.unison/100));
  $('#combo-panel').hidden=s.combo<2||s.status==='ready';$('#combo-count').textContent=s.combo;
  $('#combo-message').textContent=s.combo>30?'An unbroken symphony':s.combo>10?'Keep the pressure on':'Find your rhythm';
  $('#party-label').textContent=s.status==='ready'?'YOUR PARTY':`${hero.name.toUpperCase()} · UNDER YOUR CONTROL`;
  $('#time-label').textContent=s.status==='ready'?'SWITCH WITH 1–4':`${elapsed(s.time)} · ${s.difficulty.toUpperCase()}`;
  $('#battle-tip-text').textContent=s.boss.staggered>0?'His guard is broken. Unleash your strongest artes.':s.boss.cast?`${s.boss.cast.name} is coming. Move out of the marked ground.`:s.unison>=100?'Your party is in harmony. Press U for a Unison Attack.':hero.cast?`${hero.name} is casting ${hero.cast.name}…`:s.message;
  $$('[data-tactic]').forEach(b=>b.classList.toggle('active',s.tactic===b.dataset.tactic));
  $('#tactic-description').textContent={balanced:'Your companions balance offense and care.',aggressive:'Commit your mana. Keep up the pressure.',defensive:'Stay mobile. Put your companions first.'}[s.tactic];
}

function updateLabels() {
  if(!scene)return;
  game.state.party.forEach(h=>{
    const p=scene.project(h.x,h.id==='genis'?2.45:2.75,h.z),label=$(`[data-label="${h.id}"]`);
    label.style.left=`${p.x}px`;label.style.top=`${p.y}px`;label.style.opacity=p.visible?'1':'0';
  });
}
function addDamageNumber(event) {
  if(!scene||!event.amount||floatingNumbers.length>=30)return;
  const p=scene.project(event.x||0,event.target==='mithos'?3.4:2.2,event.z||0);
  if(!p.visible)return;
  const node=document.createElement('span');
  node.className=`damage-number ${event.type==='heal'?'heal':event.target!=='mithos'?'hurt':''}${event.amount>=3000?' big':''}`;
  node.textContent=`${event.type==='heal'?'+':''}${number(event.amount)}${event.name?.includes('TP')?' TP':''}`;
  const spread=((floatingNumbers.length*31)%61)-30;
  node.style.left=`${p.x+spread}px`;node.style.top=`${p.y-((floatingNumbers.length*13)%25)}px`;
  $('#damage-layer').append(node);floatingNumbers.push({node,life:1.15});
}
function addLog(text) {
  if(!text)return;
  if(logLines[0]===text)return;
  logLines.unshift(text);if(logLines.length>3)logLines.pop();
  $('#battle-log').replaceChildren(...logLines.map(line=>{const p=document.createElement('p');p.textContent=line;return p;}));
}
function processEvents() {
  for(const event of game.drainEvents()){
    scene?.emit(event);audio.emit(event);
    if(event.type==='damage'||event.type==='heal')addDamageNumber(event);
    if(event.type==='cast'&&event.actor!=='mithos')addLog(`${HEROES.find(h=>h.id===event.actor)?.name||'Mithos'} · ${event.name}`);
    if(event.type==='log')addLog(event.text);
    if(event.type==='start')announce('Stand together.','THE LAST SERAPH',2000);
    if(event.type==='phase'){announce(event.name,`PHASE ${['I','II','III'][(event.amount||1)-1]}`,3000);addLog(event.text);}
    if(event.type==='stagger'){announce(event.name,'STRIKE WHILE HIS GUARD IS DOWN',1600);addLog(event.text);}
    if(event.type==='unison')announce(event.name,'UNISON ATTACK',3000);
    if(event.type==='victory'||event.type==='defeat'){
      clearInput();voice.stop();announce(event.type==='victory'?'Victory':'The song falls silent',event.type==='victory'?'FOUR HEARTS. ONE LIGHT.':'REGROUP. RETURN. RISE.',2500);
      clearTimeout(resultTimer);resultTimer=setTimeout(showResult,2500);
    }
  }
}

function startBattle() {
  if(!loaded || game.state.status!=='ready')return;
  audio.unlock();
  const selected=game.state.selected;
  game.restart($('input[name="difficulty"]:checked').value);game.selectHero(selected);game.start();
  clearInput();updateHUD(true);$('#battle-canvas').focus({preventScroll:true});
}
function restartBattle() {
  clearTimeout(resultTimer);
  if(activeDialog){$(`#${activeDialog}`).close();activeDialog=null;}
  resumeAfterDialog=false;clearInput();voice.stop();
  game.restart($('input[name="difficulty"]:checked').value);
  $('#announcer').classList.remove('visible');$('#toast').classList.remove('visible');
  logLines.length=0;$('#battle-log').replaceChildren();
  floatingNumbers.forEach(f=>f.node.remove());floatingNumbers.length=0;
  updateHUD(true);$('#start-button').focus({preventScroll:true});
}
function showResult() {
  const s=game.state;if(!['victory','defeat'].includes(s.status))return;
  if(activeDialog){$(`#${activeDialog}`).close();activeDialog=null;}
  const win=s.status==='victory';
  $('#result-caption').textContent=win?'THE FINAL NOTE':'ANOTHER CHANCE';
  $('#result-title').textContent=win?'A world worth saving.':'Your story isn’t over.';
  $('#result-description').textContent=win?'Four voices. One unbroken bond.':'Try Story difficulty, protect Raine, and leave the glowing attack zones.';
  $('#result-stats').innerHTML=[['BATTLE TIME',elapsed(s.time)],['BEST COMBO',`${s.bestCombo} hits`],['DAMAGE DEALT',number(s.stats.damageDealt)],['ARTES CAST',s.stats.casts]].map(([label,value])=>`<div><span>${label}</span><strong>${value}</strong></div>`).join('');
  resumeAfterDialog=false;activeDialog='result-dialog';$('#result-dialog').showModal();
}

function clearInput() {
  pressed.clear();pointerAttack=false;pointerGuard=false;joystick.x=0;joystick.z=0;joystick.pointer=null;
  $('#joystick-knob').style.transform='translate(0,0)';game.move(0,0,false);
}
function togglePause() {
  if(activeDialog){closeDialog();return;}
  if(game.state.status==='playing')openDialog('pause-dialog');
  else if(game.state.status==='paused')game.setPaused(false);
}
function gameplayInput() {
  if(activeDialog||game.state.status!=='playing')return;
  const dx=(pressed.has('KeyD')||pressed.has('ArrowRight')?1:0)-(pressed.has('KeyA')||pressed.has('ArrowLeft')?1:0)+joystick.x;
  const dz=(pressed.has('KeyS')||pressed.has('ArrowDown')?1:0)-(pressed.has('KeyW')||pressed.has('ArrowUp')?1:0)+joystick.z;
  const guard=pressed.has('ShiftLeft')||pressed.has('ShiftRight')||pointerGuard;
  game.move(dx,dz,guard);
  if(!guard && (pressed.has('Space')||pointerAttack)) game.attack();
}

const voice=createVoice({onCommand:command=>handleCommand(command,'voice'),onStatus:({state,text})=>{
  currentVoiceState=state;
  const active=state==='listening'||state==='starting';
  $('#voice-toggle').setAttribute('aria-pressed',String(active));$('#voice-button-label').textContent=active?'Listening':'Voice';
  $('#listen-banner').hidden=!active;$('#listen-text').textContent=active?text:'Listening for an incantation…';
  $('#voice-status-title').textContent={idle:'Your voice is an incantation.',listening:'Your party is listening.',starting:'Opening the voice channel…',error:'Let’s try another way.',unsupported:'Use a typed incantation.'}[state];
  $('#voice-status-detail').textContent=text;
  $('#drawer-listen').textContent=active?'Stop listening':'Listen for spells';
  if(state==='error'||state==='unsupported')toast(text,7000);
}});

function handleCommand(raw,source='typed') {
  const text=normalize(raw);
  if(!text)return;
  if(source==='voice'){$('#listen-text').textContent=`Heard: “${String(raw).slice(0,100)}”`;}
  if(/\b(dont|don t|do not|never)\b/.test(text)){toast('Command cancelled.');return;}
  if(/\b(stop listening|microphone off|voice off)\b/.test(text)){voice.stop();return;}
  if(/^(start|begin|enter)( the)? battle$/.test(text)){if(activeDialog)closeDialog();startBattle();return;}
  if(/^(pause|pause battle|hold on)$/.test(text)){if(!activeDialog)openDialog('pause-dialog');return;}
  if(/^(resume|continue|resume battle)$/.test(text)){if(activeDialog)closeDialog();else game.setPaused(false);return;}
  let result;
  const bound=Object.entries(boundPhrases).find(([phrase])=>text===phrase||text.endsWith(' '+phrase));
  const spell=Object.values(ABILITIES).sort((a,b)=>b.name.length-a.name.length).find(a=>text.includes(normalize(a.name)));
  if(bound||spell){const id=bound?bound[1]:spell.id;result=doAction(()=>game.cast(id),{close:true});if(result.ok)toast(`${HEROES.find(h=>h.id===ABILITIES[id].actor).name} · ${ABILITIES[id].name}`,1800);return;}
  if(/\b(unison|unison attack|fourfold radiance)\b/.test(text)){doAction(()=>game.unison(),{close:true});return;}
  if(/\b(heal us|heal everyone|heal party|heal the party|group heal)\b/.test(text)){doAction(()=>game.cast('revitalize'),{close:true});return;}
  if(/\b(heal|first aid|healing)\b/.test(text)){doAction(()=>game.cast('firstAid'),{close:true});return;}
  if(/\b(revive|resurrect)\b/.test(text)){doAction(()=>game.cast('resurrection'),{close:true});return;}
  if(/\b(apple gel|orange gel|life bottle)\b/.test(text)){const type=text.includes('apple')?'apple':text.includes('orange')?'orange':'life';doAction(()=>game.useItem(type),{close:true});return;}
  const heroAliases=[['lloyd',['lloyd','lloyd irving','lloyd erving']],['genis',['genis','genius','genus','jenice','genis sage']],['colette',['colette','collette','collet','collette brunel']],['raine',['raine','rain','raine sage']]];
  if(/\b(switch|control|play as|select)\b/.test(text)||heroAliases.some(([,aliases])=>aliases.includes(text))){
    const found=heroAliases.find(([,aliases])=>aliases.some(a=>new RegExp(`\\b${a}\\b`).test(text)));
    if(found){if(activeDialog)closeDialog();selectHero(found[0]);toast(`${HEROES.find(h=>h.id===found[0]).name} is under your control.`,1800);return;}
  }
  if(/^(attack|strike|attack mithos|go)$/.test(text)){doAction(()=>game.attack(),{close:true});return;}
  if(/\b(dodge|evade)\b/.test(text)){doAction(()=>game.dodge(),{close:true});return;}
  if(/\b(defend|defensive|assault|aggressive|balanced)\b/.test(text)){
    const tactic=/defend|defensive/.test(text)?'defensive':/assault|aggressive/.test(text)?'aggressive':'balanced';game.setTactic(tactic);updateHUD();toast(`Party tactics: ${tactic}.`);return;
  }
  toast(`No command matched “${String(raw).slice(0,80)}”. Try an arte name, “heal”, or “switch to Genis”.`,5000);
}

buildParty();updateHUD(true);renderCustomPhrases();
$('#battle-canvas').tabIndex=-1;
$('#start-button').addEventListener('click',startBattle);
$('#restart-button').addEventListener('click',restartBattle);$('#play-again').addEventListener('click',restartBattle);
$('#pause-toggle').addEventListener('click',togglePause);$('#resume-button').addEventListener('click',()=>closeDialog('pause-dialog'));
$('#help-toggle').addEventListener('click',()=>openDialog('help-dialog'));$('#intro-guide').addEventListener('click',()=>openDialog('help-dialog'));
$('#intro-spells').addEventListener('click',()=>openDialog('spell-drawer','artes'));
$('#spellbook-toggle').addEventListener('click',()=>openDialog('spell-drawer','artes'));
$('#items-toggle').addEventListener('click',()=>openDialog('spell-drawer','items'));
$('#voice-toggle').addEventListener('click',()=>{if(['listening','starting'].includes(currentVoiceState))voice.stop();else openDialog('spell-drawer','voice');});
$('#drawer-listen').addEventListener('click',()=>{if(!['listening','starting'].includes(currentVoiceState)&&game.state.status==='paused')closeDialog('spell-drawer');voice.toggle();});
$('#stop-voice').addEventListener('click',()=>voice.stop());
$('#attack-button').addEventListener('pointerdown',event=>{if(event.button!==0)return;pointerAttack=true;doAction(()=>game.attack(),{quiet:true});});
$('#attack-button').addEventListener('click',event=>{if(event.detail===0)doAction(()=>game.attack());});
$('#dodge-button').addEventListener('click',()=>doAction(()=>game.dodge()));
$('#guard-button').addEventListener('pointerdown',event=>{if(event.button!==0)return;pointerGuard=true;});
$('#guard-button').addEventListener('keydown',event=>{if(event.code==='Space'||event.code==='Enter'){event.preventDefault();pointerGuard=true;}});
$('#guard-button').addEventListener('keyup',event=>{if(event.code==='Space'||event.code==='Enter')pointerGuard=false;});
$('#guard-button').addEventListener('blur',()=>{pointerGuard=false;});
$('#attack-button').addEventListener('keydown',event=>{if(event.code==='Space'||event.code==='Enter'){event.preventDefault();pointerAttack=true;}});
$('#attack-button').addEventListener('keyup',event=>{if(event.code==='Space'||event.code==='Enter')pointerAttack=false;});
$('#attack-button').addEventListener('blur',()=>{pointerAttack=false;});
$('#unison-button').addEventListener('click',()=>doAction(()=>game.unison()));
window.addEventListener('pointerup',()=>{pointerAttack=false;pointerGuard=false;});window.addEventListener('pointercancel',()=>{pointerAttack=false;pointerGuard=false;});
$$('[data-tactic]').forEach(button=>button.addEventListener('click',()=>{game.setTactic(button.dataset.tactic);updateHUD();}));
$$('[data-close]').forEach(button=>button.addEventListener('click',()=>closeDialog(button.dataset.close)));
$$('[data-tab]').forEach(button=>button.addEventListener('click',()=>setTab(button.dataset.tab)));
$$('dialog').forEach(dialog=>{dialog.addEventListener('cancel',event=>{event.preventDefault();if(dialog.id!=='result-dialog')closeDialog(dialog.id);});dialog.addEventListener('click',event=>{if(event.target!==dialog||dialog.id==='result-dialog')return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeDialog(dialog.id);});});
$('#spell-search').addEventListener('input',renderSpells);
$$('[data-phrase]').forEach(b=>b.addEventListener('click',()=>handleCommand(b.dataset.phrase)));
$('#command-form').addEventListener('submit',event=>{event.preventDefault();handleCommand($('#command-input').value);$('#command-input').value='';});
$('#incantation-form').addEventListener('submit',event=>{
  event.preventDefault();const phrase=normalize($('#incantation-phrase').value),id=$('#incantation-ability').value;
  if(phrase.length<4)return toast('Use an incantation of at least four characters.');
  if(Object.keys(boundPhrases).length>=24&&!boundPhrases[phrase])return toast('You have 24 incantations. Remove one before binding another.');
  boundPhrases[phrase]=id;const saved=savePhrases();renderCustomPhrases();$('#incantation-phrase').value='';
  toast(saved?`“${phrase}” is bound to ${ABILITIES[id].name}.`:'Incantation bound for this session. Browser storage is unavailable.');
});
$('#sound-toggle').addEventListener('click',async()=>{
  if(!(await audio.unlock()))return toast('This browser could not start audio. The battle still works silently.');
  audio.setEnabled(!audio.enabled);
  $('#sound-toggle').innerHTML=icon(audio.enabled?'volume':'muted');$('#sound-toggle').setAttribute('aria-pressed',String(audio.enabled));$('#sound-toggle').setAttribute('aria-label',audio.enabled?'Mute sound':'Enable sound');$('#sound-toggle').title=audio.enabled?'Mute sound':'Enable sound';
});
$('#quality-select').addEventListener('change',()=>{scene?.setQuality($('#quality-select').value);toast($('#quality-select').value==='low'?'Performance mode enabled.':'Full atmosphere enabled.');});
document.addEventListener('keydown',event=>{
  if(event.metaKey||event.ctrlKey||event.altKey)return;
  const editable=/INPUT|TEXTAREA|SELECT/.test(event.target?.tagName)||event.target?.isContentEditable;
  if(editable)return;
  const nativeControl=event.target?.closest?.('button,a,summary');
  if(nativeControl&&(event.code==='Space'||event.code==='Enter'))return;
  if(event.code==='Escape'){event.preventDefault();if(activeDialog==='result-dialog')return;togglePause();return;}
  if(activeDialog)return;
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code))event.preventDefault();
  pressed.add(event.code);
  if(event.repeat)return;
  if(event.code==='Enter'){startBattle();return;}
  if(event.code==='KeyH'){openDialog('help-dialog');return;}
  if(event.code==='KeyV'){voice.toggle();return;}
  const index=['Digit1','Digit2','Digit3','Digit4'].indexOf(event.code);
  if(index!==-1){selectHero(index);return;}
  if(game.state.status!=='playing')return;
  const aIndex=['KeyQ','KeyE','KeyR'].indexOf(event.code);
  if(aIndex!==-1)doAction(()=>game.cast(game.state.party[game.state.selected].abilities[aIndex]));
  if(event.code==='KeyF')doAction(()=>game.dodge());
  if(event.code==='KeyU')doAction(()=>game.unison());
  if(event.code==='KeyB')openDialog('spell-drawer','artes');
});
document.addEventListener('keyup',event=>pressed.delete(event.code));
window.addEventListener('blur',()=>{clearInput();if(game.state.status==='playing'&&!activeDialog)openDialog('pause-dialog');});
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();voice.stop();if(game.state.status==='playing'&&!activeDialog)openDialog('pause-dialog');}});
window.addEventListener('resize',()=>scene?.resize());
$('#joystick').addEventListener('pointerdown',event=>{if(game.state.status!=='playing')return;event.preventDefault();joystick.pointer=event.pointerId;$('#joystick').setPointerCapture(event.pointerId);moveJoystick(event);});
$('#joystick').addEventListener('pointermove',event=>{if(joystick.pointer===event.pointerId)moveJoystick(event);});
function releaseJoystick(){joystick.pointer=null;joystick.x=0;joystick.z=0;$('#joystick-knob').style.transform='translate(0,0)';}
$('#joystick').addEventListener('pointerup',releaseJoystick);$('#joystick').addEventListener('pointercancel',releaseJoystick);
function moveJoystick(event){const r=$('#joystick').getBoundingClientRect(),radius=r.width*.35;let x=event.clientX-r.left-r.width/2,z=event.clientY-r.top-r.height/2;const d=Math.hypot(x,z);if(d>radius){x*=radius/d;z*=radius/d;}joystick.x=x/radius;joystick.z=z/radius;$('#joystick-knob').style.transform=`translate(${x}px,${z}px)`;}

function frame(now) {
  const realDt=lastFrame?Math.min(.15,(now-lastFrame)/1000):1/60;lastFrame=now;
  const dt=Math.min(realDt,.05);
  gameplayInput();game.update(dt);processEvents();
  try{scene.render(game.state,dt);}catch(error){showLoadError(error);return;}
  audio.update(dt,game.state);updateLabels();
  for(let i=floatingNumbers.length-1;i>=0;i--){const f=floatingNumbers[i];f.life-=realDt;if(f.life<=0){f.node.remove();floatingNumbers.splice(i,1);}}
  uiClock+=realDt;fpsClock+=realDt;frames++;
  if(uiClock>.075){uiClock=0;updateHUD();}
  if(fpsClock>1){$('#fps-value').textContent=`${Math.round(frames/fpsClock)} FPS`;frames=0;fpsClock=0;}
  requestAnimationFrame(frame);
}
function showLoadError(error){
  console.error('Battle renderer could not continue:',error);
  loaded=false;document.body.classList.add('is-loading');$('#load-status').classList.add('error');$('#load-message').textContent='The 3D renderer could not start. Try reloading with browser graphics acceleration enabled. WebGPU and WebGL2 are supported.';
  const detail=document.createElement('small');detail.textContent=String(error?.message||error).slice(0,180);$('#load-status').append(detail);
  const reload=document.createElement('button');reload.className='primary-button';reload.textContent='Reload arena';reload.onclick=()=>location.reload();$('#load-status').append(reload);
  $('#start-button').disabled=true;
  if(game.state.status==='playing')game.setPaused(true);
}
async function boot(){
  try{
    scene=await createBattleScene($('#battle-canvas'),{reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches});
    scene.render(game.state,1/60);
    loaded=true;document.body.classList.remove('is-loading');
    $('#renderer-type').textContent=scene.backend.toUpperCase();$('#renderer-type').title=`Three.js ${scene.backend} · ${number(scene.particleCount)} ambient particles${scene.backend==='WebGPU'?' simulated on the GPU':''}`;
    $('#start-button').disabled=false;$('#start-button span').textContent='Enter battle';
    requestAnimationFrame(frame);
  }catch(error){showLoadError(error);}
}
window.addEventListener('pagehide',event=>{if(event.persisted){voice.stop();clearInput();return;}voice.dispose();audio.dispose();scene?.dispose();});
boot();
