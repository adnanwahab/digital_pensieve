/**
 * Optional local single-image depth. Images stay in the worker; only model files
 * are downloaded. This is relative inverse depth, not a room reconstruction.
 */
export class DepthEstimator {
  constructor({ timeoutMs = 240000 } = {}) {
    this.timeoutMs = timeoutMs;
    this.worker = null;
    this.pending = null;
    this.nextId = 1;
  }

  get busy() { return this.pending !== null; }

  _startWorker() {
    if (this.worker) return;
    if (!globalThis.Worker) throw new Error('This browser does not support background depth processing. Import a reconstructed PLY or GLB instead.');
    const worker = new Worker(new URL('./depth-worker.js', import.meta.url), { type: 'module', name: 'braindance-local-depth' });
    this.worker = worker;
    worker.onmessage = ({ data }) => {
      const pending = this.pending;
      if (!pending || data.id !== pending.id) return;
      if (data.type === 'progress') {
        // A UI callback must never prevent completion of the worker request.
        try { pending.onProgress?.({ message: data.message, progress: data.progress }); } catch { /* presentation only */ }
        return;
      }
      if (data.type === 'retry-cpu') {
        if (pending.cpuRetried) {
          this._stop(new Error('Both GPU and CPU depth processing failed. Try a different browser or import a reconstructed scene.'));
          return;
        }
        pending.cpuRetried = true;
        try { pending.onProgress?.({ message: 'Restarting local depth processing on the CPU' }); } catch { /* presentation only */ }
        this.worker.terminate(); this.worker = null;
        try {
          this._startWorker();
          this.worker.postMessage({ type: 'estimate', id: pending.id, dataUrl: pending.dataUrl, forceWasm: true });
        } catch (error) { this._stop(error); }
        return;
      }
      if (data.type === 'result') {
        clearTimeout(pending.timer);
        this.pending = null;
        if (!(data.values instanceof Float32Array) || data.values.length !== data.width * data.height) {
          pending.reject(new Error('The depth model returned an invalid image. Try a different captured frame.'));
          return;
        }
        pending.resolve({ values: data.values, width: data.width, height: data.height, backend: data.backend, model: data.model });
      } else if (data.type === 'error') {
        // Throw away a failed ORT runtime so Retry is a genuinely fresh attempt.
        this._stop(new Error(data.message || 'Depth estimation failed. Your captured frame is still available.'));
      }
    };
    worker.onerror = (event) => {
      event.preventDefault();
      if (this.worker !== worker) return;
      this._stop(new Error('The local depth worker could not run. Check your connection for model downloads, then try again. Captures and clue notes are still available.'));
    };
    worker.onmessageerror = () => {
      if (this.worker === worker) this._stop(new Error('The browser could not receive the depth result. Please try again.'));
    };
  }

  estimate(dataUrl, onProgress) {
    if (this.pending) return Promise.reject(new Error('One depth estimate is already running. Wait for it or cancel before starting another.'));
    if (typeof dataUrl !== 'string' || !/^data:image\/(?:jpeg|png|webp|avif);base64,/i.test(dataUrl)) {
      return Promise.reject(new Error('Choose a captured JPEG, PNG, WebP, or AVIF image first.'));
    }
    if (dataUrl.length > 40000000) return Promise.reject(new Error('This frame is too large. Use an image smaller than 30 MB.'));
    try { this._startWorker(); } catch (error) { return Promise.reject(error); }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this._stop(new Error('Depth estimation timed out. The first model download may be blocked or this device may be too slow. Try again, or import a reconstructed PLY/GLB.')), this.timeoutMs);
      this.pending = { id, resolve, reject, onProgress, timer, dataUrl, cpuRetried: false };
      try { this.worker.postMessage({ type: 'estimate', id, dataUrl }); }
      catch (error) { this._stop(error); }
    });
  }

  _stop(error) {
    const pending = this.pending;
    this.pending = null;
    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.onmessageerror = null;
      this.worker.terminate();
      this.worker = null;
    }
    if (pending) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
  }

  /** Cancel immediately, releasing the model. The instance can be used again. */
  terminate() {
    const error = new Error('Depth estimation cancelled.');
    error.name = 'AbortError';
    this._stop(error);
  }
}
