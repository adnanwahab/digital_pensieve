// Real GPU state and pixels after 30 simulated seconds. Alpha blending must keep
// the opinion palette visible when the six communities become densely packed.
import {chromium} from 'playwright';
import {PNG} from 'pngjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {launchOptions} from './particle-browser-runtime.mjs';
const base=process.env.PARTICLE_ATLAS_BASE||'http://127.0.0.1:8197';
const out=process.env.PARTICLE_OPINION_OUT||'artifacts/particle-universe-opinion';
const legacy=process.env.PARTICLE_OPINION_LEGACY_ADDITIVE==='1';
await mkdir(out,{recursive:true});
const report={base,steps:1800,sourceOverride:legacy?'social-consensus blend metadata removed to reproduce prior additive rendering':false,expectedColorPreservation:!legacy,cases:[],errors:[]};
const browser=await chromium.launch(launchOptions());
try{
 for(const renderer of ['native','three']){
  const page=await browser.newPage({viewport:{width:1440,height:1000},extraHTTPHeaders:{'Accept-Encoding':'identity'}});
  page.on('pageerror',e=>report.errors.push({renderer,error:e.message}));
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))report.errors.push({renderer,error:m.text()});});
  if(legacy){const file=process.env.PARTICLE_OPINION_AGENTS_SOURCE||new URL('../public/particle-compute-atlas/modes/agents.js',import.meta.url);const source=await readFile(file,'utf8');const changed=source.replace(/(id:'social-consensus'[^\n]*),blend:'alpha'/,"$1");if(changed===source)throw Error('The additive negative control requires the current alpha descriptor.');await page.route('**/particle-compute-atlas/modes/agents.js',route=>route.fulfill({status:200,contentType:'text/javascript',body:changed}));}
  await page.goto(base+'/visualizations/particle-universe.html?demo=social-consensus&quality=low'+(renderer==='native'?'&renderer=native':''));
  await page.waitForFunction(()=>window.universe?.ready,null,{timeout:60000});
  await page.evaluate(()=>{window.atlas.audit=true;window.atlas.pause(true);});
  for(const sample of [{name:'broad-exchange',controls:[1.8,3.5,.08,1.4]},{name:'no-exchange',controls:[.08,0,.08,0]}]){
   const data=await page.evaluate(async({renderer,sample})=>{
    const a=window.atlas;if(!await a.select('social-consensus',{count:4096,seed:42,controlValues:sample.controls}))throw Error('Opinion mode failed to load');
    a.setPointer([0,0,0,0]);const initial=await a.snapshot();await a.steps(1200);await a.steps(600);const final=await a.snapshot();
    const opinion=[];let opinionDelta=0;for(let k=8;k<final.length;k+=12){opinion.push(final[k]);opinionDelta+=Math.abs(final[k]-initial[k]);}
    opinionDelta/=4096;const mean=opinion.reduce((a,b)=>a+b,0)/opinion.length,variance=opinion.reduce((s,v)=>s+(v-mean)**2,0)/opinion.length;
    a.engine.step(0,true);const view=window.universe.view();if(renderer==='three')view.render();await a.engine.device.queue.onSubmittedWorkDone();
    
    const info=a.engine.info;return {radius:a.mode.radius||null,blend:a.mode.blend||'additive',state:{min:Math.min(...opinion),max:Math.max(...opinion),mean,variance,opinionDelta,finite:final.every(Number.isFinite)},stats:await a.stats(),errors:a.errors(),sameDevice:renderer!=='three'||view.renderer.backend.device===a.engine.device,adapter:{vendor:info.vendor,architecture:info.architecture,description:info.description}};
   },{renderer,sample});
   await page.evaluate(()=>{for(const s of ['.stage-heading','.caption','.telemetry','#error'])document.querySelector(s).style.visibility='hidden';});const bytes=await page.locator(renderer==='three'?'.renderer-canvas':'#view').screenshot({path:out+'/'+renderer+'-'+sample.name+'.png'}),png=PNG.sync.read(bytes);
   let foreground=0,white=0,cool=0,warm=0;for(let k=0;k<png.data.length;k+=4){const [r,g,b]=png.data.subarray(k,k+3);if(Math.max(r,g,b)>40){foreground++;if(Math.min(r,g,b)>235)white++;if(b-r>20)cool++;if(r-b>20)warm++;}}
   const pixels={width:png.width,height:png.height,foreground,white,whiteFraction:white/Math.max(1,foreground),cool,warm},colorPreserved=foreground>1000&&pixels.whiteFraction<.005&&(sample.name!=='no-exchange'||(cool>100&&warm>100));
   const compact=data,stateDynamics=sample.name==='broad-exchange'?data.state.opinionDelta>.02:data.state.opinionDelta<1e-7;
   report.cases.push({renderer,name:sample.name,controls:sample.controls,...compact,pixels,colorPreserved,passed:colorPreserved===!legacy&&stateDynamics&&data.state.finite&&data.state.min>=-1&&data.state.max<=1&&data.stats.repairs===0&&data.errors.length===0&&data.sameDevice});
   console.log(JSON.stringify(report.cases.at(-1)));await writeFile(out+'/report.json',JSON.stringify(report,null,2));
  }
  await page.close();
 }
}catch(e){report.fatal=e.stack;}
finally{await browser.close();report.passed=report.cases.length===4&&report.cases.every(c=>c.passed)&&report.errors.length===0&&!report.fatal;await writeFile(out+'/report.json',JSON.stringify(report,null,2));}
console.log('OPINION COLORS',report.passed?'PASS':'FAIL',legacy?'additive negative control':'actual served alpha rendering');if(!report.passed)process.exitCode=1;
