// Test 65 — v194 K2 KIRIK PARÇA SATIŞI VE SATIŞ DÜZELTMESİNDE VERİ BÜTÜNLÜĞÜ. GERÇEK index.html; Node içi bellek sunucusu + kuralların JavaScript karşılığı
// (js/bulut2/yetki.mjs — firestore.v2.rules satisAynaAyni ile aynı karar; önceki kayıt bilindiği için eski kayıtta da uygulanır). Gerçek Firebase / emülatör DEĞİL.
// Staging'de bulunan hata (v193): mağaza toplama emrinde satışı "0 tam + 1 M" yapınca İKİ işlem oluşuyordu; para / stok işlemi reddediliyor, yalnız satış
// belgesini değiştiren işlem kabul ediliyordu → belge 100 TL, bakiye 400 TL.
// K1 ilk satışta tek parça (mağaza) · K2 kesinleşmiş satış düzeltmesi mağazada TALEP olur, hiçbir kayıt / bakiye / stok değişmez · K3 düzenleme de talep ·
// K4 yönetici onayı TEK işlem · K5 ret · K6 eski / kurcalanmış istemcinin doğrudan yazımı sunucuda reddedilir (yeniden gönderim de) · K7 iki cihaz aynı son
// parçayı satar (çevrimdışı) → biri kabul, öteki bütünüyle reddedilir, yetim satış belgesi kalmaz · K8 çevrimdışı tek parça satışı bir kez işlenir ·
// K9 USD tek parça satışı · K10 her kullanıcı eylemi TEK işlem · K11 iki yönetici aynı talebi onaylar → bir kez · K12 tek parça + bütün tam seriler → kayıt yok ·
// K13 ilk satıştaki tek parça satırı depo düzeltmesine karışmaz · K14 talepten sonra değişmiş satışta eski talep uygulanmaz · K15 mağazanın para / stok
// etkisi olmayan düzenlemesi doğrudan kaydedilir · K16 düzenleme 'ilk' işaretini korur · K17 yeniden istenen talep başka cihazda onaylanır ·
// K18 lokasyonsuz eski satışta bilgi düzenlemesi talepsiz · K19 fotoğraf buluta taşınsa da talep onaylanır.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { bellekSunucu } from '../js/bulut2/bellek-sunucu.mjs';
import { islemYetkisi } from '../js/bulut2/yetki.mjs';
import { kararliJSON, kayitTemizle } from '../js/bulut2/cekirdek.mjs';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 1200) : '')); } };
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
const SEED = await (async () => { const c = await br.newContext({ serviceWorkers: 'block' }); await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  const p = await c.newPage(); await p.goto(U + '/'); await p.waitForFunction(() => typeof seed === 'function'); const v = await p.evaluate(() => JSON.stringify(seed())); await c.close(); return JSON.parse(v); })();

// ---------- işletme: Merkez + Bölge; seri Gömlek (S-M-L-XL, 4'lü), Siyah Merkez 3 seri; TL / USD müşteri; Merkez kasaları ----------
const LOK = [{ id: 'L-m1', ad: 'Merkez', tip: 'magaza' }, { id: 'L-m2', ad: 'Bölge', tip: 'magaza' }];
const RID = 'r_65650000-0000-4000-8000-000000000001', P = 9301, C1 = 9101, C2 = 9102, H1 = 9201, HU = 9202;
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  d.lokasyonlar = LOK; d.kurUSD = 40; d.kurEUR = 45; d.kurTarih = Date.now(); d.ornek = false; d._tomb = {}; d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000, ms: 1000, h: 7000 };
  d.urunler = [{ id: P, ad: 'Seri Gömlek', kod: 'SG', birim: 'seri', seri: 4, bedenler: ['S', 'M', 'L', 'XL'].map(b => ({ beden: b, adet: 1 })), satis: 100, alis: 50, pb: 'TL',
    renkler: [{ ad: 'Siyah', hex: '#111', rid: RID, barkod: '2990065000001', stok: 3, loklar: { 'L-m1': 3, 'L-m2': 0 } }], loklar: { 'L-m1': 3, 'L-m2': 0 }, stok: 3, _m: 1 }];
  d.cariler = [{ id: C1, ad: 'K2 Müşteri TL', tip: 'musteri', bakiye: 0, tel: '' }, { id: C2, ad: 'K2 Müşteri USD', tip: 'musteri', bakiye: 0, bakiyeUSD: 0, paraTercih: 'USD' }];
  d.hesaplar = [{ id: H1, ad: 'Merkez Kasa TL', tur: 'nakit', lokId: 'L-m1', bakiye: 0 }, { id: HU, ad: 'Merkez Kasa USD', tur: 'nakit', pb: 'USD', lokId: 'L-m1', bakiye: 0 }];
  return JSON.stringify(d); }

// ---------- sunucu: kural karşılığı yetki.mjs (önceki kayıt dahil) ----------
const ROL = { 'uid-A': { rol: 'admin' }, 'uid-A2': { rol: 'admin' }, 'uid-M1': { rol: 'magaza', lokler: ['L-m1'] }, 'uid-M1b': { rol: 'magaza', lokler: ['L-m1'] } };
let sunucu;
const sk = (L, id) => { const v = sunucu.kayit.get(L + '\u0000' + String(id)); return v && v.j ? JSON.parse(v.j) : null; };
const skHepsi = (L) => [...sunucu.kayit.entries()].filter(([k, v]) => k.startsWith(L + '\u0000') && v && v.j).map(([, v]) => JSON.parse(v.j));
const izin = (op) => { const k = { uid: op.kul, onay: true, ...(ROL[op.kul] || { rol: '?' }) };
  const h = islemYetkisi(op, k, { hesapLok: (id) => (sk('hesaplar', id) || {}).lokId, cariTip: (id) => (sk('cariler', id) || {}).tip, kayitVar: (L, id) => !!sk(L, id), kayitAl: (L, id) => sk(L, id), ozet: (key) => sunucu.ozet.has(key) ? sunucu.ozet.get(key) : 0 });
  return h.length ? h.join('; ') : null; };
