import { describe, test, expect } from 'bun:test';
import { Game, ABILITIES } from '../public/shadow-storm/core.js';
import { parseCommand } from '../public/shadow-storm/voice.js';

function speak(game, phrase) {
  const command = parseCommand(phrase);
  if (!command) return false;
  if (command.type === 'cast') return game.cast(command.ability);
  if (command.type === 'order') return game.setOrder(command.order, command.group);
  return game.setGroup(command.group);
}

function advance(game, seconds, input = {}) {
  for (let frame = 0; frame < Math.ceil(seconds * 60); frame++) game.update(1 / 60, input);
}

function expectFiniteWorld(game) {
  for (const entity of [game.player, ...game.clones, ...game.enemies, ...game.projectiles]) {
    expect(Number.isFinite(entity.x)).toBe(true);
    expect(Number.isFinite(entity.y)).toBe(true);
    expect(Number.isFinite(entity.z)).toBe(true);
  }
  expect(game.player.chakra).toBeGreaterThanOrEqual(0);
  expect(game.player.chakra).toBeLessThanOrEqual(game.player.maxChakra);
  expect(game.player.hp).toBeGreaterThanOrEqual(0);
}

describe('voice-driven shadow squads', () => {
  test('one spoken summoning creates exactly 1,000 shadows in three squads', () => {
    const game = new Game().start();
    expect(speak(game, 'One thousand shadow clones!')).toBe(true);
    expect(game.snapshot().clones).toBe(1000);
    expect(game.snapshot().groups).toEqual({ alpha: 334, bravo: 333, charlie: 333 });
    expect(game.quest.progress).toBe(1);
    expect(speak(game, 'shadow clones')).toBe(false);
    expect(game.snapshot().clones).toBe(1000);
  });

  test('a named squad obeys without changing the other squads', () => {
    const game = new Game().start();
    speak(game, 'shadow clone jutsu');
    expect(speak(game, 'Alpha, flank them')).toBe(true);
    expect(game.clones.filter(clone => clone.group === 'alpha').every(clone => clone.mode === 'flank')).toBe(true);
    expect(game.clones.filter(clone => clone.group !== 'alpha').every(clone => clone.mode === 'follow')).toBe(true);
    expect(game.snapshot().orders).toEqual({ alpha: 'flank', bravo: 'follow', charlie: 'follow' });
    expect(speak(game, 'select bravo')).toBe(true);
    expect(game.group).toBe('bravo');
    expect(game.setOrder('defend')).toBe(true);
    expect(game.snapshot().orders).toEqual({ alpha: 'flank', bravo: 'defend', charlie: 'follow' });
  });

  test('clone henge and substitution act on the commanded squad, not the player', () => {
    const game = new Game().start();
    speak(game, 'shadow clones');
    const playerBefore = { x: game.player.x, z: game.player.z, chakra: game.player.chakra };
    const charlieBefore = game.clones.filter(clone => clone.group === 'charlie').map(clone => [clone.x, clone.z]);
    expect(speak(game, 'Bravo, transform')).toBe(true);
    expect(game.clones.filter(clone => clone.group === 'bravo').every(clone => clone.henge)).toBe(true);
    expect(game.clones.filter(clone => clone.group !== 'bravo').every(clone => !clone.henge)).toBe(true);
    expect(game.player.henge).toBe(false);
    expect(speak(game, 'Charlie, use substitution')).toBe(true);
    const charlie = game.clones.filter(clone => clone.group === 'charlie');
    expect(charlie.every(clone => clone.mode === 'substitution')).toBe(true);
    expect(charlie.some((clone, index) => Math.hypot(clone.x - charlieBefore[index][0], clone.z - charlieBefore[index][1]) > 1)).toBe(true);
    expect({ x: game.player.x, z: game.player.z, chakra: game.player.chakra }).toEqual(playerBefore);
    advance(game, 1.7);
    expect(charlie.every(clone => clone.mode === 'attack')).toBe(true);
    expect(game.clones.filter(clone => clone.group === 'bravo').every(clone => clone.henge)).toBe(true);
    expectFiniteWorld(game);
  });

  test('unrecognized speech and orders before summoning cannot change combat state', () => {
    const game = new Game().start();
    const before = game.snapshot();
    expect(parseCommand('hello, how is the weather?')).toBeNull();
    expect(speak(game, 'hello, how is the weather?')).toBe(false);
    expect(speak(game, 'Alpha, attack')).toBe(false);
    expect(game.snapshot()).toEqual(before);
    expect(parseCommand('substitution jutsu')).toEqual({ type: 'cast', ability: 'substitution' });
    expect(parseCommand('all clones use substitution')).toEqual({ type: 'order', order: 'substitution', group: 'all' });
    expect(parseCommand('Henge')).toEqual({ type: 'cast', ability: 'henge' });
    expect(parseCommand('alpha henge')).toEqual({ type: 'order', order: 'henge', group: 'alpha' });
  });
});

