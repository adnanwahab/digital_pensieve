# SQLite Wasm 3.54.1

These self-hosted, unmodified runtime assets come from the official
[`@sqlite.org/sqlite-wasm`](https://github.com/sqlite/sqlite-wasm) npm package,
pinned to **3.54.1-build1**. SQLite reports version **3.54.1**.

Retrieved with `npm pack @sqlite.org/sqlite-wasm@3.54.1-build1`.
`dist/index.mjs` is copied as `sqlite3.mjs`; `dist/sqlite3.wasm` keeps its name.
No CDN or runtime npm install is required.

| File | SHA-256 |
| --- | --- |
| sqlite3.mjs | `0dcdd860e6ec672623b13b8b8e41bb6c78be7a5df80ec553fc4f69160161c8af` |
| sqlite3.wasm | `b8a92a19f441a90ff2339fe988fbe317c4adf3ed844096f12aee04aa72d58257` |

The Pensieve dedicated Worker uses the `opfs-sahpool` VFS. It disables the
unrelated proxy-based OPFS VFS, so no async proxy asset, SharedArrayBuffer, or
site-wide COOP/COEP change is needed. All assets are served from the same origin.

`LICENSE.txt` includes the package's Apache-2.0 license, the SQLite public-domain
notice, and the Emscripten MIT / University of Illinois-NCSA license notices.
The original runtime notice is also preserved at the start of `sqlite3.mjs`.

Reference: [SQLite WebAssembly persistence documentation](https://sqlite.org/wasm/doc/trunk/persistence.md).
