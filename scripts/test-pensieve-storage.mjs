/** Real-browser persistence/concurrency checks. Requires Playwright + Chromium. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../public');
let playwright;
try { playwright = await import('playwright'); }
catch (error) {
  const modules = process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES;
  if (!modules) throw error;
  playwright = await import(pathToFileURL(resolve(modules, 'playwright/index.js')).href);
}
playwright = playwright.default || playwright;
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname === '/') {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end('<!doctype html><title>Pensieve storage test</title>');
      return;
    }
    const filename = resolve(root, '.' + pathname);
    if (!filename.startsWith(root + sep)) throw new Error('Invalid path');
    const content = await readFile(filename);
    response.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm' }[extname(filename)] || 'application/octet-stream' });
    response.end(content);
  } catch { response.writeHead(404); response.end('Not found'); }
});
await new Promise(resolveListening => server.listen(0, '127.0.0.1', resolveListening));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await playwright.chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || playwright.chromium.executablePath(), args: ['--no-sandbox'] });
const context = await browser.newContext();
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const openDb = async (target, options) => {
  await target.goto(origin);
  return target.evaluate(async config => {
    const { createDatabase } = await import('/pensieve-lab/db-client.js');
    globalThis.db = createDatabase(config);
    return db.ready;
  }, options);
};
const request = (target, method, payload = {}) => target.evaluate(({ method, payload }) => db.request(method, payload), { method, payload });
const doc = (id, overrides = {}) => ({ id, type: 'memory', title: `Memory ${id}`, updatedAt: '2026-12-07T00:00:00.000Z', revision: 1, deviceId: 'browser-test', data: { text: 'gravity' }, ...overrides });

try {
  const status = await openDb(page, { databaseName: 'test-opfs' });
  assert.equal(status.mode, 'opfs', `Real OPFS is required for this test: ${status.detail}`);
  const original = await request(page, 'put', { doc: doc('alpha') });
  assert.match(original.contentHash, /^[a-f0-9]{64}$/);
  assert.equal((await request(page, 'get', { id: 'alpha' })).title, 'Memory alpha');
  assert.equal(await request(page, 'get', { id: 'missing' }), null);
  await openDb(page, { databaseName: 'test-opfs' });
  assert.equal((await request(page, 'get', { id: 'alpha' })).contentHash, original.contentHash, 'OPFS survives a page reload');

  const other = await context.newPage();
  await openDb(other, { databaseName: 'test-opfs' });
  await Promise.all(Array.from({ length: 16 }, (_, index) => request(index % 2 ? page : other, 'put', { doc: doc(`parallel-${String(index).padStart(2, '0')}`) })));
  assert.equal((await request(page, 'stats')).records, 17);
  assert.equal((await request(other, 'stats')).records, 17, 'Both tabs see the same database');

  const ids = [];
  let after;
  for (;;) {
    const documents = await request(page, 'list', { limit: 4, ...(after ? { after } : {}) });
    if (!documents.length) break;
    ids.push(...documents.map(value => value.id));
    after = documents.at(-1).id;
  }
  assert.equal(ids.length, 17);
  assert.equal(new Set(ids).size, 17);
  assert.deepEqual(ids, [...ids].sort());

  await request(page, 'put', { doc: doc('newest', { updatedAt: '2026-12-07T01:00:00.000Z', title: '100%_ gravity' }) });
  assert.equal((await request(page, 'list', { type: 'memory', order: 'recent', limit: 1 }))[0].id, 'newest');
  assert.deepEqual((await request(page, 'searchMemories', { query: '100%_' })).map(value => value.id), ['newest'], 'Search wildcards are literal');
  assert.deepEqual(await request(page, 'searchMemories', { query: "' OR 1=1 --" }), []);

  const conflictInput = doc('alpha', { title: 'Another device edit', revision: 9, deviceId: 'second-device' });
  const conflictResult = await request(page, 'merge', { documents: [conflictInput] });
  assert.equal(conflictResult.conflicts, 1);
  assert.equal((await request(page, 'get', { id: 'alpha' })).contentHash, original.contentHash, 'Unknown ancestry never overwrites a record');
  const repeated = await request(page, 'merge', { documents: [conflictInput] });
  assert.equal(repeated.unchanged, 1, 'Repeated conflict import is idempotent');
  const changed = await request(page, 'put', { doc: { ...original, title: 'A deliberate edit', revision: 2, baseHash: original.contentHash } });
  assert.equal(changed.id, original.id);
  assert.equal((await request(page, 'get', { id: 'alpha' })).title, 'A deliberate edit');

  const beforeBudget = await request(page, 'stats');
  await assert.rejects(request(page, 'merge', { documents: [doc('budget-a'), doc('budget-b', { data: { text: 'x'.repeat(90000) } })], budgetBytes: beforeBudget.bytes }), /collection budget/i);
  assert.equal(await request(page, 'get', { id: 'budget-a' }), null, 'Budget rollback is atomic');
  assert.equal(await request(page, 'get', { id: 'budget-b' }), null);
  assert.equal((await request(page, 'stats')).records, beforeBudget.records);
  await request(page, 'put', { doc: changed, budgetBytes: 1 });
  await assert.rejects(request(page, 'merge', { documents: [doc('valid-in-invalid-batch'), doc('invalid', { type: 'script' })] }), /Unknown document type/);
  assert.equal(await request(page, 'get', { id: 'valid-in-invalid-batch' }), null);
  await other.close();

  const fallbackStatus = await openDb(page, { databaseName: 'test-fallback', backend: 'indexeddb' });
  assert.equal(fallbackStatus.mode, 'indexeddb');
  await request(page, 'put', { doc: doc('idb-saved') });
  await openDb(page, { databaseName: 'test-fallback', backend: 'indexeddb' });
  assert.equal((await request(page, 'get', { id: 'idb-saved' })).id, 'idb-saved', 'IndexedDB snapshot survives reload');
  const secondFallback = await context.newPage();
  await openDb(secondFallback, { databaseName: 'test-fallback', backend: 'indexeddb' });
  await Promise.all([
    request(page, 'put', { doc: doc('idb-first-tab') }),
    request(secondFallback, 'put', { doc: doc('idb-second-tab') }),
  ]);
  assert.equal((await request(page, 'stats')).records, 3, 'IndexedDB tabs do not lose concurrent writes');
  await secondFallback.close();

  await openDb(page, { databaseName: 'test-memory', backend: 'memory' });
  await request(page, 'put', { doc: doc('temporary') });
  await openDb(page, { databaseName: 'test-memory', backend: 'memory' });
  assert.equal((await request(page, 'stats')).records, 0);
  assert.deepEqual(errors, []);
  console.log('PASS: SQLite-Wasm OPFS reload, cross-tab writes, pagination, search, conflict preservation, atomic budget rollback, IndexedDB reload/concurrency, explicit memory mode.');
} finally {
  await context.close();
  await browser.close();
  await new Promise(resolveClosed => server.close(resolveClosed));
}
