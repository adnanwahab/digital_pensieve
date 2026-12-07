/** Read-only delivery of the original AriaScenes v0.2 objects stored in R2. */
export const VIEWER_ORIGIN = 'https://digital-pensieve.fly.dev';
export const OBJECT_PREFIX = 'aria-scenes/v0.2';
const SCENES = ['sunroom', 'microkitchen', 'bike_shop', 'livingroom', 'multifloor', 'plant_hallway',
  'steakhouse_patio', 'open_hallway', 'restaurant_patio', 'library', 'pop_up_shop', 'garden'];
const SUFFIXES = ['preview_rgb.mp4', 'mps_slam_trajectories.zip', 'mps_slam_calibration.zip',
  'mps_slam_points.zip', 'mps_slam_summary.zip', 'mps_artifacts.zip', 'main_recording.vrs'];
export const ALLOWED_KEYS = new Set(SCENES.flatMap(scene => SUFFIXES.map(suffix =>
  `${OBJECT_PREFIX}/${scene}/AriaScenes_v0.2_${scene}_${suffix}`)));

type StoredObject = {
  size: number; etag: string; httpEtag: string; uploaded: Date;
  writeHttpMetadata(headers: Headers): void;
};
type StoredBody = StoredObject & { body: ReadableStream<Uint8Array> };
type ReadOptions = { onlyIf: { etagMatches: string }; range?: { offset: number; length: number } };
export type Env = { ARIA_ASSETS: {
  head(key: string): Promise<StoredObject | null>;
  get(key: string, options: ReadOptions): Promise<StoredBody | StoredObject | null>;
} };

export function keyForPath(pathname: string): string | null {
  // No alternate encodings, directory listings, arbitrary keys or upstream URLs.
  if (!pathname.startsWith('/') || pathname.includes('%') || pathname.includes('\\')) return null;
  const key = pathname.slice(1);
  return ALLOWED_KEYS.has(key) ? key : null;
}

export function byteRange(value: string, size: number): { offset: number; length: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(size) || size <= 0) return null;
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return null;
    const length = Math.min(suffix, size);
    return { offset: size - length, length };
  }
  const start = Number(match[1]), requestedEnd = match[2] ? Number(match[2]) : size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(requestedEnd) || start >= size || requestedEnd < start) return null;
  const end = Math.min(requestedEnd, size - 1);
  return { offset: start, length: end - start + 1 };
}

