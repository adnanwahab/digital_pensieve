import { expect, test } from 'bun:test';
import { ALLOWED_KEYS, VIEWER_ORIGIN, byteRange, handleRequest, keyForPath } from '../cloudflare/aria-assets/worker';

const key = 'aria-scenes/v0.2/sunroom/AriaScenes_v0.2_sunroom_preview_rgb.mp4';
const uploaded = new Date('2026-12-07T18:00:00Z');
function fixture(options: { missing?: boolean; changed?: boolean; failure?: boolean; size?: number } = {}) {
  const data = new TextEncoder().encode('0123456789'), calls: any[] = [];
  const object = {
    size: options.size ?? data.length, etag: 'example-etag', httpEtag: '"example-etag"', uploaded,
    writeHttpMetadata(headers: Headers) { headers.set('Content-Type', 'application/octet-stream'); }
  };
  return {
    calls,
    env: { ARIA_ASSETS: {
      async head(name: string) { calls.push(['head', name]); if (options.failure) throw new Error('private storage detail'); return options.missing ? null : object; },
      async get(name: string, settings: any) {
        calls.push(['get', name, settings]);
        if (options.changed) return object;
        const range = settings.range;
        const bytes = range ? data.slice(range.offset, range.offset + range.length) : data;
        return { ...object, body: new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(bytes); controller.close(); } }) };
      }
    } }
  };
}
function request(headers: Record<string, string> = {}, method = 'GET', path = key) {
  return new Request(`https://assets.example/${path}`, { method, headers });
}

test('delivery allowlist matches all 84 supplied original filenames and excludes other keys', async () => {
  const catalog = await Bun.file(new URL('../public/braindance/data/catalog.json', import.meta.url)).json();
  const expected = catalog.scenes.flatMap((scene: any) => Object.values(scene.assets).map((asset: any) => `aria-scenes/v0.2/${scene.id}/${asset.filename}`));
  expect([...ALLOWED_KEYS].sort()).toEqual(expected.sort());
  expect(ALLOWED_KEYS.size).toBe(84);
  expect(keyForPath(`/${key}`)).toBe(key);
  for (const path of ['/', '/aria-scenes/v0.2/', '/secret.txt', `/${key}/extra`, `/${key.replace('sunroom/', '%73unroom/')}`]) {
    expect(keyForPath(path)).toBeNull();
  }
});

test('GET streams the stored body with video metadata and viewer CORS', async () => {
  const f = fixture();
  const response = await handleRequest(request({ Origin: VIEWER_ORIGIN }), f.env);
  expect(response.status).toBe(200);
  expect(response.body).toBeInstanceOf(ReadableStream);
  expect(await response.text()).toBe('0123456789');
  expect(response.headers.get('content-type')).toBe('video/mp4');
  expect(response.headers.get('content-length')).toBe('10');
  expect(response.headers.get('accept-ranges')).toBe('bytes');
  expect(response.headers.get('etag')).toBe('"example-etag"');
  expect(response.headers.get('access-control-allow-origin')).toBe(VIEWER_ORIGIN);
  expect(response.headers.get('access-control-expose-headers')).toContain('Content-Range');
  expect(f.calls[1][2].onlyIf).toEqual({ etagMatches: 'example-etag' });
});

test('bounded, open-ended, suffix and clipped ranges return the requested bytes', async () => {
  for (const [value, body, contentRange] of [
    ['bytes=2-4', '234', 'bytes 2-4/10'],
    ['bytes=7-', '789', 'bytes 7-9/10'],
    ['bytes=-2', '89', 'bytes 8-9/10'],
    ['bytes=8-99', '89', 'bytes 8-9/10'],
    ['bytes=-99', '0123456789', 'bytes 0-9/10']
  ]) {
    const f = fixture(), response = await handleRequest(request({ Range: value }), f.env);
    expect(response.status).toBe(206);
    expect(response.headers.get('content-range')).toBe(contentRange);
    expect(response.headers.get('content-length')).toBe(String(body.length));
    expect(await response.text()).toBe(body);
  }
  expect(byteRange('bytes=18190000000-', 18190000001)).toEqual({ offset: 18190000000, length: 1 });
});

