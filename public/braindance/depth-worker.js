/*
 * Depth Anything V2 Small produces RELATIVE inverse depth: high = nearer.
 * Each frame is independently normalized. These arrays have no metric scale,
 * camera pose, or common 3D coordinate frame and must not be silently fused.
 * No image is uploaded. Network requests download the JS runtime and model.
 */
const MODEL = 'onnx-community/depth-anything-v2-small-ONNX';
// The older official export stores the graph and weights in one ONNX file.
// Its q8 graph is the stable CPU fallback and avoids external-data session
// loading differences between browser ONNX Runtime builds.
const CPU_MODEL = 'onnx-community/depth-anything-v2-small';
const RUNTIME = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
let runtime = null;
let estimator = null;
let backend = null;
let activeId = null;
let gpuFailed = false;
let selectedModel = MODEL;
let stage = 'idle';

function setStage(value, message) { stage = value; if (message) progress(message); }

function progress(message, value) {
  if (activeId === null) return;
  const data = { type: 'progress', id: activeId, message };
  if (Number.isFinite(value)) data.progress = Math.max(0, Math.min(100, value));
  self.postMessage(data);
}

function modelProgress(event) {
  if (event.status === 'progress') {
    const file = String(event.file || 'model').split('/').pop();
    progress(`Downloading ${file} for local depth estimation`, Number(event.progress));
  } else if (event.status === 'initiate') {
    progress('Preparing depth model download; your frame stays on this device');
  } else if (event.status === 'ready') {
    progress('Depth model ready');
  }
}

async function getRuntime() {
  if (runtime) return runtime;
  setStage('runtime import', 'Loading the local depth engine');
  runtime = await import(RUNTIME);
  runtime.env.allowLocalModels = false;
  runtime.env.useBrowserCache = true;
  if (runtime.env.backends?.onnx) runtime.env.backends.onnx.logLevel = 'warning';
  // No cross-origin isolation is required for this single-thread WASM path.
  // Keeping the model in this worker avoids blocking the scene UI.
  if (runtime.env.backends?.onnx?.wasm) {
    runtime.env.backends.onnx.wasm.numThreads = 1;
    runtime.env.backends.onnx.wasm.proxy = false;
    runtime.env.backends.onnx.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
  }
  return runtime;
}

async function canUseGPU() {
  if (gpuFailed || !self.navigator?.gpu) return false;
  try { return !!(await self.navigator.gpu.requestAdapter()); }
  catch { return false; }
}

async function loadEstimator(forceWasm = false) {
  if (estimator && (!forceWasm || backend === 'wasm')) return estimator;
  const { pipeline } = await getRuntime();
  if (estimator) {
    try { await estimator.dispose(); } catch { /* free what the runtime can */ }
    estimator = null;
  }
  const useGPU = !forceWasm && await canUseGPU();
  if (useGPU) {
    selectedModel = MODEL;
    setStage('WebGPU model loading', 'Preparing WebGPU depth model; first use downloads model weights');
    try {
      estimator = await pipeline('depth-estimation', MODEL, {
        device: 'webgpu', dtype: 'fp32', progress_callback: modelProgress,
      });
      backend = 'webgpu';
      return estimator;
    } catch (error) {
      console.warn('Braindance depth WebGPU setup failed; switching to WASM', { stage, error: String(error?.message || error), model: selectedModel });
      gpuFailed = true;
      progress('WebGPU is unavailable for this model; preparing the CPU fallback');
    }
  }
  selectedModel = CPU_MODEL;
  setStage('WASM model loading', 'Preparing the CPU depth model; first use downloads about 27 MB of weights');
  estimator = await pipeline('depth-estimation', CPU_MODEL, {
    device: 'wasm', dtype: 'q8', progress_callback: modelProgress,
  });
  backend = 'wasm';
  return estimator;
}

async function readFrame(dataUrl) {
  const { RawImage } = await getRuntime();
  // Data URL fetches never leave the device. Decode in the worker to avoid a
  // hidden DOM image or any camera access in the inference layer.
  const blob = await (await fetch(dataUrl)).blob();
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') {
    return RawImage.read(dataUrl);
  }
  const bitmap = await createImageBitmap(blob);
  try {
    const ratio = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * ratio));
    const height = Math.max(1, Math.round(bitmap.height * ratio));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Image decoding is unavailable in this browser.');
    context.drawImage(bitmap, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height);
    return new RawImage(pixels.data, width, height, 4).rgb();
  } finally { bitmap.close(); }
}

