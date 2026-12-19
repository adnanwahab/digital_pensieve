// Original practice songs and browser-independent karaoke scoring.
// All musical timing is in seconds. No microphone audio is stored here.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

function makeSong({ id, title, subtitle, bpm, key, difficulty, lines, rhythms, melodies, progression }) {
  const beat = 60 / bpm;
  const notes = [];
  const phrases = [];
  const chords = [];
  const introBeats = 4;
  lines.forEach((line, phrase) => {
    const words = line.split(' ');
    const rhythm = rhythms[phrase % rhythms.length];
    const melody = melodies[phrase % melodies.length];
    if (words.length !== rhythm.length || words.length !== melody.length) {
      throw new Error(`Song phrase ${id}/${phrase} needs one note per word.`);
    }
    let cursor = introBeats + phrase * 8;
    const start = cursor * beat;
    words.forEach((lyric, i) => {
      // Small gaps preserve articulation; sustained final words have full room.
      const duration = rhythm[i] * beat * 0.94;
      notes.push({ start: cursor * beat, duration, midi: melody[i], lyric, phrase, index: notes.length });
      cursor += rhythm[i];
    });
    phrases.push({ start, end: (introBeats + (phrase + 1) * 8) * beat, text: line, index: phrase });
  });
  const duration = (introBeats + lines.length * 8 + 4) * beat;
  const totalBars = (introBeats + lines.length * 8 + 4) / 4;
  for (let bar = 0; bar < totalBars; bar++) {
    chords.push({ start: bar * 4 * beat, duration: 4 * beat, midis: [...progression[bar % progression.length]] });
  }
  return { id, title, subtitle, bpm, key, difficulty, notes, phrases, duration, chords };
}

export const SONGS = [
  makeSong({
    id: 'neon-rising', title: 'Neon Rising', subtitle: 'A little light, a bigger universe', bpm: 108, key: 'C major', difficulty: 'Easy',
    lines: [
      'Let your little light run free',
      'Paint the dark in colors bright',
      'Every spark becomes a new star',
      'We can make the night sing',
      'Feel the rhythm under your feet',
      'Lift your voice above the street',
      'Let the echoes carry us home',
      'In this sky we never fade',
      'All our little lights shine together',
      'We are brighter when we sing',
    ],
    rhythms: [[1, 1, 1, 1, 1, 2]],
    melodies: [[60, 62, 64, 67, 64, 60], [62, 64, 65, 69, 67, 64], [64, 67, 69, 67, 64, 62], [60, 64, 67, 69, 67, 60]],
    progression: [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]],
  }),
  makeSong({
    id: 'moonlight-echo', title: 'Moonlight Echo', subtitle: 'Slow notes and room to glow', bpm: 80, key: 'C major', difficulty: 'Gentle',
    lines: [
      'Moonlight settles on the sea',
      'Quiet waves return to me',
      'Hold a little silver sound',
      'Let it circle all around',
      'Softly now the stars reply',
      'Drawing rivers through the sky',
      'Every breath can carry light',
      'Sing it gently into night',
    ],
    rhythms: [[1, 1, 1, 1, 3]],
    melodies: [[60, 64, 67, 65, 64], [62, 65, 69, 67, 65], [64, 67, 69, 67, 64], [62, 64, 65, 62, 60]],
    progression: [[48, 52, 55], [41, 45, 48], [45, 48, 52], [43, 47, 50]],
  }),
  makeSong({
    id: 'star-sprint', title: 'Star Sprint', subtitle: 'Quick jumps through a field of stars', bpm: 132, key: 'C major', difficulty: 'Challenge',
    lines: [
      'One two here we go into the light',
      'Up down spin around and find your flight',
      'New sparks move in time with every beat',
      'Fast stars leave a trail across the street',
      'We leap from little moons to bigger skies',
      'Each note brings new worlds into our eyes',
      'One voice can make a hundred colors fly',
      'Two hearts can send a chorus flying high',
      'Keep time and let every little comet glow',
      'Reach out let all your vivid colors show',
      'Now rise and send your music far away',
      'We shine and bring a little brighter day',
    ],
    rhythms: [[0.5, 0.5, 1, 1, 0.5, 0.5, 1, 2]],
    melodies: [[60, 64, 67, 64, 62, 65, 69, 67], [62, 65, 69, 67, 64, 67, 69, 60], [64, 67, 69, 67, 65, 64, 62, 60]],
    progression: [[48, 52, 55], [43, 47, 50], [45, 48, 52], [41, 45, 48]],
  }),
];

