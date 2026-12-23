// Test 71 — v203 SENKRON ZORUNLU: canlı adreste bulut senkronu açık değilken HİÇBİR işlem yapılamaz (bütün roller; müşteri portalı dahil).
// GERÇEK index.html; dış ağ KAPALI. Canlı adres yerine testte localStorage iq_senkronZorunlu = '1' kullanılır.
//  K1 kilit açılışta görünür, ekranın tamamını kapatır (tıklama uygulamaya ulaşmaz), klavye / barkod engellenir, pencerelerde (giriş) klavye çalışır
//  K2 durumlar: bulut yok → "Bulut kullanılamıyor" + yenile · girişsiz → tek "Giriş yap" · onaysız hesap → onay bekliyor · girişli, bağlantı yok → "Yeniden bağlan" · bağlanıyor
//  K3 Bulut 2 çalışınca (_b2) kilit kalkar; durunca geri gelir (v208: eski 8 belgeli senkron kaldırıldı)
//  K4 müşteri cihazı (portal): kilit yok; girişsiz sepet kaydı ve kilitliyken sipariş gönderimi YAPILMAZ
//  K5 yerel adreste (bayrak yok) kilit yok — geliştirme / öbür testler etkilenmez; sürüm = önbellek
//  K6 tek giriş ekranı e-posta YA DA telefonla · K7 girişli yönetici / onaylı personel açılışta Bulut 2'ye bağlanır, onaysız hesap bağlanmaz · K8 giriş cihazda kalıcı (LOCAL)
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 900) : '')); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]);
  if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });
const HATA = [];
async function sayfa(zorunlu) {
  const ctx = await br.newContext({ serviceWorkers: 'block' });
  await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  if (zorunlu) await ctx.addInitScript(() => { try { localStorage.setItem('iq_senkronZorunlu', '1'); } catch (e) {} });
  const p = await ctx.newPage(); p.on('pageerror', e => HATA.push(e.message));
  await p.goto(`http://localhost:${srv.address().port}/`);
  await p.waitForFunction(() => typeof db !== 'undefined' && document.getElementById('app') && typeof senkronKilitDenetle === 'function');
  return p;
}
const bekle = (p, ms) => p.waitForTimeout(ms);
const durum = (p) => p.evaluate(() => { const el = document.getElementById('senkron-kilit');
  const g = !!el && getComputedStyle(el).display !== 'none';
  const ust = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
  return { gorunur: g, baslik: g ? document.getElementById('sk-baslik').textContent : '', butonlar: g ? [...el.querySelectorAll('button')].map(b => b.textContent.trim()) : [],
    ustte: !!(ust && ust.closest && ust.closest('#senkron-kilit')) }; });

// ===== K1 / K2 — zorunlu, bulut yok =====
const p = await sayfa(true);
await bekle(p, 300);
let d = await durum(p);
T('K1 açılışta kilit görünür ve ekranın tamamını kapatır (ortadaki nokta kilide ait)', d.gorunur && d.ustte, d);
T('K2a bulut yüklenemedi → "Bulut kullanılamıyor" + yalnız sayfayı yenile', d.baslik === 'Bulut kullanılamıyor' && d.butonlar.length === 1 && /yenile/.test(d.butonlar[0]), d);
const tus = await p.evaluate(() => { const e1 = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }); document.body.dispatchEvent(e1);
  const i = document.createElement('input'); document.getElementById('ov').appendChild(i); const e2 = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }); i.dispatchEvent(e2); i.remove();
  return { govde: e1.defaultPrevented, pencere: e2.defaultPrevented }; });
T('K1b kilitliyken klavye / barkod uygulamaya ulaşmaz; giriş penceresinde (#ov) klavye çalışır', tus.govde && !tus.pencere, tus);
const tik = await p.evaluate(() => { const nav = [...document.querySelectorAll('button,.row,[onclick]')].find(x => x.offsetParent && !x.closest('#senkron-kilit'));
  if (!nav) return null; const r = nav.getBoundingClientRect(); const u = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(u && u.closest('#senkron-kilit')); });
T('K1c uygulamadaki bir düğmenin üstüne tıklama kilide gelir (uygulamaya ulaşmaz)', tik === true, tik);

