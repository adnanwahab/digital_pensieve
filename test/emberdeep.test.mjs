import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation, MAT, MATERIALS } from '../sites/emberdeep/dist/simulation.js';

function chamber(width = 64, height = 48) {
  const sim = new Simulation(width, height, 12345);
  sim.cells.fill(MAT.AIR);
  sim.life.fill(0);
  sim.updated.fill(0);
  for (let x = 0; x < width; x++) {
    sim.cells[x] = MAT.STONE;
    sim.cells[(height - 1) * width + x] = MAT.STONE;
  }
  for (let y = 0; y < height; y++) {
    sim.cells[y * width] = MAT.STONE;
    sim.cells[y * width + width - 1] = MAT.STONE;
  }
  return sim;
}
function amount(sim, mat) {
  let total = 0;
  for (const cell of sim.cells) if (cell === mat) total++;
  return total;
}
function locations(sim, mat) {
  const found = [];
  for (let y = 0; y < sim.height; y++) {
    for (let x = 0; x < sim.width; x++) {
      if (sim.get(x, y) === mat) found.push({ x, y });
    }
  }
  return found;
}
function advance(sim, ticks) {
  for (let n = 0; n < ticks; n++) sim.step();
}

test('seeded caves are reproducible and expose three runes plus an exit', () => {
  const a = new Simulation(760, 340, 12345);
  const b = new Simulation(760, 340, 12345);
  assert.deepEqual(a.cells, b.cells);
  assert.deepEqual(a.landmarks, b.landmarks);
  assert.equal(a.isSolid(a.spawn.x, a.spawn.y), false);
  assert.equal(a.landmarks.filter(p => p.kind === 'rune').length, 3);
  assert.equal(a.landmarks.filter(p => p.kind === 'portal').length, 1);
  for (const point of a.landmarks.filter(p => ['rune', 'portal'].includes(p.kind))) {
    assert.ok(point.x > 0 && point.x < a.width - 1);
    assert.ok(point.y > 0 && point.y < a.height - 1);
    assert.equal(a.isSolid(point.x, point.y), false, `${point.id} needs an open interaction point`);
  }
});

test('powder falls under gravity without creating or losing grains', () => {
  const sim = chamber();
  sim.set(20, 8, MAT.SAND);
  advance(sim, 25);
  assert.equal(amount(sim, MAT.SAND), 1);
  assert.ok(locations(sim, MAT.SAND)[0].y > 8);
});

test('water settles into a wide layer and conserves its volume', () => {
  const sim = chamber();
  for (let y = 8; y < 18; y++) for (let x = 28; x < 32; x++) sim.set(x, y, MAT.WATER);
  const initial = amount(sim, MAT.WATER);
  advance(sim, 110);
  const water = locations(sim, MAT.WATER);
  assert.equal(water.length, initial);
  assert.ok(Math.max(...water.map(p => p.y)) >= sim.height - 3);
  assert.ok(Math.max(...water.map(p => p.x)) - Math.min(...water.map(p => p.x)) > 5);
});

test('material metadata covers every cell value', () => {
  for (const [name, value] of Object.entries(MAT)) {
    assert.ok(MATERIALS[value], `missing material ${name}`);
    assert.ok(typeof MATERIALS[value].name === 'string');
    assert.equal(MATERIALS[value].color.length, 3);
  }
});

test('an anchored flame spreads to neighboring timber', () => {
  const sim = chamber();
  for (let y = 18; y < 29; y++) for (let x = 24; x < 35; x++) sim.set(x, y, MAT.WOOD);
  sim.set(29, 23, MAT.FIRE, 150);
  const fuel = amount(sim, MAT.WOOD);
  advance(sim, 35);
  assert.ok(amount(sim, MAT.WOOD) < fuel - 1);
  assert.ok(amount(sim, MAT.FIRE) > 1);
});

test('water quenches an adjacent flame into rising steam, which later condenses', () => {
  const sim = chamber();
  sim.set(30, 25, MAT.FIRE, 100);
  sim.set(30, 24, MAT.WATER);
  sim.step();
  assert.equal(amount(sim, MAT.FIRE), 0);
  assert.equal(amount(sim, MAT.WATER), 0);
  assert.equal(amount(sim, MAT.STEAM), 2);
  advance(sim, 5);
  assert.ok(Math.min(...locations(sim, MAT.STEAM).map(p => p.y)) < 24);
  advance(sim, 180);
  assert.equal(amount(sim, MAT.STEAM), 0);
  assert.equal(amount(sim, MAT.WATER), 2);
});

test('frost freezes water into solid ice; ember melts it back to liquid', () => {
  const sim = chamber();
  for (let x = 25; x < 32; x++) sim.set(x, 24, MAT.WATER);
  sim.cast('frost', 10, 24, 40, 24);
  assert.equal(amount(sim, MAT.WATER), 0);
  assert.equal(amount(sim, MAT.ICE), 7);
  assert.equal(sim.isSolid(27, 24), true);
  sim.cast('ember', 10, 24, 40, 24);
  assert.ok(amount(sim, MAT.WATER) > 0);
});

test('lightning follows a connected water path and leaves disconnected fuel untouched', () => {
  const sim = chamber();
  for (let x = 20; x <= 45; x++) sim.set(x, 25, MAT.WATER);
  for (let x = 50; x <= 55; x++) sim.set(x, 25, MAT.WATER);
  sim.set(45, 24, MAT.OIL);
  sim.set(54, 24, MAT.WOOD);
  const result = sim.cast('spark', 10, 25, 60, 25);
  assert.equal(result.conducted, 26);
  assert.equal(sim.get(45, 24), MAT.FIRE);
  assert.equal(sim.get(54, 24), MAT.WOOD);
  assert.equal(amount(sim, MAT.WATER), 32);
  assert.ok(result.path.some(p => p.x >= 40));
});

test('burrow excavates the first struck wall without passing through it', () => {
  const sim = chamber();
  for (let y = 10; y < 38; y++) for (let x = 30; x < 58; x++) sim.set(x, y, MAT.STONE);
  const before = amount(sim, MAT.STONE);
  const result = sim.cast('burrow', 15, 24, 57, 24);
  assert.equal(result.hit, true);
  assert.ok(result.x >= 30 && result.x < 31);
  assert.ok(amount(sim, MAT.STONE) < before);
  assert.equal(sim.get(30, 24), MAT.AIR);
  assert.equal(sim.get(57, 24), MAT.STONE);
  const debris = locations(sim, MAT.SAND);
  assert.ok(debris.length > 0, 'excavation releases physical sand debris');
  const highest = Math.min(...debris.map(p => p.y));
  advance(sim, 10);
  assert.ok(Math.min(...locations(sim, MAT.SAND).map(p => p.y)) > highest);
});

test('tide creates real flowing water and replaces flame at its impact', () => {
  const sim = chamber();
  sim.set(40, 24, MAT.FIRE, 100);
  sim.cast('tide', 10, 24, 40, 24);
  const water = amount(sim, MAT.WATER);
  assert.ok(water > 1);
  assert.equal(sim.get(40, 24), MAT.WATER);
  advance(sim, 30);
  assert.equal(amount(sim, MAT.WATER), water);
  assert.ok(locations(sim, MAT.WATER).some(p => p.y > 30));
});
