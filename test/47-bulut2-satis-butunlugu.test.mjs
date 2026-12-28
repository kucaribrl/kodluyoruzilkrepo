// Test 47 — BULUT 2 · SATIŞ BÜTÜNLÜĞÜ (güvenilir sunucu denetimi K9, js/bulut2/satis.mjs).
// Bölüm 1 (saf, tarayıcısız): sunucu denetimli bellek sunucusu (functions/islemUygula ile aynı denetim: kayıtların ÖNCEKİ hali, kaynak satış,
//   öteki iadeler, cihazın gördüğü sürüm, stokların önceki değeri). Geçerli satışlar kabul, her türlü tutarsız satış HİÇBİR ETKİ
//   bırakmadan reddedilir. Senaryolar: veresiye, kısmi ödeme, döviz, iskonto/KDV/taşıma/ekstra, kesik, çek, POS, düzeltme, iptal,
//   iptali geri alma, taksit tahsilatı, iade (cariye / nakit), fazla iade, iade geri alma, eski kayıt iptali, eşzamanlı değişiklik,
//   kimlik çakışması, eksi stok uyarısı.
// Bölüm 2 (GERÇEK index.html, iki cihaz): satış ekranı gerçek kullanıcı etkileşimiyle (alan doldurma, düğme tıklama, onay pencereleri) —
//   her işlem aynı sunucu denetiminden geçer; iki cihaz aynı ürünün son stoğunu çevrimdışı aynı anda satar.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { bellekSunucu } from '../js/bulut2/bellek-sunucu.mjs';
import { kararliJSON, kayitTemizle, ozetle } from '../js/bulut2/cekirdek.mjs';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 900) : '')); } };
const bekle = (ms) => new Promise(r => setTimeout(r, ms));
const K = (u, v, l) => `u|${u}|${encodeURIComponent(v)}|${encodeURIComponent(l)}`;
const RS = 'r:r_s', RB = 'r:r_b';

// ================= BÖLÜM 1 — saf denetim =================
let S, ist, sira = 0;
const prevH = (L, id) => { const v = S.kayit.get(L + '\u0000' + String(id)); return v && v.j ? ozetle(v.j) : null; };
const kay = (L, r, sil = false) => ({ L, id: String(r.id), j: sil ? null : kararliJSON(kayitTemizle(L, r)), o: prevH(L, r.id) });
const op = (tur, etki, kayitlar, ek = {}) => ({ id: 'op' + (++sira), grup: 'g' + sira, parca: 1, parcaSayisi: 1, surum: 1, kul: 'uid-A', cihaz: 'A', tarih: 1790000000000 + sira, aciklama: tur + ' ' + sira, lokId: null,
  etki: Object.fromEntries(Object.entries(etki).filter(([, v]) => v)), anahtarlar: Object.keys(etki).filter(k => etki[k]), kayitlar, skalerler: [], tur, kesik: 0, cariAnahtar: null, kasaAnahtar: null, ...ek });
const gonder = async (o) => { const r = await ist.uygula(o); const d = S.denetimler[S.denetimler.length - 1] || {}; return { sonuc: r.sonuc, mesaj: r.mesaj, d }; };
const oz = (k) => S.ozet.get(k) || 0;
const anlik = () => JSON.stringify([[...S.ozet.entries()].sort(), [...S.kayit.entries()].sort(), S.islemler.size]);
// Reddedilen işlem: sonuç "red", denetim bulgusu var, sunucuda HİÇBİR şey değişmedi
async function red(ad, o, beklenenKontrol) { const once = anlik(); const r = await gonder(o); const ayni = anlik() === once;
  T(ad, r.sonuc === 'red' && ayni && (!beklenenKontrol || (r.d.bulgu || []).some(b => b.kontrol.includes(beklenenKontrol))), { sonuc: r.sonuc, ayni, bulgu: (r.d.bulgu || []).slice(0, 4) }); return r; }
async function kabul(ad, o, ek = () => true) { const r = await gonder(o); T(ad, r.sonuc === 'tamam' && r.d.sonuc !== 'uyusmaz' && ek(r), { sonuc: r.sonuc, mesaj: r.mesaj, d: { sonuc: r.d.sonuc, kontrol: r.d.kontrol, bulgu: (r.d.bulgu || []).slice(0, 4), atlanan: r.d.atlanan } }); return r; }

const URUN = { id: 9201, ad: 'Polo', birim: 'adet', renkler: [{ ad: 'Siyah', rid: 'r_s', stok: 10, loklar: { L1: 10, L2: 5 } }, { ad: 'Beyaz', rid: 'r_b', stok: 4, loklar: { L1: 4 } }] };
const SERI = { id: 9202, ad: 'Seri Gömlek', birim: 'seri', seri: 4, stok: 20, loklar: { L1: 20 } };
const CARI = { id: 9001, ad: 'Müşteri A', tip: 'musteri', bakiye: 500 }, CARI2 = { id: 9002, ad: 'Müşteri B', tip: 'musteri', bakiye: 0 };
const KASA = { id: 9101, ad: 'Nakit', lokId: 'L1', bakiye: 1000 }, BANKA = { id: 9102, ad: 'Banka', lokId: 'L1', bakiye: 0 };
// uygulamadaki satisHesap + kaydetSatis + applySatis'in kayda yazdığı alanlar (fiyat TL, tutar satış para biriminde)
function satis(id, { mid = 9001, lok = 'L1', kalemler, isk = 0, vf = 0, kdv = 0, tasima = 0, ekstralar = [], pb = 'TL', kur = 1, odemeler = [], kesik = 0, ...ek }) {
  const ara = kalemler.reduce((a, k) => a + k.mik * k.fiyat, 0), mal = ara * (1 - isk / 100) * (1 + vf / 100), kdvT = mal * kdv / 100;
  const tutar = mal / kur + kdvT / kur + tasima + ekstralar.reduce((a, x) => a + x.tutar, 0);
  const odenen = odemeler.reduce((a, l) => a + l._tl, 0) / kur;
  return { id, tip: 'satis', lokId: lok, mid, mus: 'M', kalemler, araToplam: ara, iskonto: isk, vadeFarki: vf, kdv, kdvTutar: kdvT / kur, tasima, tutar, odenen, kesik, pb, satisKur: kur, durum: 'tamam', ekstralar, odemeler, ...ek };
}
const ksiyah = (mik, fiyat = 100) => ({ uid: 9201, urun: 'Polo', mik, birim: 'adet', fiyat, renkler: [{ ad: 'Siyah', rid: 'r_s', mik }] });
const hareket = (id, hesapId, yon, tutar, ek = {}) => ({ id, hesapId, yon, tutar, tur: 'Satış Tahsilatı', tarih: 1, cariId: null, ...ek });
const kr = (v) => Math.round(v * 100), bn = (v) => Math.round(v * 1000);

