import { createDatabase } from './db-client.js';
import { createView } from './view.js';
import { parseCommand, HELP_TEXT } from './commands.js';
import { runSimulation, ENGINE_VERSION } from './simulation.js';
import { isSimulationResult as isSimulation } from './result-schema.js';
import { createFolderSync } from './folder-sync.js';
import { exportCollection, exportDocument, importCollectionFile } from './collection-files.js';

const $ = selector => document.querySelector(selector);
const safeRead = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } };
const safeWrite = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
const deviceId = safeRead('pensieve-lab-device', crypto.randomUUID());
safeWrite('pensieve-lab-device', deviceId);
let budgetBytes = Number(safeRead('pensieve-lab-budget', '1000000000'));
if (![1e9, 2e9, 5e9].includes(budgetBytes)) budgetBytes = 1e9;
let currentExperiment = null, busy = false, initialized = false, recognition = null, listening = false;
let pendingCollectionRefresh = false, refreshingCollection = false;
let commandHistory;
try { commandHistory = JSON.parse(safeRead('pensieve-lab-history', '[]')); } catch { commandHistory = []; }
if (!Array.isArray(commandHistory)) commandHistory = [];
commandHistory = commandHistory.filter(value => typeof value === 'string' && value.length <= 4096).slice(-50);
let historyPosition = commandHistory.length;
const view = createView({ onCommand: command => execute(command), onYearChange: () => {} });
const db = createDatabase();
const sync = createFolderSync(db, { deviceId, getBudget: () => budgetBytes, onStatus: message => view.setSync(message) });
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('pensieve-lab-collection-v1') : null;
sync.ready.then(() => { $('#sync-now-btn').disabled = !sync.connected; });
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!SpeechRecognition) view.setVoice('unavailable');
$('#budget-select').value = String(budgetBytes);

function record(type, id, title, data, updatedAt = new Date().toISOString()) {
  return { id, type, title, data, updatedAt, revision: 1, deviceId };
}
function showExperiment(doc) {
  if (!doc || doc.type !== 'experiment' || !isSimulation(doc.data)) {
    throw new Error('This record is not a supported simulation. You can still export its original data.');
  }
  currentExperiment = doc;
  safeWrite('pensieve-lab-active-experiment', doc.id);
  view.renderSimulation({ ...doc.data, id: doc.id, title: doc.title, createdAt: doc.updatedAt });
  $('#seed-input').value = String(doc.data.seed);
  $('#runs-input').value = String(doc.data.runs);
  const engine = $('#engine-status');
  if (engine) engine.textContent = 'Wasm ' + doc.data.engineVersion;
}
async function storageStatus() {
  const stats = await db.request('stats');
  const [estimate, persistent] = await Promise.all([
    navigator.storage?.estimate?.().catch(() => ({})) || {},
    navigator.storage?.persisted?.().catch(() => false) || false,
  ]);
  view.setStorage({ ...stats, usage: estimate.usage, quota: estimate.quota, persistent, budget: budgetBytes });
  return { ...stats, usage: estimate.usage, quota: estimate.quota, persistent, budget: budgetBytes };
}
async function refreshViews() {
  const [worlds, memories, experiments] = await Promise.all([
    db.request('list', { type: 'world', limit: 50 }),
    db.request('list', { type: 'memory', limit: 50, order: 'recent' }),
    db.request('list', { type: 'experiment', limit: 50, order: 'recent' }),
  ]);
  view.renderWorlds(worlds);
  view.renderMemories(memories);
  view.renderExperiments(experiments);
  if (currentExperiment) {
    const latest = await db.request('get', { id: currentExperiment.id });
    if (latest && latest.contentHash !== currentExperiment.contentHash) {
      if (isSimulation(latest.data)) showExperiment(latest);
      else {
        currentExperiment = null;
        $('#engine-status').textContent = 'Saved result unsupported';
        view.log('The open experiment changed to an unsupported result format. Its last preview remains visible; open another experiment to compare. The original record can still be exported.', 'warn');
      }
    }
  }
  await storageStatus();
  return { worlds, memories, experiments };
}
async function flushCollectionRefresh() {
  if (!initialized || busy || refreshingCollection || !pendingCollectionRefresh) return;
  refreshingCollection = true;
  try {
    while (pendingCollectionRefresh && !busy) {
      pendingCollectionRefresh = false;
      await refreshViews();
      view.setStatus('Collection updated in another tab');
    }
  } catch (error) { view.log(error.message, 'error'); }
  finally { refreshingCollection = false; }
}
async function changed() {
  await refreshViews();
  channel?.postMessage({ type: 'changed' });
}
async function findExperiment(id) {
  const exact = await db.request('get', { id });
  if (exact) return exact;
  const matches = await db.request('list', { type: 'experiment', limit: 500, order: 'recent' });
  return matches.find(doc => doc.id.startsWith(id + '-')) || null;
}
function describeMerge(result) {
  return result.inserted + ' added · ' + result.updated + ' updated · '
    + result.conflicts + ' conflicting versions preserved · ' + result.unchanged + ' already present';
}

