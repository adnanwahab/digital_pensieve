import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { boundedBody, catalogErrors, main, publicOrigin, verifyPublicAsset, verifyPublicAssets, verifyPublicPreview, verifyPublicPreviews, verifyViewer } from '../scripts/verify-aria-cloudflare.ts';
import { manifestAssets, type Asset } from '../scripts/mirror-aria-scenes.ts';
import { PREVIEW_PREFIX, previewAssets, type PreviewAsset } from '../scripts/mirror-aria-previews.ts';

const origin = 'https://braindance-data.adnanwahab.com', viewer = 'https://digital-pensieve.fly.dev';
function asset(kind = 'video_main_rgb', scene = 'sunroom'): Asset {
  const suffix = kind === 'video_main_rgb' ? 'preview_rgb.mp4' : kind === 'main_vrs' ? 'main_recording.vrs' : 'mps_slam_points.zip';
  const filename = `AriaScenes_v0.2_${scene}_${suffix}`;
  return { scene, kind, filename, bytes: kind === 'video_main_rgb' ? 2 * 1024 * 1024 : 32, sha1: 'a'.repeat(40), sourceUrl: 'https://provider.invalid/source?token=secret', key: `aria-scenes/v0.2/${scene}/${filename}` };
}
function headHeaders(item: Asset) {
  return { 'Content-Length': String(item.bytes), 'Content-Type': item.filename.endsWith('.mp4') ? 'video/mp4' : item.filename.endsWith('.zip') ? 'application/zip' : 'application/octet-stream' };
}
function rangeHeaders(item: Asset) { return { 'Content-Length': '1024', 'Content-Range': `bytes 1048576-1049599/${item.bytes}`, 'Access-Control-Allow-Origin': viewer }; }
function goodFetch(items: Asset[], calls: any[] = []) {
  return async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const item = items.find(value => new URL(url).pathname === `/${value.key}`);
    if (!item) throw new Error('Unknown fixture path.');
    if (init?.method === 'HEAD') return new Response(null, { headers: headHeaders(item) });
    return new Response(new Uint8Array(1024), { status: 206, headers: rangeHeaders(item) });
  };
}
function untouchedBody() {
  const state = { reads: 0, canceled: 0 };
  const stream = new ReadableStream<Uint8Array>({ pull(controller) { state.reads++; controller.enqueue(new Uint8Array(2048)); }, cancel() { state.canceled++; } }, { highWaterMark: 0 });
  return { state, stream };
}

test('public base accepts only a clean HTTPS origin', () => {
  expect(publicOrigin(`${origin}/`)).toBe(origin);
  for (const invalid of ['http://example.com', 'https://user:password@example.com', `${origin}/prefix`, `${origin}/?token=secret`, `${origin}/#fragment`, 'not a URL']) {
    expect(() => publicOrigin(invalid)).toThrow();
  }
});

test('video verification uses HEAD and one unique-key first-request nonzero seek', async () => {
  const item = asset(), calls: any[] = [];
  const result = await verifyPublicAsset(item, { fetch: goodFetch([item], calls) });
  expect(result.ok).toBe(true);
  expect(result.rangeStatus).toBe(206);
  expect(result.rangeBytes).toBe(1024);
  expect(result.sha1MetadataChecked).toBe(false);
  expect(calls).toHaveLength(2);
  expect(calls[0].url).toBe(`${origin}/${item.key}`);
  const seekUrl = new URL(calls[1].url);
  expect(seekUrl.origin + seekUrl.pathname).toBe(`${origin}/${item.key}`);
  expect(seekUrl.searchParams.get('aria-cold-seek')).toMatch(/^[0-9a-f-]{36}$/);
  expect(result.coldSeek).toBe(true);
  expect(result.rangeOffset).toBe(1048576);
  expect(calls[0].init.method).toBe('HEAD');
  expect(calls[0].init.signal).toBeInstanceOf(AbortSignal);
  expect(calls[0].init.keepalive).toBe(false);
  expect(calls[0].init.headers['Accept-Encoding']).toBe('identity');
  expect(calls[1].init.headers.Range).toBe('bytes=1048576-1049599');
  expect(calls[1].init.headers.Origin).toBe(viewer);
  expect(calls[1].init.keepalive).toBe(false);
  expect(calls[1].init.headers['Accept-Encoding']).toBe('identity');
});

