import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createBackend} from './backend.mjs';
import {CloudflareClient,parseArgs,validateApproval,validateCheckpoint,indexBatchSql,uploadOne,runUpload,UploadPause,grossCostUpperBound,RateGate,assertNextBatchBudget,splitHttpResponse,scheduleReadOnlyVerification} from '../scripts/upload-r2.mjs';
import {makePack,gzipJSON,packKey} from '../src/archive.mjs';
import {VERSION} from '../public/generator.mjs';
const DAY='2026-12-07';
const md5=bytes=>createHash('md5').update(bytes).digest('hex');

function fakeClient(state,metrics){
  return {
    metrics,objectPath:key=>key,
    async call(method,key,{body,allow404}={}){
      this.metrics.apiCalls++;
      if(method==='GET'||method==='HEAD')this.metrics.r2ClassB++;else this.metrics.r2ClassA++;
      if(method==='PUT'){
        const value=typeof body==='function'?body():body;
        const bytes=typeof value==='string'?Buffer.from(value):Buffer.from(value);
        state.r2Objects.set(key,bytes);
        return {headers:{status:200,etag:'"'+md5(bytes)+'"'},body:Buffer.alloc(0)};
      }
      const bytes=state.r2Objects.get(key);
      if(!bytes){if(allow404)return null;throw Error('404');}
      return {headers:{status:200,etag:'"'+md5(bytes)+'"','content-length':String(bytes.length)},body:method==='HEAD'?Buffer.alloc(0):Buffer.from(bytes)};
    },
    async sql(sql,params=[]){
      const statement=state.sqlite.prepare(sql);
      if(/^SELECT/i.test(sql))return [{results:statement.all(...params),meta:{rows_written:0}}];
      const result=statement.run(...params);
      const written=Number(result.changes)*10;
      this.metrics.d1RowsWritten+=written;this.metrics.daily.rows+=written;this.metrics.d1ApiCalls++;
      return [{results:[],meta:{rows_written:written}}];
    }
  };
}
const metrics=()=>({apiCalls:0,r2ClassA:0,r2ClassB:0,d1ApiCalls:0,d1RowsRead:0,d1RowsWritten:0,retries:0,processedPacks:0,newPacks:0,archivedBytes:0,databaseBytes:0,processCpuMs:0,wallMs:0,daily:{date:new Date().toISOString().slice(0,10),rows:0}});

test('direct uploader defaults are pilot-only and limit account, rate, concurrency and budget',()=>{
  const config=parseArgs([]);
  assert.equal(config.targetRecords,100000);assert.equal(config.concurrency,2);assert.equal(config.dailyD1Rows,80000);
  assert.throws(()=>parseArgs(['--target-records','1001']),/whole/);
  assert.throws(()=>parseArgs(['--account-id','another-account']),/another/);
  assert.throws(()=>parseArgs(['--requests-per-second','4']),/Invalid/);
  assert.throws(()=>parseArgs(['--budget-usd','26']),/Invalid/);
  assert.equal(parseArgs(['--d1-baseline-rows','123']).dailyD1Baseline,123);
});

test('full target requires fresh measured quota/cost approval and never upgrades plans',()=>{
  const config=parseArgs(['--target-records','500000000']);
  assert.throws(()=>validateApproval(config,null),/requires/);
  const approval={approved:true,quotasVerified:true,accountId:config.accountId,day:DAY,targetRecords:500000000,measuredPilotRecords:1000000,projectedTotalUsd:9,budgetUSD:25,validUntil:'2099-01-01',projectedDays:3,storageRampUsd:2,measuredD1RowsPerPack:10,measuredPilotDatabaseBytes:123456};
  validateApproval(config,approval);
  assert.throws(()=>validateApproval(config,{...approval,measuredPilotRecords:100000}),/million/);
  assert.throws(()=>validateApproval(config,{...approval,projectedTotalUsd:26}),/budget/);
  assert.throws(()=>validateApproval(config,{...approval,validUntil:'2000-01-01'}),/expired/);
});

test('verified new R2 upload precedes SQL index, and index batch bound count stays under D1 limit',async()=>{
  const state=createBackend(),config=parseArgs([]),client=fakeClient(state,metrics());
  const pack=await uploadOne(client,config,1,null);
  assert.equal(pack.wasWritten,true);
  assert.equal(state.shards.size,0);
  const sql=indexBatchSql([pack],DAY);
  await client.sql(sql.sql,sql.params);
  assert.equal(state.shards.size,1);
  const row=state.shards.get(DAY+':1');
  const resumed=await uploadOne(client,config,1,row);
  assert.equal(resumed.alreadyIndexed,true);
  assert.equal(resumed.wasWritten,false);
  const five=indexBatchSql(Array.from({length:5},()=>pack),DAY);
  assert.equal(five.params.length,75);
  assert.throws(()=>indexBatchSql(Array.from({length:6},()=>pack),DAY),/1..5/);
  state.close();
});

