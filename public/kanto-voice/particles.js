/*
 * Kanto Voice — sprite-derived volumetric particle stage.
 * Three.js r180. Native WebGPU runs the spring simulation in a compute shader.
 * The same TSL simulation uses Three.js's WebGL2 backend when WebGPU is absent.
 * Source pattern: https://github.com/mrdoob/three.js/blob/r180/examples/webgpu_compute_particles.html
 */
import * as THREE from './vendor/three.webgpu.js';
import { Fn, If, uniform, float, vec3, uv, sin, cos, pow, mix, smoothstep,
  instancedArray, instanceIndex } from './vendor/three.tsl.js';

const PALETTE = {
  electric: 0xffd457, fire: 0xff8054, water: 0x64cfff, grass: 0x82e7a3,
  poison: 0xb891ff, psychic: 0xf58cdb, ice: 0xb0f2f7, ghost: 0xb494ff,
  dragon: 0xa4a1ff, bug: 0xc1de6b, ground: 0xe1bc80, rock: 0xccbca0,
  fighting: 0xffae93, flying: 0x9fbdfd, normal: 0xcbd4ed, fairy: 0xf5b6eb,
  steel: 0xb4d2de,
};
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const spriteCache = new Map();

function updateStorage3(attribute, packed) {
  // Explicit vec4 buffers avoid r180's automatic vec3 storage re-packing.
  // The shader and point sampler use xyz; each storage element keeps a spare w.
  const stride = attribute.itemSize;
  if (stride === 3) attribute.array.set(packed);
  else for (let i = 0; i < packed.length / 3; i++) {
    attribute.array[i * stride] = packed[i * 3];
    attribute.array[i * stride + 1] = packed[i * 3 + 1];
    attribute.array[i * stride + 2] = packed[i * 3 + 2];
  }
  attribute.needsUpdate = true;
}

function paddedStorage3(packed) {
  const padded = new Float32Array(packed.length / 3 * 4);
  for (let i = 0; i < packed.length / 3; i++) {
    padded[i * 4] = packed[i * 3];
    padded[i * 4 + 1] = packed[i * 3 + 1];
    padded[i * 4 + 2] = packed[i * 3 + 2];
  }
  return padded;
}

function seeded(seed) {
  let a = seed | 0;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

async function spritePixels(pokemon) {
  const key = pokemon.sprite || `./assets/sprites/${pokemon.id}.png`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const task = new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      try {
        const raster = document.createElement('canvas');
        raster.width = image.naturalWidth; raster.height = image.naturalHeight;
        const context = raster.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0);
        const { width, height } = raster;
        const rgba = context.getImageData(0, 0, width, height).data;
        const distance = new Float32Array(width * height);
        let minX = width, maxX = 0, minY = height, maxY = 0;
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const i = y * width + x;
            const solid = rgba[i * 4 + 3] > 140;
            distance[i] = solid ? 999 : 0;
            if (solid) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
          }
        }
        if (minX > maxX) throw new Error('The sprite contains no opaque pixels.');
        // Two-pass distance field gives each silhouette a rounded cross-section.
        for (let y = 1; y < height; y++) for (let x = 1; x < width; x++) {
          const i = y * width + x;
          distance[i] = Math.min(distance[i], distance[i - 1] + 1, distance[i - width] + 1);
        }
        for (let y = height - 2; y >= 0; y--) for (let x = width - 2; x >= 0; x--) {
          const i = y * width + x;
          distance[i] = Math.min(distance[i], distance[i + 1] + 1, distance[i + width] + 1);
        }
        const pixels = [];
        for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
          const i = y * width + x;
          if (rgba[i * 4 + 3] > 140) pixels.push([x, y, rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2], distance[i]]);
        }
        resolve({ pixels, minX, maxX, minY, maxY });
      } catch (error) { reject(error); }
    };
    image.onerror = () => reject(new Error(`Could not load the sprite for #${pokemon.id}.`));
    image.src = new URL(key, document.baseURI).href;
  });
  spriteCache.set(key, task);
  try { return await task; } catch (error) { spriteCache.delete(key); throw error; }
}

