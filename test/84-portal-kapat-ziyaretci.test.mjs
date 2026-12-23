// v222 — Portal ✕ düğmesi: giriş yapmamış ziyaretçi (müşteri cihazı, #siparis bağlantısı) ✕'e basınca portal kapanıp arkadaki
// örnek veriyle yönetici ekranı AÇILMAZ; portalda (katalogda) kalır. Yönetici cihazında / önizlemede ✕ yine portalı kapatır. Firebase yok.
// v249 — yönetim cihazında PIN kuruluysa ✕ önce PIN sorar (telefon müşterinin elindeyken uygulama açılmasın).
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

const R = await page.evaluate(() => {
  const r = {}; const pov = () => document.getElementById('pov').style.display;
  // 1) Ziyaretçi: müşteri cihazı (bulutMusteriMod), giriş yok (portal giriş ekranını gösterir) — ✕
  bulutMusteriMod = true; portalAc(); r.acik = pov() === 'block'; r.ilkView = portalView;
  portalKapat(); r.ziyGiris = { pov: pov(), view: portalView };
  portalKapat(); r.ziyKatalog = { pov: pov(), view: portalView };
  // 2) Önizleme (yönetici portalı gösteriyor) — müşteri cihazı olsa da önizlemede kapanır
  portalPreview = true; document.getElementById('pov').style.display = 'block'; portalKapat(); r.oniz = pov(); portalPreview = false;
  // 3) Yönetici cihazı (müşteri modu değil, giriş yok): ✕ portalı kapatıp uygulamaya döner
  bulutMusteriMod = false; portalAc(); portalKapat(); r.yonetici = { pov: pov(), cur };
  return r;
});
T('A1 ziyaretçi ✕ → portal açık kalır (yönetici ekranı açılmaz), giriş ekranı gösterilir', R.acik && R.ziyGiris.pov === 'block' && R.ziyGiris.view === 'bulutgiris', R);
T('A2 ikinci ✕ de portalı kapatmaz', R.ziyKatalog.pov === 'block', R);
T('A3 önizlemede ✕ portalı kapatır', R.oniz === 'none', R);
T('A4 yönetici cihazında ✕ portalı kapatıp uygulamaya döner', R.yonetici.pov === 'none' && R.yonetici.cur === 'portal', R);

const P = await page.evaluate(async () => {
  const r = {}, g = (id) => document.getElementById(id), hal = () => ({ pov: g('pov').style.display, sorar: g('ov').classList.contains('show') && !!g('pk-pin'), view: portalView, sepet: portalSepet.length, cur });
  const gir = async (v) => { g('pk-pin').value = v; await portalPinDene(); };
  db.rol = 'patron'; db.personelMod = false; db.pin = await pinOzet('2580'); go('panel');
  // önizleme: müşteri sepeti doldurmuş, ✕'e basıyor
  portalOnizle(); const u = db.urunler.find(x => !x.pasif && renkObjs(x).some(c => +c.stok > 0)); portalUrunAc(u.id); portalRenkMik(u.id, renkObjs(u).find(c => +c.stok > 0).ad, 1); portalView = 'sepet'; portalCiz();
  portalKapat(); r.sor = hal(); await gir('1111'); r.yanlis = { ...hal(), msg: g('pk-msg').textContent, kutu: g('pk-pin').value };
  closeM(); r.vazgec = hal(); portalKapat(); await gir('2580'); r.dogru = hal();
  portalAc(); portalKapat(); r.baglanti = hal(); closeM(); // bağlantıdan açılan müşteri giriş ekranı (önizleme değil)
  bulutMusteriMod = true; portalAc(); portalKapat(); r.musteri = hal(); bulutMusteriMod = false; // müşteri telefonu
  portalDilSec('en'); portalOnizle(); portalKapat(); r.dil = g('mB').innerText; closeM(); portalDilSec('tr');
  const kaldir = db.pin; db.pin = null; portalKapat(); r.pinsiz = { ...hal(), ipucu: g('toast').textContent };
  db.personelMod = true; g('toast').textContent = ''; portalOnizle(); portalKapat(); r.personel = { ...hal(), ipucu: g('toast').textContent }; db.personelMod = false;
  db.pin = kaldir; portalOnizle(); portalKapat(); for (let i = 0; i < 5; i++) await gir('0000'); await gir('2580'); r.cok = hal();
  return r;
});
T('P1 PIN kuruluysa ✕ PIN sorar; müşteri sayfası arkada açık kalır', P.sor.sorar && P.sor.pov === 'block', P.sor);
T('P2 yanlış PIN: uygulama açılmaz, uyarı yazar, kutu boşalır', P.yanlis.pov === 'block' && P.yanlis.sorar && /Yanlış PIN/.test(P.yanlis.msg) && P.yanlis.kutu === '', P.yanlis);
T('P3 vazgeçince müşteri sayfası olduğu gibi kalır (aynı ekran, sepet dolu)', P.vazgec.pov === 'block' && !P.vazgec.sorar && P.vazgec.view === 'sepet' && P.vazgec.sepet === 1, P.vazgec);
T('P4 doğru PIN uygulamayı açar, sepet boşalır', P.dogru.pov === 'none' && !P.dogru.sorar && P.dogru.cur === 'portal' && P.dogru.sepet === 0, P.dogru);
T('P5 bağlantıdan açılan müşteri giriş ekranında da ✕ PIN sorar', P.baglanti.sorar && P.baglanti.pov === 'block' && P.baglanti.view === 'giris', P.baglanti);
T('P6 müşteri telefonunda PIN penceresi çıkmaz, ✕ müşteri sayfasında kalır', !P.musteri.sorar && P.musteri.pov === 'block', P.musteri);
T('P7 pencere müşterinin seçtiği dilde', /Enter the PIN/.test(P.dil) && /Open App/.test(P.dil) && /Cancel/.test(P.dil), P.dil);
T('P8 PIN yoksa ✕ eskisi gibi kapatır; PIN nereden konur yalnız yöneticiye yazılır', P.pinsiz.pov === 'none' && !P.pinsiz.sorar && /Uygulama Kilidi/.test(P.pinsiz.ipucu) && P.personel.pov === 'none' && P.personel.ipucu === '', { p: P.pinsiz, e: P.personel });
T('P9 5 yanlış denemeden sonra doğru PIN de 30 sn açmaz', P.cok.pov === 'block' && P.cok.sorar, P.cok);

