// Twenty additional governing systems. Fields are simulated on WebGPU, not animated
// previews. Sharing a stencil or lattice sampler does not share a reaction rule.
const c=(label,min,max,step,value)=>({label,min,max,step,value});
const at=`fn universeAt(q:vec2i)->vec4f{let a=(q+vec2i(256))%vec2i(128);return fieldIn[u32(a.y*128+a.x)];}`;
const lap=`let lap=universeAt(xy+vec2i(1,0))+universeAt(xy-vec2i(1,0))+universeAt(xy+vec2i(0,1))+universeAt(xy-vec2i(0,1))-4.*f;`;
const slow=`if(rand(190713u)>clamp(p.dt*60.,0.,1.)){return f;}`;
const lattice=(i,n,r)=>{const s=Math.ceil(Math.sqrt(n));return [((i%s)+.5)/s*1.96-.98,(Math.floor(i/s)+.5)/s*1.96-.98,0,0,0,0,0,1,0,r(),0,1];};
const sampler=(state='f.x',trait='f.y',energy='abs(f.x)')=>`fn update(i:u32,me0:Particle)->Particle{var me=me0;let f=sampleField(me.pos.xy);me.vel=vec4f(0.,0.,0.,${energy});me.aux=vec4f(${state},${trait},f.z,1.);return me;}`;
const faint=`fn color(me:Particle)->vec4f{return vec4f(.4,.65,.95,.075);}`;
function mode(id,title,category,description,note,controls,states,expected,body){
 return {id,title,category,dimension:2,fieldStyle:'universe-extra',description,note,controls,init:lattice,deposit:'fn contribution(me:Particle)->vec4f{return vec4f(0.);}',particle:sampler(),color:faint,...body,
 mechanism:{id,name:title,scientificCategory:category,governingRules:[description],stateVariables:states,requiredComputePasses:['128² persistent field update','GPU field sampling for particles'],expectedOutcome:expected,numericalAssumptions:[note],limitations:note,verificationStatus:'implemented; GPU verification pending'}};
}
const phaseColor=`fn fieldColor(f:vec4f)->vec4f{let rgb=.5+.45*cos(vec3f(0.,2.094,4.188)+f.x);return vec4f(rgb*.7+vec3f(.01,.015,.025),1.);}`;

