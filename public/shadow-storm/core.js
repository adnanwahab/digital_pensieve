// Browser-independent combat and mission simulation. Positions are in world metres.
export const ABILITIES = Object.freeze({
  rasengan: { id: 'rasengan', name: 'Rasengan', key: '1', cost: 24, cooldown: 3.2, description: 'Dash into your target with a spiralling chakra strike.' },
  clones: { id: 'clones', name: 'Shadow clones', key: '2', cost: 40, cooldown: 12, description: 'Summon a thousand shadows, divided into three squads.' },
  shuriken: { id: 'shuriken', name: 'Shuriken', key: '3', cost: 5, cooldown: .55, description: 'Throw a homing fan of three shuriken.' },
  substitution: { id: 'substitution', name: 'Substitution', key: '4', cost: 16, cooldown: 4, description: 'Leave a log behind and evade with a burst of smoke.' },
  henge: { id: 'henge', name: 'Henge', key: '5', cost: 18, cooldown: 7, description: 'Transform into a glamorous adult kunoichi and confuse nearby enemies.' },
  fireball: { id: 'fireball', name: 'Fireball', key: '6', cost: 20, cooldown: 4.5, description: 'Launch an explosive fire technique at your target.' },
});

const ARENA_RADIUS = 51;
const TAU = Math.PI * 2;
const GROUPS = ['alpha', 'bravo', 'charlie'];
const ORDERS = new Set(['follow', 'attack', 'defend', 'flank', 'scatter', 'henge', 'substitution']);
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const alive = (enemy) => enemy.hp > 0;
const controlSlot = value => String(value ?? '').toLowerCase().match(/^(?:group\s*)?([1-9])$/)?.[1] ?? null;

export class Game {
  constructor() {
    this.onEvent = () => {};
    this.reset();
  }

