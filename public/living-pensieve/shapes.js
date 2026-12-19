/**
 * Living Pensieve — deterministic particle sculptures.
 * Every record is [x, y, z, pointScale, red, green, blue, phase].
 * The subject faces +Z. Colours are display-space RGB, all in [0, 1].
 * No asset downloads or runtime dependencies are needed.
 */

export const SCENES = Object.freeze([
  { id: 'presence', label: 'Presence', title: 'Someone to remember with', subtitle: 'A character made of light', color: '#be9cff', prompt: 'Come back to your human form.', rotation: 0.08 },
  { id: 'forest', label: 'Memory grove', title: 'Let a memory take root', subtitle: 'A quiet, luminous forest', color: '#79efbd', prompt: 'Take me to a quiet forest.', rotation: 0.10 },
  { id: 'galaxy', label: 'Inner cosmos', title: 'An entire world within', subtitle: 'A spiral galaxy of possibilities', color: '#c298ff', prompt: 'Become a spiral galaxy.', rotation: 0.18 },
  { id: 'ocean', label: 'Ocean', title: 'Everything comes in waves', subtitle: 'An ocean beneath a particle moon', color: '#76dcff', prompt: 'Show me an ocean under the moon.', rotation: 0.05 },
  { id: 'phoenix', label: 'Phoenix', title: 'A new shape for your story', subtitle: 'A living character, ready to take flight', color: '#ffba77', prompt: 'Transform into a radiant phoenix.', rotation: 0.08 },
  { id: 'constellation', label: 'Memory map', title: 'See how it all connects', subtitle: 'People, places, feelings, and possibilities', color: '#e6a4ff', prompt: 'Turn this memory into a diagram.', rotation: 0.02 },
]);

export const DIAGRAM_NODES = Object.freeze([
  { label: 'This memory', position: [0, 0.12, 0.12], radius: 0.27, color: '#f0cdff' },
  { label: 'People', position: [-1.52, 0.66, -0.06], radius: 0.19, color: '#94d5ff' },
  { label: 'Places', position: [1.52, 0.66, -0.06], radius: 0.19, color: '#93f0cc' },
  { label: 'Feeling', position: [-1.0, -1.30, 0.02], radius: 0.20, color: '#ff99ca' },
  { label: 'Details', position: [1.0, -1.30, 0.02], radius: 0.17, color: '#ffd58d' },
  { label: 'Before', position: [-0.95, 1.83, -0.24], radius: 0.16, color: '#b5a0ff' },
  { label: 'Possibility', position: [0.95, 1.83, -0.24], radius: 0.19, color: '#99dfff' },
]);

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const gaussian = (x, center, width) => Math.exp(-(((x - center) / width) ** 2));

