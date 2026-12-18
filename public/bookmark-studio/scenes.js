import * as THREE from '/vendor/three-r186/three.module.min.js';

const { PI, sin, cos, exp, sqrt } = Math;
const tau = PI * 2;
const polar = (r, a, z) => [r * cos(a), r * sin(a), z];
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

// Generate one deterministic set of strokes and lights per bookmark. Each
// word leaves a small signature in the relative size of a petal, peak, etc.
function sculpture({ kind, seed, palette, amount, words = [] }, lite) {
  const random = d3.randomLcg(seed >>> 0);
  const jitter = () => random() - .5;
  const signatures = words.map(word => {
    let hash = 0;
    for (const c of word) hash = Math.imul(hash ^ c.codePointAt(0), 16777619);
    return (hash >>> 0) / 4294967296;
  });
  const accent = i => signatures[i % signatures.length] ?? random();
  const phase = random() * tau;
  const density = Math.sqrt(clamp(amount, .3, 2));
  const colors = palette.map(c => new THREE.Color(c).convertLinearToSRGB().toArray());
  const lines = [], lights = [];
  // Packed XYZ, RGB, opacity and diameter. Colors are already in display space.
  function vertex(buffer, p, hue, alpha, size = 1) {
    const h = ((hue % 4) + 4) % 4, i = Math.floor(h);
    const a = colors[i], b = colors[(i + 1) % 4];
    buffer.push(...p, mix(a[0], b[0], h-i), mix(a[1], b[1], h-i), mix(a[2], b[2], h-i), alpha, size);
  }
  const dot = (p, hue, size, alpha = .8) => vertex(lights, p, hue, alpha, size);
  function stroke(count, curve, hue, shift, alpha, sparkle = .04) {
    if (lite && count > 8) count = Math.max(4, Math.round(count/6));
    for (let i = 0; i <= count; ++i) {
      const t = i/count, p = curve(t), h = hue + shift*t;
      if (i) vertex(lines, p, h, alpha);
      if (i < count) vertex(lines, p, h, alpha);
      if (random() < sparkle) dot(p, h, 1 + 7 * random() ** 4, .6);
    }
  }

  if (kind === 'bloom') {
    const petals = 6 + Math.floor(random()*5), sweep = .45 + random()*.65;
    for (let layer = 0; layer < 3; layer++) {
      const n = petals - layer, scale = [1, .71, .41][layer];
      for (let i = 0; i < n; i++) {
        const base = phase + tau*i/n + .45*layer;
        const length = scale * (.94 + .14*accent(i));
        const ribs = Math.round(33*density);
        for (let j = -ribs; j <= ribs; ++j) {
          const v = j/ribs;
          stroke(52, t => {
            const s = sin(PI*t);
            const r = length * (.055 + .945*t + .13*s - .12*v*v*s);
            const a = base + sweep*t + (4.5/n)*v*s;
            const z = scale * (.38*s + .15*sin(2*PI*t)*v - .22*v*v*s + .15*cos(base)*t) + .15*layer;
            return polar(r, a, z);
          }, 1 - .41*layer + .35*v, 1.65 + 1.05*sin(base), .15 + .16*v**8, .07);
        }
      }
    }
    dot([0,0,.4], .45, 175, .45);
    dot([0,0,.4], .65, 42, 1);
    for (let i = 0; i < petals*4; i++) {
      const a = i*tau/(petals*4) + phase;
      const radius = .75 + .36*random();
      const tip = polar(radius, a, -.03);
      stroke(35, t => polar(t*radius, a+.27*(1-t), -.03), .26, 2, .15, .1);
      dot(tip, .95, 5 + 8*random());
      dot(tip, 2, 38, .23);
    }
    for (let i = 0; i < 700; ++i) {
      const r = .17*sqrt(i/700);
      dot(polar(r, 2.39996*i, .47-r), r*10, 1 + random()**3*6);
    }
  } else if (kind === 'wave') {
    const frequency = 3 + random()*4, harmonic = 10 + 10*accent(0);
    for (let i = 0; i < 165*density; ++i) {
      const z = 2*i/(165*density)-1;
      stroke(116, t => {
        const x = 2*t-1;
        const y = .3*sin(4*z + frequency*x + phase) + .15*cos(z*6 - x*4) + .05*sin(x*harmonic+z*4);
        return [1.09*x, y*cos(x*1.23) - .42*z, .65*z];
      }, 1.5 + 1.4*z, 1.1, .16, .1);
    }
  } else if (kind === 'terrain') {
    const n = 80;
    const peaks = Array.from({length: 13}, (_, i) => [jitter()*1.5, jitter()*1.5, .3+.7*accent(i)]);
    const field = d3.range(n*n).map(i => {
      const x = 2*(i%n)/n-1, z = 2*Math.floor(i/n)/n-1;
      return peaks.reduce((h, [a,b,c]) => h + c*exp(-13*((x-a)**2+(z-b)**2)), 0)
        + .05*sin(x*12+z*9)*cos(15*z);
    });
    const max = d3.max(field);
    const levels = d3.range(0, max, max/(62*density));
    for (const {value, coordinates} of d3.contours().size([n,n]).thresholds(levels)(field)) {
      const h = value/max;
      for (const ring of coordinates.flat()) {
        stroke(ring.length-1, t => {
          const [x,z] = ring[Math.round(t*(ring.length-1))];
          return [(x-z)/n*1.08, .81*h-.23-.42*((x+z)/n-1), (x+z)/n-1];
        }, 3.4-3*h, .28, .55);
      }
    }
  } else if (kind === 'city') {
    const n = Math.round(19*density);
    const project = (x,z,h) => [(x-z)*1.07, h-.38*(x+z)-.21, x+z];
    const width = .31/n;
    for (let i = 0; i < n*n; ++i) {
      if (random() < .21) continue;
      const x = (i%n+.5)/n-.5, z = (Math.floor(i/n)+.5)/n-.5;
      const height = .04 + .86*exp(-8*(x*x+z*z))*(.26*accent(i)+.74*random()**2);
      const hue = 3.2 - height*3 + jitter();
      const corners = [[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]];
      stroke(4, t => {
        const [a,b] = corners[t*4];
        return project(x+width*a,z+width*b,height);
      }, hue, 0, .63);
      for (const [a,b] of corners.slice(1)) {
        stroke(1, t => project(x+width*a,z+width*b,height*t), hue+1, -1, .23, 0);
      }
      for (let y = .01; y < height; y += .017) {
        if (random() > .25) dot(project(x+width,z+width*jitter(),y), hue, 1.8);
      }
      if (height > .38) dot(project(x,z,height), hue, 12);
    }
  } else if (kind === 'network') {
    const hubs = 7 + Math.floor(random()*6);
    const nodes = Array.from({length:hubs}, (_,i) =>
      polar(.52+.35*accent(i), phase+tau*i/hubs, .65*jitter()));
    nodes.push([0,0,.25]);
    for (const [i,p] of nodes.entries()) {
      const h = i*4/hubs;
      const radius = .09 + .17*random();
      dot(p, h, 27, 1);
      dot(p, h, 88, .34);
      for (let j = 0; j < 75*density; j++) {
        const v = polar(radius*sqrt(random()), random()*tau, radius*jitter());
        const q = p.map((x,k) => x+v[k]);
        stroke(1, t => t ? p : q, h, .5, .15, 0);
        dot(q, h + .5, 2 + random()**4*7);
      }
      for (let j = 0; j < i; j++) {
        if (i < hubs && j !== i-1 && random() < .75) continue;
        const q = nodes[j];
        for (let k = 0; k < 7; k++) {
          const lift = jitter() * .25;
          stroke(35, t => [
            mix(p[0],q[0],t), mix(p[1],q[1],t) + sin(PI*t)*lift,
            mix(p[2],q[2],t) + .38*sin(PI*t)
          ], h, (j-i)*4/hubs, .16);
        }
      }
    }
  } else if (kind === 'orbit') {
    for (let i = 0; i < 4100*density; i++) {
      const y = 2*i/(4100*density)-1, r = .36*sqrt(1-y*y);
      const [x,z] = polar(r, i*2.399963, 0);
      dot([x,y*.36,z], 1.6+1.4*y, 1+random()*2);
    }
    for (let i = 0; i < 11; i++) {
      const tilt = phase + i*.25 + .14*accent(i), radius = .48 + i*.052;
      const point = a => [radius*cos(a), radius*sin(a)*cos(tilt), radius*sin(a)*sin(tilt)];
      stroke(180, t => point(t*tau), i*.33, 1, .42);
      const a = random()*tau;
      for (let j = 0; j < 150; j++) dot(point(a-.005*j), i*.33, 5-j*.027, .33);
      dot(point(a), i*.33, 22, 1);
      dot(point(a), i*.33, 64, .36);
    }
  } else if (kind === 'ribbon') {
    const winding = 3 + Math.floor(random()*2)*2, twist = 4 + Math.floor(accent(0)*4);
    for (let i = 0; i < 150*density; ++i) {
      const v = i/(150*density)-.5;
      stroke(270, t => {
        const a = tau*t;
        return polar(.68 + .28*cos(winding*a) + v*.35*cos(twist*a+phase),
          2*a, .45*sin(winding*a) + v*.36*sin(twist*a+phase));
      }, 1.4*v, 4, .11, .018);
    }
  } else {
    const arms = 3 + Math.floor(random()*4), spiral = 2.5 + 2*accent(0);
    for (let i = 0; i < 23000*density; ++i) {
      const r = .07 + random()*.96;
      const a = (i%arms)*tau/arms + phase + spiral*sqrt(r) + (jitter()+jitter())*(.32+.4*r);
      const z = .22*sin(3*a+2*r)+.23*jitter();
      dot(polar(r, a, z), 3.6*r + .34*jitter(), 1+9*random()**5, .77);
    }
  }
  for (let i = 0; i < 920; i++) {
    dot([jitter()*4.8,jitter()*3.4,jitter()*2], random()*4, 1+3*random()**3, .11+.35*random());
  }
  return { lines, lights };
}