const kuramoto=mode('kuramoto-oscillators','Kuramoto oscillators','Nonlinear dynamics',
 'Heterogeneous phase oscillators rotate at their own natural frequency and couple through the sine of local phase differences. Coupling competes with disorder and a periodic driver.',
 'Local Kuramoto lattice with periodic boundaries and bounded Euler phase steps; a synchronization teaching model, not a fitted oscillator network.',
 [c('Phase coupling',0,8,.05,2),c('Natural-frequency spread',0,4,.05,.5),c('Natural frequency',0,4,.05,1),c('Periodic drive',0,3,.05,.2)],
 ['phase θ','quenched frequency offset','local phase coherence','phase advance'], 'Coherent rotating domains form as coupling overcomes frequency disorder.',{
 fieldInit:(x,y,r)=>[r()*Math.PI*2,r()*2-1,0,0],
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{var torque=0.;var order=vec2f(0.);for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){if(x==0&&y==0){continue;}let a=universeAt(xy+vec2i(x,y)).x;torque+=sin(a-f.x);order+=vec2f(cos(a),sin(a));}}let rate=p.controls.z+f.y*p.controls.y+p.controls.x*torque/8.+p.controls.w*sin(p.time*1.4-f.x);let advance=p.dt*rate;let phase=fract((f.x+advance)/6.2831853)*6.2831853;return vec4f(phase,f.y,length(order)/8.,advance);}`,
 fieldColor:phaseColor,
});

const fhn=mode('fitzhugh-nagumo','FitzHugh–Nagumo excitable waves','Excitable media',
 'A cubic voltage nullcline excites fast local pulses while a slow recovery variable inhibits repeat firing. Voltage diffuses between adjacent sites and launches traveling activation fronts.',
 'Dimensionless FitzHugh–Nagumo equations: du=u−u³/3−v+I+D∇²u; dv=ε(u+a−0.8v). Fixed bounded reaction substeps and voltage clipping protect the teaching model at extreme controls.',
 [c('Applied current',0,1,.01,.3),c('Voltage diffusion',0,1,.01,.35),c('Recovery rate',.01,.3,.005,.08),c('Recovery threshold',.2,1,.01,.7)],
 ['voltage u','recovery v','recent excitation','local derivative'], 'Excitable pulses leave recovering trails and refractory gaps.',{
 fieldInit:(x,y,r)=>[Math.hypot(x-34,y-64)<9?1.5:-1.2+(r()-.5)*.12,-.5,0,0],
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{${lap}let h=clamp(p.dt*60.,0.,1.)*.08;let du=f.x-f.x*f.x*f.x/3.-f.y+p.controls.x+p.controls.y*lap.x;let dv=p.controls.z*(f.x+p.controls.w-.8*f.y);let u=clamp(f.x+h*du,-3.,3.);let v=clamp(f.y+h*dv,-3.,3.);let activity=max(f.z*.96,select(0.,1.,u>.6));return vec4f(u,v,activity,du);}`,
 particle:sampler('f.x','f.y','f.z'),
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(vec3f(.02,.025,.06)+vec3f(1.,.21,.15)*smoothstep(-.1,1.5,f.x)+vec3f(.03,.18,.46)*clamp(f.y+.5,0.,1.)+vec3f(.05,.09,.12)*f.z,1.);}`,
});

const brusselator=mode('brusselator','Brusselator autocatalysis','Reaction chemistry',
 'The Brusselator reactions replenish U, convert it to V, and autocatalytically convert U²V back to U. The two concentrations diffuse and can enter synchronized or patterned limit cycles.',
 'Dimensionless dU=A−(B+1)U+U²V+Dᵤ∇²U; dV=BU−U²V+Dᵥ∇²V. Explicit bounded substeps and positive concentration limits; not chemical concentration calibration.',
 [c('Feed A',.5,2,.025,1),c('Conversion B',1,4,.025,2.6),c('U diffusion',.01,1,.01,.2),c('V diffusion',.01,1,.01,.4)],
 ['concentration U','concentration V','autocatalytic reaction flux','oscillation derivative'], 'Autocatalytic patches exchange material and form nonlinear concentration oscillations.',{
 fieldInit:(x,y,r,a)=>[a[0]+(r()-.5)*.25,a[1]/a[0]+Math.sin(x*.17)*.12+(r()-.5)*.1,0,0],
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{${lap}let h=clamp(p.dt*60.,0.,1.)*.04;let reaction=f.x*f.x*f.y;let du=p.controls.x-(p.controls.y+1.)*f.x+reaction+p.controls.z*lap.x;let dv=p.controls.y*f.x-reaction+p.controls.w*lap.y;return vec4f(clamp(f.x+h*du,0.,8.),clamp(f.y+h*dv,0.,8.),reaction,du);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{let u=clamp(f.x*.4,0.,1.);let v=clamp(f.y*.24,0.,1.);return vec4f(vec3f(.025,.02,.05)+vec3f(.95,.19,.38)*u+vec3f(.08,.46,.48)*v,1.);}`,
});

