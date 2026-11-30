// Digital Pensieve: the 3D journal calendar, opened as a modal over the Long Hall.
// Built with CSS 3D transforms, not WebGL, so it opens in any browser.
//
// Rooms and their memories come from /memories/rooms.json. Two rooms are live:
//   source "browser"  the visitor's own memories, kept in localStorage under the same
//                     key and shape as the Pensieve Journal: [{ id, text, at, mood }]
//   source "ballot"   the comments left on paintings downstairs (/api/ballot)
// Files in public/visualizations/pours/YYYY-MM-DD/ also show up in "our" on that date.
//
// API: window.PensievePortal.open(roomId, { here }) / .close() / .ready (resolves to rooms)
// Events on window: pensieve:open, pensieve:close, pensieve:changed,
//                   pensieve:walk { room }, pensieve:artwork { artwork }

const DATA_URL = '/memories/rooms.json';
const LS_KEY = 'pensieve.memories.v1';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const CELL = 30, PAD = 14, TOP = 64, MW = 238, MH = 258, GAP = 26, COLS = 4, STACK_GAP = 22;
const VIEWS = { grid: { tilt: 48, spin: -12 }, stack: { tilt: 58, spin: -26 } };
const PERSPECTIVE = 1700, ORIGIN_Y = .36, ANCHOR_Y = .5, THREAD_MAX = 150, THREADS_PER_DAY = 7;
const hashOf = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const FALLBACK_ROOMS = [
  { id: 'our', slot: 1, name: 'Our memories', sign: 'View our memories in a pensieve', kind: 'Shared', color: '#a9c4ff', blurb: '' },
  { id: 'your', slot: 2, name: 'Your memories', sign: 'View your memories in a pensieve', kind: 'Private to you', color: '#f2abc6', source: 'browser', blurb: 'Only you can see these. They stay in this browser.' },
  { id: 'my', slot: 0, name: 'My memories', sign: 'View my memories in a pensieve', kind: 'Personal', color: '#e6bf80', blurb: '' },
  { id: 'everyone', slot: 3, name: "Everyone's memories", sign: "View everyone's memories in a pensieve", kind: 'Public', color: '#8fdcc4', source: 'ballot', blurb: '' }
];

