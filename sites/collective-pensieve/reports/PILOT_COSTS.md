# Collective Pensieve: measured pilot and full-upload cost forecast

Account: `f12249d05845494d385d80253a902b04`. The user confirmed **Workers Free**. No plan upgrade, full upload launch, or external billing change is authorized by this report.

## Actual completed pilot

The completed checkpoint `direct-pilot-1m.json`, updated **2026-12-08 01:14:23.241 UTC**, records:

| Measured result | Actual value |
| --- | ---: |
| Verified indexed journals | **1,000,000** |
| Indexed archive packs | **1,000** |
| Compressed archive payload | **341,686,695 bytes** |
| Mean gzip pack | 341,686.695 bytes |
| Newly uploaded packs | 999; one existing verified pack preserved |
| D1 written rows, including indexes and triggers | 5,998 |
| D1 read rows | 4,303 |
| Management API attempts | 3,614 |
| Uploader R2 Class A / Class B attempts | 1,207 / 2,002 |
| Retries | 1, approximately 0.028% of API attempts |
| D1 database size | 622,592 bytes |
| Database baseline after migrations | 139,264 bytes |
| Local Bun process CPU | 116,269.867 ms |
| Local accumulated upload wall time | 1,569.598 seconds, about 26.2 minutes |

The record count and compressed bytes above are **actual pilot results**. The 500M figures below are projections. Independent raw R2 pack verification is recorded separately by the deployment coordinator; an API/index count alone is not treated as proof of all remote bytes.

Bun generates packs locally and uses authenticated management API calls to upload them. **Cloudflare Worker generation CPU and Queue operations are zero for this path.** Local process CPU is not Worker CPU and is not priced at Cloudflare's CPU rate. No external LLM calls generate these journals. This Cloudflare forecast does not combine chat/model token usage or Codex host-runtime charges with R2 storage billing.

## Independent platform measurements

The read-only GraphQL window is **2026-12-08 00:47:29.699 UTC through 01:14:23.241 UTC**, from the verified first 1K checkpoint through the completed 1M checkpoint. `pilot-usage-1m.json` separates uploader counters from provider analytics.

The initial provider read at 01:15:48 UTC lagged the final batches: D1 reported 5,938 written rows. Replaying the same immutable window at **01:17:41 UTC** reports **5,998 written rows**, exactly matching the uploader's precise cumulative `meta.rows_written`; sample interval is 1. The window includes the initial existing-pack reindex. Provider reads total **4,418 rows**, including viewer/verification queries beyond the uploader's 4,303 rows. The normalized file uses this replay.

At the initial read, the target Worker reported **443.732ms of actual active CPU**, across 53 viewer/API fetches and 27 Cron invocations, with **zero errors and no Queue consumer invocations**. That traffic serves and monitors the app; it does not perform direct pack generation. Startup CPU is separately reported and is not confused with active CPU or wall time. Queue billable operations and realtime backlog were both zero.

The replay reports **1,205 successful R2 PUTs**, **1,035 successful GETs**, **1,001 HTTP 404 GETs**, and **4 HeadBucket calls** in the exact window. These include checkpoint and independent verification requests; uploader attempt counts additionally differ by retries and checkpoint calls outside the window. Management HEAD handling appears internally as GetObject; both are Class B, whereas PutObject and ListObjects are Class A. Provider operation details and the initial/replayed observations are preserved in the raw usage JSON. Delayed storage snapshots are not used in place of verified payload bytes or D1 `meta.size_after`.

## Full direct upload on the existing Free plan

**The measured conservative projection is $21.785, approximately $21.79, with about 44 days elapsed time.** This fits the stated $25 projection ceiling with the assumptions and safeguards below. It is not a measured invoice or a maximum-bill guarantee. The coordinator subsequently started the direct Bun run at 2026-12-08 01:18 UTC under the user's full-run-within-$25 authorization and later request for direct Bun execution. The Cloud runtime limitation remains explicit below.

The independent model reproduces `full-direct-forecast.json`; its output is `forecast-direct-1m-independent.json`.

| Estimated component | Conservative estimate |
| --- | ---: |
| R2 storage during upload ramp plus 30 days at final size | $5.205 |
| R2 Class A operations, including per-period unit rounding | $13.50 |
| R2 Class B operations, including per-period unit rounding | $1.08 |
| Worker paid subscription | $0; remain on confirmed Free plan |
| Worker CPU for direct generation | $0 |
| Queue operations | $0 |
| D1 usage charges | $0 while remaining within Free quotas; pause on exhaustion |
| Additional reserve | $2.00 |
| **Total projection** | **$21.785** |

