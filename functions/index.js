// IQ Basics — BULUT 2 · GÜVENİLİR SUNUCU KATMANI (Cloud Functions). Yayında (europe-west1, 07–08.12.2026); sunucu kipi kapalıyken islemUygula çağrılmaz. Emülatör testi: test/emulator/40g.
// Kural dili döngü kuramadığı için istemcinin bildirdiği etkinin İÇERİKLE tutarlılığı (satış toplamı ↔ cari, satış kalemleri ↔ stok,
// kasa ↔ kasa hareketleri, tür sınırları) burada denetlenir. İstemci kodundan bağımsızdır: aynı saf mantık (js/bulut2/denetim.mjs)
// sunucu tarafında, sunucudaki kayıtlarla çalışır. Sonuç isletme/{iid}/denetim/{işlem} belgesine yazılır (yalnız yönetici okur;
// istemci yazamaz — kurallar). Uyuşmazlık işlemi geri ALMAZ (çevrimdışı-öncelikli mimari): yöneticiye görünür, mutabakatla izlenir.
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue, FieldPath } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { denetle } from './bulut2/denetim.mjs';
import { dogrula, sorguAlanlari, anahtarCoz, kararliJSON, kayitTemizle, islemImzasi, islemKimligiRastgele, modelYeterli, surumYeterli } from './bulut2/cekirdek.mjs';
import { portalBekleyenKaydi, stokIstegiKaydi, musteriBelgesi, satisTakip, bildirimKarari, yonetimBildirimi, retBildirimi, depoBildirimi, rafBildirimi, depoHedef } from './bulut2/portal.mjs';
import { islemYetkisi } from './bulut2/yetki.mjs';
import { numaraPlani, sayacGerek, numaraUygula, surumOzetleri } from './bulut2/numara.mjs';

initializeApp(); const vt = getFirestore();
const BOLGE = 'europe-west1';

export const islemDenetle = onDocumentCreated({ document: 'isletme/{iid}/islemler/{id}', region: BOLGE }, async (ev) => {
  const op = ev.data && ev.data.data(); if (!op) return;
  if (op.sunucu === true) return;   /* islemUygula ile uygulanan işlem zaten ÖNCEDEN denetlendi (denetim belgesi yazıldı) */
  const kok = vt.collection('isletme').doc(ev.params.iid);
  // İşlemin yazdığı kayıtlar: belge HÂLÂ bu işlemin sürümüyse kullanılır (sonradan değiştiyse "atlandı")
  const kayitlar = await Promise.all((op.kayitlar || []).map(async (yol) => { const i = yol.indexOf('/'); const L = yol.slice(0, i), id = yol.slice(i + 1);
    const s = await kok.collection('k_' + L).doc(id).get(); const d = s.exists ? s.data() : null;
    return { L, id, j: !d || d._op !== op.id ? undefined : (d._s ? null : d.j) }; }));
  const gerek = { urunler: new Set(), cariler: new Set() };
  for (const x of kayitlar) { if (!x.j) continue; let r; try { r = JSON.parse(x.j); } catch (e) { continue; }
    for (const k of r.kalemler || []) if (k && k.uid != null) gerek.urunler.add(String(k.uid));
    for (const a of ['mid', 'cariId', 'ciroCariId']) if (r[a] != null) gerek.cariler.add(String(r[a])); }
  const yukle = async (L, ids) => { const m = {}; await Promise.all([...ids].map(async (id) => { const s = await kok.collection('k_' + L).doc(id).get(); if (s.exists && s.data().j) { try { m[id] = JSON.parse(s.data().j); } catch (e) { /* bozuk kayıt */ } } })); return m; };
  const kaynaklar = new Set(); for (const x of kayitlar) if (x.L === 'satislar' && x.j) { try { const r = JSON.parse(x.j); if (r.tip === 'iade' && r.kaynakId != null) kaynaklar.add(String(r.kaynakId)); } catch (e) { /* bozuk */ } }
  const [U, Cr, KS] = await Promise.all([yukle('urunler', gerek.urunler), yukle('cariler', gerek.cariler), yukle('satislar', kaynaklar)]);
  const IA = {}; await Promise.all([...kaynaklar].map(async (id) => { const q = await kok.collection('k_satislar').where('q_kaynakId', '==', isNaN(+id) ? id : +id).get(); IA[id] = q.docs.map(d => { try { return JSON.parse(d.data().j); } catch (e) { return null; } }).filter(Boolean); }));
  const r = denetle(op, kayitlar, { urun: (id) => U[String(id)] || null, cari: (id) => Cr[String(id)] || null, satis: (id) => KS[String(id)] || null, iadeler: (id) => IA[String(id)] || [] });
  await kok.collection('denetim').doc(ev.params.id).set({ islem: ev.params.id, tur: op.tur || 'genel', kul: op.kul || null, cihaz: op.cihaz || null, aciklama: op.aciklama || '',
    sonuc: r.sonuc, kontrol: r.kontrol, bulgu: r.bulgu.slice(0, 50), atlanan: r.atlanan, z: FieldValue.serverTimestamp() });
});

