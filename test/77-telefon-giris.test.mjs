// v215 — Telefonla giriş biçimi:
//  A) telefon numarası nasıl yazılırsa yazılsın ("0532 …", "+90 532 …", "532 …", "(0532) 111-2233") TEK hesap kimliğine çevrilir
//  B) v215 öncesi hesaplar telefon NASIL yazıldıysa öyle açıldı: girişte önce tek biçim, bulunamazsa eski biçimler denenir
//     (yalnız "hesap yok" hatasında; şifre yanlış / internet yok → hemen durur)
//  C) yeni kayıt (portal, yöneticinin müşteriye hesap açması) tek biçimle açılır; aynı telefonun eski biçimli hesabı varsa ikinci hesap açılmaz
// Sentetik veri; Firebase yok (sahte giriş servisi).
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

const K = 'u05321112233@iqbasics.app';
// ---- A) tek biçim ----
const a = await page.evaluate(() => ['0532 111 22 33', '+90 532 111 22 33', '532 111 22 33', '905321112233', '(0532) 111-2233', '0090 532 111 22 33'].map(kimlikMail));
T('A1 telefonun her yazılışı aynı hesap kimliğine çevrilir', a.every(x => x === 'u05321112233@iqbasics.app'), a);
const a2 = await page.evaluate(() => [kimlikMail('Patron@Ornek.com '), kimlikMail(''), kimlikMail('abc'), kimlikAdaylar('Patron@Ornek.com')]);
T('A2 e-posta küçük harfe çevrilir, tek aday; boş / rakamsız giriş kimlik üretmez', a2[0] === 'patron@ornek.com' && a2[1] === '' && a2[2] === '' && JSON.stringify(a2[3]) === '["patron@ornek.com"]', a2);
const a3 = await page.evaluate(() => kimlikAdaylar('532 111 22 33'));
T('A3 adaylar: önce tek biçim, sonra eski biçimler (yazıldığı gibi, 0\'sız, 90\'lı), tekrar yok', JSON.stringify(a3) === JSON.stringify([K, 'u5321112233@iqbasics.app', 'u905321112233@iqbasics.app']), a3);

// ---- B) giriş: eski biçimli hesap bulunur ----
// sahte servis: yalnız `hesaplar` içindeki kimlik + şifre girer; yoksa invalid-credential (gerçek Firebase gibi)
const giris = (hesaplar, yazilan, kod) => page.evaluate(async ([hesaplar, yazilan, kod]) => {
  const g = []; const auth = { signInWithEmailAndPassword: async (m, s) => { g.push(m);
    if (kod) { const e = new Error('x'); e.code = kod; throw e; }
    if (hesaplar[m] && hesaplar[m] === s) return { user: { uid: 'u1' } }; const e = new Error('x'); e.code = 'auth/invalid-credential'; throw e; } };
  let ok = false, hata = ''; try { await kimlikGiris(auth, yazilan, 'gizli'); ok = true; } catch (e) { hata = e.code; } return { g, ok, hata };
}, [hesaplar, yazilan, kod || '']);
const b1 = await giris({ 'u905321112233@iqbasics.app': 'gizli' }, '0532 111 22 33');
T('B1 "+90" ile açılmış eski hesaba "0532 …" yazarak girilir', b1.ok && b1.g[b1.g.length - 1] === 'u905321112233@iqbasics.app', b1);
const b2 = await giris({ 'u5321112233@iqbasics.app': 'gizli' }, '+90 532 111 22 33');
T('B2 0\'sız açılmış eski hesaba "+90 …" yazarak girilir', b2.ok, b2);
const b3 = await giris({ [K]: 'gizli' }, '532 111 22 33');
T('B3 yeni biçimli hesapta tek deneme yeter', b3.ok && b3.g.length === 1, b3);
const b4 = await giris({}, '0532 111 22 33');
T('B4 hesap hiç yoksa en çok 3 deneme, sonra "hatalı" hatası', !b4.ok && b4.g.length === 3 && b4.hata === 'auth/invalid-credential', b4);
const b5 = await giris({}, '0532 111 22 33', 'auth/wrong-password');
const b6 = await giris({}, '0532 111 22 33', 'auth/network-request-failed');
const b7 = await giris({}, '0532 111 22 33', 'auth/too-many-requests');
T('B5 şifre yanlış / internet yok / çok deneme → başka biçim denenmez', b5.g.length === 1 && b6.g.length === 1 && b7.g.length === 1 && b6.hata === 'auth/network-request-failed', [b5, b6, b7]);

