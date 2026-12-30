// v240 — SATIŞ EKRANI istekleri. Gerçek index.html, tek cihaz, yerel kip (bulut yok), dış ağ kapalı.
// A satışı yapan (mağaza elemanı) ürünün maliyetini görür; kâr gizli kalır. Depocu görmez. Rol İzinleri'nden kapatılabilir.
// B sepette olan ürün yeniden seçilince eski adetler (renk renk) ve fiyat panele gelir; "Sepete Ekle" satırı günceller (toplamaz); hepsi 0 → satır çıkar.
// C maliyetin altında fiyat: panelde uyarı, sepete eklerken onay; iskonto maliyetin altına indirirse kaydederken onay.
// D KDV yalnız "Yok" / %10; vade farkı seçimi yok.
// E havale: nakit kasa listelenmez, banka hesabı kendiliğinden seçilir, para bankaya yazılır.
// F kart: bir kısmı nakit, bir kısmı kart; KDV (%10) ve kart farkı YALNIZ kartla ödenen kısım üzerinden; düzenlemede iki kez eklenmez; raporda KDV sayılır.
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
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 500) : '')); } };
const ev = (fn, a) => page.evaluate(fn, a);
const covAcik = () => ev(() => document.getElementById('cov').classList.contains('show'));
const evet = async () => { await page.waitForTimeout(150); await ev(() => document.getElementById('cYes').click()); await page.waitForTimeout(250); };
await ev(() => bosBaslat()); await evet();
await ev(() => {
  db.cariler.push({ id: 9501, ad: 'Sentetik Müşteri', tip: 'musteri', bakiye: 0, lokId: aktifLok });
  db.hesaplar.push({ id: 9511, ad: 'Sentetik Nakit Kasa', tur: 'nakit', bakiye: 0, lokId: aktifLok }, { id: 9512, ad: 'Sentetik Banka', tur: 'banka', bakiye: 0, lokId: aktifLok });
  db.urunler.push({ id: 9521, ad: 'Sentetik Polo', kod: 'SP1', kat: 'Tişört', birim: 'adet', bedenler: [], seri: 1, pb: 'TL', alis: 100, satis: 250, kritik: 0, stok: 20,
    renkler: [{ ad: 'Siyah', stok: 10, loklar: { [aktifLok]: 10 } }, { ad: 'Beyaz', stok: 10, loklar: { [aktifLok]: 10 } }] });
  lokMig(db); save(); stokProjYukle(); });

// ---------------- A: maliyeti satışı yapan görür ----------------
const a = await ev(() => { const r = {}; const eski = db.rol;
  db.rol = 'magaza'; r.magaza = { kar: karGoster(), mal: maliyetGoster() };
  db.satisTaslak = null; formSatis(); musSec(9501); urunSec(9521); r.info = $('s-fiyat-info').textContent; closeM();
  db.rol = 'depocu'; r.depocu = maliyetGoster();
  db.rolAyar = { magaza: { maliyet: false } }; db.rol = 'magaza'; r.kapali = maliyetGoster(); db.rolAyar = {};
  db.rol = eski; return r; });
T('A1 mağaza elemanı satışta maliyeti görür (100 ₺/parça), kâr gizli', a.magaza.mal && !a.magaza.kar && /maliyet/.test(a.info) && /100/.test(a.info) && !/kâr/.test(a.info), a);
T('A2 depocu maliyet görmez; Rol İzinleri\'nden mağazada kapatılabilir', a.depocu === false && a.kapali === false, a);

// ---------------- B: sepetteki ürün yeniden seçilince eski adetler gelir ----------------
const b = await ev(() => { const r = {};
  db.satisTaslak = null; formSatis(); musSec(9501); urunSec(9521); $('rq-0').value = '3'; $('rq-1').value = '2'; sepEkle();
  r.ilk = sepet.length === 1 && sepet[0].mik === 5;
  urunSec(9521); r.rq0 = $('rq-0').value; r.rq1 = $('rq-1').value; r.not = /sepette var/.test($('s-renkler').textContent);
  $('rq-0').value = '4'; sepEkle(); r.sonra = { n: sepet.length, mik: sepet[0].mik, renk: sepet[0].renkler.map(x => x.ad + x.mik).join(',') };
  urunSec(9521); $('rq-0').value = '0'; $('rq-1').value = '0'; sepEkle(); r.bos = sepet.length;
  closeM(); return r; });
T('B1 aynı ürün yeniden seçilince eski adetler panelde (Siyah 3, Beyaz 2) + "sepette var" notu', b.ilk && b.rq0 === '3' && b.rq1 === '2' && b.not, b);
T('B2 Sepete Ekle satırı günceller (Siyah 4 + Beyaz 2 = 6), eklemez (11 olmaz)', b.sonra.n === 1 && b.sonra.mik === 6 && b.sonra.renk === 'Siyah4,Beyaz2', b);
T('B3 bütün adetler 0 → satır sepetten çıkar', b.bos === 0, b);

