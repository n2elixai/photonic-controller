// Words on the screen. The Turkish text in the source is the key; the other languages are lists from it (src/words/*.js), loaded when chosen. What a list lacks comes in English.
import en from './words/en.js';
export const LANGS = { en: 'English', tr: 'Türkçe', zh: '简体中文', hi: 'हिन्दी', es: 'Español', ar: 'العربية', fr: 'Français', bn: 'বাংলা', pt: 'Português', id: 'Bahasa Indonesia', de: 'Deutsch', ja: '日本語' };
const BOOK = { tr: {}, en }, TAG = { en: 'en-US', tr: 'tr-TR', zh: 'zh-CN', hi: 'hi-IN-u-nu-latn', es: 'es-ES', ar: 'ar-u-nu-latn', fr: 'fr-FR', bn: 'bn-BD-u-nu-latn', pt: 'pt-BR', id: 'id-ID', de: 'de-DE', ja: 'ja-JP' };
let now = 'tr';
export const lang = () => now, rtl = () => now === 'ar', loaded = () => Object.keys(BOOK);
/** Loads the list of a language; false: there is none or it could not be read. */
export const load = async l => { if (!Object.hasOwn(LANGS, l)) return false; try { BOOK[l] ??= (await import(`./words/${l}.js`)).default; return true; } catch { return false; } };
/** The language at the start: the one chosen before, else the first of the browser's languages that is in the list, else English. */
export const first = (kept, wanted) => { if (kept && Object.hasOwn(LANGS, kept)) return kept; for (const w of wanted ?? []) { const l = String(w).toLowerCase().split(/[-_]/)[0]; if (Object.hasOwn(LANGS, l)) return l; } return 'en'; };
/** The list must be loaded; otherwise Turkish. */
export const setLang = l => { now = Object.hasOwn(BOOK, l) ? l : 'tr'; };
export const word = (s, l = now) => l === 'tr' ? s : BOOK[l]?.[s] ?? en[s] ?? s;
/** Right to left: every text and every value in it is a unit of its own, also on a canvas, which runs left to right. */
const turn = s => /[\u0600-\u06ff]/.test(s) ? `\u2067${s}\u2069` : s;
const SIZE = /(?:\{\d+\}|[−+]?\d+(?:[.,]\d+)*)[ \u00a0]?(?:°C|%|°)|(?:\{\d+\}|[−+]?\d+(?:[.,]\d+)*)[ \u00a0][A-Za-zµΩ][A-Za-zµΩ/²]*|°C/g;
/** A number stays in front of its unit. */
export const sizes = s => rtl() ? s.replace(SIZE, m => `\u2066${m}\u2069`) : s;
/** tx`Hız ${v}` looks up "Hız {0}"; tx('Hız') looks up a fixed text. */
export const tx = (s, ...v) => { const t = sizes(word(typeof s === 'string' ? s : s.reduce((a, p, i) => `${a}{${i - 1}}${p}`))).replace(v.length ? /\{(\d+)\}/g : /$^/, (_, i) => rtl() ? `\u2068${v[i]}\u2069` : v[i]); return rtl() ? turn(t) : t; };
export const loc = (v, o) => v.toLocaleString(TAG[now], now === 'tr' ? o : { useGrouping: 'min2', ...o } /* 1549.18, not 1,549.18 */), num = (v, d = 2) => loc(v, { minimumFractionDigits: d, maximumFractionDigits: d });
/** A number in per cent: %98 in Turkish, 98% in English, 98 % in German. */
export const per = s => now === 'tr' ? '%' + s : s + (['de', 'fr', 'es'].includes(now) ? '\u00a0%' : '%'), pct = (v, d = 0) => per(num(v, d));
/** Names such as "RR1 üst" stay as they are in the drawing and the file; only the screen translates them. */
export const part = id => id.replace(/ (üst|alt|ısıtıcı)$/, (_, w) => ' ' + tx(w));
