// Distinct teaching models; all state updates and field evolution execute on WebGPU.
const c=(label,min,max,step,value)=>({label,min,max,step,value});
const point=(x,y,z=0,species=0,vx=0,vy=0,vz=0,energy=1,state=0,trait=.5,age=0,mass=1)=>[x,y,z,species,vx,vy,vz,energy,state,trait,age,mass];
const disk=(i,n,r,spin=1)=>{const a=r()*Math.PI*2,q=.08+Math.sqrt(r())*.55;return point(Math.cos(a)*q,Math.sin(a)*q,(r()-.5)*.03,i%4,-Math.sin(a)*spin*.2/Math.sqrt(q),Math.cos(a)*spin*.2/Math.sqrt(q));};
const gravityField=`fn evolve(k:u32, xy:vec2i, f:vec4f)->vec4f {
 let pos=(vec2f(xy)+.5)/64.-vec2f(1.);var acceleration=vec2f(0.);
 for(var y:i32=0;y<16;y++){for(var x:i32=0;x<16;x++){
  let d=(vec2f(f32(x),f32(y))+.5)/8.-vec2f(1.)-pos;
  let m=coarseMass(vec2i(x,y))/max(f32(p.count),1.);
  let d2=dot(d,d)+p.controls.y*p.controls.y;
  acceleration+=d*m/(d2*sqrt(d2));
 }}
 return vec4f(clamp(acceleration,vec2f(-12.),vec2f(12.)),0.,1.);
}`;
const mutualMerge=`
fn partner(i:u32, me:Particle)->u32 {
 // Mutual nearest-neighbor matching: at most one transfer in each direction.
 // Both invocations derive the same match exclusively from the read-only snapshot.
 let own=cell(me.pos.xy);var best=1.;var other=i;
 for(var yy:i32=-1;yy<=1;yy++){for(var xx:i32=-1;xx<=1;xx++){
 let cc=own+vec2i(xx,yy);let num=neighborCount(cc);
 for(var j:u32=0u;j<num;j++){
  let candidate=neighborId(cc,j);let q=neighbor(cc,j);
  if(candidate==i||q.aux.w<=0.){continue;}
  let radius=min(.055,.012*(pow(me.aux.w,.333333)+pow(q.aux.w,.333333)));
  let score=dot(q.pos.xyz-me.pos.xyz,q.pos.xyz-me.pos.xyz)/(radius*radius);
  if(score<best||(score==best&&candidate<other)){best=score;other=candidate;}
 }}}
 return other;
}`;
export const modes=[
{
 id:'n-body-gravity',title:'N-body gravity',category:'Physics',dimension:3,
 description:'Stars generate a coarse mass mesh. Softened attraction turns seeded clusters into orbiting streams, close encounters and mergers of clusters.',
 note:'Approximate projected 16×16 particle-mesh gravity; vertical confinement. This is not exact all-pairs N-body and does not conserve exact energy.',
 controls:[c('Gravity',.05,2,.05,.55),c('Softening radius',.03,.3,.01,.12),c('Drag',0,.7,.01,.015),c('Initial orbital spin',.1,2,.05,.7)],
 init:(i,n,r,cs)=>{const a=r()*Math.PI*2,q=Math.sqrt(r())*.23,cluster=i%3,t=cluster*Math.PI*2/3;return point(Math.cos(t)*.4+Math.cos(a)*q,Math.sin(t)*.4+Math.sin(a)*q,(r()-.5)*.15,cluster,-Math.sin(a)*cs[3]*.25+Math.sin(t)*.08,Math.cos(a)*cs[3]*.25-Math.cos(t)*.08,0);},
 deposit:`fn contribution(me:Particle)->vec4f{return vec4f(me.aux.w,0.,0.,0.);}`,
 field:gravityField,
 particle:`fn update(i:u32, me0:Particle)->Particle {
 var me=me0;var pos=me.pos.xyz;var vel=me.vel.xyz;
 let field=sampleField(pos.xy).xy;
 let acceleration=vec3f(field,-pos.z*.6)*p.controls.x+pointerForce(pos,.35);
 vel=limit((vel+acceleration*p.dt)*exp(-p.controls.z*p.dt),1.8);
 pos+=vel*p.dt;me.pos=vec4f(pos,me.pos.w);me.vel=vec4f(vel,1.);return bounce(me);
 }`
},
{
 id:'sph-fluid',title:'SPH fluid',category:'Physics',dimension:2,
 description:'Compact smoothing kernels estimate particle density. Pressure pushes crowded fluid apart, viscosity exchanges momentum, gravity creates a free surface and the pointer splashes it.',
 note:'Weakly compressible 2D SPH-style teaching fluid, bounded neighbor sampling. Density and pressure use dimensionless units; a small fixed timestep limits instability.',
 controls:[c('Rest density',.5,10,.1,6),c('Pressure stiffness',.05,2,.05,.65),c('Viscosity',0,5,.1,1.3),c('Gravity',0,2,.05,.7),c('Pointer vortex',0,4,.1,1)],
 init:(i,n,r)=>point((r()-.5)*1.5,-.75+r()*.95,0,i%3,0,0),
 deposit:`fn contribution(me:Particle)->vec4f{return vec4f(1.,0.,0.,0.);}`,
 field:`fn evolve(k:u32, xy:vec2i, f:vec4f)->vec4f {
  var density=1.;let h=.047;
  for(var yy:i32=-3;yy<=3;yy++){for(var xx:i32=-3;xx<=3;xx++){
   let radius=length(vec2f(f32(xx),f32(yy)))/64.;
   if(radius<h){let w=1.-radius/h;density+=depositAt(idx(xy+vec2i(xx,yy))).x*w*w*w;}
  }}
  return vec4f(density,0.,0.,1.);
 }`,
 particle:`fn update(i:u32, me0:Particle)->Particle {
 var me=me0;let own=cell(me.pos.xy);let density=max(sampleField(me.pos.xy).x,1.);var pressureForce=vec3f(0.);var viscosity=vec3f(0.);
 let h=.047;let rest=1.+p.controls.x*max(f32(p.count)/16384.,.25);
 let ownPressure=max(density-rest,0.)*p.controls.y;
 for(var yy:i32=-1;yy<=1;yy++){for(var xx:i32=-1;xx<=1;xx++){
 let cc=own+vec2i(xx,yy);let num=neighborCount(cc);
 for(var j:u32=0u;j<num;j++){let q=neighbor(cc,j);let d=me.pos.xyz-q.pos.xyz;let distance=length(d);
 if(distance>0.00001&&distance<h){let w=1.-distance/h;
 let otherDensity=max(sampleField(q.pos.xy).x,1.);let otherPressure=max(otherDensity-rest,0.)*p.controls.y;
 // Symmetric pressure term and a compact spiky-gradient/viscosity kernel.
 pressureForce+=d/distance*(ownPressure+otherPressure)/(density*otherDensity)*w*w;
 viscosity+=(q.vel.xyz-me.vel.xyz)*w*w/otherDensity;
 }}}}
 // The spiky-kernel gradient supplies a length scale, while reflecting-wall
 // ghost pressure prevents a degenerate single row at the bottom boundary.
 var acceleration=pressureForce*4.+viscosity*p.controls.z*.8+vec3f(0.,-p.controls.w,0.);
 let wallDistance=vec4f(me.pos.x+.98,.98-me.pos.x,me.pos.y+.98,.98-me.pos.y);
 let wallPressure=max(vec4f(0.),vec4f(1.)-wallDistance/h);let wallForce=wallPressure*wallPressure*8.;
 acceleration+=vec3f(wallForce.x-wallForce.y,wallForce.z-wallForce.w,0.);
 if(p.pointer.w>.5){let d=me.pos.xy-p.pointer.xy;let rr=length(d);acceleration+=vec3f(safe2(vec2f(-d.y,d.x))*p.extra.x*exp(-rr*rr*15.),0.)+pointerForce(me.pos.xyz,2.);}
 let velocity=limit((me.vel.xyz+acceleration*p.dt)*.999,1.4);let pos=me.pos.xyz+velocity*p.dt;
 me.pos=vec4f(pos,clamp(density/rest,0.,3.));me.vel=vec4f(velocity,1.);me.aux.x=density;me.aux.y=ownPressure;return bounce(me);
 }`
},
{
 id:'galactic-collisions',title:'Galactic collisions',category:'Physics',dimension:3,
 description:'Two inclined rotating stellar disks approach with different angular momenta. Their shared gravitational mesh stretches bridges and tidal tails; angular momentum competes with capture.',
 note:'Projected particle-mesh gravity with two softened analytic cores; disks and particles have 3D inclinations. Cores move along an approximate encounter trajectory, not a full cosmological solver.',
 controls:[c('Tidal gravity',.05,2,.05,.5),c('Core softening',.03,.3,.01,.1),c('Encounter speed',.05,.7,.01,.16),c('Initial disk spin',.1,2,.1,.8),c('Core attraction',0,1,.02,.2)],
 init:(i,n,r,cs)=>{const side=i%2?1:-1,a=r()*Math.PI*2,q=.03+Math.sqrt(r())*.29;const y=Math.sin(a)*q;return point(side*.46+Math.cos(a)*q,y*.8,y*side*.5,side>0?1:3,-Math.sin(a)*cs[3]*.25-side*cs[2],Math.cos(a)*cs[3]*.25,Math.cos(a)*cs[3]*.12*side);},
 deposit:`fn contribution(me:Particle)->vec4f{return vec4f(me.aux.w,0.,0.,0.);}`,field:gravityField,
 particle:`fn update(i:u32, me0:Particle)->Particle {
 var me=me0;var acceleration=vec3f(sampleField(me.pos.xy).xy,0.)*p.controls.x;
 let phase=min(p.time*p.controls.z,2.2);let center=vec3f(.46*cos(phase),.18*sin(phase),0.);
 for(var side:i32=-1;side<=1;side+=2){let d=center*f32(side)-me.pos.xyz;let radius2=dot(d,d)+p.controls.y*p.controls.y;acceleration+=d*p.extra.x*.05/(radius2*sqrt(radius2));}
 acceleration+=pointerForce(me.pos.xyz,.4);let vel=limit(me.vel.xyz+acceleration*p.dt,1.5);
 me.pos=vec4f(me.pos.xyz+vel*p.dt,me.pos.w);me.vel=vec4f(vel,1.);return bounce(me);
 }`
},
{
 id:'ferrofluid',title:'Ferrofluid',category:'Physics',dimension:3,
 description:'Induced dipoles attract head-to-tail and repel side-by-side while a magnetic pole pulls particles upward. Drag the pole to reorganize chains and spike-like columns.',
 note:'Simplified induced dipoles coupled to a finite-wavelength normal-field surface instability; not full magnetohydrodynamics. Seeded surface noise grows into bounded peaks around a draggable pole.',
 controls:[c('Pole strength',0,3,.1,1.2),c('Dipole coupling',0,3,.1,1.2),c('Cohesion',0,2,.1,.7),c('Viscosity',.2,6,.1,3),c('Pole height',.05,.8,.01,.35)],
 init:(i,n,r)=>point((r()-.5)*1.4,(r()-.5)*1.3,-.35+r()*.05,i%3),
 fieldInit:(x,y,r)=>[(r()-.5)*.08,0,0,1],
 field:`fn evolve(k:u32, xy:vec2i, f:vec4f)->vec4f {
 let n=oldField(xy+vec2i(0,1)).x;let s=oldField(xy-vec2i(0,1)).x;
 let e=oldField(xy+vec2i(1,0)).x;let w=oldField(xy-vec2i(1,0)).x;
 let n2=oldField(xy+vec2i(0,2)).x;let s2=oldField(xy-vec2i(0,2)).x;
 let e2=oldField(xy+vec2i(2,0)).x;let w2=oldField(xy-vec2i(2,0)).x;
 let diagonals=oldField(xy+vec2i(1,1)).x+oldField(xy+vec2i(-1,1)).x+oldField(xy+vec2i(1,-1)).x+oldField(xy+vec2i(-1,-1)).x;
 let lap=n+s+e+w-4.*f.x;let bilap=n2+s2+e2+w2+2.*diagonals-8.*(n+s+e+w)+20.*f.x;
 let pos=(vec2f(xy)+.5)/64.-1.;let pole=select(vec2f(0.),p.pointer.xy,p.pointer.w>.5);
 let envelope=exp(-dot(pos-pole,pos-pole)*2.5)/(p.extra.x+.4);
 let instability=p.controls.x*p.controls.y*envelope*.7-.15;
 // Swift-Hohenberg-like finite-wavelength normal-field instability. Surface
 // tension damps the biharmonic term; saturation bounds the raised spikes.
 let derivative=(instability-.16)*f.x-.8*lap-bilap-f.x*f.x*f.x;
 return vec4f(clamp(f.x+derivative*min(p.dt*1.2,.02),-1.,1.),0.,0.,1.);
 }`,
 particle:`fn update(i:u32, me0:Particle)->Particle {
 var me=me0;let pole=vec3f(select(.0,p.pointer.x,p.pointer.w>.5),select(.0,p.pointer.y,p.pointer.w>.5),p.extra.x);
 let d=pole-me.pos.xyz;let axis=safe(d+vec3f(0.,0.,.3));
 let surface=sampleField(me.pos.xy).x;let envelope=exp(-dot(d.xy,d.xy)*2.5);
 let targetHeight=-.35+max(surface,0.)*.6+.07*p.controls.x*envelope;
 var force=d*p.controls.x*.08/(dot(d,d)+.12)+vec3f(0.,0.,(targetHeight-me.pos.z)*8.);
 let own=cell(me.pos.xy);
 for(var yy:i32=-1;yy<=1;yy++){for(var xx:i32=-1;xx<=1;xx++){
 let cc=own+vec2i(xx,yy);let num=neighborCount(cc);
 for(var j:u32=0u;j<num;j++){let q=neighbor(cc,j);let delta=q.pos.xyz-me.pos.xyz;let rr=length(delta);
 if(rr>.001&&rr<.065){let n=delta/rr;let alignment=dot(n,axis);let anisotropy=3.*alignment*alignment-1.;
 force+=n*(anisotropy*p.controls.y*.006/(rr+.02)+p.controls.z*.01)-n*max(.018-rr,0.)*3.;
 }}}}
 let velocity=limit((me.vel.xyz+force*p.dt)*exp(-p.controls.w*p.dt),.7);
 me.pos=vec4f(me.pos.xyz+velocity*p.dt,clamp((me.pos.z+.4)*5.,0.,4.));me.vel=vec4f(velocity,1.);return bounce(me);
 }`
},
{
 id:'sand-and-erosion',title:'Sand & erosion',category:'Physics',dimension:2,fieldStyle:'terrain',
 description:'Water droplets follow downhill terrain gradients, erode steep slopes, carry sediment and deposit it on flatter ground. Local talus relaxation produces avalanches and growing channels.',
 note:'Height-field hydraulic erosion plus granular talus relaxation; particles are water/sediment parcels. A dimensionless cellular terrain approximation, not discrete grain contacts.',
 controls:[c('Water flux',.05,2,.05,.65),c('Erosion rate',0,.7,.01,.18),c('Sediment deposition',0,.8,.01,.25),c('Talus angle',.005,.15,.005,.02),c('Avalanche rate',0,.25,.01,.1)],
 fieldInit:(x,y)=>{const px=x/64-1,py=y/64-1;return [.24+.5*Math.exp(-px*px*4-py*py*2)+.05*Math.sin(x*.13)*Math.cos(y*.17),0,0,1];},
 init:(i,n,r)=>point((r()-.5)*1.9,(r()-.5)*1.9,0,0,0,0,0,1,0,.5,0,1),
 deposit:`fn contribution(me:Particle)->vec4f{return vec4f(0.,.05,min(me.aux.x,4.),0.);}`,
 field:`fn evolve(k:u32, xy:vec2i, f:vec4f)->vec4f {
 let n=oldField(xy+vec2i(0,1)).x;let s=oldField(xy-vec2i(0,1)).x;let e=oldField(xy+vec2i(1,0)).x;let w=oldField(xy-vec2i(1,0)).x;
 let slope=max(max(abs(e-f.x),abs(w-f.x)),max(abs(n-f.x),abs(s-f.x)));
 let water=depositAt(k).y;let carried=depositAt(k).z;
 let erosion=water*p.controls.y*min(slope*50.,1.)*.04;
 let deposition=carried*p.controls.z*max(.04-slope,0.)*.1;
 let diffs=vec4f(n,s,e,w)-f.x;
 let relaxation=dot(sign(diffs)*max(abs(diffs)-p.controls.w,vec4f(0.)),vec4f(1.))*p.extra.x;
 return vec4f(clamp(f.x-erosion+deposition+relaxation,.02,1.),water*.08,carried*.02,1.);
 }`,
 particle:`fn update(i:u32, me0:Particle)->Particle {
 var me=me0;let cc=fieldCell(me.pos.xy);let grad=vec2f(oldField(cc+vec2i(1,0)).x-oldField(cc-vec2i(1,0)).x,oldField(cc+vec2i(0,1)).x-oldField(cc-vec2i(0,1)).x);
 let slope=length(grad);var velocity=me.vel.xy*.96-grad*p.controls.x*3.+vec2f(0.,-.002*p.controls.x);
 velocity=velocity/(1.+length(velocity)*.15);let capacity=slope*length(velocity)*30.;
 me.aux.x=max(0.,me.aux.x+(capacity-me.aux.x)*p.dt*select(p.controls.z,p.controls.y,capacity>me.aux.x));
 var pos=me.pos.xy+velocity*p.dt;me.aux.z+=p.dt;
 if(abs(pos.x)>.98||abs(pos.y)>.98||me.aux.z>8.){pos=vec2f(rand(i*7u)*1.9-.95,rand(i*11u+2u)*1.9-.95);me.aux.z=0.;me.aux.x=0.;}
 if(p.pointer.w>.5&&p.pointer.z>.5){velocity+=safe2(me.pos.xy-p.pointer.xy)*.05*exp(-dot(me.pos.xy-p.pointer.xy,me.pos.xy-p.pointer.xy)*20.);}
 me.pos=vec4f(pos,0.,clamp(me.aux.x*4.,0.,4.));me.vel=vec4f(velocity,0.,1.);return me;
 }`
},
{
 id:'fire-and-smoke',title:'Fire & smoke',category:'Physics',dimension:3,
 description:'Fuel ignites at the base, hot particles rise by buoyancy, curl turbulence rolls the plume, and cooling turns glowing fire into drifting smoke. Hold the pointer to ignite another source.',
 note:'Lagrangian buoyant tracer approximation with analytic curl-like turbulence, local temperature deposition and cooling; not a combustion chemistry solver.',
 controls:[c('Buoyancy',.1,3,.1,1.3),c('Curl turbulence',0,3,.1,1),c('Cooling',.03,1.2,.03,.25),c('Fuel burn',.1,3,.1,1),c('Obstacle radius',0,.35,.01,.13)],
 init:(i,n,r)=>point((r()-.5)*.3,-.85+r()*.4,(r()-.5)*.2,i%3,0,.1,0,.3+r()*.7,1,r(),r()*4,1),
 deposit:`fn contribution(me:Particle)->vec4f{return vec4f(max(me.vel.w,0.),max(me.aux.x,0.),0.,0.);}`,
 particle:`fn update(i:u32, me0:Particle)->Particle {
 var me=me0;var position=me.pos.xyz;var velocity=me.vel.xyz;var heat=me.vel.w;var fuel=me.aux.x;
 let ignition=(position.y<-.7&&abs(position.x)<.2)||(p.pointer.z>.5&&length(position.xy-p.pointer.xy)<.12);
 if(ignition&&fuel>.01){heat=min(1.6,heat+p.dt*p.controls.w*3.);fuel=max(0.,fuel-p.dt*p.controls.w*.22);}
 heat=max(0.,heat-p.controls.z*p.dt);let t=p.time*.5;
 let curl=vec3f(sin(position.y*11.+t)-cos(position.z*9.-t),sin(position.z*9.+t)-cos(position.x*11.+t),sin(position.x*11.-t)-cos(position.y*11.+t));
 let acceleration=curl*p.controls.y*.12+vec3f(.06,heat*p.controls.x+.05,0.);
 velocity=limit((velocity+acceleration*p.dt)*exp(-.8*p.dt),.9);position+=velocity*p.dt;
 let obstacle=position-vec3f(.18,-.05,0.);let radius=p.extra.x;
 if(length(obstacle)<radius){position=vec3f(.18,-.05,0.)+safe(obstacle)*radius;velocity+=safe(obstacle)*.2;}
 me.aux.z+=p.dt;
 if(position.y>.98||abs(position.x)>.98||me.aux.z>7.){position=vec3f((rand(i*5u)-.5)*.3,-.92,(rand(i*9u)-.5)*.2);velocity=vec3f(0.,.08,0.);heat=.5;fuel=1.;me.aux.z=0.;}
 me.pos=vec4f(position,select(3.,.15+heat,heat>.15));me.vel=vec4f(velocity,max(heat,.12));me.aux.x=fuel;return me;
 }`
},
{
 id:'electric-plasma',title:'Electric plasma',category:'Physics',dimension:3,
 description:'Positive and negative charges accelerate in opposing electric fields. A magnetic field bends their trajectories, local electrostatic interactions bunch charges into moving filaments.',
 note:'Softened local Coulomb forces and a bounded explicit Lorentz step in dimensionless units; a teaching plasma, not a self-consistent Maxwell solver.',
 controls:[c('Electric field',-2,2,.05,.25),c('Magnetic field',-5,5,.1,1.4),c('Coulomb coupling',0,2,.05,.45),c('Collision damping',0,2,.05,.15),c('Initial positive fraction',.05,.95,.05,.5)],
 init:(i,n,r,cs)=>point((r()-.5)*1.6,(r()-.5)*1.6,(r()-.5)*.3,r()<cs[4]?0:1,(r()-.5)*.2,(r()-.5)*.2,0),
 particle:`fn update(i:u32, me0:Particle)->Particle {
 var me=me0;let charge=select(-1.,1.,me.pos.w<.5);var force=vec3f(p.controls.x*charge,0.,0.);let own=cell(me.pos.xy);
 for(var yy:i32=-1;yy<=1;yy++){for(var xx:i32=-1;xx<=1;xx++){
 let cc=own+vec2i(xx,yy);let num=neighborCount(cc);
 for(var j:u32=0u;j<num;j++){let q=neighbor(cc,j);let delta=me.pos.xyz-q.pos.xyz;let d2=dot(delta,delta);
 if(d2>0.000001&&d2<.004){let otherCharge=select(-1.,1.,q.pos.w<.5);force+=delta*charge*otherCharge*p.controls.z*.00006/pow(d2+.0003,1.5);}
 }}}
 // Boris-style rotation avoids the magnetic-field energy explosion of forward Euler.
 let h=p.dt*.5;var v=me.vel.xyz+force*h;let t=vec3f(0.,0.,p.controls.y*charge*h);let s=2.*t/(1.+dot(t,t));v+=cross(v+cross(v,t),s);v+=force*h;
 v=limit(v*exp(-p.controls.w*p.dt)+pointerForce(me.pos.xyz,.5)*p.dt,1.5);
 me.pos=vec4f(me.pos.xyz+v*p.dt,me.pos.w);me.vel=vec4f(v,1.);return bounce(me);
 }`
},
{
 id:'planet-formation',title:'Planet formation',category:'Physics',dimension:3,
 description:'Dust orbits a central star. Dissipative encounters produce mutual-nearest collision pairs that accrete into heavier bodies; merged mass and momentum transfer between GPU buffer snapshots.',
 note:'Dimensionless, softened central gravity with local pair accretion and gas drag. Pair matching conserves represented mass; global orbital energy is intentionally dissipated. Reset after changing initial spin.',
 controls:[c('Stellar gravity',.03,.5,.01,.13),c('Collision probability',0,1,.05,.45),c('Gas drag',0,.5,.01,.025),c('Initial orbital spin',.3,1.5,.05,1)],
 init:(i,n,r,cs)=>{const a=r()*Math.PI*2,q=.2+Math.sqrt(r())*.65,v=Math.sqrt(cs[0]/q)*cs[3];return point(Math.cos(a)*q,Math.sin(a)*q,(r()-.5)*.08,i%4,-Math.sin(a)*v,Math.cos(a)*v,0,1,0,r(),0,1);},
 deposit:`fn contribution(me:Particle)->vec4f{return vec4f(me.aux.w,0.,0.,0.);}`,
 particle:mutualMerge+`fn update(i:u32, me0:Particle)->Particle {
 var me=me0;if(me.aux.w<=0.){return me;}
 let selected=partner(i,me);let other=src[selected];
 if(selected!=i&&partner(selected,other)==i){
 let probability=rand(min(i,selected)*11939u+max(i,selected)*7u);
 if(probability<p.controls.y){
 if(i>selected){me.aux.w=0.;me.vel.w=0.;return me;}
 let total=me.aux.w+other.aux.w;
 me.pos=vec4f((me.pos.xyz*me.aux.w+other.pos.xyz*other.aux.w)/total,clamp(log2(total+1.),0.,7.));
 me.vel=vec4f((me.vel.xyz*me.aux.w+other.vel.xyz*other.aux.w)/total,1.);me.aux.w=total;
 }}
 let rr=dot(me.pos.xyz,me.pos.xyz)+.015;let gravity=-me.pos.xyz*p.controls.x/(rr*sqrt(rr));
 let velocity=limit((me.vel.xyz+gravity*p.dt)*exp(-p.controls.z*p.dt),2.5);
 me.pos=vec4f(me.pos.xyz+velocity*p.dt,me.pos.w);me.vel=vec4f(velocity,1.);return bounce(me);
 }`
},
{
 id:'ocean-currents',title:'Ocean currents',category:'Physics',dimension:2,fieldStyle:'flow',
 description:'A forced incompressible-style velocity stencil carries tracers around a circular island. Diffusion, rotational forcing and a moving obstacle create shear and a visible alternating wake.',
 note:'Semi-Lagrangian velocity advection, viscous stencil and one iterative pressure-relaxation sweep per frame, with analytic wake forcing. Incompressibility is approximate and dimensionless.',
 controls:[c('Current speed',.02,1,.02,.35),c('Vorticity',0,2,.05,.7),c('Viscosity',.01,.24,.01,.1),c('Island radius',.06,.35,.01,.17),c('Obstacle motion',0,.5,.02,.14)],
 fieldInit:()=>[.35,0,0,0],
 init:(i,n,r)=>point((r()-.5)*1.95,(r()-.5)*1.95,0,i%5,.2,0),
 field:`fn evolve(k:u32, xy:vec2i, f:vec4f)->vec4f {
 let pos=(vec2f(xy)+.5)/64.-vec2f(1.);let center=vec2f(-.35,sin(p.time*.5)*p.extra.x);
 let offset=pos-center;let rr=length(offset);let radius=p.controls.w;
 if(rr<radius){return vec4f(0.,0.,0.,0.);}
 let n=oldField(xy+vec2i(0,1));let s=oldField(xy-vec2i(0,1));let e=oldField(xy+vec2i(1,0));let w=oldField(xy-vec2i(1,0));
 let back=xy-vec2i(round(f.xy*p.dt*64.));let advected=oldField(back).xy;
 let lap=n.xy+s.xy+e.xy+w.xy-4.*f.xy;
 let divergence=(e.x-w.x+n.y-s.y)*.5;let pressure=(n.z+s.z+e.z+w.z-divergence*.8)*.25;
 let pressureGradient=vec2f(e.z-w.z,n.z-s.z)*.5;
 let curl=(e.y-w.y-n.x+s.x)*.5;
 let wake=max(pos.x-center.x,0.);let alternate=sin(wake*19.-p.time*3.);
 let envelope=exp(-pow(offset.y*5.-alternate*.4,2.))*exp(-wake*1.8)*select(0.,1.,wake>.05);
 let targetFlow=vec2f(p.controls.x,p.controls.y*alternate*envelope*.23);
 var velocity=mix(advected+lap*p.controls.z-pressureGradient*.15,targetFlow,.025);
 if(rr<radius+.08){let normal=offset/rr;velocity-=normal*min(dot(velocity,normal),0.);velocity+=vec2f(-normal.y,normal.x)*p.controls.x*.05;}
 return vec4f(clamp(velocity,vec2f(-1.),vec2f(1.)),clamp(pressure,-2.,2.),curl);
 }`,
 particle:`fn update(i:u32, me0:Particle)->Particle {
 var me=me0;let flow=sampleField(me.pos.xy);var velocity=mix(me.vel.xy,flow.xy,.2);
 velocity+=pointerForce(me.pos.xyz,.45).xy*p.dt;var position=me.pos.xy+velocity*p.dt;
 let center=vec2f(-.35,sin(p.time*.5)*p.extra.x);let d=position-center;
 if(length(d)<p.controls.w+.008){position=center+safe2(d)*(p.controls.w+.008);velocity=vec2f(-d.y,d.x)*2.;}
 me.pos=vec4f(wrap(vec3f(position,0.)),clamp(abs(flow.w)*20.,0.,4.));me.vel=vec4f(velocity,0.,1.);return me;
 }`
},
{
 id:'molecular-dynamics',title:'Molecular dynamics',category:'Physics',dimension:2,
 description:'Short-range Lennard–Jones attraction and steep core repulsion produce a moving liquid or a clustered solid. A thermostat adds or removes kinetic energy while reflecting walls contain the sample.',
 note:'Reduced Lennard–Jones-like units, bounded neighbor lists, softened/capped forces and a timestep-limited explicit integrator. A pedagogical approximation; monitor kinetic temperature and finite-state counts.',
 controls:[c('Temperature',.01,1,.01,.16),c('Attraction epsilon',0,2,.05,.8),c('Collision diameter',.006,.025,.001,.012),c('Thermostat strength',0,3,.05,.65)],
 init:(i,n,r)=>{const width=Math.ceil(Math.sqrt(n));return point((i%width+.5)/width*1.8-.9,(Math.floor(i/width)+.5)/width*1.8-.9,0,i%4,(r()-.5)*.15,(r()-.5)*.15,0);},
 particle:`fn update(i:u32, me0:Particle)->Particle {
 var me=me0;let own=cell(me.pos.xy);var force=vec3f(0.);let sigma=p.controls.z;
 for(var yy:i32=-1;yy<=1;yy++){for(var xx:i32=-1;xx<=1;xx++){
 let cc=own+vec2i(xx,yy);let num=neighborCount(cc);
 for(var j:u32=0u;j<num;j++){let q=neighbor(cc,j);let delta=me.pos.xyz-q.pos.xyz;let rr=length(delta);
 if(rr>.00001&&rr<sigma*2.5){let ratio=sigma/max(rr,sigma*.7);let r6=pow(ratio,6.);
 let strength=clamp(24.*p.controls.y*(2.*r6*r6-r6)/max(rr,.001),-80.,80.);
 force+=delta/rr*strength*.002;
 }}}}
 let noise=vec3f(rand(i*13u)-.5,rand(i*19u+7u)-.5,0.);
 let kinetic=dot(me.vel.xyz,me.vel.xyz);let thermostat=clamp((p.controls.x-kinetic)*p.controls.w,-1.,1.);
 var velocity=limit(me.vel.xyz+(force+me.vel.xyz*thermostat+noise*sqrt(p.controls.x)*p.controls.w*.1+pointerForce(me.pos.xyz,.5))*p.dt,.9);
 velocity.z=0.;me.pos=vec4f(me.pos.xyz+velocity*p.dt,me.pos.w);me.vel=vec4f(velocity,1.);me.aux.x=kinetic;return bounce(me);
 }`
},
{
 id:'particle-tornadoes',title:'Particle tornadoes',category:'Physics',dimension:3,
 description:'A pressure-gradient-inspired vortex entrains low particles, narrows the funnel and lifts debris. Tangential spin competes with centrifugal drift; secondary vortices orbit and gradually dissipate.',
 note:'Kinematic pressure-gradient-inspired vortex model in dimensionless units. The funnel is a particle flow, not a weather forecast or atmospheric CFD simulation.',
 controls:[c('Swirl',0,3,.1,1.5),c('Pressure gradient',0,3,.1,1.1),c('Updraft',0,2,.05,.65),c('Dissipation',.02,1,.02,.18),c('Secondary vortices',0,3,1,2)],
 init:(i,n,r)=>{const a=r()*Math.PI*2,rr=.08+Math.sqrt(r())*.7;return point(Math.cos(a)*rr,-.9+r()*1.7,Math.sin(a)*rr,i%4,0,.1,0,1,0,r(),0,1);},
 particle:`fn update(i:u32, me0:Particle)->Particle {
 var me=me0;let pos=me.pos.xyz;let height=(pos.y+1.)*.5;
 let center=vec2f(sin(p.time*.2)*.1,cos(p.time*.17)*.08);let radial=pos.xz-center;let rr=max(length(radial),.025);let n=radial/rr;
 let targetRadius=.07+height*height*.4;let tangent=vec2f(-n.y,n.x);
 let tangential=tangent*min(p.controls.x*.25/(rr+.18),1.2);
 let pressure=-n*p.controls.y*(rr-targetRadius)*2.;
 let curvature=-n*min(dot(me.vel.xz,me.vel.xz)/rr,12.);
 let centrifugal=n*min(dot(me.vel.xz,me.vel.xz)/rr,.8)*.12;
 var force=vec3f(pressure.x+curvature.x+centrifugal.x,p.controls.z*(1.-height*.35),pressure.y+curvature.y+centrifugal.y);
 force+=vec3f(tangential.x-me.vel.x,0.,tangential.y-me.vel.z)*2.;
 for(var j:i32=0;j<i32(p.extra.x);j++){
 let angle=p.time*.5+f32(j)*2.094;let satellite=vec2f(cos(angle),sin(angle))*.4;let d=radial-satellite;let radius2=dot(d,d)+.035;
 force+=vec3f(-d.y,.03,d.x)*.03/radius2;
 }
 force+=pointerForce(pos,.5);let velocity=limit((me.vel.xyz+force*p.dt)*exp(-p.controls.w*p.dt),2.);
 var position=pos+velocity*p.dt;
 if(position.y>.97||abs(position.x)>.98||abs(position.z)>.98){let angle=rand(i*23u)*6.283185;position=vec3f(cos(angle)*.65,-.95,sin(angle)*.65);}
 me.pos=vec4f(position,height*4.);me.vel=vec4f(velocity,1.);return me;
 }`
}
];

