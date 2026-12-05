import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import http from 'node:http';

const PAGE = 'public/visualizations/world-conversation/index.html';
const servers = [];
let branch, branchPort;

async function freePort() {
  const probe = createServer();
  await new Promise((resolve, reject) => probe.listen(0, '127.0.0.1', error => error ? reject(error) : resolve()));
  const { port } = probe.address();
  await new Promise(resolve => probe.close(resolve));
  return port;
}

async function startMuseum(dataUrl) {
  const port = await freePort();
  let stderr = '';
  const child = spawn('bun', ['run', 'server.ts'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port), WORLD_CONVERSATION_DATA_URL: dataUrl },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  child.stderr.on('data', chunk => { stderr = (stderr + chunk.toString()).slice(-8000); });
  servers.push(child);
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) break;
    try {
      const response = await fetch(`http://127.0.0.1:${port}/healthz`);
      if (response.ok) return `http://127.0.0.1:${port}`;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error('museum server did not start: ' + stderr);
}

before(async () => {
  // A stand-in for the world-conversation-data branch on raw.githubusercontent.com.
  branchPort = await freePort();
  branch = http.createServer((req, res) => {
    if (req.url === '/index.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ version: 1, days: [{ date: '2099-01-01', file: 'days/2099-01-01.json', headline: 'From the branch', topics: 0, links: 0 }] }));
    } else if (req.url === '/days/2099-01-02.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{ not json');
    } else {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise(resolve => branch.listen(branchPort, '127.0.0.1', resolve));
});

after(() => {
  for (const child of servers) if (child.exitCode === null) child.kill('SIGTERM');
  branch?.close();
});

test('the exhibit is self-contained, titled, described and has valid inline JavaScript', async () => {
  const html = await readFile(PAGE, 'utf8');
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /<title>[^<]+<\/title>/i);
  assert.match(html, /<meta name="description" content="[^"]+"/i);
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc=/i, 'no external scripts');
  assert.doesNotMatch(html, /<link\b[^>]*rel=["']stylesheet["'][^>]*href=/i, 'no external stylesheets');
  assert.doesNotMatch(html, /fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|unpkg\.com|type="importmap"/, 'nothing loaded from a CDN');
  assert.match(html, /import\('\/vendor\/three-r186\/three\.module\.min\.js'\)/);
  assert.match(html, /\/api\/world-conversation\//);
  assert.doesNotMatch(html, /(?:sk-[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,})/);

  const ids = [...html.matchAll(/\s+id=["']([^"']+)["']/gi)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'duplicate DOM ids');
  for (const match of html.matchAll(/\$\(\s*["']#([\w-]+)[^"']*["']\s*\)/g)) {
    assert.ok(ids.includes(match[1]), 'references missing #' + match[1]);
  }
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/type=["']application\/json["']/.test(match[1])) {
      const snap = JSON.parse(match[2]);
      assert.ok(snap.index.days.length >= 1 && snap.day.topics.length >= 20, 'embedded snapshot is a real day');
      continue;
    }
    assert.doesNotThrow(() => new Function(match[2]), 'invalid inline JavaScript');
  }
});

test('bundled days are valid and consistent with the bundled index', async () => {
  const index = JSON.parse(await readFile('public/visualizations/world-conversation/data/index.json', 'utf8'));
  const clusters = ['politics', 'sports', 'science', 'economy', 'culture', 'planet', 'law', 'conflict'];
  assert.ok(index.days.length >= 2);
  for (const entry of index.days) {
    const day = JSON.parse(await readFile('public/visualizations/world-conversation/data/' + entry.file, 'utf8'));
    assert.equal(day.date, entry.date);
    const ids = new Set(day.topics.map(t => t.id));
    assert.equal(ids.size, day.topics.length, entry.date + ' has duplicate topic ids');
    for (const t of day.topics) {
      assert.ok(clusters.includes(t.cluster), `${entry.date} ${t.id}: unknown cluster`);
      assert.ok(t.heat >= 0.1 && t.heat <= 1, `${entry.date} ${t.id}: heat out of range`);
      assert.ok(t.sources.length && t.sources.every(s => /^https:\/\//.test(s.url)), `${entry.date} ${t.id}: needs https sources`);
    }
    for (const l of day.links) assert.ok(ids.has(l.a) && ids.has(l.b), `${entry.date}: link ${l.a}–${l.b} names a missing topic`);
    for (const o of day.openings || []) assert.ok(ids.has(o.a) && ids.has(o.b), `${entry.date}: opening ${o.a}–${o.b} names a missing topic`);
  }
});

test('the museum lists and serves the exhibit and its vendored three.js and fonts', async () => {
  const base = await startMuseum('off');
  const { files } = await (await fetch(base + '/api/visualizations')).json();
  assert.ok(files.includes('world-conversation/index.html'), 'missing from /api/visualizations');
  assert.ok(!files.some(f => f.startsWith('world-conversation/data/')), 'data files must not hang as paintings');
  const page = await fetch(base + '/visualizations/world-conversation/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type') || '', /text\/html/);
  for (const [path, type] of [
    ['/vendor/three-r186/three.module.min.js', /javascript/],
    ['/vendor/three-r186/three.core.js', /javascript/],
    ['/vendor/three-r186/addons/webgl/OrbitControls.js', /javascript/],
    ['/vendor/three-r186/addons/webgl/RoomEnvironment.js', /javascript/],
    ['/vendor/fonts/instrument-sans-latin-400-normal.woff2', /font\/woff2/],
    ['/vendor/fonts/newsreader-latin-600-normal.woff2', /font\/woff2/],
  ]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get('content-type') || '', type, path);
  }
  for (const addon of ['OrbitControls.js', 'RoomEnvironment.js']) {
    const source = await readFile('public/vendor/three-r186/addons/webgl/' + addon, 'utf8');
    assert.match(source, /} from '\.\.\/\.\.\/three\.module\.min\.js';/, addon + ' must import the vendored WebGL build');
  }
});

test('with the data branch unreachable, the API serves the bundled copy and refuses other paths', async () => {
  const base = await startMuseum('http://127.0.0.1:9/unreachable');
  const index = await fetch(base + '/api/world-conversation/index.json');
  assert.equal(index.status, 200);
  assert.equal(index.headers.get('x-data-source'), 'bundled');
  const bundled = JSON.parse(await readFile('public/visualizations/world-conversation/data/index.json', 'utf8'));
  assert.deepEqual(await index.json(), bundled);
  const day = await fetch(base + '/api/world-conversation/' + bundled.days.at(-1).file);
  assert.equal(day.status, 200);
  for (const bad of ['server.ts', '../server.ts', 'days/../../server.ts', 'days/2026-1-1.json', 'index.json.bak', '%2e%2e/server.ts']) {
    const response = await fetch(base + '/api/world-conversation/' + bad);
    assert.equal(response.status, 404, bad + ' should be refused');
  }
});

test('with the data branch up, the API serves the branch and never passes along broken JSON', async () => {
  const base = await startMuseum(`http://127.0.0.1:${branchPort}/`);
  const index = await fetch(base + '/api/world-conversation/index.json');
  assert.equal(index.status, 200);
  assert.equal(index.headers.get('x-data-source'), 'branch');
  assert.equal((await index.json()).days[0].headline, 'From the branch');
  const broken = await fetch(base + '/api/world-conversation/days/2099-01-02.json');
  assert.equal(broken.status, 404, 'a broken branch file with no bundled copy is a 404, not bad JSON');
  const missing = await fetch(base + '/api/world-conversation/days/2026-11-29.json');
  assert.equal(missing.status, 200, 'falls back to the bundled day');
  assert.equal(missing.headers.get('x-data-source'), 'bundled');
});
