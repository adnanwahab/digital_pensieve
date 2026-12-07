// Eight distinct field / network models. Simulation state is updated only in WGSL.
const control=(label,min,max,step,value)=>({label,min,max,step,value});
const randomParticle=(i,n,r)=>{const a=r()*Math.PI*2,s=Math.sqrt(r())*.88;return [Math.cos(a)*s,Math.sin(a)*s,0,i%4,Math.cos(a)*.07,Math.sin(a)*.07,0,1,0,r(),0,1];};
const lattice=(i,n,r)=>{const side=Math.ceil(Math.sqrt(n));return [((i%side)+.5)/side*1.96-.98,(Math.floor(i/side)+.5)/side*1.96-.98,0,0,0,0,0,1,0,r(),0,1];};
const trails=`fn fieldColor(f:vec4f)->vec4f {let v=1.-exp(-f.x*.6);return vec4f(vec3f(.16,.9,.69)*v,.76*v);}`;

const slime={
 id:'slime-mold',title:'Slime Mold',category:'Patterns',dimension:2,fieldStyle:'slime',
 description:'Three forward sensors follow a trail that every agent deposits. Diffusion connects paths; evaporation removes unused branches.',
 note:'A two-dimensional Physarum-inspired transport toy. Trail sensing, deposition, diffusion and evaporation run on the GPU.',
 controls:[control('Sensor reach',.015,.15,.005,.065),control('Sensor angle',.15,1.5,.05,.65),control('Turning speed',.5,14,.5,6),control('Trail diffusion',.01,.24,.01,.18),control('Evaporation',.001,.08,.001,.012),control('Deposit rate',.005,.15,.005,.045),control('Agent speed',.02,.25,.01,.10)],
 init:randomParticle,
 deposit:`fn contribution(me:Particle)->vec4f{return vec4f(1.,0.,0.,0.);}`,
 field:`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{let h=clamp(p.dt*60.,0.,1.);let lap=oldField(xy+vec2i(1,0)).x+oldField(xy+vec2i(-1,0)).x+oldField(xy+vec2i(0,1)).x+oldField(xy+vec2i(0,-1)).x-4.*f.x;return vec4f(clamp(f.x+h*(p.controls.w*lap-p.extra.x*f.x+p.extra.y*depositAt(k).x),0.,30.),0.,0.,0.);}`,
 particle:`fn update(i:u32,me0:Particle)->Particle{var me=me0;let angle=atan2(me.vel.y,me.vel.x);let reach=p.controls.x;let off=p.controls.y;let front=sampleField(me.pos.xy+vec2f(cos(angle),sin(angle))*reach).x;let left=sampleField(me.pos.xy+vec2f(cos(angle+off),sin(angle+off))*reach).x;let right=sampleField(me.pos.xy+vec2f(cos(angle-off),sin(angle-off))*reach).x;var turn=0.;if(front<max(left,right)){turn=select(-1.,1.,left>right);}if(abs(left-right)<.001){turn=(rand(i*31u+7u)-.5)*.8;}let a=angle+turn*p.controls.z*p.dt;let v=vec3f(cos(a),sin(a),0.)*p.extra.z+pointerForce(me.pos.xyz,.25);me.vel=vec4f(limit(v,.4),clamp(front*.15,.1,1.));me.pos=vec4f(wrap(me.pos.xyz+me.vel.xyz*p.dt),me.pos.w);me.aux.z+=p.dt;return me;}`,
 fieldColor:trails,
 color:`fn color(me:Particle)->vec4f{return vec4f(.42,.98,.73,.35+me.vel.w*.45);}`
};

