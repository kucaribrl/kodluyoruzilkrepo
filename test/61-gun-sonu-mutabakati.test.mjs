// Test 61 — v192 GÜN SONU MUTABAKATI (gerçek index.html + bellek sunucusu; js/bulut2/gunsonu.mjs). İki mağaza + depo; TL / USD kasa, banka, POS, çek, stok, cari.
// G1 kapanış görüntüsü · G2 gün içi gerçek işlemler (satış nakit + kart, TL ve USD tahsilat, çekle tahsilat, Bölge satışı) → mutabakat TUTARLI ve
//    toplamlar BAĞIMSIZ hesapla aynı · G3 işlem kaydı olmadan sunucuda değişen kasa (M1) — kaynak: dokunan işlemler; DÜZELTİLMEZ · G4 cihaz görünümü
//    sapması (M2) · G5 sunucu denetimi uyuşmazlığı işlemiyle (M3) · G6 çek tutarı değişti, çek kaydı kayboldu (M4) · G7 öteki mağaza etkilenmez ·
//    G8 mutabakat hiçbir veriyi değiştirmez (sunucu + cihaz aynı) · G9 ekran farkı ve kaynağını gösterir.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { bellekSunucu } from '../js/bulut2/bellek-sunucu.mjs';
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const bekle = (ms) => new Promise(r => setTimeout(r, ms));

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY = 'oztekstil_v2';
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]);
  if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  if (y === '/hazirla') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><title>hazırlık</title>'); }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const U = `http://localhost:${srv.address().port}`;
const br = await chromium.launch();
const SEED = await (async () => { const c = await br.newContext({ serviceWorkers: 'block' }); await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  const p = await c.newPage(); await p.goto(U + '/'); await p.waitForFunction(() => typeof seed === 'function'); const v = await p.evaluate(() => JSON.stringify(seed())); await c.close(); return JSON.parse(v); })();
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  d.lokasyonlar = [{ id: 'L-m1', ad: 'Merkez Mağaza', tip: 'magaza' }, { id: 'L-m2', ad: 'Bölge Mağaza', tip: 'magaza' }, { id: 'D-ana', ad: 'Ana Depo', tip: 'depo' }];
  d.urunler = [{ id: 9201, ad: 'Sentetik Tişört', kod: 'ST61', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 20, loklar: { 'L-m1': 20, 'L-m2': 15, 'D-ana': 50 },
    renkler: [{ ad: 'Beyaz', hex: '#ffffff', barkod: '8690000006101', rid: RID, stok: 20, loklar: { 'L-m1': 20, 'L-m2': 15, 'D-ana': 50 } }], _m: 1790000000000 }];
  d.cariler = [{ id: 9001, ad: 'Merkez Müşteri', tip: 'musteri', bakiye: 500, lokId: 'L-m1' }, { id: 9002, ad: 'Merkez Dolar Müşteri', tip: 'musteri', bakiye: 0, bakiyeUSD: 100, paraTercih: 'USD', lokId: 'L-m1' },
    { id: 9003, ad: 'Bölge Müşteri', tip: 'musteri', bakiye: 200, lokId: 'L-m2' }];
  d.hesaplar = [{ id: 9101, ad: 'Merkez Kasa TL', tur: 'nakit', lokId: 'L-m1', bakiye: 1000 }, { id: 9102, ad: 'Merkez Kasa USD', tur: 'nakit', pb: 'USD', lokId: 'L-m1', bakiye: 50 },
    { id: 9103, ad: 'Merkez Banka TL', tur: 'banka', lokId: 'L-m1', bakiye: 5000 }, { id: 9201, ad: 'Bölge Kasa TL', tur: 'nakit', lokId: 'L-m2', bakiye: 300 }];
  d.poslar = [{ id: 'P-m1', ad: 'Merkez POS', hesapId: 9103, komisyon: 2, valorGun: 1 }];
  d.cekler = [{ id: 7001, tur: 'cek', tip: 'alinan', lokId: 'L-m1', cariId: 9001, cari: 'Merkez Müşteri', tutar: 400, vade: Date.now() + 864e5 * 30, banka: 'Sentetik', cekNo: 'S-1', durum: 'portfoyde' },
    { id: 7002, tur: 'cek', tip: 'alinan', lokId: 'L-m1', cariId: 9001, cari: 'Merkez Müşteri', tutar: 250, vade: Date.now() + 864e5 * 45, banka: 'Sentetik', cekNo: 'S-2', durum: 'portfoyde' }];
  d.kurUSD = 40; d.kurEUR = 45; d.ornek = false; d._tomb = {}; d.kurTarih = Date.now(); d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 8000 }; return JSON.stringify(d); }
