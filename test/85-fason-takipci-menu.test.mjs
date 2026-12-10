// v223 — Fason takipçinin alt menüsünde "Üretim" var (rolü üretimi görebiliyor ama alt menüde düğmesi yoktu). Satış / Cari görünmez;
// depocu ve fason menüsü değişmez. Sentetik veri; Firebase yok.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srv = http.createServer((req, res) => {
  if (req.url.includes('sw.js')) { res.writeHead(404); return res.end(); }
  const p = path.join(ROOT, req.url.split('?')[0] === '/' ? 'index.html' : req.url.split('?')[0]);
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': p.endsWith('.html') ? 'text/html' : /\.m?js$/.test(p) ? 'text/javascript' : 'application/octet-stream' }); res.end(d); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });
const page = await br.newPage();
await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
const errs = [];
page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
await page.goto(`http://localhost:${srv.address().port}/`);
await page.waitForFunction(() => typeof db !== 'undefined' && document.getElementById('app') && window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 400) : '')); } };

const R = await page.evaluate(() => {
  const menu = () => [...document.querySelectorAll('#nav button')].map(b => b.dataset.v);
  const r = {};
  db.personelMod = true;
  db.rol = 'fasontakip'; go('panel'); r.ft = menu(); go('uretim'); r.ftGit = cur; r.ftOn = (document.querySelector('#nav button.on') || {}).dataset?.v;
  db.rol = 'depocu'; go('panel'); r.dp = menu();
  db.rol = 'fason'; go('panel'); r.fs = menu();
  db.personelMod = false; db.rol = 'patron'; go('panel'); r.pt = menu();
  return r;
});
T('A1 fason takipçi menüsü: Panel · Üretim · Stok (Satış / Cari yok)', JSON.stringify(R.ft) === JSON.stringify(['panel', 'uretim', 'stok']), R);
T('A2 fason takipçi Üretim düğmesiyle üretim ekranına gider, düğme seçili görünür', R.ftGit === 'uretim' && R.ftOn === 'uretim', R);
T('A3 depocu, fason ve patron menüleri değişmedi', JSON.stringify(R.dp) === JSON.stringify(['panel', 'stok']) && JSON.stringify(R.fs) === JSON.stringify(['panel', 'uretim', 'stok']) && R.pt.includes('satis') && R.pt.includes('cari') && !R.pt.includes('uretim'), R);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