// ===================================================================================================================
// islemUygula — GÜVENİLİR İŞLEM KATMANI. İstemci işlemi doğrudan yazmaz; bu fonksiyon TEK Firestore transaction'ı içinde:
//  1) aynı kimlik varsa "zaten" (tekrar gönderim / ikinci cihaz) · 2) kullanıcı rolü + kayıtların ÖNCEKİ hali + yardımcı belgeler okunur
//  3) yetki (js/bulut2/yetki.mjs = kuralların karşılığı) ve içerik denetimi (denetim.mjs, önceki halle K7/K8 kesin) — biri tutmazsa HİÇBİR ŞEY yazılmaz
//  4) işlem + özet artışları + kayıtlar + ayarlar + denetim belgesi atomik yazılır.
// İşletme belgesinde sunucuZorunlu=true iken kurallar istemcinin doğrudan yazmasını reddeder (firestore.v2.rules) → kritik yazımın tek yolu burası.
// Çevrimdışı: istemci işlemi kendi kalıcı kuyruğunda tutar, bağlantı gelince AYNI kimlikle gönderir (idempotent).
const kayitBelgesi = (x, opId, m) => { if (x.j == null) return { j: null, _s: true, _op: opId, _m: m, z: FieldValue.serverTimestamp() };
  const d = { j: x.j, _op: opId, _m: m, z: FieldValue.serverTimestamp() }; let r = null; try { r = JSON.parse(x.j); } catch (e) { /* düz metin */ }
  Object.assign(d, sorguAlanlari(x.L, r)); return d; };   /* v194: satış aynası (q_tutar / q_kalem) — istemci adaptörüyle aynı */
function islemSekli(op) { const h = [];
  if (!op || typeof op.id !== 'string' || !/^[A-Za-z0-9%._~-]{1,200}$/.test(op.id)) h.push('kimlik');
  if (!op || typeof op.etki !== 'object' || !Array.isArray(op.anahtarlar) || !Array.isArray(op.kayitlar) || !Array.isArray(op.skalerler)) h.push('biçim');
  else { if (1 + op.anahtarlar.length + op.kayitlar.length + op.skalerler.length > 480) h.push('çok büyük');
    for (const x of op.kayitlar) if (!x || typeof x.L !== 'string' || !/^[A-Za-z]+$/.test(x.L) || x.id == null || (x.j != null && (typeof x.j !== 'string' || x.j.length > 1000000))) { h.push('kayıt biçimi'); break; }
    for (const x of op.skalerler) if (!x || typeof x.ad !== 'string' || typeof x.j !== 'string') { h.push('ayar biçimi'); break; } }
  return h; }
