import {describe,test,expect} from 'bun:test';
import {readFile,readdir,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve,basename} from 'node:path';
import {pathToFileURL} from 'node:url';

// The integrated checkout validates its own bundled evidence. An isolated test
// worktree can inspect that checkout without copying the 1,000 preview assets.
const root=resolve(process.env.PARTICLE_UNIVERSE_SOURCE_ROOT||new URL('..',import.meta.url).pathname);
const publicRoot=join(root,'public/particle-universe');
const manifest=JSON.parse(await readFile(join(publicRoot,'validation.json'),'utf8'));
const {mechanisms,modeSnapshots}=await import(pathToFileURL(join(publicRoot,'mechanisms.js')));
const {presets}=await import(pathToFileURL(join(publicRoot,'presets.js')));
const {catalog}=await import(pathToFileURL(join(root,'public/particle-compute-atlas/registry.js')));
const {modes:extras}=await import(pathToFileURL(join(publicRoot,'extra-modes.js')));
const sameIds=(actual,expected)=>expect(Object.keys(actual).sort()).toEqual([...expected].sort());
const valuesOfMetadata=value=>{
 if(Array.isArray(value))return value.flatMap(valuesOfMetadata);
 if(value&&typeof value==='object')return Object.values(value).flatMap(valuesOfMetadata);
 return [value];
};

