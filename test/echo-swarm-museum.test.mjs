import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { collection, filterCollection, artworkUrl, museumUrl } from '../public/gallery/model.js';
import { framePath, museumLink, paintingFrameAllow } from '../public/mueseum-mode/painting-links.js';

test('Echo Swarm is discoverable by voice, particles and trials in the games collection', () => {
  const items = collection(['echo-swarm.html', 'echo-swarm.html', 'other.html']);
  const matches = filterCollection(items, 'voice particle trials OpenAI', 'Games & meaning');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].path, 'echo-swarm.html');
  assert.equal(matches[0].title, 'Echo Swarm');
  assert.equal(matches[0].image, false);
  assert.match(matches[0].description, /five Echo Trials/);
});

test('Echo Swarm retains the existing direct and 3D museum filename routes', () => {
  assert.equal(artworkUrl('echo-swarm.html'), '/visualizations/echo-swarm.html');
  assert.equal(framePath('echo-swarm.html'), '/visualizations/echo-swarm.html');
  assert.equal(museumUrl('echo-swarm.html'), '/?painting=echo-swarm.html');
  const link = new URL(museumLink('echo-swarm.html', 'https://museum.example'));
  assert.equal(link.pathname, '/mueseum-mode/');
  assert.equal(link.searchParams.get('painting'), 'echo-swarm.html');
});

test('only the active original Echo Swarm frame receives same-origin microphone permission', () => {
  assert.equal(paintingFrameAllow('echo-swarm.html', true), "microphone; autoplay; fullscreen");
  assert.match(paintingFrameAllow('echo-swarm.html', false), /microphone 'none'/);
  for (const source of ['https://elsewhere.example/visualizations/echo-swarm.html', '/edits/fork/file', 'about:blank']) {
    assert.match(paintingFrameAllow('echo-swarm.html', true, source), /microphone 'none'/);
  }
  assert.equal(paintingFrameAllow('other.html', true), 'microphone; autoplay; fullscreen');
});

test('gallery previews deny microphone while the active viewer unloads on close', async () => {
  const gallery = await readFile(new URL('../public/gallery/gallery.js', import.meta.url), 'utf8');
  assert.match(gallery, /frame\.setAttribute\('allow', "microphone 'none'; camera 'none'"\)/);
  const museum = await readFile(new URL('../public/mueseum-mode/index.html', import.meta.url), 'utf8');
  assert.match(museum, /frame\.allow = paintingFrameAllow\(file, true\)/);
  assert.match(museum, /dialog\.addEventListener\('close',[\s\S]*?frame\.src = 'about:blank'/);
  assert.match(museum, /activeBallotArtwork === iframe\.dataset\.artwork/);
  assert.match(museum, /!document\.getElementById\('painting-viewer'\)\?\.open/);
  assert.match(museum, /&& !pensieveOpen/);
  assert.match(museum, /addEventListener\('pensieve:open',[\s\S]*?pensieveOpen = true;\s*refreshActivePaintingAccess\(\)/);
  assert.match(museum, /addEventListener\('pensieve:close',[\s\S]*?pensieveOpen = false;\s*refreshActivePaintingAccess\(\)/);
});
