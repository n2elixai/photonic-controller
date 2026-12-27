// Core and cladding index of the flat (2D) model so that one guide and the 200 nm coupler agree with the 3D solver.
import { slab } from '../src/slab.js';
const n3 = 2.44517, s3 = 0.020495, w = 0.5;
const core = nb => { let a = 2.45, b = 3.4; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; slab({ w, nc: m, nb }) < n3 ? a = m : b = m; } return (a + b) / 2; };
const split = nb => { const nc = core(nb); return slab({ w, nc, nb, gap: 0.2 }) - slab({ w, nc, nb, gap: 0.2, odd: true }); };
console.log('plain effective index method (slab 2.848, oxide 1.444): n', slab({ w, nc: 2.848, nb: 1.444 }).toFixed(4), 'split', (slab({ w, nc: 2.848, nb: 1.444, gap: 0.2 }) - slab({ w, nc: 2.848, nb: 1.444, gap: 0.2, odd: true })).toFixed(5));
let a = 1.0, b = 2.2; for (const nb of [1, 1.2, 1.444, 1.6, 1.8, 2, 2.2]) console.log(nb, core(nb).toFixed(4), split(nb).toFixed(5));
const up = split(b) > split(a); for (let i = 0; i < 50; i++) { const m = (a + b) / 2; (split(m) < s3) === up ? a = m : b = m; }
const nb = (a + b) / 2, nc = core(nb); console.log('clad', nb.toFixed(4), 'core', nc.toFixed(4), 'split', split(nb).toFixed(5));
for (const [g, t] of [[0.3, 0.008517], [0.4, 0.003593]]) console.log('gap', g, 'flat', (slab({ w, nc, nb, gap: g }) - slab({ w, nc, nb, gap: g, odd: true })).toFixed(5), '3D', t);