const reaction={
 id:'reaction-diffusion',title:'Reaction–Diffusion',category:'Patterns',dimension:2,fieldStyle:'reaction',
 description:'An autocatalyst consumes a replenished reactant. Two diffusion rates compete with feed and kill rates to form spots, labyrinths and stripes.',
 note:'Gray–Scott two-field stencil on a 128 × 128 GPU lattice. Particle count controls visual samples; chemistry resolution stays 128². Try feed 0.036 / kill 0.062 for spots or 0.025 / 0.055 for stripes.',
 controls:[control('Feed rate',.01,.09,.001,.036),control('Kill rate',.03,.075,.001,.062),control('Reactant diffusion',.05,.24,.005,.16),control('Autocatalyst diffusion',.015,.14,.005,.08),control('Reaction speed',.1,1,.05,.9)],
 init:lattice,
 fieldInit:(x,y,r)=>{const spot=(Math.abs(x-64)<7&&Math.abs(y-64)<7)||(Math.abs(x-34)<4&&Math.abs(y-88)<4)||(Math.abs(x-92)<4&&Math.abs(y-40)<4);return [spot?.48:1,spot?.28+r()*.12:0,0,0];},
 deposit:`fn contribution(me:Particle)->vec4f{return vec4f(0.);}`,
 field:`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{let h=clamp(p.dt*60.*p.extra.x,0.,1.);let lap=oldField(xy+vec2i(1,0)).xy+oldField(xy+vec2i(-1,0)).xy+oldField(xy+vec2i(0,1)).xy+oldField(xy+vec2i(0,-1)).xy-4.*f.xy;let reaction=f.x*f.y*f.y;var chem=f.xy+h*vec2f(p.controls.z*lap.x-reaction+p.controls.x*(1.-f.x),p.controls.w*lap.y+reaction-(p.controls.y+p.controls.x)*f.y);let world=(vec2f(xy)+.5)/128.*2.-1.;if(p.pointer.z>.5&&distance(world,p.pointer.xy)<.065){chem=vec2f(.42,.36);}return vec4f(clamp(chem,vec2f(0.),vec2f(1.)),reaction,0.);}`,
 particle:`fn update(i:u32,me0:Particle)->Particle{var me=me0;let f=sampleField(me.pos.xy);me.vel.w=f.y;me.aux.x=f.x;me.pos.w=select(0.,1.,f.y>.2);return me;}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{let b=smoothstep(.035,.36,f.y);return vec4f(mix(vec3f(.035,.07,.14),vec3f(.98,.36,.69),b),.95);}`,
 color:`fn color(me:Particle)->vec4f{let b=smoothstep(.03,.38,me.vel.w);return vec4f(mix(vec3f(.06,.21,.3),vec3f(1.,.71,.79),b),.10+b*.36);}`
};