test('ZIP and VRS verification never reads an original body', async () => {
  for (const item of [asset('mps_slam_points'), asset('main_vrs')]) {
    const calls: any[] = [];
    const result = await verifyPublicAsset(item, { fetch: goodFetch([item], calls) });
    expect(result.ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].init.method).toBe('HEAD');
  }
});

test('HEAD status, size, type and exposed source metadata must match', async () => {
  const item = asset('mps_slam_points');
  const goodMetadata = { ...headHeaders(item), 'x-amz-meta-aria-sha1': item.sha1.toUpperCase(), 'x-amz-meta-aria-bytes': String(item.bytes) };
  expect((await verifyPublicAsset(item, { fetch: async () => new Response(null, { headers: goodMetadata }) })).ok).toBe(true);
  for (const [status, patch] of [[404, {}], [200, { 'Content-Length': '99' }], [200, { 'Content-Type': 'text/html' }],
    [200, { 'x-amz-meta-aria-sha1': 'b'.repeat(40) }], [200, { 'x-amz-meta-aria-bytes': '1' }]] as const) {
    const result = await verifyPublicAsset(item, { fetch: async () => new Response(null, { status, headers: { ...headHeaders(item), ...patch } }) });
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  }
});

test('a first complete response fails unread and cannot be hidden by a successful retry', async () => {
  const item = asset();
  const bodies: ReturnType<typeof untouchedBody>[] = [];
  let ranges = 0;
  const result = await verifyPublicAsset(item, { fetch: async (_url, init) => {
    if (init?.method === 'HEAD') return new Response(null, { headers: headHeaders(item) });
    ranges++;
    if (ranges > 1) return new Response(new Uint8Array(1024), { status: 206, headers: rangeHeaders(item) });
    const body = untouchedBody(); bodies.push(body);
    return new Response(body.stream, { status: 200, headers: { 'Content-Length': String(item.bytes) } });
  } });
  expect(result.ok).toBe(false);
  expect(result.rangeStatus).toBe(200);
  expect(ranges).toBe(1);
  expect(bodies).toHaveLength(1);
  expect(bodies.every(body => body.state.reads === 0 && body.state.canceled === 1)).toBe(true);
});

test('every verification uses a different cold key and smaller videos still seek beyond zero', async () => {
  const item = asset(), calls: any[] = [];
  await verifyPublicAsset(item, { fetch: goodFetch([item], calls) });
  await verifyPublicAsset(item, { fetch: goodFetch([item], calls) });
  const seeks = calls.filter(call => call.init.method === 'GET');
  expect(seeks).toHaveLength(2);
  expect(new URL(seeks[0].url).search).not.toBe(new URL(seeks[1].url).search);
  const small = { ...item, bytes: 4096 };
  const result = await verifyPublicAsset(small, { fetch: async (_url, init) => init?.method === 'HEAD'
    ? new Response(null, { headers: headHeaders(small) })
    : new Response(new Uint8Array(1024), { status: 206, headers: { ...rangeHeaders(small), 'Content-Range': 'bytes 3072-4095/4096' } }) });
  expect(result.ok).toBe(true);
  expect(result.rangeOffset).toBe(3072);
});

test('an oversized partial response is canceled before consuming the body and is not retried', async () => {
  const item = asset(), body = untouchedBody(); let ranges = 0;
  const result = await verifyPublicAsset(item, { fetch: async (_url, init) => {
    if (init?.method === 'HEAD') return new Response(null, { headers: headHeaders(item) });
    ranges++;
    return new Response(body.stream, { status: 206, headers: { ...rangeHeaders(item), 'Content-Length': String(item.bytes) } });
  } });
  expect(result.ok).toBe(false);
  expect(ranges).toBe(1);
  expect(body.state.reads).toBe(0);
  expect(body.state.canceled).toBe(1);
});

