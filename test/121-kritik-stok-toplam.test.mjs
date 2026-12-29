// v277 — Kritik stok açık yerin değil bütün mağaza ve depoların toplamına göre hesaplanır.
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
  const r = {}, app = () => document.getElementById('app').innerText; db.rol = 'patron'; db.personelMod = false;
  const A = aktifLok; db.lokasyonlar.push({ id: 'L-2', ad: 'İkinci Mağaza', tip: 'magaza' }, { id: 'L-d', ad: 'Depo T', tip: 'depo' }, { id: 'L-p', ad: 'Kapalı Yer', tip: 'depo', pasif: true });
  const sab = JSON.stringify(db.urunler[0]); db.urunler = [];
  const yeni = (ad, a, b, d, p, renksiz) => { const l = { [A]: a, 'L-2': b, 'L-d': d, 'L-p': p }; const u = { ...JSON.parse(sab), id: nid('u'), ad, kod: ad, kritik: 10, pasif: false, stok: a, renkler: renksiz ? [] : [{ ad: 'Siyah', hex: '#111111', barkod: genBarkod(), rid: yeniRid(), stok: a, loklar: { ...l }, kirik: null, kirikLok: {} }], ...(renksiz ? { loklar: l } : {}) }; db.urunler.push(u); return u; };
  yeni('BURADAYOK', 0, 20, 5, 0); yeni('TOPLAMAZ', 4, 3, 2, 50); yeni('BITTI', 0, 0, 0, 9); yeni('COK', 12, 0, 0, 0); yeni('RENKSIZ', 3, 9, 0, 0, true); stokProjYukle(); save();
  const ad = () => kritikListe().map(u => u.ad).sort().join(), sat = (x) => { const e = [...document.querySelectorAll('#stok-list .row')].find(e => e.innerText.includes(x)); return e.querySelector('.pill').textContent; };
  r.liste = ad(); go('panel'); r.panel = app(); go('stok'); r.pill = ['BURADAYOK', 'TOPLAMAZ', 'BITTI', 'COK', 'RENKSIZ'].map(sat).join(); go('rapor'); r.rapor = app();
  setAktifLok('L-2'); r.liste2 = ad(); go('stok'); r.pill2 = ['BURADAYOK', 'COK'].map(sat).join(); return r;
});
T('A1 kritik liste toplam stoğa göre (pasif yer sayılmaz, renksiz ürün dahil)', R.liste === 'BITTI,TOPLAMAZ', R);
T('A2 ana ekranda toplam ve dağılım yazar, başka yerde yeterli olan çıkmaz', /TOPLAMAZ[\s\S]*İkinci Mağaza 3 · Depo T 2[\s\S]*9/.test(R.panel) && !/BURADAYOK/.test(R.panel), R.panel);
T('A3 stok listesinde rozetler', R.pill === 'Burada yok,Azaldı,Tükendi,Var,Var', R.pill);
T('A4 rapordaki kritik bölümü de toplama bakar', !/BURADAYOK[^\n]*\n[^\n]*kritik 10/.test(R.rapor), R.rapor);
T('A5 açık yer değişince kritik liste aynı kalır', R.liste2 === R.liste && R.pill2 === 'Var,Burada yok', R);

// v278 — yoldaki transfer toplamdadır
const Y = await page.evaluate(() => {
  const r = {}, B = 'L-2', A = lokListe().find(l => !['L-2', 'L-d'].includes(l.id)).id; setAktifLok(A); db.transferler = [];
  const u = db.urunler.find(x => x.ad === 'COK'), rk = u.renkler[0], n = () => [sirketStok(u), kritikMi(u), _katalogStok(rk)].join();
  const kl = [{ uid: u.id, urun: u.ad, renk: 'Siyah', adet: 8 }], yolla = (id, to) => { transferStokUygula(kl, A, -1); db.transferler.push({ id, fromLok: A, toLok: to, kalemler: kl, tarih: Date.now(), durum: 'yolda' }); stokProjYukle(); save(); };
  r.once = n(); yolla('T1', B); r.yolda = n(); go('stok'); r.satir = [...document.querySelectorAll('#stok-list .row')].find(e => e.innerText.includes('COK')).innerText;
  u.kritik = 12; go('panel'); r.panel = document.getElementById('app').innerText; u.kritik = 10;
  transferTeslim('T1'); r.teslim = n(); closeM();
  transferStokUygula(kl, B, -1); transferStokUygula(kl, A, 1); stokProjYukle(); yolla('T2', B); const t = db.transferler.find(x => x.id === 'T2'); transferStokUygula(kl, A, 1); t.iptal = true; t.durum = 'iptal'; stokProjYukle(); r.iptal = n();
  yolla('T3', 'L-p'); r.pasif = n(); return r;
});
T('B1 yoldaki mal toplama girer, ürün kritik olmaz; müşteri kataloğunda sayılmaz', Y.once === '12,false,12' && Y.yolda === '12,false,4', Y);
T('B2 stok listesi ve ana ekran yoldaki adedi yazar', /Σ 12 toplam · 🚚 8 yolda/.test(Y.satir) && /COK[\s\S]*🚚 yolda 8/.test(Y.panel), Y);
T('B3 teslim alınınca ve iptal edilince mal iki kez sayılmaz', Y.teslim === '12,false,12' && Y.iptal === '12,false,12', Y);
T('B4 kapalı yere giden mal sayılmaz', Y.pasif === '4,true,4', Y);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
