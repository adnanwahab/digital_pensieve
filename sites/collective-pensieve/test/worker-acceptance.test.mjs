import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.mjs';
import {writePack,packKey} from '../src/archive.mjs';
import {createBackend,TEST_SECRET} from './backend.mjs';
const day='2026-12-07';
const request=(path,body,secret=TEST_SECRET)=>new Request('https://example.test'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+secret},body:body===undefined?undefined:JSON.stringify(body)});

test('missing bindings/secrets and malformed HTTP input cannot start archive writes',async()=>{
 const state=createBackend();
 assert.equal((await worker.fetch(request('/api/health'),{})).status,503);
 assert.equal((await worker.fetch(request('/api/admin/bootstrap',{}),{...state.env,ADMIN_KEY:''})).status,503);
 assert.equal((await worker.fetch(request('/api/admin/archive/start',{targetId:100000,confirm:'START_ARCHIVE_WITH_BILLING'},'wrong'),state.env)).status,401);
 assert.equal((await worker.fetch(new Request('https://example.test/api/admin/seed-pack',{method:'POST',headers:{Authorization:'Bearer '+TEST_SECRET},body:'{broken'}),state.env)).status,400);
 assert.equal(state.r2Objects.size,0);assert.equal(state.archiveRuns.size,0);state.close();
});

test('manual seed and repair routes cannot bypass the full-run budget gate',async()=>{
 const state=createBackend();
 const seed=await worker.fetch(request('/api/admin/seed-pack',{day,packIndex:1000,confirm:'WRITE_SYNTHETIC_RECORDS'}),state.env);
 assert.equal(seed.status,409);
 const repair=await worker.fetch(request('/api/admin/archive/reconcile',{day,packIndexes:[1000],repair:true}),state.env);
 assert.equal(repair.status,409);assert.equal(state.r2Objects.size,0);state.close();
});

test('public boundary lookup and previews distinguish virtual text from actual R2 reads',async()=>{
 const state=createBackend();
 for(const id of [1,1000,1001,500000000]){
  const response=await worker.fetch(request('/api/journal/'+id),state.env);
  assert.equal(response.status,200);const record=await response.json();
  assert.equal(record.id,id);assert.equal(record.synthetic,true);assert.equal(record.storage,'deterministic-virtual');
 }
 for(const id of [0,500000001])assert.equal((await worker.fetch(request('/api/journal/'+id),state.env)).status,400);
 await writePack(state.env,day,0);
 const stored=await (await worker.fetch(request('/api/journal/1000'),state.env)).json();assert.equal(stored.storage,'r2-archive');
 const next=await (await worker.fetch(request('/api/journal/1001'),state.env)).json();assert.equal(next.storage,'deterministic-virtual');
 const feed=await (await worker.fetch(request('/api/feed?limit=2'),state.env)).json();assert.equal(feed.virtual,true);assert.ok(feed.items.every(x=>x.storage==='deterministic-preview'));
 const status=await (await worker.fetch(request('/api/status'),state.env)).json();assert.equal(status.physicalArchivedJournals,1000);assert.equal(status.r2ArchiveObjects,1);assert.ok(status.bytesStored>0);state.close();
});

test('direct-upload progress never substitutes submitted work for physical storage',async()=>{
 const state=createBackend();await writePack(state.env,day,0);
 await state.env.JOURNALS.put(`jobs/direct/${day}.json`,JSON.stringify({targetRecords:1000000,nextPack:100,state:'running',metrics:{processedPacks:100}}));
 const status=await (await worker.fetch(request('/api/status'),state.env)).json();
 assert.equal(status.physicalArchivedJournals,1000);assert.equal(status.r2ArchiveObjects,1);
 assert.equal(status.archiveProgress.method,'direct-bun');assert.equal(status.archiveProgress.dispatchedPacks,100);assert.equal(status.pendingPacks,999);state.close();
});

