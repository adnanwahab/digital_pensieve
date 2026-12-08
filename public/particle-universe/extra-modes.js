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


// Normalize the coefficient rotor, never the wavefunction. Some GPU backends
// approximate sin/cos with a biased pair length. Applying 1-c as s²/(1+c)
// also avoids accumulating the rounding of a cosine close to one.
const quantum=mode('schrodinger-packet','Schrödinger wave packet','Complex wave mechanics',
 'Alternating nearest-neighbor bonds mix complex amplitudes with an exactly unitary two-site rotation. A local potential rotates phase and scatters a moving Gaussian packet at a barrier.',
 'A split-step lattice Schrödinger teaching model. Unit-length rotation coefficients compensate backend trigonometric approximation; small-angle increments avoid rounded near-one coefficients. Probability is conserved to floating-point precision without renormalizing the field. It is not a continuum quantum measurement or a calibrated physical system.',
 [c('Hopping angle',.02,.6,.01,.22),c('Barrier height',0,3,.05,.8),c('Packet momentum',.05,1.5,.025,.65),c('Packet width',3,16,1,7)],
 ['complex amplitude real','complex amplitude imaginary','potential barrier','probability density'], 'A coherent packet spreads, reflects and transmits while represented probability remains bounded.',{
 fieldInit:(x,y,r,a)=>{const amp=Math.exp(-((x-30)**2+(y-64)**2)/(2*a[3]**2)),phase=a[2]*x;return [amp*Math.cos(phase),amp*Math.sin(phase),Math.exp(-((x-66)**2)/12)*a[1],amp*amp];},
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{let phase=p.frame%4u;let shift=i32(phase&1u);var offset=vec2i(0);if(phase<2u){offset.x=select(1,-1,((xy.x+shift)&1)==1);}else{offset.y=select(1,-1,((xy.y+shift)&1)==1);}let other=universeAt(xy+offset).xy;let h=clamp(p.dt*60.,0.,1.);let theta=p.controls.x*h;let hopping=normalize(vec2f(cos(theta),sin(theta)));let hoppingLoss=hopping.y*hopping.y/(1.+hopping.x);let mixed=f.xy+(hopping.y*vec2f(other.y,-other.x)-hoppingLoss*f.xy);let phi=f.z*h*.08;let potential=normalize(vec2f(cos(phi),sin(phi)));let potentialLoss=potential.y*potential.y/(1.+potential.x);let amplitude=mixed+(potential.y*vec2f(mixed.y,-mixed.x)-potentialLoss*mixed);return vec4f(amplitude,f.z,dot(amplitude,amplitude));}`,
 particle:sampler('f.w','atan2(f.y,select(f.x,1e-12,dot(f.xy,f.xy)<1e-20))','f.w'),
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{let phase=atan2(f.y,select(f.x,1e-12,dot(f.xy,f.xy)<1e-20));let rgb=.5+.45*cos(vec3f(0.,2.094,4.188)+phase);let brightness=1.-exp(-f.w*7.);return vec4f(vec3f(.008,.02,.045)+rgb*brightness+vec3f(.1,.025,.04)*clamp(f.z,0.,1.),1.);}`,
});

const sandpile=mode('abelian-sandpile','Abelian sandpile','Critical avalanches',
 'Integer grains arrive near a source. Sites above a threshold topple simultaneously, sending one grain to each cardinal neighbor; open edges and optional bulk sinks dissipate grains.',
 'Parallel Abelian toppling at threshold four; larger thresholds dissipate extra grains and bulk sinks break exact conservation. Integer state and an open 128² domain make avalanche activity inspectable.',
 [c('Grain arrival probability',0,1,.01,.18),c('Topple threshold',4,8,1,4),c('Bulk sink probability',0,.1,.002,0),c('Source radius',.02,.5,.01,.08)],
 ['integer grain height','current toppling activity','cumulative topplings','source intensity'], 'Slow loading produces intermittent cascades of local threshold failures.',{
 fieldInit:(x,y,r)=>[Math.floor(r()*4)+(Math.hypot(x-64,y-64)<3?8:0),0,0,0],
 field:`fn pileAt(q:vec2i)->vec4f{if(any(q<vec2i(0))||any(q>vec2i(127))){return vec4f(0.);}return fieldIn[u32(q.y*128+q.x)];}
 fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{${slow}let threshold=p.controls.y;let own=floor(f.x/threshold);var incoming=0.;for(var d=0;d<4;d++){var off=vec2i(1,0);if(d==1){off=vec2i(-1,0);}if(d==2){off=vec2i(0,1);}if(d==3){off=vec2i(0,-1);}incoming+=floor(pileAt(xy+off).x/threshold);}let world=(vec2f(xy)+.5)/64.-1.;let source=exp(-dot(world,world)/max(.0001,p.controls.w*p.controls.w));let grain=select(0.,1.,rand(k*31u)<p.controls.x*source);var height=f.x-threshold*own+incoming+grain;if(rand(k*53u)<p.controls.z){height=max(0.,height-1.);}return vec4f(height,own,min(99999.,f.z+own),source);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{let h=clamp(f.x/4.,0.,1.);return vec4f(mix(vec3f(.025,.03,.08),vec3f(.15,.7,.8),h)+vec3f(1.,.4,.08)*min(1.,f.y),1.);}`,
});

