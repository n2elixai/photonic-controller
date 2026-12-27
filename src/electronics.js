// The four electronic blocks between chip and processor as real circuits, solved by spice.js. The closed loop (loop.js) uses their behaviour; both take the same values, so a change made in a circuit reaches the chip.
// Everything here is a textbook design with assumed values, not a product.
import { Net } from './spice.js';
/** GBW in Hz, capacitances in F, resistances in ohm, k in A/V2. */
export const PARTS = { gbw: 100e6, gain: 1e5, cin: 5e-12, cs: 5e-12, ron: 100, tacq: 0.5e-6, tbit: 50e-9, r: 10e3, cl: 20e-12, gbwd: 10e6, r1: 10e3, k: 0.1, vt: 0.7 };
/** Capacitor over the feedback resistor that gives the amplifier its bandwidth. rf: kOhm, bw: MHz. */
export const cf = ({ rf, bw }) => 1 / (2 * Math.PI * rf * 1e3 * bw * 1e6);
const trace = (net, end, n, f) => { const o = [f(net)]; for (let i = 0; i < n; i++) { net.step(end / n); o.push(f(net)); } return o; };
/** Time from 10 to 90 % of the change. */
export const rise = (pts, k = 'out') => { const a = pts[0][k], b = pts.at(-1)[k], at = q => { const i = pts.findIndex(p => (p[k] - a) / (b - a) >= q); if (i < 1) return 0; const u = (pts[i - 1][k] - a) / (b - a), v = (pts[i][k] - a) / (b - a); return pts[i - 1].t + (pts[i].t - pts[i - 1].t) * (q - u) / (v - u); }; return Math.abs(b - a) < 1e-9 ? 0 : at(0.9) - at(0.1); };

