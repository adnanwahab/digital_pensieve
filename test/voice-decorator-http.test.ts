// Real Bun HTTP routes, with provider traffic redirected by a test-only preload.
// No API credentials or paid provider requests are used by this suite.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Subprocess } from 'bun';

const ROOT = join(import.meta.dir, '..');
const fixture = mkdtempSync(join(tmpdir(), 'pensieve-decorator-http-'));
const requests: Array<Record<string, any>> = [];
const provider = Bun.serve({
  hostname: '127.0.0.1', port: 0,
  async fetch(request) {
    const body = await request.json() as any;
    const input = JSON.parse(body.input);
    requests.push({ ...body, context: input });
    if (input.command === 'mock upstream failure') return new Response('PRIVATE provider details test-key-only', { status: 503 });
    const code = body.text.format.name === 'painting_draft';
    const plan = code
      ? { summary: 'Renamed the draft title.', edits: [{ find: '<title>Thousand Arrow Painting</title>', replace: '<title>Test draft title</title>' }] }
      : { summary: 'A warm museum.', actions: [{ type: 'theme', value: 'warm' }] };
    return Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(plan) }] }] });
  }
});
const preload = join(fixture, 'mock-provider.ts');
writeFileSync(preload, `const originalFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith('https://api.openai.com/')) return originalFetch(process.env.DECORATOR_TEST_PROVIDER_URL, init);
  if (url.startsWith('https://api.anthropic.com/')) throw new Error('No Anthropic network requests permitted in HTTP tests');
  return originalFetch(input, init);
};
`);
type Server = { url: string; proc: Subprocess; output: () => string };
const servers: Server[] = [];
let local: Server, configured: Server, fly: Server;

async function startServer(extra: Record<string, string> = {}) {
  const proc = Bun.spawn([process.execPath, 'run', '--preload', preload, 'server.ts'], {
    cwd: ROOT,
    env: {
      PATH: process.env.PATH || '', HOME: process.env.HOME || '/tmp', PORT: '0',
      OPENAI_API_KEY: '', ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', GITHUB_TOKEN: '', GITHUB_REPO: '',
      PUBLIC_BASE_URL: '', FLY_APP_NAME: '', EDITS_ENABLED: 'false',
      DECORATOR_TEST_PROVIDER_URL: `http://127.0.0.1:${provider.port}/responses`, ...extra,
    },
    stdout: 'pipe', stderr: 'pipe',
  });
  let output = '';
  const pump = async (stream: ReadableStream<Uint8Array>) => {
    const decoder = new TextDecoder(); for await (const chunk of stream) output += decoder.decode(chunk);
  };
  void pump(proc.stdout as ReadableStream<Uint8Array>); void pump(proc.stderr as ReadableStream<Uint8Array>);
  for (let i = 0; i < 100; i++) {
    const match = output.match(/listening on http:\/\/[^:]+:(\d+)/);
    if (match) {
      const server = { url: `http://127.0.0.1:${match[1]}`, proc, output: () => output };
      servers.push(server); return server;
    }
    await Bun.sleep(25);
  }
  proc.kill(); throw Error('Decorator HTTP test server did not start: ' + output);
}
beforeAll(async () => {
  local = await startServer();
  configured = await startServer({ OPENAI_API_KEY: 'test-key-only' });
  fly = await startServer({ OPENAI_API_KEY: 'test-key-only', FLY_APP_NAME: 'digital-pensieve' });
});
afterAll(() => { for (const server of servers) server.proc.kill(); provider.stop(); rmSync(fixture, { recursive: true, force: true }); });

