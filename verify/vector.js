// Copy of waveguide-lab/src/mode.js (2026-12-25) with `gap`: two equal cores, the mirror plane lies in the middle of the gap.
// odd = false gives the even supermode, odd = true the odd one. Vertical walls only when gap > 0.
// Full-vector mode solver on a Yee grid (Zhu and Brown, Opt. Express 10, 853 (2002)), transverse E form:
//   b2 Ex = k2 ex Ex + Vy(Uy Ex - Ux Ey) + Ux ez^-1 (Vx ex Ex + Vy ey Ey)   and the same with x and y exchanged.
// Core: trapezoid, width w at the base, height h, wall angle a (degrees, 90 = vertical). Lengths in um.
// Half the cross-section is solved. Ey = Ez = 0 on the mirror plane x = 0: the quasi-TE fundamental mode.
// odd = true: Ex changes sign at the mirror plane instead (second TE mode, first TM mode); shift = start the search at this neff.

/** Node positions: even cells of about d inside, d for `near` outside, then growing to `far`. */
function side(from, d, near, far) { const o = []; let p = from, s = d; while (p < far) { p += s; o.push(p); if (p > from + near) s = Math.min(s * 1.2, 0.08); } return o; }
function grid(w, h, d, gap) {
  if (gap) { const p = Math.max(2, Math.round(gap / 2 / d)), n = Math.round(w / d), m = Math.max(2, Math.round(h / d)), up = side(h / 2, h / m, 0.1, 1.5);
    const c = [...[...Array(p + 1)].map((_, i) => i * gap / 2 / p), ...[...Array(n)].map((_, i) => gap / 2 + (i + 1) * w / n)];
    return { x: [...c, ...side(gap / 2 + w, w / n, 0.1, 1.7 + gap / 2 + w)], y: [...up.map(v => -v).reverse(), ...[...Array(m + 1)].map((_, i) => -h / 2 + i * h / m), ...up] }; }
  const n = Math.max(2, Math.round(w / 2 / d)), m = Math.max(2, Math.round(h / d)), core = [...Array(n + 1)].map((_, i) => i * w / 2 / n), up = side(h / 2, h / m, 0.1, 1.5);
  return { x: [...core, ...side(w / 2, w / 2 / n, 0.1, 1.7)], y: [...up.map(v => -v).reverse(), ...[...Array(m + 1)].map((_, i) => -h / 2 + i * h / m), ...up] };
}
const over = (a, b, lo, hi) => Math.max(0, Math.min(b, hi) - Math.max(a, lo));

