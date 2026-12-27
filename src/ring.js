// One ring between two guides: laser -> upper left; through -> right; drop -> lower left. Drawn as a racetrack when a round ring cannot couple enough.
import { tx, loc, per } from './lang.js'; import { Path } from './path.js';
import { W, LAM, splitting } from './device.js';
import { LayoutError, tracer, sum, TAPER, SENSOR, TIP } from './layout.js';
const num = (v, d = 2) => loc(v, { maximumFractionDigits: d });
const GAP = 0.2, RMIN = 5, RMAX = 500, FAR = 1.5, HEAT = 4;
/** Half width along x, beyond the straight part, in which guide and ring still couple (the gap has grown by FAR). */
export const reach = Rb => Math.sqrt(2 * Rb * FAR - FAR * FAR);
/** Coupling phase gathered from the entry up to u (u = 0 in the middle, along the guide). Power across = sin^2 of the whole. */
export function ringPhase({ gap, ls, Rb }, u, lam = LAM) {
  const q = Math.PI / lam, top = reach(Rb), bend = v => { v = Math.max(0, Math.min(v, top)); const n = 80, d = v / n; let t = 0; for (let i = 0; i < n; i++) { const z = (i + 0.5) * d; t += q * splitting(gap + Rb - Math.sqrt(Rb * Rb - z * z), lam) * d; } return t; };
  const half = bend(top) + q * splitting(gap, lam) * ls / 2, a = Math.abs(u), part = a <= ls / 2 ? q * splitting(gap, lam) * a : q * splitting(gap, lam) * ls / 2 + bend(a - ls / 2); return half + Math.sign(u) * part;
}
export const share = c => Math.sin(ringPhase(c, 1e6)) ** 2;
const bisect = (f, lo, hi) => { for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; f(m) ? hi = m : lo = m; } return (lo + hi) / 2; };
/** Bend radius, straight part and gaps. The circumference stays 2 pi R. */
export function ringShape(R, k1, k2) {
  const want = k => Math.asin(Math.sqrt(Math.min(1, k))), most = want(Math.max(k1, k2)), full = (r, ls) => ringPhase({ gap: GAP, ls, Rb: r - ls / Math.PI }, 1e6), enough = r => r >= RMIN && full(r, Math.PI * (r - RMIN)) >= most;
  if (R > RMAX) throw new LayoutError(tx`Halka yarıçapı bu taslakta en çok ${RMAX} µm olabilir.`);
  if (!enough(R)) throw new LayoutError(tx`Bu kuplaj için halka çok küçük: 0,2 µm aralık ve 5 µm büküm sınırıyla yarıçap en az ${loc(Math.ceil(bisect(enough, RMIN, RMAX) * 10 - 1e-9) / 10)} µm olmalı.`);
  const ls = full(R, 0) >= most ? 0 : bisect(l => full(R, l) >= most, 0, Math.PI * (R - RMIN)), Rb = R - ls / Math.PI;
  const gap = k => k < 1e-6 ? FAR : ls && k === Math.max(k1, k2) ? GAP : bisect(g => ringPhase({ gap: g, ls, Rb }, 1e6) <= want(k), GAP, FAR);
  return { ls, Rb, gap1: gap(k1), gap2: gap(k2), round: Math.sin(full(R, 0)) ** 2 };
}
/** pd: the drop guide ends in a photodiode on the chip instead of a facet. room: least length of the guide before the ring. */
export function placeRing(circuit, { pd = false, room = 5 } = {}) {
  const { chain, seen } = tracer(circuit), rings = circuit.comps.filter(c => c.type === 'ring'), lasers = circuit.comps.filter(c => c.type === 'laser'), other = circuit.comps.find(c => !['laser', 'ring', 'wg', 'det'].includes(c.type));
  if (rings.length > 1) throw new LayoutError(tx`Şimdilik tek halka yerleştirilir.`); if (other) throw new LayoutError(tx`${other.id}: halkalı devrede şimdilik yalnızca lazer, kılavuz ve dedektör olabilir.`); if (lasers.length !== 1) throw new LayoutError(tx`Tam bir lazer gerekli.`);
  const ring = rings[0], P = ring.params, id = ring.id; seen.add(lasers[0].id); seen.add(id); const lead = chain(lasers[0].id, 0); if (lead.end !== ring || lead.port !== 0) throw new LayoutError(tx`Lazer ${id} halkasının sol üst girişine bağlanmalı.`);
  const [thru, drop, add] = [1, 2, 3].map(p => chain(id, p)); if (add.end) throw new LayoutError(tx`${id}: sağ alt uca ışık gelmez; oraya bağlı ${add.end.id} parçasını kaldırın.`);
  for (const o of [thru, drop]) if (o.end && o.end.type !== 'det') throw new LayoutError(tx`${id}: çıkış halkaya geri dönüyor; bu bağlantı henüz çizilmiyor.`);
  for (const c of circuit.comps) if (!seen.has(c.id)) throw new LayoutError(tx`${c.id} devreye bağlı değil.`);
  const k1 = P.k1 / 100, k2 = P.k2 / 100, low = k2 >= 1e-6 || !!drop.end, sh = ringShape(+P.R, k1, k2), { ls, Rb } = sh, ext = Rb + ls / 2, paths = [], put = p => (paths.push(p), p);
  const Lin = Math.max(room, sum(lead.parts) - ext, low ? sum(drop.parts) - ext : 0), Lout = Math.max(5, sum(thru.parts) - ext), xc = TAPER + Lin + ext, yt = Rb + sh.gap1 + W, yb = -(Rb + sh.gap2 + W), x1 = xc + ext + Lout + TAPER;
  const taper = (name, x, y, dir) => { const p = new Path(name, x, y, dir); p.w = TIP; p.w1 = W; return put(p.line(TAPER)); };
  taper('IN', 0, yt, 0); const lin = put(new Path('LEAD', TAPER, yt).line(Lin)), part = p => { p.part = id; return put(p); };
  part(new Path(id + '.top', xc - ext, yt).line(2 * ext)); part(new Path(id + '.right', xc, Rb).line(ls / 2).arc(Rb, -Math.PI).line(ls / 2)); part(new Path(id + '.left', xc, -Rb, -Math.PI).line(ls / 2).arc(Rb, -Math.PI).line(ls / 2));
  const outs = [{ path: put(new Path('OUT1', xc + ext, yt).line(Lout)), det: thru.end?.id ?? null, extra: sum(thru.parts), port: 1 }]; taper('EDGE1', x1, yt, Math.PI);
  if (low) { part(new Path(id + '.bot', xc + ext, yb, Math.PI).line(2 * ext)); outs.push({ path: put(new Path('OUT2', xc - ext, yb, Math.PI).line(Lin)), det: drop.end?.id ?? null, extra: sum(drop.parts), port: 2, left: true }); if (!pd) taper('EDGE2', 0, yb, 0); const s = new Path('STOP', xc + ext, yb); s.w1 = 0.1; put(s.line(10)); }
  const w = ls / 2 + reach(Rb), cp = (n, k, gap, y, up) => ({ id: `${id} ${n}`, k, loss: 0, x: xc - w, x1: xc + w, len: 2 * w, gap, ls, Rb, y, up, ring: true }), couplers = [cp('üst', k1, sh.gap1, yt, 1)]; if (low) couplers.push(cp('alt', k2, sh.gap2, yb, -1));
  const heaters = +P.phi ? [1, -1].map(d => { const a = Math.SQRT1_2 * Rb, path = new Path('', xc + d * (ls / 2 + a), d * a, d > 0 ? -Math.PI / 4 : 3 * Math.PI / 4, HEAT).arc(Rb, -Math.PI / 2); return { id: id + ' ısıtıcı', path, x: xc, y: 0, L: 0 }; }) : [];
  const notes = []; if (ls) notes.push(tx`Yuvarlak halka 0,2 µm aralıkta en çok ${per(num(sh.round * 100, 1))} kuplaj verir. ${per(num(Math.max(k1, k2) * 100))} için halkaya ${num(ls)} µm düz bölüm eklendi; çevre değişmesin diye büküm yarıçapı ${num(+P.R)} yerine ${num(Rb)} µm oldu.`);
  if (low) notes.push(tx`Giriş ve ayrılan çıkış aynı kenarda, araları ${num(yt - yb, 1)} µm; 127 µm aralıklı standart fiber dizisi doğrudan bağlanamaz.`);
  return { net: { laser: lasers[0], lead: lead.parts, inPort: 0 }, paths, couplers, heaters, arms: [], outs, notes, lead: lin, cells: [{ id, x: xc, y: 0 }], pd: pd && low ? { x: TAPER - SENSOR, y: yb, L: SENSOR, w: 3 } : null, by: Object.fromEntries(paths.map(p => [p.id, p])), box: { x0: 0, x1, y0: (low ? yb : -Rb) - 12, y1: yt + 12 },
    ring: { id, comp: ring, ls, Rb, xc, ext, low, lap: 2 * Math.PI * Rb + 2 * ls, want: 2 * Math.PI * P.R, heat: [ls / 2 + Rb * Math.PI / 4, Rb * Math.PI / 2] } };
}
/** The part of the ring near a guide, for the magnifier: guide on top, ring below; beyond the coupling region the ring is led out by opposite bends. */
export function window2d(c) {
  const drop = 4, th = Math.acos(1 - drop / (2 * c.Rb)), lx = 2 * c.Rb * Math.sin(th), len = 2 * lx + c.ls, yb = -(c.gap + W + drop);
  return { gap: c.gap, ls: c.ls, len, ys: [0, yb], ringLen: 4 * c.Rb * th + c.ls, guides: (x0, lead) => [new Path('', x0, 0).line(len + 2 * lead + 1), new Path('', x0, yb).line(lead).arc(c.Rb, th).arc(c.Rb, -th).line(c.ls).arc(c.Rb, -th).arc(c.Rb, th).line(lead + 1)] };
}
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], pol = (r, p) => [r * Math.cos(p), r * Math.sin(p)];
/** 1 + r + r^2 + ... for the laps finished when the light has gone `u` beyond the first arrival; the newest lap fades in. */
export function laps(r, lap, u) {
  if (u < 0) return [0, 0]; const d = [1 - r[0], -r[1]], dd = d[0] ** 2 + d[1] ** 2, over = z => [(z[0] * d[0] + z[1] * d[1]) / dd, (z[1] * d[0] - z[0] * d[1]) / dd]; if (u === Infinity) return dd < 1e-12 ? [0, 0] : over([1, 0]);
  const M = Math.floor(u / lap), p = pol(Math.hypot(...r) ** M, M * Math.atan2(r[1], r[0])), z = Math.min(1, (u - M * lap) / 6), s = z * z * (3 - 2 * z), head = dd < 1e-12 ? [M, 0] : over([1 - p[0], -p[1]]); return [head[0] + s * p[0], head[1] + s * p[1]];
}
/** Like wave() of wave.js. h = share of the heater phase in ph, so that a later change of the heater needs no new call.
 * Slot 0 = light on its first pass, slot 1 = light that has been in the ring, to be multiplied by laps(). */
