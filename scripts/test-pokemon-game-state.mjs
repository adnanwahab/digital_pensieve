/** Run the real app state machine in a minimal DOM, with deterministic time.
 * Does not emulate rendering, audio, microphone permissions, or browser dialog tasks.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { POKEMON, TYPE_COLORS } from '../public/kanto-voice/data/pokemon.js';
import { normalizeSpeech, matchPokemon, parseCommand } from '../public/kanto-voice/voice.js';

class Element {
  constructor(tagName='div'){
    this.tagName=tagName.toUpperCase();this.children=[];this.attributes={};this.dataset={};this.listeners={};this.hidden=false;this.open=false;this.disabled=false;this.value='';this._text='';
    this.style={setProperty(name,value){this[name]=value;}};
    this.classes=new Set();this.classList={toggle:(name,force)=>{const on=force??!this.classes.has(name);on?this.classes.add(name):this.classes.delete(name);return on;},add:name=>this.classes.add(name),remove:name=>this.classes.delete(name),contains:name=>this.classes.has(name)};
  }
  set textContent(value){this._text=String(value);this.children=[];}
  get textContent(){return this._text+this.children.map(c=>c.textContent||'').join('');}
  setAttribute(name,value){this.attributes[name]=String(value);}
  getAttribute(name){return this.attributes[name]??null;}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this._text='';this.children=[...children];}
  addEventListener(name,callback){(this.listeners[name]??=[]).push(callback);}
  dispatch(name,event={}){return Promise.all((this.listeners[name]||[]).map(f=>f({target:this,...event})));}
  close(){if(!this.open)return;this.open=false;dialogTasks.push(()=>this.dispatch('close'));}
  showModal(){this.open=true;}
  focus(){}
  closest(){return this;}
  querySelector(){return new Element();}
  getBoundingClientRect(){return {left:0,top:0,right:800,bottom:600};}
}
const nodes=new Map();
function element(id){if(!nodes.has(id))nodes.set(id,new Element(id.endsWith('dialog')?'dialog':'div'));return nodes.get(id);}
for(const id of ['help-dialog','results-dialog','evolution-dialog'])element(id);
const dialogTasks=[];
const intervals=[];
const local=new Map();
let clock=1000;
let timerId=0;
const document={
  hidden:false,
  documentElement:new Element('html'),
  getElementById:element,
  createElement:tag=>new Element(tag),
  createTextNode:text=>({textContent:String(text)}),
  createDocumentFragment:()=>new Element('fragment'),
  querySelector:selector=>selector==='dialog[open]'?[...nodes.values()].find(el=>el.open)||null:element(selector),
  querySelectorAll:selector=>selector==='dialog'?[...nodes.values()].filter(el=>el.tagName==='DIALOG'):[],
  addEventListener(){}
};
class VoiceController {supported=true;active=false;constructor(options){this.options=options;}async start(){this.active=true;}stop(){this.active=false;}}
class OpenAIVoiceController extends VoiceController {
  recording=false;
  setConfig(config){this.config=config;}
  async start(){this.active=true;this.recording=true;}
  async finish(){this.active=false;this.recording=false;}
  stop(){super.stop();this.recording=false;}
}
const context=vm.createContext({
  POKEMON,TYPE_COLORS,normalizeSpeech,matchPokemon,parseCommand,VoiceController,OpenAIVoiceController,
  document,console,AbortController,innerWidth:1280,matchMedia:()=>({matches:false}),
  localStorage:{getItem:key=>local.get(key)||null,setItem:(key,value)=>local.set(key,value)},
  performance:{now:()=>clock},
  fetch:async()=>({ok:true,json:async()=>({configured:false,enabled:false,available:false})}),
  setTimeout:()=>++timerId,clearTimeout(){},setInterval:fn=>{intervals.push(fn);return ++timerId;},
  addEventListener(){},
});
context.window=context;
let source=fs.readFileSync(fileURLToPath(new URL('../public/kanto-voice/app.js',import.meta.url)),'utf8');
source=source.replace(/^import .*;\s*$/gm,'').replace(/^initEngine\(\);\s*$/m,'');
source+='\nglobalThis.__test={state,get run(){return run;},startChallenge,resolveRound,guess,hint,nextRound,explore,pauseRun,resumeRun,beginRound,handleCommand};';
vm.runInContext(source,context,{filename:'app.js'});
const app=context.__test;
const engineEvents=[];
const engine={setPaused:v=>engineEvents.push(['paused',v]),setHidden:v=>engineEvents.push(['hidden',v]),setPokemon:async(p,options)=>engineEvents.push(['pokemon',p.id,options.hidden]),attack:type=>engineEvents.push(['attack',type]),setQuality(){},getStats(){return {renderer:'test'};}};
app.state.engine=engine;app.state.engineReady=true;
const check=(label,fn)=>{fn();console.log(`PASS ${label}`);};
const tick=ms=>{clock+=ms;for(const interval of intervals)interval();};
async function flushDialogs(){while(dialogTasks.length)await dialogTasks.shift()();}
function correct(){app.guess(app.run.rounds[app.run.index]);}

await app.startChallenge();
check('unique ten-round roster and initial hidden identity',()=>{
  assert.equal(app.run.rounds.length,10);assert.equal(new Set(app.run.rounds.map(p=>p.id)).size,10);
  assert.equal(app.state.mode,'challenge');assert.equal(app.run.loading,false);
  assert.equal(element('pokemon-name').textContent,'Who’s that Pokémon?');
  assert.equal(element('dex-number').textContent,'MYSTERY ENCOUNTER · ???');
  assert.equal(element('particle-canvas').getAttribute('aria-label'),'A mystery Pokémon silhouette made of particles');
  assert.equal(engineEvents.findLast(e=>e[0]==='hidden')[1],true);
});
const target=app.run.rounds[0];
const wrong=POKEMON.find(p=>p.id!==target.id);
app.guess(wrong);
check('wrong recognized name does not resolve or collect',()=>{assert.equal(app.run.resolved,false);assert.equal(app.run.wrong,1);assert.equal(app.run.score,0);assert.equal(app.state.collected.size,0);});
app.hint();tick(2000);correct();
const expected=700-24-120-50;
check('correct guess scores elapsed time, hint and wrong penalties once',()=>{
  assert.equal(app.run.score,expected);assert.equal(app.run.results[0].points,expected);assert.equal(app.run.resolved,true);assert.equal(app.state.collected.size,1);assert(app.state.collected.has(target.id));
  assert.equal(engineEvents.findLast(e=>e[0]==='hidden')[1],false);assert(element('pokemon-name').textContent.startsWith(target.name));
  correct();app.resolveRound(true);assert.equal(app.run.score,expected);assert.equal(app.state.collected.size,1);assert.equal(app.run.results.length,1);
  assert.deepEqual(JSON.parse(local.get('kanto-voice-v1')).collected,[target.id]);
});
await app.nextRound();
check('next round resets hints, wrong count and hidden identity',()=>{assert.equal(app.run.index,1);assert.equal(app.run.hints,0);assert.equal(app.run.wrong,0);assert.equal(app.run.resolved,false);assert.equal(element('pokemon-name').textContent,'Who’s that Pokémon?');});
const started=app.run.started;const deadline=app.run.deadline;
tick(1000);app.pauseRun('help');tick(10000);app.pauseRun('visibility');tick(5000);app.resumeRun('help');tick(5000);
check('overlapping help and visibility pauses keep round unresolved',()=>{assert.equal(app.run.resolved,false);assert.equal(app.run.pauses.size,1);assert.equal(element('round-timer').textContent,'Paused');});
app.resumeRun('visibility');
check('pause duration excluded from deadline and elapsed scoring',()=>{assert.equal(app.run.started,started+20000);assert.equal(app.run.deadline,deadline+20000);assert.equal(app.run.pauses.size,0);});
tick(1000);correct();
check('post-pause score includes only active time and streak bonus',()=>{assert.equal(app.run.results[1].points,700-24+30);});

let releaseLoad;
engine.setPokemon=()=>new Promise(resolve=>{releaseLoad=resolve;});
const loadingRound=app.nextRound();
assert.equal(app.run.loading,true);
await app.handleCommand('skip');app.resolveRound(false,'Encounter skipped.');app.guess(app.run.rounds[app.run.index]);app.hint();
check('skip, guess and hint ignored while shape loads',()=>{assert.equal(app.run.index,2);assert.equal(app.run.resolved,false);assert.equal(app.run.results.length,2);assert.equal(app.run.hints,0);});
releaseLoad(true);await loadingRound;engine.setPokemon=async(p,options)=>engineEvents.push(['pokemon',p.id,options.hidden]);
correct();
for(let i=3;i<10;i++){await app.nextRound();tick(1000);correct();}
const finalScore=app.run.score;
await app.nextRound();
check('ten-round completion opens results and persists best',()=>{
  assert.equal(app.run.active,false);assert.equal(app.run.results.length,10);assert(app.run.results.every(r=>r.correct));
  assert.equal(element('results-dialog').open,true);assert.equal(app.state.best,finalScore);assert.equal(JSON.parse(local.get('kanto-voice-v1')).best,finalScore);assert.equal(app.state.collected.size,10);
  assert(element('results-summary').textContent.startsWith('10 of 10 identified'));
});
await app.startChallenge(true);await flushDialogs();
check('replay starts fresh and keeps collection and best',()=>{assert.equal(app.run.active,true);assert.equal(app.run.index,0);assert.equal(app.run.score,0);assert.equal(app.run.results.length,0);assert.equal(app.run.hints,0);assert.equal(app.run.streak,0);assert.equal(element('results-dialog').open,false);assert.equal(app.state.best,finalScore);assert.equal(app.state.collected.size,10);assert.equal(app.state.mode,'challenge');});
const abandonedRun=app.run;
await app.explore();await flushDialogs();
check('explore clears active run and reveals current Pokémon',()=>{assert.equal(app.run,null);assert.equal(abandonedRun.active,false);assert.equal(app.state.mode,'explore');assert.equal(element('dex-panel').hidden,false);assert.equal(element('challenge-panel').hidden,true);assert.equal(element('round-banner').hidden,true);assert.equal(engineEvents.findLast(e=>e[0]==='hidden')[1],false);});
console.log('11 state-machine checks passed. Boundaries: DOM layout/accessibility tree, real dialog scheduling, graphics, microphone, permissions and browser storage policy are not exercised.');
