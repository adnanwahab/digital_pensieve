// Actual WebGPU cross-backend regression for probability-conserving bond splitting.
// No CPU simulation and no global wavefunction normalization are used.
import {chromium} from 'playwright';
import {PNG} from 'pngjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {launchOptions} from './particle-browser-runtime.mjs';
const base=process.env.PARTICLE_ATLAS_BASE||'http://127.0.0.1:8197';
const out=process.env.PARTICLE_UNIVERSE_QUANTUM_OUT||'artifacts/particle-universe-quantum';
const override=process.env.PARTICLE_UNIVERSE_OVERRIDE_EXTRA==='1';
await mkdir(out,{recursive:true});
const source=await readFile(new URL('../public/particle-universe/extra-modes.js',import.meta.url),'utf8');
const report={base,sourceOverride:override,sourceSha256:createHash('sha256').update(source).digest('hex'),cases:[],errors:[]};
const browser=await chromium.launch(launchOptions());
const page=await browser.newPage({viewport:{width:1440,height:900},extraHTTPHeaders:{'Accept-Encoding':'identity'}});
page.on('pageerror',e=>report.errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))report.errors.push(m.text());});
if(override)await page.route('**/particle-universe/extra-modes.js',route=>route.fulfill({status:200,contentType:'text/javascript',body:source}));
try{
 await page.goto(base+'/visualizations/particle-universe.html?quality=low&renderer=native');
 await page.waitForFunction(()=>window.universe?.ready,null,{timeout:60000});
 await page.evaluate(()=>{window.atlas.audit=true;window.atlas.pause(true);});
 report.adapter=await page.evaluate(()=>{const i=window.atlas.engine.info;return {vendor:i.vendor,architecture:i.architecture,description:i.description,userAgent:navigator.userAgent};});
 const defaults=[.22,.8,.65,7];
 const samples=[{name:'default-long',controls:defaults,steps:3600}];
 for(const [index,label,min,max]of [[0,'hopping',.02,.6],[1,'barrier',0,3],[2,'momentum',.05,1.5],[3,'width',3,16]])for(const [edge,value]of [['minimum',min],['maximum',max]]){const controls=defaults.slice();controls[index]=value;samples.push({name:label+'-'+edge,controls,steps:600});}
 for(const sample of samples){
  const result=await page.evaluate(async sample=>{
   const a=window.atlas;
   if(!await a.select('schrodinger-packet',{count:4096,seed:42,controlValues:sample.controls}))throw Error('Schrödinger mode failed to load');
   const initial=await a.engine.snapshotField();
   const norm=field=>{let n=0;for(let k=0;k<field.length;k+=4)n+=field[k]*field[k]+field[k+1]*field[k+1];return n;};
   const before=norm(initial),checkpoints=[];
   let final;
   for(let step=1;step<=sample.steps;step++){
    a.engine.step(1/60,false);
    if(step%600===0){final=await a.engine.snapshotField();const probability=norm(final);checkpoints.push({step,probability,relativeError:Math.abs(probability-before)/before,finite:final.every(Number.isFinite)});}
   }
   let densityChange=0;for(let k=0;k<final.length;k+=4)densityChange+=Math.abs(final[k+3]-initial[k+3]);densityChange/=16384;
   a.engine.step(0,true);await a.engine.device.queue.onSubmittedWorkDone();
   const stats=await a.stats();
   return {initialProbability:before,checkpoints,densityChange,stats,shaderErrors:a.errors(),passed:checkpoints.every(p=>p.finite&&p.relativeError<.0002)&&densityChange>.0001&&stats.repairs===0&&a.errors().length===0};
  },sample);
  await page.evaluate(()=>{for(const s of ['.stage-heading','.caption','.telemetry','#error'])document.querySelector(s).style.visibility='hidden';window.atlas.engine.step(0,true);});
  const bytes=await page.locator('#view').screenshot({path:out+'/'+sample.name+'.png'}),png=PNG.sync.read(bytes);let light=0;for(let k=0;k<png.data.length;k+=4)if((png.data[k]+png.data[k+1]+png.data[k+2])/3>25)light++;
  await page.evaluate(()=>{for(const s of ['.stage-heading','.caption','.telemetry','#error'])document.querySelector(s).style.visibility='';});
  report.cases.push({...sample,...result,pixels:{light,width:png.width,height:png.height},passed:result.passed&&light>10});
  console.log(JSON.stringify(report.cases.at(-1)));
  await writeFile(out+'/report.json',JSON.stringify(report,null,2));
 }
}catch(e){report.fatal=e.stack;}
finally{report.passed=report.cases.length===9&&report.cases.every(c=>c.passed)&&report.errors.length===0&&!report.fatal;await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}
console.log('QUANTUM GPU',report.passed,report.adapter);
if(!report.passed)process.exitCode=1;
