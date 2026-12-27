// Light on the drawn chip: every way through the couplers is one contribution (amplitude, phase, arrival). Convention exp(+i w t).
import { couplingPhase, LAM } from './device.js';
import { ringWave } from './ring.js';
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], pol = (r, p) => [r * Math.cos(p), r * Math.sin(p)];
/** vary: the share of a coupler changes with the wavelength; otherwise it stays as at 1550 nm.
 * Stations of each guide with contributions { a: [re, im] without the fast part, t: optical arrival length / ng, ph: fast phase }. */
export function wave(lay, { lam = LAM, neff = 2.44, ng = 4.2, loss = 2, vary = false } = {}) {
  if (lay.ring) return ringWave(lay, { lam, neff, ng, loss, vary });
  const beta = 2 * Math.PI * (ng / lam - (ng - neff) / LAM), al = loss * 1e-4 * Math.LN10 / 20, o = [];
  const run = (path, ins, { heat, cross } = {}) => { // ins: [[a, phase, dist, share of the heater passed]]
    const st = path.stations(0.005, 0.5).map(s => ({ s, c: ins.map(([a, ph, d, w = 0]) => { let f = -beta * s, h = w; if (heat) { const q = Math.max(0, Math.min(1, (s - heat.at) / heat.L)); h += q; f -= heat.phi * Math.PI / 180 * q; } const g = Math.exp(-al * s); return { a: mul(cross ? cross(s, path) : [1, 0], [a[0] * g, a[1] * g]), ph: ph + f, d: d + s, h }; }) }));
    o.push({ path, st }); return st.at(-1).c.map(q => [q.a, q.ph, q.d, q.h]);
  };
  const tin = lay.by.IN, lead = lay.by.LEAD, zero = [];
  const first = run(lead, run(tin, [[[1, 0], 0, 0]])); let top = lay.net.inPort ? zero : first, bot = lay.net.inPort ? first : zero;
  lay.couplers.forEach((c, i) => {
    const A = lay.by[c.id + '.top'], B = lay.by[c.id + '.bot'], x0 = c.x, th = (s, p) => couplingPhase(c, p.at(s).x - x0, vary ? lam : LAM), g = Math.pow(10, -c.loss / 20);
    const both = [...top.map(q => [q, 1]), ...bot.map(q => [q, 0])], ins = both.map(b => b[0]);
    const go = (path, isTop) => { const n = o.length, r = run(path, ins); o[n].st.forEach(z => { const t = th(z.s, path), cc = Math.cos(t), ss = Math.sin(t); z.c.forEach((q, j) => { q.a = mul(both[j][1] === isTop ? [cc, 0] : [0, -ss], q.a); }); }); const e = o[n].st.at(-1).c; e.forEach(q => { q.a = [q.a[0] * g, q.a[1] * g]; }); return e.map(q => [q.a, q.ph, q.d, q.h]); };
    const T = go(A, 1), B2 = go(B, 0); top = T; bot = B2;
    for (const a of lay.arms.filter(q => q.stage === i)) { const h = a.hs && { phi: a.phi, at: a.hs[0], L: a.hs[1] }, e = run(a.path, a.j ? bot : top, { heat: h }); a.j ? bot = e : top = e; }
  });
  const ends = [top, bot].map((q, j) => run(lay.outs[j].path, q)); // tapers run inwards from the facet: draw them reversed
  ends.forEach((q, j) => { const p = lay.by['EDGE' + (j + 1)]; if (p) o.push({ path: p, st: p.stations(0.005, 0.5).map(s => ({ s, c: q.map(([a, ph, d, h]) => ({ a, ph: ph - beta * (p.len - s), d: d + p.len - s, h })) })) }); });
  return { guides: o, beta, ng, ends: ends.map(e => e.map(([a, ph, d, h]) => ({ a, ph, d, h }))), power: ends.map(total) };
}
/** Power of several contributions together. */
export function total(q) { let r = 0, i = 0; for (const e of q) { const [a, ph] = Array.isArray(e) ? e : [e.a, e.ph], z = mul(a, pol(1, ph)); r += z[0]; i += z[1]; } return r * r + i * i; }
