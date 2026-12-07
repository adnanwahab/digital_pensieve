// Filename paths are the permanent identifiers; never use a gallery index.
export const paintingPath = file => '/visualizations/' + file.split('/').map(encodeURIComponent).join('/');
export const isStillImage = file => /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(file);
// Browsers show an image at full size inside an iframe, so a still image larger than its
// frame was cropped. Frames load still images through a page that fits them instead.
export const framePath = file => isStillImage(file)
  ? '/mueseum-mode/image-frame.html?src=' + encodeURIComponent(file)
  : paintingPath(file);
// Any original catalog HTML painting can have voice controls. Keep permission tied
// to the selected original, rather than a list that excludes each new voice game.
export const isInteractivePainting = file => typeof file === 'string' && /\.html?$/i.test(file)
  && !/[\\\u0000-\u001f:]/.test(file)
  && file.split('/').every(part => part && part !== '.' && part !== '..');
// Kept for callers that used the original capability helper's name.
export const isVoicePainting = isInteractivePainting;
export const ACTIVE_PAINTING_ALLOW = 'microphone; autoplay; fullscreen';
export const PASSIVE_PAINTING_ALLOW = "microphone 'none'; autoplay 'none'; fullscreen 'self'";
export function paintingFrameAllow(file, active = false, source = typeof file === 'string' ? framePath(file) : '', base = globalThis.location?.origin) {
  // Webcam access belongs only to the selected original Braindance exhibit.
  // Explicit denial also prevents its inactive same-origin frames inheriting camera access.
  const hasCamera = file === 'braindance-room-investigator.html';
  const allowed = hasCamera ? `${ACTIVE_PAINTING_ALLOW}; camera 'self'` : ACTIVE_PAINTING_ALLOW;
  const denied = hasCamera ? `${PASSIVE_PAINTING_ALLOW}; camera 'none'` : PASSIVE_PAINTING_ALLOW;
  if (!active || !isInteractivePainting(file)) return denied;
  try {
    // Without a browser origin (e.g. a server-side caller), only the exact relative
    // original is trusted. A real museum also accepts cache-busting query strings.
    if (!base) return source === paintingPath(file) ? allowed : denied;
    const parent = new URL(base), target = new URL(source, parent);
    const original = new URL(paintingPath(file), parent);
    if (!/^https?:$/.test(parent.protocol) || target.origin !== parent.origin
      || target.username || target.password || target.pathname !== original.pathname
      || target.searchParams.has('edit') || target.searchParams.has('fork')) return denied;
    return allowed;
  } catch { return denied; }
}

// Legacy Aurora-specific helper retained for integrations that request only the
// microphone directive. The shared frame helper above covers all original HTML.
export function paintingMicrophonePolicy(src, { interactive = false, base = globalThis.location?.origin } = {}) {
  try {
    const parent = new URL(base);
    const target = new URL(src, parent);
    if (!/^https?:$/.test(parent.protocol) || target.origin !== parent.origin) return '';
    if (target.username || target.password || target.pathname !== '/visualizations/aurora-karaoke.html') return '';
    return interactive ? "microphone 'self'" : "microphone 'none'";
  } catch {
    return '';
  }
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
