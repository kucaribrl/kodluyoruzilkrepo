// v242 — Satış fişi görünürlüğü: depocu hiç görmez, mağaza elemanı yalnız bugünün fişlerini görür; patron hepsini görür.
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
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 400) : '')); } };


const r = await page.evaluate(() => {
  const now = Date.now(), gun = 864e5, bas = gunGun0(now), app = () => document.getElementById('app').innerText, ov = () => document.getElementById('ov');
  db.cariler.push({ id: 96001, tip: 'musteri', ad: 'KART-MUS', tel: '05321112233', bakiye: 0 });
  const s = (id, mus, tarih, ek) => ({ id, tip: 'satis', mid: 96001, mus, pb: 'TL', tutar: 7654, odenen: 0, teslimDurum: 'teslim', kalemler: [{ uid: 1, urun: 'URUN' + id, mik: 1, birim: 'seri', fiyat: 7654 }], odemeler: [], tarih, ...ek });
  db.satislar = [s(1, 'BUGUN-MUS', now), s(2, 'DUN-MUS', bas - 1), s(3, 'ESKI-AYRILAN', now - 3 * gun, { teslimDurum: 'ayrildi', depo: 'hazir', depoHazir: { t: now - 3 * gun }, sipDurum: 'hazirlaniyor' }),
    s(4, 'TOPLA-MUS', now, { teslimDurum: 'ayrildi', depo: 'bekliyor', duzeltmeTalep: [{ id: 1, durum: 'bekliyor', t: now, tip: 'cik', ozet: 'çıkarıldı (−₺7.654)' }] }),
    s(5, 'DUN-IADE', bas - 1, { tip: 'iade' }), s(6, 'GECE-MUS', bas)];
  const ac = fn => { closeM(); fn(); const a = ov().classList.contains('show'), t = a ? ov().innerText : ''; closeM(); return t; };
  const rol = (k, f) => { db.rol = k; db.personelMod = k !== 'patron'; satisFilt = 'tum'; return f(); };
  const topla = () => ({ f1: ac(() => satisFis(1)), f2: ac(() => satisFis(2)), i5: ac(() => iadeFis(5)), f6: ac(() => satisFis(6)), duz: ac(() => formSatis(0, 2)) });
  const ara = () => { genelAra(); document.getElementById('ga-q').value = 'mus'; genelAraCiz(); const t = document.getElementById('ga-res').innerText; closeM(); return t; };
  const wa = []; const eski = waAc; waAc = (t, m) => wa.push(m);
  const o = {};
  o.patron = rol('patron', () => { const x = topla(); go('satis'); satGrupAcik.add('w1'); rSatis(); x.liste = app(); x.ara = ara(); return x; });
  o.magaza = rol('magaza', () => { const x = topla(); go('satis'); x.liste = app(); satisFilt = 'ayrildi'; rSatis(); x.ayrilan = app(); x.ara = ara();
    x.kart = ac(() => cariKart(96001)); x.ekstre = ac(() => ekstreGoster(96001)); go('panel'); x.panel = app(); x.emir = ac(() => depoEmri(3)); return x; });
  o.depocu = rol('depocu', () => { const x = topla(); x.ara = ara(); go('panel'); x.panel = app(); x.bek = window._bek.map(b => b.t); x.topla = ac(() => depoEmri(4)); x.emir = ac(() => depoEmri(3));
    x.eskiIs = ac(() => window._bek.find(b => /ESKI-AYRILAN/.test(b.t)).act());
    db.rolAyar = { depocu: { views: { satis: true }, para: true } }; x.izinli = topla(); go('satis'); x.liste = app(); db.rolAyar = {}; return x; });
  o.wa = wa.slice();
  rol('depocu', () => { satisDurum(3); }); o.teslim = db.satislar.find(x => x.id === 3).teslimDurum;
  waAc = eski; return o;
});
const v = (m, re) => re.test(m || '');
T('F1 patron: bütün fişler, liste ve arama eskisi gibi', v(r.patron.f1, /URUN1/) && v(r.patron.f2, /URUN2/) && v(r.patron.i5, /URUN5/) && v(r.patron.liste, /DUN-MUS/) && v(r.patron.ara, /DUN-MUS/), r.patron);
T('F2 mağaza: bugünün fişi açılır (gece yarısı dahil)', v(r.magaza.f1, /URUN1/) && v(r.magaza.f6, /URUN6/), r.magaza.f1);
T('F3 mağaza: dünkü satış / iade fişi ve düzenleme açılmaz', !r.magaza.f2 && !r.magaza.i5 && !r.magaza.duz, r.magaza);
T('F4 mağaza: satış listesi ve arama yalnız bugün', v(r.magaza.liste, /BUGUN-MUS/) && !v(r.magaza.liste, /DUN-|ESKI-/) && v(r.magaza.ara, /BUGUN-MUS/) && !v(r.magaza.ara, /DUN-MUS/), r.magaza.liste);
T('F5 mağaza: teslim bekleyen eski sipariş Ayrılan sekmesinde fiyatsız', v(r.magaza.ayrilan.split('ESKI-AYRILAN')[1], /teslim bekliyor/) && !v(r.magaza.ayrilan.split('ESKI-AYRILAN')[1], /7\.654/), r.magaza.ayrilan);
T('F6 mağaza: müşteri kartında yalnız bugünün irsaliyesi; ekstrede eski satışın ürünü yazmaz', v(r.magaza.kart, /URUN1/) && !v(r.magaza.kart, /URUN2/) && v(r.magaza.ekstre, /URUN1/) && !v(r.magaza.ekstre, /URUN2/), r.magaza.kart);
T('F7 mağaza: eski sipariş toplama emrinden teslim edilebilir, tutar yok', v(r.magaza.emir, /Teslim Et/) && !v(r.magaza.emir, /7\.654/), r.magaza.emir);
T('F8 depocu: hiçbir fiş açılmaz (Rol İzinleri açılsa bile)', [r.depocu, r.depocu.izinli].every(x => !x.f1 && !x.f2 && !x.i5 && !x.f6 && !x.duz) && v(r.depocu.liste, /TOPLA-MUS/) && !v(r.depocu.liste, /BUGUN-MUS|7\.654/) /* v282: kendi siparişleri, tutarsız */ && !v(r.depocu.ara, /-MUS/), r.depocu);
T('F9 depocu: toplama emri çalışır, hiçbir yerde tutar yok', v(r.depocu.topla, /URUN4/) && ![r.depocu.topla, r.depocu.emir, r.depocu.panel].some(x => v(x, /7\.654/)), r.depocu.topla);
T('F10 depocu: hazırlanan geçmişi son 7 gün, tutarsız (v282); teslim bekleyen iş toplama emrini açar', v(r.depocu.panel, /HAZIRLADIKLARIM[^]*3 gün önce/) && v(r.depocu.eskiIs, /Toplama Emri/) && v(r.depocu.eskiIs, /Teslim Et/), r.depocu.panel);
T('F11 depocuda müşteri mesajı açılmaz; teslim edebilir', r.wa.length === 0 && r.teslim === 'teslim', [r.wa, r.teslim]);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