function matchesEtag(value: string, etag: string) {
  return value.split(',').some(part => {
    const candidate = part.trim();
    return candidate === '*' || candidate.replace(/^W\//, '') === etag;
  });
}
function ifRangeMatches(value: string, object: StoredObject) {
  if (value.startsWith('"') || value.startsWith('W/')) return value === object.httpEtag;
  const date = Date.parse(value);
  return Number.isFinite(date) && Math.floor(object.uploaded.getTime() / 1000) <= Math.floor(date / 1000);
}
function corsHeaders(request: Request) {
  const headers = new Headers({ Vary: 'Origin', 'X-Content-Type-Options': 'nosniff' });
  if (request.headers.get('Origin') === VIEWER_ORIGIN) {
    headers.set('Access-Control-Allow-Origin', VIEWER_ORIGIN);
    headers.set('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Range, ETag, Content-Length, Last-Modified');
  }
  return headers;
}
function errorResponse(request: Request, status: number, text: string, extra?: Record<string, string>) {
  const headers = corsHeaders(request);
  headers.set('Content-Type', 'text/plain; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  for (const [name, value] of Object.entries(extra || {})) headers.set(name, value);
  return new Response(request.method === 'HEAD' ? null : text, { status, headers });
}
function objectHeaders(request: Request, object: StoredObject, key: string) {
  const headers = corsHeaders(request);
  object.writeHttpMetadata(headers);
  const filename = key.split('/').at(-1)!;
  headers.set('Content-Type', filename.endsWith('.mp4') ? 'video/mp4' : filename.endsWith('.zip') ? 'application/zip' : 'application/octet-stream');
  headers.set('Content-Disposition', `${filename.endsWith('.mp4') ? 'inline' : 'attachment'}; filename="${filename}"`);
  headers.set('ETag', object.httpEtag);
  headers.set('Last-Modified', object.uploaded.toUTCString());
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('Content-Length', String(object.size));
  return headers;
}

export async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url), key = keyForPath(url.pathname);
  if (!key) return errorResponse(request, 404, 'Object not found.');
  const origin = request.headers.get('Origin');
  if (origin && origin !== VIEWER_ORIGIN) return errorResponse(request, 403, 'Origin not allowed.');
  if (request.method === 'OPTIONS') {
    const method = request.headers.get('Access-Control-Request-Method');
    const requestedHeaders = (request.headers.get('Access-Control-Request-Headers') || '').split(',').map(h => h.trim().toLowerCase()).filter(Boolean);
    if (origin !== VIEWER_ORIGIN || !['GET', 'HEAD'].includes(method || '') ||
        requestedHeaders.some(h => !['range', 'if-none-match', 'if-modified-since', 'if-range'].includes(h))) {
      return errorResponse(request, 403, 'Preflight not allowed.');
    }
    const headers = corsHeaders(request);
    headers.set('Access-Control-Allow-Methods', 'GET, HEAD');
    headers.set('Access-Control-Allow-Headers', 'Range, If-None-Match, If-Modified-Since, If-Range');
    headers.set('Access-Control-Max-Age', '86400');
    headers.set('Vary', 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers');
    return new Response(null, { status: 204, headers });
  }
  if (!['GET', 'HEAD'].includes(request.method)) return errorResponse(request, 405, 'Method not allowed.', { Allow: 'GET, HEAD, OPTIONS' });
  try {
    const object = await env.ARIA_ASSETS.head(key);
    if (!object) return errorResponse(request, 404, 'Object not found.');
    const headers = objectHeaders(request, object, key);
    const noneMatch = request.headers.get('If-None-Match');
    const modifiedSince = request.headers.get('If-Modified-Since');
    const since = modifiedSince === null ? NaN : Date.parse(modifiedSince);
    if ((noneMatch !== null && matchesEtag(noneMatch, object.httpEtag)) ||
        (noneMatch === null && Number.isFinite(since) && Math.floor(object.uploaded.getTime() / 1000) <= Math.floor(since / 1000))) {
      headers.delete('Content-Length');
      return new Response(null, { status: 304, headers });
    }
    // HTTP Range applies to GET. HEAD reports the complete representation.
    if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
    let range: ReturnType<typeof byteRange> = null;
    const rangeHeader = request.headers.get('Range'), ifRange = request.headers.get('If-Range');
    if (rangeHeader && (!ifRange || ifRangeMatches(ifRange, object))) {
      range = byteRange(rangeHeader, object.size);
      if (!range) return errorResponse(request, 416, 'A single satisfiable byte range is required.', {
        'Content-Range': `bytes */${object.size}`, 'Accept-Ranges': 'bytes', ETag: object.httpEtag
      });
      headers.set('Content-Range', `bytes ${range.offset}-${range.offset + range.length - 1}/${object.size}`);
      headers.set('Content-Length', String(range.length));
    }
    const result = await env.ARIA_ASSETS.get(key, { onlyIf: { etagMatches: object.etag }, ...(range ? { range } : {}) });
    if (!result) return errorResponse(request, 404, 'Object not found.');
    // If another writer replaced this key between head/get, do not send a body
    // with stale size/range/ETag headers. The mirror normally treats keys immutable.
    if (!('body' in result)) return errorResponse(request, 503, 'Object changed; retry the request.', { 'Retry-After': '0' });
    return new Response(result.body, { status: range ? 206 : 200, headers });
  } catch {
    return errorResponse(request, 502, 'Object storage is temporarily unavailable.');
  }
}

export default { fetch: handleRequest };