test('unsupported and unsatisfiable ranges return 416 without reading an object body', async () => {
  for (const range of ['bytes=10-', 'bytes=4-2', 'bytes=-0', 'bytes=0-1,4-5', 'items=1-2', 'bytes=-', 'bytes=9007199254740992-']) {
    const f = fixture(), response = await handleRequest(request({ Range: range }), f.env);
    expect(response.status).toBe(416);
    expect(response.headers.get('content-range')).toBe('bytes */10');
    expect(f.calls.map(call => call[0])).toEqual(['head']);
  }
});

test('HEAD of a multi-GB recording never reads its body and ignores Range', async () => {
  const f = fixture({ size: 18_190_000_001 });
  const response = await handleRequest(request({ Range: 'bytes=0-1' }, 'HEAD'), f.env);
  expect(response.status).toBe(200);
  expect(response.headers.get('content-length')).toBe('18190000001');
  expect(await response.text()).toBe('');
  expect(f.calls.map(call => call[0])).toEqual(['head']);
});

test('ETag and modification preconditions return 304 without downloading data', async () => {
  for (const headers of [
    { 'If-None-Match': 'W/"example-etag"' },
    { 'If-None-Match': '"different", "example-etag"' },
    { 'If-None-Match': '*' },
    { 'If-Modified-Since': uploaded.toUTCString() }
  ]) {
    const f = fixture(), response = await handleRequest(request(headers), f.env);
    expect(response.status).toBe(304);
    expect(await response.text()).toBe('');
    expect(response.headers.get('content-length')).toBeNull();
    expect(f.calls.map(call => call[0])).toEqual(['head']);
  }
  const f = fixture();
  const response = await handleRequest(request({ 'If-None-Match': '"different"', 'If-Modified-Since': uploaded.toUTCString() }), f.env);
  expect(response.status).toBe(200);
});

test('If-Range accepts matching strong ETags/dates and otherwise sends the full representation', async () => {
  for (const [ifRange, status] of [['"example-etag"', 206], [uploaded.toUTCString(), 206], ['W/"example-etag"', 200], ['"old"', 200], ['Sun, 06 Dec 2026 18:00:00 GMT', 200]]) {
    const f = fixture(), response = await handleRequest(request({ Range: 'bytes=2-4', 'If-Range': ifRange }), f.env);
    expect(response.status).toBe(status);
    expect(await response.text()).toBe(status === 206 ? '234' : '0123456789');
  }
});

test('the only preflight is a viewer GET/HEAD with supported read headers', async () => {
  const f = fixture();
  const response = await handleRequest(request({ Origin: VIEWER_ORIGIN, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'range, if-none-match' }, 'OPTIONS'), f.env);
  expect(response.status).toBe(204);
  expect(response.headers.get('access-control-allow-methods')).toBe('GET, HEAD');
  expect(f.calls).toHaveLength(0);
  for (const headers of [
    { Origin: 'https://other.example', 'Access-Control-Request-Method': 'GET' },
    { Origin: VIEWER_ORIGIN, 'Access-Control-Request-Method': 'PUT' },
    { Origin: VIEWER_ORIGIN, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' }
  ]) expect((await handleRequest(request(headers, 'OPTIONS'), f.env)).status).toBe(403);
});

test('unknown paths, writes, foreign origins and storage failures do not expose private detail', async () => {
  const f = fixture();
  expect((await handleRequest(request({}, 'GET', 'other-bucket/key'), f.env)).status).toBe(404);
  expect((await handleRequest(request({}, 'DELETE'), f.env)).status).toBe(405);
  expect((await handleRequest(request({ Origin: 'https://other.example' }), f.env)).status).toBe(403);
  expect(f.calls).toHaveLength(0);
  expect((await handleRequest(request(), fixture({ missing: true }).env)).status).toBe(404);
  const error = await handleRequest(request(), fixture({ failure: true }).env);
  expect(error.status).toBe(502);
  expect(await error.text()).not.toContain('private storage detail');
  expect((await handleRequest(request(), fixture({ changed: true }).env)).status).toBe(503);
});
