import assert from 'node:assert/strict';
import {parseCommand,SpeechController} from '../dist/voice.js';

// Coordinates, spoken negatives/decimals, and counts resolve without fuzzy guessing.
assert.deepEqual(parseCommand('Please place a bowling ball at minus eight sixteen.'), {type:'place',partId:'bowling',count:1,x:-8,y:16});
assert.deepEqual(parseCommand('add five balls'), {type:'place',partId:'marble',count:5});
assert.deepEqual(parseCommand('place 12 dominoes'), {type:'place',partId:'domino',count:12});
assert.deepEqual(parseCommand('add a balloon top left'), {type:'place',partId:'balloon',count:1,location:'top left'});
assert.deepEqual(parseCommand('place a ball at negative two point five ten'), {type:'place',partId:'marble',count:1,x:-2.5,y:10});

// Relative placement identifies the target part, while “it” stays selection-dependent.
assert.deepEqual(parseCommand('add a tennis ball above the ramp'), {type:'place',partId:'tennis',count:1,relative:{direction:'above',target:'ramp'}});
assert.deepEqual(parseCommand('place a ramp below it'), {type:'place',partId:'ramp',count:1,relative:{direction:'below',target:'selected'}});
assert.deepEqual(parseCommand('rotate ramp clockwise 15 degrees'), {type:'rotate',angle:-15,target:'ramp',relative:true});
assert.deepEqual(parseCommand('move selected left 2'), {type:'move',target:'selected',dx:-2,dy:0});

// Compounds, plurals, and multi-command input preserve exact named intent.
assert.deepEqual(parseCommand('add two boxing gloves top right'), {type:'place',partId:'boxing-glove',count:2,location:'top right'});
assert.deepEqual(parseCommand('place a mouse motor'), {type:'place',partId:'mouse-motor',count:1});
assert.deepEqual(parseCommand('place a ball then run'), {type:'sequence',actions:[{type:'place',partId:'marble',count:1},{type:'run'}]});
assert.deepEqual(parseCommand('place a fan and then slow motion'), {type:'sequence',actions:[{type:'place',partId:'fan',count:1},{type:'speed',value:.5}]});
assert.deepEqual(parseCommand('load demo two'),{type:'demo',id:'balloon'});
assert.deepEqual(parseCommand('connect rope'),{type:'tool',tool:'rope'});
assert.deepEqual(parseCommand('belt tool'),{type:'tool',tool:'belt'});
assert.deepEqual(parseCommand('set gravity five'),{type:'gravity',value:5});

// Invalid quantities/coordinates/unknown phrases cannot silently place other objects.
for (const text of ['add 100 dominoes','add 0 balls','add 1.5 balls','place a ball at 999 9','place a ball at 0 -1','destroy the internet','add a nuclear mouse','place a ball then teleport somewhere','place a fan and a ball','set gravity 50']) {
  assert.equal(parseCommand(text).type,'unknown',text);
}

// Unsupported environments do not throw or access a microphone at construction.
const messages=[];
const noSpeech=new SpeechController({onState:(...args)=>messages.push(args)});
assert.equal(noSpeech.supported,false); assert.equal(noSpeech.start(),false);
assert.equal(messages[0][0],'unsupported');

// Mock recognition exercises explicit startup, final-only dispatch, errors, no restart.
let instance,starts=0,stops=0;
global.window={isSecureContext:true,SpeechRecognition:class {
  constructor(){instance=this;}
  start(){starts++;this.onstart();}
  stop(){stops++;this.onend();}
  abort(){}
}};
const commands=[],transcripts=[],states=[];
const speech=new SpeechController({onCommand:t=>commands.push(t),onTranscript:(...v)=>transcripts.push(v),onState:(...v)=>states.push(v)});
assert.equal(starts,0); speech.start(); assert.equal(starts,1); assert.equal(speech.listening,true);
const interim=Object.assign([{transcript:'place a'}],{isFinal:false});
const final=Object.assign([{transcript:'place a ball'}],{isFinal:true});
instance.onresult({resultIndex:0,results:[interim]}); assert.equal(commands.length,0);
instance.onresult({resultIndex:0,results:[final]}); assert.deepEqual(commands,['place a ball']);
speech.stop(); assert.equal(stops,1); assert.equal(speech.listening,false); assert.equal(starts,1);
speech.start(); instance.onerror({error:'not-allowed'}); instance.onend();
assert.equal(states.at(-1)[0],'error'); assert.equal(starts,2); assert.equal(speech.listening,false);
speech.dispose(); delete global.window;
console.log('Voice parser and opt-in speech lifecycle checks passed (35 assertions).');