export const islemUygula = onCall({ region: BOLGE }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'giriş gerekli');
  const op = req.data && req.data.op; const sekil = islemSekli(op); if (sekil.length) return { sonuc: 'red', kod: 'invalid-argument', ihlal: sekil };
  const iid = String((req.data && req.data.iid) || 'iqbasics').replace(/[^A-Za-z0-9_-]/g, '');
  const kok = vt.collection('isletme').doc(iid);
  return vt.runTransaction(async (tx) => {
    const iref = kok.collection('islemler').doc(op.id);
    const imza = islemImzasi(op), var0 = await tx.get(iref);
    if (var0.exists) { const i = var0.data().imza; if (i && i !== imza && var0.data().imzaSon !== imza && islemKimligiRastgele(op.id)) return { sonuc: 'red', kod: 'islemKimligiCakisti', ihlal: ['bu işlem kimliği sunucuda BAŞKA içerikli bir işleme ait — uygulanmadı'] }; return { sonuc: 'zaten' }; }
    /* v191: işletmede muhasebeModeli ≥ 2 iken modelsiz (eski cihazın) işlem dönüştürülmeden REDDEDİLİR */
    const isl = await tx.get(kok); if (isl.exists && +(isl.data().muhasebeModeli || 0) >= 2 && !modelYeterli(op)) return { sonuc: 'red', kod: 'modelEski', ihlal: ['işlem eski muhasebe modeliyle (v190 öncesi uygulama) oluşturulmuş — uygulamayı güncelleyin; işlem dönüştürülmeden reddedildi'] };
    /* v192: en düşük uygulama sürümü (hatalı / eski sürüm engeli; güvenli geri dönüş muhasebeModeli düşürülerek DEĞİL, bununla yapılır) */
    { const en = isl.exists ? +(isl.data().enAzSurum || 0) : 0, eng = isl.exists && Array.isArray(isl.data().engelliSurumler) ? isl.data().engelliSurumler : [];
      if (!surumYeterli(op, en, eng)) return { sonuc: 'red', kod: 'surumEski', ihlal: ['işlemi üreten uygulama sürümü (' + (op.uyg || 'yok') + ') işletmece izinli değil (en az ' + en + (eng.length ? ', engelli: ' + eng.join(',') : '') + ') — uygulamayı güncelleyin; işlem reddedildi'] }; }
    const ks = await tx.get(vt.collection('kullanicilar').doc(req.auth.uid)); const k = ks.exists ? { uid: req.auth.uid, ...ks.data() } : { uid: req.auth.uid };
    // kayıtların ÖNCEKİ hali + yardımcı belgeler (hesap lokasyonu, cari tipi, ürün renkleri)
    const once = {}, onceH = {}; const kref = op.kayitlar.map(x => kok.collection('k_' + x.L).doc(String(x.id)));
    const ksnap = kref.length ? await tx.getAll(...kref) : [];
    ksnap.forEach((sn, n) => { const x = op.kayitlar[n]; let v = null; if (sn.exists && sn.data().j) { onceH[x.L + '/' + x.id] = surumOzetleri(sn.data().j); try { v = JSON.parse(sn.data().j); } catch (e) { v = null; } } (once[x.L] = once[x.L] || {})[String(x.id)] = v; });
    const sonra = (L, id) => { const x = op.kayitlar.find(y => y.L === L && String(y.id) === String(id)); if (!x || x.j == null) return undefined; try { return JSON.parse(x.j); } catch (e) { return undefined; } };
    const gerek = { hesaplar: new Set(), cariler: new Set(), urunler: new Set() };
    for (const a of op.anahtarlar.map(anahtarCoz).filter(Boolean)) if (a.L === 'hesaplar' || a.L === 'cariler' || (a.L === 'urunler' && ['seriDonusum', 'kirikAktar'].includes(op.tur))) gerek[a.L].add(String(a.id));   /* kasa lokasyonu, cari tipi, seri içeriği */
    for (const x of op.kayitlar) { if (x.j == null) continue; let r; try { r = JSON.parse(x.j); } catch (e) { continue; }
      for (const kk of [...(r.kalemler || []), ...(r.satirlar || [])]) if (kk && kk.uid != null) gerek.urunler.add(String(kk.uid)); if (r.urunId != null) gerek.urunler.add(String(r.urunId)); if (x.L === 'kirikTransfer' && r.uid != null) gerek.urunler.add(String(r.uid));
      for (const a of ['mid', 'cariId', 'ciroCariId']) if (r[a] != null) gerek.cariler.add(String(r[a]));
      for (const d of r.duraklar || []) { if (d.fasonId != null) gerek.cariler.add(String(d.fasonId)); if (d.borcFasonId != null) gerek.cariler.add(String(d.borcFasonId)); } }
    for (const L of ['isemirleri']) for (const id of Object.keys(once[L] || {})) { const o = once[L][id]; for (const d of (o && o.duraklar) || []) { if (d.fasonId != null) gerek.cariler.add(String(d.fasonId)); if (d.borcFasonId != null) gerek.cariler.add(String(d.borcFasonId)); } }
    const yukle = async (L) => { const ids = [...gerek[L]]; const m = {}; if (!ids.length) return m; const sn = await tx.getAll(...ids.map(id => kok.collection('k_' + L).doc(id)));
      sn.forEach((x, n) => { if (x.exists && x.data().j) { try { m[ids[n]] = JSON.parse(x.data().j); } catch (e) { /* bozuk */ } } }); return m; };
    // satış: iadenin kaynak satışı + o satışın öteki iadeleri (fazla iade engeli), stok anahtarlarının önceki değeri (eksi stok uyarısı)
    gerek.satislar = new Set(); for (const x of op.kayitlar) if (x.L === 'satislar' && x.j) { try { const r = JSON.parse(x.j); if (r.tip === 'iade' && r.kaynakId != null) gerek.satislar.add(String(r.kaynakId)); } catch (e) { /* bozuk */ } }
    const [H, Cr, U, KS] = [await yukle('hesaplar'), await yukle('cariler'), await yukle('urunler'), await yukle('satislar')];
    const IA = {}; for (const id of gerek.satislar) { const q = await tx.get(kok.collection('k_satislar').where('q_kaynakId', '==', isNaN(+id) ? id : +id)); IA[id] = q.docs.map(d => { try { return JSON.parse(d.data().j); } catch (e) { return null; } }).filter(Boolean); }
    // FİZİKSEL STOK EKSİYE DÜŞMEZ: azalan her stok anahtarının (fiziksel / rezerve / kırık) önceki değeri transaction içinde okunur
    const OZ = {}; { const uk = Object.keys(op.etki).filter(k => k[0] === 'u' && op.etki[k] < 0);
      if (uk.length) (await tx.getAll(...uk.map(k => kok.collection('ozet').doc(k)))).forEach((sn, n) => { OZ[uk[n]] = sn.exists ? (+sn.data().deger || 0) : null; }); }
    const kayitBul = (L, M) => (id) => { const s = sonra(L, id); return s !== undefined ? s : (M[String(id)] || null); };
    const ihlal = islemYetkisi(op, k, { hesapLok: (id) => (kayitBul('hesaplar', H)(id) || {}).lokId, cariTip: (id) => (kayitBul('cariler', Cr)(id) || {}).tip, kayitVar: (L, id) => !!(once[L] || {})[String(id)], kayitAl: (L, id) => (once[L] || {})[String(id)] || null, ozet: (key) => OZ[key] === undefined ? 0 : OZ[key] });
    if (ihlal.length) return { sonuc: 'red', kod: ihlal.every(x => x.startsWith('stok eksiye')) ? 'stok' : 'permission-denied', ihlal: ihlal.slice(0, 20) };
    const r = denetle(op, op.kayitlar.map(x => ({ L: x.L, id: String(x.id), j: x.j, ...(x.o !== undefined ? { o: x.o } : {}) })), { urun: kayitBul('urunler', U), cari: kayitBul('cariler', Cr), rol: k.rol,
      satis: (id) => (once.satislar || {})[String(id)] || KS[String(id)] || null, iadeler: (id) => IA[String(id)] || [], onceHash: (L, id) => onceH[L + '/' + id] || null }, once);
    if (r.sonuc === 'uyusmaz') return { sonuc: 'red', kod: 'denetim', bulgu: r.bulgu.slice(0, 20) };
    // MAĞAZAYA ÖZEL SATIŞ NUMARASI: yeni satışa kesinleşme anında, mağaza + yıl sayacından (transaction içinde → çakışmaz); var olan numara korunur
    const simdi = Date.now(), plan = numaraPlani(op, once, simdi); let numara = { yaz: {}, verilen: {} };
    if (plan.length) { const ids = sayacGerek(plan), sy = {}; (await tx.getAll(...ids.map(id => kok.collection('sayac').doc(id)))).forEach((x, n) => { sy[ids[n]] = x.exists ? x.data() : null; });
      numara = numaraUygula(op, plan, sy, simdi); }
    // ---- atomik uygulama ----
    tx.create(iref, { id: op.id, imza, ...(Number.isInteger(op.model) ? { model: op.model } : {}), ...(Number.isInteger(op.uyg) ? { uyg: op.uyg } : {}), ...(plan.length ? { imzaSon: islemImzasi(op) } : {}), /* imzaSon: numara eklenmiş hali — cihaz numarayı alıp aynı işlemi yeniden gönderirse de "zaten" */ grup: op.grup || op.id, parca: op.parca || 1, parcaSayisi: op.parcaSayisi || 1, surum: op.surum || 1, kul: req.auth.uid, cihaz: op.cihaz || null, tarih: op.tarih || null,
      aciklama: String(op.aciklama || '').slice(0, 200), lokId: op.lokId || null, etki: op.etki, anahtarlar: op.anahtarlar, tur: op.tur || 'genel', kesik: op.kesik || 0, cariAnahtar: op.cariAnahtar || null, kasaAnahtar: op.kasaAnahtar || null,
      kayitlar: op.kayitlar.map(x => x.L + '/' + x.id), skalerler: op.skalerler.map(x => x.ad), zaman: FieldValue.serverTimestamp(), sunucu: true, denetim: r.sonuc });
    for (const [key, d] of Object.entries(op.etki)) tx.set(kok.collection('ozet').doc(key), { deger: FieldValue.increment(d), son: op.id, t: key[0], z: FieldValue.serverTimestamp() }, { merge: true });
    for (const x of op.kayitlar) tx.set(kok.collection('k_' + x.L).doc(String(x.id)), kayitBelgesi(x, op.id, op.tarih || null));
    for (const x of op.skalerler) tx.set(kok.collection('ayar').doc(x.ad), { j: x.j, _op: op.id, _m: op.tarih || null, z: FieldValue.serverTimestamp() });
    tx.set(kok.collection('denetim').doc(op.id), { islem: op.id, tur: op.tur || 'genel', kul: req.auth.uid, cihaz: op.cihaz || null, aciklama: String(op.aciklama || '').slice(0, 200), sonuc: r.sonuc, kontrol: r.kontrol, bulgu: [], atlanan: r.atlanan, sunucu: true, z: FieldValue.serverTimestamp() });
    for (const [id, v] of Object.entries(numara.yaz)) tx.set(kok.collection('sayac').doc(id), v);
    return { sonuc: 'tamam', denetim: r.sonuc, numaralar: numara.verilen };
  });
});

