/* Photonic circuit engine: no DOM, runs in the browser and in Node.
 *
 * Every port carries an outgoing wave b and an incoming wave a, |b|^2 = power (W).
 * b = S a + s, and a wire joins two ports: a_i = b_peer(i). An open port is
 * perfectly matched (a = 0). Time convention exp(+i w t), so propagation is exp(-i beta L).
 *
 * Waveguide: beta = 2 pi [ng/lambda - (ng - neff)/lambda0], lambda0 = 1550 nm.
 * That is neff at 1550 nm with a constant group index: a pure delay plus a carrier
 * phase, so the frequency and time domain use exactly the same model.
 */
(function (root) {
  'use strict';
  const C = 299792458, REF = 1550e-9, TAU = 2 * Math.PI;

  /* Symmetric (reciprocal) S matrix from [i, j, re, im] entries. */
  function smat(n, entries) {
    const S = new Float64Array(2 * n * n);
    for (const [i, j, re, im] of entries) {
      S[2 * (i * n + j)] = S[2 * (j * n + i)] = re;
      S[2 * (i * n + j) + 1] = S[2 * (j * n + i) + 1] = im;
    }
    return { kind: 'S', n, S };
  }
  const delay = (L, neff, ng, lossDb, phase) =>
    ({ kind: 'delay', n: 2, L, neff, ng, lossDb: lossDb || 0, phase: phase || 0 });

  function compile(circuit, defs) {
    const prims = [], peer = [], portOf = new Map(), errors = [];
    for (const c of circuit.comps) {
      const ex = defs[c.type].expand(c.params), bases = [];
      for (const p of ex.prims) {
        bases.push(peer.length);
        prims.push(Object.assign({}, p, { base: peer.length, comp: c.id }));
        for (let i = 0; i < p.n; i++) peer.push(-1);
      }
      for (const [p, i, q, j] of ex.links || []) {
        peer[bases[p] + i] = bases[q] + j; peer[bases[q] + j] = bases[p] + i;
      }
      ex.prims.forEach((p, k) => { if (p.inPrims) prims[prims.length - ex.prims.length + k].inputs = p.inPrims.map(q => bases[q]); });
      ex.ext.forEach(([p, i], k) => portOf.set(c.id + ':' + k, bases[p] + i));
    }
    for (const w of circuit.wires) {
      const i = portOf.get(w.a.c + ':' + w.a.p), j = portOf.get(w.b.c + ':' + w.b.p);
      if (i === undefined || j === undefined || i === j || peer[i] >= 0 || peer[j] >= 0) { errors.push(w.id); continue; }
      peer[i] = j; peer[j] = i;
    }
    return { prims, peer, portOf, errors, N: peer.length, sources: prims.filter(p => p.kind === 'src') };
  }

  /* Complex transfer of a delay line at wavelength lam. */
  function lineFactor(p, lam) {
    const phi = TAU * p.L * (p.ng / lam - (p.ng - p.neff) / REF) + p.phase;
    const m = Math.pow(10, -p.lossDb / 20);
    return [m * Math.cos(phi), -m * Math.sin(phi)];
  }
  const lineDelay = p => p.ng * p.L / C;

  /* 0..1 level of a repeating bit pattern with smooth edges; dark before t = 0 */
  /* data with shifted edges: edge j starts at j + slip(j) bit periods; x = time in bit periods */
  function slipped(level, x, slip) {
    const k = Math.floor(x), ease = f => f <= 0 ? 0 : f >= 0.3 ? 1 : 0.5 * (1 - Math.cos(Math.PI * f / 0.3)); let v = level(k - 4);
    for (let j = k - 3; j <= k + 3; j++) { const d = level(j) - level(j - 1); if (d) v += d * ease(x - j - slip(j)); }
    return v;
  }
  function bitLevel(bits, rate, t, slip) {
    if (slip) return slipped(k => k < 0 ? 0 : +bits[k % bits.length], t * rate, slip);
    if (t < 0) return 0;
    const x = t * rate, k = Math.floor(x), f = x - k, e = 0.3, n = bits.length;
    const now = +bits[k % n], prev = k ? +bits[(k - 1) % n] : 0;
    return f >= e ? now : prev + (now - prev) * 0.5 * (1 - Math.cos(Math.PI * f / e));
  }
  /* Logic gate: input power -> level by a steep threshold, output is fresh light. */
  const above = (w, th) => { const x = Math.pow(w / th, 8); return x > 1e12 ? 1 : x / (1 + x); };
  function gateLevel(g, powers) {
    const a = above(powers[0], g.threshold), b = powers.length > 1 ? above(powers[1], g.threshold) : 0;
    const v = g.fn === 'not' ? a : /and$/.test(g.fn) ? a * b : /^xn?or$/.test(g.fn) ? a + b - 2 * a * b : a + b - a * b;
    return /^(not|nand|nor|xnor)$/.test(g.fn) ? 1 - v : v;
  }
  const gatePower = (g, y) => g.power * (g.floor + (1 - g.floor) * y);

  /* Two-ports steered by the power of a control beam: a switch, or a phase shift proportional to power. */
  /* Semiconductor optical amplifier: Agrawal and Olsson 1989, cut into slices so that internal loss can be
   * included. State y[k] = gain exponent of slice k at the gain peak, l = loss exponent per slice.
   * Light of wavelength lam sees s y, s = shape(lam) <= 1, and x = s y - l. All colours share the state:
   *   dy/dt = (h0 - y) / tau - sum over lam of P D(y) / (tau Psat),   D(y) = s y (exp(x) - 1) / x,
   * P = power entering the slice from both sides. Field gain exp[(sum x + i alpha sum (y - h0)) / 2].
   * The curve keeps its place and form while the gain saturates.
   * Without loss the slices add up exactly to the lumped equation. Transit time is neglected. */
  const phi = x => Math.abs(x) < 1e-6 ? 1 + x / 2 : Math.expm1(x) / x;
  const phi1 = x => Math.abs(x) < 1e-3 ? 0.5 + x / 3 : (Math.exp(x) - phi(x)) / x;
  const shape = (p, lam) => Math.exp(-(((lam - p.peak) / p.width) ** 2));
  /* flows: [{ s, w: [power entering port 0, port 1] }], one per wavelength */
  const pull = (p, h, flows, Ps, k) => { /* sum of c D(h) and its derivative */
    let v = 0, d = 0;
    for (let q = 0; q < flows.length; q++) { const s = flows[q].s, c = Ps[q][k] / p.pSat, x = s * h - p.l, f = phi(x); v += c * s * h * f; d += c * s * (f + s * h * phi1(x)); }
    return [v, d];
  };
  function through(p, y, { s, w }) { /* power entering each slice */
    const n = y.length, P = new Float64Array(n); let f = w[0], b = w[1];
    for (let k = 0; k < n; k++) { P[k] += f; f *= Math.exp(s * y[k] - p.l); const j = n - 1 - k; P[j] += b; b *= Math.exp(s * y[j] - p.l); }
    return P;
  }
  function soaSteady(p, flows) {
    const n = p.slices, y = new Float64Array(n).fill(p.h0); if (!flows.some(q => q.w[0] + q.w[1] > 0)) return y;
    for (let it = 0, damp = 1, last = Infinity; it < 400; it++) {
      const Ps = flows.map(q => through(p, y, q)); let most = 0;
      for (let k = 0; k < n; k++) {
        let h = p.h0; /* h + c D(h) = h0, convex: Newton from above */
        for (let i = 0; i < 60; i++) { const [v, g] = pull(p, h, flows, Ps, k), d = (h + v - p.h0) / (1 + g); h -= d; if (Math.abs(d) < 1e-14) break; }
        const d = h - y[k]; most = Math.max(most, Math.abs(d)); y[k] += damp * d;
      }
      if (most < 1e-12) break; if (most > 0.9 * last) damp = Math.max(0.05, damp * 0.7); last = most;
    }
    return y;
  }
  /* Spontaneous emission, one polarization, photons per second and hertz leaving port 0 and port 1.
   * dS/dz = (g - a) S + nsp g with nsp g = g + const: inversion gets worse as the gain saturates. */
  function soaNoise(p, y, lam) {
    const n = y.length, s = shape(p, lam), c = (p.nsp - 1) * p.h0; let f = 0, b = 0; if (!p.nsp) return [0, 0];
    for (let k = 0; k < n; k++) { const z = y[n - 1 - k], x = s * y[k] - p.l, u = s * z - p.l; f = f * Math.exp(x) + s * (y[k] + c) * phi(x); b = b * Math.exp(u) + s * (z + c) * phi(u); }
    return [b, f];
  }
  /* Four-wave mixing. Two waves i, k travelling the same way beat at W = w_i - w_k and modulate the gain:
   *   dy = -y B [1 / (Psat (1 + P/Psat + i W tau)) + eps / (1 + i W tau_fast)],   B = E_i E_k*,
   * the slow part being the carrier density, the fast one intraband effects (carrier heating). A wave j passing
   * through the modulated gain radiates at w_i + w_j - w_k. B is followed along the amplifier together with the
   * change the modulated gain makes to it. Power taken from the input waves is neglected. */
  const FAST = 0.65e-12;
  function mixState(p, y, flows) { /* mean power in each slice over Psat, weighted by the gain curve: all, and each direction */
    const n = y.length, co = [new Float64Array(n), new Float64Array(n)];
    for (const { s, w } of flows) for (const d of [0, 1]) if (w[d] > 0) { const P = through(p, y, { s, w: d ? [0, w[1]] : [w[0], 0] }); for (let k = 0; k < n; k++) co[d][k] += s * P[k] * phi(s * y[k] - p.l) / p.pSat; }
    return { co, all: co[0].map((v, k) => v + co[1][k]) };
  }
  /* m = { lam, lams: [i, j, k], same: i is j }; E = their fields entering at end d. Field of the product leaving the other end. */
  function soaMix(p, y, st, d, m, E) {
    const n = y.length, s = m.lams.map(l => shape(p, l)), s3 = shape(p, m.lam); let ar = 0, ai = 0;
    const beats = (m.same ? [[0, 2, 1]] : [[0, 2, 1], [1, 2, 0]]).map(([i, k, j]) => ({ i, k, j, W: TAU * C * (1 / m.lams[i] - 1 / m.lams[k]),
      Br: E[i][0] * E[k][0] + E[i][1] * E[k][1], Bi: E[i][1] * E[k][0] - E[i][0] * E[k][1], Jr: E[j][0], Ji: E[j][1] }));
    for (let q = 0; q < n; q++) {
      const u = d ? n - 1 - q : q, h = y[u], g3 = Math.exp((s3 * h - p.l) / 2), f = p.alpha * (h - p.h0) / 2, cr = Math.cos(f), ci = Math.sin(f);
      let dr = 0, di = 0;
      for (const b of beats) {
        const D = 1 + st.all[u], wt = b.W * p.tau, wf = b.W * FAST, a = D * D + wt * wt, c = 1 + wf * wf;
        const sr = -D / a / p.pSat, si = wt / a / p.pSat, fr = -p.eps / c, fi = p.eps * wf / c; /* slow and fast response */
        const w = h * Math.sqrt(s[b.i] * s[b.k]), er = w * (s3 * (sr + fr) - p.alpha * si), ei = w * (s3 * (si + fi) + p.alpha * sr); /* dy (s3 + i alpha) per B */
        const rr = h * st.co[d][u] * p.pSat * (sr + fr), ri = h * st.co[d][u] * p.pSat * (si + fi), xb = (s[b.i] + s[b.k]) / 2 * h - p.l, xj = (s[b.j] * h - p.l) / 2;
        const half = Math.exp(rr / 2), hr = half * Math.cos(ri / 2), hi = half * Math.sin(ri / 2);
        const br = b.Br * hr - b.Bi * hi, bi = b.Br * hi + b.Bi * hr, xr = er * br - ei * bi, xi = er * bi + ei * br, k = 0.5 * phi(xb + xj - (s3 * h - p.l) / 2);
        dr += k * (xr * b.Jr - xi * b.Ji); di += k * (xr * b.Ji + xi * b.Jr);
        const g = Math.exp(xb); b.Br = g * (br * hr - bi * hi); b.Bi = g * (br * hi + bi * hr);
        const gj = Math.exp(xj), jr = b.Jr; b.Jr = gj * (jr * cr - b.Ji * ci); b.Ji = gj * (jr * ci + b.Ji * cr);
      }
      dr += ar; di += ai; ar = g3 * (dr * cr - di * ci); ai = g3 * (dr * ci + di * cr);
    }
    return [ar, ai];
  }
  /* Mixing products of the first three sources that reach an amplifier, with the ends where all their waves enter.
   * back = j: the product w_j + w_i - w_i falls on wave j itself. The beat with wave i then changes the gain wave j sees;
   * this is added to the field of source j (coherent), not a new wave. */
  function mixtures(net) {
    const amps = net.prims.filter(p => p.act === 'soa' && p.mix && p.h0 > 0); if (!amps.length || net.sources.length < 2) return [];
    const owner = new Map(); for (const p of net.prims) for (let i = 0; i < p.n; i++) owner.set(p.base + i, p);
    const reach = net.sources.map(src => { /* ports entered by light of this source */
      const seen = new Set(), todo = [src.base];
      while (todo.length) {
        const q = net.peer[todo.pop()]; if (q < 0 || seen.has(q)) continue; seen.add(q); const p = owner.get(q), j = q - p.base;
        if (p.kind === 'S') { for (let i = 0; i < p.n; i++) if (p.S[2 * (i * p.n + j)] || p.S[2 * (i * p.n + j) + 1]) todo.push(p.base + i); } else if (p.n === 2) todo.push(p.base + 1 - j);
      }
      return seen;
    });
    const use = net.sources.map((s, i) => i).filter(i => amps.some(p => reach[i].has(p.base) || reach[i].has(p.base + 1))).slice(0, 3), out = [];
    for (const k of use) for (const i of use) for (const j of use) {
      const of = [i, j, k], lams = of.map(q => net.sources[q].lam); if (j < i || lams[2] === lams[0] || lams[2] === lams[1]) continue;
      const lam = Math.round(1e17 / (1 / lams[0] + 1 / lams[1] - 1 / lams[2])) / 1e17; if (!(lam > 1e-6 && lam < 2.5e-6)) continue;
      const sites = amps.flatMap(p => [0, 1].filter(d => of.every(q => reach[q].has(p.base + d))).map(d => ({ p, d })));
      if (sites.length) out.push({ shape: 'mix', lam, lams, of, same: i === j, sites });
    }
    for (const j of use) for (const i of use) if (net.sources[i].lam !== net.sources[j].lam) {
      const lams = [j, i, i].map(q => net.sources[q].lam), sites = amps.flatMap(p => [0, 1].filter(d => reach[i].has(p.base + d) && reach[j].has(p.base + d)).map(d => ({ p, d })));
      if (sites.length) out.push({ shape: 'mix', lam: lams[0], lams, of: [j, i, i], same: true, back: j, sites });
    }
    return out;
  }
  function ctlTarget(p, w) {
    if (p.act === 'soa') return soaSteady(p, w);
    if (p.act === 'phase') return w / p.pPi;
    const x = Math.pow(w / p.half, p.steep), y = x > 1e12 ? 1 : x / (1 + x);
    return p.closes ? 1 - y : y;
  }
  /* what a controlled part reads: the power at its control port, or at both ends of an amplifier for
   * each wavelength. at(port) = all power, at(port, lam) = power of that wavelength. */
  const ctlIn = (p, at, lams) => p.act === 'soa' ? lams.map(lam => ({ s: shape(p, lam), w: [at(p.base, lam), at(p.base + 1, lam)] })) : at(p.inputs[0]);
  const DARK = p => p.act === 'soa' ? [] : 0;
  const colours = net => [...new Set(net.sources.map(s => s.lam))];
  function ctlNext(p, y, w, dt) {
    if (p.act !== 'soa') return y + (ctlTarget(p, w) - y) * (1 - Math.exp(-dt * 2.2 / p.response));
    const Ps = w.map(q => through(p, y, q));
    return y.map((h, k) => { /* exponential step: stable for any power */
      const [v, g] = pull(p, h, w, Ps, k), r = (1 + g) / p.tau;
      return h + (p.h0 - h - v) / p.tau * -Math.expm1(-r * dt) / r;
    });
  }
  function ctlField(p, y, lam) { /* y: slice gains, phase / pi, or open fraction of the power */
    if (p.act === 'soa') { let H = 0; for (const h of y) H += h; const n = y.length, g = Math.exp((shape(p, lam) * H - n * p.l) / 2), f = p.alpha * (H - n * p.h0) / 2; return [g * Math.cos(f), g * Math.sin(f)]; }
    const a = Math.pow(10, -p.lossDb / 20);
    return p.act === 'phase' ? [a * Math.cos(Math.PI * y), -a * Math.sin(Math.PI * y)] : [a * Math.sqrt(p.floor + (1 - p.floor) * y), 0];
  }

  function modDrive(p, t) {
    if (p.signal === 'bits') return 1 - 2 * bitLevel(p.bits, p.rate, t, p.slip); /* 1 = light at the default bias */
    if (p.signal === 'sine') return Math.sin(TAU * p.rate * t);
    if (p.signal === 'nrz') {
      if (p.slip) return slipped(k => prbs(Math.max(0, k)), t * p.rate, p.slip);
      const x = t * p.rate, k = Math.floor(x), f = x - k, e = 0.3;
      const now = prbs(k);
      if (f >= e || k <= 0) return now;
      const prev = prbs(k - 1);
      return prev + (now - prev) * 0.5 * (1 - Math.cos(Math.PI * f / e));
    }
    return 0;
  }
  const PRBS = (() => { /* PRBS7, x^7 + x^6 + 1 */
    const out = new Int8Array(127); let s = 0x7f;
    for (let i = 0; i < 127; i++) { const b = ((s >> 6) ^ (s >> 5)) & 1; out[i] = (s & 1) ? 1 : -1; s = ((s << 1) | b) & 0x7f; }
    return out;
  })();
  const prbs = k => PRBS[((k % 127) + 127) % 127];
  const modField = (p, drive) => Math.pow(10, -p.lossDb / 20) * Math.cos((p.bias + p.swing / 2 * drive) / 2);

  /* M = I - S P. mode: {lam} for frequency domain, {lam, inst:Set} for the memoryless part in time. */
  function assemble(net, lam, inst, Mr, Mi) {
    const { N, peer } = net;
    Mr.fill(0); Mi.fill(0);
    for (let i = 0; i < N; i++) Mr[i * N + i] = 1;
    const put = (i, j, re, im) => { const k = peer[j]; if (k >= 0) { Mr[i * N + k] -= re; Mi[i * N + k] -= im; } };
    for (const p of net.prims) {
      const b = p.base;
      if (p.kind === 'S') {
        for (let i = 0; i < p.n; i++) for (let j = 0; j < p.n; j++) {
          const re = p.S[2 * (i * p.n + j)], im = p.S[2 * (i * p.n + j) + 1];
          if (re || im) put(b + i, b + j, re, im);
        }
      } else if (p.kind === 'delay' && (!inst || inst.has(p))) {
        const [re, im] = lineFactor(p, lam); put(b, b + 1, re, im); put(b + 1, b, re, im);
      } else if (p.kind === 'ctl' && !inst) {
        if (p.off) continue; const [re, im] = ctlField(p, p.y === undefined ? ctlTarget(p, DARK(p)) : p.y, lam); put(b, b + 1, re, im); put(b + 1, b, re, im);
      } else if (p.kind === 'mod' && !inst) {
        const t = modField(p, 0); put(b, b + 1, t, 0); put(b + 1, b, t, 0);
      }
    }
  }

  /* Gaussian elimination with R right-hand sides stored row by row; solution replaces B. */
  function solve(Mr, Mi, Br, Bi, N, R) {
    for (let k = 0; k < N; k++) {
      let p = k, best = 0;
      for (let i = k; i < N; i++) { const a = Mr[i * N + k], b = Mi[i * N + k], m = a * a + b * b; if (m > best) { best = m; p = i; } }
      if (best < 1e-24) return false;
      if (p !== k) {
        for (let j = k; j < N; j++) { swap(Mr, k * N + j, p * N + j); swap(Mi, k * N + j, p * N + j); }
        for (let j = 0; j < R; j++) { swap(Br, k * R + j, p * R + j); swap(Bi, k * R + j, p * R + j); }
      }
      const pr = Mr[k * N + k] / best, pi = -Mi[k * N + k] / best;
      for (let i = k + 1; i < N; i++) {
        const a = Mr[i * N + k], b = Mi[i * N + k];
        if (a === 0 && b === 0) continue;
        const fr = a * pr - b * pi, fi = a * pi + b * pr;
        for (let j = k + 1; j < N; j++) {
          const x = Mr[k * N + j], y = Mi[k * N + j];
          if (x === 0 && y === 0) continue;
          Mr[i * N + j] -= fr * x - fi * y; Mi[i * N + j] -= fr * y + fi * x;
        }
        for (let j = 0; j < R; j++) {
          const x = Br[k * R + j], y = Bi[k * R + j];
          Br[i * R + j] -= fr * x - fi * y; Bi[i * R + j] -= fr * y + fi * x;
        }
      }
    }
    for (let k = N - 1; k >= 0; k--) {
      const a = Mr[k * N + k], b = Mi[k * N + k], m = a * a + b * b;
      for (let j = 0; j < R; j++) {
        let x = Br[k * R + j], y = Bi[k * R + j];
        for (let i = k + 1; i < N; i++) {
          const u = Mr[k * N + i], v = Mi[k * N + i];
          if (u === 0 && v === 0) continue;
          x -= u * Br[i * R + j] - v * Bi[i * R + j]; y -= u * Bi[i * R + j] + v * Br[i * R + j];
        }
        Br[k * R + j] = (x * a + y * b) / m; Bi[k * R + j] = (y * a - x * b) / m;
      }
    }
    return true;
  }
  function swap(A, i, j) { const t = A[i]; A[i] = A[j]; A[j] = t; }

  /* Outgoing waves for a source of amplitude 1 at wavelength lam. null: no steady state. */
  function solveAt(net, src, lam) {
    const N = net.N;
    const w = net.work || (net.work = { r: new Float64Array(N * N), i: new Float64Array(N * N) });
    const br = new Float64Array(N), bi = new Float64Array(N);
    assemble(net, lam, null, w.r, w.i);
    br[src.base] = 1;
    return solve(w.r, w.i, br, bi, N, 1) ? { re: br, im: bi } : null;
  }

  /* Can light go round through the amplifiers with gain? Upper bound of the loop gain with unsaturated
   * amplifiers; phases are ignored, so true means "may". */
  function mayLase(net) {
    const amps = net.prims.filter(p => p.act === 'soa'), K = 2 * amps.length; if (!K) return false;
    const lam0 = net.sources.length ? net.sources[0].lam : REF; let A = new Float64Array(K * K), open = false;
    for (const p of amps) p.off = true;
    for (let s = 0; s < 40 && !open; s++) for (let j = 0; j < K; j++) {
      const f = solveAt(net, { base: amps[j >> 1].base + (j & 1) }, (s % 2 ? amps[0].peak : lam0) + ((s * 0.618034) % 1 - 0.5) * 1e-8 * (s ? 1 : 0));
      if (!f) { open = true; break; }
      for (let i = 0; i < K; i++) { const q = net.peer[amps[i >> 1].base + 1 - (i & 1)]; if (q >= 0) A[i * K + j] = Math.max(A[i * K + j], Math.exp(amps[i >> 1].slices * (amps[i >> 1].h0 - amps[i >> 1].l) / 2) * Math.hypot(f.re[q], f.im[q])); }
    }
    for (const p of amps) p.off = false;
    if (open) return true;
    let log = 0; /* spectral radius from repeated squaring */
    for (let n = 0; n < 7; n++) {
      const top = A.reduce((m, v) => Math.max(m, v), 0); if (!top) return false; log = 2 * (log + Math.log(top));
      const B = new Float64Array(K * K); for (let i = 0; i < K; i++) for (let k = 0; k < K; k++) if (A[i * K + k]) for (let j = 0; j < K; j++) B[i * K + j] += A[i * K + k] * A[k * K + j] / top / top; A = B;
    }
    return (log + Math.log(Math.max(1e-300, A.reduce((m, v) => Math.max(m, v), 0)))) / 128 > -0.02;
  }

  /* One field per source; independent sources are mutually incoherent, their powers add.
   * Gates and light-controlled parts are settled by repeated evaluation from the dark state, and the
   * controlled parts keep that state for the spectrum. .unsettled: no stable state found. */
  function steady(net) {
    const src = net.sources, into = (f, q) => f && q >= 0 ? f.re[q] ** 2 + f.im[q] ** 2 : 0;
    const level = src.map(s => s.shape === 'gate' ? gatePower(s, 0) : s.shape === 'bits' ? s.power * +s.bits[0] : s.power);
    const gates = src.map((s, i) => i).filter(i => src[i].shape === 'gate'), ctl = net.prims.filter(p => p.kind === 'ctl');
    for (const p of ctl) { p.y = ctlTarget(p, DARK(p)); p.step = 1; p.side = 0; }
    let unit = src.map(s => solveAt(net, s, s.lam)), moving = gates.length + ctl.length > 0;
    const lams = colours(net), arriving = (port, lam) => level.reduce((a, l, k) => lam === undefined || src[k].lam === lam ? a + l * into(unit[k], net.peer[port]) : a, 0);
    for (let it = 0; moving && it < 80 + gates.length + ctl.length + (ctl.some(p => p.act === 'soa') ? 200 : 0); it++) {
      const next = gates.map(i => gatePower(src[i], gateLevel(src[i], src[i].inputs.map(q => arriving(q))))), aim = ctl.map(p => ctlTarget(p, ctlIn(p, arriving, lams)));
      moving = false;
      gates.forEach((i, k) => { if (Math.abs(next[k] - level[i]) > 1e-9 * src[i].power) moving = true; level[i] = next[k]; });
      let turned = false;
      ctl.forEach((p, k) => {
        const f = ctlField(p, aim[k], p.peak), o = ctlField(p, p.y, p.peak); if (Math.hypot(f[0] - o[0], f[1] - o[1]) <= 1e-9) return;
        turned = moving = true;
        if (p.act !== 'soa') { p.y = aim[k]; return; }
        const d = aim[k].reduce((a, v, i) => a + v - p.y[i], 0);
        if (d * p.side < 0) p.step = Math.max(0.02, p.step / 2); /* damp an amplifier that feeds back on itself */
        p.side = d; p.y = p.y.map((v, i) => v + p.step * (aim[k][i] - v));
      });
      if (turned) unit = src.map(s => solveAt(net, s, s.lam));
    }
    const mixed = mixtures(net), load = new Map(mixed.flatMap(m => m.sites).map(({ p }) => [p, mixState(p, p.y, ctlIn(p, arriving, lams))])); /* before the fields are scaled in place */
    const out = unit.map((f, k) => {
      if (!f) return null; const a = Math.sqrt(level[k]);
      for (let i = 0; i < net.N; i++) { f.re[i] *= a; f.im[i] *= a; }
      f.src = src[k]; return f;
    });
    if (out.every(Boolean)) for (const m of mixed) {
      const re = new Float64Array(net.N), im = new Float64Array(net.N);
      for (const { p, d } of m.sites) {
        const q = net.peer[p.base + d], E = m.of.map(i => [out[i].re[q], out[i].im[q]]); if (E.some(e => !e[0] && !e[1])) continue;
        const [x, y] = soaMix(p, p.y, load.get(p), d, m, E), f = solveAt(net, { base: p.base + 1 - d }, m.lam); if (!f) continue;
        for (let i = 0; i < net.N; i++) { re[i] += x * f.re[i] - y * f.im[i]; im[i] += x * f.im[i] + y * f.re[i]; }
      }
      out.push({ re, im, src: m });
    }
    for (const f of out.splice(src.length)) if (f.src.back === undefined) out.push(f); else for (let i = 0; i < net.N; i++) { out[f.src.back].re[i] += f.re[i]; out[f.src.back].im[i] += f.im[i]; }
    out.unsettled = moving; out.lasing = mayLase(net); out.noise = noiseMap(net, [...new Set([...lams, ...out.filter(Boolean).map(f => f.src.lam)])]); return out;
  }

  /* Mean amplifier noise around each source wavelength: density psd (W/Hz, one polarization) and power
   * in the noise bandwidth, at every port. */
  const HC = 6.62607015e-34 * C;
  const noisy = net => net.prims.filter(p => p.act === 'soa' && p.nsp > 0);
  function noiseMap(net, lams) {
    const amps = noisy(net); if (!amps.length) return [];
    return lams.map(lam => {
      const psd = new Float64Array(net.N), pow = new Float64Array(net.N);
      for (const p of amps) soaNoise(p, p.y, lam).forEach((s, end) => {
        const f = solveAt(net, { base: p.base + end }, lam); if (!f) return;
        for (let i = 0; i < net.N; i++) { const v = s * HC / lam * (f.re[i] ** 2 + f.im[i] ** 2); psd[i] += v; pow[i] += v * p.band; }
      });
      return { lam, psd, pow };
    });
  }
  /* Optical spectrum analyser, 0.1 nm resolution, steady state: every wavelength as a line, amplifier noise of
   * both polarizations as the floor. Power (W) at the given ports. */
  function analyser(net, fields, ports, lam0, lam1) {
    const RES = 1e-10, lit = fields.filter(Boolean), x = [], n = 121;
    for (let i = 0; i <= 800; i++) x.push(lam0 + (lam1 - lam0) * i / 800);
    for (const l of new Set(lit.map(f => f.src.lam))) for (let i = -30; i <= 30; i++) { const v = l + i * RES / 10; if (v > lam0 && v < lam1) x.push(v); }
    x.sort((a, b) => a - b);
    const floor = noiseMap(net, Array.from({ length: n }, (_, i) => lam0 + (lam1 - lam0) * i / (n - 1)));
    return { x: Float64Array.from(x), y: ports.map(p => Float64Array.from(x, l => {
      let w = 0; for (const f of lit) w += (f.re[p] ** 2 + f.im[p] ** 2) * Math.exp(-4 * Math.LN2 * ((l - f.src.lam) / RES) ** 2);
      if (floor.length) { const u = (l - lam0) / (lam1 - lam0) * (n - 1), k = Math.min(n - 2, Math.floor(u)); w += 2 * (floor[k].psd[p] * (k + 1 - u) + floor[k + 1].psd[p] * (u - k)) * C * RES / l / l; }
      return w;
    })) };
  }
  function random(seed) { /* repeatable complex Gaussian numbers with <|x|^2> = 1 */
    let a = seed >>> 0; const u = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return () => { const r = Math.sqrt(-Math.log(1 - u())), f = TAU * u(); return [r * Math.cos(f), r * Math.sin(f)]; };
  }

  /* |b|^2 per input watt at the given ports, sampled finer where the curves move. */
  function spectrum(net, src, lam0, lam1, ports, opt) {
    opt = Object.assign({ base: 401, max: 4000, levels: 7, tol: 0.03 }, opt);
    const at = lam => {
      const f = solveAt(net, src, lam);
      return ports.map(p => f ? f.re[p] * f.re[p] + f.im[p] * f.im[p] : NaN);
    };
    let x = [], y = [];
    for (let i = 0; i < opt.base; i++) { const l = lam0 + (lam1 - lam0) * i / (opt.base - 1); x.push(l); y.push(at(l)); }
    if (ports.length) for (let lev = 0; lev < opt.levels && x.length < opt.max; lev++) {
      const top = ports.map((_, k) => y.reduce((m, r) => Math.max(m, r[k] || 0), 1e-30));
      const split = new Uint8Array(x.length);
      for (let i = 0; i + 1 < x.length; i++) {
        for (let k = 0; k < ports.length; k++) {
          const a = y[i][k], b = y[i + 1][k];
          if (Math.abs(a - b) > opt.tol * top[k]) split[i] = 1;
          if (i > 0) { /* bracket every turning point, narrow resonances included */
            const c = y[i - 1][k];
            if ((a - c) * (b - a) < 0 && Math.abs(2 * a - b - c) > 1e-3 * top[k]) split[i] = split[i - 1] = 1;
          }
        }
      }
      if (!split.some(Boolean)) break;
      const nx = [], ny = [];
      for (let i = 0; i < x.length; i++) {
        nx.push(x[i]); ny.push(y[i]);
        if (split[i] && nx.length < opt.max * 1.5) { const m = (x[i] + x[i + 1]) / 2; nx.push(m); ny.push(at(m)); }
      }
      x = nx; y = ny;
    }
    return { x: Float64Array.from(x), y: ports.map((_, k) => Float64Array.from(y, r => r[k])) };
  }

  /* Free spectral range, width at half depth, Q and extinction near lamC. */
  function metrics(net, src, port, x, y, lamC) {
    const n = x.length; let lo = Infinity, hi = 0;
    for (const v of y) { if (v < lo) lo = v; if (v > hi) hi = v; }
    if (!(hi > 0) || (hi - lo) < 0.01 * hi) return { min: lo, max: hi, flat: true };
    const mid = (hi + lo) / 2; let above = 0;
    for (let i = 1; i < n; i++) if ((y[i] + y[i - 1]) / 2 > mid) above += x[i] - x[i - 1];
    const dip = above > (x[n - 1] - x[0]) / 2, sg = dip ? -1 : 1;
    const f = lam => { const b = solveAt(net, src, lam); return b ? b.re[port] ** 2 + b.im[port] ** 2 : NaN; };
    const ext = []; let i = 0;
    while (i < n) { /* one extremum per excursion beyond the middle level */
      if (sg * (y[i] - mid) <= 0) { i++; continue; }
      let j = i, best = i;
      while (j < n && sg * (y[j] - mid) > 0) { if (sg * y[j] > sg * y[best]) best = j; j++; }
      if (i > 0 && j < n) ext.push(best);
      i = j;
    }
    const out = { min: lo, max: hi, dip, erDb: 10 * Math.log10(hi / Math.max(lo, 1e-30)) };
    if (!ext.length) return out;
    const refine = k => {
      let a = x[Math.max(0, k - 1)], b = x[Math.min(n - 1, k + 1)]; const g = (Math.sqrt(5) - 1) / 2;
      for (let s = 0; s < 40; s++) { const c = b - g * (b - a), d = a + g * (b - a); if (sg * f(c) > sg * f(d)) b = d; else a = c; }
      return (a + b) / 2;
    };
    let near = 0;
    ext.forEach((k, q) => { if (Math.abs(x[k] - lamC) < Math.abs(x[ext[near]] - lamC)) near = q; });
    const k = ext[near], l0 = refine(k), peak = f(l0);
    const half = (peak + (dip ? hi : lo)) / 2;
    const edge = dir => {
      let q = k; while (q > 0 && q < n - 1 && sg * (y[q] - half) > 0) q += dir;
      if (sg * (y[q] - half) > 0) return NaN;
      let a = x[q], b = q === k ? l0 : x[q - dir];
      for (let s = 0; s < 40; s++) { const m = (a + b) / 2; if (sg * (f(m) - half) > 0) b = m; else a = m; }
      return (a + b) / 2;
    };
    out.lam = l0; out.fwhm = edge(1) - edge(-1); out.q = l0 / out.fwhm;
    if (ext.length === 1 && out.fwhm > 0.3 * (x[n - 1] - x[0])) { out.fwhm = out.q = NaN; } /* wider than the view can tell */
    out.min = Math.min(lo, peak); out.erDb = 10 * Math.log10(Math.max(hi, peak) / Math.max(out.min, 1e-30));
    if (ext.length > 1) { const o = near + 1 < ext.length ? near + 1 : near - 1; out.fsr = Math.abs(refine(ext[o]) - l0); }
    return out;
  }

  /* Field envelope (sqrt W) of a source. */
  function envelope(s, t) {
    const a = Math.sqrt(s.power);
    if (s.shape === 'pulse') {
      let u = t - s.t0;
      if (s.period > 0 && u > -s.period / 2) u -= s.period * Math.floor(u / s.period + 0.5);
      return a * Math.exp(-2 * Math.LN2 * (u / s.fwhm) ** 2);
    }
    if (s.shape === 'bits') return a * bitLevel(s.bits, s.rate, t, s.slip);
    if (t <= 0) return 0;
    return t >= s.rise ? a : a * 0.5 * (1 - Math.cos(Math.PI * t / s.rise));
  }

  /* Time domain from dark. Lines longer than one step are delay lines, shorter ones act at once. */
  function transient(net, T, opt) {
    opt = Object.assign({ maxSteps: 40000, minSteps: 2000, frames: 3000 }, opt);
    const { N, peer } = net;
    dataSignals(net).forEach((s, i) => { /* one Gaussian shift per edge, at most two bit periods */
      const next = random(32452843 * (i + 1)), moves = []; s.slip = null;
      if (s.jitter > 0 && opt.jitter !== false) s.slip = k => { while (moves.length <= k) moves.push(Math.max(-2, Math.min(2, s.jitter * s.rate * Math.SQRT2 * next()[0]))); return k < 0 ? 0 : moves[k]; };
    });
    const lines = net.prims.filter(p => p.kind === 'delay'), mods = net.prims.filter(p => p.kind === 'mod' || p.kind === 'ctl');
    let want = T / opt.minSteps;
    for (const p of lines) if (p.L > 0) want = Math.min(want, lineDelay(p) / 2);
    let signal = Infinity; const fine = net.prims.some(p => p.act === 'soa') ? 100 : 12; /* a short pulse empties an amplifier well within its width */
    for (const s of net.sources) signal = Math.min(signal, s.shape === 'pulse' ? s.fwhm / fine : s.shape === 'bits' ? 1 / s.rate / 24 : s.shape === 'gate' ? s.response / 10 : Math.max(s.rise / 8, T / 5000));
    for (const m of mods) if (m.kind === 'ctl') signal = Math.min(signal, m.response / 10); else if (m.signal !== 'none') signal = Math.min(signal, 1 / m.rate / 24);
    want = Math.min(want, signal);
    const amps = noisy(net); for (const p of amps) want = Math.min(want, 0.25 / p.band);
    const dt = Math.max(want, T / opt.maxSteps), steps = Math.ceil(T / dt) + 1;
    const inst = new Set(lines.filter(p => lineDelay(p) < dt));
    const live = lines.filter(p => !inst.has(p));
    const stride = Math.max(1, Math.ceil(steps / opt.frames)), frames = Math.floor((steps - 1) / stride) + 1;
    const res = { opt, dt, steps, T, frameDt: dt * stride, frames, coarse: dt > signal * 1.5,
      merged: [...inst].filter(p => p.L > 0).length, runs: [] };

    const taps = live.map(p => {
      const d = lineDelay(p) / dt;
      if (d < 2) { const k = Math.floor(d); return { k: [k, k + 1], w: [k + 1 - d, d - k] }; }
      const k0 = Math.floor(d) - 1, D = d - k0, w = [];
      for (let i = 0; i < 4; i++) { let v = 1; for (let j = 0; j < 4; j++) if (j !== i) v *= (D - j) / (i - j); w.push(v); }
      return { k: [k0, k0 + 1, k0 + 2, k0 + 3], w };
    });
    const mo = []; for (const m of mods) mo.push({ m, out: m.base, inp: m.base + 1 }, { m, out: m.base + 1, inp: m.base });
    const K = mo.length;

    const prepare = src => {
      const Mr = new Float64Array(N * N), Mi = new Float64Array(N * N), Ir = new Float64Array(N * N), Ii = new Float64Array(N * N);
      assemble(net, src.lam, inst, Mr, Mi);
      for (let i = 0; i < N; i++) Ir[i * N + i] = 1;
      if (!solve(Mr, Mi, Ir, Ii, N, N)) return null;
      const column = c => { const r = [], a = [], b = []; for (let i = 0; i < N; i++) { const x = Ir[i * N + c], y = Ii[i * N + c]; if (x || y) { r.push(i); a.push(x); b.push(y); } } return { r, a, b }; };
      const srcCol = src.base === undefined ? null : column(src.base), lineCols = live.map(p => [column(p.base), column(p.base + 1)]);
      const modCols = mo.map(o => column(o.out)), fac = live.map(p => lineFactor(p, src.lam));
      const Gr = new Float64Array(K * K), Gi = new Float64Array(K * K); let coupled = false;
      for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) {
        const q = peer[mo[i].inp]; if (q < 0) continue;
        Gr[i * K + j] = Ir[q * N + mo[j].out]; Gi[i * K + j] = Ii[q * N + mo[j].out];
        if (Gr[i * K + j] || Gi[i * K + j]) coupled = true;
      }
      const hist = live.map(() => [0, 1, 2, 3].map(() => new Float64Array(steps)));
      const re = new Float32Array(frames * N), im = new Float32Array(frames * N);
      const br = new Float64Array(N), bi = new Float64Array(N), ur = new Float64Array(K), ui = new Float64Array(K);
      const add = (c, x, y) => { const { r, a, b } = c; for (let q = 0; q < r.length; q++) { br[r[q]] += a[q] * x - b[q] * y; bi[r[q]] += a[q] * y + b[q] * x; } };
      const advance = (n, Tr, Ti, amp, Nr, Ni) => {
        br.fill(0); bi.fill(0);
        if (srcCol) add(srcCol, amp, 0);
        for (let l = 0; l < live.length; l++) {
          const { k, w } = taps[l], h = hist[l], [fr, fi] = fac[l];
          for (let side = 0; side < 2; side++) { /* light leaving port `side` entered the other one */
            const hr = h[2 * (1 - side)], hi = h[2 * (1 - side) + 1]; let x = 0, y = 0;
            for (let q = 0; q < k.length; q++) { const m = n - k[q]; if (m >= 0) { x += w[q] * hr[m]; y += w[q] * hi[m]; } }
            if (x || y) add(lineCols[l][side], fr * x - fi * y, fr * y + fi * x);
          }
        }
        if (K) {
          for (let i = 0; i < K; i++) { const q = peer[mo[i].inp]; ur[i] = q < 0 ? 0 : Tr[i] * br[q] - Ti[i] * bi[q]; ui[i] = q < 0 ? 0 : Tr[i] * bi[q] + Ti[i] * br[q]; }
          if (Nr) for (let i = 0; i < K; i++) { ur[i] += Nr[i]; ui[i] += Ni[i]; }
          if (coupled) {
            const ar = new Float64Array(K * K), ai = new Float64Array(K * K);
            for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { ar[i * K + j] = (i === j ? 1 : 0) - (Tr[i] * Gr[i * K + j] - Ti[i] * Gi[i * K + j]); ai[i * K + j] = -(Tr[i] * Gi[i * K + j] + Ti[i] * Gr[i * K + j]); }
            solve(ar, ai, ur, ui, K, 1);
          }
          for (let i = 0; i < K; i++) add(modCols[i], ur[i], ui[i]);
        }
        for (let l = 0; l < live.length; l++) for (let side = 0; side < 2; side++) {
          const q = peer[live[l].base + side]; if (q >= 0) { hist[l][2 * side][n] = br[q]; hist[l][2 * side + 1][n] = bi[q]; }
        }
        if (n % stride === 0) { const o = n / stride * N; re.set(br, o); im.set(bi, o); }
      };
      return { src, re, im, br, bi, advance };
    };
    const runs = net.sources.map(prepare), mixed = runs.every(Boolean) ? mixtures(net) : [], blends = mixed.filter(m => m.back === undefined); for (const m of blends) runs.push(prepare(m)); /* sources first, then mixing products */
    /* Amplifier noise is one more field per source wavelength. It beats with every source of that wavelength.
     * Each amplifier end emits band-limited Gaussian noise: correlation exp(-2 B |t|), power S B. */
    const lams = colours(net), every = [...new Set([...lams, ...blends.map(m => m.lam)])], hiss = amps.length ? every.map((lam, g) => {
      const run = prepare({ lam }), of = runs.map((r, i) => i).filter(i => runs[i] && runs[i].src.lam === lam);
      const ends = amps.flatMap((m, a) => [0, 1].map(e => { const next = random(7919 * (g + 1) + 104729 * (a + 1) + 31 * e); return { m, e, k: 2 * mods.indexOf(m) + e, next, x: next(), keep: Math.exp(-2 * m.band * dt) }; }));
      return run && { lam, run, of, ends, Nr: new Float64Array(K), Ni: new Float64Array(K), re: run.re, im: run.im };
    }).filter(Boolean) : [];
    const gates = net.sources.filter(s => s.shape === 'gate'), y = new Map(gates.map(g => [g, 0]));
    const into = (p, lam) => { const q = peer[p]; if (q < 0) return 0; let w = 0; for (const r of runs) if (r && (lam === undefined || r.src.lam === lam)) w += r.br[q] ** 2 + r.bi[q] ** 2;
      for (const g of hiss) if (lam === undefined || g.lam === lam) { const x = g.run.br[q], y = g.run.bi[q]; w += x * x + y * y; for (const i of g.of) w += 2 * (x * runs[i].br[q] + y * runs[i].bi[q]); }
      return Math.max(0, w); };
    const ctl = mods.filter(m => m.kind === 'ctl'), held = new Map(ctl.map(m => [m, ctlTarget(m, DARK(m))]));
    const passing = new Map(every.map(lam => [lam, [new Float64Array(K), new Float64Array(K)]])); /* transmission of the steered parts per wavelength */
    const meters = detectors(net).map((p, k) => { /* at every step: the stored frames are too coarse for fast noise */
      const d = p.det, next = random(15485863 * (k + 1)), keep = Math.exp(-TAU * d.band * dt), out = new Float32Array(frames); let x = d.dark, first = true;
      const clean = new Float32Array(steps), beat = hiss.length ? new Float32Array(steps) : null, white = new Float32Array(steps); let c = d.dark, all = d.dark, v = 0; /* current without noise, change by amplifier noise, variance of the white noise */
      return { p, out, clean, beat, white, step(n) {
        const i = d.resp * into(p.base) + d.dark, part = first ? 1 : 1 - keep * keep, s2 = d.noise ? (2 * QE * i + d.rx ** 2) * Math.PI / 2 * d.band * part : 0, s = Math.sqrt(s2); first = false;
        let bare = i; if (beat) { const q = peer[p.base]; bare = 0; if (q >= 0) for (const r of runs) if (r) bare += r.br[q] ** 2 + r.bi[q] ** 2; bare = d.resp * bare + d.dark; }
        c = bare + (c - bare) * keep; all = i + (all - i) * keep; v = v * (1 - part) + s2; clean[n] = c; white[n] = v; if (beat) beat[n] = all - c;
        x = i + (x - i) * keep + s * Math.SQRT2 * next()[0]; if (n % stride === 0) out[n / stride] = x;
      } };
    });
    for (let n = 0; n < steps; n++) {
      const t = n * dt, states = new Map();
      for (const [lam, [Tr, Ti]] of passing) mods.forEach((m, k) => { const f = m.kind === 'ctl' ? ctlField(m, held.get(m), lam) : [modField(m, modDrive(m, t)), 0]; Tr[2 * k] = Tr[2 * k + 1] = f[0]; Ti[2 * k] = Ti[2 * k + 1] = f[1]; });
      const mix = (m, Nr, Ni) => { /* light the amplifiers add for product m */
        for (const { p, d } of m.sites) {
          const q = peer[p.base + d], E = m.of.map(i => [runs[i].br[q], runs[i].bi[q]]); if (E.some(e => e[0] ** 2 + e[1] ** 2 < 1e-15)) continue;
          if (!states.has(p)) states.set(p, mixState(p, held.get(p), ctlIn(p, into, lams)));
          const v = soaMix(p, held.get(p), states.get(p), d, m, E), k = 2 * mods.indexOf(p) + 1 - d; Nr[k] += v[0]; Ni[k] += v[1];
        }
      };
      const back = new Map(); for (const m of mixed) if (m.back !== undefined) { if (!back.has(m.back)) back.set(m.back, [new Float64Array(K), new Float64Array(K)]); mix(m, ...back.get(m.back)); } /* all from the fields of the step before */
      runs.forEach((r, i) => {
        if (!r) return;
        if (r.src.shape === 'mix') { const Nr = new Float64Array(K), Ni = new Float64Array(K); mix(r.src, Nr, Ni); r.advance(n, ...passing.get(r.src.lam), 0, Nr, Ni); }
        else r.advance(n, ...passing.get(r.src.lam), r.src.shape === 'gate' ? Math.sqrt(gatePower(r.src, y.get(r.src))) : envelope(r.src, t), ...(back.get(i) || []));
      });
      for (const g of hiss) {
        for (const q of g.ends) {
          const a = Math.sqrt(soaNoise(q.m, held.get(q.m), g.lam)[q.e] * HC / g.lam * q.m.band); g.Nr[q.k] = a * q.x[0]; g.Ni[q.k] = a * q.x[1];
          const z = q.next(), s = Math.sqrt(1 - q.keep * q.keep); q.x = [q.keep * q.x[0] + s * z[0], q.keep * q.x[1] + s * z[1]];
        }
        g.run.advance(n, ...passing.get(g.lam), 0, g.Nr, g.Ni);
      }
      for (const m of meters) m.step(n);
      const next = gates.map(g => y.get(g) + (gateLevel(g, g.inputs.map(q => into(q))) - y.get(g)) * (1 - Math.exp(-dt * 2.2 / g.response)));
      gates.forEach((g, k) => y.set(g, next[k]));
      for (const m of ctl) held.set(m, ctlNext(m, held.get(m), ctlIn(m, into, lams), dt));
    }
    res.current = new Map(meters.map(m => [m.p.base, m.out])); res.meters = new Map(meters.map(m => [m.p.base, m])); res.runs = runs.map(r => r && { src: r.src, re: r.re, im: r.im }); res.noise = hiss.map(g => ({ lam: g.lam, of: g.of, re: g.re, im: g.im }));
    return res;
  }

  /* Power leaving port p in frame f: sources add as powers, noise beats with the sources of its wavelength. */
  /* Photodetector: i = R P + dark current, white noise of density 2 q i (shot) + rx^2 (receiver), then a
   * first-order low pass of 3 dB bandwidth B; the noise bandwidth of that filter is pi B / 2. */
  const QE = 1.602176634e-19;
  const dataSignals = net => [...net.sources.filter(s => s.shape === 'bits'), ...net.prims.filter(m => m.kind === 'mod' && (m.signal === 'nrz' || m.signal === 'bits'))];
  const detectors = net => net.prims.filter(p => p.det);
  /* mean current and rms noise in steady state; amplifier noise beats with the light of its wavelength and with itself */
  function detector(net, fields, p) {
    const d = p.det, q = net.peer[p.base], w = TAU * d.band; let light = 0, beat = 0; if (q < 0) return null;
    for (const f of fields) if (f) light += f.re[q] ** 2 + f.im[q] ** 2;
    const a = 2 * Math.max(0, ...noisy(net).map(m => m.band)); /* the noise power decorrelates as exp(-a |t|) */
    for (const g of fields.noise || []) {
      let s = 0; for (const f of fields) if (f && f.src.lam === g.lam) s += f.re[q] ** 2 + f.im[q] ** 2;
      light += g.pow[q]; beat += 2 * s * g.pow[q] * w / (w + a) + g.pow[q] ** 2 * w / (w + 2 * a);
    }
    const signal = d.resp * light, mean = signal + d.dark, white = d.noise ? (2 * QE * mean + d.rx ** 2) * Math.PI / 2 * d.band : 0, sigma = Math.sqrt(white + d.resp ** 2 * beat);
    return { mean, sigma, snr: sigma > 0 && signal > 0 ? 20 * Math.log10(signal / sigma) : NaN };
  }
  function erfc(x) { /* rational fit, relative error below 1.2e-7 (Numerical Recipes) */
    const z = Math.abs(x), t = 1 / (1 + 0.5 * z);
    const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
    return x >= 0 ? r : 2 - r;
  }
  /* Bit error ratio at a detector, from a time run. Every bit in the window is taken without noise, so pulse
   * distortion counts bit by bit, and the chance that Gaussian noise carries it across the threshold is averaged.
   * The right answer comes from the bits sent: each combination of input bits stands for the level it gives on
   * average. Sampling time and threshold are the best ones. null = cannot be stated for this circuit or window. */
  function errorRatio(net, tr, p) {
    const sig = dataSignals(net), rate = sig.length && sig[0].rate;
    if (!tr.meters.has(p.base) || !sig.length || sig.length > 3 || tr.coarse || sig.some(s => s.rate !== rate) || net.sources.some(s => s.shape === 'gate')) return null;
    /* Timing jitter: the run is repeated with steady edges and the sampling time is spread instead. As long as one
     * edge at a time decides, moving the edges and moving the sampling time are the same thing. Rare large
     * excursions then count with their probability, not by the chance that they occur in the window. */
    const wobble = Math.hypot(Math.max(...sig.map(s => s.jitter || 0)), p.det.jitter || 0) * rate;
    if (sig.some(s => s.jitter > 0)) tr = tr.still || (tr.still = transient(net, tr.T, { ...tr.opt, jitter: false }));
    const m = tr.meters.get(p.base), per = 1 / (rate * tr.dt), M = Math.floor(tr.steps / per), code = new Uint8Array(M);
    for (let k = 0; k < M; k++) sig.forEach((s, i) => { if (s.signal === 'nrz' ? prbs(k) > 0 : s.bits[k % s.bits.length] === '1') code[k] |= 1 << i; });
    const lag = net.prims.reduce((a, q) => a + (q.kind === 'delay' ? lineDelay(q) : 0), 0) * rate, most = Math.min(M - 12, Math.ceil(lag) + 3); if (most < 0) return null;
    const first = Math.min(4, M >> 2);
    function look(shift, map) { /* samples taken `shift` bit periods after the start of each bit, sorted into ones and zeros */
      const at = [], sum = new Float64Array(8), num = new Float64Array(8);
      for (let k = first; k < M; k++) {
        const x = (k + shift) * per, j = Math.floor(x), f = x - j; if (j + 1 >= tr.steps) break; if (j < 0) continue;
        const v = m.clean[j] * (1 - f) + m.clean[j + 1] * f, c = code[k]; at.push([v, m.white[j] * (1 - f) + m.white[j + 1] * f, c, m.beat ? m.beat[j] * (1 - f) + m.beat[j + 1] * f : 0]); sum[c] += v; num[c]++;
      }
      if (!map) {
        const mean = Array.from(sum, (s, i) => num[i] ? s / num[i] : NaN), seen = mean.filter(v => v === v); if (seen.length < 2) return null;
        const mid = (Math.max(...seen) + Math.min(...seen)) / 2; map = mean.map(v => v > mid ? 1 : 0);
      }
      const g = [0, 1].map(() => ({ n: 0, a: 0, b: 0, aa: 0, bb: 0, v: 0 }));
      for (const q of at) { const o = g[q[2] = map[q[2]]], [x, w, , y] = q; o.n++; o.a += x; o.aa += x * x; o.b += y; o.bb += y * y; o.v += w; }
      if (!g[0].n || !g[1].n) return null;
      for (const q of g) { q.a /= q.n; q.b /= q.n; q.spread = Math.max(0, q.aa / q.n - q.a * q.a); q.beat = Math.max(0, q.bb / q.n - q.b * q.b); q.v /= q.n; }
      const [z, o] = g; return { shift, at, g, map, open: (o.a + o.b - z.a - z.b) / (Math.sqrt(o.spread + o.beat + o.v) + Math.sqrt(z.spread + z.beat + z.v) + 1e-30) };
    }
    let best = null; for (let L = 0; L <= most; L++) for (let i = 0; i < 8; i++) { const s = look(L + i / 8); if (s && (!best || s.open > best.open)) best = s; }
    if (!best || (m.beat && best.g.some(q => q.n < 8))) return null; /* too few bits to measure the amplifier noise */
    if (!(wobble > 0) && !m.beat && !best.at.some(q => q[1] > 0)) return null; /* nothing random */
    const cost = (s, thr) => { let e = 0; for (const [v, w, one] of s.at) { const q = s.g[one], sd = Math.sqrt(w + q.beat), d = (v + q.b - thr) * (one ? 1 : -1); e += sd > 0 ? 0.5 * erfc(d / sd / Math.SQRT2) : d > 0 ? 0 : 1; } return e / s.at.length; };
    const spread = []; if (wobble > 0) { let all = 0; for (let i = -480; i <= 480; i++) { const w = Math.exp(-i * i / 2048); all += w; spread.push([i * wobble / 32, w]); } for (const q of spread) q[1] /= all; }
    const out = { ber: Infinity, bits: best.at.length, rate, thr: 0, shift: 0 };
    /* the eye cut at `per1` times per bit; sampling times from t0 to t1, `cuts` + 1 thresholds from a to b */
    function scan(t0, t1, a, b, cuts, per1) {
      const margin = Math.ceil(Math.min(1, 15 * wobble) * per1), n = Math.round((t1 - t0) * per1), grid = []; for (let i = -margin; i <= n + margin; i++) grid.push(look(t0 + i / per1, best.map));
      const end = grid.length - 1.000001; let hit = null;
      for (let i = 0; i <= cuts; i++) {
        const thr = a + (b - a) * i / cuts, row = grid.map(s => s ? Math.log(Math.max(1e-300, cost(s, thr))) : Math.log(0.5));
        for (let k = margin; k <= n + margin; k++) {
          if (!grid[k]) continue; let e = 0;
          if (!spread.length) e = Math.exp(row[k]); else for (const [d, w] of spread) { const x = Math.min(end, Math.max(0, k + d * per1)), j = Math.floor(x); e += w * Math.exp(row[j] + (row[j + 1] - row[j]) * (x - j)); }
          if (!hit || e < hit.ber) hit = { ber: e, thr, shift: t0 + (k - margin) / per1 };
        }
      }
      if (hit) Object.assign(out, hit); return hit;
    }
    const [z, o] = best.g.map(q => q.a + q.b), w = (o - z) / 24;
    if (!scan(best.shift - 0.5, best.shift + 0.5, z, o, 24, 32)) return null;
    scan(out.shift - 1 / 16, out.shift + 1 / 16, out.thr - w, out.thr + w, 8, wobble > 0 ? 256 : 32);
    if (!(out.ber < Infinity)) return null;
    if ((CODES[p.det.fec] || {}).table) out.lack = missing(d => look(out.shift + d, best.map), wobble);
    return out;
  }
  /* Reed-Solomon codes: n symbols of m bits, k of them data; up to t = (n - k) / 2 wrong symbols are repaired */
  const CODES = { rs255: { n: 255, k: 239, m: 8 }, rs528: { n: 528, k: 514, m: 10 }, rs544: { n: 544, k: 514, m: 10 } };
  /* Error bursts: a chain with two states (Gilbert). A wrong bit is followed by a wrong one with probability 1 - 1 / burst,
   * so burst is the mean number of wrong bits in a row; the share p of wrong bits stays the same. Interleaving spreads the
   * following bits (or symbols) over depth codewords; neighbours in one codeword are then `depth` times as far apart.
   * link() = correlation between neighbouring bits, 0 for independent errors. */
  const link = (p, burst) => Math.max(0, 1 - 1 / (burst * (1 - p)));
  /* Codewords of n symbols with m bits, at most t wrong symbols repaired: chance of failure and bit error ratio after decoding.
   * Exact: state = last bit wrong or not, number of wrong symbols so far (all above t in one bin). */
  function words(p, corr, { n, m, t }, depth) {
    const start = p * (1 - corr), stay = p + (1 - p) * corr, go = [[1 - start, start], [1 - stay, stay]], far = corr ** ((depth - 1) * m), skip = [[1 - p * (1 - far), p * (1 - far)], [(1 - p) * (1 - far), p + (1 - p) * far]];
    const one = go.map((_, s) => { let f = [[0, 0], [0, 0]], b = [0, 0]; f[0][s] = 1; /* f[any wrong][last], b = mean number of wrong bits */
      for (let i = 0; i < m; i++) { const g = [[0, 0], [0, 0]], c = [0, 0]; for (const l of [0, 1]) for (const e of [0, 1]) { for (const a of [0, 1]) g[a | e][e] += f[a][l] * go[l][e]; c[e] += (b[l] + (e ? f[0][l] + f[1][l] : 0)) * go[l][e]; } f = g; b = c; }
      return { good: f[0], bad: f[1], bits: b }; });
    const top = t + 1; let F = new Float64Array(2 * top + 2), B = new Float64Array(2 * top + 2); F[0] = 1 - p; F[1] = p;
    for (let j = 0; j < n; j++) { const G = new Float64Array(F.length), C = new Float64Array(F.length);
      for (let i = 0; i <= Math.min(j, top); i++) for (const s of [0, 1]) { const f = F[2 * i] * skip[0][s] + F[2 * i + 1] * skip[1][s], b = B[2 * i] * skip[0][s] + B[2 * i + 1] * skip[1][s], q = one[s], up = 2 * Math.min(i + 1, top);
        for (const e of [0, 1]) { G[2 * i + e] += f * q.good[e]; C[2 * i + e] += b * q.good[e]; G[up + e] += f * q.bad[e]; C[up + e] += b * q.bad[e] + f * q.bits[e]; } }
      F = G; B = C; }
    return { fail: F[2 * top] + F[2 * top + 1], ber: (B[2 * top] + B[2 * top + 1]) / n / m };
  }
  /* Bit error ratio after decoding. A codeword with more than t wrong symbols stays as it is. */
  function corrected(ber, code, burst = 1, depth = 1) {
    const { n, k, m } = CODES[code], t = (n - k) / 2; if (!(ber > 0)) return 0;
    const corr = link(ber, burst); if (corr > 0) return words(ber, corr, { n, m, t }, depth).ber;
    const ps = -Math.expm1(m * Math.log1p(-ber)), a = Math.log(ps), b = m * Math.log1p(-ber); let pick = 0, sum = 0;
    for (let i = 1; i <= n; i++) { pick += Math.log((n - i + 1) / i); if (i > t) sum += i / n * Math.exp(pick + i * a + (n - i) * b); }
    return sum * ber / ps; /* wrong symbols, times the share of wrong bits in one */
  }
  /* Low-density parity-check codes, soft decision. There is no formula: the table is the result of running a decoder
   * on noise (tools/ldpc.c; layered normalized min-sum, factor 0.625, at most 8 and 20 iterations).
   * Rows: Es/N0 in dB, log10 of the bit error ratio after decoding. */
  Object.assign(CODES, {
    ldpc2048: { n: 2048, k: 1723, table: [[1.65, -1.342], [2.05, -1.473], [2.25, -1.629], [2.45, -1.909], [2.65, -2.388], [2.85, -3.114], [3.05, -4.172], [3.25, -5.382], [3.45, -7.094]],
      bursts: [[2, [[1.4, -1.293], [1.8, -1.397], [2.2, -1.616], [2.5, -1.916], [2.8, -2.484], [3, -2.976], [3.2, -3.571], [3.4, -4.267], [3.6, -5.196], [3.8, -6.215]]], [4, [[1.2, -1.258], [1.7, -1.391], [2.2, -1.628], [2.6, -1.953], [3, -2.486], [3.4, -3.199], [3.7, -3.862], [4, -4.678], [4.3, -5.595], [4.6, -6.396]]], [8, [[1, -1.221], [1.6, -1.364], [2.2, -1.588], [2.7, -1.940], [3.2, -2.349], [3.7, -2.916], [4.2, -3.724], [4.7, -4.600], [5.2, -5.280]]], [16, [[0.8, -1.214], [1.5, -1.343], [2.2, -1.583], [2.9, -1.914], [3.6, -2.461], [4.3, -2.963], [5, -3.703], [5.7, -4.369], [6.4, -4.983], [7.1, -5.393]]], [32, [[0.6, -1.215], [1.4, -1.330], [2.2, -1.563], [3, -1.830], [3.8, -2.223], [4.6, -2.670], [5.4, -3.179], [6.2, -3.629], [7, -4.148], [7.8, -4.640], [8.6, -5.338]]]] },
    ldpc16952: { n: 16952, k: 14392, table: [[2, -1.391], [2.2, -1.431], [2.3, -1.461], [2.4, -1.551], [2.5, -1.799], [2.55, -2.027], [2.6, -2.353], [2.65, -2.761], [2.7, -3.280], [2.75, -3.908], [2.8, -4.568], [2.85, -5.559], [2.9, -6.408]],
      bursts: [[2, [[2.2, -1.436], [2.4, -1.577], [2.5, -1.782], [2.6, -2.110], [2.7, -2.625], [2.8, -3.341], [2.9, -4.202], [3, -5.128]]], [4, [[2, -1.399], [2.2, -1.457], [2.4, -1.615], [2.6, -1.985], [2.8, -2.685], [2.9, -3.151], [3, -3.648], [3.1, -4.168], [3.2, -4.784], [3.3, -5.585]]], [8, [[1.8, -1.362], [2.1, -1.433], [2.4, -1.636], [2.7, -2.097], [2.9, -2.471], [3.1, -3.078], [3.3, -3.943], [3.5, -4.510], [3.7, -5.353]]], [16, [[1.6, -1.333], [2, -1.425], [2.4, -1.622], [2.8, -2.060], [3.2, -2.663], [3.6, -3.542], [4, -4.301], [4.4, -5.118], [4.8, -5.667]]], [32, [[1.4, -1.297], [1.9, -1.423], [2.4, -1.629], [2.9, -1.991], [3.4, -2.492], [4, -3.301], [4.6, -3.952], [5.2, -4.824], [5.8, -5.357]]]] }
  });
  /* A soft decoder uses how sure each bit is. What counts is the information per bit in the current at the sampling time;
   * lack = 1 - that information, for equally likely bits and a receiver that knows the distributions of both levels. */
  function lackOf(f, dy) { let s = 0; for (let i = 0; i < f[0].length; i++) for (const o of [0, 1]) { const a = f[o][i], b = f[1 - o][i]; if (a > 0 && b > 0) s += a * Math.log1p(b / a); } return s * dy / 2 / Math.LN2; }
  function missing(cut, wobble) {
    const parts = []; for (let i = wobble > 0 ? -8 : 0; i <= (wobble > 0 ? 8 : 0); i++) { const s = cut(i * wobble / 2); if (s) parts.push([s, Math.exp(-i * i / 8)]); }
    const list = [[], []], every = Math.ceil(parts.length * parts[0][0].at.length / 20000); let lo = Infinity, hi = -Infinity, least = Infinity;
    for (const [s, w] of parts) s.at.forEach(([v, white, one], k) => { if (k % every) return; const m = v + s.g[one].b, sd = Math.sqrt(white + s.g[one].beat); list[one].push([m, sd, w]); lo = Math.min(lo, m - 7 * sd); hi = Math.max(hi, m + 7 * sd); least = Math.min(least, sd); });
    const n = 1200, dy = (hi - lo) / n, f = list.map(q => { const y = new Float64Array(n); let all = 0; for (const [, , w] of q) all += w; for (const [m, s, w] of q) { const sd = Math.max(s, dy), a = Math.max(0, Math.floor((m - 7 * sd - lo) / dy)), b = Math.min(n - 1, Math.ceil((m + 7 * sd - lo) / dy)); for (let i = a; i <= b; i++) y[i] += w / all / sd / Math.sqrt(TAU) * Math.exp(-(((lo + (i + 0.5) * dy - m) / sd) ** 2) / 2); } return y; });
    return lackOf(f, dy);
  }
  /* the same for the plain channel of the table: levels +1 and -1 with equal Gaussian noise */
  function plainLack(db) {
    const sd = Math.sqrt(0.5 * 10 ** (-db / 10)), n = 1200, lo = -1 - 9 * sd, dy = -2 * lo / n, f = [-1, 1].map(m => Float64Array.from({ length: n }, (_, i) => Math.exp(-(((lo + (i + 0.5) * dy - m) / sd) ** 2) / 2) / sd / Math.sqrt(TAU)));
    return lackOf(f, dy);
  }
  /* value of one measured curve: log10 of the ratio after decoding; before its first point nothing is repaired */
  function curve(table, db, raw) {
    const last = table[table.length - 1]; if (db <= table[0][0]) return { y: raw }; if (db >= last[0]) return { y: last[1], less: db > last[0] };
    const k = table.findIndex(q => q[0] > db), [x0, y0] = table[k - 1], [x1, y1] = table[k]; return { y: y0 + (y1 - y0) * (db - x0) / (x1 - x0) };
  }
  /* bit error ratio after decoding for a result r of errorRatio; less = true: lower than any value that was measured */
  function decoded(r, code, burst = 1, depth = 1) {
    const { table, bursts } = CODES[code]; if (!table) return { ber: corrected(r.ber, code, burst, depth) };
    let a = -3, b = 15; if (r.lack >= plainLack(a)) return { ber: r.ber };
    if (r.lack <= plainLack(b)) a = b = 15; else for (let i = 0; i < 30; i++) { const x = (a + b) / 2; if (plainLack(x) > r.lack) a = x; else b = x; }
    /* measured curves for several burst lengths; between them the logarithm is interpolated */
    const raw = Math.log10(r.ber), p = 0.5 * erfc(Math.sqrt(10 ** (a / 10))), x = -Math.log2(1 - link(r.ber, burst) ** depth);
    let low = [0, table]; for (const [len, rows] of bursts) { const at = Math.max(0, Math.log2(len * (1 - p))); if (at > x || len === bursts[bursts.length - 1][0]) {
      const u = curve(low[1], a, raw), v = curve(rows, a, raw), w = Math.min(1, (x - low[0]) / (at - low[0])); return { ber: 10 ** (u.y + (v.y - u.y) * w), less: (w < 1 && !!u.less) || (w > 0 && !!v.less) }; } low = [at, rows]; }
  }
  function framePower(net, tr, f, p) {
    const o = f * net.N + p; let w = 0;
    for (const r of tr.runs) if (r) w += r.re[o] ** 2 + r.im[o] ** 2;
    for (const g of tr.noise || []) { const x = g.re[o], y = g.im[o]; w += x * x + y * y; for (const i of g.of) w += 2 * (x * tr.runs[i].re[o] + y * tr.runs[i].im[o]); }
    return Math.max(0, w);
  }
  function tracePower(net, tr, p) {
    const out = new Float64Array(tr.frames);
    for (let f = 0; f < tr.frames; f++) out[f] = framePower(net, tr, f, p);
    return out;
  }

  /* Resonance of a closed path of length L nearest to lam. */
  function resonance(L, neff, ng, lam, phase) {
    const cyc = l => L * (ng / l - (ng - neff) / REF) + (phase || 0) / TAU, m = Math.round(cyc(lam));
    return ng / ((m - (phase || 0) / TAU) / L + (ng - neff) / REF);
  }

  const api = { C, REF, smat, delay, compile, solveAt, steady, spectrum, metrics, transient, tracePower, framePower, analyser, detector, errorRatio, corrected, words, link, erfc, decoded, plainLack, CODES, phi, envelope, lineDelay, resonance };
  root.PCL = Object.assign(root.PCL || {}, { engine: api });
})(globalThis);
