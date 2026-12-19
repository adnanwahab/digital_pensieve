/* A procedural isometric battleground. No image assets or runtime dependencies. */
(function(root) {
  'use strict';
  const WG=root.WG=root.WG||{};
  const TAU=Math.PI*2, BLUE='#80dfcf', RED='#f7957f', GOLD='#ecd495';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  function random(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
  class Renderer {
    constructor(canvas,game,options={}) {
      this.canvas=canvas;this.ctx=canvas.getContext('2d');this.game=game;this.options=options;this.battleground=game.battleground;
      this.zoom=1;this.panX=0;this.panY=0;this.t=0;this.lastTime=0;this.particles=[];this.floaters=[];this.pulses=[];this.mouse={x:-999,y:-999};this.hover=null;
      this.ground=document.createElement('canvas');this.gctx=this.ground.getContext('2d');this.groundDirty=true;
      this.decor=[];const r=random(273181);
      for(let i=0;i<117;i++) {
        let x=(r()-.5)*116,z=(r()<.5?-1:1)*(26+r()*8);
        if(Math.abs(x)>40 && Math.abs(z)<28) continue;
        this.decor.push({kind:'tree',x,z,h:4.4+r()*6.5,w:1.2+r()*1.35,tone:r(),phase:r()*TAU});
      }
      for(let i=0;i<27;i++)this.decor.push({kind:'rock',x:(r()-.5)*110,z:(r()<.5?-1:1)*(22+r()*7),h:.7+r()*2.1,w:1+r()*2.3,tone:r()});
      for(const [x,z] of [[-32,-10],[-29,11],[30,-10],[33,11],[-8,-28],[13,27],[-39,-24],[40,24]])this.decor.push({kind:'tree',x,z,h:5.8+r()*3,w:2,tone:r(),phase:r()*TAU});
      this.decor.push({kind:'fort',x:-46,z:0,team:0},{kind:'fort',x:46,z:0,team:1});
      this.lights=Array.from({length:35},()=>({x:(r()-.5)*103,z:(r()-.5)*48,phase:r()*TAU,height:.7+r()*2}));
      this.grass=Array.from({length:260},()=>({x:(r()-.5)*108,z:(r()-.5)*57,h:.15+r()*.5,tone:r()}));
      this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(canvas);
      this.bind();this.resize();
    }
    resize(){const r=this.canvas.getBoundingClientRect();this.width=Math.max(1,r.width);this.height=Math.max(1,r.height);this.dpr=Math.min(root.devicePixelRatio||1,2);this.canvas.width=Math.round(this.width*this.dpr);this.canvas.height=Math.round(this.height*this.dpr);this.ground.width=this.canvas.width;this.ground.height=this.canvas.height;this.updateProjection();this.groundDirty=true;}
    updateProjection(){this.scale=Math.max(.8,Math.min(this.width/145,this.height/70))*this.zoom;this.cx=this.width*.5+this.panX;this.cy=this.height*.54+this.panY;}
    project(x,z,y=0){if(typeof x==='object'){y=x.y||0;z=x.z;x=x.x;}return {x:this.cx+(x-z*.52)*this.scale,y:this.cy+(z*.64+x*.12-y)*this.scale};}
    unproject(x,y){if(typeof x==='object'){y=x.y;x=x.x;}let X=(x-this.cx)/this.scale,Y=(y-this.cy)/this.scale;let z=(Y-.12*X)/.7024;return {x:X+.52*z,z};}
    zoomBy(factor){this.zoom=clamp(this.zoom*factor,.65,2.5);this.updateProjection();this.groundDirty=true;}
    resetCamera(){this.zoom=1;this.panX=0;this.panY=0;this.updateProjection();this.groundDirty=true;}
    bind(){
      const pos=e=>{const r=this.canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
      this.canvas.addEventListener('pointerdown',e=>{if(e.button!==0&&e.button!==1)return;const p=pos(e);this.drag={...p,ox:this.panX,oy:this.panY,moved:false,id:e.pointerId};this.canvas.setPointerCapture(e.pointerId);});
      this.canvas.addEventListener('pointermove',e=>{const p=pos(e);this.mouse=p;if(this.drag){const dx=p.x-this.drag.x,dy=p.y-this.drag.y;if(Math.hypot(dx,dy)>5)this.drag.moved=true;if(this.drag.moved){this.panX=this.drag.ox+dx;this.panY=this.drag.oy+dy;this.updateProjection();this.groundDirty=true;this.canvas.style.cursor='grabbing';return;}}this.hover=this.hit(p);this.canvas.style.cursor=this.hover?'pointer':'crosshair';});
      this.canvas.addEventListener('pointerup',e=>{const p=pos(e),d=this.drag;this.drag=null;this.canvas.style.cursor='crosshair';if(!d||d.moved)return;const u=this.hit(p);if(u){if(u.team===0)this.options.onSelect?.(u.id,e.shiftKey);else this.options.onEnemy?.(u.id);}else{const base=this.hitBase(p);if(base&&this.options.onBase){this.options.onBase(base.id);return;}const w=this.unproject(p);if(Math.abs(w.x)<=54&&Math.abs(w.z)<=30){this.options.onMove?.({x:clamp(w.x,-52,52),z:clamp(w.z,-28,28)});this.pulses.push({x:w.x,z:w.z,color:GOLD,life:1.1,maxLife:1.1,radius:3,kind:'move'});}}});
      this.canvas.addEventListener('pointercancel',()=>{this.drag=null;});this.canvas.addEventListener('pointerleave',()=>{this.hover=null;});
      this.canvas.addEventListener('wheel',e=>{e.preventDefault();this.zoomBy(e.deltaY<0?1.08:1/1.08);},{passive:false});
      this.canvas.addEventListener('contextmenu',e=>e.preventDefault());
    }
    hitBase(p){if(this.game.battleground!=='arathi')return null;const w=this.unproject(p);return (this.game.bases||[]).find(b=>Math.hypot(b.x-w.x,b.z-w.z)<6)||null;}
    hit(p){let best=null,distance=22;for(const u of this.game.units||[]){if(!u.alive)continue;const s=this.project(u.x,u.z,1.7),d=Math.hypot(s.x-p.x,s.y-p.y);if(d<distance){best=u;distance=d;}}return best;}
    path(ctx,points,fill,stroke,width=1){ctx.beginPath();for(let i=0;i<points.length;i++){const p=points[i];if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);}ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}}
    poly(points,fill,stroke,ctx=this.ctx){this.path(ctx,points.map(p=>this.project(p[0],p[1],p[2]||0)),fill,stroke);}
    line(points,color,width,ctx=this.ctx){ctx.beginPath();points.forEach((p,i)=>{const s=this.project(p[0],p[1],p[2]||0);i?ctx.lineTo(s.x,s.y):ctx.moveTo(s.x,s.y);});ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();}
    ellipse(x,z,rx,rz,color,stroke=null,y=0,ctx=this.ctx){const p=this.project(x,z,y);ctx.beginPath();ctx.ellipse(p.x,p.y,rx*this.scale,rz*this.scale,0,0,TAU);if(color){ctx.fillStyle=color;ctx.fill();}if(stroke){ctx.lineWidth=1;ctx.strokeStyle=stroke;ctx.stroke();}}
    box(x,z,w,d,h,color='#697565',ctx=this.ctx){
      const q=[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]];
      this.poly([[...q[1],0],[...q[2],0],[...q[2],h],[...q[1],h]],'#35453d',null,ctx);
      this.poly([[...q[2],0],[...q[3],0],[...q[3],h],[...q[2],h]],'#47564a',null,ctx);
      this.poly(q.map(p=>[...p,h]),color,'#89947c35',ctx);
    }
    makeGround(){
      const c=this.gctx,w=this.width,h=this.height;c.setTransform(this.dpr,0,0,this.dpr,0,0);c.clearRect(0,0,w,h);
      let bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#233c36');bg.addColorStop(.47,'#344b40');bg.addColorStop(1,'#182e2b');c.fillStyle=bg;c.fillRect(0,0,w,h);
      // Faraway forest silhouettes give the battlefield depth beyond its playable edge.
      const r=random(28734);for(let i=0;i<44;i++){const x=i*w/42-20,base=h*.37+Math.sin(i*.6)*h*.08,th=40+r()*95;c.fillStyle=i%2?'#1c373333':'#12312b30';c.beginPath();c.moveTo(x,base-th);c.lineTo(x-24-r()*20,base+25);c.lineTo(x+36,base+25);c.fill();}
      const outline=[[-55,-28],[-48,-31],[-26,-30],[-5,-32],[18,-30],[44,-31],[56,-25],[57,-9],[55,8],[57,24],[48,30],[22,29],[3,32],[-19,29],[-44,31],[-56,24],[-55,8],[-57,-11]];
      let shadow=this.project(0,1);c.save();c.filter='blur(20px)';c.fillStyle='#06171155';c.beginPath();c.ellipse(shadow.x,shadow.y+this.scale*6,69*this.scale,25*this.scale,0,0,TAU);c.fill();c.restore();
      for(let i=0;i<outline.length;i++){const a=outline[i],b=outline[(i+1)%outline.length];if(i>=6)this.poly([[...a,0],[...b,0],[...b,-3.5],[...a,-3.5]],i%2?'#3e4a3b':'#334438','#283c31',c);}
      this.poly(outline,'#536448','#8d9c6e45',c);
      // Soft irregular patches and carefully spaced blades make a readable forest floor.
      const rand=random(5923);for(let i=0;i<185;i++){const x=(rand()-.5)*107,z=(rand()-.5)*57,a=2+rand()*8,b=1+rand()*4;const col=['#69805a26','#88926919','#253f3417','#334d311c','#758b5a2c'][i%5];this.poly([[x-a,z],[x-a*.4,z-b],[x+a*.65,z-b*.65],[x+a,z+b*.1],[x+a*.35,z+b],[x-a*.8,z+b*.6]],col,null,c);}
      // Three paths converge at each flag room, then spread across the valley.
      const paths=[[[ -49,0],[-36,-3],[-28,-14],[-13,-18],[15,-18],[30,-13],[38,-3],[49,0]],[[-49,0],[-30,1],[-12,-1],[12,1],[31,-1],[49,0]],[[-49,0],[-37,4],[-27,15],[-10,18],[16,18],[29,13],[39,3],[49,0]]];
      for(const path of paths){this.line(path,'#394c341f',8.8*this.scale,c);this.line(path,'#8b8961',5.2*this.scale,c);this.line(path,'#a59d713f',3.5*this.scale,c);this.line(path,'#c0ad7f17',1.4*this.scale,c);}
      if(this.game.battleground==='arathi'){for(const b of this.game.bases||[]){this.line([[0,0],[b.x*.5,b.z*.7],[b.x,b.z]],'#9c9064',4*this.scale,c);this.ellipse(b.x,b.z,6.7,3.6,'#696f4c','#d8cda350',0,c);}}
      // A shallow creek winds beneath stone fords; it is traversable everywhere.
      const river=[[-1,-31],[-5,-23],[1,-16],[-2,-9],[4,-1],[1,8],[7,15],[3,23],[6,31]];
      this.line(river,'#2f453d',3.3*this.scale,c);this.line(river,'#3c727052',2.4*this.scale,c);this.line(river,'#87b9a22d',.5*this.scale,c);
      for(const z of [-18,0,18]) {const x=z===18?5:0;this.poly([[x-5,z-2.7],[x+5,z-2.7],[x+5,z+2.7],[x-5,z+2.7]],'#8b8b6c','#c4c3984a',c);for(let k=-4;k<5;k+=2)this.line([[x+k,z-2.7],[x+k,z+2.7]],'#545e4f8a',.7,c);}
      for(const g of this.grass){const nearPath=Math.abs(g.z)<4||Math.abs(Math.abs(g.z)-18)<3;if(nearPath&&Math.abs(g.x)<32)continue;const p=this.project(g.x,g.z);c.strokeStyle=g.tone>.5?'#9ca77355':'#273e3255';c.lineWidth=.8;c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x-.6*this.scale*g.h,p.y-this.scale*g.h);c.moveTo(p.x+.3*this.scale,p.y);c.lineTo(p.x+.8*this.scale*g.h,p.y-this.scale*g.h*.8);c.stroke();}
      // Ringed flag platforms and stepping stones.
      for(const team of [0,1]){const x=team?46:-46;this.ellipse(x,0,8.6,4.6,'#344b3b','#a8b48d50',0,c);this.ellipse(x,0,6.4,3.4,'#7c8262','#c9c49a55',0,c);this.ellipse(x,0,5.1,2.7,null,team?'#ed977348':'#8bddc648',0,c);}
      for(const [x,z] of [[-21,-10],[23,10],[-14,9],[14,-9]]){this.ellipse(x,z,2.2,1.2,'#344c3c55',null,0,c);this.poly([[x-1,z],[x-.7,z-1],[x+1,z-.4],[x+1.5,z+.7],[x-.5,z+1]],'#84907155',null,c);}
      this.groundDirty=false;
    }
    tree(d){
      const c=this.ctx,s=this.scale,p=this.project(d.x,d.z),h=d.h*s,w=d.w*s;
      this.ellipse(d.x+1,d.z+.7,d.w*1.5,d.w*.65,'#172c2855');
      c.strokeStyle='#443f2f';c.lineWidth=Math.max(2,s*.35);c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x,p.y-h*.72);c.stroke();
      const sway=Math.sin(this.t*.7+d.phase)*.8;
      for(let j=0;j<3;j++){const yy=p.y-h*(.2+j*.24),ww=w*(1.4-j*.22),hh=h*(.53-j*.04);this.path(c,[{x:p.x+sway,y:yy-hh},{x:p.x-ww,y:yy},{x:p.x+ww*.8,y:yy}],['#254b3b','#305a42','#3f6949'][j]);this.path(c,[{x:p.x+sway,y:yy-hh},{x:p.x-ww,y:yy},{x:p.x-ww*.1,y:yy-ww*.09}],['#376448','#42774f','#528259'][j]);}
      c.fillStyle='#c4c58b28';c.beginPath();c.arc(p.x-w*.2,p.y-h*.86,s*.2,0,TAU);c.fill();
    }
    rock(d){const p=this.project(d.x,d.z),s=this.scale,w=d.w*s,h=d.h*s;this.ellipse(d.x,d.z,d.w*1.1,d.w*.45,'#263a3250');this.path(this.ctx,[{x:p.x-w,y:p.y},{x:p.x-w*.7,y:p.y-h*.7},{x:p.x+w*.1,y:p.y-h},{x:p.x+w*.8,y:p.y-h*.45},{x:p.x+w,y:p.y+h*.1},{x:p.x,y:p.y+h*.3}],'#6f7962');this.path(this.ctx,[{x:p.x-w,y:p.y},{x:p.x-w*.7,y:p.y-h*.7},{x:p.x+w*.1,y:p.y-h},{x:p.x-w*.08,y:p.y-h*.2},{x:p.x,y:p.y+h*.3}],'#879071');}
    fort(d){
      const c=this.ctx,s=this.scale,x=d.x,z=d.z,team=d.team,col=team?RED:BLUE;
      // Towers frame a walkable flag room; decorative walls stay behind the units.
      for(const dz of [-9,9]){
        this.box(x-2,dz,5.4,5,4.4,'#7a836b');this.box(x-2,dz,6,5.5,.8,'#8a8d70');
        this.box(x-2,dz,5.9,5.3,5.1,'#7e896f');
        for(const [dx2,dz2] of [[-2,-1.8],[2,-1.8],[-2,1.8],[2,1.8]])this.box(x-2+dx2,dz+dz2,1.45,1.4,6.5,'#92967a');
        const p=this.project(x-2,dz+2.7,4.9);c.fillStyle=team?'#8e4d3d':'#366c5e';c.beginPath();c.moveTo(p.x-1.1*s,p.y);c.lineTo(p.x+1.1*s,p.y);c.lineTo(p.x+1.1*s,p.y+3.9*s);c.lineTo(p.x,p.y+4.6*s);c.lineTo(p.x-1.1*s,p.y+3.9*s);c.fill();c.strokeStyle=col;c.lineWidth=1;c.beginPath();c.moveTo(p.x,p.y+.7*s);c.lineTo(p.x,p.y+3.2*s);c.moveTo(p.x-.6*s,p.y+1.5*s);c.lineTo(p.x+.6*s,p.y+1.5*s);c.stroke();
        // Amber braziers visibly flicker on the tower crowns.
        const f=this.project(x-2,dz,6.5),fl=1+Math.sin(this.t*7+dz)*.17;const glow=c.createRadialGradient(f.x,f.y,0,f.x,f.y,3.6*s);glow.addColorStop(0,'#ffce7342');glow.addColorStop(1,'#ffce7300');c.fillStyle=glow;c.fillRect(f.x-4*s,f.y-4*s,8*s,8*s);c.fillStyle='#e9a258';c.beginPath();c.ellipse(f.x,f.y-.7*s, .45*s,1.1*s*fl, .12,0,TAU);c.fill();c.fillStyle='#f9df9a';c.beginPath();c.ellipse(f.x,f.y-.5*s,.2*s,.65*s,0,0,TAU);c.fill();
      }
      for(const z2 of [-15,15]){this.box(x-2,z2,4,5,1.5,'#76836b');this.box(x-1,z2,1.3,1.3,3,'#8a9074');}
      const label=this.project(x,13,0);c.textAlign='center';c.font='600 '+clamp(s*1.45,8,11)+'px system-ui';c.fillStyle=team?'#f1b396':'#afd9bd';c.shadowColor='#14291f';c.shadowBlur=5;c.fillText(this.game.battleground==='arathi'?(team?'HORDE CAMP':'ALLIANCE CAMP'):(team?'WARSONG KEEP':'SILVERWING HOLD'),label.x,label.y+12);c.shadowBlur=0;
    }
    base(b){
      const c=this.ctx,s=this.scale,col=b.contested?GOLD:b.capturingTeam!==null?(b.capturingTeam?RED:BLUE):b.owner!==null?(b.owner?RED:BLUE):'#d0c19c';
      this.ellipse(b.x,b.z,6,3.2,col+'13',col+'a0');
      if(b.progress>0){const p=this.project(b.x,b.z);c.beginPath();c.ellipse(p.x,p.y,6*s,3.2*s,0,-Math.PI/2,-Math.PI/2+TAU*b.progress);c.strokeStyle=col;c.lineWidth=3;c.stroke();}
      const x=b.x+4,z=b.z-6;
      if(b.id==='gold-mine'){
        this.rock({x,z,w:5,h:5});const p=this.project(x,z,1);c.fillStyle='#1a2822';c.beginPath();c.ellipse(p.x,p.y,2.2*s,2.7*s,0,0,TAU);c.fill();this.line([[x-2,z,0],[x-2,z,4],[x+2,z,4],[x+2,z,0]],'#987b4b',s*.45);
      }else if(b.id==='blacksmith'){
        this.box(x,z,5,4,2.2,'#747966');this.box(x,z,7,2,3.2,'#91a08b');const p=this.project(x+3,z,3);c.fillStyle='#ef9b4e';c.beginPath();c.ellipse(p.x,p.y,s*.65,s*1.4,0,0,TAU);c.fill();
      }else{
        this.box(x,z,7,5,3.6,'#8c8968');this.poly([[x-4,z-3,3.6],[x,z-3,7],[x+4,z-3,3.6],[x+4,z+3,3.6],[x,z+3,7],[x-4,z+3,3.6]],b.id==='farm'?'#9a6043':'#617b77','#bba67b');
        if(b.id==='lumber-mill'){const p=this.project(x,z+3,5.3);c.strokeStyle='#b6a27b';c.lineWidth=s*.4;for(let i=0;i<4;i++){const a=this.t*.6+i*Math.PI/2;c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x+Math.cos(a)*3*s,p.y+Math.sin(a)*3*s);c.stroke();}}
        if(b.id==='farm')for(let i=0;i<3;i++)this.line([[x-8,z+i*2],[x-3,z+i*2]],'#b8a24f',s*.5);
      }
      const p=this.project(b.x,b.z),top=p.y-7*s;
      c.strokeStyle='#e2c88b';c.lineWidth=Math.max(1.3,s*.2);c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x,top);c.stroke();this.path(c,[{x:p.x,y:top},{x:p.x+3*s,y:top+s*.3},{x:p.x+2.8*s,y:top+2.5*s},{x:p.x,y:top+2.2*s}],col);
      c.fillStyle=col;c.textAlign='center';c.font='600 '+Math.max(10,Math.min(13,s*1.7))+'px system-ui';c.shadowColor='#14291f';c.shadowBlur=5;c.fillText(b.name.toUpperCase(),p.x,p.y+4*s+10);c.shadowBlur=0;
    }
    flag(f){
      const c=this.ctx,s=this.scale,col=f.team?RED:BLUE;let x=f.x,z=f.z,y=0;
      if(f.carrier){const u=this.game.units.find(q=>q.id===f.carrier);if(u){x=u.x;z=u.z;y=2.6;}}
      const p=this.project(x,z,y);let h=(f.carrier?4.3:6.5)*s;
      if(!f.carrier){this.ellipse(x,z,2.6+Math.sin(this.t*2)*.13,1.4,'#ecd49512','#ecd49580');this.ellipse(x,z,1,.5,'#c0b17c');}
      c.strokeStyle='#dcc591';c.lineWidth=Math.max(1.2,s*.2);c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x,p.y-h);c.stroke();
      const w=3.5*s,yy=p.y-h+2,wave=Math.sin(this.t*4+x)*2;
      this.path(c,[{x:p.x,y:yy},{x:p.x+w*.52,y:yy-1+wave},{x:p.x+w,y:yy+2+wave},{x:p.x+w*.88,y:yy+s*2},{x:p.x+w*.45,y:yy+s*1.7+wave},{x:p.x,y:yy+s*2}],f.team?'#b85b43':'#4ca68d',col);
      c.fillStyle=GOLD;c.font=Math.max(8,s*1.25)+'px Georgia';c.textAlign='center';c.fillText('✦',p.x+w*.42,yy+s*1.45+wave*.4);
      if(f.carrier){c.strokeStyle='#f1d38c88';c.lineWidth=1;this.ellipse(x,z,2.3,1.15,null,'#f1d38c88');}
    }
    unit(u,selected){
      const c=this.ctx,s=this.scale,p=this.project(u.x,u.z),cl=WG.CLASSES[u.classIndex]||WG.CLASSES[0],team=u.team===0?BLUE:RED;
      const statuses=u.statuses||[],has=k=>statuses.some(q=>q.kind===k&&q.remaining>0);const hover=this.hover?.id===u.id;
      if(!u.alive){c.globalAlpha=.35;this.ellipse(u.x,u.z,1.3,.65,'#172c25');c.strokeStyle='#bcb397';c.lineWidth=2;c.beginPath();c.moveTo(p.x-4,p.y-5);c.lineTo(p.x+4,p.y+1);c.moveTo(p.x+4,p.y-5);c.lineTo(p.x-4,p.y+1);c.stroke();c.globalAlpha=1;return;}
      const k=clamp(s*.47,1.5,3.3),walk=(this.game.mode==='running'&&u.order!=='hold')?Math.sin(this.t*9+u.classIndex)*1.5:0;
      this.ellipse(u.x+.2,u.z+.1,1.1,.55,'#132a2395');
      if(selected||hover){this.ellipse(u.x,u.z,1.8,1,null,selected?GOLD:'#dae4bf80');this.ellipse(u.x,u.z,2.15,1.15,null,selected?'#ecd49544':'#dae4bf20');}
      if(has('root')){for(let i=0;i<5;i++){const a=i*TAU/5;this.line([[u.x+Math.cos(a)*1.4,u.z+Math.sin(a)*1.4],[u.x+Math.cos(a+.4)*.5,u.z+Math.sin(a+.4)*.5,1.6]],'#9ab86c',1.3);}}
      if(has('speed')){c.strokeStyle='#a8ddc080';c.lineWidth=1;for(let i=0;i<3;i++){c.beginPath();c.moveTo(p.x-7-i*3,p.y-4-i*2);c.lineTo(p.x-16-i*3,p.y-4-i*2);c.stroke();}}
      if(has('stealth'))c.globalAlpha=.42;
      const body=p.y-3*k,bob=walk*.35;
      // Cloak, two feet, shaded torso, shoulders, head and an individual class weapon.
      this.path(c,[{x:p.x-1.9*k,y:body-3*k+bob},{x:p.x+1.6*k,y:body-3*k+bob},{x:p.x+2.5*k,y:body+2.2*k},{x:p.x-2*k,y:body+2*k}],u.team?'#713d36':'#37634e');
      c.strokeStyle='#202b25';c.lineWidth=k*1.1;c.lineCap='round';c.beginPath();c.moveTo(p.x-.7*k,body+1.2*k);c.lineTo(p.x-.8*k+walk*.45,p.y-.2*k);c.moveTo(p.x+.7*k,body+1.2*k);c.lineTo(p.x+.9*k-walk*.45,p.y-.1*k);c.stroke();
      c.fillStyle=['warrior','paladin','deathknight'].includes(cl.id)?'#9caa91':'#677b60';c.beginPath();c.ellipse(p.x,body-k*.8,k*1.6,k*2.15,0,0,TAU);c.fill();c.fillStyle=cl.color;c.fillRect(p.x-1.7*k,body-2.5*k,1.1*k,1*k);c.fillRect(p.x+.7*k,body-2.5*k,1.1*k,1*k);
      c.fillStyle='#d2c3a1';c.beginPath();c.arc(p.x,body-3.35*k,1.1*k,0,TAU);c.fill();c.fillStyle=cl.id==='deathknight'?'#718a88':cl.id==='mage'?'#5e8176':'#495447';c.beginPath();c.ellipse(p.x,body-3.9*k,1.2*k,.7*k,0,Math.PI,TAU);c.fill();
      if(['priest','mage','warlock','shaman','druid'].includes(cl.id)){
        const wx=p.x+2.4*k;c.strokeStyle='#baac7c';c.lineWidth=Math.max(1,k*.4);c.beginPath();c.moveTo(wx,p.y-1*k);c.lineTo(wx-k*.35,body-4.8*k);c.stroke();c.save();c.shadowColor=cl.color;c.shadowBlur=8;c.fillStyle=cl.color;c.beginPath();c.arc(wx-k*.35,body-4.7*k,k*.7,0,TAU);c.fill();c.restore();if(cl.id==='mage'){this.path(c,[{x:p.x-1.8*k,y:body-4*k},{x:p.x,y:body-6.1*k},{x:p.x+1.5*k,y:body-4*k}],'#557e77');}
      }else if(cl.id==='hunter'){
        c.strokeStyle='#d2b885';c.lineWidth=k*.45;c.beginPath();c.ellipse(p.x+2.5*k,body-1.5*k,1.1*k,3*k,-.2,-Math.PI*.55,Math.PI*.5);c.stroke();c.lineWidth=.6;c.beginPath();c.moveTo(p.x+2.4*k,body-4.4*k);c.lineTo(p.x+2.4*k,body+1.4*k);c.stroke();
      }else{
        const wx=p.x+2.2*k;c.strokeStyle='#d5dac5';c.lineWidth=cl.id==='rogue'?k*.5:k*.85;c.beginPath();c.moveTo(wx,body);c.lineTo(wx+1.8*k,body-4.7*k);c.stroke();c.strokeStyle='#cab47e';c.lineWidth=k*.5;c.beginPath();c.moveTo(wx-.7*k,body-1*k);c.lineTo(wx+1.4*k,body-.2*k);c.stroke();if(['warrior','paladin'].includes(cl.id))this.path(c,[{x:p.x-2.4*k,y:body-2.5*k},{x:p.x-.9*k,y:body-2*k},{x:p.x-1*k,y:body+.6*k},{x:p.x-2.4*k,y:body+1.3*k},{x:p.x-3.2*k,y:body-.8*k}],'#739185',cl.color);
      }
      c.globalAlpha=1;
      if(has('shield')){c.save();const g=c.createRadialGradient(p.x,body-k,0,p.x,body-k,5*k);g.addColorStop(0,'#bce9f000');g.addColorStop(.8,'#8bd8de08');g.addColorStop(1,'#bdebe561');c.fillStyle=g;c.beginPath();c.ellipse(p.x,body-k,3.6*k,4.8*k,0,0,TAU);c.fill();c.strokeStyle='#bce9e74f';c.lineWidth=1;c.stroke();c.restore();}
      if(has('stun')){c.font='10px Georgia';c.fillStyle='#f6dd8e';for(let i=0;i<3;i++){let a=this.t*3+i*TAU/3;c.fillText('✧',p.x+Math.cos(a)*9,body-7*k+Math.sin(a)*3);}}
      if(has('hot')){c.fillStyle='#a6e5a4';c.font='10px system-ui';c.fillText('+',p.x+7,body-5*k-(this.t*8%12));}
      const bw=clamp(s*4.4,21,33),by=body-7.2*k;c.fillStyle='#172a21df';c.fillRect(p.x-bw/2-1,by-1,bw+2,4);c.fillStyle=u.hp/u.maxHp<.3?'#ee9c6d':team;c.fillRect(p.x-bw/2,by,bw*clamp(u.hp/u.maxHp,0,1),2);
      if(selected||hover||s>4.2){c.font=(selected?'600 ':'500 ')+clamp(s*1.47,8,11)+'px system-ui';c.textAlign='center';c.shadowColor='#11281c';c.shadowBlur=3;c.fillStyle=selected?'#f5e6b8':u.team?'#f0c1aa':'#dbebc7';c.fillText(cl.glyph+' '+(u.team?cl.name:u.name),p.x,by-5);c.shadowBlur=0;}
      if(selected){c.fillStyle=GOLD;c.beginPath();c.moveTo(p.x-3,by-20);c.lineTo(p.x+3,by-20);c.lineTo(p.x,by-16);c.fill();}
    }
    event(e){
      if(!e||!Number.isFinite(e.x)||!Number.isFinite(e.z))return;
      const color=e.color||GOLD;
      if((e.kind==='hit'||e.kind==='heal')&&e.power>=2){this.floaters.push({x:e.x,z:e.z,text:(e.kind==='heal'?'+':'−')+Math.round(e.power),color:e.kind==='heal'?'#b9e6a3':'#f4dac0',life:.95,maxLife:.95,offset:(Math.random()-.5)*11});}
      if(['cast','death','respawn','capture','flag'].includes(e.kind)){
        const n=e.kind==='capture'?45:e.kind==='death'?15:9;
        for(let i=0;i<n;i++)this.particles.push({x:e.tx??e.x,z:e.tz??e.z,y:1+Math.random()*1.2,vx:(Math.random()-.5)*8,vz:(Math.random()-.5)*8,vy:2+Math.random()*5,life:.5+Math.random()*.6,maxLife:1.1,color,size:.08+Math.random()*.14});
        this.pulses.push({x:e.tx??e.x,z:e.tz??e.z,color,life:e.kind==='capture'?2:.6,maxLife:e.kind==='capture'?2:.6,radius:e.kind==='capture'?15:3,kind:e.spellKind||e.kind});
      }
      if(this.particles.length>500)this.particles.splice(0,this.particles.length-500);if(this.floaters.length>55)this.floaters.splice(0,this.floaters.length-55);
    }
    drawEffects(dt){
      const c=this.ctx,s=this.scale;
      c.save();c.globalCompositeOperation='screen';
      for(const e of this.game.effects||[]){
        const life=clamp(e.life/(e.maxLife||.7),0,1),progress=1-life,p=this.project(e.x,e.z,1.6),q=this.project(e.tx??e.x,e.tz??e.z,1.6),color=e.color||'#c9e9bd';c.globalAlpha=life*.8;c.strokeStyle=color;c.fillStyle=color;
        if(e.kind==='cast'&&e.radius>2){
          const rr=e.radius*(.6+progress*.4);this.ellipse(e.tx??e.x,e.tz??e.z,rr,rr*.5,null,color);this.ellipse(e.tx??e.x,e.tz??e.z,rr*.78,rr*.39,null,color);
          const frozen=/blizzard|frost|ice|howling/i.test(e.spell||'');
          for(let i=0;i<9;i++){const a=i*TAU/9+this.t*.2,wx=(e.tx??e.x)+Math.cos(a)*rr*.75,wz=(e.tz??e.z)+Math.sin(a)*rr*.75,v=this.project(wx,wz);c.lineWidth=1.1;c.beginPath();c.moveTo(v.x,v.y);c.lineTo(v.x+(frozen?2:Math.sin(a)*4),v.y-(frozen?8:5)-Math.sin(progress*Math.PI)*10);c.stroke();}
        }else if(e.kind==='cast'&&['heal','hot','shield','cleanse'].includes(e.spellKind)){
          c.lineWidth=1+Math.sin(progress*Math.PI)*2;c.beginPath();c.moveTo(p.x,p.y);c.quadraticCurveTo((p.x+q.x)/2,(p.y+q.y)/2-18,q.x,q.y);c.stroke();this.ellipse(e.tx??e.x,e.tz??e.z,2.8,1.4,null,color);
        }else if(e.kind==='grip'){
          c.lineWidth=1.6;c.beginPath();c.moveTo(p.x,p.y);for(let i=1;i<=9;i++){const t=i/9;c.lineTo(p.x+(q.x-p.x)*t+Math.sin(t*35)*3,p.y+(q.y-p.y)*t+Math.cos(t*35)*3);}c.stroke();
        }else if(e.kind==='projectile'||e.kind==='cast'||e.kind==='summon'){
          let t=clamp(progress*1.5,0,1),x=p.x+(q.x-p.x)*t,y=p.y+(q.y-p.y)*t-Math.sin(t*Math.PI)*12;
          c.lineWidth=e.kind==='cast'?2.5:1.5;c.beginPath();c.moveTo(x-(q.x-p.x)*.12,y-(q.y-p.y)*.12);c.lineTo(x,y);c.stroke();c.shadowBlur=8;c.shadowColor=color;c.beginPath();c.arc(x,y,e.kind==='cast'?3:2,0,TAU);c.fill();c.shadowBlur=0;
        }else if(e.kind==='slash'){c.lineWidth=2.2;c.beginPath();c.arc(q.x,q.y,6+progress*8,Math.PI*1.05,Math.PI*(1.4+progress*.8));c.stroke();}
        else if(e.kind==='zone'||e.radius>2){this.ellipse(e.tx??e.x,e.tz??e.z,Math.max(2,e.radius||4)*(0.7+progress*.3),Math.max(2,e.radius||4)*.48,null,color);}
        else {c.lineWidth=1.2;c.beginPath();c.arc(q.x,q.y,3+progress*8,0,TAU);c.stroke();}
      }
      for(const pulse of this.pulses){pulse.life-=dt;const t=1-pulse.life/pulse.maxLife;c.globalAlpha=Math.max(0,(1-t)*.7);const radius=pulse.radius*(.3+t*.7);this.ellipse(pulse.x,pulse.z,radius,radius*.5,null,pulse.color);if(pulse.kind==='move'){const p=this.project(pulse.x,pulse.z);c.strokeStyle=pulse.color;c.lineWidth=1;c.beginPath();c.moveTo(p.x-4,p.y);c.lineTo(p.x+4,p.y);c.moveTo(p.x,p.y-3);c.lineTo(p.x,p.y+3);c.stroke();}}
      for(const p of this.particles){p.life-=dt;p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt;p.vy-=10*dt;const q=this.project(p.x,p.z,Math.max(.2,p.y));c.globalAlpha=clamp(p.life/p.maxLife,0,1);c.fillStyle=p.color;c.beginPath();c.arc(q.x,q.y,Math.max(1,p.size*s),0,TAU);c.fill();}
      c.restore();this.pulses=this.pulses.filter(p=>p.life>0);this.particles=this.particles.filter(p=>p.life>0);
      c.textAlign='center';c.font='600 10px system-ui';for(const f of this.floaters){f.life-=dt;const p=this.project(f.x,f.z,5.5);c.globalAlpha=clamp(f.life/.2,0,1);c.fillStyle=f.color;c.shadowColor='#112318';c.shadowBlur=3;c.fillText(f.text,p.x+f.offset,p.y-(1-f.life/f.maxLife)*20);}c.globalAlpha=1;c.shadowBlur=0;this.floaters=this.floaters.filter(f=>f.life>0);
    }
    draw(nowSeconds){
      if(this.battleground!==this.game.battleground){this.battleground=this.game.battleground;this.groundDirty=true;}
      const dt=clamp(nowSeconds-this.lastTime,0,.05);this.lastTime=nowSeconds;this.t=nowSeconds;const c=this.ctx;c.setTransform(this.dpr,0,0,this.dpr,0,0);if(this.groundDirty)this.makeGround();c.clearRect(0,0,this.width,this.height);c.drawImage(this.ground,0,0,this.width,this.height);
      const selected=new Set(this.options.getSelection?.()||[]);
      // A small destination guide connects the selected unit with the command location.
      for(const u of this.game.units||[]){if(!selected.has(u.id)||!u.alive)continue;const goal=u.moveTarget||u.goal||u.destination||u.orderPoint;if(goal&&Number.isFinite(goal.x)&&Number.isFinite(goal.z)){c.save();c.setLineDash([3,5]);this.line([[u.x,u.z],[goal.x,goal.z]],'#e5cf8750',1);c.restore();}}
      const objects=this.decor.map(d=>({depth:d.z*.64+d.x*.12,object:d,kind:d.kind}));for(const u of this.game.units||[])objects.push({depth:u.z*.64+u.x*.12,object:u,kind:'unit'});for(const b of this.game.bases||[])objects.push({depth:b.z*.64+b.x*.12+.1,object:b,kind:'base'});for(const f of this.game.battleground==='arathi'?[]:this.game.flags||[])if(!f.carrier)objects.push({depth:f.z*.64+f.x*.12+.2,object:f,kind:'flag'});
      objects.sort((a,b)=>a.depth-b.depth);for(const o of objects){if(o.kind==='tree')this.tree(o.object);else if(o.kind==='rock')this.rock(o.object);else if(o.kind==='fort')this.fort(o.object);else if(o.kind==='flag')this.flag(o.object);else if(o.kind==='base')this.base(o.object);else this.unit(o.object,selected.has(o.object.id));}
      for(const f of this.game.battleground==='arathi'?[]:this.game.flags||[])if(f.carrier)this.flag(f);
      this.drawEffects(dt);
      // Drifting gold fireflies and subtle side mist leave combat units unobscured.
      c.save();c.globalCompositeOperation='screen';for(const f of this.lights){const p=this.project(f.x+Math.sin(this.t*.2+f.phase),f.z+Math.cos(this.t*.3+f.phase),f.height+Math.sin(this.t+f.phase)*.4);c.globalAlpha=.15+.28*(1+Math.sin(this.t*1.4+f.phase))*.5;c.fillStyle='#e6d99c';c.beginPath();c.arc(p.x,p.y,1.1,0,TAU);c.fill();}c.restore();
      const vig=c.createRadialGradient(this.width*.5,this.height*.5,this.width*.12,this.width*.5,this.height*.5,this.width*.63);vig.addColorStop(0,'#07181100');vig.addColorStop(1,'#0718114d');c.fillStyle=vig;c.fillRect(0,0,this.width,this.height);
      if(this.hover){const p=this.project(this.hover.x,this.hover.z,9.5),cl=WG.CLASSES[this.hover.classIndex];c.font='11px system-ui';c.textAlign='center';const txt=(this.hover.team?'Enemy ':'')+this.hover.name+' · '+cl.name+' · '+Math.ceil(this.hover.hp)+' HP',w=c.measureText(txt).width;c.fillStyle='#14261eed';c.fillRect(p.x-w/2-9,p.y-18,w+18,24);c.strokeStyle='#d6c58b55';c.strokeRect(p.x-w/2-9,p.y-18,w+18,24);c.fillStyle='#e5e8cf';c.fillText(txt,p.x,p.y-2);}
    }
  }
  WG.Renderer=Renderer;
})(typeof window!=='undefined'?window:globalThis);
