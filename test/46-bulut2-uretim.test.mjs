// Test 46 — BULUT 2 · ÜRETİM uçtan uca, iki cihaz + çevrimdışı (GERÇEK index.html, bellek sunucusu köprüsü).
// Cihazlar: A merkez (yönetici) · F fason takipçi. Akış: iş emri açılışı (kumaş tüketimi) → kesim durağı fason teslimi (gerçek durakTeslimAl +
// durakTeslimKaydet; fason borcu) → ütü teslimi → mamul depoya giriş (gerçek isEmriTamamlaGoster + isEmriStokla; stok giriş kaydı) → ayrı bir iş
// emrinin iptali (kumaş geri). Aynı teslim / aynı stoklama / aynı iptal İKİ cihazda çevrimdışı yapılır → BİR kez uygulanmalı.
// Her işlem sunucu denetiminden (denetim.mjs K5) geçer; bozulmuş üretim işlemleri (fazla mamul, hammadde artışı, fason olmayan cari) yakalanır.
// Not: iş emri kaydı, kumaş tüketimiyle birlikte doğrudan oluşturulur (test 11 / 16 gibi; kaydetIsEmri'nin çok adımlı formu atlanır).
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
  d.cariler = [{ id: 9001, ad: 'Sentetik Müşteri A', tip: 'musteri', bakiye: 500 }, { id: 9002, ad: 'Sentetik Müşteri B', tip: 'musteri', bakiye: 300 }, { id: 9003, ad: 'Sentetik Tedarikçi', tip: 'tedarikci', bakiye: 2000 }, { id: 9005, ad: 'Sentetik Fason Kesim', tip: 'fason', bakiye: 0 }, { id: 9006, ad: 'Sentetik Fason Ütü', tip: 'fason', bakiye: 0 }];
  d.hammadde = [{ id: 7001, ad: 'Sentetik Kumaş', kat: 'Kumaş', birim: 'kg', stok: 100, renkler: [], kritik: 0, alis: 50, pb: 'TL' }];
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
const den = (op) => denetle(op, op.kayitlar, { urun: (id) => kayitBul('urunler', id), cari: (id) => kayitBul('cariler', id) });
const isEmriAc = (C, id, kumas) => C.p.evaluate(([id, kumas]) => { const k = db.hammadde.find(h => h.id === 7001); k.stok = +(k.stok - kumas).toFixed(3);
  db.isemirleri.push({ id, urun: 'Sentetik Ürün', kod: 'SNT41', urunId: 9201, birim: 'adet', seriAdet: 1, hedef: 10, renkDagilim: [{ ad: 'Siyah', adet: 10 }], kumasId: 7001, kumasTukToplam: kumas, kumasDusenToplam: kumas,
    duraklar: [{ ad: 'Kesim', fasonId: 9005, ucret: 2, gonderilen: 10, gonderilenRenk: { Siyah: 10 }, gelen: 0, defolu: 0, durum: 'devam', borclandi: false }, { ad: 'Ütü', fasonId: 9006, ucret: 1, gonderilen: 0, gelen: 0, defolu: 0, durum: 'bekliyor', borclandi: false }],
    malzeme: [], durum: 'devam', tarih: Date.now() });
  b2Etiket({ tur: 'uretim', aciklama: 'iş emri açılışı #' + id }); save(); }, [id, kumas]);
