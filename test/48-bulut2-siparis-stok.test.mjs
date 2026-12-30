// Test 48 — BULUT 2 · v183 STOK, BEKLEYEN SİPARİŞ, MAĞAZAYA ÖZEL SATIŞ NUMARASI, BEDEN BAZLI STOK.
// Bölüm 1 (saf, tarayıcısız): sunucu denetimli bellek sunucusu = functions/islemUygula ile aynı kurallar ve denetim (stok eksiye düşmez,
//   K9 satış, K10 sipariş, satış numarası). Her reddedilen işlemde sunucuda HİÇBİR şey değişmediği ayrıca doğrulanır.
// Bölüm 2 (GERÇEK index.html, iki cihaz, gerçek düğme/form etkileşimi): satış ekranından kısmi stokla satış → sipariş, tamamen bekleyen sipariş +
//   ön ödeme, depoya mal gelişi (transfer), rezervasyon, ikinci cihazın aynı stoğu satamaması, kısmi / tam teslim, rezervasyon bırakma,
//   iptal, beden bazlı sipariş (3S 10M 2L 5XL → 13 teslim, 7 bekler), beden iadesi, müşteri sipariş geçmişi, eksi stok raporu, satış numarası.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { bellekSunucu } from '../js/bulut2/bellek-sunucu.mjs';
import { kararliJSON, kayitTemizle, ozetle } from '../js/bulut2/cekirdek.mjs';
import { bedenDagit, spDurum } from '../js/bulut2/siparis.mjs';
import { yilAl } from '../js/bulut2/numara.mjs';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 900) : '')); } };
const bekle = (ms) => new Promise(r => setTimeout(r, ms));
const K = (u, v, l) => `u|${u}|${encodeURIComponent(v)}|${encodeURIComponent(l)}`;
const RS = 'r:r_s', RK = 'r:r_k';

// ================= BÖLÜM 1 — saf denetim =================
let S, sira = 0, SAAT = Date.UTC(2026, 5, 15, 9, 0, 0);
const prevH = (L, id) => { const v = S.kayit.get(L + '\u0000' + String(id)); return v && v.j ? ozetle(v.j) : null; };
const sunucuKaydi = (L, id) => { const v = S.kayit.get(L + '\u0000' + String(id)); return v && v.j ? JSON.parse(v.j) : null; };
const kay = (L, r, sil = false) => ({ L, id: String(r.id), j: sil ? null : kararliJSON(kayitTemizle(L, r)), o: prevH(L, r.id) });
const op = (tur, etki, kayitlar, ek = {}) => ({ id: 'op' + (++sira), grup: 'g' + sira, parca: 1, parcaSayisi: 1, surum: 1, kul: 'uid-A', cihaz: ek.cihaz || 'A', tarih: 1790000000000 + sira, aciklama: tur + ' ' + sira, lokId: null,
  etki: Object.fromEntries(Object.entries(etki).filter(([, v]) => v)), anahtarlar: Object.keys(etki).filter(k => etki[k]), kayitlar, skalerler: [], tur, kesik: 0, cariAnahtar: null, kasaAnahtar: null, ...ek });
const gonder = async (o, ist = S.istemci()) => { const n = S.denetimler.length; const r = await ist.uygula(o); return { sonuc: r.sonuc, mesaj: r.mesaj, d: S.denetimler.length > n ? S.denetimler[S.denetimler.length - 1] : {} }; };
const oz = (k) => S.ozet.get(k) || 0;
const anlik = () => JSON.stringify([[...S.ozet.entries()].sort(), [...S.kayit.entries()].sort(), S.islemler.size, [...S.sayac.entries()].sort()]);
async function red(ad, o, ipucu) { const once = anlik(); const r = await gonder(o); const ayni = anlik() === once;
  T(ad, r.sonuc === 'red' && ayni && (!ipucu || new RegExp(ipucu).test((r.mesaj || '') + JSON.stringify(r.d.bulgu || []))), { sonuc: r.sonuc, ayni, mesaj: r.mesaj, bulgu: (r.d.bulgu || []).slice(0, 4) }); return r; }
async function kabul(ad, o, ek = () => true) { const r = await gonder(o); T(ad, r.sonuc === 'tamam' && r.d.sonuc !== 'uyusmaz' && ek(r), { sonuc: r.sonuc, mesaj: r.mesaj, d: { kontrol: r.d.kontrol, bulgu: (r.d.bulgu || []).slice(0, 4), atlanan: r.d.atlanan } }); return r; }
const kr = (v) => Math.round(v * 100), bn = (v) => Math.round(v * 1000);
const URUN = { id: 9201, ad: 'Polo', birim: 'adet', renkler: [{ ad: 'Siyah', rid: 'r_s', loklar: { L1: 5, L2: 3 } }] };
const BEDEN = { id: 9301, ad: 'Seri Gömlek', birim: 'seri', seri: 4, bedenler: [{ beden: 'S', adet: 1 }, { beden: 'M', adet: 1 }, { beden: 'L', adet: 1 }, { beden: 'XL', adet: 1 }],
  renkler: [{ ad: 'Siyah', rid: 'r_k', loklar: { L1: 1 }, kirikLok: { L1: { S: 4, M: 8, L: 2 } } }] };
const ESKI = { id: 9401, ad: 'Eski Ürün', birim: 'adet', loklar: { L1: -3 } };
const CARI = { id: 9001, ad: 'Müşteri A', tip: 'musteri', bakiye: 0 }, CARI2 = { id: 9002, ad: 'Müşteri B', tip: 'musteri', bakiye: 0 };
const KASA = { id: 9101, ad: 'Nakit', lokId: 'L1', bakiye: 0 };
function satis(id, { mid = 9001, lok = 'L1', kalemler, ...ek }) { const ara = kalemler.reduce((a, k) => a + k.mik * k.fiyat, 0);
  return { id, tip: 'satis', lokId: lok, mid, mus: 'M', kalemler, araToplam: ara, iskonto: 0, vadeFarki: 0, kdv: 0, kdvTutar: 0, tasima: 0, tutar: ara, odenen: 0, kesik: 0, pb: 'TL', satisKur: 1, durum: 'tamam', ekstralar: [], odemeler: [], ...ek }; }
