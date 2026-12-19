// Prepare all real captured frames for one registered, shared-coordinate GPU room.
// This module does not make independent relative-depth planes look like a fused scene.
export const MIN_ROOM_FRAMES = 3;
export const MAX_ROOM_FRAMES = 60;
// The current private gateway accepts up to 64 MiB. Leave room for the manifest
// and ZIP headers; a changed gateway limit is enforced again on submission.
export const RECONSTRUCTION_ZIP_BUDGET = 60 * 1024 * 1024;

export function realRoomFrames(frames) {
  if (!Array.isArray(frames)) return [];
  return frames.filter(frame =>
    frame && typeof frame.id === 'string'
    && frame.source !== 'fictional-demo-render'
    && typeof frame.dataUrl === 'string'
    && frame.dataUrl.startsWith('data:image/jpeg;base64,'));
}

export function roomFrameSummary(frames) {
  const selected = realRoomFrames(frames);
  const videoFrames = selected.filter(frame =>
    frame.source === 'webcam-video' || frame.source === 'video-import').length;
  return {
    count: selected.length,
    videoFrames,
    otherFrames: selected.length - videoFrames,
    ready: selected.length >= MIN_ROOM_FRAMES && selected.length <= MAX_ROOM_FRAMES,
  };
}

function decodeJpegDataUrl(dataUrl) {
  if (!dataUrl.startsWith('data:image/jpeg;base64,')) throw new Error('Expected a JPEG room frame.');
  const binary = atob(dataUrl.slice('data:image/jpeg;base64,'.length));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function reencodeJpeg(dataUrl, maxEdge, quality) {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Cannot prepare the captured images in this browser.');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(value => value ? resolve(value) : reject(new Error('Could not encode a room frame.')), 'image/jpeg', quality);
  });
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * A separate, lightweight case ZIP the private Braindance studio already knows
 * how to import: case.json + images/ + optional source-frame clues.
 * The original full-resolution images, local depth maps and recording are untouched.
 * Re-encode only if the original JPEGs exceed the safe GPU upload budget.
 */
export async function buildRoomReconstructionCase(frames, {
  zipSync, strToU8, clues = [], onProgress = () => {}, encodeJpeg = reencodeJpeg,
  budgetBytes = RECONSTRUCTION_ZIP_BUDGET,
} = {}) {
  const selected = realRoomFrames(frames);
  if (selected.length < MIN_ROOM_FRAMES) throw new Error('Capture at least three overlapping views of the same room.');
  if (selected.length > MAX_ROOM_FRAMES) throw new Error('This demo can reconstruct at most 60 frames per case.');
  if (typeof zipSync !== 'function' || typeof strToU8 !== 'function') throw new Error('ZIP support is unavailable.');
  if (!Number.isSafeInteger(budgetBytes) || budgetBytes < 1024) throw new Error('Invalid upload budget.');

  const imagePayloadBudget = budgetBytes - Math.min(1024 * 1024, Math.floor(budgetBytes / 10));
  let imageBytes = selected.map(frame => decodeJpegDataUrl(frame.dataUrl));
  let size = imageBytes.reduce((sum, bytes) => sum + bytes.byteLength, 0);
  let adjusted = null;
  // Prioritize the original full-quality camera frames. Try progressively
  // smaller encodings only when the server upload would otherwise be rejected.
  if (size > imagePayloadBudget) {
    for (const tier of [{ maxEdge: 1600, quality: .88 }, { maxEdge: 1280, quality: .84 }, { maxEdge: 1024, quality: .8 }]) {
      const prepared = [];
      for (const [index, frame] of selected.entries()) {
        onProgress({ stage: 'optimizing', index: index + 1, count: selected.length, maxEdge: tier.maxEdge });
        prepared.push(await encodeJpeg(frame.dataUrl, tier.maxEdge, tier.quality));
        // Allow the browser to redraw progress while processing large batches.
        if (typeof requestAnimationFrame === 'function' && index % 4 === 0) {
          await new Promise(resolve => requestAnimationFrame(resolve));
        }
      }
      const compressedSize = prepared.reduce((sum, bytes) => sum + bytes.byteLength, 0);
      if (compressedSize <= imagePayloadBudget) {
        imageBytes = prepared; size = compressedSize; adjusted = tier; break;
      }
    }
  }
  if (size > imagePayloadBudget) {
    throw new Error('All frames exceed the private GPU upload limit. Split the walkthrough into smaller cases; no frames were silently discarded.');
  }

  const ids = new Set(selected.map(frame => frame.id));
  const caseClues = Array.isArray(clues)
    ? clues.filter(clue => ids.has(clue?.sceneId) && clue?.provenance !== 'fictional-demo')
    : [];
  const entries = {};
  const manifest = {
    format: 'braindance-case', version: 1,
    createdAt: new Date().toISOString(),
    coordinateNotes: 'Video/photo frames are unregistered source observations. The private GPU studio estimates shared camera poses and returns ONE fused point cloud. This ZIP deliberately omits independent browser depth maps and any previous scene model.',
    activeScene: { kind: 'frame', id: selected[0].id, frameId: selected[0].id },
    settings: { fov: 60, relief: 1 },
    clues: caseClues,
    frames: selected.map((frame, index) => {
      const imagePath = `images/frame-${String(index + 1).padStart(4, '0')}.jpg`;
      entries[imagePath] = imageBytes[index];
      return {
        id: frame.id, name: String(frame.name || `Room frame ${index + 1}`).slice(0, 100),
        createdAt: frame.createdAt || null, source: frame.source,
        width: frame.width, height: frame.height, time: Number.isFinite(frame.time) ? frame.time : undefined,
        imagePath, cameraPose: null, intrinsics: null,
      };
    }),
  };
  const manifestBytes = strToU8(JSON.stringify(manifest));
  if (manifestBytes.byteLength > 4 * 1024 * 1024) {
    throw new Error('Source-frame clue outlines make this compact case too large. Use Export case for your notes, then prepare fewer selected views.');
  }
  entries['case.json'] = manifestBytes;
  entries['README.txt'] = strToU8('BRAINDANCE · ONE 3D ROOM FROM ALL FRAMES\n\nOpen this ZIP in your authenticated private Braindance GPU studio. Choose Upload frames and reconstruct. Each frame is an observation, not a separate 3D scene. The GPU matches features, estimates camera poses, and fuses registered views into a shared colored PLY point cloud. Some frames may not register. The original video is never in this ZIP. The JPEG frames use their original captured resolution when the upload budget permits; otherwise they are explicitly resized. Retain source footage separately. Frame clues remain source-frame annotations, not registered 3D anchors.\n');
  onProgress({ stage: 'zipping', count: selected.length, index: selected.length });
  const archive = zipSync(entries, { level: 0 });
  if (archive.byteLength > budgetBytes) throw new Error('The final ZIP exceeds the GPU upload limit. Split the case into smaller captures.');
  return {
    archive,
    frameCount: selected.length,
    videoFrameCount: selected.filter(frame => frame.source === 'webcam-video' || frame.source === 'video-import').length,
    bytes: archive.byteLength,
    adjusted,
  };
}
