// Test 42 — BULUT 2 · SUNUCU DENETİMİ (js/bulut2/denetim.mjs — Cloud Functions'taki denetçinin AYNI kodu) gerçek uygulama işlemleriyle.
// GERÇEK index.html (tek cihaz, bellek sunucusu köprüsü) gerçek ekran fonksiyonlarıyla işlem üretir; her işlem buluta giderken yakalanır ve
// denetlenir: tahsilat (nakit, kesikli, çek), satış (kısmi nakit ödemeli), alım, çek tahsil, çek ciro, transfer çıkışı + teslimi.
// Beklenen: hepsi "tamam" (beklenen etki = bildirilen etki). Ardından işlemler BOZULUR (kötü niyetli istemci) → "uyusmaz" yakalanmalı.
// Ayrıca uygulama tarafında tür bağlamı: her işlemin TÜRÜ doğru (genel değil).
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
  d.lokasyonlar = [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }, { id: 'L-dep', ad: 'Depo', tip: 'depo' }];
  d.urunler = [{ id: 9201, ad: 'Sentetik Ürün', kod: 'SNT41', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 10, loklar: { 'L-ana': 10, 'L-dep': 0 },
    renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '8690000000017', rid: 'r_d4141414-4141-4414-8414-414141414141', stok: 10, loklar: { 'L-ana': 10, 'L-dep': 0 } }], _m: 1790000000000 }];
  d.cariler = [{ id: 9001, ad: 'Sentetik Müşteri A', tip: 'musteri', bakiye: 500 }, { id: 9002, ad: 'Sentetik Müşteri B', tip: 'musteri', bakiye: 300 }, { id: 9003, ad: 'Sentetik Tedarikçi', tip: 'tedarikci', bakiye: 2000 }];
  d.hesaplar = [{ id: 9101, ad: 'Nakit Kasa', tur: 'nakit', lokId: 'L-ana', bakiye: 1000 }, { id: 9102, ad: 'Banka', tur: 'banka', lokId: 'L-ana', bakiye: 5000 }];
  d.ornek = false; d._tomb = {}; d.kurTarih = Date.now(); d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000 }; return JSON.stringify(d); }

// ---- köprü: sayfa ↔ Node bellek sunucusu ----
const SAYFA_ADAPTOR = (kul) => { window.__b2TestKul = kul; window.__b2Kuyruk = Promise.resolve();
  window.__b2TestAdaptor = () => ({ tur: 'kopru',
    uygula: (op) => window.__b2Kopru('uygula', JSON.stringify(op)), varMi: (id) => window.__b2Kopru('varMi', id), bosMu: () => window.__b2Kopru('bosMu'),
    yazimlariBekle: () => window.__b2Kopru('yazimlariBekle'), islemleriOku: () => window.__b2Kopru('islemleriOku'), ozetOku: () => window.__b2Kopru('ozetOku'),
    dinle(alanlar, cb, hataCb, bCb) { window.__b2Gelen = cb; window.__b2Baglanti = bCb; window.__b2Kopru('dinle', JSON.stringify(alanlar)); return () => { window.__b2Gelen = null; }; } }); };
