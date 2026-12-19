// Every update below runs on WebGPU. Fixed-capacity populations recycle vacant slots;
// they never allocate particles on the CPU during a simulation.
const control = (label, min, max, step, value) => ({ label, min, max, step, value });
const point = r => [r() * 1.8 - .9, r() * 1.8 - .9];
const base = (r, species = 0, alive = true) => {
  const [x, y] = point(r), a = r() * Math.PI * 2;
  return [x, y, 0, species, Math.cos(a) * .1, Math.sin(a) * .1, 0, alive ? .8 + r() * .5 : 0, 0, r(), 0, alive ? 1 : 0];
};
const neighbors = body => `
 let own = cell(me.pos.xy);
 for(var oy:i32=-1;oy<=1;oy=oy+1){for(var ox:i32=-1;ox<=1;ox=ox+1){
  let cc=own+vec2i(ox,oy);let nn=neighborCount(cc);
  for(var k:u32=0u;k<nn;k=k+1u){let j=neighborId(cc,k);if(j==i){continue;}
   let q=src[j];let d=q.pos.xyz-me.pos.xyz;let rr=dot(d,d);
   ${body}
  }
 }}
`;
const speciesColor = `fn color(me:Particle)->vec4f{
 let t=me.pos.w*1.27;let c=.5+.45*cos(vec3f(t,t+2.1,t+4.2));
 return vec4f(c,select(.0,.8,me.aux.w>.0));
}`;

const boids = {
 id:'boids-flocking', title:'Boids · the shape of a flock', category:'Coordination', dimension:2,fieldStyle:'obstacle',
 description:'Each bird separates from close neighbors, aligns its velocity, and steers toward the local center. Flocks split around the obstacle and rejoin. Hold the pointer to move a second obstacle.',
 note:'Spatial bins inspect a bounded local sample; crowded bins use at most 32 neighbors per cell. The obstacle is a repulsive disk.',
 controls:[control('Separation',0,4,.05,1.5),control('Alignment',0,4,.05,1.1),control('Cohesion',0,4,.05,.8),control('Obstacle radius',.02,.4,.01,.16)],
 init(i,n,r){const a=base(r,i%5);a[4]*=2;a[5]*=2;return a;},
 metrics:{state:'Local neighbor density',trait:'Species'},
 field:`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{
  let world=(vec2f(xy)+.5)/64.-1.;let fixedDisk=length(world-vec2f(.22,.03))<p.controls.w;
  let pointerDisk=p.pointer.z>.5&&p.pointer.w>.5&&length(world-p.pointer.xy)<.13;
  return vec4f(f.x*.96+depositAt(k).x*.008,0,select(0.,1.,fixedDisk||pointerDisk),0);
 }`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(mix(vec3f(.008,.02,.045)+vec3f(.015,.045,.09)*clamp(f.x,0.,1.),vec3f(.17,.12,.065),f.z),1.);}`,

 particle:`fn update(i:u32,me0:Particle)->Particle{
 var me=me0;var separation=vec3f(0);var alignment=vec3f(0);var cohesion=vec3f(0);var total=0.;
 ${neighbors(`if(rr<.0049&&rr>.0000001){
  total+=1.;alignment+=q.vel.xyz;cohesion+=q.pos.xyz;
  if(rr<.0009){separation-=d/(rr+.00008);}
 }`)}
 var a=vec3f(0);if(total>0.){
  a+=separation*.012*p.controls.x;
  a+=(safe(alignment/total)*.3-me.vel.xyz)*p.controls.y;
  a+=(cohesion/total-me.pos.xyz)*3.*p.controls.z;
 }
 let obstacle=vec3f(.22,.03,0.);let away=me.pos.xyz-obstacle;let od=length(away);
 if(od<p.controls.w+.09){a+=safe(away)*(p.controls.w+.09-od)*17.;}
 if(p.pointer.w>.5){let away2=me.pos.xyz-vec3f(p.pointer.xy,0);let dd=length(away2);
  if(dd<.22){a+=safe(away2)*(.22-dd)*select(1.,12.,p.pointer.z>.5);}}
 a-=me.pos.xyz*max(0.,length(me.pos.xy)-.84)*2.;
 var v=limit(me.vel.xyz+a*p.dt,.48);if(length(v)<.11){v=safe(v+vec3f(.00001,0,0))*.11;}
 me.pos=vec4f(me.pos.xyz+v*p.dt,me.pos.w);me.vel=vec4f(v,1.);me.aux=vec4f(total/96.,me.aux.y,me.aux.z+p.dt,1.);
 return bounce(me);
 }`, color:speciesColor,
};

const artificialLife = {
 id:'artificial-life',title:'Artificial life · a finite garden',category:'Life',dimension:2,fieldStyle:'nutrients',
 description:'Synthetic organisms eat a replenishing resource field. Faster traits eat and move faster but pay a higher energy cost. Successful parents seed vacant slots with bounded mutations; starvation removes less successful lineages.',
 note:'A fictional fixed-capacity evolutionary model. Births copy a living parent into a vacant GPU slot; the capacity is the selected count, not a promise of unlimited growth.',
 controls:[control('Resource renewal',.05,3,.05,1),control('Metabolism',.05,1.5,.025,.32),control('Mutation amplitude',0,.35,.005,.06),control('Birth threshold',.7,2.5,.05,1.3),control('Lifespan (seconds)',8,90,1,38)],
 init(i,n,r){const a=base(r,i%6,i%3!==0);a[9]=.3+r()*.7;a[10]=r()*10;return a;},
 fieldInit(x,y){return [1,0,0,0];},
 deposit:`fn contribution(me:Particle)->vec4f{return vec4f(select(0.,.35+me.aux.y*.4,me.aux.w>.5),0,0,0);}`,
 field:`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{
  let lap=oldField(xy+vec2i(1,0)).x+oldField(xy-vec2i(1,0)).x+oldField(xy+vec2i(0,1)).x+oldField(xy-vec2i(0,1)).x-4.*f.x;
  let uv=vec2f(xy)/128.;let light=.35+.65*pow(sin(uv.x*9.)*sin(uv.y*8.),2.);
  return vec4f(clamp(f.x+lap*.1+p.dt*(p.controls.x*light*(1.-f.x)-depositAt(k).x*.055),0.,1.5),0,0,0);
 }`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(vec3f(.01,.018,.035)+vec3f(.015,.08,.035)*clamp(f.x,0.,1.),1.);}`,
 metrics:{state:'Active fraction',trait:'Inherited foraging trait',energy:'Mean energy'},
 particle:`fn update(i:u32,me0:Particle)->Particle{
  var me=me0;
  if(me.vel.w<=0.){
   me.aux=vec4f(0,me.aux.y,0,0);
   for(var t:u32=0u;t<4u;t=t+1u){let j=hash(i*17u+p.frame*13u+t*197u)%p.count;let parent=src[j];
    if(parent.vel.w>p.controls.w&&rand(i+t*71u)<p.dt*.6){
     let mutation=(rand(i+132u)-.5)*p.controls.z*2.;
     me.pos=vec4f(clamp(parent.pos.xyz+vec3f((rand(i+32u)-.5)*.025,(rand(i+93u)-.5)*.025,0),vec3f(-.96),vec3f(.96)),parent.pos.w);
     me.vel=vec4f(parent.vel.xyz,.65);me.aux=vec4f(1,clamp(parent.aux.y+mutation,.1,1.5),0,1);break;
    }
   }return me;
  }
  let f=sampleField(me.pos.xy).x;let h=.02;
  let gradient=vec3f(sampleField(me.pos.xy+vec2f(h,0)).x-sampleField(me.pos.xy-vec2f(h,0)).x,sampleField(me.pos.xy+vec2f(0,h)).x-sampleField(me.pos.xy-vec2f(0,h)).x,0);
  let noise=vec3f(rand(i*3u)-.5,rand(i*3u+1u)-.5,0);
  let v=limit(me.vel.xyz*.97+(gradient*4.+noise*.09+pointerForce(me.pos.xyz,.07))*p.dt,.055+me.aux.y*.16);
  var energy=me.vel.w+p.dt*(f*(.35+me.aux.y*.8)-p.controls.y*(.5+me.aux.y*1.7));
  if(energy>p.controls.w){energy-=p.dt*.16;}
  let age=me.aux.z+p.dt;energy=select(energy,0.,age>p.extra.x||energy<.02);
  me.pos=vec4f(me.pos.xyz+v*p.dt,me.pos.w);me.vel=vec4f(v,clamp(energy,0.,3.));me.aux=vec4f(select(0.,1.,energy>0.),me.aux.y,age,select(0.,1.,energy>0.));
  return bounce(me);
 }`,color:speciesColor,
};

