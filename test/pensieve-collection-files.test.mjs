import assert from 'node:assert/strict';
import test from 'node:test';
import {
  collectionChunks, importCollectionFile, readCollection,
  validateCollectionFile, writeCollection,
} from '../public/pensieve-lab/collection-files.js';
import { createFolderSync } from '../public/pensieve-lab/folder-sync.js';
import {
  COLLECTION_FORMAT, SCHEMA_VERSION, MAX_DOCUMENT_BYTES,
  classifyMerge, prepareDocument, validateDocument,
} from '../public/pensieve-lab/db-schema.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const header = { format: COLLECTION_FORMAT, version: SCHEMA_VERSION, encoding: 'jsonl' };

function record(id, changes = {}) {
  return {
    id, type: 'memory', title: 'A gravity memory', revision: 1,
    updatedAt: '2026-12-07T12:00:00.000Z', deviceId: 'device-a',
    data: { text: 'Gravity, λ, and an orbit 🪐' }, ...changes,
  };
}

function lines(records, { prefix = '', newline = '\n', finalNewline = true } = {}) {
  return prefix + [header, ...records].map(value => JSON.stringify(value)).join(newline)
    + (finalNewline ? newline : '');
}

async function collect(iterator) {
  const values = [];
  for await (const value of iterator) values.push(value);
  return values;
}

/** Real File slicing, with deliberately tiny stream chunks and observable full reads. */
class ChunkedFile extends File {
  constructor(contents, { chunkSize = 31, forbidFullRead = true } = {}) {
    const bytes = typeof contents === 'string' ? encoder.encode(contents) : contents;
    super([bytes], 'collection.jsonl', { type: 'application/x-ndjson' });
    this.sourceBytes = bytes;
    this.chunkSize = chunkSize;
    this.forbidFullRead = forbidFullRead;
    this.reads = { streams: 0, bytes: 0, maxChunk: 0, full: 0, slices: [], cancellations: 0 };
  }
  slice(start, end, type) {
    this.reads.slices.push([start, end]);
    return super.slice(start, end, type);
  }
  async text() {
    this.reads.full++;
    if (this.forbidFullRead) throw new Error('Unexpected whole-file text read.');
    return super.text();
  }
  async arrayBuffer() {
    this.reads.full++;
    if (this.forbidFullRead) throw new Error('Unexpected whole-file byte read.');
    return super.arrayBuffer();
  }
  stream() {
    this.reads.streams++;
    let offset = 0;
    const file = this;
    return new ReadableStream({
      pull(controller) {
        if (offset >= file.sourceBytes.byteLength) { controller.close(); return; }
        const chunk = file.sourceBytes.subarray(offset, offset + file.chunkSize);
        offset += chunk.byteLength;
        file.reads.bytes += chunk.byteLength;
        file.reads.maxChunk = Math.max(file.reads.maxChunk, chunk.byteLength);
        controller.enqueue(chunk);
      },
      cancel() { file.reads.cancellations++; },
    });
  }
}

/** Mock only storage and pagination; use the production record/hash/merge rules. */
async function database(initial = []) {
  const rows = new Map(await Promise.all(initial.map(async value => {
    const prepared = await prepareDocument(value);
    return [prepared.id, prepared];
  })));
  const calls = [];
  return {
    rows, calls,
    async request(method, payload = {}) {
      calls.push({ method, payload: structuredClone(payload) });
      if (method === 'list') {
        return [...rows.values()].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
          .filter(value => !payload.after || value.id > payload.after).slice(0, payload.limit);
      }
      assert.equal(method, 'merge');
      const counts = { inserted: 0, updated: 0, conflicts: 0, unchanged: 0 };
      for (const value of payload.documents) {
        const incoming = await prepareDocument(value);
        const decision = classifyMerge(rows.get(incoming.id), incoming);
        if (decision.action === 'unchanged'
          || (decision.action === 'conflict' && rows.has(decision.doc.id))) {
          counts.unchanged++;
          continue;
        }
        counts[{ insert: 'inserted', update: 'updated', conflict: 'conflicts' }[decision.action]]++;
        rows.set(decision.doc.id, decision.doc);
      }
      return counts;
    },
  };
}

function writableHandle({ failAtWrite = 0 } = {}) {
  const state = { chunks: [], writes: 0, closed: false, aborted: false, contents: 'previous snapshot' };
  return {
    state,
    async createWritable() {
      return {
        async write(chunk) {
          state.writes++;
          if (state.writes === failAtWrite) throw new Error('Disk is full.');
          state.chunks.push(chunk.slice());
        },
        async close() {
          state.closed = true;
          state.contents = await new Blob(state.chunks).text();
        },
        async abort() { state.aborted = true; state.chunks = []; },
      };
    },
  };
}

