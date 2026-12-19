# Codex task — Build and deploy the 30-demo WebGPU Particle Compute Atlas

You are working in **https://github.com/adnanwahab/digital_pensieve** (branch `main`), the Bun/Fly.io Digital Pensieve museum hosted at **https://digital-pensieve.fly.dev**.

**Mission:** Implement **all 30 genuinely distinct, interactive, GPU-compute-driven particle demos**, integrate them into the museum, test them in a real browser, and deploy a working production version. Do not stop at a design doc or a set of placeholders. The user explicitly requests implementation and deployment. Keep unrelated museum applications intact.

## Repository ground truth (inspect first)

1. Read `AGENTS.md`, `README.md`, `package.json`, `server.ts`, `fly.toml`, `.github/workflows/fly-deploy.yml`, relevant tests, and the existing `/api/visualizations`, `/gallery.html`, and `/mueseum-mode/?painting=...` integration.
2. The repo uses **Bun** (`bun test`, `bun run server.ts`), serves static exhibits from **`public/visualizations/`**, and deploys on Fly.io as `digital-pensieve` via the **Deploy museum to Fly.io** GitHub Actions workflow on pushes to `main` that modify `public/**`. The deployment job checks `FLY_API_TOKEN` and includes production smoke tests. Do not invent a separate hosting system or overwrite unrelated source.
3. First integrate the provided upgraded standalone `emergent-particle-lab.html` if it is available in the Codex workspace. It has working UI and two shaders as a starting point but requires real GPU validation. If it is not present, recreate its intended features from these requirements; do not silently omit the two original demos.
4. Prefer one navigable exhibit at **`public/visualizations/particle-compute-atlas.html`**, with reusable modules/assets under **`public/particle-compute-atlas/`**. Make the first two modes also reachable at **`public/visualizations/emergent-particle-lab.html`** (either standalone or a documented redirect/entry point). Ensure museum discovery, direct URLs, deep-linking, and iframe embedding work. Preserve existing gallery styles and API behavior.

## UX / showcase

Create a cinematic interactive **Particle Compute Atlas**: full-screen GPU canvas, select menu/grid for **all 30** simulations, clear active mode name and an explanation of what local rules cause the emergent global behavior. Provide a prominent **Switch simulation** button (next mode) plus individual mode buttons, searchable/filterable catalog, and previous/next keyboard navigation. Each mode gets 3–8 meaningful controls (forces, viscosity, reproduction, charge, reaction rates, obstacles, predator ratio, etc. as applicable), visual feedback, a reset/reseed button, play/pause, slow-motion, pointer/touch interaction and an accessible help/controls panel.

Implement count presets **4,096 / 16,384 / 32,768 / 65,536**, adapted per algorithm and device; support larger counts if measured fast enough. On a capable desktop prefer 16,384 or more; do not render millions of particles on the CPU or naively calculate O(N²) forces for 65K particles. Show actual active count, render FPS and whether the active mode uses WebGPU; gracefully lower defaults for mobile. Use consistent, attractive VFX (velocity colors, trails, bloom/glow where practical) without hiding the dynamics. Add save/load seed and experiment settings (JSON), screenshot PNG export, shareable URL `?demo=slug&seed=42`, and `?quality=low` for low-end devices. Ensure labels, focus states, contrast, reduced-motion behavior, and pointer/touch accessibility.

On devices without WebGPU, provide a **clear unsupported-device message** and optionally an explicitly labeled lightweight CPU teaching fallback, never claim a CPU fallback is GPU compute. Device-loss recovery and shader compilation diagnostics must be visible.

## The 30 required simulations — all must be functional and mechanically distinct