// Both passes share a deformation field so the highlights stay on the strands.
const vertexShader = `
  attribute vec4 tint;
  attribute float diameter;
  uniform float time, scale, flex, spin;
  varying vec4 color;
  void main() {
    vec3 p = position;
    float r = length(p.xy);
    float f = sin(5.0*p.x + time) * cos(4.0*p.y - .5*time);
    p.y += f*flex;
    p.z += cos(5.0*r-time)*flex;
    float a = spin*(time + 4.*sin(.3*time)*r);
    p.xy = mat2(cos(a),sin(a),-sin(a),cos(a))*p.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
    gl_PointSize = max(1., diameter*scale);
    color = vec4(tint.rgb, tint.a*(.97+.21*sin(7.*p.y+4.*p.x+time*2.)));
  }
`;
const glowShader = `
  varying vec4 color;
  void main() {
    vec2 d = gl_PointCoord - .5;
    float q = dot(d,d);
    gl_FragColor = vec4(color.rgb, color.a*(exp(-q*83.)+.31*exp(-q*16.)));
  }
`;

function webGLView(canvas, context) {
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true });
  renderer.setClearColor(0x090d17);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 18);
  camera.position.z = 4;
  const uniforms = {time:{value:0}, scale:{value:1}, flex:{value:0}, spin:{value:0}};
  function layer(Type, fragmentShader) {
    const mesh = new Type(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      uniforms, vertexShader, fragmentShader, depthWrite: false, transparent: true,
      blending: THREE.AdditiveBlending
    }));
    scene.add(mesh);
    return mesh;
  }
  function fill(mesh, data) {
    mesh.geometry.dispose();
    mesh.geometry = new THREE.BufferGeometry();
    const buffer = new THREE.InterleavedBuffer(new Float32Array(data), 8);
    for (const [key, count, offset] of [['position',3,0],['tint',4,3],['diameter',1,7]]) {
      mesh.geometry.setAttribute(key, new THREE.InterleavedBufferAttribute(buffer,count,offset));
    }
  }
  const paths = layer(THREE.LineSegments, 'varying vec4 color; void main(){gl_FragColor=color;}');
  const sparks = layer(THREE.Points, glowShader);
  return {
    resize(w, h) {
      renderer.setSize(w, h, false);
      camera.aspect = w/h;
      camera.zoom = Math.min(1, camera.aspect);
      camera.updateProjectionMatrix();
      uniforms.scale.value = clamp(Math.min(w,h)/490, .64, 2.5);
    },
    update({lines, lights}, kind) {
      fill(paths, lines);
      fill(sparks, lights);
      uniforms.flex.value = ({city:0, terrain:0, orbit:0, network:.015, wave:.18})[kind] ?? .055;
      uniforms.spin.value = kind === 'swarm' ? -.095 : 0;
    },
    draw(time, pitch, yaw, roll) {
      scene.rotation.set(pitch,yaw,roll,'YXZ');
      uniforms.time.value = time;
      renderer.render(scene,camera);
    },
    dispose() {
      for (const obj of scene.children) {
        obj.geometry.dispose();
        obj.material.dispose();
      }
      renderer.dispose();
    }
  };
}

