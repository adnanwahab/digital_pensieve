import test from 'node:test';
import assert from 'node:assert/strict';
import {GENRES,VERSION,GENERATOR_VERSION,TOTAL,generateJournal,validDay} from '../public/generator.mjs';

const normalizeAddresses=text=>text.replace(/\b(?:FA-)?[A-Z]*\d[A-Z\d-]*\b/g,'<address>').replace(/\s+/g,' ').trim().toLowerCase();

test('v4 prose revision keeps stable archive schema and honest fiction provenance',()=>{
 assert.equal(VERSION,'synthetic-pensieve-v3');
 assert.equal(GENERATOR_VERSION,'synthetic-prose-v4');
 for(const id of [1,42,1000,1001,250_000_000,TOTAL]){
  const journal=generateJournal(id);
  assert.equal(journal.id,id);
  assert.equal(journal.synthetic,true);
  assert.equal(journal.stored,false);
  assert.equal(journal.version,VERSION);
  assert.equal(journal.generatorVersion,GENERATOR_VERSION);
  assert.match(journal.text,/SYNTHETIC FICTION/);
  assert.match(journal.author,/^Fictional writer /);
  assert.deepEqual(journal,generateJournal(id));
 }
 assert.equal(validDay('2026-02-31'),false);
 assert.equal(validDay('2024-02-29'),true);
});

test('10,000 prose samples have varied format structures, content, viewpoints and event timelines',()=>{
 const records=Array.from({length:10000},(_,i)=>generateJournal(i+1));
 assert.equal(new Set(records.map(r=>r.text)).size,10000,'Repeated full text is not meaningful diversity');
 assert.equal(new Set(records.map(r=>normalizeAddresses(r.text))).size,10000,'Numeric addresses alone must not satisfy diversity');
 assert.deepEqual([...new Set(records.map(r=>r.events.length))].sort(),[3,4,5,6,7]);
 assert.equal(new Set(records.map(r=>r.perspective)).size,4);
 assert.equal(new Set(records.map(r=>r.voice)).size,12);
 assert.equal(new Set(records.map(r=>r.writingLength)).size,3);
 for(const genre of GENRES){
  const group=records.filter(r=>r.genre===genre);
  assert.equal(new Set(group.map(r=>r.structure)).size,4,genre+' needs distinct document forms');
 }
 for(const journal of records){
  const times=journal.events.map(event=>event.time);
  assert.deepEqual(times,[...times].sort(),'Events must present an ordered fictional timeline');
  assert.equal(new Set(times).size,times.length);
  assert.equal(new Set(journal.events.map(event=>event.kind)).size,journal.events.length);
  assert.ok(journal.events.every(event=>event.text.length>15));
 }
 const lengths=records.map(r=>r.text.length).sort((a,b)=>a-b);
 assert.ok(lengths[9000]>lengths[1000]*1.7,'The corpus needs more than narrow word substitution lengths');
});
