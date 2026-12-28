// Test 55 — v190 ÇOKLU PARA BİRİMLİ CARİ MUHASEBE (gerçek index.html, tek cihaz, yerel kip; bulut yok).
// Her cari için TL / USD / EUR bakiyeleri BAĞIMSIZ; işlem hangi para biriminde doğduysa o bakiyeye yazılır; farklı para biriminden tahsilat
// kurla mahsup edilir (kasa para birimi ↔ kapatılan borç para birimi bağımsız); kur yönü tek tanım (1 B = kur × A); ters kur / sıfır kur /
// geçersiz para birimi reddedilir; sessiz varsayılan kur yok; kasa / banka / çek / POS kendi para biriminde; çek ve tahsilat silinmez (iptal
// + ters kayıt, atomik); iade ve iade geri alma doğru para biriminde, geri almada stok denetimi; eski (v189) TL bakiyeli dövizli satışlar
// TL olarak korunur ve incelemeye çıkar; kur farkı yalnız bilgi (bakiye değiştirmez).
// BAĞIMSIZ DEFTER: beklenen bakiyeler testte, iş girdilerinden (tutar, kur) TAMSAYI kuruşla hesaplanır — uygulamanın fonksiyonları kullanılmaz.
// Senaryo numaraları istekteki listeyle aynı (S1–S17, S20–S22, S24); S18 / S19 / S23 / S25 çok cihazlı Bulut 2 testinde (test 56).
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY = 'oztekstil_v2';
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]);
  if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const U = `http://localhost:${srv.address().port}`;
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const bekle = (ms) => new Promise(r => setTimeout(r, ms));
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });

// ---------- bağımsız defter (kuruş / sent tamsayı) ----------
const K = (x) => Math.round(x * 100);
const BEK = {};   /* 'c|id|TL' · 'c|id|USD' · 'h|id' → tamsayı alt birim */
const bk = (k, d) => { BEK[k] = (BEK[k] || 0) + d; };
// mahsup (bağımsız): 1 B = kur × A; borç B → ödenen ÷ kur; borç A → ödenen × kur; yarım yukarı, BigInt
const MH = (odemePB, borcPB, odenen, kur) => { const o = BigInt(K(odenen)); if (odemePB === borcPB) return Number(o);
  const A = (odemePB === 'TL' || borcPB === 'TL') ? 'TL' : 'USD', B = A === 'TL' ? (odemePB === 'TL' ? borcPB : odemePB) : 'EUR', km = BigInt(Math.round(kur * 1e6)), M = 1000000n;
  const [num, den] = borcPB === B ? [o * M, km] : [o * km, M]; return Number((2n * num + den) / (2n * den)); };

