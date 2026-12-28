// Test 107 — v261 HER ŞEYİ SIFIRLA (Bulut 2 açıkken; GERÇEK index.html, bellek sunucusu köprüsü, iki cihaz; sentetik veri).
// Korumalar (yönetici, yedek, kutu, "SİL", bekleyen işlem, çevrimdışı) · silme öbür cihaza geçer, sunucudaki stok / bakiye 0 · kalanlar (firma, hesap adı,
// lokasyon, gün sonu, kur) · yeni örnek veri tutarlı, sunucu denetimi uyuşmaz bulmaz · ikinci kez çalışır.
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
const kapat = async (...cs) => { for (const C of cs) { C.istemci.kapat(); await C.ctx.close().catch(() => {}); } };
const V = JSON.parse(veri()); Object.assign(V, { firma: 'Sentetik Firma', satislar: [{ id: 9301, tip: 'satis', mid: 9001, mus: 'Sentetik Müşteri A', lokId: 'L-ana', tarih: Date.now(), kalemler: [{ uid: 9201, urun: 'Sentetik Ürün', mik: 1, birim: 'adet', fiyat: 100 }], tutar: 100, odenen: 0, pb: 'TL' }],
  hareketler: [{ id: 9401, cariId: 9001, tip: 'tahsilat', tutar: 10, tarih: Date.now(), hesapId: 9101, yon: 'in' }], cekler: [{ id: 9501, tip: 'alinan', cariId: 9001, cari: 'A', tutar: 50, vade: Date.now(), durum: 'portfoyde' }],
  bekleyenPortal: [{ id: 9601, bulutId: 'bid-1', mus: 'A', mid: 9001, tarih: Date.now(), kalemler: [], tutar: 0 }], kuponlar: [{ kod: 'X', tip: 'yuzde', deger: 5 }], gunSonu: [{ id: 9701, gun: 1790000000000, key: 'hepsi', fark: 0 }] });
const A = await cihaz('A', { db: JSON.stringify(V) }); await sakin(A); const B = await cihaz('B', { lok: 'L-2' }); await sakin(A, B); await bekle(300);
await A.p.evaluate(() => { window.__t = []; const t = window.toast; window.toast = function (m) { window.__t.push(String(m)); return t.apply(this, arguments); }; window.__yedek = 0; const y = window.yedekAl; window.yedekAl = () => { window.__yedek++; return y(); }; });
const IS = ['urunler', 'hammadde', 'cariler', 'satislar', 'musSiparis', 'bekleyenPortal', 'hareketler', 'cekler', 'isemirleri', 'kuponlar'];
const say = (C) => C.p.evaluate((L) => Object.fromEntries(L.map(k => [k, (db[k] || []).length])), IS);
const once = JSON.stringify(await say(A)), sonT = () => A.p.evaluate(() => window.__t[window.__t.length - 1] || '');

// ---- korumalar ----
const satir = async (C) => C.p.evaluate(() => { go('ayarlar'); return document.getElementById('app').innerHTML.includes('sifirlaAc()'); });
const yon = await satir(A); await A.p.evaluate(() => { bulutKul = { rol: 'ortak', onay: true }; }); const ort = await satir(A); await A.p.evaluate(() => sifirlaAc()); const t1 = await sonT(); await A.p.evaluate(() => { bulutKul = { rol: 'admin' }; });
T('K1 satır yalnız yöneticide; ortak doğrudan çağırsa da açılmaz', yon && !ort && /Yalnız yönetici/.test(t1), { yon, ort, t1 });
await A.p.evaluate(() => { sifirlaAc(); sifirlaOnay(); }); const t2 = await sonT();
await A.p.evaluate(() => { sifirlaYedek(); sifirlaOnay(); }); const t3 = await sonT();
T('K2 yedek indirilmeden ve "indi" kutusu işaretlenmeden onaya geçilmez', /Önce yedeği/.test(t2) && /işaretleyin/.test(t3) && await A.p.evaluate(() => window.__yedek === 1 && !document.getElementById('kk-txt')), { t2, t3 });
await A.p.evaluate(() => { $('sf-indi').checked = true; sifirlaOnay(); kritikOnayla(); }); const t4 = await sonT();
T('K3 "SİL" yazılmadan silinmez; vazgeçince veri aynı', /SİL yazın/.test(t4) && await A.p.evaluate(() => { kritikVazgec(); return true; }) && JSON.stringify(await say(A)) === once, t4);
A.istemci.agKes(); await A.p.evaluate(() => { window.__b2Baglanti(false); sifirlaAc(); }); const t5 = await sonT(); A.istemci.agAc(); await A.p.evaluate(() => window.__b2Baglanti(true));
T('K4 çevrimdışıyken açılmaz', /İnternet yok/.test(t5), t5);