// ===================================================================================================================
// MÜŞTERİ PORTALI SUNUCUDA (v188) — işletme belgesinde portalSunucu=true iken yönetici cihazı gerekmez:
//  • portalSiparisAl: müşterinin yazdığı siparisler/{id} belgesi → hesap ONAYLI müşteri mi (kullanicilar) → cari kimliği hesaptan (müşteriden değil)
//    → Bulut 2 kaydı k_bekleyenPortal/{türetilmiş kimlik} + işlem (ps-{id}) TEK transaction'da; işlem zaten varsa hiçbir şey yazılmaz (tetikleyici
//    tekrar çalışsa da çift kayıt yok). Personel cihazları kaydı olağan Bulut 2 dinleyicisiyle alır.
//  • musteriYansit: her Bulut 2 işleminden sonra, işlemin dokunduğu MÜŞTERİ carileri için musteri_veri/{uid} sunucuda yeniden yazılır (bakiye, son
//    satışlar, açık siparişler) ve portal siparişinin durumu (onaylandı / reddedildi) siparisler belgesine işlenir. Okuma anı damgası: eski okumanın
//    sonucu yenisinin üzerine yazılmaz. İstemci (yönetici cihazı) bu kipte musteri_veri'ye ve siparis durumuna YAZAMAZ (kurallar) → çift yayın yok.
const portalAcikMi = async (kok) => { const s = await kok.get(); return !!(s.exists && s.data().portalSunucu === true); };
const islemBelgesi = (id, aciklama, kayitlar) => ({ id, grup: id, parca: 1, parcaSayisi: 1, surum: 1, kul: 'sunucu', cihaz: 'sunucu', tarih: Date.now(), aciklama, lokId: null,
  etki: {}, anahtarlar: [], tur: 'genel', kesik: 0, cariAnahtar: null, kasaAnahtar: null, kayitlar, skalerler: [], zaman: FieldValue.serverTimestamp(), sunucu: true, denetim: 'uyumlu' });
