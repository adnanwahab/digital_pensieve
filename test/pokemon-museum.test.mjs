import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { collection, filterCollection, artworkUrl, museumUrl } from '../public/gallery/model.js';
import { framePath, museumLink, paintingFrameAllow, paintingMicrophonePolicy, isVoicePainting } from '../public/mueseum-mode/painting-links.js';
import { POKEMON, TYPE_COLORS } from '../public/kanto-voice/data/pokemon.js';

const exhibit = 'pokemon-voice-particles.html';
const allowed = "microphone; autoplay; fullscreen";
const denied = "microphone 'none'; autoplay 'none'; fullscreen 'self'";

test('Kanto is a single discoverable Pokémon voice game with its permanent filename', () => {
  const items = collection([exhibit, exhibit, 'echo-swarm.html', 'other.html']);
  const matches = filterCollection(items, 'pokemon voice OpenAI WebGPU 150', 'Games & meaning');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].path, exhibit);
  assert.equal(matches[0].title, 'Kanto Voice Particles');
  assert.equal(matches[0].image, false);
  assert.match(matches[0].description, /Mystery Run/);
  assert.match(matches[0].description, /Bulbasaur to Mewtwo/);
});

test('Kanto direct and museum links resolve through the existing filename route', () => {
  assert.equal(artworkUrl(exhibit), '/visualizations/pokemon-voice-particles.html');
  assert.equal(framePath(exhibit), artworkUrl(exhibit));
  assert.equal(museumUrl(exhibit), '/?painting=pokemon-voice-particles.html');
  const link = new URL(museumLink(exhibit, 'https://museum.example'));
  assert.equal(link.origin, 'https://museum.example');
  assert.equal(link.pathname, '/mueseum-mode/');
  assert.equal(link.searchParams.get('painting'), exhibit);
});

test('Kanto roster remains exactly 150 with valid types and local or inline sprite sources', () => {
  assert.deepEqual(POKEMON.map(p => p.id), Array.from({length:150}, (_, i) => i + 1));
  assert.equal(POKEMON[0].name, 'Bulbasaur');
  assert.equal(POKEMON.at(-1).name, 'Mewtwo');
  assert.deepEqual(POKEMON.find(p => p.name === 'Eevee').evolvesTo, [134, 135, 136]);
  for (const p of POKEMON) {
    assert(p.types.length && p.types.every(type => TYPE_COLORS[type]), p.name);
    assert(p.evolvesTo.every(id => Number.isInteger(id) && id >= 1 && id <= 150), p.name);
    assert.equal(typeof p.sprite, 'string');
    assert(!/^https?:/i.test(p.sprite), `${p.name} must not require an external sprite service`);
    if (p.sprite.startsWith('data:')) {
      assert.match(p.sprite, /^data:image\/png;base64,/);
      assert.equal(Buffer.from(p.sprite.split(',')[1], 'base64').subarray(1, 4).toString(), 'PNG');
    } else {
      assert.match(p.sprite, /\.png$/);
    }
  }
});

test('active original HTML paintings, including new games and nested catalog paths, receive microphone delegation', () => {
  for (const file of [exhibit, 'echo-swarm.html', 'voice-warsong-gulch.html', 'voice-arathi-basin.html', 'contraption-lab.html', 'voice-sorcerer.html', 'other.html', 'nested/' + exhibit]) {
    assert.equal(isVoicePainting(file), true);
    assert.equal(paintingFrameAllow(file, true), allowed);
    assert.equal(paintingFrameAllow(file, false), denied);
    for (const source of [
      'https://elsewhere.example/visualizations/' + file,
      '/edits/untrusted-fork/file',
      'about:blank',
      '/visualizations/not-this-painting.html',
      framePath(file) + '?edit=untrusted',
    ]) assert.equal(paintingFrameAllow(file, true, source), denied, source);
  }
  for (const file of ['../outside.html', '/edits/pokemon-voice-particles.html', 'image.png', undefined]) {
    assert.equal(isVoicePainting(file), false);
    assert.equal(paintingFrameAllow(file, true), denied);
  }
});

test('upstream Aurora metadata and its canonical same-origin microphone policy remain intact', () => {
  const [aurora] = collection(['aurora-karaoke.html']);
  assert.equal(aurora.title, 'Aurora Karaoke — Find Your Frequency');
  assert.equal(aurora.category, 'Games & meaning');
  assert.equal(isVoicePainting(aurora.path), true);
  const base = 'https://museum.example';
  const path = '/visualizations/aurora-karaoke.html';
  for (const source of [path, base + path, path + '?demo=1#stage']) {
    assert.equal(paintingMicrophonePolicy(source, {interactive:true,base}), "microphone 'self'");
    assert.equal(paintingFrameAllow(aurora.path, true, source, base), "microphone; autoplay; fullscreen");
    assert.equal(paintingFrameAllow(aurora.path, false, source, base), "microphone 'none'; autoplay 'none'; fullscreen 'self'");
  }
  for (const source of ['https://outside.example' + path, '/edits/untrusted-fork/file', 'about:blank', 'https://user:password@museum.example' + path]) {
    assert.equal(paintingMicrophonePolicy(source, {interactive:true,base}), '');
    assert.equal(paintingFrameAllow(aurora.path, true, source, base), "microphone 'none'; autoplay 'none'; fullscreen 'self'");
  }
});

