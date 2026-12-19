import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { Simulation, MAT, MATERIALS } from '../sites/emberdeep/dist/simulation.js';

const source = (await readFile(new URL('../sites/emberdeep/dist/game.js', import.meta.url), 'utf8'))
  .replace(/^import[^\n]+\n/, '');

// Exercise shipped event handlers, physics, CA and progression. Browser surfaces are
// mocked and drawing passes are disabled; visual acceptance belongs in the browser.
function boot({ embedded = false } = {}) {
  const context2d = new Proxy({
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  }, { get: (object, key) => key in object ? object[key] : () => {}, set: (object, key, value) => (object[key] = value, true) });
  class Element {
    constructor(id = '') {
      this.id = id; this.hidden = true; this.style = {}; this.dataset = {}; this.listeners = new Map(); this.attributes = {};
      this.children = new Map(); this.textContent = ''; this.innerHTML = '';
      const classes = new Set();
      this.classList = {
        add: (...names) => names.forEach(n => classes.add(n)),
        remove: (...names) => names.forEach(n => classes.delete(n)),
        contains: name => classes.has(name),
        toggle(name, force) { const add = force === undefined ? !classes.has(name) : force; add ? classes.add(name) : classes.delete(name); return add; },
      };
    }
    addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, []); this.listeners.get(type).push(fn); }
    dispatch(type, input = {}) {
      const event = { preventDefault() {}, button: 0, pointerId: 1, ctrlKey: false, altKey: false, metaKey: false, repeat: false, ...input };
      for (const fn of this.listeners.get(type) || []) fn(event);
      this[`on${type}`]?.(event);
    }
    getContext() { return context2d; }
    querySelector(selector) { if (!this.children.has(selector)) this.children.set(selector, new Element()); return this.children.get(selector); }
    setAttribute(name, value) { this.attributes[name] = value; }
    focus() { document.activeElement = this; }
    setPointerCapture() {}
    getBoundingClientRect() { return { left: 0, top: 0, width: 1440, height: 900 }; }
  }
  const elements = new Map();
  const el = id => { if (!elements.has(id)) elements.set(id, new Element(id)); return elements.get(id); };
  const spells = Array.from({ length: 5 }, (_, n) => new Element(`spell-${n}`));
  const sigils = Array.from({ length: 3 }, () => new Element());
  const close = [new Element(), new Element()];
  const touch = ['a', 'd', ' '].map(key => { const e = new Element(); e.dataset.key = key; return e; });
  const document = new Element('document');
  document.body = new Element('body'); document.body.classList.add('at-title'); document.hidden = false;
  document.getElementById = el; document.createElement = tag => new Element(tag);
  document.querySelectorAll = selector => ({ '.spell': spells, '.sigils i': sigils, '[data-close]': close, '[data-key]': touch }[selector] || []);
  const window = new Element('window'); window.parent = embedded ? {} : window;
  let scheduled, now = 1000;
  const errors = [];
  const sandbox = vm.createContext({
    Simulation, MAT, MATERIALS, document, window, innerWidth: 1440, innerHeight: 900,
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: callback => { scheduled = callback; },
    console: { ...console, error: error => errors.push(error) },
  });
  vm.runInContext(source, sandbox, { filename: 'emberdeep-game.js' });
  assert.deepEqual(errors, []);
  vm.runInContext('render = () => {}; drawMinimap = () => {};', sandbox);
  const frames = count => {
    for (let n = 0; n < count; n++) { const callback = scheduled; scheduled = undefined; now += 1000 / 60 + 0.0001; assert.equal(typeof callback, 'function'); callback(now); }
  };
  const key = (type, value, other = {}) => document.dispatch(type, { key: value, ...other });
  const flat = () => {
    const sim = window.Emberdeep.simulation;
    sim.cells.fill(MAT.STONE); sim.life.fill(0); sim.updated.fill(0);
    for (let y = 1; y < 101; y++) sim.cells.fill(MAT.AIR, y * sim.width + 1, (y + 1) * sim.width - 1);
    sim.landmarks = [];
  };
  return { api: window.Emberdeep, el, frames, key, flat, window, touch, spells, errors };
}

test('held movement keys drive the player; levitation consumes and regains charge', () => {
  const game = boot(); game.flat(); game.el('start').dispatch('click'); game.frames(45);
  assert.equal(game.api.state.started, true);
  const initial = game.api.player;
  assert.equal(initial.grounded, true);
  game.key('keydown', 'd'); game.frames(60); game.key('keyup', 'd');
  assert.ok(game.api.player.x > initial.x + 35, `D should move right: ${initial.x} -> ${game.api.player.x}`);
  game.frames(30);
  const groundedY = game.api.player.y;
  game.key('keydown', ' '); game.frames(90); game.key('keyup', ' ');
  assert.ok(game.api.player.y < groundedY - 15);
  assert.ok(game.api.player.flight < 80);
  game.frames(240);
  assert.equal(game.api.player.grounded, true);
  assert.equal(game.api.player.flight, 100);
  game.key('keydown', 'ArrowLeft'); const rightX = game.api.player.x; game.frames(45); game.key('keyup', 'ArrowLeft');
  assert.ok(game.api.player.x < rightX - 20);
});

