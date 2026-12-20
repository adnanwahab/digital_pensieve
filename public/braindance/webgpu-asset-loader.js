// Scene-scoped glTF resources. Models are original exhibit artwork, never captured evidence.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LoadingManager } from 'three/webgpu';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

const MAX_MODEL_BYTES = 24 * 1024 * 1024;
const LOAD_TIMEOUT_MS = 20000;

function localUrl(value, base) {
  const url = new URL(value, base);
  const origin = new URL(base).origin;
  if (url.origin !== origin || !url.pathname.startsWith('/braindance/assets/')) {
    throw Error('Exhibit assets must be bundled under /braindance/assets/.');
  }
  return url;
}

export function validateAssetManifest(manifest, baseUrl) {
  if (manifest?.schema !== 'braindance-assets/1.0' || !Array.isArray(manifest.assets) || manifest.assets.length > 40) {
    throw Error('Unsupported exhibit asset manifest.');
  }
  const entries = new Map();
  for (const asset of manifest.assets) {
    if (!/^[a-z0-9-]+$/.test(asset.id || '') || entries.has(asset.id) ||
        !Array.isArray(asset.dimensions_m) || asset.dimensions_m.length !== 3 ||
        !asset.dimensions_m.every(n => Number.isFinite(n) && n > 0 && n < 100) ||
        !['author', 'license', 'provenance'].every(key => typeof asset[key] === 'string' && asset[key].trim())) {
      throw Error('Asset manifest requires unique IDs, dimensions and provenance.');
    }
    const url = localUrl(asset.url, baseUrl);
    if (!/\.(glb|gltf)$/i.test(url.pathname)) throw Error('Expected a GLB or glTF model.');
    entries.set(asset.id, { ...asset, dimensions_m: [...asset.dimensions_m], resolvedUrl: url.href });
  }
  return entries;
}

// Shared resources across glTF instances are released exactly once. Procedural textures
// explicitly marked as exhibit-wide caches remain owned by the scene builder.
export function disposeObjectTrees(roots) {
  const geometries = new Set(), materials = new Set(), textures = new Set(), images = new Set(), shadows = new Set(), instances = new Set(), skeletons = new Set();
  for (const root of roots.filter(Boolean)) root.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.isInstancedMesh) instances.add(object);
    if (object.skeleton?.dispose) skeletons.add(object.skeleton);
    if (object.shadow?.dispose) shadows.add(object.shadow);
    for (const material of object.material ? (Array.isArray(object.material) ? object.material : [object.material]) : []) {
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture && !value.userData?.braindanceShared) textures.add(value);
    }
  });
  for (const texture of textures) {
    const data = texture.source?.data ?? texture.image;
    for (const image of Array.isArray(data) ? data : [data]) if (image?.close) images.add(image);
    texture.dispose();
  }
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const shadow of shadows) shadow.dispose();
  for (const instance of instances) instance.dispose();
  for (const skeleton of skeletons) skeleton.dispose();
  for (const image of images) image.close();
}

