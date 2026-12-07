/** Emberdeep's material world. Coordinates are integer cells, positive Y down. */
export const MAT = Object.freeze({
  AIR: 0, STONE: 1, SAND: 2, WATER: 3, WOOD: 4, OIL: 5,
  FIRE: 6, STEAM: 7, ICE: 8, ACID: 9, SMOKE: 10, CRYSTAL: 11,
});

export const MATERIALS = [
  { name: 'Air', color: [14, 18, 29], solid: false, density: 0 },
  { name: 'Basalt', color: [57, 62, 76], solid: true, density: 100 },
  { name: 'Sand', color: [192, 151, 94], solid: true, density: 70 },
  { name: 'Water', color: [50, 132, 184], solid: false, density: 40, conductive: true },
  { name: 'Timber', color: [115, 76, 51], solid: true, density: 80, fuel: true },
  { name: 'Oil', color: [87, 69, 47], solid: false, density: 20, fuel: true },
  { name: 'Fire', color: [255, 132, 45], solid: false, density: -1 },
  { name: 'Steam', color: [151, 175, 185], solid: false, density: -2 },
  { name: 'Ice', color: [119, 193, 209], solid: true, density: 80 },
  { name: 'Acid', color: [152, 197, 73], solid: false, density: 45, conductive: true },
  { name: 'Smoke', color: [69, 66, 74], solid: false, density: -2 },
  { name: 'Crystal', color: [126, 101, 181], solid: true, density: 100, conductive: true },
];

const DEFAULT_LIFE = { [MAT.FIRE]: 45, [MAT.STEAM]: 160, [MAT.SMOKE]: 90 };
const GAS = new Set([MAT.AIR, MAT.FIRE, MAT.STEAM, MAT.SMOKE]);

export class Simulation {
  constructor(width = 760, height = 340, seed = 73521) {
    this.width = width;
    this.height = height;
    this.seed = seed >>> 0;
    this.randomState = this.seed || 1;
    this.cells = new Uint8Array(width * height);
    this.life = new Uint16Array(width * height);
    this.updated = new Uint32Array(width * height);
    this.tick = 0;
    this.events = [];
    this.spawn = { x: 52, y: 74 };
    this.landmarks = [];
    this.generate();
  }

  random() {
    let n = this.randomState;
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    this.randomState = n >>> 0;
    return this.randomState / 4294967296;
  }

  index(x, y) { return Math.floor(y) * this.width + Math.floor(x); }

  inside(x, y) { return x >= 1 && y >= 1 && x < this.width - 1 && y < this.height - 1; }

  get(x, y) {
    x = Math.floor(x); y = Math.floor(y);
    return x < 0 || y < 0 || x >= this.width || y >= this.height ? MAT.STONE : this.cells[y * this.width + x];
  }

  set(x, y, material, life = DEFAULT_LIFE[material] || 0) {
    x = Math.floor(x); y = Math.floor(y);
    if (!this.inside(x, y)) return false;
    const i = y * this.width + x;
    this.cells[i] = material;
    this.life[i] = life;
    this.updated[i] = this.tick;
    return true;
  }

  isSolid(x, y) { return MATERIALS[this.get(x, y)].solid; }