const neural = {
 id:'neural-particle-brain',title:'Neural particles · waves of activation',category:'Networks',dimension:2,
 description:'A toy neural network of leaky spiking nodes. Local excitatory links relay pulses, inhibitory nodes suppress them, and activity changes link gain through a bounded plasticity rule. Click to stimulate a region.',
 note:'Toy neural network, not a human brain scan or a model of human cognition. Links are local spatial contacts; a periodic pacemaker sustains activity.',
 controls:[control('Excitatory coupling',0,8,.05,3.4),control('Inhibitory gain',0,6,.05,1.6),control('Firing threshold',.2,2,.025,.8),control('Plasticity rate',0,2,.025,.3)],
 init(i,n,r){const a=base(r,i%5===0?1:0);a[4]=a[5]=0;a[7]=i%97===0?1:0;a[8]=r()*.5;a[9]=.6+r()*.4;a[10]=0;return a;},
 deposit:`fn contribution(me:Particle)->vec4f{return vec4f(max(0.,me.vel.w)*2.,0,0,0);}`,
 metrics:{state:'Membrane potential',trait:'Synaptic gain',energy:'Spike activity'},
 particle:`fn update(i:u32,me0:Particle)->Particle{
 var me=me0;var excitation=0.;var inhibition=0.;var total=0.;
 ${neighbors(`if(rr<.0036){let strength=exp(-rr*550.);total+=1.;
  if(q.pos.w<.5){excitation+=q.vel.w*strength*q.aux.y;}else{inhibition+=q.vel.w*strength;}
 }`)}
 let refractory=max(0.,me.aux.z-p.dt);var membrane=me.aux.x*exp(-p.dt*2.5);
 let signal=(excitation*p.controls.x-inhibition*p.controls.y)/max(1.,sqrt(total));
 membrane+=signal*p.dt*9.;
 let pacemaker=exp(-dot(me.pos.xy-vec2f(-.6,.0),me.pos.xy-vec2f(-.6,.0))*500.);
 membrane+=pacemaker*p.dt*(2.+2.*sin(p.time*4.));
 if(p.pointer.z>.5){membrane+=exp(-dot(me.pos.xy-p.pointer.xy,me.pos.xy-p.pointer.xy)*80.)*p.dt*20.;}
 if(rand(i+17u)<p.dt*.002){membrane+=p.controls.z;}
 var spike=max(0.,me.vel.w-p.dt*9.);var nextRefractory=refractory;
 if(membrane>p.controls.z&&refractory<=0.){spike=1.;membrane=0.;nextRefractory=.14;}
 let plasticTarget=select(-.01,.08,spike>.1&&excitation>.1);
 let weight=clamp(me.aux.y+p.dt*p.controls.w*(plasticTarget-.035*me.aux.y),.15,2.);
 me.vel=vec4f(0,0,0,spike);me.aux=vec4f(clamp(membrane,-1.,2.),weight,nextRefractory,1.);return me;
 }`,
 color:`fn color(me:Particle)->vec4f{let glow=clamp(me.vel.w,0.,1.);let c=mix(vec3f(.1,.24,.5),vec3f(.5,1.,1.),glow);return vec4f(mix(c,vec3f(1.,.3,.55),me.pos.w*.6),.45+glow*.55);}`,
};

