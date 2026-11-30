// Test 58 — v191 MUHASEBE MODELİ ZORUNLULUĞU (eski cihaz engeli) + v191 sunucu hareket türleri (kapora / kapora iadesi / para birimi mahsubu).
// ORTAM: Node içi BELLEK SUNUCUSU (functions/islemUygula + firestore.v2.rules modelZorunlu karşılığı; gerçek Firebase / emülatör DEĞİL — kuralların
//   kendisi için: test/emulator/40l D10) ve gerçek index.html (Playwright köprüsü, window.__b2TestAdaptor).
// S  sunucu: işletmede muhasebeModeli 2 zorunluyken modelsiz / model 1 / metin model işlem → RED "modelEski", sunucuda HİÇBİR şey değişmez,
//    işlem kaydı oluşmaz; aynı içerik model 2 ile → KABUL; bayrak kapalıyken (geçiş öncesi) modelsiz işlem kabul (uyumluluk); islemlereBol model 2 yazar
// H  K14 / K2: kapora tahsilatı (sipariş para biriminde, kurla), kapora iadesi, para birimi mahsubu doğru etkiyle KABUL; yanlış para birimi anahtarı → RED
// U  uygulama: eski cihazın (model alanı olmayan) tahsilatı reddedilir → cihazda geri alınır, içeriği iq_b2_eskiModel'de saklanır, kullanıcıya
//    açıklanır (uyarı + durum ekranı), kuyrukta "reddedildi" kalır (silinmez, kendiliğinden yeniden gönderilmez); çevrimdışı bekleyen eski işlemler
//    bayrak açıldıktan sonra bağlanınca da aynı şekilde korunur; güncel cihazın aynı işlemi kabul edilir.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { bellekSunucu } from '../js/bulut2/bellek-sunucu.mjs';
import { kararliJSON, kayitTemizle, ozetle, islemlereBol, MUHASEBE_MODELI, modelYeterli, surumYeterli } from '../js/bulut2/cekirdek.mjs';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const bekle = (ms) => new Promise(r => setTimeout(r, ms));

// ================= S — sunucu =================
let zorunlu = true, enAz = 0, engel = [];
let S = bellekSunucu({ sunucuDenetim: true, modelZorunlu: () => zorunlu, enAzSurum: () => enAz, engelliSurumler: () => engel }); let sira = 0;
const prevH = (L, id) => { const v = S.kayit.get(L + '\u0000' + String(id)); return v && v.j ? ozetle(v.j) : null; };
const kay = (L, r) => ({ L, id: String(r.id), j: kararliJSON(kayitTemizle(L, r)), o: prevH(L, r.id) });
const op = (tur, etki, kayitlar, ek = {}) => ({ id: 'op' + (++sira), grup: 'g' + sira, parca: 1, parcaSayisi: 1, surum: 1, model: 2, kul: 'uid-A', cihaz: 'A', tarih: 1790000000000 + sira, aciklama: tur + ' ' + sira, lokId: null,
  etki: Object.fromEntries(Object.entries(etki).filter(([, v]) => v)), anahtarlar: Object.keys(etki).filter(k => etki[k]), kayitlar, skalerler: [], tur, kesik: 0, cariAnahtar: null, kasaAnahtar: null, ...ek });
const anlik = () => JSON.stringify([[...S.ozet.entries()].sort(), [...S.kayit.keys()].sort(), [...S.islemler.keys()].sort()]);
const oz = (k) => S.ozet.get(k) || 0;
const ist = S.istemci();
await ist.uygula(op('genel', { 'c|9001|bakiye': 100000, 'c|9001|bakiyeUSD': 50000, 'h|9101|bakiye': 0, 'h|9102|bakiye': 0 }, [kay('cariler', { id: 9001, ad: 'Sentetik Müşteri', tip: 'musteri' }),
  kay('hesaplar', { id: 9101, ad: 'Kasa TL', tur: 'nakit', lokId: 'L-ana' }), kay('hesaplar', { id: 9102, ad: 'Kasa USD', tur: 'nakit', pb: 'USD', lokId: 'L-ana' })], { aciklama: 'ilk yükleme' }));