// A small mood lexicon, as in the Pensieve Journal, so memories written here carry the same fields.
const MOODS = {
  joy: 'happy glad joy grateful thankful excited fun laugh proud yay great amazing wonderful best',
  love: 'love loved heart kiss hug miss partner girlfriend boyfriend wife husband together sweet',
  calm: 'calm peace quiet still rest breathe slow gentle sleep relax',
  drive: 'build make made ship launch simulate code design plan idea learn study work project',
  ache: 'sad tired lonely lost grief cry hurt empty low sorry',
  storm: 'angry anxious anxiety stress worried fear afraid scared frustrated overwhelmed'
};
const LEX = new Map();
for (const [k, words] of Object.entries(MOODS)) for (const w of words.split(' ')) LEX.set(w, k);
function moodOf(text) {
  const score = {};
  for (const w of text.toLowerCase().match(/[a-z']+/g) || []) { const k = LEX.get(w); if (k) score[k] = (score[k] || 0) + 1; }
  let best = 'silver', n = 0;
  for (const [k, v] of Object.entries(score)) if (v > n) { best = k; n = v; }
  return best;
}

/* ---------- small helpers ---------- */
const pad2 = n => String(n).padStart(2, '0');
const keyOfDate = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const dateOfKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const noonOf = k => dateOfKey(k).getTime() + 12 * 3600e3;
const isKey = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && !Number.isNaN(dateOfKey(k).getTime());
const todayKey = () => keyOfDate(new Date());
const longDate = k => { const d = dateOfKey(k); return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const shortDate = k => { const d = dateOfKey(k); return `${WEEKDAYS[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`; };
const spanDate = k => { const d = dateOfKey(k); return `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}, ${d.getFullYear()}`; };
const memories = n => `${n} ${n === 1 ? 'memory' : 'memories'}`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function prettyTitle(file) {
  let name = String(file || '');
  try { name = decodeURI(name); } catch {}
  const base = name.replace(/\/index\.html$/i, '').replace(/\.[^./]+$/, '').split('/').filter(Boolean).pop() || 'Untitled';
  return base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b([a-z])/g, (m, c) => c.toUpperCase());
}
const emit = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));
const hallReady = () => window.__hallReady === true;
const hallRoom = () => { try { return typeof window.__hallRoom === 'function' ? window.__hallRoom() : null; } catch { return null; } };
async function fetchJSON(url) {
  const res = await fetch(url, { cache: 'no-store', headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/* ---------- data ---------- */
let ROOMS = [];

function fromStatic(room, m, i) {
  if (!m || !isKey(m.date) || !m.text) return null;
  return {
    id: `${room.id}-${i}`, key: m.date, at: noonOf(m.date) + i, text: String(m.text),
    works: Array.isArray(m.works) ? m.works : [], links: Array.isArray(m.links) ? m.links : []
  };
}

function readBrowser() {
  try {
    const rows = JSON.parse(localStorage.getItem(LS_KEY) || '[]');
    if (!Array.isArray(rows)) return [];
    return rows
      .filter(r => r && typeof r.text === 'string' && r.text.trim() && Number.isFinite(r.at))
      .map(r => ({ id: String(r.id), key: keyOfDate(new Date(r.at)), at: r.at, text: r.text, mood: r.mood, mine: true }));
  } catch { return []; }
}
function writeBrowser(list) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(list.map(m => ({ id: m.id, text: m.text, at: m.at, mood: m.mood || moodOf(m.text) }))));
    return true;
  } catch { return false; }
}

async function readBallot() {
  const payload = await fetchJSON('/api/ballot');
  const out = [];
  for (const entry of payload?.entries || []) {
    for (const c of entry?.comments || []) {
      const at = Date.parse(c?.createdAt);
      if (!Number.isFinite(at) || !c.text) continue;
      out.push({ id: `c-${c.id}`, key: keyOfDate(new Date(at)), at, text: c.text, by: c.author || 'Anonymous', works: entry.artwork ? [entry.artwork] : [] });
    }
  }
  return out;
}

async function readPours() {
  try {
    const { files } = await fetchJSON('/api/visualizations');
    return (files || []).map(f => {
      const m = String(f).match(/(?:^|\/)pours\/(\d{4}-\d{2}-\d{2})\//);
      if (!m || !isKey(m[1])) return null;
      return { id: `pour-${f}`, key: m[1], at: noonOf(m[1]), text: `Poured into the hall: ${prettyTitle(f)}.`, works: [f], links: [] };
    }).filter(Boolean);
  } catch { return []; }
}

function index(room) {
  room.memories.sort((a, b) => a.at - b.at);
  room.byDay = new Map();
  for (const m of room.memories) {
    if (!room.byDay.has(m.key)) room.byDay.set(m.key, []);
    room.byDay.get(m.key).push(m);
  }
  room.years = [...new Set(room.memories.map(m => Number(m.key.slice(0, 4))))].sort((a, b) => a - b);
  return room;
}

async function refresh(room) {
  if (!room) return room;
  if (room.source === 'browser') { room.memories = readBrowser(); room.state = 'ready'; }
  else if (room.source === 'ballot') {
    try { room.memories = await readBallot(); room.state = 'ready'; }
    catch { room.state = 'error'; room.memories = room.memories || []; }
  }
  return index(room);
}

async function load() {
  let defs = FALLBACK_ROOMS;
  try {
    const data = await fetchJSON(DATA_URL);
    if (Array.isArray(data?.rooms) && data.rooms.length) defs = data.rooms;
  } catch (err) { console.warn('[pensieve] Could not read rooms.json, using the default rooms.', err); }
  ROOMS = defs.filter(r => r && r.id && r.name).map(r => ({
    ...r,
    color: /^#[0-9a-f]{6}$/i.test(r.color || '') ? r.color : '#a9c4ff',
    memories: (r.memories || []).map((m, i) => fromStatic(r, m, i)).filter(Boolean),
    state: 'ready'
  }));
  const our = ROOMS.find(r => r.id === 'our');
  if (our) our.memories.push(...await readPours());
  await Promise.all(ROOMS.map(refresh));
  return ROOMS;
}

/* ---------- shell ---------- */
const root = el('div', 'pv-modal');
root.hidden = true;
root.innerHTML = `
  <div class="pv-backdrop" data-close></div>
  <section class="pv-panel" role="dialog" aria-modal="true" aria-labelledby="pvTitle" aria-describedby="pvSign">
    <header class="pv-head">
      <div class="pv-heading">
        <span class="pv-eyebrow">Digital Pensieve <span aria-hidden="true">·</span> journal calendar</span>
        <h2 class="pv-title" id="pvTitle">Memories</h2>
        <p class="pv-sign"><i aria-hidden="true"></i><span id="pvSign"></span></p>
      </div>
      <div class="pv-tabs" role="tablist" aria-label="Memory rooms"></div>
      <button class="pv-x" type="button" data-close aria-label="Close the pensieve">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
      </button>
    </header>
    <div class="pv-body" role="tabpanel" id="pvPanel">
      <div class="pv-stage">
        <div class="pv-vp" tabindex="0" role="group" aria-roledescription="3D calendar"
             aria-label="Calendar of memories, one sheet per month. Drag to turn it, scroll to zoom, and use the left and right arrow keys to step between remembered days. The list beside it reads the same memories.">
          <div class="pv-world"></div>
        </div>
        <div class="pv-tools pv-tools--tl">
          <div class="pv-seg" role="group" aria-label="Calendar layout">
            <button type="button" data-view="grid" aria-pressed="true">Grid</button><button type="button" data-view="stack" aria-pressed="false">Stack</button>
          </div>
        </div>
        <div class="pv-tools pv-tools--tr">
          <div class="pv-year">
            <button type="button" data-year="-1" aria-label="Previous year"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M9 2L4 7l5 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
            <b id="pvYear" aria-live="polite">2026</b>
            <button type="button" data-year="1" aria-label="Next year"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M5 2l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          </div>
          <button type="button" class="pv-ghost" data-reset>Reset view</button>
        </div>
        <p class="pv-hint" id="pvHint">Drag to turn <span aria-hidden="true">·</span> scroll to zoom <span aria-hidden="true">·</span> each thread is a remembered day</p>
        <nav class="pv-strip" aria-label="Lift a month"></nav>
      </div>
      <aside class="pv-side" aria-label="Memories"></aside>
    </div>
    <footer class="pv-foot">
      <p id="pvFootNote">Prefer to walk? The stairs behind the hall's entrance lead up to a room for each of these.</p>
      <button type="button" class="pv-walk" data-walk>Walk upstairs to <span id="pvWalkName">this room</span><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 7h9M7 3l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    </footer>
  </section>`;
const tip = el('div', 'pv-tip');
tip.hidden = true;
tip.setAttribute('role', 'tooltip');

const $ = sel => root.querySelector(sel);
const ui = {
  panel: $('.pv-panel'), title: $('#pvTitle'), sign: $('#pvSign'), tabs: $('.pv-tabs'),
  vp: $('.pv-vp'), world: $('.pv-world'), strip: $('.pv-strip'), side: $('.pv-side'),
  year: $('#pvYear'), walk: $('[data-walk]'), walkName: $('#pvWalkName'), foot: $('.pv-foot'), footNote: $('#pvFootNote'),
  months: [], slab: null
};

const S = { room: 'our', year: new Date().getFullYear(), view: 'grid', tilt: VIEWS.grid.tilt, spin: VIEWS.grid.spin, zoom: 1, month: null, day: null, open: false, here: null };
let lastFocus = null, riseTimer = 0;

const room = () => ROOMS.find(r => r.id === S.room) || ROOMS[0];

/* ---------- the 3D calendar ---------- */
function renderWorld() {
  const r = room(), y = S.year, today = todayKey();
  const w = ui.world;
  w.textContent = '';
  ui.slab = el('div', 'pv-slab');
  w.append(ui.slab);
  ui.months = [];
  for (let m = 0; m < 12; m++) {
    const sheet = el('div', 'pv-month');
    sheet.dataset.m = String(m);
    const off = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
    const head = el('div', 'pv-mhead');
    const count = el('span');
    head.append(el('b', null, MONTHS[m]), count);
    const wd = el('div', 'pv-wd');
    wd.setAttribute('aria-hidden', 'true');
    for (const ch of 'SMTWTFS') wd.append(el('span', null, ch));
    const grid = el('div', 'pv-days');
    const threads = el('div', 'pv-threads');
    let n = 0;
    for (let d = 1; d <= days; d++) {
      const i = off + d - 1, col = i % 7, row = Math.floor(i / 7);
      const k = `${y}-${pad2(m + 1)}-${pad2(d)}`;
      const list = r.byDay.get(k);
      const cell = el(list ? 'button' : 'span', 'pv-day', String(d));
      cell.style.left = `${col * CELL}px`;
      cell.style.top = `${row * CELL}px`;
      if (col === 0 || col === 6) cell.classList.add('we');
      if (k > today) cell.classList.add('fut');
      if (k === today) cell.classList.add('today');
      if (list) {
        n += list.length;
        cell.type = 'button';
        cell.classList.add('has');
        cell.dataset.key = k;
        cell.setAttribute('aria-label', `${longDate(k)} ${y}, ${memories(list.length)}`);
        // one thread per memory, so a busy day rises as a sheaf
        list.slice(0, THREADS_PER_DAY).forEach((mem, i) => {
          const th = el('div', 'pv-thread');
          th.dataset.key = k;
          const a = i * 2.39996, r = i ? 3 + 2.4 * Math.sqrt(i) : 0;
          th.style.left = `${PAD + col * CELL + 13 + Math.cos(a) * r}px`;
          th.style.top = `${TOP + row * CELL + 13 + Math.sin(a) * r}px`;
          th.style.setProperty('--h', `${Math.min(THREAD_MAX, 50 + (hashOf(mem.id) % 56) + i * 6)}px`);
          th.style.setProperty('--d', `${Math.round(((m * 31 + d) / 372) * 900 + i * 90)}ms`);
          th.append(el('i', 'pv-strand'), el('i', 'pv-strand b'), el('b', 'pv-bead'));
          threads.append(th);
        });
      } else {
        cell.setAttribute('aria-hidden', 'true');
      }
      grid.append(cell);
    }
    count.textContent = n ? memories(n) : '';
    sheet.append(head, wd, grid, threads);
    w.append(sheet);
    ui.months.push(sheet);
  }
  markSelection();
  layout();
  rise();
}

function rise() {
  const w = ui.world;
  w.classList.remove('up');
  if (reduce) { w.classList.add('up'); return; }
  w.classList.add('rising');
  void w.offsetWidth;
  requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add('up')));
  clearTimeout(riseTimer);
  riseTimer = setTimeout(() => w.classList.remove('rising'), 2300);
}

