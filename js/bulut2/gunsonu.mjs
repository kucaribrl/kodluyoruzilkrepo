// IQ Basics — BULUT 2 · GÜN SONU MUTABAKATI (v192, saf mantık; uygulama ve testler kullanır). HİÇBİR ŞEYİ DÜZELTMEZ: farkı ve kaynağını raporlar.
// Mağaza başına (kasa / banka TL·USD·EUR, mağazanın carileri TL·USD·EUR, mağaza stokları, mağazanın çek + POS portföyü) dört bağımsız denetim:
//  M1 SUNUCU ↔ İŞLEM GÜNLÜĞÜ: önceki gün sonu KAPANIŞ görüntüsü + o andan sonraki işlemlerin etkileri = sunucudaki güncel değer olmalı.
//     Fark → işlem kaydı OLMADAN değişen değer (ör. konsoldan elle düzeltme); o anahtara dokunan işlemler listelenir.
//  M2 CİHAZ ↔ SUNUCU: bu cihazın gördüğü değer (gönderilmemiş işlemler hariç) = sunucu. Fark → cihaz görünümü sapmış (eşitleme hatası).
//  M3 İŞLEM DENETİMİ: o anahtara dokunan işlemlerden sunucu denetiminin UYUŞMAZ bulduğu (ör. kasa değişti ama kasa hareketi yok) işlemler.
//  M4 ÇEK / POS PORTFÖYÜ: kapanıştaki portföy ↔ güncel portföy; giren (bilgi), çıkan (neden: tahsil / ciro / iptal / mağaza değişimi), kaydı kaybolan,
//     nedeni bulunamayan çıkış ve tutar / para birimi değişimi (sorun).
import { anahtarCoz } from './cekirdek.mjs';

const PB_ALAN = { bakiye: 'TL', bakiyeUSD: 'USD', bakiyeEUR: 'EUR' };
// Anahtar bu mağazanın mı? bilgi: { hesapLok(id), cariLok(id) } (kayıtlardan). Stok anahtarında lokasyon "L" ya da "L~R" (rezerve) / "L~K…" (kırık).
export function magazaAnahtari(k, lokId, bilgi) { const a = anahtarCoz(k); if (!a) return false;
  if (a.L === 'hesaplar') return bilgi.hesapLok(a.id) === lokId;
  if (a.L === 'cariler') return bilgi.cariLok(a.id) === lokId;
  if (a.L === 'urunler') { const l = String(a.lok == null ? '' : a.lok); return l === lokId || l.startsWith(lokId + '~'); }
  return false; }
export function kapanisGoruntusu(lokId, ozet, bilgi, cekler, t) {
  const o = {}; for (const [k, v] of Object.entries(ozet || {})) if (v && magazaAnahtari(k, lokId, bilgi)) o[k] = v;
  return { t, lokId, ozet: o, cekler: cekPortfoy(cekler, lokId) }; }
export const cekPortfoy = (cekler, lokId) => (cekler || []).filter(c => c && c.tip === 'alinan' && c.durum === 'portfoyde' && !c.iptal && (c.lokId || '') === lokId)
  .map(c => ({ id: String(c.id), tur: c.tur || 'cek', pb: c.pb || 'TL', tutar: +c.tutar || 0 })).sort((a, b) => a.id < b.id ? -1 : 1);

