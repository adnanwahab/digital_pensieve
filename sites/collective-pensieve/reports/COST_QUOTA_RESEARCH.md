# Collective Pensieve: official cost, quota, and measurement evidence

Retrieved 2026-12-08. Account `f12249d05845494d385d80253a902b04`.
This report records read-only research and observations. It does not authorize a plan change or imply the full archive is present.

**Subsequent user confirmation: the account is on Workers FREE.** No paid upgrade is authorized. The Standard usage-model response must not be misreported as a paid subscription. A Paid forecast is an approval option, not permission to change plans.

**Latest user-directed execution mode: Bun direct R2 uploader.** The direct-path forecast excludes Queue operations and Cloudflare Worker CPU for generating packs. The Queue slow-run discussion below is an optional durable fallback, not the selected uploader's completion estimate.

## Current official prices

| Product | Included usage | Marginal rate, before tax |
| --- | --- | --- |
| Workers Standard | $5/month minimum subscription; 10M requests and 30M CPU milliseconds/month | $0.30/M requests; $0.02/M CPU milliseconds |
| R2 Standard | 10 GB-month storage, 1M Class A and 10M Class B operations/month | $0.015/GB-month; $4.50/M Class A; $0.36/M Class B; egress free |
| D1, Workers Paid | 25B rows read, 50M rows written, 5GB storage/month | $0.001/M rows read; $1.00/M rows written; $0.75/GB-month |
| Queues, Workers Paid | 1M operations/month | $0.40/M operations; one small message normally incurs write/read/delete = 3 operations |
| Observability, Paid, effective 2026-12-01 | 50GB ingestion and 10GB-month storage per billing cycle | $0.25/GB ingestion; $0.10/GB-month storage; default retention 7 days |

R2 rounds usage UP to its billing unit: 1,000,001 operations is billed as 2M; 1.1 GB-month as 2 GB-month. The official HTML extraction omitted this callout; the official `index.md` includes it. R2 `PutObject` and `ListObjects` are Class A; `HeadObject` and `GetObject` are Class B. Some authenticated failures and conditional write failures still count. Do not assume retries or audit scans are free.

Queues billing is per message and per 64KB chunk, not per batch; messages include approximately 100 bytes of internal metadata. Each retry adds a read operation. Tiny pack-index messages use one chunk.

D1 indexes add billable written rows. The table row count alone is not a cost measure; include indexes, triggers, job-state updates, audit records, retries, dispatcher state, and public reads. `meta.rows_read` and `meta.rows_written` from queries are precise per-query counts. GraphQL is an adaptive analytics dataset; retain sample intervals/confidence caveats.

Sources:

- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/r2/pricing/index.md
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/queues/platform/pricing/
- https://developers.cloudflare.com/observability/pricing/

## Effective account observations and missing permission

- `GET /accounts/{id}/workers/account-settings` succeeds and reports `default_usage_model: standard`.
- `GET /accounts/{id}/workers/scripts/collective-pensieve-synthetic/settings` succeeds and reports `usage_model: standard`, initially no explicit CPU limit and no observability setting.
- The usage model is not a billing subscription record and is not proof of Workers Paid or a particular daily Queue/D1 allowance.
- `GET /accounts/{id}/subscriptions` fails with code `10000`, `Authentication error`.
- `GET /accounts/{id}/billing/spend-policies` fails with code `10000`, `Authentication error`.
- The precise missing permission for subscription/spend-policy inspection is **Account → Billing → Read** for this account. Editing spend policies requires **Account → Billing → Edit**. No edit has been attempted.
- `GET /accounts/{id}/entitlements` succeeds under Account Read. Among 64 returned features, only R2 enabled / infrequent access enabled / FedRAMP disabled relate to this pipeline. No Workers/D1/Queues plan or quota allocation was returned.
- D1 GET/list returns size and configuration, not effective daily quotas. Workers account-settings returns the default usage model, not daily request/CPU limits. Queue GET/list returns configured retention/consumer settings, not the daily operation entitlement. No documented `workers/limits` API was found; no unsupported endpoint is used as proof.
- Queue currently has 24-hour configured retention. That configuration alone does not prove the plan. Initial consumer batch size 2, concurrency 20, max retries 10.

Raw sanitized observations are in `account-cost-discovery.json`, `account-entitlements.json`, and `billing-spend-policy-read.json`.

## Published quotas relevant to launch

| Product | Workers Free | Workers Paid / platform |
| --- | --- | --- |
| Worker requests | 100K/day | No daily request cap stated; usage billed |
| Worker HTTP/Cron CPU | 10ms/invocation | Default 30s, configurable to 5min (Cron >=1 hour can use 15min) |
| D1 rows read/written | 5M reads/day, 100K writes/day | Included monthly allowances, then billed |
| D1 database storage | 500MB/database | 10GB/database |
| Queue operations | 10K/day | 1M/month included, then billed |
| Queue retention | 24h, nonconfigurable | Default 4d, configurable to 14d |
| Queue platform | 128KB messages, 100 messages/batch/sendBatch, 5K messages/s per queue, 25GB backlog, 250 concurrent push consumers | Same general platform constraints |

