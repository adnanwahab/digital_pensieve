# Bookmark Studio

Run `bun run server.ts` and open [Bookmark Studio](http://localhost:8080/staging/bookmarks). The [museum exhibit](http://localhost:8080/?painting=bookmark-studio.html) plays eight sample scenes. Choose **Open studio** to open the full interface in a new tab. The studio starts with the same synthetic examples and blocks framing to keep local notes and connection controls out of the hall. There is no public bookmark feed.

## Use a Reflect folder

1. In a desktop browser that supports the directory picker, open **Watch folder** and select your Reflect graph. To read only links, select its `daily` directory instead. You can also use **Import note** for a one-time Markdown import.
2. The viewer opens today's `daily/YYYY-MM-DD.md` using the browser's local calendar. Use the date arrows to browse. When following today, the viewer rolls over at local midnight on its next check.
3. Keep the tab visible. It checks the selected day every 60 seconds and on return to the tab. Switching to samples, importing a file or closing the viewer stops folder checks. Folder handles, session keys and scene edits are kept in memory only.
4. Choose a scene, drag to rotate, or use the arrow keys and space. **Remix** lets you supply a few words (try “a flock over the lake”), adjust speed and density, select a form or generate another variation. **Original** restores the automatic interpretation.

Reflect's [daily notes](https://github.com/team-reflect/reflect-open/blob/master/README.md) use [image-style embeds](https://github.com/team-reflect/reflect-open/blob/master/packages/core/src/capture/bookmark-capture.ts). For example, a test note might look like this.

```md
## X bookmarks

![](https://x.com/i/status/101)

[Ocean waves](https://twitter.com/example/status/102)

## X likes
```

Only X/Twitter status links under the X or Twitter bookmarks heading are processed. Duplicate IDs collapse into one scene in order of first appearance. The importer ignores other sections, code examples and notes marked `private: true`. Daily notes are limited to 2 MiB. A Markdown label is treated as bookmark text. Plain journal lines are excluded.

## How scenes are generated

D3 and Three.js turn each record into a deterministic animated study. The post ID supplies a seed. Text influences the geometry and selects from eight families using a small topic dictionary. With a full graph, the browser also checks [Reflect's archive](https://github.com/team-reflect/reflect-open/blob/master/crates/graph-io/src/x_archive_store.rs) for the corresponding `assets/x/post-<id>.json` and can derive colors from a locally cached photo or video poster. The scene uses WebGL2 or a Canvas 2D fallback. Only one stage is rendered at a time.

An ID alone provides no information about the content of a video. Those scenes are labeled URL only. The viewer does not fetch X pages, run code from notes, call a model, or publish demos. **View on X** opens the original post on demand.

## Optional read-only GitHub sync

A hosted function cannot see a laptop folder. If you already sync a Reflect graph to a private GitHub repository, first verify the selected daily file exists on its default branch. Configure these server secrets only on a trusted staging deployment.

| Setting | Value |
| --- | --- |
| `REFLECT_REPOSITORY` | `owner/repo`, with `daily/` at the repository root |
| `REFLECT_GITHUB_TOKEN` | Fine-grained token restricted to read-only Contents on that one backup |
| `REFLECT_STAGING_KEY` | Separate random bearer key, e.g. the output of `openssl rand -hex 32` |

Use HTTPS. Click the source name in the header and enter only the staging key. Anyone with this key can read bookmark records for any valid day. The GitHub credential never goes to the browser. Keep the graph outside the museum checkout and all static directories.

`GET /api/staging/bookmarks?date=YYYY-MM-DD` accepts an `Authorization: Bearer <staging key>` header. A single request reads one fixed path, with no redirects. It returns `{date, bookmarks: [{id, url, author, text}]}` and disables caching. A missing configuration returns 503, a bad key 401, a private note 403, and a missing or inaccessible file 404. GitHub mode reads the Markdown only. Select the graph locally for cached text and image colors.

The Bun app includes this endpoint. For an optional same-origin Cloudflare Worker, use `bookmark-studio/server.mjs` as the module entry point with `nodejs_compat` and the same three bindings. Route just the API path to it. The browser drives checks while open. There is no scheduled background process or storage service.

## Private offline copy

From the museum root, run the following with your own date and paths.

```sh
bun scripts/build-bookmark-studio.mjs "$HOME/ReflectGraph/daily/2030-04-21.md" "$HOME/Bookmark-Studio.html"
```

Choose a new output path outside the repository. The HTML includes the extracted records and all dependencies. Treat it as private. Open it in a desktop browser to play the day offline or switch to a live folder. GitHub connection controls are disabled in the offline build.

## Checks

Run `bun test test/bookmark-studio*.test.mjs` for parsing, 300-item determinism, archive handling, private note filtering and the serverless handler with mocked GitHub responses. For a manual check, import the example above, confirm two scenes, then switch to **Watch folder** and add another embed to the selected day. Refresh and confirm the selected scene is preserved.
