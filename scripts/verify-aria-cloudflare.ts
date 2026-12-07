#!/usr/bin/env bun
/** Verify public R2 delivery without downloading the original dataset again. */
import { chmod, mkdir, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { manifestAssets, sanitizeError, type Asset } from './mirror-aria-scenes.ts';

export const DEFAULT_BASE_URL = 'https://braindance-data.adnanwahab.com';
export const VIEWER_ORIGIN = 'https://digital-pensieve.fly.dev';
const RANGE_BYTES = 1024;
type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
export type Options = { baseUrl?: string; timeoutMs?: number; concurrency?: number; fetch?: Fetcher; signal?: AbortSignal };
export type AssetCheck = { filename: string; scene: string; kind: string; expectedBytes: number; ok: boolean; errors: string[];
  headStatus?: number; actualBytes?: number | null; sha1MetadataChecked?: boolean; rangeStatus?: number; rangeBytes?: number };

export function publicOrigin(value: string): string {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error('The public base must be a valid HTTPS origin.'); }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('The public base must be an HTTPS origin without credentials, path, query or fragment.');
  }
  return url.origin;
}
function assetUrl(origin: string, asset: Asset) { return `${origin}/${asset.key.split('/').map(encodeURIComponent).join('/')}`; }
function mime(filename: string) { return filename.endsWith('.mp4') ? 'video/mp4' : filename.endsWith('.zip') ? 'application/zip' : 'application/octet-stream'; }
function mediaType(response: Response) { return (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(); }
function requestSignal(options: Options) {
  const timeout = options.timeoutMs ?? 30_000;
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 120_000) throw new Error('HTTP timeout must be from 1 through 120000 milliseconds.');
  return options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout);
}
async function cancel(response: Response | undefined) { await response?.body?.cancel().catch(() => {}); }
function fetchError(error: unknown) { return error instanceof Error && /timeout|abort/i.test(error.name) ? 'HTTP request timed out or was canceled.' : 'HTTP request failed.'; }

/** Bounded body reads also reject unexpectedly chunked/oversized responses. */
export async function boundedBody(response: Response, limit: number): Promise<Uint8Array> {
  const declared = response.headers.get('content-length');
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > limit)) {
    await cancel(response); throw new Error('Response body exceeds the verification limit.');
  }
  if (!response.body) throw new Error('Response body is missing.');
  const reader = response.body.getReader(), chunks: Uint8Array[] = []; let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) throw new Error('Response body exceeds the verification limit.');
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  const bytes = new Uint8Array(length); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

