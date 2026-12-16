// v229 — Katalog (ürün, fiyat, kupon) girişsiz okunamaz: müşteri cihazı giriş öncesi yalnız VİTRİN belgesini (firma adı/logo/iletişim + kayıt izin listesi)
// okur; ürünler onaylı girişten sonra yüklenir, çıkışta silinir. Yönetici yayını iki belgeyi de yazar. Kurallar: magaza yalnız onaylı, vitrin herkese. Firebase sahte.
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
const RULES = fs.readFileSync(path.join(ROOT, 'firestore.v2.rules'), 'utf8');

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

// V1 giriş öncesi: yalnız vitrin okunur, ürün/fiyat gelmez
const v1 = await page.evaluate(async () => { bulutMusteriMod = true; bulutKul = null; await bulutVitrinYukle();
  return { oku: __oku.slice(), firma: db.firma, tel: db.firmaWp, izin: db.telIzin, ur: db.urunler.map(u => u.ad), kup: (db.kuponlar || []).map(k => k.kod) }; });
T('V1 giriş öncesi yalnız vitrin okundu (katalog belgesi okunmadı)', JSON.stringify(v1.oku) === '["magaza_vitrin/iqbasics"]', v1);
T('V2 vitrinden firma adı, iletişim ve kayıt izin listesi geldi', v1.firma === 'Vitrin Firma' && v1.tel === '905551112233' && v1.izin.abc123 === 7, v1);
T('V3 giriş öncesi buluttaki ürün / kupon cihaza gelmedi', !v1.ur.includes('Gizli Fiyatlı Ürün') && !v1.kup.includes('GIZLI'), v1);

// V4 musteriBulutAc sırası: vitrin → (onaysız hesap) katalog okunmaz
const v4 = await page.evaluate(async () => { __oku = []; bulutMusteriMod = false; window.__girisli = true;
  bulutProfilYukle = async () => { bulutKul = { uid: 'u1', rol: 'musteri', onay: false, ad: 'Ali' }; return bulutKul; }; portalAc = () => {};
  await musteriBulutAc(); return { oku: __oku.slice(), mod: bulutMusteriMod, ur: db.urunler.map(u => u.ad) }; });
T('V4 onay bekleyen hesap: müşteri linki açılınca katalog OKUNMADI, ürün yok', v4.mod === true && !v4.oku.includes('magaza/iqbasics') && v4.oku.includes('magaza_vitrin/iqbasics') && !v4.ur.includes('Gizli Fiyatlı Ürün'), v4);

// V5 onaylı müşteri: katalog girişten sonra yüklenir
const v5 = await page.evaluate(async () => { __oku = []; bulutKul = { uid: 'u1', rol: 'musteri', onay: true, ad: 'Ali' }; bulutMusteriYukleHepsi = async () => {};
  await bulutRolVerisiYukle(); return { oku: __oku.slice(), ur: db.urunler.map(u => u.ad), kup: db.kuponlar.map(k => k.kod), min: db.minSiparis, izin: db.telIzin }; });
T('V5 onaylı müşteri girişinden sonra katalog yüklendi (ürün, kupon, en az sipariş)', v5.oku.includes('magaza/iqbasics') && v5.ur.includes('Gizli Fiyatlı Ürün') && v5.kup.includes('GIZLI') && v5.min === 100, v5);

// V6 "Onaylandı mı? Kontrol et" düğmesi kataloğu da yükler
const v6 = await page.evaluate(async () => { bulutKul = { uid: 'u1', rol: 'musteri', onay: false, ad: 'Ali' }; portalView = 'bulutonay'; portalCiz();
  const b = [...document.querySelectorAll('#pov button')].find(x => /Onaylandı mı/.test(x.textContent)); return b ? b.getAttribute('onclick') : null; });
T('V6 onay bekleme ekranındaki kontrol düğmesi onay gelince kataloğu da yükler', /bulutRolVerisiYukle/.test(v6 || ''), v6);

// V7 çıkış: ürün / kupon / indirim cihazdan silinir
const v7 = await page.evaluate(async () => { await portalBulutCikis(); return { ur: db.urunler.length, kup: db.kuponlar.length, kad: db.kademe.length, min: db.minSiparis, kul: bulutKul,
  ls: JSON.parse(localStorage.getItem(KEY) || '{}').urunler }; });
T('V7 portaldan çıkınca ürün, kupon, indirim cihazda kalmaz (bellek + kayıt)', v7.ur === 0 && v7.kup === 0 && v7.kad === 0 && v7.min === 0 && v7.kul === null && Array.isArray(v7.ls) && v7.ls.length === 0, v7);

// V8 vitrin yoksa (yeni kurallar yayınlanmadan önceki geçiş) eski katalog belgesinden firma + izin listesi okunur
const v8 = await page.evaluate(async () => { __oku = []; delete __belge['magaza_vitrin/iqbasics']; db.telIzin = {}; await bulutVitrinYukle();
  return { oku: __oku.slice(), firma: db.firma, izin: db.telIzin, ur: db.urunler.map(u => u.ad) }; });
T('V8 vitrin henüz yoksa eski belgeden yalnız firma + izin listesi alındı (ürün yüklenmedi)', JSON.stringify(v8.oku) === '["magaza_vitrin/iqbasics","magaza/iqbasics"]' && v8.firma === 'Katalog Firma' && v8.izin.abc123 === 7 && !v8.ur.includes('Gizli Fiyatlı Ürün'), v8);