export const portalSiparisAl = onDocumentCreated({ document: 'siparisler/{id}', region: BOLGE }, async (ev) => {
  const o = ev.data && ev.data.data(); if (!o) return;
  const iid = String(o.magaza || 'iqbasics').replace(/[^A-Za-z0-9_-]/g, ''); const kok = vt.collection('isletme').doc(iid);
  if (!(await portalAcikMi(kok))) return;   /* bayrak kapalı: eski yol (yönetici cihazı çeker) */
  const ref = ev.data.ref, zaman = Date.now();
  const ks = o.uid ? await vt.collection('kullanicilar').doc(String(o.uid)).get() : null; const k = ks && ks.exists ? ks.data() : null;
  if (!k || k.onay !== true || !['musteri', 'calisan'].includes(k.rol)) { await ref.set({ durum: 'red', redNedeni: 'hesap onaylı müşteri değil', islendi: FieldValue.serverTimestamp() }, { merge: true }); return; }
  const istek = o.tip === 'istek', L = istek ? 'stokBildirim' : 'bekleyenPortal';
  const kayit = istek ? stokIstegiKaydi(ev.params.id, o, zaman) : portalBekleyenKaydi(ev.params.id, o, k.rol === 'musteri' ? (+k.cariId || 0) : 0, zaman);
  const opId = 'ps-' + ev.params.id;
  await vt.runTransaction(async (tx) => { const iref = kok.collection('islemler').doc(opId); if ((await tx.get(iref)).exists) return;
    tx.create(iref, islemBelgesi(opId, istek ? 'Portal stok isteği (sunucu)' : 'Portal siparişi (sunucu)', [L + '/' + kayit.id]));
    tx.set(kok.collection('k_' + L).doc(String(kayit.id)), kayitBelgesi({ L, id: kayit.id, j: kararliJSON(kayitTemizle(L, kayit)) }, opId, zaman));
    tx.set(ref, { alindi: FieldValue.serverTimestamp(), bpId: kayit.id }, { merge: true }); });
});
async function musteriBelgesiYaz(kok, cariId, opId, okumaBas) {
  const q = await vt.collection('kullanicilar').where('cariId', '==', isNaN(+cariId) ? cariId : +cariId).get();
  const uidler = q.docs.filter(d => d.data().rol === 'musteri' && d.data().onay === true).map(d => d.id); if (!uidler.length) return 0;
  const idv = isNaN(+cariId) ? cariId : +cariId;
  const ozRef = (a) => kok.collection('ozet').doc('c|' + encodeURIComponent(String(cariId)) + '|' + a);   /* v190: TL / USD / EUR ayrı özetler */
  const [cs, oz, ozU, ozE, sq, mq] = await Promise.all([kok.collection('k_cariler').doc(String(cariId)).get(), ozRef('bakiye').get(), ozRef('bakiyeUSD').get(), ozRef('bakiyeEUR').get(),
    kok.collection('k_satislar').where('q_mid', '==', idv).orderBy('q_tarih', 'desc').limit(60).get(),
    kok.collection('k_musSiparis').where('q_mid', '==', idv).orderBy('q_tarih', 'desc').limit(200).get()]);   /* dizin: firestore.v2.indexes.json (q_mid, q_tarih desc) */
  const coz = (d) => { const x = d.data(); if (!x || !x.j) return null; try { return JSON.parse(x.j); } catch (e) { return null; } };
  const cari = cs.exists ? coz(cs) : null; if (!cari) return 0;
  const dg = (d) => (d.exists ? +d.data().deger || 0 : 0);
  const belge = { ...musteriBelgesi({ cari, bakiyeKurus: dg(oz), dovizKurus: { USD: dg(ozU), EUR: dg(ozE) }, satislar: sq.docs.map(coz).filter(Boolean), siparisler: mq.docs.map(coz).filter(Boolean), zaman: Date.now() }),
    kaynak: 'sunucu', islem: opId, okuma: okumaBas };
  await Promise.all(uidler.map(uid => vt.runTransaction(async (tx) => { const r = vt.collection('musteri_veri').doc(uid); const e = await tx.get(r);
    if (e.exists && +e.data().okuma > okumaBas) return;   /* daha YENİ bir okumanın sonucu zaten yazılmış — eski okuma onu ezmez */
    tx.set(r, belge); })));
  return uidler.length; }