export async function verifyPublicAsset(asset: Asset, options: Options = {}): Promise<AssetCheck> {
  const origin = publicOrigin(options.baseUrl || DEFAULT_BASE_URL), fetcher = options.fetch || fetch;
  const result: AssetCheck = { filename: asset.filename, scene: asset.scene, kind: asset.kind, expectedBytes: asset.bytes, ok: false, errors: [] };
  let response: Response | undefined;
  try {
    response = await fetcher(assetUrl(origin, asset), { method: 'HEAD', headers: { Origin: VIEWER_ORIGIN, 'Accept-Encoding': 'identity' }, signal: requestSignal(options) });
    result.headStatus = response.status;
    const length = response.headers.get('content-length');
    result.actualBytes = length !== null && /^\d+$/.test(length) ? Number(length) : null;
    if (response.status !== 200) result.errors.push(`HEAD returned HTTP ${response.status}.`);
    if (result.actualBytes !== asset.bytes) result.errors.push('HEAD Content-Length differs from the manifest.');
    if (mediaType(response) !== mime(asset.filename)) result.errors.push('HEAD Content-Type differs from the expected asset format.');
    const sha1 = response.headers.get('x-amz-meta-aria-sha1');
    result.sha1MetadataChecked = sha1 !== null;
    if (sha1 !== null && sha1.toLowerCase() !== asset.sha1) result.errors.push('Exposed source SHA-1 metadata differs from the manifest.');
    const metadataBytes = response.headers.get('x-amz-meta-aria-bytes');
    if (metadataBytes !== null && metadataBytes !== String(asset.bytes)) result.errors.push('Exposed byte-count metadata differs from the manifest.');
  } catch (error) { result.errors.push(fetchError(error)); }
  finally { await cancel(response); }
  if (result.errors.length || !asset.filename.endsWith('.mp4')) { result.ok = !result.errors.length; return result; }
  if (asset.bytes < RANGE_BYTES) { result.errors.push('The video is smaller than the expected verification range.'); return result; }
  response = undefined;
  try {
    response = await fetcher(assetUrl(origin, asset), { method: 'GET', headers: { Origin: VIEWER_ORIGIN, Range: `bytes=0-${RANGE_BYTES - 1}`, 'Accept-Encoding': 'identity' }, signal: requestSignal(options) });
    result.rangeStatus = response.status;
    // Validate headers before consuming any body. A server ignoring Range must
    // never cause the verification tool to download the whole original video.
    if (response.status !== 206) throw new Error('Video range request did not return HTTP 206.');
    if (response.headers.get('content-length') !== String(RANGE_BYTES)) throw new Error('Video range Content-Length must be exactly 1024 bytes.');
    if (response.headers.get('content-range') !== `bytes 0-${RANGE_BYTES - 1}/${asset.bytes}`) throw new Error('Video Content-Range differs from the requested source range.');
    if (response.headers.get('access-control-allow-origin') !== VIEWER_ORIGIN) throw new Error('Video range response does not allow the production viewer origin.');
    const bytes = await boundedBody(response, RANGE_BYTES);
    result.rangeBytes = bytes.byteLength;
    if (bytes.byteLength !== RANGE_BYTES) throw new Error('Video range body must contain exactly 1024 bytes.');
  } catch (error) {
    result.errors.push(error instanceof Error && /^(Video|Response)/.test(error.message) ? error.message : fetchError(error));
  } finally { await cancel(response); }
  result.ok = !result.errors.length;
  return result;
}

export async function verifyPublicAssets(assets: Asset[], options: Options = {}): Promise<AssetCheck[]> {
  const concurrency = options.concurrency ?? 4;
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 8) throw new Error('Concurrency must be from 1 through 8.');
  const results: AssetCheck[] = new Array(assets.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, assets.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= assets.length) return;
      results[index] = await verifyPublicAsset(assets[index], options);
    }
  }));
  return results;
}

export function catalogErrors(catalog: any, assets: Asset[], baseUrl: string): string[] {
  const origin = publicOrigin(baseUrl), errors: string[] = [];
  const totalBytes = assets.reduce((sum, asset) => sum + asset.bytes, 0), byKind: Record<string, number> = {};
  for (const asset of assets) byKind[asset.kind] = (byKind[asset.kind] || 0) + asset.bytes;
  const scenes = new Map<string, any>();
  if (catalog?.dataset !== 'AriaScenes' || catalog.release !== 'v0.2' || !Array.isArray(catalog.scenes)) return ['Viewer catalog is not AriaScenes v0.2.'];
  for (const scene of catalog.scenes) {
    if (!scene || typeof scene.id !== 'string' || scenes.has(scene.id)) return ['Viewer catalog contains an invalid or duplicate scene.'];
    scenes.set(scene.id, scene);
  }
  if (scenes.size !== new Set(assets.map(asset => asset.scene)).size) errors.push('Viewer catalog scene count differs from the manifest.');
  let objectCount = 0;
  for (const scene of scenes.values()) objectCount += scene.assets && typeof scene.assets === 'object' ? Object.keys(scene.assets).length : 0;
  if (objectCount !== assets.length) errors.push('Viewer catalog asset count differs from the manifest.');
  for (const asset of assets) {
    const actual = scenes.get(asset.scene)?.assets?.[asset.kind];
    if (!actual || actual.filename !== asset.filename || actual.bytes !== asset.bytes || actual.sha1 !== asset.sha1) errors.push(`Viewer source metadata differs for ${asset.filename}.`);
    else if (actual.url !== assetUrl(origin, asset)) errors.push(`Viewer asset URL is not mapped to Cloudflare for ${asset.filename}.`);
  }
  if (catalog.totals?.bytes !== totalBytes || Object.keys(catalog.totals?.byKind || {}).length !== Object.keys(byKind).length ||
      Object.entries(byKind).some(([kind, bytes]) => catalog.totals?.byKind?.[kind] !== bytes)) errors.push('Viewer catalog source totals differ from the manifest.');
  if (catalog.storage?.provider !== 'Cloudflare R2' || catalog.storage?.prefix !== 'aria-scenes/v0.2' ||
      catalog.storage?.objectCount !== assets.length || catalog.storage?.bytes !== totalBytes) errors.push('Viewer Cloudflare storage counts differ from the manifest.');
  return errors;
}