describe('jutsu and combat resources', () => {
  test.each(Object.keys(ABILITIES))('%s spends chakra once and rejects a repeated cast on cooldown', (id) => {
    const game = new Game().start();
    expect(game.cast(id)).toBe(true);
    const chakra = game.player.chakra;
    expect(chakra).toBe(100 - ABILITIES[id].cost);
    expect(game.cast(id)).toBe(false);
    expect(game.player.chakra).toBe(chakra);
    expect(game.stats.casts).toBe(1);
  });

  test.each(['rasengan', 'shuriken', 'fireball'])('%s damages an actual enemy', (id) => {
    const game = new Game().start();
    const target = game.target;
    const initialHp = target.hp;
    expect(game.cast(id)).toBe(true);
    advance(game, 1);
    expect(target.hp).toBeLessThan(initialHp);
    expect(game.stats.damage).toBeGreaterThan(0);
  });

  test('substitution evades damage and henge confuses nearby rogues', () => {
    const game = new Game().start();
    const original = { x: game.player.x, z: game.player.z };
    expect(speak(game, 'substitution')).toBe(true);
    expect(Math.hypot(game.player.x - original.x, game.player.z - original.z)).toBeGreaterThan(5);
    game.damagePlayer(50);
    expect(game.player.hp).toBe(100);
    advance(game, 2.1);
    expect(speak(game, 'Henge')).toBe(true);
    expect(game.player.henge).toBe(true);
    expect(game.enemies.some(enemy => enemy.confused > 0)).toBe(true);
    advance(game, 5.1);
    expect(game.player.henge).toBe(false);
  });

  test('rapid casting and sustained dashing never overdraft chakra', () => {
    const game = new Game().start();
    speak(game, 'shadow clones');
    speak(game, 'all clones defend');
    for (let frame = 0; frame < 1200; frame++) {
      for (const id of Object.keys(ABILITIES)) game.cast(id);
      game.update(1 / 60, { x: Math.cos(frame / 80), z: Math.sin(frame / 80), dash: true });
      expect(game.player.chakra).toBeGreaterThanOrEqual(0);
      expect(game.player.chakra).toBeLessThanOrEqual(100);
    }
    const chakra = game.player.chakra;
    game.player.chakra = 0;
    for (const id of Object.keys(ABILITIES)) expect(game.cast(id)).toBe(false);
    expect(game.player.chakra).toBe(0);
    expect(chakra).toBeGreaterThanOrEqual(0);
    expectFiniteWorld(game);
  });
});

describe('mission and frame progression', () => {
  test('a playable route collects every scroll and defeats the captain with coordinated clones and jutsu', () => {
    const game = new Game().start();
    const events = [];
    game.onEvent = event => events.push(event.type);
    speak(game, 'one thousand shadow clones');
    speak(game, 'all clones attack');
    for (const scroll of game.scrolls) {
      for (let frame = 0; !scroll.collected && frame < 1000; frame++) {
        const dx = scroll.x - game.player.x, dz = scroll.z - game.player.z;
        const d = Math.hypot(dx, dz);
        game.update(1 / 60, { x: dx / d, z: dz / d, dash: true });
      }
      expect(scroll.collected).toBe(true);
    }
    expect(game.enemies.some(enemy => enemy.boss)).toBe(true);
    expect(game.won).toBe(false);
    for (let frame = 0; frame < 3600 && game.running; frame++) {
      if (frame % 30 === 0) {
        speak(game, 'rasengan');
        speak(game, 'fireball');
        speak(game, 'throw shuriken');
      }
      game.update(1 / 60, { x: Math.cos(game.time), z: Math.sin(game.time), dash: true });
    }
    expect(game.won).toBe(true);
    expect(game.lost).toBe(false);
    expect(game.quest.progress).toBe(game.quest.total);
    expect(game.quest.steps.every(step => step.done)).toBe(true);
    expect(game.stats.kills).toBeGreaterThanOrEqual(1);
    expect(events.filter(type => type === 'victory')).toHaveLength(1);
    expect(events.filter(type => type === 'scroll')).toHaveLength(3);
    const completed = game.snapshot();
    advance(game, 10, { x: 1 });
    expect(game.snapshot()).toEqual(completed);
  });

  test('defeat stops casting and movement, then restart restores a fresh mission', () => {
    const game = new Game().start();
    speak(game, 'shadow clones');
    game.damagePlayer(100);
    expect(game.lost).toBe(true);
    expect(game.running).toBe(false);
    expect(game.player.hp).toBe(0);
    const defeated = game.snapshot();
    advance(game, 3, { x: 1, dash: true });
    expect(game.cast('rasengan')).toBe(false);
    expect(game.snapshot()).toEqual(defeated);
    game.start();
    expect(game.running).toBe(true);
    expect(game.lost).toBe(false);
    expect(game.won).toBe(false);
    expect(game.player.hp).toBe(100);
    expect(game.player.chakra).toBe(100);
    expect(game.clones).toHaveLength(0);
    expect(game.quest.progress).toBe(0);
    expect(game.scrolls.every(scroll => !scroll.collected)).toBe(true);
    expect(game.stats.casts).toBe(0);
  });

  test('pause and a delayed frame preserve bounded, finite world state with 1,000 clones', () => {
    const game = new Game().start();
    speak(game, 'shadow clones');
    speak(game, 'all clones scatter');
    game.paused = true;
    const paused = game.snapshot();
    game.update(30, { x: 1, z: 1, dash: true, jump: true });
    expect(game.snapshot()).toEqual(paused);
    expect(game.cast('shuriken')).toBe(false);
    game.paused = false;
    const before = { x: game.player.x, z: game.player.z };
    game.update(30, { x: 1, z: 1, dash: true, jump: true });
    expect(Math.hypot(game.player.x - before.x, game.player.z - before.z)).toBeLessThan(2);
    expect(game.time).toBeLessThan(0.1);
    for (const dt of [0, -1, NaN, Infinity, 100000]) {
      game.update(dt, { x: 1, z: -1 });
      expectFiniteWorld(game);
    }
    for (const entity of [game.player, ...game.clones, ...game.enemies]) {
      expect(Math.hypot(entity.x, entity.z)).toBeLessThanOrEqual(51.000001);
    }
  });
});
