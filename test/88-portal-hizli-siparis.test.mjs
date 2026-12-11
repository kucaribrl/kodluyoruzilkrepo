// v227 — Müşteri kataloğunda hızlı sipariş (liste görünümü): arama satırındaki düğmeyle açılır, cihazda hatırlanır; ürünler satır satır,
// renkli üründe renkler satırın altında açılıp adet girilir, renksiz üründe satırda Ekle / adet seçici; "Sık aldıkların" üstte. Sentetik veri; Firebase yok.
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
  const r = {}; const pov = document.getElementById('pov');
  const yeni = { id: nid('u'), ad: 'Renksiz Çorap', kod: 'RC1', kat: 'Çorap', birim: 'adet', satis: 10, alis: 5, stok: 9, renkler: [], bedenler: [], loklar: {} };
  yeni.loklar[aktifLok] = 9; db.urunler.push(yeni);
  portalSepet = []; portalOnizle();
  const dug = () => [...pov.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || '').includes('Hızlı sipariş'));
  r.kartta = !!pov.querySelector('.pcard') && !pov.querySelector('.psat') && dug().getAttribute('aria-pressed') === 'false';
  dug().click();
  const aktif = db.urunler.filter(u => !u.pasif);
  r.liste = portalGorunum === 'liste' && localStorage.getItem('iq_portalGorunum') === 'liste' && pov.querySelectorAll('.psat').length === aktif.length && !pov.querySelector('.pcard') && dug().getAttribute('aria-pressed') === 'true';
  // renkli ürün: Renk seç → renkler açılır → + ile sepete
  const u = aktif.find(x => renkObjs(x).some(c => (+c.stok || 0) > 2));
  const satir = () => [...pov.querySelectorAll('.psat')].find(el => el.textContent.includes(u.ad));
  satir().querySelector('button[aria-expanded]').click();
  r.acildi = satir().querySelectorAll('.pqty').length === renkObjs(u).filter(c => (+c.stok || 0) > 0).length;
  const c = renkObjs(u).find(x => (+x.stok || 0) > 2);
  [...satir().querySelectorAll('button')].find(b => b.getAttribute('aria-label') === c.ad + ' artır').click();
  [...satir().querySelectorAll('button')].find(b => b.getAttribute('aria-label') === c.ad + ' artır').click();
  r.renkSepette = portalRenkAdet(u.id, c.ad) === 2 && satir().querySelector('button[aria-expanded]').textContent.includes('2 ');
  // renksiz ürün: Ekle → adet seçici
  const rs = () => [...pov.querySelectorAll('.psat')].find(el => el.textContent.includes('Renksiz Çorap'));
  [...rs().querySelectorAll('button')].find(b => b.textContent.trim() === 'Ekle').click();
  r.renksiz = (portalSepet.find(k => k.uid === yeni.id) || {}).mik === 1 && !!rs().querySelector('.pqty');
  rs().querySelector('.pqty button[aria-label="Artır"]').click(); r.renksiz2 = portalSepet.find(k => k.uid === yeni.id).mik === 2;
  // sık aldıkların üstte
  const orj = portalGecmisAdlari; portalGecmisAdlari = () => new Set([yeni.ad.toLowerCase()]); portalCiz();
  const t = pov.textContent; r.sik = t.indexOf('Sık aldıkların') >= 0 && t.indexOf('Diğer ürünler') > t.indexOf('Sık aldıkların') && pov.querySelector('.psat').textContent.includes('Renksiz Çorap');
  portalGecmisAdlari = orj;
  // ürün sayfası ortak renk satırını kullanıyor
  portalUrunAc(u.id); r.urunSayfa = pov.querySelectorAll('.pqty').length >= 1 && pov.textContent.includes(c.ad);
  portalView = 'katalog'; portalGorunumSec('kart'); r.geriKart = !!pov.querySelector('.pcard') && localStorage.getItem('iq_portalGorunum') === 'kart';
  portalKapat();
  return r;
});
T('A1 açılışta kart görünümü; düğmeye basınca liste (her ürün bir satır), seçim cihazda hatırlanır', R.kartta && R.liste, R);
T('A2 renkli üründe "Renk seç" renkleri satırın altında açar', R.acildi, R);
T('A3 açılan renklerden + ile sepete eklenir, satır düğmesi miktarı yazar', R.renkSepette, R);
T('A4 renksiz üründe satırdaki Ekle sepete koyar, sonra adet seçici çıkar ve artırır', R.renksiz && R.renksiz2, R);
T('A5 daha önce alınan ürünler "Sık aldıkların" başlığıyla üstte, kalanlar "Diğer ürünler"de', R.sik, R);
T('A6 ürün sayfasında renk satırları yine adet seçiciyle; kart görünümüne dönülebilir', R.urunSayfa && R.geriKart, R);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
