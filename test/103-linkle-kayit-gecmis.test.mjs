// v256 — Linkten kendisi kayıt olan müşteri onaylanınca önceki satışları + bakiyesi hemen hesabına yazılır; kart seçilmeden onayda uyarı çıkar.
// Sahte Firestore, dış ağ kapalı.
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
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto(`http://localhost:${srv.address().port}/`);
await page.waitForFunction(() => typeof db !== 'undefined' && document.getElementById('app') && window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 500) : '')); } };

await page.evaluate(() => {
  window.__toast = []; const o = window.toast; window.toast = (m, ...a) => { window.__toast.push(String(m)); return o(m, ...a); };
  window.__yaz = []; window.__onay = []; window.__hata = false;
  window.__kul = [{ id: 'yeni-1', rol: 'musteri', istenenRol: 'musteri', ad: 'Yeni', tel: '0555 111 22 33', onay: false, cariId: 0 }];
  _fb = { collection: (ad) => ({ get: () => Promise.resolve({ forEach: f => __kul.forEach(k => f({ id: k.id, data: () => k })) }),
    doc: (id) => ({ update: (b) => { __onay.push({ id, b }); Object.assign(__kul.find(k => k.id === id), b); return Promise.resolve(); },
      set: (b) => { if (__hata) return Promise.reject({ code: 'unavailable' }); __yaz.push({ ad, id, b: JSON.parse(JSON.stringify(b)) }); return Promise.resolve(); } }) }) };
  bulutBaslat = () => true; bulutGirisli = () => true; portalSunucuAcik = () => false; bulutProfilYukle = async () => {};
  db.rol = 'patron'; bulutKul = { uid: 'y1', rol: 'admin', onay: true };
  db.cariler.push({ id: 9701, tip: 'musteri', ad: 'Eski Müşteri', tel: '05551112233', bakiye: 250 });
  const sat = (id, mid, x) => db.satislar.push({ id, tip: 'satis', mid, mus: 'M', pb: 'TL', tutar: 100, odenen: 0, kalemler: [{ urun: 'Gömlek', mik: 2, birim: 'adet', fiyat: 50 }], odemeler: [], tarih: Date.now() - 60 * 86400000 + id, ...x });
  sat(9711, 9701); sat(9712, 9701); sat(9713, 9701); sat(9714, 9701, { iptal: true }); sat(9715, 9799);
});
const durum = () => page.evaluate(() => ({ yaz: __yaz.slice(), onay: __onay.slice(), toast: __toast.slice(), sor: document.getElementById('cov').classList.contains('show') }));
await page.evaluate(() => bulutKullaniciYonet());

let r = await page.evaluate(() => document.getElementById('mB').innerText);
T('A1 onay ekranı telefondan eşleşen müşteriyi gösterir', /Eski Müşteri/.test(r), r);
await page.evaluate(() => bulutKulOnayUI('yeni-1')); r = await durum();
T('A2 müşteri kartı seçilmeden onayda uyarı çıkar, onay yazılmaz', r.sor && !r.onay.length && !r.yaz.length, r);
await page.evaluate(() => { document.getElementById('cov').classList.remove('show'); document.getElementById('ku-cari-yeni-1').value = '9701'; return bulutKulOnayUI('yeni-1'); }); r = await durum();
T('A3 kart seçilince sormadan onaylanır', !r.sor && r.onay.length === 1 && r.onay[0].b.onay === true && r.onay[0].b.cariId === 9701, r);
const y = r.yaz[0] || { b: { gecmis: [] } };
T('A4 linkten önceki satışlar ve bakiye hemen müşterinin hesabına yazılır', r.yaz.length === 1 && y.ad === 'musteri_veri' && y.id === 'yeni-1' && y.b.bakiye === 250 && y.b.gecmis.map(g => g.id).join() === '9713,9712,9711', r);
await page.evaluate(() => { __hata = true; __toast = []; return bulutKulOnayUI('yeni-1'); }); r = await durum();
T('A5 yazılamazsa kullanıcıya söylenir', r.toast.some(t => /gönderilemedi/.test(t)), r);
await page.evaluate(() => { __hata = false; __yaz = []; __onay = []; document.getElementById('ku-cari-yeni-1').value = '0'; bulutKulOnayUI('yeni-1'); document.getElementById('cYes').click(); }); await page.waitForTimeout(300); r = await durum();
T('A6 "Kartsız Onayla" yalnız onaylar, sipariş bilgisi yazmaz', r.onay.length === 1 && r.onay[0].b.cariId === 0 && !r.yaz.length, r);
await page.evaluate(() => { __onay = []; __yaz = []; document.getElementById('ku-rol-yeni-1').value = 'depocu'; return bulutKulOnayUI('yeni-1'); }); r = await durum();
T('A7 personel onayında uyarı yok, müşteri belgesi yazılmaz', !r.sor && r.onay.length === 1 && !r.yaz.length, r);
const p = await page.evaluate(() => { portalPaylas(); return { ic: _waG.ic, url: _waUrl(), adres: location.href.split('#')[0] + '#siparis' }; });
T('P1 "Linki Paylaş" mesajında kayıt adımları ve doğru bağlantı var', /Kayıt Ol/.test(p.ic) && /en az 6 haneli/i.test(p.ic) && p.url === p.adres, p);
T('Z sayfa hatası yok', errs.length === 0, errs);
console.log(`\n${ok} PASS, ${fail} FAIL`);
await br.close(); srv.close(); process.exit(fail ? 1 : 0);