const RID = 'r_61616161-6161-4616-8616-616161616161';
const SAYFA_ADAPTOR = (kul) => { window.__b2TestKul = kul;
  window.__b2TestAdaptor = () => ({ tur: 'kopru',
    uygula: (op) => window.__b2Kopru('uygula', JSON.stringify(op)), varMi: (id) => window.__b2Kopru('varMi', id), bosMu: () => window.__b2Kopru('bosMu'),
    yazimlariBekle: () => window.__b2Kopru('yazimlariBekle'), islemleriOku: (o) => window.__b2Kopru('islemleriOku', JSON.stringify(o || {})), ozetOku: (o) => window.__b2Kopru('ozetOku', JSON.stringify(o || {})), denetimOku: () => window.__b2Kopru('denetimOku'), yenidenOku: (op) => window.__b2Kopru('yenidenOku', JSON.stringify(op)),
    dinle(alanlar, cb, hataCb, bCb) { window.__b2Gelen = cb; window.__b2Baglanti = bCb; window.__b2Kopru('dinle', JSON.stringify(alanlar)); return () => { window.__b2Gelen = null; }; } }); };
const S = bellekSunucu(); const SAYFA_HATA = [];
/* eskiCihaz: köprü, cihazın işlemindeki model alanını SİLER → sunucu, v190 öncesi uygulamanın (alanı hiç yazmayan) gönderdiği işlemi görür */
async function cihaz(ad, { db = null, eskiCihaz = false } = {}) {
  const c = await br.newContext({ serviceWorkers: 'block' }); const C = { ad, ctx: c, istemci: S.istemci(), eskiCihaz, gonderilen: [] };
  await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  await c.exposeBinding('__b2Kopru', async ({ page }, kom, arg) => { const ist = C.istemci;
    if (kom === 'uygula') { const o = JSON.parse(arg); if (C.eskiCihaz) delete o.model; const r = await ist.uygula(o); C.gonderilen.push({ id: o.id, model: o.model, r, op: o }); return r; }
    if (kom === 'dinle') { ist.dinle(JSON.parse(arg), (p) => { page.__sira = (page.__sira || Promise.resolve()).then(() => page.evaluate((p) => window.__b2Gelen && window.__b2Gelen(p), p).catch(() => {})); }, () => {}, (b) => { page.evaluate((b) => window.__b2Baglanti && window.__b2Baglanti(b), b).catch(() => {}); }); return null; }
    if (kom === 'varMi') return ist.varMi(arg); if (kom === 'bosMu') return ist.bosMu(); if (kom === 'yazimlariBekle') return ist.yazimlariBekle();
    if (kom === 'yenidenOku') { const o = JSON.parse(arg); if (C.eskiCihaz) delete o.model; return ist.yenidenOku(o); }
    if (kom === 'islemleriOku') return ist.islemleriOku(JSON.parse(arg || '{}')); if (kom === 'ozetOku') return ist.ozetOku(JSON.parse(arg || '{}')); if (kom === 'denetimOku') return ist.denetimOku(); });
  await c.addInitScript(SAYFA_ADAPTOR, 'uid-' + ad);
  const h = await c.newPage(); await h.goto(U + '/hazirla');
  await h.evaluate(([KEY, v, n]) => { localStorage.clear(); if (v) localStorage.setItem(KEY, v); localStorage.setItem('iq_cihaz_no', String(n)); localStorage.setItem('iq_bulutMimari', '2'); }, [KEY, db, ad === 'A' ? 11 : 22]); await h.close();
  const p = await c.newPage(); C.p = p; p.on('pageerror', e => SAYFA_HATA.push(ad + ': ' + e.message));
  await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof bulut2Baslat === 'function', null, { timeout: 20000 });
  C.r = await p.evaluate(async () => { bulutKul = { rol: 'admin' }; const ok = await bulut2Baslat(); return { ok, mod: _b2 && _b2.mod }; });
  return C; }