function defaultMonth() {
  const r = room(), y = String(S.year);
  const inYear = r.memories.filter(m => m.key.startsWith(y));
  if (inYear.length) return dateOfKey(inYear[inYear.length - 1].key).getMonth();
  return S.year === new Date().getFullYear() ? new Date().getMonth() : 0;
}

function layout() {
  const grid = S.view === 'grid';
  if (!grid && S.month == null) S.month = defaultMonth();
  const lifted = S.month;
  ui.months.forEach((sheet, m) => {
    let x = 0, y = 0, z;
    if (grid) {
      x = ((m % COLS) - (COLS - 1) / 2) * (MW + GAP);
      y = (Math.floor(m / COLS) - 1) * (MH + GAP);
      z = m === lifted ? 28 : 0;
    } else {
      z = (m - 5.5) * STACK_GAP + (lifted != null && m > lifted ? 74 : m === lifted ? 37 : 0);
    }
    sheet.style.transform = `translate3d(${x}px, ${y}px, ${z}px)`;
    sheet.classList.toggle('lift', m === lifted);
  });
  if (ui.slab) {
    const sw = grid ? COLS * MW + (COLS - 1) * GAP + 64 : MW + 64;
    const sh = grid ? 3 * MH + 2 * GAP + 64 : MH + 64;
    const sz = grid ? -4 : -5.5 * STACK_GAP - 8;
    Object.assign(ui.slab.style, { width: `${sw}px`, height: `${sh}px`, left: `${-sw / 2}px`, top: `${-sh / 2}px`, transform: `translateZ(${sz}px)` });
  }
  ui.world.classList.toggle('stack', !grid);
  root.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === S.view)));
  applyCamera();
}