const RS = 'r_55555555-5555-4555-8555-555555555555';
const P1 = 9551, CA = 9501, CB = 9502, CC = 9503, CD = 9504, CL = 9505, TU = 9511, FE = 9521;
const HT = 9101, HU = 9102, HE = 9103, HB = 9104;   /* TL kasa, USD kasa, EUR kasa (Merkez), TL banka */
const c = await br.newContext({ serviceWorkers: 'block' }); await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
const p = await c.newPage(); const HATA = []; p.on('pageerror', e => HATA.push(e.message)); p.on('dialog', d => d.accept().catch(() => {}));
await p.goto(U + '/'); await p.waitForFunction(() => typeof seed === 'function' && window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam');
{ const d = await p.evaluate(() => { const d = seed(); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = []; return d; });
  Object.assign(d, { lokasyonlar: [{ id: 'L-m1', ad: 'Merkez', tip: 'magaza' }, { id: 'L-m2', ad: 'Bölge', tip: 'magaza' }, { id: 'D-1', ad: 'Depo', tip: 'depo' }],
    kurUSD: 42, kurEUR: 45, kurTarih: Date.now(), ornek: false, pin: '', _tomb: {},
    urunler: [{ id: P1, ad: 'Çok Para Polo', kod: 'CP-55', birim: 'adet', pb: 'TL', alis: 50, satis: 420, kritik: 0, stok: 0, renkler: [{ ad: 'Siyah', rid: RS, hex: '#111', barkod: '955101', stok: 0, loklar: { 'L-m1': 2000, 'L-m2': 50, 'D-1': 100 } }] }],
    cariler: [{ id: CA, ad: 'TL Müşteri', tip: 'musteri', bakiye: 0, lokId: 'L-m1' }, { id: CB, ad: 'Dolar Müşteri', tip: 'musteri', bakiye: 0, lokId: 'L-m1', paraTercih: 'USD' },
      { id: CC, ad: 'Euro Müşteri', tip: 'musteri', bakiye: 0, lokId: 'L-m1', paraTercih: 'EUR' }, { id: CD, ad: 'Çok Para Müşteri', tip: 'musteri', bakiye: 0, lokId: 'L-m1' },
      { id: CL, ad: 'Eski Dövizli Müşteri', tip: 'musteri', bakiye: 4200, lokId: 'L-m1' },
      { id: TU, ad: 'Dolar Tedarikçi', tip: 'tedarikci', bakiye: 0, bakiyeUSD: 1000, doviz: 'USD' }, { id: FE, ad: 'Euro Fasoncu', tip: 'fason', bakiye: 300, bakiyeEUR: 100 }],
    hesaplar: [{ id: HT, ad: 'Merkez Kasa TL', tur: 'nakit', bakiye: 100000, lokId: 'L-m1' }, { id: HU, ad: 'Merkez Kasa USD', tur: 'nakit', pb: 'USD', bakiye: 5000, lokId: 'L-m1' },
      { id: HE, ad: 'Merkez Kasa EUR', tur: 'nakit', pb: 'EUR', bakiye: 2000, lokId: 'L-m1' }, { id: HB, ad: 'Banka TL', tur: 'banka', bakiye: 50000, lokId: 'L-m1' }],
    poslar: [{ id: 'P-tl', ad: 'TL POS', hesapId: HB, komisyon: 2, valorGun: 5 }],
    /* S20: v189 öncesi dövizli satış — 100 USD × 42 = 4 200 TL olarak TL bakiyeye yazılmış (cariPB YOK) */
    satislar: [{ id: 501, tip: 'satis', lokId: 'L-m1', mid: CL, mus: 'Eski Dövizli Müşteri', pb: 'USD', satisKur: 42, tarih: Date.now() - 864e5 * 40, kalemler: [{ uid: P1, urun: 'Çok Para Polo', mik: 10, birim: 'adet', fiyat: 420, renkler: [{ ad: 'Siyah', rid: RS, mik: 10 }] }],
      araToplam: 100, iskonto: 0, vadeFarki: 0, kdv: 0, kdvTutar: 0, tasima: 0, tutar: 100, odenen: 0, kesik: 0, durum: 'tamam', ekstralar: [], odemeler: [] }],
    seq: { s: 1000, hr: 1000, c: 9600, u: 9600, cek: 1000, ms: 1000, h: 7000 } });
  await p.evaluate(([KEY, v]) => { localStorage.setItem(KEY, v); localStorage.setItem('iq_aktifLok', 'L-m1'); }, [KEY, JSON.stringify(d)]);
  await p.reload(); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && db.urunler.some(u => u.id === 9551)); await p.evaluate(() => { aktifLok = 'L-m1'; stokProjYukle(); }); }
for (const [k, v] of [[`c|${CL}|TL`, 4200], [`c|${TU}|USD`, 1000], [`c|${FE}|TL`, 300], [`c|${FE}|EUR`, 100], [`h|${HT}`, 100000], [`h|${HU}`, 5000], [`h|${HE}`, 2000], [`h|${HB}`, 50000]]) bk(k, K(v));

const onayla = async () => { await bekle(100); for (let i = 0; i < 4; i++) { if (await p.locator('#cov.show').count()) { await p.click('#cYes'); await bekle(120); continue; }
  if (await p.locator('#kk-txt').count() && await p.locator('#kk-txt').isVisible()) { await p.fill('#kk-txt', 'SİL'); await p.evaluate(() => (document.querySelectorAll('[data-iptal-neden]').forEach(n => { n.value = 'Test'; }), kritikOnayla())); await bekle(150); continue; } break; } await p.evaluate(() => { try { closeM(); } catch (e) {} }); };
const durum = () => p.evaluate(([cs, hs]) => ({ c: Object.fromEntries(cs.map(id => { const x = cari(id); return [id, { TL: Math.round((+x.bakiye || 0) * 100), USD: Math.round((+x.bakiyeUSD || 0) * 100), EUR: Math.round((+x.bakiyeEUR || 0) * 100) }]; })),
  h: Object.fromEntries(hs.map(id => [id, Math.round((+hesap(id).bakiye || 0) * 100)])) }), [[CA, CB, CC, CD, CL, TU, FE], [HT, HU, HE, HB]]);
