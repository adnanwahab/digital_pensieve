import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_RULE_CONFIG,RULE_LAYERS,sanitizeRuleConfig,buildRuleMode,ruleTargets,ruleHash,exportRuleConfig,importRuleConfig} from '../public/particle-universe/rules.js';
import {initialState,validatedControls} from '../public/particle-compute-atlas/registry.js';
import {binShader,fieldShader,particleShader,renderShader} from '../public/particle-compute-atlas/shaders.js';

test('rule configurations sanitize species, directed matrix values, rules and obstacles',()=>{
 const c=sanitizeRuleConfig({species:99,dimension:'3',boundary:'unsafe',initialFill:-2,matrix:[[100,'garbage',-100]],rules:{gravity:{enabled:true,strength:Infinity},repulsion:{enabled:false,strength:8},unknown:{enabled:true,strength:2}},obstacles:[{x:999,y:-999,radius:9},null,...Array(20).fill({x:0,y:0,radius:.1})]});
 assert.equal(c.species,8);assert.equal(c.matrix.length,8);assert.ok(c.matrix.every(row=>row.length===8&&row.every(Number.isFinite)));assert.equal(c.matrix[0][0],2);assert.equal(c.matrix[0][2],-2);assert.equal(c.dimension,2);assert.equal(c.boundary,'reflect');assert.equal(c.initialFill,.15);assert.equal(c.rules.gravity.enabled,true);assert.equal(c.rules.gravity.strength,.5);assert.equal(c.rules.repulsion.enabled,false);assert.equal(c.rules.repulsion.strength,3);assert.equal(c.rules.unknown,undefined);assert.ok(c.obstacles.length<=8);assert.deepEqual(c.obstacles[0],{x:.85,y:-.85,radius:.45});
 assert.deepEqual(sanitizeRuleConfig(null),sanitizeRuleConfig({}));
});

test('every species matrix size maps into the64 GPU target slots without transposition',()=>{
 for(let n=1;n<=8;n++){
  const matrix=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>(i*8+j-31)/32));const config=sanitizeRuleConfig({species:n,matrix});const data=ruleTargets(config,4096);assert.equal(data.length,4096*4);assert.equal(data.byteLength,4096*16);
  for(let row=0;row<8;row++)for(let col=0;col<8;col++)assert.equal(data[(row*8+col)*4],row<n&&col<n?config.matrix[row][col]:0);
  assert.ok(data.every((v,i)=>i%4===0||v===0));
 }
 assert.throws(()=>ruleTargets({},63),/capacity/);assert.throws(()=>ruleTargets({},Infinity),/capacity/);
});

test('all layer toggles and strengths produce distinct sanitized GPU compositions',()=>{
 const baseline=sanitizeRuleConfig(),base=buildRuleMode(baseline),ids=new Set([base.id]);
 for(const layer of RULE_LAYERS){
  const toggled=sanitizeRuleConfig(baseline);toggled.rules[layer.id].enabled=!toggled.rules[layer.id].enabled;const mode=buildRuleMode(toggled);assert.notEqual(mode.id,base.id,layer.id+' toggle changes identity');assert.notEqual(mode.particle,base.particle,layer.id+' toggles a GPU constant');assert.notEqual(mode.field,base.field,layer.id+' is available to field evolution');ids.add(mode.id);
  const stronger=sanitizeRuleConfig(baseline);stronger.rules[layer.id]={enabled:true,strength:2.5};assert.notEqual(buildRuleMode(stronger).id,base.id,layer.id+' strength changes identity');
 }
 assert.equal(ids.size,RULE_LAYERS.length+1);
});