// V9 kayıt sırasında izin listesi tazelenirken katalog değil vitrin okunur
const v9 = await page.evaluate(async () => { __oku = []; __belge['magaza_vitrin/iqbasics'] = { firma: 'Vitrin Firma', telIzin: { yeni: 3 } }; db.telIzin = { eski: 1 };
  window.davetRol = null; bulutKul = null; portalView = 'bulutgiris'; bulutAuthTab = 'kayit'; portalCiz();
  const t = []; const o = window.toast; window.toast = (m) => t.push(String(m)); bulutKayit = async () => ({ ok: false, hata: 'test' });
  $('pb-ad').value = 'Deneme'; $('pb-tel').value = '05550000000'; $('pb-pw').value = 'parola1'; try { await portalBulutKayit(); } finally { window.toast = o; }
  return { oku: __oku.slice(), t }; });
T('V9 kayıtta numara listede yoksa güncel liste VİTRİNDEN okunur (katalog okunmaz)', v9.oku.length >= 1 && v9.oku.every(y => y === 'magaza_vitrin/iqbasics'), v9);

// V10 yönetici yayını: katalog + vitrin yazılır; vitrinde ürün / fiyat / kupon YOK
const v10 = await page.evaluate(async () => { __yaz = []; bulutMusteriMod = false; window.__girisli = true; bulutKul = { uid: 'a', rol: 'admin', onay: true };
  db.ornek = false; db.firma = 'Firma A'; db.urunler = [{ id: 9, ad: 'Satış Ürünü', satis: 50, renkler: [] }]; db.kuponlar = [{ kod: 'K1', tip: 'yuzde', deger: 5 }];
  db.cariler = [{ id: 7, ad: 'Müşteri', tip: 'musteri', tel: '0555 123 45 67' }]; bulutTumKullanicilar = async () => []; await bulutYayinla();
  const v = __yaz.find(x => x.y === 'magaza_vitrin/iqbasics'), m = __yaz.find(x => x.y === 'magaza/iqbasics');
  return { v: v && v.v, mUr: m && m.v.urunler.length, ls: localStorage.getItem('iq_telIzinImza2') }; });
T('V10 yönetici yayını katalogu ve vitrini birlikte yazdı', !!v10.v && v10.mUr === 1 && !!v10.ls, v10);
T('V11 vitrinde yalnız firma / iletişim / izin listesi var — ürün, fiyat, kupon, kampanya, açık telefon YOK',
  !!v10.v && JSON.stringify(Object.keys(v10.v).sort()) === JSON.stringify(['firma', 'firmaLogo', 'firmaTel', 'firmaWp', 'guncelleme', 'telIzin']) && Object.keys(v10.v.telIzin).length === 1
  && !JSON.stringify(v10.v).includes('5551234567'), v10.v);
// V11b (v233) izin listesinde CARİ NUMARASI yok ve iz kısa (6 hane: geri çözülemez); kayıt kapısı yeni ve eski (16 hane) listeyi tanır
{ const r = await page.evaluate(async () => { const h = await sifreOzet('tel|' + telNorm('0555 123 45 67'));
    return { yeni: telIzinVar({ [h.slice(0, 6)]: 1 }, h), eski: telIzinVar({ [h.slice(0, 16)]: 7 }, h), yok: telIzinVar({ abcdef: 1 }, h), h6: h.slice(0, 6) }; });
  const iz = v10.v && v10.v.telIzin || {}, k = Object.keys(iz);
  T('V11b vitrin izin listesi: anahtar 6 hane, değer cari numarası değil (1); kayıt kapısı yeni + eski listeyi tanır, yabancı numarayı tanımaz',
    k.length === 1 && k[0] === r.h6 && iz[k[0]] === 1 && r.yeni && r.eski && !r.yok, { iz, r }); }

// V12 izin listesi kendiliğinden yayınlanınca vitrin de güncellenir
const v12 = await page.evaluate(async () => { __yaz = []; await telIzinYayinla(); return __yaz.map(x => x.y); });
T('V12 müşteri telefonu değişince izin listesi vitrine de yazılır', v12.includes('magaza_vitrin/iqbasics'), v12);

// V13–V14 kurallar
const blok = (yol) => { const b = 'match /' + yol + '/{doc} {', i = RULES.indexOf(b); return i < 0 ? '' : RULES.slice(i, RULES.indexOf('}', i + b.length) + 1); };
T('V13 kural: katalog (magaza) yalnız giriş yapmış ONAYLI hesaba açık, yazma yönetici', /allow read: if girisli\(\) && onayliMi\(\);/.test(blok('magaza')) && /allow write: if adminMi\(\);/.test(blok('magaza')) && !/if true/.test(blok('magaza')), blok('magaza'));
T('V14 kural: vitrin herkese okunur, yalnız yönetici yazar', /allow read: if true;/.test(blok('magaza_vitrin')) && /allow write: if adminMi\(\);/.test(blok('magaza_vitrin')), blok('magaza_vitrin'));

T('V15 sayfa hatası yok', errs.length === 0, errs);
console.log(`\n${ok} PASS, ${fail} FAIL`);
await br.close(); srv.close(); process.exit(fail ? 1 : 0);
