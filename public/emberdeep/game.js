import { Simulation, MAT, MATERIALS } from './simulation.js';

const $ = id => document.getElementById(id);
const canvas = $('world'), ctx = canvas.getContext('2d', { alpha: false });
const mapCtx = $('minimap').getContext('2d');
const terrain = document.createElement('canvas'), terrainCtx = terrain.getContext('2d');
const W = 760, H = 340;
terrain.width = W; terrain.height = H;
const pixels = terrainCtx.createImageData(W, H);
const spells = [
  { id:'ember', color:'#f2aa68', hint:'Ember · Fire spreads. Water quenches. Oil remembers.', cooldown:.15 },
  { id:'tide', color:'#8bcbdc', hint:'Tide · Let gravity find the way.', cooldown:.13 },
  { id:'frost', color:'#c3e7ef', hint:'Frost · Still the water. Make a new path.', cooldown:.22 },
  { id:'spark', color:'#d2b5f6', hint:'Spark · Water carries more than a reflection.', cooldown:.3 },
  { id:'burrow', color:'#ccc098', hint:'Burrow · Even stone can change its mind.', cooldown:.23 },
];
let seed = 73521, sim, player, camera = {x:0,y:0}, checkpoint, collected = new Set();
let started = false, paused = false, won = false, selected = 0, castCooldown = 0;
let logicalW = 480, logicalH = 270, ratio = 3, time = 0, gameTime = 0, frameCount = 0;
let particles = [], beams = [], rings = [], decorations = [], discoveries = new Set();
let visited = new Uint8Array(76 * 34), casts = 0, nearest = null, toastTime = 0;
let mouse = {x:0,y:0,down:false,inside:false}, keys = new Set(), lastTime = 0, accumulator = 0;
let terrainDirty = true, soundOn = false, audio = null, checkpointFlash = 0;
const touchControls = () => matchMedia('(pointer:coarse)').matches || innerWidth < 700;
const noise = (x,y) => { let n = Math.imul(x+14,374761393)^Math.imul(y+37,668265263)^seed; n=Math.imul(n^(n>>>13),1274126177); return ((n^(n>>>16))>>>0)/4294967296; };
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));

function resize() {
  ratio = innerWidth < 650 ? 4 : 3;
  logicalW = Math.ceil(innerWidth / ratio); logicalH = Math.ceil(innerHeight / ratio);
  canvas.width = logicalW; canvas.height = logicalH; ctx.imageSmoothingEnabled = false;
  $('touch-controls').hidden = !started || !touchControls();
}
function makeWorld(newSeed = seed) {
  seed = newSeed; sim = new Simulation(W,H,seed);
  checkpoint = {...sim.spawn}; player = {x:checkpoint.x,y:checkpoint.y,vx:0,vy:0,health:100,flight:100,facing:1,grounded:false,invulnerable:0};
  collected.clear(); visited.fill(0); discoveries.clear(); particles=[]; beams=[]; rings=[]; casts=0; gameTime=0; won=false;
  camera = {x:0,y:Math.max(0,player.y-logicalH*.4)};
  decorations=[];
  for(let x=5;x<W-5;x+=3) {
    const f=sim.floorAt(x);
    for(let y=Math.max(2,Math.floor(f-95));y<Math.min(H-3,f+12);y++) {
      if(sim.get(x,y)===MAT.STONE&&sim.get(x,y-1)===MAT.AIR&&y>f-15&&noise(x,y)>.37) decorations.push({x,y,kind:noise(x+2,y)>.6?'mushroom':'grass',size:2+noise(x,y+1)*6});
      if(sim.get(x,y)===MAT.STONE&&sim.get(x,y+1)===MAT.AIR&&y<f-40&&noise(x+3,y)>.28) decorations.push({x,y:y+1,kind:'vine',size:4+noise(x+3,y+1)*20});
    }
  }
  terrainDirty=true; updateHUD(); drawMinimap();
}

