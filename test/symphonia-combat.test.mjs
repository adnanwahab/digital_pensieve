import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, HEROES, ABILITIES, isInsideHazard } from '../public/symphonia-last-seraph/combat.js';

function advance(game, seconds) {
  for (let t = 0; t < seconds; t += .05) game.update(.05);
}

test('the spellbook offers twelve Genis artes and three quick artes for every hero', () => {
  assert.equal(Object.values(ABILITIES).filter(a => a.actor === 'genis').length, 12);
  for (const h of HEROES) {
    assert.equal(h.abilities.length, 3);
    for (const id of h.abilities) assert.equal(ABILITIES[id].actor, h.id);
  }
});

test('a command charges its owner once, respects cooldown, and can be cancelled by dodging', () => {
  const g = createGame();
  assert.equal(g.cast('indignation').ok, false);
  g.start();
  const genis = g.state.party[1];
  assert.equal(g.cast('indignation').ok, true);
  assert.equal(genis.tp, genis.maxTp - ABILITIES.indignation.cost);
  assert.equal(g.cast('indignation').ok, false);
  assert.equal(genis.tp, genis.maxTp - ABILITIES.indignation.cost);
  assert.equal(g.state.selected, 0, 'commanding another caster must preserve player selection');
  g.selectHero('genis');
  assert.equal(g.dodge().ok, true);
  assert.equal(genis.cast, null);
  assert.equal(genis.tp, genis.maxTp - ABILITIES.indignation.cost / 2);
  assert.equal(g.cast('indignation').ok, false, 'cancelled spell keeps its cooldown');
});

test('pause freezes combat time, hazards, positions, mana, and cooldowns', () => {
  const g = createGame(); g.start(); g.cast('fireBall'); advance(g, .3);
  g.setPaused(true);
  const paused = structuredClone(g.state);
  advance(g, 20);
  assert.deepEqual(g.state, paused);
  assert.equal(g.attack().ok, false);
  g.setPaused(false); g.update(.05);
  assert.ok(g.state.time > paused.time);
});

test('circle, line, and ring hit geometry agrees with telegraph safe zones', () => {
  assert.equal(isInsideHazard({ type: 'circle', x: 0, z: 0, radius: 3 }, 0, 2.5, 0), true);
  assert.equal(isInsideHazard({ type: 'circle', x: 0, z: 0, radius: 3 }, 0, 4, 0), false);
  const ring = { type: 'ring', x: 0, z: 0, radius: 8, innerRadius: 3 };
  assert.equal(isInsideHazard(ring, 0, 2, 0), false);
  assert.equal(isInsideHazard(ring, 0, 5, 0), true);
  assert.equal(isInsideHazard(ring, 0, 9, 0), false);
  const line = { type: 'line', x: 0, z: 0, angle: 0, length: 10, width: 2 };
  assert.equal(isInsideHazard(line, 0, 4, 0), true);
  assert.equal(isInsideHazard(line, 2, 4, 0), false);
  assert.equal(isInsideHazard({ ...line, angle: Math.PI / 2 }, 4, 0, 0), true);
  assert.equal(isInsideHazard({ ...line, angle: Math.PI / 2 }, 0, 4, 0), false);
});

test('an expiring telegraph hits once; guarding meaningfully reduces damage', () => {
  const run = guard => {
    const g = createGame(); g.start(); const h = g.state.party[0]; h.x = -9; h.z = 0;
    g.move(0, 0, guard);
    g.state.hazards.push({ id: 999, type: 'circle', x: -9, z: 0, radius: 1, remaining: .02, duration: .02, damage: 1000, label: 'Test', element: 'light' });
    g.update(.05); const after = h.hp;
    advance(g, .5);
    assert.equal(h.hp, after, 'expired telegraph must not apply damage again');
    assert.equal(g.state.hazards.length, 0);
    return h.maxHp - after;
  };
  assert.equal(run(false), 1000);
  assert.equal(run(true), 420);
});

test('items obey inventory and life bottles revive a downed teammate', () => {
  const g = createGame(); g.start();
  assert.equal(g.useItem('apple').ok, false);
  assert.equal(g.state.items.apple, 5);
  const genis = g.state.party[1]; genis.hp = 0; genis.alive = false;
  assert.equal(g.useItem('life').ok, true);
  assert.equal(genis.alive, true);
  assert.equal(genis.hp, Math.round(genis.maxHp * .4));
  assert.equal(g.state.items.life, 2);
  assert.ok(genis.invulnerable > 0);
  assert.equal(g.useItem('life').ok, false);
});

