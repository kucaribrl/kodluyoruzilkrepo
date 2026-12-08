// Test 44 — BULUT 2 · BÜYÜK VERİ PERFORMANSI ve FIREBASE MALİYETİ (GERÇEK index.html, bellek sunucusu köprüsü).
// Veri: 2000 ürün × 2 renk × 3 lokasyon (12000 stok özeti) + 10000 hareket + 4000 satış (sentetik).
// Ölçülen: (1) save() süresi — Bulut 2 açık (fark yakalama dahil) ↔ kapalı (aynı veri); (2) işlem başına Firestore YAZIM sayısı ve
// boyutu (tahsilat, satış, transfer) ↔ eski mimarinin aynı işlemde yazdığı bütün belge boyutu; (3) okuma: katılım (sayfalı) ve yeniden
// açılışta yalnız aradaki değişikliğin okunması. Sınırlar cömerttir (CI makinesi yavaş olabilir); asıl değerler BİLGİ satırlarında.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { bellekSunucu } from '../js/bulut2/bellek-sunucu.mjs';
import { denetle } from '../js/bulut2/denetim.mjs';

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




const veriBuyuk = () => { const d = JSON.parse(veri()); const rid = (i, j) => `r_${String(i).padStart(8, '0')}-0000-4000-8000-${String(j).padStart(12, '0')}`;
  for (let i = 0; i < 2000; i++) d.urunler.push({ id: 20000 + i, ad: 'Ürün ' + i, kod: 'K' + i, kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 5, loklar: { 'L-ana': 5, 'L-2': 3, 'L-dep': 9 },
    renkler: [{ ad: 'R1', hex: '#111111', rid: rid(i, 1), stok: 3, loklar: { 'L-ana': 3, 'L-2': 1, 'L-dep': 5 } }, { ad: 'R2', hex: '#222222', rid: rid(i, 2), stok: 2, loklar: { 'L-ana': 2, 'L-2': 2, 'L-dep': 4 } }], _m: 1790000000000 });
  for (let i = 0; i < 10000; i++) d.hareketler.push({ id: 'hb' + i, cariId: 9001 + (i % 2), tip: 'tahsilat', tutar: 1, tarih: 1790000000000 + i, hesapId: 9101, yon: 'in' });
  for (let i = 0; i < 4000; i++) d.satislar.push({ id: 'sb' + i, tip: 'satis', lokId: 'L-ana', mid: 9001, mus: 'Sentetik Müşteri A', kalemler: [{ uid: 20000 + (i % 2000), urun: 'Ürün', mik: 1, birim: 'adet', fiyat: 100, renkler: [{ ad: 'R1', mik: 1 }] }], tutar: 100, odenen: 100, pb: 'TL', satisKur: 1, durum: 'tamam', tarih: 1790000000000 + i });
  return JSON.stringify(d); };
const ortanca = (a) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
const saveOlc = (C, n = 10) => C.p.evaluate((n) => { const t = []; for (let i = 0; i < n; i++) { const c = db.cariler[0]; c.not = 'ölçüm ' + i + ' ' + Math.random(); const s = performance.now(); save(); t.push(performance.now() - s); } return t; }, n);
const BILGI = [];
// (1) kapalı (temel): aynı veri, Bulut 2 YOK
{ const c = await br.newContext({ serviceWorkers: 'block' }); await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  const h = await c.newPage(); await h.goto(U + '/hazirla'); const v = veriBuyuk(); await h.evaluate(([KEY, v]) => { localStorage.clear(); localStorage.setItem(KEY, v); }, [KEY, v]); await h.close();
  const p = await c.newPage(); await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam', null, { timeout: 60000 });
  const t = await p.evaluate(() => { const t = []; for (let i = 0; i < 10; i++) { db.cariler[0].not = 'ö' + i; const s = performance.now(); save(); t.push(performance.now() - s); } return t; });
  BILGI.push(`save() Bulut 2 KAPALI: ortanca ${ortanca(t).toFixed(1)} ms (veri ${(v.length / 1048576).toFixed(1)} MB)`); globalThis.__temel = ortanca(t); await c.close(); }
// (2) açık
sunucu = bellekSunucu();
const t0 = Date.now(); const A = await cihaz('A', { db: veriBuyuk(), rol: 'admin', lok: 'L-ana', no: 11 }); await sakin(A); const yukleSure = Date.now() - t0;
const ilk = A.ops.filter(o => /ilk yükleme/.test(o.aciklama || ''));
BILGI.push(`ilk yükleme: ${ilk.length} işlem (≤400 yazım/işlem), ${sunucu.kayit.size} kayıt + ${sunucu.ozet.size} özet belgesi, ${(yukleSure / 1000).toFixed(1)} sn`);
const ts = await saveOlc(A, 10); await sakin(A);
BILGI.push(`save() Bulut 2 AÇIK (fark yakalama dahil): ortanca ${ortanca(ts).toFixed(1)} ms (kapalı ${globalThis.__temel.toFixed(1)} ms)`);
T('P1 büyük veride (2000 ürün, 12000 stok özeti, 14000 kayıt) Bulut 2 save() ortancası < 250 ms ve kapalıya göre ek süre < 3 kat', ortanca(ts) < 250 && ortanca(ts) < 3 * globalThis.__temel + 30, { ts, temel: globalThis.__temel });
// (3) işlem başına yazım ve eski mimariyle karşılaştırma
const olc = async (ad, f) => { const n = A.ops.length; await f(); await sakin(A); const yeni = A.ops.slice(n);
  const yaz = yeni.reduce((a, o) => a + 1 + Object.keys(o.etki).length + o.kayitlar.length + o.skalerler.length, 0), bayt = yeni.reduce((a, o) => a + JSON.stringify(o).length, 0);
  return { ad, islem: yeni.length, yaz, bayt }; };
