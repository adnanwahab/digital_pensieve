# Voice Studio: museum and painting editing

Open `/voice-agent-gallery-decorator.html`. The default tab is **Museum · View all paintings**. The complete collection is searchable in the sidebar; **Selected painting** opens one work, and **Collection grid** is a second way to browse.

## Browsers without 3D rendering

The museum remains the default when WebGL is available. If the embedded museum reports that WebGL, a required module or initialization is unavailable, the studio automatically opens **Collection grid** so all paintings remain searchable and selectable. The message explains the failure instead of leaving “Building the 3D museum…” on screen. Individual paintings retain their own rendering requirements, but the studio, command queue and voice controls stay available.

While this fallback is active, clicking **Museum** keeps the collection open with an explanation. The collection toolbar offers **Retry 3D museum**, which reloads only the museum frame. Museum-only commands for its walls, floor, lighting, frame sizes or explicit museum appearance fail immediately with a clear message; painting and collection changes still work. Retrying cannot add GPU support or microphone forwarding to a cloud browser that lacks those capabilities.

## Commands

Press **Start listening**, or type commands. Voice transcription uses the browser's SpeechRecognition implementation. The page does not start the microphone on load, does not loop on permission-denied errors, and offers the same editing flow without audio.

In **Live changes** mode, separate operations with newlines, semicolons or “then”. Commands are queued and run in order; an error stays in the log and the following command can still run. Up to 30 commands per submitted list and 60 pending commands are accepted.

Examples:

```text
Show all paintings
Make the walls midnight blue
Make the floor ivory
Set the lights to 120%
Set the frame size to 110%
Open the periodic table
Set brightness to 115%
Undo
```

Other local commands include dark/light/warm/midnight/forest themes, background/accent colors, saturation, hue, CSS animation speed, next/previous painting, reset and reload. Named range/number/color/checkbox/select controls in an original painting can be changed with `set <control label> to <value>`. Use its actual label and allowed values. CSS animation speed does not change a custom requestAnimationFrame/WebGL simulation; use that painting's native speed control or edit its code.

A recognized local command does not call an AI provider. Other requests in Live changes mode are translated server-side to a validated plan grounded in the actual selected document and its exposed controls. The planner cannot return executable JavaScript in this mode.

## Edit source directly

Choose an HTML painting, then press **Edit code** above the preview. The editor opens the painting's HTML, including its inline CSS and JavaScript, or its latest saved code draft. Type your changes and press **Apply changes** (Ctrl/Cmd+Enter) to run them in the isolated preview. Direct editing needs no AI provider. Tab inserts indentation.

Unapplied text stays in its painting's buffer when you close the editor or choose another painting. **Discard changes** reloads the latest applied source; **Download HTML** exports the current buffer, including unapplied edits. Applied changes use the same **Undo**, **Redo**, browser draft storage and sandbox as AI edits. If an AI edit, undo or reset changes the applied source while your buffer has unfinished changes, the editor preserves your text and asks you to reconcile it before applying.

## Compare five forks

Press **Fork ×5** to make five independent starting copies side by side. They start from your current source buffer, including unapplied text, or the selected painting's latest source. Edit each copy through **Edit source** and **Update preview**. These copies use the same isolated preview and need no AI provider.

To explore different directions, enter a request and press **Generate 5 variations**. Each AI variation starts from the same baseline and receives a distinct direction; generation runs in order. A failed variation keeps its previous preview while the others continue. **Keep this fork** adopts one version as the painting's browser draft, with Undo available. **Download HTML** exports an individual fork. Closing and reopening the comparison retains its current work for the session; mobile screens scroll across the five previews inside the comparison strip.

## AI painting code edits

Select an HTML painting, then choose **Edit painting code** and describe the change, for example:

```text
Add a small moon orbiting the globe and a slider to control its orbital speed.
```

In Live changes mode, the spoken phrase `edit this painting ...` or `/edit ...` also chooses code editing. Code mode treats a submitted paragraph/list as one complete specification; later submissions build on the previous draft. The server reads the selected HTML and gives the model unique insertion anchors, such as the closing head/body tags and selected element IDs. Additions can reference an anchor ID so the model does not need to recopy a long minified line. Other edits use exact, unique, nonoverlapping find/replace patches. The server resolves the anchors against the current source, validates every patch and returns the resulting HTML. If a patch does not match, the same provider gets one bounded repair attempt restricted to verified insertion anchors. This repair cannot return another copied find string; it can return no change if an additive enhancement cannot fulfill the request. Multiple insertions at the same anchor are combined in order. There is no fuzzy replacement. Invalid resources or damaged output are still rejected, and failures preserve the previous draft. The server does not write that HTML into production.

The draft is prepared in a new off-screen iframe and replaces only the painting preview after its document loads. The original remains available through **Show original**. An iframe load event does not prove that arbitrary generated application code is correct; inspect and test a draft before publishing it.

