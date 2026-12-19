// Outcome checks for GPU readbacks. These do not execute or emulate the kernels.
// Pass Float32Array (or ordinary arrays) from particle and field snapshots.
// Short runs are expected to fail mechanisms that need a complete foraging trip.
export const PATTERN_STEPS = Object.freeze({
  'slime-mold': 600,
  'reaction-diffusion': 1800,
  'ant-colonies': 1800,
  'particle-life': 600,
  'crystal-growth': 600,
  'mycelium-networks': 2400,
  'lightning-propagation': 600,
  'procedural-cities': 600,
});

const finite = a => a && a.length > 0 && Array.from(a).every(Number.isFinite);
const channel = (a, c) => {const out = []; for (let i = c; i < a.length; i += 4) out.push(a[i]); return out;};
const sum = a => a.reduce((s, x) => s + x, 0);
const mean = a => sum(a) / Math.max(a.length, 1);
const variance = a => {const m = mean(a); return mean(a.map(v => (v - m) ** 2));};
const cell = (x, y, side) => [Math.max(0, Math.min(side - 1, Math.floor((x + 1) * .5 * side))), Math.max(0, Math.min(side - 1, Math.floor((y + 1) * .5 * side)))];
const particleCount = (a, predicate) => {let n = 0; for (let i = 0; i < a.length; i += 12) if (predicate(a, i)) n++; return n;};
const particleSum = (a, c) => {let v = 0; for (let i = c; i < a.length; i += 12) v += a[i]; return v;};
const displacement = (a, b) => {let v = 0; for (let i = 0; i < a.length; i += 12) v += Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]); return v / Math.max(1, a.length / 12);};

function topology(values, threshold, side = 128, seedMask) {
  const mask = values.map(v => v > threshold), seen = new Uint8Array(values.length);
  let occupied = 0, components = 0, largest = 0, rooted = 0, minY = side, maxY = -1, perimeter = 0, forks = 0;
  const rows = new Uint32Array(side);
  for (let k = 0; k < mask.length; k++) {
    if (!mask[k]) continue;
    occupied++; const x = k % side, y = Math.floor(k / side); rows[y]++; minY = Math.min(y, minY); maxY = Math.max(y, maxY);
    const at = (xx, yy) => xx >= 0 && xx < side && yy >= 0 && yy < side && mask[yy * side + xx];
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) if (!at(x + dx, y + dy)) perimeter++;
    if (!seedMask?.[k] && y > 0 && [-1,0,1].filter(dx => at(x + dx, y - 1)).length > 1) forks++;
    if (seen[k]) continue;
    components++; const queue = [k]; seen[k] = 1; let touchesSeed = Boolean(seedMask?.[k]);
    for (let p = 0; p < queue.length; p++) {
      const q = queue[p], qx = q % side, qy = Math.floor(q / side);
      if (seedMask?.[q]) touchesSeed = true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = qx + dx, yy = qy + dy, j = yy * side + xx;
        if (xx < 0 || xx >= side || yy < 0 || yy >= side || !mask[j] || seen[j]) continue;
        seen[j] = 1; queue.push(j);
      }
    }
    largest = Math.max(largest, queue.length); if (touchesSeed) rooted += queue.length;
  }
  return {occupied,components,largest,rooted,minY,maxY,perimeter,forks,maxWidth:Math.max(...rows),perimeterPerCell:perimeter/Math.max(1,occupied)};
}

