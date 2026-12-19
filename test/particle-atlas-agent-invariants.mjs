// Actual GPU readback assessments. These do not simulate or substitute for WGSL.
// Inputs are the 48-byte particle records and (where used) 128² vec4 field buffers.
const ids = new Set(['boids-flocking','artificial-life','neural-particle-brain','predator-prey','nanomachine-construction','social-consensus','crowd-evacuation','ecosystem-food-web','swarm-robotics','immune-system-agents']);
const mean = a => a.length ? a.reduce((x,y)=>x+y,0)/a.length : 0;
const variance = a => {const m=mean(a);return mean(a.map(v=>(v-m)**2));};
const records = a => Array.from({length:a.length/12},(_,i)=>Array.from(a.slice(i*12,i*12+12)));
const length = v => Math.hypot(...v);
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const speed = a => Math.hypot(a[4],a[5],a[6]);
const delta = (a,b,k) => mean(a.map((v,i)=>Math.abs(v[k]-b[i][k])));
const fieldMean = (a,k) => {let sum=0;for(let i=k;i<a.length;i+=4)sum+=a[i];return sum/(a.length/4);};
const fieldChange = (a,b,k) => {let sum=0;for(let i=k;i<a.length;i+=4)sum+=Math.abs(a[i]-b[i]);return sum/(a.length/4);};
function localAlignment(r){
 const bins=new Map();const key=(x,y)=>x+64*y;
 for(let i=0;i<r.length;i++){const x=Math.max(0,Math.min(63,Math.floor((r[i][0]+1)*32))),y=Math.max(0,Math.min(63,Math.floor((r[i][1]+1)*32)));const k=key(x,y);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(i);}
 let sum=0,n=0;for(let i=0;i<r.length;i+=2){const a=r[i],s=speed(a);if(s<1e-6)continue;const x=Math.max(0,Math.min(63,Math.floor((a[0]+1)*32))),y=Math.max(0,Math.min(63,Math.floor((a[1]+1)*32)));
  for(let y1=Math.max(0,y-1);y1<=Math.min(63,y+1);y1++)for(let x1=Math.max(0,x-1);x1<=Math.min(63,x+1);x1++)for(const j of bins.get(key(x1,y1))||[]){if(j<=i)continue;const b=r[j],bs=speed(b);if(bs<1e-6||distance(a,b)>.07)continue;sum+=(a[4]*b[4]+a[5]*b[5]+a[6]*b[6])/(s*bs);n++;}
 }return {alignment:n?sum/n:0,pairs:n};
}
function dockingPoint(i,n,shape){
 const u=(i+.5)/n,angle=i*2.39996323,z=1-2*u,r=Math.sqrt(Math.max(0,1-z*z));
 if(shape===1){const face=i%6,side=Math.max(2,Math.floor(Math.sqrt(n/6))),q=Math.floor(i/6),uv=[(q%side)/(side-1)*1.25-.625,(Math.floor(q/side)%side)/(side-1)*1.25-.625];
  if(face<2)return [face===1?.625:-.625,...uv];if(face<4)return [uv[0],face===3?.625:-.625,uv[1]];return [...uv,face===5?.625:-.625];}
 if(shape===2){const a=u*Math.PI*8;return [Math.cos(a)*.4,(u-.5)*1.6,Math.sin(a)*.4];}
 if(shape===3){const x=u*1.6-.8,lane=(i%5)/4-.5;return [x,.35*Math.cos(x*2)-.25,lane*.55];}
 return [r*Math.cos(angle)*.67,z*.67,r*Math.sin(angle)*.67];
}

