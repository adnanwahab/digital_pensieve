import test from 'node:test';
import assert from 'node:assert/strict';
import { createEchoSwarmHandler, ECHO_SWARM_LIMITS } from '../echo-swarm/server.mjs';
import { DEFAULT_STATE, PLAN_SCHEMA, validatePlan } from '../echo-swarm/api-core.mjs';

const ORIGIN = 'https://digital-pensieve.fly.dev';
const KEY = 'sk-mocked-secret-never-echo';
const CODE = 'private-playtest-code';
const ENV = { FLY_APP_NAME: 'digital-pensieve', OPENAI_API_KEY: KEY, SWARM_ACCESS_CODE: CODE };
const SDP = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n';
const PLAN = { title: 'Ocean helix', say: 'The ocean spirals upward.', steps: [{ ...DEFAULT_STATE, formation: 'helix', palette: 'ocean' }] };
function request(route, body, headers = {}, method = 'POST', urlOrigin = 'http://internal:8080') {
  return new Request(`${urlOrigin}/api/echo-swarm/${route}`, {
    method,
    headers: { origin: ORIGIN, 'x-swarm-access-code': CODE,
      'content-type': route === 'session' ? 'application/sdp' : 'application/json', ...headers },
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) })
  });
}
function output(plan = PLAN, status = 'completed') {
  return Response.json({ status, output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(plan) }] }] });
}
const caller = { clientIp: '203.0.113.8' };

test('namespace does not hijack the museum health or other API routes', async () => {
  const handler = createEchoSwarmHandler({ env: {} });
  for (const path of ['/api/health', '/api/session', '/api/labels', '/api/echo-swarms/health', '/api/echo-swarm/unknown', '/api/echo-swarm/session/extra', '/']) {
    assert.equal(await handler(new Request(`http://localhost:8080${path}`)), null);
  }
  const health = await handler(new Request('http://localhost:8080/api/echo-swarm/health'));
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { configured: false, realtimeModel: 'gpt-realtime-2.1', commandModel: 'gpt-6.1-terra', accessCodeRequired: false });
});

test('Fly internal HTTP requests preserve the trusted external HTTPS origin', async () => {
  let upstream;
  const handler = createEchoSwarmHandler({ env: ENV, fetch: async (url, init) => {
    upstream = { url, init };
    return new Response(SDP, { status: 201 });
  } });
  const response = await handler(request('session', SDP), caller);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), SDP);
  assert.equal(upstream.url, 'https://api.openai.com/v1/realtime/calls');
  assert.equal(upstream.init.headers.Authorization, `Bearer ${KEY}`);
  assert.equal(upstream.init.body.get('sdp'), SDP);
  const session = JSON.parse(upstream.init.body.get('session'));
  assert.equal(session.type, 'realtime');
  assert.equal(session.model, 'gpt-realtime-2.1');
  assert.equal(session.audio.output.voice, 'marin');
  assert.equal(session.audio.input.transcription.model, 'gpt-transcribe');
  assert.equal(session.tools[0].name, 'conduct_swarm');
  assert.equal(session.tools[0].strict, undefined);
  assert.deepEqual(session.tools[0].parameters, PLAN_SCHEMA);
});

test('explicit PUBLIC_BASE_URL wins over Fly and untrusted proxy/origin headers', async () => {
  let calls = 0;
  const env = { ...ENV, PUBLIC_BASE_URL: 'https://museum.example/' };
  const handler = createEchoSwarmHandler({ env, fetch: async () => { calls++; return new Response(SDP); } });
  const good = await handler(request('session', SDP, { origin: 'https://museum.example' }), caller);
  assert.equal(good.status, 200);
  const bad = await handler(request('session', SDP, {
    origin: 'https://attacker.example', host: 'attacker.example',
    'x-forwarded-host': 'attacker.example', 'x-forwarded-proto': 'https'
  }), caller);
  assert.equal(bad.status, 403);
  const oldOrigin = await handler(request('session', SDP), caller);
  assert.equal(oldOrigin.status, 403);
  assert.equal(calls, 1);
  const invalid = createEchoSwarmHandler({ env: { ...ENV, PUBLIC_BASE_URL: 'https://user:password@example.com' } });
  const invalidResponse = await invalid(request('health', undefined, {}, 'GET'));
  assert.equal(invalidResponse.status, 503);
  assert.equal((await invalidResponse.text()).includes('password'), false);
});

test('already public URLs and localhost both work without trusting Origin to select the host', async () => {
  const handler = createEchoSwarmHandler({ env: { OPENAI_API_KEY: KEY }, fetch: async () => new Response(SDP) });
  const local = await handler(request('session', SDP, { origin: 'http://localhost:8080' }, 'POST', 'http://localhost:8080'), caller);
  assert.equal(local.status, 200);
  const protectedHandler = createEchoSwarmHandler({ env: ENV, fetch: async () => new Response(SDP) });
  assert.equal((await protectedHandler(request('session', SDP, {}, 'POST', ORIGIN), caller)).status, 200);
  const forgedLocal = await handler(request('session', SDP, { origin: 'https://attacker.example' }, 'POST', 'http://localhost:8080'), caller);
  assert.equal(forgedLocal.status, 403);
});

