import {test} from 'node:test';import assert from 'node:assert/strict';
import {assessExtra} from './particle-universe-extra-invariants.mjs';
import {modes} from '../public/particle-universe/extra-modes.js';
import {initialState,validatedControls} from '../public/particle-compute-atlas/registry.js';
test('twenty extra systems have distinct executable governing rules and explicit controls',()=>{
 assert.equal(modes.length,20);assert.equal(new Set(modes.map(m=>m.id)).size,20);assert.equal(new Set(modes.map(m=>m.field)).size,20);
 for(const m of modes){assert.equal(m.controls.length,4);assert.ok(m.field.includes('fn evolve('));assert.ok(m.fieldColor.includes('fn fieldColor('));assert.ok(m.mechanism.governingRules[0].length>60);assert.ok(m.note.length>60);assert.equal(m.mechanism.verificationStatus,'implemented; GPU verification pending');}
});
test('all fields and particle samples initialize deterministically with finite layout',()=>{
 for(const m of modes){const c=validatedControls(m),a=initialState(m,4096,42,c),b=initialState(m,4096,42,c);assert.equal(a.data.byteLength,4096*48);assert.equal(a.field.length,65536);assert.deepEqual(a,b,m.id);assert.ok(a.data.every(Number.isFinite),m.id);assert.ok(a.field.every(Number.isFinite),m.id);}
});
test('every parameter affects an explicit kernel or seeded initialization',()=>{
 for(const m of modes)for(let j=0;j<4;j++){const c=validatedControls(m),spec=m.controls[j];assert.ok(spec.min<spec.max);assert.ok(spec.value>=spec.min&&spec.value<=spec.max);if(m.field.includes('p.controls.'+'xyzw'[j]))continue;const low=c.slice(),high=c.slice();low[j]=spec.min;high[j]=spec.max;assert.notDeepEqual(initialState(m,64,42,low).field,initialState(m,64,42,high).field,m.id+' '+spec.label);}
});
test('binary automata and exclusion systems begin with valid conserved discrete state',()=>{
 for(const id of ['margolus-gas','traffic-flow','conway-life']){const m=modes.find(x=>x.id===id),field=initialState(m,64,42,validatedControls(m)).field;let occupied=0;for(let k=0;k<field.length;k+=4){assert.ok(field[k]===0||field[k]===1);occupied+=field[k];}assert.ok(occupied>0&&occupied<16384);}
});

test('unchanged field readbacks cannot pass any mechanism outcome assessment',()=>{for(const m of modes){const controls=validatedControls(m),state=initialState(m,4096,42,controls).field;assert.equal(assessExtra(m.id,{initial:state,final:state,following:state,controls,steps:600}).passed,false,m.id);}});
