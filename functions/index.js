// IQ Basics — BULUT 2 · GÜVENİLİR SUNUCU KATMANI (Cloud Functions). YAYINLANMADI — yalnız emülatörde sınandı (test/emulator/40g).
// Kural dili döngü kuramadığı için istemcinin bildirdiği etkinin İÇERİKLE tutarlılığı (satış toplamı ↔ cari, satış kalemleri ↔ stok,
// kasa ↔ kasa hareketleri, tür sınırları) burada denetlenir. İstemci kodundan bağımsızdır: aynı saf mantık (js/bulut2/denetim.mjs)
// sunucu tarafında, sunucudaki kayıtlarla çalışır. Sonuç isletme/{iid}/denetim/{işlem} belgesine yazılır (yalnız yönetici okur;
// istemci yazamaz — kurallar). Uyuşmazlık işlemi geri ALMAZ (çevrimdışı-öncelikli mimari): yöneticiye görünür, mutabakatla izlenir.
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { denetle } from './bulut2/denetim.mjs';
import { dogrula } from './bulut2/cekirdek.mjs';

initializeApp(); const vt = getFirestore();
const BOLGE = 'europe-west1';

export const islemDenetle = onDocumentCreated({ document: 'isletme/{iid}/islemler/{id}', region: BOLGE }, async (ev) => {
  const op = ev.data && ev.data.data(); if (!op) return;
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
  const [U, Cr] = await Promise.all([yukle('urunler', gerek.urunler), yukle('cariler', gerek.cariler)]);
  const r = denetle(op, kayitlar, { urun: (id) => U[String(id)] || null, cari: (id) => Cr[String(id)] || null });
  await kok.collection('denetim').doc(ev.params.id).set({ islem: ev.params.id, tur: op.tur || 'genel', kul: op.kul || null, cihaz: op.cihaz || null, aciklama: op.aciklama || '',
    sonuc: r.sonuc, kontrol: r.kontrol, bulgu: r.bulgu.slice(0, 50), atlanan: r.atlanan, z: FieldValue.serverTimestamp() });
});

// Mutabakat: bütün işlemlerden özetleri (bakiye/stok) yeniden hesaplar ve sunucudakilerle karşılaştırır — yalnız onaylı yönetici/ortak
export const mutabakat = onCall({ region: BOLGE }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'giriş gerekli');
  const k = await vt.collection('kullanicilar').doc(req.auth.uid).get();
  if (!k.exists || !['admin', 'ortak'].includes(k.data().rol) || k.data().onay !== true) throw new HttpsError('permission-denied', 'yalnız yönetici');
  const iid = String((req.data && req.data.iid) || 'iqbasics').replace(/[^A-Za-z0-9_-]/g, '');
  const kok = vt.collection('isletme').doc(iid);
  const [is, oz] = await Promise.all([kok.collection('islemler').get(), kok.collection('ozet').get()]);
  const ozet = {}; oz.docs.forEach((d) => { const v = +d.data().deger || 0; if (v) ozet[d.id] = v; });
  const r = dogrula(is.docs.map((d) => ({ id: d.id, etki: d.data().etki || {} })), ozet);
  await kok.collection('denetim').doc('_mutabakat').set({ tamam: r.tamam, sorun: r.sorun.slice(0, 200), ciftIslem: r.ciftIslem, islemSayisi: r.islemSayisi, anahtarSayisi: r.anahtarSayisi, isteyen: req.auth.uid, z: FieldValue.serverTimestamp() });
  return { tamam: r.tamam, sorunSayisi: r.sorun.length, islemSayisi: r.islemSayisi };
});
