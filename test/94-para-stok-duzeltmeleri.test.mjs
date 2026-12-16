// v235 — PARA ve STOK düzeltmeleri (sistem incelemesi "yakında" listesi). Gerçek index.html, tek cihaz, yerel kip (bulut yok), dış ağ kapalı.
// A ürün kartından alım borcu: seride alış PARÇA başı → borç = seri × seri adedi × alış; alımın para biriminde (USD çevrilmez), alım hareketi yazılır.
// B dövizli satış düzenlenince ödenen tutar kur değişiminden etkilenmez (satışın para birimindeki ödeme satışın kuruyla).
// C taksit planı yenilenince / kaldırılınca ödenmiş taksit kayıtları korunur (kaldırma onaylı); sonraki düzenlemede ödenen borç olarak geri gelmez.
// D ana ekran: bugünkü tahsilat iptal edileni saymaz, dövizli tahsilatı TL karşılığıyla sayar; toplam alacak dolar / euro borçlarını kurla ekler.
// E sayım: rafta duran siparişe ayrılmış mal ikinci kez sayılmaz (satılabilir = sayılan − ayrılmış); ayrılmış maldan eksik sayılırsa uyarı.
// F fasona defolu iade: stoktan düşülen miktar ürünün stok birimine çevrilir (adet iş emri → seri ürün), renk seçilir, stok eksiye düşmez.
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
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 500) : '')); } };

const ev = (fn, a) => page.evaluate(fn, a);
const evet = async () => { await page.waitForTimeout(150); await ev(() => document.getElementById('cYes').click()); await page.waitForTimeout(250); };
await ev(() => bosBaslat()); await evet();
await ev(() => {
  db.kurUSD = 40; db.kurEUR = 45;
  db.cariler.push({ id: 9301, ad: 'Sentetik Tedarikçi TL', tip: 'tedarikci', bakiye: 0 }, { id: 9302, ad: 'Sentetik Tedarikçi USD', tip: 'tedarikci', bakiye: 0, bakiyeUSD: 0, doviz: 'TL' });
  db.urunler.push({ id: 9311, ad: 'Sentetik Seri', kod: 'SR1', kat: 'Tişört', birim: 'seri', bedenler: [{ beden: 'S', adet: 2 }, { beden: 'M', adet: 3 }], seri: 5, pb: 'TL', alis: 50, satis: 120, kritik: 0, stok: 0, renkler: [{ ad: 'Siyah', stok: 0 }] },
    { id: 9312, ad: 'Sentetik Dolar', kod: 'DU1', kat: 'Tişört', birim: 'adet', bedenler: [], seri: 1, pb: 'USD', alis: 10, satis: 30, kritik: 0, stok: 0, renkler: [{ ad: 'Mavi', stok: 0 }] });
  lokMig(db); save(); stokProjYukle(); });

// ---------------- A: ürün kartından alım borcu ----------------
await ev(() => { formUrun(9311); setKaynak('alim'); $('u-ted').value = '9301'; fRenk[0].stok = (+fRenk[0].stok || 0) + 4; kaydetUrun(9311); }); await evet();
const a1 = await ev(() => { const c = cari(9301), h = db.hareketler.filter(x => x.cariId === 9301); return { b: c.bakiye, n: h.length, tip: h[0] && h[0].tip, ct: h[0] && h[0].cariTutar, stok: urun(9311).stok }; });
T('A1 5\'li seride 4 seri × 5 parça × 50 ₺ = 1.000 ₺ borç (eskiden 200 ₺) + alım hareketi', a1.b === 1000 && a1.n === 1 && a1.tip === 'alim' && a1.ct === 1000 && a1.stok === 4, a1);
await ev(() => { formUrun(9312); setKaynak('alim'); $('u-ted').value = '9302'; fRenk[0].stok = (+fRenk[0].stok || 0) + 3; kaydetUrun(9312); }); await evet();
const a2 = await ev(() => { const c = cari(9302), h = db.hareketler.filter(x => x.cariId === 9302); return { tl: c.bakiye, usd: c.bakiyeUSD, doviz: c.doviz, n: h.length, pb: h[0] && h[0].cariPB, ct: h[0] && h[0].cariTutar }; });
T('A2 dolarlı ürün: 3 × 10 USD = 30 USD borç USD bakiyesine (TL\'ye çevrilmedi), carinin para birimi zorla değiştirilmedi, hareket USD', a2.tl === 0 && a2.usd === 30 && a2.doviz === 'TL' && a2.n === 1 && a2.pb === 'USD' && a2.ct === 30, a2);

