#!/usr/bin/env bun
/**
 * Mirror original AriaScenes assets to R2 without staging them on disk.
 *
 *   bun scripts/mirror-aria-scenes.ts --manifest /path/manifest.json --dry-run
 *   R2_ENDPOINT=https://ACCOUNT.r2.cloudflarestorage.com R2_BUCKET=BUCKET \
 *   R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... \
 *     bun scripts/mirror-aria-scenes.ts --manifest /path/manifest.json --execute
 *
 * Requires @aws-sdk/client-s3 for live operations. Explicit multipart commands
 * keep each object invisible until its complete source SHA-1 and size match.
 * One 64 MiB part is buffered at a time; no source file is written to disk.
 * Every part has Content-MD5. Failures abort that object's multipart upload.
 * Restarting skips completed objects only when R2 metadata and size match.
 */
import { createHash } from "node:crypto";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { basename, dirname } from "node:path";

export const VERIFICATION = "sha1-before-complete-v1";
export const DEFAULT_PART_BYTES = 64 * 1024 * 1024;
export type Asset = { scene: string; kind: string; filename: string; bytes: number; sha1: string; sourceUrl: string; key: string };
export type ObjectHead = { bytes: number; metadata: Record<string, string>; etag?: string };
export type UploadedPart = { PartNumber: number; ETag: string };
export type Store = {
  head(key: string): Promise<ObjectHead | null>;
  create(key: string, metadata: Record<string, string>, contentType: string): Promise<string>;
  part(key: string, uploadId: string, number: number, bytes: Uint8Array, md5: string): Promise<string>;
  complete(key: string, uploadId: string, parts: UploadedPart[]): Promise<void>;
  abort(key: string, uploadId: string): Promise<void>;
};
export type MirrorResult = { key: string; bytes: number; sha1: string; etag?: string; status: "uploaded" | "skipped"; verification: string };
export type MirrorOptions = {
  partBytes?: number; signal?: AbortSignal; fetch?: typeof fetch;
  progress?: (completedBytes: number, totalBytes: number) => void;
};

function safeSegment(value: string) { return /^[A-Za-z0-9_.-]+$/.test(value) && value !== "." && value !== ".."; }
export function manifestAssets(manifest: any, prefix = "aria-scenes/v0.2"): Asset[] {
  if (!prefix || !prefix.split("/").every(safeSegment)) throw new Error("The object prefix must contain safe path segments.");
  if ((manifest?.sequence_config?.dataset_name && manifest.sequence_config.dataset_name !== "AriaScenes") ||
      (manifest?.sequence_config?.release && manifest.sequence_config.release !== "v0.2")) throw new Error("This transfer is scoped to AriaScenes v0.2.");
  if (!manifest?.sequences || typeof manifest.sequences !== "object" || Array.isArray(manifest.sequences)) throw new Error("Manifest needs a sequences map.");
  const assets: Asset[] = [];
  for (const [scene, group] of Object.entries(manifest.sequences)) {
    if (!safeSegment(scene) || !group || typeof group !== "object" || Array.isArray(group)) throw new Error("Invalid scene or asset map.");
    for (const [kind, raw] of Object.entries(group as Record<string, any>)) {
      if (!safeSegment(kind) || !raw || typeof raw.filename !== "string" || basename(raw.filename) !== raw.filename || !safeSegment(raw.filename)) throw new Error("Invalid asset filename or kind.");
      const bytes = raw.file_size_bytes, sha1 = String(raw.sha1sum || "").toLowerCase();
      if (!Number.isSafeInteger(bytes) || bytes <= 0 || !/^[a-f0-9]{40}$/.test(sha1)) throw new Error("Every asset needs a positive safe byte count and SHA-1.");
      let url: URL;
      try { url = new URL(raw.download_url); } catch { throw new Error("Invalid source download URL."); }
      if (url.protocol !== "https:" || url.username || url.password) throw new Error("Source download URLs must use HTTPS without embedded credentials.");
      assets.push({ scene, kind, filename: raw.filename, bytes, sha1, sourceUrl: url.href, key: `${prefix}/${scene}/${raw.filename}` });
    }
  }
  if (!assets.length || new Set(assets.map(a => a.key)).size !== assets.length) throw new Error("The manifest is empty or contains duplicate object keys.");
  return assets;
}

