import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKantoVoiceHandler, KANTO_VOICE_LIMITS } from '../kanto-voice/server.mjs';

const origin = 'https://digital-pensieve.fly.dev';
const env = { OPENAI_API_KEY: 'test-server-secret', FLY_APP_NAME: 'digital-pensieve', NODE_ENV: 'production' };
const makeHandler = options => createKantoVoiceHandler({ env, fetch: async () => Response.json({ text: 'Pikachu, I choose you!' }), ...options });
function recording({ headers = {}, size = 200, type = 'audio/webm', signal, fields = {} } = {}) {
  const form = new FormData();
  // Match a browser's container/extension pair; Bun 1.2 infers File.type from
  // extension when parsing multipart rather than preserving its part header.
  form.append('file', new Blob([new Uint8Array(size)], { type }), type === 'text/html' ? 'client-recording.html' : 'client-recording.webm');
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  return new Request(`${origin}/api/kanto-voice/transcribe`, {
    method: 'POST', headers: { Origin: origin, ...headers }, body: form, signal,
  });
}
const configRequest = () => new Request(`${origin}/api/kanto-voice/config`);

test('Kanto configuration is public, key-free, and rejects placeholder credentials', async () => {
  for (const [key, configured] of [['test-server-secret', true], ['', false], ['sk-REPLACE_ME', false]]) {
    const response = await makeHandler({ env: { ...env, OPENAI_API_KEY: key } })(configRequest());
    const config = await response.json();
    assert.equal(config.configured, configured);
    assert.equal(config.model, 'gpt-transcribe');
    assert.equal(config.maxAudioBytes, 524288);
    assert.equal(config.maxSeconds, 8);
    assert.equal(config.accessCodeRequired, false);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(JSON.stringify(config).includes('test-server-secret'), false);
  }
});

test('Kanto sends only bounded audio, fixed model and vocabulary to OpenAI', async () => {
  let calls = 0;
  const handler = makeHandler({ fetch: async (url, options) => {
    calls++;
    assert.equal(url, 'https://api.openai.com/v1/audio/transcriptions');
    assert.equal(options.headers.Authorization, 'Bearer test-server-secret');
    assert.equal(options.body.get('model'), 'gpt-transcribe');
    assert.match(options.body.get('prompt'), /Bulbasaur.*Pikachu.*Mewtwo/);
    assert.equal(options.body.get('file').size, 200);
    assert.equal(options.body.get('file').name, 'pokemon-command.webm');
    assert.equal(options.body.get('api_key'), null);
    assert.equal(options.signal.aborted, false);
    return Response.json({ text: '  Pikachu, I choose you!  ', internal: 'private' });
  } });
  const response = await handler(recording({ fields: { model: 'attacker-model', api_key: 'client-key', prompt: 'attacker-prompt' } }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { text: 'Pikachu, I choose you!', provider: 'openai' });
  assert.equal(calls, 1);
});

test('Kanto requires the exact trusted origin before making a paid call', async () => {
  let calls = 0;
  const handler = makeHandler({ fetch: async () => { calls++; throw new Error('must not call'); } });
  for (const request of [
    recording({ headers: { Origin: 'https://other.example' } }),
    recording({ headers: { Origin: 'null' } }),
    recording({ headers: { 'Sec-Fetch-Site': 'cross-site' } }),
    recording({ headers: { Origin: 'https://other.example', 'X-Forwarded-Host': 'other.example', 'X-Forwarded-Proto': 'https' } }),
  ]) assert.equal((await handler(request)).status, 403);
  const noOrigin = recording(); noOrigin.headers.delete('origin');
  assert.equal((await handler(noOrigin)).status, 403);
  assert.equal(calls, 0);
});

test('Kanto handles Fly internal HTTP URLs without trusting forwarded headers', async () => {
  const outer = recording();
  const internal = new Request('http://digital-pensieve.fly.dev/api/kanto-voice/transcribe', {
    method: 'POST', headers: outer.headers, body: outer.body, duplex: 'half',
  });
  assert.equal((await makeHandler()(internal)).status, 200);
  const invalidOrigin = makeHandler({ env: { ...env, PUBLIC_BASE_URL: 'https://museum.example/unsafe/path' } });
  assert.equal((await invalidOrigin(recording())).status, 503);
});

test('Kanto optional private game code is validated without exposing it', async () => {
  const handler = makeHandler({ env: { ...env, KANTO_VOICE_ACCESS_CODE: 'private-game-code' } });
  assert.equal((await (await handler(configRequest())).json()).accessCodeRequired, true);
  for (const given of ['', 'wrong', 'x'.repeat(2000)]) {
    const response = await handler(recording({ headers: { 'X-Kanto-Access-Code': given } }));
    assert.equal(response.status, 401);
    assert.equal((await response.text()).includes('private-game-code'), false);
  }
  assert.equal((await handler(recording({ headers: { 'X-Kanto-Access-Code': 'private-game-code' } }))).status, 200);
  const missing = makeHandler({ env: { ...env, KANTO_REQUIRE_ACCESS_CODE: 'true' } });
  assert.equal((await (await missing(configRequest())).json()).configured, false);
  assert.equal((await missing(recording())).status, 503);
});

test('Kanto rejects missing key, invalid formats, empty and oversized audio', async () => {
  assert.equal((await makeHandler({ env: {} })(recording())).status, 503);
  assert.equal((await makeHandler()(recording({ type: 'text/html' }))).status, 415);
  assert.equal((await makeHandler()(recording({ size: 0 }))).status, 400);
  assert.equal((await makeHandler()(recording({ size: KANTO_VOICE_LIMITS.maxAudioBytes + 1 }))).status, 413);
  assert.equal((await makeHandler()(recording({ headers: { 'Content-Length': String(KANTO_VOICE_LIMITS.maxBodyBytes + 1) } }))).status, 413);
  const malformed = new Request(`${origin}/api/kanto-voice/transcribe`, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'multipart/form-data; boundary=broken' }, body: 'not multipart',
  });
  assert.equal((await makeHandler()(malformed)).status, 400);
});

