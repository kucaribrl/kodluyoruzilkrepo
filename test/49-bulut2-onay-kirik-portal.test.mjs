// Test 49 — BULUT 2 · v184 ÖN SİPARİŞ ONAYI, BEDEN × LOKASYON KIRIK STOK, PORTAL SİPARİŞİ, TEKNİK SATIŞ KİMLİĞİ.
// GERÇEK index.html, dört cihaz (A, B yönetici · M mağaza · O ortak), Node içi SUNUCU DENETİMLİ bellek sunucusu (functions/islemUygula ile aynı
// denetim K1–K12 + rol kuralı: rezervasyon yalnız yönetici/ortak). Gerçek Firebase / emülatör DEĞİL (emülatör: test/emulator/40e–40g).
// Senaryolar S01–S24: mağaza ön sipariş açar ama ayıramaz · stok geldi bildirimi (tek, rezervasyon yapmaz) · onay ekranı (ortak onayı, kısmi) ·
// iki yöneticinin eşzamanlı onayı (biri reddedilir, iz bırakmaz) · geri al / red / ertele · teslim · özel üretim kapora + mahsup + iade + iş emri ·
// planlanan üretim · kırık parça lokasyon bazlı (seri boz, beden transferi kısmi teslim + iptal, bilinmeyen kova aktarımı, sayım) · sahte işlemler RED ·
// portal: stok yetmezse sipariş, müşteri yalnız kendi siparişini görür, kısmi teslim görünür · teknik satış kimliği (çakışmaz, çakışırsa kayıpsız
// yeniden gönderilir, çevrimdışı yeniden gönderimde aynı kalır) · eski kayıtlar bozulmaz · ölçüm (yazım / okuma / süre).
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { bellekSunucu } from '../js/bulut2/bellek-sunucu.mjs';
import { kararliJSON, kayitTemizle, ozetle } from '../js/bulut2/cekirdek.mjs';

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
console.log('ORTAM: gerçek index.html, Node içi SUNUCU DENETİMLİ bellek sunucusu + rol kuralı (gerçek Firebase / emülatör DEĞİL)');
const SEED = await (async () => { const c = await br.newContext({ serviceWorkers: 'block' }); await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  const p = await c.newPage(); await p.goto(U + '/'); await p.waitForFunction(() => typeof seed === 'function'); const v = await p.evaluate(() => JSON.stringify(seed())); await c.close(); return JSON.parse(v); })();