await p.evaluate(() => { window.bulutVar = () => true; window.bulutGirisli = () => false; _skT0 = 0; senkronKilitDenetle(); });
d = await durum(p);
T('K2b girişsiz → "Giriş yapın" + tek "Giriş yap" (yönetici ve personel aynı ekran)', d.baslik === 'Giriş yapın' && d.butonlar.some(b => /^🔑 Giriş yap$/.test(b)) && !d.butonlar.some(b => /Personel|Yönetici/.test(b)), d);
const gir = await p.evaluate(() => { document.querySelector('#senkron-kilit button').click(); const el = document.getElementById('oturumKilit');
  const r = { acik: getComputedStyle(el).display !== 'none', yer: document.getElementById('ok-mail').placeholder }; el.style.display = 'none'; return r; });
T('K2b2 "Giriş yap" giriş ekranını açar (kilidin üstünde); alan "E-posta veya telefon"', gir.acik && gir.yer === 'E-posta veya telefon', gir);
await p.evaluate(() => { window.bulutGirisli = () => true; senkronKilitDenetle(); });
d = await durum(p);
T('K2c girişli ama buluta bağlı değil → "Buluta bağlanılamadı" + "Yeniden bağlan"', d.baslik === 'Buluta bağlanılamadı' && d.butonlar.some(b => /Yeniden bağlan/.test(b)), d);
await p.evaluate(() => { bulutKul = { rol: 'magaza', onay: false }; senkronKilitDenetle(); });
d = await durum(p);
T('K2f onaysız personel hesabı → "Hesap onay bekliyor"', d.baslik === 'Hesap onay bekliyor', d);
await p.evaluate(() => { bulutKul = null; _skT0 = Date.now(); senkronKilitDenetle(); });
const sessiz = () => p.evaluate(() => { const el = document.getElementById('senkron-kilit'), c = getComputedStyle(el);
  return { acik: c.display !== 'none', saydam: c.backgroundColor === 'rgba(0, 0, 0, 0)', yaziYok: [...el.querySelectorAll('*')].every(x => getComputedStyle(x).visibility === 'hidden'),
    zemin: c.backgroundColor === getComputedStyle(document.getElementById('pov')).backgroundColor, tikKesik: document.elementFromPoint(innerWidth / 2, innerHeight / 2) === el }; });
d = await sessiz();
T('K2j v248: yalnız örnek veri olan telefonda (müşteri telefonu olabilir) hesap anlaşılana kadar uygulama görünmez; karartma / yazı da yok (düz sayfa rengi)', d.acik && !d.saydam && d.zemin && d.yaziYok && d.tikKesik, d);
await p.evaluate(() => { db.ornek = false; senkronKilitDenetle(); });
d = await sessiz();
T('K2d kendi verisi olan cihazda bağlanırken yazı / karartma yok (saydam, uygulama görünür), ama işlem yine engelli', d.acik && d.saydam && d.yaziYok && d.tikKesik, d);
await p.evaluate(() => { bulutKul = { rol: 'magaza', onay: false }; senkronKilitDenetle(); });
d = await durum(p); const d2 = await sessiz();
T('K2g ilk saniyelerde onaysız hesaba uygulama gösterilmez (ekran hemen kapanır)', d.baslik === 'Hesap onay bekliyor' && !d2.saydam && !d2.yaziYok, { d, d2 });
await p.evaluate(() => { bulutKul = null; window.bulutGirisli = () => false; _authCozuldu = true; senkronKilitDenetle(); });
d = await durum(p); const d3 = await sessiz();
T('K2h girişsiz olduğu anlaşılınca beklemeden "Giriş yapın"', d.baslik === 'Giriş yapın' && !d3.saydam && !d3.yaziYok, { d, d3 });
await p.evaluate(() => { window.bulutGirisli = () => true; _skT0 = 0; _b2Basliyor = true; db.ornek = true; senkronKilitDenetle(); }); /* v248: yeni personel telefonu (örnek veri) bağlanırken de saydam — veri inerken boş ekran kalmaz */
const d4 = await sessiz(); await p.evaluate(() => { db.ornek = false; }); await p.evaluate(() => { _skBasT = Date.now() - 31000; senkronKilitDenetle(); });
d = await durum(p); const d5 = await sessiz(); await p.evaluate(() => { _b2Basliyor = null; });
T('K2i bağlanma 30 sn sürerse "Buluta bağlanılamadı" ekranı çıkar', d4.saydam && d.baslik === 'Buluta bağlanılamadı' && !d5.saydam, { d4, d, d5 });
await p.evaluate(() => { _skT0 = 0; db.cariler = [{ id: 1, ad: 'x', tip: 'musteri', bakiye: 0 }]; db.ornek = false; senkronKilitDenetle(); });
d = await durum(p);
T('K2e gerçek veri varsa "Bu cihazdaki veriyi yedek indir" düğmesi de var', d.butonlar.some(b => /yedek indir/.test(b)), d);