/** Effective index at one wavelength. Indices: core nc, under nb, above nt. d = cell size in the core. */
export function neff({ gap = 0, w, h, a = 90, nc, nb, nt = nb, lam, d = 0.02, guess, field = false, odd = false, shift }) {
  const { x, y } = grid(w, h, d, gap), nx = x.length - 1, ny = y.length - 1, k2 = (2 * Math.PI / lam) ** 2, cot = 1 / Math.tan(a * Math.PI / 180);
  const dx = i => x[i + 1] - x[i], dy = j => y[j + 1] - y[j], xh = i => i < 0 ? -x[1] / 2 : (x[i] + x[i + 1]) / 2, yh = j => (y[j] + y[j + 1]) / 2, dxn = i => xh(i) - xh(i - 1), dyn = j => yh(j) - yh(j - 1);
  const ec = nc * nc, eb = nb * nb, et = nt * nt, S = 6;
  // average over a cell: along x in series (harmonic) or in parallel, then parallel along y
  const eps = (x0, x1, y0, y1, series) => {
    let sum = 0; const cuts = [y0, ...[-h / 2, h / 2].filter(c => c > y0 + 1e-12 && c < y1 - 1e-12), y1];
    for (let c = 0; c < cuts.length - 1; c++) for (let s = 0; s < S; s++) {
      const t = (cuts[c + 1] - cuts[c]) / S, yy = cuts[c] + (s + 0.5) * t, inside = Math.abs(yy) < h / 2, out = inside ? et : yy < 0 ? eb : et;
      const e = yy > 0 || inside ? et : eb, wall = w / 2 - (yy + h / 2) * cot, f = inside ? (gap ? over(x0, x1, gap / 2, gap / 2 + w) + over(x0, x1, -gap / 2 - w, -gap / 2) : over(x0, x1, -wall, wall)) / (x1 - x0) : 0;
      sum += t * (series ? 1 / (f / ec + (1 - f) / (inside ? e : out)) : f * ec + (1 - f) * (inside ? e : out));
    }
    return sum / (y1 - y0);
  };
  const W = 2 * nx, N = W * (ny + 1), B = 2 * W + 3 > 0 ? W + 3 : 0, at = (c, i, j) => 2 * (i) + c + W * j;   // Ex(i+1/2, j), Ey(i, j+1/2)
  const exT = new Float64Array(nx * (ny + 1)), eyT = exT.slice(), ezT = exT.slice(), q = (i, j) => i + nx * j;
  for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) {
    if (j > 0 && j < ny) { exT[q(i, j)] = eps(x[i], x[i + 1], yh(j - 1), yh(j), true); if (i || odd) ezT[q(i, j)] = eps(xh(i - 1), xh(i), yh(j - 1), yh(j), false); }
    if ((i || odd) && j < ny) eyT[q(i, j)] = eps(xh(i - 1), xh(i), y[j], y[j + 1], false);
  }
  const okx = (i, j) => i >= 0 && i < nx && j > 0 && j < ny, least = odd ? 0 : 1, oky = (i, j) => i >= least && i < nx && j >= 0 && j < ny, okz = (i, j) => i >= least && i < nx && j > 0 && j < ny;
  const L = 2 * B + 1, A = new Float64Array(N * L), add = (r, c, v) => { A[r * L + c - r + B] += v; };
  // f * Ez(i, j) and f * curl(i+1/2, j+1/2) written in Ex, Ey
  const Ez = (r, i, j, f) => { if (!okz(i, j)) return; f /= ezT[q(i, j)];
    add(r, at(0, i, j), f * exT[q(i, j)] / dxn(i)); if (i) add(r, at(0, i - 1, j), -f * exT[q(i - 1, j)] / dxn(i)); else add(r, at(0, 0, j), f * exT[q(0, j)] / dxn(0));
    if (oky(i, j)) add(r, at(1, i, j), f * eyT[q(i, j)] / dyn(j)); if (oky(i, j - 1)) add(r, at(1, i, j - 1), -f * eyT[q(i, j - 1)] / dyn(j)); };
  const Hz = (r, i, j, f) => { // Uy Ex - Ux Ey; odd: mirror image with the opposite sign
    if (i < 0) { i = 0; f = -f; }
    if (okx(i, j + 1)) add(r, at(0, i, j + 1), f / dy(j)); if (okx(i, j)) add(r, at(0, i, j), -f / dy(j));
    if (oky(i + 1, j)) add(r, at(1, i + 1, j), -f / dx(i)); if (oky(i, j)) add(r, at(1, i, j), f / dx(i)); };
  for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) {
    let r = at(0, i, j);
    if (okx(i, j)) { add(r, r, k2 * exT[q(i, j)]); Hz(r, i, j, 1 / dyn(j)); Hz(r, i, j - 1, -1 / dyn(j)); Ez(r, i + 1, j, 1 / dx(i)); Ez(r, i, j, -1 / dx(i)); } else add(r, r, -1e4);
    r = at(1, i, j);
    if (oky(i, j)) { add(r, r, k2 * eyT[q(i, j)]); Hz(r, i, j, -1 / dxn(i)); Hz(r, i - 1, j, 1 / dxn(i)); Ez(r, i, j + 1, 1 / dy(j)); Ez(r, i, j, -1 / dy(j)); } else add(r, r, -1e4);
  }
  // inverse iteration, first with a shift just above the wanted value, then at the value found
  let v = new Float64Array(N), val = k2 * (shift ? shift * shift : guess ? guess * guess * 1.004 : ec * 0.62 + eb * 0.38), res = 1;
  for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) if (okx(i, j)) v[at(0, i, j)] = Math.exp(-(((x[i] - (gap ? (gap + w) / 2 : 0)) / w) ** 2) * 3 - (y[j] / h) ** 2) * (odd ? xh(i) / w : 1);
  for (let round = 0; round < 4 && res > 1e-9; round++) {
    const F = A.slice(), sh = val * (1 + (round ? 1e-7 : 0)); for (let r = 0; r < N; r++) F[r * L + B] -= sh;
    for (let k = 0; k < N; k++) { const p = F[k * L + B], end = Math.min(N - 1, k + B); for (let r = k + 1; r <= end; r++) { const o = r * L + k - r + B; if (!F[o]) continue; const f = F[o] /= p, a0 = r * L - r + B, b0 = k * L - k + B; for (let c = k + 1; c <= end; c++) F[a0 + c] -= f * F[b0 + c]; } }
    for (let it = 0; it < (round ? 3 : 14); it++) {
      const u = v.slice(); for (let r = 0; r < N; r++) { const o = r * L - r + B; let t = u[r]; for (let c = Math.max(0, r - B); c < r; c++) t -= F[o + c] * u[c]; u[r] = t; }
      for (let r = N - 1; r >= 0; r--) { const o = r * L - r + B, end = Math.min(N - 1, r + B); let t = u[r]; for (let c = r + 1; c <= end; c++) t -= F[o + c] * u[c]; u[r] = t / F[r * L + B]; }
      let uv = 0, uu = 0; for (let r = 0; r < N; r++) { uv += u[r] * v[r]; uu += u[r] * u[r]; } val = sh + uv / uu; const s = 1 / Math.sqrt(uu); let e = 0; for (let r = 0; r < N; r++) { const nw = u[r] * s; e = Math.max(e, Math.abs(Math.abs(nw) - Math.abs(v[r]))); v[r] = nw; } res = e; if (e < 1e-9) break;
    }
  }
  if (shift) { let e = 0, t = 0; for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) { const a = v[at(0, i, j)] ** 2 * dx(i), b = v[at(1, i, j)] ** 2 * dxn(i), d = j < ny ? dy(j) : 0; e += a * d; t += (a + b) * d; } return { n: Math.sqrt(Math.max(0, val / k2)), te: e / t, res }; }
  if (field) { const E = []; let top = 0; for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) { const p = v[at(0, i, j)] ** 2; E.push(p); top = Math.max(top, p); } return { n: Math.sqrt(val / k2), x: [...Array(nx)].map((_, i) => xh(i)), y, E: E.map(p => p / top) }; }
  return Math.sqrt(val / k2);
}

