import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { collection, filterCollection, artworkUrl, museumUrl } from '../public/gallery/model.js';
import { framePath, museumLink, paintingFrameAllow, isVoicePainting } from '../public/mueseum-mode/painting-links.js';

const games = [
  {
    file: 'voice-warsong-gulch.html',
    title: 'Warsong Gulch — Voice Battleground',
    query: 'voice capture flag spells',
    objective: /capture-the-flag/,
  },
  {
    file: 'voice-arathi-basin.html',
    title: 'Arathi Basin — Voice Battleground',
    query: 'voice Blacksmith resources',
    objective: /1,500 resources/,
  },
];

for (const game of games) {
  test(`${game.title} is discoverable in the games collection`, () => {
    const items = collection([...games.map(item => item.file), game.file, 'other.html']);
    const matches = filterCollection(items, game.query, 'Games & meaning');
    assert.equal(matches.length, 1);
    assert.equal(matches[0].path, game.file);
    assert.equal(matches[0].title, game.title);
    assert.equal(matches[0].image, false);
    assert.match(matches[0].description, game.objective);
    assert.match(matches[0].description, /one hundred spells|one hundred class spells/i);
  });

  test(`only the active original ${game.file} frame receives microphone permission`, () => {
    const original = framePath(game.file);
    const allowed = "microphone 'self'; autoplay 'self'; fullscreen 'self'";
    assert.equal(paintingFrameAllow(game.file, true), allowed);
    assert.equal(paintingFrameAllow(game.file, true, original), allowed);
    assert.match(paintingFrameAllow(game.file), /microphone 'none'/);
    assert.match(paintingFrameAllow(game.file, false, original), /microphone 'none'/);

    const sources = [
      `https://elsewhere.example${original}`,
      `//elsewhere.example${original}`,
      '/edits/fork/file',
      `/visualizations/forks/${game.file}`,
      framePath(games.find(item => item.file !== game.file).file),
      'about:blank',
    ];
    for (const source of sources) {
      assert.match(paintingFrameAllow(game.file, true, source), /microphone 'none'/, source);
    }
  });
}

test('both battlegrounds retain direct and museum filename routes', () => {
  for (const { file } of games) {
    assert.equal(artworkUrl(file), `/visualizations/${file}`);
    assert.equal(framePath(file), `/visualizations/${file}`);
    assert.equal(museumUrl(file), `/?painting=${file}`);
    const link = new URL(museumLink(file, 'https://museum.example'));
    assert.equal(link.pathname, '/mueseum-mode/');
    assert.equal(link.searchParams.get('painting'), file);
  }
});

test('gallery previews deny microphone and the active museum viewer unloads on close', async () => {
  const [gallery, museum] = await Promise.all([
    readFile(new URL('../public/gallery/gallery.js', import.meta.url), 'utf8'),
    readFile(new URL('../public/mueseum-mode/index.html', import.meta.url), 'utf8'),
  ]);
  assert.match(gallery, /frame\.setAttribute\('allow', "microphone 'none'; camera 'none'"\)/);
  assert.match(museum, /frame\.allow = paintingFrameAllow\(file, true\)/);
  assert.match(museum, /dialog\.addEventListener\('close',[\s\S]*?frame\.allow = paintingFrameAllow\(file, false\);[\s\S]*?frame\.src = 'about:blank'/);

  // The nearby-painting path must apply the same policy to both new games.
  const access = museum.match(/function syncVoicePaintingFrameAccess\(entry, active = entry\.active\)\{([\s\S]*?)\n    \}/)?.[1];
  assert.ok(access, 'The active-painting access hook must remain wired into the museum.');
  assert.match(access, /if \(!isVoicePainting\(iframe\.dataset\.artwork\)\) return false/);
  for (const { file } of games) assert.equal(isVoicePainting(file), true, file);
  assert.match(access, /active && activeBallotArtwork === iframe\.dataset\.artwork/);
  assert.match(access, /!pensieveOpen && !document\.getElementById\('painting-viewer'\)\?\.open/);
  assert.match(access, /paintingFrameAllow\(iframe\.dataset\.artwork, selected, iframe\.dataset\.src\)/);
  assert.match(museum, /addEventListener\('museum:viewer-opened', refreshActivePaintingAccess\)/);
  assert.match(museum, /addEventListener\('museum:viewer-closed', refreshActivePaintingAccess\)/);
});
