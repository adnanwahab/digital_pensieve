import {TOTAL,DEFAULT_DAY,GENRES,THEMES,validId,validDay,generateJournal,generatePreview,filterSize,idFromOffset,sampleSummary} from './generator.mjs';
const $=s=>document.querySelector(s), fmt=n=>Number(n).toLocaleString('en-US');
let apiEnabled=false,activeJournal=null,selectedId=1,day=DEFAULT_DAY,mode='collective',filterGenre='all',filterTheme='all',nextCursor='0',loading=false,feedExhausted=false,lastRows=0,feedGeneration=0,journalGeneration=0,collectiveGeneration=0,storageLoading=false;
const themeColor=Object.fromEntries(THEMES), THEME_NAMES=THEMES.map(([name])=>name);
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const backendHint=$('#backendStatus');
function queryURL(path,params={}){const q=new URLSearchParams(params);return path+(q.size?'?'+q:'');}
async function requestAPI(path,params){const response=await fetch(queryURL(path,params),{headers:{'Accept':'application/json'},signal:AbortSignal.timeout(7000)});if(!response.ok)throw Error(`Cloudflare API ${response.status}`);return response.json();}
async function getFeed(cursor,limit=28,selection={day,genre:filterGenre,theme:filterTheme}){
 if(apiEnabled){try{return {...await requestAPI('/api/feed',{...selection,cursor,limit}),clientSource:'cloudflare-api'};}catch(error){console.warn('Falling back to local feed',error);}}
 const total=filterSize(selection.genre,selection.theme),items=[];
 for(let i=0;i<limit;i++){const id=idFromOffset(Number(cursor)+i,selection.genre,selection.theme);if(id===null)break;items.push(generatePreview(id,selection.day));}
 return {items,total,nextCursor:Number(cursor)+items.length<total?String(Number(cursor)+items.length):null,clientSource:'local-fallback'};
}
async function getOne(id,journalDay){
 if(apiEnabled){try{return {...await requestAPI(`/api/journal/${id}`,{day:journalDay}),clientSource:'cloudflare-api'};}catch(error){if(error.message.includes('410'))throw Error('This record was withdrawn');console.warn('Journal API unavailable',error);}}
 return {...generateJournal(id,journalDay),storage:'deterministic-virtual',clientSource:'local-fallback'};
}
async function getCollective(){
 if(apiEnabled){try{return {...await requestAPI('/api/collective',{day,sample:1600}),clientSource:'cloudflare-api'};}catch(error){console.warn('Local collective sample',error);}}
 return {...sampleSummary(1600,day),clientSource:'local-fallback'};
}
const finite=(value,fallback=null)=>Number.isFinite(Number(value))&&value!==null&&value!==''?Number(value):fallback;
function formatBytes(value){const n=finite(value);if(n===null)return '—';if(n===0)return '0 B';const unit=Math.min(4,Math.floor(Math.log(Math.max(1,n))/Math.log(1000)));return `${(n/1000**unit).toLocaleString('en-US',{maximumFractionDigits:unit?2:0})} ${['B','KB','MB','GB','TB'][unit]}`;}
function formatUSD(value){const n=finite(value);return n===null?'Not measured':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(n);}
function renderArchiveStatus(response){
 const progress=response.archiveProgress||response.progress||{},metrics=response.metrics||{},cost=response.cost||response.costs||response.budget||{},run=response.runs?.[0];
 const packs=finite(response.r2ArchiveObjects,0),physical=finite(response.physicalArchivedJournals,0);
 const target=finite(progress.targetPacks??progress.target_packs??run?.target_packs,500000);
 const dispatched=finite(progress.dispatchedPacks??progress.dispatched??run?.next_pack,0);
 const pending=finite(response.pendingPacks??progress.pendingPacks),failed=finite(response.failedPacks??progress.failedPacks);
 const percent=target>0?Math.max(0,Math.min(100,packs/target*100)):0;
 const state=progress.state||progress.status||(run?.active?'Archiving':run?'Paused / dispatched':'No archive job active');
 $('#physicalCount').textContent=fmt(physical);$('#storagePacks').textContent=fmt(packs);
 $('#archiveBytes').textContent=formatBytes(response.bytesStored??response.archivedBytes??metrics.bytesStored);
 $('#archivePending').textContent=pending===null?'—':fmt(pending);$('#archiveFailed').textContent=failed===null?'—':fmt(failed);
 $('#archiveDispatch').textContent=`${fmt(dispatched)} / ${fmt(target)} packs`;
 $('#archiveState').textContent=String(state).replaceAll('_',' ');
 $('#archiveProgress').value=percent;$('#archiveProgress').setAttribute('aria-valuetext',`${fmt(packs)} of ${fmt(target)} packs physically stored`);
 $('#archiveProgressText').textContent=`${percent.toLocaleString('en-US',{maximumFractionDigits:4})}% physically stored toward ${fmt(target*1000)} records`;
 const projected=finite(cost.projectedUsd??cost.projectedTotalUsd??cost.projectedFirstMonthUsd??cost.estimatedTotalUsd);
 const measured=finite(cost.measuredUsd??cost.measuredCostUsd??cost.observedUsd??cost.estimatedAccruedUsd);
 const ceiling=finite(cost.budgetUsd??cost.budgetCeilingUsd??cost.ceilingUsd,25);
 $('#archiveCost').textContent=`${formatUSD(projected)} / ${formatUSD(ceiling)} ceiling`;
 $('#archiveMeasuredCost').textContent=measured===null?'Measured charges unavailable':`Observed estimate: ${formatUSD(measured)}`;
 $('#archiveBudgetNote').textContent=cost.approvalRequired?'Full backfill awaits cost approval.':cost.basis||cost.note||'Projection uses pilot measurements when available. Account invoices may include other workloads.';
 $('#archiveBudgetNote').classList.toggle('needs-attention',Boolean(cost.approvalRequired));
 $('#storageUpdated').textContent=`Updated ${new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})} · refreshes every 15 s`;
 backendHint.className='backend online';
 backendHint.textContent=`● Connected to Cloudflare R2 / D1 · ${String(state).replaceAll('_',' ')}`;
}
async function updateStorage(){
 if(storageLoading)return;storageLoading=true;$('#refreshStorage').disabled=true;
 try{
  let response;
  try{response=await requestAPI('/api/status');}catch{response=await requestAPI('/api/storage');}
  apiEnabled=true;
  renderArchiveStatus(response);
  if(lastRows===0)$('#feedMode').textContent='API PREVIEWS';
 }catch(error){
  apiEnabled=false;$('#physicalCount').textContent='—';$('#storagePacks').textContent='—';
  for(const id of ['archiveBytes','archivePending','archiveFailed','archiveDispatch'])$('#'+id).textContent='—';
  $('#archiveState').textContent='Storage status unavailable';$('#archiveProgress').value=0;$('#archiveProgressText').textContent='Reconnect to verify physical archive progress';
  $('#archiveCost').textContent='Projection unavailable';$('#archiveMeasuredCost').textContent='Measured charges unavailable';$('#archiveBudgetNote').textContent='No live cost or storage claim is available while disconnected.';$('#storageUpdated').textContent='Last refresh failed · retries every 15 s';
  backendHint.className='backend offline';backendHint.textContent='● Local synthetic explorer · Cloudflare storage not connected';
  $('#feedMode').textContent='LOCAL VIRTUAL';
 }finally{storageLoading=false;$('#refreshStorage').disabled=false;}
}

