// Circuits that the user draws. A circuit is { parts: [{ t, x, y, r, f, v, n }], wires: [[x0, y0, x1, y1]] } on a grid; what touches is connected, wires that only cross are not.
// The four ready circuits exist here as drawings too. A changed one runs in time beside the loop on the chip (live.js).
import { Net } from './spice.js'; import { Live, low, high, flat } from './live.js'; import { PARTS, cf, rise } from './electronics.js';
/** What can be set in a transistor: k in A/V2 (current = k/2 x (gate voltage above the threshold)2), vt the threshold in V. */
export const REACH = { k: [1e-5, 10], vt: [0.05, 5] };
/** Pins of a part before turning, in grid steps. fixed: belongs to the block and cannot be removed. */
export const TYPES = {
  R: { pins: { a: [0, 0], b: [4, 0] }, v: 1e4, unit: 'Ω' }, C: { pins: { a: [0, 0], b: [4, 0] }, v: 1e-11, unit: 'F' }, M: { pins: { g: [0, 0], d: [3, -2], s: [3, 2] }, k: PARTS.k, vt: PARTS.vt }, P: { pins: { g: [0, 0], s: [3, -2], d: [3, 2] }, k: PARTS.k, vt: PARTS.vt }, O: { pins: { n: [0, -1], p: [0, 1], a: [5, 0] } }, gnd: { pins: { a: [0, 0] } }, vdd: { pins: { a: [0, 0] } },
  in: { pins: { a: [0, 0] }, fixed: true }, out: { pins: { a: [0, 0] }, fixed: true }, bit: { pins: { a: [0, 0] }, fixed: true }, sw: { pins: { a: [0, 0], b: [4, 0] }, fixed: true }, rh: { pins: { a: [0, 0], b: [4, 0] }, fixed: true }
};
export const SIZE = { tia: [50, 24], adc: [50, 24], dac: [70, 24], drv: [50, 24] };
/** Offset after flipping and turning by quarter turns. */
export const turn = ([x, y], { r = 0, f = 0 }) => { if (f) y = -y; for (let i = 0; i < r; i++) [x, y] = [-y, x]; return [x, y]; };
export const pinsOf = p => Object.fromEntries(Object.entries(TYPES[p.t].pins).map(([k, q]) => { const [x, y] = turn(q, p); return [k, [p.x + x, p.y + y]]; }));
const P = (t, x, y, o = {}) => ({ t, x, y, r: 0, f: 0, ...o }), path = (...q) => q.slice(1).map((b, i) => [...q[i], ...b]);
/** The ready circuit as a drawing, with the present settings. */
export function ready(kind, p) {
  if (kind === 'tia') return { parts: [P('in', 10, 14), P('C', 16, 14, { r: 1, v: PARTS.cin }), P('gnd', 16, 18), P('O', 24, 15), P('gnd', 23, 18), P('R', 25, 5, { v: p.rf * 1e3 }), P('C', 25, 9, { v: cf(p) }), P('out', 40, 15)], wires: [...path([10, 14], [24, 14]), ...path([24, 16], [23, 16], [23, 18]), ...path([21, 14], [21, 5], [25, 5]), ...path([29, 5], [33, 5], [33, 15]), ...path([21, 9], [25, 9]), ...path([29, 9], [33, 9]), ...path([29, 15], [40, 15])] };
  if (kind === 'adc') return { parts: [P('in', 6, 10), P('R', 10, 10, { v: p.rs * 1e3 }), P('sw', 18, 10), P('C', 28, 10, { r: 1, v: PARTS.cs }), P('gnd', 28, 14), P('out', 38, 10)], wires: [...path([6, 10], [10, 10]), ...path([14, 10], [18, 10]), ...path([22, 10], [38, 10])] };
  if (kind === 'dac') { const N = p.dbits, x = i => 6 + 4 * i, e = x(N - 1), o = [P('gnd', 2, 8), P('R', 2, 8, { v: 2 * PARTS.r })]; for (let i = 0; i < N; i++) { o.push(P('R', x(i), 8, { r: 1, v: 2 * PARTS.r }), P('bit', x(i), 12, { n: i })); if (i) o.push(P('R', x(i - 1), 8, { v: PARTS.r })); } o.push(P('C', e + 4, 8, { r: 1, v: PARTS.cl }), P('gnd', e + 4, 12), P('O', e + 7, 9, { f: 1 }), P('out', e + 15, 9)); return { parts: o, wires: [...path([e, 8], [e + 7, 8]), ...path([e + 7, 10], [e + 7, 14], [e + 13, 14], [e + 13, 9]), ...path([e + 12, 9], [e + 15, 9])] }; }
  return { parts: [P('in', 5, 9), P('O', 12, 10, { f: 1 }), P('M', 23, 10, { k: PARTS.k, vt: PARTS.vt }), P('vdd', 26, 5), P('R', 20, 15, { v: Math.max(1, (p.gain - 1) * PARTS.r1) }), P('R', 17, 15, { r: 1, v: PARTS.r1 }), P('gnd', 17, 19), P('rh', 33, 15, { r: 1 }), P('gnd', 33, 19), P('out', 46, 15)], wires: [...path([5, 9], [12, 9]), ...path([17, 10], [23, 10]), ...path([26, 8], [26, 5]), ...path([26, 12], [26, 15]), ...path([24, 15], [46, 15]), ...path([20, 15], [9, 15], [9, 11], [12, 11])] };
}
const on = ([x, y], [a, b, c, d]) => a === c ? x === a && y >= Math.min(b, d) && y <= Math.max(b, d) : b === d && y === b && x >= Math.min(a, c) && x <= Math.max(a, c);
/** How many separate nodes the drawing has; links: pairs of points that count as joined. */
export function count(c, links = []) {
  const up = [], find = i => { while (up[i] !== i) i = up[i]; return i; }, key = new Map(), id = q => { const k = q.join(); if (!key.has(k)) { key.set(k, up.length); up.push(up.length); } return key.get(k); }, join = (a, b) => { up[find(a)] = find(b); };
  for (const p of c.parts) Object.values(pinsOf(p)).forEach(id); for (const [a, b, d, e] of c.wires) join(id([a, b]), id([d, e])); for (const [a, b] of links) join(id(a), id(b)); for (const [k, i] of [...key]) { const q = k.split(',').map(Number); for (const w of c.wires) if (on(q, w)) join(i, id([w[0], w[1]])); }
  return new Set(up.map((_, i) => find(i))).size;
}
const same = (a, b) => a[0] === b[0] && a[1] === b[1], ends = w => [[w[0], w[1]], [w[2], w[3]]], real = l => l.filter(w => w[0] !== w[2] || w[1] !== w[3]);
/** Body of a part on the sheet: wires go round it where they can. */
const body = p => { const b = p.t === 'O' ? [0.5, -2.1, 4.5, 2.1] : p.t === 'M' || p.t === 'P' ? [0.5, -1.6, 2.9, 1.6] : TYPES[p.t].pins.b ? [0.7, -0.6, 3.3, 0.6] : null; if (!b) return null; const [x, y] = turn([b[0], b[1]], p), [u, v] = turn([b[2], b[3]], p); return [p.x + Math.min(x, u), p.y + Math.min(y, v), p.x + Math.max(x, u), p.y + Math.max(y, v)]; };
/** Wires from a to b that touch nothing else, the shortest with the fewest corners; null: there is no such way. links: joints still to be drawn. */
export function route(kind, c, a, b, links = []) {
  if (same(a, b)) return []; const [W, H] = SIZE[kind], [x, y] = a, [u, v] = b, all = [real([[x, y, u, y], [u, y, u, v]]), real([[x, y, x, v], [x, v, u, v]])]; if (Math.abs(u - x) < Math.abs(v - y)) all.reverse();
  for (let m = Math.max(0, Math.min(x, u) - 8); m <= Math.min(W, Math.max(x, u) + 8); m++) all.push(real([[x, y, m, y], [m, y, m, v], [m, v, u, v]])); for (let m = Math.max(0, Math.min(y, v) - 8); m <= Math.min(H, Math.max(y, v) + 8); m++) all.push(real([[x, y, x, m], [x, m, u, m], [u, m, u, v]]));
  const solid = c.parts.map(body).filter(Boolean), over = w => solid.filter(b => Math.max(w[0], w[2]) > b[0] && Math.min(w[0], w[2]) < b[2] && Math.max(w[1], w[3]) > b[1] && Math.min(w[1], w[3]) < b[3]).length, cost = l => l.reduce((t, w) => t + Math.abs(w[0] - w[2]) + Math.abs(w[1] - w[3]) + 2 + 15 * over(w), 0), want = count(c, [[a, b], ...links]); return all.map(l => [cost(l), l]).sort((p, q) => p[0] - q[0]).find(([, l]) => count({ parts: c.parts, wires: [...c.wires, ...l] }, links) === want)?.[1] ?? null;
}
export const inside = (kind, p) => { const [W, H] = SIZE[kind]; return Object.values(pinsOf(p)).every(([x, y]) => x >= 0 && x <= W && y >= 0 && y <= H); };
/** Moves part i; what was joined to it stays joined and nothing else is: a wire of its own is redrawn, otherwise one is added. Where there is no free way the end stays loose. */
export function shift(kind, c, i, dx, dy) {
  const p = c.parts[i], was = pinsOf(p); p.x += dx; p.y += dy; if (!inside(kind, p)) { p.x -= dx; p.y -= dy; return; } const now = pinsOf(p), others = c.parts.filter((_, j) => j !== i).flatMap(q => Object.values(pinsOf(q))), links = [];
  for (const k of Object.keys(was)) { const a = was[k], ws = c.wires.filter(w => on(a, w)), pins = others.some(q => same(q, a)); if (!ws.length && !pins) continue; const w = ws[0]; if (ws.length === 1 && !pins) { const [s, e] = ends(w), far = same(a, s) ? e : same(a, e) ? s : null, tap = q => on(q, w) && !same(q, s) && !same(q, e); if (far && !others.some(tap) && !c.wires.some(v => v !== w && ends(v).some(tap)) && !Object.values(was).some(q => !same(q, a) && on(q, w))) { c.wires.splice(c.wires.indexOf(w), 1); links.push([far, now[k]]); continue; } } links.push([a, now[k]]); }
  while (links.length) { const [a, b] = links.shift(), l = route(kind, c, a, b, links); if (l) c.wires.push(...l); }
}
/** Parts for the solver. at(x, y): number of the node there, or undefined. ctx: vdd, vs, rh. */
export function connect(kind, c, ctx) {
  const up = [], find = i => { while (up[i] !== i) i = up[i]; return i; }, join = (a, b) => { up[find(a)] = find(b); }, key = new Map(), id = q => { const k = q.join(); if (!key.has(k)) { key.set(k, up.length); up.push(up.length); } return key.get(k); };
  const pins = c.parts.map(pinsOf); for (const o of pins) Object.values(o).forEach(id); for (const [a, b, d, e] of c.wires) join(id([a, b]), id([d, e])); for (const [k, i] of [...key]) { const q = k.split(',').map(Number); for (const w of c.wires) if (on(q, w)) join(i, id([w[0], w[1]])); }
  const root = new Map(), supply = kind === 'drv' ? ctx.vs : ctx.vdd; for (const [i, p] of c.parts.entries()) if (p.t === 'gnd') root.set(find(id(pins[i].a)), 0); let n = 0; const node = q => { const r = find(id(q)); if (!root.has(r)) root.set(r, ++n); return root.get(r); };
  const list = [], ref = 2 ** c.parts.filter(p => p.t === 'bit').length; let out = null; c.parts.forEach((p, i) => { const q = Object.fromEntries(Object.entries(pins[i]).map(([k, v]) => [k, node(v)])), o = { id: 'p' + i, ...q };
    switch (p.t) { case 'R': case 'C': list.push({ ...o, t: p.t, v: p.v }); break; case 'M': case 'P': list.push({ ...o, t: 'M', k: p.k ?? PARTS.k, vt: p.vt ?? PARTS.vt, pol: p.t === 'P' ? -1 : 1 }); break; case 'O': list.push({ ...o, t: 'O', gbw: kind === 'tia' ? PARTS.gbw : PARTS.gbwd, gain: PARTS.gain, lo: 0, hi: kind === 'dac' ? supply + 0.3 : supply }); break;
      case 'vdd': if (q.a && list.some(l => l.rail && l.a === q.a)) break; list.push({ ...o, t: 'V', b: 0, v: supply, rail: true }); break; case 'in': list.push({ ...o, id: 'in', b: 0, t: kind === 'tia' ? 'I' : 'V', v: 0 }); break; case 'bit': list.push({ ...o, id: 'bit' + p.n, b: 0, t: 'V', v: 0, ref: ctx.vdd * ref / (ref - 1) }); break; case 'sw': list.push({ ...o, t: 'R', v: PARTS.ron, sw: true }); break; case 'rh': list.push({ ...o, id: 'rh', t: 'R', v: ctx.rh * 1e3 }); break; case 'out': out = q.a; } });
  return { list, out, at: (x, y) => { let r = key.get(x + ',' + y); if (r === undefined) { const w = c.wires.find(w => on([x, y], w)); if (!w) return undefined; r = key.get(w[0] + ',' + w[1]); } return root.get(find(r)); } };
}
/** One circuit ready to be measured. dc(x): output long after the input took the value x (A, V or a number for the DAC). */
export class Bed {
  constructor(kind, c, ctx) { this.kind = kind; Object.assign(this, connect(kind, c, ctx)); this.net = new Net(this.list); this.ctx = ctx; this.T = { tia: 1e-6, adc: 1e-7, dac: 2e-6, drv: 5e-7 }[kind]; this.bits = this.list.filter(l => l.ref).length; this.dc(0); if (!Number.isFinite(this.net.v(this.out))) throw new Error('singular'); }
  put(x) { if (this.kind === 'dac') for (const l of this.list) { if (l.ref) l.v = Math.floor(x / 2 ** +l.id.slice(3)) % 2 * l.ref; } else this.net.of.in.v = x; }
dc(x) { this.put(x); const n = this.net; for (let i = 0; i < 3; i++) n.step(1); if (!n.ok) this.calm(); return n.v(this.out); }
  /** Rest by another way, for circuits whose solution jumps to and fro: the same circuit without its capacitors, let go slowly from 0. */
  calm() { const n = this.net, q = new Net(n.parts.map(p => p.t === 'C' ? { id: p.id, t: 'R', a: p.a, b: p.b, v: 1e13 } : { ...p })); for (let t = 1e-10; t < 10; t *= 1.5) q.step(t); if (!q.ok || q.size !== n.size) return; n.x = q.x.slice(); n.ok = true; for (const p of n.parts) if (p.t === 'O') { p.y = q.of[p.id].y; p.lim = q.of[p.id].lim; } }
  /** The circuit running in time, from rest at x. */
  live(x = 0, probe = null) { this.dc(x); return new Live(this.net, this.out, probe); }
  /** Answer to a step of the input; probe: another node. steady false: it does not come to rest; pts then shows the swinging itself, low..high its range. */
  step(from, to, n = 200, probe = null) {
    const end = this.dc(to), start = this.dc(from), near = 0.005 * Math.abs(end - start) + 1e-6, sum = { out: end, start };
    const go = (L, T, pts) => { const lo = [], hi = []; let cross = 0, over = L.out > end; for (let i = 1; i <= n && L.steps < 3e4; i++) { const w = L.run(T / n); lo.push(low(w)); hi.push(high(w)); for (const v of w.v) if (v > end !== over) { over = !over; cross++; } pts.push({ t: T * i / n, out: L.out, ...(probe === null ? {} : { in: w.p.at(-1) }) }); } return { lo, hi, cross, whole: lo.length === n }; }, first = L => [{ t: 0, out: L.out, ...(probe === null ? {} : { in: L.at(probe) }) }];
    let T = this.T; for (let i = 0; ; i++) {
      const L = this.live(from, probe), pts = first(L); this.put(to); const { lo, hi, cross, whole } = go(L, T, pts), tail = Math.floor(lo.length * 0.9); if (whole && lo.slice(tail).every(v => Math.abs(v - end) < near) && hi.slice(tail).every(v => Math.abs(v - end) < near)) return { ...sum, pts, steady: true, rise: rise(pts) };
      const q = lo.length >> 2, wide = a => Math.max(...hi.slice(a, a + q)) - Math.min(...lo.slice(a, a + q)), late = wide(lo.length - q), before = wide(lo.length - 2 * q); if (cross >= 8 && Math.abs(late / before - 1) < 0.03 || !whole || i > 26) { const span = pts.at(-1).t / Math.max(cross, 8) * 12, own = first(L); L.steps = 0; const g = go(L, span, own); return { ...sum, pts: own, steady: false, rise: 0, low: Math.min(...g.lo), high: Math.max(...g.hi) }; } T *= 2;
    }
  }
  /** ADC: how much of the way the capacitor goes from empty in one sampling time, when the input has long been steady. */
  share() { const v = this.ctx.vdd / 2, end = this.dc(v), start = this.dc(0), L = this.live(0); if (Math.abs(end - start) < 1e-6) return 1; L.open = true; L.run(1e-3, flat(v)); L.open = false; L.run(PARTS.tacq, flat(v)); return Math.max(0, Math.min(1, (L.out - start) / (end - start))); }
}
const UNIT = { f: 1e-15, p: 1e-12, n: 1e-9, u: 1e-6, 'µ': 1e-6, m: 1e-3, '': 1, k: 1e3, K: 1e3, M: 1e6 };
/** "4,7k", "10 pF", "220" -> number; null: not readable or out of reach. */
export function amount(s, t) { const m = /^\s*(\d+(?:[.,]\d+)?|[.,]\d+)\s*([fpnuµmkKM]?)\s*(Ω|F|ohm)?\s*$/.exec(s); if (!m) return null; const v = parseFloat(m[1].replace(',', '.')) * UNIT[m[2]], [lo, hi] = t === 'R' ? [0.1, 1e9] : [1e-16, 1e-3]; return v >= lo && v <= hi ? v : null; }
/** "0,7" -> 0.7 within the reach of k or vt (unit: what one stands for); null: not readable or out of reach. */
export const setting = (s, f, unit = 1) => { const v = /^\s*(\d+(?:[.,]\d*)?|[.,]\d+)\s*(V|mA\/V²)?\s*$/.test(s) ? parseFloat(s.replace(',', '.')) * unit : NaN; return v >= REACH[f][0] * (1 - 1e-9) && v <= REACH[f][1] * (1 + 1e-9) ? v : null; };
/** Value and prefix: 4700 -> [4.7, 'k']. */
export const short = v => { const [k, u] = [['M', 1e6], ['k', 1e3], ['', 1], ['m', 1e-3], ['µ', 1e-6], ['n', 1e-9], ['p', 1e-12], ['f', 1e-15]].find(([, u]) => v >= u * 0.9995) ?? ['f', 1e-15]; return [+(v / u).toPrecision(3), k]; };
/** A stored drawing, if it is whole: every fixed part once, on the sheet. */
export function sound(kind, c, p) {
  try { const [W, H] = SIZE[kind], int = (v, m) => Number.isInteger(v) && v >= 0 && v <= m; if (c.parts.length > 200 || c.wires.length > 400) return null; const parts = c.parts.map(q => { if (!Object.hasOwn(TYPES, q.t) || !int(q.x, W) || !int(q.y, H)) throw 0; const o = P(q.t, q.x, q.y, { r: q.r & 3, f: q.f ? 1 : 0 }); if ('v' in TYPES[q.t]) { if (!(q.v >= 1e-16 && q.v <= 1e9)) throw 0; o.v = q.v; } if (q.t === 'bit') o.n = q.n; for (const f in REACH) if (f in TYPES[q.t]) { o[f] = q[f] ?? TYPES[q.t][f]; if (!(o[f] >= REACH[f][0] && o[f] <= REACH[f][1])) throw 0; } return o; }), wires = c.wires.map(w => { if (w.length !== 4 || !w.every((v, i) => int(v, i % 2 ? H : W)) || w[0] !== w[2] && w[1] !== w[3]) throw 0; return [...w]; });
    const tag = l => l.filter(q => TYPES[q.t].fixed).map(q => q.t + (q.n ?? '')).sort().join(); const bits = parts.filter(q => q.t === 'bit').length; return tag(parts) === tag(ready(kind, { ...p, dbits: bits || 12 }).parts) ? { parts, wires } : null; } catch { return null; }
}
