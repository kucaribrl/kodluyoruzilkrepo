// Test 53 — BULUT 2 · v188 PORTAL SAF MANTIK (+ P5 kırık parça lokasyon kararı): sunucunun (js/bulut2/portal.mjs) ürettiği müşteri belgesi ve sipariş normalleştirmesi uygulamanınkiyle
// (index.html musVeriBelge, siparisNormalize) BİREBİR aynı; portal kayıt kimliği belgeden türetilir (tekrar çalışmada aynı), teknik kimliklerle çakışmaz.
// İşlem imzası: aynı içerik aynı imza (alan sırası önemsiz), farklı içerik farklı imza; türetilmiş işlem kimliği deterministik.
// P5 (v188) lokasyonsuz kırık parça kararı: cihazda oluşan → aktif lokasyon; eski bulut senkronundan gelen → ayar belgesi gelene kadar ERTELENİR,
// sonra çok lokasyonda "bilinmeyen" kova (tahmin yok); ürün kartında YENİ eklenen renk → aktif lokasyon (kaydetUrun çalışma anında sarılı).
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { siparisNormalize, portalKayitKimligi, portalBekleyenKaydi, musteriBelgesi } from '../js/bulut2/portal.mjs';
import { islemImzasi, islemKimligiTuret, ISLEM_EK } from '../js/bulut2/cekirdek.mjs';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]); if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : 'text/html' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch(); const c = await br.newContext({ serviceWorkers: 'block' }); await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
const p = await c.newPage(); const HATA = []; p.on('pageerror', e => HATA.push(e.message));
await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof musVeriBelge === 'function');

// ---- müşteri belgesi: aynı veriyle uygulama ↔ sunucu ----
const cari = { id: 9001, ad: 'Saf Müşteri', tip: 'musteri', bakiye: 1234.5, limit: 5000 };
const satislar = Array.from({ length: 26 }, (_, i) => ({ id: 100 + i, tip: i % 7 === 3 ? 'iade' : 'satis', iptal: i % 9 === 4, mid: i % 5 === 0 ? 9002 : 9001, tarih: 1790000000000 + i * 1000, tutar: 100 + i, pb: i % 4 ? 'TL' : 'USD',
  kalemler: [{ uid: 1, urun: 'Ürün ' + i, mik: i + 1, birim: 'adet', fiyat: 10 }] }));
const siparisler = Array.from({ length: 35 }, (_, i) => ({ id: 500 + i, tip: 'siparis', tur: i % 6 === 0 ? 'ozel' : 'on', kapora: i % 6 === 0 ? 50 : undefined, mid: i % 4 === 0 ? 9002 : 9001, iptal: i % 11 === 5, tarih: 1790000000000 + i * 500, tahmini: i % 3 ? null : 1795000000000,
  satirlar: [{ uid: 1, urun: 'Ü' + i, renk: 'Siyah', beden: i % 2 ? 'M' : null, birim: 'adet', istenen: 5, teslim: i % 5 === 0 ? 5 : i % 3, rezerve: i % 2 }] }));
const istemci = await p.evaluate(([c0, s, o]) => { db.cariler = [c0]; db.satislar = s; db.musSiparis = o; const b = musVeriBelge(cari(9001)); delete b.guncelleme; return b; }, [cari, satislar, siparisler]);
const sunucu = musteriBelgesi({ cari, bakiyeKurus: Math.round(cari.bakiye * 100), satislar, siparisler, zaman: 1 }); delete sunucu.guncelleme;
T('P1 müşteri belgesi: sunucunun (portal.mjs) ürettiği ile uygulamanın (musVeriBelge) ürettiği BİREBİR aynı (bakiye, limit, en çok 20 satış — iade/iptal hariç, en çok 30 açık sipariş, durumlar)',
  JSON.stringify(sunucu) === JSON.stringify(istemci) && sunucu.gecmis.length === Math.min(20, satislar.filter(x => x.mid === 9001 && x.tip !== 'iade' && !x.iptal).length) && sunucu.siparisler.length > 0 && sunucu.siparisler.every(x => x.durum !== 'tamamlandi'), { s: JSON.stringify(sunucu).slice(0, 300), i: JSON.stringify(istemci).slice(0, 300) });
T('P1 müşteri belgesinde BAŞKA müşterinin (9002) satışı / siparişi yok, fiyat alanı yok', !JSON.stringify(sunucu).includes('"fiyat"') && sunucu.gecmis.every(g => !g.kalemler.some(k => /Ürün (0|5|10|15|20|25)$/.test(k.urun))));

// ---- sipariş normalleştirme: aynı (kötü niyetli) girdiler ----
const girdiler = [{}, null, { uid: 123, mid: 9001, tutar: '-5', kalemler: [{ uid: '7', mik: '3', fiyat: 'abc', kademeInd: '<img>', renkler: [{ ad: 'X'.repeat(200), mik: '-2' }] }], kupon: { kod: 'K', indirim: 99999 }, mus: 5 },
  { tip: 'istek', istekUid: '9', kalemler: 'yok', not: 'n'.repeat(900) }, { kalemler: Array.from({ length: 250 }, (_, i) => ({ uid: i, mik: 1 })) }];
