// Real WebGPU compute, state readback and browser pixels. Software adapters are labeled.
import {chromium} from 'playwright';
import {PNG} from 'pngjs';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {catalog} from '../public/particle-compute-atlas/registry.js';
const base=process.env.PARTICLE_ATLAS_BASE||'http://127.0.0.1:8197',out=process.env.PARTICLE_ATLAS_OUT||'artifacts/particle-atlas';
await mkdir(out,{recursive:true});
const software=process.env.PARTICLE_ATLAS_SOFTWARE==='1';
// Linux canvas interop requires both SwiftShader ANGLE and a Vulkan compositor.
// Upstream reproduction: https://issues.chromium.org/issues/575926500
const browser=await chromium.launch({channel:'chromium',...(process.env.PARTICLE_ATLAS_CHROMIUM?{executablePath:process.env.PARTICLE_ATLAS_CHROMIUM}:{}),headless:true,args:['--no-sandbox','--enable-unsafe-webgpu','--enable-webgpu-developer-features',...(software?['--use-angle=swiftshader','--use-vulkan=swiftshader','--enable-features=Vulkan','--use-webgpu-adapter=swiftshader','--enable-unsafe-swiftshader','--enable-dawn-features=allow_unsafe_apis','--disable-gpu-sandbox','--enable-logging=stderr']:[])]});
const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,extraHTTPHeaders:{'Accept-Encoding':'identity'},acceptDownloads:true});
const page=await context.newPage(),errors=[];let current='init';
page.on('pageerror',e=>errors.push({mode:current,type:'pageerror',message:e.message}));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))errors.push({mode:current,type:'console',message:m.text().slice(0,2000)});});
let report={base,softwareRequested:software,started:new Date().toISOString(),modes:[],errors,controls:[],presets:[],integration:{}};
try{
 await page.goto(base+'/visualizations/particle-compute-atlas.html?demo=boids-flocking&quality=low&seed=42',{waitUntil:'networkidle'});
 await page.waitForFunction(()=>window.atlasReady||document.querySelector('#error:not([hidden])'),null,{timeout:60000});
 if(!await page.evaluate(()=>window.atlasReady&&!window.atlas.engine.lost))throw Error(await page.locator('#error-message').textContent());
 await page.evaluate(()=>{window.atlas.pause(true);window.atlas.audit=true;});
 report.adapter=await page.evaluate(()=>{const i=window.atlas.engine.info;return {vendor:i.vendor,architecture:i.architecture,device:i.device,description:i.description,features:[...window.atlas.engine.adapter.features],userAgent:navigator.userAgent};});
 report.backend=/swiftshader|llvmpipe|software/i.test(JSON.stringify(report.adapter))?'software WebGPU':'native WebGPU';
 for(const m of catalog){current=m.id;const start=Date.now();try{
  const result=await page.evaluate(async id=>{const a=window.atlas;while(a.engine.reading)await new Promise(r=>setTimeout(r,10));const ok=await a.select(id);a.pause(true);if(!ok||a.engine.lost)return {ok:false,error:document.getElementById('error-message').textContent};
   const initial=await a.snapshot();await a.steps(180);const final=await a.snapshot(),stats=await a.stats();let changed=0,positionChange=0,finite=true,bounded=true,alive=0;for(let i=0;i<final.length;i++){if(!Number.isFinite(final[i]))finite=false;if(Math.abs(final[i]-initial[i])>1e-5)changed++;if(i%12<3){positionChange+=Math.abs(final[i]-initial[i]);if(Math.abs(final[i])>1.1)bounded=false;}if(i%12===11&&final[i]>0)alive++;}
   const fingerprint=Array.from(final.slice(0,120));return {ok:true,finite,bounded,changed,positionChange,alive,stats,fingerprint,frames:a.engine.frame,resourceCount:a.engine.buffers.length,expectedResources:a.engine.queries?12:11,errors:a.errors(),controls:a.mode.controls.map(c=>({label:c.label,value:c.value})),dimension:a.mode.dimension};
  },m.id);
  if(result.ok){
   await page.evaluate(()=>{for(const s of ['.stage-heading','.caption','.telemetry','#error'])document.querySelector(s).style.visibility='hidden';window.atlas.engine.step(0,true);});
   const file=out+'/'+m.id+'.png';await page.locator('#view').screenshot({path:file,animations:'disabled'});
   const png=PNG.sync.read(await readFile(file));let min=255,max=0,light=0,sum=0,sum2=0;for(let i=0;i<png.data.length;i+=4){const v=(png.data[i]+png.data[i+1]+png.data[i+2])/3;min=Math.min(min,v);max=Math.max(max,v);if(v>30)light++;sum+=v;sum2+=v*v;}const n=png.width*png.height,variance=sum2/n-(sum/n)**2;
   result.pixels={width:png.width,height:png.height,min,max,light,variance};result.screenshot=file;result.passed=result.finite&&result.bounded&&result.changed>10&&result.stats.repairs===0&&result.errors.length===0&&result.resourceCount===result.expectedResources&&light>10&&variance>.1;
   await page.evaluate(()=>{for(const s of ['.stage-heading','.caption','.telemetry','#error'])document.querySelector(s).style.visibility='';});
  }else result.passed=false;
  report.modes.push({id:m.id,...result,wallMs:Date.now()-start});console.log(JSON.stringify({id:m.id,passed:result.passed,error:result.error,changed:result.changed,pixels:result.pixels?.light,stats:result.stats}));
 }catch(e){report.modes.push({id:m.id,passed:false,error:e.message});console.log('FAIL',m.id,e.message);}
 await writeFile(out+'/report.json',JSON.stringify(report,null,2));
 }
 report.integration.deepLink=await page.evaluate(()=>location.search.includes('procedural-cities')&&window.atlas.settings.seed===42);
 await page.locator('#browse').click();await page.locator('#search').fill('gravity');report.integration.search=await page.locator('.catalog-item').count()===1;await page.locator('#catalog form button').click();
 await page.evaluate(async()=>{while(window.atlas.engine.reading)await new Promise(r=>setTimeout(r,10));await window.atlas.select('boids-flocking');window.atlas.pause(true);});
 // Paired control experiments include persistent fields and triggers for event-driven rules.
 for(const m of catalog){if(!report.modes.find(x=>x.id===m.id)?.passed)continue;current=m.id;
 const r=await page.evaluate(async id=>{const a=window.atlas;await a.select(id);a.pause(true);const defaults=a.settings.controls;
 const count=id==='mycelium-networks'?2400:id==='ant-colonies'?1800:id==='artificial-life'?720:id==='nanomachine-construction'?360:180;
 const run=async()=>{if(id==='nanomachine-construction')a.setPointer([.2,0,1,1]);if(id==='sph-fluid')a.setPointer([.2,-.3,1,1]);await a.steps(Math.min(90,count));a.setPointer([0,0,0,0]);for(let left=count-90;left>0;left-=1200)await a.steps(Math.min(left,1200));return {particles:await a.snapshot(),field:await a.engine.snapshotField()};};
 const base=await a.snapshot(),fieldBase=await a.engine.snapshotField(),normal=await run(),changes=[];
 for(let j=0;j<a.mode.controls.length;j++){const controls=defaults.slice(),c=a.mode.controls[j];controls[j]=/lifespan/i.test(c.label)||c.value===c.max?c.min:c.max;await a.select(id,{controlValues:controls});const initial=await a.snapshot(),fieldInitial=await a.engine.snapshotField(),altered=await run();let delta=0;for(let i=0;i<altered.particles.length;i++)delta+=Math.abs(altered.particles[i]-normal.particles[i])+Math.abs(initial[i]-base[i]);for(let i=0;i<altered.field.length;i++)delta+=Math.abs(altered.field[i]-normal.field[i])+Math.abs(fieldInitial[i]-fieldBase[i]);changes.push({label:c.label,delta,passed:delta>1e-5,steps:count});}
 return {id,changes};},m.id);report.controls.push(r);console.log('CONTROLS',m.id,r.changes.map(x=>[x.label,x.passed]));await writeFile(out+'/report.json',JSON.stringify(report,null,2));}
 current='presets';for(const count of [4096,16384,32768,65536]){const r=await page.evaluate(async n=>{await window.atlas.select('boids-flocking',{count:n});window.atlas.pause(true);const t=performance.now();await window.atlas.steps(120);const ms=performance.now()-t;return {count:n,measuredSubmittedFps:120000/ms,stats:await window.atlas.stats(),resources:window.atlas.engine.buffers.length,expectedResources:window.atlas.engine.queries?12:11};},count);r.resourcesPassed=r.resources===r.expectedResources;report.presets.push(r);console.log('PRESET',JSON.stringify(r));}
 await page.evaluate(async()=>{await window.atlas.select('galactic-collisions',{count:16384});window.atlas.pause(true);await window.atlas.steps(180);});await page.screenshot({path:out+'/atlas-interface.png'});
 // Ensure unsupported devices have a truthful message (no simulated GPU fallback).
 const unsupported=await context.newPage();await unsupported.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}));await unsupported.goto(base+'/visualizations/particle-compute-atlas.html');await unsupported.waitForFunction(()=>!document.getElementById('error').hidden);report.integration.unsupported=(await unsupported.locator('#error-message').textContent()).includes('No CPU simulation');await unsupported.screenshot({path:out+'/unsupported.png'});await unsupported.close();
 report.switchingResourcesStable=new Set(report.modes.filter(x=>x.ok).map(x=>x.resourceCount)).size===1&&report.modes.every(x=>x.resourceCount===x.expectedResources)&&report.presets.every(x=>x.resourcesPassed);
 report.working=report.modes.filter(x=>x.passed).length;report.controlsPassing=report.controls.every(x=>x.changes.every(c=>c.passed));
}catch(e){report.fatal=e.stack;console.error(e);}finally{report.finished=new Date().toISOString();await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}
console.log('RESULT',report.working||0,'/30',report.backend,'control checks',report.controlsPassing,'errors',errors.length);if(report.fatal||report.working!==30||!report.controlsPassing||!report.switchingResourcesStable||errors.length)process.exitCode=1;
