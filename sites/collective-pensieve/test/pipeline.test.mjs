import test from 'node:test';
import assert from 'node:assert/strict';
import {createBackend} from './backend.mjs';
import {VERSION} from '../public/generator.mjs';
import {packKey,writePack} from '../src/archive.mjs';
import {startRun,pauseRun,resumeRun,dispatchRun,processMessage,pipelineStatus,approveBudget,reconcileBatch} from '../src/pipeline.mjs';

const DAY='2026-12-07';
const input=(targetId=2000,extra={})=>({day:DAY,targetId,perTick:2,confirm:'START_ARCHIVE_WITH_BILLING',...extra});
function message(body){return {body,acks:0,retries:0,ack(){this.acks++;},retry(){this.retries++;}};}
async function drain(state){for(const body of state.messages.splice(0))await processMessage(state.env,message(body));}
async function finishInventory(state){
 for(let i=0;i<6;i++){
  if((await pipelineStatus(state.env)).archiveProgress.state==='complete')return;
  await dispatchRun(state.env,DAY);
 }
 assert.equal((await pipelineStatus(state.env)).archiveProgress.state,'complete');
}

test('budget and input guards reject invalid ranges, missing confirmation, and unmeasured full generation',async()=>{
 const s=createBackend();
 try{
  await assert.rejects(()=>startRun(s.env,{...input(),confirm:'no'}),e=>e.status===400);
  await assert.rejects(()=>startRun(s.env,input(1001)),e=>e.status===400);
  await assert.rejects(()=>startRun(s.env,input(500000000)),e=>e.status===409);
  await assert.rejects(()=>startRun(s.env,input(1000,{day:'2026-12-08'})),e=>e.status===400);
  await assert.rejects(()=>startRun(s.env,input(1000,{perTick:250})),e=>e.status===409);
  await assert.rejects(()=>approveBudget(s.env,{day:DAY,confirm:'APPROVE_MEASURED_ARCHIVE_BUDGET',budgetUsd:25,projectedUsd:30}),e=>e.status===409);
  assert.equal((await pipelineStatus(s.env)).physicalArchivedJournals,0);
 }finally{s.close();}
});

test('maximum unapproved dispatch stays within the Free-plan 50 D1-query invocation budget',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input(1000000,{perTick:200}));
  const baseline=s.calls.d1Reads+s.calls.d1Writes;
  assert.equal((await dispatchRun(s.env,DAY)).dispatched,200);
  assert.ok(s.calls.d1Reads+s.calls.d1Writes-baseline<=50,`D1 statements: ${s.calls.d1Reads+s.calls.d1Writes-baseline}`);
 }finally{s.close();}
});

test('pending status uses a constant-size rollup and dispatch excludes completed rows via its partial index',()=>{
 const s=createBackend();
 try{
  const statusPlan=s.sqlite.prepare('EXPLAIN QUERY PLAN SELECT pending,queued,processing,failed FROM archive_job_totals WHERE day=?').all(DAY).map(row=>row.detail).join(' ');
  assert.match(statusPlan,/SEARCH archive_job_totals USING INDEX/);
  const dispatchPlan=s.sqlite.prepare("EXPLAIN QUERY PLAN SELECT pack_index,attempts FROM archive_pack_jobs INDEXED BY archive_jobs_pending WHERE day=? AND state!='done' AND (state='pending' OR (state='queued' AND sent_at<?) OR (state='processing' AND lease_until<?)) ORDER BY pack_index LIMIT ?").all(DAY,1,1,100).map(row=>row.detail).join(' ');
  assert.match(dispatchPlan,/archive_jobs_pending/);
 }finally{s.close();}
});

