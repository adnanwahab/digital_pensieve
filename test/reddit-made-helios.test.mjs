import {test, expect} from 'bun:test';
import {readFile} from 'node:fs/promises';
import {collection, filterCollection, museumUrl} from '../public/gallery/model.js';

const root = new URL('../public/', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const data = JSON.parse(await read('blog/reddit-made-helios/bills-data.json'));
const source = await read('visualizations/pours/2026-12-05/helios-law-town.html');
const original = JSON.parse(source.match(/<script[^>]*id="helios-data"[^>]*>([\s\S]*?)<\/script>/)[1]);

test('Bills preserves every original proposal and adds one distinct draft for open 311 requests', () => {
  expect(data.originalCount).toBe(100);
  expect(data.totalCount).toBe(101);
  expect(data.bills.length).toBe(101);
  expect(new Set(data.bills.map(b => b.id)).size).toBe(101);
  expect(new Set(data.bills.map(b => b.number)).size).toBe(101);
  expect(data.bills.slice(0, 100).map(b => ({id:b.sourceId,t:b.title,c:b.category,g:b.goal})))
    .toEqual(original.laws.map(({id,t,c,g}) => ({id,t,c,g})));
  const bill = data.bills.find(b => b.number === 311);
  expect(bill.title).toBe('311 service requests on open data');
  expect(bill.kind).toBe('New draft proposal');
  expect(bill.fields.map(f => f.key)).toEqual(['agency','status','created_at','closed_at']);
  expect(bill.privacy.length).toBeGreaterThan(0);
  expect(data.provenance.bill311.officialDataset).toBe('https://data.cityofnewyork.us/d/erm2-nwe9');
  // This interface carries proposals, not the source exhibit's simulated outcomes.
  for (const bill of data.bills) expect(Object.keys(bill).every(k => !/impact|result|score|vote/i.test(k))).toBe(true);
});

test('the article retains the complete requested planet experiment URL', async () => {
  const html = await read('blog/reddit-made-helios/index.html');
  const src = html.match(/<iframe[^>]*id="planet-experiment"[^>]*src="([^"]+)"/)[1].replaceAll('&amp;', '&');
  expect(src).toBe('https://digital-pensieve.fly.dev/visualizations/particle-compute-atlas.html?demo=planet-formation&count=16384&seed=2631268688&controls=%5B0.13%2C0.45%2C0.025%2C1%5D&phrase=EMERGE&speed=0.1&camera=%5B0.5657754010695187%2C1%2C0.12%2C0.12%5D');
  expect(html).toContain('src="./bills.html?bill=311"');
  const png = await readFile(new URL('blog/reddit-made-helios/bills-preview.png', root));
  expect(png.subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1380,1080]);
});

test('the article is discoverable by its title and 311 through the museum', async () => {
  const path = 'reddit-made-helios.html';
  const [item] = collection([path]);
  expect(item.title).toBe('reddit made helios');
  expect(item.category).toBe('Society & democracy');
  expect(filterCollection([item], '311', item.category).map(i => i.path)).toEqual([path]);
  expect(museumUrl(path)).toBe('/?painting=reddit-made-helios.html');
  expect(await read('visualizations/' + path)).toContain('url=/blog/reddit-made-helios/');
});
