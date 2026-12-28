// Test 54 — v189 FİNANS VE STOK BÜTÜNLÜĞÜ (gerçek index.html, tek cihaz, yerel kip; bulut yok).
// v188 raporundaki beş sorun, her biri önce HATAYI GÖSTEREN (düzeltmeden önce kırmızı) senaryoyla:
//  Ç  satış iptalinde bağlı çek FİZİKSEL SİLİNMEZ — "iptal" durumunda kalır (geçmiş + finansal iz); iptal çek portföy/toplamlara girmez, üzerinde işlem yapılamaz
//  İ  iade ürünün DOĞRU lokasyonuna: varsayılan satışın lokasyonu (cihazın aktif lokasyonu DEĞİL); başka yerde kabul edilirse satış / kabul lokasyonu ayrı
//     kaydedilir, istenirse satış lokasyonuna AYRI bir transfer oluşur
//  D  dövizli tahsilat / ödeme cari hesabın KENDİ para biriminde: USD cari USD bakiyeden düşer (TL bakiyeye dokunmaz), kur dönüşümü harekete açıkça yazılır
//     (v190: alanlar v190 tahsilat formuna göre — ödeme para birimi = kasanın para birimi, kapatılan borç ayrı, kur yönü "1 B = ? A")
//  P  cari kartından POS tahsilatı: POS'un banka hesabı, komisyonu, valörü ve mağazası (cihazın aktif lokasyonu DEĞİL); tahsilde komisyon düşülür
//  T  teslim edilmiş transferin iptali hedef stoğu denetler: tüketilmişse iptal YAPILMAZ (hiçbir şey değişmez); kontrollü ters transfer oluşturulabilir
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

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
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const bekle = (ms) => new Promise(r => setTimeout(r, ms));
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });

const RS = 'r_54545454-5454-4545-8545-545454545454', RB = 'r_54545455-5454-4545-8545-545454545455';
const P1 = 9541, C1 = 9501, C2 = 9502, CU = 9503, TU = 9504, H1 = 9101, H2 = 9102, HB2 = 9103;
async function sayfa() {
  const c = await br.newContext({ serviceWorkers: 'block' }); await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  const p = await c.newPage(); const HATA = []; p.on('pageerror', e => HATA.push(e.message));
  await p.goto(U + '/'); await p.waitForFunction(() => typeof seed === 'function' && window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam');
  const d = await p.evaluate(() => { const d = seed(); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
    d.lokasyonlar = [{ id: 'L-m1', ad: 'Merkez Mağaza', tip: 'magaza' }, { id: 'L-m2', ad: 'Bölge Mağaza', tip: 'magaza' }, { id: 'D-1', ad: 'Ana Depo', tip: 'depo' }, { id: 'D-2', ad: 'Mamul Depo', tip: 'depo' }, { id: 'D-3', ad: 'Sevk Depo', tip: 'depo' }];
    d.kurUSD = 40; d.kurEUR = 45; d.ornek = false; d.pin = ''; d._tomb = {}; d.kurTarih = Date.now(); return d; });
  Object.assign(d, {
    urunler: [{ id: P1, ad: 'Test Polo', kod: 'TP-54', birim: 'adet', pb: 'TL', alis: 50, satis: 100, kritik: 0, stok: 0,
      renkler: [{ ad: 'Siyah', rid: RS, hex: '#111', barkod: '954101', stok: 0, loklar: { 'L-m1': 10, 'L-m2': 10, 'D-1': 20 } }, { ad: 'Beyaz', rid: RB, hex: '#fff', barkod: '954102', stok: 0, loklar: { 'L-m1': 5 } }] }],
    cariler: [{ id: C1, ad: 'Merkez Müşteri', tip: 'musteri', bakiye: 0, lokId: 'L-m1' }, { id: C2, ad: 'Bölge Müşteri', tip: 'musteri', bakiye: 2000, lokId: 'L-m2' },
      { id: CU, ad: 'Dolar Müşteri', tip: 'musteri', bakiye: 0, bakiyeUSD: 500, doviz: 'USD', lokId: 'L-m1' }, { id: TU, ad: 'Dolar Tedarikçi', tip: 'tedarikci', bakiye: 0, bakiyeUSD: 1000, doviz: 'USD' }],
    hesaplar: [{ id: H1, ad: 'Merkez Nakit Kasa', tur: 'nakit', bakiye: 10000, lokId: 'L-m1' }, { id: H2, ad: 'Bölge Nakit Kasa', tur: 'nakit', bakiye: 1000, lokId: 'L-m2' }, { id: HB2, ad: 'Bölge Banka', tur: 'banka', bakiye: 0, lokId: 'L-m2' }, { id: 9104, ad: 'Bölge Kasa EUR', tur: 'nakit', pb: 'EUR', bakiye: 0, lokId: 'L-m2' }],
    poslar: [{ id: 'P-b', ad: 'Bölge POS', hesapId: HB2, komisyon: 2, valorGun: 10 }],
    seq: { s: 1000, hr: 1000, c: 9600, u: 9600, cek: 1000, ms: 1000, h: 7000 } });
  await p.evaluate(([KEY, v]) => { localStorage.setItem(KEY, v); localStorage.setItem('iq_aktifLok', 'L-m1'); }, [KEY, JSON.stringify(d)]);
  await p.reload(); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && db.urunler.some(u => u.id === 9541));
  await p.evaluate(() => { aktifLok = 'L-m1'; stokProjYukle(); });
  return { c, p, HATA };
}
const onayla = async (p) => { await bekle(120); for (let i = 0; i < 4; i++) { if (await p.locator('#cov.show').count()) { await p.click('#cYes'); await bekle(150); continue; }
  if (await p.locator('#kk-txt').count() && await p.locator('#kk-txt').isVisible()) { await p.fill('#kk-txt', 'SİL'); await p.evaluate(() => (document.querySelectorAll('[data-iptal-neden]').forEach(n => { n.value = 'Test'; }), kritikOnayla())); await bekle(200); continue; } break; } };
