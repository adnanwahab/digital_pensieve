# Particle Universe implementation checkpoint

The user's expanded request (7 December 2026) adds a 100-mechanism catalog, 1,000 curated presets, composable rule editor, Three.js rendering, comparison tools, and primary `/visualizations/particle-universe.html` entry. The thirty-demo Particle Compute Atlas milestone remains the first delivery gate. No claim that the expanded targets are complete.

## Repository and ownership

Base main: b1faa8f. Work: `codex/particle-compute-atlas` in isolated `/private/tmp/particle-atlas`; unrelated local work in `/Users/wahabma/petal-wind` untouched. Four concurrency slots available: root coordinator plus three actually launched domain agents. Original parallel work shared the isolated checkout with nonoverlapping file ownership before the expanded worktree instructions arrived.

- Coordinator: ABI, registry, engine, rendering, app, gallery integration, browser QA, PRs and deployment.
- `pattern_modes`: patterns.js (eight modes), model guide, deployment verifier.
- `physics_modes`: physics.js (eleven modes), physics invariant assessor.
- `agent_modes`: agents.js (ten modes), source tests and agent invariant assessor.
- Coordinator: living typography (one mode).

## Current verification

- 30 individual GPU update kernels implemented; shader compilation and behavior audit ongoing.
- Native Chromium / Apple M4 / Metal WebGPU is available. Headless-shell lost its device; full Chromium works. Software rendering must be labeled separately.
- First full source suite: **540 pass / 0 fail**. Repeat after final kernel changes.
- Native browser audit found reserved WGSL words (`active`, `target`); fixes ongoing. Do not count source or initialized buffers as successful GPU simulations.
- Browser captures and report: ignored `artifacts/particle-atlas/`. Reproducible command `node test/particle-atlas-browser.mjs`; set `PARTICLE_ATLAS_BASE`, optional `PARTICLE_ATLAS_CHROMIUM`, `PARTICLE_ATLAS_SOFTWARE=1`.
- GPU morphology/invariant assessors being added for full readback across all modes. Per-control audits include field readback and event triggers.
- Existing Emergence Engine file is preserved. New atlas separate primary entry and lazy modules.
- No PR, merge or deployment yet at this checkpoint.

## Next steps

1. Finish 30 native GPU compilation, state, per-control, longer morphology and numerical-invariant audits; inspect all rendered screenshots.
2. Validate museum integration, PNG/JSON/share, unsupported device, device loss, switching resources and mobile accessibility.
3. Commit focused implementation and verification, open PR, satisfy checks, merge, allow existing Fly workflow, verify exact production sources plus native GPU browser and museum iframe.
4. Expand as subsequent focused PRs: primary Particle Universe UI, species matrix/rule composition, Three.js rendering and side-by-side comparison; then seventy additional genuinely distinct kernels and an inspectable 1,000-preset catalog with rendered previews and statuses.
5. Maintain machine-readable status with implemented/tested/GPU-verified/integrated/deployed states. Do not infer deployed or verified from source availability.
