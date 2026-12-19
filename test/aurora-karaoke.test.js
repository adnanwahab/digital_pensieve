import { test, expect, beforeAll, afterAll } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { collection, filterCollection } from '../public/gallery/model.js';

const base = 'http://127.0.0.1:18124';
let server;
beforeAll(async () => {
  server = Bun.spawn(['bun', 'run', 'server.ts'], { env: { ...process.env, PORT: '18124' }, stdout: 'ignore', stderr: 'ignore' });
  for (let attempt = 0; attempt < 50; attempt++) {
    try { if ((await fetch(base + '/healthz')).ok) return; } catch {}
    await Bun.sleep(100);
  }
  throw new Error('Karaoke integration server did not start');
});
afterAll(() => server?.kill());

test('karaoke is a discoverable, searchable game with a direct permanent route', async () => {
  const { files } = await (await fetch(base + '/api/visualizations')).json();
  expect(files).toContain('aurora-karaoke.html');
  expect(files.some(file => file.startsWith('aurora-karaoke/'))).toBe(false);
  const [item] = collection(['aurora-karaoke.html']);
  expect(item.title).toBe('Aurora Karaoke — Find Your Frequency');
  expect(item.category).toBe('Games & meaning');
  expect(filterCollection([item], 'karaoke microphone', 'Games & meaning')).toHaveLength(1);
  const alias = await fetch(base + '/karaoke', { redirect: 'manual' });
  expect(alias.status).toBe(307);
  expect(alias.headers.get('location')).toBe('/visualizations/aurora-karaoke.html');
});

test('Bun serves the exact exhibit and same-origin microphone policy', async () => {
  const path = '/visualizations/aurora-karaoke.html';
  const response = await fetch(base + path);
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toContain('text/html');
  expect(response.headers.get('permissions-policy')).toBe('microphone=(self)');
  expect(response.headers.get('cache-control')).toBe('no-cache');
  const html = await response.text();
  expect(html).toBe(await readFile('public' + path, 'utf8'));
  expect(html).not.toContain('chatgpt.site');
  expect(html).not.toMatch(/<(?:script|link)\b[^>]*(?:src|href)=["']https?:\/\//i);
});

test('game modules and pinned Three.js/D3 dependencies serve locally with correct types', async () => {
  const assets = [
    '/aurora-karaoke/app.js', '/aurora-karaoke/audio-engine.js',
    '/aurora-karaoke/game-model.js', '/aurora-karaoke/stage.js',
    '/aurora-karaoke/pitch-chart.js', '/aurora-karaoke/styles.css',
    '/vendor/three-r170/three.module.min.js', '/vendor/periodic-d3-7.9.0.min.js',
  ];
  for (const path of assets) {
    const response = await fetch(base + path);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain(path.endsWith('.css') ? 'text/css' : 'javascript');
    expect(await response.text()).toBe(await readFile('public' + path, 'utf8'));
    if (path.startsWith('/aurora-karaoke/')) expect(response.headers.get('cache-control')).toBe('no-cache');
  }
  const stage = await readFile('public/aurora-karaoke/stage.js', 'utf8');
  expect(stage).toContain("from '/vendor/three-r170/three.module.min.js'");
});

test('museum deep link resolves to a viewer without a private Sites sign-in gate', async () => {
  const response = await fetch(base + '/mueseum-mode/?painting=aurora-karaoke.html');
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("searchParams.get('painting')");
});
