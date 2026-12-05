import {patterns,createPhysics,H,W,D,STEP} from './physics.js';
const $=id=>document.getElementById(id),clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),childParam=new URLSearchParams(location.search).get('world');
if(childParam===null)parentLab();else childLab(Number(childParam));
function parentLab(){
 const frames=[],states=[],origin=location.origin;let desired='pause',speed=1;
 for(let i=0;i<patterns.length;i++){const p=patterns[i],tile=document.createElement('article');tile.className='tile';tile.style.setProperty('--accent',p.accent);tile.innerHTML='<header><b>0'+(i+1)+'</b><strong>'+p.name+'</strong><span>'+p.tag+'</span></header><iframe title="'+p.name+' Jolt world" allow="fullscreen"></iframe><footer>Fallen<div class="bar"><i></i></div><output>0 / —</output></footer>';const frame=tile.querySelector('iframe');frames.push(frame);states.push({tile,ready:false,total:0,fallen:0});$('grid').append(tile);}
 const post=(i,action,value)=>frames[i].contentWindow?.postMessage({lab:'domino-v3',action,value},origin);
 const broadcast=(a,v)=>frames.forEach((_,i)=>post(i,a,v));
 function refresh(){const n=states.filter(s=>s.ready).length,errors=states.filter(s=>s.error).length;$('ready').textContent=n+'/5';$('total').textContent=states.reduce((n,s)=>n+s.total,0);$('fallen').textContent=states.reduce((n,s)=>n+s.fallen,0);$('play').disabled=n!==5;$('pause').disabled=n===0;$('reset').disabled=n===0;$('status').textContent=errors?errors+' world(s) failed. See panel error.':n<5?'Initializing '+(5-n)+' worlds…':'All five Jolt + Three.js worlds ready';for(const s of states){s.tile.querySelector('output').textContent=s.error?'Engine error':s.fallen+' / '+(s.total||'—');s.tile.querySelector('.bar i').style.width=(s.total?100*s.fallen/s.total:0)+'%';}}
 addEventListener('message',e=>{const m=e.data;if(e.origin!==origin||m?.lab!=='domino-v3'||!Number.isInteger(m.id)||frames[m.id]?.contentWindow!==e.source)return;const s=states[m.id];if(m.type==='ready'){s.ready=true;s.total=m.total;post(m.id,'speed',speed);if(desired==='play')post(m.id,'play');}else if(m.type==='stats'){s.fallen=m.fallen;s.total=m.total;}else if(m.type==='error'){s.error=true;s.ready=false;}refresh();});
 $('play').onclick=()=>{desired='play';broadcast('play')};$('pause').onclick=()=>{desired='pause';broadcast('pause')};$('reset').onclick=()=>{desired='pause';broadcast('reset')};$('speed').oninput=e=>{speed=Number(e.target.value);$('speed-label').value=speed+'×';broadcast('speed',speed)};
 frames.forEach((f,i)=>{const u=new URL(location.href);u.search='?world='+i;u.hash='';f.src=u.href;});refresh();
}
async function childLab(id){
 document.body.classList.add('child');const origin=location.origin,p=patterns[id];const send=(type,data={})=>parent.postMessage({lab:'domino-v3',id,type,...data},origin);
 if(!p){$('notice').textContent='Unknown world.';return;}
 try{
  const [THREE,jolt]=await Promise.all([import('/vendor/three.module.js'),import('/vendor/jolt-physics-1.1.1/jolt-physics.wasm-compat.js')]);
  const J=await jolt.default(),sim=createPhysics(J,id),scene=new THREE.Scene();scene.background=new THREE.Color('#15221f');
  const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(1.25,devicePixelRatio));renderer.outputEncoding=THREE.sRGBEncoding;$('stage').append(renderer.domElement);
  const cam=new THREE.PerspectiveCamera(42,1,.1,160),light=new THREE.DirectionalLight(0xffedc9,1.7);light.position.set(-8,15,10);scene.add(light,new THREE.HemisphereLight(0xc9fff1,0x263d46,1.2));
  const ground=new THREE.Mesh(new THREE.BoxGeometry(38,.4,38),new THREE.MeshStandardMaterial({color:0x263934,roughness:1}));ground.position.y=-.2;scene.add(ground);
  const grid=new THREE.GridHelper(38,38,0x54736a,0x3a5049);grid.position.y=.006;scene.add(grid);
  const path=new THREE.Line(new THREE.BufferGeometry().setFromPoints(sim.points.map(a=>new THREE.Vector3(a.x,.02,a.z))),new THREE.LineBasicMaterial({color:p.accent,transparent:true,opacity:.38}));scene.add(path);
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(W,H,D),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.55}),sim.points.length);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;scene.add(mesh);
  const c1=new THREE.Color(p.accent),c2=new THREE.Color(p.end);for(let i=0;i<sim.points.length;i++)mesh.setColorAt(i,c1.clone().lerp(c2,i/(sim.points.length-1)));mesh.instanceColor.needsUpdate=true;
  const xs=sim.points.map(a=>a.x),zs=sim.points.map(a=>a.z),cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2,extent=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...zs)-Math.min(...zs),5)+2;
  const dummy=new THREE.Object3D(),ray=new THREE.Raycaster(),mouse=new THREE.Vector2();let yaw=.5,pitch=.87,zoom=1,top=false,drag=null,running=false,started=false,speed=1,time=0,acc=0,last=0,reportAt=0,dirty=true;
  function camera(){const d=extent*(cam.aspect<1?1/cam.aspect:1)*1.33*zoom,a=top?Math.PI/2-.01:pitch;cam.position.set(cx+Math.sin(yaw)*Math.cos(a)*d,Math.sin(a)*d,cz+Math.cos(yaw)*Math.cos(a)*d);cam.lookAt(cx,.15,cz);dirty=true;}
  function resize(){renderer.setSize(Math.max(1,innerWidth),Math.max(1,innerHeight),false);cam.aspect=Math.max(1,innerWidth)/Math.max(1,innerHeight);cam.updateProjectionMatrix();camera();}addEventListener('resize',resize);resize();
  function sync(){for(let i=0;i<sim.points.length;i++){const a=sim.read(i);dummy.position.set(a.x,a.y,a.z);dummy.quaternion.set(a.qx,a.qy,a.qz,a.qw);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}mesh.instanceMatrix.needsUpdate=true;dirty=true;}
  function report(){const fallen=sim.fallen();$('state').textContent=(running?'RUN':started?'PAUSE':'READY')+' · '+time.toFixed(1)+'s';$('badge').textContent='JOLT WASM + THREE.JS · '+fallen+'/'+sim.points.length+' fallen';send('stats',{fallen,total:sim.points.length});}
  function tip(i=0){sim.tip(i);started=true;running=true;acc=0;report();}
  function play(){if(!started)tip();else{running=true;acc=0;report();}}
  function pause(){running=false;acc=0;report();}
  function reset(){running=false;started=false;time=0;acc=0;sim.reset();sync();report();}
  $('tip').onclick=play;$('hold').onclick=pause;$('again').onclick=reset;$('top').onclick=()=>{top=!top;$('top').textContent=top?'Orbit view':'Top view';camera();};
  const canvas=renderer.domElement;
  canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,yaw,pitch};canvas.setPointerCapture(e.pointerId)});
  canvas.addEventListener('pointermove',e=>{if(!drag)return;let dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4){top=false;yaw=drag.yaw-dx*.008;pitch=clamp(drag.pitch+dy*.008,.22,1.48);camera();}});
  canvas.addEventListener('pointerup',e=>{if(drag&&Math.abs(e.clientX-drag.x)+Math.abs(e.clientY-drag.y)<5){mouse.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight);ray.setFromCamera(mouse,cam);const hit=ray.intersectObject(mesh)[0];if(hit?.instanceId!=null)tip(hit.instanceId);}drag=null;});
  canvas.addEventListener('pointercancel',()=>drag=null);canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.001),.5,1.8);camera()},{passive:false});
  addEventListener('message',e=>{if(e.origin!==origin||e.source!==parent||e.data?.lab!=='domino-v3')return;const {action,value}=e.data;if(action==='play')play();if(action==='pause')pause();if(action==='reset')reset();if(action==='speed')speed=clamp(Number(value)||1,.25,2);});
  function animate(now){const dt=last?Math.min((now-last)/1000,.1):0;last=now;if(running){acc+=dt*speed;let n=0;while(acc>=STEP&&n<24){sim.step();acc-=STEP;time+=STEP;n++;}if(n)sync();}if(dirty){renderer.render(scene,cam);dirty=false;}if(now-reportAt>200){reportAt=now;report();}requestAnimationFrame(animate);}
  sync();renderer.render(scene,cam);$('notice').hidden=true;for(const b of ['tip','hold','again','top'])$(b).disabled=false;document.documentElement.dataset.engine='jolt';send('ready',{total:sim.points.length});report();requestAnimationFrame(animate);
 }catch(e){console.error('Domino engine failed',e);$('notice').textContent='Real physics could not start.\n'+String(e?.message||e)+'\nOpen the direct HTTPS page in Chrome with WebGL enabled.';$('state').textContent='ERROR';send('error',{message:String(e?.message||e)});}
}
