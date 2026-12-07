import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POKEMON } from '../public/kanto-voice/data/pokemon.js';
import { VoiceController, matchPokemon, parseCommand } from '../public/kanto-voice/voice.js';
import { OpenAIVoiceController } from '../public/kanto-voice/openai-voice.js';

const settle = () => new Promise(resolve => setImmediate(resolve));

async function withMicrophone(run, overrides = {}) {
  const originals = new Map();
  const capture = {opened: 0, stopped: 0, events: [], transcript: [], requests: []};
  const doc = new EventTarget();
  doc.hidden = false;
  doc.permissionsPolicy = {allowsFeature: () => true};
  const track = {stop() {capture.stopped++;}, addEventListener() {}};
  const stream = {getTracks: () => [track], getAudioTracks: () => [track]};
  class Recorder {
    static isTypeSupported(type) {return type.startsWith('audio/webm');}
    constructor(_stream, options) {this.state = 'inactive'; this.mimeType = options.mimeType || 'audio/webm';}
    start() {this.state = 'recording';}
    stop() {
      this.state = 'inactive';
      queueMicrotask(() => {
        this.ondataavailable?.({data: new Blob(['voice clip'], {type: this.mimeType})});
        this.onstop?.();
      });
    }
  }
  class Recognition {
    start() {this.onstart?.();}
    abort() {}
  }
  const replacements = {
    document: doc, navigator: {mediaDevices: {getUserMedia: async () => {capture.opened++;return stream;}}},
    MediaRecorder: Recorder, SpeechRecognition: Recognition,
    AudioContext: undefined, webkitAudioContext: undefined, isSecureContext: true,
    ...overrides,
  };
  for (const [key, value] of Object.entries(replacements)) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {value, configurable: true, writable: true});
  }
  const controllers = [];
  const create = (options = {}, config = {}) => {
    const controller = new OpenAIVoiceController({
      onState: state => capture.events.push(state),
      onTranscript: text => capture.transcript.push(text),
      fetchImpl: async (url, options) => {capture.requests.push({url, options});return {ok: true, status: 200, json: async () => ({text: 'Pikachu', provider: 'openai'})};},
      ...options,
    });
    controller.setConfig({configured: true, maxSeconds: 8, maxAudioBytes: 524288, ...config});
    controllers.push(controller);
    return controller;
  };
  try {await run({capture, stream, doc, create, controllers});}
  finally {
    for (const controller of controllers) controller.destroy();
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

test('all 150 Pokémon names and numeric IDs remain available to both voice engines', () => {
  assert.equal(POKEMON.length, 150);
  for (const pokemon of POKEMON) {
    for (const query of [pokemon.name, `summon ${pokemon.name}`, `${pokemon.name}, I choose you!`, String(pokemon.id), `#${String(pokemon.id).padStart(3, '0')}`]) {
      assert.equal(matchPokemon(query, POKEMON)?.id, pokemon.id, query);
    }
    assert.equal(parseCommand(pokemon.name, POKEMON)?.type, 'summon');
  }
  for (const query of ['0', '151', 'nidoran', 'pikachu or charizard', 'unrelated sentence']) assert.equal(matchPokemon(query, POKEMON), null);
});

test('every displayed attack button label is recognized with its matching element', () => {
  const appSource = readFileSync(new URL('../public/kanto-voice/app.js', import.meta.url), 'utf8');
  const declaration = appSource.match(/^const MOVES = \{([^}]+)\};$/m);
  assert.ok(declaration, 'Find the actual attack labels rendered by app.js');
  const moves = [...declaration[1].matchAll(/(\w+)\s*:\s*'([^']+)'/g)];
  assert.equal(moves.length, 17, 'All displayed elemental attacks are covered');
  for (const [, element, label] of moves) {
    for (const phrase of [label, `use ${label}`, `Pikachu, use ${label}!`]) {
      const command = parseCommand(phrase, POKEMON);
      assert.equal(command?.type, 'attack', phrase);
      assert.equal(command?.element, element, phrase);
    }
  }
});

test('OpenAI does not capture without consent, configuration, and any required access code', async () => {
  await withMicrophone(async ({create, capture}) => {
    const voice = create();
    assert.equal(await voice.start(), false);
    assert.equal(capture.events.at(-1).code, 'consent-required');
    voice.setConfig({configured: false});
    assert.equal(await voice.start({consent: true}), false);
    assert.equal(capture.events.at(-1).code, 'not-configured');
    voice.setConfig({configured: true, accessCodeRequired: true});
    assert.equal(await voice.start({consent: true}), false);
    assert.equal(capture.events.at(-1).code, 'access-code-required');
    assert.equal(capture.opened, 0);
    assert.equal(capture.requests.length, 0);
  });
});

test('Finish submits one clip once and releases the microphone before upload', async () => {
  await withMicrophone(async ({create, capture}) => {
    const voice = create({fetchImpl: async (url, options) => {
      assert.equal(capture.stopped, 1);
      capture.requests.push({url, options});
      assert.equal(url, '/api/kanto-voice/transcribe');
      assert.equal(options.headers['X-Kanto-Access-Code'], 'test-session-code');
      assert.ok(options.body.get('file').size > 0);
      return {ok: true, status: 200, json: async () => ({text: 'Pikachu'})};
    }}, {accessCodeRequired: true});
    assert.equal(await voice.start({consent: true, accessCode: 'test-session-code'}), true);
    assert.equal(voice.recording, true);
    assert.equal(voice.finish(), true);
    assert.equal(voice.finish(), false);
    await settle();
    assert.equal(capture.requests.length, 1);
    assert.deepEqual(capture.transcript, ['Pikachu']);
    assert.equal(voice.active, false);
  });
});

