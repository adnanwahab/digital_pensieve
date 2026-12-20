// Optional native-device smoke test; separate from the matched SwiftShader comparison.
// Run against a local Bun server. PLAYWRIGHT_MODULE/PNG_MODULE may point to existing
// installations; CHROME_BIN selects Chrome, otherwise Playwright uses its browser.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {instrumentLab,bounded} from './braindance-browser-fixture.mjs';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const {PNG}=await import(process.env.PNG_MODULE||'pngjs');
const BASE=process.env.BRAINDANCE_CAPTURE_BASE||'http://127.0.0.1:8080';
const OUT=process.env.BRAINDANCE_CAPTURE_OUT||'artifacts/braindance-native-webgpu';
const SOURCE=resolve(process.env.BRAINDANCE_CAPTURE_SOURCE||fileURLToPath(new URL('../',import.meta.url)));
const sceneId='cp2077-yorinobu-suite';
const casebook=JSON.parse(await readFile(join(SOURCE,'public/braindance/webgpu-casebook.json'),'utf8'));
const camera=casebook.scenes.find(scene=>scene.id===sceneId).visual_reconstruction.camera;
const flags=['--no-sandbox',...(process.platform==='darwin'?['--use-angle=metal']:[]),'--enable-unsafe-webgpu','--disable-software-rasterizer'];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const result={schema:'braindance-native-webgpu/1.0',startedAt:new Date().toISOString(),captureTarget:BASE,
 revision:process.env.BRAINDANCE_CAPTURE_REVISION||'working-tree',profile:{name:'native_webgpu',platform:process.platform,flags,softwareRasterizerDisabled:true},
 comparisonScope:'Independent native-device capability and appearance check. No native baseline or GPU before/after comparison.',
 captureConfig:{position:camera.position,target:camera.target,fov:68,exposure:1.16,editorTime:0,phase:0},errors:[],warnings:[]};
await mkdir(OUT,{recursive:true});
let browser;
const deadline=setTimeout(()=>{console.error('Native check overall deadline exceeded');process.exit(2);},90000);
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:flags});
 result.browser=browser.version();console.log('Launched native-profile Chrome '+result.browser);
 const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1});
 const page=await context.newPage();page.setDefaultTimeout(20000);
 const resources=[],resourceUrls=new Set();
 page.on('pageerror',error=>result.errors.push({kind:'pageerror',message:error.message}));
 page.on('console',message=>{
  if(message.type()==='error')result.errors.push({kind:'console',message:message.text()});
  else if(['warn','warning'].includes(message.type()))result.warnings.push(message.text());
 });
 page.on('response',response=>{
  const url=new URL(response.url());
  if(url.origin!==new URL(BASE).origin||!url.pathname.startsWith('/braindance/')||
    !/\.(js|glb|json)$/.test(url.pathname)||resourceUrls.has(url.pathname))return;
  resourceUrls.add(url.pathname);
  resources.push((async()=>{
   const bytes=await response.body(),expected=await readFile(join(SOURCE,'public',url.pathname));
   return {path:url.pathname,status:response.status(),bytes:bytes.byteLength,sha256:hash(bytes),expectedSha256:hash(expected),matchesWorkingTree:hash(bytes)===hash(expected)};
  })().catch(error=>({path:url.pathname,error:String(error),matchesWorkingTree:false})));
 });
 await instrumentLab(page);
 await page.goto(BASE+'/braindance/webgpu-lab.html?scene='+sceneId,{waitUntil:'domcontentloaded',timeout:30000});
 result.adapter=await bounded(page.evaluate(async()=>{
  if(!navigator.gpu)return {available:false};
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  if(!adapter)return {available:true,adapter:null};
  const info=adapter.info||await adapter.requestAdapterInfo?.();
  return {available:true,info:info?{vendor:info.vendor,architecture:info.architecture,device:info.device,description:info.description,isFallbackAdapter:info.isFallbackAdapter}:null,features:[...adapter.features]};
 }),'Read native adapter');
 console.log('Adapter '+JSON.stringify(result.adapter));
 await page.waitForFunction(()=>window.__braindanceGpuReady&&window.__braindanceAssetsReady&&window.__braindanceQa,null,{timeout:35000});
 await bounded(page.evaluate(config=>window.__braindanceQa.capture(config),result.captureConfig),'Set native capture camera');
 await bounded(page.evaluate(()=>window.__braindanceQa.sampleFrames(30)),'Warm native renderer');
 result.frameTiming=await bounded(page.evaluate(()=>window.__braindanceQa.sampleFrames(120)),'Sample native frame intervals');
 result.frameTiming.note='120 headless requestAnimationFrame wall intervals after 30 warm-up frames; includes vsync/browser scheduling. Not sustained GPU timing.';
 result.snapshot=await bounded(page.evaluate(()=>window.__braindanceQa.snapshot()),'Read native render metadata');
 await page.evaluate(()=>{for(const selector of ['header','aside','.bottom','#scan-status','#scene-legend','#reference-panel','#loader']){const element=document.querySelector(selector);if(element)element.style.visibility='hidden';}});
 const pngPath=join(OUT,'hero.png');await page.locator('#viewport canvas').screenshot({path:pngPath,timeout:20000});
 const bytes=await readFile(pngPath),png=PNG.sync.read(bytes);let sum=0,squares=0;
 for(let i=0;i<png.data.length;i+=4){const luma=(png.data[i]+png.data[i+1]+png.data[i+2])/3;sum+=luma;squares+=luma*luma;}
 const count=png.width*png.height;
 result.pixels={file:'hero.png',bytes:bytes.byteLength,sha256:hash(bytes),width:png.width,height:png.height,lumaStdev:Math.sqrt(Math.max(0,squares/count-(sum/count)**2))};
 result.resources=await bounded(Promise.all(resources),'Hash served native sources');
 const info=result.adapter.info;
 const verifiedHardware=info?.isFallbackAdapter===false&&!/swiftshader|llvmpipe|lavapipe|software/i.test([info.vendor,info.architecture,info.description].join(' '));
 const assets=result.snapshot.asset_state;
 result.nativeWebGpuRendered=result.snapshot.renderer.backend==='WebGPUBackend'&&verifiedHardware&&result.pixels.width===1280&&result.pixels.height===720&&result.pixels.lumaStdev>5;
 result.success=result.nativeWebGpuRendered&&assets?.loaded===5&&assets?.instances===7&&!assets.failed&&!assets.pending&&!result.errors.length&&result.resources.every(resource=>resource.matchesWorkingTree);
 console.log('Rendered '+JSON.stringify({success:result.success,nativeWebGpuRendered:result.nativeWebGpuRendered,backend:result.snapshot.renderer.backend,pixels:result.pixels,frameTiming:result.frameTiming,assets}));
 if(!result.success)process.exitCode=1;
}catch(error){result.failure=String(error);console.error(result.failure);process.exitCode=1;}
finally{
 if(browser)await bounded(browser.close(),'Native browser cleanup',10000);
 clearTimeout(deadline);await writeFile(join(OUT,'report.json'),JSON.stringify(result,null,2)+'\n');
}
