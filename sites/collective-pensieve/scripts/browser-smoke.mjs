/** Browser regression checks with a local API fixture. No cloud writes or credentials. */
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {generateJournal,generatePreview,filterSize,idFromOffset,sampleSummary} from '../public/generator.mjs';

const require=createRequire(import.meta.url),{chromium}=require('playwright');
const root=new URL('../public/',import.meta.url),out=new URL('../evidence/browser/',import.meta.url);
let disconnected=false;
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'),q=url.searchParams,day=q.get('day')||'2026-12-07';
  if(url.pathname.startsWith('/api/')){
   if(disconnected){res.writeHead(503,{'Content-Type':'application/json'});res.end('{"ok":false}');return;}
   let body;
   if(url.pathname==='/api/status'||url.pathname==='/api/storage')body={physicalArchivedJournals:1000000,r2ArchiveObjects:1000,bytesStored:262068000,pendingPacks:19,failedPacks:2,archiveProgress:{targetPacks:500000,dispatchedPacks:1019,state:'pilot_paused'},cost:{projectedUsd:12.34,measuredUsd:.07,budgetUsd:25,basis:'Measured fixture projection.'},runs:[]};
   else if(url.pathname==='/api/feed'){
    const genre=q.get('genre')||'all',theme=q.get('theme')||'all',cursor=Number(q.get('cursor')||0),limit=Number(q.get('limit')||28),total=filterSize(genre,theme),items=[];
    // The old page must not append after a newer filter request completes.
    if(genre!=='all'&&theme==='all')await new Promise(resolve=>setTimeout(resolve,180));
    for(let i=0;i<limit;i++){const id=idFromOffset(cursor+i,genre,theme);if(id===null)break;items.push(generatePreview(id,day));}
    body={items,total,nextCursor:cursor+items.length<total?String(cursor+items.length):null};
   }else if(url.pathname.startsWith('/api/journal/')){
    const id=Number(url.pathname.split('/').at(-1));
    if(id===42&&day==='2026-12-07')await new Promise(resolve=>setTimeout(resolve,150));
    body={...generateJournal(id,day),stored:id<=1000000,storage:id<=1000000?'r2-archive':'deterministic-virtual'};
   }else if(url.pathname==='/api/collective')body=sampleSummary(1600,day);
   else{res.writeHead(404);res.end();return;}
   res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body));return;
  }
  const path=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(!['index.html','styles.css','app.mjs','generator.mjs'].includes(path)){res.writeHead(404);res.end();return;}
  const types={html:'text/html',css:'text/css',mjs:'application/javascript'};
  res.writeHead(200,{'Content-Type':types[path.split('.').at(-1)]});res.end(await readFile(new URL(path,root)));
 }catch(error){res.writeHead(500);res.end(error.message);}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1600,height:1100}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 // Prove the complete viewer works even with no CDN/Three.js/D3 downloads.
 await page.route('https://cdn.jsdelivr.net/**',route=>route.abort());
 await page.goto(origin,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#backendStatus').classList.contains('online'));
 await page.waitForFunction(()=>document.querySelectorAll('.feed-card').length===28);
 assert.equal(await page.locator('#physicalCount').innerText(),'1,000,000');
 assert.equal(await page.locator('#archiveBytes').innerText(),'262.07 MB');
 assert.equal(await page.locator('#archivePending').innerText(),'19');
 assert.equal(await page.locator('#archiveFailed').innerText(),'2');
 await page.locator('.archive-cost summary').click();
 assert.match(await page.locator('#archiveCost').innerText(),/\$12\.34.*\$25\.00/);
 assert.equal(await page.locator('#rendererTag').innerText(),'CANVAS 2D FALLBACK');
 assert.equal(await page.locator('#stage canvas').count(),1);
 await page.locator('#loadMore').click();
 await page.waitForFunction(()=>document.querySelectorAll('.feed-card').length===56);

 const genre=await page.locator('#genreSelect option').nth(1).getAttribute('value');
 await page.locator('#genreSelect').selectOption(genre);
 await page.locator('#themeSelect').selectOption('Learning');
 await page.waitForFunction(()=>document.querySelectorAll('.feed-card').length===28);
 await page.waitForTimeout(220);
 assert.equal(await page.locator('.feed-card').count(),28,'stale unfiltered page must not append after a newer filter');
 for(const text of await page.locator('.feed-card .genre').allTextContents())assert.equal(text,genre);
 for(const text of await page.locator('.feed-card small').allTextContents())assert.match(text,/Learning/);

 await page.locator('#jumpInput').fill('42');await page.locator('#jumpButton').click();
 await page.locator('#dayInput').fill('2026-12-08');await page.locator('#dayInput').dispatchEvent('change');
 await page.waitForFunction(()=>document.querySelector('#journalProvenance').textContent.includes('2026-12-08'));
 await page.waitForTimeout(180);
 assert.match(await page.locator('#journalProvenance').innerText(),/2026-12-08/,'stale day response must not replace selected date');
 assert.equal(await page.locator('#journalSource').innerText(),'R2 STORED');
 assert.ok(await page.locator('.timeline-item').count()>0);
 const times=await page.locator('.timeline-item time').allTextContents();assert.deepEqual(times,[...times].sort());
 await page.locator('#timeSlider').fill('600');await page.locator('#timeSlider').dispatchEvent('input');
 assert.equal(await page.locator('.timeline-item.at-time').count(),1);
 await page.locator('#showMemory3d').click();assert.equal(await page.locator('#viewSelect').inputValue(),'memory');

 await page.locator('#jumpInput').fill('500000000');await page.locator('#jumpButton').click();
 await page.waitForFunction(()=>document.querySelector('#journalSource').textContent==='API VIRTUAL');
 assert.match(await page.locator('#journalProvenance').innerText(),/not been physically archived/);

 disconnected=true;await page.locator('#refreshStorage').click();
 await page.waitForFunction(()=>document.querySelector('#backendStatus').classList.contains('offline'));
 assert.equal(await page.locator('#physicalCount').innerText(),'—');
 await page.locator('#jumpInput').fill('42');await page.locator('#jumpButton').click();
 await page.waitForFunction(()=>document.querySelector('#journalSource').textContent==='LOCAL FICTION');
 assert.match(await page.locator('#journalProvenance').innerText(),/does not verify a stored R2 record/);
 assert.equal(await page.locator('#feedMode').innerText(),'LOCAL FICTION');
 assert.deepEqual(errors,[]);
 await mkdir(out,{recursive:true});await page.screenshot({path:fileURLToPath(new URL('offline-fallback.png',out)),fullPage:true});
 disconnected=false;await page.locator('#refreshStorage').click();
 await page.waitForFunction(()=>document.querySelector('#backendStatus').classList.contains('online'));
 await page.locator('#jumpInput').fill('42');await page.locator('#jumpButton').click();
 await page.waitForFunction(()=>document.querySelector('#journalSource').textContent==='R2 STORED');
 await page.screenshot({path:fileURLToPath(new URL('live-status-fixture.png',out)),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'mobile layout must not overflow');
 await page.screenshot({path:fileURLToPath(new URL('mobile-fixture.png',out)),fullPage:true});
 const report={passed:true,mode:'Headless Chromium, local API fixture, CDN blocked, Canvas2D/SVG fallback',checks:['live physical/byte/pending/failure/cost counters','cursor paging','filter request race','journal date request race','stored vs API virtual vs local provenance','memory timeline and view switch','offline/reconnect','mobile width'],pageErrors:errors};
 await writeFile(new URL('smoke-report.json',out),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
