// Curves and tables of the five articles on www.opphlab.com/blog/ (series "Controller"), calculated with this program. node verify/blog.mjs PART writes out/blog-PART.json; parts: lock sensors heater self yield.
import { createRequire } from 'node:module'; const rq = createRequire(import.meta.url); for (const f of ['engine', 'parts']) rq(`../vendor/circuit/${f}.js`);
import { writeFileSync } from 'node:fs';
import { place } from '../src/layout.js'; import { Loop, DEFAULTS } from '../src/loop.js'; import { CHIPS, WIDER, ringCircuit, lightOf, respond } from '../src/chips.js'; import { PROGRAMS } from '../src/programs.js'; import { DETECTORS } from '../src/detectors.js'; import { spread } from '../src/heat.js'; import { rowNeed } from '../src/row.js'; import { Self } from '../src/self.js';
const part = process.argv[2], r = (v, d = 4) => +v.toFixed(d), K = 1.395, PM = 1550 * DEFAULTS.dndt / 4.2; // kelvin per mW; nm per kelvin
const ring = (k = 5) => { const lay = place(ringCircuit({ k }), { pd: true }), f = respond(lightOf(lay, 1550)); let top = 0, at = 0; for (let x = 0; x < 6.2832; x += 1e-4) { const v = f(x).drop; if (v > top) [top, at] = [v, x]; } return { lay, f, top, at }; };
const loop = (q, o = {}) => new Loop(q.f, q.lay.ring.lap, o), mean = (l, us, top) => { const s = l.run(us); return s.reduce((t, v) => t + v.drop, 0) / s.length / top; }, own = d => ({ det: d, rf: DETECTORS[d].rf, period: DETECTORS[d].period });
const line = (name, color, points) => ({ name, kind: 'line', color, points }), dots = (name, color, points) => ({ name, kind: 'dots', color, points });
const make = {
  lock() {
    const q = ring(), F = 1.55 ** 2 / (4.2 * q.lay.ring.lap) * 1000, share = nm => q.f(q.at + nm / F * 2 * Math.PI).drop / q.top; let h = 0; while (share(h) > 0.5) h += 1e-5;
    const T = []; for (let t = -8; t <= 8; t += 0.5) T.push(t); const fixed = [], held = [];
    for (const t of T) { const a = loop(q); a.load(PROGRAMS.fixed[1]); a.run(500); a.p.amb = t; a.run(100); fixed.push([t, r(100 * mean(a, 300, q.top), 1)]); const b = loop(q); b.load(PROGRAMS.lock[1]); b.run(2500); b.p.amb = t; b.run(5000); held.push([t, r(100 * mean(b, 1000, q.top), 1)]); }
    const l = loop(q); l.load(PROGRAMS.lock[1]); const s = l.run(3000).filter((_, i) => i % 2 === 0).map(v => [r(v.t / 1000, 3), r(100 * v.drop / q.top, 1)]);
    return { fsr: F, fwhm: 2 * h, tHalf: h / PM, pmK: PM * 1000, pmmW: PM * K * 1000, top: q.top, fixed, held, trace: s };
  },
  sensors() {
    const q = ring(), P = []; for (let p = 5; p < 376; p *= 1.12) P.push(r(p, 2)); P.push(375); const amp = d => P.map(p => [p, r(DETECTORS[d].photo(p * 1e-6) / (p * 1e-6), 3)]), out = { pd: amp('pd'), pt: amp('pt'), pbs: DETECTORS.pbs.photo(1e-6) / 1e-6, dark: Object.fromEntries(Object.entries(DETECTORS).map(([k, d]) => [k, d.dark])), hold: {}, period: [] };
    const run = (d, o = {}) => { const v = []; for (const seed of [1, 2, 3]) { const l = loop(q, { ...own(d), ...o, seed }), k = d === 'pbs' ? 10 : 1; l.load(PROGRAMS.lock[1]); l.run(2500 * k); v.push(mean(l, 1000 * k, q.top)); l.p.amb += 2; l.run(1500 * k); v.push(mean(l, 1000 * k, q.top)); } return [v.reduce((a, b) => a + b) / v.length, Math.min(...v)]; };
    for (const d of ['pd', 'pt', 'pbs']) out.hold[d] = run(d); for (const period of [10, 20, 30, 50, 100, 200, 400]) { let t = 0; for (const seed of [1, 2, 3]) { const l = loop(q, { ...own('pbs'), period, seed }), k = 10 * Math.max(1, period / 100); l.load(PROGRAMS.lock[1]); l.run(3750 * k); t += mean(l, 1000 * k, q.top); l.p.amb += 2; l.run(3000 * k); t += mean(l, 1000 * k, q.top); } out.period.push([period, r(100 * t / 6, 1)]); }
    const c = loop(q, own('cds')); c.load(PROGRAMS.lock[1]); c.run(4000); out.cds = c.log; return out;
  },
  heater() {
    const M = CHIPS.mzi, far = [], [LH, LA] = M.lengths(M.place()); for (const d of [8, 10, 12, 14, 16, 20, 24, 28, 32, 36, 40, 48, 56, 64]) { const m = M.leak(M.place(d)).len[0][0]; far.push([d, r(24.77 * WIDER * LH / (LH + m), 2)]); }
    const meas = [1, 2, 4, 8, 16, 32].map(d => [d, r(100 * spread(d), 1)]), l = M.place(), len = LH + M.leak(l).len[0][0];
    return { meas, far, LH, LA, len, alone: 24.77 * WIDER, perKpm: LA };
  },
  self() {
    const best = (k, mw) => { const q = ring(k), L = q.lay.ring.lap; let b = 0; const s = new Self(); for (let x = q.at - 0.25; x < q.at + 0.12; x += 2.5e-4) { s.step(q.f, x, mw * 1e-3, 3, L, 1550, DEFAULTS.dndt); b = Math.max(b, q.f(x + s.phase(L, 1550, DEFAULTS.dndt), s.loss(L)).drop); } return b / q.top; };
    const P = [0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7, 1], curves = Object.fromEntries([5, 2, 0.5].map(k => [k, P.map(p => [p, r(100 * best(k, p), 1)])]));
    const q = ring(0.5), L = q.lay.ring.lap, F = 1.55 ** 2 / (4.2 * L) * 1e6, sweep = (from, to, mw) => { const s = new Self(), o = [], n = 400; for (let i = 0; i <= n; i++) { const x = from + (to - from) * i / n, phi = q.at + x / F * 2 * Math.PI; s.step(q.f, phi, mw * 1e-3, 20, L, 1550, DEFAULTS.dndt); o.push([r(x, 2), r(100 * q.f(phi + s.phase(L, 1550, DEFAULTS.dndt), s.loss(L)).drop / q.top, 2)]); } return o; };
    return { curves, up: sweep(-60, 60, 0.1), down: sweep(60, -60, 0.1), weak: sweep(-60, 60, 0.001), F };
  },
  yield() {
    const n = 5000, some = (reach, scale = 1) => { let k = 0; for (let i = 1; i <= n; i++) k += rowNeed({ no: i, sapma: scale, lam: 1550, amb: 0 }, reach).ok; return r(100 * k / n, 1); }, R = 42 * K * 0.0717;
    const reach = []; for (let v = 0.5; v < 9.6; v += 0.5) reach.push([v, some(v)]); const s = []; for (let v = 0; v <= 1.0001; v += 0.1) s.push([r(5.38 * v, 2), some(R, v)]);
    let set = 0; const need = []; for (let i = 1; i <= n; i++) { const a = rowNeed({ no: i, sapma: 1, lam: 1550, amb: 0 }, R); if (a.ok) set++; else { need.push(Math.abs(a.lam - 1550)); set += rowNeed({ no: i, sapma: 1, lam: a.lam, amb: 0 }, R).ok; } }
    return { R, reach, scale: s, fixed: some(R), set: 100 * set / n, F: 1.55 ** 2 / (4.2 * 20 * Math.PI) * 1000, most: Math.max(...need) };
  }
};
writeFileSync(new URL(`../out/blog-${part}.json`, import.meta.url), JSON.stringify(make[part]()));
