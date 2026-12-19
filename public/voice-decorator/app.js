import { collection, filterCollection, artworkUrl } from '/gallery/model.js?v=voice-studio-2';
import { framePath } from '/mueseum-mode/painting-links.js?v=voice-studio-2';
import { STORAGE_KEY, emptyStyle, splitCommands, findPainting, normalizeName, parseLocalCommand, reduceStyle, normalizeSavedState, createCommandQueue } from './model.js';
import { validateActions, validateCss, THEMES, MAX_DRAFT_CHARS } from './validation.js';
import { createCodeEditor } from './code-editor.js';
import { createForkView } from './fork-view.js';

const $ = id => document.getElementById(id);
const frames = { museum: $('museumFrame'), gallery: $('galleryFrame'), painting: $('paintingFrame'), code: $('codeFrame') };
const THEME_COLORS = {
  dark: ['#111820', '#eef1ec', '#aac8e7'], light: ['#f5f0e6', '#252d26', '#4c734c'],
  warm: ['#2c201b', '#f8e8ce', '#e5bc7d'], midnight: ['#11162c', '#e5e9fc', '#a0b6ff'], forest: ['#12251c', '#e3eedb', '#b1d3a0'],
};
let items = [], view = 'museum', selected = '', styles = {}, history = [], future = [];
let codeDrafts = {}, showingCode = false, draftGeneration = 0, readyMuseum = false, museumFailure = null;
let aiConfigured = false, paintingLoaded = '', paintingLoad = null, draftStyleToken = '';
let codeEditor = null;
let forkView = null;
const pendingForkKeeps = new Set();
const originalSources = new Map();
const pendingBridge = new Map();
const originalControls = new WeakMap();
const clone = value => structuredClone(value);
const targetKey = () => view === 'painting' ? `painting:${selected}` : view;
const styleFor = key => styles[key] || emptyStyle();
const targetFor = key => key.startsWith('painting:') ? 'painting' : key;
const paintingFor = key => key.startsWith('painting:') ? key.slice(9) : '';

function previewStatus(message, error = false) {
  $('previewStatus').textContent = message;
  $('previewStatus').classList.toggle('error', error);
}
function museumFallbackMessage() {
  return `${museumFailure?.message || 'The 3D museum is unavailable in this browser.'} All paintings are still available in the collection and selected painting views. Use Retry 3D museum to try again.`;
}
function museumCommandError() {
  return Error('The 3D museum is unavailable in this browser. Museum scene changes cannot be applied here. Open a painting or use the collection; Retry 3D museum can try again.');
}
function markMuseumUnavailable(data) {
  const wasMuseum = view === 'museum';
  museumFailure = {
    reason: ['webgl', 'module', 'initialization'].includes(data.reason) ? data.reason : 'initialization',
    message: typeof data.message === 'string' && data.message.trim() ? data.message.trim().slice(0, 500) : 'The 3D museum is unavailable in this browser.',
  };
  readyMuseum = false;
  for (const pending of pendingBridge.values()) { clearTimeout(pending.timer); pending.reject(museumCommandError()); }
  pendingBridge.clear(); updateView();
  if (wasMuseum) void showView('gallery').then(() => previewStatus(museumFallbackMessage(), true)).catch(error => previewStatus(error.message, true));
  else if (view === 'gallery') previewStatus(museumFallbackMessage(), true);
}
function voiceStatus(message, error = false) {
  $('voiceStatus').textContent = message;
  $('voiceStatus').classList.toggle('error', error);
}
function appendLog(command, text, state = 'running') {
  $('commandLog').querySelector('.empty-log')?.remove();
  const li = document.createElement('li'), cmd = document.createElement('span'), result = document.createElement('span');
  li.dataset.status = state; cmd.className = 'command'; result.className = 'result';
  cmd.textContent = command; result.textContent = text; li.append(cmd, result); $('commandLog').append(li);
  while ($('commandLog').children.length > 80) $('commandLog').firstElementChild.remove();
  li.scrollIntoView({ block: 'nearest' });
  return (message, nextState = 'done') => { result.textContent = message; li.dataset.status = nextState; };
}

// Preferences are local. A model response never overwrites a deployed file.
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  styles = normalizeSavedState(saved?.styles);
  selected = typeof saved?.selected === 'string' ? saved.selected : '';
} catch { /* Private browsing or corrupt saved data must not block the studio. */ }

