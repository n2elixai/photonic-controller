// 2D Maxwell solver on a Yee grid (Hz, Ex, Ey), c = 1, lengths in um. One coupler with its bends, light sent in at the left.
// The flat indices of device.js make it agree with the 3D strip in neff and in the splitting at 200 nm.
import { FLAT, LAM, PITCH, W } from './device.js';
import { shape } from './slab.js';
import { Path } from './path.js';
import { sbend } from './device.js';
export const LEAD = 4; const EDGE = 1.6;

/** Grid, material and source for coupler c = { gap, ls, len }. ins = complex amplitudes [top, bottom]. */
export function setup(c, { dx = 0.02, lam = LAM, ins = [[1, 0], [0, 0]], side = 3 } = {}) {
  const ys = c.ys ?? [PITCH / 2, -PITCH / 2], len = c.len + 2 * LEAD, nx = Math.ceil(len / dx / 8) * 8, ny = Math.ceil((ys[0] - ys[1] + 2 * side) / dx / 8) * 8, x0 = -LEAD, y0 = (ys[0] + ys[1]) / 2 - ny * dx / 2, N = nx * ny;
  const per = 4 * Math.ceil(lam / dx / 0.7 / 4), S = lam / dx / per; // time step S*dx; a period is `per` steps
  const s = sbend(c.gap), guides = c.guides ? c.guides(x0, LEAD) : [1, -1].map(up => new Path('', x0, up * PITCH / 2).line(LEAD).arc(10, -up * s.th).arc(10, up * s.th).line(c.ls).arc(10, up * s.th).arc(10, -up * s.th).line(LEAD + 1));
  const ec = FLAT.nc ** 2, eb = FLAT.nb ** 2, cx = new Float32Array(N).fill(S / eb), cy = new Float32Array(N).fill(S / eb), si = new Float32Array(N), d2 = new Float32Array(N).fill(0);
  // centre line per column, then distance to the wall along the normal
  const line = guides.map(p => { const y = new Float64Array(2 * nx + 2), t = new Float64Array(2 * nx + 2); let i = 0, a = p.at(0); for (let u = 1; u <= p.len * 400; u++) { const b = p.at(u / 400); while (i < y.length && x0 + i * dx / 2 <= b.x) { const f = (x0 + i * dx / 2 - a.x) / (b.x - a.x || 1); y[i] = a.y + f * (b.y - a.y); t[i] = Math.tan(a.dir + f * (b.dir - a.dir)); i++; } a = b; } for (; i < y.length; i++) { y[i] = y[i - 1]; t[i] = t[i - 1]; } return { y, t }; });
  const fill = (i2, y) => { let f = 0, n2 = 0; for (const g of line) { const c0 = 1 / Math.sqrt(1 + g.t[i2] ** 2), d = Math.abs(y - g.y[i2]) * c0, q = Math.max(0, Math.min(1, 0.5 - (d - W / 2) / dx)); if (q > 0) { f = q; n2 = c0 * c0; } } return [f, n2]; }; // n2 = share of the wall normal along y
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = i + nx * j, mix = (f, n2) => { const m = f * ec + (1 - f) * eb, h = f / ec + (1 - f) / eb; return n2 * h + (1 - n2) / m; }; // inverse permittivity along the axis whose normal share is n2
    let [f, n] = fill(2 * i + 1, y0 + j * dx); if (f) cx[k] = S * mix(f, 1 - n); [f, n] = fill(2 * i, y0 + (j + 0.5) * dx); if (f) cy[k] = S * mix(f, n); si[k] = fill(2 * i + 1, y0 + (j + 0.5) * dx)[0];
    const e = Math.max(0, 1 - Math.min(i, nx - 1 - i, j, ny - 1 - j) * dx / EDGE); d2[k] = Math.exp(-1.6 * e ** 3 * dx * S * 4);
  }
  const is = Math.round((EDGE + 0.6) / dx), m = shape({ w: W, ...FLAT, lam }), beta = 2 * Math.PI * m.n / lam, om = 2 * Math.PI / lam, src = new Float32Array(4 * ny);
  // a = amplitude at x = 0 (start of the bends); fields at the source column
  for (let j = 0; j < ny; j++) for (let g = 0; g < 2; g++) { const y = y0 + (j + 0.5) * dx - ys[g], h = m.at(y), eps = Math.abs(y) < W / 2 ? ec : eb, [ar, ai] = ins[g];
    const put = (o, amp, x, t) => { const p = -beta * x + om * t, c1 = Math.cos(p), s1 = Math.sin(p); src[4 * j + o] += amp * (ar * c1 - ai * s1); src[4 * j + o + 1] += amp * (ar * s1 + ai * c1); };
    const xs = x0 + is * dx; put(0, S * h * beta / (om * eps), xs, 0); put(2, h, xs - dx / 2, S * dx / 2); } // Ey part for Hz, then Hz part for Ey (times cy later)
  const ramp = 8 * per;
  return { c, ys, nx, ny, N, dx, x0, y0, S, per, is, cx, cy, si, damp: d2, src, ramp, beta, m, lam, guides, steps: Math.ceil((len * 4.6 + 12) / (S * dx) / per) * per + ramp };
}
export const envelope = (n, ramp) => n >= ramp ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * n / ramp);
/** Plain JavaScript stepping: the reference for the GPU. */
export function cpu(g) {
  const { nx, ny, N, cx, cy, damp, src, is, per, ramp, S } = g, H = new Float32Array(N), X = new Float32Array(N), Y = new Float32Array(N); let n = 0;
  return { H, X, Y, get n() { return n; }, run(count) { for (let q = 0; q < count; q++, n++) {
    const e = envelope(n, ramp), a = 2 * Math.PI * (n % per) / per, co = Math.cos(a) * e, sn = Math.sin(a) * e;
    for (let j = 0; j < ny - 1; j++) { const r = nx * j; for (let i = 0; i < nx - 1; i++) { const k = r + i; H[k] = damp[k] * (H[k] + S * (X[k + nx] - X[k] - Y[k + 1] + Y[k])); } H[r + is - 1] += src[4 * j] * co - src[4 * j + 1] * sn; }
    for (let j = 1; j < ny; j++) { const r = nx * j; for (let i = 1; i < nx; i++) { const k = r + i; X[k] = damp[k] * (X[k] + cx[k] * (H[k] - H[k - nx])); Y[k] = damp[k] * (Y[k] - cy[k] * (H[k] - H[k - 1])); } Y[r + is] += cy[r + is] * (src[4 * j + 2] * co - src[4 * j + 3] * sn); }
  } } };
}
/** Two pictures of Hz a quarter period apart -> modal amplitude at column x of the guide centred at yc. */
export function modal(g, h0, h1, x, yc) {
  const i = Math.round((x - g.x0) / g.dx - 0.5), xi = g.x0 + (i + 0.5) * g.dx; let r = 0, m = 0, t = 0;
  for (let j = 0; j < g.ny; j++) { const y = g.y0 + (j + 0.5) * g.dx - yc; if (Math.abs(y) > 3) continue; const h = g.m.at(y), w = h / (Math.abs(y) < W / 2 ? FLAT.nc ** 2 : FLAT.nb ** 2), k = i + g.nx * j; r += w * h0[k]; m -= w * h1[k]; t += w * h; } // h0 = Re, h1 = Re(a e^{i pi/2}) = -Im
  return { re: r / t, im: m / t, x: xi };
}
/** Shares of power: through both outputs, and back along both inputs (left of the source). */
export function readout(g, h0, h1) {
  const p = (x, y) => { const a = modal(g, h0, h1, x, y); return a.re ** 2 + a.im ** 2; }, out = g.c.len + 1.2, [t, b] = g.ys, left = g.x0 + g.is * g.dx - 0.3;
  return { top: p(out, t), bottom: p(out, b), backTop: p(left, t), backBottom: p(left, b) };
}
export const fresh = c => ({ ...c, len: 2 * sbend(c.gap).lx + c.ls });
