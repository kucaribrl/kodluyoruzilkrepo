// Test 52 — BULUT 2 · GERÇEK İŞLETME SİMÜLASYONU + BAĞIMSIZ MUTABAKAT (v188; v189: 19. bölüm — çekli satış iptali, iade lokasyonu, dövizli ödeme / tahsilat, POS, transfer iptali).
// v192: sonda GÜN SONU MUTABAKATI (M13–M14). IQ_KIP=sunucu ile (test 62) aynı gün GÜVENİLİR SUNUCU KİPİNDE, yansıma onaydan önce gelerek koşar.
// GERÇEK index.html; altı cihaz: yönetici (A), ortak (O), iki mağaza (M1, M2), depocu (D), fason takipçi (F); iki mağaza + üç depo; iki müşteri portalı.
// Node içi SUNUCU DENETİMLİ bellek sunucusu (functions/islemUygula ile aynı denetim K1–K13) + KURALLARIN rol/lokasyon/para kuralı (yetki.mjs = firestore.v2.rules
// karşılığı) + rezervasyon rol kuralı. Gerçek Firebase / emülatör DEĞİL.
// İşlemler BİRBİRİNİ İZLEYEN tek bir işletme günü olarak, uygulamanın gerçek ekran fonksiyonlarıyla yapılır: ürün kartı, kumaş siparişi + teslimi, iş emri
// (kesim, dikim, ütü fasonları), mamul depo girişi, fason ödemesi, depolar → mağazalar transferi (biri yolda bekler), tam seri bozma (kırık), ön sipariş, özel
// üretim (kapora), ürün geldi bildirimi, yönetici onaylı rezervasyon, kısmi teslim, TL / USD / EUR satış, nakit / havale / POS / çek, vadeli borç, iade,
// çekle tahsilat, POS tahsili, satış iptali ve düzeltmesi, çevrimdışı satış + yeniden bağlanma, aynı stoğa eşzamanlı satış, portal siparişi (sunucu alır).
// BAĞIMSIZ MUTABAKAT: her adımın beklenen etkisi testin KENDİ defterinde iş girdilerinden (adet × fiyat, kur, komisyon, ücret) hesaplanır — ERP'nin hesap
// fonksiyonları KULLANILMAZ. Sonda sunucudaki her stok / bakiye / hammadde anahtarı, çek portföyü, POS bekleyen, yoldaki transfer, üretimdeki / fasoncudaki
// mal, müşteri avansı, rezerve, para birimi toplamları defterle karşılaştırılır. Fark varsa hangi ADIMIN beklenenden saptığı raporlanır (toplam zorla eşitlenmez).
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { bellekSunucu } from '../js/bulut2/bellek-sunucu.mjs';
import { islemYetkisi } from '../js/bulut2/yetki.mjs';
import { portalBekleyenKaydi, musteriBelgesi } from '../js/bulut2/portal.mjs';
import { kararliJSON, kayitTemizle } from '../js/bulut2/cekirdek.mjs';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 1500) : '')); } };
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
console.log('ORTAM: gerçek index.html, Node içi SUNUCU DENETİMLİ bellek sunucusu + kural karşılığı yetki (gerçek Firebase / emülatör DEĞİL)' + (process.env.IQ_KIP === 'sunucu' ? ' · KİP: GÜVENİLİR SUNUCU (yerelTelafi yok, yansıma onaydan önce)' : ''));
const SEED = await (async () => { const c = await br.newContext({ serviceWorkers: 'block' }); await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  const p = await c.newPage(); await p.goto(U + '/'); await p.waitForFunction(() => typeof seed === 'function'); const v = await p.evaluate(() => JSON.stringify(seed())); await c.close(); return JSON.parse(v); })();

// ================= işletme: 2 mağaza, 3 depo, kasalar, cariler =================
const LOK = [{ id: 'L-m1', ad: 'Merkez Mağaza', tip: 'magaza' }, { id: 'L-m2', ad: 'Bölge Mağaza', tip: 'magaza' }, { id: 'D-ana', ad: 'Ana Depo', tip: 'depo' }, { id: 'D-mamul', ad: 'Mamul Depo', tip: 'depo' }, { id: 'D-sevk', ad: 'Sevk Depo', tip: 'depo' }];
const H1 = 9101, H2 = 9102, HB = 9103, HB2 = 9104, HU2 = 9105, HE1 = 9106, HBE2 = 9107;   /* v190: Bölge USD kasası, Merkez EUR kasası; v191: Bölge EUR bankası */   /* nakit kasa merkez, nakit kasa bölge, merkez banka (lokasyonsuz), bölge mağaza bankası */
const C1 = 9001, C2 = 9002, C3 = 9003, T1 = 9011, T2 = 9012, F1 = 9021, F2 = 9022, F3 = 9023;
const KUR = { USD: 40, EUR: 45 }, POS_KOM = 2;
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  d.lokasyonlar = LOK; d.urunler = [];
  d.cariler = [{ id: C1, ad: 'Sim Müşteri TL', tip: 'musteri', bakiye: 0 }, { id: C2, ad: 'Sim Müşteri USD', tip: 'musteri', bakiye: 0, paraTercih: 'USD' }, { id: C3, ad: 'Sim Müşteri EUR', tip: 'musteri', bakiye: 0, paraTercih: 'EUR' },
    { id: T1, ad: 'Sim Kumaşçı', tip: 'tedarikci', bakiye: 0 }, { id: T2, ad: 'Sim İthalatçı', tip: 'tedarikci', doviz: 'USD', bakiye: 0, bakiyeUSD: 500 }, { id: F1, ad: 'Sim Dikimci', tip: 'fason', bakiye: 0 }, { id: F2, ad: 'Sim Ütücü', tip: 'fason', bakiye: 0 }, { id: F3, ad: 'Sim Kesimci', tip: 'fason', bakiye: 0 }];
  d.hesaplar = [{ id: H1, ad: 'Nakit Kasa Merkez', tur: 'nakit', lokId: 'L-m1', bakiye: 0 }, { id: H2, ad: 'Nakit Kasa Bölge', tur: 'nakit', lokId: 'L-m2', bakiye: 0 }, { id: HB, ad: 'Banka', tur: 'banka', lokId: null, bakiye: 50000 }, { id: HB2, ad: 'Banka Bölge', tur: 'banka', lokId: 'L-m2', bakiye: 0 },
    { id: HU2, ad: 'Kasa USD Bölge', tur: 'nakit', pb: 'USD', lokId: 'L-m2', bakiye: 0 }, { id: HE1, ad: 'Kasa EUR Merkez', tur: 'nakit', pb: 'EUR', lokId: 'L-m1', bakiye: 0 },
    { id: HBE2, ad: 'Banka EUR Bölge', tur: 'banka', pb: 'EUR', lokId: 'L-m2', bakiye: 0 }];
  d.poslar = [{ id: 'P-sim', ad: 'Sim POS', hesapId: HB, komisyon: POS_KOM, valorGun: 1 }, { id: 'P-bolge', ad: 'Bölge POS', hesapId: HB2, komisyon: 1.5, valorGun: 3 }];
  d.kurUSD = KUR.USD; d.kurEUR = KUR.EUR; d.ornek = false; d._tomb = {}; d.kurTarih = Date.now(); d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000, ms: 1000, h: 7000 }; return JSON.stringify(d); }

// ================= roller (kurallar) ve sunucu =================
const ROL = { 'uid-A': { rol: 'admin' }, 'uid-O': { rol: 'ortak' }, 'uid-M1': { rol: 'magaza', lokler: ['L-m1'] }, 'uid-M2': { rol: 'magaza', lokler: ['L-m2'] },
  'uid-D': { rol: 'depocu', lokler: ['D-ana', 'D-mamul', 'D-sevk'] }, 'uid-F': { rol: 'fasontakip', lokler: ['D-mamul'] } };
let sunucu;
const sk = (L, id) => { const v = sunucu.kayit.get(L + '\u0000' + String(id)); return v && v.j ? JSON.parse(v.j) : null; };
const skHepsi = (L) => [...sunucu.kayit.entries()].filter(([k, v]) => k.startsWith(L + '\u0000') && v && v.j).map(([, v]) => JSON.parse(v.j));
const izin = (op) => { const k = { uid: op.kul, onay: true, ...(ROL[op.kul] || { rol: '?' }) };
  const h = islemYetkisi(op, k, { hesapLok: (id) => (sk('hesaplar', id) || {}).lokId, cariTip: (id) => (sk('cariler', id) || {}).tip, kayitVar: (L, id) => !!sk(L, id), ozet: (key) => sunucu.ozet.has(key) ? sunucu.ozet.get(key) : 0 });
  return h.length ? h.join('; ') : null; };
sunucu = bellekSunucu({ sunucuDenetim: true, izin, rolBul: (k) => (ROL[k] || {}).rol || '?' });
const so = (k) => sunucu.ozet.get(k) || 0;
/* IQ_KIP=sunucu (test 62): köprü GÜVENİLİR SUNUCU KİPİ gibi davranır (yerelTelafi: false → motor bekleyen işlemleri telafi eder, sırayla gönderir) ve her
   işlemin sunucu yansıması onaydan ÖNCE gelecek şekilde yanıt geciktirilir (40j J3'ün yarışı her işlemde zorlanır). */
const SUNUCU_KIPI = process.env.IQ_KIP === 'sunucu';
const SAYFA_ADAPTOR = ([kul, sk]) => { window.__b2TestKul = kul; window.__b2TestSunucuKipi = true;
  window.__b2TestAdaptor = () => ({ tur: 'kopru', ...(sk ? { yerelTelafi: false } : {}), uygula: (op) => window.__b2Kopru('uygula', JSON.stringify(op)), varMi: (id) => window.__b2Kopru('varMi', id), bosMu: () => window.__b2Kopru('bosMu'),
    yazimlariBekle: () => window.__b2Kopru('yazimlariBekle'), islemleriOku: (o) => window.__b2Kopru('islemleriOku', JSON.stringify(o || {})), ozetOku: (o) => window.__b2Kopru('ozetOku', JSON.stringify(o || {})), denetimOku: () => window.__b2Kopru('denetimOku'), yenidenOku: (op) => window.__b2Kopru('yenidenOku', JSON.stringify(op)),
    dinle(alanlar, cb, hataCb, bCb) { window.__b2Gelen = cb; window.__b2Baglanti = bCb; window.__b2Kopru('dinle', JSON.stringify(alanlar)); return () => { window.__b2Gelen = null; }; } }); };
