// Filename paths are the permanent identifiers; never use a gallery index.
export const paintingPath = file => '/visualizations/' + file.split('/').map(encodeURIComponent).join('/');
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
