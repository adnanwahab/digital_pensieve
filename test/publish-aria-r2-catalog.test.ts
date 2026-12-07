import { expect, test } from "bun:test";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { manifestAssets, VERIFICATION } from "../scripts/mirror-aria-scenes.ts";
import { ARIA_PREFIX, deliveryOrigin, main, publishableCatalog } from "../scripts/publish-aria-r2-catalog.ts";
import { PREVIEW_PREFIX, previewAssets } from "../scripts/mirror-aria-previews.ts";

const BASE = "https://braindance-aria-assets.account.workers.dev";
async function fixture() {
  const catalog = await Bun.file(new URL("../public/braindance/data/catalog.json", import.meta.url)).json();
  const manifest = { sequence_config: { dataset_name: "AriaScenes", release: "v0.2" }, sequences: Object.fromEntries(catalog.scenes.map((scene: any) => [scene.id,
    Object.fromEntries(Object.entries(scene.assets).map(([kind, asset]: any) => [kind, { filename: asset.filename, file_size_bytes: asset.bytes,
      sha1sum: asset.sha1, download_url: asset.sourceUrl || asset.url }]))])) };
  const assets = manifestAssets(manifest);
  const receipt = { version: 1, endpoint: "https://account.r2.cloudflarestorage.com", bucket: "braindance-aria-scenes", prefix: ARIA_PREFIX,
    expectedFiles: assets.length, expectedBytes: assets.reduce((sum, asset) => sum + asset.bytes, 0), verification: VERIFICATION,
    updatedAt: "2026-12-07T20:00:00.000Z", objects: assets.map(asset => ({ key: asset.key, bytes: asset.bytes, sha1: asset.sha1,
      status: "uploaded", verification: VERIFICATION, etag: "verified-part-etag" })) };
  return { catalog, manifest, receipt };
}

test("a complete verified receipt rewrites all 84 originals while preserving prepared previews and source provenance", async () => {
  const { catalog, manifest, receipt } = await fixture(), before = structuredClone(catalog);
  const updated = publishableCatalog(manifest, receipt, catalog, BASE + "/");
  expect(catalog).toEqual(before);
  expect(updated.scenes).toHaveLength(12);
  for (const scene of updated.scenes) {
    const original = before.scenes.find((item: any) => item.id === scene.id);
    expect(scene.preview).toEqual(original.preview);
    expect(scene.title).toBe(original.title);
    for (const [kind, asset] of Object.entries(scene.assets) as [string, any][]) {
      const source = original.assets[kind];
      expect(asset.url).toBe(`${BASE}/${ARIA_PREFIX}/${scene.id}/${asset.filename}`);
      expect(asset.sourceUrl).toBe(source.sourceUrl || source.url);
      expect([asset.filename, asset.sha1, asset.bytes]).toEqual([source.filename, source.sha1, source.bytes]);
    }
  }
  expect(updated.totals).toEqual(before.totals);
  expect(updated.storage).toEqual({ provider: "Cloudflare R2", bucket: receipt.bucket, prefix: ARIA_PREFIX,
    verifiedAt: receipt.updatedAt, objectCount: 84, bytes: 133175851568 });
  const repeated = publishableCatalog(manifest, receipt, updated, "https://replacement.example.test");
  expect(repeated.scenes[0].assets.video_main_rgb.sourceUrl).toBe(updated.scenes[0].assets.video_main_rgb.sourceUrl);
});

test("publication refuses incomplete, duplicate, foreign, wrong-size and wrong-checksum receipts", async () => {
  const fixtureData = await fixture();
  const mutations = [
    (r: any) => r.objects.pop(),
    (r: any) => { r.objects[1] = r.objects[0]; },
    (r: any) => { r.objects[0].key = "aria-scenes/v0.2/foreign/file.vrs"; },
    (r: any) => { r.objects[0].bytes++; },
    (r: any) => { r.objects[0].sha1 = "0".repeat(40); },
    (r: any) => { r.objects[0].verification = "unchecked"; },
    (r: any) => { r.verification = "unchecked"; },
    (r: any) => { r.prefix = "aria-scenes/v0.1"; },
    (r: any) => { r.expectedBytes--; },
  ];
  for (const mutate of mutations) {
    const receipt = structuredClone(fixtureData.receipt); mutate(receipt);
    expect(() => publishableCatalog(fixtureData.manifest, receipt, fixtureData.catalog, BASE)).toThrow();
  }
});

