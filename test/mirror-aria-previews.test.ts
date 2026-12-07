import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { cp, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expectedMetadata, mirrorAsset, VERIFICATION, type Store } from "../scripts/mirror-aria-scenes.ts";
import { localPreviewFetch, PREVIEW_PREFIX, previewAssets, previewStore, validatePreviewReceipt } from "../scripts/mirror-aria-previews.ts";

const SOURCE = new URL("../public/braindance/data/", import.meta.url).pathname;
async function manifestFixture() {
  const catalog = await Bun.file(join(SOURCE, "catalog.json")).json();
  return { sequence_config: { dataset_name: "AriaScenes", release: "v0.2" }, sequences: Object.fromEntries(catalog.scenes.map((scene: any) => [scene.id,
    Object.fromEntries(Object.entries(scene.assets).map(([kind, asset]: any) => [kind, { filename: asset.filename, file_size_bytes: asset.bytes,
      sha1sum: asset.sha1, download_url: asset.sourceUrl || asset.url }]))])) };
}

test("prepared plan contains exactly the 36 measured artifacts, with source provenance and content hashes", async () => {
  const assets = await previewAssets(await manifestFixture());
  expect(assets).toHaveLength(36);
  expect(assets.every(asset => asset.key === `${PREVIEW_PREFIX}/${asset.relativePath}`)).toBe(true);
  expect(assets.some(asset => asset.filename === "catalog.json")).toBe(false);
  expect(assets.reduce((sum, asset) => sum + asset.bytes, 0)).toBeLessThan(17_000_000);
  expect(new Set(assets.map(asset => asset.scene)).size).toBe(12);
  for (const asset of assets) {
    const body = await readFile(asset.localPath);
    expect(asset.bytes).toBe(body.byteLength);
    expect(asset.sha1).toBe(createHash("sha1").update(body).digest("hex"));
  }
});

test("extra files are excluded and corrupted or symlinked artifacts are refused", async () => {
  const directory = await mkdtemp(join(tmpdir(), "aria-previews-test-"));
  try {
    await cp(SOURCE, directory, { recursive: true });
    await writeFile(join(directory, ".env"), "unrelated file must never be uploaded");
    const manifest = await manifestFixture(), assets = await previewAssets(manifest, directory);
    expect(assets).toHaveLength(36);
    expect(assets.some(asset => asset.relativePath.includes(".env"))).toBe(false);
    const pointPath = join(directory, "sunroom/points.bin"), original = await readFile(pointPath);
    await writeFile(pointPath, Buffer.alloc(original.byteLength));
    await expect(previewAssets(manifest, directory)).rejects.toThrow("checksums");
    await rm(pointPath); await symlink(join(SOURCE, "sunroom/points.bin"), pointPath);
    await expect(previewAssets(manifest, directory)).rejects.toThrow("unsafe");
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("local prepared JSON uploads use the shared verification pipeline and correct content type", async () => {
  const asset = (await previewAssets(await manifestFixture())).find(asset => asset.filename === "preview.json")!;
  let completed = false, mediaType = "", uploadedHash = "";
  const store: Store = {
    async head() { return completed ? { bytes: asset.bytes, metadata: expectedMetadata(asset) } : null; },
    async create(_key, _metadata, type) { mediaType = type; return "upload"; },
    async part(_key, _id, _number, bytes, md5) { expect(md5).toBe(createHash("md5").update(bytes).digest("base64")); uploadedHash = createHash("sha1").update(bytes).digest("hex"); return "part-etag"; },
    async complete() { completed = true; }, async abort() { throw new Error("Unexpected abort"); },
  };
  const result = await mirrorAsset(asset, previewStore(store), { fetch: (input => localPreviewFetch(asset, input)) as typeof fetch });
  expect(result.status).toBe("uploaded"); expect(mediaType).toBe("application/json"); expect(uploadedHash).toBe(asset.sha1);
  await expect(localPreviewFetch(asset, "https://unrelated.example.test")).rejects.toThrow("Unexpected");
});

test("preview publication receipt requires all 36 exact verified keys, byte counts and SHA-1 values", async () => {
  const assets = await previewAssets(await manifestFixture());
  const receipt = { version: 1, bucket: "braindance-aria-scenes", endpoint: "https://account.r2.cloudflarestorage.com", prefix: PREVIEW_PREFIX,
    expectedFiles: 36, expectedBytes: assets.reduce((sum, asset) => sum + asset.bytes, 0), verification: VERIFICATION, updatedAt: "2026-12-07T21:00:00.000Z",
    objects: assets.map(asset => ({ key: asset.key, bytes: asset.bytes, sha1: asset.sha1, status: "uploaded", verification: VERIFICATION })) };
  expect(validatePreviewReceipt(receipt, assets).objectCount).toBe(36);
  for (const mutate of [
    (r: any) => r.objects.pop(), (r: any) => { r.objects[0].sha1 = "0".repeat(40); },
    (r: any) => { r.objects[1] = r.objects[0]; }, (r: any) => { r.prefix = "other"; },
    (r: any) => { r.objects[0].key += ".env"; }, (r: any) => { r.expectedBytes++; },
  ]) {
    const bad = structuredClone(receipt); mutate(bad); expect(() => validatePreviewReceipt(bad, assets)).toThrow();
  }
});
