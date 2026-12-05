# Five real Jolt worlds

Production: /visualizations/domino-five-worlds.html

The dashboard loads five normal same-origin iframe URLs with `?world=0` through `?world=4`. Each iframe initializes its own Jolt WASM module and Three.js renderer. There is no approximate animation fallback: the panel reports an error if the real engine cannot initialize.

The Docker build installs Jolt Physics 0.23.0 (MIT) and copies the embedded-WASM ESM distribution into the static directory. Three.js is the repository's existing locally vendored module. No external requests are needed after deployment.

Local development (requires Node and npm, or the production Docker image):
```sh
npm install --no-save --package-lock=false --ignore-scripts jolt-physics@0.23.0
cp node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js public/domino-lab/jolt-0.23.0.wasm-compat.js
bun run dev
```
Open http://localhost:8080/visualizations/domino-five-worlds.html. Do not open the HTML as a file:// URL or inside a script-restricted attachment viewer.

License: Jolt Physics.js (MIT), https://github.com/jrouwe/JoltPhysics.js; Three.js (MIT), existing public/vendor/three.LICENSE.
