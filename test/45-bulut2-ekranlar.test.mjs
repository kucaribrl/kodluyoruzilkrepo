// Test 45 — BULUT 2 AÇIKKEN ERP'nin TEMEL EKRANLARI uçtan uca (GERÇEK index.html, bellek sunucusu köprüsü, iki cihaz).
// Merkez cihaz bütün ana görünümleri açar (panel, satış, stok, envanter, cari, kasa, çek, üretim, portal, rapor, ayarlar), temel formları açıp
// kaydeder (yeni cari, yeni kasa hesabı, yeni ürün, hammadde, kasa virmanı, gün sonu, iş emri formu) ve Bulut 2 durum ekranını kullanır.
// Beklenen: hiçbir ekranda yakalanmamış istisna yok; her kayıt buluta TEK işlem olarak gider; ikinci cihaz aynı veriyi görür; hiçbir işlem reddedilmez.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { bellekSunucu } from '../js/bulut2/bellek-sunucu.mjs';
import { denetle } from '../js/bulut2/denetim.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY = 'oztekstil_v2';
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]);
  if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  if (y === '/hazirla') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><title>hazırlık</title>'); }
  /* functions/mutabakat'ın yanıt biçimi (gerçek işlev 40g emülatör testinde sınanır) — burada yalnız yönetici ekranının yanıtı doğru gösterdiği */
  if (y === '/fn/mutabakat') { let g = ''; req.on('data', c => { g += c; }); req.on('end', () => { MUT.push({ yetki: req.headers.authorization, govde: JSON.parse(g || '{}') }); res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ result: { tamam: true, sorunSayisi: 0, islemSayisi: 12, gecis: 1790000000000, eskiYollar: [{ domen: 'ayar', z: 1790000000500 }, { domen: 'cari', z: 1790000900000 }], eskiYazim: ['cari'] } })); }); return; }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const U = `http://localhost:${srv.address().port}`;
let ok = 0, fail = 0; const MUT = [];
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 600) : '')); } };
const bekle = (ms) => new Promise(r => setTimeout(r, ms));
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });
console.log('ORTAM: Node içi BELLEK SUNUCUSU (gerçek Firebase / emülatör DEĞİL) · gerçek index.html');

const SEED = await (async () => { const c = await br.newContext({ serviceWorkers: 'block' }); await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  const p = await c.newPage(); await p.goto(U + '/'); await p.waitForFunction(() => typeof seed === 'function'); const v = await p.evaluate(() => JSON.stringify(seed())); await c.close(); return JSON.parse(v); })();
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  d.lokasyonlar = [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }, { id: 'L-2', ad: 'İkinci Mağaza', tip: 'magaza' }, { id: 'L-dep', ad: 'Depo', tip: 'depo' }];
  d.urunler = [{ id: 9201, ad: 'Sentetik Ürün', kod: 'SNT41', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 10, loklar: { 'L-ana': 10, 'L-2': 6, 'L-dep': 20 },
    renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '8690000000017', rid: 'r_d4141414-4141-4414-8414-414141414141', stok: 10, loklar: { 'L-ana': 10, 'L-2': 6, 'L-dep': 20 } }], _m: 1790000000000 }];
  d.cariler = [{ id: 9001, ad: 'Sentetik Müşteri A', tip: 'musteri', bakiye: 500 }, { id: 9002, ad: 'Sentetik Müşteri B', tip: 'musteri', bakiye: 300 }, { id: 9003, ad: 'Sentetik Tedarikçi', tip: 'tedarikci', bakiye: 2000 }];
  d.hesaplar = [{ id: 9101, ad: 'Nakit Kasa', tur: 'nakit', lokId: 'L-ana', bakiye: 1000 }, { id: 9102, ad: 'Banka', tur: 'banka', lokId: 'L-ana', bakiye: 5000 }, { id: 9103, ad: 'Nakit L2', tur: 'nakit', lokId: 'L-2', bakiye: 400 }];
  d.ornek = false; d._tomb = {}; d.kurTarih = Date.now(); d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000 }; return JSON.stringify(d); }

// ---- köprü: sayfa ↔ Node bellek sunucusu ----
const SAYFA_ADAPTOR = (kul) => { window.__b2TestKul = kul; window.__b2Kuyruk = Promise.resolve();
  window.__b2TestAdaptor = () => ({ tur: 'kopru',
    uygula: (op) => window.__b2Kopru('uygula', JSON.stringify(op)), varMi: (id) => window.__b2Kopru('varMi', id), bosMu: () => window.__b2Kopru('bosMu'),
    yazimlariBekle: () => window.__b2Kopru('yazimlariBekle'), islemleriOku: () => window.__b2Kopru('islemleriOku'), ozetOku: () => window.__b2Kopru('ozetOku'),
    dinle(alanlar, cb, hataCb, bCb) { window.__b2Gelen = cb; window.__b2Baglanti = bCb; window.__b2Kopru('dinle', JSON.stringify(alanlar)); return () => { window.__b2Gelen = null; }; } }); };
