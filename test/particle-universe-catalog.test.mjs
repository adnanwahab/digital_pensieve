import {describe,test,expect} from 'bun:test';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {mechanisms,mechanismById,modeSnapshots,mechanismsForDemo} from '../public/particle-universe/mechanisms.js';
import {presets,presetById,presetsForMechanism} from '../public/particle-universe/presets.js';
const sourceRoot=resolve(process.env.PARTICLE_UNIVERSE_SOURCE_ROOT||new URL('..',import.meta.url).pathname);

describe('Particle Universe mechanism evidence',()=>{
 test('the first catalog contains 80 distinct process entries, not 80 simulations',()=>{
  expect(mechanisms.length).toBe(80);expect(new Set(mechanisms.map(m=>m.id)).size).toBe(mechanisms.length);
  expect(new Set(mechanisms.map(m=>m.name)).size).toBe(mechanisms.length);
  expect(Object.keys(modeSnapshots).length).toBe(30);
  expect(mechanismsForDemo('living-typography').length).toBeGreaterThan(0);
  for(const m of mechanisms){expect(mechanismById[m.id]).toBe(m);expect(m.id).toMatch(/^[a-z][a-z0-9-]+$/);expect(m.governingRules[0].length).toBeGreaterThan(35);expect(m.stateVariables.length).toBeGreaterThanOrEqual(2);expect(m.outcomes[0].length).toBeGreaterThan(25);expect(m.limits[0].length).toBeGreaterThan(15);expect(m.status.implemented).toBe(true);expect(m.status.mechanismOutcomeVerified).toBe(false);}
 });
 test('each entry quotes actual executable governing-rule evidence',async()=>{
  for(const m of mechanisms)for(const s of m.sources){
   expect(s.evidence.length).toBeGreaterThan(7);const code=await readFile(join(sourceRoot,s.file),'utf8');
   if(s.stage==='COMMON'){expect(code).toContain(s.evidence);continue;}
   const module=await import(pathToFileURL(join(sourceRoot,s.file)));const mode=module.modes.find(q=>q.id===s.modeId);expect(mode).toBeDefined();
   const implementation=typeof mode[s.stage]==='function'?mode[s.stage].toString():mode[s.stage];expect(implementation).toContain(s.evidence);
  }
 });
 test('all named control evidence matches the implemented descriptors',async()=>{
  for(const [id,snapshot] of Object.entries(modeSnapshots)){
   const module=await import(pathToFileURL(join(sourceRoot,`public/particle-compute-atlas/modes/${snapshot.module}.js`)));
   const mode=module.modes.find(m=>m.id===id);expect(mode.controls).toEqual(snapshot.controls);
  }
  for(const m of mechanisms)for(const c of m.controls){const actual=modeSnapshots[m.primaryDemo].controls[c.index];for(const k of ['label','min','max','step','value'])expect(c[k]).toEqual(actual[k]);}
 });
});

describe('Particle Universe authored configurations',()=>{
 test('every mechanism has ten inspectable authored presets',()=>{
  expect(presets.length).toBe(mechanisms.length*10);expect(new Set(presets.map(p=>p.id)).size).toBe(presets.length);
  for(const m of mechanisms)expect(presetsForMechanism(m.id).length).toBe(10);
 });
 test('recipes do not manufacture distinctness from seeds, counts, cameras or labels',()=>{
  const signatures=new Set();for(const p of presets){const signature=JSON.stringify([p.demo,p.controls,p.interaction||null]);expect(signatures.has(signature)).toBe(false);signatures.add(signature);}
 });
 test('every full configuration is in bounds and has a reproducible primary URL',()=>{
  for(const p of presets){
   expect(presetById[p.id]).toBe(p);expect(mechanismById[p.mechanismId]).toBeDefined();const mode=modeSnapshots[p.demo];expect(mode).toBeDefined();expect(p.controls.length).toBe(mode.controls.length);
   p.controls.forEach((v,i)=>{const c=mode.controls[i];expect(Number.isFinite(v)).toBe(true);expect(v).toBeGreaterThanOrEqual(c.min-1e-8);expect(v).toBeLessThanOrEqual(c.max+1e-8);expect(v===c.value||Math.abs((v-c.min)/c.step-Math.round((v-c.min)/c.step))<1e-5).toBe(true);});
   expect([4096,16384,32768,65536]).toContain(p.count);expect(Number.isInteger(p.seed)).toBe(true);expect(p.expected.length).toBeGreaterThan(80);
   expect(p.previewPath).toBe(`/particle-universe/previews/${p.id}.webp`);expect(Object.values(p.camera).every(Number.isFinite)).toBe(true);
   const url=new URL(p.url,'https://museum.example');expect(url.pathname).toBe('/visualizations/particle-universe.html');expect(url.searchParams.get('preset')).toBe(p.id);expect(url.searchParams.get('demo')).toBe(p.demo);expect(JSON.parse(url.searchParams.get('controls'))).toEqual(p.controls);expect(Number(url.searchParams.get('seed'))).toBe(p.seed);expect(Number(url.searchParams.get('count'))).toBe(p.count);
   expect(p.status.gpuPresetVerified).toBe(false);expect(p.status.visuallyDistinctVerified).toBe(false);expect(p.status.previewVerified).toBe(false);
  }
 });
});