// Fit the vitrine to the stage: project its corners (and the tallest threads) the way
// CSS will, with the same perspective, then solve for a zoom and offset that fit.
function corners(view) {
  const box = (hw, hh, z0, z1) => [z0, z1].flatMap(z => [[-hw, -hh, z], [hw, -hh, z], [-hw, hh, z], [hw, hh, z]]);
  // threads may poke a little above the frame; budgeting their full height everywhere makes the year too small
  if (view === 'grid') return box((COLS * MW + (COLS - 1) * GAP + 64) / 2, (3 * MH + 2 * GAP + 64) / 2, -4, 56);
  return box((MW + 64) / 2, (MH + 64) / 2, -5.5 * STACK_GAP - 8, 5.5 * STACK_GAP + 74 + 70);
}
function projectedBox(pts, zoom, dx, dy, W, H) {
  const t = S.tilt * Math.PI / 180, s = S.spin * Math.PI / 180;
  const ct = Math.cos(t), st = Math.sin(t), cs = Math.cos(s), ss = Math.sin(s);
  const ox = W / 2, oy = H * ORIGIN_Y, ax = W / 2, ay = H * ANCHOR_Y;
  const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const [px, py, pz] of pts) {
    const x = px * cs - py * ss, y = px * ss + py * cs;          // rotateZ
    const y2 = y * ct - pz * st, z2 = y * st + pz * ct;            // rotateX
    const X = x * zoom + dx, Y = y2 * zoom + dy, Z = z2 * zoom;    // scale3d, translate
    const f = PERSPECTIVE / (PERSPECTIVE - Z);
    const sx = ox + (ax + X - ox) * f, sy = oy + (ay + Y - oy) * f;
    b.x0 = Math.min(b.x0, sx); b.x1 = Math.max(b.x1, sx); b.y0 = Math.min(b.y0, sy); b.y1 = Math.max(b.y1, sy);
  }
  return b;
}
function refit() {
  const W = ui.vp.clientWidth, H = ui.vp.clientHeight;
  if (!W || !H) return;
  const pts = corners(S.view);
  const narrow = W < 560;
  const area = { x0: narrow ? 8 : 20, x1: W - (narrow ? 8 : 20), y0: narrow ? 58 : 66, y1: H - (narrow ? 10 : 30) };
  let zoom = .8, dx = 0, dy = 0;
  for (let i = 0; i < 6; i++) {
    const b = projectedBox(pts, zoom, dx, dy, W, H);
    zoom *= Math.min((area.x1 - area.x0) / (b.x1 - b.x0), (area.y1 - area.y0) / (b.y1 - b.y0));
    const c = projectedBox(pts, zoom, dx, dy, W, H);
    dx += (area.x0 + area.x1) / 2 - (c.x0 + c.x1) / 2;
    dy += (area.y0 + area.y1) / 2 - (c.y0 + c.y1) / 2;
  }
  S.fit = { zoom: clamp(zoom, .15, 3), dx, dy };
}

function applyCamera() {
  const w = ui.world.style, f = S.fit || { zoom: 1, dx: 0, dy: 0 };
  w.setProperty('--tilt', `${S.tilt}deg`);
  w.setProperty('--spin', `${S.spin}deg`);
  w.setProperty('--zoom', String(clamp(f.zoom * S.zoom, .12, 4)));
  w.setProperty('--dx', `${f.dx}px`);
  w.setProperty('--dy', `${f.dy}px`);
}

function resetCamera() {
  S.tilt = VIEWS[S.view].tilt; S.spin = VIEWS[S.view].spin; S.zoom = 1;
  refit();
  applyCamera();
}