{ S = bellekSunucu({ sunucuDenetim: true }); ist = S.istemci();
  const ilk = op('genel', { 'c|9001|bakiye': 50000, 'h|9101|bakiye': 100000, [K(9201, RS, 'L1')]: 10000, [K(9201, RS, 'L2')]: 5000, [K(9201, RB, 'L1')]: 4000, [K(9202, '-', 'L1')]: 20000 },
    [kay('urunler', URUN), kay('urunler', SERI), kay('cariler', CARI), kay('cariler', CARI2), kay('hesaplar', KASA), kay('hesaplar', BANKA)], { aciklama: 'ilk yükleme' });
  await gonder(ilk);

  // ---- geçerli satışlar ----
  const s1 = satis(101, { kalemler: [ksiyah(3)] });
  await kabul('S1 veresiye TL satış: cari +300, Siyah L1 −3 → kabul', op('satis', { 'c|9001|bakiye': kr(300), [K(9201, RS, 'L1')]: -bn(3) }, [kay('satislar', s1)]), () => oz('c|9001|bakiye') === 80000 && oz(K(9201, RS, 'L1')) === 7000);

  const s2 = satis(102, { kalemler: [ksiyah(2), { uid: 9201, urun: 'Polo', mik: 1, birim: 'adet', fiyat: 120, renkler: [{ ad: 'Beyaz', rid: 'r_b', mik: 1 }] }], odemeler: [{ tur: 'Nakit', tutar: 150, pb: 'TL', _tl: 150, _hesapId: 9101 }] });
  await kabul('S2 kısmi ödeme (320 TL, 150 nakit): cari +170, kasa +150 + hareket, iki renk stoğu düşer → kabul',
    op('satis', { 'c|9001|bakiye': kr(170), 'h|9101|bakiye': kr(150), [K(9201, RS, 'L1')]: -bn(2), [K(9201, RB, 'L1')]: -bn(1) }, [kay('satislar', s2), kay('hareketler', hareket('hr1', 9101, 'in', 150))]));

  const s3 = satis(103, { kalemler: [ksiyah(2, 4000)], pb: 'USD', kur: 40, odemeler: [{ tur: 'Nakit', tutar: 50, pb: 'USD', _tl: 2000, _hesapId: 9101 }] });
  await kabul('S3 döviz (USD, kur 40): satır fiyatı TL, tutar 200 $; 50 $ ödeme → cari +(200−50)×40 = 6000 TL, kasa +2000 TL → kabul',
    op('satis', { 'c|9001|bakiye': kr(6000), 'h|9101|bakiye': kr(2000), [K(9201, RS, 'L1')]: -bn(2) }, [kay('satislar', s3), kay('hareketler', hareket('hr2', 9101, 'in', 2000))]));

  const s4 = satis(104, { mid: 9002, kalemler: [{ uid: 9202, urun: 'Seri Gömlek', mik: 2, birim: 'seri', fiyat: 400 }], isk: 10, vf: 5, kdv: 20, tasima: 50, ekstralar: [{ ad: 'Nakış', tutar: 30 }], kesik: 7,
    odemeler: [{ tur: 'Havale', tutar: 100, pb: 'TL', _tl: 100, _hesapId: 9102 }, { tur: 'Çek', tutar: 200, pb: 'TL', _tl: 200, _cekId: 5001 }, { tur: 'Kredi Kartı', tutar: 50, pb: 'TL', _tl: 50, _cekId: 5002 }] });
  const borc4 = s4.tutar - s4.odenen - 7;
  await kabul(`S4 iskonto %10 + vade %5 + KDV %20 + taşıma + ekstra (tutar ${s4.tutar.toFixed(2)}), seri ürün, havale + çek + POS, kesik 7 → kabul`,
    op('satis', { 'c|9002|bakiye': kr(borc4), 'c|9002|kesikToplam': kr(7), 'h|9102|bakiye': kr(100), [K(9202, '-', 'L1')]: -bn(2) },
      [kay('satislar', s4), kay('hareketler', hareket('hr3', 9102, 'in', 100)), kay('cekler', { id: 5001, tur: 'cek', tip: 'alinan', cariId: 9002, tutar: 200, durum: 'portfoyde' }), kay('cekler', { id: 5002, tur: 'kk', tip: 'alinan', cariId: 9002, tutar: 50, durum: 'portfoyde' })]));

  // ---- reddedilen (tutarsız) satışlar: hiçbir etki yok ----
  const sx = (id, f) => { const s = satis(id, { kalemler: [ksiyah(1)] }); f(s); return s; };
  await red('R1 satış tutarı satırlardan BÜYÜK yazılmış (100 yerine 1000) → RED', op('satis', { 'c|9001|bakiye': kr(1000), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', sx(201, s => { s.tutar = 1000; }))]), 'satırları ve toplamı');
  await red('R2 cari farkı satıştan küçük (100 TL satış, cari +10) → RED', op('satis', { 'c|9001|bakiye': kr(10), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', sx(202, () => {}))]), 'satış etkisi');
  await red('R3 stok düşmeden satış → RED', op('satis', { 'c|9001|bakiye': kr(100) }, [kay('satislar', sx(203, () => {}))]), 'stok');
  await red('R4 stok satışın lokasyonundan değil başka lokasyondan düşmüş → RED', op('satis', { 'c|9001|bakiye': kr(100), [K(9201, RS, 'L2')]: -bn(1) }, [kay('satislar', sx(204, () => {}))]), 'lokasyon');
  await red('R5 satış işlemi başka bir cariyi de değiştiriyor → RED', op('satis', { 'c|9001|bakiye': kr(100), 'c|9002|bakiye': kr(500), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', sx(205, () => {}))]), 'satış etkisi');
  await red('R6 ödeme satırı olmadan kasaya para girişi → RED', op('satis', { 'c|9001|bakiye': kr(100), 'h|9101|bakiye': kr(100), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', sx(206, () => {})), kay('hareketler', hareket('hr9', 9101, 'in', 100))]), 'satış etkisi');
  await red('R7 negatif fiyat → RED', op('satis', { 'c|9001|bakiye': -kr(100), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', sx(207, s => { s.kalemler[0].fiyat = -100; s.araToplam = -100; s.tutar = -100; }))]), 'satırları');
  await red('R8 renk kimliği başka renge ait (rid Beyaz, ad Siyah) → RED', op('satis', { 'c|9001|bakiye': kr(100), [K(9201, RB, 'L1')]: -bn(1) }, [kay('satislar', sx(208, s => { s.kalemler[0].renkler[0].rid = 'r_b'; }))]), 'satırları');
  await red('R9 renk adetleri toplamı satır adedine eşit değil → RED', op('satis', { 'c|9001|bakiye': kr(100), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', sx(209, s => { s.kalemler[0].renkler[0].mik = 3; }))]), 'satırları');
  await red('R10 ödenen 100 ama ödeme satırı yok (sahte ödeme ile borcu sıfırlama) → RED', op('satis', { [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', sx(210, s => { s.odenen = 100; }))]), 'satırları');
  await red('R11 nakit ödemenin kasa hareketi kaydı yok → RED', op('satis', { 'h|9101|bakiye': kr(100), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', sx(211, s => { s.odemeler = [{ tur: 'Nakit', tutar: 100, pb: 'TL', _tl: 100, _hesapId: 9101 }]; s.odenen = 100; }))]), 'kasa');
  await red('R12 bilinmeyen ürün → RED', op('satis', { 'c|9001|bakiye': kr(100) }, [kay('satislar', sx(212, s => { s.kalemler[0].uid = 99999; }))]), 'satırları');
  await red('R13 TL satışta kur 1 değil (kur ile cari şişirme) → RED', op('satis', { 'c|9001|bakiye': kr(4000), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', sx(213, s => { s.satisKur = 40; }))]), 'satırları');
  await red('R14 satış hammaddeye dokunuyor → RED', op('satis', { 'c|9001|bakiye': kr(100), [K(9201, RS, 'L1')]: -bn(1), 'm|7001|-|-': -5000 }, [kay('satislar', sx(214, () => {}))]), 'satış etkisi');
  T('R* reddedilen satışların hiçbiri sunucuya yazılmadı (satış kaydı yok)', [201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214].every(id => !S.kayit.has('satislar\u0000' + id)));

  // ---- düzeltme / iptal / geri alma (önceki halle) ----
  const s1b = satis(101, { kalemler: [ksiyah(5)] });
  await kabul('D1 satış düzeltme (3 → 5 adet): cari +200, stok −2 → kabul', op('satisDuzelt', { 'c|9001|bakiye': kr(200), [K(9201, RS, 'L1')]: -bn(2) }, [kay('satislar', s1b)]));
  await red('D2 düzeltmede stok geri verilip cari düşürülmemiş (5 → 1 adet, cari aynı) → RED', op('satisDuzelt', { [K(9201, RS, 'L1')]: bn(4) }, [kay('satislar', satis(101, { kalemler: [ksiyah(1)] }))]), 'satış etkisi');
  const s2i = { ...satis(102, { kalemler: s2.kalemler, odemeler: [{ ...s2.odemeler[0], _hesapId: null }] }), iptal: true, iptalTarih: 5 }; s2i.odenen = s2.odenen;
  await kabul('D3 satış iptali (kısmi ödemeli): cari −170, kasa −150 + iade hareketi, iki renk stoğu geri → kabul',
    op('satisIptal', { 'c|9001|bakiye': -kr(170), 'h|9101|bakiye': -kr(150), [K(9201, RS, 'L1')]: bn(2), [K(9201, RB, 'L1')]: bn(1) }, [kay('satislar', s2i), kay('hareketler', hareket('hr4', 9101, 'out', 150, { tur: 'Satış İptali' }))]));
  await red('D4 iptal ama kasa iadesi yapılmamış (para kasada kalıyor, cari düşüyor) → RED', op('satisIptal', { 'c|9001|bakiye': -kr(6000), [K(9201, RS, 'L1')]: bn(2) }, [kay('satislar', { ...s3, iptal: true })]), 'satış etkisi');
  const s2g = { ...s2, odemeler: [{ ...s2.odemeler[0], _hesapId: 9101 }] };
  await kabul('D5 iptali geri alma: cari +170, kasa +150 + hareket, stok yeniden düşer → kabul',
    op('satisGeriAl', { 'c|9001|bakiye': kr(170), 'h|9101|bakiye': kr(150), [K(9201, RS, 'L1')]: -bn(2), [K(9201, RB, 'L1')]: -bn(1) }, [kay('satislar', s2g), kay('hareketler', hareket('hr5', 9101, 'in', 150))]));
  await red('D6 aktif satış kaydı silinemez (iptal edilir) → RED', op('genel', {}, [kay('satislar', s1b, true)]), 'silinemez');
  const s4i = { ...s4, iptal: true, odemeler: s4.odemeler.map(l => ({ ...l, _cekId: null, _hesapId: null })) };
  await kabul('D7 çekli + POS\'lu satışın iptali: çek ve POS kaydı silinir, havale geri, kesik geri → kabul',
    op('satisIptal', { 'c|9002|bakiye': -kr(borc4), 'c|9002|kesikToplam': -kr(7), 'h|9102|bakiye': -kr(100), [K(9202, '-', 'L1')]: bn(2) },
      [kay('satislar', s4i), kay('hareketler', hareket('hr6', 9102, 'out', 100)), kay('cekler', { id: 5001 }, true), kay('cekler', { id: 5002 }, true)]));
  // taksit tahsilatı (taksitOdeKaydet): yalnız ödenen artar; cari düşer, kasaya tahsilat
  const s5 = satis(105, { kalemler: [ksiyah(1)], taksitler: [{ tutar: 60, vade: 1 }, { tutar: 40, vade: 2 }] });
  await kabul('T1 taksitli satış (veresiye 100) → kabul', op('satis', { 'c|9001|bakiye': kr(100), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', s5)]));
  const s5t = { ...s5, odenen: 60, taksitler: [{ tutar: 60, vade: 1, odendi: true, odemeTarih: 9 }, { tutar: 40, vade: 2 }] };
  await kabul('T2 taksit tahsilatı 60: cari −60, kasa +60 (tahsilat hareketi) → kabul', op('genel', { 'c|9001|bakiye': -kr(60), 'h|9101|bakiye': kr(60) }, [kay('satislar', s5t), kay('hareketler', { id: 'hr7', cariId: 9001, tip: 'tahsilat', tutar: 60, tur: 'Taksit', hesapId: 9101, yon: 'in' })]));
  const s5t2 = { ...s5t, odenen: 160, taksitler: [s5t.taksitler[0], { tutar: 40, vade: 2, odendi: true }] };
  await red('T3 taksit 40 ama ödenen +100 yazılmış → RED', op('genel', { 'c|9001|bakiye': -kr(100), 'h|9101|bakiye': kr(40) }, [kay('satislar', s5t2), kay('hareketler', { id: 'hr8', cariId: 9001, tip: 'tahsilat', tutar: 40, hesapId: 9101, yon: 'in' })]), 'taksit');
  const s5i = { ...s5t, iptal: true };
  await kabul('T4 taksiti ödenmiş satışın iptali: cari −(40 kalan) −60 ödenmiş taksit (müşteri alacağı), kasa değişmez → kabul', op('satisIptal', { 'c|9001|bakiye': -kr(40) - kr(60), [K(9201, RS, 'L1')]: bn(1) }, [kay('satislar', s5i)]));

  // ---- iade ----
  const i1 = { id: 301, tip: 'iade', lokId: 'L1', mid: 9001, kaynakId: 103, pb: 'USD', satisKur: 40, kalemler: [{ uid: 9201, urun: 'Polo', mik: 1, birim: 'adet', fiyat: 4000, renkler: [{ ad: 'Siyah', mik: 1 }] }], iskonto: 0, kdv: 0, tutar: 100, nakit: false, hesapId: 0, defolu: false };
  await kabul('İ1 dövizli satıştan 1 adet iade (cariye): 100 $ × 40 = cari −4000 TL, stok +1 → kabul', op('iade', { 'c|9001|bakiye': -kr(4000), [K(9201, RS, 'L1')]: bn(1) }, [kay('satislar', i1)]));
  const i2 = { ...i1, id: 302, kalemler: [{ ...i1.kalemler[0], mik: 2, renkler: [{ ad: 'Siyah', mik: 2 }] }], tutar: 200 };
  await red('İ2 satılandan fazla iade (2 satıldı, 1 iade edildi, 2 daha) → RED', op('iade', { 'c|9001|bakiye': -kr(8000), [K(9201, RS, 'L1')]: bn(2) }, [kay('satislar', i2)]), 'iade satırları');
  const i3 = { ...i1, id: 303, kalemler: [{ ...i1.kalemler[0], fiyat: 8000 }], tutar: 200 };
  await red('İ3 iade fiyatı satış fiyatından yüksek → RED', op('iade', { 'c|9001|bakiye': -kr(8000), [K(9201, RS, 'L1')]: bn(1) }, [kay('satislar', i3)]), 'iade satırları');
  const i4 = { ...i1, id: 304, nakit: true, hesapId: 9101 };
  await kabul('İ4 nakit iade (son adet): kasadan −4000 TL + hareket, cari değişmez, stok +1 → kabul', op('iade', { 'h|9101|bakiye': -kr(4000), [K(9201, RS, 'L1')]: bn(1) }, [kay('satislar', i4), kay('hareketler', hareket('hr10', 9101, 'out', 4000, { tur: 'İade', cariId: 9001 }))]));
  await kabul('İ5 nakit iadenin geri alınması: kasa +4000, stok −1 → kabul', op('iadeIptal', { 'h|9101|bakiye': kr(4000), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', { ...i4, iptal: true }), kay('hareketler', hareket('hr11', 9101, 'in', 4000, { tur: 'İade iptali', cariId: 9001 }))]));
  const i6 = { ...i1, id: 305, mid: 9002 };
  await red('İ6 iade başka müşterinin carisine yazılıyor → RED', op('iade', { 'c|9002|bakiye': -kr(4000), [K(9201, RS, 'L1')]: bn(1) }, [kay('satislar', i6)]), 'iade satırları');

  // ---- eski kayıt (ödeme satırı olmayan) iptali: kasa hareketsiz düşer (revertSatis eski kayıt uyumu) ----
  const eski = { id: 401, tip: 'satis', lokId: 'L1', mid: 9001, kalemler: [{ uid: 9201, urun: 'Polo', mik: 1, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Siyah', mik: 1 }] }], tutar: 100, odenen: 100, odemeHesapId: 9101, pb: 'TL', satisKur: 1 };
  await gonder(op('genel', { [K(9201, RS, 'L1')]: -bn(1), 'h|9101|bakiye': kr(100) }, [kay('satislar', eski)], { aciklama: 'ilk yükleme (eski kayıt)' }));
  await kabul('E1 eski biçim satışın iptali: kasa −100 hareketsiz (eski uyum), stok +1 → kabul', op('satisIptal', { 'h|9101|bakiye': -kr(100), [K(9201, RS, 'L1')]: bn(1) }, [kay('satislar', { ...eski, iptal: true })]));

  // ---- eşzamanlı değişiklik ve kimlik çakışması ----
  const s6 = satis(106, { kalemler: [ksiyah(1)] }); await gonder(op('satis', { 'c|9001|bakiye': kr(100), [K(9201, RS, 'L1')]: -bn(1) }, [kay('satislar', s6)]));
  const bayat = { ...kay('satislar', { ...s6, iptal: true }), o: 'baska-surum' };
  await red('Ç1 satış başka cihazda değişmişken (cihazın gördüğü sürüm eski) iptal → RED', op('satisIptal', { 'c|9001|bakiye': -kr(100), [K(9201, RS, 'L1')]: bn(1) }, [bayat]), 'eşzamanlı');
  const cakisan = { ...kay('satislar', satis(106, { mid: 9002, kalemler: [ksiyah(2)] })), o: null };
  await red('Ç2 aynı kimlikle BAŞKA bir yeni satış (iki cihaz aynı satış numarası) → RED, öteki satışın üzerine yazılmaz', op('satis', { 'c|9002|bakiye': kr(200), [K(9201, RS, 'L1')]: -bn(2) }, [cakisan]), 'eşzamanlı');
  T('Ç2 ilk satış (106) sunucuda AYNEN duruyor', JSON.parse(S.kayit.get('satislar\u0000106').j).mid === 9001);

  // ---- eksi stok politikası (v183 iş kararı): fiziksel stok HİÇBİR işlemle eksiye düşmez — "ön sipariş" işaretli olsa bile ----
  const stok0 = oz(K(9201, RB, 'L1')) / 1000;
  const s7 = satis(107, { kalemler: [{ uid: 9201, urun: 'Polo', mik: stok0 + 2, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Beyaz', rid: 'r_b', mik: stok0 + 2 }] }] });
  const r7 = await red(`N1 stoktan fazla satış (Beyaz L1 ${stok0} adet, ${stok0 + 2} satıldı) RED — stok eksiye düşmez, hiçbir etki yok`, op('satis', { 'c|9001|bakiye': kr((stok0 + 2) * 100), [K(9201, RB, 'L1')]: -bn(stok0 + 2) }, [kay('satislar', s7)]));
  T('N1 red nedeni "stok" (cihaz bunu görüp satışı bekleyen siparişe çevirir)', r7.mesaj && /stok eksiye/.test(r7.mesaj), r7.mesaj);
  const s8 = satis(108, { kalemler: [{ uid: 9201, urun: 'Polo', mik: stok0 + 1, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Beyaz', rid: 'r_b', mik: stok0 + 1 }] }], eksikStok: true, eksik: [{ uid: 9201, renk: 'Beyaz', adet: 1 }] });
  await red('N2 eski "ön sipariş" işaretli satış da stoğu eksiye düşüremez → RED', op('satis', { 'c|9001|bakiye': kr((stok0 + 1) * 100), [K(9201, RB, 'L1')]: -bn(stok0 + 1) }, [kay('satislar', s8)]));
  await kabul('N3 stoğun TAMAMI satılabilir (Beyaz L1 → 0) → kabul', op('satis', { 'c|9001|bakiye': kr(stok0 * 100), [K(9201, RB, 'L1')]: -bn(stok0) }, [kay('satislar', satis(109, { kalemler: [{ uid: 9201, urun: 'Polo', mik: stok0, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Beyaz', rid: 'r_b', mik: stok0 }] }] }))]), () => oz(K(9201, RB, 'L1')) === 0);

  // ---- son durum: sunucudaki özetler işlemlerin toplamıyla aynı, cari = beklenen ----
  const beklenenCari = 500 + 300 + 170 + 6000 + 200 - 170 + 170 + 100 - 60 - 100 - 4000 + 100 + stok0 * 100;
  T(`Z1 cari A (${beklenenCari} TL) = kabul edilen işlemlerin toplamı; reddedilenlerin hiçbiri yansımadı`, oz('c|9001|bakiye') === kr(beklenenCari), { sunucu: oz('c|9001|bakiye') / 100, beklenen: beklenenCari });
}

// ================= BÖLÜM 2 — GERÇEK uygulama, satış ekranı, iki cihaz =================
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
const RID = 'r_d4747474-4747-4474-8474-474747474747';
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  d.lokasyonlar = [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }, { id: 'L-2', ad: 'İkinci Mağaza', tip: 'magaza' }];
  d.urunler = [{ id: 9201, ad: 'Sentetik Polo', kod: 'SNT47', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 5, loklar: { 'L-ana': 5, 'L-2': 3 },
    renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '8690000000475', rid: RID, stok: 5, loklar: { 'L-ana': 5, 'L-2': 3 } }], _m: 1790000000000 },
    { id: 9202, ad: 'Sentetik Kumaş Top', kod: 'SNT48', kat: 'Test', birim: 'metre', satis: 50, alis: 20, pb: 'TL', stok: 40, loklar: { 'L-ana': 40 }, renkler: [], _m: 1790000000000 }];
  d.cariler = [{ id: 9001, ad: 'Sentetik Müşteri A', tip: 'musteri', bakiye: 0 }, { id: 9002, ad: 'Sentetik Müşteri B', tip: 'musteri', bakiye: 0 }];
  d.hesaplar = [{ id: 9101, ad: 'Nakit Kasa', tur: 'nakit', lokId: 'L-ana', bakiye: 1000 }, { id: 9102, ad: 'Banka', tur: 'banka', lokId: 'L-ana', bakiye: 0 }];
  d.kurUSD = 40; d.kurEUR = 44; d.ornek = false; d._tomb = {}; d.kurTarih = Date.now(); d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000 }; return JSON.stringify(d); }
const SAYFA_ADAPTOR = (kul) => { window.__b2TestKul = kul;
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
async function sakin(...cs) { for (let i = 0; i < 100; i++) { await bekle(60); let hepsi = true; for (const C of cs) { if ((await durum(C)).b) hepsi = false; } if (hepsi) { await bekle(200); return true; } } return false; }
const so = (k) => sunucu.ozet.get(k) || 0;
const SK = (l) => `u|9201|${encodeURIComponent('r:' + RID)}|${l}`;
const agKes = async (C) => { C.istemci.agKes(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(false)); };
const agAc = async (C) => { C.istemci.agAc(); await C.p.evaluate(() => window.__b2Baglanti && window.__b2Baglanti(true)); };
const sonDenetim = (n = 1) => sunucu.denetimler.slice(-n);
const temizAnlik = () => JSON.stringify([[...sunucu.ozet.entries()].sort(), [...sunucu.kayit.keys()].sort()]);

// Gerçek kullanıcı etkileşimi: satış ekranını aç, müşteriyi yazıp listeden seç, ürünü yazıp seç, renk adedini gir, "Sepete Ekle",
// iskonto/KDV/taşıma/ödeme alanlarını doldur, "Satışı Tamamla"; stok yetmezse çıkan onay penceresinde "Ön Sipariş / Sat".
async function ekrandanSatis(C, { mus, urun, adet, renkli = true, pb = 'TL', isk, kdv, tasima, odeme = [], kesik, duzenle = null }) {
  const p = C.p;
  if (duzenle) await p.evaluate((id) => formSatis(null, id), duzenle); else await p.evaluate(() => { db.satisTaslak = null; formSatis(); });
  await p.waitForSelector('#s-mus-in');
  if (!duzenle) { await p.fill('#s-mus-in', mus); await p.dispatchEvent('#s-mus-in', 'input'); await p.click(`#s-mus-list .acitem:has-text("${mus}")`); }
  if (duzenle) await p.evaluate(() => { sepet = []; cizSepet(); });
  await p.fill('#s-urun-in', urun); await p.dispatchEvent('#s-urun-in', 'input');
  if (await p.locator('#s-urun-list .acitem').count()) await p.click('#s-urun-list .acitem >> nth=0');
  if (renkli) { await p.waitForSelector('#rq-0'); await p.fill('#rq-0', String(adet)); await p.click('#s-renkler button:has-text("Sepete")'); }
  else { await p.waitForSelector('#s-mik'); await p.fill('#s-mik', String(adet)); await p.click('#s-mikbox button:has-text("Sepete Ekle")'); }
  if (pb !== 'TL') await p.click('#pb-' + pb);
  if (kdv != null) await p.click('#skdv-' + kdv); /* KDV yalnız "Yok" / %10 düğmesi */
  for (const [sel, v] of [['#s-isk', isk], ['#s-tasima', tasima], ['#s-kesik', kesik]]) if (v != null) { await p.fill(sel, String(v)); await p.dispatchEvent(sel, 'input'); }
  for (let i = 0; i < odeme.length; i++) { if (i > 0) await p.click('button:has-text("+ Ödeme Satırı")');
    const satir = p.locator('#s-odeme-list .odrow').nth(i); await satir.locator('.odt').fill(String(odeme[i].tutar)); await satir.locator('.odt').dispatchEvent('input');
    if (odeme[i].pb) await satir.locator('.odpb').selectOption(odeme[i].pb); if (odeme[i].tur) await satir.locator('.odtur').selectOption(odeme[i].tur); }
  await p.click(`#ov button:has-text("${duzenle ? 'Değişikliği Kaydet' : 'Satışı Tamamla'}")`);
  await bekle(150); if (await p.locator('#cov.show').count()) await p.click('#cYes');
  await bekle(250); return p.evaluate(() => { const s = db.satislar[db.satislar.length - 1]; return { toast: $('toast').textContent, s: JSON.parse(JSON.stringify(s || null)) }; });
}
async function kritikOnay(p) { await p.waitForSelector('#kk-txt', { state: 'attached', timeout: 3000 }).catch(() => {}); if (await p.locator('#kk-txt').count()) { await p.fill('#kk-txt', 'SİL'); await p.evaluate(() => (document.querySelectorAll('[data-iptal-neden]').forEach(n => { n.value = 'Test'; }), kritikOnayla())); } else if (await p.locator('#cov.show').count()) await p.click('#cYes'); await bekle(250); }

{ const A = await cihaz('A', { db: veri(), no: 11 }); await sakin(A); const B = await cihaz('B', { no: 22 }); await sakin(A, B); await bekle(300);
  const n0 = sunucu.denetimler.length;
  // E1 kısmi ödemeli TL satış
  const e1 = await ekrandanSatis(A, { mus: 'Sentetik Müşteri A', urun: 'Sentetik Polo', adet: 2, odeme: [{ tutar: 50 }] }); await sakin(A, B);
  const d1 = sonDenetim()[0];
  T('E1 ekrandan kısmi ödemeli satış (2 × 100, 50 nakit) sunucu denetiminden geçti: satır/toplam + etki kontrol edildi', e1.s && e1.s.tutar === 200 && d1 && d1.sonuc === 'tamam' && d1.kontrol.includes('K9 satış satırları ve toplamı') && d1.kontrol.includes('K9 satış etkisi = satış kaydı'), { e1: e1.toast, d1 });
  T('E1 bulut: cari A +150, kasa +50, Siyah L-ana 5 → 3; B cihazı aynı değerleri gördü', so('c|9001|bakiye') === 15000 && so('h|9101|bakiye') === 105000 && so(SK('L-ana')) === 3000 && await B.p.evaluate(() => db.cariler.find(c => c.id === 9001).bakiye === 150 && db.urunler[0].renkler[0].loklar['L-ana'] === 3));
  // E2 dövizli veresiye satış + iskonto + KDV + taşıma + kesik
  const e2 = await ekrandanSatis(A, { mus: 'Sentetik Müşteri B', urun: 'Sentetik Kumaş Top', adet: 4, renkli: false, pb: 'USD', isk: 10, kdv: 10, tasima: 5, kesik: 1 }); await sakin(A, B);
  /* v190: v190'da oluşan dövizli satış cariye KENDİ para biriminde yazılır (USD bakiye, çevrimsiz); kesik toplamı TL istatistik. Eskiden cari TL'ye (× kur) yazılıyordu. */
  const d2 = sonDenetim()[0]; const borc2 = e2.s.tutar - e2.s.odenen - e2.s.kesik;
  T(`E2 ekrandan dövizli (USD) veresiye satış + iskonto + KDV + taşıma + kesik (tutar ${e2.s && e2.s.tutar.toFixed(2)} $) → kabul; cari USD +${borc2.toFixed(2)} $ (TL bakiye değişmez)`, d2.sonuc === 'tamam' && e2.s.cariPB === 'USD' && Math.abs(so('c|9002|bakiyeUSD') - Math.round(borc2 * 100)) <= 1 && so('c|9002|bakiye') === 0 && so('c|9002|kesikToplam') === 4000, { d2, c: so('c|9002|bakiye'), u: so('c|9002|bakiyeUSD') });
  // E3 düzeltme (2 → 3 adet, ödeme aynı)
  const e3 = await ekrandanSatis(A, { urun: 'Sentetik Polo', adet: 3, odeme: [{ tutar: 50 }], duzenle: e1.s.id }); await sakin(A, B);
  const d3 = sonDenetim()[0];
  T('E3 ekrandan satış düzeltme (2 → 3 adet) "satisDuzelt" olarak denetlendi ve kabul: cari +100 daha, stok −1 daha', d3.tur === 'satisDuzelt' && d3.sonuc === 'tamam' && so('c|9001|bakiye') === 25000 && so(SK('L-ana')) === 2000 && so('h|9101|bakiye') === 105000, { d3, c: so('c|9001|bakiye'), s: so(SK('L-ana')) });
  // E4 iptal (askKritik → SİL)
  await A.p.evaluate((id) => silSatis(id), e1.s.id); await kritikOnay(A.p); await sakin(A, B);
  const d4 = sonDenetim()[0];
  T('E4 ekrandan satış iptali (kritik onay "SİL") "satisIptal" olarak kabul: cari −250, kasa −50 (iade hareketi), stok +3', d4.tur === 'satisIptal' && d4.sonuc === 'tamam' && so('c|9001|bakiye') === 0 && so('h|9101|bakiye') === 100000 && so(SK('L-ana')) === 5000, { d4 });
  // E5 iptali geri al (onay penceresinden SONRA kaydedilir → tür bağlamı taşınır)
  await A.p.evaluate((id) => satisGeriAl(id), e1.s.id); await kritikOnay(A.p); await sakin(A, B);
  const d5 = sonDenetim()[0];
  T('E5 ekrandan "İptali geri al" (onaydan sonra kaydedilir) "satisGeriAl" olarak kabul: cari +250, kasa +50, stok −3', d5.tur === 'satisGeriAl' && d5.sonuc === 'tamam' && so('c|9001|bakiye') === 25000 && so('h|9101|bakiye') === 105000 && so(SK('L-ana')) === 2000, { d5 });
  // E6 iade (cariye) + iade geri alma
  await A.p.evaluate((id) => { iadeAl(id); }, e1.s.id); await A.p.waitForSelector('#iade-list'); await A.p.click('#iade-list .pstep button:has-text("+")'); await A.p.click('#ov button:has-text("İadeyi Onayla")'); await bekle(250); await sakin(A, B);
  const d6 = sonDenetim()[0];
  T('E6 ekrandan iade (1 adet, cariye) kaynak satışa göre denetlendi ve kabul: cari −100, stok +1', d6.tur === 'iade' && d6.sonuc === 'tamam' && d6.kontrol.includes('K9 iade satırları') && so('c|9001|bakiye') === 15000 && so(SK('L-ana')) === 3000, { d6 });
  const iadeId = await A.p.evaluate(() => db.satislar.filter(s => s.tip === 'iade').pop().id);
  await A.p.evaluate((id) => iadeSil(id), iadeId); await kritikOnay(A.p); await sakin(A, B);
  const d7 = sonDenetim()[0];
  T('E7 ekrandan iadenin geri alınması "iadeIptal" olarak kabul: cari +100, stok −1', d7.tur === 'iadeIptal' && d7.sonuc === 'tamam' && so('c|9001|bakiye') === 25000 && so(SK('L-ana')) === 2000, { d7 });
  T('E* ekran akışlarının HİÇBİRİ sunucu denetimince reddedilmedi', sunucu.denetimler.slice(n0).every(d => d.sonuc !== 'uyusmaz') && (await durum(A)).r === 0, sunucu.denetimler.slice(n0).filter(d => d.sonuc === 'uyusmaz'));

  // Ç1 iki cihaz AYNI ANDA (ikisi de çevrimdışı) aynı ürünün son 2 adedini satar → ilk ulaşan satılır; ikincisi stok yüzünden REDDEDİLİR ve
  //    KAYBOLMAZ: cihaz onu sunucudaki gerçek stokla BEKLEYEN SİPARİŞE çevirir (stok eksiye düşmez, borç yazılmaz)
  await agKes(A); await agKes(B); await bekle(100);
  const sa = await ekrandanSatis(A, { mus: 'Sentetik Müşteri A', urun: 'Sentetik Polo', adet: 2 });
  const sb = await ekrandanSatis(B, { mus: 'Sentetik Müşteri B', urun: 'Sentetik Polo', adet: 2 });
  T('Ç1 iki cihaz çevrimdışı: ikisi de kendi ekranında stok 2 gördü ve satış yaptı', sa.s && sb.s && sa.s.id !== sb.s.id, { a: sa.toast, b: sb.toast });
  const cB0 = so('c|9002|bakiye');
  await agAc(A); await sakin(A); await agAc(B); await sakin(A, B); await bekle(500); await sakin(A, B);
  T('Ç1 bulutta stok 0 (EKSİYE DÜŞMEDİ); A\'nın satışı bulutta, B\'nin satışı satış olarak YOK', so(SK('L-ana')) === 0 && sunucu.kayit.has('satislar\u0000' + sa.s.id) && !sunucu.kayit.has('satislar\u0000' + sb.s.id), { st: so(SK('L-ana')) });
  const spB = await B.p.evaluate((sid) => JSON.parse(JSON.stringify((db.musSiparis || []).find(o => o.kaynakSatisId === sid) || null)), sb.s.id);
  T('Ç1 B\'nin satışı KAYBOLMADI → bekleyen sipariş (2 adet bekliyor, teslim 0), müşteri B\'ye borç YAZILMADI; sipariş bulutta', spB && spB.durum === 'bekliyor' && spB.satirlar[0].istenen === 2 && spB.satirlar[0].teslim === 0
    && so('c|9002|bakiye') === cB0 && sunucu.kayit.has('musSiparis\u0000' + spB.id) && (await durum(B)).r === 0, { spB, c: so('c|9002|bakiye') - cB0, d: await durum(B) });
  T('Ç1 iki cihaz ve bulut aynı stokta (0)', await A.p.evaluate(() => db.urunler[0].renkler[0].loklar['L-ana']) === 0 && await B.p.evaluate(() => db.urunler[0].renkler[0].loklar['L-ana']) === 0);
  // Ç2 iki cihaz aynı satışı çevrimdışı farklı biçimde değiştirir (A iptal, B düzeltme) → ilk ulaşan uygulanır, ikincisi RED, etkisi yok
  await agKes(A); await agKes(B); await bekle(100);
  await A.p.evaluate((id) => silSatis(id), sa.s.id); await kritikOnay(A.p);
  await ekrandanSatis(B, { urun: 'Sentetik Polo', adet: 1, duzenle: sa.s.id });
  await agAc(A); await sakin(A); await bekle(300); await sakin(A); const once = temizAnlik(); await agAc(B);   /* A'nın iptali stok döndürdü → olası 'stok geldi' bildirimi de yazılsın */ await sakin(A, B); await bekle(400);
  const dB = sunucu.denetimler.filter(d => d.tur === 'satisDuzelt').slice(-1)[0] || {};   /* iptalle dönen stok için bildirim işlemi de oluşabilir (v184) */
  T('Ç2 aynı satışın eşzamanlı değişikliği: ilk (A iptal) uygulandı, ikinci (B düzeltme) "eşzamanlı değişiklik" ile REDDEDİLDİ ve sunucuda hiçbir şey değişmedi',
    dB.sonuc === 'uyusmaz' && dB.bulgu.some(b => /eşzamanlı/.test(b.kontrol)) && temizAnlik() === once && (await durum(B)).r === 1, { dB: dB.bulgu, r: await durum(B) });
  T('Ç2 B cihazı reddedilen değişiklikten sonra satışı buluttaki (iptal edilmiş) haline döndürdü; stok iki cihazda aynı', await B.p.evaluate((id) => db.satislar.find(s => s.id === id).iptal === true, sa.s.id) && await B.p.evaluate(() => db.urunler[0].renkler[0].loklar['L-ana']) === so(SK('L-ana')) / 1000);
  // S1 cihazı atlayan doğrudan sahte işlem: gerçek bir satış işleminin cari etkisi 10 katına çıkarılır
  const gercek = A.ops.filter(o => o.tur === 'satis').pop(); const sahte = JSON.parse(JSON.stringify(gercek)); sahte.id = 'sahte-' + Date.now();
  const ck = Object.keys(sahte.etki).find(k => k.startsWith('c|')); sahte.etki[ck] *= 10; const sOnce = temizAnlik();
  const rs = await sunucu.istemci().uygula(sahte);
  T('S1 cari etkisi şişirilmiş sahte satış işlemi doğrudan sunucuya: RED ve sunucuda hiçbir şey değişmedi', rs.sonuc === 'red' && temizAnlik() === sOnce, rs);
  // E9–E11 v261 TAMAMEN SİL (patron): iptal + silme sunucu denetiminden geçer, öteki cihazdan da kalkar, etkisi bir kez
  { const nT = sunucu.denetimler.length, r0 = (await durum(A)).r + (await durum(B)).r; const c0 = so('c|9001|bakiye'), h0 = so('h|9101|bakiye'), st0 = so(SK('L-ana'));
    for (const C of [A, B]) await C.p.evaluate(() => { db.rol = 'patron'; });
    await A.p.evaluate((id) => satisTamSil(id), e1.s.id); await kritikOnay(A.p); await sakin(A, B); await bekle(400);
    const yok = (id) => Promise.all([A, B].map(C => C.p.evaluate((id) => !db.satislar.some(s => s.id === id), id)));
    T('E9 aktif satış (250 TL, 50 ödenmiş, 3 adet) + geri alınmış iadesi tamamen silinir: iki cihazda da yok, bulutta mezar; cari / kasa / stok bir kez geri döner', (await yok(e1.s.id)).every(Boolean) && (await yok(iadeId)).every(Boolean)
      && [e1.s.id, iadeId].every(id => (sunucu.kayit.get('satislar\u0000' + id) || {}).j === null) && so('c|9001|bakiye') === c0 - 25000 && so('h|9101|bakiye') === h0 - 5000 && so(SK('L-ana')) === st0 + 3000, { c: so('c|9001|bakiye') - c0, h: so('h|9101|bakiye') - h0, s: so(SK('L-ana')) - st0, k: sunucu.kayit.get('satislar\u0000' + e1.s.id) });
    await A.p.evaluate(() => { db.musSiparis.filter(o => !o.iptal).forEach(o => { spIptal(o.id); document.querySelector('#cEk [data-iptal-neden]').value = 'Test'; $('cYes').click(); }); closeM(); }); await sakin(A, B);
    await A.p.evaluate(() => db.satislar.filter(s => !s.iptal && (s.kalemler || []).some(k => k.uid === 9201)).forEach(s => { s.teslimDurum = 'teslim'; s.depo = 'hazir'; })); await A.p.evaluate(() => { save(); }); await sakin(A, B);
    await A.p.evaluate(() => silUrun(9201)); const acildi = await A.p.evaluate(() => !!$('kk-txt') && $('ov').classList.contains('show')); if (acildi) await kritikOnay(A.p); await sakin(A, B); await bekle(400);
    const u = await Promise.all([A, B].map(C => C.p.evaluate(() => { const u = urun(9201); go('stok'); return { silindi: u && u.silindi, stok: u && stokTop(u), liste: $('app').innerHTML.includes('Sentetik Polo') }; })));
    T('E10 geçmişi olan ürün iki cihazda da kalkar, buluttaki stoğu sıfırlanır', u.every(x => x.silindi === true && x.stok === 0 && !x.liste) && so(SK('L-ana')) === 0, { acildi, u, t: await A.p.evaluate(() => $('toast').textContent), s: so(SK('L-ana')) });
    T('E11 silmelerin hiçbiri sunucu denetimince reddedilmedi', sunucu.denetimler.slice(nT).every(d => d.sonuc !== 'uyusmaz') && (await durum(A)).r + (await durum(B)).r === r0, sunucu.denetimler.slice(nT).filter(d => d.sonuc === 'uyusmaz')); }
  T('Z hiçbir cihazda sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 6));
  for (const C of [A, B]) { C.istemci.kapat(); await C.ctx.close().catch(() => {}); }
}
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
