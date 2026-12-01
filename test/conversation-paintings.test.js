import { test, expect, beforeAll, afterAll } from 'bun:test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { museumLink } from '../public/mueseum-mode/painting-links.js';

const base = 'http://127.0.0.1:18098';
const paintings = ['hue-shift-studio.html', 'the-invention-of-magic.html'];
let server;

beforeAll(async () => {
  server = Bun.spawn(['bun', 'run', 'server.ts'], {
    env: { ...process.env, PORT: '18098' },
    stdout: 'ignore',
    stderr: 'ignore'
  });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base + '/healthz')).ok) return;
    } catch {}
    await Bun.sleep(100);
  }
  throw new Error('Conversation-paintings test server did not start');
});

afterAll(() => server?.kill());

test('both conversation paintings are discovered and directly addressable', async () => {
  const catalogResponse = await fetch(base + '/api/visualizations');
  expect(catalogResponse.ok).toBe(true);
  const { files } = await catalogResponse.json();
  for (const file of paintings) {
    expect(files).toContain(file);
    const response = await fetch(base + '/visualizations/' + file);
    expect(response.ok).toBe(true);
    expect(response.headers.get('content-type')).toContain('text/html');
    const html = await response.text();
    expect(html).toContain('<meta name="description"');
    expect(html).toContain('<title>');
  }
});

test('both paintings use the canonical museum share route', async () => {
  const shell = await (await fetch(base + '/mueseum-mode/')).text();
  for (const file of paintings) {
    const link = new URL(museumLink(file, base));
    expect(link.pathname).toBe('/mueseum-mode/');
    expect(link.searchParams.get('painting')).toBe(file);
    const response = await fetch(link.href);
    expect(response.ok).toBe(true);
    expect(await response.text()).toBe(shell);
  }
});

test('paintings use the museum-local Three.js and D3 builds, not remote runtimes', async () => {
  const [three, d3, ...pages] = await Promise.all([
    fetch(base + '/vendor/three.module.js'),
    fetch(base + '/vendor/periodic-d3-7.9.0.min.js'),
    ...paintings.map(file => fetch(base + '/visualizations/' + file).then(response => response.text()))
  ]);
  expect(three.ok).toBe(true);
  expect(d3.ok).toBe(true);
  for (const html of pages) {
    expect(html).toContain('../vendor/three.module.js');
    expect(html).toContain('../vendor/periodic-d3-7.9.0.min.js');
    expect(html).not.toContain('claude.ai');
    expect(html).not.toContain('chatgpt.com');
    expect(html).not.toMatch(/\bsk-[A-Za-z0-9_-]{20,}\b/);
  }
});

test('inline Three.js module scripts pass a JavaScript syntax check', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'pensieve-conversation-paintings-'));
  try {
    for (const painting of paintings) {
      const html = await (await fetch(base + '/visualizations/' + painting)).text();
      const scripts = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map(match => match[1]);
      expect(scripts.length).toBe(1);
      const path = join(directory, painting.replace('.html', '.mjs'));
      await writeFile(path, scripts[0], 'utf8');
      const checked = Bun.spawnSync(['node', '--check', path], { stdout: 'pipe', stderr: 'pipe' });
      if (checked.exitCode !== 0) throw new Error(checked.stderr.toString());
      expect(checked.exitCode).toBe(0);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