test('Kanto enforces actual streamed bytes even with a forged Content-Length', async () => {
  let cancelled = false;
  const stream = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(64 * 1024)); },
    cancel() { cancelled = true; },
  });
  const request = new Request(`${origin}/api/kanto-voice/transcribe`, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'multipart/form-data; boundary=x', 'Content-Length': '10' },
    body: stream, duplex: 'half',
  });
  assert.equal((await makeHandler()(request)).status, 413);
  assert.equal(cancelled, true);
});

test('Kanto does not relay upstream error details or account credentials', async () => {
  for (const [status, expected] of [[401, 502], [403, 502], [429, 429], [500, 502]]) {
    const handler = makeHandler({ fetch: async () => Response.json({ error: 'test-server-secret provider-account-detail' }, { status }) });
    const response = await handler(recording());
    assert.equal(response.status, expected);
    assert.doesNotMatch(await response.text(), /test-server-secret|provider-account-detail/);
  }
  const malformed = makeHandler({ fetch: async () => Response.json({ other: 'no transcript' }) });
  assert.equal((await malformed(recording())).status, 502);
  assert.equal((await makeHandler({ fetch: async () => Response.json({ text: '  ' }) })(recording())).status, 422);
});

test('Kanto rate limits a caller and resets its minute window', async () => {
  let clock = 1000;
  let calls = 0;
  const handler = makeHandler({ now: () => clock, fetch: async () => { calls++; return Response.json({ text: 'Eevee' }); } });
  for (let i = 0; i < KANTO_VOICE_LIMITS.perMinute; i++) assert.equal((await handler(recording(), { clientIp: 'one' })).status, 200);
  const limited = await handler(recording(), { clientIp: 'one' });
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '60');
  assert.equal(calls, KANTO_VOICE_LIMITS.perMinute);
  clock += 60_000;
  assert.equal((await handler(recording(), { clientIp: 'one' })).status, 200);
});

test('Kanto global and hourly limits survive caller rotation and minute resets', async () => {
  let clock = 1000;
  const global = makeHandler({ now: () => clock });
  for (let i = 0; i < KANTO_VOICE_LIMITS.totalPerMinute; i++) assert.equal((await global(recording(), { clientIp: `client-${i}` })).status, 200);
  assert.equal((await global(recording(), { clientIp: 'new-client' })).status, 429);
  const hourly = makeHandler({ now: () => clock });
  for (let i = 0; i < KANTO_VOICE_LIMITS.perHour; i++) {
    clock += 60_000 / KANTO_VOICE_LIMITS.perMinute;
    assert.equal((await hourly(recording(), { clientIp: 'hourly' })).status, 200);
  }
  clock += 60_000;
  assert.equal((await hourly(recording(), { clientIp: 'hourly' })).status, 429);
});

test('Kanto caps simultaneous upstream work and releases slots on failure', async () => {
  const pending = [];
  const handler = makeHandler({ fetch: () => new Promise((resolve, reject) => pending.push({ resolve, reject })) });
  const requests = Array.from({ length: KANTO_VOICE_LIMITS.concurrent }, (_, i) => handler(recording(), { clientIp: `parallel-${i}` }));
  while (pending.length < KANTO_VOICE_LIMITS.concurrent) await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal((await handler(recording(), { clientIp: 'extra' })).status, 429);
  pending[0].reject(new Error('simulated network failure'));
  assert.equal((await requests[0]).status, 502);
  const replacement = handler(recording(), { clientIp: 'replacement' });
  while (pending.length < KANTO_VOICE_LIMITS.concurrent + 1) await new Promise(resolve => setTimeout(resolve, 0));
  for (const item of pending.slice(1)) item.resolve(Response.json({ text: 'Mewtwo' }));
  assert.equal((await replacement).status, 200);
  await Promise.all(requests.slice(1));
});

test('Kanto aborts an interrupted upload and keeps other museum routes untouched', async () => {
  const controller = new AbortController(); controller.abort();
  assert.equal((await makeHandler()(recording({ signal: controller.signal }))).status, 408);
  assert.equal(await makeHandler()(new Request(`${origin}/api/visualizations`)), null);
  assert.equal((await makeHandler()(new Request(`${origin}/api/kanto-voice/config`, { method: 'POST' }))).status, 405);
});
