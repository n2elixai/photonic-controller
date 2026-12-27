// One input, four outputs: three equal Mach-Zehnders. A sends the light up or down, B (up) and C (down) choose between two outputs each.
// Every unit is the single Mach-Zehnder of place(), moved; its light is computed for one unit of input and multiplied along the way (only one way leads to each output, so nothing else interferes).
import { Path } from './path.js'; import { place } from './layout.js'; import { wave } from './wave.js';
import { SENSOR } from './layout.js'; import { doped } from './metal.js';
const R = 10, TAIL = 45, STEP = 17, METAL = 2, LEVEL = 13; // level: 5 um metal and 8 um between
function move(lay, dx, dy, name) {
  for (const p of lay.paths) { p.x += dx; p.y += dy; for (const s of p.segs) { s.x += dx; s.y += dy; } if (p.part) p.part = name + p.part; }
  for (const c of lay.couplers) { c.x += dx; c.x1 += dx; } for (const h of lay.heaters) { h.x += dx; h.y += dy; } lay.name = name; return lay;
}
export function placeTree(circuit, { heater, apart }) {
  const unit = () => place(circuit(), { pd: true, heater, apart }), put = (lay, id, p) => { const i = lay.paths.findIndex(q => q.id === id); if (p) { p.id = id; lay.by[id] = p; i < 0 ? lay.paths.push(p) : lay.paths[i] = p; } else if (i >= 0) { lay.paths.splice(i, 1); delete lay.by[id]; } };
  const A = move(unit(), 0, 0, 'A'), UP = 40 + (A.apart - 8) / 2, x0 = A.by.OUT1.segs[0].x, in0 = A.by.LEAD.x; put(A, 'EDGE1');
  // quarter turn, straight, quarter turn: to the upper input of the next unit
  const rise = (y, to) => { const u = Math.sign(to - y) * Math.PI / 2; return new Path('', x0, y).line(5).arc(R, u).line(Math.abs(to - y) - 2 * R).arc(R, -u); };
  [UP + 4, -UP + 4].forEach((to, j) => { const p = rise(j ? -4 : 4, to); put(A, 'OUT' + (j + 1), p); A.outs[j].path = p; });
  const x1 = A.by.OUT1.x + 2 * STEP, next = [UP, -UP].map((y, i) => { const u = move(unit(), x1 - in0, y, 'BC'[i]); put(u, 'EDGE1'); put(u, 'IN', new Path('', x1 - 2 * STEP, y + 4).line(STEP)); put(u, 'LEAD', new Path('', x1 - STEP, y + 4).line(STEP)); u.outs.forEach(o => o.path.line(TAIL)); return u; });
  const units = [A, ...next], paths = units.flatMap(u => u.paths), ends = next.flatMap(u => u.outs.map(o => o.path)), sensors = ends.map(p => ({ x: p.x, y: p.y, L: SENSOR, w: 3 })), heaters = units.map(u => u.heaters[0]);
  let top = 0, bot = 0; for (const p of paths) for (const s of p.stations(0.05)) { const y = p.at(s).y; top = Math.max(top, y); bot = Math.min(bot, y); }
  // metal, one layer: nets go left on levels that get lower to the right, so none crosses another. Sensors share one return, B and C share one.
  const xs = sensors[0].x, W = xs + 38, low = bot - 14, py = low - 5 * LEVEL - 12, { rail: r, clear } = doped(A.apart), [a, b, c] = heaters, end = h => h.x + h.L, nets = [], pads = [];
  const run = (id, col, i, starts) => { const l = low - LEVEL * i, px = 40 + 20 * i; nets.push({ id, lines: [...starts, [[col, l], [px, l]], [[px, l], [px, py]]] }); pads.push([px, py]); }, down = (h, y, x, col, l) => [[[x, y], [col, y]], [[col, y], [col, l]]];
  run(9, a.x - 3, 0, down(a, a.y - r, a.x, a.x - 3, low)); run(9, end(a) + clear, 1, down(a, a.y + r, end(a), end(a) + clear, low - LEVEL)); run(10, b.x - 17, 2, down(b, b.y - r, b.x, b.x - 17, low - 2 * LEVEL)); run(11, c.x - 4, 3, down(c, c.y - r, c.x, c.x - 4, low - 3 * LEVEL));
  run(0, end(c) + clear, 4, [...down(b, b.y + r, end(b), end(b) + clear, low - 4 * LEVEL), [[end(c), c.y + r], [end(c) + clear, c.y + r]]]);
  sensors.forEach((s, j) => { const col = xs - 14 - 20 * (3 - j); nets.push({ id: 5 + j, lines: [[[s.x + 2, s.y], [s.x + 2, s.y - 5]], [[s.x + 2, s.y - 5], [col, s.y - 5]], [[col, s.y - 5], [col, py]]] }); pads.push([col, py]); });
  nets.push({ id: 0, lines: [...sensors.map(s => [[s.x + s.L - 2, s.y], [xs + 24, s.y]]), [[xs + 24, sensors[0].y], [xs + 24, py]]] }); pads.push([xs + 24, py]);
  return { units, paths, couplers: units.flatMap(u => u.couplers), heaters, sensors, nets, pads, py, metal: METAL, arms: units.flatMap(u => u.arms), outs: ends.map(path => ({ path })), box: { x0: 0, x1: W, y0: py - 12, y1: top + 12 }, by: A.by };
}
/** Light in each unit for one unit of input. */
export const treeLight = (lay, lam) => ({ units: lay.units.map(u => wave(u, { lam: lam / 1000 })) });
/** Complex field at output j of a unit. */
export function field(light, j, phi) { let x = 0, y = 0; for (const { a, ph, h } of light.ends[j]) { const c = Math.cos(ph - phi * h), s = Math.sin(ph - phi * h); x += a[0] * c - a[1] * s; y += a[0] * s + a[1] * c; } return [x, y]; }
/** Power at the four outputs, and what enters each unit, against the three heater phases. */
export function treeResponse(light) {
  const p2 = z => z[0] * z[0] + z[1] * z[1];
  return (...phi) => { const into = [[1, 0], field(light.units[0], 0, phi[0]), field(light.units[0], 1, phi[0])], power = []; for (const u of [1, 2]) for (const j of [0, 1]) power.push(p2(into[u]) * p2(field(light.units[u], j, phi[u]))); return { power, into, drop: power[0], thru: 0, gain: 0 }; };
}
/** Closest distance between metal of different nets (lines METAL wide, pads 16 um). */
export function metalGap(lay) {
  const box = ([[x, y], [u, v]]) => [Math.min(x, u), Math.min(y, v), Math.max(x, u), Math.max(y, v)], pad = ([x, y]) => [x - 8, y - 8, x + 8, y + 8], own = lay.nets.map((n, i) => [...n.lines.map(l => box(l).map((q, k) => q + (k < 2 ? -METAL / 2 : METAL / 2))), pad(lay.pads[i])]); let d = Infinity;
  for (let i = 0; i < own.length; i++) for (let j = i + 1; j < own.length; j++) for (const a of own[i]) for (const b of own[j]) d = Math.min(d, Math.max(a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3])); return d;
}
/** Largest power that each output can get. */
export function treeBest(light) {
  const top = (u, j) => { let m = 0; for (let f = 0; f < 6.284; f += 0.005) { const z = field(light.units[u], j, f); m = Math.max(m, z[0] * z[0] + z[1] * z[1]); } return m; }; return [0, 1, 2, 3].map(t => top(0, t > 1 ? 1 : 0) * top(t > 1 ? 2 : 1, t % 2));
}
