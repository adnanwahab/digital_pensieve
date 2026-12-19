import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateDocument, validateDocuments, prepareDocument, classifyMerge, MAX_DOCUMENT_BYTES } from '../public/pensieve-lab/db-schema.js';

const document = (overrides = {}) => ({
  id: 'memory-1', type: 'memory', title: 'Gravity', updatedAt: '2026-12-07T10:00:00Z',
  revision: 1, deviceId: 'test-device', data: { text: 'A thought about falling.' }, ...overrides,
});

test('storage validation copies JSON and normalizes timestamps', () => {
  const source = document();
  const result = validateDocument(source);
  assert.equal(result.updatedAt, '2026-12-07T10:00:00.000Z');
  source.data.text = 'Changed later';
  assert.equal(result.data.text, 'A thought about falling.');
});

test('storage rejects dangerous object keys, non-JSON values and excessive sizes', () => {
  assert.throws(() => validateDocument(document({ data: JSON.parse('{"__proto__":{"polluted":true}}') })), /Unsupported document key/);
  assert.throws(() => validateDocument(document({ data: { value: Infinity } })), /finite JSON/);
  assert.throws(() => validateDocument(document({ data: new Date() })), /finite JSON/);
  assert.throws(() => validateDocument(document({ data: { text: 'x'.repeat(MAX_DOCUMENT_BYTES) } })), /5 MiB/);
  assert.throws(() => validateDocument(document({ id: "'; DROP TABLE documents;--" })), /record ID/);
  assert.throws(() => validateDocument(document({ type: 'executable' })), /Unknown document type/);
  assert.equal({}.polluted, undefined);
});

test('storage bounds recursive input, batch size and revision metadata', () => {
  let data = 'end';
  for (let count = 0; count < 34; count++) data = { nested: data };
  assert.throws(() => validateDocument(document({ data })), /nesting/);
  assert.throws(() => validateDocuments(Array.from({ length: 501 }, () => document())), /500 documents/);
  assert.throws(() => validateDocuments([document(), document({ revision: 0 })]), /positive safe integer/);
  assert.throws(() => validateDocument(document({ contentHash: 'forged' })), /Invalid contentHash/);
});

test('SHA-256 content hashes are canonical and imported hashes are never trusted', async () => {
  const left = await prepareDocument(document({ data: { a: 1, b: { c: 2 } } }));
  const right = await prepareDocument(document({ data: { b: { c: 2 }, a: 1 }, contentHash: '0'.repeat(64), revision: 5, updatedAt: '2026-12-08' }));
  assert.equal(left.contentHash, right.contentHash);
  assert.notEqual(right.contentHash, '0'.repeat(64));
  assert.equal(classifyMerge(left, right).action, 'unchanged');
});

test('concurrent edits preserve a stable conflict even when a timestamp or revision is newer', async () => {
  const existing = await prepareDocument(document());
  const incoming = await prepareDocument(document({ revision: 10, updatedAt: '2026-12-09', title: 'An independent edit' }));
  const decision = classifyMerge(existing, incoming);
  assert.equal(decision.action, 'conflict');
  assert.equal(decision.doc.conflictOf, existing.id);
  assert.notEqual(decision.doc.id, existing.id);
  assert.equal(classifyMerge(existing, incoming).doc.id, decision.doc.id);
  validateDocument(decision.doc);
});

test('an explicit edit replaces only its named parent content', async () => {
  const existing = await prepareDocument(document());
  const incoming = await prepareDocument(document({ title: 'A deliberate edit', revision: 2, baseHash: existing.contentHash }));
  assert.equal(classifyMerge(existing, incoming).action, 'update');
  assert.equal(classifyMerge(existing, { ...incoming, baseHash: '0'.repeat(64) }).action, 'conflict');
  assert.equal(classifyMerge(existing, { ...incoming, revision: 1 }).action, 'conflict');
  assert.equal(classifyMerge(null, incoming).action, 'insert');
});
