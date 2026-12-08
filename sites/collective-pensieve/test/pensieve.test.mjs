import test from 'node:test';
import assert from 'node:assert/strict';
import {TOTAL,VERSION,GENRES,THEMES,generateJournal,idFromOffset,filterSize,generatePreview} from '../public/generator.mjs';
import {PACK_SIZE,MAX_PACKS,makePack,gzipJSON,ungzipJSON,writePack,readPack,packForId,packKey,packBounds} from '../src/archive.mjs';
import worker from '../src/worker.mjs';
import {createBackend as mockBackend} from './backend.mjs';

const DAY='2026-12-07', SECRET='this-is-a-long-demo-secret-with-32-chars';

const req=(path,body=null,admin=false,method='GET')=>new Request(`https://example.workers.dev${path}`,{method:body===null?method:'POST',headers:admin?{'authorization':`Bearer ${SECRET}`,'content-type':'application/json'}:{},body:body===null?undefined:JSON.stringify(body)});

test('500M population, 36 genres, ID bounds and deterministic generation',()=>{
 assert.equal(TOTAL,500_000_000);assert.equal(GENRES.length,36);assert.equal(THEMES.length,14);
 assert.equal(generateJournal(1).text,generateJournal(1).text);
 assert.equal(generateJournal(TOTAL).id,TOTAL);
 assert.equal(generateJournal(1).genre,'Personal diary');
 assert.equal(generateJournal(2).genre,'Unsent email');
 assert.equal(generateJournal(3).genre,'Constitutional amendment');
 assert.throws(()=>generateJournal(TOTAL+1),RangeError);
 const texts=Array.from({length:600},(_,i)=>generateJournal(i+1).text);
 assert.ok(new Set(texts).size>580);
 assert.ok(generateJournal(3).text.includes('not law'));
 assert.ok(generateJournal(4).text.includes('not a verified event'));
});

test('filters cover complete ID space and calculate exact boundaries',()=>{
 assert.equal(filterSize(),TOTAL);assert.equal(idFromOffset(TOTAL-1),TOTAL);assert.equal(idFromOffset(TOTAL),null);
 for(const genre of GENRES){const first=idFromOffset(0,genre);assert.equal(generatePreview(first).genre,genre);}
 for(const [theme] of THEMES){const first=idFromOffset(0,'all',theme);assert.equal(generatePreview(first).theme,theme);}
 const n=filterSize(GENRES[2],THEMES[7][0]);assert.ok(n>100_000);
 assert.equal(idFromOffset(n,GENRES[2],THEMES[7][0]),null);
});

test('gzip pack contains 1,000 distinct journals, can be decoded',async()=>{
 assert.equal(MAX_PACKS,500_000);assert.equal(PACK_SIZE,1000);
 const pack=makePack(DAY,2);assert.equal(pack.records.length,1000);assert.equal(pack.records[0].id,2001);assert.equal(pack.records.at(-1).id,3000);
 assert.equal(packForId(2001),2);assert.ok(packKey(DAY,2).endsWith('pack-0000002.json.gz'));
 const bytes=await gzipJSON(pack),restored=await ungzipJSON(bytes);
 assert.equal(restored.records[200].text,pack.records[200].text);
 assert.ok(bytes.length<JSON.stringify(pack).length*.6,`compression ratio: ${bytes.length/JSON.stringify(pack).length}`);
});

test('R2 writing is idempotent and reads actual stored records',async()=>{
 const state=mockBackend();
 const first=await writePack(state.env,DAY,4);assert.equal(first.count,1000);assert.equal(first.wasWritten,true);
 const again=await writePack(state.env,DAY,4);assert.equal(again.wasWritten,false);assert.equal(state.r2Objects.size,1);assert.equal(state.shards.size,1);
 const pack=await readPack(state.env.JOURNALS,DAY,4);assert.equal(pack.records[2].id,4003);
});

test('Worker feed, synthetic virtual item and storage totals (no false 500M archive claim)',async()=>{
 const state=mockBackend();
 let result=await (await worker.fetch(req('/api/storage'),state.env)).json();assert.equal(result.virtualAddressSpace,TOTAL);assert.equal(result.physicalArchivedJournals,0);
 const feed=await (await worker.fetch(req('/api/feed?limit=3&cursor=499999997'),state.env)).json();
 assert.deepEqual(feed.items.map(x=>x.id),[499999998,499999999,500000000]);assert.equal(feed.nextCursor,null);
 const journal=await (await worker.fetch(req('/api/journal/7'),state.env)).json();assert.equal(journal.stored,false);assert.equal(journal.storage,'deterministic-virtual');
 await writePack(state.env,DAY,0);
 result=await (await worker.fetch(req('/api/storage'),state.env)).json();assert.equal(result.physicalArchivedJournals,1000);
 const stored=await (await worker.fetch(req('/api/journal/7'),state.env)).json();assert.equal(stored.stored,true);assert.equal(stored.storage,'r2-archive');
});

test('Admin archive start demands confirmation, dispatch sends queue jobs, queue physically stores packs',async()=>{
 const state=mockBackend();
 const payload={day:DAY,targetId:2000,perTick:2,confirm:'START_ARCHIVE_WITH_BILLING'};
 const rejected=await worker.fetch(req('/api/admin/archive/start',payload,false),state.env);assert.equal(rejected.status,401);
 const confirmRejected=await worker.fetch(req('/api/admin/archive/start',{...payload,confirm:'no'},true),state.env);assert.equal(confirmRejected.status,400);
 const started=await worker.fetch(req('/api/admin/archive/start',payload,true),state.env);assert.equal(started.status,200);
 const dispatched=await (await worker.fetch(req('/api/admin/archive/dispatch',{day:DAY},true),state.env)).json();assert.equal(dispatched.dispatched,2);assert.equal(state.messages.length,2);
 const acks=[];await worker.queue({messages:state.messages.map(body=>({body,ack(){acks.push(body.packIndex)},retry(){throw Error('Unexpected retry')}}))},state.env,{});
 assert.deepEqual(acks,[0,1]);const storage=await (await worker.fetch(req('/api/storage'),state.env)).json();assert.equal(storage.physicalArchivedJournals,2000);
});

test('Withdrawal tombstones stored and virtual journals',async()=>{
 const state=mockBackend();await writePack(state.env,DAY,0);
 const before=await worker.fetch(req('/api/journal/42'),state.env);assert.equal(before.status,200);
 const deleted=await worker.fetch(req('/api/admin/journal/42?day=2026-12-07',null,true,'DELETE'),state.env);assert.equal(deleted.status,200);
 const after=await worker.fetch(req('/api/journal/42'),state.env);assert.equal(after.status,410);
});