const forest=mode('forest-fire','Forest-fire percolation','Stochastic ecosystems',
 'Empty ground regrows trees, burning trees ignite neighbors, and rare lightning starts new fires. Regrowth and rapid contagion compete through local connectivity.',
 'Synthetic three-state forest-fire cellular model on a periodic lattice. Spread and regrowth probabilities are dimensionless; this is not wildfire forecasting.',
 [c('Neighbor ignition probability',.05,1,.025,.8),c('Initial tree cover',.1,.95,.025,.65),c('Regrowth probability',.0005,.05,.0005,.004),c('Lightning probability',.00001,.005,.00001,.00006)],
 ['ground/tree/fire state','state age','burn scar intensity','ignition event'], 'Connected stands carry fronts, while gaps arrest fire and regrowth creates new fuel.',{
 fieldInit:(x,y,r,a)=>[Math.hypot(x-62,y-64)<2?2:r()<a[1]?1:0,0,0,0],
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{${slow}var adjacent=0.;for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){if(x==0&&y==0){continue;}adjacent+=select(0.,1.,universeAt(xy+vec2i(x,y)).x>1.5);}}var state=f.x;if(state>1.5){state=0.;}else if(state>.5){if(rand(k*37u)<1.-pow(1.-p.controls.x,adjacent)||rand(k*61u)<p.controls.w){state=2.;}}else if(rand(k*83u)<p.controls.z){state=1.;}let changed=state!=f.x;return vec4f(state,select(f.y+p.dt,0.,changed),max(f.z*.985,select(0.,1.,f.x>1.5)),select(0.,1.,state>1.5&&f.x<1.5));}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{var rgb=vec3f(.025,.035,.045)+vec3f(.12,.045,.015)*f.z;if(f.x>.5){rgb=vec3f(.08,.55,.23);}if(f.x>1.5){rgb=vec3f(1.,.42,.07);}return vec4f(rgb,1.);}`,
});

const eden=mode('eden-growth','Eden stochastic growth','Random growth fronts',
 'Empty sites attach only beside an occupied front. Local contact number, directional bias and fixed substrate barriers determine stochastic attachment; the cluster keeps its growth history.',
 'Eden-type lattice growth with quenched obstacles and attachment cooperativity. Occupancy is irreversible; this is an abstract growth process rather than diffusion-limited crystal attachment.',
 [c('Attachment probability',.02,.9,.02,.25),c('Directional bias',-.8,.8,.025,.1),c('Blocked substrate fraction',0,.5,.025,.08),c('Contact cooperativity',.25,3,.05,1)],
 ['irreversible occupancy','arrival time','quenched substrate noise','front contact number'], 'A connected rough frontier expands and detours around blocked substrate.',{
 fieldInit:(x,y,r)=>[Math.hypot(x-64,y-64)<2?1:0,0,Math.hypot(x-64,y-64)<3?1:r(),0],
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{${slow}if(f.x>.5){return f;}let n=universeAt(xy+vec2i(1,0)).x+universeAt(xy-vec2i(1,0)).x+universeAt(xy+vec2i(0,1)).x+universeAt(xy-vec2i(0,1)).x;let vertical=(f32(xy.y)-64.)/64.;let chance=p.controls.x*pow(n*.25,p.controls.w)*exp(p.controls.y*vertical);let attach=n>.5&&f.z>=p.controls.z&&rand(k*71u)<min(.98,chance);return vec4f(select(0.,1.,attach),select(0.,p.time,attach),f.z,n);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{let blocked=select(0.,1.,f.z<p.controls.z);let age=.5+.5*cos(f.y*.6);return vec4f(vec3f(.015,.025,.055)+vec3f(.08,.035,.025)*blocked+f.x*mix(vec3f(.95,.4,.15),vec3f(.25,.85,.8),age),1.);}`,
});

