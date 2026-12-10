import {TOTAL,VERSION,GENERATOR_VERSION,DEFAULT_DAY,GENRES,THEMES,validId,validDay,idFromOffset,filterSize,generateJournal,generatePreview,sampleSummary} from '../public/generator.mjs';
import {PACK_SIZE,MAX_PACKS,isValidPack,packForId,packKey,readPack,writePack} from './archive.mjs';
import {startRun,pauseRun,resumeRun,dispatchRun,processMessage,pipelineStatus,approveBudget,reconcileBatch,authorizePackWrite} from './pipeline.mjs';

const HEADERS={'Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'};
const MAX_PER_TICK=500;
function respond(value,status=200){return new Response(JSON.stringify(value),{status,headers:HEADERS});}
function fail(status,message){return respond({ok:false,error:message},status);}
function parseDay(url){const day=url.searchParams.get('day')||DEFAULT_DAY;return validDay(day)?day:null;}
function queryInt(value,fallback,min,max){const num=value===null?fallback:Number(value);return Number.isSafeInteger(num)&&num>=min&&num<=max?num:null;}
function overrideKey(day,id){return `overrides/${day}/${String(id).padStart(10,'0')}.json`;}
function authorized(request,env){
  const key=env.ADMIN_KEY;
  if(!key || typeof key!=='string'||key.length<24)return false;
  const sent=request.headers.get('authorization')||'';
  if(!sent.startsWith('Bearer '))return false;
  const candidate=sent.slice(7);
  let difference=key.length^candidate.length;
  for(let i=0;i<Math.max(key.length,candidate.length);i++)difference|=(key.charCodeAt(i)||0)^(candidate.charCodeAt(i)||0);
  return difference===0;
}
async function bodyJson(request,max=50000){
  const length=Number(request.headers.get('content-length')||0);
  if(length>max)throw new Error('Request body too large');
  const text=await request.text();if(text.length>max)throw new Error('Request body too large');
  return JSON.parse(text);
}
async function fromR2(bucket,key){const value=await bucket.get(key);return value?JSON.parse(await value.text()):null;}

