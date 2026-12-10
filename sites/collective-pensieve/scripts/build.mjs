/** Create a single-file version for quick local preview; the deployed site uses the normal public files. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const [html,css,generator,app]=await Promise.all([
  readFile(new URL('public/index.html',root),'utf8'),
  readFile(new URL('public/styles.css',root),'utf8'),
  readFile(new URL('public/generator.mjs',root),'utf8'),
  readFile(new URL('public/app.mjs',root),'utf8')
]);
const script=generator.replace(/^export\s+/gm,'')+'\n'+app.replace(/^import\s+\{[^;]+\}\s+from\s+['"]\.\/generator\.mjs['"];?\s*/m,'');
// Use a replacement CALLBACK rather than a replacement string. In String.replace,
// the latter treats '$$' as an escape for '$' and corrupts our app's $$() selector.
const output=html
  .replace('<link rel="stylesheet" href="./styles.css">',()=>`<style>${css}</style>`)
  .replace('<script type="module" src="./app.mjs"></script>',()=>`<script type="module">\n${script.replaceAll('</script>','<\\/script>')}\n</script>`);
const path=new URL('dist/collective-pensieve-demo.html',root);
await mkdir(new URL('dist/',root),{recursive:true});
await writeFile(path,output);
console.log(`Built ${path.pathname} (${Buffer.byteLength(output).toLocaleString()} bytes).`);