// ---------------- B: dövizli satış düzenleme ----------------
await ev(() => { db.cariler.push({ id: 9321, ad: 'Sentetik Dolar Müşteri', tip: 'musteri', bakiye: 0, bakiyeUSD: 0, lokId: aktifLok, paraTercih: 'USD' });
  db.hesaplar.push({ id: 9331, ad: 'Sentetik USD Kasa', tur: 'nakit', pb: 'USD', bakiye: 0, lokId: aktifLok });
  db.urunler.push({ id: 9341, ad: 'Sentetik Polo', kod: 'PL1', kat: 'Tişört', birim: 'adet', bedenler: [], seri: 1, pb: 'TL', alis: 100, satis: 400, kritik: 0, stok: 10, renkler: [{ ad: 'Siyah', stok: 10, loklar: { [aktifLok]: 10 } }] });
  db.kurUSD = 40; save(); stokProjYukle(); });
const sat = await ev(() => { db.satisTaslak = null; formSatis(); musSec(9321); if (sPB !== 'USD') setPB('USD'); urunSec(9341); const el = $('rq-0'); if (el) el.value = '1'; sepEkle();
  sOdemeler.splice(0, sOdemeler.length); odemeEkle(); odemeSet(0, 'tur', 'Nakit'); odemeSet(0, 'pb', 'USD'); odemeSet(0, 'tutar', 10); odemeSet(0, 'hesapId', 9331);
  window.__t = []; const _t = window.toast; window.toast = (m, ...a) => { __t.push(String(m)); return _t(m, ...a); };
  const once = new Set(db.satislar.map(s => s.id)); kaydetSatis(); window.toast = _t; const s = db.satislar.find(s => !once.has(s.id)); try { closeM(); } catch (e) {}
  return s ? { id: s.id, pb: s.pb, tutar: s.tutar, odenen: s.odenen, usd: cari(9321).bakiyeUSD, kasa: hesap(9331).bakiye } : { toast: __t, sepet: JSON.stringify(sepet).slice(0, 300), stok: urun(9341).stok }; });
T('B1 400 ₺ ürün kur 40\'ta USD satış = 10 $, 10 $ nakit ödendi → borç 0, USD kasa 10', !!sat && sat.pb === 'USD' && sat.tutar === 10 && sat.odenen === 10 && sat.usd === 0 && sat.kasa === 10, sat);
await ev(() => { db.kurUSD = 45; save(); });
await ev((id) => { formSatis(undefined, id); kaydetSatis(); }, sat.id);
for (let i = 0; i < 3; i++) { if (await ev(() => document.getElementById('cov').classList.contains('show'))) await evet(); }
const b2 = await ev((id) => { try { closeM(); } catch (e) {} const s = db.satislar.find(x => x.id === id); return { odenen: s.odenen, tutar: s.tutar, usd: cari(9321).bakiyeUSD, tl: cari(9321).bakiye, kasa: hesap(9331).bakiye }; }, sat.id);
T('B2 kur 45 olduktan sonra satış değiştirmeden düzenlenip kaydedildi: ödenen 10 $ kaldı (eskiden 11,25 $), müşteriye alacak yazılmadı, kasa 10 $', b2.odenen === 10 && b2.tutar === 10 && b2.usd === 0 && b2.tl === 0 && b2.kasa === 10, b2);

