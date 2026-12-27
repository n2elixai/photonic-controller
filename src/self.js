// What the light in the ring does to the ring itself: a little of it is absorbed, which makes free carriers and heat. Heat raises the index, carriers lower it and absorb more light.
// All values are from 450 x 220 nm silicon strips in oxide made at imec:
//  A  Gil-Molina et al., Appl. Phys. Lett. 112, 251104 (2018), doi 10.1063/1.5023589: absorption of one and of two photons, mode area, absorption by carriers
//  B  Borghi, Bazzanella, Mancinelli, Pavesi, arXiv 2012.05989 (2020): ring of 7 um radius, carrier lifetime (Appendix B), warming (Eq. 9, constants fitted to the measurement)
//  C  Soref and Bennett, IEEE J. Quantum Electron. 23, 123 (1987), index change by carriers at 1.55 um, as quoted in arXiv 1304.1229
// verify/selfheat.mjs compares the whole with the map of B, where the ring pulses by itself.
const HV = 6.62607015e-34 * 299792458 / 1.55e-6;
export const ALPHA1 = 1.9, BETA2 = 1.5e-11, AREA = 0.11e-12; // A: 1/m, m/W, m^2
export const FCA = 1.45e-21, FCD = [8.8e-22, 8.5e-18]; // A: m^2; C: index of silicon -(a N + b N^0.8), N in 1/cm^3
const GUIDE = 1.94 / 1.8; // index of the guided light per index of silicon, from verify/thermal.mjs
const TN = 35e-9, TP = 22.5e-9, P0 = 1e21, N1 = 2.6e19; // B: lifetimes, holes at rest, electrons at the trap level (1/m^3)
/** Carrier lifetime in s: 36 ns when there are few, 57 ns when there are many. */
export const lifetime = n => (TP * (N1 + n) + TN * (P0 + n)) / (P0 + n);
// B: kappa, tau_f, tau_s, eta and the heat capacity of its ring -> two parts, each with its own time (us) and its warming per absorbed power and length (K m / W)
const KAPPA = 7.45e-4, TF = 71, TS = 1030, ETA = 0.29, MC = 1.09e-14 * 700, LB = 2 * Math.PI * 7e-6 + 2 * 3e-6, cs = (KAPPA * TS * TF - ETA * TF) / (TS - TF), cf = ETA - cs;
export const WARM = [[TF * 1e-3, cf * TF * 1e-9 / MC * LB], [TS * 1e-3, cs * TS * 1e-9 / MC * LB]];
/** Kelvin per (W/m) absorbed, when settled. */
export const RTH = WARM[0][1] + WARM[1][1];
/** Carriers made per second and m^3 at a power P (W) in the guide. One-photon absorption counts as heat only: A saw carriers from it 0.1 ns after a pulse, but if they lived as long as the others, the map of B would fit worse. */
export const makes = P => { const I = P / AREA; return BETA2 * I * I / (2 * HV); };
/** Light absorbed per metre as a share. one: the one-photon part, 1/m. */
export const eats = (P, n, one = ALPHA1) => one + BETA2 * P / AREA + FCA * n;
const H = 0.0125; // us: a quarter of the carrier lifetime or less
export class Self {
  constructor(one = ALPHA1) { this.one = one; this.n = 0; this.t = [0, 0]; this.P = 0; }
  get warm() { return this.t[0] + this.t[1]; }
  /** Index change by the carriers, of the guided light. */
  get index() { const n = this.n * 1e-6; return -GUIDE * (FCD[0] * n + FCD[1] * n ** 0.8); }
  /** Power lost on one lap besides the usual loss. The one-photon part is in the usual loss already. */
  loss(L) { return (BETA2 * this.P / AREA + FCA * this.n) * L * 1e-6; }
  phase(L, lam, dndt) { return 2 * Math.PI * L / (lam / 1000) * (dndt * this.warm + this.index); }
  /** Goes on for dt us. resp: phase, extra loss -> light; phi: phase from everything else; power: W at the laser. The light follows at once, carriers and heat in small steps. */
  step(resp, phi, power, dt, L, lam, dndt) {
    for (let left = dt; left > 1e-9;) {
      let h = Math.min(H, left); this.P = power * resp.inner * resp(phi + this.phase(L, lam, dndt), this.loss(L)).gain; const q = eats(this.P, this.n, this.one) * this.P, tau = lifetime(this.n) * 1e6, to = makes(this.P) * tau * 1e-6, want = WARM.map(w => w[1] * q);
      if (Math.abs(to - this.n) < 1e-4 * to && Math.abs(want[0] - this.t[0]) < 1e-4 * want[0]) h = left; // settled but for the slow warming, which one step follows well
      this.n += (to - this.n) * (1 - Math.exp(-h / tau)); for (let i = 0; i < 2; i++) this.t[i] += (want[i] - this.t[i]) * (1 - Math.exp(-h / WARM[i][0])); left -= h;
    }
  }
}