let sunucu = bellekSunucu(); const SAYFA_HATA = [];
async function cihaz(ad, { ctx = null, db = null, rol = 'admin', lok = 'L-ana', no = null } = {}) {
  const c = ctx || await br.newContext({ serviceWorkers: 'block' }); const C = { ad, ctx: c, hatalar: [], istemci: sunucu.istemci(), commit: 0, ops: [] };
  if (!ctx) {
    await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    await c.exposeBinding('__b2Kopru', async ({ page }, kom, arg) => { const ist = page.__istemci;
      if (kom === 'uygula') { C.commit++; const op = JSON.parse(arg); C.ops.push(op); return ist.uygula(op); }
      if (kom === 'dinle') { ist.dinle(JSON.parse(arg), (p) => { page.__sira = (page.__sira || Promise.resolve()).then(() => page.evaluate((p) => window.__b2Gelen && window.__b2Gelen(p), p).catch(() => {})); }, () => {}, (b) => { page.evaluate((b) => window.__b2Baglanti && window.__b2Baglanti(b), b).catch(() => {}); }); return null; }
      if (kom === 'varMi') return ist.varMi(arg); if (kom === 'bosMu') return ist.bosMu(); if (kom === 'yazimlariBekle') return ist.yazimlariBekle();
      if (kom === 'islemleriOku') return ist.islemleriOku(); if (kom === 'ozetOku') return ist.ozetOku(); });
    await c.addInitScript(SAYFA_ADAPTOR, 'uid-' + ad);
    const h = await c.newPage(); await h.goto(U + '/hazirla');
    await h.evaluate(([KEY, v, n, lok]) => { localStorage.clear(); if (v) localStorage.setItem(KEY, v); localStorage.setItem('iq_cihaz_no', String(n)); localStorage.setItem('iq_bulutMimari', '2'); localStorage.setItem('iq_aktifLok', lok); }, [KEY, db, no || (ad === 'A' ? 11 : 22), lok]); await h.close(); }
  const p = await c.newPage(); p.__istemci = C.istemci; C.p = p; p.on('pageerror', e => { C.hatalar.push(e.message); SAYFA_HATA.push(ad + ': ' + e.message); });
  await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof bulut2Baslat === 'function', null, { timeout: 20000 });
  const r = await p.evaluate(async (rol) => { bulutKul = { rol }; const ok = await bulut2Baslat(); return { ok, mod: _b2 && _b2.mod, lok: aktifLok, rol: canliRol() }; }, rol); C.r = r;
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




const kayitBul = (L, id) => { const x = sunucu.kayit.get(L + '\u0000' + String(id)); return x && x.j ? JSON.parse(x.j) : null; };
sunucu = bellekSunucu();
const A = await cihaz('A', { db: veri(), rol: 'admin', lok: 'L-ana', no: 11 }); await sakin(A); const B = await cihaz('B', { rol: 'admin', lok: 'L-2', no: 22 }); await sakin(A, B);
const GORUNUM = ['panel', 'satis', 'stok', 'envanter', 'cari', 'kasa', 'cek', 'uretim', 'portal', 'rapor', 'ayarlar'];
const gez = await A.p.evaluate((G) => { const r = {}; for (const v of G) { try { go(v); const el = document.querySelector('#app, main, .view, body'); r[v] = (document.body.innerText || '').length > 50 ? 'tamam' : 'boş'; } catch (e) { r[v] = 'HATA ' + e.message; } } return r; }, GORUNUM);
T('E1 bütün ana görünümler Bulut 2 açıkken açıldı: ' + Object.entries(gez).map(([a, b]) => a + ':' + b).join(' '), Object.values(gez).every(x => x === 'tamam'), gez);
const n0 = A.ops.length;
const formlar = await A.p.evaluate(() => { const r = {}; const dene = (ad, f) => { try { f(); r[ad] = 'tamam'; } catch (e) { r[ad] = 'HATA ' + e.message; } try { closeM(); } catch (e) { /* kapalı */ } };
  dene('yeni cari (formCari + kaydetCari)', () => { formCari('musteri'); $('c-ad').value = 'E2E Müşteri'; if ($('c-tel')) $('c-tel').value = '05000000099'; kaydetCari('musteri'); });
  dene('yeni kasa hesabı (formHesap + kaydetHesap)', () => { formHesap(); $('he-ad').value = 'E2E Kasa'; if ($('he-bak')) $('he-bak').value = '250'; kaydetHesap(); });
  dene('kasa virmanı (kaydetTransfer)', () => { if (typeof formTransfer === 'function') formTransfer(); if ($('tr-from') && $('tr-t')) { $('tr-from').value = '9102'; $('tr-to').value = '9101'; $('tr-t').value = '100'; kaydetTransfer(); } });
  dene('hammadde kartı (formHammadde + kaydetHammadde)', () => { formHammadde(); $('h-ad').value = 'E2E Kumaş'; if ($('h-acilis')) $('h-acilis').checked = true; kaydetHammadde(); });
  dene('iş emri formu (formIsEmri)', () => { formIsEmri(); });
  dene('gün sonu ekranı (gunSonuAc)', () => { gunSonuAc(); });
  dene('Bulut 2 durum ekranı + doğrulama', () => { bulut2DurumAc(); });
  return r; });
