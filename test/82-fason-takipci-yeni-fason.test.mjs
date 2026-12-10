// v220 — Fason takipçi yeni fasoncu açamaz (bulut kuralı ona cari yazdırmaz; yeni cari aynı işlemdeki iş emri değişikliğiyle birlikte
// REDDEDİLİYORDU → iş emri de buluta gitmiyordu). Listeden seçince çalışır. Yönetici / ortak / mağaza / bulutsuz cihaz eskisi gibi açar.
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

const kur = (rol, personel) => page.evaluate(([rol, personel]) => {
  db.rol = rol; db.personelMod = personel; const ek = Math.random().toString(36).slice(2, 6);
  const f = { id: nid('c'), tip: 'fason', ad: 'Kayıtlı Atölye ' + ek, tel: '', bakiye: 0 }; db.cariler.push(f);
  const i = { id: nid('ie'), urun: 'Deneme', kod: 'DN', birim: 'adet', hedef: 10, durum: 'devam', baslangic: Date.now(), gun: 5, renkDagilim: [{ ad: 'Siyah', adet: 10 }], malzeme: [],
    duraklar: [{ ad: 'Kesim', fasonId: null, ucret: 0, gonderilen: 10, gelen: 10, defolu: 0, gonderilenRenk: { Siyah: 10 }, renkGelen: { Siyah: 10 }, renkDefo: {}, durum: 'tamam' }] };
  db.isemirleri.push(i); save(); return { ie: i.id, kayitli: f.ad, ek };
}, [rol, personel]);
const dene = (k, yol, fasonAd) => page.evaluate(([k, yol, fasonAd]) => {
  const t = []; const eskiT = window.toast; window.toast = (m) => t.push(m); const cari0 = db.cariler.length, i = db.isemirleri.find(v => v.id === k.ie), d0 = JSON.stringify(i.duraklar);
  let ph = '';
  if (yol === 'duzenle') { durakGuncelle(k.ie, 0); document.getElementById('d-fas').value = fasonAd; durakKaydet(k.ie, 0); }
  else { formDurakEkle(k.ie); ph = document.getElementById('de-fas').getAttribute('placeholder'); document.getElementById('de-fas').value = fasonAd; durakEkleKaydet(k.ie); }
  window.toast = eskiT; try { closeM(); } catch (e) {}
  const yeniCari = db.cariler.length - cari0, dk = i.duraklar.map(d => d.fasonId ? (cari(d.fasonId) || {}).ad : null);
  return { yeniCari, degisti: JSON.stringify(i.duraklar) !== d0, dk, n: i.duraklar.length, t, ph };
}, [k, yol, fasonAd]);

// ---- A) fason takipçi ----
let k = await kur('fasontakip', true);
const a1 = await dene(k, 'duzenle', 'Yeni Atölye ' + k.ek);
T('A1 fason takipçi durak düzenlerken yeni fasoncu adı yazınca: cari AÇILMAZ, durak değişmez, uyarı verilir', a1.yeniCari === 0 && !a1.degisti && a1.t.some(m => /kayıtlı fasoncu değil/.test(m)), a1);
const a2 = await dene(k, 'duzenle', k.kayitli);
T('A2 fason takipçi listedeki fasoncuyu seçince durak kaydedilir', a2.yeniCari === 0 && a2.dk[0] === k.kayitli, a2);
const a3 = await dene(k, 'ekle', 'Yeni Nakış ' + k.ek);
T('A3 fason takipçi yeni durağa yeni fasoncu yazınca: durak EKLENMEZ, cari açılmaz', a3.yeniCari === 0 && a3.n === 1 && a3.t.some(m => /kayıtlı fasoncu değil/.test(m)), a3);
T('A4 fason takipçinin alanında "listeden seç" yazar', a3.ph === 'listeden seç', a3.ph);
const a5 = await dene(k, 'ekle', k.kayitli.toLocaleUpperCase('tr-TR'));
T('A5 listedeki fasoncu (büyük harfle yazılsa da) seçilince durak eklenir', a5.yeniCari === 0 && a5.n === 2 && a5.dk[1] === k.kayitli, a5);
const a6 = await page.evaluate(() => { const c0 = db.cariler.length; const r = fasonCoz('Hiç Olmayan Atölye'); return { r, yeni: db.cariler.length - c0, bos: fasonCoz('  ') }; });
T('A6 yeni iş emrindeki kesimci de aynı kapıdan geçer (fasonCoz false; boş ad = fason yok)', a6.r === false && a6.yeni === 0 && a6.bos === null, a6);

// ---- B) cari yazabilenler eskisi gibi ----
for (const [rol, personel, ad] of [['patron', false, 'B1 patron (bulutsuz / yönetici)'], ['ortak', true, 'B2 ortak'], ['magaza', true, 'B3 mağaza']]) {
  k = await kur(rol, personel); const b = await dene(k, 'ekle', 'Yeni Ütü ' + k.ek);
  T(ad + ' yeni fasoncu yazınca cari açılır, durak eklenir; alan "yeni ekle" der', b.yeniCari === 1 && b.n === 2 && b.dk[1] === 'Yeni Ütü ' + k.ek && /yeni ekle/.test(b.ph), b);
}
await page.evaluate(() => { db.rol = 'patron'; db.personelMod = false; });

// ---- C) neden: sunucu yetki eşleniği fason takipçinin cari kaydını reddeder ----
const { islemYetkisi } = await import(path.join(ROOT, 'js/bulut2/yetki.mjs'));
const FT = { uid: 'u-ft', rol: 'fasontakip', onay: true, lokler: ['L1'] }, bil = { kayitVar: () => false, ozet: () => 0 };
const uop = (kayitlar) => ({ id: 'op-' + Math.random(), kul: 'u-ft', tur: 'uretim', etki: {}, anahtarlar: [], kayitlar, skalerler: [] });
const c1 = islemYetkisi(uop([{ L: 'isemirleri', id: 1 }, { L: 'cariler', id: 9 }]), FT, bil), c2 = islemYetkisi(uop([{ L: 'isemirleri', id: 1 }]), FT, bil);
T('C1 neden: sunucu yetki eşleniği fason takipçinin iş emri + YENİ CARİ işlemini reddeder; yalnız iş emri işlemi geçer', c1.length > 0 && c2.length === 0, { c1, c2 });

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
