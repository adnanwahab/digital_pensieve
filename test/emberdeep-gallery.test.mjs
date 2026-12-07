import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { collection, filterCollection, artworkUrl, museumUrl } from '../public/gallery/model.js';

const publicRoot = new URL('../public/', import.meta.url);
const path = 'emberdeep.html';

test('Emberdeep is titled, classified as a game, and searchable by its material simulation', () => {
  const items = collection([path]);
  assert.equal(items.length, 1);
  const [item] = items;
  assert.equal(item.title, 'Emberdeep — Cellular Spellcraft');
  assert.equal(item.category, 'Games & meaning');
  assert.equal(item.image, false);
  assert.ok(item.description.length > 80);
  for (const query of ['Noita', 'cellular automata', 'spells']) {
    assert.deepEqual(filterCollection(items, query, 'Games & meaning').map(item => item.path), [path]);
  }
});

test('the stable Emberdeep painting identifier opens both the artwork and its museum frame', () => {
  assert.equal(artworkUrl(path), '/visualizations/emberdeep.html');
  assert.equal(museumUrl(path), '/?painting=emberdeep.html');
  assert.equal(new URL(museumUrl(path), 'https://museum.example').searchParams.get('painting'), path);
});

test('the generated museum wrapper resolves scripts, styles, and fonts to bundled game files', async () => {
  const wrapperUrl = new URL('http://museum.example/visualizations/emberdeep.html');
  const html = await readFile(new URL('visualizations/emberdeep.html', publicRoot), 'utf8');
  const base = html.match(/<base\b[^>]*\bhref=["']([^"']+)["']/i)?.[1];
  assert.equal(base, '../emberdeep/');
  const gameBase = new URL(base, wrapperUrl);
  const script = html.match(/<script\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1];
  const style = html.match(/<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["']/i)?.[1];
  assert.equal(new URL(script, gameBase).pathname, '/emberdeep/game.js');
  assert.equal(new URL(style, gameBase).pathname, '/emberdeep/style.css');
  const localFile = url => new URL(url.pathname.slice(1), publicRoot);
  for (const url of [new URL(script, gameBase), new URL(style, gameBase)]) {
    assert.ok((await stat(localFile(url))).size > 0, `${url.pathname} must be bundled`);
  }
  const gameSource = await readFile(localFile(new URL(script, gameBase)), 'utf8');
  assert.match(gameSource, /from\s+["']\.\/simulation\.js["']/);
  assert.ok((await stat(localFile(new URL('./simulation.js', gameBase)))).size > 0);
  const css = await readFile(localFile(new URL(style, gameBase)), 'utf8');
  const fonts = [...css.matchAll(/url\(["']?([^)'"\s]+\.woff2)["']?\)/g)].map(match => match[1]);
  assert.ok(fonts.length >= 2, 'the two game fonts should be served locally');
  for (const font of fonts) {
    const url = new URL(font, new URL(style, gameBase));
    assert.ok(url.pathname.startsWith('/emberdeep/assets/'));
    assert.ok((await stat(localFile(url))).size > 0, `${fileURLToPath(localFile(url))} must exist`);
  }
});