export function assessAgents(id,{initial,final,fieldInitial,fieldFinal,controls=[],steps=180}){
 if(!ids.has(id))return {passed:true,checks:[]};
 const checks=[];const check=(name,passed,value,expected)=>checks.push({name,passed:Boolean(passed),value,expected});
 if(!initial?.length||initial.length!==final?.length||initial.length%12){return {passed:false,checks:[{name:'Full particle readback',passed:false,value:[initial?.length,final?.length],expected:'matching 48-byte records'}]};}
 const a=records(initial),b=records(final),n=a.length,t=steps/60;
 const control=(i,fallback)=>Number.isFinite(controls[i])?controls[i]:fallback;
 const fieldReady=fieldInitial?.length===65536&&fieldFinal?.length===65536;
 let recommendedSteps;
 if(id==='boids-flocking'){
  const before=localAlignment(a),after=localAlignment(b);check('Local velocity alignment emerges',after.pairs>10&&after.alignment>before.alignment+.025,{before:before.alignment,after:after.alignment,pairs:after.pairs},'local heading correlation increases by >0.025');
  const radius=control(3,.16),inside=r=>r.filter(v=>Math.hypot(v[0]-.22,v[1]-.03)<radius*.85).length,old=inside(a),now=inside(b);
  check('Flock vacates the obstacle',now<Math.max(1,old*.65),{initial:old,final:now},'interior occupancy falls by at least 35%');
  check('Finite bounded flock speeds',b.every(v=>speed(v)>=.070&&speed(v)<=.481),{min:Math.min(...b.map(speed)),max:Math.max(...b.map(speed))},'speed stays in [0.070,0.481], including boundary damping');
 }
 if(id==='artificial-life'){
  const born=b.filter((v,i)=>a[i][11]===0&&v[11]>0),dead=b.filter((v,i)=>a[i][11]>0&&v[11]===0);
  check('Offspring occupy vacant slots',born.length>0,{born:born.length,deaths:dead.length},'at least one GPU birth');
  check('Inherited traits are bounded and variable',born.every(v=>v[9]>=.099&&v[9]<=1.501)&&variance(b.filter(v=>v[11]>0).map(v=>v[9]))>.001,{variance:variance(b.filter(v=>v[11]>0).map(v=>v[9])),born:born.length},'viable trait variance and all newborn traits in [0.1,1.5]');
  check('Foraging changes energy budgets',delta(a,b,7)>.025,delta(a,b,7),'mean absolute energy change >0.025');
  check('Living flag follows energy',b.every(v=>(v[7]>0)===(v[11]>0)),b.filter(v=>(v[7]>0)!==(v[11]>0)).length,'zero inconsistent living records');
  check('Resources are consumed and replenished on the field',fieldReady&&fieldChange(fieldInitial,fieldFinal,0)>1e-4,fieldReady?fieldChange(fieldInitial,fieldFinal,0):null,'field concentration changes');
  if(!dead.length&&steps<2400)recommendedSteps=2400;
 }
 if(id==='neural-particle-brain'){
  const newSpikes=b.filter((v,i)=>a[i][7]===0&&(v[7]>.05||v[10]>.01)).length;
  check('Previously quiet nodes activate',newSpikes>0,newSpikes,'at least one newly firing or refractory neuron');
  check('Plastic synaptic gains change within bounds',delta(a,b,9)>1e-4&&b.every(v=>v[9]>=.149&&v[9]<=2.001),{gainChange:delta(a,b,9),min:Math.min(...b.map(v=>v[9])),max:Math.max(...b.map(v=>v[9]))},'bounded nonzero gain adaptation');
  check('Voltage evolves without moving neural sites',delta(a,b,8)>.002&&mean(a.map((v,i)=>distance(v,b[i])))<1e-7,{voltageChange:delta(a,b,8),siteDrift:mean(a.map((v,i)=>distance(v,b[i])))},'changing membrane potentials at stationary sites');
  if(!newSpikes&&steps<600)recommendedSteps=600;
 }
 if(id==='predator-prey'){
  const prey=b.filter(v=>v[3]<.5&&v[11]>0),hunters=b.filter(v=>v[3]>.5&&v[11]>0);
  const killed=b.filter((v,i)=>a[i][3]<.5&&a[i][11]>0&&v[11]===0).length;
  const fed=b.filter((v,i)=>v[3]>.5&&v[7]>a[i][7]+.1).length;
  check('Predators capture living prey',killed>0,killed,'at least one initially living prey becomes vacant');
  check('Hunters gain energy from feeding',fed>0,fed,'at least one hunter gains >0.1 energy');
  check('Both populations move while surviving',prey.length>0&&hunters.length>0&&mean(prey.map(speed))>.015&&mean(hunters.map(speed))>.025,{prey:prey.length,hunters:hunters.length,preySpeed:mean(prey.map(speed)),hunterSpeed:mean(hunters.map(speed))},'moving, nonempty predator and prey populations');
  check('Prey regrow into vacant capacity',b.some((v,i)=>a[i][11]===0&&v[3]<.5&&v[11]>0),b.filter((v,i)=>a[i][11]===0&&v[3]<.5&&v[11]>0).length,'at least one offspring');
 }
 if(id==='nanomachine-construction'){
  const shape=Math.round(control(0,0)),before=mean(a.map((v,i)=>distance(v,dockingPoint(i,n,shape)))),after=mean(b.map((v,i)=>distance(v,dockingPoint(i,n,shape)))),docked=b.filter(v=>v[8]>.5).length;
  check('Distributed workers approach their assigned 3D structure',after<before*.65,{initialError:before,finalError:after},'target error decreases by at least 35%');
  check('Some workers dock and report measurable progress',docked>0,{docked,fraction:docked/n},'nonzero completed docking tasks');
  check('Built target retains depth',variance(b.map(v=>v[2]))>.002,variance(b.map(v=>v[2])),'non-flat spatial structure');
  if(!docked&&steps<600)recommendedSteps=600;
 }
 if(id==='social-consensus'){
  const stubborn=b.filter((v,i)=>a[i][9]<control(2,.08)),moving=b.filter((v,i)=>a[i][9]>=control(2,.08));
  const fixedError=Math.max(0,...b.map((v,i)=>a[i][9]<control(2,.08)?Math.abs(v[8]-a[i][8]):0));
  const groupVar=r=>mean(Array.from({length:6},(_,s)=>variance(r.filter(v=>v[3]===s).map(v=>v[8]))));
  check('Bounded confidence keeps opinions in range',b.every(v=>v[8]>=-1.0001&&v[8]<=1.0001),[Math.min(...b.map(v=>v[8])),Math.max(...b.map(v=>v[8]))],'opinions stay in [−1,1]');
  check('Stubborn agents retain initial opinions',stubborn.length>0&&fixedError<1e-5,{stubborn:stubborn.length,maxOpinionDrift:fixedError},'stubborn opinions remain fixed');
  check('Community influence reduces within-group disagreement',groupVar(b)<groupVar(a)*.97,{initialVariance:groupVar(a),finalVariance:groupVar(b),reconsidering:moving.length},'within-community opinion variance falls by >3%');
 }
 if(id==='crowd-evacuation'){
  const escaped=b.filter(v=>v[8]>.5),remaining=b.filter(v=>v[8]<.5),initialDistance=mean(a.map(v=>Math.hypot(1-v[0],(v[3]>.5?.43:-.43)-v[1]))),finalDistance=mean(b.map(v=>Math.hypot(1-v[0],(v[3]>.5?.43:-.43)-v[1])));
  check('Agents pass the bottleneck and exit',escaped.length>0,escaped.length,'at least one exit recorded on the GPU');
  check('Exit times and active flags are coherent',escaped.every(v=>v[10]>0&&v[10]<=t+.1&&v[11]===0&&v[7]===0)&&remaining.every(v=>v[11]===1),{exits:escaped.length,meanTime:mean(escaped.map(v=>v[10])),remaining:remaining.length},'exited agents have timestamps and no active mass');
  check('Goal seeking reduces distance to exits',finalDistance<initialDistance*.9,{initial:initialDistance,final:finalDistance},'mean goal distance drops by >10%');
  if(!escaped.length&&steps<600)recommendedSteps=600;
 }
 if(id==='ecosystem-food-web'){
  const perGroup=Array.from({length:4},(_,s)=>({species:s,initial:a.filter(v=>v[3]===s&&v[11]>0).length,final:b.filter(v=>v[3]===s&&v[11]>0).length,energyChange:mean(b.map((v,i)=>v[3]===s?Math.abs(v[7]-a[i][7]):null).filter(v=>v!==null))}));
  check('All four trophic budgets evolve',perGroup.every(g=>g.initial>0&&g.energyChange>.005),perGroup,'nonzero energy changes in plants, grazers, predators, decomposers');
  const deaths=b.filter((v,i)=>a[i][11]>0&&v[11]===0).length,births=b.filter((v,i)=>a[i][11]===0&&v[11]>0).length;
  check('Feeding, mortality and births change population slots',deaths>0&&births>0,{births,deaths},'both births and mortality observed');
  check('Nutrient uptake and detritus recycling change separate field channels',fieldReady&&fieldChange(fieldInitial,fieldFinal,0)>1e-5&&fieldMean(fieldFinal,1)>1e-5,fieldReady?{nutrientChange:fieldChange(fieldInitial,fieldFinal,0),detritus:fieldMean(fieldFinal,1)}:null,'nutrient uptake plus a nonzero detritus pool');
 }
 if(id==='swarm-robotics'){
  check('Decentralized inspection creates coverage',fieldReady&&fieldMean(fieldFinal,0)>fieldMean(fieldInitial,0)+.01,fieldReady?{initial:fieldMean(fieldInitial,0),final:fieldMean(fieldFinal,0)}:null,'coverage field increases by >0.01');
  check('Robots sense the coverage they created',mean(b.map(v=>v[8]))>.01,mean(b.map(v=>v[8])),'nonzero local inspection state');
  const radius=control(4,.17),inside=r=>r.filter(v=>Math.hypot(v[0],v[1])<radius*.8).length,old=inside(a),now=inside(b);
  check('Local sensing and avoidance clear the obstacle',now<Math.max(1,old*.7),{initial:old,final:now},'obstacle occupancy decreases by >30%');
  check('Robots continue inspecting rather than freezing',mean(b.map(speed))>.015,mean(b.map(speed)),'ongoing distributed movement');
 }
 if(id==='immune-system-agents'){
  const patrol=b.filter(v=>v[3]>.5&&v[3]<1.5),hosts=b.filter(v=>v[3]>1.5),cleared=b.filter((v,i)=>a[i][3]<.5&&a[i][11]>0&&v[11]===0).length;
  const infectedChanged=mean(b.map((v,i)=>v[3]>1.5?Math.abs(v[8]-a[i][8]):null).filter(v=>v!==null));
  check('Host infection changes after local exposure',infectedChanged>.001,{hostStateChange:infectedChanged,infectedHosts:hosts.filter(v=>v[8]>.05).length},'nonzero infection or recovery in hosts');
  check('Patrol agents recognize invaders',patrol.some(v=>v[8]>.05),{activated:patrol.filter(v=>v[8]>.05).length},'at least one recognized-threat response');
  check('Activated patrols acquire bounded memory-like traits',mean(patrol.map(v=>v[9]))>1e-5&&patrol.every(v=>v[9]>=0&&v[9]<=1.0001),mean(patrol.map(v=>v[9])),'nonzero bounded learned trait');
  check('Recognition leads to actual pathogen clearance',cleared>0,cleared,'at least one initially active pathogen cleared');
  check('Infected agents produce an alarm field',fieldReady&&fieldMean(fieldFinal,0)>1e-5,fieldReady?fieldMean(fieldFinal,0):null,'nonzero cytokine-like alarm field');
  if(!cleared&&steps<900)recommendedSteps=900;
 }
 return {passed:checks.every(c=>c.passed),checks,...(recommendedSteps?{recommendedSteps}:{}),steps};
}
