/* Living Pensieve — native WebGPU compute, with explicit compatibility renderers.
 * Particle target layout: [x,y,z,pointScale, r,g,b,phase]. No dependencies.
 */
const TAU = Math.PI * 2;
const DEFAULTS = {energy: .38, glow: 1, hue: 0, speed: 1, autoRotate: true, freeze: false, scatter: false, reducedMotion: false, scene: 'presence'};

const GPU_SHADER = /* wgsl */ `
struct Particle { position: vec4<f32>, velocity: vec4<f32>, color: vec4<f32> }
struct Target { position: vec4<f32>, color: vec4<f32> }
struct Uniforms {
  matrix: mat4x4<f32>,
  timing: vec4<f32>,
  motion: vec4<f32>,
  pointer: vec4<f32>,
  display: vec4<f32>,
  detail: vec4<f32>,
}
@group(0) @binding(0) var<storage, read_write> particles: array<Particle>;
@group(0) @binding(1) var<storage, read> targets: array<Target>;
@group(0) @binding(2) var<uniform> uniforms: Uniforms;

fn flow(p: vec3<f32>, phase: f32, t: f32) -> vec3<f32> {
  // Analytic, divergence-free curl field: each component omits its own axis.
  return vec3<f32>(
    cos(p.y * 1.4 + t + phase) - sin(p.z * 1.3 - t * 0.7),
    cos(p.z * 1.3 + t * 0.8 + phase) - sin(p.x * 1.5 + t),
    cos(p.x * 1.5 - t * 0.6 + phase) - sin(p.y * 1.4 + t * 0.8)
  );
}
@compute @workgroup_size(128)
fn simulate(@builtin(global_invocation_id) gid: vec3<u32>) {
  let index = gid.x;
  if (index >= u32(uniforms.detail.x)) { return; }
  var part = particles[index];
  let goal = targets[index];
  let dt = uniforms.timing.y;
  let t = uniforms.timing.x;
  let energy = uniforms.timing.z;
  let audio = uniforms.timing.w;
  let phase = goal.color.w * 6.2831853;
  let breathing = 1.0 + sin(t * 1.2) * 0.007 + audio * 0.055;
  var desired = goal.position.xyz * breathing;
  let turbulence = flow(desired, phase, t * 0.46);
  desired += turbulence * (0.006 + energy * 0.022 + audio * 0.022);
  let scattered = uniforms.motion.x;
  desired += vec3<f32>(sin(phase * 9.1), cos(phase * 13.4), sin(phase * 5.7 + 1.8)) * scattered * (1.2 + energy);
  let spring = mix(15.0, 5.0, scattered * 0.75);
  var acceleration = (desired - part.position.xyz) * spring;
  acceleration += flow(part.position.xyz, phase, t * 0.65) * energy * 0.22;
  let fromPointer = part.position.xyz - uniforms.pointer.xyz;
  let pointerDistance = dot(fromPointer, fromPointer);
  acceleration += fromPointer * (uniforms.pointer.w * 5.0 * exp(-pointerDistance * 1.3));
  let radius = max(length(part.position.xyz), 0.01);
  acceleration += (part.position.xyz / radius + turbulence * 0.13) * uniforms.motion.y * 13.0;
  part.velocity = vec4<f32>((part.velocity.xyz + acceleration * dt) * exp(-4.6 * dt), 0.0);
  part.position = vec4<f32>(part.position.xyz + part.velocity.xyz * dt, mix(part.position.w, goal.position.w, min(dt * 5.0, 1.0)));
  part.color = vec4<f32>(mix(part.color.rgb, goal.color.rgb, min(dt * 3.0, 1.0)), goal.color.w);
  particles[index] = part;
}
`;

