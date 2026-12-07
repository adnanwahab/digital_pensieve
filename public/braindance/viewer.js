import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { decodeSelection } from './selection-client.js';
import { validateSplatFile } from './splat-utils.js';
import { ariaToViewer, trajectoryAt } from './aria-model.js';

const COLORS = { observation: '#5fe0d1', question: '#ffbb71', hypothesis: '#bd9dff' };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const DEPTH_PALETTE = [new THREE.Color('#3c326b'), new THREE.Color('#387fbc'), new THREE.Color('#91f0d8')];

export const DEMO_CLUES = [
  { id: 'demo-book', title: 'The open notebook', note: 'Fictional sample: an unfinished sketch rests on the bedside table. What would you ask about it?', kind: 'observation', position: [-3.04, 0.86, 0.70], objectHint: 'Notebook' },
  { id: 'demo-screen', title: 'A paused conversation', note: 'Fictional sample: a laptop on the desk. Pin an observation separately from your interpretation.', kind: 'question', position: [1.30, 1.42, -1.96], objectHint: 'Laptop' },
  { id: 'demo-window', title: 'The blue window', note: 'Fictional sample: the room faces a bright window. Light and reflections can make reconstruction unreliable here.', kind: 'observation', position: [-0.65, 2.06, -3.03], objectHint: 'Window' },
  { id: 'demo-plant', title: 'A trace of care', note: 'Fictional sample: a plant beside the cabinet. A clue can hold a memory, a question, or a story.', kind: 'hypothesis', position: [3.05, 1.08, 1.66], objectHint: 'Plant' },
];

function disposeTree(root) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  root.traverse(o => {
    if (o.geometry) geometries.add(o.geometry);
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
      if (!m) continue;
      materials.add(m);
      for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
      for (const u of Object.values(m.uniforms || {})) if (u?.value?.isTexture) textures.add(u.value);
    }
    const original = o.userData.originalMaterial;
    for (const m of (Array.isArray(original) ? original : [original])) {
      if (!m) continue;
      materials.add(m);
      for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
    }
    if (o.userData.depthMaterial) materials.add(o.userData.depthMaterial);
  });
  geometries.forEach(g => g.dispose());
  materials.forEach(m => m.dispose());
  textures.forEach(t => t.dispose());
  root.clear();
}

function canvasTexture(draw, width = 256, height = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function depthColor(t, target = new THREE.Color()) {
  // Far violet, middle blue, near mint. Colors are a display of relative depth.
  const [a, b, c] = DEPTH_PALETTE;
  return t < .5 ? target.copy(a).lerp(b, t * 2) : target.copy(b).lerp(c, (t - .5) * 2);
}

/**
 * A bounded, software point-cloud preview for environments without WebGL.
 * It uses the same scene, camera, controls, source geometry and raycasting as
 * the WebGL viewer. This is a display fallback, never a reconstruction step.
 */
class SoftwarePreviewRenderer {
  constructor() {
    this.domElement = document.createElement('canvas');
    this.context = this.domElement.getContext('2d', { alpha: false });
    if (!this.context) throw new Error('Neither WebGL nor a Canvas2D preview is available in this browser.');
    this.shadowMap = {}; this.pixelRatio = 1; this.width = 640; this.height = 480;
    this.pointBudget = 12000; this.previewStyle = 'surface';
    this._lastRender = -Infinity; this._frame = null; this._loop = null;
    this._colorCache = new WeakMap(); this._gradient = [];
    for (let i = 0; i < 256; i++) this._gradient.push('#' + depthColor(i / 255).getHexString());
  }

  setPixelRatio(ratio) { this.pixelRatio = Math.min(Number(ratio) || 1, 1.5); }

  setSize(width, height) {
    this.width = Math.max(1, Math.round(width)); this.height = Math.max(1, Math.round(height));
    this.domElement.width = Math.round(this.width * this.pixelRatio);
    this.domElement.height = Math.round(this.height * this.pixelRatio);
    this._lastRender = -Infinity;
  }

  setAnimationLoop(callback) {
    if (this._frame !== null) cancelAnimationFrame(this._frame);
    this._frame = null; this._loop = callback;
    if (!callback) return;
    const tick = time => {
      if (!this._loop) return;
      this._loop(time);
      if (this._loop) this._frame = requestAnimationFrame(tick);
    };
    this._frame = requestAnimationFrame(tick);
  }

  _colorsFor(geometry, material) {
    const attribute = geometry.attributes.color;
    if (!attribute) return null;
    const cached = this._colorCache.get(geometry);
    if (cached?.attribute === attribute && cached.version === attribute.version) return cached.colors;
    const colors = new Array(attribute.count), c = new THREE.Color();
    for (let i = 0; i < attribute.count; i++) colors[i] = '#' + c.fromBufferAttribute(attribute, i).getHexString();
    this._colorCache.set(geometry, { attribute, version: attribute.version, colors });
    return colors;
  }

  render(scene, camera, force = false) {
    const now = performance.now();
    if (!force && now - this._lastRender < 45) return;
    this._lastRender = now;
    const ctx = this.context, width = this.width, height = this.height;
    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = scene.background?.isColor ? '#' + scene.background.getHexString() : '#080f18';
    ctx.fillRect(0, 0, width, height);
    scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    const content = scene.getObjectByName('scene-content');
    if (!content) return;
    const candidates = [], preferred = [];
    content.traverse(object => {
      if (!object.isPoints || !object.geometry?.attributes.position || object.userData.decorative) return;
      candidates.push(object);
      if (object.userData.sampledCloud || object.userData.frameSurface) preferred.push(object);
    });
    // The sampled point group may be hidden in the WebGL surface mode.
    // Its geometry remains the preferred software representation.
    let objects = preferred.length ? preferred : candidates;
    if (!objects.length) {
      objects = [];
      content.traverseVisible(object => { if (object.isMesh && object.geometry?.attributes.position && !object.userData.decorative) objects.push(object); });
    }
    const total = objects.reduce((sum, object) => sum + object.geometry.attributes.position.count, 0);
    const stride = Math.max(1, Math.ceil(total / this.pointBudget));
    const projected = [], world = new THREE.Vector3(), view = new THREE.Vector3(), ndc = new THREE.Vector3();
    const viewProjection = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const focal = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    let nearest = Infinity, farthest = -Infinity;
    for (const object of objects) {
      const geometry = object.geometry, positions = geometry.attributes.position;
      const material = Array.isArray(object.material) ? object.material[0] : object.material;
      const colors = this._colorsFor(geometry, material);
      const defaultColor = '#' + (material?.color || new THREE.Color('#86c7cc')).getHexString();
      const size = material?.size || .025;
      for (let i = 0; i < positions.count; i += stride) {
        world.fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld);
        view.copy(world).applyMatrix4(camera.matrixWorldInverse);
        if (view.z >= -camera.near) continue;
        ndc.copy(world).applyMatrix4(viewProjection);
        if (ndc.z < -1 || ndc.z > 1 || Math.abs(ndc.x) > 1.03 || Math.abs(ndc.y) > 1.03) continue;
        const distance = -view.z;
        nearest = Math.min(nearest, distance); farthest = Math.max(farthest, distance);
        projected.push({
          x: (ndc.x * .5 + .5) * width, y: (.5 - ndc.y * .5) * height,
          z: distance, radius: clamp(size * focal / distance * .58, .85, 4),
          color: colors?.[i] || defaultColor,
          cameraDepth: this.previewStyle === 'depth' && !object.userData.frameSurface,
        });
      }
    }
    projected.sort((a, b) => b.z - a.z);
    const range = Math.max(.0001, farthest - nearest);
    for (const point of projected) {
      ctx.fillStyle = point.cameraDepth ? this._gradient[clamp(Math.round((1 - (point.z - nearest) / range) * 255), 0, 255)] : point.color;
      ctx.fillRect(point.x - point.radius, point.y - point.radius, point.radius * 2, point.radius * 2);
    }
    // Keep the measured device path inspectable in the Canvas fallback too.
    content.traverseVisible(object => {
      if (object.userData.ariaTrajectory) {
        const positions = object.geometry.attributes.position;
        ctx.beginPath(); let connected = false;
        for (let i = 0; i < positions.count; i++) {
          world.fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld); ndc.copy(world).applyMatrix4(viewProjection);
          if (ndc.z < -1 || ndc.z > 1 || Math.abs(ndc.x) > 1.1 || Math.abs(ndc.y) > 1.1) { connected = false; continue; }
          const x = (ndc.x * .5 + .5) * width, y = (.5 - ndc.y * .5) * height;
          if (connected) ctx.lineTo(x, y); else ctx.moveTo(x, y); connected = true;
        }
        ctx.strokeStyle = '#8de9be'; ctx.lineWidth = 1.5; ctx.stroke();
      } else if (object.userData.ariaMarker) {
        world.setFromMatrixPosition(object.matrixWorld); ndc.copy(world).applyMatrix4(viewProjection);
        if (ndc.z < -1 || ndc.z > 1) return;
        ctx.beginPath(); ctx.arc((ndc.x * .5 + .5) * width, (.5 - ndc.y * .5) * height, 5, 0, Math.PI * 2); ctx.fillStyle = '#ffbf69'; ctx.fill();
      }
    });
    const pins = scene.getObjectByName('clue-markers');
    pins?.traverseVisible(sprite => {
      if (!sprite.isSprite || !sprite.material?.map?.image) return;
      world.setFromMatrixPosition(sprite.matrixWorld);
      view.copy(world).applyMatrix4(camera.matrixWorldInverse);
      if (view.z >= -camera.near) return;
      ndc.copy(world).applyMatrix4(viewProjection);
      if (ndc.z < -1 || ndc.z > 1) return;
      const size = Math.max(18, sprite.scale.y * focal / -view.z);
      ctx.drawImage(sprite.material.map.image, (ndc.x * .5 + .5) * width - size / 2, (.5 - ndc.y * .5) * height - size / 2, size, size);
    });
  }

  dispose() { this.setAnimationLoop(null); this._colorCache = new WeakMap(); }
}