Drafts execute in an opaque sandbox without `allow-same-origin`. They cannot access the editor, its storage or microphone. A CSP limits resources, API connections, nested frames and form submissions. The parent studio microphone remains usable. Public static assets have wildcard CORS so sandboxed modules can import local Three.js and other static dependencies; API responses do not inherit that header. Some paintings depend on authenticated APIs, additional asset directories, workers or browser features unavailable in this isolated preview; those require a normal reviewed deployment for full operation.

Current code source and resulting draft limit: 200,000 characters. Still-image pixels are not repainted by this text editor; live framing/style changes work on still images.

## How immediate updates work

The editor is a persistent parent page. Its microphone, recognition restart state, queue and history do not belong to a preview iframe.

1. **Museum scene:** a validated `postMessage` request updates the existing Three.js wall/floor materials, lights and painting frames. The bridge accepts messages only from the same-origin parent. WebGL surrounds and CSS3D painting objects resize together, retaining camera position and documents. These changes do not navigate an iframe.
2. **Original painting or collection CSS:** replace one dedicated style element, apply display filters, and adjust Web Animations playback rates in the existing document. Native control changes dispatch the same `input`/`change` events as operating the painting's controls.
3. **Edited draft CSS:** the parent sends a scoped style message to the opaque preview; a small helper updates its dedicated stylesheet and animation rate in place. Generated JavaScript is not evaluated in the trusted parent.
4. **Structural JavaScript/HTML changes:** swap only the affected painting document. Its simulation initializes again, while the studio and museum remain running. Arbitrary stateful JavaScript cannot be hot-swapped safely as generic HMR without a painting-specific state-transfer protocol.
5. **Explicit Reload preview:** navigate only the current preview with a revision query and reapply saved appearance after load. The studio and voice connection are preserved; an explicit museum reload resets the museum's own camera.

The UI reports measured local-command or AI-plus-preview elapsed time. Local updates usually complete within a browser interaction; no fixed millisecond guarantee is made. AI inference and loading a new document still take time. This is live scene/CSS patching and targeted document replacement, not a development bundler that hot-reloads arbitrary modules or watches the deployed filesystem.

## Persistence and publishing

Appearance and the last selected painting are saved locally in browser storage. HTML drafts use IndexedDB. The starting view remains the museum. **Undo**, **Redo**, **Reset view**, **Save draft**, **Export changes** and **Download edited HTML** work with that local draft. An export includes the current source/settings; it is not a production publication.

The previous “Save & open PR (auto-merge)” button called a nonfunctional endpoint. It has been replaced with actual local persistence and export. No visitor's spoken command silently merges a GitHub PR or changes the public collection for everyone. Publishing an approved draft follows the repository's normal review and Fly deployment process.

## Iframe microphone permission

Active canonical first-party HTML paintings, the studio's original preview frames and the expanded 100-frame viewer include:

```html
allow="microphone; autoplay; fullscreen"
```

Museum wall paintings delegate those features only while selected and active. Passive thumbnails, other origins and edited forks retain their restricted policies. Permission delegation still requires the visitor's browser/OS microphone approval and a real audio input. It cannot forward a local physical microphone into a cloud browser that has no audio-forwarding support. A more restrictive outer host Permissions Policy can still block a nested page.

## Backend configuration

`GET /api/gallery-decorator/health` reports capabilities without credentials. `POST /api/gallery-decorator` accepts `{command, context}` with a matching Origin header and JSON content type, bounded to 1 MB. Context includes target, catalog painting filename, mode, current appearance, exposed controls and optional previous draft HTML.

Existing server `OPENAI_API_KEY` is preferred; `ANTHROPIC_API_KEY` provides a fallback. Keys stay on the server. Model overrides are `GALLERY_DECORATOR_MODEL` / `GALLERY_DECORATOR_CLAUDE_MODEL` (see `mini-symphony.ts` for fallback environment names). Without keys, deterministic commands remain available.

Each process admits at most 30 AI requests per minute, with four total active/queued requests and a 15-second queue wait limit. Each provider attempt is capped at 35 seconds; fallback and the optional patch-repair attempt share a 70-second total provider-work budget. These are per-process limits, not an account-level billing cap. Invalid paths, source escapes, unsupported actions, invented controls and CSS network loads are rejected. No generated code executes on the server.

## Verification

Run `bun test` for repository tests, including command queues, actual scene-object preservation, permission boundaries, grounded provider plans, code-draft validation and HTTP behavior. Run `node scripts/test-voice-decorator-browser.mjs` with Playwright's Chromium installed for the hermetic UI regression. `python3 scripts/verify-voice-decorator-deployment.py` compares deployed files with the checked-out source and checks the public health route without invoking a paid model.