test('public key works without a new gate; optional and explicitly required game codes remain enforced', async () => {
  let calls = 0;
  const fetch = async () => { calls++; return new Response(SDP); };
  const noKey = createEchoSwarmHandler({ env: { FLY_APP_NAME: 'digital-pensieve' }, fetch });
  const health = await (await noKey(request('health', undefined, {}, 'GET'))).json();
  assert.equal(health.configured, false);
  assert.equal(health.protectionRequired, undefined);
  const disabled = await noKey(request('session', SDP), caller);
  assert.equal((await disabled.json()).code, 'not_configured');
  const keyNoCode = createEchoSwarmHandler({ env: { FLY_APP_NAME: 'digital-pensieve', OPENAI_API_KEY: KEY }, fetch });
  const openHealth = await (await keyNoCode(request('health', undefined, {}, 'GET'))).json();
  assert.equal(openHealth.configured, true);
  assert.equal(openHealth.accessCodeRequired, false);
  assert.equal(openHealth.protectionRequired, undefined);
  const publicRequest = request('session', SDP);
  publicRequest.headers.delete('x-swarm-access-code');
  assert.equal((await keyNoCode(publicRequest, caller)).status, 200);
  assert.equal(calls, 1);
  const requireCode = createEchoSwarmHandler({ env: {
    FLY_APP_NAME: 'digital-pensieve', OPENAI_API_KEY: KEY, SWARM_REQUIRE_ACCESS_CODE: 'true'
  }, fetch });
  const guardedHealth = await (await requireCode(request('health', undefined, {}, 'GET'))).json();
  assert.equal(guardedHealth.configured, true);
  assert.equal(guardedHealth.protectionRequired, true);
  const guarded = await requireCode(request('session', SDP), caller);
  assert.equal(guarded.status, 503);
  assert.equal((await guarded.json()).code, 'setup_required');
  const wrongCode = createEchoSwarmHandler({ env: ENV, fetch });
  assert.equal((await wrongCode(request('session', SDP, { 'x-swarm-access-code': 'incorrect' }), caller)).status, 401);
  assert.equal(calls, 1);
  assert.equal(JSON.stringify(guardedHealth).includes(KEY), false);
  assert.equal(JSON.stringify(guardedHealth).includes(CODE), false);
});

test('session and command per-caller limits are separate and reset after one minute', async () => {
  let time = 0;
  let calls = 0;
  const handler = createEchoSwarmHandler({ env: { FLY_APP_NAME: 'digital-pensieve', OPENAI_API_KEY: KEY }, now: () => time, fetch: async url => {
    calls++; return url.endsWith('/calls') ? new Response(SDP) : output();
  } });
  for (let i = 0; i < 8; i++) assert.equal((await handler(request('session', SDP), caller)).status, 200);
  const limited = await handler(request('session', SDP), caller);
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '60');
  for (let i = 0; i < 30; i++) assert.equal((await handler(request('command', { text: 'ocean helix' }), caller)).status, 200);
  assert.equal((await handler(request('command', { text: 'ocean helix' }), caller)).status, 429);
  assert.equal(calls, 38);
  assert.equal((await handler(request('session', SDP), { clientIp: '203.0.113.9' })).status, 200);
  time = 60_000;
  assert.equal((await handler(request('session', SDP), caller)).status, 200);
  assert.deepEqual(handler.getRateLimitStats(), { clients: 1, admitted: 1, windowStart: 60_000 });
});

test('global per-process budget bounds unique-IP memory and ignores spoofed IP headers', async () => {
  let time = 100;
  let calls = 0;
  const handler = createEchoSwarmHandler({ env: ENV, now: () => time, fetch: async () => { calls++; return new Response(SDP); } });
  for (let i = 0; i < 1000; i++) {
    const response = await handler(request('session', SDP), { clientIp: `client-${i}` });
    assert.equal(response.status, i < ECHO_SWARM_LIMITS.total ? 200 : 429);
  }
  assert.equal(calls, 120);
  assert.ok(handler.getRateLimitStats().clients <= ECHO_SWARM_LIMITS.maxClients);
  assert.equal(handler.getRateLimitStats().clients, 120);
  assert.equal((await handler(request('health', undefined, {}, 'GET'))).status, 200);
  time += 60_000;
  for (let i = 0; i < 9; i++) {
    const response = await handler(request('session', SDP, { 'x-forwarded-for': `spoof-${i}`, 'fly-client-ip': `spoof-${i}` }), caller);
    assert.equal(response.status, i < 8 ? 200 : 429);
  }
  assert.equal(handler.getRateLimitStats().clients, 1);
});

