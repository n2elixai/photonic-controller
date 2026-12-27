// Numbers of the parts. 500 x 220 nm silicon strip in oxide, 1550 nm. Lengths in um.
export const W = 0.5, LAM = 1.55, R = 5, RS = 10, PITCH = 8;
// supermode splitting neff(even) - neff(odd) against the gap: 3D vector solver, verify/coupler.mjs
const GAP = [0.2, 0.3, 0.4, 0.6], DN = [0.020495, 0.008517, 0.003593, 0.000653];
// and how its logarithm changes with the wavelength, x = lam - LAM: SA x + SB x^2, same solver with the dispersion of silicon and oxide (verify/coupler_colour.mjs), solved from 1.5 to 1.6
const SA = [4.994, 6.065, 7.147, 9.314], SB = [-1.94, -2.52, -3.13, -4.35];
/** lam other than LAM: the splitting at that wavelength. The drawing always uses LAM. */
export function splitting(g, lam = LAM) { let i = 0; while (i < GAP.length - 2 && g > GAP[i + 1]) i++; const t = (g - GAP[i]) / (GAP[i + 1] - GAP[i]); const v = Math.exp(Math.log(DN[i]) * (1 - t) + Math.log(DN[i + 1]) * t); if (lam === LAM) return v;
  const x = Math.max(-0.05, Math.min(0.05, lam - LAM)), e = j => (SA[j] + SB[j] * x) * x; return v * Math.exp(e(i) * (1 - t) + e(i + 1) * t); }
// flat model for the magnifier: core and cladding index chosen so that neff and the splitting agree with 3D (verify/calibrate.mjs)
export const FLAT = { nc: 2.8379, nb: 1.1586 };

/** S-bend from half pitch to half gap: two arcs of radius RS. */
export function sbend(gap) { const h = (PITCH - gap - W) / 2, th = Math.acos(1 - h / (2 * RS)); return { h, th, lx: 2 * RS * Math.sin(th), len: 2 * RS * th }; }
/** Coupling phase gathered from the start of the coupler up to x (x along the chip). Power across = sin^2 of the whole. */
export function couplingPhase(c, x, lam = LAM) {
  const s = sbend(c.gap), q = Math.PI / lam, total = 2 * s.lx + c.ls;
  const at = u => { // u = distance along x from the parallel part, into the bend
    const th = Math.asin(Math.min(1, u / RS)), up = u <= s.lx / 2 ? RS * (1 - Math.cos(th)) : s.h - RS * (1 - Math.sqrt(1 - ((s.lx - u) / RS) ** 2)); return q * splitting(c.gap + 2 * up, lam); };
  const bend = u => { let t = 0; const n = 60, d = Math.max(0, Math.min(u, s.lx)) / n; for (let i = 0; i < n; i++) t += at((i + 0.5) * d) * d; return t; };
  const full = bend(s.lx); if (x <= s.lx) return full - bend(s.lx - x);
  if (x <= s.lx + c.ls) return full + q * splitting(c.gap, lam) * (x - s.lx);
  return full + q * splitting(c.gap, lam) * c.ls + bend(Math.min(x, total) - s.lx - c.ls);
}
/** Gap and straight length for a wanted share k (0..1) to the other arm. */
export function coupler(k) {
  if (k < 1e-6) return { gap: 1.5, ls: 1 };
  const want = Math.asin(Math.sqrt(Math.min(1, k)));
  for (const gap of [0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.6]) { const bends = couplingPhase({ gap, ls: 0 }, 1e3), ls = (want - bends) / (Math.PI / LAM * splitting(gap)); if (ls >= 0) return { gap, ls }; }
  return { gap: 0.6, ls: 0 };
}
