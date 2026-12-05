// Jolt Physics 1.1.1, the build vendored in public/vendor/jolt-physics-1.1.1 (shared with Contraption Lab).
export const H=1.05,W=.37,D=.15,STEP=1/120,SPACING=.42;
export const patterns=[
 {name:'Straight line',accent:'#a9edc1',end:'#f4e0a1',tag:'Linear'},
 {name:'Sine wave',accent:'#75c8f3',end:'#c4a6fa',tag:'Curved'},
 {name:'Expanding spiral',accent:'#ffc17d',end:'#f87998',tag:'Radial'},
 {name:'Serpentine',accent:'#d3eb83',end:'#70d9dc',tag:'Switchbacks'},
 {name:'Circular arc',accent:'#e8a4ee',end:'#99baff',tag:'Angular'}
];
function sample(f,n=1000){return Array.from({length:n+1},(_,i)=>f(i/n))}
function resample(raw){const out=[raw[0]],d=[0];for(let i=1;i<raw.length;i++)d.push(d[i-1]+Math.hypot(raw[i][0]-raw[i-1][0],raw[i][1]-raw[i-1][1]));let i=1;for(let s=SPACING;s<d.at(-1);s+=SPACING){while(d[i]<s)i++;const a=raw[i-1],b=raw[i],t=(s-d[i-1])/(d[i]-d[i-1]);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}return out}
export function layout(id){
 let raw;
 if(id===0)raw=sample(t=>[-8+16*t,0]);
 else if(id===1)raw=sample(t=>[-7+14*t,1.4*Math.sin(t*Math.PI*3)]);
 else if(id===2)raw=sample(t=>{const a=t*Math.PI*3.4,r=1.7+3.9*t;return [r*Math.cos(a),r*Math.sin(a)]});
 else if(id===3){raw=[];const L=9,R=1.4;for(let j=0;j<3;j++){const z=(j-1)*2*R,dir=j%2?-1:1;for(let k=0;k<=100;k++)raw.push([dir*(-L/2+L*k/100),z]);if(j<2)for(let k=1;k<=80;k++){const a=-Math.PI/2+Math.PI*k/80;raw.push([dir*(L/2+R*Math.cos(a)),z+R+R*Math.sin(a)]);}}}
 else raw=sample(t=>{const a=t*Math.PI*1.7;return [4.8*Math.cos(a),4.8*Math.sin(a)]});
 return resample(raw).map(([x,z],i,a)=>{const p=a[Math.max(0,i-1)],q=a[Math.min(i+1,a.length-1)];return {x,z,theta:Math.atan2(q[0]-p[0],q[1]-p[1])}});
}
export function createPhysics(J,id){
 const points=layout(id),settings=new J.JoltSettings();
 settings.mMaxBodies=512;settings.mMaxBodyPairs=8192;settings.mMaxContactConstraints=4096;
 const filter=new J.ObjectLayerPairFilterTable(2);filter.EnableCollision(0,1);filter.EnableCollision(1,1);
 const broad=new J.BroadPhaseLayerInterfaceTable(2,2);broad.MapObjectToBroadPhaseLayer(0,new J.BroadPhaseLayer(0));broad.MapObjectToBroadPhaseLayer(1,new J.BroadPhaseLayer(1));
 settings.mObjectLayerPairFilter=filter;settings.mBroadPhaseLayerInterface=broad;settings.mObjectVsBroadPhaseLayerFilter=new J.ObjectVsBroadPhaseLayerFilterTable(broad,2,filter,2);
 const world=new J.JoltInterface(settings);J.destroy(settings);const bi=world.GetPhysicsSystem().GetBodyInterface();
 const vec=(x,y,z)=>new J.Vec3(x,y,z),pos=(x,y,z)=>new (J.RVec3||J.Vec3)(x,y,z),quat=(theta)=>new J.Quat(0,Math.sin(theta/2),0,Math.cos(theta/2));
 function shape(x,y,z){const v=vec(x/2,y/2,z/2),s=new J.BoxShape(v,.01,null);J.destroy(v);return s;}
 function add(s,x,y,z,t,dynamic){const p=pos(x,y,z),q=quat(t),cfg=new J.BodyCreationSettings(s,p,q,dynamic?J.EMotionType_Dynamic:J.EMotionType_Static,dynamic?1:0);cfg.mFriction=.7;cfg.mRestitution=.01;if(dynamic){cfg.mAngularDamping=.02;cfg.mLinearDamping=.02;}const b=bi.CreateBody(cfg);bi.AddBody(b.GetID(),J.EActivation_Activate);J.destroy(cfg);J.destroy(p);J.destroy(q);return b;}
 const floor=shape(38,.4,38),brick=shape(W,H,D);add(floor,0,-.2,0,0,false);
 const bodies=points.map(p=>add(brick,p.x,H/2+.002,p.z,p.theta,true));
 function tip(i=0){if(!bodies[i])return;const {theta}=points[i],v=vec(Math.sin(theta)*.22,0,Math.cos(theta)*.22),w=vec(Math.cos(theta)*4.5,0,-Math.sin(theta)*4.5),bid=bodies[i].GetID();bi.SetLinearAndAngularVelocity(bid,v,w);bi.ActivateBody(bid);J.destroy(v);J.destroy(w);}
 function reset(){const zero=vec(0,0,0);for(let i=0;i<bodies.length;i++){const a=points[i],p=pos(a.x,H/2+.002,a.z),q=quat(a.theta),bid=bodies[i].GetID();bi.SetPositionAndRotation(bid,p,q,J.EActivation_Activate);bi.SetLinearAndAngularVelocity(bid,zero,zero);J.destroy(p);J.destroy(q);}J.destroy(zero);}
 function read(i){const p=bodies[i].GetPosition(),q=bodies[i].GetRotation();return {x:p.GetX(),y:p.GetY(),z:p.GetZ(),qx:q.GetX(),qy:q.GetY(),qz:q.GetZ(),qw:q.GetW()};}
 function fallen(){let n=0;for(let i=0;i<bodies.length;i++){const q=bodies[i].GetRotation();if(Math.abs(1-2*(q.GetX()**2+q.GetZ()**2))<.72)n++;}return n;}
 return {points,bodies,tip,reset,read,fallen,step:()=>world.Step(STEP,1)};
}
