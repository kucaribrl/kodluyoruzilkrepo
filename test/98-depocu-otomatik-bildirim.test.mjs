// v245 — Depocu hareketinde WhatsApp AÇILMAZ; sipariş aşaması müşterinin portal belgesine (yönetici / ortak cihazından) kendiliğinden yazılır,
// müşterinin uygulamasında ve yöneticide bildirim çıkar. Sahte Firestore, dış ağ kapalı.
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
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto(`http://localhost:${srv.address().port}/`);
await page.waitForFunction(() => typeof db !== 'undefined' && document.getElementById('app') && window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 500) : '')); } };

await page.evaluate(() => {
  window.__toast = []; const o = window.toast; window.toast = (m, ...a) => { window.__toast.push(String(m)); return o(m, ...a); };
  window.__wa = 0; waAc = () => { window.__wa++; }; window.__yaz = []; window.__hata = false;
  _fb = { collection: (ad) => ({ doc: (id) => ({ set: (b) => { if (window.__hata) return Promise.reject({ code: 'unavailable' }); window.__yaz.push({ ad, id, b: JSON.parse(JSON.stringify(b)) }); return Promise.resolve(); } }),
    where: () => ({ get: () => Promise.resolve({ forEach: () => {} }) }) }) };
  bulutBaslat = () => true; bulutGirisli = () => true; portalSunucuAcik = () => false;
  db.cariler.push({ id: 9601, tip: 'musteri', ad: 'Bulutlu', tel: '05551112233', bakiye: 0, bulutUid: 'mus-1' }, { id: 9602, tip: 'musteri', ad: 'Hesapsız', tel: '05551112244', bakiye: 0 });
  window.__sat = (id, mid) => { const s = { id, tip: 'satis', mid, mus: 'M' + mid, pb: 'TL', tutar: 100, odenen: 0, kalemler: [{ urun: 'Gömlek', mik: 2, birim: 'adet', fiyat: 50 }], odemeler: [], tarih: Date.now(), depo: 'bekliyor',
    teslimDurum: 'ayrildi', depoCheck: { '0_x': true }, sipDurum: 'onaylandi', sipGecmis: [{ k: 'onaylandi', t: Date.now() }] }; db.satislar.push(s); return s; };
});
const bekle = (ms) => page.waitForTimeout(ms);

// 1) Depocu
await page.evaluate(() => { db.rol = 'depocu'; bulutKul = { uid: 'd1', rol: 'depocu', onay: true, ad: 'Depocu' }; __sat(9611, 9601); depoHazirla(9611); }); await bekle(1200);
await page.evaluate(() => satisDurum(9611)); await bekle(1200);
const d = await page.evaluate(() => { const s = db.satislar.find(x => x.id === 9611); return { wa: __wa, durum: s.sipDurum, depo: s.depo, by: s.depoHazir.rol, tes: s.teslimDurum, onay: document.getElementById('cov').classList.contains('show') }; });
T('D1 depocu hazırlayınca ve teslim edince WhatsApp açılmaz, fiş sorusu çıkmaz', d.wa === 0 && !d.onay, d);
T('D2 aşama yine ilerler (hazır → teslim), kim hazırladı kaydı durur', d.depo === 'hazir' && d.durum === 'teslim' && d.by === 'depocu' && d.tes === 'teslim', d);
await bekle(2500); T('D3 depocu cihazı müşteri belgesine yazmayı denemez (kurallar izin vermez)', await page.evaluate(() => __yaz.length === 0));

// 2) Yönetici cihazı: buluttan gelen değişiklik
await page.evaluate(() => { db.rol = 'patron'; bulutKul = { uid: 'y1', rol: 'admin', onay: true }; __toast = []; _hazirGorulen = null; localStorage.removeItem('iq_sipYansi');
  __sat(9612, 9601); __sat(9613, 9602); _b2Uygulandi(); });
