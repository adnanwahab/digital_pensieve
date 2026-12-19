import * as THREE from '../vendor/three-r186/three.webgpu.min.js';

const { storage, instanceIndex, uint, uniform, varying, uv, exp } = THREE.TSL;
export const PARTICLE_STRIDE = 48;
export const FIELD_BYTES = 128 * 128 * 16;

/**
 * Integration contract:
 *   const view = await new ThreeAtlasRenderer(engine, visibleCanvas).init();
 *   engine.step(dt, false); // keep the shared WGSL engine as the sole simulator
 *   view.render();          // GPU-to-GPU copy, then a real Three.js WebGPU draw
 *   await view.dispose();   // releases this renderer; engine/device stay alive
 *
 * The engine must expose device, particles[2], fields[2], frame, n, mode and
 * camera=[aspect, zoom, yaw, pitch]. Particle buffers require COPY_SRC usage.
 * Engine setMode/reset/dispose and this render must not run concurrently.
 * A separate visible canvas is recommended; when sharing the engine canvas,
 * never invoke the engine's raw render pass while this view is active.
 * Camera input stays in the application's existing accessible orbit controls.
 * This module never maps or reads simulation state back to the CPU.
 */
export class ThreeAtlasRenderer {
  constructor(engine, canvas) {
    if (!engine || !canvas) throw new TypeError('ThreeAtlasRenderer requires an engine and a canvas.');
    this.engine = engine;
    this.canvas = canvas;
    this.renderer = null;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#02050d');
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 20);
    this.camera.position.set(0, 0, 4);
    this.camera.lookAt(0, 0, 0);
    this.uniforms = {
      controls: uniform(new THREE.Vector4()),
      extra: uniform(new THREE.Vector4()),
      clock: uniform(0),
      count: uniform(0, 'uint'),
      camera: uniform(new THREE.Vector4(1, 1, 0, 0)),
    };
    this.diagnostics = [];
    this.copiedBytes = 0;
    this.renderedFrames = 0;
    this._disposed = false;
    this._resourceKey = '';
    this._ownedAttributes = [];
    this._ownedMeshes = [];
    this._width = this._height = this._pixelRatio = 0;
  }

  async init() {
    if (this._disposed) throw new Error('The Three.js particle view has been disposed.');
    if (this.renderer) return this;
    if (!this.engine.device || this.engine.lost) throw new Error('Initialize a working WebGPU compute device before the Three.js view.');
    // r186 WebGPUBackend accepts an existing device and does not destroy it on
    // dispose. No adapter request or independent simulation device is created.
    this.renderer = new THREE.WebGPURenderer({
      canvas: this.canvas,
      device: this.engine.device,
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      outputBufferType: THREE.UnsignedByteType,
    });
    this.renderer.onError = event => this._reportError(new Error('Three.js WebGPU: ' + event.message));
    this.renderer.onDeviceLost = info => this._reportError(new Error('Three.js WebGPU device lost: ' + info.message));
    this.renderer.toneMapping = THREE.NoToneMapping;
    await this.renderer.init();
    if (!this.renderer.backend.isWebGPUBackend || this.renderer.backend.device !== this.engine.device) {
      this.renderer.dispose();
      this.renderer = null;
      throw new Error('The Three.js particle view must use the same native WebGPU device as compute.');
    }
    this._updateView();
    if (this.engine.mode && this.engine.n) this.render();
    return this;
  }

  _reportError(error) {
    this.diagnostics.push({ type: 'error', message: error.message });
    this.engine.onError?.(error);
  }

  _updateView() {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width || this.canvas.width || 1));
    const height = Math.max(1, Math.round(rect.height || this.canvas.height || 1));
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    if (this._pixelRatio !== dpr) {
      this.renderer.setPixelRatio(dpr);
      this._pixelRatio = dpr;
    }
    if (this._width !== width || this._height !== height) {
      this.renderer.setSize(width, height, false);
      this._width = width;
      this._height = height;
    }
    const state = cameraState(this.engine.camera, width / height);
    this.camera.left = -state.halfWidth;
    this.camera.right = state.halfWidth;
    this.camera.top = state.halfHeight;
    this.camera.bottom = -state.halfHeight;
    this.camera.zoom = state.zoom;
    this.camera.position.set(...state.position);
    this.camera.up.set(...state.up);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    const values = this.engine.controls || [];
    this.uniforms.controls.value.set(values[0] || 0, values[1] || 0, values[2] || 0, values[3] || 0);
    this.uniforms.extra.value.set(values[4] || 0, values[5] || 0, values[6] || 0, values[7] || 0);
    this.uniforms.clock.value = this.engine.time || 0;
    this.uniforms.count.value = this.engine.n || 0;
    this.uniforms.camera.value.set(state.aspect, state.zoom, state.yaw, state.pitch);
  }

  _shaderArguments(position, velocity, attributes) {
    return {
      particlePosition: position,
      particleVelocity: velocity,
      particleAttributes: attributes,
      knobs: this.uniforms.controls,
      extras: this.uniforms.extra,
      clock: this.uniforms.clock,
      particleCount: this.uniforms.count,
      cameraValues: this.uniforms.camera,
    };
  }

  _buildObjects(mode, count) {
    this._releaseObjects();
    const data = new THREE.StorageBufferAttribute(count * 3, 4);
    data.name = 'Particle Universe: three vec4 records per particle';
    const records = storage(data, 'vec4', count * 3).toReadOnly();
    const offset = instanceIndex.mul(uint(3));
    const position = records.element(offset);
    const velocity = records.element(offset.add(uint(1)));
    const attributes = records.element(offset.add(uint(2)));
    const args = this._shaderArguments(position, velocity, attributes);
    const rgba = varying(THREE.TSL.wgslFn(particleFunctionSource(mode, 'color'))(args));
    const radius = THREE.TSL.wgslFn(particleFunctionSource(mode, 'size'))(args);
    const material = new THREE.SpriteNodeMaterial({
      name: 'Particle Universe GPU particles',
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: mode.blend === 'alpha' ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    material.positionNode = position.xyz;
    const baseSize = .009 * Math.min(1.6, Math.max(.55, Math.sqrt(16384 / count)));
    material.scaleNode = radius.mul(baseSize);
    material.colorNode = rgba.rgb;
    const centeredUV = uv().sub(.5);
    material.opacityNode = exp(centeredUV.dot(centeredUV).mul(-14)).mul(rgba.a);
    const geometry = new THREE.PlaneGeometry(1, 1);
    // Keeping storage ownership on geometry makes Three's ordinary disposal path
    // aware of the buffers as well as the node-material storage binding.
    geometry.setAttribute('_universeStorage', data);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.count = count;
    mesh.frustumCulled = false;
    mesh.renderOrder = 10;
    this.scene.add(mesh);
    this._ownedMeshes.push(mesh);
    this._ownedAttributes.push(data);
    this.particleAttribute = data;
    this.fieldAttribute = null;

    if (mode.fieldStyle && mode.dimension !== 3) {
      const fieldData = new THREE.StorageBufferAttribute(128 * 128, 4);
      fieldData.name = 'Particle Universe: persistent compute field';
      const field = storage(fieldData, 'vec4', 128 * 128).toReadOnly();
      const fieldUV = uv().mul(128).floor().clamp(0, 127);
      const index = uint(fieldUV.y).mul(uint(128)).add(uint(fieldUV.x));
      const fieldColor = THREE.TSL.wgslFn(fieldFunctionSource(mode))({
        sampleValue: field.element(index),
        knobs: this.uniforms.controls,
        extras: this.uniforms.extra,
        clock: this.uniforms.clock,
        particleCount: this.uniforms.count,
        cameraValues: this.uniforms.camera,
      });
      const fieldMaterial = new THREE.MeshBasicNodeMaterial({ depthWrite: false, depthTest: false, side: THREE.DoubleSide });
      fieldMaterial.colorNode = fieldColor.rgb;
      const fieldGeometry = new THREE.PlaneGeometry(2, 2);
      fieldGeometry.setAttribute('_universeField', fieldData);
      const plane = new THREE.Mesh(fieldGeometry, fieldMaterial);
      plane.position.z = -.01;
      plane.frustumCulled = false;
      plane.renderOrder = -10;
      this.scene.add(plane);
      this._ownedMeshes.push(plane);
      this._ownedAttributes.push(fieldData);
      this.fieldAttribute = fieldData;
    }
    // The first draw causes Three to allocate and bind its storage attributes.
    // It contains zeros only, and is immediately replaced by the copied frame.
    this.renderer.render(this.scene, this.camera);
    this.particleGPUBuffer = this.renderer.backend.get(data).buffer;
    this.fieldGPUBuffer = this.fieldAttribute ? this.renderer.backend.get(this.fieldAttribute).buffer : null;
    if (!this.particleGPUBuffer || this.fieldAttribute && !this.fieldGPUBuffer) {
      throw new Error('Three.js did not allocate the particle/field storage binding.');
    }
  }

  render() {
    if (this._disposed) throw new Error('The Three.js particle view has been disposed.');
    if (!this.renderer) throw new Error('Await ThreeAtlasRenderer.init() before rendering.');
    if (this.engine.lost || !this.engine.mode || !this.engine.n) return false;
    this._updateView();
    const mode = this.engine.mode, count = this.engine.n;
    const key = [mode.id, count, mode.color || '', mode.radius || '', mode.fieldStyle || '', mode.fieldColor || ''].join('|');
    if (key !== this._resourceKey) {
      this._buildObjects(mode, count);
      this._resourceKey = key;
    }
    const source = this.engine.particles?.[this.engine.frame % 2];
    if (!source || source.size < count * PARTICLE_STRIDE) throw new Error('The current compute particle buffer is missing or too small.');
    const encoder = this.engine.device.createCommandEncoder({ label: 'Particle Universe compute → Three.js GPU copies' });
    encoder.copyBufferToBuffer(source, 0, this.particleGPUBuffer, 0, count * PARTICLE_STRIDE);
    let bytes = count * PARTICLE_STRIDE;
    if (this.fieldGPUBuffer) {
      const field = this.engine.fields?.[this.engine.frame % 2];
      if (!field || field.size < FIELD_BYTES) throw new Error('The current compute field buffer is missing or too small.');
      encoder.copyBufferToBuffer(field, 0, this.fieldGPUBuffer, 0, FIELD_BYTES);
      bytes += FIELD_BYTES;
    }
    // Same queue/device order: compute submission → storage copy → Three draw.
    this.engine.device.queue.submit([encoder.finish()]);
    this.renderer.render(this.scene, this.camera);
    this.copiedBytes += bytes;
    this.renderedFrames++;
    return true;
  }

  _releaseObjects() {
    for (const mesh of this._ownedMeshes) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const attribute of this._ownedAttributes) {
      // Some Three node-only attributes are not enumerated as vertex attributes.
      // Destroy any storage left after geometry disposal without touching compute.
      if (this.renderer?.backend.get(attribute).buffer) this.renderer.backend.destroyAttribute(attribute);
    }
    this._ownedMeshes.length = 0;
    this._ownedAttributes.length = 0;
    this.particleAttribute = this.fieldAttribute = this.particleGPUBuffer = this.fieldGPUBuffer = null;
  }

  async dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this.renderer) {
      if (!this.engine.lost) await this.engine.device.queue.onSubmittedWorkDone();
      this._releaseObjects();
      this.renderer.dispose(); // external-device backend deliberately preserves engine.device
      this.renderer = null;
    }
    this._resourceKey = '';
  }
}

