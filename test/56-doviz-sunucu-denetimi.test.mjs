// Test 56 — v190 ÇOKLU PARA BİRİMİ · SUNUCU TARAFI (js/bulut2/doviz.mjs + denetim.mjs K2 / K14 + bellek sunucusu = functions/islemUygula denetimi).
// P  uygulamanın (index.html) mahsup / kur yönü / alan tanımı sunucununkiyle BİREBİR (2 000 rastgele girdi; tamsayı, yarım yukarı)
// K  K14: sahte mahsup tutarı, ters kur yönü, sınır dışı (ters) kur, sıfır kur, geçersiz para birimi → bulgu; doğru mahsup → bulgusuz
// S  sunucu denetimli bellek sunucusu: doğru farklı para birimi mahsubu (yönetici) KABUL; aynı işlem tekrar → "zaten" (iki kez uygulanmaz);
//    hareketle uyuşmayan cari / kasa farkı ya da sahte mahsup → RED ve sunucuda HİÇBİR şey değişmez (cari düşüp kasa oluşmaması, ya da tersi imkânsız)
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { mahsupHesapla, kurCifti, pbAlan, hareketDovizDenetle } from '../js/bulut2/doviz.mjs';
import { denetle } from '../js/bulut2/denetim.mjs';
import { bellekSunucu } from '../js/bulut2/bellek-sunucu.mjs';
import { kararliJSON, kayitTemizle, ozetle } from '../js/bulut2/cekirdek.mjs';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]); if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : 'text/html' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch(); const c = await br.newContext({ serviceWorkers: 'block' }); await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
const p = await c.newPage(); const HATA = []; p.on('pageerror', e => HATA.push(e.message));
await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof mahsupHesapla === 'function');

// ---------- P parite ----------
let tohum = 190; const rnd = () => { tohum = (tohum * 1103515245 + 12345) % 2147483648; return tohum / 2147483648; };
const PBS = ['TL', 'USD', 'EUR'];
const girdi = Array.from({ length: 2000 }, () => { const o = PBS[Math.floor(rnd() * 3)], b = PBS[Math.floor(rnd() * 3)]; const cf = kurCifti(o, b);
  const kur = !cf ? 1 : cf.A === 'TL' ? Math.round((20 + rnd() * 40) * 1e6) / 1e6 : Math.round((0.8 + rnd() * 0.5) * 1e6) / 1e6; return [o, b, Math.round(rnd() * 5000000) / 100, kur]; });
const uyg = await p.evaluate((g) => g.map(([o, b, t, k]) => mahsupHesapla(o, b, t, k)), girdi), sun = girdi.map(([o, b, t, k]) => mahsupHesapla(o, b, t, k));
T('P1 mahsup: uygulama ↔ sunucu 2 000 rastgele girdide BİREBİR (tamsayı alt birim, yarım yukarı, kur 6 ondalık)', JSON.stringify(uyg) === JSON.stringify(sun), { i: uyg.findIndex((x, i) => JSON.stringify(x) !== JSON.stringify(sun[i])) });
const alan = await p.evaluate(() => [['TL', 'USD'], ['USD', 'TL'], ['EUR', 'USD'], ['USD', 'EUR'], ['TL', 'TL']].map(([a, b]) => [kurCifti(a, b), pbAlan(a)]));
T('P2 kur yönü ve bakiye alanı aynı: TL içeren çiftte TL/döviz, USD↔EUR\'da USD/EUR; TL → bakiye, USD → bakiyeUSD',
  JSON.stringify(alan) === JSON.stringify([['TL', 'USD'], ['USD', 'TL'], ['EUR', 'USD'], ['USD', 'EUR'], ['TL', 'TL']].map(([a, b]) => [kurCifti(a, b), pbAlan(a)])) && kurCifti('TL', 'USD').A === 'TL' && kurCifti('EUR', 'USD').B === 'EUR');
T('P3 örnekler: 16 800 TL ÷ 42 = 400 USD; 10 EUR × 45 = 450 TL; 108 USD ÷ 1,08 = 100 EUR; 100 EUR × 1,08 = 108 USD; 100,01 TL ÷ 33,333333 = 3,00 USD',
  mahsupHesapla('TL', 'USD', 16800, 42).mahsupK === 40000 && mahsupHesapla('EUR', 'TL', 10, 45).mahsupK === 45000 && mahsupHesapla('USD', 'EUR', 108, 1.08).mahsupK === 10000 && mahsupHesapla('EUR', 'USD', 100, 1.08).mahsupK === 10800
  && mahsupHesapla('TL', 'USD', 100.01, 33.333333).mahsupK === 300);

// ---------- K K14 ----------
const H = (ek) => ({ id: 7001, sema: 2, tip: 'tahsilat', cariId: 9001, tutar: 16800, pb: 'TL', cariPB: 'USD', cariTutar: 400, kur: 42, kurYon: 'TL/USD', kurKaynak: 'manuel', kesik: 0, hesapId: 9101, yon: 'in', tarih: 1, ...ek });
const vakalar = { dogru: H({}), sahteTutar: H({ cariTutar: 450 }), tersYon: H({ kurYon: 'USD/TL' }), tersKur: H({ kur: 1 / 42, cariTutar: 705600 }), sifirKur: H({ kur: 0 }), gecersizPB: H({ cariPB: 'GBP' }), ayniPBkur: H({ cariPB: 'TL', cariTutar: 16800, kurYon: 'TL/USD' }),
  ucOndalik: H({ tutar: 16800.005 }) };
