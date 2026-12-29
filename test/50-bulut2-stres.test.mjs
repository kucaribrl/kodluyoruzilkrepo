// Test 50 — BULUT 2 STRES: teknik satış kimliği, yüksek hızlı çok cihazlı satış, portal eksi stok, kırık stok korunumu, stok geldi → yalnız bildirim.
// GERÇEK index.html, Node içi SUNUCU DENETİMLİ bellek sunucusu + rol kuralı (gerçek Firebase / emülatör DEĞİL).
//  K1 kimlik üretimi: 8 cihaz AYNI cihaz numarasıyla (eski şemanın en kötü durumu) aynı anda 8 × 150 000 kimlik + sayfa yenileme → hepsi farklı
//  K2 yüksek hızlı satış: 4 cihaz (aynı cihaz no) çevrimiçi + çevrimdışı karışık 120 satış → sunucuda tam 120 satış, cari / stok tam tutar, red yok
//  K3 zorla çakıştırılmış kimlikler (iki cihaz aynı 6 kimlik) → 12 satışın hepsi sunucuda, 6'sı yeni kimlikle; hiçbir satış üzerine yazılmadı
//  P  portal: dürüst onay, ZORLA onay (force) ve iki cihazın eşzamanlı onayı → fiziksel stok hiçbir anahtarda eksiye düşmez, eksik kısım sipariş olur
//  R  stok geldi: 3 ayrı giriş → 3 bildirim, rezerve 0, onay geçmişinde "onay" yok; ayırma yalnız yönetici onayıyla
//  B  kırık seri: 60 rastgele işlem (seri boz / tamamla, beden transferi, kısmi teslim, iptal) + iki cihazın aynı teslimi → parça korunur, eksi yok
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { bellekSunucu } from '../js/bulut2/bellek-sunucu.mjs';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 900) : '')); } };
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
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });
console.log('ORTAM: gerçek index.html, Node içi SUNUCU DENETİMLİ bellek sunucusu (gerçek Firebase / emülatör DEĞİL)');
const SEED = await (async () => { const c = await br.newContext({ serviceWorkers: 'block' }); await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  const p = await c.newPage(); await p.goto(U + '/'); await p.waitForFunction(() => typeof seed === 'function'); const v = await p.evaluate(() => JSON.stringify(seed())); await c.close(); return JSON.parse(v); })();
const SAYFA_HATA = [];

// ================= K1 kimlik üretimi (sunucusuz; yalnız nid("s") / teknikId) =================
{ const sayfalar = await Promise.all(Array.from({ length: 8 }, async () => { const c = await br.newContext({ serviceWorkers: 'block' }); await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
    const h = await c.newPage(); await h.goto(U + '/hazirla'); await h.evaluate(() => { localStorage.clear(); localStorage.setItem('iq_cihaz_no', '7'); localStorage.setItem('iq_bulutMimari', '2'); }); await h.close();
    const p = await c.newPage(); p.on('pageerror', e => SAYFA_HATA.push('K1: ' + e.message)); await p.goto(U + '/'); await p.waitForFunction(() => typeof nid === 'function' && typeof teknikId === 'function'); return { c, p }; }));
  const uret = (p, n) => p.evaluate((n) => { const a = new Float64Array(n); for (let i = 0; i < n; i++) a[i] = nid('s', false); let art = true; for (let i = 1; i < n; i++) if (!(a[i] > a[i - 1])) { art = false; break; }
    let g = true; for (let i = 0; i < n; i++) if (!Number.isSafeInteger(a[i])) { g = false; break; } return { L: Array.from(a), art, g }; }, n);
  const t0 = Date.now(); const r1 = await Promise.all(sayfalar.map(s => uret(s.p, 100000)));
  for (const s of sayfalar.slice(0, 4)) { await s.p.reload(); await s.p.waitForFunction(() => typeof nid === 'function'); }   /* aynı cihazda yeni oturum (aynı saat içinde) */
  const r2 = await Promise.all(sayfalar.map(s => uret(s.p, 50000))); const sure = Date.now() - t0;
  const hepsi = [...r1, ...r2].flatMap(r => r.L), tek = new Set(hepsi);
  console.log(`BİLGİ K1 ${hepsi.length} kimlik, 8 cihaz aynı cihaz no (7), ${sure} ms (≈ ${Math.round(hepsi.length / (sure / 1000))} kimlik/sn toplam)`);
  T(`K1 8 cihaz AYNI cihaz numarasıyla aynı anda + 4 cihazda sayfa yenileme: ${hepsi.length} teknik satış kimliğinin HEPSİ FARKLI, güvenli tamsayı, her oturumda artan, eski kimliklerden büyük`,
    tek.size === hepsi.length && [...r1, ...r2].every(r => r.art && r.g) && hepsi.every(v => v > 1e9), { farkli: tek.size, toplam: hepsi.length });
  const klasik = await sayfalar[0].p.evaluate(() => { localStorage.setItem('iq_bulutMimari', '1'); const a = nid('s', false); localStorage.setItem('iq_bulutMimari', '2'); return a; });
  T('K1 Bulut 2 KAPALIYKEN eski numaralama aynen (sıra ya da sıra×100+cihaz no) — eski kip değişmedi', klasik < 1e9, klasik);
  for (const s of sayfalar) await s.c.close(); }