test('JSONL reads incrementally across multibyte UTF-8, BOM, CRLF, and final unterminated lines', async () => {
  const records = Array.from({ length: 40 }, (_, index) => record('memory-' + index));
  const file = new ChunkedFile(lines(records, { prefix: '\uFEFF', newline: '\r\n', finalNewline: false }), { chunkSize: 7 });
  const iterator = readCollection(file);
  assert.deepEqual((await iterator.next()).value, validateDocument(records[0]));
  assert.ok(file.reads.bytes < file.size, 'The first record arrives before the rest of the file is read.');
  assert.deepEqual(await collect(iterator), records.slice(1).map(validateDocument));
  assert.equal(file.reads.full, 0);
  assert.equal(file.reads.streams, 1);
  assert.equal(file.reads.maxChunk, 7);
  assert.deepEqual(file.reads.slices, [[0, 4096]]);
});

test('closing a JSONL iterator early cancels its file reader', async () => {
  const file = new ChunkedFile(lines(Array.from({ length: 20 }, (_, i) => record('memory-' + i))));
  for await (const value of readCollection(file)) { assert.equal(value.id, 'memory-0'); break; }
  assert.equal(file.reads.cancellations, 1);
  assert.ok(file.reads.bytes < file.size);
});

test('export paginates past settings-only pages and round-trips every portable record', async () => {
  const records = Array.from({ length: 67 }, (_, index) => record('record-' + String(index).padStart(3, '0'), {
    type: index < 25 || index === 49 ? 'setting' : 'memory',
    data: index < 25 || index === 49 ? { privateDeviceSetting: true } : { text: 'Memory ' + index },
  }));
  const db = await database(records);
  const iterator = collectionChunks(db, { deviceId: 'device-export' });
  const first = (await iterator.next()).value;
  const exportedHeader = JSON.parse(decoder.decode(first));
  assert.equal(exportedHeader.format, COLLECTION_FORMAT);
  assert.equal(exportedHeader.deviceId, 'device-export');
  assert.equal(db.calls.length, 0, 'Yield the header without preloading the collection.');
  const chunks = [first, ...await collect(iterator)];
  const exported = new File(chunks, 'roundtrip.jsonl');
  const imported = await collect(readCollection(exported));
  assert.deepEqual(imported.map(value => value.id), records.filter(value => value.type !== 'setting').map(value => value.id));
  assert.ok(imported.every(value => value.type === 'memory'));
  assert.equal(imported.length, 41);
  assert.deepEqual(db.calls.map(call => call.payload), [
    { limit: 25 }, { limit: 25, after: 'record-024' },
    { limit: 25, after: 'record-049' }, { limit: 25, after: 'record-066' },
  ]);
});

test('import batches portable records, merges causal edits, preserves conflicts, and is retryable', async () => {
  const local = [record('same'), record('edit'), record('branch', { data: { text: 'Local branch' } })];
  const db = await database(local);
  const incoming = [
    record('new'), record('same', { deviceId: 'device-b' }),
    record('edit', { revision: 2, baseHash: db.rows.get('edit').contentHash, data: { text: 'Explicit edit' } }),
    record('branch', { revision: 99, deviceId: 'device-b', data: { text: 'Independent branch' } }),
    ...Array.from({ length: 21 }, (_, i) => record('extra-' + i)),
    record('private-settings', { type: 'setting', data: { deviceId: 'do-not-import', budget: 5e9 } }),
  ];
  const file = new ChunkedFile(lines(incoming));
  const progress = [];
  const result = await importCollectionFile(db, file, { budgetBytes: 4e6, onProgress: value => progress.push(value) });
  assert.deepEqual(result, { inserted: 22, updated: 1, conflicts: 1, unchanged: 1, processed: 25, total: 25 });
  assert.deepEqual(db.calls.map(call => call.payload.documents.length), [20, 5]);
  assert.ok(db.calls.every(call => call.method === 'merge' && call.payload.budgetBytes === 4e6));
  assert.deepEqual(progress.map(value => value.processed), [20, 25]);
  assert.equal(file.reads.streams, 2, 'One complete validation pass precedes the mutation pass.');
  assert.equal(file.reads.full, 0);
  assert.equal(db.rows.has('private-settings'), false);
  assert.equal(db.rows.get('edit').data.text, 'Explicit edit');
  assert.equal(db.rows.get('branch').data.text, 'Local branch');
  const conflict = [...db.rows.values()].filter(value => value.conflictOf === 'branch');
  assert.equal(conflict.length, 1);
  assert.equal(conflict[0].data.text, 'Independent branch');
  assert.deepEqual(await importCollectionFile(db, file), {
    inserted: 0, updated: 0, conflicts: 0, unchanged: 25, processed: 25, total: 25,
  });
});

