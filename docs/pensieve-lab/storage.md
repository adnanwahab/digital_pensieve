# Pensieve local collection storage

## Persistence and browser behavior

The workbench loads the official SQLite 3.54.1 WebAssembly runtime from local
assets in `public/vendor/sqlite-wasm-3.54.1/`. SQL executes in a dedicated Worker,
so queries and database bookkeeping do not run on the interface thread.

In a secure context with the necessary APIs, SQLite writes directly to OPFS
using `opfs-sahpool`. The default directory is `/pensieve-local-v1` and its
logical database is `/collection.sqlite3`. This VFS avoids SharedArrayBuffer
and does not require COOP/COEP headers that could interfere with the museum's
embedded experiences.

Every operation acquires the same origin-scoped Web Lock, opens the database,
completes its work, closes it, and pauses the SAH pool to release synchronous
file handles. A subsequent operation resumes its pool while holding that lock.
This lets multiple tabs use one collection instead of creating private copies.
The lock wait has a 20-second timeout with a recoverable busy error. Workers also
serialize their own message queues.

When OPFS APIs are unavailable, SQLite runs in memory with a persistent
IndexedDB snapshot. Each operation reads the latest snapshot under the same
cross-tab lock; each write waits for the IndexedDB transaction to commit before
reporting success. This fallback has a **128 MiB database limit**, because it
serializes the whole database and is unsuitable for gigabyte collections.
The interface receives `mode: 'indexeddb'` and explanatory text. If neither
persistent API exists, the explicitly labeled `memory` mode loses data when
the page closes. The test API can also select `backend: 'indexeddb'` or
`backend: 'memory'` explicitly.

An OPFS lock, quota, initialization, or corruption error does **not** silently
switch to an empty fallback. Initialization passes `preserveOnInitFailure: true`
and never resets an unrecognized database. Persistent modes require Web Locks;
without them opening fails clearly rather than risking concurrent lost writes.

## Storage budgets and large collections

The interface's 1, 2, and 5 GB choices are decimal byte budgets, not preallocated
disk space or guaranteed browser quotas. The browser's origin quota, available
device space, and storage eviction policy still apply. Database bytes are
reported as SQLite `page_count * page_size`; browser storage estimates also
include origin-level caches and other content. Export remains necessary for a
portable backup even when a browser grants persistent storage.

Every mutating request accepts `budgetBytes`. After applying a batch and before
committing, the Worker checks the actual SQLite page count and rolls back the
entire batch if it exceeds the selected budget. An unchanged duplicate import
is allowed even when the existing collection is above a newly lowered budget.
Values must be positive safe integers no larger than 5,000,000,000 bytes.

Collection listing uses indexed cursor pagination; there is no unbounded
default list. The UI can stream JSONL exports or folder synchronization in
batches without loading a multi-gigabyte collection into one JavaScript array.
Each document is limited to 5 MiB, each merge to 500 documents and 128 MiB.
Read pages also stop at 128 MiB; continue from the last returned ID even when
a page contains fewer than the requested number of records. The root
application uses smaller batches of 25. `exportAll` exists for small
collections and tests only and refuses content over 128 MiB.

These limits establish bounded operations; they do not constitute a measured
5 GB performance guarantee. Large devices and real access patterns need
benchmarking before increasing practical recommendations. Substring memory
search scans matching memory rows; a future indexed search migration may be
appropriate for larger text collections.

## Portable record schema and merges

`db-schema.js` exports synchronous `validateDocument` and `validateDocuments`
functions for prevalidating import files, plus asynchronous `prepareDocument`
for trusted SHA-256 content hashing. Schema version is integer `1` and the
SQLite application ID is `0x50454e53` (`PENS`). A newer schema is rejected instead
of modified. The database contains one `documents` table and indexes for type,
ID, and recent-date access. User values are always bound SQL parameters.

```js
{
  id: 'memory-123',
  type: 'memory', // world | experiment | memory | setting
  title: 'A thought about gravity',
  updatedAt: '2026-12-07T10:00:00.000Z',
  revision: 1,
  deviceId: 'device-123',
  data: { text: 'The record payload is finite JSON.' },
  contentHash: '...64 lowercase SHA-256 hex characters...', // generated
  baseHash: '...optional content hash of the version deliberately edited...',
  conflictOf: '...optional ID of the original record...'
}
```

Validation bounds IDs, timestamps, titles, device IDs, nesting, arrays, document
bytes, and batch bytes. It permits only plain objects and finite JSON values,
rejects prototype-sensitive object keys, and copies accepted input. It does
not evaluate imported content. Imported content hashes are recomputed from
canonical JSON of `{type, title, data}`; key order and wall-clock metadata do
not create artificial content differences.

Merges run in one SQLite transaction per batch:

1. An absent ID is inserted.
2. Identical content is an unchanged duplicate.
3. An edit updates an existing ID only when `baseHash` equals the current
   content hash and the revision increases.
4. Otherwise the incoming content is preserved under a deterministic conflict
   ID with `conflictOf`. Reimporting that version is idempotent. Identifier
   collisions produce an error and roll back rather than overwrite content.

Timestamps and higher revisions alone never authorize overwriting a divergent
version. A local settings editor should send the current hash as `baseHash`
and increment its revision. The application excludes settings from folder sync;
most world, simulation, and memory records are created with fresh IDs.

## Client API

```js
import { createDatabase } from './db-client.js';
const db = createDatabase();
const { mode, sqliteVersion, detail } = await db.ready;
await db.request('put', { doc, budgetBytes: 1_000_000_000 });
const first = await db.request('list', { type: 'memory', limit: 25 });
const next = await db.request('list', {
  type: 'memory', limit: 25, after: first.at(-1).id,
});
db.close();
```

| Method | Payload | Result |
| --- | --- | --- |
| `list` | Optional `type`, `limit` (1–500, default 100), `after` ID | Documents sorted by ascending ID; last ID is the next cursor |
| `list` | Optional `type`, `limit`, `order: 'recent'` | Documents sorted by `updatedAt DESC, id DESC`; no `after` cursor |
| `get` | `{id}` | Document or `null` |
| `put` | `{doc, budgetBytes?}` | Saved document, including a conflict ID when applicable |
| `merge` | `{documents, budgetBytes?}` | `{inserted, updated, conflicts, unchanged, total}` |
| `searchMemories` | `{query, limit?, after?}` | Paginated literal substring matches; SQL wildcards are escaped |
| `stats` | None | `{bytes, records, mode, sqliteVersion, maxBytes}` |
| `exportAll` | None | `{format: 'pensieve-collection', version: 1, documents}`; small-collection limit applies |

The client also exposes `mode`, `status`, and `close()`. Errors retain their
name and optional code through the Worker bridge. A budget error uses
`QuotaExceededError` / `COLLECTION_BUDGET`; an expired lock wait uses
`InvalidStateError` / `DATABASE_BUSY`.

## Validation

Run pure schema/hash/merge checks with:

```sh
node --test test/pensieve-storage.test.mjs
```

The separate real-browser test starts a temporary local asset server and uses
an isolated Chromium context. Install Playwright and its Chromium browser,
then run:

```sh
node scripts/test-pensieve-storage.mjs
```

Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an existing Chromium executable.
The test covers OPFS reload persistence, cross-tab writes, cursor pagination,
literal and injection-shaped search text, conflicts, deliberate parent edits,
atomic budget rollback, IndexedDB snapshot reload and concurrent writes, and
explicit temporary memory mode. No COOP/COEP headers are added by the test server.

Primary reference: [SQLite Wasm persistent storage](https://sqlite.org/wasm/doc/trunk/persistence.md).
