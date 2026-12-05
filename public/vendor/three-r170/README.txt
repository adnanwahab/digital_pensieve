Three.js 0.170.0, MIT license (see THREE-LICENSE.txt).
three.module.min.js is the pinned jsDelivr minified distribution:
https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js

addons/CSS3DRenderer.js is the matching three@0.170.0 file from examples/jsm/renderers/. The only
change is its import line, which reads '../three.module.min.js' instead of 'three' so it shares this
build without an import map.
Vendored so The Clip Museum exhibit has no third-party script request.
