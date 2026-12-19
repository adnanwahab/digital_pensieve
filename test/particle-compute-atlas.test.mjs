import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalog, PRESETS, loadMode, seeded, parseSettings, validatedControls, initialState } from '../public/particle-compute-atlas/registry.js';
import { binShader, fieldShader, particleShader, renderShader, fieldRenderShader } from '../public/particle-compute-atlas/shaders.js';
import { particleLifeMatrix } from '../public/particle-compute-atlas/modes/patterns.js';

const expected = ['boids-flocking','n-body-gravity','slime-mold','reaction-diffusion','ant-colonies','sph-fluid','galactic-collisions','artificial-life','neural-particle-brain','predator-prey','nanomachine-construction','ferrofluid','particle-life','sand-and-erosion','fire-and-smoke','electric-plasma','social-consensus','crowd-evacuation','ecosystem-food-web','crystal-growth','planet-formation','swarm-robotics','mycelium-networks','ocean-currents','molecular-dynamics','immune-system-agents','lightning-propagation','particle-tornadoes','living-typography','procedural-cities'];
const modes = await Promise.all(catalog.map(({ id }) => loadMode(id)));
const byId = Object.fromEntries(modes.map(m => [m.id,m]));
const defaults = mode => validatedControls(mode);
const rows = data => Array.from({length:data.length/12},(_,i)=>Array.from(data.slice(i*12,i*12+12)));

test('the lazy registry resolves exactly the thirty specified simulations', async () => {
  assert.deepEqual(catalog.map(m=>m.id), expected);
  assert.equal(new Set(modes.map(m=>m.id)).size,30);
  assert.equal(new Set(modes.map(m=>m.particle)).size,30,'Each mode needs an individual rule function');
  assert.deepEqual(PRESETS,[4096,16384,32768,65536]);
  for(const m of modes){
    assert.ok(m.description.length>50,m.id+' explains its mechanism');
    assert.ok(m.note.length>20,m.id+' states its approximation');
    assert.ok(m.dimension===2||m.dimension===3);
    assert.equal(typeof m.init,'function');
    assert.ok(m.controls.length>=3&&m.controls.length<=8,m.id+' control count');
  }
  await assert.rejects(loadMode('unimplemented-mode'),/Unknown simulation/);
});

test('all seeded particle and field initializations are finite, correctly sized and reproducible', () => {
  for(const m of modes){
    const c=defaults(m),a=initialState(m,4096,42,c),b=initialState(m,4096,42,c),d=initialState(m,4096,43,c);
    assert.equal(a.data.byteLength,4096*48,m.id+' particle stride');
    assert.equal(a.field.byteLength,128*128*16,m.id+' field stride');
    assert.deepEqual(a.data,b.data,m.id+' deterministic particles');
    assert.deepEqual(a.field,b.field,m.id+' deterministic field');
    assert.ok(a.data.every(Number.isFinite),m.id+' finite particle state');
    assert.ok(a.field.every(Number.isFinite),m.id+' finite field');
    assert.notDeepEqual(a.data,d.data,m.id+' seed changes initialization');
    for(let i=0;i<4096;i++){
      assert.ok(a.data[i*12+11]>=0,m.id+' nonnegative initial mass');
      for(let axis=0;axis<3;axis++)assert.ok(Math.abs(a.data[i*12+axis])<=1.01,m.id+' bounded initial position');
    }
  }
});

test('controls clamp untrusted experiment input and every control has a simulation use', () => {
  for(const m of modes){
    const c=defaults(m),source=[m.particle,m.field,m.deposit].join('\n');
    for(let i=0;i<m.controls.length;i++){
      const spec=m.controls[i];assert.ok(spec.min<spec.max);assert.ok(spec.step>0);assert.ok(spec.value>=spec.min&&spec.value<=spec.max);
      const inputs=c.slice();inputs[i]=Infinity;assert.equal(validatedControls(m,inputs)[i],spec.value);
      inputs[i]=spec.min-100;assert.equal(validatedControls(m,inputs)[i],spec.min);
      inputs[i]=spec.max+100;assert.equal(validatedControls(m,inputs)[i],spec.max);
      const key='p.'+(i<4?'controls':'extra')+'.'+'xyzw'[i%4];
      if(!source.includes(key)){
        const low=c.slice(),high=c.slice();low[i]=spec.min;high[i]=spec.max;
        assert.notDeepEqual(initialState(m,64,42,low),initialState(m,64,42,high),m.id+' '+spec.label+' changes initialization or its kernel');
      }
    }
  }
});

test('deep links and JSON experiment values select only supported counts, seeds and modes', () => {
  const url=new URL('https://museum.example/visualizations/particle-compute-atlas.html?demo=galactic-collisions&seed=935&count=65536');
  assert.deepEqual(parseSettings(Object.fromEntries(url.searchParams)),{demo:'galactic-collisions',seed:935,count:65536});
  assert.deepEqual(parseSettings({quality:'low'}),{demo:'boids-flocking',seed:42,count:4096});
  assert.deepEqual(parseSettings({demo:'<script>',count:1e9,seed:'oops'}),{demo:'boids-flocking',seed:42,count:16384});
  assert.deepEqual(parseSettings(JSON.parse(JSON.stringify({demo:'living-typography',count:32768,seed:0}))),{demo:'living-typography',seed:0,count:32768});
  const a=seeded(42),b=seeded(42);assert.deepEqual(Array.from({length:100},a),Array.from({length:100},b));
});