test('lease prevents concurrent dispatchers and durable jobs exist before Queue sends',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input());
  const original=s.env.ARCHIVE_QUEUE.sendBatch;
  s.env.ARCHIVE_QUEUE.sendBatch=async batch=>{
   assert.equal(s.sqlite.prepare('SELECT COUNT(*) AS n FROM archive_pack_jobs').get().n,2);
   for(const body of batch)assert.equal(s.sqlite.prepare('SELECT state FROM archive_pack_jobs WHERE day=? AND pack_index=?').get(DAY,body.body.packIndex).state,'queued');
   return original(batch);
  };
  const replies=await Promise.all([dispatchRun(s.env,DAY),dispatchRun(s.env,DAY)]);
  assert.equal(replies.reduce((n,r)=>n+r.dispatched,0),2);
  assert.equal(s.messages.length,2);
 }finally{s.close();}
});

test('fast consumer processing lease is not overwritten by post-send dispatcher updates',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input(1000));
  s.env.ARCHIVE_QUEUE.sendBatch=async batch=>{for(const body of batch)await processMessage(s.env,message(body.body));};
  await dispatchRun(s.env,DAY);
  assert.equal(s.sqlite.prepare('SELECT state FROM archive_pack_jobs').get().state,'done');
  assert.equal((await pipelineStatus(s.env)).physicalArchivedJournals,1000);
 }finally{s.close();}
});

test('R2 success and actual metadata count, duplicate messages do not double count',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input());await dispatchRun(s.env,DAY);
  const first=message(s.messages[0]);await processMessage(s.env,first);assert.equal(first.acks,1);
  const duplicate=message(s.messages[0]);await processMessage(s.env,duplicate);assert.equal(duplicate.acks,1);
  let status=await pipelineStatus(s.env);assert.equal(status.physicalArchivedJournals,1000);assert.equal(status.r2ArchiveObjects,1);assert.equal(status.pendingPacks,1);
  await processMessage(s.env,message(s.messages[1]));status=await pipelineStatus(s.env);
  assert.equal(status.physicalArchivedJournals,2000);assert.ok(status.bytesStored>0);assert.equal(status.metrics.r2Writes,2);
  assert.notEqual(status.archiveProgress.state,'complete');
  await finishInventory(s);status=await pipelineStatus(s.env);
  assert.equal(status.archiveProgress.state,'complete');assert.equal(status.runs[0].inventory_packs,2);
 }finally{s.close();}
});

test('send acknowledgement loss is recovered from durable stale outbox and remains idempotent',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input(1000));const send=s.env.ARCHIVE_QUEUE.sendBatch;
  s.env.ARCHIVE_QUEUE.sendBatch=async batch=>{await send(batch);throw Error('Queue acknowledgement lost');};
  await assert.rejects(()=>dispatchRun(s.env,DAY),/acknowledgement lost/);
  assert.equal(s.sqlite.prepare('SELECT next_pack FROM archive_runs').get().next_pack,1);
  s.env.ARCHIVE_QUEUE.sendBatch=send;s.sqlite.prepare('UPDATE archive_pack_jobs SET sent_at=0').run();
  await dispatchRun(s.env,DAY);assert.equal(s.messages.length,2);await drain(s);
  assert.equal((await pipelineStatus(s.env)).physicalArchivedJournals,1000);
  assert.equal(s.r2Objects.size,1);
 }finally{s.close();}
});

test('pause consumes queued work without writing and resume redispatches the preserved outbox',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input(1000));await dispatchRun(s.env,DAY);await pauseRun(s.env,DAY);
  await drain(s);assert.equal(s.r2Objects.size,0);assert.equal((await pipelineStatus(s.env)).pendingPacks,1);
  const reply=await dispatchRun(s.env,DAY);assert.equal(reply.dispatched,0);
  await resumeRun(s.env,{day:DAY});await dispatchRun(s.env,DAY);await drain(s);
  assert.equal((await pipelineStatus(s.env)).physicalArchivedJournals,1000);
 }finally{s.close();}
});

