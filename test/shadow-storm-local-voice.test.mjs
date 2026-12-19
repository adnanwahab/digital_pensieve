import { describe, expect, test } from 'bun:test';
import { createHash, webcrypto } from 'node:crypto';
import { downloadModel, LOCAL_GRAMMAR, LocalVoiceController } from '../public/shadow-storm/local-voice.js';

const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function harness(options = {}) {
  const states = [], commands = [], transcripts = [], contexts = [], streams = [], recognizers = [];
  let captures = 0, loads = 0;
  const node = kind => ({ kind, connections: [], disconnects: 0, connect(target) { this.connections.push(target); return target; }, disconnect() { this.disconnects++; } });
  const makeStream = () => {
    const track = { stops: 0, stop() { this.stops++; } };
    const stream = { track, getTracks: () => [track] }; streams.push(stream); return stream;
  };
  class AudioContext {
    constructor() { this.sampleRate = 48000; this.destination = node('destination'); this.closes = 0; this.nodes = []; contexts.push(this); }
    resume() { return options.resume || Promise.resolve(); }
    close() { this.closes++; return Promise.resolve(); }
    createMediaStreamSource(stream) { const source = node('source'); source.stream = stream; this.nodes.push(source); return source; }
    createGain() { const gain = node('gain'); gain.gain = { value: 1 }; this.nodes.push(gain); return gain; }
    createScriptProcessor(size, inputs, outputs) { const processor = node('processor'); Object.assign(processor, { size, inputs, outputs }); this.nodes.push(processor); return processor; }
    createBuffer(channels, length, sampleRate) { return { channels, length, sampleRate, copyToChannel(data, channel) { this.data = new Float32Array(data); this.channel = channel; } }; }
  }
  class KaldiRecognizer {
    constructor(sampleRate, grammar) { this.sampleRate = sampleRate; this.grammar = JSON.parse(grammar); this.handlers = {}; this.accepted = []; this.removes = 0; recognizers.push(this); }
    on(type, handler) { this.handlers[type] = handler; }
    setWords(value) { this.words = value; }
    acceptWaveformFloat(samples, sampleRate) { if (options.feedError) throw new Error('worker stopped'); this.accepted.push({ samples, sampleRate }); }
    acceptWaveform(buffer) { this.accepted.push({ buffer }); }
    remove() { this.removes++; }
    result(text) { this.handlers.result?.({ result: { text } }); }
  }
  if (options.audioBufferFallback) KaldiRecognizer.prototype.acceptWaveformFloat = undefined;
  const model = { KaldiRecognizer, terminations: 0, terminate() { this.terminations++; } };
  const host = {
    AudioContext,
    Worker: class {}, WebAssembly: {},
    navigator: { mediaDevices: { getUserMedia() { captures++; return options.capture ? options.capture() : Promise.resolve(makeStream()); } } },
    ...options.host,
  };
  const controller = new LocalVoiceController({
    host,
    modelLoader: progress => { loads++; return options.modelLoader ? options.modelLoader(progress, model, loads) : Promise.resolve(model); },
    onState: state => states.push(state), onCommand: command => commands.push(command), onTranscript: transcript => transcripts.push(transcript),
  });
  const process = samples => {
    const processor = contexts.at(-1).nodes.find(item => item.kind === 'processor');
    processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => samples } });
  };
  return { controller, host, model, states, commands, transcripts, contexts, streams, recognizers, makeStream, process, get captures() { return captures; }, get loads() { return loads; } };
}

