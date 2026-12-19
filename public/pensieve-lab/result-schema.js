/** Display contract for portable synthetic results; no DOM or runtime dependencies. */
const WORLD_IDS = ['baseline', 'flood-policy'];

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

const finite = value => typeof value === 'number' && Number.isFinite(value);
const nonnegative = value => finite(value) && value >= 0;
const bounded = (value, min, max) => finite(value) && value >= min && value <= max;
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const text = (value, max) => typeof value === 'string' && value.length <= max && value.trim().length > 0;

function list(value, minLength, maxLength, predicate) {
  if (!Array.isArray(value) || value.length < minLength || value.length > maxLength) return false;
  // Reading every index also rejects sparse arrays; Array.every() would skip holes.
  for (let index = 0; index < value.length; index++) if (!predicate(value[index], index)) return false;
  return true;
}

function world(value, index, runs, years) {
  if (!object(value) || value.id !== WORLD_IDS[index]
    || !text(value.name, 200) || !text(value.description, 2000)) return false;
  if (!list(value.timeline, years + 1, years + 1, (point, year) => object(point)
    && point.year === year
    && bounded(point.mean, 0, 100)
    && bounded(point.p10, 0, 100) && bounded(point.p90, 0, 100) && point.p10 <= point.p90
    && nonnegative(point.damage) && nonnegative(point.cost))) return false;
  // A skewed sample can have its mean outside the 10th–90th percentile band.
  if (!list(value.samples, runs, runs, sample => bounded(sample, 0, 100))) return false;
  const metrics = value.metrics;
  if (!object(metrics) || !bounded(metrics.resilience, 0, 100)
    || !nonnegative(metrics.damage) || !nonnegative(metrics.cost)) return false;
  const final = value.timeline[years];
  return metrics.resilience === final.mean && metrics.damage === final.damage && metrics.cost === final.cost;
}

function comparison(value, runs) {
  return object(value)
    && value.baseline === WORLD_IDS[0] && value.policy === WORLD_IDS[1]
    && value.pairedRuns === runs
    && bounded(value.resilienceDelta, -100, 100)
    && finite(value.damageAvoided) && finite(value.additionalCost) && finite(value.netBenefit)
    && bounded(value.improvedShare, 0, 100)
    && list(value.differences, runs, runs, difference => bounded(difference, -100, 100));
}

function model(value) {
  return object(value) && text(value.name, 200) && text(value.disclaimer, 4000)
    && object(value.units)
    && ['resilience', 'damage', 'cost'].every(key => text(value.units[key], 200))
    && list(value.assumptions, 1, 64, assumption => text(assumption, 4000));
}

/**
 * Reject malformed imports before they reach charts or comparison commands.
 * This checks the display contract, not provenance: an imported engine label
 * does not prove that its values were computed by the bundled Wasm module.
 */
export function isSimulationResult(data) {
  try {
    return object(data) && data.engine === 'WebAssembly'
      && typeof data.engineVersion === 'string' && /^[0-9A-Za-z][0-9A-Za-z.+_-]{0,63}$/.test(data.engineVersion)
      && integer(data.seed, 0, 0xffffffff)
      && integer(data.runs, 1, 1000) && integer(data.years, 1, 30)
      && list(data.worlds, 2, 2, (value, index) => world(value, index, data.runs, data.years))
      && comparison(data.comparison, data.runs)
      && model(data.model);
  } catch {
    // The predicate stays safe even when callers supply non-JSON objects.
    return false;
  }
}
