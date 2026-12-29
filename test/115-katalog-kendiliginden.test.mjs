// v270 — Müşterinin gördüğü ürün listesi kendiliğinden güncel kalır: yönetici cihazı değişikliği yayınlar (baştan açık), müşteri telefonu geri dönünce tazeler.
// Firebase sahte; sentetik veri.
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

// Sahte Firestore: okunan / yazılan belge yolları kaydedilir; içerik window.__belge'den
const KUR = () => {
  window.__oku = []; window.__yaz = []; window.__girisli = false;
  window.__belge = {
    'magaza_vitrin/iqbasics': { firma: 'Vitrin Firma', firmaLogo: '', firmaWp: '905551112233', firmaTel: '', telIzin: { abc123: 7 }, guncelleme: 1 },
    'magaza/iqbasics': { firma: 'Katalog Firma', kademe: [{ min: 10, ind: 5 }], minSiparis: 100, kampanya: null, kuponlar: [{ kod: 'GIZLI', tip: 'yuzde', deger: 10 }],
      urunler: [{ id: 501, ad: 'Gizli Fiyatlı Ürün', satis: 123, renkler: [], stok: 4 }], telIzin: { abc123: 7 } } };
  const doc = (y) => ({
    get: () => { __oku.push(y); const v = __belge[y]; return Promise.resolve({ exists: !!v, data: () => JSON.parse(JSON.stringify(v)) }); },
    set: (v, o) => { __yaz.push({ y, v: JSON.parse(JSON.stringify(v)), o: o || null }); return Promise.resolve(); } });
  _fb = { collection: (c) => ({ doc: (d) => doc(c + '/' + d) }) };
  bulutBaslat = () => true;
  window.firebase = { auth: () => ({ currentUser: __girisli ? { uid: 'u1', email: 'a@b.c' } : null, onAuthStateChanged: (f) => { setTimeout(() => f(__girisli ? { uid: 'u1' } : null), 0); return () => {}; }, signOut: () => Promise.resolve() }) };
  db.ornek = true; db.cariler = []; db.satislar = []; db.hareketler = []; db.urunler = [{ id: 1, ad: 'Yerel Ürün', satis: 9, renkler: [] }];
};
await page.evaluate(`(${KUR.toString()})()`);

// Yönetici cihazı
const Y = await page.evaluate(async () => { const r = {}, kat = () => __yaz.filter(x => x.y === 'magaza/iqbasics');
  localStorage.removeItem('iq_katalogOzet'); window.__girisli = true; bulutKul = { uid: 'a', rol: 'admin', onay: true }; db.ornek = false; delete db.otoYayin; _b2 = { m: { durum: () => ({}) } }; window.b2RozetCiz = () => {}; window._b2Yakala = () => {};
  db.urunler = [{ id: 9, ad: 'Yeni Ürün', satis: 50, birim: 'adet', renkler: [{ ad: 'Siyah', stok: 3, loklar: {}, foto: '' }], bedenler: [{ beden: 'S', adet: undefined }] }];
  clearTimeout(_otoYayinT); _otoYayinT = null; r.kayit = save(); r.kuruldu = !!_otoYayinT; clearTimeout(_otoYayinT); await otoYayinYap(); r.ilk = kat().length; r.ad = r.ilk && kat()[0].v.urunler[0].ad; r.vitrin = __yaz.some(x => x.y === 'magaza_vitrin/iqbasics');
  await otoYayinYap(); r.ayni = kat().length; db.urunler[0].satis = 60; await otoYayinYap(); r.degisti = kat().length; r.fiyat = kat().at(-1).v.urunler[0].satis;
  db.urunler[0].satis = 70; const n = () => kat().length, o = n();
  db.otoYayin = false; await otoYayinYap(); r.kapali = n() === o; delete db.otoYayin;
  bulutKul.rol = 'ortak'; await otoYayinYap(); r.ortak = n() === o; bulutKul.rol = 'admin';
  db.ornek = true; await otoYayinYap(); r.ornek = n() === o; db.ornek = false;
  const b2 = _b2; _b2 = null; await otoYayinYap(); r.baglisiz = n() === o; _b2 = b2;
  const c = _fb.collection, m = []; window.toast = (x) => m.push(x); _fb.collection = () => ({ doc: () => ({ set: () => Promise.reject({ code: 'unavailable' }) }) });
  await otoYayinYap(); await otoYayinYap(); r.hata = _yayinHata; r.uyari = m.length; _fb.collection = c; await otoYayinYap(); r.tekrar = n() === o + 1 && _yayinHata === '';
  db.urunler[0].renkler[0].foto = 'data:image/jpeg;base64,' + 'A'.repeat(1000000); const d = _katalogBelge(); r.buyuk = d.urunler[0].renkler[0].foto === '' && db.urunler[0].renkler[0].foto.length > 1000000; return r; });
T('Y1 otomatik yayın baştan açık: başarılı kayıt (save) yayını sıraya koyar, ürün listesi ve vitrin yazılır', Y.kayit === true && Y.kuruldu && Y.ilk === 1 && Y.ad === 'Yeni Ürün' && Y.vitrin, Y);
T('Y2 değişiklik yoksa yazmaz, fiyat değişince yeniden yayınlar', Y.ayni === 1 && Y.degisti === 2 && Y.fiyat === 60, Y);
T('Y3 elle kapatılmışsa, yönetici değilse, örnek veride ve bağlantısızken yayınlamaz', Y.kapali && Y.ortak && Y.ornek && Y.baglisiz, Y);
T('Y4 başarısız yayın görünür (bir kez uyarır) ve yeniden denenir', Y.hata === 'unavailable' && Y.uyari === 1 && Y.tekrar, Y);
T('Y5 büyük belgede gömülü fotoğraf yayından çıkar, üründe kalır', Y.buyuk, Y);

// Müşteri telefonu
const M = await page.evaluate(async () => { const r = {}; _b2 = null; bulutMusteriMod = true; bulutKul = { uid: 'u1', rol: 'musteri', onay: true, ad: 'Ali' }; bulutMusteriYukleHepsi = async () => {}; musBildirimKart = () => '';
  db.ornek = true; db.cariler = []; db.satislar = []; db.hareketler = []; db.urunler = [{ id: 1, ad: 'Örnek Ürün', satis: 9, renkler: [] }];
  const ad = () => db.urunler.map(u => u.ad).join(); await bulutRolVerisiYukle(); r.ilk = ad();
  __belge['magaza/iqbasics'].urunler[0].ad = 'Güncel Ürün'; await katalogTazele(); r.hemen = ad(); _katalogZaman = Date.now() - 61000; portalView = 'katalog'; await katalogTazele(); r.sonra = ad(); r.ekran = document.getElementById('pov').textContent.includes('Güncel Ürün');
  db.ornek = true; db.urunler = [{ id: 1, ad: 'Örnek Ürün', satis: 9, renkler: [] }]; const g = __belge['magaza/iqbasics']; delete __belge['magaza/iqbasics']; const m = []; window.toast = (x) => m.push(x); await bulutRolVerisiYukle(); r.yok = ad(); r.uyari = m.join(); __belge['magaza/iqbasics'] = g; return r; });
T('M1 müşteri geri dönünce liste tazelenir (dakikada en çok bir kez), ekran yenilenir', M.ilk === 'Gizli Fiyatlı Ürün' && M.hemen === M.ilk && M.sonra === 'Güncel Ürün' && M.ekran, M);
T('M2 liste inemezse örnek ürün gösterilmez, uyarı çıkar', M.yok === '' && /alınamadı/.test(M.uyari), M);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