describe('Shadow Storm on-device voice', () => {
  test('no model, audio context, or microphone is requested before an explicit start', async () => {
    const h = harness(); expect(h.controller.supported).toBe(true);
    expect(h.loads).toBe(0); expect(h.captures).toBe(0); expect(h.contexts).toHaveLength(0);
    expect(await h.controller.start()).toBe(true);
    expect(h.loads).toBe(1); expect(h.captures).toBe(1);
    expect(h.states.at(-1)).toMatchObject({ state: 'listening', engine: 'local' });
    h.controller.stop();
  });

  test('stopping a pending model preparation prevents later microphone capture and progress', async () => {
    const pending = deferred(); let progress;
    const h = harness({ modelLoader: callback => { progress = callback; return pending.promise; } });
    const starting = h.controller.start(); await flush();
    progress(.35); expect(h.states.at(-1)).toMatchObject({ state: 'loading', progress: .35 });
    expect(h.captures).toBe(0); h.controller.stop(); const stateCount = h.states.length;
    progress(.7); pending.resolve(h.model);
    expect(await starting).toBe(false); expect(h.captures).toBe(0);
    expect(h.states).toHaveLength(stateCount); expect(h.controller.listening).toBe(false);
    expect(h.contexts[0].closes).toBeGreaterThanOrEqual(1);
    // Keeping the downloaded model is allowed; the next explicit click reuses it.
    expect(await h.controller.start()).toBe(true); expect(h.loads).toBe(1); h.controller.stop();
  });

  test('a microphone that resolves after stop is immediately released without starting recognition', async () => {
    const pending = deferred(); const h = harness({ capture: () => pending.promise });
    const starting = h.controller.start(); await flush(); expect(h.captures).toBe(1);
    h.controller.stop(); const lateStream = h.makeStream(); pending.resolve(lateStream);
    expect(await starting).toBe(false); expect(lateStream.track.stops).toBeGreaterThanOrEqual(1);
    expect(h.recognizers).toHaveLength(0); expect(h.controller.listening).toBe(false);
    expect(h.states.at(-1).state).toBe('off');
  });

  test('final local transcripts dispatch spell and named-squad actions through the shared parser', async () => {
    const h = harness(); await h.controller.start(); const recognizer = h.recognizers[0];
    recognizer.result('[unk]'); recognizer.result('racing gun'); recognizer.result('one thousand shadow clones');
    recognizer.result('bravo use substitution'); recognizer.result('charlie transform'); recognizer.result('good evening');
    expect(h.commands).toEqual([
      { type: 'cast', ability: 'rasengan' }, { type: 'cast', ability: 'clones' },
      { type: 'order', order: 'substitution', group: 'bravo' }, { type: 'order', order: 'henge', group: 'charlie' },
    ]);
    expect(h.transcripts.at(-1)).toEqual({ text: 'good evening', matched: false, engine: 'local' });
    expect(recognizer.grammar).toEqual([...LOCAL_GRAMMAR]); expect(recognizer.grammar).toContain('[unk]');
    h.controller.stop();
  });

  test('float PCM forwards the real microphone sample rate and isolates input buffers', async () => {
    const h = harness(); await h.controller.start(); const recognizer = h.recognizers[0];
    expect(recognizer.sampleRate).toBe(48000); expect(recognizer.words).toBe(true);
    const samples = new Float32Array([.1, -.2, .3, 0]); h.process(samples);
    expect(recognizer.accepted).toHaveLength(1); expect(recognizer.accepted[0].sampleRate).toBe(48000);
    expect(recognizer.accepted[0].samples).toBeInstanceOf(Float32Array);
    samples[0] = 1; expect(recognizer.accepted[0].samples[0]).toBeCloseTo(.1);
    const mute = h.contexts[0].nodes.find(item => item.kind === 'gain'); expect(mute.gain.value).toBe(0);
    h.controller.stop();
  });

  test('older recognition APIs receive a correctly sampled mono AudioBuffer', async () => {
    const h = harness({ audioBufferFallback: true }); await h.controller.start(); h.process(new Float32Array([.2, -.2]));
    const { buffer } = h.recognizers[0].accepted[0];
    expect(buffer.sampleRate).toBe(48000); expect(buffer.channels).toBe(1); expect(buffer.length).toBe(2); expect(buffer.channel).toBe(0);
    expect([...buffer.data]).toEqual([...new Float32Array([.2, -.2])]); h.controller.stop();
  });

  test('stop disconnects every audio node, closes capture, and ignores stale results across restart', async () => {
    const h = harness(); await h.controller.start(); const context = h.contexts[0], oldRecognizer = h.recognizers[0];
    const lateResult = oldRecognizer.handlers.result, oldProcessor = context.nodes.find(item => item.kind === 'processor'), lateAudio = oldProcessor.onaudioprocess;
    h.controller.stop();
    expect(context.nodes.every(item => item.disconnects === 1)).toBe(true);
    expect(context.closes).toBe(1); expect(h.streams[0].track.stops).toBe(1); expect(oldRecognizer.removes).toBe(1);
    expect(oldProcessor.onaudioprocess).toBeNull(); expect(h.controller.listening).toBe(false);
    await h.controller.start(); lateResult({ result: { text: 'shadow clones' } }); lateAudio({ inputBuffer: { getChannelData: () => new Float32Array([1]) } });
    expect(h.commands).toHaveLength(0); expect(oldRecognizer.accepted).toHaveLength(0); expect(h.controller.listening).toBe(true);
    h.recognizers[1].result('alpha flank'); expect(h.commands.at(-1)).toEqual({ type: 'order', order: 'flank', group: 'alpha' });
    h.controller.destroy(); expect(h.model.terminations).toBe(1); expect(await h.controller.start()).toBe(false);
  });

  test('a failed model load can be retried by the next explicit start', async () => {
    const h = harness({ modelLoader: (_progress, model, attempt) => attempt === 1 ? Promise.reject(new Error('Model download interrupted.')) : Promise.resolve(model) });
    expect(await h.controller.start()).toBe(false);
    expect(h.states.at(-1)).toMatchObject({ state: 'error', engine: 'local', code: 'local-error' });
    expect(h.captures).toBe(0); expect(h.controller.loading).toBe(false);
    expect(await h.controller.start()).toBe(true); expect(h.loads).toBe(2); expect(h.captures).toBe(1); h.controller.stop();
  });

  test('microphone denial reports a permission error and leaves no active audio', async () => {
    const denied = Object.assign(new Error('denied'), { name: 'NotAllowedError' });
    const h = harness({ capture: () => Promise.reject(denied) });
    expect(await h.controller.start()).toBe(false); expect(h.states.at(-1)).toMatchObject({ state: 'error', code: 'not-allowed' });
    expect(h.recognizers).toHaveLength(0); expect(h.contexts[0].closes).toBeGreaterThanOrEqual(1); expect(h.controller.listening).toBe(false);
  });

  test('a failed audio worker feed stops capture rather than retaining an active microphone', async () => {
    const h = harness({ feedError: true }); await h.controller.start(); h.process(new Float32Array([.1]));
    expect(h.controller.listening).toBe(false); expect(h.streams[0].track.stops).toBe(1);
    expect(h.states.at(-1)).toMatchObject({ state: 'error', code: 'local-error' });
  });
});

