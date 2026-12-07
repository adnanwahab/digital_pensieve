const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const path=require('node:path');
const base=path.join(__dirname,'..');
const context={console,window:{}};
vm.createContext(context);
const ids=['warrior','paladin','hunter','rogue','priest','shaman','mage','warlock','druid','deathknight'];
const heroes=['Brann','Sol','Rowan','Shade','Lyra','Storm','Ember','Vex','Moss','Frost'];
if(fs.existsSync(path.join(base,'src/classes.js')))vm.runInContext(fs.readFileSync(path.join(base,'src/classes.js'),'utf8'),context);
else context.window.WG={CLASSES:ids.map((id,index)=>({id,name:id==='deathknight'?'Death Knight':id[0].toUpperCase()+id.slice(1),hero:heroes[index],spells:Array.from({length:10},(_,n)=>({name:n===0 ? {warrior:'Charge',mage:'Blizzard',priest:'Flash Heal'}[id] || 'Strike' : id+' ability '+n,id:id+n,target:id==='priest'?'ally':'enemy',kind:id==='priest'?'heal':'damage'}))}))};
vm.runInContext(fs.readFileSync(path.join(base,'src/voice.js'),'utf8'),context);
const WG=context.window.WG;
let calls=[],selection=['a0'];
const game={units:[],flags:[{team:0,carrier:null},{team:1,carrier:null}],mode:'ready',autoSpells:true,
  start(){this.mode='running';calls.push(['start']);},
  togglePause(){this.mode=this.mode==='paused'?'running':'paused';calls.push(['pause']);},
  reset(){this.mode='ready';calls.push(['reset']);},
  setOrder(ids,order,details){calls.push(['order',Array.from(ids),order,details]);return {ok:true};},
  cast(id,index,target){calls.push(['cast',id,index,target]);return {ok:true,message:'Cast accepted.'};}
};
for(let team=0;team<2;team++)for(let i=0;i<10;i++)game.units.push({id:(team?'b':'a')+i,team,classIndex:i,classId:ids[i],name:heroes[i],alive:true,hp:100,maxHp:100,x:team?10:-10,z:i,cooldowns:Array(10).fill(0)});
const feedback=[],states=[],transcripts=[];
const voice=new WG.VoiceController({game,getSelection:()=>selection,onSelect:ids=>selection=Array.from(ids),onFeedback:(message,ok)=>feedback.push({message,ok}),onState:state=>states.push(state),onTranscript:text=>transcripts.push(text)});
function run(text,ok=true){calls=[];const result=voice.execute(text);assert.equal(result.ok,ok,text+': '+result.message);return {result,call:calls[calls.length-1],calls};}
assert.equal(voice.supported,false);
assert.equal(states[0].state,'unsupported');
assert.equal(run('start match').call[0],'start');
assert.equal(game.mode,'running');
assert.equal(run('Everyone capture the flag').call[1].length,10);
assert.equal(run('Everyone capture the flag').call[2],'capture');
assert.equal(run('Tanks defend').call[1].length,3);
assert.equal(run('Healers defend our base').call[1].length,4);
assert.equal(run('Rogue go north').call[3].z,-18);
assert.equal(run('rogue move to south lane').call[3].z,18);
assert.equal(run('select death knight').result.units[0],'a9');
assert.equal(run('select Warlock').result.units[0],'a7');
assert.equal(run('member ten defend').call[1][0],'a9');
assert.equal(run('four capture the flag').call[1][0],'a3');
assert.equal(run('Mage cast Blizzard').call[1],'a6');
assert.equal(run('Mage cast Blizzard').call[0],'cast');
assert.equal(run('Blizzard').call[1],'a6');
assert.equal(run('Warrior Charge').call[1],'a0');
assert.equal(run('Priest heal Warrior').call[3],'a0');
assert.equal(run('Mage cast Blizzard on enemy Priest').call[3],'b4');
run('Mage cast totally invented spell',false);
run('warlock attack banana',false);
run('Everyone attack enemy flag carrier',false);
game.flags[0].carrier='b3';
assert.equal(run('Everyone attack enemy flag carrier').call[3].targetId,'b3');
game.flags[1].carrier='a2';
assert.equal(run('Priest heal our flag carrier').call[3],'a2');
assert.equal(run('Everyone attack').call[2],'attack');
assert.equal(run('selected retreat').call[2],'retreat');
assert.equal(run('warrior hold position').call[2],'hold');
assert.equal(run('warrior cast spell one').call[2],0);
run('mage cast frostbolt on our warrior',false);
run('Warrior Shield Wall on Priest',false);
run('Warrior Shield Wall on our flag carrier',false);
assert.equal(run('Paladin cast Divine Shield').call[1],'a1');
assert.equal(run('Frost Nova').call[1],'a6');
run('pause');assert.equal(game.mode,'paused');
run('resume');assert.equal(game.mode,'running');
run('auto spells off');assert.equal(game.autoSpells,false);
run('auto spells on');assert.equal(game.autoSpells,true);
run('reset',false);assert.equal(game.mode,'running');
run('restart match');assert.equal(game.mode,'ready');
run('pause',false);
run('a wizard from another dimension attacks',false);
assert.equal(voice.start().ok,false);
for(const [classIndex,cls] of WG.CLASSES.entries()) {
  for(const [spellIndex,spell] of cls.spells.entries()) {
    const {call}=run(cls.name+' cast '+spell.name);
    assert.equal(call[0],'cast',spell.name);
    assert.equal(call[1],'a'+classIndex,spell.name+' caster');
    assert.equal(call[2],spellIndex,spell.name+' slot');
  }
}
run('Warrior attack ally',false);
run('Warrior Charge north',false);