export class BraindanceViewer {
  constructor(container, { onPlace = () => {}, onSelect = () => {}, onStats = () => {} } = {}) {
    this.container = container;
    this.callbacks = { onPlace, onSelect, onStats };
    this.style = 'surface'; this.pinMode = false; this.fov = 60; this.relief = 1;
    this.current = null; this.clues = []; this.selectedId = null; this._ticket = 0; this._disposed = false;
    this.splatRenderer = null; this.splatMesh = null;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#080f18');
    this.scene.fog = new THREE.FogExp2('#080f18', .025);
    this.camera = new THREE.PerspectiveCamera(42, 1, .01, 250);
    this.camera.position.set(7.7, 6.0, 8.9);
    this.softwarePreview = false;
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    } catch (error) {
      this.renderer = new SoftwarePreviewRenderer();
      this.softwarePreview = true;
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.setAttribute('aria-label', 'Interactive 3D scene. Drag to orbit, scroll to zoom, and enable Pin clue to annotate a visible surface.');
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none';
    this.renderer.domElement.tabIndex = 0;
    container.appendChild(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = .085;
    this.controls.target.set(0, 1, -.2);
    this.controls.maxPolarAngle = Math.PI * .94;
    this.controls.minDistance = .25;
    this.controls.maxDistance = 40;

    this.content = new THREE.Group(); this.content.name = 'scene-content';
    this.pins = new THREE.Group(); this.pins.name = 'clue-markers';
    this.scene.add(this.content, this.pins);
    this.scene.add(new THREE.HemisphereLight('#b9d7ef', '#263142', 2.25));
    const key = new THREE.DirectionalLight('#d5e7ff', 2.8);
    key.position.set(1, 7, 3); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -7; key.shadow.camera.right = 7;
    key.shadow.camera.top = 7; key.shadow.camera.bottom = -7; key.shadow.normalBias = .035;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight('#65dce5', 1.4); fill.position.set(-3, 3, -4); this.scene.add(fill);
    this.raycaster = new THREE.Raycaster();
    this.raycaster.params.Points.threshold = .035;
    this.pointer = new THREE.Vector2();
    this._pointerDown = e => { this._down = { x: e.clientX, y: e.clientY, at: performance.now() }; };
    this._pointerUp = e => {
      if (!this._down || Math.hypot(e.clientX - this._down.x, e.clientY - this._down.y) > 6 || performance.now() - this._down.at > 700) return;
      this._pick(e); this._down = null;
    };
    this.renderer.domElement.addEventListener('pointerdown', this._pointerDown);
    this.renderer.domElement.addEventListener('pointerup', this._pointerUp);
    this._contextLost = e => { e.preventDefault(); this.callbacks.onStats({ mode: 'error', message: 'The graphics context was lost. Reload the page to restore the viewer.' }); };
    this.renderer.domElement.addEventListener('webglcontextlost', this._contextLost);
    this.resizeObserver = new ResizeObserver(() => this._resize()); this.resizeObserver.observe(container);
    this._resize();
    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this._animate());
  }