async function handle(action) {
  switch (action.type) {
    case 'help':
      view.log(HELP_TEXT);
      break;
    case 'worlds': {
      const worlds = await db.request('list', { type: 'world' });
      view.renderWorlds(worlds);
      view.log(worlds.map(world => world.id + '  —  ' + world.title + '\n  ' + (world.data?.description || '')).join('\n'));
      break;
    }
    case 'simulate': {
      view.setStatus('Simulating ' + action.runs + ' matched futures…');
      const output = await runSimulation(action);
      const baseId = 'experiment-' + output.seed;
      const previous = await db.request('get', { id: baseId });
      const id = previous ? baseId + '-' + Date.now().toString(36) + '-' + crypto.randomUUID().slice(0, 6) : baseId;
      const doc = await db.request('put', { doc: record('experiment', id,
        output.runs + ' futures · seed ' + output.seed, output), budgetBytes });
      showExperiment(doc);
      await changed();
      view.log('Saved ' + doc.id + '\n' + output.runs + ' matched futures · ' + output.years + ' years · actual WebAssembly engine\n'
        + 'Baseline ' + output.worlds[0].metrics.resilience.toFixed(2) + ' → flood policy '
        + output.worlds[1].metrics.resilience.toFixed(2) + ' resilience points.\n'
        + 'Synthetic model: the assumed protection effect is visible in Model assumptions.', 'success');
      break;
    }
    case 'compare': {
      if (!currentExperiment) throw new Error('Run a simulation or open an experiment first.');
      showExperiment(currentExperiment);
      const { comparison, worlds, runs, seed } = currentExperiment.data;
      view.log('Comparing baseline and flood-policy · seed ' + seed + ' · ' + runs + ' paired futures\n'
        + 'Resilience: ' + worlds[0].metrics.resilience.toFixed(2) + ' → ' + worlds[1].metrics.resilience.toFixed(2)
        + '\nModeled damage avoided: ' + comparison.damageAvoided.toFixed(2)
        + ' · extra investment: ' + comparison.additionalCost.toFixed(2)
        + '\nImproved futures: ' + comparison.improvedShare.toFixed(1) + '% · synthetic assumptions, not a forecast.', 'success');
      break;
    }
    case 'search': {
      const records = await db.request('searchMemories', { query: action.query, limit: 50 });
      view.renderMemories(records);
      view.log(records.length ? records.map(doc => doc.title + '\n  ' + String(doc.data?.text || '').slice(0, 600)).join('\n\n')
        : 'No memories match “' + action.query + '”. Try “remember …” to add one.');
      break;
    }
    case 'remember': {
      const text = action.text.trim();
      if (!text || text.length > 4000) throw new Error('A memory must contain 1–4,000 characters.');
      const doc = await db.request('put', { doc: record('memory', 'memory-' + crypto.randomUUID(),
        text.slice(0, 80), { text, tags: [] }), budgetBytes });
      $('#memory-input').value = '';
      await changed();
      view.log('Memory saved locally: ' + doc.id, 'success');
      break;
    }
    case 'open': {
      const doc = await findExperiment(action.id);
      if (!doc) throw new Error('No experiment named ' + action.id + '. Run “pensieve simulate --seed 42 --runs 100”.');
      showExperiment(doc);
      view.log('Opened ' + doc.id + ' · saved results, no new simulation.', 'success');
      break;
    }
    case 'export': {
      if (action.id === 'collection') {
        const result = await exportCollection(db, { deviceId });
        view.log((result.method === 'download' ? 'Download started' : 'Collection exported')
          + ' · ' + formatBytes(result.bytes) + ' · streaming JSONL records', 'success');
      } else {
        const doc = await findExperiment(action.id);
        if (!doc) throw new Error('No record named ' + action.id + '.');
        exportDocument(doc);
        view.log('Download started: ' + doc.id + '.json', 'success');
      }
      break;
    }
    case 'import':
      if (!navigator.userActivation || navigator.userActivation.isActive) $('#import-input').click();
      else throw new Error('Click Import to choose a collection file.');
      break;
    case 'sync-connect': {
      const folder = await sync.connect();
      $('#sync-now-btn').disabled = false;
      view.log('Connected folder: ' + folder + '. Click Sync now to merge and save snapshots.\n'
        + 'For another computer, choose the same folder through your own cloud-folder provider.');
      break;
    }
    case 'sync': {
      const result = await sync.synchronize();
      await changed();
      view.log('Folder synchronization complete.\n' + describeMerge(result), 'success');
      break;
    }
    case 'storage': {
      const status = await storageStatus();
      view.log('SQLite ' + status.sqliteVersion + ' · ' + status.mode.toUpperCase()
        + '\nCollection: ' + formatBytes(status.bytes) + ' / ' + formatBytes(budgetBytes) + ' budget'
        + '\nBrowser-reported usage: ' + formatBytes(status.usage)
        + '\nBrowser-reported quota: ' + formatBytes(status.quota)
        + '\nPersistence: ' + (status.persistent ? 'granted' : 'best-effort')
        + '\nQuota is an estimate, not reserved or guaranteed free disk space. Chromium may report usage + 10 GiB.');
      break;
    }
    case 'persist': {
      if (!navigator.storage?.persist) throw new Error('Persistent storage requests are unavailable in this browser.');
      const granted = await navigator.storage.persist();
      await storageStatus();
      view.log(granted ? 'Persistent storage granted. Export or sync still protects against manual deletion and device loss.'
        : 'The browser kept best-effort storage. Your data is saved; keep an export or folder copy.', granted ? 'success' : 'info');
      break;
    }
    case 'offline': {
      if (!('serviceWorker' in navigator)) throw new Error('This browser does not support offline workspace caching.');
      view.setStatus('Saving workspace assets for offline use…');
      const registration = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      const worker = registration.installing || registration.waiting;
      if (worker) await new Promise((resolve, reject) => {
        const timer = setTimeout(() => { cleanup(); reject(new Error('Offline setup timed out. Check your connection and retry.')); }, 45000);
        function cleanup() { clearTimeout(timer); worker.removeEventListener('statechange', update); }
        function update() {
          if (worker.state === 'activated') { cleanup(); resolve(); }
          else if (worker.state === 'redundant') { cleanup(); reject(new Error('Offline asset download failed. Retry while online.')); }
        }
        worker.addEventListener('statechange', update);
        update();
      });
      await storageStatus();
      $('#offline-btn').textContent = 'Available offline';
      view.log('Workspace cached for offline use, including SQLite and the Wasm engine. Folder sync and browser speech may need connectivity.', 'success');
      break;
    }
    case 'clear':
      $('#terminal-log').replaceChildren();
      break;
    default: throw new Error('Unknown command. Type “pensieve help”.');
  }
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return 'not reported';
  if (bytes >= 1e9) return (bytes / 1e9).toFixed(2) + ' GB';
  if (bytes >= 1e6) return (bytes / 1e6).toFixed(2) + ' MB';
  if (bytes >= 1000) return (bytes / 1000).toFixed(1) + ' KB';
  return bytes + ' B';
}
async function execute(input, { source = 'terminal', startup = false, operation } = {}) {
  if (busy) { view.log('A command is still running. Try again when it finishes.', 'info'); return { ok: false, busy: true }; }
  if (!initialized && !startup) { view.log('The local database is starting. Please wait a moment.'); return { ok: false }; }
  let action;
  try {
    action = operation || parseCommand(input, { seed: Number($('#seed-input').value), runs: Number($('#runs-input').value), years: 10 });
  } catch (error) { view.log(error.message, 'error'); return { ok: false, error: error.message }; }
  view.log((source === 'voice' ? 'voice › ' : '$ ') + input, 'command');
  if (!startup) {
    commandHistory = [...commandHistory.filter(command => command !== input), input].slice(-50);
    historyPosition = commandHistory.length;
    safeWrite('pensieve-lab-history', JSON.stringify(commandHistory));
  }
  busy = true;
  view.setBusy(true);
  try {
    await handle(action);
    view.setStatus(db.mode === 'memory' ? 'Session only — export before closing' : 'Ready · saved on this device');
    return { ok: true, action: action.type };
  } catch (error) {
    if (error.name === 'AbortError') view.log('Canceled. Existing collection data was kept.');
    else view.log(error.message || String(error), 'error');
    view.setStatus(error.name === 'AbortError' ? 'Ready' : 'Command needs attention');
    if (['sync', 'simulate', 'remember'].includes(action.type)) await refreshViews().catch(() => {});
    return { ok: false, error: error.message };
  } finally {
    busy = false;
    view.setBusy(false);
    flushCollectionRefresh();
  }
}