test('rule imports round-trip numerical settings and reject malformed or foreign versions',()=>{
 const config=sanitizeRuleConfig({name:'Synthetic flock experiment',species:7,dimension:3,boundary:'wrap',matrix:[[.45,-.8]],rules:{gravity:{enabled:true,strength:1.3}}});const json=exportRuleConfig(config),again=importRuleConfig(json);assert.deepEqual(again,config);assert.equal(ruleHash(again),ruleHash(config));
 assert.throws(()=>importRuleConfig('null'),/object/);assert.throws(()=>importRuleConfig('[]'),/object/);assert.throws(()=>importRuleConfig('{'),SyntaxError);assert.throws(()=>importRuleConfig(JSON.stringify({kind:'unrelated',version:1})),/not a Particle/);assert.throws(()=>importRuleConfig(JSON.stringify({kind:'particle-universe-rules',version:999})),/version/);assert.throws(()=>importRuleConfig(' '.repeat(100001)),/smaller/);
});

test('untrusted user strings and unknown properties never enter shader code',()=>{
 const payload='}; @compute fn injected() { loop {} } //';const mode=buildRuleMode({name:payload,species:payload,matrix:[[payload]],rules:{gravity:{enabled:true,strength:payload}},shader:payload,particle:payload,obstacles:[{x:payload,y:payload,radius:payload}]});
 const source=[mode.particle,mode.field,mode.deposit,mode.color,mode.fieldColor].join('\n');assert.ok(!source.includes(payload));assert.ok(!source.includes('injected'));assert.ok(!source.includes('NaN'));assert.ok(!source.includes('Infinity'));assert.equal(mode.config.species,4);assert.equal(mode.config.rules.gravity.strength,.5);
 const a=buildRuleMode({name:'A'}),b=buildRuleMode({name:'A',ignoredCode:payload});assert.equal(a.id,b.id);
});

test('compositions use the Atlas GPU ABI, finite seeded particles and meaningful population capacity',()=>{
 for(const dimension of [2,3])for(const species of [1,4,8]){
  const mode=buildRuleMode({dimension,species}),controls=validatedControls(mode),a=initialState(mode,4096,42,controls),b=initialState(mode,4096,42,controls),other=initialState(mode,4096,43,controls);
  assert.deepEqual(a.data,b.data);assert.deepEqual(a.field,b.field);assert.notDeepEqual(a.data,other.data);assert.equal(a.data.byteLength,4096*48);assert.equal(a.field.byteLength,128*128*16);assert.ok(a.data.every(Number.isFinite));assert.ok(a.field.every(Number.isFinite));
  let active=0;const kinds=new Set();for(let i=0;i<a.data.length;i+=12){if(a.data[i+11]>0)active++;kinds.add(a.data[i+3]);for(let axis=0;axis<3;axis++)assert.ok(Math.abs(a.data[i+axis])<=1);assert.equal(a.data[i+7]>0,a.data[i+11]>0);if(dimension===2){assert.equal(a.data[i+2],0);assert.equal(a.data[i+6],0);}}
  assert.ok(active>0&&active<4096);assert.equal(kinds.size,species);assert.ok(mode.controls.length<=8&&mode.controls.length>=3);
  assert.match(particleShader(mode),/fn update\(/);assert.match(fieldShader(mode),/fn evolve\(/);assert.match(binShader(mode),/fn contribution\(/);assert.match(renderShader(mode),/@vertex/);assert.ok(mode.note.includes('approximation'));assert.ok(mode.classifications.some(x=>x.label==='Educational agents'));
 }
 const noEnergy=sanitizeRuleConfig();noEnergy.rules.energy.enabled=false;const mode=buildRuleMode(noEnergy),state=initialState(mode,4096,42,validatedControls(mode));for(let i=11;i<state.data.length;i+=12)assert.equal(state.data[i],1);
});

test('input objects and default configuration survive independent editor normalization',()=>{
 const input=structuredClone(DEFAULT_RULE_CONFIG),before=structuredClone(input),a=sanitizeRuleConfig(input),b=sanitizeRuleConfig(input);a.matrix[0][0]=2;a.rules.gravity.enabled=true;a.obstacles[0].x=.8;assert.deepEqual(input,before);assert.notDeepEqual(a,b);assert.equal(DEFAULT_RULE_CONFIG.rules.gravity.enabled,false);
});