sunucu = bellekSunucu({ izin, rolBul: (k) => (ROL[k] || {}).rol || '?' });
const so = (k) => sunucu.ozet.get(k) || 0;
const SAYFA_ADAPTOR = ([kul]) => { window.__b2TestKul = kul;
  window.__b2TestAdaptor = () => ({ tur: 'kopru', uygula: (op) => window.__b2Kopru('uygula', JSON.stringify(op)), varMi: (id) => window.__b2Kopru('varMi', id), bosMu: () => window.__b2Kopru('bosMu'),
    yazimlariBekle: () => window.__b2Kopru('yazimlariBekle'), islemleriOku: (o) => window.__b2Kopru('islemleriOku', JSON.stringify(o || {})), ozetOku: (o) => window.__b2Kopru('ozetOku', JSON.stringify(o || {})), denetimOku: () => window.__b2Kopru('denetimOku'), yenidenOku: (op) => window.__b2Kopru('yenidenOku', JSON.stringify(op)),
    dinle(alanlar, cb, hataCb, bCb) { window.__b2Gelen = cb; window.__b2Baglanti = bCb; window.__b2Kopru('dinle', JSON.stringify(alanlar)); return () => { window.__b2Gelen = null; }; } }); };
const SAYFA_HATA = [], OPS = [];
async function cihaz(ad, kul, { db = null, lok, no }) {
  const c = await br.newContext({ serviceWorkers: 'block' }); const C = { ad, ctx: c, istemci: sunucu.istemci() };
  await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  await c.exposeBinding('__b2Kopru', async ({ page }, kom, arg) => { const ist = page.__istemci;
    if (kom === 'uygula') { const op = JSON.parse(arg); const r = await ist.uygula(op); OPS.push({ cihaz: ad, op, r }); return r; }
    if (kom === 'dinle') { ist.dinle(JSON.parse(arg), (p) => { page.evaluate((p) => window.__b2Gelen && window.__b2Gelen(p), p).catch(() => {}); }, () => {}, (b) => { page.evaluate((b) => window.__b2Baglanti && window.__b2Baglanti(b), b).catch(() => {}); }); return null; }
    if (kom === 'yenidenOku') return ist.yenidenOku(JSON.parse(arg));
    if (kom === 'varMi') return ist.varMi(arg); if (kom === 'bosMu') return ist.bosMu(); if (kom === 'yazimlariBekle') return ist.yazimlariBekle();
    if (kom === 'islemleriOku') return ist.islemleriOku(JSON.parse(arg || '{}')); if (kom === 'ozetOku') return ist.ozetOku(JSON.parse(arg || '{}')); if (kom === 'denetimOku') return ist.denetimOku(); });
  await c.addInitScript(SAYFA_ADAPTOR, [kul]);
  const h = await c.newPage(); await h.goto(U + '/hazirla');
  await h.evaluate(([KEY, v, n, lok]) => { localStorage.clear(); if (v) localStorage.setItem(KEY, v); localStorage.setItem('iq_cihaz_no', String(n)); localStorage.setItem('iq_bulutMimari', '2'); localStorage.setItem('iq_aktifLok', lok); }, [KEY, db, no, lok]); await h.close();
  const p = await c.newPage(); p.__istemci = C.istemci; C.p = p; p.on('pageerror', e => SAYFA_HATA.push(ad + ': ' + e.message)); p.on('dialog', d => d.accept().catch(() => {}));
  await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof bulut2Baslat === 'function', null, { timeout: 20000 });
  const r = ROL[kul]; await p.evaluate(async ([rol, lokler]) => { bulutKul = { rol, ad: 'K2 ' + rol, uid: 'x', ...(lokler ? { lokler } : {}) }; if (rol !== 'admin') { db.rol = rol; db.personelMod = true; } await bulut2Baslat(); }, [r.rol, r.lokler || null]);
  await p.waitForFunction(() => window.renkMotoru && window.renkMotoru.hazir, null, { timeout: 20000 }).catch(() => {});
  return C; }
const durum = (C) => C.p.evaluate(() => { const d = _b2.m.durum(); return { b: d.bekleyen, r: d.reddedilen, h: d.hatali, k: d.kuyruk.filter(x => x.hata).map(x => x.hata.slice(0, 160)) }; });
let H = [];
async function sakin(...cs) { cs = cs.length ? cs : H; for (let i = 0; i < 300; i++) { await bekle(60); let h = true; for (const C of cs) { if ((await durum(C)).b) h = false; } if (h) { await bekle(300); return true; } } return false; }
const onayla = async (C) => { await bekle(150); for (let i = 0; i < 4; i++) { if (await C.p.locator('#cov.show').count()) { await C.p.click('#cYes'); await bekle(200); continue; }
  if (await C.p.locator('#kk-txt').count() && await C.p.locator('#kk-txt').isVisible()) { await C.p.fill('#kk-txt', 'SİL'); await C.p.evaluate(() => kritikOnayla()); await bekle(250); continue; } break; } };