/* eski mimari (v209'da kaldırıldı) her değişiklikte domen belgesinin TAMAMINI yazardı: aynı alan listesinden (CANLI_DOMEN) hesaplanır */
const eskiBayt = (domenler) => A.p.evaluate((dm) => dm.reduce((a, d) => { const o = {}; CANLI_DOMEN[d].forEach(k => { if (db[k] !== undefined) o[k] = db[k]; }); return a + JSON.stringify(o).length; }, 0), domenler);
const m1 = await olc('tahsilat', () => A.p.evaluate(() => { formOdeme(9001); $('o-t').value = '50'; $('o-tur').value = 'Nakit'; $('o-hesap').value = '9101'; kaydetOdeme(9001); }));
const m2 = await olc('satış', () => A.p.evaluate(() => { const u = db.urunler[5], r = u.renkler[0]; const s = { id: nid('s'), tip: 'satis', lokId: 'L-ana', mid: 9001, mus: 'x', kalemler: [{ uid: u.id, urun: u.ad, mik: 1, birim: 'adet', fiyat: 100, renkler: [{ ad: r.ad, mik: 1 }] }], tutar: 100, odenen: 0, pb: 'TL', satisKur: 1, durum: 'tamam', tarih: Date.now() }; db.satislar.push(s); applySatis(s); b2Etiket({ tur: 'satis' }); save(); }));
const m3 = await olc('transfer', () => A.p.evaluate(() => { transferForm(); trSatirEkle(20005, 'Ürün 5', 'R1', 1); $('tr-from').value = 'L-ana'; $('tr-to').value = 'L-2'; transferKaydet(); }));
const eski = { tahsilat: await eskiBayt(['cari', 'kasa']), 'satış': await eskiBayt(['satis', 'stok', 'cari']), transfer: await eskiBayt(['stok']) };
for (const m of [m1, m2, m3]) BILGI.push(`${m.ad}: ${m.islem} işlem, ${m.yaz} belge yazımı, ${(m.bayt / 1024).toFixed(1)} KB · eski mimari aynı işlemde ${(eski[m.ad] / 1048576).toFixed(2)} MB (bütün domen belgeleri)`);
T('P2 tahsilat ≤ 5, satış ≤ 7, transfer ≤ 5 belge yazımı ve her biri < 20 KB (eski mimaride MB düzeyi)', m1.yaz <= 5 && m2.yaz <= 7 && m3.yaz <= 5 && [m1, m2, m3].every(m => m.bayt < 20480), [m1, m2, m3]);
// (4) okuma: katılım (sayfalı) ve yeniden açılış
const t1 = Date.now(); const B = await cihaz('B', { rol: 'admin', lok: 'L-2', no: 22 }); await sakin(A, B);
for (let i = 0; i < 100; i++) { if (await B.p.evaluate(() => db.urunler.length === 2001 && db.hareketler.length >= 10001)) break; await bekle(200); }
const katil = Date.now() - t1; BILGI.push(`yeni cihaz katılımı (14000+ kayıt, 12000+ özet): ${(katil / 1000).toFixed(1)} sn`);
T('P3 yeni cihaz bütün veriyi aldı', await B.p.evaluate(() => db.urunler.length === 2001 && db.hareketler.length >= 10001 && db.urunler[1999].renkler[1].loklar['L-dep'] === 4));
await A.p.evaluate(() => { db.cariler[1].not = 'kapalıyken değişti'; save(); }); await sakin(A);
// B sayfası kapanır, aynı profil yeniden açılır: dinleyici yalnız SON görülen zamandan sonrasını ister (bellek sunucusunda sürüm sayacı)
const ctxB = B.ctx; await B.p.close(); B.istemci.kapat(); const once = sunucu.surum;
const B2 = await cihaz('B', { ctx: ctxB, rol: 'admin', lok: 'L-2' }); await sakin(B2);
BILGI.push(`yeniden açılış: taban ve kuyruk yerelde kalıcı → katılım TEKRARLANMAZ (mod ${B2.r.mod})`);
T('P4 yeniden açılışta katılım tekrarlanmaz (kalıcı taban), kapalıyken gelen değişiklik alınır', B2.r.mod === 'otomatik' && await B2.p.evaluate(() => db.cariler[1].not === 'kapalıyken değişti'), B2.r);
T('P5 büyük veride yazım/okuma sonrası hareket ↔ özet doğrulaması tamam', (await import('../js/bulut2/cekirdek.mjs')).dogrula([...sunucu.islemler.values()], sunucu.ozetNesne()).tamam);
for (const b of BILGI) console.log('BİLGİ ' + b);
T('Z sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 5));
await kapat(A, B2); await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
