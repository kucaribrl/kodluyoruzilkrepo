// v259 — Satışı pasif ürün normal stok listesinde görünmez, Stok → 🗄️ Pasif sekmesinde durur; stok miktarı değişmez.
// Sentetik veri; Firebase yok.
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
  const app = () => document.getElementById('app').innerText, r = {};
  db.rol = 'patron'; db.personelMod = false; db.urunler.forEach(u => { u.pasif = false; });
  const yeni = (ad, kat) => { const u = { ...JSON.parse(JSON.stringify(db.urunler[0])), id: nid('u'), ad, kat, kod: ad, kritik: 999999 }; db.urunler.push(u); return u; };
  const a = yeni('TESTACIK', 'KatA'), b = yeni('TESTKAPALI', 'KatB'); save();
  go('stok'); r.sekmeYok = !document.getElementById('stok-durum');
  const stok = stokTop(b); urunAktifToggle(b.id); r.normal = app(); r.stokAyni = stokTop(b) === stok;
  document.getElementById('ara-stok').value = 'testkapali'; rStokList(); r.ara = document.getElementById('stok-list').innerText;
  document.querySelectorAll('#stok-durum .o')[1].click(); r.pasif = app();
  document.querySelector('#stok-list .row').click(); r.detay = document.getElementById('mB').innerText; closeM();
  go('panel'); r.panel = app();
  go('stok'); r.donus = app(); stokPasif = true; stokKat = 'KatB'; rStok();
  urunAktifToggle(b.id); stokKat = 'Tümü'; rStok(); r.geri = app(); r.geriSekme = !document.getElementById('stok-durum'); return r;
});
T('A1 pasif ürün yokken ek sekme çıkmaz', R.sekmeYok);
T('A2 pasife alınan ürün normal stokta ve aramada görünmez, stoğu değişmez', /TESTACIK/.test(R.normal) && !/TESTKAPALI/.test(R.normal) && !/KatB/.test(R.normal) && !/TESTKAPALI/.test(R.ara) && R.stokAyni, R.normal);
T('A3 Pasif sekmesinde yalnız pasif ürün durur, kartı açılır', /Pasif \(1\)/.test(R.normal) && /TESTKAPALI/.test(R.pasif) && !/TESTACIK/.test(R.pasif) && /Aktif Et/.test(R.detay), R.pasif);
T('A4 ana ekrandaki kritik stok uyarısına pasif ürün girmez', !/TESTKAPALI/.test(R.panel));
T('A5 Stok her açılışta satıştaki ürünlerle gelir', /TESTACIK/.test(R.donus) && !/TESTKAPALI/.test(R.donus), R.donus);
T('A6 aktif edilince normal stoğa döner, sekme kalkar', /TESTKAPALI/.test(R.geri) && /TESTACIK/.test(R.geri) && R.geriSekme, R.geri);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
