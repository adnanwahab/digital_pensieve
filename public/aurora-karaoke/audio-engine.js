/**
 * Microphone pitch tracking and a small, scheduled Web Audio instrument.
 * Audio is processed in this browser only; microphone samples are never sent out.
 * No browser globals are accessed until KaraokeAudio is used.
 */

const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
let downsampled = new Float64Array(2048);
let yinDifference = new Float64Array(1024);

export function midiToHz(midi) {
  return Number.isFinite(midi) ? 440 * 2 ** ((midi - 69) / 12) : null;
}

export function hzToMidi(frequency) {
  return Number.isFinite(frequency) && frequency > 0
    ? 69 + 12 * Math.log2(frequency / 440)
    : null;
}

export function noteName(midi) {
  if (!Number.isFinite(midi)) return '—';
  const rounded = Math.round(midi);
  return NOTE_NAMES[((rounded % 12) + 12) % 12] + (Math.floor(rounded / 12) - 1);
}

/** Difference in musical cents. Octave-equivalent mode accepts either register. */
export function centsDifference(measuredHz, targetHz, octaveEquivalent = false) {
  if (!(measuredHz > 0) || !(targetHz > 0) || !Number.isFinite(measuredHz + targetHz)) return null;
  const cents = 1200 * Math.log2(measuredHz / targetHz);
  return octaveEquivalent ? ((cents + 600) % 1200 + 1200) % 1200 - 600 : cents;
}

/**
 * YIN: difference function → cumulative mean normalization → first good trough.
 * Downsampling to about 12–15 kHz keeps the work small enough for a 30 Hz UI.
 * A mean removal and RMS gate reject DC offsets and silence. The YIN threshold
 * rejects aperiodic sound rather than giving every sound a musical note.
 * Intended for one voice/instrument, not polyphonic music or speaker mixes.
 */
export function detectPitch(samples, sampleRate, options = {}) {
  const { minHz = 65, maxHz = 1100, threshold = 0.15, rmsGate = 0.008 } = options;
  const empty = { frequency: null, clarity: 0, rms: 0 };
  if (!samples || samples.length < 64 || !(sampleRate > 0) || !Number.isFinite(sampleRate)) return empty;
  if (!(minHz > 0) || !(maxHz > minHz) || !(threshold > 0 && threshold < 1)) return empty;

  const stride = Math.max(1, Math.floor(sampleRate / 12000));
  const count = Math.floor(samples.length / stride);
  const effectiveRate = sampleRate / stride;
  if (downsampled.length < count) downsampled = new Float64Array(count);

  // Average neighboring samples before decimation; the microphone graph also
  // applies a low-pass filter. This avoids picking a single aliased input sample.
  let sum = 0;
  for (let i = 0; i < count; i++) {
    let value = 0;
    const offset = i * stride;
    for (let k = 0; k < stride; k++) value += samples[offset + k];
    value /= stride;
    downsampled[i] = value;
    sum += value;
  }
  const mean = sum / count;
  let squareSum = 0;
  for (let i = 0; i < count; i++) {
    const centered = downsampled[i] - mean;
    downsampled[i] = centered;
    squareSum += centered * centered;
  }
  const rms = Math.sqrt(squareSum / count);
  if (!Number.isFinite(rms) || rms < rmsGate) return { ...empty, rms: Number.isFinite(rms) ? rms : 0 };

  // A fixed comparison window prevents long candidate periods receiving an
  // artificial advantage from having fewer difference terms.
  const minTau = Math.max(2, Math.floor(effectiveRate / maxHz));
  const maxTau = Math.min(Math.ceil(effectiveRate / minHz), Math.floor(count / 2) - 1);
  if (maxTau <= minTau) return { ...empty, rms };
  if (yinDifference.length < maxTau + 2) yinDifference = new Float64Array(maxTau + 2);
  const windowSize = count - maxTau - 1;
  yinDifference[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau + 1; tau++) {
    let difference = 0;
    for (let i = 0; i < windowSize; i++) {
      const delta = downsampled[i] - downsampled[i + tau];
      difference += delta * delta;
    }
    runningSum += difference;
    yinDifference[tau] = runningSum > 1e-20 ? difference * tau / runningSum : 1;
  }

  let candidate = -1;
  let best = 1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    best = Math.min(best, yinDifference[tau]);
    if (yinDifference[tau] < threshold) {
      // Continue down this trough, but do not jump ahead to a later harmonic.
      while (tau < maxTau && yinDifference[tau + 1] < yinDifference[tau]) tau++;
      candidate = tau;
      break;
    }
  }
  if (candidate < 0) return { frequency: null, clarity: Math.max(0, 1 - best), rms };

  const before = yinDifference[candidate - 1];
  const center = yinDifference[candidate];
  const after = yinDifference[candidate + 1];
  const denominator = before - 2 * center + after;
  const shift = Math.abs(denominator) > 1e-12 ? 0.5 * (before - after) / denominator : 0;
  const refinedTau = candidate + Math.max(-0.5, Math.min(0.5, shift));
  const frequency = effectiveRate / refinedTau;
  const clarity = Math.max(0, Math.min(1, 1 - center));
  if (!Number.isFinite(frequency) || frequency < minHz || frequency > maxHz) return { frequency: null, clarity, rms };
  return { frequency, clarity, rms };
}

