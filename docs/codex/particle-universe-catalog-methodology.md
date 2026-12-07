# Particle Universe mechanism catalog methodology

## Counts and source evidence

The first catalog contains **80 implemented governing processes across 30 simulation modes**, with **800 authored configuration recipes**. These are separate counts. A recipe is not another simulation. A process mentioned in several modes is counted once, with `sharedBy` links to other uses.

The ledger excludes colors, camera views, seeds, particle-count settings, target shapes, buffer allocation, spatial indexing, shader compilation and statistics from the mechanism count. Boid separation, alignment and cohesion are different local equations and therefore separate processes. Scalar diffusion, first-order signal decay, velocity drag, collision separation, target springs, chemical sensing and vacancy birth are each counted once.

Each entry records governing rules, state variables, GPU pass context, implemented controls, expected outcomes, limitations, and source file/function/executable-fragment citations. Source tests locate the fragment inside the stated mode function. Source-file SHA256 snapshots record authoring provenance; unrelated later source edits do not automatically invalidate an unchanged rule.

Twenty additional mechanisms must be genuinely new governing systems, not renamed parameters in the first thirty modes. New systems remain pending GPU verification until their behavior is measured.

## Authored experiment recipes

Each mechanism has ten named experiment designs: near-off response, weak coupling, gentle isolation, resisted growth, balanced onset, coupled transition, focused drive, strong competition, dominant process and bounded extreme. Each has a complete control vector, seed, particle capacity, camera, expected observation, focal/context axes, stable preview path, and shareable URL to Particle Universe.

The two experimental axes come from the actual governing expression. Values are explicit, deterministic points in supported ranges, snapped to the declared steps. The same ten interpretable experiment designs are reused across mechanisms with each mechanism's own focal and contextual controls. These are parameter experiments rather than randomized seed products. Their names describe intended comparisons; they do not certify observed outcomes or visually distinct morphologies.

All recipes initially use seed 42 and a 4,096-agent capacity. A global duplicate test excludes seed, count, camera and title from the signature and rejects identical dynamics configurations. Damage/repair recipes contain a timed pointer action; changing repair delay without causing damage would not exercise the rule. Discrete target shapes remain settings of one task-assignment mechanism.

## Verification semantics

`sourceTested` means executable citations, control snapshots, configuration bounds, uniqueness and URL round trips passed source tests. `gpuModeVerified` refers to independent evidence for the enclosing simulation. It does not isolate the mechanism or measure each recipe.

`mechanismOutcomeVerified`, `gpuPresetVerified`, `previewVerified` and `visuallyDistinctVerified` remain false until the corresponding experiment, run, rendered preview and comparison pass. A preview path is an output destination rather than proof an image exists. QA tooling should attach measured evidence before changing statuses.

```sh
bun test test/particle-universe-catalog.test.mjs
```

An isolated catalog branch can use `PARTICLE_UNIVERSE_SOURCE_ROOT=/path/to/implementation` to validate against a newer source checkout. The merged checkout needs no override.

Model limitations survive preset authoring: neural models are not brain scans, social agents are not forecasts, immune agents have no clinical interpretation, and approximate force/field models do not become calibrated solvers through a preset name.
