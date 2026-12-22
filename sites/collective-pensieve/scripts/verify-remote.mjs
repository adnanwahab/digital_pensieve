#!/usr/bin/env node
/** Read-only verification of a deployed Cloudflare Pensieve API. Never reports success for a virtual journal. */
const raw = process.env.PENSIEVE_API_URL || process.argv[2];
if (!raw) {
  console.error('Usage: PENSIEVE_API_URL=https://<worker>.workers.dev node scripts/verify-remote.mjs');
  process.exit(2);
}
let base;
try {
  const parsed = new URL(raw);
  if (parsed.protocol !== 'https:') throw new Error('HTTPS required');
  base = parsed.origin;
} catch (e) { console.error('Invalid URL:',e.message); process.exit(2); }
async function inspect(path) {
  const response = await fetch(base + path, {signal: AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  const body = await response.json();
  return body;
}
try {
  const health = await inspect('/api/health');
  const storage = await inspect('/api/storage');
  const archived = await inspect('/api/journal/42?day=2026-12-07');
  const virtual = await inspect('/api/journal/10042?day=2026-12-07');
  const observed = {
    origin: base,
    healthy: health.ok === true,
    backend: health.backend,
    synthetic: storage.synthetic,
    initialized: storage.initialized,
    virtualAddressSpace: storage.virtualAddressSpace,
    physicalArchivedJournals: storage.physicalArchivedJournals,
    r2ArchiveObjects: storage.r2ArchiveObjects,
    sampleJournal42Source: archived.storage,
    sampleJournal10042Source: virtual.storage,
    sampleJournal42Format: archived.genre,
  };
  console.log(JSON.stringify(observed, null, 2));
  if (!observed.healthy || !observed.synthetic || !observed.initialized ||
      observed.physicalArchivedJournals < 1000 || observed.r2ArchiveObjects < 1 ||
      observed.sampleJournal42Source !== 'r2-archive') {
    console.error('Remote archive verification FAILED: physical R2 storage not confirmed.');
    process.exit(1);
  }
  console.log('PASS: Worker API reports >=1000 archived journals and journal #42 is read from R2.');
  console.log('Independently download and inspect the R2 pack to verify bytes, as described in CODEX_CLOUD_HANDOFF.md.');
} catch (error) {
  console.error('Remote verification FAILED:', error.message);
  process.exit(1);
}