const SAYFA_HATA = [], OPS = [];
async function cihaz(ad, { db = null, lok, no }) {
  const c = await br.newContext({ serviceWorkers: 'block' }); const C = { ad, ctx: c, istemci: sunucu.istemci() };
  await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  await c.exposeBinding('__b2Kopru', async ({ page }, kom, arg) => { const ist = page.__istemci;
    if (kom === 'uygula') { const op = JSON.parse(arg); const r = await ist.uygula(op); OPS.push({ cihaz: ad, op, r }); if (SUNUCU_KIPI) { await (page.__sira || Promise.resolve()); await bekle(15); } return r; }
    if (kom === 'dinle') { ist.dinle(JSON.parse(arg), (p) => { page.__sira = (page.__sira || Promise.resolve()).then(() => page.evaluate((p) => window.__b2Gelen && window.__b2Gelen(p), p).catch(() => {})); }, () => {}, (b) => { page.evaluate((b) => window.__b2Baglanti && window.__b2Baglanti(b), b).catch(() => {}); }); return null; }
    if (kom === 'yenidenOku') return ist.yenidenOku(JSON.parse(arg));
    if (kom === 'varMi') return ist.varMi(arg); if (kom === 'bosMu') return ist.bosMu(); if (kom === 'yazimlariBekle') return ist.yazimlariBekle();
    if (kom === 'islemleriOku') return ist.islemleriOku(JSON.parse(arg || '{}')); if (kom === 'ozetOku') return ist.ozetOku(JSON.parse(arg || '{}')); if (kom === 'denetimOku') return ist.denetimOku(); });
  await c.addInitScript(SAYFA_ADAPTOR, ['uid-' + ad, SUNUCU_KIPI]);
  const h = await c.newPage(); await h.goto(U + '/hazirla');
  await h.evaluate(([KEY, v, n, lok]) => { localStorage.clear(); if (v) localStorage.setItem(KEY, v); localStorage.setItem('iq_cihaz_no', String(n)); localStorage.setItem('iq_bulutMimari', '2'); localStorage.setItem('iq_aktifLok', lok); }, [KEY, db, no, lok]); await h.close();
  const p = await c.newPage(); p.__istemci = C.istemci; C.p = p; p.on('pageerror', e => SAYFA_HATA.push(ad + ': ' + e.message));
  p.on('dialog', d => d.accept().catch(() => {}));
  await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof bulut2Baslat === 'function', null, { timeout: 20000 });
  await p.evaluate(async ([rol, lokler]) => { bulutKul = { rol, ad: 'Sim ' + rol, ...(lokler ? { lokler } : {}) }; await bulut2Baslat(); }, [ROL['uid-' + ad].rol, ROL['uid-' + ad].lokler || null]);
  await p.waitForFunction(() => window.renkMotoru && window.renkMotoru.hazir, null, { timeout: 20000 }).catch(() => {});
  return C; }
const durum = (C) => C.p.evaluate(() => { const d = _b2.m.durum(); return { b: d.bekleyen, r: d.reddedilen, h: d.hatali, hata: d.kuyruk.filter(x => x.hata).map(x => x.hata.slice(0, 200)) }; });
let H = [];
async function sakin(...cs) { cs = cs.length ? cs : H; for (let i = 0; i < 300; i++) { await bekle(60); let hepsi = true; for (const C of cs) { if ((await durum(C)).b) hepsi = false; } if (hepsi) { await bekle(300); return true; } } return false; }
const agKes = async (C) => { C.istemci.agKes(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(false)); };
const agAc = async (C) => { C.istemci.agAc(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(true)); };
const onayla = async (C) => { await bekle(150); for (let i = 0; i < 4; i++) { if (await C.p.locator('#cov.show').count()) { await C.p.click('#cYes'); await bekle(200); continue; }
  if (await C.p.locator('#kk-txt').count() && await C.p.locator('#kk-txt').isVisible()) { await C.p.fill('#kk-txt', 'SİL'); await C.p.evaluate(() => (document.querySelectorAll('[data-iptal-neden]').forEach(n => { n.value = 'Test'; }), kritikOnayla())); await bekle(250); continue; } break; } };
const kapatPencere = (C) => C.p.evaluate(() => { try { closeM(); } catch (e) { /* kapalı */ } });

// ================= BAĞIMSIZ DEFTER =================
const BEK = new Map(), ADIMLAR = [];   /* anahtar → beklenen tamsayı değer (stok ×1000, para kuruş) */
const bk = (k, d) => BEK.set(k, (BEK.get(k) || 0) + Math.round(d));
const ilgili = (k) => /^[uchm]\|/.test(k);
const fotograf = () => new Map([...sunucu.ozet.entries()].filter(([k]) => ilgili(k)));
async function adim(ad, f, beklenen = () => []) { const once = fotograf(); let hata = null; try { await f(); } catch (e) { hata = String(e && e.message || e).slice(0, 300); }
  await sakin(); const sonra = fotograf(); const bek = beklenen(); const exp = new Map(); for (const [k, d] of bek) exp.set(k, (exp.get(k) || 0) + Math.round(d));
  for (const [k, d] of exp) bk(k, d);
  const gercek = new Map(); for (const k of new Set([...once.keys(), ...sonra.keys()])) { const d = (sonra.get(k) || 0) - (once.get(k) || 0); if (d) gercek.set(k, d); }
  const sapma = []; for (const k of new Set([...exp.keys(), ...gercek.keys()])) if (!k.startsWith('m|') && (exp.get(k) || 0) !== (gercek.get(k) || 0)) sapma.push({ k, beklenen: exp.get(k) || 0, gercek: gercek.get(k) || 0 });   /* kumaş (m|) toplamla ayrıca izlenir */
  ADIMLAR.push({ ad, sapma, hata }); return { sapma, hata }; }
const MONEY = (tl) => Math.round(tl * 100), ADET = (n) => Math.round(n * 1000);
let P1, P2, RS1, RB2, KUMAS;   /* ürün / renk / hammadde kimlikleri (ekrandan oluşunca öğrenilir) */
const SK = (uid, rid, lok) => `u|${uid}|${encodeURIComponent('r:' + rid)}|${encodeURIComponent(lok)}`;
const CK = (id) => `c|${id}|bakiye`, HK = (id) => `h|${id}|bakiye`;
const CEK = [];   /* beklenen çek / POS portföyü: { tur, tutarTL, vadeGun } */

// ================= cihazlar =================
const A = await cihaz('A', { db: veri(), lok: 'D-ana', no: 11 }); await sakin(A);
const O = await cihaz('O', { lok: 'L-m1', no: 12 }), M1 = await cihaz('M1', { lok: 'L-m1', no: 21 }), M2 = await cihaz('M2', { lok: 'L-m2', no: 22 }), D = await cihaz('D', { lok: 'D-mamul', no: 31 }), F = await cihaz('F', { lok: 'D-mamul', no: 41 });
H = [A, O, M1, M2, D, F]; await sakin(); await bekle(500);
for (const [id, tl] of [[HB, 50000]]) bk(HK(id), MONEY(tl));
bk(`c|${T2}|bakiyeUSD`, MONEY(500));   /* USD tedarikçi açılış borcu 500 USD (cari kendi para biriminde) */
T('S0 işletme kuruldu: 6 cihaz (yönetici, ortak, 2 mağaza, depocu, fason takipçi), 2 mağaza + 3 depo, 7 kasa / banka (TL, USD, EUR), 8 cari (biri USD tedarikçi; cari görebilen rollerde)', (await Promise.all([A, O, M1, M2].map(C => C.p.evaluate(() => db.lokasyonlar.length + ':' + db.cariler.length)))).every(v => v === '5:8') && (await D.p.evaluate(() => db.lokasyonlar.length)) === 5);
/* v192: gün başı KAPANIŞ GÖRÜNTÜSÜ (yönetici) — gün sonunda her mağaza / depo için mutabakat bu andan itibaren yapılır */
const KAPANIS_T = await A.p.evaluate(() => gunSonuKapanisAl(null, true)); await sakin();

// ---------- 1 ürün kartları (gerçek form) + stok girişi ----------
const urunYap = (C, o) => C.p.evaluate((o) => { formUrun(0); $('u-ad').value = o.ad; $('u-kod').value = o.kod; $('u-kat').value = 'Sim'; $('u-alis').value = String(o.alis); $('u-satis').value = String(o.satis);
  setBirim(o.birim); if (o.birim === 'seri') bedenPreset(['S', 'M', 'L', 'XL']); try { setKaynak('uretim'); } catch (e) { /* yok */ } fRenk = [{ ad: o.renk, hex: '#111111', foto: '', barkod: genBarkod(), stok: o.stok, kirik: null }]; cizRenk(); kaydetUrun(0);
  const u = db.urunler.find(x => x.kod === o.kod); return u ? { id: u.id, rid: u.renkler[0].rid } : null; }, o);
let r1 = await adim('1 ürün kartları: Tişört (adet, 100 TL) Beyaz 200 adet Ana Depo; Gömlek (seri S-M-L-XL, parça 50 TL) Siyah 0', async () => {
  const a = await urunYap(A, { ad: 'Sim Tişört', kod: 'SIM-T', alis: 40, satis: 100, birim: 'adet', renk: 'Beyaz', stok: 200 }); await onayla(A);
  const b = await urunYap(A, { ad: 'Sim Gömlek', kod: 'SIM-G', alis: 20, satis: 50, birim: 'seri', renk: 'Siyah', stok: 0 }); await onayla(A);
  P2 = a.id; RB2 = a.rid; P1 = b.id; RS1 = b.rid; }, () => [[SK(P2, RB2, 'D-ana'), ADET(200)]]);
T('1 ürün kartları gerçek formdan; stok girişi sunucuda (Tişört Beyaz Ana Depo 200)', P1 && P2 && r1.sapma.length === 0 && !r1.hata, r1);

// ---------- 2 kumaş alımı (sipariş + teslim) ----------
r1 = await adim('2 kumaş: 300 kg Siyah, 50 TL/kg, Sim Kumaşçı → tedarikçi borcu 15 000 TL, kumaş stoğu 300', async () => {
  await A.p.evaluate(() => { malSipForm(0); $('ms-kat').value = 'Kumaş'; try { $('ms-kat').dispatchEvent(new Event('change')); } catch (e) {} $('ms-birim').value = 'kg'; $('ms-ad').value = 'Sim Penye'; $('ms-ted').value = 'Sim Kumaşçı';
    $('ms-fiyat').value = '50'; if ($('ms-pb')) $('ms-pb').value = 'TL'; msSatir = [{ renk: 'Siyah', kod: '', miktar: 300 }]; kaydetMalSip(0); }); await onayla(A); await sakin();
  const id = await A.p.evaluate(() => db.malSiparis.slice(-1)[0].id);
  await A.p.evaluate((id) => { malSipTeslim(id); mtSatir.forEach(g => g.rows.forEach(r => { r.mik = 300; })); kaydetMalSipTeslim(id); }, id); await onayla(A);
  KUMAS = await A.p.evaluate(() => (db.hammadde.find(h => h.ad === 'Sim Penye') || {}).id); }, () => [[CK(T1), MONEY(300 * 50)]]);
const mTop = () => [...sunucu.ozet.entries()].filter(([k]) => k.startsWith('m|' + KUMAS + '|')).reduce((a, [, v]) => a + v, 0);
let kumasBek = ADET(300);
T('2 kumaş siparişi + teslimi (gerçek ekran): tedarikçi borcu 15 000 TL, kumaş stoğu 300 kg (sunucu)', !!KUMAS && mTop() === kumasBek && so(CK(T1)) === MONEY(15000) && !r1.hata, { r1, m: mTop(), t: so(CK(T1)) });

// ---------- 3 üretim: iş emri (kesim) → dikim → ütü fasonları → mamul depo ----------
let IE;
r1 = await adim('3a iş emri: Gömlek Siyah 40 seri (160 parça), kumaş 250 g/parça (= 40 kg), kesim fasonu Sim Kesimci 2 TL/parça', async () => {
  IE = await A.p.evaluate(([P1, K]) => { const once = new Set(db.isemirleri.map(i => i.id)); formIsEmri(); $('ie-ad').value = 'Sim Gömlek'; ieUrunAra && ieUrunAra(); ieUrunId = P1; $('ie-birim').value = 'seri';
    ieKumasSecId(K); ieRenk = [{ ad: 'Siyah', adet: 40 }]; if ($('ie-seriadet')) $('ie-seriadet').value = '4'; $('ie-kumas-tuk').value = '250'; $('dk-kesim-fas').value = 'Sim Kesimci'; $('dk-kesim-uc').value = '2';
    kaydetIsEmri(); try { closeM(); } catch (e) {} const i = db.isemirleri.find(x => !once.has(x.id)); return i ? i.id : null; }, [P1, KUMAS]); await onayla(A); }, () => []);
