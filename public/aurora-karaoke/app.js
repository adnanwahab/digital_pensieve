import { KaraokeAudio, noteName, midiToHz } from './audio-engine.js';
import { SONGS, ScoreSession, getNoteAt, getPhraseAt } from './game-model.js';
import { AuroraStage } from './stage.js';
import { PitchChart } from './pitch-chart.js';

const $ = id => document.getElementById(id);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const formatTime = value => `${Math.floor(Math.max(0, value) / 60)}:${String(Math.floor(Math.max(0, value) % 60)).padStart(2, '0')}`;
const formatScore = value => Math.round(value).toLocaleString('en-US', { minimumIntegerDigits: 6 });
const audio = new KaraokeAudio();
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const stage = new AuroraStage($('stage'), { reducedMotion: reducedMotion.matches });
const chart = new PitchChart($('pitch-chart'));
const state = {
  song: SONGS[0], status: 'idle', mode: 'mic', origin: 0, position: 0,
  transpose: 0, scoreSession: null, points: [], lastSample: 0,
  sample: { frequency: null, midi: null, rms: 0, clarity: 0 },
  busy: false, requestingMicrophone: false, operation: 0, phrase: -1, feedbackUntil: 0, countdown: '', nextUi: 0,
  lastFrame: 0, frameTime: 0, muted: false, notice: '', micWasOn: false,
};

function notice(message = '') {
  $('notice').textContent = message;
  $('notice').hidden = !message;
}
function announce(message) { $('announcements').textContent = message; }
function bestRecord() { try { return JSON.parse(localStorage.getItem('aurora-karaoke-best-v1') || 'null'); } catch { return null; } }
function showBest() {
  const best = bestRecord();
  $('personal-best').textContent = best ? Math.round(best.score).toLocaleString() : '—';
  $('best-track').textContent = best?.title || 'Your first encore awaits';
}
function saveBest(result) {
  if (state.mode !== 'mic') return;
  const best = bestRecord();
  if (!best || result.score > best.score) {
    try { localStorage.setItem('aurora-karaoke-best-v1', JSON.stringify({ score: result.score, title: state.song.title, songId: state.song.id, tolerance: Number($('tolerance').value), transpose: state.transpose, octaveFlexible: $('octave-toggle').checked })); } catch { /* A private browser may disable persistence. */ }
    showBest();
  }
}

const artSymbols = ['✦', '☾', '✧'];
SONGS.forEach((song, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'song-card' + (index === 0 ? ' selected' : '');
  button.setAttribute('aria-pressed', String(index === 0));
  button.setAttribute('aria-label', `${song.title}, ${song.difficulty}, ${Math.round(song.duration)} seconds`);
  button.dataset.song = song.id;
  button.innerHTML = `<span class="song-art" aria-hidden="true">${artSymbols[index]}</span><span class="song-card-info"><strong>${song.title}</strong><small>${song.difficulty} · ${formatTime(song.duration)} · ${song.bpm} BPM</small></span><span class="song-selected-marker" aria-hidden="true"></span>`;
  button.addEventListener('click', () => selectSong(song));
  $('song-list').append(button);
});

function refreshControls() {
  const active = state.status === 'playing' || state.status === 'paused';
  const pendingMic = state.requestingMicrophone;
  $('start-button').disabled = state.busy || active;
  $('demo-button').disabled = state.busy || active;
  $('pause-button').disabled = !active || state.busy;
  $('stop-button').disabled = (!active && !pendingMic) || (state.busy && !pendingMic);
  $('transpose').disabled = active;
  $('octave-toggle').disabled = active;
  $('tolerance').disabled = active;
  $('latency').disabled = active;
  document.querySelectorAll('.song-card').forEach(button => { button.disabled = state.busy; });
  $('pause-text').textContent = state.status === 'paused' ? 'Resume' : 'Pause';
  $('pause-icon').textContent = state.status === 'paused' ? '▷' : 'Ⅱ';
  $('pause-button').setAttribute('aria-label', state.status === 'paused' ? 'Resume song' : 'Pause song');
  $('mic-button').disabled = state.busy && !pendingMic;
  syncMic();
}
function syncMic() {
  const enabled = audio.microphoneEnabled;
  $('mic-button').textContent = state.requestingMicrophone ? 'Cancel mic request' : enabled ? 'Turn mic off' : 'Enable mic';
  $('mic-state').textContent = state.requestingMicrophone ? 'Waiting for browser permission · you can cancel' : enabled ? 'Listening · audio stays on your device' : 'Off · audio stays on your device';
  state.micWasOn = enabled;
}