test('invalid range headers and CORS are rejected before reading a body', async () => {
  const item = asset();
  for (const patch of [{ 'Content-Range': 'bytes 1-1024/4096' }, { 'Access-Control-Allow-Origin': '*' }, { 'Content-Length': '1023' }]) {
    const body = untouchedBody();
    const result = await verifyPublicAsset(item, { fetch: async (_url, init) => init?.method === 'HEAD'
      ? new Response(null, { headers: headHeaders(item) })
      : new Response(body.stream, { status: 206, headers: { ...rangeHeaders(item), ...patch } }) });
    expect(result.ok).toBe(false);
    expect(body.state.reads).toBe(0);
    expect(body.state.canceled).toBe(1);
  }
});

test('truncated or oversized partial bodies fail even when headers claim 1024 bytes', async () => {
  const item = asset();
  for (const size of [1000, 2048]) {
    const result = await verifyPublicAsset(item, { fetch: async (_url, init) => init?.method === 'HEAD'
      ? new Response(null, { headers: headHeaders(item) })
      : new Response(new Uint8Array(size), { status: 206, headers: rangeHeaders(item) }) });
    expect(result.ok).toBe(false);
  }
  const body = untouchedBody();
  await expect(boundedBody(new Response(body.stream, { headers: { 'Content-Length': '9999999999' } }), 1024)).rejects.toThrow('limit');
  expect(body.state.reads).toBe(0);
});

test('fetch errors do not expose signed source URLs or provider tokens', async () => {
  const item = asset();
  const result = await verifyPublicAsset(item, { fetch: async () => { throw new Error(`Failed ${item.sourceUrl}`); } });
  expect(result.ok).toBe(false);
  expect(JSON.stringify(result)).not.toContain('token=secret');
  expect(JSON.stringify(result)).not.toContain('https:');
});

test('the HEAD pool stays within concurrency four and preserves source order', async () => {
  const items = Array.from({ length: 12 }, (_, index) => asset('mps_slam_points', `scene${index}`));
  let active = 0, peak = 0;
  const results = await verifyPublicAssets(items, { fetch: async (url, init) => {
    active++; peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, 2));
    const item = items.find(value => url.endsWith(value.key))!;
    expect(init?.method).toBe('HEAD');
    active--;
    return new Response(null, { headers: headHeaders(item) });
  } });
  expect(peak).toBe(4);
  expect(results.every(result => result.ok)).toBe(true);
  expect(results.map(result => result.filename)).toEqual(items.map(item => item.filename));
});

function catalogFor(items: Asset[]) {
  const scenes: any[] = [], byKind: Record<string, number> = {};
  for (const item of items) {
    let scene = scenes.find(scene => scene.id === item.scene);
    if (!scene) { scene = { id: item.scene, assets: {} }; scenes.push(scene); }
    scene.assets[item.kind] = { filename: item.filename, bytes: item.bytes, sha1: item.sha1, url: `${origin}/${item.key}` };
    byKind[item.kind] = (byKind[item.kind] || 0) + item.bytes;
  }
  const bytes = items.reduce((sum, item) => sum + item.bytes, 0);
  return { dataset: 'AriaScenes', release: 'v0.2', scenes, totals: { bytes, byKind }, storage: { provider: 'Cloudflare R2', prefix: 'aria-scenes/v0.2', objectCount: items.length, bytes } };
}

test('viewer catalog must map every source URL and report matching Cloudflare counts', () => {
  const items = [asset(), asset('mps_slam_points'), asset('main_vrs', 'garden')], catalog = catalogFor(items);
  expect(catalogErrors(catalog, items, origin)).toEqual([]);
  const wrongUrl = structuredClone(catalog); wrongUrl.scenes[0].assets.video_main_rgb.url = items[0].sourceUrl;
  expect(catalogErrors(wrongUrl, items, origin).join()).toContain(items[0].filename);
  const wrongCount = structuredClone(catalog); wrongCount.storage.objectCount = 84;
  expect(catalogErrors(wrongCount, items, origin).join()).toContain('storage counts');
  const wrongHash = structuredClone(catalog); wrongHash.scenes[0].assets.video_main_rgb.sha1 = 'b'.repeat(40);
  expect(catalogErrors(wrongHash, items, origin).join()).toContain('metadata differs');
});

