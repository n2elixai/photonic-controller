// Metal of a live chip: pads and the lines to heater and sensor. The screen and the GDS file use the same points; the file draws the lines 5 um wide.
const W0 = 140.5; // width of the ring chip: pads grow with the chip
/** Pads of a chip with one heater and one sensor: two of the sensor, two of the heater. half = half their side, bottom = lower edge of the chip. A network brings its own. */
export function padsOf(lay) {
  if (lay.row) return { s: 2, half: lay.half, pads: lay.pads, bottom: lay.box.y0 }; if (lay.nets) return { s: 3, half: 8, pads: lay.pads, bottom: lay.box.y0 }; const s = lay.box.x1 / W0, t = Math.min(s, 3), py = lay.box.y0 - 6 * s, G = lay.ring, pd = lay.pd, h = lay.heaters[0], arc = G ? G.ls / 2 + G.Rb * Math.SQRT1_2 : 0, far = Math.max(arc, 6.5 * Math.max(t, 1), 4 * t + 1.6), xh = G ? [G.xc - far, G.xc + far] : [h.x - 2, h.x + h.L + doped(lay.apart).clear], mid = Math.max(13.5 * t, Math.min(pd.x + pd.L / 2, lay.box.x1 - 13.5 * t)); // on a wide chip a pad would hang over the edge
  return { s, half: 4 * t, bottom: py - 7 * s, pads: [[mid - 8 * t, py], [mid + 8 * t, py], [xh[0], py], [xh[1], py]] };
}
/** Width of the lines in the file, um. Half width and centre of the doped strips beside the heated guide. */
export const LINE = 5;
/** Doped heater by the distance of the other arm: centre of the metal rails beside the guide, half width of the slab, width of the rails, distance of the line that comes down at the right end, inner edge of the N++ strips (5 um between them, SiEPIC EBeam kit). The screen does not go below 12. Below 12 um the slab would reach the other arm: then all lines inside the chip stay 3 um wide and 3 um apart, finer than Applied Nanotools allows (5 and 8). */
export const doped = (apart = 32) => apart >= 12 ? { rail: 6.5, slab: 9, line: 5, clear: 8, doping: 2.5 } : { rail: 3, slab: 4.5, line: 3, clear: 5, doping: 1.5 };
/** Sheet resistance, ohm per square, measured in partly etched (90 nm) silicon of the OpSIS process: N at 5e17 and N++ at 5e20 per cm3, Baehr-Jones et al., arXiv 1203.0767, Sec. 2. CORE: a 220 nm guide against that slab, 3.87 / 13.6 kohm as measured for P by Harris et al., arXiv 1410.3616; taken over for N (assumption, 3 % of the whole). */
export const SHEET = { n: 7000, npp: 58 }, CORE = 3.87 / 13.6, GUIDE = 0.5;
/** Resistance (kohm) of the doped heater as drawn, L um long. The current crosses the guide: contact, N++, N slab, guide, N slab, N++, contact. The shape is the same all along, so the pieces add up. Contacts and the rise with temperature are left out: neither is in the sources. sheet: other values, for the check. */
export function ohms(L, apart = 32, sheet = SHEET) { const { rail, doping } = doped(apart), side = rail - 0.5 - doping, slab = doping - GUIDE / 2; return (2 * (side * sheet.npp + slab * sheet.n) + GUIDE * CORE * sheet.n) / L / 1e3; }
const rect = (x0, y0, x1, y1) => [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)], wide = ([[a, b], [c, d]], h = LINE / 2) => rect(Math.min(a, c) - h, Math.min(b, d) - h, Math.max(a, c) + h, Math.max(b, d) + h), square = ([x, y], h) => rect(x - h, y - h, x + h, y + h);
/** Bond pads of the file. Tyndall packaging rules 1.7 (2024): one row along the lower edge, centred, at least 150 um apart, 50 to 500 um from the edge, at least 50 x 70 um; 100 um square is our choice. Applied Nanotools: opening 5 um inside the metal, routing metal at least 5 um wide and 8 um apart. */
export const BOND = { size: 100, pitch: 150, edge: 50, inset: 5, line: 5, level: 15 };
/** From the small pads of the screen, left to right, to the bond pads: down, sideways on a level of its own, down. Lines that go left take lower levels the further right they start, the others the reverse, so none crosses another. ext: how much wider the chip gets on each side. */
export function fanOut(lay) {
  const { pads } = padsOf(lay), order = pads.map((_, i) => i).sort((a, b) => pads[a][0] - pads[b][0]), n = pads.length, mid = (lay.box.x0 + lay.box.x1) / 2, to = i => mid + (i - (n - 1) / 2) * BOND.pitch, xs = order.map(i => pads[i][0]), left = xs.map((x, i) => i).filter(i => to(i) < xs[i]), right = xs.map((x, i) => i).filter(i => to(i) >= xs[i]).reverse(), py = pads[0][1], level = i => py - 12 - BOND.level * (left.includes(i) ? left.indexOf(i) : right.indexOf(i)), yb = py - 12 - BOND.level * Math.max(left.length, right.length) - BOND.size / 2, lines = [], at = [];
  order.forEach((k, i) => { lines[k] = [[[xs[i], py], [xs[i], level(i)]], [[xs[i], level(i)], [to(i), level(i)]], [[to(i), level(i)], [to(i), yb]]]; at[k] = [to(i), yb]; }); return { lines, at, ext: Math.max(0, ((n - 1) * BOND.pitch + BOND.size) / 2 + BOND.edge - (lay.box.x1 - lay.box.x0) / 2), bottom: yb - BOND.size / 2 - BOND.edge };
}
/** Names of the pads for the text layer: S sensor, H heater, a and b the two ends; COM is a shared return. */
export const padNames = lay => lay.nets ? ['H0a', 'H0b', 'H1', 'H2', 'COM H', 'S0', 'S1', 'S2', 'S3', 'COM S'] : (lay.row ?? [lay]).flatMap((_, i) => ['S' + i + 'a', 'S' + i + 'b', 'H' + i + 'a', 'H' + i + 'b']);
/** Every shape besides the silicon guides, as boxes [x0, y0, x1, y1] by layer; nets: metal that belongs together, for the check. kind: the sensor. */
export function wiring(lay, kind = 'pd') {
  const { pads: all } = padsOf(lay), fan = fanOut(lay), o = { slab: [], n: [], npp: [], ge: [], si: [], heater: [], via: [], metal: [], open: fan.at.map(p => square(p, BOND.size / 2 - BOND.inset)) }, nets = [], own = kind === 'pd' || kind === 'pt';
  const D = doped((lay.units?.[0] ?? lay).apart);
  const net = (name, pad, lines, more = []) => { const b = [...lines.map(l => wide(l, D.line / 2)), ...more, ...(pad ? [...fan.lines[all.indexOf(pad)].map(l => wide(l, BOND.line / 2)), square(fan.at[all.indexOf(pad)], BOND.size / 2)] : [])]; nets.push({ name, boxes: b }); o.metal.push(...b); };
  // doped heater: slab and doping on both sides of the guide; the lower rail stops short of the line that comes down at its right end
  const RAIL = D.rail, SLAB = D.slab, rails = h => { o.slab.push(rect(h.x, h.y - SLAB, h.x + h.L, h.y + SLAB)); o.n.push(o.slab.at(-1)); const r = [-1, 1].map(u => { const x1 = h.x + h.L - (u < 0 ? 3 : 0), y = h.y + u * RAIL; o.npp.push(rect(h.x, h.y + u * D.doping, h.x + h.L, h.y + u * (RAIL + 1.5))); o.via.push(rect(h.x + 1, y - 0.5, x1 - 1, y + 0.5)); return rect(h.x, y - D.line / 2, x1, y + D.line / 2); }); return r; };
  const sensors = lay.sensors ?? [lay.pd]; for (const d of sensors) { if (own) { o.si.push(rect(d.x, d.y - 2.5, d.x + d.L, d.y + 2.5)); o.ge.push(rect(d.x, d.y - d.w / 2, d.x + d.L, d.y + d.w / 2)); } if (own) for (const x of [d.x + 2, d.x + d.L - 2]) o.via.push(square([x, d.y], 0.5)); } // an LDR is a separate part on top of the metal
  if (lay.nets) {
    const r = lay.heaters.map(rails), at = new Map(); // rails go to the net whose line starts on them
    lay.nets.forEach((n, i) => { const more = []; for (const [[x, y]] of n.lines) lay.heaters.forEach((h, k) => [-1, 1].forEach((u, m) => { if (Math.abs(y - h.y - u * RAIL) < 1e-6 && Math.abs(x - (m ? h.x + h.L : h.x)) < 1e-6 && !at.has(k + '.' + m)) { at.set(k + '.' + m, i); more.push(r[k][m]); } })); net('n' + i, lay.pads[i], n.lines, more); });
  } else for (const part of lay.row ?? [lay]) {
    const d = part.pd, h = part.heaters[0], G = part.ring, pads = part.pads ?? all, y0 = G?.yc ?? 0; [d.x + 2, d.x + d.L - 2].forEach((x, i) => { const [px, py] = pads[i]; net('sensor' + i, pads[i], [[[x, d.y], [x, d.y - 5]], [[x, d.y - 5], [px, d.y - 5]], [[px, d.y - 5], [px, py]]]); });
    if (G) { const a = G.Rb * Math.SQRT1_2, xl = G.xc - G.ls / 2 - a, xr = G.xc + G.ls / 2 + a, up = Math.max(0, 13 - 2 * a), out = Math.max(0, 6.5 - (xr - xl) / 2), y1 = y0 + a + up, // ends of the arcs too close for 8 um: heater metal goes on by up and out, router metal lies on its end, 5 x 5 um
        land = (x, y, dx, dy) => { o.heater.push(rect(Math.min(x, x + dx) - 2.5, Math.min(y, y + dy) - 2.5, Math.max(x, x + dx) + 2.5, Math.max(y, y + dy) + 2.5)); return square([x + dx, y + dy], 2.5); };
      net('heater', null, [[[xl, y1], [xr, y1]]], [land(xl, y0 + a, 0, up), land(xr, y0 + a, 0, up)]); [[xl, 2, -out], [xr, 3, out]].forEach(([x, i, dx]) => { const [px, py] = pads[i]; net('heater', pads[i], [[[x + dx, y0 - a], [px, y0 - a]], [[px, y0 - a], [px, py]]], [land(x, y0 - a, dx, 0)]); }); }
    else { const r = rails(h), [p, q] = [pads[2], pads[3]]; net('heater-', p, [[[h.x, h.y - RAIL], [p[0], h.y - RAIL]], [[p[0], h.y - RAIL], p]], [r[0]]); net('heater+', q, [[[h.x + h.L, h.y + RAIL], [q[0], h.y + RAIL]], [[q[0], h.y + RAIL], q]], [r[1]]); }
  }
  return { ...o, nets, bond: fan.at, ext: fan.ext, box: { x0: lay.box.x0 - fan.ext, x1: lay.box.x1 + fan.ext, y0: fan.bottom, y1: lay.box.y1 } };
}
/** Closest distance between metal of different pieces (corner to corner counts as the larger of the two sides). */
export function apartOf(nets) { let d = Infinity; for (let i = 0; i < nets.length; i++) for (let j = i + 1; j < nets.length; j++) for (const a of nets[i].boxes) for (const b of nets[j].boxes) d = Math.min(d, Math.max(a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3])); return d; }