const defterAyni = async (ad, x) => { const d = await durum(); const fark = [];
  for (const id of [CA, CB, CC, CD, CL, TU, FE]) for (const pb of ['TL', 'USD', 'EUR']) { const b = BEK[`c|${id}|${pb}`] || 0; if (d.c[id][pb] !== b) fark.push({ k: `c|${id}|${pb}`, beklenen: b, gercek: d.c[id][pb] }); }
  for (const id of [HT, HU, HE, HB]) { const b = BEK[`h|${id}`] || 0; if (d.h[id] !== b) fark.push({ k: `h|${id}`, beklenen: b, gercek: d.h[id] }); }
  T(ad, fark.length === 0 && (x === undefined || x), fark.length ? fark : x); return fark; };
const sonToast = () => p.evaluate(() => { const t = document.getElementById('toast'); return t ? t.textContent : ''; });
const sonHr = (cid) => p.evaluate((cid) => (db.hareketler || []).filter(h => h.cariId === cid).slice(-1)[0] || null, cid);
// satış: gerçek satış formu (kaydetSatis); nakit ödeme satırı kendi para biriminde
const satis = (mid, pb, adet, odemeler = []) => p.evaluate(async ([mid, pb, adet, odemeler]) => { db.satisTaslak = null; formSatis(); musSec(mid); if (pb !== sPB) setPB(pb);
  urunSec(9551); const u = urun(9551); renkObjs(u).forEach((r, i) => { const el = $('rq-' + i); if (el) el.value = String(adet); }); sepEkle();
  sOdemeler.splice(0, sOdemeler.length); for (const x of odemeler) { odemeEkle(); const i = sOdemeler.length - 1; odemeSet(i, 'tur', x.tur); odemeSet(i, 'pb', x.pb || pb); odemeSet(i, 'tutar', x.tutar); if (x.hesapId) odemeSet(i, 'hesapId', x.hesapId); }
  const once = new Set(db.satislar.map(s => s.id)); kaydetSatis(); const s = db.satislar.find(s => !once.has(s.id)); try { closeM(); } catch (e) {} return s ? { id: s.id, pb: s.pb, cariPB: s.cariPB, tutar: s.tutar, kur: s.satisKur } : null; }, [mid, pb, adet, odemeler]);
// tahsilat / ödeme formu (v190 alanları)
const odeme = (cid, o) => p.evaluate(([cid, o]) => { formOdeme(cid); const set = (id, v) => { const el = $(id); if (el && v !== undefined) { el.value = String(v); el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); } };
  set('o-tur', o.tur || 'Nakit'); try { odemeGuncelle(); } catch (e) {} set('o-hesap', o.hesap); set('o-pos', o.pos); set('o-cekpb', o.cekPB); set('o-borcpb', o.borcPB); try { odemeGuncelle(); } catch (e) {}
  set('o-t', o.tutar); if (o.kur !== undefined) set('o-kur', o.kur); if (o.kesik) set('o-kesik', o.kesik); try { odemeGuncelle(); } catch (e) {}
  const ornek = ($('o-cevir') || {}).textContent || ''; const n0 = (db.hareketler || []).length; kaydetOdeme(cid); return { yeni: (db.hareketler || []).length - n0, ornek }; }, [cid, o]);

