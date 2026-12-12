// Test 43 — BULUT 2 · İKİ MAĞAZA + DEPO + MERKEZ aynı anda (dört cihaz, GERÇEK index.html, bellek sunucusu köprüsü).
// Cihazlar: A merkez (yönetici, L-ana) · M1 mağaza (L-ana) · M2 mağaza (L-2) · D depocu (L-dep). Bağlantı kesintileri çaprazlanır.
// İşlemler gerçek fonksiyonlarla: satış = applySatis + save (kaydetSatis çekirdeği) · tahsilat = formOdeme + kaydetOdeme · tedarikçi ödemesi
// = kaydetOdeme (tedarikçi yolu) · iade = iadeAl + iadeAdet + iadeKaydet · transfer = transferForm + transferKaydet + transferTeslim.
// Sonunda: dört cihaz ve bulut AYNI değerde; her işlem sunucu denetiminden (denetim.mjs) geçer; hareketlerden yeniden hesaplanan özetler bulutla aynı.
// Yetki burada yalnız istemci süzgecidir (bellek sunucusu); sunucu kuralları test/emulator/40e ve 40f'de sınanır.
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



const kayitBul = (L, id) => { const x = sunucu.kayit.get(L + '\u0000' + String(id)); return x && x.j ? JSON.parse(x.j) : null; };
const den = (op) => denetle(op, op.kayitlar, { urun: (id) => kayitBul('urunler', id), cari: (id) => kayitBul('cariler', id) });
const satis = (C, cid, adet) => C.p.evaluate(([cid, adet]) => { const u = db.urunler[0], r = u.renkler[0];
  const s = { id: nid('s'), tip: 'satis', lokId: aktifLok, mid: cid, mus: cari(cid).ad, kalemler: [{ uid: u.id, urun: u.ad, mik: adet, birim: 'adet', fiyat: 100, renkler: [{ ad: r.ad, mik: adet }] }], tutar: adet * 100, odenen: 0, pb: 'TL', satisKur: 1, durum: 'tamam', tarih: Date.now() };
  db.satislar.push(s); applySatis(s); b2Etiket({ tur: 'satis', aciklama: 'satış ' + aktifLok }); save(); return s.id; }, [cid, adet]);
const thsl = (C, cid, t, hid) => C.p.evaluate(([cid, t, hid]) => { formOdeme(cid); $('o-t').value = String(t); $('o-tur').value = 'Nakit'; $('o-hesap').value = String(hid); kaydetOdeme(cid); }, [cid, t, hid]);
const stk = (C, lok) => C.p.evaluate((lok) => db.urunler[0].renkler[0].loklar[lok], lok);
const hepsiAyniMi = async (cs, f) => { const v = []; for (const C of cs) v.push(JSON.stringify(await C.p.evaluate(f))); return { ayni: v.every(x => x === v[0]), v }; };