  _resize() {
    if (this._disposed) return;
    const width = Math.max(1, this.container.clientWidth || 640), height = Math.max(1, this.container.clientHeight || 480);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix();
  }

  _animate() {
    if (this._disposed) return;
    this.controls.update();
    const t = this.clock.getElapsedTime();
    if (this.scanLine) {
      this.scanLine.position.z = -3.05 + ((t * .34) % 6.0);
      this.scanLine.material.opacity = .12 + .045 * Math.sin(t * 1.6);
    }
    for (const sprite of this.pins.children) {
      if (!sprite.isSprite) continue;
      const distance = sprite.position.distanceTo(this.camera.position);
      const size = distance * .041;
      sprite.scale.set(size, size, 1);
    }
    this.renderer.render(this.scene, this.camera);
  }

  _clear() {
    // Spark splat data has its own packed GPU buffers, separate from THREE geometry.
    if (this.splatMesh) { this.splatMesh.dispose(); this.splatMesh = null; }
    disposeTree(this.content);
    this.scanLine = null; this.photoMesh = null; this.photoPoints = null;
    this._ariaSamples = null; this._ariaMarker = null;
    this.surfaceGroup = null; this.pointGroup = null;
    this.frameGrid = null; this.current = null;
    this.scene.fog.density = .025;
  }

  _report(mode, count) { this.callbacks.onStats({ points: count, count, mode, software: this.softwarePreview }); }