// A smaller sample of the same geometry for browsers with WebGL disabled.
function canvasView(canvas) {
  const ctx = canvas.getContext('2d');
  const rotation = new THREE.Euler();
  const p = new THREE.Vector3();
  let batches, radius;
  return {
    resize(w,h) {
      canvas.width = w;
      canvas.height = h;
      radius = Math.min(w,h)/2.48;
    },
    update({lines, lights}) {
      batches = [lines,lights].map((data, layer) => {
        const stride = layer ? 8 : 16;
        const step = layer ? Math.max(1,Math.ceil(data.length/(stride*5500))) : 1;
        const result = [];
        // Stagger subsampling to avoid always selecting the same spiral arm.
        for (let start=0; start<data.length; start+=stride*step) {
          const offset = Math.floor(((start/stride*.618034)%1)*step)*stride;
          const i = Math.min(data.length-stride,start+offset);
          const tint = data.slice(i+3,i+6).map(c => Math.round(c*255));
          result.push([data.slice(i,i+3), layer ? null : data.slice(i+8,i+11),
            'rgba('+tint.join(',')+','+Math.min(1,data[i+6]*step*.8)+')', data[i+7]]);
        }
        return result;
      });
    },
    draw(time,pitch,yaw,roll) {
      rotation.set(pitch,yaw,roll,'YXZ');
      const matrix = new THREE.Matrix4().makeRotationFromEuler(rotation);
      ctx.fillStyle = '#090d17';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.save();
      ctx.translate(canvas.width/2,canvas.height/2);
      ctx.globalCompositeOperation = 'lighter';
      for (const batch of batches) for (const [a,b,color,size] of batch) {
        p.fromArray(a).applyMatrix4(matrix);
        if (b) {
          ctx.strokeStyle = color;
          ctx.beginPath();
          ctx.moveTo(p.x*radius,-p.y*radius);
          p.fromArray(b).applyMatrix4(matrix);
          ctx.lineTo(p.x*radius,-p.y*radius);
          ctx.stroke();
        } else {
          const x = p.x*radius, y = -p.y*radius, r = Math.max(.65,size*radius/900);
          if (size > 14) {
            const glow = ctx.createRadialGradient(x,y,0,x,y,r*1.6);
            glow.addColorStop(0,color);
            glow.addColorStop(1,'transparent');
            ctx.fillStyle = glow;
          } else ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x,y,size > 14 ? r*1.6 : r,0,tau);
          ctx.fill();
        }
      }
      ctx.restore();
    },
    dispose() { batches = []; }
  };
}

