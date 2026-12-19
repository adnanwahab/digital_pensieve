/** Bounded Cloudflare-native archival. D1 is a durable outbox; R2 is the physical source of truth. */
import {DEFAULT_DAY, VERSION, validDay} from '../public/generator.mjs';
import {MAX_PACKS, PACK_SIZE, isValidPack, writePack, reconcilePack} from './archive.mjs';

export class PipelineError extends Error {
  constructor(status,message){super(message);this.status=status;this.name='PipelineError';}
}
const LIMIT_USD=25, PILOT_PACKS=1000, DISPATCH_LEASE_MS=120000, JOB_LEASE_MS=600000;
const now=()=>new Date().toISOString();
const sampleIndexes=packs=>packs>0?[0,Math.min(1,packs-1),Math.floor((packs-1)/2),packs-1].filter((value,index,array)=>array.indexOf(value)===index):[];
const verificationState=state=>state==='verifying'||state==='verifying-samples';
const changes=result=>Number(result?.meta?.changes??result?.changes??0);
const rows=result=>result?.results||[];
function dayValue(day=DEFAULT_DAY){if(!validDay(day)||day!==DEFAULT_DAY)throw new PipelineError(400,`This deployment archives only ${DEFAULT_DAY}`);return day;}
function integer(value,fallback,min,max,label){const n=value==null?fallback:Number(value);if(!Number.isSafeInteger(n)||n<min||n>max)throw new PipelineError(400,`${label} must be an integer ${min}..${max}`);return n;}
function safeError(error){return String(error?.message||'Archive operation failed').replace(/Bearer\s+\S+/gi,'[redacted]').slice(0,300);}
async function runFor(env,day){return env.META_DB.prepare('SELECT * FROM archive_runs WHERE day=?').bind(day).first();}
async function totalsFor(env,day){return await env.META_DB.prepare('SELECT * FROM archive_totals WHERE day=?').bind(day).first()||{stored_packs:0,stored_records:0,stored_bytes:0,processing_wall_ms:0};}
async function metricsFor(env,day){return await env.META_DB.prepare('SELECT * FROM archive_metrics WHERE day=?').bind(day).first()||{};}
async function audit(env,day,event,detail={}){await env.META_DB.prepare('INSERT INTO archive_audit(day,event,detail_json,created_at) VALUES(?,?,?,?)').bind(day,event,JSON.stringify(detail),now()).run();}
async function metric(env,day,delta={}){
  await env.META_DB.prepare(`INSERT INTO archive_metrics(day,queue_sends,queue_receives,failed_attempts,retries,r2_reads,r2_writes,processing_wall_ms,successful_jobs)
  VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(day) DO UPDATE SET queue_sends=queue_sends+excluded.queue_sends,
  queue_receives=queue_receives+excluded.queue_receives,failed_attempts=failed_attempts+excluded.failed_attempts,
  retries=retries+excluded.retries,r2_reads=r2_reads+excluded.r2_reads,r2_writes=r2_writes+excluded.r2_writes,
  processing_wall_ms=processing_wall_ms+excluded.processing_wall_ms,successful_jobs=successful_jobs+excluded.successful_jobs`)
    .bind(day,delta.queueSends||0,delta.queueReceives||0,delta.failedAttempts||0,delta.retries||0,delta.r2Reads||0,delta.r2Writes||0,delta.processingWallMs||0,delta.successfulJobs||0).run();
}
async function approvalFor(env,day){return env.META_DB.prepare('SELECT * FROM archive_budget_approvals WHERE day=?').bind(day).first();}
function validApproval(approval){return approval&&approval.quotas_verified===1&&approval.pilot_records>=PILOT_PACKS*PACK_SIZE&&approval.cpu_ms_measured>0&&approval.projected_usd<=approval.budget_usd&&approval.budget_usd<=LIMIT_USD&&Date.parse(approval.valid_until)>Date.now();}

/** Every administrative generation path shares the pilot/full-run spending gate. */
export async function authorizePackWrite(env,day,index){
 day=dayValue(day);
 if(!isValidPack(index))throw new PipelineError(400,'Invalid pack index');
 if(index>=PILOT_PACKS&&!validApproval(await approvalFor(env,day)))throw new PipelineError(409,'Generation outside the one-million-record pilot requires measured budget and quota approval');
 return true;
}
function approvalEvidence(approval){try{return JSON.parse(approval?.evidence_json||'{}');}catch{return {};}}
function dailyCap(approval){const evidence=approvalEvidence(approval);return validApproval(approval)&&evidence.planVerified==='paid'?Number(evidence.quotaPolicy?.dailyMessageCap||2000):2000;}

