// The loop runs here, away from the page: an endless loop in the user's program cannot freeze the screen.
import { Loop } from '../src/loop.js'; import { CHIPS, lightOf, respond } from '../src/chips.js'; import { fromScheme } from '../src/scheme.js'; import { setLang, load, lang } from '../src/lang.js';
let lay, loop = null, lam = 0; const resp = l => respond(lightOf(lay, lam = l)); // a change of chip starts a new worker
let queue = Promise.resolve(); onmessage = e => { queue = queue.then(() => work(e.data)); }; // one after another, also while a list of words is loading
async function work(m) {
  if (m.lang !== lang()) { await load(m.lang); setLang(m.lang); }
  if (m.params) { const p = m.params; if (!loop) { const c = m.circuit ? fromScheme(JSON.parse(m.circuit)) : CHIPS[p.chip]; lay = c.place(p.apart); const [L, La] = c.lengths(lay); loop = new Loop(resp(p.lam), L, p, La, c.channels, c.leak?.(lay), c.bias?.(lay, p)); } else { if (p.lam !== lam) loop.resp = resp(p.lam); Object.assign(loop.p, p); } }
  if (m.code !== undefined) loop.load(m.code); const rows = m.us ? loop.run(m.us) : [], log = loop.log.splice(0);
  postMessage({ rows, log, state: loop.state(), error: loop.error, fresh: m.code !== undefined });
}
