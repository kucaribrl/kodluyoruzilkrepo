// v232 — Dışarıdaki fason atölyesi onay bekleyen müşteri siparişlerini görür: yönetici / ortak cihazı ARINDIRILMIŞ kopya (fason_siparis) tutar —
// yalnız ürün / renk / adet / tarih; müşteri adı, telefon, adres, fiyat, not YOK. Onaylanan / reddedilen siparişin kopyası silinir. Sahte Firestore.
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

await page.evaluate(() => {
  window.__fs = {}; window.__dinle = {}; window.__toast = []; const o = window.toast; window.toast = (m, ...a) => { window.__toast.push(String(m)); return o(m, ...a); };
  const kol = (c) => ({ where: () => ({ where: () => ({ onSnapshot: (f) => { __dinle[c] = f; return () => { delete __dinle[c]; }; } }),
      get: () => Promise.resolve({ forEach: (f) => Object.entries(__fs).forEach(([id, d]) => f({ id, data: () => d })) }),
      onSnapshot: (f) => { __dinle[c] = f; return () => { delete __dinle[c]; }; } }),
    doc: (id) => ({ set: (v) => { if (c === 'fason_siparis') __fs[id] = JSON.parse(JSON.stringify(v)); return Promise.resolve(); }, delete: () => { if (c === 'fason_siparis') delete __fs[id]; return Promise.resolve(); }, update: () => Promise.resolve() }) });
  _fb = { collection: kol }; bulutBaslat = () => true; bulutGirisli = () => true; portalSunucuAcik = () => false;
  window.__snap = (L) => ({ forEach: (f) => L.forEach(([id, d]) => f({ id, data: () => d })) });
});
const SIP = (mus, ek) => ({ magaza: 'iqbasics', durum: 'yeni', tip: 'siparis', uid: 'm-' + mus, mus, tel: '05321112233', adres: 'Gizli Sokak 5', sehir: 'İzmir', not: 'kapıya bırakın',
  tutar: 900, tarih: 1790000000000, olusturma: 1790000000000, kupon: { kod: 'YAZ10' },
  kalemler: [{ uid: 1, urun: 'Gömlek', mik: 3, birim: 'seri', fiyat: 300, kademeInd: 5, renkler: [{ ad: 'Siyah', mik: 2 }, { ad: 'Beyaz', mik: 1 }, { ad: 'Mavi', mik: 0 }] }], ...(ek || {}) });

// F1–F3 yönetici / ortak dinleyicisi kopyayı tutar
const f1 = await page.evaluate(async ([a, b, ist]) => { db.bekleyenPortal = []; siparisDinlemeDur(); siparisDinle();
  __dinle.siparisler(__snap([['sA', a], ['sB', b], ['iC', ist]])); await new Promise(r => setTimeout(r, 50)); const ilk = JSON.parse(JSON.stringify(__fs));
  __dinle.siparisler(__snap([['sB', b]])); await new Promise(r => setTimeout(r, 50)); const sonra = Object.keys(__fs); siparisDinlemeDur(); return { ilk, sonra }; },
  [SIP('Ali'), SIP('Cem', { kalemler: [{ urun: 'Pantolon', mik: 2, birim: 'adet', fiyat: 50 }] }), { ...SIP('Veli'), tip: 'istek', kalemler: [] }]);
T('F1 yeni müşteri siparişlerinin atölye kopyası yazıldı (ürün isteği hariç)', JSON.stringify(Object.keys(f1.ilk).sort()) === '["sA","sB"]', Object.keys(f1.ilk));
const kopya = JSON.stringify(f1.ilk.sA || {});
T('F2 kopyada YALNIZ ürün / renk / adet / tarih var — müşteri adı, telefon, adres, şehir, not, fiyat, tutar, kupon YOK',
  JSON.stringify(Object.keys(f1.ilk.sA || {}).sort()) === '["kalemler","magaza","tarih"]' && JSON.stringify(Object.keys((f1.ilk.sA.kalemler || [])[0] || {}).sort()) === '["birim","mik","renkler","urun"]'
  && !/Ali|0532|Gizli|İzmir|kapıya|YAZ10|"fiyat"|"tutar"|"kademeInd"|"uid"/.test(kopya) && /Gömlek/.test(kopya) && /Siyah/.test(kopya) && !/Mavi/.test(kopya), f1.ilk.sA);
