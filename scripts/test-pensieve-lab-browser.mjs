/**
 * Real SQLite + Wasm browser integration. Only the speech recognizer and native
 * folder picker are substituted; the chosen folder uses actual OPFS handles.
 * No microphone, account, cloud folder provider or production data is required.
 */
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
const { chromium } = playwright.default || playwright;
const server = createServer(async (request, response) => {
  try {
    let pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname === '/museum-fixture') {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end('<!doctype html><title>Museum frame fixture</title><iframe title="Painting" allow="microphone; fullscreen" src="/visualizations/pensieve-terminal.html"></iframe>');
      return;
    }
    if (pathname.endsWith('/')) pathname += 'index.html';
    const filename = resolve(root, '.' + pathname);
    if (!filename.startsWith(root + sep)) throw new Error('Invalid path');
    const content = await readFile(filename);
    response.writeHead(200, {
      'content-type': { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2' }[extname(filename)] || 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    response.end(content);
  } catch { response.writeHead(404); response.end('Not found'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
  args: ['--no-sandbox'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, acceptDownloads: true });
await context.addInitScript(() => {
  window.__voiceTranscript = 'compare those two futures';
  window.SpeechRecognition = class {
    start() {
      queueMicrotask(() => {
        this.onstart?.();
        this.onresult?.({ results: [[{ transcript: window.__voiceTranscript }]] });
        this.onend?.();
      });
    }
    stop() { this.onend?.(); }
    abort() { this.onend?.(); }
  };
  Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true });
  Object.defineProperty(window, 'showDirectoryPicker', {
    configurable: true,
    value: async () => (await navigator.storage.getDirectory()).getDirectoryHandle('test-pensieve-sync', { create: true }),
  });
});
const page = await context.newPage();
const errors = [], remoteRequests = [];
context.on('page', target => target.on('pageerror', error => errors.push(error.message)));
page.on('pageerror', error => errors.push(error.message));
context.on('request', request => {
  if (!request.url().startsWith(origin) && !request.url().startsWith('blob:')) remoteRequests.push(request.url());
});
async function ready(target = page) {
  await target.waitForFunction(() => window.__pensieve?.ready || window.__pensieve?.error, { timeout: 30000 });
  assert.equal(await target.evaluate(() => window.__pensieve.error || null), null);
  await target.waitForFunction(() => !window.__pensieve.busy);
}
async function command(text, target = page) {
  const result = await target.evaluate(value => window.__pensieve.execute(value), text);
  assert.equal(result.ok, true, result.error);
  return result;
}
async function terminal(text) {
  await page.locator('#command-input').fill(text);
  await page.locator('#command-input').press('Enter');
  await page.waitForFunction(() => !window.__pensieve.busy);
}
try {
  await page.goto(origin + '/pensieve-lab/');
  await ready();
  const initial = await page.evaluate(() => ({
    mode: window.__pensieve.database.mode,
    result: window.__pensieve.currentExperiment,
  }));
  assert.equal(initial.mode, 'opfs');
  assert.equal(initial.result.id, 'experiment-42');
  assert.equal(initial.result.data.engine, 'WebAssembly');
  assert.equal(initial.result.data.runs, 100);
  assert.equal(initial.result.data.worlds.length, 2);
  assert.ok(await page.locator('#comparison-chart path').count() >= 4);

  await terminal('pensieve worlds list');
  assert.match(await page.locator('#terminal-log').innerText(), /baseline.*Baseline/s);
  await terminal('pensieve simulate --seed 42 --runs 100');
  assert.deepEqual(await page.evaluate(() => window.__pensieve.currentExperiment.data), initial.result.data);
  await page.locator('#seed-input').fill('17');
  await page.locator('#runs-input').selectOption('25');
  await page.locator('#run-btn').click();
  await page.waitForFunction(() => !window.__pensieve.busy && window.__pensieve.currentExperiment.data.seed === 17);
  assert.equal(await page.evaluate(() => window.__pensieve.currentExperiment.data.runs), 25);
  await page.locator('#voice-btn').click();
  await page.waitForFunction(() => !window.__pensieve.busy);
  assert.match(await page.locator('#terminal-log').innerText(), /voice › compare those two futures/);
  assert.match(await page.locator('#terminal-log').innerText(), /seed 17 · 25 paired futures/);

  const memory = 'browser regression gravity <img src=x onerror=alert(1)> remains literal\n“curly quotes” and a second line survive';
  await page.locator('#memory-input').fill(memory);
  await page.locator('#memory-save-btn').click();
  await page.waitForFunction(() => !window.__pensieve.busy);
  await terminal('pensieve memories search "browser regression gravity"');
  assert.match(await page.locator('#memory-list').innerText(), /<img src=x onerror=alert\(1\)>/);
  assert.equal(await page.locator('#memory-list img').count(), 0);
  await page.reload();
  await ready();
  await command('pensieve memories search "browser regression gravity"');
  assert.match(await page.locator('#memory-list').innerText(), /browser regression gravity/);

  const experimentDownload = page.waitForEvent('download');
  await command('pensieve export experiment-42');
  const exported = JSON.parse(await readFile(await (await experimentDownload).path(), 'utf8'));
  assert.equal(exported.documents[0].id, 'experiment-42');
  assert.deepEqual(exported.documents[0].data, initial.result.data);
  const allDownload = page.waitForEvent('download');
  await page.locator('#export-btn').click();
  const collection = (await readFile(await (await allDownload).path(), 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  assert.equal(collection[0].encoding, 'jsonl');
  assert.ok(collection.some(doc => doc.data?.text === memory));

  const importedMemory = {
    id: 'browser-import', type: 'memory', title: 'Portable thought',
    updatedAt: '2026-12-07T00:00:00.000Z', revision: 1, deviceId: 'another-device',
    data: { text: 'A thought imported through the real file input.' },
  };
  const portable = { format: 'pensieve-collection', version: 1, documents: [importedMemory] };
  await page.locator('#import-input').setInputFiles({ name: 'collection.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(portable)) });
  await page.waitForFunction(() => !window.__pensieve.busy);
  assert.equal((await page.evaluate(() => window.__pensieve.database.request('get', { id: 'browser-import' }))).data.text, importedMemory.data.text);

  // A valid first record followed by a malformed record must save nothing.
  await page.locator('#import-input').setInputFiles({
    name: 'broken.jsonl', mimeType: 'application/x-ndjson',
    buffer: Buffer.from(JSON.stringify({ format: 'pensieve-collection', version: 1 }) + '\n'
      + JSON.stringify({ ...importedMemory, id: 'must-not-save' }) + '\n{"id":"broken"}\n'),
  });
  await page.waitForFunction(() => !window.__pensieve.busy);
  assert.equal(await page.evaluate(() => window.__pensieve.database.request('get', { id: 'must-not-save' })), null);

  // Unsupported experiment payloads remain exportable and never block startup.
  const unsupported = { ...initial.result, id: 'unsupported-result', updatedAt: '2099-01-01T00:00:00.000Z',
    data: { ...initial.result.data, worlds: [null, null] } };
  delete unsupported.contentHash;
  await page.locator('#import-input').setInputFiles({
    name: 'unsupported.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'pensieve-collection', version: 1, documents: [unsupported] })),
  });
  await page.waitForFunction(() => !window.__pensieve.busy);
  await page.evaluate(() => localStorage.removeItem('pensieve-lab-active-experiment'));
  await page.reload();
  await ready();
  assert.notEqual(await page.evaluate(() => window.__pensieve.currentExperiment.id), 'unsupported-result');
  assert.ok(await page.evaluate(() => window.__pensieve.database.request('get', { id: 'unsupported-result' })));

  // Picker stub returns a real writable directory; sync reads/writes real files.
  await page.locator('#sync-connect-btn').click();
  await page.waitForFunction(() => !window.__pensieve.busy && window.__pensieve.sync.connected);
  await page.locator('#sync-now-btn').click();
  await page.waitForFunction(() => !window.__pensieve.busy);
  const snapshotNames = await page.evaluate(async () => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle('test-pensieve-sync');
    const names = [];
    for await (const entry of folder.values()) names.push(entry.name);
    return names;
  });
  assert.equal(snapshotNames.filter(name => /^pensieve-.*\.jsonl$/.test(name)).length, 1);
  await page.evaluate(async doc => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle('test-pensieve-sync');
    const handle = await folder.getFileHandle('pensieve-remote.jsonl', { create: true });
    const writer = await handle.createWritable();
    await writer.write(JSON.stringify({ format: 'pensieve-collection', version: 1 }) + '\n' + JSON.stringify(doc) + '\n');
    await writer.close();
  }, { ...importedMemory, id: 'folder-remote' });
  await command('pensieve sync');
  assert.ok(await page.evaluate(() => window.__pensieve.database.request('get', { id: 'folder-remote' })));

  const second = await context.newPage();
  await second.goto(origin + '/pensieve-lab/');
  await ready(second);
  await Promise.all([command('remember "first tab thought"'), command('remember "second tab thought"', second)]);
  assert.equal((await page.evaluate(() => window.__pensieve.database.request('searchMemories', { query: 'tab thought' }))).length, 2);
  const openRecord = await page.evaluate(() => window.__pensieve.currentExperiment);
  const revised = { ...openRecord, title: 'A deliberate update from the second tab',
    baseHash: openRecord.contentHash, revision: openRecord.revision + 1,
    data: { ...openRecord.data, model: { ...openRecord.data.model, name: 'Updated synthetic model label' } } };
  await second.locator('#import-input').setInputFiles({
    name: 'causal-update.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'pensieve-collection', version: 1, documents: [revised] })),
  });
  await second.waitForFunction(() => !window.__pensieve.busy);
  await page.waitForFunction(() => window.__pensieve.currentExperiment.title === 'A deliberate update from the second tab');
  assert.equal(await page.evaluate(() => window.__pensieve.currentExperiment.data.model.name), 'Updated synthetic model label');
  await second.close();

  await page.locator('#budget-select').selectOption('5000000000');
  assert.equal(await page.evaluate(() => window.__pensieve.budgetBytes), 5e9);
  await page.locator('#offline-btn').click();
  await page.waitForFunction(() => !window.__pensieve.busy && document.querySelector('#offline-btn').textContent.includes('Available offline'), { timeout: 30000 });
  await context.setOffline(true);
  await page.reload();
  await ready();
  await command('pensieve simulate --seed 9 --runs 25');
  assert.equal(await page.evaluate(() => window.__pensieve.currentExperiment.data.seed), 9);
  assert.equal(await page.evaluate(() => window.__pensieve.database.mode), 'opfs');
  assert.equal(await page.evaluate(() => window.__pensieve.budgetBytes), 5e9);
  await context.setOffline(false);

  const museum = await context.newPage();
  await museum.goto(origin + '/museum-fixture');
  await museum.frameLocator('iframe').locator('#command-input').waitFor();
  const frame = museum.frames().find(item => item.url().endsWith('/pensieve-lab/'));
  await ready(frame);
  await command('pensieve compare baseline flood-policy', frame);
  assert.match(await frame.locator('#sync-status').innerText(), /own.*tab/);
  await museum.close();

  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  if (process.env.PENSIEVE_SCREENSHOT_PATH) await page.screenshot({ path: process.env.PENSIEVE_SCREENSHOT_PATH, fullPage: true });
  assert.deepEqual(errors, []);
  assert.deepEqual(remoteRequests, []);
  console.log('PASS: actual Wasm + OPFS, deterministic terminal/GUI runs, voice adapter, memory persistence, safe rendering, JSON/JSONL export, validated imports, real folder files, two tabs, offline reload, museum iframe, mobile layout, no external requests.');
} finally {
  await context.close();
  await browser.close();
  await new Promise(done => server.close(done));
}