export function getNoteAt(song, time, transpose = 0) {
  if (!song || !Number.isFinite(time)) return null;
  // Song charts are small, but binary search keeps the per-frame lookup cheap.
  let lo = 0;
  let hi = song.notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (song.notes[mid].start <= time) lo = mid + 1;
    else hi = mid;
  }
  const note = song.notes[lo - 1];
  return note && time < note.start + note.duration ? { ...note, midi: note.midi + transpose } : null;
}

export function getPhraseAt(song, time) {
  if (!song || !Number.isFinite(time)) return null;
  return song.phrases.find(phrase => phrase.start <= time && time < phrase.end) ?? null;
}

function pitchAssessment(note, midi, transpose, tolerance, octaveFlexible) {
  if (!note) return { cents: null, grade: 'rest', matched: false, accuracy: 0, targetMidi: null, midi };
  const targetMidi = note.midi + transpose;
  if (!Number.isFinite(midi)) return { cents: null, grade: 'no-voice', matched: false, accuracy: 0, targetMidi, midi: null };
  let cents = (midi - targetMidi) * 100;
  if (octaveFlexible) cents = ((cents + 600) % 1200 + 1200) % 1200 - 600;
  const absolute = Math.abs(cents);
  const matched = absolute <= tolerance + 1e-7;
  return {
    cents, matched, targetMidi, midi,
    accuracy: matched ? clamp(1 - absolute / (tolerance * 2), 0, 1) : 0,
    grade: absolute <= 25 ? 'perfect' : matched ? 'good' : cents < 0 ? 'flat' : 'sharp',
  };
}

export class ScoreSession {
  constructor(song, { transpose = 0, tolerance = 50, octaveFlexible = true } = {}) {
    this.song = song;
    this.transpose = transpose;
    this.tolerance = clamp(tolerance, 10, 150);
    this.octaveFlexible = octaveFlexible;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.multiplier = 1;
    this.accuracy = 0;
    this.perfectNotes = 0;
    this.goodNotes = 0;
    this.missedNotes = 0;
    this.fever = 0;
    this.feverActive = false;
    this.sustainSeconds = 0;
    this.notesCompleted = 0;
    this.totalNotes = song.notes.length;
    this.history = [];
    this.lastAssessment = pitchAssessment(null, null, transpose, this.tolerance, octaveFlexible);
    this._lastTime = 0;
    this._goodSeconds = 0;
    this._eligibleSeconds = 0;
    this._charge = 0;
    this._feverUntil = -Infinity;
    this._nextFinalize = 0;
    this._finished = null;
    this._stats = song.notes.map(note => ({
      // A short onset allowance avoids punishing consonants before a sung vowel.
      eligible: Math.max(0.01, note.duration - Math.min(0.08, note.duration * 0.2)),
      heard: 0, good: 0, weightedGood: 0, errorSum: 0,
      run: 0, runEnd: -Infinity, sustainAwarded: false,
    }));
  }

  _integrateGood(stat, start, duration, events) {
    let cursor = start;
    let remaining = duration;
    while (remaining > 1e-9) {
      if (cursor < this._feverUntil - 1e-9) {
        const chunk = Math.min(remaining, this._feverUntil - cursor);
        stat.weightedGood += chunk * this.multiplier * 2;
        cursor += chunk;
        remaining -= chunk;
      } else {
        const needed = Math.max(0, (1 - this._charge) * 8);
        const chunk = Math.min(remaining, needed);
        stat.weightedGood += chunk * this.multiplier;
        this._charge += chunk / 8;
        cursor += chunk;
        remaining -= chunk;
        if (this._charge >= 1 - 1e-9) {
          this._charge = 0;
          this._feverUntil = cursor + 6;
          events.push({ kind: 'fever', label: 'STARDUST! Double points for 6 seconds', points: 0, time: cursor });
        }
      }
    }
  }

