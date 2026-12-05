# Five real Jolt worlds

Production: /visualizations/domino-five-worlds.html

The dashboard loads five normal same-origin iframe URLs with `?world=0` through `?world=4`. Each iframe initializes its own Jolt WASM module and Three.js renderer. There is no approximate animation fallback: the panel reports an error if the real engine cannot initialize.

Jolt Physics 1.1.1 (MIT) is the embedded-WASM ESM build already vendored in `public/vendor/jolt-physics-1.1.1/` for Contraption Lab, and Three.js is the repository's vendored `public/vendor/three.module.js`. Nothing is installed at build time and no external requests are made.

Local development:
```sh
bun run dev
```
Open http://localhost:8080/visualizations/domino-five-worlds.html. Do not open the HTML as a file:// URL or inside a script-restricted attachment viewer.

Browser test (real WASM collisions, pause and reset in all five worlds):
```sh
npm install --no-save --package-lock=false --ignore-scripts playwright@1.56.1
npx playwright install chromium
node scripts/test-domino-lab.mjs
```

License: Jolt Physics.js (MIT), https://github.com/jrouwe/JoltPhysics.js, see public/vendor/jolt-physics-1.1.1/LICENSE.txt; Three.js (MIT), public/vendor/three.LICENSE.