export function createSceneAssetLoader(manifestUrl, { timeoutMs = LOAD_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const sources = new Set(), records = new Map();
  const state = { status: 'loading', total: 0, pending: 0, loaded: 0, failed: 0, instances: 0, bytes: 0, errors: [] };
  let disposed = false;
  const baseUrl = new URL(manifestUrl, location.href).href;
  function refresh() {
    if (disposed) state.status = 'disposed';
    else if (state.pending) state.status = 'loading';
    else state.status = state.failed ? 'fallback' : 'ready';
  }
  async function boundedFetch(url, limit, json = false) {
    const request = new AbortController();
    const cancel = () => request.abort();
    controller.signal.addEventListener('abort', cancel, { once: true });
    const timer = setTimeout(cancel, timeoutMs);
    try {
      if (controller.signal.aborted) request.abort();
      const response = await fetch(url, { signal: request.signal, credentials: 'same-origin' });
      if (!response.ok) throw Error('HTTP ' + response.status + ' loading ' + new URL(url).pathname);
      const announced = Number(response.headers.get('content-length') || 0);
      if (announced > limit) throw Error('Exhibit asset exceeds its byte budget.');
      const reader = response.body?.getReader();
      let bytes;
      if (reader) {
        const chunks = []; let count = 0;
        for (;;) {
          const { done, value } = await reader.read(); if (done) break;
          count += value.byteLength;
          if (count > limit) { await reader.cancel(); throw Error('Exhibit asset exceeds its byte budget.'); }
          chunks.push(value);
        }
        bytes = new Uint8Array(count); let offset = 0;
        for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
      } else bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength > limit) throw Error('Exhibit asset exceeds its byte budget.');
      return json ? JSON.parse(new TextDecoder().decode(bytes)) : bytes.buffer;
    } finally {
      clearTimeout(timer); controller.signal.removeEventListener('abort', cancel);
    }
  }
  // Catch immediately: a missing manifest leaves a useful scene, without an unhandled rejection.
  const manifest = boundedFetch(baseUrl, 100000, true).then(value => validateAssetManifest(value, new URL('./', baseUrl).href));
  manifest.catch(() => {});

  async function load(id) {
    const entries = await manifest;
    if (disposed) throw new DOMException('Scene closed', 'AbortError');
    const asset = entries.get(id); if (!asset) throw Error('Unknown exhibit asset: ' + id);
    const data = await boundedFetch(asset.resolvedUrl, MAX_MODEL_BYTES);
    // Keep the exhibit URL policy away from Three's shared default manager,
    // which also serves the existing SPZ import and public sample loaders.
    const loader = new GLTFLoader(new LoadingManager());
    loader.manager.setURLModifier(url => /^(data:|blob:)/.test(url) ? url : localUrl(url, asset.resolvedUrl).href);
    let expired = false, timer;
    const parse = loader.parseAsync(data, new URL('./', asset.resolvedUrl).href).then(gltf => {
      if (expired || disposed) { disposeObjectTrees(gltf.scenes || [gltf.scene]); throw new DOMException('Scene closed or load timed out', 'AbortError'); }
      if (!gltf.scene) throw Error('Model has no scene.');
      return gltf;
    });
    // Parsing may finish after timeout/scene disposal; the continuation above owns late cleanup.
    const timedOut = new Promise((_, reject) => { timer = setTimeout(() => { expired = true; reject(Error('Model parsing timed out.')); }, timeoutMs); });
    try {
      const gltf = await Promise.race([parse, timedOut]);
      for (const root of gltf.scenes || [gltf.scene]) sources.add(root);
      state.bytes += data.byteLength;
      return { source: gltf.scene, asset };
    } finally { clearTimeout(timer); }
  }
  function instantiate(id) {
    if (disposed) return Promise.reject(new DOMException('Scene closed', 'AbortError'));
    if (!records.has(id)) {
      state.total++; state.pending++; refresh();
      records.set(id, load(id).then(result => { state.loaded++; return result; }, error => {
        state.failed++; state.errors.push({ id, message: error.message || String(error) }); throw error;
      }).finally(() => { state.pending--; refresh(); }));
    }
    return records.get(id).then(({ source, asset }) => {
      if (disposed) throw new DOMException('Scene closed', 'AbortError');
      const model = cloneSkeleton(source);
      model.name = 'Original glTF: ' + id;
      model.userData.braindanceAsset = { id, license: asset.license, author: asset.author };
      model.traverse(object => {
        if (!object.isMesh) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        const opaque = materials.every(material => material && !material.transparent && material.opacity >= 1 && !material.transmission);
        object.castShadow = opaque; object.receiveShadow = opaque;
      });
      state.instances++;
      return { model, asset };
    });
  }
  function dispose(extraRoots = []) {
    if (disposed) return;
    disposed = true; controller.abort(); refresh();
    disposeObjectTrees([...extraRoots, ...sources]); sources.clear();
  }
  return { instantiate, state, dispose };
}