const kumasDus = kumasBek - mTop(); kumasBek -= ADET(40);
T('3a iş emri açıldı (gerçek form): kumaştan 160 parça × 250 g = 40 kg düştü', !!IE && kumasDus === ADET(40) && !r1.hata, { IE, kumasDus: kumasDus / 1000, r1 });
const teslim = (C, id, x, parca) => C.p.evaluate(([id, x, parca]) => { durakTeslimAl(id, x); $('t-adet').value = String(parca); if ($('t-defo')) $('t-defo').value = '0'; durakTeslimKaydet(id, x); try { closeM(); } catch (e) {} }, [id, x, parca]);
const durakEkle = (C, id, islem, fason, ucret) => C.p.evaluate(([id, islem, fason, ucret]) => { formDurakEkle(id); $('de-islem').value = islem; $('de-fas').value = fason; $('de-uc').value = String(ucret); durakEkleKaydet(id); }, [id, islem, fason, ucret]);
r1 = await adim('3b kesim teslimi 160 parça → Sim Kesimci borcu 160 × 2 = 320 TL', async () => { await teslim(F, IE, 0, 160); await onayla(F); }, () => [[CK(F3), MONEY(160 * 2)]]);
r1 = await adim('3c dikim durağı (Sim Dikimci 10 TL/parça) + teslim 160 → borç 1 600 TL', async () => { await durakEkle(A, IE, 'Dikim', 'Sim Dikimci', 10); await onayla(A); await sakin(); await teslim(F, IE, 1, 160); await onayla(F); }, () => [[CK(F1), MONEY(160 * 10)]]);
r1 = await adim('3d ütü durağı (Sim Ütücü 3 TL/parça) + KISMİ teslim 120 parça (30 seri) → borç 360 TL; 10 seri hâlâ ütücüde', async () => { await durakEkle(A, IE, 'Ütü / Paket', 'Sim Ütücü', 3); await onayla(A); await sakin(); await teslim(F, IE, 2, 120); await onayla(F); }, () => [[CK(F2), MONEY(120 * 3)]]);
{ const ie = sk('isemirleri', IE); const utu = ie && ie.duraklar[2]; const fasoncuda = utu ? (utu.gonderilen - utu.gelen - (utu.defolu || 0)) : null;
  T('3d ÜRETİMDE / FASONCUDA (bağımsız): ütücüye gönderilen 40 seri, gelen 30 → ütücüde 10 seri; iş emri sürüyor', fasoncuda === 10 && ie.durum !== 'tamam', { utu }); }
r1 = await adim('3e ütü kalan 40 parça teslim → borç +120 TL; mamul depo girişi 40 seri (Mamul Depo)', async () => { await teslim(F, IE, 2, 40); await onayla(F); await sakin();
  await A.p.evaluate(([id]) => { isEmriTamamla(id); }, [IE]); await onayla(A);
  await A.p.evaluate(([id]) => { isEmriTamamlaGoster(id); document.querySelectorAll('#mB .syrow input[id^="ta-"]').forEach(el => { el.value = el.getAttribute('data-ad') === 'Siyah' ? '40' : '0'; }); if ($('ta-lok')) $('ta-lok').value = 'D-mamul'; isEmriStokla(id); try { closeM(); } catch (e) {} }, [IE]); await onayla(A); },
  () => [[CK(F2), MONEY(40 * 3)], [SK(P1, RS1, 'D-mamul'), ADET(40)]]);
T('3 üretim zinciri: fason borçları (kesim 320, dikim 1 600, ütü 480 TL) ve mamul 40 seri beklenenle aynı; iş emri tamam', ADIMLAR.slice(-4).every(s => !s.sapma.length && !s.hata) && (sk('isemirleri', IE) || {}).durum === 'tamam', ADIMLAR.slice(-4));
r1 = await adim('4 fasoncu ödemesi: Sim Dikimci\'ye bankadan 1 000 TL', async () => { await A.p.evaluate(([F1, HB]) => { formOdeme(F1); $('o-t').value = '1000'; $('o-tur').value = 'Havale'; $('o-hesap').value = String(HB); kaydetOdeme(F1); }, [F1, HB]); await onayla(A); },
  () => [[CK(F1), -MONEY(1000)], [HK(HB), -MONEY(1000)]]);
T('4 fasoncu ödemesi: dikimci borcu 1 600 → 600 TL, banka −1 000', !r1.sapma.length && !r1.hata, r1);

// ---------- 5 transfer: depolardan mağazalara (biri yolda bekler) ve mağazalar arası ----------
const transfer = (C, uid, renk, adet, from, to) => C.p.evaluate(([uid, renk, adet, from, to]) => { trKalem = []; transferForm(); trSatirEkle(uid, urun(uid).ad, renk, adet); $('tr-from').value = from; $('tr-to').value = to; transferKaydet(); try { closeM(); } catch (e) {} return db.transferler.slice(-1)[0].id; }, [uid, renk, adet, from, to]);
const trTeslim = (C, id) => C.p.evaluate((id) => { transferTeslim(id); try { closeM(); } catch (e) {} }, id);
let TR = {};
r1 = await adim('5a depocu: Mamul Depo → Merkez 15 seri Gömlek, → Bölge 15 seri; Ana Depo → Merkez 80 Tişört, → Bölge 60 Tişört', async () => {
  TR.g1 = await transfer(D, P1, 'Siyah', 15, 'D-mamul', 'L-m1'); await sakin(); TR.g2 = await transfer(D, P1, 'Siyah', 15, 'D-mamul', 'L-m2'); await sakin();
  await D.p.evaluate(() => setAktifLok('D-ana')); TR.t1 = await transfer(D, P2, 'Beyaz', 80, 'D-ana', 'L-m1'); await sakin(); TR.t2 = await transfer(D, P2, 'Beyaz', 60, 'D-ana', 'L-m2'); },
  () => [[SK(P1, RS1, 'D-mamul'), -ADET(30)], [SK(P2, RB2, 'D-ana'), -ADET(140)]]);
r1 = await adim('5b Merkez mağaza iki transferini, Bölge yalnız Tişört transferini teslim alır (Gömlek yolda)', async () => { await trTeslim(M1, TR.g1); await sakin(); await trTeslim(M1, TR.t1); await sakin(); await trTeslim(M2, TR.t2); },
  () => [[SK(P1, RS1, 'L-m1'), ADET(15)], [SK(P2, RB2, 'L-m1'), ADET(80)], [SK(P2, RB2, 'L-m2'), ADET(60)]]);
{ const yolda = skHepsi('transferler').filter(t => t.durum === 'yolda' && !t.iptal).flatMap(t => t.kalemler.map(k => `${t.toLok}:${k.uid}:${k.renk}:${k.adet}`));
  T('5 YOLDA (bağımsız): yalnız Bölge\'ye 15 seri Gömlek yolda; hiçbir tarafta sayılmıyor', JSON.stringify(yolda) === JSON.stringify([`L-m2:${P1}:Siyah:15`]) && so(SK(P1, RS1, 'L-m2')) === 0, { yolda }); }
r1 = await adim('5c Bölge yoldaki Gömlek transferini teslim alır', async () => { await trTeslim(M2, TR.g2); }, () => [[SK(P1, RS1, 'L-m2'), ADET(15)]]);

r1 = await adim('5d MAĞAZALAR ARASI: Merkez mağaza 5 Tişörtü Bölge mağazaya gönderir (Merkez −5, yolda), Bölge teslim alır (+5)', async () => { const id = await transfer(M1, P2, 'Beyaz', 5, 'L-m1', 'L-m2'); await sakin();
  const y = skHepsi('transferler').find(t => t.id === id); if (!y || y.durum !== 'yolda') throw new Error('mağazalar arası transfer yolda değil'); await trTeslim(M2, id); },
  () => [[SK(P2, RB2, 'L-m1'), -ADET(5)], [SK(P2, RB2, 'L-m2'), ADET(5)]]);
// ---------- 6 tam seri → kırık ----------
const GK = (lok, b) => SK(P1, RS1, lok + '~K:' + b);
r1 = await adim('6 Merkez: 2 tam seri Gömlek bozuldu → her bedenden 2 tek parça', async () => { await M1.p.evaluate((P1) => { seriDonustur(P1, 0, 'L-m1', 2, 'boz'); try { closeM(); } catch (e) {} }, P1); },
  () => [[SK(P1, RS1, 'L-m1'), -ADET(2)], ...['S', 'M', 'L', 'XL'].map(b => [GK('L-m1', b), ADET(2)])]);

// ---------- 7 ön sipariş + özel üretim (kapora) ----------
let SP1, SP2;
r1 = await adim('7a Merkez: Sim Müşteri TL için 100 Tişört normal ön sipariş (stok 80; ayırma yok, borç yok)', async () => {
  SP1 = await M1.p.evaluate(([P2, C1]) => { spYeniForm('on'); $('spn-m').value = String(C1); $('spn-u').value = String(P2); spYeniUrun(); $('spn-q').value = '100'; spYeniEkle(); spYeniKaydet(); try { closeM(); } catch (e) {} return db.musSiparis.slice(-1)[0].id; }, [P2, C1]); }, () => []);
r1 = await adim('7b yönetici: Sim Müşteri USD için Gömlek ÖZEL ÜRETİM (her bedenden 5 parça = 5 seri) + 2 000 TL kapora (havale, banka) → müşteri avansı', async () => {
  await A.p.evaluate(() => setAktifLok('D-mamul'));
  SP2 = await A.p.evaluate(([P1, C2]) => { spYeniForm('ozel'); $('spn-m').value = String(C2); $('spn-acik').value = 'logo nakışlı'; $('spn-u').value = String(P1); spYeniUrun(); ['S', 'M', 'L', 'XL'].forEach(b => { $('spn-b-' + b).value = '5'; }); spYeniEkle(); spYeniKaydet(); try { closeM(); } catch (e) {} return db.musSiparis.slice(-1)[0].id; }, [P1, C2]);
  await sakin(); await A.p.evaluate(([id, HB]) => { spKaporaForm(id); $('sp-od').value = '2000'; $('sp-hs').value = String(HB); spKaporaKaydet(id); try { closeM(); } catch (e) {} }, [SP2, HB]); },
  () => [[CK(C2), -MONEY(2000)], [HK(HB), MONEY(2000)]]);

// ---------- 8 ürün geldi bildirimi ----------
r1 = await adim('8 depocu: Ana Depo → Merkez 40 Tişört; Merkez teslim alır → ürün geldi bildirimi (rezervasyon YOK)', async () => { const id = await transfer(D, P2, 'Beyaz', 40, 'D-ana', 'L-m1'); await sakin(); await trTeslim(M1, id); await sakin(); await bekle(400); },
  () => [[SK(P2, RB2, 'D-ana'), -ADET(40)], [SK(P2, RB2, 'L-m1'), ADET(40)]]);
const bildirim = await M1.p.evaluate((P2) => (db.spBildirim || []).filter(b => b.uid === P2 && b.gelen.some(g => g.lok === 'L-m1')).length, P2);
T('8 ürün geldi bildirimi oluştu; rezerve kovası 0 (bildirim ayırma yapmaz)', bildirim >= 1 && so(SK(P2, RB2, 'L-m1~R')) === 0, { bildirim });

// ---------- 9 yönetici onaylı rezervasyon ----------
const mRed = await M1.p.evaluate((id) => spOnayla(id, [10]), SP1);
r1 = await adim('9 ortak 100 Tişörtü ayırır (Merkez: satılabilir 120 → 20, rezerve 100); mağaza ayıramadı', async () => { await O.p.evaluate((id) => spOnayla(id, [100]), SP1); },
  () => [[SK(P2, RB2, 'L-m1'), -ADET(100)], [SK(P2, RB2, 'L-m1~R'), ADET(100)]]);
T('9 rezervasyon yalnız yönetici/ortak onayıyla; mağazanın denemesi 0', mRed === 0 && !r1.sapma.length, r1);

