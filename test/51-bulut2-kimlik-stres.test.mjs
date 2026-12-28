// Test 51 — BULUT 2 · v187 SATIŞ DIŞI KAYIT KİMLİKLERİ: sipariş, kasa/cari hareketi, transfer, beden transferi, cari, çek kimlikleri çok cihazlı ve
// çevrimdışı çalışmada çakışmaz; çakışırsa (zorla) sunucu K13 ile reddeder, öteki kaydın üzerine yazılmaz, reddedilen işlem kaybolmaz.
// GERÇEK index.html, Node içi SUNUCU DENETİMLİ bellek sunucusu (gerçek Firebase / emülatör DEĞİL). Bütün cihazlar AYNI cihaz numarası (7).
//  I1 4 cihaz (ikisi çevrimdışı) × 15 tur: her turda ön sipariş + tahsilat hareketi + transfer + beden transferi + cari + çek → hepsi farklı, sunucuda tam bir kez
//  I2 zorla aynı kimlikli iki sipariş / iki hareket (iki cihaz çevrimdışı) → ilk bağlanan kabul, öteki K13 RED, üzerine yazma yok, reddedilen işlem
//     kuyrukta kalır ve içeriği cihazda saklanır; sahte "yeni kayıt" işlemi doğrudan sunucuya → RED
//  I3 eski kayıt bağlantıları: küçük kimlikli eski satışa yeni iade, eski siparişe teslim, eski transferin teslimi → bağlar çalışır
//  I4 Bulut 2 kapalıyken eski numaralama (sıra / sıra×100+cihaz) aynen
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

// ================= ortak kurulum (K2, K3, P, R, B) =================
const RID = 'r_a5050505-5050-4505-8505-505050505050', RID2 = 'r_b5050505-5050-4505-8505-505050505050';
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  d.lokasyonlar = [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }, { id: 'L-2', ad: 'İkinci Mağaza', tip: 'magaza' }, { id: 'L-dep', ad: 'Depo', tip: 'depo' }];
  d.urunler = [{ id: 9201, ad: 'Stres Polo', kod: 'STR1', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 200, loklar: { 'L-ana': 200, 'L-2': 0, 'L-dep': 300 },
    renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '8690000000501', rid: RID, stok: 200, loklar: { 'L-ana': 200, 'L-2': 0, 'L-dep': 300 } }], _m: 1790000000000 },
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
const B = await cihaz('B'), C = await cihaz('C'), D = await cihaz('D'); const H = [A, B, C, D]; await sakin(...H); await bekle(400);
const durumR = async () => (await Promise.all(H.map(durum))).reduce((a, d) => a + d.r + d.h, 0);

// ---------- I1 çok cihazlı / çevrimdışı karışık kayıt üretimi ----------
const tur = (X, n) => X.p.evaluate((n) => { const rid = db.urunler[0].renkler[0].rid, rid2 = db.urunler[1].renkler[0].rid; const idler = { ms: [], hr: [], tr: [], kt: [], c: [], cek: [] };
  for (let i = 0; i < n; i++) {
    const o = _spYeni({ tur: 'on', mid: 9002, mus: 'Stres Müşteri B', lokId: 'L-ana', pb: 'TL', satisKur: 1, iskonto: 0, vadeFarki: 0, kdv: 0, kaynak: 'siparis', satirlar: [{ uid: 9201, urun: 'Stres Polo', birim: 'adet', fiyat: 100, renk: 'Siyah', rid, istenen: 1 }] });
    b2Etiket({ tur: 'siparis', aciklama: 'Ön sipariş #' + o.id }); save(); idler.ms.push(o.id);
    const h = db.hesaplar[0], m = cari(9001); h.bakiye = (+h.bakiye || 0) + 10; m.bakiye = (+m.bakiye || 0) - 10; const hr = { id: nid('hr'), cariId: 9001, tip: 'tahsilat', tutar: 10, tur: 'Nakit', aciklama: 'stres tahsilat', tarih: Date.now(), hesapId: h.id, yon: 'in' };
    db.hareketler.push(hr); b2Etiket({ tur: 'tahsilat', aciklama: 'Tahsilat', cariAnahtar: 'c|9001|bakiye', kasaAnahtar: 'h|' + h.id + '|bakiye', kesik: 0 }); save(); idler.hr.push(hr.id);
    transferForm(); trSatirEkle(9201, 'Stres Polo', 'Siyah', 1); $('tr-from').value = 'L-dep'; $('tr-to').value = 'L-ana'; transferKaydet(); idler.tr.push(db.transferler.slice(-1)[0].id);
    const kt = kirikTransferKaydet(9301, 0, 'L-ana', 'L-2', { S: 1 }); if (kt) idler.kt.push(kt.id);
    const c = { id: nid('c'), tip: 'musteri', ad: 'Stres Yeni ' + Math.random().toString(36).slice(2, 7), bakiye: 0 }; db.cariler.push(c); save(); idler.c.push(c.id);
    const ck = { id: nid('cek'), tip: 'alinan', cariId: 9001, cari: 'Stres Müşteri A', tutar: 1, vade: Date.now() + 864e5, banka: 'Test', durum: 'portfoyde', tarih: Date.now() }; db.cekler.push(ck); save(); idler.cek.push(ck.id); }
  try { closeM(); } catch (e) { /* kapalı */ } return idler; }, n);
