// v273 — RET / İPTAL SEBEBİ MÜŞTERİYE. Gerçek index.html, sahte bulut (siparisler belgeleri bellekte), dış ağ kapalı. A ret · B iptal · C müşteri telefonu · D sunucunun bildirim metni.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { retBildirimi } from '../js/bulut2/portal.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srv = http.createServer((req, res) => {
  if (req.url.includes('sw.js')) { res.writeHead(404); return res.end(); }
  const p = path.join(ROOT, req.url.split('?')[0] === '/' ? 'index.html' : req.url.split('?')[0]);
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': p.endsWith('.html') ? 'text/html' : /\.m?js$/.test(p) ? 'text/javascript' : 'application/octet-stream' }); res.end(d); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });
const page = await br.newPage(); await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto(`http://localhost:${srv.address().port}/`);
await page.waitForFunction(() => typeof db !== 'undefined' && window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 600) : '')); } };
const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
await ev(() => bosBaslat()); await wait(150); await ev(() => $('cYes').click()); await wait(250);
await ev(() => {
  window.__b = {}; window.__wa = [];
  bulutBaslat = () => true; _fb = { collection: k => ({ doc: id => ({ update: async v => { __b[k + '/' + id] = { ...(__b[k + '/' + id] || {}), ...v }; }, set: async () => {}, get: async () => ({ exists: false }) }) }) };
  waAc = (tel, ic, o) => __wa.push({ tel, ic, o }); db.rol = 'patron';
  db.cariler.push({ id: 9501, ad: 'Sentetik Müşteri', tel: '05550000001', tip: 'musteri', bakiye: 0, lokId: aktifLok });
  db.urunler.push({ id: 9521, ad: 'Sentetik Polo', kod: 'SP1', kat: 'Tişört', birim: 'adet', bedenler: [], seri: 1, pb: 'TL', alis: 100, satis: 250, kritik: 0, stok: 10, renkler: [{ ad: 'Siyah', stok: 10, loklar: { [aktifLok]: 10 } }] });
  const sip = (id, b) => ({ id, bulutId: b, mus: 'Sentetik Müşteri', mid: 9501, uid: '', tarih: Date.now(), tutar: 500, tel: '', kalemler: [{ uid: 9521, urun: 'Sentetik Polo', mik: 2, birim: 'adet', fiyat: 250, renkler: [{ ad: 'Siyah', mik: 2 }] }] });
  db.bekleyenPortal = [sip(801, 'b1'), sip(802, 'b2'), sip(803, 'b3')];
  db.stokBildirim = [{ id: 811, uid: 9521, mus: 'Sentetik Müşteri', tel: '05550000001', tarih: 1, bulutId: 'i1' }];
  lokMig(db); save(); stokProjYukle(); go('panel'); rPortal(); });
const cov = () => ev(() => $('cov').classList.contains('show')), son = () => ev(() => __wa[__wa.length - 1]);

// ---- A ret ----
await ev(() => portalRed(801)); await page.click('#cYes'); await wait(100);
T('A1 sebepsiz ret olmaz: sipariş bekler, buluta yazılmaz', await cov() && await ev(() => db.bekleyenPortal.length === 3 && !__b['siparisler/b1'] && /Ret sebebi/.test($('toast').textContent) && /müşteriye de bildirilir/.test($('cEk').textContent)));
await page.click('#cEk button:has-text("Stokta yok")'); await page.click('#cYes'); await wait(400);
{ const r = await ev(() => ({ b: __b['siparisler/b1'], n: db.bekleyenPortal.length, isl: db.islenenSiparis.includes('b1'), stok: urun(9521).renkler[0].stok })), w = await son();
  T('A2 ret: sebep buluttaki siparişe yazılır, listeden kalkar, stok değişmez', r.b.durum === 'red' && r.b.redNedeni === 'Stokta yok' && r.b.redTarih > 0 && r.n === 2 && r.isl && r.stok === 10, r);
  T('A3 WhatsApp mesajı müşterinin telefonuna, sebep ve ürünle hazırlanır', w && w.tel === '05550000001' && /reddedildi/.test(JSON.stringify(w.ic)) && /Stokta yok/.test(JSON.stringify(w.ic)) && /Sentetik Polo/.test(JSON.stringify(w.ic)), w); }
await ev(() => { portalRed(802); db.islenenSiparis.push('b2'); $('cEk').querySelector('input').value = 'x'; }); await page.click('#cYes'); await wait(350);
T('A4 pencere açıkken başka cihazda onaylanan sipariş reddedilmez', await ev(() => !__b['siparisler/b2'] && __wa.length === 1));
await ev(() => { rPortal(); portalIstekRed(9521); }); await page.fill('#cEk input', 'Artık yok'); await page.click('#cYes'); await wait(400);
{ const r = await ev(() => ({ b: __b['siparisler/i1'], n: db.stokBildirim.length })), w = await son();
  T('A5 ürün isteği sebeple reddedilir ve müşteriye mesaj hazırlanır', r.b.durum === 'red' && r.b.redNedeni === 'Artık yok' && r.n === 0 && /karşılanamıyor/.test(JSON.stringify(w.ic)), { r, w }); }