const toastYakala = (C) => C.p.evaluate(() => { window.__t = []; if (!window.__tSar) { window.__tSar = true; const ot = window.toast; window.toast = (m, ...a) => { window.__t.push(String(m)); return ot(m, ...a); }; } });
const toastlar = (C) => C.p.evaluate(() => (window.__t || []).join(' | '));
const SKY = (lok) => `u|${P}|${encodeURIComponent('r:' + RID)}|${encodeURIComponent(lok)}`;
const KK = (lok, b) => SKY(lok + '~K:' + b);
const stok = () => ({ tam: so(SKY('L-m1')) / 1000, ...Object.fromEntries(['S', 'M', 'L', 'XL'].map(b => [b, so(KK('L-m1', b)) / 1000])) });
const opSay = () => OPS.length;
/* satış: mağaza formuyla; o.kirik = { renk, beden: { M: 1 } } → "✂️ Tek parça" girişi */
const satis = (C, o) => C.p.evaluate(async (o) => { db.satisTaslak = null; formSatis(); musSec(o.mid); if (o.pb && o.pb !== sPB) setPB(o.pb);
  urunSec(o.uid); const u = urun(o.uid); const objs = renkObjs(u);
  objs.forEach((r, i) => { const el = $('rq-' + i); if (el) el.value = r.ad === o.renk ? String(o.tam || 0) : '0'; });
  if (o.kirik) { const bd = Object.keys(seriIcerik(u)); objs.forEach((r, i) => { if (r.ad !== o.renk) return; bd.forEach((b, bi) => { const el = $('rk-' + i + '-' + bi); if (el) el.value = String(o.kirik[b] || 0); }); }); }
  window.__t = []; const ot = window.toast; window.toast = (m) => { window.__t.push(String(m)); return ot(m); };
  sepEkle(); sOdemeler.splice(0, sOdemeler.length);
  for (const x of o.odemeler || []) { odemeEkle(); const i = sOdemeler.length - 1; odemeSet(i, 'tur', x.tur); odemeSet(i, 'pb', x.pb || o.pb || 'TL'); odemeSet(i, 'tutar', x.tutar); if (x.hesapId) odemeSet(i, 'hesapId', x.hesapId); }
  const once = new Set(db.satislar.map(s => s.id)); window.__son = () => (db.satislar.find(s => !once.has(s.id)) || {}).id || null; try { kaydetSatis(); } finally { window.toast = ot; } return { sepet: sepet.length, t: window.__t.join(' | ') }; }, o);
const son = (C) => C.p.evaluate(() => window.__son && window.__son());

// ================= cihazlar =================
const A = await cihaz('A', 'uid-A', { db: veri(), lok: 'L-m1', no: 11 }); await sakin(A);
const M = await cihaz('M', 'uid-M1', { lok: 'L-m1', no: 21 }); H = [A, M]; await sakin(); await bekle(400);
T('S0 kurulum: yönetici + Merkez mağaza; Gömlek Siyah Merkez 3 tam seri, tek parça yok', JSON.stringify(stok()) === JSON.stringify({ tam: 3, S: 0, M: 0, L: 0, XL: 0 }), stok());

// ---------- K1: mağaza ilk satışta tek parça (M) satar → 1 seri kendiliğinden bozulur; TEK işlem ----------
let n0 = opSay(), S1;
{ const r = await satis(M, { mid: C1, uid: P, renk: 'Siyah', kirik: { M: 1 }, odemeler: [] }); await onayla(M); S1 = await son(M); await sakin();
  const s = sk('satislar', S1); const st = stok();
  T('K1 mağaza İLK SATIŞTA 1 M parça sattı (sunucu kabul etti): satış 1 parça × 100 TL, kırık kalem; cari +100', !!s && s.kalemler.length === 1 && s.kalemler[0].kirik && +s.tutar === 100 && so(`c|${C1}|bakiye`) === 10000, { s: s && { tutar: s.tutar, k: s.kalemler }, t: r.t });
  T('K1 stok: 1 tam seri bozuldu (3 → 2), M satıldı; S, L, XL birer parça kaldı', JSON.stringify(st) === JSON.stringify({ tam: 2, S: 1, M: 0, L: 1, XL: 1 }), st);
  T('K10 bu satış TEK işlem oldu (belge + stok + cari aynı yazımda) ve kabul edildi', opSay() - n0 === 1 && OPS.slice(n0).every(o => o.r.sonuc === 'tamam'), OPS.slice(n0).map(o => [o.op.tur, o.op.anahtarlar.length, o.r.sonuc])); }

// ---------- K2: mağaza kesinleşmiş satışı depo toplamada "0 tam + 1 S" yapmak ister → TALEP; hiçbir şey değişmez ----------
let S2;
{ await satis(M, { mid: C1, uid: P, renk: 'Siyah', tam: 1, odemeler: [] }); await onayla(M); S2 = await son(M); await sakin(); }
const once2 = { st: stok(), cari: so(`c|${C1}|bakiye`), s: JSON.stringify(sk('satislar', S2)) };
n0 = opSay(); await toastYakala(M);
await M.p.evaluate((id) => { depoKirikGir(id, 9301, 'Siyah'); $('dk-tam').value = '0'; $('dk-b-' + _depoKirikCtx.bd.indexOf('S')).value = '1'; depoKirikOzet(); depoKirikKaydet(); try { closeM(); } catch (e) {} }, S2);
await onayla(M); await sakin(); await bekle(300);
{ const s = sk('satislar', S2), t = await toastlar(M), d = await durum(M);
  T('K2 mağazanın kırık düzeltmesi YEREL OLARAK UYGULANMADI, "düzeltme talebi" gönderildi (mesaj)', /Düzeltme talebi yöneticiye gönderildi/.test(t) && !/Kırık seri işlendi/.test(t), t);
  T('K2 sunucuda satış tutarı / kalemleri, stok ve cari AYNEN duruyor; kayıtta 1 bekleyen talep var', +s.tutar === 400 && !s.kalemler.some(k => k.kirik) && JSON.stringify(stok()) === JSON.stringify(once2.st) && so(`c|${C1}|bakiye`) === once2.cari
    && (s.duzeltmeTalep || []).filter(x => x.durum === 'bekliyor' && x.tip === 'kirik').length === 1, { tutar: s.tutar, talep: s.duzeltmeTalep, st: stok() });
  T('K2 talep TEK işlem: stok / para anahtarı yok, kabul edildi; cihazda reddedilen işlem yok', opSay() - n0 === 1 && OPS[n0].op.anahtarlar.length === 0 && OPS[n0].r.sonuc === 'tamam' && d.r === 0, OPS.slice(n0).map(o => [o.op.tur, o.op.anahtarlar.length, o.r.sonuc])); }

