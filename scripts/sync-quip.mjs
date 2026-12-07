import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const source=join(root,'sites/quip/dist');
const destination=join(root,'public/quip');
const html=await readFile(join(source,'index.html'),'utf8');
if(!/<head\b[^>]*>/i.test(html)||/<base\b/i.test(html))throw new Error('Quip needs one <head> and no source <base>.');
for(const reference of ['href="styles.css"','src="app.js"','class="wordmark" href="./"']) {
  if(!html.includes(reference))throw new Error(`Quip source is missing the expected ${reference} reference.`);
}
// Keep SVG #symbol references in this document. A <base> would redirect them to /quip/.
const museumHtml=html
  .replace('href="styles.css"','href="../quip/styles.css"')
  .replace('src="app.js"','src="../quip/app.js"')
  .replace('class="wordmark" href="./"','class="wordmark" href="witty-banter-simulator.html"');
await cp(source,destination,{recursive:true});
await mkdir(join(root,'public/visualizations'),{recursive:true});
await writeFile(join(root,'public/visualizations/witty-banter-simulator.html'),museumHtml);
console.log('Synced Quip to public/quip/ and the museum gallery.');