// ---- B iptal ----
const sid = await ev(() => { const s = { id: nid('s'), tip: 'satis', lokId: aktifLok, mid: 9501, mus: 'Sentetik Müşteri', tarih: Date.now(), kalemler: [{ uid: 9521, urun: 'Sentetik Polo', mik: 2, birim: 'adet', fiyat: 250, renkler: [{ ad: 'Siyah', mik: 2 }] }], araToplam: 500, iskonto: 0, tutar: 500, odenen: 0, kesik: 0, pb: 'TL', satisKur: 1, durum: 'tamam', teslimDurum: 'ayrildi', odemeler: [], kaynak: 'portal', bulutId: 'b9', sipDurum: 'onaylandi', sipGecmis: [{ k: 'onaylandi', t: Date.now() }] };
  db.satislar.push(s); applySatis(s); save(); silSatis(s.id); return s.id; });
const kritik = async (neden) => { await wait(150); if (neden) await page.fill('#mB [data-iptal-neden]', neden); await ev(() => { $('kk-txt').value = 'SİL'; return kritikOnayla(); }); await wait(500); };
await kritik('Kumaş gelmedi');
{ const r = await ev(id => ({ b: __b['siparisler/b9'], s: db.satislar.find(x => x.id === id).iptal, stok: urun(9521).renkler[0].stok, bak: cari(9501).bakiye }), sid), w = await son();
  T('B1 onaylanmış müşteri siparişi iptal edilince sebep müşteriye gider; stok / bakiye geri döner', r.b.durum === 'iptal' && r.b.redNedeni === 'Kumaş gelmedi' && r.s && r.stok === 10 && r.bak === 0 && /iptal edildi/.test(JSON.stringify(w.ic)) && /Kumaş gelmedi/.test(JSON.stringify(w.ic)), { r, w }); }
await ev(id => satisGeriAl(id), sid); await kritik();
T('B2 iptal geri alınınca müşteride yeniden onaylı, sebep silinir', await ev(() => __b['siparisler/b9'].durum === 'onaylandi' && __b['siparisler/b9'].redNedeni === ''));
const once = await ev(() => { delete db.satislar[db.satislar.length - 1].bulutId; save(); __b = {}; silSatis(db.satislar[db.satislar.length - 1].id); return [__wa.length, /müşteriye de/.test($('mB').textContent)]; }); await kritik('İç not');
T('B3 elle girilen satışın iptal sebebi müşteriye gitmez', !once[1] && await ev(n => __wa.length === n && !Object.keys(__b).some(k => k.startsWith('siparisler/')), once[0]));
await ev(() => { const o = _spYeni({ mid: 9501, mus: 'Sentetik Müşteri', lokId: aktifLok, pb: 'TL', satisKur: 1, bulutId: 'b10', satirlar: [{ uid: 9521, urun: 'Sentetik Polo', birim: 'adet', fiyat: 250, renk: 'Siyah', istenen: 3 }] }); o.satirlar[0].teslim = 1; save(); spIptal(o.id); });
await page.fill('#cEk input', 'Üretim durdu'); await page.click('#cYes'); await wait(400);
{ const w = await son(); T('B4 stok beklerken iptal edilen müşteri siparişi: sebep gider, yalnız teslim edilmeyen adet yazar', await ev(() => __b['siparisler/b10'].durum === 'iptal' && __b['siparisler/b10'].redNedeni === 'Üretim durdu') && /kalan kısmı/.test(JSON.stringify(w.ic)) && /2 adet/.test(JSON.stringify(w.ic)), w); }
const wn = await ev(() => { db.otoSipBildir = false; portalRed(803); return __wa.length; }); await page.fill('#cEk input', 'y'); await page.click('#cYes'); await wait(400);
T('B5 mesaj penceresi ayardan kapalıysa açılmaz, sebep yine müşterinin uygulamasına gider', await ev(n => __wa.length === n && __b['siparisler/b3'].redNedeni === 'y', wn));

