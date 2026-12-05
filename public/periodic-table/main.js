import * as THREE from '/vendor/three.module.js';
import {familyColors,propertyUnits,matches,position,shellCounts,formatValue} from './model.js';
const $=id=>document.getElementById(id);
let elements=[], selected, visible=[], sceneUpdate=()=>{};
const text=(tag,content,className)=>{const el=document.createElement(tag);el.textContent=content;if(className)el.className=className;return el;};
function selectElement(element){
  selected=element;
  const details=$('details');details.replaceChildren();details.style.setProperty('--family',familyColors[element.GroupBlock]);
  details.append(text('div',`ATOMIC NUMBER ${element.AtomicNumber}`,'detail-number'),text('div',element.Symbol,'detail-symbol'),text('h2',element.Name,'detail-name'),text('div',element.GroupBlock,'family-pill'));
  const dl=document.createElement('dl');
  const properties=[['Atomic mass / weight',formatValue(element.AtomicWeight,'u')],['Standard state',formatValue(element.StandardState)],['Electronegativity',formatValue(element.Electronegativity,'Pauling')],['Atomic radius',formatValue(element.AtomicRadius,'pm')],['First ionization energy',formatValue(element.IonizationEnergy,'eV')],['Electron affinity',formatValue(element.ElectronAffinity,'eV')],['Melting point',formatValue(element.MeltingPoint,'K')],['Boiling point',formatValue(element.BoilingPoint,'K')],['Density',formatValue(element.Density,'g/cm³')],['Oxidation states',formatValue(element.OxidationStates)],['Discovered',formatValue(element.YearDiscovered)]];
  for(const [name,value] of properties)dl.append(text('dt',name),text('dd',value));details.append(dl);
  details.append(text('h3','Electron shells'),text('p',element.ElectronConfiguration||'Unavailable','shell-note'));
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg');svg.id='shells';svg.setAttribute('viewBox','0 0 260 260');svg.setAttribute('role','img');
  const counts=shellCounts(element,elements);svg.setAttribute('aria-label',`Illustrative electron shell populations: ${counts.join(', ')}`);
  const circle=(x,y,r,stroke,fill)=>{const c=document.createElementNS(ns,'circle');for(const [k,v]of Object.entries({cx:x,cy:y,r,stroke,fill}))c.setAttribute(k,v);svg.append(c);};
  circle(130,130,13,'none',familyColors[element.GroupBlock]);
  counts.forEach((count,i)=>{const r=27+i*13;circle(130,130,r,'#36516d','none');for(let k=0;k<count;k++){const a=k/count*Math.PI*2+i*.5;circle(130+Math.cos(a)*r,130+Math.sin(a)*r,2.4,'none','#d9eefb');}});
  details.append(svg,text('p',`Shell populations: ${counts.join(' · ')}. Illustrative only; rings are not physical electron paths.`,'shell-note'));
  const source=text('a','Element data & sources');source.href=`https://pubchem.ncbi.nlm.nih.gov/element/${element.AtomicNumber}`;source.target='_blank';source.rel='noopener';details.append(source);
  document.querySelectorAll('.element-card').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.number)===element.AtomicNumber)));
  sceneUpdate();
}
function filter(){
  visible=elements.filter(e=>matches(e,$('search').value,$('family').value));
  $('count').textContent=`${visible.length} of 118 elements`;
  const cards=$('cards');cards.replaceChildren();
  for(const e of visible){const button=document.createElement('button');button.type='button';button.className='element-card';button.dataset.number=e.AtomicNumber;button.style.setProperty('--family',familyColors[e.GroupBlock]);button.setAttribute('aria-pressed',String(e===selected));button.setAttribute('aria-label',`${e.AtomicNumber}, ${e.Name}, ${e.Symbol}, ${e.GroupBlock}`);button.append(text('small',`${e.AtomicNumber} · ${e.GroupBlock}`),text('strong',e.Symbol),text('span',e.Name));button.addEventListener('click',()=>selectElement(e));cards.append(button);}
  if(!visible.length)cards.append(text('p','No elements match. Try another name, symbol, number, or family.'));
  sceneUpdate();drawChart();
}
function drawChart(){
  const d3=window.d3;if(!d3){$('chart-summary').textContent='Comparison chart could not load. Atomic values remain available in element details.';return;}
  const property=$('property').value, measured=visible.filter(e=>typeof e[property]==='number' && Number.isFinite(e[property]));
  $('chart-summary').textContent=`${measured.length} reported values; ${visible.length-measured.length} unavailable. Select a bar to inspect its element.`;
  const container=d3.select('#chart');container.selectAll('*').remove();
  const width=1200,height=300,margin={left:65,right:20,top:20,bottom:55},innerWidth=width-margin.left-margin.right,innerHeight=height-margin.top-margin.bottom;
  const svg=container.append('svg').attr('viewBox',`0 0 ${width} ${height}`).attr('aria-label',`${$('property').selectedOptions[0].textContent} by atomic number; ${measured.length} reported values`);
  if(!measured.length){svg.append('text').attr('x',80).attr('y',100).attr('fill','#acbdd2').text('No reported values in this selection.');return;}
  const x=d3.scaleLinear().domain([0,119]).range([0,innerWidth]);
  const extent=d3.extent(measured,e=>e[property]); const y=d3.scaleLinear().domain([Math.min(0,extent[0]),Math.max(1,extent[1])]).nice().range([innerHeight,0]);
  const g=svg.append('g').attr('transform',`translate(${margin.left},${margin.top})`);
  g.append('g').attr('transform',`translate(0,${innerHeight})`).call(d3.axisBottom(x).ticks(12).tickFormat(d3.format('d')));
  g.append('g').call(d3.axisLeft(y).ticks(5));g.selectAll('.domain,.tick line').attr('stroke','#47617d');g.selectAll('.tick text').attr('fill','#b4c6dc').attr('font-size',14);
  const bars=g.selectAll('.bar').data(measured).join('rect').attr('class','bar').attr('x',e=>x(e.AtomicNumber)-3.5).attr('width',7).attr('y',e=>y(Math.max(0,e[property]))).attr('height',e=>Math.max(1,Math.abs(y(e[property])-y(0)))).attr('fill',e=>familyColors[e.GroupBlock]).attr('tabindex',0).attr('role','button').attr('aria-label',e=>`${e.Name}: ${e[property]} ${propertyUnits[property]}`).style('cursor','pointer').on('click',(_,e)=>selectElement(e)).on('keydown',(event,e)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectElement(e);}});
  bars.append('title').text(e=>`${e.Name} (${e.Symbol}): ${e[property]} ${propertyUnits[property]}`);
  svg.append('text').attr('x',width/2).attr('y',height-6).attr('fill','#b4c6dc').attr('text-anchor','middle').text('Atomic number');
}
function setupScene(){
  const host=$('scene');let renderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});}catch{host.append(text('p','3D rendering is unavailable in this browser. Explore every element with the cards below.'));$('scene-status').textContent='Element details, shells, search, and charts remain available.';return;}
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));host.append(renderer.domElement);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(43,1,1,12000),group=new THREE.Group();scene.add(group);
  const tiles=[],raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
  const geometry=new THREE.BoxGeometry(90,90,12);
  for(const e of elements){
    const canvas=document.createElement('canvas');canvas.width=192;canvas.height=192;const ctx=canvas.getContext('2d');ctx.fillStyle='#15243a';ctx.fillRect(0,0,192,192);ctx.strokeStyle=familyColors[e.GroupBlock];ctx.lineWidth=7;ctx.strokeRect(3,3,186,186);ctx.fillStyle=familyColors[e.GroupBlock];ctx.font='25px system-ui';ctx.fillText(String(e.AtomicNumber),14,35);ctx.font='bold 66px system-ui';ctx.textAlign='center';ctx.fillText(e.Symbol,96,108);ctx.fillStyle='#e1eaf6';ctx.font='19px system-ui';ctx.fillText(e.Name,96,151);ctx.font='16px system-ui';ctx.fillStyle='#a6b9d1';ctx.fillText(e.AtomicWeight,96,177);
    const texture=new THREE.CanvasTexture(canvas);const material=new THREE.MeshBasicMaterial({map:texture});const tile=new THREE.Mesh(geometry,material);const [col,row]=position(e.AtomicNumber);tile.position.set((col-9.5)*102,(5-row)*106,0);tile.userData.element=e;group.add(tile);tiles.push(tile);
  }
  group.rotation.x=.05;
  const render=()=>renderer.render(scene,camera);let baseDistance=2400;
  const resize=()=>{const {width,height}=host.getBoundingClientRect();camera.aspect=width/height;baseDistance=Math.max(1000/camera.aspect,550)/Math.tan(THREE.MathUtils.degToRad(camera.fov/2));camera.position.set(0,0,baseDistance);camera.updateProjectionMatrix();renderer.setSize(width,height,false);render();};new ResizeObserver(resize).observe(host);resize();
  sceneUpdate=()=>{const set=new Set(visible);for(const tile of tiles){tile.visible=set.has(tile.userData.element);tile.position.z=tile.userData.element===selected?35:0;tile.scale.setScalar(tile.userData.element===selected?1.05:1);}render();};
  let drag=null;
  host.addEventListener('pointerdown',event=>{if(event.button!==0)return;drag={x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,moved:false};host.setPointerCapture(event.pointerId);});
  host.addEventListener('pointermove',event=>{if(!drag)return;const dx=event.clientX-drag.x,dy=event.clientY-drag.y;if(Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)>5)drag.moved=true;group.rotation.y=Math.max(-.7,Math.min(.7,group.rotation.y+dx*.003));group.rotation.x=Math.max(-.6,Math.min(.6,group.rotation.x+dy*.003));drag.x=event.clientX;drag.y=event.clientY;render();});
  host.addEventListener('pointerup',event=>{if(!drag)return;const clicked=!drag.moved;drag=null;if(!clicked)return;const rect=host.getBoundingClientRect();pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,camera);const hit=raycaster.intersectObjects(tiles).find(h=>h.object.visible);if(hit)selectElement(hit.object.userData.element);});
  host.addEventListener('pointercancel',()=>{drag=null;});
  host.addEventListener('wheel',event=>{event.preventDefault();camera.position.z=THREE.MathUtils.clamp(camera.position.z*Math.exp(event.deltaY*.001),500,baseDistance*2);render();},{passive:false});
  $('reset').addEventListener('click',()=>{group.rotation.set(.05,0,0);camera.position.z=baseDistance;render();});
}
try{
  const response=await fetch('/periodic-table/elements.json');if(!response.ok)throw Error('Element data request failed');
  elements=(await response.json()).elements;if(elements.length!==118)throw Error('Incomplete element snapshot');
  for(const [family,color]of Object.entries(familyColors)){const option=text('option',family);option.value=family;$('family').append(option);const key=text('span',family,'key');key.style.setProperty('--family',color);$('legend').append(key);}
  $('search').addEventListener('input',filter);$('family').addEventListener('change',filter);$('property').addEventListener('change',drawChart);
  visible=elements;setupScene();selectElement(elements[0]);filter();
}catch(error){$('details').replaceChildren(text('h2','Element explorer could not load'),text('p','Reload to try again. Scientific data is also available through the source links below.'));console.error(error);}
