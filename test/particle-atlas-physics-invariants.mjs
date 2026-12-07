// Pure, mechanism-specific assessment of actual GPU state readbacks.
// Particle records: xyz/species, velocity xyz/temperature, state/trait/age/mass.
// Field records: four float channels per cell,128² cells. No browser dependencies.
export const physicsIds = new Set(['n-body-gravity','sph-fluid','galactic-collisions','ferrofluid','sand-and-erosion','fire-and-smoke','electric-plasma','planet-formation','ocean-currents','molecular-dynamics','particle-tornadoes']);
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
const variance=a=>{const m=mean(a);return mean(a.map(x=>(x-m)**2));};
const rms=a=>Math.sqrt(mean(a.map(x=>x*x)));
const particleValues=(a,fn)=>Array.from({length:a.length/12},(_,i)=>fn(a,i*12,i));
const fieldValues=(a,channel)=>Array.from({length:a.length/4},(_,i)=>a[i*4+channel]);
const mass=a=>particleValues(a,(v,i)=>v[i+11]).reduce((s,x)=>s+x,0);
const velocitySquared=(v,i)=>v[i+4]**2+v[i+5]**2+v[i+6]**2;
const angularMomentum=a=>mean(particleValues(a,(v,i)=>(v[i]*v[i+5]-v[i+1]*v[i+4])*v[i+11]));
function group(a,species){const rows=[];for(let i=0;i<a.length;i+=12)if(a[i+3]===species&&a[i+11]>0)rows.push(i);return rows;}
function groupCenter(a,rows){return [0,1,2].map(j=>mean(rows.map(i=>a[i+j])));}
function distance(a,b){return Math.hypot(...a.map((x,i)=>x-b[i]));}
function covarianceTrace(a,rows){const center=groupCenter(a,rows);return mean(rows.map(i=>(a[i]-center[0])**2+(a[i+1]-center[1])**2+(a[i+2]-center[2])**2));}
function nearestDistances(a){
 const bins=new Map();const key=(x,y)=>x+','+y;const cell=v=>Math.floor((v+1)*32);
 for(let i=0;i<a.length;i+=12){const x=cell(a[i]),y=cell(a[i+1]),k=key(x,y);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(i);}
 const ds=[],stride=Math.max(1,Math.floor(a.length/12/2048));
 for(let i=0;i<a.length;i+=12*stride){let best=Infinity;const x=cell(a[i]),y=cell(a[i+1]);for(let yy=-2;yy<=2;yy++)for(let xx=-2;xx<=2;xx++)for(const j of bins.get(key(x+xx,y+yy))||[])if(j!==i)best=Math.min(best,Math.hypot(a[i]-a[j],a[i+1]-a[j+1],a[i+2]-a[j+2]));if(Number.isFinite(best))ds.push(best);}
 return ds;
}
export function assessPhysics(id,{initial,final,fieldInitial=[],fieldFinal=[],controls=[],steps=180}={}){
 if(!physicsIds.has(id))return {passed:false,checks:[{name:'recognized physics mode',passed:false,measured:id}]};
 const checks=[];
 const check=(name,passed,measured,expected)=>checks.push({name,passed:Boolean(passed),measured,expected});
 if(!initial?.length||!final?.length||initial.length!==final.length||final.length%12){return {passed:false,checks:[{name:'complete paired GPU particle readbacks',passed:false}]};}
 const n=final.length/12,initialMass=mass(initial),finalMass=mass(final),massError=Math.abs(initialMass-finalMass);
 check('represented mass conserved',massError<=Math.max(.001,initialMass*1e-6),{initial:initialMass,final:finalMass,error:massError},'relative error ≤1e-6');
 check('particle state finite',Array.from(final).every(Number.isFinite),final.length,'all values finite');
 if(['n-body-gravity','galactic-collisions','ferrofluid','sand-and-erosion','ocean-currents'].includes(id)){
  check('complete finite GPU field readback',fieldFinal.length===65536&&Array.from(fieldFinal).every(Number.isFinite),fieldFinal.length,'128×128×4 finite values');
  if(fieldFinal.length!==65536)return {passed:false,checks};
 }
 switch(id){
 case 'n-body-gravity':{
  let inward=0,force2=0;for(let k=0;k<16384;k++){const x=(k%128+.5)/64-1,y=(Math.floor(k/128)+.5)/64-1,ax=fieldFinal[k*4],ay=fieldFinal[k*4+1];inward-=x*ax+y*ay;force2+=ax*ax+ay*ay;}
  inward/=16384;force2/=16384;
  check('self-generated mesh gravity converges inward',inward>1e-3,inward,'mean −r·a >0.001');
  check('spatial mesh acceleration nonzero',force2>1e-4,force2,'mean |a|² >0.0001');
  const momentum=angularMomentum(final);check('orbital angular motion retained',Math.abs(momentum)>1e-5,momentum,'nonzero mass-weighted angular momentum');
  break;
 }
 case 'sph-fluid':{
  const densities=particleValues(final,(v,i)=>v[i+8]),pressures=particleValues(final,(v,i)=>v[i+9]);
  check('smoothing kernel computes positive nonuniform density',mean(densities)>1.01&&variance(densities)>1e-4,{mean:mean(densities),variance:variance(densities)},'density >self contribution and spatial variance');
  check('compression produces pressure',Math.max(...pressures)>1e-4,{max:Math.max(...pressures),mean:mean(pressures)},'positive pressure in crowded fluid');
  const y0=mean(particleValues(initial,(v,i)=>v[i+1])),y1=mean(particleValues(final,(v,i)=>v[i+1]));
  check('gravity settles the free surface',!(controls[3]>0)||y1<y0-.01,{initialY:y0,finalY:y1},'lower center of mass under gravity');
  break;
 }
 case 'galactic-collisions':{
  const a0=group(initial,1),b0=group(initial,3),a1=group(final,1),b1=group(final,3);
  const separation0=distance(groupCenter(initial,a0),groupCenter(initial,b0)),separation1=distance(groupCenter(final,a1),groupCenter(final,b1));
  check('two disk centers undergo an encounter',Math.abs(separation1-separation0)>.01,{initial:separation0,final:separation1},'center separation changes by >0.01');
  const extent0=(covarianceTrace(initial,a0)+covarianceTrace(initial,b0))*.5,extent1=(covarianceTrace(final,a1)+covarianceTrace(final,b1))*.5;
  check('tidal force deforms stellar disks',Math.abs(extent1-extent0)>extent0*.01,{initial:extent0,final:extent1},'>1% change in disk spatial second moment');
  const z=rms(particleValues(final,(v,i)=>v[i+2]));check('inclined stellar disks retain 3D extent',z>.005,z,'RMS z >0.005');
  break;
 }
 case 'ferrofluid':{
  let peaks=0,max=-Infinity;for(let y=1;y<127;y++)for(let x=1;x<127;x++){const k=y*128+x,h=fieldFinal[k*4];max=Math.max(max,h);if(h>.005&&h>fieldFinal[(k-1)*4]&&h>fieldFinal[(k+1)*4]&&h>fieldFinal[(k-128)*4]&&h>fieldFinal[(k+128)*4])peaks++;}
  check('normal-field instability forms local surface peaks',peaks>=3&&max>.01,{peaks,max},'at least3 raised local maxima');
  const z0=variance(particleValues(initial,(v,i)=>v[i+2])),z1=variance(particleValues(final,(v,i)=>v[i+2]));
  check('magnetic surface has 3D height relief',z1>Math.max(z0*1.05,1e-4),{initialVariance:z0,finalVariance:z1},'height variance grows above the flat starting slab');
  break;
 }
 case 'sand-and-erosion':{
  if(fieldInitial.length!==65536){check('initial terrain readback supplied',false,fieldInitial.length,65536);break;}
  const h0=fieldValues(fieldInitial,0),h1=fieldValues(fieldFinal,0),absoluteChange=mean(h1.map((x,i)=>Math.abs(x-h0[i]))),netLoss=mean(h0)-mean(h1);
  check('terrain height evolves through erosion and talus flux',absoluteChange>1e-5,absoluteChange,'mean absolute height change >1e-5');
  check('water erodes represented terrain',!(controls[1]>0)||netLoss>1e-6,netLoss,'net mean terrain loss >1e-6 when erosion is enabled');
  const sediment=mean(particleValues(final,(v,i)=>v[i+8]));check('water parcels carry sediment',sediment>1e-6,sediment,'positive carried sediment');
  check('terrain remains bounded',Math.min(...h1)>=.0199&&Math.max(...h1)<=1.0001,{min:Math.min(...h1),max:Math.max(...h1)},'[0.02,1]');break;
 }
 case 'fire-and-smoke':{
  const fuel=particleValues(final,(v,i)=>v[i+8]),heat=particleValues(final,(v,i)=>v[i+7]),minFuel=Math.min(...fuel);
  check('ignition consumes fuel',minFuel<.99,{minFuel,meanFuel:mean(fuel)},'some fuel consumed');
  check('thermal plume contains different temperatures',variance(heat)>1e-4&&Math.max(...heat)>.2,{variance:variance(heat),max:Math.max(...heat)},'coexisting hot and cooling tracers');
  const y0=mean(particleValues(initial,(v,i)=>v[i+1])),y1=mean(particleValues(final,(v,i)=>v[i+1]));check('buoyancy lifts the plume',y1>y0+.03,{initialY:y0,finalY:y1},'plume center rises >0.03');
  const radius=controls[4]??.13,minObstacle=Math.min(...particleValues(final,(v,i)=>Math.hypot(v[i]-.18,v[i+1]+.05,v[i+2])));
  check('smoke respects the obstacle',radius===0||minObstacle>=radius-.001,{radius,minDistance:minObstacle},'no tracers inside sphere');break;
 }
 case 'electric-plasma':{
  const unchanged=particleValues(final,(v,i)=>v[i+3]===initial[i+3]).every(Boolean);check('charge signs conserved',unchanged,n,'species label unchanged for every charge');
  const signedDX=mean(particleValues(final,(v,i)=>((v[i+3]<.5)?1:-1)*(v[i]-initial[i])));
  check('electric field separates opposite charges',Math.abs(controls[0]??.25)<1e-6||Math.abs(signedDX)>1e-3,signedDX,'charge-weighted displacement >0.001');
  const transverse=mean(particleValues(final,(v,i)=>v[i+5]-initial[i+5]));
  check('magnetic field bends the charged flow',Math.abs((controls[0]??.25)*(controls[1]??1.4))<1e-6||Math.abs(transverse)>1e-3,transverse,'nonzero mean transverse drift under E×B');break;
 }
 case 'planet-formation':{
  const masses=particleValues(final,(v,i)=>v[i+11]),active=masses.filter(x=>x>0).length,maxMass=Math.max(...masses);
  check('collisions accrete multiple dust parcels',!(controls[1]>0)||(active<n&&maxMass>1),{initialBodies:n,active,maxMass},'fewer active bodies and mass >1 while total mass is conserved');
  check('remaining bodies retain orbital angular momentum',Math.abs(angularMomentum(final))>1e-4,angularMomentum(final),'nonzero mass-weighted orbital rotation');break;
 }
 case 'ocean-currents':{
  const vx=fieldValues(fieldFinal,0),vy=fieldValues(fieldFinal,1),curl=fieldValues(fieldFinal,3);
  check('forced current transports fluid',mean(vx)>.01,mean(vx),'positive mean downstream velocity');
  check('obstacle wake has transverse shear',rms(vy)>1e-3,rms(vy),'RMS transverse velocity >0.001');
  const positive=curl.filter(x=>x>1e-4).length,negative=curl.filter(x=>x< -1e-4).length;
  check('wake develops counter-rotating vorticity',positive>10&&negative>10,{positive,negative,rms:rms(curl)},'positive and negative curl regions');
  const radius=controls[3]??.17,time=steps/60,cy=Math.sin(time*.5)*(controls[4]??.14),minDistance=Math.min(...particleValues(final,(v,i)=>Math.hypot(v[i]+.35,v[i+1]-cy)));
  check('floating tracers avoid the island',minDistance>=radius-.015,{radius,minDistance},'no tracers significantly inside the island');break;
 }
 case 'molecular-dynamics':{
  const kinetic=particleValues(final,velocitySquared),temperature=mean(kinetic),recorded=mean(particleValues(final,(v,i)=>v[i+8]));
  check('kinetic temperature measured from particle velocities',temperature>1e-5&&temperature<=.811,{kinetic:temperature,recorded},'positive finite temperature below the speed bound');
  const nearest=nearestDistances(final),sigma=controls[2]??.012,nearWell=nearest.filter(x=>x>=sigma*.65&&x<=sigma*1.8).length/Math.max(nearest.length,1);
  check('interacting molecules occupy the Lennard-Jones neighborhood',nearWell>.02,{fraction:nearWell,sigma,sampled:nearest.length},'>2% sampled nearest neighbors within the attractive/core scale');break;
 }
 case 'particle-tornadoes':{
  const swirl=mean(particleValues(final,(v,i)=>v[i]*v[i+6]-v[i+2]*v[i+4])),updraft=mean(particleValues(final,(v,i)=>v[i+5]));
  check('vortex carries coherent angular momentum',!(controls[0]>0)||swirl>.003,swirl,'positive xz angular momentum >0.003');
  check('entrained debris has an updraft',!(controls[2]>0)||updraft>.02,updraft,'mean upward speed >0.02');
  const spread=variance(particleValues(final,(v,i)=>v[i+1])),radial=rms(particleValues(final,(v,i)=>Math.hypot(v[i],v[i+2])));
  check('vortex occupies a bounded 3D funnel volume',spread>.01&&radial>.04&&radial<.9,{heightVariance:spread,radialRms:radial},'vertical extent and bounded radial circulation');break;
 }
 }
 return {passed:checks.every(c=>c.passed),checks};
}