function command(server: Server, body: unknown = { command: 'make it warm' }, headers: Record<string, string> = {}) {
  return fetch(server.url + '/api/gallery-decorator', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: server.url, ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
}

test('decorator configuration is no-cost, credential-free and uncached', async () => {
  for (const [server, expected] of [[local, false], [configured, true]] as const) {
    const response = await fetch(server.url + '/api/gallery-decorator/health');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    const data = await response.json();
    expect(data.configured).toBe(expected); expect(data.publishing).toBe(false);
    expect(JSON.stringify(data)).not.toContain('test-key-only');
  }
  expect(requests).toHaveLength(0);
  const unavailable = await command(local);
  expect(unavailable.status).toBe(503);
  expect((await unavailable.json()).code).toBe('provider_missing');
});

test('configured HTTP route passes the selected target, controls and code mode to the planner', async () => {
  const styled = await command(configured, { command: 'make it warm', context: { target: 'gallery', controls: [{ name: 'Theme', type: 'select', options: [{ label: 'Warm colors', value: 'warm' }] }] } });
  expect(styled.status).toBe(200); expect(styled.headers.get('cache-control')).toBe('no-store');
  expect(styled.headers.get('access-control-allow-origin')).toBeNull();
  expect(await styled.json()).toEqual({ summary: 'A warm museum.', actions: [{ type: 'theme', value: 'warm' }] });
  expect(requests.at(-1)?.context.sourcePath).toBe('gallery.html');
  expect(requests.at(-1)?.context.source).toContain('gallery/style.css');
  expect(requests.at(-1)?.context.controls[0].options).toEqual([{ label: 'Warm colors', value: 'warm' }]);
  const path = join(ROOT, 'public/visualizations/globe-painting.html'), original = readFileSync(path, 'utf8');
  const draft = await command(configured, { command: 'rename painting title', context: { target: 'painting', painting: 'globe-painting.html', mode: 'code' } });
  expect(draft.status).toBe(200);
  const data = await draft.json();
  expect(data.actions[0].type).toBe('draft');
  expect(data.actions[0].painting).toBe('globe-painting.html');
  expect(data.actions[0].html).toContain('<title>Test draft title</title>');
  expect(readFileSync(path, 'utf8')).toBe(original);
});

test('foreign, opaque, missing and cross-site origins cannot invoke paid edits', async () => {
  const before = requests.length;
  for (const headers of [
    { origin: 'https://other.example' }, { origin: 'null' }, { origin: '' },
    { 'sec-fetch-site': 'cross-site' },
    { origin: 'https://other.example', 'x-forwarded-host': 'other.example', 'x-forwarded-proto': 'https' },
  ]) {
    const response = await command(configured, undefined, headers);
    expect(response.status).toBe(403);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  }
  const missing = await fetch(configured.url + '/api/gallery-decorator', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"command":"warm"}' });
  expect(missing.status).toBe(403);
  expect(requests).toHaveLength(before);
});

test('Fly external origin is derived from server configuration, never forwarded request headers', async () => {
  const response = await command(fly, undefined, { origin: 'https://digital-pensieve.fly.dev' });
  expect(response.status).toBe(200);
  expect((await command(fly)).status).toBe(403);
  expect((await command(fly, undefined, { origin: 'https://attacker.test', 'x-forwarded-host': 'attacker.test', 'x-forwarded-proto': 'https' })).status).toBe(403);
});

test('JSON content type, parsed command bounds, target paths and body bytes are enforced', async () => {
  const before = requests.length;
  for (const contentType of ['text/plain', 'application/x-www-form-urlencoded', 'application/jsonp']) {
    expect((await command(configured, undefined, { 'content-type': contentType })).status).toBe(415);
  }
  expect((await command(local, undefined, { 'content-type': 'application/json; charset=utf-8' })).status).toBe(503);
  for (const payload of ['{', '{}', 'null', { command: '  ' }, { command: 'x'.repeat(4001) }, { command: 'edit', context: { target: 'painting', painting: '../private.html' } }]) {
    expect((await command(configured, payload)).status).toBe(400);
  }
  expect((await command(configured, { command: 'edit', context: { draftHtml: 'x'.repeat(1_000_001) } })).status).toBe(413);
  expect(requests).toHaveLength(before);
});

test('provider failures have safe errors and the removed publishing endpoint is explicit', async () => {
  const failed = await command(configured, { command: 'mock upstream failure' });
  expect(failed.status).toBe(502);
  const text = await failed.text();
  expect(text).not.toContain('PRIVATE'); expect(text).not.toContain('test-key-only');
  const before = requests.length;
  const removed = await fetch(configured.url + '/api/gallery-decorator/save', { method: 'POST', body: '{}' });
  expect(removed.status).toBe(410); expect((await removed.json()).error).toContain('does not publish');
  expect(requests).toHaveLength(before);
});

test('sandbox CORS applies to public static assets, while editor modules revalidate on reload', async () => {
  for (const path of ['/voice-agent-gallery-decorator.html', '/voice-decorator/app.js', '/voice-decorator/code-editor.js', '/voice-decorator/fork-view.js', '/voice-decorator/model.js', '/voice-decorator/style.css', '/voice-decorator/validation.js', '/mueseum-mode/painting-links.js', '/mueseum-mode/decorator-bridge.js']) {
    const response = await fetch(local.url + path, { headers: { origin: 'null' } });
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(response.headers.get('cache-control')).toBe('no-cache');
    expect(await response.text()).toBe(readFileSync(join(ROOT, 'public', path), 'utf8'));
  }
  for (const path of ['/api/visualizations', '/api/gallery-decorator/health', '/api/edits/config']) {
    const response = await fetch(local.url + path, { headers: { origin: 'null' } });
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  }
});
