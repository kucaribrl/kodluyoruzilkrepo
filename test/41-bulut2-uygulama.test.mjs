// Test 41 — BULUT 2 GERÇEK UYGULAMADA (index.html) uçtan uca, iki cihaz.
// ORTAM: "bulut" = Node içindeki BELLEK SUNUCUSU (js/bulut2/bellek-sunucu.mjs; firestore.v2.rules'un temel değişmezlerini uygular).
//   Gerçek Firebase DEĞİL, emülatör DEĞİL (gerçek SDK + kurallar için: test/emulator/40e). Sayfa, Playwright köprüsüyle bu sunucuya bağlanır
//   (window.__b2TestAdaptor). Sayfanın localhost dışındaki her isteği engellenir.
// İşlemler GERÇEK uygulama fonksiyonlarıyla: tahsilat = formOdeme + kaydetOdeme · transfer = transferForm + trSatirEkle + transferKaydet,
//   teslim = transferTeslim · satış = applySatis + save (kaydetSatis'in çekirdeği; form katmanı atlanır) · satış iptali = silSatis (kritik onay).
// Kapsam: Bulut 2 açılış (ilk cihaz yükler, ikinci katılır) · eski yazım yollarının KAPALI olması (çift kayıt yok) · tahsilatın tek
//   atomik işlem olması (cari + kasa + hareket, tür: tahsilat) · dinleyicinin geri yazmaması · S2c / S2e regresyonları · eşzamanlı satış ·
//   aynı transferin iki cihazda teslimi (stok BİR kez) · aynı satışın iki cihazda iptali (BİR kez) · çevrimdışı işlem + sayfa yeniden
//   yükleme · reddedilen işlemin durum ekranında görünmesi · hareket ↔ bakiye doğrulaması.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { bellekSunucu } from '../js/bulut2/bellek-sunucu.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY = 'oztekstil_v2';
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]);
  if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  if (y === '/hazirla') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><title>hazırlık</title>'); }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const U = `http://localhost:${srv.address().port}`;
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 600) : '')); } };
const bekle = (ms) => new Promise(r => setTimeout(r, ms));
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });
console.log('ORTAM: Node içi BELLEK SUNUCUSU (gerçek Firebase / emülatör DEĞİL) · gerçek index.html');

const SEED = await (async () => { const c = await br.newContext({ serviceWorkers: 'block' }); await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  const p = await c.newPage(); await p.goto(U + '/'); await p.waitForFunction(() => typeof seed === 'function'); const v = await p.evaluate(() => JSON.stringify(seed())); await c.close(); return JSON.parse(v); })();
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  d.lokasyonlar = [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }, { id: 'L-dep', ad: 'Depo', tip: 'depo' }];
  d.urunler = [{ id: 9201, ad: 'Sentetik Ürün', kod: 'SNT41', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 10, loklar: { 'L-ana': 10, 'L-dep': 0 },
    renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '8690000000017', rid: 'r_d4141414-4141-4414-8414-414141414141', stok: 10, loklar: { 'L-ana': 10, 'L-dep': 0 } }], _m: 1790000000000 }];
  d.cariler = [{ id: 9001, ad: 'Sentetik Müşteri A', tip: 'musteri', bakiye: 500 }, { id: 9002, ad: 'Sentetik Müşteri B', tip: 'musteri', bakiye: 300 }];
  d.hesaplar = [{ id: 9101, ad: 'Nakit Kasa', tur: 'nakit', lokId: 'L-ana', bakiye: 1000 }];
  d.ornek = false; d._tomb = {}; d.kurTarih = Date.now(); d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000 }; return JSON.stringify(d); }