/** Transimpedance amplifier. Nodes: 1 sensor and inverting input, 2 output. The sensor draws its current out of node 1. */
export function tia(p, amps, from = 0, n = 400) {
  const net = new Net([{ id: 'pd', t: 'I', a: 1, b: 0, v: from }, { id: 'cin', t: 'C', a: 1, b: 0, v: PARTS.cin }, { id: 'rf', t: 'R', a: 2, b: 1, v: p.rf * 1e3 }, { id: 'cf', t: 'C', a: 2, b: 1, v: cf(p) }, { id: 'op', t: 'O', p: 0, n: 1, a: 2, gbw: PARTS.gbw, gain: PARTS.gain, lo: 0, hi: p.vdd }]);
  const end = 1.6 / p.bw * 1e-6; for (let i = 0; i < 300; i++) net.step(end / 20); net.t = 0; net.of.pd.v = amps; const pts = trace(net, end, n, q => ({ t: q.t, in: q.v(1), out: q.v(2) })); for (let i = 0; i < 200; i++) net.step(end / 20); return { pts, out: net.v(2), in: net.v(1), i: net.i('rf'), rise: rise(pts), full: net.of.op.lim > 0 };
}
/** Share of a voltage step that reaches the capacitor while the switch is closed. rs: source resistance, kOhm. */
export const acquired = rs => 1 - Math.exp(-PARTS.tacq / ((rs * 1e3 + PARTS.ron) * PARTS.cs));
/** Successive approximation converter: the switch and the capacitor are solved, comparator and logic are exact. held: voltage left on the capacitor. */
export function sar(p, volts, held = 0, n = 60) {
  const net = new Net([{ id: 'vin', t: 'V', a: 1, b: 0, v: volts }, { id: 'rs', t: 'R', a: 1, b: 2, v: p.rs * 1e3 }, { id: 'sw', t: 'S', a: 2, b: 3, on: true, r: PARTS.ron }, { id: 'cs', t: 'C', a: 3, b: 0, v: PARTS.cs }]);
  net.x[2] = held; const tau = (p.rs * 1e3 + PARTS.ron) * PARTS.cs, pts = [{ t: 0, cap: held, dac: null }], f = Math.min(1, PARTS.tacq / tau / 12); let t = 0; for (let i = 1; i <= n; i++) { const to = PARTS.tacq * (i / n) ** (1 + 2 * (1 - f)); /* finer at the start */ for (let j = 0; j < 8; j++) net.step((to - t) / 8); t = to; pts.push({ t, cap: net.v(3), dac: null }); }
  net.of.sw.on = false; const cap = net.v(3), top = 2 ** p.abits - 1, steps = []; let code = 0;
  for (let b = p.abits - 1; b >= 0; b--) { const tryit = code + 2 ** b, dac = (tryit - 0.5) / top * p.vdd, one = cap >= dac; steps.push({ bit: b, dac, one }); if (one) code = tryit; pts.push({ t, cap, dac }); t += PARTS.tbit; pts.push({ t, cap, dac }); }
  return { pts, steps, cap, code, volts: code / top * p.vdd, lsb: p.vdd / top, time: t };
}
/** Number that stands for a voltage. */
export const codeOf = (v, bits, vdd) => Math.round(Math.max(0, Math.min(1, v / vdd)) * (2 ** bits - 1));
/** R-2R ladder and follower. Nodes 1..bits along the ladder (1 = lowest bit), then the output. The reference is a little above the supply so that all ones give vdd. */
export function ladder(p, code, from = 0, n = 200) {
  const N = p.dbits, ref = p.vdd * 2 ** N / (2 ** N - 1), on = (c, b) => Math.floor(c / 2 ** b) % 2, parts = [{ id: 'end', t: 'R', a: 1, b: 0, v: 2 * PARTS.r }]; for (let b = 0; b < N; b++) { parts.push({ id: 'v' + b, t: 'V', a: N + 2 + b, b: 0, v: on(from, b) * ref }, { id: 'leg' + b, t: 'R', a: N + 2 + b, b: b + 1, v: 2 * PARTS.r }); if (b) parts.push({ id: 'r' + b, t: 'R', a: b, b: b + 1, v: PARTS.r }); }
  parts.push({ id: 'cl', t: 'C', a: N, b: 0, v: PARTS.cl }, { id: 'op', t: 'O', p: N, n: N + 1, a: N + 1, gbw: PARTS.gbwd, gain: PARTS.gain, lo: 0, hi: p.vdd + 0.3 }); const net = new Net(parts), end = 2.5e-6; for (let i = 0; i < 40; i++) net.step(end / 10); net.t = 0;
  for (let b = 0; b < N; b++) net.of['v' + b].v = on(code, b) * ref; const pts = trace(net, end, n, q => ({ t: q.t, in: q.v(N), out: q.v(N + 1) })); for (let i = 0; i < 40; i++) net.step(end / 10); const to = net.v(N + 1), lsb = p.vdd / (2 ** N - 1);
  let k = pts.length; while (k > 0 && Math.abs(pts[k - 1].out - to) <= lsb / 2) k--; return { pts, out: to, nodes: Array.from({ length: N }, (_, b) => net.v(b + 1)), legs: Array.from({ length: N }, (_, b) => net.i('leg' + b)), bits: Array.from({ length: N }, (_, b) => on(code, b)), ref, lsb, settle: pts[Math.min(k, pts.length - 1)].t };
}
/** Highest voltage that the driver can give: the gate cannot go above the supply. rh: kOhm. */
export function ceiling(vs, gain, rh) { let lo = 0, hi = vs; for (let i = 0; i < 60; i++) { const v = (lo + hi) / 2, i1 = v / (rh * 1e3) + v / (gain * PARTS.r1); v + PARTS.vt + Math.sqrt(2 * i1 / PARTS.k) < vs ? lo = v : hi = v; } return lo; }
/** Supply that a gain needs to pass vdd in full, in the usual steps. */
export const supply = (gain, vdd, rh) => [5, 9, 12, 15, 24].find(v => ceiling(v, gain, rh) >= gain * vdd) ?? 24;
/** Heater driver: amplifier and transistor as a follower with gain. Nodes: 1 input, 2 supply, 3 gate, 4 heater, 5 feedback. */
export function driver(p, volts, from = 0, n = 300) {
  const r2 = Math.max(1, (p.gain - 1) * PARTS.r1), net = new Net([{ id: 'vin', t: 'V', a: 1, b: 0, v: from }, { id: 'vs', t: 'V', a: 2, b: 0, v: p.vs }, { id: 'op', t: 'O', p: 1, n: 5, a: 3, gbw: PARTS.gbwd, gain: PARTS.gain, lo: 0, hi: p.vs }, { id: 'm', t: 'M', d: 2, g: 3, s: 4, k: PARTS.k, vt: PARTS.vt }, { id: 'rh', t: 'R', a: 4, b: 0, v: p.rh * 1e3 }, { id: 'r2', t: 'R', a: 4, b: 5, v: r2 }, { id: 'r1', t: 'R', a: 5, b: 0, v: PARTS.r1 }]);
  const end = 1e-6 * p.gain; for (let i = 0; i < 200; i++) net.step(end / 60); net.t = 0; net.of.vin.v = volts; const pts = trace(net, end, n, q => ({ t: q.t, in: q.v(1), out: q.v(4) })); for (let i = 0; i < 200; i++) net.step(end / 60); const v = net.v(4), i = net.i('rh');
  return { pts, out: v, gate: net.v(3), back: net.v(5), i, heat: v * i, lost: (p.vs - v) * net.i('m'), r2: r2 < 2 ? 0 : r2, rise: rise(pts), full: net.of.op.lim > 0 };
}