// Display encodes model state, rather than recoloring otherwise identical dynamics.
const byId=Object.fromEntries(modes.map(mode=>[mode.id,mode]));
byId['sand-and-erosion'].fieldColor=`fn fieldColor(f:vec4f)->vec4f {
 let terrain=mix(vec3f(.12,.07,.025),vec3f(.82,.66,.35),clamp(f.x,0.,1.));
 return vec4f(mix(terrain,vec3f(.08,.5,.9),clamp(f.y*6.,0.,.8)),.85);
}`;
byId['ocean-currents'].fieldColor=`fn fieldColor(f:vec4f)->vec4f {
 if(length(f.xy)<.005){return vec4f(.18,.16,.09,.9);}
 return vec4f(vec3f(.02,.12,.2)+vec3f(.04,.25,.4)*length(f.xy)+vec3f(.14,.06,.2)*clamp(abs(f.w)*10.,0.,1.),.8);
}`;
byId['fire-and-smoke'].color=`fn color(me:Particle)->vec4f {
 let t=clamp(me.vel.w,0.,1.);let smoke=vec3f(.24,.3,.4);
 let fire=mix(vec3f(1.,.08,.008),vec3f(1.,.88,.35),t);
 return vec4f(mix(smoke,fire,smoothstep(.15,.45,t)),.25+t*.4);
}`;
byId['electric-plasma'].color=`fn color(me:Particle)->vec4f {
 let rgb=select(vec3f(.2,.65,1.),vec3f(1.,.24,.12),me.pos.w<.5);
 return vec4f(rgb,.5);
}`;
byId['planet-formation'].color=`fn color(me:Particle)->vec4f {
 let mass=max(me.aux.w,0.);let t=clamp(log2(mass+1.)/8.,0.,1.);
 return vec4f(mix(vec3f(.35,.55,.88),vec3f(1.,.65,.18),t),select(.6,0.,mass<=0.));
}`;
byId['planet-formation'].radius=`fn size(me:Particle)->f32 {return clamp(pow(max(me.aux.w,0.),.333333),0.,8.);}`;
byId['sph-fluid'].color=`fn color(me:Particle)->vec4f {
 let density=clamp(me.aux.x/(max(f32(p.count)/16384.,.25)*p.controls.x),0.,2.)*.5;
 return vec4f(mix(vec3f(.1,.3,.8),vec3f(.4,.94,1.),density),.45);
}`;
byId['ferrofluid'].color=`fn color(me:Particle)->vec4f {
 return vec4f(mix(vec3f(.15,.3,.43),vec3f(.65,.88,1.),clamp(me.pos.z+.4,0.,1.)),.7);
}`;
byId['molecular-dynamics'].color=`fn color(me:Particle)->vec4f {
 let temp=clamp(me.aux.x*3.,0.,1.);
 return vec4f(mix(vec3f(.2,.7,1.),vec3f(1.,.35,.18),temp),.6);
}`;
byId['particle-tornadoes'].color=`fn color(me:Particle)->vec4f {
 let t=clamp((me.pos.y+1.)*.5,0.,1.);
 return vec4f(mix(vec3f(.8,.44,.16),vec3f(.4,.78,1.),t),.45);
}`;