test("publication refuses mismatching catalog metadata and partial source manifests", async () => {
  const { catalog, manifest, receipt } = await fixture();
  const brokenCatalog = structuredClone(catalog); brokenCatalog.scenes[0].assets.video_main_rgb.sha1 = "0".repeat(40);
  expect(() => publishableCatalog(manifest, receipt, brokenCatalog, BASE)).toThrow("source metadata differs");
  const brokenTotals = structuredClone(catalog); brokenTotals.totals.bytes--;
  expect(() => publishableCatalog(manifest, receipt, brokenTotals, BASE)).toThrow("totals differ");
  const brokenScenes = structuredClone(catalog); brokenScenes.scenes[1] = brokenScenes.scenes[0];
  expect(() => publishableCatalog(manifest, receipt, brokenScenes, BASE)).toThrow();
  const partialManifest = structuredClone(manifest); delete partialManifest.sequences.sunroom.main_vrs;
  expect(() => publishableCatalog(partialManifest, receipt, catalog, BASE)).toThrow("complete");
});

test("delivery base accepts only HTTPS origins without credentials, query strings or object prefixes", () => {
  expect(deliveryOrigin(BASE + "/")).toBe(BASE);
  for (const url of ["http://example.test", "https://user:secret@example.test", "https://example.test/?token=secret", "https://example.test/#fragment", "https://example.test/aria-scenes/", "not a URL"]) {
    expect(() => deliveryOrigin(url)).toThrow();
  }
});

test("CLI dry run never changes the catalog; execute atomically publishes a web-readable catalog", async () => {
  const directory = await mkdtemp(join(tmpdir(), "aria-publish-test-"));
  try {
    const { catalog, manifest, receipt } = await fixture();
    const manifestPath = join(directory, "manifest.json"), receiptPath = join(directory, "receipt.json"), catalogPath = join(directory, "catalog.json");
    const originalBytes = JSON.stringify(catalog);
    await Promise.all([writeFile(manifestPath, JSON.stringify(manifest)), writeFile(receiptPath, JSON.stringify(receipt)), writeFile(catalogPath, originalBytes, { mode: 0o600 })]);
    const args = ["--manifest", manifestPath, "--receipt", receiptPath, "--base-url", BASE, "--catalog", catalogPath];
    const logs: string[] = [], originalLog = console.log;
    console.log = (...items) => { logs.push(items.join(" ")); };
    try {
      await main([...args, "--dry-run"]);
      expect(await readFile(catalogPath, "utf8")).toBe(originalBytes);
      expect(logs.join("\n")).toContain("84 verified source links, 133.176 GB");
      expect(logs.join("\n")).not.toContain("http");
      expect(logs.join("\n")).not.toContain("download_url");
      await main([...args, "--execute"]);
    } finally { console.log = originalLog; }
    const published = JSON.parse(await readFile(catalogPath, "utf8"));
    expect(published.storage.objectCount).toBe(84);
    expect(published.scenes[0].assets.video_main_rgb.url.startsWith(BASE + "/aria-scenes/v0.2/")).toBe(true);
    expect((await stat(catalogPath)).mode & 0o777).toBe(0o644);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("an optional verified preview receipt moves point and trajectory links to Cloudflare without changing measured metadata", async () => {
  const { catalog, manifest, receipt } = await fixture();
  const assets = await previewAssets(manifest);
  const previewReceipt = { version: 1, bucket: receipt.bucket, endpoint: receipt.endpoint, prefix: PREVIEW_PREFIX, expectedFiles: 36,
    expectedBytes: assets.reduce((sum, asset) => sum + asset.bytes, 0), verification: VERIFICATION, updatedAt: receipt.updatedAt,
    objects: assets.map(asset => ({ key: asset.key, bytes: asset.bytes, sha1: asset.sha1, status: "uploaded", verification: VERIFICATION })) };
  const updated = publishableCatalog(manifest, receipt, catalog, BASE, { receipt: previewReceipt, assets });
  for (const scene of updated.scenes) {
    const original = catalog.scenes.find((item: any) => item.id === scene.id);
    expect(scene.preview.points).toBe(`${BASE}/${PREVIEW_PREFIX}/${scene.id}/points.bin`);
    expect(scene.preview.trajectory).toBe(`${BASE}/${PREVIEW_PREFIX}/${scene.id}/trajectory.json`);
    expect(scene.preview.pointCount).toBe(original.preview.pointCount);
    expect(scene.preview.durationSeconds).toBe(original.preview.durationSeconds);
    expect(scene.preview.bounds).toEqual(original.preview.bounds);
  }
  expect(updated.storage.previewObjectCount).toBe(36);
  expect(updated.storage.previewByteCount).toBe(previewReceipt.expectedBytes);
  expect(updated.storage.bytes).toBe(133175851568);
  const incomplete = structuredClone(previewReceipt); incomplete.objects.pop();
  expect(() => publishableCatalog(manifest, receipt, catalog, BASE, { receipt: incomplete, assets })).toThrow("incomplete");
});
