// v219 — Raporlar döviz / seri birimi:
//  A) dövizli tahsilat raporda TL karşılığıyla sayılır (sema 2: TL cariye mahsup → cariTutar; dövizli cariye → güncel kur; v189 kaydı: tutar zaten TL);
//     iptal edilen tahsilat sayılmaz · B) USD kasadan gider TL'ye çevrilir (özet gider + gider dağılımı + net kâr)
//  C) stok raporu "parça başı kâr" dövizli ürünü kura çevirir, seri üründe parça başıdır · D) stoğun satış değeri seri adediyle iki kez çarpılmaz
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
  db.rol = 'patron'; db.personelMod = false; db.kurUSD = 40; db.kurEUR = 45; rapDonem = 'ay'; rapLok = 'hepsi';
  const now = Date.now(); db.satislar = []; db.hareketler = []; db.ortakHarcama = [];
  db.hesaplar = [{ id: 81001, ad: 'TL Kasa', tur: 'nakit', pb: 'TL', bakiye: 0 }, { id: 81002, ad: 'USD Kasa', tur: 'nakit', pb: 'USD', bakiye: 0 }];
  const H = (o) => db.hareketler.push({ id: nid('hr'), tarih: now, ...o });
  H({ tip: 'tahsilat', tutar: 1000, hesapId: 81001, yon: 'in', tur: 'Nakit' });                                                                       /* TL: 1.000 */
  H({ sema: 2, tip: 'tahsilat', tutar: 100, pb: 'USD', cariPB: 'TL', cariTutar: 3900, kur: 39, hesapId: 81002, yon: 'in', tur: 'Nakit' });             /* USD → TL cari: o günkü 3.900 */
  H({ sema: 2, tip: 'tahsilat', tutar: 50, pb: 'USD', cariPB: 'USD', cariTutar: 50, kur: 1, hesapId: 81002, yon: 'in', tur: 'Nakit' });              /* USD → USD cari: 50 × 40 = 2.000 */
  H({ tip: 'tahsilat', tutar: 4400, pb: 'USD', tutarPB: 110, kur: 40, hesapId: 81001, yon: 'in', tur: 'Nakit' });                                  /* v189: tutar TL 4.400 */
  H({ sema: 2, tip: 'tahsilat', tutar: 999, pb: 'USD', cariPB: 'USD', cariTutar: 999, hesapId: 81002, yon: 'in', tur: 'Nakit', iptal: true });       /* iptal → yok */
  H({ yon: 'out', tutar: 500, hesapId: 81001, tur: 'Gider', aciklama: 'Kira' });                                                                    /* 500 TL */
  H({ yon: 'out', tutar: 10, hesapId: 81002, tur: 'Gider', aciklama: 'Kargo' });                                                                     /* 10 USD = 400 TL */
  db.urunler = [{ id: 81101, ad: 'USD Tekli', birim: 'adet', pb: 'USD', satis: 5, alis: 3, stok: 10, renkler: [] },
    { id: 81102, ad: 'TL Seri', birim: 'seri', seri: 5, pb: 'TL', satis: 100, alis: 60, stok: 4, renkler: [] }];
  const R = rapCtx(); const g = document.createElement('div'); g.innerHTML = rapGider(R); const st = document.createElement('div'); st.innerHTML = rapStok(R);
  const satir = (ad) => { const e = [...st.querySelectorAll('.exrow')].find(x => x.textContent.includes(ad)); return e ? e.textContent.replace(/\s+/g, ' ') : ''; };
  const deger = [...st.querySelectorAll('.card')].map(c => c.textContent.replace(/\s+/g, ' ')).filter(t => /(Satış|Maliyet) değeri/.test(t)).join(' | ');
  return { tahsil: R.tahsil, giderTop: R.giderTop, isletmeGider: R.isletmeGider, gider: g.textContent.replace(/\s+/g, ' '), usd: satir('USD Tekli'), seri: satir('TL Seri'), deger };
});
T('A1 tahsilat toplamı TL karşılığıyla: 1.000 + 3.900 + 2.000 + 4.400 = 11.300 (iptal edilen 999 USD sayılmadı)', Math.round(R.tahsil) === 11300, R.tahsil);
T('B1 USD kasadan 10 USD gider 400 TL sayılır: gider toplamı ve işletme gideri 900 TL', Math.round(R.giderTop) === 900 && Math.round(R.isletmeGider) === 900, R);
T('B2 gider dağılımı ekranında toplam 900 TL (eskiden 510)', /900/.test(R.gider) && !/510/.test(R.gider), R.gider.slice(0, 200));
T('C1 USD ürün (5 / 3 USD, kur 40): parça başı kâr ₺80, marj %40', /\+₺80\b/.test(R.usd) && /%40/.test(R.usd), R.usd);
T('C2 seri ürün (parça 100 / 60 TL): parça başı kâr ₺40, marj %40', /\+₺40\b/.test(R.seri) && /%40/.test(R.seri), R.seri);
// satış değeri: USD 10 × 5 × 40 = 2.000 + seri 4 seri × (100 × 5) = 2.000 → 4.000 (eskiden seri 5 kez daha: 10.000 → 12.000)
T('D1 stoğun satış değeri 4.000 TL (seri adediyle iki kez çarpılmaz)', /Satış değeri\s*₺?4\.000/.test(R.deger), R.deger);
T('D2 maliyet değeri değişmedi: 10 × 3 × 40 + 4 × 5 × 60 = 2.400 TL', /Maliyet değeri\s*₺?2\.400/.test(R.deger), R.deger);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
