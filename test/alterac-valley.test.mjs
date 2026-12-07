import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { collection, filterCollection, categoryFor, artworkUrl, museumUrl } from '../public/gallery/model.js';

const html = await readFile(new URL('../public/visualizations/alterac-valley.html', import.meta.url), 'utf8');
const payload = html.match(/<script type="application\/json" id="ability-data">([\s\S]*?)<\/script>/)?.[1];
assert.ok(payload, 'the standalone exhibit embeds its spellbook');
const book = JSON.parse(payload);
const classes = ['Warrior', 'Paladin', 'Hunter', 'Rogue', 'Priest', 'Shaman', 'Mage', 'Warlock', 'Druid', 'Death Knight'];

test('100 agents per faction and all 10 classes are wired into the simulation', () => {
  assert.deepEqual(Object.keys(book), classes);
  assert.match(html, /for\(let t=0;t<2;t\+\+\)for\(let i=0;i<100;i\+\+\)agents\.push\(newUnit\(t,i\)\)/);
  assert.match(html, /agents\[t\*100\+i\]/);
  assert.match(html, /Math\.imul\(n,1664525\)/, 'seeded RNG should not depend on Math.random');
});

test('every class exposes 30 distinct moves (300 in total)', () => {
  assert.equal(Object.values(book).reduce((sum, row) => sum + row.names.length, 0), 300);
  for (const [name, spec] of Object.entries(book)) {
    assert.equal(spec.names.length, 30, name);
    assert.equal(new Set(spec.names).size, 30, name + ' has duplicate moves');
    assert.ok(spec.color.startsWith('#'), name + ' lacks class color');
  }
});

test('class resources and secondary spenders are present', () => {
  assert.equal(book.Warrior.power, 'rage');
  assert.equal(book.Rogue.power, 'energy');
  assert.equal(book.Hunter.power, 'focus');
  assert.equal(book['Death Knight'].power, 'runes');
  assert.equal(book.Priest.power, 'mana');
  assert.match(html, /u\.runeCd=\[0,0,0,0,0,0\]/);
  for (const rule of ['ROGUE_FINISH', 'PAL_HOLY', 'LOCK_SHARDS', 'DK_RUNIC', 'DRU_CAT', 'DRU_BEAR']) {
    assert.ok(html.includes(rule), rule + ' special class rule missing');
  }
  assert.match(html, /u\.combo=Math\.min\(5,u\.combo\+1\)/);
  assert.match(html, /u\.runic=clamp\(u\.runic\+13,0,100\)/);
});

test('objectives, battlefield, selection and victory are all implemented', () => {
  for (const s of ['Stormpike Aid Station', 'Snowfall Graveyard', 'Frostwolf Relief Hut', 'Iceblood Tower', 'Dun Baldar South Bunker', 'Irondeep Mine', 'Coldtooth Mine', 'Vanndar Stormpike', 'Drek\'Thar']) {
    assert.ok(html.includes(s), s);
  }
  for (const s of ['new T.WebGLRenderer', 'new T.InstancedMesh', 'function onPick(', 'function issueOrder()', 'function simulate(dt)', 'function finish(', 'function respawn(']) {
    assert.ok(html.includes(s), s);
  }
  const js = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^\s*import\s+.*?from\s+["'][^"']+["']\s*;?\s*$/gm, '');
  assert.doesNotThrow(() => new Function(js));
});

test('museum category, search, and permanent direct routes', () => {
  assert.equal(categoryFor('alterac-valley.html'), 'Games & meaning');
  const matches = filterCollection(collection(['alterac-valley.html', 'voice-arathi-basin.html']), 'Alterac', 'Games & meaning');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].title, 'Alterac Valley — 200-Agent Simulation');
  assert.equal(artworkUrl('alterac-valley.html'), '/visualizations/alterac-valley.html');
  assert.equal(museumUrl('alterac-valley.html'), '/?painting=alterac-valley.html');
});
