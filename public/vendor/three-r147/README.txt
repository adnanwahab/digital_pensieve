Three.js 0.147.0, MIT license (see THREE-LICENSE.txt).
build/three.min.js (the UMD build) plus examples/js/controls/OrbitControls.js and
examples/js/effects/OutlineEffect.js from the three@0.147.0 npm package, unchanged.
0.147 is the last release that ships examples/js. The UMD build sets window.THREE and the
two examples attach to it, so they also load as side-effect ES module imports, in that order.
Vendored so the Same Deck, Different Planet exhibit has no third-party runtime request.
