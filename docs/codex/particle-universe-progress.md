# Particle Universe implementation checkpoint

Updated 7 December 2026. The expanded implementation contains 50 simulations, a ledger of 100 distinct governing processes, and 1,000 explicit curated presets. The original 30-demo Particle Compute Atlas milestone is complete and deployed. The expanded laboratory passed all required checks in PR #172 and merged as `db6f77b96283521d581b6be85bc9c598965fd59d`. Its existing Fly workflow succeeded. All fifty native GPU modes and all 1,000 preset stability checks passed in production; the subsequent curation update now passes all 1,000 masked raw GPU image checks and all 1,000 encoded preview checks. It removes ten unsupported timing annotations and is ready for its own CI and deployment gates before final deployment states are published.

## Repository and actual workers

The original main commit was `b1faa8f385981d0089f979675b1a4d77c4256be1`. The coordinator works in `/private/tmp/particle-atlas` on `codex/particle-universe`. Unrelated changes in `/Users/wahabma/petal-wind` remain untouched.

The environment supports four concurrent agents: the coordinator and three workers. Six distinct workers were actually launched across two stages; six workers were never claimed to be running simultaneously.

- `pattern_modes`: eight pattern/network models, guide and rollout verifier.
- `physics_modes`: eleven physics models, numerical assessors, composable rule editor and native editor audit.
- `agent_modes`: ten agent models, source tests, Three.js bridge and the first ten additional systems.
- `ci_recovery`: Linux software WebGPU CI repair, PR checks and production verification.
- `extra_rules_finish`: the remaining additional systems, all twenty extra GPU audits, reversible-gas proof and product regressions.
- `catalog_finish`: source-backed mechanism catalog, explicit preset recipes, curation fixes and asset-inventory tests.

The coordinator owns the shared ABI, runtime, registry, living typography, final UI, integration, GPU preview generation, evidence manifests, PR merges and deployment. Initial nonoverlapping module work shared an isolated checkout before the expanded worktree instruction arrived. Later work uses separate worktrees: `particle-universe-ui`, `particle-universe-editor`, `particle-universe-catalog` and `particle-atlas-ci`, each with its own branch and scoped file ownership. An execution interruption stopped the first workers and processes; saved commits were preserved and replacement workers were explicitly launched.

## Verified milestones

