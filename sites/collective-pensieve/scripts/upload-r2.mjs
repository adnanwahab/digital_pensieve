#!/usr/bin/env bun
/** Bounded, resumable direct uploader. Runs in Codex Cloud under Bun or Node, never SSH. */
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,readFile,rm,mkdir,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ArchiveIntegrityError,makePack,gzipJSON,ungzipJSON,validatePack,packKey,packBounds,PACK_SIZE,MAX_PACKS} from '../src/archive.mjs';
import {VERSION,DEFAULT_DAY,validDay} from '../public/generator.mjs';

export const ACCOUNT_ID='f12249d05845494d385d80253a902b04';
const DATABASE_ID='04109216-f017-4e36-b983-9df66b4381f8';
const BUCKET='collective-pensieve-synthetic-journals';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const hash=(kind,bytes)=>createHash(kind).update(bytes).digest('hex');
const stripEtag=value=>String(value||'').replace(/^W\//,'').replaceAll('"','').trim();
export class UploadPause extends Error {constructor(reason,details={}){super(reason);this.name='UploadPause';this.details=details;}}

export function parseArgs(argv){
  const values={};
  for(let i=0;i<argv.length;i++){
    const arg=argv[i];
    if(arg==='--help'){values.help=true;continue;}
    if(!arg.startsWith('--')||!argv[i+1]||argv[i+1].startsWith('--'))throw Error(`Expected a value after ${arg}`);
    values[arg.slice(2)]=argv[++i];
  }
  const allowed=new Set(['help','target-records','max-packs','day','account-id','database-id','bucket','state-file','pause-file','approval-file','budget-usd','daily-d1-rows','daily-d1-baseline','d1-baseline-rows','max-db-bytes','requests-per-second','concurrency']);
  for(const key of Object.keys(values))if(!allowed.has(key))throw Error(`Unknown option --${key}`);
  const number=(key,fallback,min,max)=>{
    const value=values[key]===undefined?fallback:Number(values[key]);
    if(!Number.isFinite(value)||value<min||value>max)throw Error(`Invalid --${key}`);
    return value;
  };
  const targetRecords=number('target-records',100_000,1000,MAX_PACKS*PACK_SIZE);
  if(!Number.isSafeInteger(targetRecords)||targetRecords%PACK_SIZE)throw Error('Target must be a whole number of 1,000-record packs');
  const accountId=values['account-id']||process.env.CLOUDFLARE_ACCOUNT_ID||ACCOUNT_ID;
  if(accountId!==ACCOUNT_ID)throw Error('Refusing to upload into another Cloudflare account');
  const day=values.day||DEFAULT_DAY;
  if(!validDay(day)||day!==DEFAULT_DAY)throw Error(`This archive is restricted to ${DEFAULT_DAY}`);
  const databaseId=values['database-id']||process.env.CLOUDFLARE_D1_DATABASE_ID||DATABASE_ID;
  if(!/^[\da-f-]{36}$/i.test(databaseId))throw Error('Invalid D1 database ID');
  const bucket=values.bucket||BUCKET;
  if(bucket!==BUCKET)throw Error('Refusing another R2 bucket');
  const maxPacks=number('max-packs',targetRecords/PACK_SIZE,1,MAX_PACKS);
  const concurrency=number('concurrency',2,1,2);
  if(!Number.isSafeInteger(maxPacks)||!Number.isSafeInteger(concurrency))throw Error('Pack and concurrency limits must be integers');
  const stateFile=resolve(values['state-file']||`./direct-upload-${day}.json`);
  return {help:values.help,accountId,databaseId,bucket,day,targetRecords,targetPacks:targetRecords/PACK_SIZE,maxPacks,concurrency,stateFile,pauseFile:resolve(values['pause-file']||stateFile+'.pause'),approvalFile:values['approval-file']?resolve(values['approval-file']):null,budgetUSD:number('budget-usd',25,.01,25),dailyD1Rows:number('daily-d1-rows',80_000,1,80_000),dailyD1Baseline:number('d1-baseline-rows',number('daily-d1-baseline',0,0,80_000),0,80_000),maxDatabaseBytes:number('max-db-bytes',450_000_000,1,10_000_000_000),requestsPerSecond:number('requests-per-second',3,.1,3)};
}

export function validateApproval(config,approval,at=Date.now()){
  if(config.targetRecords<=1_000_000)return;
  if(!approval||approval.approved!==true||approval.quotasVerified!==true)throw Error('Full backfill requires an approved budget/quota evidence JSON file');
  if(approval.accountId!==config.accountId||approval.day!==config.day||approval.targetRecords!==500_000_000)throw Error('Budget approval account/day/target mismatch');
  if(!(Number(approval.measuredPilotRecords)>=1_000_000))throw Error('One-million-record measured pilot required before full backfill');
  if(!(Number(approval.projectedTotalUsd)>=0&&Number(approval.projectedTotalUsd)<=config.budgetUSD&&Number(approval.budgetUSD)>=Number(approval.projectedTotalUsd)&&Number(approval.budgetUSD)<=25))throw Error('Full backfill projection exceeds the authorized budget');
  if(!(Date.parse(approval.validUntil)>at))throw Error('Budget approval is expired or missing validUntil');
  for(const field of ['projectedDays','storageRampUsd','measuredD1RowsPerPack','measuredPilotDatabaseBytes'])if(!Number.isFinite(Number(approval[field]))||Number(approval[field])<0)throw Error(`Budget approval missing measured ${field}`);
  if(Number(approval.projectedDays)<=0||Number(approval.measuredD1RowsPerPack)<=0||Number(approval.measuredPilotDatabaseBytes)<=0)throw Error('Budget approval has no measured runtime/D1 footprint');
}

export function validateCheckpoint(checkpoint,config){
  if(!checkpoint)return null;
  if(checkpoint.schema!==1||checkpoint.accountId!==config.accountId||checkpoint.bucket!==config.bucket||checkpoint.databaseId!==config.databaseId||checkpoint.day!==config.day||checkpoint.archiveVersion!==VERSION||!Number.isSafeInteger(checkpoint.nextPack)||checkpoint.nextPack<0||checkpoint.nextPack>MAX_PACKS)throw Error('Durable checkpoint does not match this archive');
  return checkpoint;
}

export function grossCostUpperBound(metrics){
  // One billing period, gross units rounded upward, before free allowances.
  // This excludes multi-month storage ramp; full-run approval must include that separately.
  const units=(value,size)=>Math.ceil(Math.max(0,Number(value||0))/size);
  return units(metrics.r2ClassA,1e6)*4.5+units(metrics.r2ClassB,1e6)*.36+units(metrics.d1RowsWritten,1e6)+units(metrics.archivedBytes,1e9)*.015;
}

export class RateGate {
  constructor(perSecond=3,clock=()=>Date.now(),wait=sleep){this.interval=1000/perSecond;this.next=0;this.clock=clock;this.wait=wait;}
  async take(){const current=this.clock(),due=Math.max(current,this.next);this.next=due+this.interval;if(due>current)await this.wait(due-current);}
}

function parseHeaders(raw){
  const result={};
  for(const line of raw.split(/\r?\n/)){
    const status=/^HTTP\/\S+\s+(\d+)/.exec(line);
    if(status){for(const key of Object.keys(result))delete result[key];result.status=Number(status[1]);continue;}
    const position=line.indexOf(':');
    if(position>0){const key=line.slice(0,position).toLowerCase();if(['etag','content-length','retry-after','content-encoding'].includes(key))result[key]=line.slice(position+1).trim();}
  }
  return result;
}
export function splitHttpResponse(raw){
  let position=0,headers={};
  while(raw.subarray(position,position+5).toString()==='HTTP/'){
    const end=raw.indexOf('\r\n\r\n',position);
    if(end<0)throw Error('Incomplete HTTP headers from curl');
    headers=parseHeaders(raw.subarray(position,end).toString());
    position=end+4;
  }
  if(!headers.status)throw Error('No HTTP status received from curl');
  return {headers,body:raw.subarray(position)};
}

/** Token reaches curl through an anonymous stdin pipe, never argv, reports or disk. */
export class CloudflareClient {
  constructor(config,metrics,token,temporaryDirectory){this.config=config;this.metrics=metrics;this.token=token;this.temporaryDirectory=temporaryDirectory;this.gate=new RateGate(config.requestsPerSecond);this.putGate=new RateGate(2);this.sequence=0;}
  async call(method,path,{body,headers={},allow404=false,kind}={}){
    for(let attempt=0;attempt<4;attempt++){
      await this.gate.take();
      if(method==='PUT')await this.putGate.take();
      this.metrics.apiCalls++;
      if(kind==='r2')this.metrics[method==='PUT'?'r2ClassA':'r2ClassB']++;
      const input=[`url = ${JSON.stringify('https://api.cloudflare.com/client/v4'+path)}`,`header = ${JSON.stringify('Authorization: Bearer '+this.token)}`];
      for(const [key,value] of Object.entries(headers))input.push(`header = ${JSON.stringify(key+': '+value)}`);
      let bodyPath;
      if(body!==undefined){
        bodyPath=join(this.temporaryDirectory,`request-${this.sequence++}.bin`);
        const bytes=typeof body==='function'?body():body;
        await writeFile(bodyPath,Buffer.isBuffer(bytes)||bytes instanceof Uint8Array?bytes:Buffer.from(bytes),{mode:0o600});
        input.push(`data-binary = ${JSON.stringify('@'+bodyPath)}`);
      }
      const args=['--silent','--show-error','--max-time','60',...(method==='HEAD'?['--head']:['--include','--request',method]),'--config','-'];
      let response;
      try{
        response=await new Promise((resolve,reject)=>{
          const child=spawn('curl',args,{stdio:['pipe','pipe','pipe']});
          const stdout=[];
          child.stdout.on('data',part=>stdout.push(part));child.stderr.on('data',()=>{});
          child.on('error',reject);
          child.on('close',code=>{if(code)reject(Error(`curl transport failure (${code}); no request secrets logged`));else{try{resolve(splitHttpResponse(Buffer.concat(stdout)));}catch(error){reject(error);}}});
          child.stdin.end(input.join('\n')+'\n');
        });
      }catch(error){if(attempt<3){this.metrics.retries++;await sleep(1000*2**attempt);continue;}throw error;}
      finally{if(bodyPath)await rm(bodyPath,{force:true});}
      const status=response.headers.status;
      if(status>=200&&status<300)return response;
      if(status===404&&allow404)return null;
      if(status===429)throw new UploadPause('waiting-api-rate-limit',{retryAfter:response.headers['retry-after']||null});
      let errors=[];try{errors=JSON.parse(response.body.toString()).errors||[];}catch{}
      const summary=errors.map(error=>`${error.code||''} ${error.message||''}`).join('; ').slice(0,300);
      if(/quota|daily|limit|billing|free tier/i.test(summary))throw new UploadPause('waiting-cloudflare-quota',{httpStatus:status,serviceErrors:summary});
      if(status>=500&&attempt<3){this.metrics.retries++;await sleep(1000*2**attempt);continue;}
      throw Error(`Cloudflare ${method} ${path.split('/').slice(0,6).join('/')} HTTP ${status}${summary?': '+summary:''}`);
    }
  }
  objectPath(key){return `/accounts/${this.config.accountId}/r2/buckets/${this.config.bucket}/objects/${key.split('/').map(encodeURIComponent).join('/')}`;}
  async sql(sql,params=[]){
    const response=await this.call('POST',`/accounts/${this.config.accountId}/d1/database/${this.config.databaseId}/query`,{headers:{'Content-Type':'application/json'},body:JSON.stringify({sql,params})});
    const payload=JSON.parse(response.body.toString());
    if(!payload.success)throw new UploadPause('waiting-d1-query',{serviceErrors:(payload.errors||[]).map(x=>x.message).join('; ').slice(0,300)});
    if(!Array.isArray(payload.result)||payload.result.some(item=>item.success===false||item.error))throw new UploadPause('waiting-d1-statement',{serviceErrors:'D1 did not confirm every statement committed'});
    this.metrics.d1ApiCalls++;
    for(const item of payload.result||[]){
      this.metrics.d1RowsRead+=Number(item.meta?.rows_read||0);
      this.metrics.d1RowsWritten+=Number(item.meta?.rows_written||0);
      this.metrics.databaseBytes=Math.max(this.metrics.databaseBytes||0,Number(item.meta?.size_after||0));
      this.metrics.daily.rows+=Number(item.meta?.rows_written||0);
    }
    return payload.result||[];
  }
}

export function indexBatchSql(packs,day){
  if(!packs.length||packs.length>5)throw Error('D1 index batches must contain 1..5 packs');
  const params=[],timestamp=new Date().toISOString();
  const rows=packs.map(pack=>{
    const bounds=packBounds(pack.packIndex);
    params.push(pack.key,day,pack.packIndex,bounds.start,bounds.end,bounds.count,timestamp,pack.bytes,pack.sha256,pack.generatorVersion,timestamp,pack.generationMs||0,pack.compressionMs||0,pack.processingWallMs||0,pack.etag);
    return "(?,?,?,?,?,?,?,'stored',?,?,?,?,?,?,?,?)";
  });
  return {sql:`INSERT INTO journal_shards(r2_key,day,pack_index,start_id,end_id,item_count,created_at,status,stored_bytes,checksum_sha256,generator_version,verified_at,generation_ms,compression_ms,processing_wall_ms,r2_etag) VALUES ${rows.join(',')} ON CONFLICT(day,pack_index) DO UPDATE SET r2_key=excluded.r2_key,start_id=excluded.start_id,end_id=excluded.end_id,item_count=excluded.item_count,status='stored',stored_bytes=excluded.stored_bytes,checksum_sha256=excluded.checksum_sha256,generator_version=excluded.generator_version,verified_at=excluded.verified_at,generation_ms=CASE WHEN excluded.generation_ms>0 THEN excluded.generation_ms ELSE journal_shards.generation_ms END,compression_ms=CASE WHEN excluded.compression_ms>0 THEN excluded.compression_ms ELSE journal_shards.compression_ms END,processing_wall_ms=excluded.processing_wall_ms,r2_etag=excluded.r2_etag`,params};
}

export async function uploadOne(client,config,index,row){
  const started=performance.now(),key=row?.r2_key||packKey(config.day,index);
  // The management object API does not support HEAD (405); GET preserves raw gzip
  // and independently verifies the bytes, without an S3 secret or Worker CPU.
  let existing=await client.call('GET',client.objectPath(key),{headers:{'Accept-Encoding':'gzip'},allow404:true,kind:'r2'});
  if(existing){
    const etag=stripEtag(existing.headers.etag),size=existing.body.length;
    if(row?.status==='stored'&&row.r2_etag&&etag===stripEtag(row.r2_etag)&&row.checksum_sha256===hash('sha256',existing.body)&&size===row.stored_bytes&&etag===hash('md5',existing.body))return {packIndex:index,key,bytes:size,sha256:row.checksum_sha256,etag,generatorVersion:row.generator_version||'legacy-prose-v3',wasWritten:false,alreadyIndexed:true,processingWallMs:performance.now()-started};
    const response=existing;
    let archive,md5;
    try{
      if(response.body[0]!==31||response.body[1]!==139)throw new ArchiveIntegrityError('R2 did not return original gzip bytes; refusing unverified indexing');
      let decoded;
      try{decoded=await ungzipJSON(response.body);}catch{throw new ArchiveIntegrityError('Existing R2 object is not valid gzip JSON');}
      archive=validatePack(decoded,config.day,index);
      md5=hash('md5',response.body);
      if(etag&&md5!==etag)throw new ArchiveIntegrityError('Existing R2 object ETag does not match downloaded gzip');
    }catch(error){
      if(row&&error instanceof ArchiveIntegrityError)await client.sql("UPDATE journal_shards SET status='corrupt' WHERE day=? AND pack_index=?",[config.day,index]);
      throw error;
    }
    return {packIndex:index,key,bytes:response.body.length,sha256:hash('sha256',response.body),etag:md5,generatorVersion:archive.generatorVersion||archive.records[0].generatorVersion||'legacy-prose-v3',wasWritten:false,alreadyIndexed:false,processingWallMs:performance.now()-started};
  }
  // Remove known-missing rows from physical totals before attempting a repair.
  if(row?.status==='stored')await client.sql("UPDATE journal_shards SET status='missing' WHERE day=? AND pack_index=?",[config.day,index]);
  let phase=performance.now();const archive=makePack(config.day,index);const generationMs=performance.now()-phase;
  phase=performance.now();const bytes=await gzipJSON(archive);const compressionMs=performance.now()-phase;
  const sha256=hash('sha256',bytes),etag=hash('md5',bytes);
  const put=await client.call('PUT',client.objectPath(key),{headers:{'Content-Type':'application/json','Content-Encoding':'gzip'},body:bytes,kind:'r2'});
  if(put.headers.etag&&stripEtag(put.headers.etag)!==etag)throw Error('R2 PUT ETag differs from generated gzip; refusing index');
  const verified=await client.call('GET',client.objectPath(key),{headers:{'Accept-Encoding':'gzip'},kind:'r2'});
  if(stripEtag(verified.headers.etag)!==etag||verified.body.length!==bytes.length||hash('sha256',verified.body)!==sha256)throw Error('R2 download does not verify uploaded gzip; refusing index');
  return {packIndex:index,key,bytes:bytes.length,sha256,etag,generatorVersion:archive.generatorVersion||archive.records[0].generatorVersion||'legacy-prose-v3',generationMs,compressionMs,processingWallMs:performance.now()-started,wasWritten:true,alreadyIndexed:false};
}

function freshMetrics(config){return {apiCalls:0,r2ClassA:0,r2ClassB:0,d1ApiCalls:0,d1RowsRead:0,d1RowsWritten:0,retries:0,processedPacks:0,newPacks:0,archivedBytes:0,databaseBytes:0,processCpuMs:0,wallMs:0,daily:{date:new Date().toISOString().slice(0,10),rows:config.dailyD1Baseline}};}
function checkpointSkeleton(config){return {schema:1,accountId:config.accountId,databaseId:config.databaseId,bucket:config.bucket,day:config.day,archiveVersion:VERSION,targetRecords:config.targetRecords,nextPack:0,state:'running',metrics:freshMetrics(config),updatedAt:new Date().toISOString()};}
export function assertNextBatchBudget(config,checkpoint,batchSize,approval){
  const metrics=checkpoint.metrics;
  const rowsPerPack=Math.max(16,Number(approval?.measuredD1RowsPerPack||0),metrics.d1RowsWritten/Math.max(1,metrics.processedPacks)*1.2);
  if(metrics.daily.rows+Math.ceil(rowsPerPack*batchSize)+10>config.dailyD1Rows)throw new UploadPause('waiting-daily-d1-quota',{usedRows:metrics.daily.rows,dailyGuard:config.dailyD1Rows,predictedBatchRows:Math.ceil(rowsPerPack*batchSize)});
  if(metrics.databaseBytes>=config.maxDatabaseBytes)throw new UploadPause('waiting-database-size-quota',{databaseBytes:metrics.databaseBytes,maxDatabaseBytes:config.maxDatabaseBytes});
  const predictedBytes=Math.max(1024*1024,metrics.archivedBytes/Math.max(1,metrics.processedPacks))*batchSize;
  const predicted={...metrics,r2ClassA:metrics.r2ClassA+batchSize+2,r2ClassB:metrics.r2ClassB+batchSize*2+1,d1RowsWritten:metrics.d1RowsWritten+Math.ceil(rowsPerPack*batchSize),archivedBytes:metrics.archivedBytes+predictedBytes};
  if(grossCostUpperBound(predicted)>config.budgetUSD)throw new UploadPause('waiting-budget-approval',{grossCostUpperBoundUsd:grossCostUpperBound(metrics),predictedOnePeriodGrossUpperBoundUsd:grossCostUpperBound(predicted),budgetUSD:config.budgetUSD});
}

/** Hand completed direct bytes to Cloudflare's read-only inventory, never Queue generation. */
export async function scheduleReadOnlyVerification(client,config,checkpoint){
  const observed=checkpoint.observedD1Totals;
  if(!observed||Number(observed.packs)!==config.targetPacks||Number(observed.journals)!==config.targetRecords||!(Number(observed.bytes)>0))throw new UploadPause('waiting-exact-archive-counts',{observedD1Totals:observed||null,targetPacks:config.targetPacks,targetRecords:config.targetRecords});
  const totalsResult=await client.sql('SELECT stored_packs,stored_records,stored_bytes FROM archive_totals WHERE day=?',[config.day]);
  const canonical=totalsResult[0]?.results?.[0];
  if(!canonical||Number(canonical.stored_packs)!==config.targetPacks||Number(canonical.stored_records)!==config.targetRecords||Number(canonical.stored_bytes)!==Number(observed.bytes)||Number(checkpoint.metrics.archivedBytes)!==Number(observed.bytes))throw new UploadPause('waiting-canonical-archive-totals',{observedD1Totals:observed,canonicalTotals:canonical||null,verifiedPrefixBytes:checkpoint.metrics.archivedBytes});
  const jobsResult=await client.sql("SELECT COUNT(*) AS unfinished FROM archive_pack_jobs WHERE day=? AND state IN ('pending','queued','processing')",[config.day]);
  if(Number(jobsResult[0]?.results?.[0]?.unfinished||0)>0)throw new UploadPause('waiting-existing-cloudflare-generation',{reason:'Generation jobs remain pending, queued, or processing'});
  const previousResult=await client.sql('SELECT * FROM archive_runs WHERE day=?',[config.day]);
  const previous=previousResult[0]?.results?.[0];
  if(previous?.active){
    if(['verifying','verifying-samples'].includes(previous.state)&&Number(previous.target_packs)===config.targetPacks&&Number(previous.next_pack)===config.targetPacks)return {verificationScheduled:true,state:previous.state,alreadyScheduled:true};
    throw new UploadPause('waiting-existing-cloudflare-generation',{reason:'An active Cloudflare run must finish or be paused before direct-upload verification',state:previous.state});
  }
  const timestamp=new Date().toISOString();
  // The guards are repeated inside this single UPSERT so an intervening queue
  // start or physical-index change cannot turn read-only handoff into generation.
  const guards="NOT EXISTS(SELECT 1 FROM archive_pack_jobs WHERE day=? AND state IN ('pending','queued','processing')) AND EXISTS(SELECT 1 FROM archive_totals WHERE day=? AND stored_packs=? AND stored_records=? AND stored_bytes=?)";
  const params=[config.day,config.targetPacks,config.targetPacks,100,timestamp,timestamp,timestamp,config.budgetUSD,
    config.day,config.day,config.targetPacks,config.targetRecords,Number(observed.bytes),
    config.day,config.day,config.targetPacks,config.targetRecords,Number(observed.bytes)];
  await client.sql(`INSERT INTO archive_runs(day,next_pack,target_packs,per_tick,active,created_at,updated_at,state,max_pending,max_attempts,started_at,budget_usd,pause_reason,lease_until,lease_token,inventory_cursor,inventory_packs,inventory_bytes,inventory_sample_cursor,reconciled_at)
    SELECT ?,?,?,?,1,?,?,'verifying',1000,3,?,?,NULL,0,NULL,NULL,0,0,0,NULL WHERE ${guards}
    ON CONFLICT(day) DO UPDATE SET next_pack=excluded.next_pack,target_packs=excluded.target_packs,per_tick=excluded.per_tick,active=1,updated_at=excluded.updated_at,state='verifying',max_pending=1000,max_attempts=3,started_at=excluded.started_at,budget_usd=excluded.budget_usd,pause_reason=NULL,lease_until=0,lease_token=NULL,inventory_cursor=NULL,inventory_packs=0,inventory_bytes=0,inventory_sample_cursor=0,reconciled_at=NULL
    WHERE archive_runs.active=0 AND ${guards}`,params);
  const scheduledResult=await client.sql('SELECT active,state,next_pack,target_packs FROM archive_runs WHERE day=?',[config.day]);
  const scheduled=scheduledResult[0]?.results?.[0];
  if(!scheduled?.active||!['verifying','verifying-samples'].includes(scheduled.state)||Number(scheduled.target_packs)!==config.targetPacks||Number(scheduled.next_pack)!==config.targetPacks)throw new UploadPause('waiting-verification-handoff',{reason:'Atomic read-only inventory guard rejected the handoff'});
  return {verificationScheduled:true,state:scheduled.state,alreadyScheduled:false};
}

export async function runUpload(config,{clientFactory,token=process.env.CLOUDFLARE_API_TOKEN,log=console.log}={}){
  if(!token&&!clientFactory)throw Error('CLOUDFLARE_API_TOKEN environment binding is missing');
  const approval=config.approvalFile?JSON.parse(await readFile(config.approvalFile,'utf8')):null;
  validateApproval(config,approval);
  const temporaryDirectory=await mkdtemp(join(tmpdir(),'pensieve-direct-'));
  let checkpoint=checkpointSkeleton(config),client;
  const checkpointKey=`jobs/direct/${config.day}.json`;
  let pauseRequested=false;
  const pause=()=>{pauseRequested=true;};process.once('SIGINT',pause);process.once('SIGTERM',pause);
  const started=Date.now(),cpuStart=process.cpuUsage();
  let priorCpu=0,priorWall=0;
  try{
    client=clientFactory?clientFactory(checkpoint.metrics):new CloudflareClient(config,checkpoint.metrics,token,temporaryDirectory);
    const saved=await client.call('GET',client.objectPath(checkpointKey),{allow404:true,kind:'r2'});
    if(saved){
      const startupMetrics=client.metrics;
      checkpoint=validateCheckpoint(JSON.parse(saved.body.toString()),config);
      checkpoint.metrics.apiCalls+=startupMetrics.apiCalls;checkpoint.metrics.r2ClassB+=startupMetrics.r2ClassB;
      client.metrics=checkpoint.metrics;
    }
    const currentDay=new Date().toISOString().slice(0,10);
    if(checkpoint.metrics.daily.date!==currentDay)checkpoint.metrics.daily={date:currentDay,rows:config.dailyD1Baseline};
    checkpoint.metrics.daily.rows=Math.max(checkpoint.metrics.daily.rows,config.dailyD1Baseline);
    priorCpu=checkpoint.metrics.processCpuMs||0;priorWall=checkpoint.metrics.wallMs||0;
    checkpoint.targetRecords=config.targetRecords;checkpoint.state='running';checkpoint.lastError=null;
    checkpoint.verificationScheduled=false;checkpoint.verificationState=null;
    const save=async()=>{
      const cpu=process.cpuUsage(cpuStart);
      checkpoint.metrics.processCpuMs=priorCpu+(cpu.user+cpu.system)/1000;
      checkpoint.metrics.wallMs=priorWall+Date.now()-started;
      checkpoint.updatedAt=new Date().toISOString();
      checkpoint.grossOnePeriodUpperBoundUsd=grossCostUpperBound(checkpoint.metrics);
      checkpoint.costScope='One billing period gross rounded usage, before allowances; excludes multi-month storage ramp and pre-existing account usage; invoice remains unknown';
      checkpoint.invoiceMeasuredUsd=null;
      await mkdir(dirname(config.stateFile),{recursive:true});
      // PUT itself is an archive-control object, never a journal archive pack.
      await client.call('PUT',client.objectPath(checkpointKey),{headers:{'Content-Type':'application/json'},body:()=>JSON.stringify(checkpoint),kind:'r2'});
      await writeFile(config.stateFile,JSON.stringify(checkpoint,null,2)+'\n',{mode:0o600});
    };
    let processedThisInvocation=0;
    try{
      while(checkpoint.nextPack<config.targetPacks&&processedThisInvocation<config.maxPacks){
        try{await access(config.pauseFile);pauseRequested=true;}catch{}
        if(pauseRequested)throw new UploadPause('paused-by-user');
        const batchSize=Math.min(5,config.targetPacks-checkpoint.nextPack,config.maxPacks-processedThisInvocation);
        assertNextBatchBudget(config,checkpoint,batchSize,approval);
        const first=checkpoint.nextPack,last=first+batchSize;
        const query=await client.sql('SELECT * FROM journal_shards WHERE day=? AND pack_index>=? AND pack_index<?',[config.day,first,last]);
        const rows=new Map((query[0]?.results||[]).map(row=>[row.pack_index,row]));
        const packs=[];
        for(let offset=0;offset<batchSize;offset+=config.concurrency){
          const group=Array.from({length:Math.min(config.concurrency,batchSize-offset)},(_,n)=>first+offset+n);
          const settled=await Promise.allSettled(group.map(index=>uploadOne(client,config,index,rows.get(index))));
          for(const item of settled){if(item.status==='rejected')throw item.reason;packs.push(item.value);}
        }
        const toIndex=packs.filter(pack=>!pack.alreadyIndexed);
        if(toIndex.length){const batch=indexBatchSql(toIndex,config.day);await client.sql(batch.sql,batch.params);}
        checkpoint.nextPack=last;
        checkpoint.metrics.processedPacks+=packs.length;
        checkpoint.metrics.newPacks+=packs.filter(pack=>pack.wasWritten).length;
        checkpoint.metrics.archivedBytes+=packs.reduce((sum,pack)=>sum+pack.bytes,0);
        processedThisInvocation+=packs.length;
        await save();
        log(JSON.stringify({state:checkpoint.state,targetRecords:config.targetRecords,verifiedPrefixRecords:checkpoint.nextPack*PACK_SIZE,processedThisInvocation,bytes:checkpoint.metrics.archivedBytes,d1RowsWritten:checkpoint.metrics.d1RowsWritten,dailyD1Rows:checkpoint.metrics.daily.rows,grossOnePeriodUpperBoundUsd:checkpoint.grossOnePeriodUpperBoundUsd}));
      }
      checkpoint.state=checkpoint.nextPack>=config.targetPacks?'target-reached-awaiting-reconciliation':'paused-invocation-pack-limit';
    }catch(error){
      checkpoint.state=error instanceof UploadPause?error.message:'paused-failure';
      checkpoint.lastError={reason:error.message,details:error.details||null,at:new Date().toISOString()};
      try{await save();}catch{await writeFile(config.stateFile,JSON.stringify(checkpoint,null,2)+'\n',{mode:0o600});}
      log(JSON.stringify({state:checkpoint.state,nextPack:checkpoint.nextPack,lastError:checkpoint.lastError}));
      return checkpoint;
    }
    await save();
    const totals=await client.sql("SELECT COUNT(*) AS packs,COALESCE(SUM(item_count),0) AS journals,COALESCE(SUM(stored_bytes),0) AS bytes FROM journal_shards WHERE day=? AND status='stored' AND pack_index<?",[config.day,config.targetPacks]);
    checkpoint.observedD1Totals=totals[0]?.results?.[0]||null;
    const observed=checkpoint.metrics;
    const perPack=observed.archivedBytes/Math.max(1,observed.processedPacks);
    checkpoint.projection={basis:'Measured direct-uploader packs; gross charges before allowances; no invoice claim',fullPacks:MAX_PACKS,averageCompressedBytes:perPack,fullStoredGB:perPack*MAX_PACKS/1e9,firstMonthR2StorageUsd:perPack*MAX_PACKS/1e9*.015,directGenerationCloudflareCpuUsd:0,queueOperations:0,actualProcessCpuMs:observed.processCpuMs,estimatedFullDirectProcessCpuMs:observed.processCpuMs/Math.max(1,observed.processedPacks)*MAX_PACKS,d1RowsPerProcessedPack:observed.d1RowsWritten/Math.max(1,observed.processedPacks)};
    if(checkpoint.nextPack>=config.targetPacks){
      try{
        const scheduled=await scheduleReadOnlyVerification(client,config,checkpoint);
        checkpoint.verificationScheduled=scheduled.verificationScheduled;
        checkpoint.verificationState=scheduled.state;
        checkpoint.state='target-reached-verification-scheduled';
      }catch(error){
        checkpoint.verificationScheduled=false;
        checkpoint.state=error instanceof UploadPause?error.message:'paused-verification-scheduling-failure';
        checkpoint.lastError={reason:error.message,details:error.details||null,at:new Date().toISOString()};
      }
    }
    await save();
    log(JSON.stringify({state:checkpoint.state,verificationScheduled:checkpoint.verificationScheduled===true,observedD1Totals:checkpoint.observedD1Totals,projection:checkpoint.projection,durableCheckpoint:checkpointKey,localReport:config.stateFile}));
    return checkpoint;
  }finally{
    process.removeListener('SIGINT',pause);process.removeListener('SIGTERM',pause);
    await rm(temporaryDirectory,{recursive:true,force:true});
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const config=parseArgs(process.argv.slice(2));
    if(config.help)console.log('bun scripts/upload-r2.mjs --target-records 100000 --max-packs 100 [--state-file report.json] [--daily-d1-baseline ROWS]\nResume by running again with a larger target. Targets above 1M require --approval-file verified-budget.json. Create <state-file>.pause or send SIGTERM to pause after the current bounded batch. No SSH, token arguments, or paid plan changes.');
    else{const result=await runUpload(config);if(!result.state.startsWith('target-reached'))process.exitCode=2;}
  }catch(error){console.error(error.message);process.exitCode=1;}
}