  _finalize(index, events) {
    const stat = this._stats[index];
    const note = this.song.notes[index];
    const coverage = clamp(stat.good / stat.eligible, 0, 1);
    const meanCents = stat.good ? stat.errorSum / stat.good : null;
    const perfect = coverage >= 0.9 - 1e-7 && meanCents !== null && meanCents <= 25 + 1e-7;
    const good = coverage >= 0.7 - 1e-7;
    const previousMultiplier = this.multiplier;
    const noteEnd = note.start + note.duration;
    const feverBonusMultiplier = noteEnd < this._feverUntil && noteEnd >= this._feverUntil - 6 ? 2 : 1;
    let points = Math.round(1000 * stat.weightedGood / stat.eligible);
    if (good) {
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      if (perfect) {
        this.perfectNotes++;
        points += 150 * previousMultiplier * feverBonusMultiplier;
      } else this.goodNotes++;
    } else {
      this.missedNotes++;
      this.combo = 0;
    }
    this.multiplier = Math.min(4, 1 + Math.floor(this.combo / 5));
    this.score += points;
    const grade = perfect ? 'perfect' : good ? 'good' : 'miss';
    const result = { index, start: note.start, end: note.start + note.duration, coverage, meanCents, grade, points };
    this.history.push(result);
    this.notesCompleted++;
    events.push({ kind: grade, label: perfect ? 'Perfect note' : good ? 'Nice note' : 'Keep singing', points, note: index });
    if (this.combo === 5 || this.combo === 10 || (this.combo >= 20 && this.combo % 20 === 0)) {
      const bonus = this.combo * 50 * feverBonusMultiplier;
      this.score += bonus;
      events.push({ kind: 'streak', label: `${this.combo}-note streak`, points: bonus, combo: this.combo });
    }
  }

  update(time, midiOrNull, dt = 0) {
    if (this._finished || !Number.isFinite(time) || time <= this._lastTime) return [];
    const currentTime = clamp(time, 0, this.song.duration);
    if (currentTime <= this._lastTime) return [];
    const elapsed = currentTime - this._lastTime;
    // A sample does not stand in for a tab that was suspended or an unseen gap.
    const sampledDuration = clamp(Number.isFinite(dt) ? dt : 0, 0, Math.min(elapsed, 0.25));
    const sampleStart = currentTime - sampledDuration;
    const midi = Number.isFinite(midiOrNull) ? midiOrNull : null;
    const events = [];
    const notes = this.song.notes;

    for (let index = this._nextFinalize; index < notes.length; index++) {
      const note = notes[index];
      if (note.start >= currentTime) break;
      const stat = this._stats[index];
      const end = note.start + note.duration;
      const start = end - stat.eligible;
      const observed = overlap(start, end, this._lastTime, currentTime);
      stat.heard += observed;
      this._eligibleSeconds += observed;
      const assessment = pitchAssessment(note, midi, this.transpose, this.tolerance, this.octaveFlexible);
      const covered = overlap(start, end, sampleStart, currentTime);
      if (assessment.matched && covered > 0) {
        const coveredStart = Math.max(start, sampleStart);
        const coveredEnd = Math.min(end, currentTime);
        stat.good += covered;
        stat.errorSum += Math.abs(assessment.cents) * covered;
        this._goodSeconds += covered;
        stat.run = coveredStart - stat.runEnd <= 0.025 ? stat.run + covered : covered;
        stat.runEnd = coveredEnd;
        this._integrateGood(stat, coveredStart, covered, events);
        if (!stat.sustainAwarded && note.duration >= 1.2 && stat.run >= 1 - 1e-7) {
          stat.sustainAwarded = true;
          const bonus = 250 * this.multiplier * (coveredEnd < this._feverUntil ? 2 : 1);
          this.score += bonus;
          events.push({ kind: 'sustain', label: 'Long-note glow', points: bonus, note: index });
        }
      } else if (observed > 0) stat.run = 0;

      // Finalize in chronological order so the next note gets the new multiplier.
      if (end <= currentTime + 1e-9 && index === this._nextFinalize) {
        this._finalize(index, events);
        this._nextFinalize++;
      }
    }
    this._lastTime = currentTime;
    this.accuracy = this._eligibleSeconds > 0 ? clamp(this._goodSeconds / this._eligibleSeconds, 0, 1) : 0;
    this.feverActive = currentTime < this._feverUntil;
    this.fever = this.feverActive ? clamp((this._feverUntil - currentTime) / 6, 0, 1) : this._charge;
    const target = getNoteAt(this.song, currentTime);
    this.lastAssessment = pitchAssessment(target, midi, this.transpose, this.tolerance, this.octaveFlexible);
    this.sustainSeconds = target ? this._stats[target.index].run : 0;
    return events;
  }

  finish() {
    if (this._finished) return this._finished;
    this.update(this.song.duration, null, 0);
    this._finished = {
      score: this.score, accuracy: this.accuracy, maxCombo: this.maxCombo,
      perfectNotes: this.perfectNotes, goodNotes: this.goodNotes, missedNotes: this.missedNotes,
      notesCompleted: this.notesCompleted, totalNotes: this.totalNotes,
      rank: this.accuracy >= 0.92 ? 'S' : this.accuracy >= 0.8 ? 'A' : this.accuracy >= 0.65 ? 'B' : this.accuracy >= 0.45 ? 'C' : 'D',
      history: [...this.history],
    };
    return this._finished;
  }
}