const VIEWER_ROUTES = ['/visualizations/braindance-room-investigator.html', '/braindance/app.js', '/braindance/viewer.js',
  '/braindance/aria-scenes.js', '/braindance/aria-model.js', '/braindance/aria-scenes.css'];
export async function verifyViewer(viewerOrigin: string, assets: Asset[], options: Options = {}) {
  const origin = publicOrigin(viewerOrigin), fetcher = options.fetch || fetch;
  const errors: string[] = []; let response: Response | undefined, routesChecked = 0;
  try {
    response = await fetcher(`${origin}/braindance/data/catalog.json`, { headers: { 'Accept-Encoding': 'identity', 'Cache-Control': 'no-cache' }, signal: requestSignal(options) });
    if (response.status !== 200) throw new Error(`Viewer catalog returned HTTP ${response.status}.`);
    const catalog = JSON.parse(new TextDecoder().decode(await boundedBody(response, 2 * 1024 * 1024)));
    errors.push(...catalogErrors(catalog, assets, options.baseUrl || DEFAULT_BASE_URL));
  } catch (error) { errors.push(error instanceof Error && /^Viewer/.test(error.message) ? error.message : 'Viewer catalog could not be read within its size/time limit.'); }
  finally { await cancel(response); }
  for (const path of VIEWER_ROUTES) {
    response = undefined;
    try {
      response = await fetcher(`${origin}${path}`, { method: 'HEAD', headers: { 'Accept-Encoding': 'identity' }, signal: requestSignal(options) });
      routesChecked++;
      if (response.status !== 200) errors.push(`Viewer route ${path.split('/').at(-1)} returned HTTP ${response.status}.`);
    } catch { errors.push(`Viewer route ${path.split('/').at(-1)} could not be read.`); }
    finally { await cancel(response); }
  }
  return { ok: !errors.length, errors, routesChecked, objectCount: assets.length, bytes: assets.reduce((sum, asset) => sum + asset.bytes, 0) };
}

async function writeReceipt(path: string, value: unknown) {
  const target = resolve(path), temp = `${target}.${crypto.randomUUID()}.tmp`;
  await mkdir(dirname(target), { recursive: true });
  try { await writeFile(temp, JSON.stringify(value, null, 2) + '\n', { mode: 0o644 }); await chmod(temp, 0o644); await rename(temp, target); }
  finally { await unlink(temp).catch(() => {}); }
}

