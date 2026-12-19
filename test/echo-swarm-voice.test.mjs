import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../echo-swarm/client/voice-controller.js', import.meta.url), 'utf8');
const localPlan = { title: 'Blue galaxy', say: 'Blue galaxy.', steps: [{ formation: 'galaxy' }] };

function harness(options = {}) {
  const counts = { microphones: 0, recognitionStarts: 0, recognitionStops: 0, fetches: [] };
  const window = {
    location: { href: 'https://museum.example/visualizations/echo-swarm.html', protocol: 'https:', hostname: 'museum.example' },
    isSecureContext: options.secure !== false,
    RTCPeerConnection: function () { throw new Error('Unexpected WebRTC negotiation in this test.'); }
  };
  window.top = options.embedded ? {} : window;
  if (options.hostname) window.location.hostname = options.hostname;
  const document = { createElement() { return { setAttribute() {}, pause() {}, remove() {}, play() { return Promise.resolve(); } }; } };
  if (typeof options.policy === 'boolean') {
    document[options.legacyPolicy ? 'featurePolicy' : 'permissionsPolicy'] = { allowsFeature(name) { assert.equal(name, 'microphone'); return options.policy; } };
  }
  const navigator = { language: 'en-US', platform: 'MacIntel', userAgent: 'Chrome on Macintosh' };
  if (options.permission !== undefined) {
    navigator.permissions = { query() {
      if (options.permission === 'unsupported') return Promise.reject(new TypeError('Unsupported permission descriptor'));
      return Promise.resolve({ state: options.permission });
    } };
  }
  if (!options.noMedia) {
    navigator.mediaDevices = { async getUserMedia() {
      counts.microphones++;
      if (options.getUserMedia) return options.getUserMedia();
      throw new DOMException('Permission denied', 'NotAllowedError');
    } };
  }
  if (options.recognition) {
    window.SpeechRecognition = class {
      start() {
        counts.recognitionStarts++;
        queueMicrotask(() => options.recognitionError
          ? this.onerror?.({ error: options.recognitionError })
          : this.onstart?.());
      }
      abort() { counts.recognitionStops++; }
    };
  }
  const context = {
    window, document, navigator, URL, DOMException, AbortController,
    setTimeout, clearTimeout, queueMicrotask,
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    fetch: async (url, config) => {
      counts.fetches.push(String(url));
      if (options.fetch) return options.fetch(url, config);
      return Response.json({ configured: options.configured !== false, accessCodeRequired: false });
    }
  };
  vm.runInNewContext(source, context);
  const statuses = [], applied = [];
  const voice = new window.SwarmVoice({
    apiPrefix: options.apiPrefix,
    onStatus: value => statuses.push(value),
    interpretLocal: () => localPlan,
    applyPlan: (plan, origin) => applied.push({ plan, origin })
  });
  return { voice, statuses, counts, applied, SwarmVoice: window.SwarmVoice };
}

test('diagnostics inspect policy and permission without requesting audio', async () => {
  const { voice, counts } = harness({ embedded: true, policy: false, permission: 'prompt' });
  const info = await voice.diagnoseMicrophone();
  assert.equal(info.embedded, true);
  assert.equal(info.policyAllowed, false);
  assert.equal(info.permissionState, 'prompt');
  assert.equal(counts.microphones, 0);
  assert.equal(counts.recognitionStarts, 0);
  assert.equal(counts.fetches.length, 0);
});

test('explicit embedded policy block stops before permission prompt; local commands remain usable', async () => {
  const { voice, statuses, counts, applied } = harness({ embedded: true, policy: false, configured: false });
  assert.equal(await voice.start(), false);
  assert.equal(counts.microphones, 0);
  assert.equal(counts.fetches.length, 0);
  const error = statuses.at(-1);
  assert.equal(error.code, 'microphone_policy_blocked');
  assert.equal(error.openInNewTab, true);
  assert.match(error.message, /embedded preview/);
  assert.doesNotMatch(error.message, /you denied|you declined|was declined/i);
  assert.equal(await voice.command('blue galaxy'), true);
  assert.equal(applied[0].origin, 'local');
  voice.stop();
});

test('denied Permissions API state is a browser or system block, not claimed user refusal', async () => {
  const { voice, statuses, counts } = harness({ policy: true, permission: 'denied' });
  assert.equal(await voice.start(), false);
  assert.equal(counts.microphones, 0);
  assert.equal(statuses.at(-1).code, 'microphone_permission_blocked');
  assert.equal(statuses.at(-1).openInNewTab, false);
  assert.match(statuses.at(-1).message, /browser or system/);
  assert.ok(statuses.at(-1).help.some(line => line.includes('macOS')));
  assert.doesNotMatch(statuses.at(-1).message, /you denied|you declined|was declined/i);
});