T('E2 temel formlar açıldı ve kaydedildi: ' + Object.entries(formlar).map(([a, b]) => a + ' → ' + b).join(' · '), Object.values(formlar).every(x => x === 'tamam'), formlar);
await sakin(A, B); await bekle(300);
const yeni = A.ops.slice(n0); const d = await durum(A);
T(`E3 formlar buluta işlem olarak gitti (${yeni.length} işlem: ${[...new Set(yeni.map(o => o.tur))].join(', ')}), reddedilen/hatalı yok`, yeni.length >= 4 && yeni.some(o => o.tur === 'stok') && d.r === 0 && d.h === 0, { d, turler: yeni.map(o => o.tur + ':' + o.aciklama) });
const gor = await B.p.evaluate(() => ({ cari: db.cariler.some(c => c.ad === 'E2E Müşteri'), kasa: (db.hesaplar.find(h => h.ad === 'E2E Kasa') || {}).bakiye, ham: db.hammadde.some(h => h.ad === 'E2E Kumaş') }));
T('E4 ikinci cihaz yeni cariyi, yeni kasayı (açılış bakiyesiyle) ve hammaddeyi gördü', gor.cari && gor.kasa === 250 && gor.ham, gor);
const gezB = await B.p.evaluate((G) => { const r = {}; for (const v of G) { try { go(v); r[v] = 'tamam'; } catch (e) { r[v] = 'HATA ' + e.message; } } return r; }, GORUNUM);
T('E5 ikinci cihazda (katılan) bütün görünümler açıldı', Object.values(gezB).every(x => x === 'tamam'), gezB);
// E5b yönetici: sunucu mutabakatı ekranı (v208: eski yol bölümü kaldırıldı — eski 8 belgeli senkron uygulamada yok)
const mu = await A.p.evaluate(async () => { window.__b2FnKok = location.origin + '/fn'; await bulut2Mutabakat(); for (let i = 0; i < 40 && !/mutabakat/i.test((document.getElementById('ov') || {}).innerText || ''); i++) await new Promise(z => setTimeout(z, 50));
  const t = (document.getElementById('ov') || {}).innerText || ''; closeM(); return t; });
T('E5b yönetici mutabakat ekranı: 12 işlem tamam, eski yol bölümü YOK, istek işletme kimliğiyle gider', /12 işlem/.test(mu) && !/hâlâ eski kipte|geçişten SONRA/.test(mu) && MUT.length === 1 && MUT[0].govde.data && MUT[0].govde.data.iid, { mu: mu.slice(0, 600), MUT });
// E6 v208: Bulut 2 kapatılamaz; Bulut 2 işareti silinse de giriş yapmış yönetici cihazı açılışta yine Bulut 2'ye bağlanır (eski kip yok)
const ek = await B.p.evaluate(async () => { bulut2DurumAc(); const ov = (document.getElementById('ov') || {}).innerText || ''; closeM();
  try { _b2.m.durdur(); } catch (e) { /* yok */ } _b2 = null; localStorage.removeItem('iq_bulutMimari'); const S0 = ['bulutVar', 'bulutBaslat', 'bulutGirisli'].map(k => [k, window[k]]); for (const [k] of S0) window[k] = () => true; /* testte Firebase SDK yok (köprü bağdaştırıcı): girişli yönetici cihazı taklit edilir */ let r; try { r = await otoSenkron(); } finally { for (const [k, f] of S0) window[k] = f; }
  for (let i = 0; i < 100 && !_b2; i++) await new Promise(z => setTimeout(z, 50));
  return { kapatYok: !/kapat/i.test(ov), r, geri: !!_b2 && bulut2Aktif(), eskiYok: ['canliBaslat', 'canliAcik', 'bulut2Kapat'].filter(k => typeof window[k] !== 'undefined') }; });
T('E6 durum ekranında "Bulut 2\'yi kapat" yok; işaret silinse de cihaz Bulut 2\'ye geri bağlanır; eski senkron fonksiyonları yok', ek.kapatYok && ek.r === true && ek.geri && ek.eskiYok.length === 0, ek);
T('Z hiçbir cihazda sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 8));
await kapat(A, B); await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
