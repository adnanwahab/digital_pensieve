#!/usr/bin/env bun
/** Rewrite the viewer's source links only after all 84 R2 objects are verified. */
import { chmod, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { manifestAssets, VERIFICATION, sanitizeError } from "./mirror-aria-scenes.ts";
import { previewAssets, validatePreviewReceipt, type PreviewAsset } from "./mirror-aria-previews.ts";

export const ARIA_PREFIX = "aria-scenes/v0.2";
const OBJECT_COUNT = 84;
const CATALOG = new URL("../public/braindance/data/catalog.json", import.meta.url).pathname;

function sameKeys(actual: unknown, expected: string[]) {
  return !!actual && typeof actual === "object" && !Array.isArray(actual) &&
    Object.keys(actual).length === expected.length && expected.every(key => Object.hasOwn(actual, key));
}

export function deliveryOrigin(baseUrl: string) {
  let url: URL;
  try { url = new URL(baseUrl); } catch { throw new Error("--base-url must be a valid HTTPS origin."); }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("--base-url must be an HTTPS origin without a path, credentials, query or fragment.");
  }
  return url.origin;
}

export function publishableCatalog(manifest: any, receipt: any, catalog: any, baseUrl: string,
  previews?: { receipt: any; assets: PreviewAsset[] }) {
  const origin = deliveryOrigin(baseUrl);
  if (receipt?.version !== 1 || receipt.prefix !== ARIA_PREFIX || receipt.verification !== VERIFICATION ||
      typeof receipt.bucket !== "string" || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(receipt.bucket)) {
    throw new Error("The receipt must identify a verified Cloudflare R2 bucket and the AriaScenes v0.2 prefix.");
  }
  let endpoint: URL;
  try { endpoint = new URL(receipt.endpoint); } catch { throw new Error("The receipt is missing its R2 endpoint."); }
  if (endpoint.protocol !== "https:" || !endpoint.hostname.endsWith(".r2.cloudflarestorage.com") || endpoint.username || endpoint.password || endpoint.search || endpoint.hash || endpoint.pathname !== "/") {
    throw new Error("The receipt endpoint must identify Cloudflare R2.");
  }
  if (typeof receipt.updatedAt !== "string" || !Number.isFinite(Date.parse(receipt.updatedAt))) throw new Error("The receipt needs a valid verification timestamp.");
  const assets = manifestAssets(manifest, ARIA_PREFIX);
  const bytes = assets.reduce((total, asset) => total + asset.bytes, 0);
  if (assets.length !== OBJECT_COUNT || Object.keys(manifest.sequences).length !== 12 ||
      Object.values(manifest.sequences).some((group: any) => Object.keys(group).length !== 7)) {
    throw new Error("Publication requires the complete 12-scene, 84-object AriaScenes manifest.");
  }
  if (receipt.expectedFiles !== OBJECT_COUNT || receipt.expectedBytes !== bytes || !Array.isArray(receipt.objects) || receipt.objects.length !== OBJECT_COUNT) {
    throw new Error("The receipt is incomplete or its object count/byte total differs from the manifest.");
  }
  const byKey = new Map(assets.map(asset => [asset.key, asset]));
  const seen = new Set<string>();
  for (const object of receipt.objects) {
    const asset = object && byKey.get(object.key);
    if (!asset || seen.has(object.key) || object.verification !== VERIFICATION || !["uploaded", "skipped"].includes(object.status) || object.bytes !== asset.bytes || object.sha1 !== asset.sha1) {
      throw new Error("The receipt contains a duplicate, nonmanifest or unverified object, or a source size/checksum mismatch.");
    }
    seen.add(object.key);
  }
  if (seen.size !== assets.length) throw new Error("The receipt does not cover every source object.");
  if (catalog?.dataset !== "AriaScenes" || catalog.release !== "v0.2" || !Array.isArray(catalog.scenes) || catalog.scenes.length !== 12) {
    throw new Error("The viewer catalog must describe all 12 AriaScenes v0.2 scenes.");
  }
  const byKind: Record<string, number> = {};
  for (const asset of assets) byKind[asset.kind] = (byKind[asset.kind] || 0) + asset.bytes;
  if (catalog.totals?.bytes !== bytes || !sameKeys(catalog.totals?.byKind, Object.keys(byKind)) ||
      Object.entries(byKind).some(([kind, value]) => catalog.totals.byKind[kind] !== value)) {
    throw new Error("The viewer catalog's source totals differ from the verified manifest.");
  }
  const sceneIds = new Set<string>();
  for (const scene of catalog.scenes) {
    const group = scene && manifest.sequences[scene.id];
    if (!group || sceneIds.has(scene.id) || !sameKeys(scene.assets, Object.keys(group))) throw new Error("The viewer catalog has a missing, duplicate or unexpected source scene/asset.");
    sceneIds.add(scene.id);
    let sceneBytes = 0;
    for (const [kind, source] of Object.entries(group) as [string, any][]) {
      const asset = scene.assets[kind]; sceneBytes += source.file_size_bytes;
      if (asset.filename !== source.filename || asset.bytes !== source.file_size_bytes || asset.sha1 !== source.sha1sum.toLowerCase() || typeof asset.url !== "string") {
        throw new Error(`The viewer catalog source metadata differs for ${scene.id}/${kind}.`);
      }
    }
    if (scene.totalBytes !== sceneBytes) throw new Error(`The viewer catalog byte total differs for ${scene.id}.`);
  }
  const updated = structuredClone(catalog);
  for (const scene of updated.scenes) {
    for (const [kind, asset] of Object.entries(scene.assets) as [string, any][]) {
      if (!Object.hasOwn(asset, "sourceUrl")) asset.sourceUrl = asset.url;
      const source = assets.find(item => item.scene === scene.id && item.kind === kind)!;
      asset.url = `${origin}/${source.key.split("/").map(encodeURIComponent).join("/")}`;
    }
  }
  updated.storage = { provider: "Cloudflare R2", bucket: receipt.bucket, prefix: ARIA_PREFIX,
    verifiedAt: new Date(receipt.updatedAt).toISOString(), objectCount: assets.length, bytes };
  if (previews) {
    const verified = validatePreviewReceipt(previews.receipt, previews.assets);
    if (verified.bucket !== receipt.bucket) throw new Error("Source and preview receipts must identify the same R2 bucket.");
    const prepared = new Map(previews.assets.map(asset => [asset.relativePath, asset]));
    for (const scene of updated.scenes) {
      if (!scene.preview) throw new Error(`The viewer catalog has no prepared preview for ${scene.id}.`);
      for (const [field, filename] of [["points", "points.bin"], ["trajectory", "trajectory.json"]] as const) {
        const asset = prepared.get(`${scene.id}/${filename}`);
        if (!asset) throw new Error(`The verified preview is missing ${scene.id}/${filename}.`);
        scene.preview[field] = `${origin}/${asset.key.split("/").map(encodeURIComponent).join("/")}`;
      }
    }
    Object.assign(updated.storage, { previewObjectCount: verified.objectCount, previewByteCount: verified.bytes,
      previewPrefix: verified.prefix, previewsVerifiedAt: verified.verifiedAt });
  }
  return updated;
}