test('bounded failures stop retries, pause the run and expose failed pack count; explicit repair resumes',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input(1000,{maxAttempts:2}));await dispatchRun(s.env,DAY);
  const head=s.env.JOURNALS.head;s.env.JOURNALS.head=async()=>{throw Error('Transient R2 outage');};
  const first=message(s.messages[0]);await processMessage(s.env,first);assert.equal(first.retries,1);
  const second=message(s.messages[0]);await processMessage(s.env,second);assert.equal(second.acks,1);assert.equal(second.retries,0);
  let status=await pipelineStatus(s.env);assert.equal(status.failedPacks,1);assert.equal(status.archiveProgress.state,'paused');assert.equal(status.physicalArchivedJournals,0);
  s.env.JOURNALS.head=head;await resumeRun(s.env,{day:DAY,retryFailed:true});await dispatchRun(s.env,DAY);await drain(s);
  status=await pipelineStatus(s.env);assert.equal(status.failedPacks,0);assert.equal(status.physicalArchivedJournals,1000);
 }finally{s.close();}
});

test('provider quota errors pause immediately rather than spending retry attempts',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input(1000));await dispatchRun(s.env,DAY);
  s.env.JOURNALS.head=async()=>{throw Error('Daily quota exceeded');};
  const m=message(s.messages[0]);await processMessage(s.env,m);
  assert.equal(m.acks,1);assert.equal(m.retries,0);assert.equal((await pipelineStatus(s.env)).archiveProgress.state,'paused');
 }finally{s.close();}
});

test('hard crash on final processing attempt becomes terminal failure after the lease expires',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input(1000,{maxAttempts:2}));await dispatchRun(s.env,DAY);
  s.sqlite.prepare("UPDATE archive_pack_jobs SET state='processing',attempts=2,lease_until=1").run();
  const m=message(s.messages[0]);const output=await processMessage(s.env,m);
  assert.equal(output.reason,'attempts-exhausted');assert.equal(m.acks,1);assert.equal(m.retries,0);
  const status=await pipelineStatus(s.env);assert.equal(status.failedPacks,1);assert.equal(status.archiveProgress.state,'paused');assert.equal(s.r2Objects.size,0);
 }finally{s.close();}
});

test('conservative daily dispatch cap waits autonomously until the UTC day changes',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input(1000));s.sqlite.prepare('INSERT INTO archive_dispatch_daily VALUES(?,2000)').run(new Date().toISOString().slice(0,10));
  const r=await dispatchRun(s.env,DAY);assert.equal(r.dispatched,0);assert.equal(s.messages.length,0);assert.equal((await pipelineStatus(s.env)).archiveProgress.state,'waiting-daily-quota');
  assert.equal((await dispatchRun(s.env,DAY)).reason,'daily-cap');
  s.sqlite.prepare('DELETE FROM archive_dispatch_daily').run();
  assert.equal((await dispatchRun(s.env,DAY)).dispatched,1);
 }finally{s.close();}
});

test('daily cap consumes only the remaining capacity without repeatedly auditing the same wait',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input(2000));s.sqlite.prepare('INSERT INTO archive_dispatch_daily VALUES(?,1999)').run(new Date().toISOString().slice(0,10));
  assert.equal((await dispatchRun(s.env,DAY)).dispatched,1);assert.equal(s.messages.length,1);
  assert.equal((await dispatchRun(s.env,DAY)).dispatched,0);
  const count=s.sqlite.prepare("SELECT COUNT(*) AS n FROM archive_audit WHERE event='waiting-daily-quota'").get().n;
  await dispatchRun(s.env,DAY);
  assert.equal(s.sqlite.prepare("SELECT COUNT(*) AS n FROM archive_audit WHERE event='waiting-daily-quota'").get().n,count);
 }finally{s.close();}
});

test('explicit recovery resets only the circuit window while retaining cumulative failure measurements',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input(1000));
  s.sqlite.prepare('INSERT INTO archive_metrics(day,failed_attempts,queue_receives) VALUES(?,?,?)').run(DAY,5,10);
  assert.equal((await dispatchRun(s.env,DAY)).reason,'error-circuit-breaker');
  await resumeRun(s.env,{day:DAY});assert.equal((await dispatchRun(s.env,DAY)).dispatched,1);
  assert.equal((await pipelineStatus(s.env)).metrics.failedAttempts,5);
 }finally{s.close();}
});