export function expectedMetadata(asset: Asset) {
  return { "aria-sha1": asset.sha1, "aria-bytes": String(asset.bytes), "aria-verification": VERIFICATION, "aria-release": "v0.2" };
}
export function verifiedHead(head: ObjectHead | null, asset: Asset) {
  return !!head && head.bytes === asset.bytes && Object.entries(expectedMetadata(asset)).every(([key, value]) => head.metadata[key] === value);
}
function contentType(filename: string) {
  if (/\.mp4$/i.test(filename)) return "video/mp4";
  if (/\.zip$/i.test(filename)) return "application/zip";
  return "application/octet-stream";
}

export async function mirrorAsset(asset: Asset, store: Store, options: MirrorOptions = {}): Promise<MirrorResult> {
  const existing = await store.head(asset.key);
  if (verifiedHead(existing, asset)) return { key: asset.key, bytes: asset.bytes, sha1: asset.sha1, etag: existing!.etag, status: "skipped", verification: VERIFICATION };
  if (existing) throw new Error(`An unverified or conflicting object already exists: ${asset.key}. It was not replaced.`);
  const partBytes = options.partBytes ?? DEFAULT_PART_BYTES;
  if (!Number.isSafeInteger(partBytes) || partBytes <= 0 || Math.ceil(asset.bytes / partBytes) > 10_000) throw new Error("Invalid multipart part size or too many parts.");
  options.signal?.throwIfAborted();
  // Bun documents keepalive:false as opening a fresh HTTP/1.1 connection.
  // Source objects can be far apart while R2 parts upload; avoid stale sockets.
  const response = await (options.fetch || fetch)(asset.sourceUrl, { signal: options.signal, keepalive: false, headers: { "Accept-Encoding": "identity" } });
  if (!response.ok || !response.body) { await response.body?.cancel(); throw Object.assign(new Error(`Source returned HTTP ${response.status} for ${asset.filename}.`), { statusCode: response.status }); }
  const length = response.headers.get("content-length");
  if (length !== null && Number(length) !== asset.bytes) { await response.body.cancel(); throw new Error(`Source byte count differs from the manifest for ${asset.filename}.`); }
  const reader = response.body.getReader();
  const sha1 = createHash("sha1"), parts: UploadedPart[] = [];
  let uploadId: string | undefined, completed = false, received = 0, used = 0;
  let buffer = new Uint8Array(Math.min(partBytes, asset.bytes));
  const sendPart = async () => {
    options.signal?.throwIfAborted();
    const body = buffer.subarray(0, used);
    const number = parts.length + 1;
    const md5 = createHash("md5").update(body).digest("base64");
    const etag = await store.part(asset.key, uploadId!, number, body, md5);
    if (!etag) throw new Error(`R2 did not return an ETag for part ${number} of ${asset.filename}.`);
    parts.push({ PartNumber: number, ETag: etag });
    options.progress?.(received, asset.bytes);
    used = 0;
    // Allocate only after an upload finishes, keeping a single part in flight.
    buffer = new Uint8Array(Math.min(partBytes, Math.max(0, asset.bytes - received)));
  };
  try {
    uploadId = await store.create(asset.key, expectedMetadata(asset), contentType(asset.filename));
    if (!uploadId) throw new Error("R2 did not return a multipart upload ID.");
    while (true) {
      options.signal?.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      if (received + value.byteLength > asset.bytes) throw new Error(`Source exceeded its manifest size for ${asset.filename}.`);
      sha1.update(value);
      let offset = 0;
      while (offset < value.length) {
        const count = Math.min(buffer.length - used, value.length - offset);
        buffer.set(value.subarray(offset, offset + count), used);
        used += count; offset += count; received += count;
        if (used === buffer.length) await sendPart();
      }
    }
    if (used) await sendPart();
    if (received !== asset.bytes || sha1.digest("hex") !== asset.sha1) throw new Error(`Source size or SHA-1 mismatch for ${asset.filename}; multipart upload was not completed.`);
    options.signal?.throwIfAborted();
    await store.complete(asset.key, uploadId, parts);
    completed = true;
    const head = await store.head(asset.key);
    if (!verifiedHead(head, asset)) throw new Error(`Post-upload metadata verification failed for ${asset.filename}.`);
    return { key: asset.key, bytes: asset.bytes, sha1: asset.sha1, etag: head!.etag, status: "uploaded", verification: VERIFICATION };
  } catch (error) {
    if (uploadId && !completed) {
      try { await store.abort(asset.key, uploadId); }
      catch { throw new Error(`Upload failed for ${asset.filename}, and its unfinished multipart upload could not be aborted. Retry cleanup for that object before continuing.`); }
    }
    throw error;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function transientTransferError(error: any) {
  const status = error?.$metadata?.httpStatusCode ?? error?.statusCode ?? error?.status;
  if (Number.isInteger(status)) return status === 429 || (status >= 500 && status <= 599);
  const message = String(error?.message || error || "");
  if (/checksum|SHA-1|manifest size|byte count|exceeded|credentials|access.?denied|permission|forbidden|signature|conflicting|unverified|not replaced|could not be aborted/i.test(message)) return false;
  const sourceStatus = message.match(/Source returned HTTP (\d{3})/);
  if (sourceStatus) { const code = Number(sourceStatus[1]); return code === 429 || (code >= 500 && code <= 599); }
  return /^(ECONNRESET|ECONNABORTED|ECONNREFUSED|ETIMEDOUT|EPIPE|UND_ERR_SOCKET|UND_ERR_CONNECT_TIMEOUT|ConnectionClosed|TimeoutError|RequestTimeout)$/i.test(String(error?.code || error?.name || "")) ||
    /socket.*(closed|reset|hang.?up)|connection.*(closed unexpectedly|reset)|network (error|failure)|fetch failed|timed?\s*out|timeout/i.test(message);
}

export async function mirrorAssetWithRetry(asset: Asset, store: Store, options: MirrorOptions & {
  attempts?: number; sleep?: (milliseconds: number) => Promise<void>;
  onRetry?: (nextAttempt: number, delayMilliseconds: number) => void;
} = {}) {
  const attempts = options.attempts ?? 4;
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > 10) throw new Error("Transfer attempts must be an integer from 1 through 10.");
  for (let attempt = 1; attempt <= attempts; attempt++) {
    options.signal?.throwIfAborted();
    try { return await mirrorAsset(asset, store, options); }
    catch (error) {
      if (options.signal?.aborted || attempt === attempts || !transientTransferError(error)) throw error;
      const delay = Math.min(30_000, 1000 * 2 ** (attempt - 1));
      options.onRetry?.(attempt + 1, delay);
      await (options.sleep || Bun.sleep)(delay);
    }
  }
  throw new Error("Transfer attempts exhausted.");
}

export async function s3Store(config: { endpoint: string; bucket: string; accessKeyId: string; secretAccessKey: string; signal?: AbortSignal }): Promise<Store> {
  // Kept deferred so a dry run and fixture tests need no SDK or credentials.
  const sdk = await import("@aws-sdk/client-s3");
  const client = new sdk.S3Client({ endpoint: config.endpoint, region: "auto", forcePathStyle: true,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey }, maxAttempts: 5,
    requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED" });
  const send = (command: any) => client.send(command, { abortSignal: config.signal });
  return {
    async head(key) {
      try { const r: any = await send(new sdk.HeadObjectCommand({ Bucket: config.bucket, Key: key })); return { bytes: r.ContentLength, metadata: r.Metadata || {}, etag: r.ETag }; }
      catch (error: any) { if (error?.$metadata?.httpStatusCode === 404 || error?.name === "NotFound" || error?.name === "NoSuchKey") return null; throw error; }
    },
    async create(key, metadata, type) { const r: any = await send(new sdk.CreateMultipartUploadCommand({ Bucket: config.bucket, Key: key, ContentType: type, Metadata: metadata })); return r.UploadId; },
    async part(key, uploadId, number, bytes, md5) { const r: any = await send(new sdk.UploadPartCommand({ Bucket: config.bucket, Key: key, UploadId: uploadId, PartNumber: number, Body: bytes, ContentLength: bytes.byteLength, ContentMD5: md5 })); return r.ETag; },
    async complete(key, uploadId, parts) { await send(new sdk.CompleteMultipartUploadCommand({ Bucket: config.bucket, Key: key, UploadId: uploadId, IfNoneMatch: "*", MultipartUpload: { Parts: parts } })); },
    async abort(key, uploadId) { await client.send(new sdk.AbortMultipartUploadCommand({ Bucket: config.bucket, Key: key, UploadId: uploadId }), { abortSignal: AbortSignal.timeout(30_000) }); },
  };
}

async function writeReceipt(path: string, receipt: any) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const temp = `${path}.${crypto.randomUUID()}.tmp`;
  await writeFile(temp, JSON.stringify(receipt, null, 2) + "\n", { mode: 0o600 });
  await rename(temp, path);
}
export function sanitizeError(error: unknown) {
  let message = error instanceof Error ? error.message : String(error);
  message = message.replace(/https?:\/\/[^\s)]+/g, "[URL]");
  for (const name of ["R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"]) {
    const value = process.env[name]; if (value) message = message.split(value).join("[redacted]");
  }
  return message;
}

