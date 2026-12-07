import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'sites/contraption-voice-workshop/dist');
const html = await readFile(join(source, 'index.html'), 'utf8');
if (!/<head\b[^>]*>/i.test(html) || /<base\b/i.test(html)) {
  throw new Error('The workshop needs one <head> and no source <base>.');
}
await cp(source, join(root, 'public/contraption-voice-workshop'), { recursive: true });
await mkdir(join(root, 'public/visualizations'), { recursive: true });
await writeFile(
  join(root, 'public/visualizations/contraption-voice-workshop.html'),
  html.replace(/<head\b[^>]*>/i, '$&\n  <base href="../contraption-voice-workshop/">'),
);
console.log('Synced Contraption Lab — Voice Workshop into Digital Pensieve.');
