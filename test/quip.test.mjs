import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, personalities, scenes } from '../sites/quip/dist/engine.js';

function fixedRandom(run) {
  const original = Math.random;
  Math.random = () => 0;
  try { return run(); } finally { Math.random = original; }
}

function assertReply(reply) {
  assert.equal(typeof reply?.text, 'string');
  assert.ok(reply.text.trim().length > 0, 'A conversation turn needs a usable reply.');
  assert.equal(typeof reply.topic, 'string');
}

test('every character, scene, and heat level can open and answer a conversation', () => {
  assert.equal(personalities.length, 4);
  assert.equal(scenes.length, 5);
  for (const personality of personalities) {
    for (const scene of scenes) {
      assert.equal(typeof scene.openings[personality.id], 'string');
      assert.ok(scene.openings[personality.id].trim());
      for (const heat of [0, 1, 2]) {
        const engine = createEngine();
        assertReply(engine.reply({ text: '', personality: personality.id, scene: scene.id, heat }));
        assertReply(engine.reply({ text: scene.suggestions[0], personality: personality.id, scene: scene.id, heat }));
      }
    }
  }
});

test('explicit new subjects replace the previous topic while short follow-ups retain it', () => {
  const engine = createEngine();
  const options = { personality: 'zig', scene: 'coffee', heat: 1 };
  assert.equal(engine.reply({ ...options, text: 'My espresso has a personality.' }).topic, 'coffee');
  assert.equal(engine.reply({ ...options, text: 'The weather forecast promises rain.' }).topic, 'weather');
  assert.equal(engine.reply({ ...options, text: 'Really?' }).topic, 'weather');
  assert.equal(engine.reply({ ...options, text: 'My computer needs a software update.' }).topic, 'tech');
  assert.equal(engine.reply({ ...options, text: 'That sounds familiar.' }).topic, 'tech');
});

test('greetings and concessions receive their own responses instead of unrelated topical jokes', () => {
  fixedRandom(() => {
    for (const personality of personalities) {
      const reply = text => createEngine().reply({ text, personality: personality.id, scene: 'coffee', heat: 1 }).text;
      assert.equal(reply('Hello!'), reply('Hey!'), `${personality.name} recognises greeting variants.`);
      assert.equal(reply('You win.'), reply('Fair enough.'), `${personality.name} recognises concession variants.`);
      assert.notEqual(reply('Hello!'), reply('My espresso is excellent.'));
      assert.notEqual(reply('You win.'), reply('My espresso is excellent.'));
    }
  });
});

test('repeated subjects do not produce consecutive duplicate replies over 30 turns', () => {
  for (const personality of personalities) {
    for (const heat of [0, 1, 2]) {
      const engine = createEngine();
      const history = [];
      const responses = [];
      for (let turn = 0; turn < 30; turn++) {
        const text = 'My coffee deserves its own personality.';
        history.push({ role: 'user', text });
        const reply = engine.reply({ text, personality: personality.id, scene: 'coffee', heat, history });
        assertReply(reply);
        assert.notEqual(reply.text, responses.at(-1), `${personality.name}, heat ${heat}, turn ${turn + 1}`);
        responses.push(reply.text);
        history.push({ role: 'assistant', text: reply.text });
      }
      assert.ok(new Set(responses).size >= 3, 'A continuing exchange needs more than two alternating replies.');
    }
  }
});

test('suggestions provide exactly three distinct usable lines for every setting', () => {
  for (const personality of personalities) {
    for (const scene of scenes) {
      const engine = createEngine();
      for (const history of [[], scene.suggestions.map(text => ({ role: 'user', text }))]) {
        const suggestions = engine.suggest({ personality: personality.id, scene: scene.id, history });
        assert.equal(suggestions.length, 3);
        assert.equal(new Set(suggestions).size, 3);
        assert.ok(suggestions.every(text => typeof text === 'string' && text.trim().length > 0));
      }
    }
  }
});

test('the shuffle offset changes the displayed suggestions without duplicating chips', () => {
  for (const scene of scenes) {
    const engine = createEngine();
    const options = { personality: 'jules', scene: scene.id, history: [] };
    const first = engine.suggest({ ...options, offset: 0 });
    const next = engine.suggest({ ...options, offset: 1 });
    assert.notDeepEqual(next, first, `${scene.name} needs another set when shuffled.`);
    assert.equal(next.length, 3);
    assert.equal(new Set(next).size, 3);
  }
});

test('unknown character and scene identifiers fall back to a playable conversation', () => {
  const engine = createEngine();
  const opening = engine.reply({ personality: 'missing-character', scene: 'missing-scene', text: '' });
  assertReply(opening);
  assert.equal(opening.text, scenes[0].openings.jules);
  assertReply(engine.reply({ personality: 'missing-character', scene: 'missing-scene', text: 'Hello there.' }));
  const suggestions = engine.suggest({ personality: 'missing-character', scene: 'missing-scene' });
  assert.equal(suggestions.length, 3);
  assert.equal(new Set(suggestions).size, 3);
});

test('reset clears topic memory before a new scene begins', () => {
  const engine = createEngine();
  engine.reply({ text: 'The computer is broken.', scene: 'coffee' });
  engine.reset();
  assert.equal(engine.reply({ text: 'A very interesting point.', scene: 'dinner' }).topic, 'food');
});