// ================= S1 TL satış + TL tahsilat =================
let r = await satis(CA, 'TL', 50);   /* 50 × 420 = 21 000 TL */
T('S1a TL satış → TL borç +21 000 (satış kaydında cari para birimi TL)', r && r.cariPB === 'TL' && r.tutar === 21000, r); bk(`c|${CA}|TL`, K(21000));
await odeme(CA, { tur: 'Nakit', hesap: HT, borcPB: 'TL', tutar: 5000 }); bk(`c|${CA}|TL`, -K(5000)); bk(`h|${HT}`, K(5000));
await defterAyni('S1b TL tahsilat 5 000 TL kasaya → TL borç 16 000, TL kasa +5 000');
// ================= S2 USD satış + USD tahsilat =================
r = await satis(CB, 'USD', 100);   /* 100 × 420 TL = 42 000 TL ÷ 42 = 1 000 USD */
T('S2a USD satış → satış kaydı cari para birimi USD, tutar 1 000 USD', r && r.pb === 'USD' && r.cariPB === 'USD' && Math.abs(r.tutar - 1000) < 1e-9, r); bk(`c|${CB}|USD`, K(1000));
await defterAyni('S2b USD satış USD borca yazıldı (+1 000 USD); TL bakiyesi DEĞİŞMEDİ');
await odeme(CB, { tur: 'Nakit', hesap: HU, borcPB: 'USD', tutar: 400 }); bk(`c|${CB}|USD`, -K(400)); bk(`h|${HU}`, K(400));
await defterAyni('S2c USD tahsilat 400 USD → USD kasa +400 USD, USD borç 600');
// ================= S3 EUR satış + EUR tahsilat =================
r = await satis(CC, 'EUR', 75);   /* 75 × 420 = 31 500 TL ÷ 45 = 700 EUR */
bk(`c|${CC}|EUR`, K(700)); await defterAyni('S3a EUR satış → EUR borç +700 EUR', r && r.cariPB === 'EUR');
await odeme(CC, { tur: 'Nakit', hesap: HE, borcPB: 'EUR', tutar: 200 }); bk(`c|${CC}|EUR`, -K(200)); bk(`h|${HE}`, K(200));
await defterAyni('S3b EUR tahsilat 200 EUR → EUR kasa +200, EUR borç 500');
// ================= S4 USD borca TL tahsilat (kur 44) =================
let o = await odeme(CB, { tur: 'Nakit', hesap: HT, borcPB: 'USD', tutar: 17600, kur: 44 }); bk(`c|${CB}|USD`, -MH('TL', 'USD', 17600, 44)); bk(`h|${HT}`, K(17600));
let h = await sonHr(CB);
await defterAyni('S4 USD borca 17 600 TL (1 USD = 44 TL): TL kasa +17 600 TL, USD borçtan 400 USD düştü (kalan 200)', h && h.sema === 2 && h.pb === 'TL' && h.tutar === 17600 && h.cariPB === 'USD' && h.cariTutar === 400 && h.kur === 44 && h.kurYon === 'TL/USD' && h.kurKaynak === 'manuel' && h.cariId === CB && h.id != null && h.tarih > 0);
T('S4 ekranda örnek hesap gösterildi (17 600 TL ÷ 44 = 400 USD)', /400/.test(o.ornek) && /44/.test(o.ornek), o.ornek);
// ================= S5 EUR borca USD tahsilat (1 EUR = 1,08 USD) =================
await odeme(CC, { tur: 'Nakit', hesap: HU, borcPB: 'EUR', tutar: 108, kur: 1.08 }); bk(`c|${CC}|EUR`, -MH('USD', 'EUR', 108, 1.08)); bk(`h|${HU}`, K(108));
h = await sonHr(CC); await defterAyni('S5 EUR borca 108 USD (1 EUR = 1,08 USD): USD kasa +108, EUR borçtan 100 düştü (kalan 400)', h && h.kurYon === 'USD/EUR' && h.cariTutar === 100);
// ================= S6 TL borca EUR tahsilat =================
await odeme(CA, { tur: 'Nakit', hesap: HE, borcPB: 'TL', tutar: 10, kur: 45 }); bk(`c|${CA}|TL`, -MH('EUR', 'TL', 10, 45)); bk(`h|${HE}`, K(10));
const S6 = await sonHr(CA); await defterAyni('S6 TL borca 10 EUR (1 EUR = 45 TL): EUR kasa +10 EUR, TL borçtan 450 TL düştü', S6 && S6.kurYon === 'TL/EUR' && S6.cariTutar === 450 && S6.pb === 'EUR');
// ================= S7 kısmi tahsilat (S2–S6 kısmi) · S8 fazla tahsilat → avans =================
await odeme(CB, { tur: 'Nakit', hesap: HU, borcPB: 'USD', tutar: 300 }); bk(`c|${CB}|USD`, -K(300)); bk(`h|${HU}`, K(300));
await defterAyni('S7/S8 kısmi tahsilatlar doğru; USD borç 200 iken 300 USD tahsilat → −100 USD (müşteri ALACAKLI / avans), TL bakiyesi etkilenmedi');
// ================= S9 aynı müşteride üç para birimi =================
await satis(CD, 'TL', 119); bk(`c|${CD}|TL`, K(119 * 420));          /* 49 980 TL */
await satis(CD, 'USD', 200); bk(`c|${CD}|USD`, K(2000));               /* 200 × 420 / 42 = 2 000 USD */
await satis(CD, 'EUR', 25); bk(`c|${CD}|EUR`, K(25 * 420 / 45));       /* 233,33 EUR */
await odeme(CD, { tur: 'Nakit', hesap: HE, borcPB: 'EUR', tutar: 983.33 }); bk(`c|${CD}|EUR`, -K(983.33)); bk(`h|${HE}`, K(983.33));
const d9 = (await durum()).c[CD];
await defterAyni('S9 aynı müşteri: 49 980 TL borç, 2 000 USD borç, 750 EUR ALACAK — üçü ayrı, birbirine çevrilmedi', d9.TL === K(49980) && d9.USD === K(2000) && d9.EUR === -K(750));
// ================= S10 kur değişimi: bakiye değişmez; kur farkı yalnız bilgi =================
await p.evaluate(() => { db.kurUSD = 45; db.kurTarih = Date.now(); save(); });
const kf = await p.evaluate((id) => (typeof kurFarkiRaporu === 'function' ? kurFarkiRaporu(id, 'USD') : null), CD);
const kfB = await p.evaluate((id) => (typeof kurFarkiRaporu === 'function' ? kurFarkiRaporu(id, 'USD') : null), CB);
await defterAyni('S10 kur 42 → 45: hiçbir cari / kasa bakiyesi değişmedi; değerleme farkı 2 000 USD × (45 − 42) = 6 000 TL yalnız BİLGİ (kaydedilmedi)', !!kf && Math.round(kf.degerlemeTL) === 6000 && kf.kaydedilmez === true);
T('S10 gerçekleşmiş kur farkı (FIFO): Dolar Müşteri 400 USD\'yi 44\'ten kapattı, borç 42\'den doğdu → +800 TL; değerleme farkından AYRI', !!kfB && Math.round(kfB.gerceklesenTL) === 800, kfB);
// ================= S11 ters kur, sıfır / eksi kur, geçersiz para birimi =================
const s11 = []; for (const kur of [1 / 42, 0, -42]) { o = await odeme(CB, { tur: 'Nakit', hesap: HT, borcPB: 'USD', tutar: 1000, kur }); s11.push([kur, o.yeni, await sonToast()]); }
o = await odeme(CB, { tur: 'Nakit', hesap: HT, borcPB: 'GBP', tutar: 100, kur: 50 }); s11.push(['GBP', o.yeni, await sonToast()]);
await p.evaluate(() => { db.kurTarih = Date.now() - 864e5 * 30; save(); });   /* kur bayat: otomatik kur YOK, alan boş gelmeli */
o = await odeme(CB, { tur: 'Nakit', hesap: HT, borcPB: 'USD', tutar: 1000 }); s11.push(['bayat', o.yeni, await sonToast()]);
await p.evaluate(() => { db.kurTarih = Date.now(); save(); });
await defterAyni('S11 ters kur (1/42), sıfır, eksi kur, geçersiz para birimi (GBP) ve kur girilmeyen bayat kur → HİÇBİR kayıt yok, bakiyeler aynı', s11.every(x => x[1] === 0) && /kur/i.test(s11[4][2]));
// ================= S12 TL POS ile USD borç kapatma (komisyon) =================
await odeme(CB, { tur: 'Kredi Kartı', pos: 'P-tl', borcPB: 'USD', tutar: 4500, kur: 45 }); bk(`c|${CB}|USD`, -MH('TL', 'USD', 4500, 45));
const kk = await p.evaluate(() => db.cekler.filter(c => c.tur === 'kk').slice(-1)[0]);
await defterAyni('S12a TL POS 4 500 TL (1 USD = 45) → USD borç −100; POS kaydı TL, POS banka hesabı, %2, 5 gün', kk && kk.pb === 'TL' && kk.tutar === 4500 && kk.posId === 'P-tl' && kk.komisyon === 2 && kk.hesapId === HB && kk.cariPB === 'USD' && kk.cariTutar === 100 && Math.round((kk.vade - Date.now()) / 864e5) === 5);
await p.evaluate((id) => cekTahsil(id), kk.id); await onayla(); bk(`h|${HB}`, K(4500) - K(90));
await defterAyni('S12b POS tahsili: TL banka +4 500 − 90 komisyon = +4 410');
// ================= S13 EUR çekle tahsilat · S14 çek iptali =================
await odeme(CC, { tur: 'Çek', cekPB: 'EUR', borcPB: 'EUR', tutar: 150 }); bk(`c|${CC}|EUR`, -K(150));
const ck = await p.evaluate(() => db.cekler.filter(c => c.tur === 'cek').slice(-1)[0]);
await defterAyni('S13a EUR çek 150 EUR → çek kaydı EUR (gerçek para birimi), EUR borç −150', ck && ck.pb === 'EUR' && ck.tutar === 150 && ck.durum === 'portfoyde');
await p.evaluate((id) => cekTahsil(id), ck.id); await onayla(); bk(`h|${HE}`, K(150));
await defterAyni('S13b EUR çek tahsili → EUR kasaya +150 EUR (TL kasaya değil)');
await odeme(CC, { tur: 'Çek', cekPB: 'EUR', borcPB: 'EUR', tutar: 50 }); bk(`c|${CC}|EUR`, -K(50));
const ck2 = await p.evaluate(() => db.cekler.filter(c => c.tur === 'cek').slice(-1)[0]);
await p.evaluate(() => { cekTab = 'alinan'; cekForm(); $('ck-tut').value = '777'; $('ck-vade').value = new Date(Date.now() + 864e5 * 20).toISOString().slice(0, 10); if ($('ck-no')) $('ck-no').value = 'EL-1'; if ($('ck-cari-in')) $('ck-cari-in').value = 'Elle Çek Carisi'; kaydetCek(0); }); await onayla();
const ckE = await p.evaluate(() => db.cekler.filter(c => c.tutar === 777).slice(-1)[0]);
const n0 = await p.evaluate(() => db.cekler.length);
for (const id of [ck2.id, ckE && ckE.id]) { if (id == null) continue; await p.evaluate((id) => cekSil(id), id); await onayla(); }
const s14 = await p.evaluate(([a, b]) => ({ n: db.cekler.length, a: db.cekler.find(c => c.id === a), b: db.cekler.find(c => c.id === b), port: db.cekler.filter(c => c.durum === 'portfoyde').map(c => c.id) }), [ck2.id, ckE && ckE.id]);
bk(`c|${CC}|EUR`, K(50));   /* tahsilat çekinin iptali: EUR borç geri gelir (çekin kendi mahsup tutarıyla) */
await defterAyni('S14 çek iptali: elle girilmiş çek ve tahsilat çeki SİLİNMEDİ — numara, tutar, para birimi, vade, cari, iptal tarihi, neden, kullanıcı korunur; portföyde yok; tahsilat çekinin EUR mahsubu geri döndü',
  s14.n === n0 && !!s14.a && s14.a.durum === 'iptal' && s14.a.pb === 'EUR' && !!s14.b && s14.b.durum === 'iptal' && s14.b.cekNo === 'EL-1' && s14.b.tutar === 777 && s14.b.iptalTarih > 0 && !!s14.b.iptalNedeni && 'iptalEden' in s14.b && !s14.port.includes(ck2.id) && !s14.port.includes(ckE && ckE.id));
