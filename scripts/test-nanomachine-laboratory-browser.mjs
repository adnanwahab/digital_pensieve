/**
 * Hermetic Nanomachine Laboratory browser smoke test.
 * Deliberately disables WebGPU so that basic interactive controls and honest
 * CPU fallback are always testable on GitHub Actions runners.
 *
 * npm install --no-save --package-lock=false playwright@1.62.1
 * npx playwright install chromium
 * node scripts/test-nanomachine-laboratory-browser.mjs
 */
import assert from "node:assert/strict";
import http from "node:http";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";

const root = fileURLToPath(new URL("../", import.meta.url));
const html = await readFile(root+"public/visualizations/nanomachine-laboratory.html");
const script = await readFile(root+"public/visualizations/nanomachine-laboratory.js");
const assets=new Map([
  ["/visualizations/nanomachine-laboratory.html",[html,"text/html; charset=utf-8"]],
  ["/visualizations/nanomachine-laboratory.js",[script,"text/javascript; charset=utf-8"]]
]);
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,"http://localhost");
  const asset=assets.get(url.pathname);
  if(!asset){res.writeHead(404);res.end("Not found");return;}
  res.writeHead(200,{"content-type":asset[1],"cache-control":"no-store"});
  res.end(asset[0]);
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const port=server.address().port;
let browser;
try{
  browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-features=WebGPU"]});
  const page=await browser.newPage({viewport:{width:1200,height:900}});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,"gpu",{get(){return undefined},configurable:true});
  });
  await page.goto("http://127.0.0.1:"+port+"/visualizations/nanomachine-laboratory.html");
  await page.waitForFunction(()=>document.getElementById("engine").textContent.includes("CPU fallback"),null,{timeout:12000});
  assert.match(await page.textContent("#activeCount"),/12,000 active agents/);
  console.log("PASS: no-GPU browser visibly falls back to 12,000 actual agents");
  assert.equal(await page.locator('#program option[value="5"]').isDisabled(),true);
  await page.click("#future");
  assert.equal(await page.locator('#program option[value="5"]').isDisabled(),false);
  await page.selectOption("#program","5");
  assert.match(await page.textContent("#programNote"),/FICTIONAL FUTURE/);
  await page.click("#grounded");
  assert.equal(await page.inputValue("#program"),"1");
  assert.equal(await page.locator('#program option[value="5"]').isDisabled(),true);
  console.log("PASS: speculative repair is gated behind the future mode");
  const rect=await page.locator("#viewport").boundingBox();
  await page.mouse.click(rect.x+rect.width*.56,rect.y+rect.height*.47);
  assert.match(await page.textContent("#targetPosition"),/Target 56%, 47%/);
  await page.$eval("#magnet",el=>{el.value="88";el.dispatchEvent(new Event("input",{bubbles:true}));});
  assert.equal(await page.textContent("#magnetVal"),"88%");
  await page.click("#barriers");
  assert.equal(await page.getAttribute("#barriers","aria-pressed"),"false");
  await page.click("#trails");
  assert.equal(await page.getAttribute("#trails","aria-pressed"),"true");
  console.log("PASS: target, actuation and visual toggles update");
  await page.selectOption("#particleCount","1000000");
  assert.match(await page.textContent("#activeCount"),/12,000 active agents/);
  assert.match(await page.textContent("#capacityNote"),/not the selected millions/);
  console.log("PASS: CPU fallback never claims to simulate a million particles");
  await page.click("#play");
  assert.match(await page.textContent("#play"),/Resume simulation/);
  await page.click("#play");
  assert.match(await page.textContent("#play"),/Pause simulation/);
  await page.click("#reset");
  await page.waitForTimeout(100);
  assert.deepEqual(errors,[],"No uncaught browser JavaScript exceptions");
  console.log("PASS: pause, resume and reseed without JS errors");
  await page.setViewportSize({width:390,height:850});
  await page.waitForTimeout(100);
  const overflows=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+6);
  assert.equal(overflows,false,"No horizontal page overflow on a narrow viewport");
  console.log("PASS: responsive mobile layout");
}finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
}