const tahH = (id, ek = {}) => ({ id, sema: 2, tip: 'tahsilat', cariId: 9001, tutar: 100, pb: 'TL', cariPB: 'TL', cariTutar: 100, kur: 1, kesik: 0, hesapId: 9101, yon: 'in', tarih: 1, ...ek });
const tahOp = (h, etki, ek = {}) => op('tahsilat', etki, [kay('hareketler', h)], { cariAnahtar: 'c|9001|' + (h.cariPB === 'USD' ? 'bakiyeUSD' : 'bakiye'), kasaAnahtar: 'h|' + h.hesapId + '|bakiye', ...ek });
const eski = (o) => { const x = JSON.parse(JSON.stringify(o)); delete x.model; return x; };
{ const once = anlik(); const o = eski(tahOp(tahH(7001), { 'c|9001|bakiye': -10000, 'h|9101|bakiye': 10000 })); const r = await S.istemci().uygula(o);
  T('S1 muhasebeModeli 2 zorunlu: model alanı OLMAYAN (v190 öncesi cihaz) tahsilat → RED "modelEski"; özet, kayıt ve işlem listesi DEĞİŞMEDİ', r.sonuc === 'red' && r.kod === 'modelEski' && anlik() === once, r);
  const r2 = await S.istemci().uygula(o);
  T('S2 aynı eski işlem tekrar gönderilir → yine RED (sessizce dönüştürülüp uygulanmadı, "zaten" de değil)', r2.sonuc === 'red' && r2.kod === 'modelEski' && anlik() === once, r2);
  for (const [ad, m] of [['model 1', 1], ['metin "2"', '2'], ['ondalık 2.5', 2.5]]) { const x = { ...o, id: o.id + '-' + ad.replace(/\W/g, ''), model: m }; const rr = await S.istemci().uygula(x);
    T(`S3 ${ad} → RED modelEski, iz yok`, rr.sonuc === 'red' && rr.kod === 'modelEski' && anlik() === once, rr); }
  const r3 = await S.istemci().uygula({ ...o, model: 2 });
  T('S4 aynı içerik model 2 ile (güncel cihaz) → KABUL: cari −100, kasa +100; işlem kaydında model 2', r3.sonuc === 'tamam' && oz('c|9001|bakiye') === 90000 && oz('h|9101|bakiye') === 10000 && S.islemler.get(o.id).model === 2, { r3, s: S.islemler.get(o.id) });
  zorunlu = false; const r4 = await S.istemci().uygula(eski(tahOp(tahH(7002), { 'c|9001|bakiye': -10000, 'h|9101|bakiye': 10000 })));
  T('S5 bayrak KAPALI (geçiş öncesi, eski cihazlar hâlâ çalışıyor): modelsiz işlem kabul — mevcut işletme bozulmaz', r4.sonuc === 'tamam' && oz('c|9001|bakiye') === 80000, r4); zorunlu = true;
  const b = islemlereBol({ kayitlar: [], skalerler: [], etki: { 'c|1|bakiye': 1 } }, { id: 'x1', kul: 'u', cihaz: 'c' });
  T('S6 uygulamanın işlem üreticisi (islemlereBol) her parçaya model 2 yazar; modelYeterli: 2 ✓, 1 / yok / "2" ✗', MUHASEBE_MODELI === 2 && b.length >= 1 && b.every(x => x.model === 2) && modelYeterli({ model: 2 }) && !modelYeterli({ model: 1 }) && !modelYeterli({}) && !modelYeterli({ model: '2' }), b.map(x => x.model)); }

