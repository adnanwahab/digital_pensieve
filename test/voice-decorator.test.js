import { describe, expect, test } from 'bun:test';
import {
  splitCommands, parseLocalCommand, findPainting, emptyStyle, reduceStyle,
  normalizeSavedState, createCommandQueue,
} from '../public/voice-decorator/model.js';
import { normalizeMuseumState } from '../public/mueseum-mode/decorator-bridge.js';

const paintings = [
  { path: 'periodic-table-3d.html', title: 'Periodic Table 3D' },
  { path: 'echo-swarm.html', title: 'Echo Swarm' },
  { path: 'memory/echo-garden.html', title: 'Echo Garden' },
  { path: 'pours/Rêve #1.html', title: 'Rêve — Première' },
];
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};

// Lists are a user-facing interaction, not multiple concurrent requests. Preserve
// natural color descriptions and process explicit boundaries in spoken order.
describe('spoken and typed command lists', () => {
  test('numbered lines, semicolons and spoken then retain their original order', () => {
    expect(splitCommands('1. Use a warm theme\n2) Set the lights to 120%; open Echo Swarm and then set brightness to 130%'))
      .toEqual(['Use a warm theme', 'Set the lights to 120%', 'open Echo Swarm', 'set brightness to 130%']);
    expect(splitCommands('• Make a black and white painting\n- Set saturation to 0 and show all paintings'))
      .toEqual(['Make a black and white painting', 'Set saturation to 0', 'show all paintings']);
  });

  test('oversized lists are rejected before they can fill the queue', () => {
    expect(() => splitCommands('')).toThrow();
    expect(() => splitCommands('x'.repeat(6001))).toThrow();
    expect(splitCommands(Array(30).fill('undo').join('\n'))).toHaveLength(30);
    expect(() => splitCommands(Array(31).fill('undo').join('\n'))).toThrow();
  });

  test('museum, collection and selected painting commands have distinct destinations', () => {
    expect(parseLocalCommand('Show all paintings.')).toEqual({ type: 'view', view: 'museum' });
    expect(parseLocalCommand('Return to the museum')).toEqual({ type: 'view', view: 'museum' });
    expect(parseLocalCommand('Open collection grid')).toEqual({ type: 'view', view: 'gallery' });
    expect(parseLocalCommand('Show the selected painting')).toEqual({ type: 'view', view: 'painting' });
    expect(parseLocalCommand('Next painting')).toEqual({ type: 'step', delta: 1 });
    expect(parseLocalCommand('Previous exhibit')).toEqual({ type: 'step', delta: -1 });
  });

  test('common visual commands do not require a model and quantities have explicit units', () => {
    expect(parseLocalCommand('Use a warm theme')).toEqual({ type: 'theme', value: 'warm' });
    expect(parseLocalCommand('Make the walls midnight blue')).toEqual({ type: 'wallColor', value: 'midnightblue' });
    expect(parseLocalCommand('Paint the floor #cba')).toEqual({ type: 'floorColor', value: '#cba' });
    expect(parseLocalCommand('Set the lights to 120%')).toEqual({ type: 'lightIntensity', value: 1.2 });
    expect(parseLocalCommand('Set frame size to 110%')).toEqual({ type: 'frameScale', value: 1.1 });
    expect(parseLocalCommand('Set hue to -45 degrees')).toEqual({ type: 'hue', value: -45 });
    expect(parseLocalCommand('Set animation speed to 2x')).toEqual({ type: 'animationSpeed', value: 2 });
    expect(parseLocalCommand('Pause CSS animations')).toEqual({ type: 'animationSpeed', value: 0 });
    expect(() => parseLocalCommand('Set the lights to 900%')).toThrow();
  });

  test('the museum accepts the same spoken colors as the fast command path', () => {
    for (const spoken of ['midnight blue', 'light-grey', 'rebecca purple', '#abc']) {
      const action = parseLocalCommand(`Make the walls ${spoken}`);
      expect(action?.type).toBe('wallColor');
      const state = normalizeMuseumState({ wallColor: action.value });
      expect(state.wallColor).toBe(spoken === '#abc' ? '#aabbcc' : action.value);
    }
  });

  test('code edits preserve the requested behavior instead of becoming CSS commands', () => {
    expect(parseLocalCommand('Edit this painting: add a moon orbiting the globe')).toEqual({ type: 'code', instruction: 'add a moon orbiting the globe' });
    expect(parseLocalCommand('/add a bouncing ball')).toEqual({ type: 'code', instruction: 'a bouncing ball' });
    expect(parseLocalCommand('Set particle count to 5000')).toEqual({ type: 'control', name: 'particle count', value: '5000' });
    expect(parseLocalCommand('Add a moon and some stars')).toBeNull();
  });
});

