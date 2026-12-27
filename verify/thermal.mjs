// How far the effective index of the 500 x 220 nm strip follows the temperature: 3D index solved with silicon and oxide a little warmer.
// dn/dT: silicon 1.8e-4 /K (Komma et al. 2012), oxide 1e-5 /K (usual value, source not checked; it adds 1 %).
import { neff } from './vector.js';
const get = x => typeof x === 'number' ? x : x.n, f = (d, dc, db) => get(neff({ w: 0.5, h: 0.22, nc: 3.476 + dc, nb: 1.444 + db, lam: 1.55, d })), e = 0.01;
for (const d of [0.02, 0.01]) { const si = (f(d, e, 0) - f(d, -e, 0)) / (2 * e), ox = (f(d, 0, e) - f(d, 0, -e)) / (2 * e), t = si * 1.8e-4 + ox * 1e-5; console.log(`cell ${d * 1000} nm: dneff/dnSi ${si.toFixed(4)}, dneff/dnOx ${ox.toFixed(4)} -> dneff/dT ${t.toExponential(3)} /K, ring ${(1550 * t / 4.2 * 1000).toFixed(1)} pm/K`); }