export async function main(argv = process.argv.slice(2)) {
  const args = new Map<string, string>(); let execute = false, verifyOnly = false, dryRun = false, json = false;
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === "--execute") execute = true;
    else if (flag === "--verify-only") verifyOnly = true;
    else if (flag === "--dry-run") dryRun = true;
    else if (flag === "--json") json = true;
    else if (["--manifest", "--endpoint", "--bucket", "--prefix", "--part-mib", "--scenes", "--kinds", "--receipt", "--attempts"].includes(flag)) {
      if (!argv[i + 1] || argv[i + 1].startsWith("--")) throw new Error(`Missing value for ${flag}.`);
      args.set(flag, argv[++i]);
    } else if (flag === "--help" || flag === "-h") {
      console.log("Usage: bun scripts/mirror-aria-scenes.ts --manifest FILE [--dry-run | --execute | --verify-only]\n  --endpoint URL --bucket NAME (or R2_ENDPOINT/R2_BUCKET)\n  --prefix aria-scenes/v0.2 --part-mib 64 --scenes sunroom,garden --kinds video_main_rgb,main_vrs\n  --receipt .aria-cache/r2-mirror-receipt.json --attempts 4 --json\nLive operations read R2_ACCESS_KEY_ID/R2_SECRET_ACCESS_KEY (or AWS equivalents) from the environment. No credentials are printed.");
      return;
    } else throw new Error(`Unknown option ${flag}.`);
  }
  if ([execute, verifyOnly, dryRun].filter(Boolean).length > 1) throw new Error("Choose one of --dry-run, --execute or --verify-only.");
  const manifestPath = args.get("--manifest"); if (!manifestPath) throw new Error("--manifest is required.");
  const manifest = await Bun.file(manifestPath).json();
  const prefix = args.get("--prefix") || "aria-scenes/v0.2";
  let assets = manifestAssets(manifest, prefix);
  for (const [flag, field] of [["--scenes", "scene"], ["--kinds", "kind"]] as const) {
    if (!args.has(flag)) continue;
    const selected = new Set(args.get(flag)!.split(","));
    if ([...selected].some(value => !assets.some(a => a[field] === value))) throw new Error(`Unknown value in ${flag}.`);
    assets = assets.filter(a => selected.has(a[field]));
  }
  if (!assets.length) throw new Error("No assets match the selection.");
  const bytes = assets.reduce((n, a) => n + a.bytes, 0), endpoint = args.get("--endpoint") || process.env.R2_ENDPOINT, bucket = args.get("--bucket") || process.env.R2_BUCKET;
  const partMiB = Number(args.get("--part-mib") || 64);
  if (!Number.isInteger(partMiB) || partMiB < 5 || partMiB > 512) throw new Error("--part-mib must be an integer from 5 through 512.");
  const attempts = Number(args.get("--attempts") || 4);
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > 10) throw new Error("--attempts must be an integer from 1 through 10.");
  const plan = { files: assets.length, bytes, gigabytes: Number((bytes / 1e9).toFixed(3)), bucket: bucket || null, prefix, partMiB, localSourceBytes: 0 };
  if (!execute && !verifyOnly) {
    console.log(json ? JSON.stringify({ mode: "dry-run", ...plan, objects: assets.map(({ key, bytes, sha1 }) => ({ key, bytes, sha1 })) }, null, 2) : `Dry run: ${assets.length} objects, ${(bytes / 1e9).toFixed(3)} GB; one ${partMiB} MiB part at a time; no source files staged on disk.\nTarget bucket: ${bucket || "not configured"}; prefix: ${prefix}.`);
    return;
  }
  if (!endpoint || !bucket) throw new Error("Live operations require --endpoint/--bucket or R2_ENDPOINT/R2_BUCKET.");
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || url.pathname !== "/") throw new Error("R2 endpoint must be an HTTPS origin without credentials or query parameters.");
  const accessKeyId = process.env.R2_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY;
  if (!accessKeyId || !secretAccessKey) throw new Error("R2 S3 access key credentials are missing from the environment.");
  const controller = new AbortController();
  const interrupt = () => controller.abort(new Error("Transfer interrupted; stopping safely."));
  process.once("SIGINT", interrupt); process.once("SIGTERM", interrupt);
  try {
    const store = await s3Store({ endpoint: url.origin, bucket, accessKeyId, secretAccessKey, signal: controller.signal });
    const receipt: any = { version: 1, bucket, endpoint: url.origin, prefix, expectedFiles: assets.length, expectedBytes: bytes, verification: VERIFICATION, objects: [] };
    const receiptPath = args.get("--receipt") || ".aria-cache/r2-mirror-receipt.json";
    for (let index = 0; index < assets.length; index++) {
      const asset = assets[index];
      console.log(`[${index + 1}/${assets.length}] ${asset.scene}/${asset.filename} · ${(asset.bytes / 1e9).toFixed(3)} GB`);
      let result: MirrorResult;
      if (verifyOnly) {
        const head = await store.head(asset.key);
        if (!verifiedHead(head, asset)) throw new Error(`Object is missing or not verified: ${asset.key}.`);
        result = { key: asset.key, bytes: asset.bytes, sha1: asset.sha1, etag: head!.etag, status: "skipped", verification: VERIFICATION };
      } else {
        let lastLog = Date.now();
        result = await mirrorAssetWithRetry(asset, store, { partBytes: partMiB * 1024 * 1024, attempts, signal: controller.signal,
          onRetry(nextAttempt, delay) { console.log(`  Transient connection failure; retrying this object in ${delay / 1000}s (attempt ${nextAttempt}/${attempts}).`); },
          progress(done, total) { if (Date.now() - lastLog >= 30_000 || done === total) { console.log(`  ${(100 * done / total).toFixed(1)}% · ${(done / 1e9).toFixed(3)} / ${(total / 1e9).toFixed(3)} GB`); lastLog = Date.now(); } } });
      }
      receipt.objects.push(result); receipt.updatedAt = new Date().toISOString();
      await writeReceipt(receiptPath, receipt);
      console.log(`  ${result.status === "uploaded" ? "Uploaded and verified" : "Verified existing object"}.`);
    }
    console.log(`Complete: ${assets.length} verified objects, ${(bytes / 1e9).toFixed(3)} GB. Receipt: ${receiptPath}`);
  } finally { process.removeListener("SIGINT", interrupt); process.removeListener("SIGTERM", interrupt); }
}

if (import.meta.main) main().catch(error => { console.error(`AriaScenes R2 transfer failed: ${sanitizeError(error)}`); process.exitCode = 1; });
