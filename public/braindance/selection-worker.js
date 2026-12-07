/* All image processing stays in this worker. Only SDK/model files download. */
const SDK = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/magic_touch.tflite';
let segmenter = null;
let busy = false;

self.onmessage = async ({ data: request }) => {
  if (request.type !== 'segment') return;
  const { id, image, uv } = request;
  if (busy) { image?.close(); self.postMessage({ id, type: 'error', message: 'A selection is already processing.' }); return; }
  busy = true;
  try {
    if (!Array.isArray(uv) || uv.length !== 2 || !uv.every(v => Number.isFinite(v) && v >= 0 && v <= 1)) throw new Error('Choose a point inside the image.');
    if (!segmenter) {
      const canvas = new OffscreenCanvas(1, 1);
      if (!canvas.getContext('webgl2')) throw new Error('MediaPipe needs WebGL2 for image processing, even with CPU inference. Enable graphics acceleration or use the manual brush.');
      self.postMessage({ id, type: 'progress', message: 'Downloading MediaPipe and the object-selection model. Images stay on this device.' });
      const { FilesetResolver, InteractiveSegmenter } = await import(`${SDK}/vision_bundle.mjs`);
      const vision = await FilesetResolver.forVisionTasks(`${SDK}/wasm`);
      segmenter = await InteractiveSegmenter.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' },
        canvas,
        outputCategoryMask: true,
        outputConfidenceMasks: false,
      });
    }
    self.postMessage({ id, type: 'progress', message: 'Finding the object around your click…' });
    let output;
    segmenter.segment(image, { keypoint: { x: uv[0], y: uv[1] } }, result => {
      const mask = result.categoryMask;
      if (!mask) throw new Error('The model returned no selection. Try another point or use the manual brush.');
      const values = mask.getAsUint8Array();
      const seedX = Math.min(mask.width - 1, Math.floor(uv[0] * mask.width));
      const seedY = Math.min(mask.height - 1, Math.floor(uv[1] * mask.height));
      // MagicTouch's category ordering is model-specific. Select the region at
      // the user's prompt rather than assuming that class 0 or 1 is foreground.
      const selectedClass = values[seedY * mask.width + seedX];
      const scale = Math.min(1, 512 / Math.max(mask.width, mask.height));
      const width = Math.max(1, Math.round(mask.width * scale)), height = Math.max(1, Math.round(mask.height * scale));
      const data = new Uint8Array(width * height);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const sx = Math.min(mask.width - 1, Math.floor((x + .5) * mask.width / width));
        const sy = Math.min(mask.height - 1, Math.floor((y + .5) * mask.height / height));
        data[y * width + x] = values[sy * mask.width + sx] === selectedClass ? 1 : 0;
      }
      output = { width, height, buffer: data.buffer };
    });
    if (!output) throw new Error('The model returned no selection.');
    self.postMessage({ id, type: 'result', ...output }, [output.buffer]);
  } catch (error) { self.postMessage({ id, type: 'error', message: String(error.message || error) }); }
  finally { image?.close(); busy = false; }
};