const predatorPrey = {
 id:'predator-prey',title:'Predator & prey · pursuit cycles',category:'Life',dimension:2,fieldStyle:'nutrients',
 description:'Prey graze, reproduce and flee nearby predators. Hunters pursue prey, gain energy on capture and starve without food. Local pursuit and escape create moving refuges and cyclic population pressure.',
 note:'A fictional spatial ecosystem with bounded slot reproduction. The predator fraction allocates capacity; live populations depend on feeding and mortality.',
 controls:[control('Predator capacity',.03,.45,.01,.16),control('Prey forage',.1,2,.05,.8),control('Hunting speed',.08,.7,.01,.28),control('Hunter metabolism',.02,.8,.01,.19),control('Reproduction',0,3,.05,.9)],
 init(i,n,r,c){const predator=i/n<c[0];const a=base(r,predator?1:0,i%5!==0);a[7]=a[11]?1:0;return a;},
 fieldInit(){return [1,0,0,0];},
 deposit:`fn contribution(me:Particle)->vec4f{return vec4f(select(0.,.4,me.pos.w<.5&&me.aux.w>.5),0,0,0);}`,
 field:`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{let lap=oldField(xy+vec2i(1,0)).x+oldField(xy-vec2i(1,0)).x+oldField(xy+vec2i(0,1)).x+oldField(xy-vec2i(0,1)).x-4.*f.x;return vec4f(clamp(f.x+lap*.09+p.dt*(.24*(1.-f.x)-depositAt(k).x*.04),0.,1.),0,0,0);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(vec3f(.01,.018,.035)+vec3f(.015,.07,.025)*f.x,1.);}`,
 metrics:{state:'Survival',energy:'Feeding energy'},
 particle:`fn update(i:u32,me0:Particle)->Particle{
 var me=me0;let hunter=f32(i)/f32(p.count)<p.controls.x;me.pos=vec4f(me.pos.xyz,select(0.,1.,hunter));
 if(me.vel.w<=0.){
  me.aux=vec4f(0,me.aux.y,0,0);
  for(var t:u32=0u;t<4u;t=t+1u){let parent=src[hash(i+p.frame*11u+t*509u)%p.count];
   if(parent.vel.w>1.2&&abs(parent.pos.w-me.pos.w)<.1&&rand(i+t*17u)<p.dt*p.extra.x*.35){
    me.pos=vec4f(clamp(parent.pos.xyz+vec3f(rand(i+1u)-.5,rand(i+2u)-.5,0)*.03,vec3f(-.95),vec3f(.95)),me.pos.w);
    me.vel=vec4f(parent.vel.xyz,.65);me.aux=vec4f(1,me.aux.y,0,1);break;
   }
  }return me;
 }
 var flee=vec3f(0);var pursue=vec3f(0);var separation=vec3f(0);var closest=10.;var captured=false;var eaten=false;
 ${neighbors(`if(q.vel.w<=0.){continue;}
  if(rr<.0004&&rr>.0000001){separation-=d/(rr+.0001);}
  if(hunter&&q.pos.w<.5&&rr<closest){closest=rr;pursue=d;}
  if(!hunter&&q.pos.w>.5){flee-=d/(rr+.0003);if(rr<.000144){eaten=true;}}
  if(hunter&&q.pos.w<.5&&rr<.000225){captured=true;}
 `)}
 var a=separation*.009+pointerForce(me.pos.xyz,.15);
 if(hunter){a+=safe(pursue)*.8;}else{a+=flee*.025;}
 a+=vec3f(rand(i*7u)-.5,rand(i*7u+1u)-.5,0)*.16;
 let speed=select(.18,p.controls.z,hunter);let v=limit(me.vel.xyz*.98+a*p.dt,speed);
 var e=me.vel.w;
 if(hunter){e+=p.dt*(select(0.,3.,captured)-p.controls.w);}else{e+=p.dt*(sampleField(me.pos.xy).x*p.controls.y-.25);}
 if(e>1.2){e-=p.dt*p.extra.x*.12;}if(eaten||e<=.01){e=0.;}
 me.pos=vec4f(me.pos.xyz+v*p.dt,me.pos.w);me.vel=vec4f(v,clamp(e,0.,2.5));me.aux=vec4f(select(0.,1.,e>0.),me.aux.y,me.aux.z+p.dt,select(0.,1.,e>0.));return bounce(me);
 }`,
 color:`fn color(me:Particle)->vec4f{return vec4f(mix(vec3f(.2,.95,.7),vec3f(1.,.38,.15),me.pos.w),select(0.,.9,me.aux.w>.5));}`,
};