function randomGenerator(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hueColor(h, saturation = 0.76, value = 1) {
  h = ((h % 1) + 1) % 1;
  const k = n => (n + h * 6) % 6;
  const c = n => value * (1 - saturation * Math.max(0, Math.min(k(n), 4 - k(n), 1)));
  return [c(5), c(3), c(1)];
}

function mixColor(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function hexColor(value) {
  const n = Number.parseInt(value.slice(1), 16);
  return [(n >>> 16) / 255, ((n >>> 8) & 255) / 255, (n & 255) / 255];
}

function sphere(random) {
  const z = 2 * random() - 1;
  const a = TAU * random();
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(a), z, r * Math.sin(a)];
}

function normal(random) {
  // Six uniforms form a cheap smooth bell distribution with finite tails.
  return (random() + random() + random() + random() + random() + random() - 3) * 1.414;
}

function faceSurface(x, y) {
  const v = (y - 0.83) / 1.28;
  const jaw = 1 - 0.22 * clamp((-v - 0.15) / 0.8);
  const z = 0.70 * Math.sqrt(Math.max(0.008, 1 - (x / (0.91 * jaw)) ** 2 - v * v));
  const bridge = 0.18 * gaussian(x, 0, 0.105) * gaussian(y, 0.78, 0.40);
  const tip = 0.27 * gaussian(x, 0, 0.15) * gaussian(y, 0.39, 0.16);
  const socket = 0.12 * gaussian(Math.abs(x), 0.31, 0.17) * gaussian(y, 0.96, 0.095);
  const cheek = 0.085 * gaussian(Math.abs(x), 0.48, 0.19) * gaussian(y, 0.48, 0.23);
  const chin = 0.06 * gaussian(x, 0, 0.28) * gaussian(y, -0.22, 0.16);
  return z + bridge + tip - socket + cheek + chin;
}

function presence(r, i) {
  let x, y, z, scale = 0.82, special = null;
  const part = r();
  if (part < 0.49) {
    const v = 2 * r() - 1;
    const theta = (r() - 0.5) * (r() < 0.79 ? Math.PI * 1.05 : TAU);
    const latitude = Math.sqrt(1 - v * v);
    const jaw = 1 - 0.22 * clamp((-v - 0.15) / 0.8);
    x = 0.91 * jaw * latitude * Math.sin(theta);
    y = 0.83 + 1.28 * v;
    z = 0.70 * latitude * Math.cos(theta);
    if (Math.cos(theta) > 0) {
      const front = Math.cos(theta) ** 4;
      z += (faceSurface(x, y) - 0.70 * Math.sqrt(Math.max(0.008, 1 - (x / (0.91 * jaw)) ** 2 - v * v))) * front;
      const socket = gaussian(Math.abs(x), 0.31, 0.15) * gaussian(y, 0.96, 0.065);
      scale *= 1 - socket * 0.72;
    }
    // Subtle latitude ribbons give the face a flowing, woven structure.
    const ribbon = Math.sin(y * 34 + Math.atan2(x, z) * 4);
    scale *= ribbon > 0.70 ? 1.34 : 0.83;
  } else if (part < 0.665) {
    const v = r();
    y = -0.80 - v * 1.35;
    const width = v < 0.36 ? lerp(0.34, 1.78, Math.sin(v / 0.36 * Math.PI * 0.5)) : lerp(1.78, 1.47, (v - 0.36) / 0.64);
    const a = (r() - 0.5) * TAU;
    x = width * Math.sin(a);
    z = (0.32 + v * 0.12) * Math.cos(a) - 0.12;
    y += 0.11 * Math.cos(a) * Math.sin(v * Math.PI);
    scale = 0.82;
    // The clavicles are indicated with a soft highlight, not a solid shell.
    if (Math.abs(y + 1.12 + Math.abs(x) * 0.12) < 0.035 && z > 0) scale = 1.35;
  } else if (part < 0.725) {
    const a = TAU * r();
    y = -0.87 + r() * 0.56;
    x = (0.28 + 0.06 * r()) * Math.sin(a);
    z = 0.30 * Math.cos(a) - 0.035;
    scale = 0.9;
  } else if (part < 0.80) {
    const side = r() < 0.5 ? -1 : 1;
    const a = r() * TAU;
    if (r() < 0.44) {
      const radius = Math.sqrt(r()) * 0.043;
      x = side * 0.31 + radius * Math.cos(a);
      y = 0.96 + radius * Math.sin(a);
      z = 0.665 + 0.02 * (1 - radius / 0.043);
      special = [0.74, 0.95, 1.0];
      scale = 1.15;
    } else {
      x = side * 0.31 + 0.176 * Math.cos(a);
      y = 0.96 + 0.066 * Math.sin(a) * (0.82 + 0.18 * Math.abs(Math.sin(a)));
      z = faceSurface(x, y) + 0.035;
      special = mixColor([0.46, 0.76, 1.0], [0.96, 0.79, 1.0], (Math.sin(a) + 1) * 0.5);
      scale = 1.0;
    }
  } else if (part < 0.842) {
    const u = r() * 2 - 1;
    x = u * 0.25;
    const curve = Math.sqrt(Math.max(0, 1 - u * u));
    const upper = r() < 0.5;
    y = upper ? 0.095 + 0.035 * curve - 0.020 * gaussian(u, 0, 0.23) : 0.095 - 0.047 * curve;
    z = faceSurface(x, y) + 0.048 * curve;
    special = hueColor(0.84 + u * 0.08, 0.54);
    scale = 1.04;
  } else if (part < 0.89) {
    if (r() < 0.70) {
      const u = r();
      const side = r() < 0.5 ? -1 : 1;
      y = lerp(1.18, 0.34, u);
      x = side * (0.035 + 0.095 * u * u) + normal(r) * 0.008;
      z = faceSurface(x, y) + 0.016;
    } else {
      const side = r() < 0.5 ? -1 : 1;
      const a = r() * Math.PI;
      x = side * (0.085 + Math.cos(a) * 0.055);
      y = 0.325 + Math.sin(a) * 0.025;
      z = faceSurface(x, y) + 0.008;
    }
    scale = 0.94;
  } else if (part < 0.93) {
    const side = r() < 0.5 ? -1 : 1;
    const u = r() * 2 - 1;
    x = side * 0.31 + u * 0.205;
    y = 1.14 + 0.065 * Math.sqrt(Math.max(0, 1 - u * u)) - side * u * 0.015;
    z = faceSurface(x, y) + 0.018;
    scale = 1.08;
  } else {
    // Luminous meridians, ears, and a sparse halo keep the sculpture three-dimensional.
    const strand = i % 17;
    if (strand < 4) {
      const side = strand % 2 ? 1 : -1;
      const a = r() * TAU;
      x = side * (0.86 + 0.11 * Math.cos(a));
      y = 0.64 + 0.23 * Math.sin(a);
      z = -0.04 + 0.09 * Math.cos(a);
    } else {
      const a = lerp(-1.35, 1.35, r());
      const meridian = (strand - 4) / 13 * TAU;
      x = 0.94 * Math.cos(a) * Math.sin(meridian);
      y = 0.83 + 1.32 * Math.sin(a);
      z = 0.73 * Math.cos(a) * Math.cos(meridian);
      const jitter = r() < 0.18 ? 0.055 : 0.007;
      x += normal(r) * jitter; y += normal(r) * jitter; z += normal(r) * jitter;
    }
    scale = 0.95;
  }
  const color = special || hueColor(0.62 + x * 0.24 + y * 0.18 + z * 0.065, 0.76, 0.85 + r() * 0.15);
  return [x, y, z, scale, ...color, r() * TAU];
}

const TREES = [
  [-1.63, -1.72, 0.35, 3.72, 0.71], [1.65, -1.72, 0.17, 3.65, 0.72],
  [-0.74, -1.77, -0.76, 3.65, 0.62], [0.63, -1.76, -0.91, 3.83, 0.67],
  [-2.11, -1.73, -0.83, 3.13, 0.53], [2.15, -1.75, -0.85, 3.06, 0.56],
  [-0.02, -1.79, -1.24, 3.27, 0.51], [-1.35, -1.80, -1.28, 2.82, 0.49],
  [1.37, -1.78, -1.23, 2.88, 0.49],
];

function forest(r, i) {
  let x, y, z, scale = 0.85, color;
  const part = r();
  if (part < 0.82) {
    const tree = TREES[Math.floor(r() * TREES.length)];
    const [tx, base, tz, height, width] = tree;
    const u = r();
    const a = r() * TAU;
    if (part < 0.15) {
      const radius = (0.042 - 0.025 * u) * (0.75 + r() * 0.25);
      x = tx + Math.cos(a) * radius + 0.026 * Math.sin(u * 5 + tx);
      y = base + height * u;
      z = tz + Math.sin(a) * radius;
      color = mixColor([1, 0.63, 0.30], [0.61, 0.93, 0.81], u);
      scale = 1.05;
    } else {
      const tier = Math.floor(r() * 15);
      const h = 0.23 + tier / 15 * 0.74;
      const branchAngle = Math.floor(r() * 9) / 9 * TAU + tier * 1.9 + tx;
      const reach = width * (1 - h) ** 0.72;
      const t = r() ** 0.65;
      const needle = part < 0.31 ? 0 : normal(r) * 0.065 * (1 - t * 0.6);
      x = tx + Math.cos(branchAngle) * reach * t + Math.cos(a) * needle;
      y = base + height * h + reach * t * 0.27 + Math.sin(a) * needle;
      z = tz + Math.sin(branchAngle) * reach * t + Math.sin(a + 1) * needle;
      color = hueColor(0.36 + h * 0.19 + Math.sin(tx) * 0.035 + r() * 0.035, 0.64, 0.75 + t * 0.25);
      if (r() < 0.035) { color = [0.98, 0.88, 0.50]; scale = 1.55; }
    }
  } else if (part < 0.95) {
    const u = r(), a = r() * TAU;
    x = (r() * 2 - 1) * 2.45;
    z = (r() * 2 - 1) * 1.5;
    y = -1.79 + 0.055 * Math.sin(x * 3.2 + z * 2) + r() * 0.025;
    // A path curves into the grove.
    const path = gaussian(x, 0.27 * Math.sin(z * 2.3), 0.22);
    color = mixColor([0.24, 0.54, 0.59], [0.96, 0.78, 0.43], path);
    scale = 0.70 + path * 0.5;
  } else {
    x = (r() * 2 - 1) * 2.35; y = -1.5 + r() * 3.55; z = (r() * 2 - 1) * 1.4;
    color = r() < 0.5 ? [0.71, 1, 0.73] : [1, 0.84, 0.41];
    scale = 0.55 + r() * 0.7;
  }
  return [x, y, z, scale, ...color, r() * TAU];
}

function galaxy(r) {
  let x, y, z, color, scale;
  const part = r();
  if (part < 0.79) {
    const radius = 0.13 + 2.35 * r() ** 0.68;
    const arm = Math.floor(r() * 4);
    const a = arm * Math.PI * 0.5 + radius * 1.43 + normal(r) * (0.12 + 0.07 / (radius + 0.2));
    const px = Math.cos(a) * radius;
    const pz = Math.sin(a) * radius;
    x = px;
    y = pz * 0.54 + normal(r) * 0.04 * (1 - radius / 3);
    z = pz * 0.45 + normal(r) * 0.035;
    const hot = clamp(1 - radius / 0.85);
    color = mixColor(hueColor(0.57 + arm * 0.067 + radius * 0.034, 0.58), [1, 0.87, 0.58], hot);
    scale = 0.68 + r() * 0.50;
  } else if (part < 0.94) {
    const p = sphere(r), radius = 0.48 * r() ** 0.75;
    x = p[0] * radius; y = p[1] * radius * 0.73; z = p[2] * radius * 0.73;
    color = mixColor([1, 0.70, 0.43], [1, 0.96, 0.88], r());
    scale = 0.60 + r() * 0.45;
  } else {
    const p = sphere(r), radius = 0.75 + r() * 1.7;
    x = p[0] * radius; y = p[1] * radius * 0.74; z = p[2] * radius * 0.58;
    color = hueColor(0.52 + r() * 0.28, 0.42, 0.70 + r() * 0.30);
    scale = r() < 0.03 ? 1.85 : 0.52 + r() * 0.38;
  }
  return [x, y, z, scale, ...color, r() * TAU];
}

function ocean(r) {
  let x, y, z, scale = 0.84, color;
  const part = r();
  if (part < 0.69) {
    x = (r() * 2 - 1) * 2.5;
    z = (r() * 2 - 1) * 1.48;
    const swell = Math.sin(x * 2.2 + z * 2.8) * 0.16 + Math.sin(x * 4.4 - z * 3.0) * 0.05;
    y = -0.92 + swell + 0.07 * Math.cos(z * 7.5 + x * 0.8);
    const crest = clamp((swell + 0.06) * 4);
    color = mixColor([0.16, 0.36, 0.74], [0.39, 0.98, 1], crest);
    // The moon leaves a gold path over the water.
    const reflection = gaussian(x, 1.07 + Math.sin(z * 13) * 0.13, 0.15) * clamp((1.5 - z) / 3);
    color = mixColor(color, [1, 0.80, 0.43], reflection * 0.95);
    scale = 0.65 + crest * 0.45;
  } else if (part < 0.89) {
    x = (r() * 2 - 1) * 2.43;
    const u = r();
    const a = -Math.PI * 0.55 + u * Math.PI * 1.72;
    const height = 0.32 + 0.18 * Math.cos(x * 0.75);
    y = -0.32 + height * Math.sin(a) + 0.05 * Math.sin(x * 4.5);
    z = 0.36 + height * Math.cos(a) + 0.13 * Math.sin(x * 1.3);
    const foam = clamp((u - 0.58) * 3);
    color = mixColor([0.15, 0.58, 0.84], [0.83, 1, 1], foam);
    scale = 0.81 + foam * 0.45;
  } else if (part < 0.972) {
    // A waxing crescent, made from a slim section of a sphere.
    const v = r() * 2 - 1;
    const a = lerp(-1.15, 1.35, r());
    const radius = Math.sqrt(1 - v * v) * 0.45;
    x = 1.1 + radius * Math.sin(a);
    y = 1.22 + v * 0.45;
    z = -0.95 + radius * Math.cos(a);
    color = mixColor([1, 0.74, 0.44], [1, 0.98, 0.81], r());
    scale = 0.78;
  } else {
    x = (r() * 2 - 1) * 2.35;
    y = -0.2 + r() * 2.35;
    z = -1.1 - r() * 0.35;
    color = [0.75, 0.83, 1];
    scale = 0.6 + r() * 0.7;
  }
  return [x, y, z, scale, ...color, r() * TAU];
}

function phoenix(r) {
  let x, y, z, color, scale = 0.90;
  const part = r();
  if (part < 0.63) {
    const side = r() < 0.5 ? -1 : 1;
    const feather = Math.floor(r() * 22);
    const s = feather / 21;
    const t = r();
    const ax = 0.19 + s * 1.06, ay = 0.30 + s * 0.76;
    const bx = 0.67 + s * 1.69, by = -0.43 + s * 1.78;
    const width = Math.sin(t * Math.PI) * (0.075 - s * 0.018);
    const vane = (r() * 2 - 1) * width;
    x = side * (lerp(ax, bx, t) + vane);
    y = lerp(ay, by, t) + Math.sin(t * Math.PI) * 0.085 - vane * 0.35;
    z = -0.02 + s * 0.11 + Math.sin(t * Math.PI) * 0.13 + normal(r) * 0.012;
    color = hueColor(0.10 - t * 0.12 + s * 0.09 + (side > 0 ? 0.025 : -0.025), 0.77);
    if (t > 0.8) color = mixColor(color, hueColor(0.82 - s * 0.24, 0.64), (t - 0.8) * 3.6);
    scale = Math.abs(vane) < width * 0.15 ? 1.18 : 0.83;
  } else if (part < 0.78) {
    const v = r() * 2 - 1, a = r() * TAU;
    const radius = Math.sqrt(1 - v * v);
    x = Math.cos(a) * 0.19 * radius;
    y = -0.03 + v * 0.67;
    z = Math.sin(a) * 0.22 * radius;
    color = hueColor(0.10 + v * 0.04, 0.73);
    scale = 1.0;
  } else if (part < 0.865) {
    const p = sphere(r);
    x = p[0] * 0.19;
    y = 0.76 + p[1] * 0.24;
    z = p[2] * 0.18 + 0.04;
    if (r() < 0.14) { // Beak, pointing toward the viewer.
      const t = r();
      x = (r() * 2 - 1) * 0.07 * (1 - t);
      y = 0.74 - 0.11 * t;
      z = 0.19 + t * 0.26;
    }
    color = [1, 0.86, 0.48];
    scale = 0.99;
  } else if (part < 0.975) {
    const strand = Math.floor(r() * 9);
    const s = (strand - 4) / 4;
    const t = r();
    x = s * (0.08 + t * 0.65) + Math.sin(t * Math.PI * 2 + s) * t * 0.08;
    y = -0.48 - t * (1.60 - Math.abs(s) * 0.24);
    z = -0.04 + Math.sin(t * Math.PI * 1.5) * 0.30 + s * 0.07;
    x += normal(r) * 0.026 * Math.sin(t * Math.PI);
    color = hueColor(0.08 - t * 0.21 + s * 0.055, 0.76);
    scale = 0.81 + (1 - t) * 0.21;
  } else {
    const s = Math.floor(r() * 5) - 2;
    const t = r();
    x = s * 0.033 + Math.sin(t * 2.4 + s) * t * 0.08;
    y = 0.91 + t * (0.42 - Math.abs(s) * 0.07);
    z = -0.04 - t * 0.21;
    color = [1, 0.72, 0.29];
    scale = 1.1;
  }
  return [x, y, z, scale, ...color, r() * TAU];
}

const EDGES = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [1, 5], [2, 6], [1, 3], [2, 4], [3, 4], [5, 6]];
const NODE_COLORS = DIAGRAM_NODES.map(n => hexColor(n.color));