function sampleShape(data, id, count) {
  const random = seeded(id * 7919 + 42);
  const targets = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const { pixels, minX, maxX, minY, maxY } = data;
  const scale = 4.25 / Math.max(maxX - minX + 1, maxY - minY + 1);
  const middleX = (minX + maxX) / 2, middleY = (minY + maxY) / 2;
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const p = pixels[Math.floor(random() * pixels.length)];
    const depth = Math.min(0.57, Math.sqrt(p[5]) * 0.15);
    targets[i * 3] = (p[0] - middleX + (random() - 0.5) * 0.94) * scale;
    targets[i * 3 + 1] = (middleY - p[1] + (random() - 0.5) * 0.94) * scale + 0.16;
    targets[i * 3 + 2] = (random() * 2 - 1) * depth;
    color.setRGB(p[2] / 255, p[3] / 255, p[4] / 255, THREE.SRGBColorSpace);
    // Dark outlines stay visible on the night-sky background.
    colors[i * 3] = Math.max(0.018, color.r * 1.22);
    colors[i * 3 + 1] = Math.max(0.025, color.g * 1.22);
    colors[i * 3 + 2] = Math.max(0.045, color.b * 1.22);
  }
  return { targets, colors, pointSize: clamp(scale * 0.65, 0.032, 0.055) };
}