This deliberately assumes **all shared R2 free allowances are exhausted**. It simulates all 30 possible renewal-day offsets and uses the most expensive outcome, including R2's upward rounding to whole million-operation units per billing period. The worst rounded Class A estimate therefore exceeds a simple linear calculation on roughly 694K operations. It includes 15% size/retry/throughput reserve, 25% database-growth reserve, and a full 30 days of storage after upload finishes.

With the R2 allowances fully available, the same model's illustrative R2 charge is about $4.74 before reserve. That optimistic figure is **not** used for approval, because billing/remaining-allowance visibility is unavailable.

The projected payload is 170.843 GB without reserve or **196.470GB with 15% reserve**. Projected final D1 size is **302.219MB with 25% growth reserve**, below the 450 MB stop threshold and the documented 500 MB Free database limit. These are projections from the 1M pilot, not actual full storage.

## Why the Free direct path takes about 44 days

The management API throttle is 3 requests/second, below the published 1,200 calls/5min limit. Using measured calls per pack, transfer alone would take about 8.02 days with reserve. The measured pilot's overall generation/upload throughput projects about 10.45 days of active work.

**D1 indexing is the limiting quota.** Each new pack writes approximately 6 D1 rows once table rows, indexes and aggregate triggers are counted. The Free plan permits 100,000 rows written per UTC day across the account. The uploader's 80,000-row guard leaves headroom and pauses instead of upgrading. Extrapolated writes with 15% reserve take 43.11 daily quotas, rounded to **44days**. The job must retain its remote checkpoint and safely resume after pauses; a short-lived process must not imply uninterrupted completion over that entire period.

The daily ledger must include existing/background account usage and persisted same-day uploader usage. D1 read usage, database size, API 429 backoff, retries and the spend projection must continue to be checked. A direct-path forecast does not authorize a plan change or a different execution path.

## Optional native Queue path is a separate forecast

The optional Free Queue dispatcher is capped at 2,000 messages/day. 500,000 packs therefore require **at least 250 days before retries**, versus the direct path's approximately 44 days. At least 1.5M Queue operations are required. The Free allowance is 10K operations/day; the dispatcher leaves headroom by normally using about 6K/day.

The longer Queue run has a different storage ramp, more billing periods, Worker consumer CPU and per-pack job/audit metadata. Its D1 footprint was not measured by the direct-upload pilot. **The $21.785 direct forecast must not be reused to approve the Queue fallback.** A full Queue run needs its own measured footprint, cost projection and runtime decision. No full Queue dispatch was started by this work.

## Billing and authorization limits

The token can read analytics and resource metadata, but subscription and spend-policy reads return Cloudflare 10000 Authentication error. Exact invoice charges, renewal day, remaining account allowances and current spend-policy state therefore remain unavailable. The missing read permission is **Account → Billing → Read** for this account; it is not necessary to expose credentials in chat.

Workers spending limits are account-wide, can interrupt unrelated Workers, and do not include R2/D1/Queues or the subscription fee. They have metering/enforcement delay and are not a precise cross-product $25 maximum. No account-wide cap or billing policy was changed. Unknown applicable tax is not calculated separately; the reserve is retained.

The cost and quota research is in `COST_QUOTA_RESEARCH.md`. Official sources checked:

- https://developers.cloudflare.com/r2/pricing/index.md
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/queues/platform/pricing/
- https://developers.cloudflare.com/queues/platform/limits/index.md
- https://developers.cloudflare.com/fundamentals/api/reference/limits/
- https://developers.cloudflare.com/r2/platform/limits/
- https://developers.cloudflare.com/workers/platform/spend-management/

**Status: the measured direct projection fits the budget and current Free quota model. The direct run was subsequently launched by the coordinator; this report does not authorize a Queue fallback or paid plan change.**

## Runtime limitation of the selected direct path

The active Bun supervisor runs in Codex Cloud, with a private R2 checkpoint after every verified/indexed batch. It waits across its own daily D1 guard and resumes on the next UTC day while the runtime remains available. If that runtime terminates, the command must be resumed from the R2 checkpoint. This is a resumable Cloud process, not a permanent Cloudflare-native generator. The optional Queue pipeline has not been started and is not authorized by this direct-path cost forecast. No laptop process or SSH is used.
