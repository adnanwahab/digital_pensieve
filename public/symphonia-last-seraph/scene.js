import * as THREE from 'three/webgpu';
import {
  Fn, instancedArray, instanceIndex, uniform, vec3, float, hash,
  sin, cos, fract, uv, length, smoothstep, color, mix,
} from 'three/tsl';

// All of the scenery, characters, textures and effects below are original,
// procedural artwork. The GPU field is computed with TSL on the WebGPU path.
const TAU = Math.PI * 2;
const ELEMENTS = {
  fire: 0xff8a38, water: 0x51dfff, wind: 0x8bffd5, earth: 0xe6c19a,
  lightning: 0xb9b5ff, ice: 0xb8f4ff, light: 0xffe5a0,
  heal: 0x76ffc0, physical: 0xffefc7,
};

export async function createBattleScene(canvas, options = {}) {
  const reduced = options.reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.7));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  await renderer.init();

  const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2';
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x071d28);
  scene.fog = new THREE.FogExp2(0x0b2630, 0.013);
  const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 220);
  const cameraTarget = new THREE.Vector3(-0.8, 0.6, -1.7);
  const projected = new THREE.Vector3();
  const scratch = new THREE.Object3D();
  const materials = new Set();
  const geometries = new Set();
  const textures = new Set();
  const temporary = [];
  const characters = new Map();
  const hazards = new Map();
  const motes = [];
  const floating = [];
  const crystals = [];
  let clock = 0;
  let currentState = null;
  let viewWidth = 1;
  let viewHeight = 1;
  let shake = 0;
  let quality = 'high';
  let disposed = false;

  const geo = g => { geometries.add(g); return g; };
  const mat = m => { materials.add(m); return m; };
  const standard = (c, props = {}) => mat(new THREE.MeshStandardMaterial({ color: c, roughness: .56, metalness: .18, ...props }));
  const basic = (c, opacity = 1, additive = false) => mat(new THREE.MeshBasicMaterial({
    color: c, transparent: opacity < 1 || additive, opacity, depthWrite: opacity >= 1 && !additive,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide,
  }));
  const box = geo(new THREE.BoxGeometry(1, 1, 1));
  const sphere = geo(new THREE.SphereGeometry(1, 16, 12));
  const smallSphere = geo(new THREE.SphereGeometry(1, 10, 8));
  const cone = geo(new THREE.ConeGeometry(1, 1, 7));
  const cylinder = geo(new THREE.CylinderGeometry(1, 1, 1, 12));
  const diamond = geo(new THREE.OctahedronGeometry(1, 0));
  const stone = standard(0x49646a, { roughness: .81, metalness: .23 });
  const stoneDark = standard(0x1f3a43, { roughness: .87 });
  const stonePale = standard(0x91a8a3, { roughness: .8 });
  const gold = standard(0xc4a765, { metalness: .81, roughness: .27 });
  const goldGlow = standard(0xe8c47a, { emissive: 0xac762a, emissiveIntensity: .3, metalness: .65, roughness: .24 });
  const ivory = standard(0xf2eddb, { roughness: .42, metalness: .17 });
  const cyanGlow = standard(0x8ff7e1, { emissive: 0x35e1bd, emissiveIntensity: .85, roughness: .22, metalness: .45 });
  const shadowMat = basic(0x031519, .32);
  const skin = standard(0xffd4b6, { roughness: .78 });
  const boots = standard(0x24343d, { roughness: .63 });
  const eye = basic(0x163644);
  const bladeMat = standard(0xcce9eb, { metalness: .85, roughness: .15, emissive: 0x658c99, emissiveIntensity: .1 });

  function mesh(geometry, material, parent = scene, p = [0,0,0], s = [1,1,1]) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(...p); m.scale.set(...s); parent.add(m); return m;
  }
  function torus(radius, thickness, material, parent = scene, p = [0,0,0], floor = false, arc = TAU) {
    const m = mesh(geo(new THREE.TorusGeometry(radius, thickness, 6, Math.max(24, Math.round(radius * 16)), arc)), material, parent, p);
    if (floor) m.rotation.x = Math.PI / 2;
    return m;
  }
  function line(points, colorValue, opacity = 1, parent = scene) {
    const g = geo(new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(...p))));
    const m = mat(new THREE.LineBasicMaterial({ color: colorValue, transparent: opacity < 1, opacity, depthWrite: false }));
    const l = new THREE.Line(g, m); parent.add(l); return l;
  }
  function beamBetween(a, b, width, material, parent = scene) {
    const av = new THREE.Vector3(...a), bv = new THREE.Vector3(...b);
    const v = bv.clone().sub(av);
    const m = mesh(cylinder, material, parent, av.clone().add(bv).multiplyScalar(.5).toArray(), [width, v.length(), width]);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
    return m;
  }

  scene.add(new THREE.HemisphereLight(0xc6fff2, 0x182b46, 2.25));
  const key = new THREE.DirectionalLight(0xffeed3, 3.2);
  key.position.set(-8, 17, 12); scene.add(key);
  const rimLight = new THREE.DirectionalLight(0x57f6d5, 4.8);
  rimLight.position.set(2, 12, -16); scene.add(rimLight);
  const blueFill = new THREE.DirectionalLight(0x718fcc, 1.65);
  blueFill.position.set(14, 7, 0); scene.add(blueFill);
  const bossLight = new THREE.PointLight(0xffcc7a, 75, 15, 2);
  bossLight.position.set(0, 4, -5); scene.add(bossLight);
  const floorLight = new THREE.PointLight(0x5df4d7, 65, 22, 2);
  floorLight.position.set(0, 4, 6); scene.add(floorLight);

  // Rune mosaic. The canvas is an original texture, avoiding remote assets.
  const mosaic = document.createElement('canvas');
  mosaic.width = mosaic.height = 2048;
  const ctx = mosaic.getContext('2d');
  const center = 1024;
  ctx.fillStyle = '#4a6467'; ctx.fillRect(0,0,2048,2048);
  const gradient = ctx.createRadialGradient(center, center, 0, center, center, 1024);
  gradient.addColorStop(0, '#718780'); gradient.addColorStop(.65, '#4a6668'); gradient.addColorStop(1, '#263f48');
  ctx.fillStyle = gradient; ctx.fillRect(0,0,2048,2048);
  ctx.save(); ctx.translate(center, center);
  for (let ring = 1; ring < 7; ring++) {
    const outer = ring * 160;
    for (let i = 0; i < ring * 9; i++) {
      const a = i / (ring * 9) * TAU + (ring % 2) * .14;
      ctx.strokeStyle = 'rgba(12,38,43,.28)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(Math.cos(a)*(outer-160),Math.sin(a)*(outer-160));
      ctx.lineTo(Math.cos(a)*outer,Math.sin(a)*outer); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0,0,outer,0,TAU); ctx.stroke();
  }
  // Aged, restrained stone grain.
  let seed = 83921;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 18000; i++) {
    const x = rand()*2048-1024, y=rand()*2048-1024;
    ctx.fillStyle = rand()>.5 ? 'rgba(235,236,201,.05)' : 'rgba(8,30,38,.08)';
    ctx.fillRect(x,y,1+rand()*6,1+rand()*2);
  }
  ctx.strokeStyle = '#b8a775'; ctx.lineWidth = 3;
  for(const r of [195,210,510,523,790,812,930,960]) { ctx.beginPath(); ctx.arc(0,0,r,0,TAU); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(194,178,117,.57)';
  for(let j=0;j<2;j++){
    ctx.beginPath();
    for(let k=0;k<=6;k++){
      const a=k*Math.PI/3+j*Math.PI/6;
      const r=k%2?510:790;
      const x=Math.sin(a)*r,y=Math.cos(a)*r;
      k===0?ctx.moveTo(x,y):ctx.lineTo(x,y);
    }
    ctx.closePath();ctx.stroke();
  }
  for(let k=0;k<48;k++) {
    ctx.save(); ctx.rotate(k*TAU/48); ctx.translate(0,858);
    ctx.strokeStyle = '#c9b782'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-11,-18);ctx.lineTo(-11,17);ctx.lineTo(10,6);ctx.lineTo(-11,-8);
    if(k%3===0){ctx.moveTo(11,-18);ctx.lineTo(11,18);ctx.moveTo(-17,0);ctx.lineTo(17,0);}
    else if(k%3===1){ctx.moveTo(-11,-8);ctx.lineTo(10,-18);}
    else {ctx.moveTo(0,-22);ctx.lineTo(14,-6);ctx.lineTo(0,12);}
    ctx.stroke();ctx.restore();
  }
  ctx.fillStyle = '#c0b48c';
  for(let i=0;i<16;i++){ctx.save();ctx.rotate(i*TAU/16);ctx.translate(0,735);ctx.rotate(Math.PI/4);ctx.fillRect(-4,-4,8,8);ctx.restore();}
  ctx.restore();
  const mosaicTexture = new THREE.CanvasTexture(mosaic); textures.add(mosaicTexture);
  mosaicTexture.colorSpace=THREE.SRGBColorSpace; mosaicTexture.anisotropy=4;
  const floorMat = standard(0xffffff,{map:mosaicTexture,metalness:.3,roughness:.7});
  mesh(geo(new THREE.CylinderGeometry(12.25,12.8,.8,128)),stone,scene,[0,-.48,0]);
  const floor = mesh(geo(new THREE.CircleGeometry(12.2,128)),floorMat,scene,[0,-.065,0]); floor.rotation.x=-Math.PI/2;
  torus(12.2,.11,gold,scene,[0,.025,0],true);
  torus(11.65,.027,goldGlow,scene,[0,-.015,0],true);
  torus(10,.025,basic(0x80c9b9,.45),scene,[0,.015,0],true);
  torus(6.15,.018,basic(0xd5bd77,.45),scene,[0,.01,0],true);
  mesh(geo(new THREE.CylinderGeometry(12.4,8.8,1.8,24)),stoneDark,scene,[0,-1.72,0]);
  mesh(geo(new THREE.CylinderGeometry(9.3,4.1,3.6,13)),stoneDark,scene,[0,-4.25,0]);
  mesh(geo(new THREE.ConeGeometry(5.5,6,9)),stoneDark,scene,[0,-8.05,0]).rotation.z=Math.PI;
  for(let i=0;i<32;i++){
    const a=i*TAU/32;
    const r=12.53;
    const panel=mesh(box,i%2?stone:stoneDark,scene,[Math.sin(a)*r,-.59,Math.cos(a)*r],[.12,.47,1.85]);
    panel.rotation.y=a;
    if(i%2===0) mesh(diamond,goldGlow,scene,[Math.sin(a)*12.57,-.53,Math.cos(a)*12.57],[.085,.15,.085]);
  }
  for(let i=0;i<16;i++){
    const a=i*TAU/16;
    const g=new THREE.Group();g.position.set(Math.sin(a)*13.7,-1.2,Math.cos(a)*13.7); scene.add(g);
    const rock=mesh(geo(new THREE.DodecahedronGeometry(.55+rand()*.4,0)),stoneDark,g,[0,0,0],[1,.8+rand(),1]);
    rock.rotation.set(rand()*2,rand()*2,rand()*2);
    floating.push({object:g,y:g.position.y,phase:rand()*TAU,speed:.4+rand()*.3});
  }

  // Low outer balustrade, with crystals lighting the edge of the battlefield.
  for(let i=0;i<10;i++){
    const a=(i+.5)*TAU/10;
    const x=Math.sin(a)*12.1,z=Math.cos(a)*12.1;
    const p=new THREE.Group();p.position.set(x,0,z);p.rotation.y=a;scene.add(p);
    mesh(box,stonePale,p,[0,.3,0],[.9,.6,.9]);
    mesh(box,stoneDark,p,[0,.63,0],[.69,.12,.69]);
    mesh(geo(new THREE.CylinderGeometry(.25,.37,.9,6)),stone,p,[0,1.12,0]);
    mesh(geo(new THREE.CylinderGeometry(.44,.29,.18,6)),gold,p,[0,1.66,0]);
    const c=mesh(geo(new THREE.OctahedronGeometry(.45,0)),cyanGlow,p,[0,2.17,0],[.57,1.6,.57]);
    crystals.push({object:c,y:2.17,phase:i});
    torus(.39,.018,basic(0x77edda,.8,true),p,[0,2.08,0],true);
  }

  // The ruined gate rises behind Mithos. The pointed arches have open centers.
  function makePillar(x,z,height){
    const p=new THREE.Group();p.position.set(x,0,z);scene.add(p);
    mesh(box,stonePale,p,[0,.25,0],[1.15,.5,1.15]);
    mesh(box,stoneDark,p,[0,.57,0],[.94,.15,.94]);
    mesh(geo(new THREE.CylinderGeometry(.31,.38,height,8)),stonePale,p,[0,height/2+.6,0]);
    for(let j=0;j<4;j++){
      const a=j*TAU/4;
      mesh(cylinder,stone,p,[Math.sin(a)*.28,height/2+.6,Math.cos(a)*.28],[.075,height,.075]);
    }
    mesh(box,gold,p,[0,height+.61,0],[.6,.14,.6]);
    mesh(box,stonePale,p,[0,height+.77,0],[.9,.2,.9]);
    return p;
  }
  function arch(x,z,width,height){
    const lower=height-width*.65;
    makePillar(x-width/2,z,lower-.7);makePillar(x+width/2,z,lower-.7);
    for(const sign of [-1,1]){
      const curve=new THREE.QuadraticBezierCurve3(new THREE.Vector3(x+sign*width/2,lower,z),new THREE.Vector3(x+sign*width*.37,height-1,z),new THREE.Vector3(x,height,z));
      const tube=geo(new THREE.TubeGeometry(curve,20,.25,6,false));mesh(tube,stonePale);
      const inner=curve.getPoints(30).map(v=>[v.x,v.y,v.z+.26]);line(inner,0xd2b779,.65);
    }
    mesh(diamond,goldGlow,scene,[x,height+.25,z],[.2,.55,.2]);
  }
  arch(0,-15,7.2,12.2);
  arch(-9.1,-15.5,5,9.5);
  arch(9.1,-15.5,5,9.5);
  makePillar(-15,-13,5.5);makePillar(15,-13,4.5);
  // Broken lintels and distant stepping stones dissolve into the mist.
  for(let i=0;i<18;i++){
    const side=i%2?1:-1;
    const g=new THREE.Group();g.position.set(side*(16+rand()*19),-3+rand()*11,-12-rand()*31);scene.add(g);
    const r=mesh(geo(new THREE.DodecahedronGeometry(1+rand()*2.5,0)),stoneDark,g,[0,0,0],[1.3,.45,1]);
    r.rotation.z=(rand()-.5)*.4;
    if(i%4===0){mesh(box,stonePale,g,[0,1.1,0],[.45,2.8,.45]);}
    floating.push({object:g,y:g.position.y,phase:rand()*TAU,speed:.15+rand()*.1});
  }

  const halo=new THREE.Group();halo.position.set(0,8.3,-16.1);scene.add(halo);
  const haloDisc=mesh(geo(new THREE.CircleGeometry(3.35,96)),basic(0x173742,.72),halo);
  haloDisc.position.z=-.1;
  torus(3.36,.035,basic(0xffdf94,1,true),halo);
  torus(3.5,.012,basic(0xcdb574,.65),halo);
  torus(3.86,.021,basic(0x99c1ad,.43),halo);
  const haloInner=torus(3.12,.012,basic(0xf3daa2,.55),halo);
  for(let i=0;i<48;i++){
    const a=i*TAU/48;
    const long=i%4===0;
    const x=Math.sin(a),y=Math.cos(a);
    line([[x*3.59,y*3.59,0],[x*(long?3.83:3.68),y*(long?3.83:3.68),0]],0xdac484,.55,halo);
    if(i%12===0){const d=mesh(diamond,basic(0xf4dda3,.65,true),halo,[x*4.03,y*4.03,0],[.07,.15,.035]);d.rotation.z=-a;}
  }
  const haloBloom=mesh(geo(new THREE.PlaneGeometry(13,13)),mat(new THREE.MeshBasicMaterial({
    map:makeGlowTexture(),color:0xb6ab6a,transparent:true,opacity:.16,blending:THREE.AdditiveBlending,depthWrite:false,
  })),halo,[0,0,-.3]);
  function makeGlowTexture(){
    const c=document.createElement('canvas');c.width=c.height=128;
    const g=c.getContext('2d');const grad=g.createRadialGradient(64,64,0,64,64,64);
    grad.addColorStop(0,'rgba(255,255,255,1)');grad.addColorStop(.2,'rgba(255,255,255,.5)');grad.addColorStop(.65,'rgba(255,255,255,.09)');grad.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=grad;g.fillRect(0,0,128,128);const t=new THREE.CanvasTexture(c);textures.add(t);return t;
  }
  const glowTexture=makeGlowTexture();
  // Broad, translucent shafts create volume without screen-space postprocessing.
  const rayMat=basic(0x84e4ce,.025,true);
  for(let i=0;i<5;i++){
    const g=geo(new THREE.CylinderGeometry(.05,1.9,23,6,1,true));
    const m=mesh(g,rayMat,scene,[-12+i*6,8,-8],[1,1,1]);m.rotation.z=-.22;m.rotation.x=.12;
  }

  function makeFeather(lengthValue,width,material){
    const shape=new THREE.Shape();
    shape.moveTo(0,0);shape.quadraticCurveTo(-width*.7,lengthValue*.25,-width*.28,lengthValue*.6);
    shape.quadraticCurveTo(-width*.2,lengthValue*.87,0,lengthValue);
    shape.quadraticCurveTo(width*.7,lengthValue*.53,width*.35,lengthValue*.28);
    shape.quadraticCurveTo(width*.22,lengthValue*.09,0,0);
    return new THREE.Mesh(geo(new THREE.ShapeGeometry(shape,8)),material);
  }
  const featherMat=standard(0xf7f2d9,{side:THREE.DoubleSide,roughness:.42,metalness:.14,emissive:0xa0915b,emissiveIntensity:.13});
  const featherTips=standard(0xaff5df,{side:THREE.DoubleSide,roughness:.38,metalness:.3,emissive:0x69e9d0,emissiveIntensity:.3});
  const blueFeather=standard(0xc5f5ef,{side:THREE.DoubleSide,roughness:.4,emissive:0x5bdecf,emissiveIntensity:.25});

  function character(id){
    const boss=id==='mithos';
    const root=new THREE.Group();scene.add(root);
    const body=new THREE.Group();root.add(body);
    const hue={lloyd:0xb8403b,genis:0x476f9a,colette:0xebdfbf,raine:0x9276b5,mithos:0xf4eedb}[id];
    const cloth=standard(hue,{roughness:.67,metalness:.06});
    const clothDark=standard(new THREE.Color(hue).multiplyScalar(.55),{roughness:.78});
    const head=new THREE.Group();head.position.y=1.9;body.add(head);
    mesh(sphere,skin,head,[0,.13,0],[.37,.4,.34]);
    // Chibi face: small recessed eye sockets, highlights and calm brows.
    for(const side of [-1,1]){
      mesh(smallSphere,eye,head,[side*.12,.16,.304],[.052,.065,.027]);
      mesh(smallSphere,basic(0xffffff),head,[side*.116,.18,.328],[.014,.018,.01]);
    }
    mesh(smallSphere,standard(0xd59278),head,[0,-.01,.333],[.028,.014,.012]);
    const hairColor=id==='lloyd'?0x62392a:((id==='mithos'||id==='colette')?0xe8c472:0xd8e8e5);
    const hairMat=standard(hairColor,{roughness:.65});
    mesh(geo(new THREE.SphereGeometry(1,16,12,0,TAU,0,Math.PI*.58)),hairMat,head,[0,.19,-.02],[.405,.42,.375]);
    for(let i=0;i<8;i++){
      const a=i*TAU/8;
      const lock=mesh(cone,hairMat,head,[Math.sin(a)*.31,.07,Math.cos(a)*.29-.03],[.15,.45,.13]);
      lock.rotation.z=Math.sin(a)*.42;lock.rotation.x=Math.cos(a)*.25;
      if(id==='lloyd'){lock.position.y+=.28;lock.rotation.z+=Math.sin(a)*.3;}
    }
    if(['raine','colette','mithos'].includes(id)){
      mesh(geo(new THREE.CylinderGeometry(.29,.39,.9,10)),hairMat,head,[0,-.3,-.2],[1,1,.45]);
    }
    if(boss){
      torus(.4,.035,gold,head,[0,.24,0],true);
      mesh(diamond,goldGlow,head,[0,.38,.35],[.075,.16,.04]);
    }
    // Torso, sash and boots retain clear silhouette at arena distance.
    const longRobe=id==='raine'||boss;
    mesh(geo(new THREE.CylinderGeometry(.36,.46,.76,10)),cloth,body,[0,1.15,0]);
    mesh(geo(new THREE.CylinderGeometry(.34,.52,longRobe?.92:.48,10)),cloth,body,[0,longRobe?.54:.75,0]);
    mesh(geo(new THREE.CylinderGeometry(.405,.41,.1,12)),gold,body,[0,.92,0]);
    mesh(box,ivory,body,[0,1.25,.365],[.2,.65,.08]);
    for(const side of [-1,1]){
      mesh(cylinder,clothDark,body,[side*.2,.41,0],[.13,.49,.14]);
      mesh(box,boots,body,[side*.21,.13,.09],[.27,.22,.43]);
      const shoulder=mesh(sphere,boss?gold:cloth,body,[side*.46,1.5,0],[.24,.21,.25]);
    }
    // A split cape gives the characters a readable colored back.
    const capeShape=new THREE.Shape();capeShape.moveTo(-.36,1.62);capeShape.lineTo(.36,1.62);capeShape.lineTo(.58,.4);capeShape.lineTo(.05,.24);capeShape.lineTo(0,.49);capeShape.lineTo(-.05,.24);capeShape.lineTo(-.58,.4);capeShape.closePath();
    const cape=mesh(geo(new THREE.ShapeGeometry(capeShape)),mat(new THREE.MeshStandardMaterial({color:boss?0x1b4d55:(id==='colette'?0xf0deb5:hue),side:THREE.DoubleSide,roughness:.75})),body,[0,0,-.32]);
    const arms=[];
    for(const side of [-1,1]){
      const arm=new THREE.Group();arm.position.set(side*.46,1.48,.02);body.add(arm);
      mesh(cylinder,cloth,arm,[0,-.22,0],[.14,.48,.14]);
      mesh(smallSphere,skin,arm,[0,-.5,0],[.13,.14,.13]);
      arm.rotation.z=side*.1; arms.push(arm);
    }
    function sword(arm,light=false){
      const g=new THREE.Group();g.position.set(0,-.49,.05);arm.add(g);
      mesh(box,boots,g,[0,0,0],[.07,.26,.08]);
      mesh(box,gold,g,[0,-.18,0],[.33,.07,.12]);
      mesh(box,light?goldGlow:bladeMat,g,[0,-.74,0],[.12,1.08,.045]);
      mesh(cone,light?goldGlow:bladeMat,g,[0,-1.32,0],[.07,.15,.03]).rotation.z=Math.PI;
      if(light) mesh(box,basic(0xffdc84,.2,true),g,[0,-.78,0],[.24,1.23,.06]);
      return g;
    }
    if(id==='lloyd'){sword(arms[0]);sword(arms[1]);}
    if(boss){sword(arms[1],true);}
    if(id==='genis'){
      const kendama=new THREE.Group();kendama.position.set(0,-.48,.1);arms[1].add(kendama);
      mesh(cylinder,standard(0xb87a4b),kendama,[0,-.2,0],[.065,.75,.065]);
      mesh(cylinder,gold,kendama,[0,.05,0],[.06,.34,.06]).rotation.z=Math.PI/2;
      mesh(smallSphere,standard(0xd6665b),kendama,[.2,.29,0],[.19,.19,.19]);
      line([[0,.12,0],[.2,.2,0],[.2,.29,0]],0xd5be8b,1,kendama);
    }
    if(id==='raine'){
      const staff=new THREE.Group();staff.position.set(0,-.4,.08);arms[1].add(staff);
      mesh(cylinder,gold,staff,[0,.13,0],[.045,2,.045]);
      torus(.23,.055,gold,staff,[0,1.15,0]);
      mesh(diamond,cyanGlow,staff,[0,1.15,0],[.12,.22,.1]);
    }
    if(id==='colette'){
      arms.forEach(arm=>torus(.3,.045,goldGlow,arm,[0,-.56,.12]));
      for(const side of [-1,1]){
        for(let j=0;j<5;j++){
          const f=makeFeather(.9-j*.06,.11,blueFeather);
          f.position.set(side*(.28+j*.09),1.42-j*.03,-.36);f.rotation.z=-side*(.65+j*.13);body.add(f);
        }
      }
    }
    const wingGroups=[];
    if(boss){
      for(let tier=0;tier<3;tier++){
        for(const side of [-1,1]){
          const wing=new THREE.Group();wing.position.set(side*.25,1.7-tier*.12,-.2);body.add(wing);
          const len=[2.7,2.3,1.9][tier];
          for(let j=0;j<9;j++){
            const f=makeFeather(len-j*.075,.18-j*.004,j===8?featherTips:featherMat);
            f.position.set(side*j*.18,j*[.1,.01,-.11][tier],-.08*j);
            f.rotation.z=-side*([.35,.95,1.63][tier]+j*.052);
            f.rotation.y=side*.09;
            wing.add(f);
            // The quill follows the full feather and picks up the gold rim light.
            const quill=mesh(cylinder,goldGlow,f,[0,(len-j*.075)*.45,.014],[.009,(len-j*.075)*.88,.009]);
          }
          wingGroups.push({object:wing,side,tier});
        }
      }
      root.scale.setScalar(1.35);
    } else if(id==='genis') root.scale.setScalar(.88);
    else if(id==='raine') root.scale.setScalar(1.04);
    const shadow=mesh(geo(new THREE.CircleGeometry(boss?1.45:.7,32)),shadowMat,scene,[0,.005,0]);shadow.rotation.x=-Math.PI/2;
    const ringGroup=new THREE.Group();scene.add(ringGroup);
    const ringColor=boss?0xc9a46b:{lloyd:0xea8c76,genis:0x9ecbfb,colette:0xefdd97,raine:0xc8a4eb}[id];
    torus(boss?1.55:.79,.022,basic(ringColor,boss?.34:.5),ringGroup,[0,.025,0],true);
    const selectRing=torus(.96,.032,basic(0xf9e9aa,.9,true),ringGroup,[0,.045,0],true);
    const pointer=mesh(geo(new THREE.ConeGeometry(.12,.24,3)),basic(0xffe3a2),ringGroup,[0,.06,1.1]);pointer.rotation.x=-Math.PI/2;
    const castCircle=new THREE.Group();ringGroup.add(castCircle);castCircle.position.y=.045;
    const castMat=basic(0x9ef6de,.5,true);
    torus(1.05,.025,castMat,castCircle,[0,0,0],true);
    torus(.78,.012,castMat,castCircle,[0,0,0],true);
    for(let j=0;j<6;j++){
      const a=j*TAU/6;
      const b=(j+2)*TAU/6;
      line([[Math.sin(a)*.9,0,Math.cos(a)*.9],[Math.sin(b)*.9,0,Math.cos(b)*.9]],0xbef9df,.6,castCircle);
    }
    const guardMaterial=basic(0x9cdaff,.12,true);
    const guard=mesh(geo(new THREE.SphereGeometry(1.07,20,16)),guardMaterial,root,[0,1.12,0],[1,1.2,1]);
    guard.visible=false;
    const result={root,body,head,arms,cape,wingGroups,shadow,ringGroup,selectRing,pointer,castCircle,castMat,guard,guardMaterial,baseScale:root.scale.x};
    characters.set(id,result);return result;
  }
  ['lloyd','genis','colette','raine','mithos'].forEach(character);

  // Genuine storage-buffer particle compute on capable browsers.
  let computeParticles=null,computeClock=null,particleMesh=null;
  let particleCount=backend==='WebGPU'?8192:1200;
  if(backend==='WebGPU'){
    const buffer=instancedArray(particleCount,'vec3');
    computeClock=uniform(0);
    computeParticles=Fn(()=>{
      const id=instanceIndex;
      const a=hash(id.add(11)).mul(TAU).add(computeClock.mul(.035));
      const radius=hash(id.add(79)).mul(34).add(6);
      const y=fract(hash(id.add(139)).add(computeClock.mul(.017))).mul(31).sub(6);
      buffer.element(id).assign(vec3(cos(a).mul(radius),y,sin(a).mul(radius).sub(11)));
    })().compute(particleCount);
    const pm=mat(new THREE.SpriteNodeMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
    pm.positionNode=buffer.toAttribute();
    pm.colorNode=mix(color(0x7be1d6),color(0xffdea0),hash(instanceIndex.add(8)));
    pm.opacityNode=float(1).sub(smoothstep(float(.07),float(.5),length(uv().sub(.5)))).mul(.48);
    pm.scaleNode=hash(instanceIndex.add(339)).mul(.035).add(.018);
    particleMesh=new THREE.Mesh(geo(new THREE.PlaneGeometry(1,1)),pm);
    particleMesh.count=particleCount;particleMesh.frustumCulled=false;scene.add(particleMesh);
    renderer.compute(computeParticles);
  }else{
    const positions=new Float32Array(particleCount*3);
    for(let i=0;i<particleCount;i++){
      positions[i*3]=(rand()-.5)*85;positions[i*3+1]=rand()*32-5;positions[i*3+2]=(rand()-.65)*85;
    }
    const g=geo(new THREE.BufferGeometry());g.setAttribute('position',new THREE.BufferAttribute(positions,3));
    const m=mat(new THREE.PointsMaterial({color:0xb8dfcb,size:.055,transparent:true,opacity:.62,depthWrite:false,map:glowTexture,blending:THREE.AdditiveBlending}));
    particleMesh=new THREE.Points(g,m);scene.add(particleMesh);
  }
  const sparkMax=1000;
  const sparks=new THREE.InstancedMesh(geo(new THREE.IcosahedronGeometry(.065,0)),basic(0xffffff),sparkMax);
  sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);sparks.frustumCulled=false;sparks.count=0;scene.add(sparks);
  const sparkColor=new THREE.Color();
  function burst(x,z,element='light',count=38,power=1,y=.8){
    const c=ELEMENTS[element]||ELEMENTS.light;
    for(let i=0;i<count&&motes.length<sparkMax;i++){
      const a=rand()*TAU;const r=.5+rand()*2.5;
      motes.push({x,y:y+rand()*.6,z,vx:Math.sin(a)*r*power,vy:(1+rand()*3)*power,vz:Math.cos(a)*r*power,life:.35+rand()*.7,max:1,size:.4+rand()*1.2,color:c,gravity:element==='heal'?-.8:5});
    }
  }
  function effectObject(object,life,animate){
    scene.add(object);temporary.push({object,life,max:life,animate});return object;
  }
  function pulse(x,z,c,r=2,life=.65,y=.08){
    const material=basic(c,.65,true);
    const m=torus(1,.025,material,scene,[x,y,z],true);
    effectObject(m,life,(o,t,p)=>{o.scale.setScalar(.15+p*r);material.opacity=(1-p)*.65;});
    return m;
  }
  function lightColumn(x,z,c,height=8,radius=.5,life=.6){
    const g=new THREE.Group();g.position.set(x,0,z);
    const outerMat=basic(c,.24,true);const coreMat=basic(0xffffff,.48,true);
    const out=mesh(geo(new THREE.CylinderGeometry(radius*.4,radius,height,12,1,true)),outerMat,g,[0,height/2,0]);
    const core=mesh(geo(new THREE.CylinderGeometry(radius*.15,radius*.25,height,8,1,true)),coreMat,g,[0,height/2,0]);
    effectObject(g,life,(o,t,p)=>{o.scale.x=o.scale.z=.6+Math.sin(p*Math.PI)*.7;outerMat.opacity=(1-p)*.24;coreMat.opacity=(1-p)*.45;});
  }
  function bolt(x,z,power=1){
    const g=new THREE.Group();g.position.set(x,0,z);
    const bm=basic(0xd4d6ff,.9,true);
    let last=[0,10*power,0];
    for(let j=1;j<=7;j++){
      const next=[j===7?0:(rand()-.5)*1.6,j===7?.3:10*power*(1-j/7),(rand()-.5)*.7];
      beamBetween(last,next,.045*power,bm,g);last=next;
    }
    effectObject(g,.45,(o,t,p)=>{bm.opacity=(1-p)*.9;});
    lightColumn(x,z,0xa7abff,9*power,.6*power,.45);
  }
  function slash(x,z,angle=0,c=0xffedb9){
    const m=torus(1.1,.05,basic(c,.9,true),scene,[x,1,z],false,Math.PI*1.3);
    m.rotation.set(-.45,angle,.2);
    const material=m.material;
    effectObject(m,.3,(o,t,p)=>{o.rotation.z+=.07;o.scale.setScalar(.65+p*.7);material.opacity=(1-p)*.9;});
  }
  function spellImpact(event){
    const element=event.element||'light';const c=ELEMENTS[element]||ELEMENTS.light;
    const x=event.toX??event.x??0,z=event.toZ??event.z??0;
    const name=(event.name||'').toLowerCase();
    const huge=name.includes('indignation')||name.includes('meteor')||name.includes('unison');
    const power=huge?1.7:1;
    burst(x,z,element,huge?115:40,power);pulse(x,z,c,huge?5:2.2,.75);
    if(element==='lightning'){
      bolt(x,z,power);
      if(huge){bolt(x-1.3,z+.8,1);bolt(x+1.1,z-.7,1);pulse(x,z,0xffffff,5,1);shake=Math.max(shake,.2);}
    }else if(element==='fire'){
      for(let i=0;i<6;i++){
        const a=i*TAU/6;const r=.3+rand();
        const m=mesh(cone,basic(i%2?0xffbd63:0xfc6d45,.72,true),scene,[x+Math.sin(a)*r,1,z+Math.cos(a)*r],[.4,2.5,.4]);
        const mm=m.material;
        effectObject(m,.65+rand()*.2,(o,t,p)=>{o.scale.y=2.5*(1-p);o.position.y=.7+p*2;mm.opacity=(1-p)*.72;});
      }
    }else if(element==='ice'||element==='earth'){
      for(let j=0;j<7;j++){
        const material=standard(c,{roughness:element==='ice' ? .15 : .85,metalness:.25,transparent:true,opacity:.85});
        const a=j*TAU/7;
        const m=mesh(diamond,material,scene,[x+Math.sin(a)*1.1,0,z+Math.cos(a)*1.1],[.25,1.4+rand(),.25]);
        m.rotation.z=Math.sin(a)*.2;
        effectObject(m,.9,(o,t,p)=>{o.position.y=Math.sin(Math.min(1,p*3)*Math.PI/2)*.8;o.scale.y=(1-p)*2;});
      }
    }else if(element==='wind'||element==='water'){
      for(let j=0;j<3;j++){
        const m=torus(.7+j*.3,.035,basic(c,.6,true),scene,[x,.25+j*.7,z],true,TAU*.86);const mm=m.material;
        effectObject(m,.9,(o,t,p)=>{o.rotation.z+=.08;o.position.y+=.014;o.scale.setScalar(1+p*.5);mm.opacity=(1-p)*.6;});
      }
    }else if(element==='heal'){
      lightColumn(x,z,c,4,.65,1);pulse(x,z,c,1.7,.9);
    }else if(element==='physical') slash(x,z,rand()*TAU);
    else lightColumn(x,z,c,7,.45,.55);
  }

  function emit(event){
    if(disposed||!event)return;
    const x=event.x??0,z=event.z??0;
    switch(event.type){
      case 'impact': spellImpact(event);break;
      case 'attack': {
        const tx=event.toX??x,tz=event.toZ??z;
        slash(tx,tz,Math.atan2(tx-x,tz-z));burst(tx,tz,event.element||'physical',16,.6,1.2);break;
      }
      case 'cast': burst(x,z,event.element||'light',18,.32,.15);break;
      case 'damage': if((event.amount||0)>450) burst(x,z,event.target==='mithos'?'light':'physical',12,.5,1.3);break;
      case 'heal': burst(x,z,'heal',25,.4,.3);pulse(x,z,0x81fac4,1.4,.8);break;
      case 'dodge': burst(x,z,'water',12,.4,.25);break;
      case 'phase': pulse(0,-3.5,0xffe7a6,10,1.7);lightColumn(0,-3.5,0xffdaa4,12,1.7,1.3);shake=.12;break;
      case 'stagger': pulse(x,z,0xa2eaff,3,.8);burst(x,z,'ice',65,1.2);break;
      case 'unison': {
        const bx=currentState?.boss.x??0,bz=currentState?.boss.z??-3.5;
        lightColumn(bx,bz,0xffe7a0,16,1.6,1.5);pulse(bx,bz,0xffedbd,10,1.6);burst(bx,bz,'light',180,1.8);bolt(bx,bz,1.5);shake=.22;
        for(const h of currentState?.party||[]){const material=basic(h.color||0xc9e4da,.7,true);const m=beamBetween([h.x,1,h.z],[bx,2,bz],.06,material);effectObject(m,1,(o,t,p)=>material.opacity=(1-p)*.7);}
        break;
      }
      case 'victory': burst(0,-3.5,'light',160,2);pulse(0,0,0xbfffe4,12,2.5);break;
      case 'start': pulse(0,0,0xc2e6b3,12,1.6);break;
    }
  }

  function createHazard(h){
    const g=new THREE.Group();g.position.set(h.x,.035,h.z);scene.add(g);
    const colorValue=h.element==='lightning'?0xd8acff:0xffba81;
    const fill=basic(colorValue,.12,true);
    let plate,progress,edge;
    if(h.type==='line'){
      plate=mesh(geo(new THREE.PlaneGeometry(h.width||2,h.length||20)),fill,g);plate.rotation.x=-Math.PI/2;
      const w=h.width||2,l=h.length||20;
      edge=line([[-w/2,.01,-l/2],[-w/2,.01,l/2],[w/2,.01,l/2],[w/2,.01,-l/2],[-w/2,.01,-l/2]],colorValue,.8,g).material;
      g.rotation.y=h.angle||0;
      progress=mesh(geo(new THREE.PlaneGeometry(w,l)),basic(colorValue,.16,true),g,[0,.012,0]);progress.rotation.x=-Math.PI/2;
    }else{
      edge=basic(colorValue,.74,true);
      const r=h.radius||3,inner=h.type==='ring'?(h.innerRadius||r*.6):0;
      plate=mesh(geo(inner?new THREE.RingGeometry(inner,r,64):new THREE.CircleGeometry(r,64)),fill,g);plate.rotation.x=-Math.PI/2;
      torus(r,.034,edge,g,[0,.015,0],true);
      if(inner)torus(inner,.023,edge,g,[0,.015,0],true);
      progress=torus(r,.018,basic(colorValue,.6,true),g,[0,.02,0],true);
    }
    const entry={group:g,fill,edge,progress,type:h.type};hazards.set(h.id,entry);return entry;
  }
  function removeGroup(object,disposeOwned=false){
    object.removeFromParent();
    // Group-owned resources may be shared by several children (e.g. a bolt).
    // Dispose each exactly once while retaining the scene's common primitives.
    if(disposeOwned){
      const ownedGeometries=new Set(),ownedMaterials=new Set();
      object.traverse(o=>{if(o.isMesh||o.isLine){
        if(o.geometry&&!sharedGeometry(o.geometry))ownedGeometries.add(o.geometry);
        const ms=Array.isArray(o.material)?o.material:[o.material];
        for(const m of ms)if(m&&!sharedMaterials.has(m))ownedMaterials.add(m);
      }});
      for(const g of ownedGeometries){g.dispose();geometries.delete(g);}
      for(const m of ownedMaterials){m.dispose();materials.delete(m);}
    }
  }
  const sharedMaterials=new Set([stone,stoneDark,stonePale,gold,goldGlow,ivory,cyanGlow,shadowMat,skin,boots,eye,bladeMat,featherMat,featherTips,blueFeather,rayMat]);
  const sharedGeometry=g=>[box,sphere,smallSphere,cone,cylinder,diamond].includes(g);

  function resize(){
    const rect=canvas.getBoundingClientRect();viewWidth=Math.max(1,rect.width||innerWidth);viewHeight=Math.max(1,rect.height||innerHeight);
    renderer.setSize(viewWidth,viewHeight,false);camera.aspect=viewWidth/viewHeight;
    const narrow=camera.aspect<1.1;
    camera.fov=narrow?51:43;camera.updateProjectionMatrix();
    camera.position.set(0,narrow?23:19,narrow?34:27.5);
    camera.lookAt(cameraTarget);
  }
  function project(x,y,z){
    projected.set(x,y,z).project(camera);
    return {x:(projected.x*.5+.5)*viewWidth,y:(-.5*projected.y+.5)*viewHeight,visible:projected.z>-1&&projected.z<1&&Math.abs(projected.x)<1.2&&Math.abs(projected.y)<1.2};
  }
  function setQuality(next){
    quality=next==='low'?'low':'high';renderer.setPixelRatio(Math.min(devicePixelRatio||1,quality==='low'?1:1.7));
    if(particleMesh?.isMesh){
      particleMesh.count=quality==='low'?2048:8192;
      computeParticles?.setCount(particleMesh.count);
    }else if(particleMesh?.isPoints){
      particleMesh.geometry.setDrawRange(0,quality==='low'?400:1200);
    }
    resize();
  }
  function animateCharacter(state,selected,dt){
    const c=characters.get(state.id);if(!c)return;
    const boss=state.id==='mithos';
    c.root.position.set(state.x,0,state.z);
    const desired=state.facing||0;
    const angle=Math.atan2(Math.sin(desired-c.root.rotation.y),Math.cos(desired-c.root.rotation.y));
    c.root.rotation.y+=angle*Math.min(1,dt*12);
    const moving=state.moving&&state.alive;
    const bounce=moving?Math.sin(clock*14)*.075:Math.sin(clock*2.1+(boss?0:state.x))*.025;
    c.body.position.y=boss?.35+Math.sin(clock*1.6)*.12:bounce;
    c.body.rotation.z=state.alive?(state.hurt>0?Math.sin(clock*55)*.07:0):1.36;
    c.body.position.y=state.alive?c.body.position.y:.15;
    c.root.scale.setScalar(c.baseScale*(state.alive?1:.88));
    c.head.rotation.x=state.cast?-.08:.025*Math.sin(clock*2);
    c.cape.rotation.x=Math.sin(clock*3.1)*.055+(moving?.18:.04);
    c.arms.forEach((arm,i)=>{
      const sign=i===0?-1:1;
      let rot=moving?Math.sin(clock*13+i*Math.PI)*.5:.08*Math.sin(clock*2+i);
      if(state.attacking>0)rot=-1.25+Math.sin(clock*24+i)*.8;
      if(state.cast)rot=-1.18+Math.sin(clock*3+i)*.08;
      if(state.guarding)rot=-.8;
      arm.rotation.x=rot;
      arm.rotation.z=sign*(state.cast?.42:.12);
    });
    c.shadow.position.set(state.x,.006,state.z);c.shadow.scale.setScalar(state.alive?1:.7);
    c.ringGroup.position.set(state.x,0,state.z);c.ringGroup.visible=state.alive;
    c.selectRing.visible=selected&&!boss;c.pointer.visible=selected&&!boss;
    c.pointer.position.y=.15+Math.sin(clock*3)*.05;
    c.castCircle.visible=!!state.cast;
    if(state.cast){
      c.castCircle.rotation.y=clock*.6;
      c.castCircle.scale.setScalar(1.05+Math.sin(clock*4)*.06);
      c.castMat.color.setHex(ELEMENTS[state.cast.element]||0xc4edcd);
    }
    c.guard.visible=state.guarding&&state.alive;
    c.guardMaterial.opacity=.09+Math.sin(clock*4)*.025;
    for(const w of c.wingGroups){
      w.object.rotation.y=w.side*(.1+Math.sin(clock*1.7+w.tier*.4)*.1);
      w.object.rotation.z=w.side*Math.sin(clock*1.6+w.tier*.45)*.045;
      if(state.phase===3)w.object.rotation.z+=w.side*.12;
    }
    if(boss){
      c.root.visible=state.hp>0||currentState?.status==='ready';
      bossLight.position.set(state.x,4,state.z);
      bossLight.intensity=state.phase===3?100:75;
    }
  }

  function render(state,dt=.016){
    if(disposed)return;
    dt=Math.min(.05,Math.max(0,dt));clock+=dt;currentState=state;
    for(let i=0;i<state.party.length;i++)animateCharacter(state.party[i],state.selected===i,dt);
    animateCharacter(state.boss,false,dt);
    const activeIds=new Set();
    for(const h of state.hazards){
      activeIds.add(h.id);const visual=hazards.get(h.id)||createHazard(h);
      const p=Math.max(0,Math.min(1,1-h.remaining/Math.max(.01,h.duration)));
      visual.fill.opacity=.1+p*.13;visual.edge.opacity=.6+p*.3;
      if(visual.type==='line')visual.progress.scale.x=Math.max(.02,p);
      else visual.progress.scale.setScalar(Math.max(.02,1-p));
    }
    for(const[id,h]of hazards){if(!activeIds.has(id)){removeGroup(h.group,true);hazards.delete(id);}}
    for(let i=temporary.length-1;i>=0;i--){
      const e=temporary[i];e.life-=dt;
      if(e.life<=0){removeGroup(e.object,true);temporary.splice(i,1);continue;}
      e.animate?.(e.object,e.life,1-e.life/e.max);
    }
    for(let i=motes.length-1;i>=0;i--){
      const p=motes[i];p.life-=dt;if(p.life<=0){motes.splice(i,1);continue;}
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=p.gravity*dt;
    }
    for(let i=0;i<motes.length;i++){
      const p=motes[i];
      scratch.position.set(p.x,p.y,p.z);scratch.rotation.set(clock+i,clock*.7+i,clock*1.2);
      scratch.scale.setScalar(Math.min(1,p.life*3)*p.size);scratch.updateMatrix();sparks.setMatrixAt(i,scratch.matrix);
      sparkColor.setHex(p.color);sparks.setColorAt(i,sparkColor);
    }
    sparks.count=motes.length;sparks.instanceMatrix.needsUpdate=true;if(sparks.instanceColor)sparks.instanceColor.needsUpdate=true;
    for(const f of floating){f.object.position.y=f.y+Math.sin(clock*f.speed+f.phase)*.24;f.object.rotation.y+=dt*.015;}
    for(const c of crystals){c.object.position.y=c.y+Math.sin(clock*1.4+c.phase)*.12;c.object.rotation.y=clock*.18+c.phase;}
    haloInner.rotation.z=clock*.017;
    haloBloom.material.opacity=.13+Math.sin(clock*.5)*.025;
    const desiredTarget=new THREE.Vector3(state.status==='ready'?-1.6:0,.45,-1.2);
    cameraTarget.lerp(desiredTarget,Math.min(1,dt*2));
    if(shake>0&&!reduced){cameraTarget.x+=Math.sin(clock*83)*shake*.04;cameraTarget.y+=Math.cos(clock*71)*shake*.04;shake=Math.max(0,shake-dt*.35);}
    camera.lookAt(cameraTarget);
    if(computeParticles){computeClock.value=clock;renderer.compute(computeParticles);}
    else if(particleMesh)particleMesh.rotation.y=clock*.004;
    renderer.render(scene,camera);
  }
  function dispose(){
    if(disposed)return;disposed=true;
    computeParticles?.dispose();
    for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();renderer.dispose();
  }
  resize();
  return {render,emit,resize,project,setQuality,dispose,backend,particleCount};
}