sunucu = bellekSunucu();
const A = await cihaz('A', { db: veri(), rol: 'admin', lok: 'L-ana', no: 11 }); await sakin(A);
const M1 = await cihaz('M1', { rol: 'magaza', lok: 'L-ana', no: 21 }), M2 = await cihaz('M2', { rol: 'magaza', lok: 'L-2', no: 31 }), D = await cihaz('D', { rol: 'depocu', lok: 'L-dep', no: 41 });
const HEP = [A, M1, M2, D]; await sakin(...HEP); await bekle(400);
const loklar = []; for (const C of [M1, M2, D]) loklar.push(await C.p.evaluate(() => aktifLok));
T('Ç0 dört cihaz açıldı: merkez yükledi, mağazalar ve depocu katıldı; veri gelince her cihaz KENDİ lokasyonunda', A.r.mod === 'yukle' && [M1, M2, D].every(C => C.r.ok && C.r.mod === 'katil') && loklar.join() === 'L-ana,L-2,L-dep', { r: [A.r, M1.r, M2.r, D.r], loklar });
// 1) iki mağaza aynı ürünü kendi stoklarından eşzamanlı (biri çevrimdışı) satar; aynı müşteriye
await agKes(M2); const s1 = await satis(M1, 9001, 3); const s2 = await satis(M2, 9001, 2); await agAc(M2); await sakin(...HEP);
T('Ç1 iki mağaza eşzamanlı satış: L-ana 10−3=7, L-2 6−2=4, depo 20; müşteri 500+300+200=1000 (bulut)', so(RIDK + 'L-ana') === 7000 && so(RIDK + 'L-2') === 4000 && so(RIDK + 'L-dep') === 20000 && so('c|9001|bakiye') === 100000, sunucu.ozetNesne());
// 2) iki mağaza aynı müşteriden eşzamanlı (çevrimdışı) tahsilat, kendi kasalarına
await agKes(M1); await agKes(M2); await thsl(M1, 9001, 150, 9101); await thsl(M2, 9001, 70, 9103); await agAc(M1); await agAc(M2); await sakin(...HEP);
T('Ç2 iki mağaza aynı müşteriden çevrimdışı tahsilat: müşteri 1000−150−70=780; L-ana kasası 1150, L-2 kasası 470', so('c|9001|bakiye') === 78000 && so('h|9101|bakiye') === 115000 && so('h|9103|bakiye') === 47000, sunucu.ozetNesne());
// 3) depocu depodan L-2'ye transfer gönderir; M2 o sırada L-2'den satar; M2 teslim alır
await D.p.evaluate(() => { transferForm(); trSatirEkle(9201, 'Sentetik Ürün', 'Siyah', 5); $('tr-from').value = 'L-dep'; $('tr-to').value = 'L-2'; transferKaydet(); }); await sakin(...HEP);
await satis(M2, 9002, 1); const tid = await M2.p.evaluate(() => db.transferler.find(t => t.durum === 'yolda').id);
await M2.p.evaluate((id) => transferTeslim(id), tid); await sakin(...HEP);
T('Ç3 depo → L-2 transfer + L-2 satış: depo 20−5=15, L-2 4−1+5=8; müşteri B 300+100=400', so(RIDK + 'L-dep') === 15000 && so(RIDK + 'L-2') === 8000 && so('c|9002|bakiye') === 40000, sunucu.ozetNesne());
// 4) merkez M1'in satışından iade alır (cariye alacak, stok L-ana'ya döner)
await A.p.evaluate((sid) => { iadeAl(sid); iadeAdet(0, 'Siyah', 1, 3); iadeKaydet(); }, s1); await sakin(...HEP);
T('Ç4 merkez iade (1 adet, cariye): L-ana 7+1=8, müşteri 780−100=680', so(RIDK + 'L-ana') === 8000 && so('c|9001|bakiye') === 68000, sunucu.ozetNesne());
// 5) merkez tedarikçiye bankadan ödeme yapar; aynı anda M1 tahsilat
await A.p.evaluate(() => { formOdeme(9003); $('o-t').value = '300'; $('o-tur').value = 'Havale'; $('o-hesap').value = '9102'; kaydetOdeme(9003); }); await thsl(M1, 9002, 40, 9101); await sakin(...HEP);
T('Ç5 tedarikçi ödemesi (banka −300, tedarikçi borcu −300) + eşzamanlı mağaza tahsilatı', so('h|9102|bakiye') === 470000 && so('c|9003|bakiye') === 170000 && so('c|9002|bakiye') === 36000 && so('h|9101|bakiye') === 119000, sunucu.ozetNesne());
// yakınsama ve denetim
await bekle(500);
const stokOrtak = await hepsiAyniMi(HEP, () => [db.urunler[0].renkler[0].loklar['L-ana'], db.urunler[0].renkler[0].loklar['L-2'], db.urunler[0].renkler[0].loklar['L-dep'], db.transferler.length]);
const cariOrtak = await hepsiAyniMi([A, M1, M2], () => [db.cariler.map(c => c.id + ':' + c.bakiye).sort().join(','), db.satislar.length]);
const depocu = await D.p.evaluate(() => [db.cariler.length, db.satislar.length, db.hesaplar.length].join());
/* v230: depocu toplama emirleri için SATIŞLARI görür (fiyat ekranda gizli); cari ve kasa yine görmez */
T('Ç6 dört cihaz stok ve transferlerde AYNI; merkez + iki mağaza cari ve satışlarda AYNI; depocu satışları görür (toplama emri), cari / kasa görmez', stokOrtak.ayni && cariOrtak.ayni && depocu === '0,' + JSON.parse(cariOrtak.v[0])[1] + ',0' && JSON.parse(cariOrtak.v[0])[1] > 0, { stokOrtak, cariOrtak, depocu });
const tumOps = HEP.flatMap(C => C.ops).filter(o => !/ilk yükleme/.test(o.aciklama || ''));
const sonuc = tumOps.map(o => ({ tur: o.tur, a: o.aciklama, r: den(o) }));
const kotu = sonuc.filter(x => x.r.sonuc === 'uyusmaz');
T(`Ç7 bütün işlemler (${tumOps.length}) sunucu denetiminden geçti: ${[...new Set(sonuc.map(x => x.tur + ':' + x.r.sonuc))].join(' ')}`, kotu.length === 0 && sonuc.filter(x => x.r.sonuc === 'tamam').length >= 8, kotu.slice(0, 3));
const dg = (await import('../js/bulut2/cekirdek.mjs')).dogrula([...sunucu.islemler.values()], sunucu.ozetNesne());
T('Ç8 hareketlerden yeniden hesaplanan bakiye ve stoklar bulutla birebir aynı', dg.tamam, dg);
T('Z sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 5));
await kapat(...HEP); await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