// ---------------- C: taksit planı ----------------
await ev(() => { db.cariler.push({ id: 9351, ad: 'Sentetik TL Müşteri', tip: 'musteri', bakiye: 0, lokId: aktifLok }); save(); });
const sid = await ev(() => { db.satisTaslak = null; formSatis(); musSec(9351); if (sPB !== 'TL') setPB('TL'); urunSec(9341); const el = $('rq-0'); if (el) el.value = '1'; sepEkle(); sOdemeler.splice(0, sOdemeler.length);
  const once = new Set(db.satislar.map(s => s.id)); kaydetSatis(); const s = db.satislar.find(s => !once.has(s.id)); try { closeM(); } catch (e) {} return s && s.id; });
for (let i = 0; i < 3; i++) { if (await ev(() => document.getElementById('cov').classList.contains('show'))) await evet(); }
await ev((sid) => { odemePlaniAc(sid); $('op-n').value = '4'; odemePlaniKaydet(sid); }, sid);
await ev((sid) => { const k = db.hesaplar.find(h => (h.pb || 'TL') === 'TL'); taksitOde(sid, 0); $('tk-hs').value = String(k.id); taksitOdeKaydet(sid, 0); try { closeM(); } catch (e) {} }, sid);
const c1 = await ev((sid) => { const s = db.satislar.find(x => x.id === sid); return { tutar: s.tutar, odenen: s.odenen, t: s.taksitler.map(t => [t.tutar, !!t.odendi]), b: cari(9351).bakiye }; }, sid);
T('C1 400 ₺ satış, 4 taksit, 1. taksit (100) tahsil → ödenen 100, borç 300', c1.tutar === 400 && c1.odenen === 100 && c1.t.length === 4 && c1.t[0][1] && c1.b === 300, c1);
await ev((sid) => { odemePlaniAc(sid); $('op-n').value = '2'; odemePlaniKaydet(sid); }, sid);
const c2 = await ev((sid) => { const s = db.satislar.find(x => x.id === sid); return { t: s.taksitler.map(t => [t.tutar, !!t.odendi]), odenen: s.odenen }; }, sid);
T('C2 plan 2 taksite yenilendi: ödenmiş taksit kaydı DURUYOR + kalan 300 iki taksitte (eskiden ödenmiş kayıt siliniyordu)', c2.t.length === 3 && c2.t[0][0] === 100 && c2.t[0][1] && c2.t[1][0] + c2.t[2][0] === 300 && !c2.t[1][1] && c2.odenen === 100, c2);
await ev((sid) => { formSatis(undefined, sid); kaydetSatis(); }, sid);
for (let i = 0; i < 3; i++) { if (await ev(() => document.getElementById('cov').classList.contains('show'))) await evet(); }
const c3 = await ev((sid) => { try { closeM(); } catch (e) {} const s = db.satislar.find(x => x.id === sid); return { odenen: s.odenen, b: cari(9351).bakiye }; }, sid);
T('C3 plan yenilendikten sonra satış düzenlenip kaydedildi: ödenen 100 kaldı, borç 300 (ödenmiş taksit borca geri dönmedi)', c3.odenen === 100 && c3.b === 300, c3);
await ev((sid) => { odemePlaniAc(sid); [...document.querySelectorAll('#ov button')].find(b => b.textContent.includes('Planı Kaldır')).click(); }, sid);
const c4a = await ev((sid) => ({ acik: document.getElementById('cov').classList.contains('show'), n: db.satislar.find(x => x.id === sid).taksitler.length }), sid);
await evet();
const c4 = await ev((sid) => { const s = db.satislar.find(x => x.id === sid); return { t: s.taksitler.map(t => [t.tutar, !!t.odendi]), odenen: s.odenen, b: cari(9351).bakiye }; }, sid);
T('C4 "Planı Kaldır" onay soruyor; onaylanınca yalnız ödenmemiş taksitler silindi, ödenmiş kayıt kaldı, borç aynı', c4a.acik && c4a.n === 3 && c4.t.length === 1 && c4.t[0][1] && c4.odenen === 100 && c4.b === 300, { c4a, c4 });

