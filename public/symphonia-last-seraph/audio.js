// Original procedural sound design. No recordings or game audio are used.
// The AudioContext is created only by unlock(), called from a user gesture.
export function createAudio() {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let enabled = false;
  let disposed = false;
  let nextBeat = 0;
  let beat = 0;
  const voices = new Set();
  const lastEvent = new Map();
  const MAX_VOICES = 24;
  const midi = (note) => 440 * 2 ** ((note - 69) / 12);

  async function unlock() {
    if (disposed) return false;
    try {
      if (!ctx) {
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Audio) return false;
        ctx = new Audio({ latencyHint: 'interactive' });
        master = ctx.createGain();
        master.gain.value = 0;
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -14;
        limiter.knee.value = 20;
        limiter.ratio.value = 5;
        limiter.attack.value = 0.008;
        limiter.release.value = 0.2;
        master.connect(limiter).connect(ctx.destination);
        noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
        const samples = noiseBuffer.getChannelData(0);
        let previous = 0;
        for (let i = 0; i < samples.length; i++) {
          // Low-amplitude, softly filtered noise for sword and wind swishes.
          previous = (previous + (Math.random() * 2 - 1) * 0.14) / 1.14;
          samples[i] = previous;
        }
        nextBeat = ctx.currentTime + 0.1;
      }
      if (ctx.state === 'suspended') await ctx.resume();
      if (ctx.state !== 'running') return false;
      if (enabled) master.gain.setTargetAtTime(0.38, ctx.currentTime, 0.04);
      return true;
    } catch {
      enabled = false;
      return false;
    }
  }

  function setEnabled(value) {
    if (disposed) return false;
    enabled = Boolean(value && ctx && ctx.state !== 'closed');
    if (master && ctx) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(enabled ? 0.38 : 0, ctx.currentTime, 0.04);
      if (enabled) nextBeat = ctx.currentTime + 0.12;
    }
    return enabled;
  }

  function canPlay() {
    return enabled && !disposed && ctx?.state === 'running' && voices.size < MAX_VOICES;
  }

  function connectVoice(source, gain, extras = []) {
    const voice = { source, gain, extras };
    voices.add(voice);
    source.onended = () => {
      voices.delete(voice);
      try { source.disconnect(); gain.disconnect(); } catch { /* Already disposed. */ }
      for (const node of extras) { try { node.disconnect(); } catch { /* Already disposed. */ } }
    };
    return voice;
  }

  function tone(frequency, duration = 0.25, volume = 0.1, delay = 0, type = 'sine', endFrequency = null) {
    if (!canPlay()) return;
    const start = ctx.currentTime + Math.max(0, delay);
    const length = Math.min(2.4, Math.max(0.04, duration));
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(35, frequency), start);
    if (endFrequency) osc.frequency.exponentialRampToValueAtTime(Math.max(35, endFrequency), start + length);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + Math.min(0.018, length * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(master);
    connectVoice(osc, gain);
    osc.start(start);
    osc.stop(start + length + 0.03);
  }

  function swish(duration = 0.18, volume = 0.12, frequency = 2500) {
    if (!canPlay() || !noiseBuffer) return;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.playbackRate.value = Math.max(0.6, Math.min(2, 0.24 / duration));
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 0.65;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter).connect(gain).connect(master);
    connectVoice(source, gain, [filter]);
    source.start();
    source.stop(now + duration + 0.02);
  }

  function notes(sequence, { volume = 0.07, gap = 0.085, duration = 0.55, type = 'sine' } = {}) {
    sequence.forEach((note, i) => tone(midi(note), duration, volume, gap * i, type));
  }

  function emit(event) {
    if (!canPlay() || !event?.type) return;
    const now = ctx.currentTime;
    const interval = event.type === 'damage' ? 0.13 : event.type === 'attack' ? 0.09 : 0.07;
    const key = `${event.type}:${event.actor || ''}`;
    if (now - (lastEvent.get(key) ?? -99) < interval) return;
    lastEvent.set(key, now);

    switch (event.type) {
      case 'start':
        notes([62, 69, 74, 77], { gap: 0.09, volume: 0.09, duration: 0.6 });
        break;
      case 'attack':
        swish(0.13, 0.16, 2600);
        tone(410, 0.09, 0.035, 0, 'triangle', 220);
        break;
      case 'damage':
        if (event.target !== 'mithos') tone(108, 0.15, 0.1, 0, 'triangle', 65);
        break;
      case 'dodge':
        swish(0.21, 0.09, 1700);
        break;
      case 'cast': {
        const root = ({ fire: 62, water: 65, wind: 69, earth: 50, lightning: 74, ice: 77, light: 74, heal: 69 })[event.element] ?? 62;
        notes([root, root + 7, root + 12], { gap: 0.07, volume: 0.045, duration: 0.38 });
        break;
      }
      case 'impact':
        if (event.element === 'lightning') {
          swish(0.25, 0.2, 4300);
          tone(130, 0.3, 0.15, 0, 'triangle', 48);
          notes([86, 81], { volume: 0.035, duration: 0.2 });
        } else if (event.element === 'fire' || event.element === 'earth') {
          swish(0.3, 0.18, event.element === 'fire' ? 700 : 350);
          tone(100, 0.3, 0.12, 0, 'sine', 40);
        } else if (event.element === 'ice' || event.element === 'light') {
          notes([81, 86, 89], { volume: 0.045, gap: 0.035, duration: 0.45 });
        } else if (event.element === 'wind' || event.element === 'water') {
          swish(0.3, 0.14, 1100);
          tone(600, 0.22, 0.04, 0, 'sine', 320);
        } else {
          tone(170, 0.13, 0.09, 0, 'triangle', 70);
        }
        break;
      case 'heal':
        notes([74, 77, 81], { volume: 0.045, gap: 0.08, duration: 0.5 });
        break;
      case 'phase':
        notes([50, 57, 62, 65], { volume: 0.09, gap: 0.14, duration: 1.25, type: 'triangle' });
        tone(midi(38), 1.5, 0.07);
        break;
      case 'stagger':
        notes([86, 81, 74], { volume: 0.07, gap: 0.04, duration: 0.4 });
        break;
      case 'unison':
        notes([62, 65, 69, 74, 77, 81, 86], { volume: 0.08, gap: 0.085, duration: 0.9 });
        tone(midi(38), 1.5, 0.08);
        break;
      case 'victory':
        notes([74, 77, 81, 79, 86], { volume: 0.11, gap: 0.19, duration: 1.2 });
        break;
      case 'defeat':
        notes([65, 62, 57, 50], { volume: 0.075, gap: 0.25, duration: 1.1 });
        break;
      default:
        break;
    }
  }

  function update(_dt, state) {
    if (!canPlay() || !state || state.status === 'paused' || state.status === 'defeat' || state.status === 'victory') return;
    const now = ctx.currentTime;
    if (now < nextBeat) return;
    // One quiet note per update; never catch up a queue after a background tab.
    const phrase = [62, 69, 74, 77, 69, 65, 74, 69, 60, 67, 72, 76, 67, 64, 72, 67];
    const index = beat++ % phrase.length;
    tone(midi(phrase[index]), 1.05, 0.018, 0, 'sine');
    if (index % 8 === 0) tone(midi(phrase[index] - 24), 1.8, 0.025, 0, 'sine');
    nextBeat = now + (state.status === 'playing' ? 0.43 : 0.65);
  }

  function dispose() {
    disposed = true;
    enabled = false;
    for (const voice of voices) {
      try { voice.source.stop(); voice.source.disconnect(); voice.gain.disconnect(); } catch { /* Already ended. */ }
      for (const extra of voice.extras) { try { extra.disconnect(); } catch { /* Already ended. */ } }
    }
    voices.clear();
    lastEvent.clear();
    try { ctx?.close().catch(() => {}); } catch { /* Context already closed. */ }
    ctx = null;
    master = null;
    noiseBuffer = null;
  }

  return { get enabled() { return enabled; }, unlock, setEnabled, emit, update, dispose };
}