  paint(x, y, radius, material) {
    const cx = Math.round(x), cy = Math.round(y), r = Math.ceil(radius);
    let changed = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= radius * radius && this.set(cx + dx, cy + dy, material)) changed++;
      }
    }
    return changed;
  }

  emit(type, x, y, extra = {}) {
    this.events.push({ type, x, y, tick: this.tick, ...extra });
    if (this.events.length > 100) this.events.splice(0, this.events.length - 100);
  }

  /** Generate connected chambers rather than disconnected random noise. */
  generate() {
    this.randomState = this.seed || 1;
    this.cells.fill(MAT.STONE);
    this.life.fill(0);
    this.updated.fill(0);
    this.tick = 0;
    this.events.length = 0;
    const sx = this.width / 760, sy = this.height / 340;
    const at = (x, y, mat) => this.set(Math.round(x * sx), Math.round(y * sy), mat);
    const disc = (x, y, radius, mat) => this.paint(x * sx, y * sy, radius * Math.min(sx, sy), mat);
    const floors = [[0, 101], [120, 103], [180, 146], [260, 149], [340, 194], [445, 199], [525, 247], [590, 250], [675, 285], [760, 285]];
    const floorAt = x => {
      let a = floors[0], b = floors[1];
      for (let j = 1; j < floors.length; j++) {
        if (x <= floors[j][0]) { a = floors[j - 1]; b = floors[j]; break; }
      }
      return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
    };
    this.floorAt = x => floorAt(x / sx) * sy;
    for (let x = 1; x < this.width - 1; x++) {
      const ux = x / sx;
      const floor = floorAt(ux) * sy;
      const scallop = Math.sin(ux * .071) * 3 + Math.sin(ux * .173) * 1.3;
      const ceiling = Math.max(24 * sy, floor - (70 + Math.sin(ux * .024) * 13) * sy);
      for (let y = 1; y < this.height - 1; y++) {
        if (y < 24 * sy || (y > ceiling + scallop * sy && y < floor + scallop * .45 * sy)) {
          this.cells[y * this.width + x] = MAT.AIR;
        }
      }
    }
    // Pools carved into sealed bowls. They settle through the same rules as spells.
    const pool = (x, y, radius, material, depth = 8) => {
      disc(x, y, radius, MAT.AIR);
      for (let yy = y; yy < y + radius - 1; yy++) {
        for (let xx = x - radius; xx <= x + radius; xx++) {
          if ((xx - x) ** 2 + (yy - y) ** 2 < (radius - 1) ** 2 && yy >= y + radius - depth) at(xx, yy, material);
        }
      }
    };
    pool(116, 106, 21, MAT.WATER, 12);
    pool(248, 153, 24, MAT.OIL, 15);
    pool(365, 204, 29, MAT.WATER, 24);
    pool(548, 255, 23, MAT.ACID, 12);
    pool(656, 290, 21, MAT.WATER, 15);
    // An overhead reservoir behind a sand plug invites experimentation.
    disc(302, 99, 19, MAT.AIR);
    for (let y = 99; y < 115; y++) for (let x = 288; x < 317; x++) {
      if ((x - 302) ** 2 + (y - 99) ** 2 < 18 ** 2) at(x, y, MAT.WATER);
    }
    for (let x = 298; x <= 305; x++) for (let y = 115; y < 135; y++) at(x, y, MAT.SAND);
    // Loose granular dunes and combustible mine supports.
    for (const [px, py] of [[83, 99], [208, 148], [457, 205], [613, 268]]) {
      for (let dy = 0; dy < 12; dy++) for (let dx = -dy; dx <= dy; dx++) {
        if (this.random() > .12) at(px + dx, py - 12 + dy, MAT.SAND);
      }
    }
    for (const [px, py] of [[217, 148], [278, 158], [472, 214]]) {
      for (let y = py - 38; y <= py; y++) for (let dx = 0; dx < 3; dx++) at(px + dx, y, MAT.WOOD);
      for (let x = px - 14; x < px + 17; x++) for (let dy = 0; dy < 3; dy++) at(x, py - 38 + dy, MAT.WOOD);
    }
    // Frozen grotto and crystal seams are actual materials, not a background image.
    for (let x = 585; x < 625; x++) {
      const top = 220 + Math.sin(x * .13) * 5;
      for (let y = top; y < 226; y++) at(x, y, MAT.ICE);
    }
    for (const [x, y, radius] of [[161, 64, 5], [331, 129, 5], [433, 138, 7], [575, 189, 5], [703, 205, 6]]) {
      disc(x, y, radius, MAT.CRYSTAL);
      for (let j = 0; j < 4; j++) disc(x + (this.random() - .5) * radius * 2, y + (this.random() - .5) * radius * 2, 2, MAT.CRYSTAL);
    }
    this.spawn = { x: 52 * sx, y: 82 * sy };
    this.paint(this.spawn.x, this.spawn.y, 10 * Math.min(sx, sy), MAT.AIR);
    this.landmarks = [
      { id: 'camp', name: 'The Last Lantern', x: 52 * sx, y: 94 * sy, kind: 'camp', hint: 'A safe place to begin again.' },
      { id: 'cinder', name: 'Cinder Sigil', x: 181 * sx, y: 131 * sy, kind: 'rune', hint: 'Beyond the flooded hollow.' },
      { id: 'tide', name: 'Tide Sigil', x: 407 * sx, y: 178 * sy, kind: 'rune', hint: 'Deep in the sunken archive.' },
      { id: 'hollow', name: 'Hollow Sigil', x: 622 * sx, y: 250 * sy, kind: 'rune', hint: 'Past the frozen reach.' },
      { id: 'portal', name: 'The Threshold', x: 715 * sx, y: 274 * sy, kind: 'portal', hint: 'Three sigils awaken the way home.' },
    ];
    for (const item of this.landmarks) this.paint(item.x, item.y - 4 * sy, 9 * Math.min(sx, sy), MAT.AIR);
  }

  swap(a, b) {
    const m = this.cells[a], l = this.life[a];
    this.cells[a] = this.cells[b]; this.life[a] = this.life[b];
    this.cells[b] = m; this.life[b] = l;
    this.updated[a] = this.updated[b] = this.tick;
  }

  /** One cellular timestep, usually called at a fixed 30 Hz. */
  step() {
    this.tick++;
    const w = this.width, h = this.height, c = this.cells, life = this.life, updated = this.updated;
    const flip = (this.tick & 1) === 0;
    for (let y = h - 2; y >= 1; y--) {
      for (let xi = 1; xi < w - 1; xi++) {
        const x = flip ? w - 1 - xi : xi, i = y * w + x, m = c[i];
        if (m === MAT.AIR || m === MAT.STONE || m === MAT.WOOD || m === MAT.ICE || m === MAT.CRYSTAL || updated[i] === this.tick) continue;
        updated[i] = this.tick;
        const down = i + w, up = i - w;
        const dir = this.random() < .5 ? -1 : 1;
        if (m === MAT.SAND) {
          if (GAS.has(c[down]) || c[down] === MAT.WATER || c[down] === MAT.OIL || c[down] === MAT.ACID) this.swap(i, down);
          else if (x + dir > 0 && x + dir < w - 1 && (GAS.has(c[down + dir]) || c[down + dir] === MAT.WATER)) this.swap(i, down + dir);
          else if (x - dir > 0 && x - dir < w - 1 && (GAS.has(c[down - dir]) || c[down - dir] === MAT.WATER)) this.swap(i, down - dir);
          continue;
        }
        if (m === MAT.WATER || m === MAT.OIL || m === MAT.ACID) {
          if (m === MAT.ACID && this.random() < .18) {
            const n = [down, i + dir, up][Math.floor(this.random() * 3)];
            if (c[n] === MAT.STONE || c[n] === MAT.WOOD || c[n] === MAT.SAND) {
              c[n] = MAT.SMOKE; life[n] = 35; updated[n] = this.tick;
              if (this.random() < .12) { c[i] = MAT.WATER; continue; }
            }
          }
          if (GAS.has(c[down]) || (m !== MAT.OIL && c[down] === MAT.OIL)) { this.swap(i, down); continue; }
          let moved = false;
          for (const side of [dir, -dir]) {
            if (x + side < 1 || x + side >= w - 1) continue;
            if (GAS.has(c[down + side]) || (m !== MAT.OIL && c[down + side] === MAT.OIL)) { this.swap(i, down + side); moved = true; break; }
          }
          if (moved) continue;
          for (const side of [dir, -dir]) {
            let dest = i;
            for (let distance = 1; distance <= (m === MAT.OIL ? 2 : 4); distance++) {
              const nx = x + side * distance, n = i + side * distance;
              if (nx <= 0 || nx >= w - 1 || !GAS.has(c[n])) break;
              dest = n;
              if (GAS.has(c[n + w])) break;
            }
            if (dest !== i) { this.swap(i, dest); break; }
          }
          continue;
        }
        if (m === MAT.FIRE) {
          if (life[i] > 0) life[i]--;
          let quenched = false;
          for (const n of [i - 1, i + 1, up, down]) {
            if (c[n] === MAT.WATER || c[n] === MAT.ICE) {
              if (c[n] === MAT.ICE) { c[n] = MAT.WATER; life[n] = 0; }
              else { c[n] = MAT.STEAM; life[n] = 160; }
              updated[n] = this.tick;
              c[i] = MAT.STEAM; life[i] = 100;
              quenched = true; break;
            }
            if ((c[n] === MAT.WOOD && this.random() < .08) || (c[n] === MAT.OIL && this.random() < .44)) {
              const oil = c[n] === MAT.OIL;
              c[n] = MAT.FIRE; life[n] = oil ? 100 : 150; updated[n] = this.tick;
            }
          }
          if (quenched) continue;
          if (life[i] === 0) { c[i] = this.random() < .65 ? MAT.SMOKE : MAT.AIR; life[i] = 65; continue; }
          // Long-lived burning fuel anchors a flame; short-lived flame rises.
          if (life[i] < 55 && this.random() < .58) {
            if (c[up] === MAT.AIR || c[up] === MAT.SMOKE) this.swap(i, up);
            else if (x + dir > 0 && x + dir < w - 1 && c[up + dir] === MAT.AIR) this.swap(i, up + dir);
          }
          continue;
        }
        if (m === MAT.STEAM || m === MAT.SMOKE) {
          if (life[i] > 0) life[i]--;
          if (life[i] === 0) {
            c[i] = m === MAT.STEAM ? MAT.WATER : MAT.AIR;
            continue;
          }
          if (c[up] === MAT.AIR) this.swap(i, up);
          else if (x + dir > 0 && x + dir < w - 1 && c[up + dir] === MAT.AIR) this.swap(i, up + dir);
          else if (x + dir > 0 && x + dir < w - 1 && c[i + dir] === MAT.AIR && this.random() < .6) this.swap(i, i + dir);
        }
      }
    }
  }

  /** Casts resolve through the material grid; visual trails are returned to the renderer. */
  cast(kind, fromX, fromY, toX, toY, power = 1) {
    const dx = toX - fromX, dy = toY - fromY, distance = Math.hypot(dx, dy) || 1;
    const length = Math.min(distance, kind === 'spark' ? 85 : 72);
    const ux = dx / distance, uy = dy / distance;
    const path = [];
    let x = fromX, y = fromY, hit = false;
    // Start past the caster's body; stop at the first material rather than shooting through walls.
    for (let t = 4; t <= length; t += .7) {
      x = fromX + ux * t; y = fromY + uy * t;
      path.push({ x, y });
      const material = this.get(x, y);
      if (material !== MAT.AIR && material !== MAT.SMOKE && material !== MAT.STEAM && material !== MAT.FIRE) {
        hit = true; break;
      }
    }
    if (!path.length) { x = fromX + ux * 4; y = fromY + uy * 4; path.push({ x, y }); }
    const radius = kind === 'burrow' ? 12 * power : kind === 'frost' ? 13 * power : 5 * power;
    const cx = Math.round(x), cy = Math.round(y), r = Math.ceil(radius);
    if (kind === 'spark') {
      const queue = [], seen = new Set();
      const offer = (px, py) => {
        if (!this.inside(px, py)) return;
        const i = py * this.width + px;
        if (seen.has(i)) return;
        const material = this.cells[i];
        if (material === MAT.WATER || material === MAT.ACID || material === MAT.CRYSTAL) { seen.add(i); queue.push(i); }
        if (material === MAT.OIL || material === MAT.WOOD) this.set(px, py, MAT.FIRE, 125);
      };
      for (let yy = cy - 2; yy <= cy + 2; yy++) for (let xx = cx - 2; xx <= cx + 2; xx++) offer(xx, yy);
      for (let head = 0; head < queue.length && head < 1600; head++) {
        const i = queue[head], px = i % this.width, py = Math.floor(i / this.width);
        if (head % 4 === 0) path.push({ x: px, y: py });
        offer(px + 1, py); offer(px - 1, py); offer(px, py + 1); offer(px, py - 1);
      }
      this.emit('lightning', x, y, { conducted: seen.size });
      return { x, y, path, hit, conducted: seen.size };
    }
    let debris = 0;
    for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
      if (ox * ox + oy * oy > radius * radius) continue;
      const px = cx + ox, py = cy + oy, material = this.get(px, py);
      if (!this.inside(px, py)) continue;
      if (kind === 'ember') {
        if (material === MAT.WATER) this.set(px, py, MAT.STEAM, 170);
        else if (material === MAT.ICE) this.set(px, py, MAT.WATER);
        else if (material === MAT.OIL || material === MAT.WOOD) this.set(px, py, MAT.FIRE, 145);
        else if (material === MAT.AIR || material === MAT.SMOKE) this.set(px, py, MAT.FIRE, 35 + Math.floor(this.random() * 25));
      } else if (kind === 'tide') {
        if (material === MAT.FIRE || material === MAT.SMOKE || material === MAT.AIR || material === MAT.STEAM) this.set(px, py, MAT.WATER);
        else if (material === MAT.ACID && this.random() < .6) this.set(px, py, MAT.WATER);
      } else if (kind === 'frost') {
        if (material === MAT.WATER || material === MAT.STEAM) this.set(px, py, MAT.ICE);
        else if (material === MAT.FIRE) this.set(px, py, MAT.AIR);
      } else if (kind === 'burrow') {
        if (material === MAT.STONE || material === MAT.SAND || material === MAT.WOOD || material === MAT.ICE || material === MAT.CRYSTAL) {
          // A few stone grains survive along the upper rim and fall through the
          // ordinary sand rules. Keep the blast center clear for traversal.
          const grain = material === MAT.STONE && oy < -2 &&
            ox * ox + oy * oy > radius * radius * .35 &&
            debris < 16 * power && this.random() < .12;
          this.set(px, py, grain ? MAT.SAND : MAT.AIR);
          if (grain) debris++;
        }
      }
    }
    // Spells produce a physical stream along their unobstructed trajectory.
    if (kind === 'ember' || kind === 'tide') {
      for (let k = 5; k < path.length; k += kind === 'tide' ? 3 : 5) {
        const p = path[k], px = Math.round(p.x), py = Math.round(p.y);
        if (this.get(px, py) === MAT.AIR) this.set(px, py, kind === 'tide' ? MAT.WATER : MAT.FIRE, kind === 'ember' ? 20 : 0);
      }
    }
    this.emit(kind, x, y);
    return { x, y, path, hit };
  }
}
