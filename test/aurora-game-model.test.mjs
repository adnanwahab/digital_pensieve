import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, ScoreSession, getNoteAt, getPhraseAt } from '../public/aurora-karaoke/game-model.js';

const testSong = {
  id: 'test', duration: 8,
  notes: [
    { index: 0, start: 1, duration: 2, midi: 60, lyric: 'Glow', phrase: 0 },
    { index: 1, start: 4, duration: 2, midi: 64, lyric: 'bright', phrase: 0 },
  ],
  phrases: [{ start: 1, end: 6, text: 'Glow bright', index: 0 }],
};

function play(song, { rate = 60, midi = note => note?.midi ?? null, ...options } = {}) {
  const session = new ScoreSession(song, options);
  const events = [];
  let prior = 0;
  const steps = Math.ceil(song.duration * rate);
  for (let step = 1; step <= steps; step++) {
    const time = Math.min(song.duration, step / rate);
    const target = getNoteAt(song, (prior + time) / 2);
    events.push(...session.update(time, midi(target), time - prior));
    prior = time;
  }
  return { session, result: session.finish(), events };
}

test('all three original song charts have coherent timing and phrase words', () => {
  assert.equal(SONGS.length, 3);
  for (const song of SONGS) {
    assert.ok(song.duration >= 45 && song.duration <= 56);
    let lastEnd = 0;
    for (const [i, note] of song.notes.entries()) {
      assert.equal(note.index, i);
      assert.ok(note.start >= lastEnd - 1e-9);
      assert.ok(note.duration > 0 && note.start + note.duration <= song.duration);
      assert.ok(note.midi >= 60 && note.midi <= 69);
      lastEnd = note.start + note.duration;
    }
    for (const phrase of song.phrases) {
      assert.equal(song.notes.filter(note => note.phrase === phrase.index).map(note => note.lyric).join(' '), phrase.text);
    }
  }
});

test('note and phrase lookup respects rests, endings and transpose', () => {
  assert.equal(getNoteAt(testSong, 0), null);
  assert.equal(getNoteAt(testSong, 1.1, -12).midi, 48);
  assert.equal(getNoteAt(testSong, 3), null);
  assert.equal(getPhraseAt(testSong, 3.5).text, 'Glow bright');
  assert.equal(getPhraseAt(testSong, 6), null);
});

test('silence earns no points and counts against accuracy', () => {
  const { result, events } = play(testSong, { midi: () => null });
  assert.equal(result.score, 0);
  assert.equal(result.accuracy, 0);
  assert.equal(result.missedNotes, 2);
  assert.equal(result.perfectNotes, 0);
  assert.equal(events.filter(event => event.points > 0).length, 0);
});

test('accurate long notes score perfectly and each earns one sustain bonus', () => {
  const { result, events } = play(testSong);
  assert.ok(result.accuracy > 0.995);
  assert.equal(result.perfectNotes, 2);
  assert.equal(result.maxCombo, 2);
  assert.equal(result.score, 2800); // 2 × (1000 base + 150 perfect + 250 sustain)
  assert.equal(events.filter(event => event.kind === 'sustain').length, 2);
});

test('octave flexibility accepts the same note class; strict mode rejects it', () => {
  const shifted = note => note ? note.midi - 12 : null;
  const flexible = play(testSong, { midi: shifted, octaveFlexible: true }).result;
  const strict = play(testSong, { midi: shifted, octaveFlexible: false }).result;
  assert.equal(flexible.score, 2800);
  assert.equal(strict.score, 0);
});

test('transpose affects target matching and instantaneous cents', () => {
  const { result } = play(testSong, { transpose: -5, octaveFlexible: false, midi: note => note ? note.midi - 5 : null });
  assert.equal(result.perfectNotes, 2);
  const session = new ScoreSession(testSong, { transpose: -5, octaveFlexible: false });
  session.update(1.5, 55.35, 0.1);
  assert.ok(Math.abs(session.lastAssessment.cents - 35) < 1e-8);
  assert.equal(session.lastAssessment.grade, 'good');
  session.update(1.6, 54.2, 0.1);
  assert.equal(session.lastAssessment.grade, 'flat');
});

test('duplicate, backwards, missing and inflated elapsed time cannot farm points', () => {
  const session = new ScoreSession(testSong);
  session.update(1.5, 60, 0.1);
  const good = session._goodSeconds;
  for (let i = 0; i < 100; i++) {
    assert.deepEqual(session.update(1.5, 60, 99), []);
    assert.deepEqual(session.update(-1, 60, 99), []);
  }
  assert.equal(session._goodSeconds, good);
  session.update(1.6, 60, 1000);
  assert.ok(Math.abs(session._goodSeconds - good - 0.1) < 1e-8);
  session.update(2.8, 60, 1000);
  assert.ok(session._goodSeconds <= good + 0.35 + 1e-8);
  const result = session.finish();
  assert.ok(result.accuracy < 0.15);
  assert.equal(session.finish(), result);
});

test('scoring is stable at different animation rates', () => {
  const rates = [20, 30, 60, 120];
  const scores = rates.map(rate => play(testSong, { rate }).result.score);
  assert.deepEqual(scores, [2800, 2800, 2800, 2800]);
});

test('streaks award milestones, multiplier caps at four, and fever doubles windows', () => {
  const song = SONGS[1];
  const { session, result, events } = play(song, { rate: 120 });
  assert.equal(result.notesCompleted, song.notes.length);
  assert.equal(result.perfectNotes, song.notes.length);
  assert.equal(result.maxCombo, song.notes.length);
  assert.equal(session.multiplier, 4);
  assert.ok(events.some(event => event.kind === 'streak' && event.combo === 5));
  assert.ok(events.some(event => event.kind === 'streak' && event.combo === 10));
  assert.ok(events.some(event => event.kind === 'streak' && event.combo === 20));
  assert.ok(events.some(event => event.kind === 'fever'));
  assert.ok(result.history.some(note => note.points > 4150));
});

test('matching rests cannot accumulate score or change completed accuracy', () => {
  const session = new ScoreSession(testSong);
  session.update(0.5, 60, 0.25);
  assert.equal(session.score, 0);
  assert.equal(session.accuracy, 0);
  session.update(3.1, null, 0);
  const score = session.score;
  const accuracy = session.accuracy;
  session.update(3.5, 60, 0.25);
  session.update(3.9, 64, 0.25);
  assert.equal(session.score, score);
  assert.equal(session.accuracy, accuracy);
  assert.equal(session.lastAssessment.grade, 'rest');
});
