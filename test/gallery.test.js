import {test, expect} from 'bun:test';
import {collection,filterCollection,artworkUrl,museumUrl} from '../public/gallery/model.js';
test('collection discovers renderable nested works, deduplicates, excludes support and unsafe paths', () => {
 const items=collection(['a.html','a.html','new/future #?.html','image.PNG','data.json','script.js','mesh.glb','../bad.html','/bad.html']);
 expect(items.map(x=>x.path).sort()).toEqual(['a.html','image.PNG','new/future #?.html'].sort());
 const museum = new URL(museumUrl('new/future #?.html'),'https://museum.example');
 expect(museum.pathname).toBe('/mueseum-mode/');
 expect(museum.searchParams.get('painting')).toBe('new/future #?.html');
 expect(artworkUrl('new/future #?.html')).toBe('/visualizations/new/future%20%23%3F.html');
});
test('search combines terms and category and handles no matches', () => {
 const items=collection(['periodic-table-3d.html','ocean_jump.html','voting.html']);
 expect(filterCollection(items,'periodic science','Science & discovery').length).toBe(1);
 expect(filterCollection(items,'periodic','Nature & life').length).toBe(0);
 expect(filterCollection(items,'','').length).toBe(3);
 expect(filterCollection(items,'no match','').length).toBe(0);
});