// ---------- 10 kısmi teslim (vadeli) ----------
r1 = await adim('10 Merkez: ön siparişten 60 Tişört kısmi teslim (vadeli, ödemesiz) → satış 6 000 TL müşteri borcu', async () => { await M1.p.evaluate((id) => { spTeslimForm(id); $('sp-t-0').value = '60'; spTeslimKaydet(id); try { closeM(); } catch (e) {} }, SP1); },
  () => [[SK(P2, RB2, 'L-m1~R'), -ADET(60)], [CK(C1), MONEY(60 * 100)]]);

// ---------- 11 satışlar (TL / USD / EUR; nakit, POS, çek, havale) + iade ----------
const satis = (C, o) => C.p.evaluate(async (o) => { db.satisTaslak = null; formSatis(); musSec(o.mid); if (o.pb && o.pb !== sPB) setPB(o.pb);
  for (const k of o.kalemler) { urunSec(k.uid); const u = urun(k.uid); renkObjs(u).forEach((r, i) => { const el = $('rq-' + i); if (el) el.value = r.ad === k.renk ? String(k.adet) : '0'; }); sepEkle(); }
  sOdemeler.splice(0, sOdemeler.length);
  for (const x of o.odemeler || []) { odemeEkle(); const i = sOdemeler.length - 1; odemeSet(i, 'tur', x.tur); odemeSet(i, 'pb', x.pb || o.pb || 'TL'); odemeSet(i, 'tutar', x.tutar); if (x.hesapId) odemeSet(i, 'hesapId', x.hesapId); if (x.posId) odemeSet(i, 'posId', x.posId); if (x.vade) odemeSet(i, 'vade', x.vade); }
  const once = new Set(db.satislar.map(s => s.id)); window.__sonSatis = () => (db.satislar.find(s => !once.has(s.id)) || {}).id || null; window.__sonToast = ''; const ot = window.toast; window.toast = (m) => { window.__sonToast = String(m); return ot(m); }; try { kaydetSatis(); } finally { window.toast = ot; } }, o);
const sonSatis = (C) => C.p.evaluate(() => window.__sonSatis && window.__sonSatis());
const vade = (gun) => new Date(Date.now() + gun * 864e5).toISOString().slice(0, 10);
let SA, SB, SC;
r1 = await adim('11a Merkez, Sim Müşteri TL: 3 seri Gömlek (3 × 200) + 5 Tişört (5 × 100) = 1 100 TL; 300 nakit + 500 POS + 300 vadeli', async () => {
  await satis(M1, { mid: C1, pb: 'TL', kalemler: [{ uid: P1, renk: 'Siyah', adet: 3 }, { uid: P2, renk: 'Beyaz', adet: 5 }], odemeler: [{ tur: 'Nakit', tutar: 300, hesapId: H1 }, { tur: 'Kredi Kartı', tutar: 500, posId: 'P-sim', hesapId: HB }] });
  await onayla(M1); SA = await sonSatis(M1); },
  () => [[SK(P1, RS1, 'L-m1'), -ADET(3)], [SK(P2, RB2, 'L-m1'), -ADET(5)], [CK(C1), MONEY(300)], [HK(H1), MONEY(300)]]);
CEK.push({ tur: 'kk', tutar: 500 });
r1 = await adim(`11b Bölge, Sim Müşteri USD: 4 seri Gömlek = 800 TL = 20 USD; 10 USD nakit (kur ${KUR.USD}) + 10 USD çek (60 gün)`, async () => {
  await satis(M2, { mid: C2, pb: 'USD', kalemler: [{ uid: P1, renk: 'Siyah', adet: 4 }], odemeler: [{ tur: 'Nakit', tutar: 10, pb: 'USD', hesapId: H2 }, { tur: 'Çek', tutar: 10, pb: 'USD', vade: vade(60) }] });
  await onayla(M2); SB = await sonSatis(M2); },
  () => [[SK(P1, RS1, 'L-m2'), -ADET(4)], [HK(HU2), MONEY(10)]]);   /* v190: USD nakit → Bölge USD kasası, kendi tutarıyla (eskiden TL kasaya kurla) */
CEK.push({ tur: 'cek', tutar: 10, pb: 'USD' });   /* v191: USD çek portföyde KENDİ para biriminde (10 USD; eskiden 400 TL) */
{ const once = OPS.length; await satis(M2, { mid: C3, pb: 'EUR', kalemler: [{ uid: P2, renk: 'Beyaz', adet: 9 }], odemeler: [{ tur: 'Havale', tutar: 20, pb: 'EUR', hesapId: HB }] }); const t = await M2.p.evaluate(() => window.__sonToast);
  T('11c00 v191: 20 EUR havaleyi TL bankaya yazmak → BAŞTAN engellendi (sessiz kur dönüşümü yok), sunucuya işlem gitmedi', /EUR havale bu hesaba yazılamaz/.test(t) && OPS.length === once, { t }); await kapatPencere(M2); }
r1 = await adim('11c0 Bölge mağaza EUR havaleyi MERKEZ\'in EUR kasasına (başka lokasyonun hesabı) yazmak ister → sunucu REDDEDER (mağaza yalnız kendi lokasyonunun hesabına), uyarı, iz yok', async () => {
  await satis(M2, { mid: C3, pb: 'EUR', kalemler: [{ uid: P2, renk: 'Beyaz', adet: 9 }], odemeler: [{ tur: 'Havale', tutar: 20, pb: 'EUR', hesapId: HE1 }] }); await onayla(M2); await sakin(); await bekle(300); }, () => []);
{ const d = await durum(M2), t = await M2.p.evaluate(() => $('toast').textContent);
  T('11c0 yetkisiz hesaba havale: sunucu reddetti (görünür), mağaza "reddedildi, geri alındı" uyarısını gördü, sunucuda hiçbir stok / kasa değişmedi', d.r === 1 && /reddetti/.test(t) && !r1.sapma.length, { d, t, r1 });
  await M2.p.evaluate(() => { _b2.m.durum().kuyruk.filter(x => x.durum === 'reddedildi').forEach(x => _b2.m.vazgec(x.id)); }); }
r1 = await adim('11c Bölge, Sim Müşteri EUR: 9 Tişört = 900 TL = 20 EUR; 20 EUR havale Bölge EUR bankasına (kendi tutarıyla: +20 EUR)', async () => {
  await satis(M2, { mid: C3, pb: 'EUR', kalemler: [{ uid: P2, renk: 'Beyaz', adet: 9 }], odemeler: [{ tur: 'Havale', tutar: 20, pb: 'EUR', hesapId: HBE2 }] }); await onayla(M2); SC = await sonSatis(M2); },
  () => [[SK(P2, RB2, 'L-m2'), -ADET(9)], [HK(HBE2), MONEY(20)]]);   /* v191: eskiden TL bankaya kurla 900 TL */
{ const once = OPS.length; await M1.p.evaluate((id) => iadeAl(id), SA); const t = await M1.p.evaluate(() => $('toast').textContent); await kapatPencere(M1); await bekle(300);
  T('11d0 mağaza İADE almak ister → BAŞTAN engellendi ("yalnız yönetici / ortak"); sunucuya işlem gitmedi (eskiden "İade alındı ✓" deyip sonra reddediliyordu)', /yalnız yönetici/.test(t) && OPS.length === once, { t }); }
r1 = await adim('11d ortak (Merkez): 11a satışından 1 Tişört İADE (cari alacak) → borç −100, stok Merkez +1', async () => { await O.p.evaluate((id) => { iadeAl(id); }, SA);
  await O.p.evaluate((id) => { const s = db.satislar.find(x => x.id === id); const i = s.kalemler.findIndex(k => /Tişört/.test(k.urun)); iadeAdet(i, 'Beyaz', 1, s.kalemler[i].mik); }, SA);
  await O.p.evaluate(() => { if ($('iade-nakit')) $('iade-nakit').checked = false; iadeKaydet(); try { closeM(); } catch (e) {} }); await onayla(O); },
  () => [[SK(P2, RB2, 'L-m1'), ADET(1)], [CK(C1), -MONEY(100)]]);
r1 = await adim('11e yönetici: 11a satışını DÜZELTİR (Tişört 5 → 4; POS tahsilinden ÖNCE) → stok +1, vadeli borç −100', async () => {
  await A.p.evaluate(() => setAktifLok('L-m1'));
  await A.p.evaluate((id) => { formSatis(0, id); const k = sepet.find(x => /Tişört/.test(x.urun)); k.renkler[0].mik = 4; k.mik = 4; cizSepet(); kaydetSatis(); }, SA); await onayla(A); },
  () => [[SK(P2, RB2, 'L-m1'), ADET(1)], [CK(C1), -MONEY(100)]]);

// ---------- 12 çekle tahsilat, 13 POS tahsili ----------
r1 = await adim('12 Merkez: Sim Müşteri TL 1 000 TL ÇEK verir (30 gün) → borç −1 000, çek portföyde', async () => { await M1.p.evaluate((C1) => { formOdeme(C1); $('o-t').value = '1000'; $('o-tur').value = 'Çek'; kaydetOdeme(C1); }, C1); await onayla(M1); },
  () => [[CK(C1), -MONEY(1000)]]);
CEK.push({ tur: 'cek', tutar: 1000 });
r1 = await adim(`13 yönetici: 500 TL POS tahsili (komisyon %${POS_KOM}) → banka +490`, async () => { const id = await A.p.evaluate(() => (db.cekler.find(c => c.tur === 'kk' && c.durum === 'portfoyde') || {}).id); await A.p.evaluate((id) => cekTahsil(id), id); await onayla(A); },
  () => [[HK(HB), MONEY(500 - 500 * POS_KOM / 100)]]);
CEK.splice(CEK.findIndex(c => c.tur === 'kk'), 1);

// ---------- 14 iptal ve düzeltme ----------
{ const once = OPS.length; await M2.p.evaluate((id) => silSatis(id), SC); const t = await M2.p.evaluate(() => $('toast').textContent); await kapatPencere(M2); await bekle(300);
  T('14a0 mağaza satış İPTAL etmek ister → baştan engellendi; sunucuya işlem gitmedi', /yalnız yönetici/.test(t) && OPS.length === once, { t }); }
r1 = await adim('14a ortak: EUR satışı İPTAL → Bölge stoğu +9, Bölge EUR bankasından 20 EUR geri', async () => { await O.p.evaluate((id) => silSatis(id), SC); await onayla(O); }, () => [[SK(P2, RB2, 'L-m2'), ADET(9)], [HK(HBE2), -MONEY(20)]]);
// ---------- 15 çevrimdışı satış + yeniden bağlanma ----------
r1 = await adim('15 iki mağaza ÇEVRİMDIŞI: Bölge 3 Tişört nakit (Sim Müşteri USD, TL), Merkez 2 Tişört vadeli (Sim Müşteri TL); sonra bağlanır', async () => {
  await agKes(M1); await agKes(M2);
  await satis(M2, { mid: C2, pb: 'TL', kalemler: [{ uid: P2, renk: 'Beyaz', adet: 3 }], odemeler: [{ tur: 'Nakit', tutar: 300, hesapId: H2 }] }); await onayla(M2);
  await satis(M1, { mid: C1, pb: 'TL', kalemler: [{ uid: P2, renk: 'Beyaz', adet: 2 }], odemeler: [] }); await onayla(M1);
  await bekle(500); await agAc(M1); await agAc(M2); },
  () => [[SK(P2, RB2, 'L-m2'), -ADET(3)], [HK(H2), MONEY(300)], [SK(P2, RB2, 'L-m1'), -ADET(2)], [CK(C1), MONEY(200)]]);