// ---- silme (örnek veri olmadan) ----
const calistir = async (ornek) => { await A.p.evaluate((o) => { sifirlaAc(); sifirlaYedek(); $('sf-indi').checked = true; $('sf-ornek').checked = o; sifirlaOnay(); $('kk-txt').value = 'SİL'; kritikOnayla(); }, ornek);
  await A.p.waitForFunction(() => /Sıfırlandı|tamamlanmadı|yarıda/.test(document.getElementById('mT').textContent), null, { timeout: 60000 }); await sakin(A, B); await bekle(500); return A.p.evaluate(() => document.getElementById('mT').textContent + ' | ' + document.getElementById('mB').innerText); };
const n0 = A.ops.length, m1 = await calistir(false), a1 = await say(A), b1 = await say(B);
T('S1 bütün iş kayıtları iki cihazdan da silindi', /✅/.test(m1) && Object.values(a1).every(x => x === 0) && Object.values(b1).every(x => x === 0), { m1, a1, b1 });
T('S2 sunucuda bütün stok ve bakiyeler 0', Object.keys(sunucu.ozetNesne()).length === 0, sunucu.ozetNesne());
const kalan = (C) => C.p.evaluate(() => ({ firma: db.firma, hesap: db.hesaplar.map(h => h.ad + ':' + h.bakiye).sort().join(), lok: db.lokasyonlar.length, gs: db.gunSonu.length, islenen: db.islenenSiparis.includes('bid-1') }));
const ka = await kalan(A), kb = await kalan(B);
T('S3 firma, hesap adları (bakiye 0), lokasyonlar, gün sonu kalır; bekleyen sipariş bir daha gelmez', ka.firma === 'Sentetik Firma' && ka.hesap === 'Banka:0,Nakit Kasa:0,Nakit L2:0' && ka.lok === 3 && ka.gs === 1 && ka.islenen && JSON.stringify(ka) === JSON.stringify(kb), { ka, kb });

// ---- örnek veriyle yeniden ----
const m2 = await calistir(true), a2 = await say(A), b2 = await say(B);
T('O1 ikinci kez çalışır; yeni örnek veri iki cihazda da aynı', /✅/.test(m2) && a2.urunler === 4 && a2.satislar === 4 && a2.cekler === 1 && a2.isemirleri === 1 && JSON.stringify(a2) === JSON.stringify(b2), { m2, a2, b2 });
const tut = await A.p.evaluate(() => { const net = (id) => db.hareketler.filter(h => h.hesapId === id).reduce((a, h) => a + (h.yon === 'in' ? 1 : -1) * h.tutar, 0), k = nakitKasaSec(magazaLokId(), 'TL');
  const cariYanlis = db.cariler.filter(c => c.tip === 'musteri').filter(c => Math.abs(c.bakiye - db.satislar.filter(s => s.mid === c.id).reduce((a, s) => a + s.tutar - s.odenen, 0)) > 0.01).map(c => c.ad);
  const eksi = db.urunler.filter(u => u.renkler.some(r => Object.values(r.loklar).some(v => v < 0))).length; return { kasa: k.bakiye, bek: 75000 + net(k.id), cariYanlis, eksi, depo: db.urunler[0].renkler[0].loklar['L-dep'], mag: db.urunler[0].renkler[0].loklar['L-ana'], tel: db.cariler.every(c => c.tel.startsWith('0500 000')) }; });
T('O2 örnek veride kasa = açılış + hareketler, müşteri borcu = satış − ödenen, stok satış kadar düştü ve eksi yok, telefonlar gerçek değil', tut.kasa === tut.bek && !tut.cariYanlis.length && !tut.eksi && tut.mag === 36 && tut.depo === 60 && tut.tel, tut);
const uy = A.ops.slice(n0).map(op => ({ ad: op.aciklama, r: denetle(op, op.kayitlar, { urun: (id) => { const x = sunucu.kayit.get('urunler\u0000' + id); return x && x.j ? JSON.parse(x.j) : null; }, cari: (id) => { const x = sunucu.kayit.get('cariler\u0000' + id); return x && x.j ? JSON.parse(x.j) : null; } }) })).filter(x => x.r.sonuc === 'uyusmaz');
const d = await durum(A), dog = await A.p.evaluate(async () => (await _b2.m.dogrulaSunucu(_b2.C.dogrula)).tamam);
T('O3 sunucu denetimi hiçbir işlemi uyuşmaz bulmaz; reddedilen yok; işlem defteri = bakiyeler', !uy.length && !d.b && !d.r && !d.h && dog, { uy: uy.map(x => [x.ad, x.r.bulgu.slice(0, 3)]), d, dog });
const ek = await A.p.evaluate(() => { const h = []; for (const v of ['panel', 'satis', 'stok', 'envanter', 'cari', 'kasa', 'cek', 'uretim', 'portal', 'rapor', 'ayarlar']) { try { go(v); } catch (e) { h.push(v + ': ' + e.message); } } try { satisFis(db.satislar[0].id); uretimDetay(db.isemirleri[0].id); urunDetay(db.urunler[0].id); closeM(); } catch (e) { h.push(e.message); } return h; });
T('O4 örnek veriyle bütün ekranlar açılır, sayfa hatası yok', !ek.length && !SAYFA_HATA.length, { ek, SAYFA_HATA });
await kapat(A, B); await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
