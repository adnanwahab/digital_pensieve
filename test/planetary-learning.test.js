import { test, expect, beforeAll, afterAll } from 'bun:test';

const base = 'http://127.0.0.1:18098';
const paintings = [
  '8-billion-players-learning-arcade.html',
  'planetary-learning-pipeline.html',
  'global-learning-capacity-simulator.html',
  'helios-learning-ecosystem.html',
  'helios-weekend-projects-explorer.html',
];
let server;

beforeAll(async () => {
  server = Bun.spawn(['bun', 'run', 'server.ts'], {
    env: { ...process.env, PORT: '18098' },
    stdout: 'ignore',
    stderr: 'ignore',
  });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base + '/healthz')).ok) return;
    } catch {}
    await Bun.sleep(100);
  }
  throw new Error('Test server did not start');
});

afterAll(() => server?.kill());

test('all planetary learning paintings are discovered by the live visualization API', async () => {
  const response = await fetch(base + '/api/visualizations');
  expect(response.ok).toBe(true);
  const payload = await response.json();
  for (const name of paintings) expect(payload.files).toContain(name);
});

test('each painting has a permanent directly-served HTML route and readable metadata', async () => {
  for (const name of paintings) {
    const response = await fetch(base + '/visualizations/' + encodeURIComponent(name));
    expect(response.ok).toBe(true);
    expect(response.headers.get('content-type')).toContain('text/html');
    const html = await response.text();
    expect(html).toContain('<title>');
    expect(html).toContain('name="description"');
    expect(html).not.toContain('AppBlock');
    expect(html).not.toContain('globalThis.__bindings');
    expect(html).not.toContain('https://cdn.');
    const scripts = [...html.matchAll(/<script(?:\\s[^>]*)?>([\\s\\S]*?)<\\/script>/gi)];
    for (const script of scripts) expect(() => new Function(script[1])).not.toThrow();
  }
});

test('weekend project explorer preserves the exact eight-billion combinatorial space', async () => {
  const response = await fetch(base + '/visualizations/helios-weekend-projects-explorer.html');
  const html = await response.text();
  const domainMatch = html.match(/const DOMAINS=(\\{[\\s\\S]*?\\});\\s*const AXES=/);
  const axesMatch = html.match(/const AXES=(\\[[\\s\\S]*?\\]);\\s*const TOTAL/);
  expect(domainMatch).not.toBeNull();
  expect(axesMatch).not.toBeNull();
  const domains = JSON.parse(domainMatch[1]);
  const axes = JSON.parse(axesMatch[1]);
  expect(Object.keys(domains)).toHaveLength(8);
  expect(Object.values(domains).flat()).toHaveLength(80);
  expect(axes).toHaveLength(8);
  expect(axes.every(axis => axis[1].length === 10)).toBe(true);
  expect(8 * 10 * Math.pow(10, 8)).toBe(8_000_000_000);
});
