// Programs made of blocks. A program is { setup: [...], loop: [...] }; compile() turns it into the text that the processor runs.
// The blocks run one after another; "wait" hands over to the chip for a number of control steps, so the text is a generator.
import { tx } from './lang.js';
export const OPS = { '<': '<', '>': '>', '<=': '≤', '>=': '≥', '==': '=', '!=': '≠' };
/** New block of a kind. body: blocks inside; other: blocks of "otherwise". */
export const KINDS = {
  read: { to: 'v', ch: '0' }, write: { ch: '0', val: 'u' }, wait: { n: '6' }, set: { name: 'u', val: '0' }, add: { name: 'u', val: '0.01' }, sweep: { name: 'u', from: '0', till: '3.3', by: '0.02', body: [] },
  test: { a: 'v', op: '>', b: '1', body: [], other: [] }, repeat: { n: '10', body: [] }, during: { a: 'v', op: '<', b: '1', body: [] }, input: { to: 'k' }, print: { val: 'v' }
};
export const make = k => ({ k, ...structuredClone(KINDS[k]) });
/** Sentence of a block; f(name) stands for its field. */
export const say = (k, f) => ({ read: () => tx`Oku: ${f('to')} = ADC kanalı ${f('ch')}`, write: () => tx`Yaz: DAC kanalı ${f('ch')} = ${f('val')} V`, wait: () => tx`${f('n')} denetim adımı bekle`, set: () => tx`${f('name')} değeri ${f('val')} olsun`, add: () => tx`${f('name')} değerine ${f('val')} ekle`, sweep: () => tx`${f('name')}: ${f('from')} değerinden ${f('till')} değerine, ${f('by')} adımla tara`, test: () => tx`Eğer ${f('a')} ${f('op')} ${f('b')} ise`, repeat: () => tx`${f('n')} kez yinele`, during: () => tx`${f('a')} ${f('op')} ${f('b')} oldukça yinele`, input: () => tx`${f('to')} = seçilen hedef`, print: () => tx`Çıktıya yaz: ${f('val')}` })[k]();
export const KIND_NAMES = () => ({ read: tx`ADC oku`, write: tx`DAC yaz`, wait: tx`Bekle`, set: tx`Değer ver`, add: tx`Ekle`, sweep: tx`Tara`, test: tx`Eğer`, repeat: tx`Yinele`, during: tx`Koşul sürdükçe`, input: tx`Hedefi al`, print: tx`Çıktı` });
/** Sweeps the first heater, goes to the brightest point and then stays there by small steps. */
export const SAMPLE = () => { const b = (k, o) => ({ ...make(k), ...o }); return {
  setup: [b('set', { name: 'vmax', val: '0' }), b('sweep', { body: [b('write'), b('wait', { n: '2' }), b('read'), b('test', { b: 'vmax', body: [b('set', { name: 'vmax', val: 'v' }), b('set', { name: 'umax', val: 'u' })] })] }), b('print', { val: 'umax' }), b('set', { val: 'umax' }), b('set', { name: 'd', val: '0.002' }), b('write'), b('wait'), b('read', { to: 'v0' })],
  loop: [b('add', { val: 'd' }), b('write'), b('wait', { n: '2' }), b('read'), b('test', { op: '<', b: 'v0', body: [b('set', { name: 'd', val: '-d' })] }), b('set', { name: 'v0', val: 'v' })]
}; };
const NAMES = new Set(['to', 'name']), TAKEN = new Set(['readADC', 'writeDAC', 'readInput', 'print', 'micros', 'loop', 'setup', 'steps', 'program', 'flow', 'Math', 'undefined', 'NaN', 'Infinity', 'eval', 'arguments']);
/** Names in a value; one that no block sets starts at 0. */
const USED = /(?<![\p{L}\p{N}_.])[\p{L}_][\p{L}\p{N}_]*(?![\p{L}\p{N}_]| *\()/gu;
const fits = f => { try { new Function('"use strict";' + f); return true; } catch { return false; } };
/** What stands in a field as program text; null: not usable. "0,02" is taken as a number. */
export function field(name, s) {
  let v = String(s ?? '').trim(); if (name === 'op') return Object.hasOwn(OPS, v) ? v : null; if (NAMES.has(name)) return /^[\p{L}_][\p{L}\p{N}_]*$/u.test(v) && !TAKEN.has(v) && fits(`let ${v}`) ? v : null;
  if (/^[-+]?\d+,\d+$/.test(v)) v = v.replace(',', '.'); return v && !/[;{}`'"=\n]|\/\/|\/\*|\d,\d/.test(v) && fits(`return (${v})`) ? v : null;
}
export const fields = k => Object.keys(KINDS[k]).filter(n => n !== 'body' && n !== 'other');
/** { code, bad }: bad lists [block, field] that cannot be used; then there is no code. */
export function compile({ setup, loop }) {
  const bad = [], names = new Set(); let deep = 0;
  const run = (list, pad) => list.flatMap(b => { const g = {}; for (const n of fields(b.k)) { g[n] = field(n, b[n]); if (g[n] === null) bad.push([b, n]); else if (NAMES.has(n)) names.add(g[n]); else if (n !== 'op') for (const q of g[n].match(USED) ?? []) if (!TAKEN.has(q) && fits(`let ${q}`)) names.add(q); } const inside = q => { deep++; const o = run(q ?? [], pad + '  '); deep--; return o; }, i = 'i' + deep + '_';
    switch (b.k) {
      case 'read': return [`${pad}${g.to} = readADC(${g.ch});`]; case 'write': return [`${pad}writeDAC(${g.ch}, ${g.val});`]; case 'set': return [`${pad}${g.name} = ${g.val};`]; case 'add': return [`${pad}${g.name} += ${g.val};`]; case 'input': return [`${pad}${g.to} = readInput();`]; case 'print': return [`${pad}print(${g.val});`];
      case 'wait': return [`${pad}for (let ${i} = 0; ${i} < ${g.n}; ${i}++) yield;`]; case 'repeat': return [`${pad}for (let ${i} = 0; ${i} < ${g.n}; ${i}++) {`, ...inside(b.body), pad + '}'];
      case 'sweep': return [`${pad}for (let ${i} = 0; ${i} <= steps(${g.from}, ${g.till}, ${g.by}); ${i}++) {`, `${pad}  ${g.name} = ${g.from} + ${i} * (${g.by});`, ...inside(b.body), pad + '}'];
      case 'during': return [`${pad}while (${g.a} ${g.op} ${g.b}) {`, ...inside(b.body), pad + '  yield;', pad + '}'];
      case 'test': { const no = inside(b.other); return [`${pad}if (${g.a} ${g.op} ${g.b}) {`, ...inside(b.body), ...(no.length ? [pad + '} else {', ...no] : []), pad + '}']; }
    } return []; });
  const a = run(setup, '  '), c = run(loop, '    '); if (bad.length) return { code: null, bad }; const sweeps = /\bsteps\(/.test([...a, ...c].join());
  return { bad, code: [...(names.size ? [`let ${[...names].map(n => n + ' = 0').join(', ')};`, ''] : []), ...(sweeps ? ['function steps(from, to, by) { return Math.floor((to - from) / by + 1e-6); }', ''] : []), 'function* program() {', ...a, '  while (true) {', ...c, '    yield;', '  }', '}', '', 'const flow = program();', 'function loop() { flow.next(); }', ''].join('\n') };
}
/** Only blocks that are known, also from an earlier visit. */
export function clean(q) { const list = (l, n) => Array.isArray(l) && n < 12 ? l.filter(b => b && Object.hasOwn(KINDS, b.k)).map(b => { const o = make(b.k); for (const f of fields(b.k)) if (typeof b[f] === 'string') o[f] = b[f].slice(0, 200); for (const f of ['body', 'other']) if (f in o) o[f] = list(b[f], n + 1); return o; }) : []; return q && typeof q === 'object' ? { setup: list(q.setup, 0), loop: list(q.loop, 0) } : null; }
