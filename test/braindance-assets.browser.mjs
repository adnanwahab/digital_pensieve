// Public exhibit integration smoke. Synthetic local SPZ error fixture; no private models/API calls.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {instrumentLab,softwareProfile,bounded} from './braindance-browser-fixture.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const BASE=process.env.BRAINDANCE_CAPTURE_BASE||'http://127.0.0.1:8080';
const OUT=process.env.BRAINDANCE_CAPTURE_OUT||'artifacts/braindance-frames';
const BASELINE=process.env.BRAINDANCE_BASELINE_SOURCE;
const casebook=JSON.parse(await readFile('public/braindance/webgpu-casebook.json','utf8'));
const HERO='cp2077-yorinobu-suite';
const checks=[],errors=[],releaseRoutes=[];let phase='Launch';let browser;
const watchdog=setTimeout(()=>{console.error('Browser smoke deadline exceeded at '+phase);process.exit(1);},300000);
const dist=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
const snap=page=>bounded(page.evaluate(()=>window.__braindanceQa.snapshot()),phase);
async function ready(page,id){await page.waitForFunction(id=>{const s=window.__braindanceQa?.snapshot();return s?.scene===id&&s.renderer.initialized&&(!s.asset_state||!['loading','pending'].includes(s.asset_state.status));},id,{timeout:45000});}
async function openPage(context,id,routeSetup){
 const page=await context.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',e=>errors.push({phase,message:e.message}));
 await instrumentLab(page);if(routeSetup)await routeSetup(page);
 await page.goto(BASE+'/braindance/webgpu-lab.html?scene='+id,{waitUntil:'domcontentloaded',timeout:45000});
 return page;
}
try {
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:softwareProfile.flags});
 const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1});
 phase='Ready assets and all clue anchors';
 const page=await openPage(context,HERO);await ready(page,HERO);
 let s=await snap(page);
 assert.equal(s.asset_state.status,'ready');assert.equal(s.asset_state.loaded,5);assert.equal(s.asset_state.instances,7);assert.equal(s.replacements.filter(x=>x.status==='loaded').length,7);
 const sampleUrl='https://threejs.org/examples/models/spz/lion.v3.spz';
 const resolvedSample=await page.evaluate(async url=>{
  const {DefaultLoadingManager}=await import('three/webgpu');
  return DefaultLoadingManager.resolveURL(url);
 },sampleUrl);
 assert.equal(resolvedSample,sampleUrl,'GLB URL policy must not alter the shared SPZ loading manager');
 checks.push({check:'Hero loads five original GLB assets into seven replacements',passed:true,asset_state:s.asset_state});
 let anchorCount=0;
 for(const scene of casebook.scenes){
  await page.locator('#scene-select').selectOption(scene.id);await ready(page,scene.id);s=await snap(page);
  assert.equal(s.markers.length,scene.events.length);assert(s.markers.every(x=>x.anchor_present));
  assert.deepEqual(s.markers.map(x=>x.anchor_id),scene.events.map(x=>x.anchor_id));
  for(const marker of s.markers){const object=scene.visual_reconstruction.objects.find(object=>object.id===marker.anchor_id);assert(object,'Documented anchor object exists');assert.deepEqual(marker.position,object.position,'Clue anchor coordinates remain exact: '+marker.anchor_id);}
  anchorCount+=s.markers.length;
  if(scene.id!==HERO)assert.equal(s.asset_state.total,0);
 }
 assert.equal(anchorCount,53);checks.push({check:'All nine scenes retain 53 documented clue anchors; other eight scenes have no new asset loader',passed:true,anchors:anchorCount});
 phase='Camera controls';await page.locator('#scene-select').selectOption(HERO);await ready(page,HERO);
 await page.locator('#right').click();let afterRight=await snap(page);
 await page.locator('#left').click();let afterLeft=await snap(page);
 assert(Math.abs(dist(afterRight.camera.position,afterLeft.camera.position)-.1)<.0001);
 assert(Math.abs(dist(afterRight.camera.target,afterLeft.camera.target)-.1)<.0001);
 await page.locator('#overview').click();const overview=await snap(page);await page.locator('#inside').click();const inside=await snap(page);assert(dist(overview.camera.position,inside.camera.position)>1);
 await page.locator('#recorder-view').click();await page.locator('#timeline').evaluate(el=>{el.value='12';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.waitForFunction(()=>window.__braindanceQa.snapshot().editor_time===12);s=await snap(page);assert.equal(s.editor_time,12);
 // Leave follow mode before testing free movement; recorder playback would
 // otherwise overwrite the camera in the same frame as keyboard walking.
 await page.locator('#recorder-view').click();assert.equal(await page.locator('#recorder-view').textContent(),'Recorder POV');
 await page.locator('#overview').click();await page.mouse.click(990,440);const beforeWalk=await snap(page);
 await page.keyboard.down('w');
 try{
  // SwiftShader can take longer than 350ms to draw one frame. Observe the
  // walking result instead of releasing the key before that first frame.
  await page.waitForFunction(position=>{
   const current=window.__braindanceQa.snapshot().camera.position;
   return Math.hypot(...current.map((value,index)=>value-position[index]))>.03;
  },beforeWalk.camera.position,{timeout:20000});
 }finally{await page.keyboard.up('w');}
 const afterWalk=await snap(page);const walkDistance=dist(beforeWalk.camera.position,afterWalk.camera.position);assert(walkDistance>.03);
 const walkDelta=afterWalk.camera.position.map((value,index)=>value-beforeWalk.camera.position[index]);
 const targetDelta=afterWalk.camera.target.map((value,index)=>value-beforeWalk.camera.target[index]);
 const forward=beforeWalk.camera.target.map((value,index)=>index===1?0:value-beforeWalk.camera.position[index]);
 const forwardDistance=walkDelta.reduce((sum,value,index)=>sum+value*forward[index],0)/Math.hypot(...forward);
 assert(forwardDistance>.03,'W moves forward along the camera view');
 assert(Math.abs(walkDelta[1])<.000001,'W walking stays horizontal');
 assert(dist(walkDelta,targetDelta)<.000001,'W translates camera and orbit target together');
 await page.mouse.move(950,410);await page.mouse.down();await page.mouse.move(1100,450,{steps:10});await page.mouse.up();const afterOrbit=await snap(page);assert(dist(afterWalk.camera.position,afterOrbit.camera.position)>.01);
 await page.locator('[data-layer="audio"]').click();await page.locator('#evidence .clue').first().click();s=await snap(page);assert.equal(s.layer,'audio');assert(s.editor_time>0);
 checks.push({check:'10cm left/right, overview/inside, recorder timeline, keyboard walking, orbit dragging and audio-clue focus respond',passed:true,walking:{distance_m:walkDistance,forward_distance_m:forwardDistance,vertical_m:walkDelta[1],camera_target_displacement_error_m:dist(walkDelta,targetDelta)}});
 phase='Museum and privacy invariants';
 const wrapper=await context.request.get(BASE+'/visualizations/braindance-webgpu-lab.html');assert.equal(wrapper.status(),200);assert((await wrapper.text()).includes('src="/braindance/webgpu-lab.html"'));
 const museum=await context.request.get(BASE+'/mueseum-mode/');assert.equal(museum.status(),200);
 const uploads=[];page.on('request',r=>{if(r.method()!=='GET')uploads.push({method:r.method(),url:r.url()});});
 // Rejecting a synthetic invalid extension exercises local file handling without loading private data.
 await page.locator('#file-input').setInputFiles({name:'invalid.txt',mimeType:'text/plain',buffer:Buffer.from('not a private scan')});
 await page.waitForFunction(()=>document.querySelector('#scan-message').textContent.includes('Please choose a trained Gaussian-splat'));
 assert.equal(uploads.length,0);
 if(BASELINE){
  const before=await readFile(join(BASELINE,'public/braindance/webgpu-lab.html'),'utf8'),after=await readFile('public/braindance/webgpu-lab.html','utf8');
  const scanBlock=html=>html.slice(html.indexOf('async function loadScan('),html.indexOf("el('capture-frame').addEventListener"));
  assert.equal(scanBlock(after),scanBlock(before));
  const baselineBook=JSON.parse(await readFile(join(BASELINE,'public/braindance/webgpu-casebook.json'),'utf8'));assert.deepEqual(casebook,baselineBook);
 }
 checks.push({check:'Museum routes return 200; SPZ loader/import/revocation byte-identical to baseline and invalid local file triggers no upload; casebook unchanged',passed:true});
 await page.close();
 phase='Failed asset load retains fallback and anchors';
 const failed=await openPage(context,HERO,async p=>p.route('**/braindance/assets/**/*.glb',route=>route.abort('failed')));await ready(failed,HERO);s=await snap(failed);
 assert.equal(s.asset_state.status,'fallback');assert.equal(s.asset_state.failed,5);assert.equal(s.markers.length,casebook.scenes.find(x=>x.id===HERO).events.length);assert(s.markers.every(x=>x.anchor_present));assert(s.replacements.every(x=>x.status==='fallback'));
 await failed.locator('#evidence .clue').first().click();s=await snap(failed);assert(s.world_parent_present);assert(s.camera.position.every(Number.isFinite));
 checks.push({check:'Aborted GLB requests preserve procedural fallback, every hero clue anchor, and clue camera focus',passed:true,asset_state:s.asset_state});await failed.close();
 phase='Rapid switches and stale loads';
 let holdAssets=true,signalAsset;
 const switching=await openPage(context,casebook.scenes[0].id,async p=>p.route('**/braindance/assets/**/*.glb',async route=>{if(holdAssets){signalAsset?.();await new Promise(resolve=>releaseRoutes.push(resolve));}try{await route.continue();}catch{}}));await ready(switching,casebook.scenes[0].id);
 for(let i=0;i<2;i++){
  const requested=new Promise(resolve=>{signalAsset=resolve;});
  await switching.locator('#scene-select').selectOption(HERO);
  await bounded(requested,'Wait for held model request',10000);
  await bounded(switching.evaluate(()=>window.__braindanceQa.retainActive()),phase);
  const next=casebook.scenes[i===0?2:8];await switching.locator('#scene-select').selectOption(next.id);await ready(switching,next.id);
  await switching.waitForFunction(()=>window.__braindanceQa.retainedState()?.assets?.status==='disposed');
  const retained=await bounded(switching.evaluate(()=>window.__braindanceQa.retainedState()),phase);assert.equal(retained.parent_present,false);assert.equal(retained.assets.instances,0);
  for(const release of releaseRoutes.splice(0))release();
 }
 holdAssets=false;
 await switching.locator('#scene-select').selectOption(HERO);await ready(switching,HERO);s=await snap(switching);assert.equal(s.asset_state.status,'ready');assert.equal(s.asset_state.instances,7);
 checks.push({check:'Two rapid hero→other switches dispose cancelled worlds; reopening loads exactly seven replacements without stale mutation',passed:true});
 await switching.close();assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:checks.length,checks},null,2));
} catch(error){console.error(phase+': '+(error.stack||error));errors.push({phase,message:String(error)});process.exitCode=1;}
finally{for(const release of releaseRoutes.splice(0))release();if(browser)await bounded(browser.close(),'Browser cleanup',10000);clearTimeout(watchdog);await mkdir(OUT,{recursive:true});await writeFile(join(OUT,'browser-smoke.json'),JSON.stringify({schema:'braindance-browser-integration/1.0',captured_at:new Date().toISOString(),target:BASE,profile:softwareProfile.name,checks,errors},null,2)+'\n');}