// ---------- 16 aynı stoğa eşzamanlı satış ----------
const kalan = so(SK(P1, RS1, 'L-m1')) / 1000;
r1 = await adim(`16 Merkezde kalan ${kalan} seri Gömleğe İKİ cihaz (yönetici + mağaza, çevrimdışı) aynı anda 6'şar seri satar → stok eksiye düşmez, fazlası siparişe`, async () => {
  await agKes(A); await agKes(M1);
  await satis(A, { mid: C1, pb: 'TL', kalemler: [{ uid: P1, renk: 'Siyah', adet: 6 }], odemeler: [] }); await onayla(A);
  await satis(M1, { mid: C1, pb: 'TL', kalemler: [{ uid: P1, renk: 'Siyah', adet: 6 }], odemeler: [] }); await onayla(M1);
  await agAc(A); await sakin(A); await agAc(M1); await sakin(); await bekle(800); },
  () => [[SK(P1, RS1, 'L-m1'), -ADET(kalan)], [CK(C1), MONEY(kalan * 200)]]);
const eszSp = skHepsi('musSiparis').filter(o => o.kaynak === 'cevrimdisi' && o.mid === C1);
T(`16 eşzamanlı satış: Merkez Gömlek stoğu 0 (eksi yok); toplam ${kalan} seri satıldı, kalan ${12 - kalan} seri bekleyen siparişte; borç yalnız teslim kadar`, so(SK(P1, RS1, 'L-m1')) === 0 && eszSp.reduce((a, o) => a + o.satirlar.reduce((b, x) => b + x.istenen - x.teslim, 0), 0) === 12 - kalan && !r1.sapma.length, { r1, eszSp: eszSp.map(o => o.satirlar) });

// ---------- 17 özel üretim teslimi: kapora mahsubu ----------
r1 = await adim('17 yönetici: özel üretim 5 seri Gömlek teslim (Mamul Depo) → satış 1 000 TL, kapora avansından mahsup', async () => { await A.p.evaluate(() => setAktifLok('D-mamul'));
  await A.p.evaluate((id) => { spTeslimForm(id); spTeslimKaydet(id); try { closeM(); } catch (e) {} }, SP2); },
  () => [[SK(P1, RS1, 'D-mamul'), -ADET(5)], [CK(C2), MONEY(1000)]]);
const C2_17 = so(CK(C2));   /* M6: kapora mahsubu sonrası (19'daki iade / POS tahsilatından önce) */

