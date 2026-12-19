// This SDK/model pair uses the verified 0.10.32 keypoint API. It intentionally
// does not depend on the changing @latest InteractiveSegmenter API.
export const SEGMENTER_VERSION = '0.10.32';
export const MAX_MASK_EDGE = 512;

export function encodeSelection(mask, metadata = {}) {
  const { width, height, data } = mask;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > MAX_MASK_EDGE || height > MAX_MASK_EDGE || data.length !== width * height) throw new Error('Invalid selection dimensions.');
  const bytes = new Uint8Array(Math.ceil(data.length / 8));
  for (let i = 0; i < data.length; i++) if (data[i]) bytes[i >> 3] |= 1 << (i & 7);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return { ...metadata, version: 1, encoding: 'bitset-base64', width, height, bits: btoa(binary) };
}

export function decodeSelection(selection) {
  if (!selection || selection.version !== 1 || selection.encoding !== 'bitset-base64') throw new Error('Unsupported object selection.');
  const { width, height, bits } = selection;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > MAX_MASK_EDGE || height > MAX_MASK_EDGE || typeof bits !== 'string' || bits.length > 44000) throw new Error('Invalid object selection size.');
  const binary = atob(bits);
  if (binary.length !== Math.ceil(width * height / 8)) throw new Error('Invalid object selection data.');
  const data = new Uint8Array(width * height);
  for (let i = 0; i < data.length; i++) data[i] = (binary.charCodeAt(i >> 3) >> (i & 7)) & 1;
  return { width, height, data };
}

export class ObjectSegmenter {
  constructor() { this.worker = null; this.pending = null; this.sequence = 0; }
  get busy() { return Boolean(this.pending); }

  async segment(image, uv, onProgress = () => {}) {
    if (this.pending) throw new Error('A selection is already processing.');
    if (!window.Worker || !window.OffscreenCanvas || !window.createImageBitmap) throw new Error('This browser cannot run MediaPipe in a worker. Use the manual brush instead.');
    const bitmap = await createImageBitmap(image);
    return new Promise((resolve, reject) => {
      if (!this.worker) {
        // A classic worker allows MediaPipe's pinned Wasm loader to importScripts.
        this.worker = new Worker(new URL('./selection-worker.js', import.meta.url));
        this.worker.onmessage = ({ data }) => {
          const pending = this.pending;
          if (!pending || data.id !== pending.id) return;
          if (data.type === 'progress') { pending.onProgress(data.message); return; }
          clearTimeout(pending.timer); this.pending = null;
          if (data.type === 'result') pending.resolve({ width: data.width, height: data.height, data: new Uint8Array(data.buffer) });
          else { this.worker.terminate(); this.worker = null; pending.reject(new Error(data.message || 'MediaPipe could not select this object.')); }
        };
        this.worker.onerror = () => this.cancel('MediaPipe could not start. Check that model downloads and graphics are available, or use the manual brush.');
      }
      const id = ++this.sequence;
      const timer = setTimeout(() => this.cancel('MediaPipe timed out. Try again or use the manual brush.'), 120000);
      this.pending = { id, resolve, reject, onProgress, timer };
      this.worker.postMessage({ id, type: 'segment', image: bitmap, uv }, [bitmap]);
    });
  }

  cancel(message = 'Selection cancelled.') {
    if (this.pending) { clearTimeout(this.pending.timer); this.pending.reject(new Error(message)); this.pending = null; }
    this.worker?.terminate(); this.worker = null;
  }
}