const schnakenberg=mode('schnakenberg','Schnakenberg activator–substrate','Reaction chemistry',
 'Activator U is supplied and decays while substrate V feeds autocatalytic U²V production. A fast substrate diffusion and a slow activator diffusion can destabilize homogeneous chemistry into spots.',
 'Schnakenberg kinetics dU=a−U+U²V; dV=b−U²V, with separate diffusion. Positive bounded Euler updates; dimensionless educational kinetics distinct from Gray–Scott and Brusselator reactions.',
 [c('Activator feed a',.02,.5,.01,.12),c('Substrate feed b',.2,1.5,.025,.85),c('Activator diffusion',.005,.5,.005,.04),c('Substrate diffusion',.05,2,.025,1.2)],
 ['activator U','substrate V','reaction flux','activator departure'], 'Activator-rich islands compete for a faster diffusing substrate.',{
 fieldInit:(x,y,r,a)=>{const u=a[0]+a[1],spot=Math.hypot(x-45,y-64)<10||Math.hypot(x-83,y-61)<8;return [u+(spot?.45:0)+(r()-.5)*.18,a[1]/(u*u)+(r()-.5)*.08,0,0];},
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{${lap}let h=clamp(p.dt*60.,0.,1.)*.04;let reaction=f.x*f.x*f.y;let du=p.controls.x-f.x+reaction+p.controls.z*lap.x;let dv=p.controls.y-reaction+p.controls.w*lap.y;return vec4f(clamp(f.x+h*du,0.,8.),clamp(f.y+h*dv,0.,8.),reaction,du);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(vec3f(.025,.035,.055)+vec3f(.98,.65,.12)*clamp((f.x-.45)*.7,0.,1.)+vec3f(.08,.16,.58)*clamp(f.y*.5,0.,1.),1.);}`,
});

const cyclic=mode('cyclic-competition','Cyclic competition','Spatial ecology',
 'Three synthetic species replace one another cyclically: A defeats B, B defeats C, and C defeats A. Random local mixing and rare mutations compete with advancing invasion fronts.',
 'Stochastic rock–paper–scissors replacement lattice with periodic boundaries. No real ecological calibration; replacement and mixing do not conserve each species population.',
 [c('Invasion probability',.01,1,.01,.35),c('Local mixing',0,.5,.01,.04),c('Mutation probability',0,.02,.0002,.0002),c('Species A advantage',.2,2,.05,1)],
 ['species index 0–2','site age','replacement activity','invader index'], 'Cyclic invasion fronts form spatial refuges and competing species domains.',{
 fieldInit:(x,y,r)=>[Math.floor(r()*3),0,0,0],
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{${slow}let dx=i32(hash(k+p.frame*13u)%3u)-1;let dy=i32(hash(k*17u+p.frame*29u)%3u)-1;let q=universeAt(xy+vec2i(dx,dy));var s=u32(round(f.x));let other=u32(round(q.x));let predator=(s+2u)%3u;let advantage=select(1.,p.controls.w,other==0u);if(other==predator&&rand(k*31u)<p.controls.x*advantage){s=other;}if(rand(k*53u)<p.controls.y){s=other;}if(rand(k*79u)<p.controls.z){s=hash(k+p.frame*97u)%3u;}let changed=f32(s)!=f.x;return vec4f(f32(s),select(f.y+p.dt,0.,changed),select(f.z*.9,1.,changed),f32(other));}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{var rgb=vec3f(.1,.68,.96);if(f.x>.5){rgb=vec3f(.98,.29,.34);}if(f.x>1.5){rgb=vec3f(.48,.92,.26);}return vec4f(rgb*(.55+.35*f.z),1.);}`,
});

const cahn=mode('cahn-hilliard','Cahn–Hilliard phase separation','Conserved phase fields',
 'A double-well chemical potential favors two phases, while a fourth-order conserved flux moves material from high to low chemical potential. Interfaces coarsen without creating or destroying the order parameter.',
 'Periodic Cahn–Hilliard stencil: ∂c=M∇²(c³−c−κ∇²c). Small explicit timesteps; mean order parameter is conserved up to floating-point accumulation. It is not a quantitative alloy solver.',
 [c('Mobility',.2,2,.05,1),c('Interface stiffness',.1,.8,.025,.3),c('Initial mixture mean',-.6,.6,.025,0),c('Initial fluctuations',.01,.6,.01,.15)],
 ['conserved order parameter c','chemical potential μ','interface gradient','reserved'], 'Small composition fluctuations separate into two interlocking phases and slowly coarsen.',{
 fieldInit:(x,y,r,a)=>[a[2]+(r()-.5)*a[3],0,0,0],
 field:at+`fn chemical(q:vec2i)->f32{let u=universeAt(q).x;let l=universeAt(q+vec2i(1,0)).x+universeAt(q-vec2i(1,0)).x+universeAt(q+vec2i(0,1)).x+universeAt(q-vec2i(0,1)).x-4.*u;return u*u*u-u-p.controls.y*l;}
 fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{let mu=chemical(xy);let lapMu=chemical(xy+vec2i(1,0))+chemical(xy-vec2i(1,0))+chemical(xy+vec2i(0,1))+chemical(xy-vec2i(0,1))-4.*mu;let h=clamp(p.dt*60.,0.,1.)*.012*p.controls.x;let grad=length(vec2f(universeAt(xy+vec2i(1,0)).x-universeAt(xy-vec2i(1,0)).x,universeAt(xy+vec2i(0,1)).x-universeAt(xy-vec2i(0,1)).x));return vec4f(f.x+h*lapMu,mu,grad,0.);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(mix(vec3f(.07,.25,.65),vec3f(1.,.6,.2),smoothstep(-.7,.7,f.x))+vec3f(.08,.08,.08)*clamp(f.z,0.,1.),1.);}`,
});