const GPU_RENDER = /* wgsl */ `
struct Particle { position: vec4<f32>, velocity: vec4<f32>, color: vec4<f32> }
struct Uniforms { matrix: mat4x4<f32>, timing: vec4<f32>, motion: vec4<f32>, pointer: vec4<f32>, display: vec4<f32>, detail: vec4<f32> }
@group(0) @binding(0) var<storage, read> particles: array<Particle>;
@group(0) @binding(1) var<uniform> uniforms: Uniforms;
struct VertexOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) color: vec3<f32>,
  @location(2) brightness: f32,
}
fn hueShift(color: vec3<f32>, angle: f32) -> vec3<f32> {
  let axis = vec3<f32>(0.577350269);
  let c = cos(angle);
  return max(vec3<f32>(0.0), color * c + cross(axis, color) * sin(angle) + axis * dot(axis, color) * (1.0 - c));
}
@vertex
fn vertexMain(@builtin(vertex_index) vertexId: u32, @builtin(instance_index) particleId: u32) -> VertexOutput {
  let corners = array<vec2<f32>, 6>(vec2<f32>(-1., -1.), vec2<f32>(1., -1.), vec2<f32>(-1., 1.), vec2<f32>(-1., 1.), vec2<f32>(1., -1.), vec2<f32>(1., 1.));
  let part = particles[particleId];
  let corner = corners[vertexId];
  var clip = uniforms.matrix * vec4<f32>(part.position.xyz, 1.0);
  let depthScale = clamp(7.6 / max(clip.w, 0.1), 0.55, 2.2);
  let scale = clamp(part.position.w, 0.35, 2.4);
  let radius = (3.1 + uniforms.display.z * 2.0) * scale * depthScale * uniforms.detail.z;
  clip.x += corner.x * radius * 2.0 / uniforms.display.x * clip.w;
  clip.y += corner.y * radius * 2.0 / uniforms.display.y * clip.w;
  var out: VertexOutput;
  out.position = clip;
  out.uv = corner;
  out.color = hueShift(part.color.rgb, uniforms.display.w * 6.2831853);
  out.brightness = (0.84 + 0.16 * sin(part.color.w * 38.0 + uniforms.timing.x * 1.3)) * uniforms.detail.y;
  return out;
}
@fragment
fn fragmentMain(input: VertexOutput) -> @location(0) vec4<f32> {
  let distanceSquared = dot(input.uv, input.uv);
  if (distanceSquared > 1.0) { discard; }
  let halo = exp(-distanceSquared * 5.0) * 0.21;
  let core = exp(-distanceSquared * 38.0) * 0.67;
  let alpha = (halo + core) * input.brightness;
  let color = input.color * (1.02 + core * 0.55);
  return vec4<f32>(color, alpha);
}
`;

