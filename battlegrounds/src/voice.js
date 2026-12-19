/* Voice and typed command routing. Recognition is optional; all parsing runs locally. */
(function (root) {
  'use strict';
  const WG = root.WG = root.WG || {};
  const numberWords = {one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
  const clean = value => String(value || '').toLowerCase().replace(/[’']/g, '').replace(/[_-]/g, ' ').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const matchesPrefix = (text, prefix) => text === prefix || text.startsWith(prefix + ' ');
  const CLASS_ALIASES = {
    warrior:['warrior','brann','bran'], paladin:['paladin','sol'], hunter:['hunter','rowan'],
    rogue:['rogue','shade'], priest:['priest','lyra','lira'], shaman:['shaman','storm'],
    mage:['mage','ember'], warlock:['warlock','vex'], druid:['druid','moss'],
    deathknight:['death knight','death night','deathknight','dk','frost']
  };
  const GROUPS = {
    everyone:null, everybody:null, all:null, 'all units':null, 'all members':null, 'all party members':null, 'all ten':null, 'all 10':null, 'whole team':null,
    'the whole team':null, team:null, squad:null, party:null,
    tanks:['warrior','paladin','deathknight'], healers:['priest','shaman','druid','paladin'],
    ranged:['hunter','priest','shaman','mage','warlock'], melee:['warrior','paladin','rogue','druid','deathknight']
  };
  WG.COMMAND_EXAMPLES = [
    'Everyone capture the flag', 'Tanks defend', 'Rogue go north', 'Everyone attack Blacksmith', 'Tanks defend Stables', 'Rogue capture Gold Mine', 'Mage cast Blizzard',
    'Priest heal Warrior', 'Everyone attack enemy flag carrier', 'Druid escort', 'Select Warlock',
    'Warrior Charge', 'Pause', 'Resume'
  ];
  class VoiceController {
    constructor(options) {
      const o = options || {};
      this.game = o.game;
      this.getSelection = o.getSelection || (() => []);
      this.onSelect = o.onSelect || (() => {});
      this.onFeedback = o.onFeedback || (() => {});
      this.onState = o.onState || (() => {});
      this.onTranscript = o.onTranscript || (() => {});
      this.Recognition = root.SpeechRecognition || root.webkitSpeechRecognition;
      this.supported = typeof this.Recognition === 'function';
      this.listening = false;
      this.starting = false;
      this.state = this.supported ? 'idle' : 'unsupported';
      this.recognition = null;
      this.disposed = false;
      this._session = 0;
      this._wanted = false;
      this._failed = false;
      this._state(this.state, this.supported ? 'Microphone is off.' : 'Voice recognition is unavailable here. Type any command below.');
    }
    _state(state, message) {
      this.state = state;
      this.onState({state, supported:this.supported, listening:this.listening, message:message || ''});
    }
    _result(ok, message, detail) {
      const result = Object.assign({ok, message}, detail || {});
      this.onFeedback(message, ok);
      return result;
    }
    _allies() { return (this.game.units || []).filter(u => u.team === 0); }
    _class(unit) { return WG.CLASSES[unit.classIndex] || WG.CLASSES.find(c => c.id === unit.classId); }
    _unitName(unit) { const cls = this._class(unit); return cls ? cls.name : unit.name; }
    _selection() {
      const selected = this.getSelection() || [];
      return this._allies().filter(u => selected.includes(u.id));
    }
    _actor(text) {
      const choices = Object.keys(GROUPS).map(alias => ({alias,group:GROUPS[alias]}));
      choices.push({alias:'selected',selected:true}, {alias:'selection',selected:true});
      for (const unit of this._allies()) {
        const cls = this._class(unit);
        const aliases = new Set([...(CLASS_ALIASES[unit.classId] || []), clean(unit.name), clean(cls && cls.hero), clean(cls && cls.name)]);
        for (const alias of aliases) if(alias) choices.push({alias, unit});
        const n = unit.classIndex + 1;
        const word = Object.keys(numberWords).find(k => numberWords[k] === n);
        ['member ' + n, 'member ' + word, 'unit ' + n, 'unit ' + word].forEach(alias => choices.push({alias,unit}));
      }
      choices.sort((a,b) => b.alias.length - a.alias.length);
      for (const candidate of choices) {
        if (!matchesPrefix(text,candidate.alias)) continue;
        const units = candidate.unit ? [candidate.unit] : candidate.selected ? this._selection() : this._allies().filter(u => !candidate.group || candidate.group.includes(u.classId));
        return {units, rest:text.slice(candidate.alias.length).trim(), explicit:true, alias:candidate.alias};
      }
      const numberMatch = text.match(/^(?:number )?(one|two|three|four|five|six|seven|eight|nine|ten|10|[1-9])(?:\s+|$)/);
      if(numberMatch) {
        const n = numberWords[numberMatch[1]] || Number(numberMatch[1]);
        const unit = this._allies().find(u => u.classIndex === n-1);
        if(unit) return {units:[unit],rest:text.slice(numberMatch[0].length).trim(),explicit:true,alias:numberMatch[1]};
      }
      return {units:this._selection(),rest:text,explicit:false};
    }
    _base(text) {
      const aliases={'stables':'stables','stable':'stables','st':'stables','farm':'farm','farms':'farm','blacksmith':'blacksmith','black smith':'blacksmith','smith':'blacksmith','bs':'blacksmith','lumber mill':'lumber-mill','lumbermill':'lumber-mill','lumber':'lumber-mill','mill':'lumber-mill','lm':'lumber-mill','gold mine':'gold-mine','goldmine':'gold-mine','mine':'gold-mine','mines':'gold-mine','gm':'gold-mine'};
      const id=aliases[clean(text).replace(/^the /,'')];
      return id ? (this.game.bases||[]).find(b=>b.id===id) || null : null;
    }
    _point(text, caster) {
      const base=this._base(text);if(base&&this.game.battleground==='arathi')return {x:base.x,z:base.z};
      const points = {'north':{x:0,z:-18},'north lane':{x:0,z:-18},'south':{x:0,z:18},'south lane':{x:0,z:18},'middle':{x:0,z:0},'mid':{x:0,z:0},'center':{x:0,z:0},'centre':{x:0,z:0},'midfield':{x:0,z:0},'enemy base':{x:46,z:0},'enemy flag':{x:46,z:0},'red base':{x:46,z:0},'crimson base':{x:46,z:0},'our base':{x:-46,z:0},'home':{x:-46,z:0},'base':{x:-46,z:0},'alliance base':{x:-46,z:0},'blue base':{x:-46,z:0}};
      return points[text] || null;
    }
    _target(text, caster, spell) {
      let q = clean(text).replace(/^(?:on|at|to|target)\s+/, '').replace(/^the\s+/, '');
      if(!q) return {ok:true,target:undefined};
      if(spell.target === 'self') {
        const cls=this._class(caster);
        const selfName=q.replace(/^(our|friendly|ally|allied|blue|alliance)\s+/,'');
        const aliases=['self','myself','me',clean(caster.name),clean(cls && cls.name),clean(cls && cls.hero),...(CLASS_ALIASES[caster.classId] || [])];
        return aliases.includes(selfName) ? {ok:true,target:caster.id} : {ok:false,message:'That ability is centered on its caster. Cast it without a target.'};
      }
      const desiredTeam = spell.target === 'ally' || spell.target === 'self' ? caster.team : 1-caster.team;
      const resolvedUnit = unit => ({ok:true,target:spell.target === 'point' && unit.team === caster.team ? {x:unit.x,z:unit.z} : unit.id});
      const point = this._point(q,caster);
      if(point && (spell.target === 'point' || ['teleport','aoe'].includes(spell.kind))) return {ok:true,target:point};
      if(/^(self|myself|me)$/.test(q)) return desiredTeam === caster.team || spell.target === 'self' ? {ok:true,target:caster.id} : {ok:false,message:'That spell needs an enemy target.'};
      let team = desiredTeam;
      if(q === 'enemy' || q === 'enemies') {team=1;q='nearest';}
      else if(q === 'ally' || q === 'allies' || q === 'friendly') {team=0;q='nearest';}
      if(/^(enemy|enemies|red|crimson)\s+/.test(q)) { team=1; q=q.replace(/^(enemy|enemies|red|crimson)\s+/, ''); }
      else if(/^(our|friendly|ally|allied|blue|alliance)\s+/.test(q)) {team=0;q=q.replace(/^(our|friendly|ally|allied|blue|alliance)\s+/,'');}
      if(spell.target !== 'point' && team !== desiredTeam) return {ok:false,message:spell.target === 'ally' || spell.target === 'self' ? 'Choose a friendly target for that spell.' : 'Choose an enemy target for that spell.'};
      let candidates = this.game.units.filter(u => u.team === team && (spell.kind === 'revive' ? !u.alive : u.alive));
      if(/^(flag carrier|carrier|flag runner|runner)$/.test(q)) {
        const flag = this.game.flags.find(f => f.team !== team && f.carrier);
        const carrier = flag && candidates.find(u => u.id === flag.carrier);
        return carrier ? resolvedUnit(carrier) : {ok:false,message:team === 0 ? 'No ally is carrying the enemy flag.' : 'No enemy is carrying your flag.'};
      }
      if(/^(lowest|weakest|lowest health|weakest ally|lowest ally|lowest health ally)$/.test(q)) {
        candidates.sort((a,b) => (a.hp/a.maxHp)-(b.hp/b.maxHp));
        return candidates[0] ? resolvedUnit(candidates[0]) : {ok:false,message:'There is no valid target.'};
      }
      if(/^(nearest|nearest enemy|nearest ally|enemy|ally)$/.test(q)) {
        candidates.sort((a,b) => Math.hypot(a.x-caster.x,a.z-caster.z)-Math.hypot(b.x-caster.x,b.z-caster.z));
        return candidates[0] ? resolvedUnit(candidates[0]) : {ok:false,message:'There is no valid target.'};
      }
      const numberMatch = q.match(/^(?:member |unit |number )?(one|two|three|four|five|six|seven|eight|nine|ten|10|[1-9])$/);
      const index = numberMatch ? (numberWords[numberMatch[1]] || Number(numberMatch[1]))-1 : -1;
      const target = candidates.find(u => {
        const cls=this._class(u);
        return index === u.classIndex || [clean(u.name),clean(cls && cls.name),clean(cls && cls.hero),...(CLASS_ALIASES[u.classId] || [])].includes(q);
      });
      return target ? resolvedUnit(target) : {ok:false,message:'Target not found. Try “on Warrior” or “on enemy Priest”.'};
    }
    _spellMatch(text, units) {
      const body = text.replace(/^(?:cast|use)\s+/, '');
      const choices=[];
      for(const u of units) {
        const cls=this._class(u);
        if(!cls) continue;
        cls.spells.forEach((spell,index) => {
          const aliases=new Set([clean(spell.name),clean(spell.id),...(spell.aliases || []).map(clean)]);
          for(const alias of aliases) if(alias && matchesPrefix(body,alias)) choices.push({unit:u,spell,index,alias,tail:body.slice(alias.length).trim()});
        });
      }
      choices.sort((a,b) => b.alias.length-a.alias.length);
      if(!choices.length) return null;
      const best=choices[0];
      return choices.filter(c=>c.alias === best.alias);
    }
    _castMatches(matches) {
      const prepared=[];
      for(const m of matches) {
        const resolved=this._target(m.tail,m.unit,m.spell);
        if(!resolved.ok) return this._result(false,resolved.message);
        prepared.push({match:m,target:resolved.target});
      }
      const outcomes=prepared.map(p=>({unit:p.match.unit,spell:p.match.spell,result:this.game.cast(p.match.unit.id,p.match.index,p.target)}));
      const successes=outcomes.filter(o=>o.result && o.result.ok);
      if(successes.length) {
        this.onSelect([...new Set(successes.map(o=>o.unit.id))]);
        const message=successes.length===1 ? (successes[0].result.message || this._unitName(successes[0].unit)+' cast '+successes[0].spell.name+'.') : successes.length+' party members cast '+successes[0].spell.name+'.';
        const suffix=outcomes.length>successes.length ? ' '+(outcomes.length-successes.length)+' could not cast yet.' : '';
        return this._result(true,message+suffix,{action:'cast',units:successes.map(o=>o.unit.id)});
      }
      return this._result(false,outcomes[0] && outcomes[0].result && outcomes[0].result.message || 'No selected party member can cast that now.');
    }
    execute(rawText) {
      if(this.disposed) return {ok:false,message:'Voice controls are closed.'};
      if(!this.game || !WG.CLASSES) return this._result(false,'The party is still loading.');
      let text=clean(rawText).replace(/^please\s+/, '').replace(/\s+please$/, '');
      if(!text) return this._result(false,'Try “Everyone capture the flag”.');
      const modeMatch=text.match(/^(?:(?:switch to|select battleground|play|choose) )?(arathi(?: basin)?|warsong(?: gulch)?)$/);
      if(modeMatch){
        if(!['ready','finished'].includes(this.game.mode))return this._result(false,'Finish this battle or say “restart match” before switching battlegrounds.');
        const mode=modeMatch[1].startsWith('arathi')?'arathi':'warsong';this.game.reset(mode);
        return this._result(true,mode==='arathi'?'Arathi Basin ready. Capture and hold bases to gather 1,500 resources.':'Warsong Gulch ready. Capture three enemy flags to win.',{action:'battleground',battleground:mode});
      }
      if(/^(help|commands|what can i say)$/.test(text)) return this._result(true,'Try “Everyone capture the flag”, “Tanks defend”, “Mage cast Blizzard”, “Priest heal Warrior”, or “Pause”.',{action:'help'});
      if(/^(?:pause|pause game|pause match|tactical pause)$/.test(text)) {
        if(this.game.mode === 'running') this.game.togglePause();
        return this._result(this.game.mode === 'paused',this.game.mode === 'paused' ? 'Tactical pause. Issue orders, then say “resume”.' : 'Start the match before pausing.',{action:'pause'});
      }
      if(/^(?:resume|resume game|resume match|continue|unpause)$/.test(text)) {
        if(this.game.mode === 'paused') this.game.togglePause();
        return this._result(this.game.mode === 'running',this.game.mode === 'running' ? 'Battle resumed.' : 'Say “start match” to begin.',{action:'resume'});
      }
      if(/^(?:start|start game|start match|begin|begin match)$/.test(text)) {
        if(this.game.mode === 'ready') this.game.start();
        else if(this.game.mode === 'paused') this.game.togglePause();
        return this._result(this.game.mode === 'running',this.game.mode === 'running' ? (this.game.battleground==='arathi'?'Battle started. Hold bases to gather 1,500 resources.':'Battle started. Capture three flags to win.') : 'This match has finished. Say “restart match” for a new battle.',{action:'start'});
      }
      if(/^(?:reset match|restart match|restart game|new match)$/.test(text)) {
        this.game.reset();
        return this._result(true,'New match ready. Say “start match” when you are ready.',{action:'reset'});
      }
      if(/^(?:auto spells on|autocast on|enable auto spells)$/.test(text)) {this.game.autoSpells=true;return this._result(true,'Automatic spells enabled.',{action:'autocast'});}
      if(/^(?:auto spells off|autocast off|disable auto spells)$/.test(text)) {this.game.autoSpells=false;return this._result(true,'Automatic spells disabled for your party.',{action:'autocast'});}
      const selectMatch=text.match(/^(?:select|choose|control)\s+(.+)$/);
      if(selectMatch) {
        const actor=this._actor(selectMatch[1]);
        if(actor.explicit && !actor.rest && actor.units.length) {
          this.onSelect(actor.units.map(u=>u.id));
          return this._result(true,actor.units.length===1 ? this._unitName(actor.units[0])+' selected.' : actor.units.length+' party members selected.',{action:'select',units:actor.units.map(u=>u.id)});
        }
        return this._result(false,'Select a class, a hero name, “healers”, or “everyone”.');
      }
      let actor=this._actor(text);
      let body=actor.rest.replace(/^(?:please|to)\s+/,'');
      if(actor.explicit && !body && actor.units.length) {
        this.onSelect(actor.units.map(u=>u.id));
        return this._result(true,actor.units.length===1 ? this._unitName(actor.units[0])+' selected.' : actor.units.length+' party members selected.',{action:'select',units:actor.units.map(u=>u.id)});
      }
      // Spell names take precedence over generic actions such as “Charge” or “Heal”.
      let spells=this._spellMatch(body,actor.units);
      if(!spells) {
        // Bare named spells address their unique class, e.g. “Blizzard” or “Frost Nova”.
        const whole=this._spellMatch(text,this._allies());
        if(whole && new Set(whole.map(m=>m.unit.classId)).size===1) spells=whole;
      }
      if(spells) return this._castMatches(spells);
      if(!actor.units.length) return this._result(false,'Select a party member first, or start with a class name.');
      const numbered=body.match(/^(?:cast|use)(?: spell)? (one|two|three|four|five|six|seven|eight|nine|ten|10|[1-9])(?: (.+))?$/);
      if(numbered) {
        const index=(numberWords[numbered[1]] || Number(numbered[1]))-1;
        return this._castMatches(actor.units.map(unit=>({unit,index,spell:this._class(unit).spells[index],tail:numbered[2] || ''})));
      }
      const healing=body.match(/^(?:heal|restore|shield|cleanse|dispel|revive|resurrect)(?:\s+(.+))?$/);
      if(healing) {
        const verb=body.split(' ')[0];
        const kinds=verb==='shield' ? ['shield'] : verb==='cleanse' || verb==='dispel' ? ['cleanse','dispel'] : verb==='revive' || verb==='resurrect' ? ['revive'] : ['heal','hot'];
        const available=[];
        for(const unit of actor.units) {
          const cls=this._class(unit);
          const candidates=cls.spells.map((spell,index)=>({unit,spell,index,tail:healing[1] || ''})).filter(m=>kinds.includes(m.spell.kind) && (m.spell.target==='ally' || m.spell.target==='self'));
          candidates.sort((a,b)=>(unit.cooldowns[a.index] || 0)-(unit.cooldowns[b.index] || 0));
          if(candidates.length) available.push(candidates[0]);
        }
        if(!available.length) return this._result(false,'That class has no matching ability. Try “Priest heal Warrior”.');
        return this._castMatches(available);
      }
      const baseCommand=body.match(/^(capture|take|assault|attack|defend|guard|protect|hold|go to|move to|go|move)(?: the)? (.+)$/);
      if(baseCommand){
        const base=this._base(baseCommand[2]);
        if(base){
          const order=['defend','guard','protect','hold'].includes(baseCommand[1])?'defend':['attack','assault'].includes(baseCommand[1])?'attack':'capture';
          const ids=actor.units.map(u=>u.id),result=this.game.setOrder(ids,order,{baseId:base.id});
          if(!result?.ok)return this._result(false,result?.message||'That base order could not be given.');
          this.onSelect(ids);return this._result(true,result.message||`Party: ${order} ${base.name}.`,{action:'order',order,baseId:base.id,units:ids});
        }
      }
      if(this.game.battleground==='arathi' && /\bflag\b/.test(body))return this._result(false,'Arathi Basin uses base control. Try “Everyone attack Blacksmith” or “Tanks defend Stables”.');
      let order=null,details;
      if(/^(?:capture(?: (?:the )?(?:enemy )?flag)?|get (?:the )?(?:enemy )?flag|take (?:the )?(?:enemy )?flag|steal (?:the )?flag|attack (?:the )?(?:enemy )?(?:base|flag)|push|push forward)$/.test(body)) order='capture';
      else if(/^(?:defend(?: (?:the |our )?(?:base|flag))?|guard(?: (?:the |our )?(?:base|flag))?|defense|defence)$/.test(body)) order='defend';
      else if(/^(?:escort(?: (?:the |our |friendly )?(?:flag )?(?:carrier|runner))?|protect (?:the |our )?(?:flag )?(?:carrier|runner))$/.test(body)) order='escort';
      else if(/^(?:retreat|fall back|fallback|back|go home|return home|regroup)$/.test(body)) order='retreat';
      else if(/^(?:hold|hold position|stay|stay here|stop|stop moving)$/.test(body)) order='hold';
      else if(/^(?:mid|middle|midfield|take (?:the )?(?:middle|midfield)|control (?:the )?(?:middle|midfield))$/.test(body)) order='mid';
      else {
        const movement=body.match(/^(?:(?:go|move|head|run)(?: to)?(?: the)? )?(north(?: lane)?|south(?: lane)?|mid|middle|midfield|center|centre|home|our base|enemy base)$/);
        if(movement){order='move';details=this._point(movement[1],actor.units[0]);}
        const attack=body.match(/^(?:attack|focus|focus fire|focus on|target|kill)(?:\s+(.+))?$/);
        if(attack) {
          order='attack';
          if(attack[1]) {
            const target=this._target(attack[1],actor.units[0],{target:'enemy',kind:'damage'});
            if(!target.ok) return this._result(false,target.message);
            details={targetId:target.target};
          }
        }
      }
      if(order) {
        const ids=actor.units.map(u=>u.id);
        const result=this.game.setOrder(ids,order,details);
        if(result && result.ok===false) return this._result(false,result.message || 'That order is not available right now.');
        this.onSelect(ids);
        const labels={capture:this.game.battleground==='arathi'?'capture available bases':'capture the flag',defend:this.game.battleground==='arathi'?'defend our bases':'defend your base',escort:this.game.battleground==='arathi'?'support the assault squads':'escort your flag carrier',retreat:'return to base',hold:'hold position',mid:'control midfield',attack:'attack',move:'move to '+(body.match(/north|south|home|enemy base|our base|mid|middle|center|centre/) || ['the destination'])[0]};
        const who=actor.units.length===1 ? this._unitName(actor.units[0]) : actor.units.length+' party members';
        return this._result(true,who+': '+labels[order]+'.',{action:'order',order,units:ids});
      }
      return this._result(false,'Command not recognized. Try “Mage cast Blizzard”, “Healers defend”, or “Rogue capture the flag”.');
    }
    start() {
      if(this.disposed) return {ok:false,message:'Voice controls are closed.'};
      if(!this.supported) return this._result(false,'This browser does not support speech recognition. Type commands or use the controls.');
      if(root.isSecureContext === false) return this._result(false,'Microphone control needs HTTPS or localhost. Open the hosted game, or use typed commands.');
      if(this.listening || this.starting) return {ok:true,message:'Microphone is already active.'};
      const session=++this._session;
      this._wanted=true;this._failed=false;this.starting=true;
      this._state('starting','Requesting microphone access…');
      try {
        const recognition=this.recognition=new this.Recognition();
        recognition.lang='en-US';recognition.continuous=true;recognition.interimResults=true;recognition.maxAlternatives=1;
        const handled=new Set();
        recognition.onstart=()=>{
          if(session!==this._session || !this._wanted) {try{recognition.abort();}catch(_){}return;}
          this.starting=false;this.listening=true;this._state('listening','Listening. Say a class and an order.');
        };
        recognition.onresult=event=>{
          if(session!==this._session || !this._wanted || this.disposed) return;
          let interim='';
          for(let i=event.resultIndex;i<event.results.length;i++) {
            const result=event.results[i];
            const transcript=result[0] && result[0].transcript || '';
            if(result.isFinal && !handled.has(i)) {
              handled.add(i);this.onTranscript(transcript);
              const confidence=Number(result[0] && result[0].confidence);
              if(confidence>0 && confidence<0.4) this.onFeedback('I was not sure I heard that. Please repeat the command, or type it.',false);
              else this.execute(transcript);
            }
            else if(!result.isFinal) interim+=transcript;
          }
          if(interim) this.onTranscript(interim);
        };
        recognition.onerror=event=>{
          if(session!==this._session || this.disposed) return;
          this.starting=false;this.listening=false;
          if(event.error==='aborted' && !this._wanted) {this._state('idle','Microphone is off.');return;}
          const messages={
            'not-allowed':'Microphone permission was denied. Allow it in your browser’s site settings, then click the microphone again.',
            'service-not-allowed':'Speech recognition is blocked by this browser. Try a supported browser or use typed commands.',
            'audio-capture':'No microphone was found. Connect a microphone or use typed commands.',
            'network':'The browser speech service could not connect. Check your connection or use typed commands.',
            'no-speech':'No speech was detected. Click the microphone to try again.',
            'language-not-supported':'English speech recognition is unavailable in this browser. Use typed commands.',
            'aborted':'Speech recognition stopped. Click the microphone to listen again.'
          };
          this._failed=true;this._wanted=false;
          const message=messages[event.error] || 'Speech recognition stopped. Click the microphone to retry, or type a command.';
          this._state('error',message);this.onFeedback(message,false);
        };
        recognition.onend=()=>{
          if(session!==this._session || this.disposed) return;
          const wasWanted=this._wanted;
          this.listening=false;this.starting=false;this._wanted=false;
          if(!this._failed)this._state('idle',wasWanted ? 'Listening ended. Click the microphone to listen again.' : 'Microphone is off.');
        };
        recognition.onnomatch=()=>{if(this._wanted)this.onFeedback('I did not catch that. Try “Everyone capture the flag”.',false);};
        recognition.start();
        return {ok:true,message:'Requesting microphone access.'};
      } catch(error) {
        this._wanted=false;this._failed=true;this.starting=false;this.listening=false;
        const message='The microphone could not start. Check browser permission or use typed commands.';
        this._state('error',message);return this._result(false,message);
      }
    }
    stop() {
      this._wanted=false;this.listening=false;this.starting=false;this._failed=false;
      if(this.recognition)try{this.recognition.abort();}catch(_){}
      this._state(this.supported?'idle':'unsupported','Microphone is off.');
      return {ok:true,message:'Microphone is off.'};
    }
    toggle(){return this.listening || this.starting ? this.stop() : this.start();}
    dispose(){this.stop();this.disposed=true;this._session++;this.recognition=null;}
  }
  WG.VoiceController=VoiceController;
})(typeof window !== 'undefined' ? window : globalThis);