await A.p.evaluate(() => { const r = urun(9301).renkler[0]; r.kirik = { S: 60 }; b2Etiket({ tur: 'stok', aciklama: 'kırık sayım' }); save(); }); await sakin(...H);
const c0 = so('c|9001|bakiye'), h0 = so('h|9101|bakiye'), n0 = Object.fromEntries(['musSiparis', 'hareketler', 'transferler', 'kirikTransfer', 'cariler', 'cekler'].map(L => [L, skHepsi(L).length]));
await agKes(C); await agKes(D);
const sonuc = await Promise.all(H.map(X => tur(X, 15)));
await agAc(C); await agAc(D); await sakin(...H); await bekle(400); await sakin(...H);
const tum = {}; for (const r of sonuc) for (const [k, v] of Object.entries(r)) (tum[k] = tum[k] || []).push(...v);
const farkli = Object.fromEntries(Object.entries(tum).map(([k, v]) => [k, new Set(v.map(String)).size + '/' + v.length]));
const LMAP = { ms: 'musSiparis', hr: 'hareketler', tr: 'transferler', kt: 'kirikTransfer', c: 'cariler', cek: 'cekler' };
const sunucuda = Object.fromEntries(Object.entries(LMAP).map(([k, L]) => [k, skHepsi(L).length - n0[L]]));
const hepsiVar = Object.entries(LMAP).every(([k, L]) => tum[k].every(id => sk(L, id)));
console.log('BİLGİ I1 farklı/toplam ' + JSON.stringify(farkli) + ' · sunucuda yeni ' + JSON.stringify(sunucuda));
T('I1 4 cihaz (AYNI cihaz no, ikisi çevrimdışı) × 15 tur: sipariş, hareket, transfer, beden transferi, cari, çek kimliklerinin HEPSİ farklı (her tür 60/60)',
  Object.values(farkli).every(v => v === '60/60'), farkli);
T('I1 sunucuda her türden TAM 60 yeni kayıt, her kimlik bir kez; tahsilat toplamı tam (cari −600, kasa +600); red / hata yok',
  Object.values(sunucuda).every(v => v === 60) && hepsiVar && so('c|9001|bakiye') - c0 === -60000 && so('h|9101|bakiye') - h0 === 60000 && await durumR() === 0, { sunucuda, c: so('c|9001|bakiye') - c0, h: so('h|9101|bakiye') - h0, r: await durumR() });
const sayOku = () => Promise.all(H.map(X => X.p.evaluate(() => [db.musSiparis.length, db.hareketler.length, db.transferler.length, db.kirikTransfer.length, db.cariler.length, db.cekler.length].join())));
let say = await sayOku(), t0 = Date.now(); while (new Set(say).size > 1 && Date.now() - t0 < 30000) { await bekle(500); say = await sayOku(); }
console.log(`BİLGİ I1 dört cihazın eşitlenmesi ${Date.now() - t0} ms ek bekleme`);
T('I1 dört cihaz da aynı kayıt sayılarını görüyor (çoğalma / kayıp yok)', new Set(say).size === 1, say);
const ornek = tum.ms.concat(tum.hr).slice(0, 3);
T('I1 yeni kimlikler güvenli tamsayı ve eski kimliklerden büyük (≥ 2^33); transfer kimliği "T" önekli', ornek.every(v => Number.isSafeInteger(v) && v >= 2 ** 33) && tum.tr.every(t => /^T[0-9a-z]+$/.test(t)), { ornek, tr: tum.tr.slice(0, 2) });