test('Discard and backgrounding discard the recording without uploading', async () => {
  await withMicrophone(async ({create, capture, doc}) => {
    const voice = create();
    await voice.start({consent: true});
    voice.stop();
    await settle();
    assert.equal(capture.requests.length, 0);
    assert.equal(capture.stopped, 1);
    await voice.start({consent: true});
    doc.hidden = true;doc.dispatchEvent(new Event('visibilitychange'));
    await settle();
    assert.equal(capture.requests.length, 0);
    assert.equal(capture.stopped, 2);
    assert.equal(voice.active, false);
  });
});

test('stop during a pending permission request closes tracks arriving afterward', async () => {
  await withMicrophone(async ({create, capture, stream}) => {
    let grant;
    navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {grant = resolve;});
    const voice = create();
    const pending = voice.start({consent: true});
    voice.stop();grant(stream);
    assert.equal(await pending, false);
    assert.equal(capture.stopped, 1);
    assert.equal(capture.requests.length, 0);
  });
});

test('cancelling an in-flight transcription aborts fetch and ignores a late response', async () => {
  await withMicrophone(async ({create, capture}) => {
    let resolveResponse, signal;
    const voice = create({fetchImpl: (_url, options) => {
      signal = options.signal;
      return new Promise(resolve => {resolveResponse = resolve;});
    }});
    await voice.start({consent: true});voice.finish();await settle();
    assert.equal(voice.active, true);
    voice.stop();assert.equal(signal.aborted, true);
    resolveResponse({ok: true, status: 200, json: async () => ({text: 'Mewtwo'})});await settle();
    assert.deepEqual(capture.transcript, []);
    assert.equal(capture.stopped, 1);
  });
});

test('size and duration limits are enforced without repeated submissions', async () => {
  await withMicrophone(async ({create, capture}) => {
    const voice = create({}, {maxAudioBytes: 3});
    await voice.start({consent: true});voice.finish();await settle();
    assert.equal(capture.requests.length, 0);
    assert.equal(capture.events.at(-1).code, 'audio-too-large');
    voice.setConfig({configured: true, maxSeconds: 90, maxAudioBytes: 9999999});
    assert.equal(voice.config.maxSeconds, 8);assert.equal(voice.config.maxAudioBytes, 524288);
    voice.setConfig({configured: true, maxSeconds: 0.01, maxAudioBytes: 524288});
    await voice.start({consent: true});await new Promise(resolve => setTimeout(resolve, 35));
    assert.equal(capture.requests.length, 1);
    assert.equal(voice.active, false);
  });
});

test('a pause after speech finishes the clip and closes local audio analysis', async () => {
  let now = 0, samplesLevel = 0.1, nextFrame, contextsClosed = 0;
  class Context {
    state = 'running';
    resume() {return Promise.resolve();}
    close() {this.state = 'closed';contextsClosed++;return Promise.resolve();}
    createMediaStreamSource() {return {connect() {}, disconnect() {}};}
    createAnalyser() {return {fftSize: 1024, getFloatTimeDomainData(samples) {samples.fill(samplesLevel);}, disconnect() {}};}
  }
  await withMicrophone(async ({create, capture}) => {
    const voice = create();
    await voice.start({consent: true});
    assert.equal(voice.recording, true);
    samplesLevel = 0;now = 1400;nextFrame();
    await settle();
    assert.equal(capture.requests.length, 1);
    assert.equal(capture.stopped, 1);
    assert.equal(contextsClosed, 1);
    assert.equal(voice.active, false);
  }, {AudioContext: Context, performance: {now: () => now}, requestAnimationFrame: callback => {nextFrame = callback;return 1;}, cancelAnimationFrame() {}});
});

test('embedded permissions policy is distinguished from browser speech-service denial', async () => {
  await withMicrophone(async ({create, capture, doc, controllers}) => {
    doc.permissionsPolicy.allowsFeature = () => false;
    const openai = create();
    assert.equal(await openai.start({consent: true}), false);
    assert.equal(capture.events.at(-1).code, 'permissions-policy');
    assert.equal(capture.opened, 0);
    doc.permissionsPolicy.allowsFeature = () => true;
    const browser = new VoiceController({onState: state => capture.events.push(state)});
    controllers.push(browser);
    assert.equal(await browser.start(), true);
    browser._recognition.onerror({error: 'not-allowed'});
    assert.equal(capture.events.at(-1).stage, 'recognition');
    assert.equal(capture.events.at(-1).code, 'not-allowed');
    assert.match(capture.events.at(-1).message, /Microphone access succeeded/);
    assert.equal(capture.stopped, 1);
  });
});

test('capture denial preserves its stage and code and does not loop', async () => {
  await withMicrophone(async ({create, capture}) => {
    navigator.mediaDevices.getUserMedia = async () => {capture.opened++;throw Object.assign(new Error('blocked'), {name: 'NotAllowedError'});};
    const voice = create();
    assert.equal(await voice.start({consent: true}), false);await settle();
    assert.equal(capture.events.at(-1).stage, 'capture');
    assert.equal(capture.events.at(-1).code, 'NotAllowedError');
    assert.equal(capture.opened, 1);
    assert.equal(voice.active, false);
    assert.equal(capture.requests.length, 0);
  });
});