// ================= ortak kurulum (K2, K3, P, R, B) =================
const RID = 'r_a5050505-5050-4505-8505-505050505050', RID2 = 'r_b5050505-5050-4505-8505-505050505050';
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  d.lokasyonlar = [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }, { id: 'L-2', ad: 'İkinci Mağaza', tip: 'magaza' }, { id: 'L-dep', ad: 'Depo', tip: 'depo' }];
  d.urunler = [{ id: 9201, ad: 'Stres Polo', kod: 'STR1', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 200, loklar: { 'L-ana': 200, 'L-2': 0, 'L-dep': 50 },
    renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '8690000000501', rid: RID, stok: 200, loklar: { 'L-ana': 200, 'L-2': 0, 'L-dep': 50 } }], _m: 1790000000000 },
    { id: 9301, ad: 'Stres Seri', kod: 'STR2', kat: 'Test', birim: 'seri', seri: 4, bedenler: [{ beden: 'S', adet: 1 }, { beden: 'M', adet: 1 }, { beden: 'L', adet: 1 }, { beden: 'XL', adet: 1 }], satis: 25, alis: 10, pb: 'TL',
      stok: 6, loklar: { 'L-ana': 6, 'L-2': 4 }, renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '8690000000502', rid: RID2, stok: 6, loklar: { 'L-ana': 6, 'L-2': 4 }, kirikLok: { 'L-ana': { S: 3, M: 2 }, 'L-2': { L: 2, XL: 1 } } }], _m: 1790000000000 }];
  d.cariler = [{ id: 9001, ad: 'Stres Müşteri A', tip: 'musteri', bakiye: 0 }, { id: 9002, ad: 'Stres Müşteri B', tip: 'musteri', bakiye: 0 }];
  d.hesaplar = [{ id: 9101, ad: 'Nakit Kasa', tur: 'nakit', lokId: 'L-ana', bakiye: 0 }];
  d.kurUSD = 40; d.ornek = false; d._tomb = {}; d.kurTarih = Date.now(); d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000, ms: 1000, tr: 1000, kt: 1000, bp: 1000 }; return JSON.stringify(d); }
const SAYFA_ADAPTOR = (kul) => { window.__b2TestKul = kul; window.__b2TestSunucuKipi = true;
  window.__b2TestAdaptor = () => ({ tur: 'kopru',
    uygula: (op) => window.__b2Kopru('uygula', JSON.stringify(op)), varMi: (id) => window.__b2Kopru('varMi', id), bosMu: () => window.__b2Kopru('bosMu'),
    yazimlariBekle: () => window.__b2Kopru('yazimlariBekle'), islemleriOku: () => window.__b2Kopru('islemleriOku'), ozetOku: () => window.__b2Kopru('ozetOku'),
    yenidenOku: (op) => window.__b2Kopru('yenidenOku', JSON.stringify(op)),
    dinle(alanlar, cb, hataCb, bCb) { window.__b2Gelen = cb; window.__b2Baglanti = bCb; window.__b2Kopru('dinle', JSON.stringify(alanlar)); return () => { window.__b2Gelen = null; }; } }); };
