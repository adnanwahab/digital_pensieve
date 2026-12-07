// Native-browser acceptance for composed GPU rules and the real editor controls.
import {chromium} from 'playwright';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const base=process.env.PARTICLE_ATLAS_BASE||'http://127.0.0.1:8197',out=process.env.PARTICLE_RULES_OUT||'artifacts/particle-universe-editor';
await mkdir(out,{recursive:true});
const executablePath=process.env.PARTICLE_ATLAS_CHROMIUM||'/Users/wahabma/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const browser=await chromium.launch({channel:'chromium',executablePath,headless:true,args:['--enable-unsafe-webgpu','--enable-webgpu-developer-features']});
const page=await browser.newPage({viewport:{width:1440,height:1100},extraHTTPHeaders:{'Accept-Encoding':'identity'},acceptDownloads:true});
const report={started:new Date().toISOString(),base,checks:[],layers:[],errors:[],adapter:null};let phase='boot';
page.on('pageerror',e=>report.errors.push({phase,type:'pageerror',message:e.message}));
page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))report.errors.push({phase,type:'console',message:m.text()});});
const save=()=>writeFile(out+'/report.json',JSON.stringify(report,null,2));
const check=(name,passed,measured)=>{report.checks.push({name,passed:Boolean(passed),measured});console.log(JSON.stringify(report.checks.at(-1)));};
async function runConfig(config,steps=180){return page.evaluate(async({config,steps})=>{
 const {buildRuleMode,ruleTargets}=await import('/particle-universe/rules.js');const a=window.atlas;while(a.busy||a.engine.reading)await new Promise(r=>setTimeout(r,5));
 const descriptor=buildRuleMode(config);descriptor.ruleConfig=descriptor.config;descriptor.targetData=n=>ruleTargets(descriptor.config,n);const ok=await a.applyCustom(descriptor,{count:4096,seed:42});if(!ok)throw Error(document.getElementById('error-message').textContent);a.pause(true);
 const initial=Array.from(await a.snapshot()),fieldInitial=Array.from(await a.engine.snapshotField());for(let left=steps;left>0;left-=1200)await a.steps(Math.min(1200,left));const final=Array.from(await a.snapshot()),fieldFinal=Array.from(await a.engine.snapshotField());const stats=await a.stats();return {config:descriptor.config,id:descriptor.id,initial,final,fieldInitial,fieldFinal,stats,diagnostics:a.errors()};
 },{config,steps});}