test('the traveler walks over the generated entrance scallops and sand mound', () => {
  const game = boot();
  // Keep the real generated terrain: flat fixtures cannot expose one-cell steps.
  game.el('start').dispatch('click'); game.frames(45);
  const initial = game.api.player.x;
  game.key('keydown', 'd'); game.frames(78); game.key('keyup', 'd');
  assert.ok(game.api.player.x > 75, `generated entrance blocked walking: ${initial} -> ${game.api.player.x}`);
});

test('spell selection, held pointer casting, pause and lost-focus input use the controller', () => {
  const game = boot(); game.flat(); game.el('start').dispatch('click'); game.frames(30);
  game.key('keydown', '5'); assert.equal(game.api.state.selected, 'burrow');
  game.el('world').dispatch('pointerdown', { clientX: 800, clientY: 600 }); game.frames(40);
  game.el('world').dispatch('pointerup');
  assert.ok(game.api.state.casts >= 2);
  game.key('keydown', 'p'); assert.equal(game.api.state.paused, true);
  const paused = game.api.player.x, tick = game.api.simulation.tick;
  game.key('keydown', 'd'); game.frames(20);
  assert.equal(game.api.player.x, paused); assert.equal(game.api.simulation.tick, tick);
  game.key('keydown', 'Escape'); assert.equal(game.api.state.paused, false);
  game.key('keydown', 'd'); game.frames(15); game.window.dispatch('blur'); game.frames(45);
  assert.ok(Math.abs(game.api.player.vx) < 0.1);
  game.el('world').dispatch('wheel', { deltaY: 1 }); assert.equal(game.api.state.selected, 'ember');
});

test('an embedded expedition keeps museum keys while its own controls have focus', () => {
  const game = boot({ embedded: true }); game.flat();
  game.el('start').dispatch('click'); game.frames(30);
  assert.equal(game.window.claimsMuseumKeys, true);
  game.el('world').dispatch('blur'); game.spells[2].focus(); game.spells[2].dispatch('click');
  assert.equal(game.api.state.selected, 'frost');
  assert.equal(game.window.claimsMuseumKeys, true, 'moving focus to the spell dock must not hand WASD to the museum');
  game.el('guide-toggle').dispatch('click');
  assert.equal(game.api.state.paused, true);
  assert.equal(game.window.claimsMuseumKeys, true, 'the field guide still belongs to the game');
  game.key('keydown', 'h');
  assert.equal(game.api.state.paused, false);
  game.window.dispatch('blur');
  assert.equal(game.window.claimsMuseumKeys, false, 'leaving the iframe hands movement back to the hall');
  game.window.dispatch('focus');
  assert.equal(game.window.claimsMuseumKeys, true, 'returning to the expedition reclaims its controls');
  const previous = game.api.player.x;
  game.key('keydown', 'd'); game.frames(30); game.key('keyup', 'd');
  assert.ok(game.api.player.x > previous + 10);
});

test('rune interaction advances progression and death returns to its checkpoint', () => {
  const game = boot(); game.flat(); game.el('start').dispatch('click'); game.frames(40);
  const origin = game.api.player;
  game.api.simulation.landmarks = [{ id: 'test-sigil', name: 'Test Sigil', x: origin.x, y: origin.y, kind: 'rune' }];
  game.frames(2); game.key('keydown', 'e');
  assert.deepEqual([...game.api.state.collected], ['test-sigil']);
  assert.equal(game.api.player.health, 100);
  game.key('keydown', 'd'); game.frames(60); game.key('keyup', 'd'); game.frames(20);
  assert.ok(game.api.player.x > origin.x + 30);
  const sim = game.api.simulation;
  for (let y = 1; y < sim.height - 1; y++) sim.cells.fill(MAT.AIR, y * sim.width + 1, (y + 1) * sim.width - 1);
  let returned = false;
  for (let n = 0; n < 300; n++) {
    game.frames(1);
    if (game.api.player.invulnerable > 2) { returned = true; break; }
  }
  assert.equal(returned, true, 'falling beyond the hollow should respawn');
  assert.ok(Math.abs(game.api.player.x - origin.x) < 0.1);
  assert.ok(Math.abs(game.api.player.y - (origin.y - 5)) < 1);
  assert.equal(game.api.player.health, 100);
  assert.deepEqual([...game.api.state.collected], ['test-sigil']);
});

test('three recovered runes unlock the portal and the ending can resume exploration', () => {
  const game = boot(); game.flat(); game.el('start').dispatch('click'); game.frames(40);
  for (let n = 0; n < 3; n++) {
    const player = game.api.player;
    game.api.simulation.landmarks = [{ id: `sigil-${n}`, name: `Sigil ${n}`, x: player.x, y: player.y, kind: 'rune' }];
    game.frames(2); game.key('keydown', 'e');
  }
  assert.equal(game.api.state.collected.length, 3);
  const player = game.api.player;
  game.api.simulation.landmarks = [{ id: 'portal', x: player.x, y: player.y, kind: 'portal' }];
  game.frames(2); game.el('interact').dispatch('click');
  assert.equal(game.api.state.won, true); assert.equal(game.api.state.paused, true);
  assert.equal(game.el('ending').hidden, false);
  game.el('keep-exploring').dispatch('click'); assert.equal(game.api.state.paused, false);
});