function markSelection() {
  ui.world.querySelectorAll('.sel').forEach(n => n.classList.remove('sel'));
  if (!S.day) return;
  ui.world.querySelectorAll(`[data-key="${S.day}"]`).forEach(n => n.classList.add('sel'));
}

function selectDay(k) {
  S.day = k && room().byDay.has(k) ? k : null;
  if (S.day) {
    const y = Number(S.day.slice(0, 4));
    if (y !== S.year) { S.year = y; S.month = dateOfKey(S.day).getMonth(); renderAll(); return; }
    S.month = dateOfKey(S.day).getMonth();
  }
  markSelection();
  layout();
  renderStrip();
  renderSide();
}

function stepDay(dir) {
  const keys = [...room().byDay.keys()].filter(k => k.startsWith(String(S.year)));
  if (!keys.length) return;
  let i = S.day ? keys.indexOf(S.day) : (dir > 0 ? -1 : keys.length);
  i = clamp(i + dir, 0, keys.length - 1);
  selectDay(keys[i]);
}

/* ---------- strip, tabs, header ---------- */
function renderStrip() {
  const r = room(), y = String(S.year);
  const counts = Array(12).fill(0);
  for (const m of r.memories) if (m.key.startsWith(y)) counts[Number(m.key.slice(5, 7)) - 1]++;
  const max = Math.max(1, ...counts);
  ui.strip.textContent = '';
  counts.forEach((c, m) => {
    const b = el('button');
    b.type = 'button';
    b.dataset.month = String(m);
    b.setAttribute('aria-pressed', String(S.month === m));
    b.setAttribute('aria-label', `${MONTHS[m]} ${S.year}, ${memories(c)}`);
    const bar = el('i');
    bar.style.height = `${c ? 6 + Math.round((c / max) * 22) : 2}px`;
    if (c) bar.classList.add('on');
    b.append(bar, el('span', null, MONTHS[m].slice(0, 3)));
    ui.strip.append(b);
  });
}

function renderTabs() {
  ui.tabs.textContent = '';
  for (const r of ROOMS) {
    const b = el('button', 'pv-tab');
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(r.id === S.room));
    b.setAttribute('aria-controls', 'pvPanel');
    b.tabIndex = r.id === S.room ? 0 : -1;
    b.dataset.room = r.id;
    b.style.setProperty('--c', r.color);
    const dot = el('i');
    dot.setAttribute('aria-hidden', 'true');
    b.append(dot, el('span', null, r.name.replace(/ memories$/i, '')), el('small', null, String(r.memories.length)));
    b.setAttribute('aria-label', `${r.name}, ${memories(r.memories.length)}`);
    ui.tabs.append(b);
  }
}

function renderHeader() {
  const r = room();
  root.style.setProperty('--pv-c', r.color);
  ui.title.textContent = r.name;
  ui.sign.textContent = r.sign || `View ${r.name.toLowerCase()} in a pensieve`;
  ui.year.textContent = String(S.year);
  const years = yearsFor(r);
  root.querySelector('[data-year="-1"]').disabled = S.year <= years[0];
  root.querySelector('[data-year="1"]').disabled = S.year >= years[years.length - 1];
  const canWalk = hallReady() && S.here !== r.id;
  ui.walk.hidden = !canWalk;
  ui.walkName.textContent = r.name;
  ui.footNote.textContent = !hallReady()
    ? 'In the 3D hall, the stairs behind the entrance lead up to a room for each of these.'
    : S.here === r.id
      ? `You're standing at the pensieve in this room. Close the calendar to look around.`
      : `Prefer to walk? The stairs behind the hall's entrance lead up to a room for each of these.`;
}

function yearsFor(r) {
  const now = new Date().getFullYear();
  return [...new Set([...(r.years || []), now])].sort((a, b) => a - b);
}

/* ---------- side panel ---------- */
function chipsFor(m) {
  const wrap = el('div', 'pv-chips');
  for (const file of m.works || []) {
    const label = prettyTitle(file);
    if (hallReady()) {
      const b = el('button', 'pv-chip', label);
      b.type = 'button';
      b.dataset.artwork = file;
      b.title = `Walk to ${label} in the hall`;
      wrap.append(b);
    } else {
      const a = el('a', 'pv-chip', label);
      a.href = `/visualizations/${encodeURI(file)}`;
      a.target = '_blank'; a.rel = 'noopener';
      wrap.append(a);
    }
  }
  for (const link of m.links || []) {
    if (!link?.href || !link?.label) continue;
    const a = el('a', 'pv-chip pv-chip--link', link.label);
    a.href = link.href;
    a.target = '_blank'; a.rel = 'noopener';
    wrap.append(a);
  }
  return wrap.childElementCount ? wrap : null;
}