export const musteriYansit = onDocumentCreated({ document: 'isletme/{iid}/islemler/{id}', region: BOLGE }, async (ev) => {
  const op = ev.data && ev.data.data(); if (!op) return; const kok = vt.collection('isletme').doc(ev.params.iid);
  if (!(await portalAcikMi(kok))) return;
  const okumaBas = Date.now(), cariler = new Set(), durum = [];
  for (const k of op.anahtarlar || []) { const a = anahtarCoz(k); if (a && a.L === 'cariler') cariler.add(String(a.id)); }
  const ilgili = (op.kayitlar || []).filter(y => /^(musSiparis|satislar|hareketler|bekleyenPortal|cariler)\//.test(y));
  const bulutlar = new Set(), silinenBp = [];
  await Promise.all(ilgili.map(async (yol) => { const i = yol.indexOf('/'); const L = yol.slice(0, i), id = yol.slice(i + 1);
    const s = await kok.collection('k_' + L).doc(id).get(); const d = s.exists ? s.data() : null; if (L === 'cariler') cariler.add(id);
    if (L === 'bekleyenPortal' && d && d._s) { silinenBp.push(isNaN(+id) ? id : +id); return; }
    let r = null; try { r = d && d.j ? JSON.parse(d.j) : null; } catch (e) { r = null; } if (!r) return;
    for (const a of ['mid', 'cariId']) if (r[a] != null && +r[a]) cariler.add(String(r[a]));
    if ((L === 'satislar' || L === 'musSiparis') && r.bulutId) bulutlar.add(String(r.bulutId)); }));
  /* portal siparişinin durumu: aynı işlemde siparişe / satışa dönüştüyse onaylandı, yalnız kaldırıldıysa reddedildi */
  for (const b of bulutlar) durum.push([b, 'onaylandi']);
  for (const bp of silinenBp) { const q = await vt.collection('siparisler').where('bpId', '==', bp).limit(1).get(); for (const d of q.docs) if (!bulutlar.has(d.id)) durum.push([d.id, 'red']); }
  await Promise.all(durum.map(([id, dr]) => vt.collection('siparisler').doc(id).set({ durum: dr, islendi: FieldValue.serverTimestamp() }, { merge: true }).catch(() => {})));
  for (const c of cariler) { try { await musteriBelgesiYaz(kok, c, ev.params.id, okumaBas); } catch (e) { console.warn('musteriYansit', c, e && e.message); } }
});

// Mutabakat: bütün işlemlerden özetleri (bakiye/stok) yeniden hesaplar ve sunucudakilerle karşılaştırır — yalnız onaylı yönetici/ortak
export const mutabakat = onCall({ region: BOLGE }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'giriş gerekli');
  const k = await vt.collection('kullanicilar').doc(req.auth.uid).get();
  if (!k.exists || !['admin', 'ortak'].includes(k.data().rol) || k.data().onay !== true) throw new HttpsError('permission-denied', 'yalnız yönetici');
  const iid = String((req.data && req.data.iid) || 'iqbasics').replace(/[^A-Za-z0-9_-]/g, '');
  const kok = vt.collection('isletme').doc(iid);
  const [is, oz] = await Promise.all([kok.collection('islemler').get(), kok.collection('ozet').get()]);   /* v209: eski 8 belgeli senkron (veri/*) kaldırıldı — eski yol denetimi de düştü */
  const ozet = {}; oz.docs.forEach((d) => { const v = +d.data().deger || 0; if (v) ozet[d.id] = v; });
  const r = dogrula(is.docs.map((d) => ({ id: d.id, etki: d.data().etki || {} })), ozet);
  await kok.collection('denetim').doc('_mutabakat').set({ tamam: r.tamam, sorun: r.sorun.slice(0, 200), ciftIslem: r.ciftIslem, islemSayisi: r.islemSayisi, anahtarSayisi: r.anahtarSayisi, isteyen: req.auth.uid, z: FieldValue.serverTimestamp() });
  return { tamam: r.tamam, sorunSayisi: r.sorun.length, islemSayisi: r.islemSayisi };
});