function microphoneFailure(message, { name = 'Error', code, cause } = {}) {
  const error = new Error(message, cause ? { cause } : undefined);
  error.name = name;
  if (code) error.code = code;
  return error;
}

function microphoneContext() {
  let embedded = false;
  let policyBlocked = false;
  try { embedded = Boolean(globalThis.window && globalThis.window.self !== globalThis.window.top); } catch { embedded = true; }
  // Chrome exposes featurePolicy; newer implementations may use permissionsPolicy.
  // Absence of this optional diagnostic API does not imply that access is denied.
  try {
    const policy = globalThis.document?.permissionsPolicy || globalThis.document?.featurePolicy;
    policyBlocked = policy?.allowsFeature?.('microphone') === false;
  } catch { /* Unsupported policy introspection: let getUserMedia decide. */ }
  return { embedded, policyBlocked };
}

function cancelledMicrophoneError() {
  return microphoneFailure('Microphone request cancelled.', { name: 'AbortError', code: 'MICROPHONE_CANCELLED' });
}

function blockedMicrophoneError() {
  return microphoneFailure('This page’s permissions policy blocks the microphone. Open Aurora Karaoke in its own HTTPS tab to try microphone access there.', {
    name: 'NotAllowedError', code: 'MICROPHONE_POLICY_BLOCKED',
  });
}

