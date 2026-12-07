const $ = (selector) => document.querySelector(selector);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const number = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const svgNS = 'http://www.w3.org/2000/svg';

export function formatBytes(bytes) {
  const n = Math.max(0, number(bytes));
  if (n < 1000) return `${Math.round(n)} B`;
  if (n < 1e6) return `${(n / 1000).toFixed(1)} KB`;
  if (n < 1e9) return `${(n / 1e6).toFixed(1)} MB`;
  return `${(n / 1e9).toFixed(2)} GB`;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = String(text);
  return node;
}

function svg(tag, attrs = {}, text) {
  const node = document.createElementNS(svgNS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  if (text != null) node.textContent = String(text);
  return node;
}

function safeDate(date) {
  const value = new Date(date);
  return Number.isNaN(value.getTime()) ? '' : value.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function preview(value, limit = 2000) {
  const text = String(value ?? '');
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

export function createView({ onCommand, onYearChange } = {}) {
  let experiment = null;
  let scenario = 'flood-policy';
  let year = 0;
  let frame = 0;
  let destroyed = false;
  let busy = false;
  let pendingDraw = true;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = $('#world-canvas');
  const ctx = canvas?.getContext('2d');
  const cleanup = [];
  const listen = (node, event, handler) => {
    node?.addEventListener(event, handler);
    cleanup.push(() => node?.removeEventListener(event, handler));
  };

  const currentWorld = () => experiment?.worlds?.find(world => world.id === scenario) || experiment?.worlds?.[0];
  const pointAt = (world, selectedYear) => {
    if (!world?.timeline?.length) return null;
    return world.timeline.reduce((nearest, point) => Math.abs(point.year - selectedYear) < Math.abs(nearest.year - selectedYear) ? point : nearest, world.timeline[0]);
  };

  function setScenario(next) {
    scenario = next === 'baseline' ? 'baseline' : 'flood-policy';
    document.querySelectorAll('[data-scenario]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.scenario === scenario)));
    document.querySelectorAll('.world-entry').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.world === scenario)));
    $('#scene-world-title').textContent = scenario === 'baseline' ? 'The river follows its own plans.' : 'A little more room for the river.';
    $('#scene-key-text').textContent = `${scenario === 'baseline' ? 'Baseline' : 'Flood policy'} selected`;
    updateMetrics();
    updateSceneDescription();
    pendingDraw = true;
  }

  function updateSceneDescription() {
    const point = pointAt(currentWorld(), year);
    const caption = point ? `Year ${year} · mean resilience ${number(point.mean).toFixed(1)} / 100 · illustrative district` : 'Illustrated district · awaiting your first experiment';
    $('#scene-description').textContent = caption;
    canvas?.setAttribute('aria-label', `${scenario === 'baseline' ? 'Baseline' : 'Flood policy'} river district. ${caption}. Compare exact values in the chart and result metrics.`);
  }

  function updateMetrics() {
    const world = currentWorld();
    const last = world?.timeline?.at(-1);
    const resilience = world ? number(world.metrics?.resilience, number(last?.mean)) : null;
    const resilienceNode = $('#resilience-value');
    resilienceNode.replaceChildren(document.createTextNode(resilience == null ? '—' : resilience.toFixed(1)), el('small', '', '/ 100'));
    $('#resilience-detail').textContent = world ? `${scenario === 'baseline' ? 'Baseline' : 'Flood policy'} · year ${experiment.years}` : 'Awaiting an experiment';
    $('#damage-value').textContent = world ? number(world.metrics?.damage).toLocaleString(undefined, { maximumFractionDigits: 1 }) : '—';
    $('#cost-value').textContent = world ? number(world.metrics?.cost).toLocaleString(undefined, { maximumFractionDigits: 1 }) : '—';
    const baseline = experiment?.worlds?.find(item => item.id === 'baseline');
    const policy = experiment?.worlds?.find(item => item.id === 'flood-policy');
    if (baseline && policy) {
      const delta = number(policy.metrics?.resilience, number(policy.timeline?.at(-1)?.mean)) - number(baseline.metrics?.resilience, number(baseline.timeline?.at(-1)?.mean));
      $('#impact-value').textContent = `${delta > 0 ? '+' : ''}${delta.toFixed(1)} pts`;
    }
  }

  function renderChart() {
    const chart = $('#comparison-chart');
    if (!experiment?.worlds?.length) return;
    chart.replaceChildren();
    chart.append(svg('title', {}, 'Community resilience: baseline and flood policy'));
    chart.append(svg('desc', {}, `${experiment.runs} paired synthetic futures over ${experiment.years} years. Lines show the mean resilience index, from zero to one hundred. Shaded bands show the tenth to ninetieth percentiles.`));
    const width = Math.max(320, Math.min(800, chart.clientWidth || 800));
    chart.setAttribute('viewBox', `0 0 ${width} 185`);
    const left = 35, right = width - 16, top = 15, bottom = 151;
    const x = (v) => left + clamp(number(v), 0, experiment.years) / Math.max(1, experiment.years) * (right - left);
    const y = (v) => bottom - clamp(number(v), 0, 100) / 100 * (bottom - top);
    for (const tick of [0, 25, 50, 75, 100]) {
      chart.append(svg('line', { x1: left, x2: right, y1: y(tick), y2: y(tick), class: 'chart-grid' }));
      chart.append(svg('text', { x: left - 9, y: y(tick) + 3, 'text-anchor': 'end', class: 'chart-axis' }, tick));
    }
    const steps = Math.min(5, experiment.years);
    for (let i = 0; i <= steps; i++) {
      const tick = Math.round(i * experiment.years / steps);
      chart.append(svg('text', { x: x(tick), y: 174, 'text-anchor': 'middle', class: 'chart-axis' }, i === 0 ? 'Year 0' : tick));
    }
    for (const world of experiment.worlds) {
      if (!world.timeline?.length) continue;
      const color = world.id === 'baseline' ? '#92afdc' : '#a2e9c8';
      const topPath = world.timeline.map(point => `${x(point.year).toFixed(2)},${y(point.p90 ?? point.mean).toFixed(2)}`).join(' L');
      const bottomPath = [...world.timeline].reverse().map(point => `${x(point.year).toFixed(2)},${y(point.p10 ?? point.mean).toFixed(2)}`).join(' L');
      chart.append(svg('path', { d: `M${topPath} L${bottomPath} Z`, fill: color, opacity: '.095' }));
      const path = world.timeline.map((point, i) => `${i ? 'L' : 'M'}${x(point.year).toFixed(2)},${y(point.mean).toFixed(2)}`).join(' ');
      chart.append(svg('path', { d: path, fill: 'none', stroke: color, 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    }
    chart.append(svg('line', { x1: x(year), x2: x(year), y1: top, y2: bottom, stroke: '#c3d4d8', 'stroke-width': 1, 'stroke-dasharray': '3 5', opacity: '.5' }));
    for (const world of experiment.worlds) {
      const point = pointAt(world, year);
      if (!point) continue;
      const dot = svg('circle', { cx: x(point.year), cy: y(point.mean), r: 3.5, fill: world.id === 'baseline' ? '#92afdc' : '#a2e9c8', stroke: '#0b141c', 'stroke-width': 1.5 });
      dot.append(svg('title', {}, `${preview(world.name || world.id,100)}, year ${point.year}: ${number(point.mean).toFixed(1)}`));
      chart.append(dot);
    }
    $('#chart-caption').textContent = `${experiment.runs.toLocaleString()} futures · mean + middle 80%`;
  }

  function setYear(value) {
    year = clamp(Math.round(number(value)), 0, experiment?.years ?? 10);
    $('#year-slider').value = String(year);
    $('#year-value').textContent = `Year ${year}`;
    updateSceneDescription();
    renderChart();
    pendingDraw = true;
  }

  listen($('#year-slider'), 'input', event => { setYear(event.target.value); onYearChange?.(year); });
  document.querySelectorAll('[data-scenario]').forEach(button => listen(button, 'click', () => setScenario(button.dataset.scenario)));
  listen($('#rain-toggle'), 'change', () => { pendingDraw = true; });
  listen($('#runs-input'), 'change', () => { if (!busy) $('#run-label').textContent = `Run ${number($('#runs-input').value, 100).toLocaleString()} futures`; });

  function drawDistrict(time = 0) {
    if (!ctx || !canvas || !canvas.clientWidth || !canvas.clientHeight) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const s = Math.min((w - 30) / 20, (h - 50) / 11.6);
    const originX = w / 2, originY = h * .45;
    const iso = (x, y, z = 0) => [originX + (x - y) * s, originY + (x + y) * s * .49 - z];
    const poly = (points, fill, stroke) => {
      ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = .6; ctx.stroke(); }
    };
    const line = (from, to, color, width = 1) => { ctx.beginPath();ctx.moveTo(...from);ctx.lineTo(...to);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke(); };
    const point = pointAt(currentWorld(), year);
    const resilience = point ? clamp(number(point.mean), 0, 100) : 77;
    const policy = scenario === 'flood-policy';
    const waterWidth = point ? .46 + (100 - resilience) / 100 * 1.34 : .63;
    const movement = reduced.matches ? 0 : time * .00012;

    // The district is illustrative; only water extent and condition respond to
    // the selected aggregate resilience. Quantitative results live in the chart.
    poly([iso(-6.5,-4.2,-8),iso(6.5,-4.2,-8),iso(6.5,4.2,-8),iso(-6.5,4.2,-8)], '#08131b');
    poly([iso(-6.5,-4.2),iso(6.5,-4.2),iso(6.5,4.2),iso(-6.5,4.2)], '#172832', '#344855');
    poly([iso(-6.5,4.2),iso(6.5,4.2),iso(6.5,4.2,-8),iso(-6.5,4.2,-8)], '#101e28');
    poly([iso(6.5,-4.2),iso(6.5,4.2),iso(6.5,4.2,-8),iso(6.5,-4.2,-8)], '#0d1b25');
    for(let gx=-6;gx<=6;gx+=1) line(iso(gx,-4),iso(gx,4),'#29404a',.45);
    for(let gy=-4;gy<=4;gy+=1) line(iso(-6.4,gy),iso(6.4,gy),'#29404a',.45);
    for (const gx of [-4,0,4]) poly([iso(gx-.15,-4.1),iso(gx+.15,-4.1),iso(gx+.15,4.1),iso(gx-.15,4.1)], '#31444e');
    for (const gy of [-2,2]) poly([iso(-6.4,gy-.14),iso(6.4,gy-.14),iso(6.4,gy+.14),iso(-6.4,gy+.14)], '#31444e');

    // Rain-fed river; width is linked to the selected scenario and year.
    poly([iso(-6.45,-waterWidth),iso(6.45,-waterWidth),iso(6.45,waterWidth),iso(-6.45,waterWidth)], '#22576e');
    poly([iso(-6.45,-waterWidth*.56),iso(6.45,-waterWidth*.56),iso(6.45,waterWidth*.56),iso(-6.45,waterWidth*.56)], '#2a6b83');
    for(let i=0;i<26;i++){
      const rx=((i*.81+movement*3)%12.8)-6.4, ry=Math.sin(i*3.7)*waterWidth*.75;
      line(iso(rx,ry,1),iso(Math.min(6.4,rx+.22),ry,1),`rgba(137,211,229,${.15+(i%4)*.07})`,.7);
    }
    if(policy){
      for(const side of [-1,1]) {
        line(iso(-6.35,side*1.01,2),iso(6.35,side*1.01,2),'#7dc9ad',2);
        line(iso(-6.35,side*1.01,4),iso(6.35,side*1.01,4),'#b2efd1',.65);
        for(let i=-6;i<=6;i+=1.5) { const [px,py]=iso(i,side*1.01,5);ctx.fillStyle='#b7e8c5';ctx.fillRect(px-1,py-1,2,2); }
      }
      for(const xx of [-5,5]) poly([iso(xx-.6,-3.8),iso(xx+.6,-3.8),iso(xx+.6,-2.7),iso(xx-.6,-2.7)],'#27483d','#466953');
    }
    for(const bx of [-4,4]){
      poly([iso(bx-.22,-1.3,5),iso(bx+.22,-1.3,5),iso(bx+.22,1.3,5),iso(bx-.22,1.3,5)],'#82969a','#b3c8c8');
      line(iso(bx-.24,-1.3,8),iso(bx-.24,1.3,8),'#b5d0cc',.8);
      line(iso(bx+.24,-1.3,8),iso(bx+.24,1.3,8),'#b5d0cc',.8);
    }

    const buildings=[];
    for(let row=0;row<4;row++)for(let col=0;col<6;col++){
      const x=-5.6+col*2.05, y=[-3.5,-1.55,1.28,3.0][row];
      if((row===0&&(col===0||col===5))||(row===3&&col===4))continue;
      const height=(18+((row*13+col*7)%7)*5)*(s/32);
      buildings.push({x,y,width:.68+((row+col)%3)*.1,depth:.62+((col)%2)*.1,height,color:(row+col)%5===0?'warm':'cool',type:'building'});
    }
    buildings.push({x:1.2,y:-3.5,width:.95,depth:.85,height:80*(s/32),color:'mint',type:'building'});
    for(const xx of [-5.1,-2.2,.8,3.0,5.4])for(const yy of [-2.65,2.6]) buildings.push({x:xx,y:yy,type:'tree'});
    buildings.sort((a,b)=>(a.x+a.y)-(b.x+b.y));
    for(const b of buildings){
      if(b.type==='tree'){
        const[px,py]=iso(b.x,b.y);line([px,py],[px,py-9*s/32],'#52685a',1.2);
        ctx.fillStyle=policy?'#4b8069':'#3d645b';ctx.beginPath();ctx.ellipse(px,py-10*s/32,4*s/32,6*s/32,0,0,Math.PI*2);ctx.fill();continue;
      }
      const{x,y,width:ww,depth:dd,height:hh}=b;
      const wet=!policy&&waterWidth>.95&&Math.abs(y)<1.8;
      const palettes={cool:['#354a58','#273c49','#60747b'],warm:['#6c6052','#4d4841','#a09173'],mint:['#3b6a66','#2b4c50','#84b5a2']};
      const colors=palettes[b.color];
      poly([iso(x,y),iso(x+ww,y),iso(x+ww,y,hh),iso(x,y,hh)],wet?'#355467':colors[0],'#7a9c9f33');
      poly([iso(x+ww,y),iso(x+ww,y+dd),iso(x+ww,y+dd,hh),iso(x+ww,y,hh)],wet?'#293f52':colors[1],'#7a9c9f22');
      poly([iso(x,y,hh),iso(x+ww,y,hh),iso(x+ww,y+dd,hh),iso(x,y+dd,hh)],colors[2],'#a7c3bf55');
      const floors=Math.max(1,Math.floor(hh/(9*s/32)));
      for(let f=1;f<floors;f++)for(let win=0;win<2;win++){
        const p1=iso(x+.14+win*.25,y-.01,f*8.5*s/32),p2=iso(x+.25+win*.25,y-.01,f*8.5*s/32);
        line(p1,p2,(f+win+Math.round(x*2))%3===0?'#a8dfd1a0':'#e2c48caa',2*s/32);
      }
      if(b.color==='mint'){
        const [px,py]=iso(x+ww*.5,y+dd*.5,hh+5);ctx.fillStyle='#b6efd0';ctx.shadowColor='#a2e9c8';ctx.shadowBlur=8;ctx.beginPath();ctx.arc(px,py,1.8,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
      }
    }
    // Dotted survey guides and coordinate marks establish the spatial scale.
    ctx.setLineDash([2,5]);line(iso(-6.8,4.7),iso(6.8,4.7),'#517180',.7);ctx.setLineDash([]);
    for(const v of [-6,0,6]) {const p=iso(v,4.7);line([p[0],p[1]-3],[p[0],p[1]+3],'#63818c',.7);}
    if($('#rain-toggle')?.checked){
      ctx.strokeStyle='#98c6d21b';ctx.lineWidth=.6;
      for(let i=0;i<42;i++){
        const rx=(i*79.7+movement*30)%w,ry=(i*37.9+movement*160)%Math.max(1,h-60);
        ctx.beginPath();ctx.moveTo(rx,ry);ctx.lineTo(rx-3,ry+8);ctx.stroke();
      }
    }
    if(busy){ctx.strokeStyle='#a2e9c833';ctx.lineWidth=.8;ctx.beginPath();ctx.ellipse(w/2,h*.48,s*5.2,s*2.1,0,0,Math.PI*2);ctx.stroke();}
  }

  const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { pendingDraw = true; if(experiment)renderChart(); }) : null;
  if (canvas) resizeObserver?.observe(canvas);
  const tick = (time) => {
    if (destroyed) return;
    if (pendingDraw || (!reduced.matches && !document.hidden)) { drawDistrict(time); pendingDraw = false; }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);

  return {
    log(text, kind = 'info') {
      const output = $('#terminal-log');
      const wasNearBottom = output.scrollHeight - output.scrollTop - output.clientHeight < 70;
      const raw = typeof text === 'string' ? text : JSON.stringify(text, null, 2);
      const message = raw?.length > 30000 ? `${raw.slice(0,30000)}\n[… terminal preview truncated]` : raw;
      const entry = el('li', `log-entry ${['command','error','warn','success','info'].includes(kind) ? kind : 'info'}`, message);
      output.append(entry);
      while (output.childElementCount > 180) output.firstElementChild.remove();
      if (wasNearBottom || kind === 'command') output.scrollTop = output.scrollHeight;
      return entry;
    },
    setBusy(value) {
      busy = Boolean(value);
      document.body.classList.toggle('is-busy', busy);
      $('#run-btn').disabled = busy;
      $('#run-label').textContent = busy ? 'Exploring futures…' : `Run ${number($('#runs-input').value,100).toLocaleString()} futures`;
      $('#command-form').setAttribute('aria-busy', String(busy));
      pendingDraw = true;
    },
    setStatus(text) { $('#status-text').textContent = String(text); },
    renderWorlds(docs = []) {
      const list = $('#world-list');list.replaceChildren();
      $('#world-count').textContent = String(docs.length).padStart(2,'0');
      for(const doc of docs){
        const id=String(doc.data?.scenario || doc.data?.id || doc.id || 'baseline');
        const normalized=id.includes('flood')?'flood-policy':'baseline';
        const button=el('button','world-entry');button.type='button';button.dataset.world=normalized;button.setAttribute('aria-pressed',String(normalized===scenario));
        button.append(el('span','world-symbol',normalized==='baseline'?'◇':'≈'));
        const copy=el('span');copy.append(el('strong','',doc.title||doc.name||id),el('small','',normalized==='baseline'?'CURRENT ASSUMPTIONS':'A DIFFERENT POSSIBILITY'));button.append(copy);
        button.addEventListener('click',()=>setScenario(normalized));list.append(button);
      }
      if(!docs.length)list.append(el('p','empty-note','No worlds in this collection.'));
    },
    renderMemories(docs = []) {
      const list=$('#memory-list');list.replaceChildren();$('#memory-count').textContent=String(docs.length).padStart(2,'0');
      for(const doc of docs.slice(0,30)){
        const item=el('article','memory-entry');
        const text=doc.data?.text || doc.data?.content || doc.title || '';
        const tags=Array.isArray(doc.data?.tags)?doc.data.tags.slice(0,12).filter(tag=>typeof tag==='string').map(tag=>preview(tag,40)).join(' / '):'';
        item.append(el('p','',preview(text)),el('small','',`${safeDate(doc.updatedAt)}${tags?` · ${tags}`:''}`));
        if(typeof text==='string'&&text.length>2000)item.append(el('p','memory-preview-note','Preview shortened. Export the collection to read the full memory.'));
        list.append(item);
      }
      if(!docs.length)list.append(el('p','empty-note','No matching thoughts yet. Save one below.'));
    },
    renderExperiments(docs = []) {
      const list=$('#experiment-list');list.replaceChildren();$('#experiment-count').textContent=String(docs.length).padStart(2,'0');
      for(const doc of docs.slice(0,20)){
        const item=el('article','experiment-entry');const data=doc.data?.experiment||doc.data||{};
        const open=el('button','experiment-open',doc.title||doc.id);open.type='button';open.title=`Open ${doc.title||doc.id}`;open.addEventListener('click',()=>onCommand?.(`pensieve open ${doc.id}`));
        item.append(open,el('small','',`seed ${data.seed ?? '—'} · ${data.runs ?? '—'} futures`));
        const button=el('button','experiment-export');button.type='button';button.title=`Export ${doc.title||doc.id}`;button.setAttribute('aria-label',button.title);
        const icon=svg('svg',{class:'arrow-icon',viewBox:'0 0 16 16',fill:'none','aria-hidden':'true'});icon.append(svg('path',{d:'m4 12 8-8M4 4h8v8',stroke:'currentColor','stroke-width':1.3}));button.append(icon);
        button.addEventListener('click',()=>onCommand?.(`pensieve export ${doc.id}`));item.append(button);list.append(item);
      }
      if(!docs.length)list.append(el('p','empty-note','Your first run starts a history.'));
    },
    renderSimulation(value) {
      experiment = value?.data?.experiment || value?.data?.worlds && value.data || value;
      if(!Array.isArray(experiment?.worlds)||!experiment.worlds.length)return;
      $('#engine-status').textContent=`WASM · ${experiment.engineVersion||'1.0'}`;
      $('#engine-status').classList.add('ready');
      const runs=$('#runs-input'),runValue=String(experiment.runs);
      runs.querySelectorAll('[data-custom]').forEach(option=>option.remove());
      if(!Array.from(runs.options).some(option=>option.value===runValue)){
        const option=el('option','',number(experiment.runs).toLocaleString());option.value=runValue;option.dataset.custom='true';runs.append(option);
      }
      runs.value=runValue;
      if(!busy)$('#run-label').textContent=`Run ${number(experiment.runs).toLocaleString()} futures`;
      $('#year-slider').max=String(experiment.years);$('#year-end').textContent=`${experiment.years} years`;
      const assumptions=$('#model-assumptions');assumptions.replaceChildren();
      const rules=experiment.model?.assumptions;
      if(Array.isArray(rules)&&rules.length){const list=el('ul');for(const rule of rules.slice(0,24))list.append(el('li','',preview(typeof rule==='string'?rule:JSON.stringify(rule),1200)));assumptions.append(list);if(rules.length>24||rules.some(rule=>typeof rule==='string'&&rule.length>1200))assumptions.append(el('p','','This is a shortened preview. Export the experiment to inspect the full model record.'));}
      else assumptions.append(el('p','','Paired scenarios use identical seeded random conditions. The flood policy changes the model’s protection and spending assumptions.'));
      if(experiment.model?.disclaimer)assumptions.append(el('p','',preview(experiment.model.disclaimer,2000)));
      setYear(experiment.years);updateMetrics();
    },
    setStorage(stats = {}) {
      const mode=stats.mode || stats.storageMode;
      const labels={opfs:'SQLite · OPFS',indexeddb:'SQLite · IndexedDB',memory:'Session only · export to keep'};
      if(mode)$('#storage-mode').textContent=labels[mode]||String(mode);
      if(stats.bytes!=null)$('#storage-used').textContent=formatBytes(stats.bytes);
      if(stats.quota!=null)$('#storage-quota').textContent=formatBytes(stats.quota);
      if(stats.persistent!=null)$('#storage-persistent').textContent=mode==='memory'?'Session only':stats.persistent?'Protected':'Best-effort';
      const limit=$('#storage-limit');
      limit.hidden=mode!=='memory'&&!stats.maxBytes;
      limit.textContent=mode==='memory'?'Temporary session. Export your collection before closing this page.':stats.maxBytes?`This storage fallback supports up to ${formatBytes(stats.maxBytes)}. The collection budget does not increase that limit.`:'';
      const budget=number(stats.budget, number($('#budget-select').value,1e9));
      $('#budget-meter').max=budget;$('#budget-meter').value=Math.min(number(stats.bytes),budget);
      if(stats.budget!=null&&[1e9,2e9,5e9].includes(budget))$('#budget-select').value=String(budget);
      $('#storage-mode').title=stats.sqliteVersion?`SQLite ${stats.sqliteVersion}`:'';
    },
    setSync(text) { $('#sync-status').textContent=String(typeof text==='object' ? text.message||text.status||'' : text); },
    setVoice(state) {
      const listening=state===true||state==='listening'||state?.listening;
      $('#voice-btn').setAttribute('aria-pressed',String(Boolean(listening)));
      $('#voice-label').textContent=listening?'Listening… click to stop':'Speak a command';
      if(state==='unavailable'){$('#voice-label').textContent='Voice unavailable';$('#voice-status').textContent='Speech recognition is unavailable here. Type a command, or open this workspace in its own tab in a supported browser.';}
      else if(state==='error')$('#voice-status').textContent='Voice could not connect. Check the terminal for details; typing always works.';
      else if(state==='listening')$('#voice-status').textContent='Listening for a command. Click the microphone again to stop.';
      else if(state==='idle')$('#voice-status').textContent='Browser speech may use an online service. Listening starts only when you click.';
      if(typeof state==='object'&&state?.message)$('#voice-status').textContent=state.message;
      else if(typeof state==='string'&&!['listening','ready','idle','unavailable','error'].includes(state))$('#voice-status').textContent=state;
    },
    setYear,
    setScenario,
    destroy() { destroyed=true;cancelAnimationFrame(frame);resizeObserver?.disconnect();cleanup.forEach(fn=>fn()); }
  };
}
