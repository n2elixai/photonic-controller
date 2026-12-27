// Packages on the board below each chip, their pads, wires and links for board.js. kind: tia amplifier, adc, cpu, dac, drv driver of the heater; ch: channel when each has its own.
import { tx } from './lang.js'; import { padsOf } from './metal.js';
export function packages(lay) {
  if (lay.units) return network(lay); if (lay.row) return row(lay); const W = lay.box.x1, { s, half, pads, bottom } = padsOf(lay), py = pads[0][1], ey = py - 30 * s, X = x => lay.ring ? x * s : W - x * s; // Mach-Zehnder: sensor on the right, so the electronics run from right to left
  return { s, pad: half, chipY: bottom, x0: 0, x1: W, y0: ey - 17 * s, pads, parts: [['tia', 22, 22, 14, 2], ['adc', 47, 14, 14, 2], ['cpu', 73, 24, 17, 3], ['dac', 99, 14, 14, 3], ['drv', 124, 22, 14, 4]].map(([kind, x, w, q, id]) => ({ kind, name: PART()[kind], x: X(x), y: ey, w: w * s, h: q * s, id })), joins: [[[0, 1], 0, [1, 1]], [[2, 3], 4, [4, 4]]], links: [[0, 1, 1, 2], [1, 2, 3, 2], [2, 3, 3, 3], [3, 4, 1, 4]] };
}
export const PART = () => ({ tia: tx`Yükselteç`, adc: 'ADC', cpu: tx`İşlemci`, dac: 'DAC', drv: tx`Sürücü` });
/** Network: pads and metal come with the chip; the electronics stand below their pads. */
function network(lay) {
  const W = lay.box.x1, s = 3, ey = lay.box.y0 - 50, a = (lay.pads[5][0] + lay.pads[9][0]) / 2, b = (lay.pads[0][0] + lay.pads[4][0]) / 2, name = PART();
  return { s, pad: 8, chipY: lay.box.y0, x0: 0, x1: W, y0: ey - 56, pads: lay.pads, parts: [['tia', 0, 30, 14, 2, ' (4)'], ['adc', 0.27, 24, 14, 2, ' (4)'], ['cpu', 0.5, 26, 17, 3, ''], ['dac', 0.73, 20, 14, 3, ' (3)'], ['drv', 1, 32, 14, 4, ' (3)']].map(([kind, u, w, h, id, n]) => ({ kind, name: name[kind] + n, x: a + (b - a) * u, y: ey, w: w * s, h: h * s, id })), joins: [[[5, 6, 7, 8, 9], 0, lay.nets.slice(5).map(n => n.id)], [[0, 1, 2, 3, 4], 4, lay.nets.slice(0, 5).map(n => n.id)]], links: [[0, 1, 4, 2], [1, 2, 3, 2], [2, 3, 3, 3], [3, 4, 3, 4]] };
}
/** Three rings: an amplifier and a driver below each of them, one processor for all. */
function row(lay) {
  const W = lay.box.x1, ey = lay.box.y0 - 34, mid = ([a], [b]) => (a + b) / 2, name = PART(), parts = lay.row.flatMap(({ pads: q }, i) => [['tia', mid(q[0], q[1]), 28, 2], ['drv', mid(q[2], q[3]), 34, 9 + i]].map(([kind, x, w, id]) => ({ kind, ch: i, name: name[kind], x, y: ey, w, h: 16, id }))), a = parts[0].x - 20, b = parts.at(-1).x + 20; parts.push({ kind: 'cpu', name: tx`İşlemci (ADC ve DAC içinde)`, x: (a + b) / 2, y: ey - 40, w: b - a, h: 20, id: 3 });
  return { s: 2, pad: lay.half, chipY: lay.box.y0, x0: 0, x1: W, y0: ey - 60, pads: lay.pads, parts, joins: parts.slice(0, -1).map((c, j) => { const f = 2 * j; return [[f, f + 1], j, Array(2).fill((j % 2 ? 9 : 5) + c.ch)]; }), row: true, links: parts.slice(0, -1).map((c, j) => [j, 6, 2, c.id]) };
}
