import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';

const directory = new URL('../public/shadow-storm/vendor/voice/', import.meta.url);
const read = filename => readFileSync(new URL(filename, directory));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const manifest = JSON.parse(read('manifest.json'));
const chunks = manifest.parts.map(part => read(part.file));
const compressed = Buffer.concat(chunks);

function tarEntries(bytes) {
  const entries = [];
  for (let offset = 0; offset + 512 <= bytes.length;) {
    const header = bytes.subarray(offset, offset + 512);
    if (header.every(byte => byte === 0)) break;
    const field = (start, end) => header.subarray(start, end).toString().replace(/\0.*$/s, '').trim();
    const size = Number.parseInt(field(124, 136) || '0', 8);
    entries.push({ name: field(0, 100).replace(/\/$/, ''), mode: Number.parseInt(field(100, 108), 8), type: field(156, 157), size });
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return entries;
}

describe('bundled local voice model', () => {
  test('model chunks and voice engine match the shipped integrity manifest', () => {
    chunks.forEach((chunk, index) => {
      const part = manifest.parts[index];
      expect(chunk.byteLength).toBe(part.bytes);
      expect(chunk.byteLength).toBeLessThanOrEqual(20 * 1024 * 1024);
      expect(sha(chunk)).toBe(part.sha256);
    });
    expect(compressed.byteLength).toBe(manifest.totalBytes);
    expect(sha(compressed)).toBe(manifest.sha256);
    expect(sha(read('vosk.js'))).toBe(manifest.library.sha256);
  });

  test('native model files have explicit searchable parent directories before extraction', () => {
    const entries = tarEntries(gunzipSync(compressed));
    const directories = new Map();
    for (const entry of entries) {
      if (entry.type === '5') {
        expect(entry.mode & 0o555).toBe(0o555);
        directories.set(entry.name, entry);
      } else {
        const components = entry.name.split('/');
        components.pop();
        while (components.length) {
          expect(directories.has(components.join('/'))).toBe(true);
          components.pop();
        }
        expect(entry.mode & 0o444).toBe(0o444);
      }
    }
    expect(directories.has('model/am')).toBe(true);
    expect(directories.has('model/conf')).toBe(true);
    expect(entries.find(entry => entry.name === 'model/am/final.mdl')?.size).toBe(15962575);
    expect(entries.find(entry => entry.name === 'model/conf/model.conf')?.size).toBe(290);
    expect(entries.find(entry => entry.name === 'model/graph/Gr.fst')?.size).toBe(24013795);
  });
});