function savePreferences() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 2, selected, styles }));
    $('saveStatus').textContent = 'Draft saved in this browser';
  } catch { $('saveStatus').textContent = 'Browser storage full or unavailable — export your changes'; }
}
function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('pensieve-voice-studio', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts', { keyPath: 'painting' });
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
  });
}
async function saveCodeDraft(painting, draft) {
  try {
    const db = await database();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('drafts', 'readwrite');
      if (draft) tx.objectStore('drafts').put({ painting, ...draft }); else tx.objectStore('drafts').delete(painting);
      tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch { $('saveStatus').textContent = 'Code draft is in memory only — download its HTML'; }
}
async function restoreCodeDraft(painting) {
  if (codeDrafts[painting]) return;
  try {
    const db = await database();
    const record = await new Promise((resolve, reject) => {
      const request = db.transaction('drafts').objectStore('drafts').get(painting);
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    db.close();
    if (record) { validateActions([{ type: 'draft', ...record }], { allowDraft: true }); codeDrafts[painting] = record; updateView(); }
  } catch { /* Ignore missing or stale local drafts. */ }
}
function snapshot() { return { styles: clone(styles), codeDrafts: { ...codeDrafts } }; }
function pushHistory(before) { history.push(before); if (history.length > 30) history.shift(); future = []; updateHistory(); }
function updateHistory() { $('undoBtn').disabled = !history.length; $('redoBtn').disabled = !future.length; }
async function restoreSnapshot(next) {
  const oldDrafts = codeDrafts; styles = clone(next.styles); codeDrafts = { ...next.codeDrafts };
  for (const name of new Set([...Object.keys(oldDrafts), ...Object.keys(codeDrafts)])) {
    if (oldDrafts[name] !== codeDrafts[name]) await saveCodeDraft(name, codeDrafts[name]);
  }
  if (codeDrafts[selected] && (showingCode || oldDrafts[selected]?.html !== codeDrafts[selected]?.html)) await showCodePreview(selected);
  else if (showingCode) { showingCode = false; updateView(); }
  await applyTarget('museum'); await applyTarget('gallery');
  if (selected) await applyTarget(`painting:${selected}`);
  updateView(); savePreferences(); updateHistory();
}
async function undo() {
  if (!history.length) return 'Nothing to undo.';
  future.push(snapshot()); await restoreSnapshot(history.pop()); return 'Last change undone. The voice session stayed open.';
}
async function redo() {
  if (!future.length) return 'Nothing to redo.';
  history.push(snapshot()); await restoreSnapshot(future.pop()); return 'Change restored.';
}

function renderCatalog() {
  const matches = filterCollection(items, $('paintingSearch').value, '');
  const fragment = document.createDocumentFragment();
  for (const item of matches.slice(0, 80)) {
    const button = document.createElement('button'), small = document.createElement('small');
    button.type = 'button'; button.textContent = item.title; small.textContent = item.category;
    button.setAttribute('aria-pressed', String(item.path === selected)); button.append(small);
    button.addEventListener('click', () => { void selectPainting(item.path).catch(error => previewStatus(error.message, true)); });
    fragment.append(button);
  }
  $('paintingList').replaceChildren(fragment);
  $('catalogCount').textContent = `${items.length} paintings`;
  $('catalogStatus').textContent = matches.length > 80 ? `${matches.length} matches. Type more to narrow the list.` : `${matches.length} matching paintings`;
}
async function loadCatalog() {
  try {
    const response = await fetch('/api/visualizations', { cache: 'no-store' });
    if (!response.ok) throw Error('The collection could not be loaded. Reload this studio to retry.');
    const data = await response.json(); if (!Array.isArray(data.files)) throw Error('The collection response is invalid.');
    items = collection(data.files);
    if (!items.some(item => item.path === selected)) selected = '';
    renderCatalog(); updateView();
  } catch (error) { $('catalogStatus').textContent = error.message; $('catalogStatus').classList.add('error'); }
}
function updateView() {
  frames.museum.hidden = view !== 'museum'; frames.gallery.hidden = view !== 'gallery';
  frames.painting.hidden = view !== 'painting' || !selected || showingCode;
  frames.code.hidden = view !== 'painting' || !selected || !showingCode;
  $('noPainting').hidden = view !== 'painting' || !!selected;
  for (const kind of ['museum', 'gallery', 'painting']) $(`${kind}View`).setAttribute('aria-pressed', String(view === kind));
  const item = items.find(item => item.path === selected);
  $('previewTitle').textContent = view === 'museum' ? 'Museum — all paintings' : view === 'gallery' ? (museumFailure ? 'All paintings — 3D museum unavailable' : 'The complete collection') : item?.title || 'Choose a painting';
  $('previewKind').textContent = showingCode && view === 'painting' ? 'CODE DRAFT' : 'LIVE';
  $('targetLabel').textContent = `Editing: ${view === 'painting' ? item?.title || 'choose a painting' : view}`;
  $('openPage').href = view === 'museum' ? '/mueseum-mode/' : view === 'gallery' ? '/gallery.html' : selected ? artworkUrl(selected) : '/gallery.html';
  $('reloadBtn').textContent = view === 'gallery' && museumFailure ? 'Retry 3D museum' : 'Reload preview';
  $('draftControls').hidden = view !== 'painting' || !codeDrafts[selected];
  $('showOriginal').disabled = !showingCode; $('showCodeDraft').disabled = showingCode;
  $('modeHelp').textContent = $('commandMode').value === 'code'
    ? 'Describe a new behavior for the selected HTML painting. AI builds a separate code draft; your microphone stays in this studio.'
    : 'Themes, lighting, colors and existing painting controls update in place. Use “Edit painting code” to add a new behavior.';
  codeEditor?.update({ painting: selected, paintingView: view === 'painting' });
  forkView?.update({ painting: selected, paintingView: view === 'painting' });
}

async function editableSource(painting) {
  await restoreCodeDraft(painting);
  if (codeDrafts[painting]) return codeDrafts[painting].html;
  if (!originalSources.has(painting)) {
    const loading = (async () => {
      const response = await fetch(artworkUrl(painting), { cache: 'no-cache' });
      if (!response.ok) throw Error(`Could not load painting source (HTTP ${response.status}). Close and reopen the editor to retry.`);
      const html = await response.text();
      if (html.length > MAX_DRAFT_CHARS) throw Error(`This painting is too large for code editing. Choose an HTML painting under ${MAX_DRAFT_CHARS.toLocaleString()} characters.`);
      return html;
    })();
    originalSources.set(painting, loading);
    loading.catch(() => { if (originalSources.get(painting) === loading) originalSources.delete(painting); });
  }
  const original = await originalSources.get(painting);
  return codeDrafts[painting]?.html || original;
}
async function showView(next) {
  const fallback = next === 'museum' && museumFailure;
  if (fallback) next = 'gallery';
  view = next; updateView();
  if (next === 'gallery' && !frames.gallery.getAttribute('src')) frames.gallery.src = frames.gallery.dataset.src;
  if (next === 'painting' && selected) await ensurePaintingReady(selected);
  await applyVisibleState();
  if (fallback) { const message = museumFallbackMessage(); previewStatus(message, true); return message; }
  return next === 'museum' ? 'Museum view — all paintings.' : next === 'gallery' ? 'Collection grid opened.' : selected ? 'Selected painting opened.' : 'Choose a painting from the list first.';
}
function ensurePaintingReady(painting) {
  const matches = doc => {
    if (!doc) return false;
    const expected = new URL(framePath(painting), location.origin), actual = new URL(doc.URL);
    return actual.origin === expected.origin && actual.pathname === expected.pathname && actual.searchParams.get('src') === expected.searchParams.get('src');
  };
  if (paintingLoaded === painting && matches(documentFor(frames.painting))) return Promise.resolve();
  if (paintingLoad?.painting === painting) return paintingLoad.promise;
  paintingLoad?.cancel();
  const frame = frames.painting;
  let cleanup, rejectLoad;
  const promise = new Promise((resolve, reject) => {
    rejectLoad = reject;
    const timer = setTimeout(() => { cleanup(); reject(Error('This painting is taking too long to load. Your other commands can continue.')); }, 20000);
    const onload = () => {
      if (!matches(documentFor(frame))) return;
      cleanup(); paintingLoaded = painting; resolve();
    };
    cleanup = () => { clearTimeout(timer); frame.removeEventListener('load', onload); if (paintingLoad?.painting === painting) paintingLoad = null; };
    frame.addEventListener('load', onload);
  });
  paintingLoad = { painting, promise, cancel() { cleanup(); rejectLoad(Error('Painting selection changed while the previous painting was loading.')); } };
  frame.src = framePath(painting);
  return promise;
}
async function selectPainting(painting) {
  const item = items.find(entry => entry.path === painting);
  if (!item) throw Error('That painting is not in the current collection.');
  if (selected !== painting) { selected = painting; showingCode = false; ++draftGeneration; }
  view = 'painting'; updateView(); renderCatalog(); savePreferences();
  frames.painting.title = item.title;
  await ensurePaintingReady(painting);
  if (readyMuseum) void sendMuseum({ type: 'select', painting }).catch(() => {});
  await restoreCodeDraft(painting); await applyVisibleState();
  return `Opened ${item.title}. Following commands will change this painting.`;
}

function sendMuseum(action, timeout = 12000) {
  if (museumFailure) return Promise.reject(museumCommandError());
  return new Promise((resolve, reject) => {
    const requestId = crypto.randomUUID();
    const timer = setTimeout(() => { pendingBridge.delete(requestId); reject(Error('The 3D museum is still loading. Your draft is kept; try the command again when it is ready.')); }, timeout);
    pendingBridge.set(requestId, { resolve, reject, timer });
    frames.museum.contentWindow.postMessage({ type: 'pensieve:decorator', requestId, action }, location.origin);
  });
}
addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== frames.museum.contentWindow) return;
  const data = event.data;
  if (data?.type === 'pensieve:decorator:unavailable') { markMuseumUnavailable(data); return; }
  if (data?.type === 'pensieve:decorator:result') {
    const pending = pendingBridge.get(data.requestId); if (!pending) return;
    clearTimeout(pending.timer); pendingBridge.delete(data.requestId);
    if (data.ok) pending.resolve(data); else pending.reject(Error(data.error || 'Museum change was not applied.'));
  }
  if (data?.type === 'pensieve:decorator:ready') {
    if (documentFor(frames.museum)?.documentElement.dataset.museumStatus === 'unavailable') return;
    museumFailure = null; readyMuseum = true; updateView();
    void applyTarget('museum').then(() => { if (view === 'museum') previewStatus('Museum ready. Speak a command or choose a painting.'); }).catch(error => previewStatus(error.message, true));
  }
  if (data?.type === 'pensieve:decorator:selection' && view === 'museum' && typeof data.painting === 'string' && items.some(item => item.path === data.painting)) {
    selected = data.painting; showingCode = false; renderCatalog(); updateView(); savePreferences();
  }
});

