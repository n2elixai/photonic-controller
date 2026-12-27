// Builds the folder to upload: node paket.mjs https://the-address.example
// Writes yayin/ and yayin.zip (only the files the page needs). Uploads nothing. Without an address the preview picture stays relative and most sites will not show it.
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
process.chdir(dirname(fileURLToPath(import.meta.url)));
const FILES = ['index.html', 'loop.html', 'LICENSE.txt', 'style.css', 'loop.css', 'app', 'src', 'vendor', 'img'], NOT = /selftest\.html$|\.DS_Store$/;
let site = process.argv[2]; if (site) { const u = new URL(site); if (u.protocol !== 'https:') throw Error('the address must start with https: (WebGPU needs it)'); if (u.hostname === 'circuit.opphlab.com' && u.pathname === '/') throw Error('circuit.opphlab.com is Photonic Circuit; do not overwrite it'); site = u.origin + u.pathname.replace(/\/*$/, '/'); }
rmSync('yayin', { recursive: true, force: true }); rmSync('yayin.zip', { force: true }); mkdirSync('yayin');
for (const f of FILES) cpSync(f, join('yayin', f), { recursive: true, filter: p => !NOT.test(p) });
if (site) { const p = 'yayin/index.html', s = readFileSync(p, 'utf8'), a = 'content="img/preview.jpg">'; if (s.split(a).length !== 2) throw Error('preview line not found'); writeFileSync(p, s.replace(a, `content="${site}img/preview.jpg"><meta property="og:url" content="${site}"><link rel="canonical" href="${site}">`)); }
execFileSync('zip', ['-qrX', '../yayin.zip', '.'], { cwd: 'yayin' });
const all = readdirSync('yayin', { recursive: true }).filter(f => statSync(join('yayin', f)).isFile());
console.log(`${all.length} files, ${Math.round(all.reduce((t, f) => t + statSync(join('yayin', f)).size, 0) / 1024)} KB, zip ${Math.round(statSync('yayin.zip').size / 1024)} KB; address: ${site ?? 'none given'}`);
