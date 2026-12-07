export const COMMON=`
struct Particle {pos:vec4f,vel:vec4f,aux:vec4f};
struct Params {dt:f32,time:f32,count:u32,frame:u32,controls:vec4f,extra:vec4f,pointer:vec4f,camera:vec4f};
struct Deposit {x:atomic<u32>,y:atomic<u32>,z:atomic<u32>,w:atomic<u32>};
@group(0) @binding(0) var<uniform> p:Params;
@group(0) @binding(1) var<storage,read> src:array<Particle>;
@group(0) @binding(2) var<storage,read_write> dst:array<Particle>;
@group(0) @binding(3) var<storage,read_write> counts:array<atomic<u32>>;
@group(0) @binding(4) var<storage,read_write> slots:array<u32>;
@group(0) @binding(5) var<storage,read> fieldIn:array<vec4f>;
@group(0) @binding(6) var<storage,read_write> fieldOut:array<vec4f>;
@group(0) @binding(7) var<storage,read_write> deposits:array<Deposit>;
@group(0) @binding(8) var<storage,read> targets:array<vec4f>;
fn hash(x:u32)->u32 {var v=x;v=(v^(v>>16u))*0x7feb352du;v=(v^(v>>15u))*0x846ca68bu;return v^(v>>16u);}
fn rand(x:u32)->f32 {return f32(hash(x+p.frame*747796405u)&0x00ffffffu)/16777216.;}
fn safe(v:vec3f)->vec3f {return v/max(length(v),.00001);}
fn safe2(v:vec2f)->vec2f {return v/max(length(v),.00001);}
fn limit(v:vec3f,m:f32)->vec3f {return v*min(1.,m/max(length(v),.00001));}
fn cell(v:vec2f)->vec2i {return clamp(vec2i(floor((v+1.)*32.)),vec2i(0),vec2i(63));}
fn fieldCell(v:vec2f)->vec2i {return clamp(vec2i(floor((v+1.)*64.)),vec2i(0),vec2i(127));}
fn idx(v:vec2i)->u32 {let c=clamp(v,vec2i(0),vec2i(127));return u32(c.y*128+c.x);}
fn oldField(v:vec2i)->vec4f {return fieldIn[idx(v)];}
fn sampleField(v:vec2f)->vec4f {return fieldOut[idx(fieldCell(v))];}
fn depositAt(k:u32)->vec4f {return vec4f(f32(atomicLoad(&deposits[k].x)),f32(atomicLoad(&deposits[k].y)),f32(atomicLoad(&deposits[k].z)),f32(atomicLoad(&deposits[k].w)))/1024.;}
fn coarseMass(tile:vec2i)->f32 {let c=clamp(tile,vec2i(0),vec2i(15));return f32(atomicLoad(&deposits[16384u+u32(c.y*16+c.x)].x))/1024.;}
fn neighborCount(c:vec2i)->u32 {if(any(c<vec2i(0))||any(c>vec2i(63))){return 0u;}return min(atomicLoad(&counts[u32(c.y*64+c.x)]),32u);}
fn neighborId(c:vec2i,k:u32)->u32 {return slots[u32(c.y*64+c.x)*32u+k];}
fn neighbor(c:vec2i,k:u32)->Particle {return src[neighborId(c,k)];}
fn wrap(v:vec3f)->vec3f {return fract((v+1.)*.5)*2.-1.;}
fn bounce(a:Particle)->Particle {var b=a;for(var j=0u;j<3u;j++){if(abs(b.pos[j])>.98){b.pos[j]=clamp(b.pos[j],-.98,.98);b.vel[j]=-b.vel[j]*.65;}}return b;}
fn pointerForce(v:vec3f,s:f32)->vec3f {let d=vec3f(p.pointer.xy,0.)-v;let q=length(d);return safe(d)*s*exp(-q*q*10.)*p.pointer.w*select(.25,-1.,p.pointer.z>.5);}
`;
export const CLEAR=COMMON+`@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid:vec3u){let k=gid.x;if(k<4096u){atomicStore(&counts[k],0u);}if(k<16640u){atomicStore(&deposits[k].x,0u);if(k!=16639u){atomicStore(&deposits[k].y,0u);}atomicStore(&deposits[k].z,0u);atomicStore(&deposits[k].w,0u);}}`;
export function binShader(mode){return COMMON+(mode.deposit||`fn contribution(me:Particle)->vec4f{return vec4f(1.,0.,0.,0.);}`)+`
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid:vec3u){let i=gid.x;if(i>=p.count){return;}let me=src[i];let c=cell(me.pos.xy);let k=u32(c.y*64+c.x);let offset=atomicAdd(&counts[k],1u);if(offset<32u){slots[k*32u+offset]=i;}
 let d=idx(fieldCell(me.pos.xy));let v=vec4u(clamp(contribution(me),vec4f(0.),vec4f(8.))*1024.);
 atomicAdd(&deposits[d].x,v.x);atomicAdd(&deposits[d].y,v.y);atomicAdd(&deposits[d].z,v.z);atomicAdd(&deposits[d].w,v.w);
 let t=clamp(vec2i((me.pos.xy+1.)*8.),vec2i(0),vec2i(15));let coarse=16384u+u32(t.y*16+t.x);atomicAdd(&deposits[coarse].x,u32(clamp(me.aux.w,0.,100000.)*1024.));
}`;}
export function fieldShader(mode){return COMMON+(mode.field||`fn evolve(k:u32,xy:vec2i,f:vec4f)->vec4f{return f*.97+depositAt(k)*.005;}`)+`
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid:vec3u){let k=gid.x;if(k>=16384u){return;}var value=evolve(k,vec2i(i32(k%128u),i32(k/128u)),fieldIn[k]);if(any(value!=value)||any(abs(value)>vec4f(100000.))){value=fieldIn[k];atomicAdd(&deposits[16639u].y,1u);}fieldOut[k]=clamp(value,vec4f(-100000.),vec4f(100000.));}`;}
export function particleShader(mode){return COMMON+mode.particle+`
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid:vec3u){let i=gid.x;if(i>=p.count){return;}var a=update(i,src[i]);
 // Finite-range guard prevents runaway kernels from poisoning subsequent bins. GPU diagnostics count repairs separately via aux.
 if(any(abs(a.pos.xyz)>vec3f(100.))||any(a.pos.xyz!=a.pos.xyz)||any(abs(a.vel.xyz)>vec3f(1000.))||any(a.vel!=a.vel)||any(a.pos!=a.pos)||any(a.aux!=a.aux)||any(abs(a.aux)>vec4f(10000000.))){atomicAdd(&deposits[16639u].y,1u);a=src[i];a.vel=vec4f(0.,0.,0.,a.vel.w);a.aux.z=-999.;}
 dst[i]=a;}`;}