const ROLLER = { 'uid-M': 'magaza' };
const sunucu = bellekSunucu({ sunucuDenetim: true, rolBul: (k) => ROLLER[k] || 'admin' });
async function cihaz(ad, { db = null, rol = 'admin' } = {}) {
  const c = await br.newContext({ serviceWorkers: 'block' }); const C = { ad, ctx: c, istemci: sunucu.istemci(), ops: [] };
  await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  await c.exposeBinding('__b2Kopru', async ({ page }, kom, arg) => { const ist = page.__istemci;
    if (kom === 'uygula') { const op = JSON.parse(arg); C.ops.push(op); return ist.uygula(op); }
    if (kom === 'dinle') { ist.dinle(JSON.parse(arg), (p) => { page.__sira = (page.__sira || Promise.resolve()).then(() => page.evaluate((p) => window.__b2Gelen && window.__b2Gelen(p), p).catch(() => {})); }, () => {}, (b) => { page.evaluate((b) => window.__b2Baglanti && window.__b2Baglanti(b), b).catch(() => {}); }); return null; }
    if (kom === 'yenidenOku') return ist.yenidenOku(JSON.parse(arg));
    if (kom === 'varMi') return ist.varMi(arg); if (kom === 'bosMu') return ist.bosMu(); if (kom === 'yazimlariBekle') return ist.yazimlariBekle();
    if (kom === 'islemleriOku') return ist.islemleriOku(); if (kom === 'ozetOku') return ist.ozetOku(); });
  await c.addInitScript(SAYFA_ADAPTOR, 'uid-' + ad);
  const h = await c.newPage(); await h.goto(U + '/hazirla');
  /* bütün cihazlar AYNI cihaz numarası (7): eski şemada kimlikleri çakışırdı */
  await h.evaluate(([KEY, v]) => { localStorage.clear(); if (v) localStorage.setItem(KEY, v); localStorage.setItem('iq_cihaz_no', '7'); localStorage.setItem('iq_bulutMimari', '2'); localStorage.setItem('iq_aktifLok', 'L-ana'); }, [KEY, db]); await h.close();
  const p = await c.newPage(); p.__istemci = C.istemci; C.p = p; p.on('pageerror', e => SAYFA_HATA.push(ad + ': ' + e.message));
  await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof bulut2Baslat === 'function', null, { timeout: 20000 });
  await p.evaluate(async (rol) => { bulutKul = { rol, ad: 'Stres ' + rol }; await bulut2Baslat(); }, rol);
  return C; }