function updateTerrain() {
  const c=sim.cells, data=pixels.data;
  for(let i=0;i<c.length;i++) {
    const m=c[i], o=i*4;
    if(!m){data[o+3]=0;continue;}
    const x=i%W, y=(i/W)|0, n=noise(x,y), col=MATERIALS[m].color;
    let v=(n-.5)*16, r=col[0]+v,g=col[1]+v,b=col[2]+v,alpha=255;
    if(m===MAT.STONE) {
      const block=noise(x>>3,y>>3), seam=(x+((y>>3)&1)*4)%9===0||(y%7===0&&block>.56);
      const shade=block*10-10-(seam?9:0); r+=shade;g+=shade;b+=shade;
      if(c[i-W]===MAT.AIR){r+=16;g+=25;b+=12;if(x<285){r-=5;g+=12;b-=5;}}
      if(c[i+W]===MAT.AIR){r+=6;g+=7;b+=12;}
      if(n>.985&&x>130){r+=25;g+=14;b+=30;}
    } else if(m===MAT.WATER) {
      alpha=205;r+=Math.sin(x*.4+sim.tick*.13)*8;g+=n*10;
      if(c[i-W]!==m){r+=48;g+=60;b+=45;}
    } else if(m===MAT.FIRE){r=255;g=98+n*133;b=28+n*55;}
    else if(m===MAT.STEAM||m===MAT.SMOKE){alpha=m===MAT.STEAM?72:100;}
    else if(m===MAT.CRYSTAL){if(n>.5){r+=42;g+=40;b+=42;}}
    else if(m===MAT.WOOD){v=x%3===0?-20:8;r+=v;g+=v;b+=v;}
    else if(m===MAT.OIL){alpha=240;if(c[i-W]!==m){r+=30;g+=17;b+=36;}}
    else if(m===MAT.ICE){if((x+y)%7===0){r+=45;g+=35;b+=30;}alpha=240;}
    else if(m===MAT.ACID){g+=n*25;if(c[i-W]!==m){r+=35;g+=30;}}
    data[o]=r;data[o+1]=g;data[o+2]=b;data[o+3]=alpha;
  }
  terrainCtx.putImageData(pixels,0,0); terrainDirty=false;
}

function glow(x,y,r,color,strength=.3) {
  const grd=ctx.createRadialGradient(x,y,0,x,y,r);grd.addColorStop(0,color);grd.addColorStop(1,'transparent');
  ctx.save();ctx.globalAlpha=strength;ctx.globalCompositeOperation='screen';ctx.fillStyle=grd;ctx.fillRect(x-r,y-r,r*2,r*2);ctx.restore();
}
function background() {
  const grad=ctx.createLinearGradient(0,0,logicalW,logicalH);grad.addColorStop(0,'#192330');grad.addColorStop(.5,'#202a38');grad.addColorStop(1,'#19222e');ctx.fillStyle=grad;ctx.fillRect(0,0,logicalW,logicalH);
  // Distant, hand-shaped pillars and arches, moving more slowly than the cell world.
  for(let j=-1;j<9;j++) {
    const px=j*74-camera.x*.38, py=52+(j%3)*17-camera.y*.65;
    ctx.fillStyle='#293440';ctx.fillRect(px,py,13,170);ctx.fillRect(px-3,py+8,19,5);ctx.fillRect(px-2,py+155,17,9);
    ctx.fillStyle='#2c3743';ctx.fillRect(px+2,py+13,2,140);ctx.fillStyle='#222c3a';ctx.fillRect(px+9,py+15,3,141);
    ctx.strokeStyle='#293440';ctx.lineWidth=5;ctx.beginPath();ctx.arc(px+43,py+53,35,Math.PI,0);ctx.stroke();
    ctx.fillStyle='#33404b';for(let k=0;k<7;k++)ctx.fillRect(px+5+Math.sin(k*8+j)*2,py+30+k*12,2,2);
  }
  ctx.fillStyle='#33414d';
  for(let j=0;j<20;j++){const x=(noise(j,16)*1400-camera.x*.2)%logicalW,y=(noise(j,25)*420-camera.y*.3)%logicalH;ctx.globalAlpha=.14+noise(j,9)*.1;ctx.fillRect(x,y,1,1);}ctx.globalAlpha=1;
  glow(logicalW*.7,logicalH*.25,logicalH*.8,'#67765e',.1);
}

function drawDecorations() {
  for(const d of decorations){const x=Math.floor(d.x-camera.x),y=Math.floor(d.y-camera.y);if(x<-20||x>logicalW+20||y<-35||y>logicalH+20)continue;
    if(d.kind==='vine'){
      if(sim.get(d.x,d.y-1)!==MAT.STONE)continue;
      for(let k=0;k<d.size;k++){const sway=Math.round(Math.sin(time*.5+d.x+k*.3)*.6);ctx.fillStyle=k%3===0?'#586a50':'#3b5145';ctx.fillRect(x+sway,y+k,1,1);if(k%3===0)ctx.fillRect(x+sway+(k%2?1:-1),y+k,2,1);}
    }else{
      if(!sim.isSolid(d.x,d.y))continue;
      if(d.kind==='grass'){ctx.fillStyle=d.x<300?'#5b6e4a':'#5b6567';ctx.fillRect(x,y-3,1,3);ctx.fillRect(x-2,y-2,1,2);ctx.fillStyle='#87916a';ctx.fillRect(x+1,y-4,1,2);}
      else{const tint=d.x<300?'#c9a37c':'#85b3ba';ctx.fillStyle='#8d9180';ctx.fillRect(x,y-3,1,3);ctx.fillStyle=tint;ctx.fillRect(x-2,y-4,5,1);ctx.fillRect(x-1,y-5,3,1);ctx.fillStyle='#d4ccb0';ctx.fillRect(x-1,y-4,1,1);glow(x,y-4,12,tint,.09);}
    }
  }
}

