// 3D numbers for src/device.js: effective index and supermode splitting of two 500 x 220 nm strips in oxide at 1550 nm.
import { neff } from './vector.js';
const o = { w: 0.5, h: 0.22, nc: 3.476, nb: 1.444, lam: 1.55 };
const lim = f => { const a = f(0.02), b = f(0.01); return [b + (b - a) / 3, b - a]; };
const t0 = Date.now(), [n0] = lim(d => neff({ ...o, d })); console.log('single', n0.toFixed(5));
for (const gap of [0.2, 0.3, 0.4, 0.6]) {
  const one = d => { const e = neff({ ...o, d, gap, guess: n0 + 0.03 }), q = neff({ ...o, d, gap, odd: true, shift: n0 - 0.002 }); return [e, q]; };
  const r = [0.02, 0.01].map(one), get = x => typeof x === 'number' ? x : x.n; const v = r.map(([e, q]) => [get(e), get(q)]);
  const dn = v.map(([e, q]) => e - q); console.log('gap', gap, 'even', v[1][0].toFixed(5), 'odd', v[1][1].toFixed(5), 'split', dn.map(x => x.toFixed(6)).join(' '), 'limit', (dn[1] + (dn[1] - dn[0]) / 3).toFixed(6), 'cross length um', (0.775 / (dn[1] + (dn[1] - dn[0]) / 3)).toFixed(2), (Date.now() - t0) / 1000 + ' s');
}
