import * as d3 from 'd3';

// The HUD's charts describe the fictional case and simulated audience only.
const C = { gold: '#efbb66', cyan: '#75e0db', ink: '#101617', paper: '#e8e2d3', muted: '#9baaa8', grid: '#33403d', red: '#e68e79' };
let chartId = 0;
const numeric = (n, fallback = 0) => Number.isFinite(Number(n)) ? Number(n) : fallback;
const asArray = value => Array.isArray(value) ? value : Object.values(value || {});
const finiteExtent = values => {
  const extent = d3.extent(values);
  return extent[0] === undefined ? [0, 1] : extent[0] === extent[1] ? [extent[0], extent[0] + 1] : extent;
};

function chartRoot(element, label) {
  if (!element) throw new Error(`${label}: a container element is required`);
  const svg = d3.select(element).append('svg')
    .attr('role', 'img').attr('aria-label', label)
    .attr('width', '100%').style('width', '100%').style('display', 'block')
    .style('stroke', 'none').style('fill', 'none')
    .style('font-family', "'Arial', sans-serif").style('overflow', 'visible');
  svg.append('title').text(label);
  return svg;
}

function observe(element, render) {
  let observer;
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => render());
    observer.observe(element);
  }
  return () => observer?.disconnect();
}

/** Compact live chart. History is an array of {time, value}; time is any monotonic number. */
export function createLaughChart(element) {
  const id = `laugh-area-${++chartId}`;
  const svg = chartRoot(element, 'Simulated audience laughing over time');
  const gradient = svg.append('defs').append('linearGradient').attr('id', id).attr('x1', '0%').attr('x2', '0%').attr('y1', '0%').attr('y2', '100%');
  gradient.append('stop').attr('offset', '0%').attr('stop-color', C.cyan).attr('stop-opacity', 0.25);
  gradient.append('stop').attr('offset', '100%').attr('stop-color', C.cyan).attr('stop-opacity', 0.015);
  const grid = svg.append('g');
  const area = svg.append('path').attr('fill', `url(#${id})`);
  const line = svg.append('path').attr('fill', 'none').attr('stroke', C.cyan).attr('stroke-width', 1.8);
  const dot = svg.append('circle').attr('r', 3).attr('fill', C.gold);
  const caption = svg.append('text').attr('fill', C.muted).attr('font-size', 12).attr('text-anchor', 'end');
  let history = [];
  let disposed = false;

  function render() {
    if (disposed) return;
    const width = Math.max(120, element.clientWidth || 210), height = Math.max(24, element.clientHeight || 70);
    const showCaption = height >= 55;
    svg.attr('height', height).style('height', `${height}px`).attr('viewBox', `0 0 ${width} ${height}`);
    const data = history.length ? history : [{ time: 0, value: 0 }, { time: 1, value: 0 }];
    const x = d3.scaleLinear().domain(finiteExtent(data.map(d => d.time))).range([2, width - 5]);
    const max = Math.max(1000000, d3.max(data, d => d.value) || 0);
    const y = d3.scaleLinear().domain([0, max]).range([height - (showCaption ? 18 : 4), 5]);
    grid.selectAll('line').data([0, 0.5, 1]).join('line')
      .attr('x1', 0).attr('x2', width).attr('y1', d => y(max * d)).attr('y2', d => y(max * d))
      .attr('stroke', C.grid).attr('stroke-opacity', 0.55).attr('stroke-dasharray', d => d ? '2 5' : null);
    area.attr('d', d3.area().x(d => x(d.time)).y0(y(0)).y1(d => y(d.value)).curve(d3.curveMonotoneX)(data));
    line.attr('d', d3.line().x(d => x(d.time)).y(d => y(d.value)).curve(d3.curveMonotoneX)(data));
    const last = data[data.length - 1];
    dot.attr('cx', x(last.time)).attr('cy', y(last.value));
    caption.attr('x', width - 2).attr('y', height - 2).style('display', showCaption ? null : 'none').text('SIMULATED RESPONSE');
  }
  const stopObserve = observe(element, render);
  render();
  return {
    update(next) {
      history = asArray(next).map(d => ({ time: numeric(d.time), value: Math.max(0, numeric(d.value)) })).sort((a, b) => a.time - b.time).slice(-100);
      render();
    },
    destroy() { disposed = true; stopObserve(); svg.remove(); }
  };
}

