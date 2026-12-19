import { COLLECTION_FORMAT, SCHEMA_VERSION, MAX_DOCUMENT_BYTES, validateDocument } from './db-schema.js';

const encoder = new TextEncoder();
const SMALL_EXPORT_LIMIT = 128 * 1024 * 1024;
const MAX_LINE_LENGTH = MAX_DOCUMENT_BYTES + 4096;
const BATCH_SIZE = 20;

function checkHeader(value) {
  if (!value || value.format !== COLLECTION_FORMAT || value.version !== SCHEMA_VERSION) {
    throw new Error('This is not a supported Pensieve collection. Choose a file exported by this workspace.');
  }
}

/** Bounded-memory reader for the portable JSONL format; JSON envelopes are also accepted. */
export async function* readCollection(file, { budgetBytes = 5e9 } = {}) {
  if (!file || typeof file.stream !== 'function' || typeof file.slice !== 'function') {
    throw new TypeError('Choose a collection file.');
  }
  if (file.size > budgetBytes) throw new RangeError('This file exceeds your collection budget. Increase the budget or split the collection.');
  const prefix = (await file.slice(0, 4096).text()).replace(/^\uFEFF/, '');
  let first;
  try { first = JSON.parse(prefix.split(/\r?\n/, 1)[0]); } catch {}
  const isLines = first?.format === COLLECTION_FORMAT && !Array.isArray(first.documents);
  if (!isLines) {
    if (file.size > SMALL_EXPORT_LIMIT) throw new RangeError('Large imports must use the streaming .jsonl format.');
    const envelope = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()));
    checkHeader(envelope);
    if (!Array.isArray(envelope.documents)) throw new TypeError('The collection is missing its documents array.');
    for (const record of envelope.documents) yield validateDocument(record);
    return;
  }
  const reader = file.stream().getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let buffer = '', headerRead = false;
  function parseLine(line) {
    line = line.replace(/^\uFEFF/, '').trim();
    if (!line) return null;
    if (line.length > MAX_LINE_LENGTH) throw new RangeError('A collection record is too large. Split it into smaller records.');
    const value = JSON.parse(line);
    if (!headerRead) { checkHeader(value); headerRead = true; return null; }
    return validateDocument(value);
  }
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      let newline;
      while ((newline = buffer.indexOf('\n')) !== -1) {
        const doc = parseLine(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        if (doc) yield doc;
      }
      if (buffer.length > MAX_LINE_LENGTH) throw new RangeError('A collection record is too large.');
      if (done) break;
    }
    if (buffer.trim()) { const doc = parseLine(buffer); if (doc) yield doc; }
    if (!headerRead) throw new Error('The collection file is empty.');
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/** Validate the complete file before the first database mutation. */
export async function validateCollectionFile(file, options = {}) {
  let count = 0;
  for await (const doc of readCollection(file, options)) {
    if (doc.type !== 'setting') count++;
  }
  return { count, bytes: file.size };
}

export async function importCollectionFile(db, file, { budgetBytes = 1e9, onProgress = () => {} } = {}) {
  const checked = await validateCollectionFile(file, { budgetBytes });
  const totals = { inserted: 0, updated: 0, conflicts: 0, unchanged: 0, processed: 0, total: checked.count };
  let batch = [];
  async function flush() {
    if (!batch.length) return;
    const result = await db.request('merge', { documents: batch, budgetBytes });
    for (const key of ['inserted', 'updated', 'conflicts', 'unchanged']) totals[key] += result[key] || 0;
    totals.processed += batch.length;
    batch = [];
    onProgress({ ...totals });
  }
  try {
    for await (const doc of readCollection(file, { budgetBytes })) {
      // Device settings and connection handles never synchronize.
      if (doc.type === 'setting') continue;
      batch.push(doc);
      if (batch.length >= BATCH_SIZE) await flush();
    }
    await flush();
  } catch (error) {
    if (totals.processed) error.message += ' Earlier batches were saved; retrying this import is safe.';
    throw error;
  }
  return totals;
}

export async function* collectionChunks(db, { deviceId = 'export' } = {}) {
  yield encoder.encode(JSON.stringify({
    format: COLLECTION_FORMAT, version: SCHEMA_VERSION, encoding: 'jsonl',
    deviceId, exportedAt: new Date().toISOString(),
  }) + '\n');
  let after;
  while (true) {
    const documents = await db.request('list', { limit: 25, ...(after ? { after } : {}) });
    if (!documents.length) break;
    for (const document of documents) {
      if (document.type !== 'setting') yield encoder.encode(JSON.stringify(validateDocument(document)) + '\n');
    }
    const next = documents.at(-1).id;
    if (next === after) throw new Error('The collection cursor did not advance.');
    after = next;
  }
}

export async function writeCollection(db, handle, options = {}) {
  const writable = await handle.createWritable();
  let bytes = 0;
  try {
    for await (const chunk of collectionChunks(db, options)) {
      await writable.write(chunk);
      bytes += chunk.byteLength;
    }
    await writable.close();
  } catch (error) {
    await writable.abort().catch(() => {});
    throw error;
  }
  return { bytes, method: 'file' };
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function exportCollection(db, options = {}) {
  const filename = 'pensieve-collection-' + new Date().toISOString().slice(0, 10) + '.jsonl';
  if (typeof window.showSaveFilePicker === 'function' && window === window.top) {
    const handle = await window.showSaveFilePicker({
      suggestedName: filename,
      types: [{ description: 'Pensieve collection', accept: { 'application/x-ndjson': ['.jsonl'] } }],
    });
    return writeCollection(db, handle, options);
  }
  const stats = await db.request('stats');
  if (stats.bytes > SMALL_EXPORT_LIMIT) {
    throw new Error('Open this workspace in its own Chrome or Edge tab and use Export or Connect folder to stream a large collection to disk.');
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of collectionChunks(db, options)) {
    bytes += chunk.byteLength;
    if (bytes > SMALL_EXPORT_LIMIT) throw new Error('This collection needs streaming export. Open it in its own Chrome or Edge tab.');
    chunks.push(chunk);
  }
  downloadBlob(new Blob(chunks, { type: 'application/x-ndjson' }), filename);
  return { bytes, method: 'download' };
}

export function exportDocument(document) {
  const record = validateDocument(document);
  const contents = JSON.stringify({ format: COLLECTION_FORMAT, version: SCHEMA_VERSION, documents: [record] }, null, 2);
  downloadBlob(new Blob([contents], { type: 'application/json' }), record.id + '.json');
  return { bytes: encoder.encode(contents).byteLength, method: 'download' };
}
