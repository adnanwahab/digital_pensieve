import {describe,test,expect} from 'bun:test';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {mechanisms,mechanismById,modeSnapshots,mechanismsForDemo} from '../public/particle-universe/mechanisms.js';
import {presets,presetById,presetsForMechanism} from '../public/particle-universe/presets.js';
const sourceRoot=resolve(process.env.PARTICLE_UNIVERSE_SOURCE_ROOT||new URL('..',import.meta.url).pathname);
const extraRoot=resolve(process.env.PARTICLE_UNIVERSE_EXTRA_SOURCE_ROOT||sourceRoot);
const sourcePath=file=>join(file==='public/particle-universe/extra-modes.js'?extraRoot:sourceRoot,file);
const implementationFile=snapshot=>snapshot.sourceFile||`public/particle-compute-atlas/modes/${snapshot.module}.js`;
const imported=new Map();
async function loadImplementation(file){if(!imported.has(file))imported.set(file,await import(pathToFileURL(sourcePath(file))));return imported.get(file);}

describe('Particle Universe mechanism evidence',()=>{
 test('the catalog contains 100 distinct governing processes across 50 simulations',()=>{
  expect(mechanisms.length).toBe(100);expect(new Set(mechanisms.map(m=>m.id)).size).toBe(mechanisms.length);
  expect(new Set(mechanisms.map(m=>m.name)).size).toBe(mechanisms.length);
  expect(Object.keys(modeSnapshots).length).toBe(50);
  expect(mechanismsForDemo('living-typography').length).toBeGreaterThan(0);
  for(const m of mechanisms){expect(mechanismById[m.id]).toBe(m);expect(m.id).toMatch(/^[a-z][a-z0-9-]+$/);expect(m.governingRules[0].length).toBeGreaterThan(35);expect(m.stateVariables.length).toBeGreaterThanOrEqual(2);expect(m.outcomes[0].length).toBeGreaterThan(25);expect(m.limits[0].length).toBeGreaterThan(15);expect(m.status.implemented).toBe(true);expect(typeof m.status.mechanismOutcomeVerified).toBe('boolean');expect(typeof m.status.gpuModeVerified).toBe('boolean');}
 });
 test('each entry quotes actual executable governing-rule evidence',async()=>{
  for(const m of mechanisms)for(const s of m.sources){
   expect(s.evidence.length).toBeGreaterThan(7);const code=await readFile(sourcePath(s.file),'utf8');
   if(s.stage==='COMMON'){expect(code).toContain(s.evidence);continue;}
   const module=await loadImplementation(s.file);const mode=module.modes.find(q=>q.id===s.modeId);expect(mode).toBeDefined();
   const implementation=typeof mode[s.stage]==='function'?mode[s.stage].toString():mode[s.stage];expect(implementation).toContain(s.evidence);
  }
 });
 test('the extra twenty are distinct governing kernels, not shared visual variants',async()=>{
  const extras=(await loadImplementation('public/particle-universe/extra-modes.js')).modes;expect(extras.length).toBe(20);expect(new Set(extras.map(m=>m.field)).size).toBe(20);
  for(const mode of extras){expect(mechanismById[mode.id].sources[0].stage).toBe('field');expect(mechanismById[mode.id].primaryDemo).toBe(mode.id);expect(mechanismsForDemo(mode.id).length).toBe(1);}
 });
 test('all named control evidence matches the implemented descriptors',async()=>{
  for(const [id,snapshot] of Object.entries(modeSnapshots)){
   const module=await loadImplementation(implementationFile(snapshot));
   const mode=module.modes.find(m=>m.id===id);expect(mode.controls).toEqual(snapshot.controls);
  }
  for(const m of mechanisms)for(const c of m.controls){const actual=modeSnapshots[m.primaryDemo].controls[c.index];for(const k of ['label','min','max','step','value'])expect(c[k]).toEqual(actual[k]);}
 });
});

