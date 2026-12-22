#!/usr/bin/env bun
/** Keep a budget-approved Bun upload running across its own daily quota waits. */
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs,runUpload} from './upload-r2.mjs';

export function nextUtcQuotaWindow(epoch){
 const date=new Date(epoch);date.setUTCHours(24,1,0,0);return date.getTime();
}

export async function supervise(config,{run=runUpload,clock=Date.now,wait=ms=>new Promise(r=>setTimeout(r,ms)),log=console.log,stopped=()=>false}={}){
 while(!stopped()){
  const result=await run(config);
  if(result.state.startsWith('target-reached'))return result;
  // Unexpected provider limits, integrity failures, budget limits and user pauses
  // require review. Only the uploader's own conservative daily guard auto-resumes.
  if(result.state!=='waiting-daily-d1-quota')return result;
  const wakeAt=nextUtcQuotaWindow(clock());
  log(JSON.stringify({state:'waiting-daily-d1-quota',resumeAt:new Date(wakeAt).toISOString(),verifiedPrefixRecords:result.nextPack*1000}));
  while(clock()<wakeAt&&!stopped())await wait(Math.min(30000,wakeAt-clock()));
 }
 return {state:'paused-by-user'};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 let stopping=false;
 process.on('SIGINT',()=>{stopping=true;});process.on('SIGTERM',()=>{stopping=true;});
 try{
  const config=parseArgs(process.argv.slice(2));
  if(config.help)console.log('bun scripts/run-direct-backfill.mjs --target-records 500000000 --approval-file /path/to/measured-approval.json --state-file /path/to/progress.json\nRuns only with the same budget gate as upload-r2. Waits across its own daily D1 guard; all other pauses require review. A stopped Cloud runtime still requires resuming this command from its R2 checkpoint.');
  else{const result=await supervise(config,{stopped:()=>stopping});if(!result.state.startsWith('target-reached'))process.exitCode=2;}
 }catch(error){console.error(error.message);process.exitCode=1;}
}
