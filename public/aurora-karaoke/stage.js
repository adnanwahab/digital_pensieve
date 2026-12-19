import * as THREE from '/vendor/three-r170/three.module.min.js';

const THEMES = {
  aurora: ['#66f6dc', '#8a78ff', '#ff70c8'],
  solar: ['#ffe693', '#ff7b72', '#cb76ff'],
  nebula: ['#b8e8ff', '#a885ff', '#ed7ae4'],
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const finite = (v, fallback = 0) => Number.isFinite(v) ? v : fallback;

function randomGenerator(seed = 127632) {
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
}

const pointFragment = `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float core = exp(-d*d*7.0);
    float halo = pow(max(0.0, 1.0-d), 2.0) * 0.3;
    gl_FragColor = vec4(vColor, (core + halo) * vAlpha);
  }
`;

/**
 * A self-contained Three.js concert backdrop. The application owns the RAF.
 * Pitch and targetPitch are MIDI numbers; energy and accuracy are in [0,1].
 */
export class AuroraStage {
  constructor(container, { reducedMotion = false } = {}) {
    if (!container) throw new Error('AuroraStage needs a container.');
    this.container = container;
    this.reducedMotion = !!reducedMotion;
    this.fallback = false;
    this.disposed = false;
    this.theme = 'aurora';
    this.clock = 0;
    this.pointer = { x: 0, y: 0 };
    this.smooth = { energy: 0, accuracy: 0, pitch: 0, fever: 0, combo: 0 };
    this.bursts = [];
    this.resources = [];
    this.width = Math.max(1, container.clientWidth);
    this.height = Math.max(1, container.clientHeight || 360);
    this._originalPosition = container.style.position;
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'An aurora of particles surrounds a glowing star. The scene responds to your singing pitch and accuracy.');
    Object.assign(this.canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', pointerEvents: 'none' });
    container.append(this.canvas);

    try {
      this._setupThree();
    } catch (error) {
      this._setupFallback();
    }

    this._onPointer = event => {
      if (this.reducedMotion) return;
      const bounds = container.getBoundingClientRect();
      this.pointer.x = ((event.clientX - bounds.left) / Math.max(1, bounds.width) - 0.5) * 2;
      this.pointer.y = ((event.clientY - bounds.top) / Math.max(1, bounds.height) - 0.5) * 2;
    };
    this._onPointerLeave = () => { this.pointer.x = 0; this.pointer.y = 0; };
    container.addEventListener('pointermove', this._onPointer, { passive: true });
    container.addEventListener('pointerleave', this._onPointerLeave);
    this._onContextLoss = event => {
      event.preventDefault();
      if (!this.disposed && !this.fallback) this._setupFallback();
    };
    this.canvas.addEventListener('webglcontextlost', this._onContextLoss);
    this.observer = new ResizeObserver(() => this._resize());
    this.observer.observe(container);
    this._resize();
    this.update({ delta: 0, time: 0, energy: 0, accuracy: 0 });
  }

  _keep(resource) {
    this.resources.push(resource);
    return resource;
  }

  _setupThree() {
    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
    this.renderer = renderer;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, this.width / this.height, 0.1, 60);
    this.camera.position.set(0, 1.1, 7.8);
    this.camera.lookAt(0, 0.1, 0);

    this.uniforms = {
      uTime: { value: 0 }, uEnergy: { value: 0 }, uAccuracy: { value: 0 },
      uPitch: { value: 0 }, uFever: { value: 0 }, uCombo: { value: 0 },
      uColorA: { value: new THREE.Color(THEMES.aurora[0]) },
      uColorB: { value: new THREE.Color(THEMES.aurora[1]) },
      uColorC: { value: new THREE.Color(THEMES.aurora[2]) },
      uRatio: { value: renderer.getPixelRatio() },
    };
    const random = randomGenerator();
    const count = 5800;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      seeds.set([random(), random(), random(), random()], i * 4);
    }
    const geometry = this._keep(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    const material = this._keep(new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 aSeed;
        uniform float uTime, uEnergy, uAccuracy, uPitch, uFever, uCombo, uRatio;
        uniform vec3 uColorA, uColorB, uColorC;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float lane = floor(aSeed.y * 3.0);
          float width = fract(aSeed.y * 3.0) - 0.5;
          float theta = aSeed.x * 6.2831853 + uTime * (0.075 + lane * 0.013);
          float flow = theta * 3.0 + uTime * 0.20 + lane * 2.094;
          float radial = 2.0 + width * 0.58 + sin(flow) * 0.16 + uEnergy * 0.1 + uCombo * 0.06;
          vec3 p = vec3(
            cos(theta) * radial * 1.62,
            sin(theta) * 0.72 + sin(theta * 2.0 + lane * 2.094 + uTime*0.1) * 0.29,
            sin(theta) * radial * 0.76
          );
          p.y += width * 0.19 + (aSeed.z - 0.5) * (0.19 + (1.0-uAccuracy)*0.20);
          p.y += sin(theta*5.0+uTime*0.8) * uEnergy * 0.10 + uPitch * 0.12;
          p.x += cos(theta*7.0-uTime*0.4) * uEnergy * 0.07;
          float tilt = -0.22 + uPitch * 0.025;
          p.xy = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * p.xy;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float bright = pow(aSeed.w, 3.0);
          gl_PointSize = clamp((1.0 + bright*3.7 + uEnergy*1.3 + uFever*1.2 + uCombo*0.5) * uRatio * (9.0/-mv.z), 1.0, 15.0);
          float hue = 0.5+0.5*sin(theta + lane*0.8);
          vColor = mix(mix(uColorA,uColorB,hue),uColorC,0.35+0.35*sin(theta*1.6+2.0));
          vColor = mix(vColor, vec3(1.0), bright*(0.22+uAccuracy*0.25));
          vAlpha = (0.32 + bright*0.62) * (0.74 + uAccuracy*0.25 + uFever*0.3 + uCombo*0.12);
        }
      `,
      fragmentShader: pointFragment,
    }));
    this.ribbon = new THREE.Points(geometry, material);
    this.ribbon.frustumCulled = false;
    this.scene.add(this.ribbon);

    // Distant points create depth without depending on image assets.
    const starCount = 620;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions.set([(random() - 0.5) * 24, (random() - 0.5) * 14, -2 - random() * 14], i * 3);
      const hue = 0.45 + random() * 0.3;
      const color = new THREE.Color().setHSL(hue, 0.35, 0.45 + random() * 0.35);
      starColors.set([color.r, color.g, color.b], i * 3);
    }
    const starGeometry = this._keep(new THREE.BufferGeometry());
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeometry.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMaterial = this._keep(new THREE.PointsMaterial({ size: 0.027, vertexColors: true, transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.stars = new THREE.Points(starGeometry, starMaterial);
    this.scene.add(this.stars);

    // Fresnel shell with flowing latitude lines, built entirely with shaders.
    const orbGeometry = this._keep(new THREE.SphereGeometry(0.76, 64, 48));
    const orbMaterial = this._keep(new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float uTime, uEnergy;
        varying vec3 vNormal;
        varying vec3 vView;
        varying vec3 vPosition;
        void main() {
          vec3 p = position;
          float ripple = sin(p.y*8.0+uTime*0.4)*sin(p.x*6.0-uTime*0.3);
          p += normal*ripple*(0.012+uEnergy*0.018);
          vec4 mv = modelViewMatrix*vec4(p,1.0);
          vNormal = normalize(normalMatrix*normal);
          vView = normalize(-mv.xyz);
          vPosition = p;
          gl_Position = projectionMatrix*mv;
        }
      `,
      fragmentShader: `
        uniform float uTime, uEnergy, uAccuracy, uFever;
        uniform vec3 uColorA, uColorB, uColorC;
        varying vec3 vNormal, vView, vPosition;
        void main() {
          float rim = pow(1.0-abs(dot(normalize(vNormal),normalize(vView))),2.3);
          float stripe = pow(0.5+0.5*sin(vPosition.y*60.0+sin(vPosition.x*9.0+uTime*0.3)*2.0),18.0);
          float wave = 0.5+0.5*sin(vPosition.y*3.0+vPosition.x*2.0-uTime*0.12);
          vec3 color = mix(uColorB,uColorA,wave);
          color = mix(color,uColorC,0.2+0.15*sin(vPosition.x*4.0));
          float alpha = 0.08 + rim*(0.74+uEnergy*0.2) + stripe*0.10;
          color *= 0.72+rim*0.6+uFever*0.25;
          gl_FragColor = vec4(color, alpha);
        }
      `,
    }));
    this.orb = new THREE.Mesh(orbGeometry, orbMaterial);
    this.scene.add(this.orb);

    // A soft sprite halo gives a gentle bloom with no postprocessing chain.
    const haloGeometry = this._keep(new THREE.PlaneGeometry(4.6, 4.6));
    const haloMaterial = this._keep(new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `
        varying vec2 vUv;
        uniform vec3 uColorA,uColorB;
        uniform float uEnergy,uFever;
        void main(){
          float d=length(vUv-0.5)*2.0;
          float alpha=exp(-d*d*7.0)*(0.10+uEnergy*0.06+uFever*0.045);
          gl_FragColor=vec4(mix(uColorB,uColorA,0.35),alpha);
        }
      `,
    }));
    this.halo = new THREE.Mesh(haloGeometry, haloMaterial);
    this.halo.position.z = -0.6;
    this.scene.add(this.halo);

    this.orbits = [];
    for (let i = 0; i < 3; i++) {
      const ringGeometry = this._keep(new THREE.TorusGeometry(1.05 + i * 0.19, 0.004 + i * 0.001, 5, 160));
      const ringMaterial = this._keep(new THREE.MeshBasicMaterial({ color: THEMES.aurora[i], transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
      const ring = new THREE.Mesh(ringGeometry, ringMaterial);
      ring.rotation.set(0.9 + i * 0.65, 0.15 + i * 0.4, i * 0.65);
      this.orbits.push(ring);
      this.scene.add(ring);
    }

    this.floor = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const floorGeometry = this._keep(new THREE.TorusGeometry(1.5 + i * 0.66, 0.004, 4, 128));
      const floorMaterial = this._keep(new THREE.MeshBasicMaterial({ color: THEMES.aurora[1], transparent: true, opacity: 0.11 - i * 0.015, depthWrite: false, blending: THREE.AdditiveBlending }));
      const ring = new THREE.Mesh(floorGeometry, floorMaterial);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -1.5;
      this.floor.add(ring);
    }
    this.scene.add(this.floor);

    // A reusable single draw call for celebration particles.
    const burstCount = 480;
    const burstPositions = new Float32Array(burstCount * 3);
    const burstSeeds = new Float32Array(burstCount * 3);
    for (let i = 0; i < burstCount; i++) {
      const angle = random() * Math.PI * 2;
      const elevation = (random() - 0.5) * 1.2;
      burstSeeds.set([Math.cos(angle) * Math.cos(elevation), Math.sin(elevation), Math.sin(angle) * Math.cos(elevation)], i * 3);
    }
    this.burstUniforms = { ...this.uniforms, uAge: { value: 10 }, uStrength: { value: 1 } };
    const burstGeometry = this._keep(new THREE.BufferGeometry());
    burstGeometry.setAttribute('position', new THREE.BufferAttribute(burstPositions, 3));
    burstGeometry.setAttribute('aDirection', new THREE.BufferAttribute(burstSeeds, 3));
    const burstMaterial = this._keep(new THREE.ShaderMaterial({
      uniforms: this.burstUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aDirection;
        uniform float uAge,uStrength,uRatio;
        uniform vec3 uColorA,uColorB,uColorC;
        varying vec3 vColor;
        varying float vAlpha;
        void main(){
          float life=clamp(1.0-uAge/1.6,0.0,1.0);
          float speed=2.0+abs(aDirection.y)*2.0;
          vec3 p=aDirection*(0.9+uAge*speed*uStrength);
          p.y-=uAge*uAge*0.25;
          vec4 mv=modelViewMatrix*vec4(p,1.0);
          gl_Position=projectionMatrix*mv;
          gl_PointSize=(2.0+life*2.5)*uRatio*(8.0/max(1.0,-mv.z));
          vColor=mix(uColorA,uColorC,0.5+0.5*aDirection.x);
          vColor=mix(vColor,vec3(1.0),0.45*life);
          vAlpha=life*life;
        }
      `,
      fragmentShader: pointFragment,
    }));
    this.burstParticles = new THREE.Points(burstGeometry, burstMaterial);
    this.burstParticles.frustumCulled = false;
    this.burstParticles.visible = false;
    this.scene.add(this.burstParticles);
  }

  _setupFallback() {
    this.fallback = true;
    if (this.renderer) {
      try { this.renderer.dispose(); } catch (_) { /* keep the game playable */ }
      this.renderer = null;
    }
    // A canvas that attempted WebGL cannot subsequently provide a 2D context.
    const oldCanvas = this.canvas;
    const canvas = document.createElement('canvas');
    canvas.style.cssText = oldCanvas.style.cssText;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Two-dimensional aurora fallback: colored particles respond to singing.');
    oldCanvas.replaceWith(canvas);
    this.canvas = canvas;
    this.context2d = canvas.getContext('2d');
    if (!this.fallbackLabel) {
      const label = document.createElement('span');
      label.textContent = '2D stage · WebGL unavailable';
      Object.assign(label.style, { position: 'absolute', right: '12px', bottom: '10px', color: '#b7b4ce', fontSize: '12px', pointerEvents: 'none' });
      this.container.append(label);
      this.fallbackLabel = label;
    }
    this._resize();
  }

  _resize() {
    if (this.disposed) return;
    this.width = Math.max(1, this.container.clientWidth);
    this.height = Math.max(1, this.container.clientHeight || 360);
    if (this.renderer) {
      this.renderer.setSize(this.width, this.height, false);
      this.camera.aspect = this.width / this.height;
      // Keep the orb and most of the ribbons in view on a narrow phone.
      this.camera.position.z = this.width < 480 ? 12.2 : this.width < 720 ? 9.2 : 7.8;
      this.camera.updateProjectionMatrix();
    } else if (this.canvas) {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      this.canvas.width = Math.round(this.width * ratio);
      this.canvas.height = Math.round(this.height * ratio);
      this.context2d?.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
  }

  update({ time, delta = 1 / 60, energy = 0, accuracy = 0, combo = 0, fever = false, playing = false, pitch = 60, targetPitch = 60 } = {}) {
    if (this.disposed) return;
    const dt = clamp(finite(delta, 1 / 60), 0, 0.1);
    this.clock += dt;
    const t = this.reducedMotion ? 9 : finite(time, this.clock);
    const ease = 1 - Math.exp(-dt * 8);
    const pitchOffset = clamp((finite(pitch, finite(targetPitch, 60)) - 60) / 12, -2, 2);
    const desired = {
      energy: clamp(finite(energy), 0, 1),
      accuracy: clamp(finite(accuracy), 0, 1),
      pitch: pitchOffset,
      fever: fever ? 1 : 0,
      combo: clamp(finite(combo) / 20, 0, 1),
    };
    for (const key of Object.keys(desired)) this.smooth[key] += (desired[key] - this.smooth[key]) * ease;
    this.playing = !!playing;
    if (this.fallback) {
      this._drawFallback(t);
      return;
    }
    const u = this.uniforms;
    u.uTime.value = t;
    u.uEnergy.value = this.smooth.energy;
    u.uAccuracy.value = this.smooth.accuracy;
    u.uPitch.value = this.smooth.pitch;
    u.uFever.value = this.smooth.fever;
    u.uCombo.value = this.smooth.combo;
    const motion = this.reducedMotion ? 0 : 1;
    const orbScale = 1 + this.smooth.energy * 0.1 + this.smooth.fever * 0.06;
    this.orb.scale.setScalar(orbScale);
    this.orb.rotation.y = t * 0.045 * motion;
    this.orb.position.y = this.smooth.pitch * 0.09;
    this.halo.position.y = this.orb.position.y;
    this.halo.scale.setScalar(1 + this.smooth.energy * 0.15);
    this.halo.quaternion.copy(this.camera.quaternion);
    this.orbits.forEach((ring, i) => {
      ring.rotation.z = i * 0.65 + t * (i % 2 ? -0.07 : 0.055) * motion;
      ring.rotation.y = 0.15 + i * 0.4 + t * 0.018 * motion;
      ring.material.opacity = 0.25 + this.smooth.accuracy * 0.2 + this.smooth.fever * 0.2;
      ring.scale.setScalar(orbScale);
      ring.position.y = this.orb.position.y;
    });
    this.stars.rotation.z = t * 0.0015 * motion;
    const px = this.reducedMotion ? 0 : this.pointer.x;
    const py = this.reducedMotion ? 0 : this.pointer.y;
    this.camera.position.x += (px * 0.28 - this.camera.position.x) * Math.max(0.02, ease * 0.35);
    this.camera.position.y += (1.1 - py * 0.16 - this.camera.position.y) * Math.max(0.02, ease * 0.35);
    this.camera.lookAt(0, 0.08, 0);
    this.burstUniforms.uAge.value += dt;
    this.burstParticles.visible = this.burstUniforms.uAge.value < 1.6 && !this.reducedMotion;
    this.renderer.render(this.scene, this.camera);
  }

  burst(kind = 'perfect') {
    if (this.disposed || this.reducedMotion) return;
    if (this.fallback) {
      this.fallbackBurst = this.clock;
      return;
    }
    this.burstUniforms.uAge.value = 0;
    this.burstUniforms.uStrength.value = kind === 'fever' ? 1.45 : kind === 'streak' ? 1.2 : 0.9;
    this.burstParticles.visible = true;
  }

  setTheme(name) {
    this.theme = THEMES[name] ? name : 'aurora';
    const colors = THEMES[this.theme];
    if (this.uniforms) {
      this.uniforms.uColorA.value.set(colors[0]);
      this.uniforms.uColorB.value.set(colors[1]);
      this.uniforms.uColorC.value.set(colors[2]);
      this.orbits?.forEach((ring, i) => ring.material.color.set(colors[i % colors.length]));
      this.floor?.children.forEach(ring => ring.material.color.set(colors[1]));
    }
  }

  setReducedMotion(value) {
    this.reducedMotion = !!value;
    if (this.reducedMotion) this.pointer = { x: 0, y: 0 };
  }

  _drawFallback(t) {
    const ctx = this.context2d;
    if (!ctx) return;
    const { width: w, height: h } = this;
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h * 0.49 - this.smooth.pitch * 7;
    const scale = Math.min(w / 780, h / 370);
    const palette = THEMES[this.theme];
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 150 * scale);
    glow.addColorStop(0, `${palette[1]}35`);
    glow.addColorStop(0.45, `${palette[0]}18`);
    glow.addColorStop(1, `${palette[1]}00`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const angle = i * 2.399963 + t * 0.07;
      const lane = i % 3;
      const radius = (180 + Math.sin(i * 7.12) * 20) * scale;
      const x = cx + Math.cos(angle) * radius * 1.45;
      const y = cy + Math.sin(angle) * radius * 0.27 + Math.sin(angle * 2 + lane * 2.094) * 21 * scale - Math.cos(angle) * radius * 0.12;
      ctx.globalAlpha = 0.23 + (Math.sin(i * 1.78) + 1) * 0.2;
      ctx.fillStyle = palette[lane];
      ctx.beginPath();
      ctx.arc(x, y, (0.7 + (i % 9 === 0 ? 0.9 : 0) + this.smooth.energy * 0.5) * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    const radius = (49 + this.smooth.energy * 5) * scale;
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = palette[0];
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = palette[i];
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius * (1.35 + i * 0.12), radius * 0.46, i * 0.95 + t * 0.045, 0, Math.PI * 2);
      ctx.stroke();
    }
    const age = this.clock - (this.fallbackBurst ?? -10);
    if (age < 1.2 && !this.reducedMotion) {
      ctx.globalAlpha = (1 - age / 1.2) * 0.6;
      ctx.strokeStyle = palette[0];
      ctx.beginPath();
      ctx.arc(cx, cy, radius + age * 180 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.observer?.disconnect();
    this.container.removeEventListener('pointermove', this._onPointer);
    this.container.removeEventListener('pointerleave', this._onPointerLeave);
    this.canvas.removeEventListener('webglcontextlost', this._onContextLoss);
    for (const resource of this.resources) resource.dispose?.();
    this.resources.length = 0;
    this.renderer?.dispose();
    this.canvas.remove();
    this.fallbackLabel?.remove();
    this.container.style.position = this._originalPosition;
  }
}
