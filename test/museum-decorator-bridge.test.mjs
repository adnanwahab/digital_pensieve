import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { normalizeMuseumState, MUSEUM_THEMES, installMuseumDecoratorBridge } from '../public/mueseum-mode/decorator-bridge.js';
import { paintingFrameAllow, ACTIVE_PAINTING_ALLOW, PASSIVE_PAINTING_ALLOW } from '../public/mueseum-mode/painting-links.js';

function harness() {
  const messages = [], handlers = new Map(), applications = [];
  const parent = { postMessage(message, origin) { messages.push({ message, origin }); } };
  const host = { parent, location: { origin: 'https://museum.example' },
    addEventListener(type, handler) { handlers.set(type, handler); },
    removeEventListener(type, handler) { if (handlers.get(type) === handler) handlers.delete(type); },
  };
  let selected = 'first.html';
  const bridge = installMuseumDecoratorBridge({ host,
    applyState(state, palette) { applications.push({ state, palette }); },
    selectPainting(painting) { if (!['first.html', 'second.html'].includes(painting)) return false; selected = painting; return true; },
    getSelection: () => selected,
  });
  const send = (action, overrides = {}) => handlers.get('message')?.({ source: parent, origin: host.location.origin,
    data: { type: 'pensieve:decorator', requestId: 'test', action }, ...overrides });
  return { host, parent, messages, handlers, applications, send, bridge, result: () => messages.at(-1).message };
}

test('museum appearance normalizes safe colors, clamps ranges, and replaces omitted fields', () => {
  const initial = normalizeMuseumState({ theme: 'forest', wallColor: '#0f8', floorColor: 'ivory', lightIntensity: 100, frameScale: .1 });
  assert.equal(initial.wallColor, '#00ff88');
  assert.equal(initial.floorColor, 'ivory');
  assert.equal(initial.lightIntensity, 3);
  assert.equal(initial.frameScale, .6);
  const reset = normalizeMuseumState({ theme: 'warm' });
  assert.equal(reset.wallColor, MUSEUM_THEMES.warm.wall);
  assert.equal(reset.floorColor, MUSEUM_THEMES.warm.floor);
  assert.equal(reset.lightIntensity, 1);
  assert.equal(reset.frameScale, 1);
  assert.equal(normalizeMuseumState({wallColor:'Midnight Blue'}).wallColor, 'midnightblue');
  assert.equal(normalizeMuseumState({floorColor:'light-grey'}).floorColor, 'lightgrey');
  assert.equal(normalizeMuseumState({wallColor:'rebecca purple'}).wallColor, 'rebeccapurple');
  for (const value of [{ theme: '__proto__' }, { theme: 'constructor' }, { wallColor: 'url(https://outside.example)' },
    { floorColor: '#123456; color:red' }, { lightIntensity: NaN }, { lightIntensity: '2' }, { frameScale: Infinity }, []]) {
    assert.throws(() => normalizeMuseumState(value));
  }
});

