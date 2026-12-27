// A circuit that runs in time beside the loop on the chip. Same parts and rules as spice.js, but second order (two stages, L-stable), so an oscillation keeps its height,
// and with steps that halve themselves where something happens. Without transistors a step is one product with a stored matrix; transistors add a small Newton solution for their currents.
import { mos, solve } from './spice.js';
const G = 1 - Math.SQRT1_2, G0 = 1e-3, FINE = 2.5e-10;
/** A wave is { t, v }: values at t = 0..1 of the piece of time, straight in between. */
export const flat = v => ({ t: [0, 1], v: [v, v] }), ramp = (a, b) => ({ t: [0, 1], v: [a, b] });
export const low = w => Math.min(...w.v), high = w => Math.max(...w.v);
/** Mean of the square. */
export const square = w => { let s = 0; for (let i = 1; i < w.t.length; i++) { const a = w.v[i - 1], b = w.v[i]; s += (w.t[i] - w.t[i - 1]) * (a * a + a * b + b * b) / 3; } return s; };
export class Live {
  /** net: solved at rest (Net); out: node; probe: a second node to record. */
  constructor(net, out, probe = null) {
    this.net = net; this.node = out; this.probe = probe; this.x = Float64Array.from(net.x); const of = t => net.parts.filter(p => p.t === t); this.C = of('C'); this.O = of('O'); this.M = of('M'); this.src = net.of.in ?? null; this.S = [...of('V'), ...of('I')];
    this.lim = this.O.map(p => p.lim); this.y = Float64Array.from([...this.C.map(p => net.v(p.a) - net.v(p.b)), ...this.O.map(p => net.v(p.a))]); this.j = new Float64Array(this.M.length); this.swing = this.y.map(() => 0); this.k = 0; this.steps = 0; this.open = false; /* the switch of the ADC */ this.store = new Map();
    this.M.forEach((p, m) => { const ds = this.at(p.d) - this.at(p.s); this.j[m] = mos(p, this.at(p.g) - this.at(p.s), ds)[0] - G0 * ds; });
  }
  at(i) { return i ? this.x[i - 1] : 0; }
  get out() { return this.at(this.node); }
  /** Stored matrix for a stage of length h with the present limits. */
  matrix(h) {
    let c = this.open ? 1 : 0; for (const l of this.lim) c = c * 3 + l + 1; let row = this.store.get(h); if (!row) { if (this.store.size > 60) this.store.clear(); this.store.set(h, row = new Map()); } let q = row.get(c); if (q) return q; const { size: N, n, parts } = this.net, A = Array.from({ length: N }, () => new Float64Array(N)), add = (r, c, g) => { if (r && c) A[r - 1][c - 1] += g; }, cond = (a, b, g) => { add(a, a, g); add(b, b, g); add(a, b, -g); add(b, a, -g); };
    for (const p of parts) switch (p.t) { case 'R': cond(p.a, p.b, 1 / (p.sw && this.open ? 1e15 : p.v)); break; case 'C': cond(p.a, p.b, p.v / h); break; case 'V': add(p.a, p.row + 1, 1); add(p.b, p.row + 1, -1); add(p.row + 1, p.a, 1); add(p.row + 1, p.b, -1); break; case 'M': cond(p.d, p.s, G0); break; case 'O': { add(p.a, p.row + 1, 1); add(p.row + 1, p.a, 1); const w = 2 * Math.PI * p.gbw * h, d = 1 + w / p.gain; if (!this.lim[this.O.indexOf(p)]) { add(p.row + 1, p.p, -w / d); add(p.row + 1, p.n, w / d); } } }
    for (let i = 0; i < n; i++) A[i][i] += 1e-12; const I = new Float64Array(N * N); for (let c = 0; c < N; c++) { const x = solve(A.map((r, i) => { const o = new Float64Array(N + 1); o.set(r); o[N] = i === c ? 1 : 0; return o; }), N); for (let r = 0; r < N; r++) I[r * N + c] = x[r]; }
    const g = (r, c) => r && c ? I[(r - 1) * N + c - 1] : 0, W = this.M.map(p => Float64Array.from({ length: N }, (_, r) => g(r + 1, p.s) - g(r + 1, p.d))); q = { I, W }; row.set(c, q); return q;
  }
  /** One implicit stage of length h from the states y; fills x, gives the new states or null if it does not close. */
  stage(h, y) {
    const { size: N } = this.net, nc = this.C.length, x = this.x, V = i => i ? x[i - 1] : 0, b = this.b ??= new Float64Array(N);
    for (let turn = 0; turn < 12; turn++) {
      const { I, W } = this.matrix(h); b.fill(0); for (const p of this.S) if (p.t === 'V') b[p.row] = p.v; else { if (p.a) b[p.a - 1] -= p.v; if (p.b) b[p.b - 1] += p.v; } for (let i = 0; i < nc; i++) { const p = this.C[i], q = p.v / h * y[i]; if (p.a) b[p.a - 1] += q; if (p.b) b[p.b - 1] -= q; }
      this.O.forEach((p, i) => { b[p.row] = this.lim[i] > 0 ? p.hi : this.lim[i] < 0 ? p.lo : y[nc + i] / (1 + 2 * Math.PI * p.gbw * h / p.gain); }); for (let r = 0, o = 0; r < N; r++, o += N) { let s = 0; for (let c = 0; c < N; c++) s += I[o + c] * b[c]; x[r] = s; }
      if (W.length && !this.currents(W)) return null;
      let turned = false; this.O.forEach((p, i) => { const w = 2 * Math.PI * p.gbw * h, u = (y[nc + i] + w * (V(p.p) - V(p.n))) / (1 + w / p.gain), l = u > p.hi ? 1 : u < p.lo ? -1 : 0; if (l !== this.lim[i]) { this.lim[i] = l; turned = true; } }); if (turned) continue;
      const o = new Float64Array(y.length); for (let i = 0; i < nc; i++) o[i] = V(this.C[i].a) - V(this.C[i].b); this.O.forEach((p, i) => { o[nc + i] = V(p.a); }); return o;
    }
    return null;
  }
  /** Transistor currents that fit the voltages they cause. */
  currents(W) {
    const m = W.length, x = this.x, V = i => i ? x[i - 1] : 0, w = (r, i) => i ? W[r][i - 1] : 0, move = (r, d) => { const q = W[r]; for (let i = 0; i < x.length; i++) x[i] += q[i] * d; }; for (let r = 0; r < m; r++) move(r, this.j[r]);
    for (let turn = 0; turn < 60; turn++) {
      const A = Array.from({ length: m }, () => new Float64Array(m + 1)); this.M.forEach((p, r) => { const gs = V(p.g) - V(p.s), ds = V(p.d) - V(p.s), [i, gm, go] = mos(p, gs, ds); for (let c = 0; c < m; c++) A[r][c] = (r === c ? 1 : 0) - gm * (w(c, p.g) - w(c, p.s)) - (go - G0) * (w(c, p.d) - w(c, p.s)); A[r][m] = i - G0 * ds - this.j[r]; });
      const d = solve(A, m); let big = 0; for (const p of this.M) { let g = 0, e = 0; for (let c = 0; c < m; c++) { g += d[c] * (w(c, p.g) - w(c, p.s)); e += d[c] * (w(c, p.d) - w(c, p.s)); } big = Math.max(big, Math.abs(g), Math.abs(e)); } const f = big > 0.5 ? 0.5 / big : 1; let far = 0; for (let c = 0; c < m; c++) { this.j[c] += d[c] * f; move(c, d[c] * f); far = Math.max(far, Math.abs(d[c]) - 1e-7 * Math.abs(this.j[c])); } if (f === 1 && (far < 1e-11 || big < 1e-10)) return true;
    }
    return false;
  }
  /** Goes on for `time` seconds; wave: of the source `in` (null: the sources stay). Gives the wave of the output, w.p that of the probe. */
  run(time, wave = null) {
    const deep = Math.max(0, Math.min(20, Math.ceil(Math.log2(time / FINE)))), full = 2 ** deep, ny = this.y.length, o = { t: [0], v: [this.out] }, lo = Float64Array.from(this.y), hi = Float64Array.from(this.y); if (this.probe !== null) o.p = [this.at(this.probe)]; let pos = 0, q = 0, k = Math.min(this.k, deep), y = this.y, b = null;
    const input = t => { let i = q; while (i < wave.t.length - 2 && wave.t[i + 1] < t) i++; return wave.v[i] + (wave.v[i + 1] - wave.v[i]) * (t - wave.t[i]) / (wave.t[i + 1] - wave.t[i]); };
    while (pos < full) {
      if (wave) { while (q < wave.t.length - 2 && wave.t[q + 1] <= pos / full) q++; while (k < deep && wave.t[q + 1] < (pos + full / 2 ** k) / full) k++; } const len = full / 2 ** k, h = time / 2 ** k, lim = this.lim.slice(), j = this.j.slice(), x = this.x.slice(); let bad = 0, z = null; this.steps++;
      if (wave) this.src.v = input((pos + G * len) / full); const a = this.stage(G * h, y); if (a) { b = new Float64Array(ny); for (let i = 0; i < ny; i++) b[i] = y[i] + (1 - G) / G * (a[i] - y[i]); this.O.forEach((p, i) => { i += ny - this.O.length; b[i] = Math.max(p.lo, Math.min(p.hi, b[i])); }); if (wave) this.src.v = input((pos + len) / full); z = this.stage(G * h, b); if (z) for (let i = 0; i < ny; i++) bad = Math.max(bad, Math.abs(z[i] - b[i] - a[i] + y[i]) / (2e-4 + 0.01 * Math.max(this.swing[i], hi[i] - lo[i]))); }
      if ((!z || bad > 1) && k < deep) { this.lim = lim; this.j = j; this.x = x; k++; continue; } if (!z || !Number.isFinite(this.out)) throw new Error('singular');
      y = z; pos += len; for (let i = 0; i < ny; i++) { if (y[i] < lo[i]) lo[i] = y[i]; if (y[i] > hi[i]) hi[i] = y[i]; } o.t.push(pos / full); o.v.push(this.out); if (o.p) o.p.push(this.at(this.probe)); if (bad < 0.12 && k && pos % (2 * len) === 0) k--;
    }
    if (wave) this.src.v = wave.v.at(-1); this.y = y; this.k = k; for (let i = 0; i < ny; i++) this.swing[i] = Math.max(hi[i] - lo[i], 0.7 * this.swing[i]); return o;
  }
}
