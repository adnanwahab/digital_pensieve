# Braindance photorealism — Codex engineering handoff

**Updated:** 2026-12-07. **Repo:** [adnanwahab/digital_pensieve](https://github.com/adnanwahab/digital_pensieve). **Main demo:** [Braindance WebGPU Lab](https://digital-pensieve.fly.dev/braindance/webgpu-lab.html). **Screenshot comparison:** [Pixel Compare](https://digital-pensieve.fly.dev/braindance/pixel-compare.html).

## Mission and user request

The user wants the *Cyberpunk 2077* Braindance investigations recreated in a Three.js/WebGPU evidence editor with 3D camera navigation, a visual/audio/thermal clue timeline, and visuals **significantly closer to the reference game footage**. The user specifically identified: *character modeling, object density, architectural detail, and realistic surface materials* as the largest gaps. Prior attempts added lighting, procedural PBR materials and simple geometry, but the scenes still look like block-based dioramas.

**Immediate engineering goal:** deliver a visibly more convincing, rights-cleared and performant **Yorinobu penthouse** hero scene, while preserving the eight remaining scenarios and their evidence data. Then reuse the architecture scene by scene. Codex is responsible for code, tools, testing, integration and evidence of improvement; it cannot invent licensed game assets or guarantee a pixel-perfect game reproduction.

## Existing working baseline

- `public/braindance/webgpu-lab.html` — scene selection, Three.js WebGPURenderer, optional local SPZ loader, camera controls, approximate recorder POV, layer filters, timeline, clue focus, a YouTube iframe comparison and *Capture scene PNG*. Maintain this UI and its links.
- `public/braindance/webgpu-scene-builder.js` — **primary fidelity bottleneck**. A single procedural switch constructs all scene objects from boxes, spheres, cylinders and a few procedural textures; already has basic PBR, lights, and room-specific layouts. Refactor incrementally rather than rewriting every scene simultaneously.
- `public/braindance/webgpu-casebook.json` — schema `braindance-casebook/2.0`, **9 scenes, 53 event clues**. Each scene has `visual_reconstruction` (template, palette, camera, approximate object transforms, path) and `visual_audit` (known gaps and source annotations). Keep scene IDs, clue IDs, `anchor_id`, approximate event times, source links, and all nine scenarios intact. Positions are **illustrative, not measured or game-extracted**.
- `public/braindance/webgpu-answer-key.json` — separately stored story solutions. Do not expose accidentally in the clue UI.
- `public/braindance/pixel-compare.html` — browser-local reference vs render screenshot alignment, overlay and MAE/PSNR/heatmap. Use only when real matched screenshots exist.
- `public/visualizations/braindance-webgpu-lab.html` — museum iframe wrapper. Preserve its route.
- `public/braindance/index.html` and `public/visualizations/braindance-room-investigator.html` — preexisting room capture studio and its byte-mirrored museum counterpart; don't break or refactor during the initial fidelity pass.
- `server.ts`, `package.json` — Bun static server; root `bun test`.
- `test/braindance-webgpu-case-scenes.test.ts`, `test/braindance-pixel-compare.test.ts`, `test/braindance-capture-frames.mjs` and `.github/workflows/braindance-visual-qa.yml` — regression tests, real-browser screenshot capture and reference-attribution diagnostics.
- Past PR history: [#163](https://github.com/adnanwahab/digital_pensieve/pull/163) created the lab; [#164](https://github.com/adnanwahab/digital_pensieve/pull/164) created nine procedural scenes; [#165](https://github.com/adnanwahab/digital_pensieve/pull/165) added screenshot metrics; [#166](https://github.com/adnanwahab/digital_pensieve/pull/166) improved procedural materials/lighting and visual QA.

## Game reference videos (user-provided)

These are **walkthrough video chapters**, not automatically calibrated source frames. One YouTube video may include multiple in-game braindances.

| Mission / case scene | Scene ID in JSON | User video | Approximate start |
|---|---|---|---|
| The Information — editor tutorial | `cp2077-tutorial-robbery` | https://www.youtube.com/watch?v=QmCSfg5jyik | 13:36 |
| The Information — Yorinobu penthouse **(first priority)** | `cp2077-yorinobu-suite` | same video | 21:59 |
| Disasterpiece — illegal BD | `cp2077-disasterpiece-xbd` | https://www.youtube.com/watch?v=081wk6DwVzc | 13:25 / investigation later |
| Double Life — chapel | `cp2077-doublelife-chapel` | https://www.youtube.com/watch?v=2wQCtvV7C48 | 4:10 |
| Double Life — translated conversation | `cp2077-doublelife-call` | same video | 8:09 |
| I Fought the Law | `cp2077-peralez-event` | https://www.youtube.com/watch?v=ln_dNy0lz8k | 3:40 |
| The Hunt — school dream | `cp2077-hunt-school` | https://www.youtube.com/watch?v=SySMZd90s_k | 43:39 |
| The Hunt — childhood barn | `cp2077-hunt-child-barn` | same video | 47:12 |
| The Hunt — adult barn | `cp2077-hunt-adult-barn` | same video | 51:08 |

Verify timing against accessible footage rather than treating these rough anchors as frame-accurate. Direct automated YouTube extraction was blocked by anti-bot verification in the earlier implementation; downloaded walkthrough stills are qualitative source references, **not necessarily frames from these videos**. Do not mask this limitation or fabricate a per-pixel comparison.

## Scene fidelity notes from prior visual audit

The current JSON already contains per-scene `visual_audit.observed_in_available_reference` and `visual_audit.known_renderer_gaps`. Treat these as a prior qualitative audit, not ground truth about unseen pixels.

**Priority — Yorinobu's penthouse.** Reference features: expensive, dark and reflective floors; detailed pale upholstered sofas; a low coffee table, detailed walls/windows, city backdrop, warm practical fixtures, realistic people/clothes and cinematic shadows. Current problems: box-based seating and faces, missing environmental reflection/refraction detail, insufficient decor, no measured FOV or camera pose.

**Disasterpiece.** Industrial, worn surfaces, utility coveralls, pizza box, cup, screens, layered BD edit-space atmosphere. Current placeholder coveralls and equipment are toy-like.

**Double Life.** Red-hued Pacifica chapel symbols and textured architecture; alley/stairs and netrunner phone scene. Requires plausible architecture, signage and character silhouettes.

**I Fought the Law.** Civic security environment, surveillance monitors, people and layered cyan/blue scan effects. Requires improved human modeling and holographic detail.

**The Hunt.** School corridor/trophy case and two separate barns with weathered material variation, cattle/victims and dense equipment; no copied/disturbing footage needed. Improve structural beams, props, texture layering and lighting without presenting invented detail as factual source data.

## Proposed execution roadmap: small PRs with artifacts

### Phase 0 — reproduce and baseline (first task, no giant rewrite)
1. Inspect the files above and establish the current rendered baseline in a real browser (native WebGPU on capable hardware; software WebGL2 **labeled fallback** for CI).
2. Export 9 baseline PNGs, with manifest of renderer backend, timestamps, scene IDs, viewport, camera/FOV, missing asset URLs, browser errors, memory/FPS if measurable.
3. Gather rights-cleared or self-authored photo/GLB references for **one** hero scene. Create a short asset manifest with URL, author, license, intended use, attribution and local path. No unlicensed game asset downloads.
4. Open a small implementation PR and attach before/after images. If no exact game video frames are available, mark visual comparisons unaligned; numeric pixel-error metrics remain null.

### Phase 1 — reusable asset-based rendering (first engineering implementation)
1. Introduce a small `asset_registry` / GLTF loading layer for externally authored or procedurally exported **GLB/GLTF** models; don't require all props to be built from boxes in `item()`.
2. Prefer PBR glTF materials (base color, metallic/roughness, normal map, occlusion, emissive), physically sensible exposure and light placement. Add scene-local environment lighting / IBL if licensed and within performance budget.
3. Keep deterministic lightweight procedural fallbacks when models cannot load; show actionable errors and preserve clue anchors across source changes. No runtime 404 storm.
4. Ensure geometry, asset origins, transforms, pivots and coordinates match the approximate casebook contract; preserve clickable clue focus and source-vs-hypothesis labels.
5. Avoid large inline source blobs and network-dependence for the public exhibit. Bundle optimized meshes/textures in paths served by the existing Bun static server. Keep loader and memory cleanup robust.

### Phase 2 — penthouse visual-quality vertical slice
1. Replace at least five conspicuous blockouts with recognizable detailed meshes (two upholstered seats, table, window/interior architecture, at least one adult clothed figure); include texture-driven surfaces, beveled shapes, and props as needed.
2. Add high-quality but budget-aware lighting, contact-shadow techniques, decals/wear, and a credible distant skyline. Avoid physically incorrect bloom/glow everywhere.
3. Save deterministic camera bookmarks matching an identifiable gameplay composition as closely as **available reference evidence** supports. Expose camera position/rotation/FOV, reference ID and timestamp in JSON. Do not assert an alignment you have not measured.
4. Capture before/after **actual browser pixels** from identical cameras, viewport, backend and scene time. Add one human-reviewable comparison and improvements list.
5. Preserve interactive WASD/orbit, clues (including visual/audio/thermal as game *labels*), imported SPZ behavior, and direct URL `?scene=cp2077-yorinobu-suite`.

### Phase 3 — generalize across the remaining eight cases
1. Migrate scene by scene, prioritizing the biggest silhouette, set dressing and material defects.
2. Share reusable assets and materials; don't duplicate large meshes in 9 documents.
3. Respect approximate coordinates and recorded vs inferred evidence separation.
4. Add regression screenshots for 9 cases; existing 53 clue IDs must remain valid and focusable.

### Phase 4 — optimize and verify
1. Establish an actual performance budget on the target hardware (measured FPS, GPU memory, network bytes). Use LOD, instancing, compressed textures and asset culling where justified; don't invent benchmark numbers.
2. Verify WebGPU and a graceful WebGL2 path on compatible browsers; reliable screenshot QA should produce nonblank scene pixels and report browser errors.
3. Measure MAE/PSNR **only** on reasonably camera-matched source and render frames; otherwise provide labeled qualitative side-by-side images without a misleading score.
4. Run full repo and browser tests; report unrelated failures separately without silently editing unrelated components. Submit focused PR(s) for review.

## Definition of done for the first Codex engineering PR

- One **Penthouse** scene is visibly less primitive at the same camera settings: several recognizably modeled objects with PBR detail, not just added spheres or more boxes.
- Before/after 1280×720 screenshot pair plus exact camera, renderer backend, scene ID, and time; keep copies in PR artifacts or repository-designated QA outputs. If using external gameplay stills, document attribution.
- At least 5 replaced/meaningfully improved major visual objects, and a complete non-secret asset license manifest; no ripped Cyberpunk textures/models or published private Scaniverse room.
- All nine scene selections still load; 53 clues remain anchored and the answer key remains separate.
- SPZ import remains browser-local; existing capture studio and museum galleries continue to work.
- `bun test` passes (or separate pre-existing failures are identified); relevant Playwright screenshot checks pass; JS modules and asset URLs load.
- If the user has not explicitly approved it: **do not merge to main, deploy to Fly, spend money, upload private assets, or change public references**. Present the PR, screenshots, license/benchmark notes and remaining blockers.

## Asset rights, privacy and scientific honesty

- Original or permissively licensed models and textures only; record provenance and comply with attribution, commercial-use and redistribution terms. Avoid extracting/copying Cyberpunk game assets, audio or textures. Game screenshots may be linked as references; do not commit them as public texture assets.
- Never commit user-uploaded room scans, private recordings, people-identifying data, tokens, or secrets. Use private/local imports for SPZ. The room scan is unrelated to the fictional gameplay settings.
- Gameplay clues are fictional story references. No real thermal, emotional, or moving-person measurements are present in a static SPZ.
- Do not claim a pixel-perfect match, original game asset recreation, source-time synchronization, or scientifically verified history when the evidence does not support it.

## Handoff / context recovery

A new Codex task will not automatically inherit this ChatGPT conversation. Read **this file**, `AGENTS.md`, the current `webgpu-casebook.json` (especially `visual_audit`) and PRs #163–#166 for essential context. See also GitHub Actions workflow `Braindance source-vs-render screenshot QA` for archived (temporary) capture artifacts. If those screenshots have expired, regenerate with the checked-in `test/braindance-capture-frames.mjs` and label the backend.

**Recommended first Codex prompt:** `docs/codex/braindance-codex-start.md`.