/** Paused-image editor. The manual brush is an authored mask, never ML output. */
export class SelectionDialog {
  constructor({ onApply = () => {} } = {}) {
    this.onApply = onApply; this.segmenter = new ObjectSegmenter();
    this.dialog = document.getElementById('selection-dialog');
    this.canvas = document.getElementById('selection-canvas');
    this.context = this.canvas.getContext('2d');
    this.status = document.getElementById('selection-status');
    this.mode = 'auto'; this.history = []; this.ticket = 0; this.processing = false;
    document.getElementById('close-selection').addEventListener('click', () => this.dialog.close());
    this.dialog.addEventListener('close', () => { this.ticket++; this.segmenter.cancel(); this.processing = false; this.stroke = null; });
    document.querySelectorAll('[data-selection-mode]').forEach(button => button.addEventListener('click', () => this.setMode(button.dataset.selectionMode)));
    document.getElementById('selection-clear').addEventListener('click', () => { if (!this.mask || this.processing) return; this.remember(); this.mask.data.fill(0); this.method = 'manual-brush'; this.draw(); });
    document.getElementById('selection-undo').addEventListener('click', () => { if (!this.history.length || this.processing) return; const previous = this.history.pop(); this.mask = previous.mask; this.method = previous.method; this.draw(); });
    document.getElementById('selection-apply').addEventListener('click', () => this.apply());
    this.canvas.addEventListener('pointerdown', event => this.pointerDown(event));
    this.canvas.addEventListener('pointermove', event => this.pointerMove(event));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) this.canvas.addEventListener(type, () => { this.stroke = null; });
    this.setMode('auto');
  }

  async open(frame, selection = null) {
    const ticket = ++this.ticket;
    this.segmenter.cancel(); this.processing = false; this.frameId = frame.id;
    this.mask = null; this.image = null; this.history = []; this.stroke = null;
    this.method = 'manual-brush'; this.seed = null;
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    document.getElementById('selection-summary').textContent = 'No pixels selected';
    this.status.textContent = 'Opening the captured frame…';
    this.dialog.showModal(); this.refreshButtons();
    const image = new Image(); image.src = frame.dataUrl;
    try { await image.decode(); } catch { if (ticket === this.ticket) this.status.textContent = 'This image could not be opened.'; return; }
    if (ticket !== this.ticket || !this.dialog.open) return;
    this.image = image;
    const scale = Math.min(1, MAX_MASK_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale)), height = Math.max(1, Math.round(image.naturalHeight * scale));
    this.mask = selection ? decodeSelection(selection) : { width, height, data: new Uint8Array(width * height) };
    this.method = selection?.method || 'manual-brush';
    this.canvas.width = this.mask.width; this.canvas.height = this.mask.height;
    this.setMode(selection ? 'paint' : 'auto');
    this.status.textContent = selection ? 'Refine the saved outline with the brush, then update the clue.' : 'Click inside an object for MediaPipe selection, or choose Paint for a manual outline.';
    this.draw();
  }

  setMode(mode) {
    if (this.processing) return;
    this.mode = ['auto', 'paint', 'erase'].includes(mode) ? mode : 'auto';
    document.querySelectorAll('[data-selection-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.selectionMode === this.mode)));
    document.getElementById('selection-brush-controls').hidden = this.mode === 'auto';
    if (this.image) this.status.textContent = this.mode === 'auto' ? 'Click inside the object. Each click makes a fresh model selection; use Paint or Erase to refine it.' : `${this.mode === 'paint' ? 'Paint' : 'Erase'} the selected area. Brush edits are authored by you.`;
  }

  remember() {
    this.history.push({ mask: { width: this.mask.width, height: this.mask.height, data: this.mask.data.slice() }, method: this.method });
    if (this.history.length > 12) this.history.shift();
  }

  position(event) {
    const rect = this.canvas.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)), Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))];
  }

  async pointerDown(event) {
    if (!this.mask || !this.image || this.processing || event.button !== 0) return;
    event.preventDefault(); const uv = this.position(event);
    if (this.mode === 'auto') { await this.infer(uv); return; }
    this.remember(); this.stroke = uv; this.canvas.setPointerCapture(event.pointerId); this.paint(uv, uv);
  }

  pointerMove(event) {
    if (!this.stroke || this.processing) return;
    const uv = this.position(event); this.paint(this.stroke, uv); this.stroke = uv;
  }

  paint(from, to) {
    const { width, height, data } = this.mask;
    const radius = Number(document.getElementById('selection-brush-size').value) / 2;
    const x0 = from[0] * width, y0 = from[1] * height, x1 = to[0] * width, y1 = to[1] * height;
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / Math.max(1, radius / 2)));
    for (let s = 0; s <= steps; s++) {
      const cx = x0 + (x1 - x0) * s / steps, cy = y0 + (y1 - y0) * s / steps;
      for (let y = Math.max(0, Math.floor(cy - radius)); y <= Math.min(height - 1, Math.ceil(cy + radius)); y++) for (let x = Math.max(0, Math.floor(cx - radius)); x <= Math.min(width - 1, Math.ceil(cx + radius)); x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2) data[y * width + x] = this.mode === 'erase' ? 0 : 1;
      }
    }
    this.method = this.method.startsWith('mediapipe') ? 'mediapipe-with-manual-edits' : 'manual-brush';
    this.draw();
  }

  async infer(uv) {
    const ticket = this.ticket; this.processing = true; this.seed = uv;
    this.status.textContent = 'Starting local object selection…'; this.refreshButtons();
    try {
      const result = await this.segmenter.segment(this.image, uv, message => { if (ticket === this.ticket) this.status.textContent = message; });
      if (ticket !== this.ticket || !this.dialog.open) return;
      this.remember(); this.mask = result; this.method = 'mediapipe';
      this.canvas.width = result.width; this.canvas.height = result.height;
      this.status.textContent = 'MediaPipe outline ready. Paint or Erase to refine it, then use it as a clue.';
      this.draw();
    } catch (error) {
      if (ticket !== this.ticket || !this.dialog.open) return;
      this.processing = false; this.setMode('paint');
      this.status.textContent = `${error.message} Manual painting is available; no automatic outline was substituted.`;
    } finally { if (ticket === this.ticket) { this.processing = false; this.refreshButtons(); } }
  }

  draw() {
    if (!this.image || !this.mask) return;
    const { width, height, data } = this.mask;
    this.canvas.width = width; this.canvas.height = height;
    this.context.drawImage(this.image, 0, 0, width, height);
    const overlay = new ImageData(width, height);
    for (let i = 0; i < data.length; i++) if (data[i]) { overlay.data[i * 4] = 91; overlay.data[i * 4 + 1] = 241; overlay.data[i * 4 + 2] = 204; overlay.data[i * 4 + 3] = 115; }
    const layer = document.createElement('canvas'); layer.width = width; layer.height = height;
    layer.getContext('2d').putImageData(overlay, 0, 0); this.context.drawImage(layer, 0, 0);
    const count = data.reduce((sum, value) => sum + value, 0);
    document.getElementById('selection-summary').textContent = count ? `${(count / data.length * 100).toFixed(1)}% of image selected · ${this.method === 'manual-brush' ? 'manual outline' : this.method === 'mediapipe' ? 'MediaPipe outline' : 'MediaPipe + your edits'}` : 'No pixels selected';
    this.refreshButtons();
  }

  refreshButtons() {
    document.getElementById('selection-apply').disabled = this.processing || !this.mask?.data.some(Boolean);
    document.getElementById('selection-undo').disabled = this.processing || !this.history.length;
    document.getElementById('selection-clear').disabled = this.processing || !this.mask;
    document.querySelectorAll('[data-selection-mode]').forEach(button => { button.disabled = this.processing || !this.image; });
    this.canvas.setAttribute('aria-busy', String(this.processing));
  }

  apply() {
    if (!this.mask || this.processing) return;
    const { width, height, data } = this.mask;
    let count = 0, cx = 0, cy = 0;
    for (let i = 0; i < data.length; i++) if (data[i]) { count++; cx += i % width; cy += Math.floor(i / width); }
    if (!count) return;
    cx /= count; cy /= count;
    let nearest = 0, distance = Infinity;
    for (let i = 0; i < data.length; i++) if (data[i]) { const d = (i % width - cx) ** 2 + (Math.floor(i / width) - cy) ** 2; if (d < distance) { distance = d; nearest = i; } }
    const uv = [(nearest % width + .5) / width, (Math.floor(nearest / width) + .5) / height];
    const selection = encodeSelection(this.mask, { method: this.method, ...(this.method.startsWith('mediapipe') ? { model: 'MagicTouch', sdkVersion: SEGMENTER_VERSION } : {}) });
    const result = { frameId: this.frameId, selection, uv };
    this.dialog.close(); this.onApply(result);
  }
}