export function createStage(canvas) {
  const gl = canvas.getContext('webgl2', {antialias:true, alpha:false});
  const view = gl ? webGLView(canvas,gl) : canvasView(canvas);
  let current, paused = false, frame, previous = 0, visible = false;
  let time = 0, pitch = 0, yaw = 0, drag;
  function draw() {
    if (!current || !visible) return;
    const {kind} = current;
    const level = ['wave','terrain','city'].includes(kind);
    const turn = kind === 'orbit' || kind === 'network';
    view.draw(time, pitch + .14*sin(time*.49), yaw + (turn ? time*.18 : .28*sin(time*.34)),
      level ? 0 : time*.057);
  }
  function tick(now) {
    if (!paused && visible && current && !document.hidden) {
      if (now-previous > (gl ? 0 : 60)) {
        time += Math.min(100, now-previous)*.001*current.speed;
        previous = now;
        draw();
      }
    } else previous = now;
    frame = requestAnimationFrame(tick);
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    visible = !!(w*h);
    if (!visible) return;
    const ratio = Math.min(devicePixelRatio, 2, 2048/Math.max(w,h));
    view.resize(Math.round(w*ratio), Math.round(h*ratio));
    draw();
  }
  function reset() {
    time = pitch = yaw = 0;
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const events = new AbortController();
  const listen = (name, callback) => canvas.addEventListener(name,callback,{signal:events.signal});
  listen('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY, pitch, yaw};
    canvas.setPointerCapture(e.pointerId);
  });
  listen('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    pitch = drag.pitch + .009*(e.clientY-drag.y);
    yaw = drag.yaw + .009*(e.clientX-drag.x);
    draw();
  });
  listen('lostpointercapture', () => { drag = null; });
  resize();
  frame = requestAnimationFrame(tick);
  return {
    show(spec) {
      const next = {amount:1, speed:1, ...spec};
      const changed = !current || next.seed !== current.seed || next.kind !== current.kind;
      if (changed || next.amount !== current.amount || next.palette !== current.palette || next.words !== current.words) {
        view.update(sculpture(next, !gl), next.kind);
      }
      current = next;
      if (changed) reset();
      else draw();
    },
    pause(value) { paused = !!value; },
    reset,
    dispose() {
      events.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
      view.dispose();
    }
  };
}