const ballistic=mode('ballistic-deposition','Ballistic surface deposition','Surface growth',
 'Incoming grains stick at the highest contacted column surface. Lateral shadowing, incidence bias and weak surface relaxation create a rough growing skyline rather than a diffusing occupancy front.',
 'One-dimensional ballistic column deposition, replicated across display rows for a 2D height plot. Fractional surface units and bounded heights permit long teaching runs; relaxation is an optional added smoothing process.',
 [c('Deposition probability',.01,.8,.01,.2),c('Lateral shadowing',0,1,.025,.8),c('Surface relaxation',0,.15,.005,.005),c('Incidence bias',-.8,.8,.025,.1)],
 ['column height','deposition event','display row','cumulative deposited material'], 'Random arrivals build a correlated rough interface and overtake valleys through lateral contacts.',{
 fieldInit:(x,y,r)=>[2+Math.sin(x*.17)*.5,0,y,0],
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{${slow}let left=universeAt(xy-vec2i(1,0)).x;let right=universeAt(xy+vec2i(1,0)).x;let arrival=rand(u32(xy.x)*47u)<p.controls.x;let contact=max(f.x,max(left*(1.-max(p.controls.w,0.)*.02),right*(1.+min(p.controls.w,0.)*.02)));var height=f.x;if(arrival){height=mix(f.x,contact,p.controls.y)+.25;}height+=(left+right-2.*f.x)*p.controls.z;return vec4f(clamp(height,0.,120.),select(0.,1.,arrival),f32(xy.y),f.w+select(0.,.25,arrival));}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{let filled=1.-smoothstep(f.x-.5,f.x+.5,f.z);let surface=exp(-abs(f.z-f.x)*.6);return vec4f(vec3f(.015,.025,.055)+filled*vec3f(.17,.38,.5)+surface*vec3f(.95,.64,.21),1.);}`,
});

const lenia=mode('lenia','Lenia continuous cellular growth','Continuous automata',
 'A ring-shaped neighborhood kernel measures local mass. A narrow bell-shaped growth response adds mass near its preferred neighborhood density and removes it elsewhere, producing continuous cellular structures.',
 'A finite-radius continuous cellular automaton with bounded mass in [0,1]. This small-kernel Lenia teaching family is an artistic rule system, not a biological organism or validated life model.',
 [c('Kernel radius',2,7,1,5),c('Preferred neighborhood mass',.08,.4,.005,.18),c('Growth bandwidth',.01,.12,.005,.04),c('Growth step',.01,.18,.005,.07)],
 ['bounded cell mass','neighborhood potential','growth response','reserved'], 'Mass patches grow, contract, split or die according to their local density band.',{
 fieldInit:(x,y,r)=>{const dx=x-64,dy=y-64;const blob=Math.exp(-(dx*dx/200+dy*dy/120));return [blob*(.5+.35*Math.cos(Math.hypot(dx,dy)*.7))+(r()*.02),0,0,0];},
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{let radius=p.controls.x;var total=0.;var weights=0.;for(var y=-7;y<=7;y++){for(var x=-7;x<=7;x++){let r=length(vec2f(f32(x),f32(y)))/radius;if(r<1.){let weight=exp(-pow((r-.6)/.18,2.)*.5);total+=universeAt(xy+vec2i(x,y)).x*weight;weights+=weight;}}}let potential=total/max(weights,.00001);let growth=2.*exp(-pow((potential-p.controls.y)/p.controls.z,2.)*.5)-1.;let h=clamp(p.dt*60.,0.,1.)*p.controls.w;return vec4f(clamp(f.x+h*growth,0.,1.),potential,growth,0.);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(vec3f(.015,.02,.05)+vec3f(.22,.8,.67)*f.x+vec3f(.44,.08,.38)*max(f.z,0.)*f.x,1.);}`,
});

