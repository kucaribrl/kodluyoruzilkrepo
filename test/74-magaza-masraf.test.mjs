// v212 — Mağaza elemanı "Masraf Gir": kendi mağazasının TL kasasından gider yazar (kasa ekranını / bakiyeyi görmez).
//  A) ekran: yalnız mağaza rolünde modül kutusu; yalnız kendi lokasyonunun TL kasaları; tutar / açıklama zorunlu; hareket alanları
//  B) bulutsuz (yerel) kullanımda kasa eksiye düşmez; mağaza dışı rol masraf fonksiyonunu çalıştıramaz
//  C) sunucu yetki eşleniği (js/bulut2/yetki.mjs = firestore.v2.rules paraKurali): yalnız "gider", yalnız tek kasa anahtarı, kasa ≥ 0, kendi lokasyonu
// Sentetik veri; Firebase yok. Sunucu rastgele portta, sw.js → 404. Kuralın kendisi: test/emulator/40e V38 + 40f F8 (emülatör).
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fileURLToPath } from 'url';
import { islemYetkisi } from '../js/bulut2/yetki.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 400) : '')); } };

// ---- C) sunucu yetki eşleniği (tarayıcısız) ----
const MAG = { uid: 'u-m', rol: 'magaza', onay: true, lokler: ['L1'] }, DEP = { uid: 'u-d', rol: 'depocu', onay: true, lokler: ['L1'] };
const bilgi = (kasa = 100000) => ({ hesapLok: (id) => ({ 9101: 'L1', 9102: 'L2' })[id], kayitVar: () => false, ozet: (k) => ({ 'h|9101|bakiye': kasa, 'h|9102|bakiye': kasa })[k] ?? 0 });
const op = (etki, tur = 'gider', kul = 'u-m') => ({ id: 'op-' + Math.random(), kul, tur, etki, anahtarlar: Object.keys(etki), kayitlar: [{ L: 'hareketler', id: 'hr-1' }], skalerler: [] });
T('C1 mağaza kendi kasasından (L1) "gider" ile masraf yazar', islemYetkisi(op({ 'h|9101|bakiye': -2500 }), MAG, bilgi()).length === 0, islemYetkisi(op({ 'h|9101|bakiye': -2500 }), MAG, bilgi()));
T('C2 başka lokasyonun kasası (L2) reddedilir', islemYetkisi(op({ 'h|9102|bakiye': -2500 }), MAG, bilgi()).length > 0);
T('C3 masrafa cari ya da stok anahtarı eklenemez', islemYetkisi(op({ 'h|9101|bakiye': -2500, 'c|9001|bakiye': 2500 }), MAG, bilgi()).length > 0
  && islemYetkisi(op({ 'h|9101|bakiye': -2500, 'u|9201|r%3Ar_s|L1': -1000 }), MAG, bilgi()).length > 0);
T('C4 kasa eksiye düşemez (kasa 1000 TL, masraf 1000,01 TL reddedilir; tam 1000 TL kabul)', islemYetkisi(op({ 'h|9101|bakiye': -100001 }), MAG, bilgi()).length > 0
  && islemYetkisi(op({ 'h|9101|bakiye': -100000 }), MAG, bilgi()).length === 0);
T('C5 "gelir" / "satis" türüyle kasadan çıkış ve masrafla kasaya giriş reddedilir', islemYetkisi(op({ 'h|9101|bakiye': -2500 }, 'gelir'), MAG, bilgi()).length > 0
  && islemYetkisi(op({ 'h|9101|bakiye': -2500 }, 'satis'), MAG, bilgi()).length > 0 && islemYetkisi(op({ 'h|9101|bakiye': 2500 }), MAG, bilgi()).length > 0);
T('C6 depocu masraf yazamaz', islemYetkisi(op({ 'h|9101|bakiye': -2500 }, 'gider', 'u-d'), DEP, bilgi()).length > 0);

// ---- A / B) uygulama ekranı ----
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
await page.evaluate(() => { window.__toasts = []; const t = window.toast; window.toast = function (m) { window.__toasts.push(String(m)); try { return t.apply(this, arguments); } catch (e) {} }; });