// ---------------- C: maliyetin altında satış uyarısı ----------------
const c1 = await ev(() => { db.satisTaslak = null; formSatis(); musSec(9501); urunSec(9521); const f = $('s-fiyat'); f.value = '80'; sFiyatYaz(f);
  const info = $('s-fiyat-info').textContent; $('rq-0').value = '1'; sepEkle(); return { info, n: sepet.length, cov: document.getElementById('cov').classList.contains('show'), msg: $('cMsg').textContent }; });
T('C1 80 ₺ < maliyet 100 ₺: panelde uyarı, sepete eklerken onay soruldu (henüz eklenmedi)', /Maliyetin altında/.test(c1.info) && c1.n === 0 && c1.cov && /MALİYETİN ALTINDA/.test(c1.msg), c1);
await evet();
const c2 = await ev(() => ({ n: sepet.length, fiyat: sepet[0] && sepet[0].fiyat, etiket: /maliyet altı/.test($('s-sepet').textContent) }));
T('C2 onaylanınca eklendi; sepette "maliyet altı" etiketi', c2.n === 1 && c2.fiyat === 80 && c2.etiket, c2);
const c3 = await ev(() => { sepet.splice(0); urunSec(9521); const f = $('s-fiyat'); f.value = '105'; sFiyatYaz(f); $('rq-0').value = '1'; sepEkle();
  const ekl = sepet.length; $('s-isk').value = '10'; cizSepet(); const once = db.satislar.length; kaydetSatis();
  return { ekl, cov: document.getElementById('cov').classList.contains('show'), msg: $('cMsg').textContent, kayit: db.satislar.length - once }; });
T('C3 105 ₺ maliyetin üstünde (sorusuz eklendi); %10 iskonto 94,5 ₺\'ye indirince kaydederken onay soruldu', c3.ekl === 1 && c3.cov && /iskontoyla/.test(c3.msg) && c3.kayit === 0, c3);
await evet();
for (let i = 0; i < 2; i++) if (await covAcik()) await evet();
const c4 = await ev(() => { const s = db.satislar[db.satislar.length - 1]; return s ? { tutar: s.tutar, isk: s.iskonto } : null; });
T('C4 onaylanınca kaydedildi (105 × 0,9 = 94,5 ₺)', c4 && Math.abs(c4.tutar - 94.5) < 0.001 && c4.isk === 10, c4);

await ev(() => { window.fiyat250 = () => { const f = $('s-fiyat'); f.value = '250'; sFiyatYaz(f); }; }); /* müşterinin son fiyatı (105) yerine liste fiyatı */
// ---------------- D: KDV yalnız Yok / %10, vade farkı yok ----------------
const d = await ev(() => { db.satisTaslak = null; formSatis(); musSec(9501); urunSec(9521); fiyat250(); $('rq-0').value = '4'; sepEkle();
  const r = { yok: !!$('skdv-0'), on: !!$('skdv-10'), baska: document.querySelectorAll('[id^="skdv-"]').length, vade: !!$('sv-30') };
  setKdv(10); const h = satisHesap(); r.kdv = h.kdv; r.tutar = h.tutar; r.secili = $('skdv-10').classList.contains('on');
  setKdv(0); r.tutar0 = satisHesap().tutar; closeM(); return r; });
T('D1 KDV düğmeleri yalnız "Yok" ve %10; vade farkı seçimi yok', d.yok && d.on && d.baska === 2 && !d.vade, d);
T('D2 %10 seçilince 4 × 250 = 1.000 + KDV 100 = 1.100; Yok → 1.000', d.kdv === 10 && Math.abs(d.tutar - 1100) < 0.001 && d.secili && Math.abs(d.tutar0 - 1000) < 0.001, d);

// ---------------- E: havale banka hesabına ----------------
const e = await ev(() => { db.satisTaslak = null; formSatis(); musSec(9501); urunSec(9521); $('rq-0').value = '2'; sepEkle();
  odemeSet(0, 'tur', 'Havale'); cizOdeme(); const r = { hesap: sOdemeler[0].hesapId, liste: [...document.querySelectorAll('#s-odeme-list .odhesap option')].map(o => +o.value) };
  odemeSet(0, 'tutar', 500); odemeSet(0, 'pb', 'TL'); r.pbSonra = sOdemeler[0].hesapId;
  const once = db.satislar.length; kaydetSatis(); r.kayit = db.satislar.length - once; r.banka = hesap(9512).bakiye; r.kasa = hesap(9511).bakiye; try { closeM(); } catch (x) {} return r; });