// ================= V — v192 EN DÜŞÜK UYGULAMA SÜRÜMÜ (enAzSurum; güvenli geri dönüş muhasebeModeli düşürülerek değil bununla) =================
{ enAz = 192; const once = anlik();
  const o191 = { ...tahOp(tahH(7201), { 'c|9001|bakiye': -10000, 'h|9101|bakiye': 10000 }), uyg: 191 }, oYok = tahOp(tahH(7202), { 'c|9001|bakiye': -10000, 'h|9101|bakiye': 10000 });
  const r1 = await S.istemci().uygula(o191), r2 = await S.istemci().uygula(oYok);
  T('V1 enAzSurum 192: model 2 ama uygulama sürümü 191 olan ve sürüm numarası OLMAYAN işlem → RED "surumEski"; sunucuda hiçbir şey değişmedi', r1.kod === 'surumEski' && r2.kod === 'surumEski' && anlik() === once, { r1, r2 });
  const r3 = await S.istemci().uygula({ ...tahOp(tahH(7203), { 'c|9001|bakiye': -10000, 'h|9101|bakiye': 10000 }), uyg: 192 });
  T('V2 aynı işlem sürüm 192 ile → KABUL', r3.sonuc === 'tamam', r3);
  zorunlu = false; const once4 = anlik(); const r4 = await S.istemci().uygula(eski(tahOp(tahH(7204), { 'c|9001|bakiye': -10000, 'h|9101|bakiye': 10000 })));
  T('V3 GÜVENSİZ GERİ DÖNÜŞ KANITI: muhasebeModeli 0\'a indirilse bile enAzSurum açıkken v190 öncesi (modelsiz, numarasız) işlem yine RED — eski cihaz yanlış kayıt yazamaz', r4.kod === 'surumEski' && anlik() === once4, r4);
  enAz = 0; zorunlu = true;
  engel = [193]; const o5 = anlik(); const r5 = await S.istemci().uygula({ ...tahOp(tahH(7205), { 'c|9001|bakiye': -10000, 'h|9101|bakiye': 10000 }), uyg: 193 });
  T('V5 GÜVENLİ GERİ DÖNÜŞ: hatalı çıkan sürüm 193 "engelli" listesine alındı → o sürümde kalmış cihazın işlemi RED (uygulama 192\'ye geri alınmış olsa da 193 önbellekte kalan cihaz yazamaz)', r5.kod === 'surumEski' && anlik() === o5, r5);
  const r6 = await S.istemci().uygula({ ...tahOp(tahH(7206), { 'c|9001|bakiye': -10000, 'h|9101|bakiye': 10000 }), uyg: 192 });
  T('V6 aynı anda önceki güvenli sürüm 192 KABUL; muhasebeModeli 2 değişmedi', r6.sonuc === 'tamam' && zorunlu === true, r6); engel = [];
  const b = islemlereBol({ kayitlar: [], skalerler: [], etki: { 'c|1|bakiye': 1 } }, { id: 'x2', kul: 'u', cihaz: 'c', uyg: 192 });
  T('V4 işlem üreticisi uygulama sürümünü yazar (uyg 192); surumYeterli: enAz yoksa her işlem, varsa yalnız ≥', b.every(x => x.uyg === 192) && surumYeterli({}, 0) && surumYeterli({ uyg: 192 }, 192) && !surumYeterli({ uyg: 191 }, 192) && !surumYeterli({}, 192) && !surumYeterli({ uyg: 193 }, 0, [193]) && surumYeterli({ uyg: 192 }, 0, [193]), b.map(x => x.uyg)); }