const life=mode('conway-life','Conway and Life-like cellular automata','Discrete automata',
 'Binary sites are born at an exact neighbor count and survive within a neighbor-count interval. The default B3/S23 rule is Conway Life; changing the counts explores explicit alternative birth and survival laws.',
 'Synchronous periodic 128² binary cellular automaton. Count controls change the rule itself; default values are the standard B3/S23 rule. Initial density is seeded and does not identify a new mechanism.',
 [c('Birth neighbor count',2,4,1,3),c('Survival minimum',1,3,1,2),c('Survival maximum',2,5,1,3),c('Initial live density',.05,.6,.025,.23)],
 ['binary live state','living age','cumulative state changes','neighbor count'], 'Local birth and survival produce oscillators, still lifes and moving fronts.',{
 fieldInit:(x,y,r,a)=>[r()<a[3]?1:0,0,0,0],
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{${slow}var count=0.;for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){if(x==0&&y==0){continue;}count+=universeAt(xy+vec2i(x,y)).x;}}let survives=count>=p.controls.y&&count<=p.controls.z;let alive=select(count==p.controls.x,survives,f.x>.5);let state=select(0.,1.,alive);return vec4f(state,select(0.,f.y+p.dt,alive),f.z+select(0.,1.,state!=f.x),count);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{let age=1.-exp(-f.y*.5);return vec4f(vec3f(.012,.025,.05)+f.x*mix(vec3f(.3,.95,.75),vec3f(.3,.55,1.),age),1.);}`,
});

const margolus=mode('margolus-gas','Margolus reversible block gas','Lattice gases',
 'Alternating disjoint 2×2 blocks apply particle-count-preserving permutations. Isolated particles and holes rotate; adjacent pairs stay fixed within a block, while diagonal two-particle collisions switch diagonals. The shifted partition carries matter between blocks.',
 'Each chosen block operation is a bijection, so the binary occupancy update is reversible given the block partition and stochastic gate history. This is a binary lattice gas, not a hydrodynamic pressure solver.',
 [c('Initial occupancy',.05,.8,.025,.22),c('Block clock probability',.1,1,.025,1),c('Diagonal scattering probability',0,1,.025,1),c('Rotation direction',-1,1,1,1)],
 ['binary particle occupancy','local collision activity','block population','reserved'], 'Conserved particles stream through alternating blocks and scatter at encounters.',{
 fieldInit:(x,y,r,a)=>[r()<a[0]?1:0,0,0,0],
 field:at+`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{${slow}let shift=i32(p.frame&1u);let relative=(xy-vec2i(shift)+vec2i(128))%vec2i(128);let base=(relative/2)*2+vec2i(shift);let local=relative%2;let a=universeAt(base).x;let b=universeAt(base+vec2i(1,0)).x;let c0=universeAt(base+vec2i(1,1)).x;let d=universeAt(base+vec2i(0,1)).x;let pop=a+b+c0+d;let blockKey=u32((base.y%128)*128+(base.x%128));if(rand(blockKey*29u)>p.controls.y){return vec4f(f.x,f.y*.9,pop,0.);}let diagonal=(a>.5&&c0>.5&&b<.5&&d<.5)||(b>.5&&d>.5&&a<.5&&c0<.5);if(diagonal){let scatter=rand(blockKey*67u)<p.controls.z;return vec4f(select(f.x,1.-f.x,scatter),select(f.y*.9,1.,scatter),pop,0.);}if(pop==2.){return vec4f(f.x,f.y*.9,pop,0.);}var sourceSite=local;if(p.controls.w>.5){sourceSite=vec2i(local.y,1-local.x);}else if(p.controls.w<-.5){sourceSite=vec2i(1-local.y,local.x);}let state=universeAt(base+sourceSite).x;return vec4f(state,select(f.y*.9,1.,state!=f.x),pop,0.);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(vec3f(.012,.025,.06)+f.x*vec3f(.3,.8,.95)+f.x*f.y*vec3f(.4,.15,.02),1.);}`,
});

const traffic=mode('traffic-flow','NaSch exclusion traffic','Transport networks',
 'Vehicles accelerate, respect the next vehicle’s gap, randomly brake and move simultaneously on periodic lanes. A slower road segment creates stop-and-go queues without allowing overtaking or overlap.',
 'Nagel–Schreckenberg-style one-lane cellular traffic, with independent parallel rings. Speeds are integer cells per tick and road space is exclusive; this synthetic traffic toy is not a transport forecast.',
 [c('Maximum speed',1,7,1,5),c('Random braking probability',0,.8,.025,.18),c('Initial car density',.05,.8,.025,.22),c('Bottleneck speed cap',1,7,1,2)],
 ['vehicle occupancy','integer vehicle speed','cumulative local passages','blocked vehicle flag'], 'A local speed restriction and random braking generate backward-moving jam waves.',{
 fieldInit:(x,y,r,a)=>{const occupied=r()<a[2];return [occupied?1:0,occupied?Math.floor(r()*(a[0]+1)):0,0,0];},
 field:at+`fn vehicleSpeed(q:vec2i)->i32{let own=universeAt(q);if(own.x<.5){return -1;}var gap=8;for(var d=1;d<=8;d++){if(universeAt(q+vec2i(d,0)).x>.5){gap=d;break;}}let roadX=(q.x+256)%128;let cap=select(p.controls.x,min(p.controls.x,p.controls.w),roadX>=48&&roadX<80);var speed=min(min(i32(own.y)+1,i32(cap)),gap-1);let key=u32(((q.y+128)%128)*128+roadX);if(speed>0&&rand(key*71u)<p.controls.y){speed-=1;}return max(0,speed);}
 fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{${slow}var occupied=0.;var velocity=0.;for(var back=0;back<=7;back++){let sourceSite=xy-vec2i(back,0);let speed=vehicleSpeed(sourceSite);if(speed==back){occupied=1.;velocity=f32(speed);break;}}return vec4f(occupied,velocity,min(99999.,f.z+occupied),select(0.,1.,occupied>.5&&velocity<.5));}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{let moving=clamp(f.y/max(1.,p.controls.x),0.,1.);return vec4f(vec3f(.015,.025,.045)+f.x*mix(vec3f(1.,.3,.12),vec3f(.15,.8,1.),moving),1.);}`,
});

const logistic=mode('coupled-logistic','Coupled logistic-map chaos','Spatiotemporal chaos',
 'Each site applies a nonlinear logistic map. Neighbor coupling mixes the mapped values, while fixed local growth disorder competes with synchronization and creates spatiotemporal chaos.',
 'A discrete coupled-map lattice x↦rx(1−x), with convex local coupling and bounded state [0,1]. It is an abstract dynamical system, not a population forecast or a measured chaotic material.',
 [c('Logistic growth r',2.8,4,.025,3.9),c('Neighbor coupling',0,1,.025,.16),c('Quenched growth disorder',0,.25,.005,.04),c('Initial heterogeneity',.005,.9,.005,.4)],
 ['bounded map value','quenched growth offset','temporal variation','local logarithmic sensitivity'], 'Nonlinear sites form correlated chaotic patches or synchronize under stronger coupling.',{
 fieldInit:(x,y,r,a)=>[.5+(r()-.5)*a[3],r()*2-1,0,0],
 field:at+`fn mapped(q:vec2i)->f32{let f=universeAt(q);let rate=clamp(p.controls.x+f.y*p.controls.z,0.,4.);return rate*f.x*(1.-f.x);}
 fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{${slow}let localMap=mapped(xy);let nearby=(mapped(xy+vec2i(1,0))+mapped(xy-vec2i(1,0))+mapped(xy+vec2i(0,1))+mapped(xy-vec2i(0,1)))*.25;let value=clamp(mix(localMap,nearby,p.controls.y),0.,1.);let sensitivity=log(max(.00001,abs(p.controls.x*(1.-2.*f.x))));return vec4f(value,f.y,abs(value-f.x),sensitivity);}`,
 fieldColor:`fn fieldColor(f:vec4f)->vec4f{return vec4f(vec3f(.015,.02,.05)+vec3f(.15,.7,1.)*f.x+vec3f(.9,.16,.3)*clamp(f.z*2.,0.,1.),1.);}`,
});

export const modes=[kuramoto,fhn,brusselator,schnakenberg,cyclic,cahn,allen,ising,xyspin,wave,quantum,sandpile,forest,eden,ballistic,lenia,life,margolus,traffic,logistic];
