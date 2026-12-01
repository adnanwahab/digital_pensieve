import { test, expect, beforeAll, afterAll } from 'bun:test';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { paintingPath, museumLink } from '../public/mueseum-mode/painting-links.js';
const base = 'http://127.0.0.1:18097';
let server;
beforeAll(async () => {
  server = Bun.spawn(['bun', 'run', 'server.ts'], { env: { ...process.env, PORT: '18097' }, stdout: 'ignore', stderr: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(base + '/healthz')).ok) return; } catch {}
    await Bun.sleep(100);
  }
  throw new Error('Test server did not start');
});
afterAll(() => server?.kill());
test('permanent filename identity round trips special characters and nested paths', () => {
  for (const file of ['Giza in Particles.html', 'pours/2026-01-01/a #?% & 雪.html']) {
    const museum = new URL(museumLink(file, 'https://museum.example'));
    expect(museum.pathname).toBe('/mueseum-mode/');
    expect(museum.searchParams.get('painting')).toBe(file);
    expect(decodeURIComponent(paintingPath(file))).toBe('/visualizations/' + file);
  }
});
test('catalog discovers paintings and excludes support assets', async () => {
  const response = await fetch(base + '/api/visualizations');
  expect(response.ok).toBe(true);
  const { files } = await response.json();
  expect(files.length).toBeGreaterThan(30);
  expect(files.every(file => /\.(html?|png|jpe?g|gif|webp|avif|svg)$/i.test(file))).toBe(true);
  for (const file of files) expect((await fetch(base + paintingPath(file))).ok).toBe(true);
});

test('new nested special-character painting is discovered without a catalog edit', async () => {
  const directory = 'public/visualizations/catalog-test-fixture';
  const file = 'catalog-test-fixture/future #?% 雪.html';
  try {
    await mkdir(directory, { recursive: true });
    await writeFile('public/visualizations/' + file, '<title>Future painting</title>');
    const { files } = await (await fetch(base + '/api/visualizations')).json();
    expect(files).toContain(file);
    expect(await (await fetch(base + paintingPath(file))).text()).toContain('Future painting');
  } finally { await rm(directory, { recursive: true, force: true }); }
});