const ants={
 id:'ant-colonies',title:'Ant Colonies',category:'Agents',dimension:2,fieldStyle:'ants',
 description:'Foragers leave home scent, collect food and return with food scent. Following successful return trails reinforces shorter usable routes.',
 note:'A two-pheromone foraging model with a regenerating food field. Drag to steer a trail; hold to create an avoidance obstacle. Nest is left; two food patches are right.',
 controls:[control('Food distance',.25,.83,.01,.65),control('Pheromone evaporation',.001,.06,.001,.012),control('Pheromone diffusion',.01,.24,.01,.16),control('Sensor reach',.025,.15,.005,.07),control('Ant speed',.03,.26,.01,.18),control('Trail deposit',.005,.12,.005,.045),control('Home attraction',.1,3,.1,1.5),control('Food renewal',.001,.08,.001,.015)],
 init:(i,n,r)=>{const a=r()*Math.PI*2,s=Math.sqrt(r())*.07;return [-.65+Math.cos(a)*s,Math.sin(a)*s,0,i%2,Math.cos(a)*.18,Math.sin(a)*.18,0,1,0,0,0,1];},
 metrics:{state:'Food-carrying fraction',trait:'Delivered food units per ant'},
 fieldInit:(x,y,r,c)=>{const wx=(x+.5)/128*2-1,wy=(y+.5)/128*2-1;return [0,0,Math.hypot(wx-c[0],Math.abs(wy)-.36)<.085?1:0,0];},
 deposit:`fn contribution(me:Particle)->vec4f{let carrying=me.aux.x>.5;let freshness=exp(-me.aux.z*.12);return vec4f(select(0.,freshness,carrying),select(freshness,0.,carrying),0.,select(0.,.2,carrying&&me.aux.z<.3));}`,
 field:`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{let h=clamp(p.dt*60.,0.,1.);let lap=oldField(xy+vec2i(1,0)).xy+oldField(xy+vec2i(-1,0)).xy+oldField(xy+vec2i(0,1)).xy+oldField(xy+vec2i(0,-1)).xy-4.*f.xy;let d=depositAt(k);let world=(vec2f(xy)+.5)/128.*2.-1.;let food=select(0.,1.,distance(world,vec2f(p.controls.x,.36))<.085||distance(world,vec2f(p.controls.x,-.36))<.085);let pher=clamp(f.xy+h*(p.controls.z*lap-p.controls.y*f.xy+p.extra.y*d.xy),vec2f(0.),vec2f(25.));return vec4f(pher,clamp(f.z+h*(food*p.extra.w*(1.-f.z)-d.w*.2),0.,1.),0.);}`,
 particle:`fn update(i:u32,me0:Particle)->Particle{var me=me0;var carrying=me.aux.x>.5;let field=sampleField(me.pos.xy);if(!carrying&&field.z>.2){carrying=true;me.aux.z=0.;}let nest=vec2f(-.65,0.);if(carrying&&distance(me.pos.xy,nest)<.065){carrying=false;me.aux.z=0.;me.aux.y+=1.;me.vel.w=min(2.,me.vel.w+.04);}let a=atan2(me.vel.y,me.vel.x);let reach=p.controls.w;let l=sampleField(me.pos.xy+vec2f(cos(a+.65),sin(a+.65))*reach);let r=sampleField(me.pos.xy+vec2f(cos(a-.65),sin(a-.65))*reach);let ls=select(l.x,l.y,carrying);let rs=select(r.x,r.y,carrying);let turn=clamp((ls-rs)*4.,-1.,1.)+(rand(i*17u)-.5)*.9;var direction=vec2f(cos(a+turn*.28),sin(a+turn*.28));if(carrying){direction=safe2(direction+safe2(nest-me.pos.xy)*p.extra.z*.3);}else{let foodTarget=vec2f(p.controls.x,select(-.36,.36,i%2u==0u));if(distance(me.pos.xy,foodTarget)<.2){direction=safe2(direction+safe2(foodTarget-me.pos.xy)*.35);}}let v=vec3f(direction*p.extra.x,0.)+pointerForce(me.pos.xyz,.35);me.vel=vec4f(limit(v,.45),select(.65,1.,carrying));me.pos=vec4f(me.pos.xyz+me.vel.xyz*p.dt,select(0.,1.,carrying));me.aux.x=select(0.,1.,carrying);me.aux.z+=p.dt;return bounce(me);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{let food=1.-exp(-f.x*.5);let home=1.-exp(-f.y*.5);return vec4f(vec3f(food*.95+f.z*.1,food*.55+f.z*.95,home*.72+f.z*.13),.85);}`,
 color:`fn color(me:Particle)->vec4f{return vec4f(select(vec3f(.30,.65,1.),vec3f(1.,.73,.22),me.aux.x>.5),.75);}`
};

// A compact generated interaction matrix is exported with every experiment.
export function particleLifeMatrix(c){return Array.from({length:4},(_,a)=>Array.from({length:4},(_,b)=>{const d=(b-a+4)%4;return c[0]*(d===0?c[4]:d===1?c[3]:d===3?-c[3]*c[5]:-.25);}));}
const particleLife={
 id:'particle-life',title:'Particle Life',category:'Agents',dimension:2,
 description:'Four species interact through a signed force matrix. Short-range repulsion prevents collapse; asymmetric attractions organize moving colonies and pursuit chains.',
 note:'A generated four-species attraction matrix, with finite-radius GPU grid neighbors. Matrix export uses the same coefficients as the WGSL kernel; species indices run 0–3.',
 controls:[control('Attraction strength',0,4,.05,1.5),control('Core repulsion',.1,6,.1,2.5),control('Interaction radius',.025,.12,.005,.08),control('Cyclic attraction',-1,1,.05,.75),control('Same-species attraction',-1,1,.05,.35),control('Reverse coupling',-1,1,.05,.6),control('Damping',.05,4,.05,1.5)],
 init:randomParticle,matrix:particleLifeMatrix,
 particle:`fn update(i:u32,me0:Particle)->Particle{var me=me0;let own=cell(me.pos.xy);let radius=p.controls.z;let reach=i32(ceil(radius*32.));var force=vec3f(0.);var samples=0.;for(var y=-4;y<=4;y++){if(abs(y)>reach){continue;}for(var x=-4;x<=4;x++){if(abs(x)>reach){continue;}let c=own+vec2i(x,y);let count=neighborCount(c);for(var j=0u;j<count;j++){let q=neighbor(c,j);let d=q.pos.xyz-me.pos.xyz;let dist=length(d);if(dist>.0001&&dist<radius){let relation=(u32(q.pos.w)+4u-u32(me.pos.w))%4u;var coefficient=-.25;if(relation==0u){coefficient=p.extra.x;}else if(relation==1u){coefficient=p.controls.w;}else if(relation==3u){coefficient=-p.controls.w*p.extra.y;}let r=dist/radius;var f=p.controls.x*coefficient*(1.-abs(2.*r-1.));if(r<.24){f=-p.controls.y*(1.-r/.24);}force+=d/dist*f;samples+=1.;}}}}force/=max(1.,sqrt(samples));let v=limit((me.vel.xyz+force*p.dt+pointerForce(me.pos.xyz,.2)*p.dt)*exp(-p.extra.z*p.dt),.65);me.vel=vec4f(v,1.);me.pos=vec4f(wrap(me.pos.xyz+v*p.dt),me.pos.w);return me;}`
};

