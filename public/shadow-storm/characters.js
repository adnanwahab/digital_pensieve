import * as THREE from './vendor/three.module.min.js';

export function createCharacters(scene) {
  const root = new THREE.Group(); root.name='Shinobi and techniques'; scene.add(root);
  const material=(color,more={})=>new THREE.MeshStandardMaterial({color,roughness:.8,...more});
  const m={navy:material(0x202b35),orange:material(0xf18a30),skin:material(0xf0bf8d),hair:material(0xf7cb4c),band:material(0x223943),metal:material(0xa7bdbe,{metalness:.75,roughness:.35}),black:material(0x15212b),blue:material(0x6fb9c9),white:material(0xe5e5d7),red:material(0x8d3e38),redLight:material(0xc66b52),enemySkin:material(0x8b958c),gold:material(0xf1c971,{emissive:0x967336,emissiveIntensity:.3}),paper:material(0xe8d9ad),wood:material(0x75513a),rock:material(0x758274),cyan:material(0x60def7,{emissive:0x31c1f5,emissiveIntensity:1.4}),fire:material(0xffbe48,{emissive:0xff7627,emissiveIntensity:1.4})};
  const box=new THREE.BoxGeometry(1,1,1),sphere=new THREE.SphereGeometry(1,10,7),rock=new THREE.DodecahedronGeometry(1,0),cylinder=new THREE.CylinderGeometry(1,1,1,8);
  // A crown of individually angled triangular spikes reads clearly at distance.
  function spikeGeometry(){
    const positions=[];
    for(let i=0;i<10;i++){
      const a=i*Math.PI*2/10,r=.23,tipR=i%2?.32:.38;
      const x=Math.sin(a)*r,z=Math.cos(a)*r,tx=Math.sin(a)*tipR,tz=Math.cos(a)*tipR;
      const ax=Math.sin(a-.38)*r,az=Math.cos(a-.38)*r,bx=Math.sin(a+.38)*r,bz=Math.cos(a+.38)*r;
      positions.push(ax,0,az,bx,0,bz,tx,.27+(i%3)*.035,tz, ax,0,az,tx,.27+(i%3)*.035,tz,x,.14,z);
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();return g;
  }
  const hair=spikeGeometry();
  const partDefs=[
    {name:'body',g:box,m:m.navy,p:[0,1.1,0],s:[.54,.66,.33]},
    {name:'jacket',g:box,m:m.orange,p:[0,1.07,.03],s:[.57,.48,.36]},
    {name:'collar',g:box,m:m.navy,p:[0,1.43,0],s:[.49,.15,.37]},
    {name:'head',g:sphere,m:m.skin,p:[0,1.74,.01],s:[.245,.27,.23]},
    {name:'hair',g:hair,m:m.hair,p:[0,1.94,0],s:[1,1,1]},
    {name:'band',g:box,m:m.band,p:[0,1.88,.015],s:[.48,.09,.4]},
    {name:'plate',g:box,m:m.metal,p:[0,1.88,.228],s:[.27,.075,.035]},
    {name:'eyes',g:box,m:m.black,p:[0,1.77,.224],s:[.25,.032,.035]},
    {name:'leftArm',g:box,m:m.navy,p:[-.365,1.16,0],s:[.18,.55,.22],limb:-1},
    {name:'rightArm',g:box,m:m.navy,p:[.365,1.16,0],s:[.18,.55,.22],limb:1},
    {name:'leftHand',g:box,m:m.skin,p:[-.365,.83,.02],s:[.16,.15,.19],limb:-1},
    {name:'rightHand',g:box,m:m.skin,p:[.365,.83,.02],s:[.16,.15,.19],limb:1},
    {name:'leftLeg',g:box,m:m.orange,p:[-.16,.48,0],s:[.23,.67,.25],leg:1},
    {name:'rightLeg',g:box,m:m.orange,p:[.16,.48,0],s:[.23,.67,.25],leg:-1},
    {name:'leftBoot',g:box,m:m.navy,p:[-.16,.12,.07],s:[.25,.22,.35],leg:1},
    {name:'rightBoot',g:box,m:m.navy,p:[.16,.12,.07],s:[.25,.22,.35],leg:-1},
    {name:'scarf',g:box,m:m.blue,p:[.19,1.47,-.38],s:[.13,.08,.75],scarf:true},
    {name:'belt',g:box,m:m.white,p:[0,.83,0],s:[.58,.08,.38]},
  ];
  function addMesh(geometry,mat,parent=root){const mesh=new THREE.Mesh(geometry,mat);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
  const playerGroup=new THREE.Group();root.add(playerGroup);
  const playerParts=partDefs.map(def=>{const mesh=addMesh(def.g,def.m,playerGroup);mesh.position.set(...def.p);mesh.scale.set(...def.s);return{...def,mesh};});
  // Small close-up details distinguish the player from the shadow army.
  const nose=addMesh(box,m.skin,playerGroup);nose.position.set(0,1.71,.252);nose.scale.set(.06,.065,.055);
  for(const x of [-.082,.082]){const eye=addMesh(box,m.blue,playerGroup);eye.position.set(x,1.774,.247);eye.scale.set(.043,.034,.012);}
  for(const side of [-1,1])for(let i=0;i<3;i++){const mark=addMesh(box,m.wood,playerGroup);mark.position.set(side*.143,1.69-i*.035,.2);mark.scale.set(.09,.012,.015);mark.rotation.z=side*.14;}
  const zipper=addMesh(box,m.metal,playerGroup);zipper.position.set(0,1.07,.219);zipper.scale.set(.025,.43,.025);
  const pouch=addMesh(box,m.wood,playerGroup);pouch.position.set(-.34,.75,-.1);pouch.scale.set(.2,.25,.25);
  const forehead=addMesh(new THREE.TorusGeometry(.039,.009,3,12),m.band,playerGroup);forehead.position.set(0,1.88,.251);
  const playerRock=addMesh(rock,m.rock);playerRock.scale.set(.85,.7,.75);playerRock.visible=false;
  const rasengan=addMesh(sphere,m.cyan,playerGroup);rasengan.position.set(.58,1.12,.32);rasengan.scale.setScalar(.32);rasengan.visible=false;
  const auraMaterial=new THREE.MeshBasicMaterial({color:0x87eafa,transparent:true,opacity:.28,side:THREE.DoubleSide,depthWrite:false});
  const aura=addMesh(new THREE.TorusGeometry(.44,.025,5,32),auraMaterial,rasengan);aura.rotation.x=.8;
  const aura2=addMesh(new THREE.TorusGeometry(.55,.018,5,32),auraMaterial,rasengan);aura2.rotation.y=1.1;

  const cloneMaterials=new Map();
  const cloneParts=partDefs.map(def=>{
    let mat=cloneMaterials.get(def.m);
    if(!mat){mat=def.m.clone();mat.color.lerp(new THREE.Color(0x5d9bac),.24);cloneMaterials.set(def.m,mat);}
    const mesh=new THREE.InstancedMesh(def.g,mat,1000);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;root.add(mesh);return{...def,mesh};
  });
  const disguise=new THREE.InstancedMesh(cylinder,m.wood,1000);disguise.castShadow=true;disguise.frustumCulled=false;disguise.count=0;root.add(disguise);
  const squadMat=new THREE.MeshBasicMaterial({color:0x8af7ed,transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false});
  const squadGeo=new THREE.RingGeometry(.43,.52,20);squadGeo.rotateX(-Math.PI/2);
  const squadRings=new THREE.InstancedMesh(squadGeo,squadMat,1000);squadRings.count=0;squadRings.frustumCulled=false;root.add(squadRings);

  const enemyParts=partDefs.filter(def=>!['hair','scarf','belt'].includes(def.name)).map(def=>{
    const mat=def.name==='head'?m.navy:def.name==='eyes'?m.redLight:def.m===m.orange?m.red:def.m===m.skin?m.enemySkin:def.m===m.hair?m.black:def.m===m.blue?m.redLight:def.m;
    const mesh=new THREE.InstancedMesh(def.g,mat,32);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;root.add(mesh);return{...def,mesh};
  });
  const proxyMaterial=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false});
  const enemyProxies=[];for(let i=0;i<32;i++){const proxy=addMesh(box,proxyMaterial);proxy.castShadow=false;proxy.visible=false;enemyProxies.push(proxy);}
  const telegraphMat=new THREE.MeshBasicMaterial({color:0xfb604b,transparent:true,opacity:.4,depthWrite:false,side:THREE.DoubleSide});
  const telegraphGeo=new THREE.RingGeometry(1.5,1.65,40);telegraphGeo.rotateX(-Math.PI/2);
  const telegraphs=[];for(let i=0;i<32;i++){const telegraph=addMesh(telegraphGeo,telegraphMat);telegraph.castShadow=false;telegraph.visible=false;telegraphs.push(telegraph);}
  const targetMat=new THREE.MeshBasicMaterial({color:0xffd688,side:THREE.DoubleSide,transparent:true,opacity:.85,depthWrite:false});
  const targetRing=addMesh(new THREE.TorusGeometry(.8,.025,5,48),targetMat);targetRing.rotation.x=-Math.PI/2;targetRing.castShadow=false;

  const scrollGroups=[];
  for(let i=0;i<3;i++){
    const group=new THREE.Group();root.add(group);scrollGroups.push(group);
    const roll=addMesh(cylinder,m.paper,group);roll.rotation.z=Math.PI/2;roll.scale.set(.24,1.05,.24);roll.position.y=1.2;
    for(const x of [-.56,.56]){const cap=addMesh(cylinder,m.red,group);cap.rotation.z=Math.PI/2;cap.position.set(x,1.2,0);cap.scale.set(.28,.12,.28);}
    const ribbon=addMesh(box,m.gold,group);ribbon.position.set(0,1.2,.245);ribbon.scale.set(.13,.45,.03);
    const ring=addMesh(new THREE.TorusGeometry(.7,.027,5,32),m.gold,group);ring.rotation.x=-Math.PI/2;ring.position.y=.12;
    const glowMaterial=new THREE.MeshBasicMaterial({color:0xf9cb6a,transparent:true,opacity:.08,side:THREE.DoubleSide,depthWrite:false});
    const beam=addMesh(new THREE.CylinderGeometry(.55,.72,4,16,1,true),glowMaterial,group);beam.position.y=2;beam.castShadow=false;
  }

  // Pooled technique effects keep summoning and repeated attacks allocation-free.
  const effectLogs=[];for(let i=0;i<12;i++){const log=addMesh(cylinder,m.wood);log.visible=false;log.rotation.z=Math.PI/2;log.scale.set(.32,1.65,.32);effectLogs.push(log);}
  const fx=[];
  for(let i=0;i<80;i++){
    const material=new THREE.MeshBasicMaterial({color:0xa4e5ed,transparent:true,opacity:.5,depthWrite:false,side:THREE.DoubleSide});
    const puff=addMesh(sphere,material);puff.visible=false;puff.castShadow=false;fx.push(puff);
  }
  const fxRings=[];
  const effectRingGeo=new THREE.TorusGeometry(1,.035,4,40);
  for(let i=0;i<40;i++){
    const mat=new THREE.MeshBasicMaterial({color:0x79e5fa,transparent:true,opacity:.7,depthWrite:false});
    const ring=addMesh(effectRingGeo,mat);ring.castShadow=false;ring.visible=false;fxRings.push(ring);
  }
  const shurikenShape=new THREE.Shape();
  shurikenShape.moveTo(0,.45);shurikenShape.lineTo(.09,.1);shurikenShape.lineTo(.45,0);shurikenShape.lineTo(.1,-.09);shurikenShape.lineTo(0,-.45);shurikenShape.lineTo(-.09,-.1);shurikenShape.lineTo(-.45,0);shurikenShape.lineTo(-.1,.09);shurikenShape.closePath();
  const shurikenGeo=new THREE.ExtrudeGeometry(shurikenShape,{depth:.045,bevelEnabled:false});
  const projectiles=[];
  for(let i=0;i<40;i++){
    const group=new THREE.Group();root.add(group);
    const star=addMesh(shurikenGeo,m.metal,group);star.rotation.x=Math.PI/2;
    const fire=addMesh(sphere,m.fire,group);fire.scale.set(.35,.35,.35);fire.visible=false;
    group.visible=false;projectiles.push({group,star,fire});
  }
  const dummy=new THREE.Object3D(),parentMatrix=new THREE.Matrix4(),localMatrix=new THREE.Matrix4(),resultMatrix=new THREE.Matrix4();
  const zeroMatrix=new THREE.Matrix4().makeScale(0,0,0);
  const previewClones=Array.from({length:60},(_,i)=>({x:Math.sin(i*2.4)*(5+Math.sqrt(i)*1.5),y:0,z:-2+Math.cos(i*2.4)*(5+Math.sqrt(i)*1.5),yaw:Math.PI,group:['alpha','bravo','charlie'][i%3],alive:true,moving:false}));
  function writeNinja(parts,index,character,time,scale=1,enemy=false){
    dummy.position.set(character.x,character.y||0,character.z);dummy.rotation.set(0,character.yaw||0,0);dummy.scale.setScalar(scale);dummy.updateMatrix();parentMatrix.copy(dummy.matrix);
    const moving=character.moving||enemy;
    const swing=moving?Math.sin(time*11+(character.phase||index)*.3)*.65:Math.sin(time*1.5+index)*.035;
    const attacking=character.attacking>0||character.mode==='attack'||character.mode==='flank';
    for(const part of parts){
      dummy.position.set(...part.p);dummy.scale.set(...part.s);dummy.rotation.set(0,0,0);
      if(part.leg){dummy.position.z+=swing*part.leg*.24;dummy.rotation.x=swing*part.leg;dummy.position.y+=Math.abs(swing)*.035;}
      if(part.limb){dummy.position.z-=swing*part.limb*.2;dummy.rotation.x=-swing*part.limb;if(attacking&&part.limb===1){dummy.rotation.x=-1.05;dummy.position.z+=.23;dummy.position.y+=.12;}}
      if(part.scarf){dummy.rotation.y=Math.sin(time*5+index)*.18;dummy.rotation.x=Math.sin(time*6+index)*.12;}
      dummy.updateMatrix();localMatrix.copy(dummy.matrix);resultMatrix.multiplyMatrices(parentMatrix,localMatrix);part.mesh.setMatrixAt(index,resultMatrix);
    }
  }
  function updatePlayer(p,time){
    playerGroup.visible=!p.henge;playerGroup.position.set(p.x,p.y||0,p.z);playerGroup.rotation.y=p.yaw||0;
    const swing=p.moving?Math.sin(time*12)*.7:Math.sin(time*1.6)*.035;
    for(const part of playerParts){
      part.mesh.position.set(...part.p);part.mesh.rotation.set(0,0,0);
      if(part.leg){part.mesh.position.z+=swing*part.leg*.25;part.mesh.rotation.x=swing*part.leg;}
      if(part.limb){part.mesh.position.z-=swing*part.limb*.22;part.mesh.rotation.x=-swing*part.limb;if(p.attacking>0&&part.limb===1){part.mesh.position.z+=.23;part.mesh.rotation.x=-1.1;}}
      if(part.scarf){part.mesh.rotation.x=Math.sin(time*7)*.15;part.mesh.rotation.y=Math.sin(time*4)*.2;}
    }
    playerRock.visible=!!p.henge;playerRock.position.set(p.x,.6,p.z);
    playerGroup.visible=playerGroup.visible&&(p.invulnerable<=0||Math.floor(time*15)%3!==0);
  }
  return {
    group:root,
    update(game,dt,time,preview=false){
      updatePlayer(game.player,time);
      rasengan.visible=game.player.attacking>0&&game.effects.some(e=>e.type==='rasengan');
      if(rasengan.visible){rasengan.rotation.y=time*8;aura.rotation.z=time*10;aura2.rotation.x=time*9;}
      const clones=game.clones.length?game.clones:preview?previewClones:[];
      let ninjaCount=0,disguiseCount=0,ringCount=0;
      for(let i=0;i<clones.length&&i<1000;i++){
        const c=clones[i];if(!c.alive||c.hidden)continue;
        if(c.henge){
          dummy.position.set(c.x,.45,c.z);dummy.rotation.set(0,c.yaw,Math.PI/2);dummy.scale.set(.32,1.5,.32);dummy.updateMatrix();disguise.setMatrixAt(disguiseCount++,dummy.matrix);
        }else{writeNinja(cloneParts,ninjaCount++,c,time,.88);}
        if(!preview&&game.selectedCloneIds?.has(c.id)){dummy.position.set(c.x,.07,c.z);dummy.rotation.set(0,0,0);dummy.scale.setScalar(1);dummy.updateMatrix();squadRings.setMatrixAt(ringCount++,dummy.matrix);}
      }
      for(const part of cloneParts){part.mesh.count=ninjaCount;part.mesh.instanceMatrix.needsUpdate=true;}
      disguise.count=disguiseCount;disguise.instanceMatrix.needsUpdate=true;squadRings.count=ringCount;squadRings.instanceMatrix.needsUpdate=true;
      let enemyCount=0;
      for(const e of game.enemies){if(e.hp<=0||enemyCount>=32)continue;
        const scale=e.boss?1.65:1.06;writeNinja(enemyParts,enemyCount,e,time,scale,true);
        const proxy=enemyProxies[enemyCount];proxy.visible=true;proxy.position.set(e.x,scale*1.1,e.z);proxy.scale.set(.9*scale,2.3*scale,.9*scale);proxy.userData.enemyId=e.id;
        const tele=telegraphs[enemyCount];tele.visible=e.telegraph>0;tele.position.set(e.attackX??e.x,.045,e.attackZ??e.z);tele.scale.setScalar(e.boss?2.4:1.5);tele.rotation.y=time;
        enemyCount++;
      }
      for(let i=enemyCount;i<32;i++){enemyProxies[i].visible=false;telegraphs[i].visible=false;}
      for(const part of enemyParts){part.mesh.count=enemyCount;part.mesh.instanceMatrix.needsUpdate=true;}
      const target=game.enemies.find(e=>e.id===game.targetId&&e.hp>0);targetRing.visible=!!target;
      if(target){targetRing.position.set(target.x,.09,target.z);targetRing.scale.setScalar(target.boss?1.9:1);targetRing.rotation.z=time*.6;}
      game.scrolls.forEach((scroll,i)=>{const group=scrollGroups[i];if(!group)return;group.visible=!scroll.collected;group.position.set(scroll.x,Math.sin(time*1.8+i)*.18,scroll.z);group.rotation.y=time*.6+i;});
      let puffCount=0,fxRingCount=0,logCount=0;
      for(const effect of game.effects){
        const age=1-effect.life/effect.maxLife;
        if(effect.type==='log'){if(logCount<effectLogs.length){const log=effectLogs[logCount++];log.visible=true;log.position.set(effect.x,.36,effect.z);log.rotation.y=effect.id;}continue;}
        const smoke=effect.type==='smoke'||effect.type==='henge';
        const color=effect.type==='fireball'||effect.type==='fire'?0xffa543:effect.type==='hit'?0xffdf99:effect.type==='seal'?0xf2cd74:smoke?0xe2e4d7:0x62def7;
        const n=smoke?5:effect.type==='rasengan'?3:2;
        for(let j=0;j<n&&puffCount<fx.length;j++){
          const puff=fx[puffCount++],phase=j*2.4+effect.id;
          const spread=effect.radius*age*(smoke?.8:.4);puff.visible=true;puff.material.color.setHex(color);puff.material.opacity=(1-age)*(smoke?.4:.65);
          puff.position.set(effect.x+Math.sin(phase)*spread,(effect.y||.5)+age*(smoke?2.6:1)+Math.cos(phase)*.25,effect.z+Math.cos(phase)*spread);
          const size=(.25+age*(smoke?2:1))*Math.min(effect.radius*.55,2.8);puff.scale.set(size,size*(smoke?1:.7),size);
        }
        if(fxRingCount<fxRings.length){const ring=fxRings[fxRingCount++];ring.visible=true;ring.material.color.setHex(color);ring.material.opacity=(1-age)*.8;ring.position.set(effect.x,.12,effect.z);ring.rotation.set(-Math.PI/2,0,0);ring.scale.setScalar(Math.max(.1,effect.radius*age));}
      }
      for(let i=logCount;i<effectLogs.length;i++)effectLogs[i].visible=false;
      for(let i=puffCount;i<fx.length;i++)fx[i].visible=false;
      for(let i=fxRingCount;i<fxRings.length;i++)fxRings[i].visible=false;
      for(let i=0;i<projectiles.length;i++){
        const pool=projectiles[i],p=game.projectiles[i];pool.group.visible=!!p;if(!p)continue;
        pool.group.position.set(p.x,p.y||1.1,p.z);pool.group.rotation.y=time*22;
        const fire=p.type==='fireball';pool.fire.visible=fire;pool.star.visible=!fire;if(fire)pool.fire.scale.setScalar(.35+Math.sin(time*25)*.06);
      }
    },
    getEnemyMeshes(){return enemyProxies.filter(mesh=>mesh.visible);},
    dispose(){scene.remove(root);const geometries=new Set(),materials=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material);});for(const g of geometries)g.dispose();for(const mat of materials)mat.dispose();}
  };
}