test('legacy existing bytes are independently decoded and indexed without replacement',async()=>{
  const state=createBackend(),config=parseArgs([]),client=fakeClient(state,metrics());
  const archive=makePack(DAY,0);delete archive.generatorVersion;
  for(const record of archive.records)delete record.generatorVersion;
  const bytes=await gzipJSON(archive),key=packKey(DAY,0);
  state.r2Objects.set(key,bytes);
  const result=await uploadOne(client,config,0,null);
  assert.equal(result.wasWritten,false);assert.equal(result.generatorVersion,'legacy-prose-v3');
  assert.equal(result.etag,md5(bytes));assert.deepEqual(state.r2Objects.get(key),bytes);
  state.close();
});

test('R2 checksum mismatch refuses SQL indexing and known missing row leaves countable status',async()=>{
  const state=createBackend(),config=parseArgs([]),client=fakeClient(state,metrics());
  const realCall=client.call;
  client.call=async(method,...args)=>{
    const response=await realCall.call(client,method,...args);
    if(method==='PUT')response.headers.etag='"wrong"';
    return response;
  };
  await assert.rejects(uploadOne(client,config,2,null),/ETag/);
  assert.equal(state.shards.size,0);
  state.close();
});

test('daily rows and database size pause before another bounded batch',()=>{
  const config=parseArgs([]),checkpoint={metrics:metrics()};
  checkpoint.metrics.daily.rows=79950;
  assert.throws(()=>assertNextBatchBudget(config,checkpoint,5),UploadPause);
  checkpoint.metrics.daily.rows=0;checkpoint.metrics.databaseBytes=450000000;
  assert.throws(()=>assertNextBatchBudget(config,checkpoint,5),/database/);
  assert.ok(grossCostUpperBound({r2ClassA:500000,r2ClassB:1000000,d1RowsWritten:5000000,archivedBytes:131e9})<25);
});

test('durable checkpoint resumes forward and direct control JSON never counts as journal packs',async()=>{
  const temporary=await mkdtemp(join(tmpdir(),'direct-test-'));
  const state=createBackend();
  try{
    const firstConfig=parseArgs(['--target-records','2000','--max-packs','1','--state-file',join(temporary,'state.json')]);
    const factory=values=>fakeClient(state,values);
    const first=await runUpload(firstConfig,{clientFactory:factory,log:()=>{}});
    assert.equal(first.nextPack,1);assert.equal(first.state,'paused-invocation-pack-limit');
    assert.equal(first.verificationScheduled,false);
    const secondConfig={...firstConfig,maxPacks:2};
    const second=await runUpload(secondConfig,{clientFactory:factory,log:()=>{}});
    assert.equal(second.nextPack,2);assert.equal(second.observedD1Totals.journals,2000);
    assert.equal(second.state,'target-reached-verification-scheduled');
    assert.equal(second.verificationScheduled,true);
    const scheduled=state.archiveRuns.get(DAY);
    assert.equal(scheduled.state,'verifying');assert.equal(scheduled.active,1);
    assert.equal(scheduled.next_pack,2);assert.equal(scheduled.target_packs,2);
    assert.equal(state.messages.length,0);
    assert.equal(state.r2Objects.size,3);assert.equal(state.shards.size,2);
    validateCheckpoint(second,secondConfig);
    assert.throws(()=>validateCheckpoint({...second,archiveVersion:'wrong'},secondConfig),/does not match/);
  }finally{state.close();await rm(temporary,{recursive:true,force:true});}
});

test('rate gate serializes concurrent reservations within request ceiling',async()=>{
  let current=0;const waits=[];
  const gate=new RateGate(2,()=>current,async ms=>{waits.push(ms);});
  await Promise.all([gate.take(),gate.take(),gate.take()]);
  assert.deepEqual(waits,[500,1000]);
});

test('HTTP header parser preserves binary gzip after proxy CONNECT response',()=>{
  const gzip=Buffer.from([31,139,0,255,100]);
  const raw=Buffer.concat([Buffer.from('HTTP/1.1 200 Connection established\r\nserver: proxy\r\n\r\nHTTP/2 200 \r\nETag: "abc"\r\nContent-Length: 5\r\nset-cookie: never-report-this\r\n\r\n'),gzip]);
  const result=splitHttpResponse(raw);
  assert.equal(result.headers.status,200);assert.equal(result.headers.etag,'"abc"');
  assert.equal(result.headers['set-cookie'],undefined);assert.deepEqual(result.body,gzip);
});

test('D1 rejects a failed statement inside an HTTP200/top-level-success wrapper',async()=>{
  const values=metrics(),client=new CloudflareClient(parseArgs([]),values,'test-placeholder','/tmp');
  client.call=async()=>({body:Buffer.from(JSON.stringify({success:true,result:[{success:false,error:'SQL rejected'}]}))});
  await assert.rejects(client.sql('SELECT 1'),/waiting-d1-statement/);
  assert.equal(values.d1RowsWritten,0);
});

