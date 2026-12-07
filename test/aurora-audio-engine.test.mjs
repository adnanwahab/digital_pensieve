import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { detectPitch, midiToHz, hzToMidi, noteName, centsDifference, KaraokeAudio } from '../public/aurora-karaoke/audio-engine.js';

function noiseGenerator(seed = 128) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 0x100000000 * 2 - 1;
  };
}

function makeSignal(frequency, sampleRate, { harmonics = [0.3], noise = 0, offset = 0, phase = 0.27 } = {}) {
  const random = noiseGenerator();
  return Float32Array.from({ length: 4096 }, (_, i) => {
    const time = i / sampleRate;
    let sample = offset + noise * random();
    for (let h = 0; h < harmonics.length; h++) {
      sample += harmonics[h] * Math.sin(2 * Math.PI * frequency * (h + 1) * time + phase * (h + 1));
    }
    return sample;
  });
}

test('pure notes across a useful singing range at two common device sample rates', () => {
  for (const sampleRate of [44100, 48000]) {
    for (const frequency of [65.406, 82.407, 110, 146.832, 196, 220, 261.626, 329.628, 440, 523.251, 659.255, 880, 1046.502]) {
      const result = detectPitch(makeSignal(frequency, sampleRate), sampleRate);
      assert.ok(result.frequency, `No estimate for ${frequency} Hz at ${sampleRate}`);
      assert.ok(Math.abs(centsDifference(result.frequency, frequency)) < 8, `${frequency} Hz at ${sampleRate}: ${result.frequency} Hz`);
      assert.ok(result.clarity > 0.95);
    }
  }
});

test('finds the fundamental with strong harmonics, moderate noise and DC offset', () => {
  for (const sampleRate of [44100, 48000]) {
    for (const frequency of [98, 164.814, 233.082, 392, 587.33]) {
      const signal = makeSignal(frequency, sampleRate, { harmonics: [0.12, 0.24, 0.14, 0.06], noise: 0.035, offset: 0.18 });
      const result = detectPitch(signal, sampleRate);
      assert.ok(result.frequency, `No voiced estimate for ${frequency} Hz`);
      assert.ok(Math.abs(centsDifference(result.frequency, frequency)) < 12, `Octave or tracking error for ${frequency}: ${result.frequency}`);
    }
  }
});

test('rejects silence, low-level input, DC and aperiodic noise', () => {
  const random = noiseGenerator(999);
  const cases = [
    new Float32Array(4096),
    new Float32Array(4096).fill(0.5),
    makeSignal(220, 48000, { harmonics: [0.002] }),
    Float32Array.from({ length: 4096 }, () => random() * 0.4),
  ];
  for (const signal of cases) assert.equal(detectPitch(signal, 48000).frequency, null);
  assert.equal(detectPitch(new Float32Array(32), 48000).frequency, null);
  assert.equal(detectPitch(new Float32Array(4096), 0).frequency, null);
});

test('gate is configurable and pitch helpers handle cents, octaves and invalid input', () => {
  const quiet = makeSignal(220, 48000, { harmonics: [0.004] });
  assert.equal(detectPitch(quiet, 48000).frequency, null);
  assert.ok(detectPitch(quiet, 48000, { rmsGate: 0.001 }).frequency);
  assert.equal(midiToHz(69), 440);
  assert.equal(hzToMidi(440), 69);
  assert.equal(noteName(60), 'C4');
  assert.equal(noteName(61), 'C♯4');
  assert.equal(noteName(69), 'A4');
  assert.equal(centsDifference(880, 440), 1200);
  assert.equal(centsDifference(880, 440, true), 0);
  assert.equal(centsDifference(220, 440, true), 0);
  assert.ok(Math.abs(centsDifference(440 * 2 ** (25 / 1200), 440) - 25) < 1e-9);
  assert.equal(hzToMidi(null), null);
  assert.equal(hzToMidi(0), null);
  assert.equal(noteName(null), '—');
  assert.equal(centsDifference(null, 440), null);
  assert.equal(centsDifference(440, Infinity), null);
});

test('module and inactive audio engine work without browser globals', () => {
  const engine = new KaraokeAudio();
  assert.equal(engine.context, null);
  assert.equal(engine.microphoneEnabled, false);
  assert.deepEqual(engine.sample(), { frequency: null, clarity: 0, rms: 0, midi: null, time: 0 });
  assert.equal(engine.setVolume(2), 1);
  assert.equal(engine.setVolume(-1), 0);
  assert.equal(engine.playTone(60, 0, 1), null);
  engine.stopAll();
  engine.disableMicrophone();
});

test('reports reusable-buffer detector throughput (informational, not a machine-speed gate)', t => {
  const signal = makeSignal(164.814, 48000, { harmonics: [0.2, 0.1, 0.05], noise: 0.02 });
  for (let i = 0; i < 25; i++) detectPitch(signal, 48000);
  const started = performance.now();
  for (let i = 0; i < 300; i++) detectPitch(signal, 48000);
  t.diagnostic(`Average pitch analysis: ${((performance.now() - started) / 300).toFixed(3)} ms on this test host`);
});

