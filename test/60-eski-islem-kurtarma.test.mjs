// Test 60 — v192 ESKİ MODEL İŞLEM KURTARMA (gerçek index.html iki cihaz + bellek sunucusu; muhasebeModeli 2 zorunlu).
// Kapsam: K0 geçiş dönemi kabul · K1–K2 eski cihazın TL ve USD işlemleri reddedilir, TAM içerikle saklanır, sınıflandırılır (TL → aktarılabilir,
// USD → elle) · K3 dışa aktarma (dosya paketi + bütünlük özeti) · K4 değiştirilmiş dosya REDDEDİLİR · K5 yöneticiye içe aktarma, tekrar içe aktarma
// eklemez · K6 kontrollü aktarım: sunucu denetiminden geçer, bir kez uygulanır · K7 aynı işlemin ikinci cihazdan aktarımı "zaten" (çift işleme yok)
// · K8 dövizli işlem aktarılamaz · K9 asıl işlemi sunucuda zaten uygulanmış kayıt aktarılmaz · K10 elle yeniden girilmiş (benzer) kayıt → kritik
// onay; kapatma · K11 güncellemeden önce reddedilmiş kuyruk kayıtları taranıp listeye alınır · K12 son durum bağımsız defterle aynı.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { bellekSunucu } from '../js/bulut2/bellek-sunucu.mjs';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const bekle = (ms) => new Promise(r => setTimeout(r, ms));
let zorunlu = false, S;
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
  d.cariler = [{ id: 9001, ad: 'Sentetik Müşteri A', tip: 'musteri', bakiye: 500 }, { id: 9002, ad: 'Sentetik Dolar Müşteri', tip: 'musteri', bakiye: 0, bakiyeUSD: 100, paraTercih: 'USD' }];
  d.hesaplar = [{ id: 9101, ad: 'Nakit Kasa', tur: 'nakit', lokId: 'L-ana', bakiye: 1000 }, { id: 9102, ad: 'Kasa USD', tur: 'nakit', pb: 'USD', lokId: 'L-ana', bakiye: 0 }];
  d.ornek = false; d._tomb = {}; d.kurTarih = Date.now(); d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000 }; return JSON.stringify(d); }
const SAYFA_ADAPTOR = (kul) => { window.__b2TestKul = kul;
  window.__b2TestAdaptor = () => ({ tur: 'kopru',
    uygula: (op) => window.__b2Kopru('uygula', JSON.stringify(op)), varMi: (id) => window.__b2Kopru('varMi', id), bosMu: () => window.__b2Kopru('bosMu'),
    yazimlariBekle: () => window.__b2Kopru('yazimlariBekle'), islemleriOku: () => window.__b2Kopru('islemleriOku'), ozetOku: () => window.__b2Kopru('ozetOku'), yenidenOku: (op) => window.__b2Kopru('yenidenOku', JSON.stringify(op)),
    dinle(alanlar, cb, hataCb, bCb) { window.__b2Gelen = cb; window.__b2Baglanti = bCb; window.__b2Kopru('dinle', JSON.stringify(alanlar)); return () => { window.__b2Gelen = null; }; } }); };
