// v264 — Ürün kodu yazılırken kontrol edilir; aynı kod varsa uyarı çıkar, Renk & Stok'a geçilmez, kayıt yapılmaz.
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
  const el = (i) => document.getElementById(i), r = {};
  const yaz = (k) => { el('u-kod').value = k; el('u-kod').dispatchEvent(new Event('input', { bubbles: true })); return el('u-kod-uyari').innerText; };
  const stokta = () => el('upane-stok').style.display !== 'none';
  db.rol = 'patron'; db.personelMod = false;
  const a = db.urunler[0], b = db.urunler[1]; a.kod = 'KOD-A1'; a.pasif = false; b.kod = 'KOD-B2'; b.pasif = true; save();
  const say = db.urunler.length;
  formUrun(); r.bos = el('u-kod-uyari').innerText;
  r.kismi = yaz('KOD-A'); r.dolu = yaz(' kod-a1 '); r.pasif = yaz('KOD-B2');
  el('ut-stok').click(); r.sekmeKapali = !stokta();
  el('u-ad').value = 'YENI URUN'; el('u-kat').value = 'Test'; el('u-alis').value = 10; el('u-satis').value = 20;
  fRenk = [{ ad: 'Siyah', hex: '#111111', foto: '', barkod: '', stok: 0, kirik: null }]; cizRenk();
  kaydetUrun(0); r.engel = db.urunler.length === say;
  r.uygun = yaz('KOD-YENI'); el('ut-stok').click(); r.sekmeAcik = stokta();
  kaydetUrun(0); r.kayit = db.urunler.length === say + 1 && db.urunler.some(u => u.kod === 'KOD-YENI');
  formUrun(a.id); r.kendi = yaz('KOD-A1'); r.baska = yaz('KOD-YENI'); kaydetUrun(a.id); r.duzenEngel = a.kod === 'KOD-A1'; closeM();
  return r;
});
T('A1 boş formda uyarı yok, benzer ama farklı kod uygundur', R.bos === '' && /Kod uygun/.test(R.kismi), R);
T('A2 var olan kod yazılırken uyarı çıkar (büyük / küçük harf ve boşluk fark etmez)', /zaten var/.test(R.dolu), R.dolu);
T('A3 pasif ürünün kodu da doludur', /zaten var/.test(R.pasif) && /pasif/.test(R.pasif), R.pasif);
T('A4 aynı kodla Renk & Stok sekmesine geçilmez, ürün kaydedilmez', R.sekmeKapali && R.engel, R);
T('A5 kod değişince uyarı kalkar, ürün kaydedilir', /Kod uygun/.test(R.uygun) && R.sekmeAcik && R.kayit, R);
T('A6 düzenlemede ürünün kendi kodu uygundur, başka ürünün kodu kaydedilmez', /Kod uygun/.test(R.kendi) && /zaten var/.test(R.baska) && R.duzenEngel, R);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
