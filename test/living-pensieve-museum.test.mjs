import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { collection, filterCollection, museumUrl, artworkUrl } from '../public/gallery/model.js';
import { framePath, paintingFrameAllow } from '../public/mueseum-mode/painting-links.js';
import { SCENES, generateShape } from '../public/living-pensieve/shapes.js';
import { ParticleEngine } from '../public/living-pensieve/particles.js';

const file = 'living-pensieve.html';
const publicRoot = new URL('../public/', import.meta.url);
const site = 'https://museum.example';

test('Living Pensieve has one searchable memory exhibit and permanent direct/museum links', () => {
  const items = collection([file, file, 'support.json']);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Living Pensieve — Thoughts Made of Light');
  assert.equal(items[0].category, 'Memory & mind');
  for (const query of ['living pensieve', 'WebGPU phoenix', 'memory diagram', 'OpenAI conversation']) {
    assert.deepEqual(filterCollection(items, query, 'Memory & mind').map(item => item.path), [file]);
  }
  assert.equal(artworkUrl(file), '/visualizations/living-pensieve.html');
  assert.equal(framePath(file), artworkUrl(file));
  assert.equal(museumUrl(file), '/?painting=living-pensieve.html');
});

test('only an active original Living Pensieve painting receives microphone delegation', () => {
  const source = artworkUrl(file);
  assert.equal(paintingFrameAllow(file, true, source, site), 'microphone; autoplay; fullscreen');
  assert.equal(paintingFrameAllow(file, true, `${source}?v=1`, site), 'microphone; autoplay; fullscreen');
  for (const active of [false, true]) {
    for (const target of ['about:blank', '/edits/a/file', `${source}?fork=1`, `https://outside.example${source}`]) {
      assert.match(paintingFrameAllow(file, active, target, site), /microphone 'none'/);
    }
  }
  assert.match(paintingFrameAllow(file, false, source, site), /microphone 'none'/);
});

test('the flat exhibit loads local assets and all versioned module imports resolve', async () => {
  const html = await readFile(new URL(`visualizations/${file}`, publicRoot), 'utf8');
  const entry = new URL(`/visualizations/${file}`, site);
  const assetReferences = [...html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="([^"]+)"/g)].map(match => match[1]);
  assert.ok(assetReferences.length >= 3, 'The entry must load its module, stylesheet and icon.');
  const queue = [...assetReferences], checked = new Set();
  while (queue.length) {
    const reference = queue.shift();
    const resolved = new URL(reference, entry);
    assert.equal(resolved.origin, site, `Unexpected external runtime dependency: ${reference}`);
    assert.ok(resolved.pathname.startsWith('/living-pensieve/'), reference);
    if (checked.has(resolved.pathname)) continue;
    checked.add(resolved.pathname);
    const local = new URL(resolved.pathname.slice(1), publicRoot);
    assert.ok((await stat(local)).size > 0, `Missing direct-route asset: ${resolved.pathname}`);
    if (!resolved.pathname.endsWith('.js')) continue;
    const source = await readFile(local, 'utf8');
    for (const [, imported] of source.matchAll(/(?:from\s*|import\s*\()['"](\.{1,2}\/[^'"]+)['"]/g)) {
      queue.push(new URL(imported, resolved).href);
    }
  }
  assert.ok(checked.has('/living-pensieve/particles.js'));
  assert.ok(checked.has('/living-pensieve/shapes.js'));
  assert.match(html, /href="\/visualizations\/living-pensieve\.html"[^>]*target="_blank"/);
  const app = await readFile(new URL('living-pensieve/app.js', publicRoot), 'utf8');
  const endpoints = [...app.matchAll(/fetch\(['"]([^'"]+)['"]/g)].map(match => match[1]);
  assert.ok(endpoints.includes('/api/living-pensieve/config'));
  assert.ok(endpoints.includes('/api/living-pensieve/conversation'));
  assert.ok(endpoints.every(path => path.startsWith('/api/living-pensieve/')), 'The migrated client must not call the old Site API paths.');
  assert.doesNotMatch(html + app, /chatgpt\.site|\/signin-with-chatgpt|api\.openai\.com|sk-[A-Za-z0-9]{20,}/);
});

test('all six ported shapes produce finite, deterministic particle records across a workgroup edge', () => {
  assert.deepEqual(SCENES.map(scene => scene.id), ['presence', 'forest', 'galaxy', 'ocean', 'phoenix', 'constellation']);
  const signatures = new Set();
  for (const scene of SCENES) {
    const data = generateShape(scene.id, 257, 42);
    assert.ok(data instanceof Float32Array);
    assert.equal(data.length, 257 * 8);
    assert.deepEqual(data, generateShape(scene.id, 257, 42));
    assert.ok(data.every(Number.isFinite));
    signatures.add(Buffer.from(data.buffer).toString('base64'));
    for (let offset = 0; offset < data.length; offset += 8) {
      for (const component of data.slice(offset, offset + 3)) assert.ok(Math.abs(component) < 5, scene.id);
      assert.ok(data[offset + 3] > 0, `${scene.id} point scale`);
      for (const color of data.slice(offset + 4, offset + 7)) assert.ok(color >= 0 && color <= 1, `${scene.id} color`);
    }
  }
  assert.equal(signatures.size, 6);
});

test('the native GPU path submits a compute update before drawing the same particle population', async () => {
  const source = await readFile(new URL('living-pensieve/particles.js', publicRoot), 'utf8');
  assert.match(source, /@compute\s+@workgroup_size\(\s*128\s*\)/);
  assert.match(source, /var<storage,\s*read_write>\s+particles/);
  assert.match(source, /particles\[index\]\s*=\s*part/);
  assert.match(source, /createComputePipelineAsync/);
  const calls = [];
  const engine = new ParticleEngine({});
  Object.assign(engine, {
    count: 257, width: 640, height: 480, dpr: 1, pointerWorld: [0, 0, 0],
    uniformBuffer: {}, computePipeline: {}, computeGroup: {}, renderPipeline: {}, renderGroup: {},
    gpuContext: { getCurrentTexture: () => ({ createView: () => ({}) }) },
    device: {
      queue: {
        writeBuffer: () => calls.push(['uniforms']),
        submit: commands => calls.push(['submit', commands.length]),
      },
      createCommandEncoder: () => ({
        beginComputePass: () => ({
          setPipeline() {}, setBindGroup() {},
          dispatchWorkgroups: count => calls.push(['compute', count]),
          end: () => calls.push(['compute-ended']),
        }),
        beginRenderPass: () => ({
          setPipeline() {}, setBindGroup() {},
          draw: (vertices, instances) => calls.push(['draw', vertices, instances]),
          end: () => calls.push(['render-ended']),
        }),
        finish: () => ({}),
      }),
    },
  });
  engine.renderGPU(new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 1 / 60);
  assert.deepEqual(calls, [['uniforms'], ['compute', 3], ['compute-ended'], ['draw', 6, 257], ['render-ended'], ['submit', 1]]);
  // This verifies the GPU orchestration and shipped WGSL; real-device compilation
  // and microphone operation still require browser or native WebGPU testing.
});
