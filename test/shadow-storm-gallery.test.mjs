import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { collection, filterCollection, artworkUrl, museumUrl } from '../public/gallery/model.js';

const painting = 'shadow-storm.html';
const publicRoot = new URL('../public/', import.meta.url);

test('Shadow Storm is an explicitly titled, searchable game in Digital Pensieve', () => {
  const items = collection([painting, painting]);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Shadow Storm — Thousand Shinobi');
  assert.equal(items[0].category, 'Games & meaning');
  assert.equal(items[0].image, false);
  for (const query of ['Shadow Storm', 'Naruto', '1,000 shadow clones', 'mouse control groups', 'voice Rasengan', 'henge substitution']) {
    assert.deepEqual(filterCollection(items, query, 'Games & meaning').map(item => item.path), [painting]);
  }
});

test('the stable Shadow Storm identifier opens both the direct painting and museum deep link', () => {
  assert.equal(artworkUrl(painting), '/visualizations/shadow-storm.html');
  assert.equal(museumUrl(painting), '/?painting=shadow-storm.html');
  assert.equal(new URL(museumUrl(painting), 'https://digital-pensieve.fly.dev').searchParams.get('painting'), painting);
});

test('the museum painting resolves its application, voice engine, and assets to bundled files', async () => {
  const html = await readFile(new URL('visualizations/shadow-storm.html', publicRoot), 'utf8');
  const base = html.match(/<base\b[^>]*\bhref=["']([^"']+)["']/i)?.[1];
  assert.equal(base, '../shadow-storm/');
  const paintingUrl = new URL('https://digital-pensieve.fly.dev/visualizations/shadow-storm.html');
  const gameBase = new URL(base, paintingUrl);
  const script = html.match(/<script\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1];
  const style = html.match(/<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["']/i)?.[1];
  assert.equal(new URL(script, gameBase).pathname, '/shadow-storm/app.js');
  assert.equal(new URL(style, gameBase).pathname, '/shadow-storm/style.css');
  for (const asset of [script, style, './core.js', './voice.js', './local-voice.js', './voice-worklet.js', './vendor/three.module.min.js', './vendor/voice/vosk.js', './vendor/voice/manifest.json']) {
    const resolved = new URL(asset, gameBase);
    assert.ok(resolved.pathname.startsWith('/shadow-storm/'));
    assert.ok((await stat(new URL(resolved.pathname.slice(1), publicRoot))).size > 0, `${resolved.pathname} must exist locally`);
  }
});
