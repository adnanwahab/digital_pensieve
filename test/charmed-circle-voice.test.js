import {test, expect} from 'bun:test';
import {createRequire} from 'node:module';
import {readFileSync, readdirSync} from 'node:fs';
const require = createRequire(import.meta.url);
const {match, norm} = require('../public/charmed-circle/voice.js');
const FIGHTS = new URL('../public/charmed-circle/fights/', import.meta.url);

const cmds = [
  {say: ['strike']}, {say: ['strike brain']}, {say: ['blink', 'teleport']}, {say: ['=1', 'thought 1']}, {say: ['ward']},
];
test('voice matcher finds commands in spoken order, longest phrase first', () => {
  expect(match('blink then strike brain', cmds)).toEqual([2, 1]);
  expect(match('Strike! strike.', cmds)).toEqual([0, 0]);
  expect(match('teleport', cmds)).toEqual([2]);
});
test('voice matcher respects word boundaries and whole-utterance phrases', () => {
  expect(match('forward', cmds)).toEqual([]);   // "ward" inside a word
  expect(match('one', cmds)).toEqual([3]);       // bare number word
  expect(match('the one with fish', cmds)).toEqual([]);
  expect(match('thought one', cmds)).toEqual([3]);
  expect(norm('Won’t  you, Blink?')).toBe(' wont you blink ');
});
test('every Charmed Circle fight loads the voice layer and registers commands', () => {
  // Pensieve Arena runs its own voice controls (PR #117), so it is left alone here.
  const files = readdirSync(FIGHTS).filter(f => f.endsWith('.html') && !f.startsWith('pensieve-'));
  expect(files.length).toBeGreaterThanOrEqual(18);
  for (const f of files) {
    const html = readFileSync(new URL(f, FIGHTS), 'utf8');
    expect(html, f).toContain('<script src="/charmed-circle/voice.js"></script>');
    expect(html, f).toContain('CCVoice.commands(');
    for (const [, code] of html.matchAll(/label: '[^']*', key: '([A-Za-z0-9]+)'/g)) expect(code, f).toMatch(/^(Key[A-Z]|Digit\d|Space|Enter|Escape|Tab|Shift(Left|Right))$/);
  }
});
test('the Charmed Circle page hosts the recognizer and lets fights use the mic', () => {
  const html = readFileSync(new URL('../public/charmed-circle/index.html', import.meta.url), 'utf8');
  expect(html).toContain('allow="fullscreen; gamepad; autoplay; microphone"');
  expect(html).toContain("CCVoice.host({ frame: 'arena', mount: 'cc-voice' })");
});
