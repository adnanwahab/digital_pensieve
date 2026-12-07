import { parseCommand } from './voice.js?v=3';

const ASSET_ROOT = new URL('./vendor/voice/', import.meta.url);
const PHRASES = [
  'racing gun', 'spiral sphere', 'ninja stars', 'throwing stars', 'sure can', 'fireball', 'fire ball',
  'substitution', 'substitute', 'henge', 'transform', 'disguise', 'shadow clone', 'shadow clones',
  'a thousand shadow clones', 'one thousand shadow clones', 'summon clones',
  'select all', 'select all clones', 'select everyone', 'clear selection',
  'select alpha', 'select bravo', 'select charlie',
];
const CLONE_ORDERS = ['attack', 'follow', 'follow me', 'defend', 'defend me', 'flank', 'scatter', 'substitution', 'use substitution', 'transform', 'disguise', 'regroup'];
for (const group of ['alpha', 'bravo', 'charlie', 'clones', 'all clones', 'everyone', 'selected clones', 'these clones']) {
  for (const order of CLONE_ORDERS) PHRASES.push(`${group} ${order}`);
}
PHRASES.push('attack', 'follow', 'follow me', 'defend', 'defend me', 'flank', 'scatter', 'regroup');
for (const number of ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']) {
  for (const prefix of ['group', 'control group']) {
    PHRASES.push(`${prefix} ${number}`, `select ${prefix} ${number}`, `assign selection to ${prefix} ${number}`, `assign ${prefix} ${number}`, `make these ${prefix} ${number}`, `add selection to ${prefix} ${number}`);
    for (const order of CLONE_ORDERS) PHRASES.push(`${prefix} ${number} ${order}`);
  }
}
// [unk] lets unrelated conversation be ignored rather than forcing a spell.
export const LOCAL_GRAMMAR = Object.freeze([...PHRASES, '[unk]']);

let runtimePromise;
async function loadRuntime(host) {
  if (host.Vosk) return host.Vosk;
  if (!runtimePromise) runtimePromise = (async () => {
    const response = await host.fetch(new URL('manifest.json', ASSET_ROOT), { cache: 'no-cache' });
    if (!response.ok) throw new Error('Voice runtime information could not load.');
    const manifest = await response.json();
    return new Promise((resolve, reject) => {
    const script = host.document.createElement('script');
    const url = new URL('vosk.js', ASSET_ROOT); url.searchParams.set('v', manifest.library.sha256);
    script.src = url.href; script.async = true;
    script.onload = () => host.Vosk ? resolve(host.Vosk) : reject(new Error('Voice runtime unavailable.'));
    script.onerror = () => { script.remove(); reject(new Error('Voice runtime download failed.')); };
    host.document.head.append(script);
    });
  })().catch(error => { runtimePromise = null; throw error; });
  return runtimePromise;
}

export async function downloadModel(host, onProgress = () => {}) {
  const response = await host.fetch(new URL('manifest.json', ASSET_ROOT), { cache: 'no-cache' });
  if (!response.ok) throw new Error('Voice model information could not load.');
  const manifest = await response.json();
  if (!Array.isArray(manifest.parts) || !manifest.parts.length) throw new Error('Voice model is incomplete.');
  let loaded = 0; const total = manifest.totalBytes;
  const parts = [];
  for (const part of manifest.parts) {
    const url = new URL(part.file, ASSET_ROOT); if (part.sha256) url.searchParams.set('v', part.sha256);
    const result = await host.fetch(url, { cache: 'force-cache' });
    if (!result.ok) throw new Error('Voice model download failed.');
    const chunks = []; let bytes = 0;
    if (result.body?.getReader) {
      const reader = result.body.getReader();
      try {
        for (;;) {
          const { value, done } = await reader.read(); if (done) break;
          chunks.push(value); bytes += value.byteLength; loaded += value.byteLength;
          onProgress(Math.min(1, loaded / total));
        }
      } finally { reader.releaseLock(); }
    } else {
      const value = new Uint8Array(await result.arrayBuffer()); chunks.push(value); bytes = value.byteLength; loaded += bytes;
      onProgress(Math.min(1, loaded / total));
    }
    if (bytes !== part.bytes) throw new Error('Voice model download was interrupted.');
    const blob = new host.Blob(chunks, { type: 'application/octet-stream' });
    if (part.sha256 && host.crypto?.subtle) {
      const digest = await host.crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
      const hash = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
      if (hash !== part.sha256) throw new Error('Voice model integrity check failed.');
    }
    parts.push(blob);
  }
  return new host.Blob(parts, { type: 'application/gzip' });
}