const construction = {
 id:'nanomachine-construction',title:'Nanomachines · assemble & repair',category:'Coordination',dimension:3,
 description:'A swarm allocates surface tasks by particle ID, senses nearby workers, and docks into a target. Change the shape to reassign tasks. Hold the pointer to damage the structure; displaced workers repair their original slots.',
 note:'A decentralized assignment and spring-docking approximation, not molecular manufacturing. The progress chart measures workers within the docking tolerance. Shape 0 sphere, 1 cube, 2 helix, 3 bridge.',
 controls:[control('Target shape (0–3)',0,3,1,0),control('Assembly force',.1,8,.1,3),control('Collision avoidance',0,3,.05,.6),control('Repair delay (seconds)',0,5,.1,.7),control('Damage radius',.04,.5,.01,.2)],
 init(i,n,r){const a=base(r,i%4);a[2]=r()*1.4-.7;a[4]=a[5]=0;a[9]=i/n;return a;},
 metrics:{state:'Docked fraction',age:'Repair cooldown'},
 particle:`fn assignedTarget(i:u32)->vec3f{
 let u=(f32(i)+.5)/f32(p.count);let a=f32(i)*2.39996323;let z=1.-2.*u;let r=sqrt(max(0.,1.-z*z));let shape=u32(round(p.controls.x));
 if(shape==1u){let face=i%6u;let side=max(2u,u32(sqrt(f32(p.count)/6.)));let q=i/6u;let uv=vec2f(f32(q%side),f32((q/side)%side))/f32(side-1u)*1.25-.625;
  if(face<2u){return vec3f(select(-.625,.625,face==1u),uv);}
  if(face<4u){return vec3f(uv.x,select(-.625,.625,face==3u),uv.y);}
  return vec3f(uv,select(-.625,.625,face==5u));}
 if(shape==2u){let phase=u*6.283185*4.;return vec3f(cos(phase)*.4,(u-.5)*1.6,sin(phase)*.4);}
 if(shape==3u){let x=u*1.6-.8;let lane=f32(i%5u)/4.-.5;return vec3f(x,.35*cos(x*2.)-.25,lane*.55);}
 return vec3f(r*cos(a),z,r*sin(a))*.67;
 }
 fn update(i:u32,me0:Particle)->Particle{
 var me=me0;let taskPoint=assignedTarget(i);var cooldown=max(0.,me.aux.z-p.dt);var v=me.vel.xyz;var pos=me.pos.xyz;
 if(p.pointer.z>.5&&length(pos.xy-p.pointer.xy)<p.extra.x){
  v+=safe(pos-vec3f(p.pointer.xy,0)+vec3f(.01,.01,.2))*p.dt*5.;cooldown=p.controls.w;
 }
 var avoidance=vec3f(0);
 ${neighbors(`if(rr<.000225&&rr>.0000001){avoidance-=d/(rr+.00006);}`)}
 if(cooldown<=0.){v+=(taskPoint-pos)*p.controls.y*p.dt;}
 v+=avoidance*.005*p.controls.z*p.dt;v*=exp(-p.dt*3.);v=limit(v,.7);pos+=v*p.dt;
 let docked=length(taskPoint-pos)<.025&&length(v)<.12&&cooldown<=0.;
 if(docked){pos=mix(pos,taskPoint,p.dt*6.);}
 me.pos=vec4f(pos,me.pos.w);me.vel=vec4f(v,1.);me.aux=vec4f(select(0.,1.,docked),me.aux.y,cooldown,1.);return bounce(me);
 }`,
 color:`fn color(me:Particle)->vec4f{return vec4f(mix(vec3f(.9,.3,.12),vec3f(.2,1.,.8),me.aux.x),.9);}`,
};