const a = await page.evaluate(() => {
  const yedek = { rol: db.rol, personelMod: db.personelMod, hesaplar: db.hesaplar, hareketler: db.hareketler, lok: db.lokasyonlar, aktif: aktifLok };
  db.lokasyonlar = [{ id: 'L1', ad: 'Mağaza 1', tip: 'magaza' }, { id: 'L2', ad: 'Mağaza 2', tip: 'magaza' }]; aktifLok = 'L1';
  db.hesaplar = [{ id: 9101, ad: 'Nakit L1', tur: 'nakit', lokId: 'L1', bakiye: 1000 }, { id: 9102, ad: 'Nakit L2', tur: 'nakit', lokId: 'L2', bakiye: 500 },
    { id: 9103, ad: 'USD Kasa L1', tur: 'nakit', lokId: 'L1', pb: 'USD', bakiye: 50 }, { id: 9104, ad: 'Banka L1', tur: 'banka', lokId: 'L1', bakiye: 3000 }];
  db.hareketler = [];
  const kutu = r => { db.rol = r; return modulListe().some(x => x.act === 'magazaMasraf()'); };
  const r = { kutu: { magaza: kutu('magaza'), patron: kutu('patron'), depocu: kutu('depocu'), ortak: kutu('ortak') } };
  db.rol = 'magaza'; db.personelMod = true; magazaMasraf();
  r.secenek = [...$('mm-h').options].map(o => o.value).join(); r.secili = $('mm-h').value;
  window.__toasts = []; magazaMasrafKaydet(); r.bos = window.__toasts.slice(-1)[0];
  $('mm-t').value = '25'; magazaMasrafKaydet(); r.aciklamasiz = window.__toasts.slice(-1)[0];
  $('mm-a').value = 'Kargo'; magazaMasrafKaydet();
  const x = db.hareketler[0]; r.hr = x ? [x.yon, x.tutar, x.tur, x.aciklama, x.hesapId, x.lokId].join('|') : null; r.kasa = db.hesaplar[0].bakiye; r.sayi = db.hareketler.length;
  /* B) yerel kullanımda kasa eksiye düşmez */
  magazaMasraf(); $('mm-t').value = '2000'; $('mm-a').value = 'Fazla'; window.__toasts = []; magazaMasrafKaydet(); r.fazla = window.__toasts.slice(-1)[0]; r.sayi2 = db.hareketler.length; r.kasa2 = db.hesaplar[0].bakiye;
  try { closeM(); } catch (e) {}
  /* mağaza dışı rol fonksiyonu doğrudan çağırsa da hiçbir şey yazılmaz */
  { const e = document.getElementById('mm-h'); if (e) e.remove(); }   /* önceki pencerenin kalıntısı sayılmasın */
  db.rol = 'depocu'; magazaMasraf(); const acik = !!document.getElementById('mm-h'); magazaMasrafKaydet(); r.depocu = { acik, sayi: db.hareketler.length };
  db.rol = yedek.rol; db.personelMod = yedek.personelMod; db.hesaplar = yedek.hesaplar; db.hareketler = yedek.hareketler; db.lokasyonlar = yedek.lok; aktifLok = yedek.aktif;
  return r;
});
T('A1 "Masraf Gir" kutusu yalnız mağaza panelinde', a.kutu.magaza && !a.kutu.patron && !a.kutu.depocu && !a.kutu.ortak, a.kutu);
T('A2 ekran yalnız kendi mağazasının TL kasalarını sunar (L2 ve USD kasa yok), nakit kasa seçili gelir', a.secenek === '9101,9104' && a.secili === '9101', a);
T('A3 tutar ve açıklama zorunlu', /Tutar gir/.test(a.bos) && /Ne için/.test(a.aciklamasiz), a);
T('A4 masraf kasadan çıkış (Gider, "🏪 " önekli, lokasyonlu) olarak yazılır; kasa 1000 → 975', a.hr === 'out|25|Gider|🏪 Kargo|9101|L1' && a.kasa === 975 && a.sayi === 1, a);
T('B1 bulutsuz kullanımda kasadaki paradan büyük masraf yazılmaz', /yetersiz/.test(a.fazla) && a.sayi2 === 1 && a.kasa2 === 975, a);
T('B2 mağaza dışı rol masraf ekranını açamaz ve yazamaz', a.depocu.acik === false && a.depocu.sayi === 1, a.depocu);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