function inspectWebP(bytes){
 if(bytes.length<20||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP')throw Error('Preview is not a RIFF/WebP image');
 if(bytes.readUInt32LE(4)+8!==bytes.length)throw Error('WebP RIFF length does not match the file');
 let at=12,width=0,height=0,hasImage=false;
 const chunks=[];
 while(at<bytes.length){
  if(at+8>bytes.length)throw Error('Truncated WebP chunk header');
  const type=bytes.toString('ascii',at,at+4),size=bytes.readUInt32LE(at+4),start=at+8,end=start+size;
  if(end>bytes.length)throw Error('Truncated WebP chunk payload');
  chunks.push(type);
  if(type==='VP8X'){
   if(size<10)throw Error('Invalid extended WebP header');
   width=bytes.readUIntLE(start+4,3)+1;height=bytes.readUIntLE(start+7,3)+1;
  }
  if(type==='VP8 '){
   if(size<10||bytes[start+3]!==0x9d||bytes[start+4]!==0x01||bytes[start+5]!==0x2a)throw Error('Invalid lossy WebP frame');
   const w=bytes.readUInt16LE(start+6)&0x3fff,h=bytes.readUInt16LE(start+8)&0x3fff;
   if(!width){width=w;height=h;}hasImage=true;
  }
  if(type==='VP8L'){
   if(size<5||bytes[start]!==0x2f)throw Error('Invalid lossless WebP frame');
   const bits=bytes.readUInt32LE(start+1),w=(bits&0x3fff)+1,h=((bits>>>14)&0x3fff)+1;
   if(!width){width=w;height=h;}hasImage=true;
  }
  at=end+(size&1);
 }
 if(at!==bytes.length||!hasImage||!width||!height)throw Error('Incomplete WebP image container');
 return {width,height,chunks};
}

describe('Particle Universe measured validation inventory',()=>{
 test('summary counts match the actual fifty simulations, hundred rules and thousand recipes',()=>{
  expect(manifest.summary).toMatchObject({simulationsImplemented:50,simulationsGPUVerified:50,mechanisms:100,presets:1000,presetsGPUVerified:1000,previewsDifferent:1000,presetLiveVisualDifferences:1000});
  expect(catalog.length).toBe(30);expect(extras.length).toBe(20);expect(mechanisms.length).toBe(100);expect(presets.length).toBe(1000);
  const simulationIds=[...catalog,...extras].map(m=>m.id);expect(new Set(simulationIds).size).toBe(50);
  sameIds(manifest.simulations,simulationIds);sameIds(modeSnapshots,simulationIds);sameIds(manifest.mechanisms,mechanisms.map(m=>m.id));sameIds(manifest.presets,presets.map(p=>p.id));
  for(const id of simulationIds){expect(manifest.simulations[id].gpuVerified).toBe(true);expect(manifest.simulations[id].threeVerified).toBe(true);}
 });
 test('measured flags are cross-linked to implemented source and authored settings',()=>{
  const indexed=new Map(mechanisms.map(m=>[m.id,m]));
  for(const mechanism of mechanisms){
   expect(mechanism.status.implemented).toBe(true);expect(mechanism.status.sourceTested).toBe(true);
   expect(manifest.simulations[mechanism.primaryDemo]).toBeDefined();
   const evidence=manifest.mechanisms[mechanism.id];expect(evidence.sourceTested).toBe(true);expect(evidence.gpuModeVerified).toBe(true);
   // Enclosing-mode evidence must not silently become an isolated-rule claim.
   expect(evidence.mechanismOutcomeVerified).toBe(false);
  }
  for(const preset of presets){
   expect(indexed.has(preset.mechanismId)).toBe(true);expect(modeSnapshots[preset.demo]).toBeDefined();expect(manifest.simulations[preset.demo].gpuVerified).toBe(true);
   expect(preset.status.authored).toBe(true);expect(preset.status.sourceTested).toBe(true);
   const evidence=manifest.presets[preset.id];expect(evidence.gpuPresetVerified).toBe(true);expect(evidence.previewVerified).toBe(true);expect(evidence.visuallyDifferent).toBe(true);
   expect(typeof evidence.previewSha256).toBe('string');expect(evidence.previewSha256).toMatch(/^[0-9a-f]{64}$/);
   expect(Number.isFinite(evidence.nearestVisualRms)).toBe(true);expect(evidence.nearestVisualRms).toBeGreaterThan(.35);expect(evidence.liveVisuallyDifferent).toBe(true);expect(Number.isFinite(evidence.nearestLiveVisualRms)).toBe(true);expect(evidence.nearestLiveVisualRms).toBeGreaterThan(.35);
   expect(Number.isInteger(evidence.steps)&&evidence.steps>0).toBe(true);expect(evidence.checkpoints.length).toBe(4);
   expect(evidence.checkpoints.every((frame,i)=>Number.isInteger(frame)&&frame>0&&(i===0||frame>evidence.checkpoints[i-1]))).toBe(true);
   expect(evidence.checkpoints.at(-1)).toBe(evidence.steps);if(preset.previewSteps)expect(evidence.checkpoints).toEqual(preset.previewSteps);
  }
 });
 test('declared compute and rendering source hashes match the files under test',async()=>{
  const required=['public/particle-compute-atlas/engine.js','public/particle-compute-atlas/shaders.js','public/particle-compute-atlas/modes/agents.js','public/particle-compute-atlas/modes/patterns.js','public/particle-compute-atlas/modes/physics.js','public/particle-compute-atlas/modes/typography.js','public/particle-universe/extra-modes.js','public/particle-universe/rules.js','public/particle-universe/three-renderer.js','public/particle-universe/presets.js','public/particle-universe/mechanisms.js'];
  expect(Object.keys(manifest.sourceFiles).length).toBeGreaterThanOrEqual(required.length);for(const file of required)expect(manifest.sourceFiles[file]).toBeDefined();
  for(const [file,sha] of Object.entries(manifest.sourceFiles)){
   expect(file).toMatch(/^public\/(?:particle-compute-atlas|particle-universe)\/[a-z0-9/-]+\.js$/);expect(sha).toMatch(/^[0-9a-f]{64}$/);
   const bytes=await readFile(join(root,file));expect(bytes.length).toBeGreaterThan(128);expect(createHash('sha256').update(bytes).digest('hex')).toBe(sha);
  }
 });
 test('comparison metadata declares encoded pixels, masking and the measured RMS threshold',()=>{
  const metadata=Object.fromEntries(Object.entries(manifest).filter(([key])=>!['presets','mechanisms','simulations'].includes(key)));
  const text=JSON.stringify(metadata);
  expect(text).toMatch(/webp/i);expect(text).toMatch(/encod|decod/i);expect(text).toMatch(/symmetr|pairwise/i);expect(text).toMatch(/mask/i);expect(text).toMatch(/label|annotation|timestamp/i);expect(text).toMatch(/rms/i);
  expect(valuesOfMetadata(metadata).some(value=>value===.35||typeof value==='string'&&/0\.35|\.35\b/.test(value))).toBe(true);
 });
 test('all one thousand bundled previews are distinct, source-matched complete WebP images',async()=>{
  const files=(await readdir(join(publicRoot,'previews'))).filter(name=>name.endsWith('.webp'));
  expect(files.length).toBe(1000);expect(new Set(files).size).toBe(1000);
  expect(files.sort()).toEqual(presets.map(p=>basename(p.previewPath)).sort());
  const hashes=new Set(),hashOwners=new Map();let totalBytes=0;
  for(let offset=0;offset<presets.length;offset+=32){
   const results=await Promise.all(presets.slice(offset,offset+32).map(async preset=>{
    expect(preset.previewPath).toBe(`/particle-universe/previews/${preset.id}.webp`);
    const path=join(publicRoot,'previews',preset.id+'.webp');const [file,bytes]=await Promise.all([lstat(path),readFile(path)]);
    expect(file.isFile()).toBe(true);expect(file.isSymbolicLink()).toBe(false);expect(bytes.length).toBeGreaterThanOrEqual(128);
    const image=inspectWebP(bytes);expect(image.width).toBeGreaterThanOrEqual(256);expect(image.height).toBeGreaterThanOrEqual(208);
    const sha=createHash('sha256').update(bytes).digest('hex');expect(sha).toBe(manifest.presets[preset.id].previewSha256);
    return {id:preset.id,sha,bytes:bytes.length};
   }));
   for(const result of results){hashes.add(result.sha);if(!hashOwners.has(result.sha))hashOwners.set(result.sha,[]);hashOwners.get(result.sha).push(result.id);totalBytes+=result.bytes;}
  }
  expect([...hashOwners.values()].filter(ids=>ids.length>1)).toEqual([]);expect(hashes.size).toBe(1000);expect(totalBytes).toBeGreaterThan(128000);
 });
});