function styleText(state) {
  const rules = [];
  if (state.theme && THEME_COLORS[state.theme]) {
    const [bg, fg, accent] = THEME_COLORS[state.theme];
    rules.push(`:root{--bg:${bg}!important;--panel:${bg}!important;--text:${fg}!important;--ink:${fg}!important;--label:${fg}!important;--accent:${accent}!important;--brass:${accent}!important}body{background-color:${bg}!important;color:${fg}!important}`);
  }
  if (state.background) rules.push(`html,body{background-color:${state.background}!important}`);
  if (state.accent) rules.push(`:root{--accent:${state.accent}!important;--brass:${state.accent}!important;--gold:${state.accent}!important}`);
  for (const css of state.css || []) rules.push(validateCss(css));
  return rules.join('\n');
}
function documentFor(frame) {
  try { const doc = frame.contentDocument; return doc?.documentElement && doc.URL !== 'about:blank' ? doc : null; } catch { return null; }
}
function controlName(element) {
  const ariaLabel = element.getAttribute('aria-label')?.trim();
  if (ariaLabel) return ariaLabel;
  const label = element.labels?.[0];
  if (label) {
    // Wrapped select labels contain all option text in textContent. Extract the
    // visible label without its control or dynamic value so its spoken name is
    // stable when options or selections change. Work on a clone, never the UI.
    const copy = label.cloneNode(true);
    copy.querySelectorAll('input, select, textarea, button, output, script, style, [hidden], [aria-hidden="true"]').forEach(node => node.remove());
    const text = copy.textContent.replace(/\s+/g, ' ').trim();
    if (text) return text;
  }
  return element.name || element.id;
}
function controlsFor(frame) {
  const doc = documentFor(frame); if (!doc) return [];
  const all = [];
  for (const element of doc.querySelectorAll('input[type=range], input[type=number], input[type=color], input[type=checkbox], select')) {
    if (element.disabled || element.hidden) continue;
    const name = controlName(element);
    if (!name || name.length > 100) continue;
    const descriptor = { name, type: element.tagName === 'SELECT' ? 'select' : element.type, value: element.type === 'checkbox' ? element.checked : element.value };
    if (element.hasAttribute('min') && element.min !== '') descriptor.min = Number(element.min);
    if (element.hasAttribute('max') && element.max !== '') descriptor.max = Number(element.max);
    if (element.step && element.step !== 'any') descriptor.step = Number(element.step);
    if (element.tagName === 'SELECT') descriptor.options = [...element.options].slice(0, 40).map(option => ({ label: option.textContent, value: option.value }));
    all.push({ element, descriptor }); if (all.length >= 40) break;
  }
  return all;
}
function resolveControl(frame, name, value) {
  const normalized = normalizeName(name).replace(/^the /, '');
  const all = controlsFor(frame);
  let matches = all.filter(({ descriptor }) => normalizeName(descriptor.name) === normalized);
  if (!matches.length) matches = all.filter(({ descriptor }) => normalizeName(descriptor.name).includes(normalized));
  if (matches.length !== 1) throw Error(matches.length ? `Several controls match “${name}”. Use the exact slider or menu label.` : `This painting has no visible control called “${name}”. Use Edit painting code to add one.`);
  const { element, descriptor } = matches[0];
  let next = value;
  if (element.type === 'range' || element.type === 'number') {
    next = Number(value);
    if (!Number.isFinite(next) || (element.min !== '' && next < Number(element.min)) || (element.max !== '' && next > Number(element.max))) throw Error(`Choose a value for ${descriptor.name} between ${element.min || 'its minimum'} and ${element.max || 'its maximum'}.`);
  } else if (element.type === 'checkbox') {
    if (![true, false, 'true', 'false', 'on', 'off', '1', '0'].includes(next)) throw Error(`Use on or off for ${descriptor.name}.`);
    next = [true, 'true', 'on', '1'].includes(next);
  } else if (element.tagName === 'SELECT') {
    const option = [...element.options].find(o => o.value === String(next) || normalizeName(o.textContent) === normalizeName(next));
    if (!option) throw Error(`Choose ${[...element.options].slice(0, 8).map(o => o.textContent).join(', ')} for ${descriptor.name}.`);
    next = option.value;
  } else if (element.type === 'color' && !/^#[0-9a-f]{6}$/i.test(String(next))) throw Error('Use a six digit hex color for this painting control.');
  return { element, value: next, name: descriptor.name };
}
function assignControl(element, value) {
  const current = element.type === 'checkbox' ? element.checked : element.value;
  if (String(current) === String(value)) return;
  if (element.type === 'checkbox') element.checked = value; else element.value = value;
  const EventType = element.ownerDocument.defaultView.Event;
  element.dispatchEvent(new EventType('input', { bubbles: true })); element.dispatchEvent(new EventType('change', { bubbles: true }));
}
function patchDocument(frame, state) {
  frame.style.filter = `brightness(${state.brightness ?? 1}) saturate(${state.saturation ?? 1}) hue-rotate(${state.hue ?? 0}deg)`;
  const doc = documentFor(frame); if (!doc) return;
  let sheet = doc.getElementById('pensieve-voice-live-style');
  if (!sheet) { sheet = doc.createElement('style'); sheet.id = 'pensieve-voice-live-style'; doc.head.append(sheet); }
  sheet.textContent = styleText(state);
  for (const animation of doc.getAnimations?.() || []) {
    // Web Animations/CSS only. WebGL loops remain governed by their own controls.
    animation.updatePlaybackRate?.(state.animationSpeed ?? 1);
  }
  let originals = originalControls.get(doc); if (!originals) { originals = new Map(); originalControls.set(doc, originals); }
  for (const [name, record] of originals) if (!(name in (state.controls || {})) && record.element.isConnected) { assignControl(record.element, record.value); originals.delete(name); }
  for (const [name, value] of Object.entries(state.controls || {})) {
    try {
      const resolved = resolveControl(frame, name, value);
      if (!originals.has(name)) originals.set(name, { element: resolved.element, value: resolved.element.type === 'checkbox' ? resolved.element.checked : resolved.element.value });
      assignControl(resolved.element, resolved.value);
    } catch { /* A saved control can disappear after the original painting is updated. */ }
  }
}
async function applyTarget(key) {
  const state = styleFor(key), target = targetFor(key);
  if (target === 'museum') {
    if (museumFailure) return; // Keep other views and their undo/redo usable.
    patchDocument(frames.museum, state);
    if (readyMuseum) await sendMuseum({ type: 'apply', state: Object.fromEntries(['theme','wallColor','floorColor','lightIntensity','frameScale'].filter(name => state[name] != null).map(name => [name, state[name]])) });
  } else if (target === 'gallery') patchDocument(frames.gallery, state);
  else if (paintingFor(key) === selected) {
    patchDocument(frames.painting, state);
    frames.code.style.filter = frames.painting.style.filter;
    if (showingCode && draftStyleToken) frames.code.contentWindow.postMessage({ type:'pensieve:draft-style', token:draftStyleToken, css:styleText(state), speed:state.animationSpeed ?? 1 }, '*');
  }
}
async function applyVisibleState() { if (view !== 'painting' || selected) await applyTarget(targetKey()); }

// A fresh code document is prepared off screen. Only that painting swaps; the studio,
// microphone, command queue, museum camera and other documents are left in place.
function sandboxDocument(html, painting, state, token) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('base,meta[http-equiv="Content-Security-Policy" i],meta[http-equiv="refresh" i]').forEach(node => node.remove());
  const base = doc.createElement('base'); base.href = new URL(artworkUrl(painting), location.origin).href;
  const csp = doc.createElement('meta'); csp.httpEquiv = 'Content-Security-Policy';
  const cdns = ['https://cdn.jsdelivr.net','https://unpkg.com','https://cdnjs.cloudflare.com','https://esm.sh','https://d3js.org','https://ga.jspm.io','https://cdn.skypack.dev','https://fonts.googleapis.com','https://fonts.gstatic.com','https://fonts.bunny.net'];
  const origins = [location.origin, ...cdns].join(' ');
  const staticConnections = ['/vendor/','/visualizations/','/aurora-karaoke/','/periodic-table/'].map(path => location.origin + path).join(' ');
  csp.content = `default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: ${origins}; style-src 'unsafe-inline' ${origins}; img-src data: blob: https: ${location.origin}; font-src data: ${origins}; media-src data: blob: ${location.origin}; connect-src data: blob: ${staticConnections} ${cdns.join(' ')}; worker-src blob:; frame-src 'none'; form-action 'none'; base-uri ${location.origin}`;
  const storage = doc.createElement('script');
  storage.textContent = `for(const k of ['localStorage','sessionStorage']){try{window[k].getItem('__test')}catch{const s=new Map();Object.defineProperty(window,k,{value:{getItem:k=>s.get(String(k))??null,setItem:(k,v)=>s.set(String(k),String(v)),removeItem:k=>s.delete(String(k)),clear:()=>s.clear(),key:i=>[...s.keys()][i]??null,get length(){return s.size}},configurable:true})}}`;
  const style = doc.createElement('style'); style.id = 'pensieve-voice-live-style'; style.textContent = styleText(state);
  const receiver = doc.createElement('script');
  // An opaque draft cannot access its parent. The parent may only replace this
  // dedicated style sheet and CSS animation rate through a scoped message.
  receiver.textContent = `(()=>{let rate=${Number(state.animationSpeed ?? 1)};const apply=()=>{for(const a of document.getAnimations?.()||[])a.updatePlaybackRate?.(rate)};addEventListener('message',e=>{if(e.source!==parent||e.origin!==${JSON.stringify(location.origin)}||e.data?.type!=='pensieve:draft-style'||e.data.token!==${JSON.stringify(token)})return;if(typeof e.data.css==='string'&&e.data.css.length<=100000){document.getElementById('pensieve-voice-live-style').textContent=e.data.css;rate=Math.max(0,Math.min(4,Number(e.data.speed)||0));apply()}});addEventListener('load',apply);document.addEventListener('animationstart',()=>requestAnimationFrame(apply),true)})();`;
  doc.head.prepend(csp, base, storage, receiver); doc.head.append(style);
  return '<!doctype html>\n' + doc.documentElement.outerHTML;
}
async function showCodePreview(painting, signal) {
  const draft = codeDrafts[painting]; if (!draft) throw Error('There is no edited draft for this painting yet.');
  const generation = ++draftGeneration, token = crypto.randomUUID();
  const next = document.createElement('iframe'); next.title = 'Edited painting draft'; next.hidden = true;
  next.setAttribute('sandbox', 'allow-scripts allow-pointer-lock'); next.setAttribute('allow', "microphone 'none'; camera 'none'; fullscreen");
  const loaded = new Promise((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(new DOMException('Command stopped.', 'AbortError')); };
    const cleanup = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); };
    const timer = setTimeout(() => { cleanup(); reject(Error('The draft did not finish loading. Your previous preview is still available.')); }, 18000);
    next.addEventListener('load', () => { cleanup(); resolve(); }, { once: true });
    next.addEventListener('error', () => { cleanup(); reject(Error('Could not load this draft.')); }, { once: true });
    signal?.addEventListener('abort', abort, { once:true });
  });
  next.srcdoc = sandboxDocument(draft.html, painting, styleFor(`painting:${painting}`), token);
  $('previewStage').append(next);
  try { await loaded; } catch (error) { next.remove(); throw error; }
  if (signal?.aborted || generation !== draftGeneration || painting !== selected) { next.remove(); signal?.throwIfAborted(); return; }
  frames.code.remove(); next.id = 'codeFrame'; frames.code = next;
  draftStyleToken = token;
  showingCode = true; updateView(); await applyTarget(`painting:${painting}`);
  previewStatus('Edited code draft loaded. The studio microphone stays connected; this isolated draft cannot request a microphone.');
}
async function applyPlan(key, actions, signal) {
  signal?.throwIfAborted();
  const target = targetFor(key), painting = paintingFor(key);
  if (target === 'museum' && museumFailure) throw museumCommandError();
  const checked = validateActions(actions, { target, allowDraft: true });
  const frame = target === 'painting' ? frames.painting : frames[target];
  const currentTarget = target !== 'painting' || painting === selected;
  if (currentTarget && target === 'painting' && checked.some(action => action.type === 'control')) await ensurePaintingReady(painting);
  for (const action of checked) {
    if (['wallColor','floorColor','lightIntensity','frameScale'].includes(action.type) && target !== 'museum') throw Error('Walls, floors, museum lighting and frame sizes belong to Museum view. Say “show all paintings” first.');
    if (action.type === 'control' && currentTarget) {
      if (showingCode && target === 'painting') throw Error('Show original to adjust its controls, or describe this control change in Edit painting code mode.');
      resolveControl(frame, action.name, action.value);
    }
    if (action.type === 'draft' && (target !== 'painting' || action.painting !== painting)) throw Error('The generated draft belongs to a different painting.');
  }
  const before = snapshot();
  let next = styleFor(key);
  for (const action of checked) {
    if (action.type === 'draft') codeDrafts[painting] = { html: action.html, painting, summary: action.summary || 'Edited painting', updatedAt: Date.now() };
    else next = reduceStyle(next, action);
  }
  styles[key] = next;
  try {
    signal?.throwIfAborted();
    await applyTarget(key);
    if (checked.some(action => action.type === 'draft')) {
      if (selected === painting && view === 'painting') await showCodePreview(painting, signal);
      await saveCodeDraft(painting, codeDrafts[painting]);
    }
    signal?.throwIfAborted();
    pushHistory(before); savePreferences();
  } catch (error) {
    const changedCode = codeDrafts[painting]?.html !== before.codeDrafts[painting]?.html;
    styles = before.styles; codeDrafts = before.codeDrafts;
    if (changedCode) {
      await saveCodeDraft(painting, codeDrafts[painting]);
      if (selected === painting) {
        if (codeDrafts[painting]) await showCodePreview(painting).catch(() => {});
        else { showingCode = false; updateView(); }
      }
    }
    await applyTarget(key).catch(() => {}); throw error;
  }
}
async function resetTarget(key) {
  if (key === 'museum' && museumFailure) throw museumCommandError();
  const before = snapshot(); styles[key] = emptyStyle();
  const painting = paintingFor(key);
  if (painting) { delete codeDrafts[painting]; await saveCodeDraft(painting, null); if (selected === painting) showingCode = false; }
  await applyTarget(key); pushHistory(before); updateView(); savePreferences(); return 'This view is back to its original appearance.';
}
async function reloadPreview() {
  const retryMuseum = view === 'gallery' && museumFailure;
  if (retryMuseum) { museumFailure = null; readyMuseum = false; view = 'museum'; updateView(); }
  const key = targetKey();
  if (view === 'painting' && showingCode) { await showCodePreview(selected); return 'Only the edited painting was reloaded; the studio voice session stayed open.'; }
  const frame = frames[view];
  if (view === 'painting' && !selected) throw Error('Choose a painting first.');
  const url = new URL(view === 'museum' ? '/mueseum-mode/?decorator=1' : view === 'gallery' ? '/gallery.html?decorator=1' : framePath(selected), location.origin);
  url.searchParams.set('decoratorReload', String(Date.now()));
  if (view === 'museum') readyMuseum = false;
  if (view === 'painting') paintingLoaded = '';
  frame.src = url.href;
  if (retryMuseum) return 'Retrying the 3D museum. Your voice session stays open; the collection remains available if 3D cannot start.';
  return `Reloading only the ${targetFor(key)} preview. Saved styles will be reapplied; the voice session stays open.`;
}