/** Authenticated measurement ingestion, not a claim that application wall time measures CPU/billing. */
export async function approveBudget(env,input={}){
  const day=dayValue(input.day),budget=Number(input.budgetUsd??LIMIT_USD),projection=Number(input.projectedUsd),pilot=Number(input.pilotRecords),cpu=Number(input.cpuMsMeasured);
  const metrics=input.metrics;
  if(input.confirm!=='APPROVE_MEASURED_ARCHIVE_BUDGET')throw new PipelineError(400,'Explicit measured-budget confirmation required');
  if(!Number.isFinite(budget)||budget<=0||budget>LIMIT_USD||!Number.isFinite(projection)||projection<=0||projection>budget)throw new PipelineError(409,'Projection must fit the authorized $25 ceiling');
  if(!Number.isSafeInteger(pilot)||pilot<PILOT_PACKS*PACK_SIZE||!Number.isFinite(cpu)||cpu<=0||input.quotasVerified!==true)throw new PipelineError(409,'A one-million-record pilot, actual provider CPU measurement and verified quotas are required');
  if(!['paid','free'].includes(input.planVerified))throw new PipelineError(409,'The existing plan must be verified; plans are never upgraded automatically');
  if(!metrics||!['d1RowsWritten','r2Writes','queueOperations'].every(k=>Number.isFinite(Number(metrics[k]))&&Number(metrics[k])>0))throw new PipelineError(409,'Provider pilot D1, R2 and Queue operation measurements are required');
  const totals=await totalsFor(env,day);
  if(totals.stored_records<pilot)throw new PipelineError(409,'Pilot records have not been physically archived');
  const policy=input.quotaPolicy||{},cap=Number(policy.dailyMessageCap??2000),duration=Number(policy.projectedDays),ramp=Number(policy.storageRampUsd);
  if(!Number.isSafeInteger(cap)||cap<1||cap>(input.planVerified==='paid'?250000:2000))throw new PipelineError(409,'Daily message cap exceeds the verified plan policy');
  if(!Number.isFinite(duration)||duration<Math.ceil(MAX_PACKS/cap)||!Number.isFinite(ramp)||ramp<0||ramp>projection)throw new PipelineError(409,'Projection must include the complete archive duration and storage ramp cost');
  if(input.planVerified==='free'){
    const limits={dailyQueueOperations:10000,dailyD1RowsWritten:100000,dailyD1RowsRead:5000000,projectedDatabaseBytes:500000000};
    if(!Object.entries(limits).every(([key,max])=>Number.isFinite(Number(policy[key]))&&Number(policy[key])>0&&Number(policy[key])<=max))throw new PipelineError(409,'Free-plan daily operation and database-size forecasts must fit verified quotas');
    const packs=pilot/PACK_SIZE;
    if(Number(policy.dailyQueueOperations)<Math.max(3,Number(metrics.queueOperations)/packs)*cap||Number(policy.dailyD1RowsWritten)<Number(metrics.d1RowsWritten)/packs*cap)throw new PipelineError(409,'Daily operation forecasts cannot be lower than measured pilot operations at the configured cap');
  }
  const validUntil=input.validUntil||new Date(Date.now()+Math.ceil(duration+1)*86400000).toISOString();
  const maxDays=input.planVerified==='free'?366:8;
  if(!Number.isFinite(Date.parse(validUntil))||Date.parse(validUntil)<Date.now()+duration*86400000||Date.parse(validUntil)>Date.now()+maxDays*86400000)throw new PipelineError(400,`Approval must cover the forecast duration and expire within ${maxDays} days`);
  const measured=input.measuredUsd==null?null:Number(input.measuredUsd);
  if(measured!==null&&(!Number.isFinite(measured)||measured<0||measured>=budget))throw new PipelineError(409,'Measured spending already reaches budget or is invalid');
  const evidence={metrics,basis:String(input.basis||'Provider pilot measurements and official pricing').slice(0,2000),pricingAsOf:input.pricingAsOf||null,conservative:input.conservative===true,planVerified:input.planVerified,quotaPolicy:{...policy,dailyMessageCap:cap,projectedDays:duration,storageRampUsd:ramp}};
  await env.META_DB.prepare(`INSERT INTO archive_budget_approvals(day,budget_usd,projected_usd,measured_usd,pilot_records,cpu_ms_measured,quotas_verified,evidence_json,approved_at,valid_until)
    VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(day) DO UPDATE SET budget_usd=excluded.budget_usd,projected_usd=excluded.projected_usd,measured_usd=excluded.measured_usd,pilot_records=excluded.pilot_records,cpu_ms_measured=excluded.cpu_ms_measured,quotas_verified=excluded.quotas_verified,evidence_json=excluded.evidence_json,approved_at=excluded.approved_at,valid_until=excluded.valid_until`)
    .bind(day,budget,projection,measured,pilot,cpu,1,JSON.stringify(evidence),now(),validUntil).run();
  await audit(env,day,'budget-approved',{budgetUsd:budget,projectedUsd:projection,pilotRecords:pilot,validUntil});
  return {ok:true,day,budgetUsd:budget,projectedUsd:projection,validUntil};
}