describe('painting selection', () => {
  test('the navigation phrase shown in the UI finds a real painting', () => {
    const action = parseLocalCommand('Open the periodic table');
    expect(action.type).toBe('select');
    expect(findPainting(action.query, paintings).item).toEqual(paintings[0]);
  });

  test('exact filenames and normalized titles win; ambiguous searches do not select arbitrarily', () => {
    expect(findPainting('echo-swarm.html', paintings).item).toEqual(paintings[1]);
    expect(findPainting('Reve Premiere', paintings).item).toEqual(paintings[3]);
    const ambiguous = findPainting('echo', paintings);
    expect(ambiguous.item).toBeUndefined();
    expect(ambiguous.matches).toEqual([paintings[1], paintings[2]]);
    expect(findPainting('a nonexistent painting', paintings)).toEqual({ item: undefined, matches: [] });
  });

  test('duplicate basenames remain ambiguous unless a full path is supplied', () => {
    const items = [
      { path: 'first/scene.html', title: 'First scene' },
      { path: 'second/scene.html', title: 'Second scene' },
    ];
    expect(findPainting('scene.html', items).item).toBeUndefined();
    expect(findPainting('second/scene.html', items).item).toEqual(items[1]);
  });
});

describe('reversible visual drafts', () => {
  test('changing a draft leaves its prior snapshot intact for undo', () => {
    const initial = emptyStyle();
    const first = reduceStyle(initial, { type: 'css', css: 'h1 { color: gold; }' });
    const next = reduceStyle(first, { type: 'control', name: 'Particle count', value: 5000 });
    expect(initial.css).toEqual([]);
    expect(first.controls).toEqual({});
    expect(next.css).toEqual(['h1 { color: gold; }']);
    expect(next.controls).toEqual({ 'Particle count': 5000 });
    expect(emptyStyle()).toEqual(initial);
  });

  test('separate museum and painting settings survive serialization and reload', () => {
    const state = {
      museum: { ...emptyStyle(), theme: 'forest', wallColor: '#234', lightIntensity: 1.2 },
      'painting:echo-swarm.html': { ...emptyStyle(), saturation: 1.4, controls: { Speed: 2 }, css: ['h1 { color: gold; }'] },
    };
    const restored = normalizeSavedState(JSON.parse(JSON.stringify(state)));
    expect(restored).toEqual(state);
    expect(restored.museum).not.toBe(state.museum);
  });

  test('an accumulated draft longer than one model response is still restored', () => {
    let style = emptyStyle();
    for (let i = 0; i < 24; i++) style = reduceStyle(style, { type: 'css', css: `.layer-${i} { opacity: .8; }` });
    const restored = normalizeSavedState({ museum: style });
    expect(restored.museum.css).toHaveLength(24);
    expect(restored.museum).toEqual(style);
  });

  test('corrupt or injected saved fields cannot stop healthy drafts from loading', () => {
    const input = {
      museum: { ...emptyStyle(), theme: 'warm' },
      gallery: { css: ['body { background: url(https://untrusted.example/track); }'] },
      'painting:echo-swarm.html': { brightness: 9000 },
      unexpected: { theme: 'dark' },
    };
    expect(normalizeSavedState(input)).toEqual({ museum: { ...emptyStyle(), theme: 'warm' } });
    expect(normalizeSavedState(null)).toEqual({});
    expect(normalizeSavedState('broken JSON')).toEqual({});
  });
});

describe('one ordered command queue', () => {
  test('commands arriving during a slow edit wait and apply in order without being dropped', async () => {
    const first = deferred(), second = deferred(), drained = deferred();
    const starts = [], completions = [];
    const queue = createCommandQueue(async item => {
      starts.push(item);
      if (item === 'first') await first.promise;
      if (item === 'second') await second.promise;
      completions.push(item);
    }, state => { if (!state.running && state.pending === 0) drained.resolve(); });
    queue.add(['first', 'second']);
    queue.add(['third']);
    expect(starts).toEqual(['first']);
    expect(queue.busy).toBe(true);
    first.resolve();
    await first.promise;
    await Promise.resolve();
    expect(starts).toEqual(['first', 'second']);
    expect(completions).toEqual(['first']);
    second.resolve();
    await drained.promise;
    expect(starts).toEqual(['first', 'second', 'third']);
    expect(completions).toEqual(starts);
    expect(queue.busy).toBe(false);
  });

  test('a failed command is reported, and the next command still applies', async () => {
    const finished = deferred();
    const applied = [], errors = [];
    const queue = createCommandQueue(async item => {
      if (item === 'bad') throw Error('Missing painting');
      applied.push(item);
    }, state => { if (!state.running) finished.resolve(); }, (error, item) => errors.push([item, error.message]));
    queue.add(['before', 'bad', 'after']);
    await finished.promise;
    expect(applied).toEqual(['before', 'after']);
    expect(errors).toEqual([['bad', 'Missing painting']]);
  });

  test('cancel aborts the active request and removes pending commands; later requests can run', async () => {
    const settled = deferred();
    const observed = [], applied = [], failures = [];
    let activeSignal;
    const queue = createCommandQueue(async (item, signal) => {
      observed.push(item);
      if (item === 'slow') {
        activeSignal = signal;
        await new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('Cancelled', 'AbortError')), { once: true }));
      }
      if (!signal.aborted) applied.push(item);
    }, state => { if (!state.running) settled.resolve(); }, error => failures.push(error.name));
    queue.add(['slow', 'should never run']);
    queue.cancel();
    expect(activeSignal.aborted).toBe(true);
    queue.add(['new request']);
    await settled.promise;
    expect(observed).toEqual(['slow', 'new request']);
    expect(applied).toEqual(['new request']);
    expect(failures).toEqual(['AbortError']);
  });
});