function drawCamp(x,y) {
  ctx.fillStyle='#3c3c3d';ctx.fillRect(x-6,y+2,12,3);ctx.fillStyle='#8c7151';ctx.fillRect(x-4,y+1,8,2);
  const f=Math.floor(time*8)%3;ctx.fillStyle='#d99253';ctx.fillRect(x-2,y-3-f,4,5+f);ctx.fillStyle='#efd697';ctx.fillRect(x-1,y-1-f,2,3);
  glow(x,y-2,40,'#eab579',.25);ctx.fillStyle='#656a61';ctx.fillRect(x-13,y-17,1,20);ctx.fillRect(x-13,y-17,8,1);ctx.fillRect(x-6,y-16,1,4);ctx.fillStyle='#e3ba7c';ctx.fillRect(x-8,y-12,5,5);glow(x-6,y-10,25,'#e3ba7c',.2);
}
function drawLandmarks() {
  for(const l of sim.landmarks){const x=Math.round(l.x-camera.x),y=Math.round(l.y-camera.y);if(x<-45||x>logicalW+45||y<-50||y>logicalH+45)continue;
    if(l.kind==='camp'){drawCamp(x,y);continue;}
    if(l.kind==='rune'){
      ctx.fillStyle='#656a73';ctx.fillRect(x-7,y+4,14,3);ctx.fillStyle='#414d5d';ctx.fillRect(x-5,y+2,10,2);ctx.fillRect(x-3,y-1,6,3);
      if(!collected.has(l.id)){const bob=Math.sin(time*1.8+l.x)*1.8,yy=y-8+bob;glow(x,yy,33,'#e6c179',.25);ctx.strokeStyle='#e5c68a';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(x,yy-5);ctx.lineTo(x+4,yy);ctx.lineTo(x,yy+5);ctx.lineTo(x-4,yy);ctx.closePath();ctx.stroke();ctx.fillStyle='#f3d9a4';ctx.fillRect(x-.5,yy-2,1,4);ctx.fillRect(x-1.5,yy-.5,3,1);
        for(let i=0;i<4;i++){ctx.globalAlpha=.3+Math.sin(time+i)*.2;ctx.fillRect(x+Math.sin(time*.7+i*2)*10,yy-4+Math.cos(time*.5+i*2)*9,1,1);}ctx.globalAlpha=1;
      }else{ctx.fillStyle='#bfa778';ctx.fillRect(x-1,y-1,2,2);}
    }else if(l.kind==='portal'){
      const active=collected.size===3;ctx.fillStyle='#666b76';ctx.fillRect(x-14,y-32,5,36);ctx.fillRect(x+9,y-32,5,36);ctx.fillRect(x-10,y-36,20,5);ctx.fillStyle='#89909a';ctx.fillRect(x-15,y-3,7,7);ctx.fillRect(x+8,y-3,7,7);ctx.fillRect(x-10,y-38,20,2);
      ctx.fillStyle=active?'#d7ba7c':'#6b7483';for(let i=0;i<3;i++)ctx.fillRect(x-6+i*5,y-34,2,2);
      if(active){glow(x,y-15,45,'#e0bb76',.35);ctx.fillStyle='#d9b67a20';ctx.fillRect(x-8,y-30,16,33);for(let i=0;i<15;i++){ctx.fillStyle=i%2?'#e6cf93':'#819eb1';ctx.globalAlpha=.2+noise(i,3)*.6;ctx.fillRect(x-7+noise(i,4)*14,y-((time*12+i*3)%30),1,2);}ctx.globalAlpha=1;}
    }
  }
}
function drawPlayer() {
  const x=Math.round(player.x-camera.x),y=Math.round(player.y-camera.y),f=player.facing;
  if(player.invulnerable>0&&Math.floor(time*14)%2)return;
  const lift=!player.grounded, stride=player.grounded&&Math.abs(player.vx)>4?Math.sin(time*16)*1.3:0;
  glow(x,y-3,40,'#b4c7cd',.12);
  ctx.fillStyle='#10162290';ctx.beginPath();ctx.ellipse(x,y+7,6,1.5,0,0,Math.PI*2);ctx.fill();
  // A tiny traveler: layered cloak, satchel, pale hair and an oak wand.
  ctx.fillStyle='#252634';ctx.fillRect(x-2,y+2,2,3+stride);ctx.fillRect(x+1,y+2,2,3-stride);
  ctx.fillStyle='#5d657f';ctx.beginPath();ctx.moveTo(x-2,y-5);ctx.lineTo(x+2,y-5);ctx.lineTo(x+4+Math.sin(time*5)*.5,y+3);ctx.lineTo(x-5-(lift?1:0),y+3);ctx.closePath();ctx.fill();
  ctx.fillStyle='#9694a3';ctx.fillRect(x-1,y-4,2,6);ctx.fillStyle='#4b526c';ctx.fillRect(x-3,y-3,1,5);
  ctx.fillStyle='#c7bba2';ctx.fillRect(x-2,y-9,4,4);ctx.fillStyle='#ece0bf';ctx.fillRect(x-2,y-10,4,2);ctx.fillRect(x-3,y-9,1,3);ctx.fillStyle='#363745';ctx.fillRect(x+(f>0?1:-2),y-8,1,1);
  ctx.fillStyle='#ab7d56';ctx.fillRect(x-f*3,y-1,2,3);ctx.fillStyle='#caaf80';ctx.fillRect(x+f*3,y-3,2,2);
  const aim=Math.atan2(mouse.y+camera.y-player.y,mouse.x+camera.x-player.x);ctx.strokeStyle='#b7a083';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x+f*3,y-2);ctx.lineTo(x+Math.cos(aim)*9,y-2+Math.sin(aim)*6);ctx.stroke();ctx.fillStyle=spells[selected].color;ctx.fillRect(x+Math.cos(aim)*9,y-2+Math.sin(aim)*6,1,1);glow(x+Math.cos(aim)*9,y-2+Math.sin(aim)*6,8,spells[selected].color,.22);
  if(lift&&keys.has(' '))for(let i=0;i<4;i++){ctx.fillStyle=i%2?'#c0ccce':'#8b99aa';ctx.globalAlpha=.45;ctx.fillRect(x+Math.sin(time*12+i)*3,y+6+((time*17+i*3)%10),1,1);}ctx.globalAlpha=1;
}