export async function startRun(env,input={}){
  const day=dayValue(input.day);
  if(input.confirm!=='START_ARCHIVE_WITH_BILLING')throw new PipelineError(400,'Requires confirm: START_ARCHIVE_WITH_BILLING');
  if(!env.ARCHIVE_QUEUE)throw new PipelineError(503,'Queue binding is required');
  const targetId=integer(input.targetId,null,PACK_SIZE,MAX_PACKS*PACK_SIZE,'targetId');
  if(targetId%PACK_SIZE)throw new PipelineError(400,`targetId must be a multiple of ${PACK_SIZE}`);
  const targetPacks=targetId/PACK_SIZE,perTick=integer(input.perTick,100,1,500,'perTick'),maxPending=integer(input.maxPending,1000,1,2000,'maxPending'),maxAttempts=integer(input.maxAttempts,3,1,5,'maxAttempts');
  const approval=await approvalFor(env,day);
  if(targetPacks>PILOT_PACKS&&!validApproval(approval))throw new PipelineError(409,'Full-scale generation is blocked until measured pilot cost and quota approval is stored');
  if(perTick>200&&!(validApproval(approval)&&approvalEvidence(approval).planVerified==='paid'))throw new PipelineError(409,'Unapproved or Free-plan dispatch is limited to 200 packs per invocation');
  const previous=await runFor(env,day),totals=await totalsFor(env,day);
  if(targetPacks<totals.stored_packs||(previous&&targetPacks<previous.next_pack))throw new PipelineError(409,'Cannot shrink a run below already stored or dispatched packs');
  const stamp=now();
  await env.META_DB.prepare(`INSERT INTO archive_runs(day,next_pack,target_packs,per_tick,active,created_at,updated_at,state,max_pending,max_attempts,started_at)
    VALUES(?,?,?,?,1,?,?,'running',?,?,?) ON CONFLICT(day) DO UPDATE SET target_packs=excluded.target_packs,per_tick=excluded.per_tick,active=1,updated_at=excluded.updated_at,state='running',max_pending=excluded.max_pending,max_attempts=excluded.max_attempts,pause_reason=NULL,inventory_cursor=NULL,inventory_packs=0,inventory_bytes=0,inventory_sample_cursor=0,reconciled_at=NULL`)
    .bind(day,previous?.next_pack||0,targetPacks,perTick,stamp,stamp,maxPending,maxAttempts,stamp).run();
  const baseline=await metricsFor(env,day);
  await audit(env,day,previous?'run-resumed':'run-started',{targetId,perTick,maxPending,maxAttempts,circuitBaseline:{failedAttempts:Number(baseline.failed_attempts||0),queueReceives:Number(baseline.queue_receives||0)}});
  return {ok:true,run:await runFor(env,day),note:'Dispatch is not completion. Stored records and R2 inventory reconciliation determine completion.'};
}
export async function pauseRun(env,day=DEFAULT_DAY,reason='Paused by administrator'){
  day=dayValue(day);
  await env.META_DB.prepare("UPDATE archive_runs SET active=0,state='paused',pause_reason=?,updated_at=? WHERE day=?").bind(String(reason).slice(0,300),now(),day).run();
  await audit(env,day,'run-paused',{reason:String(reason).slice(0,300)});
  return {ok:true,day,note:'New writes are stopped; a pack already executing may finish. Pending outbox work remains resumable.'};
}
export async function resumeRun(env,input={}){
  const day=dayValue(input.day),run=await runFor(env,day);
  if(!run)throw new PipelineError(404,'No archive run exists');
  if(input.retryFailed===true){
    await env.META_DB.prepare("UPDATE archive_pack_jobs SET state='pending',attempts=0,lease_until=0,last_error=NULL,updated_at=? WHERE day=? AND state='failed'").bind(now(),day).run();
    await audit(env,day,'failed-packs-retried');
  }
  return startRun(env,{...input,day,targetId:input.targetId??run.target_packs*PACK_SIZE,perTick:input.perTick??run.per_tick,maxPending:input.maxPending??run.max_pending,maxAttempts:input.maxAttempts??run.max_attempts,confirm:input.confirm||'START_ARCHIVE_WITH_BILLING'});
}

async function unfinished(env,day){
  return await env.META_DB.prepare('SELECT pending,queued,processing,failed FROM archive_job_totals WHERE day=?').bind(day).first()||{};
}
async function advanceState(env,day){
  const run=await runFor(env,day);if(!run||!run.active)return run;
  const [totals,jobs]=await Promise.all([totalsFor(env,day),unfinished(env,day)]);
  if(jobs.failed&&!verificationState(run.state)){await pauseRun(env,day,`${jobs.failed} pack(s) exhausted bounded retries`);return runFor(env,day);}
  if(totals.stored_packs>=run.target_packs&&!jobs.pending&&!jobs.queued&&!jobs.processing){
    await env.META_DB.prepare("UPDATE archive_runs SET state='verifying',updated_at=? WHERE day=? AND active=1 AND state='running'").bind(now(),day).run();
  }
  return runFor(env,day);
}

