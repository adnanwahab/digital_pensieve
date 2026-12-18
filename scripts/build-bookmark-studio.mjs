// Build a private offline viewer. Never write a real note into the worktree.
import { readFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { realpath, writeFile } from 'node:fs/promises';
import { parseBookmarks, validDate } from '../public/bookmark-studio/model.js';

const [note,output]=process.argv.slice(2);
const date=basename(note || '').replace(/\.md$/i,'');
if (!validDate(date) || !output?.endsWith('.html')) {
  throw new Error('Usage: bun scripts/build-bookmark-studio.mjs /path/daily/YYYY-MM-DD.md /outside/repo/studio.html');
}
const root=await realpath(resolve(import.meta.dir,'..'));
const destination=join(await realpath(dirname(output)),basename(output));
if (destination.startsWith(root+sep)) throw new Error('Choose a private output outside this repository.');
const input=Bun.file(note);
if (input.size>2097152) throw new Error('Daily note exceeds 2 MiB.');
const bookmarks=parseBookmarks(await input.text());
const publicDir=join(root,'public');
const read=path=>Bun.file(join(publicDir,path)).text();
const result=await Bun.build({
  entrypoints:[join(publicDir,'bookmark-studio/studio.js')], target:'browser', format:'iife', minify:true,
  plugins:[{name:'museum-vendor',setup(build){
    build.onResolve({filter:/^\/vendor\//},({path})=>({path:join(publicDir,path)}));
  }}]
});
if (!result.success) throw new AggregateError(result.logs,'Browser bundle failed.');
const css=(await read('bookmark-studio/studio.css')).replace(/url\(\/vendor\/fonts\/([-\w.]+)\)/g,(_,name)=>
  'url(data:font/woff2;base64,'+readFileSync(join(publicDir,'vendor/fonts',name)).toString('base64')+')');
const licenses=await Promise.all(['three-r186/THREE-LICENSE.txt','periodic-d3.LICENSE','fonts/Inter-OFL.txt','fonts/Newsreader-OFL.txt']
  .map(path=>read('vendor/'+path)));
const js=await read('vendor/periodic-d3-7.9.0.min.js')+'\n;\n'+await result.outputs[0].text();
const seed=JSON.stringify({date,bookmarks}).replaceAll('<','\\u003c');
const html=(await read('bookmark-studio/index.html'))
  .replace(/<link rel="stylesheet".*?>/,()=>'<style>'+css+'</style>')
  .replace(/<script .*?src=.*?<\/script>/g,'')
  .replace('</body>',()=>'<script id="seedData" type="application/json">'+seed+'</script>\n'
    +'<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script>\n'
    +'<!--\n'+licenses.join('\n').replaceAll('-->','-- >')+'\n-->\n</body>');
await writeFile(destination,html,{flag:'wx',mode:0o600});
console.log('Built private viewer with '+bookmarks.length+' bookmarks.');
