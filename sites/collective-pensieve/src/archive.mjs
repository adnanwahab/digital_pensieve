/** Real gzip R2 archives. D1 rows become countable only after successful storage. */
import * as generator from '../public/generator.mjs';
const {TOTAL, VERSION, validDay, generateJournal}=generator;
const GENERATOR_VERSION=generator.GENERATOR_VERSION||'legacy-prose-v3';

export const PACK_SIZE = 1000;
export const MAX_PACKS = Math.ceil(TOTAL / PACK_SIZE);
const now = () => performance.now();
const versionFromKey = key => /^archives\/([^/]+)\//.exec(key)?.[1];
const proseVersion = archive => archive.generatorVersion||archive.records?.[0]?.generatorVersion||'legacy-prose-v3';
export class ArchiveIntegrityError extends Error {constructor(message){super(message);this.name='ArchiveIntegrityError';}}

export function isValidPack(index){return Number.isSafeInteger(index) && index >= 0 && index < MAX_PACKS;}
export function packForId(id){return Math.floor((id-1)/PACK_SIZE);}
export function packKey(day,index,version=VERSION){
  if(!validDay(day)||!isValidPack(index)||!/^synthetic-pensieve-v\d+$/.test(version))throw new RangeError('Invalid pack address');
  return `archives/${version}/${day}/${String(Math.floor(index/1000)).padStart(4,'0')}/pack-${String(index).padStart(7,'0')}.json.gz`;
}
export function packBounds(index){
  if(!isValidPack(index))throw new RangeError('Pack out of range');
  const start=1+index*PACK_SIZE;
  return {start,end:Math.min(TOTAL,start+PACK_SIZE-1),count:Math.min(PACK_SIZE,TOTAL-start+1)};
}
export function makePack(day,index){
  if(!validDay(day))throw new RangeError('Invalid day');
  const bounds=packBounds(index);
  return {version:VERSION,generatorVersion:GENERATOR_VERSION,day,packIndex:index,startId:bounds.start,endId:bounds.end,synthetic:true,records:Array.from({length:bounds.count},(_,i)=>generateJournal(bounds.start+i,day))};
}
export async function gzipJSON(obj){
  const plain=new TextEncoder().encode(JSON.stringify(obj));
  return new Uint8Array(await new Response(new Blob([plain]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
export async function ungzipJSON(source){
  const body=(source instanceof Uint8Array || source instanceof ArrayBuffer)?new Blob([source]).stream():source;
  return new Response(body.pipeThrough(new DecompressionStream('gzip'))).json();
}
export async function sha256Hex(bytes){
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
export function validatePack(archive,day,index,version=VERSION){
  const bounds=packBounds(index);
  if(!archive || archive.version!==version || archive.day!==day || archive.packIndex!==index || archive.synthetic!==true || archive.startId!==bounds.start || archive.endId!==bounds.end || !Array.isArray(archive.records) || archive.records.length!==bounds.count)throw new ArchiveIntegrityError('R2 archive integrity check failed: pack metadata or record count');
  for(let offset=0;offset<archive.records.length;offset++){
    const record=archive.records[offset];
    if(!record || record.id!==bounds.start+offset || record.day!==day || record.version!==version || record.synthetic!==true || typeof record.text!=='string' || !record.text.trim() || typeof record.title!=='string' || !record.title || typeof record.genre!=='string' || typeof record.theme!=='string' || !Array.isArray(record.events) || !record.events.length || (archive.generatorVersion && record.generatorVersion && archive.generatorVersion!==record.generatorVersion))throw new ArchiveIntegrityError(`R2 archive integrity check failed: record ${bounds.start+offset}`);
  }
  return archive;
}
async function objectBytes(object){return new Uint8Array(await new Response(object.body).arrayBuffer());}
async function decodePack(bytes,day,index,version){
  if(bytes[0]!==31||bytes[1]!==139)throw new ArchiveIntegrityError('R2 archive integrity check failed: gzip signature');
  let archive;
  try{archive=await ungzipJSON(bytes);}catch{throw new ArchiveIntegrityError('R2 archive integrity check failed: invalid gzip JSON');}
  return validatePack(archive,day,index,version);
}
export async function readPackByKey(bucket,key,day,index,version=versionFromKey(key)||VERSION){
  const object=await bucket.get(key);
  if(!object)return null;
  return decodePack(await objectBytes(object),day,index,version);
}
export async function readPack(bucket,day,index,options={}){
  if(!validDay(day)||!isValidPack(index))throw new RangeError('Invalid archive pack request');
  const key=options.key||packKey(day,index,options.version||VERSION);
  return readPackByKey(bucket,key,day,index,options.version||versionFromKey(key)||VERSION);
}

function newTelemetry(){return {r2Reads:0,r2Writes:0,d1Reads:0,d1Writes:0,generationMs:0,compressionMs:0,processingWallMs:0,storedBytes:0,checksum:null,wasWritten:false,generatorVersion:null,etag:null};}
async function indexedPack(env,day,index,metrics){
  metrics.d1Reads++;
  return env.META_DB.prepare('SELECT * FROM journal_shards WHERE day=? AND pack_index=?').bind(day,index).first();
}
async function setStatus(env,row,status,metrics){
  if(!row)return;
  await env.META_DB.prepare('UPDATE journal_shards SET status=? WHERE day=? AND pack_index=?').bind(status,row.day,row.pack_index).run();
  metrics.d1Writes++;
}
async function indexStored(env,key,day,index,version,metrics,started){
  const bounds=packBounds(index),timestamp=new Date().toISOString();
  metrics.processingWallMs=Math.max(0,now()-started);
  await env.META_DB.prepare(`INSERT INTO journal_shards
    (r2_key,day,pack_index,start_id,end_id,item_count,created_at,status,stored_bytes,checksum_sha256,generator_version,verified_at,generation_ms,compression_ms,processing_wall_ms,r2_etag)
    VALUES (?,?,?,?,?,?,?,'stored',?,?,?,?,?,?,?,?)
    ON CONFLICT(day,pack_index) DO UPDATE SET r2_key=excluded.r2_key,start_id=excluded.start_id,end_id=excluded.end_id,item_count=excluded.item_count,status='stored',stored_bytes=excluded.stored_bytes,checksum_sha256=excluded.checksum_sha256,generator_version=excluded.generator_version,verified_at=excluded.verified_at,generation_ms=CASE WHEN excluded.generation_ms>0 THEN excluded.generation_ms ELSE journal_shards.generation_ms END,compression_ms=CASE WHEN excluded.compression_ms>0 THEN excluded.compression_ms ELSE journal_shards.compression_ms END,processing_wall_ms=excluded.processing_wall_ms,r2_etag=excluded.r2_etag`)
    .bind(key,day,index,bounds.start,bounds.end,bounds.count,timestamp,metrics.storedBytes,metrics.checksum,metrics.generatorVersion||'legacy-prose-v3',timestamp,metrics.generationMs,metrics.compressionMs,metrics.processingWallMs,metrics.etag).run();
  metrics.d1Writes++;
  metrics.processingWallMs=Math.max(0,now()-started);
  return {ok:true,stored:true,wasWritten:metrics.wasWritten,key,version,generatorVersion:metrics.generatorVersion,packIndex:index,firstId:bounds.start,lastId:bounds.end,count:bounds.count,storedBytes:metrics.storedBytes,checksum:metrics.checksum,telemetry:metrics};
}
async function inspectObject(env,key,day,index,version,metrics){
  metrics.r2Reads++;
  const object=await env.JOURNALS.get(key);
  if(!object)return null;
  const bytes=await objectBytes(object);
  const archive=await decodePack(bytes,day,index,version);
  metrics.storedBytes=bytes.byteLength;
  metrics.checksum=await sha256Hex(bytes);
  if(object.customMetadata?.checksumSha256 && object.customMetadata.checksumSha256!==metrics.checksum)throw new ArchiveIntegrityError('R2 archive integrity check failed: checksum');
  metrics.generatorVersion=proseVersion(archive);
  metrics.etag=object.etag||null;
  return {object,bytes,archive};
}

/** Generate or repair one pack. Duplicate delivery does not create another countable row. */
export async function writePack(env,day,index,options={}){
  if(!validDay(day)||!isValidPack(index))throw new RangeError('Invalid archive pack request');
  const started=now(),metrics=newTelemetry();
  try{
  const row=await indexedPack(env,day,index,metrics);
  const key=options.key||row?.r2_key||packKey(day,index,options.version||VERSION);
  const version=options.version||versionFromKey(key)||VERSION;
  metrics.r2Reads++;
  let object=await env.JOURNALS.head(key);
  let needsWrite=!object;
  if(!object){
    await setStatus(env,row,'missing',metrics);
  }else{
    const checksum=object.customMetadata?.checksumSha256;
    const trusted=!options.forceVerify && row?.status==='stored' && row.generator_version===(object.customMetadata?.generatorVersion||'legacy-prose-v3') && row.checksum_sha256 && row.checksum_sha256===checksum && row.stored_bytes===object.size && (!row.r2_etag||row.r2_etag===object.etag);
    if(trusted){metrics.storedBytes=object.size;metrics.checksum=checksum;metrics.generatorVersion=row.generator_version;metrics.etag=object.etag||null;}
    else{
      try{
        const inspected=await inspectObject(env,key,day,index,version,metrics);
        if(!inspected){await setStatus(env,row,'missing',metrics);needsWrite=true;}
      }catch(error){
        const isCorrupt=error instanceof ArchiveIntegrityError;
        if(isCorrupt)await setStatus(env,row,'corrupt',metrics);
        if(!isCorrupt || !options.repairCorrupt)throw error;
        needsWrite=true;
      }
    }
  }
  if(needsWrite){
    if(version!==VERSION)throw Error(`Cannot regenerate ${version} with ${VERSION}; explicit generator migration required`);
    let phase=now();
    const archive=makePack(day,index);
    metrics.generatorVersion=proseVersion(archive);
    metrics.generationMs=Math.max(0,now()-phase);
    phase=now();
    const bytes=await gzipJSON(archive);
    metrics.compressionMs=Math.max(0,now()-phase);
    metrics.storedBytes=bytes.byteLength;
    metrics.checksum=await sha256Hex(bytes);
    metrics.r2Writes++;
    await env.JOURNALS.put(key,bytes,{httpMetadata:{contentType:'application/json',contentEncoding:'gzip'},customMetadata:{synthetic:'true',version,generatorVersion:metrics.generatorVersion,day,packIndex:String(index),checksumSha256:metrics.checksum}});
    metrics.wasWritten=true;
    metrics.r2Reads++;
    object=await env.JOURNALS.head(key);
    if(!object || object.size!==bytes.byteLength || object.customMetadata?.checksumSha256!==metrics.checksum){
      await setStatus(env,row,'missing',metrics);
      throw Error('R2 write verification failed; pack not indexed');
    }
    metrics.etag=object.etag||null;
  }
  return await indexStored(env,key,day,index,version,metrics,started);
  }catch(error){
    metrics.processingWallMs=Math.max(0,now()-started);
    error.telemetry=metrics;
    throw error;
  }
}

/** Bounded reconciliation reads compressed bytes and backfills valid R2 objects into D1. */
export async function reconcilePack(env,day,index,options={}){
  if(!validDay(day)||!isValidPack(index))throw new RangeError('Invalid archive pack request');
  const started=now(),metrics=newTelemetry();
  const row=await indexedPack(env,day,index,metrics);
  const key=options.key||row?.r2_key||packKey(day,index,options.version||VERSION);
  const version=options.version||versionFromKey(key)||VERSION;
  try{
    const inspected=await inspectObject(env,key,day,index,version,metrics);
    if(inspected)return {...await indexStored(env,key,day,index,version,metrics,started),status:'stored',verified:true};
    await setStatus(env,row,'missing',metrics);
    if(options.repair){
      const repaired=await writePack(env,day,index,{...options,key,version,forceVerify:true});
      for(const field of ['r2Reads','r2Writes','d1Reads','d1Writes'])repaired.telemetry[field]+=metrics[field];
      return {...repaired,status:'stored',verified:true,repaired:true};
    }
    return {ok:false,stored:false,status:'missing',key,packIndex:index,telemetry:metrics};
  }catch(error){
    const isCorrupt=error instanceof ArchiveIntegrityError;
    if(isCorrupt)await setStatus(env,row,'corrupt',metrics);
    metrics.processingWallMs=Math.max(0,now()-started);
    error.telemetry=metrics;
    throw error;
  }
}