// ===== K3 — senkron açılınca kilit kalkar =====
await p.evaluate(() => { _b2 = {}; }); await bekle(p, 1300);
d = await durum(p);
T('K3a Bulut 2 çalışınca (_b2) kilit kendiliğinden kalkar', !d.gorunur, d);
await p.evaluate(() => { _b2 = null; }); await bekle(p, 1300);
d = await durum(p);
T('K3b Bulut 2 durunca kilit geri gelir', d.gorunur, d);
const k3c = await p.evaluate(() => ['canliAcik', 'canliBaslat', 'canliDur', 'canliBulutAyar', 'canliRef'].filter(k => typeof window[k] !== 'undefined'));
T('K3c eski 8 belgeli senkronun açma/kapama yolları yok (kilit yalnız Bulut 2 ile kalkar)', k3c.length === 0, k3c);
await p.evaluate(() => { senkronKilitDenetle(); });

// ===== K4 — müşteri portalı =====
const k4 = await p.evaluate(() => { const r = {};
  portalMusAd = 'Sentetik Alıcı'; portalSepet = [{ uid: 1, urun: 'x', mik: 1, birim: 'seri' }];
  const once = JSON.stringify(db.bekleyenPortal || []); portalGonder(); r.gonderKilitli = JSON.stringify(db.bekleyenPortal || []) === once;
  bulutMusteriMod = true; senkronKilitDenetle(); const el = document.getElementById('senkron-kilit'); r.kilitYok = getComputedStyle(el).display === 'none';
  window.bulutGirisli = () => false; const t0 = JSON.stringify(db.portalTaslak || []); portalTaslakKaydet(); r.taslakYok = JSON.stringify(db.portalTaslak || []) === t0;
  bulutMusteriMod = false; portalSepet = []; portalMusAd = ''; senkronKilitDenetle(); return r; });
T('K4a kilitliyken portal siparişi cihaza kaydedilmez (bekleyenPortal değişmez)', k4.gonderKilitli, k4);
T('K4b müşteri cihazında kilit yok (katalog gezilir)', k4.kilitYok, k4);
T('K4c müşteri girişsiz sepet kaydı yapılmaz', k4.taslakYok, k4);

// ===== K6 — telefonla giriş; K7 — canlı adreste kapatılmış senkron açılışta yine bağlanır =====
const k6 = await p.evaluate(async () => { const g = []; const eski = window.firebase, eskiB = window.bulutBaslat;
  window.bulutBaslat = () => true; window.firebase = { auth: () => ({ signInWithEmailAndPassword: async (m, s) => { g.push(m); const e = new Error('x'); e.code = 'auth/wrong-password'; throw e; } }) };
  for (const v of ['0532 111 22 33', 'Patron@Ornek.com']) { $('ok-mail').value = v; $('ok-pw').value = 'gizli'; await oturumKilitGiris(); }
  const msg = $('ok-msg').textContent; window.firebase = eski; window.bulutBaslat = eskiB; $('ok-pw').value = ''; return { g, msg }; });
