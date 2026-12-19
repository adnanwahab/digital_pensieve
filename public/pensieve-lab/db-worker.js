import sqlite3InitModule from '../vendor/sqlite-wasm-3.54.1/sqlite3.mjs';
import { COLLECTION_FORMAT, SCHEMA_VERSION, MAX_DOCUMENT_BYTES, MAX_BATCH_BYTES, DOCUMENT_TYPES, validateId, validateDocuments, prepareDocument, classifyMerge } from './db-schema.js';

const SQLITE_APPLICATION_ID = 0x50454e53;
const FALLBACK_LIMIT = 128 * 1024 * 1024;
let sqlite3, mode, detail, pool, indexedDb, memoryDb, databaseName = 'pensieve-local-v1';
let lockName, initialization;

function failure(message, name = 'Error', code) {
  const error = new Error(message); error.name = name; if (code) error.code = code; return error;
}

function initSchema(db) {
  const version = Number(db.selectValue('PRAGMA user_version'));
  const appId = Number(db.selectValue('PRAGMA application_id'));
  if (version > SCHEMA_VERSION) throw failure('This collection was created by a newer application. Update the app before opening it.', 'VersionError');
  if (version && appId !== SQLITE_APPLICATION_ID) throw failure('This database is not a Pensieve collection. Your data has not been changed.', 'DataError');
  if (!version) {
    const tables = db.selectValue("SELECT count(*) FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'");
    if (tables) throw failure('An unrecognized database already exists. It has not been reset.', 'DataError');
    db.exec(`BEGIN;
      CREATE TABLE documents (
        id TEXT PRIMARY KEY NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('world','experiment','memory','setting')),
        title TEXT NOT NULL,
        revision INTEGER NOT NULL CHECK(revision > 0),
        updated_at TEXT NOT NULL,
        device_id TEXT NOT NULL,
        content_hash TEXT NOT NULL,
        document_json TEXT NOT NULL
      );
      CREATE INDEX documents_type_id ON documents(type,id);
      CREATE INDEX documents_type_recent ON documents(type,updated_at DESC,id DESC);
      PRAGMA application_id = ${SQLITE_APPLICATION_ID};
      PRAGMA user_version = ${SCHEMA_VERSION};
      COMMIT;`);
  }
  db.exec('PRAGMA temp_store=MEMORY; PRAGMA cache_size=-4096; PRAGMA busy_timeout=3000;');
}

function openIndexedDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(`${databaseName}-sqlite-fallback`, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('snapshots');
    request.onsuccess = () => {
      const result = request.result;
      result.onversionchange = () => result.close();
      resolve(result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(failure('Close older Pensieve tabs so the database can finish opening.', 'InvalidStateError'));
  });
}

function snapshotTransaction(writeBytes) {
  return new Promise((resolve, reject) => {
    let result;
    const transaction = indexedDb.transaction('snapshots', writeBytes ? 'readwrite' : 'readonly');
    const store = transaction.objectStore('snapshots');
    const request = writeBytes ? store.put(writeBytes, 'sqlite') : store.get('sqlite');
    request.onsuccess = () => { result = request.result; };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(transaction.error || request.error || failure('IndexedDB transaction was interrupted.'));
    transaction.onerror = () => { /* transaction.onabort owns rejection */ };
  });
}

function restoreSnapshot(bytes) {
  const db = new sqlite3.oo1.DB(':memory:', 'c');
  if (bytes !== undefined) {
    if (!(bytes instanceof Uint8Array) && !(bytes instanceof ArrayBuffer)) {
      db.close(); throw failure('Stored database snapshot is invalid. It has not been overwritten.', 'DataError');
    }
    const array = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (array.byteLength > FALLBACK_LIMIT) {
      db.close(); throw failure('This fallback database exceeds 128 MiB. Use OPFS for a larger collection.', 'QuotaExceededError');
    }
    if (!array.byteLength) { db.close(); throw failure('The stored database is empty or damaged. It has not been reset.', 'DataError'); }
    // Allocation uses SQLite's allocator, as required by FREEONCLOSE/RESIZEABLE.
    const pointer = sqlite3.capi.sqlite3_malloc(array.byteLength);
    if (!pointer) { db.close(); throw failure('Not enough memory to open the fallback database.', 'QuotaExceededError'); }
    sqlite3.wasm.heap8u().set(array, Number(pointer));
    const flags = sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE | sqlite3.capi.SQLITE_DESERIALIZE_RESIZEABLE;
    const rc = sqlite3.capi.sqlite3_deserialize(db.pointer, 'main', pointer, array.byteLength, array.byteLength, flags);
    if (rc) { db.close(); throw failure(`SQLite could not open the saved database (${rc}). Original storage is unchanged.`, 'DataError'); }
  }
  return db;
}

