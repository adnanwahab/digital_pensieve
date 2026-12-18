import { parseBookmarks, validDate } from './model.js';

const MiB = 1024 * 1024;
const fileAt = async (dir, name) => (await dir.getFileHandle(name)).getFile();

// Reflect names cached media by the SHA-256 of the exact remote URL. Use
// that string only as hash input, never as a network address or file path.
async function localPalette(dir, url) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url));
  const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  for (const ext of ['jpg', 'png', 'webp']) {
    const image = await fileAt(dir, `url_sha256_${hash}.${ext}`).catch(() => null);
    if (!image || image.size > 20 * MiB) continue;
    const bitmap = await createImageBitmap(image, { resizeWidth: 24, resizeHeight: 24 });
    try {
      const ctx = new OffscreenCanvas(24, 24).getContext('2d');
      ctx.drawImage(bitmap, 0, 0, 24, 24);
      // Quantize vivid pixels and lift shadows for the dark stage.
      const pixels = ctx.getImageData(0, 0, 24, 24).data;
      const counts = new Map();
      for (let i = 0; i < pixels.length; i += 4) {
        const rgb = pixels.subarray(i, i + 3);
        const peak = Math.max(...rgb);
        if (pixels[i + 3] < 128 || peak < 60 || peak - Math.min(...rgb) < 40) continue;
        const color = '#' + Array.from(rgb, c => (32 + Math.round(6 * c / peak) * 36).toString(16)).join('');
        counts.set(color, (counts.get(color) || 0) + 1);
      }
      const colors = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a));
      // Monochrome images look better with the scene's default palette.
      return colors.length >= 4 ? colors.slice(0, 4) : undefined;
    } finally {
      bitmap.close();
    }
  }
  return null; // Media can finish syncing after the JSON.
}

async function archiveFields(id, file) {
  const { kind, data } = JSON.parse(await file.text());
  if (kind !== 'x-post' || data?.id !== id) return { fields: {} };
  const fields = {};
  const author = [data.author?.handle, data.author?.name].find(s => typeof s === 'string' && s.trim());
  if (author) fields.author = author.trim().replace(/^@/, '').slice(0, 80);
  if (Array.isArray(data.body)) {
    const text = data.body.filter(p => p?.type === 'text' && typeof p.text === 'string')
      .map(p => p.text).join(' ').replace(/\s+/g, ' ').trim();
    if (text) fields.text = text.slice(0, 600);
  }
  const item = Array.isArray(data.media) && data.media[0];
  const image = item?.type === 'photo' ? item.url : item?.poster;
  const hasImage = typeof image === 'string' && image.startsWith('https://') && image.length <= 8192;
  return { fields, pending: hasImage ? image : undefined };
}

// Only read the selected day and matching archives. Keep derived values in
// memory for the current page and recheck file versions on each refresh.
export async function openGraph(root) {
  const daily = root.name === 'daily' ? root : await root.getDirectoryHandle('daily');
  let cache = new Map();
  return async function readDay(date) {
    if (!validDate(date)) throw new TypeError('Choose a valid calendar date.');
    const note = await fileAt(daily, `${date}.md`);
    if (note.size > 2 * MiB) throw new Error('The daily note exceeds 2 MiB.');
    const records = parseBookmarks(await note.text());
    if (root === daily || !records.length) return records;

    const dir = await root.getDirectoryHandle('assets')
      .then(assets => assets.getDirectoryHandle('x')).catch(() => null);
    if (!dir) return records;
    const next = new Map();
    let cursor = 0;
    async function worker() {
      while (cursor < records.length) {
        const i = cursor++;
        const { id } = records[i];
        if (!/^[1-9]\d{0,19}$/.test(id)) continue;
        try {
          const file = await fileAt(dir, `post-${id}.json`);
          if (file.size > MiB) continue;
          const version = `${file.lastModified}:${file.size}`;
          const cached = cache.get(id);
          let { fields, pending } = cached?.version === version ? cached : await archiveFields(id, file);
          if (pending) {
            const palette = await localPalette(dir, pending).catch(() => undefined);
            if (palette) fields = { ...fields, palette };
            if (palette !== null) pending = undefined;
          }
          next.set(id, { version, fields, pending });
          records[i] = { ...records[i], ...fields };
        } catch {
          // An absent or partially synced archive still has a playable URL.
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, records.length) }, worker));
    cache = next;
    return records;
  };
}
