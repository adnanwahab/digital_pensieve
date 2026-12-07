/* Explicitly enabled by Keep offline; never caches collections or other exhibits. */
const CACHE = 'pensieve-lab-assets-v1';
const MANIFEST_URL = '/pensieve-lab/offline-manifest.json';
let assets;
async function assetPaths() {
  if (!assets) {
    const cache = await caches.open(CACHE);
    const response = await cache.match(MANIFEST_URL);
    const manifest = response ? await response.json() : { assets: [] };
    assets = new Set(manifest.assets);
  }
  return assets;
}
self.addEventListener('install', event => event.waitUntil((async () => {
  const response = await fetch(MANIFEST_URL, { cache: 'no-cache' });
  if (!response.ok) throw new Error('Offline manifest could not load');
  const manifest = await response.clone().json();
  if (manifest.version !== 1 || !Array.isArray(manifest.assets)) throw new Error('Unsupported offline manifest');
  const cache = await caches.open(CACHE);
  // addAll rejects as a unit if any required dependency is missing.
  await cache.addAll(manifest.assets.map(path => new Request(path, { cache: 'reload' })));
  await cache.put(MANIFEST_URL, response);
  assets = new Set(manifest.assets);
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith('pensieve-lab-assets-') && key !== CACHE) await caches.delete(key);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const allowed = await assetPaths();
    if (!allowed.has(url.pathname)) return fetch(request);
    const cache = await caches.open(CACHE);
    let response;
    try {
      response = await fetch(request);
    } catch (error) {
      const cached = await cache.match(url.pathname);
      if (cached) return cached;
      throw error;
    }
    // A full cache must never substitute stale code for a healthy response.
    if (response.ok) await cache.put(url.pathname, response.clone()).catch(() => {});
    return response;
  })());
});
