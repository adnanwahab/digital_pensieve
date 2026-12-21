import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';

const pages = [
  'area-51-telepathy.html',
  'pours/2026-11-30/monday-morning-room.html',
  'pours/2026-12-05/eight-billion-blogs.html',
  'pours/2026-12-05/helios-law-town.html',
  'pours/2026-12-05/simulate-before-you-legislate.html',
  'signal-sphere-journal.html',
  'golden-geodesic.html',
  'bookmark-studio.html',
  'dreamcaster.html',
  'mini-symphony-research-orchestra.html',
  'helios-research-commons.html',
  'tenfold-morpheus-helios.html',
  'helios-morpheus-accord.html',
  'communal-science-lab.html',
  'public-proposal-workshop.html',
  'conversation-current-if-then.html',
  'nyc-311-sla-accountability.html',
  'civic-311/neighborhood-suitability-atlas.html',
  'citizen-lives-wants-memories.html',
  'github-pr-merge-audit.html',
  'comlink-meridian.html',
  'pachinko.html',
  'chimefall-pachinko.html',
  'frostbanner-ridge.html',
  'life-read-for-grace.html',
  'dynamicland-every-city.html',
  'aqueduct-into-brains.html',
  'wives_hivemind_world_simulation.html',
  'five-blogs-one-constitutional-amendment.html',
  'subtext-ai-sitcom.html',
  'contraption-lab.html',
  'temperance-quarter-pans.html',
  'netherbrain-atlas.html',
  'The Clip Museum.html',
  'feed-check.html',
  'same-deck-different-planet.html',
  'the-six-factions.html',
  'voice-dispatch.html',
  'point-cloud-walk.html',
  'courtroom-clash.html',
  'a-million-voices.html',
  'read-the-footnotes.html',
  'prime-radiant-dashboard.html',
  'source-particle-study.html',
];
const images = ['comlink-meridian-concept.jpg'];
let server, port, stderr = '';