function speciesPairs(data, radius) {
  const bins = new Map(), side = 32, output = new Float64Array(16), n = data.length / 12;
  for (let i = 0; i < n; i++) {const [x,y] = cell(data[i*12],data[i*12+1],side), k = y*side+x; if (!bins.has(k)) bins.set(k,[]); bins.get(k).push(i);}
  const reach = Math.ceil(radius * side / 2), stride = Math.max(1,Math.floor(n/512)); let comparisons = 0;
  for (let i = 0; i < n; i += stride) {
    const [x,y] = cell(data[i*12],data[i*12+1],side), type = Math.round(data[i*12+3]);
    for (let dy=-reach;dy<=reach;dy++) for(let dx=-reach;dx<=reach;dx++) {
      if(x+dx<0||x+dx>=side||y+dy<0||y+dy>=side) continue;
      for (const j of bins.get((y+dy)*side+x+dx)||[]) {
        if(i===j)continue;const d=Math.hypot(data[i*12]-data[j*12],data[i*12+1]-data[j*12+1]);
        if(d<radius){output[type*4+Math.round(data[j*12+3])]++;comparisons++;}
      }
    }
  }
  return Array.from(output, v=>v/Math.max(1,comparisons));
}

export function assessPatterns(id, {initial, final, fieldInitial, fieldFinal, controls = [], steps = 0} = {}) {
  const checks = [], add = (name, passed, value, criterion) => checks.push({name,passed:Boolean(passed),value,criterion});
  add('Recognized pattern model',Object.hasOwn(PATTERN_STEPS,id),id,'One of the eight pattern/network model IDs');
  add('Finite complete GPU particle readbacks',finite(initial)&&finite(final)&&initial.length===final.length&&initial.length%12===0,{initial:initial?.length,final:final?.length},'Equal nonempty arrays, 12 floats per agent; all finite');
  if (!checks.every(c=>c.passed)) return {passed:false,checks};
  const n = final.length/12;
  if(id==='particle-life') {
    const species = a => Array.from({length:4},(_,s)=>particleCount(a,(d,k)=>Math.round(d[k+3])===s));
    const before=species(initial),after=species(final),r=controls[2]||.08;
    const p0=speciesPairs(initial,r),p1=speciesPairs(final,r),pairChange=sum(p0.map((v,i)=>Math.abs(v-p1[i])));
    let velocityChange=0;for(let i=0;i<final.length;i+=12)velocityChange+=Math.hypot(final[i+4]-initial[i+4],final[i+5]-initial[i+5]);velocityChange/=n;
    add('Four species remain distinct and conserved',after.every((v,i)=>v===before[i]&&v>0),{before,after},'No recoloring or species conversion');
    add('Force-driven motion changes trajectories',displacement(initial,final)>.02&&velocityChange>.003,{meanDisplacement:displacement(initial,final),meanVelocityChange:velocityChange},'Mean displacement > .02 and velocity change > .003 world units');
    add('Species neighborhood correlations reorganize',pairChange>.001,{pairCorrelationChange:pairChange,initial:p0,final:p1},'Local species-pair distribution changes by > .001 L1');
    return {passed:checks.every(c=>c.passed),checks};
  }
  add('Finite complete GPU field readbacks',finite(fieldInitial)&&finite(fieldFinal)&&fieldInitial.length===fieldFinal.length&&fieldFinal.length===128*128*4,{initial:fieldInitial?.length,final:fieldFinal?.length},'Two complete 128 × 128 × 4 finite arrays');
  if(!checks.at(-1).passed)return {passed:false,checks};
  const a=channel(fieldInitial,0),b=channel(fieldFinal,0),a1=channel(fieldInitial,1),b1=channel(fieldFinal,1),a2=channel(fieldInitial,2),b2=channel(fieldFinal,2);
  if(id==='slime-mold') {
    const avg=mean(b),sd=Math.sqrt(variance(b)),network=topology(b,avg+sd*.5);
    add('Persistent trail mass is deposited',sum(b)>sum(a)+1,{initial:sum(a),final:sum(b)},'Trail field total increases by > 1');
    add('Trail reinforcement is spatially concentrated',avg>0&&sd/avg>.1&&Math.max(...b)>avg*1.5,{coefficientOfVariation:sd/Math.max(avg,1e-9),mean:avg,peak:Math.max(...b)},'Nonuniform connected trail concentrations, not a flat wash');
    add('Trail corridors span connected cells',network.largest>=12,network,'At least 12 connected above-background cells');
    add('Agents traverse the deposited network',displacement(initial,final)>.025,displacement(initial,final),'Mean movement > .025 world units');
  } else if(id==='reaction-diffusion') {
    const bounded=[...b,...b1].every(v=>v>=-1e-5&&v<=1.00001),changed=mean(b.map((v,i)=>Math.abs(v-a[i])+Math.abs(b1[i]-a1[i])));
    let front=0,active=0,uOnActive=0;for(let i=0;i<b1.length;i++){if(b1[i]>.08){active++;uOnActive+=b[i];if(a1[i]<.01)front++;}}
    const shape=topology(b1,.08);
    add('Both chemical concentrations stay bounded',bounded,{u:[Math.min(...b),Math.max(...b)],v:[Math.min(...b1),Math.max(...b1)]},'U and V remain in [0,1]');
    add('Chemistry evolves beyond the initial seed',changed>.001&&front>5,{meanChemicalChange:changed,newAutocatalystCells:front},'Mean change > .001 and > 5 active cells outside seeded patches');
    add('Catalytic regions consume the reactant',active>8&&uOnActive/Math.max(active,1)<mean(b)-.05,{activeCells:active,uInside:uOnActive/Math.max(active,1),uOverall:mean(b),shape},'High-V regions have depleted U by > .05 relative to the field mean');
    add('Spatial reaction fronts remain localized',active>8&&active<b1.length*.9&&shape.perimeter>12,shape,'Nonempty chemical fronts with spatial boundaries');
  } else if(id==='ant-colonies') {
    const carrying=particleCount(final,(d,k)=>d[k+8]>.5),delivered=particleSum(final,9)-particleSum(initial,9);
    const depleted=sum(a2.map((v,i)=>Math.max(0,v-b2[i])));
    add('Foragers pick up food and retain both roles',carrying>0&&carrying<n,{carrying,searching:n-carrying},'Some ants carry food while others search');
    add('Food completes a pickup-to-home trip',delivered>0,{deliveredUnits:delivered,simulatedSeconds:steps/60},'At least one delivered unit recorded only at the nest; allow travel time');
    add('Home and successful food trails coexist',sum(b)>1&&sum(b1)>1,{foodTrail:sum(b),homeTrail:sum(b1)},'Both distinct pheromone fields become positive');
    add('Foraging consumes the food field',depleted>.01,{depletedFood:depleted},'Food uptake leaves a measurable deficit after renewal');
  } else if(id==='crystal-growth') {
    const seed=a.map(v=>v>.5),before=topology(a,.5),after=topology(b,.5,128,seed),frozen=particleCount(final,(d,k)=>d[k+8]>.5),movingFrozen=particleCount(final,(d,k)=>d[k+8]>.5&&Math.hypot(d[k+4],d[k+5],d[k+6])>1e-5);
    add('New crystal occupies additional cells',after.occupied>before.occupied+8,{initial:before.occupied,final:after.occupied},'At least 9 new occupied cells beyond the seed');
    add('Aggregation remains attached to the seed',after.rooted>=after.occupied*.98,after,'At least 98% of occupied cells belong to seed-rooted 8-connected components');
    add('Walkers undergo irreversible attachment',frozen>8&&movingFrozen===0,{frozen,movingFrozen},'Attached particles exist and have zero velocity');
    add('Crystal has an advancing rough interface',after.perimeter>before.perimeter+8,after,'The occupancy boundary expands and gains interface length');
  } else if(id==='mycelium-networks') {
    const tips0=particleCount(initial,(d,k)=>d[k+8]>.5),tips=particleCount(final,(d,k)=>d[k+8]>.5),carrying=particleCount(final,(d,k)=>d[k+8]>1.5);
    let farEdges=0;for(let i=0;i<b.length;i++){const x=(i%128+.5)/64-1,y=(Math.floor(i/128)+.5)/64-1;if(b[i]>.01&&Math.hypot(x,y)>.2)farEdges++;}
    add('Tips branch from the initial population',tips>tips0,{initialTips:tips0,finalTips:tips},'Active tip count grows beyond the initial 24');
    add('Hyphae extend beyond the inoculation region',farEdges>12,{farFilamentCells:farEdges},'More than 12 persistent filament cells farther than .2 from origin');
    add('Nutrients reinforce productive network edges',sum(b1)>.01,{reinforcement:sum(b1),returningTips:carrying},'A nonzero productive reinforcement field follows nutrient uptake');
    add('Nutrient patches are actually consumed',sum(a2.map((v,i)=>Math.max(0,v-b2[i])))>.001,{nutrientDeficit:sum(a2.map((v,i)=>Math.max(0,v-b2[i])))},'Nutrient deficit persists despite replenishment');
  } else if(id==='lightning-propagation') {
    const seed=a.map(v=>v>.5),before=topology(a,.5),after=topology(b,.5,128,seed);
    add('Conductive arcs grow from the source',after.occupied>before.occupied+24&&after.rooted>=after.occupied*.98,{initial:before,final:after},'At least 25 new cells; at least 98% remain source-connected');
    add('Leaders propagate toward the ground electrode',after.minY<before.minY-8,{initialLowestRow:before.minY,finalLowestRow:after.minY},'Downward reach increases by more than 8 lattice rows');
    add('New conductive branches appear',after.forks>0,{newForkJunctions:after.forks,maxArcWidth:after.maxWidth},'At least one newly grown parent has two downward children');
    add('Electric potential stays bounded',b1.every(v=>v>=-1e-5&&v<=1.00001),{minimum:Math.min(...b1),maximum:Math.max(...b1)},'Potential stays in normalized [0,1]');
  } else if(id==='procedural-cities') {
    const seed=a.map(v=>v>.02),before=topology(a,.02),after=topology(b,.02,128,seed);let newSettled=0,adjacent=0,waterRoad=0;
    for(let i=0;i<b.length;i++) {if(b[i]>.02&&fieldFinal[i*4+3]>.95)waterRoad++;if(b1[i]-a1[i]>.001){newSettled++;const x=i%128,y=Math.floor(i/128);if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>x+dx>=0&&x+dx<128&&y+dy>=0&&y+dy<128&&b[(y+dy)*128+x+dx]>.02))adjacent++;}}
    add('Connected roads extend from the hubs',after.occupied>before.occupied+20&&after.rooted>=after.occupied*.95,{initialRoadCells:before.occupied,finalRoadCells:after.occupied,rooted:after.rooted},'More than 20 new road cells; 95% remain connected to seeded hubs');
    add('New settlements grow next to infrastructure',newSettled>5&&adjacent/Math.max(newSettled,1)>.8,{newSettlementCells:newSettled,roadAdjacent:adjacent},'At least 6 new settlement cells; 80% are road-adjacent');
    add('Road growth respects the lake constraint',waterRoad/Math.max(1,after.occupied)<.05,{waterRoadCells:waterRoad,totalRoadCells:after.occupied},'Fewer than 5% of road cells enter the synthetic lake');
    add('Accessibility propagates away from the hubs',b2.some((v,i)=>v>a2[i]+.001),{newAccessibleCells:b2.filter((v,i)=>v>a2[i]+.001).length},'Accessibility increases outside initial hub cells');
  }
  return {passed:checks.every(c=>c.passed),checks};
}

// Run two Gray–Scott presets independently and compare their measured morphology.
// Supply each result of field readback; this does not label a regime from its name.
export function compareReactionRegimes(fieldA,fieldB) {
  if(!finite(fieldA)||!finite(fieldB)||fieldA.length!==fieldB.length)return {passed:false,reason:'Complete finite field readbacks are required'};
  const a=channel(fieldA,1),b=channel(fieldB,1),shapeA=topology(a,.08),shapeB=topology(b,.08),difference=mean(a.map((v,i)=>Math.abs(v-b[i])));
  return {passed:difference>.002&&(shapeA.occupied!==shapeB.occupied||shapeA.components!==shapeB.components||shapeA.perimeter!==shapeB.perimeter),meanConcentrationDifference:difference,shapeA,shapeB};
}
