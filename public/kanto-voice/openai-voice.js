import { getMicrophonePreflight, microphoneCaptureError } from './voice.js';

const noop = () => {};
const HARD_MAX_BYTES = 524288;
const HARD_MAX_SECONDS = 8;
const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];

/**
 * One explicitly requested audio clip at a time. Clips live in memory and go
 * only to the same-origin endpoint, which holds the OpenAI key on the server.
 * stop() always discards/cancels; finish() submits at most once. Switching
 * providers, hiding the tab, or leaving the page calls stop(), never finish().
 */
export class OpenAIVoiceController {
  constructor({onTranscript = noop, onState = noop, onEnergy = noop, fetchImpl} = {}) {
    this.onTranscript = onTranscript;
    this.onState = onState;
    this.onEnergy = onEnergy;
    this.fetch = fetchImpl || ((...args) => globalThis.fetch(...args));
    this.config = {configured: false, maxAudioBytes: HARD_MAX_BYTES, maxSeconds: HARD_MAX_SECONDS, accessCodeRequired: false};
    this._session = null;
    this._generation = 0;
    this._state = 'idle';
    this._destroyed = false;
    this._visibilityHandler = () => {
      if (globalThis.document?.hidden && this.active) this.stop('OpenAI voice cancelled when the game moved into the background.');
    };
    this._pageHideHandler = () => this.stop();
    globalThis.document?.addEventListener('visibilitychange', this._visibilityHandler);
    globalThis.addEventListener?.('pagehide', this._pageHideHandler);
  }

  get supported() { return Boolean(globalThis.navigator?.mediaDevices?.getUserMedia && globalThis.MediaRecorder); }
  get active() { return Boolean(this._session); }
  get recording() { return this._state === 'listening'; }

  setConfig(config = {}) {
    const seconds = Number(config.maxSeconds);
    const bytes = Number(config.maxAudioBytes);
    this.config = {
      configured: config.configured === true,
      model: typeof config.model === 'string' ? config.model : '',
      maxSeconds: Number.isFinite(seconds) && seconds > 0 ? Math.min(HARD_MAX_SECONDS, seconds) : HARD_MAX_SECONDS,
      maxAudioBytes: Number.isFinite(bytes) && bytes > 0 ? Math.min(HARD_MAX_BYTES, Math.floor(bytes)) : HARD_MAX_BYTES,
      accessCodeRequired: config.accessCodeRequired === true,
    };
  }

  _emit(state, message, details = {}) {
    this._state = state;
    this.onState({state, message, provider: 'openai', ...details});
  }