before(async () => {
  const probe = createServer();
  await new Promise((resolve, reject) => probe.listen(0, '127.0.0.1', error => error ? reject(error) : resolve()));
  port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  server = spawn('bun', ['run', 'server.ts'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  server.stderr.on('data', chunk => { stderr = (stderr + chunk.toString()).slice(-8000); });
  let ready = false;
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) break;
    try {
      const response = await fetch('http://127.0.0.1:' + port + '/healthz');
      if (response.ok && (await response.text()).trim() === 'ok') { ready = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  assert.equal(ready, true, 'museum server did not start: ' + stderr);
});

after(() => { if (server && server.exitCode === null) server.kill('SIGTERM'); });


test('HTML exhibits and concept art are discovered and directly served by the museum', async () => {
  const response = await fetch('http://127.0.0.1:' + port + '/api/visualizations');
  assert.equal(response.status, 200);
  const { files } = await response.json();
  for (const page of pages) {
    const path = 'visualizations/' + page;
    assert.ok(files.includes(page), page + ' missing from /api/visualizations');
    const direct = await fetch('http://127.0.0.1:' + port + '/' + path);
    assert.equal(direct.status, 200, path + ' did not resolve directly');
    assert.match(direct.headers.get('content-type') || '', /text\/html/);
    assert.match(await direct.text(), /<!doctype html>/i);
  }
  for (const image of images) {
    const path = 'visualizations/' + image;
    assert.ok(files.includes(image), image + ' missing from /api/visualizations');
    const direct = await fetch('http://127.0.0.1:' + port + '/' + path);
    assert.equal(direct.status, 200, path + ' did not resolve directly');
    assert.match(direct.headers.get('content-type') || '', /image\/jpeg/);
    assert.ok(Number(direct.headers.get('content-length')) > 1000, path + ' is unexpectedly small');
  }
});

test('each HTML exhibit is titled, described, safe, and has valid inline JavaScript', async () => {
  for (const page of pages) {
    const html = await readFile('public/visualizations/' + page, 'utf8');
    assert.match(html, /<title>[^<]+<\/title>/i, page + ' missing title');
    assert.match(html, /<meta name="description" content="[^"]+"/i, page + ' missing description');
    assert.doesNotMatch(html, /<script\b[^>]*\bsrc=/i, page + ' has an external script dependency');
    assert.doesNotMatch(html, /<link\b[^>]*rel=["']stylesheet["'][^>]*href=/i, page + ' has an external stylesheet dependency');
    assert.doesNotMatch(html, /(?:sk-[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,})/, page + ' contains a credential-like string');

    const ids = [...html.matchAll(/\s+id=["']([^"']+)["']/gi)].map(match => match[1]);
    assert.equal(new Set(ids).size, ids.length, page + ' has duplicate DOM ids');
    const idSet = new Set(ids);
    for (const match of html.matchAll(/\$\(\s*["']([^"']+)["']\s*\)/g)) {
      assert.ok(idSet.has(match[1]), page + ' references missing #' + match[1]);
    }
    for (const match of html.matchAll(/getElementById\(\s*["']([^"']+)["']\s*\)/g)) {
      assert.ok(idSet.has(match[1]), page + ' references missing #' + match[1]);
    }

    for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (/type=["'](?:application\/json|importmap)["']/.test(match[1])) continue;
      const source = /type=["']module["']/.test(match[1])
        ? match[2].replace(/^\s*import\s+.*?from\s+["'][^"']+["']\s*;?\s*$/gm, '')
        : match[2];
      assert.doesNotThrow(() => new Function(source), page + ' contains invalid JavaScript');
    }
  }
});

test('Bookmark Studio opens private imports separately from the sample exhibit', async () => {
  const url = 'http://127.0.0.1:' + port;
  const { collection, filterCollection, museumUrl } = await import('../public/gallery/model.js');
  const { samples, describe } = await import('../public/bookmark-studio/model.js');
  const file = 'bookmark-studio.html';
  const [item] = filterCollection(collection([file]), 'reflect bookmarks', 'Memory & mind');
  assert.equal(item.title, 'Bookmark Studio');
  assert.equal(museumUrl(file), '/?painting=bookmark-studio.html');
  assert.equal(samples.length, 8);
  assert.ok(samples.every(s => !s.url && !s.author && s.id.length < 4));
  assert.equal(new Set(samples.map(s => describe(s).kind)).size, 8);
  const preview = await (await fetch(url + '/visualizations/' + file)).text();
  assert.match(preview, /href="\/staging\/bookmarks" target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(preview, /seedData|showDirectoryPicker|api\/staging|x\.com\//);
  for (const path of ['/staging/bookmarks', '/staging/bookmarks/']) {
    const res = await fetch(url + path);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.match(res.headers.get('cache-control'), /no-store/);
    const html = await res.text();
    assert.match(html, /Watch folder/);
    assert.doesNotMatch(html, /seedData|x\.com\//);
  }
  const thumb = await fetch(url + '/gallery/bookmark-studio.webp');
  assert.equal(thumb.status, 200);
  assert.match(thumb.headers.get('content-type'), /image\/webp/);
});

test('Neighborhood Suitability Atlas keeps simulated checks separate from the 50 public sources', async () => {
  const path = 'civic-311/neighborhood-suitability-atlas.html';
  const html = await readFile('public/visualizations/' + path, 'utf8');
  const { collection, filterCollection } = await import('../public/gallery/model.js');
  const items = filterCollection(collection([path]), '311 music', 'Society & democracy');
  assert.equal(items[0]?.title, 'Neighborhood Suitability Atlas');
  const data = JSON.parse(html.match(/<script type="application\/json" id="nyc">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data.sources.length, 50);
  assert.equal(new Set(data.sources.map(s => s.id)).size, 50);
  assert.equal(data.sources.filter(s => s.pilot).length, 6);
  for (const s of data.sources) assert.equal(s.url, 'https://data.cityofnewyork.us/d/' + s.id);
  const fn = html.slice(html.indexOf('function assess('), html.indexOf('function refresh('));
  const assess = new Function(fn + '\nreturn assess;')();
  assert.equal(assess(null, '0', '0'), null);
  assert.equal(assess('11111113', '1', '0').score, 7);
  assert.equal(assess('00000000', '0', '0').score, 8);
  assert.equal(assess('01230123', '*', '*').score, 8);
  assert.deepEqual(assess('0123', '1', '0').matches, [false, true, false, false]);
});

test('Range of Visions hangs in the hall, is described, and stays quiet inside a museum frame', async () => {
  const base = 'http://127.0.0.1:' + port;
  const { files } = await (await fetch(base + '/api/visualizations')).json();
  assert.ok(files.includes('range-of-visions.html'), 'range-of-visions.html missing from /api/visualizations');
  const response = await fetch(base + '/visualizations/range-of-visions.html');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') || '', /text\/html/);
  const html = await response.text();
  assert.match(html, /<title>Range of Visions<\/title>/);
  assert.match(html, /<meta name="description" content="[^"]{40,}"/);
  // In the hall it must not take focus or keystrokes from walking, and it leaves room for the Copy Link bar.
  assert.match(html, /const QUIET = FRAMED && !HOSTED/);
  assert.match(html, /!COARSE && !QUIET\) say\.focus/);
  assert.match(html, /closest\('\.canvas-slot'\)/);
  // Outside Claude, speech goes through the browser's own recognizer.
  assert.match(html, /webkitSpeechRecognition/);
  const ids = [...html.matchAll(/\s+id=["']([^"']+)["']/gi)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'duplicate DOM ids');
  for (const match of html.matchAll(/\$\(\s*["']([^"']+)["']\s*\)/g)) assert.ok(ids.includes(match[1]), 'references missing #' + match[1]);
  const module = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^\s*import\s+.*?from\s+["'][^"']+["']\s*;?\s*$/gm, '');
  assert.doesNotThrow(() => new Function(module), 'invalid JavaScript');
});

test('Area 51 telepathy lab loads nothing from outside, clears the link bar in the hall, and leaves the hall its keys', async () => {
  const html = await readFile('public/visualizations/area-51-telepathy.html', 'utf8');
  assert.doesNotMatch(html, /https?:\/\//, 'everything must come from the museum');
  assert.match(html, /window\.frameElement\.closest\('\.canvas-slot'\)/);
  assert.match(html, /\.in-hall body\{padding-bottom:66px\}/, "the controls must clear the hall's link bar");
  // Enter in the thought box is the only key it handles; the hall already ignores keys typed into inputs.
  assert.deepEqual([...new Set([...html.matchAll(/e\.key\s*===\s*'([^']+)'/g)].map(m => m[1]))], ['Enter']);
  assert.doesNotMatch(html, /keydown[^\n]*(?:Arrow|Key[WASD]|Space)/, 'movement keys belong to the hall');
  assert.doesNotMatch(html, /claimsMuseumKeys/);
});

test('Prime Radiant dashboard carries its own data and model, clears the link bar, and leaves the hall its keys', async () => {
  const html = await readFile('public/visualizations/prime-radiant-dashboard.html', 'utf8');
  assert.doesNotMatch(html, /\b(?:src|href)=["']?(?:https?:)?\/\//i, 'everything must come from the page itself');
  assert.doesNotMatch(html, /\bfetch\(/, 'the simulated data is inlined, not fetched');
  const data = JSON.parse(html.match(/<script type="application\/json" id="pr-data">([\s\S]*?)<\/script>/)[1]);
  for (const set of ['kpis', 'history', 'ensemble', 'runs_packed', 'leverage', 'scenarios', 'reflexivity', 'skill', 'calibration', 'feeds', 'amendments']) {
    assert.ok(Array.isArray(data[set]) && data[set].length > 0, set + ' missing from the inlined data');
  }
  assert.match(html, /<pre class="pr-code"><code>[\s\S]*def step\(/, "the model's code hangs with the painting");
  assert.match(html, /window\.frameElement\.closest\('\.canvas-slot'\)/);
  assert.match(html, /\.in-hall body \{ padding-bottom: 66px; \}/, "the page must clear the hall's link bar");
  // Inside a museum frame the charts take no keys, so arrows and WASD keep walking the visitor.
  assert.match(html, /const inHall = document\.documentElement\.classList\.contains\('in-hall'\)/);
  assert.match(html, /if \(inHall\) return;\n\s*svg\.on\('focus'/);
  assert.doesNotMatch(html, /claimsMuseumKeys/);
});

test('proposal workshop embeds the full public 100-goal catalog and keeps work local', async () => {
  const html = await readFile('public/visualizations/public-proposal-workshop.html', 'utf8');
  const match = html.match(/<script id="catalog-data" type="application\/json">([\s\S]*?)<\/script>/i);
  assert.ok(match, 'embedded catalog missing');
  const goals = JSON.parse(match[1]);
  assert.equal(goals.length, 100);
  for (const id of ['HGA-012', 'HGA-051', 'HGA-091']) assert.ok(goals.some(goal => goal.id === id), id + ' missing');
  assert.match(html, /localStorage/);
  assert.match(html, /not a public vote/i);
  assert.match(html, /not enacted laws/i);
});

test('merge audit painting records the corrected five-repository snapshot and six merges', async () => {
  const html = await readFile('public/visualizations/github-pr-merge-audit.html', 'utf8');
  assert.match(html, /198 open PRs/);
  assert.match(html, /186 of 198/);
  assert.match(html, /80 other repositories/);
  assert.match(html, /Digital Pensieve · PR #46/);
  assert.match(html, /name:'Digital Pensieve',open:5,merged:1/);
  assert.match(html, /name:'HeliosHTML',open:6,merged:2/);
});

test('Five Blogs painting is a labeled mockup that names the five blogs and invents no posts', async () => {
  const html = await readFile('public/visualizations/five-blogs-one-constitutional-amendment.html', 'utf8');
  assert.match(html, /Mockup · sample run/);
  for (const blog of ['The Volokh Conspiracy', 'Balkinization', 'Verfassungsblog', 'Lawfare', 'Collective Intelligence Project']) assert.ok(html.includes(blog), blog + ' missing');
  assert.match(html, /38 of 50 states ratify/);
  assert.match(html, /clause S-006/);
  assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org\/2000\/svg)/, 'painting must not load or link outside resources');
});

test('Subtext is self-contained, has an original cast, and only links out to timestamped YouTube moments', async () => {
  const html = await readFile('public/visualizations/subtext-ai-sitcom.html', 'utf8');
  for (const name of ['Milo', 'June', 'Oscar', 'Dot']) assert.ok(html.includes(`name:'${name}'`), name + ' missing from the cast');
  assert.doesNotMatch(html, /fonts\.googleapis|fonts\.gstatic/, 'fonts must be embedded, not fetched');
  assert.match(html, /@font-face\{font-family:Caveat;[^}]*base64,/);
  assert.match(html, /Show transcript/);
  assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org\/2000\/svg|www\.youtube\.com\/watch\?v=)/, 'only timestamp links back to YouTube may point outside');
});

test('Subtext turns a pasted YouTube transcript into timed lines with speakers', async () => {
  const html = await readFile('public/visualizations/subtext-ai-sitcom.html', 'utf8');
  const start = html.indexOf('const toSec='), end = html.indexOf('function castFor(');
  assert.ok(start > 0 && end > start, 'transcript parser missing');
  const parseTranscript = new Function(html.slice(start, end) + '\nreturn parseTranscript;')();
  const lines = parseTranscript("0:00\n>> hey everyone welcome back\n0:03\nso today we're testing\n0:05\n>> you set your alarm for 5 a.m. once\n0:09\nJUNE: Honestly. Fine.");
  assert.deepEqual(lines.map(line => [line.t, line.spk, line.text]), [
    [0, 'Speaker 1', "Hey everyone welcome back so today we're testing"],
    [5, 'Speaker 2', 'You set your alarm for 5 a.m. once'],
    [9, 'JUNE', 'Honestly.'],
    [9, 'JUNE', 'Fine.'],
  ]);
});

test('Contraption Lab runs on the vendored three.js WebGPU build and Jolt, with nothing loaded from outside', async () => {
  const base = 'http://127.0.0.1:' + port;
  const html = await readFile('public/visualizations/contraption-lab.html', 'utf8');
  assert.match(html, /new THREE\.WebGPURenderer/);
  assert.match(html, /isWebGPUBackend/);
  assert.match(html, /from '\.\.\/vendor\/three-r186\/three\.webgpu\.min\.js'/);
  assert.match(html, /from '\.\.\/vendor\/jolt-physics-1\.1\.1\/jolt-physics\.wasm-compat\.js'/);
  assert.doesNotMatch(html, /type=["']importmap["']/);
  assert.doesNotMatch(html, /https?:\/\//, 'painting must not load or link outside resources');
  // the hall owns Space, arrows and right-drag while a painting has focus
  assert.match(html, /classList\.add\('framed'\)/);
  const catalog = (await (await fetch(base + '/api/visualizations')).json()).files;
  for (const [path, type, min] of [
    ['/vendor/jolt-physics-1.1.1/jolt-physics.wasm-compat.js', /javascript/, 1000000],
    ['/vendor/three-r186/addons/OrbitControls.js', /javascript/, 10000],
    ['/vendor/three-r186/addons/RoomEnvironment.js', /javascript/, 2000],
    ['/vendor/fonts/rubik-latin-wght-normal.woff2', /font\/woff2/, 10000],
    ['/vendor/fonts/patrick-hand-latin-400-normal.woff2', /font\/woff2/, 10000],
  ]) {
    assert.ok(!catalog.includes(path.split('/').pop()), path + ' must not become a painting');
    const asset = await fetch(base + path);
    assert.equal(asset.status, 200, path);
    assert.match(asset.headers.get('content-type') || '', type, path);
    assert.ok((await asset.arrayBuffer()).byteLength > min, path + ' was truncated');
  }
  for (const addon of ['OrbitControls.js', 'RoomEnvironment.js']) {
    const source = await readFile('public/vendor/three-r186/addons/' + addon, 'utf8');
    assert.match(source, /} from '\.\.\/three\.webgpu\.min\.js';/, addon + ' must import the vendored build');
    assert.doesNotMatch(source, /} from 'three';/, addon + ' still imports a bare specifier');
  }
});

test('Same Deck, Different Planet runs on vendored three.js r147 and local fonts, and leaves the hall its keys when framed', async () => {
  const base = 'http://127.0.0.1:' + port;
  const html = await readFile('public/visualizations/same-deck-different-planet.html', 'utf8');
  for (const file of ['three.min.js', 'OrbitControls.js', 'OutlineEffect.js']) {
    assert.match(html, new RegExp("from '\\.\\./vendor/three-r147/" + file.replace('.', '\\.') + "'"), file + ' import missing');
  }
  assert.ok(html.indexOf('three-r147/three.min.js') < html.indexOf('three-r147/OrbitControls.js'), 'three.js must be imported before its add-ons');
  assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org\/2000\/svg)/, 'painting must not load or link outside resources');
  assert.match(html, /classList\.add\('framed'\)/);
  assert.match(html, /if\(framed\)\{[^}]*k==='n'/, 'framed painting must leave arrows and Space to the hall');
  assert.match(html, /enablePan=!framed/, 'right-drag belongs to the hall when framed');
  for (const group of ['engineers', 'execs', 'marketing', 'legal', 'interns', 'cats', 'aliens']) {
    assert.equal((html.match(new RegExp('\\n ' + group + ':\\[', 'g')) || []).length, 10, group + ' must react to all ten slides');
  }
  const catalog = (await (await fetch(base + '/api/visualizations')).json()).files;
  for (const [path, type, min] of [
    ['/vendor/three-r147/three.min.js', /javascript/, 500000],
    ['/vendor/three-r147/OrbitControls.js', /javascript/, 10000],
    ['/vendor/three-r147/OutlineEffect.js', /javascript/, 5000],
    ['/vendor/fonts/fredoka-latin-wght-normal.woff2', /font\/woff2/, 10000],
    ['/vendor/fonts/nunito-latin-wght-normal.woff2', /font\/woff2/, 10000],
    ['/vendor/fonts/patrick-hand-latin-400-normal.woff2', /font\/woff2/, 10000],
  ]) {
    assert.ok(!catalog.includes(path.split('/').pop()), path + ' must not become a painting');
    const asset = await fetch(base + path);
    assert.equal(asset.status, 200, path);
    assert.match(asset.headers.get('content-type') || '', type, path);
    assert.ok((await asset.arrayBuffer()).byteLength > min, path + ' was truncated');
  }
});

async function sixFactionsRules() {
  const html = await readFile('public/visualizations/the-six-factions.html', 'utf8');
  const start = html.indexOf('// ---- rules'), end = html.indexOf('// ---- end of rules ----');
  assert.ok(start > 0 && end > start, 'rules block missing');
  return new Function(html.slice(start, end) + '\nreturn { TIERS, FACTIONS, QUESTS, RIVAL_COST, QUEST_COST, MAX_STANDING, rivalOf, questsOf, freshState, tierIndex, doDeed, canStartQuest, startQuest };')();
}

test('The Six Factions keeps the ring order: allies side by side, rivals directly across', async () => {
  const rules = await sixFactionsRules();
  assert.deepEqual(rules.FACTIONS.map(f => f.subject), ['mushrooms', 'weed', 'yoga', 'bioreactors', 'README editors', 'video games']);
  assert.deepEqual(rules.FACTIONS.map(f => f.tokens), ['Spores', 'Leaves', 'Breaths', 'Cultures', 'Stars', 'Credits']);
  assert.deepEqual([0, 1, 2].map(i => [rules.FACTIONS[i].short, rules.FACTIONS[rules.rivalOf(i)].short]),
    [['Mycelium', 'Vat Guild'], ['Green Room', 'README'], ['Stillpoint', 'Arcade']]);
  rules.QUESTS.forEach((quest, q) => assert.deepEqual([quest.a, quest.b], [q, (q + 1) % 6], quest.name + ' must join ring neighbors'));
  for (const f of rules.FACTIONS) {
    assert.equal(f.deeds.length, 4, f.name + ' needs four deeds');
    assert.equal(f.rewards.length, rules.TIERS.length - 1, f.name + ' needs one reward per tier above Stranger');
  }
});

test('The Six Factions: a deed pays its own token and costs standing with the rival across the ring', async () => {
  const rules = await sixFactionsRules();
  let state = rules.freshState();
  state.standing[3] = 10;
  state = rules.doDeed(state, 0, 2); // Mycelium: heal a blighted tile
  assert.deepEqual(state.tokens, [2, 0, 0, 0, 0, 0]);
  assert.equal(state.standing[0], 10);
  assert.equal(state.standing[3], 10 - rules.RIVAL_COST, 'the Vat Guild should lose standing');
  state = rules.doDeed(state, 0, 1);
  assert.equal(rules.TIERS[rules.tierIndex(state.standing[0])].name, 'Regular');
  for (let k = 0; k < 20; k++) state = rules.doDeed(state, 0, 3);
  assert.equal(state.standing[0], rules.MAX_STANDING, 'standing stops at the rim');
  assert.equal(state.standing[3], 0, 'standing never goes below zero');
  assert.equal(rules.TIERS[rules.tierIndex(state.standing[0])].name, 'Legend');
});

test('The Six Factions: an ally quest takes three of each neighbor’s token and runs once', async () => {
  const rules = await sixFactionsRules();
  const growHouse = rules.QUESTS.findIndex(quest => quest.name === 'Grow house');
  let state = rules.doDeed(rules.doDeed(rules.freshState(), 0, 3), 0, 3); // 4 Spores
  assert.equal(rules.canStartQuest(state, growHouse), false, 'no Leaves yet');
  assert.equal(rules.startQuest(state, growHouse), state, 'an unaffordable quest changes nothing');
  state = rules.doDeed(rules.doDeed(state, 1, 2), 1, 0); // 3 Leaves
  assert.equal(rules.canStartQuest(state, growHouse), true);
  state = rules.startQuest(state, growHouse);
  assert.deepEqual([state.tokens[0], state.tokens[1], state.quests[growHouse]], [4 - rules.QUEST_COST, 3 - rules.QUEST_COST, true]);
  assert.equal(rules.canStartQuest(state, growHouse), false, 'a finished quest cannot run again');
  assert.deepEqual(rules.questsOf(0).map(q => rules.QUESTS[q].name), ['Extra-life mushroom', 'Grow house']);
});

test('The Six Factions embeds its fonts and loads nothing from outside the museum', async () => {
  const html = await readFile('public/visualizations/the-six-factions.html', 'utf8');
  for (const family of ['Grenze Gotisch', 'Atkinson Hyperlegible', 'IBM Plex Mono']) {
    assert.match(html, new RegExp('@font-face\\{font-family:"' + family + '";[^}]*base64,'), family + ' must be embedded');
  }
  assert.doesNotMatch(html, /fonts\.googleapis|fonts\.gstatic/);
  assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org\/2000\/svg)/, 'painting must not load or link outside resources');
  assert.match(html, /prefers-reduced-motion/);
});

test('Voice Dispatch runs on the visitor\'s own key, loads no outside fonts, and leaves Space to the hall when framed', async () => {
  const base = 'http://127.0.0.1:' + port;
  const html = await readFile('public/visualizations/voice-dispatch.html', 'utf8');
  assert.match(html, /classList\.add\('framed'\)/);
  assert.match(html, /if \(framed \|\| e\.code !== 'Space'/, 'framed painting must leave Space to the hall');
  assert.match(html, /'anthropic-dangerous-direct-browser-access': 'true'/, 'model calls go from the browser with the visitor\'s key');
  assert.doesNotMatch(html, /fetch\(\s*['"`]\/api\//, 'model calls must not go through the museum server');
  const hosts = new Set([...html.matchAll(/https:\/\/([a-z0-9.-]+)/gi)].map(match => match[1].toLowerCase()));
  assert.deepEqual([...hosts], ['api.anthropic.com'], 'the only outside host is the Anthropic API');
  assert.match(html, /\.\.\/vendor\/fonts\/hanken-grotesk-latin-wght-normal\.woff2/);
  const catalog = (await (await fetch(base + '/api/visualizations')).json()).files;
  const font = '/vendor/fonts/hanken-grotesk-latin-wght-normal.woff2';
  assert.ok(!catalog.includes(font.split('/').pop()), font + ' must not become a painting');
  const asset = await fetch(base + font);
  assert.equal(asset.status, 200, font);
  assert.match(asset.headers.get('content-type') || '', /font\/woff2/, font);
  assert.ok((await asset.arrayBuffer()).byteLength > 10000, font + ' was truncated');
});

test('Point Cloud Walk shares the walking keys with the hall, clears the link bar, and loads nothing from outside', async () => {
  const base = 'http://127.0.0.1:' + port;
  const html = await readFile('public/visualizations/point-cloud-walk.html', 'utf8');
  // In a hall frame W A S D keep walking the hall until the visitor clicks the scene.
  assert.match(html, /closest\('\.canvas-slot'\)\) document\.documentElement\.classList\.add\('in-hall'\)/);
  assert.match(html, /Object\.defineProperty\(window, 'claimsMuseumKeys', \{ get: \(\) => engaged/);
  assert.match(html, /if \(MOVE\.has\(k\)\) \{ if \(!engaged\) return;/);
  assert.match(html, /\.in-hall \.keys\{bottom:80px/, 'the controls must sit above the Copy Link bar');
  assert.doesNotMatch(html, /https?:\/\//, 'the page must not load anything from another host');
  const catalog = (await (await fetch(base + '/api/visualizations')).json()).files;
  for (const font of ['inter-latin-wght-normal.woff2', 'space-grotesk-latin-wght-normal.woff2']) {
    assert.ok(html.includes('../vendor/fonts/' + font), font + ' is not used');
    assert.ok(!catalog.includes(font), font + ' must not become a painting');
    const asset = await fetch(base + '/vendor/fonts/' + font);
    assert.equal(asset.status, 200, font);
    assert.match(asset.headers.get('content-type') || '', /font\/woff2/, font);
    assert.ok((await asset.arrayBuffer()).byteLength > 10000, font + ' was truncated');
  }
});

test('Point Cloud Walk: the stairs reach the upper floor, the stairwell is open, and a ceiling is not a step', async () => {
  const html = await readFile('public/visualizations/point-cloud-walk.html', 'utf8');
  const site = html.slice(html.indexOf('/* ---------- the site'), html.indexOf('/* ---------- point store'));
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const { support } = new Function('smooth', 'STEP', site + '\nreturn { terrain, support };')(smooth, 0.45);
  assert.equal(support(-14.2, -11, 0), 0.3, 'one step up from the plaza onto the ground floor');
  let y = 0.3;
  for (let z = -10.6; z >= -17; z -= 0.1) y = support(-4.95, z, y);
  assert.equal(y, 3.5, 'walking north up the stair ends on the upper floor');
  assert.equal(support(-10, -13, 0.3), 0.3, 'the upper floor is too far above to step onto from below');
  assert.equal(support(-10, -13, 3.5), 3.5);
  assert.ok(support(-5, -13, 3.5) < 3.5, 'the stairwell is open on the upper floor');
});

test('Courtroom Clash runs on vendored three.js r170 and local fonts, and leaves the hall its keys when framed', async () => {
  const base = 'http://127.0.0.1:' + port;
  const html = await readFile('public/visualizations/courtroom-clash.html', 'utf8');
  const addons = ['OutlineEffect.js', 'OrbitControls.js', 'RoundedBoxGeometry.js', 'BufferGeometryUtils.js'];
  const imports = [...html.matchAll(/^\s*import\s+.*?from\s+["']([^"']+)["']/gm)].map(match => match[1]);
  assert.deepEqual(imports, ['../vendor/three-r170/three.module.min.js', ...addons.map(file => '../vendor/three-r170/addons/' + file)]);
  assert.doesNotMatch(html, /type=["']importmap["']/);
  assert.doesNotMatch(html, /https?:\/\//, 'painting must not load or link outside resources');
  // the hall owns Space, arrows and right-drag while a painting has focus; Enter and clicks still advance the case
  assert.match(html, /classList\.add\('framed'\)/);
  assert.match(html, /else if \(FRAMED\) return;/);
  assert.match(html, /controls\.enablePan = !FRAMED/);
  for (const name of ['Juno Park', 'Rex Valentine', 'Judge Hale', 'Basil Crumb']) assert.ok(html.includes(`name: '${name}'`), name + ' missing from the cast');
  // every cross-examination answer points at evidence that exists in the case file
  const evidence = new Set([...html.matchAll(/^\s{2}(\w+): \{ name: '/gm)].map(match => match[1]));
  for (const key of ['croissant', 'program', 'weather', 'plan', 'log']) assert.ok(evidence.has(key), key + ' missing from the case file');
  const answers = [...html.matchAll(/answer: \[(\d), '(\w+)'\]/g)];
  assert.equal(answers.length, 2);
  for (const [, , key] of answers) assert.ok(evidence.has(key), key + ' is not evidence');
  const catalog = (await (await fetch(base + '/api/visualizations')).json()).files;
  for (const [path, type, min] of [
    ...addons.map(file => ['/vendor/three-r170/addons/' + file, /javascript/, 2000]),
    ['/vendor/fonts/bangers-latin-400-normal.woff2', /font\/woff2/, 10000],
    ['/vendor/fonts/dela-gothic-one-latin-400-normal.woff2', /font\/woff2/, 10000],
    ['/vendor/fonts/m-plus-rounded-1c-latin-500-normal.woff2', /font\/woff2/, 10000],
    ['/vendor/fonts/m-plus-rounded-1c-latin-800-normal.woff2', /font\/woff2/, 10000],
  ]) {
    assert.ok(!catalog.includes(path.split('/').pop()), path + ' must not become a painting');
    const asset = await fetch(base + path);
    assert.equal(asset.status, 200, path);
    assert.match(asset.headers.get('content-type') || '', type, path);
    assert.ok((await asset.arrayBuffer()).byteLength > min, path + ' was truncated');
  }
  for (const addon of addons) {
    const source = await readFile('public/vendor/three-r170/addons/' + addon, 'utf8');
    assert.match(source, /} from '\.\.\/three\.module\.min\.js';/, addon + ' must import the vendored build');
    assert.doesNotMatch(source, /} from 'three';/, addon + ' still imports a bare specifier');
  }
});

test('Room at 8:10 AM is poured on Nov 30, runs on vendored three.js r186, and claims the hall keys only while walking', async () => {
  const base = 'http://127.0.0.1:' + port;
  const page = 'pours/2026-11-30/monday-morning-room.html';
  const html = await readFile('public/visualizations/' + page, 'utf8');
  assert.match(html, /from '\.\.\/\.\.\/\.\.\/vendor\/three-r186\/three\.module\.min\.js'/, 'three.js import missing');
  const addons = ['OrbitControls', 'RoomEnvironment', 'RoundedBoxGeometry', 'BufferGeometryUtils'];
  for (const addon of addons) {
    assert.match(html, new RegExp("from '\\.\\./\\.\\./\\.\\./vendor/three-r186/addons/webgl/" + addon + "\\.js'"), addon + ' import missing');
  }
  assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org\/2000\/svg)/, 'painting must not load or link outside resources');
  assert.match(html, /classList\.add\('framed'\)/);
  assert.match(html, /claimsMuseumKeys', \{ get: \(\) => mode === 'walk'/, 'framed room must claim the hall keys only while walking');
  assert.match(html, /if \(k === 'Escape' && mode === 'walk'\) setView\('room'\)/, 'Esc must stop walking and hand the keys back');
  assert.match(html, /if \(!framed && mode === 'orbit'/, 'framed room must not start walking on the hall keys');
  assert.match(html, /enablePan: !framed/, 'right-drag belongs to the hall when framed');
  assert.doesNotMatch(html, /RectAreaLight/, 'r186 rejects draws with RectAreaLights beside two shadow maps and the webcam pass');
  for (const addon of addons.slice(2)) {
    const source = await readFile('public/vendor/three-r186/addons/webgl/' + addon + '.js', 'utf8');
    assert.match(source, /from '\.\.\/\.\.\/three\.module\.min\.js'/, addon + ' must import the vendored build');
    assert.doesNotMatch(source, /from 'three'/, addon + ' must not need an import map');
  }
  const catalog = (await (await fetch(base + '/api/visualizations')).json()).files;
  assert.ok(catalog.includes(page), page + ' missing from the catalog, so it would not show in Our memories');
  for (const [path, type, min] of [
    ['/vendor/three-r186/three.module.min.js', /javascript/, 300000],
    ['/vendor/three-r186/three.core.js', /javascript/, 300000],
    ['/vendor/three-r186/addons/webgl/RoundedBoxGeometry.js', /javascript/, 5000],
    ['/vendor/three-r186/addons/webgl/BufferGeometryUtils.js', /javascript/, 30000],
    ['/vendor/fonts/instrument-sans-latin-400-normal.woff2', /font\/woff2/, 10000],
    ['/vendor/fonts/instrument-sans-latin-600-normal.woff2', /font\/woff2/, 10000],
  ]) {
    assert.ok(!catalog.includes(path.split('/').pop()), path + ' must not become a painting');
    const asset = await fetch(base + path);
    assert.equal(asset.status, 200, path);
    assert.match(asset.headers.get('content-type') || '', type, path);
    assert.ok((await asset.arrayBuffer()).byteLength > min, path + ' was truncated');
  }
});

test('Pachinko uses local Three.js WebGPU only and keeps its library out of the painting catalog', async () => {
  const base = 'http://127.0.0.1:' + port;
  const exhibit = await readFile('public/visualizations/pachinko.html', 'utf8');
  assert.match(exhibit, /new T\.WebGPURenderer/);
  assert.match(exhibit, /isWebGPUBackend/);
  assert.doesNotMatch(exhibit, /getContext\s*\(\s*['"]2d/i);
  assert.match(exhibit, /The Bog field notes/);
  const catalog = await (await fetch(base + '/api/visualizations')).json();
  for (const file of ['three.webgpu.min.js', 'three.core.js']) {
    assert.ok(!catalog.files.includes(file), file + ' must not become a painting');
    const asset = await fetch(base + '/vendor/three-r186/' + file);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('content-type') || '', /javascript/);
    assert.ok((await asset.text()).length > 100000, file + ' was truncated');
  }
});

test('The Clip Museum hangs YouTube clips muted first, on vendored Three.js r170, without fighting the hall for keys', async () => {
  const base = 'http://127.0.0.1:' + port;
  const exhibit = await readFile('public/visualizations/The Clip Museum.html', 'utf8');
  // Browsers only autoplay muted video, and YouTube refuses embeds that send no referrer (Error 153).
  assert.match(exhibit, /https:\/\/www\.youtube-nocookie\.com\/embed\//);
  assert.match(exhibit, /muteParam: info\.unmuted \? 0 : 1/);
  assert.match(exhibit, /referrerPolicy = 'strict-origin-when-cross-origin'/);
  // Hung in a hall frame, W A S D drives the small museum, not the hall behind it.
  assert.match(exhibit, /Object\.defineProperty\(window, 'claimsMuseumKeys'/);
  const hall = await readFile('public/mueseum-mode/index.html', 'utf8');
  assert.match(hall, /isTypingTarget\(e\.target\) \|\| e\.view\?\.claimsMuseumKeys\) return;/);
  const imports = [...exhibit.matchAll(/^\s*import\s+.*?from\s+["']([^"']+)["']/gm)].map(match => match[1]);
  assert.deepEqual(imports, ['../vendor/three-r170/three.module.min.js', '../vendor/three-r170/addons/CSS3DRenderer.js']);
  const addon = await readFile('public/vendor/three-r170/addons/CSS3DRenderer.js', 'utf8');
  assert.match(addon, /} from '\.\.\/three\.module\.min\.js';/, 'CSS3DRenderer must import the vendored build');
  assert.doesNotMatch(addon, /} from 'three';/, 'CSS3DRenderer still imports a bare specifier');
  for (const file of ['three-r170/three.module.min.js', 'three-r170/addons/CSS3DRenderer.js']) {
    const asset = await fetch(base + '/vendor/' + file);
    assert.equal(asset.status, 200, file);
    assert.match(asset.headers.get('content-type') || '', /javascript/);
    assert.match(asset.headers.get('cache-control') || '', /immutable/);
  }
});

test('Feed Check is self-contained and its server endpoint rejects bad input before calling Claude', async () => {
  const base = 'http://127.0.0.1:' + port;
  const html = await readFile('public/visualizations/feed-check.html', 'utf8');
  assert.doesNotMatch(html, /fonts\.googleapis|fonts\.gstatic/, 'fonts must come from the museum vendor folder');
  assert.match(html, /\/api\/feed-check/);
  assert.match(html, /informed guesses, not proof/);
  for (const name of ['@truth_now_8812', 'channel5news.com.co', 'Maple Street Bakery']) assert.ok(html.includes(name), name + ' missing from sample feed');
  const post = body => fetch(base + '/api/feed-check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await post({})).status, 400);
  assert.equal((await post({ image: 'data:text/html;base64,PGgxPg==' })).status, 400);
  assert.equal((await post({ image: 'https://example.com/feed.png' })).status, 400);
  const notJson = await fetch(base + '/api/feed-check', { method: 'POST', body: 'nope' });
  assert.equal(notJson.status, 400);
  if (!process.env.ANTHROPIC_API_KEY) {
    const unset = await post({ transcript: '1. @a: hello' });
    assert.equal(unset.status, 503, 'without a key the endpoint says it is not set up');
    assert.match((await unset.json()).error, /not set up/);
  }
});

test('Eight Billion Blogs is self-contained, leaves the hall its keys, and shows only figures its own model computes', async () => {
  const base = 'http://127.0.0.1:' + port;
  const html = await readFile('public/visualizations/pours/2026-12-05/eight-billion-blogs.html', 'utf8');
  // Nothing loads from outside the museum: fonts are the vendored files, and outside addresses are only source links.
  assert.doesNotMatch(html, /@import|url\(\s*["']?https?:/i, 'fonts and images must come from the museum');
  for (const match of html.matchAll(/https?:\/\//g)) {
    assert.match(html.slice(Math.max(0, match.index - 6), match.index), /href="$/, 'outside addresses may only be source links');
  }
  for (const [, src] of html.matchAll(/url\(([^)]+)\)/g)) {
    assert.match(src, /^\.\.\/\.\.\/\.\.\/vendor\/fonts\/[a-z0-9-]+\.woff2$/, src + ' is not a vendored font');
    const asset = await fetch(base + '/vendor/fonts/' + src.split('/').pop());
    assert.equal(asset.status, 200, src);
  }
  // Hung in a frame it keeps the hall's keys: Escape, which closes the design text, is the only key it handles.
  assert.match(html, /classList\.add\('framed'\)/);
  assert.deepEqual([...new Set([...html.matchAll(/e\.key\s*===\s*'([^']+)'/g)].map(m => m[1]))], ['Escape']);
  assert.doesNotMatch(html, /keydown[^\n]*(?:Arrow|Key[WASD]|Space)/, 'movement keys belong to the hall');
  assert.doesNotMatch(html, /claimsMuseumKeys/);
  assert.match(html, /\.framed #essay\{bottom:45px\}/, "the design text must clear the hall's link bar");
  // Every figure comes from MODEL, and each figure printed in the HTML is the one compute() gives.
  const start = html.indexOf('const MODEL'), end = html.indexOf('// end of model');
  assert.ok(start > 0 && end > start, 'model missing');
  const { MODEL, compute, figures } = new Function(html.slice(start, end) + '\nreturn { MODEL, compute, figures };')();
  const r = compute(MODEL);
  assert.equal(r.levels, 5);
  assert.deepEqual(r.groups, [53333334, 355556, 2371, 16, 1]);
  assert.equal(r.tokensPerDay, 3.2e12);
  assert.equal(Math.round(r.costPerDay), 666846);
  assert.equal(Math.round(r.gpus), 2606);
  assert.equal(r.indexBytes, 256e9);
  assert.equal(Math.round(r.yearsToRead), 18265);
  const want = figures(r);
  const shown = [...html.matchAll(/data-k="([^"]+)">([^<]*)</g)].map(([, key, text]) => [key, text]);
  for (const [key, text] of shown) assert.equal(text, want[key], key + ' shows a number the model does not compute');
  for (const key of Object.keys(want)) assert.ok(shown.some(([k]) => k === key), key + ' is computed but never shown');
});

test('Domino Five Worlds loads the vendored Jolt and three.js builds, so it runs without a build step', async () => {
  const base = 'http://127.0.0.1:' + port;
  const { files } = await (await fetch(base + '/api/visualizations')).json();
  assert.ok(files.includes('domino-five-worlds.html'), 'domino-five-worlds.html missing from /api/visualizations');
  const html = await readFile('public/visualizations/domino-five-worlds.html', 'utf8');
  assert.match(html, /<title>[^<]+<\/title>/);
  assert.match(html, /<meta name="description" content="[^"]{40,}"/);
  assert.match(html, /<script type="module" src="\/domino-lab\/lab\.js"><\/script>/);
  assert.doesNotMatch(html, /https?:\/\//, 'painting must not load or link outside resources');
  // Jolt 0.23.0 lacked BodyInterface.SetLinearAndAngularVelocity, so the dominoes never tipped; 1.1.1 has it.
  const lab = await readFile('public/domino-lab/lab.js', 'utf8');
  const imports = [...lab.matchAll(/import\('([^']+)'\)/g)].map(match => match[1]);
  assert.deepEqual(imports, ['/vendor/three.module.js', '/vendor/jolt-physics-1.1.1/jolt-physics.wasm-compat.js']);
  for (const [path, min] of [
    ['/domino-lab/lab.js', 4000],
    ['/domino-lab/physics.js', 2000],
    ['/vendor/three.module.js', 500000],
    ['/vendor/jolt-physics-1.1.1/jolt-physics.wasm-compat.js', 1000000],
  ]) {
    const asset = await fetch(base + path);
    assert.equal(asset.status, 200, path);
    assert.match(asset.headers.get('content-type') || '', /javascript/, path);
    assert.ok((await asset.arrayBuffer()).byteLength > min, path + ' was truncated');
  }
});

test('Frostbanner squad separates tactical questions, confirmation and individual assignments', async () => {
  const html = await readFile('public/visualizations/frostbanner-ridge.html', 'utf8');
  const section = (start, end) => html.split('// ' + start + '.js\n')[1].split('// ' + end + '.js\n')[0];
  const loadGame = new Function('module', section('engine', 'world') + '\n' +
    section('commands', 'render') + '\nreturn { Game, Squad3 };');
  const { Game, Squad3 } = loadGame(undefined);
  const state = Game.create(1800000000000);
  const ask = phrase => Squad3.respond(phrase, state);
  const orders = async phrase => (await ask(phrase)).actions.map(a => [a.id, a.mode]);
  assert.deepEqual(await orders("What's the plan?"), []);
  assert.deepEqual(await orders('Do it'), [[4, 'take'], [2, 'mid'], [1, 'guard']]);
  assert.deepEqual(await orders('Rogue grab the flag and Miso follow me'), [[4, 'take'], [3, 'follow']]);
  assert.deepEqual(await orders('Send her to the middle bridge instead'), [[3, 'mid']]);
  state.flags[0].carrier = 12;
  const report = await ask('Who has our flag?');
  assert.match(report.reply, /Gus/);
  assert.deepEqual(report.actions, []);
});

test('the short game link opens Frostbanner directly and preserves graphics settings', async () => {
  for (const suffix of ['', '/']) {
    const base = 'http://127.0.0.1:' + port;
    const response = await fetch(base + '/warsong-gulch' + suffix + '?classic=1', { redirect: 'manual' });
    assert.equal(response.status, 307);
    assert.equal(response.headers.get('location'), '/visualizations/frostbanner-ridge.html?classic=1');
    assert.equal((await fetch(base + response.headers.get('location'))).status, 200);
  }
});
