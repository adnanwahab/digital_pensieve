import * as THREE from './vendor/three.module.min.js';

// The valley is entirely procedural: no network assets are needed to play.
export function createWorld(scene) {
  const world = new THREE.Group();
  world.name = 'Valley of a Thousand Shadows';
  scene.add(world);
  scene.background = new THREE.Color(0xf0c9a7);
  scene.fog = new THREE.Fog(0xe4c7ad, 66, 188);
  const resources = new Set();
  const makeMat = (color, extra = {}) => {
    const material = new THREE.MeshStandardMaterial({ color, roughness: 1, ...extra });
    resources.add(material);
    return material;
  };
  const mats = {
    earth: makeMat(0x8b9670), sand: makeMat(0xb4ad8b), stone: makeMat(0x979a85),
    paleStone: makeMat(0xc0bda1), stoneDark: makeMat(0x676f62), moss: makeMat(0x6c7d50),
    wood: makeMat(0x604b39), woodLight: makeMat(0x94704b), woodDark: makeMat(0x352f2a),
    red: makeMat(0x9d4936), redLight: makeMat(0xc25e3d), roof: makeMat(0x4b5c55),
    roofEdge: makeMat(0x657367), cream: makeMat(0xe3cfa9), gold: makeMat(0xd3a85e),
    warmGlow: makeMat(0xffca6c, { emissive: 0xffa332, emissiveIntensity: 1.2 }),
    seal: makeMat(0xa9dfce, { emissive: 0x5bbba1, emissiveIntensity: 0.6 }),
    leaves: [makeMat(0x596b46), makeMat(0x637b4b), makeMat(0x889057), makeMat(0xb35f3c), makeMat(0xc68147)],
    grass: makeMat(0x68764b, { side: THREE.DoubleSide }),
    bamboo: makeMat(0x596f46), bambooNode: makeMat(0x9aab72),
  };
  const geo = (g) => { resources.add(g); return g; };
  const cylinder = geo(new THREE.CylinderGeometry(1, 1, 1, 8));
  const box = geo(new THREE.BoxGeometry(1, 1, 1));
  const rockGeo = geo(new THREE.DodecahedronGeometry(1, 0));
  const crownGeo = geo(new THREE.IcosahedronGeometry(1, 1));
  const cone = geo(new THREE.ConeGeometry(1, 1, 7));
  const batches = new Map();
  const tmp = new THREE.Object3D();
  let seed = 714;
  function random() { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; }
  function rng(a, b) { return a + (b - a) * random(); }
  function mesh(g, m, x, y, z, sx = 1, sy = 1, sz = 1, parent = world) {
    const item = new THREE.Mesh(g, m);
    item.position.set(x, y, z); item.scale.set(sx, sy, sz);
    item.castShadow = true; item.receiveShadow = true;
    parent.add(item); return item;
  }
  function instance(g, m, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const key = `${g.uuid}:${m.uuid}`;
    let batch = batches.get(key);
    if (!batch) { batch = { g, m, matrices: [] }; batches.set(key, batch); }
    tmp.position.set(x, y, z); tmp.scale.set(sx, sy, sz); tmp.rotation.set(rx, ry, rz); tmp.updateMatrix();
    batch.matrices.push(tmp.matrix.clone());
  }
  function beam(x1, y1, z1, x2, y2, z2, thickness, material, parent = world) {
    const a = new THREE.Vector3(x1, y1, z1), b = new THREE.Vector3(x2, y2, z2);
    const item = mesh(cylinder, material, ...a.clone().add(b).multiplyScalar(0.5).toArray(), thickness, a.distanceTo(b), thickness, parent);
    item.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
    return item;
  }

  // A broad, gently mottled ground avoids a hard horizon under the arena.
  const terrainGeo = geo(new THREE.CircleGeometry(110, 96));
  terrainGeo.rotateX(-Math.PI / 2);
  const terrain = mesh(terrainGeo, mats.earth, 0, -0.075, 0);
  terrain.castShadow = false;
  const colors = [];
  const base = new THREE.Color();
  for (let i = 0; i < terrainGeo.attributes.position.count; i++) {
    base.setHex(i % 5 === 0 ? 0x89936c : i % 3 === 0 ? 0x929b74 : 0x8c966f);
    colors.push(base.r, base.g, base.b);
  }
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  mats.earth.vertexColors = true;
  mats.earth.color.setHex(0xffffff);
  const clearingGeo = geo(new THREE.CircleGeometry(31, 80)); clearingGeo.rotateX(-Math.PI / 2);
  const clearing = mesh(clearingGeo, mats.sand, 0, -0.025, 2, 1.18, 1, 1);
  clearing.castShadow = false;
  const ringGeo = (inner, outer) => { const g = geo(new THREE.RingGeometry(inner, outer, 120)); g.rotateX(-Math.PI / 2); return g; };
  [11.5, 12.1, 15.2].forEach((radius, index) => {
    const ring = mesh(ringGeo(radius, radius + (index === 2 ? .1 : .15)), mats.stoneDark, 0, .015, 0);
    ring.castShadow = false;
  });
  const sealRing = mesh(ringGeo(3.2, 3.27), mats.seal, 0, .026, 0); sealRing.castShadow = false;
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    instance(box, mats.stoneDark, Math.sin(a) * 13.5, .016, Math.cos(a) * 13.5, .14, .025, i % 2 ? .55 : 1.05, 0, a);
  }
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const bar = mesh(box, mats.seal, Math.sin(a) * 2.2, .03, Math.cos(a) * 2.2, .07, .025, .6); bar.rotation.y = a + .25;
  }
  // Worn paving, arranged as paths rather than a regular grid.
  for (let i = 0; i < 26; i++) {
    const z = -34 + i * 1.35;
    if (z > -14) continue;
    for (let side = -1; side <= 1; side++) {
      instance(box, i % 4 ? mats.paleStone : mats.stone, side * 1.4 + rng(-.1, .1), .015, z + rng(-.12, .12), 1.23, .12, 1.12, 0, rng(-.05, .05));
    }
  }
  for (let i = 0; i < 18; i++) {
    const x = -33 + i * 1.3;
    if (x > -14) continue;
    instance(box, mats.stone, x, .025, -12 + Math.sin(i * .2) * 3, 1.15, .13, 1.65, 0, -.3 + rng(-.1, .1));
  }
  // Scattered pebbles and moss at the edge of the clearing.
  for (let i = 0; i < 135; i++) {
    const a = rng(0, Math.PI * 2), r = rng(31, 65), s = rng(.2, 1.1);
    instance(rockGeo, i % 5 ? mats.stone : mats.moss, Math.cos(a) * r, .1 + s * .1, Math.sin(a) * r, s * 1.4, s * .58, s, rng(-.4, .4), rng(0, 6), rng(-.3, .3));
  }

  // A quiet torii frames the far end of the valley.
  const gate = new THREE.Group(); gate.position.set(0, 0, -35); world.add(gate);
  for (const x of [-5.9, 5.9]) {
    mesh(cylinder, mats.paleStone, x, .35, 0, 1.25, .7, 1.25, gate);
    const post = mesh(cylinder, mats.red, x, 4.4, 0, .72, 8.3, .72, gate); post.rotation.z = x < 0 ? -.025 : .025;
    mesh(cylinder, mats.woodDark, x, 1.1, 0, .75, .5, .75, gate);
    mesh(cylinder, mats.gold, x, 7.1, 0, .76, .14, .76, gate);
  }
  mesh(box, mats.red, 0, 6.45, 0, 14.4, .48, .54, gate);
  mesh(box, mats.redLight, 0, 7.95, 0, 15.5, .5, .7, gate);
  const topShape = new THREE.Shape();
  topShape.moveTo(-8.8, .1); topShape.quadraticCurveTo(-5.5, -.45, 0, -.45); topShape.quadraticCurveTo(5.5, -.45, 8.8, .1);
  topShape.lineTo(8.95, .67); topShape.quadraticCurveTo(5.5, .15, 0, .15); topShape.quadraticCurveTo(-5.5, .15, -8.95, .67); topShape.closePath();
  const topGeo = geo(new THREE.ExtrudeGeometry(topShape, {depth: 1.05, bevelEnabled: false, curveSegments: 12}));
  mesh(topGeo, mats.woodDark, 0, 8.55, -.52, 1, 1, 1, gate);
  mesh(box, mats.woodDark, 0, 7, .37, 1.3, 2.1, .15, gate);
  mesh(box, mats.gold, 0, 7, .47, 1.07, 1.79, .08, gate);
  mesh(box, mats.red, 0, 7, .52, .83, 1.54, .05, gate);
  // Plaque uses a small carved emblem, keeping all typography in the UI.
  const emblem = mesh(ringGeo(.21, .28), mats.gold, 0, 7, .57, 1, 1, 1, gate); emblem.rotation.x = Math.PI / 2;
  const ropeCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(-5.8, 6.1, .45), new THREE.Vector3(0, 5.75, .45), new THREE.Vector3(5.8, 6.1, .45)]);
  mesh(geo(new THREE.TubeGeometry(ropeCurve, 24, .065, 5, false)), mats.cream, 0, 0, 0, 1, 1, 1, gate);
  for (const x of [-3.4, -1.2, 1.2, 3.4]) {
    const paper = mesh(box, mats.cream, x, 5.62, .48, .22, .65, .035, gate); paper.rotation.z = .18;
  }

  // Low timber dojo, stacked hipped roofs and individually spaced rail posts.
  const dojo = new THREE.Group(); dojo.position.set(-37, 0, -12); dojo.rotation.y = .38; world.add(dojo);
  mesh(box, mats.stoneDark, 0, .32, 0, 13, .64, 9.5, dojo);
  mesh(box, mats.woodLight, 0, .78, 0, 12.5, .3, 9.1, dojo);
  mesh(box, mats.cream, 0, 3.2, -.55, 10, 4.5, 6.5, dojo);
  for (const x of [-5.2, -2.7, 0, 2.7, 5.2]) {
    mesh(box, mats.woodDark, x, 3.4, 3, .22, 5.1, .24, dojo);
    mesh(box, mats.wood, x, 3.4, -3.7, .24, 5.1, .24, dojo);
  }
  mesh(box, mats.wood, 0, 5.3, 3, 10.6, .28, .3, dojo);
  mesh(box, mats.wood, 0, 1.6, 3.03, 10.6, .2, .25, dojo);
  // Sliding screen slats.
  for (let i = 0; i < 19; i++) mesh(box, mats.woodLight, -4.5 + i * .5, 3.35, 3.035, .055, 3.25, .055, dojo);
  for (const y of [2, 3, 4, 4.9]) mesh(box, mats.woodLight, 0, y, 3.055, 9.7, .05, .045, dojo);
  const roofGeometry = (w, d, height) => {
    const g = new THREE.BufferGeometry();
    const vertices = [
      -w,0,-d, w,0,-d, 0,height,-d*.35, -w,0,-d, 0,height,-d*.35, -w*.2,height,0,
      -w,0,d, 0,height,d*.35, w,0,d, -w,0,d, -w*.2,height,0, 0,height,d*.35,
      -w,0,-d, -w*.2,height,0, -w,0,d, w,0,-d, w,0,d, 0,height,-d*.35,
      w,0,d, 0,height,d*.35, 0,height,-d*.35, 0,height,-d*.35, 0,height,d*.35, -w*.2,height,0,
    ];
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); g.computeVertexNormals(); return geo(g);
  };
  mesh(roofGeometry(7.6, 5.5, 2.1), mats.roof, 0, 5.6, 0, 1, 1, 1, dojo);
  for (const z of [-5.5, 5.5]) mesh(box, mats.roofEdge, 0, 5.65, z, 15.3, .18, .24, dojo);
  mesh(box, mats.woodDark, 0, 7.75, 0, .3, .4, 4.1, dojo);
  for (const x of [-6.1, 6.1]) {
    for (let i = 0; i < 9; i++) mesh(box, mats.woodDark, x, 1.5, -3.5 + i, .12, 1.4, .12, dojo);
    mesh(box, mats.wood, x, 2.1, .5, .16, .15, 8.4, dojo);
  }
  for (let i = 0; i < 3; i++) mesh(box, mats.paleStone, 0, .12 + i * .2, 5.2 - i * .55, 4.5, .22, 1.1, dojo);

  // Trees: all foliage of a color shares one instanced draw call.
  function tree(x, z, size, autumn = false) {
    const height = size * rng(5.1, 7.5), lean = rng(-.7, .7);
    instance(cylinder, mats.wood, x, height * .47, z, size * .34, height, size * .34, 0, rng(0, 6), lean * .05);
    const crownMat = mats.leaves[autumn ? (random() > .4 ? 3 : 4) : Math.floor(random() * 3)];
    for (let j = 0; j < 5; j++) {
      const a = j * 2.4 + rng(-.25, .25), extent = size * rng(1.3, 2.7);
      const bx = x + Math.cos(a) * extent, bz = z + Math.sin(a) * extent;
      const by = height * rng(.75, 1.05);
      const branchA = new THREE.Vector3(x, height * .56, z), branchB = new THREE.Vector3(bx, by, bz);
      tmp.position.copy(branchA).add(branchB).multiplyScalar(.5); tmp.scale.set(size*.13, branchA.distanceTo(branchB), size*.13);
      tmp.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), branchB.sub(branchA).normalize()); tmp.updateMatrix();
      const key = `${cylinder.uuid}:${mats.wood.uuid}`; batches.get(key).matrices.push(tmp.matrix.clone());
      instance(crownGeo, crownMat, bx, by + size * .9, bz, size * rng(1.8, 2.6), size * rng(1, 1.6), size * rng(1.6, 2.4), rng(-.2, .2), rng(0, 6));
      instance(crownGeo, crownMat, bx - size*.7, by + size * .4, bz + size*.8, size * 1.6, size * .85, size * 1.5, 0, rng(0, 6));
    }
    for (let j = 0; j < 3; j++) {
      const a = j * Math.PI * 2 / 3;
      instance(rockGeo, mats.wood, x + Math.sin(a) * size * .35, .16, z + Math.cos(a) * size * .35, size * .45, .25 * size, .7 * size, 0, a);
    }
  }
  for (let i = 0; i < 46; i++) {
    const a = i / 46 * Math.PI * 2 + rng(-.05, .05), r = rng(49, 72);
    if (Math.abs(Math.cos(a) * r) < 12 && Math.sin(a) < 0) continue;
    tree(Math.cos(a) * r, Math.sin(a) * r, rng(.75, 1.5), i % 5 < 2);
  }
  tree(26, -25, 1.5, true); tree(-23, 28, 1.4, true); tree(34, 18, 1.1, false);
  for (let i = 0; i < 36; i++) {
    const x = 40 + rng(-5, 8), z = -26 + rng(-12, 9), h = rng(5, 10);
    instance(cylinder, mats.bamboo, x, h/2, z, .12, h, .12, 0, 0, rng(-.08, .08));
    for (let j = 1; j < h; j += 1.3) instance(cylinder, mats.bambooNode, x, j, z, .15, .08, .15);
    for (let j = 0; j < 3; j++) instance(crownGeo, mats.leaves[0], x + rng(-.9, .9), h - j * .7, z + rng(-.9, .9), 1.4, .19, .55, rng(-.4,.4), rng(0,6));
  }
  // Tall grass and fern silhouettes add a softer edge to the bare battle ground.
  const grassGeo = geo(new THREE.BufferGeometry());
  grassGeo.setAttribute('position', new THREE.Float32BufferAttribute([-.22,0,0, .04,.8,.04, .22,0,0, 0,0,-.2, .03,.7,.05, 0,0,.2],3));
  grassGeo.computeVertexNormals();
  for (let i = 0; i < 450; i++) {
    const a = rng(0, Math.PI * 2), r = rng(33, 64), s = rng(.4, 1.2);
    instance(grassGeo, mats.grass, Math.cos(a)*r, .01, Math.sin(a)*r, s, s, s, 0, rng(0,6));
  }

  // Lanterns, training targets, and cloth standards mark the playable perimeter.
  const lanternGlow = [];
  function lantern(x, z, height = 2.8) {
    instance(box, mats.stoneDark, x, .18, z, 1, .36, 1);
    instance(cylinder, mats.woodDark, x, height*.42, z, .14, height*.8, .14);
    instance(box, mats.woodDark, x, height-.55, z, .88, .12, .88);
    instance(box, mats.warmGlow, x, height-.15, z, .57, .65, .57);
    instance(box, mats.woodDark, x, height+.24, z, .9, .12, .9);
    instance(cone, mats.roof, x, height+.48, z, .72, .5, .72, 0, Math.PI/4);
    for (const dx of [-.31,.31]) for (const dz of [-.31,.31]) instance(box, mats.woodDark, x+dx, height-.15, z+dz, .055,.75,.055);
  }
  [[-7.7,-28],[7.7,-28],[-7.7,-40],[7.7,-40],[-30,-5],[-43,-5],[28,20],[-26,23]].forEach(([x,z])=>lantern(x,z));
  // Two restrained lights lend warmth without multiplying render cost.
  for (const x of [-7.7,7.7]) { const light = new THREE.PointLight(0xffb24b, 3, 9, 2); light.position.set(x, 2.5, -28); world.add(light); lanternGlow.push(light); }
  for (const [x,z,yaw] of [[22,-13,.2],[26,-9,.5],[-24,-4,-.4]]) {
    instance(cylinder, mats.wood, x, 1.3, z, .19, 2.6, .19);
    const target = mesh(geo(new THREE.CylinderGeometry(.65,.65,.2,16)), mats.woodLight, x, 2.4, z); target.rotation.set(Math.PI/2, 0, yaw);
    for (const rad of [.2,.42]) { const ring = mesh(geo(new THREE.TorusGeometry(rad,.025,4,24)), mats.woodDark,x,2.4,z+.12); ring.rotation.y=yaw; }
    instance(box, mats.woodDark, x, .15, z, 1.1,.3,.9);
  }
  const banners = [];
  for (const [x,z,angle] of [[-17,-24,-.2],[17,-24,.2],[-29,17,-.2],[30,10,.2]]) {
    instance(cylinder,mats.woodDark,x,3.5,z,.08,7,.08);
    const clothGeo = geo(new THREE.PlaneGeometry(1.8,4.6,5,12));
    const cloth = mesh(clothGeo,mats.red,x+.95,4.2,z,1,1,1); cloth.material.side=THREE.DoubleSide; cloth.rotation.y=angle;
    const originals = clothGeo.attributes.position.array.slice(); banners.push({cloth,originals,phase:rng(0,6)});
    instance(box,mats.woodDark,x+.95,6.52,z,2.15,.08,.1,0,angle);
    const medallion = mesh(geo(new THREE.TorusGeometry(.39,.07,4,24)), mats.gold,x+.95,4.8,z+.03); medallion.rotation.y=angle;
  }

  // Jagged layered mountains make a hand-shaped valley silhouette.
  function mountainRing(radius, count, minHeight, maxHeight, color, offset) {
    const vertices = [], colorArray = [], c1 = new THREE.Color(color), c2 = c1.clone().multiplyScalar(.87);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + offset, b = ((i+1) / count) * Math.PI * 2 + offset;
      const mid = (a+b)/2, h = rng(minHeight,maxHeight), peakRadius = radius + rng(-7,7);
      const p1 = [Math.cos(a)*radius,-.2,Math.sin(a)*radius];
      const p2 = [Math.cos(b)*radius,-.2,Math.sin(b)*radius];
      const peak = [Math.cos(mid)*peakRadius,h,Math.sin(mid)*peakRadius];
      const ridge = [Math.cos(mid-.025)*(peakRadius-1),h*.55,Math.sin(mid-.025)*(peakRadius-1)];
      vertices.push(...p1,...peak,...ridge,...ridge,...peak,...p2,...p1,...ridge,...p2);
      for (let j=0;j<9;j++) {const c=j<3?c1:c2;colorArray.push(c.r,c.g,c.b);}
    }
    const g=geo(new THREE.BufferGeometry());g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colorArray,3));g.computeVertexNormals();
    const m=makeMat(0xffffff,{vertexColors:true,flatShading:true,side:THREE.DoubleSide});
    const mountains=mesh(g,m,0,0,0);mountains.castShadow=false;
  }
  mountainRing(143,26,24,52,0xa5a694,.1);
  mountainRing(102,25,12,36,0x929a7c,0);
  // Chunky closer cliff faces and mossy ledges.
  for(let i=0;i<24;i++) {
    const a=i/24*Math.PI*2,r=rng(75,88),h=rng(4,13);
    if(Math.sin(a)<-.9)continue;
    instance(rockGeo,mats.stoneDark,Math.cos(a)*r,h*.25,Math.sin(a)*r,rng(6,11),h,rng(5,9),0,rng(0,6));
    instance(rockGeo,mats.moss,Math.cos(a)*r,h*.78,Math.sin(a)*r,rng(5,8),1.2,rng(4,7),0,rng(0,6));
  }

  // Commit every static repeated shape to a small set of instanced meshes.
  for (const batch of batches.values()) {
    const instanced = new THREE.InstancedMesh(batch.g,batch.m,batch.matrices.length);
    batch.matrices.forEach((matrix,index)=>instanced.setMatrixAt(index,matrix));
    instanced.castShadow=true;instanced.receiveShadow=true;world.add(instanced);
  }

  const leafCount=100,leafPositions=new Float32Array(leafCount*3),leafVelocity=[];
  for(let i=0;i<leafCount;i++) {
    leafPositions[i*3]=rng(-48,48);leafPositions[i*3+1]=rng(.5,15);leafPositions[i*3+2]=rng(-48,48);
    leafVelocity.push(rng(.3,.9));
  }
  const leafGeo=geo(new THREE.BufferGeometry());leafGeo.setAttribute('position',new THREE.BufferAttribute(leafPositions,3));
  const leafMat=new THREE.PointsMaterial({color:0xeab677,size:.1,transparent:true,opacity:.7,depthWrite:false});resources.add(leafMat);
  const leaves=new THREE.Points(leafGeo,leafMat);world.add(leaves);

  return {
    group:world,
    update(dt,time=0) {
      for(const {cloth,originals,phase} of banners) {
        const position=cloth.geometry.attributes.position;
        for(let i=0;i<position.count;i++) {
          const y=originals[i*3+1];const amount=(2.3-y)/4.6;
          position.array[i*3+2]=Math.sin(time*2.1+originals[i*3]*2.2+phase+amount*3)*.19*amount;
        }
        position.needsUpdate=true;
      }
      for(let i=0;i<leafCount;i++) {
        leafPositions[i*3]+=dt*(.5+Math.sin(time*.3+i)*.2);
        leafPositions[i*3+1]-=dt*leafVelocity[i];
        leafPositions[i*3+2]+=dt*Math.sin(time*.5+i)*.3;
        if(leafPositions[i*3+1]<.1){leafPositions[i*3+1]=14;leafPositions[i*3]=rng(-48,48);}
        if(leafPositions[i*3]>50)leafPositions[i*3]=-50;
      }
      leafGeo.attributes.position.needsUpdate=true;
      lanternGlow.forEach((light,i)=>light.intensity=3+Math.sin(time*3.2+i)*.2);
    },
    dispose() {scene.remove(world);for(const resource of resources)resource.dispose();}
  };
}
