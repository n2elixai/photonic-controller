// How the share of a coupler changes with the wavelength: the 3D solver of coupler.mjs at other wavelengths, with the dispersion of both materials.
// node verify/coupler_colour.mjs LAM(um) -> one line of JSON. Silicon: Salzberg and Villa 1957, shifted to 3.476 at 1.55 um; oxide: Malitson 1965.
import { neff } from './vector.js';
const si = l => Math.sqrt(1 + 10.6684293 / (1 - (0.301516485 / l) ** 2) + 0.0030434748 / (1 - (1.13475115 / l) ** 2) + 1.54133408 / (1 - (1104 / l) ** 2));
const ox = l => Math.sqrt(1 + 0.6961663 / (1 - (0.0684043 / l) ** 2) + 0.4079426 / (1 - (0.1162414 / l) ** 2) + 0.8974794 / (1 - (9.896161 / l) ** 2));
const lam = +process.argv[2], o = { w: 0.5, h: 0.22, nc: si(lam) - si(1.55) + 3.476, nb: ox(lam) - ox(1.55) + 1.444, lam };
const get = x => typeof x === 'number' ? x : x.n, lim = f => { const a = f(0.02), b = f(0.01); return [b + (b - a) / 3, a, b]; };
const [n] = lim(d => get(neff({ ...o, d }))), dn = [0.2, 0.3, 0.4, 0.6].map(gap => lim(d => get(neff({ ...o, d, gap, guess: n + 0.03 })) - get(neff({ ...o, d, gap, odd: true, shift: n - 0.002 }))));
console.log(JSON.stringify({ lam, nc: o.nc, nb: o.nb, n, dn: dn.map(x => x[0]), coarse: dn.map(x => x[1]), fine: dn.map(x => x[2]) }));