const consensus = {
 radius:'fn size(me:Particle)->f32{return 3.;}',
 id:'social-consensus',title:'Social consensus · six synthetic communities',category:'Networks',dimension:2,blend:'alpha',
 description:'Synthetic agents reconsider opinions only within a confidence bound. Stubborn agents retain their initial position; bridge contacts connect communities. The model can converge, polarize or retain several opinion clusters.',
 note:'A toy opinion model, not real-world forecasting. Community links and bridge contacts are synthetic; color encodes opinion from blue (−1) to amber (+1). Alpha compositing preserves these colors when dense communities overlap.',
 controls:[control('Confidence bound',.02,2,.02,.45),control('Influence rate',0,5,.05,1),control('Stubborn fraction',0,.8,.01,.08),control('Bridge contacts',0,2,.025,.25)],
 init(i,n,r){const community=i%6,a=community*Math.PI/3;const d=r()*.22,t=r()*Math.PI*2;const s=base(r,community);s[0]=Math.cos(a)*.57+Math.cos(t)*d;s[1]=Math.sin(a)*.57+Math.sin(t)*d;s[4]=s[5]=0;s[8]=(community/5*2-1)*.8+(r()-.5)*.12;s[10]=s[8];return s;},
 metrics:{state:'Mean opinion (−1…1)',trait:'Stubbornness seed'},
 particle:`fn update(i:u32,me0:Particle)->Particle{
 var me=me0;var change=0.;var contacts=0.;
 ${neighbors(`let delta=q.aux.x-me.aux.x;if(abs(delta)<p.controls.x){change+=delta;contacts+=1.;}`)}
 for(var t:u32=0u;t<6u;t=t+1u){let q=src[hash(i*37u+t*431u)%p.count];let delta=q.aux.x-me.aux.x;
  if(abs(delta)<p.controls.x){change+=delta*p.controls.w;contacts+=p.controls.w;}}
 var opinion=me.aux.x;if(me.aux.y>=p.controls.z){opinion+=change/max(1.,contacts)*p.controls.y*p.dt;}else{opinion=me.aux.z;}
 opinion=clamp(opinion,-1.,1.);let phase=me.pos.w*1.04719755;let center=vec3f(cos(phase)*.57,sin(phase)*.57,0);
 var v=me.vel.xyz+(center-me.pos.xyz)*p.dt*.12+pointerForce(me.pos.xyz,.08)*p.dt;v*=exp(-p.dt*2.);
 me.pos=vec4f(me.pos.xyz+v*p.dt,me.pos.w);me.vel=vec4f(v,1.);me.aux=vec4f(opinion,me.aux.y,me.aux.z,1.);return bounce(me);
 }`,
 color:`fn color(me:Particle)->vec4f{let c=mix(vec3f(.12,.58,1.),vec3f(1.,.57,.12),(me.aux.x+1.)*.5);return vec4f(c,1.);}`,
};