async function withLock(callback) {
  if (mode === 'memory') return callback();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    return await navigator.locks.request(lockName, { mode: 'exclusive', signal: controller.signal }, async () => {
      clearTimeout(timer);
      return callback();
    });
  } catch (error) {
    if (error.name === 'AbortError') throw failure('The collection is busy in another tab. Wait for that operation to finish and try again.', 'InvalidStateError', 'DATABASE_BUSY');
    throw error;
  } finally { clearTimeout(timer); }
}

async function withDatabase(callback, write = false) {
  return withLock(async () => {
    let db;
    try {
      if (mode === 'opfs') {
        if (!pool) {
          pool = await sqlite3.installOpfsSAHPoolVfs({
            name: `pensieve-${databaseName}`,
            directory: `/${databaseName}`,
            initialCapacity: 6,
            clearOnInit: false,
            preserveOnInitFailure: true,
          });
        } else await pool.unpauseVfs();
        db = new pool.OpfsSAHPoolDb('/collection.sqlite3', 'c');
      } else if (mode === 'indexeddb') {
        db = restoreSnapshot(await snapshotTransaction());
      } else {
        memoryDb ||= new sqlite3.oo1.DB(':memory:', 'c');
        db = memoryDb;
      }
      initSchema(db);
      const result = callback(db);
      if (result instanceof Promise) throw failure('Database callbacks must complete synchronously.');
      if (mode === 'indexeddb' && write) {
        const bytes = sqlite3.capi.sqlite3_js_db_export(db.pointer);
        if (bytes.byteLength > FALLBACK_LIMIT) throw failure('IndexedDB snapshot fallback is limited to 128 MiB. Use OPFS for a larger collection.', 'QuotaExceededError');
        // The successful IndexedDB transaction is the persistence commit.
        await snapshotTransaction(bytes);
      }
      return result;
    } finally {
      try { if (db && mode !== 'memory') db.close(); }
      finally {
        // Release every synchronous file handle before releasing the Web Lock.
        // This allows another tab's Worker to reacquire the SAME database.
        if (pool && !pool.isPaused()) pool.pauseVfs();
      }
    }
  });
}

async function initialize(options = {}) {
  if (options.databaseName !== undefined) {
    if (typeof options.databaseName !== 'string' || !/^[a-z0-9-]{1,60}$/.test(options.databaseName)) throw new TypeError('Invalid database name.');
    databaseName = options.databaseName;
  }
  const backend = options.backend || 'auto';
  if (!['auto', 'indexeddb', 'memory'].includes(backend)) throw new TypeError('Unknown storage backend.');
  lockName = `pensieve-sqlite:${databaseName}`;
  // The SAH-pool VFS does not require SharedArrayBuffer or COOP/COEP headers.
  globalThis.sqlite3ApiConfig = { disable: { vfs: { opfs: true, 'opfs-vfs': true, 'opfs-wl': true, kvvfs: true } } };
  sqlite3 = await sqlite3InitModule({ print: () => {}, printErr: (...args) => console.warn(...args) });
  const opfsSupported = !!(navigator.storage?.getDirectory && globalThis.FileSystemFileHandle?.prototype?.createSyncAccessHandle);
  if (backend === 'memory') {
    mode = 'memory'; detail = 'Temporary SQLite memory database. Closing this page loses this collection; export before leaving.';
  } else if (backend === 'auto' && opfsSupported) {
    mode = 'opfs'; detail = 'SQLite stored on this device through OPFS. Tabs coordinate access with Web Locks.';
  } else if (globalThis.indexedDB) {
    mode = 'indexeddb'; detail = 'OPFS is unavailable or explicitly disabled. SQLite snapshots are saved in IndexedDB (128 MiB fallback limit).';
  } else {
    mode = 'memory'; detail = 'Persistent storage is unavailable. This temporary SQLite collection is lost when the page closes; export before leaving.';
  }
  if (mode !== 'memory' && !navigator.locks?.request) {
    throw failure('This browser cannot coordinate safe database access between tabs. Open Pensieve in a browser with Web Locks support.', 'NotSupportedError');
  }
  if (mode === 'indexeddb') indexedDb = await openIndexedDb();
  // OPFS lock/corruption/quota failures are deliberately not caught into an
  // empty fallback database. Showing the original failure preserves identity.
  await withDatabase(() => null, true);
  return { mode, sqliteVersion: sqlite3.version.libVersion, detail };
}

