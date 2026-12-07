#!/usr/bin/env bun
/** Mirror the 36 prepared scene artifacts; the local catalog index is excluded. */
import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, realpath, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { manifestAssets, mirrorAssetWithRetry, s3Store, sanitizeError, VERIFICATION, verifiedHead, type Asset, type Store } from "./mirror-aria-scenes.ts";

export const PREVIEW_PREFIX = "aria-scenes/v0.2/previews";
export const PREVIEW_FILES = ["points.bin", "trajectory.json", "preview.json"] as const;
export const PREVIEW_OBJECT_COUNT = 36;
const SOURCE = new URL("../public/braindance/data/", import.meta.url).pathname;
const BUCKET = "braindance-aria-scenes";
const MAX_FILE_BYTES = 4 * 1024 * 1024;
export type PreviewAsset = Asset & { relativePath: string; localPath: string };

function sha1(bytes: Uint8Array) { return createHash("sha1").update(bytes).digest("hex"); }
function validEndpoint(value: string) {
  let endpoint: URL;
  try { endpoint = new URL(value); } catch { throw new Error("An R2 HTTPS endpoint is required."); }
  if (endpoint.protocol !== "https:" || !endpoint.hostname.endsWith(".r2.cloudflarestorage.com") || endpoint.username || endpoint.password || endpoint.search || endpoint.hash || endpoint.pathname !== "/") throw new Error("The endpoint must be a Cloudflare R2 HTTPS origin.");
  return endpoint.origin;
}

export async function previewAssets(manifest: any, sourceDirectory = SOURCE): Promise<PreviewAsset[]> {
  const originals = manifestAssets(manifest), ids = Object.keys(manifest.sequences);
  if (originals.length !== 84 || ids.length !== 12 || ids.some(id => Object.keys(manifest.sequences[id]).length !== 7)) throw new Error("Prepared previews require the complete 12-scene AriaScenes v0.2 manifest.");
  const source = await realpath(resolve(sourceDirectory)), assets: PreviewAsset[] = [];
  for (const scene of ids) {
    const entries = await Promise.all(PREVIEW_FILES.map(async filename => {
      const path = resolve(source, scene, filename), info = await lstat(path), actual = await realpath(path);
      if (!info.isFile() || info.isSymbolicLink() || !actual.startsWith(source + sep) || info.size <= 0 || info.size > MAX_FILE_BYTES) throw new Error(`Prepared artifact is missing, oversized or unsafe: ${scene}/${filename}.`);
      return { filename, path, bytes: await readFile(actual) };
    }));
    const points = entries[0].bytes, trajectoryBytes = entries[1].bytes;
    let metadata: any, trajectory: any;
    try { metadata = JSON.parse(entries[2].bytes.toString()); trajectory = JSON.parse(trajectoryBytes.toString()); }
    catch { throw new Error(`Prepared JSON is malformed for ${scene}.`); }
    const group = manifest.sequences[scene];
    if (metadata.version !== 1 || metadata.sourceSha1?.mps_slam_points !== group.mps_slam_points?.sha1sum ||
        metadata.sourceSha1?.mps_slam_trajectories !== group.mps_slam_trajectories?.sha1sum ||
        metadata.outputSha1?.points !== sha1(points) || metadata.outputSha1?.trajectory !== sha1(trajectoryBytes)) {
      throw new Error(`Prepared artifact checksums or source provenance differ for ${scene}.`);
    }
    const count = metadata.preview?.pointCount;
    if (!Number.isInteger(count) || count < 1 || count > 60_000 || points.byteLength !== count * 12 ||
        !Array.isArray(trajectory.samples) || trajectory.samples.length < 2 || trajectory.samples.length > 10_000 ||
        !Number.isFinite(trajectory.durationSeconds) || trajectory.durationSeconds <= 0 ||
        trajectory.durationSeconds !== metadata.preview?.durationSeconds) throw new Error(`Prepared point or trajectory bounds are invalid for ${scene}.`);
    const view = new DataView(points.buffer, points.byteOffset, points.byteLength);
    for (let offset = 0; offset < points.byteLength; offset += 4) if (!Number.isFinite(view.getFloat32(offset, true))) throw new Error(`Prepared points contain invalid coordinates for ${scene}.`);
    let previous = -1;
    for (const row of trajectory.samples) {
      if (!Array.isArray(row) || row.length !== 8 || !row.every(Number.isFinite) || row[0] < 0 || row[0] < previous) throw new Error(`Prepared trajectory contains invalid samples for ${scene}.`);
      previous = row[0];
    }
    if (previous !== trajectory.durationSeconds) throw new Error(`Prepared trajectory endpoint differs for ${scene}.`);
    for (const entry of entries) {
      const relativePath = `${scene}/${entry.filename}`;
      assets.push({ scene, kind: `prepared_${entry.filename}`, filename: entry.filename, bytes: entry.bytes.byteLength, sha1: sha1(entry.bytes),
        sourceUrl: `https://local-aria-previews.invalid/${relativePath}`, key: `${PREVIEW_PREFIX}/${relativePath}`, relativePath, localPath: entry.path });
    }
  }
  return assets;
}

