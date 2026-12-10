/** Read-only smoke check of the deployed public viewer; no credentials required. */
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';

const require=createRequire(import.meta.url),{chromium}=require('playwright');
const url=new URL(process.env.PENSIEVE_API_URL||process.argv[2]);
assert.equal(url.protocol,'https:');assert.ok(!url.username&&!url.password);
const minimum=Number(process.argv[3]||1000),out=resolve(process.argv[4]||'evidence/live');
const options={headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']};
const proxy=process.env.HTTPS_PROXY||process.env.https_proxy;if(proxy)options.proxy={server:proxy};
const browser=await chromium.launch(options);
try{
 const page=await browser.newPage({viewport:{width:1600,height:1100}}),pageErrors=[];
 page.on('pageerror',error=>pageErrors.push(error.message));
 const response=await page.goto(url.origin,{waitUntil:'domcontentloaded',timeout:60000});assert.equal(response.status(),200);
 await page.waitForFunction(()=>document.querySelector('#backendStatus')?.classList.contains('online'),{timeout:30000});
 const count=Number((await page.locator('#physicalCount').innerText()).replaceAll(',',''));assert.ok(count>=minimum,`Observed ${count}, expected at least ${minimum}`);
 const journals=[];
 for(const id of [1,42,1000,1001,250000000,500000000]){
  await page.locator('#jumpInput').fill(String(id));
  const pending=page.waitForResponse(r=>new URL(r.url()).pathname===`/api/journal/${id}`&&r.request().method()==='GET');
  await page.locator('#jumpButton').click();
  const journalResponse=await pending;assert.equal(journalResponse.status(),200);
  const journal=await journalResponse.json();
  assert.equal(journal.id,id);assert.equal(journal.synthetic,true);assert.ok(journal.text.length>100);
  const source=journal.storage.startsWith('r2')?'R2 STORED':'API VIRTUAL';
  await page.waitForFunction(expected=>document.querySelector('#journalSource').textContent===expected,source);
  assert.ok(await page.locator('.timeline-item').count()>0);
  journals.push({id,storage:journal.storage,textLength:journal.text.length});
 }
 const genre=await page.locator('#genreSelect option').nth(1).getAttribute('value');
 await page.locator('#genreSelect').selectOption(genre);await page.locator('#themeSelect').selectOption('Learning');
 await page.waitForFunction(expected=>{const rows=[...document.querySelectorAll('.feed-card')];return rows.length===28&&rows.every(row=>row.querySelector('.genre').textContent===expected&&row.querySelector('small').textContent.includes('Learning'));},genre);
 const before=await page.locator('.feed-card').count();await page.locator('#loadMore').click();
 await page.waitForFunction(n=>document.querySelectorAll('.feed-card').length>n,before);
 await page.locator('#jumpInput').fill('42');await page.locator('#jumpButton').click();
 await page.waitForFunction(()=>document.querySelector('#journalSource').textContent==='R2 STORED');
 await page.locator('#showMemory3d').click();assert.equal(await page.locator('#viewSelect').inputValue(),'memory');
 await page.locator('#timeSlider').fill('600');await page.locator('#timeSlider').dispatchEvent('input');assert.equal(await page.locator('.timeline-item.at-time').count(),1);
 await page.locator('#viewSelect').selectOption('collective');
 const adapterAvailable=await page.evaluate(async()=>{try{return Boolean(await navigator.gpu?.requestAdapter());}catch{return false;}});
 const renderer=await page.locator('#rendererTag').innerText();
 if(!adapterAvailable)assert.notEqual(renderer,'WEBGPU ACTIVE','UI must not report WebGPU when no adapter is available');
 await page.locator('.archive-cost summary').click();
 await mkdir(out,{recursive:true});
 await page.screenshot({path:join(out,'desktop.png'),fullPage:true});
 const status=await page.locator('.archive-dashboard').innerText();
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:join(out,'mobile.png'),fullPage:true});
 assert.deepEqual(pageErrors,[]);
 const report={passed:true,origin:url.origin,observedAt:new Date().toISOString(),physicalArchivedJournals:count,journals,status,checks:['R2 and virtual provenance','genre/theme filter results','cursor feed paging','memory visualization switch','timeline scrubber highlight','desktop and mobile real pixels','mobile overflow'],renderer,adapterAvailable,graph:await page.locator('.network-panel h2 span').innerText(),browser:'Headless Chromium on Linux; GPU hardware performance not measured',pageErrors};
 await writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{await browser.close();}