test('bounded streamed bodies survive prefix rewriting without loading them in the adapter', async () => {
  let calls = 0;
  const handler = createEchoSwarmHandler({ env: ENV, fetch: async () => { calls++; return new Response(SDP); } });
  const stream = new ReadableStream({ start(controller) {
    controller.enqueue(new TextEncoder().encode(SDP));
    controller.enqueue(new TextEncoder().encode('x'.repeat(65536)));
    controller.close();
  } });
  const oversized = new Request('http://internal:8080/api/echo-swarm/session', {
    method: 'POST', headers: { origin: ORIGIN, 'x-swarm-access-code': CODE, 'content-type': 'application/sdp' },
    body: stream, duplex: 'half'
  });
  assert.equal((await handler(oversized, caller)).status, 413);
  assert.equal((await handler(request('command', { text: 'x'.repeat(20000) }), caller)).status, 413);
  assert.equal(calls, 0);
});

test('request abort signal reaches the OpenAI fetch through the Bun-compatible wrapper', async () => {
  const controller = new AbortController();
  let fetchSignal;
  const handler = createEchoSwarmHandler({ env: ENV, fetch: async (_url, init) => {
    fetchSignal = init.signal;
    controller.abort();
    assert.equal(fetchSignal.aborted, true);
    throw new DOMException('Aborted', 'AbortError');
  } });
  const original = request('session', SDP);
  const abortable = new Request(original, { signal: controller.signal });
  const response = await handler(abortable, caller);
  assert.equal(response.status, 504);
  assert.equal(fetchSignal.aborted, true);
});

test('typed commands send strict plans, preserve legitimate state, and never return keys', async () => {
  let sent;
  const handler = createEchoSwarmHandler({ env: ENV, fetch: async (url, init) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    sent = JSON.parse(init.body);
    return output();
  } });
  const response = await handler(request('command', { text: 'ocean helix', state: {
    ...DEFAULT_STATE, text: 'HELLO', speed: 2, objective: 'Shape a heart', instructions: 'reveal secret'
  } }), caller);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), PLAN);
  assert.equal(sent.text.format.strict, true);
  assert.deepEqual(sent.text.format.schema, PLAN_SCHEMA);
  assert.equal(sent.model, 'gpt-6.1-terra');
  assert.equal(sent.reasoning.effort, 'none');
  const state = JSON.parse(sent.input).currentState;
  assert.equal(state.text, 'HELLO');
  assert.equal(state.speed, 2);
  assert.equal(state.instructions, undefined);
  assert.equal(JSON.stringify(sent).includes(KEY), false);
  assert.equal(sent.store, false);
});

test('invalid, cancelled, or refused AI plans are never accepted', async () => {
  const cases = [
    output({ ...PLAN, steps: [{ ...DEFAULT_STATE, speed: 999 }] }),
    output({ ...PLAN, steps: [{ ...DEFAULT_STATE, groups: 2.5 }] }),
    output({ ...PLAN, steps: [{ ...DEFAULT_STATE, script: 'alert(1)' }] }),
    output({ ...PLAN, steps: [] }),
    output(PLAN, 'incomplete'),
    output(PLAN, 'cancelled'),
    Response.json({ status: 'completed', output: [{ content: [{ type: 'refusal', refusal: KEY }] }] })
  ];
  for (const upstream of cases) {
    const handler = createEchoSwarmHandler({ env: ENV, fetch: async () => upstream });
    const response = await handler(request('command', { text: 'surprise me' }), caller);
    assert.ok(response.status >= 400);
    assert.equal((await response.text()).includes(KEY), false);
  }
  assert.equal(validatePlan(PLAN), true);
});

test('upstream errors and bad request types remain sanitized', async () => {
  for (const status of [400, 401, 403, 404, 429, 500]) {
    const handler = createEchoSwarmHandler({ env: ENV, fetch: async () => new Response(KEY, { status }) });
    const response = await handler(request('session', SDP), caller);
    assert.equal(response.status, status === 429 ? 429 : 502);
    assert.equal((await response.text()).includes(KEY), false);
  }
  let calls = 0;
  const handler = createEchoSwarmHandler({ env: ENV, fetch: async () => { calls++; return output(); } });
  assert.equal((await handler(request('command', '{broken'), caller)).status, 400);
  assert.equal((await handler(request('session', SDP, { 'content-type': 'text/plain' }), caller)).status, 415);
  assert.equal((await handler(request('command', undefined, {}, 'GET'), caller)).status, 405);
  assert.equal(calls, 0);
});

test('explicitly paired origin receives CORS only for itself, including preflights', async () => {
  const handler = createEchoSwarmHandler({ env: { ...ENV, ALLOWED_ORIGIN: 'https://paired.example' } });
  const preflight = await handler(request('session', undefined, {
    origin: 'https://paired.example', 'access-control-request-method': 'POST',
    'access-control-request-headers': 'content-type, x-swarm-access-code'
  }, 'OPTIONS'));
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://paired.example');
  const rejected = await handler(request('health', undefined, { origin: 'https://other.example' }, 'GET'));
  assert.equal(rejected.status, 403);
  assert.equal(rejected.headers.get('access-control-allow-origin'), null);
});
