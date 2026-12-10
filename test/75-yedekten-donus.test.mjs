// v213 — Yedekten dönüş güvenliği (Ayarlar → Yedekten Yükle / Otomatik Yedekler):
//  A) Bulut açıkken (Bulut 2) dönüş KAPALI: yedekten sonraki satış / tahsilat / stok buluttan ve bütün cihazlardan geri alınmasın
//  B) yalnız yönetici (otomatik yedekten dönüşte de)
//  C) kritik onay (PIN / "SİL"); vazgeçilirse hiçbir şey değişmez; onaydan önce mevcut veri otomatik yedeklenir
//  D) yedekte eksik listeler / ayarlar tamamlanır (eski / kısmi yedek uygulamayı bozmaz); örnek veri dosyası ve bozuk dosya reddedilir
// Sentetik veri; Firebase yok. Sunucu rastgele portta, sw.js → 404.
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
const ev = (fn, a) => page.evaluate(fn, a);
const wait = ms => page.waitForTimeout(ms);
await ev(() => { window.__toasts = []; const t = window.toast; window.toast = function (m) { window.__toasts.push(String(m)); try { return t.apply(this, arguments); } catch (e) {} }; });
const sonToast = () => ev(() => window.__toasts[window.__toasts.length - 1] || '');

// gerçek (örnek olmayan) başlangıç verisi + bir otomatik yedek
await ev(() => {
  db.ornek = false; db.rol = 'patron'; db.personelMod = false; db.pin = '';
  db.urunler = [{ id: 1, ad: 'Şimdiki Ürün', kod: 'S1', birim: 'adet', stok: 5, renkler: [], loklar: { [ANA_LOK]: 5 } }];
  db.cariler = [{ id: 11, ad: 'Şimdiki Cari', tip: 'musteri', bakiye: 100 }];
  db.satislar = [{ id: 21, tip: 'satis', mus: 'Şimdiki Cari', mid: 11, pb: 'TL', tutar: 100, kalemler: [], odemeler: [], tarih: Date.now() }];
  localStorage.setItem('iq_yedekler', '[]'); save(); autoYedek('test öncesi');
});
const durum = () => ev(() => ({ u: db.urunler.map(u => u.ad).join(), s: db.satislar.length, c: db.cariler.length, ls: JSON.parse(localStorage.getItem(KEY)).urunler.map(u => u.ad).join() }));
const once = await durum();
const dosya = (icerik, ad = 'yedek.json') => ev(async ([icerik, ad]) => { window.__toasts = []; const inp = { files: [new File([icerik], ad, { type: 'application/json' })], value: 'x' }; yedekYukle(inp); await new Promise(r => setTimeout(r, 300)); }, [icerik, ad]);
const KISMI = JSON.stringify({ urunler: [{ id: 2, ad: 'Yedekteki Ürün', kod: 'Y1', birim: 'adet', stok: 3, renkler: [] }], cariler: [{ id: 12, ad: 'Yedekteki Cari', tip: 'musteri', bakiye: 50 }], _t: 1700000000000 });

// ---- A) bulut açıkken kapalı ----
await ev(() => localStorage.setItem('iq_bulutMimari', '2'));
await dosya(KISMI);
const a1 = await ev(() => ({ baslik: document.getElementById('mT').textContent, kritik: !!document.getElementById('kk-txt') || !!document.getElementById('kk-pin') }));
await ev(() => closeM());
await ev(() => { otoYedekGeri(0); }); const a2 = await ev(() => document.getElementById('mT').textContent); await ev(() => closeM());
const a3 = await ev(() => { otoYedekListe(); const h = document.getElementById('mB').innerHTML; closeM(); go('ayarlar'); const ay = document.getElementById('app').innerText; return { buton: /otoYedekGeri/.test(h), not: /Bulut açıkken geri yükleme kapalı/.test(h), ayar: /bulut açıkken kapalı/.test(ay) }; });
await ev(() => { localStorage.removeItem('iq_bulutMimari'); go('panel'); });
T('A1 bulut açıkken dosyadan dönüş açılmaz (açıklama penceresi, onay sorulmaz), veri aynı', /Bulut açıkken yedekten dönülemez/.test(a1.baslik) && !a1.kritik && JSON.stringify(await durum()) === JSON.stringify(once), a1);
T('A2 bulut açıkken otomatik yedekten dönüş de kapalı', /Bulut açıkken yedekten dönülemez/.test(a2) && JSON.stringify(await durum()) === JSON.stringify(once), a2);
T('A3 bulut açıkken otomatik yedek listesinde "Geri yükle" düğmesi yok, açıklama var; Ayarlar satırı "kapalı" der', !a3.buton && a3.not && a3.ayar, a3);

