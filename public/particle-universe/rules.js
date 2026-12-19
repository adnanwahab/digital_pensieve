// Structured, bounded rule composition. User strings never become shader source.
// These dimensionless teaching models are not validated physical/biological solvers.
export const RULE_VERSION=1;
export const RULE_LAYERS=Object.freeze([
 {id:'gravity',label:'Softened gravity',group:'Physics-inspired',description:'Projected particle-mesh attraction; a coarse approximation, not exact N-body.',enabled:false,strength:.5},
 {id:'repulsion',label:'Short-range repulsion',group:'Physics-inspired',description:'A finite collision-avoidance force; no hard-sphere contact solver.',enabled:true,strength:1},
 {id:'alignment',label:'Velocity alignment',group:'Educational agents',description:'Nearby agents turn toward their neighbors’ mean velocity.',enabled:true,strength:.7},
 {id:'cohesion',label:'Local cohesion',group:'Educational agents',description:'Agents steer toward a local center of mass.',enabled:true,strength:.5},
 {id:'temperature',label:'Thermal agitation',group:'Physics-inspired',description:'Seeded stochastic velocity kicks in dimensionless units.',enabled:false,strength:.35},
 {id:'diffusion',label:'Field diffusion',group:'Physics-inspired',description:'A stable local stencil smooths resource and signal fields.',enabled:true,strength:1},
 {id:'viscosity',label:'Momentum exchange',group:'Physics-inspired',description:'Local velocity differences dissipate through neighbor coupling.',enabled:true,strength:.5},
 {id:'energy',label:'Energy and mortality',group:'Educational agents',description:'Finite energy budgets, metabolic costs and bounded lifetimes.',enabled:true,strength:1},
 {id:'resources',label:'Resource uptake',group:'Educational agents',description:'Agents seek and consume a replenishing synthetic resource field.',enabled:true,strength:1},
 {id:'reproduction',label:'Reproduction',group:'Educational agents',description:'Energetic parents transfer energy into vacant particle slots.',enabled:true,strength:.7},
 {id:'mutation',label:'Mutation on birth',group:'Educational agents',description:'New offspring can change species and inherit a bounded trait mutation.',enabled:true,strength:.2},
 {id:'communication',label:'Local communication',group:'Educational agents',description:'Agents deposit and read a diffusing synthetic signal.',enabled:true,strength:.7},
 {id:'memory',label:'Persistent memory',group:'Educational agents',description:'A bounded internal state integrates signals over a longer time.',enabled:true,strength:.8},
 {id:'cooperation',label:'Cooperation',group:'Educational agents',description:'Similar agents share surplus energy and strengthen local attraction.',enabled:false,strength:.8},
 {id:'bonding',label:'Spring-like bonding',group:'Artistic rules',description:'Same-species neighbors prefer a short rest distance; temporary soft bonds.',enabled:false,strength:.8},
 {id:'obstacles',label:'Circular obstacles',group:'Educational agents',description:'Defined circles exclude agents and steer approaching motion.',enabled:true,strength:1}
]);
const clamp=(v,min,max,fallback)=>{let n;try{n=Number(v);}catch{n=NaN;}return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;};
const defaultMatrix=n=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?-.2:Math.sin((i+1)*7+(j+1)*3)*.8));
export const DEFAULT_RULE_CONFIG=Object.freeze({version:1,name:'My particle society',species:4,dimension:2,boundary:'reflect',initialFill:.72,matrix:defaultMatrix(4),rules:Object.fromEntries(RULE_LAYERS.map(r=>[r.id,{enabled:r.enabled,strength:r.strength}])),obstacles:[{x:-.25,y:.1,radius:.12},{x:.35,y:-.2,radius:.1}]});
export function sanitizeRuleConfig(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input))input={};
 const species=Math.round(clamp(input.species,1,8,4));
 const matrix=defaultMatrix(species).map((row,i)=>row.map((fallback,j)=>clamp(input.matrix?.[i]?.[j],-2,2,fallback)));
 const rules=Object.fromEntries(RULE_LAYERS.map(layer=>{const supplied=input.rules?.[layer.id];return [layer.id,{enabled:typeof supplied?.enabled==='boolean'?supplied.enabled:layer.enabled,strength:clamp(supplied?.strength,0,3,layer.strength)}];}));
 const circles=Array.isArray(input.obstacles)?input.obstacles:DEFAULT_RULE_CONFIG.obstacles;
 const obstacles=circles.slice(0,8).filter(o=>o&&typeof o==='object').map(o=>({x:clamp(o.x,-.85,.85,0),y:clamp(o.y,-.85,.85,0),radius:clamp(o.radius,.025,.45,.12)}));
 return {version:1,name:typeof input.name==='string'?input.name.trim().slice(0,64)||'My particle society':'My particle society',species,dimension:input.dimension===3?3:2,boundary:input.boundary==='wrap'?'wrap':'reflect',initialFill:clamp(input.initialFill,.15,1,.72),matrix,rules,obstacles};
}
export function ruleHash(input){let h=2166136261;for(const char of JSON.stringify(sanitizeRuleConfig(input))){h^=char.charCodeAt(0);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');}
export function exportRuleConfig(input){return JSON.stringify({kind:'particle-universe-rules',version:RULE_VERSION,config:sanitizeRuleConfig(input)},null,2);}
export function importRuleConfig(text){if(typeof text!=='string'||text.length>100000)throw Error('Choose a rule JSON document smaller than 100 KB.');const data=JSON.parse(text);if(!data||typeof data!=='object'||Array.isArray(data))throw Error('A rule configuration must be a JSON object.');if(data.kind&&data.kind!=='particle-universe-rules')throw Error('This JSON document is not a Particle Universe rule configuration.');if(data.version!=null&&data.version!==1)throw Error('Unsupported rule configuration version.');return sanitizeRuleConfig(data.config??data);}
export function ruleTargets(input,n){if(!Number.isInteger(n)||n<64||n>1048576)throw RangeError('Rule target capacity must be an integer from64 to1048576.');const config=sanitizeRuleConfig(input),data=new Float32Array(n*4);for(let row=0;row<config.species;row++)for(let col=0;col<config.species;col++)data[(row*8+col)*4]=config.matrix[row][col];return data;}
const wgslNumber=v=>{const s=Number(v).toPrecision(8);return /[.e]/i.test(s)?s:s+'.0';};
const control=(label,min,max,step,value)=>({label,min,max,step,value});
export function buildRuleMode(input){
 const config=sanitizeRuleConfig(input),value=id=>config.rules[id].enabled?config.rules[id].strength:0;
 const constants=RULE_LAYERS.map(r=>`const R_${r.id.toUpperCase()}:f32=${wgslNumber(value(r.id))};`).join('\n')+`\nconst SPECIES:u32=${config.species}u;const WRAP:bool=${config.boundary==='wrap'};const THREE:bool=${config.dimension===3};`;
 const obstacleRules=value('obstacles')?config.obstacles.map(o=>`{let center=vec2f(${wgslNumber(o.x)},${wgslNumber(o.y)});let radius=${wgslNumber(o.radius)}*min(1.5,.5+R_OBSTACLES*.5);let d=position.xy-center;let rr=length(d);if(rr<radius+.04){let normal=safe2(d+vec2f(.00001,0.));force+=vec3f(normal*max(radius+.04-rr,0.)*R_OBSTACLES*18.,0.);}}`).join('\n'):'';
 const obstacleProjection=value('obstacles')?config.obstacles.map(o=>`{let center=vec2f(${wgslNumber(o.x)},${wgslNumber(o.y)});let radius=${wgslNumber(o.radius)}*min(1.5,.5+R_OBSTACLES*.5);let d=next.xy-center;let rr=length(d);if(rr<radius){let normal=safe2(d+vec2f(.00001,0.));next=vec3f(center+normal*(radius+.001),next.z);velocity-=vec3f(normal*min(dot(velocity.xy,normal),0.),0.);}}`).join('\n'):'';
 const gravityCode=value('gravity')?`for(var gy:i32=0;gy<16;gy++){for(var gx:i32=0;gx<16;gx++){let d=(vec2f(f32(gx),f32(gy))+.5)/8.-1.-pos;let d2=dot(d,d)+.018;acceleration+=d*coarseMass(vec2i(gx,gy))/max(f32(p.count),1.)/(d2*sqrt(d2));}}`:'';
 const field=constants+`
 fn localField(xy:vec2i)->vec4f{var cc=xy;if(WRAP){cc=(cc+vec2i(128))%vec2i(128);}return oldField(cc);}
 fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f {
 let n=localField(xy+vec2i(0,1));let s=localField(xy-vec2i(0,1));let e=localField(xy+vec2i(1,0));let w=localField(xy-vec2i(1,0));
 let lap=n.xy+s.xy+e.xy+w.xy-4.*f.xy;let dose=depositAt(k);
 let diffusion=min(.23,R_DIFFUSION*.065*p.extra.y);let step=min(p.dt*p.extra.y,.0333);
 let foodLevel=clamp(f.x+lap.x*diffusion+step*(R_RESOURCES*.08*(1.-f.x)-dose.x*.035*R_ENERGY),0.,1.);
 let signal=clamp(f.y+lap.y*diffusion+step*(dose.y*.025*R_COMMUNICATION-f.y*(.8/(1.+R_MEMORY*4.))),0.,2.);
 let pos=(vec2f(xy)+.5)/64.-1.;var acceleration=vec2f(0.);${gravityCode}
 return vec4f(foodLevel,signal,clamp(acceleration,vec2f(-8.),vec2f(8.)));
 }`;
 const particle=constants+`
 fn interaction(a:u32,b:u32)->f32{return targets[min(a,7u)*8u+min(b,7u)].x;}
 fn childSlot(parent:u32)->u32 {let offset=(p.frame*17u+137u)%p.count;return (parent+p.count-offset)%p.count;}
 fn birthChance(parent:u32)->bool {let candidate=src[parent];return R_ENERGY>0.&&R_REPRODUCTION>0.&&candidate.aux.w>0.&&candidate.vel.w>1.5&&src[childSlot(parent)].aux.w<=0.&&rand(parent*193u+71u)<min(.9,R_REPRODUCTION*p.dt*.65);}
 fn update(i:u32, me0:Particle)->Particle {
 var me=me0;
 if(R_ENERGY>0.&&me.aux.w<=0.){
 let parent=(i+(p.frame*17u+137u)%p.count)%p.count;
 if(birthChance(parent)){let ancestor=src[parent];let angle=rand(i*13u+2u)*6.283185;let delta=vec3f(cos(angle),sin(angle),select(0.,rand(i*5u)-.5,THREE))*.018;
 var species=ancestor.pos.w;if(rand(i*31u)<R_MUTATION*.12){species=f32(hash(i+p.frame*13u)%SPECIES);}
 me.pos=vec4f(clamp(ancestor.pos.xyz+delta,vec3f(-.96),vec3f(.96)),species);me.vel=vec4f(ancestor.vel.xyz*.7,.55);
 me.aux=vec4f(ancestor.aux.x,clamp(ancestor.aux.y+(rand(i*29u)-.5)*R_MUTATION*.3,.05,.95),0.,1.);
 }return me;
 }
 let position=me.pos.xyz;let velocity0=me.vel.xyz;let own=cell(position.xy);let radius=p.controls.y;
 var separation=vec3f(0.);var alignment=vec3f(0.);var center=vec3f(0.);var matrixForce=vec3f(0.);var bondForce=vec3f(0.);var neighborState=0.;var surplus=0.;var close=0.;
 for(var yy:i32=-2;yy<=2;yy++){for(var xx:i32=-2;xx<=2;xx++){
 var cc=own+vec2i(xx,yy);if(WRAP){cc=(cc+vec2i(64))%vec2i(64);}let howMany=neighborCount(cc);
 for(var j:u32=0u;j<howMany;j++){let q=neighbor(cc,j);if(q.aux.w<=0.){continue;}var delta=q.pos.xyz-position;if(WRAP){delta-=round(delta*.5)*2.;}let rr=length(delta);
 if(rr>.00001&&rr<radius){let unit=delta/rr;let weight=1.-rr/radius;let influence=interaction(u32(me.pos.w),u32(q.pos.w));
 separation-=unit*max(.022-rr,0.)/.022;matrixForce+=unit*influence*weight;
 alignment+=q.vel.xyz;center+=delta;neighborState+=q.aux.x;close+=1.;surplus+=q.vel.w-me.vel.w;
 if(q.pos.w==me.pos.w){bondForce+=unit*(rr-.028)*R_BONDING*weight*6.;matrixForce+=unit*weight*R_COOPERATION*(.2+q.aux.x)*.3;}
 }}}}
 var force=separation*R_REPULSION*.5+matrixForce*.09+bondForce;
 if(close>0.){force+=(alignment/close-velocity0)*(R_ALIGNMENT+R_VISCOSITY*.5)+(center/close)*R_COHESION*4.;}
 let field=sampleField(position.xy);force+=vec3f(field.zw,-position.z*.25)*R_GRAVITY;
 if(R_RESOURCES>0.){let d=.022;let gradient=vec2f(sampleField(position.xy+vec2f(d,0.)).x-sampleField(position.xy-vec2f(d,0.)).x,sampleField(position.xy+vec2f(0.,d)).x-sampleField(position.xy-vec2f(0.,d)).x);force+=vec3f(gradient,0.)*R_RESOURCES*(.3+max(0.,1.-me.vel.w))*3.;}
 ${obstacleRules}
 force+=pointerForce(position,1.2);
 let noise=vec3f(rand(i*11u)-.5,rand(i*17u+3u)-.5,select(0.,rand(i*19u)-.5,THREE));
 var velocity=velocity0+force*p.dt*p.controls.x+noise*sqrt(max(p.dt,0.))*R_TEMPERATURE*p.extra.x*.16;
 velocity=limit(velocity*exp(-(.08+R_VISCOSITY*.2)*p.controls.z*p.dt),.8);
 if(!THREE){velocity.z=0.;}
 var next=position+velocity*p.dt;${obstacleProjection}
 if(WRAP){next=wrap(next);}else{for(var axis:u32=0u;axis<3u;axis++){if(abs(next[axis])>.975){next[axis]=clamp(next[axis],-.975,.975);velocity[axis]=-velocity[axis]*.7;}}}
 var energy=me.vel.w;
 if(R_ENERGY>0.){energy+=p.dt*p.controls.w*(field.x*R_RESOURCES*(.45+me.aux.y*.5)-R_ENERGY*(.16+length(velocity)*.16));if(close>0.){energy+=clamp(surplus/close,-.5,.5)*R_COOPERATION*p.dt*.1;}if(birthChance(i)){energy-=.55;}me.aux.z+=p.dt*p.controls.w;if(me.aux.z>16.+me.aux.y*32.){energy-=p.dt;}}
 let signal=clamp((field.y+select(0.,neighborState/max(close,1.)*.5,close>0.))*R_COMMUNICATION,0.,1.);
 let memoryRate=select(8.,1./(1.+R_MEMORY*5.),R_MEMORY>0.);me.aux.x=mix(me.aux.x,signal,1.-exp(-memoryRate*p.dt));
 me.pos=vec4f(next,me.pos.w);me.vel=vec4f(velocity,clamp(energy,0.,3.));if(R_ENERGY>0.&&energy<=0.){me.aux.w=0.;me.vel.w=0.;}
 return me;
 }`;
 return {id:'rule-universe-'+ruleHash(config),title:config.name,category:'Rule editor',number:0,dimension:config.dimension,module:'rules',config,
 description:'Compose local forces, species interactions, diffusing fields and synthetic life cycles. Each enabled layer changes the GPU update rules; inspect population, energy, state and species histograms as patterns form.',
 note:'A dimensionless educational composition. Gravity is projected particle-mesh; repulsion, agitation and momentum exchange are physics-inspired approximations. Reproduction, communication, memory, cooperation and species attraction are synthetic rules, not predictions. Neighbor bins sample at most32 agents per cell; 25 cells are inspected. Directed matrix entries need not conserve momentum.',
 classifications:RULE_LAYERS.filter(r=>config.rules[r.id].enabled).map(r=>({rule:r.id,label:r.group,description:r.description})),
 controls:[control('Force gain',0,2,.05,1),control('Sensing radius',.025,.07,.001,.055),control('Damping gain',0,3,.05,1),control('Life timescale',.1,2,.05,1),control('Agitation gain',0,2,.05,1),control('Field timescale',.1,2,.05,1)],
 init:(i,n,r)=>{const alive=value('energy')===0||r()<config.initialFill;const angle=r()*Math.PI*2,rad=Math.sqrt(r())*.85,species=i%config.species;return [Math.cos(angle)*rad,Math.sin(angle)*rad,config.dimension===3?(r()-.5)*.7:0,species,(r()-.5)*.14,(r()-.5)*.14,config.dimension===3?(r()-.5)*.1:0,alive?.9+r()*.5:0,alive?r()*.25:0,.25+r()*.5,0,alive?1:0];},
 fieldInit:(x,y)=>[Math.max(.15,Math.min(1,.6+.25*Math.sin(x*.07)*Math.cos(y*.06))),0,0,0],
 deposit:constants+`fn contribution(me:Particle)->vec4f {return vec4f(select(0.,.3,me.aux.w>0.),select(0.,me.aux.x+.1,me.aux.w>0.),0.,0.);}`,
 field,particle,
 color:`fn color(me:Particle)->vec4f {let phase=me.pos.w*.84;let rgb=.53+.43*cos(vec3f(0.,2.1,4.2)+phase);return vec4f(rgb*(.65+.35*clamp(me.vel.w,0.,1.)),select(0.,.6,me.aux.w>0.));}`,
 fieldStyle:value('resources')||value('communication')?'universe':null,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f {return vec4f(vec3f(.015,.025,.045)+vec3f(.015,.055,.025)*f.x+vec3f(.045,.015,.08)*clamp(f.y,0.,1.),.9);}`,
 metrics:{state:'Signal memory',energy:'Mean energy',trait:'Inherited trait'},matrix:()=>config.matrix.map(row=>row.slice())};
}