async function getJournal(env,id,day){
  // D1 tombstones always win over both physical records and synthesized fallback.
  const override=await env.META_DB.prepare('SELECT r2_key, active FROM journal_overrides WHERE day = ? AND id = ?').bind(day,id).first();
  if(override && !override.active)return {revoked:true};
  if(override && override.r2_key){
    const journal=await fromR2(env.JOURNALS,override.r2_key);
    if(journal)return {journal:{...journal,stored:true},storage:'r2-override'};
  }
  const index=packForId(id);
  const shard=await env.META_DB.prepare('SELECT r2_key, status FROM journal_shards WHERE day=? AND pack_index=?').bind(day,index).first();
  if(shard && shard.status==='stored'){
    let archive;
    try{archive=await readPack(env.JOURNALS,day,index,{key:shard.r2_key});}
    catch(error){
      if(error instanceof SyntaxError || /integrity check failed|decompress|gzip|compressed|incorrect header|invalid block/i.test(error.message||'')){
        await env.META_DB.prepare("UPDATE journal_shards SET status='corrupt' WHERE day=? AND pack_index=?").bind(day,index).run();
      }
      throw error;
    }
    if(!archive){
      await env.META_DB.prepare("UPDATE journal_shards SET status='missing' WHERE day=? AND pack_index=?").bind(day,index).run();
      return {journal:{...generateJournal(id,day),archiveRepairNeeded:true},storage:'deterministic-virtual'};
    }
    const journal=archive.records[id - archive.startId];
    if(!journal||journal.id!==id)throw Error('Journal index does not match R2 archive');
    return {journal:{...journal,stored:true},storage:'r2-archive'};
  }
  return {journal:{...generateJournal(id,day),...(shard?{archiveRepairNeeded:true}:{})},storage:'deterministic-virtual'};
}
async function storageStatus(env,day=DEFAULT_DAY){
 const [status,overrides,manifest,directUpload,forecast]=await Promise.all([
   pipelineStatus(env,day),
   env.META_DB.prepare('SELECT COUNT(*) AS entries FROM journal_overrides WHERE active=1 AND day=?').bind(day).first(),
   fromR2(env.JOURNALS,'catalog/manifest.json'),
   fromR2(env.JOURNALS,`jobs/direct/${day}.json`),
   fromR2(env.JOURNALS,'catalog/cost-report.json')
 ]);
 const verifiedDirectRun=directUpload&&status.runs.some(run=>Number(run.target_packs)*PACK_SIZE===Number(directUpload.targetRecords)&&['complete','repair-needed','verifying','verifying-samples'].includes(run.state));
 const directProgress=directUpload&&!verifiedDirectRun&&!status.runs.some(run=>run.active)?{
   method:'direct-bun',storedPacks:status.r2ArchiveObjects,targetPacks:Number(directUpload.targetRecords||0)/PACK_SIZE,
   dispatchedPacks:Number(directUpload.nextPack||0),state:directUpload.state,
   percent:directUpload.targetRecords?Math.min(100,100*status.physicalArchivedJournals/directUpload.targetRecords):0,
   pauseReason:directUpload.lastError?.reason||null,reconciledAt:directUpload.reconciledAt||null
 }:null;
 return {...status,...(directProgress?{archiveProgress:directProgress,pendingPacks:Math.max(0,directProgress.targetPacks-status.r2ArchiveObjects)}:{}),day,synthetic:true,initialized:!!manifest,manifest,directUpload,cost:forecast||status.cost,r2Overrides:Number(overrides?.entries||0),virtualAddressSpace:TOTAL,packSize:PACK_SIZE,maxPacks:MAX_PACKS,description:'Only verified indexed R2 packs count as physically archived. Virtual addresses and dispatched jobs are not stored records.'};
}

