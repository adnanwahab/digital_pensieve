import {test} from 'node:test';
import assert from 'node:assert/strict';
import {modes} from '../public/particle-universe/extra-modes.js';
import {initialState,validatedControls} from '../public/particle-compute-atlas/registry.js';
import {assessExtra} from './particle-universe-extra-invariants.mjs';
// Synthetic readbacks exercise the assessor; actual GPU evolution is covered by
// particle-universe-quantum-browser.mjs on native and software WebGPU.
const mode=modes.find(m=>m.id==='schrodinger-packet');
function shiftedReadback(probabilityRatio=1){
 const controls=validatedControls(mode),initial=initialState(mode,4096,42,controls).field,final=new Float32Array(initial.length),scale=Math.sqrt(probabilityRatio);
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){const from=(y*128+x)*4,to=(y*128+(x+1)%128)*4;final[to]=initial[from]*scale;final[to+1]=initial[from+1]*scale;final[to+2]=initial[to+2];final[to+3]=initial[from+3]*probabilityRatio;}
 return {initial,final,controls,steps:600};
}
test('quantum outcome assessor accepts probability-preserving redistribution',()=>{
 const result=assessExtra(mode.id,shiftedReadback());
 assert.equal(result.passed,true,JSON.stringify(result.checks));
});
test('visible quantum redistribution cannot hide the software backend norm-loss regression',()=>{
 const result=assessExtra(mode.id,shiftedReadback(.8052092165));
 assert.equal(result.checks.find(c=>c.name==='Probability packet actually redistributes').passed,true);
 const conservation=result.checks.find(c=>c.name==='Split-step probability is conserved');
 assert.equal(conservation.passed,false);
 assert.ok(conservation.measured.relativeError>.19);
 assert.equal(result.passed,false);
});
