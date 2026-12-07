// Filename paths are the permanent identifiers; never use a gallery index.
export const paintingPath = file => '/visualizations/' + file.split('/').map(encodeURIComponent).join('/');
export const isStillImage = file => /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(file);
// Browsers show an image at full size inside an iframe, so a still image larger than its
// frame was cropped. Frames load still images through a page that fits them instead.
export const framePath = file => isStillImage(file)
  ? '/mueseum-mode/image-frame.html?src=' + encodeURIComponent(file)
  : paintingPath(file);
// Voice permission belongs to the selected original exhibit, never a background
// instance, remote navigation, or an editable fork that reuses the painting frame.
export function paintingFrameAllow(file, active = false, source = typeof file === 'string' ? framePath(file) : '') {
  if (file !== 'echo-swarm.html') return 'fullscreen';
  return active && source === paintingPath(file)
    ? "microphone 'self'; autoplay 'self'; fullscreen 'self'"
    : "microphone 'none'; autoplay 'none'; fullscreen 'self'";
}
export function museumLink(file, base = location.origin) {
  const url = new URL('/mueseum-mode/', base);
  url.searchParams.set('painting', file);
  return url.href;
}
export async function copyPaintingLink(file, status) {
  const url = museumLink(file);
  try {
    await navigator.clipboard.writeText(url);
    status.textContent = 'Museum link copied.';
  } catch {
    status.textContent = 'Copy this museum link:';
    const input = document.createElement('input');
    input.value = url; input.readOnly = true; input.setAttribute('aria-label', 'Museum link');
    status.append(input); input.focus(); input.select();
  }
}