async function runCommand(item, signal) {
  const { text, mode } = item, started = performance.now();
  const finish = appendLog(text, 'Applying…');
  try {
    if (mode === 'forks') {
      const result = await forkView.generate(item.forks, signal);
      finish(result); previewStatus(result);
      $('timing').textContent = `Five AI variations · ${((performance.now() - started) / 1000).toFixed(1)} s`;
      return;
    }
    if (mode === 'source') {
      const request = item.source;
      const latest = await editableSource(request.painting);
      signal.throwIfAborted();
      if (!request.adopt && latest !== request.base) throw Error('The applied source changed while this edit was queued. Your typing is kept. Discard it to load the latest source before applying.');
      await applyPlan(`painting:${request.painting}`, [{ type: 'draft', painting: request.painting, html: request.html, summary: 'Source edited in the code editor' }], signal);
      codeEditor.applied(request);
      item.onDone?.();
      finish('Code changes applied to your browser draft. Undo restores the previous source.');
      $('timing').textContent = `Code + preview · ${((performance.now() - started) / 1000).toFixed(1)} s`;
      return;
    }
    const local = mode === 'code' ? { type: 'code', instruction: text } : parseLocalCommand(text);
    let result, ai = false;
    if (local?.type === 'view') result = await showView(local.view);
    else if (local?.type === 'select') {
      const found = findPainting(local.query, items);
      if (!found.item) {
        $('paintingSearch').value = local.query; renderCatalog();
        throw Error(found.matches.length ? `${found.matches.length} paintings match. Choose one from the list or say its full title.` : `No painting matches “${local.query}”. Try its title from the list.`);
      }
      result = await selectPainting(found.item.path);
    } else if (local?.type === 'step') {
      if (!items.length) throw Error('Wait for the collection to load.');
      const index = items.findIndex(item => item.path === selected);
      result = await selectPainting(items[(Math.max(0, index) + local.delta + items.length) % items.length].path);
    } else if (local?.type === 'undo') result = await undo();
    else if (local?.type === 'redo') result = await redo();
    else if (local?.type === 'reset') result = await resetTarget(local.target || targetKey());
    else if (local?.type === 'reload') result = await reloadPreview();
    else {
      let key = targetKey();
      if (local?.target && ['museum', 'gallery'].includes(local.target)) { key = local.target; if (view !== key) await showView(key); }
      if (local && ['wallColor','floorColor','lightIntensity','frameScale'].includes(local.type)) { key = 'museum'; if (view !== 'museum') await showView('museum'); }
      if (local?.type === 'code') {
        if (!selected) throw Error('Choose the HTML painting to edit first.');
        if (view !== 'painting') await showView('painting');
        key = `painting:${selected}`;
      }
      if (targetFor(key) === 'painting' && !paintingFor(key)) throw Error('Choose a painting first.');
      if (local && local.type !== 'code') {
        await applyPlan(key, [local], signal);
        result = local.type === 'animationSpeed' ? 'CSS animation speed changed. Use a painting’s speed control for its WebGL simulation.' : 'Applied live. The preview document stayed open.';
      } else {
        if (!aiConfigured) throw Error('AI edits are not configured on this server. Themes, wall colors, lighting, painting navigation and existing controls still work.');
        ai = true; finish(local?.type === 'code' ? 'AI is preparing a code draft…' : 'AI is planning a live change…', 'running');
        const frame = targetFor(key) === 'painting' ? frames.painting : frames[targetFor(key)];
        const context = { target: targetFor(key), painting: paintingFor(key) || undefined, currentState: styleFor(key), controls: controlsFor(frame).map(item => item.descriptor), mode: local?.type === 'code' ? 'code' : 'style' };
        if (context.mode === 'code' && codeDrafts[context.painting]) context.draftHtml = codeDrafts[context.painting].html;
        const timeout = AbortSignal.timeout(100000);
        const response = await fetch('/api/gallery-decorator', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ command: local?.instruction || text, context }), signal: AbortSignal.any([signal, timeout]) });
        let data; try { data = await response.json(); } catch { throw Error('The edit service returned an invalid response. Your draft has been kept.'); }
        if (!response.ok) throw Error(data.error || 'The edit service could not finish this command.');
        signal.throwIfAborted();
        if (!data.actions?.length) throw Error(data.summary || 'No supported change was returned. Try Edit painting code for a new behavior.');
        await applyPlan(key, data.actions, signal); result = data.summary || 'Your change is ready.';
      }
    }
    const elapsed = performance.now() - started;
    $('timing').textContent = `${ai ? 'AI + preview' : 'Local change'} · ${elapsed >= 1000 ? (elapsed / 1000).toFixed(1) + ' s' : Math.round(elapsed) + ' ms'}`;
    finish(result); if (!(showingCode && view === 'painting')) previewStatus(result);
  } catch (error) {
    const message = signal.aborted ? 'Command stopped. Your previous changes are kept.' : error.message;
    finish(message, 'error'); previewStatus(message, true);
    if (mode === 'source') codeEditor.failed(item.source, message);
    item.onError?.(Error(message));
  }
}
const queue = createCommandQueue(runCommand, ({ pending, running }) => {
  $('queueStatus').textContent = running ? `${pending} queued · applying` : 'Ready';
  $('cancelQueue').hidden = !running && !pending;
}, error => previewStatus(error.message, true));
function enqueue(text, mode = $('commandMode').value) {
  try {
    const commands = mode === 'code' ? [String(text).trim()] : splitCommands(text);
    if (!commands[0] || text.length > 6000) throw Error('Enter a command under 6,000 characters.');
    queue.add(commands.map(command => ({ text: command, mode })));
    return true;
  } catch (error) { previewStatus(error.message, true); return false; }
}