function toggleVoice() {
  if (!SpeechRecognition) {
    view.log('Speech recognition is unavailable in this browser. Use the command line or buttons.', 'error');
    return;
  }
  if (listening) { recognition?.stop(); return; }
  recognition = new SpeechRecognition();
  recognition.lang = 'en-US';
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.onstart = () => {
    listening = true; view.setVoice('listening');
    view.log('Listening for one command…', 'info');
  };
  recognition.onresult = event => {
    const transcript = event.results[0]?.[0]?.transcript?.trim();
    if (transcript) {
      $('#command-input').value = transcript;
      execute(transcript, { source: 'voice' });
    }
  };
  recognition.onerror = event => {
    const permission = ['not-allowed', 'service-not-allowed'].includes(event.error);
    view.log(permission
      ? 'Microphone access was blocked. Open this workspace in its own tab, allow Microphone in the address-bar site controls, then click Speak. Typing and buttons still work.'
      : 'Speech could not finish (' + event.error + '). Try again or type your command.', 'error');
    view.setVoice('error');
  };
  recognition.onend = () => { listening = false; view.setVoice('idle'); };
  try { recognition.start(); } catch (error) { view.log(error.message, 'error'); view.setVoice('error'); }
}

$('#command-form').addEventListener('submit', event => {
  event.preventDefault();
  const input = $('#command-input').value.trim();
  if (input) { $('#command-input').value = ''; execute(input); }
});
$('#command-input').addEventListener('keydown', event => {
  if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  historyPosition = Math.max(0, Math.min(commandHistory.length, historyPosition + (event.key === 'ArrowUp' ? -1 : 1)));
  event.target.value = commandHistory[historyPosition] || '';
});
document.querySelectorAll('[data-command]').forEach(button => button.addEventListener('click', () => execute(button.dataset.command)));
const bind = (id, command) => $(id)?.addEventListener('click', () => execute(typeof command === 'function' ? command() : command));
bind('#run-btn', () => 'pensieve simulate --seed ' + $('#seed-input').value + ' --runs ' + $('#runs-input').value);
bind('#export-btn', 'pensieve export collection');
bind('#import-btn', 'pensieve import');
bind('#sync-connect-btn', 'connect folder');
bind('#sync-now-btn', 'pensieve sync');
bind('#persist-btn', 'pensieve persist');
bind('#offline-btn', 'pensieve offline');
$('#memory-save-btn').addEventListener('click', () => {
  const text = $('#memory-input').value.trim();
  execute('pensieve remember ' + JSON.stringify(text), { source: 'controls', operation: { type: 'remember', text } });
});
$('#voice-btn').addEventListener('click', toggleVoice);
$('#budget-select').addEventListener('change', async event => {
  const candidate = Number(event.target.value);
  if (![1e9, 2e9, 5e9].includes(candidate)) return;
  budgetBytes = candidate;
  safeWrite('pensieve-lab-budget', String(candidate));
  await storageStatus().catch(() => {});
  view.log('Collection budget: ' + formatBytes(candidate) + '. This is a cap, not a download or disk reservation.');
});
$('#import-input').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  if (busy || !initialized) { view.log('Wait for the current operation, then choose the file again.'); return; }
  busy = true; view.setBusy(true); view.setStatus('Validating ' + file.name + '…');
  try {
    const result = await importCollectionFile(db, file, {
      budgetBytes, onProgress: progress => view.setStatus('Importing ' + progress.processed + ' / ' + progress.total + ' records…'),
    });
    await changed();
    view.log('Imported ' + file.name + '\n' + describeMerge(result), 'success');
    view.setStatus('Ready · import saved locally');
  } catch (error) {
    view.log('Import stopped: ' + error.message, 'error');
    view.setStatus('Import needs attention');
    await refreshViews().catch(() => {});
  } finally { busy = false; view.setBusy(false); flushCollectionRefresh(); }
});
if (channel) channel.onmessage = () => {
  pendingCollectionRefresh = true;
  flushCollectionRefresh();
};
window.addEventListener('pagehide', () => { recognition?.abort(); });