// ---------- K3: mağaza "Düzenle" ile satış adedini değiştirmek ister → talep ----------
n0 = opSay();
await M.p.evaluate((id) => { formSatis(0, id); sepet[0].renkler[0].mik = 2; sepet[0].mik = 2; cizSepet(); kaydetSatis(); }, S2); await onayla(M); await sakin(); await bekle(200);
{ const s = sk('satislar', S2);
  T('K3 mağazanın satış düzenlemesi (adet 1 → 2) uygulanmadı, talep oldu; tutar / stok / cari aynı', +s.tutar === 400 && s.kalemler[0].mik === 1 && JSON.stringify(stok()) === JSON.stringify(once2.st) && so(`c|${C1}|bakiye`) === once2.cari
    && (s.duzeltmeTalep || []).some(x => x.tip === 'duzenle' && x.durum === 'bekliyor') && opSay() - n0 === 1 && OPS[n0].op.anahtarlar.length === 0, { s: { tutar: s.tutar, mik: s.kalemler[0].mik }, ops: OPS.slice(n0).map(o => o.op.anahtarlar.length) }); }

// ---------- K4: yönetici kırık talebini ONAYLAR → TEK işlem: cari −75, 1 tam seri geri, S −1; talep "onaylandı" ----------
await bekle(400); n0 = opSay(); const tidK = (sk('satislar', S2).duzeltmeTalep || []).find(x => x.tip === 'kirik').id;
const panelVar = await A.p.evaluate(() => duzeltmeTalepleri().length);
await A.p.evaluate(([sid, tid]) => duzeltmeTalebiOnayla(sid, tid), [S2, tidK]); await onayla(A); await sakin(); await bekle(300);
{ const s = sk('satislar', S2), st = stok();
  T('K4 yönetici panelinde 2 bekleyen talep görünür (kırık + düzenleme)', panelVar === 2, panelVar);
  T('K4 yönetici onayı: satış 1 S parça (100 TL), cari 400 → 100, Merkez tam seri +1, S −1; talep "onaylandı"', +s.tutar === 100 && s.kalemler.some(k => k.kirik) && so(`c|${C1}|bakiye`) === once2.cari - 30000
    && st.tam === once2.st.tam + 1 && st.S === once2.st.S - 1 && (s.duzeltmeTalep.find(x => x.id === tidK) || {}).durum === 'onaylandi', { tutar: s.tutar, st, cari: so(`c|${C1}|bakiye`) });
  T('K4/K10 onay TEK işlem (satisDuzelt) ve kabul edildi — belge, stok ve cari aynı yazımda', opSay() - n0 === 1 && OPS[n0].op.tur === 'satisDuzelt' && OPS[n0].r.sonuc === 'tamam', OPS.slice(n0).map(o => [o.op.tur, o.op.anahtarlar.length, o.r.sonuc])); }

// ---------- K5: yönetici düzenleme talebini REDDEDER → yalnız talep kapanır ----------
{ const tid = (sk('satislar', S2).duzeltmeTalep || []).find(x => x.tip === 'duzenle').id; const o5 = { st: stok(), cari: so(`c|${C1}|bakiye`), t: sk('satislar', S2).tutar };
  await A.p.evaluate(([sid, tid]) => duzeltmeTalebiReddet(sid, tid), [S2, tid]); await onayla(A); await sakin();
  const s = sk('satislar', S2); T('K5 ret: talep "reddedildi"; satış, stok, cari değişmedi', (s.duzeltmeTalep.find(x => x.id === tid) || {}).durum === 'reddedildi' && +s.tutar === +o5.t && JSON.stringify(stok()) === JSON.stringify(o5.st) && so(`c|${C1}|bakiye`) === o5.cari, s.duzeltmeTalep); }

// ---------- K6: ESKİ / kurcalanmış istemci doğrudan yazar (v193'teki gibi yalnız belgeyi değiştiren işlem; kaydın önceki halini bilerek) → sunucu REDDEDER; yeniden gönderim de.
// (Kaydı YENİ sanan işlem — o yok — firestore.v2.rules'ta da reddedilir: 40e K2; güvenilir sunucuda kimlik çakışması denetimi yakalar.) ----------
{ const eski = sk('satislar', S2); const bozuk = { ...eski, tutar: 999, kalemler: eski.kalemler.map(k => ({ ...k, mik: 9 })) };
  const op = { id: 'i-c21-eskiistemci-k2test-0001', grup: 'g-k2', parca: 1, parcaSayisi: 1, surum: 1, model: 2, uyg: 193, kul: 'uid-M1', cihaz: 'c21', tarih: Date.now(), aciklama: 'eski istemci', lokId: 'L-m1', etki: {}, anahtarlar: [],
    kayitlar: [{ L: 'satislar', id: String(S2), j: kararliJSON(kayitTemizle('satislar', bozuk)), o: 'h-onceki-surum' }], skalerler: [], tur: 'genel', kesik: 0, cariAnahtar: null, kasaAnahtar: null };
  const r1 = await sunucu.istemci().uygula(JSON.parse(JSON.stringify(op))); const r2 = await sunucu.istemci().uygula(JSON.parse(JSON.stringify(op)));
  const s = sk('satislar', S2);
  T('K6 mağaza kimliğiyle yalnız satış belgesini değiştiren işlem (tutar 999) sunucuda REDDEDİLDİ; aynı işlemin yeniden gönderimi de RED; belge değişmedi', r1.sonuc === 'red' && r2.sonuc === 'red' && +s.tutar === +eski.tutar && /yalnız yönetici/.test(r1.mesaj || JSON.stringify(r1)), { r1, r2, tutar: s.tutar }); }