/** Crash-safe outbox: rows exist before sends; stale queued/processing rows are eligible for redelivery. */
export async function dispatchRun(env,runOrDay=DEFAULT_DAY){
  const day=dayValue(typeof runOrDay==='string'?runOrDay:runOrDay?.day),token=crypto.randomUUID(),epoch=Date.now();
  let run=await advanceState(env,day);
  if(!run?.active)return {ok:true,dispatched:0,reason:'paused'};
  if(verificationState(run.state)){
    // A direct importer may hand off an already physically stored corpus for
    // read-only reconciliation. Queue generation approval is unrelated to that
    // bounded inventory work, and must never make it dispatch new packs.
    const target=Number(run.target_packs),totals=await totalsFor(env,day);
    if(!Number.isSafeInteger(target)||target<1||target>MAX_PACKS||Number(totals.stored_packs)!==target||Number(totals.stored_records)!==target*PACK_SIZE){
      await pauseRun(env,day,'Read-only verification requires exact physical pack and record totals within the dataset bounds');
      return {ok:false,dispatched:0,reason:'verification-target-mismatch'};
    }
  }else if(run.target_packs>PILOT_PACKS&&!validApproval(await approvalFor(env,day))){await pauseRun(env,day,'Measured budget approval expired or is missing');return {ok:true,dispatched:0,reason:'budget-gate'};}
  const lease=await env.META_DB.prepare('UPDATE archive_runs SET lease_until=?,lease_token=? WHERE day=? AND active=1 AND lease_until<?').bind(epoch+DISPATCH_LEASE_MS,token,day,epoch).run();
  if(!changes(lease))return {ok:true,dispatched:0,reason:'dispatcher-busy'};
  let sent=0;
  try{
    run=await runFor(env,day);
    if(run.state==='verifying')return await inventoryStep(env,run);
    if(run.state==='verifying-samples')return await inventorySampleStep(env,run);
    const approval=await approvalFor(env,day),cap=dailyCap(approval),utcDay=new Date().toISOString().slice(0,10);
    // Recheck after acquiring the dispatcher lease in case an administrator
    // changed the run while this invocation was waiting for D1.
    if(run.target_packs>PILOT_PACKS&&!validApproval(approval)){await pauseRun(env,day,'Measured budget approval expired or is missing');return {ok:true,dispatched:0,reason:'budget-gate'};}
    if(run.state!=='running'&&run.state!=='waiting-daily-quota'){await pauseRun(env,day,'Unknown archive generation state requires review');return {ok:false,dispatched:0,reason:'invalid-run-state'};}
    if(run.state==='waiting-daily-quota'){
      const daily=await env.META_DB.prepare('SELECT messages_reserved FROM archive_dispatch_daily WHERE utc_day=?').bind(utcDay).first();
      if(Number(daily?.messages_reserved||0)>=cap)return {ok:true,dispatched:0,state:'waiting-daily-quota',reason:'daily-cap',resumesAfterUtcDay:utcDay};
      await env.META_DB.prepare("UPDATE archive_runs SET state='running',pause_reason=NULL,updated_at=? WHERE day=? AND active=1").bind(now(),day).run();
      run=await runFor(env,day);
    }
    const recent=await metricsFor(env,day),lastStart=await env.META_DB.prepare("SELECT detail_json FROM archive_audit WHERE day=? AND event IN ('run-started','run-resumed') ORDER BY id DESC LIMIT 1").bind(day).first();
    let baseline={};try{baseline=JSON.parse(lastStart?.detail_json||'{}').circuitBaseline||{};}catch{}
    const recentFailures=Number(recent.failed_attempts||0)-Number(baseline.failedAttempts||0),recentReceives=Number(recent.queue_receives||0)-Number(baseline.queueReceives||0);
    if(recentFailures>=5&&recentFailures/Math.max(1,recentReceives)>.10){await pauseRun(env,day,'Archive error rate exceeded 10% after at least five failures');return {ok:true,dispatched:0,reason:'error-circuit-breaker'};}
    const jobs=await unfinished(env,day),pending=(jobs.pending||0)+(jobs.queued||0)+(jobs.processing||0);
    const reserve=Math.min(run.per_tick,Math.max(0,run.max_pending-pending),run.target_packs-run.next_pack);
    if(reserve>0){
      const stamp=now(),start=run.next_pack;
      for(let offset=0;offset<reserve;offset+=20){
        const indexes=Array.from({length:Math.min(20,reserve-offset)},(_,j)=>start+offset+j);
        // Four parameters per row stays below D1's 100-bound-parameter limit.
        const values=indexes.map(()=>"(?,?,'pending',?,?)").join(',');
        const args=indexes.flatMap(index=>[day,index,stamp,stamp]);
        await env.META_DB.prepare(`INSERT OR IGNORE INTO archive_pack_jobs(day,pack_index,state,created_at,updated_at) VALUES ${values}`).bind(...args).run();
      }
      // The cursor can advance only after every corresponding outbox row is durable.
      await env.META_DB.prepare('UPDATE archive_runs SET next_pack=?,updated_at=? WHERE day=? AND lease_token=? AND next_pack=?').bind(start+reserve,stamp,day,token,start).run();
    }
    const candidates=rows(await env.META_DB.prepare(`SELECT pack_index,attempts FROM archive_pack_jobs INDEXED BY archive_jobs_pending
      WHERE day=? AND state!='done' AND (state='pending' OR (state='queued' AND sent_at<?) OR (state='processing' AND lease_until<?))
      ORDER BY pack_index LIMIT ?`).bind(day,epoch-JOB_LEASE_MS,epoch,run.per_tick).all());
    for(let i=0;i<candidates.length;i+=100){
      let batch=candidates.slice(i,i+100);
      if(!(await runFor(env,day))?.active)break;
      await env.META_DB.prepare('INSERT OR IGNORE INTO archive_dispatch_daily(utc_day,messages_reserved) VALUES(?,0)').bind(utcDay).run();
      const daily=await env.META_DB.prepare('SELECT messages_reserved FROM archive_dispatch_daily WHERE utc_day=?').bind(utcDay).first();
      const remaining=Math.max(0,cap-Number(daily?.messages_reserved||0));
      batch=batch.slice(0,remaining);
      if(!batch.length){
        await env.META_DB.prepare("UPDATE archive_runs SET state='waiting-daily-quota',pause_reason=?,updated_at=? WHERE day=? AND active=1").bind(`Conservative daily message cap ${cap} reached for ${utcDay}; cron resumes after UTC midnight`,now(),day).run();
        await audit(env,day,'waiting-daily-quota',{utcDay,dailyMessageCap:cap});break;
      }
      const reservation=await env.META_DB.prepare('UPDATE archive_dispatch_daily SET messages_reserved=messages_reserved+? WHERE utc_day=? AND messages_reserved+?<=?').bind(batch.length,utcDay,batch.length,cap).run();
      if(!changes(reservation)){
        await env.META_DB.prepare("UPDATE archive_runs SET state='waiting-daily-quota',pause_reason=?,updated_at=? WHERE day=? AND active=1").bind(`Conservative daily message cap ${cap} reached for ${utcDay}; cron resumes after UTC midnight`,now(),day).run();
        await audit(env,day,'waiting-daily-quota',{utcDay,dailyMessageCap:cap});break;
      }
      // Mark queued BEFORE send so a fast consumer's processing lease cannot be overwritten.
      // A crash before send leaves a durable queued row eligible for stale redelivery.
      for(let n=0;n<batch.length;n+=20){
        const part=batch.slice(n,n+20),placeholders=part.map(()=>'?').join(',');
        await env.META_DB.prepare(`UPDATE archive_pack_jobs SET state='queued',sent_at=?,lease_until=0,updated_at=?
          WHERE day=? AND pack_index IN (${placeholders}) AND state IN ('pending','queued','processing')`).bind(epoch,now(),day,...part.map(x=>x.pack_index)).run();
      }
      await env.ARCHIVE_QUEUE.sendBatch(batch.map(job=>({body:{version:VERSION,day,packIndex:job.pack_index}})));
      sent+=batch.length;
      await metric(env,day,{queueSends:batch.length});
    }
    return {ok:true,dispatched:sent,targetPacks:run.target_packs,cursor:(await runFor(env,day)).next_pack,note:'Queued work is not counted as stored.'};
  }catch(error){
    if(/quota|rate.?limit|limit exceeded|too many requests|daily limit|exceeded.{0,40}limit|\b429\b/i.test(safeError(error)))await pauseRun(env,day,'Cloudflare quota or rate limit requires review');
    throw error;
  }finally{
    await env.META_DB.prepare('UPDATE archive_runs SET lease_until=0,lease_token=NULL WHERE day=? AND lease_token=?').bind(day,token).run();
  }
}