- PR [171](https://github.com/adnanwahab/digital_pensieve/pull/171) merged as `d05c79015d2c053dc7abff4395bdbc634b071075`. The existing Fly workflow succeeded. Production health, source hashes, discovery, routes and all thirty native GPU simulations passed; all 151 controls passed on Apple M4 / Metal 3 / Chromium 153. Linux software WebGPU CI also passed all thirty rendering and morphology checks with stable resource counts and zero repairs.
- Native Three.js verification passed for all fifty systems using actual compute/field buffers on the same device. No CPU simulation substitutes for GPU work.
- Twenty added systems passed all eighty controls, same-seed field repeats, mechanism-specific numerical checks and real browser pixels. Quantum probability, conserved traffic/gas occupancy, phase mass and reversible lattice-gas occupancy have explicit checks.
- The rule editor passed thirteen acceptance checks and all sixteen layer perturbations, including births, mutations, resource mortality, matrix-driven clustering, actual editor Run and JSON round trips.
- Product regression checks passed sharing custom rules, Reset and reload, comparison matrices, PNG/JSON exports, mobile layout, gallery and actual museum iframe rendering, charts, renderer ownership, and device-loss recovery with settings preserved.
- All 1,000 presets produced real GPU previews and had zero numerical repairs. Four captured times illustrate their dynamics. An independent comparison of the actual encoded WebP files, with time-label pixels masked, passed a declared RMS threshold within every ten-preset mechanism group. This is an automated image comparison, not a claim of 1,000 different scientific mechanisms.
- The final complete Bun run passed 574 tests with 102,708 Bun expect calls, plus the quantum assessor assertions. The independent preview inventory also confirms 1,000 globally unique WebP file hashes, valid headers, measured checkpoint timing and matching source hashes.

The catalog counts shared diffusion, drag, collision separation, target springs and other reused processes once. It does not count colors, seeds, camera views or particle counts as additional mechanisms. Independent scientific validation is not inferred from successful GPU execution. Neural, social, immune and ecosystem models remain explicitly synthetic educational toys.

The expanded release passed all three checks at head `60f3a223fc9c7e68650cfc6873b0d0a3c44810cd`: Museum tests, gallery validation, and Linux software WebGPU. The latter passed 30/30 original simulations, 151/151 controls, 30/30 morphology checks, 20/20 added systems and 80/80 controls, 20 exact same-seed field repeats, 50/50 Three.js renders, 13/13 editor checks, 16/16 rule layers, 9/9 long-run/range quantum checks and both preserved legacy modes. [CI evidence](https://github.com/adnanwahab/digital_pensieve/actions/runs/47953314178/artifacts/16120094020). The merge also preserves the unrelated Shinjuku exhibit added by PR #173.

## Evidence and reproducibility

Public model notes and measured status are under `public/particle-universe/`; all 1,000 previews are real WebP files in its `previews/` directory. Detailed reports are checked in under `docs/particle-universe/` and `docs/particle-compute-atlas/`. Reproducible screenshots and intermediate reports are under ignored `artifacts/` directories in the task worktrees.

Start the museum with `PORT=8197 bun run server.ts`. Browser tests use Playwright 1.63.0 and pngjs 7.0.0. Set `PARTICLE_ATLAS_BASE` for production and optionally `PARTICLE_ATLAS_CHROMIUM` for an installed Chromium binary. Local browser work used the installed Chromium 153 binary and Apple M4 / Metal 3. `PARTICLE_ATLAS_SOFTWARE=1` selects explicitly labeled SwiftShader through the shared test launcher.

Relevant checks:

- `bun test`
- `node test/particle-atlas-browser.mjs`
- `node test/particle-atlas-morphology.mjs`
- `node test/particle-universe-extra-browser.mjs`
- `node test/particle-universe-render-browser.mjs`
- `node test/particle-universe-opinion-browser.mjs`
- `node test/particle-universe-switch-browser.mjs`
- `node test/particle-universe-editor-browser.mjs`
- `node test/particle-universe-integration-browser.mjs`
- `node test/particle-universe-review-browser.mjs`
- `node test/particle-universe-presets-browser.mjs`
- `node test/particle-universe-preview-diff.mjs`
- `node scripts/build-particle-universe-validation.mjs`
- `PARTICLE_ATLAS_BASE=... python3 scripts/verify-particle-atlas-deployment.py`

## Engineering fixes retained

GPU image export copies the actual rendered texture before presentation can discard it. A permanent atomic counter records numerical repairs. GPU timing spans clear/bin/field/update work. Audit stepping preserves every compute update while drawing only the last frame in a batch. The shader cache is bounded to 64 modes. Recovery preserves experiment settings and recreates the Three.js renderer. Renderer toggling has an in-flight guard. Custom sharing retains rules, camera and declared stimuli; JSON restores view and speed. Metric charts plot the selected quantity against its matching scale.

A software GPU conservation check found that independent sine/cosine approximations shortened each complex rotor: at angle 0.22, squared rotor length was 0.999639, causing 19.48% probability loss after 600 steps. Unit-length coefficient pairs and a cancellation-resistant own-plus-increment update repair the actual solver without renormalizing the field or loosening the 0.02% invariant. Native and SwiftShader runs now pass a 3,600-step default case and all eight control endpoints with zero repairs; only the ten affected quantum previews were regenerated.

A live Three.js benchmark at 1440×900, using ordinary Chromium without GPU override flags on Apple M4 / Metal 3, measured about 60 completed render frames/second for boids at all four counts through 65,536, N-body and SPH at 16,384, and reaction-diffusion at 4,096. These are short, device-specific samples; they are not a guarantee for all devices or solvers. The complete measurements are in `docs/particle-universe/native-live-performance.json`.

Linux CI needed Chromium's documented SwiftShader ANGLE plus Vulkan compositor workaround for upstream canvas issue 575926500. It did not require weakened shader or numerical checks. One unrelated existing Voice Studio timeout passed unchanged on retry.

## Remaining gates

1. The first expanded production runtime `db6f77b96283521d581b6be85bc9c598965fd59d` passed Fly, all 1,029 source matches, all fifty native GPU simulation modes, all controls, editor/product checks and 1,000/1,000 native GPU preset stability checks. Its fresh live image comparison passed 962/1,000; the published encoded previews separately passed 1,000/1,000. This historical difference prompted a stricter release gate.
2. The curation update retunes sixty configurations and corrects ten damage descriptions/unused timing annotations. Dense opinion communities now use normal alpha compositing and constant larger glyphs in native and Three.js rendering. All four native/Three color regressions pass after 1,800 steps; the forced additive reference produces 65.7–76.2% white foreground and is correctly rejected. Descriptors remain immutable per ID; the rule editor uses content-derived IDs. No compute rule changed.
3. The full rebuilt capture passed **1,000/1,000 state checks and 1,000/1,000 masked raw GPU image comparisons**, with no errors or repairs. An independent decode of all encoded WebPs also passed **1,000/1,000**. Capture source hashes stayed unchanged through the run, and the builder now enforces that binding. Bun passes **574/574** with 102,708 expect calls; the inventory confirms all 1,000 files remain globally hash-unique. The current renderer also passed all thirty original modes, 151 controls, four counts and fifty Three.js paths again.
4. Open and validate the focused curation PR, merge after actual checks pass, and deploy via the existing Fly workflow. Reverify production assets and run the stronger 1,000-preset gate on actual HTTP modules without preview writes or overrides.
5. Publish deployment states only from that measured rollout, then verify the metadata publication through the usual CI/Fly gates and report final commit, PRs, URL, exact counts and limits.

The curation release also clears transient pointer input and copies descriptors on selection. Six native regression cases verify base switching/Next, immutable registered descriptors, presets and actual JSON UI restore. The existing eleven product regressions pass after the fix. This aligns actual forces with exported experiment settings; no compute or preview configuration changed.