function render() {
  if(terrainDirty)updateTerrain();
  background();
  ctx.drawImage(terrain,-Math.floor(camera.x),-Math.floor(camera.y));
  drawDecorations();drawLandmarks();
  for(let i=0;i<30;i++){
    const x=(noise(i,81)*logicalW+Math.sin(time*.17+i)*5), y=(noise(i,94)*logicalH-time*(.3+noise(i,83))%logicalH+logicalH)%logicalH;
    ctx.fillStyle=i%5===0?'#d9c7a6':'#91a8ad';ctx.globalAlpha=.11+Math.sin(time*.6+i)*.09;ctx.fillRect(x,y,1,1);
  }ctx.globalAlpha=1;
  // Soft light around reactive cells; their positions come from the simulation.
  for(let y=Math.max(0,camera.y|0);y<Math.min(H,camera.y+logicalH);y+=7)for(let x=Math.max(0,camera.x|0);x<Math.min(W,camera.x+logicalW);x+=7){const m=sim.get(x,y);if(m===MAT.FIRE)glow(x-camera.x,y-camera.y,15,'#ff9e40',.18);if(m===MAT.CRYSTAL)glow(x-camera.x,y-camera.y,14,'#b098ed',.07);if(m===MAT.ACID)glow(x-camera.x,y-camera.y,9,'#9ab655',.08);}
  for(const p of particles){ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.fillStyle=p.color;ctx.fillRect(p.x-camera.x,p.y-camera.y,p.size,p.size);}ctx.globalAlpha=1;
  for(const b of beams){ctx.strokeStyle=b.color;ctx.globalAlpha=b.life/b.max;ctx.lineWidth=b.kind==='spark'?1:.65;ctx.beginPath();b.path.forEach((p,i)=>{const x=p.x-camera.x,y=p.y-camera.y;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();if(b.path.length)glow(b.x-camera.x,b.y-camera.y,18,b.color,.25*b.life/b.max);}ctx.globalAlpha=1;
  for(const r of rings){ctx.globalAlpha=r.life/r.max;ctx.strokeStyle=r.color;ctx.lineWidth=.7;ctx.beginPath();ctx.arc(r.x-camera.x,r.y-camera.y,(1-r.life/r.max)*r.radius,0,Math.PI*2);ctx.stroke();}ctx.globalAlpha=1;
  drawPlayer();
  const vignette=ctx.createRadialGradient(logicalW*.5,logicalH*.43,logicalH*.2,logicalW*.5,logicalH*.5,Math.max(logicalW,logicalH)*.63);vignette.addColorStop(0,'transparent');vignette.addColorStop(1,'#080f1bc4');ctx.fillStyle=vignette;ctx.fillRect(0,0,logicalW,logicalH);
  if(!started){const fade=ctx.createLinearGradient(0,0,logicalW,0);fade.addColorStop(0,'#101720f0');fade.addColorStop(.38,'#101720b0');fade.addColorStop(.75,'#10172010');ctx.fillStyle=fade;ctx.fillRect(0,0,logicalW,logicalH);}
  if(checkpointFlash>0){ctx.fillStyle=`rgba(237,202,143,${checkpointFlash*.08})`;ctx.fillRect(0,0,logicalW,logicalH);}
  if(started&&mouse.inside&&!paused){ctx.strokeStyle=spells[selected].color;ctx.globalAlpha=.7;ctx.lineWidth=.6;ctx.beginPath();ctx.arc(mouse.x,mouse.y,3,0,Math.PI*2);ctx.stroke();ctx.fillStyle=spells[selected].color;ctx.fillRect(mouse.x-.5,mouse.y-.5,1,1);ctx.globalAlpha=1;}
}

function solidAt(x,y) {
  for(const dx of [-2,0,2])for(const dy of [-9,-5,0,3])if(sim.isSolid(x+dx,y+dy))return true;
  return false;
}
function moveAxis(axis,delta) {
  const steps=Math.max(1,Math.ceil(Math.abs(delta)/.7));
  for(let i=0;i<steps;i++){
    const x=player.x+(axis==='x'?delta/steps:0),y=player.y+(axis==='y'?delta/steps:0);
    if(solidAt(x,y)){
      // Walk over small pixel ridges and dune slopes instead of snagging on them.
      // Tall supports and walls still require levitation or a spell.
      if(axis==='x'&&player.vy>=0&&player.vy<12&&solidAt(player.x,player.y+2)){
        let climbed=false;
        for(let rise=.5;rise<=3;rise+=.5){
          if(!solidAt(x,y-rise)){player.x=x;player.y=y-rise;climbed=true;break;}
        }
        if(climbed)continue;
      }
      if(axis==='y'){if(delta>0)player.grounded=true;player.vy=0;}else player.vx=0;
      return;
    }
    player[axis]=axis==='x'?x:y;
  }
}
function physics(dt) {
  player.invulnerable=Math.max(0,player.invulnerable-dt);
  const mat=sim.get(player.x,player.y),liquid=[MAT.WATER,MAT.OIL,MAT.ACID].includes(mat);
  const direction=(keys.has('d')||keys.has('ArrowRight')?1:0)-(keys.has('a')||keys.has('ArrowLeft')?1:0);
  const lift=keys.has(' ')||keys.has('w')||keys.has('ArrowUp');
  const maxSpeed=liquid?28:46;player.vx+=(direction*maxSpeed-player.vx)*Math.min(1,dt*10);
  if(direction)player.facing=direction;
  const wasGrounded=player.grounded;player.grounded=false;
  player.vy+= (liquid?12:90)*dt;
  if(lift&&player.flight>0){player.vy-=180*dt;player.vy=Math.max(player.vy,-35);player.flight=Math.max(0,player.flight-dt*18);if(wasGrounded)player.vy=-28;}
  if(!lift&&(wasGrounded||liquid))player.flight=Math.min(100,player.flight+dt*48);
  if(liquid){player.vy*=.97;if(keys.has('s')||keys.has('ArrowDown'))player.vy+=45*dt;}
  player.vy=Math.min(player.vy,liquid?18:64);
  moveAxis('x',player.vx*dt);moveAxis('y',player.vy*dt);
  if(player.grounded)player.flight=Math.min(100,player.flight+dt*38);
  let harmful=0;
  for(const dy of [-6,-2,2]){const m=sim.get(player.x,player.y+dy);if(m===MAT.FIRE)harmful=15;if(m===MAT.ACID)harmful=22;}
  if(harmful&&player.invulnerable===0){player.health-=harmful*dt;if(Math.random()<dt*3)spawnParticles(player.x,player.y,4,'#d69572');}
  if(player.health<=0||player.y>H-7){player.x=checkpoint.x;player.y=checkpoint.y;player.vx=0;player.vy=0;player.health=100;player.flight=100;player.invulnerable=3;sim.paint(player.x,player.y-4,9,MAT.AIR);terrainDirty=true;toast('The last lantern calls you back. Your sigils are safe.');}
  if(solidAt(player.x,player.y)) { // A frozen flood can enclose the traveler: free a small breathing pocket.
    for(let yy=-10;yy<=3;yy++)for(let xx=-2;xx<=2;xx++)if(sim.get(player.x+xx,player.y+yy)===MAT.ICE)sim.set(player.x+xx,player.y+yy,MAT.WATER);
    terrainDirty=true;
  }
  const targetX=clamp(player.x-logicalW*.42+(mouse.inside?(mouse.x/logicalW-.5)*16:12),0,Math.max(0,W-logicalW));
  const targetY=clamp(player.y-logicalH*.44,0,Math.max(0,H-logicalH));
  camera.x+=(targetX-camera.x)*Math.min(1,dt*3.5);camera.y+=(targetY-camera.y)*Math.min(1,dt*3.5);
  if(mouse.down&&castCooldown<=0)cast();
  castCooldown-=dt;gameTime+=dt;checkpointFlash=Math.max(0,checkpointFlash-dt*2);
  for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=p.gravity*dt;p.life-=dt;}particles=particles.filter(p=>p.life>0);
  for(const b of beams)b.life-=dt;beams=beams.filter(b=>b.life>0);
  for(const r of rings)r.life-=dt;rings=rings.filter(r=>r.life>0);
  if(toastTime>0){toastTime-=dt;if(toastTime<=0)$('toast').hidden=true;}
  nearest=null;
  for(const l of sim.landmarks){if(l.kind==='camp'||(l.kind==='rune'&&collected.has(l.id)))continue;const d=Math.hypot(player.x-l.x,player.y-l.y);if(d<(l.kind==='portal'?27:19)){nearest=l;break;}}
  $('interact').hidden=!nearest;
  if(nearest)$('interact').querySelector('span').textContent=nearest.kind==='portal'?(collected.size===3?'Awaken the threshold':'The gate needs three sigils'):`Recover ${nearest.name}`;
  const region=player.x<155?'Mosslit threshold':player.x<320?'The cinderworks':player.x<500?'Sunken archive':player.x<650?'The frozen reach':'The last threshold';
  $('region').textContent=region;
  for(let dy=-5;dy<=5;dy++)for(let dx=-7;dx<=7;dx++){const x=(player.x/10|0)+dx,y=(player.y/10|0)+dy;if(x>=0&&x<76&&y>=0&&y<34)visited[y*76+x]=1;}
  if(!discoveries.has(region)){discoveries.add(region);if(discoveries.size>1)toast(region);}
}
function spawnParticles(x,y,count,color,force=15) {
  for(let i=0;i<count;i++){const max=.25+Math.random()*.7;particles.push({x,y,vx:(Math.random()-.5)*force*2,vy:(Math.random()-.7)*force,life:max,max,size:Math.random()>.8?2:1,color,gravity:25});}
  if(particles.length>500)particles.splice(0,particles.length-500);
}
function cast() {
  const spell=spells[selected];castCooldown=spell.cooldown;
  const tx=mouse.x+camera.x,ty=mouse.y+camera.y;
  const a=Math.atan2(ty-(player.y-3),tx-player.x);
  const fx=player.x+Math.cos(a)*6,fy=player.y-3+Math.sin(a)*6;
  const result=sim.cast(spell.id,fx,fy,tx,ty);
  terrainDirty=true;casts++;
  const max=spell.id==='spark'?.24:.13;
  beams.push({...result,color:spell.color,life:max,max,kind:spell.id,path:[{x:fx,y:fy},...result.path]});
  spawnParticles(result.x,result.y,spell.id==='burrow'?22:8,spell.color,spell.id==='burrow'?28:15);
  if(spell.id==='burrow')rings.push({x:result.x,y:result.y,life:.35,max:.35,radius:13,color:spell.color});
  if(result.conducted>5&&!discoveries.has('conduction')){discoveries.add('conduction');toast('A connected world: lightning conducted through the liquid.');}
  playSound(spell.id);
}
function interact() {
  if(!nearest||paused)return;
  if(nearest.kind==='rune'){
    collected.add(nearest.id);checkpoint={x:nearest.x,y:nearest.y-5};player.health=100;player.flight=100;checkpointFlash=1;
    rings.push({x:nearest.x,y:nearest.y-8,life:1.2,max:1.2,radius:55,color:'#edcf8e'});spawnParticles(nearest.x,nearest.y-8,40,'#edcf8e',28);playSound('rune');
    toast(`${nearest.name} recovered. ${collected.size===3?'The threshold is awake.':'A new checkpoint is lit.'}`);
    updateHUD();nearest=null;$('interact').hidden=true;
  }else if(collected.size===3){
    won=true;paused=true;$('ending-stats').textContent=`${casts} spells cast · ${Math.floor(gameTime/60)}m ${Math.floor(gameTime%60)}s in the hollow`;
    openPanel('ending');playSound('rune');
  }else toast('Seek the three golden sigils scattered through the hollow.');
}
function updateHUD() {
  canvas.dataset.playerX=player.x.toFixed(2);canvas.dataset.playerY=player.y.toFixed(2);canvas.dataset.tick=String(sim.tick);canvas.dataset.casts=String(casts);
  $('health-text').textContent=Math.ceil(Math.max(0,player.health));$('health-bar').style.width=`${Math.max(0,player.health)}%`;
  $('flight-text').textContent=Math.ceil(player.flight);$('flight-bar').style.width=`${player.flight}%`;
  $('rune-count').innerHTML=`${collected.size} <span>/ 3</span>`;
  $('objective-hint').textContent=collected.size===3?'The gate at the far edge is awake.':collected.size===0?'Follow the golden lights into the deep.':collected.size===1?'The sunken archive holds another.':'Seek the frozen reach beyond the acid.';
  document.querySelectorAll('.sigils i').forEach((el,i)=>el.classList.toggle('found',i<collected.size));
}
function drawMinimap() {
  const w=190,h=85;mapCtx.clearRect(0,0,w,h);mapCtx.fillStyle='#101722';mapCtx.fillRect(0,0,w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const wx=x*4,wy=y*4;if(!visited[(wy/10|0)*76+(wx/10|0)])continue;
    const m=sim.get(wx,wy);mapCtx.fillStyle=m===MAT.AIR?'#34414d':m===MAT.WATER?'#4b899d':m===MAT.ACID?'#8b9956':m===MAT.CRYSTAL?'#8b78a6':'#151c28';mapCtx.fillRect(x,y,1,1);
  }
  for(const l of sim.landmarks){if(!visited[(l.y/10|0)*76+(l.x/10|0)])continue;mapCtx.fillStyle=l.kind==='portal'?'#b3bad0':collected.has(l.id)?'#728477':'#d9bc7f';mapCtx.fillRect(l.x/4-1,l.y/4-1,2,2);}
  mapCtx.fillStyle='#f5e6c9';mapCtx.fillRect(player.x/4-1,player.y/4-1,2,2);
}
function toast(text) {$('toast').textContent=text;$('toast').hidden=false;toastTime=4.5;}
function selectSpell(i) {
  selected=(i+5)%5;
  document.querySelectorAll('.spell').forEach((button,index)=>{button.classList.toggle('selected',index===selected);button.setAttribute('aria-pressed',index===selected?'true':'false');});
  $('spell-hint').textContent=started?spells[selected].hint:'A living world, one cell at a time.';
}
function openPanel(id){paused=true;mouse.down=false;keys.clear();for(const n of ['guide','pause','ending'])$(n).hidden=n!==id;$('veil').hidden=false;$(id).querySelector('button')?.focus();}
function closePanels(){for(const n of ['guide','pause','ending'])$(n).hidden=true;$('veil').hidden=true;paused=false;canvas.focus({preventScroll:true});}
function start() {
  started=true;paused=false;document.body.classList.remove('at-title');document.body.classList.add('playing');$('intro').hidden=true;
  for(const n of ['vitals','objective','map-toggle'])$(n).hidden=false;
  if(touchControls())$('touch-controls').hidden=false;selectSpell(selected);window.claimsMuseumKeys=true;canvas.focus({preventScroll:true});
  toast(touchControls()?'Find three sigils. Use the buttons to move; tap the world to cast.':'Find three sigils. Use Space to levitate; hold the mouse to cast.');
}
function restart() {makeWorld((seed+17389)>>>0);closePanels();if(!started)start();toast('A new hollow. A new way through.');}
function playSound(kind) {
  if(!soundOn)return;
  try{audio??=new AudioContext();audio.resume();const now=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain();osc.connect(gain);gain.connect(audio.destination);
    const f={ember:180,tide:330,frost:820,spark:130,burrow:72,rune:660}[kind]||300;osc.type=kind==='spark'?'sawtooth':kind==='burrow'?'triangle':'sine';osc.frequency.setValueAtTime(f,now);osc.frequency.exponentialRampToValueAtTime(kind==='rune'?1320:f*.35,now+.22);gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(kind==='rune'?.06:.022,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+.32);osc.start(now);osc.stop(now+.35);
  }catch{soundOn=false;}
}

$('start').addEventListener('click',start);
document.querySelectorAll('.spell').forEach((button,i)=>button.addEventListener('click',()=>selectSpell(i)));
$('guide-toggle').onclick=()=>$('guide').hidden?openPanel('guide'):closePanels();
$('pause-toggle').onclick=()=>paused?closePanels():openPanel('pause');
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=closePanels);
$('resume').onclick=closePanels;$('restart').onclick=restart;$('play-again').onclick=restart;$('keep-exploring').onclick=closePanels;
$('interact').onclick=interact;
$('map-toggle').onclick=()=>$('map-toggle').classList.toggle('collapsed');
$('sound').onclick=()=>{soundOn=!soundOn;$('sound').setAttribute('aria-pressed',String(soundOn));$('sound').setAttribute('aria-label',soundOn?'Turn sound off':'Turn sound on');$('sound-waves').setAttribute('d',soundOn?'M16 8c3 2 3 6 0 8m3-11c5 4 5 10 0 14':'m16 9 5 6m0-6-5 6');if(soundOn)playSound('rune');};
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const k=e.key.length===1?e.key.toLowerCase():e.key;
  if([' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k))e.preventDefault();
  if(e.repeat)return;
  if(/^[1-5]$/.test(k)){selectSpell(Number(k)-1);return;}
  if(k==='Escape'||k==='p'){paused?closePanels():openPanel('pause');return;}
  if(k==='h'){paused&&!$('guide').hidden?closePanels():openPanel('guide');return;}
  if(k==='m'){$('map-toggle').classList.toggle('collapsed');return;}
  if(k==='e'){interact();return;}
  if(k==='r'&&paused&&!$('pause').hidden){restart();return;}
  if(started&&!paused)keys.add(k);
});
document.addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));
const updateMouse=e=>{const r=canvas.getBoundingClientRect();mouse.x=(e.clientX-r.left)/r.width*logicalW;mouse.y=(e.clientY-r.top)/r.height*logicalH;mouse.inside=true;};
canvas.addEventListener('pointermove',updateMouse);
canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;updateMouse(e);if(!started||paused)return;mouse.down=true;canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});});
canvas.addEventListener('pointerup',()=>{mouse.down=false;});canvas.addEventListener('pointercancel',()=>mouse.down=false);
canvas.addEventListener('pointerleave',()=>{if(!mouse.down)mouse.inside=false;});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{e.preventDefault();selectSpell(selected+(e.deltaY>0?1:-1));},{passive:false});
document.querySelectorAll('[data-key]').forEach(button=>{const k=button.dataset.key;button.addEventListener('pointerdown',e=>{e.preventDefault();if(!paused){keys.add(k);button.setPointerCapture(e.pointerId);}});for(const ev of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(ev,()=>keys.delete(k));});
window.addEventListener('blur',()=>{keys.clear();mouse.down=false;});
document.addEventListener('visibilitychange',()=>{keys.clear();mouse.down=false;if(document.hidden&&started&&!paused)openPanel('pause');lastTime=0;accumulator=0;});
window.addEventListener('resize',resize);
if(window.parent!==window){
  document.body.classList.add('in-frame');
  canvas.addEventListener('focus',()=>window.claimsMuseumKeys=started);
  window.addEventListener('focus',()=>{if(started)window.claimsMuseumKeys=true;});
  // Spell and panel buttons belong to the expedition too. Release movement only
  // when focus leaves the entire painting, rather than on an internal control.
  window.addEventListener('blur',()=>window.claimsMuseumKeys=false);
}

function frame(now) {
  const delta=lastTime?Math.min((now-lastTime)/1000,.06):.016;lastTime=now;
  if(!paused){time+=delta;
    if(started){accumulator+=delta;let n=0;while(accumulator>=1/60&&n<4){physics(1/60);if(frameCount++%2===0){sim.step();terrainDirty=true;}accumulator-=1/60;n++;}}
    else{if(frameCount++%3===0){sim.step();terrainDirty=true;}mouse.x=logicalW*.8;mouse.y=logicalH*.5;}
    if(frameCount%6===0){updateHUD();drawMinimap();}
  }
  render();requestAnimationFrame(frame);
}
try{resize();makeWorld();$('cell-count').textContent=(W*H).toLocaleString();requestAnimationFrame(frame);}
catch(error){$('fatal').hidden=false;console.error(error);}

// Small, read-only inspection surface for simulation QA and curious wayfarers.
window.Emberdeep={get simulation(){return sim;},get player(){return {...player};},get state(){return {started,paused,won,seed,collected:[...collected],casts,selected:spells[selected].id};}};
