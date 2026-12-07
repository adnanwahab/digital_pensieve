# AriaScenes originals in Cloudflare R2

The supplied manifest lists **84 files totaling 133,175,851,568 bytes (133.18 GB)**. The Bun transfer script copies every original to `aria-scenes/v0.2/SCENE/FILENAME` without staging the source files on local disk. It buffers one 64 MiB part, checks each part with MD5, and completes an object only after the source byte count and full SHA-1 match the manifest. Completed objects are reused only when their verified metadata and size match. A failed transfer aborts its unfinished multipart upload; rerunning resumes at the first unfinished object.

The R2 bucket remains private. `cloudflare/aria-assets/worker.ts` is a read-only delivery endpoint for exactly these 84 original keys. It streams object bodies, supports video seeking with single byte ranges and conditional ETag reads, and allows browser CORS from `https://digital-pensieve.fly.dev`. It exposes no listing, writes, arbitrary object keys or upstream proxy. Cloudflare documents [streaming and ranged R2 reads](https://developers.cloudflare.com/r2/api/workers/workers-api-usage/) and [R2 bindings](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/).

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
  --base-url https://assets.example.com --dry-run
# Replace --dry-run with --execute after verification.
```

Publication requires a complete matching receipt for all 84 files. It preserves the prepared spatial previews and records Cloudflare storage provenance.

## Verify delivery

Run `bun test test/aria-assets-worker.test.ts` and `bunx wrangler deploy --dry-run --config cloudflare/aria-assets/wrangler.jsonc` before deployment. After upload, check a `HEAD` and a small `Range: bytes=0-1023` request against a real hosted MP4, then verify playback and seeking in Braindance. `HEAD` reads only object metadata, even for the largest recordings.

As of December 7, 2026, Cloudflare lists R2 Standard storage at **$0.015 per GB-month**, with **10 GB-month** included monthly and no R2 Internet egress charge. Retaining 133.18 GB for a full month is approximately **$2.00 before included storage**, plus operation and any Worker-plan charges; actual billing depends on account usage and rounding. See [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/).