function getDocument(db, id) {
  const json = db.selectValue('SELECT document_json FROM documents WHERE id=?', [id]);
  return json === undefined ? null : JSON.parse(json);
}

function saveDocument(db, doc) {
  const json = JSON.stringify(doc);
  if (new TextEncoder().encode(json).byteLength > MAX_DOCUMENT_BYTES) throw new RangeError('The saved document, including conflict metadata, exceeds 5 MiB. Split it into smaller records.');
  db.exec({
    sql: `INSERT INTO documents(id,type,title,revision,updated_at,device_id,content_hash,document_json)
      VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      type=excluded.type,title=excluded.title,revision=excluded.revision,
      updated_at=excluded.updated_at,device_id=excluded.device_id,
      content_hash=excluded.content_hash,document_json=excluded.document_json`,
    bind: [doc.id, doc.type, doc.title, doc.revision, doc.updatedAt, doc.deviceId, doc.contentHash, json],
  });
}

function selectDocuments(db, sql, bind) {
  let bytes = 0;
  const documents = [];
  db.exec({ sql, bind, rowMode: 'array', callback: row => {
    bytes += Number(row[1]);
    // Stop stepping instead of materializing hundreds of maximum-size rows.
    // The caller can continue with the last returned ID.
    if (bytes > MAX_BATCH_BYTES) return false;
    documents.push(JSON.parse(row[0]));
  } });
  return documents;
}

function databaseBytes(db) {
  return Number(db.selectValue('PRAGMA page_count')) * Number(db.selectValue('PRAGMA page_size'));
}

function validateBudget(bytes) {
  if (bytes === undefined) return;
  if (!Number.isSafeInteger(bytes) || bytes <= 0 || bytes > 5e9) throw new RangeError('Collection budget must be a positive byte count no larger than 5 GB.');
}

function mergeDocuments(db, documents, budgetBytes) {
  const result = { inserted: 0, updated: 0, conflicts: 0, unchanged: 0, total: 0 };
  const saved = [];
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const incoming of documents) {
      const existing = getDocument(db, incoming.id);
      const decision = classifyMerge(existing, incoming);
      if (decision.action === 'unchanged') { result.unchanged++; saved.push(existing); continue; }
      if (decision.action === 'conflict') {
        const conflict = getDocument(db, decision.doc.id);
        if (conflict) {
          if (conflict.contentHash !== decision.doc.contentHash || conflict.conflictOf !== decision.doc.conflictOf) throw failure('A conflict identifier collision was detected; no records were changed.', 'DataError');
          result.unchanged++; saved.push(conflict); continue;
        }
        result.conflicts++;
      } else if (decision.action === 'update') result.updated++;
      else result.inserted++;
      saveDocument(db, decision.doc);
      saved.push(decision.doc);
    }
    if ((result.inserted || result.updated || result.conflicts) && budgetBytes !== undefined && databaseBytes(db) > budgetBytes) {
      throw failure('This change exceeds your collection budget. Increase the budget or import a smaller collection.', 'QuotaExceededError', 'COLLECTION_BUDGET');
    }
    if (mode === 'indexeddb' && databaseBytes(db) > FALLBACK_LIMIT) {
      throw failure('IndexedDB snapshot fallback is limited to 128 MiB. Use OPFS for this collection.', 'QuotaExceededError', 'FALLBACK_LIMIT');
    }
    result.total = Number(db.selectValue('SELECT count(*) FROM documents'));
    db.exec('COMMIT');
    return { result, saved };
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* preserve original error */ }
    throw error;
  }
}

