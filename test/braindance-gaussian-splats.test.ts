import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { isGaussianSplatPly, isSplatFilename, validateSplatFile, MAX_SPLAT_BYTES } from '../public/braindance/splat-utils.js';

const header = (...properties) => {
  const rows = [
    'ply', 'format binary_little_endian 1.0', 'element vertex 12',
    ...properties.map(property => 'property float ' + property), 'end_header', ''
  ];
  const data = new TextEncoder().encode(rows.join('\n') + '\0'.repeat(16));
  return data.buffer;
};
const required = ['x','y','z','f_dc_0','f_dc_1','f_dc_2','opacity','scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3'];
const file = (name, size = 1000) => ({name,size});
const read = path => readFile(new URL('../' + path, import.meta.url),'utf8');

describe('Braindance Gaussian splat imports', () => {
  test('distinguishes trained splat PLY from ordinary COLMAP point clouds', () => {
    expect(isGaussianSplatPly(header(...required))).toBe(true);
    expect(isGaussianSplatPly(header('x','y','z','red','green','blue'))).toBe(false);
    expect(isGaussianSplatPly(header(...required.filter(name => name !== 'opacity')))).toBe(false);
    expect(isGaussianSplatPly(new ArrayBuffer(60))).toBe(false);
    expect(isGaussianSplatPly(null)).toBe(false);
  });
  test('only accepts appropriate splat formats and bounded sizes', () => {
    for (const name of ['scene.ply', 'scene.spz', 'scene.splat', 'scene.ksplat']) {
      expect(isSplatFilename(name)).toBe(true);
    }
    for (const name of ['scene.glb', 'scene.obj','scene.ply.zip']) expect(isSplatFilename(name)).toBe(false);
    expect(() => validateSplatFile(file('room.ply'), header(...required))).not.toThrow();
    expect(() => validateSplatFile(file('room.ply'), header('x','y','z'))).toThrow('ordinary point-cloud');
    expect(() => validateSplatFile(file('room.spz', MAX_SPLAT_BYTES + 1), new ArrayBuffer(100))).toThrow('80 MB');
  });
  test('keeps Gaussian splats separate from regular PLY and preserves case import', async () => {
    const app = await read('public/braindance/app.js');
    const viewer = await read('public/braindance/viewer.js');
    expect(app).toContain("format: 'gaussian-splat'");
    expect(app).toContain("viewer.loadSplat");
    expect(viewer).toContain("new SplatMesh({ fileBytes:");
    expect(viewer).toContain("this.splatMesh.dispose()");
    expect(viewer).toContain("o === this.splatMesh");
    expect(app).toContain("manifest.model = { id:");
  });
  test('the museum painting shares the canonical HTML and lazy Spark runtime', async () => {
    const [source, painting] = await Promise.all([read('public/braindance/index.html'),read('public/visualizations/braindance-room-investigator.html')]);
    expect(painting).toBe(source.replace(/<head\b[^>]*>/i,'$&\n  <base href="/braindance/">'));
    expect(source).toContain('id="splat-import-panel"');
    expect(source).toContain('id="splat-input"');
    expect(source).toContain('spark.module.js');
    expect(source).toContain('Training is not yet connected');
    expect(source).toContain('data-gpu-access="private-studio"');
  });
});
