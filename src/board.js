// The circuit board below the chip: legs of the packages and gold tracks. Not to scale. No two tracks of the board cross or touch (tests/board.test.js).
/** Sizes in units of k: distance of the legs, of the tracks, width of a track, length of a leg, landing pad of a bond wire (half width, half length, distance of its middle from the chip). */
export const SIZE = { leg: 3, step: 1.9, track: 0.8, out: 1, half: 1.1, long: 1.8, off: 3.4 };
export const legs = (c, k) => { const o = [], n = Math.floor((c.w / k - 4) / SIZE.leg + 1e-6), x0 = c.x - n * SIZE.leg * k / 2; for (let i = 0; i <= n; i++) o.push(x0 + i * SIZE.leg * k); return o; };
/** Tracks from (from[i], y0) to (to[i], y1), both in the same order from left to right. Each goes down, across and down again; those that would meet take another height. down: 1 when y1 is below y0. */
export function route(from, to, y0, y1, k) {
  const n = from.length, step = SIZE.step * k, lv = Array(n).fill(0), gap = 1.6 * k; for (let i = n - 1; i >= 0; i--) if (to[i] >= from[i] && i < n - 1 && to[i + 1] >= from[i + 1] && to[i] > from[i + 1] - gap) lv[i] = lv[i + 1] + 1; for (let i = 1; i < n; i++) if (to[i] < from[i] && to[i - 1] < from[i - 1] && to[i] < from[i - 1] + gap) lv[i] = lv[i - 1] + 1;
  return from.map((x, i) => Math.abs(x - to[i]) < 1e-6 ? [[x, y0], [x, y1]] : [[x, y0], [x, y0 - 1.4 * k - lv[i] * step], [to[i], y0 - 1.4 * k - lv[i] * step], [to[i], y1]]);
}
/** E: parts, pads of the chip, joins = [pads, part] and links = [part, part, number of tracks, glow]; row: links go up from the last part instead of along the row. */
export function board(E) {
  const k = E.s, S = SIZE, tip = (c, up) => c.y + up * (c.h / 2 + S.out * k), all = E.parts.map(c => legs(c, k)), tracks = [], yf = E.chipY - 1.5 - S.off * k, fingers = [], from = [], to = [], ids = [], ends = [];
  for (const [pads, i, glow] of E.joins) { const c = E.parts[i], own = all[i], n = pads.length, sorted = [...pads].sort((a, b) => E.pads[a][0] - E.pads[b][0]), first = Math.round((own.length - 1 - 2 * (n - 1)) / 2); sorted.forEach((q, j) => { from.push(E.pads[q][0]); to.push(own[first + 2 * j]); ends.push(tip(c, 1)); ids.push([q, glow[pads.indexOf(q)]]); }); }
  const order = from.map((_, i) => i).sort((a, b) => from[a] - from[b]), pick = a => order.map(i => a[i]); route(pick(from), pick(to), yf - S.long * k, 0, k).forEach((l, j) => { const i = order[j]; l.at(-1)[1] = ends[i]; tracks.push({ pts: l, id: ids[i][1], pad: ids[i][0] }); fingers.push({ x: from[i], y: yf, pad: ids[i][0], id: ids[i][1] }); });
  if (E.row) { const cpu = E.parts.at(-1), up = all.at(-1), used = new Set(); for (const [i, , n, id] of E.links) { const c = E.parts[i], own = all[i], a = Math.floor((own.length - n) / 2), xs = own.slice(a, a + n), free = xs.map(x => { const j = up.map((u, q) => [Math.abs(u - x), q]).filter(([, q]) => !used.has(q)).sort((p, q) => p[0] - q[0])[0][1]; used.add(j); return up[j]; }).sort((p, q) => p - q); for (const pts of route(xs, free, tip(c, -1), tip(cpu, 1), k)) tracks.push({ pts, id }); } }
  else for (const [i, j, n, id] of E.links) { const [a, b] = E.parts[i].x < E.parts[j].x ? [i, j] : [j, i], low = Math.min(tip(E.parts[a], -1), tip(E.parts[b], -1)); for (let q = 0; q < n; q++) { const x0 = all[a].at(-1 - q), x1 = all[b][q], y = low - (1.2 + q * S.step) * k; tracks.push({ pts: [[x0, tip(E.parts[a], -1)], [x0, y], [x1, y], [x1, tip(E.parts[b], -1)]], id }); } }
  return { legs: all, fingers, tracks };
}
