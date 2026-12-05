import { test, expect, beforeAll, afterAll } from 'bun:test';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { paintingPath, museumLink, framePath, isStillImage } from '../public/mueseum-mode/painting-links.js';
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
    expect(new URL(museumLink(file, 'https://museum.example')).searchParams.get('painting')).toBe(file);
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

test('conversation magazines are cataloged, directly served, and museum-linkable', async () => {
  const exhibits = [
    { path: 'llama-tools-magazine.html', title: 'Llama Tools — The Workshop Issue', description: 'A playful, page-turning workshop magazine starring a tool-belted llama, with embedded cover art and maker-themed editorial spreads.' },
    { path: 'play-why-games-magazine.html', title: 'PLAY / WHY — Twenty years of games', description: 'A twenty-year interactive games retrospective exploring 31 influential games through five recurring themes: agency, power, identity, community, and renewal.' },
    { path: 'play-why-hologram-webgpu.html', title: 'PLAY / WHY — Holographic game archive', description: 'A WebGPU-powered holographic edition of PLAY / WHY, with animated magazine pages, shader-driven projection effects, particles, adjustable controls, and a CSS fallback.' }
  ];
  const catalogResponse = await fetch(base + '/api/visualizations');
  expect(catalogResponse.ok).toBe(true);
  const { files } = await catalogResponse.json();
  for (const exhibit of exhibits) {
    expect(files).toContain(exhibit.path);
    const response = await fetch(base + paintingPath(exhibit.path));
    expect(response.ok).toBe(true);
    expect(response.headers.get('content-type')).toContain('text/html');
    const html = await response.text();
    expect(html).toContain('<title>' + exhibit.title + '</title>');
    expect(html).toContain('<meta name="description" content="' + exhibit.description + '">');
    expect(html).not.toMatch(/<script\b[^>]*\bsrc\s*=\s*["']https?:\/\//i);
    expect(html).not.toMatch(/<link\b[^>]*\bhref\s*=\s*["']https?:\/\//i);
    const link = museumLink(exhibit.path, base);
    expect(new URL(link).searchParams.get('painting')).toBe(exhibit.path);
    const deepLinkResponse = await fetch(link);
    expect(deepLinkResponse.ok).toBe(true);
    expect(await deepLinkResponse.text()).toContain("searchParams.get('painting')");
  }
});

test('HappyBearLandia civic comics hang together, in reading order, as images', async () => {
  const { files } = await (await fetch(base + '/api/visualizations')).json();
  const comics = files.filter(file => file.startsWith('happybearlandia-civic-comics/'));
  expect(comics.map(file => file.split('/')[1].slice(0, 2))).toEqual(Array.from({ length: 14 }, (_, i) => String(i + 1).padStart(2, '0')));
  const first = files.indexOf(comics[0]);
  expect(files.slice(first, first + comics.length)).toEqual(comics);
  for (const file of comics) {
    const response = await fetch(base + paintingPath(file));
    expect(response.ok).toBe(true);
    expect(response.headers.get('content-type')).toContain('image/webp');
  }
});

test('still images open in frames through a page that fits them; live paintings load directly', async () => {
  const comic = "happybearlandia-civic-comics/09 · Eeyore's Birthday.webp";
  expect(isStillImage(comic)).toBe(true);
  expect(isStillImage('Giza in Particles.html')).toBe(false);
  expect(framePath('Giza in Particles.html')).toBe(paintingPath('Giza in Particles.html'));
  const url = new URL(framePath(comic), base);
  expect(url.pathname).toBe('/mueseum-mode/image-frame.html');
  expect(url.searchParams.get('src')).toBe(comic);
  const page = await fetch(url);
  expect(page.ok).toBe(true);
  expect(await page.text()).toContain('object-fit:contain');
});
