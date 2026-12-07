// Original fan-game combat tuning. Rendering and input are deliberately independent.
const TAU = Math.PI * 2;
const ARENA_RADIUS = 11.5;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ok = () => ({ ok: true });
const fail = reason => ({ ok: false, reason });

const ability = (id, name, actor, element, cost, cooldown, castTime, power, description, extra = {}) =>
  ({ id, name, actor, element, cost, cooldown, castTime, power, description, ...extra });

export const ABILITIES = Object.freeze({
  demonFang: ability('demonFang', 'Demon Fang', 'lloyd', 'physical', 10, 3.5, .15, 550, 'A blade of force cuts across the arena.', { breakPower: 9 }),
  swordRain: ability('swordRain', 'Sword Rain', 'lloyd', 'physical', 22, 7, .55, 1280, 'Rush the enemy with a flurry of twin-sword strikes.', { breakPower: 20, melee: true, hits: 5 }),
  tigerBlade: ability('tigerBlade', 'Tiger Blade', 'lloyd', 'physical', 18, 5.5, .25, 880, 'A rising slash that heavily breaks the enemy stance.', { breakPower: 23, melee: true, hits: 2 }),
  fireBall: ability('fireBall', 'Fire Ball', 'genis', 'fire', 12, 4, .8, 710, 'Three blazing sparks converge on Mithos.', { breakPower: 9, hits: 3 }),
  aquaEdge: ability('aquaEdge', 'Aqua Edge', 'genis', 'water', 12, 4.5, .8, 680, 'Spinning blades of water strike from below.', { breakPower: 10 }),
  windBlade: ability('windBlade', 'Wind Blade', 'genis', 'wind', 12, 4, .7, 650, 'A swift crescent of wind cuts through the air.', { breakPower: 10 }),
  stoneBlast: ability('stoneBlast', 'Stone Blast', 'genis', 'earth', 12, 5, .85, 770, 'A burst of stone shatters the enemy guard.', { breakPower: 15 }),
  lightning: ability('lightning', 'Lightning', 'genis', 'lightning', 14, 5, .8, 820, 'A precise bolt of lightning from above.', { breakPower: 12 }),
  icicle: ability('icicle', 'Icicle', 'genis', 'ice', 16, 5.5, 1, 930, 'Frozen spears bloom beneath the target.', { breakPower: 15 }),
  eruption: ability('eruption', 'Eruption', 'genis', 'fire', 27, 8.5, 1.7, 1520, 'A volcanic pillar erupts beneath Mithos.', { breakPower: 21, hits: 4 }),
  airThrust: ability('airThrust', 'Air Thrust', 'genis', 'wind', 23, 7, 1.4, 1260, 'A spiral of cutting wind strikes repeatedly.', { breakPower: 17, hits: 4 }),
  stalagmite: ability('stalagmite', 'Stalagmite', 'genis', 'earth', 25, 8, 1.6, 1450, 'Towering stone spikes break the enemy stance.', { breakPower: 25 }),
  thunderBlade: ability('thunderBlade', 'Thunder Blade', 'genis', 'lightning', 30, 9, 1.8, 1720, 'A colossal electric blade falls from the heavens.', { breakPower: 26 }),
  cyclone: ability('cyclone', 'Cyclone', 'genis', 'wind', 39, 13, 2.2, 2250, 'Summon a violent vortex around the target.', { breakPower: 28, hits: 6 }),
  indignation: ability('indignation', 'Indignation', 'genis', 'lightning', 58, 23, 3.2, 3850, 'Channel a devastating storm. A long cast rewards good timing.', { breakPower: 40, hits: 3 }),
  ringWhirlwind: ability('ringWhirlwind', 'Ring Whirlwind', 'colette', 'physical', 14, 4.8, .3, 820, 'A returning chakram carves a brilliant arc.', { breakPower: 12 }),
  angelFeathers: ability('angelFeathers', 'Angel Feathers', 'colette', 'light', 25, 8, 1.2, 1420, 'Glowing feathers home in on the enemy.', { breakPower: 19, hits: 4 }),
  holySong: ability('holySong', 'Holy Song', 'colette', 'light', 32, 24, 1.5, 0, 'For 16 seconds, the whole party deals 15% more damage and takes 15% less.', { buff: true }),
  firstAid: ability('firstAid', 'First Aid', 'raine', 'heal', 16, 5, 1, 1350, 'Restore HP to the ally who needs it most.', { healing: true }),
  revitalize: ability('revitalize', 'Revitalize', 'raine', 'heal', 42, 14, 2, 1750, 'A healing circle restores HP to every conscious ally.', { healing: true, group: true }),
  resurrection: ability('resurrection', 'Resurrection', 'raine', 'heal', 45, 19, 2.4, 0, 'Return one fallen ally to battle at 45% HP.', { revive: true }),
});