A 1,000-pack pilot normally uses approximately 3,000 queue operations before retries, and can fit the published Free allowance if other account usage permits. The 500,000-pack run requires approximately 1.5M operations. Rapid full fan-out cannot be claimed compatible with the account's effective quota until the plan/allowance is confirmed or another documented proof exists. Successful acceptance of a CPU setting proves that setting was accepted, not the Queue daily allowance or billing subscription.

Sources:

- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/queues/platform/limits/
- https://developers.cloudflare.com/api/resources/accounts/subresources/entitlements/methods/list/
- https://developers.cloudflare.com/api/resources/workers/subresources/account_settings/methods/get/
- https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/get/
- https://developers.cloudflare.com/api/resources/queues/methods/list/

## Actual CPU and operation measurements

`measure-usage.py` is a read-only snapshot tool. It uses the scoped token only in curl stdin configuration and never prints authentication material. It records start/end timestamps and GraphQL results plus real-time Queue backlog.

```sh
python evidence/measure-usage.py --label pilot-100k --start START_ISO --end END_ISO
```

GraphQL schema introspection confirms:

- `workersInvocationsAdaptive.sum.cpuTimeUs`: sum of active CPU in **microseconds**. Divide by 1,000 for billable CPU milliseconds. `sum.startupCpuTimeUs` is separately available and not included in `cpuTimeUs`; include it conservatively in a forecast unless billing treatment is established.
- `quantiles.cpuTimeP50` / `cpuTimeP99`: **microseconds**, not milliseconds. Quantiles are not the mean or sum and must not be used as total CPU.
- `sum.wallTime` and `sum.requestDuration` are separate elapsed-time metrics. Network/database/R2 wait time is not active CPU.
- Dimension `eventType` separates `queue`, `cron`, `fetch`, etc.; `scriptVersion` separates deployments.
- D1: `sum.rowsRead`, `sum.rowsWritten`, `sum.readQueries`, `sum.writeQueries`; storage `max.databaseSizeBytes`.
- Queues: `sum.billableOperations`, `avg.retryCount`, `avg.lagTime`; realtime `GET /accounts/{id}/queues/{queue_id}/metrics` provides backlog count/bytes/oldest timestamp.
- R2: `sum.requests` grouped by actionType/actionStatus/HTTP response code; storage `max.payloadSize`, `max.metadataSize`, `max.objectCount`.

Pre-pilot baseline: interval **2026-12-08T00:00:00Z through 00:26:46.483573Z**, stored in `usage-pre-pilots-baseline.json`.

- D1: 74 rows read, 24 rows written, 54 read queries / 8 write queries (57 requests/batches).
- R2: 2 successful PutObject operations (manifest plus first pack), 17 successful GetObject, 2 HeadBucket, 1 PutBucket, and 404 GetObject/HeadObject attempts.
- Queue: no operations reported yet; realtime backlog 0.
- Worker: measured CPU sums are grouped by queue/cron/fetch and version; initial dataset has no Queue consumer invocation.
- R2 storage adaptive dataset was empty at observation time; do not interpret reporting lag as zero bytes or absent archive.

Replay exact completed pilot windows after analytics lag. Prefer per-query D1 metadata and application R2 byte counts for exact immediate measurements, and reconcile against the platform metrics. Do not subtract stale snapshots from fresh ones and attribute reporting catch-up to pilot work.

Official metrics references:

- https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/
- https://developers.cloudflare.com/d1/observability/metrics-analytics/
- https://developers.cloudflare.com/queues/observability/metrics/

## Forecast policy pending pilot measurements

Do not reuse the old 131GB estimate as measured output. Use completed pilot byte/CPU/operation measurements and explicit retry/error rates.

For a conservative forecast independent of missing shared-allowance visibility:

1. Charge **zero free/included allowances** and include the $5 Workers base, even if already paid.
2. Use measured gzip bytes per pack x 500,000 plus metadata/variation reserve, and charge a full first month at final size. Record separate billing-cycle boundary/rounding reserve when the run spans periods.
3. Include at least 500K R2 PUTs plus dispatcher manifests and reconciliation LISTs, all observed HEAD/GET behavior, bounded retries and verification reads. Round R2 billable units upward.
4. Extrapolate measured actual CPU microseconds (plus a conservative startup allowance), Worker invocations, D1 written/read rows, and Queue billable operations per completed pack. Include new dispatcher/job/index/trigger behavior rather than extrapolating the original pilot implementation.
5. Include D1 storage growth, bounded telemetry if enabled, recurring Cron/dispatcher checks, and margin. Restrict spend safeguards to this pipeline; do not interrupt unrelated deployments.
6. If the measured conservative total plus reserve exceeds $25, or quota/spend control remains unverified, gate full fan-out and report the exact blocker. A projected dollar figure is not a maximum invoice guarantee.

## Spending control limitations

Official Workers/Durable Objects spending limits exist as of November 2026. They are account-wide, include estimated post-allowance usage, exclude the Workers subscription and R2/D1/Queues, and are subject to metering/enforcement delay. They can interrupt unrelated Workers, Cron and Queue consumers. They are not an exact $25 cross-product hard cap. No account-wide cap, notification, billing setting or plan has been changed.