test('inventory mismatch prevents false completion and reconciliation removes known missing R2 packs from counts',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input(1000));await dispatchRun(s.env,DAY);await drain(s);s.r2Objects.delete(packKey(DAY,0));
  const result=await dispatchRun(s.env,DAY);assert.equal(result.reason,'inventory-mismatch');
  let status=await pipelineStatus(s.env);assert.equal(status.archiveProgress.state,'paused');
  await reconcileBatch(s.env,{day:DAY,packIndexes:[0]});status=await pipelineStatus(s.env);
  assert.equal(status.physicalArchivedJournals,0);assert.equal(status.r2ArchiveObjects,0);
  await reconcileBatch(s.env,{day:DAY,packIndexes:[0],repair:true});status=await pipelineStatus(s.env);
  assert.equal(status.physicalArchivedJournals,1000);
 }finally{s.close();}
});

test('quarantining a missing pack invalidates previously completed inventory and public completion state',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input(1000));await dispatchRun(s.env,DAY);await drain(s);await finishInventory(s);
  assert.equal((await pipelineStatus(s.env)).archiveProgress.state,'complete');
  s.r2Objects.delete(packKey(DAY,0));await reconcileBatch(s.env,{day:DAY,packIndexes:[0]});
  const status=await pipelineStatus(s.env);assert.equal(status.physicalArchivedJournals,0);assert.equal(status.archiveProgress.state,'repair-needed');assert.equal(status.archiveProgress.reconciledAt,null);assert.equal(status.runs[0].active,0);
 }finally{s.close();}
});

test('completion inventory decodes at most one persisted sample per invocation and resumes from its cursor',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input(6000,{perTick:6}));await dispatchRun(s.env,DAY);await drain(s);
  let reads=s.calls.r2Get;
  let step=await dispatchRun(s.env,DAY);
  assert.equal(step.state,'verifying-samples');assert.equal(s.calls.r2Get,reads);
  assert.equal((await pipelineStatus(s.env)).archiveProgress.inventorySamplesTotal,4);
  const expected=[0,1,2,5],sampled=[],get=s.env.JOURNALS.get;
  s.env.JOURNALS.get=async key=>{sampled.push(Number(key.match(/pack-(\d+)/)[1]));return get(key);};
  for(let cursor=0;cursor<expected.length;cursor++){
   reads=s.calls.r2Get;step=await dispatchRun(s.env,DAY);
   assert.equal(s.calls.r2Get-reads,1);
   const status=await pipelineStatus(s.env);assert.equal(status.archiveProgress.inventorySamplesVerified,cursor+1);
   assert.equal(step.state,cursor===expected.length-1?'complete':'verifying-samples');
   assert.equal(status.runs[0].active,cursor===expected.length-1?0:1);
  }
  assert.deepEqual(sampled,expected);
 }finally{s.close();}
});

test('missing or corrupt completion samples are quarantined, excluded from counts, and explicitly paused',async()=>{
 for(const corruption of ['missing','corrupt']){
  const s=createBackend();
  try{
   await startRun(s.env,input(1000));await dispatchRun(s.env,DAY);await drain(s);await dispatchRun(s.env,DAY);
   assert.equal((await pipelineStatus(s.env)).archiveProgress.state,'verifying-samples');
   if(corruption==='missing')s.r2Objects.delete(packKey(DAY,0));
   else s.r2Objects.set(packKey(DAY,0),new TextEncoder().encode('invalid gzip'));
   const before=s.calls.r2Get,step=await dispatchRun(s.env,DAY),status=await pipelineStatus(s.env);
   assert.equal(step.ok,false);assert.match(step.reason,/sample/);assert.equal(s.calls.r2Get-before,1);
   assert.equal(status.physicalArchivedJournals,0);assert.equal(status.archiveProgress.state,'paused');
   assert.equal(status.archiveProgress.inventorySamplesVerified,0);assert.equal(status.archiveProgress.reconciledAt,null);
   assert.equal(s.sqlite.prepare('SELECT status FROM journal_shards').get().status,corruption);
  }finally{s.close();}
 }
});

