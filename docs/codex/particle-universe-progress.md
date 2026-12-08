# Particle Universe implementation checkpoint

Updated 7 December 2026. The complete runtime is deployed and verified: all thirty requested demos, fifty total GPU simulations, 100 cataloged governing processes, and 1,000 curated presets. All fifty simulations passed native production checks; all 1,000 presets passed GPU state/pixel checks and masked live visual comparisons. Verified runtime commit: `99f2d53bd6ee66233359eabeffe579f1c16f86c1`. The final evidence-only publication updates deployment flags and durable reports without changing runtime sources or previews.

## Repository and actual workers

The original main commit was `b1faa8f385981d0089f979675b1a4d77c4256be1`. Implementation and curation used `/private/tmp/particle-atlas` on `codex/particle-universe` and `codex/particle-universe-rollout`. After temporary storage became unavailable, the coordinator restored committed source at the persistent `.particle-atlas-recovery` checkout under the original workspace on `codex/particle-universe-status`. Recovered task evidence is in the sibling `.particle-atlas-evidence-recovery` directory. Unrelated changes in `/Users/wahabma/petal-wind` remain untouched.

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

## Final production verification

- Original atlas PR [171](https://github.com/adnanwahab/digital_pensieve/pull/171) merged as `d05c79015d2c053dc7abff4395bdbc634b071075`. Expanded laboratory PR [172](https://github.com/adnanwahab/digital_pensieve/pull/172) merged as `db6f77b96283521d581b6be85bc9c598965fd59d`. Curation/replay PR [175](https://github.com/adnanwahab/digital_pensieve/pull/175) merged as `99f2d53bd6ee66233359eabeffe579f1c16f86c1`. Applicable checks passed before each merge.
- [Fly rollout 47963428454](https://github.com/adnanwahab/digital_pensieve/actions/runs/47963428454) completed using the existing canary workflow. Independent HTTP verification, repeated after artifact recovery, matched **1,029/1,029 assets** and all **1,000** hash-unique preview files. Health, all three entries, discovery and six museum/root routes passed.
- Native production passed **11/11 stages + 2/2 follow-ups**: original **30/30** demos and **151/151** controls; added **20/20** systems and **80/80** controls; **50/50** Three.js paths; original behavior/numerical checks; twenty exact field repeats; nine quantum cases; four opinion-color cases; six replay cases; sixteen rule layers and thirteen editor checks; nine integration and eleven product checks; both preserved legacy modes. The gallery, actual museum iframe pixels, exports and device recovery passed.
- Strict production preset verification passed **1,000/1,000 GPU state/pixel checks** and **1,000/1,000 masked actual unencoded visual comparisons**, minimum RMS **0.4005399514** versus threshold **0.35**, with **zero shader/page errors and zero repairs**. It executed **586,380 steps** and **4,000 checkpoints** across 100 mechanism groups. Presets cover 49 mode IDs; the fiftieth is covered by the full fifty-mode suite. All 1,000 preview hashes were unchanged during this read-only audit.
- Native backend: **Apple M4 / Metal 3 / Chromium 153**. Ordinary Chromium without explicit GPU flags also rendered the primary exhibit and both legacy modes. Concurrent production timings are not benchmarks; the separate live benchmark above measured roughly 60 FPS in its documented cases.
- **160 production PNGs** were captured. The original desktop hero and exact serialized aggregate reports were recovered after temporary storage loss. Two fresh preset links passed twenty-two configuration assertions. Only an incidental implicit favicon 404 was observed; no application/shader error or runtime deployment blocker remains.

Durable evidence: `docs/particle-universe/production-http.json`, `production-verification.json` and `production-hero.png`. Public status: `/particle-universe/validation.json` and `/particle-compute-atlas/status.json`. The verified runtime SHA above remains the measurement anchor; the subsequent metadata-only deployment must preserve every runtime source and preview hash. The coordinator checks its Museum CI and Fly rollout before reporting the final publication SHA.

## Evidence recovery

Temporary checkouts and raw production artifacts became unavailable after the full audits had passed and the coordinator had validated their reports. The original native screenshot and exact printed suite/preset aggregate JSON were recovered from retained tool outputs. The detailed raw native stage reports, per-preset production numeric values and other 159 screenshots were not recovered and are not reconstructed or substituted from local measurements. This limitation is explicit in `production-verification.json`. The complete committed source-bound development reports, all 1,000 native previews and [software GPU CI artifact](https://github.com/adnanwahab/digital_pensieve/actions/runs/47961126466/artifacts/16124034700) remain available. A new pinned production HTTP audit reconfirmed all 1,029 deployed assets. The restored checkout again passes **574/574 Bun tests**, with 102,708 expect calls.

## Historical curation finding

The first expanded production audit passed all 1,000 stability checks but only 962 live image comparisons, despite all encoded previews passing. The curation release retuned sixty configurations, corrected ten unused stimulus timing annotations, and replaced saturated additive opinion rendering with normal alpha blending and constant larger glyphs. The forced additive reference produced 65.7–76.2% white foreground; corrected native/Three cases produced zero white saturation. Live comparisons now mask time labels and fail on weak differences; raw and encoded measurements remain separate and source-bound.

Selection clears transient pointer input and copies descriptors. Presets and actual JSON import restore declared stimuli afterward. Six native replay checks and the existing eleven product checks passed. Descriptors are immutable per ID; the editor uses content-derived IDs. No compute rule changed during this curation.

No runtime implementation or deployment blocker remains. Model approximations and cross-device floating-point variation are documented. Successful GPU execution and pixel differences do not imply scientific validity or isolated-mechanism outcome validation.