| # | Mode / slug | Required mechanics and observable emergence |
|---|---|---|
| 01 | `boids-flocking` | Separation + alignment + cohesion, local-neighbor acceleration, flocks split/rejoin around interactive obstacles; GPU spatial hash/grid. |
| 02 | `n-body-gravity` | Softened gravitational attraction, orbiting clusters and mergers; use an honestly labeled approximate particle-mesh / tree method at high counts, optional exact N² reference only for small counts. |
| 03 | `slime-mold` | Physarum-like agents deposit, diffuse and follow pheromone trails; evolving transport networks and bridges; trail-density texture. |
| 04 | `reaction-diffusion` | Gray–Scott or comparable two-field reaction-diffusion stencil, distinct spot/stripe regimes; expose feed/kill/diffusion controls. |
| 05 | `ant-colonies` | Foraging ants, food pickup, home/food pheromone trails, evaporation and positive feedback; emergent shortest usable routes. |
| 06 | `sph-fluid` | Particle-based fluid with smoothing kernels, pressure/density, viscosity and boundaries; splash and vortex interactions. |
| 07 | `galactic-collisions` | Two rotating stellar disks interact gravitationally, shear into bridges/tails, optionally merge; visually distinct from mode 02. |
| 08 | `artificial-life` | Agents consume energy, reproduce with bounded mutations and face selection; visible lineages and population/trait charts. |
| 09 | `neural-particle-brain` | Spiking / activating nodes, plastic neighbor links, recurring patterns and inhibition; label this as a *toy neural network*, not a human brain scan. |
| 10 | `predator-prey` | Hunting/fleeing, energy loss, feeding and reproduction; cyclic populations and coherent pursuit/escape clusters. |
| 11 | `nanomachine-construction` | Swarm agents assemble/repair a user-selectable 3D/2D target from local sensing, task allocation and collision rules; progress measurable. |
| 12 | `ferrofluid` | Magnetically influenced particles / surface approximations respond to draggable poles; chain/spike patterns; label simplified physics. |
| 13 | `particle-life` | Species-dependent attraction/repulsion force matrix, tunable radii, self-organizing living-looking colonies; export the matrix. |
| 14 | `sand-and-erosion` | Granular deposition, slopes, avalanches and flowing water sediment/erosion with evolving terrain. |
| 15 | `fire-and-smoke` | Advection, buoyancy, curl noise/turbulence, temperature/fuel decay; ignition and obstacles. |
| 16 | `electric-plasma` | Charged particles driven by electric/magnetic fields, streamers/filaments, charge sign and field controls; simplified Lorentz physics. |
| 17 | `social-consensus` | Synthetic opinion agents with bounded confidence, influence networks, stubborn agents and communities; D3 summary charts; clearly a toy model, not real-world forecasting. |
| 18 | `crowd-evacuation` | Goal seeking, collision avoidance, exits and obstacles, lane formation, bottlenecks; time-to-exit charts. |
| 19 | `ecosystem-food-web` | Multiple synthetic trophic groups, resource uptake, energy budgets, reproduction/mortality; chart population changes. |
| 20 | `crystal-growth` | Diffusion-limited aggregation or phase-field approximation, branching snowflake/crystal morphologies, temperature/supersaturation. |
| 21 | `planet-formation` | Dust/gas particles collide and accrete into growing planetesimals while orbiting a star; conserve/monitor approximate mass. |
| 22 | `swarm-robotics` | Local sensing, goal allocation and decentralized collision avoidance; agents collectively inspect or construct shapes. |
| 23 | `mycelium-networks` | Nutrient-seeking tips extend, branch, reinforce productive edges and prune weak ones; optimize food delivery. |
| 24 | `ocean-currents` | 2D flow field / fluid stencil with vorticity, moving obstacles and wake / vortex street; draggable floating tracers. |
| 25 | `molecular-dynamics` | Particle forces (e.g., Lennard-Jones), integration and collisions, temperature controls; indicate approximate physical units and stability checks. |
| 26 | `immune-system-agents` | Synthetic pathogen spread, immune patrol/recognition/clearance, memory-like responses; entirely fictional/educational, no clinical claims. |
| 27 | `lightning-propagation` | Probabilistic dielectric-breakdown / electric potential growth, branching arcs toward electrodes; phase-by-phase visible growth. |
| 28 | `particle-tornadoes` | Pressure-gradient-inspired rotating vortex, swirl, centrifugal drift, entrainment and dissipating/secondary vortices. |
| 29 | `living-typography` | Text sampled into a target field; particles transition among interactive phrases through spring/cohesion/swarm constraints; not merely a video or a dissolve. |
| 30 | `procedural-cities` | Particle/agent growth generates roads, hubs, settlements and infrastructure using local constraints, density and accessibility; visible growth history. |

Each mode must have its own **distinct kernel/rule system and clear emergent outcome**. Shared GPU buffers, spatial partitioning, reduction, scan/prefix sum, compaction, histogram, cellular stencil, texture sampling, and rendering utilities are encouraged. Do **not** present 30 names that call the same generic shader with different colors.

## Architecture and performance