const durum = (C) => C.p.evaluate(() => { const d = _b2.m.durum(); return { b: d.bekleyen, r: d.reddedilen, h: d.hatali }; });
async function sakin(...cs) { for (let i = 0; i < 300; i++) { await bekle(60); let hepsi = true; for (const C of cs) { if ((await durum(C)).b) hepsi = false; } if (hepsi) { await bekle(300); return true; } } return false; }
const so = (k) => sunucu.ozet.get(k) || 0;
const SK = (l) => `u|9201|${encodeURIComponent('r:' + RID)}|${encodeURIComponent(l)}`, GK = (l) => `u|9301|${encodeURIComponent('r:' + RID2)}|${encodeURIComponent(l)}`;
const agKes = async (C) => { C.istemci.agKes(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(false)); };
const agAc = async (C) => { C.istemci.agAc(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(true)); };
const sk = (L, id) => { const v = sunucu.kayit.get(L + '\u0000' + String(id)); return v && v.j ? JSON.parse(v.j) : null; };
const skHepsi = (L) => [...sunucu.kayit.entries()].filter(([k, v]) => k.startsWith(L + '\u0000') && v && v.j).map(([, v]) => JSON.parse(v.j));
const eksiAnahtar = () => [...sunucu.ozet.entries()].filter(([k, v]) => k[0] === 'u' && v < 0);
const satis = (C, n, { mid = 9001, idler = null } = {}) => C.p.evaluate(([n, mid, idler]) => { const rid = db.urunler[0].renkler[0].rid; const L = [];
  for (let i = 0; i < n; i++) { const data = { tip: 'satis', lokId: aktifLok, mid, mus: cari(mid).ad, kalemler: [{ uid: 9201, urun: 'Stres Polo', mik: 1, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Siyah', rid, mik: 1 }] }],
    araToplam: 100, iskonto: 0, vadeFarki: 0, kdv: 0, kdvTutar: 0, tasima: 0, tutar: 100, odenen: 0, kesik: 0, pb: 'TL', satisKur: 1, durum: 'tamam', ekstralar: [], odemeler: [] };
    data.id = idler ? idler[i] : nid('s'); data.tarih = Date.now() + i; db.satislar.push(data); applySatis(data); b2Etiket({ tur: 'satis', aciklama: 'Stres satış' }); save(); L.push(data.id); } return L; }, [n, mid, idler]);

const A = await cihaz('A', { db: veri() }); await sakin(A);
const B = await cihaz('B'), C = await cihaz('C'), D = await cihaz('D'), M = await cihaz('M', { rol: 'magaza' }); const H = [A, B, C, D, M]; await sakin(...H); await bekle(400);

// ================= K2 yüksek hızlı satış, 4 cihaz aynı cihaz no, çevrimiçi + çevrimdışı =================
{ const s0 = so(SK('L-ana')), c0 = so('c|9001|bakiye'), n0 = skHepsi('satislar').length;
  await agKes(C); await agKes(D);
  const t0 = Date.now(); const idler = (await Promise.all([A, B, C, D].map(X => satis(X, 30)))).flat(); const sure = Date.now() - t0;
  await agAc(C); await agAc(D); await sakin(...H); await bekle(300); await sakin(...H);
  const sv = skHepsi('satislar'), yeni = sv.filter(s => s.mid === 9001 && !s.siparisId).length - 0, kirmizi = (await Promise.all(H.map(durum))).reduce((a, d) => a + d.r + d.h, 0);
  console.log(`BİLGİ K2 4 cihaz × 30 satış (2'si çevrimdışı) ${sure} ms; sunucu ${sv.length - n0} yeni satış kaydı`);
  T('K2 4 cihaz (AYNI cihaz no) aynı anda 120 satış (ikisi çevrimdışıyken): 120 kimlik farklı, sunucuda tam 120 yeni satış, cari +12 000, stok −120, red / hata yok',
    new Set(idler).size === 120 && sv.length - n0 === 120 && idler.every(id => sk('satislar', id)) && so('c|9001|bakiye') - c0 === 1200000 && s0 - so(SK('L-ana')) === 120000 && kirmizi === 0, { farkli: new Set(idler).size, sunucu: sv.length - n0, c: so('c|9001|bakiye') - c0, st: s0 - so(SK('L-ana')), kirmizi, yeni });
  /* "sakin" yalnız GİDEN kuyruğu bekler; gelen kayıtlar dinleyiciyle biraz sonra ulaşır → eşitlenene kadar (en çok 10 sn) beklenir (v188: önceden ölçüm erken yapılıyordu, aralıklı kalıyordu) */
  let esit = []; for (let i = 0; i < 50; i++) { esit = await Promise.all(H.map(X => X.p.evaluate(() => db.satislar.length))); if (new Set(esit).size === 1 && esit[0] === skHepsi('satislar').length) break; await bekle(200); }
  T('K2 beş cihaz da aynı satış sayısını görüyor (çoğalma / kayıp yok)', new Set(esit).size === 1 && esit[0] === skHepsi('satislar').length, esit); }

// ================= K3 zorla çakıştırılmış kimlikler =================
{ const c1 = so('c|9001|bakiye'), c2 = so('c|9002|bakiye'), s0 = so(SK('L-ana')), n0 = skHepsi('satislar').length;
  const ayni = await A.p.evaluate(() => Array.from({ length: 6 }, () => teknikId()));
  await agKes(A); await agKes(B); await satis(A, 6, { mid: 9001, idler: ayni }); await satis(B, 6, { mid: 9002, idler: ayni });
  await agAc(A); await sakin(A); await agAc(B); await sakin(...H); await bekle(400); await sakin(...H);
  const sv = skHepsi('satislar'), duz = sv.filter(s => s.kimlikDuzeltme && ayni.includes(s.kimlikDuzeltme.eski));
  T('K3 iki cihaz 6 AYNI kimlikle 12 satış (zorla): önce bağlananın 6 satışı aynen, ötekinin 6 satışı YENİ kimlikle — sunucuda 12 satış, hiçbiri üzerine yazılmadı; cariler tam +600 / +600, stok −12, red kalmadı',
    sv.length - n0 === 12 && ayni.every(id => sk('satislar', id).mid === 9001) && duz.length === 6 && duz.every(s => s.mid === 9002 && !ayni.includes(s.id))
      && so('c|9001|bakiye') - c1 === 60000 && so('c|9002|bakiye') - c2 === 60000 && s0 - so(SK('L-ana')) === 12000 && (await durum(B)).r === 0, { n: sv.length - n0, duz: duz.length, c1: so('c|9001|bakiye') - c1, c2: so('c|9002|bakiye') - c2 }); }

// ================= R stok geldi → yalnız bildirim; ayırma yalnız yönetici onayıyla =================
let oR;
{ /* stok 0 olan L-2'de açık ön sipariş */
  oR = await A.p.evaluate(() => { const rid = db.urunler[0].renkler[0].rid; const L0 = aktifLok; aktifLok = 'L-2';
    const o = _spYeni({ tur: 'on', mid: 9002, mus: 'Stres Müşteri B', lokId: 'L-2', pb: 'TL', satisKur: 1, iskonto: 0, vadeFarki: 0, kdv: 0, kaynak: 'siparis', satirlar: [{ uid: 9201, urun: 'Stres Polo', birim: 'adet', fiyat: 100, renk: 'Siyah', rid, istenen: 9 }] });
    aktifLok = L0; b2Etiket({ tur: 'siparis', aciklama: 'Ön sipariş #' + o.id }); save(); return o.id; }); await sakin(...H);
  for (let i = 0; i < 3; i++) { await A.p.evaluate(() => { transferForm(); trSatirEkle(9201, 'Stres Polo', 'Siyah', 2); $('tr-from').value = 'L-dep'; $('tr-to').value = 'L-2'; transferKaydet(); }); await sakin(...H);
    await A.p.evaluate((id) => transferTeslim(id), await A.p.evaluate(() => db.transferler.slice(-1)[0].id)); await sakin(...H); }
  await bekle(300); await sakin(...H);
  const bn = await A.p.evaluate(() => (db.spBildirim || []).filter(b => b.uid === 9201 && b.gelen.some(g => g.lok === 'L-2')).length), o = sk('musSiparis', oR);
  T('R üç ayrı stok girişi (L-2\'ye 3 × 2) → tam 3 bildirim; sipariş rezervesi 0, rezerve kovası 0, satılabilir 6, onay geçmişinde "onay" YOK', bn === 3 && o.satirlar[0].rezerve === 0 && so(SK('L-2~R')) === 0 && so(SK('L-2')) === 6000 && !(o.onaylar || []).some(e => e.tur === 'onay'), { bn, o: o.satirlar, R: so(SK('L-2~R')) });
  const mR = await M.p.evaluate((id) => spOnayla(id, [6]), oR); await sakin(...H);
  T('R mağaza cihazı onaylayamaz (0 ayrıldı), sunucuda rezerve hâlâ 0', mR === 0 && so(SK('L-2~R')) === 0 && sk('musSiparis', oR).satirlar[0].rezerve === 0);
  await A.p.evaluate((id) => spOnayla(id, [6]), oR); await sakin(...H);
  T('R yalnız yönetici onayıyla 6 ayrıldı (rezerve 6, satılabilir 0, geçmişte tek "onay")', so(SK('L-2~R')) === 6000 && so(SK('L-2')) === 0 && sk('musSiparis', oR).onaylar.filter(e => e.tur === 'onay').length === 1); }

// ================= P portal siparişi fiziksel stoğu eksiye düşüremez =================
{ /* L-ana'yı 3'e indir (sayım) */
  await A.p.evaluate(() => { const u = db.urunler[0], r = u.renkler[0]; r.stok = 3; syncStok(u); b2Etiket({ tur: 'stok', aciklama: 'sayım' }); save(); }); await sakin(...H);
  const portal = (X, id, mik) => X.p.evaluate(([id, mik]) => { db.bekleyenPortal.push({ id, mus: 'Stres Müşteri A', mid: 9001, tel: '', tarih: Date.now(), kalemler: [{ uid: 9201, urun: 'Stres Polo', mik, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Siyah', rid: db.urunler[0].renkler[0].rid, mik }] }], tutar: mik * 100 }); save(); }, [id, mik]);
  /* v278: öbür depodan isteme burada kapalı (konu: hiçbir yerde olmayan mal); o akış test 113 / 122'de */ await A.p.evaluate(() => { digerDepolar = () => []; });
  // P1 dürüst onay → "siparişe çevir"
  await portal(A, 8801, 5); await sakin(...H); await A.p.evaluate(() => portalOnay(8801)); await bekle(150); await A.p.click('#cYes'); await sakin(...H); await bekle(200); await sakin(...H);
  const o1 = (await A.p.evaluate(() => JSON.parse(JSON.stringify(db.musSiparis.find(o => o.portalId === 8801) || null))));
  T('P1 portal 5 adet, stok 3 → bekleyen sipariş (3 teslim, 2 bekler); stok 0, eksi anahtar yok', o1 && o1.satirlar[0].teslim === 3 && so(SK('L-ana')) === 0 && eksiAnahtar().length === 0, { o1: o1 && o1.satirlar, eksi: eksiAnahtar() });
  // P2 ZORLA onay (eski "yine de onayla" yolu, force) → yerelde eksiye düşer ama sunucu REDDEDER, cihaz siparişe çevirir
  await A.p.evaluate(() => { const u = db.urunler[0], r = u.renkler[0]; r.stok = 2; syncStok(u); b2Etiket({ tur: 'stok', aciklama: 'sayım' }); save(); }); await sakin(...H);
  await portal(A, 8802, 4); await sakin(...H); await A.p.evaluate(() => portalOnay(8802, 400, true)); await bekle(200); await sakin(...H); await bekle(400); await sakin(...H);
  const o2 = await A.p.evaluate(() => JSON.parse(JSON.stringify(db.musSiparis.find(o => o.kaynak === 'portal' && o.kaynakSatisId && db.satislar.every(s => s.id !== o.kaynakSatisId || s.siparisId)) || null)));
  T('P2 ZORLA portal onayı (force, stok 2, istenen 4): sunucu stok reddetti, sipariş kaybolmadı (kaynak portal), 2 teslim; stok 0, EKSİ anahtar yok, cihazda da eksi yok',
    o2 && so(SK('L-ana')) === 0 && eksiAnahtar().length === 0 && await A.p.evaluate(() => db.urunler[0].renkler[0].stok) >= 0 && (await durum(A)).r === 0, { o2: o2 && o2.satirlar, st: so(SK('L-ana')), eksi: eksiAnahtar(), d: await durum(A) });
  const bp2 = await Promise.all([A, B].map(X => X.p.evaluate(() => db.bekleyenPortal.some(o => o.id === 8802))));
  T('P2 siparişe çevrilen portal kaydı onay bekleyen listesine GERİ DÖNMEDİ (iki cihazda da; ikinci kez onaylanamaz)', bp2.every(v => !v) && o2 && o2.portalId === 8802, { bp2, portalId: o2 && o2.portalId });
  // P3 iki cihaz çevrimdışıyken son 3 adedi iki ayrı portal siparişiyle onaylar
  await A.p.evaluate(() => { const u = db.urunler[0], r = u.renkler[0]; r.stok = 3; syncStok(u); b2Etiket({ tur: 'stok', aciklama: 'sayım' }); save(); }); await sakin(...H);
  await portal(A, 8803, 3); await portal(B, 8804, 3); await sakin(...H);
  await agKes(A); await agKes(B); await A.p.evaluate(() => portalOnay(8803)); await B.p.evaluate(() => portalOnay(8804)); await bekle(300);
  await agAc(A); await sakin(A); await agAc(B); await sakin(...H); await bekle(500); await sakin(...H);
  const sipler = skHepsi('musSiparis').filter(o => [8803, 8804].includes(o.portalId)), satilan = skHepsi('satislar').filter(s => [8803, 8804].includes(s.portalId) && !s.iptal);
  T('P3 iki cihaz aynı son 3 adedi aynı anda onayladı: stok 0, EKSİYE DÜŞMEDİ; teslim edilen toplam 3, kalanı siparişte; red kalmadı',
    so(SK('L-ana')) === 0 && eksiAnahtar().length === 0 && sipler.reduce((a, o) => a + o.satirlar[0].teslim, 0) + satilan.reduce((a, s) => a + s.kalemler[0].mik, 0) === 3
      && sipler.reduce((a, o) => a + o.satirlar[0].istenen, 0) + satilan.reduce((a, s) => a + s.kalemler[0].mik, 0) === 6 && (await durum(A)).r + (await durum(B)).r === 0,
    { sipler: sipler.map(o => [o.portalId, o.satirlar[0]]), satilan: satilan.map(s => [s.portalId, s.kalemler[0].mik]), eksi: eksiAnahtar() }); }

// ================= B kırık seri: rastgele işlemlerde parça korunumu =================
{ const IC = 4, toplam = () => { let t = 0; for (const L of ['L-ana', 'L-2']) { t += IC * so(GK(L)) / 1000; for (const b of ['S', 'M', 'L', 'XL']) t += so(GK(L + '~K:' + b)) / 1000; }
    for (const k of skHepsi('kirikTransfer')) if (!k.iptal) for (const z of k.satirlar) t += z.adet - z.teslim; return t; };
  const t0 = toplam(); let tohum = 50505; const rnd = (n) => { tohum = (tohum * 1103515245 + 12345) % 2147483648; return tohum % n; };
  const say = { boz: 0, tamamla: 0, transfer: 0, teslim: 0, iptal: 0 };
  for (let i = 0; i < 60; i++) { const L = rnd(2) ? 'L-ana' : 'L-2', K = rnd(5);
    const yapildi = await A.p.evaluate(([L, K, r1, r2]) => { const u = urun(9301), r = u.renkler[0], par = _spKirik(r, L), seri = _spLokStok(r, L); const acik = (db.kirikTransfer || []).filter(t => !t.iptal && t.durum !== 'teslim');
      if (K === 0 && seri >= 1) { seriDonustur(9301, 0, L, 1, 'boz'); return 'boz'; }
      if (K === 1 && ['S', 'M', 'L', 'XL'].every(b => (+par[b] || 0) >= 1)) { seriDonustur(9301, 0, L, 1, 'tamamla'); return 'tamamla'; }
      if (K === 2) { const bd = ['S', 'M', 'L', 'XL'].filter(b => (+par[b] || 0) > 0); if (bd.length) { const b = bd[r1 % bd.length]; kirikTransferKaydet(9301, 0, L, L === 'L-ana' ? 'L-2' : 'L-ana', { [b]: 1 + (r2 % Math.min(2, par[b])) }); return 'transfer'; } }
      if (K === 3 && acik.length) { const t = acik[r1 % acik.length]; kirikTransferTeslim(t.id, t.satirlar.map(z => Math.min(z.adet - z.teslim, 1 + (r2 % 2)))); return 'teslim'; }
      if (K === 4 && acik.length) { kirikTransferIptal(acik[r1 % acik.length].id); return 'iptal'; }
      return null; }, [L, K, rnd(1000), rnd(1000)]);
    if (yapildi) { say[yapildi]++; await sakin(A, B); } }
  try { await A.p.evaluate(() => closeM()); } catch (e) { /* kapalı */ }
  console.log('BİLGİ B işlemler: ' + JSON.stringify(say));
  T(`B 60 rastgele kırık işlem (${Object.entries(say).map(([k, v]) => k + ' ' + v).join(', ')}): seri × 4 + parça + yoldaki toplam KORUNDU (${t0} → ${toplam()}); eksi anahtar yok; sunucu hiçbirini reddetmedi`,
    toplam() === t0 && eksiAnahtar().length === 0 && (await durum(A)).r === 0 && say.boz + say.tamamla + say.transfer + say.teslim + say.iptal >= 30, { t0, t: toplam(), eksi: eksiAnahtar(), d: await durum(A) });
  // iki cihaz AYNI teslimi aynı anda alır
  const tid = await A.p.evaluate(() => { const u = urun(9301), r = u.renkler[0]; const b = ['S', 'M', 'L', 'XL'].find(b => (+_spKirik(r, 'L-ana')[b] || 0) > 0); if (!b) return null; const t = kirikTransferKaydet(9301, 0, 'L-ana', 'L-2', { [b]: 1 }); return t && t.id; }); await sakin(...H);
  if (tid != null) { const t1 = toplam(); await agKes(A); await agKes(B); await A.p.evaluate((id) => kirikTransferTeslim(id, [1]), tid); await B.p.evaluate((id) => kirikTransferTeslim(id, [1]), tid);
    await agAc(A); await sakin(A); await agAc(B); await sakin(...H); await bekle(300); await sakin(...H);
    const t = sk('kirikTransfer', tid);
    T('B iki cihaz AYNI beden transferini aynı anda teslim aldı: yalnız biri kabul (teslim 1), hedefe parça bir kez eklendi, toplam korundu, eksi yok',
      t.satirlar[0].teslim === 1 && toplam() === t1 && eksiAnahtar().length === 0, { t: t.satirlar, t1, top: toplam(), dB: await durum(B) });
    for (const X of H) await X.p.evaluate(() => { _b2.m.durum().kuyruk.filter(x => x.durum === 'reddedildi').forEach(x => _b2.m.vazgec(x.id)); }); }
  else T('B eşzamanlı teslim senaryosu için L-ana\'da parça bulunamadı (rastgele dizi) — sınanmadı', false);
  const yerel = await Promise.all([A, B].map(X => X.p.evaluate(() => { const r = urun(9301).renkler[0]; const n = (o) => Object.keys(o || {}).sort().filter(k => +o[k]).map(k => k + '=' + o[k]).join(',');
    return ['L-ana', 'L-2'].map(L => (L === aktifLok ? +r.stok : +(r.loklar || {})[L] || 0) + '|' + n(_spKirik(r, L))).join(' ; '); })));
  const sunucuGor = ['L-ana', 'L-2'].map(L => so(GK(L)) / 1000 + '|' + ['L', 'M', 'S', 'XL'].filter(b => so(GK(L + '~K:' + b))).map(b => b + '=' + so(GK(L + '~K:' + b)) / 1000).join(',')).join(' ; ');
  T('B iki cihazın yerel kırık stoğu sunucuyla AYNI (lokasyon × beden)', yerel.every(y => y === sunucuGor), { yerel, sunucuGor }); }

T('Z sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 5));
for (const X of H) { X.istemci.kapat(); await X.ctx.close().catch(() => {}); }
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