const gpuArguments = 'knobs:vec4f,extras:vec4f,clock:f32,particleCount:u32,cameraValues:vec4f';
const replaceParameters = body => body
  .replace(/\bp\.controls\b/g, 'knobs')
  .replace(/\bp\.extra\b/g, 'extras')
  .replace(/\bp\.time\b/g, 'clock')
  .replace(/\bp\.count\b/g, 'particleCount')
  .replace(/\bp\.camera\b/g, 'cameraValues');

/** Preserve each exhibit's semantic colors/sizes in Three's GPU node materials. */
export function particleFunctionSource(mode, kind = 'color') {
  const isSize = kind === 'size';
  const source = isSize ? mode.radius : mode.color;
  const expected = isSize ? 'size' : 'color', result = isSize ? 'f32' : 'vec4f';
  let body;
  if (source) {
    const match = source.match(new RegExp('^\\s*fn\\s+' + expected + '\\s*\\(\\s*me\\s*:\\s*Particle\\s*\\)\\s*->\\s*' + result + '\\s*\\{([\\s\\S]*)\\}\\s*$'));
    if (!match) throw new Error(mode.id + ': unsupported Three.js ' + expected + ' function signature.');
    body = match[1].replace(/\bme\.pos\b/g, 'particlePosition').replace(/\bme\.vel\b/g, 'particleVelocity').replace(/\bme\.aux\b/g, 'particleAttributes');
  } else if (isSize) body = 'return 1.;';
  else body = `let phase=particlePosition.w*1.8+particleAttributes.y*.3+length(particleVelocity.xyz)*.4;
    let rgb=.52+.45*cos(vec3f(0.,2.1,4.2)+phase);return vec4f(rgb,select(.55,0.,particleAttributes.w<=0.));`;
  return `fn universe${isSize ? 'Size' : 'Color'}(particlePosition:vec4f,particleVelocity:vec4f,particleAttributes:vec4f,${gpuArguments})->${result}{${replaceParameters(body)}}`;
}

