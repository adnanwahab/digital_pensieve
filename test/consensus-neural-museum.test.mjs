import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collection, artworkUrl, museumUrl } from '../public/gallery/model.js';

const readExhibit = name => readFileSync(new URL('../public/visualizations/' + name, import.meta.url), 'utf8');

test('both exhibits appear in the museum collection with readable metadata', () => {
  const [consensus, neural] = ['consensus-chamber.html', 'neural-museum.html'];
  const items = collection([consensus, neural]);
  assert.equal(items.length, 2);
  assert.equal(items.find(item => item.path === consensus).category, 'Society & democracy');
  assert.match(items.find(item => item.path === consensus).description, /synthetic citizens/i);
  assert.equal(items.find(item => item.path === neural).category, 'Memory & mind');
  assert.match(items.find(item => item.path === neural).description, /Canvas 3D fallback/i);
  assert.equal(artworkUrl(consensus), '/visualizations/consensus-chamber.html');
  assert.equal(museumUrl(neural), '/?painting=neural-museum.html');
});

test('Consensus Chamber serves a self-contained offline renderer', () => {
  const html = readExhibit('consensus-chamber.html');
  assert.match(html, /<script type="module">/);
  assert.match(html, /consensus-canvas-fallback/);
  assert.match(html, /__consensusThreeReady/);
  assert.match(html, /id="approve"/);
});

test('Neural Museum serves its tested fallback and interactive controls', () => {
  const html = readExhibit('neural-museum.html');
  assert.match(html, /OFFLINE CANVAS 3D/);
  assert.match(html, /museum-pulse/);
  assert.match(html, /<script type="module">/);
});