// ---------- K7: iki mağaza cihazı (ikisi çevrimdışı) Merkez'deki SON L parçasını aynı anda satar ----------
const M2 = await cihaz('M2', 'uid-M1b', { lok: 'L-m1', no: 22 }); H = [A, M, M2]; await sakin(); await bekle(400);
{ /* L parçası 1; tam seri bozulmasın diye tam seriler önce Bölge'ye gönderilir (yönetici) */ const tam = stok().tam;
  await A.p.evaluate(([P, n]) => { trKalem = []; transferForm(); trSatirEkle(P, urun(P).ad, 'Siyah', n); $('tr-from').value = 'L-m1'; $('tr-to').value = 'L-m2'; transferKaydet(); try { closeM(); } catch (e) {} }, [P, tam]); await sakin(); await bekle(400); }
const o7 = { st: stok(), say: skHepsi('satislar').length, cari: so(`c|${C1}|bakiye`) };
T('K7 hazırlık: Merkez\'de tam seri yok, tek L parçası 1', o7.st.tam === 0 && o7.st.L === 1, o7.st);
n0 = opSay();
for (const C of [M, M2]) await C.istemci.agKes();
for (const C of [M, M2]) await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(false));
for (const C of [M, M2]) { await satis(C, { mid: C1, uid: P, renk: 'Siyah', kirik: { L: 1 }, odemeler: [] }); await onayla(C); }
for (const C of [M, M2]) { C.istemci.agAc(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(true)); }
await sakin(); await bekle(800); await sakin();
{ const st = stok(), yeni = skHepsi('satislar').length - o7.say, ops = OPS.slice(n0).filter(o => o.op.tur === 'satis'), kabul = ops.filter(o => o.r.sonuc === 'tamam').length, red = ops.filter(o => o.r.sonuc === 'red').length;
  T('K7 son L parçası BİR kez satıldı: stok 0 (eksi yok), cari yalnız 100 TL arttı', st.L === 0 && so(`c|${C1}|bakiye`) === o7.cari + 10000, { st, cari: so(`c|${C1}|bakiye`) - o7.cari });
  T('K7 bir satış kabul, öteki BÜTÜNÜYLE reddedildi; sunucuda YETİM satış belgesi yok (yalnız 1 yeni satış)', kabul === 1 && red === 1 && yeni === 1, { kabul, red, yeni, ops: ops.map(o => [o.cihaz, o.r.sonuc, (o.r.mesaj || '').slice(0, 80)]) });
  const yerel = await Promise.all([M, M2].map(C => C.p.evaluate(() => Math.round((cari(9101).bakiye || 0) * 100))));
  T('K7 reddedilen cihazda işlem geri alındı: iki cihazın yerel cari bakiyesi sunucuyla aynı', yerel.every(v => v === so(`c|${C1}|bakiye`)), { yerel, sunucu: so(`c|${C1}|bakiye`) }); }

// ---------- K8: çevrimdışı tek parça satışı → bağlanınca BİR kez işlenir ----------
{ /* Merkez'e 2 tam seri sayım girişi (yönetici) */
  await A.p.evaluate(() => { setAktifLok('L-m1'); const u = urun(9301), r = u.renkler[0]; r.stok = (+r.stok || 0) + 2; syncStok(u); b2Etiket({ tur: 'stok', aciklama: 'sayım girişi' }); save(); }); await sakin(); await bekle(400); }
const o8 = { st: stok(), say: skHepsi('satislar').length, cari: so(`c|${C1}|bakiye`) }; n0 = opSay();
await M.istemci.agKes(); await M.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(false));
await satis(M, { mid: C1, uid: P, renk: 'Siyah', kirik: { XL: 1 }, odemeler: [] }); await onayla(M); await bekle(400);
const bek8 = (await durum(M)).b; const ayni8 = so(`c|${C1}|bakiye`) === o8.cari;
M.istemci.agAc(); await M.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(true)); await sakin(); await bekle(500);
await M.p.evaluate(() => { try { window.dispatchEvent(new Event('online')); } catch (e) {} }); await sakin(); await bekle(400);
{ const st = stok();
  T('K8 çevrimdışıyken satış cihazda bekledi, sunucu değişmedi; bağlanınca BİR kez işlendi (1 satış, cari +100, ikinci "online" etkisiz)', bek8 >= 1 && ayni8 && skHepsi('satislar').length - o8.say === 1 && so(`c|${C1}|bakiye`) === o8.cari + 10000 && OPS.slice(n0).filter(o => o.r.sonuc === 'tamam').length === 1,
    { bek8, st, o8: o8.st, cari: so(`c|${C1}|bakiye`) - o8.cari }); }

// ---------- K9: USD tek parça satışı (kur 40): 2 parça × 100 TL = 200 TL = 5 USD ----------
{ const o9 = so(`c|${C2}|bakiyeUSD`);
  const r9 = await satis(M, { mid: C2, pb: 'USD', uid: P, renk: 'Siyah', kirik: { S: 1, M: 1 }, odemeler: [] }); await onayla(M); const id = await son(M); await sakin();
  const s = sk('satislar', id);
  T('K9 USD satış: 2 tek parça = 5 USD; cari USD +5; TL bakiyesi değişmez; kırık kalem', !!s && s.pb === 'USD' && Math.abs(+s.tutar - 5) < 0.001 && so(`c|${C2}|bakiyeUSD`) - o9 === 500 && !so(`c|${C2}|bakiye`) && s.kalemler.some(k => k.kirik), { s: s && { pb: s.pb, tutar: s.tutar }, r9, st: stok() }); }