const evacuation = {
 id:'crowd-evacuation',title:'Crowd evacuation · two narrow exits',category:'Coordination',dimension:2,fieldStyle:'obstacle',
 description:'Agents seek two exits while avoiding collisions. A dividing wall funnels them through narrow doors; congestion and lanes emerge from local avoidance. Exit count and time-to-exit are measured from the GPU state.',
 note:'A toy social-force crowd, not a building safety assessment. Exit width changes both the wall openings and goal capture radius. Click to introduce a repulsive obstacle.',
 controls:[control('Desired speed',.06,.7,.01,.28),control('Personal space',0,5,.05,1.5),control('Door half-width',.035,.28,.005,.085),control('Goal response',.2,8,.1,3)],
 init(i,n,r){const a=base(r,i%2);a[0]=r()*1.1-.85;a[1]=r()*1.75-.875;a[4]=a[5]=0;a[7]=1;return a;},
 metrics:{state:'Exited fraction',age:'Exit time (seconds)',energy:'Remaining crowd'},
 field:`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{
  let world=(vec2f(xy)+.5)/64.-1.;let opening=abs(abs(world.y)-.43)<p.controls.z;
  let wall=abs(world.x-.43)<.012&&!opening;let rim=world.x>.967&&!opening;
  let exits=world.x>.94&&opening;
  return vec4f(f.x*.96+depositAt(k).x*.008,select(0.,1.,exits),select(0.,1.,wall||rim),0);
 }`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(mix(vec3f(.009,.018,.038)+vec3f(.025,.045,.08)*clamp(f.x,0.,1.)+vec3f(.04,.3,.18)*f.y,vec3f(.32,.4,.49),f.z),1.);}`,

 particle:`fn update(i:u32,me0:Particle)->Particle{
 var me=me0;if(me.aux.x>.5){return me;}
 let lane=select(-.43,.43,(i&1u)==1u);let goal=vec3f(1.,lane,0);var avoid=vec3f(0);
 ${neighbors(`if(q.aux.x>.5){continue;}if(rr<.0016&&rr>.0000001){avoid-=d/(rr+.00015);}`)}
 let desired=safe(goal-me.pos.xyz)*p.controls.x;
 var a=(desired-me.vel.xyz)*p.controls.w+avoid*.02*p.controls.y;
 if(p.pointer.z>.5){a+=pointerForce(me.pos.xyz,3.);}
 let gap=abs(me.pos.y-lane)<p.controls.z;let wallDist=.43-me.pos.x;
 if(!gap&&wallDist>-.02&&wallDist<.12){a.x-=max(0.,.12-wallDist)*28.;a.y+=(lane-me.pos.y)*4.;}
 var v=limit(me.vel.xyz+a*p.dt,p.controls.x*1.25);var pos=me.pos.xyz+v*p.dt;
 if(me.pos.x<.43&&pos.x>=.43&&!gap){pos.x=.429;v.x=min(0.,v.x);}
 if(pos.x>.955&&abs(pos.y-lane)<p.controls.z){me.pos=vec4f(.975,lane,0,me.pos.w);me.vel=vec4f(0);me.aux=vec4f(1,me.aux.y,p.time,0);return me;}
 me.pos=vec4f(pos,me.pos.w);me.vel=vec4f(v,1);me.aux=vec4f(0,me.aux.y,0,1);return bounce(me);
 }`,
 color:`fn color(me:Particle)->vec4f{return vec4f(mix(vec3f(.2,.9,1.),vec3f(1.,.7,.25),me.pos.w),select(.0,.9,me.aux.x<.5));}`,
};

const foodWeb = {
 id:'ecosystem-food-web',title:'Food web · matter returns to the soil',category:'Life',dimension:2,fieldStyle:'nutrients',
 description:'Plants take up nutrients, grazers eat plants, predators eat grazers, and decomposers recycle dead matter. Energy budgets govern reproduction and mortality; the nutrient field connects all four synthetic trophic groups.',
 note:'A fictional four-level ecosystem. Fixed vacant slots are colonized by a living parent; the nutrient and detritus fields approximate recycling.',
 controls:[control('Primary productivity',.1,2.5,.05,1),control('Grazer feeding',.1,4,.05,1.4),control('Predator feeding',.1,5,.05,2),control('Mortality cost',.01,.8,.01,.18),control('Reproduction rate',0,2,.05,.8)],
 init(i,n,r){const group=i%10<5?0:i%10<8?1:i%10===8?2:3;const a=base(r,group,i%4!==0);a[7]=a[11]?.8+r()*.7:0;a[4]*=.3;a[5]*=.3;return a;},
 fieldInit(){return [1,0,0,0];},
 deposit:`fn contribution(me:Particle)->vec4f{let alive=me.aux.w>.5;return vec4f(select(0.,.15,alive&&me.pos.w<.5),select(.03,0.,alive),0,0);}`,
 field:`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{
 let lap=oldField(xy+vec2i(1,0))+oldField(xy-vec2i(1,0))+oldField(xy+vec2i(0,1))+oldField(xy-vec2i(0,1))-4.*f;
 let d=depositAt(k);let rot=min(f.y,p.dt*.12);return vec4f(clamp(f.x+lap.x*.07+p.dt*(.15*(1.-f.x)-d.x*.09)+rot,0.,2.),clamp(f.y+lap.y*.08+p.dt*d.y-rot,0.,3.),0,0);
 }`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(vec3f(.01,.018,.035)+vec3f(.015,.065,.025)*clamp(f.x,0.,1.)+vec3f(.045,.02,.05)*clamp(f.y,0.,1.),1.);}`,
 metrics:{state:'Active fraction',energy:'Trophic energy'},
 particle:`fn update(i:u32,me0:Particle)->Particle{
 var me=me0;let species=u32(round(me.pos.w));
 if(me.vel.w<=0.){
  me.aux=vec4f(0,me.aux.y,me.aux.z+p.dt,0);
  for(var t:u32=0u;t<4u;t=t+1u){let q=src[hash(i+p.frame*19u+t*307u)%p.count];
   if(q.vel.w>1.3&&abs(q.pos.w-me.pos.w)<.1&&rand(i+t*31u)<p.dt*p.extra.x*.3){
    me.pos=vec4f(clamp(q.pos.xyz+vec3f(rand(i+11u)-.5,rand(i+12u)-.5,0)*.04,vec3f(-.95),vec3f(.95)),me.pos.w);me.vel=vec4f(q.vel.xyz,.65);me.aux=vec4f(1,me.aux.y,0,1);break;}}
  return me;
 }
 var foodDirection=vec3f(0);var flee=vec3f(0);var nearest=10.;var food=0.;var killed=false;
 ${neighbors(`let qs=u32(round(q.pos.w));
  if(q.vel.w>0.){
   if((species==0u&&qs==1u)||(species==1u&&qs==2u)){flee-=d/(rr+.0003);if(rr<.00012){killed=true;}}
   if((species==1u&&qs==0u)||(species==2u&&qs==1u)){if(rr<nearest){foodDirection=d;nearest=rr;}if(rr<.000225){food+=1.;}}
  }else if(species==3u&&rr<.0025){if(rr<nearest){foodDirection=d;nearest=rr;}if(rr<.0004){food+=.5;}}
 `)}
 let f=sampleField(me.pos.xy);var gain=0.;if(species==0u){gain=f.x*p.controls.x*.6;}else if(species==1u){gain=min(food,3.)*p.controls.y;}else if(species==2u){gain=min(food,2.)*p.controls.z;}else{gain=(min(food,2.)+f.y)*.6;}
 let metabolism=p.controls.w*select(1.,1.6,species==2u);var e=me.vel.w+p.dt*(gain-metabolism);
 if(e>1.3){e-=p.dt*p.extra.x*.15;}if(killed||e<.01||me.aux.z>70.){e=0.;}
 var v=vec3f(0);if(species!=0u){let a=safe(foodDirection)*.35+flee*.013+vec3f(rand(i*3u)-.5,rand(i*3u+1u)-.5,0)*.08+pointerForce(me.pos.xyz,.1);v=limit(me.vel.xyz*.98+a*p.dt,select(.13,.23,species==2u));}
 me.pos=vec4f(me.pos.xyz+v*p.dt,me.pos.w);me.vel=vec4f(v,clamp(e,0.,3.));me.aux=vec4f(select(0.,1.,e>0.),me.aux.y,me.aux.z+p.dt,select(0.,1.,e>0.));return bounce(me);
 }`,
 color:`fn color(me:Particle)->vec4f{var c=vec3f(.2,.9,.3);if(me.pos.w>.5){c=vec3f(.1,.7,1.);}if(me.pos.w>1.5){c=vec3f(1.,.3,.1);}if(me.pos.w>2.5){c=vec3f(.85,.5,1.);}return vec4f(c,select(.0,.9,me.aux.w>.5));}`,
};