export function ringWave(lay, { lam = LAM, neff = 2.44, ng = 4.2, loss = 2, vary = false } = {}) {
  const cl = vary ? lam : LAM;
  const G = lay.ring, P = G.comp.params, B = lay.by, k = (n, g, l) => ({ beta: 2 * Math.PI * (g / lam - (g - n) / LAM), al: l * 1e-4 * Math.LN10 / 20 }), bus = k(neff, ng, loss), rg = k(+P.neff, +P.ng, +P.loss), nr = P.ng / ng, L = G.lap, phi = P.phi * Math.PI / 180;
  const [c1, c2] = lay.couplers, th1 = u => ringPhase(c1, u, cl), th2 = u => c2 ? ringPhase(c2, u, cl) : 0, T1 = th1(1e6), T2 = th2(1e6), x1 = Math.sin(T1), t1 = Math.cos(T1), t2 = Math.cos(T2), A0 = B.IN.len + B.LEAD.len + G.ext, o = [], none = { a: [0, 0], ph: 0, d: 0, h: 0 };
  const share = s => 0.5 * [0, L / 2].reduce((t, h) => t + Math.max(0, Math.min(1, (s - h - G.heat[0]) / G.heat[1])), 0);
  // a guide entry: amplitude, metres along guides before, along the ring, then along a guide
  const e = (a, D, s = 0) => { const g = Math.exp(-bus.al * D - rg.al * s); return { a: [a[0] * g, a[1] * g], ph: -bus.beta * D - rg.beta * s - phi * share(s), h: share(s), d: D + s * nr }; }, re = v => [v, 0], im = v => [0, -v], draw = (path, f) => o.push({ path, st: path.stations(0.005, 0.5).map(s => ({ s, c: f(s, path.at(s)) })) }), at = o => o.at(-1);
  const top = D => { const t = th1(D - A0); return [e(re(Math.cos(t)), D), e(mul(im(x1 * t2), im(Math.sin(t))), D, L)]; }, back = D => [none, e(mul(im(x1), im(Math.sin(th2(D)))), A0 + D, L / 2)]; // D of back() counts from the lower middle
  draw(B.IN, s => top(s)); draw(B.LEAD, s => top(B.IN.len + s)); draw(B[G.id + '.top'], s => top(A0 - G.ext + s)); draw(B.OUT1, s => top(A0 + G.ext + s)); const ends = [at(o).st.at(-1).c]; if (B.EDGE1) draw(B.EDGE1, s => top(A0 + G.ext + B.OUT1.len + B.EDGE1.len - s));
  draw(B[G.id + '.right'], (s, p) => { const up = p.y > 0, a = th1(up ? p.x - G.xc : 1e6), c = Math.cos(th2(up ? -1e6 : G.xc - p.x)); return [e(im(Math.sin(a) * c), A0, s), e(im(x1 * t2 * Math.cos(a) * c), A0, L + s)].map((q, i) => i ? { ...q, ph: q.ph - phi * share(s), h: q.h + share(s) } : q); });
  draw(B[G.id + '.left'], (s, p) => { const up = p.y > 0, a = th1(up ? p.x - G.xc : -1e6), c = Math.cos(th2(up ? 1e6 : G.xc - p.x)), z = e(im(Math.sin(a)), A0, L / 2 + s - L); return [z, e(im(x1 * c * Math.cos(a)), A0, L / 2 + s)]; });
  if (G.low) { draw(B[G.id + '.bot'], s => back(s - G.ext)); draw(B.OUT2, s => back(G.ext + s)); ends.push(at(o).st.at(-1).c); if (B.EDGE2) draw(B.EDGE2, s => back(G.ext + B.OUT2.len + B.EDGE2.len - s)); }
  const r = pol(t1 * t2 * Math.exp(-rg.al * L), -rg.beta * L - phi), lap = L * nr, power = (c, front) => { let z = [0, 0]; c.forEach((q, i) => { const u = front - q.d, v = Math.max(0, Math.min(1, u / 6)), g = i ? laps(r, lap, u) : [u === Infinity ? 1 : v * v * (3 - 2 * v), 0], w = mul(mul(q.a, g), pol(1, q.ph)); z = [z[0] + w[0], z[1] + w[1]]; }); return z; };
  const abs2 = z => z[0] ** 2 + z[1] ** 2, right = o.find(g => g.path.id === G.id + '.right'), mid = right.st[Math.floor(right.st.length / 2)].c, left = o.find(g => g.path.id === G.id + '.left').st.at(-1).c, enter = [none, left[1]];
  const inside = front => abs2(power(mid, front)), most = o.reduce((m, g) => g.st.reduce((n, z) => Math.max(n, abs2(power(z.c, Infinity))), m), 1);
  // fields in the middle of a coupler if nothing coupled there: guide, ring arriving (for the magnifier)
  const c = Math.cos(th1(0)), arrive = power(enter, Infinity).map(v => v / c), gin = e(re(1), A0), guide = mul(gin.a, pol(1, gin.ph));
  return { guides: o, beta: bus.beta, ng, r, /* mean power in the ring for one unit of laps(): for self.js */ inner: x1 * x1 * (1 + t2 * t2) / 2 * Math.exp(-2 * bus.al * A0 - rg.al * L), lap, start: A0, ends, power: ends.map(q => abs2(power(q, Infinity))), powerAt: front => ends.map(q => abs2(power(q, front))), inside, scale: 1 / Math.sqrt(most), guide, arrive };
}
