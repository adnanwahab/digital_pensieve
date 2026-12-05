/* Bill Scenes 2.0 — one WebGPU renderer (three.js r187, WebGL 2 fallback) that swaps
   between 18 themed diagram types for the 100 bills. show(type, data) rebuilds the
   scene in place; data = { vv, l: [3 labels], theme, st, hub, dir, seed }. */
(function () {
  'use strict';
  if (window.BillScenes) return;

  var noop = function () {};
  var TAU = Math.PI * 2;
  var S = {};

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function rng(seed) {
    var s = Math.abs(Math.floor(seed)) % 2147483647 || 1;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }
  function fract(x) { return x - Math.floor(x); }

  /* ---------- toolkit ---------- */
  function kit(THREE, scene, P) {
    var k = {}, cache = {};
    k.v = function (x, y, z) { return new THREE.Vector3(x || 0, y || 0, z || 0); };
    k.std = function (color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.6, metalness: 0 }, o || {})); };
    k.S = function (color) { return cache[color] || (cache[color] = k.std(color)); };
    k.flat = function (color, o) { return new THREE.MeshBasicMaterial(Object.assign({ color: color }, o || {})); };
    k.glow = function (color, opacity, additive) {
      var add = additive == null ? P.dark : additive;
      return new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: opacity == null ? 0.8 : opacity, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    };
    k.mix = function (a, b, t) { return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString(); };
    k.mesh = function (geo, mat, x, y, z, parent) {
      var m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
      if (parent) parent.add(m);
      return m;
    };
    k.inst = function (geo, mat, n, parent) {
      var im = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); im.frustumCulled = false;
      if (parent) parent.add(im);
      return im;
    };
    var _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
    k.put = function (im, i, x, y, z, sx, sy, sz, ry, rx, rz) {
      _p.set(x, y, z); _s.set(sx == null ? 1 : sx, sy == null ? (sx == null ? 1 : sx) : sy, sz == null ? (sx == null ? 1 : sx) : sz);
      _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e); _m.compose(_p, _q, _s); im.setMatrixAt(i, _m);
    };
    k.color = function (im, i, hex) { im.setColorAt(i, new THREE.Color(hex)); };
    k.curve = function (pts, closed) {
      return new THREE.CatmullRomCurve3(pts.map(function (p) { return p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2]); }), !!closed);
    };
    k.tube = function (curve, radius, mat, parent, segs, closed) {
      if (Array.isArray(curve)) curve = k.curve(curve);
      var m = new THREE.Mesh(new THREE.TubeGeometry(curve, segs || 48, radius, 8, !!closed), mat);
      if (parent) parent.add(m);
      return m;
    };
    k.arc = function (a, b, lift) { var mid = a.clone().lerp(b, 0.5); mid.y += lift; return new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone()); };
    k.lights = function (mult) {
      var mm = mult == null ? 1 : mult;
      var h = new THREE.HemisphereLight(0xffffff, P.dark ? 0x1d1d2b : 0x8d8a80, (P.dark ? 1.3 : 1.85) * mm);
      var d = new THREE.DirectionalLight(0xffffff, (P.dark ? 1.55 : 1.7) * mm); d.position.set(4, 9, 6);
      scene.add(h); scene.add(d);
    };
    k.disc = function (r, color, parent, y) { var m = k.mesh(new THREE.CircleGeometry(r, 72), k.std(color, { roughness: 1 }), 0, y || 0, 0, parent); m.rotation.x = -Math.PI / 2; return m; };
    k.flat2 = function (w, d, color, parent, x, y, z) { var m = k.mesh(new THREE.PlaneGeometry(w, d), k.S(color), x, (y || 0) + 0.004, z, parent); m.rotation.x = -Math.PI / 2; return m; };
    k.flow = function (curve, n, size, mat, parent, geo) {
      var im = k.inst(geo || new THREE.SphereGeometry(size, 10, 8), mat, n, parent);
      var p = new THREE.Vector3();
      return {
        mesh: im,
        set: function (phase, taper) {
          for (var i = 0; i < n; i++) {
            var u = fract(phase + i / n);
            curve.getPointAt(u, p);
            var sc = taper ? 0.35 + 0.65 * Math.sin(u * Math.PI) : 1;
            k.put(im, i, p.x, p.y, p.z, sc);
          }
          im.instanceMatrix.needsUpdate = true;
        }
      };
    };
    k.people = function (n, colors, parent, scale) {
      var s = scale || 1;
      var im = k.inst(new THREE.CapsuleGeometry(0.055 * s, 0.12 * s, 3, 8), k.std('#ffffff', { roughness: 0.6 }), n, parent);
      for (var i = 0; i < n; i++) k.color(im, i, colors[i % colors.length]);
      var base = 0.115 * s;
      return { mesh: im, set: function (i, x, z, y, sc) { k.put(im, i, x, (y || 0) + base * (sc || 1), z, sc || 1); }, done: function () { im.instanceMatrix.needsUpdate = true; } };
    };
    k.house = function (x, z, w, h, body, roof, parent) {
      var g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
      k.mesh(new THREE.BoxGeometry(w, h, w), k.S(body), 0, h / 2, 0, g);
      var rf = k.mesh(new THREE.ConeGeometry(w * 0.76, w * 0.5, 4), k.S(roof), 0, h + w * 0.25, 0, g);
      rf.rotation.y = Math.PI / 4;
      return g;
    };
    k.tree = function (x, z, s, crown, parent) {
      var g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
      k.mesh(new THREE.CylinderGeometry(0.03 * s, 0.045 * s, 0.3 * s, 6), k.S('#7a5236'), 0, 0.15 * s, 0, g);
      k.mesh(new THREE.SphereGeometry(0.2 * s, 12, 10), k.S(crown), 0, 0.42 * s, 0, g);
      return g;
    };
    k.grid = function (size, div, parent, y) {
      var c1 = k.mix(P.bg, P.lab, P.dark ? 0.18 : 0.14), c2 = k.mix(P.bg, P.lab, P.dark ? 0.08 : 0.07);
      var g = new THREE.GridHelper(size, div, c1, c2); g.position.y = y || 0; g.userData.nofit = true; parent.add(g); return g;
    };
    return k;
  }

  function makeLabel(THREE, text, o) {
    o = o || {};
    var px = 64;
    var font = (o.weight || 600) + ' ' + px + 'px ' + (o.font || 'Inter, "Helvetica Neue", Arial, sans-serif');
    var cv = document.createElement('canvas');
    var g = cv.getContext('2d');
    g.font = font;
    var padX = o.bg ? 30 : 14, padY = o.bg ? 14 : 8;
    var w = Math.ceil(g.measureText(text).width) + padX * 2, h = px + padY * 2 + 8;
    cv.width = w; cv.height = h;
    g.font = font; g.textBaseline = 'middle';
    if (o.bg) { g.fillStyle = o.bg; g.beginPath(); if (g.roundRect) g.roundRect(0, 0, w, h, h / 2); else g.rect(0, 0, w, h); g.fill(); }
    if (o.stroke) { g.lineWidth = 14; g.lineJoin = 'round'; g.strokeStyle = o.stroke; g.strokeText(text, padX, h / 2 + 3); }
    g.fillStyle = o.color || '#ffffff';
    g.fillText(text, padX, h / 2 + 3);
    var tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
    var size = (o.size || 0.26) * 1.3;
    s.scale.set(size * w / h, size, 1);
    s.center.set(o.ax == null ? 0.5 : o.ax, o.ay == null ? 0.5 : o.ay);
    s.renderOrder = 20;
    s.userData.aspect = w / h;
    return s;
  }

  var DEFAULT_THEME = { bg: '#0b1020', ground: '#151d3a', a1: '#4d7bff', a2: '#ff6a3d', soft: '#8da2d8', lab: '#e8edff', dark: true };

  /* ---------- engine ---------- */
  function mount(canvas, opts) {
    opts = opts || {};
    var THREE = window.THREE;
    var onStatus = typeof opts.onStatus === 'function' ? opts.onStatus : noop;
    var stub = { show: noop, destroy: noop };
    if (!canvas) return stub;
    if (!THREE || !THREE.WebGPURenderer) { onStatus('3D library did not load'); return stub; }
    var renderer;
    try { renderer = new THREE.WebGPURenderer({ canvas: canvas, antialias: true, alpha: true, forceWebGL: !!opts.forceWebGL }); }
    catch (e) { onStatus('3D unavailable here'); return stub; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    var camera = new THREE.PerspectiveCamera(34, 1, 0.1, 160);
    var reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    var scene = null, pivot = null, inst = null, fitPts = [], want = null;
    var ready = false, destroyed = false, running = false, visible = true, failed = false;
    var yaw = 0, pitch = 0, vel = 0, dragging = false, lx = 0, ly = 0, idle = 99, swayAmt = 1, t = 0, last = 0, frames = 0;
    var Y = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4();
    var R = new THREE.Vector3(), U = new THREE.Vector3(), F = new THREE.Vector3();

    function dispose(sc) {
      sc.traverse(function (o) {
        if (o.geometry && !o.isSprite) o.geometry.dispose();
        var m = o.material;
        if (m) (Array.isArray(m) ? m : [m]).forEach(function (mm) { if (mm.map) mm.map.dispose(); mm.dispose(); });
      });
    }

    function build(name, data) {
      var def = S[name] || S.network;
      data = data || {};
      var next = new THREE.Scene(), piv = new THREE.Group();
      next.add(piv);
      var c = { THREE: THREE, scene: next, pivot: piv, d: data, r: rng(data.seed || 7) };
      c.P = Object.assign({}, DEFAULT_THEME, data.theme || {});
      c.k = kit(THREE, next, c.P);
      c.night = function (over) { c.P = Object.assign({}, c.P, over); c.k = kit(THREE, next, c.P); return c.P; };
      c.label = function (txt, o) { return makeLabel(THREE, txt, o); };
      c.L = function (i, x, y, z, o) {
        o = o || {};
        var txt = (data.l && data.l[i]) || o.def;
        if (!txt) return null;
        var s = makeLabel(THREE, txt, { color: c.P.lab, stroke: c.P.bg, ax: o.ax, ay: o.ay, size: o.size });
        s.userData.k = (o.size || 0.25) / 0.25;
        if (o.dyn) s.userData.dyn = true;
        s.position.set(x, y, z);
        (o.parent || piv).add(s);
        return s;
      };
      t = reduce ? 6 : 0;
      var made = def(c) || {};
      if (made.update) made.update(t, 0);
      if (scene) dispose(scene);
      scene = next; pivot = piv; inst = made;
      renderer.setClearColor(new THREE.Color(c.P.bg), 1);
      yaw = 0; pitch = 0; vel = 0; swayAmt = 1; idle = 99;
      piv.rotation.set(0, 0, 0);
      fitPts = gather(piv);
      if (!fitPts.length) fitPts = [-1, 0, -1, 1, 1, 1];
      piv.traverse(function (o) { if (o.isSprite) o.userData.home = o.position.clone(); });
      placeCamera();
    }

    /* world-space samples of everything that should stay in frame (skips sprites and nofit decor) */
    function gather(root) {
      var out = [];
      root.updateMatrixWorld(true);
      function corners(b, mw) {
        for (var j = 0; j < 8; j++) { _v.set(j & 1 ? b.max.x : b.min.x, j & 2 ? b.max.y : b.min.y, j & 4 ? b.max.z : b.min.z).applyMatrix4(mw); out.push(_v.x, _v.y, _v.z); }
      }
      (function walk(o) {
        if (!o.visible || o.userData.nofit) return;
        var g = o.geometry;
        if (g && !o.isSprite && g.attributes && g.attributes.position) {
          if (!g.boundingBox) g.computeBoundingBox();
          if (!g.boundingSphere) g.computeBoundingSphere();
          if (o.isInstancedMesh) { for (var i = 0; i < o.count; i++) { o.getMatrixAt(i, _m); _m.premultiply(o.matrixWorld); corners(g.boundingBox, _m); } }
          else if (g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() < 0.7) corners(g.boundingBox, o.matrixWorld);
          else {
            var pos = g.attributes.position, step = Math.max(1, Math.floor(pos.count / 600));
            for (var j = 0; j < pos.count; j += step) { _v.fromBufferAttribute(pos, j).applyMatrix4(o.matrixWorld); out.push(_v.x, _v.y, _v.z); }
          }
        }
        for (var ci = 0; ci < o.children.length; ci++) walk(o.children[ci]);
      })(root);
      return out;
    }

    /* exact perspective fit: the tightest camera along the scene's view direction that keeps every
       sample (geometry, labels as camera-facing rects, extra points) inside the frustum, centred */
    function fit(sprites, f) {
      var tv = Math.tan(camera.fov * Math.PI / 360), a = camera.aspect || 1, m = f.margin || 1.04;
      var kx = tv * a / m, ky = tv / m;
      var sw = inst.rotate === 'sway' ? (inst.sway == null ? 0.2 : inst.sway) : 0;
      var angs = sw ? [0, -sw, sw] : [0], ex = f.extra || [];
      var Ar = -1e9, Al = -1e9, At = -1e9, Ab = -1e9;
      function add(x, y, z) {
        var pr = x * R.x + y * R.y + z * R.z, pu = x * U.x + y * U.y + z * U.z, pf = x * F.x + y * F.y + z * F.z, q;
        q = pr - kx * pf; if (q > Ar) Ar = q;
        q = -pr - kx * pf; if (q > Al) Al = q;
        q = pu - ky * pf; if (q > At) At = q;
        q = -pu - ky * pf; if (q > Ab) Ab = q;
      }
      for (var g = 0; g < angs.length; g++) {
        var ca = Math.cos(angs[g]), sa = Math.sin(angs[g]), i, x, z;
        for (i = 0; i < fitPts.length; i += 3) { x = fitPts[i]; z = fitPts[i + 2]; add(x * ca + z * sa, fitPts[i + 1], -x * sa + z * ca); }
        for (i = 0; i < ex.length; i++) { x = ex[i][0]; z = ex[i][2]; add(x * ca + z * sa, ex[i][1], -x * sa + z * ca); }
        for (i = 0; i < sprites.length; i++) {
          var s = sprites[i]; s.getWorldPosition(_v);
          var px = _v.x * ca + _v.z * sa, py = _v.y, pz = -_v.x * sa + _v.z * ca;
          var w = s.scale.x, h = s.scale.y, x0 = -s.center.x * w, x1 = x0 + w, y0 = -s.center.y * h, y1 = y0 + h;
          add(px + R.x * x0 + U.x * y0, py + R.y * x0 + U.y * y0, pz + R.z * x0 + U.z * y0);
          add(px + R.x * x1 + U.x * y0, py + R.y * x1 + U.y * y0, pz + R.z * x1 + U.z * y0);
          add(px + R.x * x0 + U.x * y1, py + R.y * x0 + U.y * y1, pz + R.z * x0 + U.z * y1);
          add(px + R.x * x1 + U.x * y1, py + R.y * x1 + U.y * y1, pz + R.z * x1 + U.z * y1);
        }
      }
      var cF = Math.min(-(Ar + Al) / (2 * kx), -(At + Ab) / (2 * ky));
      camera.position.set(0, 0, 0).addScaledVector(R, (Ar - Al) / 2).addScaledVector(U, (At - Ab) / 2).addScaledVector(F, cF);
      camera.up.copy(Y);
      camera.lookAt(_w.copy(camera.position).add(F));
      camera.near = 0.1; camera.far = 160;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
    }

    /* labels keep a constant on-screen size (fraction q of canvas height) */
    function size(sprites, q) {
      var tv = Math.tan(camera.fov * Math.PI / 360);
      for (var i = 0; i < sprites.length; i++) {
        var s = sprites[i]; s.getWorldPosition(_v);
        var d = Math.max(0.5, _v.sub(camera.position).dot(F)), h = q * 2 * d * tv * (s.userData.k || 1);
        s.scale.set(h * (s.userData.aspect || 3), h, 1);
      }
    }

    /* push overlapping labels apart vertically, in creation order */
    function declutter(sprites) {
      var tv = Math.tan(camera.fov * Math.PI / 360), a = camera.aspect || 1, uy = Math.max(0.35, U.y), placed = [];
      function rect(s, wp) {
        _v.copy(wp).sub(camera.position);
        var d = Math.max(0.1, _v.dot(F)), x = _v.dot(R) / (d * tv * a), y = _v.dot(U) / (d * tv), w = s.scale.x / (d * tv * a), h = s.scale.y / (d * tv);
        return { x0: x - s.center.x * w, x1: x + (1 - s.center.x) * w, y0: y - s.center.y * h, y1: y + (1 - s.center.y) * h, d: d };
      }
      sprites.forEach(function (s) {
        if (!s.parent) return;
        var wp = s.getWorldPosition(new THREE.Vector3()), r = rect(s, wp), n = 0;
        if (!s.userData.dyn) {
          while (n++ < 14) {
            var hit = null;
            for (var i = 0; i < placed.length; i++) { var p = placed[i]; if (r.x0 < p.x1 && r.x1 > p.x0 && r.y0 < p.y1 && r.y1 > p.y0) { hit = p; break; } }
            if (!hit) break;
            var up = hit.y1 - r.y0 + 0.014, dn = r.y1 - hit.y0 + 0.014;
            wp.y += (up <= dn * 1.2 ? up : -dn) * r.d * tv / uy;
            r = rect(s, wp);
          }
          s.position.copy(s.parent.worldToLocal(wp));
          s.updateMatrixWorld(true);
        }
        placed.push(r);
      });
    }

    function placeCamera() {
      if (!inst || !pivot) return;
      var f = inst.frame || {}, rx = pivot.rotation.x, ry = pivot.rotation.y;
      pivot.rotation.set(0, 0, 0); pivot.updateMatrixWorld(true);
      camera.fov = f.fov || 34;
      var dir = _w.fromArray(f.dir || [0, 0.6, 1]).normalize();
      F.copy(dir).negate(); R.crossVectors(Y, dir).normalize(); U.crossVectors(dir, R).normalize();
      var sprites = [];
      pivot.traverse(function (o) { if (o.isSprite) { if (o.userData.home) o.position.copy(o.userData.home); sprites.push(o); } });
      pivot.updateMatrixWorld(true);
      var q = clamp(27 / Math.max(120, canvas.clientHeight || 420), 0.034, 0.08);
      fit(sprites, f); size(sprites, q);
      fit(sprites, f); size(sprites, q);
      declutter(sprites);
      fit(sprites, f);
      pivot.rotation.set(rx, ry, 0);
    }

    function resize() {
      if (destroyed) return;
      var w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      placeCamera();
      if (ready && !running) drawOnce();
    }

    function stepView(dt) {
      if (!dragging) { vel *= 0.9; yaw += vel; idle += dt; }
      var calm = !dragging && idle > 2.5 && !reduce;
      swayAmt += ((calm ? 1 : 0) - swayAmt) * Math.min(1, dt * 1.5);
      if (inst.rotate === 'spin' && calm) yaw += (inst.spin || 0.08) * dt;
      if (inst.rotate !== 'spin') { yaw = clamp(yaw, -1.1, 1.1); if (idle > 4) yaw *= 1 - Math.min(1, dt * 0.5); }
      if (idle > 4) pitch *= 1 - Math.min(1, dt * 0.8);
      var sway = inst.rotate === 'sway' ? Math.sin(t * 0.25) * (inst.sway || 0.2) * swayAmt : 0;
      pivot.rotation.set(pitch, yaw + sway, 0);
    }

    function frame() {
      var now = performance.now();
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      if (!reduce) t += dt;
      try { stepView(dt); if (inst.update) inst.update(t, dt); } catch (e) { fail(e); return; }
      renderer.render(scene, camera);
      if (opts.capture && ++frames === (opts.captureAt || 30)) capture();
    }
    function capture() {
      var w = canvas.width, h = canvas.height, rt = new THREE.RenderTarget(w, h);
      rt.texture.colorSpace = THREE.SRGBColorSpace;
      renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null);
      renderer.readRenderTargetPixelsAsync(rt, 0, 0, w, h).then(function (px) { opts.capture(px, w, h); rt.dispose(); }, function (e) { opts.capture(null, 0, 0, e); });
    }
    function drawOnce() {
      if (!inst || failed || destroyed) return;
      try { stepView(0); if (inst.update) inst.update(t, 0); } catch (e) { fail(e); return; }
      renderer.render(scene, camera);
    }
    function sync() {
      var go = ready && visible && !destroyed && !failed && !document.hidden && !!scene;
      if (go && !running) { running = true; last = 0; renderer.setAnimationLoop(frame); }
      else if (!go && running) { running = false; renderer.setAnimationLoop(null); }
    }
    function fail(e) {
      failed = true;
      try { console.warn('[BillScenes]', e); } catch (_) {}
      try { renderer.setAnimationLoop(null); } catch (_) {}
      running = false;
      onStatus('3D unavailable here');
    }
    function apply() {
      if (!want || !ready || destroyed) return;
      try { build(want.name, want.data); failed = false; } catch (e) { fail(e); return; }
      frames = 0;
      sync();
      if (!running) drawOnce();
    }

    function down(e) { dragging = true; lx = e.clientX; ly = e.clientY; idle = 0; vel = 0; try { canvas.setPointerCapture(e.pointerId); } catch (_) {} }
    function move(e) {
      if (!dragging) return;
      var dx = e.clientX - lx, dy = e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
      vel = dx * 0.005; yaw += vel; pitch = clamp(pitch + dy * 0.003, -0.28, 0.28); idle = 0;
      if (ready && !running) drawOnce();
    }
    function up(e) { dragging = false; try { canvas.releasePointerCapture(e.pointerId); } catch (_) {} }
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    var ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(function () { resize(); }) : null;
    if (ro) ro.observe(canvas);
    var io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(function (es) { visible = es[es.length - 1].isIntersecting; sync(); }, { threshold: 0 }) : null;
    if (io) io.observe(canvas);
    document.addEventListener('visibilitychange', sync);

    var fonts = (document.fonts && document.fonts.ready) ? Promise.race([document.fonts.ready, new Promise(function (r) { setTimeout(r, 1200); })]) : Promise.resolve();
    Promise.all([renderer.init(), fonts]).then(function () {
      if (destroyed) return;
      ready = true;
      onStatus(renderer.backend && renderer.backend.isWebGPUBackend ? 'Live · WebGPU' : 'Live · WebGL 2 fallback');
      var w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
      renderer.setSize(w, h, false); camera.aspect = w / h;
      apply();
    }).catch(fail);

    return {
      show: function (name, data) { want = { name: name, data: data }; apply(); },
      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        try { renderer.setAnimationLoop(null); } catch (_) {}
        if (ro) ro.disconnect();
        if (io) io.disconnect();
        document.removeEventListener('visibilitychange', sync);
        canvas.removeEventListener('pointerdown', down);
        canvas.removeEventListener('pointermove', move);
        canvas.removeEventListener('pointerup', up);
        canvas.removeEventListener('pointercancel', up);
        if (scene) dispose(scene);
        try { renderer.dispose(); } catch (_) {}
      }
    };
  }

  /* ---------- 1 · festival: effigy, stage, screen, table, market, tree, camp, kit, care ---------- */
  S.festival = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'effigy';
    k.lights(); k.disc(3.4, P.ground, R);
    var cols = [P.a1, P.a2, P.soft, '#ffffff'], upd = [], topY = 1.6;
    var L0 = [0, 1.7, 0], L1 = [1.75, 0.8, 1.75], L2 = [-1.9, 0.6, 2.3];
    var ring = ['effigy', 'camp', 'kit', 'care', 'tree'].indexOf(vv) >= 0, mode = ring ? 'ring' : vv;
    var ink = k.S(P.dark ? '#141019' : '#2b2b30');
    if (vv === 'effigy') {
      k.mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.16, 24), k.S(P.soft), 0, 0.08, 0, R);
      var lat = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.ConeGeometry(0.5, 2.0, 4, 5)), new THREE.LineBasicMaterial({ color: P.soft }));
      lat.position.y = 1.15; R.add(lat);
      var fig = new THREE.Group(); fig.position.y = 2.28; R.add(fig);
      var fm = k.glow(P.a1, 0.95);
      k.mesh(new THREE.CapsuleGeometry(0.09, 0.3, 4, 10), fm, 0, 0, 0, fig);
      k.mesh(new THREE.SphereGeometry(0.09, 14, 10), fm, 0, 0.3, 0, fig);
      var armL = k.mesh(new THREE.CapsuleGeometry(0.035, 0.3, 3, 8), fm, -0.17, 0.12, 0, fig);
      var armR = k.mesh(new THREE.CapsuleGeometry(0.035, 0.3, 3, 8), fm, 0.17, 0.12, 0, fig);
      var halo = k.mesh(new THREE.SphereGeometry(0.55, 20, 14), k.glow(P.a1, 0.14), 0, 2.32, 0, R);
      upd.push(function (t) { var w = 0.5 + 0.5 * Math.sin(t * 2); fm.opacity = 0.7 + 0.3 * w; halo.scale.setScalar(1 + 0.12 * w); armL.rotation.z = 0.9 + 0.25 * Math.sin(t * 1.5); armR.rotation.z = -0.9 - 0.25 * Math.sin(t * 1.5); });
      L0 = [0, 3.0, 0]; topY = 3.0;
    } else if (vv === 'stage') {
      k.mesh(new THREE.BoxGeometry(2.2, 0.3, 1.1), k.S(P.soft), 0, 0.15, -1.25, R);
      k.mesh(new THREE.BoxGeometry(2.3, 1.25, 0.08), k.S(P.a1), 0, 0.92, -1.8, R);
      [-1.15, 1.15].forEach(function (x) { k.mesh(new THREE.BoxGeometry(0.07, 1.9, 0.07), ink, x, 0.95, -0.72, R); k.mesh(new THREE.BoxGeometry(0.34, 0.6, 0.3), ink, x * 1.13, 0.3, -0.45, R); });
      k.mesh(new THREE.BoxGeometry(2.38, 0.07, 0.07), ink, 0, 1.9, -0.72, R);
      var beams = [-0.7, 0, 0.7].map(function (x, i) {
        var g = new THREE.Group(); g.position.set(x, 1.86, -0.72); R.add(g);
        k.mesh(new THREE.ConeGeometry(0.32, 1.6, 20, 1, true), k.glow(i === 1 ? P.a2 : P.a1, 0.16), 0, -0.8, 0, g);
        return g;
      });
      var perf = k.mesh(new THREE.CapsuleGeometry(0.07, 0.18, 4, 10), k.S(P.a2), 0, 0.46, -1.2, R);
      upd.push(function (t) { beams.forEach(function (g, i) { g.rotation.z = Math.sin(t * 0.9 + i * 2) * 0.35; g.rotation.x = 0.25 + Math.sin(t * 0.7 + i) * 0.12; }); perf.position.y = 0.46 + Math.abs(Math.sin(t * 3)) * 0.06; });
      L0 = [0, 2.25, -1.3]; L1 = [1.9, 0.75, 1.4]; L2 = [-2.3, 0.6, 1.9]; topY = 2.3;
    } else if (vv === 'screen') {
      var scrMat = k.flat(P.a1);
      k.mesh(new THREE.PlaneGeometry(2.6, 1.45), scrMat, 0, 1.3, -1.6, R);
      [-1.35, 1.35].forEach(function (x) { k.mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.05, 8), ink, x, 1.02, -1.63, R); });
      k.mesh(new THREE.BoxGeometry(0.28, 0.2, 0.32), k.S(P.soft), 0, 0.55, 1.9, R);
      var beam = k.mesh(new THREE.CylinderGeometry(0.06, 1.1, 3.58, 20, 1, true), k.glow(P.soft, 0.08), 0, 0.92, 0.15, R);
      beam.rotation.x = Math.PI / 2 + 0.21;
      var sc = [P.a1, P.a2, P.soft];
      upd.push(function (t) { scrMat.color.set(sc[Math.floor(t / 1.6) % 3]); });
      L0 = [0, 2.35, -1.6]; L1 = [1.55, 0.55, 0.9]; L2 = [-2.3, 0.6, 2.0]; topY = 2.4;
    } else if (vv === 'table') {
      var top = k.S(P.soft);
      k.mesh(new THREE.BoxGeometry(3.0, 0.07, 0.62), top, 0, 0.47, 0, R);
      [-1.4, 1.4].forEach(function (x) { [-0.25, 0.25].forEach(function (z) { k.mesh(new THREE.BoxGeometry(0.05, 0.45, 0.05), top, x, 0.22, z, R); }); });
      var plateG = new THREE.CylinderGeometry(0.085, 0.085, 0.012, 16), plateM = k.S('#ffffff'), candles = [];
      for (var i = 0; i < 8; i++) {
        var x = -1.3 + i * 0.37;
        k.mesh(plateG, plateM, x, 0.51, -0.17, R); k.mesh(plateG, plateM, x, 0.51, 0.17, R);
        if (i % 2 === 0) candles.push(k.mesh(new THREE.SphereGeometry(0.035, 10, 8), k.glow(P.a2, 0.95), x + 0.18, 0.56, 0, R));
      }
      upd.push(function (t) { candles.forEach(function (m, i) { m.scale.setScalar(0.8 + 0.3 * Math.abs(Math.sin(t * 5 + i))); }); });
      L0 = [0, 1.1, -0.1]; L1 = [-1.95, 0.85, 0]; L2 = [2.2, 0.7, 2.1];
    } else if (vv === 'market') {
      k.flat2(5.6, 0.95, P.dark ? k.mix(P.ground, '#000000', 0.35) : k.mix(P.ground, '#ffffff', 0.4), R, 0, 0, 0);
      var bodyM = k.S(k.mix(P.soft, P.ground, 0.3));
      [-1, 1].forEach(function (side) {
        for (var i = 0; i < 6; i++) {
          var x = -2.2 + i * 0.88;
          k.mesh(new THREE.BoxGeometry(0.62, 0.42, 0.5), bodyM, x, 0.21, side * 0.85, R);
          var aw = k.mesh(new THREE.BoxGeometry(0.72, 0.04, 0.42), k.S(cols[(i + (side > 0 ? 1 : 0)) % 3]), x, 0.52, side * 0.7, R);
          aw.rotation.x = side * 0.35;
        }
      });
      var bulbs = k.inst(new THREE.SphereGeometry(0.035, 10, 8), k.glow(P.a2, 0.95), 4 * 9, R);
      upd.push(function (t) {
        var n = 0;
        [-1.75, -0.6, 0.6, 1.75].forEach(function (x, li) {
          for (var b = 0; b < 9; b++) { var u = b / 8, z = lerp(-0.9, 0.9, u), y = 0.86 - Math.sin(u * Math.PI) * 0.2; k.put(bulbs, n++, x, y, z, 0.7 + 0.45 * Math.abs(Math.sin(t * 2.5 + b * 0.9 + li))); }
        });
        bulbs.instanceMatrix.needsUpdate = true;
      });
      L0 = [-1.76, 0.98, -0.85]; L1 = [1.76, 0.98, 0.85]; L2 = [0, 1.12, -0.2]; topY = 1.2;
    } else if (vv === 'tree') {
      k.mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.1, 12), k.S('#7a5236'), 0, 0.55, 0, R);
      [[0, 1.45, 0, 0.7], [0.45, 1.25, 0.2, 0.5], [-0.42, 1.28, -0.15, 0.52], [0.05, 1.2, -0.45, 0.5]].forEach(function (q) { k.mesh(new THREE.SphereGeometry(q[3], 18, 14), k.S(P.a1), q[0], q[1], q[2], R); });
      var fruit = k.inst(new THREE.SphereGeometry(0.06, 10, 8), k.S(P.a2), 22, R);
      for (var f = 0; f < 22; f++) { var a = r() * TAU, el = r() * 1.1; k.put(fruit, f, Math.cos(a) * 0.62 * Math.cos(el - 0.4), 1.35 + Math.sin(el - 0.4) * 0.55, Math.sin(a) * 0.62 * Math.cos(el - 0.4)); }
      L0 = [0, 2.4, 0]; topY = 2.4;
    } else if (vv === 'camp') {
      k.mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.0, 8), ink, 0, 1.0, 0, R);
      var flag = k.mesh(new THREE.PlaneGeometry(0.7, 0.42), k.std(P.a1, { side: THREE.DoubleSide }), 0.36, 1.75, 0, R);
      upd.push(function (t) { flag.rotation.y = Math.sin(t * 2.2) * 0.35; });
      L0 = [0, 2.3, 0]; topY = 2.3;
    } else if (vv === 'kit') {
      var box = k.mesh(new THREE.BoxGeometry(1.8, 0.78, 0.76), k.S(P.a1), 0, 0.39, 0, R);
      for (var s2 = 0; s2 < 9; s2++) k.mesh(new THREE.BoxGeometry(0.04, 0.7, 0.78), k.S(k.mix(P.a1, '#000000', 0.18)), -0.8 + s2 * 0.2, 0.39, 0, R);
      var pnl = k.mesh(new THREE.BoxGeometry(1.4, 0.04, 0.6), k.std('#1c2f6e', { roughness: 0.3, metalness: 0.4 }), 0, 0.86, 0, R); pnl.rotation.x = -0.25;
      k.mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.6, 18), k.S('#4aa3ff'), -1.3, 0.3, 0.4, R);
      k.mesh(new THREE.BoxGeometry(0.22, 0.32, 0.22), k.S(P.soft), 1.25, 0.16, 0.45, R);
      L0 = [0, 1.35, 0]; L2 = [-1.35, 0.95, 0.45]; topY = 1.4;
    } else if (vv === 'care') {
      k.mesh(new THREE.SphereGeometry(0.95, 28, 14, 0, TAU, 0, Math.PI / 2), k.std('#ffffff', { roughness: 0.5 }), 0, 0, 0, R);
      var edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.96, 1)), new THREE.LineBasicMaterial({ color: P.a1 }));
      R.add(edges);
      var cut = k.mesh(new THREE.CircleGeometry(1.2, 32), k.S(P.ground), 0, -0.001, 0, R); cut.rotation.x = -Math.PI / 2;
      var pulse = k.mesh(new THREE.TorusGeometry(1.05, 0.02, 8, 64), k.glow(P.a1, 0.7), 0, 0.03, 0, R); pulse.rotation.x = -Math.PI / 2;
      upd.push(function (t) { var w = (t % 2) / 2; pulse.scale.setScalar(1 + w * 0.6); pulse.material.opacity = 0.7 * (1 - w); });
      L0 = [0, 1.35, 0]; topY = 1.4;
    }
    var ringPts = [];
    if (ring) {
      var tentG = new THREE.ConeGeometry(0.2, 0.34, 6), domeG = new THREE.SphereGeometry(0.21, 14, 8, 0, TAU, 0, Math.PI / 2);
      var careCols = ['#ffffff', '#4aa3ff', P.soft];
      for (var ti = 0; ti < 16; ti++) {
        var ta = ti / 16 * TAU + (r() - 0.5) * 0.18, rad = 2.35 + (r() - 0.5) * 0.35, tx = Math.cos(ta) * rad, tz = Math.sin(ta) * rad;
        var col = vv === 'care' ? careCols[ti % 3] : cols[ti % 4];
        if (ti % 3 === 0) k.mesh(domeG, k.S(col), tx, 0, tz, R); else k.mesh(tentG, k.S(col), tx, 0.17, tz, R);
        if (vv === 'camp' && ti % 2 === 0) { k.mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.6, 4), ink, tx, 0.3, tz, R); k.mesh(new THREE.PlaneGeometry(0.16, 0.1), k.std(cols[(ti / 2) % 3], { side: THREE.DoubleSide }), tx + 0.08, 0.54, tz, R); }
        ringPts.push([tx, tz]);
      }
      if (vv === 'kit') {
        var kc = k.glow(P.a2, 0.8);
        [1, 5, 9, 13].forEach(function (pi, q) { var p0 = ringPts[pi], cur = k.arc(v(0, 0.5, 0), v(p0[0], 0.25, p0[1]), 0.4); k.tube(cur, 0.01, k.glow(P.a2, 0.45), R, 24); var fl = k.flow(cur, 4, 0.04, kc, R); upd.push(function (t) { fl.set(t * 0.35 + q * 0.2); }); });
      }
      if (P.dark && vv !== 'care') {
        var lan = k.inst(new THREE.SphereGeometry(0.045, 10, 8), k.glow(P.a2, 0.9), 16, R);
        upd.push(function (t) { ringPts.forEach(function (p, i) { k.put(lan, i, p[0] * 0.93, 0.55, p[1] * 0.93, 0.6 + 0.5 * Math.abs(Math.sin(t * 2 + i * 1.7))); }); lan.instanceMatrix.needsUpdate = true; });
      }
      var p2 = ringPts[2]; L1 = [p2[0], 0.75, p2[1]];
    }
    var nP = mode === 'ring' ? 46 : mode === 'screen' ? 28 : mode === 'table' ? 24 : mode === 'stage' ? 42 : 36;
    var crowd = k.people(nP, [P.soft, P.a1, P.a2, '#ffffff'], R), seeds = [];
    for (var pi = 0; pi < nP; pi++) seeds.push([r(), r(), r()]);
    upd.push(function (t) {
      for (var i = 0; i < nP; i++) {
        var s = seeds[i], x = 0, z = 0, y = 0;
        if (mode === 'ring') { var a = s[0] * TAU + t * (0.05 + 0.1 * s[1]) * (s[2] < 0.5 ? 1 : -1), rr = 1.2 + s[1] * 0.75 + (vv === 'care' ? 0.15 : 0); x = Math.cos(a) * rr; z = Math.sin(a) * rr; }
        else if (mode === 'stage') { x = (s[0] - 0.5) * 2.8; z = 0.1 + s[1] * 2.0; y = Math.abs(Math.sin(t * 3 + s[2] * 6)) * 0.05; }
        else if (mode === 'screen') { x = -1.2 + (i % 7) * 0.4; z = 0.25 + Math.floor(i / 7) * 0.38; }
        else if (mode === 'table') {
          if (i < 16) { x = -1.3 + (i % 8) * 0.37; z = i < 8 ? -0.43 : 0.43; }
          else { var u = fract(t * 0.08 + (i - 16) / 8); x = lerp(2.9, 1.55, u); z = lerp(2.5, 0.62, u); }
        } else { x = fract(s[0] + t * (0.03 + 0.04 * s[1]) * (s[2] < 0.5 ? 1 : -1)) * 5.4 - 2.7; z = (s[1] - 0.5) * 0.55; }
        crowd.set(i, x, z, y);
      }
      crowd.done();
    });
    c.L(0, L0[0], L0[1], L0[2]); c.L(1, L1[0], L1[1], L1[2]); c.L(2, L2[0], L2[1], L2[2]);
    return {
      frame: { min: [-3.4, 0, -3.4], max: [3.4, topY + 0.35, 3.4], dir: [0, 0.8, 1], fov: 34, margin: 1.02 },
      rotate: 'sway', sway: 0.18,
      update: function (t, dt) { for (var i = 0; i < upd.length; i++) upd[i](t, dt); }
    };
  };

  /* ---------- 2 · blocks: a neighborhood with one feature kit ---------- */
  S.blocks = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'pin';
    var night = vv === 'lamp';
    if (night) { P = c.night({ bg: '#0b1124', ground: '#1f2945', soft: '#8090b8', lab: '#eef2ff', dark: true }); k = c.k; }
    k.lights(night ? 0.55 : 1);
    var G = 7, SZ = 0.68, half = (G - 1) * SZ / 2, RC = 3, upd = [];
    function pos(i, j, y) { return v(i * SZ - half, y || 0, j * SZ - half); }
    function road(i, j) { return i === RC || j === RC; }
    var g1 = P.ground, g2 = k.mix(P.ground, '#000000', 0.08), roadC = night ? '#2b2f3a' : '#5d6672';
    var spots = [];
    for (var i = 0; i < G; i++) for (var j = 0; j < G; j++) if (!road(i, j)) spots.push([i, j]);
    for (var s = spots.length - 1; s > 0; s--) { var q = Math.floor(r() * (s + 1)), tmp = spots[s]; spots[s] = spots[q]; spots[q] = tmp; }
    var nFeat = { green: 9, fruit: 8, bench: 5, gym: 3, bin: 4, reach: 6, zone: 0, toy: 0, mural: 0, tag: 0, roof: 0, bike: 1, lamp: 0 }[vv] || 4;
    var feat = spots.slice(0, nFeat), homes = spots.slice(nFeat, nFeat + 18);
    var key = {}; feat.forEach(function (q) { key[q[0] + ',' + q[1]] = 'f'; });
    var zoneT = function (i, j) { return vv === 'zone' && i >= 4 && j <= 2; }, compT = function (i, j) { return vv === 'zone' && i <= 2 && j >= 4; };
    var tiles = k.inst(new THREE.BoxGeometry(SZ * 0.97, 0.1, SZ * 0.97), k.std('#ffffff', { roughness: 0.92 }), G * G, R), n = 0;
    for (i = 0; i < G; i++) for (j = 0; j < G; j++) {
      var tp = pos(i, j, -0.05); k.put(tiles, n, tp.x, tp.y, tp.z);
      var col = road(i, j) ? roadC : (vv === 'green' && key[i + ',' + j]) ? k.mix(P.a1, '#ffffff', 0.25) : zoneT(i, j) ? k.mix(P.a1, g1, 0.55) : compT(i, j) ? k.mix(P.soft, g1, 0.4) : ((i + j) % 2 ? g1 : g2);
      k.color(tiles, n++, col);
    }
    var dash = k.inst(new THREE.BoxGeometry(0.2, 0.012, 0.035), k.flat(night ? '#9aa3b5' : '#eef1f4'), G * 2, R);
    var yq = Math.PI / 2;
    for (var d = 0; d < G; d++) { var a1 = pos(RC, d, 0.006); k.put(dash, d, a1.x, a1.y, a1.z, 1, 1, 1, yq); var a2 = pos(d, RC, 0.006); k.put(dash, G + d, a2.x, a2.y, a2.z); }
    var bodies = [], bodyM = night ? '#3a3f52' : k.mix(P.soft, '#ffffff', 0.4);
    homes.forEach(function (h, hi) {
      if (vv === 'zone' && (zoneT(h[0], h[1]) || compT(h[0], h[1])) && hi % 2) return;
      var ht = 0.25 + r() * 0.75, hp = pos(h[0], h[1], 0);
      var roofC = night ? '#232634' : (hi % 3 ? P.a2 : k.mix(P.a1, '#000000', 0.15));
      if (vv === 'roof') roofC = '#3a3f48';
      var b = k.mesh(new THREE.BoxGeometry(0.42, ht, 0.42), k.S(bodyM), hp.x, ht / 2, hp.z, R);
      if (vv !== 'roof') { var rf = k.mesh(new THREE.ConeGeometry(0.32, 0.18, 4), k.S(roofC), hp.x, ht + 0.09, hp.z, R); rf.rotation.y = Math.PI / 4; }
      bodies.push({ p: hp, h: ht, m: b });
    });
    var fp = feat.map(function (q) { return pos(q[0], q[1], 0); });
    var L0 = fp[0] ? [fp[0].x, 1.0, fp[0].z] : [0, 1, 0], L1 = fp[1] ? [fp[1].x, 0.95, fp[1].z] : [1, 1, 1], L2 = [pos(RC, 6).x, 0.45, pos(RC, 6).z];
    if (vv === 'mural') {
      var tall = bodies.slice().sort(function (a, b) { return b.h - a.h; }).slice(0, 5);
      var murals = [];
      tall.forEach(function (b, bi) {
        var g = new THREE.Group(); g.position.set(b.p.x, 0, b.p.z + 0.215); R.add(g);
        for (var st = 0; st < 3; st++) { var m = k.mesh(new THREE.BoxGeometry(0.13, b.h * 0.82, 0.012), k.S([P.a1, P.a2, P.soft][(st + bi) % 3]), -0.135 + st * 0.135, b.h * 0.41 + 0.02, 0, g); m.userData.h = b.h; murals.push({ m: m, ph: bi * 0.7 + st * 0.2, h: b.h }); }
      });
      upd.push(function (t) { murals.forEach(function (o) { var f = 0.15 + 0.85 * ease(fract(t / 7 + o.ph / 7) * 1.6); o.m.scale.y = f; o.m.position.y = o.h * 0.41 * f + 0.02; }); });
      L0 = [tall[0].p.x, tall[0].h + 0.45, tall[0].p.z + 0.2]; L1 = [tall[2].p.x, tall[2].h + 0.45, tall[2].p.z + 0.2];
    } else if (vv === 'gym') {
      var gyms = [];
      fp.forEach(function (p, gi) {
        var post = k.S(P.a1);
        k.mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), post, p.x - 0.18, 0.25, p.z, R); k.mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), post, p.x + 0.18, 0.25, p.z, R);
        var bar = k.mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.4, 8), post, p.x, 0.5, p.z, R); bar.rotation.z = Math.PI / 2;
        gyms.push(k.mesh(new THREE.CapsuleGeometry(0.05, 0.13, 3, 8), k.S(P.a2), p.x, 0.3, p.z, R));
      });
      upd.push(function (t) { gyms.forEach(function (m, i) { m.position.y = 0.24 + Math.abs(Math.sin(t * 2.2 + i)) * 0.1; }); });
    } else if (vv === 'green' || vv === 'fruit') {
      var flowers = k.inst(new THREE.SphereGeometry(0.025, 8, 6), k.std('#ffffff'), vv === 'green' ? 90 : 1, R);
      fp.forEach(function (p, fi) {
        var tr = k.tree(p.x + (vv === 'green' ? 0.12 : 0), p.z, vv === 'green' ? 0.9 : 1.15, vv === 'green' ? k.mix(P.a1, '#000000', 0.2) : P.a1, R);
        if (vv === 'fruit') { for (var fr = 0; fr < 6; fr++) { var fa = fr / 6 * TAU; k.mesh(new THREE.SphereGeometry(0.035, 8, 6), k.S(P.a2), p.x + Math.cos(fa) * 0.2, 0.5 + (fr % 2) * 0.08, p.z + Math.sin(fa) * 0.2, R); } }
        else for (var fl = 0; fl < 10; fl++) { k.put(flowers, fi * 10 + fl, p.x + (r() - 0.5) * 0.55, 0.03, p.z + (r() - 0.5) * 0.55); k.color(flowers, fi * 10 + fl, [P.a2, '#ffffff', '#ffd23f'][fl % 3]); }
      });
      if (vv === 'fruit') { for (var ft = 0; ft < 5; ft++) { var sp = pos(ft < 3 ? RC - 0.5 : RC + 0.5, ft * 1.4 + 0.3, 0); k.tree(sp.x, sp.z, 0.8, P.a1, R); } }
    } else if (vv === 'reach') {
      var home = fp[0], ringM = k.mesh(new THREE.TorusGeometry(1.55, 0.025, 8, 96), k.glow(P.a1, 0.85, false), home.x, 0.06, home.z, R); ringM.rotation.x = -Math.PI / 2;
      k.mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 32), k.S(P.a1), home.x, 0.02, home.z, R);
      var pins = [], walker = k.mesh(new THREE.CapsuleGeometry(0.05, 0.12, 3, 8), k.S(P.a1), home.x, 0.12, home.z, R);
      fp.slice(1).forEach(function (p) { if (p.distanceTo(home) > 1.5) p.lerp(home, 0.35); k.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), k.S('#333333'), p.x, 0.25, p.z, R); pins.push(k.mesh(new THREE.SphereGeometry(0.07, 14, 10), k.S(P.a2), p.x, 0.52, p.z, R)); });
      upd.push(function (t) { var idx = Math.floor(t / 3) % pins.length, u = (t % 3) / 3, tgt = pins[idx].position, w = Math.sin(u * Math.PI); walker.position.set(lerp(home.x, tgt.x, w), 0.12, lerp(home.z, tgt.z, w)); ringM.scale.setScalar(1 + 0.03 * Math.sin(t * 2)); });
      L0 = [home.x, 0.7, home.z]; L1 = [pins[0].position.x, 0.85, pins[0].position.z]; L2 = [home.x + 1.1, 0.35, home.z + 1.1];
    } else if (vv === 'lamp') {
      var lamps = [], cones = [];
      for (var lp = 0; lp < G; lp += 2) {
        [[RC + 0.42, lp], [lp, RC + 0.42]].forEach(function (q, qi) {
          var p = pos(q[0], q[1], 0); p.x += qi ? 0 : 0; k.mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.5, 6), k.S('#596173'), p.x, 0.25, p.z, R);
          k.mesh(new THREE.ConeGeometry(0.07, 0.06, 12, 1, true), k.S('#20242e'), p.x, 0.5, p.z, R);
          var cn = k.mesh(new THREE.ConeGeometry(0.2, 0.47, 16, 1, true), k.glow(P.a2, 0.22, true), p.x, 0.26, p.z, R); cones.push(cn);
        });
      }
      var stars = k.inst(new THREE.SphereGeometry(0.02, 6, 4), k.flat('#ffffff'), 180, R), sr = rng(3);
      stars.userData.nofit = true;
      for (var st2 = 0; st2 < 180; st2++) { var sx2 = -4.8 + sr() * 5.6, sz2 = -4.8 + sr() * 5.6; if (sx2 + sz2 > -2.4) { sx2 -= 2.4; sz2 -= 2.4; } k.put(stars, st2, sx2, 1.1 + sr() * 2.4, sz2, 0.6 + sr() * 1.3); }
      bodies.forEach(function (b, bi) { if (bi % 3 === 2) return; k.mesh(new THREE.BoxGeometry(0.1, 0.07, 0.012), k.glow('#ffd27a', 0.95, false), b.p.x, b.h * 0.62, b.p.z + 0.213, R); k.mesh(new THREE.BoxGeometry(0.012, 0.07, 0.1), k.glow('#ffd27a', 0.85, false), b.p.x + 0.213, b.h * 0.45, b.p.z, R); });
      upd.push(function (t) { cones.forEach(function (m, i) { m.material.opacity = 0.18 + 0.06 * Math.sin(t * 1.3 + i); }); });
      L0 = [pos(RC + 0.42, 2).x, 0.85, pos(RC, 2).z]; L1 = [-2.0, 2.3, -2.0]; L2 = [pos(1, 5).x, 0.95, pos(1, 5).z];
    } else if (vv === 'bike') {
      var dock = pos(RC + 0.42, RC + 0.42, 0);
      k.mesh(new THREE.BoxGeometry(0.5, 0.06, 0.12), k.S(P.a1), dock.x, 0.08, dock.z, R);
      var bikes = [];
      for (var bk = 0; bk < 4; bk++) {
        var bg = new THREE.Group(); R.add(bg);
        k.mesh(new THREE.BoxGeometry(0.2, 0.05, 0.07), k.S(P.a1), 0, 0.1, 0, bg);
        k.mesh(new THREE.BoxGeometry(0.11, 0.09, 0.1), k.S(P.a2), 0.08, 0.16, 0, bg);
        [-0.08, 0.09].forEach(function (wx) { var w = k.mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 14), k.S('#1d1d1d'), wx, 0.05, 0, bg); });
        k.mesh(new THREE.CapsuleGeometry(0.03, 0.08, 3, 6), k.S('#ffffff'), -0.05, 0.22, 0, bg);
        bikes.push({ g: bg, ph: bk / 4, axis: bk % 2 });
      }
      upd.push(function (t) {
        bikes.forEach(function (b) {
          var u = fract(t * 0.06 + b.ph), s2 = lerp(-half - 0.3, half + 0.3, u), off = 0.15 * (b.ph < 0.5 ? 1 : -1);
          if (b.axis) { b.g.position.set(s2, 0, half - RC * SZ + off); b.g.rotation.y = 0; } else { b.g.position.set(-half + RC * SZ + off, 0, s2); b.g.rotation.y = -Math.PI / 2; }
        });
      });
      L0 = [0.6, 0.65, 0.35]; L1 = [dock.x, 0.55, dock.z + 0.3]; L2 = [pos(RC, 5.6).x, 0.55, pos(RC, 5.6).z];
    } else if (vv === 'tag') {
      var tagged = bodies.slice(0, 6), yard = fp[0] || pos(0, 0, 0);
      tagged.forEach(function (b) { k.mesh(new THREE.BoxGeometry(0.14, 0.09, 0.012), k.glow(P.a1, 0.95, false), b.p.x, b.h * 0.6, b.p.z + 0.22, R); });
      var stack = k.inst(new THREE.BoxGeometry(0.16, 0.06, 0.1), k.std('#ffffff'), 12, R);
      for (var sb = 0; sb < 12; sb++) { k.put(stack, sb, yard.x + ((sb % 3) - 1) * 0.17, 0.03 + Math.floor(sb / 3) * 0.065, yard.z); k.color(stack, sb, [P.a2, P.soft, '#c9b38a'][sb % 3]); }
      var src = tagged[0].p, cur2 = k.arc(v(src.x, tagged[0].h, src.z), v(yard.x, 0.35, yard.z), 0.8), fl2 = k.flow(cur2, 4, 0.05, k.S(P.a2), R, new THREE.BoxGeometry(0.09, 0.05, 0.06));
      upd.push(function (t) { fl2.set(t * 0.22); });
      L0 = [tagged[1].p.x, tagged[1].h + 0.4, tagged[1].p.z + 0.2]; L1 = [yard.x, 0.65, yard.z];
    } else if (vv === 'bin') {
      var garden = fp[0], binsP = fp.slice(1);
      for (var gb = 0; gb < 8; gb++) k.mesh(new THREE.ConeGeometry(0.05, 0.14, 6), k.S(k.mix(P.a1, '#000000', 0.1)), garden.x + ((gb % 4) - 1.5) * 0.12, 0.07, garden.z + (gb < 4 ? -0.1 : 0.1), R);
      binsP.forEach(function (p, bi) {
        k.mesh(new THREE.BoxGeometry(0.16, 0.17, 0.12), k.S(P.a1), p.x, 0.085, p.z, R);
        var b = bodies[bi], c1 = k.arc(v(b.p.x, 0.2, b.p.z), v(p.x, 0.2, p.z), 0.25), c2 = k.arc(v(p.x, 0.2, p.z), v(garden.x, 0.1, garden.z), 0.45);
        var f1 = k.flow(c1, 3, 0.03, k.S(P.a2), R), f2 = k.flow(c2, 3, 0.035, k.S(k.mix(P.a1, '#3b2a1a', 0.5)), R);
        upd.push(function (t) { f1.set(t * 0.3 + bi * 0.2); f2.set(t * 0.18 + bi * 0.1); });
      });
      L0 = [binsP[0].x, 0.55, binsP[0].z]; L1 = [garden.x, 0.6, garden.z]; L2 = [bodies[2].p.x, bodies[2].h + 0.4, bodies[2].p.z];
    } else if (vv === 'roof') {
      var hot = [];
      bodies.forEach(function (b, bi) {
        var kind = bi % 5 < 3 ? 'cool' : bi % 5 === 3 ? 'green' : 'hot';
        k.mesh(new THREE.BoxGeometry(0.43, 0.03, 0.43), k.S(kind === 'cool' ? '#ffffff' : kind === 'green' ? P.a1 : '#2f333b'), b.p.x, b.h + 0.016, b.p.z, R);
        if (kind === 'green') for (var gg = 0; gg < 4; gg++) k.mesh(new THREE.SphereGeometry(0.05, 8, 6), k.S(k.mix(P.a1, '#000000', 0.2)), b.p.x + ((gg % 2) - 0.5) * 0.2, b.h + 0.05, b.p.z + (gg < 2 ? -0.1 : 0.1), R);
        if (kind === 'hot') hot.push(b);
        b.kind = kind;
      });
      var heat = k.inst(new THREE.SphereGeometry(0.03, 8, 6), k.glow(P.a2, 0.6, false), hot.length * 4, R);
      upd.push(function (t) { hot.forEach(function (b, hi) { for (var q2 = 0; q2 < 4; q2++) { var u = fract(t * 0.35 + q2 / 4 + hi * 0.13); k.put(heat, hi * 4 + q2, b.p.x + Math.sin(u * 9 + q2) * 0.08, b.h + 0.05 + u * 0.7, b.p.z, 1 - u * 0.6); } }); heat.instanceMatrix.needsUpdate = true; });
      var cool = bodies.filter(function (b) { return b.kind === 'cool'; })[0], green = bodies.filter(function (b) { return b.kind === 'green'; })[0], hb = hot[0] || bodies[0];
      L0 = [cool.p.x, cool.h + 0.35, cool.p.z]; L1 = [green.p.x, green.h + 0.35, green.p.z]; L2 = [hb.p.x, hb.h + 0.95, hb.p.z];
    } else if (vv === 'bench') {
      fp.forEach(function (p, bi) {
        var bx = p.x, bz = p.z;
        k.mesh(new THREE.BoxGeometry(0.32, 0.04, 0.11), k.S(P.a2), bx, 0.13, bz, R);
        k.mesh(new THREE.BoxGeometry(0.32, 0.1, 0.03), k.S(P.a2), bx, 0.2, bz - 0.05, R);
        if (bi % 2 === 0) { k.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 6), k.S('#444444'), bx + 0.18, 0.27, bz, R); k.mesh(new THREE.ConeGeometry(0.3, 0.12, 16), k.S(P.a1), bx + 0.18, 0.58, bz, R); }
        else k.tree(bx + 0.2, bz - 0.15, 1.0, P.a1, R);
        k.mesh(new THREE.CapsuleGeometry(0.045, 0.1, 3, 8), k.S('#ffffff'), bx - 0.06, 0.24, bz + 0.02, R);
      });
      L1 = [fp[1].x + 0.2, 0.95, fp[1].z];
    } else if (vv === 'toy') {
      var seg = [pos(RC, 0), pos(RC, 2)];
      [seg[0].z - 0.25, seg[1].z + 0.25].forEach(function (z) { for (var bb = 0; bb < 3; bb++) k.mesh(new THREE.BoxGeometry(0.16, 0.12, 0.04), k.S(bb % 2 ? '#ffffff' : P.a2), seg[0].x - 0.2 + bb * 0.2, 0.1, z, R); });
      for (var ch = 0; ch < 6; ch++) k.mesh(new THREE.BoxGeometry(0.12, 0.006, 0.12), k.S([P.a1, P.a2, '#ffd23f'][ch % 3]), seg[0].x + (ch % 2 ? 0.12 : -0.12), 0.004, seg[0].z + 0.1 + ch * 0.18, R);
      var kids = k.people(6, [P.a1, P.a2, '#ffffff'], R, 0.8), balls = [];
      for (var bl = 0; bl < 3; bl++) balls.push(k.mesh(new THREE.SphereGeometry(0.05, 12, 10), k.S(['#ffd23f', P.a1, P.a2][bl]), seg[0].x, 0.05, seg[0].z + 0.5 + bl * 0.3, R));
      upd.push(function (t) {
        for (var q3 = 0; q3 < 6; q3++) kids.set(q3, seg[0].x + Math.sin(t * 1.2 + q3 * 1.7) * 0.2, seg[0].z + 0.15 + q3 * 0.22 + Math.cos(t + q3) * 0.05, Math.abs(Math.sin(t * 4 + q3)) * 0.08, 0.8);
        kids.done();
        balls.forEach(function (b, bi) { b.position.y = 0.05 + Math.abs(Math.sin(t * 3 + bi * 2)) * 0.35; b.position.x = seg[0].x + Math.sin(t * 0.9 + bi * 2) * 0.22; });
      });
      L0 = [seg[0].x, 0.75, (seg[0].z + seg[1].z) / 2]; L1 = [seg[0].x, 0.45, seg[1].z + 0.35]; L2 = [bodies[0].p.x, bodies[0].h + 0.4, bodies[0].p.z];
    } else if (vv === 'zone') {
      var zc = pos(5, 1, 0), cc = pos(1, 5, 0), w = SZ * 3;
      var zoneB = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 0.3, w)), new THREE.LineBasicMaterial({ color: P.a1 })); zoneB.position.set(zc.x, 0.15, zc.z); R.add(zoneB);
      var compB = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 0.3, w)), new THREE.LineBasicMaterial({ color: P.a2 })); compB.position.set(cc.x, 0.15, cc.z); R.add(compB);
      var zp = k.mesh(new THREE.BoxGeometry(w, 0.01, w), k.glow(P.a1, 0.18, false), zc.x, 0.02, zc.z, R);
      upd.push(function (t) { zp.material.opacity = 0.12 + 0.1 * (0.5 + 0.5 * Math.sin(t * 2)); zoneB.position.y = 0.15 + 0.03 * Math.sin(t * 2); });
      L0 = [zc.x, 1.25, zc.z]; L1 = [cc.x, 1.15, cc.z]; L2 = [pos(5, 5).x, 0.6, pos(5, 5).z];
    } else {
      fp.forEach(function (p) { k.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), k.S('#333333'), p.x, 0.25, p.z, R); k.mesh(new THREE.SphereGeometry(0.07, 14, 10), k.S(P.a2), p.x, 0.52, p.z, R); });
    }
    c.L(0, L0[0], L0[1], L0[2]); c.L(1, L1[0], L1[1], L1[2]); c.L(2, L2[0], L2[1], L2[2]);
    return {
      frame: { min: [-2.45, 0, -2.45], max: [2.45, night ? 3.3 : 1.3, 2.45], dir: [1, 0.95, 1], fov: 26, margin: 1.04 },
      rotate: 'sway', sway: 0.15,
      update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); }
    };
  };

  /* ---------- 3 · network: hub, mesh, commons, pods ---------- */
  S.network = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'hub', upd = [];
    k.lights();
    var L0 = [0, 1.9, 0], L1 = [1.9, 1.05, 1.2], L2 = [-1.3, 0.95, 1.3];
    var linkM = k.glow(P.soft, P.dark ? 0.45 : 0.6), pOut = k.glow(P.a1, 1), pIn = k.glow(P.a2, 1);
    if (vv === 'hub') {
      var hubKind = c.d.hub || 'api', hub = new THREE.Group(); hub.position.y = 0.75; R.add(hub);
      if (hubKind === 'page') { k.mesh(new THREE.BoxGeometry(0.9, 1.15, 0.08), k.S('#ffffff'), 0, 0, 0, hub); k.mesh(new THREE.BoxGeometry(0.9, 0.14, 0.09), k.S(P.a1), 0, 0.5, 0, hub); for (var ln = 0; ln < 5; ln++) k.mesh(new THREE.BoxGeometry(ln % 2 ? 0.5 : 0.66, 0.045, 0.1), k.S(P.soft), -0.06, 0.25 - ln * 0.16, 0, hub); }
      else if (hubKind === 'rack') { for (var rk = 0; rk < 5; rk++) { k.mesh(new THREE.BoxGeometry(0.8, 0.18, 0.55), k.S('#20242c'), 0, -0.45 + rk * 0.21, 0, hub); k.mesh(new THREE.BoxGeometry(0.06, 0.04, 0.02), k.glow(rk % 2 ? P.a1 : P.a2, 1, false), 0.3, -0.45 + rk * 0.21, 0.28, hub); } }
      else if (hubKind === 'repo') { for (var dk = 0; dk < 4; dk++) k.mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.16, 32), k.S(dk % 2 ? P.a1 : P.soft), 0, -0.3 + dk * 0.2, 0, hub); }
      else if (hubKind === 'you') { k.mesh(new THREE.CapsuleGeometry(0.2, 0.55, 4, 12), k.S(P.a1), 0, -0.05, 0, hub); k.mesh(new THREE.SphereGeometry(0.18, 18, 12), k.S(P.a1), 0, 0.55, 0, hub); }
      else if (hubKind === 'tower') { k.mesh(new THREE.CylinderGeometry(0.08, 0.2, 1.4, 12), k.S(P.soft), 0, 0, 0, hub); var waves = [0, 1, 2].map(function () { var w = k.mesh(new THREE.TorusGeometry(0.3, 0.015, 8, 48), k.glow(P.a1, 0.8), 0, 0.7, 0, hub); w.rotation.x = Math.PI / 2; return w; }); upd.push(function (t) { waves.forEach(function (w, i) { var u = fract(t * 0.5 + i / 3); w.scale.setScalar(1 + u * 3); w.material.opacity = 0.8 * (1 - u); }); }); }
      else if (hubKind === 'shield') { k.mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 6), k.S(P.a1), 0, 0, 0, hub).rotation.x = Math.PI / 2; k.mesh(new THREE.BoxGeometry(0.22, 0.18, 0.12), k.S('#ffffff'), 0, -0.05, 0.08, hub); var sh = k.mesh(new THREE.TorusGeometry(0.08, 0.025, 8, 20, Math.PI), k.S('#ffffff'), 0, 0.05, 0.08, hub); }
      else { k.mesh(new THREE.OctahedronGeometry(0.5, 0), k.std(P.a1, { emissive: P.a1, emissiveIntensity: 0.3, roughness: 0.35 }), 0, 0, 0, hub); }
      var halo = k.mesh(new THREE.SphereGeometry(0.85, 24, 16), k.glow(P.a1, 0.1), 0, 0.75, 0, R);
      upd.push(function (t) { hub.rotation.y = Math.sin(t * 0.6) * 0.35; halo.scale.setScalar(1 + 0.06 * Math.sin(t * 2)); });
      var N = 12, nodes = [];
      for (var i = 0; i < N; i++) {
        var a = i / N * TAU + 0.2, rad = 2.2 + (r() - 0.5) * 0.4, y = 0.25 + r() * 0.8, agency = i % 4 === 3;
        var p = v(Math.cos(a) * rad, y, Math.sin(a) * rad);
        k.mesh(agency ? new THREE.BoxGeometry(0.26, 0.26, 0.26) : new THREE.SphereGeometry(0.13, 18, 12), k.S(agency ? P.a2 : (i % 2 ? P.soft : '#ffffff')), p.x, p.y, p.z, R);
        var cur = k.arc(v(0, 0.75, 0), p, 0.35);
        k.tube(cur, 0.01, linkM, R, 24);
        var fo = k.flow(cur, 2, 0.04, pOut, R), back = new THREE.QuadraticBezierCurve3(cur.v2.clone(), cur.v1.clone(), cur.v0.clone()), fb = k.flow(back, 1, 0.045, pIn, R);
        nodes.push(p);
        (function (fo, fb, i) { upd.push(function (t) { fo.set(t * 0.3 + i * 0.13); fb.set(t * 0.22 + i * 0.29); }); })(fo, fb, i);
      }
      var front = nodes.reduce(function (b, p) { return p.z + p.x * 0.4 > b.z + b.x * 0.4 ? p : b; }, nodes[0]);
      L0 = [0, 1.85, 0]; L1 = [front.x, front.y + 0.4, front.z]; L2 = [nodes[4].x * 0.8, 1.05, nodes[4].z * 0.8];
    } else if (vv === 'mesh') {
      var pts = [];
      for (var gx = 0; gx < 4; gx++) for (var gz = 0; gz < 4; gz++) {
        var x = -1.65 + gx * 1.1 + (r() - 0.5) * 0.25, z = -1.65 + gz * 1.1 + (r() - 0.5) * 0.25, h = 0.3 + r() * 0.35;
        k.house(x, z, 0.36, h, k.mix(P.soft, '#ffffff', 0.4), P.a2, R);
        k.mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.28, 6), k.S(P.soft), x, h + 0.32, z, R);
        k.mesh(new THREE.SphereGeometry(0.06, 14, 10), k.S(P.a1), x, h + 0.48, z, R);
        pts.push(v(x, h + 0.48, z));
      }
      var k2 = k.disc(2.9, P.ground, R, -0.001);
      var edges = [];
      pts.forEach(function (a, i) { pts.forEach(function (b, j) { if (j > i && a.distanceTo(b) < 1.45) { var cur = k.arc(a, b, 0.15); k.tube(cur, 0.007, linkM, R, 12); edges.push(cur); } }); });
      var hops = edges.map(function (e, i) { return k.flow(e, 1, 0.04, i % 2 ? pOut : pIn, R); });
      upd.push(function (t) { hops.forEach(function (f, i) { f.set(t * 0.5 + i * 0.37); }); });
      L0 = [pts[15].x, pts[15].y + 0.35, pts[15].z]; L1 = [pts[12].x, pts[12].y + 0.35, pts[12].z]; L2 = [pts[3].x, pts[3].y + 0.35, pts[3].z];
    } else if (vv === 'commons') {
      var out = c.d.dir === 'out';
      var pool = k.mesh(new THREE.SphereGeometry(0.55, 32, 24), k.std(P.a1, { emissive: P.a1, emissiveIntensity: P.dark ? 0.55 : 0.25, roughness: 0.3 }), 0, 0.9, 0, R);
      var poolHalo = k.mesh(new THREE.SphereGeometry(0.9, 24, 16), k.glow(P.a1, 0.12), 0, 0.9, 0, R);
      var base = k.mesh(new THREE.TorusGeometry(0.7, 0.03, 8, 64), k.S(P.soft), 0, 0.15, 0, R); base.rotation.x = Math.PI / 2;
      var cps = [];
      for (var ci = 0; ci < 14; ci++) {
        var ca = ci / 14 * TAU, cr = 2.45, cy = 0.15 + (ci % 3) * 0.2, cp = v(Math.cos(ca) * cr, cy, Math.sin(ca) * cr);
        k.mesh(new THREE.CapsuleGeometry(0.07, 0.16, 3, 8), k.S([P.soft, P.a2, '#ffffff'][ci % 3]), cp.x, cp.y + 0.12, cp.z, R);
        var cc = out ? k.arc(v(0, 0.9, 0), cp.clone().add(v(0, 0.2, 0)), 0.6) : k.arc(cp.clone().add(v(0, 0.2, 0)), v(0, 0.9, 0), 0.6);
        k.tube(cc, 0.007, linkM, R, 24);
        var cf = k.flow(cc, 2, 0.045, out ? pOut : pIn, R, new THREE.BoxGeometry(0.07, 0.07, 0.07));
        cps.push(cp);
        (function (cf, ci) { upd.push(function (t) { cf.set(t * 0.22 + ci * 0.11); }); })(cf, ci);
      }
      upd.push(function (t) { var w = 0.5 + 0.5 * Math.sin(t * 2.4); pool.scale.setScalar(1 + 0.05 * w); poolHalo.scale.setScalar(1 + 0.1 * w); });
      L0 = [0, 1.75, 0]; L1 = [cps[3].x, 0.95, cps[3].z]; L2 = [cps[5].x * 0.62, 1.3, cps[5].z * 0.62];
    } else {
      var svc = [], grants = [], people = [];
      [-0.8, 0, 0.8].forEach(function (x, si) { k.mesh(new THREE.BoxGeometry(0.42, 0.55, 0.42), k.S(P.a2), x, 0.28, -0.2 + (si === 1 ? -0.3 : 0), R); svc.push(v(x, 0.55, -0.2 + (si === 1 ? -0.3 : 0))); });
      for (var pi = 0; pi < 8; pi++) {
        var pa = Math.PI * 0.12 + pi / 7 * Math.PI * 0.76, pp = v(Math.cos(pa) * 2.3, 0, Math.sin(pa) * 1.9 + 0.2);
        k.mesh(new THREE.CapsuleGeometry(0.08, 0.2, 3, 8), k.S(P.soft), pp.x, 0.18, pp.z, R);
        var pod = k.mesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), k.std(P.a1, { emissive: P.a1, emissiveIntensity: 0.25 }), pp.x + 0.2, 0.25, pp.z, R);
        people.push(pp);
        var target = svc[pi % 3], cur3 = k.arc(v(pp.x + 0.2, 0.33, pp.z), target, 0.5), lm = k.glow(P.a1, 0.6);
        k.tube(cur3, 0.008, lm, R, 20);
        grants.push({ f: k.flow(cur3, 2, 0.04, k.glow(P.a1, 1), R), lm: lm, i: pi });
      }
      upd.push(function (t) { var off = Math.floor(t / 2.5) % grants.length; grants.forEach(function (g) { var on = g.i !== off; g.lm.opacity = on ? 0.6 : 0.08; g.f.mesh.visible = on; g.f.set(t * 0.3 + g.i * 0.2); }); });
      L0 = [0, 1.05, -0.45]; L1 = [people[2].x + 0.2, 0.75, people[2].z]; L2 = [people[5].x * 0.5, 1.0, people[5].z * 0.6];
    }
    c.L(0, L0[0], L0[1], L0[2]); c.L(1, L1[0], L1[1], L1[2]); c.L(2, L2[0], L2[1], L2[2]);
    return {
      frame: { min: [-2.75, -0.1, -2.75], max: [2.75, 2.1, 2.75], dir: [0, 0.6, 1], fov: 34, margin: 1.02 },
      rotate: 'sway', sway: 0.2,
      update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); }
    };
  };

  /* ---------- 4 · pipeline: gates that close up as the wait drops ---------- */
  S.pipeline = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r;
    k.lights(); k.grid(10, 20, R, -0.02);
    var NG = clamp(c.d.st || 5, 3, 6), gates = [], gateMat = k.S(P.dark ? P.soft : '#1b1f2a'), paperMat = k.S(P.dark ? k.mix(P.soft, '#ffffff', 0.5) : '#efe9d8');
    var maxS = [], big = Math.max(1, Math.ceil((NG - 1) / 2));
    for (var i = 0; i < NG; i++) {
      maxS.push(i === NG - 1 ? 0 : i === big ? 19 : 6 + Math.floor(r() * 9));
      var g = new THREE.Group(); R.add(g);
      var arch = k.mesh(new THREE.TorusGeometry(0.5, 0.06, 10, 32, Math.PI), gateMat, 0, 0, 0, g); arch.rotation.y = Math.PI / 2;
      var st = null;
      if (maxS[i]) {
        st = k.inst(new THREE.BoxGeometry(0.6, 0.04, 0.42), paperMat, maxS[i], g);
        for (var j = 0; j < maxS[i]; j++) k.put(st, j, (r() - 0.5) * 0.06, 0.02 + j * 0.047, 0.82 + (r() - 0.5) * 0.06, 1, 1, 1, (r() - 0.5) * 0.25);
      }
      gates.push({ g: g, st: st });
    }
    var track = k.mesh(new THREE.BoxGeometry(1, 0.02, 0.07), gateMat, 0, 0.01, 0, R);
    var fastMat = k.glow(P.a1, 0, false), fast = k.mesh(new THREE.BoxGeometry(1, 0.03, 0.16), fastMat, 0, 0.012, 0, R);
    var NP = 12, packets = k.inst(new THREE.BoxGeometry(0.24, 0.06, 0.17), k.S(P.a2), NP, R);
    c.L(0, 0, 0.95, 0, { parent: gates[0].g }); c.L(1, 0, 0.95, 0, { parent: gates[NG - 1].g });
    var lq = c.L(2, 0, 0.42 + maxS[big] * 0.047, 0.82, { parent: gates[big].g });
    function comp(t) { var q = t % 9; return q < 1 ? 0 : q < 4.5 ? ease((q - 1) / 3.5) : q < 7.5 ? 1 : 1 - ease((q - 7.5) / 1.5); }
    var phase = 0;
    return {
      frame: { min: [-3.65, -0.1, -0.6], max: [3.65, 1.95, 1.3], dir: [0.62, 0.78, 1], fov: 34, margin: 1.03 },
      rotate: 'sway', sway: 0.14,
      update: function (t, dt) {
        var q = comp(t);
        for (var i = 0; i < NG; i++) {
          gates[i].g.position.x = lerp(-3.0 + i * 6 / (NG - 1), -1.25 + i * 2.5 / (NG - 1), q);
          if (gates[i].st) gates[i].st.count = Math.max(0, Math.round(maxS[i] * (1 - q)));
        }
        var x0 = gates[0].g.position.x, x1 = gates[NG - 1].g.position.x, len = x1 - x0;
        track.scale.x = len; track.position.x = (x0 + x1) / 2;
        fast.scale.x = len; fast.position.x = track.position.x; fastMat.opacity = 0.85 * q;
        if (lq) lq.material.opacity = 1 - q;
        phase += (dt || 0) * lerp(0.05, 0.55, q);
        for (var p = 0; p < NP; p++) k.put(packets, p, x0 + len * fract(phase + p / NP), 0.07, 0);
        packets.instanceMatrix.needsUpdate = true;
      }
    };
  };

  /* ---------- 5 · garden: mushroom, herb, park ---------- */
  S.garden = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'mushroom', upd = [];
    k.lights();
    k.mesh(new THREE.CylinderGeometry(3.0, 3.0, 0.45, 64), k.S(P.dark ? '#3a2a1e' : '#7a5a3c'), 0, -0.225, 0, R);
    k.disc(3.0, P.ground, R, 0.002);
    var L0 = [0, 1.2, 0], L1 = [1.5, 0.35, 1.4], L2 = [-1.6, 1.4, -0.4];
    if (vv === 'mushroom') {
      var shrooms = [], pos = [];
      while (pos.length < 24) { var x = (r() - 0.5) * 4.6, z = (r() - 0.5) * 4.6; if (x * x + z * z > 2.4 * 2.4) continue; if (pos.some(function (q) { return Math.hypot(q[0] - x, q[1] - z) < 0.42; })) continue; pos.push([x, z]); }
      var capC = [P.a1, P.a2, P.soft, P.a1];
      pos.forEach(function (q, i) {
        var g = new THREE.Group(); g.position.set(q[0], 0, q[1]); R.add(g);
        var h = 0.15 + r() * 0.35, cr = 0.1 + r() * 0.17, col = capC[i % 4];
        k.mesh(new THREE.CylinderGeometry(cr * 0.28, cr * 0.36, h, 10), k.S('#f3ead8'), 0, h / 2, 0, g);
        k.mesh(new THREE.SphereGeometry(cr, 18, 10, 0, TAU, 0, Math.PI / 2), k.std(col, { roughness: 0.55, emissive: P.dark ? col : '#000000', emissiveIntensity: P.dark ? 0.18 : 0 }), 0, h, 0, g);
        if (col === P.a2) for (var sp = 0; sp < 5; sp++) { var sa = sp / 5 * TAU; k.mesh(new THREE.SphereGeometry(cr * 0.12, 6, 4), k.S('#ffffff'), Math.cos(sa) * cr * 0.6, h + cr * 0.72, Math.sin(sa) * cr * 0.6, g); }
        shrooms.push({ g: g, ph: r(), h: h, cr: cr });
      });
      var thread = k.glow(P.soft, P.dark ? 0.75 : 0.9), lines = [];
      pos.forEach(function (a, i) {
        var near = pos.map(function (b, j) { return { j: j, d: Math.hypot(a[0] - b[0], a[1] - b[1]) }; }).sort(function (x, y) { return x.d - y.d; });
        [1, 2].forEach(function (n) { var b = pos[near[n].j]; if (near[n].j > i) { var cur = k.curve([v(a[0], 0.012, a[1]), v((a[0] + b[0]) / 2 + (r() - 0.5) * 0.3, 0.012, (a[1] + b[1]) / 2 + (r() - 0.5) * 0.3), v(b[0], 0.012, b[1])]); k.tube(cur, 0.009, thread, R, 16); lines.push(cur); } });
      });
      var pulses = lines.map(function (cur, i) { return k.flow(cur, 1, 0.025, k.glow(P.a1, 1), R); });
      var NS = 60, spores = k.inst(new THREE.SphereGeometry(0.013, 6, 4), k.glow(P.a1, 0.9), NS, R), sd = []; spores.userData.nofit = true;
      for (var s = 0; s < NS; s++) sd.push([pos[s % pos.length], r(), r()]);
      upd.push(function (t) {
        shrooms.forEach(function (m) { var u = fract(t / 9 + m.ph), gr = u < 0.75 ? ease(u / 0.75) : 1 - ease((u - 0.75) / 0.25) * 0.75; m.g.scale.setScalar(0.25 + 0.75 * gr); });
        pulses.forEach(function (f, i) { f.set(t * 0.4 + i * 0.21); });
        for (var s = 0; s < NS; s++) { var q = sd[s], u = fract(t * 0.12 + q[1]); k.put(spores, s, q[0][0] + Math.sin(u * 6 + q[2] * 6) * 0.25, 0.3 + u * 1.6, q[0][1] + Math.cos(u * 5 + q[2] * 6) * 0.25, 1 - u * 0.7); }
        spores.instanceMatrix.needsUpdate = true;
      });
      var tallest = shrooms.reduce(function (a, b) { return b.h > a.h ? b : a; });
      L0 = [tallest.g.position.x, 0.95, tallest.g.position.z]; L1 = [pos[3][0] * 0.6 + 0.4, 0.3, Math.abs(pos[3][1]) * 0.6 + 1.2]; L2 = [-1.2, 2.0, -0.6];
    } else if (vv === 'herb') {
      var beds = [-1.0, 0, 1.0];
      beds.forEach(function (z, bi) {
        k.mesh(new THREE.BoxGeometry(2.6, 0.2, 0.55), k.S('#8a5a3c'), -0.35, 0.1, z, R);
        k.mesh(new THREE.BoxGeometry(2.5, 0.02, 0.47), k.S('#4a3424'), -0.35, 0.205, z, R);
        for (var pi = 0; pi < 9; pi++) {
          var px = -1.5 + pi * 0.29, hh = 0.14 + r() * 0.12, pc = [P.a1, P.soft, k.mix(P.soft, '#2e7d32', 0.5)][(pi + bi) % 3];
          if (bi === 1 && pi % 3 === 0) k.mesh(new THREE.SphereGeometry(0.09, 12, 10), k.S(P.a2), px, 0.3, z, R);
          else k.mesh(new THREE.ConeGeometry(0.08, hh, 8), k.S(pc === P.a1 && !P.dark ? '#5aa94c' : pc), px, 0.21 + hh / 2, z, R);
        }
      });
      k.house(2.1, -1.4, 0.75, 0.6, k.mix(P.soft, '#ffffff', 0.45), P.a2, R);
      var baskets = beds.map(function (z, bi) { var cur = k.arc(v(-0.35 + (bi - 1) * 0.4, 0.3, z), v(1.9, 0.3, -1.1), 0.6); return k.flow(cur, 2, 0.05, k.S(P.a2), R, new THREE.BoxGeometry(0.11, 0.08, 0.09)); });
      upd.push(function (t) { baskets.forEach(function (f, i) { f.set(t * 0.18 + i * 0.3); }); });
      L0 = [-1.4, 0.75, 1.0]; L1 = [-0.35, 0.65, -0.1]; L2 = [2.1, 1.45, -1.4];
    } else {
      var path = k.curve([[-2.4, 0.01, 1.5], [-1.2, 0.01, 1.9], [0, 0.01, 1.1], [1.0, 0.01, 1.6], [2.0, 0.01, 0.6], [1.6, 0.01, -0.6], [0.4, 0.01, -1.4], [-1.0, 0.01, -1.0], [-1.8, 0.01, -1.9]]);
      var pathMesh = k.tube(path, 0.09, k.S(P.dark ? k.mix(P.a1, P.ground, 0.4) : '#e9dcc0'), R, 120);
      pathMesh.scale.y = 0.15;
      var placed = 0;
      for (var ti = 0; ti < 80 && placed < 20; ti++) {
        var tx = (r() - 0.5) * 5, tz = (r() - 0.5) * 5;
        if (tx * tx + tz * tz > 2.6 * 2.6) continue;
        var tooClose = false;
        for (var u = 0; u <= 1; u += 0.04) { var pp = path.getPointAt(u); if (Math.hypot(pp.x - tx, pp.z - tz) < 0.35) { tooClose = true; break; } }
        if (tooClose) continue;
        k.tree(tx, tz, 0.9 + r() * 0.8, placed % 3 ? (P.dark ? P.soft : '#4f9d45') : (P.dark ? k.mix(P.soft, '#000000', 0.25) : '#3f8f3a'), R);
        placed++;
      }
      k.house(-2.35, 2.05, 0.6, 0.45, '#ffffff', P.a2, R);
      var walker = k.mesh(new THREE.CapsuleGeometry(0.06, 0.15, 3, 8), k.S(P.a2), 0, 0.14, 0, R), wp = v();
      var others = k.people(5, [P.a1, '#ffffff', P.soft], R);
      upd.push(function (t) {
        path.getPointAt(fract(t * 0.035), wp); walker.position.set(wp.x, 0.14, wp.z);
        for (var o = 0; o < 5; o++) { path.getPointAt(fract(t * 0.025 + o * 0.2 + 0.1), wp); others.set(o, wp.x + 0.08, wp.z); }
        others.done();
      });
      var mid = path.getPointAt(0.45);
      L0 = [-0.2, 1.45, -1.8]; L1 = [mid.x, 0.45, mid.z]; L2 = [-2.35, 1.1, 2.05];
    }
    c.L(0, L0[0], L0[1], L0[2]); c.L(1, L1[0], L1[1], L1[2]); c.L(2, L2[0], L2[1], L2[2]);
    return {
      frame: { min: [-3.0, -0.45, -3.0], max: [3.0, 1.6, 3.0], dir: [0, 0.8, 1], fov: 34, margin: 1.02 },
      rotate: 'sway', sway: 0.2,
      update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); }
    };
  };

  /* ---------- 6 · mind: pensieve, consent, focus, journal ---------- */
  S.mind = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'pensieve', upd = [];
    k.lights(); k.grid(8, 16, R, 0);
    var person = new THREE.Group(); person.position.set(-2.3, 0, 0); R.add(person);
    k.mesh(new THREE.CapsuleGeometry(0.17, 0.5, 4, 12), k.S(P.a1), 0, 0.42, 0, person);
    k.mesh(new THREE.SphereGeometry(0.16, 18, 12), k.S(P.a1), 0, 0.98, 0, person);
    var core = new THREE.Group(); core.position.set(1.15, 0.95, 0); R.add(core);
    k.mesh(new THREE.SphereGeometry(0.85, 32, 24), k.std(P.soft, { transparent: true, opacity: P.dark ? 0.18 : 0.28, roughness: 0.15, depthWrite: false }), 0, 0, 0, core);
    var heart = k.mesh(new THREE.SphereGeometry(0.22, 20, 14), k.glow(P.a1, 0.95), 0, 0, 0, core);
    var NI = 70, inner = k.inst(new THREE.SphereGeometry(0.022, 6, 4), k.glow(P.dark ? '#ffffff' : P.a1, 0.9), NI, core), sd = [];
    for (var i = 0; i < NI; i++) sd.push([0.25 + r() * 0.5, r() * TAU, (r() - 0.5) * 1.2, 0.4 + r()]);
    var cards = [], cardG = new THREE.BoxGeometry(0.34, 0.22, 0.02);
    for (var ci = 0; ci < 9; ci++) cards.push(k.mesh(cardG, k.S([P.soft, P.a1, P.a2, '#ffffff'][ci % 4]), 0, 0, 0, core));
    var gateX = -0.9, gate = new THREE.Group(); gate.position.set(gateX, 0.95, 0); R.add(gate);
    var ringMat = k.S(P.a1), ring = k.mesh(new THREE.TorusGeometry(0.32, 0.04, 10, 48), ringMat, 0, 0, 0, gate); ring.rotation.y = Math.PI / 2;
    if (vv === 'consent' || vv === 'pensieve') {
      k.mesh(new THREE.BoxGeometry(0.06, 0.16, 0.2), k.S(P.a2), 0, -0.48, 0, gate);
      k.mesh(new THREE.TorusGeometry(0.07, 0.02, 8, 16, Math.PI), k.S(P.a2), 0, -0.38, 0, gate).rotation.y = Math.PI / 2;
    }
    var thread = k.curve([[-2.2, 1.0, 0], [-1.5, 1.15, 0], [gateX, 0.95, 0], [-0.1, 0.92, 0], [0.32, 0.95, 0]]);
    k.tube(thread, 0.012, k.glow(P.soft, 0.55), R, 64);
    var NPk = vv === 'journal' ? 5 : 6;
    var packets = k.inst(vv === 'journal' ? new THREE.BoxGeometry(0.1, 0.13, 0.01) : new THREE.SphereGeometry(0.045, 12, 8), vv === 'journal' ? k.S('#ffffff') : k.glow(P.a1, 1), NPk, R), tp = v();
    var back = vv === 'journal' ? k.flow(new THREE.QuadraticBezierCurve3(v(0.3, 0.7, 0.1), v(-1.0, 0.45, 0.4), v(-2.15, 0.85, 0.1)), 4, 0.035, k.glow(P.a2, 1), R) : null;
    var grabbers = [];
    if (vv === 'focus') {
      for (var gi = 0; gi < 5; gi++) {
        var ga = -0.9 + gi * 0.45, gp = v(-2.3 + Math.cos(ga + Math.PI / 2) * 1.5, 0.6 + gi * 0.28, Math.sin(ga + Math.PI / 2) * 1.2);
        var gm = k.glow(P.a2, 0.9, false), gc = k.mesh(new THREE.BoxGeometry(0.26, 0.18, 0.02), gm, gp.x, gp.y, gp.z, R);
        var bm = k.glow(P.a2, 0.35, false), beam = k.tube(k.curve([gp, gp.clone().lerp(v(-2.3, 0.98, 0), 0.62)]), 0.006, bm, R, 4);
        grabbers.push({ m: gm, b: bm, ph: gi * 1.3 });
      }
      var shield = k.mesh(new THREE.SphereGeometry(0.55, 24, 16), k.glow(P.a1, 0.12), -2.3, 0.85, 0, R);
    }
    upd.push(function (t) {
      for (var i = 0; i < NI; i++) { var s = sd[i], a = s[1] + t * s[3]; k.put(inner, i, Math.cos(a) * s[0], s[2] * 0.5 * Math.sin(t * 0.5 + s[1]), Math.sin(a) * s[0]); }
      inner.instanceMatrix.needsUpdate = true;
      cards.forEach(function (m, i) { var a = i / cards.length * TAU + t * 0.25; m.position.set(Math.cos(a) * 1.3, Math.sin(a * 2 + i) * 0.25, Math.sin(a) * 1.3); m.rotation.y = -a + Math.PI / 2; });
      heart.scale.setScalar(1 + 0.1 * Math.sin(t * 2.2));
      var open = (vv === 'focus') || Math.floor(t / 3) % 3 !== 2;
      ringMat.color.set(open ? P.a1 : P.a2);
      gate.rotation.x = open ? Math.sin(t * 2) * 0.08 : 0;
      for (var p = 0; p < NPk; p++) {
        var u = fract(t * 0.16 + p / NPk);
        if (!open && u > 0.42) u = 0.42 - (p % 3) * 0.03;
        thread.getPointAt(u, tp); k.put(packets, p, tp.x, tp.y, tp.z);
      }
      packets.instanceMatrix.needsUpdate = true;
      if (back) back.set(t * 0.2);
      grabbers.forEach(function (g) { var w = 0.5 + 0.5 * Math.sin(t * 4 + g.ph); g.m.opacity = 0.5 + 0.5 * w; g.b.opacity = 0.15 + 0.3 * w; });
    });
    c.L(0, -2.3, 1.55, 0); c.L(1, 1.15, 2.15, 0); c.L(2, gateX, 0.18, 0.3);
    return {
      frame: { dir: [0, 0.42, 1], fov: 34, margin: 1.03 },
      rotate: 'sway', sway: 0.25,
      update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); }
    };
  };

  /* ---------- 7 · assembly: sortition, budget, sunset, review, open ---------- */
  S.assembly = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'sortition', upd = [];
    k.lights(); k.disc(3.3, P.ground, R);
    k.mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 48), k.S(P.dark ? P.soft : '#ffffff'), 0, 0.46, 0, R);
    k.mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.42, 16), k.S(k.mix(P.soft, '#000000', 0.2)), 0, 0.21, 0, R);
    var seats = [];
    for (var i = 0; i < 12; i++) {
      var a = i / 12 * TAU + 0.13, x = Math.cos(a) * 1.45, z = Math.sin(a) * 1.45;
      k.mesh(new THREE.BoxGeometry(0.2, 0.22, 0.2), k.S(k.mix(P.soft, P.ground, 0.4)), x * 1.08, 0.11, z * 1.08, R);
      var mm = k.std(i % 3 ? P.a1 : k.mix(P.a1, '#ffffff', 0.3)), mem = k.mesh(new THREE.CapsuleGeometry(0.08, 0.2, 3, 10), mm, x, 0.34, z, R);
      seats.push({ p: v(x, 0.5, z), m: mem, mat: mm });
    }
    var L1 = [0, 1.15, 0], L2 = [2.2, 0.6, 2.2];
    if (vv === 'sortition') {
      var NC = 64, crowd = k.people(NC, [k.mix(P.soft, P.ground, 0.2)], R), cs = [];
      for (var q = 0; q < NC; q++) { var ca = r() * TAU, cr = 2.35 + r() * 0.75; cs.push(v(Math.cos(ca) * cr, 0, Math.sin(ca) * cr)); crowd.set(q, cs[q].x, cs[q].z); }
      crowd.done();
      var beamM = k.glow(P.a1, 0.9, false), beam = k.mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), beamM, 0, 0, 0, R), pick = k.mesh(new THREE.SphereGeometry(0.08, 12, 8), k.glow(P.a1, 1), 0, 0, 0, R);
      upd.push(function (t) {
        var idx = Math.floor(t / 1.4), u = (t % 1.4) / 1.4, from = cs[(idx * 17) % NC], to = seats[idx % 12].p;
        var a2 = from.clone().setY(0.3), b2 = to.clone(), mid = a2.clone().lerp(b2, 0.5);
        beam.position.copy(mid); beam.scale.y = a2.distanceTo(b2); beam.lookAt(b2); beam.rotateX(Math.PI / 2);
        beamM.opacity = 0.8 * Math.sin(u * Math.PI);
        pick.position.copy(a2.clone().lerp(b2, ease(u))).setY(0.3 + Math.sin(u * Math.PI) * 0.4);
        seats.forEach(function (s, i) { s.m.scale.setScalar(i === idx % 12 ? 1 + 0.25 * Math.sin(u * Math.PI) : 1); });
      });
      L2 = [cs[5].x, 0.6, cs[5].z];
    } else if (vv === 'budget') {
      var shares = [0.3, 0.22, 0.2, 0.16, 0.12], start = 0, slices = [];
      shares.forEach(function (sh, si) {
        var len = sh * TAU, m = k.mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.1, 32, 1, false, start, len), k.S([P.a1, P.a2, P.soft, '#ffffff', k.mix(P.a1, P.a2, 0.5)][si]), 0, 0.55, 0, R);
        slices.push({ m: m, mid: start + len / 2 });
        start += len;
      });
      var tokens = seats.map(function (s, i) { var sl = slices[i % 5], tgt = v(Math.sin(sl.mid) * 0.4, 0.62, Math.cos(sl.mid) * 0.4); return k.flow(k.arc(s.p, tgt, 0.5), 1, 0.045, k.S(P.a2), R, new THREE.CylinderGeometry(0.045, 0.045, 0.015, 12)); });
      upd.push(function (t) { slices.forEach(function (s, i) { s.m.scale.y = 1 + 1.8 * (0.5 + 0.5 * Math.sin(t * 0.8 + i * 1.3)); s.m.position.y = 0.5 + 0.05 * s.m.scale.y; }); tokens.forEach(function (f, i) { f.set(t * 0.35 + i * 0.083); }); });
    } else if (vv === 'sunset') {
      var dial = k.mesh(new THREE.TorusGeometry(0.62, 0.035, 8, 64), k.S(P.a2), 0, 0.54, 0, R); dial.rotation.x = Math.PI / 2;
      var hand = new THREE.Group(); hand.position.y = 0.56; R.add(hand);
      k.mesh(new THREE.BoxGeometry(0.04, 0.03, 0.58), k.S(P.dark ? '#ffffff' : '#111a2e'), 0, 0, 0.29, hand);
      var rules = [];
      for (var ri = 0; ri < 6; ri++) { var ra = ri / 6 * TAU, rm = k.mesh(new THREE.BoxGeometry(0.2, 0.012, 0.26), k.S(P.a1), Math.sin(ra) * 0.42, 0.52, Math.cos(ra) * 0.42, R); rm.rotation.y = ra; rules.push({ m: rm, a: ra }); }
      upd.push(function (t) {
        var ang = (t * 0.45) % TAU; hand.rotation.y = ang;
        rules.forEach(function (o) { var since = (ang - o.a + TAU) % TAU; var s = since < 0.2 ? 1 - since / 0.2 : since < 1.1 ? 0 : Math.min(1, (since - 1.1) / 0.6); o.m.scale.setScalar(clamp(s, 0.05, 1)); });
      });
    } else if (vv === 'review') {
      var mach = k.mesh(new THREE.BoxGeometry(0.5, 0.55, 0.4), k.S(P.a2), -2.25, 0.28, -0.4, R);
      var led = k.mesh(new THREE.SphereGeometry(0.04, 10, 8), k.glow('#ffffff', 1, false), -2.25, 0.62, -0.2, R);
      var reviewer = seats[6]; reviewer.mat.color.set(P.a2);
      var lamp = k.mesh(new THREE.ConeGeometry(0.28, 0.6, 20, 1, true), k.glow(P.a2, 0.18), reviewer.p.x, 0.85, reviewer.p.z, R);
      var grp = k.people(8, [P.soft, '#ffffff'], R), gp = [];
      for (var g = 0; g < 8; g++) { gp.push(v(2.0 + (g % 3) * 0.28, 0, 0.6 + Math.floor(g / 3) * 0.3)); grp.set(g, gp[g].x, gp[g].z); }
      grp.done();
      var c1 = k.arc(v(-2.25, 0.6, -0.4), reviewer.p.clone().setY(0.6), 0.5), c2 = k.arc(reviewer.p.clone().setY(0.6), v(2.2, 0.5, 0.9), 0.6);
      var cardG2 = new THREE.BoxGeometry(0.14, 0.02, 0.1), f1 = k.flow(c1, 3, 0.04, k.S(P.a2), R, cardG2), f2 = k.flow(c2, 3, 0.04, k.S(P.a1), R, cardG2);
      upd.push(function (t) { f1.set(t * 0.25); f2.set(t * 0.25 + 0.1); led.material.opacity = 0.4 + 0.6 * Math.abs(Math.sin(t * 5)); });
      L1 = [reviewer.p.x, 1.3, reviewer.p.z]; L2 = [-2.25, 1.0, -0.4];
      c.L(0, 2.3, 0.75, 0.95); c.L(1, L1[0], L1[1], L1[2]); c.L(2, L2[0], L2[1], L2[2]);
    } else if (vv === 'open') {
      var gal = k.people(30, [P.soft, '#ffffff', k.mix(P.soft, P.a1, 0.3)], R);
      for (var gi = 0; gi < 30; gi++) gal.set(gi, -1.6 + (gi % 10) * 0.36, 2.25 + Math.floor(gi / 10) * 0.32, Math.floor(gi / 10) * 0.12);
      gal.done();
      for (var row = 0; row < 3; row++) k.mesh(new THREE.BoxGeometry(3.6, 0.12 * (row + 1), 0.3), k.S(k.mix(P.ground, '#000000', 0.08)), 0, 0.06 * (row + 1) - 0.06, 2.25 + row * 0.32, R);
      var cam = new THREE.Group(); cam.position.set(-2.2, 0, 1.0); R.add(cam);
      [-1, 0, 1].forEach(function (q) { var leg = k.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 6), k.S('#333333'), q * 0.1, 0.33, q === 0 ? -0.1 : 0.05, cam); leg.rotation.z = q * 0.15; });
      k.mesh(new THREE.BoxGeometry(0.3, 0.2, 0.22), k.S('#20242c'), 0, 0.78, 0, cam);
      k.mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.14, 12), k.S('#20242c'), 0.18, 0.78, 0, cam).rotation.z = Math.PI / 2;
      var waves = [0, 1, 2].map(function () { var w = k.mesh(new THREE.TorusGeometry(0.2, 0.012, 8, 40), k.glow(P.a1, 0.8, false), 0, 1.0, 0, cam); w.rotation.x = Math.PI / 2; return w; });
      upd.push(function (t) { waves.forEach(function (w, i) { var u = fract(t * 0.45 + i / 3); w.position.y = 1.0 + u * 0.6; w.scale.setScalar(1 + u * 2.5); w.material.opacity = 0.8 * (1 - u); }); });
      L2 = [0, 0.95, 2.6];
      c.L(0, seats[1].p.x, 0.95, seats[1].p.z); c.L(1, -2.2, 1.85, 1.0); c.L(2, L2[0], L2[1], L2[2]);
    }
    if (vv !== 'review' && vv !== 'open') { c.L(0, seats[1].p.x, 0.95, seats[1].p.z); c.L(1, L1[0], L1[1], L1[2]); c.L(2, L2[0], L2[1], L2[2]); }
    return {
      frame: { min: [-3.3, 0, -3.3], max: [3.3, 1.7, 3.3], dir: [0, 0.85, 1], fov: 34, margin: 1.02 },
      rotate: 'sway', sway: 0.2,
      update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); }
    };
  };

  /* ---------- 8 · calendar: days, year, week4, halfday, evening, sleep ---------- */
  S.calendar = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'days', upd = [];
    k.lights();
    var frame = { min: [-2.7, 0, -2.7], max: [2.7, 1.1, 2.7], dir: [0, 1.0, 1], fov: 34, margin: 1.02 };
    if (vv === 'days' || vv === 'year') {
      k.disc(2.9, P.ground, R);
      var special = vv === 'days' ? [40, 160, 290] : [200];
      var ticks = k.inst(new THREE.BoxGeometry(0.012, 0.06, 0.2), k.S(P.soft), 365, R);
      for (var d = 0; d < 365; d++) { var a = d / 365 * TAU - Math.PI / 2; k.put(ticks, d, Math.cos(a) * 2.35, 0.03, Math.sin(a) * 2.35, 1, d % 30 === 0 ? 2.5 : 1, 1, -a); }
      var marks = special.map(function (sd) { var a = sd / 365 * TAU - Math.PI / 2, g = new THREE.Group(); g.position.set(Math.cos(a) * 2.35, 0, Math.sin(a) * 2.35); R.add(g); k.mesh(new THREE.BoxGeometry(0.06, 0.55, 0.24), k.std(P.a1, { emissive: P.a1, emissiveIntensity: 0.4 }), 0, 0.28, 0, g).rotation.y = -a; var halo = k.mesh(new THREE.TorusGeometry(0.2, 0.015, 8, 32), k.glow(P.a1, 0.8), 0, 0.02, 0, g); halo.rotation.x = Math.PI / 2; return { g: g, halo: halo, a: a }; });
      var marker = k.mesh(new THREE.SphereGeometry(0.09, 16, 12), k.S(P.a2), 0, 0.12, 0, R);
      k.mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 40), k.S(k.mix(P.soft, P.ground, 0.4)), 0, 0.025, 0, R);
      var you = k.mesh(new THREE.CapsuleGeometry(0.1, 0.25, 3, 10), k.S(P.a2), 0, 0.27, 0, R);
      upd.push(function (t) { var a = (t / 20) * TAU - Math.PI / 2; marker.position.set(Math.cos(a) * 2.05, 0.12, Math.sin(a) * 2.05); marks.forEach(function (m) { var diff = Math.abs(((a - m.a) % TAU + TAU) % TAU); var near = diff < 0.2 || diff > TAU - 0.2; m.halo.scale.setScalar(near ? 1.8 : 1 + 0.15 * Math.sin(t * 2)); }); });
      var m0 = marks[0].g.position, a1 = (300 / 365) * TAU - Math.PI / 2;
      c.L(0, m0.x, 0.85, m0.z); c.L(1, Math.cos(a1) * 2.35, 0.4, Math.sin(a1) * 2.35); c.L(2, vv === 'year' ? 2.6 : 0, 0.5, vv === 'year' ? 0.5 : 2.6);
    } else if (vv === 'week4' || vv === 'halfday') {
      var cols = vv === 'week4' ? 7 : 5, rows = vv === 'week4' ? 5 : 4, W = 0.6, tiles = [];
      var base = k.mesh(new THREE.BoxGeometry(cols * W + 0.3, 0.08, rows * W + 0.3), k.S(k.mix(P.ground, '#ffffff', 0.35)), 0, -0.04, 0, R);
      for (var rw = 0; rw < rows; rw++) for (var cl = 0; cl < cols; cl++) {
        var x = (cl - (cols - 1) / 2) * W, z = (rw - (rows - 1) / 2) * W;
        if (vv === 'week4') { var work = cl < 4, m = k.mesh(new THREE.BoxGeometry(W * 0.86, work ? 0.16 : 0.05, W * 0.86), k.S(work ? P.a1 : k.mix(P.soft, P.ground, 0.15)), x, work ? 0.08 : 0.025, z, R); if (!work) k.mesh(new THREE.SphereGeometry(0.06, 12, 8), k.S(P.a2), x, 0.1, z, R); tiles.push({ m: m, cl: cl, rw: rw, h: work ? 0.16 : 0.05 }); }
        else { [0, 1].forEach(function (hf) { var cre = hf === 1 && cl === (rw + 2) % 5; var mm = k.mesh(new THREE.BoxGeometry(W * 0.86, cre ? 0.22 : 0.1, W * 0.4), k.S(cre ? P.a2 : k.mix(P.a1, P.ground, 0.45)), x, cre ? 0.11 : 0.05, z + (hf ? 0.12 : -0.12), R); tiles.push({ m: mm, cl: cl, rw: rw, h: cre ? 0.22 : 0.1, cre: cre }); }); }
      }
      upd.push(function (t) { var day = Math.floor(t * 1.5) % (cols * rows); tiles.forEach(function (o) { var on = o.rw * cols + o.cl === day; o.m.position.y = o.h / 2 + (on ? 0.12 : 0); }); });
      var x0 = (0 - (cols - 1) / 2) * W, xr = ((cols - 1) - (cols - 1) / 2) * W, zf = ((rows - 1) / 2) * W;
      if (vv === 'week4') { c.L(0, (x0 + (3 - (cols - 1) / 2) * W) / 2 + 0.1, 0.75, -zf - 0.25); c.L(1, (5 - (cols - 1) / 2) * W + 0.3, 0.6, -zf - 0.25); c.L(2, 0, 0.35, zf + 0.6); }
      else { var ct = tiles.filter(function (o) { return o.cre; })[0]; c.L(0, (ct.cl - (cols - 1) / 2) * W, 0.7, (ct.rw - (rows - 1) / 2) * W + 0.12); c.L(1, x0, 0.55, -zf); c.L(2, 0, 0.35, zf + 0.55); }
      frame = { min: [-2.4, 0, -1.9], max: [2.4, 0.9, 1.9], dir: [0, 1.1, 1], fov: 34, margin: 1.02 };
    } else if (vv === 'evening') {
      k.disc(2.9, P.ground, R);
      var segs = [];
      for (var h = 0; h < 24; h++) { var a2 = h / 24 * TAU - Math.PI / 2, work2 = h >= 9 && h < 17; var sm = k.mesh(new THREE.BoxGeometry(0.42, work2 ? 0.22 : 0.06, 0.2), k.S(work2 ? P.a1 : k.mix(P.ground, '#000000', 0.25)), Math.cos(a2) * 2.0, work2 ? 0.11 : 0.03, Math.sin(a2) * 2.0, R); sm.rotation.y = -a2 + Math.PI / 2; segs.push(sm); }
      var hand2 = new THREE.Group(); hand2.position.y = 0.12; R.add(hand2);
      k.mesh(new THREE.BoxGeometry(0.05, 0.04, 1.6), k.S(P.a2), 0, 0, 0.8, hand2);
      k.mesh(new THREE.CapsuleGeometry(0.12, 0.3, 3, 10), k.S(P.a2), 0, 0.3, 0, R);
      var trayP = v(1.55, 0, 1.6);
      k.mesh(new THREE.BoxGeometry(0.5, 0.05, 0.36), k.S(P.soft), trayP.x, 0.025, trayP.z, R);
      var NM = 10, mails = k.inst(new THREE.BoxGeometry(0.16, 0.03, 0.11), k.S('#ffffff'), NM, R), mp = v();
      var inC = k.arc(v(2.9, 0.4, 2.6), trayP.clone().setY(0.1), 0.5), outC = k.arc(trayP.clone().setY(0.1), v(0, 0.45, 0), 0.6);
      upd.push(function (t) {
        var hr = (t * 0.8) % 24, a = hr / 24 * TAU - Math.PI / 2; hand2.rotation.y = -a + Math.PI / 2;
        var working = hr >= 9 && hr < 17, held = Math.min(NM, Math.floor(((hr - 17 + 24) % 24) / 1.6));
        for (var i = 0; i < NM; i++) {
          if (!working && i < held) k.put(mails, i, trayP.x, 0.07 + i * 0.035, trayP.z);
          else if (working) { outC.getPointAt(fract((hr - 9) / 8 * 1.5 + i / NM), mp); k.put(mails, i, mp.x, mp.y, mp.z); }
          else { inC.getPointAt(fract(t * 0.2 + i / NM), mp); k.put(mails, i, mp.x, mp.y, mp.z, 0.8); }
        }
        mails.instanceMatrix.needsUpdate = true;
      });
      var aw = 13 / 24 * TAU - Math.PI / 2, ao = 21 / 24 * TAU - Math.PI / 2;
      c.L(0, Math.cos(aw) * 2.0, 0.6, Math.sin(aw) * 2.0); c.L(1, Math.cos(ao) * 2.0, 0.45, Math.sin(ao) * 2.0); c.L(2, trayP.x, 0.75, trayP.z);
    } else {
      k.disc(2.6, P.ground, R);
      k.house(0, 0, 1.15, 0.85, k.mix(P.soft, '#ffffff', 0.5), P.a1, R);
      var winM = k.glow(P.a2, 0.9, false);
      [-0.27, 0.27].forEach(function (x) { k.mesh(new THREE.BoxGeometry(0.2, 0.2, 0.02), winM, x, 0.46, 0.585, R); });
      k.tree(-1.35, 0.45, 1.5, P.soft, R); k.tree(1.3, 0.25, 1.25, P.soft, R); k.tree(-0.95, -0.7, 1.1, P.soft, R);
      var sun = k.mesh(new THREE.SphereGeometry(0.26, 24, 16), k.glow(P.a2, 1, false), 2.2, 0.25, -0.9, R), moon = k.mesh(new THREE.SphereGeometry(0.19, 20, 14), k.S('#f4f1e6'), -2.2, 0.25, -0.9, R);
      var NS = 90, stars = k.inst(new THREE.SphereGeometry(0.02, 6, 4), k.glow('#ffffff', 0.9, false), NS, R), sr = rng(9);
      stars.userData.nofit = true;
      for (var s = 0; s < NS; s++) k.put(stars, s, (sr() - 0.5) * 5.4, 1.0 + sr() * 1.5, -1.4 - sr() * 0.6);
      upd.push(function (t) {
        var a = t * 0.35, sx = Math.cos(a) * 2.2, sy = Math.sin(a) * 1.9;
        sun.position.set(sx, 0.25 + sy, -0.9); sun.visible = sy > -0.45;
        moon.position.set(-sx, 0.25 - sy, -0.9); moon.visible = sy < 0.45;
        var day = Math.sin(a), night = clamp(-day * 1.5, 0, 1);
        winM.opacity = day > 0.2 ? 0.15 : clamp(0.9 - night * 1.1, 0.08, 0.9);
        stars.material.opacity = night * 0.9;
      });
      c.L(0, 0, 0.42, 0, { parent: sun }); c.L(1, 0, 0.36, 0, { parent: moon }); c.L(2, -0.6, 1.25, 0.75);
      frame = { dir: [0, 0.2, 1], fov: 34, margin: 1.03, extra: [[0, 2.95, -0.9], [-0.9, 2.55, -0.9], [0.9, 2.55, -0.9]] };
    }
    return {
      frame: frame, rotate: 'sway', sway: 0.18,
      update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); }
    };
  };

  /* ---------- 9 · shelves: books, costumes, tools, repair, studio ---------- */
  S.shelves = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'books', upd = [];
    k.lights(); k.disc(3.1, P.ground, R);
    var wood = P.dark ? k.mix(P.soft, P.ground, 0.35) : '#b08156', units = [];
    var cols = [P.a1, P.a2, P.soft, '#ffffff', k.mix(P.a1, P.a2, 0.5)];
    [[-1.75, -1.0, 0.55], [0, -1.6, 0], [1.75, -1.0, -0.55]].forEach(function (u, ui) {
      var g = new THREE.Group(); g.position.set(u[0], 0, u[1]); g.rotation.y = u[2]; R.add(g);
      var wm = k.S(wood);
      [-0.6, 0.6].forEach(function (x) { k.mesh(new THREE.BoxGeometry(0.05, 1.6, 0.36), wm, x, 0.8, 0, g); });
      for (var s = 0; s < 4; s++) k.mesh(new THREE.BoxGeometry(1.25, 0.04, 0.36), wm, 0, 0.05 + s * 0.48, 0, g);
      for (var sh = 0; sh < 3; sh++) {
        var x = -0.52;
        while (x < 0.5) {
          var y0 = 0.07 + sh * 0.48;
          if (vv === 'books' || vv === 'repair') { var bw = 0.05 + r() * 0.04, bh = 0.24 + r() * 0.12; k.mesh(new THREE.BoxGeometry(bw, bh, 0.24), k.S(cols[Math.floor(r() * 5)]), x + bw / 2, y0 + bh / 2, 0, g); x += bw + 0.008; }
          else if (vv === 'costumes') { if (r() < 0.5) k.mesh(new THREE.ConeGeometry(0.07, 0.22, 8), k.S(cols[Math.floor(r() * 5)]), x + 0.08, y0 + 0.11, 0, g); else k.mesh(new THREE.CapsuleGeometry(0.06, 0.18, 3, 8), k.S(cols[Math.floor(r() * 5)]), x + 0.08, y0 + 0.17, 0, g); x += 0.19; }
          else { if (r() < 0.5) { k.mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.26, 6), k.S('#8a5a3c'), x + 0.06, y0 + 0.13, 0, g); k.mesh(new THREE.BoxGeometry(0.12, 0.05, 0.06), k.S(cols[Math.floor(r() * 3)]), x + 0.06, y0 + 0.27, 0, g); } else { k.mesh(new THREE.BoxGeometry(0.16, 0.12, 0.1), k.S(cols[Math.floor(r() * 3)]), x + 0.08, y0 + 0.06, 0, g); k.mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 6), k.S('#444444'), x + 0.18, y0 + 0.08, 0, g).rotation.z = Math.PI / 2; } x += 0.22; }
        }
      }
      units.push(g);
    });
    if (vv === 'books') {
      var bars = units[0];
      for (var b = 0; b < 9; b++) k.mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.5, 6), k.S('#4a4f5a'), -0.56 + b * 0.14, 0.8, 0.2, bars);
      k.mesh(new THREE.BoxGeometry(0.16, 0.14, 0.06), k.S(P.a2), 0, 0.7, 0.24, bars);
      k.mesh(new THREE.TorusGeometry(0.05, 0.016, 8, 16, Math.PI), k.S(P.a2), 0, 0.78, 0.24, bars);
      var glow = k.mesh(new THREE.BoxGeometry(1.35, 1.7, 0.02), k.glow(P.a1, 0.14), 0, 0.82, -0.2, units[2]);
      var from = v(-1.5, 1.0, -0.6), to = v(1.5, 1.0, -0.6), cur = k.arc(from, to, 0.9);
      var fl = k.flow(cur, 5, 0.05, k.S(P.a1), R, new THREE.BoxGeometry(0.07, 0.22, 0.16));
      var readers = k.people(4, [P.soft, '#ffffff', P.a2], R), rc = k.arc(v(1.5, 0.6, -0.5), v(0.6, 0.3, 1.6), 0.4), fr = k.flow(rc, 3, 0.04, k.S(P.a1), R, new THREE.BoxGeometry(0.06, 0.16, 0.12));
      for (var q = 0; q < 4; q++) readers.set(q, 0.2 + q * 0.32, 1.75 + (q % 2) * 0.2); readers.done();
      upd.push(function (t) { fl.set(t * 0.18, true); fr.set(t * 0.15); });
      c.L(0, -1.75, 1.9, -1.0); c.L(1, 0, 1.85, -0.6); c.L(2, 1.75, 1.9, -1.0);
    } else if (vv === 'repair') {
      var bench = k.S(wood);
      k.mesh(new THREE.BoxGeometry(1.7, 0.07, 0.75), bench, 0, 0.6, 0.85, R);
      [-0.75, 0.75].forEach(function (x) { [0.55, 1.15].forEach(function (z) { k.mesh(new THREE.BoxGeometry(0.06, 0.58, 0.06), bench, x, 0.29, z, R); }); });
      var dev = new THREE.Group(); dev.position.set(0, 0.68, 0.85); dev.scale.setScalar(1.6); R.add(dev);
      var parts = [[0, 0, 0, 0.5, 0.04, 0.34, '#2a2f38'], [0, 0.05, 0, 0.46, 0.02, 0.3, P.a1], [-0.12, 0.03, 0.02, 0.18, 0.03, 0.12, P.a2], [0.12, 0.03, -0.05, 0.14, 0.02, 0.1, '#55c27a'], [0.1, 0.03, 0.09, 0.05, 0.03, 0.05, '#cfd6df'], [-0.18, 0.03, -0.1, 0.06, 0.02, 0.06, '#cfd6df']];
      var pm = parts.map(function (q, i) { var m = k.mesh(new THREE.BoxGeometry(q[3], q[4], q[5]), k.S(q[6]), q[0], q[1], q[2], dev); return { m: m, b: v(q[0], q[1], q[2]), d: v(q[0] * 2.2 + (i - 2.5) * 0.05, 0.12 + i * 0.09, q[2] * 2.2) }; });
      var fixer = k.people(2, [P.a2, P.soft], R); fixer.set(0, -0.5, 1.45); fixer.set(1, 0.55, 1.5); fixer.done();
      upd.push(function (t) { var e = ease(0.5 - 0.5 * Math.cos(t * 0.8)); pm.forEach(function (o) { o.m.position.copy(o.b).lerp(o.d, e); }); });
      c.L(0, -1.75, 1.9, -1.0); c.L(1, 0, 1.85, 0.85); c.L(2, 1.2, 0.95, 1.15);
    } else if (vv === 'studio') {
      var bm = k.S(wood), makers = k.people(4, [P.a1, P.a2, P.soft, '#ffffff'], R), mp = [];
      [-1.2, 0, 1.2].forEach(function (x, i) {
        k.mesh(new THREE.BoxGeometry(0.9, 0.06, 0.5), bm, x, 0.55, 0.6, R);
        [-0.4, 0.4].forEach(function (dx) { k.mesh(new THREE.BoxGeometry(0.05, 0.53, 0.45), bm, x + dx, 0.27, 0.6, R); });
        k.mesh(new THREE.BoxGeometry(0.22, 0.12, 0.16), k.S(cols[i]), x - 0.15, 0.64, 0.55, R);
        k.mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 10), k.S('#444444'), x + 0.2, 0.67, 0.62, R);
        mp.push(v(x, 0, 1.05));
      });
      mp.push(v(2.2, 0, 0.3));
      var kiln = k.mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.7, 20), k.S('#9a9590'), 2.2, 0.35, -0.3, R);
      var kglow = k.mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 20), k.glow(P.a2, 0.95, false), 2.2, 0.71, -0.3, R);
      upd.push(function (t) { mp.forEach(function (p, i) { makers.set(i, p.x, p.z, Math.abs(Math.sin(t * 2 + i)) * 0.03); }); makers.done(); kglow.material.opacity = 0.6 + 0.35 * Math.sin(t * 3); });
      c.L(0, -1.75, 1.9, -1.0); c.L(1, 0, 1.0, 0.6); c.L(2, -1.2, 0.75, 1.35);
    } else {
      var counter = k.mesh(new THREE.BoxGeometry(1.5, 0.5, 0.45), k.S(P.a1), 0, 0.25, 1.0, R);
      var staff = k.people(1, [P.a2], R); staff.set(0, 0, 0.6); staff.done();
      var loans = units.map(function (u, i) { var p = v(u.position.x * 0.9, 0.9, u.position.z + 0.3), cur = k.arc(p, v(0, 0.6, 1.0), 0.5), back = k.arc(v(0.3, 0.6, 1.0), v(1.8, 0.3, 2.2), 0.3); return [k.flow(cur, 2, 0.05, k.S(cols[i]), R, vv === 'costumes' ? new THREE.ConeGeometry(0.06, 0.16, 8) : new THREE.BoxGeometry(0.12, 0.08, 0.08)), k.flow(back, 2, 0.05, k.S(cols[i]), R, vv === 'costumes' ? new THREE.ConeGeometry(0.06, 0.16, 8) : new THREE.BoxGeometry(0.12, 0.08, 0.08))]; });
      var borrowers = k.people(3, [P.soft, '#ffffff', P.a2], R); borrowers.set(0, 1.9, 2.2); borrowers.set(1, 2.2, 1.9); borrowers.set(2, -1.9, 2.0); borrowers.done();
      upd.push(function (t) { loans.forEach(function (f, i) { f[0].set(t * 0.2 + i * 0.3); f[1].set(t * 0.15 + i * 0.25); }); });
      c.L(0, -1.75, 1.9, -1.0); c.L(1, 1.8, 0.75, 2.05); c.L(2, 0, 0.85, 1.0);
    }
    return {
      frame: { min: [-2.7, 0, -2.4], max: [2.7, 2.05, 2.3], dir: [0, 0.45, 1], fov: 34, margin: 1.02 },
      rotate: 'sway', sway: 0.2,
      update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); }
    };
  };

  /* ---------- 10 · room: dynamicland, class, hack ---------- */
  S.room = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'dynamicland', upd = [];
    k.lights();
    var wall = k.mix(P.bg, P.soft, P.dark ? 0.18 : 0.25);
    k.mesh(new THREE.BoxGeometry(5.6, 0.08, 4.2), k.S(P.ground), 0, -0.04, 0, R);
    k.mesh(new THREE.BoxGeometry(5.6, 2.6, 0.08), k.S(wall), 0, 1.3, -2.1, R);
    k.mesh(new THREE.BoxGeometry(0.08, 2.6, 4.2), k.S(k.mix(wall, '#000000', 0.06)), -2.8, 1.3, 0, R);
    var people = k.people(7, [P.soft, '#ffffff', P.a2, P.a1], R), pp = [];
    if (vv === 'dynamicland') {
      var tm = k.S(P.dark ? k.mix(P.soft, P.ground, 0.5) : '#d9c7a6');
      k.mesh(new THREE.BoxGeometry(2.6, 0.08, 1.5), tm, 0, 0.75, 0, R);
      [[-1.2, -0.65], [1.2, -0.65], [-1.2, 0.65], [1.2, 0.65]].forEach(function (q) { k.mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), tm, q[0], 0.36, q[1], R); });
      [-0.8, 0, 0.8].forEach(function (x, i) {
        k.mesh(new THREE.BoxGeometry(0.28, 0.16, 0.22), k.S('#20242c'), x, 2.45, -0.1, R);
        k.mesh(new THREE.SphereGeometry(0.05, 10, 8), k.S('#20242c'), x + 0.2, 2.45, -0.1, R);
        k.mesh(new THREE.ConeGeometry(0.6, 1.62, 24, 1, true), k.glow(P.soft, P.dark ? 0.08 : 0.12), x, 1.6, -0.05, R);
      });
      var cards = [];
      for (var ci = 0; ci < 8; ci++) { var col = [P.a1, P.a2, P.soft, '#ffffff'][ci % 4], m = k.mesh(new THREE.BoxGeometry(0.3, 0.012, 0.21), k.std(col, { emissive: col, emissiveIntensity: 0.5 }), -1.0 + (ci % 4) * 0.66, 0.8, -0.35 + Math.floor(ci / 4) * 0.62, R); cards.push({ m: m, x: m.position.x, z: m.position.z, ph: r() * 6 }); }
      var dots = k.inst(new THREE.SphereGeometry(0.018, 6, 4), k.glow('#ffffff', 1, false), 16, R);
      upd.push(function (t) {
        cards.forEach(function (o, i) { o.m.position.x = o.x + Math.sin(t * 0.4 + o.ph) * 0.08; o.m.rotation.y = Math.sin(t * 0.3 + o.ph) * 0.3; });
        for (var d = 0; d < 16; d++) { var o = cards[d % 8]; k.put(dots, d, o.m.position.x + Math.cos(t * 2 + d) * 0.09, 0.81, o.m.position.z + Math.sin(t * 2 + d) * 0.06); }
        dots.instanceMatrix.needsUpdate = true;
      });
      pp = [[-1.6, 0.2], [-1.5, -0.6], [1.6, 0.1], [1.55, -0.6], [-0.6, 1.1], [0.3, 1.15], [0.9, 1.1]];
      c.L(0, 0, 2.85, -0.1); c.L(1, 0.4, 1.15, 0.3); c.L(2, 1.6, 0.85, 1.4);
    } else if (vv === 'class') {
      var scr = k.mesh(new THREE.PlaneGeometry(2.4, 1.2), k.flat(P.a1), 0, 1.45, -2.05, R);
      for (var dk = 0; dk < 6; dk++) {
        var x = -1.3 + (dk % 3) * 1.3, z = -0.2 + Math.floor(dk / 3) * 1.15;
        k.mesh(new THREE.BoxGeometry(0.9, 0.06, 0.5), k.S('#d9c7a6'), x, 0.6, z, R);
        k.mesh(new THREE.BoxGeometry(0.06, 0.58, 0.45), k.S('#d9c7a6'), x - 0.38, 0.29, z, R); k.mesh(new THREE.BoxGeometry(0.06, 0.58, 0.45), k.S('#d9c7a6'), x + 0.38, 0.29, z, R);
        k.mesh(new THREE.BoxGeometry(0.26, 0.05, 0.18), k.std(dk % 2 ? P.a2 : P.a1, { emissive: dk % 2 ? P.a2 : P.a1, emissiveIntensity: 0.5 }), x, 0.66, z, R);
        pp.push([x, z + 0.42]);
      }
      pp.push([-2.2, -1.4]);
      k.mesh(new THREE.BoxGeometry(0.26, 0.14, 0.22), k.S('#20242c'), 0, 2.45, 0.8, R);
      var bm = k.mesh(new THREE.CylinderGeometry(0.05, 0.75, 3.05, 20, 1, true), k.glow(P.soft, P.dark ? 0.06 : 0.1), 0, 1.95, -0.62, R); bm.rotation.x = Math.PI / 2 - 0.33;
      upd.push(function (t) { scr.material.color.set(Math.floor(t / 2) % 2 ? P.a1 : k.mix(P.a1, P.a2, 0.5)); });
      c.L(0, 0, 2.35, -2.0); c.L(1, 1.3, 1.0, 0.95); c.L(2, -1.3, 0.9, 1.5);
    } else {
      var board = k.mesh(new THREE.PlaneGeometry(2.6, 1.3), k.S('#ffffff'), 0, 1.45, -2.05, R);
      [-0.433, 0.433].forEach(function (x) { k.mesh(new THREE.BoxGeometry(0.02, 1.2, 0.01), k.S('#cfd6df'), x, 1.45, -2.04, R); });
      var notes = [];
      for (var n = 0; n < 9; n++) notes.push({ m: k.mesh(new THREE.BoxGeometry(0.22, 0.16, 0.012), k.S([P.a2, '#ffd23f', P.a1][n % 3]), 0, 0, -2.03, R), ph: n / 9 });
      [[-1.3, 0.2, 0], [0, 0.9, 0], [1.3, 0.2, 0]].forEach(function (q, ti) {
        k.mesh(new THREE.BoxGeometry(1.1, 0.06, 0.6), k.S('#d9c7a6'), q[0], 0.62, q[1], R);
        [-0.48, 0.48].forEach(function (dx) { k.mesh(new THREE.BoxGeometry(0.05, 0.6, 0.55), k.S('#d9c7a6'), q[0] + dx, 0.3, q[1], R); });
        [-0.25, 0.25].forEach(function (dx, li) { k.mesh(new THREE.BoxGeometry(0.26, 0.02, 0.18), k.S('#2a2f38'), q[0] + dx, 0.66, q[1], R); var s = k.mesh(new THREE.BoxGeometry(0.26, 0.17, 0.015), k.std(li ? P.a1 : P.soft, { emissive: li ? P.a1 : P.soft, emissiveIntensity: 0.55 }), q[0] + dx, 0.76, q[1] - 0.1, R); s.rotation.x = -0.25; pp.push([q[0] + dx, q[1] + 0.38]); });
      });
      pp.push([-2.2, -1.3]);
      upd.push(function (t) { notes.forEach(function (o, i) { var u = fract(t * 0.07 + o.ph), col = Math.min(2, Math.floor(u * 3)), slot = i % 3; o.m.position.set(-0.866 + col * 0.866 + (fract(u * 3) - 0.5) * 0.2, 1.85 - slot * 0.32 - 0.12, -2.03); }); });
      c.L(0, 0, 2.35, -2.0); c.L(1, 1.3, 1.1, 0.2); c.L(2, -1.3, 1.0, 0.75);
    }
    upd.push(function (t) { pp.slice(0, 7).forEach(function (q, i) { people.set(i, q[0], q[1], Math.abs(Math.sin(t * 1.5 + i)) * 0.02); }); people.done(); });
    return {
      frame: { min: [-2.8, 0, -2.1], max: [2.8, 2.6, 2.1], dir: [0.38, 0.55, 1], fov: 34, margin: 1.02 },
      rotate: 'sway', sway: 0.16,
      update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); }
    };
  };

  /* ---------- 11 · people: circle, pairs, bank, welcome ---------- */
  S.people = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'pairs', upd = [];
    k.lights(); k.disc(3.0, P.ground, R);
    if (vv === 'circle') {
      var fire = k.mesh(new THREE.ConeGeometry(0.24, 0.5, 10), k.glow(P.a2, 0.95), 0, 0.25, 0, R);
      var fh = k.mesh(new THREE.SphereGeometry(0.5, 20, 14), k.glow(P.a2, 0.18), 0, 0.35, 0, R);
      var ppl = [];
      for (var i = 0; i < 12; i++) { var a = i / 12 * TAU + 0.26, elder = i % 2 === 0, s = elder ? 1.9 : 1.3; var m = k.mesh(new THREE.CapsuleGeometry(0.07 * s, 0.2 * s, 3, 10), k.S(elder ? P.a1 : P.soft), Math.cos(a) * 1.75, 0.17 * s, Math.sin(a) * 1.75, R); ppl.push(m); }
      var rings = [0, 1, 2].map(function () { var w = k.mesh(new THREE.TorusGeometry(0.35, 0.012, 8, 48), k.glow(P.a1, 0.8), 0, 0.5, 0, R); w.rotation.x = Math.PI / 2; return w; });
      var stories = [0, 2, 4, 6, 8, 10].map(function (i) { var a = ppl[i].position, b = ppl[(i + 5) % 12].position; return k.flow(k.arc(v(a.x, 0.5, a.z), v(b.x, 0.4, b.z), 0.9), 3, 0.035, k.glow(P.a1, 1), R); });
      upd.push(function (t) { fire.scale.y = 1 + 0.2 * Math.sin(t * 7); fh.scale.setScalar(1 + 0.1 * Math.sin(t * 5)); rings.forEach(function (w, i) { var u = fract(t * 0.35 + i / 3); w.position.y = 0.5 + u * 1.2; w.scale.setScalar(1 + u * 2.4); w.material.opacity = 0.8 * (1 - u); }); stories.forEach(function (f, i) { f.set(t * 0.2 + i * 0.2, true); }); });
      c.L(0, ppl[6].position.x, 1.0, ppl[6].position.z); c.L(1, ppl[1].position.x, 0.8, ppl[1].position.z); c.L(2, 0, 1.8, 0);
    } else if (vv === 'pairs' || vv === 'bank') {
      var pairs = vv === 'pairs', nodes = [], N = pairs ? 12 : 10;
      for (var n = 0; n < N; n++) {
        var p, tall = false;
        if (pairs) { var side = n < 6 ? -1 : 1, idx = n % 6; p = v(side * (1.6 + (idx % 2) * 0.5), 0, -1.1 + Math.floor(idx / 2) * 1.1); tall = side < 0; }
        else { var ba = n / N * TAU + 0.3; p = v(Math.cos(ba) * 2.1, 0, Math.sin(ba) * 1.8); }
        var sc = pairs ? (tall ? 1.5 : 1.05) : 1.45;
        k.mesh(new THREE.CapsuleGeometry(0.075 * sc, 0.2 * sc, 3, 10), k.S(pairs ? (tall ? P.a1 : P.a2) : [P.a1, P.soft, P.a2][n % 3]), p.x, 0.18 * sc, p.z, R);
        if (!pairs) { var cr = k.mesh(new THREE.TorusGeometry(0.22, 0.022, 8, 24), k.glow(P.a1, 0.7, false), p.x, 0.02, p.z, R); cr.rotation.x = Math.PI / 2; nodes.push({ p: p, ring: cr }); }
        else nodes.push({ p: p });
      }
      var links = [];
      if (pairs) { for (var q = 0; q < 6; q++) links.push([q, 6 + ((q * 5 + 2) % 6)]); }
      else { for (var q2 = 0; q2 < 12; q2++) { var a1 = Math.floor(r() * N), b1 = (a1 + 2 + Math.floor(r() * (N - 3))) % N; links.push([a1, b1]); } }
      var flows = links.map(function (l, li) {
        var A = nodes[l[0]].p.clone().setY(0.45), B = nodes[l[1]].p.clone().setY(0.45), cur = k.arc(A, B, pairs ? 0.7 : 0.45);
        k.tube(cur, 0.007, k.glow(P.soft, P.dark ? 0.5 : 0.65), R, 24);
        var rev = new THREE.QuadraticBezierCurve3(cur.v2.clone(), cur.v1.clone(), cur.v0.clone());
        var geo = pairs ? null : new THREE.CylinderGeometry(0.05, 0.05, 0.016, 14);
        return [k.flow(cur, pairs ? 2 : 1, 0.04, k.S(pairs ? P.a1 : P.a2), R, geo), k.flow(rev, pairs ? 2 : 1, 0.04, k.S(pairs ? P.a2 : P.a1), R, geo), l];
      });
      upd.push(function (t) { flows.forEach(function (f, i) { f[0].set(t * 0.22 + i * 0.17); f[1].set(t * 0.22 + i * 0.17 + 0.5); }); if (!pairs) nodes.forEach(function (nd, i) { nd.ring.scale.setScalar(1 + 0.25 * Math.max(0, Math.sin(t * 2.5 + i * 1.3))); }); });
      if (pairs) { c.L(0, -1.85, 0.9, -1.1); c.L(1, 1.85, 0.75, -1.1); c.L(2, 0, 1.25, 0.6); }
      else { var f0 = nodes[4].p, f1 = nodes[0].p; c.L(0, f0.x, 0.95, f0.z); c.L(1, 0, 1.15, 0.2); c.L(2, f1.x, 0.95, f1.z); }
    } else {
      var hs = [];
      k.mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.02, 40), k.S(k.mix(P.a2, P.dark ? P.ground : '#ffffff', 0.55)), 0, 0.01, 0, R);
      for (var h = 0; h < 7; h++) {
        var ha = Math.PI * (1.06 + h / 6 * 0.88), hx = Math.cos(ha) * 2.1, hz = Math.sin(ha) * 1.8;
        k.house(hx, hz, 0.58, 0.42 + (h % 3) * 0.1, k.mix(P.soft, '#ffffff', 0.4), P.a1, R);
        var hp = v(Math.cos(ha) * 1.45, 0, Math.sin(ha) * 1.22);
        var hm = k.mesh(new THREE.CapsuleGeometry(0.09, 0.22, 3, 8), k.S(P.a1), hp.x, 0.2, hp.z, R);
        var hg = k.mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 24), k.glow(P.a2, 0, false), hp.x, 0.02, hp.z, R); hg.rotation.x = Math.PI / 2;
        hs.push({ p: hp, g: hg, m: hm });
      }
      var path = k.curve([[-2.2, 0.01, 1.85], [-1.6, 0.01, 1.5], [-0.95, 0.01, 1.15], [-0.4, 0.01, 0.62], [0, 0.01, 0.08]]);
      k.tube(path, 0.12, k.S(P.dark ? k.mix(P.ground, '#ffffff', 0.15) : '#e9dcc0'), R, 60).scale.y = 0.15;
      var nc = k.mesh(new THREE.CapsuleGeometry(0.1, 0.24, 3, 8), k.S(P.a2), 0, 0.22, 0, R), np = v();
      upd.push(function (t) {
        var tc = t % 12, u = clamp(tc / 7, 0, 1);
        path.getPointAt(u, np);
        nc.position.set(np.x, 0.22 + (u < 1 ? Math.abs(Math.sin(t * 6)) * 0.03 : 0), np.z);
        hs.forEach(function (o, i) { var on = tc > 7.3 + i * 0.35 ? 1 : 0; o.g.material.opacity = 0.9 * on; o.g.scale.setScalar(1 + 0.3 * on * (0.5 + 0.5 * Math.sin(t * 4))); o.m.position.y = 0.2 + on * Math.abs(Math.sin(t * 5 + i)) * 0.07; });
      });
      c.L(0, -2.2, 0.7, 1.85); c.L(1, 0, 1.2, -1.8); c.L(2, -0.8, 0.38, 1.05);
    }
    return {
      frame: { min: [-3.0, 0, -2.5], max: [3.0, 1.6, 2.5], dir: [0, 0.62, 1], fov: 34, margin: 1.02 },
      rotate: 'sway', sway: 0.2,
      update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); }
    };
  };

  /* ---------- 12 · transit: loop, corridor ---------- */
  S.transit = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'loop', upd = [];
    k.lights(); k.disc(3.3, P.ground, R);
    if (vv === 'loop') {
      var track = k.curve([[-2.2, 0.03, -1.2], [0, 0.03, -1.6], [2.2, 0.03, -1.2], [2.5, 0.03, 0.4], [1.4, 0.03, 1.6], [-0.6, 0.03, 1.5], [-2.4, 0.03, 0.8]], true);
      k.tube(track, 0.035, k.S(P.dark ? P.soft : '#3a3f48'), R, 160, true);
      var zp = []; for (var u = 0.12; u <= 0.4; u += 0.02) zp.push(track.getPointAt(u).clone().setY(0.02));
      var zone = k.tube(k.curve(zp), 0.12, k.glow(P.a1, 0.4, false), R, 60);
      var stations = [0.05, 0.25, 0.45, 0.65, 0.85].map(function (u, i) { var p = track.getPointAt(u); k.mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 20), k.S(k.mix(P.soft, '#ffffff', 0.4)), p.x, 0.03, p.z, R); k.mesh(new THREE.BoxGeometry(0.34, 0.03, 0.2), k.S(P.a2), p.x, 0.42, p.z, R); k.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 6), k.S('#555555'), p.x, 0.2, p.z, R); return p; });
      var trams = [0, 1, 2].map(function () { var g = new THREE.Group(); R.add(g); k.mesh(new THREE.BoxGeometry(0.42, 0.15, 0.16), k.S(P.a2), 0, 0.12, 0, g); k.mesh(new THREE.BoxGeometry(0.34, 0.06, 0.17), k.S('#cfe3ff'), 0, 0.15, 0, g); return g; });
      for (var h = 0; h < 10; h++) { var a = r() * TAU, rr = r() < 0.5 ? 0.6 + r() * 0.6 : 2.6 + r() * 0.4; k.house(Math.cos(a) * rr, Math.sin(a) * rr * 0.8, 0.3, 0.2 + r() * 0.4, k.mix(P.soft, '#ffffff', 0.4), P.a1, R); }
      var tp = v(), tt = v();
      upd.push(function (t) { trams.forEach(function (g, i) { var u = fract(t * 0.045 + i / 3); track.getPointAt(u, tp); track.getTangentAt(u, tt); g.position.copy(tp); g.rotation.y = Math.atan2(-tt.z, tt.x); }); zone.material.opacity = 0.3 + 0.15 * Math.sin(t * 2); });
      var zm = track.getPointAt(0.26);
      c.L(0, zm.x, 0.65, zm.z - 0.25); c.L(1, stations[3].x, 0.75, stations[3].z); c.L(2, stations[1].x + 0.8, 0.75, stations[1].z + 0.1);
    } else {
      k.mesh(new THREE.BoxGeometry(6.4, 0.02, 0.7), k.S('#4d5561'), 0, 0.01, 0.6, R);
      var cor = new THREE.Group(); cor.rotation.y = -0.65; R.add(cor);
      k.mesh(new THREE.BoxGeometry(6.6, 0.03, 0.9), k.S(P.a1), 0, 0.016, 0, cor);
      var bridgeX = 0.6 / Math.sin(0.65) * 0;
      k.mesh(new THREE.BoxGeometry(1.2, 0.08, 0.9), k.S(k.mix(P.a1, '#ffffff', 0.2)), 0.7, 0.3, 0, cor);
      for (var tr = 0; tr < 14; tr++) { var tx = -3 + tr * 0.46; if (Math.abs(tx - 0.7) < 0.7) continue; k.tree(tx, (tr % 2 ? 0.32 : -0.32), 0.9, k.mix(P.a1, '#000000', 0.2), cor); }
      for (var hb = 0; hb < 12; hb++) { var hx = -2.6 + (hb % 6) * 1.0, hz = hb < 6 ? -1.5 : 1.7; k.house(hx + (r() - 0.5) * 0.2, hz + (r() - 0.5) * 0.3, 0.34, 0.25 + r() * 0.4, k.mix(P.soft, '#ffffff', 0.4), P.a2, R); }
      var animals = [0, 1, 2, 3, 4].map(function (i) { var m = k.mesh(new THREE.SphereGeometry(0.1, 14, 10), k.S([P.a2, '#8a5a3c', '#ffffff'][i % 3]), 0, 0.12, 0, cor); m.scale.set(1.3, 0.75, 0.75); return m; });
      upd.push(function (t) { animals.forEach(function (m, i) { var u = fract(t * 0.05 + i / 5), x = lerp(-3.1, 3.1, u); m.position.set(x, 0.1 + (Math.abs(x - 0.7) < 0.6 ? 0.25 : 0) + Math.abs(Math.sin(t * 6 + i)) * 0.03, Math.sin(u * 20 + i) * 0.12); }); });
      var cars = [0, 1].map(function (i) { return k.mesh(new THREE.BoxGeometry(0.3, 0.12, 0.16), k.S(['#ffffff', P.a2][i]), 0, 0.08, 0.6 + (i ? 0.15 : -0.15), R); });
      upd.push(function (t) { cars.forEach(function (m, i) { m.position.x = (i ? -1 : 1) * (fract(t * 0.12 + i * 0.5) * 6.4 - 3.2); }); });
      c.L(0, -1.6, 0.85, -1.25); c.L(1, 0.55, 0.85, -0.45); c.L(2, 2.4, 0.4, 0.95);
    }
    return {
      frame: { min: [-3.3, 0, -3.3], max: [3.3, 1.0, 3.3], dir: [0.3, 0.95, 1], fov: 34, margin: 1.02 },
      rotate: 'sway', sway: 0.15,
      update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); }
    };
  };

  /* ---------- 13 · globe: visa, commons ---------- */
  S.globe = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'visa', upd = [], RAD = 1.5;
    k.lights();
    var globe = new THREE.Group(); R.add(globe);
    k.mesh(new THREE.SphereGeometry(RAD, 48, 32), k.std(P.dark ? k.mix(P.bg, P.soft, 0.25) : k.mix(P.soft, '#ffffff', 0.35), { roughness: 0.7 }), 0, 0, 0, globe);
    var lineM = k.S(k.mix(P.soft, P.dark ? '#ffffff' : P.a1, 0.35));
    for (var m = 0; m < 6; m++) { var mer = k.mesh(new THREE.TorusGeometry(RAD + 0.004, 0.005, 4, 96), lineM, 0, 0, 0, globe); mer.rotation.y = m / 6 * Math.PI; }
    [-60, -30, 0, 30, 60].forEach(function (lat) { var la = lat * Math.PI / 180, ring = k.mesh(new THREE.TorusGeometry(Math.cos(la) * RAD + 0.004, 0.005, 4, 96), lineM, 0, Math.sin(la) * RAD, 0, globe); ring.rotation.x = Math.PI / 2; });
    function ll(lat, lon, h) { var a = lat * Math.PI / 180, b = lon * Math.PI / 180, rr = RAD + (h || 0); return v(rr * Math.cos(a) * Math.cos(b), rr * Math.sin(a), -rr * Math.cos(a) * Math.sin(b)); }
    var cities = [[29.8, -95.4], [52.5, 13.4], [6.5, 3.4], [35.7, 139.7], [19.4, -99.1], [19.1, 72.9], [-23.5, -46.6], [37.6, 127.0], [-33.9, 18.4], [48.9, 2.35]];
    var pts = cities.map(function (q, i) { var p = ll(q[0], q[1], 0.01); k.mesh(new THREE.SphereGeometry(i === 0 ? 0.075 : 0.05, 12, 8), k.S(i === 0 ? P.a2 : P.a1), p.x, p.y, p.z, globe); return p; });
    function gc(a, b, lift) { var pts2 = []; var na = a.clone().normalize(), nb = b.clone().normalize(); for (var i = 0; i <= 24; i++) { var u = i / 24, d = new THREE.Vector3().copy(na).lerp(nb, u).normalize(); pts2.push(d.multiplyScalar(RAD + lift * Math.sin(u * Math.PI) + 0.01)); } return k.curve(pts2); }
    var home = pts[0], base = Math.atan2(-home.x, home.z) - 0.55;
    globe.rotation.y = vv === 'commons' ? base + 0.3 : base;
    if (vv === 'visa') {
      [1, 3, 4, 6].forEach(function (hi, i) { var cur = gc(home, pts[hi], 0.55); k.tube(cur, 0.008, k.glow(P.soft, 0.55), globe, 48); var out = k.flow(cur, 2, 0.04, k.glow(P.a1, 1), globe), back = k.flow(gc(pts[hi], home, 0.55), 1, 0.04, k.glow(P.a2, 1), globe); upd.push(function (t) { out.set(t * 0.12 + i * 0.25); back.set(t * 0.12 + i * 0.25 + 0.5); }); });
      upd.push(function (t) { globe.rotation.y = base + Math.sin(t * 0.2) * 0.25; });
    } else {
      var ring = k.mesh(new THREE.TorusGeometry(2.05, 0.03, 10, 128), k.glow(P.a1, 0.85), 0, 0, 0, R); ring.rotation.x = Math.PI / 2 - 0.35;
      var Y = v(0, 1, 0);
      pts.forEach(function (p0, i) {
        var p = p0.clone().applyAxisAngle(Y, globe.rotation.y), th = Math.atan2(p.z, p.x), ph = Math.atan2(Math.sin(th) / Math.cos(0.35), Math.cos(th));
        var tgt = v(2.05 * Math.cos(ph), 2.05 * Math.sin(ph), 0).applyEuler(ring.rotation);
        var cur = k.curve([p, p.clone().multiplyScalar(1.22), tgt]);
        k.tube(cur, 0.006, k.glow(P.soft, 0.5), R, 24);
        var f = k.flow(cur, 2, 0.03, k.S(P.a2), R, new THREE.BoxGeometry(0.06, 0.06, 0.06));
        upd.push(function (t) { f.set(t * 0.15 + i * 0.1); });
      });
      upd.push(function (t) { ring.material.opacity = 0.6 + 0.25 * Math.sin(t * 2); });
    }
    c.L(0, home.x, home.y + 0.3, home.z, { parent: globe });
    var hostP = vv === 'visa' ? pts[1] : pts[4];
    c.L(1, hostP.x * 1.05, hostP.y + 0.3, hostP.z * 1.05, { parent: globe });
    if (vv === 'visa') { var mid = gc(home, pts[1], 0.55).getPointAt(0.5); c.L(2, mid.x, mid.y + 0.18, mid.z, { parent: globe }); }
    else c.L(2, 0, -1.95, 1.0);
    return {
      frame: { dir: [0, 0.22, 1], fov: 34, margin: 1.1 },
      rotate: 'sway', sway: 0.15,
      update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); }
    };
  };

  /* ---------- 14 · energy: microgrid, carbon, compute ---------- */
  S.energy = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'microgrid', upd = [];
    k.lights(); k.disc(3.2, P.ground, R);
    var sun = k.mesh(new THREE.SphereGeometry(0.24, 24, 16), k.glow(P.a2, 1, false), -1.75, 1.05, -2.75, R);
    var sunHalo = k.mesh(new THREE.SphereGeometry(0.42, 20, 14), k.glow(P.a2, 0.22, false), -1.75, 1.05, -2.75, R);
    var panel = k.std('#1c2f6e', { roughness: 0.3, metalness: 0.35, emissive: '#1c2f6e', emissiveIntensity: 0.15 });
    for (var px = 0; px < 4; px++) for (var pz = 0; pz < 3; pz++) { var pm = k.mesh(new THREE.BoxGeometry(0.42, 0.03, 0.28), panel, -2.3 + px * 0.48, 0.22, -1.7 + pz * 0.45, R); pm.rotation.x = -0.45; k.mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), k.S('#888888'), -2.3 + px * 0.48, 0.1, -1.7 + pz * 0.45, R); }
    var homes = [];
    for (var h = 0; h < 6; h++) { var a = 0.15 + h / 5 * 1.25, hp = v(Math.cos(a) * 2.25, 0, Math.sin(a) * 2.0 + 0.1); k.house(hp.x, hp.z, 0.42, 0.34, k.mix(P.soft, '#ffffff', 0.45), vv === 'carbon' ? '#1c2f6e' : P.a1, R); homes.push(hp); }
    var hub = v(0.4, 0.4, -0.6), L1 = [0.4, 1.25, -0.6];
    if (vv === 'microgrid') {
      var cells = [-0.25, 0, 0.25].map(function (dx) { k.mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.6, 18), k.std(P.soft, { transparent: true, opacity: 0.35, depthWrite: false }), hub.x + dx, 0.3, hub.z, R); return k.mesh(new THREE.CylinderGeometry(0.09, 0.09, 1, 16), k.std(P.a1, { emissive: P.a1, emissiveIntensity: 0.4 }), hub.x + dx, 0.3, hub.z, R); });
      upd.push(function (t) { var lv = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(t * 0.5)); cells.forEach(function (m) { m.scale.y = lv * 0.58; m.position.y = 0.01 + lv * 0.29; }); });
    } else if (vv === 'compute') {
      var leds = [];
      [-0.35, 0, 0.35].forEach(function (dx) { k.mesh(new THREE.BoxGeometry(0.3, 0.95, 0.36), k.S('#20242c'), hub.x + dx, 0.475, hub.z, R); for (var l = 0; l < 6; l++) leds.push(k.mesh(new THREE.BoxGeometry(0.2, 0.02, 0.01), k.glow(l % 2 ? P.a1 : P.a2, 1, false), hub.x + dx, 0.15 + l * 0.14, hub.z + 0.185, R)); });
      upd.push(function (t) { leds.forEach(function (m, i) { m.material.opacity = 0.3 + 0.7 * (Math.sin(t * 6 + i * 1.7) > 0 ? 1 : 0.2); }); });
      L1 = [0.4, 1.35, -0.6];
    } else {
      for (var tr = 0; tr < 12; tr++) { var ta = r() * TAU, rr = 0.7 + r() * 1.2; k.tree(Math.cos(ta) * rr * 0.9 + 0.3, Math.sin(ta) * rr * 0.7 - 0.2, 1.1 + r() * 0.7, k.mix(P.a1, '#000000', 0.15), R); }
      var NC = 50, co2 = k.inst(new THREE.SphereGeometry(0.035, 8, 6), k.glow('#8a919c', 0.8, false), NC, R), cs = []; co2.userData.nofit = true;
      for (var q = 0; q < NC; q++) cs.push([(r() - 0.5) * 3, (r() - 0.5) * 2.4, r()]);
      upd.push(function (t) { for (var i = 0; i < NC; i++) { var s = cs[i], u = fract(t * 0.1 + s[2]); k.put(co2, i, s[0] * (1 - u * 0.6) + 0.3, 1.9 - u * 1.7, s[1] * (1 - u * 0.6) - 0.2, 1 - u * 0.5); } co2.instanceMatrix.needsUpdate = true; });
      L1 = [0.6, 1.5, -0.2];
    }
    if (vv !== 'carbon') {
      var feed = k.arc(v(-1.6, 0.35, -1.2), hub.clone(), 0.5); k.tube(feed, 0.01, k.glow(P.a2, 0.5, false), R, 24);
      var ff = k.flow(feed, 4, 0.04, k.glow(P.a2, 1, false), R);
      var outs = homes.map(function (hp, i) { var cur = k.arc(hub.clone(), v(hp.x, 0.3, hp.z), 0.45); k.tube(cur, 0.008, k.glow(vv === 'compute' ? P.a1 : P.a2, 0.45, false), R, 24); return k.flow(cur, 2, 0.035, k.glow(vv === 'compute' ? P.a1 : P.a2, 1, false), R); });
      upd.push(function (t) { ff.set(t * 0.3); outs.forEach(function (f, i) { f.set(t * 0.25 + i * 0.15); }); });
    }
    upd.push(function (t) { sunHalo.scale.setScalar(1 + 0.12 * Math.sin(t * 1.6)); });
    c.L(0, -1.6, 0.85, -1.25); c.L(1, L1[0], L1[1], L1[2]); c.L(2, homes[3].x, 0.95, homes[3].z);
    return {
      frame: { min: [-3.2, 0, -3.0], max: [3.2, 2.8, 3.0], dir: [0, 0.7, 1], fov: 34, margin: 1.02 },
      rotate: 'sway', sway: 0.18,
      update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); }
    };
  };

  /* ---------- 15 · water: fountain, bath ---------- */
  S.water = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'fountain', upd = [], WATER = '#4aa3ff';
    k.lights(); k.disc(3.0, P.dark ? P.ground : k.mix(P.ground, '#ffffff', 0.25), R);
    if (vv === 'fountain') {
      [1.4, 2.2].forEach(function (rr) { var g = k.mesh(new THREE.RingGeometry(rr - 0.02, rr + 0.02, 96), k.S(k.mix(P.ground, '#000000', 0.15)), 0, 0.004, 0, R); g.rotation.x = -Math.PI / 2; });
      var rim = k.mesh(new THREE.TorusGeometry(0.85, 0.08, 10, 64), k.S('#d9d4c9'), 0, 0.12, 0, R); rim.rotation.x = Math.PI / 2;
      k.mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.16, 48), k.S('#cfc8bb'), 0, 0.06, 0, R);
      k.mesh(new THREE.CircleGeometry(0.8, 48), k.std(WATER, { transparent: true, opacity: 0.85, roughness: 0.15 }), 0, 0.15, 0, R).rotation.x = -Math.PI / 2;
      k.mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.7, 14), k.S('#d9d4c9'), 0, 0.45, 0, R);
      var NS = 90, spray = k.inst(new THREE.SphereGeometry(0.022, 6, 4), k.std(WATER, { transparent: true, opacity: 0.85 }), NS, R), sd = [];
      for (var i = 0; i < NS; i++) sd.push([r() * TAU, r(), 0.5 + r() * 0.3]);
      upd.push(function (t) { for (var i = 0; i < NS; i++) { var s = sd[i], u = fract(t * 0.8 + s[1]), d = u * s[2] * 0.9; k.put(spray, i, Math.cos(s[0]) * d, 0.8 + u * 0.55 - u * u * 1.1, Math.sin(s[0]) * d); } spray.instanceMatrix.needsUpdate = true; });
      var st = v(1.85, 0, 1.0);
      k.mesh(new THREE.BoxGeometry(0.26, 0.62, 0.2), k.S(P.a1), st.x, 0.31, st.z, R);
      k.mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 8), k.S('#d9d4c9'), st.x, 0.5, st.z + 0.12, R).rotation.x = Math.PI / 2;
      var bottle = k.mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.14, 12), k.std(WATER, { transparent: true, opacity: 0.8 }), st.x, 0.33, st.z + 0.2, R);
      k.mesh(new THREE.CapsuleGeometry(0.06, 0.16, 3, 8), k.S(P.a2), st.x + 0.08, 0.15, st.z + 0.42, R);
      upd.push(function (t) { var f = fract(t / 4); bottle.scale.y = 0.3 + 0.7 * f; bottle.position.y = 0.27 + 0.07 * (0.3 + 0.7 * f); });
      [[-2.1, -1.0], [2.0, -1.3], [-1.6, 1.7], [0.3, -2.3]].forEach(function (q) { k.tree(q[0], q[1], 1.5, P.dark ? P.soft : '#4f9d45', R); });
      var ppl = k.people(6, [P.soft, '#ffffff', P.a2], R), ps = [];
      for (var p = 0; p < 6; p++) ps.push([r() * TAU, 1.5 + r() * 0.6, r() < 0.5 ? 1 : -1]);
      upd.push(function (t) { ps.forEach(function (s, i) { var a = s[0] + t * 0.08 * s[2]; ppl.set(i, Math.cos(a) * s[1], Math.sin(a) * s[1]); }); ppl.done(); });
      c.L(0, 0, 1.75, 0); c.L(1, st.x, 1.0, st.z); c.L(2, -1.6, 0.45, 2.25);
    } else {
      var wood = '#8a5a3c', hut = v(-0.6, 0, -0.3);
      k.mesh(new THREE.BoxGeometry(1.2, 0.75, 0.95), k.S(wood), hut.x, 0.375, hut.z, R);
      for (var b = 0; b < 6; b++) k.mesh(new THREE.BoxGeometry(1.21, 0.015, 0.96), k.S(k.mix(wood, '#000000', 0.2)), hut.x, 0.1 + b * 0.12, hut.z, R);
      var roof = k.mesh(new THREE.ConeGeometry(0.95, 0.4, 4), k.S('#3a3f48'), hut.x, 0.95, hut.z, R); roof.rotation.y = Math.PI / 4;
      k.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.45, 10), k.S('#2a2a2a'), hut.x + 0.3, 1.15, hut.z - 0.2, R);
      k.mesh(new THREE.BoxGeometry(0.3, 0.5, 0.02), k.S('#3a2a1e'), hut.x + 0.25, 0.25, hut.z + 0.48, R);
      var NS2 = 40, steam = k.inst(new THREE.SphereGeometry(0.07, 8, 6), k.std('#ffffff', { transparent: true, opacity: 0.55, depthWrite: false }), NS2, R), ss = [];
      for (var s = 0; s < NS2; s++) ss.push([r(), r() * TAU]);
      upd.push(function (t) { for (var i = 0; i < NS2; i++) { var q = ss[i], u = fract(t * 0.25 + q[0]); k.put(steam, i, hut.x + 0.3 + Math.cos(q[1]) * u * 0.35, 1.4 + u * 1.2, hut.z - 0.2 + Math.sin(q[1]) * u * 0.25, 0.5 + u * 1.4); } steam.instanceMatrix.needsUpdate = true; });
      var pool = v(1.35, 0, 0.75);
      k.mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.28, 40), k.S('#cfd6df'), pool.x, 0.14, pool.z, R);
      k.mesh(new THREE.CircleGeometry(0.52, 40), k.std('#9fd6ff', { transparent: true, opacity: 0.9, roughness: 0.1 }), pool.x, 0.285, pool.z, R).rotation.x = -Math.PI / 2;
      var bathers = k.people(5, [P.a2, P.soft, '#ffffff', P.a1], R);
      upd.push(function (t) {
        bathers.set(0, pool.x - 0.15, pool.z, 0.12 + Math.sin(t * 2) * 0.02); bathers.set(1, pool.x + 0.18, pool.z + 0.12, 0.12 + Math.sin(t * 2 + 1) * 0.02);
        for (var i = 2; i < 5; i++) { var u = fract(t * 0.08 + i / 3), x = lerp(hut.x + 0.25, pool.x - 0.5, Math.sin(u * Math.PI)), z = lerp(hut.z + 0.6, pool.z + 0.1, Math.sin(u * Math.PI)); bathers.set(i, x, z + (i - 3) * 0.15); }
        bathers.done();
      });
      c.L(0, hut.x, 1.45, hut.z + 0.3); c.L(1, pool.x, 0.75, pool.z); c.L(2, hut.x + 0.8, 2.6, hut.z - 0.2);
    }
    return {
      frame: { min: [-3.0, 0, -3.0], max: [3.0, 1.9, 3.0], dir: [0, 0.78, 1], fov: 34, margin: 1.02 },
      rotate: 'sway', sway: 0.18,
      update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); }
    };
  };

  /* ---------- 16 · stairs: blocks, two tracks ---------- */
  S.stairs = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'blocks', upd = [];
    k.lights(); k.grid(8, 16, R, 0);
    if (vv === 'two') {
      var steps = 7, H = 0.26, tracks = [{ z: -0.55, col: P.a1, book: true }, { z: 0.55, col: P.a2, book: false }], climbers = [];
      tracks.forEach(function (tr, ti) {
        for (var s = 0; s < steps; s++) {
          var x = -2.2 + s * 0.55, h = (s + 1) * H;
          if (tr.book) { for (var b = 0; b < s + 1; b++) k.mesh(new THREE.BoxGeometry(0.5, H * 0.92, 0.62), k.S(b % 2 ? tr.col : k.mix(tr.col, '#ffffff', 0.35)), x, H / 2 + b * H, tr.z, R); }
          else k.mesh(new THREE.BoxGeometry(0.5, h, 0.62), k.S(s % 2 ? tr.col : k.mix(tr.col, '#ffffff', 0.25)), x, h / 2, tr.z, R);
        }
        climbers.push({ m: k.mesh(new THREE.CapsuleGeometry(0.07, 0.18, 3, 10), k.S(ti ? P.a1 : P.a2), 0, 0, tr.z, R), ph: ti * 0.5 });
      });
      k.mesh(new THREE.BoxGeometry(0.9, (steps) * H, 1.8), k.S(P.dark ? P.soft : '#ffffff'), -2.2 + steps * 0.55 + 0.17, steps * H / 2, 0, R);
      var topY = steps * H;
      var flag = k.mesh(new THREE.PlaneGeometry(0.4, 0.26), k.std(P.a1, { side: THREE.DoubleSide }), -2.2 + steps * 0.55 + 0.37, topY + 0.75, 0, R);
      k.mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 8), k.S('#444444'), -2.2 + steps * 0.55 + 0.17, topY + 0.45, 0, R);
      upd.push(function (t) { flag.rotation.y = Math.sin(t * 2) * 0.3; climbers.forEach(function (o) { var u = fract(t * 0.1 + o.ph), s = Math.min(steps, Math.floor(u * (steps + 1))), f = fract(u * (steps + 1)); var y0 = s * H, x = -2.2 + Math.min(s, steps - 1) * 0.55 + (s === steps ? 0.6 : 0); o.m.position.set(x - 0.55 + 0.55 * ease(f), y0 + 0.17 + Math.sin(f * Math.PI) * 0.12, o.m.position.z); }); });
      c.L(0, -1.4, 1.35, -0.55); c.L(1, -1.4, 1.2, 0.6); c.L(2, 1.8, topY + 0.5, 0.6);
      return { frame: { min: [-2.6, 0, -1.2], max: [2.4, 2.9, 1.2], dir: [0.2, 0.42, 1], fov: 34, margin: 1.03 }, rotate: 'sway', sway: 0.2, update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); } };
    }
    var N = 9, H2 = 0.24, pts = [];
    for (var s2 = 0; s2 < N; s2++) {
      var u = s2 / (N - 1), x2 = lerp(-2.2, 2.2, u), z2 = Math.sin(u * Math.PI) * -0.6, h2 = (s2 + 1) * H2;
      k.mesh(new THREE.BoxGeometry(0.5, h2, 0.6), k.S(k.mix(P.soft, P.a1, u)), x2, h2 / 2, z2, R);
      pts.push(v(x2, h2, z2));
    }
    var cert = k.mesh(new THREE.BoxGeometry(0.42, 0.3, 0.03), k.std('#ffffff', { emissive: P.a2, emissiveIntensity: 0.15 }), pts[N - 1].x, pts[N - 1].y + 0.6, pts[N - 1].z, R);
    var seal = k.mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 16), k.S(P.a2), pts[N - 1].x + 0.12, pts[N - 1].y + 0.52, pts[N - 1].z + 0.02, R); seal.rotation.x = Math.PI / 2;
    var learner = k.mesh(new THREE.CapsuleGeometry(0.075, 0.18, 3, 10), k.S(P.a2), 0, 0, 0, R);
    upd.push(function (t) { cert.rotation.y = Math.sin(t) * 0.4; cert.position.y = pts[N - 1].y + 0.6 + Math.sin(t * 1.4) * 0.05; var u = fract(t * 0.09), f = u * (N - 1), s = Math.floor(f), w = f - s, a = pts[s], b = pts[Math.min(N - 1, s + 1)]; learner.position.set(lerp(a.x, b.x, ease(w)), lerp(a.y, b.y, ease(w)) + 0.17 + Math.sin(w * Math.PI) * 0.12, lerp(a.z, b.z, ease(w))); });
    c.L(0, pts[0].x, pts[0].y + 0.5, pts[0].z + 0.2); c.L(1, pts[4].x, pts[4].y + 0.55, pts[4].z); c.L(2, pts[N - 1].x - 0.2, pts[N - 1].y + 1.15, pts[N - 1].z);
    return { frame: { min: [-2.6, 0, -1.2], max: [2.6, 3.4, 0.6], dir: [0, 0.35, 1], fov: 34, margin: 1.03 }, rotate: 'sway', sway: 0.2, update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); } };
  };

  /* ---------- 17 · cards: board, registry ---------- */
  S.cards = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, vv = c.d.vv || 'board', upd = [];
    k.lights();
    if (vv === 'board') {
      k.mesh(new THREE.BoxGeometry(4.6, 2.7, 0.08), k.S(P.dark ? k.mix(P.bg, P.soft, 0.22) : '#ffffff'), 0, 0, -0.1, R);
      var heads = [P.a2, k.mix(P.a1, P.a2, 0.5), P.a1];
      [-1.5, 0, 1.5].forEach(function (x, i) { k.mesh(new THREE.BoxGeometry(1.35, 0.16, 0.04), k.S(heads[i]), x, 1.15, -0.03, R); if (i) k.mesh(new THREE.BoxGeometry(0.02, 2.4, 0.03), k.S(k.mix(P.soft, P.bg, 0.3)), x - 0.75, 0, -0.04, R); });
      var cards = [];
      for (var n = 0; n < 10; n++) { var col = ['#ffffff', P.soft, '#ffd23f', k.mix(P.a1, '#ffffff', 0.55)][n % 4], m = k.mesh(new THREE.BoxGeometry(0.95, 0.34, 0.04), k.S(col), 0, 0, 0.02, R); k.mesh(new THREE.BoxGeometry(0.6, 0.04, 0.01), k.S('#9aa3b5'), -0.1, 0.06, 0.025, m); k.mesh(new THREE.BoxGeometry(0.4, 0.04, 0.01), k.S('#9aa3b5'), -0.2, -0.06, 0.025, m); cards.push({ m: m, ph: n / 10, slot: n % 4 }); }
      upd.push(function (t) { cards.forEach(function (o) { var u = fract(t * 0.05 + o.ph), f = u * 3, col = Math.min(2, Math.floor(f)), w = f - col, move = w > 0.85 && col < 2 ? ease((w - 0.85) / 0.15) : 0; o.m.position.set(-1.5 + (col + move) * 1.5, 0.78 - o.slot * 0.46, 0.02 + move * 0.2); }); });
      c.L(0, -1.5, 1.52, 0.1); c.L(1, 0, 1.52, 0.1); c.L(2, 1.5, 1.52, 0.1);
      return { frame: { min: [-2.4, -1.45, -0.3], max: [2.4, 1.75, 0.4], dir: [0, 0.06, 1], fov: 34, margin: 1.03 }, rotate: 'sway', sway: 0.22, update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); } };
    }
    k.disc(3.0, P.ground, R);
    var stack = [];
    for (var s = 0; s < 9; s++) stack.push(k.mesh(new THREE.BoxGeometry(1.1, 0.05, 0.75), k.S(s % 2 ? '#ffffff' : k.mix(P.soft, '#ffffff', 0.5)), 0, 0.12 + s * 0.15, 0, R));
    [-0.5, 0.5].forEach(function (x) { k.mesh(new THREE.BoxGeometry(0.04, 1.45, 0.04), k.S(P.a1), x, 0.72, -0.34, R); k.mesh(new THREE.BoxGeometry(0.04, 1.45, 0.04), k.S(P.a1), x, 0.72, 0.34, R); });
    var sys = [];
    for (var y = 0; y < 6; y++) { var a = y / 6 * TAU + 0.3, p = v(Math.cos(a) * 2.2, 0.22, Math.sin(a) * 1.9); k.mesh(new THREE.BoxGeometry(0.42, 0.44, 0.42), k.S(P.a2), p.x, 0.22, p.z, R); var led = k.mesh(new THREE.SphereGeometry(0.04, 10, 8), k.glow(P.a1, 1, false), p.x, 0.5, p.z, R); var cur = k.arc(v(p.x, 0.45, p.z), v(0, 0.6, 0), 0.4); k.tube(cur, 0.007, k.glow(P.soft, 0.55, false), R, 20); sys.push({ p: p, led: led, f: k.flow(cur, 1, 0.04, k.glow(P.a1, 1, false), R) }); }
    var pub = k.mesh(new THREE.BoxGeometry(0.9, 0.6, 0.03), k.std('#ffffff', { emissive: P.a1, emissiveIntensity: 0.12 }), 0, 0, 0, R);
    k.mesh(new THREE.BoxGeometry(0.6, 0.05, 0.01), k.S(P.a1), 0, 0.18, 0.02, pub); k.mesh(new THREE.BoxGeometry(0.7, 0.03, 0.01), k.S('#9aa3b5'), 0, 0.04, 0.02, pub); k.mesh(new THREE.BoxGeometry(0.5, 0.03, 0.01), k.S('#9aa3b5'), -0.1, -0.06, 0.02, pub); k.mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 16), k.S(P.a2), 0.3, -0.18, 0.02, pub).rotation.x = Math.PI / 2;
    var pubHome = v(1.6, 1.75, 0.6);
    upd.push(function (t) {
      var cyc = (t % 5) / 5, idx = Math.floor(t / 5) % 9, card = stack[idx];
      stack.forEach(function (m, i) { m.position.x = i === idx ? Math.sin(cyc * Math.PI) * 0.55 : 0; });
      pub.position.copy(v(card.position.x, card.position.y, 0)).lerp(pubHome, ease(Math.min(1, cyc * 1.6)));
      pub.scale.setScalar(0.5 + 0.5 * ease(Math.min(1, cyc * 1.6)));
      sys.forEach(function (s, i) { s.f.set(t * 0.3 + i * 0.17); s.led.material.opacity = 0.4 + 0.6 * Math.abs(Math.sin(t * 3 + i)); });
    });
    c.L(0, 0, 1.75, 0); c.L(1, sys[1].p.x, 0.85, sys[1].p.z); c.L(2, pubHome.x, pubHome.y + 0.5, pubHome.z);
    return { frame: { min: [-2.7, 0, -2.5], max: [2.7, 2.6, 2.5], dir: [0, 0.6, 1], fov: 34, margin: 1.02 }, rotate: 'sway', sway: 0.2, update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); } };
  };

  /* ---------- 18 · lottery: tokens drawn from a board ---------- */
  S.lottery = function (c) {
    var THREE = c.THREE, k = c.k, P = c.P, R = c.pivot, v = k.v, r = c.r, upd = [];
    k.lights();
    k.mesh(new THREE.BoxGeometry(5.3, 0.12, 5.3), k.S(P.ground), 0, -0.06, 0, R);
    var N = 100, toks = k.inst(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 24), k.std('#ffffff', { roughness: 0.4 }), N, R), rise = new Float32Array(N), YOU = 44;
    for (var i = 0; i < N; i++) k.color(toks, i, i === YOU ? P.a2 : k.mix(P.soft, '#ffffff', 0.4));
    var sets = [];
    for (var s = 0; s < 6; s++) { var set = []; while (set.length < 4) { var q = Math.floor(r() * N); if (q !== YOU && set.indexOf(q) < 0) set.push(q); } if (s % 3 === 2) set[0] = YOU; sets.push(set); }
    var lastSet = -1;
    function xz(i) { return [(i % 10 - 4.5) * 0.5, (Math.floor(i / 10) - 4.5) * 0.5]; }
    var youLab = c.L(0, 0, 0, 0, { dyn: true }), drawLab = c.L(1, 0, 0, 0, { dyn: true });
    upd.push(function (t, dt) {
      var si = Math.floor(t / 2.2) % sets.length, set = sets[si];
      if (si !== lastSet) { for (var j = 0; j < N; j++) if (j !== YOU) k.color(toks, j, k.mix(P.soft, '#ffffff', 0.4)); set.forEach(function (q) { if (q !== YOU) k.color(toks, q, P.a1); }); toks.instanceColor.needsUpdate = true; lastSet = si; }
      for (var i = 0; i < N; i++) {
        var on = set.indexOf(i) >= 0; rise[i] += ((on ? 1 : 0) - rise[i]) * Math.min(1, (dt || 0.016) * 4);
        var p = xz(i); k.put(toks, i, p[0], 0.03 + rise[i] * 0.55, p[1], 1, 1, 1, 0, rise[i] * Math.sin(t * 3 + i) * 0.6, 0);
      }
      toks.instanceMatrix.needsUpdate = true;
      var yp = xz(YOU); if (youLab) youLab.position.set(yp[0], 0.45 + rise[YOU] * 0.55, yp[1]);
      var d0 = set[0] === YOU ? set[1] : set[0], dp = xz(d0); if (drawLab) drawLab.position.set(dp[0], 0.95, dp[1]);
    });
    c.L(2, 0, 0.35, 2.85);
    return { frame: { min: [-2.7, -0.1, -2.7], max: [2.7, 1.3, 2.9], dir: [0, 1.05, 1], fov: 34, margin: 1.02 }, rotate: 'sway', sway: 0.18, update: function (t, dt) { for (var u = 0; u < upd.length; u++) upd[u](t, dt); } };
  };

  window.BillScenes = { mount: mount, list: function () { return Object.keys(S); }, version: '2.0' };
})();