// ---------- K11: İKİ yönetici (ikisi çevrimdışı) AYNI talebi onaylar → düzeltme BİR kez uygulanır ----------
const A2 = await cihaz('A2', 'uid-A2', { lok: 'L-m1', no: 12 }); H = [A, A2, M, M2]; await sakin(); await bekle(400);
await A.p.evaluate(() => { setAktifLok('L-m1'); const u = urun(9301), r = u.renkler[0]; r.stok = (+r.stok || 0) + 3; syncStok(u); b2Etiket({ tur: 'stok', aciklama: 'sayım girişi' }); save(); }); await sakin(); await bekle(400);
let S3; { await satis(M, { mid: C1, uid: P, renk: 'Siyah', tam: 1, odemeler: [] }); await onayla(M); S3 = await son(M); await sakin(); }
await M.p.evaluate((id) => { depoKirikGir(id, 9301, 'Siyah'); $('dk-tam').value = '0'; $('dk-b-' + _depoKirikCtx.bd.indexOf('S')).value = '1'; depoKirikOzet(); depoKirikKaydet(); try { closeM(); } catch (e) {} }, S3);
await onayla(M); await sakin(); await bekle(600);
{ const tid = ((sk('satislar', S3) || {}).duzeltmeTalep || []).find(x => x.tip === 'kirik' && x.durum === 'bekliyor')?.id;
  T('K11 hazırlık: mağaza talebi oluştu, iki yönetici cihazında da görünüyor', !!tid && (await Promise.all([A, A2].map(C => C.p.evaluate(() => duzeltmeTalepleri().length)))).every(n => n >= 1), tid);
  const o11 = { st: stok(), cari: so(`c|${C1}|bakiye`) }; n0 = opSay();
  for (const C of [A, A2]) { await C.istemci.agKes(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(false)); }
  for (const C of [A, A2]) { await C.p.evaluate(([sid, t]) => duzeltmeTalebiOnayla(sid, t), [S3, tid]); await onayla(C); }
  for (const C of [A, A2]) { C.istemci.agAc(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(true)); }
  await sakin(); await bekle(800); await sakin();
  const s = sk('satislar', S3), st = stok(), ops = OPS.slice(n0).filter(o => o.op.tur === 'satisDuzelt');
  /* onay: 1 tam seri geri gelir; S tek parçası yoksa 1 seri bozulur (tam −1, her beden +1) ve S −1. Çift uygulamada tam / beden sayıları farklı çıkar */
  const b11 = o11.st.S > 0 ? { tam: o11.st.tam + 1, S: o11.st.S - 1, M: o11.st.M, L: o11.st.L, XL: o11.st.XL } : { tam: o11.st.tam, S: o11.st.S, M: o11.st.M + 1, L: o11.st.L + 1, XL: o11.st.XL + 1 };
  T('K11 çift onay: satış 1 S parça (100 TL), cari YALNIZ BİR KEZ −300, stok değişimi tek onayınki kadar', +s.tutar === 100 && so(`c|${C1}|bakiye`) === o11.cari - 30000 && JSON.stringify(st) === JSON.stringify(b11)
    && s.kalemler.filter(k => k.kirik).length === 1 && (s.duzeltmeTalep.find(x => x.id === tid) || {}).durum === 'onaylandi', { tutar: s.tutar, st, o11: o11.st, cari: so(`c|${C1}|bakiye`) - o11.cari });
  T('K11 iki cihazın onay işlemi AYNI kimlikte: biri kabul, öteki "zaten" (ikinci kez uygulanmadı)', ops.length === 2 && ops[0].op.id === ops[1].op.id && ops.filter(o => o.r.sonuc === 'tamam').length === 1, ops.map(o => [o.cihaz, o.op.id, o.r.sonuc]));
  const yerel = await Promise.all([A, A2, M].map(C => C.p.evaluate(() => Math.round((cari(9101).bakiye || 0) * 100))));
  T('K11 üç cihazın yerel cari bakiyesi sunucuyla aynı', yerel.every(v => v === so(`c|${C1}|bakiye`)), { yerel, sunucu: so(`c|${C1}|bakiye`) }); }

// ---------- K12: aynı sepette tek parça + bütün tam seriler → bozulacak seri kalmaz → satış KAYDEDİLMEZ (stok eksiye düşmez) ----------
{ const st = stok(), b = ['S', 'M', 'L', 'XL'].find(x => st[x] === 0); const o12 = { say: skHepsi('satislar').length, cari: so(`c|${C1}|bakiye`) }; n0 = opSay();
  const r = await satis(M, { mid: C1, uid: P, renk: 'Siyah', tam: st.tam, kirik: { [b]: 1 }, odemeler: [] }); await onayla(M); await sakin(); await bekle(300);
  T('K12 hazırlık: Merkez\'de tam seri var ve tek parça stoğu 0 olan beden var', st.tam > 0 && !!b, st);
  T('K12 ' + st.tam + ' tam seri + 1 ' + b + ' tek parça: "stok yetmiyor" uyarısı, satış / işlem YOK, stok ve cari aynı', /tek parça stoğu yetmiyor/.test(r.t) && skHepsi('satislar').length === o12.say && opSay() === n0
    && JSON.stringify(stok()) === JSON.stringify(st) && so(`c|${C1}|bakiye`) === o12.cari, { t: r.t, ops: opSay() - n0, st: stok() }); }

