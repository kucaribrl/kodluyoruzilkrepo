// Test 71 — v203 SENKRON ZORUNLU: canlı adreste bulut senkronu açık değilken HİÇBİR işlem yapılamaz (bütün roller; müşteri portalı dahil).
// GERÇEK index.html; dış ağ KAPALI. Canlı adres yerine testte localStorage iq_senkronZorunlu = '1' kullanılır.
//  K1 kilit açılışta görünür, ekranın tamamını kapatır (tıklama uygulamaya ulaşmaz), klavye / barkod engellenir, pencerelerde (giriş) klavye çalışır
//  K2 durumlar: bulut yok → "Bulut kullanılamıyor" + yenile · girişsiz → tek "Giriş yap" · onaysız hesap → onay bekliyor · girişli, senkron kapalı → "Senkronu aç" · bağlanıyor
//  K3 canlı senkron açılınca (canliAcik) ya da Bulut 2 çalışınca (_b2) kilit kalkar; kapanınca geri gelir
//  K4 müşteri cihazı (portal): kilit yok; girişsiz sepet kaydı ve kilitliyken sipariş gönderimi YAPILMAZ
//  K5 yerel adreste (bayrak yok) kilit yok — geliştirme / öbür testler etkilenmez; sürüm = önbellek
//  K6 tek giriş ekranı e-posta YA DA telefonla · K7 canlı adreste kapatılmış senkron açılışta yine bağlanır · K8 giriş cihazda kalıcı (LOCAL)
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

await p.evaluate(() => { window.bulutVar = () => true; window.bulutGirisli = () => false; _skT0 = 0; db.canliBulut = false; senkronKilitDenetle(); });
d = await durum(p);
T('K2b girişsiz → "Giriş yapın" + tek "Giriş yap" (yönetici ve personel aynı ekran)', d.baslik === 'Giriş yapın' && d.butonlar.some(b => /^🔑 Giriş yap$/.test(b)) && !d.butonlar.some(b => /Personel|Yönetici/.test(b)), d);
const gir = await p.evaluate(() => { document.querySelector('#senkron-kilit button').click(); const el = document.getElementById('oturumKilit');
  const r = { acik: getComputedStyle(el).display !== 'none', yer: document.getElementById('ok-mail').placeholder }; el.style.display = 'none'; return r; });
T('K2b2 "Giriş yap" giriş ekranını açar (kilidin üstünde); alan "E-posta veya telefon"', gir.acik && gir.yer === 'E-posta veya telefon', gir);
await p.evaluate(() => { window.bulutGirisli = () => true; senkronKilitDenetle(); });
d = await durum(p);
T('K2c girişli ama senkron kapalı → "Bulut senkronu kapalı" + "Senkronu aç"', d.baslik === 'Bulut senkronu kapalı' && d.butonlar.some(b => /Senkronu aç/.test(b)), d);
await p.evaluate(() => { bulutKul = { rol: 'magaza', onay: false }; senkronKilitDenetle(); });
d = await durum(p);
T('K2f onaysız personel hesabı → "Hesap onay bekliyor"', d.baslik === 'Hesap onay bekliyor', d);
await p.evaluate(() => { bulutKul = null; db.canliBulut = true; _skT0 = Date.now(); senkronKilitDenetle(); });
d = await durum(p);
T('K2d açılışın ilk saniyelerinde "Buluta bağlanılıyor…" (kilit yine açık)', d.gorunur && /bağlanılıyor/.test(d.baslik), d);
await p.evaluate(() => { _skT0 = 0; db.cariler = [{ id: 1, ad: 'x', tip: 'musteri', bakiye: 0 }]; db.ornek = false; senkronKilitDenetle(); });
d = await durum(p);
T('K2e gerçek veri varsa "Bu cihazdaki veriyi yedek indir" düğmesi de var', d.butonlar.some(b => /yedek indir/.test(b)), d);

// ===== K3 — senkron açılınca kilit kalkar =====
await p.evaluate(() => { canliAcik = true; }); await bekle(p, 1300);
d = await durum(p);
T('K3a canlı senkron açılınca (canliAcik) kilit kendiliğinden kalkar', !d.gorunur, d);
await p.evaluate(() => { canliAcik = false; }); await bekle(p, 1300);
d = await durum(p);
T('K3b senkron kapanınca kilit geri gelir', d.gorunur, d);
await p.evaluate(() => { _b2 = {}; }); await bekle(p, 1300);
d = await durum(p);
T('K3c Bulut 2 çalışınca (_b2) kilit kalkar', !d.gorunur, d);
await p.evaluate(() => { _b2 = null; senkronKilitDenetle(); });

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
const k7 = await p.evaluate(async () => { const c = []; const S = {}; for (const k of ['bulutVar', 'bulutBaslat', 'bulutGirisli', 'canliBaslat', 'canliRef']) S[k] = window[k];
  window.bulutVar = () => true; window.bulutBaslat = () => true; window.bulutGirisli = () => true; window.canliBaslat = () => { c.push(1); return true; };
  window.canliRef = () => ({ get: async () => ({ exists: false, metadata: {} }) }); const ornek = db.ornek; db.ornek = true; canliAcik = false; _b2 = null;
  db.canliBulut = false; const zor = await otoSenkron(); localStorage.removeItem('iq_senkronZorunlu'); db.canliBulut = false; const serbest = await otoSenkron(); localStorage.setItem('iq_senkronZorunlu', '1');
  for (const k in S) window[k] = S[k]; db.ornek = ornek; return { zor, serbest, cagri: c.length }; });
T('K7 canlı adreste kullanıcı senkronu kapatmış olsa da açılışta yine bağlanır; yerel adreste eski davranış (bağlanmaz)', k7.zor === true && k7.serbest === false && k7.cagri === 1, k7);
T('K8 giriş bu cihazda kalıcı: oturum LOCAL saklanır (her açılışta şifre sorulmaz)', /firebase\.auth\(\)\.setPersistence\(firebase\.auth\.Auth\.Persistence\.LOCAL\)/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')));

// ===== K5 — yerel adres, bayrak yok =====
const p2 = await sayfa(false); await bekle(p2, 1300);
d = await durum(p2);
T('K5a yerel adreste (bayrak yok) kilit YOK — öbür testler ve geliştirme etkilenmez', !d.gorunur && (await p2.evaluate(() => senkronZorunlu())) === false, d);
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), ih = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const no = x => (String(x || '').match(/(\d+)$/) || [])[1];
T('K5b canlı adres kuralı: CANLI_ALANLAR + ORTAM canlı; sürüm = önbellek', /return ORTAM==='canli'&&CANLI_ALANLAR\.indexOf\(String\(location\.hostname\)\)>=0;/.test(ih)
  && no((ih.match(/const APP_SURUM = '([^']+)'/) || [])[1]) === no((sw.match(/const CACHE = '([^']+)'/) || [])[1]));
T('Z sayfa hatası yok', HATA.length === 0, HATA);

await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
