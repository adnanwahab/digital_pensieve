# Digital Pensieve — agent guidance

This repository is a multi-application museum served by Bun/Fly.io. Keep changes scoped to the requested exhibit; preserve existing museum routes, APIs, and other paintings. Do not merge or deploy code without explicit permission. Never commit API keys, personal recordings, private room scans, or copyrighted third-party game assets.

## Braindance 3D work

For tasks about improving Braindance photorealism, **read `docs/codex/braindance-photorealism-handoff.md` first**. This is the authoritative goals, evidence, file map, acceptance gates, and staged implementation plan for the nine Cyberpunk-inspired evidence scenes.

Read `docs/codex/braindance-codex-start.md` for the recommended first-task prompt. Work in small, independently reviewable changes; start with Yorinobu's penthouse as the hero scene, preserve the other eight scenes and the real SPZ import path, and make no unsupported "pixel-perfect" claims.

The current casebook has **9 scenes / 53 clues** at `public/braindance/webgpu-casebook.json`. IDs, clue anchors, approximate times, original-game reference descriptions, and provenance must survive refactoring. Keep game-inspired modeled scenes separate from actual user scans; never treat generated audio, thermal imagery, or object tracks as captured evidence.

## Verification

Project commands: `bun test`, `bun run server.ts` (serves `public/`), and browser checks in `test/braindance-*.mjs` and `.github/workflows/braindance-visual-qa.yml`.

Do not accept source files or JSX-like placeholder output as proof of rendering. Capture real browser pixels. Label headless software WebGL2 captures honestly; do not imply native WebGPU was measured if it was not. Do not report MAE/PSNR until a source gameplay still and the generated image are aligned in time, camera, crop, and resolution. Preserve attribution/license metadata for every imported asset.