test('viewer checks read a bounded catalog and require all frontend routes to return 200', async () => {
  const items = [asset(), asset('mps_slam_points')], catalog = catalogFor(items), calls: any[] = [];
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return url.endsWith('/catalog.json') ? Response.json(catalog) : new Response(null);
  };
  expect((await verifyViewer(viewer, items, { fetch: fetcher })).ok).toBe(true);
  expect(calls.filter(call => call.init?.method === 'HEAD')).toHaveLength(6);
  const bad = await verifyViewer(viewer, items, { fetch: async (url, init) => url.endsWith('/catalog.json')
    ? Response.json(catalog) : new Response(null, { status: url.endsWith('/aria-scenes.js') ? 404 : 200 }) });
  expect(bad.ok).toBe(false);
  expect(bad.errors.join()).toContain('aria-scenes.js');
});

function prepared(filename = 'points.bin', scene = 'sunroom') {
  const body = filename.endsWith('.json') ? new TextEncoder().encode('{"samples":[[0,1,2,3]]}') : new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const item: PreviewAsset = { scene, kind: `prepared_${filename}`, filename, bytes: body.byteLength, sha1: createHash('sha1').update(body).digest('hex'),
    sourceUrl: 'https://local-aria-previews.invalid/source', key: `${PREVIEW_PREFIX}/${scene}/${filename}`, relativePath: `${scene}/${filename}`, localPath: '/unused-fixture' };
  const headers = { 'Content-Type': filename.endsWith('.json') ? 'application/json; charset=utf-8' : 'application/octet-stream', 'Content-Length': String(body.byteLength), 'Access-Control-Allow-Origin': viewer };
  return { item, body, headers };
}

test('prepared point and JSON bodies are fetched with production Origin and verified against their complete SHA-1', async () => {
  const fixtures = [prepared(), prepared('trajectory.json'), prepared('preview.json')], calls: any[] = [];
  const results = await verifyPublicPreviews(fixtures.map(fixture => fixture.item), { fetch: async (url, init) => {
    calls.push({ url, init });
    const fixture = fixtures.find(fixture => url.endsWith(fixture.item.key))!;
    return new Response(fixture.body, { headers: fixture.headers });
  } });
  expect(results.every(result => result.ok)).toBe(true);
  expect(results.map(result => result.actualSha1)).toEqual(fixtures.map(fixture => fixture.item.sha1));
  expect(calls.every(call => call.init.method === 'GET' && call.init.headers.Origin === viewer && call.init.keepalive === false)).toBe(true);
  expect(results.find(result => result.filename === 'trajectory.json')?.contentType).toBe('application/json');
});

test('prepared artifacts reject missing files, wrong JSON MIME and wrong CORS before reading bodies', async () => {
  const { item, headers } = prepared('trajectory.json');
  for (const [status, patch] of [[404, {}], [200, { 'Content-Type': 'application/octet-stream' }], [200, { 'Access-Control-Allow-Origin': 'https://unrelated.example.test' }]] as const) {
    const body = untouchedBody();
    const result = await verifyPublicPreview(item, { fetch: async () => new Response(body.stream, { status, headers: { ...headers, ...patch } }) });
    expect(result.ok).toBe(false); expect(body.state.reads).toBe(0); expect(body.state.canceled).toBe(1);
  }
});

test('prepared corrupt, truncated and oversized bodies cannot pass size and SHA-1 verification', async () => {
  const { item, body, headers } = prepared();
  const corrupt = new Uint8Array(body); corrupt[0] ^= 255;
  const checksum = await verifyPublicPreview(item, { fetch: async () => new Response(corrupt, { headers }) });
  expect(checksum.ok).toBe(false); expect(checksum.errors.join()).toContain('SHA-1');
  const truncated = await verifyPublicPreview(item, { fetch: async () => new Response(body.subarray(1), { headers }) });
  expect(truncated.ok).toBe(false); expect(truncated.errors.join()).toContain('byte count');
  const oversized = untouchedBody();
  const declared = await verifyPublicPreview(item, { fetch: async () => new Response(oversized.stream, { headers: { ...headers, 'Content-Length': String(item.bytes + 1) } }) });
  expect(declared.ok).toBe(false); expect(oversized.state.reads).toBe(0); expect(oversized.state.canceled).toBe(1);
  const streamed = untouchedBody(), chunkedHeaders = { ...headers }; delete (chunkedHeaders as any)['Content-Length'];
  const chunked = await verifyPublicPreview(item, { fetch: async () => new Response(streamed.stream, { headers: chunkedHeaders }) });
  expect(chunked.ok).toBe(false); expect(chunked.errors.join()).toContain('limit'); expect(streamed.state.canceled).toBe(1);
});