// v250 — müşteri sayfasında ad yazarak başkasının hesabı görülemez; girişli müşteri kendi hesabını görür
const H = await page.evaluate(() => {
  const r = {}, g = (id) => document.getElementById(id), yazi = () => g('pov').innerText; closeM(); db.pin = null; portalSepet = [];
  const c = { id: 987001, ad: 'Gizli Firma', tip: 'musteri', bakiye: 98765, tel: '05329998877', sehir: 'Bursa', adres: 'Deneme Cad 5' }; db.cariler.push(c);
  db.satislar.push({ id: 987002, tarih: Date.now(), mid: c.id, mus: c.ad, tutar: 4567, odenen: 0, kalemler: [{ urun: 'Gizli Ürün', mik: 3, birim: 'seri', fiyat: 1 }] });
  const u = db.urunler.find(x => !x.pasif && renkObjs(x).some(k => +k.stok > 0));
  portalOnizle(); portalUrunAc(u.id); portalRenkMik(u.id, renkObjs(u).find(k => +k.stok > 0).ad, 1); portalView = 'sepet'; portalCiz();
  const ad = g('p-ad'); ad.value = c.ad; ad.dispatchEvent(new Event('input', { bubbles: true })); ad.dispatchEvent(new Event('change', { bubbles: true })); portalBilgiAc = true; portalCiz();
  r.sepet = yazi() + [...document.querySelectorAll('#pov input,#pov textarea')].map(e => e.value).join(' '); portalView = 'katalog'; portalCiz(); r.katalog = yazi();
  portalView = 'hesap'; portalCiz(); r.hesap = yazi(); r.kutu = document.querySelectorAll('#pov input').length;
  // sipariş yine doğru cariye bağlanır
  const n = db.bekleyenPortal.length; portalTel = '05550001122'; portalGonder(); const o = db.bekleyenPortal[db.bekleyenPortal.length - 1]; r.sip = [db.bekleyenPortal.length - n, o && o.mid];
  portalKapat(); r.temiz = [portalMusAd, portalTel, portalSehir, portalAdres].join('');
  portalOnizle(); portalView = 'hesap'; portalCiz(); [...document.querySelectorAll('#pov button')].find(b => /Giriş Yap/.test(b.innerText)).click(); r.giris = portalView;
  portalGirisId = c.id; portalView = 'hesap'; portalCiz(); r.kendi = yazi(); portalCikis(); return r;
});
const GIZLI = /98\.765|4\.567|Gizli Ürün|9998877|Bursa|Deneme Cad/;
T('H1 sepete / kataloğa ad yazınca o carinin borcu, siparişi, telefonu, adresi görünmez', !GIZLI.test(H.sepet) && !GIZLI.test(H.katalog) && /Gizli Firma/.test(H.sepet), { s: H.sepet, k: H.katalog.slice(0, 200) });
T('H2 "Hesabım" ad sormaz, giriş ister; düğme giriş ekranını açar', !GIZLI.test(H.hesap) && H.kutu === 0 && /kendi hesabınızla giriş/.test(H.hesap) && H.giris === 'giris', H);
T('H3 adla verilen sipariş yine doğru cariye bağlanır', H.sip[0] === 1 && H.sip[1] === 987001, H.sip);
T('H4 kapatınca yazılan ad / telefon / adres silinir (sıradaki müşteri görmez)', H.temiz === '', H.temiz);
T('H5 giriş yapan müşteri kendi borcunu ve siparişini görür', /98\.765/.test(H.kendi) && /Gizli Ürün/.test(H.kendi), H.kendi);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