test('museum daylight controls reclaim their palette after the default or custom voice theme', async () => {
  const source = await readFile(new URL('../public/mueseum-mode/index.html', import.meta.url), 'utf8');
  const fn = source.match(/function setMode\(k, keepAppearance = false\)\{[\s\S]*?(?=    bMoon\.addEventListener)/)?.[0];
  assert(fn);
  const context = vm.createContext({modeKey:'moon',museumAppearance:{sky:'custom',background:'custom'},
    bMoon:{setAttribute(){}},bSun:{setAttribute(){}}});
  vm.runInContext(fn + ';globalThis.change = setMode;', context);
  context.change('moon',true);
  assert.equal(context.museumAppearance.sky,'custom');
  context.change('sun');
  assert.equal(context.modeKey,'sun');
  assert.equal(context.museumAppearance.sky,null);
  assert.equal(context.museumAppearance.background,null);
});

test('only same-origin parent messages can apply appearance, select paintings, or read state', () => {
  const h = harness();
  assert.equal(h.result().type, 'pensieve:decorator:ready');
  const count = h.messages.length;
  h.send({ type: 'apply', state: { theme: 'warm' } }, { origin: 'https://outside.example' });
  h.send({ type: 'apply', state: { theme: 'warm' } }, { source: {} });
  assert.equal(h.messages.length, count);
  assert.equal(h.applications.length, 0);
  h.send({ type: 'apply', state: { theme: 'warm', frameScale: 1.4 } });
  assert.equal(h.result().ok, true);
  assert.equal(h.applications.length, 1);
  assert.equal(h.applications[0].palette, MUSEUM_THEMES.warm);
  assert.equal(h.result().state.frameScale, 1.4);
  h.send({ type: 'apply', state: { wallColor: 'blue' } });
  assert.equal(h.result().state.theme, 'dark');
  assert.equal(h.result().state.frameScale, 1);
  h.send({ type: 'select', painting: 'second.html' });
  assert.equal(h.result().painting, 'second.html');
  h.send({ type: 'select', painting: 'https://outside.example/page.html' });
  assert.equal(h.result().ok, false);
  assert.match(h.result().error, /catalog/);
  h.send({ type: 'getState' });
  assert.equal(h.result().painting, 'second.html');
  h.send({ type: 'reset' });
  assert.deepEqual(h.result().state, normalizeMuseumState());
  for (const item of h.messages) assert.equal(item.origin, h.host.location.origin);
  h.bridge.notifySelection('first.html');
  assert.deepEqual(h.result(), { type: 'pensieve:decorator:selection', painting: 'first.html' });
  h.bridge.dispose();
  assert.equal(h.handlers.size, 0);
});

test('invalid commands are acknowledged as failures and never partially applied', () => {
  const h = harness();
  for (const action of [null, { type: 'eval', code: 'anything' }, { type: 'apply', state: { wallColor: '#123456', frameScale: 'huge' } }]) {
    h.send(action);
    assert.equal(h.result().ok, false);
    assert.equal(h.result().requestId, 'test');
    assert.equal(h.applications.length, 0);
  }
  h.send({ type: 'getState' });
  assert.deepEqual(h.result().state, normalizeMuseumState());
});

test('a standalone museum and an opaque-origin page install no parent bridge', () => {
  const host = { location: { origin: 'https://museum.example' }, addEventListener() { throw new Error('Unexpected listener'); } };
  host.parent = host;
  const bridge = installMuseumDecoratorBridge({ host });
  bridge.notifySelection('first.html'); bridge.dispose();
  host.parent = {}; host.location.origin = 'null';
  installMuseumDecoratorBridge({ host }).notifySelection('first.html');
});

test('active canonical paintings accept reload queries while remote, fork and passive frames remain denied', () => {
  const base = 'https://museum.example';
  for (const file of ['new-voice-game.html', 'nested/a painting #1.html']) {
    const path = '/visualizations/' + file.split('/').map(encodeURIComponent).join('/');
    for (const src of [path, base + path, path + '?decoratorReload=123']) {
      assert.equal(paintingFrameAllow(file, true, src, base), ACTIVE_PAINTING_ALLOW);
      assert.equal(paintingFrameAllow(file, false, src, base), PASSIVE_PAINTING_ALLOW);
    }
    for (const src of ['https://outside.example' + path, '//outside.example' + path, '/edits/one/file', path + '?fork=one',
      'https://visitor:password@museum.example' + path, 'http://museum.example' + path, 'about:blank']) {
      assert.equal(paintingFrameAllow(file, true, src, base), PASSIVE_PAINTING_ALLOW, src);
    }
  }
});

test('live scene patches reuse frame objects, preserve frame documents and reset noncumulatively', async () => {
  const source = await readFile(new URL('../public/mueseum-mode/index.html', import.meta.url), 'utf8');
  const fn = source.match(/function applyMuseumAppearance\(state, palette\) \{[\s\S]*?(?=    const decoratorBridge)/)?.[0];
  assert(fn, 'The museum must bind display state to its existing scene objects.');
  class Color {
    constructor(value) { this.value = value; }
    set(value) { this.value = value; return this; }
    copy(other) { this.value = other.value; return this; }
    multiply(other) { this.tint = other.value; return this; }
  }
  const vector = () => ({ set(...values) { this.values = values; } });
  const iframe = {};
  Object.defineProperty(iframe, 'src', { set() { throw new Error('Appearance changes must not reload paintings.'); } });
  const f = { surround: { scale: vector() }, object: { scale: vector() }, plaque: { position: {} },
    entry: { radius: 10, iframe }, baseScale: .24, baseWidth: 240, baseHeight: 144, baseBorder: 12, baseRadius: 140 };
  const exhibit = { frame: f, forkBadge: { mesh: { position: {} } } };
  const uniform = { value: .4 };
  const context = vm.createContext({ T: { Color }, exhibits: [exhibit],
    wallMat:{color:new Color()}, wingWallMat:{color:new Color()}, floorMat:{color:new Color()}, stoneMat:{color:new Color()},
    ceilMat:{color:new Color()}, pilMat:{color:new Color()}, scene:{fog:{color:new Color()}},
    baseStoneColor:new Color('#3b4046'), museumAppearance:{intensity:1},
    cur:{sky:new Color(), bg:new Color(), shaft:new Color()},
    modes:{moon:{skyI:.95,hemi:.3,shaftS:.055,exp:1.1,dim:.14},sun:{skyI:3,hemi:.55,shaftS:.085,exp:.92,dim:0}},
    appearanceStrengths:new Map([[uniform,.4]]), document:{documentElement:{dataset:{}}}, setMode() {},
  });
  vm.runInContext(fn + '\n;globalThis.apply = applyMuseumAppearance;', context);
  context.apply(normalizeMuseumState({theme:'warm',lightIntensity:2,frameScale:1.5}), MUSEUM_THEMES.warm);
  assert.equal(context.wallMat.color.value, MUSEUM_THEMES.warm.wall);
  assert.equal(context.museumAppearance.intensity, 2);
  assert.equal(uniform.value, .8);
  assert.deepEqual(f.surround.scale.values, [1.5,1.5,1]);
  assert.deepEqual(f.object.scale.values, [.36,.36,.24]);
  assert.equal(f.entry.radius, 210);
  assert.equal(f.entry.iframe, iframe);
  context.apply(normalizeMuseumState(), MUSEUM_THEMES.dark);
  assert.equal(context.wallMat.color.value, MUSEUM_THEMES.dark.wall);
  assert.equal(context.museumAppearance.intensity, 1);
  assert.equal(uniform.value, .4);
  assert.deepEqual(f.object.scale.values, [.24,.24,.24]);
  assert.equal(f.entry.radius, 140);
  assert.equal(f.entry.iframe, iframe);
});

async function startupHarness({ parentOrigin = 'https://museum.example', standalone = false } = {}) {
  const source = await readFile(new URL('../public/mueseum-mode/index.html', import.meta.url), 'utf8');
  const script = source.match(/<script id="museum-startup-status">([\s\S]*?)<\/script>/)?.[1];
  assert(script, 'Startup status must be installed before module imports.');
  const messages = [], handlers = new Map();
  const location = { origin:'https://museum.example', pathname:'/mueseum-mode/', href:'https://museum.example/mueseum-mode/?decorator=1' };
  const panel = { hidden:true }, text = { textContent:'' }, dataset = {};
  const parent = { location:{origin:parentOrigin}, postMessage(data, origin) { messages.push({data,origin}); } };
  const host = { location };
  host.parent = standalone ? host : parent;
  const context = vm.createContext({ window:host, location, URL,
    document:{documentElement:{dataset}, getElementById:id=>id === 'err' ? panel : id === 'errMsg' ? text : null},
    addEventListener(type, handler) { handlers.set(type,handler); },
  });
  vm.runInContext(script,context);
  return {host,parent,messages,handlers,panel,text,dataset,source};
}

test('a WebGL startup failure notifies the studio and is replayed to a late readiness ping', async () => {
  const h = await startupHarness();
  h.host.__museumStartup.begin();
  h.host.__museumStartup.unavailable('webgl', 'WebGL is unavailable in this browser.');
  assert.equal(h.messages.length,1);
  assert.equal(h.messages[0].data.type,'pensieve:decorator:unavailable');
  assert.equal(h.messages[0].data.reason,'webgl');
  assert.equal(h.messages[0].origin,'https://museum.example');
  assert.equal(h.panel.hidden,false);
  assert.equal(h.dataset.museumStatus,'unavailable');
  assert.equal(h.dataset.museumFailureReason,'webgl');
  assert.match(h.text.textContent,/WebGL/);
  h.handlers.get('message')({source:h.parent,origin:'https://museum.example',data:{type:'pensieve:decorator',action:{type:'getState'}}});
  assert.equal(h.messages.length,2,'The studio must recover a failure emitted before its own listener was ready.');
  h.handlers.get('error')({filename:'https://museum.example/mueseum-mode/?decorator=1'});
  assert.equal(h.messages.length,2,'Throwing the original renderer error must not replace the useful WebGL failure.');
  assert.match(h.source,/fail\('This browser could not start WebGL[^\n]*'webgl'\)/);
});

test('startup failure signals stay within a same-origin embedded parent', async () => {
  for (const options of [{standalone:true},{parentOrigin:'https://outside.example'}]) {
    const h = await startupHarness(options);
    h.host.__museumStartup.unavailable('webgl','WebGL is unavailable.');
    h.handlers.get('message')({source:h.parent,origin:'https://museum.example',data:{type:'pensieve:decorator'}});
    assert.equal(h.messages.length,0);
    assert.equal(h.panel.hidden,false,'The standalone museum should still explain why its hall is unavailable.');
  }
});

test('only the scene module or its startup errors trigger failure, never paintings or later errors', async () => {
  let h = await startupHarness();
  h.handlers.get('error')({target:{tagName:'IMG',id:'museum-scene'}});
  h.handlers.get('error')({target:{tagName:'SCRIPT',id:'calendar'}});
  assert.equal(h.messages.length,0);
  h.handlers.get('error')({target:{tagName:'SCRIPT',id:'museum-scene'}});
  assert.equal(h.messages[0].data.reason,'module');
  h = await startupHarness();
  h.handlers.get('error')({filename:'https://museum.example/vendor/three.module.js'});
  assert.equal(h.messages[0].data.reason,'module','A critical import can fail during evaluation before the scene begins.');
  h = await startupHarness();
  h.host.__museumStartup.begin();
  h.handlers.get('error')({filename:'https://museum.example/visualizations/broken-painting.html'});
  h.handlers.get('error')({filename:'https://museum.example/mueseum-mode/pensieve-calendar.js'});
  h.handlers.get('unhandledrejection')({reason:{stack:'at https://museum.example/visualizations/broken-painting.html:10:4'}});
  assert.equal(h.messages.length,0);
  h.handlers.get('unhandledrejection')({reason:{stack:'at https://museum.example/mueseum-mode/?decorator=1:10:4'}});
  assert.equal(h.messages[0].data.reason,'initialization');
  h = await startupHarness();
  h.host.__museumStartup.begin(); h.host.__museumStartup.ready();
  h.handlers.get('error')({filename:'https://museum.example/vendor/three.module.js'});
  assert.equal(h.messages.length,0,'Post-startup errors must not incorrectly hide a working museum.');
  assert.equal(h.dataset.museumStatus,'ready');
});
