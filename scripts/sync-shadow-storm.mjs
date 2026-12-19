import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'public/shadow-storm');
const destination = join(root, 'sites/shadow-storm/dist');
const html = await readFile(join(source, 'index.html'), 'utf8');
if (!/<head\b[^>]*>/i.test(html) || /<base\b/i.test(html)) throw new Error('Invalid standalone game document.');
await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });
await cp(source, destination, { recursive: true });
await writeFile(join(root, 'public/visualizations/shadow-storm.html'), html.replace(/<head\b[^>]*>/i, '$&\n  <base href="../shadow-storm/">'));
console.log('Synced Shadow Storm standalone Site and museum entry.');