/** A force-directed case board. Undiscovered evidence is never put into its DOM. */
export function createCaseGraph(element, { evidence = {}, characters = [], factions = [], onSelect = () => {} } = {}) {
  const svg = chartRoot(element, 'Case connections. Drag nodes to rearrange; select a node to inspect.');
  svg.attr('role', 'group').attr('tabindex', 0).style('touch-action', 'none').style('cursor', 'grab');
  const viewport = svg.append('g');
  const edgeLayer = viewport.append('g');
  const nodeLayer = viewport.append('g');
  const footer = svg.append('text').attr('fill', C.muted).attr('font-size', 12);
  const count = svg.append('text').attr('fill', C.gold).attr('font-size', 12).attr('text-anchor', 'end');
  const evidenceList = asArray(evidence), people = asArray(characters), groups = asArray(factions);
  let width = 760, height = 410, found = new Set(), nodes = [], links = [], disposed = false;
  let nodeSelection, edgeSelection, selected = null;
  const cache = new Map();
  const simulation = d3.forceSimulation()
    .force('charge', d3.forceManyBody().strength(-330))
    .force('collide', d3.forceCollide().radius(d => d.kind === 'evidence' ? 68 : 55).iterations(2))
    .force('link', d3.forceLink().id(d => d.id).distance(d => d.kind === 'faction' ? 150 : 100).strength(0.32))
    .force('x', d3.forceX().strength(0.045))
    .force('y', d3.forceY().strength(0.055))
    .on('tick', tick);
  const zoom = d3.zoom().scaleExtent([0.55, 2.1]).on('zoom', event => viewport.attr('transform', event.transform));
  svg.call(zoom).on('dblclick.zoom', null);

  function labelLines(text, limit = 19) {
    const words = String(text || '').split(/\s+/), lines = [''];
    words.forEach(word => {
      const i = lines.length - 1;
      if (`${lines[i]} ${word}`.trim().length > limit && lines[i]) lines.push(word);
      else lines[i] += `${lines[i] ? ' ' : ''}${word}`;
    });
    return lines.slice(0, 3);
  }

  function select(event, d) {
    event?.stopPropagation?.();
    selected = d.id;
    nodeSelection.select('.node-shape').attr('stroke-width', n => n.id === selected ? 2.8 : 1.2);
    onSelect({ ...d });
  }

  function tick() {
    if (!nodeSelection || disposed) return;
    nodes.forEach(d => {
      d.x = Math.max(80, Math.min(width - 80, numeric(d.x, width / 2)));
      d.y = Math.max(58, Math.min(height - 65, numeric(d.y, height / 2)));
    });
    edgeSelection.attr('d', d => {
      const sx = d.source.x, sy = d.source.y, tx = d.target.x, ty = d.target.y;
      return `M${sx},${sy}Q${(sx + tx) / 2 + (ty - sy) * 0.07},${(sy + ty) / 2 - (tx - sx) * 0.07} ${tx},${ty}`;
    });
    nodeSelection.attr('transform', d => `translate(${d.x},${d.y})`);
  }

  function makeNodes() {
    const raw = [{ id: 'pensieve', title: 'PENSIEVE', kind: 'core', detail: 'A memory can be recorded. Its interpretation can still be contested.', color: C.cyan }];
    groups.forEach((f, i) => raw.push({ ...f, id: String(f.id ?? `faction-${i}`), title: f.name || f.title || f.id, kind: 'faction', color: f.color || C.gold }));
    people.forEach((p, i) => raw.push({ ...p, id: String(p.id ?? `person-${i}`), title: p.name || p.title || p.id, kind: 'person', color: p.color || C.gold }));
    evidenceList.filter(e => found.has(e.id)).forEach(e => raw.push({ ...e, title: e.title || e.name || e.id, kind: 'evidence', color: C.cyan }));
    const ids = new Set(), dedup = raw.filter(d => { if (ids.has(d.id)) return false; ids.add(d.id); return true; });
    nodes = dedup.map((d, i) => {
      const old = cache.get(d.id), angle = i / Math.max(1, dedup.length - 1) * Math.PI * 2 - Math.PI / 2;
      const node = Object.assign(old || {}, d);
      if (!old) { node.x = width / 2 + (i ? Math.cos(angle) * width * 0.26 : 0); node.y = height / 2 + (i ? Math.sin(angle) * height * 0.24 : 0); }
      cache.set(d.id, node);
      return node;
    });
    links = [];
    const edgeIds = new Set();
    const addLink = (source, target, kind = 'clue') => {
      source = typeof source === 'string' ? source : source?.id;
      target = typeof target === 'string' ? target : target?.id;
      if (!ids.has(source) || !ids.has(target) || source === target) return;
      const key = [source, target].sort().join('|');
      if (!edgeIds.has(key)) { edgeIds.add(key); links.push({ source, target, kind }); }
    };
    groups.forEach(f => addLink(String(f.id), 'pensieve', 'faction'));
    people.forEach(p => {
      const fid = typeof p.faction === 'object' ? p.faction.id : p.faction;
      const faction = groups.find(f => f.id === fid || f.name === fid);
      addLink(String(p.id), faction ? String(faction.id) : 'pensieve', 'person');
    });
    evidenceList.filter(e => found.has(e.id)).forEach(e => {
      let hasConnection = false;
      asArray(e.links).forEach(link => {
        const target = typeof link === 'string' ? link : link.target || link.id;
        if (ids.has(target)) { addLink(e.id, target); hasConnection = true; }
      });
      if (!hasConnection) addLink(e.id, 'pensieve');
    });
  }

  function drawNodes() {
    edgeSelection = edgeLayer.selectAll('path').data(links, d => `${typeof d.source === 'string' ? d.source : d.source.id}-${typeof d.target === 'string' ? d.target : d.target.id}`)
      .join('path').attr('fill', 'none').attr('stroke', d => d.kind === 'clue' ? C.cyan : C.gold)
      .attr('stroke-width', 1).attr('stroke-opacity', d => d.kind === 'clue' ? 0.42 : 0.22)
      .attr('stroke-dasharray', d => d.kind === 'faction' ? '3 6' : null);
    nodeSelection = nodeLayer.selectAll('g.case-node').data(nodes, d => d.id).join(
      enter => {
        const g = enter.append('g').attr('class', 'case-node').style('cursor', 'pointer').attr('role', 'button').attr('tabindex', 0);
        g.append('path').attr('class', 'node-shape');
        g.append('text').attr('class', 'node-symbol').attr('text-anchor', 'middle').attr('font-size', 17).attr('font-weight', 600).attr('y', 5).attr('pointer-events', 'none');
        g.append('text').attr('class', 'node-label').attr('text-anchor', 'middle').attr('font-size', 13).attr('pointer-events', 'none');
        g.append('title');
        return g;
      }
    );
    nodeSelection.attr('aria-label', d => `${d.title}, ${d.kind}`).on('click', select).on('keydown', (event, d) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(event, d); }
    }).on('focus', function() { d3.select(this).select('.node-shape').attr('stroke-width', 3); })
      .on('blur', function(event, d) { d3.select(this).select('.node-shape').attr('stroke-width', d.id === selected ? 2.8 : 1.2); });
    nodeSelection.select('.node-shape').attr('d', d => {
      if (d.kind === 'evidence') return 'M-21,-19 L14,-19 L21,-12 L21,19 L-21,19 Z';
      if (d.kind === 'faction') return 'M0,-24 L21,-12 L21,12 L0,24 L-21,12 L-21,-12 Z';
      const r = d.kind === 'core' ? 31 : 22;
      return `M${r},0A${r},${r} 0 1 1 ${-r},0A${r},${r} 0 1 1 ${r},0Z`;
    }).attr('fill', d => d.kind === 'core' ? '#173635' : C.ink).attr('stroke', d => d.color)
      .attr('stroke-width', d => d.id === selected ? 2.8 : 1.2);
    nodeSelection.select('.node-symbol').attr('fill', d => d.color).text(d => d.kind === 'core' ? 'Ψ' : d.kind === 'evidence' ? '≡' : d.kind === 'faction' ? '◇' : (d.name || d.title || '?').split(' ').map(t => t[0]).slice(0, 2).join(''));
    nodeSelection.select('.node-label').attr('fill', d => d.kind === 'core' ? C.cyan : C.paper).attr('font-weight', d => d.kind === 'core' ? 700 : 400)
      .each(function(d) {
        d3.select(this).selectAll('tspan').data(labelLines(d.title)).join('tspan').attr('x', 0).attr('y', (_, i) => (d.kind === 'core' ? 48 : 38) + i * 15).text(s => s);
      });
    nodeSelection.select('title').text(d => `${d.title}\n${d.kind === 'evidence' ? d.detail || '' : d.role || d.description || ''}`);
    nodeSelection.call(d3.drag()
      .on('start', (event, d) => { if (!event.active) simulation.alphaTarget(0.15).restart(); d.fx = d.x; d.fy = d.y; })
      .on('drag', (event, d) => { d.fx = event.x; d.fy = event.y; })
      .on('end', (event, d) => { if (!event.active) simulation.alphaTarget(0); d.fx = null; d.fy = null; }));
    simulation.nodes(nodes);
    simulation.force('link').links(links);
    simulation.alpha(0.65).restart();
  }

  function resize() {
    if (disposed) return;
    width = Math.max(300, element.clientWidth || 760);
    height = Math.max(270, Math.min(550, element.clientHeight || 420));
    svg.attr('height', height).style('height', `${height}px`).attr('viewBox', `0 0 ${width} ${height}`);
    footer.attr('x', 8).attr('y', height - 10).text(width < 450 ? 'DRAG NODES · SELECT TO INSPECT' : 'DRAG NODES · SCROLL TO ZOOM · SELECT TO INSPECT');
    count.attr('x', width - 8).attr('y', 19).text(`${evidenceList.filter(e => found.has(e.id)).length} CLUES LINKED`);
    simulation.force('x').x(width / 2);
    simulation.force('y').y(height / 2 - 8);
    simulation.alpha(0.28).restart();
  }
  resize(); makeNodes(); drawNodes();
  const stopObserve = observe(element, resize);
  return {
    update(foundIds) {
      found = new Set(foundIds || []);
      makeNodes(); drawNodes(); resize();
    },
    destroy() { disposed = true; stopObserve(); simulation.stop(); svg.on('.zoom', null).remove(); }
  };
}

