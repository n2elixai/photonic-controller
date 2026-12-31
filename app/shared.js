// What the scheme hands to the live chip: the circuit as text, and why it cannot run there ('' = it can).
export const shared = { circuit: '', why: '' };

/** Small screen: a phone upright or on its side; the same words as in style.css. */
export const small = matchMedia('(max-width:760px),(max-width:1150px) and (max-height:500px)');
/** Two fingers on a drawing: begin() when the second one lands, move(event-like middle, factor, dx, dy) while they move. One finger stays with the handlers of the drawing. */
export function pinch(c, begin, move) {
  const on = new Map(), pair = () => { const [a, b] = [...on.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1]) || 1]; };
  c.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; if (e.isPrimary) on.clear(); on.set(e.pointerId, [e.clientX, e.clientY]); if (on.size > 1) { e.stopImmediatePropagation(); if (on.size === 2) begin(); } }, true);
  c.addEventListener('pointermove', e => { if (!on.has(e.pointerId)) return; if (on.size !== 2) { on.set(e.pointerId, [e.clientX, e.clientY]); return; } e.stopImmediatePropagation(); const a = pair(); on.set(e.pointerId, [e.clientX, e.clientY]); const b = pair(); move({ clientX: b[0], clientY: b[1] }, b[2] / a[2], b[0] - a[0], b[1] - a[1]); }, true);
  for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, e => { if (on.delete(e.pointerId) && on.size) e.stopImmediatePropagation(); }, true);
}
