import { describe, expect, test } from 'bun:test';
import { PerspectiveCamera } from '../public/shadow-storm/vendor/three.module.min.js';
import { cloneAtPoint, cloneScreenPoint, clonesInRectangle } from '../public/shadow-storm/selection.js';

function scene() {
  const camera = new PerspectiveCamera(60, 1, .1, 100);
  camera.position.set(0, 5, 15); camera.lookAt(0, 1, 0); camera.updateMatrixWorld();
  return { camera, viewport: { width: 800, height: 800 }, clones: [
    { id: 0, x: -3, y: 0, z: 0, alive: true },
    { id: 1, x: 3, y: 0, z: 0, alive: true },
    { id: 2, x: 0, y: 0, z: 0, alive: false },
    { id: 3, x: 0, y: 0, z: 30, alive: true },
  ] };
}
describe('clone mouse selection', () => {
  test('a rectangle selects only visible clone centers in either drag direction', () => {
    const { camera, viewport, clones } = scene();
    expect(clonesInRectangle(clones, camera, viewport, { x: 0, y: 0 }, { x: 399, y: 800 })).toEqual([0]);
    expect(clonesInRectangle(clones, camera, viewport, { x: 800, y: 800 }, { x: 400, y: 0 })).toEqual([1]);
    expect(clonesInRectangle(clones, camera, viewport, { x: 0, y: 0 }, { x: 800, y: 800 })).toEqual([0, 1]);
  });
  test('clicks find the nearest clone and account for canvas offsets and disguises', () => {
    const { camera, clones } = scene(); const viewport = { left: 100, top: 40, width: 400, height: 400 };
    const target = cloneScreenPoint(clones[1], camera, viewport);
    expect(cloneAtPoint(clones, camera, viewport, target)).toBe(1);
    expect(cloneAtPoint(clones, camera, viewport, { x: 0, y: 0 })).toBe(null);
    clones[1].henge = true;
    const disguise = cloneScreenPoint(clones[1], camera, viewport);
    expect(cloneAtPoint(clones, camera, viewport, disguise)).toBe(1);
    expect(disguise.y).toBeGreaterThan(target.y);
  });
  test('hidden, dead, and behind-camera clones cannot be selected', () => {
    const { camera, viewport, clones } = scene();
    clones[0].hidden = true;
    expect(cloneScreenPoint(clones[0], camera, viewport)).toBe(null);
    expect(cloneScreenPoint(clones[2], camera, viewport)).toBe(null);
    expect(cloneScreenPoint(clones[3], camera, viewport)).toBe(null);
  });
});
