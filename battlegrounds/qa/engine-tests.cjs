'use strict';
const fs = require('fs');
const vm = require('vm');
const assert = require('assert/strict');
const path = require('path');
const root = path.resolve(__dirname,'..');
const context = vm.createContext({console,Math,Date,performance});
vm.runInContext(fs.readFileSync(path.join(root,'src/classes.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'src/engine.js'),'utf8'),context);
const WG=context.WG;
const fresh=()=>new WG.Game({seed:42});
const advance=(game,seconds)=>{for(let n=0;n<seconds*20;n++) game.update(0.05);};
let g=fresh();
assert.equal(g.units.length,20);
assert.equal(new Set(g.units.filter(u=>u.team===0).map(u=>u.classId)).size,10);
assert.equal(WG.CLASSES.reduce((n,c)=>n+c.spells.length,0),100);
assert.equal(g.flags.length,2);
assert.equal(g.mode,'ready');
g.update(1); assert.equal(g.time,0);
g.start(); advance(g,1); assert.ok(g.time>0.9);
g.togglePause(); let before=g.time; g.update(0.2); assert.equal(g.time,before);
assert.equal(g.setOrder(['a3'],'capture').ok,true);
g.togglePause(); assert.equal(g.mode,'running');
g.reset(); assert.equal(g.time,0);assert.equal(g.scores[0],0);assert.equal(g.effects.length,0);

// Explicit target team validation and queued out-of-range movement.
g=fresh();
assert.equal(g.cast('a6',0,'a0').ok,false);
assert.equal(g.cast('a4',0,'b0').ok,false);
let queued=g.cast('a6',0,'b0');assert.equal(queued.ok,true);assert.equal(queued.queued,true);
assert.equal(g.units[6].cooldowns[0],0);
// Disabled autocast leaves manual casts possible.
g.autoSpells=false;
g.units[6].x=0;g.units[10].x=10;g.units[10].z=g.units[6].z;
let cast=g.cast('a6',0,'b0');assert.equal(cast.ok,true);
assert.ok(g.units[10].hp<g.units[10].maxHp);
assert.equal(g.cast('a6',0,'b0').ok,false);

// A manual queued cast travels to its explicit target and resolves there; AI does not replace it.
g=fresh();g.autoSpells=false;
g.units.forEach(u=>{u.order='hold';u.goal={x:u.x,z:u.z};u.decisionTimer=1000;u.attackTimer=1000;});
g.units[6].x=-25;g.units[6].z=26;g.units[10].x=15;g.units[10].z=26;g.units[10].goal={x:15,z:26};
const queuedResult=g.cast('a6',0,'b0');assert.equal(queuedResult.queued,true);
g.start();advance(g,3);
assert.equal(g.units[6].queuedCast,null);assert.ok(g.units[10].hp<g.units[10].maxHp);assert.ok(g.units[6].cooldowns[0]>0);
g.togglePause();const frozen={hp:g.units[10].hp,cd:g.units[6].cooldowns[0],mana:g.units[6].mana,x:g.units[6].x,time:g.time};
g.update(0.25);
assert.equal(g.units[10].hp,frozen.hp);assert.equal(g.units[6].cooldowns[0],frozen.cd);assert.equal(g.units[6].mana,frozen.mana);assert.equal(g.units[6].x,frozen.x);assert.equal(g.time,frozen.time);
for(const order of ['capture','defend','escort','attack','retreat','hold','move','mid'])assert.equal(g.setOrder(['a0'],order,{x:10,z:10}).ok,true);
g.reset();for(const order of ['capture','defend','escort','attack','retreat','hold','move','mid'])assert.equal(g.setOrder(['a0'],order,{x:10,z:10}).ok,true);

// Every spell can be resolved at a legal range, including self-area control and revives.
let checked=0;
for(let ci=0;ci<10;ci++) {
 for(let si=0;si<10;si++) {
  g=fresh();const u=g.units[ci],s=WG.CLASSES[ci].spells[si];
  u.x=0;u.z=0;u.hp=u.maxHp*0.45;
  g.units.forEach((t,i)=>{if(t!==u){t.x=t.team?3:1;t.z=(i%3-1)*0.4;t.hp=t.maxHp*0.5;}});
  let target=s.target==='ally'?'a0':s.target==='enemy'?'b0':s.target==='point'?{x:3,z:0}:undefined;
  if(s.kind==='revive'){g._kill(g.units[0],g.units[10]);target='a0';}
  const r=g.cast(u.id,si,target);
  assert.equal(r.ok,true,`${u.classId} ${s.name}: ${r.message}`);
  assert.ok(u.cooldowns[si]>0);
  assert.equal(u.mana,100-s.cost);
  assert.ok(g.effects.length>0);
  checked++;
 }
}
// Shield absorbs, cleanse clears, HoT and DoT have real periodic effects.
g=fresh();let a=g.units[0],b=g.units[10];g._addStatus(a,{kind:'shield',power:50,duration:5,sourceId:a.id});
assert.equal(g._damage(b,a,40),0);assert.equal(a.hp,a.maxHp);
assert.equal(g._damage(b,a,30),20);
g._addStatus(a,{kind:'dot',power:10,duration:2,sourceId:b.id});
let hp=a.hp;g._tickStatuses(a,0.5);assert.ok(a.hp<hp);
g._apply(a,a,{kind:'cleanse',power:0},'#fff');assert.equal(g.has(a,'dot'),false);

// Carrier death drops, allied contact returns, fallen units respawn.
g=fresh();g.start();a=g.units[3];a.x=46;a.z=0;g._updateFlags(0.05);assert.equal(g.flags[1].carrier,a.id);
g._kill(a,g.units[10]);assert.equal(g.flags[1].state,'dropped');assert.equal(a.alive,false);
g.units[10].x=g.flags[1].x;g.units[10].z=g.flags[1].z;g._updateFlags(0.05);assert.equal(g.flags[1].state,'home');
g._updateUnit(a,12);assert.equal(a.alive,true);assert.equal(a.hp,a.maxHp);

// Captures require own flag home, three captures finish the game.
g=fresh();g.start();a=g.units[3];
for(let n=0;n<3;n++) {
 g.flags[1].lockedUntil=0;a.x=46;a.z=0;g._updateFlags(0.05);
 assert.equal(g.flags[1].carrier,a.id);
 if(n===0){g.flags[0].state='dropped';g.flags[0].x=0;g.flags[0].z=25;g.flags[0].returnTimer=15;a.x=-46;a.z=0;g._updateFlags(0.05);assert.equal(g.scores[0],0);g._returnFlag(g.flags[0]);}
 a.x=-46;a.z=0;g._updateFlags(0.05);assert.equal(g.scores[0],n+1);
}
assert.equal(g.mode,'finished');assert.equal(g.winner,0);
let end=g.time;g.update(0.25);assert.equal(g.time,end);

// Natural matches must stay finite and the CTF objective must be reachable.
const reports=[];
for(const seed of [1,42,12345]) {
 g=new WG.Game({seed});g.start();
 const start=performance.now();advance(g,600);
 for(const u of g.units){for(const key of ['x','z','hp','mana','damage','healing'])assert.ok(Number.isFinite(u[key]),`finite ${u.id} ${key}`);assert.ok(u.hp>=0&&u.hp<=u.maxHp);assert.ok(u.mana>=0&&u.mana<=100);}
 assert.equal(g.mode,'finished');
 assert.ok(g.scores[0]+g.scores[1]>0,'A natural match should include a flag capture.');
 reports.push({seed,time:Math.round(g.time),scores:[...g.scores],kills:g.units.reduce((n,u)=>n+u.kills,0),simMs:Math.round(performance.now()-start)});
}
console.log(JSON.stringify({passed:true,spellsChecked:checked,reports},null,2));