function memoryItem(m, withDate) {
  const li = el('li', 'pv-mem');
  const meta = el('p', 'pv-meta');
  if (withDate) {
    const d = el('button', 'pv-date', shortDate(m.key));
    d.type = 'button';
    d.dataset.key = m.key;
    d.setAttribute('aria-label', `Show ${longDate(m.key)} on the calendar`);
    meta.append(d);
  }
  if (m.by) meta.append(el('span', null, `${withDate ? ' · ' : ''}${m.by}${m.works?.length ? ` on ${prettyTitle(m.works[0])}` : ''}`));
  if (meta.childElementCount) li.append(meta);
  li.append(el('p', 'pv-text', m.text));
  const chips = m.by ? null : chipsFor(m);
  if (m.by && m.works?.length) {
    const label = prettyTitle(m.works[0]);
    let b;
    if (hallReady()) { b = el('button', 'pv-chip', `See ${label} in the hall`); b.type = 'button'; b.dataset.artwork = m.works[0]; }
    else { b = el('a', 'pv-chip', `Open ${label}`); b.href = `/visualizations/${encodeURI(m.works[0])}`; b.target = '_blank'; b.rel = 'noopener'; }
    const wrap = el('div', 'pv-chips');
    wrap.append(b);
    li.append(wrap);
  } else if (chips) li.append(chips);
  if (m.mine) {
    const f = el('button', 'pv-forget', 'Forget');
    f.type = 'button';
    f.dataset.forget = m.id;
    li.append(f);
  }
  return li;
}

function writeForm() {
  const form = el('form', 'pv-form');
  form.innerHTML = `
    <label class="pv-label" for="pvText">Write a memory</label>
    <textarea id="pvText" rows="3" maxlength="600" placeholder="What do you want to keep from this day?"></textarea>
    <div class="pv-row">
      <label class="pv-when"><span>Day</span><input type="date" id="pvWhen" required></label>
      <button type="submit" class="pv-pour">Pour it in</button>
    </div>
    <p class="pv-note" id="pvFormNote">Kept in this browser only.</p>`;
  const when = form.querySelector('#pvWhen');
  when.value = S.day || todayKey();
  when.max = todayKey();
  form.addEventListener('submit', e => {
    e.preventDefault();
    const ta = form.querySelector('#pvText'), note = form.querySelector('#pvFormNote');
    const text = ta.value.replace(/\s+/g, ' ').trim().slice(0, 600);
    const k = isKey(when.value) ? when.value : todayKey();
    if (!text) { note.textContent = 'Write a few words first.'; ta.focus(); return; }
    if (k > todayKey()) { note.textContent = "Pick today or a day that's already happened."; when.focus(); return; }
    const list = readBrowser();
    const at = noonOf(k) + (list.filter(m => m.key === k).length * 60e3);
    list.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), key: k, at, text, mood: moodOf(text), mine: true });
    if (!writeBrowser(list)) { note.textContent = 'This browser is not letting the pensieve save. Private windows often block it.'; return; }
    const r = room();
    refresh(r).then(() => {
      S.year = Number(k.slice(0, 4));
      S.day = k;
      S.month = dateOfKey(k).getMonth();
      renderAll();
      emit('pensieve:changed', { room: r.id });
      ui.side.querySelector('#pvText')?.focus();
      const n2 = ui.side.querySelector('#pvFormNote');
      if (n2) n2.textContent = `Poured into ${longDate(k)}. Kept in this browser only.`;
    });
  });
  return form;
}

function renderSide() {
  const r = room(), side = ui.side;
  side.textContent = '';
  const intro = el('div', 'pv-intro');
  if (r.blurb) intro.append(el('p', 'pv-blurb', r.blurb));
  const n = r.memories.length;
  intro.append(el('p', 'pv-stats', n
    ? `${memories(n)} · ${spanDate(r.memories[0].key)}${r.memories[0].key !== r.memories[n - 1].key ? ` to ${spanDate(r.memories[n - 1].key)}` : ''}`
    : (r.kind || '')));
  side.append(intro);
  if (r.source === 'browser') side.append(writeForm());

  if (r.state === 'error') {
    const box = el('div', 'pv-empty');
    box.append(el('p', null, "Couldn't reach the comments in the hall just now."));
    const retry = el('button', 'pv-ghost', 'Try again');
    retry.type = 'button';
    retry.dataset.retry = '1';
    box.append(retry);
    side.append(box);
    return;
  }
  if (!n) {
    side.append(el('p', 'pv-empty', r.source === 'browser'
      ? 'Nothing in your pensieve yet. Write a memory above and its day sends up a thread.'
      : r.source === 'ballot'
        ? 'No one has left a memory in the hall yet. Comment on a painting downstairs and it lands here, on the day you wrote it.'
        : 'No memories in this room yet.'));
    return;
  }

  if (S.day && r.byDay.has(S.day)) {
    const list = r.byDay.get(S.day);
    const back = el('button', 'pv-back', 'All memories');
    back.type = 'button';
    back.dataset.all = '1';
    side.append(back);
    side.append(el('h3', 'pv-dayh', longDate(S.day)));
    side.append(el('p', 'pv-dayk', `${S.day.slice(0, 4)} · ${memories(list.length)}`));
    const ol = el('ol', 'pv-list');
    list.forEach(m => ol.append(memoryItem(m, false)));
    side.append(ol);
    return;
  }

  const sorted = r.memories.slice().sort((a, b) => b.at - a.at);
  let lastMonth = '';
  const ol = el('ol', 'pv-list');
  for (const m of sorted) {
    const mk = m.key.slice(0, 7);
    if (mk !== lastMonth) {
      lastMonth = mk;
      const d = dateOfKey(m.key);
      ol.append(el('li', 'pv-group', `${MONTHS[d.getMonth()]} ${d.getFullYear()}`));
    }
    ol.append(memoryItem(m, true));
  }
  side.append(el('h3', 'pv-listh', 'All memories, newest first'));
  side.append(ol);
}

