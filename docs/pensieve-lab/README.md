# Pensieve Terminal

[Open the workspace](https://digital-pensieve.fly.dev/pensieve-lab/) ·
[Open its museum painting](https://digital-pensieve.fly.dev/mueseum-mode/?painting=pensieve-terminal.html)

A local workspace combines a command interface, browser speech recognition,
graphical controls, a real WebAssembly simulation, and SQLite persisted through
OPFS. It starts with two example worlds, three memories, and a reproducible
100-future experiment using seed 42.

## Use it

~~~text
pensieve worlds list
pensieve simulate --seed 42 --runs 100
pensieve compare baseline flood-policy
pensieve memories search "gravity"
pensieve remember "Try a gentler-gravity world next"
pensieve open experiment-42
pensieve export experiment-42
pensieve export collection
pensieve import
pensieve sync connect
pensieve sync
pensieve storage
pensieve persist
pensieve offline
~~~

The prefix is optional. The parser also recognizes phrases including “run
100 futures”, “compare those two futures”, and “search memories for gravity”.
Commands, control clicks, and speech use the same application operations.
The terminal accepts Pensieve commands, not arbitrary shell code.

Use the seed and future-count controls to run another experiment. Select a
scenario or move the year slider to inspect the river district. The comparison
chart shows the mean and the middle 80% of modeled outcomes. Saved experiment
titles reopen results without recomputing; the adjacent export button downloads
one experiment.

Click **Speak a command** to start one recognition session. Supported browsers
may send audio to their speech provider; this is stated before activation.
There is no automatic listening and no application API key. Recognition
support, microphone permissions, and the provider’s connectivity vary. The
command input and buttons remain available. If the museum’s frame blocks a
permission or picker, use **Open in own tab**.

## What the simulation means

This is an explicitly synthetic model for exercising the workbench, not a
forecast or a calibrated flood-policy tool. All assumptions appear in the UI
and in each exported experiment:

- Baseline and policy worlds receive identical seeded weather and recovery draws.
- Protection reduces modeled storm losses by an assumed 60%.
- Protection costs six synthetic investment units initially and 0.7 annually.
- Resilience starts between 72 and 84, recovers by 1.5–4.5 points each year, and
  falls with losses and policy costs.
- Integer hundredths and a 32-bit seeded generator make runs reproducible.

The numeric model lives in simulation.wat, compiled to the checked-in
simulation.wasm. A dedicated Worker instantiates Wasm and runs it.
JavaScript validates inputs and aggregates its outputs into chart statistics.

Supported inputs are 1–1,000 futures, 1–30 years, and a uint32 seed. The default
is 100 futures over ten years. Experiments retain their engine version,
parameters, samples, summaries, and assumptions. Imported result structure is
validated before displaying it; a structural check does not establish that an
imported result was produced by this engine.

## Local collections and storage

The **1 GB, 2 GB, and 5 GB** options are collection budgets, measured in decimal
bytes. They do not allocate disk space or guarantee that the browser can supply
that space. SQLite’s page count is checked inside every write transaction;
a batch exceeding the selected budget rolls back.

The panel shows actual SQLite bytes, the selected budget, the browser’s
origin-level quota estimate, and persistent-storage status. Browser estimates
can include other museum data and caches, and they are not a promise of free
disk capacity. **Keep local data** asks the browser for persistence; it does
not protect against manually clearing site data or losing a device.

The preferred backend is SQLite’s OPFS SAH pool in a Worker. Web Locks
coordinate tabs, and each operation releases its synchronous file handles.
No global cross-origin isolation headers are needed. If OPFS APIs are absent,
the clearly identified IndexedDB snapshot fallback is limited to 128 MiB.
A final session-only mode is explicitly temporary. An error opening an
existing OPFS collection never silently resets it or replaces it with an
empty database.

Individual records are bounded at 5 MiB. Listing, exporting, and merging use
bounded batches rather than loading an entire multi-gigabyte collection.
These are implementation limits, **not a claim that 5 GB workloads have been
performance-tested**. Substring memory search is a scan; larger production
collections should be benchmarked before choosing indexing or higher limits.

[Storage schema, persistence, and merge details](storage.md)

## Export, import, and folder synchronization

Single experiments download as JSON. Collections use JSON Lines: a versioned
header followed by one record per line. On supporting desktop browsers in
their own tab, collection export writes incrementally through the native save
picker. Other browsers use a download capped at 128 MiB. Large exports should
use streaming file export or folder synchronization.

Import accepts both formats. It validates the complete file before making
any database change, then merges in small transactions. A later disk/quota
failure can leave completed batches saved; retries are idempotent and the
interface reports partial completion. Invalid UTF-8, unknown schema versions,
unsafe identifiers, oversized records, and malformed documents are rejected.
Settings and folder permissions are excluded from portable collections.

Folder synchronization is explicit:

1. Open the workspace in its own supported desktop browser tab.
2. Choose a folder you control.
3. Click **Sync now** to merge all matching device snapshots, then save this
   device’s snapshot.
4. On another computer, choose the corresponding folder provided by your
   existing file-sync service, and sync there.

The application itself does not operate a hosted account service, upload
collections to a server, or synchronize in the background. A provider such as
a cloud-folder application transports the files. The workbench writes only
its own device snapshot, uses atomic file replacement, and preserves divergent
record content as separate conflict versions. It never treats a newer
timestamp alone as permission to overwrite another version.

Folder authorization may need renewal after a browser restart. Native folder
selection is not available in every browser or frame, so JSON import/export
remains available as a portable alternative. Provider-level conflict handling
and a real cross-device cloud transport are outside the browser test suite.

## Offline use

**Keep offline** caches the workspace, local fonts, SQLite runtime, and
simulation engine with a service worker scoped to /pensieve-lab/.
SQLite records remain in their database; they are not copied into the asset
cache. Once enabled, the workspace opens and simulates without connectivity.
Browser speech and a cloud folder provider may still require a connection.
The service worker does not control other museum exhibits.

## Architecture

| Module | Responsibility |
| --- | --- |
| app.js | Shared operations, initialization, controls, voice adapter, and cross-tab refresh |
| commands.js | Typed and spoken command parsing, with no shell evaluation |
| simulation.wat, simulation.wasm | Seeded integer model |
| simulation.js, simulation-worker.js | Wasm execution, input validation, and aggregation |
| result-schema.js | Safe display validation for imported experiment records |
| db-client.js, db-worker.js, db-schema.js | Worker RPC, actual SQLite, persistence, and conflict-preserving records |
| collection-files.js | Streaming export and completely prevalidated, batched imports |
| folder-sync.js | Explicit folder authorization and per-device snapshot exchange |
| view.js, style.css, index.html | Responsive river district, comparison chart, terminal, and collection controls |
| sw.js, offline-manifest.json | Optional offline application assets |

SQLite 3.54.1 is pinned and self-hosted from the official
@sqlite.org/sqlite-wasm@3.54.1-build1 package. The application needs no runtime
CDN, server database, additional server credentials, or background server worker.

## Development and verification

Run the existing Bun museum server:

~~~sh
bun run server.ts
~~~

Rebuild the Wasm artifact with the pinned compiler installed outside the repo:

~~~sh
npm install --prefix /tmp/pensieve-wasm-tools --no-package-lock wabt@1.0.39
PENSIEVE_WABT_MODULE=/tmp/pensieve-wasm-tools/node_modules/wabt/index.js \
  node scripts/build-pensieve-wasm.mjs --check
~~~

Run the model, command, import, and schema tests with **bun test**, or:

~~~sh
node --test test/pensieve-*.test.mjs
~~~

After installing the repository’s Playwright test runtime and Chromium:

~~~sh
node scripts/test-pensieve-storage.mjs
node scripts/test-pensieve-lab-browser.mjs
~~~

PLAYWRIGHT_CHROMIUM_EXECUTABLE can select an existing Chromium executable.
Both suites serve local assets and use isolated browser contexts. The storage
suite tests actual OPFS and IndexedDB persistence, cross-tab writes, literal
search, conflicts, and atomic budget rollback. The application suite exercises
real Wasm/SQLite, controls, terminal, exports, imports, folder file reads/writes,
two tabs, offline reloads, museum framing, and mobile overflow.

Speech recognition and the native folder chooser are substituted in automated
tests. Folder I/O uses real writable browser filesystem handles. Actual
microphone recognition and a cloud folder provider require device testing.
