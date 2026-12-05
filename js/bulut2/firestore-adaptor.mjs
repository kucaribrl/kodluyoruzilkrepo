// IQ Basics — BULUT 2 · Firestore adaptörü (compat SDK). Motorun konuştuğu tek Firestore katmanı.
// Yol düzeni (isletme/{iid} altında): islemler/{id} · ozet/{anahtar} · k_{liste}/{id} · ayar/{alan}
// Eski 8 domen belgesi (isletme/{iid}/veri/{domen}) bu adaptörce OKUNMAZ ve YAZILMAZ.
import { sorguAlanlari, islemImzasi, islemKimligiTuret, ISLEM_EK, islemKimligiRastgele, modelYeterli, surumYeterli } from './cekirdek.mjs';

const KALICI_RED = ['permission-denied', 'invalid-argument', 'failed-precondition', 'already-exists', 'out-of-range', 'not-found', 'unauthenticated', 'resource-exhausted'];

// ozetTurleri: dinlenecek özet türleri (rolün okuyabildikleri; yönetici hepsi) — kurallar sorguyu bütün olarak denetlediği için şart
// z: her özet / kayıt / ayar belgesinde SUNUCU zamanı. Katılan cihaz önce sayfa sayfa okur, sonra yalnız z > son görülen zamanı dinler
// (büyük koleksiyonu tek dinleyiciyle baştan çekmek hem pahalı hem emülatörün kanal sınırını aşıyor; yeniden açılışta yalnız aradaki değişiklik okunur).
// Gerçek projede gereken bileşik dizin: ozet (t ASC, z ASC) — firestore.v2.indexes.json
// sunucu (isteğe bağlı): { url, token() } → işlemler GÜVENİLİR SUNUCU KATMANINA (functions/islemUygula) gönderilir; istemci doğrudan yazmaz.
// Bu kipte SDK'nın yerel gecikme telafisi yoktur (yazım SDK'dan geçmez) → yerelTelafi=false: motor bekleyen işlemlerin etkisini kendisi ekler.
// SUNUCU ZORUNLU KİPİ GÜVENLİĞİ (v187):
//  • İşlev yoksa / yayınlanmamışsa (HTTP 404) ya da ulaşılamıyorsa işlem 'gecici' (kod sunucuYok / ag) kalır: kuyrukta BEKLER, doğrudan Firestore'a
//    ya da eski senkron yoluna ASLA yazılmaz, cihazdaki değişiklik geri alınmaz.
//  • Doğrudan kipteki cihaz (bayrağı eski / okunamamış) kuraldan "izin yok" alırsa işletme belgesi yeniden okunur; sunucuZorunlu açıksa adaptör
//    sunucuBul() ile sunucu kipine geçer ve işlem 'gecici' döner (reddedilip geri alınmaz) → motor aynı işlemi sunucuya gönderir.
export function firestoreAdaptor({ fs, FieldValue, Timestamp, FieldPath, iid, ozetTurleri = ['c', 'h', 'u', 'm'], listeSuzgec = {}, sayfa = 500, ortusme = 5000, sunucu = null, sunucuBul = null, sunucuyaGecti = null }) {
  const kok = fs.collection('isletme').doc(iid);
  const islemRef = (id) => kok.collection('islemler').doc(id);
  const kayitBelge = (x, opId, m) => {
    if (x.j == null) return { j: null, _s: true, _op: opId, _m: m, z: FieldValue.serverTimestamp() };
    const d = { j: x.j, _op: opId, _m: m, z: FieldValue.serverTimestamp() }; let r = null; try { r = JSON.parse(x.j); } catch (e) { /* düz metin */ }
    Object.assign(d, sorguAlanlari(x.L, r));   /* v194: satışta q_tutar / q_kalem aynası (kurallar para / stok değişikliğini bununla görür) */
    return d; };
  const opTemiz = (op) => ({ id: op.id, grup: op.grup, parca: op.parca, parcaSayisi: op.parcaSayisi, surum: op.surum, ...(Number.isInteger(op.model) ? { model: op.model } : {}), ...(Number.isInteger(op.uyg) ? { uyg: op.uyg } : {}), kul: op.kul, cihaz: op.cihaz, tarih: op.tarih, aciklama: op.aciklama || '', lokId: op.lokId || null,
    etki: op.etki, anahtarlar: op.anahtarlar, kayitlar: op.kayitlar.map(x => ({ L: x.L, id: x.id, j: x.j, ...(x.o !== undefined ? { o: x.o } : {}) })), skalerler: op.skalerler.map(x => ({ ad: x.ad, j: x.j })), tur: op.tur || 'genel', kesik: op.kesik || 0,
    cariAnahtar: op.cariAnahtar || null, kasaAnahtar: op.kasaAnahtar || null });
  async function sunucuUygula(op) {
    const url = typeof sunucu.url === 'function' ? sunucu.url() : sunucu.url;
    let tok; try { tok = await sunucu.token(); } catch (e) { return { sonuc: 'gecici', kod: 'kimlik', mesaj: String(e && e.message || e) }; }
    let r; try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ data: { iid, op: opTemiz(op) } }) }); }
    catch (e) { return { sonuc: 'gecici', kod: 'ag', mesaj: 'sunucuya ulaşılamadı' }; }
    let j = {}; try { j = await r.json(); } catch (e) { /* gövde yok */ }
    if (r.status === 404 || (j && j.error && ['NOT_FOUND', 'UNIMPLEMENTED'].includes(j.error.status) && !j.error.details)) return { sonuc: 'gecici', kod: 'sunucuYok', mesaj: 'sunucu işlevi (islemUygula) bulunamadı — yayınlanmamış olabilir; işlem cihazda bekletiliyor, doğrudan yazılmaz' };
    if (!r.ok) { const st = j && j.error && j.error.status; if (r.status >= 500 || !st || st === 'UNAVAILABLE' || st === 'DEADLINE_EXCEEDED') return { sonuc: 'gecici', kod: 'http ' + r.status }; return { sonuc: 'red', kod: st, mesaj: String(j.error.message || '').slice(0, 300) }; }
    const res = (j && j.result) || {}; if (res.sonuc === 'tamam' || res.sonuc === 'zaten') return { sonuc: res.sonuc };
    const tum = JSON.stringify(res.ihlal || res.bulgu || '');   /* kimlik çakışması kesilen metinde kaybolmasın: ayrı kodla bildirilir (uygulama satışı yeni kimlikle yeniden gönderir) */
    return { sonuc: 'red', kod: res.kod === 'islemKimligiCakisti' ? res.kod : /kimlik çakışması/.test(tum) ? 'kimlikCakismasi' : (res.kod || 'sunucu'), mesaj: tum.slice(0, 300) }; }
  async function uygula(op) { const r = await uygula1(op); if (r.sonuc !== 'red' || r.kod !== 'islemKimligiCakisti' || ISLEM_EK.test(op.id)) return r;
    op.id = islemKimligiTuret(op); return uygula1(op); }
  async function uygula1(op) {
    if (sunucu) return sunucuUygula(op);
    const r0 = await dogrudanUygula(op);
    if (r0.sonuc === 'red' && r0.kod === 'permission-denied' && sunucuBul) { let zorunlu = false;
      try { const d = await fs.collection('isletme').doc(iid).get({ source: 'server' }); zorunlu = !!(d.exists && d.data().sunucuZorunlu === true); } catch (e) { /* okunamadı: red olduğu gibi */ }
      if (zorunlu) { const cfg = sunucuBul(); if (cfg) { sunucu = cfg; nesne.tur = 'sunucu'; nesne.yerelTelafi = false; nesne.yazimlariBekle = () => Promise.resolve(); try { sunucuyaGecti && sunucuyaGecti(); } catch (e) { /* uygulama */ }
        return { sonuc: 'gecici', kod: 'sunucuZorunlu', mesaj: 'işletme güvenilir sunucu kipinde — işlem doğrudan yazılmadı, sunucuya gönderilecek' }; } } }
    return r0; }
  async function dogrudanUygula(op) {
    const b = fs.batch();
    b.set(islemRef(op.id), { id: op.id, imza: islemImzasi(op), grup: op.grup, parca: op.parca, parcaSayisi: op.parcaSayisi, surum: op.surum, ...(Number.isInteger(op.model) ? { model: op.model } : {}), ...(Number.isInteger(op.uyg) ? { uyg: op.uyg } : {}), kul: op.kul, cihaz: op.cihaz, tarih: op.tarih,
      aciklama: op.aciklama || '', lokId: op.lokId || null, etki: op.etki, anahtarlar: op.anahtarlar,
      tur: op.tur || 'genel', kesik: op.kesik || 0, cariAnahtar: op.cariAnahtar || null, kasaAnahtar: op.kasaAnahtar || null,
      kayitlar: op.kayitlar.map(x => x.L + '/' + x.id), skalerler: op.skalerler.map(x => x.ad), zaman: FieldValue.serverTimestamp() });
    for (const [k, d] of Object.entries(op.etki)) b.set(kok.collection('ozet').doc(k), { deger: FieldValue.increment(d), son: op.id, t: k[0], z: FieldValue.serverTimestamp() }, { merge: true });
    for (const x of op.kayitlar) b.set(kok.collection('k_' + x.L).doc(String(x.id)), kayitBelge(x, op.id, op.tarih));
    for (const x of op.skalerler) b.set(kok.collection('ayar').doc(x.ad), { j: x.j, _op: op.id, _m: op.tarih, z: FieldValue.serverTimestamp() });
    try { await b.commit(); return { sonuc: 'tamam' }; }
    catch (e) { const kod = e && e.code;
      if (KALICI_RED.includes(kod)) { try { const s = await islemRef(op.id).get({ source: 'server' }); if (s.exists) { const i = s.data().imza;
          if (i && i !== islemImzasi(op) && s.data().imzaSon !== islemImzasi(op) && islemKimligiRastgele(op.id)) return { sonuc: 'red', kod: 'islemKimligiCakisti', mesaj: 'bu işlem kimliği sunucuda BAŞKA içerikli bir işleme ait — uygulanmadı' };
          return { sonuc: 'zaten', kod }; } }
        catch (x) { if (x && x.code === 'permission-denied') return { sonuc: 'red', kod, mesaj: 'yetki yok: ' + String(e && e.message || e).slice(0, 240) };   // denetim de yasak → kesin red
          return { sonuc: 'gecici', kod: 'denetlenemedi', mesaj: String(x && x.message || x) }; }
        if (kod === 'permission-denied') {   /* v191–v192: ret nedeni işletme belgesinden (muhasebeModeli → modelEski, enAzSurum / engelliSurumler → surumEski) */
          let mm = null, en = 0, eng = []; try { const i = await kok.get({ source: 'server' }); if (i.exists) { mm = +(i.data().muhasebeModeli || 0); en = +(i.data().enAzSurum || 0); eng = Array.isArray(i.data().engelliSurumler) ? i.data().engelliSurumler : []; } } catch (x) { /* okunamadı */ }
          if ((mm == null || mm >= 2) && !modelYeterli(op)) return { sonuc: 'red', kod: 'modelEski', mesaj: 'işlem eski muhasebe modeliyle oluşturulmuş (v190 öncesi uygulama) — kurallar reddetti; dönüştürülmedi' };
          if (!surumYeterli(op, en, eng)) return { sonuc: 'red', kod: 'surumEski', mesaj: 'işlemi üreten uygulama sürümü (' + (op.uyg || 'yok') + ') işletmece izinli değil (en az ' + en + (eng.length ? ', engelli: ' + eng.join(',') : '') + ') — kurallar reddetti; uygulamayı güncelleyin' }; }
        return { sonuc: 'red', kod, mesaj: String(e && e.message || e).slice(0, 300) }; }
      return { sonuc: 'gecici', kod, mesaj: String(e && e.message || e).slice(0, 300) }; }
  }
  const zMs = (d) => d && d.z && typeof d.z.toMillis === 'function' ? d.z.toMillis() : null;
  const ozetQ = () => ozetTurleri.length === 4 ? kok.collection('ozet') : kok.collection('ozet').where('t', 'in', ozetTurleri);
  const cevir = {
    ozet: (id, d) => ({ t: 'ozet', v: { k: id, v: d ? (+d.deger || 0) : 0, z: zMs(d), son: d && d.son || null } }),   /* v192: son = belgeyi son değiştiren işlem (motor kendi yansımasını tanır) */
    kayit: (L) => (id, d) => ({ t: 'kayit', v: { L, id, j: d && !d._s ? d.j : null, z: zMs(d), op: d && d._op || null } }),
    ayar: (alanlar) => (id, d) => d && alanlar.skalerler.includes(id) ? { t: 'skaler', v: { ad: id, j: d.j, z: zMs(d) } } : null };
  const kaynaklar = (alanlar) => [...(ozetTurleri.length ? [{ ad: 'ozet', q: ozetQ(), c: cevir.ozet, meta: true }] : []),
    ...alanlar.listeler.map(L => ({ ad: L, q: listeSuzgec[L] ? kok.collection('k_' + L).where(...listeSuzgec[L]) : kok.collection('k_' + L), c: cevir.kayit(L) })), { ad: 'ayar', q: kok.collection('ayar'), c: cevir.ayar(alanlar) }];
  // Bütün veriyi SAYFA SAYFA oku (katılım). Her sayfa ayrı paket → motor.gelen.
  // Dönen değer: bundan SONRAKİ değişikliklerin dinleneceği sunucu zamanı (ms). Okuma sürerken yazılan belge, daha önce okunmuş bir
  // sayfaya düşmüş olabilir → en büyük görülen zamandan okuma SÜRESİ kadar geri gidilir (dinleyici o belgeleri yeniden getirir; uygulama idempotent).
  async function tumunuOku(alanlar, cb) {
    let enBuyuk = 0; const bas = Date.now();
    for (const k of kaynaklar(alanlar)) { let son = null;
      for (;;) { let q = k.q.orderBy(FieldPath ? FieldPath.documentId() : '__name__').limit(sayfa); if (son) q = q.startAfter(son);
        const s = await q.get({ source: 'server' }); if (s.empty) break;
        const p = { ozet: [], kayit: [], skaler: [] }; for (const d of s.docs) { const x = k.c(d.id, d.data()); if (x) { p[x.t].push(x.v); if (x.v.z > enBuyuk) enBuyuk = x.v.z; } }
        cb(p); son = s.docs[s.docs.length - 1]; if (s.size < sayfa) break; } }
    return enBuyuk ? enBuyuk - (Date.now() - bas) : null; }
  // Dinleyiciler: içerik değişimleri (bekleyen yerel yazımlar dahil — SDK'nın görünümü) pakete çevrilir. sonra (ms) verilirse yalnız z > sonra − örtüşme.
  function dinle(alanlar, cb, hataCb, baglantiCb, { sonra = null } = {}) {
    const kapat = [];
    for (const k of kaynaklar(alanlar)) { const q = sonra && Timestamp ? k.q.where('z', '>', Timestamp.fromMillis(Math.max(0, sonra - ortusme))) : k.q;
      kapat.push(q.onSnapshot(k.meta ? { includeMetadataChanges: true } : {}, (snap) => {
        if (k.meta && baglantiCb) baglantiCb(!snap.metadata.fromCache);
        const p = { ozet: [], kayit: [], skaler: [] }; let n = 0;
        for (const ch of snap.docChanges()) { const x = k.c(ch.doc.id, ch.type === 'removed' ? null : ch.doc.data()); if (x && !(ch.type === 'removed' && sonra)) { p[x.t].push(x.v); n++; } }   // filtreden çıkan belge silinmiş DEĞİLDİR
        if (n) cb(p); }, (e) => hataCb && hataCb(k.ad, e))); }
    return () => kapat.forEach(f => { try { f(); } catch (e) { /* kapalı */ } });
  }
  // Reddedilen / başka cihazca uygulanmış işlemden sonra: etkilenen belgelerin SUNUCUDAKİ hali (okunamayanlar atlanır)
  async function yenidenOku(op) { const p = { ozet: [], kayit: [], skaler: [] };
    await Promise.all([...op.anahtarlar.map(async (k) => { try { const s = await kok.collection('ozet').doc(k).get({ source: 'server' }); p.ozet.push({ k, v: s.exists ? (+s.data().deger || 0) : 0, z: s.exists ? zMs(s.data()) : null, son: s.exists ? s.data().son || null : null }); } catch (e) { /* okunamaz */ } }),
      ...op.kayitlar.map(async (x) => { try { const s = await kok.collection('k_' + x.L).doc(String(x.id)).get({ source: 'server' }); const d = s.exists ? s.data() : null; p.kayit.push({ L: x.L, id: String(x.id), j: d && !d._s ? d.j : null }); } catch (e) { /* okunamaz */ } }),
      ...op.skalerler.map(async (x) => { try { const s = await kok.collection('ayar').doc(x.ad).get({ source: 'server' }); if (s.exists) p.skaler.push({ ad: x.ad, j: s.data().j }); } catch (e) { /* okunamaz */ } })]);
    return p; }
  const varMi = async (id) => (await islemRef(id).get({ source: 'server' })).exists;
  const bosMu = async () => (await kok.collection('islemler').limit(1).get({ source: 'server' })).empty;
  const yazimlariBekle = () => fs.waitForPendingWrites();
  // Doğrulama okumaları: kurallar gereği yalnız yönetici + ortak bütün işlemleri/özetleri okuyabilir
  // sonra (ms): yalnız o andan sonra SUNUCUYA ulaşan işlemler (gün sonu mutabakatı, v192) — tek alanlı aralık sorgusu, ek dizin gerekmez
  async function islemleriOku({ anahtar, sonra } = {}) { let q = kok.collection('islemler'); if (anahtar) q = q.where('anahtarlar', 'array-contains', anahtar); else if (sonra != null && Timestamp) q = q.where('zaman', '>', Timestamp.fromMillis(sonra));
    const s = await q.get({ source: 'server' }); return s.docs.map(d => ({ id: d.id, etki: d.data().etki || {}, tarih: d.data().tarih, zaman: zMs({ z: d.data().zaman }), aciklama: d.data().aciklama, kul: d.data().kul, cihaz: d.data().cihaz || null, tur: d.data().tur || 'genel' })); }
  // sunucu denetiminin UYUŞMAZ bulduğu işlemler (islemDenetle / islemUygula yazar; yalnız yönetici okur)
  async function denetimOku() { const s = await kok.collection('denetim').where('sonuc', '==', 'uyusmaz').get({ source: 'server' }); return s.docs.map(d => ({ id: d.id, ...d.data() })); }
  // ileZaman (v192 gün sonu kapanışı): tek sorgu = tutarlı görüntü; z = görüntüdeki en yeni sunucu zamanı (bundan sonraki işlemler görüntüde YOK)
  async function ozetOku({ anahtar, ileZaman } = {}) { if (anahtar) { const s = await kok.collection('ozet').doc(anahtar).get({ source: 'server' }); return s.exists ? { [anahtar]: +s.data().deger || 0 } : {}; }
    const s = await kok.collection('ozet').get({ source: 'server' }); const o = {}; let z = 0; s.docs.forEach(d => { const v = +d.data().deger || 0; if (v) o[d.id] = v; const t = zMs(d.data()); if (t > z) z = t; }); return ileZaman ? { ozet: o, z: z || null } : o; }
  const nesne = { tur: sunucu ? 'sunucu' : 'firestore', yerelTelafi: !sunucu, uygula, dinle, tumunuOku, varMi, bosMu, yazimlariBekle: sunucu ? () => Promise.resolve() : yazimlariBekle, yenidenOku, islemleriOku, denetimOku, ozetOku };
  return nesne;
}
