// Example circuits for the drawing board, made from the present settings like the ready ones.
import { PARTS, cf } from './electronics.js'; import { ready } from './free.js'; import { tx } from './lang.js';
const P = (t, x, y, o = {}) => ({ t, x, y, r: 0, f: 0, ...o }), path = (...q) => q.slice(1).map((b, i) => [...q[i], ...b]), M = { k: PARTS.k, vt: PARTS.vt };
const change = (kind, p, f) => { const c = ready(kind, p); f(c); return c; };
export const EXAMPLES = {
  tia: {
    /** No capacitor over the resistor: the output shoots over and rings. */
    over: p => ({ parts: [P('in', 10, 14), P('C', 16, 14, { r: 1, v: PARTS.cin }), P('gnd', 16, 18), P('O', 24, 15), P('gnd', 23, 18), P('R', 25, 7, { v: p.rf * 1e3 }), P('out', 40, 15)], wires: [...path([10, 14], [24, 14]), ...path([24, 16], [23, 16], [23, 18]), ...path([21, 14], [21, 7], [25, 7]), ...path([29, 7], [33, 7], [33, 15]), ...path([29, 15], [40, 15])] }),
    slow: p => change('tia', p, c => { c.parts.find(q => q.t === 'C' && q.r === 0).v = 20 * cf(p); }),
    /** Two more delays in the loop: R and C behind the amplifier, nothing over the resistor. */
    swing: p => ({ parts: [P('in', 8, 14), P('C', 14, 14, { r: 1, v: PARTS.cin }), P('gnd', 14, 18), P('O', 22, 15), P('gnd', 21, 18), P('R', 23, 7, { v: p.rf * 1e3 }), P('R', 28, 15, { v: 1e3 }), P('C', 38, 15, { r: 1, v: 1e-10 }), P('gnd', 38, 19), P('out', 45, 15)], wires: [...path([8, 14], [22, 14]), ...path([22, 16], [21, 16], [21, 18]), ...path([19, 14], [19, 7], [23, 7]), ...path([27, 7], [35, 7], [35, 15]), ...path([27, 15], [28, 15]), ...path([32, 15], [45, 15])] })
  },
  adc: {
    half: p => ({ parts: [P('in', 6, 10), P('R', 8, 10, { v: p.rs * 1e3 }), P('R', 15, 10, { r: 1, v: p.rs * 1e3 }), P('gnd', 15, 14), P('sw', 21, 10), P('C', 30, 10, { r: 1, v: PARTS.cs }), P('gnd', 30, 14), P('out', 40, 10)], wires: [...path([6, 10], [8, 10]), ...path([12, 10], [21, 10]), ...path([25, 10], [40, 10])] }),
    /** 10 kOhm and 1 nF before the switch: 10 us, less noise, later answer. */
    filter: p => ({ parts: [P('in', 3, 10), P('R', 5, 10, { v: p.rs * 1e3 }), P('R', 11, 10, { v: 1e4 }), P('C', 18, 10, { r: 1, v: 1e-9 }), P('gnd', 18, 14), P('sw', 24, 10), P('C', 33, 10, { r: 1, v: PARTS.cs }), P('gnd', 33, 14), P('out', 43, 10)], wires: [...path([3, 10], [5, 10]), ...path([9, 10], [11, 10]), ...path([15, 10], [24, 10]), ...path([28, 10], [43, 10])] }),
    buffer: p => ({ parts: [P('in', 4, 11), P('R', 6, 11, { v: p.rs * 1e3 }), P('O', 14, 12, { f: 1 }), P('sw', 23, 12), P('C', 33, 12, { r: 1, v: PARTS.cs }), P('gnd', 33, 16), P('out', 43, 12)], wires: [...path([4, 11], [6, 11]), ...path([10, 11], [14, 11]), ...path([19, 12], [19, 17], [12, 17], [12, 13], [14, 13]), ...path([19, 12], [23, 12]), ...path([27, 12], [43, 12])] })
  },
  dac: {
    slow: p => change('dac', p, c => { c.parts.find(q => q.t === 'C').v = 1e-9; }),
    /** The resistor of the highest bit is half as large again: a jump in the middle of the range. */
    wrong: p => change('dac', p, c => { const b = c.parts.find(q => q.t === 'bit' && q.n === p.dbits - 1); c.parts.find(q => q.t === 'R' && q.r === 1 && q.x === b.x).v *= 1.5; })
  },
  drv: {
    /** R and C before the gate, C at the heater: three delays in the loop. */
    swing: p => ({ parts: [P('in', 5, 7), P('O', 10, 8, { f: 1 }), P('R', 16, 8, { v: 1e4 }), P('C', 23, 8, { r: 1, v: 1e-10 }), P('gnd', 23, 12), P('M', 28, 8, M), P('vdd', 31, 3), P('R', 18, 16, { v: Math.max(1, (p.gain - 1) * PARTS.r1) }), P('R', 15, 16, { r: 1, v: PARTS.r1 }), P('gnd', 15, 20), P('rh', 33, 16, { r: 1 }), P('gnd', 33, 20), P('C', 42, 16, { r: 1, v: 1e-8 }), P('gnd', 42, 20), P('out', 48, 16)], wires: [...path([5, 7], [10, 7]), ...path([15, 8], [16, 8]), ...path([20, 8], [28, 8]), ...path([31, 6], [31, 3]), ...path([31, 10], [31, 16]), ...path([22, 16], [48, 16]), ...path([18, 16], [8, 16], [8, 9], [10, 9])] }),
    pchannel: p => change('drv', p, c => { const i = c.parts.findIndex(q => q.t === 'M'); c.parts[i] = { ...c.parts[i], t: 'P' }; c.parts.find(q => q.t === 'O').f = 0; }),
    /** No amplifier: the output stays below the input by the threshold and more. */
    follower: () => ({ parts: [P('in', 14, 10), P('M', 23, 10, M), P('vdd', 26, 5), P('rh', 26, 15, { r: 1 }), P('gnd', 26, 19), P('out', 38, 15)], wires: [...path([14, 10], [23, 10]), ...path([26, 8], [26, 5]), ...path([26, 12], [26, 15]), ...path([26, 15], [38, 15])] })
  }
};
export const NAMES = () => ({ tia: { over: tx`Kondansatörsüz: hedefi aşar`, slow: tx`Yavaş yükselteç`, swing: tx`Salınan yükselteç` }, adc: { half: tx`Bölücü: gerilimin yarısını ölçer`, filter: tx`Girişte süzgeç: gürültü azalır, tepki gecikir`, buffer: tx`Girişte izleyici yükselteç` }, dac: { slow: tx`Yavaş DAC çıkışı`, wrong: tx`En büyük biti bozuk` }, drv: { swing: tx`Salınan sürücü`, pchannel: tx`p-kanallı sürücü`, follower: tx`Yükselteçsiz sürücü` } });