zorunlu = false; S = bellekSunucu({ modelZorunlu: () => zorunlu }); const SAYFA_HATA = [];
/* eskiCihaz: köprü, cihazın işlemindeki model alanını SİLER → sunucu, v190 öncesi uygulamanın (alanı hiç yazmayan) gönderdiği işlemi görür */
async function cihaz(ad, { db = null, eskiCihaz = false } = {}) {
  const c = await br.newContext({ serviceWorkers: 'block' }); const C = { ad, ctx: c, istemci: S.istemci(), eskiCihaz, gonderilen: [] };
  await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  await c.exposeBinding('__b2Kopru', async ({ page }, kom, arg) => { const ist = C.istemci;
    if (kom === 'uygula') { const o = JSON.parse(arg); if (C.eskiCihaz) delete o.model; const r = await ist.uygula(o); C.gonderilen.push({ id: o.id, model: o.model, r, op: o }); return r; }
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
const so = (k) => S.ozet.get(k) || 0;
const agKes = async (C) => { C.istemci.agKes(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(false)); };
const agAc = async (C) => { C.istemci.agAc(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(true)); };


const tah = (C, cid, o) => C.p.evaluate(([cid, o]) => { formOdeme(cid); const set = (id, v) => { const el = $(id); if (el && v !== undefined) { el.value = String(v); el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); } };
  set('o-tur', 'Nakit'); set('o-hesap', o.hesap); set('o-borcpb', o.borcPB); set('o-t', o.tutar); kaydetOdeme(cid); }, [cid, o]);
const liste = (C) => C.p.evaluate(() => _b2EskiModelListe().map(x => ({ id: x.id, durum: x.durum || 'bekliyor', sinif: eskiIslemSinifla(x).sinif, tutar: (() => { try { return JSON.parse(x.op.kayitlar.find(k => k.L === 'hareketler').j).tutar; } catch (e) { return null; } })() })));
const toastYakala = (C) => C.p.evaluate(() => { window.__t = []; const ot = window.toast; window.toast = (m, ...a) => { window.__t.push(String(m)); return ot(m, ...a); }; });
const toastlar = (C) => C.p.evaluate(() => (window.__t || []).join(' | '));
/* BAĞIMSIZ DEFTER (kuruş) */
const BEK = { 'c|9001|bakiye': 50000, 'h|9101|bakiye': 100000, 'c|9002|bakiyeUSD': 10000 }; const bk = (k, d) => { BEK[k] = (BEK[k] || 0) + d; };
const defter = () => Object.entries(BEK).filter(([k, v]) => so(k) !== v).map(([k, v]) => ({ k, beklenen: v, sunucu: so(k) }));

const A = await cihaz('A', { db: veri() }); await sakin(A); const E = await cihaz('E', { eskiCihaz: true }); await sakin(A, E); await bekle(300);
// ---------- K0 geçiş dönemi ----------
await tah(E, 9001, { hesap: 9101, borcPB: 'TL', tutar: 10 }); await sakin(A, E); bk('c|9001|bakiye', -1000); bk('h|9101|bakiye', 1000);
const opK0 = E.gonderilen.slice(-1)[0];
T('K0 bayrak kapalı: eski cihazın 10 TL tahsilatı kabul (geçiş dönemi)', opK0.r.sonuc === 'tamam' && defter().length === 0, { r: opK0.r, f: defter() });
// ---------- K1 bayrak açık: eski cihaz TL 25 + TL 40 + USD 5 ----------
zorunlu = true;
await tah(E, 9001, { hesap: 9101, borcPB: 'TL', tutar: 25 }); await sakin(E); await tah(E, 9001, { hesap: 9101, borcPB: 'TL', tutar: 40 }); await sakin(E);
await tah(E, 9002, { hesap: 9102, borcPB: 'USD', tutar: 5 }); await sakin(E); await bekle(400);
const l1 = await liste(E);
T('K1 eski cihazın üç işlemi (TL 25, TL 40, USD 5) sunucuda reddedildi; sunucuda HİÇBİR şey değişmedi; üçü de TAM içerikle (yeniden gönderilebilir) saklandı',
  l1.length === 3 && defter().length === 0 && await E.p.evaluate(() => _b2EskiModelListe().every(x => x.op && x.op.anahtarlar && x.op.kayitlar.length && x.durum === 'bekliyor')), { l1, f: defter() });
T('K2 sınıflandırma: TL tahsilatlar "aktarılabilir", USD tahsilat "dövizli — elle" (eski modelde TL\'ye çevrilmiş olabilir; dönüştürülmez)',
  l1.filter(x => x.sinif === 'aktarilabilir').length === 2 && l1.filter(x => x.sinif === 'dovizli').length === 1, l1);
// ---------- K3 dışa aktarma ----------
const paket = await E.p.evaluate(() => JSON.stringify(eskiIslemDisaAktar()));
const P = JSON.parse(paket);
T('K3 dışa aktarma: dosya paketi (tür, uygulama sürümü, cihaz, 3 işlem, bütünlük özeti); içerik cihazda da KALDI', P.tur === 'iq-eski-islem' && P.islemler.length === 3 && /^[0-9a-f]{16}$/.test(P.ozet) && (await liste(E)).length === 3, { tur: P.tur, n: P.islemler.length, ozet: P.ozet });
// ---------- K4 değiştirilmiş dosya ----------
const bozuk = JSON.parse(paket); bozuk.islemler[0].op.etki['c|9001|bakiye'] = -99999;
const r4 = await A.p.evaluate((m) => eskiIslemIceAktar(m), JSON.stringify(bozuk));
T('K4 içeriği değiştirilmiş dosya (tutar oynanmış) içe aktarılmadı: "bozuk ya da değiştirilmiş"', !!r4.hata && /değiştirilmiş/.test(r4.hata) && (await liste(A)).length === 0, r4);
// ---------- K5 içe aktarma ----------
const r5 = await A.p.evaluate((m) => eskiIslemIceAktar(m), paket), r5b = await A.p.evaluate((m) => eskiIslemIceAktar(m), paket);
T('K5 yönetici cihazına içe aktarma: 3 işlem eklendi; aynı dosya ikinci kez → 0 eklendi, 3 atlandı', r5.eklenen === 3 && r5b.eklenen === 0 && r5b.atlanan === 3, { r5, r5b });
const ekran = await A.p.evaluate(() => { eskiIslemEkrani(); const t = document.getElementById('ov').innerText; return t; });
T('K5 inceleme ekranı: işlemler, etkileri (cari / kasa adıyla), sınıf ve düğmeler görünür', /Eski sürüm işlemleri/.test(ekran) && /Yalnız TL — kontrollü aktarılabilir/.test(ekran) && /Döviz içeriyor/.test(ekran) && /Sentetik Müşteri A/.test(ekran) && /Yeni modele aktar/.test(ekran), ekran.slice(0, 400));
await A.p.evaluate(() => { try { closeM(); } catch (e) {} });
const id25 = (await liste(A)).find(x => x.tutar === 25).id, id40 = (await liste(A)).find(x => x.tutar === 40).id, idUSD = (await liste(A)).find(x => x.sinif === 'dovizli').id;
// ---------- K10 önce: yönetici 40 TL'yi ELLE yeniden girdi → benzer kayıt ----------
await tah(A, 9001, { hesap: 9101, borcPB: 'TL', tutar: 40 }); await sakin(A, E); bk('c|9001|bakiye', -4000); bk('h|9101|bakiye', 4000);
const n10 = A.gonderilen.length; await A.p.evaluate((id) => eskiIslemAktar(id), id40); await bekle(300);
const kritik = await A.p.evaluate(() => { const e = document.getElementById('kk-txt'); return !!e && e.offsetParent !== null && /BENZER kayıt/.test(document.body.innerText); });
await A.p.evaluate(() => { try { closeM(); } catch (e) {} try { document.querySelectorAll('.ov,.show').forEach(x => x.classList.remove('show')); } catch (e) {} });
await A.p.evaluate((id) => { eskiIslemKapat(id); }, id40); await A.p.click('#cYes'); await bekle(200);
T('K10 elle yeniden girilmiş 40 TL: aktarım KRİTİK ONAY istedi (benzer kayıt uyarısı), onaylanmadı → gönderilmedi; yönetici "elle girildi" diye kapattı; 40 TL sunucuda BİR kez',
  kritik && A.gonderilen.length === n10 && (await liste(A)).find(x => x.id === id40).durum === 'kapatildi' && defter().length === 0, { kritik, gonderilen: A.gonderilen.length - n10, f: defter() });
// ---------- K6 kontrollü aktarım ----------
await A.p.evaluate((id) => eskiIslemAktar(id), id25); await sakin(A, E); await bekle(300); bk('c|9001|bakiye', -2500); bk('h|9101|bakiye', 2500);
const g6 = A.gonderilen.slice(-1)[0];
T('K6 25 TL yeni modele aktarıldı: kimlik "kur-" + asıl kimlik, model 2, sunucu KABUL; cari −25, kasa +25; liste "aktarıldı"', g6.id === 'kur-' + id25 && g6.model === 2 && g6.r.sonuc === 'tamam'
  && defter().length === 0 && (await liste(A)).find(x => x.id === id25).durum === 'aktarildi', { g6: { id: g6.id, m: g6.model, r: g6.r }, f: defter() });
T('K6 yönetici cihazı ve eski cihaz sunucudan güncel bakiyeyi aldı (cari 9001 = sunucu)', await A.p.evaluate(() => Math.round(cari(9001).bakiye * 100)) === so('c|9001|bakiye') && await E.p.evaluate(() => Math.round(cari(9001).bakiye * 100)) === so('c|9001|bakiye'));
const t6 = await (async () => { await toastYakala(A); await A.p.evaluate((id) => eskiIslemAktar(id), id25); await bekle(200); return toastlar(A); })();
T('K7a aynı cihazda ikinci aktarım denemesi → "zaten sonuçlandı", gönderim yok', /ikinci kez işlenmez/.test(t6) && A.gonderilen.slice(-1)[0].id === g6.id, t6);
// ---------- K7 eski cihaz güncellendi; aynı listeyi (kendi kopyası) aktarmayı dener ----------
E.eskiCihaz = false;
await E.p.evaluate((id) => eskiIslemAktar(id), id25); await sakin(E, A); await bekle(300);
const g7 = E.gonderilen.slice(-1)[0];
T('K7 ikinci cihaz AYNI işlemi aktarmak istedi → sunucu "zaten" (sabit türetilmiş kimlik); 25 TL ikinci kez UYGULANMADI', g7.id === 'kur-' + id25 && g7.r.sonuc === 'zaten' && defter().length === 0 && (await liste(E)).find(x => x.id === id25).durum === 'zaten', { g7: { id: g7.id, r: g7.r }, f: defter() });
// ---------- K8 dövizli ----------
await toastYakala(A); const n8 = A.gonderilen.length; await A.p.evaluate((id) => eskiIslemAktar(id), idUSD); await bekle(200);
T('K8 USD işlem aktarılamadı ("Aktarılamaz … elle"); sunucuya işlem gitmedi; USD bakiye değişmedi', /Aktarılamaz/.test(await toastlar(A)) && A.gonderilen.length === n8 && defter().length === 0, await toastlar(A));
// ---------- K9 asıl işlem sunucuda zaten var ----------
await A.p.evaluate((op) => _b2EskiEkle(op, 'test'), opK0.op); const n9 = A.gonderilen.length;
await A.p.evaluate((id) => eskiIslemAktar(id, true), opK0.id); await bekle(300);
T('K9 asıl işlemi sunucuda zaten uygulanmış kayıt (geçiş döneminde kabul edilen 10 TL) aktarılmadı: "zaten işlenmiş", gönderim yok', A.gonderilen.length === n9 && (await liste(A)).find(x => x.id === opK0.id).durum === 'zaten' && defter().length === 0, { n: A.gonderilen.length - n9 });
// ---------- K11 güncellemeden önce reddedilmiş kuyruk kayıtları ----------
const n11 = await E.p.evaluate(() => { localStorage.removeItem('iq_b2_eskiModel'); return _b2EskiTara(); });
T('K11 kuyrukta "reddedildi" kalmış eski model işlemleri (liste silinmiş olsa da) taranıp listeye geri alındı (TL 40 + USD 5; aktarılan 25 kuyruktan çıkarılmıştı); ikinci tarama eklemez', n11 === 2 && await E.p.evaluate(() => _b2EskiTara()) === 0, n11);
// ---------- K12 son durum ----------
T('K12 sunucu bağımsız defterle aynı: cari 9001 = 500 − 10 − 40 (elle) − 25 (aktarılan) = 425; kasa 1 075; USD bakiye 100 (dövizli işlem aktarılmadı)', defter().length === 0 && so('c|9001|bakiye') === 42500 && so('h|9101|bakiye') === 107500 && so('c|9002|bakiyeUSD') === 10000, defter());
T('Z sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 6));
for (const C of [A, E]) { C.istemci.kapat(); await C.ctx.close().catch(() => {}); }
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