export function fieldFunctionSource(mode) {
  const source = mode.fieldColor;
  const match = source?.match(/^\s*fn\s+fieldColor\s*\(\s*f\s*:\s*vec4f\s*\)\s*->\s*vec4f\s*\{([\s\S]*)\}\s*$/);
  if (source && !match) throw new Error(mode.id + ': unsupported Three.js field-color function signature.');
  const body = match ? match[1].replace(/\bf\b/g, 'sampleValue') : 'return vec4f(vec3f(.08,.2,.4)*clamp(sampleValue.x,0.,1.),1.);';
  return `fn universeFieldColor(sampleValue:vec4f,${gpuArguments})->vec4f{${replaceParameters(body)}}`;
}

/** Matches the existing WGSL orthographic projection, including portrait views. */
export function cameraState(values = [], aspect = 1) {
  const positive = (v, fallback) => Number.isFinite(v) && v > 0 ? v : fallback;
  const ratio = positive(values[0], positive(aspect, 1));
  const zoom = Math.min(8, Math.max(.1, positive(values[1], 1)));
  const yaw = Number.isFinite(values[2]) ? values[2] : 0;
  const pitch = Number.isFinite(values[3]) ? values[3] : 0;
  return {
    aspect: ratio, zoom, yaw, pitch,
    halfWidth: Math.max(1, ratio), halfHeight: 1 / Math.min(1, ratio),
    position: [-4 * Math.sin(yaw) * Math.cos(pitch), 4 * Math.sin(pitch), 4 * Math.cos(yaw) * Math.cos(pitch)],
    up: [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)],
  };
}