// Recognition belongs to this parent document, never to a reloadable preview.
let recognition = null, wantsVoice = false, voiceRestart = null, failures = 0;
function updateVoiceButton() {
  $('voiceBtn').classList.toggle('listening', wantsVoice);
  $('voiceBtn').replaceChildren(); const icon = document.createElement('span'); icon.textContent = '◉'; icon.setAttribute('aria-hidden', 'true');
  $('voiceBtn').append(icon, document.createTextNode(wantsVoice ? ' Stop listening' : ' Start listening'));
  $('voiceState').textContent = wantsVoice ? 'Listening' : 'Microphone off';
}
function stopVoice(message = 'Microphone off. You can keep using typed commands.', error = false) {
  wantsVoice = false; clearTimeout(voiceRestart); recognition?.abort(); recognition = null;
  updateVoiceButton(); voiceStatus(message, error);
}
function beginRecognition() {
  if (!wantsVoice) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const current = new SR(); recognition = current;
  current.lang = document.documentElement.lang || 'en-US'; current.continuous = true; current.interimResults = true;
  current.onstart = () => { if (recognition !== current) return; voiceStatus('Listening. Say a command, or several separated by “then”.'); };
  current.onresult = event => {
    if (recognition !== current || !wantsVoice) return;
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i], text = result[0]?.transcript?.trim(); if (!text) continue;
      if (result.isFinal) { failures = 0; $('transcript').textContent = `“${text}”`; enqueue(text); }
      else interim += text + ' ';
    }
    if (interim) $('transcript').textContent = interim;
  };
  current.onerror = event => {
    if (recognition !== current) return;
    if (['not-allowed','service-not-allowed','audio-capture'].includes(event.error)) {
      stopVoice(event.error === 'audio-capture' ? 'No microphone is available. Check the input device; a cloud browser needs microphone forwarding.' : 'Microphone access was blocked. Allow this site in Chrome’s microphone settings, then press Start listening again.', true); return;
    }
    if (event.error === 'aborted' || event.error === 'no-speech') return;
    failures++;
    if (failures >= 3) { stopVoice('Voice recognition could not reconnect. Typed commands still work; press Start listening to retry.', true); return; }
    voiceStatus('Recognition paused. Reconnecting…', true);
  };
  current.onend = () => {
    if (recognition !== current || !wantsVoice) return;
    voiceRestart = setTimeout(beginRecognition, Math.min(3500, 600 + failures * 1000));
  };
  try { current.start(); } catch { stopVoice('Voice recognition could not start. Press Start listening to retry.', true); }
}
function startVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return voiceStatus('This browser does not provide speech recognition. Use Chrome locally or type your commands.', true);
  if (!window.isSecureContext) return voiceStatus('Open this studio over HTTPS to use the microphone.', true);
  if (document.permissionsPolicy?.allowsFeature?.('microphone') === false || document.featurePolicy?.allowsFeature?.('microphone') === false) return voiceStatus('The outer page has blocked microphone access. Open this studio directly in its own tab.', true);
  wantsVoice = true; failures = 0; updateVoiceButton(); voiceStatus('Connecting to your microphone…'); beginRecognition();
}