// ---------- I2 zorla çakıştırılmış kimlik (K13) ----------
{ const ayni = await A.p.evaluate(() => teknikId());
  const zorla = (X, mid) => X.p.evaluate(([id, mid]) => { const asil = window.nid; window.nid = (k, g) => k === 'ms' ? id : asil(k, g);
    try { const o = _spYeni({ tur: 'on', mid, mus: cari(mid).ad, lokId: 'L-ana', pb: 'TL', satisKur: 1, iskonto: 0, vadeFarki: 0, kdv: 0, kaynak: 'siparis', satirlar: [{ uid: 9201, urun: 'Stres Polo', birim: 'adet', fiyat: 100, renk: 'Siyah', rid: db.urunler[0].renkler[0].rid, istenen: mid === 9001 ? 2 : 7 }] });
      b2Etiket({ tur: 'siparis', aciklama: 'Ön sipariş (zorla aynı kimlik) #' + o.id }); save(); return o.id; } finally { window.nid = asil; } }, [ayni, mid]);
  await agKes(A); await agKes(B); await zorla(A, 9001); await zorla(B, 9002);
  await agAc(A); await sakin(A); await agAc(B); await sakin(...H); await bekle(400);
  const sv = sk('musSiparis', ayni), dB = await durum(B), sakli = await B.p.evaluate(() => JSON.parse(localStorage.getItem('iq_b2_cakisan') || '[]')), tB = await B.p.evaluate(() => $('toast').textContent);
  const yerelB = await B.p.evaluate((id) => db.musSiparis.filter(o => o.id === id).map(o => o.mid), ayni);
  T('I2 iki cihaz AYNI kimlikle iki farklı sipariş (zorla): önce bağlanan A\'nınki sunucuda AYNEN (müşteri A, 2 adet); B\'nin işlemi K13 ile REDDEDİLDİ — üzerine yazılmadı',
    sv && sv.mid === 9001 && sv.satirlar[0].istenen === 2 && dB.r === 1, { sv: sv && [sv.mid, sv.satirlar[0].istenen], dB });
  T('I2 reddedilen işlem KAYBOLMADI: B\'nin kuyruğunda "reddedildi" olarak duruyor, sipariş içeriği cihazda saklandı (iq_b2_cakisan), kullanıcı uyarıldı; B\'nin yerelinde o kimlikte tek kayıt (A\'nınki)',
    sakli.some(z => z.kayitlar.some(k => k.L === 'musSiparis' && String(k.id) === String(ayni) && JSON.parse(k.j).mid === 9002)) && /çakıştı/.test(tB) && yerelB.length === 1 && yerelB[0] === 9001, { sakli: sakli.length, tB, yerelB });
  await B.p.evaluate(() => { _b2.m.durum().kuyruk.filter(x => x.durum === 'reddedildi').forEach(x => _b2.m.vazgec(x.id)); });
  /* sahte: var olan hareketin kimliğiyle "yeni" hareket (o: null) doğrudan sunucuya */
  const varolan = tum.hr[0], eski = sk('hareketler', varolan), once = JSON.stringify([...sunucu.kayit.entries()].sort()) + JSON.stringify([...sunucu.ozet.entries()].sort());
  const r = await sunucu.istemci().uygula({ id: 'sahte-k13', grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: 'uid-A', cihaz: 'X', tarih: Date.now(), aciklama: 'sahte', lokId: null, etki: {}, anahtarlar: [],
    kayitlar: [{ L: 'hareketler', id: String(varolan), j: JSON.stringify({ ...eski, tutar: 999999, aciklama: 'üzerine yazma denemesi' }), o: null }], skalerler: [], tur: 'genel', kesik: 0, cariAnahtar: null, kasaAnahtar: null });
  T('I2 var olan hareketin kimliğiyle "yeni kayıt" (o: null) doğrudan sunucuya → K13 RED, hareket AYNEN', r.sonuc === 'red' && /K13/.test(r.mesaj || '') && sk('hareketler', varolan).tutar === 10
    && JSON.stringify([...sunucu.kayit.entries()].sort()) + JSON.stringify([...sunucu.ozet.entries()].sort()) === once, { r });
  /* başka hiçbir denetimin bakmadığı kayıt (cari kartı): eskiden son yazan kazanırdı */
  const vc = tum.c[0], ec = sk('cariler', vc), once2 = JSON.stringify([...sunucu.kayit.entries()].sort());
  const r2 = await sunucu.istemci().uygula({ id: 'sahte-k13c', grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: 'uid-B', cihaz: 'X', tarih: Date.now(), aciklama: 'sahte', lokId: null, etki: {}, anahtarlar: [],
    kayitlar: [{ L: 'cariler', id: String(vc), j: JSON.stringify({ ...ec, ad: 'Başka Müşteri (aynı kimlik)', tel: '000' }), o: null }], skalerler: [], tur: 'genel', kesik: 0, cariAnahtar: null, kasaAnahtar: null });
  T('I2 cari kartı (başka denetimin bakmadığı kayıt) aynı kimlikle "yeni" yazılmak istendi → K13 RED, cari AYNEN (eskiden üzerine yazılırdı)', r2.sonuc === 'red' && /K13/.test(r2.mesaj || '') && sk('cariler', vc).ad === ec.ad && JSON.stringify([...sunucu.kayit.entries()].sort()) === once2, { r2 });
  const r3 = await sunucu.istemci().uygula({ id: 'tekrar-k13c', grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: 'uid-B', cihaz: 'X', tarih: Date.now(), aciklama: 'aynı içerik', lokId: null, etki: {}, anahtarlar: [],
    kayitlar: [{ L: 'cariler', id: String(vc), j: sunucu.kayit.get('cariler\u0000' + vc).j, o: null }], skalerler: [], tur: 'genel', kesik: 0, cariAnahtar: null, kasaAnahtar: null });
  T('I2 AYNI içerikle "yeni" kayıt (tekrar gönderim benzeri) reddedilmez — yalnız gerçekten farklı kayıt engellenir', r3.sonuc === 'tamam', r3); }