function renderAll() {
  renderTabs();
  renderHeader();
  renderWorld();
  renderStrip();
  renderSide();
}

function setRoom(id, { keepDay = false } = {}) {
  const next = ROOMS.find(r => r.id === id) ? id : (ROOMS[0]?.id || 'our');
  const changed = next !== S.room;
  S.room = next;
  const r = room();
  if (changed || !keepDay) {
    S.day = null;
    const years = r.years?.length ? r.years : [new Date().getFullYear()];
    S.year = years[years.length - 1];
    S.month = S.view === 'stack' ? defaultMonth() : null;
  }
  renderAll();
  if (r.source) {
    const before = JSON.stringify(r.memories.map(m => m.id));
    refresh(r).then(() => {
      if (S.room !== r.id || !S.open) return;
      if (JSON.stringify(r.memories.map(m => m.id)) !== before) {
        if (r.years.length && !r.years.includes(S.year)) S.year = r.years[r.years.length - 1];
        renderAll();
      } else if (r.state === 'error') renderSide();
    });
  }
  if (S.open && location.hash !== `#pensieve=${S.room}`) history.replaceState(null, '', `#pensieve=${S.room}`);
}

/* ---------- open / close ---------- */
async function open(id, opts = {}) {
  await ready;
  if (!ROOMS.length) return;
  S.here = opts.here !== undefined ? opts.here : hallRoom();
  if (!root.isConnected) mount();
  S.open = true;
  root.hidden = false;
  lastFocus = document.activeElement;
  document.documentElement.classList.add('pv-open');
  if (document.pointerLockElement) document.exitPointerLock?.();
  refit();
  setRoom(id || S.here || S.room);
  emit('pensieve:open', { room: S.room });
  requestAnimationFrame(() => {
    refit();
    applyCamera();
    (ui.tabs.querySelector('[aria-selected="true"]') || ui.panel).focus({ preventScroll: true });
  });
}

function close() {
  if (!S.open) return;
  S.open = false;
  root.hidden = true;
  tip.hidden = true;
  document.documentElement.classList.remove('pv-open');
  if (location.hash.startsWith('#pensieve')) history.replaceState(null, '', location.pathname + location.search);
  // Give focus back first; the hall then takes it, so walking keys work right away
  if (lastFocus && lastFocus.isConnected && typeof lastFocus.focus === 'function') lastFocus.focus({ preventScroll: true });
  emit('pensieve:close', { room: S.room });
}

/* ---------- input ---------- */
let drag = null, swallowClick = false;

ui.vp.addEventListener('pointerdown', e => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, on: false };
});
window.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.on && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 5) {
    drag.on = true;
    ui.world.classList.add('drag');
    ui.vp.classList.add('grabbing');
    tip.hidden = true;
    try { ui.vp.setPointerCapture(e.pointerId); } catch {}
  }
  drag.x = e.clientX; drag.y = e.clientY;
  if (!drag.on) return;
  S.spin += dx * .32;
  S.tilt = clamp(S.tilt - dy * .24, 6, 82);
  applyCamera();
});
function endDrag(e) {
  if (!drag || (e && e.pointerId !== drag.id)) return;
  if (drag.on) { swallowClick = true; setTimeout(() => { swallowClick = false; }, 0); }
  ui.world.classList.remove('drag');
  ui.vp.classList.remove('grabbing');
  drag = null;
}
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);

ui.vp.addEventListener('click', e => {
  if (swallowClick) { e.stopPropagation(); e.preventDefault(); return; }
  const t = e.target.closest('[data-key]');
  if (t) selectDay(t.dataset.key === S.day ? null : t.dataset.key);
}, true);

ui.vp.addEventListener('wheel', e => {
  e.preventDefault();
  S.zoom = clamp(S.zoom * Math.exp(-e.deltaY * .0012), .55, 2.6);
  applyCamera();
}, { passive: false });

ui.vp.addEventListener('keydown', e => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); stepDay(e.key === 'ArrowRight' ? 1 : -1); }
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); S.tilt = clamp(S.tilt + (e.key === 'ArrowUp' ? 4 : -4), 6, 82); applyCamera(); }
  else if (e.key === '+' || e.key === '=' || e.key === '-') { e.preventDefault(); S.zoom = clamp(S.zoom * (e.key === '-' ? .9 : 1.1), .55, 2.6); applyCamera(); }
});

