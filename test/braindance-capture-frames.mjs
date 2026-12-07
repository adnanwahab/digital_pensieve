// Real WebGPU/WebGL-fallback Chromium screenshots, never synthetic image substitutions.
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const BASE=process.env.BRAINDANCE_CAPTURE_BASE||'http://127.0.0.1:8080';
const OUT=process.env.BRAINDANCE_CAPTURE_OUT||'artifacts/braindance-frames';
await mkdir(OUT,{recursive:true});
const data=JSON.parse(await readFile('public/braindance/webgpu-casebook.json','utf8'));
const scenes=data.scenes||[];
const results=[],allErrors=[];
const launchProfiles=[
 {name:'native_webgpu_attempt',flags:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-webgpu-developer-features']},
 {name:'webgl2_software_fallback',flags:['--no-sandbox','--disable-dev-shm-usage','--disable-features=WebGPU','--use-gl=angle','--use-angle=swiftshader','--enable-webgl']}
];
function metrics(png){
 let total=0,ss=0,min=255,max=0;
 const p=png.data;const n=png.width*png.height;
 for(let i=0;i<p.length;i+=4){
  const v=(p[i]+p[i+1]+p[i+2])/3;
  total+=v;ss+=v*v;min=Math.min(v,min);max=Math.max(v,max);
 }
 const mean=total/n;
 return {pixel_variance:Math.max(0,ss/n-mean*mean),luma_stdev:Math.sqrt(Math.max(0,ss/n-mean*mean)),min_luma:min,max_luma:max};
}
let selectedProfile=null;
for(const profile of launchProfiles){
 let browser;let attempt=[];let errors=[];
 try{
  browser=await chromium.launch({headless:true,args:profile.flags});
  const ctx=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1});
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push({kind:'pageerror',message:e.message.slice(0,350)}));
  page.on('console',m=>{if(m.type()==='error')errors.push({kind:'console',message:m.text().slice(0,350)});});
  page.on('response',r=>{if(r.status()>=400&&/webgpu|three|casebook|scene-builder/.test(r.url()))errors.push({kind:'http',status:r.status(),url:r.url()});});
  await page.goto(BASE+'/braindance/webgpu-lab.html?scene='+encodeURIComponent(scenes[0].id),{waitUntil:'domcontentloaded',timeout:50000});
  await page.waitForFunction(()=>document.querySelectorAll('#scene-select option').length===9,null,{timeout:30000});
  try{
   await page.waitForFunction(()=>window.__braindanceGpuReady===true,null,{timeout:20000});
  }catch(e){errors.push({kind:'renderer_init_timeout',message:String(e).slice(0,250)})}
  await page.waitForTimeout(1300);
  for(const scene of scenes){
   try{
    await page.locator('#scene-select').selectOption(scene.id);
    await page.waitForTimeout(1400);
    const metadata=await page.evaluate(()=>{
      const get=id=>document.getElementById(id);
      return {
        selected:get('scene-select')?.value,
        status:get('scan-message')?.textContent,
        has_canvas:!!get('viewport')?.querySelector('canvas'),
        has_webgpu:!!navigator.gpu,
        initialized:!!window.__braindanceGpuReady,
        backend:window.__braindanceGpuBackend||null,
        scene_name:get('scene-title')?.textContent
      };
    });
    const file=join(OUT,scene.id+'-'+profile.name+'.png');
    // Locator screenshots include overlapping fixed-position UI by browser design.
    // Hide it first so visible colors come ONLY from renderer pixels, not sidebar text.
    await page.evaluate(()=>{
      for(const selector of ['header','aside','.bottom','#scan-status','#scene-legend','#reference-panel','#loader']){
        const el=document.querySelector(selector);if(el)el.style.visibility='hidden';
      }
    });
    await page.waitForTimeout(150);
    await page.locator('#viewport canvas').screenshot({path:file,animations:'disabled',timeout:15000});
    await page.evaluate(()=>{
      for(const selector of ['header','aside','.bottom','#scan-status','#scene-legend','#reference-panel','#loader']){
        const el=document.querySelector(selector);if(el)el.style.visibility='';
      }
    });
    const png=PNG.sync.read(await readFile(file));
    const m=metrics(png);
    const hasGpuErrors=errors.some(x=>/createBuffer failed|GPUDevice|Instance dropped/.test(x.message||''));
    const success=metadata.initialized&&m.luma_stdev>5&&!hasGpuErrors;
    const result={scene_id:scene.id,file,source_youtube:scene.video_url,
      reference_video_second:scene.reference_video?.first_analysis_chapter_seconds||null,
      screenshot_kind:'actual_browser_canvas',backend_attempt:profile.name,
      width:png.width,height:png.height,visible_scene_pixels:success,
      ...m,renderer:metadata};
    attempt.push(result);
    console.log(JSON.stringify({scene:scene.id,engine:profile.name,stdev:Number(m.luma_stdev.toFixed(2)),success,status:metadata.status,initialized:metadata.initialized,backend:metadata.backend}));
   }catch(e){
    errors.push({kind:'scene_capture_error',scene:scene.id,message:String(e).slice(0,400)});
   }
  }
 }catch(e){errors.push({kind:'capture_fatal',message:String(e?.stack||e).slice(0,1500)});}
 finally{if(browser)await browser.close();}
 const report={profile:profile.name,results:attempt,errors};
 await writeFile(join(OUT,'attempt-'+profile.name+'.json'),JSON.stringify(report,null,2));
 allErrors.push(...errors.map(x=>({...x,profile:profile.name})));
 const good=attempt.filter(x=>x.visible_scene_pixels).length;
 if(good===scenes.length){
  selectedProfile=profile.name;results.push(...attempt);
  break;
 }
 console.warn(profile.name+': only '+good+'/'+scenes.length+' nonblank initialized renderer captures; trying next profile if available.');
 if(profile.name===launchProfiles[launchProfiles.length-1].name)results.push(...attempt);
}
await writeFile(join(OUT,'render-report.json'),JSON.stringify({
 schema:'braindance-real-render-capture/2.0',
 captured_at:new Date().toISOString(),
 capture_target:BASE,
 nonmatching_video_cameras:true,
 source_video_frames_not_assumed:true,
 selected_profile:selectedProfile,
 captured_scenes:results.length,
 verified_nonblank_frames:results.filter(x=>x.visible_scene_pixels).length,
 scenes:results,
 errors:allErrors
},null,2));
console.log('Scene QA done: '+results.filter(x=>x.visible_scene_pixels).length+'/'+scenes.length+' verified nonblank frames, selected='+selectedProfile+'.');
if(results.filter(x=>x.visible_scene_pixels).length!==scenes.length)process.exitCode=1;
