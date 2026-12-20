# Penthouse asset pass — issue #168

This pass replaces the largest blockouts in `cp2077-yorinobu-suite` with original glTF artwork. It is an authored interpretation of a luxury penthouse, with approximate casebook coordinates. It does not reproduce proprietary Cyberpunk meshes or establish a calibrated match to gameplay.

The other eight reconstructions continue to use their existing scene specifications. The casebook, event JSON, answer key, capture studio and museum wrapper are preserved. Imported SPZ data stays in the local browser and is separate from the fictional investigation.

## Review the actual render

Run `bun run server.ts`, then open `http://localhost:8080/braindance/webgpu-lab.html?scene=cp2077-yorinobu-suite`. The existing scene selector, orbit/WASD camera, recorder view, clue filters, timeline, comparison tools and private SPZ import remain available.

The before image is from the clean baseline commit `30ffea900e2d063110f38b9768d06d116df4b2ea`. Review images and machine-readable capture metadata are stored in [evidence/issue-168](./evidence/issue-168/). These are browser-rendered pixels, not mockups. The capture metadata records camera position/target, actual FOV, editor time, render dimensions, pixel ratio, tone mapping, exposure and renderer backend.

| Before | After |
| --- | --- |
| ![Baseline penthouse, actual browser pixels](./evidence/issue-168/before.png) | ![Penthouse with original detailed assets, actual browser pixels](./evidence/issue-168/after.png) |

The pair uses the same camera and renderer configuration. Scene lighting, meshes and materials are intentionally changed by this implementation. The camera remains an illustrative bookmark; no gameplay still has been registered to it, and image-similarity scores are not reported.