function downloadHarness({ parts = [new Uint8Array([1, 2, 3]), new Uint8Array([4, 5])], manifestStatus = 200, partStatus = 200, mutateManifest, streamed = true } = {}) {
  const manifest = {
    totalBytes: parts.reduce((total, part) => total + part.byteLength, 0),
    parts: parts.map((part, i) => ({ file: `model.part${i}`, bytes: part.byteLength, sha256: createHash('sha256').update(part).digest('hex') })),
  };
  mutateManifest?.(manifest);
  const requests = [], progress = [];
  const host = { Blob, crypto: webcrypto, async fetch(url, options) {
    requests.push({ url: url.href, options });
    if (url.href.endsWith('manifest.json')) return Response.json(manifest, { status: manifestStatus });
    const index = Number(url.pathname.match(/part(\d+)$/)?.[1]);
    if (!streamed) return { ok: partStatus < 400, arrayBuffer: async () => parts[index].buffer };
    return new Response(parts[index], { status: partStatus });
  } };
  return { host, manifest, requests, progress, run: () => downloadModel(host, value => progress.push(value)) };
}

describe('Shadow Storm local model downloads', () => {
  test('downloads authenticated same-origin assets, reports progress, and joins verified chunks', async () => {
    const h = downloadHarness(); const blob = await h.run();
    expect(blob.type).toBe('application/gzip'); expect(blob.size).toBe(5);
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([1, 2, 3, 4, 5]);
    expect(h.progress).toEqual([.6, 1]); expect(h.requests).toHaveLength(3);
    expect(h.requests[0].options.cache).toBe('no-cache'); expect(h.requests[1].options.cache).toBe('force-cache');
    expect(h.requests.every(request => request.url.includes('/shadow-storm/vendor/voice/'))).toBe(true);
    expect(new URL(h.requests[1].url).searchParams.get('v')).toBe(h.manifest.parts[0].sha256);
    expect(new URL(h.requests[2].url).searchParams.get('v')).toBe(h.manifest.parts[1].sha256);
  });

  test('nonstreaming responses receive the same size and hash checks', async () => {
    const h = downloadHarness({ streamed: false }); const blob = await h.run();
    expect(blob.size).toBe(5); expect(h.progress.at(-1)).toBe(1);
  });

  test('authentication failures and missing chunks fail before a model can be accepted', async () => {
    const unauthenticated = downloadHarness({ manifestStatus: 401 });
    await expect(unauthenticated.run()).rejects.toThrow(/information could not load/i); expect(unauthenticated.requests).toHaveLength(1);
    const failedPart = downloadHarness({ partStatus: 403 });
    await expect(failedPart.run()).rejects.toThrow(/download failed/i); expect(failedPart.requests).toHaveLength(2);
    const incomplete = downloadHarness({ mutateManifest: manifest => manifest.parts = [] });
    await expect(incomplete.run()).rejects.toThrow(/incomplete/i);
  });

  test('truncated model chunks and equal-length corruption are rejected', async () => {
    const truncated = downloadHarness({ mutateManifest: manifest => manifest.parts[0].bytes++ });
    await expect(truncated.run()).rejects.toThrow(/interrupted/i);
    const corrupted = downloadHarness({ mutateManifest: manifest => manifest.parts[0].sha256 = '0'.repeat(64) });
    await expect(corrupted.run()).rejects.toThrow(/integrity/i);
  });
});