// ---- v241 MÜŞTERİ TELEFON BİLDİRİMİ: satışın aşaması değişince / hazırlıkta eksik çıkınca (hangi cihaz yaparsa yapsın — yönetici kapalı, depocu işaretledi)
//  • musteri_veri/{uid}.canliTakip.{satış}: portal "Hesabım" ekranındaki aşama hemen güncellenir (yönetici cihazı belgeyi baştan yazınca bu alan düşer, aynı bilgi gecmis'te gelir)
//  • musteri_cihaz/{uid}.jetonlar: müşterinin bildirime izin verdiği cihazlar. Gönderilenler isletme/{iid}/bildirim/{satış} belgesinde (istemciye kapalı) → tekrar bildirim yok.
//  Para / stok / satış kaydına YAZMAZ. Portal sunucu kipinden (portalSunucu) bağımsız çalışır.
async function cihazlaraGonder(uid, veri, iz) {
  const cr = vt.collection('musteri_cihaz').doc(uid), c = await cr.get(), jetonlar = ((c.exists && c.data().jetonlar) || []).filter(x => typeof x === 'string' && x).slice(-10);
  if (!jetonlar.length) return;
  const r = await getMessaging().sendEachForMulticast({ tokens: jetonlar, data: veri, webpush: { headers: { Urgency: 'high', TTL: '86400' } } });
  const olu = jetonlar.filter((_, i) => r.responses[i].error && r.responses[i].error.code === 'messaging/registration-token-not-registered');   /* uygulama silinmiş / izin kaldırılmış */
  if (olu.length) await cr.update({ jetonlar: FieldValue.arrayRemove(...olu) });
  if (r.failureCount > olu.length) console.warn(iz, r.responses.filter(x => x.error).map(x => x.error.code)); }
async function satisBildir(kok, sid) {
  const d = await kok.collection('k_satislar').doc(sid).get(); let s = null; try { s = d.exists && d.data().j ? JSON.parse(d.data().j) : null; } catch (e) { s = null; }
  const takip = d.exists && !d.data()._s ? satisTakip(s) : null; if (!takip || !s.mid) return;
  const q = await vt.collection('kullanicilar').where('cariId', '==', isNaN(+s.mid) ? s.mid : +s.mid).get();
  const uidler = q.docs.filter(x => x.data().rol === 'musteri' && x.data().onay === true).map(x => x.id); if (!uidler.length) return;
  await Promise.all(uidler.map(u => vt.collection('musteri_veri').doc(u).update(new FieldPath('canliTakip', sid), takip).catch(() => {})));   /* belge henüz yoksa yönetici cihazı yazar */
  const ref = kok.collection('bildirim').doc(sid);
  const k = await vt.runTransaction(async (tx) => { const e = await tx.get(ref), karar = bildirimKarari(s, e.exists ? e.data() : null, Date.now());
    if (karar) tx.set(ref, { ...karar.gonderilen, baslik: karar.baslik, govde: karar.govde, zaman: FieldValue.serverTimestamp() }); return karar; });
  if (!k) return;
  for (const u of uidler) await cihazlaraGonder(u, { baslik: k.baslik, govde: k.govde, etiket: 'siparis-' + sid }, 'siparisBildir ' + sid); }
export const siparisBildir = onDocumentCreated({ document: 'isletme/{iid}/islemler/{id}', region: BOLGE }, async (ev) => {
  const op = ev.data && ev.data.data(); if (!op) return; const kok = vt.collection('isletme').doc(ev.params.iid);
  const satislar = [...new Set((op.kayitlar || []).filter(y => typeof y === 'string' && y.startsWith('satislar/')).map(y => y.slice(9)))];
  if (satislar.length > 50) return;   /* ilk yükleme / toplu aktarma: bildirim konusu değil */
  for (const sid of satislar) { try { await satisBildir(kok, sid); } catch (e) { console.warn('siparisBildir', sid, e && e.message); } }
});

// ---- v279 DEPOCU TELEFON BİLDİRİMİ: yeni toplama emri ve öbür depodan istenen / yola çıkan mal — yalnız ilgili deponun depocusuna, uygulama kapalıyken de.
//  Depocunun yeri musteri_cihaz/{uid}.lok (uygulama yazar). Her iş bir kez: isletme/{iid}/bildirim/{anahtar}. Stok / satış kaydına YAZMAZ.
const yerler = async (kok) => { const ls = await kok.collection('ayar').doc('lokasyonlar').get(); return ls.exists && ls.data().j ? JSON.parse(ls.data().j) : []; };
async function depoyaBildir(kok, L, kayit, yapan) { if (!depoBildirimi(L, kayit, [], Date.now())) return;
  const b = depoBildirimi(L, kayit, await yerler(kok), Date.now());
  const q = await vt.collection('kullanicilar').where('rol', '==', 'depocu').get(), kisiler = await Promise.all(q.docs.filter(x => x.data().onay === true && x.id !== yapan).map(async x => { const c = await vt.collection('musteri_cihaz').doc(x.id).get(); return { uid: x.id, lok: (c.exists && c.data().lok) || '' }; }));
  if (!kisiler.length) return; const ref = kok.collection('bildirim').doc(b.anahtar), hedef = depoHedef(kisiler, b.lok);
  const yeni = await vt.runTransaction(async (tx) => { if ((await tx.get(ref)).exists) return false; tx.set(ref, { baslik: b.baslik, govde: b.govde, lok: b.lok, hedef, zaman: FieldValue.serverTimestamp() }); return true; });
  if (yeni) await Promise.all(hedef.map(u => cihazlaraGonder(u, { baslik: b.baslik, govde: b.govde, etiket: 'is-' + b.ac, ac: b.ac }, 'depoBildir ' + b.ac).catch(e => console.warn('depoBildir', b.ac, e && e.message)))); }
