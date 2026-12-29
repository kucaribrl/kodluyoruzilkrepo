// v271 — Müşteri portalı kataloğu yönetici cihazından HER ZAMAN kendiliğinden yayınlanır (ayar yok); yarım / örnek / boş veri yayınlanmaz. Sahte Firestore, dış ağ kapalı.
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
  window.__yaz = []; window.__hata = false;
  _fb = { collection: (ad) => ({ doc: (id) => ({ set: (b) => { if (window.__hata) return Promise.reject({ code: 'unavailable' }); window.__yaz.push({ ad, id, b: JSON.parse(JSON.stringify(b)) }); return Promise.resolve(); } }) }) };
  bulutVar = () => true; bulutBaslat = () => true; bulutGirisli = () => true; sipMusteriYansit = () => {}; telIzinTetik = () => {};
  window.__d = { cevrimici: true, dinleyiciHatalari: {} }; _b2 = { mod: 'katil', m: { durum: () => window.__d, yakala: () => [] } }; _b2Yakala = () => {};
  db.ornek = false; db.rol = 'patron'; bulutKul = { uid: 'y1', rol: 'admin', onay: true };
  const f = (id, ek) => ({ id, ad: 'Ürün ' + id, kod: 'K' + id, birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 5, renkler: [], ...ek });
  window.__f = f; db.urunler = [f(1), f(2, { stok: 0 }), f(3, { pasif: true }), f(4, { pasif: true, silindi: true }), f(5, { fiyatGizli: true })];
  window.__yap = async () => { clearTimeout(_otoYayinT); _otoYayinT = null; __yaz = []; await otoYayinYap(); const t = !!_otoYayinT; clearTimeout(_otoYayinT); _otoYayinT = null; return { k: __yaz.filter(x => x.ad === 'magaza').map(x => x.b), t }; };
  clearTimeout(_otoYayinT); _otoYayinT = null; localStorage.removeItem('iq_katalogOzet');
});
T('O1 kayıt, hiçbir ayar açılmadan yayını sıraya koyar', await page.evaluate(() => { save(); return !!_otoYayinT; }));
const o2 = await page.evaluate(() => __yap());
T('O2 pasif / silinmiş dışındaki BÜTÜN ürünler yayında (stoğu biten ve fiyatı gizli dahil)', o2.k.length === 1 && o2.k[0].urunler.map(u => u.id).join() === '1,2,5', o2);
T('O3 değişiklik yoksa yeniden yazılmaz', (await page.evaluate(() => __yap())).k.length === 0);
const o4 = await page.evaluate(async () => { db.urunler.push(__f(6)); return __yap(); });
T('O4 yeni ürün kendiliğinden gider', o4.k.length === 1 && o4.k[0].urunler.some(u => u.id === 6), o4);
for (const [ad, kur, geri] of [
  ['çevrimdışı', () => { __d.cevrimici = false; }, () => { __d.cevrimici = true; }],
  ['ilk okuma yarım', () => { __d.dinleyiciHatalari = { ilkOkuma: 'x' }; }, () => { __d.dinleyiciHatalari = {}; }],
  ['bulut bağlanmadı', () => { window.__b = _b2; _b2 = null; }, () => { _b2 = window.__b; }],
  ['ürün listesi boş', () => { window.__u = db.urunler; db.urunler = []; }, () => { db.urunler = window.__u; }]]) {
  await page.evaluate(() => { db.urunler[0].satis++; }); await page.evaluate(kur); const r = await page.evaluate(() => __yap()); await page.evaluate(geri);
  T('O5 ' + ad + ': yayınlanmaz, düzelince gider', r.k.length === 0 && (await page.evaluate(() => __yap())).k.length === 1, r); }
for (const [ad, kur, geri] of [
  ['personel hesabı', () => { bulutKul.rol = 'magaza'; }, () => { bulutKul.rol = 'admin'; }],
  ['örnek veri', () => { db.ornek = true; }, () => { db.ornek = false; }]]) {
  await page.evaluate(kur); const r = await page.evaluate(() => __yap()); await page.evaluate(geri);
  T('O6 ' + ad + ': hiç yayınlamaz', r.k.length === 0 && !r.t, r); }
const o7 = await page.evaluate(async () => { db.urunler[0].satis++; __hata = true; const a = await __yap(); const h = _yayinHata; __hata = false; const b = await __yap(); return { a, h, b: b.k.length, son: _yayinHata }; });
T('O7 gönderilemeyen yayın "gitti" sayılmaz, sonraki denemede gider', o7.h === 'unavailable' && o7.b === 1 && o7.son === '', o7);
const o8 = await page.evaluate(async () => { const foto = 'data:image/jpeg;base64,' + 'A'.repeat(400000); db.urunler.push(...[7, 8, 9].map(i => __f(i, { renkler: [{ ad: 'Siyah', hex: '#111', stok: 1, foto }] })));
  const r = await __yap(); return { n: r.k[0].urunler.length, boy: JSON.stringify(r.k[0]).length, yerel: db.urunler.filter(u => (u.renkler[0] || {}).foto).length }; });
T('O8 1 MB sınırını aşan katalogda ürünler kalır, yalnız sığmayan fotoğraf çıkar; yerel kayıt değişmez', o8.n === 7 && o8.boy < 1000000 && o8.yerel === 3, o8);
const o9 = await page.evaluate(() => { go('portal'); return document.getElementById('app').innerText + document.body.innerText; });
T('O9 Portal ekranı görünen ve pasif ürün sayısını yazar, açma kapama ayarı yok', /7 ürün müşteri portalında/.test(o9) && /Pasif 1 ürün görünmez/.test(o9) && !/Otomatik yayınla/.test(o9), o9.slice(0, 400));
T('O10 sayfa hatası yok', errs.length === 0, errs);
console.log(`\n${ok} PASS, ${fail} FAIL`);
await br.close(); srv.close(); process.exit(fail ? 1 : 0);