/** One message writes at most one 1,000-record pack; retry count is persisted separately from Queue delivery. */
export async function processMessage(env,message){
  const payload=message.body;
  if(!payload||payload.version!==VERSION||payload.day!==DEFAULT_DAY||!isValidPack(payload.packIndex)){
    message.ack();return {ok:false,reason:'invalid-message'};
  }
  const day=payload.day,index=payload.packIndex,epoch=Date.now();
  let job;
  try{
    const run=await runFor(env,day);
    if(!run||index>=run.target_packs){message.ack();return {ok:false,reason:'outside-authorized-run'};}
    if(verificationState(run.state)){message.ack();return {ok:true,reason:'verification-only'};}
    job=await env.META_DB.prepare('SELECT * FROM archive_pack_jobs WHERE day=? AND pack_index=?').bind(day,index).first();
    if(!job){message.ack();return {ok:false,reason:'no-outbox-job'};}
    await metric(env,day,{queueReceives:1});
    if(job.state==='done'||job.state==='failed'){message.ack();return {ok:true,reason:job.state};}
    if(!run.active){
      await env.META_DB.prepare("UPDATE archive_pack_jobs SET state='pending',lease_until=0,updated_at=? WHERE day=? AND pack_index=? AND state!='done'").bind(now(),day,index).run();
      message.ack();return {ok:true,reason:'paused'};
    }
    if(run.target_packs>PILOT_PACKS&&!validApproval(await approvalFor(env,day))){
      await pauseRun(env,day,'Measured budget approval expired or is missing');
      message.ack();return {ok:false,reason:'budget-gate'};
    }
    // A hard runtime termination cannot execute catch. An expired final lease is
    // therefore a terminal failure, not a duplicate to acknowledge forever.
    if(job.attempts>=run.max_attempts&&job.lease_until<epoch){
      await env.META_DB.prepare("UPDATE archive_pack_jobs SET state='failed',lease_until=0,last_error='Final processing lease expired',updated_at=? WHERE day=? AND pack_index=? AND state!='done'").bind(now(),day,index).run();
      await pauseRun(env,day,'A pack exhausted its processing leases');
      await audit(env,day,'pack-failed',{packIndex:index,error:'Final processing lease expired'});
      message.ack();return {ok:false,reason:'attempts-exhausted'};
    }
    const claimed=await env.META_DB.prepare(`UPDATE archive_pack_jobs SET state='processing',attempts=attempts+1,lease_until=?,updated_at=?
      WHERE day=? AND pack_index=? AND state IN ('pending','queued','processing') AND lease_until<? AND attempts<?`).bind(epoch+JOB_LEASE_MS,now(),day,index,epoch,run.max_attempts).run();
    if(!changes(claimed)){message.ack();return {ok:true,reason:'duplicate-or-leased'};}
    const output=await writePack(env,day,index);
    const t=output.telemetry||{};
    // Publish done after R2 success and the physical metadata write performed by writePack.
    await env.META_DB.prepare("UPDATE archive_pack_jobs SET state='done',lease_until=0,last_error=NULL,updated_at=? WHERE day=? AND pack_index=?").bind(now(),day,index).run();
    await metric(env,day,{r2Reads:t.r2Reads,r2Writes:t.r2Writes,processingWallMs:t.processingWallMs,successfulJobs:1});
    message.ack();
    return {ok:true,packIndex:index,stored:output.count,wasWritten:output.wasWritten};
  }catch(error){
    const run=await runFor(env,day).catch(()=>null);
    const current=await env.META_DB.prepare('SELECT attempts FROM archive_pack_jobs WHERE day=? AND pack_index=?').bind(day,index).first().catch(()=>job);
    const quotaFailure=/quota|rate.?limit|limit exceeded|too many requests|daily limit|exceeded.{0,40}limit|\b429\b/i.test(safeError(error));
    const exhausted=quotaFailure||Number(current?.attempts||message.attempts||1)>=Number(run?.max_attempts||3);
    try{
      await env.META_DB.prepare('UPDATE archive_pack_jobs SET state=?,lease_until=0,last_error=?,updated_at=? WHERE day=? AND pack_index=?').bind(exhausted?'failed':'queued',safeError(error),now(),day,index).run();
      await metric(env,day,{failedAttempts:1,retries:exhausted?0:1,r2Reads:error.telemetry?.r2Reads,r2Writes:error.telemetry?.r2Writes,processingWallMs:error.telemetry?.processingWallMs});
      if(exhausted){await pauseRun(env,day,'A pack exhausted bounded retries');await audit(env,day,'pack-failed',{packIndex:index,error:safeError(error)});}
    }catch{ /* Queue redelivery and the durable outbox recover a D1 outage. */ }
    if(exhausted)message.ack();else message.retry({delaySeconds:60});
    return {ok:false,packIndex:index,retry:!exhausted,error:safeError(error)};
  }
}

