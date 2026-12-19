(function (global) {
  'use strict';
  const WG = global.WG = global.WG || {};
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const HOME_X = [-46, 46];
  const TEAM_NAMES = ['Silverwing', 'Warsong'];
  const HEALERS = ['priest', 'shaman'];
  const RUNNERS = ['rogue', 'druid'];
  const DEFENDERS = ['hunter', 'deathknight'];
  const DEBUFFS = ['dot', 'stun', 'root', 'slow', 'taunt', 'drain'];
  const BUFFS = ['shield', 'hot', 'speed', 'stealth', 'summon'];
  const BASE_LAYOUT = [
    {id:'stables',name:'Stables',x:-29,z:-15},
    {id:'farm',name:'Farm',x:29,z:15},
    {id:'blacksmith',name:'Blacksmith',x:0,z:0},
    {id:'lumber-mill',name:'Lumber Mill',x:3,z:-24},
    {id:'gold-mine',name:'Gold Mine',x:-3,z:24}
  ];
  const RESOURCE_TICK = [0, 4, 8, 14, 24, 44];


  class Game {
    constructor(options = {}) {
      this.onEvent = typeof options.onEvent === 'function' ? options.onEvent : null;
      this.seed = (options.seed == null ? Date.now() : options.seed) >>> 0;
      this.autoSpells = true;
      this.battleground = options.battleground === 'arathi' ? 'arathi' : 'warsong';
      this.reset();
    }
    random() {
      this._rng = (Math.imul(this._rng, 1664525) + 1013904223) >>> 0;
      return this._rng / 4294967296;
    }
    reset(battleground = this.battleground) {
      this.battleground = battleground === 'arathi' ? 'arathi' : 'warsong';
      this.scoreLimit = this.battleground === 'arathi' ? 1500 : 3;
      this.bases = this.battleground === 'arathi' ? BASE_LAYOUT.map(base=>({...base,owner:null,capturingTeam:null,progress:0,contested:false,presence:[0,0],captureSeconds:8,capturedAt:0})) : [];
      this._resourceClock = 0;
      if (!WG.CLASSES || WG.CLASSES.length !== 10) throw new Error('Ten class definitions must load before the game.');
      this._rng = this.seed;
      this.units = [];
      this.flags = [0, 1].map(team => ({team, x: HOME_X[team], z: 0, homeX: HOME_X[team], homeZ: 0, carrier: null, state: 'home', returnTimer: 0, lockedUntil: 0}));
      this.scores = [0, 0];
      this.time = 0;
      this.remaining = 600;
      this.mode = 'ready';
      this.winner = null;
      this.effects = [];
      this.events = [];
      this._aiClock = 0;
      this._lastMinute = 10;
      for (let team = 0; team < 2; team++) {
        WG.CLASSES.forEach((c, i) => {
          const lane = i === 3 || i === 8 ? (i === 3 ? -24 : 24) : (i % 3 - 1) * 13;
          const order = this.battleground === 'arathi' ? (i===2 ? 'defend' : HEALERS.includes(c.id) ? 'escort' : 'capture') : RUNNERS.includes(c.id) ? 'capture' : DEFENDERS.includes(c.id) ? 'defend' : HEALERS.includes(c.id) ? 'escort' : 'attack';
          const baseId = this.battleground === 'arathi' ? [
            'blacksmith','blacksmith',team?'farm':'stables',team?'gold-mine':'lumber-mill',
            'blacksmith',team?'lumber-mill':'gold-mine','blacksmith',team?'gold-mine':'lumber-mill',
            team?'lumber-mill':'gold-mine',team?'farm':'stables'
          ][i] : null;
          this.units.push({
            id: (team ? 'b' : 'a') + i, team, classIndex: i, classId: c.id,
            name: team ? ['Rook', 'Dawn', 'Talon', 'Wisp', 'Selene', 'Gale', 'Cinder', 'Hex', 'Fern', 'Grave'][i] : c.hero,
            x: HOME_X[team] + (team ? -1 : 1) * (3 + Math.floor(i / 5) * 3), z: (i % 5 - 2) * 4,
            hp: c.hp, maxHp: c.hp, mana: 100, maxMana: 100, alive: true, respawn: 0,
            cooldowns: c.spells.map(() => 0), statuses: [], order, defaultOrder: order,
            targetId: null, goal: null, lane, spawnLane: lane, carrying: false,
            baseId, baseOrdered:false, baseThinkAt:10+i*.25,
            kills: 0, deaths: 0, healing: 0, damage: 0, captures: 0, returns: 0,
            attackTimer: this.random() * 0.7, decisionTimer: this.random() * 0.6,
            castLock: 0, lastDamage: -100, lastAttack: -100, facing: team ? Math.PI : 0,
            queuedCast: null, orderUntil: 0, manualOrder: false,
            homeOffset: (i % 3 - 1) * 6, personality: 0.94 + this.random() * 0.12
          });
        });
      }
      return this;
    }
    start() {
      if (this.mode === 'finished') return false;
      const initial = this.mode === 'ready';
      this.mode = 'running';
      if (initial) this.emit({kind: 'start', message: this.battleground === 'arathi' ? 'The gates are open. Capture bases and gather 1,500 resources!' : 'The gates are open. Capture three flags to win!', color: '#f4d991'});
      return true;
    }
    togglePause() {
      if (this.mode === 'finished') return this.mode;
      if (this.mode === 'ready') this.start();
      else this.mode = this.mode === 'paused' ? 'running' : 'paused';
      return this.mode;
    }
    getUnit(id) { return this.units.find(u => u.id === id) || null; }
    getBase(id) { return this.bases.find(b => b.id === id) || null; }
    teamName(team) { return (this.battleground==='arathi'?['Alliance','Horde']:TEAM_NAMES)[team]; }
    getBaseCounts() { return [0,1].map(team=>this.bases.filter(b=>b.owner===team&&b.capturingTeam===null&&!b.contested).length); }
    has(u, kind) { return u.statuses.some(s => s.kind === kind && s.remaining > 0); }
    status(u, kind) { return u.statuses.find(s => s.kind === kind && s.remaining > 0); }
    isCarrier(u) { return this.battleground !== 'arathi' && this.flags.some(f => f.carrier === u.id); }
    emit(event) {
      const e = Object.assign({time: this.time}, event);
      if (e.message) {
        this.events.unshift(e);
        if (this.events.length > 80) this.events.pop();
      }
      if (this.onEvent) this.onEvent(e);
      return e;
    }
    effect(kind, u, target, options = {}) {
      const life = options.life || (kind === 'cast' ? 0.85 : 0.7);
      const e = Object.assign({kind, x: u.x, z: u.z, tx: target ? target.x : u.x, tz: target ? target.z : u.z, color: '#e4f6ff', life, maxLife: life, radius: 1.5, unitId: u.id}, options);
      this.effects.push(e);
      if (this.effects.length > 300) this.effects.splice(0, this.effects.length - 300);
      return e;
    }
    allies(u, living = true) { return this.units.filter(t => t.team === u.team && t.alive === living); }
    enemies(u) { return this.units.filter(t => t.team !== u.team && t.alive && (!this.has(t, 'stealth') || distance(u, t) < 4 || this.isCarrier(t))); }
    nearest(u, list) { return list.reduce((best, t) => !best || distance(u, t) < distance(u, best) ? t : best, null); }
    weakest(u, range = Infinity) {
      return this.allies(u).filter(t => distance(u, t) <= range).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || distance(u, a) - distance(u, b))[0] || null;
    }
    setOrder(ids, order, details = {}) {
      if (!Array.isArray(ids)) ids = [ids];
      const valid = ['capture', 'defend', 'escort', 'attack', 'retreat', 'hold', 'move', 'mid'];
      if (!valid.includes(order)) return {ok: false, message: 'Unknown squad order.'};
      if(this.mode==='finished')return {ok:false,message:'The match has ended. Start a new match.'};
      if(order==='move' && (!Number.isFinite(details.x)||!Number.isFinite(details.z)))return {ok:false,message:'Choose a valid point on the battlefield.'};
      const requestedBase=details.baseId ? this.getBase(details.baseId) : null;
      if(details.baseId && (!requestedBase || this.battleground!=='arathi'))return {ok:false,message:'That base is not available in this battleground.'};
      let count = 0;
      ids.forEach((id, i) => {
        const u = this.getUnit(id);
        if (!u || u.team !== 0) return;
        u.order = order;
        u.manualOrder = true;
        u.queuedCast = null;
        u.targetId = details.targetId || null;
        if(this.battleground==='arathi'){u.baseId=requestedBase?.id||null;u.baseOrdered=!!requestedBase;u.baseThinkAt=0;}
        if (order === 'move') {
          if (!Number.isFinite(details.x) || !Number.isFinite(details.z)) return;
          const side = ids.length > 1 ? (i % 4 - Math.min(ids.length - 1, 3) / 2) * 2.2 : 0;
          u.goal = {x: clamp(details.x + side, -51, 51), z: clamp(details.z + Math.floor(i / 4) * 2.2, -27, 27)};
        } else if (order === 'hold') u.goal = {x: u.x, z: u.z};
        else u.goal = null;
        if (order === 'capture' && ids.length > 1) u.lane = (i % 3 - 1) * 17;
        count++;
      });
      if (!count) return {ok: false, message: `Select an ${this.battleground==='arathi'?'Alliance':'allied'} party member first.`};
      const who=count === 1 ? this.getUnit(ids.find(id => this.getUnit(id)?.team === 0)).name : `${count} party members`;
      const objective=this.battleground==='arathi' ? ({capture:requestedBase?`capture ${requestedBase.name}`:'capture available bases',defend:requestedBase?`defend ${requestedBase.name}`:'defend our bases',escort:requestedBase?`support the party at ${requestedBase.name}`:'support the assault squads',attack:details.targetId?'focus the selected enemy':requestedBase?`attack ${requestedBase.name}`:'assault enemy bases',mid:'control Blacksmith'}) : null;
      const message = who + ': ' + ((objective&&objective[order]) || ({capture: 'capture the enemy flag', defend: 'defend our flag', escort: 'escort the flag runner', attack: details.targetId ? 'focus the selected enemy' : 'push the enemy base', retreat: 'retreat and recover', hold: 'hold position', move: 'move to the rally point', mid: 'control midfield'}[order])) + '.';
      this.emit({kind: 'order', message, team: 0, color: '#81d9ef'});
      return {ok: true, message};
    }
    _validateTarget(u, spell, target) {
      if (spell.target === 'self') return {unit: u, point: u};
      if (spell.kind === 'teleport' && !target) {
        const goal = this._goal(u), length = distance(u, goal), reach = Math.min(spell.range || 12, length);
        return {unit: null, point: length > 0.01 ? {x: u.x + (goal.x-u.x)/length*reach, z: u.z + (goal.z-u.z)/length*reach} : {x:u.x,z:u.z}};
      }
      const explicit = typeof target === 'string' ? this.getUnit(target) : null;
      if (typeof target === 'string' && !explicit) return {error: 'That target could not be found.'};
      if (explicit) {
        const wantsAlly = spell.target === 'ally';
        if (wantsAlly !== (explicit.team === u.team)) return {error: wantsAlly ? 'That spell needs an allied target.' : 'That spell needs an enemy target.'};
        if (spell.kind === 'revive' ? explicit.alive : !explicit.alive) return {error: spell.kind === 'revive' ? 'That ally is already alive.' : 'That target is waiting to respawn.'};
        return {unit: explicit, point: explicit};
      }
      if (target && typeof target === 'object' && Number.isFinite(target.x) && Number.isFinite(target.z)) {
        if (spell.target === 'point' || spell.kind === 'teleport' || spell.kind === 'aoe') return {unit: null, point: {x: clamp(target.x, -52, 52), z: clamp(target.z, -28, 28)}};
      }
      if (spell.target === 'ally') {
        const friend = spell.kind === 'revive' ? this.nearest(u, this.allies(u, false)) : this.weakest(u);
        return friend ? {unit: friend, point: friend} : {error: 'There is no fallen ally to revive.'};
      }
      const commanded = this.getUnit(u.targetId);
      const carrier = this.getUnit(this.flags[u.team].carrier);
      const enemies = this.enemies(u);
      let enemy = commanded && commanded.alive && commanded.team !== u.team ? commanded : carrier && carrier.alive && distance(u, carrier) < 28 ? carrier : this.nearest(u, enemies);
      if (!enemy) return {error: 'No enemy is available to target.'};
      return {unit: enemy, point: enemy};
    }
    cast(id, spellIndex, target, internal = false) {
      const u = this.getUnit(id);
      if (!u) return {ok: false, message: 'Choose a party member first.'};
      const c = WG.CLASSES[u.classIndex];
      const index = typeof spellIndex === 'string' ? c.spells.findIndex(s => s.id === spellIndex || s.name.toLowerCase() === spellIndex.toLowerCase()) : spellIndex;
      const s = c.spells[index];
      if (!s) return {ok: false, message: 'That spell is not in this class spellbook.'};
      if (this.mode === 'finished') return {ok: false, message: 'The match has ended. Start a new match.'};
      if (!u.alive) return {ok: false, message: `${u.name} respawns in ${Math.ceil(u.respawn)} seconds.`};
      if (this.has(u, 'stun') && !(s.kind === 'cleanse' && s.target === 'self')) return {ok: false, message: `${u.name} is stunned.`};
      if (u.cooldowns[index] > 0.01) return {ok: false, message: `${s.name} is ready in ${Math.ceil(u.cooldowns[index])} seconds.`};
      if (u.mana < s.cost) return {ok: false, message: `${u.name} needs ${Math.ceil(s.cost - u.mana)} more energy for ${s.name}.`};
      if (internal && u.castLock > 0) return {ok: false, message: 'Casting.'};
      const resolved = this._validateTarget(u, s, target);
      if (resolved.error) return {ok: false, message: resolved.error};
      const reach = s.target === 'self' ? Infinity : Math.max(s.range || 0, 2.8);
      if (distance(u, resolved.point) > reach + 0.3) {
        if (internal) return {ok: false, message: 'Out of range.'};
        u.queuedCast = {index, target: resolved.unit ? resolved.unit.id : {x: resolved.point.x, z: resolved.point.z}, expires: this.time + 22};
        const message = `${u.name} is moving into range for ${s.name}.`;
        this.emit({kind: 'order', message, team: u.team, unitId: u.id, color: c.color});
        return {ok: true, queued: true, message};
      }
      u.queuedCast = null;
      u.mana = Math.max(0, u.mana - s.cost);
      u.cooldowns[index] = s.cooldown;
      u.castLock = 0.55;
      if (['damage','aoe','dot','stun','root','slow','charge','drain','taunt','dispel'].includes(s.kind)) u.statuses = u.statuses.filter(status => status.kind !== 'stealth');
      const point = {x: resolved.point.x, z: resolved.point.z};
      const color = s.color || c.color;
      this.effect('cast', u, point, {color, radius: s.radius || 1.8, spell: s.name, spellKind: s.kind, life: s.radius > 2 ? 1.2 : 0.8});
      this.emit({kind: 'cast', message: internal ? null : `${u.name}: ${s.name}!`, team: u.team, unitId: u.id, spell: s.name, spellKind: s.kind, x: u.x, z: u.z, tx: point.x, tz: point.z, color, power: s.power});
      if (s.kind === 'teleport') this._teleport(u, s, target || point);
      else if (s.kind === 'charge') {
        const victim = resolved.unit;
        if (victim) {
          const angle = Math.atan2(victim.z - u.z, victim.x - u.x);
          u.x = clamp(victim.x - Math.cos(angle) * 2.2, -52, 52);
          u.z = clamp(victim.z - Math.sin(angle) * 2.2, -28, 28);
          u.facing = angle;
          this._damage(u, victim, s.power, color);
          if (s.secondary) this._apply(u, victim, s.secondary, color);
        }
      } else if (s.kind === 'summon') {
        this._addStatus(u, {kind: 'summon', duration: s.duration || 12, power: s.power || 10, range: s.range || 18, radius: s.radius || 0, sourceId: u.id, targetId: resolved.unit?.id || null, color, tick: 0.5});
      } else {
        let affected;
        const radius = s.radius || 0;
        if (radius > 0 && s.kind !== 'revive') {
          const helpful = ['heal','hot','shield','speed','cleanse','stealth'].includes(s.kind);
          const team = helpful ? u.team : 1 - u.team;
          affected = this.units.filter(t => t.alive && t.team === team && distance(t, point) <= radius + 0.5);
        } else affected = resolved.unit ? [resolved.unit] : [];
        affected.forEach(t => {
          this._apply(u, t, s, color);
          if (s.secondary && t.alive) this._apply(u, t, s.secondary, color);
        });
        if (s.kind === 'aoe' && s.duration > 1) {
          this.effects.push({kind: 'zone', x: point.x, z: point.z, tx: point.x, tz: point.z, color, life: Math.min(s.duration, 5), maxLife: Math.min(s.duration, 5), radius: s.radius || 5, unitId: u.id});
        }
      }
      return {ok: true, message: `${u.name} casts ${s.name}.`, spell: s.name};
    }
    _addStatus(target, data) {
      const duration = data.duration || 4;
      const old = target.statuses.find(s => s.kind === data.kind && s.sourceId === data.sourceId);
      if (old) {
        old.remaining = Math.max(old.remaining, duration);
        old.power = Math.max(old.power || 0, data.power || 0);
        return old;
      }
      const s = Object.assign({remaining: duration, duration, power: 0, tick: 0}, data);
      target.statuses.push(s);
      return s;
    }
    _apply(source, target, s, color) {
      const power = s.power || 0;
      switch (s.kind) {
        case 'damage': case 'aoe': this._damage(source, target, power, color); break;
        case 'heal': this._heal(source, target, power, color); break;
        case 'shield': this._addStatus(target, {kind: 'shield', power, duration: s.duration || 7, sourceId: source.id, color}); break;
        case 'dot': case 'hot': case 'root': case 'stun': case 'slow': case 'speed': case 'stealth':
          this._addStatus(target, {kind: s.kind, power, duration: s.duration || 4, sourceId: source.id, color});
          break;
        case 'drain':
          if (s.duration > 0) this._addStatus(target, {kind: 'drain', power, duration: s.duration, sourceId: source.id, color});
          else this._heal(source, source, this._damage(source, target, power, color) * 0.8, '#83e9b5');
          break;
        case 'taunt':
          if (s.id === 'death-grip') {
            const angle = Math.atan2(target.z-source.z,target.x-source.x);
            target.x = clamp(source.x + Math.cos(angle)*2.8,-52,52);
            target.z = clamp(source.z + Math.sin(angle)*2.8,-28,28);
            this.effect('grip', target, source, {color, radius:2, life:0.7});
          }
          this._addStatus(target, {kind: 'taunt', power, duration: s.duration || 4, sourceId: source.id, color});
          if (power > 0) this._damage(source, target, power, color);
          break;
        case 'cleanse':
          target.statuses = target.statuses.filter(st => !DEBUFFS.includes(st.kind));
          if (power > 0) this._heal(source, target, power, color);
          this.effect('cleanse', target, target, {color, radius: 3, life: 0.8});
          break;
        case 'dispel':
          target.statuses = target.statuses.filter(st => !BUFFS.includes(st.kind));
          if (power > 0) this._damage(source, target, power, color);
          break;
        case 'revive':
          if (!target.alive) {
            target.alive = true;
            target.respawn = 0;
            target.hp = power > 1 ? Math.min(target.maxHp, power) : target.maxHp * (power || 0.45);
            target.mana = 50;
            target.statuses = [{kind: 'shield', power: 40, remaining: 2, duration: 2, sourceId: source.id}];
            this.emit({kind: 'respawn', message: `${source.name} revived ${target.name}.`, team: target.team, unitId: target.id, x: target.x, z: target.z, color});
            this.effect('revive', target, target, {color, radius: 4, life: 1.5});
          }
          break;
      }
    }
    _teleport(u, spell, explicit) {
      const from = {x: u.x, z: u.z};
      let destination;
      if (explicit && typeof explicit === 'object' && Number.isFinite(explicit.x)) destination = explicit;
      else {
        const enemy = this.nearest(u, this.enemies(u));
        if (enemy && distance(u, enemy) < 12 && u.hp / u.maxHp < 0.75) destination = {x: u.x + u.x - enemy.x, z: u.z + u.z - enemy.z};
        else destination = this._goal(u);
      }
      const angle = Math.atan2(destination.z - u.z, destination.x - u.x);
      const length = Math.min(spell.range || 12, distance(u, destination));
      u.x = clamp(u.x + Math.cos(angle) * length, -51, 51);
      u.z = clamp(u.z + Math.sin(angle) * length, -27, 27);
      u.statuses = u.statuses.filter(s => s.kind !== 'root' && s.kind !== 'slow');
      this.effect('teleport', from, u, {unitId: u.id, color: spell.color || WG.CLASSES[u.classIndex].color, radius: 3, life: 0.65});
      if (spell.radius > 0 && spell.power > 0) this.enemies(u).filter(e=>distance(u,e)<=spell.radius).forEach(e=>this._damage(u,e,spell.power,spell.color));
      if (spell.secondary) this._apply(u, u, spell.secondary, spell.color);
    }
    _damage(source, target, amount, color = '#ffa98b', silent = false) {
      if (!target || !target.alive || amount <= 0) return 0;
      let remaining = amount;
      for (const shield of target.statuses.filter(s => s.kind === 'shield' && s.remaining > 0)) {
        const absorb = Math.min(shield.power, remaining);
        shield.power -= absorb;
        remaining -= absorb;
        if (shield.power <= 0) shield.remaining = 0;
        if (remaining <= 0) break;
      }
      const applied = Math.min(target.hp, remaining);
      target.hp = Math.max(0, target.hp - remaining);
      target.lastDamage = this.time;
      target.statuses = target.statuses.filter(s => s.kind !== 'stealth');
      if (source && source !== target) source.damage += applied;
      if (!silent && applied > 0) {
        this.effect('hit', target, target, {text: String(Math.round(applied)), color, life: 0.85, radius: 0.5});
        this.emit({kind: 'hit', team: target.team, unitId: target.id, sourceId: source?.id, x: target.x, z: target.z, color, power: applied});
      }
      if (target.hp <= 0) this._kill(target, source);
      return applied;
    }
    _heal(source, target, amount, color = '#84efb2', silent = false) {
      if (!target || !target.alive || amount <= 0) return 0;
      const applied = Math.min(target.maxHp - target.hp, amount);
      target.hp += applied;
      if (source) source.healing += applied;
      if (!silent && applied > 1) {
        this.effect('heal', target, target, {text: '+' + Math.round(applied), color, life: 0.85, radius: 2});
        this.emit({kind: 'heal', team: target.team, unitId: target.id, x: target.x, z: target.z, color, power: applied});
      }
      return applied;
    }
    _kill(u, killer) {
      if (!u.alive) return;
      u.alive = false;
      u.hp = 0;
      u.respawn = 9 + (Math.floor(this.time / 30) % 3);
      u.deaths++;
      u.queuedCast = null;
      u.statuses = [];
      if (killer && killer.team !== u.team) killer.kills++;
      const flag = this.flags.find(f => f.carrier === u.id);
      if (flag) {
        flag.carrier = null;
        flag.state = 'dropped';
        flag.x = u.x;
        flag.z = u.z;
        flag.returnTimer = 15;
        u.carrying = false;
        this.emit({kind: 'flag', message: `${u.name} dropped the ${TEAM_NAMES[flag.team]} flag!`, team: flag.team, x: flag.x, z: flag.z, color: flag.team ? '#ff8b78' : '#73d9f4'});
      }
      this.effect('death', u, u, {color: WG.CLASSES[u.classIndex].color, radius: 3, life: 1.4});
      this.emit({kind: 'death', message: `${killer ? killer.name : 'The battle'} defeated ${u.name}.`, team: u.team, unitId: u.id, sourceId: killer?.id, x: u.x, z: u.z, color: '#d8b9a7'});
    }
    _respawn(u) {
      const c = WG.CLASSES[u.classIndex];
      u.alive = true;
      u.hp = u.maxHp;
      u.mana = 100;
      u.respawn = 0;
      u.x = HOME_X[u.team] + (u.team ? -1 : 1) * (3 + (u.classIndex % 2) * 2);
      u.z = (u.classIndex % 5 - 2) * 3.5;
      u.statuses = [{kind: 'shield', power: 80, duration: 3, remaining: 3, sourceId: u.id, color: '#e7f9ff'}];
      u.targetId = null;
      u.queuedCast = null;
      if (u.order === 'retreat' || u.order === 'move' || u.order === 'hold') { u.order = u.defaultOrder; u.manualOrder = false; }
      u.attackTimer = 0.2;
      this.effect('respawn', u, u, {color: c.color, radius: 3, life: 1});
      this.emit({kind: 'respawn', team: u.team, unitId: u.id, x: u.x, z: u.z, color: c.color});
    }
    _returnFlag(flag, by = null) {
      flag.x = flag.homeX;
      flag.z = flag.homeZ;
      flag.carrier = null;
      flag.state = 'home';
      flag.returnTimer = 0;
      if (by) by.returns++;
      this.emit({kind: 'flag', message: `${by ? by.name + ' returned' : 'Returned'} the ${TEAM_NAMES[flag.team]} flag.`, team: flag.team, x: flag.x, z: flag.z, color: flag.team ? '#ff8b78' : '#73d9f4'});
    }
    _updateFlags(dt) {
      if(this.battleground==='arathi')return;
      for (const flag of this.flags) {
        if (flag.carrier) {
          const carrier = this.getUnit(flag.carrier);
          if (!carrier || !carrier.alive) { this._returnFlag(flag); continue; }
          flag.x = carrier.x;
          flag.z = carrier.z;
          carrier.carrying = true;
          carrier.statuses = carrier.statuses.filter(s => s.kind !== 'stealth');
          const own = this.flags[carrier.team];
          if (own.state === 'home' && distance(carrier, {x: own.homeX, z: own.homeZ}) <= 3.8) {
            this.scores[carrier.team]++;
            carrier.captures++;
            carrier.carrying = false;
            flag.carrier = null;
            flag.x = flag.homeX;
            flag.z = flag.homeZ;
            flag.state = 'home';
            flag.lockedUntil = this.time + 4;
            this.effect('capture', carrier, carrier, {color: carrier.team ? '#ff8b78' : '#73d9f4', radius: 12, life: 3});
            this.emit({kind: 'capture', message: `${carrier.name} captured a flag! ${TEAM_NAMES[carrier.team]} ${this.scores[carrier.team]} / 3.`, team: carrier.team, unitId: carrier.id, x: carrier.x, z: carrier.z, color: '#ffe28f'});
            if (this.scores[carrier.team] >= 3) this._finish(carrier.team);
          }
          continue;
        }
        if (flag.state === 'dropped') {
          flag.returnTimer -= dt;
          const defender = this.nearest(flag, this.units.filter(u => u.alive && u.team === flag.team));
          if (defender && distance(defender, flag) <= 3.2) { this._returnFlag(flag, defender); continue; }
          if (flag.returnTimer <= 0) { this._returnFlag(flag); continue; }
        }
        if (this.time < flag.lockedUntil || this.mode === 'finished') continue;
        const thief = this.nearest(flag, this.units.filter(u => u.alive && u.team !== flag.team && !this.isCarrier(u)));
        if (thief && distance(thief, flag) <= 2.9) {
          flag.carrier = thief.id;
          flag.state = 'carried';
          flag.returnTimer = 0;
          thief.carrying = true;
          thief.queuedCast = null;
          thief.statuses = thief.statuses.filter(s => s.kind !== 'stealth');
          this.effect('pickup', thief, thief, {color: flag.team ? '#ff8b78' : '#73d9f4', radius: 4, life: 1.4});
          this.emit({kind: 'flag', message: `${thief.name} took the ${TEAM_NAMES[flag.team]} flag!`, team: thief.team, unitId: thief.id, x: thief.x, z: thief.z, color: '#ffe28f'});
        }
      }
    }
    _finish(winner) {
      if (this.mode === 'finished') return;
      this.mode = 'finished';
      this.winner = winner;
      this.emit({kind: 'win', message: winner == null ? 'Time! The battleground ends in a draw.' : `${this.teamName(winner)} wins the battleground!`, team: winner, color: '#ffe28f'});
    }
    _laneGoal(u, destination) {
      const ownSign = u.team === 0 ? 1 : -1;
      // Wide flank routes keep dedicated runners away from the central fight.
      if ((destination.x - u.x) * ownSign > 12 && Math.abs(u.x) < 35) return {x: destination.x, z: u.lane};
      if (Math.abs(u.x) >= 35 && (destination.x - u.x) * ownSign > 20 && Math.abs(u.z - u.lane) > 4) return {x: u.x + ownSign * 7, z: u.lane};
      return destination;
    }
    _goal(u) {
      if(this.battleground==='arathi')return this._arathiGoal(u);
      const own = this.flags[u.team], enemyFlag = this.flags[1 - u.team];
      const carrier = this.getUnit(enemyFlag.carrier);
      const enemyCarrier = this.getUnit(own.carrier);
      const forward = u.team === 0 ? 1 : -1;
      const home = {x: own.homeX, z: 0};
      if (this.isCarrier(u)) {
        if (own.state !== 'home' && distance(u, home) < 8) return {x: own.homeX + forward * 2, z: u.classIndex % 2 ? -7 : 7};
        // Carriers take a shorter but offset route home, preserving their original flank.
        if (Math.abs(u.x - home.x) > 20 && Math.abs(u.x) < 32) return {x: home.x, z: u.lane * 0.7};
        return home;
      }
      if (u.queuedCast) {
        const q = u.queuedCast;
        const target = typeof q.target === 'string' ? this.getUnit(q.target) : q.target;
        if (target) return target;
      }
      if (u.order === 'move' || u.order === 'hold') return u.goal || {x: u.x, z: u.z};
      // During a double steal, the assault squad retrieves our flag while healers protect the carrier.
      if (enemyCarrier && carrier && !HEALERS.includes(u.classId) && u.order !== 'retreat') return enemyCarrier;
      if (u.order === 'retreat') return {x: home.x, z: (u.classIndex % 3 - 1) * 3};
      if (u.order === 'mid') return {x: -forward * 2, z: u.homeOffset};
      if (u.order === 'defend') {
        if (enemyCarrier) return enemyCarrier;
        if (own.state === 'dropped') return own;
        const intruder = this.nearest(home, this.enemies(u).filter(e => distance(e, home) < 24));
        return intruder || {x: home.x + forward * 13, z: u.homeOffset};
      }
      if (u.order === 'escort') {
        if (carrier && carrier.alive) return {x: carrier.x - forward * 2, z: carrier.z + (u.classIndex % 2 ? 3 : -3)};
        if (enemyCarrier && distance(u, enemyCarrier) < 32) return enemyCarrier;
        const pairedRunner = this.allies(u).find(t=>t.classId === (u.classId === 'priest' ? 'rogue' : 'druid'));
        const runner = pairedRunner || this.nearest(u, this.allies(u).filter(t => RUNNERS.includes(t.classId) && t !== u));
        return runner ? {x: runner.x - forward * 4, z: runner.z + (u.classIndex % 2 ? 3 : -3)} : this._laneGoal(u, enemyFlag);
      }
      if (u.targetId) {
        const focused = this.getUnit(u.targetId);
        if (focused && focused.alive && focused.team !== u.team) return focused;
        u.targetId = null;
      }
      if (u.order === 'capture') {
        if (enemyFlag.carrier) return carrier ? {x: carrier.x, z: carrier.z + 3} : enemyFlag;
        return this._laneGoal(u, enemyFlag);
      }
      if (enemyCarrier && distance(u, enemyCarrier) < 32) return enemyCarrier;
      if (carrier) return {x: carrier.x + forward * 4, z: carrier.z + u.homeOffset * 0.4};
      return {x: enemyFlag.x, z: u.lane * 0.25};
    }
    _chooseBase(u) {
      const friends=this.allies(u), enemies=this.enemies(u);
      let best=null,bestScore=-Infinity;
      for(const b of this.bases){
        const defenders=friends.filter(t=>t!==u&&t.baseId===b.id).length;
        const threats=enemies.filter(t=>distance(t,b)<12).length;
        const guard=u.order==='defend';
        let score=b.owner===u.team ? 4 : b.owner===null ? 48 : 44;
        if(b.capturingTeam===u.team)score+=8;
        if(b.owner===u.team&&threats>0)score+=35+Math.min(threats,3)*9;
        if(guard){if(b.owner===u.team)score+=35;if(b.id===(u.team?'farm':'stables'))score+=24;}
        score-=distance(u,b)*.55+defenders*(guard?11:13);
        score+=((u.classIndex+b.x+b.z+100)%7)*.6;
        if(score>bestScore){bestScore=score;best=b;}
      }
      return best;
    }
    _arathiGoal(u) {
      if(u.queuedCast){const q=u.queuedCast;const t=typeof q.target==='string'?this.getUnit(q.target):q.target;if(t)return t;}
      if(u.order==='move'||u.order==='hold')return u.goal||u;
      if(u.order==='retreat')return {x:HOME_X[u.team],z:(u.classIndex%3-1)*3};
      if(u.targetId){const t=this.getUnit(u.targetId);if(t?.alive&&t.team!==u.team)return t;u.targetId=null;}
      let b=this.getBase(u.baseId);
      if(u.order==='mid')b=this.getBase('blacksmith');
      else if(!b||(!u.baseOrdered&&this.time>=u.baseThinkAt)){
        b=this._chooseBase(u);u.baseId=b?.id||null;u.baseThinkAt=this.time+5+(u.classIndex%3);
      }
      if(!b)return {x:0,z:0};
      // Place the squad within the capture ring while spreading bodies enough to read the battle.
      const angle=(u.classIndex%5)/5*Math.PI*2+(u.team?Math.PI:0);
      return {x:b.x+Math.cos(angle)*2.2,z:b.z+Math.sin(angle)*2.2};
    }
    _updateBases(dt) {
      if(this.battleground!=='arathi')return;
      for(const b of this.bases){
        const nearby=this.units.filter(u=>u.alive&&distance(u,b)<=6&&!this.has(u,'stealth'));
        b.presence=[0,1].map(t=>nearby.filter(u=>u.team===t).length);
        b.contested=b.presence[0]>0&&b.presence[1]>0;
        if(b.contested)continue;
        const team=b.presence[0]>0?0:b.presence[1]>0?1:null;
        if(team===null){
          if(b.capturingTeam!==null){b.progress=Math.max(0,b.progress-dt/20);if(b.progress===0)b.capturingTeam=null;}
          continue;
        }
        if(b.owner===team){
          if(b.capturingTeam!==null){
            b.progress=Math.max(0,b.progress-dt/4);
            if(b.progress<=0){b.capturingTeam=null;this.emit({kind:'base-defense',message:`${this.teamName(team)} defended ${b.name}!`,team,baseId:b.id,x:b.x,z:b.z,color:team?'#ff8b78':'#73d9f4'});}
          }
          continue;
        }
        if(b.capturingTeam!==team){
          b.capturingTeam=team;b.progress=0;
          this.emit({kind:'base-assault',message:`${this.teamName(team)} is assaulting ${b.name}.`,team,baseId:b.id,x:b.x,z:b.z,color:team?'#ff8b78':'#73d9f4'});
        }
        b.progress=Math.min(1,b.progress+dt*(1+.15*(Math.min(3,b.presence[team])-1))/b.captureSeconds);
        if(b.progress>=1){
          b.owner=team;b.capturingTeam=null;b.progress=0;b.capturedAt=this.time;
          const leader=nearby.find(u=>u.team===team);if(leader)leader.captures++;
          this.effect('capture',{x:b.x,z:b.z,id:leader?.id},b,{color:team?'#ff8b78':'#73d9f4',radius:10,life:2.5});
          this.emit({kind:'base-capture',message:`${this.teamName(team)} captured ${b.name}!`,team,baseId:b.id,unitId:leader?.id,x:b.x,z:b.z,color:team?'#ff8b78':'#73d9f4'});
        }
      }
      this._resourceClock+=dt;
      while(this._resourceClock>=2&&this.mode==='running'){
        this._resourceClock-=2;
        const counts=this.getBaseCounts();
        for(const team of [0,1])this.scores[team]=Math.min(this.scoreLimit,this.scores[team]+RESOURCE_TICK[counts[team]]);
        if(this.scores.some(score=>score>=this.scoreLimit))this._finish(this.scores[0]===this.scores[1]?null:this.scores[0]>this.scores[1]?0:1);
      }
    }
    _selectEnemy(u) {
      const taunted = this.status(u, 'taunt');
      if (taunted) {
        const forced = this.getUnit(taunted.sourceId);
        if (forced && forced.alive) return forced;
      }
      const focused = this.getUnit(u.targetId);
      if (focused && focused.alive && focused.team !== u.team && distance(u, focused) < 35) return focused;
      const carrier = this.getUnit(this.flags[u.team].carrier);
      if (carrier && distance(u, carrier) < 26) return carrier;
      return this.nearest(u, this.enemies(u));
    }
    _autoCast(u) {
      if (u.castLock > 0 || this.has(u, 'stun') || this.has(u, 'stealth') || u.queuedCast || (!this.autoSpells && u.team === 0)) return;
      const c = WG.CLASSES[u.classIndex];
      const enemies = this.enemies(u);
      const enemy = this._selectEnemy(u);
      const enemyDistance = enemy ? distance(u, enemy) : Infinity;
      const low = this.weakest(u, 26);
      const carrier = this.getUnit(this.flags[1 - u.team].carrier);
      let candidates = [];
      c.spells.forEach((s, index) => {
        if (u.cooldowns[index] > 0 || u.mana < s.cost || (u.mana < 18 && s.cost > 10)) return;
        const range = s.target === 'self' ? Infinity : (s.range || 2.8);
        let score = 0, target;
        const helpful = ['heal','hot','shield','cleanse','revive','speed'].includes(s.kind);
        if (helpful) {
          const ally = s.target === 'self' ? u : low;
          if (s.kind === 'revive') {
            target = this.nearest(u, this.allies(u, false));
            if (target && distance(u, target) < range && target.respawn > 4) score = 65;
          } else if (s.kind === 'cleanse') {
            target = ally;
            if (target && target.statuses.some(st => DEBUFFS.includes(st.kind)) && distance(u,target) <= range) score = 72;
          } else if (s.kind === 'speed') {
            target = s.target === 'self' ? u : carrier || u;
            if (distance(u, target) <= range && !this.has(target, 'speed') && (this.isCarrier(target) || target.order === 'capture')) score = 45;
          } else if (ally && distance(u, ally) <= range) {
            target = ally;
            const missing = 1 - ally.hp / ally.maxHp;
            if (s.kind === 'heal' && missing > 0.16) score = 42 + missing * 70;
            if (s.kind === 'hot' && missing > 0.12 && !this.has(ally, 'hot')) score = 38 + missing * 60;
            if (s.kind === 'shield' && !this.has(ally, 'shield') && ((missing > 0.15 && this.time - ally.lastDamage < 4) || this.isCarrier(ally))) score = 45 + missing * 35;
          }
        } else if (s.kind === 'teleport') {
          if (this.isCarrier(u) || (enemyDistance < 7 && u.hp / u.maxHp < 0.6)) score = 60;
        } else if (s.kind === 'stealth') {
          if (!this.isCarrier(u) && !this.has(u,'stealth') && u.order === 'capture' && enemyDistance < 18 && (this.battleground!=='arathi'||(this.getBase(u.baseId)&&distance(u,this.getBase(u.baseId))>8))) score = 65;
        } else if (s.kind === 'summon') {
          if (enemyDistance < 25 && !this.has(u, 'summon')) score = 40;
        } else if (enemy && enemyDistance <= range) {
          if ((this.isCarrier(u) || (this.battleground!=='arathi' && u.order === 'capture')) && (s.kind === 'charge' || (enemyDistance > 8 && !['root','stun','slow'].includes(s.kind)))) return;
          target = enemy;
          if (s.target === 'self') {
            if (enemies.filter(e => distance(u,e) < (s.radius || 5)).length === 0) return;
          }
          score = 20 + Math.min(s.power || 0, 90) * 0.2;
          if (s.kind === 'root' || s.kind === 'stun' || s.kind === 'slow') score += this.isCarrier(enemy) ? 45 : 5;
          if ((s.kind === 'dot' || s.kind === 'drain') && enemy.statuses.some(st => st.kind === s.kind && st.sourceId === u.id)) score = 0;
          if (s.kind === 'dispel' && !enemy.statuses.some(st => BUFFS.includes(st.kind))) score = 0;
          if (s.kind === 'taunt' && enemy.targetId === u.id) score = 0;
          if (s.radius > 0) score += enemies.filter(e => distance(s.target === 'self' ? u : enemy,e) < s.radius).length * 4;
          if (this.isCarrier(u) && enemyDistance > 8) score *= 0.15;
          if (this.battleground!=='arathi' && u.order === 'capture' && enemyDistance > 7) score *= 0.3;
        }
        if (score > 0) candidates.push({index, target: target ? target.id : undefined, score: score + this.random() * 6});
      });
      candidates.sort((a,b) => b.score - a.score);
      for (const choice of candidates) {
        const result = this.cast(u.id, choice.index, choice.target, true);
        if (result.ok) break;
      }
    }
    _tickStatuses(u, dt) {
      for (const s of [...u.statuses]) {
        if (!u.alive) break;
        const active = Math.min(dt, Math.max(0,s.remaining));
        s.remaining -= dt;
        if (active <= 0) continue;
        const source = this.getUnit(s.sourceId);
        if (s.kind === 'dot' || s.kind === 'drain' || s.kind === 'hot') {
          s.tick = (s.tick || 0) + active;
          if (s.tick >= 0.5 || s.remaining <= 0) {
            const amount = s.power * s.tick;
            s.tick = 0;
            if (s.kind === 'hot') this._heal(source, u, amount, s.color, false);
            else {
              const dealt = this._damage(source, u, amount, s.color, false);
              if (s.kind === 'drain' && source?.alive) this._heal(source, source, dealt * 0.8, '#8ce3b6', true);
            }
          }
        } else if (s.kind === 'summon') {
          s.tick = (s.tick || 0) - dt;
          if (s.tick <= 0) {
            s.tick = 1.25;
            const summonedTarget = this.getUnit(s.targetId);
            const enemy = summonedTarget?.alive && summonedTarget.team !== u.team ? summonedTarget : this.nearest(u, this.enemies(u));
            if (enemy && distance(u, enemy) < (s.range || 18)) {
              this.effect('summon', u, enemy, {color:s.color, radius:1.5, life:0.7});
              this._damage(u, enemy, s.power || 10, s.color);
            }
          }
        }
      }
      u.statuses = u.statuses.filter(s => s.remaining > 0 && (s.kind !== 'shield' || s.power > 0));
    }
    _move(u, goal, dt, stop = 0.65) {
      if (this.has(u,'root') || this.has(u,'stun')) return;
      const dx = goal.x - u.x, dz = goal.z - u.z, length = Math.hypot(dx,dz);
      if (length <= stop) return;
      const c = WG.CLASSES[u.classIndex];
      const speed = this.status(u,'speed'), slow = this.status(u,'slow');
      const haste = speed ? (speed.power > 1 ? speed.power / 100 : speed.power) || 0.5 : 0;
      const drag = slow ? (slow.power > 1 ? slow.power / 100 : slow.power) || 0.4 : 0;
      const move = Math.min(length - stop, (c.speed || 7.5) * u.personality * (1 + haste) * (1 - clamp(drag,0,0.85)) * (this.isCarrier(u) ? 0.92 : 1) * dt);
      u.x = clamp(u.x + dx / length * move, -52,52);
      u.z = clamp(u.z + dz / length * move, -28,28);
      u.facing = Math.atan2(dz,dx);
    }
    _updateUnit(u, dt) {
      u.cooldowns = u.cooldowns.map(n => Math.max(0,n-dt));
      if (!u.alive) {
        u.respawn -= dt;
        if (u.respawn <= 0) this._respawn(u);
        return;
      }
      u.castLock = Math.max(0,u.castLock-dt);
      u.attackTimer -= dt;
      u.mana = Math.min(100,u.mana + dt * 5);
      this._tickStatuses(u,dt);
      if (!u.alive) return;
      const homeDistance = distance(u,{x:HOME_X[u.team],z:0});
      if (this.time-u.lastDamage > 5) {
        const healing = homeDistance < 11 ? u.maxHp * 0.085 : u.maxHp * 0.014;
        this._heal(null,u,healing*dt,'#8ce3b6',true);
      }
      if (u.queuedCast) {
        if (this.time > u.queuedCast.expires) u.queuedCast = null;
        else {
          const q = u.queuedCast;
          const result = this.cast(u.id,q.index,q.target,true);
          if (result.ok || /respawn|already alive|not be found/.test(result.message)) u.queuedCast = null;
        }
      }
      if (this.has(u,'stun')) return;
      u.decisionTimer -= dt;
      if (u.decisionTimer <= 0) {
        u.decisionTimer = 0.38 + this.random()*0.15;
        this._autoCast(u);
      }
      if (!u.alive) return;
      const c = WG.CLASSES[u.classIndex];
      const enemy = this._selectEnemy(u);
      const goal = this._goal(u);
      const range = c.range || 3.5;
      const enemyDistance = enemy ? distance(u,enemy) : Infinity;
      const taunted = this.status(u,'taunt');
      const goalIsEnemy = goal && goal.id && goal.team !== u.team;
      let movementGoal = goal, stop = 0.8;
      const base=this.battleground==='arathi'?this.getBase(u.baseId):null;
      const runner = this.isCarrier(u) || (u.order === 'capture' && (this.battleground!=='arathi'||!base||distance(u,base)>8)) || u.order === 'move' || u.order === 'retreat' || !!u.queuedCast;
      if (taunted && enemy) { movementGoal = enemy; stop = range * 0.8; }
      else if (goalIsEnemy && this.flags[u.team].carrier === goal.id) { movementGoal = goal; stop = range * 0.8; }
      else if (!runner && u.order !== 'hold' && enemy && enemyDistance < (u.order === 'defend' ? 17 : 19)) {
        // Healers continue following a runner while their damage allies engage.
        if (!HEALERS.includes(u.classId)) {
          movementGoal = enemy;
          stop = Math.max(2.5,range*0.8);
        }
      } else if (goalIsEnemy) stop = range*0.8;
      if (u.queuedCast) {
        const s = c.spells[u.queuedCast.index];
        stop = Math.max(1,(s.range||2.8)*0.88);
      }
      this._move(u,movementGoal,dt,stop);
      if (enemy && enemyDistance <= range + 0.7 && u.attackTimer <= 0 && u.castLock <= 0.3 && !this.has(u,'stealth')) {
        u.attackTimer = 1.35 + this.random()*0.2;
        u.lastAttack = this.time;
        u.facing = Math.atan2(enemy.z-u.z,enemy.x-u.x);
        this.effect(range > 6 ? 'projectile' : 'slash',u,enemy,{color:c.color,life:range>6?0.25:0.3,radius:1});
        this._damage(u,enemy,c.attack||15,c.color);
      }
      // A retreat remains under player control, but normal AI may rejoin after healing.
      if (u.team === 1 && u.hp/u.maxHp < 0.14 && !this.isCarrier(u) && u.order !== 'retreat') { u.previousOrder=u.order; u.order='retreat'; }
      if (u.team === 1 && u.order === 'retreat' && u.hp/u.maxHp > 0.86) u.order=u.previousOrder||u.defaultOrder;
    }
    update(dt) {
      if (!Number.isFinite(dt) || dt <= 0 || this.mode !== 'running') return;
      // Substeps make tests, low-frame-rate browsers, and regular animation agree.
      let remaining = Math.min(dt,0.25);
      while (remaining > 0.00001 && this.mode === 'running') {
        const step = Math.min(remaining,0.05);
        remaining -= step;
        this.time += step;
        this.remaining = Math.max(0,600-this.time);
        // Alternate iteration order to avoid granting one side a permanent first strike.
        const list = Math.floor(this.time*10)%2 ? this.units : [...this.units].reverse();
        for (const u of list) this._updateUnit(u,step);
        // Soft separation avoids permanent overlapping without creating impassable walls.
        for (let i=0;i<this.units.length;i++) {
          const a=this.units[i]; if (!a.alive) continue;
          for(let j=i+1;j<this.units.length;j++) {
            const b=this.units[j]; if(!b.alive) continue;
            const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz),min=1.5;
            if(d<min&&d>0.001) {
              const force=(min-d)*Math.min(0.2,step*3);
              if(!this.has(a,'root')&&!this.has(a,'stun')) {a.x-=dx/d*force; a.z-=dz/d*force;}
              if(!this.has(b,'root')&&!this.has(b,'stun')) {b.x+=dx/d*force; b.z+=dz/d*force;}
            }
          }
          a.x=clamp(a.x,-52,52); a.z=clamp(a.z,-28,28);
        }
        if(this.battleground==='arathi')this._updateBases(step);else this._updateFlags(step);
        this.effects.forEach(e=>e.life-=step);
        this.effects=this.effects.filter(e=>e.life>0);
        if(this.remaining<=0) this._finish(this.scores[0]===this.scores[1]?null:this.scores[0]>this.scores[1]?0:1);
      }
    }
    getStats() {
      return [0,1].map(team=>this.units.filter(u=>u.team===team).reduce((sum,u)=>({team,kills:sum.kills+u.kills,deaths:sum.deaths+u.deaths,damage:sum.damage+u.damage,healing:sum.healing+u.healing,captures:this.scores[team]}),{team,kills:0,deaths:0,damage:0,healing:0,captures:this.scores[team]}));
    }
  }
  WG.BASE_LAYOUT = BASE_LAYOUT.map(b=>({...b}));
  WG.Game = Game;
})(typeof window !== 'undefined' ? window : globalThis);