async function withBrowserGlobals(overrides, run) {
  const previous = Object.fromEntries(Object.keys(overrides).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(overrides)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  try { return await run(); }
  finally {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

class FakeAudioContext {
  constructor() {
    this.state = 'running';
    this.sampleRate = 48000;
    this.currentTime = 2;
    this.destination = {};
    this.nodes = [];
  }
  node(extra = {}) {
    const node = { connections: [], disconnected: false, connect(other) { this.connections.push(other); }, disconnect() { this.disconnected = true; }, ...extra };
    this.nodes.push(node);
    return node;
  }
  createGain() { return this.node({ gain: { value: 1 } }); }
  createBiquadFilter() { return this.node({ frequency: { value: 0 }, Q: { value: 0 } }); }
  createMediaStreamSource(stream) { return this.node({ stream }); }
  createAnalyser() { return this.node({ fftSize: 2048, getFloatTimeDomainData(values) { values.fill(0); } }); }
  async resume() { this.state = 'running'; }
  async close() { this.state = 'closed'; }
}

function fakeStream() {
  const track = { readyState: 'live', stops: 0, stop() { this.stops++; this.readyState = 'ended'; }, addEventListener() {} };
  return { get active() { return track.readyState === 'live'; }, getTracks: () => [track], getAudioTracks: () => [track], track };
}

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test('an insecure page or blocked microphone policy fails before any permission request', async () => {
  let requests = 0;
  const navigator = { mediaDevices: { getUserMedia() { requests++; throw new Error('Must not be requested'); } } };
  for (const [globals, expectedCode] of [
    [{ isSecureContext: false, document: {} }, 'MICROPHONE_INSECURE_CONTEXT'],
    [{ isSecureContext: true, document: { featurePolicy: { allowsFeature: feature => feature !== 'microphone' } } }, 'MICROPHONE_POLICY_BLOCKED'],
    [{ isSecureContext: true, document: { permissionsPolicy: { allowsFeature: () => false } } }, 'MICROPHONE_POLICY_BLOCKED'],
  ]) {
    await withBrowserGlobals({ ...globals, navigator }, async () => {
      const engine = new KaraokeAudio();
      await assert.rejects(engine.enableMicrophone(), error => error.code === expectedCode);
      assert.equal(engine.microphonePending, false);
      assert.equal(engine.context, null);
    });
  }
  assert.equal(requests, 0);
});

test('device absence, device contention and permission denial retain distinct diagnoses', async () => {
  for (const [name, expectedMessage] of [
    ['NotFoundError', /No available microphone was found/],
    ['NotReadableError', /microphone could not be opened/],
    ['NotAllowedError', /site’s microphone permission/],
  ]) {
    const underlying = Object.assign(new Error('Browser failure'), { name });
    const top = {};
    await withBrowserGlobals({
      AudioContext: FakeAudioContext, isSecureContext: true, document: {}, window: { self: top, top },
      navigator: { mediaDevices: { async getUserMedia() { throw underlying; } } },
    }, async () => {
      const engine = new KaraokeAudio();
      await assert.rejects(engine.enableMicrophone(), error => {
        assert.equal(error.name, name);
        assert.equal(error.cause, underlying);
        assert.match(error.message, expectedMessage);
        return true;
      });
      assert.equal(engine.microphonePending, false);
      assert.equal(engine.microphoneEnabled, false);
      await engine.destroy();
    });
  }
});

test('an iframe with unknown policy gives an open-tab path without claiming the user denied access', async () => {
  const underlying = Object.assign(new Error('Blocked'), { name: 'NotAllowedError' });
  await withBrowserGlobals({
    AudioContext: FakeAudioContext, isSecureContext: true, document: {}, window: { self: {}, top: {} },
    navigator: { mediaDevices: { async getUserMedia() { throw underlying; } } },
  }, async () => {
    const engine = new KaraokeAudio();
    await assert.rejects(engine.enableMicrophone(), error => {
      assert.match(error.message, /embedded view/);
      assert.match(error.message, /own tab/);
      assert.match(error.message, /may be blocking/);
      assert.doesNotMatch(error.message, /you denied/i);
      return true;
    });
    await engine.destroy();
  });
});

test('cancelling an unanswered permission request releases the UI and stops a late stream', async () => {
  const originalRequest = deferred();
  const started = deferred();
  const originalStream = fakeStream();
  const replacementStream = fakeStream();
  let requests = 0;
  await withBrowserGlobals({
    AudioContext: FakeAudioContext, isSecureContext: true, document: {},
    navigator: { mediaDevices: { getUserMedia() {
      requests++;
      if (requests === 1) { started.resolve(); return originalRequest.promise; }
      return Promise.resolve(replacementStream);
    } } },
  }, async () => {
    const engine = new KaraokeAudio();
    const original = engine.enableMicrophone();
    const duplicate = engine.enableMicrophone();
    const cancelled = Promise.all([original, duplicate].map(request => assert.rejects(request, error => error.name === 'AbortError' && error.code === 'MICROPHONE_CANCELLED')));
    await started.promise;
    assert.equal(engine.microphonePending, true);
    assert.equal(requests, 1, 'Concurrent callers share one browser permission request');
    engine.disableMicrophone();
    await cancelled;
    assert.equal(engine.microphonePending, false);
    assert.equal(engine.microphoneEnabled, false);

    assert.equal(await engine.enableMicrophone(), replacementStream);
    assert.equal(requests, 2, 'A cancelled request cannot block a new attempt');
    assert.equal(engine.microphoneEnabled, true);
    originalRequest.resolve(originalStream);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(originalStream.track.stops, 1, 'A late permission grant must never leave the old microphone running');
    assert.equal(replacementStream.active, true, 'Late cancellation must not stop the new input');
    assert.equal(engine.microphoneEnabled, true);
    assert.equal(engine.context.nodes.filter(node => node.stream === originalStream).length, 0, 'Cancelled input never enters the processing graph');
    const sink = engine.context.nodes.at(-1);
    assert.equal(sink.gain.value, 0, 'The microphone sink is silent');
    engine.disableMicrophone();
    assert.equal(replacementStream.track.stops, 1);
    await engine.destroy();
  });
});