const sonToast = (p) => p.evaluate(() => { const t = document.getElementById('toast'); return t ? t.textContent : ''; });
const lok = (p, rid, L) => p.evaluate(([rid, L]) => { const r = db.urunler.find(u => u.id === 9541).renkler.find(x => x.rid === rid); return +((r.loklar || {})[L]) || 0; }, [rid, L]);
const satisYap = (p, { id, lokId, mid, pb = 'TL', kur = 1, adet, odemeler = [] }) => p.evaluate(({ id, lokId, mid, pb, kur, adet, odemeler }) => {
  const m = cari(mid), tutar = adet * 100 / kur;
  const s = { id, tip: 'satis', lokId, mid, mus: m.ad, pb, satisKur: kur, tarih: Date.now(), kalemler: [{ uid: 9541, urun: 'Test Polo', mik: adet, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Siyah', rid: 'r_54545454-5454-4545-8545-545454545454', mik: adet }] }],
    araToplam: tutar, iskonto: 0, vadeFarki: 0, kdv: 0, kdvTutar: 0, tasima: 0, tutar, odenen: odemeler.reduce((a, o) => a + o.tutar, 0), kesik: 0, durum: 'tamam', ekstralar: [], odemeler };
  applySatis(s); db.satislar.push(s); stokProjYukle(); save(); return s.id; }, { id, lokId, mid, pb, kur, adet, odemeler });

// ================= Ç satış iptalinde çek =================
{ const { c, p, HATA } = await sayfa();
  await satisYap(p, { id: 701, lokId: 'L-m1', mid: C1, adet: 3, odemeler: [{ tur: 'Çek', tutar: 300, pb: 'TL', vade: Date.now() + 30 * 86400000 }] });
  const once = await p.evaluate(() => { const s = db.satislar.find(x => x.id === 701); const cid = s.odemeler[0]._cekId; return { cid, cek: JSON.stringify(db.cekler.find(x => x.id === cid)), bak: cari(9501).bakiye, n: db.cekler.length }; });
  await p.evaluate(() => silSatis(701)); await onayla(p);
  const sonra = await p.evaluate((cid) => { const c = db.cekler.find(x => x.id === cid); const s = db.satislar.find(x => x.id === 701);
    return { var: !!c, durum: c && c.durum, iptal: c && c.iptal, tutar: c && c.tutar, neden: c && c.iptalNedeni, n: db.cekler.length, satIptal: s.iptal, bak: cari(9501).bakiye, kayitli: JSON.parse(localStorage.getItem('oztekstil_v2')).cekler.some(x => x.id === cid),
      portfoy: db.cekler.filter(x => x.durum === 'portfoyde').reduce((a, x) => a + x.tutar, 0) }; }, once.cid);
  T('Ç1 satış iptal edildi; bağlı çek SİLİNMEDİ — aynı kimlikle "iptal" durumunda duruyor (tutar, cari, iptal nedeni korunur; kalıcı kayıtta da var)',
    sonra.satIptal === true && sonra.var && sonra.durum === 'iptal' && sonra.iptal === true && sonra.tutar === 300 && /701/.test(sonra.neden || '') && sonra.n === once.n && sonra.kayitli, { once, sonra });
  T('Ç1 iptal çek portföyde / tahsil bekleyenlerde YOK; cari bakiyesi satış öncesine döndü (0)', sonra.portfoy === 0 && Math.abs(sonra.bak) < 1e-9, sonra);
  const kilit = await p.evaluate((cid) => { const b0 = cari(9501).bakiye, n0 = db.cekler.length; try { cekSil(cid); } catch (e) {} try { cekTahsil(cid); } catch (e) {}
    const c = db.cekler.find(x => x.id === cid); return { b0, b1: cari(9501).bakiye, n0, n1: db.cekler.length, durum: c && c.durum, kasa: hesap(9101).bakiye }; }, once.cid);
  await onayla(p);
  const kilit2 = await p.evaluate((cid) => { const c = db.cekler.find(x => x.id === cid); return { var: !!c, durum: c && c.durum, bak: cari(9501).bakiye, kasa: hesap(9101).bakiye }; }, once.cid);
  T('Ç2 iptal çek silinemez / tahsil edilemez — cari ve kasa değişmez (finansal iz korunur)', kilit2.var && kilit2.durum === 'iptal' && Math.abs(kilit2.bak) < 1e-9 && kilit2.kasa === 10000, { kilit, kilit2 });
  await p.evaluate(() => satisGeriAl(701)); await onayla(p);
  const geri = await p.evaluate((cid) => { const s = db.satislar.find(x => x.id === 701); const yeni = s.odemeler[0]._cekId; return { iptal: s.iptal, yeni, eski: (db.cekler.find(x => x.id === cid) || {}).durum, yeniDurum: (db.cekler.find(x => x.id === yeni) || {}).durum, bak: cari(9501).bakiye }; }, once.cid);
  T('Ç3 iptal geri alınınca YENİ çek portföye girer; eski çek "iptal" olarak geçmişte kalır (çift sayım yok)', geri.iptal === false && geri.yeni && geri.yeni !== once.cid && geri.eski === 'iptal' && geri.yeniDurum === 'portfoyde' && Math.abs(geri.bak) < 1e-9, geri);
  T('Ç sayfa hatası yok', HATA.length === 0, HATA);
  await c.close(); }

// ================= İ iade lokasyonu =================
{ const { c, p, HATA } = await sayfa();
  await satisYap(p, { id: 702, lokId: 'L-m1', mid: C1, adet: 4 });
  await p.evaluate(() => { aktifLok = 'L-m2'; stokProjYukle(); });   /* yönetici / başka mağaza cihazı */
  const s0 = { m1: await lok(p, RS, 'L-m1'), m2: await lok(p, RS, 'L-m2') };
  await p.evaluate(() => { iadeAl(702); iadeAdet(0, 'Siyah', 1, 4); iadeAdet(0, 'Siyah', 1, 4); if ($('iade-nakit')) $('iade-nakit').checked = false; iadeKaydet(); }); await onayla(p);
  const s1 = { m1: await lok(p, RS, 'L-m1'), m2: await lok(p, RS, 'L-m2'), r: await p.evaluate(() => { const r = db.satislar.filter(x => x.tip === 'iade').slice(-1)[0]; return r && { lokId: r.lokId, satisLokId: r.satisLokId, kabulLokId: r.kabulLokId }; }) };
  T('İ1 cihaz başka mağazadayken iade: varsayılan kabul = SATIŞIN lokasyonu (L-m1 +2); cihazın lokasyonuna (L-m2) sessiz stok EKLENMEDİ; satış / kabul lokasyonu kayıtta',
    s1.m1 === s0.m1 + 2 && s1.m2 === s0.m2 && s1.r && s1.r.lokId === 'L-m1' && s1.r.satisLokId === 'L-m1' && s1.r.kabulLokId === 'L-m1', { s0, s1 });
  await p.evaluate(() => { iadeAl(702); iadeAdet(0, 'Siyah', 1, 2); if ($('iade-kabul')) $('iade-kabul').value = 'L-m2'; try { iadeCiz(); } catch (e) {} if ($('iade-transfer')) $('iade-transfer').checked = true; if ($('iade-nakit')) $('iade-nakit').checked = false; iadeKaydet(); }); await onayla(p);
  const s2 = { m1: await lok(p, RS, 'L-m1'), m2: await lok(p, RS, 'L-m2'), r: await p.evaluate(() => { const r = db.satislar.filter(x => x.tip === 'iade').slice(-1)[0]; const t = (db.transferler || []).find(x => x.id === r.transferId);
    if (!r) return {}; return { lokId: r.lokId, satisLokId: r.satisLokId, kabulLokId: r.kabulLokId, t: t && { from: t.fromLok, to: t.toLok, durum: t.durum, adet: t.kalemler.reduce((a, k) => a + (+k.adet || 0), 0), iadeId: t.iadeId } }; }) };
  T('İ2 iade başka mağazada (L-m2) kabul edildi + "satış mağazasına gönder": stok önce L-m2\'ye girdi, AYRI transfer L-m2 → L-m1 yolda (1 adet); iade kaydında satış / kabul / transfer ayrı',
    s2.m1 === s1.m1 && s2.m2 === s1.m2 && s2.r.lokId === 'L-m2' && s2.r.satisLokId === 'L-m1' && s2.r.kabulLokId === 'L-m2' && s2.r.t && s2.r.t.from === 'L-m2' && s2.r.t.to === 'L-m1' && s2.r.t.durum === 'yolda' && s2.r.t.adet === 1, { s1, s2 });
  T('İ sayfa hatası yok', HATA.length === 0, HATA);
  await c.close(); }

// ================= D dövizli cari =================
{ const { c, p, HATA } = await sayfa();
  /* v190: ödeme para birimi = seçilen kasanın para birimi; KAPATILAN BORÇ ayrı seçilir; kur "1 B = ? A" (v189'daki "o-pb" alanının yerini aldı) */
  const odeme = (cid, o) => p.evaluate(([cid, o]) => { formOdeme(cid); const set = (id, v) => { const el = $(id); if (el && v !== undefined) { el.value = String(v); el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); } };
    set('o-tur', 'Nakit'); set('o-hesap', o.hesap); set('o-borcpb', o.borcPB); set('o-t', o.tutar); if (o.kur !== undefined) set('o-kur', o.kur); kaydetOdeme(cid);
    const h = db.hareketler.filter(x => x.cariId === cid).slice(-1)[0]; return h && { tutar: h.tutar, pb: h.pb, kur: h.kur, kurYon: h.kurYon, cariPB: h.cariPB, cariTutar: h.cariTutar }; }, [cid, o]);
  const d1h = await odeme(9504, { hesap: 9101, borcPB: 'USD', tutar: 4100, kur: 41 });
  const d1 = await p.evaluate(() => { const c = cari(9504); return { usd: c.bakiyeUSD, tl: c.bakiye, kasa: hesap(9101).bakiye }; });
  T('D1 USD tedarikçiye TL kasadan 4 100 TL (1 USD = 41): USD borç 1 000 → 900 (TL bakiye değişmez), kasa −4 100 TL; hareket ödenen / mahsup / kur / yön açık',
    Math.abs(d1.usd - 900) < 1e-9 && d1.tl === 0 && Math.abs(d1.kasa - 5900) < 1e-9 && d1h && d1h.pb === 'TL' && d1h.tutar === 4100 && d1h.kur === 41 && d1h.kurYon === 'TL/USD' && d1h.cariPB === 'USD' && d1h.cariTutar === 100, { d1, d1h });
  await odeme(9503, { hesap: 9101, borcPB: 'USD', tutar: 4000, kur: 40 });
  const d2 = await p.evaluate(() => { const c = cari(9503); return { usd: c.bakiyeUSD, tl: c.bakiye, kasa: hesap(9101).bakiye }; });
  T('D2 USD müşteriden 4 000 TL (1 USD = 40) → USD borç 500 → 400; TL bakiye YANLIŞLIKLA azalmadı (0); kasa +4 000 TL', Math.abs(d2.usd - 400) < 1e-9 && d2.tl === 0 && Math.abs(d2.kasa - 9900) < 1e-9, d2);
  const d3h = await odeme(9502, { hesap: 9104, borcPB: 'TL', tutar: 10, kur: 45 });
  const d3 = await p.evaluate(() => ({ tl: cari(9502).bakiye, kasa: hesap(9104).bakiye }));
  T('D3 TL müşteriden 10 EUR (EUR kasaya, 1 EUR = 45 TL): TL borç 2 000 → 1 550, EUR kasa +10 EUR; dönüşüm harekette açık',
    Math.abs(d3.tl - 1550) < 1e-9 && Math.abs(d3.kasa - 10) < 1e-9 && d3h && d3h.pb === 'EUR' && d3h.tutar === 10 && d3h.kur === 45 && d3h.cariPB === 'TL' && d3h.cariTutar === 450, { d3, d3h });
  const d4 = await p.evaluate(() => { formOdeme(9502); $('o-t').value = '50'; $('o-tur').value = 'Nakit'; $('o-hesap').value = '9102'; kaydetOdeme(9502); return { tl: cari(9502).bakiye, kasa: hesap(9102).bakiye }; });
  T('D4 yalnız tutar / tür / kasa girilen (varsayılan) TL tahsilat eskisi gibi: 1 550 → 1 500, kasa +50', Math.abs(d4.tl - 1500) < 1e-9 && Math.abs(d4.kasa - 1050) < 1e-9, d4);
  T('D sayfa hatası yok', HATA.length === 0, HATA);
  await c.close(); }

// ================= P POS tahsilatı =================
{ const { c, p, HATA } = await sayfa();
  const p1 = await p.evaluate(() => { aktifLok = 'L-m1'; formOdeme(9502); $('o-t').value = '1000'; $('o-tur').value = 'Kredi Kartı'; try { odemeTurDegis(); } catch (e) {} if ($('o-pos')) $('o-pos').value = 'P-b'; $('o-hesap').value = '9101'; kaydetOdeme(9502);
    const k = db.cekler.filter(x => x.tur === 'kk').slice(-1)[0]; return k && { lokId: k.lokId, posId: k.posId, komisyon: k.komisyon, valorGun: k.valorGun, hesapId: k.hesapId, gun: Math.round((k.vade - Date.now()) / 86400000), id: k.id, bak: cari(9502).bakiye }; });
  T('P1 cari kartından POS tahsilatı (cihaz Merkez\'de, POS Bölge\'nin): kayıt POS\'un mağazasında (L-m2), POS / komisyon %2 / valör 10 gün / POS\'un banka hesabı — seçili nakit kasa DEĞİL',
    p1 && p1.lokId === 'L-m2' && p1.posId === 'P-b' && p1.komisyon === 2 && p1.valorGun === 10 && p1.hesapId === 9103 && p1.gun === 10 && Math.abs(p1.bak - 1000) < 1e-9, p1);
  const p2 = await p.evaluate((id) => { if (id != null) cekTahsil(id); return { banka: hesap(9103).bakiye, nakit: hesap(9101).bakiye }; }, p1 && p1.id);
  T('P2 POS tahsili: Bölge Banka +1 000 − 20 komisyon = 980; Merkez nakit kasa değişmez', p2.banka === 980 && p2.nakit === 10000, p2);
  T('P sayfa hatası yok', HATA.length === 0, HATA);
  await c.close(); }

// ================= T teslim edilmiş transferin iptali =================
{ const { c, p, HATA } = await sayfa();
  const tr = async (from, to, adet) => { await p.evaluate(([from, to, adet]) => { transferForm(); trSatirEkle(9541, 'Test Polo', 'Siyah', adet); $('tr-from').value = from; $('tr-to').value = to; transferKaydet(); }, [from, to, adet]);
    const id = await p.evaluate(() => db.transferler.slice(-1)[0].id); await p.evaluate((id) => transferTeslim(id), id); await onayla(p); return id; };
  const t1 = await tr('D-1', 'L-m1', 3);
  await p.evaluate(() => { const r = db.urunler.find(u => u.id === 9541).renkler[0]; r.loklar['L-m1'] = 1; stokProjYukle(); save(); });   /* hedefte 13 → 1: mal satıldı */
  const o = { d1: await lok(p, RS, 'D-1'), m1: await lok(p, RS, 'L-m1') };
  await p.evaluate((id) => transferIptal(id), t1); await onayla(p);
  const s = { d1: await lok(p, RS, 'D-1'), m1: await lok(p, RS, 'L-m1'), t: await p.evaluate((id) => { const t = db.transferler.find(x => x.id === id); return { durum: t.durum, iptal: !!t.iptal }; }, t1), toast: await sonToast(p) };
  T('T1 teslim edilmiş transfer (3), hedefte yalnız 1 kaldı → iptal YAPILMADI: hedef eksiye düşmedi, kaynak artmadı, transfer "teslim" duruyor, neden bildirildi',
    s.d1 === o.d1 && s.m1 === o.m1 && s.t.durum === 'teslim' && !s.t.iptal && /yetersiz|tüketil|satıl/i.test(s.toast), { o, s });
  const ters = await p.evaluate((id) => { const n0 = db.transferler.length; if (typeof transferTers !== 'function') return { yok: true }; transferTers(id); const t = db.transferler.slice(-1)[0];
    return { yeni: db.transferler.length === n0 + 1, from: t.fromLok, to: t.toLok, durum: t.durum, adet: t.kalemler.reduce((a, k) => a + (+k.adet || 0), 0), tersId: t.tersId, eski: db.transferler.find(x => x.id === id).durum }; }, t1);
  const s2 = { m1: await lok(p, RS, 'L-m1'), d1: await lok(p, RS, 'D-1') };
  T('T2 kontrollü TERS TRANSFER: hedefte kalan 1 adet için L-m1 → D-1 yeni transfer (yolda, asıl transfere bağlı); asıl transfer "teslim" kalır; L-m1 1 → 0',
    ters.yeni && ters.from === 'L-m1' && ters.to === 'D-1' && ters.durum === 'yolda' && ters.adet === 1 && ters.tersId === t1 && ters.eski === 'teslim' && s2.m1 === 0 && s2.d1 === o.d1, { ters, s2 });
  const t3 = await tr('D-1', 'L-m2', 2);
  const o3 = { d1: await lok(p, RS, 'D-1'), m2: await lok(p, RS, 'L-m2') };
  await p.evaluate((id) => transferIptal(id), t3); await onayla(p);
  const s3 = { d1: await lok(p, RS, 'D-1'), m2: await lok(p, RS, 'L-m2'), durum: await p.evaluate((id) => db.transferler.find(x => x.id === id).durum, t3) };
  T('T3 hedef stok YETERLİYKEN teslim edilmiş transfer iptali eskisi gibi: L-m2 −2, D-1 +2, transfer "iptal"', s3.m2 === o3.m2 - 2 && s3.d1 === o3.d1 + 2 && s3.durum === 'iptal', { o3, s3 });
  T('T sayfa hatası yok', HATA.length === 0, HATA);
  await c.close(); }

await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