// v284: depocu "rafta yok" deyince patron + ortağa (işaretleyenin kendisine değil); aynı işlev, her sayım bir kez.
async function rafEksigiBildir(kok, L, kayit, yapan) { if (!rafBildirimi(L, kayit, [], Date.now())) return; const b = rafBildirimi(L, kayit, await yerler(kok), Date.now());
  const q = await vt.collection('kullanicilar').where('rol', 'in', ['admin', 'ortak']).get(), hedef = q.docs.filter(x => x.data().onay === true && x.id !== yapan).map(x => x.id); if (!hedef.length) return;
  const ref = kok.collection('bildirim').doc(b.anahtar), yeni = await vt.runTransaction(async (tx) => { if ((await tx.get(ref)).exists) return false; tx.set(ref, { baslik: b.baslik, govde: b.govde, hedef, zaman: FieldValue.serverTimestamp() }); return true; });
  if (yeni) await Promise.all(hedef.map(u => cihazlaraGonder(u, { baslik: b.baslik, govde: b.govde, etiket: b.etiket, ac: 'raf' }, 'rafBildir ' + b.anahtar).catch(e => console.warn('rafBildir', b.anahtar, e && e.message)))); }
export const depoBildir = onDocumentCreated({ document: 'isletme/{iid}/islemler/{id}', region: BOLGE }, async (ev) => {
  const op = ev.data && ev.data.data(); if (!op) return; const kok = vt.collection('isletme').doc(ev.params.iid);
  const isler = [...new Set((op.kayitlar || []).filter(y => typeof y === 'string' && /^(satislar|transferler)\//.test(y)))]; if (isler.length > 50) return;   /* ilk yükleme / toplu aktarma */
  for (const y of isler) { const i = y.indexOf('/'), L = y.slice(0, i); try { const d = await kok.collection('k_' + L).doc(y.slice(i + 1)).get(); if (!d.exists || d.data()._s || !d.data().j) continue; const kayit = JSON.parse(d.data().j);
    for (const f of [depoyaBildir, rafEksigiBildir]) await f(kok, L, kayit, op.kul).catch(e => console.warn('depoBildir', y, e && e.message)); } catch (e) { console.warn('depoBildir', y, e && e.message); } }
});

// ---- v269 YÖNETİCİ TELEFON BİLDİRİMİ: müşteri sipariş verince (yönetici + ortak) / kayıt olunca (yönetici). Uygulama kapalıyken de gider.
//  Cihaz anahtarı kişinin kendi musteri_cihaz/{uid} belgesindedir. Hiçbir kayda yazmaz. İşlev iki kez tetiklense de etiket aynı → telefonda tek bildirim.
async function yonetimeBildir(tur, id, kayit) { const b = yonetimBildirimi(tur, kayit); if (!b) return;
  const q = await vt.collection('kullanicilar').where('rol', 'in', b.roller).get();
  await Promise.all(q.docs.filter(d => d.data().onay === true).map(d => cihazlaraGonder(d.id, { baslik: b.baslik, govde: b.govde, etiket: 'yeni-' + tur + '-' + id, yonetim: tur }, 'yonetimeBildir ' + tur + ' ' + id)
    .catch(e => console.warn('yonetimeBildir', tur, id, e && e.message)))); }
export const yeniSiparisBildir = onDocumentCreated({ document: 'siparisler/{id}', region: BOLGE }, (ev) => yonetimeBildir('siparis', ev.params.id, ev.data && ev.data.data()));
export const yeniKayitBildir = onDocumentCreated({ document: 'kullanicilar/{id}', region: BOLGE }, (ev) => yonetimeBildir('kayit', ev.params.id, ev.data && ev.data.data()));

// ---- v273 RET / İPTAL BİLDİRİMİ: yönetici müşterinin siparişini / ürün isteğini reddedince ya da siparişini iptal edince müşteriye sebebiyle gider (uygulama kapalıyken de).
//  Hiçbir kayda yazmaz; etiket uygulamadaki bildirimle aynı → telefonda tek bildirim.
export const retBildir = onDocumentUpdated({ document: 'siparisler/{id}', region: BOLGE }, async (ev) => {
  const b = ev.data && retBildirimi(ev.data.before.data(), ev.data.after.data(), Date.now()); if (!b) return;
  const k = await vt.collection('kullanicilar').doc(b.uid).get(); if (!k.exists || k.data().onay !== true) return;
  await cihazlaraGonder(b.uid, { baslik: b.baslik, govde: b.govde, etiket: 'ret-' + ev.params.id }, 'retBildir ' + ev.params.id)
    .catch(e => console.warn('retBildir', ev.params.id, e && e.message));
});