// ================= H — v191 hareket türleri (K14 / K2) =================
{ /* kapora: 100 USD sipariş, müşteri 4 000 TL öder, 1 USD = 40 TL → USD alacak 100 (bakiyeUSD −100), TL kasa +4 000 */
  const h = tahH(7101, { tur: 'Kapora', siparisId: 'SP-1', tutar: 4000, pb: 'TL', cariPB: 'USD', cariTutar: 100, kur: 40, kurYon: 'TL/USD', kurKaynak: 'manuel' });
  const r = await S.istemci().uygula(tahOp(h, { 'c|9001|bakiyeUSD': -10000, 'h|9101|bakiye': 400000 })), d = S.denetimler.slice(-1)[0];
  T('H1 kapora (TL kasadan USD siparişe, kur 40) → KABUL; K14 kuru / mahsubu doğruladı; USD bakiye 500 → 400', r.sonuc === 'tamam' && d.kontrol.includes('K14 döviz mahsubu') && oz('c|9001|bakiyeUSD') === 40000, { r, d: d && d.bulgu });
  const once = anlik(); const r2 = await S.istemci().uygula(tahOp(tahH(7102, { tur: 'Kapora', tutar: 4000, cariPB: 'USD', cariTutar: 100, kur: 40, kurYon: 'TL/USD' }), { 'c|9001|bakiye': -400000, 'h|9101|bakiye': 400000 }));
  T('H2 kapora USD alacağı yerine TL bakiyeden düşülmüş (sessiz TL dönüşümü) → RED, iz yok', r2.sonuc === 'red' && anlik() === once, r2);
  const hi = { id: 7103, sema: 2, tip: 'kaporaIade', cariId: 9001, tutar: 50, pb: 'USD', cariPB: 'USD', cariTutar: 50, kur: 1, hesapId: 9102, yon: 'out', siparisId: 'SP-1', tarih: 2 };
  { const ra = await S.istemci().uygula(op('hesapAc', { 'h|9102|bakiye': 10000 }, [], { aciklama: 'USD kasa açılış' })); if (ra.sonuc !== 'tamam') console.log('UYARI açılış', ra); }
  const r3 = await S.istemci().uygula(op('genel', { 'c|9001|bakiyeUSD': 5000, 'h|9102|bakiye': -5000 }, [kay('hareketler', hi)])), d3 = S.denetimler.slice(-1)[0];
  T('H3 kapora iadesi USD kasadan 50 USD → KABUL; K2: USD alacak 50 kapandı (400 → 450), USD kasa −50', r3.sonuc === 'tamam' && oz('c|9001|bakiyeUSD') === 45000 && oz('h|9102|bakiye') === 5000 && d3.kontrol.some(k => /K2 cari/.test(k)), { r3, k: d3 && d3.kontrol, o: [oz('c|9001|bakiyeUSD'), oz('h|9102|bakiye')] });
  const once4 = anlik(); const r4 = await S.istemci().uygula(op('genel', { 'c|9001|bakiye': 200000, 'h|9102|bakiye': -5000 }, [kay('hareketler', { ...hi, id: 7104 })]));
  T('H4 kapora iadesi TL bakiyeye yazılmış (yanlış para birimi) → RED, iz yok', r4.sonuc === 'red' && anlik() === once4, r4);
  /* para birimi mahsubu: TL alacağı (−) USD borcuna aktar: kaynak TL +4 200, hedef USD −100 (1 USD = 42) */
  const hm = { id: 7105, sema: 2, tip: 'mahsup', cariId: 9001, tutar: 4200, pb: 'TL', cariPB: 'USD', cariTutar: 100, kur: 42, kurYon: 'TL/USD', kurKaynak: 'manuel', tarih: 3 };
  const r5 = await S.istemci().uygula(op('genel', { 'c|9001|bakiye': 420000, 'c|9001|bakiyeUSD': -10000 }, [kay('hareketler', hm)])), d5 = S.denetimler.slice(-1)[0];
  T('H5 cari para birimi mahsubu (4 200 TL ↔ 100 USD, kur 42) → KABUL; K14 + K2 iki para birimini de doğruladı', r5.sonuc === 'tamam' && oz('c|9001|bakiyeUSD') === 35000 && oz('c|9001|bakiye') === 480000 && d5.kontrol.includes('K14 döviz mahsubu'), { r5, k: d5 && d5.kontrol, o: [oz('c|9001|bakiyeUSD'), oz('c|9001|bakiye')] });
  for (const [ad, h2, etki] of [['H6 mahsup tutarı uydurulmuş (4 200 TL → 120 USD)', { ...hm, id: 7106, cariTutar: 120 }, { 'c|9001|bakiye': 420000, 'c|9001|bakiyeUSD': -12000 }],
    ['H7 mahsubun yalnız USD tarafı yazılmış (TL tarafı yok)', { ...hm, id: 7107 }, { 'c|9001|bakiyeUSD': -10000 }]]) {
    const o0 = anlik(); const rr = await S.istemci().uygula(op('genel', etki, [kay('hareketler', h2)])); T(ad + ' → RED, iz yok', rr.sonuc === 'red' && anlik() === o0, rr); } }