// ---- köprü: sayfa ↔ Node bellek sunucusu ----
const SAYFA_ADAPTOR = (kul) => { window.__b2TestKul = kul; window.__b2Kuyruk = Promise.resolve();
  window.__b2TestAdaptor = () => ({ tur: 'kopru',
    uygula: (op) => window.__b2Kopru('uygula', JSON.stringify(op)), varMi: (id) => window.__b2Kopru('varMi', id), bosMu: () => window.__b2Kopru('bosMu'),
    yazimlariBekle: () => window.__b2Kopru('yazimlariBekle'), islemleriOku: () => window.__b2Kopru('islemleriOku'), ozetOku: () => window.__b2Kopru('ozetOku'),
    dinle(alanlar, cb, hataCb, bCb) { window.__b2Gelen = cb; window.__b2Baglanti = bCb; window.__b2Kopru('dinle', JSON.stringify(alanlar)); return () => { window.__b2Gelen = null; }; } }); };
let sunucu = bellekSunucu(); const SAYFA_HATA = [];
async function cihaz(ad, { ctx = null, db = null } = {}) {
  const c = ctx || await br.newContext({ serviceWorkers: 'block' }); const C = { ad, ctx: c, hatalar: [], istemci: sunucu.istemci(), commit: 0 };
  if (!ctx) {
    await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    await c.exposeBinding('__b2Kopru', async ({ page }, kom, arg) => { const ist = page.__istemci;
      if (kom === 'uygula') { C.commit++; return ist.uygula(JSON.parse(arg)); }
      if (kom === 'dinle') { ist.dinle(JSON.parse(arg), (p) => { page.__sira = (page.__sira || Promise.resolve()).then(() => page.evaluate((p) => window.__b2Gelen && window.__b2Gelen(p), p).catch(() => {})); }, () => {}, (b) => { page.evaluate((b) => window.__b2Baglanti && window.__b2Baglanti(b), b).catch(() => {}); }); return null; }
      if (kom === 'varMi') return ist.varMi(arg); if (kom === 'bosMu') return ist.bosMu(); if (kom === 'yazimlariBekle') return ist.yazimlariBekle();
      if (kom === 'islemleriOku') return ist.islemleriOku(); if (kom === 'ozetOku') return ist.ozetOku(); });
    await c.addInitScript(SAYFA_ADAPTOR, 'uid-' + ad);
    const h = await c.newPage(); await h.goto(U + '/hazirla');
    await h.evaluate(([KEY, v, n]) => { localStorage.clear(); if (v) localStorage.setItem(KEY, v); localStorage.setItem('iq_cihaz_no', String(n)); localStorage.setItem('iq_bulutMimari', '2'); }, [KEY, db, ad === 'A' ? 11 : 22]); await h.close(); }
  const p = await c.newPage(); p.__istemci = C.istemci; C.p = p; p.on('pageerror', e => { C.hatalar.push(e.message); SAYFA_HATA.push(ad + ': ' + e.message); });
  await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof bulut2Baslat === 'function', null, { timeout: 20000 });
  const r = await p.evaluate(async () => { bulutKul = { rol: 'admin' }; const ok = await bulut2Baslat(); return { ok, mod: _b2 && _b2.mod }; }); C.r = r;
  return C; }
const durum = (C) => C.p.evaluate(() => { const d = _b2.m.durum(); return { b: d.bekleyen, r: d.reddedilen, h: d.hatali }; });
async function sakin(...cs) { for (let i = 0; i < 100; i++) { await bekle(60); let hepsi = true; for (const C of cs) { const d = await durum(C); if (d.b) hepsi = false; } if (hepsi) { await bekle(150); return true; } } return false; }
const bakiye = (C) => C.p.evaluate(() => [db.cariler.map(c => c.bakiye).join(','), (db.hesaplar[0] || {}).bakiye, db.hareketler.length].join('|'));
const so = (k) => sunucu.ozet.get(k) || 0;
const tahsilat = (C, cid, t) => C.p.evaluate(([cid, t]) => { formOdeme(cid); $('o-t').value = String(t); $('o-tur').value = 'Nakit'; $('o-hesap').value = '9101'; kaydetOdeme(cid); }, [cid, t]);
const agKes = async (C) => { C.istemci.agKes(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(false)); };
const agAc = async (C) => { C.istemci.agAc(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(true)); };
const kapat = async (...cs) => { for (const C of cs) { C.istemci.kapat(); await C.ctx.close().catch(() => {}); } };
const RIDK = 'u|9201|r%3Ar_d4141414-4141-4414-8414-414141414141|';
async function ikiCihaz() { sunucu = bellekSunucu(); const A = await cihaz('A', { db: veri() }); await sakin(A); const B = await cihaz('B'); await sakin(A, B); await bekle(300); return { A, B }; }