function microphoneError(error) {
  const { embedded, policyBlocked } = microphoneContext();
  if (policyBlocked && ['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(error?.name)) {
    const failure = blockedMicrophoneError();
    failure.cause = error;
    return failure;
  }
  const deniedMessage = embedded
    ? 'Microphone access was not allowed in this embedded view. Open Aurora Karaoke in its own tab and allow the microphone if prompted; browser permission or the embedding page may be blocking it.'
    : 'Microphone access was not allowed. Check this site’s microphone permission and your system’s microphone access for this browser, then try again.';
  const messages = {
    NotAllowedError: deniedMessage,
    PermissionDeniedError: deniedMessage,
    NotFoundError: 'No available microphone was found. Connect or enable an audio input and try again.',
    DevicesNotFoundError: 'No available microphone was found. Connect or enable an audio input and try again.',
    NotReadableError: 'The microphone could not be opened. Check your audio input and whether another app or a system setting is blocking it.',
    TrackStartError: 'The microphone could not be opened. Check your audio input and whether another app or a system setting is blocking it.',
    SecurityError: 'This browser page cannot use the microphone. Open the game in its own HTTPS tab.',
    AbortError: 'Microphone startup was interrupted. Try again when your audio input is ready.',
    OverconstrainedError: 'No microphone supports the requested audio settings. Choose another input and try again.',
    InvalidStateError: 'This page is not active. Return to the game tab and try the microphone again.',
  };
  return microphoneFailure(messages[error?.name] || 'Could not start the microphone. Check your browser and audio input settings.', {
    name: error?.name || 'Error', code: `MICROPHONE_${error?.name || 'ERROR'}`, cause: error,
  });
}

export class KaraokeAudio {
  constructor() {
    this._context = null;
    this._master = null;
    this._volume = 0.65;
    this._stream = null;
    this._source = null;
    this._highpass = null;
    this._lowpass = null;
    this._analyser = null;
    this._micSink = null;
    this._samples = null;
    this._microphoneGeneration = 0;
    this._microphonePromise = null;
    this._cancelMicrophoneRequest = null;
    this._scheduled = new Set();
  }

  get context() { return this._context; }
  get microphoneEnabled() { return Boolean(this._stream?.active && this._analyser); }
  get microphonePending() { return Boolean(this._microphonePromise); }

  /** Call from a click/tap handler to satisfy the browser's audio policy. */
  async unlock() {
    if (!this._context || this._context.state === 'closed') {
      const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AudioContextClass) throw new Error('This browser does not support Web Audio. Try a current Chrome, Safari, or Firefox browser.');
      this._context = new AudioContextClass({ latencyHint: 'interactive' });
      this._master = this._context.createGain();
      this._master.gain.value = this._volume;
      this._master.connect(this._context.destination);
    }
    if (this._context.state !== 'running') await this._context.resume();
    return this._context;
  }

  async enableMicrophone() {
    if (this.microphoneEnabled) return this._stream;
    if (this._microphonePromise) return this._microphonePromise;
    const generation = ++this._microphoneGeneration;
    let cancel;
    const cancelled = new Promise((_, reject) => {
      cancel = () => reject(cancelledMicrophoneError());
    });
    // Browsers may leave their permission prompt unanswered indefinitely.
    // Cancel our waiting UI immediately, while _openMicrophone still owns and
    // stops any stream the browser grants after that cancellation.
    const pending = Promise.race([this._openMicrophone(generation), cancelled]);
    this._microphonePromise = pending;
    this._cancelMicrophoneRequest = cancel;
    try {
      const stream = await pending;
      if (generation !== this._microphoneGeneration) throw cancelledMicrophoneError();
      return stream;
    } finally {
      if (this._microphonePromise === pending) {
        this._microphonePromise = null;
        this._cancelMicrophoneRequest = null;
      }
    }
  }

  async _openMicrophone(generation) {
    if (globalThis.isSecureContext === false) {
      throw microphoneFailure('Microphone access needs HTTPS or localhost. Open the game in a secure browser tab.', { name: 'SecurityError', code: 'MICROPHONE_INSECURE_CONTEXT' });
    }
    if (microphoneContext().policyBlocked) throw blockedMicrophoneError();
    if (!globalThis.navigator?.mediaDevices?.getUserMedia) {
      throw microphoneFailure('Microphone access is unavailable here. Open the game in its own HTTPS browser tab.', { name: 'NotSupportedError', code: 'MICROPHONE_UNAVAILABLE' });
    }
    const context = await this.unlock();
    if (generation !== this._microphoneGeneration) throw cancelledMicrophoneError();
    let stream;
    try {
      stream = await globalThis.navigator.mediaDevices.getUserMedia({
        video: false,
        audio: {
          channelCount: 1,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
    } catch (error) {
      if (generation !== this._microphoneGeneration) throw cancelledMicrophoneError();
      throw microphoneError(error);
    }
    if (generation !== this._microphoneGeneration) {
      stream.getTracks().forEach(track => track.stop());
      throw cancelledMicrophoneError();
    }

    const createdNodes = [];
    try {
      const source = context.createMediaStreamSource(stream);
      createdNodes.push(source);
      const highpass = context.createBiquadFilter();
      createdNodes.push(highpass);
      highpass.type = 'highpass';
      highpass.frequency.value = 50;
      highpass.Q.value = 0.707;
      const lowpass = context.createBiquadFilter();
      createdNodes.push(lowpass);
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 2600;
      lowpass.Q.value = 0.707;
      const analyser = context.createAnalyser();
      createdNodes.push(analyser);
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0;
      const silentSink = context.createGain();
      createdNodes.push(silentSink);
      silentSink.gain.value = 0;
      // Pull the graph without ever playing the microphone through speakers.
      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(analyser);
      analyser.connect(silentSink);
      silentSink.connect(context.destination);
      stream.getAudioTracks().forEach(track => track.addEventListener('ended', () => {
        if (this._stream === stream) this.disableMicrophone();
      }, { once: true }));
      this._stream = stream;
      this._source = source;
      this._highpass = highpass;
      this._lowpass = lowpass;
      this._analyser = analyser;
      this._micSink = silentSink;
      this._samples = new Float32Array(analyser.fftSize);
      return stream;
    } catch (error) {
      createdNodes.forEach(node => { try { node.disconnect(); } catch { /* Partially connected graph. */ } });
      stream.getTracks().forEach(track => track.stop());
      throw new Error('The microphone connected, but audio processing could not start. Reload the page and try again.', { cause: error });
    }
  }

  disableMicrophone() {
    this._microphoneGeneration++;
    const cancel = this._cancelMicrophoneRequest;
    this._microphonePromise = null;
    this._cancelMicrophoneRequest = null;
    cancel?.();
    const stream = this._stream;
    this._stream = null;
    for (const node of [this._source, this._highpass, this._lowpass, this._analyser, this._micSink]) {
      try { node?.disconnect(); } catch { /* Already disconnected. */ }
    }
    this._source = this._highpass = this._lowpass = this._analyser = this._micSink = this._samples = null;
    stream?.getTracks().forEach(track => track.stop());
  }

  sample() {
    if (!this._analyser || !this._samples || !this.microphoneEnabled) {
      return { frequency: null, clarity: 0, rms: 0, midi: null, time: this._context?.currentTime || 0 };
    }
    this._analyser.getFloatTimeDomainData(this._samples);
    const result = detectPitch(this._samples, this._context.sampleRate);
    // The estimate describes the center of this audio window, not its end.
    const time = Math.max(0, this._context.currentTime - this._samples.length / (2 * this._context.sampleRate));
    return { ...result, midi: hzToMidi(result.frequency), time };
  }

  setVolume(volume) {
    if (!Number.isFinite(volume)) return this._volume;
    this._volume = Math.max(0, Math.min(1, volume));
    if (this._master && this._context?.state !== 'closed') {
      this._master.gain.setTargetAtTime(this._volume, this._context.currentTime, 0.015);
    }
    return this._volume;
  }

  /** Schedule one synthetic note on the AudioContext clock. */
  playTone(midi, when, duration, volume = 0.1, type = 'sine') {
    const context = this._context;
    const frequency = midiToHz(midi);
    if (!context || context.state === 'closed' || !(frequency > 0) || !(duration > 0) || !Number.isFinite(duration)) return null;
    const start = Math.max(context.currentTime + 0.002, Number.isFinite(when) ? when : context.currentTime);
    const end = start + duration;
    const attack = Math.min(0.012, duration * 0.2);
    const release = Math.min(0.08, duration * 0.25);
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = ['sine', 'triangle', 'square', 'sawtooth'].includes(type) ? type : 'sine';
    oscillator.frequency.setValueAtTime(frequency, start);
    const level = Number.isFinite(volume) ? Math.max(0, Math.min(0.6, volume)) : 0.1;
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(level, start + attack);
    envelope.gain.setValueAtTime(level, Math.max(start + attack, end - release));
    envelope.gain.linearRampToValueAtTime(0, end);
    oscillator.connect(envelope);
    envelope.connect(this._master);
    const entry = { oscillator, envelope, start };
    this._scheduled.add(entry);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
      this._scheduled.delete(entry);
    };
    oscillator.start(start);
    oscillator.stop(end + 0.015);
    return oscillator;
  }

  playClick(when, strong = false) {
    return this.playTone(hzToMidi(strong ? 1320 : 880), when, 0.035, strong ? 0.065 : 0.04, 'sine');
  }

  /** Stop scheduled backing notes. Microphone state is intentionally separate. */
  stopAll() {
    if (!this._context) return;
    const now = this._context.currentTime;
    for (const entry of this._scheduled) {
      try {
        entry.envelope.gain.cancelScheduledValues(now);
        entry.envelope.gain.setValueAtTime(entry.start > now ? 0 : entry.envelope.gain.value, now);
        entry.envelope.gain.linearRampToValueAtTime(0, now + 0.012);
        entry.oscillator.stop(now + 0.015);
      } catch { /* An ended oscillator needs no further action. */ }
    }
    this._scheduled.clear();
  }

  async destroy() {
    this.disableMicrophone();
    this.stopAll();
    if (this._context && this._context.state !== 'closed') await this._context.close();
  }
}