test('unguarded player damage and phase changes break combos; guarding and dodging preserve them', () => {
  const hit = ({ guard = false, invulnerable = false, targetIndex = 0 } = {}) => {
    const g = createGame(); g.start();
    const player = g.state.party[0]; player.x = g.state.boss.x; player.z = g.state.boss.z + 2.5;
    g.attack(); // Establish a real, live combo timer.
    const combo = g.state.combo;
    const target = g.state.party[targetIndex]; target.x = -9; target.z = 0;
    player.attacking = 0;
    if (invulnerable) target.invulnerable = 1;
    g.move(0, 0, guard);
    g.state.hazards.push({ id: 999, type: 'circle', x: -9, z: 0, radius: 1, remaining: .02, duration: .02, damage: 1000, label: 'Test', element: 'light' });
    g.update(.05);
    return { combo, after: g.state.combo, best: g.state.bestCombo };
  };
  const damaged = hit();
  assert.equal(damaged.after, 0);
  assert.equal(damaged.best, damaged.combo, 'breaking a combo must preserve the best result');
  for (const scenario of [{ guard: true }, { invulnerable: true }, { targetIndex: 1 }]) {
    const result = hit(scenario);
    assert.equal(result.after, result.combo, 'guarding, evasion, or damage to another ally must preserve the player’s combo');
  }
  const g = createGame(); g.start();
  const player = g.state.party[0]; player.x = g.state.boss.x; player.z = g.state.boss.z + 2.5;
  g.state.boss.hp = g.state.boss.maxHp * .65 + 1;
  g.attack();
  assert.equal(g.state.boss.phase, 2);
  assert.equal(g.state.combo, 0, 'a new phase starts a new combo');
  assert.ok(g.state.bestCombo > 0);
});

test('a party wipe ends the fight; restart returns a clean, ready battle', () => {
  const g = createGame(); g.start();
  g.state.party.forEach(h => { h.hp = 5; });
  g.state.hazards.push({ id: 999, type: 'circle', x: 0, z: 0, radius: 40, remaining: .02, duration: .02, damage: 1000, label: 'Test', element: 'light' });
  g.update(.05);
  assert.equal(g.state.status, 'defeat');
  assert.equal(g.state.hazards.length, 0);
  assert.equal(g.state.party.filter(h => h.alive).length, 0);
  g.restart('story');
  assert.equal(g.state.status, 'ready');
  assert.equal(g.state.difficulty, 'story');
  assert.equal(g.state.time, 0);
  assert.equal(g.state.stats.damageTaken, 0);
  assert.equal(g.state.items.life, 3);
  assert.ok(g.state.party.every(h => h.hp === h.maxHp && h.alive));
});

// This controller uses only player-facing commands. It chooses safe positions from
// the same visible telegraphs a human sees, attacks, casts, and spends inventory.
function playBattle(difficulty) {
  const g = createGame({ difficulty, seed: 42 }); g.start();
  let escape = null;
  const phases = new Set([1]);
  for (let step = 0; step < 9000 && g.state.status === 'playing'; step++) {
    const s = g.state, h = s.party[s.selected];
    phases.add(s.boss.phase);
    if (s.unison >= 100) g.unison();
    if (s.party.some(p => !p.alive)) g.useItem('life');
    if (h.hp < h.maxHp * .4) g.useItem('apple');
    if (h.tp < 25) g.useItem('orange');
    const dangerous = s.hazards.some(a => a.remaining < 1.75 && isInsideHazard(a, h.x, h.z, .6));
    if (dangerous && !escape) {
      let best = null, bestScore = Infinity;
      for (let r = 3; r <= 7; r += 1) for (let n = 0; n < 24; n++) {
        const a = n / 24 * Math.PI * 2, x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r;
        if (Math.hypot(x, z) > 11) continue;
        const score = r + s.hazards.filter(a => isInsideHazard(a, x, z, .65)).length * 100;
        if (score < bestScore) { best = { x, z }; bestScore = score; }
      }
      escape = best;
    }
    if (escape) {
      const dx = escape.x - h.x, dz = escape.z - h.z, d = Math.hypot(dx, dz);
      g.move(dx / (d || 1), dz / (d || 1));
      if (dangerous && s.hazards.some(a => a.remaining < .65)) g.dodge();
      if (d < .4 || !s.hazards.length) { escape = null; g.move(0, 0); }
    } else {
      g.move(0, 0);
      if (!h.cast) {
        const ids = HEROES[s.selected].abilities;
        const usable = ids.find(id => (!h.cooldowns[id] || h.cooldowns[id] <= 0) && h.tp >= ABILITIES[id].cost && !ABILITIES[id].healing && !ABILITIES[id].revive);
        if (usable) g.cast(usable); else g.attack();
      }
    }
    g.update(.05);
    g.drainEvents();
    for (const p of s.party) {
      assert.ok(Number.isFinite(p.hp) && p.hp >= 0 && p.hp <= p.maxHp);
      assert.ok(Number.isFinite(p.tp) && p.tp >= 0 && p.tp <= p.maxTp);
      assert.ok(Math.hypot(p.x, p.z) <= 11.51);
    }
  }
  return { game: g, phases };
}

test('a full normal battle reaches all three phases and can be won with real commands', () => {
  const { game: g, phases } = playBattle('normal');
  assert.equal(g.state.status, 'victory', JSON.stringify({ time: g.state.time, bossHp: g.state.boss.hp, party: g.state.party.map(p => ({ id: p.id, hp: p.hp, tp: p.tp })), stats: g.state.stats }));
  assert.deepEqual([...phases], [1, 2, 3]);
  assert.ok(g.state.time > 50 && g.state.time < 300, `Battle duration: ${g.state.time}`);
  assert.ok(g.state.stats.casts > 10);
  assert.ok(g.state.stats.damageTaken > 0, 'telegraphs should create actual risk');
  assert.equal(g.state.hazards.length, 0);
  console.log(`Normal battle: ${g.state.time.toFixed(1)}s, ${g.state.stats.casts} casts, ${g.state.bestCombo} best combo, ${g.state.stats.damageTaken} damage taken.`);
});