/** A page-by-page inventory runs on Cloudflare after generation, independently of the Codex VM. */
async function inventoryStep(env,run){
  if(typeof env.JOURNALS.list!=='function')return {ok:true,dispatched:0,reason:'R2 inventory API required for completion'};
  // One canonical key partition contains at most 1,000 packs. A missing object can
  // therefore be identified against a bounded D1 range, rather than leaving a known
  // missing pack counted until a later all-dataset scan.
  const partition=Number(run.inventory_cursor||0),start=partition*1000,end=Math.min(run.target_packs-1,start+999);
  const prefix=`archives/${VERSION}/${run.day}/${String(partition).padStart(4,'0')}/`;
  const list=await env.JOURNALS.list({prefix,limit:1000});
  await metric(env,run.day,{r2Reads:1});
  if(list.truncated){await pauseRun(env,run.day,'Canonical partition unexpectedly exceeds one inventory page');return {ok:false,reason:'inventory-pagination-mismatch'};}
  const objects=list.objects||[],indexes=objects.map(object=>Number(object.key.match(/pack-(\d+)\.json\.gz$/)?.[1]));
  if(indexes.some(index=>!isValidPack(index)||index<start||index>end)){
    await pauseRun(env,run.day,'R2 inventory has unexpected pack keys outside target');return {ok:false,reason:'inventory-mismatch'};
  }
  const indexed=rows(await env.META_DB.prepare('SELECT r2_key,pack_index,status,stored_bytes FROM journal_shards WHERE day=? AND pack_index>=? AND pack_index<=?').bind(run.day,start,end).all());
  const byKey=new Map(indexed.map(row=>[row.r2_key,row])),actualKeys=new Set(objects.map(object=>object.key));
  const missing=indexed.filter(row=>row.status==='stored'&&!actualKeys.has(row.r2_key));
  const corrupt=objects.filter(object=>{const row=byKey.get(object.key);return row&&row.status==='stored'&&Number(row.stored_bytes)!==Number(object.size);});
  if(missing.length){
    await env.META_DB.prepare("UPDATE journal_shards SET status='missing',verified_at=? WHERE day=? AND status='stored' AND pack_index>=? AND pack_index<=? AND r2_key NOT IN (SELECT value FROM json_each(?))")
      .bind(now(),run.day,start,end,JSON.stringify([...actualKeys])).run();
  }
  for(let offset=0;offset<corrupt.length;offset+=50){
    const part=corrupt.slice(offset,offset+50);
    await env.META_DB.prepare(`UPDATE journal_shards SET status='corrupt',verified_at=? WHERE day=? AND r2_key IN (${part.map(()=>'?').join(',')})`).bind(now(),run.day,...part.map(object=>object.key)).run();
  }
  if(missing.length||corrupt.length||objects.some(object=>{const row=byKey.get(object.key);return !row||row.status!=='stored';})){
    await pauseRun(env,run.day,'R2 inventory and indexed object/byte metadata differ');return {ok:false,reason:'inventory-mismatch',missingPacks:missing.length,corruptPacks:corrupt.length};
  }
  const packs=run.inventory_packs+objects.length,bytes=run.inventory_bytes+objects.reduce((n,o)=>n+Number(o.size),0);
  if(end<run.target_packs-1){
    await env.META_DB.prepare('UPDATE archive_runs SET inventory_cursor=?,inventory_packs=?,inventory_bytes=?,updated_at=? WHERE day=?').bind(String(partition+1),packs,bytes,now(),run.day).run();
    return {ok:true,dispatched:0,state:'verifying',inventoryPacks:packs};
  }
  const totals=await totalsFor(env,run.day);
  if(packs!==run.target_packs||totals.stored_packs!==packs||totals.stored_bytes!==bytes){await pauseRun(env,run.day,'R2 inventory totals do not match the physical D1 index');return {ok:false,reason:'inventory-mismatch'};}
  await env.META_DB.prepare("UPDATE archive_runs SET state='verifying-samples',inventory_cursor=NULL,inventory_packs=?,inventory_bytes=?,inventory_sample_cursor=0,updated_at=? WHERE day=? AND active=1")
    .bind(packs,bytes,now(),run.day).run();
  await audit(env,run.day,'inventory-objects-reconciled',{packs,bytes});
  return {ok:true,dispatched:0,state:'verifying-samples',inventoryPacks:packs,inventorySamplesVerified:0,inventorySamplesTotal:sampleIndexes(packs).length};
}