Sources:

- https://developers.cloudflare.com/workers/platform/spend-management/
- https://developers.cloudflare.com/billing/manage/spend-management/
- https://developers.cloudflare.com/billing/manage/spend-management/cli/

## Free consumer CPU wording and slow-run model

The official Queue limits `index.md` explicitly begins: “The following limits apply to both Workers Paid and Workers Free plans except for queue counts and Message Retention,” with Free retention fixed at 24h. Its consumer CPU table says configurable to 5 minutes and its detailed paragraph says default consumer CPU is 30 seconds. The generic paragraph also says consumers share Worker invocation CPU limits. Workers' HTTP/Cron table separately gives Free 10ms. Preserve this product-specific wording and qualify any ambiguity; do not apply the 30s consumer value to HTTP or Cron.

Wrangler configuration says runtime `limits` is supported for the Standard Usage Model; the configuration reference does not explicitly say the setting is Paid-only. An accepted `cpu_ms: 1000` is a lower-than-default Queue bound under the Queue-specific wording, but cannot establish increased Free HTTP/Cron CPU or paid entitlements. Verify actual Queue CPU and outcomes in pilots.

**Observed deployment enforcement supersedes that configuration ambiguity:** deployment with `limits.cpu_ms: 1000` was rejected with Cloudflare code `100328`, “CPU limits are not supported on the Free plan.” The setting was removed; no upgrade was made. Do not recommend setting custom CPU limits on this confirmed Free account. Queue product documentation still describes a default 30-second consumer limit; actual Queue outcomes remain the appropriate check for that optional path.

On Free, 500,000 small messages require about 1.5M operations. At 10K operations/day the theoretical minimum is 150 days before retries or other account usage. A 3,000-pack/day quota reserves 1,000 operations/day and needs at least 167 days. Messages should be dispatched near consumption; do not enqueue the full 500K behind the 24h expiration window.

For approximately linear growth to final storage G GB over D days, plus a full first month at final size, a conservative gross R2 storage estimate is:

`0.015 * G * (D/60 + 1)`

Then apply per-period rounding, and optionally deduct only verified available free allowances. For example, 250GB over 167 days plus a full final month is approximately $14.19 gross before rounding/free allowances. Therefore Free is not automatically outside the $25 cap solely because it takes months. Final compressed bytes must come from the new-generator pilots.

Free D1 is independently binding: the final database must fit 500MB, and at 3,000 packs/day the effective write budget is less than 33.3 rows written per pack before unrelated usage. Extrapolate actual pilot database growth including jobs, indexes and audit records; do not assume 500K metadata rows fit. Reads, request counts, retries, Cron CPU and unrelated shared quotas also need headroom.

Final measured Free/Paid forecasts and launch decision remain pending the 100K and 1M pilots. Rapid full backfill is incompatible with the user-confirmed Free daily operation quota. A measured slow Free run might fit the spending cap only if all quota, CPU, storage and durable daily-rate guards are verified. Any upgrade requires separate user approval.

## Direct Bun uploader: updated cost/runtime model

The user subsequently requested direct Bun generation/upload rather than Queue-driven generation. Local Bun generation does not consume Cloudflare Worker CPU. Direct R2 requests still incur R2 operation/storage usage. D1 indexing still incurs D1 row and storage usage. The live viewer's ordinary Worker usage remains separate.

Official management API limits are 1,200 requests per 5 minutes per user/account token, and 200 requests/second per IP. R2's own platform limits explicitly restate 1,200 REST operations per 5 minutes across the account. A 3-call/second throttle uses 900 calls/5 minutes, leaving 25% headroom before unrelated token/account usage. Honor actual `Ratelimit`, `Ratelimit-Policy` and `retry-after` responses. Distinct object writes avoid the 1-write/second/same-key limit; checkpoint writes need their own pacing.

At measured C management calls per completed pack and no daily-row pauses, lower-bound transfer duration is `500000 * C / 3 / 86400` days. C=3 gives approximately 5.79 days; it is a model, not observed completion throughput. Generation CPU, retries, backoff, checkpoints, per-call latency and D1 pauses can extend it.

The Free D1 daily allowance can dominate the duration. With an 80,000-row/day guard and measured W written rows per completed pack, the indexing lower bound is `500000 * W / 80000` days, before unrelated D1 usage and initial pilot costs. A guard must count the actual account UTC-day written rows, including indexes/triggers/job state, rather than only inserts or one process's counter. The projected final database must remain below the Free 500MB per-database limit.

Use `D = max(management API time, D1 daily-row time, observed generation/upload time)` for the storage-ramp calculation. Queue operation costs and Queue-based 150–167-day estimates do not apply to this direct path. Daily D1 query/row/storage quotas and management API throttles still apply. D1 metadata must be written only after remote R2 bytes/ETag verification; a durable remote checkpoint supports another process resuming interrupted local generation.

Sources:

- https://developers.cloudflare.com/fundamentals/api/reference/limits/
- https://developers.cloudflare.com/r2/platform/limits/
