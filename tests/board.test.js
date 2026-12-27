import test from 'node:test'; import assert from 'node:assert/strict'; import { board, legs, route, SIZE } from '../src/board.js';
const boxes = (t, k) => t.pts.slice(1).map(([c, d], i) => { const [a, b] = t.pts[i], h = SIZE.track * k / 2; return [Math.min(a, c) - h, Math.min(b, d) - h, Math.max(a, c) + h, Math.max(b, d) + h]; }), gap = 0.15, meet = (p, q) => p[0] < q[2] + gap && q[0] < p[2] + gap && p[1] < q[3] + gap && q[1] < p[3] + gap;
export function check(E) {
  const { legs: L, fingers, tracks } = board(E), k = E.s; assert.equal(fingers.length, E.pads.length); assert.equal(tracks.length, E.pads.length + E.links.reduce((t, l) => t + l[2], 0));
  tracks.forEach((a, i) => tracks.slice(i + 1).forEach((b, j) => { for (const p of boxes(a, k)) for (const q of boxes(b, k)) assert.ok(!meet(p, q), `tracks ${i} and ${i + 1 + j}`); }));
  for (const f of fingers) { assert.equal(f.x, E.pads[f.pad][0]); assert.ok(f.y + SIZE.long * k < E.chipY - 1.5); } // on the board, below the chip
  const ends = tracks.flatMap(t => [t.pts[0], t.pts.at(-1)]), on = ([x, y]) => E.parts.some((c, i) => L[i].some(u => Math.abs(u - x) < 1e-6) && Math.abs(Math.abs(y - c.y) - c.h / 2 - SIZE.out * k) < 1e-6), land = ([x, y]) => fingers.some(f => f.x === x && Math.abs(f.y - SIZE.long * k - y) < 1e-6);
  for (const e of ends) assert.ok(on(e) || land(e), 'a track ends in the air: ' + e); assert.equal(new Set(ends.map(e => e.map(v => v.toFixed(3)).join())).size, ends.length); // no two on one leg
  for (const t of tracks) for (const b of boxes(t, k)) { assert.ok(b[1] > E.y0 && b[0] > E.x0 && b[2] < E.x1, 'on the board'); for (const c of E.parts) assert.ok(!meet(b, [c.x - c.w / 2, c.y - c.h / 2, c.x + c.w / 2, c.y + c.h / 2]), 'a track runs below a package: ' + c.kind); }
}
test('tracks that change places take different heights', () => { const t = route([0, 10, 20], [30, 40, 50], 0, -40, 1); assert.equal(new Set(t.map(l => l[1][1])).size, 3); assert.ok(legs({ x: 0, w: 14 }, 1).length === 4); });
test('board of every chip: wires land on the board, gold tracks go on to the packages, none cross', async () => {
  const { createRequire } = await import('node:module'), rq = createRequire(import.meta.url); for (const f of ['engine', 'parts', 'examples']) rq(`../vendor/circuit/${f}.js`);
  const { CHIPS, APART } = await import('../src/chips.js'), { packages } = await import('../src/packages.js'); for (const k of Object.keys(CHIPS)) for (const d of k === 'mzi' ? [12, 32, 64] : [APART]) check(packages(CHIPS[k].place(d)));
});