const kb = Object.fromEntries(Object.entries(vakalar).map(([k, h]) => [k, hareketDovizDenetle(h)]));
T('K1 doğru mahsup (16 800 TL ÷ 42 = 400 USD) bulgusuz', kb.dogru.length === 0, kb.dogru);
T('K2 sahte mahsup tutarı, ters kur yönü, ters (sınır dışı) kur, sıfır kur, geçersiz para birimi, aynı para biriminde kur yönü, 3 ondalık → HER BİRİ bulgu',
  ['sahteTutar', 'tersYon', 'tersKur', 'sifirKur', 'gecersizPB', 'ayniPBkur', 'ucOndalik'].every(k => kb[k].length > 0), kb);

// ---------- S sunucu denetimli bellek sunucusu ----------
const S = bellekSunucu({ sunucuDenetim: true }); let sira = 0;
const prevH = (L, id) => { const v = S.kayit.get(L + '\u0000' + String(id)); return v && v.j ? ozetle(v.j) : null; };
const kay = (L, r) => ({ L, id: String(r.id), j: kararliJSON(kayitTemizle(L, r)), o: prevH(L, r.id) });
const op = (tur, etki, kayitlar, ek = {}) => ({ id: 'op' + (++sira), grup: 'g' + sira, parca: 1, parcaSayisi: 1, surum: 1, kul: 'uid-A', cihaz: 'A', tarih: 1790000000000 + sira, aciklama: tur + ' ' + sira, lokId: null,
  etki: Object.fromEntries(Object.entries(etki).filter(([, v]) => v)), anahtarlar: Object.keys(etki).filter(k => etki[k]), kayitlar, skalerler: [], tur, kesik: 0, cariAnahtar: null, kasaAnahtar: null, ...ek });
const ist = S.istemci(); const oz = (k) => S.ozet.get(k) || 0; const anlik = () => JSON.stringify([...S.ozet.entries()].sort());
await ist.uygula(op('genel', { 'c|9001|bakiyeUSD': 100000, 'h|9101|bakiye': 1000000 }, [kay('cariler', { id: 9001, ad: 'Sentetik Müşteri', tip: 'musteri' }), kay('hesaplar', { id: 9101, ad: 'Kasa TL', tur: 'nakit', lokId: 'L-ana' })], { aciklama: 'ilk yükleme' }));
const tahsilatOp = (h, etki) => op('tahsilat', etki, [kay('hareketler', h)], { cariAnahtar: 'c|9001|bakiyeUSD', kasaAnahtar: 'h|9101|bakiye', kesik: 0 });
const o1 = tahsilatOp(H({ id: 7101 }), { 'c|9001|bakiyeUSD': -40000, 'h|9101|bakiye': 1680000 });
const r1 = await ist.uygula(o1), d1 = S.denetimler.slice(-1)[0];
T('S1 yönetici: 16 800 TL ile 400 USD mahsup → KABUL; K14 + K1 + K2 denetlendi; USD borç 1 000 → 600, TL kasa +16 800', r1.sonuc === 'tamam' && d1.sonuc === 'tamam' && d1.kontrol.includes('K14 döviz mahsubu') && d1.kontrol.some(k => /K2 cari/.test(k)) && oz('c|9001|bakiyeUSD') === 60000 && oz('h|9101|bakiye') === 2680000, { r1, d: d1 && { k: d1.kontrol, b: d1.bulgu } });
const r1b = await S.istemci().uygula(JSON.parse(JSON.stringify(o1)));
T('S2 aynı tahsilat İKİNCİ kez gönderildi → "zaten"; bakiye iki kez düşmedi (600 USD)', r1b.sonuc === 'zaten' && oz('c|9001|bakiyeUSD') === 60000, r1b);
for (const [ad, h, etki] of [
  ['S3 sahte mahsup (16 800 TL → 450 USD yazılmış)', H({ id: 7102, cariTutar: 450 }), { 'c|9001|bakiyeUSD': -45000, 'h|9101|bakiye': 1680000 }],
  ['S4 cari düştü ama KASA hareketi yok (kasa farkı 0)', H({ id: 7103 }), { 'c|9001|bakiyeUSD': -40000 }],
  ['S5 kasa arttı ama CARİ düşmedi', H({ id: 7104 }), { 'h|9101|bakiye': 1680000 }],
  ['S6 YANLIŞ para biriminde mahsup (USD borcu yerine TL bakiyeden düşülmüş)', H({ id: 7105 }), { 'c|9001|bakiye': -40000, 'h|9101|bakiye': 1680000 }],
  ['S7 ters kur (1/42) ile şişirilmiş mahsup', H({ id: 7106, kur: 1 / 42, cariTutar: 705600 }), { 'c|9001|bakiyeUSD': -70560000, 'h|9101|bakiye': 1680000 }]]) {
  const once = anlik(); const r = await S.istemci().uygula(tahsilatOp(h, etki));
  T(ad + ' → RED, sunucuda hiçbir bakiye değişmedi', r.sonuc === 'red' && anlik() === once, { r: r.sonuc, m: r.mesaj }); }
T('Z sayfa hatası yok', HATA.length === 0, HATA);
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