// ================= 1) açılış, katılım, eski yolların kapalı olması =================
{ const { A, B } = await ikiCihaz();
  T('A1 ilk cihaz Bulut 2\'yi açtı ve yerel veriyi YÜKLEDİ; ikinci cihaz (demo verili) KATILDI', A.r.ok && A.r.mod === 'yukle' && B.r.ok && B.r.mod === 'katil', [A.r, B.r]);
  T('A1 ikinci cihaz buluttaki veriyi aldı (bakiyeler, kasa, stok, lokasyonlar); demo kayıtları karışmadı', await bakiye(B) === '500,300|1000|0'
    && await B.p.evaluate(() => db.urunler.length === 1 && db.urunler[0].renkler[0].loklar['L-ana'] === 10 && db.lokasyonlar.length === 2 && db.ornek === false), await bakiye(B));
  const eski = await A.p.evaluate(async () => ({ yok: ['canliYaz', 'canliGonder', 'canliBaslat', 'canliDur', 'canliRef', 'canliYazHemen', 'canliDomenUygula', 'canliAl', '_recMerge', 'KUMULATIF'].filter(f => typeof window[f] !== 'undefined' || (() => { try { return typeof eval(f) !== 'undefined'; } catch (e) { return false; } })()), oto: await otoSenkron() }));
  T('A2 v208/v209: eski 8 belgeli senkron ve birleştirme kodu KALDIRILDI (canliYaz / canliYazHemen / canliDomenUygula / _recMerge / KUMULATIF … yok); otoSenkron Bulut 2 açık der', eski.yok.length === 0 && eski.oto === true, eski);
  const n0 = sunucu.islemler.size, bc0 = B.commit; await bekle(500);
  T('A3 katılan cihaz HİÇ yazmadı (dinleyici geri yazımı yok)', B.commit === bc0 && sunucu.islemler.size === n0 && bc0 === 0, { bc0, n: sunucu.islemler.size - n0 });
  // tahsilat: gerçek form
  await tahsilat(A, 9001, 50); await sakin(A, B);
  const op = [...sunucu.islemler.values()].pop();
  T('T1 tahsilat (gerçek kaydetOdeme) TEK işlem: tür "tahsilat", cari −5000, kasa +5000 kuruş, hareket kaydı aynı işlemde', op.etki['c|9001|bakiye'] === -5000 && op.etki['h|9101|bakiye'] === 5000 && [...sunucu.kayit.values()].some(x => x.L === 'hareketler' && x.j), op);
  T('T1 bulut ve iki cihaz tutarlı: 450 / kasa 1050 / 1 hareket', so('c|9001|bakiye') === 45000 && so('h|9101|bakiye') === 105000 && await bakiye(A) === '450,300|1050|1' && await bakiye(B) === '450,300|1050|1', [await bakiye(A), await bakiye(B)]);
  T('T1 alan cihaz (B) tahsilatı aldıktan sonra yazım yapmadı', B.commit === 0, B.commit);
  T('T1 rozet ve durum ekranı: "senkron ✓", bekleyen 0', await A.p.evaluate(() => { const e = document.getElementById('b2-rozet'); bulut2DurumAc(); const t = document.getElementById('ov').innerText; closeM(); return !!e && /senkron ✓/.test(e.textContent) && /Gönderilmeyi bekleyen: 0/.test(t); }));
  await kapat(A, B); }

