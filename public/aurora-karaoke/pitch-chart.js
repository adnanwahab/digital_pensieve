import { noteName } from './audio-engine.js';

/** D3 note highway: the target is a time interval, the voice is measured data. */
export class PitchChart {
  constructor(container) {
    this.container = container;
    this.d3 = window.d3;
    if (!this.d3) throw new Error('The pitch chart could not load. Please reload the page.');
    this.svg = this.d3.select(container).append('svg').attr('role', 'img').attr('aria-label', 'Target melody and your measured pitch over song time');
    this.svg.append('title').text('Sing along with the target melody');
    this.svg.append('desc').text('Time in seconds runs left to right. Musical pitch rises from bottom to top. Purple bars are target notes; the mint trail is your voice.');
    const defs = this.svg.append('defs');
    this.clipId = 'pitch-frame-' + Math.random().toString(36).slice(2);
    this.clip = defs.append('clipPath').attr('id', this.clipId).append('rect');
    this.grid = this.svg.append('g');
    this.frame = this.svg.append('rect').attr('data-chart-frame', '').attr('fill', 'none').attr('stroke', '#ffffff09');
    this.plot = this.svg.append('g').attr('clip-path', `url(#${this.clipId})`);
    this.past = this.plot.append('rect').attr('fill', '#05030c3d');
    this.bars = this.plot.append('g');
    this.trace = this.plot.append('path').attr('fill', 'none').attr('stroke', '#8ffff0').attr('stroke-width', 2.4).attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');
    this.nowLine = this.plot.append('line').attr('stroke', '#ece2ff').attr('stroke-opacity', .65).attr('stroke-width', 1).attr('stroke-dasharray', '3 4');
    this.dot = this.plot.append('circle').attr('r', 4).attr('fill', '#b3fff1').attr('stroke', '#fff').attr('stroke-width', 1.3);
    this.labels = this.svg.append('g');
    this.nowLabel = this.svg.append('text').attr('text-anchor', 'middle').attr('fill', '#e6d3ff').style('font-size', '11px').text('NOW');
    this.xTitle = this.svg.append('text').attr('class', 'axis-title').attr('data-axis', 'x').attr('text-anchor', 'end').text('Time (s)');
    this.yTitle = this.svg.append('text').attr('class', 'axis-title').attr('data-axis', 'y').text('Pitch');
    this.observer = new ResizeObserver(() => { this.resize(); this.draw(); });
    this.observer.observe(container);
    this.resize();
  }
  resize() {
    this.width = Math.max(240, this.container.clientWidth);
    this.height = Math.max(130, this.container.clientHeight);
    this.margin = { left: 47, right: 12, top: 25, bottom: 28 };
    this.svg.attr('width', this.width).attr('height', this.height).attr('viewBox', `0 0 ${this.width} ${this.height}`);
    const m = this.margin;
    this.clip.attr('x', m.left).attr('y', m.top - 4).attr('width', this.width - m.left - m.right).attr('height', this.height - m.top - m.bottom + 8);
    this.frame.attr('x', m.left).attr('y', m.top).attr('width', this.width - m.left - m.right).attr('height', this.height - m.top - m.bottom);
    this.xTitle.attr('x', this.width - m.right).attr('y', this.height - 3);
    this.yTitle.attr('x', 3).attr('y', 13);
  }
  setSong(song, transpose = 0, tolerance = 50) {
    this.song = song;
    this.transpose = transpose;
    this.tolerance = tolerance;
    this.time = 0;
    this.points = [];
    this.history = [];
    this.draw();
  }
  update(time, points, history) {
    this.time = time;
    this.points = points;
    this.history = history || [];
    this.draw();
  }
  draw() {
    if (!this.song) return;
    const d3 = this.d3, m = this.margin, width = this.width, height = this.height;
    const now = Math.max(0, this.time || 0), past = 1.6, future = width < 420 ? 5 : 7.4;
    const x = d3.scaleLinear().domain([now - past, now + future]).range([m.left, width - m.right]);
    const extent = d3.extent(this.song.notes, n => n.midi + this.transpose);
    const y = d3.scaleLinear().domain([extent[0] - 1.8, extent[1] + 1.8]).range([height - m.bottom, m.top]);
    const candidates = [...new Set(this.song.notes.map(n => n.midi + this.transpose))].sort((a, b) => a - b);
    const ticks = candidates.filter((v, i) => i === 0 || i === candidates.length - 1 || i % Math.ceil(candidates.length / 4) === 0);
    this.grid.selectAll('line').data(ticks).join('line').attr('x1', m.left).attr('x2', width - m.right).attr('y1', y).attr('y2', y).attr('stroke', '#ffffff09');
    this.labels.selectAll('text.pitch-tick').data(ticks).join('text').attr('class', 'pitch-tick').attr('x', m.left - 10).attr('y', n => y(n) + 4).attr('text-anchor', 'end').text(noteName);
    const xticks = x.ticks(width < 420 ? 3 : 6).filter(t => t >= 0 && t <= this.song.duration && x(t) < width - 50);
    this.labels.selectAll('text.time-tick').data(xticks).join('text').attr('class', 'time-tick').attr('x', x).attr('y', height - 8).attr('text-anchor', 'middle').text(t => `${Math.round(t)}s`);
    this.past.attr('x', m.left).attr('y', m.top).attr('width', x(now) - m.left).attr('height', height - m.top - m.bottom);
    const visible = this.song.notes.filter(n => n.start + n.duration >= now - past && n.start <= now + future);
    const history = new Map(this.history.map(h => [h.index, h]));
    this.bars.selectAll('rect').data(visible, n => n.index).join('rect')
      .attr('x', n => x(n.start)).attr('width', n => Math.max(2, x(n.start + n.duration) - x(n.start) - 2))
      .attr('y', n => y(n.midi + this.transpose + this.tolerance / 100))
      .attr('height', n => Math.max(3, y(n.midi + this.transpose - this.tolerance / 100) - y(n.midi + this.transpose + this.tolerance / 100)))
      .attr('rx', 4).attr('fill', n => history.get(n.index)?.grade === 'perfect' ? '#72ddc8' : '#bc8cf4')
      .attr('fill-opacity', n => n.start <= now && now < n.start + n.duration ? .85 : n.start < now ? .3 : .4)
      .attr('stroke', n => n.start <= now && now < n.start + n.duration ? '#eee0ff' : '#cda0fc66').attr('stroke-width', .8);
    const pointData = (this.points || []).filter(p => p.time >= now - past - .2 && p.time <= now + .1);
    const line = d3.line().defined(p => Number.isFinite(p.midi)).x(p => x(p.time)).y(p => y(p.midi)).curve(d3.curveLinear);
    this.trace.attr('d', line(pointData));
    const last = pointData.at(-1);
    this.dot.attr('display', last && Number.isFinite(last.midi) ? null : 'none');
    if (last && Number.isFinite(last.midi)) this.dot.attr('cx', x(last.time)).attr('cy', y(last.midi));
    this.nowLine.attr('x1', x(now)).attr('x2', x(now)).attr('y1', m.top - 5).attr('y2', height - m.bottom);
    this.nowLabel.attr('x', x(now)).attr('y', 13);
  }
}