const ilkToast = await page.evaluate(() => __toast.slice()); await bekle(3600);
const y1 = await page.evaluate(() => __yaz.slice());
T('Y1 müşteri belgesi kendiliğinden yazılır; satış kimliği + aşama var', y1.length === 1 && y1[0].ad === 'musteri_veri' && y1[0].id === 'mus-1' && y1[0].b.gecmis.some(g => g.id === 9611 && g.sipDurum === 'teslim'), y1);
T('Y2 açılışta eski hazırlananlar için bildirim yağmuru yok', !ilkToast.some(t => /hazırlandı/.test(t)), ilkToast);
await page.evaluate(() => { __yaz = []; _b2Uygulandi(); }); await bekle(3600);
T('Y3 aşama değişmediyse yeniden yazılmaz', await page.evaluate(() => __yaz.length === 0));
await page.evaluate(() => { __toast = []; __hata = true; const s = db.satislar.find(x => x.id === 9612); s.depo = 'hazir'; s.depoHazir = { t: Date.now(), rol: 'depocu' }; s.sipDurum = 'hazirlaniyor'; s.depoEksik = { '0_x': 1 }; _b2Uygulandi(); }); await bekle(3600);
const y4 = await page.evaluate(() => ({ t: __toast.slice(), g: JSON.parse(localStorage.getItem('iq_sipYansi')), wa: __wa }));
T('Y4 depocu hazırlayınca yöneticiye bildirim (eksik kalem sayısıyla), WhatsApp açılmaz', y4.t.some(t => /M9601 · sipariş hazırlandı · ⚠️ 1 eksik/.test(t)) && y4.wa === 0, y4);
T('Y5 yazılamayan aşama "gönderildi" sayılmaz', y4.g[9612] === undefined && y4.g[9611] === 'teslim', y4);
await page.evaluate(() => { __hata = false; _syHata = {}; _b2Uygulandi(); }); await bekle(3600);
const y6 = await page.evaluate(() => ({ y: __yaz.slice(-1)[0], g: JSON.parse(localStorage.getItem('iq_sipYansi')) }));
T('Y6 sonraki denemede yazılır (kayıtta aşama + eksik ürün: v247)', /^hazirlaniyor\|Gömlek/.test(y6.g[9612]) && y6.y.b.gecmis.find(g => g.id === 9612).sipDurum === 'hazirlaniyor', y6);
await page.evaluate(() => { __wa = 0; __sat(9614, 9601); sipAsamaSet(9614, 'hazirlaniyor'); }); await bekle(500);
T('Y7 v274 yöneticinin aşama değişikliğinde de WhatsApp açılmaz, aşama ilerler', await page.evaluate(() => __wa === 0 && db.satislar.find(x => x.id === 9614).sipDurum === 'hazirlaniyor'));

// 3) Müşteri uygulaması
const m = await page.evaluate(() => { bulutKul = { uid: 'mus-1', rol: 'musteri', onay: true, ad: 'Bulutlu' }; const g = (id, sipDurum, tarih) => ({ id, sipDurum, tarih: tarih || Date.now(), kalemler: [{ urun: 'Gömlek', mik: 2 }] });
  const dene = (...L) => { __toast = []; _musDurumBildir({ gecmis: L }); return __toast.slice(); };
  return { eskiBicim: dene({ tarih: 1, kalemler: [] }), ilk: dene(g(1, 'onaylandi')), ayni: dene(g(1, 'onaylandi')), hazir: dene(g(1, 'hazirlaniyor')), geri: dene(g(1, 'onaylandi')), tekrar: dene(g(1, 'hazirlaniyor')),
    yeni: dene(g(2, 'hazirlaniyor'), g(1, 'hazirlaniyor')), eski: dene(g(1, 'hazirlaniyor'), g(3, 'teslim', Date.now() - 30 * 86400000)), cok: dene(g(1, 'teslim'), g(2, 'x')), iki: dene(g(4, 'onaylandi'), g(5, 'onaylandi')) }; });
T('M1 ilk açılışta ve eski biçimli belgede sessiz', !m.eskiBicim.length && !m.ilk.length && !m.ayni.length, m);
T('M2 sipariş hazırlanınca müşteriye bildirim', m.hazir.length === 1 && /Siparişiniz hazırlandı/.test(m.hazir[0]), m);
T('M3 geriye giden ya da tekrar gelen aşama yeniden bildirilmez', !m.geri.length && !m.tekrar.length, m);
T('M4 uygulama kapalıyken açılıp hazırlanan yeni sipariş bildirilir; eski sipariş bildirilmez', m.yeni.length === 1 && !m.eski.length, m);
T('M5 birden çok sipariş tek bildirimde', m.iki.length === 1 && /2 siparişinizin durumu güncellendi/.test(m.iki[0]), m);
const h = await page.evaluate(() => { db.rol = 'patron'; bulutMusteriMod = true; portalView = 'hesap'; bulutMusVeri = { bakiye: 0, siparisler: [], gecmis: [{ id: 1, sipDurum: 'hazirlaniyor', tarih: Date.now(), tutar: 100, pb: 'TL', kalemler: [{ urun: 'Gömlek', mik: 2 }] }] };
  let hata = ''; try { portalAc && portalAc(); portalView = 'hesap'; portalCiz(); } catch (e) { hata = e.message; } return { hata, t: /📦\s*Hazırlandı/.test(document.body.innerText) }; });
T('M6 müşterinin "Hesabım" ekranında siparişin aşaması görünür', h.t, h);
T('Z sayfa hatası yok', errs.length === 0, errs);
console.log(`\n${ok} PASS, ${fail} FAIL`);
await br.close(); srv.close(); process.exit(fail ? 1 : 0);