export class LocalVoiceController {
  constructor({ onCommand = () => {}, onState = () => {}, onTranscript = () => {}, host = globalThis, modelLoader = null } = {}) {
    this.host = host; this.onCommand = onCommand; this.onState = onState; this.onTranscript = onTranscript;
    this.supported = !!(host.navigator?.mediaDevices?.getUserMedia && (host.AudioContext || host.webkitAudioContext) && host.Worker && host.WebAssembly);
    this.listening = false; this.loading = false; this._wanted = false; this._epoch = 0; this._destroyed = false;
    this._model = null; this._modelPromise = null; this._modelLoader = modelLoader;
    this._stream = this._context = this._source = this._processor = this._mute = this._recognizer = null;
  }
  _state(state, message, extra = {}) { this.onState({ state, message, engine: 'local', ...extra }); }
  async prepare() {
    if (this._model) return this._model;
    if (!this._modelPromise) {
      this._modelPromise = (async () => {
        const progress = value => {
          if (this._wanted && !this._destroyed) this._state('loading', `Downloading on-device voice · ${Math.round(value * 100)}%`, { progress: value });
        };
        if (this._modelLoader) return this._modelLoader(progress);
        const [runtime, blob] = await Promise.all([loadRuntime(this.host), downloadModel(this.host, progress)]);
        if (this._wanted) this._state('loading', 'Preparing on-device voice…', { progress: 1 });
        const url = this.host.URL.createObjectURL(blob);
        try {
          return await new Promise((resolve, reject) => {
            const model = new runtime.Model(url, -1);
            const timeout = this.host.setTimeout(() => { model.terminate?.(); reject(new Error('Voice model took too long to initialize.')); }, 90000);
            model.on('load', event => { this.host.clearTimeout(timeout); if (event.result) resolve(model); else { model.terminate?.(); reject(new Error('Voice model could not initialize.')); } });
            model.on('error', event => { this.host.clearTimeout(timeout); model.terminate?.(); reject(new Error(`Voice model could not initialize: ${event.error || event.message || 'worker error'}`)); });
          });
        }
        finally { this.host.URL.revokeObjectURL(url); }
      })().then(model => {
        if (this._destroyed) { model.terminate?.(); throw new Error('Voice was closed.'); }
        this._model = model; return model;
      }).catch(error => { this._modelPromise = null; throw error; });
    }
    return this._modelPromise;
  }
  _release() {
    if (this._processor) { this._processor.onaudioprocess = null; if (this._processor.port) this._processor.port.onmessage = null; }
    for (const node of [this._source, this._processor, this._mute]) { try { node?.disconnect(); } catch {} }
    this._stream?.getTracks().forEach(track => track.stop());
    try { this._recognizer?.remove(); } catch {}
    try { this._context?.close()?.catch?.(() => {}); } catch {}
    this._stream = this._context = this._source = this._processor = this._mute = this._recognizer = null;
    this.listening = false;
  }
  async start() {
    if (this._destroyed) return false;
    if (this._wanted) return true;
    if (!this.supported) { this._state('unavailable', 'On-device voice needs microphone access and WebAssembly. Open the game in a current browser.'); return false; }
    const epoch = ++this._epoch; this._wanted = true; this.loading = true;
    const valid = () => epoch === this._epoch && this._wanted && !this._destroyed;
    this._state('loading', this._model ? 'Starting microphone…' : 'Loading on-device voice…', { progress: this._model ? 1 : 0 });
    let stream, context;
    try {
      // Resume Web Audio during the user's click; no microphone is captured while the model downloads.
      const Audio = this.host.AudioContext || this.host.webkitAudioContext;
      context = new Audio(); this._context = context;
      await context.resume();
      const model = await this.prepare();
      if (!valid()) return false;
      stream = await this.host.navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      if (!valid()) { stream.getTracks().forEach(track => track.stop()); return false; }
      this._stream = stream;
      const recognizer = new model.KaldiRecognizer(context.sampleRate, JSON.stringify(LOCAL_GRAMMAR));
      this._recognizer = recognizer; recognizer.setWords?.(true);
      recognizer.on('result', event => {
        if (!valid()) return;
        const text = event.result?.text?.replace(/\[unk\]/g, '').trim(); if (!text) return;
        const action = parseCommand(text); this.onTranscript({ text, matched: !!action, engine: 'local' });
        if (action) this.onCommand(action);
      });
      recognizer.on('error', () => { if (valid()) this._fail(epoch, 'On-device voice stopped. Press the microphone to restart.'); });
      const feed = samples => {
        if (!valid()) return;
        try {
          if (recognizer.acceptWaveformFloat) recognizer.acceptWaveformFloat(samples, context.sampleRate);
          else { const buffer = context.createBuffer(1, samples.length, context.sampleRate); buffer.copyToChannel(samples, 0); recognizer.acceptWaveform(buffer); }
        } catch { this._fail(epoch, 'On-device voice stopped. Press the microphone to restart.'); }
      };
      this._source = context.createMediaStreamSource(stream);
      this._mute = context.createGain(); this._mute.gain.value = 0;
      if (context.audioWorklet && this.host.AudioWorkletNode) {
        await context.audioWorklet.addModule(new URL('./voice-worklet.js', import.meta.url));
        if (!valid()) return false;
        this._processor = new this.host.AudioWorkletNode(context, 'shadow-storm-microphone');
        this._processor.port.onmessage = event => feed(event.data);
        this._processor.onprocessorerror = () => { if (valid()) this._fail(epoch, 'Microphone processing stopped. Press the microphone to restart.'); };
      } else {
        this._processor = context.createScriptProcessor(4096, 1, 1);
        this._processor.onaudioprocess = event => feed(new Float32Array(event.inputBuffer.getChannelData(0)));
      }
      this._source.connect(this._processor); this._processor.connect(this._mute); this._mute.connect(context.destination);
      this.loading = false; this.listening = true;
      this._state('listening', 'On-device voice ready. Say “Shadow clones” or “Alpha, attack”.');
      return true;
    } catch (error) {
      if (!valid()) return false;
      const denied = error?.name === 'NotAllowedError' || error?.name === 'SecurityError';
      const message = denied ? 'Microphone permission is blocked. Allow the microphone for this game, then try again.'
        : error?.name === 'NotFoundError' ? 'No microphone was found. Connect one and try again.'
        : `${error?.message || 'On-device voice could not start.'} Press the microphone to retry.`;
      this._fail(epoch, message, denied ? 'not-allowed' : 'local-error');
      return false;
    } finally {
      if (!valid()) { if (stream && stream !== this._stream) stream.getTracks().forEach(track => track.stop()); if (context && context !== this._context) { try { context.close()?.catch?.(() => {}); } catch {} } }
    }
  }
  _fail(epoch, message, code = 'local-error') {
    if (epoch !== this._epoch || this._destroyed) return;
    this._epoch++; this._wanted = false; this.loading = false; this._release(); this._state('error', message, { code });
  }
  stop() { this._epoch++; this._wanted = false; this.loading = false; this._release(); if (!this._destroyed) this._state('off', 'Voice casting off.'); }
  toggle() { if (this._wanted) { this.stop(); return false; } return this.start(); }
  destroy() { this.stop(); this._destroyed = true; this._model?.terminate?.(); this._model = null; }
}