// ---------- I3 eski kayıt bağlantıları ----------
{ const eskiSatis = await A.p.evaluate(() => { const rid = db.urunler[0].renkler[0].rid;
    const s = { id: 4321, tip: 'satis', lokId: 'L-ana', mid: 9001, mus: 'Stres Müşteri A', tarih: Date.now() - 864e5, kalemler: [{ uid: 9201, urun: 'Stres Polo', mik: 2, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Siyah', rid, mik: 2 }] }], araToplam: 200, iskonto: 0, vadeFarki: 0, kdv: 0, kdvTutar: 0, tasima: 0, tutar: 200, odenen: 0, kesik: 0, pb: 'TL', satisKur: 1, durum: 'tamam', ekstralar: [], odemeler: [] };
    db.satislar.push(s); applySatis(s); b2Etiket({ tur: 'satis', aciklama: 'eski kimlikli satış (veri taşıma benzetimi)' }); save(); return s.id; }); await sakin(...H);
  await A.p.evaluate((id) => iadeAl(id), eskiSatis); await A.p.waitForSelector('#iade-list'); await A.p.locator('#iade-list button:has-text("+")').first().click(); await A.p.click('#ov button:has-text("İadeyi Onayla")'); await bekle(250); await sakin(...H);
  const iade = skHepsi('satislar').find(s => s.tip === 'iade' && s.kaynakId === eskiSatis);
  T('I3 küçük kimlikli eski satışa (4321) yeni iade: iade YENİ teknik kimlik alır, kaynakId eski kimliği gösterir; sunucu kabul etti', iade && iade.id >= 2 ** 33 && iade.kaynakId === 4321 && await durumR() === 0, iade && { id: iade.id, k: iade.kaynakId });
  const tr0 = tum.tr[0]; await B.p.evaluate((id) => transferTeslim(id), tr0); await sakin(...H);
  T('I3 başka cihazın açtığı transfer (yeni kimlik) öteki cihazda teslim alındı; bağ çalışıyor', sk('transferler', tr0).durum === 'teslim' && await durumR() === 0);
  const sp0 = tum.ms[0]; await D.p.evaluate((id) => spIptal(id), sp0); await bekle(150); await D.p.fill('#cEk [data-iptal-neden]', 'Test'); try { await D.p.click('#cYes', { timeout: 1500 }); } catch (e) { /* onaysız */ } await sakin(...H);
  T('I3 başka cihazın siparişi (yeni kimlik) öteki cihazda iptal edildi; kayıt silinmedi, iptal işaretli', sk('musSiparis', sp0) && sk('musSiparis', sp0).iptal === true && await durumR() === 0); }

// ---------- I5 İŞLEM kimliği çakışması (v188): aynı işlem kimliği, FARKLI içerik → "zaten" sayılıp düşmez; içerikten türetilen kimlikle bir kez gider ----------
{ const tah = (X, mid, t) => X.p.evaluate(([mid, t]) => { const h = db.hesaplar[0], m = cari(mid); h.bakiye = (+h.bakiye || 0) + t; m.bakiye = (+m.bakiye || 0) - t;
    db.hareketler.push({ id: nid('hr'), cariId: mid, tip: 'tahsilat', tutar: t, tur: 'Nakit', aciklama: 'aynı işlem kimliği denemesi', tarih: Date.now(), hesapId: h.id, yon: 'in' });
    b2Etiket({ tur: 'tahsilat', id: 'i-sabit-k1', aciklama: 'Tahsilat (zorla aynı işlem kimliği)', cariAnahtar: 'c|' + mid + '|bakiye', kasaAnahtar: 'h|' + h.id + '|bakiye', kesik: 0 }); save(); }, [mid, t]);
  const c1 = so('c|9001|bakiye'), c2 = so('c|9002|bakiye'), h0 = so('h|9101|bakiye'), n0 = sunucu.islemler.size;
  await agKes(A); await agKes(B); await tah(A, 9001, 7); await tah(B, 9002, 11);
  await agAc(A); await sakin(A); await agAc(B); await sakin(...H); await bekle(400);
  const idler = [...sunucu.islemler.keys()].filter(k => k.startsWith('i-sabit-k1'));
  T('I5 iki cihaz AYNI işlem kimliğiyle FARKLI iki tahsilat (zorla): ikisi de uygulandı — ikincisi "zaten" sayılıp DÜŞMEDİ, içerikten türetilen kimlikle gitti; cari ve kasa tam (−7, −11, +18)',
    idler.length === 2 && idler.some(k => /-y[0-9a-z]+$/.test(k)) && so('c|9001|bakiye') - c1 === -700 && so('c|9002|bakiye') - c2 === -1100 && so('h|9101|bakiye') - h0 === 1800 && await durumR() === 0, { idler, d: await durumR() });
  const turet = [...sunucu.islemler.keys()].find(k => /^i-sabit-k1-y/.test(k)), kopya = JSON.parse(JSON.stringify(B.ops.find(o => o.id === turet || o.id === 'i-sabit-k1' && o.etki['c|9002|bakiye'])));
  kopya.id = 'i-sabit-k1';   /* çöken cihaz aynı işlemi ESKİ kimliğiyle yeniden gönderir */
  const r1 = await sunucu.istemci().uygula(JSON.parse(JSON.stringify(kopya))), r2 = await sunucu.istemci().uygula(JSON.parse(JSON.stringify(A.ops.find(o => o.id === 'i-sabit-k1'))));
  T('I5 aynı işlemin yeniden gönderimi (eski kimlikle de, türetilmiş kimlikle de) "zaten" — İKİNCİ KEZ uygulanmadı', r1.sonuc === 'zaten' && r2.sonuc === 'zaten' && so('c|9002|bakiye') - c2 === -1100 && sunucu.islemler.size === n0 + 2, { r1, r2 }); }

// ---------- I4 Bulut 2 kapalıyken eski numaralama ----------
{ const k = await A.p.evaluate(() => { localStorage.setItem('iq_bulutMimari', '1'); const r = ['ms', 'hr', 'c', 'cek', 's'].map(x => nid(x, false)); localStorage.setItem('iq_bulutMimari', '2'); return r; });
  T('I4 Bulut 2 KAPALIYKEN bütün türlerde eski numaralama aynen (küçük sayı)', k.every(v => v < 1e9), k); }

T('Z sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 5));
for (const X of H) { X.istemci.kapat(); await X.ctx.close().catch(() => {}); }
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
