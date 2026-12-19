// Procedural target sculpture. These CPU arrays are made only when the particle
// count changes; all WebGPU motion and integration remains on the GPU.
import { CatmullRomCurve3, Vector3 } from 'three/webgpu';

function rng(seed = 0x51a7d) {
  return () => {
    seed += 0x6D2B79F5;
    let t = seed;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function tube(points, radiusA, radiusB) {
  const curve = new CatmullRomCurve3(points.map(p => new Vector3(...p)));
  const segments = 128;
  const frames = curve.computeFrenetFrames(segments, false);
  const centers = Array.from({length:segments + 1}, (_, i) => curve.getPoint(i / segments));
  return (out, u, v, volume = 1) => {
    const f = Math.min(segments - 0.0001, u * segments), i = Math.floor(f), a = f - i;
    const c = centers[i], d = centers[i + 1], n = frames.normals[i], b = frames.binormals[i];
    const rad = (radiusA * (1 - u) + radiusB * u) * volume;
    const cs = Math.cos(v * Math.PI * 2) * rad, sn = Math.sin(v * Math.PI * 2) * rad;
    out[0] = c.x + (d.x - c.x) * a + n.x * cs + b.x * sn;
    out[1] = c.y + (d.y - c.y) * a + n.y * cs + b.y * sn;
    out[2] = c.z + (d.z - c.z) * a + n.z * cs + b.z * sn;
  };
}

function sphere(out, center, scale, u, v, depth = 1) {
  const z = u * 2 - 1, r = Math.sqrt(Math.max(0, 1 - z * z));
  const phi = v * Math.PI * 2;
  out[0] = center[0] + r * Math.cos(phi) * scale[0] * depth;
  out[1] = center[1] + z * scale[1] * depth;
  out[2] = center[2] + r * Math.sin(phi) * scale[2] * depth;
}

const shoulder = [0.45, 0.38, 0.55];
const elbow = [1.65, 1.55, 0.15];
const edge = [
  [5.0, 3.15, -1.1],
  [4.45, 0.2, -2.05],
  [3.15, -0.35, -2.25],
  [1.85, -0.55, -2.0],
  [0.48, -0.18, -1.15]
];
const wingTriangles = [];
function tri(a,b,c) { wingTriangles.push([a,b,c]); }
tri(shoulder, elbow, edge[0]);
for (let i=0;i<edge.length-1;i++) {
  const start = edge[i], end = edge[i+1];
  const midpoint = start.map((p,k)=>(p+end[k])*0.5);
  const control = midpoint.map((p,k)=>p+(elbow[k]-p)*0.31);
  let prev = start;
  for(let j=1;j<=12;j++) {
    const t=j/12, s=1-t;
    const next=start.map((p,k)=>s*s*p+2*s*t*control[k]+t*t*end[k]);
    tri(elbow,prev,next); prev=next;
  }
}
tri(shoulder,elbow,edge[edge.length-1]);
const areas=wingTriangles.map(([a,b,c])=>new Vector3(...b).sub(new Vector3(...a)).cross(new Vector3(...c).sub(new Vector3(...a))).length()/2);
const totalArea=areas.reduce((a,b)=>a+b,0);
let sum=0; const cumulative=areas.map(a=>(sum+=a)/totalArea);
function wing(out,u,v,w,side) {
  let i=0;while(cumulative[i]<u && i<cumulative.length-1)i++;
  const [a,b,c]=wingTriangles[i], root=Math.sqrt(v), x=1-root,y=root*(1-w),z=root*w;
  out[0]=(a[0]*x+b[0]*y+c[0]*z)*side;
  out[1]=a[1]*x+b[1]*y+c[1]*z - Math.sin(v*Math.PI)*0.09;
  out[2]=a[2]*x+b[2]*y+c[2]*z;
}

const neck=tube([[0,0.15,0.8],[0,0.6,1.35],[0.02,1.3,1.65],[0.05,1.48,2.2]],0.48,0.26);
const tail=tube([[0,-0.06,-1.3],[-0.2,-0.3,-2.1],[-1.1,-0.45,-3.2],[-2.4,-0.3,-3.9],[-3.6,0.1,-3.45],[-3.85,0.6,-2.7]],0.37,0.018);
const limbs=[];
for(const side of [-1,1]) {
  limbs.push(tube([[side*.43,-.15,.8],[side*.88,-.7,1.12],[side*.75,-1.18,1.68]],.19,.08));
  limbs.push(tube([[side*.5,-.14,-.85],[side*1.0,-.7,-1.2],[side*.95,-1.12,-.35]],.24,.09));
  for (const z of [1.68,-.35]) for(let k=0;k<3;k++) {
    const x=side*(z>0?.75:.95)+(k-1)*.12;
    limbs.push(tube([[x,-1.15,z],[x,-1.32,z+.2],[x,-1.3,z+.4]],.055,.007));
  }
}
const horns=[];
for(const side of [-1,1]) {
  horns.push(tube([[side*.24,1.7,2.0],[side*.43,2.1,1.8],[side*.55,2.38,1.45]],.13,.008));
  horns.push(tube([[side*.31,1.45,2.25],[side*.56,1.5,1.9],[side*.61,1.7,1.7]],.1,.007));
}
const bones=[];
for(const end of edge.slice(0,-1)) bones.push(tube([shoulder,elbow,end],.06,.012));
const spines=[];
for(let k=0;k<10;k++) {
  const z=1.35-k*.4;
  const y=z>0?.75+z*.24:.57-Math.abs(z)*.15;
  spines.push(tube([[0,y-.08,z],[0,y+.35,z-.12],[0,y+.46,z-.26]],.13,.002));
}

export function dragonTargets(count) {
  const random=rng(), out=new Float32Array(count*4), p=[0,0,0];
  for(let i=0;i<count;i++) {
    const group=random(), u=random(), v=random(), w=random();
    let tag=0;
    if(group<.50) {wing(p,u,v,w,random()<.5?-1:1); tag=1;}
    else if(group<.62) sphere(p,[0,0,0],[.58,.64,1.45],u,v,.84+.16*w);
    else if(group<.72) tail(p,u,v,.85+.15*w);
    else if(group<.79) neck(p,u,v,.88+.12*w);
    else if(group<.845) sphere(p,[.05,1.48,2.2],[.36,.35,.52],u,v,.9+.1*w);
    else if(group<.88) sphere(p,[.05,1.31,2.72],[.27,.17,.42],u,v,.9+.1*w);
    else if(group<.925) limbs[Math.floor(random()*limbs.length)](p,u,v,.85+.15*w);
    else if(group<.947) horns[Math.floor(random()*horns.length)](p,u,v);
    else if(group<.978) {bones[Math.floor(random()*bones.length)](p,u,v);p[0]*=random()<.5?-1:1;tag=1;}
    else if(group<.996) spines[Math.floor(random()*spines.length)](p,u,v);
    else {sphere(p,[random()<.5?-.27:.37,1.58,2.47],[.045,.055,.085],u,v);tag=2;}
    const j=i*4;
    out[j]=p[0];out[j+1]=p[1];out[j+2]=p[2];out[j+3]=tag;
  }
  return out;
}
