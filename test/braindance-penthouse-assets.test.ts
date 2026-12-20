import {describe, expect, test} from 'bun:test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const assetRoot = new URL('../public/braindance/assets/penthouse/', import.meta.url);
const read = (name: string) => readFile(new URL(name, assetRoot));

// Inspect shipped binary data, rather than only checking the generator's source.
function parseGlb(bytes: Buffer) {
  expect(bytes.toString('ascii', 0, 4)).toBe('glTF');
  expect(bytes.readUInt32LE(4)).toBe(2);
  expect(bytes.readUInt32LE(8)).toBe(bytes.length);
  const jsonLength = bytes.readUInt32LE(12);
  expect(bytes.readUInt32LE(16)).toBe(0x4e4f534a);
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  const binHeader = 20 + jsonLength;
  expect(bytes.readUInt32LE(binHeader + 4)).toBe(0x004e4942);
  const binary = bytes.subarray(binHeader + 8);
  expect(bytes.readUInt32LE(binHeader)).toBe(binary.length);
  expect(doc.asset.version).toBe('2.0');
  expect(doc.buffers).toHaveLength(1);
  expect(doc.buffers[0].uri).toBeUndefined();
  expect(doc.buffers[0].byteLength).toBeLessThanOrEqual(binary.length);
  for (const view of doc.bufferViews) {
    expect(view.buffer).toBe(0);
    expect(view.byteLength).toBeGreaterThan(0);
    expect((view.byteOffset || 0) + view.byteLength).toBeLessThanOrEqual(doc.buffers[0].byteLength);
  }
  return {doc, binary};
}

function values(doc: any, binary: Buffer, index: number) {
  const accessor = doc.accessors[index];
  const view = doc.bufferViews[accessor.bufferView];
  const components = {SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4}[accessor.type];
  const component = {
    5121: {size: 1, read: (at: number) => binary.readUInt8(at)},
    5123: {size: 2, read: (at: number) => binary.readUInt16LE(at)},
    5125: {size: 4, read: (at: number) => binary.readUInt32LE(at)},
    5126: {size: 4, read: (at: number) => binary.readFloatLE(at)}
  }[accessor.componentType];
  expect(components).toBeDefined(); expect(component).toBeDefined();
  const stride = view.byteStride || components * component.size;
  const start = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  expect((accessor.byteOffset || 0) + (accessor.count - 1) * stride + components * component.size).toBeLessThanOrEqual(view.byteLength);
  return Array.from({length: accessor.count}, (_, i) =>
    Array.from({length: components}, (_, c) => component.read(start + i * stride + c * component.size)));
}

describe('Bundled original penthouse glTF assets', () => {
  test('registry is rights-cleared, local, compact, and resolves every required hero replacement', async () => {
    const manifest = JSON.parse((await read('manifest.json')).toString());
    expect(manifest.schema).toBe('braindance-assets/1.0');
    expect(new Set(manifest.assets.map((a: any) => a.id))).toEqual(new Set([
      'lounge-chair', 'coffee-table', 'window-assembly', 'clothed-adult', 'decor-group'
    ]));
    let totalBytes = 0;
    for (const asset of manifest.assets) {
      expect(asset.license).toBe('CC0-1.0');
      expect(asset.author.length).toBeGreaterThan(3);
      expect(asset.provenance).toBeTruthy();
      expect(asset.url).toMatch(/^\/braindance\/assets\/penthouse\/[^/]+\.glb$/);
      expect(asset.file).toBe(asset.url.split('/').at(-1));
      expect(asset.dimensions_m).toHaveLength(3);
      expect(asset.dimensions_m.every((v: number) => Number.isFinite(v) && v > 0)).toBe(true);
      const bytes = await read(asset.file);
      totalBytes += bytes.length;
      expect(bytes.length).toBe(asset.bytes);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(asset.sha256);
      const {doc} = parseGlb(bytes);
      expect(doc.scenes[doc.scene || 0].nodes.length).toBeGreaterThan(0);
      // No transitive downloads, private media, or missing texture URLs.
      for (const image of doc.images || []) {
        expect(image.uri).toBeUndefined();
        expect(image.bufferView).toBeNumber();
        expect(image.mimeType).toBe('image/png');
      }
    }
    expect(totalBytes).toBeLessThan(8 * 1024 * 1024);
  });

  test('GLB geometry has valid indices, finite bounds, unit normals, UVs and PBR materials', async () => {
    const manifest = JSON.parse((await read('manifest.json')).toString());
    let texturedMaterials = 0;
    for (const asset of manifest.assets) {
      const {doc, binary} = parseGlb(await read(asset.file));
      let triangleCount = 0, vertexCount = 0;
      for (const mesh of doc.meshes) for (const primitive of mesh.primitives) {
        expect(primitive.mode ?? 4).toBe(4);
        const positions = values(doc, binary, primitive.attributes.POSITION);
        const normals = values(doc, binary, primitive.attributes.NORMAL);
        const uvs = values(doc, binary, primitive.attributes.TEXCOORD_0);
        const indices = values(doc, binary, primitive.indices).flat();
        expect(normals.length).toBe(positions.length);
        expect(uvs.length).toBe(positions.length);
        expect(indices.length % 3).toBe(0);
        expect(indices.every(i => Number.isInteger(i) && i >= 0 && i < positions.length)).toBe(true);
        expect(positions.flat().every(Number.isFinite)).toBe(true);
        expect(uvs.flat().every(Number.isFinite)).toBe(true);
        expect(normals.every(n => Math.abs(Math.hypot(...n) - 1) < 0.02)).toBe(true);
        triangleCount += indices.length / 3;
        vertexCount += positions.length;
        const pbr = doc.materials[primitive.material].pbrMetallicRoughness;
        expect(pbr).toBeDefined();
        expect(pbr.roughnessFactor ?? 1).toBeGreaterThanOrEqual(0);
        expect(pbr.roughnessFactor ?? 1).toBeLessThanOrEqual(1);
        expect(pbr.metallicFactor ?? 1).toBeGreaterThanOrEqual(0);
        expect(pbr.metallicFactor ?? 1).toBeLessThanOrEqual(1);
        if (pbr.baseColorTexture) texturedMaterials++;
      }
      expect(triangleCount).toBeGreaterThan(1000);
      expect(triangleCount).toBeLessThan(120000);
      expect(triangleCount).toBe(asset.triangleCount);
      expect(vertexCount).toBe(asset.vertexCount);
    }
    expect(texturedMaterials).toBeGreaterThanOrEqual(5);
  });
});