ui.vp.addEventListener('pointermove', e => {
  if (drag?.on || e.pointerType === 'touch') return;
  const t = e.target.closest('[data-key]');
  if (!t) { tip.hidden = true; return; }
  const list = room().byDay.get(t.dataset.key) || [];
  if (!list.length) { tip.hidden = true; return; }
  tip.textContent = '';
  tip.append(el('b', null, `${longDate(t.dataset.key)} ${t.dataset.key.slice(0, 4)}`));
  tip.append(el('span', null, list[0].text.length > 110 ? `${list[0].text.slice(0, 108)}…` : list[0].text));
  if (list.length > 1) tip.append(el('small', null, `and ${memories(list.length - 1)} more`));
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  tip.style.left = `${clamp(e.clientX + 16, 8, innerWidth - r.width - 8)}px`;
  tip.style.top = `${clamp(e.clientY + 16, 8, innerHeight - r.height - 8)}px`;
});
ui.vp.addEventListener('pointerleave', () => { tip.hidden = true; });

root.addEventListener('click', e => {
  const t = e.target;
  if (t.closest('[data-close]')) { close(); return; }
  const tab = t.closest('.pv-tab');
  if (tab) { setRoom(tab.dataset.room); tab.focus(); return; }
  const view = t.closest('[data-view]');
  if (view) {
    if (S.view !== view.dataset.view) {
      S.view = view.dataset.view;
      S.tilt = VIEWS[S.view].tilt; S.spin = VIEWS[S.view].spin; S.zoom = 1;
      if (S.view === 'grid' && !S.day) S.month = null;
      refit();
      layout();
      renderStrip();
    }
    return;
  }
  const yr = t.closest('[data-year]');
  if (yr) {
    const years = yearsFor(room());
    S.year = clamp(S.year + Number(yr.dataset.year), years[0], years[years.length - 1]);
    S.day = null;
    S.month = S.view === 'stack' ? defaultMonth() : null;
    renderHeader(); renderWorld(); renderStrip(); renderSide();
    return;
  }
  if (t.closest('[data-reset]')) { resetCamera(); return; }
  const mb = t.closest('[data-month]');
  if (mb) {
    const m = Number(mb.dataset.month);
    S.month = S.month === m && S.view === 'grid' ? null : m;
    layout(); renderStrip();
    return;
  }
  const date = t.closest('.pv-date');
  if (date) { selectDay(date.dataset.key); return; }
  if (t.closest('[data-all]')) { selectDay(null); return; }
  if (t.closest('[data-retry]')) { const r = room(); refresh(r).then(() => { if (S.room === r.id) renderAll(); }); return; }
  const art = t.closest('[data-artwork]');
  if (art && art.tagName === 'BUTTON') { const artwork = art.dataset.artwork; close(); emit('pensieve:artwork', { artwork }); return; }
  const forget = t.closest('[data-forget]');
  if (forget) {
    if (!forget.classList.contains('armed')) {
      forget.classList.add('armed');
      forget.textContent = 'Forget for good?';
      setTimeout(() => { if (forget.isConnected) { forget.classList.remove('armed'); forget.textContent = 'Forget'; } }, 3500);
      return;
    }
    const list = readBrowser().filter(m => m.id !== forget.dataset.forget);
    writeBrowser(list);
    const r = room();
    refresh(r).then(() => { if (S.day && !r.byDay.has(S.day)) S.day = null; renderAll(); emit('pensieve:changed', { room: r.id }); });
    return;
  }
  if (t.closest('[data-walk]')) { const id = S.room; close(); emit('pensieve:walk', { room: id }); }
});

ui.tabs.addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  const tabs = [...ui.tabs.querySelectorAll('.pv-tab')];
  let i = tabs.findIndex(b => b.dataset.room === S.room);
  i = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  setRoom(tabs[i].dataset.room);
  ui.tabs.querySelector(`[data-room="${tabs[i].dataset.room}"]`)?.focus();
});

document.addEventListener('keydown', e => {
  if (!S.open) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
  if (e.key !== 'Tab') return;
  const focusables = [...ui.panel.querySelectorAll('button:not([disabled]), [href], input, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter(n => !n.hidden && n.offsetParent !== null);
  if (!focusables.length) return;
  const first = focusables[0], last = focusables[focusables.length - 1];
  if (!ui.panel.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}, true);

addEventListener('resize', () => { if (S.open) { refit(); applyCamera(); } });
// The hall finished building: its walk and "see it in the hall" buttons can now work.
addEventListener('pensieve:hall-ready', () => { if (S.open) { renderHeader(); renderSide(); } });

// Any element with data-pensieve-open (optionally data-room) opens the pensieve.
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-pensieve-open]');
  if (!b) return;
  e.preventDefault();
  open(b.dataset.room || hallRoom() || S.room);
});

function mount() {
  document.body.append(root, tip);
}

const ready = load().catch(err => { console.warn('[pensieve] Could not load memories.', err); ROOMS = FALLBACK_ROOMS.map(r => index({ ...r, memories: [], state: 'ready' })); return ROOMS; });
window.PensievePortal = {
  ready,
  open,
  close,
  isOpen: () => S.open,
  rooms: () => ROOMS,
  refresh: id => refresh(ROOMS.find(r => r.id === id))
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
else mount();

// Deep link: /#pensieve or /#pensieve=your opens the calendar on load.
const deep = location.hash.match(/^#pensieve(?:=([\w-]+))?$/);
if (deep) open(deep[1] || 'our');