// ---------- 18 portal: müşteri siparişi sunucuda alınır (portalSiparisAl karşılığı), mağaza onaylar; müşteri belgeleri sunucuda ----------
r1 = await adim('18 portal: Sim Müşteri TL portaldan 10 Tişört ister → SUNUCU kaydı oluşturur; Merkez onaylar (stok yeter) → satış 1 000 TL vadeli', async () => {
  const kayit = portalBekleyenKaydi('sim-portal-1', { uid: 'mus-1', mus: 'Sim Müşteri TL', kalemler: [{ uid: P2, urun: 'Sim Tişört', mik: 10, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Beyaz', mik: 10 }] }], tutar: 1000 }, C1, Date.now());
  const r = await sunucu.istemci().uygula({ id: 'ps-sim-portal-1', grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: 'uid-A', cihaz: 'sunucu', tarih: Date.now(), aciklama: 'Portal siparişi (sunucu)', lokId: null, etki: {}, anahtarlar: [],
    kayitlar: [{ L: 'bekleyenPortal', id: String(kayit.id), j: kararliJSON(kayitTemizle('bekleyenPortal', kayit)), o: null }], skalerler: [], tur: 'genel', kesik: 0, cariAnahtar: null, kasaAnahtar: null });
  if (r.sonuc !== 'tamam') throw new Error('portal kaydı: ' + JSON.stringify(r)); await sakin(); await bekle(300);
  await M1.p.evaluate((id) => portalOnay(id), kayit.id); await onayla(M1); },
  () => [[SK(P2, RB2, 'L-m1'), -ADET(10)], [CK(C1), MONEY(1000)]]);


// ---------- 19 v189 FİNANS / STOK BÜTÜNLÜĞÜ (aynı günün devamı): çekli satış iptali, iade lokasyonu, dövizli ödeme / tahsilat, POS, transfer iptali ----------
const CKU = (id) => `c|${id}|bakiyeUSD`;
let S19, CEK19;
r1 = await adim('19a Bölge: Sim Müşteri TL 1 Tişört (100 TL), tamamı ÇEKLE (45 gün) → stok −1, cari ±0, çek portföyde', async () => {
  await satis(M2, { mid: C1, kalemler: [{ uid: P2, renk: 'Beyaz', adet: 1 }], odemeler: [{ tur: 'Çek', tutar: 100, vade: vade(45) }] }); await onayla(M2); S19 = await sonSatis(M2);
  CEK19 = await M2.p.evaluate((id) => (db.satislar.find(s => s.id === id).odemeler.find(l => l.tur === 'Çek') || {})._cekId, S19); },
  () => [[SK(P2, RB2, 'L-m2'), -ADET(1)]]);
r1 = await adim('19b ortak: bu satışı İPTAL eder → stok +1; çek kaydı SİLİNMEZ, "iptal" olur (sunucu denetimi K9 kabul eder)', async () => { await O.p.evaluate((id) => silSatis(id), S19); await onayla(O); },
  () => [[SK(P2, RB2, 'L-m2'), ADET(1)]]);
{ const c = sk('cekler', CEK19);
  T('V1 sunucuda iptal edilen satışın çeki DURUYOR: aynı kimlik, durum "iptal", tutar 100, cari ve vade aynı; portföyde değil', !!c && c.durum === 'iptal' && c.iptal === true && +c.tutar === 100 && c.cariId === C1 && /iptal/.test(c.iptalNedeni || ''), c); }
r1 = await adim('19c yönetici (cihazı Mamul Depo\'da): Bölge satışından (USD) 1 seri Gömlek İADE → stok SATIŞIN lokasyonuna (Bölge +1; Mamul Depo\'ya değil), cari USD −5 (v190: satışın para biriminde; 200 TL ÷ 40)', async () => {
  await A.p.evaluate(() => setAktifLok('D-mamul'));
  await A.p.evaluate((id) => { iadeAl(id); const s = db.satislar.find(x => x.id === id); const i = s.kalemler.findIndex(k => /Gömlek/.test(k.urun)); iadeAdet(i, 'Siyah', 1, s.kalemler[i].mik);
    if ($('iade-nakit')) $('iade-nakit').checked = false; iadeKaydet(); try { closeM(); } catch (e) {} }, SB); await onayla(A); },
  () => [[SK(P1, RS1, 'L-m2'), ADET(1)], [`c|${C2}|bakiyeUSD`, -MONEY(5)]]);
r1 = await adim('19d yönetici: Merkez satışından 1 seri Gömlek iadesi BÖLGE\'de kabul edilir + "satış mağazasına gönder" → stok Bölge\'ye girer, AYRI transfer Bölge → Merkez yolda; cari −200', async () => {
  await A.p.evaluate((id) => { iadeAl(id); const s = db.satislar.find(x => x.id === id); const i = s.kalemler.findIndex(k => /Gömlek/.test(k.urun)); iadeAdet(i, 'Siyah', 1, s.kalemler[i].mik);
    $('iade-kabul').value = 'L-m2'; iadeCiz(); $('iade-transfer').checked = true; if ($('iade-nakit')) $('iade-nakit').checked = false; iadeKaydet(); try { closeM(); } catch (e) {} }, SA); await onayla(A); },
  () => [[CK(C1), -MONEY(200)]]);
const IADE19 = skHepsi('satislar').filter(s => s.tip === 'iade' && s.kaynakId === SA).sort((a, b) => b.tarih - a.tarih)[0] || {}, TRI = sk('transferler', IADE19.transferId);
T('V2 iade kaydında satış / kabul lokasyonu ve transfer AYRI: satış Merkez, kabul Bölge; transfer Bölge → Merkez yolda (1 seri), iadeye bağlı', IADE19.satisLokId === 'L-m1' && IADE19.kabulLokId === 'L-m2' && IADE19.lokId === 'L-m2'
  && !!TRI && TRI.fromLok === 'L-m2' && TRI.toLok === 'L-m1' && TRI.durum === 'yolda' && TRI.iadeId === IADE19.id, { iade: { s: IADE19.satisLokId, k: IADE19.kabulLokId, t: IADE19.transferId }, TRI });
r1 = await adim('19e Merkez iadenin transferini teslim alır → Merkez +1 seri Gömlek', async () => { await trTeslim(M1, TRI.id); }, () => [[SK(P1, RS1, 'L-m1'), ADET(1)]]);
r1 = await adim('19f yönetici: USD tedarikçinin USD borcuna TL bankadan 4 100 TL havale (1 USD = 41) → USD borç −100 (TL bakiyesi DEĞİŞMEZ), banka −4 100 TL', async () => {
  await A.p.evaluate(([T2, HB]) => { formOdeme(T2); $('o-tur').value = 'Havale'; $('o-hesap').value = String(HB); $('o-borcpb').value = 'USD'; odemeGuncelle(1); $('o-t').value = '4100'; $('o-kur').value = '41'; _odemeKurElle = true; odemeGuncelle(); kaydetOdeme(T2); }, [T2, HB]); await onayla(A); },
  () => [[CKU(T2), -MONEY(100)], [HK(HB), -MONEY(4100)]]);
{ const h = skHepsi('hareketler').filter(x => x.cariId === T2).sort((a, b) => b.tarih - a.tarih)[0] || {};
  T('V3 dövizli ödemenin hareketinde dönüşüm AÇIK: 4 100 TL ÷ 41 = 100 USD (yön TL/USD, kaynak manuel), TL bakiyesi 0', h.sema === 2 && h.pb === 'TL' && h.tutar === 4100 && h.kur === 41 && h.kurYon === 'TL/USD' && h.kurKaynak === 'manuel' && h.cariPB === 'USD' && h.cariTutar === 100 && so(CK(T2)) === 0, h); }
r1 = await adim('19g Bölge mağaza: Sim Müşteri TL\'den 450 TL nakit → Bölge kasası +450 TL, cari −450 TL (dövizli kasa adımları 20. bölümde)', async () => {
  await M2.p.evaluate(([C1, H2]) => { formOdeme(C1); $('o-tur').value = 'Nakit'; $('o-hesap').value = String(H2); odemeGuncelle(1); $('o-t').value = '450'; kaydetOdeme(C1); }, [C1, H2]); await onayla(M2); },
  () => [[HK(H2), MONEY(450)], [CK(C1), -MONEY(450)]]);
r1 = await adim('19h yönetici (cihazı Mamul Depo\'da): Sim Müşteri USD\'den 1 000 TL kart tahsilatı BÖLGE POS\'u ile → cari −1 000; POS kaydı Bölge\'de, %1,5, 3 gün, Bölge bankası', async () => {
  await A.p.evaluate((C2) => { formOdeme(C2); $('o-tur').value = 'Kredi Kartı'; odemeGuncelle(); $('o-pos').value = 'P-bolge'; $('o-borcpb').value = 'TL'; odemeGuncelle(1); $('o-t').value = '1000'; kaydetOdeme(C2); }, C2); await onayla(A); },
  () => [[CK(C2), -MONEY(1000)]]);
const KK19 = skHepsi('cekler').filter(c => c.tur === 'kk' && c.cariId === C2 && c.durum === 'portfoyde')[0] || {};
T('V4 POS tahsilatı gerçek lokasyonda: Bölge mağaza (cihaz Mamul Depo\'da), POS Bölge, komisyon %1,5, valör 3 gün, Bölge bankası', KK19.lokId === 'L-m2' && KK19.posId === 'P-bolge' && KK19.komisyon === 1.5 && KK19.valorGun === 3 && KK19.hesapId === HB2
  && Math.round((KK19.vade - Date.now()) / 864e5) === 3, KK19);
r1 = await adim('19i yönetici: Bölge POS tahsili → Bölge bankası +1 000 − 15 komisyon = +985', async () => { await A.p.evaluate((id) => cekTahsil(id), KK19.id); await onayla(A); }, () => [[HK(HB2), MONEY(985)]]);
let TS1;
r1 = await adim('19j depocu: Mamul Depo → Sevk Depo 2 seri Gömlek, Sevk Depo teslim alır', async () => { TS1 = await transfer(D, P1, 'Siyah', 2, 'D-mamul', 'D-sevk'); await sakin(); await trTeslim(D, TS1); },
  () => [[SK(P1, RS1, 'D-mamul'), -ADET(2)], [SK(P1, RS1, 'D-sevk'), ADET(2)]]);
r1 = await adim('19k depocu: Sevk Depo → Bölge 1 seri (mal tüketildi), Bölge teslim alır', async () => { const id = await transfer(D, P1, 'Siyah', 1, 'D-sevk', 'L-m2'); await sakin(); await trTeslim(M2, id); },
  () => [[SK(P1, RS1, 'D-sevk'), -ADET(1)], [SK(P1, RS1, 'L-m2'), ADET(1)]]);
let iptalToast = '';
r1 = await adim('19l yönetici ilk transferi (2 seri) İPTAL etmek ister → Sevk Depo\'da 1 kaldı: iptal YAPILMAZ, hiçbir stok değişmez', async () => { await A.p.evaluate((id) => transferIptal(id), TS1); await onayla(A);
  iptalToast = await A.p.evaluate(() => $('toast').textContent); await kapatPencere(A); }, () => []);
T('V5 tüketilmiş transferin iptali reddedildi (neden bildirildi), transfer "teslim" duruyor', /iptal edilemez/.test(iptalToast) && (sk('transferler', TS1) || {}).durum === 'teslim', { iptalToast, t: sk('transferler', TS1) });
r1 = await adim('19m yönetici kontrollü TERS TRANSFER: Sevk Depo\'da kalan 1 seri → Mamul Depo (yolda); depocu teslim alır', async () => { await A.p.evaluate((id) => transferTers(id), TS1); await sakin();
  const id = await A.p.evaluate(() => db.transferler.slice(-1)[0].id); await trTeslim(D, id); },
  () => [[SK(P1, RS1, 'D-sevk'), -ADET(1)], [SK(P1, RS1, 'D-mamul'), ADET(1)]]);
{ const ters = skHepsi('transferler').find(t => t.tersId === TS1);
  T('V6 ters transfer AYRI kayıt (asıl transfere bağlı), teslim edildi; asıl transfer değişmedi', !!ters && ters.fromLok === 'D-sevk' && ters.toLok === 'D-mamul' && ters.durum === 'teslim' && (sk('transferler', TS1) || {}).durum === 'teslim', ters); }


// ---------- 20 v190 ÇOKLU PARA BİRİMLİ CARİ (sunucu denetimli; bağımsız defter): USD / EUR kasalar, aynı ve farklı para biriminden tahsilat,
//            yetkisiz mahsup reddi + yeniden gönderim, çevrimdışı ve eşzamanlı tahsilat, eşzamanlı tahsilat iptali ----------
const CKE = (id) => `c|${id}|bakiyeEUR`;
const tah = (C, cid, o) => C.p.evaluate(([cid, o]) => { formOdeme(cid); const set = (id, v) => { const el = $(id); if (el && v !== undefined) { el.value = String(v); el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); } };
  set('o-tur', o.tur || 'Nakit'); set('o-hesap', o.hesap); set('o-borcpb', o.borcPB); set('o-t', o.tutar); if (o.kur !== undefined) set('o-kur', o.kur); kaydetOdeme(cid);
  return (db.hareketler.filter(h => h.cariId === cid).slice(-1)[0] || {}).id; }, [cid, o]);
r1 = await adim('20a Bölge: Sim Müşteri USD\'ye 2 seri Gömlek USD VERESİYE (2 × 200 TL ÷ 40 = 10 USD) → USD borç +10 (TL bakiyesi değişmez)', async () => {
  await satis(M2, { mid: C2, pb: 'USD', kalemler: [{ uid: P1, renk: 'Siyah', adet: 2 }], odemeler: [] }); await onayla(M2); },
  () => [[SK(P1, RS1, 'L-m2'), -ADET(2)], [CKU(C2), MONEY(10)]]);
r1 = await adim('20b Bölge mağaza: 6 USD nakit → Bölge USD kasası (+6 USD); USD borç −6 (aynı para birimi: kural mağazaya açık)', async () => { await tah(M2, C2, { hesap: HU2, borcPB: 'USD', tutar: 6 }); await onayla(M2); },
  () => [[HK(HU2), MONEY(6)], [CKU(C2), -MONEY(6)]]);
const red0 = OPS.filter(o => o.r.sonuc === 'red').length;
r1 = await adim('20c Bölge mağaza USD borca TL kasadan 168 TL (1 USD = 42) mahsup etmek ister → sunucu REDDEDER (farklı para birimi mahsubu yalnız yönetici), iz kalmaz', async () => {
  await tah(M2, C2, { hesap: H2, borcPB: 'USD', tutar: 168, kur: 42 }); await onayla(M2); await sakin(); await bekle(300); }, () => []);
const red20c = OPS.filter(o => o.r.sonuc === 'red').slice(red0);
T('V7 yetkisiz farklı para birimi mahsubu sunucuda reddedildi (para kuralı); mağaza cihazında bakiye geri döndü', red20c.length === 1 && /para kuralı|anahtar yetkisi/.test(red20c[0].r.mesaj || '') && await M2.p.evaluate((C2) => Math.round(cari(C2).bakiyeUSD * 100), C2) === so(CKU(C2)), red20c.map(o => o.r.mesaj));
{ const once = JSON.stringify([...sunucu.ozet.entries()].filter(([k]) => ilgili(k)).sort()); const r = await sunucu.istemci().uygula(JSON.parse(JSON.stringify(red20c[0].op)));
  T('V8 reddedilen işlem AYNEN yeniden gönderildi → yine RED; sunucuda hiçbir bakiye değişmedi (çift / yarım kayıt yok)', r.sonuc === 'red' && JSON.stringify([...sunucu.ozet.entries()].filter(([k]) => ilgili(k)).sort()) === once, r); }
let HR20;
r1 = await adim('20d yönetici aynı mahsubu yapar: TL bankaya 168 TL, 1 USD = 42 → USD borç −4 (K14 sunucu denetimi: kur yönü, mahsup tutarı)', async () => { HR20 = await tah(A, C2, { tur: 'Havale', hesap: HB, borcPB: 'USD', tutar: 168, kur: 42 }); await onayla(A); },
  () => [[HK(HB), MONEY(168)], [CKU(C2), -MONEY(4)]]);
{ const d = sunucu.denetimler.filter(x => x.kontrol && x.kontrol.includes('K14 döviz mahsubu')).slice(-1)[0];
  T('V9 sunucu denetimi K14 mahsubu doğruladı (168 TL ÷ 42 = 4 USD) ve K1 / K2 kasa + cari anahtarları hareketle birebir', !!d && d.sonuc === 'tamam' && d.kontrol.includes('K1 kasa = kasa hareketleri'), d && { s: d.sonuc, k: d.kontrol, b: d.bulgu }); }
r1 = await adim('20e Bölge: Sim Müşteri EUR\'ya 9 Tişört EUR (900 TL ÷ 45 = 20 EUR) veresiye; müşteri 20 EUR\'yu Merkez\'de nakit öder (Merkez EUR kasası)', async () => {
  await satis(M2, { mid: C3, pb: 'EUR', kalemler: [{ uid: P2, renk: 'Beyaz', adet: 9 }], odemeler: [] }); await onayla(M2); await sakin(); await tah(M1, C3, { hesap: HE1, borcPB: 'EUR', tutar: 20 }); await onayla(M1); },
  () => [[SK(P2, RB2, 'L-m2'), -ADET(9)], [HK(HE1), MONEY(20)]]);
r1 = await adim('20f Bölge ÇEVRİMDIŞI 1,50 USD nakit tahsilat (USD kasa); bağlanınca bir kez işlenir', async () => { await agKes(M2); await tah(M2, C2, { hesap: HU2, borcPB: 'USD', tutar: 1.5 }); await onayla(M2); await agAc(M2); await sakin(); },
  () => [[HK(HU2), MONEY(1.5)], [CKU(C2), -MONEY(1.5)]]);
r1 = await adim('20g İKİ cihaz (Merkez + Bölge, ikisi de çevrimdışı) aynı müşteriden aynı anda TL tahsilat (100 + 50) → ikisi de kendi kasasında, borç −150', async () => {
  await agKes(M1); await agKes(M2); await tah(M1, C1, { hesap: H1, borcPB: 'TL', tutar: 100 }); await onayla(M1); await tah(M2, C1, { hesap: H2, borcPB: 'TL', tutar: 50 }); await onayla(M2);
  await agAc(M1); await sakin(M1); await agAc(M2); await sakin(); },
  () => [[HK(H1), MONEY(100)], [HK(H2), MONEY(50)], [CK(C1), -MONEY(150)]]);
r1 = await adim('20h yönetici VE ortak (ikisi çevrimdışı) 20d mahsubunu AYNI ANDA iptal eder → bir kez uygulanır: USD borç +4, banka −168 (ikinci "zaten")', async () => {
  await agKes(A); await agKes(O); for (const C of [A, O]) { await C.p.evaluate((id) => hareketIptal(id), HR20); await onayla(C); } await agAc(A); await sakin(A); await agAc(O); await sakin(); await bekle(300); },
  () => [[HK(HB), -MONEY(168)], [CKU(C2), MONEY(4)]]);
{ const asil = sk('hareketler', HR20), ters = skHepsi('hareketler').filter(h => h.iptalEdilen === HR20);
  T('V10 eşzamanlı iptal: asıl hareket "iptal" işaretli duruyor (silinmedi), sunucuda TEK ters kayıt', !!asil && asil.iptal === true && ters.length === 1, { asil: asil && asil.iptal, ters: ters.length }); }
T('V11 para birimi bazlı kasa mutabakatı (sunucu): Bölge USD kasası 10 + 6 + 1,50 = 17,50 USD, Merkez EUR kasası 20 EUR — TL toplamlarına KATILMADI', so(HK(HU2)) === MONEY(17.5) && so(HK(HE1)) === MONEY(20) && BEK.get(HK(HU2)) === MONEY(17.5), { u: so(HK(HU2)), e: so(HK(HE1)) });

// ---------- 21 v191 FİNANSAL AKIŞLAR (sunucu denetimli; bağımsız defter): dövizli kasaya kapora (açık kur), kapora iadesi, dövizli taksit (TL bankadan
//            açık kur), döviz bozdurma, cari para birimi mahsubu, ürün kartından EUR alım, ikinci müşterinin portal siparişi ----------
let SP3; const OPS21 = OPS.length;
r1 = await adim('21a yönetici (Bölge): Sim Müşteri USD için özel üretim (TL sipariş) + 25 USD kapora Bölge USD kasasına, 1 USD = 40 → USD kasa +25 USD, TL avans −1 000 (satış borcu YOK)', async () => {
  await A.p.evaluate(() => setAktifLok('L-m2'));
  SP3 = await A.p.evaluate(([P1, C2]) => { spYeniForm('ozel'); $('spn-m').value = String(C2); $('spn-acik').value = 'v191 kapora'; $('spn-u').value = String(P1); spYeniUrun(); ['S', 'M', 'L', 'XL'].forEach(b => { $('spn-b-' + b).value = '1'; }); spYeniEkle(); spYeniKaydet(); try { closeM(); } catch (e) {} return db.musSiparis.slice(-1)[0].id; }, [P1, C2]);
  await sakin(); await A.p.evaluate(([id, HU2]) => { spKaporaForm(id); $('sp-hs').value = String(HU2); spKaporaGuncelle(); $('sp-od').value = '25'; $('sp-kur').value = '40'; spKaporaGuncelle(); spKaporaKaydet(id); try { closeM(); } catch (e) {} }, [SP3, HU2]); },
  () => [[HK(HU2), MONEY(25)], [CK(C2), -MONEY(1000)]]);
{ const once = OPS.length; const t = await A.p.evaluate(([id, HU2]) => { window.__t = ''; const ot = window.toast; window.toast = (m) => { window.__t = String(m); }; try { spKaporaIade(id, 400, HU2); } finally { window.toast = ot; } return window.__t; }, [SP3, HU2]);
  T('V12 TL kaporanın iadesi USD kasadan istenir → BAŞTAN engellendi (sessiz kur dönüşümü yok); sunucuya işlem gitmedi', /TL kasasından/.test(t) && OPS.length === once, t); }
r1 = await adim('21b yönetici: kaporadan 400 TL iade, Bölge TL kasasından → kasa −400, avans kapanır (cari +400); kalan kapora 600', async () => { await A.p.evaluate(([id, H2]) => spKaporaIade(id, 400, H2), [SP3, H2]); await onayla(A); },
  () => [[HK(H2), -MONEY(400)], [CK(C2), MONEY(400)]]);
let S21;
r1 = await adim('21c yönetici: Sim Müşteri USD\'nin 20a USD veresiye satışına 2 taksit; 1. taksit (5 USD) Merkez TL bankasına, 1 USD = 41 → banka +205 TL, USD borç −5', async () => {
  S21 = await A.p.evaluate((C2) => (db.satislar.filter(s => s.mid === C2 && s.pb === 'USD' && !s.iptal && !(+s.odenen) && s.tip !== 'iade').slice(-1)[0] || {}).id, C2);
  await A.p.evaluate((id) => { odemePlaniAc(id); $('op-n').value = '2'; odemePlaniKaydet(id); try { closeM(); } catch (e) {} }, S21); await sakin();
  await A.p.evaluate(([id, HB]) => { taksitOde(id, 0); $('tk-hs').value = String(HB); taksitGuncelle(); $('tk-kur').value = '41'; taksitGuncelle(); taksitOdeKaydet(id, 0); try { closeM(); } catch (e) {} }, [S21, HB]); await onayla(A); },
  () => [[HK(HB), MONEY(205)], [CKU(C2), -MONEY(5)]]);
r1 = await adim('21d yönetici: DÖVİZ BOZDURMA Bölge USD kasası → Bölge TL kasası 10 USD, 1 USD = 41 → USD kasa −10 USD, TL kasa +410 TL (iki hareket, kurla)', async () => {
  await A.p.evaluate(([HU2, H2]) => { formTransfer(HU2); $('tr-from').value = String(HU2); $('tr-to').value = String(H2); trGuncelle(); $('tr-t').value = '10'; $('tr-kur').value = '41'; kaydetTransfer(); }, [HU2, H2]); },
  () => [[HK(HU2), -MONEY(10)], [HK(H2), MONEY(410)]]);
r1 = await adim('21e yönetici: Sim Müşteri USD cari para birimi mahsubu — TL bakiyesine +420 TL, USD borcundan −10 USD (1 USD = 42); kasa değişmez', async () => {
  await A.p.evaluate((C2) => { cariMahsupForm(C2); $('cm-kaynak').value = 'TL'; $('cm-hedef').value = 'USD'; $('cm-t').value = '420'; $('cm-kur').value = '42'; cariMahsupKaydet(C2); }, C2); await onayla(A); },
  () => [[CK(C2), MONEY(420)], [CKU(C2), -MONEY(10)]]);
let P5, R5;
r1 = await adim('21f yönetici (Ana Depo): ürün kartından EUR alım — 6 × 12 EUR "Sim İtalyan Kumaş" Sim Kumaşçı\'dan → stok +6, tedarikçinin EUR borcu +72 EUR (TL\'ye çevrilmedi)', async () => {
  await A.p.evaluate(() => setAktifLok('D-ana'));
  await A.p.evaluate((T1) => { formUrun(0); $('u-ad').value = 'Sim İtalyan Kumaş'; $('u-kod').value = 'SIK-1'; $('u-kat').value = 'Kumaş'; $('u-alis').value = '12'; $('u-satis').value = '25';
    setBirim('adet'); setKaynak('alim'); if ($('u-ted')) $('u-ted').value = String(T1); uPB = 'EUR'; fRenk = [{ ad: 'Gri', hex: '#888888', foto: '', barkod: genBarkod(), stok: 6, kirik: null }]; cizRenk(); kaydetUrun(0); }, T1);
  await onayla(A); [P5, R5] = await A.p.evaluate(() => { const u = db.urunler.find(x => x.ad === 'Sim İtalyan Kumaş'); return u ? [u.id, u.renkler[0].rid] : [null, null]; }); },
  () => [[SK(P5, R5, 'D-ana'), ADET(6)], [CKE(T1), MONEY(72)]]);
let PS2;
r1 = await adim('21g0 yönetici (Bölge): 5 Tişört sayım girişi (portal siparişi için stok)', async () => { await A.p.evaluate((P2) => { setAktifLok('L-m2'); const u = urun(P2), r = u.renkler[0]; r.stok = (+r.stok || 0) + 5; syncStok(u); b2Etiket({ tur: 'stok', aciklama: 'sayım girişi' }); save(); }, P2); },
  () => [[SK(P2, RB2, 'L-m2'), ADET(5)]]);
r1 = await adim('21g ikinci portal: Sim Müşteri EUR portaldan 2 Tişört ister → SUNUCU kaydı; Bölge onaylar → TL satış (portal fiyatı TL), TL borç +200; EUR bakiyesine dokunulmaz', async () => {
  const kayit = portalBekleyenKaydi('sim-portal-2', { uid: 'mus-3', mus: 'Sim Müşteri EUR', kalemler: [{ uid: P2, urun: 'Sim Tişört', mik: 2, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Beyaz', mik: 2 }] }], tutar: 200 }, C3, Date.now()); PS2 = kayit.id;
  const r = await sunucu.istemci().uygula({ id: 'ps-sim-portal-2', grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, model: 2, kul: 'uid-A', cihaz: 'sunucu', tarih: Date.now(), aciklama: 'Portal siparişi (sunucu)', lokId: null, etki: {}, anahtarlar: [],
    kayitlar: [{ L: 'bekleyenPortal', id: String(kayit.id), j: kararliJSON(kayitTemizle('bekleyenPortal', kayit)), o: null }], skalerler: [], tur: 'genel', kesik: 0, cariAnahtar: null, kasaAnahtar: null });
  if (r.sonuc !== 'tamam') throw new Error('portal kaydı: ' + JSON.stringify(r)); await sakin(); await bekle(300);
  await M2.p.evaluate((id) => portalOnay(id), kayit.id); await onayla(M2); },
  () => [[SK(P2, RB2, 'L-m2'), -ADET(2)], [CK(C3), MONEY(200)]]);
{ const sp = sk('musSiparis', SP3) || {}, st = sk('satislar', S21) || {}, hb = skHepsi('hareketler'), ps = skHepsi('satislar').filter(x => x.kaynak === 'portal' && x.mid === C3);
  const kap = hb.find(h => h.siparisId === SP3 && h.tip === 'tahsilat'), boz = hb.filter(h => h.tur === 'Döviz Bozdurma'), mah = hb.find(h => h.tip === 'mahsup' && h.cariId === C2), tk = hb.find(h => h.satisId === S21 && h.tur === 'Taksit');
  T('V13 kapora: sipariş avansı TL 1 000 − 400 iade = 600; kapora hareketi 25 USD ödendi ↔ 1 000 TL avans, kur 40 TL/USD (sema 2); satış borcu oluşmadı', +sp.kapora === 600 && !!kap && kap.sema === 2 && kap.pb === 'USD' && kap.tutar === 25 && kap.cariPB === 'TL' && kap.cariTutar === 1000 && kap.kur === 40 && kap.kurYon === 'TL/USD', { kapora: sp.kapora, kap });
  T('V14 taksit: 1. taksit ödendi (satış kaydında), hareket 205 TL ↔ 5 USD kur 41; 2. taksit açık', !!st.taksitler && st.taksitler[0].odendi && !st.taksitler[1].odendi && !!tk && tk.pb === 'TL' && tk.tutar === 205 && tk.cariPB === 'USD' && tk.cariTutar === 5 && tk.kur === 41, { t: st.taksitler, tk });
  T('V15 döviz bozdurma iki hareketle kayıtlı (10 USD çıkış ↔ 410 TL giriş, kur 41, yön TL/USD); cari mahsup hareketi 420 TL ↔ 10 USD kur 42', boz.length === 2 && boz.every(h => h.kur === 41 && h.kurYon === 'TL/USD') && boz.some(h => h.hesapId === HU2 && h.yon === 'out' && h.tutar === 10) && boz.some(h => h.hesapId === H2 && h.yon === 'in' && h.tutar === 410)
    && !!mah && mah.sema === 2 && mah.pb === 'TL' && mah.tutar === 420 && mah.cariPB === 'USD' && mah.cariTutar === 10 && mah.kur === 42, { boz, mah });
  T('V16 ikinci portal: satış TL, cariPB TL işaretli; EUR bakiyesi değişmedi; müşteri belgesi (sunucu) yalnız kendi siparişini / borcunu gösterir', ps.length === 1 && ps[0].cariPB === 'TL' && (ps[0].pb || 'TL') === 'TL' && so(CKE(C3)) === (BEK.get(CKE(C3)) || 0)
    && (() => { const b = musteriBelgesi({ cari: sk('cariler', C3), bakiyeKurus: so(CK(C3)), satislar: skHepsi('satislar'), siparisler: skHepsi('musSiparis') }); return Math.round(b.bakiye * 100) === BEK.get(CK(C3)) && !JSON.stringify(b).includes('Sim Müşteri TL'); })(), { ps: ps.map(x => [x.pb, x.cariPB]) });
  const d = sunucu.denetimler.filter(x => x.kontrol && x.kontrol.includes('K14 döviz mahsubu') && x.sonuc === 'tamam').length;
  T('V17 sunucu denetimi (K14) 21. bölümün dövizli hareketlerini (kapora, taksit, mahsup) doğrulayarak kabul etti; hiçbiri reddedilmedi', d >= 5 && !OPS.slice(OPS21).some(o => o.r.sonuc === 'red'), d); }

// ================= BAĞIMSIZ MUTABAKAT =================
await sakin(); await bekle(800);
const fark = []; for (const k of new Set([...BEK.keys(), ...[...sunucu.ozet.keys()].filter(ilgili)])) { if (k.startsWith('m|')) continue; const b = BEK.get(k) || 0, g = so(k); if (b !== g) fark.push({ k, beklenen: b, sunucu: g }); }
if (mTop() !== kumasBek) fark.push({ k: 'm|' + KUMAS + '|* (kumaş toplamı)', beklenen: kumasBek, sunucu: mTop() });
const kaynak = (k) => ADIMLAR.filter(a => a.sapma.some(s => s.k === k)).map(a => ({ adim: a.ad, ...a.sapma.find(s => s.k === k) }));
const rapor = fark.map(f => ({ ...f, adimlar: kaynak(f.k) }));
if (rapor.length) { console.log('FARK RAPORU (anahtar, beklenen, sunucu, sapan adımlar):'); for (const r of rapor) console.log('  ' + JSON.stringify(r)); }
const sapanAdim = ADIMLAR.filter(a => a.sapma.length || a.hata);
if (sapanAdim.length) { console.log('BEKLENENDEN SAPAN ADIMLAR:'); for (const a of sapanAdim) console.log('  ' + JSON.stringify(a).slice(0, 900)); }
T(`M1 STOK ve PARA mutabakatı: ${BEK.size} anahtarın hepsi (ürün × renk × beden × lokasyon fiziksel / rezerve / kırık, müşteri, tedarikçi, fasoncu cari, 3 kasa, kumaş) bağımsız defterle AYNI`, rapor.length === 0, rapor.slice(0, 8));
T(`M2 ${ADIMLAR.length} adımın her biri beklenen etkiyi BİREBİR yaptı (fazla / eksik / başka anahtar etkisi yok)`, sapanAdim.length === 0, sapanAdim.map(a => a.ad));
// kayıt bazlı mutabakat
const portfoy = skHepsi('cekler').filter(c => c.tip === 'alinan' && c.durum === 'portfoyde' && !c.iptal).map(c => (c.tur || 'cek') + ':' + Math.round(+c.tutar) + ':' + (c.pb || 'TL')).sort();
const bekPortfoy = CEK.map(c => c.tur + ':' + Math.round(c.tutar) + ':' + (c.pb || 'TL')).sort();
T('M3 ÇEK PORTFÖYÜ ve POS BEKLEYEN (bağımsız): portföyde 10 USD çek (kendi para biriminde) + 1 000 TL çek; POS bekleyen 0 (tahsil edildi)', JSON.stringify(portfoy) === JSON.stringify(bekPortfoy), { portfoy, bekPortfoy });
const vadeler = skHepsi('cekler').filter(c => c.tip === 'alinan' && c.durum === 'portfoyde').map(c => Math.round((c.vade - Date.now()) / 864e5)).sort((a, b) => a - b);
T('M3 çek vadeleri: 30 ve 60 gün', JSON.stringify(vadeler) === JSON.stringify([30, 60]), vadeler);
const yolda = skHepsi('transferler').filter(t => t.durum === 'yolda' && !t.iptal);
T('M4 TRANSFER: yolda bekleyen yok (hepsi teslim alındı)', yolda.length === 0, yolda.map(t => t.id));
const ie = sk('isemirleri', IE);
T('M5 ÜRETİM / FASONCU: iş emri tamam, her durakta gönderilen = gelen (fasoncuda mal kalmadı); fason borçları: kesim 320, dikim 600 (ödeme sonrası), ütü 480 TL', ie.durum === 'tamam' && ie.duraklar.every(d => d.gonderilen === d.gelen + (d.defolu || 0)) && so(CK(F3)) === MONEY(320) && so(CK(F1)) === MONEY(600) && so(CK(F2)) === MONEY(480), { duraklar: ie.duraklar.map(d => [d.ad, d.gonderilen, d.gelen]) });
const oz = sk('musSiparis', SP2) || {};
T('M6 MÜŞTERİ AVANSI: özel üretim kaporası 2 000, mahsup 1 000 → kalan avans 1 000 TL; Sim Müşteri USD cari −2 000 + 1 000 = −1 000 TL (alacaklı)', +oz.kapora === 2000 && +oz.kaporaMahsup === 1000 && C2_17 === -MONEY(1000), { kapora: oz.kapora, mahsup: oz.kaporaMahsup, c2: so(CK(C2)) });
const sp1 = sk('musSiparis', SP1);
T('M7 REZERVE / KULLANILABİLİR: ön siparişte 40 Tişört ayrılı (Merkez rezerve 40), teslim 60/100', sp1.satirlar[0].rezerve === 40 && sp1.satirlar[0].teslim === 60 && so(SK(P2, RB2, 'L-m1~R')) === ADET(40));
const pbTop = {}; for (const s of skHepsi('satislar').filter(s => s.tip !== 'iade' && !s.iptal)) pbTop[s.pb || 'TL'] = Math.round(((pbTop[s.pb || 'TL'] || 0) + +s.tutar) * 100) / 100;
T('M8 PARA BİRİMİ BAZLI satış toplamları: USD 20 (11b) + 10 (20a) = 30; EUR yalnız 20e (20 EUR; 11c iptal edildi); TL satışlar ayrı', pbTop.USD === 30 && pbTop.EUR === 20, pbTop);
const mus1 = musteriBelgesi({ cari: sk('cariler', C1), bakiyeKurus: so(CK(C1)), satislar: skHepsi('satislar'), siparisler: skHepsi('musSiparis') }), mus2 = musteriBelgesi({ cari: sk('cariler', C2), bakiyeKurus: so(CK(C2)), satislar: skHepsi('satislar'), siparisler: skHepsi('musSiparis') });
T('M9 PORTAL (sunucu belgesi): Sim Müşteri TL bakiyesi defterle aynı, açık siparişleri görünür; Sim Müşteri USD belgesinde TL müşterinin hiçbir kaydı yok', Math.round(mus1.bakiye * 100) === BEK.get(CK(C1)) && mus1.siparisler.some(o => o.id === SP1)
  && !mus2.siparisler.some(o => o.id === SP1) && !JSON.stringify(mus2).includes('Sim Müşteri TL'), { b1: mus1.bakiye, bek: (BEK.get(CK(C1)) || 0) / 100 });
// cihazların yerel görünümü = sunucu (rolün GÖREBİLDİĞİ her alan ayrı ayrı)
const gor = await Promise.all(H.map(C => C.p.evaluate(([P1, P2]) => { const n = (o) => Object.keys(o || {}).sort().filter(k => +o[k]).map(k => k + '=' + o[k]).join(',');
  const stok = [P1, P2].map(id => { const u = urun(id); if (!u) return 'yok'; const r = u.renkler[0]; return n({ ...r.loklar, [aktifLok]: r.stok }) + '|' + n(Object.fromEntries(Object.entries(r.kirikLok || {}).map(([l, m]) => [l, Object.values(m || {}).reduce((a, v) => a + v, 0)]))); }).join(' ; ');
  return { stok, cari: JSON.stringify(db.cariler.map(c => [c.id, Math.round((+c.bakiye || 0) * 100)]).sort()), kasa: JSON.stringify(db.hesaplar.map(h => [h.id, Math.round((+h.bakiye || 0) * 100)]).sort()) }; }, [P1, P2])));
const sunucuCari = JSON.stringify([C1, C2, C3, T1, T2, F1, F2, F3].map(id => [id, so(CK(id))]).sort()), sunucuKasa = JSON.stringify([H1, H2, HB, HB2, HU2, HE1, HBE2].map(id => [id, so(HK(id))]).sort());
const ad = H.map(C => C.ad), g = (x) => gor[ad.indexOf(x)];
T('M10 yerel görünüm = sunucu: stok (5 personel cihazı), müşteri/tedarikçi/fason carileri (yönetici, ortak, iki mağaza), kasa ve banka (yönetici, ortak)',
  ['O', 'M1', 'M2', 'D'].every(x => g(x).stok === g('A').stok) && ['A', 'O', 'M1', 'M2'].every(x => g(x).cari === sunucuCari) && ['A', 'O'].every(x => g(x).kasa === sunucuKasa),
  { stok: Object.fromEntries(ad.map((x, i) => [x, gor[i].stok])), cariA: g('A').cari, sunucuCari, kasaA: g('A').kasa, sunucuKasa });
// fark raporu kendini sınar: uygulama +3 yapar, defter +2 bekler → rapor o ADIMI ve ANAHTARI göstermeli
{ const r = await adim('K öz-denetim: Ana Depo Tişört sayımı +3 yapılır, defter (bilerek yanlış) +2 bekler', async () => { await A.p.evaluate((P2) => { setAktifLok('D-ana'); const u = urun(P2), r = u.renkler[0]; r.stok = (+r.stok || 0) + 3; syncStok(u); b2Etiket({ tur: 'stok', aciklama: 'öz-denetim sayımı' }); save(); }, P2); },
    () => [[SK(P2, RB2, 'D-ana'), ADET(2)]]);
  ADIMLAR.pop(); BEK.set(SK(P2, RB2, 'D-ana'), (BEK.get(SK(P2, RB2, 'D-ana')) || 0) + ADET(1));   /* defteri gerçeğe çek: sonraki denetimler etkilenmesin */
  T('M12 fark raporu kendini sınadı: bilinçli sapmayı ADIM ve ANAHTAR düzeyinde buldu (beklenen +2, gerçek +3) — toplam zorla eşitlenmiyor', r.sapma.length === 1 && r.sapma[0].k === SK(P2, RB2, 'D-ana') && r.sapma[0].beklenen === 2000 && r.sapma[0].gercek === 3000, r.sapma); }
// v192 GÜN SONU MUTABAKATI (uygulamanın kendi ekran fonksiyonu; hiçbir şeyi düzeltmez): her mağaza / depo / lokasyonsuz için M1 (kapanış + işlemler = sunucu),
// M2 (cihaz = sunucu), M3 (denetim), M4 (çek / POS portföyü) temiz olmalı VE her satırın sunucu değeri BAĞIMSIZ DEFTERLE aynı olmalı.
{ await sakin(); await bekle(500); const MUT = {}; for (const l of ['L-m1', 'L-m2', 'D-ana', 'D-mamul', 'D-sevk', '']) MUT[l] = await A.p.evaluate(async (l) => JSON.parse(JSON.stringify(await gunSonuMutabakatHesapla(l))), l);
  const bulgu = Object.entries(MUT).flatMap(([l, r]) => r.sorunlar.map(x => l + ' ' + x.tur + ' ' + x.ad + ': ' + x.mesaj.slice(0, 120)));
  T('M13 GÜN SONU MUTABAKATI (2 mağaza + 3 depo + lokasyonsuz): kapanıştan sonraki ' + MUT['L-m1'].islemSayisi + ' işlem; M1 – M4 hiçbir bulgu yok', !!KAPANIS_T && Object.values(MUT).every(r => r.acilisVar && r.tamam), bulgu.slice(0, 8));
  const defterFark = Object.entries(MUT).flatMap(([l, r]) => r.satirlar.filter(x => BEK.has(x.k) && BEK.get(x.k) !== x.gercek).map(x => ({ l, k: x.k, defter: BEK.get(x.k), mutabakat: x.gercek })));
  T('M14 mutabakatın her kasa / cari / stok değeri BAĞIMSIZ defterle aynı (' + Object.values(MUT).reduce((a, r) => a + r.satirlar.filter(x => BEK.has(x.k)).length, 0) + ' değer)', defterFark.length === 0, defterFark.slice(0, 8)); }
const redler = OPS.filter(o => o.r.sonuc === 'red');
T('M11 sunucu reddi yalnız BEKLENEN üç yerde: yetkisiz hesaba havale (11c0), aynı stoğa eşzamanlı satış (16), mağazanın farklı para birimi mahsubu (20c)', redler.length === 3 && redler.some(o => /anahtar yetkisi/.test(o.r.mesaj || '')) && redler.some(o => /stok eksiye/.test(o.r.mesaj || '')), redler.map(o => o.cihaz + ':' + (o.r.mesaj || '').slice(0, 80)));
console.log(`BİLGİ ${OPS.length} işlem gönderildi; ${redler.length} red: ` + redler.map(o => o.cihaz + ':' + (o.op.aciklama || '').slice(0, 40) + ':' + (o.r.mesaj || '').slice(0, 80)).join(' | '));
const maliyet = OPS.filter(o => o.r.sonuc === 'tamam').map(o => 1 + o.op.anahtarlar.length + o.op.kayitlar.length + o.op.skalerler.length + 1);
console.log(`BİLGİ Firestore yazımı (işlem + özet + kayıt + ayar + denetim): toplam ${maliyet.reduce((a, v) => a + v, 0)}, işlem başına ortalama ${(maliyet.reduce((a, v) => a + v, 0) / maliyet.length).toFixed(1)}, en çok ${Math.max(...maliyet)}`);
T('Z sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 6));
for (const C of H) { C.istemci.kapat(); await C.ctx.close().catch(() => {}); }
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
