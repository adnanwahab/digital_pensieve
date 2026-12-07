import { expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { ariaSceneId, ariaToViewer, pointsToPLY, trajectoryAt, validateTrajectory } from '../public/braindance/aria-model.js';

test('Aria points become a measured binary PLY with a rigid Z-up to Y-up rotation', () => {
  const input = new Float32Array([1, 2, 3, -4, 5, 6]);
  const ply = pointsToPLY(input.buffer);
  const bytes = new Uint8Array(ply);
  const header = new TextDecoder().decode(bytes).split('end_header\n')[0] + 'end_header\n';
  expect(header).toContain('format binary_little_endian 1.0');
  expect(header).toContain('element vertex 2');
  expect(header).toContain('color encodes height, not RGB');
  const vertices = new DataView(ply, new TextEncoder().encode(header).length);
  expect([0, 4, 8].map(offset => vertices.getFloat32(offset, true))).toEqual([1, 3, -2]);
  expect([15, 19, 23].map(offset => vertices.getFloat32(offset, true))).toEqual([-4, 6, -5]);
  expect(ariaToViewer(1, 2, 3)).toEqual([1, 3, -2]);
  expect(ply.byteLength).toBe(new TextEncoder().encode(header).length + 30);
  expect(() => pointsToPLY(new ArrayBuffer(0))).toThrow();
  expect(() => pointsToPLY(new ArrayBuffer(13))).toThrow();
  expect(() => pointsToPLY(new Float32Array([NaN, 0, 0]).buffer)).toThrow();
});

test('recorded trajectory scrubbing interpolates positions and clamps to capture bounds', () => {
  const samples = [[0, 1, 2, 3, 0, 0, 0, 1], [4, 5, 6, 7, 0, 0, 0, 1]];
  expect(validateTrajectory({ samples })).toEqual(samples);
  expect(trajectoryAt(samples, 2)).toEqual([3, 4, 5]);
  expect(trajectoryAt(samples, -10)).toEqual([1, 2, 3]);
  expect(trajectoryAt(samples, 20)).toEqual([5, 6, 7]);
  expect(trajectoryAt([], 0)).toBeNull();
  expect(() => validateTrajectory({ samples: [[1, 0, 0, 0], [0, 0, 0, 0]] })).toThrow();
  expect(() => validateTrajectory({ samples: [[0, Infinity, 0, 0]] })).toThrow();
  expect(ariaSceneId('sunroom')).toBe('aria-v0.2:sunroom');
});

test('all twelve scene previews are bounded, finite and have complete source provenance', async () => {
  const dataRoot = new URL('../public/braindance/data/', import.meta.url);
  const catalog = JSON.parse(await readFile(new URL('catalog.json', dataRoot), 'utf8'));
  expect(catalog.scenes).toHaveLength(12);
  expect(catalog.totals.bytes).toBe(133175851568);
  expect(catalog.totals.byKind.video_main_rgb).toBe(17976700569);
  let derivedBytes = 0;
  for (const scene of catalog.scenes) {
    expect(scene.preview.pointCount).toBeGreaterThan(0);
    expect(scene.preview.pointCount).toBeLessThanOrEqual(60000);
    expect(Object.keys(scene.assets)).toHaveLength(7);
    expect(scene.totalBytes).toBe(Object.values(scene.assets).reduce((sum: number, asset: any) => sum + asset.bytes, 0));
    for (const asset of Object.values(scene.assets) as any[]) {
      expect(asset.sha1).toMatch(/^[0-9a-f]{40}$/);
      expect(new URL(asset.url).protocol).toBe('https:');
    }
    const points = await readFile(new URL(`${scene.id}/points.bin`, dataRoot));
    const trajectoryBytes = await readFile(new URL(`${scene.id}/trajectory.json`, dataRoot));
    expect(points.byteLength).toBe(scene.preview.pointCount * 12);
    const view = new DataView(points.buffer, points.byteOffset, points.byteLength);
    let allFinite = true;
    for (let offset = 0; offset < points.byteLength; offset += 4) allFinite &&= Number.isFinite(view.getFloat32(offset, true));
    expect(allFinite).toBe(true);
    const trajectory = JSON.parse(trajectoryBytes.toString());
    expect(validateTrajectory(trajectory).length).toBeGreaterThan(1);
    expect(trajectory.samples.length).toBeLessThanOrEqual(10000);
    expect(trajectory.samples.at(-1)[0]).toBe(scene.preview.durationSeconds);
    derivedBytes += points.byteLength + trajectoryBytes.byteLength;
  }
  expect(derivedBytes).toBeLessThan(30_000_000);
});