const teslim = (C, id, x, adet) => C.p.evaluate(([id, x, adet]) => { durakTeslimAl(id, x); $('t-adet').value = String(adet); if ($('t-defo')) $('t-defo').value = '0'; durakTeslimKaydet(id, x); try { closeM(); } catch (e) { /* kapalı */ } }, [id, x, adet]);
const stokla = (C, id, lok, adet = 10) => C.p.evaluate(([id, lok, adet]) => { isEmriTamamlaGoster(id); document.querySelectorAll('#mB .syrow input[id^="ta-"]').forEach(el => { el.value = el.getAttribute('data-ad') === 'Siyah' ? String(adet) : '0'; }); if ($('ta-lok')) $('ta-lok').value = lok; isEmriStokla(id); try { closeM(); } catch (e) { /* kapalı */ } }, [id, lok, adet]);
const RL = (lok) => RIDK + lok;
sunucu = bellekSunucu();
const A = await cihaz('A', { db: veri(), rol: 'admin', lok: 'L-ana', no: 11 }); await sakin(A); const F = await cihaz('F', { rol: 'fasontakip', lok: 'L-dep', no: 51 }); await sakin(A, F); await bekle(300);
const ops0 = () => [...A.ops, ...F.ops];
// 1) iş emri açılışı
await isEmriAc(A, 7101, 25); await sakin(A, F);
T('Ü1 iş emri açıldı: kumaş 100 − 25 = 75 kg (bulut + fason takipçi cihazı); iş emri fason takipçide görünüyor', sunucu.ozet.get('m|7001|-|-') === 75000 && await F.p.evaluate(() => db.hammadde[0].stok === 75 && db.isemirleri.some(i => i.id === 7101)), sunucu.ozetNesne());
// 2) kesim teslimi — iki cihaz ÇEVRİMDIŞI aynı teslimi işler
await agKes(A); await agKes(F); await teslim(A, 7101, 0, 10); await teslim(F, 7101, 0, 10); await agAc(A); await sakin(A); await agAc(F); await sakin(A, F); await bekle(300);
const kes = [sunucu.ozet.get('c|9005|bakiye') || 0, await A.p.evaluate(() => db.isemirleri.find(i => i.id === 7101).duraklar[0].gelen), await F.p.evaluate(() => db.isemirleri.find(i => i.id === 7101).duraklar[0].gelen), await A.p.evaluate(() => cari(9005).bakiye)];
T('Ü2 aynı kesim teslimi iki cihazda (çevrimdışı) işlendi → BİR kez: fason borcu 2 × 10 = 20 TL; gelen 10 (iki cihaz)', kes.join() === '2000,10,10,20', kes);
// 3) ütü teslimi (fason takipçi)
await teslim(F, 7101, 1, 10); await sakin(A, F);
T('Ü3 ütü teslimi fason takipçiden: ütü fasonu 10 TL borç; kesim borcu değişmedi', (sunucu.ozet.get('c|9006|bakiye') || 0) === 1000 && sunucu.ozet.get('c|9005|bakiye') === 2000, sunucu.ozetNesne());
// 4) mamul depoya giriş — iki cihaz çevrimdışı aynı iş emrini stoklar
await agKes(A); await agKes(F); await stokla(A, 7101, 'L-dep'); await stokla(F, 7101, 'L-dep'); await agAc(A); await sakin(A); await agAc(F); await sakin(A, F); await bekle(300);
const st = [sunucu.ozet.get(RL('L-dep')) || 0, await A.p.evaluate(() => db.urunler[0].renkler[0].loklar['L-dep']), await F.p.evaluate(() => db.urunler[0].renkler[0].loklar['L-dep']), await A.p.evaluate(() => JSON.stringify(db.isemirleri.find(i => i.id === 7101).stokGiris && db.isemirleri.find(i => i.id === 7101).stokGiris.satirlar))];
if (process.env.IQ_TANI) for (const C of [A, F]) console.log('TANI', C.ad, JSON.stringify(C.ops.filter(o => /Mamul|uretim/.test(o.aciklama || '') || o.tur === 'uretim').slice(-3).map(o => ({ id: o.id, a: o.aciklama, e: o.etki }))));
T('Ü4 aynı iş emri iki cihazda (çevrimdışı) stoklandı → mamul BİR kez: depo 20 + 10 = 30 (iki cihazın işlem kimliği aynı: ies-7101); stok giriş kaydı izlenebilir', st[0] === 30000 && st[1] === 30 && st[2] === 30 && st[3] === '[{"ad":"Siyah","adet":10}]', st);
// 4b) fasona defolu iade — iki cihaz çevrimdışı AYNI iade (gerçek durakDefoIade + durakDefoIadeKaydet) → BİR kez
const iade = (C) => C.p.evaluate(() => { durakDefoIade(7101, 0); $('fdi-adet').value = '2'; if ($('fdi-stok')) $('fdi-stok').checked = true; durakDefoIadeKaydet(7101, 0); try { closeM(); } catch (e) { /* kapalı */ } });
await agKes(A); await agKes(F); await iade(A); await iade(F); await agAc(A); await sakin(A); await agAc(F); await sakin(A, F); await bekle(300);
const di = [sunucu.ozet.get('c|9005|bakiye') || 0, sunucu.ozet.get(RL('L-dep')) || 0, await A.p.evaluate(() => db.isemirleri.find(i => i.id === 7101).duraklar[0].gelen), await F.p.evaluate(() => db.isemirleri.find(i => i.id === 7101).duraklar[0].defoIadeler.length)];
T('Ü4b aynı fasona defolu iade iki cihazda (çevrimdışı) → BİR kez: kesim borcu 20 − 2×2 = 16 TL; depo 30 − 2 = 28; gelen 8; iade kaydı 1', di.join() === '1600,28000,8,1', di);
const iOp = [...A.ops, ...F.ops].find(o => o.tur === 'fasonIade'); const ri = den(iOp);
T('Ü4b defolu iade işlemi "fasonIade" türüyle; denetim K8 (mamul düşümü = iade kaydı) tamam', iOp && ri.sonuc === 'tamam' && ri.kontrol.some(k => k.startsWith('K8')), ri);
// 4c) fason ödemesi
await A.p.evaluate(() => { formOdeme(9005); $('o-t').value = '10'; $('o-tur').value = 'Nakit'; $('o-hesap').value = '9101'; kaydetOdeme(9005); }); await sakin(A, F);
const fo = [...A.ops].reverse().find(o => o.tur === 'fasonOdeme');
T('Ü4c fason ödemesi "fasonOdeme" türüyle: borç 16 − 10 = 6 TL, kasa −10; denetim K1 + K2 tamam', fo && den(fo).sonuc === 'tamam' && sunucu.ozet.get('c|9005|bakiye') === 600 && sunucu.ozet.get('h|9101|bakiye') === 99000, { tur: fo && fo.tur, r: fo && den(fo), c: sunucu.ozet.get('c|9005|bakiye'), h: sunucu.ozet.get('h|9101|bakiye') });