const robotics = {
 id:'swarm-robotics',title:'Swarm robotics · inspect together',category:'Coordination',dimension:2,fieldStyle:'coverage',
 description:'Robots choose the least inspected nearby sector, navigate using local sensing, avoid one another, and mark visited ground. Coverage fades slowly so the swarm must revisit it. No central robot assigns the goals.',
 note:'A decentralized coverage controller. The coverage field records inspection history; the progress chart measures each robot’s local sector coverage. The central disk and held pointer are obstacles.',
 controls:[control('Robot speed',.03,.45,.01,.17),control('Avoidance',0,4,.05,1),control('Inspection radius',.01,.15,.005,.04),control('Revisit decay',0,.2,.005,.025),control('Central obstacle',.03,.35,.01,.17)],
 init(i,n,r){const a=base(r,i%4);a[8]=0;a[9]=r()*Math.PI*2;return a;},
 fieldInit(){return [0,0,0,0];},
 deposit:`fn contribution(me:Particle)->vec4f{return vec4f(.75,0,0,0);}`,
 field:`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{
 let lap=oldField(xy+vec2i(1,0)).x+oldField(xy-vec2i(1,0)).x+oldField(xy+vec2i(0,1)).x+oldField(xy-vec2i(0,1)).x-4.*f.x;
 let world=(vec2f(xy)+.5)/64.-1.;let obstacle=length(world)<p.extra.x;return vec4f(clamp(f.x+lap*clamp(p.controls.z*3.,.03,.3)+depositAt(k).x*p.dt*2.-p.dt*p.controls.w,0.,1.),0,select(0.,1.,obstacle),0);
 }`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(mix(mix(vec3f(.01,.025,.05),vec3f(.05,.18,.11),f.x),vec3f(.21,.14,.07),f.z),1.);}`,
 metrics:{state:'Local inspection coverage',trait:'Goal direction'},
 particle:`fn update(i:u32,me0:Particle)->Particle{
 var me=me0;var angle=me.aux.y;var best=2.;var bestDirection=vec3f(cos(angle),sin(angle),0);
 for(var s:u32=0u;s<8u;s=s+1u){let a=f32(s)*.78539816+f32(i%7u)*.17;let dir=vec3f(cos(a),sin(a),0);let probe=me.pos.xyz+dir*.12;
  let wall=max(abs(probe.x),abs(probe.y));let obstacle=select(0.,4.,length(probe.xy)<p.extra.x+.04);let score=sampleField(probe.xy).x+obstacle+max(0.,wall-.87)*10.;
  if(score<best){best=score;bestDirection=dir;angle=a;}}
 var avoid=vec3f(0);
 ${neighbors(`if(rr<.0009&&rr>.0000001){avoid-=d/(rr+.0001);}`)}
 var a=(bestDirection*p.controls.x-me.vel.xyz)*3.+avoid*.012*p.controls.y;
 let radial=length(me.pos.xy);if(radial<p.extra.x+.07){a+=safe(me.pos.xyz)*(p.extra.x+.07-radial)*15.;}
 if(p.pointer.z>.5){a+=pointerForce(me.pos.xyz,2.);}
 let v=limit(me.vel.xyz+a*p.dt,p.controls.x);me.pos=vec4f(me.pos.xyz+v*p.dt,me.pos.w);me.vel=vec4f(v,1.);me.aux=vec4f(sampleField(me.pos.xy).x,angle,me.aux.z+p.dt,1.);return bounce(me);
 }`,
 color:`fn color(me:Particle)->vec4f{return vec4f(mix(vec3f(.1,.5,1.),vec3f(.7,1.,.3),me.aux.x),.9);}`,
};

const immune = {
 id:'immune-system-agents',title:'Immune agents · a fictional defense',category:'Life',dimension:2,fieldStyle:'alarm',
 description:'Fictional pathogens infect nearby host agents. Patrol agents follow an alarm field, recognize invaders, and clear them. Repeated activation leaves a bounded memory-like trait that speeds recognition on later encounters.',
 note:'Entirely fictional and educational. No clinical claims, disease parameters, treatment advice, or human biological calibration. Cyan patrols, amber memory patrols, magenta invaders, green hosts; red hosts are infected.',
 controls:[control('Contact transmission',0,4,.05,.8),control('Pathogen replication',0,4,.05,.9),control('Recognition',.05,4,.05,1),control('Clearance strength',.05,5,.05,1.4),control('Memory acquisition',0,2,.025,.4)],
 init(i,n,r){const s=i%10<3?0:i%10<5?1:2;const a=base(r,s,s!==0||i%7===0);a[7]=a[11]?1:0;a[8]=s===2&&i%71===0?.7:0;a[9]=0;a[4]*=.5;a[5]*=.5;return a;},
 fieldInit(){return [0,0,0,0];},
 deposit:`fn contribution(me:Particle)->vec4f{let signal=select(0.,.6,me.pos.w<.5&&me.aux.w>.5)+select(0.,me.aux.x,me.pos.w>1.5);return vec4f(signal,select(0.,me.aux.x*.2,me.pos.w>.5&&me.pos.w<1.5),0,0);}`,
 field:`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{let lap=oldField(xy+vec2i(1,0))+oldField(xy-vec2i(1,0))+oldField(xy+vec2i(0,1))+oldField(xy-vec2i(0,1))-4.*f;let next=f+lap*.2+p.dt*(depositAt(k)*.18-f*.5);return clamp(next,vec4f(0),vec4f(2));}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(vec3f(.01,.018,.035)+vec3f(.16,.015,.035)*clamp(f.x,0.,1.)+vec3f(.015,.08,.1)*clamp(f.y,0.,1.),1.);}`,
 metrics:{state:'Activation / infection',trait:'Memory-like response',energy:'Active agents'},
 particle:`fn update(i:u32,me0:Particle)->Particle{
 var me=me0;let pathogen=me.pos.w<.5;let patrol=me.pos.w>.5&&me.pos.w<1.5;
 if(pathogen&&me.vel.w<=0.){
  me.aux=vec4f(0,0,0,0);
  for(var t:u32=0u;t<4u;t=t+1u){let q=src[hash(i+p.frame*17u+t*97u)%p.count];
   if(q.pos.w>1.5&&q.aux.x>.35&&rand(i+t*23u)<p.dt*p.controls.y*.2){me.pos=vec4f(clamp(q.pos.xyz+vec3f(rand(i+2u)-.5,rand(i+3u)-.5,0)*.03,vec3f(-.95),vec3f(.95)),0);me.vel=vec4f(0,0,0,1);me.aux=vec4f(0,0,0,1);break;}}
  return me;
 }
 var exposure=0.;var defenders=0.;var closeInvader=vec3f(0);var nearest=1.;var closeHost=vec3f(0);var hostDistance=1.;
 ${neighbors(`if(q.pos.w<.5&&q.vel.w>0.){if(rr<.0016){exposure+=1.;}if(rr<nearest){nearest=rr;closeInvader=d;}}
  if(q.pos.w>.5&&q.pos.w<1.5&&rr<.001225){defenders+=q.aux.x*(.5+q.aux.y);}
  if(q.pos.w>1.5&&rr<hostDistance){hostDistance=rr;closeHost=d;}
 `)}
 var state=me.aux.x;var memory=me.aux.y;var energy=me.vel.w;var a=vec3f(0);
 if(pathogen){energy-=p.dt*(.035+defenders*p.controls.w*.65);a=safe(closeHost)*.3;state=1.;}
 else if(patrol){
  state=clamp(state+p.dt*(exposure*p.controls.z*(1.+memory)-.5),0.,1.);
  memory=clamp(memory+p.dt*(state*p.extra.x*.12-memory*.008),0.,1.);
  let h=.025;let gradient=vec3f(sampleField(me.pos.xy+vec2f(h,0)).x-sampleField(me.pos.xy-vec2f(h,0)).x,sampleField(me.pos.xy+vec2f(0,h)).x-sampleField(me.pos.xy-vec2f(0,h)).x,0);
  a=gradient*3.+safe(closeInvader)*state*.7;
 }else{state=clamp(state+p.dt*(exposure*p.controls.x*.12-defenders*p.controls.w*.2-.018),0.,1.);a=vec3f(0);}
 a+=vec3f(rand(i*3u)-.5,rand(i*3u+1u)-.5,0)*select(.14,.025,me.pos.w>1.5);a+=pointerForce(me.pos.xyz,.12);
 let v=limit(me.vel.xyz*.985+a*p.dt,select(.09,.23,patrol));energy=max(0.,energy);me.pos=vec4f(me.pos.xyz+v*p.dt,me.pos.w);me.vel=vec4f(v,energy);me.aux=vec4f(state,memory,me.aux.z+p.dt,select(0.,1.,energy>0.));return bounce(me);
 }`,
 color:`fn color(me:Particle)->vec4f{var c=vec3f(.9,.15,.65);if(me.pos.w>.5&&me.pos.w<1.5){c=mix(vec3f(.1,.8,1.),vec3f(1.,.8,.15),me.aux.y);}if(me.pos.w>1.5){c=mix(vec3f(.2,.75,.4),vec3f(1.,.2,.12),me.aux.x);}return vec4f(c,select(0.,.9,me.aux.w>.5));}`,
};

export const modes = [boids,artificialLife,neural,predatorPrey,construction,consensus,evacuation,foodWeb,robotics,immune];