test('NotAllowedError alone does not diagnose a Permissions Policy block', async () => {
  const { voice, statuses, counts } = harness({ policy: true, permission: 'prompt' });
  assert.equal(await voice.start(), false);
  assert.equal(counts.microphones, 1);
  assert.equal(counts.fetches.length, 1);
  assert.equal(statuses.at(-1).code, 'microphone_permission_blocked');
  assert.equal(statuses.at(-1).microphone.policyAllowed, true);
  assert.match(statuses.at(-1).message, /browser or system/);
  assert.doesNotMatch(statuses.at(-1).message, /Permissions Policy|you declined|was declined/i);
});

test('unknown iframe policy leaves multiple plausible denial causes and offers own-tab recovery', async () => {
  const { voice, statuses } = harness({ embedded: true, permission: 'unsupported' });
  assert.equal(await voice.start(), false);
  assert.equal(statuses.at(-1).code, 'microphone_permission_blocked');
  assert.equal(statuses.at(-1).microphone.policyAllowed, null);
  assert.equal(statuses.at(-1).openInNewTab, true);
  assert.match(statuses.at(-1).message, /may be responsible/);
});

test('an explicitly insecure context is not bypassed merely because its hostname is localhost', async () => {
  const { voice, statuses, counts } = harness({ secure: false, hostname: 'localhost' });
  assert.equal(await voice.start(), false);
  assert.equal(counts.microphones, 0);
  assert.equal(counts.fetches.length, 0);
  assert.equal(statuses.at(-1).code, 'microphone_insecure_context');
});

test('legacy featurePolicy is detected even when microphone permission query is unsupported', async () => {
  const { voice, statuses, counts } = harness({ policy: false, legacyPolicy: true, permission: 'unsupported', embedded: true });
  assert.equal(await voice.start(), false);
  assert.equal(counts.microphones, 0);
  assert.equal(statuses.at(-1).code, 'microphone_policy_blocked');
});

test('unknown policy and unsupported permission query preserve native speech fallback', async () => {
  const { voice, counts, applied } = harness({ noMedia: true, recognition: true, permission: 'unsupported', configured: false });
  assert.equal(await voice.start(), true);
  assert.equal(voice.mode, 'browser');
  assert.equal(voice.connected, true);
  assert.equal(await voice.command('blue galaxy'), true);
  assert.equal(applied[0].origin, 'local');
  voice.stop();
  assert.equal(voice.connected, false);
  assert.equal(counts.recognitionStops, 1);
});

test('native speech fallback denial reports the same neutral, actionable microphone help', async () => {
  const { voice, statuses, counts } = harness({ noMedia: true, recognition: true, recognitionError: 'not-allowed', configured: false, embedded: true });
  assert.equal(await voice.start(), false);
  assert.equal(statuses.at(-1).code, 'microphone_permission_blocked');
  assert.equal(statuses.at(-1).openInNewTab, true);
  assert.doesNotMatch(statuses.at(-1).message, /you declined|was declined/i);
  assert.equal(counts.recognitionStops, 1);
  assert.equal(voice.connected, false);
  assert.equal(voice.connecting, false);
});

test('stopping while the permission prompt is pending releases a late microphone stream', async () => {
  let resolveMicrophone, stopped = 0;
  const { voice } = harness({ policy: true, permission: 'prompt', getUserMedia: () => new Promise(resolve => { resolveMicrophone = resolve; }) });
  const pending = voice.start();
  while (!resolveMicrophone) await new Promise(resolve => setTimeout(resolve, 1));
  voice.stop();
  resolveMicrophone({ getTracks: () => [{ stop() { stopped++; } }] });
  assert.equal(await pending, false);
  assert.equal(stopped, 1);
  assert.equal(voice.connected, false);
  assert.equal(voice.connecting, false);
});

test('namespaced API prefix is used once for same-origin and explicit backend URLs', async () => {
  const { voice, counts } = harness({ apiPrefix: '/api/echo-swarm', configured: false });
  await voice.health();
  assert.equal(counts.fetches.at(-1), '/api/echo-swarm/health');
  voice.configure({ baseUrl: 'https://backend.example/api/echo-swarm/' });
  await voice.health();
  assert.equal(counts.fetches.at(-1), 'https://backend.example/api/echo-swarm/health');
  voice.configure({ baseUrl: 'https://backend.example/api' });
  assert.equal(voice._endpoint('session'), 'https://backend.example/api/echo-swarm/session');
  voice.configure({ baseUrl: 'https://backend.example/prefix/api/echo-swarm' });
  assert.equal(voice._endpoint('command'), 'https://backend.example/prefix/api/echo-swarm/command');
});

test('API prefix cannot redirect requests to another origin or escape its path', () => {
  const { SwarmVoice } = harness();
  for (const apiPrefix of ['//other.example/api', 'https://other.example/api', '/api/../private', '/api?next=other', '/api#fragment', '/api%2fprivate', 'api']) {
    assert.throws(() => new SwarmVoice({ apiPrefix }), /fixed path/);
  }
});