export function validatePreviewReceipt(receipt: any, assets: PreviewAsset[]) {
  const bytes = assets.reduce((sum, asset) => sum + asset.bytes, 0);
  if (assets.length !== PREVIEW_OBJECT_COUNT || new Set(assets.map(asset => asset.key)).size !== PREVIEW_OBJECT_COUNT ||
      receipt?.version !== 1 || receipt.bucket !== BUCKET || receipt.prefix !== PREVIEW_PREFIX || receipt.verification !== VERIFICATION ||
      receipt.expectedFiles !== PREVIEW_OBJECT_COUNT || receipt.expectedBytes !== bytes || !Array.isArray(receipt.objects) || receipt.objects.length !== PREVIEW_OBJECT_COUNT ||
      typeof receipt.updatedAt !== "string" || !Number.isFinite(Date.parse(receipt.updatedAt))) throw new Error("The prepared-preview receipt is incomplete or inconsistent.");
  validEndpoint(receipt.endpoint);
  const expected = new Map(assets.map(asset => [asset.key, asset])), seen = new Set<string>();
  for (const object of receipt.objects) {
    const asset = object && expected.get(object.key);
    if (!asset || seen.has(object.key) || !["uploaded", "skipped"].includes(object.status) || object.verification !== VERIFICATION || object.bytes !== asset.bytes || object.sha1 !== asset.sha1) throw new Error("The prepared-preview receipt has a duplicate, foreign, mismatching or unverified artifact.");
    seen.add(object.key);
  }
  return { objectCount: assets.length, bytes, verifiedAt: new Date(receipt.updatedAt).toISOString(), prefix: PREVIEW_PREFIX, bucket: receipt.bucket };
}

export async function localPreviewFetch(asset: PreviewAsset, input: RequestInfo | URL) {
  if (String(input) !== asset.sourceUrl) throw new Error("Unexpected local preview request.");
  return new Response(Bun.file(asset.localPath), { headers: { "Content-Length": String(asset.bytes) } });
}
export function previewStore(store: Store): Store {
  return { ...store, create(key, metadata, type) { return store.create(key, metadata, key.endsWith(".json") ? "application/json" : type); } };
}
async function receiptFile(path: string, receipt: any) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const temp = `${path}.${crypto.randomUUID()}.tmp`;
  try { await writeFile(temp, JSON.stringify(receipt, null, 2) + "\n", { mode: 0o600 }); await rename(temp, path); }
  finally { await unlink(temp).catch(() => {}); }
}

