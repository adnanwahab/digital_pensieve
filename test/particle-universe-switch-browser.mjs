// Actual browser regression: a preset's held stimulus belongs to that experiment.
// Selecting a base mode must not leave an unrecorded pointer force behind.
import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {launchOptions} from './particle-browser-runtime.mjs';
const base=process.env.PARTICLE_ATLAS_BASE||'http://127.0.0.1:8197';
const out=process.env.PARTICLE_SWITCH_OUT||'artifacts/particle-universe-switch';
await mkdir(out,{recursive:true});
const report={base,sourceOverride:false,checks:[],errors:[]};
const browser=await chromium.launch(launchOptions());
const context=await browser.newContext({viewport:{width:1440,height:1000},extraHTTPHeaders:{'Accept-Encoding':'identity'},acceptDownloads:true});
const page=await context.newPage();
page.on('pageerror',e=>report.errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))report.errors.push(m.text());});
const check=(name,passed,measured)=>{report.checks.push({name,passed:Boolean(passed),measured});console.log(JSON.stringify(report.checks.at(-1)));};
const snapshot=()=>page.evaluate(()=>{const a=window.atlas;return {demo:a.mode.id,pointer:a.engine.pointer.slice(),interaction:a.settings.interaction||null,descriptorInteraction:a.mode.presetInteraction||null,shaderErrors:a.errors(),lost:Boolean(a.engine.lost)};});
const clean=s=>s.pointer.every(v=>v===0)&&s.interaction===null&&s.descriptorInteraction===null&&s.shaderErrors.length===0&&!s.lost;
try{
 await page.goto(base+'/visualizations/particle-universe.html?quality=low&renderer=native');
 await page.waitForFunction(()=>window.universe?.ready,null,{timeout:60000});
 await page.evaluate(()=>{window.atlas.audit=true;window.atlas.pause(true);});
 report.adapter=await page.evaluate(()=>{const i=window.atlas.engine.info;return {vendor:i.vendor,architecture:i.architecture,description:i.description,userAgent:navigator.userAgent};});
 report.backend=/swiftshader|llvmpipe|software/i.test(JSON.stringify(report.adapter))?'software WebGPU':'native WebGPU';
 const preset=await page.evaluate(()=>window.universe.presets.find(p=>p.demo==='neural-particle-brain'&&p.interaction?.down&&p.interaction?.inside));
 if(!preset)throw Error('A declared stimulated neural preset is required for this regression.');
 report.preset=preset.id;
 const runStimulus=()=>page.evaluate(async id=>{const p=window.universe.presets.find(p=>p.id===id);if(await window.universe.runPreset(p)===false)throw Error('Preset selection failed');await window.atlas.steps(1);},preset.id);
 const select=id=>page.evaluate(async id=>{if(!await window.atlas.select(id))throw Error('Mode selection failed');await window.atlas.steps(1);},id);
 await runStimulus();await select('boids-flocking');let state=await snapshot();
 check('Stimulated preset to ordinary boids clears pointer and undeclared stimulus',state.demo==='boids-flocking'&&clean(state),state);
 await select('neural-particle-brain');state=await snapshot();
 check('Returning to the neural base mode does not reuse a preset stimulus',state.demo==='neural-particle-brain'&&clean(state),state);
 await runStimulus();await page.locator('#next').click();await page.waitForFunction(()=>!window.atlas.busy&&window.atlas.mode.id==='predator-prey');state=await snapshot();
 check('Next simulation clears a held preset stimulus',state.demo==='predator-prey'&&clean(state),state);
 await runStimulus();state=await snapshot();const expectedPointer=[preset.interaction.x,preset.interaction.y,1,1];
 check('Opening a stimulated preset still reapplies its declared input',JSON.stringify(state.pointer)===JSON.stringify(expectedPointer)&&JSON.stringify(state.interaction)===JSON.stringify(preset.interaction)&&state.shaderErrors.length===0,state);
 const downloadPromise=page.waitForEvent('download');await page.locator('#save').click();const download=await downloadPromise;const file=out+'/stimulated-experiment.json';await download.saveAs(file);const exported=JSON.parse(await readFile(file,'utf8'));
 await select('boids-flocking');await page.locator('#load').setInputFiles(file);await page.waitForFunction(()=>!window.atlas.busy&&window.atlas.mode.id==='neural-particle-brain'&&window.atlas.engine.pointer[2]===1);state=await snapshot();
 check('Experiment JSON UI import restores the declared stimulus after selection',JSON.stringify(exported.interaction)===JSON.stringify(preset.interaction)&&JSON.stringify(state.pointer)===JSON.stringify(expectedPointer)&&JSON.stringify(state.interaction)===JSON.stringify(preset.interaction)&&state.shaderErrors.length===0,state);
 const external=await page.evaluate(async interaction=>{
  const a=window.atlas;const descriptor=Object.freeze({...a.mode,id:'switch-regression-external',title:'Registered stimulus isolation fixture',presetInteraction:Object.freeze({...interaction})});
  const original=JSON.stringify(descriptor.presetInteraction);a.registerModes([descriptor]);await a.select(descriptor.id);const first=a.mode;
  const firstClean=a.engine.pointer.every(v=>v===0)&&!a.settings.interaction;
  // Model a stimulus applied after selection, as runPreset()/restoreView() do.
  a.mode.presetInteraction={...interaction};a.setPointer([interaction.x,interaction.y,1,1]);
  await a.select('boids-flocking');await a.select(descriptor.id);await a.steps(1);
  return {firstClean,secondClean:a.engine.pointer.every(v=>v===0)&&!a.settings.interaction&& !a.mode.presetInteraction,selectedCopyIsNew:a.mode!==first&&a.mode!==descriptor,originalUnchanged:JSON.stringify(descriptor.presetInteraction)===original,pointer:a.engine.pointer.slice(),interaction:a.settings.interaction||null,shaderErrors:a.errors(),lost:Boolean(a.engine.lost)};
 },preset.interaction);
 check('Registered descriptor reuse clears stale input without mutating its source',external.firstClean&&external.secondClean&&external.selectedCopyIsNew&&external.originalUnchanged&&external.shaderErrors.length===0&&!external.lost,external);
}catch(e){report.fatal=e.stack;}
finally{report.passed=report.checks.length===6&&report.checks.every(c=>c.passed)&&report.errors.length===0&&!report.fatal&&report.backend===(process.env.PARTICLE_ATLAS_SOFTWARE==='1'?'software WebGPU':'native WebGPU');await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}
console.log('STIMULUS SWITCH',report.passed?'PASS':'FAIL',report.backend,report.checks.filter(c=>c.passed).length+'/'+report.checks.length);if(!report.passed)process.exitCode=1;
