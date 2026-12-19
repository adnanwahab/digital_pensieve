import { importCollectionFile, writeCollection } from './collection-files.js';

const CONNECTION_DB = 'pensieve-folder-connection-v1';
const RECORD_KEY = 'folder';
const FILE_PATTERN = /^pensieve-[a-zA-Z0-9._-]{1,100}\.jsonl$/;

function connectionStore(mode, action) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(CONNECTION_DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('connections');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction('connections', mode);
      const request = action(transaction.objectStore('connections'));
      let result;
      request.onsuccess = () => { result = request.result; };
      transaction.oncomplete = () => { db.close(); resolve(result); };
      transaction.onerror = () => { db.close(); reject(transaction.error); };
      transaction.onabort = () => { db.close(); reject(transaction.error || new Error('Folder connection could not be saved.')); };
    };
  });
}

/**
 * Each device owns one snapshot file. Pull all records, preserving conflicts,
 * then atomically replace only this device's file. A cloud folder provider can
 * transport these files between computers; this app never uploads them itself.
 */
export function createFolderSync(db, { deviceId, getBudget = () => 1e9, onStatus = () => {} }) {
  let folder = null;
  const supported = typeof window.showDirectoryPicker === 'function' && window === window.top;
  const ready = (async () => {
    if (!supported) { onStatus('Use import/export, or open this workspace in its own Chrome or Edge tab for folder sync.'); return; }
    try {
      folder = await connectionStore('readonly', store => store.get(RECORD_KEY));
      if (folder) {
        const permission = await folder.queryPermission({ mode: 'readwrite' });
        onStatus(permission === 'granted' ? 'Connected: ' + folder.name + ' · sync on request' : 'Reconnect ' + folder.name + ' to resume sync.');
      } else onStatus('Connect a folder you control.');
    } catch { onStatus('Connect a folder to synchronize this collection.'); }
  })();
  async function connect() {
    if (!supported) throw new Error('Folder sync needs this workspace in its own Chrome or Edge tab. JSON import/export works here.');
    const selection = window.showDirectoryPicker({ id: 'pensieve-collections', mode: 'readwrite' });
    const selected = await selection;
    // Invoke the picker during the gesture, then let restoration settle before
    // replacing its result. A slow restore must never overwrite a new choice.
    await ready;
    folder = selected;
    try {
      await connectionStore('readwrite', store => store.put(selected, RECORD_KEY));
      onStatus('Connected: ' + selected.name + ' · ready to sync');
    } catch {
      onStatus('Connected for this session: ' + selected.name);
    }
    return selected.name;
  }
  async function synchronize() {
    await ready;
    if (!folder) throw new Error('Choose Connect folder first. Use the same cloud-synced folder on your other devices.');
    if (await folder.queryPermission({ mode: 'readwrite' }) !== 'granted') {
      throw new Error('Folder access needs to be renewed. Click Connect folder.');
    }
    async function run() {
      const files = [];
      for await (const entry of folder.values()) {
        if (entry.kind === 'file' && FILE_PATTERN.test(entry.name)) files.push(entry);
        if (files.length > 200) throw new Error('This folder has more than 200 device snapshots. Choose a smaller collection folder.');
      }
      const totals = { inserted: 0, updated: 0, conflicts: 0, unchanged: 0, files: files.length, bytes: 0 };
      files.sort((a, b) => a.name.localeCompare(b.name));
      for (let index = 0; index < files.length; index++) {
        onStatus('Merging snapshot ' + (index + 1) + ' of ' + files.length + '…');
        const result = await importCollectionFile(db, await files[index].getFile(), { budgetBytes: getBudget() });
        for (const key of ['inserted', 'updated', 'conflicts', 'unchanged']) totals[key] += result[key];
      }
      onStatus('Writing this device’s snapshot…');
      const ownFile = await folder.getFileHandle('pensieve-' + deviceId + '.jsonl', { create: true });
      const saved = await writeCollection(db, ownFile, { deviceId });
      totals.bytes = saved.bytes;
      onStatus('Synced with ' + folder.name + ' at ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      return totals;
    }
    return navigator.locks
      ? navigator.locks.request('pensieve-folder-sync-v1', run)
      : run();
  }
  return { ready, supported, connect, synchronize, get connected() { return Boolean(folder); }, get name() { return folder?.name; } };
}