const linkedPreviewDocuments = new WeakSet();
function handlePreviewLoad(name) {
    if (name === 'museum') {
      const museumDocument = documentFor(frames.museum);
      if (museumDocument?.documentElement.dataset.museumStatus === 'unavailable') {
        markMuseumUnavailable({ reason: museumDocument.documentElement.dataset.museumFailureReason, message: museumDocument.getElementById('errMsg')?.textContent });
        return;
      }
      if (museumDocument && !['/', '/mueseum-mode/', '/mueseum-mode/index.html'].includes(new URL(museumDocument.URL).pathname)) readyMuseum = false;
      // A fast embedded scene can announce ready before our module finishes loading.
      if (!readyMuseum) void sendMuseum({ type: 'getState' }, 1500).then(() => { readyMuseum = true; return applyTarget('museum'); }).catch(() => {});
    }
    const key = name === 'painting' ? `painting:${selected}` : name;
    void applyTarget(key).catch(error => previewStatus(error.message, true));
    if (view === name) previewStatus(name === 'gallery' && museumFailure ? museumFallbackMessage() : name === 'museum' && !readyMuseum ? 'Building the 3D museum…' : 'Preview ready. Changes apply here without reloading the studio.', name === 'gallery' && !!museumFailure);
    const doc = documentFor(frames[name]);
    if (doc && ['museum', 'gallery'].includes(name) && !linkedPreviewDocuments.has(doc)) {
      linkedPreviewDocuments.add(doc);
      doc.addEventListener('click', event => {
      const link = event.target.closest?.('a[href]'); if (!link || event.metaKey || event.ctrlKey || event.shiftKey || link.target === '_blank') return;
      const url = new URL(link.href, location.origin);
      if (url.origin !== location.origin) return;
      const path = url.searchParams.get('painting');
      if (path && items.some(item => item.path === path)) { event.preventDefault(); void selectPainting(path).catch(error => previewStatus(error.message, true)); }
      else if (url.pathname === '/gallery.html') { event.preventDefault(); void showView('gallery').catch(error => previewStatus(error.message, true)); }
      else if (['/', '/mueseum-mode/', '/mueseum-mode/index.html'].includes(url.pathname)) { event.preventDefault(); void showView('museum').catch(error => previewStatus(error.message, true)); }
      else if (url.pathname.startsWith('/visualizations/')) {
        let painting; try { painting = decodeURIComponent(url.pathname.slice('/visualizations/'.length)); } catch { return; }
        if (items.some(item => item.path === painting)) { event.preventDefault(); void selectPainting(painting).catch(error => previewStatus(error.message, true)); }
      }
      }, true);
    }
}
for (const name of ['museum','gallery','painting']) {
  $(`${name}View`).addEventListener('click', () => { void showView(name).catch(error => previewStatus(error.message, true)); });
  frames[name].addEventListener('load', () => handlePreviewLoad(name));
}
$('paintingSearch').addEventListener('input', renderCatalog);
$('commandForm').addEventListener('submit', event => { event.preventDefault(); if (enqueue($('commandInput').value)) $('commandInput').value = ''; });
$('commandInput').addEventListener('keydown', event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); $('commandForm').requestSubmit(); } });
$('commandMode').addEventListener('change', updateView);
$('voiceBtn').addEventListener('click', () => wantsVoice ? stopVoice() : startVoice());
function cancelWork() {
  ++draftGeneration; queue.cancel(); codeEditor.cancelPending(); forkView?.cancelPending();
  for (const reject of pendingForkKeeps) reject(Error('Keeping this fork was stopped. Its source is kept in the comparison.'));
  pendingForkKeeps.clear();
}
$('cancelQueue').addEventListener('click', () => { cancelWork(); previewStatus('Queued commands stopped. Completed changes are kept.'); });
for (const button of document.querySelectorAll('[data-command]')) button.addEventListener('click', () => enqueue(button.dataset.command, 'style'));
$('undoBtn').addEventListener('click', () => enqueue('undo', 'style'));
$('redoBtn').addEventListener('click', () => enqueue('redo', 'style'));
$('resetBtn').addEventListener('click', () => enqueue('reset this view', 'style'));
$('reloadBtn').addEventListener('click', () => enqueue('reload preview', 'style'));
$('saveDraft').addEventListener('click', () => { savePreferences(); for (const [painting,draft] of Object.entries(codeDrafts)) void saveCodeDraft(painting,draft); });
$('showOriginal').addEventListener('click', () => { ++draftGeneration; showingCode = false; updateView(); previewStatus('Original painting with your live styling. Its microphone is available when you enable it.'); });
$('showCodeDraft').addEventListener('click', () => { void showCodePreview(selected).catch(error => previewStatus(error.message, true)); });
function download(name, contents, type) {
  const url = URL.createObjectURL(new Blob([contents], { type })), link = document.createElement('a'); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}
