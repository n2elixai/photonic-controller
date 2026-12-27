// Circuit drawing -> chip. One ring: see ring.js. Here: laser, 1 to 3 couplers in a row with two arms between them (guides and phase shifters), detectors.
import { tx, num } from './lang.js'; import { Path } from './path.js';
import { W, R, RS, PITCH, coupler, sbend } from './device.js';
import { placeRing } from './ring.js';
export class LayoutError extends Error {}
const LOOP = 2 * Math.PI * R - 4 * R, HIGH = 32, WIDEST = 300;

export const TAPER = 40, TIP = 0.18;
/** Length of a sensor, um: its two contacts lie 2 um from the ends and need 13 um between them (metal 5 wide, 8 apart). */
export const SENSOR = 17;
/** Follows guides and phase shifters from a port to the next part. */
export function tracer(circuit) {
  const by = new Map(circuit.comps.map(c => [c.id, c])), peer = new Map();
  for (const w of circuit.wires) { peer.set(w.a.c + ':' + w.a.p, w.b); peer.set(w.b.c + ':' + w.b.p, w.a); }
  const seen = new Set(), chain = (c, p) => { const parts = []; let q = peer.get(c + ':' + p); while (q) { const k = by.get(q.c); seen.add(k.id); if (k.type !== 'wg' && k.type !== 'phase') return { parts, end: k, port: q.p }; if (parts.includes(k)) throw new LayoutError(tx`Döngü var: halkalar henüz yerleştirilmiyor.`); parts.push(k); q = peer.get(k.id + ':' + (1 - q.p)); } return { parts, end: null }; };
  return { by, seen, chain };
}
function read(circuit) {
  const { seen, chain } = tracer(circuit);
  const bad = circuit.comps.find(c => !['laser', 'coupler', 'wg', 'phase', 'det'].includes(c.type)); if (bad) throw new LayoutError(tx`${bad.id}: bu parçanın çipteki karşılığı henüz yok.`);
  const lasers = circuit.comps.filter(c => c.type === 'laser'); if (lasers.length !== 1) throw new LayoutError(tx`Tam bir lazer gerekli.`);
  seen.add(lasers[0].id); const lead = chain(lasers[0].id, 0), stages = []; if (lead.end?.type !== 'coupler' || lead.port > 1) throw new LayoutError(tx`Lazer bir kuplörün sol girişine bağlanmalı.`);
  let now = lead.end; const outs = [];
  for (;;) {
    stages.push({ c: now }); const a = chain(now.id, 2), b = chain(now.id, 3), next = a.end?.type === 'coupler' ? a.end : b.end?.type === 'coupler' ? b.end : null;
    if (!next) { outs.push(a, b); break; }
    if (a.end !== next || b.end !== next) throw new LayoutError(tx`${now.id}: iki kol aynı kuplöre gitmeli.`);
    if (a.port !== 0 || b.port !== 1) throw new LayoutError(tx`${now.id} ile ${next.id} arasında kollar kesişiyor; kesişim henüz çizilmiyor.`);
    if (stages.some(s => s.c === next)) throw new LayoutError(tx`Döngü var: halkalar henüz yerleştirilmiyor.`);
    stages[stages.length - 1].arms = [a.parts, b.parts]; now = next;
  }
  if (stages.length > 3) throw new LayoutError(tx`Bu taslak en çok üç kuplör yerleştirir.`);
  for (const c of circuit.comps) if (!seen.has(c.id)) throw new LayoutError(tx`${c.id} devreye bağlı değil.`);
  return { laser: lasers[0], inPort: lead.port, lead: lead.parts, stages, outs };
}
export const sum = parts => parts.filter(p => p.type === 'wg').reduce((t, p) => t + +p.params.L, 0);
/** S-bend sideways by h (signed), radius RS: two arcs, or two quarter turns with a straight between them. */
const aside = (p, h) => { const s = Math.sign(h), a = Math.abs(h), th = a < 2 * RS ? Math.acos(1 - a / (2 * RS)) : Math.PI / 2; return a < 1e-9 ? p : p.arc(RS, s * th).line(a - 2 * RS * (1 - Math.cos(th))).arc(RS, -s * th); };
/** Several detours side by side; up = +1 or -1. room = width left for the straight rest. */
function arm(id, x, y, D, extra, up, heater, HEATER, open) {
  const p = aside(new Path(id, x, y), up * open), rest = heater ? HEATER + 4 : 2; let n = 0, v = 0;
  if (extra > 1e-6) { const most = Math.max(1, Math.min(Math.floor((D - rest) / (4 * R)), Math.floor(extra / LOOP + 1e-9))); for (n = 1; n < most && 2 * R + (extra / n - LOOP) / 2 > HIGH; n++); v = (extra / n - LOOP) / 2; }
  const free = D - n * 4 * R; let hs = null; if (heater) { hs = [p.len + (free - HEATER) / 2, HEATER]; p.line(free); } else p.line(free / 2);
  for (let i = 0; i < n; i++) p.arc(R, up * Math.PI / 2).line(v).arc(R, -up * Math.PI / 2).arc(R, -up * Math.PI / 2).line(v).arc(R, up * Math.PI / 2);
  if (!heater) p.line(free / 2); aside(p, -up * open); return { p, hs, n };
}
/** pd: the lower output ends in a sensor on the chip instead of a facet. heater: its length. apart: distance between the two arms (the couplers keep theirs). */
export function place(circuit, { pitch = 25, pd = false, heater: HEATER = 50, apart = PITCH } = {}) {
  if (circuit.comps.some(c => c.type === 'ring')) return placeRing(circuit, { pd });
  const open = (apart - PITCH) / 2, net = read(circuit), paths = [], couplers = [], heaters = [], notes = [], grown = [], arms = [], half = PITCH / 2, add = p => (paths.push(p), p); let x = 0;
  const taper = (id, y, dir) => { const p = new Path(id, dir > 0 ? x : x + TAPER, y, dir > 0 ? 0 : Math.PI); p.w = TIP; p.w1 = W; return p; };
  const y0 = net.inPort ? -half : half, tin = taper('IN', y0, 1); tin.line(TAPER); add(tin); x = TAPER;
  const Lin = Math.max(5, sum(net.lead)), lead = add(new Path('LEAD', x, y0).line(Lin)); x += Lin;
  const stop = new Path('STOP', x, -y0, Math.PI); stop.w1 = 0.1; add(stop.line(10));
  net.stages.forEach((st, i) => {
    const c = { id: st.c.id, k: st.c.params.k / 100, loss: +st.c.params.loss, x, ...coupler(st.c.params.k / 100) }, s = sbend(c.gap); c.len = 2 * s.lx + c.ls; c.path = 2 * s.len + c.ls; c.x1 = x + c.len;
    for (const up of [1, -1]) add(new Path(c.id + (up > 0 ? '.top' : '.bot'), x, up * half).arc(RS, -up * s.th).arc(RS, up * s.th).line(c.ls).arc(RS, up * s.th).arc(RS, -up * s.th)).part = c.id;
    couplers.push(c); x = c.x1; if (!st.arms) return;
    const L = st.arms.map(sum), dL = Math.abs(L[0] - L[1]), heat = st.arms.map(a => a.find(q => q.type === 'phase')), least = Math.max(...[0, 1].map(j => (heat[j] ? HEATER + 4 : 4) + 4 * R)), lo = Math.min(...L);
    if (st.arms.some(a => a.filter(q => q.type === 'phase').length > 1)) throw new LayoutError(tx`Bir kolda en çok bir faz kaydırıcı olabilir.`);
    let D = dL < 1e-6 || dL >= LOOP ? lo : lo - LOOP; if (D > WIDEST) D = Math.min(WIDEST, lo - LOOP); D = Math.max(D, least);
    const shift = Math.max(0, D + (dL > 1e-6 && dL < LOOP ? LOOP : 0) - lo); if (shift > 1e-6) { notes.push(tx`${c.id} sonrası: kollar yerleşime sığsın diye ikisi de ${num(shift)} µm uzatıldı; uzunluk farkı değişmedi.`); grown.push(notes.at(-1)); }
    st.arms.forEach((parts, j) => { const up = j ? -1 : 1, q = arm(`${c.id}.arm${j + 1}`, x, up * half, D, L[j] + shift - D, up, heat[j], HEATER, open); add(q.p); arms.push({ stage: i, j, path: q.p, want: L[j], got: q.p.len, parts, phi: heat[j] ? +heat[j].params.phi : 0, hs: q.hs });
      if (heat[j]) { const a = q.p.at(q.hs[0]); heaters.push({ id: heat[j].id, x: a.x, y: a.y, L: HEATER, w: 4, up }); } });
    x = arms.at(-1).path.x;
  });
  const h = (pitch - PITCH) / 2, rb = Math.max(RS, h / 2 + 0.01), th = Math.acos(1 - h / (2 * rb)), outs = [], ends = [];
  net.outs.forEach((o, j) => { const up = j ? -1 : 1, p = add(new Path('OUT' + (j + 1), x, up * half)); if (h > 0) p.arc(rb, up * th).arc(rb, -up * th); const extra = sum(o.parts); if (o.parts.some(q => q.type === 'phase')) throw new LayoutError(tx`Çıkıştaki faz kaydırıcı ölçülen gücü değiştirmez; kaldırın.`); outs.push({ path: p, det: o.end?.type === 'det' ? o.end.id : null, extra }); });
  const longest = Math.max(...outs.map(o => o.extra)); outs.forEach(o => o.path.line(Math.max(5, longest - o.path.len))); x = outs[0].path.x;
  outs.forEach((o, j) => { ends.push(o.path.y); if (!pd || !j) add(taper('EDGE' + (j + 1), o.path.y, -1).line(TAPER)); }); x += TAPER;
  let top = 0, bot = 0; for (const p of paths) for (const s of p.stations(0.05)) { const y = p.at(s).y; top = Math.max(top, y); bot = Math.min(bot, y); }
  const box = { x0: 0, x1: x, y0: bot - 12, y1: top + 12 };
  if (pitch < 127) notes.push(tx`Çıkış kılavuzlarının aralığı ${pitch} µm; 127 µm aralıklı standart fiber dizisi doğrudan bağlanamaz.`);
  return { net, paths, couplers, heaters, arms, outs, box, notes, grown, lead, pitch, apart, pd: pd ? { x: outs[1].path.x, y: outs[1].path.y, L: SENSOR, w: 3 } : null, by: Object.fromEntries(paths.map(p => [p.id, p])) };
}
/** The circuit again, with the lengths of the drawn chip (couplers count with their own length, half on each side). */
export function back(circuit, lay) {
  const c = structuredClone(circuit), find = id => c.comps.find(q => q.id === id), cp = lay.couplers; let n = 0;
  const wg0 = c.comps.find(q => q.type === 'wg')?.params ?? lay.ring?.comp.params ?? {}, guide = { neff: +(wg0.neff ?? 2.44), ng: +(wg0.ng ?? 4.2), loss: +(wg0.loss ?? 2) };
  const insert = (comp, port, L) => { if (L < 1e-9) return; const id = '_g' + ++n, w = c.wires.find(q => (q.a.c === comp && q.a.p === port) || (q.b.c === comp && q.b.p === port)); if (!w) return; c.comps.push({ id, type: 'wg', x: 0, y: 0, rot: 0, params: { ...guide, L } }); const far = w.a.c === comp && w.a.p === port ? 'b' : 'a', end = w[far]; w[far] = { c: id, p: 0 }; c.wires.push({ id: '_w' + n, a: { c: id, p: 1 }, b: end }); };
  if (lay.ring) { const G = lay.ring; insert(lay.net.laser.id, 0, lay.lead.len + G.ext - sum(lay.net.lead)); lay.outs.forEach(o => insert(G.id, o.port, o.path.len + G.ext - o.extra)); return c; }
  for (const a of lay.arms) { const wgs = a.parts.filter(p => p.type === 'wg'), body = (cp[a.stage].path + cp[a.stage + 1].path) / 2, L = a.got + body; if (wgs.length) { const f = L / a.want; if (a.want > 0) wgs.forEach(p => { find(p.id).params.L = p.params.L * f; }); else find(wgs[0].id).params.L = L; } else insert(cp[a.stage].id, a.j ? 3 : 2, L); }
  insert(lay.net.laser.id, 0, lay.lead.len + cp[0].path / 2 - sum(lay.net.lead)); lay.outs.forEach((o, j) => insert(cp.at(-1).id, 2 + j, o.path.len + cp.at(-1).path / 2 - o.extra)); return c;
}
/** Smallest free distance between guides that are not meant to couple, and sharpest bend. */
export function check(lay) {
  const pts = []; let i = 0; for (const p of lay.paths) { for (const s of p.stations(0.02, 1)) { const q = p.at(s); pts.push({ i, s, x: q.x, y: q.y, w: p.width(s), p }); } i++; }
  let gap = Infinity, where = null; for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) { const A = pts[a], B = pts[b], d = Math.hypot(A.x - B.x, A.y - B.y); if (d >= gap + 1) continue; if (A.i === B.i ? Math.abs(A.s - B.s) < Math.PI * R * 0.95 : (A.p.part && A.p.part === B.p.part) || joined(lay, A, B)) continue; const f = d - (A.w + B.w) / 2; if (f < gap) { gap = f; where = [A.x, A.y]; } }
  const bend = Math.min(...lay.paths.flatMap(p => p.segs.filter(g => g.k).map(g => 1 / Math.abs(g.k)))), cg = Math.min(...lay.couplers.map(c => c.gap));
  return { gap, where, bend, coupler: cg, ok: gap >= 1.5 && bend >= 4.999 && cg >= 0.2 - 1e-9 };
}
function joined(lay, A, B) { // neighbours in one line: skip points near the common end
  for (const [p, q] of [[A, B], [B, A]]) { const e = p.p.at(p.p.len); for (const s of [0, q.p.len]) { const z = q.p.at(s); if (Math.hypot(e.x - z.x, e.y - z.y) < 1e-6 && p.p.len - p.s + Math.abs(q.s - s) < 16) return true; } const b = p.p.at(0), z = q.p.at(0); if (Math.hypot(b.x - z.x, b.y - z.y) < 1e-6 && p.s + q.s < 16) return true; } return false;
}