test('direct quota waits preserve the remaining pending work without inflating stored counts',async()=>{
 const state=createBackend();
 await state.env.JOURNALS.put(`jobs/direct/${day}.json`,JSON.stringify({targetRecords:1000000,nextPack:0,state:'waiting-daily-d1-quota'}));
 const status=await (await worker.fetch(request('/api/status'),state.env)).json();
 assert.equal(status.physicalArchivedJournals,0);assert.equal(status.pendingPacks,1000);assert.equal(status.archiveProgress.state,'waiting-daily-d1-quota');state.close();
});

test('canonical inventory completion and later repair state take precedence over a direct checkpoint',async()=>{
 const state=createBackend();await writePack(state.env,day,0);
 const bytes=state.sqlite.prepare('SELECT stored_bytes FROM archive_totals WHERE day=?').get(day).stored_bytes;
 state.sqlite.prepare("INSERT INTO archive_runs(day,next_pack,target_packs,per_tick,active,created_at,updated_at,state,inventory_bytes,reconciled_at) VALUES(?,1,1,100,0,?,?,'complete',?,?)").run(day,'2026-12-08','2026-12-08',bytes,'2026-12-08');
 await state.env.JOURNALS.put(`jobs/direct/${day}.json`,JSON.stringify({targetRecords:1000,nextPack:1,state:'target-reached-awaiting-reconciliation'}));
 let status=await (await worker.fetch(request('/api/status'),state.env)).json();assert.equal(status.archiveProgress.state,'complete');
 await state.env.JOURNALS.delete(packKey(day,0));await worker.fetch(request('/api/journal/42'),state.env);
 status=await (await worker.fetch(request('/api/status'),state.env)).json();assert.equal(status.archiveProgress.state,'repair-needed');assert.equal(status.physicalArchivedJournals,0);state.close();
});

test('cron completes read-only direct-import verification with no Queue binding',async()=>{
 const state=createBackend();await writePack(state.env,day,0);delete state.env.ARCHIVE_QUEUE;
 state.sqlite.prepare("INSERT INTO archive_runs(day,next_pack,target_packs,per_tick,active,created_at,updated_at,state) VALUES(?,1,1,100,1,?,?,'verifying')").run(day,'2026-12-08','2026-12-08');
 for(let attempt=0;attempt<5&&state.archiveRuns.get(day).active;attempt++)await worker.scheduled({},state.env,{});
 assert.equal(state.archiveRuns.get(day).state,'complete');assert.equal(state.messages.length,0);assert.equal(state.calls.r2Put,1);state.close();
});

test('known missing and corrupt R2 packs stop contributing to public physical counts',async()=>{
 const state=createBackend();await writePack(state.env,day,0);const key=packKey(day,0);
 await state.env.JOURNALS.delete(key);
 const missing=await (await worker.fetch(request('/api/journal/42'),state.env)).json();
 assert.equal(missing.storage,'deterministic-virtual');assert.equal(missing.archiveRepairNeeded,true);
 let status=await (await worker.fetch(request('/api/storage'),state.env)).json();assert.equal(status.physicalArchivedJournals,0);
 await writePack(state.env,day,0);
 state.r2Objects.set(key,new TextEncoder().encode('invalid gzip'));
 assert.equal((await worker.fetch(request('/api/journal/42'),state.env)).status,500);
 status=await (await worker.fetch(request('/api/storage'),state.env)).json();assert.equal(status.physicalArchivedJournals,0);state.close();
});

test('transient R2 read errors return failure without inventing missing storage',async()=>{
 const state=createBackend();await writePack(state.env,day,0);
 state.env.JOURNALS.get=async()=>{throw Error('Temporary R2 connection failure');};
 assert.equal((await worker.fetch(request('/api/journal/42'),state.env)).status,500);
 assert.equal(state.sqlite.prepare('SELECT stored_records FROM archive_totals WHERE day=?').get(day).stored_records,1000);state.close();
});