const durum = (C) => C.p.evaluate(() => { const d = _b2.m.durum(); return { b: d.bekleyen, r: d.reddedilen, h: d.hatali, kuyruk: d.kuyruk.map(x => ({ d: x.durum, h: x.hata })) }; });
async function sakin(...cs) { for (let i = 0; i < 100; i++) { await bekle(60); let hepsi = true; for (const C of cs) { const d = await durum(C); if (d.b) hepsi = false; } if (hepsi) { await bekle(200); return true; } } return false; }
const so = (k) => S.ozet.get(k) || 0;
const agKes = async (C) => { C.istemci.agKes(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(false)); };
const agAc = async (C) => { C.istemci.agAc(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(true)); };



const onayla = async (C) => { await bekle(150); for (let i = 0; i < 4; i++) { if (await C.p.locator('#cov.show').count()) { await C.p.click('#cYes'); await bekle(200); continue; }
  if (await C.p.locator('#kk-txt').count() && await C.p.locator('#kk-txt').isVisible()) { await C.p.fill('#kk-txt', 'SİL'); await C.p.evaluate(() => kritikOnayla()); await bekle(250); continue; } break; } await C.p.evaluate(() => { try { closeM(); } catch (e) {} }); };
const tah = (C, cid, o) => C.p.evaluate(([cid, o]) => { formOdeme(cid); const set = (id, v) => { const el = $(id); if (el && v !== undefined) { el.value = String(v); el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); } };
  set('o-tur', o.tur || 'Nakit'); set('o-hesap', o.hesap); set('o-borcpb', o.borcPB); set('o-t', o.tutar); kaydetOdeme(cid); }, [cid, o]);
const satis = (C, o) => C.p.evaluate(async (o) => { setAktifLok(o.lok); db.satisTaslak = null; formSatis(); musSec(o.mid); urunSec(9201); const u = urun(9201); renkObjs(u).forEach((r, i) => { const el = $('rq-' + i); if (el) el.value = String(o.adet); }); sepEkle();
  sOdemeler.splice(0, sOdemeler.length); for (const x of o.odemeler || []) { odemeEkle(); const i = sOdemeler.length - 1; odemeSet(i, 'tur', x.tur); odemeSet(i, 'pb', 'TL'); odemeSet(i, 'tutar', x.tutar); if (x.hesapId) odemeSet(i, 'hesapId', x.hesapId); if (x.posId) odemeSet(i, 'posId', x.posId); }
  kaydetSatis(); }, o);
const mutabakat = (C, lok) => C.p.evaluate(async (lok) => { const r = await gunSonuMutabakatHesapla(lok); return JSON.parse(JSON.stringify(r)); }, lok);
const durumSunucu = () => JSON.stringify([...S.ozet.entries()].sort()) + JSON.stringify([...S.kayit.keys()].sort());

const A = await cihaz('A', { db: veri() }); await sakin(A); await A.p.evaluate(() => setAktifLok('L-m1'));
// ---------- G1 kapanış görüntüsü ----------
const t0 = await A.p.evaluate(() => gunSonuKapanisAl(null, true)); await sakin(A); await bekle(50);
const kap = await A.p.evaluate(() => ['L-m1', 'L-m2', 'D-ana', ''].map(l => { const k = _gsSonKapanis(l); return k && { l, n: Object.keys(k.kapanis.ozet).length, cek: k.kapanis.cekler.length }; }));
T('G1 kapanış görüntüsü sunucudan alındı: her mağaza / depo / lokasyonsuz için ayrı (Merkez: 3 kasa + 3 cari + stok, 2 çek), gün sonu listesinde saklandı', !!t0 && kap.every(Boolean) && kap[0].cek === 2 && kap[0].n >= 6 && kap[1].cek === 0, kap);
// ---------- G2 gün içi gerçek işlemler ----------
await satis(A, { lok: 'L-m1', mid: 9001, adet: 3, odemeler: [{ tur: 'Nakit', tutar: 100, hesapId: 9101 }, { tur: 'Kredi Kartı', tutar: 150, posId: 'P-m1' }] }); await onayla(A); await sakin(A);
await tah(A, 9001, { hesap: 9101, borcPB: 'TL', tutar: 30 }); await onayla(A); await sakin(A);
await tah(A, 9002, { hesap: 9102, borcPB: 'USD', tutar: 7 }); await onayla(A); await sakin(A);
await tah(A, 9001, { tur: 'Çek', borcPB: 'TL', tutar: 20 }); await onayla(A); await sakin(A);
await satis(A, { lok: 'L-m2', mid: 9003, adet: 2, odemeler: [{ tur: 'Nakit', tutar: 200, hesapId: 9201 }] }); await onayla(A); await sakin(A); await A.p.evaluate(() => setAktifLok('L-m1'));
const r2 = await mutabakat(A, 'L-m1');
/* BAĞIMSIZ beklenen (iş girdilerinden; uygulama fonksiyonu kullanılmaz): Merkez kasa TL 1000 + 100 + 30 = 1130; USD 50 + 7 = 57; banka 5000 (kart henüz tahsil edilmedi);
   cari 9001: 500 + 300 − 100 − 150 − 30 − 20 = 500; 9002 USD 100 − 7 = 93; stok Merkez 20 − 3 = 17; portföy: 2 çek (650) + 1 çek 20 + 1 POS 150 */
