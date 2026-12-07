import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The standalone Site owns the source; the museum receives a generated copy.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'sites/emberdeep/dist');
const destination = join(root, 'public/emberdeep');
const museumEntry = join(root, 'public/visualizations/emberdeep.html');
const html = await readFile(join(source, 'index.html'), 'utf8');
if (!/<head\b[^>]*>/i.test(html)) throw new Error('Emberdeep index.html has no <head>.');
if (/<base\b/i.test(html)) throw new Error('Emberdeep source must not contain a <base> element.');

await rm(destination, { recursive: true, force: true });
await cp(source, destination, { recursive: true });
await mkdir(dirname(museumEntry), { recursive: true });
await writeFile(museumEntry, html.replace(/<head\b[^>]*>/i, '$&\n  <base href="../emberdeep/">'));
console.log('Synced Emberdeep to public/emberdeep/ and public/visualizations/emberdeep.html');
