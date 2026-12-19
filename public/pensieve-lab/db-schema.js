/** Portable collection records. No SQLite or DOM dependencies. */
export const COLLECTION_FORMAT = 'pensieve-collection';
export const SCHEMA_VERSION = 1;
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const MAX_BATCH_BYTES = 128 * 1024 * 1024;
export const DOCUMENT_TYPES = Object.freeze(['world', 'experiment', 'memory', 'setting']);
const encoder = new TextEncoder();
const idPattern = /^[A-Za-z0-9][A-Za-z0-9._:~\-]{0,179}$/;
const hashPattern = /^[a-f0-9]{64}$/;
const forbiddenKeys = new Set(['__proto__', 'prototype', 'constructor']);

function plainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function checkJson(value, depth = 0) {
  if (depth > 32) throw new TypeError('Document data exceeds 32 nesting levels.');
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return;
  if (typeof value === 'number' && Number.isFinite(value)) return;
  if (Array.isArray(value)) {
    if (value.length > 100000) throw new TypeError('A document array contains too many items.');
    for (const item of value) checkJson(item, depth + 1);
    return;
  }
  if (plainObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      if (forbiddenKeys.has(key)) throw new TypeError(`Unsupported document key: ${key}`);
      checkJson(item, depth + 1);
    }
    return;
  }
  throw new TypeError('Document data must contain only finite JSON values.');
}

export function validateId(id) {
  if (typeof id !== 'string' || !idPattern.test(id)) {
    throw new TypeError('A record ID must contain 1–180 letters, numbers, dots, colons, underscores, tildes or hyphens.');
  }
  return id;
}

export function validateDocument(input) {
  if (!plainObject(input)) throw new TypeError('Each document must be an object.');
  const id = validateId(input.id);
  if (!DOCUMENT_TYPES.includes(input.type)) throw new TypeError(`Unknown document type: ${String(input.type)}`);
  if (typeof input.title !== 'string' || input.title.length > 300) throw new TypeError('Document title must be at most 300 characters.');
  if (!Number.isSafeInteger(input.revision) || input.revision < 1) throw new TypeError('Document revision must be a positive safe integer.');
  if (typeof input.updatedAt !== 'string' || input.updatedAt.length > 40 || !Number.isFinite(Date.parse(input.updatedAt))) {
    throw new TypeError('Document updatedAt must be a valid timestamp.');
  }
  if (typeof input.deviceId !== 'string' || !/^[A-Za-z0-9._:\-]{1,100}$/.test(input.deviceId)) {
    throw new TypeError('Document deviceId is missing or invalid.');
  }
  checkJson(input.data);
  const doc = {
    id, type: input.type, title: input.title,
    updatedAt: new Date(input.updatedAt).toISOString(),
    revision: input.revision, deviceId: input.deviceId,
    data: JSON.parse(JSON.stringify(input.data)),
  };
  for (const name of ['contentHash', 'baseHash']) {
    if (input[name] !== undefined) {
      if (typeof input[name] !== 'string' || !hashPattern.test(input[name])) throw new TypeError(`Invalid ${name}.`);
      doc[name] = input[name];
    }
  }
  if (input.conflictOf !== undefined) doc.conflictOf = validateId(input.conflictOf);
  // Reserve the generated SHA-256 field even before a document is prepared.
  if (encoder.encode(JSON.stringify({ ...doc, contentHash: doc.contentHash || '0'.repeat(64) })).byteLength > MAX_DOCUMENT_BYTES) {
    throw new RangeError('One document exceeds the 5 MiB import limit. Split large datasets into records.');
  }
  return doc;
}

export function validateDocuments(documents) {
  if (!Array.isArray(documents) || documents.length > 500) throw new RangeError('Merge at most 500 documents per batch.');
  let bytes = 0;
  return documents.map(input => {
    const doc = validateDocument(input);
    bytes += encoder.encode(JSON.stringify(doc)).byteLength;
    if (bytes > MAX_BATCH_BYTES) throw new RangeError('One merge batch exceeds 128 MiB.');
    return doc;
  });
}

/** Stable JSON makes hashes independent of object property insertion order. */
export function canonicalJson(value) {
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (plainObject(value)) return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonicalJson(value[key])).join(',') + '}';
  return JSON.stringify(value);
}

export async function prepareDocument(input) {
  const doc = validateDocument(input);
  const payload = canonicalJson({ type: doc.type, title: doc.title, data: doc.data });
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(payload));
  // Never trust a hash supplied by an imported file.
  doc.contentHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  return doc;
}

/** Decide without using wall-clock order as proof of causality. */
export function classifyMerge(existing, incoming) {
  if (!existing) return { action: 'insert', doc: incoming };
  if (existing.contentHash === incoming.contentHash) return { action: 'unchanged', doc: existing };
  // A matching parent hash proves an explicit edit of the current version.
  // Otherwise preserve both versions, even if one timestamp/revision is newer.
  if (incoming.baseHash === existing.contentHash && incoming.revision > existing.revision) {
    return { action: 'update', doc: incoming };
  }
  return {
    action: 'conflict',
    doc: { ...incoming, id: `${incoming.id.slice(0, 145)}~conflict-${incoming.contentHash.slice(0, 24)}`, conflictOf: incoming.conflictOf || incoming.id },
  };
}