// ================= 2) S2c ve S2e regresyonları (gerçek tahsilat formu) =================
{ const { A, B } = await ikiCihaz(); await agKes(A);
  await tahsilat(A, 9001, 50); await B.p.evaluate(() => { const c = db.cariler.find(x => x.id === 9002); c.bakiye = 777; save(); }); await sakin(B);
  T('S2c-1 A çevrimdışı: tahsilat kuyrukta; rozet çevrimdışı ve 1 bekleyen gösteriyor', (await durum(A)).b === 1 && await A.p.evaluate(() => /çevrimdışı · 1 işlem bekliyor/.test(document.getElementById('b2-rozet').textContent)));
  await agAc(A); await sakin(A, B);
  T('S2c-2 A bağlanınca B\'nin değişikliği (9002=777) SİLİNMEDİ, A\'nın tahsilatı uygulandı', so('c|9002|bakiye') === 77700 && so('c|9001|bakiye') === 45000 && await bakiye(A) === '450,777|1050|1' && await bakiye(B) === '450,777|1050|1', [await bakiye(A), await bakiye(B)]);
  await kapat(A, B); }
{ const { A, B } = await ikiCihaz(); await agKes(B);
  await tahsilat(A, 9001, 100); await sakin(A); await tahsilat(B, 9002, 50); await agAc(B); await sakin(A, B);
  T('S2e sunucu ve iki cihaz: 9001=400, 9002=250, kasa=1150, 2 hareket (eski mimaride 500 / 1050 ölçülmüştü)', so('c|9001|bakiye') === 40000 && so('c|9002|bakiye') === 25000 && so('h|9101|bakiye') === 115000
    && await bakiye(A) === '400,250|1150|2' && await bakiye(B) === '400,250|1150|2', [await bakiye(A), await bakiye(B), sunucu.ozetNesne()]);
  const dg = await A.p.evaluate(async () => { bulut2Dogrula(); await new Promise(r => setTimeout(r, 400)); return document.getElementById('ov').innerText; });
  T('S2e doğrulama ekranı: hareketlerden hesaplanan bakiyeler buluttakiyle BİREBİR aynı', /BİREBİR aynı/.test(dg), dg.slice(0, 200));
  await kapat(A, B); }

// ================= 3) stok: eşzamanlı satış, aynı transferin iki cihazda teslimi, aynı satışın iki cihazda iptali =================
{ const { A, B } = await ikiCihaz();
  const satis = (C, cid, adet) => C.p.evaluate(([cid, adet]) => { const u = db.urunler[0], r = u.renkler[0];
    const s = { id: nid('s'), tip: 'satis', lokId: 'L-ana', mid: cid, mus: cari(cid).ad, kalemler: [{ uid: u.id, urun: u.ad, mik: adet, birim: 'adet', fiyat: 100, renkler: [{ ad: r.ad, rid: r.rid, mik: adet }] }], tutar: adet * 100, odenen: 0, pb: 'TL', satisKur: 1, durum: 'tamam', tarih: Date.now() };
    db.satislar.push(s); applySatis(s); b2Etiket({ tur: 'satis', aciklama: 'test satış' }); save(); return s.id; }, [cid, adet]);
  await agKes(B); await satis(A, 9001, 3); const sB = await satis(B, 9002, 4); await agAc(B); await sakin(A, B);
  const st = await A.p.evaluate(() => db.urunler[0].renkler[0].loklar['L-ana']), stB = await B.p.evaluate(() => db.urunler[0].renkler[0].loklar['L-ana']);
  T('ST1 iki cihaz aynı stoktan eşzamanlı sattı: 10 − 3 − 4 = 3 (bulut + iki cihaz); cariler 800 / 700', so(RIDK + 'L-ana') === 3000 && st === 3 && stB === 3 && await bakiye(A) === '800,700|1000|0', [st, stB, await bakiye(A)]);
  // transfer: gerçek form (A oluşturur), iki cihaz çevrimdışıyken aynı transferi teslim alır
  await A.p.evaluate(() => { transferForm(); trSatirEkle(9201, 'Sentetik Ürün', 'Siyah', 2); $('tr-from').value = 'L-ana'; $('tr-to').value = 'L-dep'; transferKaydet(); }); await sakin(A, B);
  const tid = await B.p.evaluate(() => (db.transferler[0] || {}).id);
  T('TR1 transfer oluşturuldu (yolda): kaynak −2, öteki cihazda görünüyor', !!tid && so(RIDK + 'L-ana') === 1000 && await B.p.evaluate(() => db.transferler[0].durum === 'yolda' && db.urunler[0].renkler[0].loklar['L-ana'] === 1));
  await agKes(A); await agKes(B);
  await A.p.evaluate((id) => transferTeslim(id), tid); await B.p.evaluate((id) => transferTeslim(id), tid);
  await agAc(A); await sakin(A); await agAc(B); await sakin(A, B);
  const dep = [so(RIDK + 'L-dep'), await A.p.evaluate(() => db.urunler[0].renkler[0].loklar['L-dep']), await B.p.evaluate(() => db.urunler[0].renkler[0].loklar['L-dep'])];
  T('TR2 aynı transfer iki cihazda (çevrimdışı) teslim alındı: hedef stok BİR kez +2 (bulut + iki cihaz = 2)', dep.join() === '2000,2,2', dep);
  // aynı satışın iki cihazda iptali
  await agKes(A); await agKes(B);
  for (const C of [A, B]) await C.p.evaluate((id) => { silSatis(id); $('kk-txt') && ($('kk-txt').value = 'SİL'); (document.querySelectorAll('[data-iptal-neden]').forEach(n => { n.value = 'Test'; }), kritikOnayla()); }, sB);
  await agAc(A); await sakin(A); await agAc(B); await sakin(A, B);
  const ip = [so(RIDK + 'L-ana'), so('c|9002|bakiye'), await A.p.evaluate(() => db.urunler[0].renkler[0].loklar['L-ana']), await bakiye(B)];
  T('İP1 aynı satış iki cihazda (çevrimdışı) iptal edildi: stok ve cari BİR kez geri alındı (L-ana 1+4=5, 9002=300)', ip[0] === 5000 && ip[1] === 30000 && ip[2] === 5 && ip[3] === '800,300|1000|0', ip);
  await kapat(A, B); }

