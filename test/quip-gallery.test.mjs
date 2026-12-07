import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { artworkUrl, categoryFor, collection, descriptionFor, filterCollection, museumUrl, titleFor } from '../public/gallery/model.js';
import { framePath, museumLink } from '../public/mueseum-mode/painting-links.js';

const artwork = 'witty-banter-simulator.html';
const origin = 'https://digital-pensieve.example';
const pageUrl = new URL(artworkUrl(artwork), origin);
const publicRoot = new URL('../public/', import.meta.url);
const readPublic = path => readFile(new URL(path.replace(/^\//, ''), publicRoot), 'utf8');

test('Quip is named, described, categorized, and searchable in the collection', () => {
  assert.equal(titleFor(artwork), 'Quip — Witty Banter Simulator');
  assert.equal(categoryFor(artwork), 'Games & meaning');
  const description = descriptionFor(artwork);
  for (const feature of ['four personalities', 'five scenes', 'adjustable sass', 'suggested comebacks', 'autoplay', 'browser-local', 'scripted']) {
    assert.ok(description.includes(feature), `The gallery should describe ${feature}.`);
  }
  const items = collection([artwork, 'unrelated.html']);
  for (const query of ['Quip', 'witty banter', 'suggested comebacks', 'autoplay']) {
    assert.deepEqual(filterCollection(items, query, 'Games & meaning').map(item => item.path), [artwork]);
  }
  assert.deepEqual(filterCollection(items, 'Quip', 'Science & discovery'), []);
});

test('direct, frame, and museum links retain the permanent artwork filename', () => {
  assert.equal(artworkUrl(artwork), '/visualizations/witty-banter-simulator.html');
  assert.equal(framePath(artwork), artworkUrl(artwork));
  assert.equal(new URL(museumUrl(artwork), origin).searchParams.get('painting'), artwork);
  const hall = new URL(museumLink(artwork, origin));
  assert.equal(hall.pathname, '/mueseum-mode/');
  assert.equal(hall.searchParams.get('painting'), artwork);
});

test('the museum wrapper loads local script, stylesheet, module dependencies, and fonts', async () => {
  const html = await readPublic(pageUrl.pathname);
  const scriptPath = html.match(/<script\b[^>]*\bsrc="([^"]+)"/i)?.[1];
  const stylesheetPath = html.match(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"/i)?.[1];
  assert.equal(scriptPath, '../quip/app.js');
  assert.equal(stylesheetPath, '../quip/styles.css');
  const scriptUrl = new URL(scriptPath, pageUrl);
  const stylesheetUrl = new URL(stylesheetPath, pageUrl);
  const script = await readPublic(scriptUrl.pathname);
  const stylesheet = await readPublic(stylesheetUrl.pathname);
  const imports = [...script.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map(match => match[1]);
  assert.ok(imports.length > 0, 'The conversation engine must load from the script location.');
  for (const path of imports) {
    const url = new URL(path, scriptUrl);
    assert.equal(url.origin, origin);
    assert.ok((await readPublic(url.pathname)).length > 0, `${url.pathname} must exist.`);
  }
  const fonts = [...stylesheet.matchAll(/url\(['"]?([^'"()]+\.woff2)['"]?\)/g)].map(match => match[1]);
  assert.ok(fonts.length >= 2, 'Both interface font families must be bundled.');
  for (const path of fonts) {
    const url = new URL(path, stylesheetUrl);
    assert.equal(url.origin, origin);
    assert.ok((await stat(fileURLToPath(new URL(url.pathname.slice(1), publicRoot)))).size > 0, `${url.pathname} must exist.`);
  }
});

test('wrapper SVG fragments stay in the current document and the wordmark stays on the exhibit', async () => {
  const html = await readPublic(pageUrl.pathname);
  assert.doesNotMatch(html, /<base\b/i);
  const symbols = new Set([...html.matchAll(/<symbol\b[^>]*\bid="([^"]+)"/g)].map(match => match[1]));
  const references = [...html.matchAll(/<use\b[^>]*\bhref="(#[^"]+)"/g)].map(match => match[1]);
  assert.ok(references.length > 0);
  for (const reference of references) {
    assert.ok(symbols.has(reference.slice(1)), `${reference} must have an inline symbol.`);
    assert.equal(new URL(reference, pageUrl).pathname, pageUrl.pathname);
  }
  const wordmarkHref = html.match(/<a\b[^>]*\bclass="wordmark"[^>]*\bhref="([^"]+)"/)?.[1];
  assert.equal(new URL(wordmarkHref, pageUrl).href, pageUrl.href);
  const standalone = await readPublic('/quip/index.html');
  assert.match(standalone, /href="styles\.css"/);
  assert.match(standalone, /src="app\.js"/);
  assert.match(standalone, /class="wordmark" href="\.\/"/);
});