export async function main(argv = process.argv.slice(2)) {
  const args = new Map<string, string>(); let execute = false, verifyOnly = false, dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === "--execute") execute = true;
    else if (flag === "--verify-only") verifyOnly = true;
    else if (flag === "--dry-run") dryRun = true;
    else if (["--manifest", "--source", "--endpoint", "--bucket", "--receipt"].includes(flag)) {
      if (!argv[i + 1] || argv[i + 1].startsWith("--")) throw new Error(`Missing value for ${flag}.`);
      args.set(flag, argv[++i]);
    } else if (flag === "--help" || flag === "-h") {
      console.log("Usage: bun scripts/mirror-aria-previews.ts --manifest FILE [--source DIRECTORY] [--dry-run | --execute | --verify-only]\n  --endpoint HTTPS_R2_ORIGIN --bucket braindance-aria-scenes (or R2_ENDPOINT/R2_BUCKET)\n  --receipt .aria-cache/r2-previews-receipt.json\nCopies only points.bin, trajectory.json and preview.json for the twelve manifest scenes. The catalog index is excluded. Live credentials use R2_ACCESS_KEY_ID/R2_SECRET_ACCESS_KEY (or AWS equivalents).");
      return;
    } else throw new Error(`Unknown option ${flag}.`);
  }
  if ([execute, verifyOnly, dryRun].filter(Boolean).length > 1) throw new Error("Choose one transfer mode.");
  if (!args.has("--manifest")) throw new Error("--manifest is required.");
  const assets = await previewAssets(await Bun.file(args.get("--manifest")!).json(), args.get("--source") || SOURCE);
  const bytes = assets.reduce((sum, asset) => sum + asset.bytes, 0);
  if (!execute && !verifyOnly) { console.log(`Dry run: ${assets.length} prepared artifacts, ${(bytes / 1e6).toFixed(2)} MB, under ${PREVIEW_PREFIX}. Catalog index excluded; no files uploaded.`); return; }
  const bucket = args.get("--bucket") || process.env.R2_BUCKET;
  if (bucket !== BUCKET) throw new Error("The approved braindance-aria-scenes bucket is required.");
  const endpoint = validEndpoint(args.get("--endpoint") || process.env.R2_ENDPOINT || "");
  const accessKeyId = process.env.R2_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID, secretAccessKey = process.env.R2_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY;
  if (!accessKeyId || !secretAccessKey) throw new Error("R2 S3 credentials are missing from the environment.");
  const controller = new AbortController(), interrupt = () => controller.abort(new Error("Preview transfer interrupted."));
  process.once("SIGINT", interrupt); process.once("SIGTERM", interrupt);
  try {
    const store = previewStore(await s3Store({ endpoint, bucket, accessKeyId, secretAccessKey, signal: controller.signal }));
    const receipt: any = { version: 1, bucket, endpoint, prefix: PREVIEW_PREFIX, expectedFiles: assets.length, expectedBytes: bytes, verification: VERIFICATION, objects: [] };
    const output = args.get("--receipt") || ".aria-cache/r2-previews-receipt.json";
    for (const [index, asset] of assets.entries()) {
      controller.signal.throwIfAborted();
      console.log(`[${index + 1}/${assets.length}] ${asset.relativePath} · ${(asset.bytes / 1e3).toFixed(1)} KB`);
      let result;
      if (verifyOnly) {
        const head = await store.head(asset.key);
        if (!verifiedHead(head, asset)) throw new Error(`Prepared artifact is missing or unverified: ${asset.relativePath}.`);
        result = { key: asset.key, bytes: asset.bytes, sha1: asset.sha1, etag: head!.etag, status: "skipped", verification: VERIFICATION };
      } else result = await mirrorAssetWithRetry(asset, store, { signal: controller.signal, fetch: (input => localPreviewFetch(asset, input)) as typeof fetch,
        onRetry(attempt, delay) { console.log(`  Transient failure; retrying in ${delay / 1000}s (attempt ${attempt}/4).`); } });
      receipt.objects.push(result); receipt.updatedAt = new Date().toISOString(); await receiptFile(output, receipt);
    }
    validatePreviewReceipt(receipt, assets);
    console.log(`Complete: ${assets.length} prepared artifacts verified, ${(bytes / 1e6).toFixed(2)} MB. Receipt: ${output}`);
  } finally { process.removeListener("SIGINT", interrupt); process.removeListener("SIGTERM", interrupt); }
}

if (import.meta.main) main().catch(error => { console.error(`AriaScenes preview transfer failed: ${sanitizeError(error)}`); process.exitCode = 1; });