const ks = (mik, fiyat = 100) => ({ uid: 9201, urun: 'Polo', mik, birim: 'adet', fiyat, renkler: [{ ad: 'Siyah', rid: 'r_s', mik }] });
const sp = (id, satirlar, ek = {}) => { const o = { id, tip: 'siparis', tur: 'on', onaylar: [], tarih: 1, lokId: 'L1', mid: 9001, mus: 'M', pb: 'TL', satisKur: 1, iskonto: 0, vadeFarki: 0, kdv: 0, onOdeme: 0, teslimler: [], satirlar, ...ek }; o.durum = spDurum(o); return o; };
const ss = (istenen, teslim = 0, rezerve = 0) => ({ uid: 9201, urun: 'Polo', birim: 'adet', fiyat: 100, renk: 'Siyah', rid: 'r_s', istenen, teslim, rezerve });

{ S = bellekSunucu({ sunucuDenetim: true, saat: () => SAAT }); const ist = S.istemci(), ist2 = S.istemci();
  await gonder(op('genel', { [K(9201, RS, 'L1')]: 5000, [K(9201, RS, 'L2')]: 3000, [K(9301, RK, 'L1')]: 1000, [K(9301, RK, 'L1~K:S')]: 4000, [K(9301, RK, 'L1~K:M')]: 8000, [K(9301, RK, 'L1~K:L')]: 2000, 'u|9401|-|L1': -3000 },
    [kay('urunler', URUN), kay('urunler', BEDEN), kay('urunler', ESKI), kay('cariler', CARI), kay('cariler', CARI2), kay('hesaplar', KASA),
      kay('satislar', satis(50, { kalemler: [ks(1)] }))], { aciklama: 'ilk yükleme' }));
  const yil = yilAl(SAAT);
  T('Y0 kırık parça (beden) LOKASYON BAZLI sunucu özetinde ayrı anahtar (L1: S 4, M 8, L 2 parça; seri 1)', oz(K(9301, RK, 'L1~K:S')) === 4000 && oz(K(9301, RK, 'L1~K:M')) === 8000 && oz(K(9301, RK, 'L1')) === 1000);
  T('N0 ilk yüklemedeki ESKİ satış numara almadı (eski satışlara numara verilmez)', !sunucuKaydi('satislar', 50).no, sunucuKaydi('satislar', 50));

  // ---- satış numarası ----
  await kabul(`N1 mağaza L1 ilk satış → M01-${yil}-000001`, op('satis', { 'c|9001|bakiye': kr(100), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', satis(101, { kalemler: [ks(1)] }))]), () => sunucuKaydi('satislar', 101).no === `M01-${yil}-000001`);
  await kabul(`N2 mağaza L2 ilk satış → AYRI seri M02-${yil}-000001`, op('satis', { 'c|9002|bakiye': kr(100), [K(9201, RS, 'L2')]: -bn(1) }, [kay('satislar', satis(102, { mid: 9002, lok: 'L2', kalemler: [ks(1)] }))]), () => sunucuKaydi('satislar', 102).no === `M02-${yil}-000001`);
  const o3 = op('satis', { 'c|9001|bakiye': kr(100), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', satis(103, { kalemler: [ks(1)] }))], { cihaz: 'B' });
  await kabul(`N3 aynı mağaza BAŞKA cihaz → sıradaki M01-${yil}-000002 (çakışma yok)`, o3, () => sunucuKaydi('satislar', 103).no === `M01-${yil}-000002`);
  const sy0 = JSON.stringify([...S.sayac.entries()]); const rt = await ist2.uygula(JSON.parse(JSON.stringify({ ...o3, kayitlar: o3.kayitlar.map(x => ({ ...x, j: kararliJSON(kayitTemizle('satislar', satis(103, { kalemler: [ks(1)] }))) })) })));
  T('N4 aynı işlem tekrar gönderildi → "zaten"; ikinci numara verilmedi, sayaç değişmedi', rt.sonuc === 'zaten' && JSON.stringify([...S.sayac.entries()]) === sy0 && sunucuKaydi('satislar', 103).no === `M01-${yil}-000002`);
  await kabul('N5 iptal edilen satışın numarası KORUNUR', op('satisIptal', { 'c|9001|bakiye': -kr(100), [K(9201, RS, 'L1')]: bn(1) }, [kay('satislar', { ...satis(101, { kalemler: [ks(1)] }), iptal: true })]), () => sunucuKaydi('satislar', 101).no === `M01-${yil}-000001`);
  await kabul(`N5 iptalden sonraki satış iptal edilenin numarasını ALMAZ → M01-${yil}-000003`, op('satis', { 'c|9001|bakiye': kr(100), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', satis(104, { kalemler: [ks(1)] }))]), () => sunucuKaydi('satislar', 104).no === `M01-${yil}-000003`);
  const iade = { id: 105, tip: 'iade', lokId: 'L1', mid: 9001, kaynakId: 104, pb: 'TL', satisKur: 1, kalemler: [{ uid: 9201, urun: 'Polo', mik: 1, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Siyah', mik: 1 }] }], iskonto: 0, kdv: 0, tutar: 100, nakit: false, hesapId: 0, defolu: false };
  await kabul(`N6 iade AYRI iade serisinden → M01-${yil}-I00001`, op('iade', { 'c|9001|bakiye': -kr(100), [K(9201, RS, 'L1')]: bn(1) }, [kay('satislar', iade)]), () => sunucuKaydi('satislar', 105).no === `M01-${yil}-I00001`);
  await kabul('N7 cihaz numarayı görmeden satışı düzeltti (kayıtta no yok) → sunucu numarayı KORUR', op('satisDuzelt', { 'c|9001|bakiye': kr(100), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', satis(103, { kalemler: [ks(2)] }))]), () => sunucuKaydi('satislar', 103).no === `M01-${yil}-000002`);
  SAAT = Date.UTC(2026, 11, 31, 21, 30, 0);   // İstanbul'da 1 Ocak 2027 00:30
  await kabul('N8 yıl değişimi (İstanbul saatiyle 1 Ocak 00:30) → yeni yıl serisi M01-2027-000001', op('satis', { 'c|9001|bakiye': kr(100), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', satis(106, { kalemler: [ks(1)] }))]), () => sunucuKaydi('satislar', 106).no === 'M01-2027-000001');
  await kabul('N9 eski (numarasız) satışın iptali → yine numara verilmez', op('satisIptal', { 'c|9001|bakiye': -kr(100), [K(9201, RS, 'L1')]: bn(1) }, [kay('satislar', { ...satis(50, { kalemler: [ks(1)] }), iptal: true })]), () => !sunucuKaydi('satislar', 50).no);
  const numaralar = [...S.kayit.values()].filter(v => v.L === 'satislar' && v.j).map(v => JSON.parse(v.j).no).filter(Boolean);
  T('N* bütün verilen numaralar benzersiz', new Set(numaralar).size === numaralar.length, numaralar);
  await red('N10 sunucuda satış reddedilirse numara HARCANMAZ (sayaç değişmez)', op('satis', { 'c|9001|bakiye': kr(999), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', satis(107, { kalemler: [ks(1)] }))]));

  // ---- fiziksel stok eksiye düşmez ----
  const L1 = oz(K(9201, RS, 'L1')) / 1000;
  await red(`S1 kullanılabilir ${L1} iken ${L1 + 1} adetlik satış → RED (stok), hiçbir etki yok`, op('satis', { 'c|9001|bakiye': kr((L1 + 1) * 100), [K(9201, RS, 'L1')]: -bn(L1 + 1) }, [kay('satislar', satis(108, { kalemler: [ks(L1 + 1)] }))]), 'stok eksiye');
  await kabul('S2 eksiye düşmüş eski stok (−3) ARTABİLİR: +2 giriş → −1', op('stok', { 'u|9401|-|L1': 2000 }, []), () => oz('u|9401|-|L1') === -1000);
  await red('S3 eksideki stok AZALTILAMAZ (−1 → −2) → RED', op('stok', { 'u|9401|-|L1': -1000 }, []), 'stok eksiye');

  // ---- K10 bekleyen sipariş ----
  const o1 = sp(201, [ss(5)]);
  await kabul('K1 bekleyen sipariş oluştur (5 adet): stok ve cari DEĞİŞMEZ', op('siparis', {}, [kay('musSiparis', o1)]));
  await red('K2 yeni sipariş teslim edilmiş gibi oluşturulamaz', op('siparis', {}, [kay('musSiparis', sp(202, [ss(5, 2)]))]), 'oluşturma');
  const kul = oz(K(9201, RS, 'L1')) / 1000;
  const ONAY = [{ t: 1, kul: 'yonetici', tur: 'onay', satir: 0, adet: kul }]; const o1r = sp(201, [ss(5, 0, kul)], { onaylar: ONAY });
  await kabul(`K3 YÖNETİCİ ONAYLI rezervasyon (${kul} adet, onay geçmişiyle): fiziksel L1 → rezerve kovası L1~R; durum "${o1r.durum}"`, op('siparis', { [K(9201, RS, 'L1')]: -bn(kul), [K(9201, RS, 'L1~R')]: bn(kul) }, [kay('musSiparis', o1r)]),
    () => oz(K(9201, RS, 'L1')) === 0 && oz(K(9201, RS, 'L1~R')) === bn(kul));
  await red('K4 aynı stok İKİNCİ siparişe ayrılamaz (kullanılabilir 0) → RED', op('siparis', { [K(9201, RS, 'L1')]: -bn(1), [K(9201, RS, 'L1~R')]: bn(1) }, [kay('musSiparis', sp(203, [ss(1, 0, 1)]))]), 'stok eksiye');
  await red('K5 siparişsiz rezerve değişikliği → RED', op('siparis', { [K(9201, RS, 'L1~R')]: -bn(1), [K(9201, RS, 'L1')]: bn(1) }, []), 'rezerve');
  await red('K6 kayıttaki durum satırlardan hesaplanana uymuyor → RED', op('siparis', {}, [kay('musSiparis', { ...o1r, durum: 'tamamlandi' })]), 'durum');
  await red('K7 teslim (2 adet) bağlı satış OLMADAN → RED', op('siparis', { [K(9201, RS, 'L1~R')]: -bn(2) }, [kay('musSiparis', sp(201, [ss(5, 2, kul - 2)], { onaylar: ONAY }))]), 'teslim = satış');
  const t1 = satis(204, { kalemler: [ks(2)], siparisId: 201, kaynak: 'siparis' }), o1t = sp(201, [ss(5, 2, kul - 2)], { onaylar: ONAY, teslimler: [{ t: 1, satisId: 204, adet: 2 }] });
  const opT = op('satis', { 'c|9001|bakiye': kr(200), [K(9201, RS, 'L1~R')]: -bn(2) }, [kay('satislar', t1), kay('musSiparis', o1t)]);
  await kabul('K8 kısmi teslim (2 adet, rezerveden): bağlı satış + sipariş tek işlemde; cari yalnız teslim edilen kadar (+200), numara verildi; durum "kismen_teslim"', opT,
    () => oz('c|9001|bakiye') >= 0 && sunucuKaydi('musSiparis', 201).durum === 'kismen_teslim' && /^M01-/.test(sunucuKaydi('satislar', 204).no || '') && oz(K(9201, RS, 'L1~R')) === bn(kul - 2));
  const ry = await S.istemci().uygula(JSON.parse(JSON.stringify(opT)));
  T('K9 aynı teslim işlemi tekrar gönderildi → "zaten" (iki kez sevk edilmez)', ry.sonuc === 'zaten');
  await red('K10 kalandan fazla teslim (istenen 5, önceden 2, şimdi teslim 7 yazılmış) → RED', op('satis', { 'c|9001|bakiye': kr((kul - 2) * 100), [K(9201, RS, 'L1~R')]: -bn(kul - 2) },
    [kay('satislar', satis(205, { kalemler: [ks(kul - 2)], siparisId: 201 })), kay('musSiparis', sp(201, [ss(5, 7, 0)], { onaylar: ONAY }))]), 'K10');
  await red('K11 (v184) normal ön siparişe ödeme yazılamaz (tahsilatsız) → RED', op('tahsilat', {}, [kay('musSiparis', { ...o1t, onOdeme: 300 })]), 'ödeme alınmaz');
  await red('K12 (v184) normal ön siparişe BAĞLI tahsilat bile yapılamaz (ödeme alınmaz; özel üretimde kapora) → RED', op('tahsilat', { 'c|9001|bakiye': -kr(300), 'h|9101|bakiye': kr(300) },
    [kay('musSiparis', { ...o1t, onOdeme: 300 }), kay('hareketler', { id: 'hr1', cariId: 9001, tip: 'tahsilat', tutar: 300, tur: 'Ön ödeme', hesapId: 9101, yon: 'in', siparisId: 201 })], { cariAnahtar: 'c|9001|bakiye', kasaAnahtar: 'h|9101|bakiye' }), 'ödeme alınmaz');
  await red('K13 istenen miktar sonradan değiştirilemez (5 → 9) → RED', op('siparis', {}, [kay('musSiparis', { ...sp(201, [ss(9, 2, kul - 2)], { teslimler: o1t.teslimler, onaylar: ONAY }) })]), 'değişmez');
  const o1i = { ...sp(201, [ss(5, 2, 0)], { teslimler: o1t.teslimler, onaylar: [...ONAY, { t: 2, kul: 'm', tur: 'iptal', satir: 0, adet: kul - 2 }] }), iptal: true, iptalTarih: 9 }; o1i.durum = 'iptal';
  await kabul(`K14 iptal: kalan rezerve (${kul - 2}) satılabilir stoğa döner (geçmişe "iptal" yazılır)`, op('siparis', { [K(9201, RS, 'L1~R')]: -bn(kul - 2), [K(9201, RS, 'L1')]: bn(kul - 2) }, [kay('musSiparis', o1i)]),
    () => oz(K(9201, RS, 'L1~R')) === 0 && oz(K(9201, RS, 'L1')) === bn(kul - 2));
  await red('K15 iptal edilmiş sipariş değiştirilemez (teslim) → RED', op('satis', { 'c|9001|bakiye': kr(100), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', satis(206, { kalemler: [ks(1)], siparisId: 201 })), kay('musSiparis', { ...o1i, satirlar: [ss(5, 3, 0)] })]), 'iptal');
  await red('K16 sipariş kaydı silinemez → RED', op('siparis', {}, [kay('musSiparis', sp(201, []), true)]));

  // ---- beden bazlı (kırık seri) ----
  const dag = bedenDagit({ S: 3, M: 10, L: 2, XL: 5 }, { S: 4, M: 8, L: 2, XL: 0 });
  T('B0 beden dağıtımı: 3S 10M 2L 5XL / stok S4 M8 L2 XL0 → teslim S3 M8 L2 (13), bekler M2 XL5 (7)', JSON.stringify(dag.teslim) === '{"S":3,"M":8,"L":2}' && JSON.stringify(dag.bekleyen) === '{"M":2,"XL":5}', dag);
  const kk = (beden, boz) => ({ uid: 9301, urun: 'Seri Gömlek', mik: Object.values(beden).reduce((a, b) => a + b, 0), birim: 'parça', fiyat: 25, kirik: true, renkler: [{ ad: 'Siyah', rid: 'r_k', beden, ...(boz != null ? { boz } : {}) }] });
  const kB = (b) => K(9301, RK, 'L1~K:' + b);
  await kabul('B1 kırık parça satışı (S3 M8 L2, seri bozulmadan): her beden ayrı düşer', op('satis', { 'c|9001|bakiye': kr(13 * 25), [kB('S')]: -bn(3), [kB('M')]: -bn(8), [kB('L')]: -bn(2) }, [kay('satislar', satis(301, { kalemler: [kk({ S: 3, M: 8, L: 2 }, 0)] }))]),
    () => oz(kB('S')) === 1000 && oz(kB('M')) === 0 && oz(kB('L')) === 0);
  await red('B2 kırık satışta beden farkı yanlış (M düşmemiş) → RED', op('satis', { 'c|9001|bakiye': kr(25), [kB('S')]: -bn(1) }, [kay('satislar', satis(302, { kalemler: [kk({ M: 1 }, 0)] }))]), 'stok');
  await red('B3 olmayan beden parçası satılamaz (XL 0) → RED', op('satis', { 'c|9001|bakiye': kr(25), [kB('XL')]: -bn(1) }, [kay('satislar', satis(303, { kalemler: [kk({ XL: 1 }, 0)] }))]), 'stok eksiye');
  await kabul('B4 tek parça yetmeyince tam seri bozulur (XL 1 → seri −1; S/M/L +1 parça, XL 0)', op('satis', { 'c|9001|bakiye': kr(25), [K(9301, RK, 'L1')]: -bn(1), [kB('S')]: bn(1), [kB('M')]: bn(1), [kB('L')]: bn(1) }, [kay('satislar', satis(304, { kalemler: [kk({ XL: 1 }, 1)] }))]),
    () => oz(K(9301, RK, 'L1')) === 0 && oz(kB('M')) === 1000);
  await kabul('B5 o satışın iptali: XL parçası döner ve bozulan seri yeniden tamamlanır (seri +1, S/M/L −1)', op('satisIptal', { 'c|9001|bakiye': -kr(25), [K(9301, RK, 'L1')]: bn(1), [kB('S')]: -bn(1), [kB('M')]: -bn(1), [kB('L')]: -bn(1) }, [kay('satislar', { ...satis(304, { kalemler: [kk({ XL: 1 }, 1)] }), iptal: true })]),
    () => oz(K(9301, RK, 'L1')) === 1000);
  const bi = { id: 305, tip: 'iade', lokId: 'L1', mid: 9001, kaynakId: 301, pb: 'TL', satisKur: 1, kalemler: [kk({ M: 2 })], iskonto: 0, kdv: 0, tutar: 50, nakit: false, hesapId: 0, defolu: false };
  await kabul('B6 beden bazlı iade (M 2 parça) → kırık M stoğu +2, cari −50', op('iade', { 'c|9001|bakiye': -kr(50), [kB('M')]: bn(2) }, [kay('satislar', bi)]), () => oz(kB('M')) === 2000);
  await red('B7 satılandan fazla beden iadesi (M: 8 satıldı, 2 iade edildi, 7 daha) → RED', op('iade', { 'c|9001|bakiye': -kr(175), [kB('M')]: bn(7) }, [kay('satislar', { ...bi, id: 306, kalemler: [kk({ M: 7 })], tutar: 175 })]), 'fazla iade');
}

// ================= BÖLÜM 2 — GERÇEK uygulama =================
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
console.log('ORTAM: bölüm 2 — gerçek index.html, Node içi SUNUCU DENETİMLİ bellek sunucusu (gerçek Firebase / emülatör DEĞİL)');
const SEED = await (async () => { const c = await br.newContext({ serviceWorkers: 'block' }); await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
  const p = await c.newPage(); await p.goto(U + '/'); await p.waitForFunction(() => typeof seed === 'function'); const v = await p.evaluate(() => JSON.stringify(seed())); await c.close(); return JSON.parse(v); })();
const RID = 'r_d4848484-4848-4484-8484-484848484848', RID2 = 'r_e4848484-4848-4484-8484-484848484848';
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  d.lokasyonlar = [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }, { id: 'L-2', ad: 'İkinci Mağaza', tip: 'magaza' }, { id: 'L-dep', ad: 'Depo', tip: 'depo' }];
  d.urunler = [{ id: 9201, ad: 'Sentetik Polo', kod: 'SNT48', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 5, loklar: { 'L-ana': 5, 'L-2': 0, 'L-dep': 20 },
    renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '8690000000482', rid: RID, stok: 5, loklar: { 'L-ana': 5, 'L-2': 0, 'L-dep': 20 } }], _m: 1790000000000 },
    { id: 9301, ad: 'Sentetik Seri Gömlek', kod: 'SNT49', kat: 'Test', birim: 'seri', seri: 4, satis: 25, alis: 10, pb: 'TL', bedenler: [{ beden: 'S', adet: 1 }, { beden: 'M', adet: 1 }, { beden: 'L', adet: 1 }, { beden: 'XL', adet: 1 }], stok: 0, loklar: { 'L-ana': 0 },
      renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '8690000000499', rid: RID2, stok: 0, loklar: { 'L-ana': 0 }, kirikLok: { 'L-ana': { S: 4, M: 8, L: 2 } } }], _m: 1790000000000 },
    { id: 9401, ad: 'Sentetik Eski Ürün', kod: 'SNT50', kat: 'Test', birim: 'adet', satis: 10, alis: 5, pb: 'TL', stok: -3, loklar: { 'L-ana': -3 }, renkler: [], _m: 1790000000000 }];
  d.cariler = [{ id: 9001, ad: 'Sentetik Müşteri A', tip: 'musteri', bakiye: 0 }, { id: 9002, ad: 'Sentetik Müşteri B', tip: 'musteri', bakiye: 0 }];
  d.hesaplar = [{ id: 9101, ad: 'Nakit Kasa', tur: 'nakit', lokId: 'L-ana', bakiye: 1000 }];
  d.kurUSD = 40; d.ornek = false; d._tomb = {}; d.kurTarih = Date.now(); d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000, ms: 1000, tr: 1000 }; return JSON.stringify(d); }
const SAYFA_ADAPTOR = (kul) => { window.__b2TestKul = kul; window.__b2TestSunucuKipi = true;
  window.__b2TestAdaptor = () => ({ tur: 'kopru',
    uygula: (op) => window.__b2Kopru('uygula', JSON.stringify(op)), varMi: (id) => window.__b2Kopru('varMi', id), bosMu: () => window.__b2Kopru('bosMu'),
    yazimlariBekle: () => window.__b2Kopru('yazimlariBekle'), islemleriOku: () => window.__b2Kopru('islemleriOku'), ozetOku: () => window.__b2Kopru('ozetOku'),
    yenidenOku: (op) => window.__b2Kopru('yenidenOku', JSON.stringify(op)),
    dinle(alanlar, cb, hataCb, bCb) { window.__b2Gelen = cb; window.__b2Baglanti = bCb; window.__b2Kopru('dinle', JSON.stringify(alanlar)); return () => { window.__b2Gelen = null; }; } }); };
let sunucu = bellekSunucu({ sunucuDenetim: true }); const SAYFA_HATA = [];
async function cihaz(ad, { db = null, lok = 'L-ana', no } = {}) {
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
  await h.evaluate(([KEY, v, n, lok]) => { localStorage.clear(); if (v) localStorage.setItem(KEY, v); localStorage.setItem('iq_cihaz_no', String(n)); localStorage.setItem('iq_bulutMimari', '2'); localStorage.setItem('iq_aktifLok', lok); }, [KEY, db, no, lok]); await h.close();
  const p = await c.newPage(); p.__istemci = C.istemci; C.p = p; p.on('pageerror', e => SAYFA_HATA.push(ad + ': ' + e.message));
  await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof bulut2Baslat === 'function', null, { timeout: 20000 });
  await p.evaluate(async () => { bulutKul = { rol: 'admin' }; await bulut2Baslat(); });
  return C; }
const durum = (C) => C.p.evaluate(() => { const d = _b2.m.durum(); return { b: d.bekleyen, r: d.reddedilen, h: d.hatali, hata: d.kuyruk.filter(x => x.hata).map(x => x.hata) }; });
async function sakin(...cs) { for (let i = 0; i < 100; i++) { await bekle(60); let hepsi = true; for (const C of cs) { if ((await durum(C)).b) hepsi = false; } if (hepsi) { await bekle(250); return true; } } return false; }
const so = (k) => sunucu.ozet.get(k) || 0;
const SK = (l) => `u|9201|${encodeURIComponent('r:' + RID)}|${encodeURIComponent(l)}`, BK = (b) => `u|9301|${encodeURIComponent('r:' + RID2)}|${encodeURIComponent('L-ana~K:' + b)}`;
const agKes = async (C) => { C.istemci.agKes(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(false)); };
const agAc = async (C) => { C.istemci.agAc(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(true)); };
const ov = (C) => C.p.evaluate(() => (document.getElementById('ov') || {}).innerText || '');
const sonSp = (C) => C.p.evaluate(() => JSON.parse(JSON.stringify((db.musSiparis || []).slice(-1)[0] || null)));
async function ekrandanSatis(C, { mus, urun, adet, odeme = [] }) { const p = C.p;
  await p.evaluate(() => { db.satisTaslak = null; formSatis(); }); await p.waitForSelector('#s-mus-in');
  await p.fill('#s-mus-in', mus); await p.dispatchEvent('#s-mus-in', 'input'); await p.click(`#s-mus-list .acitem:has-text("${mus}")`);
  await p.fill('#s-urun-in', urun); await p.dispatchEvent('#s-urun-in', 'input'); if (await p.locator('#s-urun-list .acitem').count()) await p.click('#s-urun-list .acitem >> nth=0');
  await p.waitForSelector('#rq-0'); const rTxt = await p.locator('#s-renkler .renksel >> nth=0').innerText(); await p.fill('#rq-0', String(adet)); await p.click('#s-renkler button:has-text("Sepete")'); if (await p.evaluate(() => document.getElementById('cov').classList.contains('show'))) await p.click('#cYes'); /* v285: stok yetmiyorsa sepete eklerken de sorulur */
  for (let i = 0; i < odeme.length; i++) { const satir = p.locator('#s-odeme-list .odrow').nth(i); await satir.locator('.odt').fill(String(odeme[i])); await satir.locator('.odt').dispatchEvent('input'); }
  return rTxt; }
const tamamla = async (C) => { await C.p.click('#ov button:has-text("Satışı Tamamla")'); await bekle(150); const onay = await C.p.locator('#cov.show').count() ? await C.p.evaluate(() => $('cMsg').textContent) : null; if (onay) await C.p.click('#cYes'); await bekle(300); return onay; };
const satisNo = (C, id) => C.p.evaluate((id) => (db.satislar.find(s => s.id === id) || {}).no || null, id);

{ const A = await cihaz('A', { db: veri(), no: 11 }); await sakin(A); const B = await cihaz('B', { no: 22 }); await sakin(A, B); await bekle(300);
  // E1 yeterli stokla satış → kesin mağaza numarası (önce "geçici")
  await agKes(A); const rTxt = await ekrandanSatis(A, { mus: 'Sentetik Müşteri A', urun: 'Sentetik Polo', adet: 1 }); await tamamla(A);
  const s1 = await A.p.evaluate(() => JSON.parse(JSON.stringify(db.satislar.slice(-1)[0])));
  const gecici = await A.p.evaluate((id) => satisNoHTML(db.satislar.find(s => s.id === id)), s1.id);
  T('E1 satış ekranı kullanılabilir stoğu gösteriyor; çevrimdışı satış "geçici" numarayla görünür (kesin numara gibi DEĞİL)', /kullanılabilir 5/.test(rTxt) && /geçici/.test(gecici) && !s1.no, { rTxt, gecici });
  await agAc(A); await sakin(A, B); await bekle(300);
  const no1 = await satisNo(A, s1.id);
  T('E1 bağlanınca sunucu mağazaya özel KESİN numarayı verdi (M01-…-000001) ve iki cihaz da gördü', /^M01-\d{4}-000001$/.test(no1 || '') && await satisNo(B, s1.id) === no1, no1);
  /* v279: öbür depodan isteme burada kapalı (konu: hiçbir yerde olmayan mal); o akış test 113 / 122'de */ for (const c of [A, B]) await c.p.evaluate(() => { digerDepolar = () => []; });
  // E2 kısmi stok: 6 istenir, 4 kullanılabilir → onay penceresi → 4 satış + 2 bekleyen sipariş
  const c0 = so('c|9001|bakiye');
  await ekrandanSatis(A, { mus: 'Sentetik Müşteri A', urun: 'Sentetik Polo', adet: 6 }); const onay2 = await tamamla(A); await sakin(A, B);
  const sp2 = await sonSp(A), s2 = await A.p.evaluate(() => JSON.parse(JSON.stringify(db.satislar.slice(-1)[0])));
  T('E2 kısmi stok: onay penceresi eksik kısmı söyledi; 4 adet SATIŞ (borç 400), 2 adet BEKLEYEN SİPARİŞ (stoktan düşmedi, borç yok); stok 0, eksiye düşmedi',
    /BEKLEYEN SİPARİŞE/.test(onay2 || '') && s2.kalemler[0].mik === 4 && sp2 && sp2.satirlar[0].istenen === 2 && sp2.durum === 'bekliyor' && so('c|9001|bakiye') - c0 === 40000 && so(SK('L-ana')) === 0, { onay2, sp2, c: so('c|9001|bakiye') - c0 });
  // E3 stok yok: NORMAL ön sipariş — ödeme girilirse kaydedilmez (v184: normal ön siparişte ödeme alınmaz), ödemesiz → yalnız sipariş
  const cB = so('c|9002|bakiye'), h0 = so('h|9101|bakiye'), nSp = (await B.p.evaluate(() => (db.musSiparis || []).length));
  await ekrandanSatis(B, { mus: 'Sentetik Müşteri B', urun: 'Sentetik Polo', adet: 3, odeme: [100] }); await tamamla(B); const t3 = await B.p.evaluate(() => $('toast').textContent);
  T('E3 stok yokken ÖDEMELİ ön sipariş KAYDEDİLMEDİ ("normal ön siparişte ödeme alınmaz")', /ödeme alınmaz/.test(t3) && await B.p.evaluate(() => (db.musSiparis || []).length) === nSp, t3);
  await B.p.evaluate(() => { try { closeM(); } catch (e) { /* kapalı */ } });
  await ekrandanSatis(B, { mus: 'Sentetik Müşteri B', urun: 'Sentetik Polo', adet: 3 }); const onay3 = await tamamla(B); await sakin(A, B);
  const sp3 = await sonSp(B);
  T('E3 ödemesiz: yalnız ön sipariş (3 adet bekliyor, tür "on"); kasa ve cari DEĞİŞMEDİ, satış YOK', /Hiç stok yok/.test(onay3 || '') && sp3 && sp3.tur === 'on' && sp3.satirlar[0].istenen === 3 && !sp3.onOdeme
    && so('h|9101|bakiye') === h0 && so('c|9002|bakiye') === cB, { onay3, sp3 });
  // E4 depoya mal geldi (transfer L-dep → L-ana, gerçek transfer formu) → sipariş "şimdi karşılanabilir" gösterir → rezerve et
  await A.p.evaluate(() => { transferForm(); trSatirEkle(9201, 'Sentetik Polo', 'Siyah', 4); $('tr-from').value = 'L-dep'; $('tr-to').value = 'L-ana'; transferKaydet(); }); await sakin(A, B);
  const tid = await A.p.evaluate(() => db.transferler.slice(-1)[0].id); await A.p.evaluate((id) => transferTeslim(id), tid); await sakin(A, B);
  await B.p.evaluate((id) => spDetay(id), sp3.id); const d4 = await ov(B);
  T('E4 depodan 4 adet geldi: siparişte "şimdi karşılanabilir 3" görünür', so(SK('L-ana')) === 4000 && /karşılanabilir 3/.test(d4), { st: so(SK('L-ana')), d4: d4.slice(0, 300) });
  await B.p.click('#ov button:has-text("Onayla ve ayır")'); await sakin(A, B);
  const sp4 = await B.p.evaluate((id) => JSON.parse(JSON.stringify(db.musSiparis.find(o => o.id === id))), sp3.id);
  T('E4 yöneticinin "Onayla ve ayır" düğmesi: 3 adet siparişe ayrıldı (durum hazır), satılabilir stok 1, rezerve 3', sp4.satirlar[0].rezerve === 3 && sp4.durum === 'hazir' && so(SK('L-ana')) === 1000 && so(SK('L-ana~R')) === 3000, { sp4, st: so(SK('L-ana')) });
  // E5 öteki cihaz aynı stoğu satamaz: kullanılabilir 1 → 3 istenen satışta 1 satış + 2 sipariş
  await ekrandanSatis(A, { mus: 'Sentetik Müşteri A', urun: 'Sentetik Polo', adet: 3 }); await tamamla(A); await sakin(A, B);
  T('E5 rezerve stok başka müşteriye satılamadı: A yalnız 1 adet sattı, 2 adet siparişe gitti; rezerve 3 dokunulmadı', so(SK('L-ana')) === 0 && so(SK('L-ana~R')) === 3000 && (await sonSp(A)).satirlar[0].istenen === 2);
  // E6 kısmi teslim (formdan 2), sonra kalan (1) → tamamlandı; borç teslim edilen kadar, ön ödeme düşülmüş
  const cB1 = so('c|9002|bakiye');
  await B.p.evaluate((id) => spTeslimForm(id), sp3.id); await B.p.fill('#sp-t-0', '2'); await B.p.click('#ov button:has-text("Teslim Et")'); await sakin(A, B);
  const sp6 = await B.p.evaluate((id) => JSON.parse(JSON.stringify(db.musSiparis.find(o => o.id === id))), sp3.id);
  const t6 = await B.p.evaluate((id) => JSON.parse(JSON.stringify(db.satislar.filter(s => s.siparisId === id).slice(-1)[0])), sp3.id);
  T('E6 kısmi teslim 2: bağlı satış (2 × 100) yazıldı, müşteri borcu yalnız teslim kadar +200, rezerve 3 → 1, durum kısmen teslim, satışa numara verildi',
    t6 && t6.kalemler[0].mik === 2 && so('c|9002|bakiye') - cB1 === 20000 && sp6.satirlar[0].rezerve === 1 && sp6.durum === 'kismen_teslim' && /^M01-/.test(await satisNo(B, t6.id) || ''), { sp6, c: so('c|9002|bakiye') });
  await B.p.evaluate((id) => spTeslimForm(id), sp3.id); await B.p.click('#ov button:has-text("Teslim Et")'); await sakin(A, B);
  const sp6b = await B.p.evaluate((id) => JSON.parse(JSON.stringify(db.musSiparis.find(o => o.id === id))), sp3.id);
  T('E6 kalan 1 teslim → sipariş TAMAMLANDI; rezerve 0', sp6b.durum === 'tamamlandi' && sp6b.satirlar[0].teslim === 3 && so(SK('L-ana~R')) === 0, sp6b);
  T('E6 iki teslim için İKİ ayrı satış ve iki farklı numara; teslimler siparişte izlenir', sp6b.teslimler.length === 2 && new Set(await Promise.all(sp6b.teslimler.map(t => satisNo(B, t.satisId)))).size === 2);
  // E7 rezervasyon bırak + sipariş iptal (E2'nin siparişi)
  await A.p.evaluate(() => { transferForm(); trSatirEkle(9201, 'Sentetik Polo', 'Siyah', 2); $('tr-from').value = 'L-dep'; $('tr-to').value = 'L-ana'; transferKaydet(); }); await sakin(A, B);
  await A.p.evaluate((id) => transferTeslim(id), await A.p.evaluate(() => db.transferler.slice(-1)[0].id)); await sakin(A, B);
  await A.p.evaluate((id) => spDetay(id), sp2.id); await A.p.click('#ov button:has-text("Onayla ve ayır")'); await sakin(A, B);
  await A.p.click('#ov button:has-text("Onayı geri al")'); await sakin(A, B);
  T('E7 rezervasyon bırakıldı: stok satılabilir kovaya döndü (rezerve 0, kullanılabilir 2)', so(SK('L-ana~R')) === 0 && so(SK('L-ana')) === 2000);
  await A.p.click('#ov button:has-text("Siparişi iptal et")'); await A.p.fill('#cEk [data-iptal-neden]', 'Test'); await A.p.click('#cYes'); await sakin(A, B);
  T('E7 sipariş iptal edildi (durum iptal), stok ve cari değişmedi', (await A.p.evaluate((id) => db.musSiparis.find(o => o.id === id).durum, sp2.id)) === 'iptal' && so(SK('L-ana')) === 2000);
  // E8 beden bazlı sipariş: 3S 10M 2L 5XL, stok S4 M8 L2 XL0 → 13 teslim, 7 bekler
  await A.p.evaluate(() => spYeniForm()); await A.p.selectOption('#spn-m', '9001'); await A.p.selectOption('#spn-u', '9301'); await A.p.dispatchEvent('#spn-u', 'change');
  for (const [b, q] of [['S', 3], ['M', 10], ['L', 2], ['XL', 5]]) await A.p.fill(`#spn-b-${b}`, String(q));
  await A.p.click('#ov button:has-text("Satıra ekle")'); await A.p.check('#spn-teslim'); await A.p.click('#ov button:has-text("Siparişi Kaydet")'); await sakin(A, B);
  const sp8 = await sonSp(A); const t8 = await A.p.evaluate((id) => JSON.parse(JSON.stringify(db.satislar.filter(s => s.siparisId === id).slice(-1)[0] || null)), sp8.id);
  const bek8 = Object.fromEntries(sp8.satirlar.map(x => [x.beden, x.istenen - x.teslim]));
  T('E8 beden bazlı sipariş: S3 M8 L2 teslim (13 parça satış), bekleyen M2 XL5 (7); her beden ayrı düşer, hiçbiri eksiye inmez',
    t8 && t8.kalemler[0].mik === 13 && ['S', 'M', 'L', 'XL'].map(b => t8.kalemler[0].renkler[0].beden[b] || 0).join() === '3,8,2,0' && bek8.M === 2 && bek8.XL === 5 && bek8.S === 0 && bek8.L === 0
    && so(BK('S')) === 1000 && so(BK('M')) === 0 && so(BK('L')) === 0 && !(so(BK('XL')) < 0), { t8: t8 && t8.kalemler, bek8 });
  // E9 beden bazlı iade (M 2 parça) — gerçek iade ekranı
  await A.p.evaluate((id) => iadeAl(id), t8.id); await A.p.waitForSelector('#iade-list');
  const mSat = A.p.locator('#iade-list .exrow:has-text("· M")'); await mSat.locator('button:has-text("+")').click(); await mSat.locator('button:has-text("+")').click();
  await A.p.click('#ov button:has-text("İadeyi Onayla")'); await bekle(250); await sakin(A, B);
  const i9 = await A.p.evaluate(() => JSON.parse(JSON.stringify(db.satislar.filter(s => s.tip === 'iade').slice(-1)[0])));
  T('E9 beden bazlı iade (M × 2): kırık M stoğu +2, iade kaydı beden beden, sunucu kabul etti, iade numarası I serisinden', i9 && JSON.stringify(i9.kalemler[0].renkler[0].beden) === '{"M":2}' && so(BK('M')) === 2000 && /-I\d{5}$/.test(await satisNo(A, i9.id) || ''), { i9: i9 && i9.kalemler, m: so(BK('M')) });
  // E10 müşteri sipariş geçmişi + eksi stok raporu
  const gec = await A.p.evaluate(() => musKartAlt(9001)); const ek = await A.p.evaluate(() => { eksiStokRaporu(); return (document.getElementById('ov') || {}).innerText || ''; });
  T('E10 müşteri kartında sipariş geçmişi; eksi stok raporu eski eksi stoğu (−3) SİLMEDEN listeler', /Siparişler \(\d+\)/.test(gec) && /Sentetik Eski Ürün/.test(ek) && /-3/.test(ek) && so('u|9401|-|L-ana') === -3000, ek.slice(0, 200));
  const red = (await durum(A)).r + (await durum(B)).r;
  T('E* hiçbir ekran akışı sunucuda reddedilmedi; iki cihaz aynı stokta', red === 0 && await A.p.evaluate(() => db.urunler[0].renkler[0].loklar['L-ana']) === await B.p.evaluate(() => db.urunler[0].renkler[0].loklar['L-ana']), { red });
  // ---- maliyet: işlem başına Firestore yazımı (işlem + özet + kayıt + ayar; sunucu kipinde + denetim + numara sayaçları) ve sunucu okuması ----
  const tur = (o) => /Sipariş teslimi/.test(o.aciklama) ? 'sipariş teslimi' : /Rezervasyon/.test(o.aciklama) ? 'rezervasyon' : /[Öö]n sipariş|Yeni sipariş|Özel üretim/.test(o.aciklama) ? 'sipariş oluşturma' : o.tur === 'iade' ? 'iade' : o.tur === 'satis' ? 'satış' : null;
  const olc = {}; for (const o of [...A.ops, ...B.ops]) { const t = tur(o); if (!t || (o.parcaSayisi || 1) > 1) continue; const satis = o.kayitlar.filter(x => x.L === 'satislar').length;
    const yaz = 1 + o.anahtarlar.length + o.kayitlar.length + o.skalerler.length + 1 + (satis ? 2 : 0);
    const oku = 2 + o.kayitlar.length + new Set(o.kayitlar.flatMap(x => { try { const r = JSON.parse(x.j || 'null'); return r ? [...(r.kalemler || []), ...(r.satirlar || [])].map(k => 'u' + k.uid).concat(r.mid != null ? ['c' + r.mid] : []) : []; } catch (e) { return []; } })).size
      + o.anahtarlar.filter(k => k[0] === 'h').length + o.anahtarlar.filter(k => k[0] === 'u' && o.etki[k] < 0).length + (satis ? 2 : 0);
    const e = olc[t] || (olc[t] = { n: 0, yaz: 0, oku: 0, kb: 0 }); e.n++; e.yaz = Math.max(e.yaz, yaz); e.oku = Math.max(e.oku, oku); e.kb = Math.max(e.kb, JSON.stringify(o).length / 1024); }
  for (const [t, e] of Object.entries(olc)) console.log(`BİLGİ ${t}: ${e.n} işlem · en çok ${e.yaz} belge yazımı, ${e.oku} sunucu okuması, ${e.kb.toFixed(1)} KB (bütün ürünleri / satışları / hareketleri TARAMAZ)`);
  T('P1 sipariş akışlarının hiçbiri işlem başına 25 yazımı / 40 okumayı aşmıyor (veri büyüdükçe artmaz: yalnız değişen satır ve anahtarlar)', Object.values(olc).every(e => e.yaz <= 25 && e.oku <= 40) && Object.keys(olc).length >= 5, olc);
  T('Z hiçbir cihazda sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 6));
  for (const C of [A, B]) { C.istemci.kapat(); await C.ctx.close().catch(() => {}); }
}
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
