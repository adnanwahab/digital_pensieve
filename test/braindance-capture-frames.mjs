// Captures ACTUAL Three.js WebGPU viewer frames from the PR's local static server.
// No fabricated source frames, no claim of camera registration or pixel accuracy.
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const BASE = process.env.BRAINDANCE_CAPTURE_BASE || 'http://127.0.0.1:8080';
const OUT = process.env.BRAINDANCE_CAPTURE_OUT || 'artifacts/braindance-frames';
const scenesData = JSON.parse(await readFile('public/braindance/webgpu-casebook.json','utf8'));
const scenes = scenesData.scenes || [];
await mkdir(OUT, {recursive:true});
let browser, results=[], errors=[];
try{
  browser=await chromium.launch({
    headless:true,
    args:[
      '--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-webgpu',
      '--enable-webgpu-developer-features','--use-angle=swiftshader',
      '--disable-features=WebGPUService' // avoid out-of-process WebGPU crashes on CI SwiftShader
    ]
  });
  const ctx=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1});
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push({kind:'pageerror',message:e.message.slice(0,300)}));
  page.on('console',m=>{if(m.type()==='error')errors.push({kind:'console',message:m.text().slice(0,300)});});
  page.on('response',r=>{if(r.status()>=400 && /webgpu|three|casebook|scene-builder/.test(r.url()))errors.push({kind:'http',status:r.status(),url:r.url()});});
  await page.goto(BASE+'/braindance/webgpu-lab.html?scene='+encodeURIComponent(scenes[0].id),{
    waitUntil:'domcontentloaded',timeout:45000
  });
  await page.waitForFunction(()=>document.querySelectorAll('#scene-select option').length===9,{timeout:30000});
  await page.waitForTimeout(6000); // first shader pipeline compilation
  for(const scene of scenes){
    await page.locator('#scene-select').selectOption(scene.id);
    await page.waitForTimeout(1900); // let WebGPU render and settle
    const info=await page.evaluate(()=>{
      const get=id=>document.getElementById(id);
      const canvas=get('viewport')?.querySelector('canvas');
      return {
        selected:get('scene-select')?.value,
        status:get('scan-message')?.textContent,
        legend:get('scene-legend')?.textContent,
        supportsWebGPU:!!navigator.gpu,
        rendererCanvas:!!canvas,
        canvasWidth:canvas?.width||0,canvasHeight:canvas?.height||0,
        clueCount:get('evidence')?.querySelectorAll('button').length||0,
        sceneTitle:get('scene-title')?.textContent||''
      };
    });
    await page.evaluate(()=>{
      for(const selector of ['header','aside','.bottom','#scan-status','#scene-legend','#reference-panel','#loader']){
        const el=document.querySelector(selector);if(el)el.style.visibility='hidden';
      }
    });
    const file=join(OUT, scene.id+'.png');
    await page.screenshot({path:file,animations:'disabled',timeout:20000});
    await page.evaluate(()=>{
      for(const selector of ['header','aside','.bottom','#scan-status','#scene-legend','#reference-panel','#loader']){
        const el=document.querySelector(selector);if(el)el.style.visibility='';
      }
    });
    const png=PNG.sync.read(await readFile(file));
    let min=255,max=0,lumaSum=0,lumaSq=0;
    for(let i=0;i<png.data.length;i+=4){
      const v=(png.data[i]+png.data[i+1]+png.data[i+2])/3;
      min=Math.min(min,v);max=Math.max(max,v);lumaSum+=v;lumaSq+=v*v;
    }
    const n=png.width*png.height,mean=lumaSum/n,stdev=Math.sqrt(Math.max(0,lumaSq/n-mean*mean));
    const valid=!!info.rendererCanvas && !/GPU renderer unavailable|Could not build this case/i.test(info.status||'');
    const result={scene_id:scene.id,reference_youtube:scene.video_url,reference_chapter_seconds:scene.reference_video?.first_analysis_chapter_seconds||null,screenshot:file,frame_width:png.width,frame_height:png.height,nonflat_stdev:stdev,verified_renderer_canvas:info.rendererCanvas,webgpu_api_present:info.supportsWebGPU,renderer_running:valid&&!/WebGPU initialized.*import/i.test(info.status||''),ui:info};
    results.push(result);
    console.log(JSON.stringify({scene:scene.id,status:info.status,webgpu:info.supportsWebGPU,stdev:Number(stdev.toFixed(2)),render:result.renderer_running}));
  }
} catch(e){
  errors.push({kind:'fatal',message:String(e?.stack||e)});
  console.error(e);
} finally {
  if(browser)await browser.close();
  const report={schema:'braindance-render-capture/1.0',source_url:BASE,mode:'real_chromium_screenshot',camera_alignment:'NOT_REGISTERED_TO_GAME_VIDEO',date:new Date().toISOString(),scene_count:results.length,scenes:results,errors};
  await writeFile(join(OUT,'render-report.json'),JSON.stringify(report,null,2));
  console.log('Capture summary: '+results.length+'/'+scenes.length+' render frames, '+errors.length+' logged errors.');
}
// Fail the step if no real scene screenshots; the workflow uploads diagnostic files regardless.
if(results.length<scenes.length || results.every(r=>!r.renderer_running || r.nonflat_stdev<4))process.exitCode=1;
