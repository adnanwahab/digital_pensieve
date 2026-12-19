/* Application shell: selection, hotbar, voice, accessibility, sound and match UI. */
(function () {
  'use strict';
  window.claimsMuseumKeys=true;
  const $ = id => document.getElementById(id);
  const WG = window.WG;
  if (!WG || !WG.Game || !WG.Renderer || !WG.VoiceController) {
    $('intro-panel').innerHTML = '<h2>Battlefield loading failed</h2><p>Please reload this page. A game file did not arrive.</p>';
    return;
  }
  const icons = {damage:'✧',heal:'✚',shield:'⬡',dot:'✴',hot:'❋',stun:'✦',root:'⌘',slow:'❄',speed:'»',charge:'↯',teleport:'◇',cleanse:'✺',revive:'✝',summon:'♜',stealth:'◐',drain:'◈',aoe:'✷',taunt:'⚑',dispel:'✵'};
  const orderSymbols = {capture:'⚑',defend:'⬡',escort:'◇',attack:'⚔',retreat:'⌂',hold:'Ⅱ',move:'·',mid:'◎'};
  const roleNames={tank:'Frontline tank',healer:'Healer & support',ranged:'Ranged damage',melee:'Melee damage'};
  const classDescriptions={warrior:'Steel, pressure, and battlefield control.',paladin:'Protect your carriers. Keep the light alive.',hunter:'Long-range pressure and relentless pursuit.',rogue:'Slip through the fight. Bring the flag home.',priest:'Keep your party standing against the odds.',shaman:'Mend your allies. Unleash the storm.',mage:'Shape the battlefield with fire and frost.',warlock:'Wear them down with shadows and summons.',druid:'Restore, entangle, and move with the wild.',deathknight:'Pull enemies close and hold the frontline.'};
  let selection = ['a0'];
  let enemyTarget = null;
  let renderer;
  let lastSelected = '';
  let lastBattleground = '';
  let microphone=null;
  let micRecording=false;
  let lastMode = '';
  let toastTimer;
  let soundEnabled = false;
  let audioContext;
  let lastSoundTime=0;
  let logItems=[];
  let lastLogMarkup='';
  let uiElapsed=0;
  let bookClass=0;
  let lastFrame=performance.now();
  const game = window.game = new WG.Game({onEvent: onEvent, seed:42, battleground:document.body.dataset.initialBattleground==='arathi'?'arathi':'warsong'});
  const allies=()=>game.units.filter(u=>u.team===0);
  const selectedUnit=()=>game.units.find(u=>u.id===selection[0]) || allies()[0];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const timeLabel=t=>`${Math.floor(Math.max(0,t)/60)}:${String(Math.floor(Math.max(0,t)%60)).padStart(2,'0')}`;
  const feedback=(message,ok=true)=>{
    clearTimeout(toastTimer);
    $('toast').textContent=message;
    $('toast').classList.toggle('error',!ok);
    $('toast').classList.add('visible');
    toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),ok?3100:4500);
  };
  function sound(kind,team) {
    if(!soundEnabled || !audioContext || audioContext.state!=='running')return;
    const now=audioContext.currentTime;
    const important=['capture','win','start'].includes(kind);
    if(!important && now-lastSoundTime<.12)return;
    lastSoundTime=now;
    const notes=kind==='capture'?[392,523,659]:kind==='win'?[392,493,587,784]:kind==='start'?[262,392,523]:[kind==='heal'?660:kind==='cast'?420:kind==='death'?110:180];
    notes.forEach((f,i)=>{const osc=audioContext.createOscillator(), gain=audioContext.createGain();osc.type=kind==='hit'?'triangle':'sine';osc.frequency.setValueAtTime(f*(team===1?.85:1),now+i*.12);gain.gain.setValueAtTime(0,now+i*.12);gain.gain.linearRampToValueAtTime(important?.06:.016,now+i*.12+.01);gain.gain.exponentialRampToValueAtTime(.001,now+i*.12+(important?.3:.13));osc.connect(gain);gain.connect(audioContext.destination);osc.start(now+i*.12);osc.stop(now+i*.12+.4);});
  }
  function unlockAudio(){try{if(!audioContext)audioContext=new(window.AudioContext||window.webkitAudioContext)();if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});}catch(_) {soundEnabled=false;}}
  function onEvent(e) {
    if(renderer)renderer.event(e);
    sound(e.kind,e.team);
    if(['capture','flag','death','win','respawn','base-assault','base-capture','base-defense'].includes(e.kind) && e.message){
      logItems.push({message:e.message,team:e.team,time:game?game.time:0,created:performance.now()});
      logItems=logItems.slice(-4);
      renderLog();
    }
    if(['capture','win','base-capture'].includes(e.kind) && e.message)feedback(e.message);
  }
  function renderLog(){
    const now=performance.now();logItems=logItems.filter(e=>now-e.created<14000);
    const markup=logItems.slice(-3).map(e=>`<div class="log-entry${e.team===1?' red-event':''}"><time>${timeLabel(e.time)}</time>${esc(e.message)}</div>`).join('');
    if(markup!==lastLogMarkup){$('battle-log').innerHTML=markup;lastLogMarkup=markup;}
  }
  function setSelection(ids){
    const valid=[...new Set(ids)].filter(id=>game.units.some(u=>u.id===id&&u.team===0));
    if(!valid.length)return;
    selection=valid;enemyTarget=null;lastSelected='';updateUI(true);
  }
  function selectOne(id,shift){if(shift){const next=selection.includes(id)?selection.filter(x=>x!==id):[...selection,id];if(next.length)setSelection(next);}else setSelection([id]);}
  const rendererOptions={getSelection:()=>selection,onSelect:selectOne,onMove:point=>{
    enemyTarget=null;
    const result=game.setOrder(selection,'move',point);feedback(result?.message || `${selection.length===1?selectedUnit().name:'Selected party'} moving to your marker.`,result?.ok!==false);
  },onEnemy:id=>{enemyTarget=id;const unit=game.units.find(u=>u.id===id);const result=game.setOrder(selection,'attack',{targetId:id});feedback(result?.message || `Focus ${unit?WG.CLASSES[unit.classIndex].name:'enemy'}.`,result?.ok!==false);},onBase:orderBase,onRenderError:message=>{setTimeout(()=>{if(renderer instanceof WG.Renderer3D){fallbackRenderer();feedback('3D graphics stopped. The tactical view is still playable.',false);}},0);}};
  function orderBase(id){enemyTarget=null;const base=game.getBase?.(id);const result=game.setOrder(selection,base?.owner===0?'defend':'capture',{baseId:id});feedback(result?.message||'Base order given.',result?.ok!==false);updateUI(true);}
  function fallbackRenderer(){
    renderer?.dispose?.();const old=$('world'),fresh=old.cloneNode();old.replaceWith(fresh);renderer=window.renderer=new WG.Renderer(fresh,game,rendererOptions);$('render-mode').textContent='TACTICAL VIEW · 3D unavailable';
  }
  try {if(!WG.Renderer3D||!window.THREE)throw new Error('3D library unavailable');renderer=window.renderer=new WG.Renderer3D($('world'),game,rendererOptions);$('render-mode').textContent='3D · Right-drag to orbit';}
  catch(error){console.warn('3D renderer unavailable; using tactical view.',error.message);fallbackRenderer();}
  const voice=window.voice=new WG.VoiceController({game,getSelection:()=>selection,onSelect:setSelection,onFeedback:feedback,onState:state=>{
    $('mic-button').classList.toggle('listening',state.listening);
    $('mic-button').setAttribute('aria-pressed',String(state.listening));
    $('mic-button').setAttribute('aria-label',state.listening?'Stop listening':state.state==='starting'?'Starting voice recognition':state.supported?'Enable voice commands':'Voice recognition unavailable');
    $('mic-button').querySelector('span').textContent=state.listening?'Listening…':state.state==='starting'?'Starting…':state.supported?'Enable voice':'Voice unavailable';
    $('voice-status').textContent=state.message || (state.listening?'Listening · Speak a class and an order':'Voice off · Type a command or use the controls');
    $('voice-wave').hidden=!state.listening;
    if(state.state==='error'){ $('mic-diagnostics').textContent=state.message+' Open the game directly, check this site’s microphone permission and your system permission, then test again.';$('mic-help-button').classList.add('attention');}
  },onTranscript:text=>{$('command-input').value=text;}});
  function buildRoster(){
    $('party-list').innerHTML=allies().map(u=>{
      const c=WG.CLASSES[u.classIndex];
      return `<button class="party-member" data-unit="${u.id}" style="--class-color:${c.color}" aria-label="Select ${esc(c.hero)}, ${esc(c.name)}"><span class="class-icon">${c.glyph}</span><span class="member-content"><span class="member-title">${esc(c.hero)}<small>${esc(c.name)}</small></span><span class="member-bars"><span class="bar"><i data-hp="${u.id}"></i></span><span class="bar mana"><i data-mana="${u.id}"></i></span></span></span><span class="member-order" data-order-icon="${u.id}">⚑</span></button>`;
    }).join('');
    $('party-list').querySelectorAll('[data-unit]').forEach(b=>b.addEventListener('click',e=>selectOne(b.dataset.unit,e.shiftKey)));
  }
  function spellIcon(spell,index,cls){
    const paths={damage:'M7 21 21 7M16 4l4 4-2 5-4-4ZM5 17l5 5M4 24l4-4',heal:'M12 4h6v8h8v6h-8v8h-6v-8H4v-6h8Z',shield:'m15 3 10 4v9c0 5-10 12-10 12S5 21 5 16V7ZM10 15l4 4 7-9',dot:'M15 3c1 8 10 9 10 17a10 10 0 0 1-20 0c0-5 6-8 6-13 4 3 2 6 4 7 3-4 2-7 0-11Z',hot:'M15 5v20M5 15h20M8 8l14 14M22 8 8 22',stun:'m17 2-9 14h7l-2 12 10-17h-8Z',root:'M15 26V11M15 16 7 9M15 20l9-8M15 23 6 20M11 12 8 4M20 16l6-10',slow:'M15 3v24M5 9l20 12M5 21 25 9M11 6l4 4 4-4M11 24l4-4 4 4M5 14l5 1-1-5M25 16l-5-1 1 5',speed:'m6 5 11 10L6 25M16 5l11 10-11 10',charge:'m4 21 19-16-7 10 10-4-13 15 3-10Z',teleport:'m15 3 11 12-11 12L4 15ZM2 8h5M23 22h5',cleanse:'m15 3 3 9 9 3-9 3-3 9-3-9-9-3 9-3Z',revive:'M15 4v23M6 11h18M9 26h12',summon:'M5 25V10l5 4 5-10 5 10 5-4v15ZM10 21v-3h10v3',stealth:'M3 16c6-9 18-9 24 0-6 9-18 9-24 0ZM15 12a4 4 0 1 0 .1 0M5 26 25 5',drain:'M7 7c-7 13 7 20 15 10M5 5l7 1-4 6M23 23c7-13-7-20-15-10M25 25l-7-1 4-6',aoe:'M15 3v5M15 22v5M3 15h5M22 15h5M6 6l4 4M20 20l4 4M6 24l4-4M20 10l4-4M15 10a5 5 0 1 0 .1 0',taunt:'M7 27V4c6-5 11 5 18 0v13c-7 5-12-5-18 0'};
    return `<svg viewBox="0 0 30 30" aria-hidden="true" style="color:${spell.color||cls.color}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[spell.kind]||paths.damage}"/></svg>`;
  }
  function renderHotbar(){
    const u=selectedUnit(), c=WG.CLASSES[u.classIndex];
    $('selected-glyph').textContent=c.glyph;$('selected-glyph').style.color=c.color;
    $('selected-name').innerHTML=`${esc(c.hero)} <span>${esc(c.name)}</span>${selection.length>1?` <span>+${selection.length-1} selected</span>`:''}`;
    $('spell-bar').innerHTML=c.spells.map((s,i)=>`<button class="spell-button" data-spell="${i}" style="--spell-color:${s.color||c.color}" aria-label="${esc(s.name)}. ${esc(s.description)} Cooldown ${s.cooldown} seconds, cost ${s.cost}."><span class="spell-key">${(i+1)%10}</span><span class="spell-symbol">${spellIcon(s,i,c)}</span><span class="spell-name">${esc(s.name)}</span><span class="spell-cd"></span><span class="spell-cd-number"></span></button>`).join('');
    $('spell-bar').querySelectorAll('[data-spell]').forEach(b=>{b.addEventListener('click',()=>castSelected(Number(b.dataset.spell)));b.addEventListener('mouseenter',()=>showTooltip(b,c.spells[+b.dataset.spell],c));b.addEventListener('mouseleave',hideTooltip);b.addEventListener('focus',()=>showTooltip(b,c.spells[+b.dataset.spell],c));b.addEventListener('blur',hideTooltip);});
  }
  let tooltip;
  function hideTooltip(){if(tooltip)tooltip.remove();tooltip=null;}
  function showTooltip(button,s,c){
    hideTooltip();tooltip=document.createElement('div');tooltip.className='spell-tooltip';tooltip.innerHTML=`<h3>${esc(s.name)}</h3><p>${esc(s.description)}</p><footer>${s.cost} resource · ${s.cooldown}s cooldown${s.range?` · ${s.range}m range`:''}</footer><small>Say “${esc(c.name)} cast ${esc(s.name)}”</small>`;document.body.append(tooltip);
    const rect=button.getBoundingClientRect(),h=tooltip.offsetHeight;tooltip.style.left=`${Math.max(10,Math.min(innerWidth-260,rect.left+rect.width/2-125))}px`;tooltip.style.top=`${Math.max(10,rect.top-h-12)}px`;
  }
  function castSelected(i){
    const u=selectedUnit();if(!u)return;
    const s=WG.CLASSES[u.classIndex].spells[i];if(!s)return;
    let target;
    if(enemyTarget && ['enemy','point'].includes(s.target)){
      const enemy=game.units.find(t=>t.id===enemyTarget&&t.alive);
      if(enemy)target=s.target==='point'?{x:enemy.x,z:enemy.z}:enemy.id;else enemyTarget=null;
    }
    const result=game.cast(u.id,i,target);feedback(result?.message||`${s.name} cast.`,result?.ok!==false);updateUI(true);
  }
  const baseGlyphs={stables:'♞',farm:'♧',blacksmith:'⚒','lumber-mill':'♜','gold-mine':'◆'};
  function updateMode(){
    const arathi=game.battleground==='arathi';
    if(lastBattleground===game.battleground)return;
    lastBattleground=game.battleground;
    $('game-title').innerHTML=arathi?'ARATHI <span>BASIN</span>':'WARSONG <span>GULCH</span>';
    document.title=(arathi?'Arathi Basin':'Warsong Gulch')+' · Battleground Commander';
    $('team-blue').textContent=arathi?'ALLIANCE':'SILVERWING';$('team-red').textContent=arathi?'HORDE':'WARSONG';
    document.querySelector('.scoreboard').classList.toggle('resource-score',arathi);$('score-limit').textContent=arathi?'FIRST TO 1,500':'FIRST TO 3';
    $('map-title').textContent=arathi?'THE ARATHI HIGHLANDS':'THE ASHENVALE FRONT';$('map-objective').textContent=arathi?'Five bases. Hold three. Win the basin.':'Capture their flag. Protect your own.';
    $('world').setAttribute('aria-label', arathi ? 'Interactive Arathi Basin battlefield. Select a hero, then click terrain to move or a base to capture it.' : 'Interactive Warsong Gulch capture-the-flag battlefield. Select a hero, then click terrain to move.');
    $('flag-status').hidden=arathi;$('base-strip').hidden=!arathi;$('resource-status').hidden=!arathi;
    $('intro-title').innerHTML=arathi?'Five bases.<br><em>Your battlefield.</em>':'Ten heroes.<br><em>One voice.</em>';
    $('intro-description').innerHTML=arathi?'Capture the Stables, Farm, Blacksmith,<br>Lumber Mill and Gold Mine. Hold for resources.':'Lead your party through the gulch.<br>Steal the enemy flag and bring it home.';
    $('intro-goal').textContent=arathi?'1,500 resources to win':'3 captures to win';$('minimap-title').textContent=arathi?'ARATHI BASIN':'WARSONG GULCH';
    $('open-direct').href='/visualizations/'+(arathi?'voice-arathi-basin.html':'voice-warsong-gulch.html');
    document.querySelectorAll('[data-battleground]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.battleground===game.battleground)));
    $('command-input').placeholder=arathi?'Try “Everyone attack Blacksmith” or “Rogue capture Gold Mine”':'Try “Mage cast Blizzard” or “Everyone capture the flag”';
    $('base-strip').innerHTML=arathi?game.bases.map(b=>`<button class="base-card" data-base="${b.id}" title="Send selected heroes to ${esc(b.name)}"><span>${baseGlyphs[b.id]||'⚑'}</span><b>${esc(b.name)}</b><small>Neutral</small><i class="base-progress"></i></button>`).join(''):'';
    $('base-strip').querySelectorAll('[data-base]').forEach(b=>b.addEventListener('click',()=>orderBase(b.dataset.base)));
  }
  function updateObjectives(){
    const arathi=game.battleground==='arathi';
    if(arathi){
      for(const b of game.bases){const card=document.querySelector(`[data-base="${b.id}"]`);if(!card)continue;card.classList.toggle('blue-owned',b.owner===0);card.classList.toggle('red-owned',b.owner===1);card.classList.toggle('contested',b.contested||b.capturingTeam!==null);card.querySelector('small').textContent=b.contested?'Contested':b.capturingTeam!==null?'Capturing '+Math.round(b.progress*100)+'%':b.owner===0?'Alliance':b.owner===1?'Horde':'Neutral';card.querySelector('.base-progress').style.width=`${b.capturingTeam!==null?b.progress*100:0}%`;}
      const counts=game.getBaseCounts?game.getBaseCounts():[0,1].map(team=>game.bases.filter(b=>b.owner===team&&!b.contested).length);
      $('resource-status').innerHTML=`BASES GENERATING RESOURCES<br><b>Alliance ${counts[0]}</b> &nbsp;·&nbsp; <b>Horde ${counts[1]}</b>`;
    }
    const px=x=>(x+56)/112*172+4,pz=z=>(z+32)/64*94+5;
    const field=`<rect x="3" y="3" width="174" height="98" rx="18" fill="${arathi?'#405d36':'#314b35'}"/><path d="M12 52H168M15 52 65 20h60l40 32M15 52l50 30h60l40-30" stroke="#a5a27566" stroke-width="5" fill="none"/><path d="m85 0-6 25 15 25-5 25 10 29" stroke="#73aab250" stroke-width="5" fill="none"/>`;
    const bases=arathi?game.bases.map(b=>`<g data-map-base="${b.id}" role="button" aria-label="Order party to ${esc(b.name)}"><circle cx="${px(b.x)}" cy="${pz(b.z)}" r="7" fill="#111c29" stroke="${b.owner===0?'#72c4ff':b.owner===1?'#fa8472':'#dcc489'}" stroke-width="2"/><text x="${px(b.x)}" y="${pz(b.z)+2.7}" text-anchor="middle" fill="#fff0bf" font-size="7" stroke="none">${b.id==='blacksmith'?'B':b.id==='stables'?'S':b.id==='farm'?'F':b.id==='lumber-mill'?'L':'G'}</text></g>`).join(''):game.flags.map(f=>`<rect x="${px(f.x)-3}" y="${pz(f.z)-4}" width="6" height="8" fill="${f.team===0?'#72c4ff':'#fa8472'}"/>`).join('');
    const units=game.units.filter(u=>u.alive).map(u=>`<circle cx="${px(u.x).toFixed(1)}" cy="${pz(u.z).toFixed(1)}" r="${selection.includes(u.id)?2.4:1.7}" fill="${u.team===0?'#b6e5ff':'#ff8571'}" ${selection.includes(u.id)?'stroke="#fff0ac" stroke-width="1"':''}/>`).join('');
    $('minimap').innerHTML=field+bases+units;
  }
  function updateUI(force=false){
    updateMode();updateObjectives();
    const u=selectedUnit();if(!u)return;const c=WG.CLASSES[u.classIndex];
    const selectedKey=selection.join(',');if(lastSelected!==selectedKey){lastSelected=selectedKey;renderHotbar();}
    allies().forEach(unit=>{
      const b=document.querySelector(`[data-unit="${unit.id}"]`);if(!b)return;
      b.classList.toggle('selected',selection.includes(unit.id));b.classList.toggle('dead',!unit.alive);b.setAttribute('aria-pressed',String(selection.includes(unit.id)));
      b.querySelector('[data-hp]').style.width=`${Math.max(0,Math.min(100,unit.hp/unit.maxHp*100))}%`;
      b.querySelector('[data-hp]').style.background=unit.hp/unit.maxHp<.3?'#ed9775':'#77c7a9';
      b.querySelector('[data-mana]').style.width=`${Math.max(0,Math.min(100,unit.mana/unit.maxMana*100))}%`;
      const icon=b.querySelector('[data-order-icon]');icon.textContent=unit.alive?(orderSymbols[unit.order]||'·'):Math.ceil(unit.respawn||0);icon.title=unit.alive?unit.order:`Respawn in ${Math.ceil(unit.respawn||0)}s`;
    });
    $('alive-count').textContent=`${allies().filter(t=>t.alive).length} / 10`;
    $('selected-info').textContent=u.alive?`${roleNames[c.role]||c.role} · ${u.order==='move'?'Moving':(u.order||'Ready').replace(/^./,x=>x.toUpperCase())}${enemyTarget?' · Focus target locked':''}`:`Respawning in ${Math.ceil(u.respawn||0)} seconds`;
    $('selected-stats').innerHTML=`<span><b>${Math.ceil(u.hp)}<small> / ${u.maxHp}</small></b> HP</span><span><b>${Math.floor(u.mana)}</b> RESOURCE</span>`;
    $('order-recipient').textContent=selection.length===10?'to everyone':selection.length>1?`to ${selection.length} heroes`:`to ${c.hero}`;
    document.querySelectorAll('#spell-bar [data-spell]').forEach(b=>{
      const i=+b.dataset.spell,s=c.spells[i],cd=u.cooldowns[i]||0;
      b.querySelector('.spell-cd').style.height=`${Math.min(100,cd/s.cooldown*100)}%`;
      b.querySelector('.spell-cd-number').textContent=cd>.05?Math.ceil(cd):'';
      b.classList.toggle('unavailable',cd>.05||!u.alive);b.classList.toggle('low-mana',u.mana<s.cost);
      b.setAttribute('aria-disabled',String(cd>.05||!u.alive||u.mana<s.cost));
    });
    $('score-blue').textContent=game.scores[0];$('score-red').textContent=game.scores[1];$('match-clock').textContent=timeLabel(game.remaining);
    game.flags.forEach(f=>{const el=f.team===0?$('our-flag'):$('enemy-flag');el.textContent=f.state==='home'?'At base':f.state==='dropped'?`Dropped · ${Math.ceil(f.returnTimer||0)}s`:f.carrier?(()=>{const carrier=game.units.find(x=>x.id===f.carrier);return carrier?WG.CLASSES[carrier.classIndex].name:'Carried';})():'Away';});
    $('autocast-button').classList.toggle('active',game.autoSpells);$('autocast-button').setAttribute('aria-pressed',String(game.autoSpells));$('autocast-button').querySelector('span').textContent=game.autoSpells?'ON':'OFF';
    if(lastMode!==game.mode||force){
      lastMode=game.mode;
      $('intro-panel').hidden=game.mode!=='ready';$('paused-banner').hidden=game.mode!=='paused';$('end-panel').hidden=game.mode!=='finished';
      $('match-status').textContent={ready:'PREPARATION',running:'BATTLE IN PROGRESS',paused:'TACTICAL PAUSE',finished:'MATCH COMPLETE'}[game.mode]||game.mode.toUpperCase();$('match-status').classList.toggle('running',game.mode==='running');
      $('pause-button').querySelector('span').textContent=game.mode==='running'?'Pause':game.mode==='ready'?'Start':game.mode==='finished'?'Rematch':'Resume';
      $('pause-button').setAttribute('aria-label',game.mode==='running'?'Pause match':game.mode==='ready'?'Start match':game.mode==='finished'?'Start a new match':'Resume match');
      $('pause-button').querySelector('use').setAttribute('href',game.mode==='running'?'#i-pause':'#i-play');
      if(game.mode==='finished'){
        $('result-title').textContent=game.winner===0?'Victory':game.winner===1?'Defeat':'Draw';
        $('result-detail').textContent=`${game.battleground==='arathi'?'Alliance':'Silverwing'} ${game.scores[0]} — ${game.scores[1]} ${game.battleground==='arathi'?'Horde':'Warsong'} · ${timeLabel(game.time)}`;
        const sum=key=>allies().reduce((total,t)=>total+(Number(t[key])||0),0);
        $('match-summary').innerHTML=`<div><b>${sum('kills')}</b><span>ELIMINATIONS</span></div><div><b>${Math.round(sum('healing')).toLocaleString()}</b><span>HEALING</span></div><div><b>${game.scores[0]}</b><span>${game.battleground==='arathi'?'RESOURCES':'CAPTURES'}</span></div>`;
      }
    }
  }
  function startMatch(){unlockAudio();game.start();sound('start',0);feedback(game.battleground==='arathi'?'Battle begins. Capture and hold the five bases.':'Battle begins. Your heroes are moving. Give them an order.');updateUI(true);}
  function togglePause(){if(game.mode==='ready')startMatch();else if(game.mode==='finished')rematch();else{game.togglePause();updateUI(true);}}
  function rematch(){game.reset();feedback('A fresh party is ready. Enter the battleground.');}
  $('start-button').addEventListener('click',startMatch);$('pause-button').addEventListener('click',togglePause);$('rematch-button').addEventListener('click',rematch);
  $('select-all').addEventListener('click',()=>{setSelection(allies().map(u=>u.id));feedback('All ten heroes selected.');});
  $('autocast-button').addEventListener('click',()=>{game.autoSpells=!game.autoSpells;feedback(game.autoSpells?'Automatic spells enabled. Manual commands always work.':'Automatic spells off. Basic attacks stay automatic.');updateUI(true);});
  document.querySelectorAll('[data-order]').forEach(b=>b.addEventListener('click',()=>{const r=game.setOrder(selection,b.dataset.order);feedback(r?.message||`${b.textContent.trim()} order given.`,r?.ok!==false);updateUI(true);}));
  $('mic-button').addEventListener('click',()=>microphone?microphone.toggleBrowserVoice():voice.toggle());
  $('command-form').addEventListener('submit',e=>{e.preventDefault();const text=$('command-input').value.trim();if(text){voice.execute(text);$('command-input').value='';updateUI(true);}});
  $('zoom-in').addEventListener('click',()=>renderer.zoomBy(1.2));$('zoom-out').addEventListener('click',()=>renderer.zoomBy(1/1.2));$('camera-reset').addEventListener('click',()=>renderer.resetCamera());
  $('sound-button').addEventListener('click',()=>{soundEnabled=!soundEnabled;if(soundEnabled)unlockAudio();$('sound-button').setAttribute('aria-pressed',String(soundEnabled));$('sound-button').setAttribute('aria-label',soundEnabled?'Mute sound':'Enable sound');$('sound-button').title=soundEnabled?'Mute sound':'Enable sound';if(soundEnabled)sound('start',0);feedback(soundEnabled?'Battle sound enabled.':'Battle sound muted.');});
  function showGuide(){$('guide-dialog').showModal();}
  $('help-button').addEventListener('click',showGuide);$('mobile-help').addEventListener('click',showGuide);
  $('mobile-sound').addEventListener('click',()=>{$('sound-button').click();$('mobile-sound').textContent=soundEnabled?'Sound on':'Sound off';$('mobile-sound').setAttribute('aria-pressed',String(soundEnabled));});$('intro-guide').addEventListener('click',showGuide);
  document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>$(b.dataset.close).close()));
  document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}}));
  document.querySelectorAll('.example').forEach(b=>b.addEventListener('click',()=>{$('command-input').value=b.textContent;$('guide-dialog').close();$('command-input').focus();}));
  function renderBook(){
    $('class-tabs').innerHTML=WG.CLASSES.map((c,i)=>`<button class="class-tab${i===bookClass?' active':''}" data-class="${i}">${c.glyph} ${esc(c.name)}</button>`).join('');
    $('class-tabs').querySelectorAll('[data-class]').forEach(b=>b.addEventListener('click',()=>{bookClass=+b.dataset.class;renderBook();}));
    const c=WG.CLASSES[bookClass];
    $('spellbook-content').innerHTML=`<p style="font-size:13px;color:var(--muted);margin-bottom:17px">${esc(c.hero)} · ${esc(classDescriptions[c.id])}</p><div class="spellbook-grid">${c.spells.map((s,i)=>`<article class="spellbook-entry" style="--spell-color:${s.color||c.color}"><h3><span>${icons[s.kind]||c.glyph}</span>${esc(s.name)}</h3><p>${esc(s.description)}</p><footer><span>${s.cost} resource</span><span>${s.cooldown}s cooldown</span><button data-bookcast="${i}" aria-label="Cast ${esc(s.name)}">Cast</button></footer></article>`).join('')}</div>`;
    $('spellbook-content').querySelectorAll('[data-bookcast]').forEach(b=>b.addEventListener('click',()=>{const unit=allies().find(u=>u.classIndex===bookClass);setSelection([unit.id]);$('spellbook-dialog').close();castSelected(+b.dataset.bookcast);}));
  }
  $('spellbook-button').addEventListener('click',()=>{bookClass=selectedUnit().classIndex;renderBook();$('spellbook-dialog').showModal();});
  document.addEventListener('keydown',e=>{
    if(e.target.closest('input,textarea,[contenteditable]') || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey)return;
    if((e.code==='Space'||e.key==='Enter')&&e.target.closest('button,a,select'))return;
    if(e.code==='Space'){e.preventDefault();if(!e.repeat)togglePause();}
    else if(e.key.toLowerCase()==='v'&&!e.repeat){e.preventDefault();if(microphone)microphone.toggleBrowserVoice();else voice.toggle();}
    else if(e.key.toLowerCase()==='a'&&!e.repeat){e.preventDefault();setSelection(allies().map(u=>u.id));feedback('All ten heroes selected.');}
    else if(/^[0-9]$/.test(e.key)&&!e.repeat){e.preventDefault();castSelected(e.key==='0'?9:Number(e.key)-1);}
    else if(e.key==='Escape'){enemyTarget=null;feedback('Focus target cleared.');}
    else if(e.key==='Enter'){e.preventDefault();$('command-input').focus();}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&game.mode==='running'){game.togglePause();voice.stop();microphone?.stopRecording({cancel:true});updateUI(true);}lastFrame=performance.now();});
  window.addEventListener('pagehide',()=>{voice.dispose();microphone?.dispose();});
  window.addEventListener('resize',()=>{hideTooltip();renderer.resize();});
  const baseReset=game.reset.bind(game);
  game.reset=(mode)=>{voice.stop();microphone?.stopRecording({cancel:true});baseReset(mode);lastBattleground='';selection=['a0'];enemyTarget=null;logItems=[];lastSelected='';renderLog();buildRoster();renderer.resetCamera();if(renderer.particles)renderer.particles.length=0;if(renderer.floaters)renderer.floaters.length=0;if(renderer.pulses)renderer.pulses.length=0;hideTooltip();updateUI(true);return game;};
  $('rematch-top').addEventListener('click',rematch);
  document.querySelectorAll('[data-battleground]').forEach(b=>b.addEventListener('click',()=>{game.reset(b.dataset.battleground);feedback((game.battleground==='arathi'?'Arathi Basin':'Warsong Gulch')+' is ready. Enter the battleground.');}));
  $('minimap').addEventListener('click',event=>{const marker=event.target.closest('[data-map-base]');if(marker)orderBase(marker.dataset.mapBase);});
  const showMicHelp=()=>{$('microphone-dialog').showModal();};
  $('mic-help-button').addEventListener('click',showMicHelp);
  if(WG.MicrophoneTools){
    microphone=window.microphone=new WG.MicrophoneTools({voice,getAccessCode:()=>$('backend-access-code').value,onStatus:state=>{
      micRecording=!!state.recording;
      $('record-button').setAttribute('aria-pressed',String(micRecording));$('record-button').textContent=micRecording?'Stop & send':state.state==='transcribing'?'Transcribing…':'Record command';
      $('record-button').disabled=state.state==='transcribing'||(!micRecording&&!state.backendConfigured);
      if(state.message){$('mic-diagnostics').textContent=state.message;$('speech-mode-status').textContent=state.code==='backend_not_configured'?'Browser voice ready · recorded fallback not configured':state.code==='backend_ready'?'Browser + recorded voice available':state.message.length>88?state.message.slice(0,85)+'…':state.message;$('speech-mode-status').title=state.message;}
      $('mic-help-button').classList.toggle('attention',state.ok===false&&state.state==='error');
    },onTranscript:text=>{$('command-input').value=text;},onCommand:text=>{const result=voice.execute(text);updateUI(true);return result;}});
    microphone.checkBackend().then(health=>{if(!health)return;$('backend-code-wrap').hidden=!health.accessCodeRequired;$('mic-backend-status').textContent=health.configured?'Recorded voice is available. It sends a clip of at most 12 seconds to the museum for transcription.':'Recorded voice is not configured on this server. Browser voice, typing and buttons work without it.';}).catch(()=>{});
  }
  async function testMic(){if(!microphone){$('mic-diagnostics').textContent='Microphone diagnostics did not load. Reload this page.';showMicHelp();return;}await microphone.test();if(!$('microphone-dialog').open)showMicHelp();}
  $('mic-test').addEventListener('click',testMic);$('mic-test-dialog').addEventListener('click',testMic);
  $('mic-enable-dialog').addEventListener('click',()=>{$('microphone-dialog').close();if(microphone)microphone.toggleBrowserVoice();else voice.toggle();});
  $('record-button').addEventListener('click',()=>microphone?.toggleRecording());
  buildRoster();updateUI(true);
  function frame(now){const dt=Math.min(.05,Math.max(0,(now-lastFrame)/1000));lastFrame=now;game.update(dt);renderer.draw(now/1000);uiElapsed+=dt;if(uiElapsed>.11){uiElapsed=0;updateUI();renderLog();}requestAnimationFrame(frame);}
  requestAnimationFrame(frame);
  window.WG_APP={game,voice,renderer,getSelection:()=>selection.slice(),setSelection,castSelected,updateUI,rematch};
})();
