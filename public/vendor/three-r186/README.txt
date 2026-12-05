Three.js 0.186.0, MIT license (see THREE-LICENSE.txt).
The WebGPU build and core module are the pinned jsDelivr minified distributions:
https://cdn.jsdelivr.net/npm/three@0.186.0/build/three.webgpu.min.js
https://cdn.jsdelivr.net/npm/three@0.186.0/build/three.core.min.js
The core file retains the name three.core.js for the upstream relative module import.
Vendored so the Pachinko exhibit has no third-party runtime request.

addons/OrbitControls.js and addons/RoomEnvironment.js are the matching three@0.186.0 files from
examples/jsm/controls/ and examples/jsm/environments/. The only change is their import line, which
reads '../three.webgpu.min.js' instead of 'three' so they share this build without an import map.
Used by the Contraption Lab exhibit.
