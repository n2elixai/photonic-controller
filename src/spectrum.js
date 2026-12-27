// Power at the detectors against the wavelength: the circuit engine, with couplers whose share changes with the wavelength.
import { couplingPhase } from './device.js'; import { ringPhase } from './ring.js';
const { engine: E, parts: P } = globalThis.PCL;
/** circuit: the scheme, or the same with the lengths of the chip (back()); lay: the layout, whose couplers give the shares. lams in um. One list of powers for each output. */
export function spectrum(circuit, lay, lams) {
  const net = E.compile(circuit, P), out = lay.outs.map(() => []), own = id => net.prims.filter(p => p.kind === 'S' && p.comp === id);
  // a ring has its upper coupler first, then the lower one; a missing lower guide keeps its zero
  const list = lay.ring ? lay.couplers.map((c, i) => [own(lay.ring.id)[i], l => ringPhase(c, 1e6, l), 1]) : lay.couplers.map(c => [own(c.id)[0], l => couplingPhase(c, 1e4, l), Math.pow(10, -c.loss / 20)]);
  for (const [p] of list) p.S = p.S.slice();
  for (const l of lams) {
    for (const [p, phase, g] of list) { const a = phase(l), t = g * Math.cos(a), x = -g * Math.sin(a); for (const [i, j, re, im] of [[0, 2, t, 0], [1, 3, t, 0], [0, 3, 0, x], [1, 2, 0, x]]) for (const k of [i * p.n + j, j * p.n + i]) { p.S[2 * k] = re; p.S[2 * k + 1] = im; } }
    const f = E.solveAt(net, net.sources[0], l * 1e-6); lay.outs.forEach((o, j) => { if (!o.det) return; const k = net.peer[net.portOf.get(o.det + ':0')]; out[j].push(f.re[k] ** 2 + f.im[k] ** 2); });
  }
  return out;
}