| Capture setting | Both images |
| --- | --- |
| Scene / editor time / layer | `cp2077-yorinobu-suite` / 0 seconds / visual |
| Camera position → target | `[6, 2.8, 6.3]` → `[0, 1.35, -1.7]` |
| Actual vertical FOV | 68 degrees (the existing viewer's effective FOV) |
| Canvas / device scale | 1280 × 720 / 1 |
| Tone mapping / exposure | ACES Filmic / 1.16 |
| Antialiasing / shadow-map type | Enabled / PCF, enabled in both captures |
| Animation phase | 0, with playback and damping disabled for capture |
| Paired backend | Three.js `WebGLBackend`, Chromium SwiftShader software |

The baseline has no shadow-casting lights, so enabling its shadow-map switch does not change its original appearance. The test-only browser fixture applies the same capture settings to both versions. No replacement geometry, image overlays, color grading or generated pixels are injected into the captures. Restart the Bun server between revisions: its static gzip cache otherwise retains earlier JavaScript for the lifetime of that process.

## Geometry and material changes

| Existing object roots | New artwork |
| --- | --- |
| `sofa-1`, `sofa-2` | Curved upholstered shells, swept arms, contoured individual cushions, welt piping, loose pillows, draped throw and walnut/bronze supports |
| `coffee-table` | Beveled dark stone slab, recessed bronze reveal, curved supports and lower walnut tray |
| `city-window` | Panoramic glazing with separate mullions, gaskets, transoms and sill; instanced original skyline behind it |
| `Yorinobu`, `Evelyn` | Original adult sculpt with a fitted jacket, lapels, pocket welts, sleeves, trouser folds, fingers, shaped shoes and facial features |
| Additional decor root | Fluted walnut sideboard, page-layered books, hollow ceramic vessel, curved foliage and bronze bowl |
| `bed`, `refrigerator`, `ice-bucket` | Secondary authored geometry: folded duvet and upholstered headboard, framed cabinet door and vents, lathed bucket with handles and tabletop props |

The room now has a complete interior ceiling, window header and piers, wall trim, warmer practical lights, a rug, directional shadows and soft contact-shadow artwork. Original generated environment lighting provides approximate reflections. Skyline buildings and lit windows use two instanced batches; secondary bed/cabinet parts are merged by material.

## Assets and ownership

The machine-readable [asset manifest](../../public/braindance/assets/penthouse/manifest.json) records every model's author, CC0-1.0 dedication, provenance, dimensions, bounds, file size, SHA-256 and geometry counts. Textures are original, embedded PNGs; there are no transitive image downloads. No private recordings or scans are bundled.

The generator is checked in with the assets so the models can be edited and reproduced. It uses Python's standard library and writes glTF 2.0 binary containers, with geometry merged by material to limit draw calls. Asset coordinates use meters, Y up and a ground-center pivot.

A final rebuild into a separate scratch directory reproduced all five GLBs, the manifest and the license notice byte for byte, without rewriting the running app's assets.

| Unique bundled model | Triangles | Bytes |
| --- | ---: | ---: |
| Upholstered seat | 31,372 | 854,824 |
| Coffee table | 7,840 | 225,452 |
| Window assembly | 44,088 | 1,126,192 |
| Clothed adult | 56,036 | 1,524,728 |
| Decor | 33,136 | 941,364 |
| **Total** | **172,472** | **4,672,560 (4.46 MiB)** |

Five model requests produce seven GLB instances; seats and adults reuse scene-scoped geometry, materials and textures. The unique models contain 30 material primitives, with 16-bit indices and embedded 256 × 256 color/normal maps. This is a measurable increase from zero bundled models in the baseline; triangle count alone is not a measure of photographic fidelity.

The scene-scoped GLTF loader validates registry entries, deduplicates requests for reused models, bounds fetches and parse waits, and keeps the procedural representation until a replacement succeeds. Imported geometry is attached beneath the existing object root, preserving clue IDs and anchor positions. Scene disposal releases shared model resources once; late responses cannot attach to an abandoned scene.

Each GLTF loader uses a private `LoadingManager`. Its bundled-asset URL policy therefore cannot change the shared manager used by the existing SPZ loader and public sample. The browser regression explicitly resolves the public SPZ sample URL after all penthouse GLBs have loaded, without downloading or uploading a scan.

To extend the pipeline, author a model with the same coordinate convention, add its license/provenance and dimensions to the manifest, and bind it beneath a scene object root. Keep the fallback, report load failures, and capture the same camera before and after the change. Do not route glTF asset loading through the private SPZ import controls.

## Reproduce the checks

```sh
python3 scripts/braindance/generate-penthouse-assets.py
bun test
PORT=8080 bun run server.ts
```

In another shell, after installing the Playwright/PNG runtime described in `.github/workflows/braindance-visual-qa.yml`:

```sh
BRAINDANCE_CAPTURE_BASE=http://127.0.0.1:8080 node test/braindance-capture-frames.mjs
BRAINDANCE_CAPTURE_BASE=http://127.0.0.1:8080 node test/braindance-assets.browser.mjs
```

To recapture the baseline, serve a clean checkout of `30ffea9` on another port and run the updated capture script with `BRAINDANCE_CAPTURE_BASE` pointing there and `BRAINDANCE_CAPTURE_SOURCE` pointing at that checkout. The script records exact settings and actual fetched asset hashes. The updated CI workflow treats failed application captures or interaction checks as failures; unavailable external gameplay-frame downloads remain optional diagnostics.

## Repository tests

The clean baseline passes **529 tests**. The final implementation passes **531 tests**, with **0 failures** and **29,753 assertions**. The added tests inspect shipped GLB binary headers, buffers, accessor ranges, indices, finite positions, unit normals, UVs, PBR materials, embedded images, byte sizes and hashes. They also enforce the local registry and total asset budget. Local HTTP tests require permission to bind their mock servers; an initial sandbox-restricted run failed to bind ports and was rerun successfully with that restriction removed.

The casebook is byte-identical to the baseline (SHA-256 `ef0ee4686949dfd10d1c0e003fd9b5d8ccbe1a14418df7eb6981b60430e63adb`). The answer key, capture studio, its museum counterpart and the WebGPU museum wrapper are also byte-identical. Browser checks cover scene selections, clue anchors, controls, local import handling, forced model failures and cancellation during scene switching.

## Browser verification and measured cost

The [matched verification](./evidence/issue-168/matched-verification.json) passes all nine actual camera and renderer configurations. **All eight unchanged scenes have byte-identical PNG hashes.** The hero scene changes visibly, loads all five model hashes from the manifest, and has no failed assets. The [six grouped interaction checks](./evidence/issue-168/browser-smoke.json) pass, including exact preservation of all 53 clue coordinates, failed-load fallback, cancelled-scene disposal and the shared SPZ manager regression.

The software pair observed **6.88 → 2.46 requestAnimationFrame frames/second** for the hero. Each is only a six-frame wall-rate sample. The additional geometry, PBR lighting and shadow pass have a real rendering cost; this is not a claim of improved software performance. Counts and timing observations for every scene are retained in the reports.

An independent [native WebGPU check](./evidence/issue-168/native-webgpu-report.json) also passes: Chrome 158, `WebGPUBackend`, Apple `metal-3`, `isFallbackAdapter: false`, software rasterization disabled, 1280 × 720, five assets/seven instances, zero errors or warnings. After 30 warm-up frames, a 120-frame wall-rate sample averaged **60.04 fps**. This is a short headless observation, not sustained GPU timing or a native before/after benchmark. The renderer reported approximately 78 MB of tracked resources; this accounting is not a physical VRAM measurement. Every served local JS/JSON/GLB hash matched the worktree, which also checks for stale server caches.

The [native screenshot](./evidence/issue-168/native-webgpu.png) is separate from the matched software pair. The raw native report calls its output `hero.png`; that file is stored here as `native-webgpu.png` with the same hash. To reproduce the optional hardware check on a compatible machine:

```sh
BRAINDANCE_CAPTURE_BASE=http://127.0.0.1:8080 node test/braindance-native-webgpu.mjs
```

The script enables the native WebGPU profile, uses Metal on macOS, rejects software adapters, records flags and adapter information, and fails if local resources differ from disk. CI continues to use the explicitly labeled SwiftShader path.

## Remaining fidelity gaps

- The people are original static, tailored figures. They do not have production character rigging, facial performance, scanned skin or game likenesses.
- Upholstery, architecture and decor have authored geometric detail and PBR surfaces; their layout is still based on approximate casebook transforms.
- Environment and contact lighting are approximations. This pass does not provide ray-traced room reflections, measured photometry or a baked lightmap solution.
- The remaining eight scenes retain their previous geometry quality. They can adopt the registry incrementally.
- Native WebGPU capability is verified, but sustained device performance, broader hardware coverage, further LOD/shadow tuning and a calibrated gameplay camera comparison remain future measurements. Software-rendered timings must not be presented as target-device performance.