const kasaTL = r2.toplam.kasa.TL, kasaUSD = r2.toplam.kasa.USD;
T('G2 gün içi 4 Merkez işleminden sonra Merkez mutabakatı TUTARLI (M1 – M4 bulgu yok)', r2.tamam && r2.acilisVar && r2.islemSayisi >= 4, r2.sorunlar);
T('G2 toplamlar BAĞIMSIZ hesapla aynı: kasa + banka TL 6 130, USD kasa 57; cari TL 500 + USD 93; Merkez stok 17; portföy 3 çek (670 TL) + 1 POS (150 TL)',
  kasaTL.gercek === 613000 && kasaUSD.gercek === 5700 && r2.toplam.cari.TL.gercek === 50000 && r2.toplam.cari.USD.gercek === 9300 && r2.toplam.stok['-'].gercek === 17000
  && r2.toplam.cek['cek TL'].adet === 3 && Math.abs(r2.toplam.cek['cek TL'].tutar - 670) < 0.01 && r2.toplam.cek['kk TL'].adet === 1 && Math.abs(r2.toplam.cek['kk TL'].tutar - 150) < 0.01,
  { kasa: r2.toplam.kasa, cari: r2.toplam.cari, stok: r2.toplam.stok, cek: r2.toplam.cek });
T('G2 kasa satırı açılış + işlemler = sunucu: Merkez Kasa TL 1 000 → +130 → 1 130, iki işlemle (satış, tahsilat)', (() => { const s = r2.satirlar.find(x => x.k === 'h|9101|bakiye'); return s && s.acilis === 100000 && s.islemTop === 13000 && s.gercek === 113000 && s.fark === 0 && s.kaynak.length === 2; })(), r2.satirlar.find(x => x.k === 'h|9101|bakiye'));
// ---------- G3 işlem kaydı olmadan sunucuda değişen kasa ----------
S.ozet.set('h|9101|bakiye', so('h|9101|bakiye') + 50000);
const sun0 = durumSunucu(), yer0 = await A.p.evaluate(() => JSON.stringify([db.hesaplar, db.cariler, db.cekler, db.urunler]));
const r3 = await mutabakat(A, 'L-m1'); const m1 = r3.sorunlar.find(x => x.tur === 'M1' && x.k === 'h|9101|bakiye');
T('G3 işlem kaydı OLMADAN sunucuda +500 TL değişen Merkez kasası bulundu (M1, fark 500, açılış + işlemler ≠ sunucu); o değere dokunan işlemler kaynak olarak listelendi', !!m1 && m1.fark === 50000 && m1.kaynak.length === 2, m1);
T('G8 mutabakat HİÇBİR şeyi düzeltmedi: sunucu ve cihaz verisi aynen', durumSunucu() === sun0 && await A.p.evaluate(() => JSON.stringify([db.hesaplar, db.cariler, db.cekler, db.urunler])) === yer0);
S.ozet.set('h|9101|bakiye', so('h|9101|bakiye') - 50000);   /* test sonrası geri (bu adım testin kendi enjeksiyonunu siler; uygulama bir şey yapmadı) */
// ---------- G4 cihaz görünümü sapması ----------
await A.p.evaluate(() => { const h = hesap(9102); h.bakiye = +(h.bakiye + 3).toFixed(2); });   /* kaydedilmemiş yerel sapma (eşitleme hatası benzetimi) */
const r4 = await mutabakat(A, 'L-m1'); const m2 = r4.sorunlar.find(x => x.tur === 'M2' && x.k === 'h|9102|bakiye');
T('G4 cihazın gördüğü USD kasa sunucudan 3 USD farklı → M2 (cihaz görünümü sapmış); sunucu tarafı (M1) temiz', !!m2 && m2.fark === 300 && !r4.sorunlar.some(x => x.tur === 'M1'), r4.sorunlar);
await A.p.evaluate(() => { const h = hesap(9102); h.bakiye = +(h.bakiye - 3).toFixed(2); });
// ---------- G5 sunucu denetimi uyuşmazlığı ----------
const opTah = [...S.islemler.values()].find(o => o.etki && o.etki['h|9101|bakiye'] === 3000);
S.denetimler.push({ id: opTah.id, sonuc: 'uyusmaz', bulgu: [{ kontrol: 'K1 kasa = kasa hareketleri', anahtar: 'h|9101|bakiye', not: 'kasa değişti, kasa hareketi yok (benzetim)' }] });
const r5 = await mutabakat(A, 'L-m1'); const m3 = r5.sorunlar.find(x => x.tur === 'M3');
T('G5 sunucu denetiminin uyuşmaz bulduğu işlem (30 TL tahsilat) Merkez kasasının satırında İŞLEMİYLE gösterildi (M3)', !!m3 && m3.k === 'h|9101|bakiye' && m3.kaynak.length === 1 && m3.kaynak[0].id === opTah.id && /kasa hareketi yok/.test(m3.mesaj), m3);
S.denetimler.pop();
// ---------- G6 çek portföyü ----------
await A.p.evaluate(() => { const c = db.cekler.find(x => x.id === 7001); c.tutar = 450; save(); }); await sakin(A);
await A.p.evaluate(() => { db.cekler = db.cekler.filter(x => x.id !== 7002); save(); }); await sakin(A);
const r6 = await mutabakat(A, 'L-m1'); const m4 = r6.sorunlar.filter(x => x.tur === 'M4');
T('G6 çek portföyü: 7001 tutarı 400 → 450 değişti; 7002 kaydı KAYBOLDU (çek silinmez kuralı) → ikisi de bulgu (M4); yeni giren çek / POS bilgi olarak listelendi',
  m4.length === 2 && m4.some(x => x.k === 'cek/7001' && /400 TL → 450 TL/.test(x.mesaj)) && m4.some(x => x.k === 'cek/7002' && /bulunamadı/.test(x.mesaj)) && r6.cek.giren.length === 2, { m4, giren: r6.cek.giren });
