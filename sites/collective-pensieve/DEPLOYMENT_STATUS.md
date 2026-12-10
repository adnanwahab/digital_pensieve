# Deployment and archive status

Worker: https://collective-pensieve-synthetic.adnan-f-wahab.workers.dev

Progress API: https://collective-pensieve-synthetic.adnan-f-wahab.workers.dev/api/status

Bucket: https://dash.cloudflare.com/f12249d05845494d385d80253a902b04/r2/overview?name=collective-pensieve-synthetic-journals

## Actual storage snapshot

At 2026-12-08T01:25:04.681051+00:00: **1,265,000 physically archived journals**, **1,265 compressed R2 archive packs**, **432,289,193 compressed bytes**, **0 failed packs**. Counts continue changing; read the progress API for current values. The 500-million-record target is not complete.

## Work completed

- Reused the exact account/bucket/D1/Queue/Worker; applied migrations 0002 through 0005 and deployed Worker version547a2b9a-cfd6-4ff5-aec8-40b1c0bc56f9.
- Preserved the existing legacy 1K pack byte-for-byte; new packs use explicit prose revision synthetic-prose-v4 with stable archive schema synthetic-pensieve-v3.
- Direct Bun pilot milestones 1K, 100K and 1M completed and were verified. The 1M milestone contains exactly 1,000 distinct indexed packs, 1,000,000 records and 341,686,695 compressed bytes.
- Independent downloads of packs 0, 1, 99, 499, 999 validate raw gzip/ETag/SHA256, record counts/date/ID bounds/full contents, and equality with WorkerAPI reads. Journal IDs 1, 42, 1000, 1001 load from R2. IDs 250M and 500M remain explicitly virtual until their packs are archived.
- Provider analytics reconcile 5,998 D1 written rows for the completed pilot, zero Queue operations and zero Worker generation CPU for this path.
- Full direct projection $21.785, approximately 44 days, including the entire storage ramp, 30 days at final size, rounded R2 billing, all shared R2 allowances assumed exhausted, and reserves. Actual invoices are unavailable without Account Billing Read.
- Actual live Chromium desktop/mobile checks passed for API provenance, filters, cursor paging, memory view, timeline scrubber, mobile layout and no JavaScript errors. Observed rendering was WebGL fallback plus D3; native hardware WebGPU was not measured.

## Full backfill now running

The user authorized full generation if measured cost/quota evidence fits $25 and subsequently requested a direct Bun uploader. The coordinator started that direct path at 2026-12-08 01:18 UTC. No paid plan or service was upgraded. After direct upload finishes, Cloudflare Cron independently reconciles the R2 inventory and persisted decompression samples before declaring completion. The optional Queue generation backfill was not started; its different duration/CPU/cost model is not covered by direct approval.

The Bun supervisor runs on this Codex Cloud computer, not the user's laptop. It uses bounded requests/concurrency, verifies uploadedgzip before indexing, checkpoints to private R2 `jobs/direct/2026-12-07.json`, and waits across its own daily D1 guard. Unexpected API/provider/quota/budget/integrity errors pause for review. Run approval expires2027-02-06; no authorization extends beyond its fixed account/day/500M target and $25 projection.

**Runtime limitation:** the Bun process is not a permanent Cloudflare-native generator. It continues while this Cloud runtime remains available. If the runtime terminates, resume from its R2 checkpoint; do not claim independent Cloudflare generation or completed 500M storage. The deployed Worker and archived records continue to be hosted by Cloudflare.

## Operator resume/pause

Current runtime command (credentials are environment bindings, never arguments):

```sh
CLOUDFLARE_ACCOUNT_ID=f12249d05845494d385d80253a902b04 bun scripts/run-direct-backfill.mjs --target-records 500000000 --max-packs 500000 --approval-file /workspace/collective-pensieve-500m/evidence/full-direct-approval.json --d1-baseline-rows 1000 --state-file /workspace/collective-pensieve-500m/evidence/direct-backfill.json
```

Run only one uploader. To pause, create `/workspace/collective-pensieve-500m/evidence/direct-backfill.json.pause` or send SIGTERM and let the current bounded batch checkpoint. Remove the pause file and rerun the command to resume. The non-secret budget evidence is backed up in the private R2 object `jobs/direct/2026-12-07-approval.json`; verify its account/day/target/expiry and current quotas before resuming. The actual Cloudflare API token stays in Personal vault.

## Review

Draft PR: https://github.com/adnanwahab/digital_pensieve/pull/174

Source: `sites/collective-pensieve/`. Existing museum routes, unrelated exhibits and Fly deployment were unchanged. No merge was performed. All 69 Pensieve unit/integration tests under Bun and the browser checks passed. Repository-wide CI currently reports a timeout in the unchanged Voice Studio browser scenario (`scripts/test-voice-decorator-browser.mjs:349`); this is recorded separately from the Pensieve checks.

See `sites/collective-pensieve/reports/PILOT_COSTS.md`, the JSON evidence alongside it, and `reports/live-backfill/desktop.png` for reviewable results.
