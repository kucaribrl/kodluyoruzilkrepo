// IQ Basics — BULUT 2 · MÜŞTERİ PORTALI saf mantığı (v188). Firestore'a dokunmaz; güvenilir sunucu (functions/index.js portalSiparisAl,
// musteriYansit) ve testler kullanır. Uygulamadaki karşılıkları: siparisNormalize, musVeriBelge (index.html) — biçim AYNI tutulur (test 52 karşılaştırır).
import { spDurum } from './siparis.mjs';

export const GECMIS_LIMIT = 20, SIPARIS_LIMIT = 30;

// Müşterinin yazdığı portal siparişi GÜVENİLMEZ: alanlar tipine zorlanır, uzunluklar kırpılır; cari kimliği (mid) müşteriden ALINMAZ.
export function siparisNormalize(o) { o = (o && typeof o === 'object') ? o : {};
  const S = (v, n) => (v == null ? '' : (typeof v === 'string' ? v : String(v))).slice(0, n || 400), N = (v) => { const n = +v; return isFinite(n) ? n : 0; };
  const kal = Array.isArray(o.kalemler) ? o.kalemler.slice(0, 200).map(k => { k = (k && typeof k === 'object') ? k : {};
    const r = Array.isArray(k.renkler) ? k.renkler.slice(0, 60).map(x => { x = (x && typeof x === 'object') ? x : {}; return { ad: S(x.ad, 60), mik: Math.max(0, N(x.mik)) }; }) : undefined;
    return { uid: N(k.uid), urun: S(k.urun, 120), mik: Math.max(0, N(k.mik)), birim: S(k.birim, 20), fiyat: Math.max(0, N(k.fiyat)), kademeInd: N(k.kademeInd), renkler: r }; }) : [];
  return { tip: S(o.tip, 20), uid: S(o.uid, 128), mus: S(o.mus, 120), tel: S(o.tel, 40), adres: S(o.adres, 300), sehir: S(o.sehir, 60), not: S(o.not, 500), calisan: S(o.calisan, 80),
    tutar: Math.max(0, N(o.tutar)), tarih: N(o.tarih), olusturma: N(o.olusturma), istekUid: N(o.istekUid), istekUrun: S(o.istekUrun, 120), kalemler: kal,
    kupon: (o.kupon && typeof o.kupon === 'object' && o.kupon.kod) ? { kod: S(o.kupon.kod, 40) } : null, mid: 0 }; }

// Portal siparişinin (siparisler/{belge}) Bulut 2 kaydı kimliği: belge kimliğinden TÜRETİLİR → tetikleyici iki kez çalışsa da AYNI kayıt (çift yok).
// Sayıdır (uygulama onclick'leri sayı bekler), 2^52 ≤ kimlik < 2^53 → teknik kimliklerle (saat × 2^33, 2085'e kadar < 2^52) çakışmaz.
export function portalKayitKimligi(belgeId) { const s = String(belgeId); let a = 0x811c9dc5, b = 0x01000193 ^ 0x9e3779b9;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b ^ c, 2246822519) >>> 0; }
  return 2 ** 52 + (a % 2 ** 20) * 2 ** 32 + b; }

export function portalBekleyenKaydi(belgeId, o, cariId, zaman) { const n = siparisNormalize(o);
  return { id: portalKayitKimligi(belgeId), bulutId: String(belgeId), mus: n.mus, mid: +cariId || 0, uid: n.uid, tarih: n.tarih || n.olusturma || zaman || 0, kalemler: n.kalemler, tutar: n.tutar,
    not: n.not, tel: n.tel, adres: n.adres, sehir: n.sehir, kupon: n.kupon, calisan: n.calisan, sunucuAldi: zaman || 0 }; }

export function stokIstegiKaydi(belgeId, o, zaman) { const n = siparisNormalize(o);
  return { id: portalKayitKimligi(belgeId), uid: n.istekUid || 0, mus: n.mus || '', tel: n.tel || '', tarih: n.tarih || zaman || 0, bulutId: String(belgeId) }; }

// Müşterinin özel belgesi (musteri_veri/{uid}) — uygulamadaki musVeriBelge ile AYNI alanlar. bakiye TL (özet kuruş / 100).
export function musteriBelgesi({ cari, bakiyeKurus = 0, dovizKurus = {}, satislar = [], siparisler = [], zaman = 0 }) { const id = cari && cari.id;
  const gecmis = satislar.filter(s => s && String(s.mid) === String(id) && s.tip !== 'iade' && !s.iptal).sort((a, b) => (b.tarih || 0) - (a.tarih || 0)).slice(0, GECMIS_LIMIT)
    .map(s => ({ id: s.id, ...(s.sipDurum ? { sipDurum: s.sipDurum } : {}), tarih: s.tarih, tutar: s.tutar, pb: s.pb || 'TL', kalemler: (s.kalemler || []).map(k => ({ urun: k.urun, mik: k.mik, birim: k.birim })) }));
  const acik = siparisler.filter(o => o && String(o.mid) === String(id) && !o.iptal && spDurum(o) !== 'tamamlandi').sort((a, b) => (b.tarih || 0) - (a.tarih || 0)).slice(0, SIPARIS_LIMIT)
    .map(o => ({ id: o.id, tarih: o.tarih, tur: o.tur || 'on', durum: spDurum(o), tahmini: o.tahmini || null, ...(o.tur === 'ozel' ? { kapora: +o.kapora || 0 } : {}),
      satirlar: (o.satirlar || []).map(x => ({ urun: x.urun, renk: x.renk || null, beden: x.beden || null, birim: x.birim || '', istenen: +x.istenen || 0, teslim: +x.teslim || 0, ayrildi: +x.rezerve || 0 })) }));
  return { ad: (cari && cari.ad) || '', bakiye: Math.round(+bakiyeKurus || 0) / 100, dovizBakiye: { USD: Math.round(+dovizKurus.USD || 0) / 100, EUR: Math.round(+dovizKurus.EUR || 0) / 100 },   /* v190: para birimleri ayrı */
    limit: +(cari && cari.limit) || 0, gecmis, siparisler: acik, guncelleme: zaman }; }