// ---------- G7 öteki mağaza ----------
const r7 = await mutabakat(A, 'L-m2');
T('G7 Bölge mağazası Merkez\'in farklarından ETKİLENMEDİ: tutarlı; kasa 300 + 200 = 500; cari 200 + 200 − 200 = 200; stok 15 − 2 = 13', r7.tamam && r7.toplam.kasa.TL.gercek === 50000 && r7.toplam.cari.TL.gercek === 20000 && r7.toplam.stok['-'].gercek === 13000, { s: r7.sorunlar, t: r7.toplam });
// ---------- G9 ekran ----------
const ekran = await A.p.evaluate(async () => { await gunSonuMutabakatAc('L-m1'); return document.getElementById('ov').innerText; });
T('G9 ekran: fark sayısı, "otomatik DÜZELTİLMEZ" notu, çek bulguları ve özet (kasa TL / USD, cari, stok, portföy) görünür', /fark \/ bulgu/.test(ekran) && /DÜZELTİLMEZ/.test(ekran) && /Çek \/ POS portföyü/.test(ekran) && /Kasa \/ banka TL/.test(ekran) && /USD/.test(ekran), ekran.slice(0, 600));
T('Z sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 6));
A.istemci.kapat(); await A.ctx.close().catch(() => {});
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
