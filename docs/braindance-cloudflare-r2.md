# AriaScenes originals in Cloudflare R2

The supplied manifest lists **84 files totaling 133,175,851,568 bytes (133.18 GB)**. The Bun transfer script copies every original to `aria-scenes/v0.2/SCENE/FILENAME` without staging the source files on local disk. It buffers one 64 MiB part, checks each part with MD5, and completes an object only after the source byte count and full SHA-1 match the manifest. Completed objects are reused only when their verified metadata and size match. A failed transfer aborts its unfinished multipart upload; transient network failures retry the affected object up to four times. Size, checksum, credential and conflict errors stop the transfer.

The approved public delivery domain is `https://braindance-data.adnanwahab.com`, connected directly to the `braindance-aria-scenes` R2 bucket with minimum TLS 1.2. Its CORS policy allows `GET`/`HEAD` from the viewer and localhost development, including byte-range seeking. The S3 upload interface still requires bucket-scoped credentials. Public access to all 84 files was explicitly approved; the separate `r2.dev` development URL remains disabled.

The completed archive contains **120 objects totaling 133,192,726,951 bytes**: all 84 originals and 36 prepared artifacts. Upload-side source SHA-1 and byte-count checks passed, followed by a full R2 metadata inventory check. Public delivery verification passed all 84 object checks, all 12 first-time nonzero video seeks, and complete-body SHA-1 and viewer CORS for all 36 prepared files.

The active **Braindance video byte ranges** Cache Rule bypasses caching only when the hostname is `braindance-data.adnanwahab.com`, the path starts with `/aria-scenes/v0.2/`, and it ends with `.mp4`. This is needed for first-time seeks into videos exceeding Cloudflare's complete-object cache limit: the default cold-cache path returned a full HTTP 200 response to a nonzero range. After applying the rule, a fresh Microkitchen request for bytes 1,048,576–1,049,599 returned HTTP 206 and exactly 1,024 bytes. See [Cloudflare range-request behavior](https://developers.cloudflare.com/cache/reference/range-requests/).

`cloudflare/aria-assets/worker.ts` is an optional, undeployed read-only adapter for exactly these 84 original keys. The current deployment uses the R2 custom domain and requires no Workers authorization. Cloudflare documents [public bucket custom domains](https://developers.cloudflare.com/r2/buckets/public-buckets/) and [R2 CORS](https://developers.cloudflare.com/r2/buckets/cors/).

## Set up storage access

Sign in to the intended Cloudflare account and create or select the `braindance-aria-scenes` R2 bucket. Create an **Object Read & Write** R2 API token restricted to that bucket. Configure its S3 access key locally as described below. The upload needs no account-wide Workers authorization.

Install the Bun dependencies from the repository root:

```sh
bun install
```

An existing authorized R2 custom domain can provide durable browser delivery. The optional Worker implementation in this change requires separate Workers deployment permission; do not request broader account access merely to upload the dataset. If that deployment is authorized, its binding is `ARIA_ASSETS` and its configured bucket is `braindance-aria-scenes`; deploy with `bunx wrangler deploy --config cloudflare/aria-assets/wrangler.jsonc`. The returned Worker URL is the browser asset origin. No account ID or credentials are embedded in the configuration.

## Transfer with Bun

Provide an R2 S3 access key locally through `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`, scoped to the destination bucket. Set `R2_ENDPOINT` to the account's `https://ACCOUNT_ID.r2.cloudflarestorage.com` endpoint and `R2_BUCKET=braindance-aria-scenes`. Keep credentials out of repository files, terminal output and browser JavaScript. Wrangler login authenticates the Cloudflare CLI; S3 object transfer uses these separate R2 S3 credentials.

Preview the complete transfer without authentication or downloads:

```sh
bun scripts/mirror-aria-scenes.ts \
  --manifest /path/to/AriaScenes_download_urls.json --dry-run
```

Upload every original and then verify the complete remote inventory:

```sh
bun scripts/mirror-aria-scenes.ts \
  --manifest /path/to/AriaScenes_download_urls.json --execute
bun scripts/mirror-aria-scenes.ts \
  --manifest /path/to/AriaScenes_download_urls.json --verify-only
```

The default receipt is `.aria-cache/r2-mirror-receipt.json`. It records object keys, checksums, sizes and verification results, with no source download URLs or credentials. `--scenes sunroom,garden` or `--kinds video_main_rgb` can limit a test run; omit both for all 84 objects. Keep the provider URLs in the viewer until the full mirror is verified and a browser delivery endpoint is available. Then publish the catalog using its actual HTTPS origin:

```sh
bun scripts/publish-aria-r2-catalog.ts \
  --manifest /path/to/AriaScenes_download_urls.json \
  --receipt .aria-cache/r2-mirror-receipt.json \
  --base-url https://braindance-data.adnanwahab.com --dry-run
# Replace --dry-run with --execute after verification.
```

Publication requires a complete matching receipt for all 84 files. It preserves the prepared spatial previews and records Cloudflare storage provenance.

The 36 prepared scene artifacts occupy **16,875,383 bytes**. Copy them with `bun scripts/mirror-aria-previews.ts --manifest PATH --execute`, then repeat with `--verify-only`. This includes each scene's points, trajectory and preparation metadata; the catalog index is excluded to avoid a circular content hash. Add `--previews-receipt .aria-cache/r2-previews-receipt.json` to the publisher command to validate those artifacts and move the viewer's point and trajectory URLs to Cloudflare as well.

`scripts/run-aria-r2-transfer.ts` provides an optional localhost-only, one-use credential form. It keeps the scoped key in process memory, runs upload and verification stages, and exposes redacted progress. Use `--previews-only` for the prepared artifacts. Neither the form nor the upload keys are saved to disk or deployed with the viewer.

## Verify delivery

Run `bun scripts/verify-aria-cloudflare.ts --manifest PATH --receipt .aria-cache/r2-public-verification.json` after the full upload. It checks all 84 public object sizes and content types, then makes one first-request nonzero 1,024-byte seek with viewer CORS for each MP4. Each seek uses a unique query key and fresh connection, with no warm-up or retry: a full HTTP 200 response is canceled unread and fails verification. This verifies cold seeking rather than merely warming the CDN until a range succeeds. Add `--viewer-origin https://digital-pensieve.fly.dev` after deploying the updated catalog to verify its source URLs, archive totals and frontend routes. Public delivery checks do not re-hash whole files; the separate upload receipt records the source SHA-1 proof and R2 metadata verification.

As of December 7, 2026, Cloudflare lists R2 Standard storage at **$0.015 per GB-month**, with **10 GB-month** included monthly and no R2 Internet egress charge. Retaining 133.18 GB for a full month is approximately **$2.00 before included storage**, plus operation and any Worker-plan charges; actual billing depends on account usage and rounding. See [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/).