  reset() {
    this.running = false;
    this.paused = false;
    this.won = false;
    this.lost = false;
    this.time = 0;
    this._id = 0;
    this._jumpHeld = false;
    this._waveAt = 21;
    this._waveCount = 0;
    this._cloneAttackAt = 0;
    this._bossSpawned = false;
    this._bossDefeated = false;
    this._deployed = false;
    this._coordinated = false;
    this._lastHitAt = -10;
    this._endEmitted = false;
    this.player = {
      x: 0, y: 0, z: 16, yaw: Math.PI, hp: 100, maxHp: 100,
      chakra: 100, maxChakra: 100, invulnerable: 0, vy: 0,
      henge: false, hengeUntil: 0, attacking: 0, moving: false,
    };
    this.clones = [];
    this.enemies = [];
    this.projectiles = [];
    this.effects = [];
    this.scrolls = [
      { id: 'wind', name: 'Wind scroll', x: -21, z: 1, collected: false },
      { id: 'shadow', name: 'Shadow scroll', x: 20, z: -14, collected: false },
      { id: 'flame', name: 'Flame scroll', x: -5, z: -31, collected: false },
    ];
    this.cooldowns = Object.fromEntries(Object.keys(ABILITIES).map(id => [id, 0]));
    this.group = 'all';
    this.selectionScope = 'all';
    this.selectedCloneIds = new Set();
    this.controlGroups = Object.fromEntries(Array.from({ length: 9 }, (_, index) => [String(index + 1), []]));
    this.activeControlGroup = null;
    this.order = 'follow';
    this.groupOrders = { alpha: 'follow', bravo: 'follow', charlie: 'follow' };
    this.targetId = null;
    this.stats = { kills: 0, casts: 0, orders: 0, damage: 0 };
    this.quest = {
      title: 'The Thousand Shadow Trial',
      description: 'Summon your army. Recover the three stolen scrolls. Defeat the rogue captain.',
      steps: [
        { label: 'Summon 1,000 shadow clones', done: false },
        { label: 'Give your clones a squad order', done: false },
        { label: 'Recover the three scrolls · 0 / 3', done: false },
        { label: 'Defeat the rogue captain', done: false },
      ],
      progress: 0, total: 4,
    };
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5;
      this.spawnEnemy(Math.sin(a) * 13, Math.cos(a) * 9 - 3);
    }
    this.targetId = this.enemies[0].id;
    return this;
  }

  start() {
    if (this.lost || this.won) this.reset();
    this.running = true;
    this.paused = false;
    this.emit('mission', 'Recover the stolen scrolls. Your shadows are waiting.');
    return this;
  }

  emit(type, message, extra = {}) {
    this.onEvent?.({ type, message, ...extra });
  }

  effect(type, x, z, radius = 2, life = .65, y = .4) {
    const effect = { id: ++this._id, type, x, y, z, radius, life, maxLife: life };
    this.effects.push(effect);
    return effect;
  }

  spawnEnemy(x, z, boss = false) {
    const enemy = {
      id: ++this._id, x, y: 0, z, yaw: 0, hp: boss ? 540 : 90,
      maxHp: boss ? 540 : 90, boss, name: boss ? 'Rogue Captain' : 'Rogue Shinobi',
      telegraph: 0, attackTimer: 1.6 + Math.random() * 2,
      hurt: 0, confused: 0, attackX: 0, attackZ: 0,
    };
    this.enemies.push(enemy);
    return enemy;
  }

  get target() {
    return this.enemies.find(enemy => enemy.id === this.targetId && alive(enemy)) || null;
  }

  nearestEnemy(origin = this.player) {
    let result = null;
    let best = Infinity;
    for (const enemy of this.enemies) {
      if (!alive(enemy)) continue;
      const d = distance(origin, enemy);
      if (d < best) { best = d; result = enemy; }
    }
    return result;
  }

  cycleTarget() {
    const targets = this.enemies.filter(alive);
    if (!targets.length) { this.targetId = null; return null; }
    const index = targets.findIndex(enemy => enemy.id === this.targetId);
    const next = targets[(index + 1) % targets.length];
    this.targetId = next.id;
    this.emit('target', `Locked on: ${next.name}`, { target: next });
    return next;
  }

  get selectedClones() {
    return this.clones.filter(clone => clone.alive && this.selectedCloneIds.has(clone.id));
  }

  selectionOrder(clones = this.selectedClones) {
    if (!clones.length) return 'follow';
    const order = clones[0].mode;
    return clones.every(clone => clone.mode === order) ? order : 'mixed';
  }

  selectClones(ids, { additive = false, toggle = false } = {}) {
    if (!this.clones.length) {
      this.emit('notice', 'Cast Shadow Clones first to deploy your army.');
      return 0;
    }
    const liveIds = new Set(this.clones.filter(clone => clone.alive).map(clone => clone.id));
    const requested = ids != null && typeof ids !== 'string' && typeof ids[Symbol.iterator] === 'function' ? ids : [];
    const selection = additive || toggle ? new Set([...this.selectedCloneIds].filter(id => liveIds.has(id))) : new Set();
    for (const id of new Set(requested)) {
      if (!Number.isInteger(id) || !liveIds.has(id)) continue;
      if (toggle && selection.has(id)) selection.delete(id);
      else selection.add(id);
    }
    this.selectedCloneIds = selection;
    this.selectionScope = 'custom';
    this.group = 'selected';
    this.activeControlGroup = null;
    this.order = this.selectionOrder();
    this.emit('selection', `${selection.size.toLocaleString()} shadow${selection.size === 1 ? '' : 's'} selected`, { count: selection.size, ids: [...selection] });
    return selection.size;
  }

  clearSelection() {
    this.selectedCloneIds = new Set();
    this.selectionScope = 'custom';
    this.group = 'selected';
    this.activeControlGroup = null;
    this.order = 'follow';
    this.emit('selection', 'Selection cleared', { count: 0, ids: [] });
    return true;
  }

  assignControlGroup(slot, { append = false } = {}) {
    const key = controlSlot(slot);
    if (!key) return false;
    const selected = this.selectedClones.map(clone => clone.id);
    if (!selected.length) {
      this.emit('notice', 'Select some shadow clones before assigning a control group.');
      return false;
    }
    const liveIds = new Set(this.clones.filter(clone => clone.alive).map(clone => clone.id));
    const previous = append ? this.controlGroups[key].filter(id => liveIds.has(id)) : [];
    this.controlGroups[key] = [...new Set([...previous, ...selected])];
    this.activeControlGroup = this.controlGroups[key].length === selected.length ? key : null;
    this.emit('assign', `Control group ${key} · ${this.controlGroups[key].length.toLocaleString()} shadows ${append ? 'saved' : 'assigned'}`, { slot: key, count: this.controlGroups[key].length, ids: [...this.controlGroups[key]], append });
    return true;
  }

  selectControlGroup(slot, { additive = false } = {}) {
    const key = controlSlot(slot);
    if (!key) return false;
    const liveIds = new Set(this.clones.filter(clone => clone.alive).map(clone => clone.id));
    const saved = this.controlGroups[key].filter(id => liveIds.has(id));
    if (!saved.length) {
      this.emit('notice', `Control group ${key} is empty. Select clones and assign the group first.`, { slot: key });
      return false;
    }
    this.controlGroups[key] = [...new Set(saved)];
    this.selectClones(saved, { additive });
    this.activeControlGroup = additive && this.selectedCloneIds.size !== saved.length ? null : key;
    this.emit('group', `Control group ${key} selected · ${saved.length.toLocaleString()} shadows`, { slot: key, count: this.selectedCloneIds.size });
    return true;
  }

  setGroup(group) {
    const slot = controlSlot(group);
    if (slot) return this.selectControlGroup(slot);
    if (group === 'selected') {
      if (!this.selectedClones.length) {
        this.emit('notice', 'Select some shadow clones first.');
        return false;
      }
      this.group = 'selected';
      this.selectionScope = 'custom';
      this.order = this.selectionOrder();
      return true;
    }
    if (group !== 'all' && !GROUPS.includes(group)) return false;
    this.group = group;
    this.selectionScope = group === 'all' ? 'all' : 'squad';
    this.activeControlGroup = null;
    const selected = this.clones.filter(clone => clone.alive && (group === 'all' || clone.group === group));
    this.selectedCloneIds = new Set(selected.map(clone => clone.id));
    this.order = selected.length ? this.selectionOrder(selected) : group === 'all' ? this.order : this.groupOrders[group];
    this.emit('group', `${group === 'all' ? 'All shadows' : `Squad ${group}`} selected`, { count: selected.length });
    return true;
  }

  setOrder(order, group = this.group) {
    const slot = controlSlot(group);
    if (!ORDERS.has(order) || (group !== 'all' && group !== 'selected' && !GROUPS.includes(group) && !slot)) return false;
    if (!this.running || this.paused || this.won || this.lost) return false;
    if (!this.clones.length) {
      this.emit('notice', 'Cast Shadow Clones first to deploy your army.');
      return false;
    }
    if (slot) {
      if (!this.selectControlGroup(slot)) return false;
      group = 'selected';
    }
    if (group === 'selected' && !this.selectedClones.length) {
      this.emit('notice', 'No shadows selected. Drag over clones or recall a control group first.');
      return false;
    }
    let count = 0;
    for (const clone of this.clones) {
      if (!clone.alive || (group === 'selected' ? !this.selectedCloneIds.has(clone.id) : group !== 'all' && clone.group !== group)) continue;
      count++;
      clone.mode = order;
      clone.henge = order === 'henge';
      clone.hidden = false;
      if (order === 'substitution') {
        const angle = clone.phase + this.time;
        const target = this.target || this.player;
        clone.x = target.x + Math.sin(angle) * (5 + clone.ring * .35);
        clone.z = target.z + Math.cos(angle) * (5 + clone.ring * .35);
        clone.substituteUntil = this.time + 1.5;
        if (count < 12) this.effect('smoke', clone.x, clone.z, 2.6);
      }
    }
    if (!count) {
      this.emit('notice', 'No shadows are available for that order.');
      return false;
    }
    for (const squad of GROUPS) if (group === 'all' || squad === group) this.groupOrders[squad] = order;
    this.order = order;
    this.stats.orders++;
    this._coordinated = true;
    if (order === 'henge') {
      for (const enemy of this.enemies) enemy.confused = 5;
      this.effect('smoke', this.player.x, this.player.z, 12, 1);
    }
    const phrases = {
      follow: 'Regroup on me', attack: 'Attack the rogues', defend: 'Defensive formation',
      flank: 'Surround and flank', scatter: 'Scatter formation', henge: 'Henge — disguise formation',
      substitution: 'Substitution — reposition',
    };
    const label = group === 'all' ? 'All shadows' : group === 'selected' ? this.activeControlGroup ? `Control group ${this.activeControlGroup}` : `${count.toLocaleString()} selected shadows` : `Squad ${group}`;
    this.emit('order', `${label} · ${phrases[order]}`, { order, group, count, slot: group === 'selected' ? this.activeControlGroup : null });
    this.updateQuest();
    return true;
  }

  summonClones() {
    if (this.clones.length) {
      for (const clone of this.clones) clone.alive = true;
      if (this.selectionScope !== 'custom') this.selectedCloneIds = new Set(this.clones.filter(clone => this.group === 'all' || clone.group === this.group).map(clone => clone.id));
      this.emit('cast', 'Shadow army restored · 1,000 clones');
      this.effect('smoke', this.player.x, this.player.z, 18, 1.2);
      return;
    }
    for (let i = 0; i < 1000; i++) {
      const phase = i * 2.399963229728653;
      const ring = Math.sqrt(i + 1);
      const radius = 2 + ring * .68;
      const group = i < 334 ? 'alpha' : i < 667 ? 'bravo' : 'charlie';
      const clone = {
        id: i, x: this.player.x + Math.sin(phase) * radius,
        y: 0, z: this.player.z + Math.cos(phase) * radius,
        yaw: this.player.yaw, group, mode: 'follow', alive: true,
        henge: false, hidden: false, phase, ring, moving: false,
        attackAt: 0, substituteUntil: 0,
      };
      this.constrain(clone);
      this.clones.push(clone);
    }
    if (this.selectionScope !== 'custom') this.selectedCloneIds = new Set(this.clones.filter(clone => this.group === 'all' || clone.group === this.group).map(clone => clone.id));
    this._deployed = true;
    this.emit('cast', 'Shadow Clone Jutsu · 1,000 shadows deployed!', { ability: 'clones' });
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU;
      this.effect('smoke', this.player.x + Math.sin(a) * 12, this.player.z + Math.cos(a) * 12, 4, 1.2);
    }
    this.updateQuest();
  }

  cast(id) {
    const ability = ABILITIES[id];
    if (!ability || !this.running || this.paused || this.won || this.lost) return false;
    if (this.cooldowns[id] > 0) {
      this.emit('notice', `${ability.name} ready in ${this.cooldowns[id].toFixed(1)}s`);
      return false;
    }
    if (this.player.chakra < ability.cost) {
      this.emit('notice', 'Chakra is recovering. Hold your ground.');
      return false;
    }
    this.player.chakra -= ability.cost;
    this.cooldowns[id] = ability.cooldown;
    this.stats.casts++;
    const p = this.player;
    const target = this.target || this.nearestEnemy();
    const angle = target ? Math.atan2(target.x - p.x, target.z - p.z) : p.yaw;
    p.yaw = angle;
    p.henge = false;
    p.hengeUntil = 0;
    if (id === 'clones') this.summonClones();
    else if (id === 'rasengan') {
      this.effect('rasengan', p.x, p.z, 2.7, .9, 1.3);
      if (target && distance(p, target) < 28) {
        const d = distance(p, target);
        const step = Math.max(0, d - 2);
        p.x += Math.sin(angle) * step;
        p.z += Math.cos(angle) * step;
        this.effect('rasengan', target.x, target.z, 5, .9, 1.2);
        for (const enemy of this.enemies) if (alive(enemy) && distance(enemy, target) < 6) this.damageEnemy(enemy, 78, 'rasengan');
      } else {
        this.projectile('rasengan', angle, 30, 78, 2.8);
      }
      p.attacking = .8;
      p.invulnerable = .8;
      this.emit('cast', 'Rasengan!', { ability: id });
    } else if (id === 'shuriken') {
      for (let i = -1; i <= 1; i++) this.projectile('shuriken', angle + i * .14, 39, 15, 1.7, target?.id);
      p.attacking = .35;
      this.emit('cast', 'Shuriken volley', { ability: id });
    } else if (id === 'substitution') {
      const oldX = p.x, oldZ = p.z;
      p.x -= Math.sin(angle) * 8;
      p.z -= Math.cos(angle) * 8;
      this.constrain(p);
      p.invulnerable = 2;
      this.effect('log', oldX, oldZ, 1.6, 3, .5);
      this.effect('smoke', oldX, oldZ, 4, 1);
      this.effect('smoke', p.x, p.z, 2, .7);
      this.emit('cast', 'Substitution · incoming attacks evaded', { ability: id });
    } else if (id === 'henge') {
      p.henge = true;
      p.hengeUntil = this.time + 5;
      p.invulnerable = 1;
      for (const enemy of this.enemies) if (distance(p, enemy) < 32) enemy.confused = 5;
      this.effect('smoke', p.x, p.z, 4, 1);
      this.emit('cast', 'Henge · kunoichi disguise for 5 seconds', { ability: id });
    } else if (id === 'fireball') {
      this.projectile('fireball', angle, 24, 66, 3.2, target?.id);
      p.attacking = .6;
      this.effect('fireball', p.x, p.z, 2, .4, 1.4);
      this.emit('cast', 'Fire Style · Fireball Jutsu!', { ability: id });
    }
    return true;
  }

  projectile(type, angle, speed, damage, life, targetId = null) {
    const p = this.player;
    this.projectiles.push({
      id: ++this._id, type, x: p.x + Math.sin(angle) * 1.5,
      y: 1.2, z: p.z + Math.cos(angle) * 1.5,
      vx: Math.sin(angle) * speed, vz: Math.cos(angle) * speed,
      life, damage, targetId,
    });
  }

  damageEnemy(enemy, damage, source = 'clone') {
    if (!alive(enemy)) return;
    const actual = Math.min(enemy.hp, damage);
    enemy.hp = Math.max(0, enemy.hp - damage);
    enemy.hurt = .2;
    this.stats.damage += actual;
    this.effect('hit', enemy.x, enemy.z, source === 'rasengan' ? 3 : 1.5, .3, 1);
    if (enemy.hp === 0) {
      this.stats.kills++;
      this.effect('smoke', enemy.x, enemy.z, enemy.boss ? 6 : 2.7, 1);
      this.player.chakra = Math.min(100, this.player.chakra + 5);
      if (enemy.boss) {
        this._bossDefeated = true;
        this.emit('boss', 'The rogue captain is defeated!');
        this.updateQuest();
      } else this.emit('kill', 'Rogue shinobi defeated', { kills: this.stats.kills });
      if (this.targetId === enemy.id) this.targetId = this.nearestEnemy()?.id ?? null;
    }
  }

  damagePlayer(damage) {
    const p = this.player;
    if (p.invulnerable > 0 || p.henge) return;
    p.hp = Math.max(0, p.hp - damage);
    p.invulnerable = .65;
    this._lastHitAt = this.time;
    this.effect('hit', p.x, p.z, 2, .4, 1);
    this.emit('damage', 'Incoming strike! Dash or substitute to evade.', { damage });
    if (p.hp === 0) {
      this.lost = true;
      this.running = false;
      this.emit('defeat', 'A shadow falls. Rise and try again.');
    }
  }

  constrain(object) {
    const radius = Math.hypot(object.x, object.z);
    if (radius > ARENA_RADIUS) {
      object.x *= ARENA_RADIUS / radius;
      object.z *= ARENA_RADIUS / radius;
    }
  }

  update(dt, input = {}) {
    if (!this.running || this.paused || this.won || this.lost) return;
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, .06);
    this.time += dt;
    const p = this.player;
    for (const id of Object.keys(this.cooldowns)) this.cooldowns[id] = Math.max(0, this.cooldowns[id] - dt);
    p.chakra = Math.min(p.maxChakra, p.chakra + dt * 9);
    p.invulnerable = Math.max(0, p.invulnerable - dt);
    p.attacking = Math.max(0, p.attacking - dt);
    p.henge = p.hengeUntil > this.time;
    if (this.time - this._lastHitAt > 8) p.hp = Math.min(p.maxHp, p.hp + dt * 1.4);
    let x = Number(input.x) || 0, z = Number(input.z) || 0;
    const length = Math.hypot(x, z);
    if (length > 1) { x /= length; z /= length; }
    p.moving = length > .05;
    const dash = Boolean(input.dash) && p.chakra > 3 && p.moving;
    const speed = p.henge ? 3 : dash ? 24 : 10;
    if (dash) { p.chakra -= dt * 15; p.invulnerable = Math.max(p.invulnerable, .08); }
    p.x += x * speed * dt;
    p.z += z * speed * dt;
    if (p.moving) p.yaw = Math.atan2(x, z);
    if (input.jump && !this._jumpHeld && p.y <= 0) { p.vy = 10; p.hengeUntil = 0; }
    this._jumpHeld = Boolean(input.jump);
    p.vy -= 26 * dt;
    p.y = Math.max(0, p.y + p.vy * dt);
    if (p.y === 0) p.vy = 0;
    this.constrain(p);
    for (const effect of this.effects) effect.life -= dt;
    this.effects = this.effects.filter(effect => effect.life > 0);
    this.updateEnemies(dt);
    this.updateClones(dt);
    this.updateProjectiles(dt);
    for (const scroll of this.scrolls) {
      if (!scroll.collected && distance(p, scroll) < 3.5) {
        scroll.collected = true;
        p.chakra = Math.min(100, p.chakra + 25);
        p.hp = Math.min(100, p.hp + 15);
        this.effect('seal', scroll.x, scroll.z, 5, 1.6);
        this.emit('scroll', `${scroll.name} recovered · ${this.scrolls.filter(s => s.collected).length} / 3`);
        this.updateQuest();
      }
    }
    if (this.scrolls.every(scroll => scroll.collected) && !this._bossSpawned) {
      this._bossSpawned = true;
      const boss = this.spawnEnemy(0, -19, true);
      this.targetId = boss.id;
      this.effect('smoke', boss.x, boss.z, 8, 1.6);
      this.emit('boss', 'The Rogue Captain has arrived. Coordinate your shadows!');
    }
    if (this.time > this._waveAt && this._waveCount < 3 && !this._bossDefeated) {
      this._waveAt += 27;
      this._waveCount++;
      const count = this._waveCount + 3;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + this.time;
        this.spawnEnemy(Math.sin(a) * 34, Math.cos(a) * 34);
      }
      this.emit('wave', `Rogue reinforcements · wave ${this._waveCount + 1}`);
    }
    if (!this.target) this.targetId = this.nearestEnemy()?.id ?? null;
    // Remove defeated models after their impact effect; IDs stay unique.
    this.enemies = this.enemies.filter(enemy => enemy.hp > 0 || enemy.hurt > 0);
  }

  updateEnemies(dt) {
    const p = this.player;
    for (const enemy of this.enemies) {
      enemy.hurt = Math.max(0, enemy.hurt - dt);
      if (!alive(enemy)) continue;
      enemy.confused = Math.max(0, enemy.confused - dt);
      if (enemy.confused > 0 || p.henge) {
        enemy.yaw += dt * .7;
        enemy.telegraph = 0;
        continue;
      }
      const d = distance(enemy, p);
      enemy.yaw = Math.atan2(p.x - enemy.x, p.z - enemy.z);
      if (enemy.telegraph > 0) {
        enemy.telegraph = Math.max(0, enemy.telegraph - dt);
        if (enemy.telegraph === 0) {
          this.effect(enemy.boss ? 'fireball' : 'hit', enemy.attackX, enemy.attackZ, enemy.boss ? 6 : 3.5, .5);
          if (Math.hypot(p.x - enemy.attackX, p.z - enemy.attackZ) < (enemy.boss ? 6 : 3.5) && p.y < 2) this.damagePlayer(enemy.boss ? 25 : 13);
          enemy.attackTimer = enemy.boss ? 1.7 : 2.5 + Math.random();
        }
      } else {
        if (d > (enemy.boss ? 8 : 4)) {
          const speed = enemy.boss ? 5 : 4.1;
          enemy.x += Math.sin(enemy.yaw) * speed * dt;
          enemy.z += Math.cos(enemy.yaw) * speed * dt;
        }
        enemy.attackTimer -= dt;
        if (enemy.attackTimer <= 0 && d < (enemy.boss ? 15 : 8)) {
          enemy.telegraph = enemy.boss ? 1.05 : .85;
          enemy.attackX = p.x;
          enemy.attackZ = p.z;
        }
      }
      this.constrain(enemy);
    }
  }

  updateClones(dt) {
    const p = this.player;
    const enemies = this.enemies.filter(alive);
    const closeSquads = { alpha: 0, bravo: 0, charlie: 0 };
    const engaged = new Map();
    for (let i = 0; i < this.clones.length; i++) {
      const clone = this.clones[i];
      if (!clone.alive) continue;
      const squadIndex = GROUPS.indexOf(clone.group);
      let tx = p.x, tz = p.z;
      let speed = 12;
      let target = null;
      const mode = clone.mode;
      const phase = clone.phase;
      const ring = clone.ring;
      if (mode === 'substitution') {
        if (this.time > clone.substituteUntil) clone.mode = 'attack';
        speed = 0;
      } else if ((mode === 'attack' || mode === 'flank') && enemies.length) {
        target = enemies[(i + squadIndex) % enemies.length];
        const angle = phase + (mode === 'flank' ? squadIndex * TAU / 3 + this.time * .12 : 0);
        const radius = 1.5 + Math.sqrt((i / enemies.length) % 30) * .75;
        tx = target.x + Math.sin(angle) * radius;
        tz = target.z + Math.cos(angle) * radius;
        speed = mode === 'flank' ? 16 : 14;
      } else if (mode === 'scatter') {
        tx = Math.sin(phase) * (14 + ring * .8);
        tz = Math.cos(phase) * (14 + ring * .8);
        speed = 18;
      } else if (mode === 'henge') {
        tx = clone.x; tz = clone.z;
        clone.henge = true;
      } else {
        const radius = mode === 'defend' ? 3 + ring * .32 : 3 + ring * .61;
        const a = phase + (mode === 'defend' ? this.time * .08 : p.yaw * .2);
        tx += Math.sin(a) * radius;
        tz += Math.cos(a) * radius;
        // Defensive shadows intercept rogues that enter the formation.
        if (mode === 'defend' && enemies.length) {
          target = enemies[i % enemies.length];
          if (distance(target, p) > 15) target = null;
        }
      }
      const dx = tx - clone.x, dz = tz - clone.z;
      const d = Math.hypot(dx, dz);
      clone.moving = d > .3;
      if (d > .1) {
        const amount = Math.min(d, speed * dt);
        clone.x += dx / d * amount;
        clone.z += dz / d * amount;
        clone.yaw = Math.atan2(dx, dz);
      }
      clone.y = Math.max(0, Math.sin(this.time * 10 + phase) * .09) * (clone.moving ? 1 : .2);
      this.constrain(clone);
      if (target && distance(clone, target) < 6.2) {
        closeSquads[clone.group]++;
        engaged.set(target.id, (engaged.get(target.id) || 0) + 1);
        clone.yaw = Math.atan2(target.x - clone.x, target.z - clone.z);
        clone.attacking = true;
      } else clone.attacking = false;
    }
    // Batch shared squad damage rather than running a thousand combat timers.
    if (this.time > this._cloneAttackAt) {
      this._cloneAttackAt = this.time + .45;
      for (const [id, count] of engaged) {
        const enemy = enemies.find(item => item.id === id);
        if (enemy) this.damageEnemy(enemy, Math.min(18, 3 + count * .14), 'clone');
      }
    }
  }

  updateProjectiles(dt) {
    for (const projectile of this.projectiles) {
      projectile.life -= dt;
      const target = this.enemies.find(enemy => enemy.id === projectile.targetId && alive(enemy));
      if (target) {
        const dx = target.x - projectile.x, dz = target.z - projectile.z;
        const d = Math.hypot(dx, dz);
        const speed = Math.hypot(projectile.vx, projectile.vz);
        if (d > .1) {
          const turn = Math.min(1, dt * (projectile.type === 'shuriken' ? 6 : 2));
          projectile.vx += (dx / d * speed - projectile.vx) * turn;
          projectile.vz += (dz / d * speed - projectile.vz) * turn;
        }
      }
      projectile.x += projectile.vx * dt;
      projectile.z += projectile.vz * dt;
      for (const enemy of this.enemies) {
        if (!alive(enemy) || distance(projectile, enemy) > (projectile.type === 'shuriken' ? 1.9 : 3)) continue;
        if (projectile.type === 'fireball') {
          this.effect('fireball', projectile.x, projectile.z, 7, .9, 1);
          for (const nearby of this.enemies) if (alive(nearby) && distance(nearby, projectile) < 7) this.damageEnemy(nearby, projectile.damage, 'fireball');
        } else {
          this.damageEnemy(enemy, projectile.damage, projectile.type);
          this.effect(projectile.type, projectile.x, projectile.z, 2, .4, 1.1);
        }
        projectile.life = 0;
        break;
      }
    }
    this.projectiles = this.projectiles.filter(projectile => projectile.life > 0);
  }

  updateQuest() {
    const recovered = this.scrolls.filter(scroll => scroll.collected).length;
    const steps = this.quest.steps;
    steps[0].done = this._deployed;
    steps[1].done = this._coordinated;
    steps[2].done = recovered === 3;
    steps[2].label = `Recover the three scrolls · ${recovered} / 3`;
    steps[3].done = this._bossDefeated;
    this.quest.progress = steps.filter(step => step.done).length;
    this.quest.description = !this._deployed ? 'Cast Shadow Clones to begin the trial.'
      : !this._coordinated ? 'Choose a squad and command your shadows.'
      : recovered < 3 ? 'Follow the golden scroll beacons around the valley.'
      : !this._bossDefeated ? 'The rogue captain guards the final seal. Bring him down.'
      : 'The valley is safe. Your shadows stood together.';
    if (this.quest.progress === 4 && !this._endEmitted) {
      this._endEmitted = true;
      this.won = true;
      this.running = false;
      this.emit('victory', 'Trial complete · a thousand shadows, one will.', { stats: { ...this.stats } });
    }
  }

  snapshot() {
    return {
      running: this.running, won: this.won, lost: this.lost, time: this.time,
      hp: this.player.hp, chakra: this.player.chakra,
      clones: this.clones.filter(clone => clone.alive).length,
      groups: Object.fromEntries(GROUPS.map(group => [group, this.clones.filter(clone => clone.group === group && clone.alive).length])),
      orders: { ...this.groupOrders }, enemies: this.enemies.filter(alive).length,
      selectedCloneIds: this.selectedClones.map(clone => clone.id),
      controlGroups: Object.fromEntries(Object.entries(this.controlGroups).map(([slot, ids]) => [slot, [...ids]])),
      selectionScope: this.selectionScope, activeControlGroup: this.activeControlGroup,
      scrolls: this.scrolls.filter(scroll => scroll.collected).length,
      quest: this.quest.progress, kills: this.stats.kills,
    };
  }
}