async function api(request,env,url){
 const method=request.method,p=url.pathname;
 if(p==='/api/health'&&method==='GET')return respond({ok:true,version:VERSION,generatorVersion:GENERATOR_VERSION,backend:'Cloudflare Worker + R2 + D1; optional Queues or resumable Bun uploader',addressableJournals:TOTAL,synthetic:true,physicalCountNotEqualToVirtualPopulation:true});
 if(p==='/api/catalog'&&method==='GET')return respond({population:TOTAL,genres:GENRES,themes:THEMES.map(([name,color])=>({name,color})),defaultDay:DEFAULT_DAY,packSize:PACK_SIZE,synthetic:true,virtualized:true});
 if((p==='/api/storage'||p==='/api/status')&&method==='GET'){const day=parseDay(url);if(!day)return fail(400,'Invalid day');return respond(await storageStatus(env,day));}
 if(p==='/api/feed'&&method==='GET'){
  const genre=url.searchParams.get('genre')||'all',theme=url.searchParams.get('theme')||'all',cursor=queryInt(url.searchParams.get('cursor'),0,0,TOTAL),limit=queryInt(url.searchParams.get('limit'),30,1,60),day=parseDay(url);
  if(day===null||cursor===null||limit===null)return fail(400,'Invalid day, cursor or limit');
  if((genre!=='all'&&!GENRES.includes(genre))||(theme!=='all'&&!THEMES.some(([t])=>t===theme)))return fail(400,'Unknown genre or theme');
  const items=[];const total=filterSize(genre,theme);
  for(let i=0;i<limit;i++){const id=idFromOffset(cursor+i,genre,theme);if(id===null)break;items.push(generatePreview(id,day));}
  return respond({items:items.map(item=>({...item,storage:'deterministic-preview'})),total,virtual:true,synthetic:true,scope:'Deterministic previews; open a journal for verified R2 provenance.',cursor,nextCursor:cursor+items.length<total?String(cursor+items.length):null,day,filter:{genre,theme}});
 }
 const match=p.match(/^\/api\/journal\/(\d+)$/);
 if(match&&method==='GET'){
  const id=Number(match[1]),day=parseDay(url);if(!validId(id)||!day)return fail(400,'Invalid journal ID or day');
  const result=await getJournal(env,id,day);if(result.revoked)return fail(410,'Journal withdrawn; tombstone is authoritative');
  return respond({...result.journal,storage:result.storage});
 }
 if(p==='/api/collective'&&method==='GET'){
   const day=parseDay(url),n=queryInt(url.searchParams.get('sample'),1400,100,3000);
   if(!day||n===null)return fail(400,'Invalid day or sample size (100–3000)');
   return respond(sampleSummary(n,day));
 }
 if(p==='/api/search'&&method==='GET'){
  const day=parseDay(url),q=(url.searchParams.get('q')||'').trim().slice(0,120),limit=queryInt(url.searchParams.get('limit'),20,1,50);
  if(!day||!q||limit===null)return fail(400,'A valid day, nonempty query, and limit (1–50) are required');
  const pattern='%'+q.replace(/[\\%_]/g,'\\$&')+'%';
  const results=await env.META_DB.prepare("SELECT id,day,genre,theme,title,excerpt FROM journal_overrides WHERE day=? AND active=1 AND (title LIKE ? ESCAPE '\\' OR excerpt LIKE ? ESCAPE '\\' OR theme LIKE ? ESCAPE '\\') ORDER BY id LIMIT ?")
    .bind(day,pattern,pattern,pattern,limit).all();
  return respond({results:results.results||[],scope:'Indexed overrides only. This is NOT full-text search of 500 million journals.',day,synthetic:true});
 }
 if(p.startsWith('/api/admin/')){
  if(!env.ADMIN_KEY||env.ADMIN_KEY.length<24)return fail(503,'Admin API not configured: set secret with wrangler secret put ADMIN_KEY');
  if(!authorized(request,env))return fail(401,'Administrator Bearer token required');
  if(p==='/api/admin/bootstrap'&&method==='POST'){
   const manifest={version:VERSION,generatorVersion:GENERATOR_VERSION,populationAddressSpace:TOTAL,synthetic:true,storage:'R2 gzip JSON packs + D1 index; direct uploader or optional Queues',packSize:PACK_SIZE,createdAt:new Date().toISOString(),genres:GENRES.length,themes:THEMES.length,legacyPackZeroPreserved:true};
   await env.JOURNALS.put('catalog/manifest.json',JSON.stringify(manifest),{httpMetadata:{contentType:'application/json'}});
   return respond({ok:true,manifest,r2Key:'catalog/manifest.json'});
  }
  if(p==='/api/admin/seed-pack'&&method==='POST'){
   const input=await bodyJson(request);const packIndex=Number(input.packIndex),day=input.day||DEFAULT_DAY;
   if(input.confirm!=='WRITE_SYNTHETIC_RECORDS'||!isValidPack(packIndex)||!validDay(day))return fail(400,'Requires valid day, packIndex and confirm: WRITE_SYNTHETIC_RECORDS');
   await authorizePackWrite(env,day,packIndex);
   return respond(await writePack(env,day,packIndex));
  }
  if(p==='/api/admin/archive/start'&&method==='POST'){
   const input=await bodyJson(request);
   if(input.confirm!=='START_ARCHIVE_WITH_BILLING')return fail(400,'Requires confirm: START_ARCHIVE_WITH_BILLING');
   return respond(await startRun(env,input));
  }
  if(p==='/api/admin/archive/pause'&&method==='POST'){
   const input=await bodyJson(request);return respond(await pauseRun(env,input.day||DEFAULT_DAY));
  }
  if((p==='/api/admin/archive/resume'||p==='/api/admin/archive/retry')&&method==='POST'){
   const input=await bodyJson(request);
   return respond(await resumeRun(env,{...input,retryFailed:p.endsWith('/retry')||input.retryFailed===true}));
  }
  if(p==='/api/admin/archive/dispatch'&&method==='POST'){
   const input=await bodyJson(request);return respond(await dispatchRun(env,input.day||DEFAULT_DAY));
  }
  if(p==='/api/admin/archive/budget'&&method==='POST'){
   return respond(await approveBudget(env,await bodyJson(request)));
  }
  if(p==='/api/admin/archive/reconcile'&&method==='POST'){
   return respond(await reconcileBatch(env,await bodyJson(request)));
  }
  if(p==='/api/admin/ingest'&&method==='POST'){
   const input=await bodyJson(request),id=Number(input.id),day=input.day||DEFAULT_DAY;
   if(!validId(id)||!validDay(day)||input.synthetic!==true||typeof input.text!=='string'||input.text.length<1||input.text.length>16000)return fail(400,'Requires id in range, date, synthetic:true and text 1–16,000 characters');
   const base=generateJournal(id,day),genre=GENRES.includes(input.genre)?input.genre:base.genre,theme=THEMES.find(([t])=>t===input.theme)?.[0]||base.theme;
   const content=input.text,title=String(input.title||base.title).slice(0,160);
   const record={...base,genre,theme,title,text:content,excerpt:content.replace(/\s+/g,' ').slice(0,150),source:'synthetic-admin-ingest',stored:true};
   const key=overrideKey(day,id);
   await env.JOURNALS.put(key,JSON.stringify(record),{httpMetadata:{contentType:'application/json'}});
   await env.META_DB.prepare('INSERT INTO journal_overrides (id,day,r2_key,genre,theme,title,excerpt,active,created_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(day,id) DO UPDATE SET r2_key=excluded.r2_key,genre=excluded.genre,theme=excluded.theme,title=excluded.title,excerpt=excluded.excerpt,active=1,created_at=excluded.created_at')
    .bind(id,day,key,genre,theme,title,record.excerpt,1,new Date().toISOString()).run();
   return respond({ok:true,id,day,r2Key:key});
  }
  const remove=p.match(/^\/api\/admin\/journal\/(\d+)$/);
  if(remove&&method==='DELETE'){
   const id=Number(remove[1]),day=parseDay(url);if(!validId(id)||!day)return fail(400,'Invalid journal ID or day');
   await env.META_DB.prepare('INSERT INTO journal_overrides (id,day,r2_key,genre,theme,title,excerpt,active,created_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(day,id) DO UPDATE SET active=0,r2_key=NULL,created_at=excluded.created_at')
    .bind(id,day,null,null,null,null,null,0,new Date().toISOString()).run();
   await env.JOURNALS.delete(overrideKey(day,id));
   return respond({ok:true,id,day,revoked:true});
  }
 }
 return fail(404,'Unknown API route');
}
export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url);
  if(url.pathname.startsWith('/api/')){
   try{if(!env.JOURNALS||!env.META_DB)return fail(503,'R2 and D1 bindings are required');return await api(request,env,url);}
   catch(error){if(Number.isInteger(error.status)&&error.status>=400&&error.status<600)return fail(error.status,error.message);console.error('Pensieve API error',error.name);if(error instanceof SyntaxError)return fail(400,'Malformed JSON');if(error.message==='Request body too large')return fail(413,error.message);return fail(500,'Server error; inspect Cloudflare Worker logs');}
  }
  if(env.ASSETS)return env.ASSETS.fetch(request);
  return fail(404,'Static asset binding missing');
 },
 async scheduled(controller,env,ctx){
  if(!env.JOURNALS||!env.META_DB)return;
  const rows=await env.META_DB.prepare('SELECT day FROM archive_runs WHERE active=1 ORDER BY updated_at LIMIT 2').all();
  for(const run of rows.results||[]){
   try{await dispatchRun(env,run.day);}
   catch(error){console.error('Archive dispatcher failed',run.day,error.name);}
  }
 },
 async queue(batch,env,ctx){
  for(const message of batch.messages)await processMessage(env,message);
 }
};