// ================= U — gerçek uygulama =================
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
  d.lokasyonlar = [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }];
  d.cariler = [{ id: 9001, ad: 'Sentetik Müşteri A', tip: 'musteri', bakiye: 500 }];
  d.hesaplar = [{ id: 9101, ad: 'Nakit Kasa', tur: 'nakit', lokId: 'L-ana', bakiye: 1000 }];
  d.ornek = false; d._tomb = {}; d.kurTarih = Date.now(); d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000 }; return JSON.stringify(d); }
const SAYFA_ADAPTOR = (kul) => { window.__b2TestKul = kul;
  window.__b2TestAdaptor = () => ({ tur: 'kopru',
    uygula: (op) => window.__b2Kopru('uygula', JSON.stringify(op)), varMi: (id) => window.__b2Kopru('varMi', id), bosMu: () => window.__b2Kopru('bosMu'),
    yazimlariBekle: () => window.__b2Kopru('yazimlariBekle'), islemleriOku: () => window.__b2Kopru('islemleriOku'), ozetOku: () => window.__b2Kopru('ozetOku'), yenidenOku: (op) => window.__b2Kopru('yenidenOku', JSON.stringify(op)),
    dinle(alanlar, cb, hataCb, bCb) { window.__b2Gelen = cb; window.__b2Baglanti = bCb; window.__b2Kopru('dinle', JSON.stringify(alanlar)); return () => { window.__b2Gelen = null; }; } }); };
zorunlu = false; enAz = 0; S = bellekSunucu({ modelZorunlu: () => zorunlu, enAzSurum: () => enAz }); const SAYFA_HATA = [];
/* eskiCihaz: köprü, cihazın işlemindeki model alanını SİLER → sunucu, v190 öncesi uygulamanın (alanı hiç yazmayan) gönderdiği işlemi görür */
async function cihaz(ad, { db = null, eskiCihaz = false } = {}) {
  const c = await br.newContext({ serviceWorkers: 'block' }); const C = { ad, ctx: c, istemci: S.istemci(), eskiCihaz, gonderilen: [] };
  await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  await c.exposeBinding('__b2Kopru', async ({ page }, kom, arg) => { const ist = C.istemci;
    if (kom === 'uygula') { const o = JSON.parse(arg); if (C.eskiCihaz) delete o.model; const r = await ist.uygula(o); C.gonderilen.push({ id: o.id, model: o.model, uyg: o.uyg, r }); return r; }
    if (kom === 'dinle') { ist.dinle(JSON.parse(arg), (p) => { page.__sira = (page.__sira || Promise.resolve()).then(() => page.evaluate((p) => window.__b2Gelen && window.__b2Gelen(p), p).catch(() => {})); }, () => {}, (b) => { page.evaluate((b) => window.__b2Baglanti && window.__b2Baglanti(b), b).catch(() => {}); }); return null; }
    if (kom === 'varMi') return ist.varMi(arg); if (kom === 'bosMu') return ist.bosMu(); if (kom === 'yazimlariBekle') return ist.yazimlariBekle();
    if (kom === 'yenidenOku') { const o = JSON.parse(arg); if (C.eskiCihaz) delete o.model; return ist.yenidenOku(o); }
    if (kom === 'islemleriOku') return ist.islemleriOku(); if (kom === 'ozetOku') return ist.ozetOku(); });
  await c.addInitScript(SAYFA_ADAPTOR, 'uid-' + ad);
  const h = await c.newPage(); await h.goto(U + '/hazirla');
  await h.evaluate(([KEY, v, n]) => { localStorage.clear(); if (v) localStorage.setItem(KEY, v); localStorage.setItem('iq_cihaz_no', String(n)); localStorage.setItem('iq_bulutMimari', '2'); }, [KEY, db, ad === 'A' ? 11 : 22]); await h.close();
  const p = await c.newPage(); C.p = p; p.on('pageerror', e => SAYFA_HATA.push(ad + ': ' + e.message));
  await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof bulut2Baslat === 'function', null, { timeout: 20000 });
  C.r = await p.evaluate(async () => { bulutKul = { rol: 'admin' }; const ok = await bulut2Baslat(); return { ok, mod: _b2 && _b2.mod }; });
  return C; }
