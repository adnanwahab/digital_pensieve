import { Vector3 } from './vendor/three.module.min.js';

const point = new Vector3();
const projected = new Vector3();

// Project a clone's visible torso into CSS pixels, independent of render resolution.
export function cloneScreenPoint(clone, camera, viewport) {
  if (!clone.alive || clone.hidden) return null;
  point.set(clone.x, (clone.y || 0) + (clone.henge ? 1.2 : 1), clone.z);
  projected.copy(point).project(camera);
  if (!Number.isFinite(projected.x + projected.y + projected.z) || projected.z < -1 || projected.z > 1) return null;
  return {
    x: (viewport.left || 0) + (projected.x + 1) * viewport.width / 2,
    y: (viewport.top || 0) + (1 - projected.y) * viewport.height / 2,
    depth: projected.z,
  };
}

export function clonesInRectangle(clones, camera, viewport, start, end) {
  const left = Math.min(start.x, end.x), right = Math.max(start.x, end.x);
  const top = Math.min(start.y, end.y), bottom = Math.max(start.y, end.y);
  const selected = [];
  for (const clone of clones) {
    const p = cloneScreenPoint(clone, camera, viewport);
    if (p && p.x >= left && p.x <= right && p.y >= top && p.y <= bottom) selected.push(clone.id);
  }
  return selected;
}

export function cloneAtPoint(clones, camera, viewport, position, radius = 18) {
  let best = null, score = Infinity;
  for (const clone of clones) {
    const p = cloneScreenPoint(clone, camera, viewport);
    if (!p) continue;
    const distance = Math.hypot(position.x - p.x, position.y - p.y);
    if (distance > radius) continue;
    const candidate = distance + p.depth * .01;
    if (candidate < score) { best = clone.id; score = candidate; }
  }
  return best;
}
