import { readFileSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { collection, artworkUrl, museumUrl } from '../public/gallery/model.js';

const file = 'sensory-reality-puppet-theater.html';
const source = readFileSync(new URL('../public/visualizations/' + file, import.meta.url), 'utf8');

test('perception theater is a discoverable, categorized museum painting', () => {
  const [painting] = collection([file]);
  expect(painting.title).toContain('The Perception Chamber');
  expect(painting.category).toBe('Memory & mind');
  expect(painting.description).toContain('symbolic strings');
  expect(artworkUrl(file)).toBe('/visualizations/' + file);
  expect(new URL(museumUrl(file), 'https://museum.example').searchParams.get('painting')).toBe(file);
});

test('perception theater is a standalone Three.js and D3 exhibit with controls', () => {
  expect(source).toContain("from '/vendor/three-r170/three.module.min.js'");
  expect(source).toContain('src="/vendor/periodic-d3-7.9.0.min.js"');
  expect(source).toContain('id="world"');
  expect(source).toContain('id="influence-chart"');
  for (const group of ['media','social','tech','nature']) {
    expect(source).toContain('data-group="' + group + '"');
  }
  for (const control of ['strength','play','strings','cycle','reset']) {
    expect(source).toContain('id="' + control + '"');
  }
  expect(source).toContain('not the same as controlling their thoughts or consciousness');
});