const allen=mode('allen-cahn','Allen–Cahn domain walls','Nonconserved phase fields',
 'A local double-well reaction selects either phase while diffusion shrinks interfaces. A bias favors one domain and drives nonconserved wall motion.',
 'Allen–Cahn equation ∂c=M(D∇²c+c−c³+h). Unlike Cahn–Hilliard, mean composition is not conserved. Dimensionless bounded Euler stencil on a periodic lattice.',
 [c('Relaxation mobility',.1,2,.05,1),c('Wall diffusion',.02,1,.02,.35),c('Phase bias',-.6,.6,.01,.03),c('Initial phase bias',-.8,.8,.025,0)],
 ['nonconserved order parameter','local chemical relaxation','wall magnitude','reserved'], 'Domains select a phase and curvature-driven walls move and disappear.',{
 fieldInit:(x,y,r,a)=>[a[3]+(r()-.5)*.65,0,0,0],
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{${lap}let h=clamp(p.dt*60.,0.,1.)*.04*p.controls.x;let reaction=f.x-f.x*f.x*f.x+p.controls.z;let u=clamp(f.x+h*(p.controls.y*lap.x+reaction),-1.5,1.5);return vec4f(u,reaction,abs(lap.x),0.);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(mix(vec3f(.2,.08,.5),vec3f(.3,.96,.7),smoothstep(-.8,.8,f.x))+vec3f(.1,.04,.02)*clamp(f.z,0.,1.),1.);}`,
});

const ising=mode('ising-spin','Ising thermal spins','Statistical mechanics',
 'Binary spins propose flips on alternating checkerboard sites. Metropolis acceptance weighs the local energy change against temperature; ferromagnetic coupling and an external field favor order.',
 'Nearest-neighbor 2D Ising Hamiltonian with checkerboard Metropolis updates and periodic boundaries. Temperature and coupling are dimensionless; finite grids do not constitute a measured material.',
 [c('Temperature',.1,4,.05,1.7),c('Neighbor coupling J',.1,2,.05,1),c('External field H',-1,1,.025,0),c('Initial magnetization',-.8,.8,.025,0)],
 ['spin s=−1 or +1','flip activity','local energy','reserved'], 'Low temperature grows magnetic domains; high temperature restores thermal disorder.',{
 fieldInit:(x,y,r,a)=>[r()<(1+a[3])*.5?1:-1,0,0,0],
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{${slow}if(u32((xy.x+xy.y)&1)!=(p.frame&1u)){return vec4f(f.x,f.y*.95,f.z,0.);}let total=universeAt(xy+vec2i(1,0)).x+universeAt(xy-vec2i(1,0)).x+universeAt(xy+vec2i(0,1)).x+universeAt(xy-vec2i(0,1)).x;let energyChange=2.*f.x*(p.controls.y*total+p.controls.z);let flip=energyChange<=0.||rand(k*71u)<exp(-energyChange/max(p.controls.x,.001));let spin=select(f.x,-f.x,flip);return vec4f(spin,select(f.y*.95,1.,flip),-.5*spin*(p.controls.y*total+p.controls.z),0.);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(mix(vec3f(.07,.15,.35),vec3f(.98,.64,.18),(f.x+1.)*.5)+vec3f(.05,.09,.14)*f.y,1.);}`,
});

