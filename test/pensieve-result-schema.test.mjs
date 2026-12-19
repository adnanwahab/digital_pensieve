import assert from 'node:assert/strict';
import test from 'node:test';
import { isSimulationResult } from '../public/pensieve-lab/result-schema.js';
import { runSimulationInline } from '../public/pensieve-lab/simulation.js';

const valid = await runSimulationInline({ seed: 42, runs: 100, years: 10 });

function rejectsChange(change, message) {
  const value = structuredClone(valid);
  change(value);
  assert.equal(isSimulationResult(value), false, message);
}

test('real Wasm output satisfies the display contract at minimum, default, and maximum bounds', async () => {
  assert.equal(isSimulationResult(valid), true);
  for (const options of [
    { seed: 0, runs: 1, years: 1 },
    { seed: 0xffffffff, runs: 1000, years: 30 },
  ]) assert.equal(isSimulationResult(await runSimulationInline(options)), true);
  assert.equal(isSimulationResult(JSON.parse(JSON.stringify(valid))), true, 'Portable JSON round-trip remains valid.');
});

test('engine identity, bounded version text, and integer run parameters are required', () => {
  for (const [key, values] of Object.entries({
    seed: [-1, 0x100000000, 1.5, '42', NaN, Infinity],
    runs: [0, 1001, 0.5, '100'],
    years: [0, 31, 1e308, '10'],
    engine: ['JavaScript', '', null],
    engineVersion: ['', ' '.repeat(10), '1'.repeat(65), '<b>1.0</b>', 1, null],
  })) for (const value of values) rejectsChange(data => { data[key] = value; }, `${key}: ${String(value)}`);
  const futureVersion = structuredClone(valid);
  futureVersion.engineVersion = '1.2.3-beta.1+build_42';
  assert.equal(isSimulationResult(futureVersion), true);
});

test('worlds must appear exactly once in the baseline then flood-policy order', () => {
  rejectsChange(data => { data.worlds[1].id = 'baseline'; }, 'Duplicate IDs.');
  rejectsChange(data => { data.worlds.reverse(); }, 'Reversed worlds would mislabel index-based comparisons.');
  rejectsChange(data => { data.worlds[0].id = 'different-world'; });
  rejectsChange(data => { data.worlds.push(data.worlds[0]); });
  rejectsChange(data => { data.worlds[0] = null; });
  rejectsChange(data => { delete data.worlds[0]; }, 'Sparse world arrays are invalid.');
});

test('timelines use consecutive bounded years and finite bounded scores', () => {
  for (const key of ['mean', 'p10', 'p90']) {
    for (const value of [-1, 101, NaN, Infinity, '50']) {
      rejectsChange(data => { data.worlds[0].timeline[1][key] = value; }, `${key}: ${String(value)}`);
    }
  }
  for (const value of [0, 1.5, 1e308, '1']) {
    rejectsChange(data => { data.worlds[0].timeline[1].year = value; }, `Incorrect year: ${String(value)}`);
  }
  rejectsChange(data => { data.worlds[0].timeline.pop(); });
  rejectsChange(data => { data.worlds[0].timeline[1] = null; });
  rejectsChange(data => { delete data.worlds[0].timeline[1]; });
  rejectsChange(data => { Object.assign(data.worlds[0].timeline[1], { p10: 90, p90: 80 }); });
  const skewed = structuredClone(valid);
  // 99 zeros and one 100 have mean 1 but both selected percentiles equal zero.
  Object.assign(skewed.worlds[0].timeline[0], { mean: 1, p10: 0, p90: 0 });
  assert.equal(isSimulationResult(skewed), true, 'The mean need not lie inside the percentile band.');
});

test('loss and investment are nonnegative finite values and final metrics agree with the chart', () => {
  for (const key of ['damage', 'cost']) {
    for (const value of [-1, NaN, Infinity, '0']) {
      rejectsChange(data => { data.worlds[0].timeline[1][key] = value; });
      rejectsChange(data => { data.worlds[0].metrics[key] = value; });
    }
  }
  for (const value of [-1, 101, NaN, Infinity, '50']) {
    rejectsChange(data => { data.worlds[0].metrics.resilience = value; });
  }
  rejectsChange(data => { data.worlds[0].metrics = null; });
  rejectsChange(data => { data.worlds[0].metrics.resilience += 1; }, 'Summary must describe the final plotted year.');
  rejectsChange(data => { data.worlds[0].metrics.damage += 1; });
  rejectsChange(data => { data.worlds[0].metrics.cost += 1; });
});

test('paired samples and comparison metadata have bounded values and matching run counts', () => {
  rejectsChange(data => { data.worlds[0].samples.pop(); });
  rejectsChange(data => { data.worlds[0].samples[0] = 101; });
  rejectsChange(data => { delete data.worlds[0].samples[0]; });
  rejectsChange(data => { data.comparison = null; });
  rejectsChange(data => { data.comparison.baseline = 'flood-policy'; });
  rejectsChange(data => { data.comparison.policy = 'baseline'; });
  rejectsChange(data => { data.comparison.pairedRuns = 99; });
  rejectsChange(data => { data.comparison.differences.pop(); });
  rejectsChange(data => { data.comparison.differences[0] = -101; });
  for (const key of ['resilienceDelta', 'damageAvoided', 'additionalCost', 'netBenefit', 'improvedShare']) {
    for (const value of [NaN, Infinity, '0', null]) rejectsChange(data => { data.comparison[key] = value; });
  }
  for (const value of [-1, 101]) rejectsChange(data => { data.comparison.improvedShare = value; });
  for (const value of [-101, 101]) rejectsChange(data => { data.comparison.resilienceDelta = value; });
  const worsePolicy = structuredClone(valid);
  worsePolicy.comparison.resilienceDelta = -12;
  worsePolicy.comparison.damageAvoided = -2;
  worsePolicy.comparison.netBenefit = -5;
  assert.equal(isSimulationResult(worsePolicy), true, 'Comparison deltas may be negative.');
});

test('model labels and assumptions are text with bounded counts and sizes', () => {
  rejectsChange(data => { data.worlds[0].name = { html: 'wrong type' }; });
  rejectsChange(data => { data.worlds[0].description = 'x'.repeat(2001); });
  rejectsChange(data => { data.model = null; });
  rejectsChange(data => { data.model.name = ''; });
  rejectsChange(data => { data.model.disclaimer = []; });
  rejectsChange(data => { data.model.units.cost = 10; });
  rejectsChange(data => { data.model.assumptions = 'Not an array'; });
  rejectsChange(data => { data.model.assumptions = []; });
  rejectsChange(data => { data.model.assumptions = Array(2); });
  rejectsChange(data => { data.model.assumptions = ['valid', null]; });
  rejectsChange(data => { data.model.assumptions = Array(65).fill('An assumption'); });
  rejectsChange(data => { data.model.assumptions = ['x'.repeat(4001)]; });
});

test('malformed inputs return a boolean without mutating valid records or throwing', () => {
  for (const input of [null, undefined, true, 42, 'result', [], {}, new Date(), () => {}]) {
    assert.equal(isSimulationResult(input), false);
  }
  const invalidAccessor = { get engine() { throw new Error('Untrusted accessor.'); } };
  assert.equal(isSimulationResult(invalidAccessor), false);
  const before = structuredClone(valid);
  assert.equal(isSimulationResult(valid), true);
  assert.deepEqual(valid, before);
});
