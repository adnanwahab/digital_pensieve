import test from 'node:test';
import assert from 'node:assert/strict';
import {createBackend} from './backend.mjs';
import {VERSION,TOTAL} from '../public/generator.mjs';
import {ArchiveIntegrityError,MAX_PACKS,packBounds,packForId,packKey,makePack,gzipJSON,ungzipJSON,writePack,readPack,reconcilePack,sha256Hex,validatePack} from '../src/archive.mjs';
const DAY='2026-12-07';
const getRow=(state,index)=>state.sqlite.prepare('SELECT * FROM journal_shards WHERE day=? AND pack_index=?').get(DAY,index);
const storedCount=state=>state.sqlite.prepare("SELECT COALESCE(SUM(item_count),0) AS n FROM journal_shards WHERE status='stored'").get().n;

test('archive boundaries cover exactly 500,000 packs and the final complete journal',()=>{
  assert.deepEqual([1,1000,1001,TOTAL].map(packForId),[0,0,1,MAX_PACKS-1]);
  assert.deepEqual(packBounds(MAX_PACKS-1),{start:499999001,end:500000000,count:1000});
  assert.throws(()=>packBounds(MAX_PACKS),RangeError);
  const final=makePack(DAY,MAX_PACKS-1);
  assert.equal(final.records.at(-1).id,TOTAL);
  assert.equal(validatePack(final,DAY,MAX_PACKS-1),final);
  final.records[0].id=1;
  assert.throws(()=>validatePack(final,DAY,MAX_PACKS-1),ArchiveIntegrityError);
});

test('R2 success precedes metadata; retries preserve one physical count and one PUT',async()=>{
  const state=createBackend();
  const output=await writePack(state.env,DAY,0);
  assert.equal(output.telemetry.r2Writes,1);
  assert.equal(output.telemetry.r2Reads,2);
  assert.equal(output.telemetry.d1Writes,1);
  assert.ok(output.storedBytes>0);
  assert.equal(output.checksum,await sha256Hex(state.r2Objects.get(output.key)));
  const again=await writePack(state.env,DAY,0);
  assert.equal(again.wasWritten,false);
  assert.equal(again.telemetry.r2Reads,1);
  assert.equal(state.calls.r2Put,1);
  assert.equal(storedCount(state),1000);
  assert.equal(getRow(state,0).stored_bytes,output.storedBytes);
  assert.equal((await readPack(state.env.JOURNALS,DAY,0,{key:output.key,version:VERSION})).records[41].id,42);
  state.close();
});

test('R2 failure never creates a countable shard',async()=>{
  const state=createBackend();
  state.env.JOURNALS.put=async()=>{throw Error('simulated R2 unavailable');};
  await assert.rejects(writePack(state.env,DAY,1),error=>{
    assert.match(error.message,/R2 unavailable/);
    assert.equal(error.telemetry.r2Writes,1);
    assert.ok(error.telemetry.processingWallMs>=0);
    return true;
  });
  assert.equal(getRow(state,1),undefined);
  assert.equal(storedCount(state),0);
  state.close();
});

test('failed D1 index after real R2 PUT repairs without another generation or object write',async()=>{
  const state=createBackend(),prepare=state.env.META_DB.prepare;
  let fail=true;
  state.env.META_DB.prepare=sql=>{
    const statement=prepare(sql);
    if(sql.startsWith('INSERT INTO journal_shards')){
      const run=statement.run;
      statement.run=async()=>{if(fail){fail=false;throw Error('simulated D1 failure');}return run();};
    }
    return statement;
  };
  await assert.rejects(writePack(state.env,DAY,2),/D1 failure/);
  assert.equal(state.r2Objects.size,1);
  assert.equal(storedCount(state),0);
  const repaired=await writePack(state.env,DAY,2);
  assert.equal(repaired.wasWritten,false);
  assert.equal(repaired.telemetry.generationMs,0);
  assert.equal(state.calls.r2Put,1);
  assert.equal(storedCount(state),1000);
  state.close();
});

