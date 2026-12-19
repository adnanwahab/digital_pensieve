import assert from 'node:assert/strict';
import {createMachine} from '../dist/machine.js';
import {DEMOS} from '../dist/presets.js';
const emitted=[];
const e=await createMachine({onEvent:event=>emitted.push(event)});
const tick=n=>{for(let i=0;i<n;i++)e.step(1/120)};
const part=(id,type,x,y,extra={})=>({id,type,x,y,...extra});
const load=(parts,links=[],g=9.81)=>{emitted.length=0;e.load({version:1,title:'Behavior test',parts,links});e.setGravity(g)};
const results=[];
function test(name,run){run();results.push(name)}

test('three starter machines repeat their full chains after reset',()=>{
 for(let repeat=0;repeat<3;repeat++)for(const name of ['domino','balloon','cannon']){
  emitted.length=0;e.load(DEMOS[name]);e.setGravity(9.81);e.start();
  for(let i=0;i<120*15&&!e.goalReached;i++)e.step(1/120);
  assert.ok(e.goalReached,name);assert.ok(emitted.some(ev=>ev.type==='goal'));
  if(name==='domino')assert.equal(emitted.filter(ev=>ev.text==='A domino tipped.').length,11);
 }
});
test('load stays frozen until first start and starts only once',()=>{
 load([part('ball','marble',0,5,{vx:2})]);const before=e.actors.get('ball').state.y;
 tick(240);assert.equal(e.actors.get('ball').state.y,before);assert.equal(e.time,0);
 e.start();tick(20);const x=e.actors.get('ball').state.x;e.start();tick(20);assert.ok(e.actors.get('ball').state.x>x);
 assert.throws(()=>{e.layout.parts[0].x=9});
});
test('fan pushes and vacuum pulls real bodies',()=>{
 for(const [type,sign] of [['fan',1],['vacuum',-1]]){
  load([part('source',type,-4,5,{powered:true}),part('ball','marble',0,5)],[],0);e.start();tick(60);
  assert.ok(e.actors.get('ball').state.vx*sign>.3,`${type} velocity`);
 }
});
test('conveyor carries a resting ball across its surface',()=>{
 load([part('belt','conveyor',0,2.5,{powered:true}),part('ball','bowling',-.7,3.3)]);e.start();tick(90);
 assert.ok(e.actors.get('ball').state.x>.2);
});
test('magnet attracts metal weight but leaves baseball alone',()=>{
 load([part('magnet','magnet',0,5),part('metal','anvil',3,5),part('baseball','baseball',-3,5)],[],0);e.start();tick(60);
 assert.ok(e.actors.get('metal').state.vx<-.5);assert.ok(Math.abs(e.actors.get('baseball').state.vx)<.001);
});
test('trampoline gives falling ball an actual upward impulse',()=>{
 load([part('spring','trampoline',0,2),part('ball','baseball',0,6)]);e.start();let max=0;for(let i=0;i<180;i++){tick(1);max=Math.max(max,e.actors.get('ball').state.vy)}
 assert.ok(max>8);assert.ok(emitted.some(x=>x.text.includes('Trampoline bounced')));
});
test('pinball bumper reverses a ball approaching from the left',()=>{
 load([part('bumper','bumper',0,5),part('ball','marble',-3,5,{vx:5})],[],0);e.start();tick(100);
 assert.ok(e.actors.get('ball').state.vx<0);
});
test('light activates solar panel, magnifier, and linked machinery',()=>{
 load([part('light','flashlight',-5,5,{powered:true}),part('solar','solar-panel',-1,5),part('magnifier','magnifier',2,5),part('fan','fan',4,9)], [{id:'power',type:'belt',a:'solar',b:'fan'}],0);e.start();tick(90);
 assert.ok(e.actors.get('solar').powered);assert.ok(e.actors.get('magnifier').powered);assert.ok(e.actors.get('fan').powered);
});
test('candle ignites dynamite; explosion pushes cargo and breaks nearby wall',()=>{
 load([part('candle','candle',0,5),part('dynamite','dynamite',1,5.5),part('crate','crate',3,5.5),part('wall','wall',1,7.5)],[],0);e.start();tick(90);
 assert.ok(e.actors.get('dynamite').hidden);assert.ok(e.actors.get('wall').hidden);assert.ok(e.actors.get('crate').state.vx>1);assert.ok(emitted.some(x=>x.type==='explosion'));
});
test('scissors remove a live physical rope',()=>{
 load([part('anchor','hook',-2,5),part('ball','marble',2,5),part('scissors','scissors',0,5)], [{id:'rope',type:'rope',a:'anchor',b:'ball'}],0);
 assert.equal(e.world.constraintCount,1);e.activate('scissors');assert.equal(e.world.constraintCount,0);assert.equal(e.links[0].cut,true);
});
test('sharp tack pops balloon and releases its tether',()=>{
 load([part('anchor','hook',-2,5),part('balloon','balloon',0,5),part('tack','tack',0,6)], [{id:'rope',type:'rope',a:'anchor',b:'balloon',length:4}]);e.start();tick(240);
 assert.ok(e.actors.get('balloon').hidden);assert.ok(e.links[0].cut);assert.ok(emitted.some(x=>x.type==='pop'));
});
test('rocket ignition applies upward thrust',()=>{
 load([part('rocket','rocket',0,3)]);e.start();e.activate('rocket');tick(120);assert.ok(e.actors.get('rocket').state.y>8);
});
test('bellows, glove, and spring box physically launch nearby cargo',()=>{
 for(const type of ['bellows','boxing-glove','jack-in-box']){
  const upward=type==='jack-in-box';
  load([part('source',type,0,5),part('ball','marble',upward?0:2,upward?7:5)],[],0);e.start();e.activate('source');tick(1);
  assert.ok((upward?e.actors.get('ball').state.vy:e.actors.get('ball').state.vx)>7,type);
 }
});
test('power-on is idempotent and power-off cancels a downstream chain',()=>{
 load([part('motor','motor',0,5),part('fan','fan',3,5),part('lamp','lightbulb',6,5)], [{id:'one',type:'belt',a:'motor',b:'fan'},{id:'two',type:'belt',a:'fan',b:'lamp'}],0);e.start();
 e.setPower('motor',true);e.setPower('motor',true);assert.equal(e.actors.get('motor').powered,true);tick(60);assert.equal(e.actors.get('lamp').powered,true);
 e.setPower('motor',false);assert.equal(e.actors.get('fan').powered,false);assert.equal(e.actors.get('lamp').powered,false);tick(60);assert.equal(e.actors.get('lamp').powered,false);
 e.setPower('motor',true);e.setPower('motor',false);tick(60);assert.equal(e.actors.get('fan').powered,false);
});
test('goal basket recognizes a ball arriving inside',()=>{
 load([part('goal','goal',0,3),part('ball','marble',0,7)]);e.start();tick(240);assert.equal(e.goalReached,true);
});
test('all events and surviving physics states contain finite coordinates',()=>{
 e.load(DEMOS.domino);e.start();tick(2400);
 for(const a of e.actors.values())for(const k of ['x','y','angle','vx','vy','angular','speed'])assert.ok(Number.isFinite(a.state[k]),`${a.id} ${k}`);
 for(const event of emitted)assert.ok(Number.isFinite(event.x)&&Number.isFinite(event.y));
 assert.ok(e.world.bodyCount<=250);
});
e.dispose();
console.log(JSON.stringify({passed:results.length,tests:results},null,2));