test('a malformed late record prevents every mutation, even after multiple would-be batches', async () => {
  const good = Array.from({ length: 46 }, (_, index) => record('memory-' + index));
  const db = await database([record('already-saved')]);
  const progress = [];
  const bad = record('bad-last-record', { revision: 0 });
  await assert.rejects(importCollectionFile(db, new ChunkedFile(lines([...good, bad])), {
    onProgress: value => progress.push(value),
  }), /revision/);
  assert.equal(db.calls.length, 0);
  assert.equal(progress.length, 0);
  assert.deepEqual([...db.rows.keys()], ['already-saved']);
  await assert.rejects(importCollectionFile(db, new ChunkedFile(lines(good) + '{"id":"truncated"')), SyntaxError);
  assert.equal(db.calls.length, 0);
});

test('invalid schema versions, unsafe IDs, document types, and prototype keys fail before merge', async () => {
  const db = await database();
  const inputs = [
    JSON.stringify({ ...header, version: SCHEMA_VERSION + 1 }) + '\n' + JSON.stringify(record('valid')) + '\n',
    JSON.stringify({ format: 'unrelated', version: SCHEMA_VERSION, documents: [record('valid')] }),
    lines([record('../escape')]),
    lines([record('bad-id; DROP TABLE documents;')]),
    lines([record('valid-id', { type: 'executable' })]),
    lines([record('valid-id', { contentHash: 'trusted-looking-but-not-a-hash' })]),
    lines([record('valid-id', { data: JSON.parse('{"__proto__":{"polluted":true}}') })]),
  ];
  for (const input of inputs) {
    await assert.rejects(importCollectionFile(db, new File([input], 'bad-collection.json')));
    assert.equal(db.calls.length, 0);
  }
  assert.equal({}.polluted, undefined);
});

test('small JSON envelopes and empty collections validate, and device settings are excluded', async () => {
  const envelope = { ...header, documents: [record('portable'), record('private', { type: 'setting' })] };
  const file = new File([JSON.stringify(envelope, null, 2)], 'collection.json');
  assert.deepEqual(await validateCollectionFile(file), { count: 1, bytes: file.size });
  const db = await database();
  const result = await importCollectionFile(db, file);
  assert.equal(result.processed, 1);
  assert.deepEqual([...db.rows.keys()], ['portable']);
  const empty = new File([lines([])], 'empty.jsonl');
  assert.deepEqual(await validateCollectionFile(empty), { count: 0, bytes: empty.size });
});

test('malformed UTF-8 rejects both JSONL and JSON envelopes before any mutation', async () => {
  const corrupt = value => {
    const [before, after] = value.split('BYTE_MARKER');
    return new File([before, Uint8Array.from([0xc3, 0x28]), after], 'corrupt-collection.json');
  };
  const doc = record('broken', { data: { text: 'BYTE_MARKER' } });
  const db = await database();
  await assert.rejects(importCollectionFile(db, corrupt(lines([doc]))), TypeError);
  assert.equal(db.calls.length, 0);
  await assert.rejects(importCollectionFile(db, corrupt(JSON.stringify({ ...header, documents: [doc] }))), TypeError);
  assert.equal(db.calls.length, 0);
});

test('oversized Unicode records and unbounded unterminated lines are stopped during validation', async () => {
  const db = await database();
  const oversized = record('too-large', { data: { text: '🪐'.repeat(Math.ceil(MAX_DOCUMENT_BYTES / 4)) } });
  await assert.rejects(importCollectionFile(db, new ChunkedFile(lines([oversized]), { chunkSize: 64 * 1024 })), /5 MiB|too large/);
  assert.equal(db.calls.length, 0);
  const longLine = new ChunkedFile(JSON.stringify(header) + '\n' + 'x'.repeat(MAX_DOCUMENT_BYTES + 1024 * 1024), { chunkSize: 64 * 1024 });
  await assert.rejects(validateCollectionFile(longLine), /too large/);
  assert.ok(longLine.reads.bytes < longLine.size, 'Stop reading once an unterminated record exceeds the bound.');
  assert.equal(longLine.reads.cancellations, 1);
});

test('the collection budget is enforced before a file is read or a database request is made', async () => {
  const file = new ChunkedFile(lines([record('memory')]));
  const db = await database();
  await assert.rejects(importCollectionFile(db, file, { budgetBytes: file.size - 1 }), /budget/);
  assert.deepEqual(file.reads, { streams: 0, bytes: 0, maxChunk: 0, full: 0, slices: [], cancellations: 0 });
  assert.equal(db.calls.length, 0);
});

