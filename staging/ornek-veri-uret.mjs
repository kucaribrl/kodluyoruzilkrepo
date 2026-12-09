// IQ Basics — STAGING ÖRNEK İŞLETME VERİSİ üreticisi (sentetik; gerçek müşteri / finans verisi YOK).
// Çıktı: staging/ornek-isletme.json — uygulamanın "Yedek indir" biçimi. Staging uygulamasında Ayarlar → Yedek yükle ile yüklenir, sonra Bulut 2'ye geçilir.
// İskelet uygulamanın kendi seed() çıktısıdır (bütün alanlar doğru biçimde); listeler sentetik içerikle değiştirilir. Ağ kullanılmaz (yalnız localhost).
// Çalıştırma (depo kökünden): node staging/ornek-veri-uret.mjs
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CIKTI = path.join(ROOT, 'staging', 'ornek-isletme.json');
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]); if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : 'text/html' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch(); const c = await br.newContext({ serviceWorkers: 'block' });
await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
const p = await c.newPage(); await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction(() => typeof seed === 'function');
const SEED = await p.evaluate(() => JSON.parse(JSON.stringify(seed()))); await br.close(); srv.close();

export function ornekIsletme(iskelet) {
  const d = JSON.parse(JSON.stringify(iskelet)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  const M1 = 'L-merkez', M2 = 'L-bolge', DA = 'D-ana', DM = 'D-mamul', DS = 'D-sevk';
  const rid = (n) => `r_5a6e${String(n).padStart(4, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const M = 1790000000000;   /* sabit damga: üretim tekrarlanınca aynı dosya */
  d.lokasyonlar = [{ id: M1, ad: 'Merkez Mağaza', tip: 'magaza' }, { id: M2, ad: 'Bölge Mağaza', tip: 'magaza' }, { id: DA, ad: 'Ana Depo', tip: 'depo' }, { id: DM, ad: 'Mamul Depo', tip: 'depo' }, { id: DS, ad: 'Sevk Depo', tip: 'depo' }];
  const lok = (m1, m2, da, dm, ds) => ({ [M1]: m1, [M2]: m2, [DA]: da, [DM]: dm, [DS]: ds });
  const top = (l) => Object.values(l).reduce((a, v) => a + v, 0);
  const renk = (ad, hex, n, l) => ({ ad, hex, barkod: '2990000' + String(n).padStart(6, '0'), rid: rid(n), stok: l[M1], loklar: l });
  d.urunler = [
    { id: 9301, ad: 'Deneme Gömlek', kod: 'DG-01', kat: 'Gömlek', birim: 'seri', seri: 4, bedenler: [{ beden: 'S', adet: 1 }, { beden: 'M', adet: 1 }, { beden: 'L', adet: 1 }, { beden: 'XL', adet: 1 }],
      satis: 100, alis: 55, pb: 'TL', kritik: 2, renkler: [renk('Siyah', '#111111', 1, lok(10, 8, 40, 20, 0)), renk('Beyaz', '#ffffff', 2, lok(6, 6, 30, 10, 0))], _m: M },
    { id: 9302, ad: 'Deneme Tişört', kod: 'DT-01', kat: 'Tişört', birim: 'adet', seri: 1, satis: 100, alis: 45, pb: 'TL', kritik: 5,
      renkler: [renk('Beyaz', '#fafafa', 3, lok(80, 60, 200, 0, 20)), renk('Gri', '#888888', 4, lok(40, 30, 100, 0, 0))], _m: M },
    { id: 9303, ad: 'Deneme Pantolon', kod: 'DP-01', kat: 'Pantolon', birim: 'seri', seri: 3, bedenler: [{ beden: '30', adet: 1 }, { beden: '32', adet: 1 }, { beden: '34', adet: 1 }],
      satis: 150, alis: 80, pb: 'TL', kritik: 1, renkler: [renk('Lacivert', '#1f2a44', 5, lok(5, 4, 25, 0, 0))], _m: M }];
  for (const u of d.urunler) { u.loklar = {}; for (const r of u.renkler) for (const [l, v] of Object.entries(r.loklar)) u.loklar[l] = (u.loklar[l] || 0) + v; u.stok = u.loklar[M1]; }
  d.hammadde = [{ id: 7301, ad: 'Deneme Penye Kumaş', kat: 'Kumaş', birim: 'kg', stok: 200, renkler: [], kritik: 20, alis: 120, pb: 'TL', _m: M }];
  d.cariler = [
    { id: 9101, ad: 'Deneme Müşteri TL', tip: 'musteri', bakiye: 0, lokId: M1, _m: M },
    { id: 9102, ad: 'Deneme Müşteri USD', tip: 'musteri', bakiye: 0, bakiyeUSD: 0, paraTercih: 'USD', lokId: M1, _m: M },
    { id: 9103, ad: 'Deneme Müşteri EUR', tip: 'musteri', bakiye: 0, bakiyeEUR: 0, paraTercih: 'EUR', lokId: M2, _m: M },
    { id: 9104, ad: 'Deneme Portal Müşteri 1', tip: 'musteri', bakiye: 0, lokId: M1, _m: M },
    { id: 9105, ad: 'Deneme Portal Müşteri 2', tip: 'musteri', bakiye: 0, lokId: M2, _m: M },
    { id: 9111, ad: 'Deneme Kumaşçı', tip: 'tedarikci', bakiye: 0, _m: M },
    { id: 9112, ad: 'Deneme İthalatçı (USD)', tip: 'tedarikci', doviz: 'USD', bakiye: 0, bakiyeUSD: 500, _m: M },
    { id: 9121, ad: 'Deneme Kesimci', tip: 'fason', bakiye: 0, _m: M }, { id: 9122, ad: 'Deneme Dikimci', tip: 'fason', bakiye: 0, _m: M }, { id: 9123, ad: 'Deneme Ütücü', tip: 'fason', bakiye: 0, _m: M }];
  d.hesaplar = [
    { id: 9201, ad: 'Merkez Kasa TL', tur: 'nakit', lokId: M1, bakiye: 5000, _m: M }, { id: 9202, ad: 'Merkez Kasa USD', tur: 'nakit', pb: 'USD', lokId: M1, bakiye: 200, _m: M },
    { id: 9203, ad: 'Merkez Kasa EUR', tur: 'nakit', pb: 'EUR', lokId: M1, bakiye: 100, _m: M }, { id: 9204, ad: 'Merkez Banka TL', tur: 'banka', lokId: M1, bakiye: 50000, _m: M },
    { id: 9205, ad: 'Bölge Kasa TL', tur: 'nakit', lokId: M2, bakiye: 3000, _m: M }, { id: 9206, ad: 'Bölge Kasa USD', tur: 'nakit', pb: 'USD', lokId: M2, bakiye: 0, _m: M },
    { id: 9207, ad: 'Bölge Banka TL', tur: 'banka', lokId: M2, bakiye: 20000, _m: M }, { id: 9208, ad: 'Bölge Banka EUR', tur: 'banka', pb: 'EUR', lokId: M2, bakiye: 0, _m: M },
    { id: 9209, ad: 'Ana Banka (merkez, lokasyonsuz)', tur: 'banka', lokId: null, bakiye: 100000, _m: M }];
  d.poslar = [{ id: 'P-merkez', ad: 'Merkez POS', hesapId: 9204, komisyon: 2, valorGun: 1 }, { id: 'P-bolge', ad: 'Bölge POS', hesapId: 9207, komisyon: 1.5, valorGun: 3 }];
  d.firma = 'DENEME TEKSTİL (STAGING)'; d.firmaSlogan = 'Staging deneme işletmesi'; d.firmaAdres = 'Deneme adresi (staging — gerçek değil)'; d.firmaTel = ''; d.firmaWp = ''; d.firmaLogo = ''; d.satici = ''; d.ornek = false; d._tomb = {}; d.pin = ''; d.canliBulut = false; d.senkronOldu = false;
  d.kurUSD = 40; d.kurEUR = 45; d.kurTarih = 0;   /* kur eski: tahsilatta kur AÇIKÇA girilir (K9) */
  d.seq = { ...(d.seq || {}), s: 10000, hr: 10000, c: 9200, u: 9400, cek: 10000, ms: 10000, h: 9300, oh: 10000 };
  d._staging = { tur: 'iq-staging-ornek', surum: 1, not: 'Sentetik deneme verisi — gerçek müşteri / finans verisi içermez' };
  d._kontrol = { stok: Object.fromEntries(d.urunler.flatMap(u => u.renkler.map(r => [u.kod + ' ' + r.ad, top(r.loklar)]))) };
  return d; }

const veri = ornekIsletme(SEED);
fs.writeFileSync(CIKTI, JSON.stringify(veri, null, 1) + '\n');
console.log('yazıldı: ' + path.relative(ROOT, CIKTI) + ' · ' + veri.lokasyonlar.length + ' lokasyon, ' + veri.urunler.length + ' ürün, ' + veri.cariler.length + ' cari, ' + veri.hesaplar.length + ' hesap');