const crystal={
 id:'crystal-growth',title:'Crystal Growth',category:'Patterns',dimension:2,fieldStyle:'crystal',
 description:'Diffusing walkers stick when they encounter the existing crystal. Sixfold attachment anisotropy favors tips; screening makes branching fronts compete.',
 note:'Diffusion-limited aggregation on a 128² occupancy field, with sixfold adhesion bias. Temperature controls walker diffusion and attachment. This is a morphology toy, not molecular crystal prediction.',
 controls:[control('Supersaturation',.1,3,.1,1.2),control('Adhesion',.05,1,.05,.85),control('Sixfold anisotropy',0,1,.05,.8),control('Temperature',.05,1,.05,.3),control('Inward drift',0,.3,.01,.08)],
 init:(i,n,r)=>{const a=r()*Math.PI*2,s=.025+r()*.9;return [Math.cos(a)*s,Math.sin(a)*s,0,0,0,0,0,1,0,r(),0,1];},
 fieldInit:(x,y)=>[Math.hypot(x-63.5,y-63.5)<2?1:0,0,0,0],
 deposit:`fn contribution(me:Particle)->vec4f{return vec4f(select(0.,1.,me.aux.x>.5),0.,0.,0.);}`,
 field:`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{return vec4f(max(f.x,min(1.,depositAt(k).x)),f.y,0.,0.);}`,
 particle:`fn update(i:u32,me0:Particle)->Particle{var me=me0;if(me.aux.x>.5){me.vel=vec4f(0.,0.,0.,1.);return me;}let c=fieldCell(me.pos.xy);var crystal=0.;for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){crystal=max(crystal,fieldOut[idx(c+vec2i(x,y))].x);}}let angle=atan2(me.pos.y,me.pos.x);let anisotropy=mix(1.,.13+.87*pow(abs(cos(angle*3.)),4.),p.controls.z);if(crystal>.5&&rand(i*79u+5u)<p.controls.y*anisotropy*(1.-p.controls.w*.6)){me.aux.x=1.;me.pos.w=1.;me.vel=vec4f(0.,0.,0.,1.);return me;}let noise=vec2f(rand(i*13u+1u)-.5,rand(i*19u+3u)-.5);let step=noise*sqrt(max(p.dt,0.))*.13*p.controls.x*(.3+p.controls.w)-safe2(me.pos.xy)*p.extra.x*p.dt;let v=vec3f(step,0.)+pointerForce(me.pos.xyz,.12)*p.dt;me.pos=vec4f(wrap(me.pos.xyz+v),0.);me.vel=vec4f(v/max(p.dt,.001),.15);return me;}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(vec3f(.37,.77,1.)*f.x,.95*f.x);}`,
 color:`fn color(me:Particle)->vec4f{return vec4f(select(vec3f(.08,.24,.4),vec3f(.68,.92,1.),me.aux.x>.5),select(.08,.9,me.aux.x>.5));}`
};

