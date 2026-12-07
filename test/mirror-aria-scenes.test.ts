import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { expectedMetadata, manifestAssets, mirrorAsset, mirrorAssetWithRetry, transientTransferError, verifiedHead, VERIFICATION, type Asset, type Store } from "../scripts/mirror-aria-scenes.ts";

function fixture(bytes = new TextEncoder().encode("one source object across several streamed parts")) {
  const asset: Asset = { scene: "sunroom", kind: "video_main_rgb", filename: "preview.mp4", bytes: bytes.length,
    sha1: createHash("sha1").update(bytes).digest("hex"), sourceUrl: "https://source.example.test/preview.mp4?private=not-logged", key: "aria-scenes/v0.2/sunroom/preview.mp4" };
  const source: typeof fetch = (async () => new Response(new ReadableStream({ start(controller) {
    for (let i = 0; i < bytes.length; i += 3) controller.enqueue(bytes.slice(i, i + 3));
    controller.close();
  } }), { headers: { "content-length": String(bytes.length) } })) as typeof fetch;
  return { asset, bytes, source };
}

function storeFixture(asset: Asset) {
  const events: string[] = [], chunks: Uint8Array[] = [];
  let completed = false, aborted = false;
  const store: Store = {
    async head() { return completed ? { bytes: asset.bytes, metadata: expectedMetadata(asset), etag: "final-etag" } : null; },
    async create(_key, metadata, contentType) { events.push("create"); expect(metadata["aria-sha1"]).toBe(asset.sha1); expect(contentType).toBe("video/mp4"); return "upload-id"; },
    async part(_key, _upload, number, body, md5) {
      events.push(`part:${number}`); expect(createHash("md5").update(body).digest("base64")).toBe(md5);
      chunks.push(body.slice()); return `etag-${number}`;
    },
    async complete(_key, _upload, parts) { events.push("complete"); expect(parts.map(p => p.PartNumber)).toEqual(chunks.map((_, i) => i + 1)); completed = true; },
    async abort() { events.push("abort"); aborted = true; },
  };
  return { store, events, chunks, get completed() { return completed; }, get aborted() { return aborted; } };
}

test("streamed multipart upload preserves all bytes and completes only after verification", async () => {
  const { asset, bytes, source } = fixture(); const mock = storeFixture(asset);
  const result = await mirrorAsset(asset, mock.store, { partBytes: 8, fetch: source });
  expect(result.status).toBe("uploaded");
  expect(result.verification).toBe(VERIFICATION);
  expect(mock.chunks.every(chunk => chunk.length <= 8)).toBe(true);
  expect(Buffer.concat(mock.chunks)).toEqual(Buffer.from(bytes));
  expect(mock.events.at(-1)).toBe("complete");
  expect(mock.aborted).toBe(false);
});

test("a source checksum mismatch aborts uploaded parts without making an object visible", async () => {
  const { asset, source } = fixture(); asset.sha1 = "0".repeat(40); const mock = storeFixture(asset);
  await expect(mirrorAsset(asset, mock.store, { partBytes: 8, fetch: source })).rejects.toThrow("SHA-1 mismatch");
  expect(mock.events).toContain("abort"); expect(mock.events).not.toContain("complete"); expect(mock.completed).toBe(false);
});

test("source truncation and oversized responses are rejected and aborted", async () => {
  const { asset, bytes } = fixture();
  for (const body of [bytes.subarray(0, 4), new Uint8Array(asset.bytes + 1)]) {
    const mock = storeFixture(asset);
    await expect(mirrorAsset(asset, mock.store, { partBytes: 8, fetch: (async () => new Response(body)) as typeof fetch })).rejects.toThrow();
    expect(mock.aborted).toBe(true); expect(mock.completed).toBe(false);
  }
});

test("resume skips a verified completed object without requesting its source", async () => {
  const { asset } = fixture(); const mock = storeFixture(asset); let fetched = false;
  mock.store.head = async () => ({ bytes: asset.bytes, metadata: expectedMetadata(asset), etag: "existing" });
  const result = await mirrorAsset(asset, mock.store, { fetch: (async () => { fetched = true; throw new Error("Unexpected fetch"); }) as typeof fetch });
  expect(result.status).toBe("skipped"); expect(fetched).toBe(false); expect(mock.events).toEqual([]);
  expect(verifiedHead({ bytes: asset.bytes + 1, metadata: expectedMetadata(asset) }, asset)).toBe(false);
});