// ================= S15 tahsilat iptali (atomik ters kayıt) =================
await p.evaluate((id) => hareketIptal(id), S6.id); await onayla(); bk(`c|${CA}|TL`, K(450)); bk(`h|${HE}`, -K(10));
const s15 = await p.evaluate((id) => ({ asil: db.hareketler.find(h => h.id === id), ters: db.hareketler.find(h => h.iptalEdilen === id) }), S6.id);
await defterAyni('S15 tahsilat iptali: TL borç +450 geri, EUR kasa −10 — TEK işlemde; asıl hareket "iptal" işaretli duruyor, AYRI ters hareket', !!s15.asil && s15.asil.iptal === true && !!s15.ters && s15.ters.cariPB === 'TL' && s15.ters.cariTutar === 450);
await p.evaluate((id) => hareketIptal(id), S6.id); await onayla();
await defterAyni('S15 aynı tahsilat İKİNCİ kez iptal edilemez (bakiyeler aynı)');
// ================= S16 satış iadesi (USD) · S17 iade geri alma (stok denetimi) =================
const sU = await satis(CB, 'USD', 10); bk(`c|${CB}|USD`, K(100));   /* 10 × 420 / 45 (kur 45) = 93,33 → satış kuruyla */
const sUr = await p.evaluate((id) => db.satislar.find(s => s.id === id), sU.id); BEK[`c|${CB}|USD`] += K(sUr.tutar) - K(100);
await p.evaluate((id) => { aktifLok = 'L-m2'; stokProjYukle(); iadeAl(id); iadeAdet(0, 'Siyah', 1, 10); iadeAdet(0, 'Siyah', 1, 10); if ($('iade-nakit')) $('iade-nakit').checked = false; iadeKaydet(); }, sU.id); await onayla();
const iade = await p.evaluate(() => db.satislar.filter(s => s.tip === 'iade').slice(-1)[0]); bk(`c|${CB}|USD`, -K(iade.tutar));
await defterAyni('S16 USD satış iadesi (2 adet) → USD borçtan düştü (iade kaydı USD), TL bakiyesi değişmedi; stok satışın lokasyonuna', iade.cariPB === 'USD' && iade.pb === 'USD' && iade.lokId === 'L-m1');
await p.evaluate(() => { const r = db.urunler[0].renkler[0]; r.loklar['L-m1'] = 1; stokProjYukle(); save(); });   /* iade edilen mal yeniden satıldı: Merkez'de 1 kaldı */
await p.evaluate((id) => iadeSil(id), iade.id); await onayla();
const s17 = await p.evaluate((id) => ({ iptal: !!db.satislar.find(s => s.id === id).iptal, stok: db.urunler[0].renkler[0].loklar['L-m1'] }), iade.id);
await defterAyni('S17a iade geri alma: kabul lokasyonunda yalnız 1 var (2 gerekir) → YAPILMADI, stok eksiye düşmedi, cari aynı', !s17.iptal && s17.stok === 1);
await p.evaluate(() => { const r = db.urunler[0].renkler[0]; r.loklar['L-m1'] = 5; stokProjYukle(); save(); });
await p.evaluate((id) => iadeSil(id), iade.id); await onayla(); bk(`c|${CB}|USD`, K(iade.tutar));
const s17b = await p.evaluate((id) => ({ iptal: !!db.satislar.find(s => s.id === id).iptal, stok: db.urunler[0].renkler[0].loklar['L-m1'] }), iade.id);
await defterAyni('S17b stok yeterliyken iade geri alındı: Merkez 5 → 3, USD borç geri geldi', s17b.iptal && s17b.stok === 3);
// ================= S20 eski TL bakiyeli dövizli satış korunur =================
const ins = await p.evaluate(() => (typeof dovizIncelemeListesi === 'function' ? dovizIncelemeListesi() : null));
T('S20a eski dövizli satışlı müşteri (TL bakiye 4 200 = 100 USD × 42) açılışta DEĞİŞMEDİ ve inceleme listesinde (otomatik dövize çevrilmedi)', !!ins && ins.some(x => x.id === CL && x.dovizliSatis === 1 && Math.round(x.bakiyeTL) === 4200), ins);
await p.evaluate(() => { aktifLok = 'L-m1'; stokProjYukle(); silSatis(501); }); await onayla(); bk(`c|${CL}|TL`, -K(4200));
await defterAyni('S20b eski dövizli satışın iptali TL karşılığıyla (4 200 TL) geri alındı — USD bakiyeye dokunulmadı (çift borç / ters çevrim yok)');
// ================= S22 tedarikçi ve fasoncu döviz borçları =================
await odeme(TU, { tur: 'Nakit', hesap: HU, borcPB: 'USD', tutar: 500 }); bk(`c|${TU}|USD`, -K(500)); bk(`h|${HU}`, -K(500));
await odeme(TU, { tur: 'Havale', hesap: HB, borcPB: 'USD', tutar: 8400, kur: 42 }); bk(`c|${TU}|USD`, -MH('TL', 'USD', 8400, 42)); bk(`h|${HB}`, -K(8400));
await odeme(FE, { tur: 'Nakit', hesap: HE, borcPB: 'EUR', tutar: 40 }); bk(`c|${FE}|EUR`, -K(40)); bk(`h|${HE}`, -K(40));
await defterAyni('S22 tedarikçiye 500 USD (USD kasa) + 8 400 TL havale (1 USD = 42 → 200 USD); fasoncuya 40 EUR: borçlar kendi para biriminde, TL fason borcu (300) aynı');
// ================= S22b ödeme iptali (v233): borç GERİ gelir, kasa geri döner =================
{ const hrN = await p.evaluate((cid) => (db.hareketler || []).filter(h => h.cariId === cid && h.tip === 'odeme' && h.tutar === 500).slice(-1)[0].id, TU);
  await p.evaluate((id) => hareketIptal(id), hrN); await onayla(); bk(`c|${TU}|USD`, K(500)); bk(`h|${HU}`, K(500));
  await defterAyni('S22b tedarikçiye 500 USD nakit ödemenin iptali: USD borç +500 geri geldi (ikinci kez düşmedi), USD kasa +500');
  await odeme(FE, { tur: 'Çek', cekPB: 'EUR', borcPB: 'EUR', tutar: 25 }); bk(`c|${FE}|EUR`, -K(25));
  await defterAyni('S22c fasoncuya 25 EUR verilen çek: EUR borç −25, kasa değişmez');
  const vc = await p.evaluate((cid) => db.cekler.filter(c => c.cariId === cid && c.tip === 'verilen').slice(-1)[0].id, FE);
  await p.evaluate((id) => cekSil(id), vc); await onayla(); bk(`c|${FE}|EUR`, K(25));
  const vcs = await p.evaluate((id) => db.cekler.find(c => c.id === id), vc);
  await defterAyni('S22d verilen çekin silinmesi (iptal): EUR borç +25 geri geldi, çek "iptal" olarak duruyor', !!vcs && vcs.durum === 'iptal'); }