export async function main(argv = process.argv.slice(2)) {
  const args = new Map<string, string>();
  for (let index = 0; index < argv.length; index++) {
    const flag = argv[index];
    if (flag === '--help' || flag === '-h') {
      console.log('Usage: bun scripts/verify-aria-cloudflare.ts --manifest FILE [--base-url HTTPS_ORIGIN] [--scenes sunroom,garden] [--kinds video_main_rgb] [--viewer-origin HTTPS_ORIGIN] [--receipt FILE] [--timeout-ms 30000]\nDefault: all 84 original public objects, HEAD concurrency 4 and 1024-byte Range checks for every MP4. A filtered run is a smoke check, not full-dataset verification.');
      return;
    }
    if (!['--manifest', '--base-url', '--scenes', '--kinds', '--viewer-origin', '--receipt', '--timeout-ms'].includes(flag) || !argv[index + 1] || argv[index + 1].startsWith('--')) throw new Error('Unknown option or missing option value.');
    args.set(flag, argv[++index]);
  }
  if (!args.has('--manifest')) throw new Error('--manifest is required.');
  const manifest = await Bun.file(args.get('--manifest')!).json(), allAssets = manifestAssets(manifest);
  if (allAssets.length !== 84 || new Set(allAssets.map(asset => asset.scene)).size !== 12) throw new Error('Verification requires the complete 84-object, 12-scene AriaScenes manifest.');
  let assets = allAssets;
  for (const [flag, field] of [['--scenes', 'scene'], ['--kinds', 'kind']] as const) {
    if (!args.has(flag)) continue;
    const selected = new Set(args.get(flag)!.split(','));
    if ([...selected].some(value => !allAssets.some(asset => asset[field] === value))) throw new Error(`Unknown selection in ${flag}.`);
    assets = assets.filter(asset => selected.has(asset[field]));
  }
  if (!assets.length) throw new Error('No assets match the verification selection.');
  const options: Options = { baseUrl: publicOrigin(args.get('--base-url') || DEFAULT_BASE_URL), timeoutMs: Number(args.get('--timeout-ms') || 30_000), concurrency: 4 };
  const results = await verifyPublicAssets(assets, options);
  for (const result of results) {
    console.log(`${result.ok ? 'PASS' : 'FAIL'} ${result.filename} · HEAD ${result.headStatus ?? 'unavailable'} · ${result.actualBytes ?? 'unknown'} / ${result.expectedBytes} bytes${result.rangeStatus === undefined ? '' : ` · Range ${result.rangeStatus}, ${result.rangeBytes ?? 0} bytes`}`);
    for (const error of result.errors) console.log(`  ${error}`);
  }
  const viewer = args.has('--viewer-origin') ? await verifyViewer(args.get('--viewer-origin')!, allAssets, options) : undefined;
  if (viewer) for (const error of viewer.errors) console.log(`  ${error}`);
  const failures = results.filter(result => !result.ok).length, bytes = assets.reduce((sum, asset) => sum + asset.bytes, 0);
  const fullScope = assets.length === allAssets.length;
  const report = { version: 1, verification: 'public-head-and-video-ranges-v1', checkedAt: new Date().toISOString(), scope: fullScope ? 'all' : 'filtered',
    complete: fullScope && failures === 0 && (!viewer || viewer.ok), expectedFiles: assets.length, expectedBytes: bytes,
    passedFiles: results.length - failures, rangeChecks: results.filter(result => result.rangeStatus !== undefined).length,
    exposedSha1Checks: results.filter(result => result.sha1MetadataChecked).length, objects: results, ...(viewer ? { viewer } : {}) };
  if (args.has('--receipt')) await writeReceipt(args.get('--receipt')!, report);
  console.log(`${failures || (viewer && !viewer.ok) ? 'FAILED' : 'Verified'} ${results.length - failures}/${assets.length} public files · ${bytes} source bytes · ${report.rangeChecks} video ranges${fullScope ? '' : ' · filtered smoke check'}${viewer ? ` · viewer ${viewer.ok ? 'verified' : 'failed'}` : ''}.`);
  console.log('Public checks do not re-hash whole objects; upload-side SHA-1 verification remains in the separate R2 transfer receipt.');
  if (failures || (viewer && !viewer.ok)) throw new Error('Cloudflare public delivery verification failed.');
  return report;
}

if (import.meta.main) main().catch(error => { console.error(`AriaScenes public verification failed: ${sanitizeError(error)}`); process.exitCode = 1; });
