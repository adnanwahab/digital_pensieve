'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const ctx={console,Math,Date,performance};vm.createContext(ctx);
for(const file of ['classes','engine'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/'+file+'.js'),'utf8'),ctx);
const WG=ctx.WG,make=()=>new WG.Game({seed:42,battleground:'arathi'});
const tickBases=(g,t)=>{for(let n=0;n<t*20;n++){g.time+=.05;g._updateBases(.05);}};
const clear=g=>g.units.forEach((u,i)=>{u.x=u.team?49:-49;u.z=26;u.order='hold';u.goal={x:u.x,z:u.z};});
let g=make();
assert.equal(g.battleground,'arathi');assert.equal(g.scoreLimit,1500);assert.equal(g.bases.length,5);assert.equal(g.units.length,20);assert.equal(g.getBaseCounts().join(','),'0,0');
assert.deepEqual(Array.from(g.bases,b=>b.id),['stables','farm','blacksmith','lumber-mill','gold-mine']);
assert.ok(g.bases.every(b=>b.owner===null&&b.progress===0));
// AB does not accidentally run Warsong pickup/scoring.
g.start();g.units[3].x=46;g.units[3].z=0;g._updateFlags(.05);assert.equal(g.flags[1].carrier,null);
clear(g);const u=g.getUnit('a3'),enemy=g.getUnit('b3'),base=g.getBase('stables');u.x=base.x;u.z=base.z;
tickBases(g,4);assert.equal(base.capturingTeam,0);assert.ok(base.progress>.4&&base.progress<.6);assert.equal(base.owner,null);
const progress=base.progress;enemy.x=base.x+1;enemy.z=base.z;tickBases(g,2);assert.equal(base.contested,true);assert.equal(base.progress,progress);assert.equal(g.scores[0],0);
enemy.x=49;enemy.z=26;tickBases(g,5);assert.equal(base.owner,0);assert.equal(base.capturingTeam,null);tickBases(g,2);assert.ok(g.scores[0]>0);
// Attackers stop resource gain; returning defenders reclaim an interrupted assault.
u.x=-49;u.z=26;enemy.x=base.x;enemy.z=base.z;tickBases(g,3);assert.equal(base.capturingTeam,1);assert.ok(base.progress>0);const frozenScore=g.scores[0];
tickBases(g,2);assert.equal(g.scores[0],frozenScore);enemy.x=49;enemy.z=26;u.x=base.x;u.z=base.z;tickBases(g,4);assert.equal(base.owner,0);assert.equal(base.capturingTeam,null);assert.equal(base.progress,0);
// More bases produce more resources and the winning tick clamps to 1500.
g=make();g.start();clear(g);g.bases[0].owner=0;tickBases(g,2.1);assert.equal(g.scores[0],4);
g.bases[2].owner=0;g.bases[3].owner=0;let before=g.scores[0];tickBases(g,2);assert.equal(g.scores[0]-before,14);
g.scores[0]=1490;tickBases(g,2);assert.equal(g.scores[0],1500);assert.equal(g.mode,'finished');assert.equal(g.winner,0);
// Orders preserve specific bases and validate before any unit state changes.
g=make();assert.equal(g.setOrder(['a0','a1'],'defend',{baseId:'blacksmith'}).ok,true);assert.equal(g.getUnit('a0').baseId,'blacksmith');g.time=300;g._arathiGoal(g.getUnit('a0'));assert.equal(g.getUnit('a0').baseId,'blacksmith');
const snapshot=JSON.stringify(g.units);assert.equal(g.setOrder(['a0'],'capture',{baseId:'missing'}).ok,false);assert.equal(JSON.stringify(g.units),snapshot);
assert.equal(g.setOrder(['a0'],'move',{x:NaN,z:0}).ok,false);assert.equal(JSON.stringify(g.units),snapshot);
g.start();g.update(.05);g.togglePause();const paused=JSON.stringify({units:g.units,bases:g.bases,scores:g.scores,time:g.time});g.update(.25);assert.equal(JSON.stringify({units:g.units,bases:g.bases,scores:g.scores,time:g.time}),paused);
g.reset();assert.equal(g.battleground,'arathi');assert.equal(g.scores[0],0);g.reset('warsong');assert.equal(g.bases.length,0);assert.equal(g.scoreLimit,3);g.reset('arathi');assert.equal(g.bases.length,5);
// A complete autonomous game reaches the resource objective and remains finite.
g=make();g.start();for(let i=0;i<12001&&g.mode==='running';i++)g.update(.05);
assert.equal(g.mode,'finished');assert.ok(g.scores.some(n=>n===1500));assert.ok(g.bases.every(b=>b.owner!==null));
for(const unit of g.units)for(const k of ['x','z','hp','mana','damage','healing'])assert.ok(Number.isFinite(unit[k]));
assert.ok(g.events.some(e=>e.kind==='base-capture'));console.log(JSON.stringify({arathiPassed:true,time:Math.round(g.time),scores:g.scores,baseCount:g.bases.length,kills:g.units.reduce((n,u)=>n+u.kills,0)}));