// ================= 4) çevrimdışı işlem + sayfa yeniden yükleme; reddedilen işlemin görünmesi =================
{ const { A, B } = await ikiCihaz(); await agKes(A); await tahsilat(A, 9001, 25);
  const ctx = A.ctx; await A.p.close(); A.istemci.kapat();   // sekme kapandı: bellekteki (SDK benzeri) kuyruk kayboldu; yalnız uygulamanın kalıcı kuyruğu kaldı
  const A2 = await cihaz('A', { ctx }); await sakin(A2, B);
  T('R1 çevrimdışı tahsilattan sonra sayfa kapandı/açıldı: işlem kalıcı kuyruktan gönderildi, BİR kez (9001=475, kasa=1025)', so('c|9001|bakiye') === 47500 && so('h|9101|bakiye') === 102500 && await bakiye(B) === '475,300|1025|1', [sunucu.ozetNesne(), await bakiye(B)]);
  sunucu.hataEkle((op) => /Tahsilat/.test(op.aciklama) && op.etki['c|9002|bakiye'] ? { hata: 'permission-denied', mesaj: 'sentetik red' } : null);
  await tahsilat(A2, 9002, 10); await bekle(400);
  const g = await A2.p.evaluate(() => { const e = document.getElementById('b2-rozet').textContent; bulut2DurumAc(); const t = document.getElementById('ov').innerText; closeM(); return { e, t }; });
  T('K1 reddedilen işlem SESSİZCE kaybolmaz: rozet kırmızı, durum ekranında REDDEDİLDİ + neden; bulut değişmedi', /GÖNDERİLEMEDİ/.test(g.e) && /REDDEDİLDİ/.test(g.t) && /sentetik red/.test(g.t) && so('c|9002|bakiye') === 30000, g);
  sunucu.hataTemizle(); await A2.p.evaluate(() => _b2.m.yenidenDene()); await sakin(A2, B);
  T('K2 "yeniden dene" sonrası bir kez uygulandı (9002=290)', so('c|9002|bakiye') === 29000 && await bakiye(B) === '475,290|1035|2', await bakiye(B));
  await kapat(A2, B); }

T('Z hiçbir cihazda sayfa hatası (yakalanmamış istisna) oluşmadı', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 5));
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
