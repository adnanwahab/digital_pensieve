/**
 * Rebuild the committed, dependency-free runtime binary with wabt 1.0.39.
 * npm install --no-save --package-lock=false wabt@1.0.39
 * node scripts/build-pensieve-wasm.mjs
 *
 * For isolated tooling, set PENSIEVE_WABT_MODULE to wabt's absolute index.js path.
 * Pass --check to verify the committed Wasm matches its readable WAT source.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const require = createRequire(import.meta.url);
let createWabt;
try {
  createWabt = require(process.env.PENSIEVE_WABT_MODULE || 'wabt');
} catch {
  throw new Error('Install the pinned build tool: npm install --no-save --package-lock=false wabt@1.0.39');
}
const sourceUrl = new URL('../public/pensieve-lab/simulation.wat', import.meta.url);
const outputUrl = new URL('../public/pensieve-lab/simulation.wasm', import.meta.url);
const wabt = await createWabt();
const parsed = wabt.parseWat('simulation.wat', await readFile(sourceUrl, 'utf8'));
try {
  parsed.resolveNames();
  parsed.validate();
  const { buffer } = parsed.toBinary({ canonicalize_lebs: true, relocatable: false, write_debug_names: false });
  if (process.argv.includes('--check')) {
    const existing = await readFile(outputUrl);
    if (!existing.equals(Buffer.from(buffer))) throw new Error('simulation.wasm differs from simulation.wat; rebuild and commit both.');
  } else {
    await writeFile(outputUrl, buffer);
  }
  const hash = createHash('sha256').update(buffer).digest('hex');
  console.log(`${process.argv.includes('--check') ? 'Verified' : 'Built'} ${fileURLToPath(outputUrl)} (${buffer.length} bytes, sha256 ${hash})`);
} finally {
  parsed.destroy();
}
