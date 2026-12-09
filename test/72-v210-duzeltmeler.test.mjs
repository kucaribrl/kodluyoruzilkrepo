// v210 — eski kopya incelemesinde bulunup v209'da eksik kalan düzeltmeler:
//  A) iadesi olan satış iptal edilemez; düzeltmede miktar iade edilenin altına inemez; iptal edilmiş satıştan iade alınamaz
//  B) dövizli (cariPB'li) satıştaki çek: cari mahsubu kendi kaydında (sema 2) → karşılıksızda borç satışın para biriminde geri gelir (eski kayıt da)
//  C) katalog belgesinde fiyat her zaman TL (dövizli ürün kurla çevrilir)
//  E) style'a basılan renk kodu doğrulanır, jsq HTML / satır sonu karakterlerini kaçırır
// Sentetik veri; Firebase yok. Sunucu rastgele portta, sw.js → 404.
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
await page.waitForFunction(() => typeof db !== 'undefined' && document.getElementById('app'));
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 300) : '')); } };
const ev = (fn, a) => page.evaluate(fn, a);
const wait = ms => page.waitForTimeout(ms);
await ev(() => { window.__toasts = []; const t = window.toast; window.toast = function (m) { window.__toasts.push(String(m)); try { return t.apply(this, arguments); } catch (e) {} }; });
const sonToast = () => ev(() => window.__toasts[window.__toasts.length - 1] || '');

// ---- A) iade ↔ iptal ----
const a = await ev(() => {
  const m = { id: 97001, tip: 'musteri', ad: 'İade Test', bakiye: 0 }; db.cariler.push(m);
  const s = { id: 97002, tip: 'satis', mid: m.id, mus: m.ad, pb: 'TL', tutar: 1000, odenen: 0, kesik: 0, kalemler: [{ uid: 97009, urun: 'Test', mik: 10, birim: 'adet', fiyat: 100 }], odemeler: [], tarih: Date.now(), lokId: aktifLok };
  const i = { id: 97003, tip: 'iade', kaynakId: s.id, mid: m.id, mus: m.ad, pb: 'TL', tutar: 300, kalemler: [{ uid: 97009, urun: 'Test', mik: 3, birim: 'adet', fiyat: 100 }], tarih: Date.now() };
  db.satislar.push(s, i);
  const r1 = _satisIptalHazirla(s.id);
  const r2 = _satisDuzenleUygula(s, { ...JSON.parse(JSON.stringify(s)), kalemler: [{ uid: 97009, urun: 'Test', mik: 2, birim: 'adet', fiyat: 100 }], tutar: 200 });
  const h2b = _satisIadeAltHata(s, { kalemler: [{ uid: 97009, mik: 4 }] });
  i.iptal = true; const r3 = _satisIptalHazirla(s.id);
  s.iptal = true; window.__toasts = []; iadeAl(s.id); const t4 = window.__toasts.slice(-1)[0] || '';
  s.iptal = false; db.satislar = db.satislar.filter(x => x.id !== s.id && x.id !== i.id); db.cariler = db.cariler.filter(x => x.id !== m.id);
  return { h1: r1.hata || '', r2, h2b, h3: r3.hata || '', t4 };
});
T('A1 aktif iadesi olan satış iptal edilemez (hiçbir değişiklik yok)', /iadesi var/.test(a.h1), a);
T('A2 satış iade edilen miktarın (3) altına (2) düzeltilemez', a.r2 === false, a);
T('A2b iade edilenin üstünde (4) düzeltme serbest (iade + düzeltme iş akışı)', a.h2b === '', a);
T('A3 iade iptal edilince satış iptali yine hazırlanabilir', !/iadesi var/.test(a.h3), a);
T('A4 iptal edilmiş satıştan iade alınamaz', /İptal edilmiş satıştan iade/.test(a.t4), a);