const RID = 'r_d4949494-4949-4494-9494-494949494949', RID2 = 'r_e4949494-4949-4494-9494-494949494949', RID3 = 'r_f4949494-4949-4494-9494-494949494949';
const ESKI_SATIS = 1500, ESKI_IADE = 1501, ESKI_SP = 1600;
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  d.lokasyonlar = [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }, { id: 'L-2', ad: 'İkinci Mağaza', tip: 'magaza' }, { id: 'L-dep', ad: 'Depo', tip: 'depo' }];
  const seri = { birim: 'seri', seri: 4, bedenler: [{ beden: 'S', adet: 1 }, { beden: 'M', adet: 1 }, { beden: 'L', adet: 1 }, { beden: 'XL', adet: 1 }] };
  d.urunler = [{ id: 9201, ad: 'Sentetik Polo', kod: 'SNT91', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 0, loklar: { 'L-ana': 0, 'L-2': 0, 'L-dep': 20 },
    renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '8690000000491', rid: RID, stok: 0, loklar: { 'L-ana': 0, 'L-2': 0, 'L-dep': 20 } }], _m: 1790000000000 },
    { id: 9301, ad: 'Sentetik Seri Gömlek', kod: 'SNT92', kat: 'Test', ...seri, satis: 25, alis: 10, pb: 'TL', stok: 2, loklar: { 'L-ana': 2 },
      renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '8690000000492', rid: RID2, stok: 2, loklar: { 'L-ana': 2 }, kirikLok: { 'L-ana': { S: 2 }, 'L-2': { M: 3 } } }], _m: 1790000000000 },
    /* v184 öncesi lokasyonsuz eski kırık stok (renk.kirik, kirikLok yok) — çok lokasyonlu işletmede "bilinmeyen" kovaya geçer, sessizce bir lokasyona atanmaz */
    { id: 9302, ad: 'Sentetik Eski Kırık', kod: 'SNT93', kat: 'Test', ...seri, satis: 25, alis: 10, pb: 'TL', stok: 0, loklar: { 'L-ana': 0 },
      renkler: [{ ad: 'Lacivert', hex: '#112244', barkod: '8690000000493', rid: RID3, stok: 0, loklar: { 'L-ana': 0 }, kirik: { S: 2, L: 1 } }], _m: 1790000000000 }];
  d.cariler = [{ id: 9001, ad: 'Sentetik Müşteri A', tip: 'musteri', bakiye: 0 }, { id: 9002, ad: 'Sentetik Müşteri B', tip: 'musteri', bakiye: 0 }];
  d.hesaplar = [{ id: 9101, ad: 'Nakit Kasa', tur: 'nakit', lokId: 'L-ana', bakiye: 1000 }];
  /* eski kayıtlar: küçük (cihaz no'lu) satış kimliği + ona bağlı iade, ön ödemeli eski tip bekleyen sipariş (tur yok) — dokunulmamalı */
  d.satislar = [{ id: ESKI_SATIS, tip: 'satis', lokId: 'L-ana', mid: 9001, mus: 'Sentetik Müşteri A', tarih: 1780000000000, kalemler: [{ uid: 9201, urun: 'Sentetik Polo', mik: 1, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Siyah', rid: RID, mik: 1 }] }],
    araToplam: 100, iskonto: 0, tutar: 100, odenen: 100, kesik: 0, pb: 'TL', satisKur: 1, durum: 'tamam', odemeler: [], _m: 1780000000000 },
    { id: ESKI_IADE, tip: 'iade', lokId: 'L-ana', mid: 9001, mus: 'Sentetik Müşteri A', tarih: 1780000100000, kaynakId: ESKI_SATIS, kalemler: [{ uid: 9201, urun: 'Sentetik Polo', mik: 1, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Siyah', rid: RID, mik: 1 }] }],
      araToplam: 100, iskonto: 0, tutar: 100, odenen: 0, kesik: 0, pb: 'TL', satisKur: 1, durum: 'tamam', odemeler: [], _m: 1780000100000 }];
  d.musSiparis = [{ id: ESKI_SP, tip: 'siparis', tarih: 1780000200000, lokId: 'L-ana', mid: 9002, mus: 'Sentetik Müşteri B', pb: 'TL', satisKur: 1, iskonto: 0, vadeFarki: 0, kdv: 0, onOdeme: 100, teslimler: [],
    satirlar: [{ uid: 9201, urun: 'Sentetik Polo', birim: 'adet', fiyat: 100, renk: 'Siyah', rid: RID, istenen: 1, teslim: 0, rezerve: 0 }], durum: 'bekliyor', _m: 1780000200000 }];
  d.kurUSD = 40; d.ornek = false; d._tomb = {}; d.kurTarih = Date.now(); d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000, ms: 1000, tr: 1000, kt: 1000, up: 1000, ie: 1000 }; return JSON.stringify(d); }

const SAYFA_ADAPTOR = ([kul, rol]) => { window.__b2TestKul = kul; window.__b2TestSunucuKipi = true; window.__b2TestRol = rol;
  window.__b2TestAdaptor = () => ({ tur: 'kopru',
    uygula: (op) => window.__b2Kopru('uygula', JSON.stringify(op)), varMi: (id) => window.__b2Kopru('varMi', id), bosMu: () => window.__b2Kopru('bosMu'),
    yazimlariBekle: () => window.__b2Kopru('yazimlariBekle'), islemleriOku: () => window.__b2Kopru('islemleriOku'), ozetOku: () => window.__b2Kopru('ozetOku'),
    yenidenOku: (op) => window.__b2Kopru('yenidenOku', JSON.stringify(op)),
    dinle(alanlar, cb, hataCb, bCb) { window.__b2Gelen = cb; window.__b2Baglanti = bCb; window.__b2Kopru('dinle', JSON.stringify(alanlar)); return () => { window.__b2Gelen = null; }; } }); };
const ROLLER = { 'uid-A': 'admin', 'uid-B': 'admin', 'uid-M': 'magaza', 'uid-O': 'ortak' };
const sunucu = bellekSunucu({ sunucuDenetim: true, rolBul: (k) => ROLLER[k] || 'admin' }); const SAYFA_HATA = [];
const br2 = br;
async function cihaz(ad, { db = null, lok = 'L-ana', no, rol = 'admin' } = {}) {
  const c = await br2.newContext({ serviceWorkers: 'block' }); const C = { ad, ctx: c, istemci: sunucu.istemci(), ops: [] };
  await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  await c.exposeBinding('__b2Kopru', async ({ page }, kom, arg) => { const ist = page.__istemci;
    if (kom === 'uygula') { const op = JSON.parse(arg); C.ops.push(op); return ist.uygula(op); }
    if (kom === 'dinle') { ist.dinle(JSON.parse(arg), (p) => { page.__sira = (page.__sira || Promise.resolve()).then(() => page.evaluate((p) => window.__b2Gelen && window.__b2Gelen(p), p).catch(() => {})); }, () => {}, (b) => { page.evaluate((b) => window.__b2Baglanti && window.__b2Baglanti(b), b).catch(() => {}); }); return null; }
    if (kom === 'yenidenOku') return ist.yenidenOku(JSON.parse(arg));
    if (kom === 'varMi') return ist.varMi(arg); if (kom === 'bosMu') return ist.bosMu(); if (kom === 'yazimlariBekle') return ist.yazimlariBekle();
    if (kom === 'islemleriOku') return ist.islemleriOku(); if (kom === 'ozetOku') return ist.ozetOku(); });
  await c.addInitScript(SAYFA_ADAPTOR, ['uid-' + ad, rol]);
  const h = await c.newPage(); await h.goto(U + '/hazirla');
  await h.evaluate(([KEY, v, n, lok]) => { localStorage.clear(); if (v) localStorage.setItem(KEY, v); localStorage.setItem('iq_cihaz_no', String(n)); localStorage.setItem('iq_bulutMimari', '2'); localStorage.setItem('iq_aktifLok', lok); }, [KEY, db, no, lok]); await h.close();
  const p = await c.newPage(); p.__istemci = C.istemci; C.p = p; p.on('pageerror', e => SAYFA_HATA.push(ad + ': ' + e.message));
  await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof bulut2Baslat === 'function', null, { timeout: 20000 });
  await p.evaluate(async (rol) => { bulutKul = { rol, ad: 'Test ' + rol }; await bulut2Baslat(); }, rol);
  return C; }
const durum = (C) => C.p.evaluate(() => { const d = _b2.m.durum(); return { b: d.bekleyen, r: d.reddedilen, h: d.hatali, hata: d.kuyruk.filter(x => x.hata).map(x => x.hata) }; });
async function sakin(...cs) { for (let i = 0; i < 120; i++) { await bekle(60); let hepsi = true; for (const C of cs) { if ((await durum(C)).b) hepsi = false; } if (hepsi) { await bekle(300); return true; } } return false; }
const vazgecHepsi = (C) => C.p.evaluate(() => { _b2.m.durum().kuyruk.filter(x => x.durum === 'reddedildi').forEach(x => _b2.m.vazgec(x.id)); });
const so = (k) => sunucu.ozet.get(k) || 0;
const SK = (l) => `u|9201|${encodeURIComponent('r:' + RID)}|${encodeURIComponent(l)}`;
const GK = (l) => `u|9301|${encodeURIComponent('r:' + RID2)}|${encodeURIComponent(l)}`, EK = (l) => `u|9302|${encodeURIComponent('r:' + RID3)}|${encodeURIComponent(l)}`;
const agKes = async (C) => { C.istemci.agKes(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(false)); };
const agAc = async (C) => { C.istemci.agAc(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(true)); };
const ov = (C) => C.p.evaluate(() => (document.getElementById('ov') || {}).innerText || '');
const tost = (C) => C.p.evaluate(() => ($('toast') || {}).textContent || '');
const kapat = (C) => C.p.evaluate(() => { try { closeM(); } catch (e) { /* kapalı */ } });
const sp = (C, id) => C.p.evaluate((id) => JSON.parse(JSON.stringify((db.musSiparis || []).find(o => o.id === id) || null)), id);
const sonSp = (C) => C.p.evaluate(() => JSON.parse(JSON.stringify((db.musSiparis || []).slice(-1)[0] || null)));
const sk = (L, id) => { const v = sunucu.kayit.get(L + '\u0000' + String(id)); return v && v.j ? JSON.parse(v.j) : null; };
const anlik = () => JSON.stringify([[...sunucu.ozet.entries()].sort(), [...sunucu.kayit.entries()].sort(), sunucu.islemler.size]);
/* cihazın kullanıcısıyla doğrudan sunucuya giden SAHTE işlem (istemci atlanır): kural / denetim reddetmeli ve sunucuda hiçbir şey değişmemeli */
let sira = 0;
const kay = (L, r) => { const v = sunucu.kayit.get(L + '\u0000' + String(r.id)); return { L, id: String(r.id), j: kararliJSON(kayitTemizle(L, r)), o: v && v.j ? ozetle(v.j) : null }; };
async function sahte(C, ad, tur, etki, kayitlar, ipucu) { const op = { id: 'sahte' + (++sira), grup: 'gs' + sira, parca: 1, parcaSayisi: 1, surum: 1, kul: 'uid-' + C.ad, cihaz: C.ad, tarih: Date.now(), aciklama: 'sahte ' + tur, lokId: null,
  etki, anahtarlar: Object.keys(etki), kayitlar, skalerler: [], tur, kesik: 0, cariAnahtar: null, kasaAnahtar: null };
  const once = anlik(); const r = await sunucu.istemci().uygula(op); const ayni = anlik() === once;
  T(ad, r.sonuc === 'red' && ayni && (!ipucu || new RegExp(ipucu).test(r.mesaj || '')), { sonuc: r.sonuc, ayni, mesaj: r.mesaj }); }

const A = await cihaz('A', { db: veri(), no: 11 }); await sakin(A);
const B = await cihaz('B', { no: 22 }), M = await cihaz('M', { no: 33, rol: 'magaza' }), O = await cihaz('O', { no: 44, rol: 'ortak' }); await sakin(A, B, M, O); await bekle(400);
const H = [A, B, M, O];

// ---------- S01 mağaza normal ön sipariş açar (ödeme yok, borç yok, stok değişmez) ----------
const c0 = so('c|9001|bakiye'), h0 = so('h|9101|bakiye');
await M.p.evaluate(() => spYeniForm('on')); await M.p.selectOption('#spn-m', '9001'); await M.p.fill('#spn-tah', '2026-12-20');
await M.p.selectOption('#spn-u', '9201'); await M.p.dispatchEvent('#spn-u', 'change'); await M.p.fill('#spn-q', '3'); await M.p.click('#ov button:has-text("Satıra ekle")');
await M.p.click('#ov button:has-text("Siparişi Kaydet")'); await sakin(...H);
const o1 = await sonSp(M);
T('S01 mağaza NORMAL ön sipariş açtı (3 adet, tür "on", tahmini teslim): sunucu kabul etti; cari, kasa, stok DEĞİŞMEDİ; ödeme alanı yok',
  o1 && o1.tur === 'on' && o1.satirlar[0].istenen === 3 && o1.tahmini && sk('musSiparis', o1.id) && so('c|9001|bakiye') === c0 && so('h|9101|bakiye') === h0 && so(SK('L-ana')) === 0 && !o1.onOdeme && o1.kapora == null, o1);

// ---------- S02 mağaza AYIRAMAZ: ekranda düğme yok, işlev reddeder; sahte rezervasyon işlemi sunucuda RED ----------
await M.p.evaluate((id) => spDetay(id), o1.id); const d2 = await ov(M);
const r2 = await M.p.evaluate((id) => spOnayla(id, [1]), o1.id); const t2 = await tost(M); await kapat(M);
T('S02 mağaza ekranında "Onayla ve ayır" yok; spOnayla 0 döndü ("yalnız yönetici / ortak")', !/Onayla ve ayır/.test(d2) && r2 === 0 && /yönetici/.test(t2), { d2: d2.slice(0, 200), t2 });

// ---------- S03 stok geldi (depo → mağaza transferi) → kalıcı bildirim; REZERVASYON YAPMAZ ----------
await A.p.evaluate(() => { transferForm(); trSatirEkle(9201, 'Sentetik Polo', 'Siyah', 5); $('tr-from').value = 'L-dep'; $('tr-to').value = 'L-ana'; transferKaydet(); }); await sakin(...H);
await A.p.evaluate((id) => transferTeslim(id), await A.p.evaluate(() => db.transferler.slice(-1)[0].id)); await sakin(...H); await bekle(300); await sakin(...H);
const bn = await A.p.evaluate(() => JSON.parse(JSON.stringify((db.spBildirim || []).filter(b => b.uid === 9201))));
const b0 = bn[0] || {}, tal = (b0.talepler || []).find(t => t.siparisId === o1.id) || {}, st0 = (b0.stok || [])[0] || {};
T('S03 stok geldi bildirimi: ürün, renk, gelen (L-ana 5), açık ön sipariş toplamı, müşteri, istenen, sipariş tarihi, tahmini teslim, kullanılabilir, ayrılabilir',
  bn.length === 1 && b0.urun === 'Sentetik Polo' && b0.renk === 'Siyah' && b0.gelen.some(g => g.lok === 'L-ana' && g.adet === 5) && b0.acikToplam >= 3 && tal.mus === 'Sentetik Müşteri A'
    && tal.istenen === 3 && tal.tarih && tal.tahmini && st0.kullanilabilir === 5 && st0.ayrilabilir === 5 && b0.ayrilabilir >= 3, b0);
T('S03 bildirim REZERVASYON YAPMADI: sunucuda rezerve 0, satılabilir 5, sipariş hâlâ "bekliyor"', so(SK('L-ana~R')) === 0 && so(SK('L-ana')) === 5000 && (await sp(A, o1.id)).durum === 'bekliyor');

// ---------- S04 bildirim tekrarlanmaz (aynı işlemden ikinci kez; öteki cihazlarda tek kopya) ----------
const tOp = A.ops.filter(o => o.tur === 'transfer').slice(-1)[0];
await A.p.evaluate((op) => _spStokGeldi([op]), tOp); await bekle(200); await sakin(...H);
const say = await Promise.all(H.map(C => C.p.evaluate(() => (db.spBildirim || []).filter(b => b.uid === 9201).length)));
T('S04 aynı stok girişinden ikinci bildirim OLUŞMADI; dört cihazda da tek bildirim (yalnız işlemi sunucuya kabul ettiren cihaz üretir)', say.every(n => n === 1), say);

// ---------- S05 mağazanın sahte rezervasyon işlemi → sunucu RED, iz yok ----------
{ const o = await sp(M, o1.id); const y = JSON.parse(JSON.stringify(o)); y.satirlar[0].rezerve = 1; y.onaylar = [...(y.onaylar || []), { t: Date.now(), kul: 'M', tur: 'onay', satir: 0, adet: 1 }]; y.durum = 'kismen_hazir';
  await sahte(M, 'S05 MAĞAZA kullanıcısının doğrudan sunucuya rezervasyon işlemi → RED (kural: rezervasyon yalnız yönetici / ortak); sunucuda hiçbir şey değişmedi', 'siparis', { [SK('L-ana')]: -1000, [SK('L-ana~R')]: 1000 }, [kay('musSiparis', y)], 'yönetici'); }

// ---------- S06 ortak, Ön Sipariş Onayları ekranından KISMİ onay verir ----------
const o2 = await (async () => { await B.p.evaluate(() => spYeniForm('on')); await B.p.selectOption('#spn-m', '9002'); await B.p.selectOption('#spn-u', '9201'); await B.p.dispatchEvent('#spn-u', 'change');
  await B.p.fill('#spn-q', '4'); await B.p.click('#ov button:has-text("Satıra ekle")'); await B.p.click('#ov button:has-text("Siparişi Kaydet")'); await sakin(...H); return sonSp(B); })();
await O.p.evaluate(() => onSiparisOnay('eski')); const e6 = await ov(O);
const gi = await O.p.evaluate((id) => { const G = window._onayG || []; for (let g = 0; g < G.length; g++) for (let t = 0; t < G[g].talepler.length; t++) if (G[g].talepler[t].o.id === id) return [g, t]; return null; }, o1.id);
T('S06 onay ekranı (ortak): ürün/renk/lokasyon grubunda iki müşteri tarih sırasıyla, açık talep 8 (eski sipariş 1 dahil), kullanılabilir 5',
  /Sentetik Müşteri A/.test(e6) && /Sentetik Müşteri B/.test(e6) && /kullanılabilir 5/.test(e6) && /açık talep 8/.test(e6) && e6.indexOf('Sentetik Müşteri A') < e6.lastIndexOf('#' + o2.id) && gi, { e6: e6.slice(0, 600), gi });
await O.p.fill(`#on-${gi[0]}-${gi[1]}`, '2'); await O.p.click(`#ov .exrow:has(#on-${gi[0]}-${gi[1]}) button:has-text("✓")`); await sakin(...H);
const o1b = await sp(A, o1.id);
T('S06 ORTAK onayı kabul edildi: 2 adet ayrıldı (kısmen hazır), geçmişte "onay" kaydı, sunucuda rezerve 2 · satılabilir 3', o1b.satirlar[0].rezerve === 2 && o1b.durum === 'kismen_hazir' && o1b.onaylar.some(e => e.tur === 'onay' && e.adet === 2)
  && so(SK('L-ana~R')) === 2000 && so(SK('L-ana')) === 3000, { o1b, R: so(SK('L-ana~R')) });

// ---------- S07 iki yönetici AYNI ANDA son 3 adedi aynı siparişe ayırır → biri kabul, öteki RED; iz bırakmaz ----------
await agKes(A); await agKes(B);
await A.p.evaluate((id) => spOnayla(id, [3]), o2.id); await B.p.evaluate((id) => spOnayla(id, [3]), o2.id);
await agAc(A); await sakin(A); await agAc(B); await sakin(...H);
const dA = await durum(A), dB = await durum(B), o2b = await sp(A, o2.id), o2B = await sp(B, o2.id);
T('S07 eşzamanlı onay: A kabul, B reddedildi; sunucuda rezerve 5 (2+3), satılabilir 0 — eksiye düşmedi, çift ayırma yok', dA.r === 0 && dB.r === 1 && so(SK('L-ana~R')) === 5000 && so(SK('L-ana')) === 0
  && o2b.satirlar[0].rezerve === 3 && o2b.onaylar.filter(e => e.tur === 'onay').length === 1, { dA, dB, R: so(SK('L-ana~R')), o2b: o2b.onaylar });
T('S07 reddedilen onay B\'de İZ BIRAKMADI (sunucudaki tek onay kaydına döndü)', o2B.satirlar[0].rezerve === 3 && o2B.onaylar.filter(e => e.tur === 'onay').length === 1 && await B.p.evaluate(() => db.urunler[0].renkler[0].stok) === 0, o2B);
await vazgecHepsi(B);

// ---------- S08 ortak onayı geri alır; S09 red ve ertele ----------
await O.p.evaluate((id) => spRezerveBirak(id), o2.id); await sakin(...H);
const o2c = await sp(A, o2.id);
T('S08 ortak onayı GERİ ALDI: 3 adet satılabilire döndü (rezerve 2, satılabilir 3), geçmişte "geriAl"', o2c.satirlar[0].rezerve === 0 && o2c.onaylar.some(e => e.tur === 'geriAl' && e.adet === 3) && so(SK('L-ana~R')) === 2000 && so(SK('L-ana')) === 3000, o2c.onaylar);
await A.p.evaluate((id) => spReddet(id, 0, 'şimdilik ayrılmayacak'), o2.id); await A.p.evaluate((id) => spErtele(id, 0, 7), o2.id); await sakin(...H);
await A.p.evaluate(() => onSiparisOnay()); const e9 = await ov(A); await kapat(A);
const o2d = await sp(O, o2.id);
T('S09 red ve ertele: geçmişte "red" + "ertele" (öteki cihazda da), stok değişmedi; onay ekranında "ertelendi" görünür ve sona alınır', o2d.onaylar.some(e => e.tur === 'red') && o2d.onaylar.some(e => e.tur === 'ertele' && e.kadar > Date.now())
  && so(SK('L-ana')) === 3000 && /ertelendi/.test(e9), { e9: e9.slice(0, 400) });
await A.p.evaluate(() => onayGecmisi()); const g9 = await ov(A); await kapat(A);
T('S09 onay geçmişi ekranı onay / geri al / red / ertele kayıtlarını kullanıcıyla listeler', /✅/.test(g9) && /↩️/.test(g9) && /⏸/.test(g9) && /Test ortak/.test(g9), g9.slice(0, 300));

// ---------- S10 teslim: kendi rezervesi bırakılır, fiziksel stok düşer, satış + cari yalnız teslim kadar ----------
const cA = so('c|9001|bakiye');
await A.p.evaluate((id) => spTeslimForm(id), o1.id); await A.p.click('#ov button:has-text("Teslim Et")'); await sakin(...H);
const o1c = await sp(A, o1.id), s10 = await A.p.evaluate((id) => JSON.parse(JSON.stringify(db.satislar.filter(s => s.siparisId === id).slice(-1)[0] || null)), o1.id);
T('S10 teslim 3 (2 ayrılmış + 1 satılabilir): bağlı satış 3 × 100, cari +300, rezerve 0, satılabilir 2, sipariş tamamlandı', s10 && s10.kalemler[0].mik === 3 && so('c|9001|bakiye') - cA === 30000
  && so(SK('L-ana~R')) === 0 && so(SK('L-ana')) === 2000 && o1c.durum === 'tamamlandi', { s10: s10 && s10.kalemler, c: so('c|9001|bakiye') - cA });

// ---------- S11–S13 özel üretim: kapora (avans), iş emri bağlantısı (bir kez), teslimde mahsup, kalan kapora iadesi ----------
await A.p.evaluate(() => spYeniForm('ozel')); await A.p.selectOption('#spn-m', '9001'); await A.p.fill('#spn-acik', 'Logo nakışlı');
await A.p.selectOption('#spn-u', '9201'); await A.p.dispatchEvent('#spn-u', 'change'); await A.p.fill('#spn-q', '2'); await A.p.click('#ov button:has-text("Satıra ekle")'); await A.p.click('#ov button:has-text("Siparişi Kaydet")'); await sakin(...H);
const oz = await sonSp(A); const cK = so('c|9001|bakiye'), hK = so('h|9101|bakiye');
await A.p.evaluate((id) => spKaporaForm(id), oz.id); await A.p.fill('#sp-od', '500'); await A.p.click('#ov button:has-text("Kaporayı Al")'); await sakin(...H);
const hk = await A.p.evaluate((id) => JSON.parse(JSON.stringify(db.hareketler.filter(h => h.siparisId === id))), oz.id);
T('S11 özel üretim + kapora 500: müşteri AVANSI (cari −500, kasa +500, siparişe bağlı tahsilat); stok ve rezerve değişmedi', oz.tur === 'ozel' && (await sp(A, oz.id)).kapora === 500 && so('c|9001|bakiye') - cK === -50000
  && so('h|9101|bakiye') - hK === 50000 && hk.length === 1 && hk[0].tip === 'tahsilat' && so(SK('L-ana')) === 2000, { hk, c: so('c|9001|bakiye') - cK });
await A.p.evaluate(() => spIsEmriHazirla(9201, 'Siyah')); await bekle(400); await A.p.evaluate(() => kaydetIsEmri()); await sakin(...H);
const ozIe = await sp(A, oz.id), ie = await A.p.evaluate(() => JSON.parse(JSON.stringify(db.isemirleri.slice(-1)[0] || null)));
await A.p.evaluate(() => spIsEmriHazirla(9201, 'Siyah')); const t12 = await tost(A); await kapat(A);
T('S12 ön siparişlerden iş emri: açık talepler iş emrine BAĞLANDI; ikinci kez hazırlamada aynı talep TEKRAR girmez', ie && ozIe.satirlar[0].isEmriId === ie.id && /açık talep yok/.test(t12), { isEmriId: ozIe.satirlar[0].isEmriId, ie: ie && ie.id, t12 });
const cT = so('c|9001|bakiye');
await A.p.evaluate((id) => spTeslimForm(id), oz.id); await A.p.click('#ov button:has-text("Teslim Et")'); await sakin(...H);
const ozT = await sp(A, oz.id);
T('S13 özel üretim teslim 2 × 100: satış bedeli kapora avansından MAHSUP (kaporaMahsup 200); cari net +200 (avans −500 → −300)', ozT.durum === 'tamamlandi' && +ozT.kaporaMahsup === 200 && so('c|9001|bakiye') - cT === 20000, { m: ozT.kaporaMahsup, c: so('c|9001|bakiye') - cT });
const hI = so('h|9101|bakiye'), cI = so('c|9001|bakiye');
await A.p.evaluate((id) => spKaporaIade(id), oz.id); await sakin(...H);
T('S13 kalan kapora (300) AYRI işlemle iade: kasa −300, cari +300 (müşteri alacağı kapandı)', so('h|9101|bakiye') - hI === -30000 && so('c|9001|bakiye') - cI === 30000, { h: so('h|9101|bakiye') - hI });

// ---------- S14 planlanan üretim: fiziksel stok değil, rezervasyon değil; ihtiyaç raporu ----------
const st14 = so(SK('L-ana')), R14 = so(SK('L-ana~R'));
await A.p.evaluate(() => uretimPlanForm()); await A.p.selectOption('#up-u', '9201'); await A.p.dispatchEvent('#up-u', 'change'); await A.p.fill('#up-q', '10'); await A.p.click('#ov button:has-text("Planı Kaydet")'); await sakin(...H);
const e14 = await ov(A); await kapat(A);
T('S14 planlanan üretim 10: rapor "planlanan / talep / talep edilmemiş" ve ihtiyacı gösterir; stok ve rezerve DEĞİŞMEDİ', /Planlanan üretim 10/.test(e14) && /henüz talep edilmemiş 10/.test(e14) && /fiziksel stok değil, rezervasyon değil/.test(e14.toLocaleLowerCase('tr-TR')) && /üretim ihtiyacı/.test(e14.toLocaleLowerCase('tr-TR'))
  && so(SK('L-ana')) === st14 && so(SK('L-ana~R')) === R14, e14.slice(0, 400));

// ---------- S15 kırık parça lokasyon bazlı: her lokasyon ayrı anahtar; başka lokasyonun parçası burada satılamaz; eski lokasyonsuz stok "bilinmeyen" ----------
await A.p.evaluate(() => kirikStokEkrani()); const e15 = await ov(A); await kapat(A);
const kulM = await A.p.evaluate(() => [spKullanilabilir({ uid: 9301, renk: 'Siyah', rid: db.urunler.find(u => u.id === 9301).renkler[0].rid, beden: 'M' }, 'L-2'), spAyrilabilir({ uid: 9301, renk: 'Siyah', rid: db.urunler.find(u => u.id === 9301).renkler[0].rid, beden: 'M' }, 'L-ana')]);
T('S15 kırık stok beden × lokasyon: sunucuda L-ana S2, L-2 M3 ayrı; L-ana\'da M tek parçası 0 (L-2\'nin parçası burada ayrılamaz); ekranda tablo + "Bilinmeyen" satırı',
  so(GK('L-ana~K:S')) === 2000 && so(GK('L-2~K:M')) === 3000 && so(GK('L-ana~K:M')) === 0 && kulM[0] === 3 && kulM[1] === 0 && /İkinci Mağaza/.test(e15) && /Bilinmeyen/.test(e15), { kulM, e15: e15.slice(0, 300) });
T('S15 eski lokasyonsuz kırık stok (çok lokasyon) SESSİZCE atanmadı: "bilinmeyen" kovada S2 L1, hiçbir lokasyonda değil', so(EK('~K:S')) === 2000 && so(EK('~K:L')) === 1000 && so(EK('L-ana~K:S')) === 0);

// ---------- S16 tam seri ↔ kırık parça dönüşümü (K11) ----------
await A.p.evaluate(() => seriDonustur(9301, 0, 'L-ana', 1, 'boz')); await sakin(...H);
T('S16 1 tam seri bozuldu (L-ana): seri 2 → 1, parçalar S 2→3, M/L/XL +1 — sunucu K11 kabul etti', so(GK('L-ana')) === 1000 && so(GK('L-ana~K:S')) === 3000 && so(GK('L-ana~K:M')) === 1000 && so(GK('L-ana~K:XL')) === 1000 && (await durum(A)).r === 0);
await sahte(A, 'S16 sahte dönüşüm: seri bozmadan 5 parça yaratmak → RED (K11), iz yok', 'seriDonusum', { [GK('L-ana~K:S')]: 5000 }, [], 'K11');
await A.p.evaluate(() => seriDonustur(9301, 0, 'L-ana', 1, 'tamamla')); await sakin(...H);
T('S16 parçalardan 1 tam seri kuruldu: seri 1 → 2, her beden −1', so(GK('L-ana')) === 2000 && so(GK('L-ana~K:S')) === 2000 && so(GK('L-ana~K:M')) === 0);

// ---------- S17 beden bazlı transfer: kısmi teslim + iptal (K12) ----------
const kt = await A.p.evaluate(() => { const t = kirikTransferKaydet(9301, 0, 'L-2', 'L-ana', { M: 3 }); return t && t.id; }); await sakin(...H);
T('S17 beden transferi yola çıktı: L-2 M 3 → 0 (yolda), L-ana henüz almadı', kt && so(GK('L-2~K:M')) === 0 && so(GK('L-ana~K:M')) === 0 && sk('kirikTransfer', kt));
await O.p.evaluate((id) => kirikTransferTeslim(id, [2]), kt); await sakin(...H);
T('S17 KISMİ teslim (ortak cihazında): L-ana M +2, transfer "kismen"', so(GK('L-ana~K:M')) === 2000 && sk('kirikTransfer', kt).durum === 'kismen' && sk('kirikTransfer', kt).satirlar[0].teslim === 2);
{ const t = sk('kirikTransfer', kt); const y = JSON.parse(JSON.stringify(t)); y.satirlar[0].teslim = 5; y.durum = 'teslim';
  await sahte(A, 'S17 sahte teslim: gönderilenden fazla (5 > 3) teslim almak → RED (K12), iz yok', 'transfer', { [GK('L-ana~K:M')]: 3000 }, [kay('kirikTransfer', y)], 'K12'); }
await A.p.evaluate((id) => kirikTransferIptal(id), kt); await sakin(...H);
T('S17 iptal: teslim alınmayan 1 parça kaynağa (L-2) döndü; toplam korundu (2 + 1 = 3)', so(GK('L-2~K:M')) === 1000 && so(GK('L-ana~K:M')) === 2000 && sk('kirikTransfer', kt).iptal === true && (await durum(A)).r + (await durum(O)).r === 0);

// ---------- S18 bilinmeyen kova → lokasyon (yalnız yönetici), S19 lokasyon bazlı sayım ----------
await M.p.evaluate(() => kirikAktar(9302, 0, 'L-ana', { S: 2 })); const t18 = await tost(M);
await A.p.evaluate(() => kirikAktar(9302, 0, 'L-ana', { S: 2, L: 1 })); await sakin(...H);
T('S18 mağaza aktaramaz ("yalnız yönetici"); yönetici sayıp L-ana\'ya aktardı: bilinmeyen kova 0, L-ana S2 L1 (parça yaratılmadı, K11)', /yönetici/.test(t18) && so(EK('~K:S')) === 0 && so(EK('~K:L')) === 0 && so(EK('L-ana~K:S')) === 2000 && so(EK('L-ana~K:L')) === 1000, t18);
await sahte(A, 'S18 sahte aktarım: bilinmeyen kovadan fazlasını (yeni parça) yaratmak → RED (K11), iz yok', 'kirikAktar', { [EK('L-2~K:S')]: 4000 }, [], 'K11');
await A.p.evaluate(() => kirikSayimKaydet(9301, 0, 'L-2', { M: 4 })); await sakin(...H);
T('S19 lokasyon bazlı sayım (L-2 M: sistem 1 → sayılan 4): yalnız L-2 düzeltildi, L-ana değişmedi', so(GK('L-2~K:M')) === 4000 && so(GK('L-ana~K:M')) === 2000);

/* v278: öbür depodan isteme burada kapalı (konu: hiçbir yerde olmayan mal); o akış test 113 / 122'de */ await A.p.evaluate(() => { digerDepolar = () => []; });
// ---------- S20 portal siparişi: stok yetmezse sipariş (eksiye düşmez, rezervasyon yok), stokta olan teslim ----------
await A.p.evaluate(() => { transferForm(); trSatirEkle(9201, 'Sentetik Polo', 'Siyah', 2); $('tr-from').value = 'L-dep'; $('tr-to').value = 'L-ana'; transferKaydet(); }); await sakin(...H);
await A.p.evaluate((id) => transferTeslim(id), await A.p.evaluate(() => db.transferler.slice(-1)[0].id)); await sakin(...H);
const st20 = so(SK('L-ana'));
await A.p.evaluate(() => { db.bekleyenPortal.push({ id: 9701, mus: 'Sentetik Müşteri A', mid: 9001, tel: '', tarih: Date.now(), kalemler: [{ uid: 9201, urun: 'Sentetik Polo', mik: 5, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Siyah', rid: db.urunler[0].renkler[0].rid, mik: 5 }] }], tutar: 500 }); save(); });
await sakin(...H); await A.p.evaluate(() => portalOnay(9701)); await bekle(200);
const m20 = await A.p.evaluate(() => $('cMsg').textContent); await A.p.click('#cYes'); await sakin(...H); await bekle(200); await sakin(...H);
const ps = await A.p.evaluate(() => JSON.parse(JSON.stringify(db.musSiparis.find(o => o.portalId === 9701) || null)));
T(`S20 portal siparişi 5 adet, stok ${st20 / 1000}: "stok eksiye düşürülmez — siparişe çevrilsin mi" → bekleyen sipariş (kaynak portal), ${st20 / 1000} hemen teslim, kalan bekler; stok 0, rezerve yok`,
  /eksiye düşürülmez/.test(m20) && !/Yine de/.test(m20) && ps && ps.kaynak === 'portal' && ps.tur === 'on' && ps.satirlar[0].teslim === st20 / 1000 && ps.satirlar[0].rezerve === 0
    && st20 === 2000 && so(SK('L-ana')) === 0 && so(SK('L-ana~R')) === 0 && !(await A.p.evaluate(() => db.bekleyenPortal.some(o => o.id === 9701))), { m20, ps });

// ---------- S21 müşteri yalnız KENDİ siparişlerini görür, kısmi teslim görünür (gerçek portal "Hesabım" ekranı) ----------
const mv = await A.p.evaluate(() => JSON.parse(JSON.stringify(musVeriBelge(cari(9001)))));
const yabanci = mv.siparisler.some(o => [o2.id, ESKI_SP].includes(o.id));
await A.p.evaluate((mv) => { bulutMusteriMod = true; bulutKul = { rol: 'musteri', onay: true, uid: 'mus-9001', ad: 'Sentetik Müşteri A', mail: '' }; bulutMusVeri = mv; bulutSiparislerim = []; portalView = 'hesap';
  document.getElementById('pov').style.display = 'block'; portalCiz(); }, mv);
const p21 = await A.p.evaluate(() => document.getElementById('pov').innerText);
await A.p.evaluate(() => { document.getElementById('pov').style.display = 'none'; bulutMusteriMod = false; bulutKul = { rol: 'admin', ad: 'Test admin' }; bulutMusVeri = null; });
T('S21 müşteri belgesi yalnız o müşterinin AÇIK siparişlerini taşır (başka müşterinin siparişi yok, fiyat yok); portal "Hesabım" ekranında "Bekleyen Siparişlerim" ve kısmi teslim "2/5"',
  mv.siparisler.some(o => o.id === ps.id) && !yabanci && !JSON.stringify(mv.siparisler).includes('fiyat') && /bekleyen siparişlerim/.test(p21.toLocaleLowerCase('tr-TR')) && new RegExp(`${st20 / 1000}/5`).test(p21), { sip: mv.siparisler.map(o => o.id), p21: p21.slice(0, 400) });

// ---------- S22–S24 teknik satış kimliği ----------
const idler = await Promise.all([A, B].map(C => C.p.evaluate(() => { const L = []; for (let i = 0; i < 500; i++) L.push(teknikId()); return [L, nid('s')]; })));
const hepsi = [...idler[0][0], ...idler[1][0]], tek = new Set(hepsi);
const artan = idler.every(([L]) => L.every((v, i) => i === 0 || v > L[i - 1]));
T('S22 teknik satış kimliği: iki cihazda aynı anda 1000 kimlik hepsi FARKLI, güvenli tamsayı, cihazda hep artan; Bulut 2\'de nid("s") cihaz numarasına (1–99) dayanmaz',
  tek.size === hepsi.length && hepsi.every(Number.isSafeInteger) && artan && idler.every(([, n]) => n >= 2 ** 33), { n: tek.size });
/* ÇAKIŞMA (ikisi de çevrimdışıyken iki cihaz AYNI kimliği üretti — zorla): önce bağlanan A kabul edilir, B reddedilir → B'nin satışı YENİ kimlikle kayıpsız yeniden gönderilir */
await A.p.evaluate(() => { transferForm(); trSatirEkle(9201, 'Sentetik Polo', 'Siyah', 4); $('tr-from').value = 'L-dep'; $('tr-to').value = 'L-ana'; transferKaydet(); }); await sakin(...H);
await A.p.evaluate((id) => transferTeslim(id), await A.p.evaluate(() => db.transferler.slice(-1)[0].id)); await sakin(...H);
const bSatis = (C, id, mid = 9002) => C.p.evaluate(([id, mid]) => { const rid = db.urunler[0].renkler[0].rid;
  const data = { tip: 'satis', lokId: aktifLok, mid, mus: cari(mid).ad, kalemler: [{ uid: 9201, urun: 'Sentetik Polo', mik: 1, birim: 'adet', fiyat: 150, renkler: [{ ad: 'Siyah', rid, mik: 1 }] }],
    araToplam: 150, iskonto: 0, vadeFarki: 0, kdv: 0, kdvTutar: 0, tasima: 0, tutar: 150, odenen: 0, kesik: 0, pb: 'TL', satisKur: 1, durum: 'tamam', ekstralar: [], odemeler: [] };
  data.id = id != null ? id : nid('s'); data.tarih = Date.now(); db.satislar.push(data); applySatis(data); b2Etiket({ tur: 'satis', aciklama: 'Test satışı' }); save(); return data.id; }, [id, mid]);
const ayniId = await A.p.evaluate(() => teknikId()); const cB = so('c|9002|bakiye'), cAa = so('c|9001|bakiye');
await agKes(A); await agKes(B); await bSatis(A, ayniId, 9001); await bSatis(B, ayniId, 9002);
await agAc(A); await sakin(A); await agAc(B); await sakin(...H); await bekle(300); await sakin(...H);
const yB = await B.p.evaluate(() => JSON.parse(JSON.stringify(db.satislar.filter(s => s.mid === 9002 && s.kimlikDuzeltme))));
const iki = await Promise.all([A, B].map(C => C.p.evaluate((id) => db.satislar.filter(s => s.id === id).map(s => s.mid), ayniId)));
T('S23 kimlik ÇAKIŞMASI: önce bağlanan A\'nın satışı sunucuda AYNEN (müşteri A); B\'nin satışı kaybolmadı → YENİ kimlikle kabul edildi (eski kimlik izi tutulur); müşteri B borcu tam bir kez +150, A +150; reddedilen işlem kalmadı; iki cihazda o kimlik tek kayıt',
  sk('satislar', ayniId).mid === 9001 && yB.length === 1 && yB[0].id !== ayniId && yB[0].kimlikDuzeltme.eski === ayniId && sk('satislar', yB[0].id) && sk('satislar', yB[0].id).mid === 9002
    && so('c|9002|bakiye') - cB === 15000 && so('c|9001|bakiye') - cAa === 15000 && (await durum(B)).r === 0 && iki.every(L => L.length === 1 && L[0] === 9001), { yB: yB.map(s => s.id), c: so('c|9002|bakiye') - cB, iki, d: await durum(B) });
await agKes(B); const cid = await bSatis(B); await bekle(200); const yerel = await B.p.evaluate((id) => db.satislar.some(s => s.id === id), cid);
await agAc(B); await sakin(...H);
T('S24 çevrimdışı satış bağlanınca AYNI teknik kimlikle sunucuya gitti (yeniden kimlik verilmedi); satış numarası sunucuda atandı', yerel && sk('satislar', cid) && sk('satislar', cid).id === cid && /^M\d+-/.test(sk('satislar', cid).no || ''), sk('satislar', cid));
const eski = await A.p.evaluate(([s, i, o]) => { const S = db.satislar.find(x => x.id === s), I = db.satislar.find(x => x.id === i), P = db.musSiparis.find(x => x.id === o); let hata = null;
  try { satisFis(s); } catch (e) { hata = String(e); } const d1 = (document.getElementById('ov') || {}).innerText || ''; try { closeM(); spDetay(o); } catch (e) { hata = String(e); } const d2 = (document.getElementById('ov') || {}).innerText || ''; try { closeM(); } catch (e) { /* */ }
  return { s: !!S && !S.no, iBag: I && I.kaynakId === s, ptur: P && P.tur, pOn: P && P.onOdeme, hata, d1: d1.slice(0, 80), d2: d2.slice(0, 120) }; }, [ESKI_SATIS, ESKI_IADE, ESKI_SP]);
T('S24 ESKİ kayıtlar bozulmadı: küçük kimlikli eski satış açılıyor (numara verilmedi), iade bağlantısı (kaynakId) duruyor, eski ön ödemeli sipariş yeniden sınıflanmadı (tür yok, ön ödeme 100) ve açılıyor',
  eski.s && eski.iBag && eski.ptur === undefined && eski.pOn === 100 && !eski.hata && /Sentetik Müşteri B/.test(eski.d2), eski);

// ---------- ölçüm: işlem başına yazım / okuma, onay ekranı ve kayıt süresi ----------
const tur = (o) => /Rezervasyon|onay/i.test(o.aciklama) && o.tur === 'siparis' ? 'onay / geri al' : /bildirim/.test(o.aciklama) ? 'stok geldi bildirimi' : o.tur === 'seriDonusum' ? 'seri dönüşümü' : o.tur === 'kirikAktar' ? 'kırık aktarımı'
  : o.kayitlar.some(x => x.L === 'kirikTransfer') ? 'beden transferi' : /Portal/.test(o.aciklama) ? 'portal → sipariş' : null;
const olc = {}; for (const o of H.flatMap(C => C.ops)) { const t = tur(o); if (!t || (o.parcaSayisi || 1) > 1) continue;
  const yaz = 1 + o.anahtarlar.length + o.kayitlar.length + o.skalerler.length + 1, oku = 2 + o.kayitlar.length + o.anahtarlar.filter(k => k[0] === 'u' && o.etki[k] < 0).length + 1;
  const e = olc[t] || (olc[t] = { n: 0, yaz: 0, oku: 0, kb: 0 }); e.n++; e.yaz = Math.max(e.yaz, yaz); e.oku = Math.max(e.oku, oku); e.kb = Math.max(e.kb, JSON.stringify(o).length / 1024); }
for (const [t, e] of Object.entries(olc)) console.log(`BİLGİ ${t}: ${e.n} işlem · en çok ${e.yaz} belge yazımı, ${e.oku} sunucu okuması, ${e.kb.toFixed(1)} KB`);
const sure = await A.p.evaluate(() => { const yedek = db.musSiparis; const ur = db.urunler[0], rid = ur.renkler[0].rid; const L = [];
  for (let i = 0; i < 1000; i++) L.push({ id: 5000000 + i, tip: 'siparis', tur: 'on', tarih: Date.now() - i * 1000, lokId: 'L-ana', mid: 9001, mus: 'Yük ' + i, onaylar: [], teslimler: [], satirlar: [{ uid: ur.id, urun: ur.ad, renk: 'Siyah', rid, istenen: 2, teslim: 0, rezerve: 0 }] });
  db.musSiparis = L; let t0 = performance.now(); const G = _onayGruplar(); const t1 = performance.now() - t0; t0 = performance.now(); const mv = musVeriBelge(cari(9001)); const t2 = performance.now() - t0;
  db.musSiparis = yedek; t0 = performance.now(); save(); const t3 = performance.now() - t0; return { onay: +t1.toFixed(1), grup: G.length, musVeri: +t2.toFixed(1), musN: mv.siparisler.length, save: +t3.toFixed(1) }; });
console.log(`BİLGİ 1000 açık siparişte onay ekranı gruplama ${sure.onay} ms (${sure.grup} grup) · müşteri portal belgesi ${sure.musVeri} ms (en çok ${sure.musN} sipariş) · save() ${sure.save} ms`);
T('P1 yeni akışların hiçbiri işlem başına 25 yazımı / 30 okumayı aşmıyor; 1000 açık siparişte onay ekranı < 300 ms, portal belgesi 30 siparişle sınırlı', Object.values(olc).every(e => e.yaz <= 25 && e.oku <= 30) && Object.keys(olc).length >= 5 && sure.onay < 300 && sure.musN <= 30, { olc, sure });
await sakin(...H);
const hata = (await Promise.all(H.map(durum))).map(d => d.r + d.h);
/* sıfır değerli alanlar cihazdan cihaza yazılmış / yazılmamış olabilir → değerler karşılaştırılır */
const stoklar = await Promise.all(H.map(C => C.p.evaluate(() => { const n = (o) => Object.keys(o || {}).sort().filter(k => typeof o[k] === 'object' ? Object.values(o[k] || {}).some(v => +v) : +o[k]).map(k => k + '=' + (typeof o[k] === 'object' ? n(o[k]) : +o[k])).join(',');
  return JSON.stringify(db.urunler.map(u => renkObjs(u).map(r => [n(r.loklar), n(r.kirikLok)]))); })));
T('Z hiçbir cihazda bekleyen red / hata yok; dört cihaz aynı stokta; sayfa hatası yok', hata.every(n => n === 0) && new Set(stoklar).size === 1 && SAYFA_HATA.length === 0, { hata, stoklar, SAYFA_HATA: SAYFA_HATA.slice(0, 5) });
for (const C of H) { C.istemci.kapat(); await C.ctx.close().catch(() => {}); }
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
