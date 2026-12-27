// Heat that leaves a heater and reaches other guides. Harris 2014, Fig. 4(c): phase in a guide parallel to a doped silicon resistor, read off the plot (about 5 %).
const D = [1, 2, 4, 8, 16, 32], PHASE = [6.0, 4.0, 2.15, 0.93, 0.51, 0.36]; // um, rad at the highest power
/** Warming at distance d (um) as a share of the warming of the heated guide. The plot has no value for the heated guide itself; 1 um is taken for it, so this is an upper limit. Beyond 32 um: 1/d, a small source on a thick substrate (assumption). */
export function spread(d) {
  if (d <= D[0]) return 1; const n = D.length - 1; if (d >= D[n]) return PHASE[n] / PHASE[0] * D[n] / d;
  let i = 1; while (d > D[i]) i++; return PHASE[i - 1] / PHASE[0] * (d / D[i - 1]) ** (Math.log(PHASE[i] / PHASE[i - 1]) / Math.log(D[i] / D[i - 1]));
}
/** Distance from a point to a heater (a line along x). */
export const away = (h, x, y) => Math.hypot(x - Math.max(h.x, Math.min(h.x + h.L, x)), y - h.y);
const along = (path, h, f = spread) => { let t = 0; const n = Math.ceil(path.len / 0.5), d = path.len / n; for (let i = 0; i < n; i++) { const p = path.at((i + 0.5) * d); t += f(away(h, p.x, p.y)) * d; } return t; };
const DIFF = 89; // um^2/us, silicon: 148 W/mK / (2330 kg/m^3 * 712 J/kgK), textbook values
/** len[i][j]: um of guide in unit i, heated arm minus the other, that count as warm as heater j. The heated arm of a unit is left out for its own heater: that is the measured device. tau[i][j]: extra delay in us, d^2 / 4D. */
export function leakage(units, f = spread) {
  const hs = units.map(u => u.heaters[0]); return {
    len: units.map((u, i) => { const hot = u.arms.find(a => a.hs), cold = u.arms.find(a => !a.hs); return hs.map((h, j) => (i === j ? 0 : along(hot.path, h, f)) - along(cold.path, h, f)); }),
    tau: hs.map((a, i) => hs.map((b, j) => { const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.L, b.x + b.L)), d = i === j ? units[i].apart : Math.hypot(dx, a.y - b.y); return d * d / (4 * DIFF); }))
  };
}