/** Free-plan invocations have a small CPU budget: decode at most one pack per tick. */
async function inventorySampleStep(env,run){
  const samples=sampleIndexes(run.target_packs),cursor=Number(run.inventory_sample_cursor||0);
  const totals=await totalsFor(env,run.day);
  if(totals.stored_packs!==run.target_packs||totals.stored_packs!==run.inventory_packs||totals.stored_bytes!==run.inventory_bytes){
    await pauseRun(env,run.day,'Physical archive changed while decompressed samples were being verified');return {ok:false,reason:'inventory-mismatch'};
  }
  if(cursor<samples.length){
    const index=samples[cursor];
    try{
      // This helper validates actual gzip bytes and all record IDs, and quarantines
      // missing/corrupt metadata so those records immediately stop counting.
      const result=await reconcilePack(env,run.day,index,{repair:false});
      await metric(env,run.day,{r2Reads:result.telemetry?.r2Reads||0});
      if(!result.ok||!result.stored){
        await pauseRun(env,run.day,'A decompressed completion sample is missing from R2');
        await audit(env,run.day,'inventory-sample-failed',{packIndex:index,status:result.status||'missing'});
        return {ok:false,reason:'sample-missing',packIndex:index};
      }
      const advanced=await env.META_DB.prepare("UPDATE archive_runs SET inventory_sample_cursor=?,updated_at=? WHERE day=? AND active=1 AND state='verifying-samples' AND inventory_sample_cursor=?")
        .bind(cursor+1,now(),run.day,cursor).run();
      if(!changes(advanced))return {ok:true,dispatched:0,state:(await runFor(env,run.day))?.state||'paused',reason:'sample-progress-not-advanced'};
    }catch(error){
      await metric(env,run.day,{r2Reads:error.telemetry?.r2Reads||0});
      await pauseRun(env,run.day,'A decompressed completion sample failed integrity verification');
      await audit(env,run.day,'inventory-sample-failed',{packIndex:index,error:safeError(error)});
      return {ok:false,reason:'sample-integrity-failed',packIndex:index};
    }
    if(cursor+1<samples.length)return {ok:true,dispatched:0,state:'verifying-samples',inventorySamplesVerified:cursor+1,inventorySamplesTotal:samples.length};
  }
  const latest=await totalsFor(env,run.day);
  if(latest.stored_packs!==run.inventory_packs||latest.stored_bytes!==run.inventory_bytes){
    await pauseRun(env,run.day,'Physical archive changed during completion sample verification');return {ok:false,reason:'inventory-mismatch'};
  }
  const stamp=now();
  const completed=await env.META_DB.prepare("UPDATE archive_runs SET active=0,state='complete',reconciled_at=?,updated_at=? WHERE day=? AND active=1 AND state='verifying-samples' AND inventory_sample_cursor=?")
    .bind(stamp,stamp,run.day,samples.length).run();
  if(!changes(completed))return {ok:true,dispatched:0,state:(await runFor(env,run.day))?.state||'paused',reason:'completion-not-advanced'};
  await audit(env,run.day,'run-reconciled-complete',{packs:run.inventory_packs,records:run.inventory_packs*PACK_SIZE,bytes:run.inventory_bytes,sampledPackIndexes:samples});
  return {ok:true,dispatched:0,state:'complete',physicalArchivedJournals:run.inventory_packs*PACK_SIZE,r2ArchiveObjects:run.inventory_packs,inventorySamplesVerified:samples.length,inventorySamplesTotal:samples.length};
}

