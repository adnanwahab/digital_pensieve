import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

// A fully procedural set: every mesh, sign, skyline and prop lives in this module.
export function createOffice(scene) {
  const root = new THREE.Group();
  root.name = 'Voss & Vale — Floor 42';
  scene.add(root);
  const colliders = [], npcs = [], interactables = [], props = [];
  const animated = [], glowMaterials = [], memoryGhosts = [];
  const v = new THREE.Vector3();
  let memoryActive = false, memoryTime = 0;
  let seed = 3417;
  function random() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
  const mat = (color, roughness = .65, metalness = .05, extra = {}) => new THREE.MeshStandardMaterial({color, roughness, metalness, ...extra});
  const M = {
    floor: mat('#192122', .29, .2), walnut: mat('#35291e', .53, .08), woodEdge: mat('#6d4c2a', .44, .15),
    black: mat('#111a1d', .42, .45), dark: mat('#1a292d', .57, .3), stone: mat('#313b3e', .7, .1),
    gold: mat('#c6984b', .3, .8), brass: mat('#795934', .37, .7), leather: mat('#29302d', .83, .04),
    paper: mat('#c5c3ac', .9), warm: mat('#caa371', .55), white: mat('#d8dfd8', .7),
    teal: mat('#1cbfca', .25, .55), glass: new THREE.MeshPhysicalMaterial({color:'#477e87',transparent:true,opacity:.13,roughness:.12,metalness:.08,side:THREE.DoubleSide,depthWrite:false}),
    amber: mat('#ffbd60', .3, .15, {emissive:'#ffad3c',emissiveIntensity:2.3}),
    cyan: mat('#73eef2', .25, .15, {emissive:'#20c2df',emissiveIntensity:2.5}),
    green: mat('#224a38', .84), leafLight: mat('#4d6c45', .83), soil:mat('#25241b',1),
    rug: mat('#213536', .98), red:mat('#ab493a',.6), plum:mat('#504854',.7),
  };
  function box(w,h,d,x,y,z,material=M.black,parent=root,solid=false) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; parent.add(m);
    if (solid) colliders.push({position:[x,y,z],size:[w,h,d]});
    return m;
  }
  function cylinder(r1,r2,h,x,y,z,material=M.black,parent=root,n=32){
    const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,n),material);
    m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
  }
  function sphere(r,x,y,z,material,parent=root,ws=16,hs=12){
    const m=new THREE.Mesh(new THREE.SphereGeometry(r,ws,hs),material);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;
  }
  function ring(r,t,x,y,z,material,parent=root){
    const m=new THREE.Mesh(new THREE.TorusGeometry(r,t,10,72),material);m.rotation.x=Math.PI/2;m.position.set(x,y,z);parent.add(m);return m;
  }
  function line(points,color='#8c693d',parent=root,opacity=1){
    const g = new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(...p)));
    const m = new THREE.Line(g,new THREE.LineBasicMaterial({color,transparent:opacity<1,opacity}));parent.add(m);return m;
  }
  function textTexture(text,sub='',color='#e2bc78',bg=null,w=1024,h=256){
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const ctx=c.getContext('2d');
    if(bg){ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);}
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle=color;ctx.font=`500 ${sub?64:72}px Arial`;ctx.fillText(text,w/2,sub?h*.39:h*.5,w*.92);
    if(sub){ctx.fillStyle='#9da7a4';ctx.font='26px monospace';ctx.fillText(sub,w/2,h*.75,w*.92);}
    const tx=new THREE.CanvasTexture(c);tx.colorSpace=THREE.SRGBColorSpace;return tx;
  }
  function sign(text,sub,x,y,z,w=4,h=1,rotation=0,color='#e6be78',parent=root){
    const tx=textTexture(text,sub,color);
    const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tx,transparent:true,side:THREE.DoubleSide,depthWrite:false}));
    m.position.set(x,y,z);m.rotation.y=rotation;parent.add(m);return m;
  }
  function light(color,intensity,position,distance=14,decay=1.7){
    const l=new THREE.PointLight(color,intensity,distance,decay);l.position.set(...position);root.add(l);return l;
  }
  function collider(position,size){colliders.push({position,size});}

  // Midnight city seen from a forty-second-floor legal practice.
  scene.background=new THREE.Color('#101a24');
  scene.fog=new THREE.FogExp2('#152027',.012);
  const hemisphere=new THREE.HemisphereLight('#b6d2e1','#373221',2.05);root.add(hemisphere);
  const moon=new THREE.DirectionalLight('#96bfd8',1.15);moon.position.set(-8,15,-16);root.add(moon);
  const warmKey=new THREE.DirectionalLight('#ffcb8b',2.1);warmKey.position.set(5,10,10);warmKey.castShadow=true;
  warmKey.shadow.mapSize.set(1024,1024);warmKey.shadow.camera.left=-17;warmKey.shadow.camera.right=17;warmKey.shadow.camera.top=17;warmKey.shadow.camera.bottom=-17;warmKey.shadow.camera.near=.5;warmKey.shadow.camera.far=45;warmKey.shadow.bias=-.001;root.add(warmKey);
  light('#ffc477',17,[6,3.7,3],14);light('#eac492',15,[-8,3.7,-7],14);const basinLight=light('#22d7ed',15,[0,2,-7],13);light('#65bbd2',10,[9,3,-13],10);
  const city=new THREE.Group();root.add(city);
  const winData=[];
  const cityMaterials=[mat('#182b36',.9,.2),mat('#203039',.9,.2)];
  for(let i=0;i<56;i++){
    const x=-54+(i%19)*5.9+random()*1.5, z=-25-Math.floor(i/19)*12-random()*4;
    const h=6+random()*30, w=2.5+random()*2.5, d=3+random()*3;
    const b=box(w,h,d,x,-14+h/2,z,cityMaterials[i%3?0:1],city);
    if(i%4===0)box(w+.12,.08,d+.12,x,-14+h,z,M.cyan,city);
    const cols=Math.floor(w/.55),rows=Math.floor(h/.85);
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++)if(random()>.36)winData.push({x:x-w/2+.32+col*.55,y:-13.6+row*.85,z:z+d/2+.025,color:random()>.43?'#5c9eae':'#b69762',sx:.17+random()*.18});
  }
  const windows=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color:'#ffffff'}),winData.length);
  const dummy=new THREE.Object3D();
  winData.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.scale.set(p.sx,.31,1);dummy.updateMatrix();windows.setMatrixAt(i,dummy.matrix);windows.setColorAt(i,new THREE.Color(p.color));});city.add(windows);
  const billboard=sign('YOUR MEMORY. OUR MARGIN.','MNEMOSYNE / NEVER FORGET TO SUBSCRIBE',18,6.4,-28,9,2.2,0,'#65d5db',city);
  const aircraft=[];
  for(let i=0;i<6;i++){const g=new THREE.Group();box(.5,.06,.12,0,0,0,M.dark,g);sphere(.045,.26,0,0,M.amber,g,8,6);sphere(.045,-.26,0,0,M.cyan,g,8,6);g.position.set(-28+i*11,2+i*.8,-23-i*2);city.add(g);aircraft.push(g);}

  // Architecture: warm walnut, dark stone, gold structural lines.
  box(28,.3,32,0,-.15,-2,M.floor,root,true);
  const ceiling=box(28,.22,32,0,5.12,-2,M.dark);
  ceiling.castShadow=false;ceiling.userData.skipBatch=true;
  collider([0,5.15,-2],[28,.3,32]);
  collider([-14.05,2.5,-2],[.3,5,32]);collider([14.05,2.5,-2],[.3,5,32]);collider([0,2.5,-18.05],[28,5,.3]);collider([0,2.5,14.05],[28,5,.3]);
  box(28,1.2,.25,0,.6,-18,M.walnut);box(.25,1.2,32,-14,.6,-2,M.walnut);box(.25,1.2,32,14,.6,-2,M.walnut);
  box(28,5,.3,0,2.5,14,M.walnut);
  for(let x=-14;x<=14;x+=3.5){box(.12,5,.15,x,2.5,-17.91,M.black);box(.025,4.55,.035,x-.09,2.4,-17.81,M.brass);}
  for(let z=-18;z<14;z+=4){box(.15,5,.12,-13.9,2.5,z,M.black);box(.15,5,.12,13.9,2.5,z,M.black);}
  for(let side of [-1,1])box(.02,3.7,31.5,13.83*side,3,-2,M.glass);
  box(27.8,3.7,.02,0,3,-17.83,M.glass);
  for(let z of [-17.8,-9,-1,7,13.7])box(27.8,.16,.22,0,4.98,z,M.black);
  for(let x of [-12,12])for(let z of [-12,-2,8]){
    box(.55,5,.55,x,2.5,z,M.black,root,true);box(.035,4.2,.035,x-.3,2.35,z+.3,M.amber);
  }
  // Floor seams and a route to the memory instrument.
  for(let x=-14;x<=14;x+=2)box(.016,.007,32,x,.007,-2,M.brass);
  for(let z=-18;z<=14;z+=2)box(28,.007,.016,0,.007,z,M.brass);
  for(let x of [-2.2,2.2])box(.035,.009,20,x,.011,-2,M.gold);
  for(let z of [8,4,0,-4]){
    const a=box(.56,.012,.035,-.2,.02,z,M.amber);a.rotation.y=-.5;
    const b=box(.56,.012,.035,.2,.02,z,M.amber);b.rotation.y=.5;
  }
  const welcome=sign('VOSS & VALE','PSYCHIC COUNSEL • DISCRETION IS BILLABLE',0,3.45,13.79,8,1.5,Math.PI);
  // Lobby illuminated brand wall and reception.
  box(8.2,3.1,.22,8,1.55,1.3,M.walnut,root,true);
  for(let x=4.1;x<12;x+=.24)box(.035,3.1,.03,x,1.55,1.44,M.woodEdge);
  sign('VOSS & VALE','ATTORNEYS AT MIND',8,2.25,1.48,6.5,1.3);
  box(5.8,.93,1.45,7.5,.465,4.15,M.dark,root,true);
  box(6,.14,1.68,7.5,1,4.15,M.walnut,root,true);
  box(5.8,.05,.025,7.5,.83,4.89,M.amber);
  box(.07,.7,.03,4.72,.43,4.89,M.brass);
  for(let x of [5.6,6.2,6.8,7.4,8,8.6,9.2])box(.028,.64,.025,x,.42,4.89,M.brass);
  sign('PLEASE THINK QUIETLY','RECEPTION / MIND YOUR OWN BUSINESS',7.5,.48,4.905,4.2,.64);
  // Reception monitor and desk lamp.
  box(.12,.32,.13,9.2,1.25,3.98,M.black);box(1.04,.66,.06,9.2,1.67,3.99,M.black);box(.92,.54,.012,9.2,1.67,4.03,M.teal);
  sign('ALL THOUGHTS RECORDED','except the useful ones',9.2,1.67,4.043,.84,.32);
  cylinder(.18,.2,.04,5.2,1.1,3.9,M.brass);box(.035,.56,.035,5.2,1.39,3.9,M.gold);box(.55,.06,.16,5.43,1.67,3.9,M.black);box(.47,.015,.12,5.43,1.63,3.9,M.amber);

  // Conversation area and library, open to the central aisle.
  box(7.8,.02,8.8,-8.7,.026,-6.5,M.rug);
  for(let x of [-12.45,-4.95])box(.035,.01,8.5,x,.045,-6.5,M.gold);
  box(5.2,.15,4.2,-8.65,.93,-6.8,M.walnut,root,true);
  box(4.8,.08,3.8,-8.65,.82,-6.8,M.brass);
  for(let x of [-10.6,-6.7])for(let z of [-8.2,-5.4])box(.15,.82,.15,x,.41,z,M.black);
  collider([-8.65,.47,-6.8],[5.2,.94,4.2]);
  function chair(x,z,angle=0){
    const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=angle;root.add(g);
    box(.75,.14,.75,0,.52,0,M.leather,g);box(.75,.75,.12,0,.91,-.34,M.leather,g);
    for(let side of [-1,1]){box(.05,.38,.05,side*.34,.22,.27,M.black,g);box(.05,.38,.05,side*.34,.22,-.27,M.black,g);box(.07,.08,.58,side*.43,.74,0,M.gold,g);box(.05,.2,.05,side*.43,.64,.2,M.black,g);}
    collider([x,.48,z],[.8,.96,.8]);return g;
  }
  for(let z of [-8,-6]){chair(-12,z,-Math.PI/2);chair(-5.3,z,Math.PI/2);}
  chair(-8.6,-9.7,0);chair(-8.6,-3.85,Math.PI);
  // A little scale of justice that has clearly chosen the higher invoice.
  cylinder(.28,.32,.05,-9.9,1.04,-6.6,M.brass);box(.04,.67,.04,-9.9,1.39,-6.6,M.gold);
  const cross=box(.9,.035,.035,-9.9,1.7,-6.6,M.gold);cross.rotation.z=-.1;
  for(let side of [-1,1]){line([[-9.9+side*.38,1.7-side*.04,-6.6],[-9.9+side*.38,1.41-side*.04,-6.6]],'#b58d4a');const pan=cylinder(.2,.11,.04,-9.9+side*.38,1.38-side*.04,-6.6,M.gold);}
  sign('LITIGATION LOUNGE','DO NOT CONFUSE CONFIDENCE WITH EVIDENCE',-8.5,3.6,-12.7,6.2,.85);
  // Bookshelves sit against the far-left wall, not across the walkway.
  const bookMaterials=['#334d4e','#766047','#34424c','#7b4f44','#a39167'].map(c=>mat(c));
  for(let zc of [-13,-.2]){
    box(.45,2.9,3.8,-13.35,1.45,zc,M.walnut,root,true);
    for(let y of [.25,.85,1.45,2.05,2.65]){
      box(.66,.055,3.9,-13.15,y,zc,M.brass);
      for(let j=0;j<16;j++){
        const z=zc-1.7+j*.215,h=.27+random()*.19;
        const book=box(.37,h,.12+random()*.05,-13.03,y+h/2+.035,z,bookMaterials[j%5]);
        box(.012,.012,.11,-12.835,y+h*.8,z,M.gold);
      }
    }
  }
  sign('THOUGHT CRIMES','A VERY LONG SECTION',-12.93,3.22,-.2,2.9,.6,Math.PI/2);
  // Frameless glass enclosure around archives; broad doorway left clear.
  box(.035,3.5,7.6,4.65,1.75,-12.2,M.glass);
  box(.055,.05,7.6,4.65,3.5,-12.2,M.gold);
  box(8.2,.05,.05,8.8,3.5,-8.35,M.gold);
  box(1.3,3.5,.035,12.2,1.75,-8.35,M.glass);
  sign('MEMORY ARCHIVE','NO FOOD. NO FLASH. NO FALSE MEMORIES.',9.2,3.1,-8.3,5.3,.78);
  for(let x of [7,9.1,11.2]){
    box(1.65,2.95,.8,x,1.475,-16.7,M.black,root,true);
    for(let y=.35;y<2.8;y+=.33){box(1.43,.2,.04,x,y,-16.27,M.dark);box(.15,.04,.02,x+.48,y,-16.24,y>2?M.amber:M.cyan);box(.45,.025,.02,x-.2,y,-16.24,M.brass);}
    box(1.6,.06,.1,x,3.01,-16.6,M.cyan);
  }
  box(3.5,.12,1.25,9.5,.93,-11.7,M.black,root,true);box(2.9,.8,.8,9.5,.4,-11.7,M.walnut,root,true);
  box(2,.05,.65,9.5,1.03,-11.7,M.teal,root,true);
  sign('CUSTODY LOG / 42-A','TWELVE SECONDS UNACCOUNTED FOR',9.5,1.075,-11.7,2,.62,-Math.PI/2).rotation.set(-Math.PI/2,0,0);
  // Back wall acoustic baffles, tiny jokes, and a locked-looking elevator.
  box(4.3,3.35,.2,-8.7,1.68,-17.8,M.black);box(1.95,3.1,.06,-9.73,1.55,-17.66,M.stone);box(1.95,3.1,.06,-7.67,1.55,-17.66,M.stone);
  box(.04,3.1,.03,-8.7,1.55,-17.61,M.gold);sign('42','LEGAL / MOSTLY',-8.7,3.64,-17.7,2,.6);
  sign('I SAW THAT THOUGHT.','— HUMAN RESOURCES',-3.8,2.6,-17.7,3.3,.8);

  // Suspended luminaires rhythmically frame the room.
  for(let z of [7,-1,-11])for(let x of [-8,0,8]){
    for(let dx of [-1.05,1.05])box(.013,.65,.013,x+dx,4.6,z,M.brass);
    box(2.6,.12,.3,x,4.24,z,M.black);box(2.4,.025,.23,x,4.16,z,M.amber);
  }
  function plant(x,z,scale=1){
    const g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(scale);root.add(g);
    cylinder(.3,.22,.48,0,.24,0,M.black,g);ring(.29,.025,0,.49,0,M.brass,g);cylinder(.25,.25,.02,0,.49,0,M.soil,g);
    for(let i=0;i<9;i++){
      const a=i*2.4,r=.25+random()*.3,h=.75+random()*.65;
      const tip=[Math.cos(a)*r,h,Math.sin(a)*r];line([[0,.45,0],tip],'#355d3c',g);
      const leaf=sphere(.22,...tip,i%2?M.green:M.leafLight,g,8,6);leaf.scale.set(.48,1.7,.9);leaf.rotation.z=Math.cos(a)*.65;leaf.rotation.x=Math.sin(a)*.65;
    }
    collider([x,.35*scale,z],[.62*scale,.7*scale,.62*scale]);
  }
  for(let p of [[-11,9,1.6],[11.5,8,1.7],[-2.8,-15.3,1.3],[3,-15.5,1.3],[12.8,-6,1.25]])plant(...p);
  // Lobby lounge furniture and a useful pile of improvised legal arguments.
  function sofa(x,z,rotation){
    const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=rotation;root.add(g);
    box(3,.4,1,0,.43,0,M.leather,g);box(3,.75,.25,0,.77,-.48,M.leather,g);
    for(let side of [-1,1])box(.23,.54,1.1,side*1.46,.65,0,M.leather,g);
    for(let i=-1;i<=1;i++)box(.88,.08,.78,i*.94,.68,.02,M.walnut,g);
    collider([x,.55,z],rotation===0?[3.1,1.1,1.15]:[1.15,1.1,3.1]);
  }
  sofa(-8,8,0);sofa(-11,5.3,Math.PI/2);
  box(3.1,.1,1.8,-7.6,.64,5.4,M.walnut,root,true);box(2.8,.6,1.5,-7.6,.3,5.4,M.black,root,true);
  box(2.9,.02,1.6,-7.6,.703,5.4,M.dark,root,true);
  sign('THROW THE BOOK AT THEM.','LITERALLY. WE HAVE INSURANCE.',-8.4,2.1,13.77,4.8,1,Math.PI);

  // Batch only the completed static set. Everything constructed below this point
  // (Pensieve, clues, props, characters and memories) keeps its original objects.
  // Aircraft and transparent signs/glass are also deliberately left independent.
  const movingEarlyMeshes=new Set();
  aircraft.forEach(g=>g.traverse(o=>movingEarlyMeshes.add(o)));
  root.updateMatrixWorld(true);
  const inverseRoot=new THREE.Matrix4().copy(root.matrixWorld).invert();
  const staticGroups=new Map();
  root.traverse(mesh=>{
    if(!mesh.isMesh||mesh.isInstancedMesh||mesh.userData.skipBatch||movingEarlyMeshes.has(mesh))return;
    const material=mesh.material;
    if(Array.isArray(material)||material.transparent||material.map)return;
    const key=material.uuid;
    if(!staticGroups.has(key))staticGroups.set(key,[]);
    staticGroups.get(key).push(mesh);
  });
  const staticBatchStats={sourceMeshes:0,batches:0};
  for(const meshes of staticGroups.values()){
    if(meshes.length<2)continue;
    const material=meshes[0].material;
    const geometries=meshes.map(mesh=>{
      const geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
      geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverseRoot,mesh.matrixWorld));
      return geometry;
    });
    const geometry=mergeGeometries(geometries,false);
    geometries.forEach(g=>g.dispose());
    if(!geometry)continue;
    geometry.computeBoundingSphere();
    const batch=new THREE.Mesh(geometry,material);
    batch.name='Static architecture / '+material.color.getHexString();
    const decorative=material===M.amber||material===M.cyan||material===M.gold||material===M.brass;
    const background=cityMaterials.includes(material);
    batch.castShadow=!decorative&&!background&&material!==M.floor;
    batch.receiveShadow=!decorative&&!background;
    for(const mesh of meshes){mesh.removeFromParent();mesh.geometry.dispose();}
    root.add(batch);
    staticBatchStats.sourceMeshes+=meshes.length;staticBatchStats.batches++;
  }
  root.userData.staticBatching=staticBatchStats;

  // Pensieve: a recessed, luminous memory surface inside a brass instrument.
  cylinder(2.05,2.18,.13,0,.065,-7,M.black);
  ring(2.04,.035,0,.14,-7,M.gold);
  cylinder(1.12,1.45,.52,0,.4,-7,M.dark);
  cylinder(1.5,1.18,.25,0,.78,-7,M.black);
  ring(1.48,.075,0,.91,-7,M.gold);
  const liquidMaterial=new THREE.MeshStandardMaterial({color:'#0a5967',metalness:.65,roughness:.12,emissive:'#10bacf',emissiveIntensity:.7,transparent:true,opacity:.9});
  cylinder(1.38,1.38,.025,0,.91,-7,liquidMaterial);
  const pgroup=new THREE.Group();pgroup.position.set(0,.9,-7);root.add(pgroup);
  const rings=[];
  for(let i=0;i<4;i++){
    const r=ring(.3+i*.24,.009,0,.04+i*.12,0,M.cyan,pgroup);r.rotation.x=Math.PI/2+i*.07;rings.push(r);
  }
  const brain=new THREE.Group();brain.position.set(0,1.85,-7);root.add(brain);
  const orbMat=new THREE.MeshStandardMaterial({color:'#54e3ea',emissive:'#08a2c0',emissiveIntensity:1.3,transparent:true,opacity:.52,wireframe:true});
  const core=sphere(.52,0,0,0,orbMat,brain,12,10);core.scale.set(1.05,.85,.75);
  for(let side of [-1,1]){
    const lobe=sphere(.39,side*.24,.01,0,new THREE.MeshBasicMaterial({color:'#84f8f1',wireframe:true,transparent:true,opacity:.42}),brain,9,9);lobe.scale.set(.8,1.05,.9);
    for(let i=0;i<5;i++){const r=ring(.22+i*.045,.006,side*.24,0,0,M.cyan,brain);r.rotation.set(i*.6,side*.4,Math.PI/2);}
  }
  const pensieveHit=new THREE.Mesh(new THREE.CylinderGeometry(1.48,1.48,1.05,20),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));pensieveHit.position.set(0,.64,-7);root.add(pensieveHit);
  pensieveHit.userData={interaction:'pensieve',type:'pensieve'};
  collider([0,.46,-7],[2.8,.92,2.8]);
  interactables.push({id:'pensieve',type:'pensieve',label:'Pensieve · enter memory',group:pgroup,hitMesh:pensieveHit,position:[0,1,-7]});
  sign('PENSIEVE / MEMORY RECONSTRUCTION','A MEMORY IS A WITNESS. NOT A VERDICT.',0,3.02,-8,5.2,.72);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;box(.14,.035,.5,Math.cos(a)*1.78,.15,-7+Math.sin(a)*1.78,M.cyan).rotation.y=-a;
  }

  // Evidence items are distinct luminous docket cards on reachable surfaces.
  function evidence(id,label,position,color='#ffc46c'){
    const group=new THREE.Group();group.position.set(...position);root.add(group);
    const m=new THREE.Mesh(new THREE.BoxGeometry(.53,.065,.37),mat('#2d3d40',.35,.4,{emissive:color,emissiveIntensity:.12}));group.add(m);
    box(.46,.01,.29,0,.04,0,M.paper,group);
    for(let i=0;i<4;i++)box(.3,.006,.012,-.025,.049,-.09+i*.045,M.dark,group);
    const outline=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.58,.08,.42)),new THREE.LineBasicMaterial({color,transparent:true,opacity:.9}));group.add(outline);
    const diamond=new THREE.Mesh(new THREE.OctahedronGeometry(.07),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.85}));diamond.position.y=.38;group.add(diamond);
    const hit=new THREE.Mesh(new THREE.BoxGeometry(.66,.48,.54),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));hit.position.y=.12;group.add(hit);hit.userData={interaction:id,type:'evidence'};
    animated.push({type:'evidence',diamond,outline,id});
    interactables.push({id,type:'evidence',label,group,hitMesh:hit,position:[...position]});
  }
  evidence('receipt','Evidence · suspicious billing receipt',[6.4,1.11,4.47]);
  evidence('contract','Evidence · revised consent clause',[-7.0,1.055,-4.95]);
  evidence('badge','Evidence · archive access badge',[9.3,1.055,-11.33],'#6be7ec');

  // Physical props. Groups are centered on their rigid-body dimensions.
  let propNo=0;
  function prop(kind,label,pos,color='#8a7559'){
    const g=new THREE.Group();g.position.set(...pos);root.add(g);
    let size, mass;
    const pm=mat(color,.48,.2);
    if(kind==='mug'){
      size=[.28,.31,.28];mass=.4;
      cylinder(.12,.105,.27,0,0,0,pm,g,20);cylinder(.103,.103,.008,0,.14,0,M.black,g,20);
      const handle=new THREE.Mesh(new THREE.TorusGeometry(.084,.025,8,16),pm);handle.position.set(.14,.015,0);g.add(handle);
      const labelMesh=sign('OBJECTION','',0,0,.113,.19,.09,0,'#f5e5bb',g);
    }else if(kind==='book'){
      size=[.39,.12,.28];mass=.7;
      box(.39,.12,.28,0,0,0,pm,g);box(.35,.082,.25,.01,0,0,M.paper,g);box(.39,.016,.28,0,.057,0,pm,g);box(.39,.016,.28,0,-.057,0,pm,g);box(.025,.12,.28,-.182,0,0,pm,g);box(.22,.005,.015,.025,.067,-.04,M.gold,g);
    }else if(kind==='stress-ball'){
      size=[.3,.3,.3];mass=.22;sphere(.15,0,0,0,pm,g,18,14);
      sphere(.022,-.045,.04,.137,M.black,g,8,6);sphere(.022,.045,.04,.137,M.black,g,8,6);
      const smile=new THREE.Mesh(new THREE.TorusGeometry(.057,.009,6,16,Math.PI),M.black);smile.position.set(0,-.015,.137);smile.rotation.z=Math.PI;g.add(smile);
    }else if(kind==='stapler'){
      size=[.36,.17,.15];mass=.5;box(.35,.045,.14,0,-.057,0,M.black,g);box(.34,.07,.13,0,.04,0,pm,g).rotation.z=-.09;box(.06,.12,.14,-.14,0,0,M.black,g);
    }else if(kind==='gavel'){
      size=[.42,.16,.18];mass=.55;
      const head=cylinder(.085,.085,.2,.1,0,0,M.walnut,g,16);head.rotation.z=Math.PI/2;
      const stem=cylinder(.025,.025,.32,-.1,0,0,M.woodEdge,g,12);stem.rotation.z=Math.PI/2;
      ring(.087,.009,.17,0,0,M.gold,g).rotation.z=Math.PI/2;
    }else if(kind==='plant'){
      size=[.32,.44,.32];mass=.75;cylinder(.15,.11,.25,0,-.08,0,pm,g,14);cylinder(.135,.135,.01,0,.05,0,M.soil,g);
      for(let i=0;i<5;i++){const a=i*1.25;const leaf=sphere(.09,Math.sin(a)*.06,.12,Math.cos(a)*.06,M.green,g,8,6);leaf.scale.set(.5,1.5,.7);leaf.rotation.z=Math.sin(a)*.5;}
    }else if(kind==='trophy'){
      size=[.26,.48,.26];mass=.8;box(.24,.065,.24,0,-.2,0,M.black,g);cylinder(.027,.027,.22,0,-.06,0,M.gold,g);sphere(.11,0,.1,0,M.gold,g,10,8);ring(.15,.02,0,.12,0,M.gold,g).rotation.x=0;
    }else{
      size=[.25,.25,.25];mass=.4;box(...size,0,0,0,pm,g);
    }
    const id=`prop-${++propNo}`;
    g.name=label;g.userData={type:'prop',propId:id,kind,label};
    g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.userData={...o.userData,type:'prop',propId:id,kind,label};}});
    props.push({id,label,kind,size,position:[...pos],mass,mesh:g});
    return g;
  }
  prop('mug','World’s most billable lawyer',[7.7,1.25,4.55],'#b88645');
  prop('stress-ball','Emotional support objection',[8.4,1.25,4.5],'#e5ad3e');
  prop('stapler','The hostile stapler',[6.9,1.2,4.4],'#a84230');
  prop('book','Law for people who can read minds',[5.7,1.18,4.35],'#436777');
  prop('book','Reasonable Doubt, Volume II',[5.8,1.31,4.35],'#7c3c32');
  prop('mug','Definitely not evidence',[5.1,1.26,4.55],'#667b6c');
  prop('gavel','Portable dramatic effect',[-7.5,1.13,-5.05]);
  prop('mug','Partner tears',[-10.2,1.15,-5.25],'#a17e3c');
  prop('book','The Art of Looking Concerned',[-6.65,1.07,-6.1],'#426067');
  prop('book','Billing in the Astral Plane',[-6.7,1.2,-6.15],'#907b50');
  prop('stress-ball','Anxiety, now throwable',[-10.1,1.16,-7.8],'#66b7a5');
  prop('plant','Exhibit P: a small plant',[-9.5,1.27,-8.2],'#b47756');
  prop('trophy','Most Improved Plausible Deniability',[-8.2,1.3,-8.1]);
  prop('book','How to Win Friends and Subpoena Them',[-7.3,.82,5.3],'#884b39');
  prop('book','HR Is Also Psychic',[-7.28,.94,5.3],'#47665c');
  prop('mug','A cup of due process',[-8.5,.91,5.8],'#a49a7b');
  prop('stress-ball','The firm’s last remaining brain cell',[-6.5,.91,5.6],'#edb858');
  prop('stapler','Aggressive punctuation',[-7.6,.82,6.0],'#6b9ba0');
  prop('book','Unlicensed Telepathy: A Memoir',[8.2,1.07,-11.4],'#476177');
  prop('mug','Memory leak detector',[10.6,1.16,-11.3],'#a77742');
  prop('stress-ball','A suspiciously innocent orb',[9.95,1.18,-11.4],'#b38fca');
  prop('plant','The only honest employee',[10.7,1.23,-11.9],'#596e73');
  // A low supply cart gives the player an immediate object at arm’s reach.
  box(1.6,.08,.85,2.4,.74,8,M.walnut);box(.08,.7,.08,1.78,.35,8,M.brass);box(.08,.7,.08,3.02,.35,8,M.brass);collider([2.4,.39,8],[1.6,.78,.85]);
  for(let x of [1.8,3])for(let z of [7.69,8.31])sphere(.065,x,.08,z,M.black,root,8,6);
  prop('mug','First day, last warning',[2.7,.94,8.1],'#b78a4a');prop('book','Things Not to Throw at Partners',[2.05,.85,8.05],'#4b6269');prop('stress-ball','Pocket objection',[2.5,.96,7.8],'#e5b447');

  // Original stylized characters: lapels, expressive faces, and very expensive shoes.
  function npc(id,name,role,pos,kind,color){
    const g=new THREE.Group();g.position.set(...pos);root.add(g);
    const suit=mat(color,.78,.02),shirt=M.white,skin=mat(kind==='lex'?'#55878e':kind==='mira'?'#c09477':'#c9987c',.82,.02);
    const shoe=mat('#11191a',.38,.1),hair=mat(kind==='mira'?'#4b2926':'#aaa49a',.85);
    for(let side of [-1,1]){
      box(.17,.63,.22,side*.13,.43,0,suit,g);box(.19,.12,.34,side*.13,.1,.055,shoe,g);
    }
    const torso=box(.53,.67,.27,0,1.04,0,suit,g);torso.rotation.z=.015;
    const lapelL=box(.12,.36,.025,-.13,1.2,.15,M.dark,g);lapelL.rotation.z=-.25;
    const lapelR=box(.12,.36,.025,.13,1.2,.15,M.dark,g);lapelR.rotation.z=.25;
    box(.13,.35,.035,0,1.22,.151,shirt,g);
    box(.04,.24,.025,0,1.18,.18,kind==='mira'?M.plum:kind==='lex'?M.cyan:M.gold,g);
    box(.43,.045,.28,0,.77,0,M.black,g);box(.055,.06,.02,0,.78,.15,M.gold,g);
    const headGroup=new THREE.Group();headGroup.position.set(0,1.62,0);g.add(headGroup);
    cylinder(.085,.09,.16,0,-.2,0,skin,headGroup,12);
    const face=sphere(.215,0,0,0,skin,headGroup,16,12);face.scale.set(.86,1.06,.9);
    for(let side of [-1,1]){
      sphere(.044,side*.185,-.005,0,skin,headGroup,8,6);
      sphere(.023,side*.077,.022,.171,kind==='lex'?M.cyan:M.black,headGroup,8,6);
      box(.072,.016,.02,side*.077,.081,.159,hair,headGroup).rotation.z=side*(kind==='mira'?.15:-.14);
    }
    const nose=sphere(.04,0,-.035,.177,skin,headGroup,8,6);nose.scale.set(.6,1,1.4);
    line([[-.06,-.095,.16],[0,-.109,.18],[.06,-.09,.16]],kind==='lex'?'#80edee':'#76513e',headGroup);
    if(kind==='vale'){
      const cap=sphere(.214,0,.105,-.031,hair,headGroup,12,10);cap.scale.set(.9,.55,.9);
      for(let side of [-1,1])box(.048,.17,.12,side*.17,.06,-.015,hair,headGroup);
      const glasses=new THREE.Group();headGroup.add(glasses);
      for(let side of [-1,1]){
        const frame=new THREE.Mesh(new THREE.TorusGeometry(.052,.006,6,16),M.gold);frame.position.set(side*.077,.021,.189);glasses.add(frame);
      }
      box(.055,.008,.009,0,.028,.191,M.gold,glasses);
      box(.09,.04,.025,-.17,1.13,.16,M.paper,g);
    } else if(kind==='mira'){
      const cap=sphere(.222,0,.09,-.05,hair,headGroup,12,10);cap.scale.set(1,1.03,.94);
      // Face overlay remains ahead of the bob.
      for(let side of [-1,1])box(.055,.3,.15,side*.195,-.04,-.04,hair,headGroup);
      const visor=new THREE.Mesh(new THREE.TorusGeometry(.06,.009,8,18),M.amber);visor.position.set(-.077,.021,.2);headGroup.add(visor);
      sphere(.028,.204,-.04,.045,M.cyan,headGroup,8,6);
    }else{
      box(.29,.17,.025,0,.015,.165,M.black,headGroup);box(.22,.025,.027,0,.025,.184,M.cyan,headGroup);
      for(let i=0;i<3;i++)box(.017,.06,.018,-.04+i*.04,-.105,.17,M.cyan,headGroup);
      box(.035,.11,.03,.18,.18,0,M.gold,headGroup);
      box(.08,.08,.02,-.18,1.16,.16,M.cyan,g);
    }
    const arms=[];
    for(let side of [-1,1]){
      const arm=new THREE.Group();arm.position.set(side*.33,1.28,0);g.add(arm);
      box(.15,.43,.18,0,-.19,0,suit,arm);box(.13,.1,.16,0,-.44,.01,shirt,arm);sphere(.083,0,-.53,.025,skin,arm,10,8);arm.rotation.z=side*.08;arms.push(arm);
    }
    const pin=new THREE.Mesh(new THREE.OctahedronGeometry(.035),kind==='lex'?M.cyan:M.gold);pin.position.set(.18,1.28,.16);g.add(pin);
    const hit=new THREE.Mesh(new THREE.CapsuleGeometry(.34,1.22,5,10),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));hit.position.set(0,1,0);g.add(hit);hit.userData={type:'npc',npcId:id,interaction:id};
    const shadow=new THREE.Mesh(new THREE.CircleGeometry(.47,24),new THREE.MeshBasicMaterial({color:'#050c0f',transparent:true,opacity:.32,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.012;g.add(shadow);
    const halo=ring(.45,.012,0,.025,0,kind==='lex'?M.cyan:M.gold,g);
    const data={id,name,role,group:g,hitMesh:hit,position:[...pos],color,head:headGroup,arms,halo,phase:random()*6};
    npcs.push(data);return data;
  }
  npc('vale','Cassian Vale','Senior partner · AEGIS',[-5.9,0,-3.9],'vale','#393c40').group.rotation.y=.2;
  npc('mira','Mira Voss','Psychic field agent · LANTERNS',[7,0,-7.3],'mira','#534a55').group.rotation.y=-.35;
  npc('lex','LEX-9','Synthetic counsel · THE CHOIR',[1.4,0,-12.4],'lex','#293f47').group.rotation.y=-.1;

  // Holographic memory reconstruction actors. They are visual clues, not colliders.
  const ghostMat=new THREE.MeshBasicMaterial({color:'#61f1f4',transparent:true,opacity:.18,wireframe:true,depthWrite:false});
  for(let i=0;i<3;i++){
    const g=new THREE.Group();g.visible=false;root.add(g);
    sphere(.19,0,1.6,0,ghostMat,g,12,10);box(.48,.67,.27,0,1.02,0,ghostMat,g);
    for(let side of [-1,1]){box(.14,.65,.19,side*.13,.42,0,ghostMat,g);box(.13,.6,.16,side*.34,1.03,0,ghostMat,g);}
    const arc=ring(.55,.015,0,.03,0,M.cyan,g);g.userData={arc,phase:i};memoryGhosts.push(g);
  }
  const memoryGrid=new THREE.GridHelper(27,42,'#5df5ed','#206d74');memoryGrid.position.set(0,.065,-2);memoryGrid.visible=false;root.add(memoryGrid);
  const scanPlane=new THREE.Mesh(new THREE.PlaneGeometry(28,5),new THREE.MeshBasicMaterial({color:'#31ddde',transparent:true,opacity:.035,side:THREE.DoubleSide,depthWrite:false}));scanPlane.position.y=2.5;scanPlane.visible=false;root.add(scanPlane);

  // Small, slow drifting motes give the spatial scene a sense of air and scale.
  const count=420,positions=new Float32Array(count*3),dustBase=[];
  for(let i=0;i<count;i++){const p=[(random()-.5)*26,.3+random()*4.3,-17+random()*30];positions.set(p,i*3);dustBase.push(p);}
  const dustGeometry=new THREE.BufferGeometry();dustGeometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  const dust=new THREE.Points(dustGeometry,new THREE.PointsMaterial({color:'#d6c79d',size:.025,transparent:true,opacity:.5,depthWrite:false,sizeAttenuation:true}));root.add(dust);
  const memoryParticlesCount=260,mp=new Float32Array(memoryParticlesCount*3);
  const mpg=new THREE.BufferGeometry();mpg.setAttribute('position',new THREE.BufferAttribute(mp,3));
  const memoryParticles=new THREE.Points(mpg,new THREE.PointsMaterial({color:'#79ffff',size:.028,transparent:true,opacity:.8,depthWrite:false}));root.add(memoryParticles);

  function setMemory(active,time=0){
    memoryActive=Boolean(active);memoryTime=Number(time)||0;
    memoryGrid.visible=memoryActive;scanPlane.visible=memoryActive;
    memoryGhosts.forEach(g=>g.visible=memoryActive);
    scene.fog.color.set(memoryActive?'#10373e':'#152027');
    hemisphere.color.set(memoryActive?'#72d6df':'#b6d2e1');
    warmKey.color.set(memoryActive?'#80d8e0':'#ffcb8b');
    liquidMaterial.emissiveIntensity=memoryActive?1.8:.7;
  }
  function update(dt,time,state={}){
    const t=Number.isFinite(time)?time:0;
    brain.rotation.y=t*.22;brain.position.y=1.85+Math.sin(t*.8)*.08;
    core.rotation.z=Math.sin(t*.4)*.12;
    rings.forEach((r,i)=>{r.rotation.z=t*(.15+i*.04);r.scale.setScalar(1+Math.sin(t*1.2+i)*.025);});
    basinLight.intensity=14+Math.sin(t*1.4)*1.5;
    for(const a of animated){
      a.diamond.rotation.y=t*.75;a.diamond.position.y=.36+Math.sin(t*2)*.045;
      const found=state.evidence instanceof Set?state.evidence.has(a.id):Array.isArray(state.evidence)?state.evidence.includes(a.id):state.evidence?.[a.id];
      a.diamond.visible=!found;a.outline.material.opacity=found?.25:.65+Math.sin(t*2)*.25;
    }
    for(const n of npcs){
      const phase=n.phase;
      n.head.rotation.y=Math.sin(t*.65+phase)*.07;n.head.rotation.z=Math.sin(t*.83+phase)*.025;
      n.arms.forEach((a,i)=>{a.rotation.x=Math.sin(t*.85+phase+i)*.035;a.rotation.z=(i?1:-1)*(.08+Math.sin(t*.71+phase)*.012);});
      n.halo.material.emissiveIntensity=1.5+Math.sin(t*1.2+phase)*.5;
      // Root may tilt the full NPC group after a slapstick hit; we never overwrite it.
    }
    for(let i=0;i<aircraft.length;i++){const a=aircraft[i];a.position.x=((t*(1+i*.14)+i*11)%80)-40;a.position.y=2+i*.8+Math.sin(t*.4+i)*.08;}
    for(let i=0;i<count;i++){positions[i*3]=dustBase[i][0]+Math.sin(t*.08+i)*.08;positions[i*3+1]=dustBase[i][1]+Math.sin(t*.13+i*.5)*.045;}
    dustGeometry.attributes.position.needsUpdate=true;
    for(let i=0;i<memoryParticlesCount;i++){
      const f=i/memoryParticlesCount,a=f*Math.PI*16+t*.42,r=.12+f*1.22;
      mp[i*3]=Math.cos(a)*r;mp[i*3+1]=.96+((f*2.5+t*.13)%1.95);mp[i*3+2]=-7+Math.sin(a)*r;
    }
    mpg.attributes.position.needsUpdate=true;
    if(memoryActive){
      const replay=Number.isFinite(state.memoryTime)?state.memoryTime:memoryTime;
      const k=replay/60;
      memoryGhosts[0].position.set(-2+Math.min(k,1)*8,0,-11.6);memoryGhosts[0].rotation.y=Math.PI/2;
      memoryGhosts[1].position.set(8.1,0,-11.5);memoryGhosts[1].rotation.y=-Math.PI/2;
      memoryGhosts[2].position.set(-5.9,0,-3.9);memoryGhosts[2].rotation.y=Math.PI/2;
      memoryGhosts.forEach((g,i)=>{g.position.y=Math.sin(t*1.2+i)*.025;g.userData.arc.rotation.z=t*.2;});
      scanPlane.position.z=14-((t*2)%32);
    }
  }
  return {root,colliders,npcs,interactables,props,spawn:{position:[0,1.72,10],yaw:0},update,setMemory};
}