export const HEROES = Object.freeze([
  { id: 'lloyd', name: 'Lloyd', role: 'Twin swords', color: '#ff7768', maxHp: 7200, maxTp: 150, abilities: ['demonFang', 'swordRain', 'tigerBlade'], description: 'Close the distance, chain sword artes, and break Mithos’s stance.' },
  { id: 'genis', name: 'Genis', role: 'Elemental mage', color: '#6fcfff', maxHp: 5000, maxTp: 220, abilities: ['fireBall', 'thunderBlade', 'indignation'], description: 'Twelve elemental artes. Protect his long casts for spectacular damage.' },
  { id: 'colette', name: 'Colette', role: 'Angelic support', color: '#f9d68a', maxHp: 5800, maxTp: 185, abilities: ['ringWhirlwind', 'angelFeathers', 'holySong'], description: 'Ranged chakrams, angelic attacks, and a song that strengthens everyone.' },
  { id: 'raine', name: 'Raine', role: 'Healer', color: '#c2a9ff', maxHp: 5300, maxTp: 245, abilities: ['firstAid', 'revitalize', 'resurrection'], description: 'Keep the party standing with single-target healing, group healing, and revival.' },
]);

const DIFFICULTIES = {
  story: { hp: 150000, damage: .6, tempo: 1.14, telegraph: 1.2, regen: 1.25, evade: .95 },
  normal: { hp: 285000, damage: 1, tempo: 1, telegraph: 1, regen: 1, evade: .78 },
  hard: { hp: 375000, damage: 1.32, tempo: .85, telegraph: .87, regen: .9, evade: .7 },
};
const SPAWNS = [{ x: -2.3, z: 3.8 }, { x: -4.5, z: 7 }, { x: 3.8, z: 4.6 }, { x: 5.1, z: 7.4 }];
const PHASES = ['The Hero of the Ancient War', 'Cruxis Ascendant', 'The Last Seraph'];

function initialState(difficulty, tactic = 'balanced') {
  const tuning = DIFFICULTIES[difficulty] || DIFFICULTIES.normal;
  return {
    status: 'ready', time: 0, selected: 0, difficulty, tactic,
    party: HEROES.map((h, i) => ({ ...h, abilities: [...h.abilities], hp: h.maxHp, tp: h.maxTp, ...SPAWNS[i], facing: Math.PI,
      alive: true, moving: false, guarding: false, attacking: 0, cast: null, cooldowns: {}, invulnerable: 0, hurt: 0,
      slow: 0, _aiWait: i * .3 + .25, _attackIntent: 0, _evadeTarget: null, _lastX: SPAWNS[i].x, _lastZ: SPAWNS[i].z })),
    boss: { id: 'mithos', name: 'Mithos', hp: tuning.hp, maxHp: tuning.hp, x: 0, z: -3.5, facing: 0,
      phase: 1, phaseName: PHASES[0], cast: null, stagger: 0, staggered: 0, hurt: 0, attacking: 0, alive: true },
    hazards: [], combo: 0, bestCombo: 0, unison: 0, buff: 0, itemCooldown: 0,
    items: { apple: 5, orange: 4, life: 3 },
    stats: { damageDealt: 0, damageTaken: 0, casts: 0, dodges: 0, heals: 0, interruptions: 0 },
    message: 'Four hearts. One impossible battle.',
  };
}

/** Point collision uses the same circle, centered line, and annulus geometry as scene.js. */
export function isInsideHazard(h, x, z, padding = .28) {
  const dx = x - h.x, dz = z - h.z;
  if (h.type === 'line') {
    const along = dx * Math.sin(h.angle || 0) + dz * Math.cos(h.angle || 0);
    const across = dx * Math.cos(h.angle || 0) - dz * Math.sin(h.angle || 0);
    return Math.abs(along) <= (h.length || 20) / 2 + padding && Math.abs(across) <= (h.width || 2) / 2 + padding;
  }
  const d = Math.hypot(dx, dz);
  if (h.type === 'ring') return d <= h.radius + padding && d >= Math.max(0, h.innerRadius - padding);
  return d <= h.radius + padding;
}