const durum = (C) => C.p.evaluate(() => { const d = _b2.m.durum(); return { b: d.bekleyen, r: d.reddedilen, h: d.hatali, kuyruk: d.kuyruk.map(x => ({ d: x.durum, h: x.hata })) }; });
async function sakin(...cs) { for (let i = 0; i < 100; i++) { await bekle(60); let hepsi = true; for (const C of cs) { const d = await durum(C); if (d.b) hepsi = false; } if (hepsi) { await bekle(200); return true; } } return false; }
const tahsilat = (C, t) => C.p.evaluate((t) => { window.__sonToast = ''; const ot = window.toast; window.toast = (m, ...a) => { window.__sonToast += String(m) + ' | '; return ot(m, ...a); };
  try { formOdeme(9001); $('o-t').value = String(t); $('o-tur').value = 'Nakit'; $('o-hesap').value = '9101'; kaydetOdeme(9001); } finally { setTimeout(() => { window.toast = ot; }, 1500); } }, t);
const yerel = (C) => C.p.evaluate(() => [Math.round(cari(9001).bakiye * 100), Math.round(hesap(9101).bakiye * 100)]);
const so = (k) => S.ozet.get(k) || 0;
const agKes = async (C) => { C.istemci.agKes(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(false)); };
const agAc = async (C) => { C.istemci.agAc(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(true)); };

const A = await cihaz('A', { db: veri() }); await sakin(A); const E = await cihaz('E', { eskiCihaz: true }); await sakin(A, E); await bekle(300);
T('U0 güncel cihaz (A) Bulut 2\'yi açtı, eski cihaz (E) katıldı; A\'nın işlemleri model 2 taşıyor', A.r.ok && E.r.ok && A.gonderilen.length > 0 && A.gonderilen.every(x => x.model === 2), { a: A.r, e: E.r, g: A.gonderilen.map(x => x.model) });
await tahsilat(E, 10); await sakin(A, E);
T('U1 bayrak kapalı (geçiş dönemi): eski cihazın tahsilatı kabul edildi — cari 500 → 490, kasa 1 000 → 1 010', so('c|9001|bakiye') === 49000 && so('h|9101|bakiye') === 101000 && E.gonderilen.slice(-1)[0].r.sonuc === 'tamam', E.gonderilen.slice(-1));
// yönetici, bütün cihazlar güncellenince işletme belgesinde muhasebeModeli = 2 yapar (Console / sunucu)
zorunlu = true;
const s0 = JSON.stringify([...S.ozet.entries()].sort()), n0 = S.islemler.size;
await tahsilat(E, 25); await sakin(E); await bekle(400);
const dE = await durum(E), tE = await E.p.evaluate(() => window.__sonToast), saklanan = await E.p.evaluate(() => JSON.parse(localStorage.getItem('iq_b2_eskiModel') || '[]'));
T('U2 bayrak AÇIK: eski cihazın 25 TL tahsilatı sunucuda RED "modelEski"; sunucuda hiçbir bakiye / işlem değişmedi', E.gonderilen.slice(-1)[0].r.kod === 'modelEski' && JSON.stringify([...S.ozet.entries()].sort()) === s0 && S.islemler.size === n0, { g: E.gonderilen.slice(-1), n: S.islemler.size - n0 });
T('U3 eski cihazda değişiklik GERİ ALINDI (cari 490, kasa 1 010 = sunucu); işlem dönüştürülmedi', JSON.stringify(await yerel(E)) === JSON.stringify([so('c|9001|bakiye'), so('h|9101|bakiye')]), { yerel: await yerel(E) });
T('U4 içerik KAYBOLMADI: iq_b2_eskiModel\'de işlem (açıklama, etki, hareket kaydı) saklı; kuyrukta "reddedildi" (modelEski) olarak duruyor', saklanan.length === 1 && saklanan[0].etki['c|9001|bakiye'] === -2500 && saklanan[0].kayitlar.some(x => x.L === 'hareketler' && /"tutar":25/.test(x.j)) && dE.r === 1 && /modelEski/.test(dE.kuyruk.find(x => x.d === 'reddedildi').h), { saklanan, dE });
T('U5 kullanıcıya AÇIKLANDI: uyarı ("eski sürüm … kabul edilmedi … saklandı") ve Bulut 2 durum ekranında liste', /Eski sürümle yapılmış 1 işlem sunucuda kabul edilmedi/.test(tE)
  && await E.p.evaluate(() => { bulut2DurumAc(); const t = document.getElementById('ov').innerText; closeM(); return /Eski sürümle \(v190 öncesi muhasebe modeli\) yapılmış 1 işlem/.test(t) && /Tahsilat/i.test(t); }), tE);