/** Three-channel 30-second memory scrubber. All seeks are clamped to the recording. */
export function createTimeline(element, { duration = 30, moments = [], onSeek = () => {} } = {}) {
  const id = `memory-splice-${++chartId}`;
  const svg = chartRoot(element, 'Memory reconstruction timeline: visual, audio, and thought layers. Drag to scrub.');
  svg.attr('role', 'group').style('touch-action', 'none').style('cursor', 'crosshair');
  // Three labelled channels need real vertical space; shrinking a tall viewBox
  // into a short CSS box also shrinks every label and horizontal hit target.
  element.style.minHeight = '160px';
  const defs = svg.append('defs');
  const pattern = defs.append('pattern').attr('id', id).attr('patternUnits', 'userSpaceOnUse').attr('width', 8).attr('height', 8).attr('patternTransform', 'rotate(45)');
  pattern.append('line').attr('x1', 0).attr('y1', 0).attr('x2', 0).attr('y2', 8).attr('stroke', C.red).attr('stroke-width', 2).attr('opacity', 0.22);
  const tracks = svg.append('g');
  const splice = svg.append('g').attr('pointer-events', 'none');
  const corrupted = splice.append('rect').attr('fill', `url(#${id})`).attr('stroke', C.red).attr('stroke-opacity', 0.35);
  const spliceLabel = splice.append('text').attr('fill', C.red).attr('font-size', 12).attr('text-anchor', 'middle').text('12s / INTEGRITY GAP');
  const waves = svg.append('g').attr('pointer-events', 'none');
  const markers = svg.append('g');
  const ticks = svg.append('g');
  const cursor = svg.append('g').attr('pointer-events', 'none');
  const cursorLine = cursor.append('line').attr('stroke', C.cyan).attr('stroke-width', 1.5);
  const cursorCap = cursor.append('path').attr('fill', C.cyan);
  const cursorText = cursor.append('text').attr('fill', C.cyan).attr('font-size', 12).attr('font-weight', 600).attr('text-anchor', 'middle');
  const channels = ['visual', 'audio', 'thought'];
  let width = 700, time = 0, layer = 'all', disposed = false;
  const height = 160, x = d3.scaleLinear().domain([0, Math.max(1, numeric(duration, 30))]);
  const momentList = asArray(moments).filter(m => channels.includes(m.layer));
  const rowY = channel => 41 + channels.indexOf(channel) * 35;

  function seek(event) {
    const point = d3.pointer(event, svg.node());
    const next = Math.min(x.domain()[1], Math.max(0, x.invert(point[0])));
    time = next; renderCursor(); onSeek(next);
  }

  svg.call(d3.drag().on('start', seek).on('drag', seek));

  function renderCursor() {
    const cx = x(time);
    cursorLine.attr('x1', cx).attr('x2', cx).attr('y1', 22).attr('y2', 130);
    cursorCap.attr('d', `M${cx - 5},18L${cx + 5},18L${cx},25Z`);
    cursorText.attr('x', Math.min(width - 30, Math.max(100, cx))).attr('y', 12).text(`${time.toFixed(1)}s`);
    tracks.selectAll('.track-bg').attr('fill', d => layer === d ? '#23403c' : '#141e1e');
    waves.selectAll('path').attr('opacity', d => layer === 'all' || layer === d.channel ? 0.85 : 0.22);
    markers.selectAll('g').attr('opacity', d => layer === 'all' || layer === d.layer ? 1 : 0.32);
  }

  function render() {
    if (disposed) return;
    width = Math.max(300, element.clientWidth || 700);
    const left = width < 440 ? 75 : 90, right = width - 12;
    x.range([left, right]);
    svg.attr('height', height).style('height', `${height}px`).attr('viewBox', `0 0 ${width} ${height}`);
    const rows = tracks.selectAll('g').data(channels).join('g');
    rows.selectAll('rect').data(d => [d]).join('rect').attr('class', 'track-bg').attr('x', left).attr('y', d => rowY(d) - 13).attr('width', right - left).attr('height', 27).attr('rx', 2);
    rows.selectAll('text').data(d => [d]).join('text').attr('x', 0).attr('y', d => rowY(d) + 4).attr('fill', C.muted).attr('font-size', 12).attr('letter-spacing', 1).text(d => d.toUpperCase());
    const gapStart = Math.min(11, x.domain()[1]), gapEnd = Math.min(23, x.domain()[1]);
    corrupted.attr('x', x(gapStart)).attr('y', 24).attr('width', Math.max(0, x(gapEnd) - x(gapStart))).attr('height', 105);
    spliceLabel.attr('x', (x(gapStart) + x(gapEnd)) / 2).attr('y', 158).attr('font-size', 12);
    const waveData = channels.map((channel, i) => ({ channel, points: d3.range(161).map(j => {
      const t = j / 160 * x.domain()[1];
      const broken = t >= 11 && t <= 23;
      const scale = channel === 'visual' ? 7 : channel === 'audio' ? 10 : 5;
      const val = Math.sin(j * (0.73 + i * 0.21)) * Math.cos(j * 0.19 + i) * scale * (broken ? 0.18 : 1);
      return [x(t), rowY(channel) + val];
    }) }));
    waves.selectAll('path').data(waveData).join('path').attr('d', d => d3.line()(d.points)).attr('fill', 'none').attr('stroke', d => d.channel === 'thought' ? C.gold : C.cyan).attr('stroke-width', 1.2);
    const ms = markers.selectAll('g').data(momentList, d => d.id || `${d.time}-${d.layer}`).join('g')
      .attr('transform', d => `translate(${x(Math.min(x.domain()[1], Math.max(0, numeric(d.time))))},${rowY(d.layer)})`)
      .attr('role', 'button').attr('tabindex', 0).attr('aria-label', d => `${d.label || 'Memory moment'}, ${d.time} seconds`)
      .style('cursor', 'pointer').on('click', (event, d) => { event.stopPropagation(); time = Math.max(0, Math.min(x.domain()[1], numeric(d.time))); renderCursor(); onSeek(time); })
      .on('keydown', (event, d) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); time = Math.max(0, Math.min(x.domain()[1], numeric(d.time))); renderCursor(); onSeek(time); } })
      .on('focus', function() { d3.select(this).select('rect').attr('stroke-width', 2.5); })
      .on('blur', function() { d3.select(this).select('rect').attr('stroke-width', 0.7); });
    ms.selectAll('circle.hit-area').data(d => [d]).join('circle').attr('class', 'hit-area').attr('r', 13).attr('fill', 'transparent').attr('stroke', 'none');
    ms.selectAll('rect').data(d => [d]).join('rect').attr('x', -5).attr('y', -5).attr('width', 10).attr('height', 10).attr('transform', 'rotate(45)').attr('fill', d => d.evidence ? C.gold : '#305b58').attr('stroke', C.paper).attr('stroke-width', 0.7);
    ms.selectAll('title').data(d => [d]).join('title').text(d => `${d.label || 'Memory moment'} · ${d.time}s`);
    const tickValues = d3.range(0, x.domain()[1] + 0.01, 5);
    ticks.selectAll('text').data(tickValues).join('text').attr('x', x).attr('y', 143).attr('text-anchor', 'middle').attr('fill', C.muted).attr('font-size', 12).text(d => `${d}s`);
    renderCursor();
  }
  render();
  const stopObserve = observe(element, render);
  return {
    update(nextTime, nextLayer = layer) {
      time = Math.max(0, Math.min(x.domain()[1], numeric(nextTime)));
      layer = channels.includes(nextLayer) ? nextLayer : 'all';
      renderCursor();
    },
    destroy() { disposed = true; stopObserve(); svg.on('.drag', null).remove(); }
  };
}

