import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { collection, filterCollection, artworkUrl, museumUrl } from '../public/gallery/model.js';
import { paintingFrameAllow, isVoicePainting, framePath, museumLink } from '../public/mueseum-mode/painting-links.js';

const file = 'symphonia-last-seraph.html';
const publicRoot = new URL('../public/', import.meta.url);
const assetPrefix = '/symphonia-last-seraph/';
const origin = 'https://digital-pensieve.fly.dev';

test('Symphonia appears once in the games collection and is searchable by its party, boss and features', () => {
  const items = collection([file, file, 'other.html', 'symphonia-last-seraph/app.js']);
  assert.equal(items.filter(item => item.path === file).length, 1);
  assert.equal(items.length, 2);
  const entry = items.find(item => item.path === file);
  assert.equal(entry.title, 'Symphonia · The Last Seraph');
  assert.equal(entry.category, 'Games & meaning');
  assert.equal(entry.image, false);
  for (const query of [
    'Tales of Symphonia', 'Lloyd', 'Genis', 'Colette', 'Raine', 'Mithos',
    'Three.js WebGPU', 'elemental artes', 'party switching', 'Unison attacks',
    'optional voice incantations', 'Symphonia Mithos WebGPU',
  ]) {
    assert.deepEqual(filterCollection(items, query, 'Games & meaning').map(item => item.path), [file], query);
  }
});

test('Symphonia uses the same canonical painting identifier for direct, gallery and museum links', () => {
  assert.equal(artworkUrl(file), '/visualizations/symphonia-last-seraph.html');
  assert.equal(framePath(file), artworkUrl(file));
  assert.equal(museumUrl(file), '/?painting=symphonia-last-seraph.html');
  assert.equal(museumLink(file, origin), `${origin}/mueseum-mode/?painting=symphonia-last-seraph.html`);
});

test('only the active original Symphonia frame receives microphone permission', () => {
  assert.equal(isVoicePainting(file), true);
  assert.equal(paintingFrameAllow(file, true), 'microphone; autoplay; fullscreen');
  for (const source of [framePath(file), `${origin}${framePath(file)}?v=integration`]) {
    assert.equal(paintingFrameAllow(file, true, source, origin), 'microphone; autoplay; fullscreen');
    assert.match(paintingFrameAllow(file, false, source, origin), /microphone 'none'/);
  }
  for (const source of [
    'about:blank', '/edits/fork/file', `https://outside.example${framePath(file)}`,
    `${framePath(file)}?edit=draft`, `${framePath(file)}?fork=draft`,
  ]) {
    assert.match(paintingFrameAllow(file, true, source, origin), /microphone 'none'/, source);
    assert.match(paintingFrameAllow(file, false, source, origin), /microphone 'none'/, source);
  }
});

test('the flat Symphonia page resolves its stylesheet, entry module and complete vendored module tree', async () => {
  const html = await readFile(new URL('visualizations/' + file, publicRoot), 'utf8');
  const importMap = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(Object.keys(importMap.imports).sort(), ['three', 'three/tsl', 'three/webgpu']);
  const assetPaths = [
    ...Object.values(importMap.imports),
    html.match(/<link rel="stylesheet" href="([^"]+)"/)[1],
    html.match(/<script type="module" src="([^"]+)"/)[1],
  ];
  for (const path of assetPaths) {
    assert.ok(path.startsWith(assetPrefix), `${path} must resolve from the flat visualization route`);
    assert.ok((await stat(new URL(path.slice(1), publicRoot))).size > 0, path);
  }
  let vendorRelativeImports = 0;
  for (const name of [
    'app.js', 'combat.js', 'scene.js', 'audio.js', 'voice.js',
    'vendor/three.webgpu.js', 'vendor/three.tsl.js', 'vendor/three.core.js',
  ]) {
    const url = new URL(assetPrefix.slice(1) + name, publicRoot);
    const source = await readFile(url, 'utf8');
    assert.ok(source.length > 0, name);
    for (const [, relative] of source.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)['"](\.\.?\/[^'"]+)['"]/g)) {
      assert.ok((await stat(new URL(relative, url))).size > 0, `${name}: ${relative}`);
      if (name.startsWith('vendor/')) vendorRelativeImports++;
    }
  }
  assert.ok(vendorRelativeImports > 0, 'the vendored Three.js core imports were checked');
});
