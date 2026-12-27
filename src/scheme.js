// The circuit of the scheme as a live chip: one Mach-Zehnder with one phase shifter, or one ring. Everything else is refused with a reason.
import { tx } from './lang.js'; import { place, LayoutError } from './layout.js'; import { placeRing } from './ring.js'; import { DEFAULTS, LIMITS, phasePerK } from './loop.js'; import { APART, CHIPS, HEATER, lightOf, respond } from './chips.js';
/** Same shape as an entry of CHIPS, plus kind (whose programs fit), lam and apart to start with. The phase written in the scheme is dropped: here the program drives that heater. */
export function fromScheme(circuit) {
  const c = structuredClone(circuit), of = t => c.comps.filter(q => q.type === t), ring = of('ring')[0], lam = +of('laser')[0]?.params.lam, own = ring?.params ?? of('wg')[0]?.params ?? {}, guide = (({ neff, ng, loss }) => ({ neff, ng, loss }))(of('wg')[0]?.params ?? own);
  for (const q of [...of('phase'), ...of('ring')]) q.params.phi = 0; const base = { circuit: c, lam, scheme: true }; let chip;
  if (ring) {
    const hot = structuredClone(c); hot.comps.find(q => q.type === 'ring').params.phi = 1; const R = +own.R, o = { pd: true, room: 35 };
    chip = { ...CHIPS.ring, ...base, name: 'Halka', kind: 'ring', heater: { ...CHIPS.ring.heater, rth: DEFAULTS.rth * 10 / R }, place: () => { const lay = placeRing(c, o); lay.heaters = placeRing(hot, o).heaters; lay.guide = guide; return lay; } };
  } else chip = { ...CHIPS.mzi, ...base, name: 'Mach-Zehnder', kind: 'mzi', apart: APART, place: (apart = APART) => { const lay = place(c, { pd: true, heater: HEATER, apart }); lay.guide = guide; return lay; }, lengths: lay => { const h = lay.arms.find(a => a.hs), o = lay.arms.find(a => !a.hs); return [HEATER, h.got - o.got]; } };
  const lay = chip.place();
  if (!ring) { if (lay.couplers.length !== 2) throw new LayoutError(tx`Canlı çip iki kuplörlü Mach-Zehnder veya tek halka çalıştırır.`); if (lay.heaters.length !== 1) throw new LayoutError(lay.heaters.length ? tx`Canlı çip tek ısıtıcı sürer: faz kaydırıcılardan birini kaldırın.` : tx`Kollardan birinde faz kaydırıcı olmalı: ısıtıcı oraya konur.`); }
  else if (!lay.pd || !(+own.k1 > 0) || !(+own.k2 > 0)) throw new LayoutError(tx`Halkanın iki kuplajı da sıfırdan büyük olmalı: algılayıcı ayrılan çıkıştadır.`);
  if (!(lam >= LIMITS.lam[0] && lam <= LIMITS.lam[1])) throw new LayoutError(tx`Lazer ${LIMITS.lam.join(' - ')} nm arasında olmalı.`);
  if (!ring) { const f = respond(lightOf(lay, lam)); let lo = 1, hi = 0; for (let x = 0; x < 6.2832; x += 0.02) { const v = f(x).drop; lo = Math.min(lo, v); hi = Math.max(hi, v); } if (hi - lo < 0.01) throw new LayoutError(tx`Isıtıcı alt çıkıştaki ışığı değiştirmiyor; kuplör paylarına bakın.`); }
  return chip;
}
/** Brightest light the heater can give the sensor, as a share of the brightest at any phase; when it falls short, or lies where the heater is off (at = 0; a heater cannot cool), a wavelength where the heater has room on both sides. */
export function reach(chip, lam, apart, vdd = DEFAULTS.vdd) {
  const lay = chip.place(apart), h = chip.heater, len = chip.lengths(lay)[0] + (chip.leak?.(lay).len[0][0] ?? 0), look = l => { const f = respond(lightOf(lay, l)), end = phasePerK(len, l, DEFAULTS.dndt) * h.rth * (vdd * h.gain) ** 2 / h.rh; let top = 0, best = 0, at = 0; for (let x = 0; x < 6.2832; x += 0.002) { const v = f(x).drop; top = Math.max(top, v); if (x <= end && v > best) { best = v; at = x / end; } } return { part: best / top, at }; };
  const now = look(lam); if (now.part > 0.9 && now.at > 0.05) return { ...now, lam: null }; for (let d = 0.1; d < 12; d += 0.1) for (const s of [1, -1]) { const l = Math.round((lam + s * d) * 100) / 100; if (l < LIMITS.lam[0] || l > LIMITS.lam[1]) continue; const q = look(l); if (q.part > 0.99 && q.at > 0.1 && q.at < 0.7) return { ...now, lam: l }; } return { ...now, lam: null };
}
export const range = (heater, vdd = DEFAULTS.vdd) => heater.rth * (vdd * heater.gain) ** 2 / heater.rh;
