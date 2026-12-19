# Collective Pensieve operations

## Data and scope

The canonical corpus is day `2026-12-07`, IDs `1..500000000`, stored as exactly 500,000 gzip packs of 1,000 complete synthetic records. The archive schema/key version remains `synthetic-pensieve-v3`. New writing uses explicit generator revision `synthetic-prose-v4`; the original pack 0 is preserved as `legacy-prose-v3` and is not rewritten during reconciliation.

The generator is combinatorial fiction. Its 10,000-sample quality audit reports duplicate prose, repeated scaffolding, structures, viewpoints, lengths and timelines. A unique ID is not evidence of unique prose or of physical storage. Theme synthesis is sampled; search covers explicitly indexed overrides, not all 500 million texts.

## Direct upload from Codex Cloud

The Bun uploader generates, compresses and independently reads back each R2 pack before indexing it in D1. It uses the existing environment's `CLOUDFLARE_API_TOKEN` network-secret binding and the exact configured account. No SSH, laptop process, language-model API or new subscription is involved.

Run stages in order, verifying each before proceeding:

```sh
bun scripts/upload-r2.mjs --target-records 1000 --max-packs 1
bun scripts/upload-r2.mjs --target-records 100000 --max-packs 100
bun scripts/upload-r2.mjs --target-records 1000000 --max-packs 1000
python scripts/verify-r2.py --packs 0 1 99 999
```

Use `--state-file /absolute/private/workspace/progress.json` for the local report and `--d1-baseline-rows N` for already consumed UTC-day D1 writes from provider analytics. The authoritative resume checkpoint is `jobs/direct/2026-12-07.json` in R2. It is a control object, not an archive pack. Only one uploader process may operate on this dataset at a time. A stopped process resumes by running the same command again; the cursor advances only after R2 validation and successful D1 indexing. A failure between R2 upload and D1 commit is repaired by reading the existing object.

The uploader accepts a `.pause` file beside its state file and SIGTERM, both stopping after a bounded batch. It pauses on quota/rate errors and retains its checkpoint. It does not turn an ephemeral Bun process into a durable Cloudflare service: if the Codex runtime stops, resume it or use the optional Cloudflare-native pipeline below.

Targets above one million require a separately reviewed `--approval-file` containing actual pilot measurements, verified quota capacity, the complete storage-ramp duration, rounded pricing and a total projection within the user's $25 cap. `approval.example.json` deliberately does not authorize a full run.

For an approved direct run, `bun scripts/run-direct-backfill.mjs` accepts the same arguments and waits until the next UTC quota window after its own daily D1 guard. Unexpected provider errors, rate limits, budget failures and manual pauses still require review. This supervisor runs on the Cloud computer; R2 checkpoints permit recovery after runtime termination but do not keep a terminated runtime executing.

## Optional Cloudflare-native continuation

The deployed Worker has a Queue consumer, durable D1 outbox, dispatcher lease, per-pack processing leases, bounded retry count, quota/error circuit breakers and a per-day dispatch cap. Cron dispatches only explicitly active runs; deployment does not start one.

Admin requests require the encrypted Worker `ADMIN_KEY` secret. `scripts/admin.mjs` reads `PENSIEVE_ADMIN_KEY` from the environment or an owner-only mode-0600 `PENSIEVE_ADMIN_KEY_FILE`. Do not put either secret into Git, command-line arguments, browser code, chat or reports.

```sh
# JSON is supplied on stdin; credentials remain in the environment/private file.
NODE_USE_ENV_PROXY=1 node scripts/admin.mjs archive/pause <<'JSON'
{"day":"2026-12-07"}
JSON
```

Actions are `archive/start`, `archive/pause`, `archive/resume`, `archive/retry`, `archive/dispatch`, `archive/budget`, and `archive/reconcile`. Starting requires `confirm: START_ARCHIVE_WITH_BILLING`; full-scale work additionally requires the measured-budget approval stored by `archive/budget`. Pilot dispatch is limited to 200 packs per invocation to stay below Free's 50 D1 queries. Free Queue capacity is 10,000 operations/day; each normal message uses three operations. The default daily message cap leaves quota headroom. Reaching that cap waits for the next UTC day; an unexpected quota failure pauses for review.

When direct upload reaches its exact target, it schedules Cloudflare Cron inventory verification without Queue generation. Cron performs bounded read-only inventory and one persisted gzip sample per invocation; it can finish those checks independently of the Bun process. A direct upload cursor still reports verification pending.

Full completion is a distinct state: D1 stored totals must reach the authorized target, then bounded canonical R2 partition inventories must agree on keys, pack count and byte totals, with decompressed early/middle/final spot checks. Dispatching messages alone never produces completion. Known missing/corrupt objects are excluded from physical counts and invalidate a prior completion result.

## Status and evidence

- Public demo: https://collective-pensieve-synthetic.adnan-f-wahab.workers.dev
- Progress: https://collective-pensieve-synthetic.adnan-f-wahab.workers.dev/api/status
- Storage: https://collective-pensieve-synthetic.adnan-f-wahab.workers.dev/api/storage
- Bucket: https://dash.cloudflare.com/f12249d05845494d385d80253a902b04/r2/overview?name=collective-pensieve-synthetic-journals

Status reads constant-size D1 totals rather than rescanning the entire archive on every UI refresh. The direct-upload checkpoint and optional cost report are exposed separately. Counts include verified, successfully indexed R2 objects, not prospective packs or virtual IDs.

```sh
npm install
npm test
npm run build
npm run test:browser
NODE_USE_ENV_PROXY=1 PENSIEVE_API_URL=https://collective-pensieve-synthetic.adnan-f-wahab.workers.dev node scripts/verify-remote.mjs
node scripts/browser-live.mjs https://collective-pensieve-synthetic.adnan-f-wahab.workers.dev 1000
```

Browser smoke tests use real Chromium pixels with a local API fixture and blocked CDNs to test Canvas2D/SVG fallback, filter/pagination races, source provenance, timelines, mobile layout, and offline recovery. Live browser checks are separate. Neither a UI label nor software/headless rendering proves native hardware WebGPU.

## Cost accounting

Local Bun process CPU is not Cloudflare Worker CPU. Provider analytics supplies Worker CPU in microseconds, D1 actual rows read/written, and Queue operations. D1 wall time is not CPU. Usage-based estimates are not invoices; the token currently cannot read billing subscriptions or account spending policies.

Use measured compressed bytes, management calls, D1 rows and database growth from both pilot stages. Forecast all ramp storage plus the first full month, API throughput, daily D1 quotas, final D1 size, rounded R2 billing units, retry headroom and a reserve. Account-wide included allowances may already be used elsewhere. A single gross-rate multiplication is insufficient to approve the full archive. No plan upgrade is automatic.

`scripts/measure-usage.py` reads provider analytics without emitting credentials. `scripts/forecast-direct.py` consumes a completed uploader checkpoint and models the direct Free-plan path, including billing renewal offsets and ramp duration. Its result is evidence, not an authorization file. An approval for direct Bun execution does not authorize the slower Queue path; that path needs separate CPU, quota and storage-ramp measurements.
