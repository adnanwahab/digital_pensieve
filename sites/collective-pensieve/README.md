# Collective Pensieve

An interactive synthetic journal explorer with real Cloudflare R2 gzip archives and a D1 physical-pack index. A virtual address space of 500,000,000 IDs is separate from the number actually stored. The live UI and `/api/status` display observed physical counts, pending work, failures, bytes, source provenance and budget evidence.

Live demo: https://collective-pensieve-synthetic.adnan-f-wahab.workers.dev

Read [OPERATIONS.md](OPERATIONS.md) for staged pilots, direct Bun upload, optional durable Queue dispatch, pause/resume, reconciliation and the full-run cost gate. [CODEX_500M_HANDOFF.md](CODEX_500M_HANDOFF.md) describes the requested full-scale scope. Historical estimates in the older pilot handoff are not measured full-run costs.

## Writing and rendering

- 36 fictional document formats, four structural arrangements per format, 12 voices, four viewpoints and varied length, tone, scenarios and timelines.
- Stable archive format `synthetic-pensieve-v3`, explicit new prose revision `synthetic-prose-v4`; original stored pack 0 remains unchanged as legacy provenance.
- The 10,000-sample audit reports 10,000 unique texts after normalizing numeric addresses. This is combinatorial fiction, not independent human authorship or proof of uniqueness across all 500 million entries.
- Three.js eye/pyramid and individual memory scene, sampled collective graph, cursor pagination, filters, ID lookup and memory timelines.
- Canvas2D/WebGL/SVG fallbacks, truthful renderer/source labels, mobile layout and recovery after API/CDN failures.

All records are labeled synthetic. No real private journals, identities, health records or actual votes are ingested. Search covers explicitly indexed fictional overrides; sampled themes are not a census or full-corpus search index.

## Develop and verify

```sh
npm install
npm test
npm run build
npm run test:browser
```

The tests exercise unchanged SQL migrations against actual SQLite, simulated R2/Queue failures, idempotency, repair, leases, budget gates, hard-crash recovery, constant-size accounting, generation diversity and HTTP authorization. Browser smoke tests render real Chromium pixels against an explicit local fixture with CDN fallback. Live Cloudflare and independent R2 checks are separate:

```sh
NODE_USE_ENV_PROXY=1 PENSIEVE_API_URL=https://collective-pensieve-synthetic.adnan-f-wahab.workers.dev node scripts/verify-remote.mjs
python scripts/verify-r2.py --packs 0 1 99 999
node scripts/browser-live.mjs https://collective-pensieve-synthetic.adnan-f-wahab.workers.dev 1000
```

## Upload from Codex Cloud

```sh
bun scripts/upload-r2.mjs --target-records 1000 --max-packs 1
bun scripts/upload-r2.mjs --target-records 100000 --max-packs 100
bun scripts/upload-r2.mjs --target-records 1000000 --max-packs 1000
```

`CLOUDFLARE_API_TOKEN` is supplied securely by the Cloud environment; never pass it as an argument or place it in a report. The uploader pins the intended account and bucket, uses bounded API rate/concurrency, validates the complete uploaded gzip against its hash and ETag, then commits pack metadata. R2 checkpoints permit resuming a stopped Cloud process; a checkpoint is not a guarantee that the process survives runtime termination.

No full upload is authorized by the example budget file. Above one million records, the script requires measured pilot cost and quota approval within the default $25 ceiling. Forecast R2 billing-unit rounding, storage during the entire ramp and the first full month, daily D1 limits, database growth and retry headroom. Local Bun CPU is not Cloudflare Worker CPU or a billed Cloudflare generation charge.

## Deployment

Resources are pinned in `wrangler.toml` to account `f12249d05845494d385d80253a902b04`. Preserve the private bucket, existing Worker secret and all migrations. No deployment starts the bulk job, changes the account plan, or enables a paid service automatically.

```sh
npm run migrate:remote
npm run deploy
```

Cloudflare Free rejects custom `limits.cpu_ms`; use its actual platform defaults. Queues are optional for direct Bun upload. The provided Cloudflare-native pipeline remains available for separately measured and budget-approved continuation without a Codex process. It requires an admin start, honors daily caps and performs autonomous R2 inventory reconciliation before declaring a run complete.
