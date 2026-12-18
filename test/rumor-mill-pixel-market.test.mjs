import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import {collection,filterCollection,artworkUrl,museumUrl} from '../public/gallery/model.js';

const name = 'rumor-mill-pixel-market.html';
const html = readFileSync(new URL('../public/visualizations/'+name,import.meta.url),'utf8');
test('Pixel Market is a standalone game with a distinct museum route',()=>{
  const works = collection([name,'the-rumor-mill.html','rumor-market-fictional-stock-simulator.html']);
  assert.equal(works.length,3);
  const results = filterCollection(works,'rumor mill RAM refineries','Games & meaning');
  assert.deepEqual(results.map(item=>item.title), ['Rumor Mill · Pixel Market']);
  assert.equal(artworkUrl(name),'/visualizations/'+name);
  assert.equal(museumUrl(name),'/?painting='+name);
  assert.doesNotMatch(html,/<script\b[^>]*\bsrc=|<link rel="stylesheet"|src="art\//i);
});

for(const size of [1,8]){
  test(size+'M residents respond to stories and complete a 12-day round',()=>{
    const scope={};
    for(const file of ['population','market','game']){
      const source=html.split('<script>\n// '+file+'.js\n')[1].split('</script>')[0];
      const load=runInThisContext(`(function(globalThis){
        const {Population, groups, clamp, RumorEngine}=globalThis;
        ${source}
      })`,{filename:file+'.js'});
      load(scope);
    }
    const game=new scope.Game(size);
    const post=(kind,id)=>{
      const g=scope.groups[id];
      return game.publish({...scope.stories[kind],kind},id,g.x,g.y);
    };
    assert.equal(game.pop.totals.reduce((n,a)=>n+a,0),size*1e6);
    const first=post(0,1);
    assert.ok(first.result.engaged>first.result.spoken);
    assert.ok(game.ram>160);
    post(1,0);
    assert.ok(game.stock>100);
    const correction=post(2,2);
    assert.ok(correction.notes.some(note=>note.includes('correction')));
    post(5,4);
    for(let day=5;day<=12;day++)post(3,5);
    assert.equal(game.built,2);
    assert.ok(game.finished && game.won);
  });
}