// 5) ayrı iş emrinin iptali — iki cihazda
await isEmriAc(A, 7102, 15); await sakin(A, F); await agKes(A); await agKes(F);
for (const C of [A, F]) await C.p.evaluate(() => { isEmriIptal(7102); if ($('kk-txt')) $('kk-txt').value = 'SİL'; kritikOnayla(); });
await agAc(A); await sakin(A); await agAc(F); await sakin(A, F); await bekle(300);
const ip = [sunucu.ozet.get('m|7001|-|-'), await F.p.evaluate(() => db.hammadde[0].stok), await A.p.evaluate(() => db.isemirleri.find(i => i.id === 7102).durum)];
T('Ü5 iş emri iptali iki cihazda → kumaş BİR kez geri geldi: 75 − 15 + 15 = 75', ip.join() === '75000,75,iptal', ip);
// 5b) GERÇEK iş emri açılış formundan (formIsEmri + kaydetIsEmri) mamul girişine kadar uçtan uca
const n5 = A.ops.length;
const yeniIe0 = await A.p.evaluate(() => { const once = new Set(db.isemirleri.map(i => i.id)); formIsEmri(); ieUrunId = 9201; $('ie-ad').value = 'Sentetik Ürün'; $('ie-kod').value = 'SNT41';
  ieKumasSecId(7001); ieRenk = [{ ad: 'Siyah', adet: 5 }]; $('ie-birim').value = 'adet'; $('ie-kumas-tuk').value = '1500';   /* kumaş seçimi renk listesini yeniden kurar → renk SONRA */ $('dk-kesim-fas').value = 'Sentetik Fason Kesim'; $('dk-kesim-uc').value = '3';
  const _t = []; const _ot = window.toast; window.toast = (m) => { _t.push(m); }; try { kaydetIsEmri(); } finally { window.toast = _ot; } window.__ieToast = _t; try { closeM(); } catch (e) { /* kapalı */ } const i = db.isemirleri.find(x => !once.has(x.id)); return i ? { id: i.id, k: db.hammadde[0].stok, f: i.duraklar[0].fasonId, uc: i.duraklar[0].ucret, tuk: i.kumasTukToplam } : null; });