// ---- B) dövizli satış çeki ----
const b = await ev(() => {
  db.kurUSD = 40;
  const m = { id: 97101, tip: 'musteri', ad: 'Çek USD', bakiye: 0 }; db.cariler.push(m);
  const s = { id: 97102, tip: 'satis', mid: m.id, mus: m.ad, pb: 'USD', satisKur: 40, cariPB: 'USD', tutar: 1000, odenen: 1000, kesik: 0, kalemler: [], tarih: Date.now(), lokId: aktifLok,
    odemeler: [{ tur: 'Çek', tutar: 1000, pb: 'USD', vade: Date.now() + 864e5 }] };
  db.satislar.push(s); applySatis(s);
  const c = db.cekler.find(x => x.id === s.odemeler[0]._cekId);
  const once = { tl: cariBak(m, 'TL'), usd: cariBak(m, 'USD') };
  const kayit = c ? { sema: c.sema, cariPB: c.cariPB, cariTutar: c.cariTutar, pb: c.pb, tutar: c.tutar } : null;
  _cekCariGeri(c); const sonra = { tl: cariBak(m, 'TL'), usd: cariBak(m, 'USD') };
  /* eski kayıt (v210 öncesi, sema'sız) → satıştan çözülür */
  cariBakEkle(m, 'USD', -1000); delete c.sema; delete c.cariPB; delete c.cariTutar; _cekCariGeri(c); const eski = { tl: cariBak(m, 'TL'), usd: cariBak(m, 'USD') };
  /* TL carili satışta TL çek: eski davranış (TL) */
  const m2 = { id: 97103, tip: 'musteri', ad: 'Çek TL', bakiye: 0 }; db.cariler.push(m2);
  const s2 = { id: 97104, tip: 'satis', mid: m2.id, mus: m2.ad, pb: 'TL', cariPB: 'TL', tutar: 500, odenen: 500, kesik: 0, kalemler: [], tarih: Date.now(), lokId: aktifLok, odemeler: [{ tur: 'Çek', tutar: 500, pb: 'TL', vade: Date.now() + 864e5 }] };
  db.satislar.push(s2); applySatis(s2); const c2 = db.cekler.find(x => x.id === s2.odemeler[0]._cekId); const tl0 = cariBak(m2, 'TL'); _cekCariGeri(c2); const tl1 = cariBak(m2, 'TL');
  return { once, kayit, sonra, eski, tl: { tl0, tl1, c2: c2 && { sema: c2.sema, cariPB: c2.cariPB, cariTutar: c2.cariTutar } } };
});
T('B1 USD satış çeki: kayıtta cari mahsubu USD 1000 (sema 2)', b.kayit && b.kayit.sema === 2 && b.kayit.cariPB === 'USD' && b.kayit.cariTutar === 1000, b);
T('B2 karşılıksız/geri alma: USD borç +1000 geri gelir, TL bakiye DEĞİŞMEZ', b.sonra.usd - b.once.usd === 1000 && b.sonra.tl === b.once.tl, b);
T('B3 eski (sema\'sız) satış çeki de satışın para biriminde (USD) geri yazılır', b.eski.usd === b.sonra.usd && b.eski.tl === b.once.tl, b);
T('B4 TL satış çeki eskisi gibi TL 500 geri yazar', b.tl.tl1 - b.tl.tl0 === 500 && b.tl.c2 && b.tl.c2.cariPB === 'TL', b.tl);

// ---- C) katalog fiyatı TL ----
const c = await ev(() => {
  db.kurUSD = 40;
  db.urunler.push({ id: 97201, ad: 'USD Ürün', kod: 'U1', kat: 'X', birim: 'seri', seri: 6, pb: 'USD', satis: 5, promosyon: 4, alis: 2, stok: 1, renkler: [] });
  db.urunler.push({ id: 97202, ad: 'TL Ürün', kod: 'T1', kat: 'X', birim: 'adet', pb: 'TL', satis: 150, alis: 90, stok: 1, renkler: [] });
  const d = _magazaDoc(); const u = d.urunler.find(x => x.id === 97201), t = d.urunler.find(x => x.id === 97202);
  db.urunler = db.urunler.filter(x => x.id !== 97201 && x.id !== 97202);
  return { us: u.satis, up: u.promosyon, upb: u.pb, ts: t.satis, portal: portalFiyat(u) };
});
T('C1 dövizli ürün katalogda TL (5 USD × 40 = 200, promosyon 160)', c.us === 200 && c.up === 160 && !c.upb, c);
T('C2 TL ürün değişmez (150)', c.ts === 150, c);
T('C3 müşteri cihazı seri fiyatı TL hesaplar (160 × 6 = 960)', c.portal === 960, c);

// ---- E) renk / jsq ----
const e = await ev(() => {
  const r = { iyi: guvenliRenk('#a1B2c3'), kisa: guvenliRenk('#fff'), ad: guvenliRenk('red'), var_: guvenliRenk('var(--ind2)'), kotu: guvenliRenk('#fff"><img src=x onerror=window.__xss=1>'), kotu2: guvenliRenk('red;background:url(x)') };
  window.__xss = 0;
  db.urunler.push({ id: 97401, ad: 'XSS Renk', kod: 'X1', kat: 'X', birim: 'adet', pb: 'TL', satis: 1, alis: 1, stok: 1, renkler: [{ ad: 'Kötü', hex: '#fff"><img src=x onerror="window.__xss=1">', stok: 1 }] });
  try { go('stok'); } catch (x) {}
  const j = jsq('a"b&<x>\n\'c');
  return { ...r, j, jTirnak: /["<>&\n]/.test(j) };
});
await wait(400);
const xss = await ev(() => { const v = window.__xss; db.urunler = db.urunler.filter(x => x.id !== 97401); return v; });
T('E1 geçerli renkler aynen kalır', e.iyi === '#a1B2c3' && e.kisa === '#fff' && e.ad === 'red' && e.var_ === 'var(--ind2)', e);
T('E2 HTML / CSS enjeksiyonlu renk kodu "#ccc" olur', e.kotu === '#ccc' && e.kotu2 === '#ccc', e);
T('E3 stok ekranında kötü renk kodu kod çalıştırmaz', xss === 0, { xss });
T('E4 jsq çıktısında " < > & ve satır sonu yok', e.jTirnak === false, e);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