test('known corrupt indexed bytes are quarantined; transient GET errors preserve status',async()=>{
  const state=createBackend(),config=parseArgs([]),client=fakeClient(state,metrics());
  const pack=await uploadOne(client,config,0,null);
  const sql=indexBatchSql([pack],DAY);await client.sql(sql.sql,sql.params);
  const row={...state.shards.get(DAY+':0'),r2_etag:null};
  const call=client.call;
  client.call=async(method,...args)=>{if(method==='GET')throw Error('transient transport failure');return call.call(client,method,...args);};
  await assert.rejects(uploadOne(client,config,0,row),/transport/);
  assert.equal(state.shards.get(DAY+':0').status,'stored');
  client.call=call;
  state.r2Objects.set(pack.key,Buffer.from([31,139,1,2]));
  await assert.rejects(uploadOne(client,config,0,row),/gzip/);
  assert.equal(state.shards.get(DAY+':0').status,'corrupt');
  assert.equal(state.sqlite.prepare("SELECT COALESCE(SUM(item_count),0) AS n FROM journal_shards WHERE status='stored'").get().n,0);
  state.close();
});

test('full target count mismatch never schedules native verification or reports completion',async()=>{
  const state=createBackend(),config=parseArgs(['--target-records','500000000']);
  const client=fakeClient(state,metrics());
  const checkpoint={observedD1Totals:{packs:499999,journals:499999000,bytes:123456},metrics:{archivedBytes:123456}};
  await assert.rejects(scheduleReadOnlyVerification(client,config,checkpoint),/waiting-exact-archive-counts/);
  assert.equal(state.archiveRuns.size,0);assert.equal(state.messages.length,0);
  state.close();
});

test('read-only handoff requires entire day and verified byte totals; future packs block smaller pilot',async()=>{
  const state=createBackend(),config=parseArgs(['--target-records','1000']),client=fakeClient(state,metrics());
  const first=await uploadOne(client,config,0,null),second=await uploadOne(client,config,1,null);
  const batch=indexBatchSql([first,second],DAY);await client.sql(batch.sql,batch.params);
  const checkpoint={observedD1Totals:{packs:1,journals:1000,bytes:first.bytes},metrics:{archivedBytes:first.bytes}};
  await assert.rejects(scheduleReadOnlyVerification(client,config,checkpoint),/waiting-canonical-archive-totals/);
  assert.equal(state.archiveRuns.size,0);assert.equal(state.messages.length,0);
  state.close();
});

test('active generation jobs prevent verification handoff without overwriting the run',async()=>{
  const state=createBackend(),config=parseArgs(['--target-records','1000']),client=fakeClient(state,metrics());
  const first=await uploadOne(client,config,0,null),batch=indexBatchSql([first],DAY);
  await client.sql(batch.sql,batch.params);
  state.sqlite.prepare("INSERT INTO archive_runs(day,next_pack,target_packs,per_tick,active,created_at,updated_at,state,inventory_packs) VALUES(?,0,1,10,1,?,?,'running',7)").run(DAY,'now','now');
  state.sqlite.prepare("INSERT INTO archive_pack_jobs(day,pack_index,state,created_at,updated_at) VALUES(?,0,'processing',?,?)").run(DAY,'now','now');
  const checkpoint={observedD1Totals:{packs:1,journals:1000,bytes:first.bytes},metrics:{archivedBytes:first.bytes}};
  await assert.rejects(scheduleReadOnlyVerification(client,config,checkpoint),/waiting-existing-cloudflare-generation/);
  assert.equal(state.archiveRuns.get(DAY).state,'running');assert.equal(state.archiveRuns.get(DAY).inventory_packs,7);
  assert.equal(state.messages.length,0);
  state.close();
});

test('final count mismatch returns a paused checkpoint rather than target success',async()=>{
  const temporary=await mkdtemp(join(tmpdir(),'direct-count-test-')),state=createBackend();
  try{
    const config=parseArgs(['--target-records','1000','--max-packs','1','--state-file',join(temporary,'state.json')]);
    const factory=values=>{
      const client=fakeClient(state,values),sql=client.sql;
      client.sql=async(query,...args)=>query.includes('AS packs,COALESCE(SUM(item_count)')?[{results:[{packs:0,journals:0,bytes:0}]}]:sql.call(client,query,...args);
      return client;
    };
    const result=await runUpload(config,{clientFactory:factory,log:()=>{}});
    assert.equal(result.state,'waiting-exact-archive-counts');assert.equal(result.verificationScheduled,false);
    assert.equal(result.state.startsWith('target-reached'),false);assert.equal(state.archiveRuns.size,0);
  }finally{state.close();await rm(temporary,{recursive:true,force:true});}
});
