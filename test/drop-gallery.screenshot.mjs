// CI screenshot test for the fullscreen Digital Pensieve gallery.
// Run locally with: npm install --no-save playwright@1.56.1 pngjs@7 && npx playwright install chromium && node test/drop-gallery.screenshot.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdir } from 'node:fs/promises';
const output='artifacts/drop-gallery';
await mkdir(output,{recursive:true});
let server=null,base=process.env.TARGET_URL;
if(!base){
  const socket=createServer();
  await new Promise((resolve,reject)=>socket.listen(0,'127.0.0.1',err=>err?reject(err):resolve()));
  const port=socket.address().port;
  await new Promise(resolve=>socket.close(resolve));
  server=spawn('bun',['run','server.ts'],{stdio:'ignore',env:{...process.env,PORT:String(port)}});
  base='http://127.0.0.1:'+port+'/visualizations/drop-ripple-100-frame-gallery.html';
  let started=false;
  for(let i=0;i<100;i++){
    try{const r=await fetch('http://127.0.0.1:'+port+'/healthz');if(r.ok){started=true;break;}}catch{}
    await new Promise(resolve=>setTimeout(resolve,150));
  }
  assert.ok(started,'local Bun server must start');
}
const url=base+(base.includes('?')?'&':'?')+'utm_source=chatgpt.com#frame-1';
const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1366,height:900},deviceScaleFactor:1});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});
  assert.equal(response.status(),200,'gallery must return HTTP 200');
  await page.waitForFunction(()=>document.querySelector('#count')?.textContent==='1 / 100');
  await page.waitForFunction(()=>document.querySelector('#frame')?.contentDocument?.body?.dataset?.renderer,undefined,{timeout:35000});
  const inner=page.frameLocator('#frame');
  const renderer=await inner.locator('body').getAttribute('data-renderer');
  assert.match(renderer,/^(threejs|canvas2d)$/);
  await inner.locator('#scrub').evaluate(el=>{el.value='405';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForTimeout(850);
  const embeddedTimeline=await inner.locator('.timeline').evaluate(el=>getComputedStyle(el).display);
  assert.equal(embeddedTimeline,'none','embedded Drop timeline must not overlap gallery arrows');
  const profile=await inner.locator('#profile path:not(.axis)').getAttribute('d');
  assert.ok(profile?.startsWith('M'),'the radial D3 profile must render');
  assert.equal(errors.length,0,'uncaught JavaScript errors: '+errors.join('; '));
  const bitmap=PNG.sync.read(await inner.locator('#scene').screenshot({path:output+'/00-drop-canvas.png'}));
  let bright=0;
  for(let p=0;p<bitmap.data.length;p+=4){
    if(bitmap.data[p]>100&&bitmap.data[p+1]>100&&bitmap.data[p+2]>100&&bitmap.data[p+3]>100)bright++;
  }
  assert.ok(bright>300,'ripple rings must be visibly rendered, not just a single droplet; bright pixel count='+bright);
  await page.screenshot({path:output+'/01-drop-in-gallery.png',fullPage:true});
  await page.getByRole('button',{name:'Next painting'}).click();
  await page.waitForFunction(()=>document.querySelector('#count')?.textContent==='2 / 100');
  await page.waitForFunction(()=>document.querySelector('#loadMessage')?.hidden===true,undefined,{timeout:30000});
  const second=await page.locator('#frame').getAttribute('src');
  assert.ok(second&&!second.includes('drop-ripple-study.html')&&!second.startsWith('about:'),'Next must load another real painting, not a placeholder');
  await page.screenshot({path:output+'/02-next-painting.png',fullPage:true});
  await page.getByRole('button',{name:'Previous painting'}).click();
  await page.waitForFunction(()=>document.querySelector('#count')?.textContent==='1 / 100');
  assert.match(page.url(),/#frame-1$/);
  assert.match(page.url(),/utm_source=chatgpt.com/);
  await page.screenshot({path:output+'/03-return-to-drop.png',fullPage:true});
  console.log('PASS: '+(process.env.TARGET_URL?'production':'local')+' HTTP 200, renderer='+renderer+', visible pixels='+bright+', D3 chart, 100 paintings, arrows, deep links, no page errors');
}finally{
  await browser.close();
  if(server)server.kill('SIGTERM');
}