T('E1 havale seçilince banka hesabı seçili gelir; listede nakit kasa yok', e.hesap === 9512 && e.liste.length === 1 && e.liste[0] === 9512, e);
T('E2 havale bankaya yazıldı (banka +500, kasa 0)', e.pbSonra === 9512 && e.kayit === 1 && e.banka === 500 && e.kasa === 0, e);

// ---------------- F: kart — bir kısmı nakit, bir kısmı kart; KDV + fark kart kısmından ----------------
const f = await ev(() => { db.kkFark = 3; db.satisTaslak = null; formSatis(); musSec(9501); urunSec(9521); fiyat250(); $('rq-0').value = '4'; sepEkle(); /* 1.000 ₺ */
  sOdemeler.splice(0); odemeEkle(); odemeSet(0, 'tur', 'Nakit'); odemeSet(0, 'tutar', 400); odemeSet(0, 'hesapId', 9511);
  odemeEkle(); odemeSet(1, 'tur', 'Kredi Kartı'); odemeSet(1, 'tutar', 600); odemeSet(1, 'kkKdv', true); odemeSet(1, 'kkFark', true); kkFarkUygula();
  const r = { kdvEk: sOdemeler[1].kkKdvEk, ek: sOdemeler[1].kkEk, tutar: satisHesap().tutar, ozet: ($('kkoz-1') || {}).textContent || '', kartTop: _odSatirTop(sOdemeler[1]), kalan: $('s-odeme-ozet').textContent };
  const once = db.satislar.length, b0 = cari(9501).bakiye; kaydetSatis(); const s = db.satislar[db.satislar.length - 1];
  r.b0 = b0; r.kayit = db.satislar.length - once; r.s = { tutar: s.tutar, odenen: s.odenen, kart: s.odemeler[1].tutar, taban: s.odemeler[1].kkTaban, ekstra: s.ekstralar.map(x => x.ad + '=' + x.tutar + ':' + (x.kk || '')).join('|'), kdvPB: satisKdvPB(s) };
  r.bakiye = cari(9501).bakiye; r.id = s.id; return r; });
T('F1 kart 600: KDV %10 = 60, fark %3 × 660 = 19,8 → satış 1.000 + 60 + 19,8 = 1.079,8 ₺; karttan çekilecek 679,8', f.kdvEk === 60 && Math.abs(f.ek - 19.8) < 1e-9 && Math.abs(f.tutar - 1079.8) < 1e-9 && /Karttan çekilecek/.test(f.ozet) && Math.abs(f.kartTop - 679.8) < 1e-9, f);
T('F2 kayıt: kart ödemesi 679,8 (taban 600), ödenen 1.079,8 → borç yazılmadı; KDV ayrı (kk:kdv) ve rapor KDV\'si 60', f.kayit === 1 && Math.abs(f.s.kart - 679.8) < 1e-9 && f.s.taban === 600 && Math.abs(f.s.odenen - 1079.8) < 1e-9 && Math.abs(f.bakiye - f.b0) < 0.01 && /:kdv/.test(f.s.ekstra) && /:fark/.test(f.s.ekstra) && f.s.kdvPB === 60, f);
const f3 = await ev((id) => { formSatis(undefined, id); const r = { tutar: sOdemeler[1].tutar, kk: sOdemeler[1].kkFark && sOdemeler[1].kkKdv, ekstra: sEkstra.filter(x => x._kk).length, top: satisHesap().tutar }; closeM(); return r; }, f.id);
T('F3 düzenleme açılınca kart satırı tabana (600) döner, KDV / fark bir kez (toplam yine 1.079,8)', f3.tutar === 600 && f3.kk && f3.ekstra === 2 && Math.abs(f3.top - 1079.8) < 1e-9, f3);
const f4 = await ev(() => { db.satisTaslak = null; formSatis(); musSec(9501); urunSec(9521); fiyat250(); $('rq-0').value = '4'; sepEkle(); if (document.getElementById('cov').classList.contains('show')) document.getElementById('cYes').click(); /* v285: stok yetmiyorsa sepete eklerken de sorulur */ setKdv(10);
  sOdemeler.splice(0); odemeEkle(); odemeSet(0, 'tur', 'Kredi Kartı'); odemeSet(0, 'tutar', 1100); odemeSet(0, 'kkKdv', true); kkFarkUygula();
  const r = { kdvEk: sOdemeler[0].kkKdvEk, tutar: satisHesap().tutar, not: /zaten ekli/.test($('s-odeme-list').textContent) }; closeM(); return r; });
T('F4 satışa %10 KDV ekliyse kartta ikinci kez KDV eklenmez', f4.kdvEk === 0 && Math.abs(f4.tutar - 1100) < 1e-9 && f4.not, f4);

T('Z sayfa hatası yok', errs.length === 0, errs);
await br.close(); srv.close();
console.log(`\n${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