// ---- B) yalnız yönetici ----
await ev(() => { db.rol = 'magaza'; db.personelMod = true; });
await dosya(KISMI); const b1 = await sonToast();
await ev(() => { window.__toasts = []; otoYedekGeri(0); }); const b2 = await sonToast();
await ev(() => { db.rol = 'patron'; db.personelMod = false; });
T('B1 yönetici olmayan dosyadan dönemez', /Yetkiniz yok/.test(b1) && JSON.stringify(await durum()) === JSON.stringify(once), b1);
T('B2 yönetici olmayan otomatik yedekten de dönemez', /Yetkiniz yok/.test(b2) && JSON.stringify(await durum()) === JSON.stringify(once), b2);

// ---- D) reddedilen dosyalar ----
await dosya('{bozuk'); const d1 = await sonToast();
await dosya(JSON.stringify({ ornek: true, urunler: [] })); const d2 = await sonToast();
T('D1 bozuk dosya ve örnek veri yedeği reddedilir, veri aynı', /Geçersiz yedek/.test(d1) && /örnek/.test(d2) && JSON.stringify(await durum()) === JSON.stringify(once), { d1, d2 });

// ---- C) kritik onay; vazgeç ----
await dosya(KISMI);
const c1 = await ev(() => ({ kritik: !!document.getElementById('kk-txt'), metin: document.getElementById('mB').innerText }));
await ev(() => kritikVazgec());
T('C1 yönetici için kritik onay ("SİL") istenir; özet ve önce-yedek uyarısı görünür', c1.kritik && /1 ürün/.test(c1.metin) && /önce otomatik yedeklenir/.test(c1.metin), c1.metin.slice(0, 300));
T('C2 vazgeçilince hiçbir şey değişmez', JSON.stringify(await durum()) === JSON.stringify(once));

// ---- C + D) onaylı dönüş: önce yedek, eksik alanlar tamamlanır ----
await dosya(KISMI);
const c3 = await ev(() => { $('kk-txt').value = 'SİL'; kritikOnayla(); const y = JSON.parse(localStorage.getItem('iq_yedekler') || '[]');
  const onceYedek = y.find(b => /Yedekten dönüş öncesi/.test(b.etiket || ''));
  const kayip = ['satislar', 'hesaplar', 'hareketler', 'cekler', 'isemirleri', 'hammadde', 'transferler', 'lokasyonlar'].filter(L => !Array.isArray(db[L]));
  return { u: db.urunler.map(u => u.ad).join(), c: db.cariler.map(c => c.ad).join(), s: db.satislar.length, kayip, kur: typeof db.kurUSD, ornek: !!db.ornek,
    onceYedek: onceYedek ? JSON.parse(onceYedek.veri).urunler.map(u => u.ad).join() : null, tost: window.__toasts.slice(-1)[0] }; });
T('C3 onaylanınca yedekteki veri yüklenir', c3.u === 'Yedekteki Ürün' && c3.c === 'Yedekteki Cari' && /Yedek geri yüklendi/.test(c3.tost), c3);
T('C4 dönüşten önce mevcut veri otomatik yedeklendi ("Yedekten dönüş öncesi" → Şimdiki Ürün)', c3.onceYedek === 'Şimdiki Ürün', c3);
T('D2 kısmi yedekte eksik listeler boş liste, ayarlar varsayılan olarak tamamlandı (uygulama bozulmaz)', c3.kayip.length === 0 && c3.s === 0 && c3.kur === 'number' && !c3.ornek, c3);
const ekran = await ev(() => { const h = []; for (const v of ['panel', 'satis', 'stok', 'cari', 'kasa', 'cek', 'uretim', 'rapor', 'ayarlar']) { try { go(v); } catch (e) { h.push(v + ': ' + e.message); } } go('panel'); return h; });
T('D3 kısmi yedekten sonra bütün ekranlar hatasız açılır', ekran.length === 0, ekran);

// ---- otomatik yedekten dönüş (fotoğrafsız uyarısı) ve geri alma ----
const e1 = await ev(() => { const y = JSON.parse(localStorage.getItem('iq_yedekler') || '[]'); const i = y.findIndex(b => /Yedekten dönüş öncesi/.test(b.etiket || '')); otoYedekGeri(i);
  const metin = document.getElementById('mB').innerText; $('kk-txt').value = 'SİL'; kritikOnayla(); return { metin, u: db.urunler.map(u => u.ad).join(), s: db.satislar.length }; });
T('E1 otomatik yedekten dönüş fotoğrafsız uyarısı verir ve önceki veriye geri döndürür', /fotoğrafsızdır/.test(e1.metin) && e1.u === 'Şimdiki Ürün' && e1.s === 1, e1);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
