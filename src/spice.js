// A small circuit solver: node voltages by modified nodal analysis, time steps by backward Euler, bends (transistor, limits of an amplifier) by Newton steps.
// SI units. Node 0 is ground. Parts: { id, t, a, b, ... }
//   R { a, b, v }   C { a, b, v }   I { a, b, v } current v from a to b through the part   V { a, b, v } a is v above b
//   S { a, b, on, r } switch   O { p, n, a, gbw, gain, lo, hi } operational amplifier with one pole, output a held within lo..hi
//   M { d, g, s, k, vt, pol } transistor, square law; n-channel, with pol -1 p-channel (vt then counts from the source down)
export class Net {
  constructor(parts) {
    this.parts = parts; this.of = Object.fromEntries(parts.map(p => [p.id, p])); let top = 0; for (const p of parts) for (const k of ['a', 'b', 'p', 'n', 'd', 'g', 's']) if (Number.isInteger(p[k])) top = Math.max(top, p[k]);
    this.n = top; let m = top; for (const p of parts) if (p.t === 'V' || p.t === 'O') p.row = m++; this.size = m; this.x = new Float64Array(m); this.t = 0; for (const p of parts) if (p.t === 'O') { p.y = 0; p.lim = 0; }
  }
  v(i) { return i ? this.x[i - 1] : 0; }
  /** Current through a part, from a to b (transistor: from drain to source; amplifier: out of its output). */
  i(id) { const p = this.of[id]; switch (p.t) { case 'R': return (this.v(p.a) - this.v(p.b)) / p.v; case 'S': return p.on ? (this.v(p.a) - this.v(p.b)) / p.r : 0; case 'I': return p.v; case 'C': return p.i ?? 0; case 'V': case 'O': return -this.x[p.row]; case 'M': return mos(p, this.v(p.g) - this.v(p.s), this.v(p.d) - this.v(p.s))[0]; } }
  step(dt) {
    const N = this.size, old = this.x.slice(), at = i => i ? old[i - 1] : 0; let x = old.slice(); this.ok = false; /* did the Newton steps come to an end */
    for (let turn = 0; turn < 60; turn++) {
      const A = Array.from({ length: N }, () => new Float64Array(N + 1)), V = i => i ? x[i - 1] : 0, add = (r, c, g) => { if (r && c) A[r - 1][c - 1] += g; }, put = (r, i) => { if (r) A[r - 1][N] += i; }, cond = (a, b, g) => { add(a, a, g); add(b, b, g); add(a, b, -g); add(b, a, -g); };
      for (const p of this.parts) switch (p.t) {
        case 'R': cond(p.a, p.b, 1 / p.v); break;
        case 'S': cond(p.a, p.b, p.on ? 1 / p.r : 1e-12); break;
        case 'C': { const g = p.v / dt, u = at(p.a) - at(p.b); cond(p.a, p.b, g); put(p.a, g * u); put(p.b, -g * u); break; }
        case 'I': put(p.a, -p.v); put(p.b, p.v); break;
        case 'V': add(p.a, p.row + 1, 1); add(p.b, p.row + 1, -1); add(p.row + 1, p.a, 1); add(p.row + 1, p.b, -1); A[p.row][N] += p.v; break;
        case 'O': { // y' = 2 pi gbw (p - n) - y 2 pi gbw / gain
          add(p.a, p.row + 1, 1); add(p.row + 1, p.a, 1); const w = 2 * Math.PI * p.gbw * dt, q = 1 + w / p.gain; if (p.lim) A[p.row][N] += p.lim > 0 ? p.hi : p.lo; else { add(p.row + 1, p.p, -w / q); add(p.row + 1, p.n, w / q); A[p.row][N] += p.y / q; } break; }
        case 'M': { const gs = V(p.g) - V(p.s), ds = V(p.d) - V(p.s), [i, gm, go] = mos(p, gs, ds), rest = i - gm * gs - go * ds; add(p.d, p.g, gm); add(p.d, p.s, -gm - go); add(p.d, p.d, go); add(p.s, p.g, -gm); add(p.s, p.s, gm + go); add(p.s, p.d, -go); put(p.d, -rest); put(p.s, rest); break; }
      }
      for (let i = 0; i < this.n; i++) A[i][i] += 1e-12; const z = solve(A, N), hard = this.parts.some(p => p.t === 'M'); let far = 0, turned = false;
      for (let i = 0; i < N; i++) { let d = z[i] - x[i]; if (i < this.n) { far = Math.max(far, Math.abs(d)); if (hard) d = Math.max(-0.5, Math.min(0.5, d)); } x[i] += d; }
      for (const p of this.parts) if (p.t === 'O') { const u = i => i ? z[i - 1] : 0, w = 2 * Math.PI * p.gbw * dt, y = (p.y + w * (u(p.p) - u(p.n))) / (1 + w / p.gain), lim = y > p.hi ? 1 : y < p.lo ? -1 : 0; if (lim !== p.lim) { p.lim = lim; turned = true; } }
      if (far < 1e-9 && !turned) { this.ok = true; break; }
    }
    this.x = x; this.t += dt; for (const p of this.parts) { if (p.t === 'O') p.y = this.v(p.a); if (p.t === 'C') p.i = p.v * (this.v(p.a) - this.v(p.b) - at(p.a) + at(p.b)) / dt; } return this;
  }
}
/** Current and its slopes against gate and drain voltage. */
export function mos({ k, vt, pol = 1 }, gs, ds) { if (pol < 0) { const [i, gm, go] = mos({ k, vt }, -gs, -ds); return [-i, gm, go]; } if (ds < 0) { const [i, gm, go] = mos({ k, vt }, gs - ds, -ds); return [-i, -gm, gm + go]; } const o = gs - vt; if (o <= 0) return [1e-9 * ds, 0, 1e-9]; if (ds < o) return [k * (o * ds - ds * ds / 2) + 1e-9 * ds, k * ds, k * (o - ds) + 1e-9]; return [k * o * o / 2 + 1e-9 * ds, k * o, 1e-9]; }
export function solve(A, N) {
  for (let c = 0; c < N; c++) { let b = c; for (let r = c + 1; r < N; r++) if (Math.abs(A[r][c]) > Math.abs(A[b][c])) b = r; [A[c], A[b]] = [A[b], A[c]]; const q = A[c][c]; if (!q) throw new Error('singular'); for (let r = c + 1; r < N; r++) { const f = A[r][c] / q; if (f) for (let j = c; j <= N; j++) A[r][j] -= f * A[c][j]; } }
  const x = new Float64Array(N); for (let r = N - 1; r >= 0; r--) { let s = A[r][N]; for (let c = r + 1; c < N; c++) s -= A[r][c] * x[c]; x[r] = s / A[r][r]; } return x;
}
