export const modes=[{
 id:'living-typography',title:'Living typography',dimension:3,category:'Presentation',
 description:'Each particle owns a sampled point on a phrase. Damped springs, local separation and a coherent swarm force rebuild the letters after a disturbance. Change the phrase to send the same particles to new targets.',
 note:'Text is raster-sampled once on the CPU. All particle motion, springs and neighbor avoidance run in WebGPU compute. Orbit to inspect the shallow 3D letter volume.',
 controls:[{label:'Spring stiffness',min:0.1,max:8,step:0.1,value:3},{label:'Damping',min:0.1,max:5,step:0.1,value:2},{label:'Swarm turbulence',min:0,max:2,step:0.05,value:0.15},{label:'Letter depth',min:0,max:0.5,step:0.01,value:0.08}],
 init(i,n,r){const a=r()*6.283,s=Math.sqrt(r())*.95;return [Math.cos(a)*s,Math.sin(a)*s,(r()-.5)*.3,i%4,0,0,0,1,0,r(),0,1];},
 particle:`fn update(i:u32,me0:Particle)->Particle{
 var me=me0; var textPoint=targets[i].xyz;textPoint.z*=p.controls.w;
 var repel=vec3f(0.); let own=cell(me.pos.xy);
 for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){let c=own+vec2i(x,y);let total=neighborCount(c);for(var k=0u;k<total;k++){
 let j=neighborId(c,k);if(j==i){continue;}let d=me.pos.xyz-src[j].pos.xyz;let d2=dot(d,d);if(d2>0.000001&&d2<0.0001){repel+=d/(d2+.0001);}
 }}}
 let noise=vec3f(sin(me.pos.y*8.+p.time),cos(me.pos.x*9.-p.time),sin(p.time+me.aux.y*8.));
 let force=(textPoint-me.pos.xyz)*p.controls.x-me.vel.xyz*p.controls.y+noise*p.controls.z+repel*.004+pointerForce(me.pos.xyz,2.);
 me.vel=vec4f(limit(me.vel.xyz+force*p.dt,2.),1.);me.pos=vec4f(me.pos.xyz+me.vel.xyz*p.dt,me.pos.w);me.aux.x=length(textPoint-me.pos.xyz);return bounce(me);
 }`
}];
export function textTargets(n,seed,phrase='EMERGE'){
 const c=document.createElement('canvas');c.width=768;c.height=256;const g=c.getContext('2d',{willReadFrequently:true});
 g.fillStyle='white';g.font=`900 ${Math.min(180,1000/Math.max(3,phrase.length))}px system-ui`;g.textAlign='center';g.textBaseline='middle';g.fillText(phrase.slice(0,24),384,128,720);
 const a=g.getImageData(0,0,768,256).data,points=[];for(let y=0;y<256;y+=2)for(let x=0;x<768;x+=2)if(a[(y*768+x)*4+3]>100)points.push([x/768*1.8-.9,.3-y/256*.6]);
 if(!points.length)points.push([0,0]);let s=seed>>>0;const random=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 const out=new Float32Array(n*4);for(let i=0;i<n;i++){const p=points[Math.floor(random()*points.length)];out.set([p[0]+(random()-.5)*.004,p[1]+(random()-.5)*.004,random()-.5,1],i*4);}return out;
}
