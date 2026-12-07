import { installCloudPanel } from './cloud-client.js';
import { DepthEstimator } from './depth-client.js';
import { SelectionDialog, decodeSelection, encodeSelection } from './selection-client.js';
import { RoomVideoRecorder, videoSampleTimes, MAX_RECORDING_SECONDS } from './video-capture.js';
import { roomFrameSummary, realRoomFrames, buildRoomReconstructionCase } from './frame-fusion.js';
import { installAriaScenes } from './aria-scenes.js';
import { ariaSceneId, validateTrajectory } from './aria-model.js';

const $ = (id) => document.getElementById(id);
const MAX_FRAMES = 60;
const MAX_ZIP_BYTES = 180 * 1024 * 1024;
const state = { frames: [], clues: [], selectedId: null, activeFrameId: null, sceneKind: 'demo', sceneId: 'demo-room-v1', model: null, stream: null, lastVideo: null, autoTimer: null, playTimer: null, pinMode: false, dirty: false, importing: false, preparingFusion: false, preparedFusionSignature: null, loadToken: 0 };
let viewer = null;
let cloudPanel = null;
let ariaPanel = null;
let openaiComparisonPromise = null;
let demoClues = [];
let toastTimer;
const estimator = new DepthEstimator();
let editingSelectionId = null;
let recordingFrameTimer = null;
let recordingFrameStart = 0;
let recordingFrames = [];
function stopRecordingFrameSampling() {
  clearInterval(recordingFrameTimer);
  recordingFrameTimer = null;
}
function grabRecordingFrame() {
  const video = $('camera-video');
  if (!state.stream || !video.videoWidth || state.frames.length + recordingFrames.length >= MAX_FRAMES) {
    if (state.frames.length + recordingFrames.length >= MAX_FRAMES) roomVideoRecorder.stop();
    return;
  }
  const time = Math.max(0, (Date.now() - recordingFrameStart) / 1000);
  const image = imageFromSource(video, video.videoWidth, video.videoHeight);
  recordingFrames.push({
    id: id('frame'), name: `Webcam video · ${formatTime(time)}`, time,
    createdAt: new Date().toISOString(), source: 'webcam-video', ...image
  });
  if (state.frames.length + recordingFrames.length >= MAX_FRAMES) roomVideoRecorder.stop();
}
const selectionDialog = new SelectionDialog({ onApply: applyObjectSelection });
const roomVideoRecorder = new RoomVideoRecorder({
  onProgress: ({ durationSeconds, maxSeconds }) => {
    $('record-video').textContent = 'Stop video recording';
    $('record-status').textContent = `REC · ${formatTime(durationSeconds)} / ${formatTime(maxSeconds)} · ${recordingFrames.length} live keyframes · no audio`;
  },
  onComplete: async (file, { durationSeconds }) => {
    stopRecordingFrameSampling();
    state.lastVideo = file;
    $('download-video').hidden = false;
    const frames = recordingFrames.splice(0);
    if (frames.length) {
      state.frames.push(...frames);
      changed(); renderFrames();
      await showFrame(frames.at(-1).id);
    }
    $('record-status').textContent = frames.length
      ? `Recorded ${formatTime(durationSeconds)} with ${frames.length} sharp source frames. Export the case ZIP and submit it in your private GPU studio to reconstruct one shared room.`
      : 'Original video saved locally, but no live frames were captured. Download the recording and reimport it to extract frames.';
    if (!frames.length) toast('No usable frames were captured. Download or reimport the original video.', 9000);
    updateFrameControls();
  },
  onError: error => {
    stopRecordingFrameSampling();
    const frames = recordingFrames.splice(0);
    if (frames.length) { state.frames.push(...frames); changed(); renderFrames(); showFrame(frames.at(-1).id); }
    $('record-status').textContent = `Recording error: ${error.message}. ${frames.length} captured frames preserved.`;
    toast(`Video recording failed: ${error.message}`, 9000);
    updateFrameControls();
  }
});
const kindLabels = { observation: 'Observation', question: 'Question', hypothesis: 'Story idea' };
const frameNow = () => state.frames.find(f => f.id === state.activeFrameId);
const visibleClues = () => state.clues.filter(c => c.sceneId === state.sceneId);
const id = (prefix) => `${prefix}-${crypto.randomUUID()}`;
const formatTime = (seconds) => `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;

function toast(message, duration = 5000) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, duration);
}
function busyButton(button, busy, text) {
  button.disabled = busy;
  if (text) button.textContent = text;
}
function changed() { state.dirty = true; }
function syncPins() { viewer?.setClues(visibleClues(), state.selectedId); }
function setPinMode(value) {
  state.pinMode = Boolean(value);
  viewer?.setPinMode(state.pinMode);
  $('pin-mode').setAttribute('aria-pressed', String(state.pinMode));
  document.body.classList.toggle('pin-active', state.pinMode);
  $('scene-hint').textContent = state.pinMode ? 'Click a visible surface to place a clue' : 'Drag to orbit · Scroll to explore';
}
function updateFrameControls() {
  const f = frameNow();
  const isFrame = state.sceneKind === 'frame' && Boolean(f);
  $('estimate-depth').disabled = !isFrame || estimator.busy;
  $('select-object').disabled = !isFrame || !viewer;
  $('estimate-depth').textContent = isFrame && f.depth ? 'Re-estimate this frame' : 'Estimate this frame';
  $('depth-description').textContent = isFrame ? (f.depth ? 'Single-frame depth only. To align views into one room, record a walkthrough and reconstruct its extracted frames in the private GPU studio.' : 'Create a point cloud from this image with a local depth model.') : 'Capture or import a frame to create an estimated 3D view.';
  $('depth-adjustments').hidden = !isFrame || !f?.depth;
  $('play-frames').disabled = state.frames.length < 2;
  $('frame-count').textContent = `${state.frames.length} frame${state.frames.length === 1 ? '' : 's'}`;
  $('import-images').disabled = state.importing || roomVideoRecorder.active;
  $('capture-frame').disabled = !state.stream || state.frames.length >= MAX_FRAMES || state.importing || roomVideoRecorder.active;
  $('auto-capture').disabled = !state.stream || state.frames.length >= MAX_FRAMES || state.importing || roomVideoRecorder.active;
  const recordingAvailable = Boolean(state.stream) && state.frames.length < MAX_FRAMES - 2 && !state.importing;
  $('record-video').disabled = roomVideoRecorder.active ? roomVideoRecorder.stopping : !recordingAvailable;
  $('record-video').textContent = roomVideoRecorder.active ? (roomVideoRecorder.stopping ? 'Finalizing recording…' : 'Stop video recording') : 'Record room video';
  $('record-video').setAttribute('aria-pressed', String(roomVideoRecorder.active));
  $('camera-select').disabled = roomVideoRecorder.active;
  $('download-video').hidden = !state.lastVideo;
  const summary = roomFrameSummary(state.frames);
  const fusionButton = $('fusion-prepare');
  const blocked = state.importing || state.preparingFusion || roomVideoRecorder.active;
  fusionButton.disabled = blocked || !summary.ready;
  fusionButton.textContent = state.preparingFusion ? 'Preparing reconstruction archive…'
    : summary.ready ? `Prepare all ${summary.count} frames for one 3D room` : 'Prepare all frames for one 3D room';
  $('fusion-count').textContent = summary.count
    ? `${summary.count} room views · ${summary.videoFrames} from video · ${summary.otherFrames} still photos`
    : '0 room views captured';
  if (roomVideoRecorder.active) $('fusion-status').textContent = 'Recording in progress. Stop the video to preserve its source frames before preparing the shared room.';
  else if (summary.count < 3) $('fusion-status').textContent = 'Capture at least three overlapping views of the same room. A fixed-position rotation alone provides little depth information.';
  else if (state.preparedFusionSignature && state.preparedFusionSignature !== realRoomFrames(state.frames).map(f => f.id).join('|')) {
    state.preparedFusionSignature = null;
    $('fusion-status').textContent = 'The captured frames changed. Prepare a new ZIP to include every current view.';
  }
  $('show-model').hidden = !state.model;
  cloudPanel?.refresh();
}
function renderFrames() {
  ariaPanel?.setActiveScene(state.sceneId);
  const strip = $('frame-strip');
  strip.replaceChildren();
  if (!state.frames.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-timeline';
    empty.innerHTML = '<span class="film-squares" aria-hidden="true">▯ ▯ ▯</span><p>Your room starts with a single frame.<small>Capture a view or add your photos to begin.</small></p>';
    strip.append(empty);
  }
  state.frames.forEach((f, i) => {
    const button = document.createElement('button');
    button.className = 'frame-thumb';
    button.setAttribute('aria-pressed', String(state.sceneKind === 'frame' && f.id === state.activeFrameId));
    button.setAttribute('aria-label', `Frame ${i + 1}${f.depth ? ', depth estimated' : ''}`);
    const img = document.createElement('img'); img.src = f.dataUrl; img.alt = ''; img.loading = 'lazy';
    const label = document.createElement('span'); label.textContent = `${String(i + 1).padStart(2, '0')} · ${f.time !== undefined ? formatTime(f.time) : f.name || 'Captured view'}`;
    button.append(img, label);
    if (f.depth) { const dot = document.createElement('i'); dot.className = 'depth-dot'; dot.title = 'Depth estimated'; button.append(dot); }
    button.addEventListener('click', () => { stopPlayback(); showFrame(f.id); });
    strip.append(button);
  });
  updateFrameControls();
}
function renderClues() {
  const clues = visibleClues();
  $('clue-count').textContent = clues.length;
  $('clue-context').textContent = state.sceneKind === 'demo' ? 'Sample story notes. Select a marker to take a closer look.' : state.sceneKind === 'frame' ? 'Notes on this frame. Other views have their own clues until the room is reconstructed.' : 'Clues anchored to the imported scan. Select a note to inspect its location.';
  $('clue-list').replaceChildren();
  if (!clues.length) {
    const p = document.createElement('p'); p.className = 'empty-clues'; p.textContent = 'Something catch your eye? Choose Add a clue, then click a surface in the scene.'; $('clue-list').append(p);
  }
  clues.forEach((clue, index) => {
    const card = document.createElement('button'); card.className = `clue-card ${clue.kind}`; card.setAttribute('aria-pressed', String(clue.id === state.selectedId));
    const meta = document.createElement('div'); meta.className = 'clue-meta';
    const dot = document.createElement('span'); dot.className = 'clue-dot';
    meta.append(dot, document.createTextNode(kindLabels[clue.kind] || 'Observation'));
    const number = document.createElement('span'); number.className = 'clue-num'; number.textContent = String(index + 1).padStart(2, '0');
    const title = document.createElement('h3'); title.textContent = clue.title;
    const note = document.createElement('p'); note.textContent = clue.note || 'Click to add a note.';
    card.append(meta, number, title, note);
    card.addEventListener('click', () => selectClue(clue.id, true));
    $('clue-list').append(card);
  });
  syncPins();
}
function selectClue(clueId, focus = false) {
  const clue = visibleClues().find(c => c.id === clueId);
  if (!clue) return;
  state.selectedId = clue.id;
  $('clue-editor').hidden = false;
  $('clue-title').value = clue.title;
  $('clue-kind').value = clue.kind;
  $('clue-note').value = clue.note || '';
  $('clue-anchor').textContent = clue.uv ? `Source frame · image anchor ${(clue.uv[0] * 100).toFixed(1)}%, ${(clue.uv[1] * 100).toFixed(1)}% · authored by you` : `${state.sceneKind === 'demo' ? 'Fictional scene' : 'Imported scene'} · spatial anchor`;
  if (clue.selection) $('clue-anchor').textContent += ` · ${clue.selection.method === 'manual-brush' ? 'manual outline' : 'MediaPipe object outline'}`;
  $('edit-selection').hidden = !clue.selection || state.sceneKind !== 'frame';
  renderClues();
  if (focus) viewer?.focusClue(clue.id);
}
function closeEditor() { state.selectedId = null; $('clue-editor').hidden = true; renderClues(); }
function openObjectSelection(edit = false) {
  const frame = frameNow();
  if (!frame || state.sceneKind !== 'frame' || !viewer) { toast('Capture or choose a frame first.'); return; }
  stopPlayback(); setPinMode(false);
  const clue = edit ? visibleClues().find(c => c.id === state.selectedId && c.selection) : null;
  editingSelectionId = clue?.id || null;
  $('selection-apply').textContent = clue ? 'Update clue outline' : 'Use selection as clue';
  selectionDialog.open(frame, clue?.selection).catch(error => toast(`Could not open object selection: ${error.message}`, 8000));
}
function applyObjectSelection({ frameId, selection, uv }) {
  if (state.sceneKind !== 'frame' || state.activeFrameId !== frameId || !viewer) { toast('The source frame changed. Reopen the selection on its frame.'); return; }
  const position = viewer.pointForUV(uv[0], uv[1]);
  if (!position) return;
  let clue = editingSelectionId ? state.clues.find(c => c.id === editingSelectionId && c.sceneId === frameId) : null;
  if (clue) Object.assign(clue, { selection, uv, position, updatedAt: new Date().toISOString() });
  else {
    clue = { id: id('clue'), sceneId: frameId, sourceFrameId: frameId, title: 'An object of interest', note: '', kind: 'observation', selection, uv, position, provenance: 'user-authored', createdAt: new Date().toISOString() };
    state.clues.push(clue);
  }
  changed(); selectClue(clue.id); $('clue-title').focus();
  toast(frameNow()?.depth ? 'Object highlighted on the estimated surface. Add your clue.' : 'Object outlined on the photo. Estimate this frame to give its visible surface depth.');
}
function placeClue(anchor) {
  if (!state.pinMode || !Array.isArray(anchor.position) || !anchor.position.every(Number.isFinite)) return;
  const clue = { id: id('clue'), sceneId: state.sceneId, title: 'A curious detail', note: '', kind: 'observation', position: anchor.position, ...(anchor.uv ? { uv: anchor.uv } : {}), sourceFrameId: state.sceneKind === 'frame' ? state.activeFrameId : null, provenance: 'user-authored', createdAt: new Date().toISOString() };
  state.clues.push(clue); changed(); setPinMode(false); selectClue(clue.id);
  $('clue-title').focus(); $('clue-title').select();
  toast('Clue placed. Give it a title and a note.');
}
async function showFrame(frameId) {
  const f = state.frames.find(frame => frame.id === frameId);
  if (!f || !viewer) return;
  const token = ++state.loadToken;
  state.activeFrameId = frameId; state.sceneKind = 'frame'; state.sceneId = frameId;
  state.selectedId = null; $('clue-editor').hidden = true; setPinMode(false);
  document.body.classList.add('loading');
  try {
    await viewer.setFrame(f, { fov: Number($('fov').value), relief: Number($('relief').value) });
    if (token !== state.loadToken) return;
    $('scene-eyebrow').textContent = `CAPTURED MOMENT ${String(state.frames.indexOf(f) + 1).padStart(2, '0')}`;
    $('scene-title').textContent = f.name || 'Your room, revisited';
    $('geometry-kind').textContent = f.depth ? 'Estimated depth · one view' : 'Photo plane · no depth yet';
    $('geometry-note').textContent = f.depth ? `Relative depth · ${f.depth.backend.toUpperCase()} inference · independent frame` : 'Select Estimate this frame to give this image depth.';
    renderFrames(); renderClues();
  } catch (error) { toast(`Could not display this frame: ${error.message}`, 8000); }
  finally { if (token === state.loadToken) document.body.classList.remove('loading'); }
}
function showDemo() {
  if (!viewer) return;
  ++state.loadToken; stopPlayback(); state.sceneKind = 'demo'; state.sceneId = 'demo-room-v1'; state.selectedId = null;
  $('clue-editor').hidden = true; setPinMode(false); viewer.showDemo();
  $('scene-eyebrow').textContent = 'DEMO MEMORY'; $('scene-title').textContent = 'The room after midnight';
  $('geometry-kind').textContent = 'Fictional demo · sample clues'; $('geometry-note').textContent = 'Explore a fictional room, then bring in your own.';
  document.body.classList.remove('loading'); renderFrames(); renderClues();
}
function stopAuto() {
  clearInterval(state.autoTimer); state.autoTimer = null;
  $('auto-capture').textContent = 'Auto · 2s'; $('auto-capture').setAttribute('aria-pressed', 'false');
}
function stopCamera() {
  if (roomVideoRecorder.active) { stopRecordingFrameSampling(); roomVideoRecorder.stop(); }
  stopAuto();
  if (state.stream) for (const track of state.stream.getTracks()) track.stop();
  state.stream = null; $('camera-video').srcObject = null;
  $('camera-placeholder').hidden = false; $('camera-badge').hidden = true;
  $('camera-toggle').textContent = 'Enable camera'; $('camera-toggle').disabled = false;
  $('camera-status').textContent = 'Camera is off. Captured frames are still in this tab.';
  updateFrameControls();
}
async function startCamera(deviceId) {
  if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
    $('camera-status').textContent = 'Open this page in its own HTTPS tab to use the camera. You can also import photos or a video.';
    toast('Camera access needs HTTPS and a browser with camera support.', 8000); return;
  }
  if (state.stream) stopCamera();
  busyButton($('camera-toggle'), true, 'Waiting for camera…');
  $('camera-status').textContent = 'Allow Camera in the browser prompt to begin.';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } }), width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    state.stream = stream; $('camera-video').srcObject = stream; await $('camera-video').play();
    $('camera-placeholder').hidden = true; $('camera-badge').hidden = false;
    $('camera-toggle').textContent = 'Turn camera off'; $('camera-status').textContent = 'Live locally. Record a video walkthrough or capture individual frames. Recording never includes audio.';
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    $('camera-select').replaceChildren();
    devices.forEach((d, index) => { const option = document.createElement('option'); option.value = d.deviceId; option.textContent = d.label || `Camera ${index + 1}`; $('camera-select').append(option); });
    $('camera-select').value = stream.getVideoTracks()[0]?.getSettings().deviceId || '';
    $('camera-select').hidden = devices.length < 2;
    stream.getVideoTracks()[0].addEventListener('ended', () => { stopCamera(); toast('Camera disconnected. Your captured frames are still available.'); }, { once: true });
  } catch (error) {
    if (state.stream) stopCamera();
    const messages = { NotAllowedError: 'Camera access was blocked. Open this page in its own tab, allow Camera in the address-bar site settings, then try again. Check your system camera permission too.', NotFoundError: 'No camera was found on this device. Connect a camera or import photos/video.', NotReadableError: 'The camera may be busy in another app. Close that app and try again.', OverconstrainedError: 'That camera is unavailable. Try a different camera.' };
    $('camera-status').textContent = messages[error.name] || `Camera could not start: ${error.message}`;
    $('camera-toggle').textContent = 'Try camera again'; toast($('camera-status').textContent, 10000);
  } finally { $('camera-toggle').disabled = false; updateFrameControls(); }
}
function imageFromSource(source, width, height) {
  const scale = Math.min(1, 1920 / Math.max(width, height));
  const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d', { alpha: false }); context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return { dataUrl: canvas.toDataURL('image/jpeg', .93), width: canvas.width, height: canvas.height };
}
function captureFrame() {
  const video = $('camera-video');
  if (state.importing) return;
  if (!state.stream || !video.videoWidth) { toast('Wait for the camera preview to appear.'); return; }
  if (state.frames.length >= MAX_FRAMES) { stopAuto(); toast('This case holds up to 60 frames. Export it before starting a new capture.'); return; }
  const f = { id: id('frame'), name: `Room view ${state.frames.length + 1}`, createdAt: new Date().toISOString(), source: 'webcam', ...imageFromSource(video, video.videoWidth, video.videoHeight) };
  state.frames.push(f); changed(); renderFrames();
  if (!state.autoTimer || state.frames.length === 1) showFrame(f.id);
  if (state.frames.length >= MAX_FRAMES) { stopAuto(); toast('60 frames captured. Export your case to keep the complete sweep.'); }
  else if (!state.autoTimer) toast(`Captured frame ${state.frames.length}.`);
}
async function importMedia(files) {
  if (roomVideoRecorder.active) { toast('Stop the camera recording before importing another video.'); return 0; }
  if (state.importing) return 0;
  state.importing = true; stopPlayback(); stopAuto(); updateFrameControls(); let lastId; let imported = 0;
  busyButton($('import-images'), true, 'Importing…');
  try {
    for (const file of files) {
      if (state.frames.length >= MAX_FRAMES) break;
      if (file.size > 250 * 1024 * 1024) throw new Error('Choose media smaller than 250 MB.');
      if (file.type.startsWith('video/')) {
        const frames = await sampleVideo(file, MAX_FRAMES - state.frames.length);
        for (const f of frames) { if (state.frames.length >= MAX_FRAMES) break; state.frames.push(f); lastId = f.id; imported++; }
      } else if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        try { const img = new Image(); img.src = url; await img.decode(); const f = { id: id('frame'), name: file.name, createdAt: new Date().toISOString(), source: 'image-import', ...imageFromSource(img, img.naturalWidth, img.naturalHeight) }; state.frames.push(f); lastId = f.id; imported++; }
        finally { URL.revokeObjectURL(url); }
      }
    }
    if (imported) { changed(); renderFrames(); await showFrame(lastId); toast(`Imported ${imported} frame${imported === 1 ? '' : 's'}. Select a frame to estimate its depth.`); }
    else toast('Choose an image or a supported video. A case can hold up to 60 frames.');
  } catch (error) { if (imported) { changed(); renderFrames(); } toast(`Import stopped: ${error.message}`, 9000); }
  finally { state.importing = false; busyButton($('import-images'), false, 'Use photos or a video'); $('images-input').value = ''; updateFrameControls(); }
  return imported;
}
function waitEvent(target, type, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const clear = () => { clearTimeout(timer); target.removeEventListener(type, yes); target.removeEventListener('error', no); };
    const yes = () => { clear(); resolve(); };
    const no = () => { clear(); reject(new Error('This media format could not be decoded. Try MP4/WebM or JPEG/PNG.')); };
    const timer = setTimeout(() => { clear(); reject(new Error('Timed out reading the video. Try a shorter clip.')); }, timeout);
    target.addEventListener(type, yes, { once: true }); target.addEventListener('error', no, { once: true });
  });
}
async function sampleVideo(file, remaining) {
  const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.preload = 'auto';
  const url = URL.createObjectURL(file); const frames = [];
  try {
    const ready = waitEvent(video, 'loadeddata'); video.src = url; await ready;
    if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error('Video duration is unavailable. Try a standard MP4 clip.');
    const times = videoSampleTimes(video.duration, remaining);
    for (let index = 0; index < times.length; index++) {
      const time = times[index];
      if (Math.abs(video.currentTime - time) > .001) { const seeked = waitEvent(video, 'seeked'); video.currentTime = time; await seeked; }
      frames.push({ id: id('frame'), name: `${file.name} · ${formatTime(time)}`, time, createdAt: new Date().toISOString(), source: 'video-import', ...imageFromSource(video, video.videoWidth, video.videoHeight) });
      $('import-images').textContent = `Reading ${index + 1} / ${times.length}…`;
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    return frames;
  } finally { video.pause(); video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url); }
}
async function estimateDepth() {
  const frame = frameNow(); if (state.sceneKind !== 'frame' || !frame || estimator.busy) return;
  stopPlayback(); stopAuto();
  $('depth-progress').hidden = false; $('estimate-depth').disabled = true; $('depth-meter').removeAttribute('value');
  $('depth-status').textContent = 'Loading the local depth model. The first download may take a few minutes.';
  try {
    frame.depth = await estimator.estimate(frame.dataUrl, ({ message, progress }) => {
      $('depth-status').textContent = message;
      if (Number.isFinite(progress)) $('depth-meter').value = progress; else $('depth-meter').removeAttribute('value');
    });
    changed(); renderFrames();
    if (state.sceneKind === 'frame' && state.activeFrameId === frame.id) await showFrame(frame.id);
    toast('Depth estimated. Orbit gently to inspect the visible surfaces. This is one view, not a fused room.');
  } catch (error) { toast(error.name === 'AbortError' ? 'Depth processing cancelled.' : `Depth estimation failed: ${error.message}`, 12000); }
  finally { $('depth-progress').hidden = true; updateFrameControls(); }
}
function stopPlayback() { clearInterval(state.playTimer); state.playTimer = null; $('play-frames').textContent = 'Play'; }
function togglePlayback() {
  if (state.playTimer) { stopPlayback(); return; }
  if (state.frames.length < 2) return;
  let index = Math.max(0, state.frames.findIndex(f => f.id === state.activeFrameId));
  $('play-frames').textContent = 'Pause';
  state.playTimer = setInterval(() => { if (document.body.classList.contains('loading')) return; index = (index + 1) % state.frames.length; showFrame(state.frames[index].id); }, 1400);
}
async function loadModelFile(file) {
  if (!viewer) { toast('Wait for the 3D viewer to load.'); return; }
  if (!/\.(glb|ply)$/i.test(file.name)) throw new Error('Use a self-contained GLB or ordinary point/mesh PLY.');
  if (file.size > 80 * 1024 * 1024) throw new Error('Use a scan smaller than 80 MB for this browser prototype.');
  stopPlayback(); stopAuto(); const token = ++state.loadToken; setPinMode(false);
  const result = await viewer.loadModel(file);
  if (!result || token !== state.loadToken) return;
  const buffer = await file.arrayBuffer();
  if (token !== state.loadToken) return;
  state.model = { id: id('scan'), name: file.name, buffer }; state.sceneKind = 'model'; state.sceneId = state.model.id; state.selectedId = null;
  $('clue-editor').hidden = true; $('scene-eyebrow').textContent = 'IMPORTED SCAN'; $('scene-title').textContent = file.name;
  $('geometry-kind').textContent = 'Imported geometry · scale from source'; $('geometry-note').textContent = 'Clues attach to this scan. Its units and reconstruction quality come from the source.';
  changed(); renderFrames(); renderClues(); toast(`Loaded ${result?.name || file.name}. You can place clues on visible geometry.`);
}
async function loadAriaScene({ scene, buffer, trajectory, token }) {
  if (!viewer || token !== state.loadToken) return false;
  const file = new File([buffer], `AriaScenes_v0.2_${scene.id}_sparse_preview.ply`, { type: 'application/octet-stream' });
  const result = await viewer.loadModel(file);
  if (!result || token !== state.loadToken) return false;
  state.model = {
    id: ariaSceneId(scene.id), name: file.name, buffer, ariaTrajectory: trajectory,
    reconstructionReport: {
      sourceType: 'AriaScenes-v0.2', sceneId: scene.id, title: scene.title,
      pointCount: scene.preview.pointCount, sourcePointCount: scene.preview.sourcePointCount,
      sourceProject: 'https://github.com/facebookresearch/egocentric_splats',
      sourceAssets: Object.fromEntries(Object.entries(scene.assets).map(([kind, asset]) => [kind, { filename: asset.filename, bytes: asset.bytes, sha1: asset.sha1 }])),
      coordinateNotes: 'Measured sparse SLAM points in meters. Source Aria world Z-up rotated to viewer Y-up: x,z,-y. Display colors encode height, not RGB.',
      videoAlignment: 'Approximate elapsed tracking time; not calibrated video synchronization.'
    }
  };
  state.sceneKind = 'model'; state.sceneId = state.model.id; state.selectedId = null;
  $('clue-editor').hidden = true; setPinMode(false);
  describeAriaModel(state.model);
  changed(); renderFrames(); renderClues();
  return true;
}
function describeAriaModel(model) {
  const report = model?.reconstructionReport;
  if (report?.sourceType !== 'AriaScenes-v0.2') return;
  $('scene-eyebrow').textContent = 'ARIASCENES · MEASURED CAPTURE';
  $('scene-title').textContent = report.title || model.name;
  $('geometry-kind').textContent = 'Sparse SLAM points · meters';
  $('geometry-note').textContent = 'Measured camera-tracked surfaces; colors show height. Missing surfaces remain unknown. Add clues to visible points.';
  if (model.ariaTrajectory) {
    viewer?.setAriaTrajectory(validateTrajectory(model.ariaTrajectory));
    ariaPanel?.restoreScene(report.sceneId, model.ariaTrajectory);
  }
}
async function loadSplatFile(file) {
  if (!viewer) { toast('Wait for the 3D viewer to load.'); return; }
  if (file.size > 80 * 1024 * 1024) throw new Error('Choose a Gaussian splat smaller than 80 MB.');
  stopPlayback(); stopAuto(); const token = ++state.loadToken; setPinMode(false);
  const status = $('splat-status');
  status.textContent = 'Loading the splat renderer and decoding the trained Gaussian scene locally…';
  const result = await viewer.loadSplat(file);
  if (!result || token !== state.loadToken) return;
  const buffer = await file.arrayBuffer();
  if (token !== state.loadToken) return;
  state.model = { id: id('splat'), name: file.name, buffer, format: 'gaussian-splat' };
  state.sceneKind = 'model'; state.sceneId = state.model.id; state.selectedId = null;
  $('clue-editor').hidden = true;
  $('scene-eyebrow').textContent = 'GAUSSIAN-SPLAT MEMORY';
  $('scene-title').textContent = file.name;
  $('geometry-kind').textContent = 'Trained Gaussian splat · photographic appearance';
  $('geometry-note').textContent = 'This is a learned rendering of observed views, not a metric mesh. Click a visible splat to pin a clue; these coordinates are approximate.';
  status.textContent = `Loaded ${Number(result.count).toLocaleString()} Gaussian splats. Clues attach to rendered surfaces. Save or export your case to retain the file.`;
  changed(); renderFrames(); renderClues(); toast('Photographic splat loaded. Orbit the room and pin observations.');
}
async function showRetainedModel() {
  if (!state.model || !viewer) return;
  stopPlayback(); const token = ++state.loadToken; const model = state.model;
  try {
    const result = model.format === 'gaussian-splat' ? await viewer.loadSplat(new File([model.buffer], model.name)) : await viewer.loadModel(new File([model.buffer], model.name));
    if (!result || token !== state.loadToken) return;
    state.sceneKind = 'model'; state.sceneId = model.id; state.selectedId = null;
    $('clue-editor').hidden = true; setPinMode(false);
    $('scene-eyebrow').textContent = model.format === 'gaussian-splat' ? 'GAUSSIAN-SPLAT MEMORY' : 'IMPORTED SCAN'; $('scene-title').textContent = model.name;
    $('geometry-kind').textContent = model.format === 'gaussian-splat' ? 'Gaussian splat · photographic appearance' : 'Imported geometry · scale from source';
    $('geometry-note').textContent = model.format === 'gaussian-splat' ? 'Ray-splat selection is approximate, not a calibrated measurement.' : 'Clues attach to this scan. Its units come from the source.';
    describeAriaModel(model);
    renderFrames(); renderClues();
  } catch (error) { toast(`Could not reopen this scan: ${error.message}`, 9000); }
}
async function fflate() { return import('https://cdn.jsdelivr.net/npm/fflate@0.8.2/esm/browser.js'); }
function download(blob, name) {
  const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = name; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function decodeDataUrl(dataUrl) { const binary = atob(dataUrl.split(',')[1]); const bytes = new Uint8Array(binary.length); for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i); return bytes; }
function baseManifest() {
  return { format: 'braindance-case', version: 1, createdAt: new Date().toISOString(), coordinateNotes: 'Demo, each frame, and each imported scan have independent coordinate systems. Frame depth is normalized relative inverse depth and is NOT metric. Source-frame camera poses are not stored in this case. Cloud reconstruction estimates poses internally to register its imported scene.', clues: state.clues, activeScene: { kind: state.sceneKind, id: state.sceneId, frameId: state.activeFrameId }, settings: { fov: Number($('fov').value), relief: Number($('relief').value) } };
}
async function exportCase() {
  busyButton($('export-case'), true, 'Preparing…');
  try {
    const { zipSync, strToU8 } = await fflate(); const entries = {}; const manifest = baseManifest(); manifest.frames = [];
    state.frames.forEach((f, index) => {
      const imagePath = `images/frame-${String(index + 1).padStart(4, '0')}.jpg`;
      const { dataUrl, depth, ...meta } = f;
      const item = { ...meta, imagePath, cameraPose: null, intrinsics: null };
      entries[imagePath] = decodeDataUrl(dataUrl);
      if (depth) {
        const depthPath = `depth/frame-${String(index + 1).padStart(4, '0')}.f32`;
        entries[depthPath] = new Uint8Array(depth.values.buffer, depth.values.byteOffset, depth.values.byteLength);
        item.depth = { path: depthPath, width: depth.width, height: depth.height, model: depth.model, backend: depth.backend, encoding: 'float32-little-endian-relative-inverse-depth' };
      }
      manifest.frames.push(item);
    });
    if (state.model) {
      const extension = state.model.name.toLowerCase().match(/\.(ply|glb|spz|splat|ksplat)$/)?.[1] || 'ply'; const path = `scene/room.${extension}`;
      entries[path] = new Uint8Array(state.model.buffer);
      manifest.model = { id: state.model.id, name: state.model.name, path, format: state.model.format || 'geometry', reconstructionReport: state.model.reconstructionReport || null };
      if (state.model.ariaTrajectory) { manifest.model.ariaTrajectoryPath = 'scene/aria-trajectory.json'; entries[manifest.model.ariaTrajectoryPath] = strToU8(JSON.stringify(state.model.ariaTrajectory)); }
    }
    entries['case.json'] = strToU8(JSON.stringify(manifest, null, 2));
    if (entries['case.json'].byteLength > 4 * 1024 * 1024) throw new Error('This case has too many detailed clue outlines for a portable ZIP. Save it on this device or remove some clues.');
    entries['README.txt'] = strToU8('BRAINDANCE CASE\nOpen this ZIP with Open a case ZIP in Braindance.\nimages/ contains captured JPEG frames for COLMAP or another multi-view reconstruction tool.\nDepth files are estimated, normalized inverse depth; they are not distances. Source-frame camera poses are not stored in this archive. Cloud reconstruction estimates poses internally; its result uses a shared, arbitrary-scale coordinate system.\nEach frame and imported scan has its own coordinate system. Clues include scene IDs and source image UV anchors.\nDo not treat fictional demo notes or model estimates as evidence of real events.\n');
    const totalBytes = Object.values(entries).reduce((sum, entry) => sum + entry.byteLength, 0);
    if (totalBytes > MAX_ZIP_BYTES - 1024 * 1024) throw new Error('This case is too large for a portable ZIP. Save it on this device, then use a smaller imported model.');
    const archive = zipSync(entries, { level: 1 });
    download(new Blob([archive], { type: 'application/zip' }), `braindance-case-${new Date().toISOString().slice(0, 10)}.zip`);
    state.dirty = false; toast('Case exported with images, depth, scene, and clues.');
  } catch (error) { toast(`Could not export the case: ${error.message}`, 10000); }
  finally { busyButton($('export-case'), false, 'Export case'); }
}
async function prepareFullRoomReconstruction() {
  if (state.preparingFusion || state.importing || roomVideoRecorder.active) return;
  const eligible = realRoomFrames(state.frames);
  if (eligible.length < 3) {
    toast('Capture at least three overlapping views before reconstructing a room.');
    return;
  }
  state.preparingFusion = true; updateFrameControls();
  const status = $('fusion-status');
  status.textContent = 'Preparing every captured view in this case for one registered 3D room…';
  try {
    const { zipSync, strToU8 } = await fflate();
    const result = await buildRoomReconstructionCase(state.frames, {
      zipSync, strToU8, clues: state.clues,
      onProgress: ({ stage, index, count, maxEdge }) => {
        status.textContent = stage === 'zipping'
          ? `Packaging ${count} overlapping frames…`
          : `Fitting ${index} / ${count} frames into the GPU upload budget (up to ${maxEdge}px)…`;
      }
    });
    const blob = new Blob([result.archive], { type: 'application/zip' });
    download(blob, `braindance-one-room-${new Date().toISOString().slice(0, 10)}.zip`);
    state.preparedFusionSignature = eligible.map(frame => frame.id).join('|');
    const size = (result.bytes / 1024 / 1024).toFixed(1);
    status.textContent = `Ready: ${result.frameCount} overlapping views in a ${size} MiB ZIP${result.adjusted ? ` (resized to at most ${result.adjusted.maxEdge}px to meet the upload limit)` : ' at original captured resolution'}. Open the private GPU studio, import this ZIP, and submit the frames. No GPU job has been started here.`;
    toast(`Prepared all ${result.frameCount} frames for one 3D scene. Open the private GPU studio to reconstruct them.`, 9000);
  } catch (error) {
    state.preparedFusionSignature = null;
    status.textContent = `Could not prepare the full room: ${error.message}`;
    toast(status.textContent, 10000);
  } finally {
    state.preparingFusion = false; updateFrameControls();
  }
}
function validateClues(clues) {
  if (!Array.isArray(clues) || clues.length > 2000) throw new Error('Invalid or oversized clue list.');
  return clues.map(c => {
    if (!c || typeof c.id !== 'string' || typeof c.sceneId !== 'string' || !Array.isArray(c.position) || c.position.length !== 3 || !c.position.every(n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e10)) throw new Error('Invalid clue anchor.');
    if (c.uv && (!Array.isArray(c.uv) || c.uv.length !== 2 || !c.uv.every(v => Number.isFinite(v) && v >= 0 && v <= 1))) throw new Error('Invalid image anchor.');
    let selection;
    if (c.selection) {
      const mask = decodeSelection(c.selection);
      if (!c.uv || !mask.data.some(Boolean)) throw new Error('An object outline needs a valid image anchor and selected pixels.');
      const method = ['manual-brush', 'mediapipe', 'mediapipe-with-manual-edits'].includes(c.selection.method) ? c.selection.method : 'manual-brush';
      selection = encodeSelection(mask, { method, ...(method.startsWith('mediapipe') ? { model: 'MagicTouch', sdkVersion: String(c.selection.sdkVersion || 'imported').slice(0, 32) } : {}) });
    }
    return { ...c, selection, title: String(c.title || 'Untitled clue').slice(0, 80), note: String(c.note || '').slice(0, 2000), kind: kindLabels[c.kind] ? c.kind : 'observation' };
  });
}
async function importCaseZip(file) {
  if (file.size > MAX_ZIP_BYTES) throw new Error('Case ZIPs must be smaller than 180 MB.');
  const { unzipSync, strFromU8 } = await fflate();
  let expandedBytes = 0; let entriesCount = 0;
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: entry => {
    expandedBytes += entry.originalSize; entriesCount++;
    if (expandedBytes > MAX_ZIP_BYTES || entriesCount > 200 || entry.name.includes('..') || entry.name.startsWith('/') || entry.name.includes('\\')) throw new Error('Unsafe or oversized case archive.');
    return true;
  } });
  if (!entries['case.json'] || entries['case.json'].length > 4 * 1024 * 1024) throw new Error('A valid case.json is required.');
  const manifest = JSON.parse(strFromU8(entries['case.json']));
  if (manifest.format !== 'braindance-case' || manifest.version !== 1 || !Array.isArray(manifest.frames) || manifest.frames.length > MAX_FRAMES) throw new Error('This is not a supported Braindance case.');
  const clues = validateClues(manifest.clues);
  const frames = [];
  for (const record of manifest.frames) {
    if (!record || typeof record.id !== 'string' || !entries[record.imagePath]) throw new Error('A captured frame is missing.');
    const dataUrl = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(new Blob([entries[record.imagePath]], { type: 'image/jpeg' })); });
    const img = new Image(); img.src = dataUrl; await img.decode();
    const frame = { id: record.id, name: String(record.name || 'Imported frame').slice(0, 100), width: img.naturalWidth, height: img.naturalHeight, dataUrl, createdAt: record.createdAt, source: record.source, time: Number.isFinite(record.time) ? record.time : undefined };
    if (record.depth) {
      const d = record.depth; const bytes = entries[d.path];
      if (!Number.isInteger(d.width) || !Number.isInteger(d.height) || d.width < 1 || d.height < 1 || d.width * d.height > 1024 * 1024 || !bytes || bytes.byteLength !== d.width * d.height * 4) throw new Error('Invalid depth data.');
      const values = new Float32Array(bytes.slice().buffer);
      if (!values.every(v => Number.isFinite(v) && v >= 0 && v <= 1)) throw new Error('Invalid depth values.');
      frame.depth = { values, width: d.width, height: d.height, model: String(d.model || 'imported'), backend: String(d.backend || 'imported') };
    }
    frames.push(frame);
  }
  let model = null;
  if (manifest.model) { const meta = manifest.model; const bytes = entries[meta.path]; const gaussian = meta.format === 'gaussian-splat'; const allowed = gaussian ? /\.(ply|spz|splat|ksplat)$/i : /\.(ply|glb)$/i; if (!bytes || bytes.length > 80 * 1024 * 1024 || !allowed.test(meta.name)) throw new Error('Invalid imported scene.'); const report = meta.reconstructionReport; if (report != null && (typeof report !== 'object' || Array.isArray(report) || JSON.stringify(report).length > 256 * 1024)) throw new Error('Invalid reconstruction report.'); model = { id: String(meta.id), name: String(meta.name), format: gaussian ? 'gaussian-splat' : 'geometry', buffer: bytes.slice().buffer, reconstructionReport: report || null }; }
  if (model && manifest.model.ariaTrajectoryPath) {
    const bytes = entries[manifest.model.ariaTrajectoryPath];
    if (!bytes || bytes.length > 12 * 1024 * 1024) throw new Error('Invalid Aria trajectory in this case.');
    const trajectory = JSON.parse(strFromU8(bytes)); validateTrajectory(trajectory); model.ariaTrajectory = trajectory;
  }
  await restoreCase({ ...manifest, frames, clues, model });
  toast('Case opened. Its images and clues are available locally.');
}
function deviceDatabase() {
  return new Promise((resolve, reject) => { const request = indexedDB.open('braindance-local', 1); request.onupgradeneeded = () => request.result.createObjectStore('cases'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
}
async function saveDevice() {
  try {
    const db = await deviceDatabase(); const data = { ...baseManifest(), frames: state.frames, clues: state.clues, model: state.model };
    await new Promise((resolve, reject) => { const tx = db.transaction('cases', 'readwrite'); tx.objectStore('cases').put(data, 'current'); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error('Save aborted')); });
    db.close(); state.dirty = false; $('restore-device').hidden = false; toast('Case saved on this device. Export a ZIP for a portable backup.');
  } catch (error) { toast(`Could not save locally: ${error.message}. Export a case ZIP instead.`, 9000); }
}
async function readDevice() {
  const db = await deviceDatabase();
  const value = await new Promise((resolve, reject) => { const r = db.transaction('cases').objectStore('cases').get('current'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); }); db.close(); return value;
}
async function restoreCase(data) {
  stopPlayback(); stopAuto(); estimator.terminate(); state.loadToken++;
  state.frames = data.frames; state.clues = validateClues(data.clues); state.model = data.model || null; state.selectedId = null;
  if (data.settings) { $('fov').value = Math.max(35, Math.min(100, Number(data.settings.fov) || 60)); $('relief').value = Math.max(.2, Math.min(1.8, Number(data.settings.relief) || 1)); }
  $('fov-value').textContent = `${$('fov').value}°`; $('relief-value').textContent = `${Number($('relief').value).toFixed(2)}×`;
  if (data.activeScene?.kind === 'model' && state.model && viewer) {
    (state.model.format === 'gaussian-splat' ? await viewer.loadSplat(new File([state.model.buffer], state.model.name)) : await viewer.loadModel(new File([state.model.buffer], state.model.name))); state.sceneKind = 'model'; state.sceneId = state.model.id;
    $('scene-eyebrow').textContent = state.model.format === 'gaussian-splat' ? 'GAUSSIAN-SPLAT MEMORY' : 'IMPORTED SCAN'; $('scene-title').textContent = state.model.name;
    $('geometry-kind').textContent = state.model.format === 'gaussian-splat' ? 'Gaussian splat · photographic appearance' : 'Imported geometry · scale from source';
    $('geometry-note').textContent = state.model.format === 'gaussian-splat' ? 'Ray-splat clue placement is approximate; this representation is not a calibrated mesh.' : 'Clues attach to this scan. Its units come from the source.';
    describeAriaModel(state.model);
    $('clue-editor').hidden = true; setPinMode(false); renderFrames(); renderClues();
  } else if (data.activeScene?.kind === 'frame' && state.frames.length) await showFrame(state.frames.find(f => f.id === data.activeScene.frameId)?.id || state.frames[0].id);
  else showDemo();
  state.dirty = false;
}

// All camera and model work starts with an explicit user action.
$('select-object').addEventListener('click', () => openObjectSelection());
$('edit-selection').addEventListener('click', () => openObjectSelection(true));
$('camera-toggle').addEventListener('click', () => state.stream ? stopCamera() : startCamera());
$('camera-select').addEventListener('change', () => startCamera($('camera-select').value));
$('capture-frame').addEventListener('click', captureFrame);
$('record-video').addEventListener('click', () => {
  if (roomVideoRecorder.active) {
    stopRecordingFrameSampling();
    roomVideoRecorder.stop();
    $('record-status').textContent = 'Finalizing the video and its live keyframes…';
    updateFrameControls();
    return;
  }
  if (!state.stream || state.frames.length >= MAX_FRAMES - 2) {
    toast('Enable the camera and leave room for at least three video frames.');
    return;
  }
  stopAuto(); stopPlayback();
  try {
    roomVideoRecorder.start(state.stream);
    recordingFrameStart = Date.now();
    recordingFrames = [];
    grabRecordingFrame();
    recordingFrameTimer = setInterval(grabRecordingFrame, 1250);
    state.lastVideo = null;
    $('download-video').hidden = true;
    updateFrameControls();
  } catch (error) {
    $('record-status').textContent = error.message;
    toast(error.message, 8000);
    updateFrameControls();
  }
});
$('download-video').addEventListener('click', () => {
  if (!state.lastVideo) return;
  download(state.lastVideo, state.lastVideo.name);
});
window.addEventListener('pagehide', () => { stopRecordingFrameSampling(); roomVideoRecorder.dispose(); });
$('auto-capture').addEventListener('click', () => {
  if (state.autoTimer) { stopAuto(); toast('Sweep paused. Your captured views are in the timeline.'); return; }
  if (!state.stream || state.frames.length >= MAX_FRAMES) return;
  state.autoTimer = setInterval(captureFrame, 2000); $('auto-capture').textContent = 'Stop sweep'; $('auto-capture').setAttribute('aria-pressed', 'true'); captureFrame();
  toast('Capturing one frame every 2 seconds. Move slowly between viewpoints.');
});
$('import-images').addEventListener('click', () => $('images-input').click());
$('images-input').addEventListener('change', () => importMedia([...$('images-input').files]));
$('estimate-depth').addEventListener('click', estimateDepth);
$('fusion-prepare').addEventListener('click', prepareFullRoomReconstruction);
$('sample-frame').addEventListener('click', async () => {
  if (!viewer || state.importing || state.frames.length >= MAX_FRAMES) { toast('The viewer must be ready and the case must have fewer than 60 frames.'); return; }
  stopPlayback(); showDemo();
  try {
    const img = new Image(); img.src = viewer.screenshot(); await img.decode();
    const frame = { id: id('frame'), name: 'Fictional sample frame', createdAt: new Date().toISOString(), source: 'fictional-demo-render', ...imageFromSource(img, img.naturalWidth, img.naturalHeight) };
    state.frames.push(frame); changed(); renderFrames(); await showFrame(frame.id);
    toast('Sample frame ready. Choose Estimate this frame to try local depth inference.');
  } catch (error) { toast(`Could not capture the sample: ${error.message}`); }
});
$('cancel-depth').addEventListener('click', () => estimator.terminate());
$('show-demo').addEventListener('click', showDemo);
$('show-model').addEventListener('click', showRetainedModel);
$('play-frames').addEventListener('click', togglePlayback);
$('relief').addEventListener('input', () => { $('relief-value').textContent = `${Number($('relief').value).toFixed(2)}×`; viewer?.setRelief(Number($('relief').value)); syncPins(); changed(); });
$('fov').addEventListener('input', () => { $('fov-value').textContent = `${$('fov').value}°`; viewer?.setFov(Number($('fov').value)); syncPins(); changed(); });
$('reset-view').addEventListener('click', () => viewer?.resetView());
$('pin-mode').addEventListener('click', () => { if (viewer) setPinMode(!state.pinMode); });
$('close-editor').addEventListener('click', closeEditor);
$('save-clue').addEventListener('click', () => {
  const clue = state.clues.find(c => c.id === state.selectedId); if (!clue) return;
  clue.title = $('clue-title').value.trim() || 'Untitled clue'; clue.kind = $('clue-kind').value; clue.note = $('clue-note').value.trim(); clue.updatedAt = new Date().toISOString(); changed(); renderClues(); toast('Clue updated. Save or export your case to keep it.');
});
$('delete-clue').addEventListener('click', () => { if (!state.selectedId) return; state.clues = state.clues.filter(c => c.id !== state.selectedId); changed(); closeEditor(); toast('Clue removed.'); });
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => { document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b === button))); viewer?.setStyle(button.dataset.view); }));
const openGuide = () => $('guide-dialog').showModal();
$('guide-button').addEventListener('click', openGuide); $('full-room-guide').addEventListener('click', openGuide); $('close-guide').addEventListener('click', () => $('guide-dialog').close());
$('guide-dialog').addEventListener('click', event => { if (event.target === $('guide-dialog')) { const r = $('guide-dialog').getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) $('guide-dialog').close(); } });
$('import-splat').addEventListener('click', () => $('splat-input').click());
$('splat-import-panel').addEventListener('click', () => $('splat-input').click());
$('splat-input').addEventListener('change', async () => {
  const file = $('splat-input').files[0]; if (!file) return;
  busyButton($('import-splat'), true, 'Opening splat…');
  busyButton($('splat-import-panel'), true, 'Opening splat…');
  try { await loadSplatFile(file); }
  catch (error) { $('splat-status').textContent = error.message; toast('Gaussian splat import failed: ' + error.message, 10000); }
  finally { busyButton($('import-splat'), false, 'Import Gaussian splat'); busyButton($('splat-import-panel'), false, 'Open a trained Gaussian splat'); $('splat-input').value = ''; }
});
$('openai-open').addEventListener('click', async () => {
  busyButton($('openai-open'), true, 'Opening two-photo studio…');
  try {
    if (!openaiComparisonPromise) {
      openaiComparisonPromise = import('./openai-scene-client.js')
        .then(m => m.installOpenAIComparison({
          getFrames: () => state.frames,
          onUseScene: async file => {
            await loadModelFile(file);
            if (state.model) {
              state.model.provenance = 'OpenAI visual inference from selected reference frames; not measured';
              $('scene-eyebrow').textContent = 'OPENAI MULTI-FRAME INFERENCE';
              $('scene-title').textContent = 'Inferred room from reference images';
              $('geometry-kind').textContent = 'OpenAI visual inference · illustrative Three.js geometry';
              $('geometry-note').textContent = 'Furniture shapes and spatial layout were inferred, not surveyed. Select and annotate objects; verify interpretations against the original photographs.';
            }
          },
          onUseSplat: async file => {
            // Import the original splat, not a fake mesh conversion. The main
            // Braindance viewer owns clue anchors and portable case exports.
            await loadSplatFile(file);
          }
        }))
        .catch(error => { openaiComparisonPromise = null; throw error; });
    }
    (await openaiComparisonPromise).open();
  } catch(error) {
    toast('Could not open the OpenAI scene comparison: ' + error.message, 9000);
  } finally { busyButton($('openai-open'), false, 'Scene reconstruction w/ OpenAI'); }
});
$('import-model').addEventListener('click', () => $('model-input').click());
$('model-input').addEventListener('change', async () => { const file = $('model-input').files[0]; if (!file) return; busyButton($('import-model'), true, 'Loading…'); try { await loadModelFile(file); } catch (error) { toast(`Scan import failed: ${error.message}`, 9000); } finally { busyButton($('import-model'), false, 'Import scan'); $('model-input').value = ''; } });
$('export-case').addEventListener('click', exportCase);
$('import-case').addEventListener('click', () => $('case-input').click());
$('case-input').addEventListener('change', async () => { const file = $('case-input').files[0]; if (!file) return; if (state.dirty && !window.confirm('Replace the current case with this ZIP? Export or save your current case first if you want to keep it.')) { $('case-input').value = ''; return; } try { await importCaseZip(file); } catch (error) { toast(`Could not open this case: ${error.message}`, 10000); } finally { $('case-input').value = ''; } });
$('save-device').addEventListener('click', saveDevice);
$('restore-device').addEventListener('click', async () => { if (state.dirty && !window.confirm('Replace the current case with the case saved on this device?')) return; try { const data = await readDevice(); if (data) { await restoreCase(data); toast('Saved case restored.'); } } catch (error) { toast(`Could not restore: ${error.message}`, 9000); } });
$('export-cloud').addEventListener('click', async () => { if (!viewer) return; try { const blob = await viewer.exportPLY(); if (!blob) throw new Error('No exportable geometry in this view.'); download(blob, state.sceneKind === 'frame' ? 'estimated-frame.ply' : state.sceneKind === 'demo' ? 'fictional-demo-room.ply' : 'room-scan.ply'); toast('PLY exported. Case notes are included separately in Export case.'); } catch (error) { toast(`Could not export PLY: ${error.message}`); } });
window.addEventListener('keydown', event => { if (event.key === 'Escape') setPinMode(false); });
window.addEventListener('pagehide', () => { stopCamera(); estimator.terminate(); selectionDialog.segmenter.cancel(); });
window.addEventListener('beforeunload', event => { if (state.dirty && (state.frames.length || state.model || state.clues.some(c => c.provenance === 'user-authored'))) { event.preventDefault(); event.returnValue = ''; } });

async function init() {
  cloudPanel = installCloudPanel({
    getFrames: () => state.frames,
    notify: toast,
    buildArchive: async frames => {
      const { zipSync } = await fflate();
      const entries = {};
      frames.forEach((frame, index) => { entries[`images/frame-${String(index + 1).padStart(4, '0')}.jpg`] = decodeDataUrl(frame.dataUrl); });
      return zipSync(entries, { level: 0 });
    },
    loadModel: async (file, report) => {
      await loadModelFile(file);
      if (state.model) state.model.reconstructionReport = report || null;
      $('scene-eyebrow').textContent = 'RECONSTRUCTED ROOM';
      $('geometry-kind').textContent = 'Multi-view reconstruction · relative scale';
      $('geometry-note').textContent = 'Recovered camera geometry. Source-frame clues remain on their frames; add clues to this shared room.';
    }
  });
  try {
    const module = await import('./viewer.js'); demoClues = module.DEMO_CLUES || [];
    state.clues = demoClues.map(c => ({ ...c, sceneId: 'demo-room-v1', provenance: 'fictional-demo', position: [...c.position] }));
    viewer = new module.BraindanceViewer($('scene'), { onPlace: placeClue, onSelect: clueId => selectClue(clueId), onStats: stats => { if (stats.mode === 'error') { toast(stats.message, 12000); return; } const count = stats.points || stats.count; $('point-count').textContent = count ? `${Number(count).toLocaleString()} ${stats.mode === 'points' ? 'points' : 'vertices'}` : 'THREE.JS SCENE'; if (stats.software) $('software-badge').hidden = false; } });
    $('software-badge').hidden = !viewer.softwarePreview;
    showDemo();
    ariaPanel = installAriaScenes({
      onBegin: () => { stopPlayback(); stopAuto(); viewer?.cancelPendingLoad(); return ++state.loadToken; },
      onLoad: loadAriaScene,
      onCancel: token => { if (token === state.loadToken) { ++state.loadToken; viewer?.cancelPendingLoad(); } },
      onTime: (time, sceneId) => { if (state.sceneId === ariaSceneId(sceneId)) viewer?.setAriaTime(time); }
    });
  } catch (error) { $('scene-error').hidden = false; $('scene-error-text').textContent = `${error.message}. Make sure WebGL and hardware acceleration are enabled and the Three.js CDN is reachable. Camera capture and case export remain available.`; console.error('Viewer startup:', error); }
  try { const saved = await readDevice(); $('restore-device').hidden = !saved; } catch { /* Private browsing can disable IndexedDB; portable ZIP export remains available. */ }
}
init();