const GL_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec4 positionScale;
layout(location=1) in vec4 colorPhase;
uniform mat4 matrix;
uniform vec4 display;
uniform float time;
out vec3 color;
out float brightness;
void main(){
  gl_Position = matrix * vec4(positionScale.xyz,1.0);
  float depthScale=clamp(7.6/max(gl_Position.w,0.1),.55,2.2);
  gl_PointSize=(6.2+display.x*4.0)*clamp(positionScale.w,.35,2.4)*depthScale*display.z;
  vec3 axis=vec3(.577350269); float angle=display.y*6.2831853;
  color=max(vec3(0.),colorPhase.rgb*cos(angle)+cross(axis,colorPhase.rgb)*sin(angle)+axis*dot(axis,colorPhase.rgb)*(1.-cos(angle)));
  brightness=(.84+.16*sin(colorPhase.w*38.+time*1.3))*display.w;
}`;
const GL_FRAGMENT = `#version 300 es
precision highp float;
in vec3 color;
in float brightness;
out vec4 result;
void main(){
  vec2 uv=gl_PointCoord*2.-1.; float d=dot(uv,uv);
  if(d>1.) discard;
  float halo=exp(-d*5.)*.21; float core=exp(-d*38.)*.67;
  result=vec4(color*(1.02+core*.55),(halo+core)*brightness);
}`;

function multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return out;
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function validateData(data) {
  if (!(data instanceof Float32Array) || !data.length || data.length % 8) throw new TypeError('Particle data must be a nonempty Float32Array with eight values per point.');
  if (data.length / 8 > 1048576) throw new RangeError('A maximum of 1,048,576 particles is supported.');
  for (let i = 0; i < data.length; i++) if (!Number.isFinite(data[i])) throw new TypeError('Particle targets must contain finite values.');
}

export class ParticleEngine {
  constructor(canvas, callbacks = {}) {
    this.originalCanvas = canvas;
    this.canvas = canvas;
    this.onStatus = callbacks.onStatus || (() => {});
    this.onError = callbacks.onError || (() => {});
    this.onStats = callbacks.onStats || (() => {});
    this.options = {...DEFAULTS};
    this.audio = 0;
    this.smoothedAudio = 0;
    this.burstAmount = 0;
    this.yaw = 0;
    this.pitch = .015;
    this.distance = 7.8;
    this.time = 0;
    this.lastTime = 0;
    this.statsTime = 0;
    this.frames = 0;
    this.pointer = {x: 0, y: 0, active: false, dragging: false, lastX: 0, lastY: 0};
    this.uniforms = new Float32Array(36);
    this.cleanups = [];
    this.disposed = false;
    this.running = false;
    this.tick = this.tick.bind(this);
  }

  async init(data) {
    validateData(data);
    this.targetData = data;
    this.count = data.length / 8;
    let reason = '';
    try {
      if (!navigator.gpu) throw new Error('WebGPU is unavailable in this browser.');
      await this.initGPU(data);
      if (this.disposed) return this;
      this.backend = 'WebGPU compute';
      this.onStatus({backend: this.backend, count: this.count, fallback: false});
    } catch (error) {
      if (this.disposed) return this;
      reason = error?.message || 'WebGPU could not start.';
      this.destroyGPU();
      this.initCompatibility(data, reason);
    }
    if (this.disposed) return this;
    this.bindInput();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.originalCanvas);
    this.resize();
    this.running = true;
    this.frame = requestAnimationFrame(this.tick);
    return this;
  }

  async initGPU(data) {
    this.adapter = await navigator.gpu.requestAdapter({powerPreference: 'high-performance'});
    if (!this.adapter) throw new Error('No WebGPU adapter is available.');
    this.device = await this.adapter.requestDevice();
    if (this.disposed) { this.device.destroy(); return; }
    const device = this.device;
    this.gpuContext = this.canvas.getContext('webgpu');
    if (!this.gpuContext) throw new Error('WebGPU could not create a canvas context.');
    this.format = navigator.gpu.getPreferredCanvasFormat();
    this.gpuContext.configure({device, format: this.format, alphaMode: 'premultiplied'});
    const initial = new Float32Array(this.count * 12);
    for (let i = 0; i < this.count; i++) {
      const a = i * 8, b = i * 12;
      initial.set(data.subarray(a, a + 4), b);
      initial[b] += Math.sin(i * 2.39) * .025;
      initial[b + 1] += Math.cos(i * 1.92) * .025;
      initial.set(data.subarray(a + 4, a + 8), b + 8);
    }
    const makeBuffer = (label, typed, usage) => {
      const buffer = device.createBuffer({label, size: typed.byteLength, usage: usage | GPUBufferUsage.COPY_DST});
      device.queue.writeBuffer(buffer, 0, typed);
      return buffer;
    };
    this.particleBuffer = makeBuffer('Pensieve particle position, velocity and color', initial, GPUBufferUsage.STORAGE);
    this.targetBuffer = makeBuffer('Pensieve morph target', data, GPUBufferUsage.STORAGE);
    this.uniformBuffer = device.createBuffer({label: 'Pensieve frame uniforms', size: 144, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST});
    const computeModule = device.createShaderModule({label: 'Pensieve spring and curl compute shader', code: GPU_SHADER});
    const renderModule = device.createShaderModule({label: 'Pensieve glowing particle renderer', code: GPU_RENDER});
    for (const module of [computeModule, renderModule]) {
      const info = await module.getCompilationInfo();
      const errors = info.messages.filter(m => m.type === 'error');
      if (errors.length) throw new Error(errors.map(m => `${m.lineNum}:${m.linePos} ${m.message}`).join('\n'));
    }
    this.computePipeline = await device.createComputePipelineAsync({label: 'Pensieve compute pipeline', layout: 'auto', compute: {module: computeModule, entryPoint: 'simulate'}});
    this.renderPipeline = await device.createRenderPipelineAsync({
      label: 'Pensieve additive billboard pipeline', layout: 'auto',
      vertex: {module: renderModule, entryPoint: 'vertexMain'},
      fragment: {module: renderModule, entryPoint: 'fragmentMain', targets: [{format: this.format, blend: {color: {srcFactor: 'src-alpha', dstFactor: 'one', operation: 'add'}, alpha: {srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add'}}}]},
      primitive: {topology: 'triangle-list', cullMode: 'none'},
    });
    this.computeGroup = device.createBindGroup({layout: this.computePipeline.getBindGroupLayout(0), entries: [{binding: 0, resource: {buffer: this.particleBuffer}}, {binding: 1, resource: {buffer: this.targetBuffer}}, {binding: 2, resource: {buffer: this.uniformBuffer}}]});
    this.renderGroup = device.createBindGroup({layout: this.renderPipeline.getBindGroupLayout(0), entries: [{binding: 0, resource: {buffer: this.particleBuffer}}, {binding: 1, resource: {buffer: this.uniformBuffer}}]});
    this.mode = 'gpu';
    device.lost.then(info => {
      if (this.disposed || this.device !== device || info.reason === 'destroyed') return;
      this.switchToCompatibility(`The WebGPU device was lost: ${info.message || info.reason}.`);
    });
    device.addEventListener('uncapturederror', event => {
      event.preventDefault();
      if (this.disposed || this.device !== device || this.gpuErrorSeen) return;
      this.gpuErrorSeen = true;
      this.onError(new Error(event.error.message));
      this.switchToCompatibility('WebGPU reported a rendering error.');
    });
  }

  initCompatibility(data, reason) {
    this.compatibilityCanvas = this.originalCanvas.cloneNode(false);
    this.compatibilityCanvas.removeAttribute('id');
    this.compatibilityCanvas.setAttribute('aria-hidden', 'true');
    this.compatibilityCanvas.style.position = 'absolute';
    this.compatibilityCanvas.style.inset = '0';
    this.compatibilityCanvas.style.width = '100%';
    this.compatibilityCanvas.style.height = '100%';
    this.previousVisibility = this.originalCanvas.style.visibility;
    this.originalCanvas.style.visibility = 'hidden';
    this.originalCanvas.insertAdjacentElement('afterend', this.compatibilityCanvas);
    this.canvas = this.compatibilityCanvas;
    try {
      this.gl = this.canvas.getContext('webgl2', {alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance'});
      if (!this.gl) throw new Error('WebGL 2 is unavailable.');
      this.initGL();
      this.mode = 'gl';
      this.backend = 'WebGL 2 compatibility';
      this.count = Math.min(data.length / 8, 12000);
    } catch (error) {
      // A context cannot change API type; use a fresh element after a GL failure.
      if (this.gl) {
        const fresh = this.canvas.cloneNode(false);
        this.canvas.replaceWith(fresh);
        this.canvas = fresh;
        this.compatibilityCanvas = fresh;
        this.gl = null;
      }
      this.ctx = this.canvas.getContext('2d', {alpha: true});
      if (!this.ctx) throw new Error('Neither WebGPU, WebGL 2 nor Canvas 2D is available.');
      this.mode = '2d';
      this.backend = 'Canvas 2D compatibility';
      this.count = Math.min(data.length / 8, 3500);
    }
    this.cpuData = new Float32Array(this.count * 8);
    this.cpuVelocity = new Float32Array(this.count * 3);
    this.sampleTargets(data);
    this.cpuData.set(this.cpuTarget);
    this.onStatus({backend: this.backend, count: this.count, fallback: true, reason});
  }

  initGL() {
    const gl = this.gl;
    const shader = (type, text) => {
      const result = gl.createShader(type);
      gl.shaderSource(result, text);
      gl.compileShader(result);
      if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) { const error = gl.getShaderInfoLog(result); gl.deleteShader(result); throw new Error(error); }
      return result;
    };
    const vertex = shader(gl.VERTEX_SHADER, GL_VERTEX), fragment = shader(gl.FRAGMENT_SHADER, GL_FRAGMENT);
    this.glProgram = gl.createProgram();
    gl.attachShader(this.glProgram, vertex); gl.attachShader(this.glProgram, fragment); gl.linkProgram(this.glProgram);
    gl.deleteShader(vertex); gl.deleteShader(fragment);
    if (!gl.getProgramParameter(this.glProgram, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.glProgram));
    this.glBuffer = gl.createBuffer();
    this.glVAO = gl.createVertexArray(); gl.bindVertexArray(this.glVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glBuffer);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
    this.glLocations = Object.fromEntries(['matrix', 'display', 'time'].map(name => [name, gl.getUniformLocation(this.glProgram, name)]));
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
  }

  switchToCompatibility(reason) {
    if (this.disposed || this.mode !== 'gpu') return;
    this.removeInput();
    this.destroyGPU();
    try {
      this.initCompatibility(this.targetData, reason);
      this.bindInput();
      this.resize();
    } catch (error) {
      this.running = false;
      this.onError(error);
    }
  }

  sampleTargets(data) {
    this.cpuTarget = new Float32Array(this.count * 8);
    const total = data.length / 8;
    for (let i = 0; i < this.count; i++) {
      const index = Math.floor(i * total / this.count) * 8;
      this.cpuTarget.set(data.subarray(index, index + 8), i * 8);
    }
  }

  setTarget(data) {
    validateData(data);
    if (this.targetData && data.length !== this.targetData.length) throw new RangeError('Morph targets must use the same particle count.');
    this.targetData = data;
    if (this.mode === 'gpu') this.device.queue.writeBuffer(this.targetBuffer, 0, data);
    else if (this.cpuData) this.sampleTargets(data);
  }

  setOptions(options = {}) {
    for (const key of ['energy', 'glow', 'hue', 'speed']) {
      if (Number.isFinite(options[key])) this.options[key] = options[key];
    }
    this.options.energy = clamp(this.options.energy, 0, 1);
    this.options.glow = clamp(this.options.glow, .1, 3);
    this.options.speed = clamp(this.options.speed, 0, 3);
    for (const key of ['autoRotate', 'freeze', 'scatter', 'reducedMotion']) if (typeof options[key] === 'boolean') this.options[key] = options[key];
    if (typeof options.scene === 'string') this.options.scene = options.scene;
  }

  setAudioLevel(value) { if (Number.isFinite(value)) this.audio = clamp(value, 0, 1); }
  burst() { if (!this.options.reducedMotion) this.burstAmount = 1; }
  resetCamera() { this.yaw = 0; this.pitch = .015; this.distance = 7.8; }

  bindInput() {
    const canvas = this.canvas;
    canvas.style.touchAction = 'none';
    const listen = (type, fn, options) => { canvas.addEventListener(type, fn, options); this.cleanups.push(() => canvas.removeEventListener(type, fn, options)); };
    const position = event => {
      const rect = canvas.getBoundingClientRect();
      this.pointer.x = (event.clientX - rect.left) / Math.max(rect.width, 1) * 2 - 1;
      this.pointer.y = 1 - (event.clientY - rect.top) / Math.max(rect.height, 1) * 2;
    };
    listen('pointerdown', event => {
      if (event.button !== 0) return;
      position(event);
      this.pointer.dragging = true; this.pointer.active = false;
      this.pointer.lastX = event.clientX; this.pointer.lastY = event.clientY;
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
    });
    listen('pointermove', event => {
      position(event);
      if (this.pointer.dragging) {
        this.yaw += (event.clientX - this.pointer.lastX) * .006;
        this.pitch = clamp(this.pitch + (event.clientY - this.pointer.lastY) * .005, -1.05, 1.05);
        this.pointer.lastX = event.clientX; this.pointer.lastY = event.clientY;
      } else this.pointer.active = event.pointerType !== 'touch';
    });
    const endDrag = event => {
      this.pointer.dragging = false; this.pointer.active = false;
      canvas.style.cursor = 'grab';
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    };
    listen('pointerup', endDrag); listen('pointercancel', endDrag);
    listen('pointerleave', () => { this.pointer.active = false; });
    listen('wheel', event => { event.preventDefault(); this.distance = clamp(this.distance * Math.exp(event.deltaY * .0008), 4.5, 14); }, {passive: false});
    listen('dblclick', () => this.burst());
    canvas.style.cursor = 'grab';
  }

  removeInput() { for (const cleanup of this.cleanups.splice(0)) cleanup(); }

  resize() {
    if (this.disposed) return;
    const rect = this.originalCanvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const maxTexture = this.device?.limits.maxTextureDimension2D || 8192;
    const w = clamp(Math.round(rect.width * this.dpr), 1, maxTexture);
    const h = clamp(Math.round(rect.height * this.dpr), 1, maxTexture);
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.width = w; this.height = h;
    if (this.gl) this.gl.viewport(0, 0, w, h);
  }

  camera() {
    const aspect = this.width / Math.max(this.height, 1);
    const slowOrbit = this.options.autoRotate && !this.options.reducedMotion ? (this.options.scene === 'presence' ? Math.sin(this.time * .13) * .13 : Math.sin(this.time * .08) * .30) : 0;
    const yaw = this.yaw + slowOrbit, pitch = this.pitch;
    const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
    const z = [sy * cp, sp, cy * cp], x = [cy, 0, -sy], y = [-sy * sp, cp, -cy * sp];
    const fit = aspect < .85 ? .85 / Math.max(aspect, .2) : 1;
    const distance = this.distance * Math.min(fit, 1.8);
    const view = new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, 0, 0, -distance, 1]);
    const near = .1, far = 70, f = 1 / Math.tan(43 * Math.PI / 360);
    const projection = new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, far / (near - far), -1, 0, 0, far * near / (near - far), 0]);
    const halfHeight = distance / f, px = this.pointer.x * halfHeight * aspect, py = this.pointer.y * halfHeight;
    this.pointerWorld = [x[0] * px + y[0] * py, x[1] * px + y[1] * py, x[2] * px + y[2] * py];
    return multiply(projection, view);
  }

  tick(now) {
    if (this.disposed || !this.running) return;
    this.frame = requestAnimationFrame(this.tick);
    if (document.hidden || !this.width || !this.height) { this.lastTime = now; return; }
    const frameDt = this.lastTime ? clamp((now - this.lastTime) / 1000, 0, .035) : 1 / 60;
    this.lastTime = now;
    const dt = this.options.freeze ? 0 : frameDt * this.options.speed * (this.options.reducedMotion ? .32 : 1);
    this.time += dt;
    this.smoothedAudio += (this.audio - this.smoothedAudio) * Math.min(frameDt * 12, 1);
    this.burstAmount *= Math.exp(-dt * 4.4);
    const matrix = this.camera();
    try {
      if (this.mode === 'gpu') this.renderGPU(matrix, dt);
      else { this.simulateCPU(dt); if (this.mode === 'gl') this.renderGL(matrix); else this.render2D(matrix); }
    } catch (error) {
      if (this.mode === 'gpu') this.switchToCompatibility(error.message || 'WebGPU rendering failed.');
      else { this.onError(error); this.running = false; }
    }
    this.frames++;
    if (now - this.statsTime > 700) {
      if (this.statsTime) this.onStats({fps: Math.round(this.frames * 1000 / (now - this.statsTime)), count: this.count, backend: this.backend});
      this.frames = 0; this.statsTime = now;
    }
  }

  renderGPU(matrix, dt) {
    const o = this.options, u = this.uniforms;
    u.set(matrix, 0);
    u.set([this.time, dt, o.reducedMotion ? o.energy * .3 : o.energy, this.smoothedAudio], 16);
    u.set([o.scatter ? 1 : 0, this.burstAmount, 0, 0], 20);
    u.set([...this.pointerWorld, this.pointer.active && !o.reducedMotion ? 1 : 0], 24);
    u.set([this.width, this.height, o.glow, o.hue], 28);
    // Keep total luminous energy stable as density changes; sqrt attenuation
    // made the high-detail sculptures lose their color to additive clipping.
    u.set([this.count, Math.min(1.15, 30000 / this.count), this.dpr, 0], 32);
    this.device.queue.writeBuffer(this.uniformBuffer, 0, u);
    const encoder = this.device.createCommandEncoder();
    const compute = encoder.beginComputePass();
    compute.setPipeline(this.computePipeline); compute.setBindGroup(0, this.computeGroup); compute.dispatchWorkgroups(Math.ceil(this.count / 128)); compute.end();
    const render = encoder.beginRenderPass({colorAttachments: [{view: this.gpuContext.getCurrentTexture().createView(), clearValue: {r: 0, g: 0, b: 0, a: 0}, loadOp: 'clear', storeOp: 'store'}]});
    render.setPipeline(this.renderPipeline); render.setBindGroup(0, this.renderGroup); render.draw(6, this.count); render.end();
    this.device.queue.submit([encoder.finish()]);
  }

  simulateCPU(dt) {
    if (!dt) return;
    const data = this.cpuData, target = this.cpuTarget, vel = this.cpuVelocity, o = this.options;
    const t = this.time, energy = o.reducedMotion ? o.energy * .3 : o.energy;
    const breathing = 1 + Math.sin(t * 1.2) * .007 + this.smoothedAudio * .055;
    const damping = Math.exp(-4.6 * dt), blend = Math.min(dt * 3, 1);
    const scattered = o.scatter ? 1 : 0, spring = 15 - 7.5 * scattered;
    const pointerActive = this.pointer.active && !o.reducedMotion;
    for (let i = 0; i < this.count; i++) {
      const b = i * 8, v = i * 3, phase = target[b + 7] * TAU;
      const x = data[b], y = data[b + 1], z = data[b + 2];
      const fx = Math.cos(y * 1.4 + t * .46 + phase) - Math.sin(z * 1.3 - t * .322);
      const fy = Math.cos(z * 1.3 + t * .368 + phase) - Math.sin(x * 1.5 + t * .46);
      const fz = Math.cos(x * 1.5 - t * .276 + phase) - Math.sin(y * 1.4 + t * .368);
      const dx = x - this.pointerWorld[0], dy = y - this.pointerWorld[1], dz = z - this.pointerWorld[2];
      const pointerStrength = pointerActive ? 5 * Math.exp(-(dx * dx + dy * dy + dz * dz) * 1.3) : 0;
      const radial = this.burstAmount * 13 / Math.max(.01, Math.hypot(x, y, z));
      // Keep compatibility simulation allocation-free inside the particle loop.
      const jitter = .006 + energy * .022 + this.smoothedAudio * .022;
      const spread = scattered * (1.2 + energy);
      const ax = (target[b] * breathing + fx * jitter + Math.sin(phase * 9.1) * spread - x) * spring + fx * energy * .22 + dx * pointerStrength + x * radial;
      const ay = (target[b + 1] * breathing + fy * jitter + Math.cos(phase * 13.4) * spread - y) * spring + fy * energy * .22 + dy * pointerStrength + y * radial;
      const az = (target[b + 2] * breathing + fz * jitter + Math.sin(phase * 5.7 + 1.8) * spread - z) * spring + fz * energy * .22 + dz * pointerStrength + z * radial;
      vel[v] = (vel[v] + ax * dt) * damping;
      vel[v + 1] = (vel[v + 1] + ay * dt) * damping;
      vel[v + 2] = (vel[v + 2] + az * dt) * damping;
      data[b] += vel[v] * dt; data[b + 1] += vel[v + 1] * dt; data[b + 2] += vel[v + 2] * dt;
      data[b + 4] += (target[b + 4] - data[b + 4]) * blend;
      data[b + 5] += (target[b + 5] - data[b + 5]) * blend;
      data[b + 6] += (target[b + 6] - data[b + 6]) * blend;
      data[b + 3] += (target[b + 3] - data[b + 3]) * Math.min(dt * 5, 1);
      data[b + 7] = target[b + 7];
    }
  }

  renderGL(matrix) {
    const gl = this.gl;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.glProgram); gl.bindVertexArray(this.glVAO); gl.bindBuffer(gl.ARRAY_BUFFER, this.glBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.cpuData, gl.DYNAMIC_DRAW);
    gl.uniformMatrix4fv(this.glLocations.matrix, false, matrix);
    gl.uniform4f(this.glLocations.display, this.options.glow, this.options.hue, this.dpr, 1.45);
    gl.uniform1f(this.glLocations.time, this.time);
    gl.drawArrays(gl.POINTS, 0, this.count);
  }

  render2D(m) {
    const ctx = this.ctx, w = this.width, h = this.height, data = this.cpuData;
    ctx.clearRect(0, 0, w, h); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.count; i++) {
      const b = i * 8, x = data[b], y = data[b + 1], z = data[b + 2];
      const depth = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (depth < .2) continue;
      const px = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / depth * .5 + .5) * w;
      const py = (.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / depth * .5) * h;
      const radius = Math.max(.7, data[b + 3] * this.dpr * 1.2 * 7.6 / depth);
      const rgb = `${Math.round(data[b + 4] * 255)},${Math.round(data[b + 5] * 255)},${Math.round(data[b + 6] * 255)}`;
      ctx.fillStyle = `rgba(${rgb},.12)`; ctx.beginPath(); ctx.arc(px, py, radius * (2.2 + this.options.glow), 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(${rgb},.85)`; ctx.fillRect(px - radius / 2, py - radius / 2, radius, radius);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  destroyGPU() {
    this.particleBuffer?.destroy(); this.targetBuffer?.destroy(); this.uniformBuffer?.destroy();
    this.gpuContext?.unconfigure();
    this.device?.destroy();
    this.device = null;
  }

  dispose() {
    this.disposed = true; this.running = false;
    cancelAnimationFrame(this.frame); this.removeInput(); this.resizeObserver?.disconnect();
    this.destroyGPU();
    if (this.gl) { this.gl.deleteBuffer(this.glBuffer); this.gl.deleteVertexArray(this.glVAO); this.gl.deleteProgram(this.glProgram); }
    if (this.compatibilityCanvas) { this.compatibilityCanvas.remove(); this.originalCanvas.style.visibility = this.previousVisibility || ''; }
  }
}