// ---------------- D: ana ekran rakamları ----------------
const odeme = (cid, o) => ev(([cid, o]) => { formOdeme(cid); const set = (id, v) => { const el = $(id); if (el && v !== undefined) { el.value = String(v); el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); } };
  set('o-tur', o.tur || 'Nakit'); try { odemeGuncelle(); } catch (e) {} set('o-hesap', o.hesap); set('o-borcpb', o.borcPB); try { odemeGuncelle(); } catch (e) {}
  set('o-t', o.tutar); if (o.kur !== undefined) set('o-kur', o.kur); try { odemeGuncelle(); } catch (e) {} kaydetOdeme(cid); try { closeM(); } catch (e) {} return (db.hareketler || []).slice(-1)[0].id; }, [cid, o]);
const kritik = async () => { await page.waitForTimeout(120); if (await ev(() => !!document.getElementById('kk-txt') && document.getElementById('kk-txt').offsetParent !== null)) { await page.fill('#kk-txt', 'SİL'); await ev(() => kritikOnayla()); await page.waitForTimeout(200); } else if (await ev(() => document.getElementById('cov').classList.contains('show'))) await evet(); };
const tah = () => ev(() => panoGunOzet().tahsilat);
const TLK = await ev(() => db.hesaplar.find(h => (h.pb || 'TL') === 'TL').id);
const t0 = await tah();
const hr1 = await odeme(9351, { tur: 'Nakit', hesap: TLK, borcPB: 'TL', tutar: 50 }); const t1 = await tah();
await ev((id) => hareketIptal(id), hr1); await kritik(); const t2 = await tah();
const d1 = await ev((id) => !!db.hareketler.find(h => h.id === id).iptal, hr1);
T('D1 bugünkü tahsilat: 50 ₺ tahsilat +50; iptal edilince sayılmaz (eskiden 50 kalıyordu)', Math.abs(t1 - t0 - 50) < 1e-6 && d1 && Math.abs(t2 - t0) < 1e-6, { t0, t1, t2, d1 });
await odeme(9321, { tur: 'Nakit', hesap: 9331, borcPB: 'USD', tutar: 5 }); const t3 = await tah();
T('D2 5 $ tahsilat (kur 45) bugünkü tahsilata 225 ₺ olarak eklendi (eskiden "5")', Math.abs(t3 - t2 - 225) < 1e-6, { t2, t3 });
const d3 = await ev(() => { const a0 = toplamAlacak(); cariBakEkle(cari(9351), 'USD', 20); const a1 = toplamAlacak(); cariBakEkle(cari(9351), 'USD', -20); return { a0, a1 }; });
T('D3 toplam alacak: müşterinin 20 $ borcu 900 ₺ (kur 45) olarak eklendi (eskiden hiç sayılmıyordu)', Math.abs(d3.a1 - d3.a0 - 900) < 1e-6, d3);

// ---------------- E: sayımda ayrılmış mal ----------------
await ev(() => { db.urunler.push({ id: 9361, ad: 'Sentetik Sayım', kod: 'SY1', kat: 'Tişört', birim: 'adet', bedenler: [], seri: 1, pb: 'TL', alis: 10, satis: 20, kritik: 0, stok: 7,
  renkler: [{ ad: 'Siyah', stok: 7, loklar: { [aktifLok]: 7 }, rezerve: { [aktifLok]: 3 } }] }); save(); stokProjYukle(); });
const say = (n) => ev((n) => { window.__t = []; const _t = window.toast; window.toast = (m, ...a) => { __t.push(String(m)); return _t(m, ...a); };
  formSayim(9361); const varsay = +$('sy-0').value; $('sy-0').value = String(n); kaydetSayim(9361); window.toast = _t; try { closeM(); } catch (e) {}
  const r = urun(9361).renkler[0]; return { varsay, stok: r.stok, rez: r.rezerve && r.rezerve[aktifLok], t: __t.join(' | ') }; }, n);
