import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../public/pensieve-lab/sw.js', import.meta.url), 'utf8');
const ORIGIN = 'https://pensieve.test';
const MANIFEST = '/pensieve-lab/offline-manifest.json';
const APP = '/pensieve-lab/app.js';
const COMMANDS = '/pensieve-lab/commands.js';
const manifest = { version: 1, assets: [APP, COMMANDS] };
const pathOf = input => new URL(typeof input === 'string' ? input : input.url, ORIGIN).pathname;

function worker({ network, entries = [], rejectPut = false, cachedManifest = true } = {}) {
  const listeners = new Map();
  const stored = new Map(entries);
  if (cachedManifest) stored.set(MANIFEST, Response.json(manifest));
  const calls = { fetch: [], match: [], put: [], addAll: [], skipWaiting: 0 };
  const fetch = async (input, options) => {
    calls.fetch.push({ path: pathOf(input), options, request: input });
    return network ? network(input, options) : new Response('network: ' + pathOf(input));
  };
  const cache = {
    async match(input) {
      const path = pathOf(input);
      calls.match.push(path);
      return stored.get(path)?.clone();
    },
    async put(input, response) {
      const path = pathOf(input);
      calls.put.push(path);
      if (rejectPut) throw new DOMException('Storage quota exceeded.', 'QuotaExceededError');
      stored.set(path, response.clone());
    },
    async addAll(requests) {
      calls.addAll.push(requests.map(pathOf));
      const fetched = await Promise.all(requests.map(async request => {
        const response = await fetch(request);
        if (!response.ok) throw new TypeError('Required offline asset is missing: ' + pathOf(request));
        return [pathOf(request), response];
      }));
      // Model Cache.addAll's all-or-nothing insertion of required assets.
      for (const [path, response] of fetched) stored.set(path, response.clone());
    },
  };
  class WorkerRequest extends Request {
    constructor(input, options) {
      super(typeof input === 'string' ? new URL(input, ORIGIN) : input, options);
    }
  }
  runInNewContext(source, {
    URL, Request: WorkerRequest, fetch,
    caches: { async open() { return cache; } },
    self: {
      location: { origin: ORIGIN },
      addEventListener(type, listener) { listeners.set(type, listener); },
      async skipWaiting() { calls.skipWaiting++; },
    },
  }, { filename: 'pensieve-lab/sw.js' });
  return {
    calls, stored,
    request(path, options) {
      let response;
      listeners.get('fetch')({
        request: new Request(new URL(path, ORIGIN), options),
        respondWith(value) { response = value; },
      });
      return response;
    },
    install() {
      let completion;
      listeners.get('install')({ waitUntil(value) { completion = value; } });
      return completion;
    },
  };
}

test('successful network JavaScript wins even if updating its cache exceeds quota', async () => {
  const fresh = new Response('export const version = "fresh";', {
    headers: { 'Content-Type': 'application/javascript' },
  });
  const instance = worker({
    network: async () => fresh,
    entries: [[APP, new Response('export const version = "stale";')]],
    rejectPut: true,
  });
  const response = await instance.request(APP);
  assert.equal(response, fresh, 'A cache write failure must not substitute the stale cached response.');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'application/javascript');
  assert.equal(await response.text(), 'export const version = "fresh";');
  assert.deepEqual(instance.calls.put, [APP]);
  assert.deepEqual(instance.calls.match, [MANIFEST], 'No fallback cache read follows a healthy network response.');
});

test('network failures fall back to cached allowlisted assets and remain failures when no copy exists', async () => {
  const offline = new TypeError('Network unavailable.');
  const instance = worker({
    network: async () => { throw offline; },
    entries: [[APP, new Response('cached working application')]],
  });
  assert.equal(await (await instance.request(APP)).text(), 'cached working application');
  await assert.rejects(instance.request(COMMANDS), error => error === offline);
  assert.deepEqual(instance.calls.match, [MANIFEST, APP, COMMANDS]);
  assert.deepEqual(instance.calls.put, []);
});

test('API data, collection files, and other exhibits bypass the asset cache', async () => {
  const instance = worker();
  for (const path of ['/api/pensieve/collection', '/pensieve-lab/collection.jsonl', '/another-exhibit/app.js']) {
    assert.equal(await (await instance.request(path)).text(), 'network: ' + path);
  }
  assert.deepEqual(instance.calls.match, [MANIFEST]);
  assert.deepEqual(instance.calls.put, []);
  assert.equal(instance.request('/api/pensieve/collection', { method: 'POST', body: 'private memory' }), undefined);
  assert.equal(instance.request('https://another-origin.test/pensieve-lab/app.js'), undefined);
  assert.equal(instance.calls.fetch.length, 3, 'Non-GET and cross-origin traffic is not intercepted.');
});

test('installation rejects a missing required asset without activating an incomplete offline app', async () => {
  const instance = worker({
    cachedManifest: false,
    network: async input => {
      const path = pathOf(input);
      if (path === MANIFEST) return Response.json(manifest);
      if (path === COMMANDS) return new Response('Missing', { status: 404 });
      return new Response('complete dependency');
    },
  });
  await assert.rejects(instance.install(), /Required offline asset is missing/);
  assert.deepEqual(Array.from(instance.calls.addAll[0]), manifest.assets);
  assert.equal(instance.calls.skipWaiting, 0);
  assert.deepEqual(instance.calls.put, [], 'Do not publish the manifest after an incomplete asset installation.');
  assert.equal(instance.stored.size, 0);
  const dependencyRequests = instance.calls.fetch.filter(call => call.path !== MANIFEST);
  assert.ok(dependencyRequests.every(call => call.request.cache === 'reload'));
});