// ================= S24 yuvarlama / kuruş hassasiyeti =================
await odeme(CB, { tur: 'Nakit', hesap: HT, borcPB: 'USD', tutar: 100.01, kur: 33.333333 }); bk(`c|${CB}|USD`, -MH('TL', 'USD', 100.01, 33.333333)); bk(`h|${HT}`, K(100.01));
for (let i = 0; i < 3; i++) { await odeme(CB, { tur: 'Nakit', hesap: HU, borcPB: 'USD', tutar: 0.1 }); bk(`c|${CB}|USD`, -K(0.1)); bk(`h|${HU}`, K(0.1)); }
const ond = await p.evaluate(() => [...db.cariler.flatMap(c => [c.bakiye, c.bakiyeUSD, c.bakiyeEUR]), ...db.hesaplar.map(h => h.bakiye)].filter(v => v != null).every(v => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6));
await defterAyni('S24 100,01 TL ÷ 33,333333 → 3,00 USD (yarım yukarı, tamsayı); 3 × 0,10 USD = 0,30 (kayan nokta artığı yok); bütün bakiyeler en çok 2 ondalık', ond);
// ================= S21 para birimi bazlı kasa / banka mutabakatı =================
const km = await p.evaluate(([hs, ac]) => hs.map(id => { const h = hesap(id); const hr = (db.hareketler || []).filter(x => x.hesapId === id); const top = hr.reduce((a, x) => a + (x.yon === 'in' ? 1 : x.yon === 'out' ? -1 : 0) * Math.round((+x.tutar || 0) * 100), 0);
  return { id, pb: hesapPB(h), bakiye: Math.round(h.bakiye * 100), acilis: ac[id], hareket: top }; }), [[HT, HU, HE, HB], { [HT]: K(100000), [HU]: K(5000), [HE]: K(2000), [HB]: K(50000) }]);