test('administrator pause during a sample cannot report completion or advance its persisted cursor',async()=>{
 const s=createBackend();
 try{
  await startRun(s.env,input(1000));await dispatchRun(s.env,DAY);await drain(s);await dispatchRun(s.env,DAY);
  const get=s.env.JOURNALS.get;
  s.env.JOURNALS.get=async key=>{await pauseRun(s.env,DAY);return get(key);};
  const step=await dispatchRun(s.env,DAY),status=await pipelineStatus(s.env);
  assert.equal(step.state,'paused');assert.equal(status.archiveProgress.state,'paused');
  assert.equal(status.archiveProgress.inventorySamplesVerified,0);assert.equal(status.archiveProgress.reconciledAt,null);
 }finally{s.close();}
});

test('direct-import handoff beyond pilot completes read-only inventory without Queue budget approval or sends',async()=>{
 const s=createBackend();
 try{
  const target=1001,samples=new Set([0,1,500,1000]);
  for(const index of samples)await writePack(s.env,DAY,index);
  // Non-sample entries form a lightweight inventory fixture; the four sampled
  // packs above contain genuinely generated gzip records. Production importers
  // validate every generated pack before creating their corresponding D1 row.
  const bytes=s.r2Objects.get(packKey(DAY,0));
  const insert=s.sqlite.prepare("INSERT INTO journal_shards(r2_key,day,pack_index,start_id,end_id,item_count,created_at,status,stored_bytes) VALUES(?,?,?,?,?,?,?,'stored',?)");
  for(let index=0;index<target;index++)if(!samples.has(index)){
   s.r2Objects.set(packKey(DAY,index),bytes);
   insert.run(packKey(DAY,index),DAY,index,index*1000+1,(index+1)*1000,1000,new Date().toISOString(),bytes.length);
  }
  s.sqlite.prepare("INSERT INTO archive_runs(day,next_pack,target_packs,per_tick,active,created_at,updated_at,state) VALUES(?,?,?,100,1,?,?,'verifying')")
    .run(DAY,target,target,new Date().toISOString(),new Date().toISOString());
  assert.equal(s.sqlite.prepare('SELECT COUNT(*) AS n FROM archive_budget_approvals').get().n,0);
  const puts=s.calls.r2Put;
  await finishInventory(s);
  const status=await pipelineStatus(s.env);
  assert.equal(status.physicalArchivedJournals,1001000);assert.equal(status.archiveProgress.state,'complete');
  assert.equal(status.archiveProgress.inventorySamplesVerified,4);assert.equal(s.calls.queueSend,0);assert.equal(s.messages.length,0);assert.equal(s.calls.r2Put,puts);
  await assert.rejects(()=>startRun(s.env,input(500000000)),error=>error.status===409);
 }finally{s.close();}
});

test('read-only completion rejects out-of-bounds targets and totals that do not exactly match the import',async()=>{
 for(const fixture of [{target:500001,packs:500001,records:500001000},{target:1001,packs:1000,records:1000000},{target:1001,packs:1001,records:1000000}]){
  const s=createBackend();
  try{
   s.sqlite.prepare('INSERT INTO archive_totals(day,stored_packs,stored_records,stored_bytes) VALUES(?,?,?,0)').run(DAY,fixture.packs,fixture.records);
   s.sqlite.prepare("INSERT INTO archive_runs(day,next_pack,target_packs,per_tick,active,created_at,updated_at,state) VALUES(?,?,?,100,1,?,?,'verifying')")
    .run(DAY,fixture.target,fixture.target,new Date().toISOString(),new Date().toISOString());
   const output=await dispatchRun(s.env,DAY);
   assert.equal(output.reason,'verification-target-mismatch');assert.equal((await pipelineStatus(s.env)).archiveProgress.state,'paused');assert.equal(s.calls.queueSend,0);assert.equal(s.calls.r2Get,0);
  }finally{s.close();}
 }
});