test('museum selection, overlays, inactive frames and forks revoke voice access before reload', async () => {
  const source = await readFile(new URL('../public/mueseum-mode/index.html', import.meta.url), 'utf8');
  const functions = source.match(/function syncVoicePaintingFrameAccess[\s\S]*?(?=    addEventListener\('museum:viewer-opened')/)?.[0];
  assert(functions, 'the museum must use the shared trusted-voice frame gating');
  const entry = file => ({active:true, iframe:{dataset:{artwork:file,src:framePath(file)},allow:paintingFrameAllow(file,false),src:'about:blank'}});
  const kanto = entry(exhibit), echo = entry('echo-swarm.html'), aurora = entry('aurora-karaoke.html'), ordinary = entry('other.html');
  const battlegrounds = ['voice-warsong-gulch.html', 'voice-arathi-basin.html'].map(entry);
  let viewerOpen = false;
  const context = vm.createContext({
    paintingFrameAllow:(file, active, source) => paintingFrameAllow(file, active, source, 'https://museum.example'), isVoicePainting,
    activeBallotArtwork:exhibit, pensieveOpen:false,
    iframeEntries:[kanto,echo,...battlegrounds,aurora,ordinary],
    document:{getElementById:() => ({open:viewerOpen})},
  });
  vm.runInContext(functions + ';globalThis.refresh = refreshActivePaintingAccess;', context);
  context.refresh();
  assert.equal(kanto.iframe.allow, allowed);
  assert.equal(kanto.iframe.src, framePath(exhibit));
  assert.equal(echo.iframe.allow, denied);
  assert.equal(ordinary.iframe.src, 'about:blank', 'unselected frames must not be reloaded');
  context.activeBallotArtwork = 'echo-swarm.html'; context.refresh();
  assert.equal(kanto.iframe.allow, denied);
  assert.equal(echo.iframe.allow, allowed);
  for (const selected of battlegrounds) {
    context.activeBallotArtwork = selected.iframe.dataset.artwork; context.refresh();
    for (const candidate of [kanto, echo, ...battlegrounds]) {
      assert.equal(candidate.iframe.allow, candidate === selected ? allowed : denied);
    }
    viewerOpen = true; context.refresh();
    assert.equal(selected.iframe.allow, denied);
    viewerOpen = false; context.refresh();
    assert.equal(selected.iframe.allow, allowed);
  }
  context.activeBallotArtwork = 'aurora-karaoke.html'; context.refresh();
  assert.equal(echo.iframe.allow, denied);
  for (const battleground of battlegrounds) assert.equal(battleground.iframe.allow, denied);
  assert.equal(aurora.iframe.allow, "microphone; autoplay; fullscreen");
  viewerOpen = true; context.refresh();
  assert.equal(aurora.iframe.allow, "microphone 'none'; autoplay 'none'; fullscreen 'self'");
  viewerOpen = false; context.activeBallotArtwork = exhibit; context.pensieveOpen = true; context.refresh();
  assert.equal(kanto.iframe.allow, denied);
  context.pensieveOpen = false; kanto.active = false; context.refresh();
  assert.equal(kanto.iframe.allow, denied);
  kanto.active = true; kanto.iframe.dataset.src = '/edits/untrusted-fork/file'; context.refresh();
  assert.equal(kanto.iframe.allow, denied);
  kanto.iframe.dataset.src = framePath(exhibit); context.refresh();
  assert.equal(kanto.iframe.allow, allowed);
});

test('gallery thumbnails remain microphone-denied and the expanded viewer unloads on close', async () => {
  const gallery = await readFile(new URL('../public/gallery/gallery.js', import.meta.url), 'utf8');
  assert.match(gallery, /frame\.setAttribute\('allow', "microphone 'none'; camera 'none'"\)/);
  const museum = await readFile(new URL('../public/mueseum-mode/index.html', import.meta.url), 'utf8');
  assert.match(museum, /frame\.allow = paintingFrameAllow\(file, true\)/);
  assert.match(museum, /dialog\.addEventListener\('close',[\s\S]*?frame\.allow = paintingFrameAllow\(file, false\);[\s\S]*?frame\.src = 'about:blank'/);
  assert.match(museum, /addEventListener\('museum:viewer-opened', refreshActivePaintingAccess\)/);
  assert.match(museum, /addEventListener\('pensieve:open',[\s\S]*?pensieveOpen = true;\s*refreshActivePaintingAccess\(\)/);
});