const finite=result=>result.final.every(Number.isFinite)&&result.fieldFinal.every(Number.isFinite)&&result.stats.repairs===0&&result.diagnostics.length===0;
const stateDelta=(a,b)=>a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0);
const mean=(a)=>a.reduce((sum,v)=>sum+v,0)/Math.max(a.length,1);
const values=(data,offset)=>Array.from({length:data.length/12},(_,i)=>data[i*12+offset]);
try{
 await page.goto(base+'/visualizations/particle-universe.html?quality=low&renderer=native&seed=42',{waitUntil:'networkidle'});
 await page.waitForFunction(()=>window.atlasReady&&window.universe?.ready,null,{timeout:90000});
 await page.evaluate(()=>{window.atlas.audit=true;window.atlas.pause(true);});
 report.adapter=await page.evaluate(()=>{const i=window.atlas.engine.info;return {vendor:i.vendor,architecture:i.architecture,device:i.device,description:i.description,userAgent:navigator.userAgent};});
 report.backend=/swiftshader|llvmpipe|software/i.test(JSON.stringify(report.adapter))?'software WebGPU':'native WebGPU';
 check('native WebGPU adapter',report.backend==='native WebGPU',report.adapter);
 const {DEFAULT_RULE_CONFIG,RULE_LAYERS,sanitizeRuleConfig}=await import('../public/particle-universe/rules.js');
 phase='default composition';const defaults=await runConfig(DEFAULT_RULE_CONFIG,360);check('default composed rules compile and run finite GPU state',finite(defaults),{id:defaults.id,stats:defaults.stats});
 check('resource and communication fields evolve',stateDelta(defaults.fieldInitial,defaults.fieldFinal)>1, stateDelta(defaults.fieldInitial,defaults.fieldFinal));
 await page.locator('#view').screenshot({path:out+'/composed-default.png'});await save();
 phase='all layers';const all=sanitizeRuleConfig({...DEFAULT_RULE_CONFIG,dimension:3});for(const spec of RULE_LAYERS)all.rules[spec.id]={enabled:true,strength:1};
 const full=await runConfig(all,240);check('all16 rule layers compile together in3D',finite(full),{id:full.id,stats:full.stats});
 check('3D composition has real particle depth',Math.max(...values(full.final,2))-Math.min(...values(full.final,2))>.1,{zExtent:Math.max(...values(full.final,2))-Math.min(...values(full.final,2))});await save();
 phase='layer perturbations';
 const paired=sanitizeRuleConfig({...DEFAULT_RULE_CONFIG,initialFill:.5});for(const spec of RULE_LAYERS)paired.rules[spec.id]={enabled:true,strength:1};paired.rules.gravity.enabled=false;
 for(const spec of RULE_LAYERS){phase='layer '+spec.id;
  const low=sanitizeRuleConfig(paired),high=sanitizeRuleConfig(paired);low.rules[spec.id]={enabled:false,strength:0};high.rules[spec.id]={enabled:true,strength:2};
  const steps=['reproduction','mutation'].includes(spec.id)?360:120;
  const a=await runConfig(low,steps),b=await runConfig(high,steps);const particleDelta=stateDelta(a.final,b.final),fieldDelta=stateDelta(a.fieldFinal,b.fieldFinal);
  const r={id:spec.id,passed:finite(a)&&finite(b)&&particleDelta+fieldDelta>1e-4,particleDelta,fieldDelta,steps,lowStats:a.stats,highStats:b.stats};report.layers.push(r);console.log(JSON.stringify({layer:spec.id,passed:r.passed,particleDelta,fieldDelta}));await save();
 }
 phase='species matrix dynamics';
 const matrixConfig=sanitizeRuleConfig({species:3,initialFill:1,rules:Object.fromEntries(RULE_LAYERS.map(s=>[s.id,{enabled:false,strength:0}])),obstacles:[]});
 const attractive=sanitizeRuleConfig({...matrixConfig,matrix:Array.from({length:3},()=>Array(3).fill(1.2))}),repulsive=sanitizeRuleConfig({...matrixConfig,matrix:Array.from({length:3},()=>Array(3).fill(-1.2))});
 const attraction=await runConfig(attractive,240),repulsion=await runConfig(repulsive,240);
 const spread=data=>mean(values(data,0).map((x,i)=>x*x+data[i*12+1]**2));
 check('matrix values alter underlying GPU trajectories',finite(attraction)&&finite(repulsion)&&stateDelta(attraction.final,repulsion.final)>1,{delta:stateDelta(attraction.final,repulsion.final),attractiveSpread:spread(attraction.final),repulsiveSpread:spread(repulsion.final),attractiveMaxBin:attraction.stats.maxBin,repulsiveMaxBin:repulsion.stats.maxBin});
 check('attraction clusters more strongly than repulsion',attraction.stats.maxBin>repulsion.stats.maxBin||spread(attraction.final)<spread(repulsion.final)*.9,{attractiveMaxBin:attraction.stats.maxBin,repulsiveMaxBin:repulsion.stats.maxBin,attractiveSpread:spread(attraction.final),repulsiveSpread:spread(repulsion.final)});await save();
 phase='long lifecycle';
 const living=sanitizeRuleConfig({...DEFAULT_RULE_CONFIG,initialFill:.45});living.rules.reproduction={enabled:true,strength:2};living.rules.mutation={enabled:true,strength:2};living.rules.gravity.enabled=false;
 const lifecycle=await runConfig(living,960);let newborn=0,mutated=0;for(let i=0;i<lifecycle.final.length;i+=12){if(lifecycle.initial[i+11]===0&&lifecycle.final[i+11]>0)newborn++;if(lifecycle.final[i+11]>0&&(lifecycle.final[i+9]<.25||lifecycle.final[i+9]>.75))mutated++;}
 check('long GPU lifecycle populates vacant slots',finite(lifecycle)&&newborn>0,{newborn,initialActive:values(lifecycle.initial,11).filter(v=>v>0).length,finalActive:lifecycle.stats.active,steps:960});
 check('offspring have bounded inherited trait mutations',mutated>0&&values(lifecycle.final,9).every(v=>v>=.0499&&v<=.9501),{mutated,minTrait:Math.min(...values(lifecycle.final,9)),maxTrait:Math.max(...values(lifecycle.final,9))});
 const starving=sanitizeRuleConfig({...living,initialFill:1});starving.rules.resources.enabled=false;starving.rules.reproduction.enabled=false;const starvation=await runConfig(starving,720);
 check('resource removal causes energy mortality',finite(starvation)&&starvation.stats.active<100,{active:starvation.stats.active,energy:starvation.stats.energy,steps:720});await save();
 phase='editor UI run';await page.getByRole('button',{name:'Rule editor',exact:true}).click();
 await page.getByLabel('Number of species',{exact:true}).selectOption('3');
 await page.getByLabel('Experiment name',{exact:true}).fill('GPU verified matrix experiment');
 await page.getByLabel('Influence on species1 from species2'.replace('species1','species 1').replace('species2','species 2'),{exact:true}).fill('1.25');
 await page.getByLabel('Influence on species 1 from species 2',{exact:true}).dispatchEvent('change');
 const uiConfig=await page.evaluate(()=>window.universe.editor.getConfig());
 await page.screenshot({path:out+'/editor-three-species.png'});
 await page.getByRole('button',{name:'Run these rules',exact:true}).click();await page.waitForFunction(()=>!window.atlas.busy&&window.atlas.mode.id.startsWith('rule-universe-'));
 await page.evaluate(()=>window.atlas.steps(180));
 const uiResult=await page.evaluate(async()=>{const a=window.atlas,engine=a.engine;const buffer=engine.device.createBuffer({size:64*16,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});const encoder=engine.device.createCommandEncoder();encoder.copyBufferToBuffer(engine.targets,0,buffer,0,64*16);engine.device.queue.submit([encoder.finish()]);await buffer.mapAsync(GPUMapMode.READ);const targets=Array.from(new Float32Array(buffer.getMappedRange().slice(0)));buffer.unmap();buffer.destroy();return {config:a.mode.config,stats:await a.stats(),targets,errors:a.errors()};});
 check('UI Run compiles and installs the edited rule descriptor',uiResult.config.name===uiConfig.name&&uiResult.config.species===3&&uiResult.targets[4]===1.25&&uiResult.stats.repairs===0&&uiResult.errors.length===0,{name:uiResult.config.name,species:uiResult.config.species,matrixGPU_0_1:uiResult.targets[4],stats:uiResult.stats});
 phase='JSON UI round trip';await page.getByRole('button',{name:'Rule editor',exact:true}).click();const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'Export rules JSON',exact:true}).click();const download=await downloadPromise;const downloadPath=out+'/exported-rules.json';await download.saveAs(downloadPath);const exported=JSON.parse(await readFile(downloadPath,'utf8'));
 check('UI export preserves the edited NxN configuration',JSON.stringify(exported)===JSON.stringify(uiConfig),{species:exported.species,matrix:exported.matrix});
 await page.evaluate(()=>window.universe.editor.setConfig({species:1,name:'Temporary overwritten rules'}));await page.locator('#rule-editor input[type=file]').setInputFiles({name:'round-trip.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});
 await page.waitForFunction(()=>window.universe.editor.getConfig().name==='GPU verified matrix experiment');const imported=await page.evaluate(()=>window.universe.editor.getConfig());check('UI import restores full species and rule configuration',JSON.stringify(imported)===JSON.stringify(uiConfig),imported);
 await page.getByRole('button',{name:'Run these rules',exact:true}).click();await page.waitForFunction(()=>!window.atlas.busy&&window.atlas.mode.config?.name==='GPU verified matrix experiment');await page.evaluate(()=>window.atlas.steps(120));
 await page.screenshot({path:out+'/composed-interface.png'});report.shaderDiagnostics=await page.evaluate(()=>window.atlas.engine.diagnostics);
 report.passed=report.checks.every(c=>c.passed)&&report.layers.length===16&&report.layers.every(c=>c.passed)&&report.errors.length===0;
}catch(e){report.fatal=e.stack;report.passed=false;console.error(e);}finally{report.finished=new Date().toISOString();await save();await browser.close();}
console.log('RULE EDITOR',report.passed?'PASS':'FAIL',report.backend,'layers',report.layers.filter(x=>x.passed).length+'/'+report.layers.length,'consoleerrors',report.errors.length);if(!report.passed)process.exitCode=1;
