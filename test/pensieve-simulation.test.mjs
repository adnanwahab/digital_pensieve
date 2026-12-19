import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runSimulation, runSimulationInline } from '../public/pensieve-lab/simulation.js';

const wasmBytes = await readFile(new URL('../public/pensieve-lab/simulation.wasm', import.meta.url));
const run = options => runSimulation({ ...options, wasmBytes });

test('the actual Wasm engine reproduces seeded futures and changes with the seed', async () => {
  assert.equal(WebAssembly.validate(wasmBytes), true);
  const first = await run({ seed: 42, runs: 100, years: 10 });
  const repeated = await run({ seed: 42, runs: 100, years: 10 });
  const other = await run({ seed: 43, runs: 100, years: 10 });
  assert.deepEqual(first, repeated);
  assert.notDeepEqual(first.worlds[0].samples, other.worlds[0].samples);
  assert.equal(first.engine, 'WebAssembly');
  assert.match(first.model.disclaimer, /not forecasts/);
});

test('policies use matched weather: starting bands match and losses follow the declared assumption', async () => {
  const result = await run({ seed: 42, runs: 100, years: 10 });
  const [baseline, policy] = result.worlds;
  assert.deepEqual(baseline.timeline[0], policy.timeline[0]);
  for (let year = 0; year <= result.years; year++) {
    assert(Math.abs(policy.timeline[year].damage - baseline.timeline[year].damage * 0.4) < 0.001);
  }
  assert.equal(baseline.metrics.cost, 0);
  assert.equal(policy.metrics.cost, 13);
  assert(result.comparison.damageAvoided > 0);
  assert(result.comparison.resilienceDelta > 0);
  assert(result.comparison.improvedShare > 80);
  assert.equal(result.comparison.differences.length, 100);
  assert.equal(result.comparison.pairedRuns, 100);
});

test('requesting more runs preserves the original paired samples', async () => {
  const small = await run({ seed: 0, runs: 8, years: 10 });
  const large = await run({ seed: 0, runs: 30, years: 10 });
  for (let world = 0; world < 2; world++) {
    assert.deepEqual(small.worlds[world].samples, large.worlds[world].samples.slice(0, 8));
  }
});

test('longest supported batch fits Wasm memory and keeps all scores and bands meaningful', async () => {
  const result = await run({ seed: 0xffffffff, runs: 1000, years: 30 });
  for (const world of result.worlds) {
    assert.equal(world.samples.length, 1000);
    assert.equal(world.timeline.length, 31);
    for (const point of world.timeline) {
      assert(point.p10 >= 0 && point.p90 <= 100);
      assert(point.p10 <= point.p90);
      assert(point.mean >= 0 && point.mean <= 100);
      assert(Number.isFinite(point.damage) && point.damage >= 0);
    }
  }
});

test('invalid or excessively large work is rejected before Wasm execution', async () => {
  for (const options of [
    { runs: 0 }, { runs: 1001 }, { runs: 1.5 }, { runs: '100' },
    { years: 0 }, { years: 31 }, { seed: -1 }, { seed: 2 ** 32 }, { seed: NaN },
  ]) {
    await assert.rejects(() => run(options), /must be an integer/);
  }
  await assert.rejects(() => runSimulation(null), /must be an object/);
});

test('the self-hosted binary loads in Node without injecting a different implementation', async () => {
  const loaded = await runSimulationInline({ seed: 7, runs: 1, years: 1 });
  const injected = await run({ seed: 7, runs: 1, years: 1 });
  assert.deepEqual(loaded, injected);
});