async function initialize() {
  view.setBusy(true);
  view.setStatus('Opening your local SQLite collection…');
  try {
    const status = await db.ready;
    view.log('PENSIEVE / LOCAL WORKBENCH\nSQLite ' + status.sqliteVersion + ' · ' + status.mode.toUpperCase()
      + ' · Wasm simulation ' + ENGINE_VERSION + '\n' + status.detail);
    const initial = [
      record('world', 'baseline', 'Baseline', { description: 'Current protection, with no additional flood investment.', policy: 'baseline' }),
      record('world', 'flood-policy', 'Flood policy', { description: 'Assumed 60% lower storm losses, with upfront and annual costs.', policy: 'flood-policy' }),
      record('memory', 'memory-gravity', 'A thought about gravity', { text: 'What if gravity were gentler in a future physics exhibit? Keep the same seed when comparing worlds so that one changed assumption is easier to understand.', tags: ['gravity', 'simulation'] }),
      record('memory', 'memory-paired-futures', 'Give both futures the same weather', { text: 'Matched futures use the same random weather. The flood-policy benefit is an explicit model assumption, not an observed fact about a real city.', tags: ['futures', 'flood'] }),
      record('memory', 'memory-local-collection', 'This collection belongs on your device', { text: 'Experiments and memories are stored locally. Export a copy, or connect a folder you already synchronize between your computers.', tags: ['storage'] }),
    ];
    for (const doc of initial) if (!await db.request('get', { id: doc.id })) await db.request('put', { doc, budgetBytes });
    const lists = await refreshViews();
    const activeId = safeRead('pensieve-lab-active-experiment', '');
    const active = activeId ? await db.request('get', { id: activeId }) : null;
    const previous = (active && isSimulation(active.data) ? active : null)
      || lists.experiments.find(doc => isSimulation(doc.data));
    initialized = true;
    view.setBusy(false);
    if (previous) {
      showExperiment(previous);
      view.setStatus(status.mode === 'memory' ? 'Session only — export before closing' : 'Ready · saved collection restored');
      view.log('Restored ' + previous.id + '. Type “pensieve help” for commands.', 'success');
    } else {
      view.log('Preparing the first example: 100 paired futures with seed 42.');
      await execute('pensieve simulate --seed 42 --runs 100', { startup: true });
    }
    window.__pensieve.ready = true;
    flushCollectionRefresh();
  } catch (error) {
    view.log('Could not open the collection: ' + error.message + '\nExisting data has not been reset. Try reopening this page in its own tab.', 'error');
    view.setStatus('Storage could not open');
    view.setBusy(false);
    window.__pensieve.error = error.message;
  }
}

window.__pensieve = {
  ready: false, execute, database: db, sync,
  get currentExperiment() { return currentExperiment; },
  get busy() { return busy; },
  get budgetBytes() { return budgetBytes; },
};
initialize();