const nutrientSites=[[.62,.45],[-.61,.55],[.55,-.57],[-.64,-.4]];
const mycelium={
 id:'mycelium-networks',title:'Mycelium Networks',category:'Patterns',dimension:2,fieldStyle:'mycelium',
 description:'Growing tips seek nutrient patches, branch from successful parents, and return nutrients along productive trails. Unreinforced filaments slowly prune away.',
 note:'A fixed-capacity tip pool and a persistent reinforcement field approximate a fungal transport network. Tip branching, nutrient uptake, return delivery and pruning are synthetic rules.',
 controls:[control('Tip growth speed',.015,.2,.005,.085),control('Branch rate',.01,1,.01,.24),control('Sensor reach',.03,.2,.005,.10),control('Weak-edge pruning',.0001,.025,.0001,.002),control('Nutrient supply',.005,.1,.005,.04),control('Reinforcement',.02,.5,.01,.18)],
 init:(i,n,r)=>{const a=r()*Math.PI*2;return [Math.cos(a)*.03,Math.sin(a)*.03,0,0,Math.cos(a)*.08,Math.sin(a)*.08,0,1,i<24?1:0,r(),0,i<24?1:0];},
 metrics:{state:'Tip growth / nutrient-return state',energy:'Nutrient load',trait:'Tip lineage variation'},
 fieldInit:(x,y)=>{const a=(x+.5)/128*2-1,b=(y+.5)/128*2-1;const food=nutrientSites.some(([sx,sy])=>Math.hypot(a-sx,b-sy)<.1);return [Math.hypot(a,b)<.04?.3:0,0,food?1:0,food?1:0];},
 deposit:`fn contribution(me:Particle)->vec4f{let growing=me.aux.x>.5;return vec4f(select(0.,.25,growing),select(0.,.5,me.aux.x>1.5),select(0.,2.,growing&&me.aux.x>1.5&&me.aux.z<.1),0.);}`,
 field:`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{let h=clamp(p.dt*60.,0.,1.);let d=depositAt(k);let reward=f.y;let density=clamp(f.x+h*(d.x*.02+d.y*p.extra.y-p.controls.w*f.x/(1.+reward*5.)),0.,8.);let reinforced=clamp(reward+h*(d.y*.025-reward*.002),0.,8.);let nutrient=clamp(f.z+h*(f.w*p.extra.x*(1.-f.z)-d.z*.02),0.,1.);return vec4f(density,reinforced,nutrient,f.w);}`,
 particle:`fn update(i:u32,me0:Particle)->Particle{var me=me0;if(me.aux.x<.5){let parent=src[(i/2u)%p.count];if(parent.aux.x>.5&&parent.aux.z>1.&&rand(i*47u)<p.controls.y*p.dt*.15){me.pos=vec4f(parent.pos.xyz,0.);let a=atan2(parent.vel.y,parent.vel.x)+(rand(i*29u)-.5)*2.;me.vel=vec4f(cos(a)*p.controls.x,sin(a)*p.controls.x,0.,1.);me.aux.x=1.;me.aux.w=1.;me.aux.z=0.;}return me;}let field=sampleField(me.pos.xy);if(field.z>.15&&me.aux.x<1.5){me.aux.x=2.;me.vel.w=1.5;me.aux.z=0.;}var goal=vec2f(0.);if(me.aux.x>1.5){goal=-safe2(me.pos.xy);if(length(me.pos.xy)<.05){me.aux.x=1.;me.vel.w=1.;me.aux.z=0.;}}else{let angle=atan2(me.vel.y,me.vel.x);let reach=p.controls.z;let left=sampleField(me.pos.xy+vec2f(cos(angle+.7),sin(angle+.7))*reach);let right=sampleField(me.pos.xy+vec2f(cos(angle-.7),sin(angle-.7))*reach);let turn=clamp((left.z-right.z)*8.+(left.x-right.x)*.2,-1.,1.)+(rand(i*37u)-.5)*.7;goal=vec2f(cos(angle+turn*.25),sin(angle+turn*.25));let world=me.pos.xy;let q0=vec2f(.62,.45)-world;let q1=vec2f(-.61,.55)-world;let q2=vec2f(.55,-.57)-world;let q3=vec2f(-.64,-.4)-world;var nearest=q0;if(length(q1)<length(nearest)){nearest=q1;}if(length(q2)<length(nearest)){nearest=q2;}if(length(q3)<length(nearest)){nearest=q3;}goal=safe2(goal+safe2(nearest)*.14);}let v=vec3f(goal*p.controls.x,0.)+pointerForce(me.pos.xyz,.12);me.vel=vec4f(limit(v,.25),me.vel.w);me.pos=vec4f(me.pos.xyz+me.vel.xyz*p.dt,select(0.,1.,me.aux.x>1.5));me.aux.z+=p.dt;if(me.aux.z>35.&&field.y<.01){me.aux.x=0.;me.aux.w=0.;me.vel.w=0.;}return bounce(me);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{let hypha=1.-exp(-f.x);let productive=1.-exp(-f.y);return vec4f(hypha*.55+productive*.4+f.z*.2,hypha*.3+productive*.65+f.z*.8,hypha*.95+productive*.1,.85);}`,
 color:`fn color(me:Particle)->vec4f{return vec4f(select(vec3f(.79,.48,1.),vec3f(.85,1.,.35),me.aux.x>1.5),select(0.,.85,me.aux.x>.5));}`
};