- Use WebGPU compute for actual simulation updates (WGSL or a proven Three.js WebGPU TSL/compute bridge where appropriate). Use Three.js for 3D rendering/scenes when it materially helps, and D3.js for interactive per-mode metric charts. Do not require a paid API, server GPU, webcam or private data for the exhibit to work.
- Build a simulation registry `id/title/description/controls/init/step/render/stats/dispose` with lazy-loading so opening mode 01 does not compile every expensive kernel. Cache compiled pipelines; release old resources and avoid GPU leaks when switching modes.
- Use ping-pong storage buffers, fixed or bounded time steps, deterministic seeded initialization, compute passes with correct synchronization, and numerical stability checks. Handle resize / device loss / high-DPI / GPU resource limits; clean up listeners.
- Use **uniform grids / spatial hashes** for local interaction, GPU reductions/histograms for macroscopic stats, **particle-mesh or multiscale methods** for many-body gravity, stencil/compute textures for fluid/reaction/pheromone fields. Record and document approximations and limits; do not call particle-mesh approximations exact N-body.
- Aim for visually rich 60 FPS at sensible mode-specific defaults on an ordinary WebGPU desktop, with explicit adjustable quality and count. Benchmark representative device / mode combinations; never promise 60 FPS at 65,536 agents without measured evidence.
- Include simulations that are genuinely 3D where this adds meaning (galactic collisions, nanomachines, planet formation, tornado, typography morphs), with accessible orbit/zoom camera controls; keep 2D scientific field simulations 2D if clearer.

## Implementation sequence — deliver working slices, continue to all 30

1. **Base exhibit and modes 01–02:** import/refactor Emergence Engine, verify WebGPU shader diagnostics in an actual browser, add 4K/16K/32K/65K presets, real field/spatial-grid speedups, reset/switch. Add entry to museum catalog.
2. **Core emergent patterns 03–05, 13, 20, 27:** GPU field textures, pheromone deposition, reaction diffusion, particle-life species, diffusion aggregation, lightning.
3. **Physics 06–07, 12, 14–16, 21, 24–25, 28:** fluids, gravity disks, magnetism, erosion, plasma, planetesimals, ocean flows, molecular mechanics, tornadoes.
4. **Agent/coordination 08–11, 17–19, 22–23, 26, 30:** life, neural toy, predators, builders, opinion dynamics, crowds, food webs, robotics, mycelium, immune toy, city growth.
5. **Presentation 29 and integration:** living typography, deep links, PNG export, JSON settings, compare experiment stats, documentation, accessibility and performance QA.

Work in small reviewable commits/PRs if needed, but do not leave the task at a framework with 28 unimplemented modes. Report progress precisely (completed/total). A mode counts as complete **only if its unique GPU kernel compiles, visibly runs, responds to its controls, and has a passing smoke check**.

## Automated tests + visual QA + deployment acceptance gates

- Add tests for registry completeness (exactly 30 unique IDs), shader creation, buffer sizes/bounds, deterministic reseeds, mode switching without leaks, URL deep-links, control interactions, and representative numerical invariants. Run `bun test` and relevant project tests without removing existing tests.
- Use Playwright or a comparable actual browser renderer. Capture screenshots for at least **all 30 modes** and verify each produces non-empty pixels plus mode-specific shape/behavior sanity checks. Distinguish headless software WebGPU, real GPU, and no-WebGPU fallback evidence. If the test environment blocks browser navigation or WebGPU, document that limitation honestly and use another permitted test host; **do not claim GPU-verified** without GPU pixels.
- Set up a reproducible browser smoke test under `test/` with screenshots/artifacts, and an optional GitHub Actions job with a WebGPU-capable runner where possible. Capture console errors and shader `getCompilationInfo` messages.
- Verify production application health: `GET /healthz` -> `ok`; HTML reachable at `/visualizations/particle-compute-atlas.html`; listed in `/api/visualizations`; accessible in `/gallery.html` and museum iframe route `/mueseum-mode/?painting=particle-compute-atlas.html`; two-mode entry at `/visualizations/emergent-particle-lab.html`. No regression to existing galleries, routes, or assets.
- Open PR(s), run checks, merge only after review/protection requirements are satisfied (the user has requested deployment), and allow the repo's existing **`.github/workflows/fly-deploy.yml`** canary workflow to deploy to **`digital-pensieve`**. If CI/deployment credentials or protections prevent merging/deployment, report the precise blocker and working PR URL—never claim production is live from a merged commit alone.
- After the deploy job succeeds, fetch the live exhibit and check its source/version and catalog entry. For GPU rendering, perform a real WebGPU browser check (or clearly report if unavailable). Deliver the **real deployed URL**, commit SHA, PR links, verified demo count (0–30), device/graphics backend for measured benchmarks, and screenshots.

**Finish condition:** 30 functioning distinct simulation modes, responsive switcher, real GPU work (not prerecorded video), 4K–65K presets where appropriate, museum registration, successful tests, actual production deployment and honest evidence. Prefer a working minimum slice and transparent status over claiming anything that has not been done.