function constellation(r, i) {
  let x, y, z, color, scale;
  const part = r();
  if (part < 0.43) {
    const nodeIndex = Math.floor(r() * DIAGRAM_NODES.length);
    const node = DIAGRAM_NODES[nodeIndex];
    const a = r() * TAU, v = 2 * r() - 1;
    const shell = r() < 0.78 ? 1 : r() ** 0.5;
    const radius = node.radius * shell;
    x = node.position[0] + Math.sqrt(1 - v * v) * Math.cos(a) * radius;
    y = node.position[1] + v * radius;
    z = node.position[2] + Math.sqrt(1 - v * v) * Math.sin(a) * radius;
    color = mixColor(NODE_COLORS[nodeIndex], [1, 1, 1], r() * 0.25);
    scale = 1.08;
  } else if (part < 0.88) {
    const edgeIndex = Math.floor(r() * EDGES.length), edge = EDGES[edgeIndex];
    const a = DIAGRAM_NODES[edge[0]].position, b = DIAGRAM_NODES[edge[1]].position;
    const t = r();
    const bend = Math.sin(t * Math.PI) * (edgeIndex < 6 ? 0.09 : 0.19);
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    x = lerp(a[0], b[0], t) - dy / len * bend + normal(r) * 0.007;
    y = lerp(a[1], b[1], t) + dx / len * bend + normal(r) * 0.007;
    z = lerp(a[2], b[2], t) - Math.sin(t * Math.PI) * 0.11 + normal(r) * 0.007;
    color = mixColor(NODE_COLORS[edge[0]], NODE_COLORS[edge[1]], t);
    scale = (i % 27 === 0) ? 1.65 : 0.73;
  } else {
    const nodeIndex = Math.floor(r() * DIAGRAM_NODES.length);
    const node = DIAGRAM_NODES[nodeIndex];
    const a = r() * TAU, ring = i % 3;
    const radius = node.radius * (1.42 + ring * 0.23);
    x = node.position[0] + Math.cos(a) * radius;
    y = node.position[1] + Math.sin(a) * radius;
    z = node.position[2] + Math.sin(a + ring) * radius * 0.20;
    color = NODE_COLORS[nodeIndex];
    scale = 0.64;
  }
  return [x, y, z, scale, ...color, r() * TAU];
}

const GENERATORS = { presence, forest, galaxy, ocean, phoenix, constellation };

export function generateShape(id, count, seed = 42) {
  if (!Number.isSafeInteger(count) || count < 0 || count > 4_194_304) {
    throw new RangeError('Particle count must be an integer between 0 and 4,194,304.');
  }
  if (!Object.hasOwn(GENERATORS, id)) throw new RangeError(`Unknown particle sculpture: ${id}`);
  const random = randomGenerator(seed);
  const output = new Float32Array(count * 8);
  const sample = GENERATORS[id];
  for (let i = 0; i < count; i++) output.set(sample(random, i), i * 8);
  return output;
}