/** Bounded full-byte integrity checks and optional repair. Missing/corrupt metadata is excluded by totals triggers. */
export async function reconcileBatch(env,input={}){
  const day=dayValue(input.day),limit=integer(input.limit,10,1,25,'limit'),start=integer(input.startPack,0,0,MAX_PACKS-1,'startPack');
  const indexes=input.packIndexes||Array.from({length:Math.min(limit,MAX_PACKS-start)},(_,i)=>start+i);
  if(!Array.isArray(indexes)||indexes.length>25||indexes.some(index=>!isValidPack(index)))throw new PipelineError(400,'At most 25 valid pack indexes may be reconciled');
  const results=[];
  if(input.repair===true)for(const index of indexes)await authorizePackWrite(env,day,index);
  for(const index of indexes){
    try{results.push(await reconcilePack(env,day,index,{repair:input.repair===true}));}
    catch(error){results.push({ok:false,packIndex:index,error:safeError(error)});}
  }
  await audit(env,day,'pack-reconciliation',{indexes,repair:input.repair===true,failures:results.filter(r=>r.ok===false).length});
  return {ok:results.every(r=>r.ok!==false),day,results};
}

export async function pipelineStatus(env,day=DEFAULT_DAY){
  day=dayValue(day);
  const [totals,run,jobs,metrics,approval]=await Promise.all([totalsFor(env,day),runFor(env,day),unfinished(env,day),metricsFor(env,day),approvalFor(env,day)]);
  const valid=validApproval(approval),target=Number(run?.target_packs||0),stored=Number(totals.stored_packs||0),received=Number(metrics.queue_receives||0),failures=Number(metrics.failed_attempts||0);
  const staleCompletion=run?.state==='complete'&&(stored!==target||Number(totals.stored_bytes)!==Number(run.inventory_bytes));
  const state=staleCompletion?'repair-needed':run?.state||'idle';
  const evidence=approvalEvidence(approval);
  return {
    physicalArchivedJournals:Number(totals.stored_records||0),r2ArchiveObjects:stored,bytesStored:Number(totals.stored_bytes||0),
    pendingPacks:Number(jobs.pending||0)+Number(jobs.queued||0)+Number(jobs.processing||0),failedPacks:Number(jobs.failed||0),
    archiveProgress:{storedPacks:stored,targetPacks:target,dispatchedPacks:Number(run?.next_pack||0),state,percent:target?Math.min(100,100*stored/target):0,inventoryPacks:Number(run?.inventory_packs||0),inventorySamplesVerified:Number(run?.inventory_sample_cursor||0),inventorySamplesTotal:sampleIndexes(target).length,reconciledAt:staleCompletion?null:run?.reconciled_at||null,pauseReason:staleCompletion?'Physical archive no longer matches its completed inventory':run?.pause_reason||null},
    metrics:{queueSends:Number(metrics.queue_sends||0),queueReceives:received,retryCount:Number(metrics.retries||0),failedAttempts:failures,errorRate:received?failures/received:0,r2Reads:Number(metrics.r2_reads||0),r2Writes:Number(metrics.r2_writes||0),avgCompressedBytes:stored?totals.stored_bytes/stored:0,avgProcessingMs:Number(metrics.successful_jobs)?Number(metrics.processing_wall_ms)/Number(metrics.successful_jobs):null,cpuMs:approval?.cpu_ms_measured??null,cpuSource:approval?'Provider pilot measurements':'Unmeasured; wall time is not CPU time'},
    cost:{budgetUsd:Number(approval?.budget_usd||LIMIT_USD),projectedUsd:approval?.projected_usd??null,measuredUsd:approval?.measured_usd??null,approvalRequired:!valid,basis:evidence.basis||'Full-scale run requires provider pilot measurements and verified quotas',validUntil:approval?.valid_until||null,planVerified:evidence.planVerified||null,quotaPolicy:evidence.quotaPolicy||null},
    runs:run?[{...run,state,reconciled_at:staleCompletion?null:run.reconciled_at}]:[],
    accounting:'Only successfully written and verified R2 packs indexed as stored count. Completion also requires matching R2 inventory and decompressed spot checks.'
  };
}