// ---- C müşteri telefonu ----
const C = await ev(() => { const r = {}, L = [], t = Date.now(), B = _yeniIsBildir; _yeniIsBildir = (m, a, e) => L.push([m, a, e.data.musteri]);
  bulutMusteriMod = true; bulutKul = { uid: 'm1', rol: 'musteri', onay: true, ad: 'M', mail: '' }; bulutMusVeri = null; db.stokBildirim = [{ uid: 9521, mus: 'M', tarih: 1 }];
  const kal = [{ urun: 'Polo', mik: 2, birim: 'adet', fiyat: 1 }], d = (id, x) => ({ id, data: () => ({ olusturma: t, kalemler: kal, tutar: 5, ...x }) });
  const D = [d('a', { durum: 'red', redNedeni: 'Stokta <b id="kotu">yok</b>', redTarih: t }), d('b', { durum: 'iptal', redNedeni: 'Kumaş gelmedi', redTarih: t }), d('c', { durum: 'red' }), d('e', { durum: 'red', redNedeni: 'eski', redTarih: t - 8 * 86400000 }), d('i', { tip: 'istek', istekUid: 9521, istekUrun: 'Kemer', durum: 'red', redNedeni: 'Üretilmiyor', redTarih: t }), d('j', { tip: 'istek', istekUid: 5, istekUrun: 'Bekleyen istek', durum: 'yeni' })];
  _musSipAl(D); r.ilk = L.slice(); r.istek = db.stokBildirim.length; db.stokBildirim = [{ uid: 9521, mus: 'M', tarih: t + 1 }]; _musSipAl(D); r.tekrar = L.length; r.yeniIstek = db.stokBildirim.length;
  portalView = 'hesap'; $('pov').style.display = 'block'; portalCiz(); r.ekran = $('pov').innerText; portalBulutSipAc(bulutSiparislerim.findIndex(o => o.bid === 'b')); r.ayrinti = $('ov').innerText; closeM(); r.kotu = !!document.getElementById('kotu'); _yeniIsBildir = B; return r; });
T('C1 ret, iptal ve istek reddi müşteriye sebebiyle birer kez bildirilir; eski kayıtlar sessiz', C.ilk.length === 3 && C.tekrar === 3 && C.ilk.some(x => /reddedildi/.test(x[0]) && /Stokta/.test(x[1])) && C.ilk.some(x => /iptal edildi/.test(x[0]) && /Kumaş gelmedi/.test(x[1])) && C.ilk.some(x => /isteğiniz reddedildi/.test(x[0]) && /Üretilmiyor/.test(x[1])), C);
T('C2 "Hesabım" ve ayrıntıda durum + sebep yazar, HTML olarak çalışmaz; bekleyen istek listelenmez', /Reddedildi/.test(C.ekran) && /İptal edildi/.test(C.ekran) && C.ekran.includes('Kumaş gelmedi') && C.ekran.includes('Üretilmiyor') && !C.ekran.includes('Bekleyen istek') && /İptal edildi/.test(C.ayrinti) && C.ayrinti.includes('Kumaş gelmedi') && !C.kotu, C);
T('C3 reddedilen ürün yeniden istenebilir, yeni istek eski ret yüzünden silinmez', C.istek === 0 && C.yeniIstek === 1, C);
const O = await ev(() => { let n = 0; const B = _yeniIsBildir, A = musBildirimAcik, F = document.hasFocus; _yeniIsBildir = () => n++; musBildirimAcik = () => true; const g = id => _musSipAl([{ id, data: () => ({ durum: 'red', redNedeni: 'x', redTarih: Date.now(), kalemler: [] }) }]);
  document.hasFocus = () => true; g('o1'); const r = [n, $('toast').textContent]; document.hasFocus = () => false; g('o2'); r.push(n); _yeniIsBildir = B; musBildirimAcik = A; document.hasFocus = F; return r; });
T('C4 telefon bildirimi açık ve uygulama ekrandayken yalnız ekran yazısı çıkar (sunucununkiyle iki kez olmaz)', O[0] === 0 && /reddedildi/.test(O[1]) && O[2] === 1, O);
{ const z = Date.now(), y = { uid: 'm1', durum: 'yeni', tutar: 4321, tel: '0555', kalemler: [{ urun: 'Polo', mik: 2 }] }, red = { ...y, durum: 'red', redNedeni: 'Stokta yok', redTarih: z }, a = retBildirimi(y, red, z), b = retBildirimi({ ...y, durum: 'onaylandi' }, { ...red, durum: 'iptal' }, z), c = retBildirimi(y, { ...red, tip: 'istek', istekUrun: 'Kemer', kalemler: [] }, z);
  T('D1 sunucu metni: ret / iptal / istek ayrı, sebep ve ürün var, tutar / telefon yok', /Siparişiniz reddedildi/.test(a.baslik) && a.govde === 'Sebep: Stokta yok\nPolo ×2' && /iptal edildi/.test(b.baslik) && /isteğiniz/.test(c.baslik) && /Kemer/.test(c.govde) && !/4321|0555/.test(JSON.stringify([a, b, c])), [a, b, c]);
  T('D2 aynı ret yeniden, eski ret, onay ve damgasız eski kayıt bildirilmez; yeniden iptal bildirilir', [[red, { ...red, x: 1 }, z], [y, red, z + 25 * 3600000], [y, { ...y, durum: 'onaylandi' }, z], [y, { ...y, durum: 'red' }, z]].every(q => retBildirimi(...q) === null) && !!retBildirimi({ ...red, durum: 'onaylandi', redNedeni: '' }, { ...red, durum: 'iptal', redTarih: z + 1 }, z + 1)); }
if (process.env.GORSEL) { await page.setViewportSize({ width: 400, height: 1100 }); await page.screenshot({ path: process.env.GORSEL }); }
T('sayfa hatası yok', !errs.length, errs);
console.log(`${ok} PASS, ${fail} FAIL`); await br.close(); srv.close(); process.exit(fail ? 1 : 0);
