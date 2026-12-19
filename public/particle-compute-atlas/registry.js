export const VERSION = 'atlas-1.0.0';
export const PRESETS = [4096, 16384, 32768, 65536];
export const catalog = [
 ['boids-flocking','Boids flocking','Agents','agents'],['n-body-gravity','N-body gravity','Physics','physics'],
 ['slime-mold','Slime mold','Patterns','patterns'],['reaction-diffusion','Reaction diffusion','Patterns','patterns'],['ant-colonies','Ant colonies','Patterns','patterns'],
 ['sph-fluid','SPH fluid','Physics','physics'],['galactic-collisions','Galactic collisions','Physics','physics'],['artificial-life','Artificial life','Agents','agents'],
 ['neural-particle-brain','Neural particle brain','Agents','agents'],['predator-prey','Predator / prey','Agents','agents'],['nanomachine-construction','Nanomachine construction','Agents','agents'],
 ['ferrofluid','Ferrofluid','Physics','physics'],['particle-life','Particle life','Patterns','patterns'],['sand-and-erosion','Sand and erosion','Physics','physics'],
 ['fire-and-smoke','Fire and smoke','Physics','physics'],['electric-plasma','Electric plasma','Physics','physics'],['social-consensus','Social consensus','Agents','agents'],
 ['crowd-evacuation','Crowd evacuation','Agents','agents'],['ecosystem-food-web','Ecosystem food web','Agents','agents'],['crystal-growth','Crystal growth','Patterns','patterns'],
 ['planet-formation','Planet formation','Physics','physics'],['swarm-robotics','Swarm robotics','Agents','agents'],['mycelium-networks','Mycelium networks','Patterns','patterns'],
 ['ocean-currents','Ocean currents','Physics','physics'],['molecular-dynamics','Molecular dynamics','Physics','physics'],['immune-system-agents','Immune system agents','Agents','agents'],
 ['lightning-propagation','Lightning propagation','Patterns','patterns'],['particle-tornadoes','Particle tornadoes','Physics','physics'],['living-typography','Living typography','Presentation','typography'],
 ['procedural-cities','Procedural cities','Patterns','patterns']
].map(([id,title,category,module],i)=>Object.freeze({id,title,category,module,number:i+1}));
const loaded=new Map();
export async function loadMode(id){
 const entry=catalog.find(m=>m.id===id); if(!entry)throw Error('Unknown simulation: '+id);
 if(!loaded.has(entry.module)) loaded.set(entry.module,import(`./modes/${entry.module}.js`));
 const module=await loaded.get(entry.module), mode=module.modes.find(m=>m.id===id);
 if(!mode)throw Error('Simulation is missing: '+id);
 return {...entry,...mode};
}
export function seeded(seed){ let a=Number(seed)>>>0;return ()=>{a+=0x6D2B79F5;let t=Math.imul(a^a>>>15,1|a);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;}; }
export function parseSettings(value={}){
 const demo=catalog.some(m=>m.id===value.demo)?value.demo:catalog[0].id;
 const count=PRESETS.includes(Number(value.count))?Number(value.count):value.quality==='low'?4096:16384;
 const seed=Number.isFinite(Number(value.seed))?Number(value.seed)>>>0:42;
 return {demo,count,seed};
}
export function validatedControls(mode,values){return mode.controls.map((c,i)=>{
 const v=Number(values?.[i]??c.value); return Math.min(c.max,Math.max(c.min,Number.isFinite(v)?v:c.value));
});}
export function initialState(mode,n,seed,controls){
 const rng=seeded(seed),data=new Float32Array(n*12);
 for(let i=0;i<n;i++){ const v=mode.init(i,n,rng,controls);if(v.length!==12||!v.every(Number.isFinite))throw Error(mode.id+' invalid initialization at '+i);data.set(v,i*12); }
 const field=new Float32Array(128*128*4);
 if(mode.fieldInit)for(let y=0;y<128;y++)for(let x=0;x<128;x++)field.set(mode.fieldInit(x,y,rng,controls),(y*128+x)*4);
 return {data,field};
}