test('streamed file export closes on success and aborts without replacing a snapshot on failure', async () => {
  const db = await database([record('memory-a'), record('memory-b')]);
  const success = writableHandle();
  const result = await writeCollection(db, success, { deviceId: 'writing-device' });
  assert.equal(result.method, 'file');
  assert.equal(result.bytes, encoder.encode(success.state.contents).byteLength);
  assert.equal(success.state.closed, true);
  assert.equal(success.state.aborted, false);
  assert.deepEqual((await collect(readCollection(new File([success.state.contents], 'saved.jsonl')))).map(value => value.id), ['memory-a', 'memory-b']);
  const failed = writableHandle({ failAtWrite: 3 });
  await assert.rejects(writeCollection(db, failed), /Disk is full/);
  assert.equal(failed.state.closed, false);
  assert.equal(failed.state.aborted, true);
  assert.equal(failed.state.contents, 'previous snapshot');
});

test('a stalled export cursor fails and aborts instead of looping forever', async () => {
  const db = { request: async () => [record('same-cursor')] };
  const handle = writableHandle();
  await assert.rejects(writeCollection(db, handle), /cursor did not advance/);
  assert.equal(handle.state.aborted, true);
  assert.equal(handle.state.closed, false);
});

async function withGlobals(values, action) {
  const originals = new Map(Object.keys(values).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  try {
    for (const [key, value] of Object.entries(values)) Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
    return await action();
  } finally {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

function unavailableConnectionStore() {
  return {
    open() {
      const request = {};
      queueMicrotask(() => { request.error = new Error('IndexedDB unavailable.'); request.onerror(); });
      return request;
    },
  };
}

test('folder sync filters unrelated files, merges in order, and writes only this device snapshot', async () => {
  const db = await database([record('local'), record('private', { type: 'setting' })]);
  const handle = writableHandle();
  const reads = [], writes = [], locks = [], statuses = [];
  const folder = {
    name: 'My collection',
    async queryPermission() { return 'granted'; },
    async *values() {
      yield { kind: 'file', name: 'unrelated.jsonl', getFile() { throw new Error('Unrelated file accessed.'); } };
      yield { kind: 'directory', name: 'pensieve-directory.jsonl' };
      for (const name of ['pensieve-b.jsonl', 'pensieve-a.jsonl']) {
        yield { kind: 'file', name, async getFile() { reads.push(name); return new File([lines([record(name.slice(0, -6))])], name); } };
      }
    },
    async getFileHandle(name, options) { writes.push({ name, options }); return handle; },
  };
  const window = { showDirectoryPicker: async () => folder };
  window.top = window;
  await withGlobals({ window, indexedDB: unavailableConnectionStore(), navigator: {
    locks: { async request(name, action) { locks.push(name); return action(); } },
  } }, async () => {
    const sync = createFolderSync(db, { deviceId: 'device-here', onStatus: value => statuses.push(value) });
    await sync.ready;
    assert.equal(await sync.connect(), 'My collection');
    assert.equal(sync.connected, true);
    const result = await sync.synchronize();
    assert.equal(result.files, 2);
    assert.equal(result.inserted, 2);
    assert.deepEqual(reads, ['pensieve-a.jsonl', 'pensieve-b.jsonl']);
    assert.deepEqual(writes, [{ name: 'pensieve-device-here.jsonl', options: { create: true } }]);
    assert.deepEqual(locks, ['pensieve-folder-sync-v1']);
    assert.equal(result.bytes, encoder.encode(handle.state.contents).byteLength);
    const exported = await collect(readCollection(new File([handle.state.contents], 'saved.jsonl')));
    assert.deepEqual(exported.map(value => value.id), ['local', 'pensieve-a', 'pensieve-b']);
    assert.ok(statuses.at(-1).startsWith('Synced with My collection'));
  });
});

test('connecting a new folder while restoration is pending retains the newly selected folder', async () => {
  const oldFolder = { name: 'Old folder', queryPermission: async () => 'granted' };
  const newFolder = { name: 'New folder', queryPermission: async () => 'granted' };
  let finishRestore;
  let opens = 0;
  const indexedDB = {
    open() {
      if (++opens > 1) return unavailableConnectionStore().open();
      const request = {};
      queueMicrotask(() => {
        request.result = {
          close() {},
          transaction() {
            const transaction = {
              objectStore() {
                return { get() {
                  const read = { result: oldFolder };
                  finishRestore = () => { read.onsuccess(); transaction.oncomplete(); };
                  return read;
                } };
              },
            };
            return transaction;
          },
        };
        request.onsuccess();
      });
      return request;
    },
  };
  const window = { showDirectoryPicker: async () => newFolder };
  window.top = window;
  await withGlobals({ window, indexedDB }, async () => {
    const sync = createFolderSync({}, { deviceId: 'device-here' });
    const connecting = sync.connect();
    await Promise.resolve();
    await Promise.resolve();
    finishRestore();
    assert.equal(await connecting, 'New folder');
    await sync.ready;
    assert.equal(sync.name, 'New folder');
  });
});