export function createGame(options = {}) {
  let difficulty = DIFFICULTIES[options.difficulty] ? options.difficulty : 'normal';
  const state = initialState(difficulty);
  let events = [], input = { x: 0, z: 0, guard: false };
  let seed = (options.seed ?? 42) >>> 0;
  let bossTimer = 4.2, bossAttackIndex = 0, hazardId = 0, comboTimer = 0;
  let tuning = DIFFICULTIES[difficulty];
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const emit = event => { events.push(event); if (events.length > 240) events.splice(0, events.length - 240); };
  const message = (text, event = true) => { state.message = text; if (event) emit({ type: 'log', text }); };
  const playing = () => state.status === 'playing';
  const active = () => state.party[state.selected];
  const liveParty = () => state.party.filter(h => h.alive);
  const lowest = () => liveParty().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  const canAct = hero => !hero.alive ? fail(`${hero.name} is down. Use a Life Bottle or Resurrection.`)
    : hero.cast ? fail(`${hero.name} is already casting ${hero.cast.name}.`) : ok();
  function bound(hero) {
    const d = Math.hypot(hero.x, hero.z);
    if (d > ARENA_RADIUS) { hero.x *= ARENA_RADIUS / d; hero.z *= ARENA_RADIUS / d; }
  }
  function faceBoss(hero) { hero.facing = Math.atan2(state.boss.x - hero.x, state.boss.z - hero.z); }
  function moveToward(hero, x, z, dt, speed = 4.2, stop = .1) {
    const dx = x - hero.x, dz = z - hero.z, d = Math.hypot(dx, dz);
    if (d <= stop) return;
    const travel = Math.min(d - stop, speed * dt * (hero.slow > 0 ? .5 : 1));
    hero.x += dx / d * travel; hero.z += dz / d * travel;
    hero.facing = Math.atan2(dx, dz); hero.moving = true;
    bound(hero);
  }
  function finish(status) {
    state.status = status;
    state.hazards.length = 0;
    state.boss.cast = null;
    state.party.forEach(h => { h.cast = null; h._attackIntent = 0; h.moving = false; h.guarding = false; });
    input = { x: 0, z: 0, guard: false };
    message(status === 'victory' ? 'Together, you changed the ending.' : 'Even heroes fall. Regroup, and try again.', false);
    emit({ type: status, text: state.message, name: status === 'victory' ? 'Victory' : 'Party defeated' });
  }
  function staggerBoss() {
    const boss = state.boss;
    if (boss.staggered > 0 || !boss.alive) return;
    const interrupted = !!boss.cast;
    boss.stagger = 0; boss.staggered = 3.4; boss.cast = null;
    state.hazards.length = 0; bossTimer = 2;
    if (interrupted) state.stats.interruptions++;
    emit({ type: 'stagger', actor: 'mithos', x: boss.x, z: boss.z, name: interrupted ? 'Cast interrupted!' : 'Guard broken!', text: 'Mithos is staggered. Deal 40% more damage!' });
    message(interrupted ? 'Cast interrupted! Unleash your strongest artes.' : 'Guard broken! Mithos takes 40% more damage.', false);
  }
  function phaseCheck() {
    const boss = state.boss;
    if (!boss.alive) return;
    const ratio = boss.hp / boss.maxHp;
    const phase = ratio <= .3 ? 3 : ratio <= .65 ? 2 : 1;
    if (phase <= boss.phase) return;
    boss.phase = phase; boss.phaseName = PHASES[phase - 1];
    state.combo = 0; comboTimer = 0;
    boss.stagger = 0; boss.staggered = 0; boss.cast = null; bossTimer = 2.8;
    state.hazards.length = 0;
    emit({ type: 'phase', actor: 'mithos', name: boss.phaseName, amount: phase, x: boss.x, z: boss.z,
      text: phase === 2 ? 'His wings awaken. Watch for rings of light.' : 'The final stand. Break his cast before Indignation lands.' });
    message(phase === 2 ? 'Phase II — Ray leaves a safe space close to Mithos.' : 'Phase III — Indignation is coming. Dodge or break his stance.', false);
  }
  function hurtBoss(amount, actor, element = 'physical', breakPower = 5, hits = 1, name = 'Attack') {
    const boss = state.boss;
    if (!boss.alive || !playing()) return;
    const multiplier = (state.buff > 0 ? 1.15 : 1) * (boss.staggered > 0 ? 1.4 : 1);
    const damage = Math.min(boss.hp, Math.round(amount * multiplier * (.95 + random() * .1)));
    boss.hp = Math.max(0, boss.hp - damage); boss.hurt = .19;
    state.stats.damageDealt += damage;
    state.combo += hits; state.bestCombo = Math.max(state.bestCombo, state.combo); comboTimer = 3.5;
    state.unison = Math.min(100, state.unison + .6 + damage * .00012 + (hits - 1) * .12);
    emit({ type: 'damage', actor, target: 'mithos', x: boss.x, z: boss.z, amount: damage, name, element });
    if (boss.hp <= 0) { boss.alive = false; finish('victory'); return; }
    if (boss.staggered <= 0) { boss.stagger = Math.min(100, boss.stagger + breakPower * .35); if (boss.stagger >= 100) staggerBoss(); }
    phaseCheck();
  }
  function heal(hero, amount, actor = 'raine', name = 'Heal') {
    if (!hero?.alive) return;
    const value = Math.min(hero.maxHp - hero.hp, Math.round(amount));
    if (value <= 0) return;
    hero.hp += value; state.stats.heals += value;
    emit({ type: 'heal', actor, target: hero.id, x: hero.x, z: hero.z, amount: value, element: 'heal', name });
  }
  function revive(hero, fraction, actor, name) {
    if (!hero || hero.alive) return false;
    hero.alive = true; hero.hp = Math.round(hero.maxHp * fraction); hero.invulnerable = 2.5;
    hero.hurt = 0; hero.cast = null; hero._aiWait = .4;
    emit({ type: 'heal', actor, target: hero.id, x: hero.x, z: hero.z, amount: hero.hp, element: 'heal', name });
    message(`${hero.name} is back in the battle!`);
    return true;
  }
  function hurtHero(hero, amount, hazard) {
    if (!hero.alive || hero.invulnerable > 0) return;
    const defending = hero.guarding ? .42 : 1;
    const value = Math.min(hero.hp, Math.round(amount * tuning.damage * defending * (state.buff > 0 ? .85 : 1)));
    hero.hp = Math.max(0, hero.hp - value); hero.hurt = .4; hero.invulnerable = .28;
    state.stats.damageTaken += value; state.unison = Math.min(100, state.unison + 1.4);
    if (value > 0 && hero === active() && !hero.guarding) { state.combo = 0; comboTimer = 0; }
    emit({ type: 'damage', actor: 'mithos', target: hero.id, x: hero.x, z: hero.z, amount: value, element: hazard.element || 'light', name: hero.guarding ? 'Guarded' : hazard.label });
    if (hazard.bind && !hero.guarding) hero.slow = 2;
    if (hero.cast && value > 500 && !hero.guarding) {
      const a = ABILITIES[hero.cast.id];
      hero.tp = Math.min(hero.maxTp, hero.tp + a.cost * .4); hero.cast = null;
      emit({ type: 'log', actor: hero.id, text: `${hero.name}’s cast was interrupted.` });
    }
    if (hero.hp <= 0) {
      hero.alive = false; hero.cast = null; hero._attackIntent = 0; hero.guarding = false; hero.moving = false;
      message(`${hero.name} is down! Use a Life Bottle or command Resurrection.`);
      if (!liveParty().length) { finish('defeat'); return; }
      if (active() === hero) { state.selected = state.party.findIndex(h => h.alive); input = { x: 0, z: 0, guard: false }; }
    }
  }
  function resolveAbility(hero, a) {
    const boss = state.boss;
    if (!hero.alive || !playing()) return;
    if (a.revive) {
      const target = state.party.find(h => !h.alive);
      if (target) revive(target, .45, hero.id, a.name);
      return;
    }
    if (a.healing) {
      const targets = a.group ? liveParty() : [lowest()];
      targets.forEach(h => heal(h, a.power, hero.id, a.name));
      return;
    }
    if (a.buff) {
      state.buff = 16;
      emit({ type: 'impact', actor: hero.id, target: hero.id, x: hero.x, z: hero.z, toX: hero.x, toZ: hero.z, element: 'light', name: a.name });
      message('Holy Song — the party’s attack and defense are strengthened.');
      return;
    }
    if (a.melee) {
      const dx = hero.x - boss.x, dz = hero.z - boss.z, d = Math.hypot(dx, dz) || 1;
      if (d > 2.6) { hero.x = boss.x + dx / d * 2.5; hero.z = boss.z + dz / d * 2.5; bound(hero); }
      hero.attacking = .65; hero.invulnerable = Math.max(hero.invulnerable, .22);
    }
    faceBoss(hero);
    emit({ type: 'impact', actor: hero.id, target: 'mithos', x: hero.x, z: hero.z, toX: boss.x, toZ: boss.z, element: a.element, name: a.name });
    hurtBoss(a.power, hero.id, a.element, a.breakPower || 12, a.hits || 1, a.name);
  }
  function beginAbility(hero, a, isAI = false) {
    if (!playing()) return fail('Begin or resume the battle first.');
    const ready = canAct(hero); if (!ready.ok) return ready;
    if ((hero.cooldowns[a.id] || 0) > .01) return fail(`${a.name} is cooling down (${Math.ceil(hero.cooldowns[a.id])}s).`);
    if (hero.tp < a.cost) return fail(`${hero.name} needs ${a.cost} TP for ${a.name}. Use an Orange Gel.`);
    if (a.revive && state.party.every(h => h.alive)) return fail('Everyone is standing. Save Resurrection for a fallen ally.');
    if (a.healing && liveParty().every(h => h.hp >= h.maxHp - 1)) return fail('Everyone has full HP.');
    hero.tp -= a.cost; hero.cooldowns[a.id] = a.cooldown; hero._attackIntent = 0; hero.guarding = false; hero._evadeTarget = null;
    hero.cast = { id: a.id, name: a.name, remaining: a.castTime, duration: a.castTime, element: a.element };
    faceBoss(hero); state.stats.casts++;
    const target = a.healing ? lowest() : a.revive ? state.party.find(h => !h.alive) : state.boss;
    emit({ type: 'cast', actor: hero.id, target: target?.id, x: hero.x, z: hero.z, toX: target?.x, toZ: target?.z, element: a.element, name: a.name });
    if (!isAI) message(`${hero.name} — ${a.name}`, false);
    return ok();
  }
  function strike(hero) {
    if (!hero.alive || hero.cast || hero.cooldowns.attack > 0 || !state.boss.alive) return false;
    const base = { lloyd: 300, genis: 145, colette: 215, raine: 105 }[hero.id];
    hero.cooldowns.attack = { lloyd: .68, genis: 1.05, colette: .9, raine: 1.1 }[hero.id];
    hero.attacking = .38; hero._attackIntent = 0;
    hero.tp = Math.min(hero.maxTp, hero.tp + (hero.id === 'lloyd' ? 3 : 1.2));
    faceBoss(hero);
    const element = hero.id === 'raine' ? 'light' : hero.id === 'genis' ? 'water' : 'physical';
    emit({ type: 'attack', actor: hero.id, target: 'mithos', x: hero.x, z: hero.z, toX: state.boss.x, toZ: state.boss.z, name: hero.id === 'lloyd' ? 'Twin Slash' : 'Attack', element });
    hurtBoss(base, hero.id, element, hero.id === 'lloyd' ? 3 : 2, hero.id === 'lloyd' ? 2 : 1, 'Attack');
    return true;
  }
  function hazard(data) {
    const duration = data.duration * tuning.telegraph;
    const h = { id: ++hazardId, type: 'circle', x: 0, z: 0, radius: 2.4, innerRadius: 0, angle: 0, length: 22, width: 2.1,
      label: 'Holy Lance', element: 'light', damage: 1000, ...data, duration, remaining: duration };
    state.hazards.push(h);
    return h;
  }
  function beginBossAttack() {
    const boss = state.boss, living = liveParty();
    if (!living.length || !boss.alive) return;
    const target = active().alive ? active() : living[0];
    const patterns = boss.phase === 1 ? ['lance', 'sword', 'judgment', 'burst']
      : boss.phase === 2 ? ['ray', 'binds', 'cross', 'judgment', 'burst'] : ['indignation', 'judgment', 'cross', 'ray', 'binds'];
    const pattern = patterns[bossAttackIndex++ % patterns.length];
    const angle = Math.atan2(target.x - boss.x, target.z - boss.z);
    let name = 'Holy Lance';
    if (pattern === 'lance') {
      hazard({ x: target.x, z: target.z, radius: 2.65, duration: 1.9, damage: 1150, label: name });
      const other = living.find(h => h !== target && h.id !== 'lloyd');
      if (other) hazard({ x: other.x, z: other.z, radius: 2.1, duration: 2.25, damage: 900, label: name });
    } else if (pattern === 'sword' || pattern === 'cross') {
      name = 'Prism Sword';
      const centerX = boss.x + Math.sin(angle) * 4.5, centerZ = boss.z + Math.cos(angle) * 4.5;
      hazard({ type: 'line', x: centerX, z: centerZ, angle, length: 24, width: 2.35, duration: 2, damage: 1200, label: name });
      if (pattern === 'cross') hazard({ type: 'line', x: centerX, z: centerZ, angle: angle + Math.PI / 2, length: 24, width: 2.1, duration: 2.4, damage: 1000, label: name });
    } else if (pattern === 'judgment') {
      name = 'Judgment';
      const targets = living.slice().sort(() => random() - .5).slice(0, boss.phase === 1 ? 3 : 4);
      targets.forEach((h, i) => hazard({ x: h.x, z: h.z, radius: boss.phase === 3 ? 2.7 : 2.3, duration: 2 + i * .13, damage: 1100 + boss.phase * 75, label: name }));
    } else if (pattern === 'ray') {
      name = 'Ray';
      hazard({ type: 'ring', x: boss.x, z: boss.z, radius: 9.6, innerRadius: 3.7, duration: 2.7, damage: 1450, label: name });
      message('Ray — move inside the ring or beyond its outer edge.', false);
    } else if (pattern === 'binds') {
      name = 'Holy Binds';
      living.forEach(h => hazard({ x: h.x, z: h.z, radius: 2, duration: 2.1, damage: 950, label: name, bind: true }));
    } else if (pattern === 'burst') {
      name = 'Seraphic Burst';
      hazard({ x: boss.x, z: boss.z, radius: 4.1, duration: 1.7, damage: 1250, label: name });
      message('Close-range burst — give Mithos some space.', false);
    } else if (pattern === 'indignation') {
      name = 'Indignation';
      hazard({ x: target.x, z: target.z, radius: 5.5, duration: 3.15, damage: 2350, element: 'lightning', label: name });
      const other = living.find(h => distance(h, target) > 5);
      if (other) hazard({ x: other.x, z: other.z, radius: 2.8, duration: 3.15, damage: 1400, element: 'lightning', label: name });
      message('Indignation! Leave the circle or break his stance.', false);
    }
    boss.cast = { name, remaining: Math.max(...state.hazards.map(h => h.remaining)), duration: Math.max(...state.hazards.map(h => h.duration)) };
    boss.attacking = .7;
    emit({ type: 'cast', actor: 'mithos', target: target.id, x: boss.x, z: boss.z, toX: target.x, toZ: target.z, element: pattern === 'indignation' ? 'lightning' : 'light', name });
    bossTimer = (boss.phase === 1 ? 5.9 : boss.phase === 2 ? 5.15 : 4.55) * tuning.tempo;
  }
  function chooseEscape(hero) {
    let best = null, bestScore = Infinity;
    for (let r = 2.8; r <= 5.6; r += 1.4) for (let n = 0; n < 16; n++) {
      const a = n / 16 * TAU;
      const x = hero.x + Math.sin(a) * r, z = hero.z + Math.cos(a) * r;
      if (Math.hypot(x, z) > ARENA_RADIUS - .3) continue;
      const danger = state.hazards.reduce((sum, h) => sum + (isInsideHazard(h, x, z, .65) ? 50 : 0), 0);
      const bossDistance = Math.hypot(x - state.boss.x, z - state.boss.z);
      const score = danger + r * .8 + Math.abs(bossDistance - (hero.id === 'lloyd' ? 3.2 : 6.5)) * .15;
      if (score < bestScore) { best = { x, z, time: 1.9 }; bestScore = score; }
    }
    return best;
  }
  function aiDecision(hero, dt) {
    if (!hero.alive) return;
    hero.guarding = false;
    const imminent = state.hazards.some(h => h.remaining < 1.5 && isInsideHazard(h, hero.x, hero.z, .45));
    if (hero._evadeTarget) {
      hero._evadeTarget.time -= dt;
      if (hero.cast) return;
      moveToward(hero, hero._evadeTarget.x, hero._evadeTarget.z, dt, 5.1);
      if (hero._evadeTarget.time <= 0 || distance(hero, hero._evadeTarget) < .2) hero._evadeTarget = null;
      return;
    }
    hero._aiWait -= dt;
    if (hero._aiWait > 0) return;
    if (imminent && random() < tuning.evade) {
      if (hero.cast && hero.cast.remaining > .6) {
        const a = ABILITIES[hero.cast.id]; hero.tp = Math.min(hero.maxTp, hero.tp + a.cost * .5); hero.cast = null;
      }
      if (!hero.cast) { hero._evadeTarget = chooseEscape(hero); hero._aiWait = .2; return; }
    }
    if (hero.cast) return;
    const canCast = id => (hero.cooldowns[id] || 0) <= 0 && hero.tp >= ABILITIES[id].cost;
    const castAI = id => { const result = beginAbility(hero, ABILITIES[id], true); if (result.ok) hero._aiWait = ABILITIES[id].castTime + (state.tactic === 'aggressive' ? .5 : 1.05); return result.ok; };
    if (hero.id === 'raine') {
      const injured = liveParty().filter(h => h.hp / h.maxHp < .72);
      if (state.party.some(h => !h.alive) && canCast('resurrection') && castAI('resurrection')) return;
      if ((injured.length > 1 || lowest()?.hp / lowest()?.maxHp < .34) && canCast('revitalize') && castAI('revitalize')) return;
      if (lowest()?.hp / lowest()?.maxHp < (state.tactic === 'defensive' ? .9 : .79) && canCast('firstAid') && castAI('firstAid')) return;
    } else if (hero.id === 'genis') {
      if (state.boss.staggered > 1 && canCast('indignation') && castAI('indignation')) return;
      if (state.tactic !== 'defensive' || hero.tp > 65) {
        if (canCast('thunderBlade') && castAI('thunderBlade')) return;
        if (canCast('eruption') && random() < .55 && castAI('eruption')) return;
        if (canCast('fireBall') && castAI('fireBall')) return;
      }
    } else if (hero.id === 'colette') {
      if (state.buff <= 0 && hero.tp > 65 && canCast('holySong') && castAI('holySong')) return;
      if (canCast('angelFeathers') && castAI('angelFeathers')) return;
      if (canCast('ringWhirlwind') && castAI('ringWhirlwind')) return;
    } else if (hero.id === 'lloyd') {
      if (state.boss.cast && canCast('tigerBlade') && castAI('tigerBlade')) return;
      if (canCast('swordRain') && castAI('swordRain')) return;
      if (distance(hero, state.boss) > 5 && canCast('demonFang') && castAI('demonFang')) return;
    }
    if (state.tactic === 'defensive' && hero.hp < hero.maxHp * .35 && imminent) { hero.guarding = true; hero._aiWait = .12; return; }
    if (hero.id === 'lloyd' && distance(hero, state.boss) > 2.8) { hero._attackIntent = 3; return; }
    strike(hero);
    hero._aiWait = .12;
  }

  const api = {
    state,
    start() {
      if (state.status !== 'ready') return fail('The battle has already started.');
      state.status = 'playing'; message('Watch the golden telegraphs. Move, dodge, or guard before they land.', false);
      emit({ type: 'start', name: 'Battle start', text: 'Stand together.' }); return ok();
    },
    restart(nextDifficulty = difficulty) {
      if (DIFFICULTIES[nextDifficulty]) difficulty = nextDifficulty;
      tuning = DIFFICULTIES[difficulty];
      Object.assign(state, initialState(difficulty, state.tactic));
      events = []; input = { x: 0, z: 0, guard: false }; bossTimer = 4.2; bossAttackIndex = 0; hazardId = 0; comboTimer = 0;
      seed = (options.seed ?? 42) >>> 0;
      return ok();
    },
    setPaused(paused) {
      if (paused && state.status === 'playing') { state.status = 'paused'; input = { x: 0, z: 0, guard: false }; state.party.forEach(h => { h.moving = false; h.guarding = false; }); }
      else if (!paused && state.status === 'paused') state.status = 'playing';
      else return fail('Pause is available during battle.');
      return ok();
    },
    selectHero(indexOrId) {
      const index = typeof indexOrId === 'string' ? state.party.findIndex(h => h.id === indexOrId) : indexOrId;
      if (!Number.isInteger(index) || index < 0 || index > 3) return fail('Choose one of the four heroes.');
      active().guarding = false; active()._attackIntent = 0;
      state.selected = index; input = { x: 0, z: 0, guard: false };
      const hero = active(); hero._evadeTarget = null;
      message(`${hero.name} is under your control.`, false); return ok();
    },
    move(dx, dz, guard = false) {
      const x = Number.isFinite(dx) ? dx : 0, z = Number.isFinite(dz) ? dz : 0, d = Math.hypot(x, z);
      input = { x: d > 1 ? x / d : x, z: d > 1 ? z / d : z, guard: !!guard };
      return ok();
    },
    attack() {
      if (!playing()) return fail('Begin or resume the battle first.');
      const hero = active(), ready = canAct(hero); if (!ready.ok) return ready;
      if ((hero.cooldowns.attack || 0) > .01) return fail('Your next attack is almost ready.');
      hero.guarding = false;
      if (hero.id === 'lloyd' && distance(hero, state.boss) > 2.8) { hero._attackIntent = 3; return ok(); }
      strike(hero); return ok();
    },
    cast(id) {
      const a = ABILITIES[id]; if (!a) return fail('That arte is not in the spellbook.');
      return beginAbility(state.party.find(h => h.id === a.actor), a);
    },
    dodge() {
      if (!playing()) return fail('Begin or resume the battle first.');
      const hero = active(); if (!hero.alive) return fail(`${hero.name} is down.`);
      if ((hero.cooldowns.dodge || 0) > 0) return fail('Dodge is recharging.');
      if (hero.cast) {
        const a = ABILITIES[hero.cast.id]; hero.tp = Math.min(hero.maxTp, hero.tp + a.cost * .5); hero.cast = null;
        message('Cast cancelled. Half its TP cost was recovered.', false);
      }
      let x = input.x, z = input.z, d = Math.hypot(x, z);
      if (d < .1) { x = hero.x - state.boss.x; z = hero.z - state.boss.z; d = Math.hypot(x, z) || 1; }
      const fromX = hero.x, fromZ = hero.z;
      hero.x += x / d * 3.6; hero.z += z / d * 3.6; bound(hero);
      hero.facing = Math.atan2(x, z); hero.invulnerable = .5; hero.cooldowns.dodge = 2.15; hero._attackIntent = 0; hero.guarding = false;
      state.stats.dodges++;
      emit({ type: 'dodge', actor: hero.id, x: fromX, z: fromZ, toX: hero.x, toZ: hero.z, element: 'wind' });
      return ok();
    },
    unison() {
      if (!playing()) return fail('Begin or resume the battle first.');
      if (state.unison < 100) return fail(`Unison is at ${Math.floor(state.unison)}%. Keep chaining attacks.`);
      if (state.party.some(h => !h.alive)) return fail('All four heroes must be standing for Unison. Revive your fallen allies.');
      state.unison = 0; state.hazards.length = 0; state.boss.cast = null; state.boss.staggered = 4.5; state.boss.stagger = 0; bossTimer = 2.2;
      for (const hero of state.party) { hero.cast = null; hero.attacking = 1.3; hero.invulnerable = 2; hero.tp = Math.min(hero.maxTp, hero.tp + 22); heal(hero, hero.maxHp * .12, hero.id, 'Unison'); }
      emit({ type: 'unison', actor: 'party', target: 'mithos', x: state.boss.x, z: state.boss.z, name: 'Fourfold Radiance', element: 'light', text: 'Four hearts. One light.' });
      hurtBoss(5600, 'party', 'light', 0, 12, 'Fourfold Radiance');
      if (playing()) message('Unison Attack — Fourfold Radiance!', false);
      return ok();
    },
    useItem(kind) {
      if (!playing()) return fail('Items are available during battle.');
      if (!(kind in state.items)) return fail('Unknown item.');
      if (state.items[kind] <= 0) return fail('You have no more of that item.');
      if (state.itemCooldown > 0) return fail('Wait a moment before using another item.');
      let hero = active();
      if (kind === 'life') {
        hero = !hero.alive ? hero : state.party.find(h => !h.alive);
        if (!hero) return fail('Everyone is standing.');
        revive(hero, .4, 'item', 'Life Bottle');
      } else {
        if (!hero.alive) return fail('Use a Life Bottle to revive this hero first.');
        if (kind === 'apple') {
          if (hero.hp >= hero.maxHp - 1) return fail(`${hero.name} already has full HP.`);
          heal(hero, hero.maxHp * .4, 'item', 'Apple Gel');
        } else {
          if (hero.tp >= hero.maxTp - 1) return fail(`${hero.name} already has full TP.`);
          const value = Math.min(hero.maxTp - hero.tp, hero.maxTp * .6); hero.tp += value;
          emit({ type: 'heal', actor: 'item', target: hero.id, x: hero.x, z: hero.z, amount: Math.round(value), name: 'Orange Gel · TP', element: 'water' });
        }
      }
      state.items[kind]--; state.itemCooldown = .8;
      return ok();
    },
    setTactic(tactic) {
      if (!['balanced', 'aggressive', 'defensive'].includes(tactic)) return fail('Choose Balanced, Aggressive, or Defensive.');
      state.tactic = tactic; message(`Party tactics: ${tactic}.`, false); return ok();
    },
    update(delta) {
      if (!playing()) return;
      const dt = clamp(Number.isFinite(delta) ? delta : 0, 0, .05);
      if (dt <= 0) return;
      state.time += dt; state.buff = Math.max(0, state.buff - dt); state.itemCooldown = Math.max(0, state.itemCooldown - dt);
      comboTimer -= dt; if (comboTimer <= 0) state.combo = 0;
      const boss = state.boss;
      boss.hurt = Math.max(0, boss.hurt - dt); boss.attacking = Math.max(0, boss.attacking - dt); boss.staggered = Math.max(0, boss.staggered - dt);
      for (const hero of state.party) {
        hero._lastX = hero.x; hero._lastZ = hero.z; hero.moving = false;
        hero.hurt = Math.max(0, hero.hurt - dt); hero.invulnerable = Math.max(0, hero.invulnerable - dt); hero.attacking = Math.max(0, hero.attacking - dt); hero.slow = Math.max(0, hero.slow - dt);
        for (const key of Object.keys(hero.cooldowns)) hero.cooldowns[key] = Math.max(0, hero.cooldowns[key] - dt);
        if (!hero.alive) continue;
        hero.tp = Math.min(hero.maxTp, hero.tp + dt * ({ lloyd: 2.2, genis: 3.25, colette: 2.7, raine: 4.1 }[hero.id]) * tuning.regen);
        if (hero.cast) {
          hero.cast.remaining -= dt;
          if (hero.cast.remaining <= 0) { const a = ABILITIES[hero.cast.id]; hero.cast = null; resolveAbility(hero, a); }
        }
        if (!playing()) return;
        if (hero === active()) {
          hero.guarding = input.guard && !hero.cast && hero.attacking <= 0;
          if (!hero.cast && (Math.abs(input.x) > .02 || Math.abs(input.z) > .02)) {
            hero._attackIntent = 0;
            const speed = hero.guarding ? 2 : hero.id === 'lloyd' ? 5.6 : 5.1;
            hero.x += input.x * dt * speed * (hero.slow > 0 ? .5 : 1); hero.z += input.z * dt * speed * (hero.slow > 0 ? .5 : 1);
            hero.facing = Math.atan2(input.x, input.z); hero.moving = true; bound(hero);
          }
        } else aiDecision(hero, dt);
        if (!playing()) return;
        if (hero._attackIntent > 0 && !hero.cast && !hero._evadeTarget) {
          hero._attackIntent -= dt;
          if (distance(hero, boss) > 2.7) moveToward(hero, boss.x, boss.z, dt, 5.6, 2.5);
          else strike(hero);
        }
        if (!hero.moving && !hero.cast && hero.alive) faceBoss(hero);
      }
      if (boss.cast) { boss.cast.remaining = Math.max(0, boss.cast.remaining - dt); if (boss.cast.remaining <= 0) boss.cast = null; }
      const expired = [];
      for (const h of state.hazards) { h.remaining -= dt; if (h.remaining <= 0) expired.push(h); }
      if (expired.length) state.hazards = state.hazards.filter(h => h.remaining > 0);
      for (const h of expired) {
        emit({ type: 'impact', actor: 'mithos', x: h.x, z: h.z, toX: h.x, toZ: h.z, name: h.label, element: h.element });
        for (const hero of state.party) { if (isInsideHazard(h, hero.x, hero.z)) hurtHero(hero, h.damage, h); if (!playing()) return; }
      }
      if (boss.staggered <= 0) {
        bossTimer -= dt;
        if (bossTimer <= 0 && !boss.cast) beginBossAttack();
        if (!boss.cast) {
          const tx = Math.sin(state.time * .15) * (boss.phase === 3 ? 3.4 : 2.2), tz = -3.8 + Math.cos(state.time * .12) * 1.1;
          moveToward(boss, tx, tz, dt, .65 + boss.phase * .18);
        }
      }
      const player = active(); boss.facing = Math.atan2(player.x - boss.x, player.z - boss.z);
      // Gently separate conscious party members so silhouettes remain readable.
      for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) {
        const h = state.party[a], other = state.party[b]; if (!h.alive || !other.alive) continue;
        const dx = h.x - other.x, dz = h.z - other.z, d = Math.hypot(dx, dz);
        if (d > .001 && d < .85) {
          const push = (.85 - d) * Math.min(1, dt * 6);
          h.x += dx / d * push; h.z += dz / d * push; other.x -= dx / d * push; other.z -= dz / d * push; bound(h); bound(other);
        }
      }
    },
    drainEvents() { const drained = events; events = []; return drained; },
  };
  return api;
}
