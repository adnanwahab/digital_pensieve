# Codex Cloud handoff: deploy Collective Pensieve to Cloudflare

## Goal
Create a Cloudflare R2 bucket and deploy the existing Collective Pensieve Workers + D1 + Queues project; store and verify the first 1,000 **synthetic** journals. This is a deployment of fictional demonstration data, not real personal writing.

**Target Cloudflare account ID:** `f12249d05845494d385d80253a902b04` (from the dashboard URL provided by the user).

**R2 bucket:** `collective-pensieve-synthetic-journals`
**D1 database:** `collective-pensieve-metadata`
**Queue:** `collective-pensieve-archive`
**Worker:** `collective-pensieve-synthetic`
**Initial archived day:** `2026-12-07`
**Initial pack:** index `0`, IDs `1..1000`
**Virtual address space:** `500,000,000` IDs; only actual R2 packs count as stored.

## Access / safety

- This repo contains code and a gzip sample. It does **not** contain Cloudflare credentials or an existing deployment. You must receive authorization in the Codex Cloud environment, through a signed-in browser or a narrowly scoped Cloudflare API token in the **Personal vault** (`CLOUDFLARE_API_TOKEN`, plus `CLOUDFLARE_ACCOUNT_ID`). Do not request or print a token in chat. Verify Wrangler targets the exact account above before modifying any resources.
- Allow npm dependencies and outbound HTTPS to Cloudflare in the Codex Cloud environment. Browser Use / Computer Use may require an eligible Codex Cloud environment.
- Do not start the 500-million-journal bulk job in this task. The bulk start endpoint `POST /api/admin/archive/start` is **out of scope** until the user separately approves Cloudflare billing and platform quotas. Do not upgrade any paid Cloudflare plan without user approval.
- Do not put API tokens, ADMIN_KEY, `.dev.vars`, or personal data into Git, the archive, screenshots, or logs. Do not deploy to Digital Pensieve Fly; this is a distinct Cloudflare Worker.

## Step-by-step execution

1. Read `README.md`, `wrangler.toml`, `src/worker.mjs`, and `src/archive.mjs`. Confirm the app binds R2 bucket, D1 database, queue, and Assets as expected.
2. Run `npm install`, then `npm test`. The tests run offline with local mock storage. Do not confuse these tests with live Cloudflare verification.
3. Authenticate with Wrangler using the Cloudflare browser login or the environment's scoped API token. Run `npx wrangler whoami` without exposing sensitive environment variables. Confirm the account ID is exactly `f12249d05845494d385d80253a902b04`.
4. Use `npx wrangler r2 bucket list`; create `collective-pensieve-synthetic-journals` **only if missing** (Standard storage). Verify the new bucket appears in the remote list.
5. Use `npx wrangler d1 list` and `npx wrangler queues list`. Create `collective-pensieve-metadata` and `collective-pensieve-archive` only if missing and the current account supports those resources; never upgrade the plan automatically. Put the real D1 `database_id` into `wrangler.toml`, replacing the zeros.
6. Run `npx wrangler d1 migrations apply collective-pensieve-metadata --remote` and `npm run deploy`. Record the actual Worker URL.
7. Configure the Worker `ADMIN_KEY` as a strong secret (minimum 24 chars) with `npx wrangler secret put ADMIN_KEY`. Use your approved secure credential storage; don't paste it into chat or commit it. Ensure a secret is also available only to the commands performing the two authenticated POST requests below.
8. POST `/api/admin/bootstrap` with the `Authorization: Bearer <ADMIN_KEY>` header. Then POST `/api/admin/seed-pack` with `{"day":"2026-12-07","packIndex":0,"confirm":"WRITE_SYNTHETIC_RECORDS"}` to generate and persist the first 1,000 journal records. This action writes a gzip file in R2 and a D1 index row. If D1/Queues are unavailable, use the provided sample via the R2-only fallback below and report that API indexing is not yet functional.
9. Verify **remote** GETs: `/api/health` says `ok:true`; `/api/storage` says `initialized:true`, `physicalArchivedJournals >= 1000`, `r2ArchiveObjects >= 1`; `/api/journal/42?day=2026-12-07` says `storage:"r2-archive"` and includes a full fictional entry. Check an outside ID, e.g. `/api/journal/10042`, still reports `deterministic-virtual`.
10. Independently fetch the exact R2 object with `npx wrangler r2 object get collective-pensieve-synthetic-journals/archives/synthetic-pensieve-v3/2026-12-07/0000/pack-0000000.json.gz --remote --file /tmp/collective-pensieve-first-pack.json.gz`. Decompress and parse with Node/Python; check `records.length === 1000`, IDs `1` and `1000`, and the expected date/version. This verifies real remote bytes, not just API claims.
11. Check the deployed UI renders with the Cloudflare backend connected and reports live archived count. Note any CDN/WebGPU limitations honestly.
12. Return the **exact Worker URL, exact bucket dashboard URL, actual R2 object key, actual physical journal count, and verification results**. Do not claim all 500M journals are uploaded. Stop on an account, permission, billing, or quota blocker and report it precisely.

### R2-only fallback if D1 / Queues are unavailable

The sample pack in `samples/first-1000-2026-12-07.json.gz` contains real generated JSON entries. Upload it to the same key expected by the Worker:

```bash
npx wrangler r2 object put \
  collective-pensieve-synthetic-journals/archives/synthetic-pensieve-v3/2026-12-07/0000/pack-0000000.json.gz \
  --file samples/first-1000-2026-12-07.json.gz \
  --content-type application/json \
  --content-encoding gzip \
  --remote
```

Then fetch and inspect it with the `wrangler r2 object get` command above. **Be explicit:** this fallback proves 1,000 bytes-backed journal records are in R2, but doesn't create a D1 index; `/api/storage` won't count them until the Worker seed endpoint indexes the pack.

## Local checks before handoff

```
npm test
# 8 tests pass in this build (includes real gzip format and mock R2 tests)
```

## How to verify after deployment

Run:

```bash
PENSIEVE_API_URL="https://YOUR-REAL-WORKER.workers.dev" node scripts/verify-remote.mjs
```

The script checks API health, source provenance for journal 42, physical storage count, and reports the observed values. It exits nonzero when the first 1,000 have not been indexed and served from R2.