// gerçek ekranlar: portal girişi ve kilit ekranı aynı yolu kullanır
const b8 = await page.evaluate(async () => {
  const S = {}; for (const k of ['bulutBaslat', 'bulutProfilYukle', 'bulutRolVerisiYukle']) S[k] = window[k]; const F = window.firebase, g = [];
  window.bulutBaslat = () => true; window.bulutProfilYukle = async () => {}; window.bulutRolVerisiYukle = async () => {};
  window.firebase = { auth: () => ({ signInWithEmailAndPassword: async (m, s) => { g.push(m); if (m === 'u905321112233@iqbasics.app' && s === 'gizli') return {}; const e = new Error('x'); e.code = 'auth/invalid-credential'; throw e; } }) };
  const r1 = await bulutGirisPortal('0532 111 22 33', 'gizli'), r2 = await bulutGirisPortal('0532 111 22 33', 'yanlis'), r3 = await bulutGirisPortal('   ', 'gizli');
  const n = g.length; $('ok-mail').value = '0532 111 22 33'; $('ok-pw').value = 'yanlis'; await oturumKilitGiris(); const kilitG = g.slice(n), msg = $('ok-msg').textContent;
  for (const k in S) window[k] = S[k]; window.firebase = F; $('ok-pw').value = ''; $('ok-mail').value = '';
  return { r1, r2, r3, kilitG, msg };
});
T('B6 portal girişi eski biçimli hesabı bulur; yanlış şifrede "hatalı" der; boş kimlikte servise gidilmez', b8.r1.ok && !b8.r2.ok && /hatalı/.test(b8.r2.hata) && !b8.r3.ok && /gerekli/.test(b8.r3.hata), b8);
T('B7 kilit ekranı da aynı adayları dener ve "telefon veya şifre hatalı" der', JSON.stringify(b8.kilitG) === JSON.stringify([K, 'u5321112233@iqbasics.app', 'u905321112233@iqbasics.app']) && /telefon veya şifre hatalı/.test(b8.msg), b8);

// ---- C) yeni kayıt tek biçimle; eski biçimli hesap varsa ikinci hesap açılmaz ----
const c1 = await page.evaluate(async () => {
  const S = { bb: window.bulutBaslat, f: window.firebase, fb: _fb, bk: bulutKul }; const yeni = [], yaz = [];
  window.bulutBaslat = () => true;
  window.firebase = { auth: () => ({ createUserWithEmailAndPassword: async (m) => { yeni.push(m); return { user: { uid: 'x1' } }; } }) };
  _fb = { collection: () => ({ doc: () => ({ set: async (d) => { yaz.push(d.girisMail); } }) }) };
  const r = await bulutKayit('', 'gizli1', 'Deneme', '+90 (532) 111 22 33', 'musteri', 0);
  window.bulutBaslat = S.bb; window.firebase = S.f; _fb = S.fb; bulutKul = S.bk; return { r, yeni, yaz };
});
T('C1 portal kaydı "+90 (532) …" yazılsa da tek biçimle açılır', c1.r.ok && c1.yeni[0] === K && c1.yaz[0] === K, c1);
const c2 = await page.evaluate(async () => {
  const S = {}; for (const k of ['bulutBaslat', 'bulutGirisli', 'bulutAdminMi', '_ortamHatasi', 'bulutKullaniciOnayla']) S[k] = window[k]; const F = window.firebase, FB = _fb;
  window.bulutBaslat = () => true; window.bulutGirisli = () => true; window.bulutAdminMi = () => true; window._ortamHatasi = () => ''; window.bulutKullaniciOnayla = async () => true;
  const sor = [], yeni = []; let varolan = ['u905321112233@iqbasics.app'];
  _fb = { collection: () => ({ where: (alan, op, liste) => ({ get: async () => { sor.push([alan, op, liste]); return { empty: !liste.some(x => varolan.includes(x)) }; } }), doc: () => ({ set: async () => {} }) }) };
  const sec = { name: 'iqb-sec', auth: () => ({ createUserWithEmailAndPassword: async (m) => { yeni.push(m); return { user: { uid: 'x2' } }; }, signOut: async () => {} }), firestore: () => ({ collection: () => ({ doc: () => ({ set: async () => {} }) }) }) };
  window.firebase = { apps: [sec], initializeApp: () => sec };
  const c = { id: 990001, ad: 'Deneme Müşteri', tip: 'musteri', tel: '0532 111 22 33', sifre: 'gizli12' };
  const r1 = await _musteriBulutHesapAc(c); const y1 = yeni.slice();
  varolan = []; db.cariler.push(c); const r2 = await _musteriBulutHesapAc(c); db.cariler = db.cariler.filter(x => x.id !== 990001);
  for (const k in S) window[k] = S[k]; window.firebase = F; _fb = FB;
  return { r1, y1, r2, yeni, sor };
});
T('C2 aynı telefonun "+90" ile açılmış eski hesabı varsa yönetici ikinci hesap açamaz ("zaten bir bulut hesabı var")', c2.r1.d === 'kayitli' && c2.y1.length === 0 && c2.sor[0][0] === 'girisMail' && c2.sor[0][1] === 'in', c2);
T('C3 eski hesap yoksa hesap tek biçimle açılır', c2.r2.d === 'acildi' && c2.yeni[0] === K, c2);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