function selectSong(song) {
  if (state.busy) return;
  stop(false);
  state.song = song;
  document.querySelectorAll('.song-card').forEach(button => {
    const selected = button.dataset.song === song.id;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  resetDisplay();
  notice();
}
function resetDisplay() {
  state.scoreSession = null;
  state.points = [];
  state.position = 0;
  state.phrase = -1;
  state.sample = { frequency: null, midi: null, rms: 0, clarity: 0 };
  $('selected-song-meta').textContent = `${state.song.key.toUpperCase()} · ${state.song.bpm} BPM`;
  const pitches = state.song.notes.map(n => n.midi + state.transpose);
  $('range-label').textContent = `${noteName(Math.min(...pitches))}–${noteName(Math.max(...pitches))}`;
  $('duration').textContent = formatTime(state.song.duration);
  $('elapsed').textContent = '0:00';
  $('song-progress-fill').style.width = '0%';
  document.querySelector('.song-progress').setAttribute('aria-valuenow', '0');
  $('score-label').textContent = 'SCORE';
  $('score').textContent = '000,000';
  $('accuracy').innerHTML = '—<small>%</small>';
  $('combo').innerHTML = '0<small> notes</small>';
  $('multiplier').textContent = '×1';
  $('fever-label').textContent = '✧ STAR POWER';
  $('fever-percent').textContent = '0%';
  $('fever-fill').style.width = '0%';
  document.querySelector('.fever-meter').setAttribute('aria-valuenow', '0');
  document.querySelector('.stage-panel').classList.remove('fever');
  $('mode-badge').textContent = 'READY WHEN YOU ARE';
  $('mode-badge').className = 'mode-badge';
  $('lyric-cue').textContent = state.song.title.toUpperCase();
  $('current-lyric').textContent = state.song.phrases[0].text;
  $('next-lyric').textContent = 'Choose Start singing, or try the demo.';
  $('feedback').classList.remove('show');
  $('countdown').hidden = true;
  $('target-note').textContent = noteName(state.song.notes[0].midi + state.transpose);
  $('your-note').textContent = '—';
  $('pitch-advice').textContent = 'Sing a clear “ah” to find your note';
  $('cents-reading').textContent = '— cents';
  chart.setSong(state.song, state.transpose, Number($('tolerance').value));
  refreshControls();
}

function scheduleBacking(position) {
  audio.stopAll();
  const context = audio.context;
  if (!context) return;
  const now = context.currentTime;
  const scheduleTone = (midi, start, duration, gain, type) => {
    const end = state.origin + start + duration;
    if (end <= now) return;
    const when = Math.max(now + .015, state.origin + start);
    if (end - when > .025) audio.playTone(midi + state.transpose, when, end - when, gain, type);
  };
  // An original synth backing. Every oscillator is scheduled on the audio clock.
  for (const chord of state.song.chords) {
    chord.midis.forEach((midi, i) => scheduleTone(midi, chord.start + i * .035, chord.duration * .85, .035, 'sine'));
    scheduleTone(chord.midis[0] - 12, chord.start, chord.duration * .7, .065, 'sine');
  }
  if ($('guide-toggle').checked || state.mode === 'demo') {
    state.song.notes.forEach(note => scheduleTone(note.midi, note.start, note.duration, state.mode === 'demo' ? .15 : .11, 'triangle'));
  }
  const beat = 60 / state.song.bpm;
  for (let b = 0; b < Math.ceil(state.song.duration / beat); b++) {
    const when = state.origin + b * beat;
    if (when > now + .01) audio.playClick(when, b % 4 === 0);
  }
  audio.setVolume(state.muted ? 0 : Number($('volume').value) / 100);
}

async function start(mode) {
  if (state.busy || state.status === 'playing' || state.status === 'paused') return;
  state.busy = true;
  const operation = ++state.operation;
  notice();
  refreshControls();
  try {
    await audio.unlock();
    if (operation !== state.operation) return;
    if (mode === 'mic') {
      state.requestingMicrophone = true;
      refreshControls();
      await audio.enableMicrophone();
    }
    else audio.disableMicrophone();
    if (operation !== state.operation) return;
    state.requestingMicrophone = false;
    state.mode = mode;
    state.scoreSession = new ScoreSession(state.song, { transpose: state.transpose, tolerance: Number($('tolerance').value), octaveFlexible: $('octave-toggle').checked });
    state.origin = audio.context.currentTime + .2;
    state.position = 0;
    state.lastSample = 0;
    state.points = [];
    state.status = 'playing';
    state.phrase = -1;
    state.sample = { frequency: null, midi: null, rms: 0, clarity: 0 };
    $('score-label').textContent = mode === 'demo' ? 'DEMO SCORE' : 'SCORE';
    $('mode-badge').textContent = mode === 'demo' ? 'DEMO · SIMULATED SINGER' : 'LIVE · YOUR VOICE';
    $('mode-badge').className = `mode-badge ${mode === 'demo' ? 'demo' : 'live'}`;
    scheduleBacking(0);
    announce(`${mode === 'demo' ? 'Demo' : 'Microphone'} performance. ${state.song.title}. Four beats to begin.`);
  } catch (error) {
    if (operation !== state.operation) return;
    audio.disableMicrophone();
    state.status = 'idle';
    notice(error.code === 'MICROPHONE_CANCELLED' ? 'Microphone request cancelled. Try the demo whenever you like.' : `${error.message} You can still use Try the demo.`);
  } finally {
    if (operation === state.operation) { state.busy = false; state.requestingMicrophone = false; refreshControls(); }
  }
}

async function pauseResume() {
  if (state.busy) return;
  if (state.status === 'playing') {
    state.position = Math.max(0, audio.context.currentTime - state.origin);
    state.status = 'paused';
    audio.stopAll();
    $('mode-badge').textContent = 'PAUSED · TAKE A BREATH';
    $('countdown').hidden = true;
    refreshControls();
  } else if (state.status === 'paused') {
    state.busy = true;
    const operation = ++state.operation;
    refreshControls();
    try {
      await audio.unlock();
      if (operation !== state.operation) return;
      if (state.mode === 'mic' && !audio.microphoneEnabled) {
        state.requestingMicrophone = true;
        refreshControls();
        await audio.enableMicrophone();
      }
      if (operation !== state.operation) return;
      state.requestingMicrophone = false;
      state.origin = audio.context.currentTime - state.position;
      state.status = 'playing';
      scheduleBacking(state.position);
      $('mode-badge').textContent = state.mode === 'demo' ? 'DEMO · SIMULATED SINGER' : 'LIVE · YOUR VOICE';
      notice();
    } catch (error) { if (operation === state.operation) notice(error.message); }
    finally { if (operation === state.operation) { state.busy = false; state.requestingMicrophone = false; refreshControls(); } }
  }
}

function stop(reset = true) {
  state.operation++;
  state.busy = false;
  state.requestingMicrophone = false;
  audio.stopAll();
  audio.disableMicrophone();
  state.status = 'idle';
  state.position = 0;
  state.sample = { frequency: null, midi: null, rms: 0, clarity: 0 };
  $('countdown').hidden = true;
  if (reset) resetDisplay();
  else refreshControls();
}

function showFeedback(event) {
  if (event.kind === 'miss') return;
  const names = { perfect: 'PERFECT', good: 'IN THE GROOVE', sustain: 'BEAUTIFUL HOLD', streak: `${event.combo || state.scoreSession.combo} NOTE STREAK`, fever: 'STAR POWER' };
  $('feedback-label').textContent = names[event.kind] || event.label;
  $('feedback-points').textContent = event.points ? `+${Math.round(event.points).toLocaleString()} POINTS` : 'DOUBLE POINTS · 6 SECONDS';
  $('feedback').classList.add('show');
  state.feedbackUntil = performance.now() + (event.kind === 'fever' || event.kind === 'streak' ? 1600 : 750);
  stage.burst(event.kind);
  if (['fever', 'streak', 'sustain'].includes(event.kind)) announce(`${event.label}${event.points ? `. ${event.points} bonus points.` : ''}`);
}

function renderLyrics(time) {
  const first = state.song.notes[0].start;
  if (time < first && state.status === 'playing') {
    const count = Math.max(1, Math.ceil((first - Math.max(0, time)) / (60 / state.song.bpm)));
    $('countdown').hidden = false;
    if (state.countdown !== String(count)) { $('countdown').textContent = count; state.countdown = String(count); }
    $('lyric-cue').textContent = 'TAKE A BREATH · YOU’RE UP NEXT';
    $('current-lyric').textContent = state.song.phrases[0].text;
    $('next-lyric').textContent = 'Follow the melody. Humming counts too.';
    return;
  }
  $('countdown').hidden = true;
  const phrase = getPhraseAt(state.song, time);
  if (!phrase) {
    if (time > state.song.phrases.at(-1).end) {
      $('lyric-cue').textContent = 'LET IT ECHO';
      $('current-lyric').textContent = 'That was your universe.';
      $('next-lyric').textContent = 'Your encore is coming up…';
    }
    return;
  }
  if (state.phrase !== phrase.index) {
    state.phrase = phrase.index;
    $('current-lyric').replaceChildren();
    state.song.notes.filter(n => n.phrase === phrase.index).forEach((note, i) => {
      if (i) $('current-lyric').append(' ');
      const span = document.createElement('span');
      span.className = 'lyric-word';
      span.dataset.note = note.index;
      span.textContent = note.lyric;
      $('current-lyric').append(span);
    });
    $('next-lyric').textContent = state.song.phrases[phrase.index + 1]?.text || 'One last little light.';
    $('lyric-cue').textContent = state.song.title.toUpperCase();
  }
  document.querySelectorAll('.lyric-word').forEach(span => {
    const note = state.song.notes[Number(span.dataset.note)];
    span.classList.toggle('active', time >= note.start && time < note.start + note.duration);
    span.classList.toggle('past', time >= note.start + note.duration);
  });
}

function processSample() {
  if (state.status !== 'playing') {
    if (audio.microphoneEnabled) state.sample = audio.sample();
    return;
  }
  const time = Math.max(0, audio.context.currentTime - state.origin);
  state.position = time;
  let scoredTime, midi, rms, clarity;
  if (state.mode === 'demo') {
    scoredTime = time;
    const dt = Math.min(.12, Math.max(0, time - state.lastSample));
    const note = getNoteAt(state.song, Math.max(0, time - dt / 2), state.transpose);
    const error = note ? .12 * Math.sin(time * 9) + .045 * Math.sin(time * 3) + (note.index % 19 === 12 ? .8 : 0) : 0;
    midi = note ? note.midi + error : null;
    rms = note ? .08 + .035 * Math.sin(time * 5) : .005;
    clarity = note ? .99 : 0;
    state.sample = { midi, frequency: midiToHz(midi), rms, clarity };
  } else {
    const sample = audio.sample();
    state.sample = sample;
    scoredTime = Math.max(0, sample.time - state.origin - Number($('latency').value) / 1000);
    midi = sample.midi;
  }
  const dt = Math.min(.15, Math.max(0, scoredTime - state.lastSample));
  const events = state.scoreSession.update(scoredTime, midi, dt);
  state.lastSample = Math.max(state.lastSample, scoredTime);
  let plotMidi = midi;
  const target = getNoteAt(state.song, scoredTime, state.transpose);
  if (Number.isFinite(plotMidi) && $('octave-toggle').checked && target) {
    plotMidi -= 12 * Math.round((plotMidi - target.midi) / 12);
  }
  state.points.push({ time: scoredTime, midi: plotMidi });
  state.points = state.points.filter(p => p.time >= time - 12);
  if (events.length) {
    const priorities = { fever: 5, streak: 4, sustain: 3, perfect: 2, good: 1, miss: 0 };
    showFeedback(events.sort((a, b) => (priorities[b.kind] || 0) - (priorities[a.kind] || 0))[0]);
  }
  if (time >= state.song.duration + .15) finish();
}

function updateReadouts() {
  const session = state.scoreSession;
  const sample = state.sample;
  const time = state.position;
  $('input-level').style.width = `${audio.microphoneEnabled || (state.mode === 'demo' && state.status === 'playing') ? clamp((sample.rms || 0) * 550, 0, 100) : 0}%`;
  if (audio.microphoneEnabled !== state.micWasOn) {
    syncMic();
    if (state.status === 'playing' && state.mode === 'mic' && !audio.microphoneEnabled) {
      pauseResume();
      notice('The microphone disconnected. Reconnect it and press Resume.');
    }
  }
  $('your-note').textContent = noteName(sample.midi);
  if (!session) {
    if (audio.microphoneEnabled && Number.isFinite(sample.midi)) {
      $('pitch-advice').textContent = 'Mic is working. Ready to sing?';
      $('cents-reading').textContent = `${Math.round(sample.frequency)} Hz`;
    }
    return;
  }
  $('score').textContent = formatScore(session.score);
  $('accuracy').innerHTML = `${Math.round(session.accuracy * 100)}<small>%</small>`;
  $('combo').innerHTML = `${session.combo}<small> notes</small>`;
  $('multiplier').textContent = `×${session.multiplier * (session.feverActive ? 2 : 1)}`;
  const feverPercent = Math.round(session.fever * 100);
  $('fever-fill').style.width = `${feverPercent}%`;
  $('fever-percent').textContent = session.feverActive ? '2× POINTS' : `${feverPercent}%`;
  $('fever-label').textContent = session.feverActive ? '✧ STAR POWER ACTIVE' : '✧ STAR POWER';
  document.querySelector('.fever-meter').setAttribute('aria-valuenow', String(feverPercent));
  document.querySelector('.stage-panel').classList.toggle('fever', session.feverActive);
  const assessment = session.lastAssessment;
  $('target-note').textContent = noteName(assessment.targetMidi);
  const advice = { perfect: 'Right on the note. Keep it there.', good: 'You’re in tune. Keep going.', flat: 'A little higher', sharp: 'A little lower', 'no-voice': 'Sing a steady vowel', rest: 'Breathe. The next note is coming.' };
  $('pitch-advice').textContent = state.status === 'paused' ? 'Paused · your stage will wait' : advice[assessment.grade];
  $('cents-reading').textContent = Number.isFinite(assessment.cents) ? `${assessment.cents >= 0 ? '+' : '−'}${Math.abs(Math.round(assessment.cents))} cents` : '— cents';
  $('elapsed').textContent = formatTime(Math.min(time, state.song.duration));
  const progress = clamp(time / state.song.duration * 100, 0, 100);
  $('song-progress-fill').style.width = `${progress}%`;
  document.querySelector('.song-progress').setAttribute('aria-valuenow', String(Math.round(progress)));
  if (state.status === 'playing') renderLyrics(time);
  chart.update(time, state.points, session.history);
}

function finish() {
  if (state.status !== 'playing') return;
  const result = state.scoreSession.finish();
  state.status = 'complete';
  state.position = state.song.duration;
  audio.stopAll();
  audio.disableMicrophone();
  saveBest(result);
  $('mode-badge').textContent = state.mode === 'demo' ? 'DEMO COMPLETE' : 'PERFORMANCE COMPLETE';
  $('countdown').hidden = true;
  $('result-mode').textContent = state.mode === 'demo' ? 'DEMO · SIMULATED PERFORMANCE' : 'YOUR ENCORE';
  $('results-title').textContent = result.accuracy >= .9 ? 'You’re a supernova.' : result.accuracy >= .6 ? 'You made stardust.' : 'Every voice starts somewhere.';
  $('result-song').textContent = `${state.song.title} · ${result.rank}`;
  $('result-score').textContent = result.score.toLocaleString();
  $('result-accuracy').textContent = `${Math.round(result.accuracy * 100)}%`;
  $('result-streak').textContent = result.maxCombo;
  $('result-perfect').textContent = result.perfectNotes;
  $('result-advice').textContent = state.mode === 'demo' ? 'Those were simulated notes. Your turn? Put on headphones, choose a comfortable range, and start singing.' : result.accuracy >= .8 ? 'Your pitch was shining. Try a tighter pitch window, or take on Star Sprint.' : 'Try Moonlight Echo at a comfortable octave. A steady hum counts just as much as singing the words.';
  $('results-dialog').showModal();
  const width = $('result-chart').clientWidth || 380;
  const d3 = window.d3;
  d3.select($('result-chart')).selectAll('*').remove();
  const svg = d3.select($('result-chart')).append('svg').attr('width', '100%').attr('height', 55).attr('viewBox', `0 0 ${width} 55`).attr('role', 'img').attr('aria-label', 'Each bar shows the fraction of a note sung on pitch, from zero to one hundred percent');
  svg.append('title').text('Your accuracy, one note at a time');
  const x = d3.scaleBand().domain(result.history.map(h => h.index)).range([0, width]).padding(.25);
  svg.selectAll('rect').data(result.history).join('rect').attr('x', h => x(h.index)).attr('width', x.bandwidth()).attr('y', h => 50 - h.coverage * 43).attr('height', h => 3 + h.coverage * 43).attr('rx', 2).attr('fill', h => h.grade === 'perfect' ? '#7fffe0' : h.grade === 'good' ? '#b994f4' : '#665270');
  announce(`${state.mode === 'demo' ? 'Demo complete' : 'Performance complete'}. ${result.score} points. ${Math.round(result.accuracy * 100)} percent on pitch.`);
  refreshControls();
}

$('start-button').addEventListener('click', () => start('mic'));
$('demo-button').addEventListener('click', () => start('demo'));
$('pause-button').addEventListener('click', pauseResume);
$('stop-button').addEventListener('click', () => stop());
$('mic-button').addEventListener('click', async () => {
  if (state.requestingMicrophone) {
    stop();
    notice('Microphone request cancelled. No audio was recorded.');
    return;
  }
  if (state.busy) return;
  if (audio.microphoneEnabled) {
    if (state.status === 'playing' && state.mode === 'mic') await pauseResume();
    audio.disableMicrophone();
    state.sample = { frequency: null, midi: null, rms: 0, clarity: 0 };
    syncMic();
    return;
  }
  if (state.status === 'playing' && state.mode === 'demo') stop();
  const operation = ++state.operation;
  state.busy = true; state.requestingMicrophone = true; refreshControls(); notice();
  try {
    await audio.enableMicrophone();
    if (operation === state.operation) notice('Mic ready. Try a clear “ah”, then press Start singing. Use headphones to keep the guide out of your mic.');
  }
  catch (error) { if (operation === state.operation) notice(`${error.message} Try the demo while you check your input.`); }
  finally { if (operation === state.operation) { state.busy = false; state.requestingMicrophone = false; refreshControls(); } }
});
$('transpose').addEventListener('change', () => { state.transpose = Number($('transpose').value); resetDisplay(); });
$('tolerance').addEventListener('input', () => { $('tolerance-value').textContent = `±${$('tolerance').value} cents`; chart.setSong(state.song, state.transpose, Number($('tolerance').value)); });
$('latency').addEventListener('input', () => { $('latency-value').textContent = `${$('latency').value} ms`; });
$('volume').addEventListener('input', () => { $('volume-value').textContent = `${$('volume').value}%`; audio.setVolume(state.muted ? 0 : Number($('volume').value) / 100); });
$('guide-toggle').addEventListener('change', () => { if (state.status === 'playing') scheduleBacking(state.position); });
$('sound-button').addEventListener('click', () => {
  state.muted = !state.muted;
  audio.setVolume(state.muted ? 0 : Number($('volume').value) / 100);
  $('sound-button').textContent = state.muted ? 'Sound off' : 'Sound on';
  $('sound-button').setAttribute('aria-label', state.muted ? 'Unmute accompaniment' : 'Mute accompaniment');
  $('sound-button').setAttribute('aria-pressed', String(state.muted));
});
document.querySelectorAll('[data-theme]').forEach(button => button.addEventListener('click', () => {
  stage.setTheme(button.dataset.theme);
  $('stage-theme-label').textContent = button.dataset.theme.toUpperCase();
  document.querySelectorAll('[data-theme]').forEach(b => { b.classList.toggle('selected', b === button); b.setAttribute('aria-pressed', String(b === button)); });
}));
$('motion-toggle').checked = reducedMotion.matches;
$('motion-toggle').addEventListener('change', () => stage.setReducedMotion($('motion-toggle').checked));
reducedMotion.addEventListener('change', event => { $('motion-toggle').checked = event.matches; stage.setReducedMotion(event.matches); });
$('help-button').addEventListener('click', () => {
  if (state.status === 'playing') pauseResume();
  $('help-dialog').showModal();
});
document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
$('again-button').addEventListener('click', () => { $('results-dialog').close(); stop(); $('start-button').focus(); });
document.addEventListener('keydown', event => {
  if (event.code === 'Space' && !event.repeat && !document.querySelector('dialog[open]') && !['INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'SUMMARY'].includes(document.activeElement?.tagName) && ['playing', 'paused'].includes(state.status)) {
    event.preventDefault(); pauseResume();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (state.status === 'playing') pauseResume();
    audio.disableMicrophone();
    syncMic();
  }
});
window.addEventListener('pagehide', () => { audio.stopAll(); audio.disableMicrophone(); });

function frame(timestamp) {
  const delta = Math.min(.05, (timestamp - (state.lastFrame || timestamp)) / 1000);
  state.lastFrame = timestamp;
  if (timestamp >= state.nextUi) {
    processSample();
    updateReadouts();
    state.nextUi = timestamp + 1000 / 30;
  }
  if (timestamp > state.feedbackUntil) $('feedback').classList.remove('show');
  const session = state.scoreSession;
  const target = getNoteAt(state.song, state.position, state.transpose);
  stage.update({
    time: timestamp / 1000, delta,
    energy: clamp((state.sample.rms || 0) * 7, 0, 1),
    accuracy: session?.lastAssessment?.accuracy || 0,
    combo: session?.combo || 0, fever: Boolean(session?.feverActive && state.status === 'playing'),
    playing: state.status === 'playing',
    pitch: state.sample.midi, targetPitch: target?.midi,
  });
  requestAnimationFrame(frame);
}

showBest();
resetDisplay();
$('open-game-tab').hidden = window.self === window.top;
if (stage.fallback) notice('Your browser is using the 2D stage. Pitch detection and all scoring still work.');
requestAnimationFrame(frame);