const e1 = await say(10);
T('E1 rafta 7 satılabilir + 3 ayrılmış: sayım ekranı 10 bekliyor; 10 sayılınca satılabilir 7 kaldı (eskiden 10 olup 3 hayalet mal doğuyordu), ayrılmış 3', e1.varsay === 10 && e1.stok === 7 && e1.rez === 3, e1);
const e2 = await say(9);
T('E2 9 sayıldı → satılabilir 6 (1 eksik satılabilir stoktan düştü), ayrılmış 3 aynı', e2.varsay === 10 && e2.stok === 6 && e2.rez === 3, e2);
const e3 = await say(2);
T('E3 2 sayıldı (ayrılmış 3\'ten az) → satılabilir 0, ayrılmış maldan eksik uyarısı', e3.stok === 0 && e3.rez === 3 && /ayrılmış maldan 1/.test(e3.t), e3);

// ---------------- F: fasona defolu iade ----------------
await ev(() => { const L = aktifLok;
  db.cariler.push({ id: 9371, ad: 'Sentetik Fasoncu', tip: 'fason', bakiye: 0 });
  db.urunler.push({ id: 9381, ad: 'Sentetik Seri Gömlek', kod: 'SG1', kat: 'Gömlek', birim: 'seri', bedenler: [{ beden: 'S', adet: 2 }, { beden: 'M', adet: 3 }], seri: 5, pb: 'TL', alis: 50, satis: 120, kritik: 0, stok: 10,
    renkler: [{ ad: 'Beyaz', stok: 4, loklar: { [L]: 4 } }, { ad: 'Siyah', stok: 6, loklar: { [L]: 6 } }] });
  db.isemirleri.push({ id: 9391, urunId: 9381, urun: 'Sentetik Seri Gömlek', kod: 'SG1', birim: 'adet', seriAdet: 1, hedef: 50, durum: 'tamam', stoklandi: true,
    stokGiris: { lok: L, satirlar: [{ ad: 'Beyaz', adet: 20 }, { ad: 'Siyah', adet: 30 }] }, renkDagilim: [{ ad: 'Beyaz', adet: 20 }, { ad: 'Siyah', adet: 30 }], malzeme: [],
    duraklar: [{ ad: 'Dikim', fasonId: 9371, fason: 'Sentetik Fasoncu', ucret: 10, gelen: 50, defolu: 0, durum: 'tamam', borcYazilan: 500 }] });
  cari(9371).bakiye = 500; save(); stokProjYukle(); });
const iade = (n, renk) => ev(([n, renk]) => { window.__t = []; const _t = window.toast; window.toast = (m, ...a) => { __t.push(String(m)); return _t(m, ...a); };
  durakDefoIade(9391, 0); const secim = !!$('fdi-renk'); $('fdi-adet').value = String(n); if ($('fdi-stok')) $('fdi-stok').checked = true; if (renk && $('fdi-renk')) $('fdi-renk').value = renk;
  durakDefoIadeKaydet(9391, 0); window.toast = _t; try { closeM(); } catch (e) {} const u = urun(9381), L = aktifLok;
  return { secim, beyaz: u.renkler[0].loklar[L], siyah: u.renkler[1].loklar[L], gelen: db.isemirleri.find(x => x.id === 9391).duraklar[0].gelen, t: __t.join(' | ') }; }, [n, renk]);
const f1 = await iade(10, 'Siyah');
T('F1 adetle açılmış iş emri, 5\'li seri ürün: 10 adet defolu iade (Siyah seçildi) → Siyah stoğu 6 → 4 seri (eskiden 10 SERİ düşüyordu, hep ilk renk Beyaz)', f1.secim && f1.siyah === 4 && f1.beyaz === 4 && f1.gelen === 40, f1);
const f2 = await iade(7, 'Beyaz');
T('F2 7 adet = 1,4 seri → reddedildi (tam seri katı), stok ve teslim aynı', f2.beyaz === 4 && f2.siyah === 4 && f2.gelen === 40 && /tam seri/.test(f2.t), f2);
const f3 = await iade(25, 'Beyaz');
T('F3 25 adet = 5 seri ama Beyaz\'da 4 seri var → stok eksiye düşürülmedi, reddedildi', f3.beyaz === 4 && f3.gelen === 40 && /eksiye/.test(f3.t), f3);
//@@DEVAM@@

T('Z sayfa hatası yok', errs.length === 0, errs);
await br.close(); srv.close();
console.log(`\n${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
