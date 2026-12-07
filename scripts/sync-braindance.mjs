import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The public directory is the canonical museum build. Keep its standalone page
// and the discoverable painting entry identical apart from their asset base.
const root = new URL('../', import.meta.url);
const source = new URL('public/braindance/index.html', root);
const entry = new URL('public/visualizations/braindance-room-investigator.html', root);
const html = await readFile(source, 'utf8');
if (!/<head\b[^>]*>/i.test(html) || /<base\b/i.test(html)) {
  throw new Error('Braindance source must have a head and no existing base tag.');
}
await writeFile(entry, html.replace(/<head\b[^>]*>/i, '$&\n  <base href="/braindance/">'));
console.log(`Synced ${fileURLToPath(entry)}.`);