test('stray Queue deliveries cannot write or pause a direct-import verification-only handoff',async()=>{
 const s=createBackend();
 try{
  await writePack(s.env,DAY,0);
  s.sqlite.prepare("INSERT INTO archive_runs(day,next_pack,target_packs,per_tick,active,created_at,updated_at,state) VALUES(?,1,1,100,1,?,?,'verifying')")
    .run(DAY,new Date().toISOString(),new Date().toISOString());
  // An earlier generation attempt may have failed before the direct importer
  // successfully stored the complete corpus. That historical job must not
  // turn read-only verification back into generation or stop its inventory.
  s.sqlite.prepare("INSERT INTO archive_pack_jobs(day,pack_index,state,created_at,updated_at) VALUES(?,0,'failed',?,?)")
    .run(DAY,new Date().toISOString(),new Date().toISOString());
  const puts=s.calls.r2Put,m=message({version:VERSION,day:DAY,packIndex:0}),result=await processMessage(s.env,m);
  assert.equal(result.reason,'verification-only');assert.equal(m.acks,1);assert.equal(m.retries,0);assert.equal(s.calls.r2Put,puts);assert.equal((await pipelineStatus(s.env)).archiveProgress.state,'verifying');
  await finishInventory(s);assert.equal((await pipelineStatus(s.env)).archiveProgress.state,'complete');assert.equal(s.calls.queueSend,0);assert.equal(s.calls.r2Put,puts);
 }finally{s.close();}
});

test('full-scale measured-budget gate requires physical pilot, actual CPU, quota and paid-plan verification',async()=>{
 const s=createBackend();
 try{
  const approval={day:DAY,confirm:'APPROVE_MEASURED_ARCHIVE_BUDGET',budgetUsd:25,projectedUsd:12,pilotRecords:1000000,cpuMsMeasured:42000,quotasVerified:true,planVerified:'paid',quotaPolicy:{dailyMessageCap:250000,projectedDays:2,storageRampUsd:3},metrics:{d1RowsWritten:12000,r2Writes:1000,queueOperations:3000}};
  await assert.rejects(()=>approveBudget(s.env,approval),e=>e.status===409);
  // This is an isolated SQL fixture of an already archived pilot, not production proof.
  s.sqlite.prepare('INSERT INTO archive_totals(day,stored_packs,stored_records,stored_bytes) VALUES(?,?,?,?)').run(DAY,1000,1000000,262000000);
  await assert.rejects(()=>approveBudget(s.env,{...approval,planVerified:'free'}),e=>e.status===409);
  await approveBudget(s.env,approval);await startRun(s.env,input(500000000,{perTick:10}));
  assert.equal((await pipelineStatus(s.env)).archiveProgress.targetPacks,500000);
  s.sqlite.prepare("UPDATE archive_budget_approvals SET valid_until='2000-01-01T00:00:00Z'").run();
  assert.equal((await dispatchRun(s.env,DAY)).reason,'budget-gate');assert.equal((await pipelineStatus(s.env)).archiveProgress.state,'paused');
 }finally{s.close();}
});

test('invalid and untracked queue messages are acknowledged without generating data',async()=>{
 const s=createBackend();
 try{
  for(const body of [null,{version:VERSION,day:DAY,packIndex:500000},{version:VERSION,day:DAY,packIndex:0}]){
   const m=message(body);await processMessage(s.env,m);assert.equal(m.acks,1);
  }
  assert.equal(s.r2Objects.size,0);
 }finally{s.close();}
});