const yeniIe = yeniIe0;
await sakin(A, F);
T('Ü8 gerçek iş emri formu: iş emri açıldı, kesim fasonu ve ücreti atandı, kumaş 75 − 5 × 1,5 kg = 67,5 kg (bulut + fason takipçi)', !!yeniIe && yeniIe.f === 9005 && yeniIe.uc === 3 && yeniIe.k === 67.5 && sunucu.ozet.get('m|7001|-|-') === 67500 && await F.p.evaluate(() => db.hammadde[0].stok) === 67.5, { yeniIe, toast: await A.p.evaluate(() => window.__ieToast) });
await teslim(F, yeniIe.id, 0, 5); await sakin(A, F);
const k9 = sunucu.ozet.get('c|9005|bakiye');
T('Ü8 kesim teslimi (fason takipçi, gerçek form): kesim fasonuna 5 × 3 = 15 TL borç', k9 === 600 + 1500, k9);
await stokla(A, yeniIe.id, 'L-dep', 5); await sakin(A, F);
T('Ü8 mamul depoya giriş (gerçek isEmriTamamlaGoster + isEmriStokla): depo 28 + 5 = 33; iş emri tamam; iki cihazda aynı', sunucu.ozet.get(RL('L-dep')) === 33000 && await F.p.evaluate((id) => db.isemirleri.find(i => i.id === id).durum === 'tamam' && db.urunler[0].renkler[0].loklar['L-dep'] === 33, yeniIe.id), sunucu.ozet.get(RL('L-dep')));
const zincir = A.ops.slice(n5).concat(F.ops.filter(o => /İE #/.test(o.aciklama || '') && o.aciklama.includes(String(yeniIe.id))));
T(`Ü8 zincirin bütün işlemleri (${zincir.length}) "uretim" türünde ve sunucu denetiminden geçti`, zincir.length >= 3 && zincir.every(o => o.tur === 'uretim' && den(o).sonuc === 'tamam'), zincir.map(o => o.tur + ':' + o.aciklama + ':' + den(o).sonuc));

// 6) denetim
const uops = ops0().filter(o => o.tur === 'uretim');
const sonuc = uops.map(o => ({ a: o.aciklama, r: den(o) }));
T(`Ü6 bütün üretim işlemleri (${uops.length}) sunucu denetiminden geçti: ${sonuc.map(x => x.r.sonuc).join(' ')}`, uops.length >= 5 && sonuc.every(x => x.r.sonuc === 'tamam'), sonuc.filter(x => x.r.sonuc !== 'tamam'));
const stokOp = uops.find(o => /Mamul stoğa giriş/.test(o.aciklama)), acOp = uops.find(o => /iş emri açılışı #7101/.test(o.aciklama)), tesOp = uops.find(o => /Durak teslimi/.test(o.aciklama));
const boz = (op, f) => { const o = JSON.parse(JSON.stringify(op)); f(o); o.anahtarlar = Object.keys(o.etki); return den(o); };
const b1 = boz(stokOp, o => { o.etki[RL('L-dep')] = 50000; });
T('Ü7 stoklamada giriş satırından FAZLA mamul → uyusmaz (K5)', b1.sonuc === 'uyusmaz' && b1.bulgu.some(b => b.kontrol.startsWith('K5 mamul')), b1);
const b2 = boz(acOp, o => { o.etki['m|7001|-|-'] = 5000; });
T('Ü7 üretimde hammadde ARTIŞI (iptal dışında) → uyusmaz', b2.sonuc === 'uyusmaz' && b2.bulgu.some(b => b.kontrol === 'K5 hammadde yalnız düşer'), b2);
const b3 = boz(tesOp, o => { o.etki['c|9001|bakiye'] = -5000; });
T('Ü7 üretim işlemiyle MÜŞTERİ carisine dokunmak → uyusmaz (yalnız durak fasonları)', b3.sonuc === 'uyusmaz' && b3.bulgu.some(b => b.kontrol === 'K5 cari yalnız durak fasonu'), b3);
const b4 = boz(stokOp, o => { o.etki['h|9101|bakiye'] = 1000; });
T('Ü7 üretim işlemiyle kasaya dokunmak → uyusmaz (K1/K4)', b4.sonuc === 'uyusmaz', b4);
// 7) gider, ortak harcama, gün sonu türleri (gerçek ekran fonksiyonları)
const n1 = A.ops.length;
const kh = await A.p.evaluate(() => { formKasaHareket(9101); khTur('out'); $('kh-t').value = '35'; $('kh-a').value = 'kırtasiye'; kaydetKasaHareket(); return true; });
await sakin(A); const gOp = A.ops.slice(n1).find(o => o.tur === 'gider');
T('G1 gider (kaydetKasaHareket) "gider" türüyle gitti ve denetimden geçti (kasa = hareket)', !!gOp && den(gOp).sonuc === 'tamam', { kh, tur: A.ops.slice(n1).map(o => o.tur), r: gOp && den(gOp) });
const n2 = A.ops.length;
await A.p.evaluate(() => { formHarcama(); $('oh-t').value = '20'; $('oh-a').value = 'yakıt'; $('oh-h').value = '9101'; kaydetHarcama(); });
await sakin(A); const oOp = A.ops.slice(n2).find(o => o.tur === 'ortakHarcama');
T('G2 ortak harcama (kaydetHarcama) "ortakHarcama" türüyle gitti; harcama kaydı = kasa çıkışı (K6)', !!oOp && den(oOp).sonuc === 'tamam' && den(oOp).kontrol.some(k => k.startsWith('K6')), { tur: A.ops.slice(n2).map(o => o.tur), r: oOp && den(oOp) });
const bz = boz(oOp, o => { o.etki['h|9101|bakiye'] = -100; });
T('G2 ortak harcama kaydı 20 TL iken kasadan 1 TL düşülürse → uyusmaz (K6/K1)', bz.sonuc === 'uyusmaz', bz);
const gs = den({ id: 'g', tur: 'gunSonu', etki: { 'h|9101|bakiye': 500 }, kayitlar: [] });
T('G3 gün sonu işlemi kasaya dokunursa → uyusmaz (gün sonu yalnız sayım kaydıdır)', gs.sonuc === 'uyusmaz', gs);
// N (v239) — fason takipçi NUMUNE (kayıtlı ürünü olmayan) iş emrini stoğa alır → yeni ürün kartı BULUTA gider ve yönetici cihazına gelir
// (eskiden gönderim süzgeci takipçinin ürün kaydını hiç göndermiyordu: yönetici kartı olmayan bir stok görüyordu). Üretim dışı bir işlemde gönderilmez.
await A.p.evaluate(() => { db.isemirleri.push({ id: 7109, urun: 'Sentetik Numune', kod: 'NMN1', urunId: null, birim: 'adet', seriAdet: 1, hedef: 4, renkDagilim: [{ ad: 'Siyah', adet: 4 }],
  duraklar: [{ ad: 'Dikim', gonderilen: 4, gelen: 4, defolu: 0, durum: 'tamam', borclandi: false }], malzeme: [], durum: 'devam', tarih: Date.now() }); save(); });
await sakin(A, F); await bekle(300);
await stokla(F, 7109, 'L-dep', 4); await sakin(A, F); await bekle(400);
const nm = await F.p.evaluate(() => { const i = db.isemirleri.find(x => x.id === 7109); return { uid: i && i.urunId, durum: i && i.durum }; });
const nmA = await A.p.evaluate((uid) => { const u = db.urunler.find(x => String(x.id) === String(uid)); return u ? { ad: u.ad, dep: (((u.renkler || [])[0] || {}).loklar || {})['L-dep'] } : null; }, nm.uid);
const nmS = !!(nm.uid && sunucu.kayit.get('urunler\u0000' + String(nm.uid)));
T('N1 fason takipçinin numune stoklamasıyla açılan yeni ürün kartı buluta gitti ve yönetici cihazına geldi (depo 4)', !!nm.uid && nm.durum === 'tamam' && nmS && !!nmA && nmA.ad === 'Sentetik Numune' && nmA.dep === 4, { nm, nmS, nmA });
{ const r = await F.p.evaluate(async () => { const C = await import('./js/bulut2/cekirdek.mjs'); const iz = C.rolIzinli('fasontakip', () => 'stok'), iz2 = C.rolIzinli('fasontakip', () => 'uretim'), iz3 = C.rolIzinli('fasontakip');
    return { stok: iz('kayit', 'urunler'), uretim: iz2('kayit', 'urunler'), hm: iz2('kayit', 'hammadde'), tursuz: iz3('kayit', 'urunler'), satis: iz2('kayit', 'satislar') }; });
  T('N2 süzgeç kuralla aynı: takipçinin ürün / malzeme kaydı YALNIZ üretim işleminde gider (stok işleminde, türsüz ya da satış kaydında gitmez)', !r.stok && r.uretim && r.hm && !r.tursuz && !r.satis, r); }
T('Z sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 5));
await kapat(A, F); await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
