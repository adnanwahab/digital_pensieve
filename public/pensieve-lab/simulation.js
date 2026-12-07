/**
 * Synthetic paired-future simulation. The numeric model executes in Wasm;
 * JavaScript validates inputs and aggregates the output into chart-ready bands.
 * Deliberately not calibrated to any real city, climate, or policy outcome.
 */
export const ENGINE_VERSION = '1.0.0';
export const SIMULATION_LIMITS = Object.freeze({ maxRuns: 1000, maxYears: 30, maxSeed: 0xffffffff });
let defaultModule;

export function validateSimulationOptions(options = {}) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('Simulation options must be an object.');
  }
  const seed = options.seed ?? 42;
  const runs = options.runs ?? 100;
  const years = options.years ?? 10;
  for (const [name, value, min, max] of [
    ['seed', seed, 0, SIMULATION_LIMITS.maxSeed],
    ['runs', runs, 1, SIMULATION_LIMITS.maxRuns],
    ['years', years, 1, SIMULATION_LIMITS.maxYears],
  ]) {
    if (!Number.isSafeInteger(value) || value < min || value > max) {
      throw new RangeError(`${name} must be an integer from ${min} to ${max}.`);
    }
  }
  return { seed, runs, years };
}

async function compileModule(wasmBytes) {
  if (wasmBytes) return WebAssembly.compile(wasmBytes);
  if (!defaultModule) {
    defaultModule = (async () => {
      const url = new URL('./simulation.wasm', import.meta.url);
      let bytes;
      if (url.protocol === 'file:' && typeof process !== 'undefined' && process.versions?.node) {
        const { readFile } = await import('node:fs/promises');
        bytes = await readFile(url);
      } else {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Could not load the simulation engine (${response.status}).`);
        bytes = await response.arrayBuffer();
      }
      return WebAssembly.compile(bytes);
    })().catch(error => { defaultModule = undefined; throw error; });
  }
  return defaultModule;
}

const rounded = value => Math.round(value * 1000) / 1000;
const mean = values => values.reduce((total, value) => total + value, 0) / values.length;
function quantile(sorted, probability) {
  const position = (sorted.length - 1) * probability;
  const low = Math.floor(position);
  return sorted[low] + (sorted[Math.min(low + 1, sorted.length - 1)] - sorted[low]) * (position - low);
}

/** Direct Wasm execution for the dedicated Worker and for Node/Bun tests. */
export async function runSimulationInline(options = {}) {
  const { seed, runs, years } = validateSimulationOptions(options);
  if (typeof WebAssembly === 'undefined') throw new Error('This browser does not support WebAssembly.');
  const module = await compileModule(options.wasmBytes);
  const instance = await WebAssembly.instantiate(module);
  const rowCount = instance.exports.simulate(seed, runs, years);
  const values = new Int32Array(instance.exports.memory.buffer, 0, rowCount * 6);
  const worlds = [
    { id: 'baseline', name: 'Baseline', description: 'Current protection; no additional flood investment.' },
    { id: 'flood-policy', name: 'Flood policy', description: 'Modeled flood losses reduced 60%, with upfront and annual investment.' },
  ].map((world, worldIndex) => {
    const timeline = [];
    let samples;
    for (let year = 0; year <= years; year++) {
      const scores = [], losses = [], costs = [];
      for (let run = 0; run < runs; run++) {
        const start = (run * (years + 1) + year) * 6;
        scores.push(values[start + worldIndex] / 100);
        losses.push(values[start + 2 + worldIndex] / 100);
        costs.push(values[start + 4 + worldIndex] / 100);
      }
      const sorted = [...scores].sort((a, b) => a - b);
      timeline.push({
        year, mean: rounded(mean(scores)), p10: rounded(quantile(sorted, 0.1)),
        p90: rounded(quantile(sorted, 0.9)), damage: rounded(mean(losses)), cost: rounded(mean(costs)),
      });
      if (year === years) samples = scores;
    }
    const final = timeline.at(-1);
    return { ...world, timeline, metrics: { resilience: final.mean, damage: final.damage, cost: final.cost }, samples };
  });
  const [baseline, policy] = worlds;
  const differences = policy.samples.map((score, i) => rounded(score - baseline.samples[i]));
  const damageAvoided = rounded(baseline.metrics.damage - policy.metrics.damage);
  const additionalCost = rounded(policy.metrics.cost - baseline.metrics.cost);
  return {
    engine: 'WebAssembly', engineVersion: ENGINE_VERSION, seed, runs, years,
    worlds,
    comparison: {
      baseline: 'baseline', policy: 'flood-policy', pairedRuns: runs,
      resilienceDelta: rounded(mean(differences)), damageAvoided, additionalCost,
      netBenefit: rounded(damageAvoided - additionalCost),
      improvedShare: rounded(differences.filter(value => value > 0).length / runs * 100),
      differences,
    },
    model: {
      name: 'Synthetic flood resilience',
      disclaimer: 'Illustrative synthetic model. These are simulated outcomes, not forecasts or measured policy effects.',
      units: { resilience: 'index (0–100)', damage: 'cumulative synthetic loss units', cost: 'cumulative synthetic investment units' },
      assumptions: [
        'Baseline and flood-policy futures use identical weather and recovery draws for each seed and run.',
        'Flood protection reduces modeled storm losses by 60%; this is an assumption, not an estimate.',
        'The policy costs 6 investment units upfront and 0.7 per year; baseline has zero additional investment.',
        'Resilience starts between 72 and 84, recovers 1.5–4.5 points annually, and is reduced by losses and policy costs.',
        'All model updates use integer hundredths with a seeded 32-bit linear congruential generator.',
      ],
    },
  };
}

/** Browser UI entry point. One Worker computes the whole batch, then exits. */
export async function runSimulation(options = {}) {
  const clean = validateSimulationOptions(options);
  if (options.wasmBytes || typeof document === 'undefined' || typeof Worker === 'undefined') {
    return runSimulationInline({ ...clean, wasmBytes: options.wasmBytes });
  }
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./simulation-worker.js', import.meta.url), { type: 'module' });
    const timer = setTimeout(() => finish(new Error('The simulation timed out. Try fewer futures.')), 30000);
    function finish(error, result) {
      clearTimeout(timer);
      worker.terminate();
      if (error) reject(error); else resolve(result);
    }
    worker.onmessage = ({ data }) => {
      if (data.ok) finish(null, data.result);
      else finish(new Error(data.error || 'The simulation failed.'));
    };
    worker.onerror = event => {
      event.preventDefault();
      finish(new Error(event.message || 'The simulation Worker could not start.'));
    };
    worker.postMessage(clean);
  });
}
