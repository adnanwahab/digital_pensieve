import {test, expect} from 'bun:test';
import {collection,filterCollection,artworkUrl,museumUrl} from '../public/gallery/model.js';
test('collection discovers renderable nested works, deduplicates, excludes support and unsafe paths', () => {
 const items=collection(['a.html','a.html','new/future #?.html','image.PNG','data.json','script.js','mesh.glb','../bad.html','/bad.html']);
 expect(items.map(x=>x.path).sort()).toEqual(['a.html','image.PNG','new/future #?.html'].sort());
 expect(new URL(museumUrl('new/future #?.html'),'https://museum.example').searchParams.get('painting')).toBe('new/future #?.html');
 expect(artworkUrl('new/future #?.html')).toBe('/visualizations/new/future%20%23%3F.html');
});
test('search combines terms and category and handles no matches', () => {
 const items=collection(['periodic-table-3d.html','ocean_jump.html','voting.html']);
 expect(filterCollection(items,'periodic science','Science & discovery').length).toBe(1);
 expect(filterCollection(items,'periodic','Nature & life').length).toBe(0);
 expect(filterCollection(items,'','').length).toBe(3);
 expect(filterCollection(items,'no match','').length).toBe(0);
});
test('conversation magazines expose editorial titles, descriptions, and searchable metadata', () => {
 const items=collection([
  'llama-tools-magazine.html',
  'play-why-games-magazine.html',
  'play-why-hologram-webgpu.html'
 ]);
 const byPath=new Map(items.map(item=>[item.path,item]));
 expect(byPath.get('llama-tools-magazine.html').title).toBe('Llama Tools — The Workshop Issue');
 expect(byPath.get('play-why-games-magazine.html').title).toBe('PLAY / WHY — Games of the Year');
 expect(byPath.get('play-why-hologram-webgpu.html').title).toBe('PLAY / WHY — Holographic Edition');
 for(const item of items) expect(item.description.length).toBeGreaterThan(40);
 expect(filterCollection(items,'shader projection','Games & meaning').map(item=>item.path)).toEqual(['play-why-hologram-webgpu.html']);
 expect(filterCollection(items,'tool-belted llama','Tools & craft').map(item=>item.path)).toEqual(['llama-tools-magazine.html']);
});
test('Comlink Meridian simulator and concept art have searchable museum metadata', () => {
 const items=collection(['comlink-meridian.html','comlink-meridian-concept.jpg']);
 const byPath=new Map(items.map(item=>[item.path,item]));
 expect(byPath.get('comlink-meridian.html').title).toBe('Comlink Meridian — First-Person Simulator');
 expect(byPath.get('comlink-meridian.html').description.length).toBeGreaterThan(80);
 expect(byPath.get('comlink-meridian.html').category).toBe('Worlds & simulation');
 expect(byPath.get('comlink-meridian-concept.jpg').image).toBe(true);
 expect(filterCollection(items,'Atlas pedestrians','Worlds & simulation').map(item=>item.path)).toEqual(['comlink-meridian.html']);
});

test('merge audit painting has editorial metadata and is searchable in Tools & craft', () => {
 const items=collection(['github-pr-merge-audit.html']);
 expect(items[0].title).toBe('Merge Queue Atlas — GitHub PR Audit');
 expect(items[0].description).toContain('six verified GitHub pull-request merges');
 expect(items[0].description).toContain('85 repositories');
 expect(items[0].category).toBe('Tools & craft');
 expect(filterCollection(items,'repository backlog','Tools & craft').map(item=>item.path)).toEqual(['github-pr-merge-audit.html']);
});

test('Subtext sitcom is titled and searchable in Art & experiments', () => {
 const [item]=collection(['subtext-ai-sitcom.html']);
 expect(item.title).toBe('Subtext — An AI Sitcom With the Implications Shown');
 expect(item.category).toBe('Art & experiments');
 expect(item.description.length).toBeGreaterThan(80);
 expect(filterCollection([item],'youtube transcript','Art & experiments')).toHaveLength(1);
});

test('Five Blogs mockup is titled and searchable in Society & democracy', () => {
 const [item]=collection(['five-blogs-one-constitutional-amendment.html']);
 expect(item.title).toBe('Five Blogs, One Amendment — Helios Drafting Room');
 expect(item.category).toBe('Society & democracy');
 expect(item.description.length).toBeGreaterThan(80);
 expect(filterCollection([item],'threads amendment','Society & democracy')).toHaveLength(1);
});
