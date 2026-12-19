import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),src=resolve(root,'battlegrounds/src');
const read=file=>readFileSync(resolve(src,file),'utf8');
let template=read('index.html').replace('<link rel="stylesheet" href="style.css">',()=>'<style>\n'+read('style.css')+'\n</style>');
template=template.replace(/<script src="[^"]+"><\/script>/g,'');
const modules=['classes.js','engine.js','voice.js','renderer.js','microphone.js'];
let code='(async function(){\n'+modules.map(read).join('\n')+'\ntry { window.THREE = await import("/vendor/three-r170/three.module.min.js"); } catch(error) { console.warn("3D library could not load; using tactical view.", error.message); }\n'+read('renderer3d.js')+'\n'+read('app.js')+'\n})().catch(error=>{console.error(error);const panel=document.getElementById("intro-panel");if(panel){panel.textContent="The battleground could not start. Reload the page, or open it directly from Digital Pensieve.";}});';
code=code.replace(/<\/script/gi,'<\\/script');
for(const mode of ['warsong','arathi']) {
 const name=mode==='arathi'?'Arathi Basin':'Warsong Gulch';
 let html=template.replace('data-initial-battleground="warsong"','data-initial-battleground="'+mode+'"').replace('<title>Warsong Gulch · Voice Commander</title>','<title>'+name+' · Battleground Commander</title>');
 html=html.replace('</body>',()=>'<script>\n'+code+'\n</script>\n</body>');
 const path=resolve(root,'public/visualizations/voice-'+(mode==='arathi'?'arathi-basin':'warsong-gulch')+'.html');writeFileSync(path,html);console.log(JSON.stringify({mode,path,bytes:Buffer.byteLength(html)}));
}