const ia = await p.evaluate((g) => g.map(x => siparisNormalize(x)), girdiler), sa = girdiler.map(x => siparisNormalize(x));
T('P2 sipariş normalleştirme sunucuda ve uygulamada AYNI (müşterinin yazdığı cari kimliği yok sayılır, tipler zorlanır, uzunluk kırpılır)', JSON.stringify(ia) === JSON.stringify(sa) && sa[2].mid === 0 && sa[2].tutar === 0 && sa[4].kalemler.length === 200, { ia: JSON.stringify(ia).slice(0, 200) });

// ---- portal kayıt kimliği ----
const idler = Array.from({ length: 20000 }, (_, i) => portalKayitKimligi('belge' + i + 'x' + (i * 7919)));
T('P3 portal kayıt kimliği: aynı belge → AYNI kimlik (tetikleyici tekrar çalışsa çift kayıt yok); 20 000 belgede hepsi farklı; güvenli tamsayı ve 2^52 ≤ kimlik < 2^53 (teknik kimliklerin üstü)',
  portalKayitKimligi('abc') === portalKayitKimligi('abc') && new Set(idler).size === idler.length && idler.every(v => Number.isSafeInteger(v) && v >= 2 ** 52 && v < 2 ** 53));
const bp = portalBekleyenKaydi('belgeA', { uid: 'u1', mid: 777, mus: 'M', kalemler: [{ uid: 1, mik: 2, fiyat: 5 }], tutar: 10 }, 9001, 5);
T('P3 portal kaydı cariyi HESAPTAN alır (müşterinin yazdığı 777 değil, 9001), bulutId belge kimliği', bp.mid === 9001 && bp.bulutId === 'belgeA' && bp.id === portalKayitKimligi('belgeA'));

// ---- işlem imzası ----
const op1 = { id: 'i-x', etki: { 'c|1|bakiye': 100, 'h|2|bakiye': -100 }, kayitlar: [{ L: 'hareketler', id: 5, j: '{"a":1}' }], skalerler: [] };
const op2 = { id: 'i-x', etki: { 'h|2|bakiye': -100, 'c|1|bakiye': 100 }, kayitlar: [{ L: 'hareketler', id: '5', j: '{"a":1}' }], skalerler: [], aciklama: 'başka açıklama' };
const op3 = { ...op1, etki: { 'c|1|bakiye': 101, 'h|2|bakiye': -101 } };
T('P4 işlem imzası: aynı içerik (anahtar sırası / açıklama farkı önemsiz) aynı imza; tutar farkı farklı imza; türetilmiş kimlik deterministik ve bir kez türetilir',
  islemImzasi(op1) === islemImzasi(op2) && islemImzasi(op1) !== islemImzasi(op3) && islemKimligiTuret(op1) === islemKimligiTuret(op2) && ISLEM_EK.test(islemKimligiTuret(op1)) && !ISLEM_EK.test('i-x'));
const kl = await p.evaluate(() => { const L0 = db.lokasyonlar, A0 = aktifLok, C0 = canliAcik, G0 = _canliAyarGeldi;
  db.lokasyonlar = [{ id: 'L-a', ad: 'A', tip: 'magaza' }, { id: 'L-b', ad: 'B', tip: 'depo' }]; aktifLok = 'L-a';
  const yeni = () => ({ ad: 'X', kirik: { S: 2, M: 1 } }), sonuc = {};
  try { canliAcik = false; const a = yeni(); _kirikGecis(a); sonuc.yerel = a.kirikLok;
    canliAcik = true; _canliAyarGeldi = false; const b = yeni(); _kirikProjYukle(b); sonuc.ertele = [b.kirikLok === undefined, JSON.stringify(b.kirik)];
    _canliAyarGeldi = true; _kirikProjYukle(b); sonuc.uzak = [b.kirikLok, b.kirik];
    const eski = yeni(), kart = yeni(); window.__kirikKart = { nesne: new Set([eski]), anah: new Set() }; _kirikGecis(eski); _kirikGecis(kart); window.__kirikKart = null;
    sonuc.kart = [eski.kirikLok, kart.kirikLok, kaydetUrun.__kirik === 1];
  } finally { db.lokasyonlar = L0; aktifLok = A0; canliAcik = C0; _canliAyarGeldi = G0; }
  return sonuc; });
const KB = { S: 2, M: 1 };
T('P5 kırık parça: cihazda oluşan lokasyonsuz kayıt → aktif lokasyon', JSON.stringify(kl.yerel) === JSON.stringify({ 'L-a': KB }), kl);
T('P5 eski senkrondan gelen: ayar belgesi gelmeden karar ERTELENİR (izdüşüm aynen), gelince çok lokasyonda "bilinmeyen" kova — aktif mağazaya ATANMAZ',
  kl.ertele[0] === true && kl.ertele[1] === JSON.stringify(KB) && JSON.stringify(kl.uzak[0]) === JSON.stringify({ '': KB }) && kl.uzak[1] === null, kl);
T('P5 ürün kartında YENİ eklenen renk (eski senkron açıkken) → aktif lokasyon; aynı anda eski renk "bilinmeyen"; kaydetUrun sarılı',
  JSON.stringify(kl.kart[0]) === JSON.stringify({ '': KB }) && JSON.stringify(kl.kart[1]) === JSON.stringify({ 'L-a': KB }) && kl.kart[2] === true, kl);
T('Z sayfa hatası yok', HATA.length === 0, HATA);
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