const lightning={
 id:'lightning-propagation',title:'Lightning Propagation',category:'Patterns',dimension:2,fieldStyle:'lightning',
 description:'Conductive tips change an electric potential field. Probabilistic dielectric breakdown extends the strongest front toward the grounded electrode and produces competing branches.',
 note:'Potential-weighted stochastic lattice leaders with sparse forks and one Jacobi potential sweep per step. Growth is phase-by-phase and seed-controlled; this is not a calibrated lightning forecast.',
 controls:[control('Applied voltage',.2,3,.05,1.4),control('Dielectric exponent',.3,4,.1,1.5),control('Branching disorder',0,1,.05,.55),control('Growth probability',.01,.8,.01,.30),control('Ground electrode X',-.8,.8,.05,.25)],
 init:lattice,
 fieldInit:(x,y)=>[y>120&&Math.abs(x-64)<2?1:0,Math.max(0,Math.min(1,y/127)),0,0],
 deposit:`fn contribution(me:Particle)->vec4f{return vec4f(0.);}`,
 field:`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{
 let h=clamp(p.dt*60.,0.,1.);let west=oldField(xy+vec2i(-1,0));let east=oldField(xy+vec2i(1,0));let south=oldField(xy+vec2i(0,-1));let north=oldField(xy+vec2i(0,1));
 let ground=vec2f(p.extra.x,-.94);var occupied=f.x;var nearby=0.;
 // Every conductive parent selects a potential-weighted downward leader. A sparse
 // secondary child forks the channel; fixed parent choices avoid filling a blob.
 for(var parentX=-1;parentX<=1;parentX++){
  let parentXY=xy+vec2i(parentX,1);let parent=oldField(parentXY);nearby=max(nearby,parent.x);
  if(parentXY.y>=128||parentXY.x<0||parentXY.x>=128||parent.x<.5){continue;}
  let parentId=idx(parentXY);var weights:array<f32,3>;var sum=0.;
  let parentWorld=(vec2f(parentXY)+.5)/128.*2.-1.;let pull=clamp((ground.x-parentWorld.x)*2.,-.8,.8);
  for(var direction=-1;direction<=1;direction++){
   let candidate=parentXY+vec2i(direction,-1);let drop=max(.001,1.-oldField(candidate).y);
   let weight=pow(drop,p.controls.y)*(1.+f32(direction)*pull);weights[u32(direction+1)]=weight;sum+=weight;
  }
  let pick=f32(hash(parentId*73u+17u)&65535u)/65536.*sum;
  var chosen=1;if(pick<weights[0]){chosen=-1;}else if(pick<weights[0]+weights[1]){chosen=0;}
  var fork=chosen+select(-1,1,(hash(parentId*37u+11u)&1u)==0u);if(fork< -1||fork>1){fork=0;}
  let forks=f32(hash(parentId*101u+3u)&65535u)/65536.<p.controls.z*.14;
  let desired=-parentX;let selected=desired==chosen||(forks&&desired==fork);
  let drop=clamp((1.-f.y)*20.,0.,1.);let chance=clamp(p.controls.w*p.controls.x*(.6+.4*drop),0.,.95)*h;
  if(occupied<.5&&selected&&rand(k*67u+parentId*13u)<chance){occupied=1.;}
 }
 var potential=mix(f.y,(west.y+east.y+south.y+north.y)*.25,h);if(occupied>.5){potential=1.;}if(xy.y<3){potential=0.;}if(xy.y>124){potential=1.;}
 return vec4f(occupied,clamp(potential,0.,1.),select(0.,f.z+h*.01,occupied>.5),nearby);
 }`,
 particle:`fn update(i:u32,me0:Particle)->Particle{var me=me0;let f=sampleField(me.pos.xy);me.aux.x=f.x;me.vel.w=f.z;me.pos.w=select(0.,1.,f.x>.5);return me;}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{let arc=f.x;let frontier=f.w*(1.-f.x)*.05;return vec4f(vec3f(.48,.63,1.)*(arc+frontier),min(1.,arc+frontier));}`,
 color:`fn color(me:Particle)->vec4f{return vec4f(.77,.84,1.,select(.005,.9,me.aux.x>.5));}`
};

