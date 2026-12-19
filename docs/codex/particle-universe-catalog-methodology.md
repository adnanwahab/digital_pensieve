# Particle Universe mechanism catalog methodology

## Counts and source evidence

The catalog contains **100 implemented governing mechanisms across 50 simulation modes**, with **1,000 authored configuration recipes**. Thirty modes form the original Particle Compute Atlas; twenty additional modes implement independent phase, spin, reaction, wave, growth, transport and cellular systems. These are separate counts. A recipe is not another simulation, and a process mentioned in several modes is counted once with `sharedBy` links.

The original eighty entries identify distinct processes inside the first thirty models. The ledger excludes colors, camera views, seeds, particle-count settings, target shapes, buffer allocation, spatial indexing, shader compilation and statistics from the mechanism count. Boid separation, alignment and cohesion are different local equations and therefore separate processes. Scalar diffusion, first-order signal decay, velocity drag, collision separation, target springs, chemical sensing and vacancy birth are each counted once.

The additional twenty entries each cite a dedicated governing field update. They add Kuramoto synchronization, FitzHugh–Nagumo excitability, Brusselator and Schnakenberg reaction kinetics, cyclic replacement competition, Cahn–Hilliard conserved phase flux, Allen–Cahn nonconserved wall motion, Ising and XY spin dynamics, a second-order wave equation, unitary complex wave-packet transport, Abelian threshold toppling, forest-fire percolation, Eden attachment, ballistic surface deposition, Lenia continuous cellular growth, Life-like discrete birth/survival, Margolus reversible block permutations, NaSch exclusion traffic and coupled logistic-map chaos. Sharing a field sampler or diffusion stencil does not make their governing reaction, transition, conservation or acceptance laws interchangeable.

Each entry records governing rules, state variables, GPU pass context, implemented controls, expected outcomes, limitations, and source file/function/executable-fragment citations. Source tests locate each fragment inside the stated mode function. Source-file SHA256 snapshots record authoring provenance; unrelated later source edits do not automatically invalidate an unchanged rule. The extra twenty modes have distinct field kernels rather than one shader recolored twenty ways.

## Authored experiment recipes

Each mechanism has ten named full configurations. The first eighty process entries use interpretable focal/context comparisons: near-off response, weak coupling, gentle isolation, resisted growth, balanced onset, coupled transition, focused drive, strong competition, dominant process and bounded extreme. Their two axes come from the actual governing expression. The extra twenty systems each have ten explicitly authored configuration vectors and model-specific names describing a causal comparison such as cold/hot domains, field reversal, differential transport, conservative loading, free/barrier scattering, or sparse/dense exclusion traffic.

Each recipe contains a unique name, description, complete control vector, seed, particle capacity, camera, expected observation, focal/context axes, stable preview path, and shareable URL to Particle Universe. Values are deterministic and snapped to supported control steps. All recipes initially use seed 42 and a 4,096-agent capacity so comparisons change actual rules or parameters rather than seed, density or camera alone. A global duplicate test excludes seed, count, camera and title from its dynamics signature and rejects identical configurations.

Names and descriptions express intended comparisons; they do not certify observed outcomes or visually distinct morphologies. A stable numerical configuration can still have a visually uninformative late-time state. The preview audit must measure actual rendered frames, compare temporal or spatial observations, and retain failures instead of assigning success from configuration uniqueness.

### Corrections based on measured previews

The first 800-recipe native GPU preview audit identified 24 empty late-time captures: 23 artificial-life configurations entered complete population extinction, and one pursuit configuration exhausted its populations. These failures did not involve GPU numerical repairs. Twenty-five recipes were revised before the final audit: the six high-metabolism contexts in resource renewal, mutation and senescence comparisons now use a lower viable context range; the metabolic selection series uses a finer cost range near the population-selection transition, including one previously nonempty balanced reference; and the failed pursuit comparison reduces predator capacity from 0.37 to 0.21. Controls, focus metadata, descriptions and URLs were updated together. These revisions still require the final rendered audit; their validity alone is not a visual-success claim.

Damage/repair and neural stimulation recipes include an explicit pointer state. Reproducible preview tooling must record when that state is applied and restore it consistently. Changing repair delay without creating damage would not exercise that rule. Discrete target shapes remain settings of one task-assignment mechanism.

## Verification semantics

`sourceTested` means executable citations, control snapshots, configuration bounds, uniqueness, finite deterministic initialization and URL round trips passed source tests. `gpuModeVerified` refers to independent evidence for the enclosing simulation; it does not isolate every process or measure each recipe.

`mechanismOutcomeVerified`, `gpuPresetVerified`, `previewVerified` and `visuallyDistinctVerified` remain false until their corresponding governing outcome, run, rendered preview and comparison pass. A preview path is an output destination rather than proof an image exists. QA tooling should attach measured evidence before changing statuses. Mechanism, mode, preset, preview and deployment statuses must remain distinguishable.

```sh
bun test test/particle-universe-catalog.test.mjs
```

An isolated catalog branch can use `PARTICLE_UNIVERSE_SOURCE_ROOT=/path/to/implementation` to validate the original models against a newer source checkout, plus `PARTICLE_UNIVERSE_EXTRA_SOURCE_ROOT=/path/to/extra-worktree` while the additional modes are still in a separate worktree. The integrated checkout needs no override.

Model limitations survive preset authoring: neural models are not brain scans, social and traffic agents are not forecasts, immune agents have no clinical interpretation, approximate force/field models do not become calibrated solvers through a preset name, and the additional quantum, magnetic and reaction systems use educational lattice units rather than measured physical calibration.

## Measured catalog milestone

The final integrated catalog has 100 mechanisms and 1,000 explicit configurations. Every configuration was executed with native WebGPU and produced four real GPU preview frames without numerical repairs. Independent asset checks confirm complete WebP containers, matching source and image hashes, 1,000 globally unique preview files, and the declared encoded-image RMS comparison with time labels masked. The authoritative measured flags are in `public/particle-universe/validation.json`; authored flags in the catalog remain separate from that evidence. See `docs/particle-universe/native-preset-report.json` for measured capture times and comparison results. These checks do not assert independent scientific validation of each governing process.
