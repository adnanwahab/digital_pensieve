import {chromium} from 'playwright';import {mkdir,writeFile} from 'node:fs/promises';
import {catalog} from '../public/particle-compute-atlas/registry.js';
import {assessAgents} from './particle-atlas-agent-invariants.mjs';
import {assessPatterns,PATTERN_STEPS} from './particle-atlas-pattern-invariants.mjs';
import {assessPhysics} from './particle-atlas-physics-invariants.mjs';
const base=process.env.PARTICLE_ATLAS_BASE||'http://127.0.0.1:8197',out=process.env.PARTICLE_ATLAS_OUT||'artifacts/particle-atlas';await mkdir(out,{recursive:true});
// Linux canvas interop requires both SwiftShader ANGLE and a Vulkan compositor.
// Upstream reproduction: https://issues.chromium.org/issues/575926500
const browser=await chromium.launch({channel:'chromium',...(process.env.PARTICLE_ATLAS_CHROMIUM?{executablePath:process.env.PARTICLE_ATLAS_CHROMIUM}:{}),headless:true,args:['--enable-unsafe-webgpu','--enable-webgpu-developer-features',...(process.env.PARTICLE_ATLAS_SOFTWARE==='1'?['--use-angle=swiftshader','--use-vulkan=swiftshader','--enable-features=Vulkan','--use-webgpu-adapter=swiftshader','--enable-unsafe-swiftshader','--enable-dawn-features=allow_unsafe_apis','--disable-gpu-sandbox','--enable-logging=stderr']:[])]});
const page=await browser.newPage({viewport:{width:1440,height:900},extraHTTPHeaders:{'Accept-Encoding':'identity'}});let results=[];
try{await page.goto(base+'/visualizations/particle-compute-atlas.html?quality=low&seed=42');await page.waitForFunction(()=>window.atlasReady,null,{timeout:60000});await page.evaluate(()=>{window.atlas.audit=true;window.atlas.pause(true);});
for(const mode of catalog){if(process.env.PARTICLE_ATLAS_MODES&&!process.env.PARTICLE_ATLAS_MODES.split(',').includes(mode.id))continue;
 const steps=PATTERN_STEPS[mode.id]??(['nanomachine-construction','crowd-evacuation','immune-system-agents','neural-particle-brain','crystal-growth'].includes(mode.id)?600:360);
 try{const data=await page.evaluate(async({id,steps})=>{const a=window.atlas;const ok=await a.select(id);if(!ok)throw Error(document.getElementById('error-message').textContent);a.pause(true);const initial=Array.from(await a.snapshot()),fieldInitial=Array.from(await a.engine.snapshotField());for(let left=steps;left>0;left-=1200)await a.steps(Math.min(1200,left));const final=Array.from(await a.snapshot()),fieldFinal=Array.from(await a.engine.snapshotField());const stats=await a.stats();return {initial,final,fieldInitial,fieldFinal,controls:a.settings.controls,steps,stats};},{id:mode.id,steps});
 const assessments=mode.module==='agents'?[assessAgents(mode.id,data)]:mode.module==='patterns'?[assessPatterns(mode.id,data)]:mode.module==='physics'?[assessPhysics(mode.id,data)]:[];if(mode.id==='living-typography'){let s=0;for(let i=8;i<data.final.length;i+=12)s+=data.final[i];assessments.push({passed:s/(data.final.length/12)<.3,checks:[{name:'Mean target error after spring convergence',passed:s/(data.final.length/12)<.3,value:s/(data.final.length/12)}]});}
 const checks=assessments.flatMap(a=>a.checks),passed=assessments.every(a=>a.passed)&&data.stats.repairs===0&&data.final.every(Number.isFinite)&&data.fieldFinal.every(Number.isFinite);
 await page.evaluate(()=>{for(const s of ['.stage-heading','.caption','.telemetry','#error'])document.querySelector(s).style.visibility='hidden';window.atlas.engine.step(0,true);});await page.locator('#view').screenshot({path:out+'/'+mode.id+'-emergence.png'});await page.evaluate(()=>{for(const s of ['.stage-heading','.caption','.telemetry','#error'])document.querySelector(s).style.visibility='';});
 results.push({id:mode.id,passed,steps,stats:data.stats,checks});console.log(JSON.stringify(results.at(-1)));await writeFile(out+'/morphology.json',JSON.stringify(results,null,2));
 }catch(e){results.push({id:mode.id,passed:false,error:e.stack});console.log('FAIL',mode.id,e.message);}
}
}finally{await writeFile(out+'/morphology.json',JSON.stringify(results,null,2));await browser.close();}
console.log('MORPHOLOGY',results.filter(r=>r.passed).length,'/',results.length);if(results.some(r=>!r.passed))process.exitCode=1;
