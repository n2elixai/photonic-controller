// Three rings on one guide, three laser colours: each ring takes one colour out to its own photodiode, the others go on to the next ring.
// Every unit is the single ring of placeRing(), moved. Light passes each ring once and never comes back, so the units are computed one by one and multiplied; different colours do not interfere.
import { Path } from './path.js'; import { placeRing, ringWave } from './ring.js'; import { ringPort } from './loop.js'; import { spread } from './heat.js'; import { LAM } from './device.js';
/** Distance between two colours (200 GHz) and how far below its colour a cold ring rests, nm; distance between the rings, um. */
export const SPACING = 1.6, REST = 0.7, PITCH = 100; const N = 3, G0 = { neff: 2.44, ng: 4.2 }, HALF = 8;
/** Colours in nm; lam is the first. */
export const colours = lam => Array.from({ length: N }, (_, c) => lam + c * SPACING);
/** Radius (um) near 10 whose cold resonance lies REST below colour i when the first colour is 1550 nm. All three have the same number of waves around the ring. */
export function radius(i) { const w = nm => G0.ng / (nm / 1000) - (G0.ng - G0.neff) / LAM, m = Math.round(10 * 2 * Math.PI * w(1550)); return m / (2 * Math.PI * w(1550 + i * SPACING - REST)); }
function move(u, dx, dy) { for (const p of u.paths) { p.x += dx; p.y += dy; for (const s of p.segs) { s.x += dx; s.y += dy; } } for (const c of u.couplers) { c.x += dx; c.x1 += dx; c.y += dy; } for (const h of u.heaters) { h.x += dx; h.y += dy; for (const s of [h.path, ...h.path.segs]) { s.x += dx; s.y += dy; } } for (const c of u.cells) { c.x += dx; c.y += dy; } u.pd.x += dx; u.pd.y += dy; u.ring.xc += dx; u.ring.yc = dy; return u; }
/** circuit({ R, id }) = laser, guide, one ring, two detectors. */
export function placeRow(circuit) {
  const units = []; for (let i = 0; i < N; i++) { const c = circuit({ R: radius(i), id: 'RR' + (i + 1) }), hot = structuredClone(c); hot.comps.find(q => q.type === 'ring').params.phi = 1; const u = placeRing(c, { pd: true }); u.heaters = placeRing(hot, { pd: true }).heaters; units.push(i ? move(u, i * PITCH, units[0].by.LEAD.y - u.by.LEAD.y) : u); }
  const drop = (u, id) => { u.paths.splice(u.paths.indexOf(u.by[id]), 1); delete u.by[id]; };
  units.forEach((u, i) => { if (i < N - 1) drop(u, 'EDGE1'); if (i) { const p = units[i - 1].by.OUT1, q = new Path('IN', p.x, p.y).line(u.by.LEAD.segs[0].x - p.x); u.paths[u.paths.indexOf(u.by.IN)] = q; u.by.IN = q; } });
  // four pads under each unit: two of the sensor, two of the heater; nothing crosses
  const py = units[0].pd.y - 36, box = { x0: 0, x1: units[N - 1].box.x1 + (N - 1) * PITCH, y0: py - 12, y1: units[0].box.y1 }; units.forEach(u => { const x = u.pd.x; u.pads = [[x - 4, py], [x + 19, py], [u.ring.xc - 11, py], [u.ring.xc + 11, py]]; });
  return { row: units, paths: units.flatMap(u => u.paths), couplers: units.flatMap(u => u.couplers), heaters: units.flatMap(u => u.heaters), sensors: units.map(u => u.pd), pads: units.flatMap(u => u.pads), half: HALF, cells: units.flatMap(u => u.cells), rings: units.map(u => u.ring), outs: [], arms: [], notes: [], box, by: units[0].by };
}
/** row[i][c]: light of colour c around ring i for one unit of light entering there. */
export const rowLight = (lay, lam) => ({ lams: colours(lam), row: lay.row.map(u => colours(lam).map(l => ringWave(u, { lam: l / 1000 }))) });
const p2 = z => z[0] * z[0] + z[1] * z[1], mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
/** Three heater phases -> power: at each sensor, all colours together (1 = laser power of one colour); by[i][c]: colour c at sensor i; rest[c]: what goes past all rings, before the taper at the edge; into[i][c]: field that enters unit i. more: extra loss per lap in each ring. */
export function rowResponse(light) {
  const port = light.row.map(u => u.map(ringPort)), at = (phi, more = []) => { const into = port.map(() => []), by = port.map(() => []), rest = []; for (let c = 0; c < N; c++) { let z = [1, 0]; port.forEach((u, i) => { const o = u[c](phi[i], more[i] ?? 0); into[i][c] = z; by[i][c] = p2(z) * o.drop; z = mul(z, o.field); }); rest[c] = p2(z); } const power = by.map(b => b.reduce((t, v) => t + v)); return { power, by, rest, into, drop: power[0], thru: rest[0], gain: 0 }; };
  /** Light in ring i as self.js wants it, for the fields that enter. */
  const ring = (i, into) => Object.assign((phi, more) => ({ gain: port[i].reduce((t, f, c) => t + p2(into[c]) * f(phi, more).gain * light.row[i][c].inner / light.row[i][0].inner, 0) }), { inner: light.row[i][0].inner }); return Object.assign((...phi) => at(phi), { at, ring });
}
/** Every ring on its own colour: heater phases (0 to 2 pi, set one after the other along the guide) and the power at the sensors. */
export function rowBest(light) { const phi = light.row.map((u, i) => { const [x, y] = u[i].r; return (Math.atan2(y, x) + 2 * Math.PI) % (2 * Math.PI); }); return { phi, power: rowResponse(light)(...phi).power }; }
/** Heat that reaches the other rings, by the distance between the centres. The source of spread() measured doped heaters beside straight guides: an assumption here. */
export function rowLeak(lay) { const x = lay.rings.map(r => r.xc), L = lay.rings.map(r => r.lap), each = f => x.map((a, i) => x.map((b, j) => f(Math.abs(a - b), i, j))); return { len: each((d, i, j) => i === j ? 0 : L[i] * spread(d)), tau: each(d => d * d / (4 * 89)) }; }
/** Fabrication, nm. SPREAD: standard deviation of rings across a 300 mm wafer (Su 2014, 400 x 220 nm, radius 3 um); here one shift for the whole chip, normal distribution. APARTNESS: spacing of neighbouring rings stays within this (Krishnamoorthy 2011); here an even draw of +-half of it for each ring. Both shapes are assumptions. */
export const SPREAD = 5.38, APARTNESS = 0.66;
/** Shift of each cold ring in nm: chip number no, scale 0 (none) to 1 (source). The same number always gives the same chip. */
export function shifts(no, scale = 1) { let s = Math.imul(no, 2654435761) >>> 0; const u = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296; }; const all = SPREAD * Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()); return Array.from({ length: N }, () => scale * (all + APARTNESS * (u() - 0.5))); }
/** The same shifts as phase of each ring; the drawing (GDS) stays as designed. */
export const rowBias = (lay, p) => shifts(p.no ?? 1, p.sapma ?? 0).map((d, i) => 2 * Math.PI * G0.ng * lay.rings[i].lap / 1.55 ** 2 * d / 1000);
/** How far (nm) the heaters must move each ring to its colour, whether all can (reach = most the heater does), and a first colour near 1550 nm that would suit this chip; null if it suits now. */
export function rowNeed(p, reach) {
  const F = 1.55 ** 2 / (G0.ng * 20 * Math.PI) * 1000, wrap = v => ((v % F) + F) % F, d = shifts(p.no ?? 1, p.sapma ?? 0).map(s => wrap(p.lam - 1550 + REST - s - 0.0717 * p.amb)), ok = d.every(v => v > 0.05 && v < reach - 0.05); if (ok) return { d, ok, lam: null };
  const top = Math.max(...shifts(p.no ?? 1, p.sapma ?? 0)), near = wrap(top + F / 2) - F / 2; return { d, ok, lam: 1550 + Math.ceil(near * 10) / 10 };
}
/** Share of the light that ring i passes to its sensor at another wavelength (nm), against its own peak, when its heater adds phi. */
export function line(lay, i, nm, phi) { const g = lay.rings[i], P = g.comp.params, k = lay.row[i].couplers.map(c => c.k), a = Math.exp(-P.loss * 1e-4 * Math.LN10 / 20 * g.lap), r = Math.sqrt((1 - k[0]) * (1 - k[1])) * a, t = 2 * Math.PI * (P.ng / (nm / 1000) - (P.ng - P.neff) / LAM) * g.lap + phi; return (1 - r) ** 2 / (1 + r * r - 2 * r * Math.cos(t)); }