  showDemo() {
    ++this._ticket; this._clear(); this.current = { type: 'demo' };
    const room = new THREE.Group(); this.surfaceGroup = room; this.content.add(room);
    const mat = (color, roughness = .8, metalness = .05, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
    const floorMat = mat('#31424b'), wallMat = mat('#1f303d'), woodMat = mat('#4a4547');
    const textileMat = mat('#49777e'), ivoryMat = mat('#b6c3c2');
    const darkMat = mat('#17232e', .55, .25), metalMat = mat('#627b83', .35, .7);
    const add = (geo, material, x, y, z, rot = 0, target = room) => {
      const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.rotation.y = rot;
      m.castShadow = true; m.receiveShadow = true; target.add(m); return m;
    };
    const box = (w, h, d, material, x, y, z, rot = 0, round = .025) => add(new RoundedBoxGeometry(w, h, d, 2, Math.min(round, h / 4, w / 4, d / 4)), material, x, y, z, rot);
    box(8.3, .20, 6.6, floorMat, 0, -.13, 0, 0, .05);
    box(8.3, 3.35, .12, wallMat, 0, 1.56, -3.25);
    box(.12, 3.35, 6.6, wallMat, -4.11, 1.56, 0);
    const trim = mat('#607d88', .55, .35);
    box(8.25, .045, .055, trim, 0, .025, -3.14);
    box(.055, .045, 6.4, trim, -4.01, .025, 0);
    for (let i = 0; i < 13; i++) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-4.04, -.015, -3.17 + i * .52), new THREE.Vector3(4.04, -.015, -3.17 + i * .52)]), new THREE.LineBasicMaterial({ color: '#51707c', transparent: true, opacity: .25 }));
      line.userData.decorative = true; room.add(line);
    }
    const rugTexture = canvasTexture((ctx, w, h) => {
      ctx.fillStyle = '#263c52'; ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 9) { ctx.strokeStyle = y % 18 ? '#334c61' : '#2b4054'; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.strokeStyle = '#75808a'; ctx.lineWidth = 3; ctx.strokeRect(13, 13, w - 26, h - 26);
      ctx.lineWidth = 1; ctx.strokeRect(21, 21, w - 42, h - 42);
    });
    box(5.0, .025, 4.0, mat('#ffffff', .99, 0, { map: rugTexture }), -.3, .01, .75);

    // Bed, fabric seams and two pillows.
    box(2.35, .31, 3.5, woodMat, -2.28, .25, .12, 0, .055);
    box(2.44, 1.15, .16, mat('#58686e'), -2.28, .66, -1.64);
    box(2.25, .30, 3.35, ivoryMat, -2.28, .53, .12, 0, .11);
    box(2.28, .15, 2.32, textileMat, -2.28, .735, .63, 0, .06);
    box(2.30, .045, .28, mat('#81a5a6'), -2.28, .828, -.38);
    for (let i = 0; i < 10; i++) {
      const seam = box(.016, .012, 2.05, mat('#6b9297'), -3.26 + i * .22, .818, .71, 0, .003);
      seam.castShadow = false;
    }
    box(.88, .18, .61, mat('#c9d1cc'), -2.84, .77, -1.04, -.03, .08);
    box(.88, .18, .61, mat('#a5bbb8'), -1.77, .77, -1.02, .035, .08);
    box(.68, .56, .65, woodMat, -3.10, .35, .77);
    box(.71, .065, .68, mat('#75848b'), -3.10, .66, .77);
    box(.065, .025, .05, metalMat, -3.10, .42, 1.11);

    // Open notebook: the first sample clue.
    const paperTex = canvasTexture((ctx, w, h) => {
      ctx.fillStyle = '#d2d7cc'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#778894'; ctx.lineWidth = 2;
      for (let y = 40; y < h - 24; y += 17) { ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(w - 20, y); ctx.stroke(); }
      ctx.strokeStyle = '#586a76'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(40, 88); ctx.lineTo(90, 48); ctx.lineTo(145, 111); ctx.lineTo(194, 72); ctx.stroke();
      ctx.strokeStyle = '#9aa196'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();
    });
    const notebook = box(.44, .025, .32, mat('#e0e3d8', .8, 0, { map: paperTex }), -3.04, .713, .70, -.12, .003);
    notebook.userData.objectHint = 'Notebook';
    const pencil = add(new THREE.CylinderGeometry(.008, .008, .28, 8), mat('#d4a66c'), -2.83, .736, .84); pencil.rotation.z = 1.46; pencil.rotation.y = -.16;

    // Desk and laptop.
    box(2.75, .12, 1.04, mat('#687b82'), 1.30, 1.03, -2.13);
    for (const x of [.08, 2.52]) for (const z of [-2.52, -1.74]) box(.065, .98, .065, darkMat, x, .49, z);
    box(1.00, .035, .60, metalMat, 1.30, 1.115, -2.06);
    const screenTex = canvasTexture((ctx, w, h) => {
      ctx.fillStyle = '#0d2832'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#56c8c0'; ctx.fillRect(18, 17, 8, 8); ctx.fillStyle = '#85d4d1'; ctx.font = '16px sans-serif'; ctx.fillText('MEMORY / 04', 36, 27);
      for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#29575e' : '#17424d'; ctx.fillRect(19 + (i % 2) * 28, 48 + i * 27, 173 - (i % 3) * 25, 17); }
      ctx.fillStyle = '#efa65e'; ctx.fillRect(19, 205, 74, 5);
    }, 256, 256);
    const screen = box(.99, .66, .042, darkMat, 1.30, 1.45, -2.32);
    screen.rotation.x = -.12;
    const screenFace = add(new THREE.PlaneGeometry(.88, .54), new THREE.MeshBasicMaterial({ map: screenTex }), 1.30, 1.45, -2.29); screenFace.rotation.x = -.12;
    screenFace.userData.objectHint = 'Laptop';
    for (let r = 0; r < 5; r++) for (let c = 0; c < 11; c++) box(.052, .006, .041, darkMat, .94 + c * .071, 1.137, -2.25 + r * .055, 0, .002);
    box(.26, .006, .14, mat('#9dabae', .4, .5), 1.3, 1.139, -1.89);
    const cup = add(new THREE.CylinderGeometry(.11, .083, .24, 24), mat('#a3bcc1'), 2.22, 1.20, -1.94);
    const coffee = add(new THREE.CircleGeometry(.095, 24), mat('#3a2e29'), 2.22, 1.323, -1.94); coffee.rotation.x = -Math.PI / 2;
    const handle = add(new THREE.TorusGeometry(.077, .016, 8, 20), mat('#a3bcc1'), 2.33, 1.21, -1.94); handle.rotation.y = Math.PI / 2;
    // Chair.
    box(.79, .13, .77, mat('#3d5460'), 1.35, .60, -.92, -.13, .06);
    const back = box(.78, .69, .12, mat('#3d5460'), 1.35, .98, -.54, -.13, .06); back.rotation.x = -.10;
    add(new THREE.CylinderGeometry(.047, .047, .51, 14), metalMat, 1.35, .28, -.92);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 2 / 5;
      const leg = box(.035, .035, .55, metalMat, 1.35 + Math.sin(a) * .19, .065, -.92 + Math.cos(a) * .19, a);
      leg.castShadow = false;
    }

    // Warm practical light, cool window, floating shelf and cabinet.
    const lampGlow = mat('#f3c58e', .65, 0, { emissive: '#f1aa55', emissiveIntensity: .65 });
    add(new THREE.CylinderGeometry(.18, .19, .035, 24), metalMat, .20, 1.12, -2.12);
    add(new THREE.CylinderGeometry(.025, .025, .55, 12), metalMat, .20, 1.40, -2.12);
    add(new THREE.ConeGeometry(.26, .26, 28, 1, true), lampGlow, .20, 1.73, -2.12);
    const warm = new THREE.PointLight('#ffd099', 2.1, 4); warm.position.set(.20, 1.62, -2.12); room.add(warm);
    box(2.25, 1.79, .07, darkMat, -1.1, 2.12, -3.145);
    const windowTex = canvasTexture((ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, '#2c587a'); grad.addColorStop(.65, '#447f9b'); grad.addColorStop(1, '#22394d'); ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 22; i++) { const x = (i * 53) % w, y = 100 + ((i * 29) % 75); ctx.fillStyle = '#24394b'; ctx.fillRect(x, y, 15 + (i % 4) * 7, h - y); }
      ctx.fillStyle = '#7db6cb'; for (let i = 0; i < 70; i++) ctx.fillRect((i * 37) % w, 120 + ((i * 17) % 120), 2, 3);
    });
    add(new THREE.PlaneGeometry(2.08, 1.62), new THREE.MeshBasicMaterial({ map: windowTex, color: '#99c5d6' }), -1.1, 2.12, -3.10);
    box(.055, 1.68, .07, metalMat, -1.1, 2.12, -3.055);
    box(2.14, .055, .07, metalMat, -1.1, 2.12, -3.055);
    box(2.45, .08, .24, mat('#687d88'), -1.1, 1.23, -3.00);
    box(1.50, .075, .35, woodMat, 2.54, 2.18, -3.01);
    const bookColors = ['#5a8c95', '#b09372', '#7c6b8e', '#527582', '#abac99'];
    for (let i = 0; i < 6; i++) box(.095 + .012 * (i % 2), .31 + (i % 3) * .04, .22, mat(bookColors[i % 5]), 2.02 + i * .14, 2.39, -3.00, 0, .007);
    box(.98, 1.13, .72, woodMat, 3.13, .56, -.44);
    for (let i = 0; i < 3; i++) { box(.90, .30, .035, mat('#5d656a'), 3.13, .20 + i * .35, -.06); box(.20, .023, .035, metalMat, 3.13, .23 + i * .35, -.033); }
    box(1.02, .065, .76, mat('#78888c'), 3.13, 1.16, -.44);
    add(new THREE.CylinderGeometry(.20, .15, .29, 18), mat('#9b9d8f'), 3.05, .16, 1.66);
    const stemMat = mat('#3c6a5b'), leafMat = mat('#4f9983', .85, 0, { side: THREE.DoubleSide });
    for (let i = 0; i < 10; i++) {
      const a = i * 2.399, yy = .45 + (i % 4) * .16;
      const stem = add(new THREE.CylinderGeometry(.009, .014, yy, 7), stemMat, 3.05 + Math.sin(a) * .07, .25 + yy / 2, 1.66 + Math.cos(a) * .07); stem.rotation.z = Math.sin(a) * .22;
      const leaf = add(new THREE.SphereGeometry(.17, 12, 8), leafMat, 3.05 + Math.sin(a) * .24, .36 + yy, 1.66 + Math.cos(a) * .24);
      leaf.scale.set(1, .26, 2.0); leaf.rotation.set(.2, a, -.25 + (i % 3) * .21);
    }
    const posterTexture = canvasTexture((ctx, w, h) => {
      ctx.fillStyle = '#172a39'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#78a6b7'; ctx.lineWidth = 2;
      for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(128, 128, 24 + i * 10, -Math.PI * .9, Math.PI * .8); ctx.stroke(); }
      ctx.fillStyle = '#ddac7d'; ctx.beginPath(); ctx.arc(138, 110, 24, 0, Math.PI * 2); ctx.fill();
    });
    const art = add(new THREE.PlaneGeometry(.96, 1.14), new THREE.MeshBasicMaterial({ map: posterTexture, side: THREE.DoubleSide }), -4.025, 2.04, .75); art.rotation.y = Math.PI / 2;
    box(.04, 1.20, 1.02, darkMat, -4.06, 2.04, .75);

    // Subtle scan light is decorative, excluded from picking and exports.
    this.scanLine = new THREE.Mesh(new THREE.PlaneGeometry(8.08, .022), new THREE.MeshBasicMaterial({ color: '#82e6de', transparent: true, opacity: .16, depthWrite: false }));
    this.scanLine.rotation.x = -Math.PI / 2; this.scanLine.position.y = .034; this.scanLine.userData.decorative = true; room.add(this.scanLine);
    this.content.updateMatrixWorld(true);
    this.pointGroup = this._sampleSurfacePoints(room, 42000); this.pointGroup.visible = false; this.content.add(this.pointGroup);
    this._span = 8.3;
    this.camera.position.set(7.9, 6.1, 9.0); this.controls.target.set(0, 1.03, -.1);
    this.camera.near = .02; this.camera.far = 150; this.camera.updateProjectionMatrix();
    this.controls.minDistance = .7; this.controls.maxDistance = 30;
    this.raycaster.params.Points.threshold = .06;
    this._home = { position: this.camera.position.clone(), target: this.controls.target.clone() };
    this._applyStyle(); this.controls.update();
    this._report('demo', 42000);
    return DEMO_CLUES.map(c => ({ ...c, position: [...c.position] }));
  }

  _sampleSurfacePoints(root, budget = 40000) {
    root.updateMatrixWorld(true);
    const triangles = []; let totalArea = 0;
    const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();
    root.traverse(o => {
      if (!o.isMesh || o.userData.decorative) return;
      const pos = o.geometry.attributes.position, idx = o.geometry.index;
      if (!pos) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      const color = (m.color || new THREE.Color('#a0c2ce')).clone();
      for (let i = 0, n = idx ? idx.count : pos.count; i + 2 < n; i += 3) {
        const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
        va.fromBufferAttribute(pos, a).applyMatrix4(o.matrixWorld); vb.fromBufferAttribute(pos, b).applyMatrix4(o.matrixWorld); vc.fromBufferAttribute(pos, c).applyMatrix4(o.matrixWorld);
        const area = ab.subVectors(vb, va).cross(ac.subVectors(vc, va)).length() * .5;
        if (area < 1e-8) continue;
        totalArea += area; triangles.push({ a: va.clone(), b: vb.clone(), c: vc.clone(), color, end: totalArea });
      }
    });
    if (!triangles.length) budget = 0;
    const positions = new Float32Array(budget * 3), colors = new Float32Array(budget * 3);
    let seed = 34781;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < budget; i++) {
      const x = random() * totalArea; let lo = 0, hi = triangles.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (triangles[mid].end < x) lo = mid + 1; else hi = mid; }
      const tri = triangles[lo]; if (!tri) break;
      const s = Math.sqrt(random()), t = random();
      va.copy(tri.a).multiplyScalar(1 - s).addScaledVector(tri.b, s * (1 - t)).addScaledVector(tri.c, s * t);
      va.toArray(positions, i * 3);
      const jitter = .72 + random() * .40;
      colors[i * 3] = tri.color.r * jitter; colors[i * 3 + 1] = tri.color.g * jitter; colors[i * 3 + 2] = tri.color.b * jitter;
    }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3)); geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({ vertexColors: true, size: .025, sizeAttenuation: true }));
    points.userData.sampledCloud = true; return points;
  }

  async setFrame(frame, { fov = this.fov, relief = this.relief } = {}) {
    const ticket = ++this._ticket;
    const img = await new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error('This captured image could not be read.')); image.src = frame.dataUrl; });
    if (ticket !== this._ticket || this._disposed) return;
    this._clear(); this.fov = clamp(Number(fov) || 60, 30, 100); this.relief = clamp(Number(relief) || 0, 0, 2);
    this.current = { type: 'frame', frame, image: img };
    this.scene.fog.density = 0;
    this._buildFrame();
    this._fit(this.content, new THREE.Vector3(0, 0, 1));
    this._updatePins();
    this._report(frame.depth ? 'estimated-depth' : 'photo', this.frameGrid.width * this.frameGrid.height);
  }

  _pointForUV(u, v, target = new THREE.Vector3()) {
    const { frame, image } = this.current;
    const depth = frame.depth;
    let inverse = .5;
    if (depth?.values?.length) {
      const ix = clamp(Math.round(u * (depth.width - 1)), 0, depth.width - 1);
      const iy = clamp(Math.round(v * (depth.height - 1)), 0, depth.height - 1);
      inverse = clamp(Number(depth.values[iy * depth.width + ix]) || 0, 0, 1);
    }
    const z = depth ? Math.max(.3, 2.5 + (1 / (.25 + .75 * inverse) - 2.5) * this.relief) : 2.5;
    const halfWidth = Math.tan(THREE.MathUtils.degToRad(this.fov) / 2) * z;
    const aspect = image.naturalWidth / image.naturalHeight;
    return target.set((u * 2 - 1) * halfWidth, (1 - v * 2) * halfWidth / aspect, -z);
  }

  pointForUV(u, v) {
    if (this.current?.type !== 'frame' || !Number.isFinite(u) || !Number.isFinite(v)) return null;
    return this._pointForUV(clamp(u, 0, 1), clamp(v, 0, 1)).toArray();
  }

  _buildFrame() {
    if (this.current?.type !== 'frame') return;
    const { frame, image } = this.current;
    if (this.photoMesh) { this.content.remove(this.photoMesh); this.photoMesh.geometry.dispose(); this.photoMesh.material.dispose(); }
    if (this.photoPoints) { this.content.remove(this.photoPoints); this.photoPoints.geometry.dispose(); this.photoPoints.material.dispose(); }
    const aspect = image.naturalWidth / image.naturalHeight;
    const width = Math.max(2, Math.round(Math.min(384, Math.sqrt(75000 * aspect))));
    const height = Math.max(2, Math.round(width / aspect));
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.drawImage(image, 0, 0, width, height);
    const data = ctx.getImageData(0, 0, width, height).data;
    const positions = new Float32Array(width * height * 3), colors = new Float32Array(width * height * 3), depthColors = new Float32Array(width * height * 3), uvs = new Float32Array(width * height * 2);
    const p = new THREE.Vector3(), c = new THREE.Color();
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = y * width + x, u = x / (width - 1), v = y / (height - 1);
      this._pointForUV(u, v, p).toArray(positions, i * 3); uvs[i * 2] = u; uvs[i * 2 + 1] = v;
      c.setRGB(data[i * 4] / 255, data[i * 4 + 1] / 255, data[i * 4 + 2] / 255, THREE.SRGBColorSpace).toArray(colors, i * 3);
      const di = frame.depth ? frame.depth.values[Math.round(v * (frame.depth.height - 1)) * frame.depth.width + Math.round(u * (frame.depth.width - 1))] : .5;
      depthColor(clamp(Number(di) || 0, 0, 1), c).toArray(depthColors, i * 3);
    }
    const indices = [];
    for (let y = 0; y < height - 1; y++) for (let x = 0; x < width - 1; x++) {
      const a = y * width + x, b = a + 1, c = a + width, d = c + 1;
      // Do not stretch triangles across large inferred depth discontinuities.
      const za = positions[a * 3 + 2], zb = positions[b * 3 + 2], zc = positions[c * 3 + 2], zd = positions[d * 3 + 2];
      const limit = .30 + .1 * Math.abs(za);
      if (Math.max(za, zb, zc) - Math.min(za, zb, zc) < limit) indices.push(a, c, b);
      if (Math.max(zb, zc, zd) - Math.min(zb, zc, zd) < limit) indices.push(b, c, d);
    }
    const geometry = new THREE.BufferGeometry();
    // Keep the two source palettes immutable. Style changes only rewrite this
    // separate display buffer; otherwise a depth toggle destroys photo colors.
    const displayColors = new Float32Array(this.style === 'depth' ? depthColors : colors);
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3)); geometry.setAttribute('color', new THREE.BufferAttribute(displayColors, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); geometry.setIndex(indices); geometry.computeBoundingSphere();
    this.photoMesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
    const pointGeometry = new THREE.BufferGeometry();
    pointGeometry.setAttribute('position', geometry.attributes.position);
    pointGeometry.setAttribute('color', geometry.attributes.color);
    pointGeometry.setAttribute('uv', geometry.attributes.uv);
    pointGeometry.computeBoundingSphere();
    this.photoPoints = new THREE.Points(pointGeometry, new THREE.PointsMaterial({ vertexColors: true, size: .017, sizeAttenuation: true, toneMapped: false }));
    this.photoMesh.userData.frameSurface = true; this.photoPoints.userData.frameSurface = true;
    this.content.add(this.photoMesh, this.photoPoints);
    this.frameGrid = { width, height, colors, depthColors };
    this._span = 5;
    this.raycaster.params.Points.threshold = .025;
    this._applyStyle();
  }

  setStyle(mode) { this.style = ['surface', 'points', 'depth'].includes(mode) ? mode : 'surface'; this._applyStyle(); }

  _applyStyle() {
    if (this.softwarePreview) this.renderer.previewStyle = this.style;
    if (this.current?.type === 'frame') {
      if (!this.photoMesh) return;
      this.photoMesh.visible = this.style !== 'points'; this.photoPoints.visible = this.style === 'points';
      const attr = this.photoMesh.geometry.attributes.color;
      attr.array.set(this.style === 'depth' ? this.frameGrid.depthColors : this.frameGrid.colors);
      const selectedClue = this.clues.find(c => c.id === this.selectedId);
      if (selectedClue?.selection && selectedClue.sceneId === this.current.frame.id) {
        try {
          const mask = decodeSelection(selectedClue.selection);
          const { width, height } = this.frameGrid;
          const highlight = new THREE.Color(COLORS[selectedClue.kind] || COLORS.observation);
          for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
            const mx = Math.min(mask.width - 1, Math.round(x / (width - 1) * (mask.width - 1))), my = Math.min(mask.height - 1, Math.round(y / (height - 1) * (mask.height - 1)));
            if (!mask.data[my * mask.width + mx]) continue;
            const i = (y * width + x) * 3;
            attr.array[i] = attr.array[i] * .35 + highlight.r * .65;
            attr.array[i + 1] = attr.array[i + 1] * .35 + highlight.g * .65;
            attr.array[i + 2] = attr.array[i + 2] * .35 + highlight.b * .65;
          }
        } catch { /* Invalid imported selections are rejected by app validation. */ }
      }
      attr.needsUpdate = true;
      return;
    }
    if (this.surfaceGroup) this.surfaceGroup.visible = this.style !== 'points' || !this.pointGroup;
    if (this.pointGroup) this.pointGroup.visible = this.style === 'points';
    this.surfaceGroup?.traverse(o => {
      if (!o.isMesh || o.userData.decorative) return;
      if (!o.userData.originalMaterial) o.userData.originalMaterial = o.material;
      if (this.style === 'depth') {
        if (!o.userData.depthMaterial) o.userData.depthMaterial = new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          uniforms: { span: { value: this._span || 8 }, focus: { value: this.camera.position.distanceTo(this.controls.target) } },
          vertexShader: 'varying float viewDepth; void main(){vec4 p=modelViewMatrix*vec4(position,1.); viewDepth=-p.z; gl_Position=projectionMatrix*p;}',
          fragmentShader: 'varying float viewDepth; uniform float span; uniform float focus; void main(){float t=clamp((viewDepth-focus+span*.65)/(span*1.3),0.,1.); vec3 nearColor=vec3(.29,.89,.77); vec3 farColor=vec3(.12,.10,.26); gl_FragColor=vec4(mix(nearColor,farColor,t),1.);}',
        });
        o.material = o.userData.depthMaterial;
      } else o.material = o.userData.originalMaterial;
    });
  }

  setFov(value) { this.fov = clamp(Number(value) || 60, 30, 100); if (this.current?.type === 'frame') { this._buildFrame(); this._updatePins(); } }
  setRelief(value) { this.relief = clamp(Number(value) || 0, 0, 2); if (this.current?.type === 'frame') { this._buildFrame(); this._updatePins(); } }
  setPinMode(enabled) { this.pinMode = !!enabled; this.renderer.domElement.style.cursor = enabled ? 'crosshair' : 'grab'; }

  setClues(clues, selectedId = null) { this.clues = Array.isArray(clues) ? clues : []; this.selectedId = selectedId; this._updatePins(); if (this.current?.type === 'frame') this._applyStyle(); }

  _updatePins() {
    disposeTree(this.pins);
    this.clues.forEach((clue, i) => {
      const selected = clue.id === this.selectedId, color = COLORS[clue.kind] || COLORS.observation;
      const texture = canvasTexture((ctx, w, h) => {
        ctx.clearRect(0, 0, w, h); ctx.fillStyle = selected ? color : '#102330';
        ctx.strokeStyle = color; ctx.lineWidth = selected ? 7 : 5;
        ctx.beginPath(); ctx.arc(w / 2, h / 2, w * .34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = selected ? '#102330' : color; ctx.font = '600 50px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1).padStart(2, '0'), w / 2, h / 2 + 2);
        if (selected) { ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * .43, 0, Math.PI * 2); ctx.stroke(); }
      }, 160, 160);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
      if (this.current?.type === 'frame' && clue.uv?.length === 2) this._pointForUV(clue.uv[0], clue.uv[1], sprite.position);
      else if (clue.position?.length === 3 && clue.position.every(Number.isFinite)) sprite.position.fromArray(clue.position);
      else return;
      sprite.userData.clueId = clue.id; sprite.renderOrder = 1000; this.pins.add(sprite);
    });
  }

  _pick(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height * 2 - 1));
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const markerHits = this.raycaster.intersectObjects(this.pins.children, false);
    if (markerHits.length) { this.callbacks.onSelect(markerHits[0].object.userData.clueId); return; }
    if (!this.pinMode) return;
    const pickables = [];
    this.content.traverseVisible(o => { if ((o.isMesh || o.isPoints || o === this.splatMesh) && !o.userData.decorative) pickables.push(o); });
    const hits = this.raycaster.intersectObjects(pickables, false);
    if (!hits.length) return;
    const hit = hits[0], result = { position: hit.point.toArray() };
    if (this.current?.type === 'frame') {
      if (hit.uv) result.uv = [hit.uv.x, hit.uv.y];
      else if (Number.isInteger(hit.index)) {
        const uv = hit.object.geometry.attributes.uv;
        result.uv = [uv.getX(hit.index), uv.getY(hit.index)];
      }
    }
    this.callbacks.onPlace(result);
  }

  focusClue(id) {
    const marker = this.pins.children.find(o => o.userData.clueId === id);
    if (!marker) return;
    const delta = this.camera.position.clone().sub(this.controls.target).normalize().multiplyScalar((this._span || 5) * .48);
    this.controls.target.copy(marker.position); this.camera.position.copy(marker.position).add(delta); this.controls.update();
  }

  resetView() {
    if (!this._home) return;
    this.camera.position.copy(this._home.position); this.controls.target.copy(this._home.target); this.controls.update();
  }

  _fit(root, direction = new THREE.Vector3(1.1, .6, 1.3)) {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root), center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    if (!Number.isFinite(size.length()) || !size.length()) { center.set(0, 0, 0); size.set(1, 1, 1); }
    this._span = Math.max(size.x, size.y, size.z, .001);
    const vertical = THREE.MathUtils.degToRad(this.camera.fov), horizontal = 2 * Math.atan(Math.tan(vertical / 2) * this.camera.aspect);
    const distance = this._span / (2 * Math.tan(Math.min(vertical, horizontal) / 2)) * 1.35;
    this.camera.position.copy(center).add(direction.clone().normalize().multiplyScalar(distance)); this.controls.target.copy(center);
    this.camera.near = Math.max(.0001, this._span / 1000); this.camera.far = Math.max(20, this._span * 100); this.camera.updateProjectionMatrix();
    this.controls.minDistance = this._span * .015; this.controls.maxDistance = this._span * 20;
    this.raycaster.params.Points.threshold = this._span * .007;
    this._home = { position: this.camera.position.clone(), target: center.clone() }; this.controls.update();
  }

  /**
   * Load an actual trained Gaussian splat into the SAME Three.js scene as clue
   * markers. Spark is lazy-loaded only after the user explicitly imports a file.
   * An ordinary COLMAP PLY is NOT a Gaussian splat and must use Import scan.
   */
  async loadSplat(file) {
    if (this._disposed) throw new Error('The Three.js viewer is closed.');
    if (this.softwarePreview) throw new Error('Gaussian splats require WebGL2/hardware graphics. Use Import scan for an ordinary PLY point cloud.');
    const ticket = ++this._ticket;
    const buffer = await file.arrayBuffer();
    validateSplatFile(file, buffer);
    const { SparkRenderer, SplatMesh } = await import('@sparkjsdev/spark');
    if (ticket !== this._ticket || this._disposed) return null;
    const mesh = new SplatMesh({ fileBytes: new Uint8Array(buffer), raycastable: true });
    try { await mesh.initialized; }
    catch (error) { mesh.dispose(); throw new Error('Gaussian splat decoding failed: ' + error.message); }
    if (ticket !== this._ticket || this._disposed) { mesh.dispose(); return null; }
    const bounds = mesh.getBoundingBox(true).clone();
    if (bounds.isEmpty()) { mesh.dispose(); throw new Error('The Gaussian splat has no measurable centers.'); }
    if (!this.splatRenderer) {
      this.splatRenderer = new SparkRenderer({ renderer: this.renderer });
      this.scene.add(this.splatRenderer);
    }
    this._clear();
    this.splatMesh = mesh;
    this.current = { type: 'splat', name: file.name };
    this.scene.fog.density = 0;
    this.content.add(mesh);
    this._fitSplatBounds(bounds);
    this._updatePins();
    this._report('gaussian-splats', mesh.numSplats || 0);
    return { name: file.name, type: 'Gaussian splat', count: mesh.numSplats || 0 };
  }

  _fitSplatBounds(bounds) {
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.y, size.z, .1);
    this._span = span;
    const vertical = THREE.MathUtils.degToRad(this.camera.fov);
    const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * this.camera.aspect);
    const distance = span / (2 * Math.tan(Math.min(vertical, horizontal) / 2)) * 1.6;
    const direction = new THREE.Vector3(1, .4, 1).normalize();
    this.camera.position.copy(center).addScaledVector(direction, distance);
    this.controls.target.copy(center);
    this.camera.near = Math.max(.0001, span / 1000);
    this.camera.far = Math.max(20, span * 100);
    this.camera.updateProjectionMatrix();
    this.controls.minDistance = span * .01; this.controls.maxDistance = span * 20;
    this._home = { position: this.camera.position.clone(), target: center.clone() };
    this.controls.update();
  }

  async loadModel(file) {
    const ticket = ++this._ticket, buffer = await file.arrayBuffer();
    let root, type, count = 0;
    if (/\.ply$/i.test(file.name)) {
      const geometry = new PLYLoader().parse(buffer);
      if (!geometry.attributes.position?.count) throw new Error('This PLY file has no readable vertices.');
      const hasFaces = !!geometry.index;
      type = hasFaces ? 'PLY mesh' : 'PLY point cloud';
      if (hasFaces) { geometry.computeVertexNormals(); root = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: !!geometry.attributes.color, color: geometry.attributes.color ? '#ffffff' : '#9bb7c0', roughness: .9, side: THREE.DoubleSide })); }
      else root = new THREE.Points(geometry, new THREE.PointsMaterial({ vertexColors: !!geometry.attributes.color, color: geometry.attributes.color ? '#ffffff' : '#9ee1dc', size: .02 }));
      count = geometry.attributes.position.count;
    } else if (/\.glb$/i.test(file.name)) {
      const manager = new THREE.LoadingManager();
      manager.setURLModifier(url => {
        if (/^(data:|blob:)/i.test(url)) return url;
        throw new Error('This GLB references an external resource. Export a self-contained GLB with embedded buffers and textures, then import it again.');
      });
      const gltf = await new Promise((resolve, reject) => new GLTFLoader(manager).parse(buffer, '', resolve, reject));
      root = gltf.scene; type = 'GLB scene';
      root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; count += o.geometry.attributes.position?.count || 0; } });
    } else throw new Error('Choose a .glb scene or a .ply point cloud / mesh.');
    if (ticket !== this._ticket || this._disposed) { disposeTree(root); return null; }
    this._clear(); this.current = { type: 'model', name: file.name }; this.scene.fog.density = 0;
    this.surfaceGroup = root; this.content.add(root); this.content.updateMatrixWorld(true);
    if (root.isPoints) { this.pointGroup = null; }
    this._fit(root);
    if (root.isPoints) root.material.size = this._span * .0025;
    else { this.pointGroup = this._sampleSurfacePoints(root, Math.min(65000, Math.max(25000, count))); this.pointGroup.material.size = this._span * .0025; this.content.add(this.pointGroup); }
    this._applyStyle(); this._updatePins(); this._report('model', count);
    return { name: file.name, type, count };
  }

  cancelPendingLoad() { ++this._ticket; }

  setAriaTrajectory(samples) {
    if (this.current?.type !== 'model' || !samples?.length) return;
    this._ariaSamples = samples;
    const positions = new Float32Array(samples.length * 3);
    samples.forEach((sample, index) => positions.set(ariaToViewer(...sample.slice(1, 4)), index * 3));
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const path = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: '#8de9be', transparent: true, opacity: .85, depthTest: false }));
    path.userData.decorative = true; path.userData.ariaTrajectory = true; path.renderOrder = 10;
    const marker = new THREE.Mesh(new THREE.SphereGeometry(Math.max(.015, this._span * .005), 12, 8), new THREE.MeshBasicMaterial({ color: '#ffbf69', depthTest: false }));
    marker.userData.decorative = true; marker.userData.ariaMarker = true; marker.renderOrder = 11;
    this.content.add(path, marker); this._ariaMarker = marker; this.setAriaTime(0);
  }

  setAriaTime(seconds) {
    if (!this._ariaMarker || !this._ariaSamples) return;
    const point = trajectoryAt(this._ariaSamples, seconds);
    if (point) this._ariaMarker.position.set(...ariaToViewer(...point));
  }

  exportPLY() {
    if (this.current?.type === 'splat') throw new Error('This is a trained Gaussian splat, not an ordinary point cloud. Use your original splat file to preserve its opacity, rotation and scale attributes.');
    this.content.updateMatrixWorld(true);
    const objects = [];
    this.content.traverseVisible(o => { if ((o.isMesh || o.isPoints) && o.geometry?.attributes.position && !o.userData.decorative) objects.push(o); });
    const vertices = [], faces = []; let offset = 0;
    const p = new THREE.Vector3(), color = new THREE.Color();
    for (const object of objects) {
      const g = object.geometry, pos = g.attributes.position, cols = g.attributes.color, material = Array.isArray(object.material) ? object.material[0] : object.material;
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(object.matrixWorld);
        if (cols) color.fromBufferAttribute(cols, i); else color.copy(material.color || new THREE.Color('#a3bec8'));
        color.convertLinearToSRGB();
        vertices.push(`${p.x.toFixed(6)} ${p.y.toFixed(6)} ${p.z.toFixed(6)} ${Math.round(clamp(color.r, 0, 1) * 255)} ${Math.round(clamp(color.g, 0, 1) * 255)} ${Math.round(clamp(color.b, 0, 1) * 255)}`);
      }
      if (object.isMesh) {
        const idx = g.index, n = idx ? idx.count : pos.count;
        for (let i = 0; i + 2 < n; i += 3) faces.push(`3 ${offset + (idx ? idx.getX(i) : i)} ${offset + (idx ? idx.getX(i + 1) : i + 1)} ${offset + (idx ? idx.getX(i + 2) : i + 2)}`);
      }
      offset += pos.count;
    }
    const note = this.current?.type === 'frame' ? 'single-view relative-depth estimate; arbitrary scale; not a full room reconstruction' : this.current?.type === 'demo' ? 'fictional procedural demo room' : 'imported model coordinates preserved';
    const header = ['ply', 'format ascii 1.0', 'comment Braindance Room Investigator', `comment ${note}`, `element vertex ${vertices.length}`, 'property float x', 'property float y', 'property float z', 'property uchar red', 'property uchar green', 'property uchar blue', `element face ${faces.length}`, 'property list uchar int vertex_indices', 'end_header'];
    return new Blob([header.join('\n'), '\n', vertices.join('\n'), '\n', faces.join('\n'), '\n'], { type: 'application/octet-stream' });
  }

  screenshot() { this.renderer.render(this.scene, this.camera, this.softwarePreview); return this.renderer.domElement.toDataURL('image/png'); }

  dispose() {
    if (this._disposed) return;
    this._disposed = true; ++this._ticket;
    this.renderer.setAnimationLoop(null); this.resizeObserver.disconnect(); this.controls.dispose();
    this.renderer.domElement.removeEventListener('pointerdown', this._pointerDown); this.renderer.domElement.removeEventListener('pointerup', this._pointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this._contextLost);
    if (this.splatMesh) { this.splatMesh.dispose(); this.splatMesh = null; }
    disposeTree(this.content); disposeTree(this.pins);
    this.splatRenderer?.dispose?.(); this.scene.remove(this.splatRenderer);
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