test('all modes generate bounded compute entry points and both render shader variants', () => {
  // Source-contract checks only. Real WGSL compilation and pixels are checked by the browser suite.
  for(const m of modes){
    assert.match(binShader(m),/if\(i>=p.count\)/);
    assert.match(fieldShader(m),/if\(k>=16384u\)/);
    assert.match(particleShader(m),/if\(i>=p.count\)/);
    assert.match(particleShader(m),/fn update\(/);
    assert.match(renderShader(m),/@vertex fn vs/);
    assert.match(renderShader(m),/@fragment fn fs/);
    if(m.fieldStyle)assert.match(fieldRenderShader(m),/fn fieldColor\(/);
  }
});

test('life capacities begin with a real mix of living and vacant slots', () => {
  for(const id of ['artificial-life','predator-prey','ecosystem-food-web','immune-system-agents']){
    const m=byId[id],r=rows(initialState(m,4096,42,defaults(m)).data);
    const alive=r.filter(a=>a[11]>0);assert.ok(alive.length>0&&alive.length<r.length,id+' population capacity');
    for(const a of r)assert.equal(a[7]>0,a[11]>0,id+' energy and living flag agree');
  }
});

test('neural nodes start stationary with both excitatory and inhibitory populations', () => {
  const m=byId['neural-particle-brain'],r=rows(initialState(m,4096,42,defaults(m)).data);
  assert.ok(r.every(a=>a[4]===0&&a[5]===0&&a[6]===0));
  assert.ok(r.some(a=>a[3]===0)&&r.some(a=>a[3]===1));
  assert.ok(r.some(a=>a[7]>0)&&r.some(a=>a[7]===0),'seeded spiking and quiet nodes');
});

test('consensus starts with six bounded opinion communities and evacuation starts before the wall', () => {
  const opinion=byId['social-consensus'],or=rows(initialState(opinion,4096,42,defaults(opinion)).data);
  assert.equal(new Set(or.map(a=>a[3])).size,6);assert.ok(or.every(a=>a[8]>=-1&&a[8]<=1));
  assert.ok(Math.max(...or.map(a=>a[8]))-Math.min(...or.map(a=>a[8]))>1.4);
  const crowd=byId['crowd-evacuation'],cr=rows(initialState(crowd,4096,42,defaults(crowd)).data);
  assert.ok(cr.every(a=>a[0]<.43&&a[8]===0&&a[11]===1));assert.equal(new Set(cr.map(a=>a[3])).size,2);
});

test('three-dimensional builders and orbital disks have meaningful depth', () => {
  for(const id of ['nanomachine-construction','galactic-collisions','planet-formation','particle-tornadoes','living-typography']){
    const m=byId[id],r=rows(initialState(m,4096,42,defaults(m)).data);
    const z=r.map(a=>a[2]);assert.ok(Math.max(...z)-Math.min(...z)>.01,id+' 3D distribution');
  }
  const m=byId['planet-formation'],state=initialState(m,4096,42,defaults(m));
  assert.ok(rows(state.data).every(a=>a[11]>0),'dust starts with positive accretable mass');
});

test('reaction chemistry, crystal seeds and city terrain are distinct persistent field states', () => {
  const reaction=byId['reaction-diffusion'],rf=initialState(reaction,4096,42,defaults(reaction)).field;
  assert.ok(rf.some((v,i)=>i%4===1&&v>0),'reaction B has seeded activator');
  assert.ok(rf.every((v,i)=>i%4>1||v>=0&&v<=1),'two concentrations bounded at initialization');
  const crystal=byId['crystal-growth'],cf=initialState(crystal,4096,42,defaults(crystal)).field;
  const occupied=cf.filter((v,i)=>i%4===0&&v>0);assert.ok(occupied.length>0&&occupied.length<50,'small DLA seed');
  const city=byId['procedural-cities'],cityf=initialState(city,4096,42,defaults(city)).field;
  assert.ok(cityf.some((v,i)=>i%4===3&&v===1),'impassable lake');
  assert.ok(cityf.some((v,i)=>i%4===0&&v===1),'road hubs');
});

test('particle-life matrix export retains signed asymmetric species interactions', () => {
  const m=byId['particle-life'],matrix=particleLifeMatrix(defaults(m));
  assert.equal(matrix.length,4);assert.ok(matrix.every(r=>r.length===4&&r.every(Number.isFinite)));
  assert.ok(matrix.flat().some(x=>x<0)&&matrix.flat().some(x=>x>0));
  assert.notEqual(matrix[0][1],matrix[1][0]);
  assert.deepEqual(m.matrix(defaults(m)),matrix,'export uses model coefficients');
});
