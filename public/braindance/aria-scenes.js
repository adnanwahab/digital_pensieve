import { ariaSceneId, formatBytes, formatAriaTime, pointsToPLY, validateTrajectory } from './aria-model.js';

const ASSET_NAMES = {
  video_main_rgb: 'RGB video', mps_slam_trajectories: 'SLAM trajectories',
  mps_slam_calibration: 'Camera calibration', mps_slam_points: 'Full sparse points',
  mps_slam_summary: 'SLAM summary', mps_artifacts: 'Combined MPS artifacts', main_vrs: 'Raw VRS recording'
};
const element = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text) el.textContent = text; return el; };

async function boundedFetch(url, limit, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Prepared preview unavailable (HTTP ${response.status}).`);
  if (Number(response.headers.get('content-length')) > limit) throw new Error('Prepared preview exceeds the browser size limit.');
  const reader = response.body.getReader(), chunks = []; let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      length += value.length;
      if (length > limit) throw new Error('Prepared preview exceeds the browser size limit.');
      chunks.push(value);
    }
  } catch (error) { await reader.cancel().catch(() => {}); throw error; }
  const bytes = new Uint8Array(length); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes.buffer;
}

export function installAriaScenes({ onBegin, onLoad, onCancel, onTime }) {
  const picker = element('section', 'aria-picker'); picker.setAttribute('aria-labelledby', 'aria-heading');
  picker.innerHTML = '<div class="eyebrow">PROJECT ARIA · REAL CAPTURES</div><h2 id="aria-heading">Step into AriaScenes.</h2><p>Explore measured spaces recorded with Aria glasses. Sparse points show what the cameras could track.</p><label for="aria-scene">Choose a recorded place</label><select id="aria-scene" disabled><option>Loading scenes…</option></select><button id="aria-open" class="button primary full" disabled>Open measured scan</button><button id="aria-cancel" class="text-button aria-cancel" hidden>Cancel loading</button><p id="aria-status" role="status" aria-live="polite">Loading the scene catalog. No source video is downloaded.</p><div id="aria-storage" class="aria-storage"></div>';
  document.querySelector('.capture-panel').prepend(picker);
  const source = element('details', 'aria-source'); source.hidden = true;
  source.innerHTML = '<summary><strong id="aria-source-title">Source recording</strong><span>RGB video + tracked path</span></summary><div class="aria-source-body"><div class="aria-video-empty" id="aria-video-empty"><p><strong id="aria-video-title">The recorded point of view</strong><span id="aria-video-size"></span></p><button id="aria-play-video" class="button">Stream RGB video</button></div><video id="aria-video" controls playsinline preload="none" hidden aria-label="AriaScenes source RGB recording"></video><p id="aria-video-error" class="aria-source-error" role="status" hidden></p><p class="aria-provenance">Recorded RGB video loads only when you press play. Camera-path alignment to this preview video is approximate; the marker shows elapsed device tracking time.</p><div class="aria-scrub-head"><label for="aria-scrub">Inspect the tracked path</label><output id="aria-time">00:00 / 00:00</output></div><input id="aria-scrub" type="range" min="0" max="1" value="0" step="0.1" aria-label="Tracked path time"><p class="aria-legend"><b>Mint line</b> · device trajectory &nbsp; <b>Amber dot</b> · selected moment</p><p class="aria-provenance aria-point-note" id="aria-point-note"></p><div id="aria-assets" class="aria-asset-list" aria-label="Original dataset downloads"></div><p class="aria-provenance">Downloads contain the original dataset files. Point colors encode height, not photographed RGB. This sparse SLAM preview is not a trained Gaussian splat.</p></div>';
  document.querySelector('.scene-shell').after(source);
  const $ = id => document.getElementById(id), select = $('aria-scene'), open = $('aria-open'), status = $('aria-status');
  const video = $('aria-video'), scrub = $('aria-scrub'), videoError = $('aria-video-error');
  let catalog = null, current = null, activeModelId = null, aborter = null, serial = 0, loadingToken = null, duration = 0, pendingRestore = null;

  function resetVideo() {
    video.pause(); video.removeAttribute('src'); video.load(); video.hidden = true;
    $('aria-video-empty').hidden = false; videoError.hidden = true;
  }
  function updateTime(seconds, seekVideo = false) {
    const time = Math.min(duration || 0, Math.max(0, Number(seconds) || 0));
    scrub.value = String(time); $('aria-time').textContent = `${formatAriaTime(time)} / ${formatAriaTime(duration)}`;
    if (current && activeModelId === ariaSceneId(current.id)) onTime(time, current.id);
    if (seekVideo && video.hasAttribute('src') && Number.isFinite(video.duration)) video.currentTime = Math.min(video.duration, time);
  }
  function assetUrl(asset) {
    if (!asset?.url) return null;
    try { const url = new URL(asset.url, document.baseURI); return ['http:', 'https:'].includes(url.protocol) ? url.href : null; } catch { return null; }
  }
  function showSource(scene, trajectory) {
    resetVideo(); current = scene;
    duration = Number(trajectory.durationSeconds) || trajectory.samples.at(-1)?.[0] || Number(scene.preview?.durationSeconds) || 0;
    source.hidden = false; source.open = true;
    $('aria-source-title').textContent = `${scene.title} · source recording`;
    const asset = scene.assets.video_main_rgb;
    $('aria-video-size').textContent = asset ? `${formatBytes(asset.bytes)} original · streamed on request` : 'No RGB preview is listed for this scene.';
    $('aria-play-video').disabled = !assetUrl(asset);
    $('aria-assets').replaceChildren();
    for (const [kind, file] of Object.entries(scene.assets)) {
      const href = assetUrl(file); if (!href) continue;
      const link = element('a'); link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.title = file.filename;
      link.append(element('span', '', ASSET_NAMES[kind] || kind), element('small', '', `${formatBytes(file.bytes)} ↗`));
      $('aria-assets').append(link);
    }
    const count = Number(scene.preview?.pointCount) || 0, total = Number(scene.preview?.sourcePointCount) || 0;
    $('aria-point-note').textContent = `${count.toLocaleString()} sampled measured points${total ? ` from ${total.toLocaleString()} source points` : ''}. World distances are in meters; missing surfaces remain unknown.`;
    scrub.max = String(Math.max(duration, .1)); scrub.disabled = !duration; updateTime(0);
  }
  function cancel(message = 'Loading canceled. The current view is unchanged.') {
    serial++; aborter?.abort(); aborter = null;
    if (loadingToken !== null) onCancel(loadingToken);
    loadingToken = null; open.disabled = !catalog; $('aria-cancel').hidden = true;
    if (message) status.textContent = message;
  }
  async function openScene(scene) {
    cancel(null);
    if (!scene?.preview?.points || !scene.preview.trajectory) { status.textContent = 'This scene is listed, but its lightweight 3D preview has not been prepared yet.'; return; }
    const request = ++serial; aborter = new AbortController(); const signal = aborter.signal;
    open.disabled = true; $('aria-cancel').hidden = false;
    status.textContent = `Opening ${scene.title}… The current view stays available while its preview loads.`;
    try {
      loadingToken = onBegin();
      const [points, trajectoryBytes] = await Promise.all([
        boundedFetch(scene.preview.points, 24 * 1024 * 1024, signal),
        boundedFetch(scene.preview.trajectory, 12 * 1024 * 1024, signal)
      ]);
      const trajectory = JSON.parse(new TextDecoder().decode(trajectoryBytes)); validateTrajectory(trajectory);
      const buffer = pointsToPLY(points);
      if (request !== serial || signal.aborted) return;
      const loaded = await onLoad({ scene, buffer, trajectory, token: loadingToken });
      if (!loaded || request !== serial || signal.aborted) {
        if (request === serial && !signal.aborted) status.textContent = 'The view changed while this preview was loading. Choose Open measured scan to try again.';
        return;
      }
      activeModelId = ariaSceneId(scene.id); showSource(scene, trajectory);
      const url = new URL(location.href); url.searchParams.set('aria', scene.id); history.replaceState(null, '', url);
      status.textContent = `${scene.title} is open. Orbit the measured points, inspect the path, or add a clue.`;
    } catch (error) {
      if (request === serial && error.name !== 'AbortError') status.textContent = `Could not open this preview: ${error.message} Your previous view is still available.`;
    } finally {
      if (request === serial) { aborter?.abort(); aborter = null; loadingToken = null; open.disabled = false; $('aria-cancel').hidden = true; }
    }
  }
  $('aria-cancel').addEventListener('click', () => cancel());
  select.addEventListener('change', () => { if (loadingToken !== null) cancel(); status.textContent = 'Open the measured scan to explore this place. Video starts only on request.'; });
  open.addEventListener('click', () => openScene(catalog?.scenes.find(scene => scene.id === select.value)));
  $('aria-play-video').addEventListener('click', async () => {
    const url = assetUrl(current?.assets.video_main_rgb); if (!url) return;
    videoError.hidden = true; video.src = url; video.hidden = false; $('aria-video-empty').hidden = true;
    try { await video.play(); } catch { videoError.textContent = 'Press play in the video controls to start the source recording.'; videoError.hidden = false; }
  });
  video.addEventListener('error', () => {
    videoError.replaceChildren(document.createTextNode('The source video could not load. Please try again or open the recording directly. '));
    const href = assetUrl(current?.assets.video_main_rgb);
    if (href) { const link = element('a', 'aria-fallback-link', 'Open the original RGB file ↗'); link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer'; videoError.append(link); }
    videoError.hidden = false;
  });
  video.addEventListener('timeupdate', () => updateTime(video.currentTime));
  video.addEventListener('loadedmetadata', () => { if (+scrub.value > 0) video.currentTime = Math.min(video.duration || 0, +scrub.value); });
  scrub.addEventListener('input', () => { video.pause(); updateTime(scrub.value, true); });
  window.addEventListener('pagehide', () => { aborter?.abort(); resetVideo(); });

  (async () => {
    try {
      catalog = JSON.parse(new TextDecoder().decode(await boundedFetch('./data/catalog.json', 512 * 1024)));
      if (catalog.dataset !== 'AriaScenes' || !Array.isArray(catalog.scenes) || !catalog.scenes.length || catalog.scenes.length > 100) throw new Error('Invalid scene catalog.');
      select.replaceChildren();
      for (const scene of catalog.scenes) { const option = element('option', '', `${scene.title}${scene.preview ? '' : ' · preview pending'}`); option.value = scene.id; select.append(option); }
      select.disabled = false; open.disabled = false;
      const requested = new URL(location.href).searchParams.get('aria');
      const initial = catalog.scenes.find(scene => scene.id === requested) || catalog.scenes.find(scene => scene.preview) || catalog.scenes[0];
      select.value = initial.id;
      status.textContent = `${catalog.scenes.length} recorded places. Open a measured scan to begin.`;
      const all = catalog.totals?.bytes || catalog.scenes.reduce((sum, scene) => sum + Number(scene.totalBytes || 0), 0);
      const storage = $('aria-storage');
      storage.append(element('strong', '', `${formatBytes(all)} full dataset`), document.createElement('br'), document.createTextNode(catalog.storage?.provider === 'Cloudflare R2' ? 'All 84 originals are archived and verified. RGB video loads only on request.' : 'Spatial previews load first. RGB video loads only on request; original downloads are listed per capture.'));
      if (pendingRestore) {
        const restored = catalog.scenes.find(scene => scene.id === pendingRestore.sceneId);
        if (restored && activeModelId === ariaSceneId(restored.id)) { select.value = restored.id; showSource(restored, pendingRestore.trajectory); }
        pendingRestore = null;
      } else if (requested && initial.id === requested) await openScene(initial);
    } catch (error) { catalog = null; select.replaceChildren(element('option', '', 'Catalog unavailable')); status.textContent = `AriaScenes is unavailable: ${error.message}`; }
  })();
  return {
    setActiveScene(id) {
      activeModelId = id;
      if (current && id !== ariaSceneId(current.id)) { video.pause(); source.hidden = true; }
      else if (current) source.hidden = false;
    },
    restoreScene(sceneId, trajectory) {
      activeModelId = ariaSceneId(sceneId);
      if (!catalog) { pendingRestore = { sceneId, trajectory }; return; }
      const scene = catalog.scenes.find(item => item.id === sceneId);
      if (scene) { select.value = scene.id; showSource(scene, trajectory); }
    },
    cancel
  };
}