// girdi: { lokId, acilis (kapanisGoruntusu | null), sunucu {k: v}, cihaz {k: v} | null, bekleyen [{id, etki}], islemler [{id, etki, tarih, zaman?, aciklama, kul, cihaz}],
//          denetimler [{id, bulgu:[{kontrol, anahtar, not}]}], cekler (güncel kayıtlar), bilgi { hesapLok, cariLok, hesapPB, ad(k) } }
export function gunSonuMutabakati(g) {
  const { lokId, acilis = null, sunucu = {}, cihaz = null, bekleyen = [], islemler = [], denetimler = [], cekler = [], bilgi } = g;
  const T0 = acilis ? acilis.t : null, zaman = (o) => (o.zaman != null ? o.zaman : o.tarih) || 0;
  const sonra = islemler.filter(o => T0 == null || zaman(o) > T0);
  const anah = new Set(); const ekle = (k) => { if (magazaAnahtari(k, lokId, bilgi)) anah.add(k); };
  Object.keys(sunucu).forEach(ekle); if (acilis) Object.keys(acilis.ozet).forEach(ekle); sonra.forEach(o => Object.keys(o.etki || {}).forEach(ekle));
  const bekFark = {}; for (const o of bekleyen) for (const [k, d] of Object.entries(o.etki || {})) bekFark[k] = (bekFark[k] || 0) + d;
  const denetimOp = new Map(denetimler.map(d => [String(d.id), d])); const opBulgu = new Set();
  const satirlar = [], sorunlar = [];
  for (const k of [...anah].sort()) { const a = anahtarCoz(k);
    const tur = a.L === 'hesaplar' ? 'kasa' : a.L === 'cariler' ? 'cari' : 'stok';
    const pb = tur === 'kasa' ? (bilgi.hesapPB(a.id) || 'TL') : tur === 'cari' ? (PB_ALAN[a.alan] || null) : null;
    const kaynak = sonra.filter(o => (o.etki || {})[k]).map(o => ({ id: o.id, aciklama: o.aciklama || '', d: o.etki[k], kul: o.kul || null, cihaz: o.cihaz || null, zaman: zaman(o) }));
    const islemTop = kaynak.reduce((s, x) => s + x.d, 0), gercek = sunucu[k] || 0;
    const acil = acilis ? (acilis.ozet[k] || 0) : gercek - islemTop;   /* kapanış görüntüsü yoksa açılış işlemlerden TÜRETİLİR (M1 yapılamaz) */
    const fark = acilis ? gercek - (acil + islemTop) : null;
    const cihazFark = cihaz ? ((cihaz[k] || 0) - (bekFark[k] || 0)) - gercek : null;
    /* denetim bulgusu: özet anahtarına aitse YALNIZ o satırda; kayda ait (ör. hareketler/…) ya da anahtarsızsa işlem başına BİR kez (ilk satırında) */
    const den = kaynak.map(x => denetimOp.get(String(x.id))).filter(Boolean).map(d => ({ id: d.id, bulgu: (d.bulgu || []).filter(b => b.anahtar === k || (!anahtarCoz(b.anahtar || '') && !opBulgu.has(d.id))).slice(0, 5) })).filter(d => d.bulgu.length);
    for (const d of den) opBulgu.add(d.id);
    const s = { k, ad: bilgi.ad ? bilgi.ad(k) : k, tur, pb, acilis: acil, islemTop, beklenen: acil + islemTop, gercek, fark, cihazFark, kaynak, denetim: den };
    satirlar.push(s);
    if (fark) sorunlar.push({ tur: 'M1', k, ad: s.ad, fark, mesaj: 'işlem kaydı OLMADAN değişmiş: kapanış ' + acil + ' + işlemler ' + islemTop + ' = ' + (acil + islemTop) + ', sunucu ' + gercek, kaynak });
    if (cihazFark) sorunlar.push({ tur: 'M2', k, ad: s.ad, fark: cihazFark, mesaj: 'bu cihazın görünümü sunucudan farklı (gönderilmemiş işlemler hariç)', kaynak: bekleyen.filter(o => (o.etki || {})[k]).map(o => ({ id: o.id, aciklama: o.aciklama || '', d: o.etki[k] })) });
    for (const d of den) sorunlar.push({ tur: 'M3', k, ad: s.ad, mesaj: 'sunucu denetimi işlemi UYUŞMAZ buldu: ' + d.bulgu.map(b => (b.kontrol || '') + (b.not ? ' — ' + b.not : '')).join(' · '), kaynak: kaynak.filter(x => String(x.id) === String(d.id)) }); }
  // ---- M4 çek / POS portföyü ----
  const simdi = cekPortfoy(cekler, lokId), cek = { acilis: acilis ? acilis.cekler : null, guncel: simdi, giren: [], cikan: [], sorun: [] };
  if (acilis) { const once = new Map(acilis.cekler.map(c => [c.id, c])), sim = new Map(simdi.map(c => [c.id, c])), kayit = new Map((cekler || []).map(c => [String(c.id), c]));
    for (const c of simdi) { const o = once.get(c.id); if (!o) cek.giren.push(c);   /* yeni çek / POS kaydı (satış, tahsilat, elle) — bilgi */
      else if (o.tutar !== c.tutar || o.pb !== c.pb) cek.sorun.push({ id: c.id, mesaj: `tutar / para birimi değişmiş: ${o.tutar} ${o.pb} → ${c.tutar} ${c.pb}`, c }); }
    for (const o of acilis.cekler) if (!sim.has(o.id)) { const r = kayit.get(o.id);
      if (!r) cek.sorun.push({ id: o.id, mesaj: 'çek KAYDI bulunamadı (çek silinmez — iptal edilir)', c: o });
      else { const neden = r.iptal || r.durum === 'iptal' ? 'iptal' : r.durum !== 'portfoyde' ? r.durum : (r.lokId || '') !== lokId ? 'başka mağazaya geçti' : 'bilinmiyor';
        cek.cikan.push({ ...o, neden }); if (neden === 'bilinmiyor') cek.sorun.push({ id: o.id, mesaj: 'portföyden açıklanamayan çıkış', c: o }); } } }
  for (const x of cek.sorun) sorunlar.push({ tur: 'M4', k: 'cek/' + x.id, ad: (x.c.tur === 'kk' ? 'POS ' : 'Çek ') + '#' + x.id, mesaj: x.mesaj, kaynak: [] });
  const top = (f) => { const o = {}; for (const s of satirlar.filter(f)) { const p = s.pb || '-'; o[p] = o[p] || { acilis: 0, islem: 0, gercek: 0, fark: 0 }; o[p].acilis += s.acilis; o[p].islem += s.islemTop; o[p].gercek += s.gercek; o[p].fark += s.fark || 0; } return o; };
  const cekTop = {}; for (const c of simdi) { const a = c.tur + ' ' + c.pb; cekTop[a] = cekTop[a] || { adet: 0, tutar: 0 }; cekTop[a].adet++; cekTop[a].tutar = Math.round((cekTop[a].tutar + c.tutar) * 100) / 100; }
  return { lokId, acilisVar: !!acilis, T0, islemSayisi: sonra.length, satirlar, sorunlar, cek, toplam: { kasa: top(s => s.tur === 'kasa'), cari: top(s => s.tur === 'cari'), stok: top(s => s.tur === 'stok'), cek: cekTop }, tamam: sorunlar.length === 0 }; }