// ---------- K13: ilk satışta satılan tek parça satırı, sonraki depo kırık düzeltmesine KARIŞMAZ ----------
let S13; { const st0 = stok(); const kb = ['S', 'M', 'L', 'XL'].find(x => st0[x] > 0); const c0 = so(`c|${C1}|bakiye`);
  await satis(A, { mid: C1, uid: P, renk: 'Siyah', tam: 1, kirik: { [kb]: 1 }, odemeler: [] }); await onayla(A); const id = await son(A); S13 = id; await sakin();
  const ilkOnce = JSON.stringify((sk('satislar', id).kalemler || []).find(k => k.ilk));
  const db = st0.S > 0 ? 'M' : 'S';
  await A.p.evaluate(([id, b]) => { depoKirikGir(id, 9301, 'Siyah'); $('dk-tam').value = '0'; $('dk-b-' + _depoKirikCtx.bd.indexOf(b)).value = '1'; depoKirikOzet(); depoKirikKaydet(); try { closeM(); } catch (e) {} }, [id, db]);
  await onayla(A); await sakin(); await bekle(300);
  const s = sk('satislar', id), ilk = s.kalemler.filter(k => k.ilk), dk = s.kalemler.filter(k => k.kirik && !k.ilk), ki = s.kalemler.findIndex(k => k.ilk);
  T('K13 ilk satış satırı (' + kb + ') AYNEN kaldı ve "toplandı" işaretlenmedi; depo düzeltmesi ayrı satır (' + db + '); tutar 2 parça = 200; cari toplam +200', !!ilkOnce && ilk.length === 1 && JSON.stringify(ilk[0]) === ilkOnce && dk.length === 1
    && (dk[0].renkler[0].beden || {})[db] === 1 && !(s.depoCheck || {})[ki + '_0'] && +s.tutar === 200 && so(`c|${C1}|bakiye`) === c0 + 20000 && !s.kalemler.some(k => !k.kirik && k.mik > 0), { kal: s.kalemler, depoCheck: s.depoCheck, tutar: s.tutar, cari: so(`c|${C1}|bakiye`) - c0 }); }

// ---------- K14 / K15: mağaza fiyat düzeltmesi TALEP eder; sonra yalnız sevkiyat notunu değiştirir (para / stok yok → doğrudan kaydedilir);
// yönetici eski talebi onaylamak isterse satış talepten sonra değiştiği için ESKİ VERİ YAZILMAZ ----------
let S14; { await satis(M, { mid: C1, uid: P, renk: 'Siyah', tam: 1, odemeler: [] }); await onayla(M); S14 = await son(M); await sakin(); }
{ n0 = opSay(); await M.p.evaluate((id) => { formSatis(0, id); sepet[0].fiyat = 80; cizSepet(); kaydetSatis(); }, S14); await onayla(M); await sakin(); await bekle(300);
  const s = sk('satislar', S14);
  T('K14 hazırlık: mağazanın fiyat düzeltmesi talep oldu; satış 400 TL kaldı', +s.tutar === 400 && (s.duzeltmeTalep || []).some(x => x.tip === 'duzenle' && x.durum === 'bekliyor'), { tutar: s.tutar, t: s.duzeltmeTalep }); }
{ const o15 = { st: stok(), cari: so(`c|${C1}|bakiye`), s: sk('satislar', S14) }; n0 = opSay(); await toastYakala(M);
  await M.p.evaluate((id) => { formSatis(0, id); $('s-sevk').value = 'Kargo K15'; kaydetSatis(); }, S14); await onayla(M); await sakin(); await bekle(300);
  const s = sk('satislar', S14), t = await toastlar(M), ops = OPS.slice(n0);
  T('K15 mağazanın para / stok etkisi olmayan düzenlemesi (sevkiyat notu) kaydedildi: talep YOK, tutar / ödenen / stok / cari aynı; tek işlem, para / stok anahtarı yok, kabul',
    s.sevkiyat === 'Kargo K15' && +s.tutar === +o15.s.tutar && +s.odenen === +o15.s.odenen && (s.duzeltmeTalep || []).length === (o15.s.duzeltmeTalep || []).length && JSON.stringify(stok()) === JSON.stringify(o15.st)
    && so(`c|${C1}|bakiye`) === o15.cari && ops.length === 1 && ops[0].op.anahtarlar.length === 0 && ops[0].r.sonuc === 'tamam' && !/yalnız yönetici/.test(t), { sevk: s.sevkiyat, t, ops: ops.map(o => [o.op.tur, o.op.anahtarlar.length, o.r.sonuc]) }); }
{ await bekle(300); const tid = (sk('satislar', S14).duzeltmeTalep || []).find(x => x.tip === 'duzenle' && x.durum === 'bekliyor').id; const o14 = { st: stok(), cari: so(`c|${C1}|bakiye`) }; n0 = opSay(); await toastYakala(A);
  await A.p.evaluate(([sid, t]) => duzeltmeTalebiOnayla(sid, t), [S14, tid]); await onayla(A); await sakin(); await bekle(300);
  const s = sk('satislar', S14), t = await toastlar(A);
  T('K14 talepten sonra değişmiş satışta eski talep UYGULANMADI ("talepten sonra değişmiş"); tutar 400, sevkiyat korunur, stok / cari aynı, talep bekliyor, işlem yok',
    /talepten sonra değişmiş/.test(t) && +s.tutar === 400 && s.sevkiyat === 'Kargo K15' && JSON.stringify(stok()) === JSON.stringify(o14.st) && so(`c|${C1}|bakiye`) === o14.cari
    && (s.duzeltmeTalep.find(x => x.id === tid) || {}).durum === 'bekliyor' && opSay() === n0, { t, tutar: s.tutar, ops: opSay() - n0 }); }

