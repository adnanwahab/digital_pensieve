// Actual Chromium canvas captures. No synthetic substitute or aligned-game similarity claim.
import {mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {instrumentLab,softwareProfile,bounded} from './braindance-browser-fixture.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const {PNG}=await import(process.env.PNG_MODULE||'pngjs');
const BASE=process.env.BRAINDANCE_CAPTURE_BASE||'http://127.0.0.1:8080';
const OUT=process.env.BRAINDANCE_CAPTURE_OUT||'artifacts/braindance-frames';
const SOURCE=process.env.BRAINDANCE_CAPTURE_SOURCE||'.';
const cameraOverride=process.env.BRAINDANCE_CAPTURE_CAMERA_FILE?JSON.parse(await readFile(process.env.BRAINDANCE_CAPTURE_CAMERA_FILE,'utf8')):{};
const REVISION=process.env.BRAINDANCE_CAPTURE_REVISION||'working-tree';
await mkdir(OUT,{recursive:true});
const casebook=JSON.parse(await readFile(join(SOURCE,'public/braindance/webgpu-casebook.json'),'utf8'));
const selectedIds=process.env.BRAINDANCE_CAPTURE_SCENES?.split(',');
const scenes=selectedIds?casebook.scenes.filter(scene=>selectedIds.includes(scene.id)):casebook.scenes;
if(!scenes.length)throw Error('No requested capture scenes.');
const errors=[],results=[];
let browser;
const watchdog=setTimeout(()=>{console.error('Capture overall deadline exceeded');process.exit(1);},240000);
try {
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:softwareProfile.flags});
 const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1});
 const page=await context.newPage();page.setDefaultTimeout(20000);
 const requests=[],assetResponses=[];
 page.on('pageerror',error=>errors.push({kind:'pageerror',message:error.message.slice(0,500)}));
 page.on('console',message=>{if(message.type()==='error')errors.push({kind:'console',message:message.text().slice(0,500)});});
 page.on('response',response=>{
  if(!response.url().startsWith(BASE))return;
  const url=new URL(response.url()).pathname;
  requests.push({url,status:response.status(),content_length:Number(response.headers()['content-length'])||null});
  if(response.status()>=400)errors.push({kind:'http',url,status:response.status()});
  if(/\.glb$/i.test(url)&&response.ok())assetResponses.push(response.body().then(bytes=>({url,bytes:bytes.byteLength,sha256:createHash('sha256').update(bytes).digest('hex')})).catch(error=>({url,error:String(error)})));
 });
 await instrumentLab(page,{shadowsEnabled:cameraOverride.shadowsEnabled??true});
 await page.goto(BASE+'/braindance/webgpu-lab.html?scene='+encodeURIComponent(scenes[0].id),{waitUntil:'domcontentloaded',timeout:50000});
 await page.waitForFunction(()=>window.__braindanceGpuReady&&window.__braindanceQa&&document.querySelectorAll('#scene-select option').length===9,null,{timeout:45000});
 const browserVersion=browser.version();
 for(const scene of scenes) {
  const initialErrors=errors.length;
  await page.locator('#scene-select').selectOption(scene.id);
  // Asset-backed worlds expose loading state; the original procedural baseline has none.
  await page.waitForFunction(id=>{
   const snapshot=window.__braindanceQa.snapshot();
   return snapshot.scene===id&&(!snapshot.asset_state||!['loading','pending'].includes(snapshot.asset_state.status));
  },scene.id,{timeout:45000});
  const config={position:scene.visual_reconstruction.camera.position,target:scene.visual_reconstruction.camera.target,fov:68,exposure:1.16,editorTime:0,phase:0,...cameraOverride};
  await bounded(page.evaluate(config=>window.__braindanceQa.capture(config),config),'Set capture settings');
  // Wait two actual rendered frames without changing the fixed scene animation phase.
  await bounded(page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))),'Render settled');
  const fps=await bounded(page.evaluate(()=>window.__braindanceQa.sampleFrames()),'Sample headless frame intervals');
  const metadata=await bounded(page.evaluate(()=>window.__braindanceQa.snapshot()),'Read render metadata');
  await page.evaluate(()=>{for(const selector of ['header','aside','.bottom','#scan-status','#scene-legend','#reference-panel','#loader']){const el=document.querySelector(selector);if(el)el.style.visibility='hidden';}});
  const file=join(OUT,scene.id+'.png');
  await page.locator('#viewport canvas').screenshot({path:file,animations:'disabled',timeout:20000});
  await page.evaluate(()=>{for(const selector of ['header','aside','.bottom','#scan-status','#scene-legend','#reference-panel','#loader']){const el=document.querySelector(selector);if(el)el.style.visibility='';}});
  const bytes=await readFile(file),png=PNG.sync.read(bytes);
  let sum=0,squares=0,min=255,max=0;
  for(let i=0;i<png.data.length;i+=4){const l=(png.data[i]+png.data[i+1]+png.data[i+2])/3;sum+=l;squares+=l*l;min=Math.min(min,l);max=Math.max(max,l);}
  const mean=sum/(png.width*png.height),variance=Math.max(0,squares/(png.width*png.height)-mean*mean);
  const sceneErrors=errors.slice(initialErrors);
  const success=metadata.renderer.initialized&&png.width===1280&&png.height===720&&Math.sqrt(variance)>5&&sceneErrors.length===0&&!(metadata.asset_state?.failed||metadata.asset_state?.pending);
  results.push({scene_id:scene.id,file:scene.id+'.png',bytes:(await stat(file)).size,sha256:createHash('sha256').update(bytes).digest('hex'),width:png.width,height:png.height,visible_scene_pixels:success,luma_stdev:Math.sqrt(variance),min_luma:min,max_luma:max,capture_config:config,actual:metadata,frame_timing:fps,errors:sceneErrors});
  console.log(JSON.stringify({scene:scene.id,success,backend:metadata.renderer.backend,assets:metadata.asset_state,stdev:Math.sqrt(variance),fps:fps.raf_fps}));
 }
 const report={schema:'braindance-real-render-capture/3.0',captured_at:new Date().toISOString(),revision:REVISION,capture_target:BASE,browser_version:browserVersion,profile:softwareProfile,hardware_acceleration:'SwiftShader software; native WebGPU not measured',viewport:{width:1280,height:720,device_scale_factor:1},capture_method:'Actual browser canvas; UI hidden only during capture. Identical test-only lexical hooks fix time, camera, FOV and exposure. No geometry/material substitutions.',gameplay_reference_alignment:'Unaligned; no MAE or PSNR',captured_scenes:results.length,verified_nonblank_frames:results.filter(x=>x.visible_scene_pixels).length,scenes:results,asset_resources:await bounded(Promise.all(assetResponses),'Hash loaded asset bytes'),requests,errors};
 await writeFile(join(OUT,'render-report.json'),JSON.stringify(report,null,2)+'\n');
 console.log('Scene QA: '+report.verified_nonblank_frames+'/'+scenes.length+' nonblank initialized1280x720 software-rendered captures.');
 if(report.verified_nonblank_frames!==scenes.length||errors.length)process.exitCode=1;
} catch(error) {console.error(error.stack||error);process.exitCode=1;await writeFile(join(OUT,'capture-error.json'),JSON.stringify({error:String(error),results,errors},null,2));}
finally {if(browser)await bounded(browser.close(),'Browser cleanup',10000);clearTimeout(watchdog);}
