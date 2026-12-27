// Coupling region of the ring in the flat (2D) solver: share that goes over in one pass, against the design value.
// node verify/ringflat.mjs K R DX [bottom]   (K, R as in the circuit, K in 0..1; "bottom": light comes in through the ring)
import { ringShape, ringPhase, share, window2d } from '../src/ring.js'; import { setup, cpu, readout } from '../src/flat.js';
const [k, R, dx] = process.argv.slice(2).map(Number), low = process.argv[5] === 'bottom', s = ringShape(R, k, k), c = { gap: s.gap1, ls: s.ls, Rb: s.Rb }; if (process.argv[5] === 'round') { c.ls = 0; c.Rb = R; c.gap = 0.2; }
const g = setup(window2d(c), { dx, ins: low ? [[0, 0], [1, 0]] : [[1, 0], [0, 0]] }), f = cpu(g); f.run(g.steps); const a = f.H.slice(); f.run(g.per / 4); const r = readout(g, a, f.H), p = x => (x * 100).toFixed(2);
console.log(`k ${k} R ${R} dx ${dx}${low ? ' from the ring' : ''}: gap ${c.gap.toFixed(3)} straight ${c.ls.toFixed(2)} bend ${c.Rb.toFixed(2)}, design ${p(share(c))} % | guide ${p(r.top)} ring ${p(r.bottom)} back ${p(r.backTop)} ${p(r.backBottom)} % | ${g.nx}x${g.ny}, ${g.steps} steps`);