const g0 = E.gonderilen.length; await bekle(1500);
T('U6 reddedilen eski işlem kendiliğinden YENİDEN GÖNDERİLMEDİ (döngü yok)', E.gonderilen.length === g0, E.gonderilen.length - g0);
// çevrimdışı bekleyen eski işlemler: bayrak açıkken bağlanınca
await agKes(E); await tahsilat(E, 5); await tahsilat(E, 7); const bekleyen = (await durum(E)).b; await agAc(E); await sakin(E); await bekle(500);
const saklanan2 = await E.p.evaluate(() => JSON.parse(localStorage.getItem('iq_b2_eskiModel') || '[]'));
T('U7 çevrimdışıyken kuyrukta bekleyen 2 eski işlem bağlanınca ikisi de RED; ikisi de saklandı (toplam 3), sunucu değişmedi, cihaz sunucuya döndü', bekleyen === 2 && saklanan2.length === 3
  && JSON.stringify([...S.ozet.entries()].sort()) === s0 && JSON.stringify(await yerel(E)) === JSON.stringify([so('c|9001|bakiye'), so('h|9101|bakiye')]), { bekleyen, n: saklanan2.length, yerel: await yerel(E) });
await tahsilat(A, 25); await sakin(A, E);
T('U8 güncel cihaz (A) aynı 25 TL tahsilatı yapar → KABUL (model 2): cari 465, kasa 1 035; eski cihaz da sunucudan aldı', so('c|9001|bakiye') === 46500 && so('h|9101|bakiye') === 103500 && A.gonderilen.slice(-1)[0].model === 2
  && JSON.stringify(await yerel(E)) === JSON.stringify([46500, 103500]), { a: A.gonderilen.slice(-1), e: await yerel(E) });
{ const no = await A.p.evaluate(() => _uygNo());
  T('U9a güncel cihazın BÜTÜN işlemleri uygulama sürümünü taşıyor (uyg = APP_SURUM numarası, ' + no + ')', no >= 192 && A.gonderilen.length > 0 && A.gonderilen.every(x => x.uyg === no), A.gonderilen.map(x => x.uyg));
  enAz = no + 1; const s9 = JSON.stringify([...S.ozet.entries()].sort());
  await tahsilat(A, 11); await sakin(A); await bekle(400); const sk = await A.p.evaluate(() => _b2EskiModelListe().filter(x => x.durum !== 'aktarildi').length), t9 = await A.p.evaluate(() => window.__sonToast);
  T('U9 enAzSurum bu sürümün ÜSTÜNE çekildi (hatalı sürüm engeli): cihazın 11 TL tahsilatı RED "surumEski", sunucu değişmedi, içerik saklandı, "güncelleyin" uyarısı', A.gonderilen.slice(-1)[0].r.kod === 'surumEski'
    && JSON.stringify([...S.ozet.entries()].sort()) === s9 && sk >= 1 && /artık kabul edilmiyor/.test(t9) && JSON.stringify(await yerel(A)) === JSON.stringify([so('c|9001|bakiye'), so('h|9101|bakiye')]), { g: A.gonderilen.slice(-1)[0].r, t9 });
  enAz = 0; }
T('Z sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 6));
for (const C of [A, E]) { C.istemci.kapat(); await C.ctx.close().catch(() => {}); }
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