codeEditor = createCodeEditor({
  getSource: editableSource, maxChars: MAX_DRAFT_CHARS,
  onOpen: () => { void showView('painting').catch(error => previewStatus(error.message, true)); },
  onApply: source => queue.add([{ text: `Apply source: ${source.painting.split('/').pop()}`, mode: 'source', source }]),
  onDownload: download, onMessage: previewStatus,
});
forkView = createForkView({
  getPainting: () => selected,
  getSource: painting => codeEditor.getBuffer(painting),
  getState: painting => styleFor(`painting:${painting}`),
  makeDocument: (html, painting, token) => sandboxDocument(html, painting, styleFor(`painting:${painting}`), token),
  onOpen: () => { void showView('painting').catch(error => previewStatus(error.message, true)); },
  onGenerate: forks => {
    if (!aiConfigured) throw Error('AI generation is not configured on this server. You can still edit and preview all five forks directly.');
    queue.add([{ text: `Generate 5 variations: ${forks.instruction}`, mode: 'forks', forks }]);
  },
  onKeep: ({ painting, html, fork }) => {
    return new Promise((resolve, reject) => {
      const fail = error => { pendingForkKeeps.delete(fail); reject(error); };
      pendingForkKeeps.add(fail);
      try {
        queue.add([{ text: `Keep variation ${fork}`, mode: 'source', source: { painting, html, adopt: true },
          onDone: () => { pendingForkKeeps.delete(fail); resolve(); }, onError: fail }]);
      } catch (error) { fail(error); }
    });
  },
  download, onMessage: previewStatus,
});
$('exportDraft').addEventListener('click', () => download('pensieve-voice-studio-draft.json', JSON.stringify({ version:2, createdAt:new Date().toISOString(), source:location.origin, selected, styles, codeDrafts }, null, 2), 'application/json'));
$('downloadHtml').addEventListener('click', () => {
  const draft = codeDrafts[selected]; if (!draft) return;
  download(selected.split('/').pop().replace(/\.html?$/i, '-edited.html'), draft.html, 'text/html');
});
addEventListener('pagehide', () => { stopVoice(); cancelWork(); for (const pending of pendingBridge.values()) { clearTimeout(pending.timer); pending.reject(Error('Studio closed.')); } pendingBridge.clear(); });

updateView(); updateHistory();
// An inline iframe failure can finish before this module's dependencies load.
// Observe retained status and replay the same load lifecycle now, as well as on
// future load events. Document hooks are idempotent if a load event was queued.
for (const name of ['museum','gallery','painting']) {
  const doc = documentFor(frames[name]);
  if (doc && (doc.readyState === 'complete' || doc.documentElement.dataset.museumStatus === 'unavailable')) handlePreviewLoad(name);
}
void loadCatalog();
fetch('/api/gallery-decorator/health', { cache:'no-store' }).then(async response => {
  if (!response.ok) throw Error(); const data = await response.json(); aiConfigured = !!data.configured;
  $('providerStatus').textContent = aiConfigured ? 'AI connected' : 'Local commands ready';
}).catch(() => { $('providerStatus').textContent = 'Local commands ready'; });
