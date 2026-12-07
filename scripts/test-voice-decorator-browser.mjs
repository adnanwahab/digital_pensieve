/**
 * Hermetic Voice Studio browser regressions. Uses real application modules with
 * local museum/painting fixtures and a deterministic mock edit API; no API key,
 * external network, microphone device, production request or GPU is required.
 *
 * npm install --no-save --package-lock=false playwright@1.62.1
 * npx playwright install --with-deps chromium
 * node scripts/test-voice-decorator-browser.mjs
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../', import.meta.url));
const files = [
  'voice-agent-gallery-decorator.html', 'voice-decorator/app.js',
  'voice-decorator/model.js', 'voice-decorator/validation.js', 'voice-decorator/style.css',
  'gallery/model.js', 'mueseum-mode/painting-links.js', 'mueseum-mode/decorator-bridge.js',
];
const assets = new Map(await Promise.all(files.map(async name => [`/${name}`, await readFile(`${root}public/${name}`)])));
const pendingResponses = new Set();
const receivedCommands = [];
let server, browser, notifySlowRequest, failures = 0;

const painting = (title, edited = false) => `<!doctype html><html lang="en"><head><title>${title}</title>
<style>@keyframes drift{from{transform:translateX(0)}to{transform:translateX(8px)}}#orb{animation:drift 2s infinite alternate;width:20px;height:20px;background:gold}</style></head>
<body><h1>${title}</h1><div id="orb"></div><p id="edit-marker">${edited ? 'Edited moon' : 'Published painting'}</p>
<label>Speed <input aria-label="Speed" id="speed" type="range" min="0" max="10" value="1"></label>
<label>Visible mood label<select aria-label="Mood"><option value="calm">Calm</option><option value="happy">Happy</option></select></label>
<label>Atomic property<select id="property"><option value="Electronegativity">Electronegativity (Pauling)</option><option value="IonizationEnergy">First ionization energy (eV)</option><option value="AtomicRadius">Atomic radius (pm)</option><option value="MeltingPoint">Melting point (K)</option><option value="BoilingPoint">Boiling point (K)</option><option value="Density">Density (g/cm³)</option></select></label>
<script>window.__documentId=Math.random().toString(36).slice(2);window.__inputCount=0;document.querySelector('#speed').addEventListener('input',()=>window.__inputCount++)</script></body></html>`;
const museum = `<!doctype html><html><head><title>Museum fixture</title></head><body><h1>Museum</h1><a id="gallery-link" href="/gallery.html">Search gallery</a>
<script type="module">import{installMuseumDecoratorBridge}from'/mueseum-mode/decorator-bridge.js';
window.__documentId=Math.random().toString(36).slice(2);window.__state={};let selected='';
installMuseumDecoratorBridge({applyState(state){window.__state=state},selectPainting(value){selected=value;return['orbit-study.html','wave-study.html'].includes(value)},getSelection(){return selected}});</script></body></html>`;
const unavailableMuseum = `<!doctype html><html data-museum-status="unavailable" data-museum-failure-reason="webgl"><head><title>Unavailable museum</title></head><body><p id="errMsg">The 3D museum needs WebGL, which is unavailable in this browser.</p><script>
const report=()=>parent.postMessage({type:'pensieve:decorator:unavailable',reason:'webgl',message:document.querySelector('#errMsg').textContent},location.origin);
addEventListener('message',event=>{if(event.source===parent&&event.origin===location.origin&&event.data?.type==='pensieve:decorator')report()});report();</script></body></html>`;
const gallery = '<!doctype html><html><head><title>Collection fixture</title></head><body><h1>All paintings</h1><a href="/?painting=orbit-study.html">Orbit Study</a><a href="/mueseum-mode/">Return to museum</a></body></html>';

function respond(response, body, type = 'text/html', status = 200) {
  if (response.destroyed) return;
  response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  response.end(body);
}
const json = (response, data) => respond(response, JSON.stringify(data), 'application/json');
async function route(request, response) {
  const url = new URL(request.url, 'http://fixture');
  if (url.pathname === '/api/visualizations') return json(response, { files: ['orbit-study.html', 'wave-study.html'] });
  if (url.pathname === '/api/gallery-decorator/health') return json(response, { configured: true });
  if (url.pathname === '/api/gallery-decorator') {
    let raw = ''; for await (const chunk of request) raw += chunk;
    const body = JSON.parse(raw); receivedCommands.push(body);
    if (body.command === 'Please begin a slow edit') {
      // Deliberately never finish this request: the cancellation test must abort
      // its fetch, drop later queued commands, then permit a new local command.
      pendingResponses.add(response); response.once('close', () => pendingResponses.delete(response)); notifySlowRequest?.(); return;
    }
    if (body.context.mode === 'code') return json(response, {
      summary: 'Added a moon to the selected painting.',
      actions: [{ type: 'draft', painting: body.context.painting, html: painting('Edited painting', true), summary: 'Added a moon' }],
    });
    if (body.command === 'Please color the heading purple') return json(response, {
      summary: 'The heading is purple.', actions: [{ type: 'css', css: 'h1 { color: rgb(128, 0, 128) !important; }' }],
    });
    return json(response, { summary: 'The mood is happy.', actions: [{ type: 'control', name: 'Mood', value: 'happy' }] });
  }
  if (url.pathname === '/mueseum-mode/') return respond(response, request.headers.cookie?.includes('test_museum_unavailable=1') ? unavailableMuseum : museum);
  if (url.pathname === '/gallery.html') return respond(response, gallery);
  if (url.pathname === '/visualizations/orbit-study.html' || url.pathname === '/visualizations/wave-study.html') {
    // A real navigation is asynchronous. Delay it to expose stale-document bugs
    // when the next item in a spoken list immediately targets a native control.
    const timer = setTimeout(() => respond(response, painting(url.pathname)), 180);
    response.once('close', () => clearTimeout(timer)); return;
  }
  if (url.pathname === '/voice-decorator/app.js' && request.headers.cookie?.includes('test_museum_unavailable=1')) {
    // Reproduce the real race: the iframe's inline failure and load event finish
    // before the parent's module dependency graph has installed its listeners.
    const timer = setTimeout(() => respond(response, assets.get(url.pathname), 'text/javascript'), 200);
    response.once('close', () => clearTimeout(timer)); return;
  }
  if (assets.has(url.pathname)) return respond(response, assets.get(url.pathname), url.pathname.endsWith('.js') ? 'text/javascript' : url.pathname.endsWith('.css') ? 'text/css' : 'text/html');
  return respond(response, 'Not found', 'text/plain', 404);
}

async function openStudio({ failMuseum = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  if (failMuseum) await context.addCookies([{ name: 'test_museum_unavailable', value: '1', url: base }]);
  // Exercise session continuity without acquiring a microphone or using a speech
  // service. Actual transcript capture still requires a manual browser test.
  await context.addInitScript(() => {
    if (window !== top) return;
    window.__studioId = Math.random().toString(36).slice(2);
    window.__voiceStarts = 0; window.__voiceStops = 0;
    window.SpeechRecognition = class {
      start() { ++window.__voiceStarts; queueMicrotask(() => this.onstart?.()); }
      abort() { ++window.__voiceStops; }
    };
  });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000); page.setDefaultNavigationTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(base + '/voice-agent-gallery-decorator.html');
    await page.waitForFunction(() => document.querySelector('#providerStatus').textContent === 'AI connected' && document.querySelector('#catalogCount').textContent === '2 paintings');
    if (failMuseum) await page.waitForFunction(() => document.querySelector('#galleryView').getAttribute('aria-pressed') === 'true' && document.querySelector('#previewStatus').textContent.includes('WebGL'));
    else await page.waitForFunction(() => document.querySelector('#museumFrame')?.contentWindow?.__state?.theme === 'dark');
    return { page, context, errors };
  } catch (error) {
    const state = await page.evaluate(() => ({
      status: document.querySelector('#previewStatus')?.textContent,
      gallerySelected: document.querySelector('#galleryView')?.getAttribute('aria-pressed'),
      museumStatus: document.querySelector('#museumFrame')?.contentDocument?.documentElement.dataset.museumStatus,
      museumError: document.querySelector('#museumFrame')?.contentDocument?.querySelector('#errMsg')?.textContent,
    })).catch(() => ({}));
    console.error('Studio startup state:', JSON.stringify({ ...state, errors }));
    await context.close(); throw error;
  }
}
async function idle(page) { await page.waitForFunction(() => document.querySelector('#queueStatus').textContent === 'Ready'); }
async function command(page, text, mode = 'style', expectedCount = 1, expectedStatus = 'done') {
  const previous = await page.locator('#commandLog li:not(.empty-log)').count();
  await page.locator('#commandMode').selectOption(mode);
  await page.locator('#commandInput').fill(text);
  await page.locator('#runBtn').click();
  await page.waitForFunction(count => document.querySelectorAll('#commandLog li:not(.empty-log)').length >= count, previous + expectedCount);
  await idle(page);
  const outcomes = await page.locator('#commandLog li:not(.empty-log)').evaluateAll((entries, start) => entries.slice(start).map(entry => ({ state: entry.dataset.status, message: entry.textContent })), previous);
  assert.equal(outcomes.length, expectedCount, JSON.stringify(outcomes));
  assert(outcomes.every(outcome => outcome.state === expectedStatus), JSON.stringify(outcomes));
}
async function clickQueueButton(page, selector) {
  const previous = await page.locator('#commandLog li:not(.empty-log)').count();
  await page.locator(selector).click();
  await page.waitForFunction(count => document.querySelectorAll('#commandLog li:not(.empty-log)').length > count, previous);
  await idle(page);
  assert.equal(await page.locator('#commandLog li').last().getAttribute('data-status'), 'done', await page.locator('#commandLog li').last().innerText());
}
async function test(name, check, options = {}) {
  let studio, watchdog;
  try {
    studio = await openStudio(options);
    await Promise.race([check(studio.page), new Promise((_, reject) => {
      watchdog = setTimeout(() => reject(Error('Browser regression exceeded 45 seconds.')), 45000);
    })]);
    assert.deepEqual(studio.errors, [], 'Unexpected browser exceptions');
    console.log(`PASS ${name}`);
  } catch (error) {
    failures++; console.error(`FAIL ${name}\n${error.stack || error}`);
    if (studio) console.error('Command log:', await studio.page.locator('#commandLog').innerText().catch(() => '(unavailable)'));
  } finally { clearTimeout(watchdog); await studio?.context.close(); }
}

let base;
try {
  server = http.createServer((request, response) => { void route(request, response).catch(error => respond(response, String(error), 'text/plain', 500)); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}) });

  await test('museum is default; warm theme preserves iframe and voice session', async page => {
    assert.equal(await page.locator('#museumView').getAttribute('aria-pressed'), 'true');
    assert(await page.locator('#museumFrame').isVisible());
    assert.equal(await page.locator('#museumFrame').getAttribute('allow'), 'microphone; autoplay; fullscreen');
    await page.locator('#voiceBtn').click();
    const before = await page.evaluate(() => ({ studio: window.__studioId, museum: document.querySelector('#museumFrame').contentWindow.__documentId }));
    await command(page, 'Use a warm theme');
    const after = await page.evaluate(() => ({ studio: window.__studioId, museum: document.querySelector('#museumFrame').contentWindow.__documentId, theme: document.querySelector('#museumFrame').contentWindow.__state.theme, starts: window.__voiceStarts, stops: window.__voiceStops }));
    assert.equal(after.studio, before.studio); assert.equal(after.museum, before.museum);
    assert.equal(after.theme, 'warm'); assert.equal(after.starts, 1); assert.equal(after.stops, 0);
  });

  await test('unavailable 3D falls back to all paintings; local edits and voice survive retry', async page => {
    assert(await page.locator('#galleryFrame').isVisible());
    assert.match(await page.locator('#previewStatus').textContent(), /WebGL/);
    assert.equal(await page.locator('#reloadBtn').textContent(), 'Retry 3D museum');
    await page.locator('#voiceBtn').click();
    const studioId = await page.evaluate(() => window.__studioId);
    const started = Date.now();
    await command(page, 'Make the walls red', 'style', 1, 'error');
    assert(Date.now() - started < 5000, 'An unavailable museum must fail immediately, not wait for a bridge timeout');
    assert.match(await page.locator('#commandLog li').last().textContent(), /3D museum is unavailable/);
    await command(page, 'Open orbit study; set Speed to 3', 'style', 2);
    assert.equal(await page.frameLocator('#paintingFrame').locator('#speed').inputValue(), '3');
    await page.locator('#museumView').click();
    await page.waitForFunction(() => document.querySelector('#galleryView').getAttribute('aria-pressed') === 'true');
    assert.match(await page.locator('#previewStatus').textContent(), /WebGL/);
    // The explicit retry changes only the museum frame, and succeeds if the
    // browser's rendering capability becomes available on a later attempt.
    await page.context().clearCookies();
    await clickQueueButton(page, '#reloadBtn');
    await page.waitForFunction(() => document.querySelector('#museumFrame')?.contentWindow?.__state?.theme === 'dark');
    assert.equal(await page.locator('#museumView').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#reloadBtn').textContent(), 'Reload preview');
    assert.deepEqual(await page.evaluate(() => ({ id: window.__studioId, starts: window.__voiceStarts, stops: window.__voiceStops })), { id: studioId, starts: 1, stops: 0 });
  }, { failMuseum: true });

  await test('command lists await new painting before native-control updates', async page => {
    await command(page, 'Open orbit study; set Speed to 4; open wave study; set Speed to 7', 'style', 4);
    assert.equal(await page.frameLocator('#paintingFrame').locator('#speed').inputValue(), '7');
    await command(page, 'Open orbit study');
    assert.equal(await page.frameLocator('#paintingFrame').locator('#speed').inputValue(), '4');
    await command(page, 'Please choose a happy mood');
    assert.equal(await page.frameLocator('#paintingFrame').locator('select[aria-label="Mood"]').inputValue(), 'happy');
    const request = receivedCommands.at(-1);
    const options = request.context.controls.find(control => control.type === 'select').options;
    assert.deepEqual(options.map(option => option.value), ['calm', 'happy']);
    assert.deepEqual(options.map(option => option.label), ['Calm', 'Happy']);
  });

  await test('wrapped labels name controls without including their long option text', async page => {
    await command(page, 'Open orbit study');
    const property = page.frameLocator('#paintingFrame').locator('#property');
    assert((await property.locator('..').textContent()).length > 120, 'Fixture must reproduce the long-label bug');
    await command(page, 'Set Atomic property to AtomicRadius');
    assert.equal(await property.inputValue(), 'AtomicRadius');
    await command(page, 'Please choose a happy mood');
    const controls = receivedCommands.at(-1).context.controls;
    const descriptor = controls.find(control => control.name === 'Atomic property');
    assert(descriptor, 'AI context must contain the visible wrapped-label name');
    assert(descriptor.options.some(option => option.value === 'AtomicRadius'));
    assert(controls.some(control => control.name === 'Mood'), 'Explicit aria-label retains priority over wrapping label text');
    assert(!controls.some(control => control.name === 'Visible mood label'));
    assert.equal(await property.locator('option').count(), 6, 'Label discovery must not mutate the live select');
    await command(page, 'Set Atomic property to Density');
    assert.equal(await property.inputValue(), 'Density', 'Control name remains stable after selection changes');
  });

  await test('named museum target works from painting; embedded gallery navigation keeps museum', async page => {
    await command(page, 'Open orbit study');
    const before = await page.locator('#museumFrame').evaluate(frame => frame.contentWindow.__documentId);
    await command(page, 'Make the museum dark');
    assert.equal(await page.locator('#museumView').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#museumFrame').evaluate(frame => frame.contentWindow.__state.theme), 'dark');
    await page.frameLocator('#museumFrame').locator('#gallery-link').click();
    await page.waitForFunction(() => document.querySelector('#galleryView').getAttribute('aria-pressed') === 'true');
    await page.locator('#museumView').click();
    assert.equal(await page.locator('#museumFrame').evaluate(frame => frame.contentWindow.__documentId), before);
    assert(new URL(await page.locator('#museumFrame').evaluate(frame => frame.contentWindow.location.href)).pathname === '/mueseum-mode/');
  });

  await test('code draft undo, redo and reload preserve the studio voice session', async page => {
    await command(page, 'Open orbit study');
    await page.locator('#voiceBtn').click();
    const studioId = await page.evaluate(() => window.__studioId);
    const original = await page.locator('#paintingFrame').evaluate(frame => frame.contentWindow.__documentId);
    await command(page, 'Add a moon', 'code');
    assert(await page.locator('#codeFrame').isVisible());
    assert.equal(await page.frameLocator('#codeFrame').locator('#edit-marker').textContent(), 'Edited moon');
    assert(!(await page.locator('#codeFrame').getAttribute('sandbox')).includes('allow-same-origin'));
    await clickQueueButton(page, '#undoBtn');
    assert(await page.locator('#paintingFrame').isVisible());
    await clickQueueButton(page, '#redoBtn');
    assert(await page.locator('#codeFrame').isVisible());
    assert.equal(await page.frameLocator('#codeFrame').locator('#edit-marker').textContent(), 'Edited moon');
    assert.equal(await page.locator('#paintingFrame').evaluate(frame => frame.contentWindow.__documentId), original);
    const draftBeforeReload = await page.frameLocator('#codeFrame').locator('body').evaluate(() => window.__documentId);
    await command(page, 'Reload preview');
    assert.notEqual(await page.frameLocator('#codeFrame').locator('body').evaluate(() => window.__documentId), draftBeforeReload);
    assert.deepEqual(await page.evaluate(() => ({ id: window.__studioId, starts: window.__voiceStarts, stops: window.__voiceStops })), { id: studioId, starts: 1, stops: 0 });
  });

  await test('CSS and animation edits update opaque code draft without reloading it', async page => {
    await command(page, 'Open orbit study'); await command(page, 'Add a moon', 'code');
    const draft = page.frameLocator('#codeFrame');
    const before = await draft.locator('body').evaluate(() => window.__documentId);
    await command(page, 'Please color the heading purple');
    const draftFrame = await (await page.locator('#codeFrame').elementHandle()).contentFrame();
    await draftFrame.waitForFunction(() => getComputedStyle(document.querySelector('h1')).color === 'rgb(128, 0, 128)', undefined, { timeout: 10000 });
    assert.equal(await draft.locator('body').evaluate(() => window.__documentId), before);
    await command(page, 'Set animation speed to 2');
    await draftFrame.waitForFunction(() => { const animations = document.querySelector('#orb').getAnimations(); return animations.length > 0 && animations.every(animation => animation.playbackRate === 2); }, undefined, { timeout: 10000 });
    assert.equal(await draft.locator('body').evaluate(() => window.__documentId), before);
  });

  await test('cancel aborts slow AI request, drops pending commands and allows new ones', async page => {
    const before = receivedCommands.length;
    const arrived = new Promise(resolve => { notifySlowRequest = resolve; });
    await page.locator('#commandInput').fill('Please begin a slow edit; make the walls red');
    await page.locator('#runBtn').click();
    await page.waitForFunction(() => document.querySelector('#commandLog').textContent.includes('AI is planning'));
    // Synchronize on the actual mocked request, not an arbitrary sleep.
    await Promise.race([arrived, new Promise((_, reject) => { const timer = setTimeout(() => reject(Error('The slow request did not reach the fixture server.')), 10000); timer.unref(); })]);
    notifySlowRequest = null;
    assert(receivedCommands.length >= before + 1);
    await page.locator('#cancelQueue').click(); await idle(page);
    assert.equal(await page.locator('#commandLog li:not(.empty-log)').count(), 1);
    assert.equal(await page.locator('#commandLog li').last().getAttribute('data-status'), 'error');
    assert.notEqual(await page.locator('#museumFrame').evaluate(frame => frame.contentWindow.__state.wallColor), 'red');
    await command(page, 'Use a forest theme');
    assert.equal(await page.locator('#museumFrame').evaluate(frame => frame.contentWindow.__state.theme), 'forest');
  });

  await test('undo changes hidden museum too and reload restores saved draft', async page => {
    await command(page, 'Set lights to 120%'); await command(page, 'Open orbit study');
    await clickQueueButton(page, '#undoBtn');
    assert.equal(await page.locator('#museumFrame').evaluate(frame => frame.contentWindow.__state.lightIntensity), 1);
    await command(page, 'Make the walls midnight blue');
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#museumFrame')?.contentWindow?.__state?.wallColor === 'midnightblue');
    assert.equal(await page.locator('#museumView').getAttribute('aria-pressed'), 'true');
  });

  if (failures) throw Error(`${failures} Voice Studio browser regression(s) failed.`);
  console.log('Voice Studio: all 9 hermetic browser regressions passed. Speech-device access and production AI are outside this test.');
} finally {
  await browser?.close();
  for (const response of pendingResponses) response.destroy();
  server?.closeAllConnections();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
}