T('F3 onaylanan / reddedilen sipariş "yeni" listesinden düşünce atölye kopyası SİLİNDİ', JSON.stringify(f1.sonra) === '["sB"]', f1.sonra);

// F4–F6 fason (dış atölye) cihazı
const f4 = await page.evaluate(async () => { bulutMusteriMod = true; bulutKul = { uid: 'f1', rol: 'fason', onay: true, ad: 'Atölye' }; fasonIsler = []; bulutFasonIsleriYukle = async () => {};
  bulutKatalogYukle = async () => true; window.__toast = []; await bulutRolVerisiYukle();
  const dinliyor = typeof __dinle.fason_siparis === 'function';
  __dinle.fason_siparis(__snap(Object.entries(__fs))); const ilkToast = window.__toast.length; portalView = 'fason'; portalCiz(); const t1 = document.getElementById('pov').innerText;
  __dinle.fason_siparis(__snap([...Object.entries(__fs), ['sZ', { magaza: 'iqbasics', tarih: Date.now(), kalemler: [{ urun: 'Ceket', birim: 'adet', mik: 4, renkler: [] }] }]]));
  const t2 = document.getElementById('pov').innerText; const toastlar = window.__toast.slice(); return { dinliyor, ilkToast, t1, t2, toastlar }; });
T('F4 fason girişinde atölye kopyası dinlenir', f4.dinliyor, f4);
T('F5 fason ekranında "Müşteri Siparişleri (onay bekleyen)": ürün, adet, renk; müşteri adı / telefon / fiyat YOK',
  /Müşteri Siparişleri \(onay bekleyen\) · 1/.test(f4.t1) && /Pantolon/.test(f4.t1) && /2 adet/.test(f4.t1) && !/Cem|0532|₺/.test(f4.t1), f4.t1.slice(0, 500));
T('F6 açılışta bildirim yok; SONRA gelen siparişte bildirim + ekran kendiliğinden yenilenir', f4.ilkToast === 0 && f4.toastlar.some(t => /Yeni müşteri siparişi geldi/.test(t)) && /Ceket/.test(f4.t2) && /· 2/.test(f4.t2), f4);
const f7 = await page.evaluate(async () => { await portalBulutCikis(); return { dinle: typeof __dinle.fason_siparis, n: fasonSiparisler.length }; });
T('F7 çıkışta dinleme durur, liste temizlenir', f7.dinle === 'undefined' && f7.n === 0, f7);

// F8 kural metni
const i = RULES.indexOf('match /fason_siparis/{id} {'), blok = i < 0 ? '' : RULES.slice(i, RULES.indexOf('\n    }', i));
T('F8 kural: onaylı fason OKUR; yalnız yönetici / ortak yazar, alanlar magaza / tarih / kalemler ile sınırlı',
  /allow read: if siparisYonetir\(\) \|\| \(girisli\(\) && onayliMi\(\) && rolu\(\) == 'fason'\);/.test(blok) && /allow create, update: if siparisYonetir\(\) && request\.resource\.data\.keys\(\)\.hasOnly\(\['magaza', 'tarih', 'kalemler'\]\)/.test(blok)
  && /allow delete: if siparisYonetir\(\);/.test(blok), blok);
T('F9 sayfa hatası yok', errs.length === 0, errs);
console.log(`\n${ok} PASS, ${fail} FAIL`);
await br.close(); srv.close(); process.exit(fail ? 1 : 0);
