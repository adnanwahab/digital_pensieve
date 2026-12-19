// Distinguish a trained Gaussian-splat PLY from an ordinary COLMAP point cloud.
// They both have a .ply extension but require different renderers.
export const MAX_SPLAT_BYTES = 80 * 1024 * 1024;
export function isSplatFilename(name) {
  return typeof name === 'string' && /\.(ply|spz|splat|ksplat)$/i.test(name);
}
export function isGaussianSplatPly(bytes) {
  if (!(bytes instanceof ArrayBuffer) && !ArrayBuffer.isView(bytes)) return false;
  const view = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.byteLength < 100) return false;
  const header = new TextDecoder().decode(view.subarray(0, Math.min(view.length, 65536)));
  if (!header.startsWith('ply\n') && !header.startsWith('ply\r\n')) return false;
  const end = header.indexOf('end_header');
  if (end < 0) return false;
  const lines = header.slice(0, end).split(/\r?\n/);
  const vertex = lines.find(l => /^element vertex [1-9][0-9]*$/.test(l.trim()));
  const properties = new Set(lines.filter(l => /^property\s/.test(l)).map(l => l.trim().split(/\s+/).at(-1)));
  const expected = ['x','y','z','f_dc_0','f_dc_1','f_dc_2','opacity','scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3'];
  return Boolean(vertex) && expected.every(name => properties.has(name));
}
export function validateSplatFile(file, bytes) {
  if (!file || !isSplatFilename(file.name)) throw new Error('Choose a Gaussian splat .ply, .spz, .splat or .ksplat file.');
  if (!Number.isFinite(file.size) || file.size < 100 || file.size > MAX_SPLAT_BYTES) {
    throw new Error('Use a Gaussian splat file between 100 bytes and 80 MB.');
  }
  if (/\.ply$/i.test(file.name) && !isGaussianSplatPly(bytes)) {
    throw new Error('This is an ordinary point-cloud/mesh PLY, not a trained Gaussian splat. Use Import scan for this file, or train a splat from aligned camera images.');
  }
}
