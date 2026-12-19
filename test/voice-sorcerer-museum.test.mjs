import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { collection, filterCollection, artworkUrl, museumUrl } from '../public/gallery/model.js';
import { paintingFrameAllow, isVoicePainting, framePath } from '../public/mueseum-mode/painting-links.js';
import { COMBOS, initialState, applyCommand } from '../public/voice-sorcerer/spells.js';

const file = 'voice-sorcerer.html';
const publicRoot = new URL('../public/', import.meta.url);

test('Voice Sorcerer is discoverable by its name, technology and spells in the games collection', () => {
  const items = collection([file, file, 'other.html']);
  const matches = filterCollection(items, 'voice sorcerer WebGPU dragon', 'Games & meaning');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].path, file);
  assert.equal(matches[0].title, 'Voice Sorcerer');
  assert.equal(artworkUrl(file), '/visualizations/voice-sorcerer.html');
  assert.equal(framePath(file), artworkUrl(file));
  assert.equal(museumUrl(file), '/?painting=voice-sorcerer.html');
});

test('only the active original Voice Sorcerer frame receives microphone permission', () => {
  assert.equal(isVoicePainting(file), true);
  assert.equal(paintingFrameAllow(file, true), 'microphone; autoplay; fullscreen');
  for (const source of [framePath(file), 'about:blank', '/edits/fork/file', 'https://outside.example/visualizations/voice-sorcerer.html']) {
    assert.match(paintingFrameAllow(file, false, source), /microphone 'none'/);
  }
  for (const source of ['about:blank', '/edits/fork/file', 'https://outside.example/visualizations/voice-sorcerer.html']) {
    assert.match(paintingFrameAllow(file, true, source), /microphone 'none'/);
  }
  assert.equal(paintingFrameAllow('other.html', true), 'microphone; autoplay; fullscreen');
});

test('the flat museum route resolves its stylesheet, entry module, import map and relative modules', async () => {
  const html = await readFile(new URL('visualizations/' + file, publicRoot), 'utf8');
  const importMap = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  const assetPaths = [
    ...Object.values(importMap.imports),
    html.match(/<link rel="stylesheet" href="([^"]+)"/)[1],
    html.match(/<script type="module" src="([^"]+)"/)[1],
  ];
  for (const path of assetPaths) {
    assert.ok(path.startsWith('/voice-sorcerer/'), `${path} must work from the flat visualization route`);
    assert.ok((await stat(new URL(path.slice(1), publicRoot))).size > 0, path);
  }
  for (const name of ['app.js', 'engine.js', 'engine-shapes.js', 'spells.js']) {
    const url = new URL('voice-sorcerer/' + name, publicRoot);
    const source = await readFile(url, 'utf8');
    for (const [, relative] of source.matchAll(/(?:from\s*|import\s*\()['"](\.\.?\/[^'"]+)['"]/g)) {
      assert.ok((await stat(new URL(relative, url))).size > 0, `${name}: ${relative}`);
    }
  }
});

test('all discoverable recipes survive the museum module import and preserve burst continuity', () => {
  for (const combo of COMBOS) {
    const result = applyCommand(combo.command, { ...initialState, burst: 8 });
    assert.equal(result.recognized, true);
    assert.equal(result.combo?.id, combo.id);
    assert.ok(result.state.burst >= 8);
  }
  const frozen = applyCommand('form a dragon, ignite, add a vortex, freeze').state;
  assert.equal(frozen.form, 'dragon');
  assert.equal(frozen.force, 'vortex');
  assert.equal(frozen.frozen, true);
  assert.equal(applyCommand('do not thaw', frozen).state, frozen);
});