/** Optional faction relationship bars; trust may be an object keyed by faction id. */
export function createFactionChart(element, factions = [], trust = {}) {
  const svg = chartRoot(element, 'Faction standing');
  const items = asArray(factions);
  let values = trust, disposed = false;
  function render() {
    if (disposed) return;
    const width = Math.max(220, element.clientWidth || 320), height = items.length * 52 + 4;
    svg.attr('height', height).style('height', `${height}px`).attr('viewBox', `0 0 ${width} ${height}`);
    const groups = svg.selectAll('g.faction-bar').data(items, d => d.id).join('g').attr('class', 'faction-bar').attr('transform', (_, i) => `translate(0,${i * 52})`);
    groups.selectAll('text.faction-title').data(d => [d]).join('text').attr('class', 'faction-title').attr('x', 0).attr('y', 15).attr('fill', C.paper).attr('font-size', 13).text(d => d.name || d.title || d.id);
    groups.selectAll('text.faction-score').data(d => [d]).join('text').attr('class', 'faction-score').attr('x', width).attr('y', 15).attr('text-anchor', 'end').attr('fill', d => d.color || C.gold).attr('font-size', 13).text(d => `${Math.round(Math.min(100, Math.max(0, numeric(values?.[d.id], 50))))}%`);
    groups.selectAll('rect.faction-track').data(d => [d]).join('rect').attr('class', 'faction-track').attr('x', 0).attr('y', 27).attr('height', 4).attr('width', width).attr('fill', C.grid);
    groups.selectAll('rect.faction-value').data(d => [d]).join('rect').attr('class', 'faction-value').attr('x', 0).attr('y', 27).attr('height', 4).attr('width', d => width * Math.min(100, Math.max(0, numeric(values?.[d.id], 50))) / 100).attr('fill', d => d.color || C.gold);
  }
  render();
  const stopObserve = observe(element, render);
  return { update(next) { values = next || {}; render(); }, destroy() { disposed = true; stopObserve(); svg.remove(); } };
}