function normalizedDepth(output) {
  const tensor = output?.predicted_depth;
  let source, width, height, channels = 1;
  if (tensor?.data && tensor.dims?.length >= 2) {
    height = Number(tensor.dims.at(-2));
    width = Number(tensor.dims.at(-1));
    source = tensor.data;
  } else if (output?.depth?.data) {
    // The documented depth RawImage is a processed model output, never a
    // substitute based on the source photograph's brightness.
    width = output.depth.width;
    height = output.depth.height;
    channels = output.depth.channels || 1;
    source = output.depth.data;
  }
  if (!source || !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || source.length < width * height * channels) {
    throw new Error('The model returned an unsupported depth map.');
  }

  // Robust percentile scaling removes isolated outliers. It does not supply
  // metric depth or synchronize the scale between separate photographs.
  const samples = [];
  const stride = Math.max(1, Math.floor(width * height / 8192));
  for (let i = 0; i < width * height; i += stride) {
    const value = Number(source[i * channels]);
    if (Number.isFinite(value)) samples.push(value);
  }
  if (samples.length < 4) throw new Error('The model did not return usable depth values. Try a brighter, sharper frame.');
  samples.sort((a, b) => a - b);
  const low = samples[Math.floor((samples.length - 1) * 0.01)];
  const high = samples[Math.ceil((samples.length - 1) * 0.99)];
  const range = high - low;
  if (!Number.isFinite(range) || range < 1e-8) throw new Error('The frame has no usable estimated depth variation. Try a view with more visible objects.');

  const scale = Math.min(1, 320 / Math.max(width, height));
  const outWidth = Math.max(1, Math.round(width * scale));
  const outHeight = Math.max(1, Math.round(height * scale));
  const values = new Float32Array(outWidth * outHeight);
  for (let y = 0; y < outHeight; y++) {
    const sy = Math.min(height - 1, Math.floor((y + 0.5) * height / outHeight));
    for (let x = 0; x < outWidth; x++) {
      const sx = Math.min(width - 1, Math.floor((x + 0.5) * width / outWidth));
      const raw = Number(source[(sy * width + sx) * channels]);
      values[y * outWidth + x] = Number.isFinite(raw) ? Math.max(0, Math.min(1, (raw - low) / range)) : 0;
    }
  }
  return { values, width: outWidth, height: outHeight };
}

function friendlyError(error) {
  const message = String(error?.message || error || 'Unknown error');
  if (/fetch|network|download|404|403|CORS|failed to load/i.test(message)) {
    return 'The local depth model could not download. Check your internet connection or content blocker, then retry. Your image has not been uploaded.';
  }
  if (/memory|allocation|out of bounds|buffer size|OOM/i.test(message)) {
    return 'This device ran out of memory during depth estimation. Close other heavy tabs and retry with a smaller frame, or import a reconstructed PLY/GLB.';
  }
  return `Local depth estimation failed during ${stage} (${backend || 'initialization'}, ${selectedModel.split('/').pop()}): ${message.slice(0, 220)}. Captures and annotations are still available.`;
}

self.onmessage = async ({ data }) => {
  if (data?.type !== 'estimate') return;
  if (activeId !== null) {
    self.postMessage({ type: 'error', id: data.id, message: 'A depth estimate is already running.' });
    return;
  }
  activeId = data.id;
  let output = null;
  try {
    if (typeof data.dataUrl !== 'string' || !/^data:image\/(?:jpeg|png|webp|avif);base64,/i.test(data.dataUrl)) throw new Error('A captured image is required.');
    const pipe = await loadEstimator(Boolean(data.forceWasm));
    setStage('frame decoding', 'Decoding your captured frame locally');
    const input = await readFrame(data.dataUrl);
    setStage(`${backend} inference`, `Estimating relative depth on ${backend === 'webgpu' ? 'WebGPU' : 'the CPU'}; this can take a moment`);
    try { output = await pipe(input); }
    catch (error) {
      if (backend !== 'webgpu') throw error;
      // A rejected ORT inference can poison its serialized session queue.
      // The main thread starts a fresh worker for CPU fallback instead of
      // attempting another session inside this failed runtime instance.
      console.warn('Braindance WebGPU inference failed; requesting fresh CPU worker', { stage, error: String(error?.message || error) });
      self.postMessage({ type: 'retry-cpu', id: activeId });
      return;
    }
    setStage('depth normalization', 'Preparing the estimated depth point cloud');
    const result = normalizedDepth(output);
    self.postMessage({ type: 'result', id: activeId, ...result, backend, model: selectedModel }, [result.values.buffer]);
  } catch (error) {
    console.error('Braindance local depth failure', { stage, backend, model: selectedModel, error: String(error?.message || error), stack: error?.stack || null });
    self.postMessage({ type: 'error', id: activeId, message: friendlyError(error) });
  } finally {
    // Drop per-frame tensors while keeping the downloaded model reusable.
    try { output?.predicted_depth?.dispose?.(); } catch { /* no GPU tensor left */ }
    activeId = null;
  }
};
