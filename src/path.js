// A guide as a chain of straight pieces and arcs. x to the right, y up, um, radians.
export class Path {
  constructor(id, x, y, dir = 0, w = 0.5) { this.id = id; this.w = w; this.w1 = w; this.segs = []; this.x = x; this.y = y; this.dir = dir; this.len = 0; }
  line(L) { if (L <= 1e-9) return this; this.segs.push({ x: this.x, y: this.y, dir: this.dir, L, s: this.len }); this.x += L * Math.cos(this.dir); this.y += L * Math.sin(this.dir); this.len += L; return this; }
  arc(R, turn) { // turn > 0 is to the left
    const sg = Math.sign(turn), L = R * Math.abs(turn); this.segs.push({ x: this.x, y: this.y, dir: this.dir, L, s: this.len, k: sg / R });
    this.x += R * sg * (Math.sin(this.dir + turn) - Math.sin(this.dir)); this.y -= R * sg * (Math.cos(this.dir + turn) - Math.cos(this.dir)); this.dir += turn; this.len += L; return this;
  }
  at(s) {
    let g = this.segs[0]; for (const q of this.segs) if (q.s <= s) g = q; const u = Math.max(0, Math.min(g.L, s - g.s));
    if (!g.k) return { x: g.x + u * Math.cos(g.dir), y: g.y + u * Math.sin(g.dir), dir: g.dir };
    const d = g.dir + g.k * u; return { x: g.x + (Math.sin(d) - Math.sin(g.dir)) / g.k, y: g.y - (Math.cos(d) - Math.cos(g.dir)) / g.k, dir: d };
  }
  /** Positions along s: chords stay within `sag` of the arc; straight pieces are cut at `step`. */
  stations(sag = 0.0003, step = Infinity) {
    const o = [0]; for (const g of this.segs) { const d = Math.min(step, g.k ? Math.sqrt(8 * sag / Math.abs(g.k)) : Infinity), n = Math.max(1, Math.ceil(g.L / d - 1e-9)); for (let i = 1; i <= n; i++) o.push(g.s + g.L * i / n); } return o;
  }
  width(s) { return this.w + (this.w1 - this.w) * (this.len ? s / this.len : 0); }
  outline(sag) { const a = [], b = []; for (const s of this.stations(sag)) { const p = this.at(s), h = this.width(s) / 2, nx = -Math.sin(p.dir), ny = Math.cos(p.dir); a.push([p.x + nx * h, p.y + ny * h]); b.push([p.x - nx * h, p.y - ny * h]); } return [...a, ...b.reverse()]; }
}
