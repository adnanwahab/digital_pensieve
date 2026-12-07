const GB = 1e9;

export function formatBytes(bytes) {
  const value = Math.max(0, Number(bytes) || 0);
  if (value >= GB) return `${(value / GB).toFixed(2)} GB`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(1)} MB`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)} KB`;
  return `${value} B`;
}

export function formatAriaTime(seconds) {
  const n = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${Math.floor(n / 60).toString().padStart(2, '0')}:${(n % 60).toString().padStart(2, '0')}`;
}

export function ariaSceneId(id) { return `aria-v0.2:${id}`; }

// Aria world coordinates use Z up. The investigation viewer uses Y up.
// This rigid rotation preserves distances and produces stable clue anchors.
export function ariaToViewer(x, y, z) { return [x, z, -y]; }

export function pointsToPLY(buffer) {
  if (!(buffer instanceof ArrayBuffer) || !buffer.byteLength || buffer.byteLength % 12 || buffer.byteLength > 24 * 1024 * 1024) {
    throw new Error('The prepared point preview is empty, oversized, or malformed.');
  }
  const source = new DataView(buffer), count = buffer.byteLength / 12;
  let minHeight = Infinity, maxHeight = -Infinity;
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) {
      const n = source.getFloat32(i * 12 + k * 4, true);
      if (!Number.isFinite(n) || Math.abs(n) > 1e8) throw new Error('The point preview contains invalid coordinates.');
    }
    const height = source.getFloat32(i * 12 + 8, true);
    minHeight = Math.min(minHeight, height); maxHeight = Math.max(maxHeight, height);
  }
  const header = new TextEncoder().encode(`ply\nformat binary_little_endian 1.0\ncomment AriaScenes v0.2 measured sparse SLAM preview; color encodes height, not RGB\ncomment Source Z-up meters rotated to viewer Y-up: x,z,-y\nelement vertex ${count}\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n`);
  const bytes = new Uint8Array(header.length + count * 15); bytes.set(header);
  const out = new DataView(bytes.buffer);
  for (let i = 0; i < count; i++) {
    const x = source.getFloat32(i * 12, true), y = source.getFloat32(i * 12 + 4, true), z = source.getFloat32(i * 12 + 8, true);
    const offset = header.length + i * 15;
    out.setFloat32(offset, x, true); out.setFloat32(offset + 4, z, true); out.setFloat32(offset + 8, -y, true);
    const t = (z - minHeight) / Math.max(.001, maxHeight - minHeight);
    bytes[offset + 12] = Math.round(74 + t * 131);
    bytes[offset + 13] = Math.round(164 + t * 49);
    bytes[offset + 14] = Math.round(167 + t * 71);
  }
  return bytes.buffer;
}

export function validateTrajectory(data) {
  if (!data || !Array.isArray(data.samples) || data.samples.length > 30000) throw new Error('The trajectory preview is malformed.');
  let last = -Infinity;
  for (const row of data.samples) {
    if (!Array.isArray(row) || row.length < 4 || !row.slice(0, 4).every(Number.isFinite) || row[0] < 0 || row[0] < last) throw new Error('The trajectory contains invalid timestamps or positions.');
    last = row[0];
  }
  return data.samples;
}

export function trajectoryAt(samples, seconds) {
  if (!samples.length) return null;
  const time = Math.max(0, Number(seconds) || 0);
  let lo = 0, hi = samples.length - 1;
  if (time <= samples[0][0]) return samples[0].slice(1, 4);
  if (time >= samples[hi][0]) return samples[hi].slice(1, 4);
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (samples[mid][0] <= time) lo = mid; else hi = mid; }
  const a = samples[lo], b = samples[hi], t = (time - a[0]) / Math.max(1e-9, b[0] - a[0]);
  return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * t);
}