test("an existing object without verification metadata is never silently overwritten", async () => {
  const { asset, source } = fixture(); const mock = storeFixture(asset);
  mock.store.head = async () => ({ bytes: asset.bytes, metadata: {} });
  await expect(mirrorAsset(asset, mock.store, { fetch: source })).rejects.toThrow("not replaced");
  expect(mock.events).toEqual([]);
});

test("failed part uploads and cancellation abort the unfinished multipart upload", async () => {
  const { asset, source } = fixture();
  const failed = storeFixture(asset); failed.store.part = async () => { throw new Error("Part upload failed"); };
  await expect(mirrorAsset(asset, failed.store, { partBytes: 8, fetch: source })).rejects.toThrow("Part upload failed");
  expect(failed.aborted).toBe(true); expect(failed.completed).toBe(false);
  const canceled = storeFixture(asset), controller = new AbortController();
  const original = canceled.store.part;
  canceled.store.part = async (...args) => { const etag = await original(...args); controller.abort(new Error("Canceled")); return etag; };
  await expect(mirrorAsset(asset, canceled.store, { partBytes: 8, fetch: source, signal: controller.signal })).rejects.toThrow("Canceled");
  expect(canceled.aborted).toBe(true); expect(canceled.completed).toBe(false);
});

test("manifest planning preserves the exact 84-file, 133.18GB upload without embedding signed URLs in keys", async () => {
  const original = await Bun.file(new URL("../public/braindance/data/catalog.json", import.meta.url)).json();
  const manifest = { sequences: Object.fromEntries(original.scenes.map((scene: any) => [scene.id, Object.fromEntries(Object.entries(scene.assets).map(([kind, a]: any) => [kind, { filename: a.filename, file_size_bytes: a.bytes, sha1sum: a.sha1, download_url: a.sourceUrl || a.url }]))])) };
  const assets = manifestAssets(manifest);
  expect(assets).toHaveLength(84); expect(assets.reduce((n, a) => n + a.bytes, 0)).toBe(133175851568);
  expect(assets.every(a => a.key.startsWith(`aria-scenes/v0.2/${a.scene}/`) && !a.key.includes("?"))).toBe(true);
  expect(() => manifestAssets(manifest, "../outside")).toThrow();
  manifest.sequences.sunroom.video_main_rgb.filename = "../escape.mp4";
  expect(() => manifestAssets(manifest)).toThrow();
});

test("transient source socket failures retry only the failed object with bounded exponential backoff", async () => {
  const { asset, source } = fixture(), mock = storeFixture(asset), delays: number[] = [];
  let calls = 0;
  const retryingSource = (async (...args: Parameters<typeof fetch>) => {
    if (++calls < 4) throw new Error("The socket connection was closed unexpectedly.");
    return source(...args);
  }) as typeof fetch;
  const result = await mirrorAssetWithRetry(asset, mock.store, { partBytes: 8, fetch: retryingSource, sleep: async ms => { delays.push(ms); } });
  expect(result.status).toBe("uploaded"); expect(calls).toBe(4); expect(delays).toEqual([1000, 2000, 4000]);
  expect(mock.events.filter(event => event === "complete")).toHaveLength(1);
});

test("transient HTTP responses retry, while authorization and checksum failures stop immediately", async () => {
  const { asset, source } = fixture();
  for (const status of [429, 500, 503]) {
    const mock = storeFixture(asset); let calls = 0;
    await mirrorAssetWithRetry(asset, mock.store, { partBytes: 8, sleep: async () => {}, fetch: (async (...args: Parameters<typeof fetch>) => ++calls === 1 ? new Response(null, { status }) : source(...args)) as typeof fetch });
    expect(calls).toBe(2);
  }
  for (const status of [401, 403, 404]) {
    const mock = storeFixture(asset); let calls = 0;
    await expect(mirrorAssetWithRetry(asset, mock.store, { sleep: async () => {}, fetch: (async () => { calls++; return new Response(null, { status }); }) as typeof fetch })).rejects.toThrow(`HTTP ${status}`);
    expect(calls).toBe(1);
  }
  const bad = { ...asset, sha1: "0".repeat(40) }, mock = storeFixture(bad); let calls = 0;
  await expect(mirrorAssetWithRetry(bad, mock.store, { partBytes: 8, sleep: async () => {}, fetch: (async (...args: Parameters<typeof fetch>) => { calls++; return source(...args); }) as typeof fetch })).rejects.toThrow("SHA-1 mismatch");
  expect(calls).toBe(1); expect(mock.aborted).toBe(true);
  expect(transientTransferError(new Error("Conflicting remote object, not replaced"))).toBe(false);
  expect(transientTransferError({ code: "ECONNRESET" })).toBe(true);
});