test('enabled preview checks require catalog URLs and preview storage totals to match Cloudflare', async () => {
  const originals = [asset(), asset('mps_slam_points')], fixtures = [prepared(), prepared('trajectory.json'), prepared('preview.json')];
  const previews = fixtures.map(fixture => fixture.item), catalog: any = catalogFor(originals);
  catalog.scenes[0].preview = { points: `${origin}/${previews[0].key}`, trajectory: `${origin}/${previews[1].key}` };
  Object.assign(catalog.storage, { previewObjectCount: 3, previewByteCount: previews.reduce((sum, asset) => sum + asset.bytes, 0), previewPrefix: PREVIEW_PREFIX });
  expect(catalogErrors(catalog, originals, origin, previews)).toEqual([]);
  const result = await verifyViewer(viewer, originals, { previews, fetch: async url => url.endsWith('/catalog.json') ? Response.json(catalog) : new Response(null) });
  expect(result.ok).toBe(true); expect(result.previewObjectCount).toBe(3);
  const local = structuredClone(catalog); local.scenes[0].preview.points = './data/sunroom/points.bin';
  expect(catalogErrors(local, originals, origin, previews).join()).toContain('prepared preview URL');
  const wrongCount = structuredClone(catalog); wrongCount.storage.previewObjectCount--;
  expect(catalogErrors(wrongCount, originals, origin, previews).join()).toContain('preview storage counts');
});

test('CLI receipts cannot mark a full source run complete when a prepared artifact fails', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'aria-public-verification-'));
  const originalFetch = globalThis.fetch, originalLog = console.log;
  try {
    const catalog = await Bun.file(new URL('../public/braindance/data/catalog.json', import.meta.url)).json();
    const manifest = { sequence_config: { dataset_name: 'AriaScenes', release: 'v0.2' }, sequences: Object.fromEntries(catalog.scenes.map((scene: any) => [scene.id,
      Object.fromEntries(Object.entries(scene.assets).map(([kind, value]: any) => [kind, { filename: value.filename, file_size_bytes: value.bytes, sha1sum: value.sha1, download_url: value.sourceUrl || value.url }]))])) };
    const sources = manifestAssets(manifest), previews = await previewAssets(manifest);
    const manifestPath = join(directory, 'manifest.json'), receiptPath = join(directory, 'receipt.json');
    await writeFile(manifestPath, JSON.stringify(manifest));
    globalThis.fetch = (async (input, init) => {
      const path = new URL(String(input)).pathname.slice(1), source = sources.find(asset => asset.key === path);
      if (source) {
        if (init?.method === 'HEAD') return new Response(null, { headers: headHeaders(source) });
        const range = (init?.headers as any).Range as string;
        return new Response(new Uint8Array(1024), { status: 206, headers: { 'Content-Type': 'video/mp4', 'Content-Length': '1024', 'Content-Range': `${range.replace('=', ' ')}/${source.bytes}`, 'Access-Control-Allow-Origin': viewer } });
      }
      const preview = previews.find(asset => asset.key === path)!;
      if (preview.key === previews[0].key) return new Response(null, { status: 404 });
      return new Response(Bun.file(preview.localPath), { headers: { 'Content-Type': preview.filename.endsWith('.json') ? 'application/json' : 'application/octet-stream', 'Content-Length': String(preview.bytes), 'Access-Control-Allow-Origin': viewer } });
    }) as typeof fetch;
    console.log = () => {};
    await expect(main(['--manifest', manifestPath, '--verify-previews', '--receipt', receiptPath])).rejects.toThrow('verification failed');
    const receipt = JSON.parse(await readFile(receiptPath, 'utf8'));
    expect(receipt.passedFiles).toBe(84); expect(receipt.complete).toBe(false);
    expect(receipt.preparedPreviews.expectedFiles).toBe(36); expect(receipt.preparedPreviews.passedFiles).toBe(35);
  } finally { globalThis.fetch = originalFetch; console.log = originalLog; await rm(directory, { recursive: true, force: true }); }
});