T('K6 giriş ekranı telefonla da girer (telefon → hesap e-postası), e-posta küçük harfe çevrilir; hatalı şifre mesajı', JSON.stringify(k6.g) === JSON.stringify(['u05321112233@iqbasics.app', 'patron@ornek.com']) && /telefon veya şifre hatalı/.test(k6.msg), k6);
const k7 = await p.evaluate(async () => { const c = []; const S = {}; for (const k of ['bulutVar', 'bulutBaslat', 'bulutGirisli', 'bulut2Baslat']) S[k] = window[k]; const K0 = bulutKul, M0 = localStorage.getItem('iq_bulutMimari');
  window.bulutVar = () => true; window.bulutBaslat = () => true; window.bulutGirisli = () => true; window.bulut2Baslat = async () => { c.push(1); return true; }; _b2 = null;
  localStorage.removeItem('iq_bulutMimari'); bulutKul = { rol: 'magaza', onay: false }; const onaysiz = await otoSenkron(); const mimari0 = localStorage.getItem('iq_bulutMimari');
  bulutKul = { rol: 'admin' }; const yonetici = await otoSenkron(); const mimari1 = localStorage.getItem('iq_bulutMimari');
  for (const k in S) window[k] = S[k]; bulutKul = K0; if (M0 === null) localStorage.removeItem('iq_bulutMimari'); else localStorage.setItem('iq_bulutMimari', M0);
  return { onaysiz, yonetici, cagri: c.length, mimari0, mimari1 }; });
T('K7 girişli yönetici açılışta Bulut 2\'ye bağlanır (cihaz Bulut 2 olarak işaretlenir); onaysız personel hesabı bağlanmaz', k7.onaysiz === false && k7.mimari0 === null && k7.yonetici === true && k7.cagri === 1 && k7.mimari1 === '2', k7);
const k7b = await p.evaluate(async () => { const c = []; const S = {}; for (const k of ['bulutVar', 'bulutBaslat', 'bulutGirisli', 'bulut2Baslat']) S[k] = window[k]; const K0 = bulutKul, O0 = db.ornek, C0 = db.cariler;
  window.bulutVar = () => true; window.bulutBaslat = () => true; window.bulutGirisli = () => true; window.bulut2Baslat = async () => { c.push(1); return true; }; _b2 = null; localStorage.removeItem('iq_bulutMimari');
  bulutKul = { rol: 'admin' }; db.ornek = false; db.cariler = [{ id: 77, ad: 'A', tip: 'musteri', bakiye: 0 }, { id: 77, ad: 'B', tip: 'musteri', bakiye: 0 }];
  const r = await otoSenkron(); const ov = (document.getElementById('ov') || {}).innerText || ''; try { closeM(); } catch (e) { /* yok */ }
  for (const k in S) window[k] = S[k]; bulutKul = K0; db.ornek = O0; db.cariler = C0; const m = localStorage.getItem('iq_bulutMimari'); localStorage.removeItem('iq_bulutMimari');
  return { r, cagri: c.length, m, ov: /DURDURULDU/.test(ov) && /aynı kimlik/.test(ov) }; });
T('K7b ilk bağlantıda aynı kimlikli iki kayıt varsa buluta HİÇBİR şey gönderilmez, cihaz Bulut 2 olarak işaretlenmez, neden ekranda yazar', k7b.r === false && k7b.cagri === 0 && k7b.m === null && k7b.ov, k7b);
T('K8 giriş bu cihazda kalıcı: oturum LOCAL saklanır (her açılışta şifre sorulmaz)', /firebase\.auth\(\)\.setPersistence\(firebase\.auth\.Auth\.Persistence\.LOCAL\)/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')));

// ===== K5 — yerel adres, bayrak yok =====
const p2 = await sayfa(false); await bekle(p2, 1300);
d = await durum(p2);
T('K5a yerel adreste (bayrak yok) kilit YOK — öbür testler ve geliştirme etkilenmez', !d.gorunur && (await p2.evaluate(() => senkronZorunlu())) === false, d);
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), ih = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const no = x => (String(x || '').match(/(\d+)$/) || [])[1];
T('K5b canlı adres kuralı: CANLI_ALANLAR (v237: staging yok); sürüm = önbellek', /return CANLI_ALANLAR\.indexOf\(String\(location\.hostname\)\)>=0;/.test(ih)
  && no((ih.match(/const APP_SURUM = '([^']+)'/) || [])[1]) === no((sw.match(/const CACHE = '([^']+)'/) || [])[1]));
T('Z sayfa hatası yok', HATA.length === 0, HATA);

await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