const genres=$('#genreSelect'),themes=$('#themeSelect');
GENRES.forEach(genre=>{const e=document.createElement('option');e.value=genre;e.textContent=genre;genres.append(e)});
THEMES.forEach(([theme])=>{const e=document.createElement('option');e.value=theme;e.textContent=theme;themes.append(e)});
function setFeedStart(cursor=0){feedGeneration++;nextCursor=String(cursor);loading=false;feedExhausted=false;lastRows=0;$('#feedItems').replaceChildren();$('#feedScroller').scrollTop=0;$('#feedCounter').textContent=`${fmt(filterSize(filterGenre,filterTheme))} matching fictional records`;loadMore();}
function buildCard(j){
 const row=document.createElement('article');row.className='feed-card'+(j.id===selectedId?' selected':'');row.dataset.id=String(j.id);row.tabIndex=0;row.role='button';row.setAttribute('aria-label',`Open journal ${j.id}, ${j.genre}`);
 const first=document.createElement('div');first.className='topline';
 const strong=document.createElement('strong');strong.textContent='#'+fmt(j.id);const genre=document.createElement('span');genre.className='genre';genre.textContent=j.genre;
 first.append(strong,genre);
 const excerpt=document.createElement('p');excerpt.textContent=j.excerpt;
 const foot=document.createElement('small');foot.textContent=`◉ ${j.theme} · ${j.mood}`;
 row.append(first,excerpt,foot);
 const activate=()=>showJournal(j.id);row.addEventListener('click',activate);row.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();activate();}});
 return row;
}
async function loadMore(){
 if(loading||feedExhausted)return;
 const generation=feedGeneration,selection={day,genre:filterGenre,theme:filterTheme};
 loading=true;$('#loadState').textContent='Opening the next section of the imaginary archive…';
 try{
  const data=await getFeed(nextCursor,28,selection);if(generation!==feedGeneration)return;const wrap=document.createDocumentFragment();
  $('#feedMode').textContent=data.clientSource==='local-fallback'?'LOCAL FICTION':'API PREVIEWS';
  for(const j of data.items)wrap.append(buildCard(j));
  $('#feedItems').append(wrap);lastRows+=data.items.length;nextCursor=data.nextCursor;
  feedExhausted=!nextCursor||!data.items.length;
  // Keep browser memory bounded; there are 500M addresses, not 500M HTML elements.
  while($('#feedItems').children.length>160)$('#feedItems').firstElementChild.remove();
  $('#loadState').textContent=feedExhausted?'You reached the end of this filter.':'More records are available below ↓';
  $('#loadMore').hidden=feedExhausted;
 }catch(error){if(generation===feedGeneration){console.error(error);$('#loadState').textContent='Unable to load this page; retry below.';}}
 finally{if(generation===feedGeneration)loading=false;}
}
async function showJournal(id){
 if(!validId(id))return;
 const generation=++journalGeneration,journalDay=day;
 selectedId=Number(id);$('#jumpInput').value=selectedId;
 $$('.feed-card').forEach(el=>el.classList.toggle('selected',Number(el.dataset.id)===id));
 $('#journalHeading').textContent=`Journal #${fmt(id)}`;$('#journalText').textContent='Opening this fictional memory…';
 activeJournal=null;$('#journalSource').textContent='LOADING';$('#journalSource').className='source-label virtual';$('#journalProvenance').textContent=`Checking source for journal ${fmt(id)} on ${journalDay}…`;$('#memoryTimeline').replaceChildren();$('#downloadJournal').disabled=true;$('#showMemory3d').disabled=true;
 try{
  const journal=await getOne(id,journalDay);if(generation!==journalGeneration)return;activeJournal=journal;
  $('#downloadJournal').disabled=false;$('#showMemory3d').disabled=false;
  $('#journalHeading').textContent=journal.title;
  const stored=journal.clientSource==='cloudflare-api'&&journal.stored&&journal.storage?.startsWith('r2');
  $('#journalSource').className='source-label'+(stored?'':' virtual');
  $('#journalSource').textContent=stored?'R2 STORED':journal.clientSource==='local-fallback'?'LOCAL FICTION':'API VIRTUAL';
  $('#journalProvenance').textContent=stored?`Read from ${journal.storage} · ${journal.day} · ${journal.version||'synthetic generator'}`:journal.clientSource==='local-fallback'?'Generated in this browser. This view does not verify a stored R2 record.':`Generated by the Cloudflare API. This ID has not been physically archived for ${journal.day}.`;
  $('#journalTags').replaceChildren(...[journal.genre,journal.theme,`Mood: ${journal.mood}`,journal.voice?`Voice: ${journal.voice}`:''].filter(Boolean).map(t=>{const el=document.createElement('span');el.textContent=t;return el}));
  $('#journalText').textContent=journal.text;
  $('#memoryTimeline').replaceChildren(...[...(journal.events||[])].sort((a,b)=>String(a.time).localeCompare(String(b.time))).map(ev=>{
    const row=document.createElement('div');row.className='timeline-item';row.dataset.time=String(ev.time);const time=document.createElement('time');time.textContent=ev.time;
    const content=document.createElement('div'),kind=document.createElement('b');kind.textContent=ev.kind;content.append(kind,document.createTextNode(ev.text));row.append(time,content);return row;
  }));
  $('#pickedLabel').textContent=`FICTIONAL WRITER ${fmt(id)} · ${journal.theme.toUpperCase()}`;
  setMemorySeed(id);
 }catch(error){if(generation!==journalGeneration)return;activeJournal=null;$('#journalSource').textContent='UNAVAILABLE';$('#journalSource').className='source-label virtual';$('#journalProvenance').textContent='No record was loaded.';$('#memoryTimeline').replaceChildren();$('#journalText').textContent=`Could not open record: ${error.message}`;}
}
function $$(selector){return document.querySelectorAll(selector);}
$('#loadMore').addEventListener('click',loadMore);
$('#feedScroller').addEventListener('scroll',e=>{const f=e.target;if(f.scrollTop+f.clientHeight>f.scrollHeight-180)loadMore();});
$('#jumpButton').onclick=()=>{const n=Number($('#jumpInput').value);if(!validId(n)){alert('Choose a journal ID from 1 to 500,000,000.');return;}genres.value='all';themes.value='all';filterGenre=filterTheme='all';setFeedStart(n-1);showJournal(n);};
$('#jumpInput').addEventListener('keydown',e=>{if(e.key==='Enter')$('#jumpButton').click()});
$('#randomButton').onclick=()=>{const id=1+Math.floor(Math.random()*TOTAL);genres.value='all';themes.value='all';filterGenre=filterTheme='all';setFeedStart(id-1);showJournal(id);};
genres.onchange=()=>{filterGenre=genres.value;setFeedStart()};themes.onchange=()=>{filterTheme=themes.value;setFeedStart()};
$('#dayInput').onchange=async e=>{if(!validDay(e.target.value))return;day=e.target.value;setFeedStart();await Promise.all([renderCollective(),showJournal(selectedId)]);};
$('#refreshStorage').onclick=updateStorage;
$('#showMemory3d').onclick=()=>{$('#viewSelect').value='memory';$('#viewSelect').dispatchEvent(new Event('change'));$('#stage').scrollIntoView({behavior:'smooth',block:'nearest'});};
$('#downloadJournal').onclick=()=>{if(!activeJournal)return;const blob=new Blob([JSON.stringify(activeJournal,null,2)],{type:'application/json'});const href=URL.createObjectURL(blob),link=document.createElement('a');link.href=href;link.download=`synthetic-pensieve-${activeJournal.day}-${activeJournal.id}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(href),500);};
function bars(summary){
 const top=Object.entries(summary.themes).sort((a,b)=>b[1]-a[1]).slice(0,9),max=top[0]?.[1]||1;
 $('#themeBars').replaceChildren(...top.map(([name,value])=>{
  const line=document.createElement('div');line.className='theme';
  const label=document.createElement('span');label.className='theme-name';label.textContent=name;
  const track=document.createElement('div');track.className='theme-track';const fill=document.createElement('div');fill.style.width=`${Math.max(5,100*value/max)}%`;fill.style.background=themeColor[name]||'#6de7cf';track.append(fill);
  const num=document.createElement('span');num.className='theme-number';num.textContent=fmt(value);
  line.append(label,track,num);return line;
 }));
}
async function renderCollective(){
 const generation=++collectiveGeneration,s=await getCollective();if(generation!==collectiveGeneration)return;bars(s);renderGraphFallback(s);
 $('#collectiveSource').textContent=`${s.clientSource==='cloudflare-api'?'API':'Local'} deterministic sample of 1,600 fictional IDs; not a stored-archive census or real public opinion.`;
 try{
  const d3=await import('https://cdn.jsdelivr.net/npm/d3@7/+esm');
  if(generation!==collectiveGeneration)return;
  $('.network-panel h2 span').textContent='D3 ACTIVE';
  const svg=d3.select('#themeGraph');svg.selectAll('*').remove();let w=265,h=210;svg.attr('viewBox',`0 0 ${w} ${h}`);
  const nodes=THEMES.map(([id,color])=>({id,color})),links=s.edges.filter(e=>e.source!==e.target&&e.value>1).slice(0,32).map(e=>({...e}));
  nodes.push({id:'COLLECTIVE',color:'#f0ca84'});for(const [name] of THEMES)links.push({source:name,target:'COLLECTIVE',value:1});
  const link=svg.append('g').selectAll('line').data(links).enter().append('line').attr('stroke','#526c88').attr('stroke-opacity',.43).attr('stroke-width',d=>d.value>2?1.4:.7);
  const node=svg.append('g').selectAll('g').data(nodes).enter().append('g').style('cursor','pointer');
  node.append('circle').attr('r',d=>d.id==='COLLECTIVE'?11:6.6).attr('fill',d=>d.color).attr('opacity',.9);
  node.append('text').attr('y',-11).attr('text-anchor','middle').attr('font-size','8.8px').attr('fill','#c5deee').text(d=>d.id==='COLLECTIVE'?'WE':d.id);
  const sim=d3.forceSimulation(nodes).force('link',d3.forceLink(links).id(d=>d.id).distance(d=>d.target.id==='COLLECTIVE'?67:39).strength(.35)).force('charge',d3.forceManyBody().strength(-95)).force('center',d3.forceCenter(w/2,h/2)).force('collide',d3.forceCollide(18));
  node.call(d3.drag().on('start',(e,d)=>{if(!e.active)sim.alphaTarget(.2).restart();d.fx=d.x;d.fy=d.y}).on('drag',(e,d)=>{d.fx=e.x;d.fy=e.y}).on('end',(e,d)=>{if(!e.active)sim.alphaTarget(0);d.fx=null;d.fy=null}));
  node.on('click',(e,d)=>{if(d.id==='COLLECTIVE'){themes.value='all';filterTheme='all';}else{themes.value=d.id;filterTheme=d.id;}setFeedStart();});
  sim.on('tick',()=>{for(const n of nodes){n.x=Math.max(32,Math.min(w-32,n.x));n.y=Math.max(22,Math.min(h-20,n.y));}link.attr('x1',d=>d.source.x).attr('x2',d=>d.target.x).attr('y1',d=>d.source.y).attr('y2',d=>d.target.y);node.attr('transform',d=>`translate(${d.x},${d.y})`);});
 }catch(error){if(generation!==collectiveGeneration)return;console.warn('D3 unavailable',error);renderGraphFallback(s);}
}

// The same graph remains interactive when D3 cannot be loaded (e.g. an offline HTML preview).
function renderGraphFallback(summary){
 const svg=$('#themeGraph'),ns='http://www.w3.org/2000/svg';svg.replaceChildren();svg.setAttribute('viewBox','0 0 265 210');
 const make=(tag,attrs,parent=svg)=>{const el=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,String(v)));parent.append(el);return el;};
 const cx=132.5,cy=108,r=75;
 const all=THEMES.map(([name,color],i)=>({name,color,x:cx+Math.cos(i*Math.PI*2/THEMES.length-Math.PI/2)*r,y:cy+Math.sin(i*Math.PI*2/THEMES.length-Math.PI/2)*r}));
 const edges=summary?.edges||[];
 for(const e of edges.slice(0,40)){
  const a=all.find(n=>n.name===e.source),b=all.find(n=>n.name===e.target);
  if(a&&b&&a!==b)make('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:'#466174','stroke-opacity':'.35','stroke-width':.7});
 }
 for(const n of all)make('line',{x1:cx,y1:cy,x2:n.x,y2:n.y,stroke:'#537786','stroke-opacity':'.36','stroke-width':.6});
 make('circle',{cx,cy,r:10,fill:'#f3c981',opacity:'.9'});
 const title=make('text',{x:cx,y:cy-15,'text-anchor':'middle','font-size':'8',fill:'#e3f4f1'});title.textContent='WE';
 for(const n of all){
  const g=make('g',{tabindex:'0',role:'button','aria-label':`Filter ${n.name}`,'style':'cursor:pointer'});
  make('circle',{cx:n.x,cy:n.y,r:6,fill:n.color},g);
  const txt=make('text',{x:n.x,y:n.y+(n.y<cy?-11:17),'text-anchor':'middle','font-size':'7.5',fill:'#bcd5e0'},g);txt.textContent=n.name;
  const pick=()=>{themes.value=n.name;filterTheme=n.name;setFeedStart();};
  g.addEventListener('click',pick);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick();}});
 }
 const h=$('.network-panel h2 span');if(h)h.textContent='SVG FALLBACK';
}

// No-CDN renderer: Canvas2D pseudo-3D is a visual fallback, not a Three.js render.
// It remains animated and clickable when WebGPU, WebGL or module downloads are blocked.
let fallbackCanvas=null, fallbackTime=720, fallbackFrame=0, fallbackResizeObserver=null;
function stopCanvasFallback(){
 if(fallbackCanvas){cancelAnimationFrame(fallbackFrame);fallbackCanvas.remove();fallbackCanvas=null;}
 fallbackResizeObserver?.disconnect();fallbackResizeObserver=null;
}
function startCanvasFallback(reason){
 if(fallbackCanvas)return;
 ready=false;
 const stage=$('#stage');fallbackCanvas=document.createElement('canvas');fallbackCanvas.setAttribute('aria-label','Animated 2D fallback of the all-seeing-eye pyramid and synthetic memory particles');
 fallbackCanvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:manipulation;';stage.prepend(fallbackCanvas);
 const ctx=fallbackCanvas.getContext('2d');
 if(!ctx){$('#threeLoading').textContent='Canvas not supported; the journal archive is still available.';return;}
 $('#threeLoading')?.remove();$('#rendererTag').textContent='CANVAS 2D FALLBACK';
 $('#sceneSubtitle').textContent='Animated fallback · click the stars to open a journal · Three.js needs CDN access';
 let w=1,h=1,last=0;
 const resize=()=>{const r=stage.getBoundingClientRect(),ratio=Math.min(2,window.devicePixelRatio||1);w=Math.max(1,r.width);h=Math.max(1,r.height);fallbackCanvas.width=Math.round(w*ratio);fallbackCanvas.height=Math.round(h*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);};
 fallbackResizeObserver=new ResizeObserver(resize);fallbackResizeObserver.observe(stage);resize();
 const line=(points,stroke,width=1,alpha=1)=>{ctx.globalAlpha=alpha;ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();ctx.globalAlpha=1;};
 const frame=(now)=>{
  fallbackFrame=requestAnimationFrame(frame);
  if(!paused)clock+=Math.min(.045,Math.max(0,(now-last)/1000))*(orbit?1:0.15);
  last=now;
  const cx=w*.5,cy=h*.44,scale=Math.min(w/680,h/660),t=clock,spin=orbit?Math.sin(t*.14)*.095:0,dayPhase=fallbackTime/1439;
  ctx.clearRect(0,0,w,h);
  const bg=ctx.createRadialGradient(cx,cy-h*.08,8,cx,cy,Math.max(w,h)*.85);bg.addColorStop(0,'#1d444a');bg.addColorStop(.35,'#112936');bg.addColorStop(1,'#050d19');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  for(let i=0;i<280;i++){const x=rand(i,160)*w,y=rand(i,161)*h,twinkle=.22+.54*(.5+.5*Math.sin(t*.5+i));ctx.fillStyle=`rgba(162,215,233,${twinkle.toFixed(3)})`;ctx.fillRect(x,y,i%21===0?2:1,i%21===0?2:1);}
  ctx.save();ctx.translate(cx,cy+scale*38);ctx.scale(scale,scale);
  if(mode==='collective'){
   const apex=[spin*140,-245], base=[[-245,250],[240,250],[330,168],[-130,168]];
   const ground=ctx.createRadialGradient(0,210,5,0,210,390);ground.addColorStop(0,'rgba(27,184,167,.19)');ground.addColorStop(1,'transparent');ctx.fillStyle=ground;ctx.fillRect(-400,50,800,340);
   for(const point of base)line([point,apex],'#d0ad79',1.15,.44);
   line([...base,base[0]],'#d0ad79',1.2,.6);
   for(let layer=1;layer<9;layer++){
    const mix=layer/10,pts=base.map(([x,y])=>[x*(1-mix)+apex[0]*mix,y*(1-mix)+apex[1]*mix]);line([...pts,pts[0]],'#4dbbad',.75,.17+.20*mix);
   }
   for(let i=-13;i<=13;i++)line([[-360,i*23+203],[360,i*23+203]],'#315766',.45,.07);
  }else if(mode==='themes'){
   for(let k=0;k<THEMES.length;k++){
    const a=k*2*Math.PI/THEMES.length+t*.04,x=Math.cos(a)*205,y=Math.sin(a)*135;
    line([[0,0],[x,y]],'#48b7ad',.9,.3);
    ctx.fillStyle=THEMES[k][1];ctx.globalAlpha=.45;ctx.beginPath();ctx.arc(x,y,14,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
   }
  }else{
   for(let k=0;k<6;k++){
    const a=k*Math.PI/3+t*.045,x=Math.cos(a)*200,y=Math.sin(a)*130;
    line([[0,0],[x,y]],'#8be6e5',1,.42);
    ctx.strokeStyle=THEMES[k*2][1];ctx.globalAlpha=.55;ctx.beginPath();ctx.ellipse(x,y,30,12,a,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;
   }
  }
  const limit=Math.min(2200,Math.max(300,Math.floor(particleCount/10)));
  for(let i=0;i<limit;i++){
   const a=rand(i+selectedSeed,17)*Math.PI*2,z=rand(i+selectedSeed,19),size=rand(i,23)*1.75+.5;
   let x,y;
   if(mode==='collective'){
    const f=1-z;x=(rand(i+selectedSeed,26)*2-1)*285*f+spin*140*z;
    y=240-z*490+(rand(i,82)-.5)*35;
   }else if(mode==='memory'){
    const group=i%5,ang=group*2*Math.PI/5+t*.04;
    x=Math.cos(ang)*160+(rand(i,73)-.5)*80;y=Math.sin(ang)*110+(rand(i,74)-.5)*85;
   }else{
    const group=i%THEMES.length,ang=group*2*Math.PI/THEMES.length+t*.02;
    x=Math.cos(ang)*210+(rand(i,73)-.5)*80;y=Math.sin(ang)*132+(rand(i,74)-.5)*75;
   }
   const rgb=THEMES[uintHash(i+selectedSeed,13)%THEMES.length][1];ctx.globalAlpha=.15+.7*rand(i,31);ctx.fillStyle=i%23===0?'#ffd9a0':rgb;
   ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=1;
  // Eye and pupil: layered gold outline, translucent sclera and turquoise iris.
  ctx.translate(0,-260);
  const halo=ctx.createRadialGradient(0,0,12,0,0,140);halo.addColorStop(0,'rgba(151,252,224,.25)');halo.addColorStop(.65,'rgba(237,194,117,.07)');halo.addColorStop(1,'transparent');ctx.fillStyle=halo;ctx.beginPath();ctx.arc(0,0,145,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#ffdda2';ctx.lineWidth=4;ctx.shadowColor='#f9cc76';ctx.shadowBlur=19;ctx.beginPath();ctx.ellipse(0,0,110,53,Math.sin(t*.24)*.03,0,Math.PI*2);ctx.stroke();ctx.shadowBlur=0;
  ctx.fillStyle='rgba(217,242,229,.11)';ctx.beginPath();ctx.ellipse(0,0,105,48,0,0,Math.PI*2);ctx.fill();
  const ir=ctx.createRadialGradient(0,-2,5,0,0,49);ir.addColorStop(0,'#071f28');ir.addColorStop(.29,'#146b76');ir.addColorStop(.65,'#40c6bd');ir.addColorStop(1,'#b1fff0');ctx.fillStyle=ir;ctx.beginPath();ctx.ellipse(Math.sin(t*.22)*5,0,46,45,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#b6fff1';ctx.lineWidth=1;for(let k=0;k<38;k++){const a=k*2*Math.PI/38;line([[Math.cos(a)*22,Math.sin(a)*22],[Math.cos(a)*43,Math.sin(a)*43]],'#b6fff1',.6,.55)}
  ctx.fillStyle='#06171c';ctx.beginPath();ctx.arc(Math.sin(t*.22)*5,0,18,0,Math.PI*2);ctx.fill();ctx.fillStyle='#f0fff6';ctx.beginPath();ctx.arc(-11,-14,7,0,Math.PI*2);ctx.fill();
  ctx.restore();
  // Presentation label is available even with no Three.js or SVG support.
  ctx.fillStyle='rgba(119,210,192,.75)';ctx.font='10px system-ui';ctx.textAlign='center';ctx.fillText('SYNTHETIC WORLD · 500,000,000 POSSIBLE JOURNALS',cx,h*.9);
 };
 fallbackCanvas.addEventListener('click',e=>{const rect=fallbackCanvas.getBoundingClientRect();const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height;const id=1+(uintHash(Math.floor(x*100000)+selectedSeed,Math.floor(y*100000)+17)%TOTAL);showJournal(id);});
 requestAnimationFrame(frame);
 console.warn('Using Canvas2D fallback:',reason?.message||reason||'Three.js not available');
}

// THREE.JS WORLD: central eye + 3D pyramid + point cloud, WebGPU if available.
let THREE,scene,camera,controls,renderer,pointCloud,pointGeometry,pointMaterial,eyeGroup,iris,starfield;
let paused=false,orbit=true,particleCount=12000,selectedSeed=1,clock=0,ready=false;
function uintHash(n,s){let x=Math.imul((n^s)>>>0,0x9e3779b1);x=Math.imul((x^(x>>>16)),0x85ebca6b);x=Math.imul((x^(x>>>13)),0xc2b2ae35);return (x^(x>>>16))>>>0;}
function rand(n,s){return uintHash(n,s)/4294967295;}
function rebuildParticles(){
 if(!ready)return;
 if(pointCloud){scene.remove(pointCloud);pointGeometry.dispose();pointMaterial.dispose();}
 const pos=new Float32Array(particleCount*3),col=new Float32Array(particleCount*3);
 for(let i=0;i<particleCount;i++){
  const a=rand(i,7)*Math.PI*2,z=rand(i,5),side=i%4,h=-7+16*z,spread=Math.max(.25,10*(1-z));let x,y=h,depth;
  if(mode==='memory'){
   const group=i%5;const q=rand(i,24)*Math.PI*2,rad=1.2+rand(i,25)*4.4;
   const ring=group/5*Math.PI*2;x=Math.cos(ring)*5+Math.cos(q)*rad;y=(group-2)*2+Math.sin(q)*rad*.4;depth=Math.sin(ring)*5+Math.sin(q)*rad;
  }else if(mode==='themes'){
   const group=i%THEMES.length,ang=group/THEMES.length*Math.PI*2;
   x=Math.cos(ang)*7+(rand(i,22)-.5)*4;y=(rand(i,23)-.5)*6;depth=Math.sin(ang)*7+(rand(i,27)-.5)*4;
  }else{
   x=side<2?(side===0?-spread:spread):(rand(i,16)*2-1)*spread;
   depth=side>=2?(side===2?-spread:spread):(rand(i,17)*2-1)*spread;
   if(i%5===0){x=(rand(i,31)*2-1)*spread;depth=(rand(i,32)*2-1)*spread;}
  }
  pos.set([x,y,depth],i*3);
  const color=new THREE.Color(THEMES[uintHash(i+selectedSeed,13)%THEMES.length][1]);if(i%17===0)color.set('#f3cc86');col.set([color.r,color.g,color.b],i*3);
 }
 pointGeometry=new THREE.BufferGeometry();pointGeometry.setAttribute('position',new THREE.BufferAttribute(pos,3));pointGeometry.setAttribute('color',new THREE.BufferAttribute(col,3));
 pointMaterial=new THREE.PointsMaterial({size:mode==='memory'?.16:.095,vertexColors:true,transparent:true,opacity:.83,blending:THREE.AdditiveBlending,depthWrite:false,sizeAttenuation:true});
 pointCloud=new THREE.Points(pointGeometry,pointMaterial);scene.add(pointCloud);
}
function setMemorySeed(id){selectedSeed=id;if(ready&&mode==='memory')rebuildParticles();}
async function startThree(){
 try{
  THREE=await import('three');const {OrbitControls}=await import('three/addons/controls/OrbitControls.js');const stage=$('#stage');
  scene=new THREE.Scene();scene.fog=new THREE.FogExp2(0x081725,.015);camera=new THREE.PerspectiveCamera(48,1,.1,250);camera.position.set(14,10,27);
  // navigator.gpu alone is not proof of a usable adapter. Three's WebGPU
  // renderer can also fall back internally, so report the actual backend.
  if(navigator.gpu){try{const adapter=await navigator.gpu.requestAdapter();if(adapter){const mod=await import('three/webgpu');const WebGPURenderer=mod.WebGPURenderer||mod.default;renderer=new WebGPURenderer({antialias:true,alpha:true});await renderer.init();const usingWebGPU=renderer.backend?.isWebGPUBackend===true;$('#rendererTag').textContent=usingWebGPU?'WEBGPU ACTIVE':'WEBGL FALLBACK';renderer.domElement.dataset.rendererBackend=usingWebGPU?'webgpu':'webgl';}}catch(error){console.warn('WebGPU fallback to WebGL',error);try{renderer?.dispose?.();}catch{}renderer=null;}}
  if(!renderer){renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});$('#rendererTag').textContent='WEBGL FALLBACK';}
  renderer.domElement.dataset.rendererBackend||='webgl';
  renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();try{renderer.setAnimationLoop(null);renderer.domElement.remove();}catch{}startCanvasFallback('WebGL context lost');});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));renderer.setClearColor(0x08131f,0);stage.prepend(renderer.domElement);renderer.domElement.style.touchAction='none';
  controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.autoRotate=true;controls.autoRotateSpeed=.36;controls.minDistance=10;controls.maxDistance=55;controls.target.set(0,1,0);
  scene.add(new THREE.AmbientLight(0x8fb9d0,.75));const primary=new THREE.PointLight(0x70f8e2,75,48);primary.position.set(0,12,4);scene.add(primary);const warm=new THREE.PointLight(0xffcd91,70,38);warm.position.set(-9,2,-4);scene.add(warm);
  const floor=new THREE.GridHelper(90,45,0x2a5361,0x152b3c);floor.position.y=-7.2;scene.add(floor);
  const wireMaterial=new THREE.LineBasicMaterial({color:0xd0ab76,transparent:true,opacity:.56});
  const corners=[[-10,-7,-10],[10,-7,-10],[10,-7,10],[-10,-7,10]];
  for(let level=0;level<8;level++){const f=1-level/8,yy=-7+level*1.95,r=10*f;const v=[[-r,yy,-r],[r,yy,-r],[r,yy,r],[-r,yy,r],[-r,yy,-r]];scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(v.map(x=>new THREE.Vector3(...x))),wireMaterial));}
  for(const [x,y,z] of corners)scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x,y,z),new THREE.Vector3(0,9,0)]),wireMaterial));
  const goldPyramid=new THREE.Mesh(new THREE.ConeGeometry(2.6,4.7,4,1,true),new THREE.MeshBasicMaterial({color:0xcfaf7d,transparent:true,opacity:.18,wireframe:true}));goldPyramid.rotation.y=Math.PI/4;goldPyramid.position.y=7;scene.add(goldPyramid);
  eyeGroup=new THREE.Group();eyeGroup.position.set(0,10.2,0);scene.add(eyeGroup);
  const eyeShell=new THREE.Mesh(new THREE.SphereGeometry(2.05,42,32),new THREE.MeshBasicMaterial({color:0xf3d091,transparent:true,opacity:.13,wireframe:true}));eyeShell.scale.set(1.45,.63,.42);eyeGroup.add(eyeShell);
  const eyeRing=new THREE.Mesh(new THREE.TorusGeometry(2.15,.092,12,96),new THREE.MeshBasicMaterial({color:0xfad99d}));eyeRing.scale.y=.61;eyeGroup.add(eyeRing);
  iris=new THREE.Mesh(new THREE.SphereGeometry(.96,48,32),new THREE.MeshPhysicalMaterial({color:0x4ecfc6,metalness:.42,roughness:.15,emissive:0x208a91,emissiveIntensity:.9}));iris.scale.z=.58;eyeGroup.add(iris);
  const pupil=new THREE.Mesh(new THREE.SphereGeometry(.32,32,22),new THREE.MeshBasicMaterial({color:0x05171b}));pupil.position.z=.55;eyeGroup.add(pupil);
  const inner=new THREE.Mesh(new THREE.TorusGeometry(.7,.035,9,64),new THREE.MeshBasicMaterial({color:0xb9fff5}));inner.position.z=.53;eyeGroup.add(inner);
  const starpos=new Float32Array(2500*3);for(let i=0;i<2500;i++){const a=rand(i,61)*6.28,t=(rand(i,62)-.5)*3.14,r=36+rand(i,63)*32;starpos.set([r*Math.cos(a)*Math.cos(t),r*Math.sin(t),r*Math.sin(a)*Math.cos(t)],i*3)}
  const starGeometry=new THREE.BufferGeometry();starGeometry.setAttribute('position',new THREE.BufferAttribute(starpos,3));starfield=new THREE.Points(starGeometry,new THREE.PointsMaterial({color:0x7397bb,size:.08,transparent:true,opacity:.5}));scene.add(starfield);
  ready=true;rebuildParticles();const rcast=new THREE.Raycaster();rcast.params.Points.threshold=.28;let pointerStart=null;
  renderer.domElement.addEventListener('pointerdown',e=>pointerStart={x:e.clientX,y:e.clientY});
  renderer.domElement.addEventListener('pointerup',e=>{if(!pointerStart||Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)>6||!pointCloud)return;const rect=renderer.domElement.getBoundingClientRect();rcast.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),camera);const hit=rcast.intersectObject(pointCloud)[0];if(hit){const id=1+(uintHash(hit.index+selectedSeed,29)%TOTAL);showJournal(id);}});
  const resize=()=>{const r=stage.getBoundingClientRect();camera.aspect=r.width/r.height;camera.updateProjectionMatrix();renderer.setSize(r.width,r.height)};new ResizeObserver(resize).observe(stage);resize();stopCanvasFallback();$('#sceneSubtitle').textContent='Drag to orbit · scroll to zoom · click a spark to open a journal';$('#threeLoading')?.remove();
  let last=performance.now();renderer.setAnimationLoop(now=>{let dt=Math.min(.05,(now-last)/1000);last=now;if(!paused){clock+=dt;controls.autoRotate=orbit;controls.update();pointCloud.rotation.y=mode==='memory'?Math.sin(clock*.2)*.04:clock*.015;eyeGroup.rotation.y=Math.sin(clock*.3)*.18;iris.scale.x=1+Math.sin(clock*1.1)*.035;pointMaterial.opacity=.77+.1*Math.sin(clock*1.4);starfield.rotation.y=clock*.003;}renderer.render(scene,camera);});
 }catch(error){console.error('3D renderer failed',error);try{renderer?.setAnimationLoop?.(null);renderer?.domElement?.remove?.();renderer?.dispose?.();}catch{}startCanvasFallback(error);}
}
$('#resetCamera').onclick=()=>{if(camera&&controls){camera.position.set(14,10,27);controls.target.set(0,1,0);controls.update();}};
$('#viewSelect').onchange=e=>{mode=e.target.value;const mapping={collective:['An eye composed of a million possible stories','COLLECTIVE ATTENTION'],memory:['One day through one fictional mind','PERSONAL MEMORY CONSTELLATION'],themes:['Patterns emerge, identities remain separate','CONNECTED THEMES']};$('#sceneTitle').textContent=mapping[mode][0];$('#sceneModeLabel').textContent=mapping[mode][1];rebuildParticles();};
$('#particleSlider').oninput=e=>{particleCount=Number(e.target.value);$('#particleLabel').textContent=fmt(particleCount);rebuildParticles();};
$('#timeSlider').oninput=e=>{const v=Number(e.target.value);$('#timeText').textContent=`${String(Math.floor(v/60)).padStart(2,'0')}:${String(v%60).padStart(2,'0')}`;fallbackTime=v;if(eyeGroup)eyeGroup.rotation.z=(v/1439-.5)*.08;let closest=null,distance=Infinity;$$('.timeline-item').forEach(row=>{const [h,m]=row.dataset.time.split(':').map(Number),delta=Math.abs(h*60+m-v);row.classList.remove('at-time');if(delta<distance){closest=row;distance=delta;}});closest?.classList.add('at-time');};
$('#orbitToggle').onclick=()=>{orbit=!orbit;$('#orbitToggle').textContent=orbit?'⟳ Orbit on':'⤫ Orbit off';$('#orbitToggle').classList.toggle('active',orbit);};
$('#pauseToggle').onclick=()=>{paused=!paused;$('#pauseToggle').textContent=paused?'▶ Resume':'❚❚ Pause animation';$('#pauseToggle').classList.toggle('active',!paused);};
// Render immediately even if the API is slow or unreachable.
startCanvasFallback('Instant preview while optional Three.js loads');
await updateStorage();setFeedStart();void showJournal(1);void renderCollective();void startThree();
setInterval(()=>{if(!document.hidden)void updateStorage();},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void updateStorage();});
