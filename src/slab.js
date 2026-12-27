// Slab modes with H out of the plane (the electric field lies in the chip plane, as in the quasi-TE mode of a strip). Lengths in um.
const LAM = 1.55;
function root(f, lo, hi, n = 4000) { // largest root in (lo, hi)
  let b = hi, fb = f(b); for (let i = 1; i <= n; i++) { let a = hi - (hi - lo) * i / n, fa = f(a); if (fa * fb < 0) { for (let k = 0; k < 60; k++) { const m = (a + b) / 2, fm = f(m); if (fm * fb <= 0) { a = m; fa = fm; } else { b = m; fb = fm; } } return (a + b) / 2; } b = a; fb = fa; }
  return NaN;
}
/** One guide (gap = 0) or the even/odd supermode of two. */
export function slab({ w, nc, nb, gap = 0, odd = false, lam = LAM }) {
  const k0 = 2 * Math.PI / lam, p = (nc / nb) ** 2;
  return root(n => {
    const g = k0 * Math.sqrt(n * n - nb * nb), k = k0 * Math.sqrt(nc * nc - n * n);
    if (!gap) return k * Math.sin(k * w / 2) - p * g * Math.cos(k * w / 2);
    const u = g * gap / 2, H = odd ? Math.tanh(u) : 1, D = g * (odd ? 1 : Math.tanh(u)), A = H, B = p * D / k, c = Math.cos(k * w), s = Math.sin(k * w);
    return k * (B * c - A * s) + p * g * (A * c + B * s);
  }, nb + 1e-6, nc - 1e-6);
}
/** Field H(y) of the single guide, 1 in the middle. */
export function shape({ w, nc, nb, lam = LAM }) {
  const n = slab({ w, nc, nb, lam }), k0 = 2 * Math.PI / lam, g = k0 * Math.sqrt(n * n - nb * nb), k = k0 * Math.sqrt(nc * nc - n * n), e = Math.cos(k * w / 2);
  return { n, at: y => Math.abs(y) < w / 2 ? Math.cos(k * y) : e * Math.exp(-g * (Math.abs(y) - w / 2)) };
}
