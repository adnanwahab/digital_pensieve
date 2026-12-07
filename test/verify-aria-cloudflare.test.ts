import { expect, test } from 'bun:test';
import { boundedBody, catalogErrors, publicOrigin, verifyPublicAsset, verifyPublicAssets, verifyViewer } from '../scripts/verify-aria-cloudflare.ts';
import type { Asset } from '../scripts/mirror-aria-scenes.ts';

const origin = 'https://braindance-data.adnanwahab.com', viewer = 'https://digital-pensieve.fly.dev';
function asset(kind = 'video_main_rgb', scene = 'sunroom'): Asset {
  const suffix = kind === 'video_main_rgb' ? 'preview_rgb.mp4' : kind === 'main_vrs' ? 'main_recording.vrs' : 'mps_slam_points.zip';
  const filename = `AriaScenes_v0.2_${scene}_${suffix}`;
  return { scene, kind, filename, bytes: kind === 'video_main_rgb' ? 4096 : 32, sha1: 'a'.repeat(40), sourceUrl: 'https://provider.invalid/source?token=secret', key: `aria-scenes/v0.2/${scene}/${filename}` };
}
function headHeaders(item: Asset) {
  return { 'Content-Length': String(item.bytes), 'Content-Type': item.filename.endsWith('.mp4') ? 'video/mp4' : item.filename.endsWith('.zip') ? 'application/zip' : 'application/octet-stream' };
}
function rangeHeaders(item: Asset) { return { 'Content-Length': '1024', 'Content-Range': `bytes 0-1023/${item.bytes}`, 'Access-Control-Allow-Origin': viewer }; }
function goodFetch(items: Asset[], calls: any[] = []) {
  return async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const item = items.find(value => url.endsWith(value.key));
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

test('video verification uses public HEAD and only a 1024-byte CORS range', async () => {
  const item = asset(), calls: any[] = [];
  const result = await verifyPublicAsset(item, { fetch: goodFetch([item], calls) });
  expect(result.ok).toBe(true);
  expect(result.rangeStatus).toBe(206);
  expect(result.rangeBytes).toBe(1024);
  expect(result.sha1MetadataChecked).toBe(false);
  expect(calls).toHaveLength(2);
  expect(calls.every(call => call.url === `${origin}/${item.key}` && !call.url.includes('provider'))).toBe(true);
  expect(calls[0].init.method).toBe('HEAD');
  expect(calls[0].init.signal).toBeInstanceOf(AbortSignal);
  expect(calls[1].init.headers.Range).toBe('bytes=0-1023');
  expect(calls[1].init.headers.Origin).toBe(viewer);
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

test('an ignored Range or huge range length is canceled before body consumption', async () => {
  const item = asset();
  for (const [status, length] of [[200, String(item.bytes)], [206, String(item.bytes)]]) {
    const body = untouchedBody();
    const result = await verifyPublicAsset(item, { fetch: async (_url, init) => init?.method === 'HEAD'
      ? new Response(null, { headers: headHeaders(item) })
      : new Response(body.stream, { status: status as number, headers: { ...rangeHeaders(item), 'Content-Length': length as string } }) });
    expect(result.ok).toBe(false);
    expect(body.state.reads).toBe(0);
    expect(body.state.canceled).toBe(1);
  }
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