describe('Particle Universe authored configurations',()=>{
 test('every mechanism has ten inspectable authored presets',()=>{
  expect(presets.length).toBe(mechanisms.length*10);expect(new Set(presets.map(p=>p.id)).size).toBe(presets.length);expect(new Set(presets.map(p=>p.name)).size).toBe(presets.length);expect(new Set(presets.map(p=>p.description)).size).toBe(presets.length);
  for(const m of mechanisms)expect(presetsForMechanism(m.id).length).toBe(10);
 });
 test('recipes do not manufacture distinctness from seeds, counts, cameras or labels',()=>{
  const signatures=new Set();for(const p of presets){const signature=JSON.stringify([p.demo,p.controls,p.interaction||null]);expect(signatures.has(signature)).toBe(false);signatures.add(signature);}
 });
 test('every authored seed produces finite reproducible initialization',async()=>{
  const {initialState}=await import(pathToFileURL(join(sourceRoot,'public/particle-compute-atlas/registry.js')));
  for(const preset of presets){const snapshot=modeSnapshots[preset.demo],mode=(await loadImplementation(implementationFile(snapshot))).modes.find(m=>m.id===preset.demo);const a=initialState(mode,64,preset.seed,preset.controls),b=initialState(mode,64,preset.seed,preset.controls);expect(a.data.length).toBe(64*12);expect(a.field.length).toBe(128*128*4);expect(a.data.every(Number.isFinite)).toBe(true);expect(a.field.every(Number.isFinite)).toBe(true);expect(a.data).toEqual(b.data);expect(a.field).toEqual(b.field);}
 });
 test('every full configuration is in bounds and has a reproducible primary URL',()=>{
  for(const p of presets){
   expect(presetById[p.id]).toBe(p);expect(mechanismById[p.mechanismId]).toBeDefined();const mode=modeSnapshots[p.demo];expect(mode).toBeDefined();expect(p.controls.length).toBe(mode.controls.length);
   p.controls.forEach((v,i)=>{const c=mode.controls[i];expect(Number.isFinite(v)).toBe(true);expect(v).toBeGreaterThanOrEqual(c.min-1e-8);expect(v).toBeLessThanOrEqual(c.max+1e-8);expect(v===c.value||Math.abs((v-c.min)/c.step-Math.round((v-c.min)/c.step))<1e-5).toBe(true);});
   expect([4096,16384,32768,65536]).toContain(p.count);expect(Number.isInteger(p.seed)).toBe(true);expect(p.expected.length).toBeGreaterThan(80);expect(p.description.length).toBeGreaterThan(80);
   expect(p.previewPath).toBe(`/particle-universe/previews/${p.id}.webp`);expect(Object.values(p.camera).every(Number.isFinite)).toBe(true);
   if(p.previewSteps){expect(p.previewSteps.length).toBe(4);expect(p.previewSteps.every((v,i)=>Number.isInteger(v)&&v>0&&(i===0||v>p.previewSteps[i-1]))).toBe(true);}
   if(p.interaction){expect(Number.isFinite(p.interaction.x)&&Number.isFinite(p.interaction.y)).toBe(true);expect(typeof p.interaction.down).toBe('boolean');expect(typeof p.interaction.inside).toBe('boolean');}
   const url=new URL(p.url,'https://museum.example');expect(url.pathname).toBe('/visualizations/particle-universe.html');expect(url.searchParams.get('preset')).toBe(p.id);expect(url.searchParams.get('demo')).toBe(p.demo);expect(JSON.parse(url.searchParams.get('controls'))).toEqual(p.controls);expect(Number(url.searchParams.get('seed'))).toBe(p.seed);expect(Number(url.searchParams.get('count'))).toBe(p.count);
   expect(typeof p.status.gpuPresetVerified).toBe('boolean');expect(typeof p.status.visuallyDistinctVerified).toBe('boolean');expect(typeof p.status.previewVerified).toBe('boolean');
  }
 });
});
