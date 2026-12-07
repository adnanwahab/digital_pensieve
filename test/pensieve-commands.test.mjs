import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand, HELP_TEXT } from '../public/pensieve-lab/commands.js';

test('the five requested commands map to concrete actions', () => {
  assert.deepEqual(parseCommand('pensieve worlds list'), { type: 'worlds' });
  assert.deepEqual(parseCommand('pensieve simulate --seed 42 --runs 100'), { type: 'simulate', seed: 42, runs: 100, years: 10 });
  assert.deepEqual(parseCommand('pensieve compare baseline flood-policy'), { type: 'compare', left: 'baseline', right: 'flood-policy' });
  assert.deepEqual(parseCommand('pensieve memories search "gravity"'), { type: 'search', query: 'gravity' });
  assert.deepEqual(parseCommand('pensieve export experiment-42'), { type: 'export', id: 'experiment-42' });
});

test('voice and terminal inputs produce equivalent operations without an AI service', () => {
  for (const [voice, cli] of [
    ['compare those two futures', 'pensieve compare baseline flood-policy'],
    ['Compare baseline and flood policy.', 'pensieve compare baseline flood-policy'],
    ['run 100 futures', 'pensieve simulate --runs 100'],
    ['simulate 100 futures with seed 42', 'pensieve simulate --runs=100 --seed=42'],
    ['show worlds', 'pensieve worlds list'],
    ['list worlds', 'worlds'],
    ['search memories for Gravity Waves', 'pensieve memories search "Gravity Waves"'],
    ['sync my collection', 'pensieve sync'],
    ['connect folder', 'pensieve sync connect'],
    ['show storage', 'pensieve storage'],
  ]) assert.deepEqual(parseCommand(voice), parseCommand(cli), voice);
});

test('quoted text, Unicode quotes, apostrophes, and case are preserved as data', () => {
  assert.deepEqual(parseCommand('PENSIEVE MEMORIES SEARCH “Low Gravity”'), { type: 'search', query: 'Low Gravity' });
  assert.deepEqual(parseCommand("remember 'Keep  the Moon'"), { type: 'remember', text: 'Keep  the Moon' });
  assert.deepEqual(parseCommand('remember I’m curious about gravity'), { type: 'remember', text: "I'm curious about gravity" });
  assert.deepEqual(parseCommand('remember This matters!'), { type: 'remember', text: 'This matters!' });
  assert.deepEqual(parseCommand('remember "A \\"quoted\\" idea"'), { type: 'remember', text: 'A "quoted" idea' });
  assert.throws(() => parseCommand('remember "unfinished'), /Unclosed quote/);
  assert.throws(() => parseCommand("memories search 'unfinished"), /Unclosed quote/);
});

test('numeric overrides are explicit, bounded, and inherit current controls', () => {
  const defaults = { seed: 9, runs: 20, years: 3 };
  assert.deepEqual(parseCommand('simulate', defaults), { type: 'simulate', ...defaults });
  assert.deepEqual(parseCommand('run 12 futures', defaults), { type: 'simulate', seed: 9, runs: 12, years: 3 });
  assert.deepEqual(parseCommand('simulate --seed=0 --runs=1000 --years=30'), { type: 'simulate', seed: 0, runs: 1000, years: 30 });
  assert.deepEqual(parseCommand('simulate 8 futures with seed 4294967295 for 12 years'), { type: 'simulate', seed: 4294967295, runs: 8, years: 12 });
  for (const command of [
    'simulate --runs 1001', 'simulate --runs 0', 'simulate --years 31',
    'simulate --seed -1', 'simulate --seed 4294967296', 'run 1001 futures',
  ]) assert.throws(() => parseCommand(command), /must be an integer/);
  for (const command of [
    'simulate --runs', 'simulate --runs 1.5', 'simulate --runs 1e3',
    'simulate --seed NaN', 'simulate --seed --runs 42',
  ]) assert.throws(() => parseCommand(command), /requires a whole number/);
});

test('unknown flags and executable-looking inputs never become executable commands', () => {
  globalThis.__pensieveCommandExecuted = false;
  for (const command of [
    'simulate --delete all', 'simulate --seed42', 'simulate --runs 2 --runs 3',
    'simulate --seed 42;globalThis.__pensieveCommandExecuted=true',
    '$(touch surprise)', 'eval globalThis.__pensieveCommandExecuted=true',
    'worlds --delete', 'export ../../private', 'export experiment-42 --delete',
  ]) assert.throws(() => parseCommand(command), Error, command);
  const text = '$(touch surprise); <script>alert(1)</script>';
  assert.deepEqual(parseCommand(`remember '${text}'`), { type: 'remember', text });
  assert.equal(globalThis.__pensieveCommandExecuted, false);
  delete globalThis.__pensieveCommandExecuted;
});

test('storage, import, export, and lifecycle actions stay explicit', () => {
  for (const [command, type] of [
    ['help', 'help'], ['?', 'help'], ['pensieve', 'help'], ['', 'help'],
    ['import', 'import'], ['persist', 'persist'], ['offline', 'offline'],
    ['clear terminal', 'clear'], ['storage persist', 'persist'],
  ]) assert.deepEqual(parseCommand(command), { type });
  assert.deepEqual(parseCommand('export'), { type: 'export', id: 'collection' });
  assert.deepEqual(parseCommand('export collection'), { type: 'export', id: 'collection' });
  assert.deepEqual(parseCommand('pensieve open experiment-42'), { type: 'open', id: 'experiment-42' });
  assert.throws(() => parseCommand('open'), /one saved experiment/);
  assert.throws(() => parseCommand('open ../../private'), /experiment identifier/);
  assert.deepEqual(parseCommand('compare flood-policy baseline'), { type: 'compare', left: 'flood-policy', right: 'baseline' });
  assert.throws(() => parseCommand('compare baseline baseline'), /two different worlds/);
  assert.throws(() => parseCommand('remember ""'), /needs some text/);
  assert.throws(() => parseCommand('search memories for'), /needs some text/);
  assert.throws(() => parseCommand('x'.repeat(4097)), /at most 4096/);
  assert.throws(() => parseCommand(null), /as text/);
  assert.match(HELP_TEXT, /pensieve export experiment-42/);
});

test('open and export accept complete database IDs, including preserved conflict records', () => {
  const ids = [
    'experiment-42~conflict-' + 'a'.repeat(24),
    'x'.repeat(145) + '~conflict-' + 'b'.repeat(24),
    'x'.repeat(180),
    'Experiment_42:version..2~branch',
  ];
  for (const id of ids) {
    assert.deepEqual(parseCommand('pensieve open ' + id), { type: 'open', id });
    assert.deepEqual(parseCommand('pensieve export ' + id), { type: 'export', id });
  }
  for (const id of ['x'.repeat(181), '../private', 'memory/path', '~leading-tilde']) {
    assert.throws(() => parseCommand('pensieve open ' + id), /experiment identifier/);
    assert.throws(() => parseCommand('pensieve export ' + id), /experiment identifier/);
  }
});
