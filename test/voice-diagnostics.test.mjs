import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { collection, filterCollection } from '../public/gallery/model.js';
import { paintingFrameAllow } from '../public/mueseum-mode/painting-links.js';

const path = 'voice-diagnostics.html';
const html = await readFile(new URL('../public/visualizations/'+path, import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

test('Voice Lab is searchable and receives microphone permission only in the active original frame', () => {
  const matches = filterCollection(collection([path]), 'microphone diagnostics', 'Tools & craft');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].title, 'Voice Lab — Microphone Diagnostics');
  assert.equal(paintingFrameAllow(path, true), 'microphone; autoplay; fullscreen');
  assert.match(paintingFrameAllow(path, false), /microphone 'none'/);
  assert.match(paintingFrameAllow(path, true, 'https://elsewhere.example/visualizations/'+path), /microphone 'none'/);
});

test('Voice Sorcerer links to standalone Voice Lab', async () => {
  const game = await readFile(new URL('../public/visualizations/voice-sorcerer.html', import.meta.url), 'utf8');
  assert.match(game, /href="\/visualizations\/voice-diagnostics.html" target="_blank" rel="noopener noreferrer"/);
});

function fixture() {
  const nodes = new Map(), events = new Map(), winEvents = new Map();
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, { textContent: '', disabled: false, value: 0, addEventListener(type, fn) { events.set(id+':'+type, fn); } });
    return nodes.get(id);
  };
  const document = { hidden: false, getElementById: node, addEventListener(type, fn) { events.set(type, fn); }, permissionsPolicy: { allowsFeature: () => true } };
  const window = { isSecureContext: true, addEventListener(type, fn) { winEvents.set(type, fn); } };
  window.self=window.top=window;
  let resolveCapture, requests=0, stops=0;
  const track={stop(){stops++},addEventListener(){}};
  const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
  const navigator={permissions:{query:async()=>({state:'prompt'})},mediaDevices:{getUserMedia(){requests++;return new Promise(resolve=>{resolveCapture=()=>resolve(stream);});}}};
  const timers=new Map();let counter=0;
  new Function('window','document','navigator','requestAnimationFrame','cancelAnimationFrame','setTimeout','clearTimeout',script)(
    window,document,navigator,()=>0,()=>{},fn=>{timers.set(++counter,fn);return counter;},id=>timers.delete(id)
  );
  return {node,events,document,window,winEvents,timers,resolve:()=>resolveCapture(),requests:()=>requests,stops:()=>stops};
}

test('no automatic capture; pending permission result is released after stop', async () => {
  const f=fixture();
  assert.equal(f.requests(),0);
  const pending=f.events.get('mic:click')();
  assert.equal(f.requests(),1);
  f.events.get('stop:click')();
  f.resolve();await pending;
  assert.equal(f.stops(),1);
  assert.equal(f.node('mic').disabled,false);
});

test('active stream is released when page is hidden or test timer expires', async () => {
  for(const action of ['hide','timeout']) {
    const f=fixture();
    const pending=f.events.get('mic:click')();
    f.resolve();await pending;
    assert.equal(f.stops(),0);
    if(action==='hide'){f.document.hidden=true;f.events.get('visibilitychange')();}
    else [...f.timers.values()][0]();
    assert.equal(f.stops(),1);
    assert.equal(f.node('stop').disabled,true);
  }
});
