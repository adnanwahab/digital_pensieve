# Codex task — Braindance photorealism, first engineering PR

Repository: `adnanwahab/digital_pensieve` (default branch `main`).

**Before editing anything**, read `AGENTS.md`, `docs/codex/braindance-photorealism-handoff.md`, `public/braindance/webgpu-casebook.json`, `public/braindance/webgpu-scene-builder.js`, and `public/braindance/webgpu-lab.html`.

The user wants the nine Cyberpunk-inspired Braindance investigations to look much closer to real high-quality 3D environments. The current scene builder's simple boxes/spheres/cylinders are the main bottleneck; extra texture noise alone is not enough.

**Implement, not just plan, a focused Phase 1 + Phase 2 vertical slice for `cp2077-yorinobu-suite` (Yorinobu's penthouse).**

1. Establish and document the existing browser-rendered baseline with repeatable camera, FOV, scene time, resolution and renderer backend. Use the checked-in screenshot workflow and the source links in the casebook. Reference images may be unaligned; do not claim measured pixel similarity.
2. Add a reusable model/asset-loading path (optimized GLB/GLTF or original procedurally modeled high-detail geometry, PBR textures/materials, with a fallback for failed loads). Keep rights/attribution in a machine-readable asset manifest. Never use ripped Cyberpunk assets.
3. Replace at least five conspicuous blockouts in Yorinobu's suite with more detailed geometry: pale upholstered seating, coffee table, window/skyline architecture, a clothed figure, plus quality props as appropriate. Improve lighting/contact shadows and composition with restraint.
4. Preserve other eight scenes, all 53 clue anchors and the story JSON semantics, all camera/orbit/WASD controls, the spoiler-separated answers, private SPZ import and the museum iframe routes.
5. Capture **actual before/after screenshot PNGs from the exact same camera, render resolution, scene time and backend** and add a clear visual comparison to the PR. Include FPS/asset-size observations where measurable. If headless WebGPU fails, label the software WebGL2 fallback.
6. Run `bun test`, `bun run server.ts` and the relevant browser/screenshot tests. Fix regressions you introduce; report unrelated failing tests separately.
7. Make a **focused pull request** (do not merge or deploy). Summarize asset licenses, changed files, screenshots, actual test outcomes and what remains less realistic. Do not invent MAE/PSNR numbers without aligned source frames.

If you hit a blocker (unavailable high-quality licensed models, network restrictions, or unsupported GPU hardware), still commit the best useful code, tests and assets you can, explain the blocker, and give a precise next action. Don't stop after an abstract proposal.