function pageArguments(payload = {}) {
  const limit = payload.limit ?? 100;
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new RangeError('Page size must be 1–500 records.');
  if (payload.type !== undefined && !DOCUMENT_TYPES.includes(payload.type)) throw new TypeError('Unknown document type.');
  if (payload.after !== undefined && payload.after !== '') validateId(payload.after);
  const order = payload.order ?? 'id';
  if (order !== 'id' && order !== 'recent') throw new TypeError('List order must be id or recent.');
  if (order === 'recent' && payload.after) throw new TypeError('Recent lists do not support an after cursor. Use id order for pagination.');
  return { limit, type: payload.type, after: payload.after || '', order };
}

async function dispatch(method, payload = {}) {
  if (method === 'init') {
    initialization ||= initialize(payload);
    return initialization;
  }
  if (!initialization) throw failure('Database is not initialized.');
  await initialization;
  if (method === 'put' || method === 'merge') {
    validateBudget(payload.budgetBytes);
    const inputs = validateDocuments(method === 'put' ? [payload.doc] : payload.documents);
    const documents = await Promise.all(inputs.map(prepareDocument));
    const merged = await withDatabase(db => mergeDocuments(db, documents, payload.budgetBytes), true);
    return method === 'put' ? merged.saved[0] : merged.result;
  }
  if (method === 'get') {
    const id = validateId(payload.id);
    return withDatabase(db => getDocument(db, id));
  }
  if (method === 'list') {
    const { type, limit, after, order } = pageArguments(payload);
    const sorting = order === 'recent' ? 'updated_at DESC,id DESC' : 'id';
    return withDatabase(db => selectDocuments(db,
      type ? `SELECT document_json,length(CAST(document_json AS BLOB)) FROM documents WHERE type=? AND id>? ORDER BY ${sorting} LIMIT ?`
        : `SELECT document_json,length(CAST(document_json AS BLOB)) FROM documents WHERE id>? ORDER BY ${sorting} LIMIT ?`,
      type ? [type, after, limit] : [after, limit],
    ));
  }
  if (method === 'searchMemories') {
    const { limit, after } = pageArguments(payload);
    if (typeof payload.query !== 'string' || payload.query.length > 1000) throw new TypeError('Search text must be at most 1,000 characters.');
    const pattern = '%' + payload.query.replace(/[\\%_]/g, character => '\\' + character) + '%';
    return withDatabase(db => selectDocuments(db,
      "SELECT document_json,length(CAST(document_json AS BLOB)) FROM documents WHERE type='memory' AND id>? AND (title LIKE ? ESCAPE '\\' OR document_json LIKE ? ESCAPE '\\') ORDER BY id LIMIT ?",
      [after, pattern, pattern, limit],
    ));
  }
  if (method === 'stats') {
    return withDatabase(db => ({
      bytes: databaseBytes(db), records: Number(db.selectValue('SELECT count(*) FROM documents')),
      mode, sqliteVersion: sqlite3.version.libVersion,
      maxBytes: mode === 'indexeddb' ? FALLBACK_LIMIT : null,
    }));
  }
  if (method === 'exportAll') {
    return withDatabase(db => {
      const size = Number(db.selectValue('SELECT coalesce(sum(length(CAST(document_json AS BLOB))),0) FROM documents'));
      if (size > MAX_BATCH_BYTES) throw failure('Use paginated streaming export for collections larger than 128 MiB.', 'QuotaExceededError');
      return { format: COLLECTION_FORMAT, version: SCHEMA_VERSION, documents: db.selectValues('SELECT document_json FROM documents ORDER BY id').map(JSON.parse) };
    });
  }
  throw new TypeError(`Unknown database operation: ${method}`);
}

// A Worker has its own FIFO in addition to the cross-tab Web Lock.
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  if (!data || !Number.isSafeInteger(data.id) || typeof data.method !== 'string') return;
  const job = queue.then(() => dispatch(data.method, data.payload));
  queue = job.catch(() => {});
  job.then(result => self.postMessage({ id: data.id, result }), error => self.postMessage({
    id: data.id,
    error: { name: error.name || 'Error', message: error.message || String(error), code: error.code },
  }));
};
