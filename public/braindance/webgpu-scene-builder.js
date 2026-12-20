// Digital Pensieve Braindance: procedurally authored, non-calibrated game-reference dioramas.
// Every object position comes from visual_reconstruction, NOT from extracted game geometry.
import * as THREE from 'three/webgpu';
import {createSceneAssetLoader,disposeObjectTrees} from './webgpu-asset-loader.js';
import {refinePenthouseSecondaryProps} from './webgpu-penthouse-details.js';

const Y=new THREE.Vector3(0,1,0);
const v=a=>new THREE.Vector3(...a);
const C=s=>new THREE.Color(s);
// Deterministic, original procedurally painted PBR textures; no copyrighted game textures.
// Reused between scenes so material changes do not continuously allocate GPU textures.
const textureCache=new Map();
function paintedTexture(kind,hex){
  const key=kind+'|'+hex;
  if(textureCache.has(key))return textureCache.get(key);
  const size=256,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const base=new THREE.Color(hex).convertLinearToSRGB();
  const br=Math.round(255*base.r),bg=Math.round(255*base.g),bb=Math.round(255*base.b);
  let seed=2166136261;for(const c of key)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const pixels=ctx.createImageData(size,size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4,noise=(rand()-.5)*35;
    let detail=0;
    if(kind==='polished-tile'){const grout=x%64<2||y%64<2;detail=grout?-42:Math.sin((x+y)*.07)*5;}
    else if(kind==='planks'){detail=Math.sin(y*.44+Math.sin(x*.13)*2)*13+(y%52<2?-43:0)+Math.sin(x*.009)*8;}
    else if(kind==='barn-dirt'){detail=Math.sin(x*.05)*12+Math.cos(y*.07)*10+(rand()>.996?45:0);}
    else if(kind==='concrete'){detail=Math.sin(x*.13+y*.11)*9+(Math.floor(x/47)+Math.floor(y/73))%3*5;}
    else if(kind==='masonry'){detail=(y%54<3||x%112<2?-37:0)+Math.sin(y*.19)*6;}
    else if(kind==='fabric'){detail=((x%5===0||y%5===0)?-14:2)+Math.sin(x*.42+y*.4)*5;}
    else if(kind==='brushed-metal'){detail=Math.sin(y*.91)*10+(rand()>.99?-29:0);}
    else if(kind==='scuffed-leather'){detail=Math.sin(x*.13)*3+Math.sin(y*.17)*5;}
    const shade=Math.max(.45,Math.min(1.25,1+(noise+detail)/150));
    pixels.data[i]=Math.max(0,Math.min(255,Math.round(br*shade)));
    pixels.data[i+1]=Math.max(0,Math.min(255,Math.round(bg*shade)));
    pixels.data[i+2]=Math.max(0,Math.min(255,Math.round(bb*shade)));
    pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  ctx.globalAlpha=.2;
  if(kind==='barn-dirt'||kind==='concrete'){
    for(let i=0;i<65;i++){
      const r=1+rand()*18;ctx.fillStyle=rand()>.5?'#181a1c':'#a8b0a2';
      ctx.beginPath();ctx.ellipse(rand()*size,rand()*size,r,r*.24,rand()*3,0,Math.PI*2);ctx.fill();
    }
  }
  ctx.globalAlpha=1;
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(3,3);
  tex.anisotropy=4;tex.userData.braindanceShared=true;
  textureCache.set(key,tex);return tex;
}
const surface=(color,roughness=.72,metalness=.12,opacity=1,emissive=null,pattern=null)=>{
  const map=pattern?paintedTexture(pattern,color):null;
  const m=new THREE.MeshStandardMaterial({color:map?'#ffffff':color,map,
    roughness,metalness,transparent:opacity<1,opacity,side:THREE.DoubleSide});
  if(emissive){m.emissive=new THREE.Color(emissive);m.emissiveIntensity=.42;}
  return m;
};
const emissive=(color,opacity=.95)=>new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,side:THREE.DoubleSide,depthWrite:opacity===1});
const box=(group,w,h,d,x,y,z,mat)=>{
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
  mesh.position.set(x,y,z);group.add(mesh);return mesh;
};
const orb=(group,x,y,z,rx,ry,rz,mat)=>{
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,18,12),mat);
  mesh.position.set(x,y,z);mesh.scale.set(rx,ry,rz);group.add(mesh);return mesh;
};
const tube=(group,r,h,x,y,z,mat,r2=r)=>{
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r2,h,14),mat);
  mesh.position.set(x,y,z);group.add(mesh);return mesh;
};
function glyph(text,{fg='#b9ffff',bg='#08202a',w=512,h=144}={}){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  ctx.strokeStyle=fg;ctx.globalAlpha=.5;ctx.lineWidth=4;ctx.strokeRect(5,5,w-10,h-10);ctx.globalAlpha=1;
  ctx.fillStyle=fg;ctx.font='bold 39px ui-monospace,Menlo,monospace';
  ctx.textAlign='center';ctx.textBaseline='middle';
  const t=String(text||'DATA');let displayed=t;
  while(ctx.measureText(displayed).width>w-42&&displayed.length>6)displayed=displayed.slice(0,-2)+'…';
  ctx.fillText(displayed,w/2,h/2);
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}
function panel(g,words,w,h,z=0,fg='#8ff7e8'){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
    new THREE.MeshBasicMaterial({map:glyph(words,{fg}),transparent:true,side:THREE.DoubleSide,depthWrite:false}));
  m.position.z=z;g.add(m);return m;
}
function item(o,style){
  const g=new THREE.Group();g.position.copy(v(o.position));
  const [w,h,d]=o.size;const trim=surface(style.trim,.4,.52),walls=surface(style.walls),floor=surface(style.floor);
  const mint=emissive(style.key,.83),faint=emissive('#92d8d2',.58),hot=emissive('#ff6d83',.8);
  const wood=surface(o.color||'#53656b',.82,.08,1,null,'scuffed-leather');
  const metal=surface('#687e86',.34,.68,1,null,'brushed-metal');
  const dark=surface('#18252a',.55,.50,1,null,'brushed-metal');
  const glow=surface(style.key,.42,.38,.87,style.key);
  // Positions are relative to the object root. Layout is intentionally synthetic.
  switch(o.kind){
    case 'person':{
      const skin=surface('#b99683',.9,.01),cloth=surface(o.color||'#4b7e83',.86,.03,1,null,'fabric');
      const hair=surface('#24252b',.82,.03),shoe=surface('#171c21',.36,.2);
      // Approximate clothed anatomical silhouette with sleeve/leg articulation, collar and hair.
      const chest=orb(g,0,1.22,0,.31,.46,.21,cloth);
      orb(g,0,.81,0,.245,.22,.19,cloth);
      tube(g,.092,.17,0,1.63,0,skin);
      orb(g,0,1.81,0,.19,.23,.19,skin);
      orb(g,0,1.965,-.06,.20,.12,.20,hair);
      for(const sign of [-1,1]){
        const upper=tube(g,.095,.48,sign*.34,1.36,0,cloth);
        upper.rotation.z=sign*.18;
        const forearm=tube(g,.077,.45,sign*.385,.96,.08,cloth);
        forearm.rotation.z=sign*.07;
        orb(g,sign*.4,.73,.1,.09,.11,.09,skin);
        tube(g,.125,.66,sign*.14,.42,0,cloth);
        orb(g,sign*.14,.77,0,.13,.17,.12,cloth);
        box(g,.27,.1,.42,sign*.14,.06,.08,shoe);
      }
      // Two chest seams + simple collar contours improve close inspection.
      const collar=surface('#d5d6d3',.94,.02,1,null,'fabric');
      box(g,.24,.025,.025,0,1.55,.19,collar);
      break;
    }
    case 'cow':{
      const hide=surface(o.color||'#b6aca0',.95,.01,1,null,'fabric');
      orb(g,0,1.13,0,w*.47,h*.32,d*.49,hide);
      orb(g,w*.41,1.3,0,.43,.38,.36,hide);
      orb(g,w*.64,1.18,0,.19,.14,.22,skinLike());
      for(const x of [-.6,.6])for(const z of [-.28,.28]){
        tube(g,.12,.75,x,.46,z,hide);
        box(g,.27,.15,.25,x,.09,z,dark);
      }
      for(const z of [-.22,.22]){
        tube(g,.045,.27,w*.53,1.68,z,metal);
        orb(g,w*.51,1.46,z*.8,.12,.13,.10,hide);
      }
      // Painted patches and visible udder / tail, still only an approximation.
      orb(g,-w*.22,1.19,d*.42,.23,.14,.015,dark);
      orb(g,0,.67,0,.18,.15,.16,surface('#ba8c86'));
      const tail=tube(g,.035,.65,-w*.48,1.11,0,hide);tail.rotation.z=.6;
      break;
    }
    case 'patient':{
      box(g,w*1.2,.12,d*1.2,0,.66,0,metal);
      box(g,w*.12,.66,d*1.1,0,.33,0,dark);
      orb(g,0,1.02,-.45,.22,.15,.25,wood);
      box(g,.4,.11,1.05,0,.89,.17,wood);
      box(g,w*1.3,.42,.22,0,.42,d*.49,dark);
      break;
    }
    case 'table':case 'counter':case 'bench':{
      box(g,w,.12,d,0,h*.76,0,o.kind==='bench'?wood:trim);
      for(const x of [-w*.4,w*.4])for(const z of [-d*.38,d*.38]){
        box(g,.1,h*.72,.1,x,h*.36,z,dark);
      }
      if(o.kind==='counter')box(g,w,h*.7,d*.65,0,h*.35,0,wood);
      break;
    }
    case 'chair':{
      box(g,w,.14,d,0,.54,0,wood);
      box(g,w,.84,.12,0,1.0,-d*.45,wood);
      for(const x of [-w*.34,w*.34])for(const z of [-d*.33,d*.33])box(g,.08,.5,.08,x,.26,z,dark);
      break;
    }
    case 'sofa':{
      const cloth=surface(o.color||'#a1a3a1',.95,.01,1,null,'fabric');
      box(g,w,h*.3,d,0,h*.23,0,dark);
      box(g,w*.99,h*.35,d*.85,0,h*.48,0,cloth);
      box(g,w*.99,h*.65,d*.26,0,h*.62,-d*.4,cloth);
      for(const x of [-w*.43,w*.43])box(g,.22,h*.61,d*.86,x,h*.44,0,cloth);
      for(let n=0;n<3;n++){
        const cx=(n-1)*w*.27;
        orb(g,cx,h*.58,d*.15,w*.14,.10,d*.22,cloth);
        box(g,.012,.012,d*.85,cx+w*.12,h*.62,0,wood);
      }
      break;
    }
    case 'bed':{
      box(g,w,.44,d,0,.32,0,wood);box(g,w*.95,.2,d*.84,0,.65,0,surface('#a7c9c7',.9,.0));
      for(const x of [-.7,.7])box(g,w*.25,.13,.45,x,.78,-d*.27,trim);
      break;
    }
    case 'shelf':{
      for(let i=0;i<4;i++)box(g,w,.08,d,0,(i+.3)*h/4,0,metal);
      for(const x of [-w*.45,w*.45])box(g,.07,h,.07,x,h*.5,0,dark);
      for(let i=0;i<10;i++)box(g,.11,.19,.24,(i%4-1.5)*w*.22,(.65+Math.floor(i/4))*h*.25,(i%2-.5)*d*.3,wood);
      break;
    }
    case 'console':case 'register':{
      box(g,w,h*.68,d,0,h*.38,0,metal);
      box(g,w*.8,h*.3,.05,0,h*.82,d*.32,dark);
      box(g,w*.66,h*.22,.062,0,h*.82,d*.36,mint);
      for(let i=0;i<4;i++)box(g,.09,.02,.08,-w*.25+i*.16,h*.74,d*.47,trim);
      break;
    }
    case 'screen':case 'window':case 'board':case 'decal':case 'sign':case 'hologram':{
      const base=o.kind==='hologram'?emissive(style.fill,.3):o.kind==='window'?emissive('#6bb4d0',.19):o.kind==='board'?surface('#5d6968',.9,.1):dark;
      box(g,w,h,Math.max(.055,d),0,0,0,base);
      if(o.kind==='screen'||o.kind==='hologram'||o.kind==='sign'||o.kind==='board'||o.kind==='decal'){
        panel(g,o.label|| (o.kind==='hologram'?'HOLO: ANALYSIS':'RECORDING'),w*.87,h*.63,Math.max(.055,d)*.5+.015,o.kind==='hologram'?'#ff83b6':'#8ceee0');
      }else if(o.kind==='window'){
        for(let i=0;i<22;i++)box(g,.028,(.3+(i%5)*.22),.012,-w*.47+i*w*.043,-h*.23,.08,emissive(i%3?'#78bac3':'#ffab82',.75));
      }
      break;
    }
    case 'pistol':{
      box(g,w*.85,h*.6,d,0,.02,0,metal);
      box(g,w*.22,h,d*.7,-w*.2,-h*.33,0,dark);break;
    }
    case 'phone':case 'tablet':{
      box(g,w,h,d,0,0,0,dark);
      box(g,w*.8,Math.max(.025,h*.15),d*.8,0,h*.53,0,mint);break;
    }
    case 'security_arch':{
      for(const x of [-w*.5,w*.5])box(g,.22,h,.24,x,0,0,metal);
      box(g,w+.2,.26,.3,0,h*.48,0,metal);
      box(g,w*.65,.09,.1,0,h*.37,0,mint);break;
    }
    case 'camera':case 'turret':{
      orb(g,0,0,0,w*.4,h*.3,d*.4,metal);
      tube(g,.13,.56,0,-h*.18,0,dark);
      orb(g,0,-h*.42,d*.4,.16,.16,.18,hot);break;
    }
    case 'cabinet':{
      box(g,w,h,d,0,0,0,metal);
      box(g,w*.8,h*.65,.04,0,0,d*.52,dark);
      box(g,.06,h*.35,.06,w*.31,0,d*.57,trim);break;
    }
    case 'speaker':{
      box(g,w,h,d,0,0,0,dark);
      for(const y of [-h*.2,h*.2])orb(g,0,y,d*.53,w*.23,w*.23,.05,mint);break;
    }
    case 'pizza':case 'flyers':case 'bale':{
      box(g,w,Math.max(h,.05),d,0,0,0,o.kind==='bale'?surface('#b59758'):(o.kind==='pizza'?surface('#e6ab65'):surface('#cbd0b6')));
      if(o.kind!=='bale'){
        const tag=panel(g,o.label||(o.kind==='pizza'?'PIZZA':'FLYERS'),w*.85,d*.6,0,'#ec744d');
        tag.rotation.x=-Math.PI/2;tag.position.set(0,h*.5+.02,0);
      }
      break;
    }
    case 'coveralls':{
      box(g,w*.62,h*.58,d*.4,0,h*.14,0,wood);
      for(const x of [-.22,.22])box(g,w*.19,h*.4,d*.3,x,-h*.33,0,wood);
      for(const x of [-.40,.40])box(g,w*.19,h*.45,d*.3,x,h*.09,0,wood);
      panel(g,o.label||'UTILITY SUIT',w*.65,h*.15,d*.26,'#f6dd95');break;
    }
    case 'cup':case 'ice':{
      tube(g,w*.35,h*.8,0,0,0,metal);
      tube(g,w*.38,.05,0,h*.4,0,trim);
      if(o.kind==='ice')orb(g,0,h*.5,0,w*.31,.13,d*.3,mint);
      break;
    }
    case 'safe':{
      box(g,w,h,d,0,0,0,dark);
      box(g,w*.8,.03,d*.7,0,h*.5+.01,0,glow);break;
    }
    case 'pillar':{
      box(g,w,h,d,0,0,0,trim);
      box(g,w*1.35,.24,d*1.35,0,h*.48,0,metal);
      box(g,w*1.35,.24,d*1.35,0,-h*.48,0,metal);break;
    }
    case 'stairs':{
      const n=13;for(let i=0;i<n;i++){
       const ht=h*(i+1)/n;
       box(g,w,h/n,d/n,0,ht/2-h*.45,(i-(n-1)/2)*(d/n),floor);
      }break;
    }
    case 'glasscase':{
      box(g,w,.13,d,0,-h*.45,0,dark);
      box(g,w,h,d,0,0,0,emissive('#97e4ed',.2));
      for(const x of [-w*.4,w*.4])tube(g,.07,h*.4,x,-.12,0,trim);
      orb(g,0,.1,0,.3,.3,.22,trim);break;
    }
    case 'scanner':{
      tube(g,.14,h*.8,0,0,0,metal);
      orb(g,0,h*.4,0,w*.27,.12,.19,mint);
      orb(g,0,-h*.33,0,w*.35,.1,.15,mint);break;
    }
    case 'iv':{
      tube(g,.035,h*.85,0,0,0,metal);
      tube(g,.27,.06,0,-h*.45,0,metal);
      box(g,.3,.65,.2,.17,h*.27,0,glow);
      break;
    }
    case 'pipes':{
      for(let i=0;i<4;i++)box(g,w,.065,d,0,(-1.5+i)*.2,0,i%2?metal:trim);
      break;
    }
    case 'solar':{
      box(g,w,h,d,0,0,0,dark);
      for(let x=0;x<5;x++)for(let y=0;y<4;y++)box(g,w/6,h/5,.015,(x-2)*w/5,(y-1.5)*h/4,d*.52,emissive('#3f93b2',.8));
      break;
    }
    case 'barrels':{
      for(let i=0;i<4;i++)tube(g,.25,h*.6,(i%2-.5)*w*.42,-.02,(Math.floor(i/2)-.5)*d*.4,metal);
      break;
    }
    case 'clock':{
      const face=new THREE.Mesh(new THREE.CircleGeometry(w*.46,32),emissive('#ddd8b4'));
      face.position.z=d*.5+.01;g.add(face);
      box(g,.03,h*.32,.017,0,0,d*.6,dark);
      const hand=box(g,w*.24,.023,.02,w*.12,.06,d*.61,dark);hand.rotation.z=.5;
      break;
    }
    case 'towers':{
      for(let i=0;i<22;i++){
       const tower=box(g,w*.02+i%3*.04,h*(.2+i%5*.13),d*.2,(i-10.5)*w/22,-h*.3,0,dark);
       for(let j=0;j<5;j++)box(g,.035,.035,.01,tower.position.x,-h*.48+j*.17,d*.21,emissive(i%2?'#bdebd4':'#ffcfa0',.82));
      }
      break;
    }
    case 'altar':{
      box(g,w,h*.7,d,0,h*.15,0,metal);
      box(g,w*.6,h*.2,d*.6,0,h*.57,0,glow);break;
    }
    default:box(g,w,h,d,0,0,0,wood);
  }
  // Every clue target remains distinct and click-focusable, even if built from simple shapes.
  g.userData={id:o.id,kind:o.kind,label:o.label||o.id,authoring:"procedural_not_source_geometry"};
  return g;
}
function skinLike(){return surface('#bca5a2',.96,.01);}
function hotIntensity(template){
 if(template==='luxury_suite')return 22;
 if(template==='childhood_barn')return 12;
 if(template==='industrial_barn')return 18;
 if(template==='scav_editing_room')return 16;
 return 20;
}
// Original painted lighting/material studies, not photographs or extracted game art.
function penthouseTexture(kind){
 const key='penthouse-'+kind;if(textureCache.has(key))return textureCache.get(key);
 const canvas=document.createElement('canvas');canvas.width=kind==='environment'?1024:512;canvas.height=512;
 const ctx=canvas.getContext('2d');
 if(kind==='contact'){
   const gradient=ctx.createRadialGradient(256,256,35,256,256,256);
   gradient.addColorStop(0,'rgba(7,5,4,.55)');gradient.addColorStop(.45,'rgba(7,5,4,.28)');gradient.addColorStop(1,'rgba(7,5,4,0)');
   ctx.fillStyle=gradient;ctx.fillRect(0,0,512,512);
 }else if(kind==='environment'){
   const sky=ctx.createLinearGradient(0,0,0,512);sky.addColorStop(0,'#3b4d63');sky.addColorStop(.45,'#7b8493');sky.addColorStop(.55,'#706764');sky.addColorStop(1,'#16110f');
   ctx.fillStyle=sky;ctx.fillRect(0,0,1024,512);
   for(const [x,width,color] of [[160,200,'#acb9ca'],[730,90,'#ecd8b5']]){
     ctx.fillStyle=color;ctx.fillRect(x,150,width,170);
     ctx.fillStyle='#413c39';for(let j=1;j<4;j++)ctx.fillRect(x+j*width/4,150,5,170);
   }
 }else{
   ctx.fillStyle='#352821';ctx.fillRect(0,0,512,512);
   for(let plank=0;plank<8;plank++){
     const x=plank*64;ctx.fillStyle=['#3b2b22','#35261f','#433025','#30251f'][plank%4];ctx.fillRect(x+1,0,62,512);
     for(let line=0;line<30;line++){
       ctx.strokeStyle=line%3?'rgba(13,8,4,.12)':'rgba(203,160,112,.09)';ctx.lineWidth=.5+(line%3)*.3;ctx.beginPath();
       for(let y=0;y<=512;y+=8){const px=x+3+line*1.9+Math.sin(y*.018+line*.7)*1.1;y?ctx.lineTo(px,y):ctx.moveTo(px,y);}ctx.stroke();
     }
     ctx.fillStyle='#1d1713';ctx.fillRect(x,((plank*139)%400)+20,64,1);
   }
 }
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.userData.braindanceShared=true;
 if(kind==='wood'){texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(3,3);texture.anisotropy=8;}
 if(kind==='environment')texture.mapping=THREE.EquirectangularReflectionMapping;
 textureCache.set(key,texture);return texture;
}
function contactShadow(world,x,z,w,d,opacity=.75){
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshBasicMaterial({map:penthouseTexture('contact'),transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
 mesh.rotation.x=-Math.PI/2;mesh.position.set(x,.025,z);world.add(mesh);return mesh;
}
function penthouseIceBucket(){
 const group=new THREE.Group();group.name='Original brushed champagne bucket';
 const steel=new THREE.MeshStandardMaterial({color:'#b9b5a8',metalness:.88,roughness:.27});
 const profile=[[.115,0],[.13,.014],[.139,.06],[.175,.30],[.179,.33],[.173,.345],[.163,.34],[.160,.30],[.128,.04],[.04,.035]];
 const vessel=new THREE.Mesh(new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),48),steel);group.add(vessel);
 const lip=new THREE.Mesh(new THREE.TorusGeometry(.173,.009,8,48),steel);lip.rotation.x=Math.PI/2;lip.position.y=.335;group.add(lip);
 for(const sign of [-1,1]){
   const handle=new THREE.Mesh(new THREE.TorusGeometry(.048,.009,8,24),steel);handle.rotation.y=Math.PI/2;handle.position.set(sign*.19,.247,0);group.add(handle);
 }
 const ice=new THREE.MeshPhysicalMaterial({color:'#dcf4f5',roughness:.15,metalness:0,transparent:true,opacity:.67,transmission:.14,thickness:.04,ior:1.31});
 for(let i=0;i<11;i++){
   const cube=new THREE.Mesh(new THREE.DodecahedronGeometry(.045+(i%3)*.007),ice);
   cube.position.set(Math.sin(i*2.4)*.11,.29+(i%3)*.025,Math.cos(i*2.4)*.10);cube.rotation.set(i*.6,i*.7,i*.3);group.add(cube);
 }
 const bottle=new THREE.Group();bottle.position.set(.035,.19,-.025);bottle.rotation.z=-.18;group.add(bottle);
 const green=new THREE.MeshStandardMaterial({color:'#263629',roughness:.23,metalness:.15});
 const glass=new THREE.Mesh(new THREE.LatheGeometry([[.05,0],[.057,.02],[.057,.24],[.045,.27],[.022,.30],[.022,.44]].map(p=>new THREE.Vector2(...p)),24),green);bottle.add(glass);
 tube(bottle,.024,.12,0,.40,0,steel);
 group.traverse(object=>{if(object.isMesh){object.castShadow=!object.material.transparent;object.receiveShadow=!object.material.transparent;}});
 return group;
}
function penthouseArchitecture(world,spec){
 const [w,h,d]=spec.dimensions_m;
 const floor=new THREE.MeshStandardMaterial({map:penthouseTexture('wood'),roughness:.28,metalness:.08,envMapIntensity:.8});
 box(world,w,.16,d,0,-.13,0,floor).receiveShadow=true;
 const walnut=surface('#30231f',.46,.08),plaster=surface('#24242a',.84,.03),bronze=surface('#9c7958',.35,.72);
 const windowFallback=new THREE.Group();world.add(windowFallback);
 box(windowFallback,w,h,.14,0,h*.5,-d*.5,plaster);
 for(const x of [-w*.5,w*.5]){
   box(world,.16,h,d,x,h*.5,0,walnut);
   box(world,.09,.12,d,x-Math.sign(x)*.10,.06,0,bronze);
   for(let i=0;i<19;i++)box(world,.075,h-.3,.055,x-Math.sign(x)*.12,h*.5,-d*.45+i*d*.047,walnut);
 }
 box(world,w,.10,.12,0,.05,-d*.49,bronze);
 const pierWidth=(w-14)/2;
 for(const sign of [-1,1])box(world,pierWidth,h,.24,sign*(w/2-pierWidth/2),h*.5,-d*.5,walnut);
 box(world,w,h-4.1,.24,0,4.1+(h-4.1)/2,-d*.5,walnut);
 // A ceiling visible from inside keeps the distant skyline behind the glazing;
 // its one-sided panel retains the inspectable cutaway when orbiting above the room.
 const ceilingMaterial=surface('#343136',.92,.0);ceilingMaterial.side=THREE.FrontSide;
 const ceiling=new THREE.Mesh(new THREE.PlaneGeometry(w,d),ceilingMaterial);
 ceiling.rotation.x=Math.PI/2;ceiling.position.y=h;ceiling.receiveShadow=true;world.add(ceiling);
 for(const x of [-w*.25,0,w*.25])box(world,.12,.13,d,x,h-.065,0,walnut);
 for(const z of [-d*.25,d*.25])box(world,w,.13,.12,0,h-.065,z,walnut);
 for(const x of [-w*.34,w*.34]){
   box(world,.055,.035,d*.62,x,h-.145,-.3,surface('#ecd4ad',.7,.0,1,'#d1ac76'));
   const practical=new THREE.PointLight('#e3bc89',11,12,2);practical.position.set(x,h-.32,-.3);world.add(practical);
 }
 const rug=surface('#554c48',.98,.0,1,null,'fabric');
 box(world,8.3,.025,4.2,.25,.002,1.15,rug).receiveShadow=true;
 for(const [x,z,width,depth] of [[-2,1.7,3.8,1.9],[3.1,1.3,3.1,1.8],[.2,.5,3.0,1.65],[1,-1.5,.85,.85],[-1.8,.6,.75,.75]])contactShadow(world,x,z,width,depth);
 // A subdued, original skyline gives the glazing something spatial to reveal.
 const backdrop=new THREE.Mesh(new THREE.PlaneGeometry(80,35),new THREE.MeshBasicMaterial({color:'#677b8c',fog:false}));
 backdrop.position.set(0,8,-36);backdrop.userData.shadowDisabled=true;world.add(backdrop);
 const skyline=new THREE.Group();world.add(skyline);
 const building=surface('#283544',.6,.3),cityWindow=emissive('#dfc19b',.65);
 const buildings=[],windows=[];
 for(let i=0;i<36;i++){
   const x=(i-17.5)*1.8,z=-11-(i%5)*3,height=3+Math.abs(Math.sin(i*12.51))*14,width=.8+(i%3)*.45;
   buildings.push({position:[x,height*.5-4,z],scale:[width,height,1.3]});
   for(let row=0;row<7;row++)for(let col=0;col<2;col++){
     if((row+col+i)%4===0)continue;
     windows.push({position:[x+(col-.5)*width*.48,-3+row*height/8,z+.66],scale:[.10,.17,.012]});
   }
 }
 for(const [instances,material] of [[buildings,building],[windows,cityWindow]]){
   const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,instances.length);
   const matrix=new THREE.Object3D();
   instances.forEach((instance,index)=>{matrix.position.set(...instance.position);matrix.scale.set(...instance.scale);matrix.updateMatrix();mesh.setMatrixAt(index,matrix.matrix);});
   mesh.instanceMatrix.needsUpdate=true;mesh.userData.shadowDisabled=true;mesh.computeBoundingSphere();skyline.add(mesh);
 }
 for(const [x,z] of [[-6.3,2.1],[6.8,-.6]]){
   tube(world,.16,.05,x,.03,z,bronze);tube(world,.025,1.6,x,.82,z,bronze);
   const shade=surface('#f0d7ad',.52,.0,1,'#eac396');tube(world,.14,1.05,x,1.32,z,shade);
   const light=new THREE.PointLight('#ffcf95',18,8,2);light.position.set(x,1.6,z);world.add(light);
 }
 const windowLight=new THREE.DirectionalLight('#c5d9f2',1.8);windowLight.position.set(-3,6,-8);windowLight.target.position.set(0,0,1);world.add(windowLight,windowLight.target);
 return {windowFallback,environment:penthouseTexture('environment')};
}
function architecture(world,spec){
 const [w,h,d]=spec.dimensions_m,sty=spec.palette;
 const barn=spec.template.includes('barn');
 const hotel=spec.template==='luxury_suite';
 if(hotel)return penthouseArchitecture(world,spec);
 const floorPattern=hotel?'polished-tile':barn?'barn-dirt':spec.template==='school_cafeteria'?'polished-tile':'concrete';
 const wallPattern=barn?'planks':spec.template==='pacifica_church'?'masonry':hotel?'fabric':'concrete';
 const floor=surface(sty.floor,hotel?.19:.87,hotel?.22:.02,1,null,floorPattern);
 const wall=surface(sty.walls,.85,.04,1,null,wallPattern);
 const metal=surface(sty.trim,.39,.63,1,null,'brushed-metal');
 const trace=emissive(sty.fill,.07);
 // Open front for an inspectable diorama; real-world dimensions are NOT claimed.
 box(world,w,.16,d,0,-.13,0,floor);
 box(world,w,h,.14,0,h*.5,-d*.5,wall);
 box(world,.14,h,d,-w*.5,h*.5,0,wall);
 box(world,.14,h,d,w*.5,h*.5,0,wall);
// Physical room accents. These are original scene dressing, not extracted game meshes.
 const trimBase=surface(sty.trim,.47,.40,1,null,'brushed-metal');
 for(const x of [-w*.497,w*.497])box(world,.10,.14,d,x,.06,0,trimBase);
 box(world,w,.14,.10,0,.06,-d*.497,trimBase);
 for(let i=0;i<3;i++){
   const x=(-.30+i*.30)*w,z=(-.30+(i%2)*.17)*d;
   const fixture=new THREE.PointLight(i%2===0?sty.key:sty.fill,hotIntensity(spec.template),Math.min(22,d*.86),2);
   fixture.position.set(x,h*.89,z);world.add(fixture);
   const diffuser=surface('#e2eff1',.42,.12,.86,sty.key);
   box(world,.74,.06,.28,x,h*.94,z,diffuser);
 }
 // Small surface imperfections and ambient occlusion approximations.
 // The procedural stains carry no semantic clue or measured coordinates.
 if(barn||spec.template==='scav_editing_room'||spec.template==='city_hall_security'){
   let seed=123;
   for(const char of spec.template)seed=Math.imul(seed^char.charCodeAt(0),16777619)>>>0;
   const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
   const mat=new THREE.MeshBasicMaterial({color:sty.walls,transparent:true,opacity:.22,depthWrite:false,side:THREE.DoubleSide});
   for(let i=0;i<34;i++){
     const blot=new THREE.Mesh(new THREE.CircleGeometry(.05+rand()*.36,9),mat);
     blot.rotation.x=-Math.PI/2;
     blot.scale.set(1.2+rand()*2,.3+rand(),1);
     blot.position.set((rand()-.5)*w*.92,.003,(rand()-.5)*d*.92);
     world.add(blot);
   }
 }

 for(let x=-w/2;x<w/2;x+=1.2)box(world,.013,.012,d,x,.012,0,trace);
 for(let z=-d/2;z<d/2;z+=1.2)box(world,w,.012,.013,0,.015,z,trace);
 const beamCount=Math.max(3,Math.ceil(d/3));
 for(let i=0;i<=beamCount;i++){
  const z=-d/2+i*d/beamCount;
  box(world,w,.13,.15,0,h-.14,z,metal);
 }
 for(let i=0;i<4;i++){
   const x=(-.39+i*.26)*w;
   box(world,.04,.055,d*.4,x,h-.16,0,emissive(sty.key,.65));
 }
 if(spec.template.includes('barn')){
   for(let z=-d*.4;z<d*.5;z+=3.2)for(const x of [-w*.44,w*.44]){
     box(world,.27,h,.27,x,h*.5,z,metal);
     box(world,w*.86,.15,.12,0,h*.67,z,metal);
   }
 }else if(spec.template==='pacifica_church'){
   for(let z=-d*.4;z<d*.35;z+=4.5){
     for(const x of [-w*.36,w*.36])box(world,.75,h,.75,x,h*.5,z,metal);
   }
 }else if(spec.template==='luxury_suite'){
   for(let i=0;i<36;i++){
     const x=-w*.43+i*w*.024;const height=.2+Math.abs(Math.sin(i*9.17))*2.7;
     box(world,.07,height,.06,x,.2+height*.5,-d*.49,emissive(i%3?'#cfe7e8':'#f0bdad',.83));
   }
 }
}
function clamp01(t){return Math.min(1,Math.max(0,t));}
export function createBraindanceDiorama(sceneDoc){
 const spec=sceneDoc.visual_reconstruction;
 if(!spec)throw Error('This case has no procedural scene specification');
 const world=new THREE.Group();world.name='Illustrative braindance — '+sceneDoc.title;
 const architectural=architecture(world,spec);
 const refs=new Map();
 for(const obj of spec.objects){const g=item(obj,spec.palette);world.add(g);refs.set(obj.id,g);}
 if(sceneDoc.id==='cp2077-yorinobu-suite')refinePenthouseSecondaryProps(refs);
 let disposed=false;
 const assetLoader=sceneDoc.id==='cp2077-yorinobu-suite'?createSceneAssetLoader('./assets/penthouse/manifest.json'):null;
 const assetState=assetLoader?.state||{status:'ready',total:0,pending:0,loaded:0,failed:0,instances:0,bytes:0,errors:[]};
 const replacements=[];
 function replace(id,assetId,{offset=[0,0,0],scale=[1,1,1],yaw=0,onReady}={}){
   const anchor=refs.get(id);if(!anchor)return Promise.resolve();
   const fallback=new THREE.Group();fallback.name='Loading fallback: '+id;
   for(const child of [...anchor.children])fallback.add(child);anchor.add(fallback);
   const record={anchorId:id,assetId,status:'loading'};replacements.push(record);
   return assetLoader.instantiate(assetId).then(({model})=>{
     if(disposed)return;
     model.position.set(...offset);model.scale.set(...scale);model.rotation.y=yaw;
     anchor.add(model);fallback.visible=false;record.status='loaded';onReady?.();
   }).catch(error=>{record.status=disposed?'disposed':'fallback';if(!disposed)record.error=error.message;});
 }
 const assetTasks=[];
 if(assetLoader){
   assetTasks.push(replace('sofa-1','lounge-chair',{offset:[0,-.5,0],yaw:.08}));
   assetTasks.push(replace('sofa-2','lounge-chair',{offset:[0,-.5,0],scale:[.78,1,.92],yaw:-.20}));
   assetTasks.push(replace('coffee-table','coffee-table',{offset:[0,-.57,0],onReady:()=>{
     // Preserve the story anchor; only the illustrative prop is grounded on the new table.
     const anchor=refs.get('ice-bucket');if(!anchor)return;
     for(const child of anchor.children)child.visible=false;
     const bucket=penthouseIceBucket();bucket.position.y=-.69;anchor.add(bucket);
   }}));
   assetTasks.push(replace('city-window','window-assembly',{offset:[0,-2.2,0],onReady:()=>{
     architectural.windowFallback.visible=false;
     if(refs.get('holo-wall'))refs.get('holo-wall').visible=false;
   }}));
   assetTasks.push(replace('Yorinobu','clothed-adult',{yaw:.10}));
   assetTasks.push(replace('Evelyn','clothed-adult',{scale:[.94,.957,.94],yaw:-.35}));
   const decor=item({id:'penthouse-decor',kind:'counter',position:[-.6,0,-4.85],size:[2.7,.75,.6]},spec.palette);
   world.add(decor);refs.set('penthouse-decor',decor);
   assetTasks.push(replace('penthouse-decor','decor-group'));
   world.traverse(object=>{if(object.isMesh&&!object.material?.transparent&&!object.userData.shadowDisabled){object.castShadow=true;object.receiveShadow=true;}});
 }
 const assetsReady=Promise.all(assetTasks).then(()=>({state:assetState,replacements}));
 const markers=[];
 for(const event of sceneDoc.events){
   const anchor=refs.get(event.anchor_id);if(!anchor)continue;
   const ring=new THREE.Mesh(new THREE.TorusGeometry(.27,.028,6,32),
       emissive(event.layer==='thermal'?'#7ac8ff':event.layer==='audio'?'#60ed97':'#ffd66c',.88));
   const at=anchor.position.clone();at.y+=Math.max(.35,(spec.objects.find(x=>x.id===event.anchor_id)?.size[1]||1)*.55+.32);
   ring.position.copy(at);ring.name='Clue: '+event.subject;
   world.add(ring);markers.push({event,ring,baseY:at.y,anchor});
 }
 const pth=spec.path||[[0,1.5,0],[0,1.5,0]];
 const origin=new THREE.Group();
 const core=new THREE.Mesh(new THREE.SphereGeometry(.13,12,8),emissive('#ffefbd',.75));
 origin.add(core);
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.3,.014,5,36),emissive('#ffeabb',.7));
 ring.rotation.x=Math.PI/2;origin.add(ring);
 origin.name='Approximate recorder position (not sourced)';
 world.add(origin);
 const trails=new THREE.Group();world.add(trails);
 for(let i=0;i<pth.length-1;i++){
   const a=v(pth[i]),b=v(pth[i+1]),diff=b.clone().sub(a),len=diff.length();
   const m=new THREE.Mesh(new THREE.CylinderGeometry(.016,.016,len,6),emissive('#ffce8d',.45));
   m.position.copy(a.clone().add(b).multiplyScalar(.5));
   m.quaternion.setFromUnitVectors(Y,diff.normalize());
   trails.add(m);
 }
 function positionAt(time){
   const factor=clamp01(time/Math.max(1,sceneDoc.duration_s_approx))*(pth.length-1);
   const i=Math.min(Math.floor(factor),pth.length-2);
   return v(pth[i]).lerp(v(pth[i+1]),factor-i);
 }
 function tick(time,layer,seconds){
   origin.position.copy(positionAt(time));
   core.scale.setScalar(1+.12*Math.sin(seconds*3));
   for(const marker of markers){
     const ok=marker.event.layer===layer;
     const et=marker.event.editor_time_seconds_approx;
     const near=et==null?true:Math.abs(time-et)<7;
     marker.ring.visible=ok&&near;
     if(marker.ring.visible){
       const pulse=1+.18*Math.sin(seconds*5);
       marker.ring.scale.setScalar(pulse);
       marker.ring.rotation.y=seconds*.45;
       marker.ring.position.y=marker.baseY+.1*Math.sin(seconds*2.5);
     }
   }
 }
 function focus(id,camera,controls){
   const a=refs.get(id);if(!a)return false;
   const target=a.position.clone();target.y+=.5;
   const offset=new THREE.Vector3(1.8,1.1,2.1);
   const prevDir=camera.position.clone().sub(controls.target).normalize();
   if(prevDir.lengthSq()>0.01)offset.copy(prevDir.multiplyScalar(2.8));
   camera.position.copy(target.clone().add(offset));controls.target.copy(target);camera.lookAt(target);controls.update();
   return true;
 }
 function dispose(){
   if(disposed)return;disposed=true;
   if(assetLoader)assetLoader.dispose([world]);else disposeObjectTrees([world]);
 }
 return {world,focus,tick,positionAt,markers,dispose,spawnCamera:spec.camera,assetsReady,assetState,replacements,environment:architectural?.environment||null};
}