let sunucu = bellekSunucu(); const SAYFA_HATA = [];
async function cihaz(ad, { ctx = null, db = null } = {}) {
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


const kayitBul = (L, id) => { const x = sunucu.kayit.get(L + '\u0000' + String(id)); return x && x.j ? JSON.parse(x.j) : null; };
const den = (op) => denetle(op, op.kayitlar, { urun: (id) => kayitBul('urunler', id), cari: (id) => kayitBul('cariler', id) });
sunucu = bellekSunucu(); const A = await cihaz('A', { db: veri() }); await sakin(A); const n0 = A.ops.length;
const son = () => A.ops[A.ops.length - 1];
const adim = async (ad, f, turBek, kontrolBek) => { const n = A.ops.length; await f(); await sakin(A); const yeni = A.ops.slice(n);
  const op = yeni.find(o => o.tur === turBek) || yeni[yeni.length - 1]; const r = op ? den(op) : null;
  T(`D ${ad}: işlem türü "${turBek}", denetim TAMAM (${kontrolBek.join(' + ')})`, op && op.tur === turBek && r.sonuc === 'tamam' && kontrolBek.every(k => r.kontrol.some(x => x.startsWith(k))), { tur: op && op.tur, r, n: yeni.length });
  return op; };
const ops = {};
ops.tahsilat = await adim('nakit tahsilat (kaydetOdeme)', () => A.p.evaluate(() => { formOdeme(9001); $('o-t').value = '50'; $('o-tur').value = 'Nakit'; $('o-hesap').value = '9101'; kaydetOdeme(9001); }), 'tahsilat', ['K1', 'K2']);
ops.kesik = await adim('kesikli tahsilat', () => A.p.evaluate(() => { formOdeme(9002); $('o-t').value = '40.25'; $('o-kesik').value = '9.75'; $('o-tur').value = 'Nakit'; $('o-hesap').value = '9101'; kaydetOdeme(9002); }), 'tahsilat', ['K1', 'K2']);
ops.cek = await adim('çekle tahsilat (kasasız)', () => A.p.evaluate(() => { formOdeme(9001); $('o-t').value = '120'; $('o-tur').value = 'Çek'; kaydetOdeme(9001); }), 'tahsilatCek', ['K2']);
ops.satis = await adim('kısmi nakit ödemeli satış (applySatis)', () => A.p.evaluate(() => { const u = db.urunler[0], r = u.renkler[0];
  const s = { id: nid('s'), tip: 'satis', lokId: 'L-ana', mid: 9001, mus: cari(9001).ad, kalemler: [{ uid: u.id, urun: u.ad, mik: 3, birim: 'adet', fiyat: 100, renkler: [{ ad: r.ad, mik: 3 }] }], tutar: 300, odenen: 100, pb: 'TL', satisKur: 1, durum: 'tamam', tarih: Date.now(), odemeler: [{ tur: 'Nakit', tutar: 100, pb: 'TL' }] };
  db.satislar.push(s); applySatis(s); b2Etiket({ tur: 'satis', aciklama: 'test satış' }); save(); }), 'satis', ['K1', 'K2', 'K3']);
ops.alim = await adim('tedarikçiden alım (kaydetAlim)', () => A.p.evaluate(() => { formAlim(9003); $('al-ad').value = 'Kumaş'; $('al-adet').value = '10'; $('al-fiyat').value = '25'; $('al-pb').value = 'TL'; kaydetAlim(9003); }), 'alim', ['K2']);
const cekId = await A.p.evaluate(() => db.cekler.find(c => c.tip === 'alinan' && c.durum === 'portfoyde').id);
ops.cekTahsil = await adim('çek tahsil (cekTahsil)', () => A.p.evaluate((id) => { db.cekler.find(c => c.id === id).hesapId = 9102; cekTahsil(id); }, cekId), 'cekTahsil', ['K1']);
await A.p.evaluate(() => { formOdeme(9002); $('o-t').value = '80'; $('o-tur').value = 'Çek'; kaydetOdeme(9002); }); await sakin(A);
const cek2 = await A.p.evaluate(() => db.cekler.find(c => c.tip === 'alinan' && c.durum === 'portfoyde').id);
ops.ciro = await adim('çek cirosu tedarikçiye (cekCiroKaydet)', () => A.p.evaluate((id) => { cekCiro(id); $('ci-cari').value = '9003'; cekCiroKaydet(id); }, cek2), 'cekCiro', ['K2']);
ops.transfer = await adim('transfer çıkışı (transferForm + transferKaydet)', () => A.p.evaluate(() => { transferForm(); trSatirEkle(9201, 'Sentetik Ürün', 'Siyah', 2); $('tr-from').value = 'L-ana'; $('tr-to').value = 'L-dep'; transferKaydet(); }), 'transfer', ['K3']);
const tid = await A.p.evaluate(() => db.transferler[0].id);
ops.teslim = await adim('transfer teslimi (transferTeslim)', () => A.p.evaluate((id) => transferTeslim(id), tid), 'transfer', ['K3']);
const ozet = sunucu.ozetNesne();
T('D bulut özetleri işlemlerle tutarlı: 9001 = 500−50−120+200 = 530; tedarikçi 2000+250−80 = 2170; nakit kasa 1000+50+40.25+100 = 1190.25; banka 5000+120 = 5120; L-ana 10−3−2 = 5; L-dep 2',
  ozet['c|9001|bakiye'] === 53000 && ozet['c|9003|bakiye'] === 217000 && ozet['h|9101|bakiye'] === 119025 && ozet['h|9102|bakiye'] === 512000 && ozet[RIDK + 'L-ana'] === 5000 && ozet[RIDK + 'L-dep'] === 2000, ozet);

// ---- kötü niyetli istemci: işlemler bozulur, denetim yakalamalı ----
const boz = (op, f) => { const o = JSON.parse(JSON.stringify(op)); f(o); o.anahtarlar = Object.keys(o.etki); return den(o); };
const r1 = boz(ops.tahsilat, o => { o.etki['h|9101|bakiye'] = 9000; });
T('B1 tahsilatta kasaya hareketten FAZLA para yazılırsa → uyusmaz (K1)', r1.sonuc === 'uyusmaz' && r1.bulgu.some(b => b.kontrol.startsWith('K1')), r1);
const r2 = boz(ops.tahsilat, o => { o.etki['c|9001|bakiye'] = -500000; });
T('B2 tahsilatta cari borcu hareketten fazla düşülürse → uyusmaz (K2)', r2.sonuc === 'uyusmaz' && r2.bulgu.some(b => b.kontrol.startsWith('K2')), r2);
const r3 = boz(ops.satis, o => { delete o.etki[RIDK + 'L-ana']; });
T('B3 satışta stok düşülmezse → uyusmaz (K3)', r3.sonuc === 'uyusmaz' && r3.bulgu.some(b => b.kontrol.startsWith('K3')), r3);
const r4 = boz(ops.satis, o => { o.etki['c|9001|bakiye'] = 1; });
T('B4 satışta cariye satış tutarından az yazılırsa (300−100 yerine 0,01) → uyusmaz (K2)', r4.sonuc === 'uyusmaz' && r4.bulgu.some(b => b.kontrol.startsWith('K2')), r4);
const r5 = boz(ops.satis, o => { o.kayitlar.find(x => x.L === 'satislar').j = o.kayitlar.find(x => x.L === 'satislar').j.replace('"tutar":300', '"tutar":30'); });
T('B5 satış kaydındaki tutar değiştirilip etki bırakılırsa → uyusmaz', r5.sonuc === 'uyusmaz', r5);
const r6 = boz(ops.transfer, o => { o.etki[RIDK + 'L-ana'] = -100; });
T('B6 transfer çıkışında kalemden farklı stok düşümü → uyusmaz (K3)', r6.sonuc === 'uyusmaz', r6);
const r7 = boz(ops.transfer, o => { o.etki['h|9101|bakiye'] = 100000; });
T('B7 transfer işlemine kasa girişi eklenirse → uyusmaz (K1/K4)', r7.sonuc === 'uyusmaz' && r7.bulgu.some(b => /K1|K4/.test(b.kontrol)), r7);
const r8 = boz(ops.cekTahsil, o => { o.etki['c|9001|bakiye'] = -100; });
T('B8 çek tahsiline (kur farkı olmadan) cari etkisi eklenirse → uyusmaz (K2b)', r8.sonuc === 'uyusmaz' && r8.bulgu.some(b => b.kontrol.startsWith('K2b')), r8);
const r9 = den({ id: 'x', tur: 'uretim', etki: { 'h|9101|bakiye': -5000, 'm|7001|-|-': -1000 }, kayitlar: [] });
T('B9 üretim işlemi kasaya dokunursa → uyusmaz (K4 tür sınırı)', r9.sonuc === 'uyusmaz' && r9.bulgu.some(b => b.kontrol === 'K4 tür sınırı'), r9);
T('Z sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 5));
await kapat(A); await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
