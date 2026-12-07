import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../echo-swarm/client/commands.js';
const { defaults, normalizePlan, interpret } = globalThis.SwarmCommands;

test('chained commands keep earlier color and group changes', () => {
  const plan = interpret('split into three blue galaxies, then become a heart, then freeze');
  assert.equal(plan.steps.length, 3);
  assert.equal(plan.steps[0].formation, 'galaxy');
  assert.equal(plan.steps[0].palette, 'ocean');
  assert.equal(plan.steps[0].groups, 3);
  assert.equal(plan.steps[1].formation, 'heart');
  assert.equal(plan.steps[1].groups, 3);
  assert.equal(plan.steps[1].palette, 'ocean');
  assert.equal(plan.steps[2].speed, 0);
  assert.equal(plan.steps[2].spin, 0);
  assert.equal(plan.steps[2].turbulence, 0);
});

test('an explicit count replaces prior groups before colors and singular formations', () => {
  const threeHearts = { ...defaults, formation: 'heart', palette: 'rose', groups: 3 };
  const helix = interpret('One rainbow helix, counterclockwise', threeHearts).steps[0];
  assert.equal(helix.groups, 1);
  assert.equal(helix.formation, 'helix');
  assert.equal(helix.palette, 'rainbow');
  assert.ok(helix.spin < 0);
  const ring = interpret('One blue ring, slow down', threeHearts).steps[0];
  assert.equal(ring.groups, 1);
  assert.equal(ring.formation, 'torus');
  assert.equal(ring.palette, 'ocean');
  assert.ok(ring.speed < threeHearts.speed);
  const sphere = interpret('One sphere, freeze', threeHearts).steps[0];
  assert.equal(sphere.groups, 1);
  assert.equal(sphere.formation, 'sphere');
  assert.equal(sphere.speed, 0);
  assert.equal(sphere.spin, 0);
  assert.equal(sphere.turbulence, 0);
  assert.equal(interpret('Three pink hearts', defaults).steps[0].groups, 3);
  assert.equal(interpret('One pink heart', threeHearts).steps[0].groups, 1);
});

test('unknown prompts and unrecognized sequence stages do not claim success', () => {
  assert.equal(interpret('please make it'), null);
  assert.equal(interpret('order a pizza'), null);
  assert.equal(interpret('a galaxy then order a pizza'), null);
  assert.equal(interpret("don't turn blue"), null);
  assert.equal(interpret('for 4 seconds'), null);
});

test('quoted text stays data, including color and sequence words', () => {
  const plan = interpret('spell "BLUE THEN RED" in silver');
  assert.equal(plan.steps.length, 1);
  assert.equal(plan.steps[0].formation, 'text');
  assert.equal(plan.steps[0].text, 'BLUE THEN RED');
  assert.equal(plan.steps[0].palette, 'silver');
  const hostile = normalizePlan({ steps: [{ formation: 'text', text: '<img onerror=x()>' }] });
  assert.equal(hostile.steps[0].text, '<img onerror=x()>');
  assert.equal(globalThis.x, undefined);
});

test('numeric validation bounds finite values and rejects NaN and infinity', () => {
  const step = normalizePlan({ steps: [{ speed: 99, groups: 2.8, scale: -100, x: 100 }] }).steps[0];
  assert.equal(step.speed, 3);
  assert.equal(step.groups, 3);
  assert.equal(step.scale, 0.4);
  assert.equal(step.x, 1);
  for (const value of [NaN, Infinity, -Infinity, '1', null]) {
    assert.throws(() => normalizePlan({ steps: [{ speed: value }] }), /finite number/);
  }
});

test('unknown root or step fields and unknown enum values are rejected', () => {
  assert.throws(() => normalizePlan({ steps: [{}], code: 'alert(1)' }), /Unsupported plan field/);
  assert.throws(() => normalizePlan({ steps: [{ execute: 'alert(1)' }] }), /Unsupported swarm field/);
  assert.throws(() => normalizePlan(JSON.parse('{"steps":[{"__proto__":{"polluted":true}}]}')), /Unsupported swarm field/);
  assert.throws(() => normalizePlan({ steps: [{ formation: 'javascript' }] }), /Unsupported formation/);
  assert.throws(() => normalizePlan({ steps: [{ palette: 'chartreuse' }] }), /Unsupported palette/);
  assert.equal({}.polluted, undefined);
  assert.throws(() => normalizePlan({ steps: [] }), /at least one/);
});

test('normalization preserves prior steps and caps strings and sequence size', () => {
  const initial = { ...defaults, palette: 'rose', groups: 2, x: -0.5 };
  const plan = normalizePlan({ title: 'A'.repeat(100), say: 'B'.repeat(200), steps: [
    { formation: 'torus' }, { speed: 2 }, { text: '🦋'.repeat(30) }, {}, {}, {}, { speed: 0 }
  ] }, initial);
  assert.equal(plan.steps.length, 6);
  assert.equal(plan.steps[1].formation, 'torus');
  assert.equal(plan.steps[1].palette, 'rose');
  assert.equal(plan.steps[1].groups, 2);
  assert.equal(plan.steps[1].x, -0.5);
  assert.equal(plan.steps[5].speed, 2);
  assert.equal(Array.from(plan.steps[2].text).length, 18);
  assert.equal(plan.title.length, 60);
  assert.equal(plan.say.length, 160);
});

test('speed and glow idioms do not accidentally move the swarm vertically', () => {
  assert.equal(interpret('speed up').steps[0].y, 0);
  assert.equal(interpret('slow down').steps[0].y, 0);
  assert.equal(interpret('light up').steps[0].y, 0);
  assert.equal(interpret('move to the top left').steps[0].y, 0.55);
  assert.equal(interpret('move to the top left').steps[0].x, -0.65);
});

test('rotation direction and stop are unambiguous', () => {
  assert.ok(interpret('counterclockwise').steps[0].spin < 0);
  assert.ok(interpret('clockwise').steps[0].spin > 0);
  assert.equal(interpret('stop rotating').steps[0].spin, 0);
  assert.equal(interpret('reverse', { ...defaults, spin: -1 }).steps[0].spin, 1);
});

test('durations clamp and creative local recipes have visible motion', () => {
  assert.equal(interpret('butterflies for 99 seconds').steps[0].holdSeconds, 12);
  assert.equal(interpret('supernova').steps[0].formation, 'vortex');
  assert.ok(interpret('supernova').steps[0].turbulence > 0.8);
  assert.equal(interpret('calm ocean waves').steps[0].formation, 'wave');
  assert.equal(interpret('calm ocean waves').steps[0].palette, 'ocean');
  assert.ok(interpret('calm ocean waves').steps[0].speed < 1);
});