export async function atomicCatalog(path: string, catalog: any) {
  const target = resolve(path), temp = `${target}.${crypto.randomUUID()}.tmp`;
  try {
    await writeFile(temp, JSON.stringify(catalog) + "\n", { mode: 0o644 });
    // Explicitly set readability even when the operator has a restrictive umask.
    await chmod(temp, 0o644);
    await rename(temp, target);
  } finally { await unlink(temp).catch(() => {}); }
}

export async function main(argv = process.argv.slice(2)) {
  const values = new Map<string, string>(); let execute = false, dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === "--execute") execute = true;
    else if (flag === "--dry-run") dryRun = true;
    else if (["--manifest", "--receipt", "--base-url", "--catalog", "--previews-receipt", "--previews-directory"].includes(flag)) {
      if (!argv[i + 1] || argv[i + 1].startsWith("--")) throw new Error(`Missing value for ${flag}.`);
      values.set(flag, argv[++i]);
    } else if (flag === "--help" || flag === "-h") {
      console.log("Usage: bun scripts/publish-aria-r2-catalog.ts --manifest FILE --receipt FILE --base-url HTTPS_ORIGIN [--catalog FILE] [--dry-run | --execute]\n  Optional: --previews-receipt FILE [--previews-directory DIRECTORY]\nDefaults to dry run. Requires a complete verified receipt for all 84 source objects. Prepared links stay unchanged unless a complete 36-artifact preview receipt matches the local generated files.");
      return;
    } else throw new Error(`Unknown option ${flag}.`);
  }
  if (execute && dryRun) throw new Error("Choose either --dry-run or --execute.");
  if (values.has("--previews-directory") && !values.has("--previews-receipt")) throw new Error("--previews-directory requires --previews-receipt.");
  for (const required of ["--manifest", "--receipt", "--base-url"]) if (!values.has(required)) throw new Error(`${required} is required.`);
  const catalogPath = values.get("--catalog") || CATALOG;
  const [manifest, receipt, catalog] = await Promise.all([values.get("--manifest")!, values.get("--receipt")!, catalogPath].map(async path => JSON.parse(await readFile(path, "utf8"))));
  let previews;
  if (values.has("--previews-receipt")) {
    const [previewReceipt, assets] = await Promise.all([
      readFile(values.get("--previews-receipt")!, "utf8").then(JSON.parse),
      previewAssets(manifest, values.get("--previews-directory") || dirname(resolve(catalogPath))),
    ]);
    previews = { receipt: previewReceipt, assets };
  }
  const updated = publishableCatalog(manifest, receipt, catalog, values.get("--base-url")!, previews);
  if (execute) await atomicCatalog(catalogPath, updated);
  console.log(`${execute ? "Published" : "Dry run:"} ${updated.storage.objectCount} verified source links, ${(updated.storage.bytes / 1e9).toFixed(3)} GB, through Cloudflare R2.${previews ? ` Prepared artifacts: ${updated.storage.previewObjectCount}, ${(updated.storage.previewByteCount / 1e6).toFixed(2)} MB.` : ""} ${execute ? "Catalog updated." : "Catalog unchanged."}`);
}

if (import.meta.main) main().catch(error => { console.error(`AriaScenes catalog publication failed: ${sanitizeError(error)}`); process.exitCode = 1; });
