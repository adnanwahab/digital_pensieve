import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPitch, midiToHz, hzToMidi, centsDifference } from '../public/aurora-karaoke/audio-engine.js';
import { ScoreSession, getNoteAt } from '../public/aurora-karaoke/game-model.js';

// Five notes exercise a long-note bonus and the first streak bonus without a
// minute-long recording. Rests separate notes; event times fit both 30/60 Hz.
const song = {
  id: 'pitch-integration', duration: 5.2,
  notes: [
    { start: 0.2, duration: 0.6, midi: 60 },
    { start: 1.0, duration: 1.2, midi: 64 },
    { start: 2.4, duration: 0.6, midi: 67 },
    { start: 3.2, duration: 0.6, midi: 65 },
    { start: 4.0, duration: 0.6, midi: 62 },
  ].map((note, index) => ({ ...note, index, lyric: 'la', phrase: 0 })),
  phrases: [{ start: 0.2, end: 4.6, text: 'la la la la la', index: 0 }],
};

function voiceFrame(midi, sampleRate, phase = 0) {
  if (midi === null) return new Float32Array(4096);
  const frequency = midiToHz(midi);
  // The second harmonic is twice the fundamental: tracking the strongest
  // spectral bin would report the wrong octave. Add DC and quiet seeded noise.
  let seed = 7295;
  return Float32Array.from({ length: 4096 }, (_, i) => {
    const angle = 2 * Math.PI * frequency * i / sampleRate + phase;
    seed = (1664525 * seed + 1013904223) >>> 0;
    const noise = (seed / 0x100000000 * 2 - 1) * 0.025;
    return 0.1 + 0.12 * Math.sin(angle) + 0.24 * Math.sin(2 * angle) + 0.1 * Math.sin(3 * angle) + noise;
  });
}

function perform({ fps = 30, sampleRate = 48000, semitones = 0, silent = false, octaveFlexible = true } = {}) {
  const session = new ScoreSession(song, { tolerance: 50, octaveFlexible });
  const events = [];
  const dt = 1 / fps;
  let acceptedFrames = 0;
  let maximumCentsError = 0;
  const frameCount = Math.round(song.duration * fps);
  for (let frame = 1; frame <= frameCount; frame++) {
    const time = frame / fps;
    // Each block is a steady voiced frame centered in this score interval.
    // Microphone permission and acoustic note transitions are browser/device QA.
    const target = getNoteAt(song, time - dt / 2);
    const inputMidi = target && !silent ? target.midi + semitones : null;
    const result = detectPitch(voiceFrame(inputMidi, sampleRate, time * 0.31), sampleRate);
    const midi = hzToMidi(result.frequency);
    if (inputMidi !== null) {
      assert.ok(result.frequency, `Voiced frame was rejected at ${time}s`);
      assert.ok(result.rms > 0.008, 'Harmonic voice must pass the microphone RMS gate');
      assert.ok(result.clarity > 0.85, 'Harmonic voice must pass the periodicity gate');
      acceptedFrames++;
      maximumCentsError = Math.max(maximumCentsError, Math.abs(centsDifference(result.frequency, midiToHz(inputMidi))));
    } else {
      assert.equal(result.frequency, null, 'Silent frames must not acquire a pitch');
    }
    events.push(...session.update(time, midi, dt));
  }
  return { result: session.finish(), events, acceptedFrames, maximumCentsError };
}

test('harmonic-rich detected audio produces perfect notes, full coverage and bonuses', () => {
  for (const sampleRate of [44100, 48000]) {
    const { result, events, acceptedFrames, maximumCentsError } = perform({ sampleRate });
    assert.ok(acceptedFrames > 100);
    assert.ok(maximumCentsError < 12, `Unexpected fundamental/octave error: ${maximumCentsError} cents`);
    assert.equal(result.perfectNotes, 5);
    assert.equal(result.goodNotes, 0);
    assert.equal(result.missedNotes, 0);
    assert.equal(result.rank, 'S');
    assert.ok(result.accuracy > 0.99999);
    assert.equal(result.maxCombo, 5);
    // 5 × (1000 coverage + 150 perfect), 250 sustain, 250 five-note streak.
    assert.equal(result.score, 6250);
    assert.equal(events.filter(event => event.kind === 'sustain').length, 1);
    assert.equal(events.filter(event => event.kind === 'streak').length, 1);
  }
});

test('a wrong semitone and silence both produce zero score through the signal path', () => {
  for (const options of [{ semitones: 1 }, { silent: true }]) {
    const { result, events } = perform(options);
    assert.equal(result.score, 0);
    assert.equal(result.accuracy, 0);
    assert.equal(result.perfectNotes, 0);
    assert.equal(result.goodNotes, 0);
    assert.equal(result.missedNotes, 5);
    assert.equal(result.maxCombo, 0);
    assert.equal(events.filter(event => event.kind === 'sustain' || event.kind === 'streak').length, 0);
  }
});

test('an accurately detected octave is accepted only with octave flexibility', () => {
  const flexible = perform({ semitones: 12, octaveFlexible: true });
  const strict = perform({ semitones: 12, octaveFlexible: false });
  assert.equal(flexible.result.score, 6250);
  assert.equal(flexible.result.perfectNotes, 5);
  assert.ok(flexible.maximumCentsError < 12);
  assert.equal(strict.result.score, 0);
  assert.equal(strict.result.missedNotes, 5);
});

test('time-weighted scoring remains stable at 30 and 60 analysis updates per second', () => {
  const at30 = perform({ fps: 30 });
  const at60 = perform({ fps: 60 });
  assert.equal(at30.result.score, at60.result.score);
  assert.equal(at30.result.perfectNotes, at60.result.perfectNotes);
  assert.equal(at30.result.maxCombo, at60.result.maxCombo);
  assert.ok(Math.abs(at30.result.accuracy - at60.result.accuracy) < 1e-9);
  assert.deepEqual(at30.events.map(event => event.kind), at60.events.map(event => event.kind));
});