export async function createParticleStage({ canvas: originalCanvas, onStatus = () => {} }) {
  let canvas = originalCanvas;
  const isSmall = matchMedia('(max-width: 700px)').matches;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const maxCount = isSmall ? 10000 : 16000;
  let count = maxCount;
  let alive = true, paused = false, spinning = false, hidden = false;
  let energy = 0, smoothEnergy = 0, elapsed = 0, scatter = 0, attackPower = 0;
  let loadGeneration = 0, currentPokemon = null, lastError = null;
  let renderer, rendererName = 'Loading', backend = null, frame = 0, previousTime = performance.now();
  let targetShape = null, fallback = false, fallbackContext = null, frameBusy = false, needsPresentation = false;
  let fpsFrames = 0, fps = 60, fpsTime = performance.now();
  let spinAngle = 0, pointerInside = false, width = 1, height = 1;
  const pointer = new THREE.Vector3(100, 100, 0);
  const pointerNdc = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  const pointerPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const random = seeded(42025);
  const cpuPositions = new Float32Array(maxCount * 3);
  const cpuVelocities = new Float32Array(maxCount * 3);
  const initialTargets = new Float32Array(maxCount * 3);
  const initialColors = new Float32Array(maxCount * 3);
  for (let i = 0; i < maxCount; i++) {
    const theta = random() * Math.PI * 2, r = 0.2 + random() * 3;
    cpuPositions[i * 3] = Math.cos(theta) * r;
    cpuPositions[i * 3 + 1] = (random() - 0.5) * 5;
    cpuPositions[i * 3 + 2] = Math.sin(theta) * r;
    initialColors[i * 3] = 0.20; initialColors[i * 3 + 1] = 0.65; initialColors[i * 3 + 2] = 0.8;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(39, 1, 0.1, 80);
  camera.position.set(0, 0.85, 9.9);
  camera.lookAt(0, -0.12, 0);
  const model = new THREE.Group(); scene.add(model);
  const positions = instancedArray(paddedStorage3(cpuPositions), 'vec4');
  const velocities = instancedArray(paddedStorage3(cpuVelocities), 'vec4');
  const targets = instancedArray(paddedStorage3(initialTargets), 'vec4').toReadOnly();
  const colors = instancedArray(paddedStorage3(initialColors), 'vec4').toReadOnly();
  const uTime = uniform(0), uStep = uniform(1), uEnergy = uniform(0);
  const uScatter = uniform(0), uAttack = uniform(0), uAttackKind = uniform(0);
  const uHidden = uniform(0), uSize = uniform(0.041);
  const uPointer = uniform(pointer), uPointerActive = uniform(0);

  const compute = Fn(() => {
    const p = positions.element(instanceIndex).xyz;
    const v = velocities.element(instanceIndex).xyz;
    const destination = targets.element(instanceIndex).xyz.toVar();
    const phase = float(instanceIndex).mul(0.61803398875);
    const theta = phase.mul(6.2831).add(uTime.mul(0.24));
    const radius = sin(phase.mul(15.13)).abs().mul(2.2).add(2.5);
    const orbit = vec3(cos(theta).mul(radius), sin(phase.mul(31.7)).mul(2.65), sin(theta).mul(radius));
    destination.assign(mix(destination, orbit, uScatter));
    const wobble = vec3(sin(phase.add(uTime.mul(1.4))), cos(phase.mul(1.3).add(uTime)), sin(phase.add(uTime.mul(0.9))));
    destination.addAssign(wobble.mul(uEnergy.mul(0.13).add(reducedMotion ? 0.002 : 0.009)));
    If(uAttackKind.equal(1), () => {
      destination.x.addAssign(sin(phase.mul(31).add(uTime.mul(65))).mul(uAttack).mul(0.3));
      destination.y.addAssign(cos(phase.mul(21).add(uTime.mul(55))).mul(uAttack).mul(0.11));
    });
    If(uAttackKind.equal(2), () => {
      destination.x.addAssign(sin(destination.y.mul(3).sub(uTime.mul(8)).add(phase)).mul(uAttack).mul(0.25));
      destination.y.addAssign(sin(phase).abs().mul(uAttack).mul(0.8));
      destination.z.addAssign(cos(phase.add(uTime.mul(5))).mul(uAttack).mul(0.6));
    });
    If(uAttackKind.equal(3), () => {
      destination.y.addAssign(sin(destination.x.mul(3).sub(uTime.mul(8))).mul(uAttack).mul(0.27));
      destination.z.addAssign(cos(phase.add(uTime.mul(4))).mul(uAttack).mul(0.6));
    });
    If(uAttackKind.equal(4), () => {
      destination.addAssign(vec3(cos(theta), sin(theta), sin(phase)).mul(uAttack).mul(0.65));
    });
    destination.mulAssign(uEnergy.mul(0.04).add(uAttack.mul(0.075)).add(1));
    const delta = p.sub(uPointer);
    const distance = delta.length().max(0.08);
    const influence = float(0.8).sub(distance).max(0).mul(uPointerActive).mul(0.018);
    v.addAssign(delta.div(distance).mul(influence).mul(uStep));
    v.addAssign(destination.sub(p).mul(0.022).mul(uStep));
    v.mulAssign(pow(float(0.81), uStep));
    p.addAssign(v.mul(uStep));
  })().compute(maxCount);

  const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, depthTest: true });
  const radial = uv().sub(0.5).length();
  material.positionNode = positions.toAttribute().xyz;
  material.colorNode = mix(colors.toAttribute().xyz, vec3(0.17, 0.65, 0.78), uHidden);
  material.opacityNode = float(1).sub(smoothstep(float(0.12), float(0.5), radial)).mul(0.91);
  material.scaleNode = uSize.mul(uEnergy.mul(0.16).add(1));
  const particles = new THREE.Sprite(material); particles.count = count; particles.frustumCulled = false;
  model.add(particles);

  const ringGroup = new THREE.Group(); scene.add(ringGroup);
  const ringMaterials = [];
  for (let j = 0; j < 3; j++) {
    const ringMaterial = new THREE.MeshBasicMaterial({ color: 0x6be9dd, transparent: true, opacity: [0.26, 0.11, 0.05][j], side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.3 + j * 0.31, 2.31 + j * 0.31, 160), ringMaterial);
    ring.rotation.x = -Math.PI / 2; ring.position.y = -2.30 - j * 0.016;
    ringMaterials.push(ringMaterial); ringGroup.add(ring);
  }
  const floorMaterial = new THREE.MeshBasicMaterial({ color: 0x1c6e82, transparent: true, opacity: 0.055, side: THREE.DoubleSide, depthWrite: false });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(2.29, 96), floorMaterial);
  floor.rotation.x = -Math.PI / 2; floor.position.y = -2.32; ringGroup.add(floor);
  const orbitGroup = new THREE.Group(); scene.add(orbitGroup);
  for (let j = 0; j < 2; j++) {
    const points = [];
    for (let i = 0; i <= 180; i++) {
      const t = i / 180 * Math.PI * (j ? 1.54 : 1.75);
      points.push(new THREE.Vector3(Math.cos(t) * (3.02 + j * 0.17), Math.sin(t) * (2.7 + j * 0.15), -1.5));
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0x608aaf, transparent: true, opacity: 0.10, depthWrite: false }));
    line.rotation.z = j ? 1.2 : -0.42; orbitGroup.add(line);
  }
  const starPositions = new Float32Array(240 * 3);
  for (let i = 0; i < 240; i++) {
    starPositions[i * 3] = (random() - 0.5) * 18;
    starPositions[i * 3 + 1] = (random() - 0.5) * 10;
    starPositions[i * 3 + 2] = -2 - random() * 6;
  }
  const starData = instancedArray(paddedStorage3(starPositions), 'vec4').toReadOnly();
  const starMaterial = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  starMaterial.positionNode = starData.toAttribute().xyz;
  starMaterial.colorNode = vec3(0.24, 0.43, 0.55);
  starMaterial.scaleNode = float(0.019);
  starMaterial.opacityNode = float(1).sub(smoothstep(float(0.05), float(0.5), radial)).mul(0.55);
  const stars = new THREE.Sprite(starMaterial); stars.count = 240; stars.frustumCulled = false; scene.add(stars);
  const pulseMaterial = new THREE.MeshBasicMaterial({ color: 0xffd457, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const pulse = new THREE.Mesh(new THREE.RingGeometry(1, 1.024, 128), pulseMaterial);
  pulse.position.set(0, 0.15, -0.75); scene.add(pulse);

  function report(message) {
    onStatus({ renderer: rendererName, particles: count, ready: rendererName !== 'Loading', compute: backend === 'webgpu', fps: Math.round(fps), message });
  }

  function resize() {
    needsPresentation = true;
    const rect = canvas.parentElement.getBoundingClientRect();
    width = Math.max(1, rect.width); height = Math.max(1, rect.height);
    camera.aspect = width / height;
    camera.position.z = width / height < 0.95 ? 11.9 : 9.9;
    camera.updateProjectionMatrix();
    if (fallback) {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
      canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
      fallbackContext?.setTransform(ratio, 0, 0, ratio, 0, 0);
    } else if (renderer) renderer.setSize(width, height, false);
  }

  function onPointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    pointerNdc.set((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointerNdc, camera);
    raycaster.ray.intersectPlane(pointerPlane, pointer);
    pointerInside = true;
  }
  function onPointerLeave() { pointerInside = false; }
  function wireCanvas() {
    canvas.addEventListener('pointermove', onPointerMove, { passive: true });
    canvas.addEventListener('pointerleave', onPointerLeave);
  }
  function unwireCanvas() {
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerleave', onPointerLeave);
  }

  async function activateCanvasFallback(reason) {
    if (fallback) return;
    lastError = reason;
    try { renderer?.setAnimationLoop(null); renderer?.dispose(); } catch { /* backend unavailable */ }
    unwireCanvas();
    const replacement = canvas.cloneNode(false);
    canvas.replaceWith(replacement); canvas = replacement;
    fallbackContext = canvas.getContext('2d', { alpha: true });
    if (!fallbackContext) throw new Error('No browser graphics context is available.');
    fallback = true; backend = 'canvas'; rendererName = 'Canvas'; count = Math.min(count, 3600);
    wireCanvas(); resize();
    report('GPU graphics are unavailable; showing the reduced particle fallback.');
  }

  function renderCanvas(dt) {
    const ctx = fallbackContext, s = Math.min(width / 7.2, height / 6.8);
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(109,232,219,.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(width / 2, height / 2 + 2.4 * s, s * 2.35, s * 0.29, 0, 0, Math.PI * 2); ctx.stroke();
    const t = targetShape?.targets || initialTargets, c = targetShape?.colors || initialColors;
    const step = dt * 60;
    const spinCos = Math.cos(spinAngle), spinSin = Math.sin(spinAngle);
    // The fallback projects orthographically; use that projection rather than
    // the perspective ray used by the GPU renderer, then undo model rotation.
    const pointerScreenX = pointerNdc.x * width / (2 * s);
    const pointerLocal = [pointerScreenX * spinCos, pointerNdc.y * height / (2 * s), pointerScreenX * spinSin];
    const pointerEnabled = pointerInside && !hidden;
    const wobble = smoothEnergy * 0.13 + (reducedMotion ? 0.002 : 0.009);
    const expansion = 1 + smoothEnergy * 0.04 + attackPower * 0.075;
    const damping = Math.pow(0.81, step);
    const attackKind = uAttackKind.value;
    for (let i = 0; i < count; i++) {
      const j = i * 3, phase = i * 0.61803398875, theta = phase * 6.2831 + elapsed * 0.24;
      const r = Math.abs(Math.sin(phase * 15.13)) * 2.2 + 2.5;
      const destination = [t[j] * (1 - scatter) + Math.cos(theta) * r * scatter,
        t[j + 1] * (1 - scatter) + Math.sin(phase * 31.7) * 2.65 * scatter,
        t[j + 2] * (1 - scatter) + Math.sin(theta) * r * scatter];
      destination[0] += Math.sin(phase + elapsed * 1.4) * wobble;
      destination[1] += Math.cos(phase * 1.3 + elapsed) * wobble;
      destination[2] += Math.sin(phase + elapsed * 0.9) * wobble;
      if (attackKind === 1) {
        destination[0] += Math.sin(phase * 31 + elapsed * 65) * attackPower * 0.3;
        destination[1] += Math.cos(phase * 21 + elapsed * 55) * attackPower * 0.11;
      } else if (attackKind === 2) {
        destination[0] += Math.sin(destination[1] * 3 - elapsed * 8 + phase) * attackPower * 0.25;
        destination[1] += Math.abs(Math.sin(phase)) * attackPower * 0.8;
        destination[2] += Math.cos(phase + elapsed * 5) * attackPower * 0.6;
      } else if (attackKind === 3) {
        destination[1] += Math.sin(destination[0] * 3 - elapsed * 8) * attackPower * 0.27;
        destination[2] += Math.cos(phase + elapsed * 4) * attackPower * 0.6;
      } else if (attackKind === 4) {
        destination[0] += Math.cos(theta) * attackPower * 0.65;
        destination[1] += Math.sin(theta) * attackPower * 0.65;
        destination[2] += Math.sin(phase) * attackPower * 0.65;
      }
      if (pointerEnabled) {
        const dx = cpuPositions[j] - pointerLocal[0];
        const dy = cpuPositions[j + 1] - pointerLocal[1];
        const dz = cpuPositions[j + 2] - pointerLocal[2];
        const distance = Math.max(0.08, Math.hypot(dx, dy, dz));
        const force = Math.max(0, 0.8 - distance) * 0.018 * step / distance;
        cpuVelocities[j] += dx * force;
        cpuVelocities[j + 1] += dy * force;
        cpuVelocities[j + 2] += dz * force;
      }
      for (let k = 0; k < 3; k++) {
        const dest = destination[k] * expansion;
        cpuVelocities[j + k] = (cpuVelocities[j + k] + (dest - cpuPositions[j + k]) * 0.022 * step) * damping;
        cpuPositions[j + k] += cpuVelocities[j + k] * step;
      }
      const x = cpuPositions[j] * spinCos + cpuPositions[j + 2] * spinSin;
      const y = cpuPositions[j + 1];
      ctx.fillStyle = hidden ? 'rgba(112,215,237,.84)' : `rgba(${Math.round(Math.min(1, Math.pow(c[j], 1 / 2.2)) * 255)},${Math.round(Math.min(1, Math.pow(c[j + 1], 1 / 2.2)) * 255)},${Math.round(Math.min(1, Math.pow(c[j + 2], 1 / 2.2)) * 255)},.87)`;
      const dot = Math.max(1.1, (targetShape?.pointSize || 0.041) * s * 0.70);
      ctx.beginPath(); ctx.arc(width / 2 + x * s, height / 2 - y * s, dot, 0, Math.PI * 2); ctx.fill();
    }
  }

  async function tick(now) {
    if (!alive) return;
    frame = requestAnimationFrame(tick);
    if (frameBusy) return;
    const dt = clamp((now - previousTime) / 1000, 0.001, 0.034); previousTime = now;
    if (document.hidden) return;
    if (paused) {
      // Hidden/revealed colors and quality changes still need one presentation
      // while the simulation is paused; a pause must not retain a stale answer.
      if (needsPresentation) {
        needsPresentation = false;
        if (fallback) renderCanvas(0);
        else {
          frameBusy = true;
          try { await renderer.renderAsync(scene, camera); }
          catch (error) { if (alive) await activateCanvasFallback(error.message || String(error)); }
          finally { frameBusy = false; }
        }
      }
      return;
    }
    needsPresentation = false;
    elapsed += dt;
    smoothEnergy += (energy - smoothEnergy) * Math.min(1, dt * 9);
    scatter *= Math.exp(-dt * (reducedMotion ? 7 : 2.4));
    attackPower *= Math.exp(-dt * 1.25);
    if (spinning) spinAngle += dt * 0.5;
    else spinAngle += (0 - spinAngle) * Math.min(1, dt * 4);
    model.rotation.y = spinAngle + (reducedMotion ? 0 : Math.sin(elapsed * 0.27) * 0.09);
    model.position.y = reducedMotion ? 0 : Math.sin(elapsed * 1.15) * 0.055;
    ringGroup.rotation.y = elapsed * 0.08;
    orbitGroup.rotation.z = Math.sin(elapsed * 0.04) * 0.08;
    pulse.scale.setScalar(2 + (1 - attackPower) * 2.7);
    pulseMaterial.opacity = attackPower * 0.42;
    floorMaterial.opacity = 0.055 + smoothEnergy * 0.04 + attackPower * 0.05;
    if (fallback) { renderCanvas(dt); }
    else {
      uTime.value = elapsed; uStep.value = dt * 60; uEnergy.value = smoothEnergy;
      uScatter.value = scatter; uAttack.value = attackPower; uPointerActive.value = pointerInside && !hidden ? 1 : 0;
      frameBusy = true;
      try { await renderer.computeAsync(compute); await renderer.renderAsync(scene, camera); }
      catch (error) { if (alive) await activateCanvasFallback(error.message || String(error)); }
      finally { frameBusy = false; }
    }
    fpsFrames++;
    if (now - fpsTime > 1000) { fps = fpsFrames * 1000 / (now - fpsTime); fpsFrames = 0; fpsTime = now; }
  }

  try {
    if (new URLSearchParams(location.search).get('renderer') === 'canvas') throw new Error('Canvas fallback selected.');
    renderer = new THREE.WebGPURenderer({ canvas, antialias: true, alpha: true, forceWebGL: new URLSearchParams(location.search).get('renderer') === 'webgl' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSmall ? 1.5 : 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.NoToneMapping;
    await renderer.init();
    backend = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl';
    rendererName = backend === 'webgpu' ? 'WebGPU' : 'WebGL2';
    resize();
    await renderer.computeAsync(compute);
    await renderer.renderAsync(scene, camera);
    report(backend === 'webgpu' ? 'WebGPU compute particles ready.' : 'WebGL2 particle fallback ready.');
  } catch (error) { await activateCanvasFallback(error.message || String(error)); }
  wireCanvas();
  const observer = new ResizeObserver(resize); observer.observe(canvas.parentElement);
  frame = requestAnimationFrame(tick);

  return {
    async setPokemon(pokemon, options = {}) {
      const generation = ++loadGeneration;
      if (Object.prototype.hasOwnProperty.call(options, 'hidden')) this.setHidden(options.hidden);
      const data = await spritePixels(pokemon);
      if (!alive || generation !== loadGeneration) return;
      const shape = sampleShape(data, pokemon.id, maxCount);
      targetShape = shape; currentPokemon = pokemon;
      updateStorage3(targets.value, shape.targets);
      updateStorage3(colors.value, shape.colors);
      if (reducedMotion || paused) {
        // Reduced-motion callers may pause immediately after this Promise
        // resolves. Put the selected species on screen without requiring a morph.
        updateStorage3(positions.value, shape.targets);
        velocities.value.array.fill(0); velocities.value.needsUpdate = true;
        cpuPositions.set(shape.targets); cpuVelocities.fill(0);
      }
      uSize.value = shape.pointSize;
      const accent = hidden ? 0x66d5e5 : PALETTE[pokemon.types?.[0]] || 0x64ddd2;
      ringMaterials.forEach(m => m.color.setHex(accent)); pulseMaterial.color.setHex(accent);
      scatter = reducedMotion ? 0 : 0.53;
      needsPresentation = true;
      report();
    },
    setHidden(value) {
      hidden = !!value; uHidden.value = hidden ? 1 : 0;
      if (hidden) uAttackKind.value = 4;
      const accent = hidden ? 0x66d5e5 : PALETTE[currentPokemon?.types?.[0]] || 0x64ddd2;
      ringMaterials.forEach(m => m.color.setHex(accent)); pulseMaterial.color.setHex(accent);
      needsPresentation = true;
    },
    setEnergy(value) { energy = clamp(Number(value) || 0, 0, 1); },
    attack(type = currentPokemon?.types?.[0] || 'electric') {
      const key = hidden ? 'mystery' : String(type).toLowerCase();
      uAttackKind.value = key === 'electric' ? 1 : key === 'fire' ? 2 : ['water', 'ice'].includes(key) ? 3 : 4;
      pulseMaterial.color.setHex(hidden ? 0x66d5e5 : PALETTE[key] || PALETTE.psychic);
      attackPower = reducedMotion ? 0.3 : 1;
    },
    burst() { scatter = reducedMotion ? 0.2 : 1; attackPower = 0.55; },
    gather() { scatter = 0; attackPower = 0; },
    setSpin(value) { spinning = !!value; if (!spinning) spinAngle %= Math.PI * 2; },
    setPaused(value) { paused = !!value; previousTime = performance.now(); },
    setQuality(value) {
      count = fallback ? 3600 : value === 'low' ? Math.min(6000, maxCount) : maxCount;
      particles.count = count; compute.count = count;
      if (!fallback) renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, value === 'low' ? 1 : isSmall ? 1.5 : 2));
      needsPresentation = true; resize(); report();
    },
    resize,
    getStats() { return { renderer: rendererName, backend, particles: count, fps: Math.round(fps), compute: backend === 'webgpu', ready: alive, hidden, lastError }; },
    destroy() {
      alive = false; loadGeneration++; cancelAnimationFrame(frame); observer.disconnect(); unwireCanvas();
      try { renderer?.dispose(); } catch { /* disposed backend */ }
      scene.traverse(object => { object.geometry?.dispose(); if (object.material) { for (const m of [].concat(object.material)) m.dispose(); } });
    },
  };
}
