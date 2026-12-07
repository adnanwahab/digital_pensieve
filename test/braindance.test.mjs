import { afterAll, beforeAll, expect, test } from 'bun:test';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:net';
import { createModalConnectionIndicator, normalizeEndpoint } from '../public/braindance/cloud-client.js';

const root = new URL('../public/', import.meta.url);
const painting = 'braindance-room-investigator.html';
const assets = ['app.js', 'viewer.js', 'styles.css', 'cloud-client.js', 'cloud.css',
  'aria-scenes.js', 'aria-scenes.css', 'aria-model.js', 'data/catalog.json',
  'selection-client.js', 'selection-worker.js', 'depth-client.js', 'depth-worker.js',
  'gpu-config.json', 'gpu-setup.html', 'reconstruction-guide.html', 'reconstruct.py', 'braindance-source.zip'];
let server, origin;

beforeAll(async () => {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  origin = `http://127.0.0.1:${port}`;
  server = Bun.spawn([process.execPath, 'run', 'server.ts'], {
    cwd: new URL('../', import.meta.url).pathname,
    env: { ...process.env, PORT: String(port) }, stdout: 'ignore', stderr: 'pipe',
  });
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch(`${origin}/healthz`)).ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Museum test server did not become ready.');
});
afterAll(async () => { if (server) { server.kill(); await server.exited; } });

test('standalone and museum painting serve the same app with the correct asset base', async () => {
  const standalone = await readFile(new URL('braindance/index.html', root), 'utf8');
  const entry = await readFile(new URL(`visualizations/${painting}`, root), 'utf8');
  expect(entry).toBe(standalone.replace(/<head\b[^>]*>/i, '$&\n  <base href="/braindance/">'));
  for (const path of ['/braindance/', `/visualizations/${painting}`]) {
    const response = await fetch(origin + path);
    expect(response.status).toBe(200);
    expect(response.headers.get('permissions-policy')).toBe('camera=(self), microphone=()');
  }
  const files = (await (await fetch(`${origin}/api/visualizations`)).json()).files;
  expect(files).toContain(painting);
  expect(files).not.toContain('braindance/gpu-setup.html');
});

test('module, worker, stylesheet, guide and download URLs resolve without a ChatGPT runtime', async () => {
  for (const asset of assets) {
    const response = await fetch(`${origin}/braindance/${asset}`);
    expect(response.status, asset).toBe(200);
    expect(response.headers.get('cache-control'), asset).toBe('no-cache');
    expect((await stat(new URL(`braindance/${asset}`, root))).size).toBeGreaterThan(0);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array(await readFile(new URL(`braindance/${asset}`, root))));
  }
  const config = await (await fetch(`${origin}/braindance/gpu-config.json`)).json();
  expect(config).toEqual({
    authMode: 'private-studio',
    privateStudioUrl: 'https://braindance-room-investigator.shel-bernstein123.chatgpt.site',
    deploymentStatus: 'private-studio',
  });
  // The public museum has no forwarding route to the owner's single-owner queue.
  expect((await fetch(`${origin}/api/jobs`, { method: 'POST' })).status).toBe(405);
});

test('Modal connection tagline and log require verified configuration and sanitize metadata', () => {
  const element = { dataset: {}, textContent: '', title: '' }, logs = [];
  const update = createModalConnectionIndicator(element, (...args) => logs.push(args));
  update('connected', { configured: false, workerProvider: 'modal' });
  expect(element.textContent).toBe('Modal not connected');
  expect(logs).toHaveLength(0);
  const caps = { configured: true, workerProvider: 'modal', maxRunningWorkers: 1,
    idleWindowSeconds: 3600, token: 'must-not-log', activeJob: { id: 'must-not-log' } };
  update('connected', caps);
  expect(element.textContent).toBe('Modal connected');
  expect(logs).toEqual([['Braindance: Modal connected', { provider: 'modal', maxRunningWorkers: 1, idleWindowSeconds: 3600 }]]);
  update('checking'); update('connected', caps);
  expect(logs).toHaveLength(1);
  update('authentication-required');
  expect(element.textContent).toBe('GPU authentication required');
  update('connected', caps);
  expect(logs).toHaveLength(2);
  update('disconnected');
  expect(element.dataset.connectionState).toBe('disconnected');
});

test('a library client can preserve an HTTPS API prefix without accepting embedded credentials', () => {
  expect(normalizeEndpoint('https://example.test/scan/v1/')).toBe('https://example.test/scan/v1');
  expect(() => normalizeEndpoint('https://user:pass@example.test')).toThrow();
  expect(() => normalizeEndpoint('https://example.test/?token=secret')).toThrow();
  expect(() => normalizeEndpoint('http://example.test')).toThrow();
});