const xyspin=mode('xy-spin','XY continuous spins','Statistical mechanics',
 'Continuous spin angles relax down the cosine neighbor energy while thermal noise disorders them. A directional external field aligns the lattice and competes with vortex-like phase defects.',
 'Overdamped stochastic XY-model relaxation with periodic boundaries. Small angular timesteps and Gaussian thermal increments; finite-size educational model, not a calibrated magnetic material.',
 [c('Thermal noise',0,2,.025,.12),c('Angular coupling J',.05,3,.05,1),c('Aligning field',0,2,.025,.1),c('Field direction',0,6.28,.05,0)],
 ['spin angle θ','angular torque','local orientational coherence','reserved'], 'Neighbor spin order increases while thermal defects and directional pinning compete.',{
 fieldInit:(x,y,r)=>[r()*Math.PI*2,0,0,0],
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{let h=clamp(p.dt*60.,0.,1.)*.08;var torque=0.;var order=vec2f(0.);for(var d=0;d<4;d++){var offset=vec2i(1,0);if(d==1){offset=vec2i(-1,0);}if(d==2){offset=vec2i(0,1);}if(d==3){offset=vec2i(0,-1);}let a=universeAt(xy+offset).x;torque+=sin(a-f.x);order+=vec2f(cos(a),sin(a));}torque=torque*p.controls.y+p.controls.z*sin(p.controls.w-f.x);let gaussian=sqrt(-2.*log(max(rand(k*41u),.00001)))*cos(rand(k*67u)*6.2831853);let phase=f.x+h*torque+gaussian*sqrt(2.*p.controls.x*h);return vec4f(fract(phase/6.2831853)*6.2831853,torque,length(order)*.25,0.);}`,
 fieldColor:phaseColor,
});

const wave=mode('wave-interference','Wave interference','Wave mechanics',
 'Displacement and velocity follow a second-order wave equation. Two localized oscillating drivers send fronts through one another; damping removes energy without removing the wave phase.',
 'Symplectic 2D wave stencil with a Courant number below the square-grid stability bound. Arbitrary display units; source forcing and small damping make this an open energy system.',
 [c('Courant speed',.05,.65,.01,.4),c('Damping',0,.08,.001,.006),c('Driver amplitude',0,.12,.002,.04),c('Driver frequency',.05,.8,.01,.24)],
 ['displacement','velocity','local wave energy','driver phase'], 'Wavefronts superpose into persistent constructive and destructive interference.',{
 fieldInit:(x,y,r)=>[Math.exp(-((x-43)**2+(y-64)**2)/35)*.7+Math.exp(-((x-85)**2+(y-64)**2)/35)*.7+(r()-.5)*.002,0,0,0],
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{${lap}let h=clamp(p.dt*60.,0.,1.);let q=vec2f(xy);let driver=exp(-dot(q-vec2f(40.,64.),q-vec2f(40.,64.))*.18)+exp(-dot(q-vec2f(88.,64.),q-vec2f(88.,64.))*.18);let forcing=driver*p.controls.z*sin(p.time*60.*p.controls.w);let v=(f.y+h*(p.controls.x*p.controls.x*lap.x+forcing))*exp(-p.controls.y*h);let u=clamp(f.x+h*v,-4.,4.);return vec4f(u,v,u*u+v*v,p.time*p.controls.w);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{let signedWave=clamp(f.x*.65,-1.,1.);return vec4f(vec3f(.015,.035,.08)+vec3f(.1,.75,1.)*max(signedWave,0.)+vec3f(1.,.27,.4)*max(-signedWave,0.)+vec3f(.04,.06,.1)*clamp(f.z*.2,0.,1.),1.);}`,
});

export const modes=[kuramoto,fhn,brusselator,schnakenberg,cyclic,cahn,allen,ising,xyspin,wave];