export const RENDER_COMMON=`
struct Particle {pos:vec4f,vel:vec4f,aux:vec4f};
struct Params {dt:f32,time:f32,count:u32,frame:u32,controls:vec4f,extra:vec4f,pointer:vec4f,camera:vec4f};
@group(0) @binding(0) var<uniform> p:Params;
@group(0) @binding(1) var<storage,read> particles:array<Particle>;
@group(0) @binding(2) var<storage,read> field:array<vec4f>;
struct Out {@builtin(position) position:vec4f,@location(0) color:vec4f,@location(1) uv:vec2f};
fn project(v:vec3f)->vec3f{let a=p.camera.z;let b=p.camera.w;let x=v.x*cos(a)+v.z*sin(a);let z=-v.x*sin(a)+v.z*cos(a);let y=v.y*cos(b)-z*sin(b);let zz=v.y*sin(b)+z*cos(b);return vec3f(x/max(1.,p.camera.x),y*min(1.,p.camera.x),zz)*p.camera.y;}
`;
export function renderShader(mode){return RENDER_COMMON+(mode.radius||`fn size(me:Particle)->f32{return 1.;}`)+(mode.color||`fn color(me:Particle)->vec4f{let phase=me.pos.w*1.8+me.aux.y*.3;let rgb=.52+.45*cos(vec3f(0.,2.1,4.2)+phase);return vec4f(rgb,select(.55,.06,me.aux.w<=0.));}`)+`
@vertex fn vs(@builtin(vertex_index) v:u32,@builtin(instance_index) i:u32)->Out{let a=particles[i];let corners=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(-1.,1.),vec2f(-1.,1.),vec2f(1.,-1.),vec2f(1.,1.));let uv=corners[v];let center=project(a.pos.xyz);let radius=.0045*clamp(sqrt(16384./f32(p.count)),.55,1.6)*size(a);var o:Out;o.position=vec4f(center.xy+uv*vec2f(radius/max(1.,p.camera.x),radius*min(1.,p.camera.x)),clamp(.5+center.z*.1,0.,1.),1.);o.color=color(a);o.uv=uv;return o;}
@fragment fn fs(o:Out)->@location(0) vec4f{let alpha=exp(-dot(o.uv,o.uv)*3.5)*o.color.a;return vec4f(o.color.rgb*alpha,alpha);}`;}
export function fieldRenderShader(mode){const colors={
 reaction:'return vec4f(vec3f(.1,.65,.85)*clamp(f.y*3.,0.,1.)+vec3f(.45,.12,.08)*clamp(1.-f.x,0.,1.),.8);',
 slime:'return vec4f(vec3f(.15,.9,.55)*clamp(f.x*.4,0.,1.),.7);',
 ants:'return vec4f(vec3f(.12,.5,1.)*clamp(f.x*.4,0.,1.)+vec3f(1.,.45,.12)*clamp(f.y*.4,0.,1.),.7);',
 crystal:'return vec4f(vec3f(.35,.75,1.)*clamp(f.x,0.,1.)+vec3f(.03,.1,.15)*clamp(f.y,0.,1.),.8);',
 lightning:'return vec4f(vec3f(.6,.65,1.)*clamp(f.x,0.,1.),.85);',
 mycelium:'return vec4f(vec3f(.8,.55,.2)*clamp(f.x*.5,0.,1.)+vec3f(.05,.3,.1)*clamp(f.y*.3,0.,1.),.8);',
 city:'return vec4f(vec3f(.7,.6,.32)*clamp(f.x,0.,1.)+vec3f(.1,.45,.65)*clamp(f.y,0.,1.),.8);'
};return RENDER_COMMON+(mode.fieldColor||`fn fieldColor(f:vec4f)->vec4f{${colors[mode.fieldStyle]||'return vec4f(vec3f(.08,.2,.4)*clamp(f.x,0.,1.),.6);'}}`)+`
@vertex fn vs(@builtin(vertex_index) v:u32)->Out{let corners=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(-1.,1.),vec2f(-1.,1.),vec2f(1.,-1.),vec2f(1.,1.));var o:Out;let uv=corners[v];o.position=vec4f(uv/vec2f(max(1.,p.camera.x),1./min(1.,p.camera.x))*p.camera.y, .9,1.);o.uv=uv*.5+.5;o.color=vec4f(1.);return o;}
@fragment fn fs(o:Out)->@location(0) vec4f{let xy=clamp(vec2i(o.uv*128.),vec2i(0),vec2i(127));return fieldColor(field[u32(xy.y*128+xy.x)]);}`;}
export const STATS=`
struct Particle{pos:vec4f,vel:vec4f,aux:vec4f};
@group(0) @binding(0) var<storage,read> a:array<Particle>;
@group(0) @binding(1) var<storage,read_write> stats:array<atomic<u32>>;
@group(0) @binding(2) var<storage,read> bins:array<u32>;
@group(0) @binding(3) var<storage,read> auditDeposits:array<vec4u>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){let i=id.x;if(i>=arrayLength(&a)){return;}if(i==0u){atomicStore(&stats[3],auditDeposits[16639u].y);}let me=a[i];let aliveFlag=me.aux.w>0.;if(aliveFlag){atomicAdd(&stats[0],1u);atomicAdd(&stats[4u+u32(clamp(me.pos.w,0.,7.))],1u);}
 atomicAdd(&stats[1],u32(clamp(me.aux.w,0.,100000.)*256.));atomicAdd(&stats[2],u32(clamp(length(me.vel.xyz),0.,10.)*1024.));
 if(me.aux.z== -999.||any(me.pos!=me.pos)||any(me.vel!=me.vel)||any(me.aux!=me.aux)){atomicAdd(&stats[3],1u);}
 atomicAdd(&stats[12],u32(clamp(me.aux.x+2.,0.,128.)*128.));atomicAdd(&stats[13],u32(clamp(me.vel.w,0.,100.)*1024.));atomicAdd(&stats[14],u32(clamp(me.aux.y,0.,20.)*1024.));atomicAdd(&stats[20u+u32(clamp((me.aux.x+1.)*9.99,0.,19.))],1u);
 if(i<4096u){atomicMax(&stats[15],bins[i]);if(bins[i]>32u){atomicAdd(&stats[16],bins[i]-32u);}}
}`;