const hubs=[[-.5,-.3],[.45,.45],[-.45,.55],[.55,-.5]];
const cities={
 id:'procedural-cities',title:'Procedural Cities',category:'Coordination',dimension:2,fieldStyle:'city',
 description:'Surveyors extend roads from hubs while avoiding a synthetic lake and steep land. Road accessibility spreads, then attracts settlement growth along connected infrastructure.',
 note:'Local procedural planning rules, fixed synthetic terrain and GPU agent growth. Roads and settlements persist as visible growth history. No real city or land-use forecast.',
 controls:[control('Intersection branching',0,1,.05,.45),control('Settlement demand',0,2,.05,.8),control('Terrain tolerance',.1,1,.05,.55),control('Hub count',1,4,1,2),control('Road growth speed',.02,.25,.01,.09),control('Accessibility spread',.01,.23,.01,.12)],
 init:(i,n,r,c)=>{const h=hubs[i%Math.round(c[3])],d=Math.floor(r()*4)*Math.PI/2;return [h[0]+(r()-.5)*.012,h[1]+(r()-.5)*.012,0,i%4,Math.cos(d)*c[4],Math.sin(d)*c[4],0,1,1,r(),0,1];},
 fieldInit:(x,y,r,c)=>{const wx=(x+.5)/128*2-1,wy=(y+.5)/128*2-1;const hub=hubs.slice(0,Math.round(c[3])).some(([hx,hy])=>Math.hypot(wx-hx,wy-hy)<.045);const lake=Math.hypot(wx-.08,(wy+.06)*1.3)<.19;const hill=.5+.5*Math.sin(wx*7+wy*2)*Math.cos(wy*5);return [hub?1:0,hub?.5:0,hub?1:0,lake?1:hill*.7];},
 deposit:`fn contribution(me:Particle)->vec4f{return vec4f(.25,0.,0.,0.);}`,
 field:`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{let h=clamp(p.dt*60.,0.,1.);let west=oldField(xy+vec2i(-1,0));let east=oldField(xy+vec2i(1,0));let south=oldField(xy+vec2i(0,-1));let north=oldField(xy+vec2i(0,1));let road=clamp(max(f.x,depositAt(k).x*.2),0.,1.);let connection=max(max(west.x,east.x),max(south.x,north.x));let accessibility=clamp(f.z+h*(p.extra.y*(west.z+east.z+south.z+north.z-4.*f.z)*(.2+road*.8)-.0003*f.z),0.,1.);let viable=select(0.,1.,f.w<p.controls.z&&road<.1);let settlement=clamp(f.y+h*p.controls.y*.008*connection*max(accessibility,.05)*viable,0.,1.);return vec4f(road,settlement,accessibility,f.w);}`,
 particle:`fn update(i:u32,me0:Particle)->Particle{var me=me0;let speed=p.extra.x;var direction=safe2(me.vel.xy);let ahead=sampleField(me.pos.xy+direction*.045);me.aux.z+=p.dt*speed;let intersection=me.aux.z>.085;if(intersection||ahead.w>p.controls.z){let turn=select(-1.,1.,rand(i*53u)>.5);let perpendicular=vec2f(-direction.y,direction.x)*turn;if(ahead.w>p.controls.z||rand(i*71u)<p.controls.x){direction=perpendicular;}let candidate=sampleField(me.pos.xy+direction*.055);if(candidate.w>p.controls.z){direction=-direction;}me.aux.z=0.;}if(abs(me.pos.x)>.91||abs(me.pos.y)>.91){direction=-safe2(me.pos.xy);}let v=vec3f(direction*speed,0.)+pointerForce(me.pos.xyz,.08);me.vel=vec4f(v,1.);me.pos=vec4f(me.pos.xyz+v*p.dt,me.pos.w);return bounce(me);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{let water=select(0.,1.,f.w>.95);let terrain=vec3f(.07,.10,.12)*(1.-water)+vec3f(.03,.19,.28)*water;return vec4f(terrain+f.x*vec3f(.45,.8,.95)+f.y*vec3f(.95,.62,.20),.95);}`,
 color:`fn color(me:Particle)->vec4f{return vec4f(.72,.92,1.,.26);}`
};

export const modes=[slime,reaction,ants,particleLife,crystal,mycelium,lightning,cities];
