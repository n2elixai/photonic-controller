// GDSII stream writer. Layer numbers are those of the open SiEPIC EBeam kit (klayout/EBeam/EBeam.lyp, read 25 December 2026): silicon 1/0, 90 nm slab 2/0, text 10/0, heater metal 11/0, router metal 12/0,
// pad opening 13/0, N 20/0, N++ 24/0, contact 40/0, floor plan 99/0. That kit has no germanium: 5/0 is the number in the generic table of gdsfactory.
import { wiring, padNames } from './metal.js'; import { TAPER, TIP } from './layout.js';
export const LAYERS = { si: 1, slab: 2, ge: 5, text: 10, heater: 11, metal: 12, open: 13, n: 20, npp: 24, via: 40, floor: 99 };
export function real8(v) { const o = new Uint8Array(8); if (!v) return o; let e = 64, m = Math.abs(v); while (m >= 1) { m /= 16; e++; } while (m < 1 / 16) { m *= 16; e--; } o[0] = (v < 0 ? 128 : 0) | e; let b = BigInt(Math.round(m * 2 ** 56)); for (let i = 7; i > 0; i--) { o[i] = Number(b & 255n); b >>= 8n; } return o; }
export function writeGds(cells, { dbu = 0.001, date = new Date() } = {}) { // cells: [{ name, polys: [{ layer, pts }], texts, refs: [{ name, x, y }] }]
  const out = [], rec = (type, dt, data = []) => { const n = data.length + 4; if (n > 65535) throw new Error('GDS record too long'); out.push(n >> 8, n & 255, type, dt); for (const b of data) out.push(b); };
  const i2 = a => a.flatMap(v => [(v >> 8) & 255, v & 255]), i4 = a => a.flatMap(v => [(v >> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255]), str = s => { const b = [...s].map(c => c.charCodeAt(0) & 127); if (b.length % 2) b.push(0); return b; }, q = v => Math.round(v / dbu);
  const t = [date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds()], tt = i2([...t, ...t]);
  rec(0, 2, i2([600])); rec(1, 2, tt); rec(2, 6, str('OPPHLAB')); rec(3, 5, [...real8(dbu), ...real8(dbu * 1e-6)]);
  for (const c of cells) {
    rec(5, 2, tt); rec(6, 6, str(c.name));
    for (const p of c.polys ?? []) { const xy = []; for (const [x, y] of p.pts) { const a = q(x), b = q(y), n = xy.length; if (n && xy[n - 2] === a && xy[n - 1] === b) continue; xy.push(a, b); } xy.push(xy[0], xy[1]); rec(8, 0); rec(13, 2, i2([p.layer])); rec(14, 2, i2([0])); rec(16, 3, i4(xy)); rec(17, 0); }
    for (const r of c.refs ?? []) { rec(10, 0); rec(18, 6, str(r.name)); rec(16, 3, i4([q(r.x), q(r.y)])); rec(17, 0); }
    for (const s of c.texts ?? []) { rec(12, 0); rec(13, 2, i2([LAYERS.text])); rec(22, 2, i2([0])); rec(16, 3, i4([q(s.x), q(s.y)])); rec(25, 6, str(s.text)); rec(17, 0); }
    rec(7, 0);
  }
  rec(4, 0); return Uint8Array.from(out);
}
export function layoutCells(lay) {
  const shift = (pts, x) => pts.map(([a, b]) => [a - x, b]), cells = [], top = { name: 'TOP', polys: [], refs: [], texts: [] };
  for (const c of lay.cells ?? lay.couplers.map(q => ({ id: q.id, x: q.x, tx: q.len / 2 }))) { cells.push({ name: c.id, polys: lay.paths.filter(p => p.part === c.id).map(p => ({ layer: LAYERS.si, pts: shift(p.outline(), c.x) })) }); top.refs.push({ name: c.id, x: c.x, y: 0 }); top.texts.push({ x: c.x + (c.tx ?? 0), y: 0, text: c.id }); }
  for (const p of lay.paths) if (!p.part) top.polys.push({ layer: LAYERS.si, pts: p.outline() });
  for (const h of lay.heaters) { if (h.path) { top.polys.push({ layer: LAYERS.heater, pts: h.path.outline() }); continue; } const y = h.y, r = (x0, y0, x1, y1) => ({ layer: LAYERS.heater, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] }); top.polys.push(r(h.x, y - 2, h.x + h.L, y + 2)); top.texts.push({ x: h.x + h.L / 2, y, text: h.id }); }
  const b = lay.box; top.polys.push({ layer: LAYERS.floor, pts: [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]] }); return [...cells, top];
}
/** A live chip with everything on it: guides, doped or metal heater, sensor, contacts, lines, pads. kind: sensor (an LDR is a separate part: only its contacts and a text are written). */
export function chipCells(lay, kind = 'pd') {
  const w = wiring(lay, kind), box = ([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], top = { name: 'TOP', polys: [], refs: [], texts: [] }, cells = [], ascii = t => t.replace(/ı/g, 'i').normalize('NFD').replace(/[^\x20-\x7e]/g, '');
  const parts = lay.units ? lay.units.flatMap(u => u.couplers.map(c => ({ id: u.name + c.id, x: c.x, y: u.by.LEAD.y - 4, tx: c.len / 2 }))) : lay.cells ?? lay.couplers.map(c => ({ id: c.id, x: c.x, y: 0, tx: c.len / 2 }));
  for (const c of parts) { cells.push({ name: ascii(c.id), polys: lay.paths.filter(p => p.part === c.id).map(p => ({ layer: LAYERS.si, pts: p.outline().map(([x, y]) => [x - c.x, y - c.y]) })) }); top.refs.push({ name: ascii(c.id), x: c.x, y: c.y }); top.texts.push({ x: c.x + (c.tx ?? 0), y: c.y, text: ascii(c.id) }); }
  for (const p of lay.paths) if (!p.part) { // the tips stay on the edge of the wider chip: taper moved out, straight guide in between
    const s = p.segs[0], side = p.w === TIP && w.ext > 0 ? Math.abs(s.x - lay.box.x0) < 1e-6 ? -1 : Math.abs(s.x - lay.box.x1) < 1e-6 ? 1 : 0 : 0, pts = p.outline(), h = p.width(p.len) / 2, inner = p.at(TAPER).x; if (!side) { top.polys.push({ layer: LAYERS.si, pts }); continue; }
    top.polys.push({ layer: LAYERS.si, pts: pts.map(([x, y]) => [x + side * w.ext, y]) }, { layer: LAYERS.si, pts: box([Math.min(inner, inner + side * w.ext), s.y - h, Math.max(inner, inner + side * w.ext), s.y + h]) }); }
  for (const h of lay.heaters) if (h.path) top.polys.push({ layer: LAYERS.heater, pts: h.path.outline() });
  for (const k of ['si', 'slab', 'ge', 'heater', 'metal', 'open', 'n', 'npp', 'via']) for (const b of w[k]) top.polys.push({ layer: LAYERS[k], pts: box(b) });
  lay.heaters.forEach((h, i) => { if (!h.path || !(i % (lay.row ? lay.heaters.length / lay.row.length : lay.heaters.length))) top.texts.push({ x: h.path ? h.x : h.x + h.L / 2, y: h.y, text: 'HEATER' + (lay.units ? i : lay.row ? i * lay.row.length / lay.heaters.length : '') }); }); (lay.sensors ?? [lay.pd]).forEach((d, i) => top.texts.push({ x: d.x + d.L / 2, y: d.y, text: ({ pd: 'PHOTODIODE', pt: 'PHOTOTRANSISTOR' }[kind] ?? 'LDR, SEPARATE PART') + (lay.sensors ? ' ' + i : '') }));
  padNames(lay).forEach((text, i) => top.texts.push({ x: w.bond[i][0], y: w.bond[i][1], text })); const b = w.box; top.polys.push({ layer: LAYERS.floor, pts: box([b.x0, b.y0, b.x1, b.y1]) }); return [...cells, top];
}
