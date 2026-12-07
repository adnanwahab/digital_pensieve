/* Original procedural fantasy battlegrounds, rendered with the museum's local Three.js. */
(function (root) {
  'use strict';
  const WG = root.WG = root.WG || {};
  const T = root.THREE;
  if (!T) return;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TEAM = [0x66c6ff, 0xf36b48], GOLD = 0xffd571;
  const seedRandom = seed => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const DEFAULT_BASES = [
    {id:'stables',name:'Stables',x:-29,z:-15}, {id:'farm',name:'Farm',x:29,z:15},
    {id:'blacksmith',name:'Blacksmith',x:0,z:0}, {id:'lumber-mill',name:'Lumber Mill',x:3,z:-24},
    {id:'gold-mine',name:'Gold Mine',x:-3,z:24}
  ];

  /** Bake primitive geometry and colors together: one draw per animated body part. */
  class Batch {
    constructor(){this.positions=[];this.normals=[];this.colors=[];}
    add(geometry,color,x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0){
      const g=geometry.index?geometry.toNonIndexed():geometry;
      const p=g.getAttribute('position'), n=g.getAttribute('normal');
      const m=new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),new T.Vector3(sx,sy,sz));
      const normal=new T.Matrix3().getNormalMatrix(m), c=new T.Color(color), v=new T.Vector3(), q=new T.Vector3();
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i).applyMatrix4(m);q.fromBufferAttribute(n,i).applyMatrix3(normal).normalize();
        this.positions.push(v.x,v.y,v.z);this.normals.push(q.x,q.y,q.z);this.colors.push(c.r,c.g,c.b);
      }
      if(g!==geometry)g.dispose();
    }
    mesh(material){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));g.computeBoundingSphere();const m=new T.Mesh(g,material);m.receiveShadow=true;m.castShadow=true;return m;}
  }

  class Renderer3D {
    constructor(canvas,game,options={}){
      this.canvas=canvas;this.game=game;this.options=options;this.rendererType='three';
      this.zoom=1;this.yaw=.15;this.pitch=.81;this.panX=0;this.panZ=0;this.t=0;this.lastTime=0;this.lastGameTime=game.time||0;
      this.particles=[];this.floaters=[];this.pulses=[];this.beams=[];this.units=new Map();this.objectives=new Map();this.flagObjects=[];this.spinners=[];this.lost=false;this.disposed=false;
      this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
      this.renderer.setPixelRatio(Math.min(root.devicePixelRatio||1,1.6));
      this.renderer.outputColorSpace=T.SRGBColorSpace;
      this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.22;
      this.renderer.shadowMap.enabled=false; // Baked contact shadows keep laptops and iframes smooth.
      this.scene=new T.Scene();this.camera=new T.OrthographicCamera(-65,65,38,-38,.2,400);
      this.camera.position.set(12,95,95);this.camera.lookAt(0,0,0);
      this.scene.add(new T.HemisphereLight(0xd4e8ff,0x46542c,2.45));
      const sun=new T.DirectionalLight(0xffedb1,3.2);sun.position.set(-45,95,35);this.scene.add(sun);
      const rim=new T.DirectionalLight(0xa9cfff,.9);rim.position.set(55,20,-50);this.scene.add(rim);
      this.terrain=new T.Group();this.scene.add(this.terrain);
      this.actorRoot=new T.Group();this.scene.add(this.actorRoot);
      this.vfxRoot=new T.Group();this.scene.add(this.vfxRoot);
      this.mat=new T.MeshLambertMaterial({vertexColors:true,flatShading:true});
      this.basicColors=new Map();
      this.geos={box:new T.BoxGeometry(1,1,1),sphere:new T.IcosahedronGeometry(1,0),cylinder:new T.CylinderGeometry(1,1,1,8),cone:new T.ConeGeometry(1,1,7),ring:new T.RingGeometry(.88,1,48),circle:new T.CircleGeometry(1,24),blade:new T.ConeGeometry(.2,1,4)};
      this.raycaster=new T.Raycaster();this.groundPlane=new T.Plane(new T.Vector3(0,1,0),0);this.pointer=new T.Vector2();this.tmp=new T.Vector3();
      this.buildParticleSystem();this.buildRingPool();this.buildLineSystem();
      this.buildWorld();this.resize();this.bind();
      this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(canvas);
      this.contextLost=e=>{e.preventDefault();this.lost=true;this.options.onRenderError?.('3D graphics were interrupted. Reload to restore WebGL, or switch to the 2D map.');};
      this.contextRestored=()=>{this.lost=false;};
      canvas.addEventListener('webglcontextlost',this.contextLost);canvas.addEventListener('webglcontextrestored',this.contextRestored);
    }
    colorMaterial(color,transparent=false,opacity=1){const key=String(color)+'/'+opacity;if(!this.basicColors.has(key))this.basicColors.set(key,new T.MeshBasicMaterial({color,transparent,opacity,depthWrite:!transparent,side:T.DoubleSide}));return this.basicColors.get(key);}
    shape(b,kind,color,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){b.add(this.geos[kind],color,x,y,z,sx,sy,sz,rx,ry,rz);}
    box(b,c,x,y,z,w,h,d,ry=0,rz=0){this.shape(b,'box',c,x,y,z,w,h,d,0,ry,rz);}
    cone(b,c,x,y,z,r,h,ry=0,rz=0){this.shape(b,'cone',c,x,y,z,r,h,r,0,ry,rz);}
    sphere(b,c,x,y,z,sx,sy,sz){this.shape(b,'sphere',c,x,y,z,sx,sy,sz);}
    cyl(b,c,x,y,z,r,h,rx=0,rz=0){this.shape(b,'cylinder',c,x,y,z,r,h,r,rx,0,rz);}
    height(x,z){return .15*Math.sin(x*.11)*Math.cos(z*.14)+Math.max(0,Math.abs(z)-27)**1.3*.065;}
    bases(){return this.game.bases?.length?this.game.bases:DEFAULT_BASES;}
    buildWorld(){
      this.mode=this.game.battleground||'warsong';
      for(const child of [...this.terrain.children])this.disposeObject(child);this.terrain.clear();this.objectives.clear();this.flagObjects=[];this.spinners=[];
      this.scene.background=new T.Color(this.mode==='arathi'?0x71877c:0x344e57);this.scene.fog=new T.Fog(this.mode==='arathi'?0x71877c:0x344e57,140,280);
      const b=new Batch(),r=seedRandom(this.mode==='arathi'?81251:4179);
      const ground=new T.PlaneGeometry(120,76,30,19);ground.rotateX(-Math.PI/2);
      const p=ground.getAttribute('position'),cols=[],baseColor=new T.Color(this.mode==='arathi'?0x6c8c39:0x4f7737);
      for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,this.height(x,z));const c=baseColor.clone().multiplyScalar(.88+r()*.25);cols.push(c.r,c.g,c.b);}
      ground.setAttribute('color',new T.Float32BufferAttribute(cols,3));ground.computeVertexNormals();const floor=new T.Mesh(ground,this.mat);floor.receiveShadow=true;this.terrain.add(floor);
      this.box(b,0x4a5041,0,-2.2,0,120,4,76);
      const corners=[[-56,-32],[53,-34],[-57,34],[55,33]];
      for(const [x,z] of corners)this.sphere(b,0x6f735d,x,1.5,z,7+r()*4,3+r()*3,5+r()*3);
      // A horizon of chunky cliffs and conifers frames the playable valley.
      for(let i=0;i<27;i++){
        const x=-64+i*5.1,z=-40-r()*7,h=6+r()*15;
        this.cone(b,0x526657,x,h*.38,z,7+r()*6,h, r()*6);
        this.cone(b,0x83917a,x-1,h*.58,z-.2,3+r()*3,h*.5,r()*6);
      }
      for(let i=0;i<105;i++){
        const x=(r()-.5)*116,z=(r()<.67?-1:1)*(27+r()*9);
        if(this.mode==='arathi'&&Math.abs(x)<14&&Math.abs(z)<33)continue;
        this.tree(b,x,z,4+r()*6,r,this.mode==='arathi'&&i%4===0);
      }
      for(const [x,z] of [[-35,-21],[-33,19],[35,-21],[35,21],[-20,-29],[21,29]])this.tree(b,x,z,5+r()*3,r,this.mode==='arathi');
      for(let i=0;i<45;i++){const x=(r()-.5)*113,z=(r()<.5?-1:1)*(25+r()*10);this.sphere(b,i%2?0x828b68:0x69755e,x,this.height(x,z)+.4,z,1+r()*2.5,.6+r()*1.8,.8+r()*1.5);}
      if(this.mode==='arathi')this.arathiWorld(b,r);else this.warsongWorld(b,r);
      // Small tufts and flowers are merged, rather than one draw per blade.
      for(let i=0;i<160;i++){
        const x=(r()-.5)*108,z=(r()-.5)*56;if(Math.abs(z)<3||Math.abs(x)<4)continue;
        const y=this.height(x,z);this.cone(b,i%3?0x7c9b3d:0xa2ac4b,x,y+.25,z,.13,.6,0,.15);this.cone(b,0x597c31,x+.25,y+.2,z-.1,.1,.5,0,-.2);
        if(i%9===0)this.sphere(b,this.mode==='arathi'?0xf1b265:0xb7a0dc,x,y+.6,z,.18,.15,.18);
      }
      this.terrain.add(b.mesh(this.mat));
      if(this.mode==='arathi')for(const base of this.bases())this.makeObjective(base);
      else for(const team of [0,1]){
        const flag=this.makeFlag(team?0xc6432c:0x2676bc);this.terrain.add(flag.group);this.flagObjects.push(flag);
        const name=this.textSprite(team?'WARSONG KEEP':'SILVERWING HOLD',team?'#ffb49a':'#b3dcff',18,2.5);name.position.set(team?46:-46,1,14);this.terrain.add(name);
      }
    }
    tree(b,x,z,h,r,oak=false){
      const y=this.height(x,z),wood=0x5b452b;
      this.cyl(b,wood,x,y+h*.3,z,.35,h*.6);
      if(oak){for(let k=0;k<3;k++)this.sphere(b,[0x789647,0x91a34b,0xb5a854][k],x+(k-1)*h*.17,y+h*.75+(k%2)*h*.12,z+(k-1)*.4,h*.36,h*.3,h*.35);}
      else{for(let k=0;k<3;k++)this.cone(b,[0x285c3e,0x397445,0x4d864b][k],x,y+h*(.38+k*.2),z,h*(.32-k*.055),h*.58,r()*TAU);}
    }
    path(points,width,color=0xbaa16c){
      const positions=[],normals=[],colors=[],c=new T.Color(color);
      for(let i=0;i<points.length-1;i++){
        const a=points[i],z=points[i+1],dx=z[0]-a[0],dz=z[1]-a[1],d=Math.hypot(dx,dz)||1,nx=-dz/d*width*.5,nz=dx/d*width*.5;
        const q=[[a[0]+nx,a[1]+nz],[a[0]-nx,a[1]-nz],[z[0]-nx,z[1]-nz],[z[0]+nx,z[1]+nz]];
        for(const k of [0,1,2,0,2,3]){positions.push(q[k][0],this.height(...q[k])+.055,q[k][1]);normals.push(0,1,0);colors.push(c.r,c.g,c.b);}
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));const m=new T.Mesh(g,this.mat);this.terrain.add(m);
    }
    warsongWorld(b,r){
      for(const z of [-17,0,17])this.path([[-47,0],[-34,z*.4],[-23,z],[22,z],[34,z*.5],[47,0]],5.2,0xaa9863);
      this.path([[0,-37],[-3,-26],[2,-15],[-1,0],[4,14],[2,26],[7,37]],2.6,0x3e858c);
      for(const z of [-17,0,17]){
        this.box(b,0x8d8060,1,.15,z,10,.55,5.5);
        for(const side of [-1,1])this.box(b,0x9b9379,1,.7,z+side*2.6,10,.65,.4);
        for(let i=-4;i<=4;i+=2)this.box(b,0xa99d7e,1+i,.5,z,.12,.07,5.1);
      }
      this.fort(b,-51,0,0);this.fort(b,51,0,1);
      for(const team of [0,1]){const x=team?46:-46;this.cyl(b,0x7d8064,x,-.02,0,7,.2);this.cyl(b,0xa8a788,x,.09,0,5.4,.12);}
      for(const [x,z] of [[-28,-8],[28,9]]){this.box(b,0x66533a,x,.45,z,3,.9,2);this.box(b,0xb09356,x,.5,z,3.1,.15,2.1);}
    }
    fort(b,x,z,team){
      const stone=team?0x64523c:0x9c9d8b,roof=team?0xa53625:0x286c9d;
      for(const dz of [-9,9]){
        const xx=x+(team?1:-1);
        this.cyl(b,stone,xx,3,dz,3.1,6);
        this.cyl(b,team?0x785335:0xb5b5a2,xx,6,dz,3.45,.8);
        this.cone(b,roof,xx,8.3,dz,4,4);
        this.cone(b,0xbda877,xx,10.7,dz,.3,1.2);
        for(const az of [0,Math.PI/2,Math.PI,Math.PI*1.5])this.box(b,0x354648,xx+Math.cos(az)*2.95,4,dz+Math.sin(az)*2.95,.7,1.7,.6,az);
        this.banner(b,xx+(team?-3.15:3.15),5,dz,team);
      }
      this.box(b,stone,x,5.5,0,3.4,1.7,15);this.box(b,team?0x8b572c:0xc1bda3,x,6.6,0,4,1,17);
      for(const dz of [-5.5,5.5]){this.box(b,stone,x,2.7,dz,3.5,5.5,3);if(team)this.cone(b,0xbeb293,x,6.3,dz,.6,2.1);}
      for(let j=-3;j<=3;j++)this.box(b,stone,x,7.4,j*2.3,3.5,.8,1.1);
      for(const side of [-1,1])for(let i=0;i<5;i++){
        const zz=side*(14+i*1.8),xx=x+(team?-1:1);
        if(team){this.cyl(b,0x684c30,xx,2,zz,.55,4);this.cone(b,0xa68b56,xx,4.7,zz,.58,1.4);}
        else{this.box(b,0x9a9c85,xx,1.8,zz,2,3.6,1.7);if(i%2===0)this.box(b,0xbbb79b,xx,4,zz,2.3,.7,1.5);}
      }
      for(const dz of [-6,6])this.brazier(b,x+(team?-4:4),dz);
    }
    banner(b,x,y,z,team){this.box(b,team?0xb54d32:0x2d6fba,x,y,z,.12,2.4,1.5);this.box(b,0xe2b55e,x+(team?-.08:.08),y,z,.14,1.2,.22);this.box(b,0xe2b55e,x+(team?-.08:.08),y+.25,z,.14,.22,.8);}
    brazier(b,x,z){this.cyl(b,0x343a3c,x,1.1,z,.38,2.1);this.cone(b,0x3f4140,x,2.1,z,.8,.8,0,Math.PI);this.cone(b,0xe88930,x,2.7,z,.55,1.4);this.cone(b,0xffd876,x,2.8,z,.3,1.1);}
    arathiWorld(b,r){
      const bases=this.bases();
      for(const base of bases)this.path([[base.x,base.z],[base.x*.56,base.z*.44],[0,0]],4.8,0xb3a374);
      this.path([[-48,-9],[-29,-15],[3,-24],[29,15],[48,9]],4.2,0xb4a577);
      this.path([[-29,-15],[-3,24],[29,15]],4,0xa49d6e);
      this.path([[17,-30],[15,-18],[19,-8],[13,1],[18,13],[22,33]],2.2,0x478b90);
      this.fort(b,-53,-3,0);this.fort(b,53,3,1);
      for(const base of bases){
        const x=base.x,z=base.z;
        this.cyl(b,0xa3a184,x,.03,z,6.7,.13);
        this.cyl(b,0x888e6b,x,.105,z,5.6,.09);
        if(base.id==='stables'){
          this.house(b,x-7,z-6,7,6,0xa7aa86,0x386c99);this.box(b,0x503e2e,x-7,1.5,z-2.9,3,3,.12);
          for(let j=0;j<4;j++){this.box(b,0x947143,x-12+j*2,1.05,z+4,.3,2.1,.3);this.box(b,0xb39055,x-9,1.5,z+4,6,.25,.3);this.box(b,0xb39055,x-9,.7,z+4,6,.2,.3);}
          // Small horses in the paddock.
          for(let j=0;j<2;j++){const hx=x-9+j*2,hz=z+1;this.sphere(b,j?0x563e2c:0xbaa27c,hx,1.1,hz,.65,.65,1.2);this.cyl(b,0x584631,hx,1.4,hz+.8,.32,1.2,0,-.2);this.sphere(b,0x7d6546,hx,2,hz+1,.35,.45,.5);for(const dx of [-.4,.4])for(const dz of [-.7,.7])this.box(b,0x4a3c2d,hx+dx,.45,hz+dz,.16,.9,.18);}
        }else if(base.id==='farm'){
          this.house(b,x+7,z+5,8,6,0xad7546,0x923e2e);
          for(let row=0;row<5;row++)for(let col=0;col<5;col++){const xx=x+7+row*.8,zz=z-4+col*.85;this.cone(b,row%2?0xc8ad48:0xa1aa41,xx,.65,zz,.23,1.3,0,.14);}
          this.cyl(b,0xa58a53,x+2,1,z+9,1.3,2);this.cyl(b,0xbca36a,x+4.8,.7,z+9,1.1,1.4);
        }else if(base.id==='blacksmith'){
          this.house(b,x-6,z-7,7.4,6,0x8d8776,0x5c5c61);this.box(b,0x4b4c48,x-7,1.5,z-4,3.3,3,2.2);this.box(b,0xfaa143,x-7,1.5,z-2.84,1.7,1.8,.1);
          this.box(b,0x5a5c57,x-3,1.3,z-4,2.8,.6,1);this.box(b,0x4b504f,x-3,.65,z-4,1.2,1,.8);this.cone(b,0x77817e,x-1.5,1.3,z-4,.6,1.3,0,-Math.PI/2);
          this.cyl(b,0x71736b,x-7,5.4,z-7,1.05,4);this.box(b,0x353a39,x-7,7.6,z-7,2.5,.6,2.5);
        }else if(base.id==='lumber-mill'){
          this.house(b,x+7,z-4,7,5,0x92754d,0x6b5550);
          for(let k=0;k<6;k++)this.cyl(b,k%2?0x99764b:0x745538,x-6+(k%3)*1.25,.6+Math.floor(k/3),z-5,.55,5,Math.PI/2);
          this.cyl(b,0x8c7552,x+7,4.5,z-3,1.3,8);this.cone(b,0x5b5e53,x+7,9.1,z-3,2.3,2.2);
          const mill=new T.Group(),blades=new Batch();for(let i=0;i<4;i++){const a=i*Math.PI/2;this.box(blades,0xc9b88a,Math.cos(a)*2.4,Math.sin(a)*2.4,0,4.7,.75,.15,0,a);}
          mill.add(blades.mesh(this.mat));mill.position.set(x+7,7,z-.9);this.terrain.add(mill);this.spinners.push(mill);
        }else if(base.id==='gold-mine'){
          this.sphere(b,0x737263,x-5,3,z+7,8,5.5,5);
          this.box(b,0x252e29,x-5,2.1,z+2.5,4.5,4.2,.1);
          for(const dx of [-2.4,2.4])this.box(b,0x9e7d48,x-5+dx,2.2,z+2.1,.5,4.4,.7);
          this.box(b,0xb5945a,x-5,4.5,z+2.1,5.5,.6,.8);
          for(const dx of [-.8,.8])this.box(b,0x777e7d,x-5+dx,.14,z+1,.12,.2,8);
          for(let j=0;j<7;j++)this.box(b,0x70563c,x-5,.11,z-2+j,2.2,.15,.2);
          this.box(b,0x6a6e69,x-5,.85,z-1,2,1.2,1.8);this.sphere(b,0xe1bd4b,x-5,1.7,z-1,.9,.6,.7);
          for(const dx of [-1.1,1.1])this.cyl(b,0x393e3e,x-5+dx,.55,z-1,.4,.15,0,Math.PI/2);
        }
      }
    }
    house(b,x,z,w,d,wall,roof){
      const y=this.height(x,z);this.box(b,wall,x,y+2,z,w,4,d);this.box(b,0x6f5740,x,y+.2,z,w+.5,.4,d+.5);
      // A genuine pitched roof from two colored triangle surfaces.
      const g=new T.BufferGeometry(),v=[-w*.6,0,-d*.6,w*.6,0,-d*.6,0,2.7,-d*.6,-w*.6,0,d*.6,0,2.7,d*.6,w*.6,0,d*.6,-w*.6,0,-d*.6,0,2.7,-d*.6,0,2.7,d*.6,-w*.6,0,-d*.6,0,2.7,d*.6,-w*.6,0,d*.6,w*.6,0,-d*.6,w*.6,0,d*.6,0,2.7,d*.6,w*.6,0,-d*.6,0,2.7,d*.6,0,2.7,-d*.6];g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.computeVertexNormals();b.add(g,roof,x,y+4,z);g.dispose();
      for(const side of [-1,1])this.box(b,0xe9d59a,x+side*w*.3,y+2.5,z+d*.505,1,1.2,.12);
      this.box(b,0x654a31,x,y+1.35,z+d*.51,1.4,2.6,.16);
      for(const dx of [-w*.49,w*.49])this.box(b,0x69513b,x+dx,y+2,z+d*.51,.22,4,.2);
    }
    textSprite(text,color='#f3e3b8',width=10,height=2){
      const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96;const ctx=canvas.getContext('2d');
      const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.minFilter=T.LinearFilter;
      const material=new T.SpriteMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false});const sprite=new T.Sprite(material);sprite.scale.set(width,height,1);sprite.userData={canvas,ctx,texture,text,color};sprite.renderOrder=9;this.paintTextSprite(sprite,text,color);return sprite;
    }
    paintTextSprite(sprite,text,color){const {ctx,canvas,texture}=sprite.userData;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 35px Georgia,serif';ctx.lineWidth=7;ctx.strokeStyle='#172318';ctx.strokeText(text,256,48);ctx.fillStyle=color;ctx.fillText(text,256,48);texture.needsUpdate=true;}
    makeFlag(color){
      const group=new T.Group(),b=new Batch();this.cyl(b,0xa58c57,0,3.35,0,.12,6.7);this.cone(b,0xefd184,0,7,0,.25,.7);group.add(b.mesh(this.mat));
      const geo=new T.PlaneGeometry(2.3,1.55,6,2),material=new T.MeshLambertMaterial({color,side:T.DoubleSide});const cloth=new T.Mesh(geo,material);cloth.position.set(1.18,5.5,0);group.add(cloth);
      const emblem=new T.Mesh(this.geos.sphere,this.colorMaterial(0xf5d179));emblem.scale.set(.3,.36,.07);emblem.position.set(1.1,5.5,.1);group.add(emblem);
      return {group,cloth,emblem,vertices:Array.from(geo.getAttribute('position').array)};
    }
    makeObjective(base){
      const group=new T.Group();group.position.set(base.x,this.height(base.x,base.z)+.12,base.z);
      const ringMaterial=new T.MeshBasicMaterial({color:0xd7c78c,side:T.DoubleSide,transparent:true,opacity:.7,depthWrite:false});
      const ring=new T.Mesh(this.geos.ring,ringMaterial);ring.rotation.x=-Math.PI/2;ring.scale.setScalar(6.15);group.add(ring);
      const flag=this.makeFlag(0x9c9065);group.add(flag.group);flag.group.position.set(0,0,0);
      const label=this.textSprite(base.name.toUpperCase(),'#eee2ba',13.5,2.4);label.position.set(0,8.6,0);group.add(label);
      const progress=this.textSprite('NEUTRAL','#d5d8bd',10,1.75);progress.position.set(0,7.2,0);group.add(progress);
      this.terrain.add(group);this.objectives.set(base.id,{group,ring,flag,label,progress,state:''});
    }
    makeUnit(u){
      const cls=WG.CLASSES[u.classIndex],id=cls.id,team=u.team,color=new T.Color(cls.color).getHex(),faction=team?0xa32d23:0x275f9d;
      const armor=['warrior','paladin','deathknight'].includes(id),caster=['mage','priest','warlock','druid','shaman'].includes(id);
      const skin=team?[0x7c9d50,0x96a35d,0x69a579,0x87956c][u.classIndex%4]:[0xe0b083,0xb87d5a,0xefc597,0x9b93bc][u.classIndex%4];
      const metal=id==='paladin'?0xdcc16b:id==='deathknight'?0x617c8e:0x8d9293;
      const group=new T.Group(),body=new T.Group(),b=new Batch();group.add(body);
      // Broad shoulders, tabard, belt, gloves and a visible face give class silhouettes.
      this.box(b,armor?metal:color,0,2.1,0,1.25,1.4,.8);
      this.box(b,faction,0,1.96,.46,.7,1.25,.07);this.box(b,0xe8c56d,0,2.2,.51,.13,.6,.05);this.box(b,0xe8c56d,0,2.3,.51,.43,.12,.05);
      this.box(b,0x4b3c2d,0,1.44,0,1.35,.22,.9);this.box(b,0xcbb76c,0,1.44,.49,.28,.24,.08);
      this.sphere(b,skin,0,3.23,0,.55,.63,.49);
      this.box(b,0x302c27,0,3.13,.45,.47,.1,.08); // eyebrows / eye line
      for(const dx of [-.19,.19])this.sphere(b,id==='deathknight'?0x8aeeff:0xe9e3c6,dx,3.2,.47,.07,.065,.06);
      if(team){for(const dx of [-.31,.31])this.cone(b,0xe6d9a8,dx,2.97,.48,.105,.36,0,dx>.0?-.3:.3);}
      if(caster){this.cone(b,id==='priest'?0xd8d4b3:color,0,.85,0,.88,1.65);this.box(b,faction,0,.8,.66,.48,1.1,.05);}
      else{this.box(b,0x53483a,0,1.1,0,1.05,.55,.8);}
      for(const side of [-1,1]){
        this.sphere(b,armor?metal:color,side*.82,2.65,0,armor?.69:.5,armor?.4:.34,.57);
        if(armor){this.cone(b,id==='paladin'?0xf6d681:0xc4c9b1,side*.95,3.03,0,.14,.58,0,-side*.32);this.box(b,0xd7bc78,side*.81,2.85,.43,.6,.14,.1);}
      }
      // A cape contrasts the faction even when a hero runs away from the camera.
      this.box(b,faction,0,1.72,-.5,.94,1.62,.09,0,-.08);
      if(id==='mage'){this.cone(b,0x35557d,0,4.03,0,.64,1.5,0,-.15);this.cyl(b,0x596e9b,0,3.45,0,.8,.12);this.sphere(b,0x8ad9ff,.06,4.66,0,.13,.14,.13);}
      else if(id==='warlock'){this.cone(b,0x5a416e,0,3.68,-.05,.65,1.05);this.sphere(b,skin,0,3.24,.15,.43,.47,.35);}
      else if(id==='druid'){this.cyl(b,0x6e4b2e,-.45,3.86,0,.09,.9,0,.35);this.cyl(b,0x6e4b2e,.45,3.86,0,.09,.9,0,-.35);for(const side of [-1,1]){this.cone(b,0xc6af75,side*.7,4.23,0,.11,.6,0,-side*.6);this.sphere(b,0x88aa4b,side*.5,3.63,-.1,.3,.25,.3);}}
      else if(id==='rogue'){this.sphere(b,0x393a36,0,3.55,-.06,.62,.41,.53);this.box(b,0x45453c,0,3.04,.47,.8,.28,.1);}
      else if(armor){this.sphere(b,metal,0,3.53,-.03,.57,.4,.52);if(id==='deathknight')for(const side of [-1,1])this.cone(b,0xb6c3be,side*.48,3.86,0,.18,.8,0,-side*.55);else this.box(b,faction,0,3.99,-.02,.2,.7,.67);}
      else if(id==='priest'){this.cyl(b,0xe6cd78,0,3.8,0,.62,.1);this.sphere(b,0xd9d7ba,0,3.55,-.07,.58,.3,.5);}
      else if(id==='hunter'){this.cone(b,0x618144,0,3.59,-.05,.65,.8,0,.22);this.box(b,0x4b3e2e,-.43,2.15,-.64,.4,1.2,.35,0,-.3);}
      else if(id==='shaman'){this.cone(b,0x8da89c,0,3.67,-.08,.53,.8);this.sphere(b,0x67c3da,0,3.9,.2,.19,.2,.1);}
      body.add(b.mesh(this.mat));
      const arms=[],legs=[];
      for(const side of [-1,1]){
        const arm=new T.Group();arm.position.set(side*.91,2.5,0);const a=new Batch();this.box(a,armor?metal:color,0,-.49,0,.39,.92,.44);this.sphere(a,skin,0,-.97,.04,.24,.26,.24);this.box(a,0x584a32,0,-.76,0,.45,.24,.49);
        if(side===1)this.weapon(a,id,color,metal);
        if(side===-1&&['warrior','paladin','deathknight'].includes(id)){this.sphere(a,faction,-.16,-.58,.39,.64,.82,.16);this.sphere(a,0xd6b875,-.16,-.58,.56,.29,.36,.08);}
        if(side===-1&&id==='rogue'){this.cone(a,0xc5cbd1,0,-1.35,.15,.15,.8,0,.35);}
        arm.add(a.mesh(this.mat));body.add(arm);arms.push(arm);
        if(!caster){const leg=new T.Group();leg.position.set(side*.36,1.1,0);const l=new Batch();this.box(l,0x5a5142,0,-.39,0,.4,.78,.45);this.box(l,armor?metal:0x56412c,0,-.81,.12,.5,.5,.72);leg.add(l.mesh(this.mat));body.add(leg);legs.push(leg);}
      }
      const shadow=new T.Mesh(this.geos.circle,this.colorMaterial(0x182c23,true,.25));shadow.rotation.x=-Math.PI/2;shadow.scale.set(1.35,.85,1);shadow.position.y=.02;group.add(shadow);
      const selection=new T.Mesh(this.geos.ring,this.colorMaterial(GOLD,true,.95));selection.rotation.x=-Math.PI/2;selection.scale.setScalar(1.45);selection.position.y=.06;selection.visible=false;group.add(selection);
      const shieldMaterial=new T.MeshBasicMaterial({color:0x96d7ff,transparent:true,opacity:.15,wireframe:true,depthWrite:false});const shield=new T.Mesh(new T.IcosahedronGeometry(1.55,1),shieldMaterial);shield.scale.set(1,1.5,1);shield.position.y=2.2;shield.visible=false;group.add(shield);
      const statusRing=new T.Mesh(this.geos.ring,new T.MeshBasicMaterial({color:color,transparent:true,opacity:.75,side:T.DoubleSide,depthWrite:false}));statusRing.rotation.x=-Math.PI/2;statusRing.scale.setScalar(1.8);statusRing.position.y=.11;statusRing.visible=false;group.add(statusRing);
      const label=this.unitLabel(u,cls);this.scene.add(label);this.actorRoot.add(group);
      group.position.set(u.x,this.height(u.x,u.z),u.z);group.scale.setScalar(1.12);
      const data={group,body,arms,legs,selection,shield,statusRing,label,cls,lastX:u.x,lastZ:u.z,phase:u.classIndex*.62,lastLabel:'',flash:0};this.units.set(u.id,data);return data;
    }
    weapon(b,id,color,metal){
      if(['mage','priest','warlock','druid','shaman'].includes(id)){
        this.cyl(b,0x705333,.06,-.52,.24,.09,2.95);this.sphere(b,color,.06,1.1,.24,.35,.4,.35);this.cone(b,0xd6c084,.06,.8,.24,.36,.38);
        if(id==='priest'){this.box(b,0xefdeb1,.06,1.1,.24,.12,.9,.18);this.box(b,0xefdeb1,.06,1.25,.24,.7,.12,.18);}
        if(id==='druid')this.cone(b,0xb4c76d,.06,1.42,.24,.2,.55);
      }else if(id==='hunter'){
        for(const [x,y,rz] of [[0,-.1,-.35],[.21,-.64,0],[0,-1.18,.35]])this.box(b,0xb29459,x,y,.35,.13,.65,.15,0,rz);
        this.box(b,0xe0d3a9,-.14,-.64,.35,.025,1.55,.025);
      }else if(id==='paladin'){
        this.cyl(b,0x815d3a,0,-.55,.16,.1,1.7);this.box(b,0xb9a164,0,.36,.16,.92,.55,.58);this.box(b,0xefe3ab,0,.36,.48,.36,.3,.09);
      }else{
        this.box(b,0x554332,0,-.69,.13,.14,.55,.16);this.box(b,0xd5b472,0,-.39,.13,.65,.13,.2);
        this.cone(b,id==='deathknight'?0x91dbe9:0xc3ced1,0,.51,.13,id==='rogue'?.13:.21,id==='rogue'?1.35:1.9);
      }
    }
    unitLabel(u,cls){const label=this.textSprite('','',7.2,1.9);label.userData.unitId=u.id;label.renderOrder=12;return label;}
    paintUnitLabel(data,u){
      const hp=clamp(u.hp/u.maxHp,0,1),mp=clamp(u.mana/u.maxMana,0,1),selected=(this.options.getSelection?.()||[]).includes(u.id);
      const state=[Math.ceil(hp*40),Math.ceil(mp*25),u.alive,Math.ceil(u.respawn),selected].join('/');if(state===data.lastLabel)return;data.lastLabel=state;
      const {ctx,texture}=data.label.userData;ctx.clearRect(0,0,512,96);ctx.textAlign='center';ctx.font=(selected?'700':'500')+' 27px system-ui,sans-serif';ctx.lineWidth=5;ctx.strokeStyle='#16291b';
      const title=u.alive?(u.team===0?u.name:data.cls.name):`↻ ${Math.ceil(u.respawn)}s`;ctx.strokeText(title,256,30);ctx.fillStyle=selected?'#ffe69b':u.team?'#ffd0b5':'#dbeed7';ctx.fillText(title,256,30);
      ctx.fillStyle='#10241de6';ctx.fillRect(70,42,372,30);ctx.fillStyle=u.team?'#d95942':'#54bc83';ctx.fillRect(74,46,364*hp,15);ctx.fillStyle='#75a9cf';ctx.fillRect(74,65,364*mp,4);texture.needsUpdate=true;
    }
    buildParticleSystem(){
      this.particlePositions=new Float32Array(700*3);this.particleColors=new Float32Array(700*3);
      const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(this.particlePositions,3).setUsage(T.DynamicDrawUsage));g.setAttribute('color',new T.BufferAttribute(this.particleColors,3).setUsage(T.DynamicDrawUsage));g.setDrawRange(0,0);
      this.particleGeometry=g;this.particleMesh=new T.Points(g,new T.PointsMaterial({size:3.3,vertexColors:true,transparent:true,opacity:.95,depthWrite:false,sizeAttenuation:false,blending:T.AdditiveBlending}));this.particleMesh.frustumCulled=false;this.vfxRoot.add(this.particleMesh);
    }
    buildRingPool(){this.ringPool=[];for(let i=0;i<32;i++){const material=new T.MeshBasicMaterial({color:GOLD,transparent:true,opacity:.6,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});const mesh=new T.Mesh(this.geos.ring,material);mesh.rotation.x=-Math.PI/2;mesh.visible=false;this.vfxRoot.add(mesh);this.ringPool.push(mesh);}}
    buildLineSystem(){const g=new T.BufferGeometry();this.linePositions=new Float32Array(512*6);this.lineColors=new Float32Array(512*6);g.setAttribute('position',new T.BufferAttribute(this.linePositions,3).setUsage(T.DynamicDrawUsage));g.setAttribute('color',new T.BufferAttribute(this.lineColors,3).setUsage(T.DynamicDrawUsage));g.setDrawRange(0,0);this.lineGeometry=g;this.lineMesh=new T.LineSegments(g,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.85,depthWrite:false,blending:T.AdditiveBlending}));this.lineMesh.frustumCulled=false;this.vfxRoot.add(this.lineMesh);}
    burst(x,z,color,count=15,y=1.5,spread=2){const c=new T.Color(color||GOLD);for(let i=0;i<count;i++){const a=Math.random()*TAU,v=.6+Math.random()*spread;this.particles.push({x,y:this.height(x,z)+y,z,vx:Math.cos(a)*v,vy:1.6+Math.random()*3,vz:Math.sin(a)*v,life:.45+Math.random()*.65,maxLife:1,color:c});}if(this.particles.length>650)this.particles.splice(0,this.particles.length-650);}
    event(e){
      if(!e||!Number.isFinite(e.x)||!Number.isFinite(e.z))return;
      const color=e.color||'#ffdc89',kind=e.spellKind||e.kind;
      if(e.kind==='cast'){
        const toX=Number.isFinite(e.tx)?e.tx:e.x,toZ=Number.isFinite(e.tz)?e.tz:e.z;
        const spell=String(e.spell||'').toLowerCase(),aoe=['aoe','root','stun'].includes(kind);
        this.beams.push({x:e.x,z:e.z,tx:toX,tz:toZ,color,life:.55,maxLife:.55,kind:kind==='heal'||kind==='hot'?'heal':spell.includes('lightning')?'lightning':kind==='charge'?'slash':'bolt'});
        this.burst(toX,toZ,color,aoe?25:10,aoe?.4:2,aoe?5:2);
        if(aoe||['shield','cleanse','teleport','revive','speed'].includes(kind))this.pulses.push({x:toX,z:toZ,radius:aoe?7:2.4,color,life:1,maxLife:1});
        if(spell.includes('blizzard')||spell.includes('frost'))for(let i=0;i<14;i++){const x=toX+(Math.random()-.5)*12,z=toZ+(Math.random()-.5)*12;this.particles.push({x,y:9+Math.random()*5,z,vx:0,vy:-12,vz:0,life:1,maxLife:1,color:new T.Color(0xc4f4ff)});}
        const u=this.units.get(e.unitId);if(u)u.flash=.55;
      }else if(e.kind==='hit'||e.kind==='heal'){
        this.burst(e.x,e.z,e.kind==='heal'?0x8df59f:color,e.kind==='heal'?5:3,2,1.2);
        if((e.power||0)>10&&this.floaters.length<25){this.floaters.push({x:e.x,z:e.z,y:5,life:1.05,maxLife:1.05,text:(e.kind==='heal'?'+':'')+Math.ceil(e.power),color:e.kind==='heal'?'#b0ffaf':'#ffe2a5'});}
      }else if(['death','respawn','capture','base-capture','base-assault','flag'].includes(e.kind)){
        this.burst(e.x,e.z,color,e.kind==='death'?20:36,1,4);this.pulses.push({x:e.x,z:e.z,color,radius:e.kind==='base-capture'?8:4,life:1.3,maxLife:1.3});
      }
      if(this.beams.length>35)this.beams.splice(0,this.beams.length-35);if(this.pulses.length>32)this.pulses.splice(0,this.pulses.length-32);
    }
    resize(){if(this.disposed)return;const r=this.canvas.getBoundingClientRect();this.width=Math.max(1,r.width);this.heightPx=Math.max(1,r.height);this.renderer.setSize(this.width,this.heightPx,false);this.updateCamera();}
    updateCamera(){
      const ratio=this.width/this.heightPx,halfH=Math.max(37,67/Math.max(.35,ratio))/this.zoom;
      this.camera.left=-halfH*ratio;this.camera.right=halfH*ratio;this.camera.top=halfH;this.camera.bottom=-halfH;
      this.camera.updateProjectionMatrix();const distance=120;this.camera.position.set(this.panX+Math.sin(this.yaw)*Math.cos(this.pitch)*distance,Math.sin(this.pitch)*distance,this.panZ+Math.cos(this.yaw)*Math.cos(this.pitch)*distance);this.camera.lookAt(this.panX,1,this.panZ);this.camera.updateMatrixWorld();
    }
    zoomBy(factor){this.zoom=clamp(this.zoom*factor,.65,3.8);this.updateCamera();}
    resetCamera(){this.zoom=1;this.yaw=.15;this.pitch=.81;this.panX=0;this.panZ=0;this.updateCamera();}
    project(x,z,y=0){if(typeof x==='object'){y=x.y||0;z=x.z;x=x.x;}const v=new T.Vector3(x,y,z).project(this.camera);return{x:(v.x*.5+.5)*this.width,y:(-.5*v.y+.5)*this.heightPx,visible:v.z>=-1&&v.z<=1};}
    unproject(x,y){if(typeof x==='object'){y=x.y;x=x.x;}this.pointer.set(x/this.width*2-1,1-y/this.heightPx*2);this.raycaster.setFromCamera(this.pointer,this.camera);const p=new T.Vector3();if(!this.raycaster.ray.intersectPlane(this.groundPlane,p))return{x:0,z:0};return{x:p.x,z:p.z};}
    hit(x,y){let best=null,distance=23;for(const u of this.game.units){if(!u.alive)continue;const p=this.project(u.x,u.z,2.4),d=Math.hypot(p.x-x,p.y-y);if(d<distance){best=u;distance=d;}}return best;}
    bind(){
      this.handlers={};const pos=e=>{const r=this.canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
      this.handlers.pointerdown=e=>{if(![0,1,2].includes(e.button))return;const p=pos(e);this.drag={...p,button:e.button,panX:this.panX,panZ:this.panZ,yaw:this.yaw,pitch:this.pitch,moved:false};this.canvas.setPointerCapture(e.pointerId);};
      this.handlers.pointermove=e=>{const p=pos(e),d=this.drag;if(d){const dx=p.x-d.x,dy=p.y-d.y;if(Math.hypot(dx,dy)>5)d.moved=true;if(d.moved){if(d.button===2){this.yaw=d.yaw-dx*.006;this.pitch=clamp(d.pitch+dy*.004,.45,1.22);}else{const f=(this.camera.right-this.camera.left)/this.width;this.panX=d.panX-dx*f*Math.cos(this.yaw)-dy*f*Math.sin(this.yaw);this.panZ=d.panZ+dx*f*Math.sin(this.yaw)-dy*f*Math.cos(this.yaw);}this.updateCamera();this.canvas.style.cursor='grabbing';return;}}this.canvas.style.cursor=this.hit(p.x,p.y)?'pointer':'crosshair';};
      this.handlers.pointerup=e=>{const p=pos(e),d=this.drag;this.drag=null;this.canvas.style.cursor='crosshair';if(!d||d.moved||d.button!==0)return;const u=this.hit(p.x,p.y);if(u){u.team===0?this.options.onSelect?.(u.id,e.shiftKey):this.options.onEnemy?.(u.id);return;}const point=this.unproject(p.x,p.y);if(this.mode==='arathi'&&this.options.onBase){const base=this.bases().find(b=>Math.hypot(b.x-point.x,b.z-point.z)<4.5);if(base){this.options.onBase(base.id);return;}}if(Math.abs(point.x)<54&&Math.abs(point.z)<30){this.options.onMove?.(point);this.pulses.push({x:point.x,z:point.z,color:GOLD,radius:2.3,life:1.15,maxLife:1.15});}};
      this.handlers.pointercancel=()=>{this.drag=null;};this.handlers.wheel=e=>{e.preventDefault();this.zoomBy(e.deltaY<0?1.1:1/1.1);};this.handlers.contextmenu=e=>e.preventDefault();
      for(const [name,fn]of Object.entries(this.handlers))this.canvas.addEventListener(name,fn,name==='wheel'?{passive:false}:undefined);
    }
    animateFlag(flag,time){const a=flag.cloth.geometry.getAttribute('position');for(let i=0;i<a.count;i++){const x=flag.vertices[i*3],y=flag.vertices[i*3+1];a.setZ(i,Math.sin(time*3.8+x*2.3+y*.4)*.19*(x+1.2)/2.4);}a.needsUpdate=true;flag.cloth.geometry.computeVertexNormals();}
    updateUnits(dt){
      const selected=new Set(this.options.getSelection?.()||[]),active=new Set();
      for(const u of this.game.units){
        active.add(u.id);const data=this.units.get(u.id)||this.makeUnit(u),g=data.group;
        const move=Math.hypot(u.x-data.lastX,u.z-data.lastZ)>dt*.15;
        if(Math.hypot(u.x-g.position.x,u.z-g.position.z)>15||this.game.time===0)g.position.set(u.x,this.height(u.x,u.z),u.z);
        else g.position.lerp(new T.Vector3(u.x,this.height(u.x,u.z),u.z),Math.min(1,dt*20));
        g.visible=u.alive||u.respawn>7;g.rotation.z=u.alive?0:-Math.PI/2;
        const targetAngle=Math.PI/2-(u.facing||0),delta=Math.atan2(Math.sin(targetAngle-data.body.rotation.y),Math.cos(targetAngle-data.body.rotation.y));data.body.rotation.y+=delta*Math.min(1,dt*12);
        data.flash=Math.max(0,data.flash-dt);const phase=this.game.time*9+data.phase;
        data.body.position.y=u.alive&&move?Math.sin(phase*2)*.065:Math.sin(this.t*2+data.phase)*.035;
        data.arms.forEach((arm,i)=>{arm.rotation.x=data.flash>0?-.9+Math.sin(data.flash*13)*.4:move?Math.sin(phase+i*Math.PI)*.55:0;});data.legs.forEach((leg,i)=>leg.rotation.x=move?Math.sin(phase+i*Math.PI)*.55:0);
        data.selection.visible=u.alive&&selected.has(u.id);data.selection.material.color.setHex(GOLD);
        const statuses=u.statuses||[],has=kind=>statuses.some(s=>s.kind===kind&&s.remaining>0);
        data.shield.visible=u.alive&&has('shield');data.shield.rotation.y=this.t*.4;data.shield.material.opacity=.12+Math.sin(this.t*3)*.035;
        const rootStatus=has('root'),stun=has('stun'),heal=has('hot'),summon=has('summon');data.statusRing.visible=u.alive&&(rootStatus||stun||heal||summon);
        data.statusRing.material.color.set(rootStatus?0x9ee7ff:stun?0xffd46c:heal?0x72e7a6:0xc17be8);data.statusRing.rotation.z=this.t*.6;
        data.body.visible=!has('stealth')||Math.sin(this.t*6)>.05;
        data.label.position.set(g.position.x,this.height(u.x,u.z)+5.5,g.position.z);data.label.visible=u.alive||u.respawn>0;this.paintUnitLabel(data,u);
        data.lastX=u.x;data.lastZ=u.z;
      }
      for(const[id,data]of this.units){if(!active.has(id)){this.actorRoot.remove(data.group);this.scene.remove(data.label);this.disposeObject(data.group);this.disposeObject(data.label);this.units.delete(id);}}
    }
    updateObjectives(){
      if(this.mode==='arathi'){
        for(const base of this.bases()){
          const o=this.objectives.get(base.id);if(!o)continue;
          const owner=base.owner,attacker=base.capturingTeam,state=[owner,attacker,Math.round((base.progress||0)*100),base.contested].join('/');
          const color=owner==null?0xd7c78c:TEAM[owner];o.ring.material.color.setHex(base.contested?0xffdb7d:color);o.ring.material.opacity=base.contested?.55+Math.sin(this.t*5)*.3:.7;
          o.flag.cloth.material.color.setHex(attacker!=null?TEAM[attacker]:owner!=null?TEAM[owner]:0x9c9065);this.animateFlag(o.flag,this.t);
          if(o.state!==state){const word=base.contested?'CONTESTED':attacker!=null?`CAPTURING ${Math.round((base.progress||0)*100)}%`:owner===0?'ALLIANCE':owner===1?'HORDE':'NEUTRAL';this.paintTextSprite(o.progress,word,base.contested?'#ffe6a4':owner===0?'#a0d7ff':owner===1?'#ffad8e':'#e1d4ae');o.state=state;}
        }
      }else{
        (this.game.flags||[]).forEach((f,i)=>{const o=this.flagObjects[i];if(!o)return;const carrier=f.carrier?this.game.units.find(u=>u.id===f.carrier):null;o.group.position.set(carrier?carrier.x:f.x,this.height(f.x,f.z)+(carrier?2.5:0),carrier?carrier.z:f.z);o.group.scale.setScalar(carrier?.58:1);this.animateFlag(o,this.t);});
      }
      this.spinners.forEach((g,i)=>{g.rotation.z=this.t*.32+i;});
    }
    updateVfx(dt){
      this.particles=this.particles.filter(p=>p.life>0);let count=0;
      for(const p of this.particles){p.life-=dt;p.x+=(p.vx||0)*dt;p.y+=(p.vy||0)*dt;p.z+=(p.vz||0)*dt;p.vy-=dt*2;if(p.y<this.height(p.x,p.z))p.life=0;const i=count++*3,f=clamp(p.life/(p.maxLife||1),0,1);this.particlePositions[i]=p.x;this.particlePositions[i+1]=p.y;this.particlePositions[i+2]=p.z;this.particleColors[i]=p.color.r*f;this.particleColors[i+1]=p.color.g*f;this.particleColors[i+2]=p.color.b*f;if(count>=700)break;}
      this.particleGeometry.setDrawRange(0,count);this.particleGeometry.attributes.position.needsUpdate=true;this.particleGeometry.attributes.color.needsUpdate=true;
      this.pulses=this.pulses.filter(p=>p.life>0).slice(-32);
      this.ringPool.forEach((m,i)=>{const p=this.pulses[i];m.visible=!!p;if(!p)return;p.life-=dt;const t=1-p.life/p.maxLife;m.position.set(p.x,this.height(p.x,p.z)+.17,p.z);m.scale.setScalar(p.radius*(.35+t*.75));m.material.color.set(p.color);m.material.opacity=Math.max(0,(1-t)*.8);});
      this.beams=this.beams.filter(b=>b.life>0);let n=0;
      const segment=(a,b,color)=>{if(n>=512)return;const i=n++*6;this.linePositions.set([a.x,a.y,a.z,b.x,b.y,b.z],i);this.lineColors.set([color.r,color.g,color.b,color.r,color.g,color.b],i);};
      for(const beam of this.beams){beam.life-=dt;const c=new T.Color(beam.color),t=1-beam.life/beam.maxLife,start=new T.Vector3(beam.x,3.2,beam.z),end=new T.Vector3(beam.tx,2.2,beam.tz);if(beam.kind==='lightning'||beam.kind==='heal'){
          let prev=start;for(let k=1;k<=9;k++){const f=k/9,p=start.clone().lerp(end,f);p.y+=beam.kind==='heal'?Math.sin(f*Math.PI)*4:Math.sin(k*8+this.t*25)*.7;p.x+=beam.kind==='lightning'?Math.cos(k*9+this.t*30)*.5:0;segment(prev,p,c);prev=p;}
        }else{const head=start.clone().lerp(end,Math.min(1,t*1.8)),tail=start.clone().lerp(end,Math.max(0,t*1.8-.25));head.y+=Math.sin(t*Math.PI)*2;segment(tail,head,c);if(this.particles.length<650)this.particles.push({x:head.x,y:head.y,z:head.z,vx:0,vy:.2,vz:0,life:.2,maxLife:.2,color:c});}
      }
      this.lineGeometry.setDrawRange(0,n*2);this.lineGeometry.attributes.position.needsUpdate=true;this.lineGeometry.attributes.color.needsUpdate=true;
      // Floating combat text uses a small fixed sprite pool.
      this.floaterPool=this.floaterPool||[];this.floaters=this.floaters.filter(f=>f.life>0).slice(-25);
      while(this.floaterPool.length<this.floaters.length){const s=this.textSprite('','#fff',4.5,1.8);s.renderOrder=15;this.vfxRoot.add(s);this.floaterPool.push(s);}
      this.floaterPool.forEach((s,i)=>{const f=this.floaters[i];s.visible=!!f;if(!f)return;f.life-=dt;f.y+=dt*2.8;s.position.set(f.x,f.y,f.z);s.material.opacity=Math.max(0,f.life/f.maxLife);if(s.userData.current!==f.text+f.color){this.paintTextSprite(s,f.text,f.color);s.userData.current=f.text+f.color;}});
    }
    draw(now){
      if(this.disposed||this.lost)return;const dt=Math.min(.05,Math.max(0,now-(this.lastTime||now)));this.lastTime=now;this.t=now;
      if((this.game.battleground||'warsong')!==this.mode)this.buildWorld();
      if(this.game.time<this.lastGameTime){this.beams=[];this.particles=[];this.pulses=[];this.floaters=[];for(const data of this.units.values())data.lastLabel='';}this.lastGameTime=this.game.time;
      this.updateUnits(dt);this.updateObjectives();this.updateVfx(dt);this.renderer.render(this.scene,this.camera);
    }
    disposeObject(obj){obj.traverse(child=>{if(child.geometry&&!Object.values(this.geos||{}).includes(child.geometry))child.geometry.dispose();if(child.material&&child.material!==this.mat&&!Array.from(this.basicColors?.values()||[]).includes(child.material)){const mats=Array.isArray(child.material)?child.material:[child.material];for(const m of mats){m.map?.dispose();m.dispose();}}});}
    dispose(){if(this.disposed)return;this.disposed=true;this.resizeObserver?.disconnect();for(const[name,fn]of Object.entries(this.handlers||{}))this.canvas.removeEventListener(name,fn);this.canvas.removeEventListener('webglcontextlost',this.contextLost);this.canvas.removeEventListener('webglcontextrestored',this.contextRestored);this.disposeObject(this.scene);for(const g of Object.values(this.geos))g.dispose();for(const m of this.basicColors.values())m.dispose();this.mat.dispose();this.renderer.dispose();}
  }
  WG.Renderer3D=Renderer3D;
})(typeof window!=='undefined'?window:globalThis);