test('D1 indexed but R2 missing is excluded immediately, then repair restores one count',async()=>{
  const state=createBackend();
  const first=await writePack(state.env,DAY,3);
  await state.env.JOURNALS.delete(first.key);
  const missing=await reconcilePack(state.env,DAY,3);
  assert.equal(missing.status,'missing');
  assert.equal(getRow(state,3).status,'missing');
  assert.equal(storedCount(state),0);
  const repaired=await reconcilePack(state.env,DAY,3,{repair:true});
  assert.equal(repaired.wasWritten,true);
  assert.equal(repaired.repaired,true);
  assert.equal(storedCount(state),1000);
  state.close();
});

test('failed missing-pack repair cannot leave a stale D1 count',async()=>{
  const state=createBackend();
  const first=await writePack(state.env,DAY,4);
  await state.env.JOURNALS.delete(first.key);
  state.env.JOURNALS.put=async()=>{throw Error('simulated outage');};
  await assert.rejects(writePack(state.env,DAY,4),/outage/);
  assert.equal(getRow(state,4).status,'missing');
  assert.equal(storedCount(state),0);
  state.close();
});

test('reconciliation validates bytes and quarantines corrupt content; transient reads do not',async()=>{
  const state=createBackend();
  const first=await writePack(state.env,DAY,5);
  const get=state.env.JOURNALS.get;
  state.env.JOURNALS.get=async()=>{throw Error('temporary HTTP timeout');};
  await assert.rejects(reconcilePack(state.env,DAY,5),/timeout/);
  assert.equal(getRow(state,5).status,'stored');
  state.env.JOURNALS.get=get;
  state.r2Objects.set(first.key,new Uint8Array([31,139,1,2,3]));
  await assert.rejects(reconcilePack(state.env,DAY,5),ArchiveIntegrityError);
  assert.equal(getRow(state,5).status,'corrupt');
  assert.equal(storedCount(state),0);
  const repaired=await writePack(state.env,DAY,5,{repairCorrupt:true});
  assert.equal(repaired.wasWritten,true);
  assert.equal(storedCount(state),1000);
  state.close();
});

test('legacy stored gzip gains byte/hash metadata without replacing fictional text',async()=>{
  const state=createBackend(),archive=makePack(DAY,0);
  delete archive.generatorVersion;
  for(const record of archive.records)delete record.generatorVersion;
  const bytes=await gzipJSON(archive),key=packKey(DAY,0);
  await state.env.JOURNALS.put(key,bytes,{customMetadata:{synthetic:'true',version:VERSION,day:DAY,packIndex:'0'}});
  state.sqlite.prepare('INSERT INTO journal_shards(r2_key,day,pack_index,start_id,end_id,item_count,created_at) VALUES(?,?,?,?,?,?,?)').run(key,DAY,0,1,1000,1000,new Date().toISOString());
  const before=state.r2Objects.get(key).slice();
  const result=await reconcilePack(state.env,DAY,0);
  assert.equal(result.generatorVersion,'legacy-prose-v3');
  assert.equal(getRow(state,0).generator_version,'legacy-prose-v3');
  assert.deepEqual(state.r2Objects.get(key),before);
  assert.equal(state.calls.r2Put,1);
  assert.deepEqual(await ungzipJSON(before),archive);
  state.close();
});

test('valid-looking truncated packs and checksum mismatches never enter the index',async()=>{
  const state=createBackend(),archive=makePack(DAY,6),key=packKey(DAY,6);
  archive.records.pop();
  await state.env.JOURNALS.put(key,await gzipJSON(archive));
  await assert.rejects(writePack(state.env,DAY,6),/integrity/);
  assert.equal(storedCount(state),0);
  const bytes=await gzipJSON(makePack(DAY,7));
  await state.env.JOURNALS.put(packKey(DAY,7),bytes,{customMetadata:{checksumSha256:'not-the-hash'}});
  await assert.rejects(writePack(state.env,DAY,7),/checksum/);
  assert.equal(storedCount(state),0);
  state.close();
});