  async start({consent = false, accessCode = ''} = {}) {
    if (this._destroyed || this.active) return false;
    if (!consent) {
      this._emit('error', 'First allow this game to send your short voice command to OpenAI for transcription.', {stage: 'consent', code: 'consent-required'});
      return false;
    }
    if (!this.config.configured) {
      this._emit('error', 'OpenAI voice is not configured on this museum server. Browser voice and typed commands are still available.', {stage: 'config', code: 'not-configured'});
      return false;
    }
    if (this.config.accessCodeRequired && !String(accessCode).trim()) {
      this._emit('error', 'Enter the museum voice access code before recording.', {stage: 'access', code: 'access-code-required'});
      return false;
    }
    if (!this.supported) {
      this._emit('unsupported', 'This browser cannot record a voice command. Try Browser voice or type a command.', {stage: 'capture', code: 'recording-unsupported'});
      return false;
    }
    const preflight = getMicrophonePreflight();
    if (preflight) { this._emit('error', preflight.message, preflight); return false; }

    const session = {
      generation: ++this._generation, cancelled: false, finishRequested: false, submitted: false,
      chunks: [], bytes: 0, stream: null, recorder: null, context: null, source: null, analyser: null,
      frame: null, limitTimer: null, progressTimer: null, requestTimer: null, abort: null,
      started: 0, lastSpeech: 0, heardSpeech: false, energy: 0,
      accessCode: this.config.accessCodeRequired ? String(accessCode).trim().slice(0, 256) : '',
      config: {...this.config},
    };
    this._session = session;
    this._emit('starting', 'Allow microphone access. Recording starts after permission is granted.', {stage: 'capture'});
    // Create/resume audio analysis while the start button's gesture is active.
    const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (AudioContextClass) {
      try { session.context = new AudioContextClass(); session.context.resume().catch(noop); } catch {}
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}, video: false});
    } catch (error) {
      if (!this._isCurrent(session)) return false;
      const details = microphoneCaptureError(error);
      this._fail(session, details.message, details);
      return false;
    }
    if (!this._isCurrent(session)) {
      stream.getTracks().forEach(track => track.stop());
      return false;
    }
    session.stream = stream;
    for (const track of stream.getAudioTracks()) {
      track.addEventListener('ended', () => {
        if (this._isCurrent(session) && !session.finishRequested) this._fail(session, 'The microphone disconnected. This clip was discarded.', {stage: 'capture', code: 'device-disconnected'});
      }, {once: true});
    }
    try {
      const mimeType = MIME_TYPES.find(type => globalThis.MediaRecorder.isTypeSupported?.(type));
      session.recorder = new MediaRecorder(stream, {audioBitsPerSecond: 32000, ...(mimeType ? {mimeType} : {})});
      session.recorder.ondataavailable = event => {
        if (!this._isCurrent(session) || !event.data?.size) return;
        session.bytes += event.data.size;
        if (session.bytes > session.config.maxAudioBytes) {
          this._fail(session, 'The voice clip exceeded the size limit and was discarded. Try a shorter command.', {stage: 'recording', code: 'audio-too-large'});
          return;
        }
        session.chunks.push(event.data);
      };
      session.recorder.onerror = () => this._fail(session, 'The browser could not finish recording. The clip was discarded.', {stage: 'recording', code: 'recorder-error'});
      session.recorder.onstop = () => {
        if (!this._isCurrent(session)) return;
        if (session.finishRequested) void this._submit(session);
        else this._fail(session, 'Recording stopped before you finished. The clip was discarded.', {stage: 'recording', code: 'unexpected-recorder-stop'});
      };
      session.started = performance.now();
      session.recorder.start(250);
      this._emit('listening', `Recording your command. Finish & send, or pause after speaking; maximum ${session.config.maxSeconds} seconds.`, {stage: 'recording', elapsed: 0, maxSeconds: session.config.maxSeconds});
      this._startMeter(session);
      session.limitTimer = setTimeout(() => this.finish(), session.config.maxSeconds * 1000);
      session.progressTimer = setInterval(() => {
        if (!this._isCurrent(session) || session.finishRequested) return;
        const elapsed = Math.min(session.config.maxSeconds, (performance.now() - session.started) / 1000);
        this._emit('listening', `Recording ${elapsed.toFixed(1)} / ${session.config.maxSeconds}s. Finish & send, or pause after speaking.`, {stage: 'recording', elapsed, maxSeconds: session.config.maxSeconds});
      }, 250);
      return true;
    } catch (error) {
      this._fail(session, 'This browser could not create the audio recording. Try Browser voice or typed commands.', {stage: 'recording', code: error?.name || 'recorder-start-failed'});
      return false;
    }
  }

  _isCurrent(session) { return this._session === session && !session.cancelled && session.generation === this._generation; }

  _startMeter(session) {
    if (!session.context || session.context.state === 'closed') return;
    try {
      session.source = session.context.createMediaStreamSource(session.stream);
      session.analyser = session.context.createAnalyser();
      session.analyser.fftSize = 1024;
      session.source.connect(session.analyser);
      const samples = new Float32Array(session.analyser.fftSize);
      const tick = () => {
        if (!this._isCurrent(session) || session.finishRequested || !session.analyser) return;
        session.analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
        const rms = Math.sqrt(sum / samples.length);
        const now = performance.now();
        if (rms > 0.018) { session.heardSpeech = true; session.lastSpeech = now; }
        session.energy = session.energy * 0.72 + Math.min(1, Math.max(0, rms - 0.008) * 10) * 0.28;
        this.onEnergy(session.energy);
        if (session.heardSpeech && now - session.started > 1000 && now - session.lastSpeech > 1250) { this.finish(); return; }
        session.frame = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Manual finish and the hard duration timer still work without metering.
      try { session.source?.disconnect(); } catch {}
      session.source = null;
      session.analyser = null;
    }
  }

  /** Finish explicitly or after consented silence/max-duration detection. */
  finish() {
    const session = this._session;
    if (!session || !this._isCurrent(session) || session.finishRequested || this._state !== 'listening') return false;
    // If the event loop was stalled, discard instead of sending a long clip.
    if (performance.now() - session.started > session.config.maxSeconds * 1000 + 1000) {
      this._fail(session, 'The browser delayed the recording timer. This clip was discarded; try again.', {stage: 'recording', code: 'duration-exceeded'});
      return false;
    }
    session.finishRequested = true;
    this._emit('processing', 'Finishing the clip for OpenAI. You can still cancel.', {stage: 'finalizing'});
    try {
      session.recorder.stop();
      this._releaseCapture(session);
      return true;
    } catch {
      this._fail(session, 'The browser could not finish the clip. No audio was sent.', {stage: 'recording', code: 'recorder-stop-failed'});
      return false;
    }
  }

  async _submit(session) {
    if (!this._isCurrent(session) || session.submitted) return;
    session.submitted = true;
    const mimeType = session.recorder?.mimeType || session.chunks[0]?.type || 'audio/webm';
    this._detachRecorder(session);
    const clip = new Blob(session.chunks, {type: mimeType});
    session.chunks.length = 0;
    if (!clip.size || clip.size > session.config.maxAudioBytes) {
      this._fail(session, clip.size ? 'That voice clip was too large and was not sent.' : 'The recording was empty. Try again, or type a command.', {stage: 'recording', code: clip.size ? 'audio-too-large' : 'empty-audio'});
      return;
    }
    const extension = mimeType.includes('mp4') ? 'mp4' : mimeType.includes('ogg') ? 'ogg' : 'webm';
    const body = new FormData();
    body.append('file', clip, `voice-command.${extension}`);
    const headers = {};
    if (session.accessCode) headers['X-Kanto-Access-Code'] = session.accessCode;
    session.accessCode = '';
    session.abort = new AbortController();
    session.requestTimer = setTimeout(() => {
      if (this._isCurrent(session)) this._fail(session, 'OpenAI transcription took too long. The request was cancelled. You can try again.', {stage: 'transcription', code: 'request-timeout'});
    }, 35000);
    this._emit('processing', 'Transcribing with OpenAI. Microphone is off; cancel to ignore this request.', {stage: 'transcription'});
    try {
      const response = await this.fetch('/api/kanto-voice/transcribe', {method: 'POST', credentials: 'same-origin', headers, body, signal: session.abort.signal});
      const result = await response.json().catch(() => null);
      if (!this._isCurrent(session)) return;
      if (!response.ok || !result || typeof result.text !== 'string') {
        this._fail(session, typeof result?.error === 'string' ? result.error.slice(0, 280) : 'The transcription server could not process this clip. Try again, or type a command.', {stage: 'transcription', code: typeof result?.code === 'string' ? result.code.slice(0, 80) : `http-${response.status}`});
        return;
      }
      const text = result.text.trim().slice(0, 500);
      if (!text) {
        this._fail(session, 'No speech was recognized. Try a short Pokémon name or command.', {stage: 'transcription', code: 'no-speech'});
        return;
      }
      clearTimeout(session.requestTimer);
      session.requestTimer = null;
      session.abort = null;
      this._session = null;
      this._emit('idle', 'OpenAI command received. Microphone is off.', {stage: 'complete'});
      this.onTranscript(text, true);
    } catch (error) {
      if (!this._isCurrent(session)) return;
      this._fail(session, error?.name === 'AbortError' ? 'The transcription request was cancelled.' : 'The transcription server could not be reached. Check your connection, or type a command.', {stage: 'transcription', code: error?.name === 'AbortError' ? 'request-cancelled' : 'network'});
    }
  }

  _releaseCapture(session) {
    clearTimeout(session.limitTimer); clearInterval(session.progressTimer);
    session.limitTimer = null; session.progressTimer = null;
    if (session.frame !== null) cancelAnimationFrame(session.frame);
    session.frame = null;
    try { session.source?.disconnect(); } catch {}
    try { session.analyser?.disconnect(); } catch {}
    session.source = null; session.analyser = null;
    session.stream?.getTracks().forEach(track => track.stop());
    session.stream = null;
    if (session.context && session.context.state !== 'closed') session.context.close().catch(noop);
    session.context = null;
    this.onEnergy(0);
  }

  _detachRecorder(session) {
    const recorder = session.recorder;
    session.recorder = null;
    if (!recorder) return;
    recorder.ondataavailable = null; recorder.onstop = null; recorder.onerror = null;
    if (recorder.state !== 'inactive') { try { recorder.stop(); } catch {} }
  }

  _cleanup() {
    const session = this._session;
    this._session = null;
    ++this._generation;
    if (!session) return;
    session.cancelled = true;
    clearTimeout(session.requestTimer);
    session.abort?.abort(); session.abort = null;
    this._detachRecorder(session);
    this._releaseCapture(session);
    session.chunks.length = 0; session.accessCode = '';
  }

  _fail(session, message, details = {}) {
    if (session && !this._isCurrent(session)) return;
    this._cleanup();
    this._emit('error', message, details);
  }

  stop(message = 'OpenAI voice cancelled. Microphone is off; no new recording will be sent.') {
    this._cleanup();
    if (!this._destroyed) this._emit('idle', message, {stage: 'cancelled'});
  }

  destroy() {
    this._destroyed = true;
    this._cleanup();
    globalThis.document?.removeEventListener('visibilitychange', this._visibilityHandler);
    globalThis.removeEventListener?.('pagehide', this._pageHideHandler);
  }
}