T('S21 her kasa / banka kendi para biriminde: açılış + hareketler = bakiye = bağımsız defter (TL kasa, USD kasa, EUR kasa, TL banka ayrı; karışma yok)',
  km.every(x => x.acilis + x.hareket === x.bakiye && x.bakiye === BEK[`h|${x.id}`]) && km.map(x => x.pb).join(',') === 'TL,USD,EUR,TL', km);
const kart = await p.evaluate((id) => { cariKart(id); const t = document.getElementById('ov') ? document.getElementById('ov').innerText : ''; try { closeM(); } catch (e) {} return t; }, CD);
T('S9 cari kartında üç para birimi ayrı görünüyor (TL / USD / EUR; TL karşılığı yalnız bilgi)', /USD/.test(kart) && /EUR/.test(kart) && /bilgi/i.test(kart), kart.slice(0, 400));
const eks = await p.evaluate((id) => { ekstreGoster(id, 'USD'); const t = document.getElementById('ov') ? document.getElementById('ov').innerText : ''; try { closeM(); } catch (e) {} return t; }, CB);
T('S6 ekstre (USD): tarih, tür, borç / alacak, para birimi, orijinal / tahsil / mahsup tutarı, kur ve USD bakiyesi', /USD/.test(eks) && /44/.test(eks) && /17[.,]?600/.test(eks), eks.slice(0, 500));
T('Z sayfa hatası yok', HATA.length === 0, HATA);
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