// Recognition lifecycle: final results execute once, interim results never execute,
// and permission denial never triggers a hidden retry.
let instance,startCount=0;
class MockRecognition {
  constructor(){instance=this;}
  start(){startCount++;}
  abort(){if(this.onend)this.onend();}
}
context.window.SpeechRecognition=MockRecognition;
const live=new WG.VoiceController({game,getSelection:()=>selection,onSelect:ids=>selection=Array.from(ids),onFeedback:(message,ok)=>feedback.push({message,ok}),onState:state=>states.push(state),onTranscript:text=>transcripts.push(text)});
assert.equal(live.start().ok,true);assert.equal(live.starting,true);
instance.onstart();assert.equal(live.listening,true);
calls=[];
const interim=[{transcript:'Everyone capture the flag'}];interim.isFinal=false;
instance.onresult({resultIndex:0,results:[interim]});assert.equal(calls.length,0);
const final=[{transcript:'Everyone capture the flag'}];final.isFinal=true;
instance.onresult({resultIndex:0,results:[final]});assert.equal(calls.length,1);
instance.onresult({resultIndex:0,results:[final]});assert.equal(calls.length,1);
const uncertain=[{transcript:'restart match',confidence:0.2}];uncertain.isFinal=true;
instance.onresult({resultIndex:1,results:[final,uncertain]});assert.equal(calls.length,1);
instance.onerror({error:'not-allowed'});instance.onend();
assert.equal(live.state,'error');assert.equal(live.listening,false);assert.equal(startCount,1);
live.start();assert.equal(startCount,2);instance.onstart();live.stop();assert.equal(live.state,'idle');assert.equal(live.listening,false);
live.dispose();assert.equal(live.start().ok,false);
// Integrate documented commands with the actual simulation when it is available.
if(fs.existsSync(path.join(base,'src/engine.js'))) {
  vm.runInContext(fs.readFileSync(path.join(base,'src/engine.js'),'utf8'),context);
  const battle=new WG.Game({seed:7});
  let chosen=['a0'];
  const commander=new WG.VoiceController({game:battle,getSelection:()=>chosen,onSelect:ids=>chosen=Array.from(ids)});
  const ask=text=>{const r=commander.execute(text);assert.equal(r.ok,true,text+': '+r.message);return r;};
  ask('Everyone capture the flag');assert.ok(battle.units.filter(u=>u.team===0).every(u=>u.order==='capture'));
  ask('Healers defend');assert.ok(['a1','a4','a5','a8'].every(id=>battle.getUnit(id).order==='defend'));
  ask('Everyone attack');assert.ok(battle.units.filter(u=>u.team===0).every(u=>u.order==='attack'));
  ask('Rogue go north');assert.equal(battle.getUnit('a3').goal.z,-18);
  ask('Select druid');assert.equal(chosen[0],'a8');
  const paladin=battle.getUnit('a1');paladin.targetId='b4';
  ask('Paladin cast Divine Shield');assert.ok(paladin.statuses.some(s=>s.kind==='shield'));assert.equal(battle.getUnit('b4').statuses.length,0);
  const warrior=battle.getUnit('a0'),priest=battle.getUnit('a4');
  warrior.hp=100;priest.x=warrior.x;priest.z=warrior.z;priest.targetId='b4';
  ask('Priest heal warrior');assert.ok(warrior.hp>100);assert.equal(priest.hp,priest.maxHp);
  battle.flags[0].carrier='b3';battle.flags[0].state='carried';
  ask('Everyone attack enemy flag carrier');assert.ok(battle.units.filter(u=>u.team===0).every(u=>u.targetId==='b3'));
  const rogue=battle.getUnit('b3');rogue.x=warrior.x+9;rogue.z=warrior.z;
  ask('Warrior charge');assert.ok(rogue.hp<rogue.maxHp);assert.ok(rogue.statuses.some(s=>s.kind==='stun'));
  const mage=battle.getUnit('a6');mage.x=0;mage.z=0;battle.getUnit('b4').x=8;battle.getUnit('b4').z=0;mage.targetId='b4';
  ask('Mage cast Blizzard');assert.ok(battle.getUnit('b4').hp<battle.getUnit('b4').maxHp);
  ask('Everyone retreat');assert.ok(battle.units.filter(u=>u.team===0).every(u=>u.order==='retreat'));
  const snapshot=JSON.stringify({units:battle.units,flags:battle.flags});
  assert.equal(commander.execute('throw a banana at the moon').ok,false);
  assert.equal(JSON.stringify({units:battle.units,flags:battle.flags}),snapshot);
}
// Arathi names target bases, not arbitrary enemies; switching is explicit and safe.
{
 const battle=new WG.Game({seed:42,battleground:'arathi'});let chosen=['a0'];
 const commander=new WG.VoiceController({game:battle,getSelection:()=>chosen,onSelect:ids=>chosen=Array.from(ids)});
 const ask=text=>{const r=commander.execute(text);assert.equal(r.ok,true,text+': '+r.message);return r;};
 ask('Everyone attack Blacksmith');assert.ok(battle.units.filter(u=>u.team===0).every(u=>u.order==='attack'&&u.baseId==='blacksmith'&&u.baseOrdered));
 ask('Rogue capture Gold Mine');assert.equal(battle.getUnit('a3').baseId,'gold-mine');
 ask('Tanks defend Stables');assert.ok(['a0','a1','a9'].every(id=>battle.getUnit(id).baseId==='stables'&&battle.getUnit(id).order==='defend'));
 ask('Hunter defend Farm');assert.equal(battle.getUnit('a2').baseId,'farm');
 ask('Druid move to Lumber Mill');assert.equal(battle.getUnit('a8').baseId,'lumber-mill');
 ask('Mage cast Blizzard at Blacksmith');assert.equal(battle.getUnit('a6').queuedCast.target.x,0);assert.equal(battle.getUnit('a6').queuedCast.target.z,0);
 assert.equal(commander.execute('Everyone capture the flag').ok,false);
 ask('Warsong Gulch');assert.equal(battle.battleground,'warsong');assert.equal(battle.bases.length,0);
 ask('Arathi Basin');assert.equal(battle.battleground,'arathi');assert.equal(battle.bases.length,5);
 ask('start match');const before=JSON.stringify(battle.units);assert.equal(commander.execute('Warsong Gulch').ok,false);assert.equal(battle.battleground,'arathi');assert.equal(JSON.stringify(battle.units),before);
}
console.log('Voice parser: all 100 spells, both battleground command sets, target validation, and recognition lifecycle passed.');