// ---------- K16: yönetici ilk satış tek parçalı satışı düzenler (yalnız sevkiyat) → 'ilk' işareti KORUNUR ----------
{ await A.p.evaluate((id) => { formSatis(0, id); $('s-sevk').value = 'K16 not'; kaydetSatis(); }, S13); await onayla(A); await sakin(); await bekle(300);
  const s = sk('satislar', S13);
  T('K16 yönetici düzenlemesinden sonra ilk satış tek parça satırı hâlâ "ilk" işaretli; tutar 200 aynı', s.sevkiyat === 'K16 not' && s.kalemler.filter(k => k.ilk).length === 1 && +s.tutar === 200, s.kalemler); }

// ---------- K17: eski talep reddedilir; mağaza AYNI düzeltmeyi yeniden ister; yönetici (başka cihaz, senkronlanmış kayıt) onaylar → uygulanır ----------
{ const t0 = (sk('satislar', S14).duzeltmeTalep || []).find(x => x.tip === 'duzenle' && x.durum === 'bekliyor').id;
  await A.p.evaluate(([sid, t]) => duzeltmeTalebiReddet(sid, t), [S14, t0]); await onayla(A); await sakin(); await bekle(300);
  await M.p.evaluate((id) => { formSatis(0, id); sepet[0].fiyat = 80; cizSepet(); kaydetSatis(); }, S14); await onayla(M); await sakin(); await bekle(400);
  const tid = (sk('satislar', S14).duzeltmeTalep || []).find(x => x.tip === 'duzenle' && x.durum === 'bekliyor')?.id; const o17 = { st: stok(), cari: so(`c|${C1}|bakiye`) }; n0 = opSay();
  await A.p.evaluate(([sid, t]) => duzeltmeTalebiOnayla(sid, t), [S14, tid]); await onayla(A); await sakin(); await bekle(300);
  const s = sk('satislar', S14);
  T('K17 yeni talep başka cihazda onaylandı: seri fiyatı 400 → 80: tutar 400 → 80, cari −320, stok aynı, sevkiyat korunur, talep "onaylandı", TEK işlem (satisDuzelt)', !!tid && +s.tutar === 80 && so(`c|${C1}|bakiye`) === o17.cari - 32000
    && JSON.stringify(stok()) === JSON.stringify(o17.st) && s.sevkiyat === 'Kargo K15' && (s.duzeltmeTalep.find(x => x.id === tid) || {}).durum === 'onaylandi'
    && opSay() - n0 === 1 && OPS[n0].op.tur === 'satisDuzelt' && OPS[n0].r.sonuc === 'tamam', { tid, tutar: s.tutar, cari: so(`c|${C1}|bakiye`) - o17.cari, ops: OPS.slice(n0).map(o => [o.op.tur, o.r.sonuc]) }); }

// ---------- K18: lokasyonu yazılmamış ESKİ satış — mağaza yalnız sevkiyat notunu değiştirir → talep açılmaz, kaydedilir ----------
{ await A.p.evaluate((id) => { const s = db.satislar.find(x => x.id === id); delete s.lokId; b2Etiket({ tur: 'genel', aciklama: 'eski kayıt benzetimi' }); save(); }, S14); await sakin(); await bekle(400);
  const o18 = sk('satislar', S14); n0 = opSay();
  await M.p.evaluate((id) => { formSatis(0, id); $('s-sevk').value = 'K18 not'; kaydetSatis(); }, S14); await onayla(M); await sakin(); await bekle(300);
  const s = sk('satislar', S14);
  T('K18 lokasyonsuz eski satışta bilgi düzenlemesi talepsiz kaydedildi; lokasyon / tutar / talep sayısı aynı', o18.lokId === undefined && s.sevkiyat === 'K18 not' && s.lokId === undefined && +s.tutar === +o18.tutar
    && (s.duzeltmeTalep || []).length === (o18.duzeltmeTalep || []).length && opSay() - n0 === 1 && OPS[n0].r.sonuc === 'tamam', { sevk: s.sevkiyat, lok: s.lokId, ops: OPS.slice(n0).map(o => [o.op.tur, o.r.sonuc]) }); }

// ---------- K19: talep ile onay arasında satış fotoğrafı cihazdan buluta taşınır (adres değişir) → talep yine onaylanabilir ----------
{ await A.p.evaluate((id) => { const s = db.satislar.find(x => x.id === id); s.foto = 'data:image/png;base64,iVBORw0KGgo='; b2Etiket({ tur: 'genel', aciklama: 'foto' }); save(); }, S14); await sakin(); await bekle(400);
  await M.p.evaluate((id) => { formSatis(0, id); sepet[0].fiyat = 70; cizSepet(); kaydetSatis(); }, S14); await onayla(M); await sakin(); await bekle(400);
  const tid = (sk('satislar', S14).duzeltmeTalep || []).find(x => x.tip === 'duzenle' && x.durum === 'bekliyor')?.id;
  await A.p.evaluate((id) => { const s = db.satislar.find(x => x.id === id); s.foto = 'https://ornek.invalid/foto-k19.jpg'; b2Etiket({ tur: 'genel', aciklama: 'foto taşındı' }); save(); }, S14); await sakin(); await bekle(400);
  const o19 = so(`c|${C1}|bakiye`); n0 = opSay();
  await A.p.evaluate(([sid, t]) => duzeltmeTalebiOnayla(sid, t), [S14, tid]); await onayla(A); await sakin(); await bekle(300);
  const s = sk('satislar', S14);
  T('K19 fotoğraf adresi değişse de talep onaylandı: tutar 80 → 70, cari −10, talep "onaylandı"', !!tid && +s.tutar === 70 && so(`c|${C1}|bakiye`) === o19 - 1000 && (s.duzeltmeTalep.find(x => x.id === tid) || {}).durum === 'onaylandi', { tid, tutar: s.tutar, cari: so(`c|${C1}|bakiye`) - o19 }); }

T('Z sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 5));
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
