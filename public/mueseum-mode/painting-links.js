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
export const isVoicePainting = file => ['echo-swarm.html', 'pokemon-voice-particles.html', 'voice-warsong-gulch.html', 'voice-arathi-basin.html', 'voice-sorcerer.html', 'aurora-karaoke.html'].includes(file);
export function paintingFrameAllow(file, active = false, source = typeof file === 'string' ? framePath(file) : '', base = globalThis.location?.origin) {
  if (file === 'aurora-karaoke.html') {
    const microphonePolicy = paintingMicrophonePolicy(source, { interactive: active, base });
    return `fullscreen; ${microphonePolicy || "microphone 'none'"}`;
  }
  if (!isVoicePainting(file)) return 'fullscreen';
  return active && source === paintingPath(file)
    ? "microphone 'self'; autoplay 'self'; fullscreen 'self'"
    : "microphone 'none'; autoplay 'none'; fullscreen 'self'";
}

// Scope the permission change to this first-party exhibit. Its passive previews
// cannot request a microphone; every other painting keeps its existing policy.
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
