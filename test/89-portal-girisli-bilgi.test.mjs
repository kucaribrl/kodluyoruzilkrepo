// v228 — Giriş yapmış müşteriden sepette ad / telefon / adres tekrar istenmez (bilgiler hesaptan gelir, "Değiştir" ile açılır);
// sipariş yine o bilgilerle gider. Çalışan, yönetici önizlemesi ve bilgisi eksik hesapta alanlar görünür; girişsiz ziyaretçi kataloğu görmez. Firebase yok.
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

const R = await page.evaluate(async () => {
  const r = {}; const pov = document.getElementById('pov');
  const u = db.urunler.find(x => renkObjs(x).some(c => (+c.stok || 0) > 0));
  const ekle = () => { portalSepet = []; portalRenkMik(u.id, renkObjs(u).find(c => (+c.stok || 0) > 0).ad, 1); portalView = 'sepet'; portalCiz(); };
  pov.style.display = 'block';
  // 1) girişsiz ziyaretçi (müşteri cihazı): katalog yerine giriş ekranı
  bulutMusteriMod = true; bulutKul = null; portalView = 'katalog'; portalCiz();
  r.ziyaretci = portalView === 'bulutgiris' && !pov.querySelector('.pcard') && !pov.querySelector('.psat');
  // 2) giriş yapmış müşteri
  portalMusAd = ''; portalTel = ''; portalBilgiAc = false;
  bulutKul = { uid: 'm1', rol: 'musteri', onay: true, ad: 'Aksoy Konfeksiyon', tel: '0532 111 22 33' };
  portalView = 'katalog'; portalCiz(); ekle();
  const t = pov.textContent;
  r.alanYok = !document.getElementById('p-ad') && !document.getElementById('p-tel') && !document.getElementById('p-adres');
  r.bilgiVar = t.includes('Sipariş veren') && t.includes('Aksoy Konfeksiyon') && t.includes('0532 111 22 33');
  r.notVar = !!document.getElementById('p-not');
  [...pov.querySelectorAll('a')].find(a => a.textContent === 'Değiştir').click();
  r.degistir = document.getElementById('p-ad') && document.getElementById('p-ad').value === 'Aksoy Konfeksiyon' && document.getElementById('p-tel').value === '0532 111 22 33';
  portalBilgiAc = false; portalCiz();
  let giden = null; const orj = bulutSiparisGonder; bulutSiparisGonder = async o => { giden = o; return true; };
  portalGonder(); await new Promise(res => setTimeout(res, 50)); bulutSiparisGonder = orj;
  r.gonder = !!giden && giden.mus === 'Aksoy Konfeksiyon' && giden.tel === '0532 111 22 33' && portalView === 'tesekkur' && portalBilgiAc === false;
  // 2b) v235: yavaş ağda iki dokunuş → TEK sipariş (gönderim sürerken ikinci basış reddedilir; bitince kilit açılır)
  { let n = 0; bulutSiparisGonder = o => { n++; return new Promise(res => setTimeout(() => res(true), 150)); };
    portalView = 'katalog'; portalCiz(); ekle(); portalGonder(); portalGonder(); await new Promise(res => setTimeout(res, 250));
    const sonra = window._portalGonderiliyor; bulutSiparisGonder = orj; r.cift = { n, sonra }; }
  // 3) telefonu olmayan hesap → alanlar açık (sipariş için telefon gerekir)
  portalTel = ''; bulutKul = { uid: 'm2', rol: 'musteri', onay: true, ad: 'Telsiz Firma' }; portalMusAd = ''; portalView = 'katalog'; portalCiz(); ekle();
  r.telYok = !!document.getElementById('p-tel');
  // 4) çalışan (müşteri adına sipariş) → alanlar açık
  portalMusAd = ''; portalTel = ''; bulutKul = { uid: 'c1', rol: 'calisan', onay: true, ad: 'Satışçı', tel: '0555 000 00 00' }; portalView = 'katalog'; portalCiz(); ekle();
  r.calisan = !!document.getElementById('p-ad');
  // 5) yönetici önizlemesi (giriş yok) → alanlar açık
  bulutMusteriMod = false; bulutKul = null; portalMusAd = ''; portalTel = ''; portalOnizle(); ekle();
  r.oniz = !!document.getElementById('p-ad') && !!document.getElementById('p-tel');
  portalSepet = []; portalKapat();
  return r;
});
T('A1 girişsiz ziyaretçi kataloğu görmez, giriş ekranına yönlenir', R.ziyaretci, R);
T('A2 giriş yapmış müşteride ad / telefon / adres alanı YOK; "Sipariş veren" kartında hesap bilgileri yazar', R.alanYok && R.bilgiVar, R);
T('A3 sipariş notu alanı yine var; "Değiştir" alanları dolu olarak açar', R.notVar && R.degistir, R);
T('A4 sipariş hesaptaki ad ve telefonla gider', R.gonder, R);
T('A4b (v235) çift dokunuş: gönderim sürerken ikinci basış ikinci sipariş AÇMAZ (1 gönderim), bitince kilit açılır', R.cift && R.cift.n === 1 && R.cift.sonra === false, R.cift);
T('A5 hesapta telefon yoksa, çalışan girişinde ve yönetici önizlemesinde alanlar görünür', R.telYok && R.calisan && R.oniz, R);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
