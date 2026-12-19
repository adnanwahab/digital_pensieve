# Quip — A little back & forth.

A browser-local witty banter simulator. Pick one of four characters, one of five scenes, and a sass level. Type your own comeback, use contextual suggestions, or watch ten exchanges on autopilot. Save the conversation as a text file. Optional synthesized sound is off by default.

The conversation engine uses handwritten response pools, topic and intent matching, recent context, and repetition avoidance. It needs no account, API key, backend, or external requests. It is a scripted simulator, not a language model. The current conversation and settings stay in browser localStorage under `quip-banter/v1`.

Canonical source lives in `dist/`. Run `node scripts/sync-quip.mjs` from the repository root after editing to update `public/quip/` and the auto-discovered museum painting at `public/visualizations/witty-banter-simulator.html`. The repository's existing dev server serves the app at `/quip/`.

Standalone preview: run `python3 -m http.server 4173 --directory dist` from this directory.

Inter and Newsreader are locally bundled under the licenses in `dist/fonts/`. All avatars are original inline SVG art. Respecting reduced motion disables decorative animation.
