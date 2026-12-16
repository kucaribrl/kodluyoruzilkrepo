// IQ Basics — BULUT 2 ÇEKİRDEĞİ (saf mantık: tarayıcı / Firebase bağımlılığı YOK; Node'da da çalışır)
//
// NEDEN: eski senkron 8 büyük belgeyi (stok/cari/kasa/…) BÜTÜN olarak set() ediyordu. Ölçülen sonuçlar (test/emulator/39d):
//   S2b dinleyici yalnız bir domeni geri yazıyor → cari düştü, kasa hareketi gitmedi (domenler arası tutarsızlık)
//   S2c çevrimdışı kuyruktaki ESKİ bütün belge başka cihazın yeni verisini siliyor
//   S2e iki cihaz çakışınca bakiye etkisi kayboluyor (hareket kaydı kalıyor, bakiye yanlış)
// YENİ MODEL:
//   • her kayıt KENDİ belgesi        isletme/{iid}/k_{liste}/{id}     { j: kaydın JSON'u (sayaç alanları HARİÇ), _op, _m, + sorgu alanları }
//   • sayaçlar (bakiye, stok) ÖZET   isletme/{iid}/ozet/{anahtar}     { deger: TAMSAYI, son: işlemKimliği } — yalnız increment() ile değişir, ASLA üzerine yazılmaz
//   • ayar değerleri tek tek          isletme/{iid}/ayar/{alan}        { j, _op }
//   • her kullanıcı eylemi = DEĞİŞMEZ işlem  isletme/{iid}/islemler/{id}  { etki: {anahtar: fark}, kayitlar, … } — tek atomik toplu yazımda
//     işlem + özet artışları + kayıtlar birlikte gider; aynı kimlik ikinci kez OLUŞTURULAMAZ (kurallar) → çift uygulama yok.
// Bu dosya: anahtar biçimi, ölçek, uygulama verisinden özet/kayıt çıkarma, fark (işlem) hesabı, gelen veriyi uygulama,
// hareket ↔ özet doğrulaması. Firestore ile konuşan kısım: firestore-adaptor.mjs; akış: motor.mjs.

export const SURUM = 1;
// v191: işlemin MUHASEBE MODELİ (2 = v190+ çoklu para birimi: bağımsız TL / USD / EUR cari, cariPB'li satış, sema 2 hareket). Yalnız v191+ kodu yazar →
// eski cihazın (kuyrukta bekleyen işlemleri dahil) işlemlerinde YOKTUR. İşletme belgesinde muhasebeModeli ≥ 2 iken sunucu / kurallar modelsiz işlemi reddeder.
export const MUHASEBE_MODELI = 2;
export const modelYeterli = (op) => !!op && Number.isInteger(op.model) && op.model >= MUHASEBE_MODELI;
// v192: işlemi üreten UYGULAMA SÜRÜMÜ (APP_SURUM'un son numarası, ör. 192). İşletme belgesinde enAzSurum varsa daha eski / numarasız işlem reddedilir —
// hatalı bir sürüm tek başına engellenebilir; geri dönüş muhasebeModeli DÜŞÜRÜLEREK değil, enAzSurum önceki güvenli sürüme çekilerek yapılır.
// engelli: hatalı olduğu sonradan anlaşılan sürümler (geri dönüşte eski sürüme inilirken yeni hatalı sürümde kalmış cihazlar da durdurulur)
export const surumYeterli = (op, enAz, engelli = []) => (!(+enAz > 0) || (!!op && Number.isInteger(op.uyg) && op.uyg >= +enAz)) && !(op && Number.isInteger(op.uyg) && (engelli || []).includes(op.uyg));
export const ISLEM_TURLERI = ['genel', 'tahsilat', 'tahsilatCek', 'satis', 'satisDuzelt', 'satisIptal', 'satisGeriAl', 'siparis', 'seriDonusum', 'kirikAktar', 'iade', 'iadeIptal', 'transfer', 'stok', 'uretim', 'cekTahsil', 'posTahsil', 'cekOdeme', 'cekCiro', 'cekKarsiliksiz', 'alim', 'kumasAlim', 'hesapAc', 'virman', 'gunSonu', 'gider', 'gelir', 'ortakHarcama', 'fasonOdeme', 'fasonIade'];
export const OLCEK = { para: 100, miktar: 1000 };            // kuruş · 1/1000 adet-metre → özetler HEP tamsayı
export const PARCA_SINIRI = 400;                              // bir toplu yazımdaki en çok belge (Firestore sınırı 500; pay bırakıldı)
export const KAYIT_SINIRI = 900000;                           // bir kaydın JSON'u bundan büyükse gönderilmez (Firestore belge sınırı 1 MiB)
// Sayaç (özet) alanları (bakiye) — bu alanlar kayıt belgesine YAZILMAZ
export const OZET_ALAN = { cariler: { bakiye: 'para', bakiyeUSD: 'para', bakiyeEUR: 'para', kesikToplam: 'para' }, hesaplar: { bakiye: 'para' } };
export const STOK_LISTE = { urunler: 'u', hammadde: 'm' };
const KOD = { cariler: 'c', hesaplar: 'h', urunler: 'u', hammadde: 'm' };
const LISTE_KOD = { c: 'cariler', h: 'hesaplar', u: 'urunler', m: 'hammadde' };
// Sunucuda sorgulanabilsin diye kayıt belgesine AYRICA düz alan olarak konan alanlar (yalnız ilkel değerler)
export const SORGU_ALAN = ['cariId', 'mid', 'tarih', 'lokId', 'tip', 'tur', 'durum', 'hesapId', 'urunId', 'iptal', 'kaynakId'];
/* v194 (K2) — SATIŞ AYNASI: satış belgesinin tutarı ve kalem özeti (ürün, renk, adet, beden, kırık, fiyat) belgeye AYRICA düz alan olarak yazılır
   (q_tutar, q_kalem). Kurallar JSON içeriğini (j) okuyamaz; ayna sayesinde yönetici OLMAYAN kullanıcının MEVCUT satışın parasını / stoğunu değiştiren
   yazımı (ör. depo kırık düzeltmesi) sunucuda bütünüyle reddedilir. Aynı istemci kodu ayna ile j'yi birlikte ürettiği için uygulamanın kendi yazımları
   tutarlıdır; kurcalanmış bir istemciye karşı tam koruma DEĞİLDİR (j ile aynayı ancak sunucu işlevi karşılaştırabilir — js/bulut2/yetki.mjs). */
const _fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
const _y4 = (x) => Math.round((+x || 0) * 10000) / 10000;
export function satisAyna(r) {
  if (!r || typeof r !== 'object') return null;
  const kal = (Array.isArray(r.kalemler) ? r.kalemler : []).map(k => [String(k.uid ?? ''), k.birim || '', _y4(k.fiyat), k.kirik ? 1 : 0, _y4(k.mik),
    (Array.isArray(k.renkler) ? k.renkler : []).map(x => [String(x.rid || x.ad || ''), _y4(x.mik), x.beden && typeof x.beden === 'object' ? Object.keys(x.beden).sort().map(b => b + ':' + _y4(x.beden[b])).join(',') : ''])
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))]);
  const s = JSON.stringify(kal);
  return { tutar: Math.round((+r.tutar || 0) * 100), kalem: _fnv(s) + '-' + s.length };
}
/* kayıt belgesine konacak düz alanlar (adaptör ve sunucu işlevi AYNI fonksiyonu kullanır) */
export function sorguAlanlari(L, r) {
  const d = {}; if (!r || typeof r !== 'object') return d;
  for (const a of SORGU_ALAN) if (r[a] != null && typeof r[a] !== 'object') d['q_' + a] = r[a];
  if (L === 'satislar') { const a = satisAyna(r); d.q_tutar = a.tutar; d.q_kalem = a.kalem; }
  return d;
}

// ---------- yardımcılar ----------
export const REZ = '~R', KIR = '~K:';   // stok kovası işaretleri (lokasyon kısmında)
// lokasyon kısmı: '<lok>' fiziksel · '<lok>~R' rezerve · '<lok>~K:<beden>' kırık parça · '<lok>~R~K:<beden>' rezerve kırık parça
// ('~K:<beden>' = lokasyonu BİLİNMEYEN eski kırık parça kovası — v183 öncesi veri; yönetici bir lokasyona aktarana kadar satılamaz)
// dönen: { tur: 'fiziksel' | 'rezerve' | 'kirik' | 'rezerveKirik', lok, beden, rezerve }
export const kovaCoz = (lok) => { if (lok == null) return { tur: 'fiziksel', lok: null, beden: null, rezerve: false };
  const m = String(lok).match(/^(.*?)(~R)?(?:~K:(.*))?$/); const beden = m[3] != null ? m[3] : null, rezerve = !!m[2];
  return { tur: beden != null ? (rezerve ? 'rezerveKirik' : 'kirik') : (rezerve ? 'rezerve' : 'fiziksel'), lok: m[1], beden, rezerve }; };
export const kovaYaz = (lok, { rezerve = false, beden = null } = {}) => (lok || '') + (rezerve ? REZ : '') + (beden != null ? KIR + beden : '');
export const parca = (s) => encodeURIComponent(String(s)).replace(/\./g, '%2E').replace(/\|/g, '%7C');
const coz = (s) => decodeURIComponent(s);
const tam = (v, olcek) => { const n = Math.round((+v || 0) * olcek); return Number.isFinite(n) ? n : 0; };
export function kararliJSON(v) {
  if (v === undefined) return undefined;
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(x => { const s = kararliJSON(x); return s === undefined ? 'null' : s; }).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined && typeof v[k] !== 'function').map(k => JSON.stringify(k) + ':' + kararliJSON(v[k])).join(',') + '}';
}
// 53 bit özet (cyrb53) — kayıt değişti mi diye karşılaştırma için (güvenlik amacı YOK)
export function ozetle(str) { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + '.' + (h1 >>> 0).toString(36) + '.' + str.length.toString(36); }
// İŞLEM İMZASI (v188): işlemin içeriğinin (etki + kayıtların içerik özeti + ayarlar) özeti. Sunucu aynı kimlikli işlemi "zaten" sayarken
// imzayı da karşılaştırır: kimlik aynı, içerik FARKLI ise (iki cihaz aynı işlem kimliğini üretmiş) "zaten" değil RED — öteki işlem sessizce düşmez.
export function islemImzasi(op) { return ozetle(kararliJSON({ e: (op && op.etki) || {}, k: ((op && op.kayitlar) || []).map(x => [x.L, String(x.id), x.j == null ? null : ozetle(x.j)]),
  s: ((op && op.skalerler) || []).map(x => [x.ad, ozetle(x.j || '')]) })); }
// Kimlik çakışmasında işlem KAYBOLMAZ: aynı içerik, içerikten TÜRETİLEN ek kimlikle bir kez yeniden gönderilir. Türetme deterministiktir →
// cihaz çöküp aynı işlemi yeniden gönderse de aynı kimlik çıkar ve sunucu "zaten" der (ikinci kez uygulanmaz). Kayıt kimlikleri değişmez.
export const ISLEM_EK = /-y[0-9a-z]{6,}$/;
// Yalnız RASTGELE teknik kimlik (islemKimligi: "i-…") çakışabilir. İş kaydından TÜRETİLEN kimlikler (tal-/ipt-/ies-… "şu transferin teslimi",
// "şu satışın iptali") bilerek tekildir: iki cihaz aynı işi yaparsa ilk gelen geçerli, ikincisi "zaten" (içerik farkı = aynı işin başka cihazdaki hali).
export function islemKimligiRastgele(id) { return /^i-/.test(String(id || '')); }
export function islemKimligiTuret(op) { return op.id + '-y' + islemImzasi(op).replace(/[^0-9a-z]/gi, '').toLowerCase().slice(0, 12); }
export function islemKimligi(cihaz, simdi = Date.now(), rastgele = Math.random) {
  let r = ''; for (let i = 0; i < 8; i++) r += '0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(rastgele() * 36)];
  return `i-${parca(cihaz)}-${simdi.toString(36)}-${r}`; }
const varyantKimligi = (r) => r && r.rid ? 'r:' + r.rid : 'a:' + (r && r.ad != null ? r.ad : '');
const renkler = (u) => (u && Array.isArray(u.renkler) ? u.renkler : []).filter(r => r && typeof r === 'object');

// ---------- anahtar biçimi ----------
// c|{cariId}|{alan}   h|{hesapId}|bakiye   u|{urunId}|{varyant}|{lokId}   m|{hammaddeId}|{varyant}|{lokId}   ('-' = yok)
export function anahtarCoz(k) {
  const p = String(k).split('|'); const L = LISTE_KOD[p[0]]; if (!L) return null;
  if (p[0] === 'c' || p[0] === 'h') return p.length === 3 ? { L, tur: 'para', id: coz(p[1]), alan: p[2] } : null;
  return p.length === 4 ? { L, tur: 'miktar', id: coz(p[1]), varyant: p[2] === '-' ? null : coz(p[2]), lok: p[3] === '-' ? null : coz(p[3]) } : null;
}

// ---------- uygulama verisinden ÖZET çıkar (sıfırlar yazılmaz) ----------
export function ozetCikar(db) {
  const o = {};
  for (const L of Object.keys(KOD)) for (const r of (Array.isArray(db[L]) ? db[L] : [])) { if (!r || r.id == null) continue; for (const [k, v] of kayitOzeti(L, r)) o[k] = (o[k] || 0) + v; }
  for (const k of Object.keys(o)) if (!o[k]) delete o[k];
  return o;
}

// Tek kaydın özet anahtarları (ozetCikar'ın kayıt başına hali): [[anahtar, tamsayı]]
export function kayitOzeti(L, r) { const o = []; const koy = (k, v) => { if (v) o.push([k, v]); };
  if (OZET_ALAN[L]) { for (const f of Object.keys(OZET_ALAN[L])) koy(`${KOD[L]}|${parca(r.id)}|${f}`, tam(r[f], OLCEK.para)); return o; }
  if (!STOK_LISTE[L]) return o; const kod = STOK_LISTE[L], id = parca(r.id), rr = renkler(r);
  // ek stok kovaları (aynı 4 parçalı anahtar, lokasyon kısmında işaret): REZERVE '<lok>~R' (siparişe ayrılmış, satılabilir stoktan çıkmış) ·
  // KIRIK PARÇA '~K:<beden>' (seriden kopmuş tek beden; uygulamanın veri modelinde lokasyonsuz). Sunucu her kovayı eksiye düşürmez.
  // kırık parça: lokasyonlu kaynak x.kirikLok { lok: { beden: n } } (x.kirik aktif lokasyonun izdüşümüdür); kirikLok yoksa x.kirik lokasyonu bilinmeyen eski stok
  const ek = (v, x) => { const rz = x && x.rezerve; if (rz && typeof rz === 'object') for (const lk of Object.keys(rz)) koy(`${kod}|${id}|${v}|${parca(lk + REZ)}`, tam(rz[lk], OLCEK.miktar));
    const kl = x && (x.kirikLok && typeof x.kirikLok === 'object' ? x.kirikLok : (x.kirik && typeof x.kirik === 'object' ? { '': x.kirik } : null));
    if (kl) for (const lk of Object.keys(kl)) for (const bd of Object.keys(kl[lk] || {})) koy(`${kod}|${id}|${v}|${parca(kovaYaz(lk, { beden: bd }))}`, tam(kl[lk][bd], OLCEK.miktar));
    const rk = x && x.rezerveKirik; if (rk && typeof rk === 'object') for (const lk of Object.keys(rk)) for (const bd of Object.keys(rk[lk] || {})) koy(`${kod}|${id}|${v}|${parca(kovaYaz(lk, { rezerve: true, beden: bd }))}`, tam(rk[lk][bd], OLCEK.miktar)); };
  if (rr.length) for (const x of rr) { const v = parca(varyantKimligi(x));
    if (x.loklar && typeof x.loklar === 'object' && Object.keys(x.loklar).length) { for (const lk of Object.keys(x.loklar)) koy(`${kod}|${id}|${v}|${parca(lk)}`, tam(x.loklar[lk], OLCEK.miktar)); }
    else koy(`${kod}|${id}|${v}|-`, tam(x.stok, OLCEK.miktar)); ek(v, x); }
  else { if (r.loklar && typeof r.loklar === 'object' && Object.keys(r.loklar).length) { for (const lk of Object.keys(r.loklar)) koy(`${kod}|${id}|-|${parca(lk)}`, tam(r.loklar[lk], OLCEK.miktar)); }
    else koy(`${kod}|${id}|-|-`, tam(r.stok, OLCEK.miktar)); ek('-', { rezerve: r.rezerve }); }
  // aynı anahtar iki kez (ör. aynı renk adı iki satır) → toplanır
  const m = new Map(); for (const [k, v] of o) m.set(k, (m.get(k) || 0) + v); return [...m.entries()].filter(([, v]) => v); }
export const kayitOzetOneki = (L, id) => KOD[L] ? `${KOD[L]}|${parca(id)}|` : null;

// ARTIMLI FARK (büyük veride hız): damgası DEĞİŞMEYEN kayıt yeniden JSON'a çevrilmez ve özeti yeniden hesaplanmaz; yalnız değişen / yeni / silinen
// kayıtlar ve bunların özet anahtarları karşılaştırılır. Sonuç goruntu + fark ile AYNI olmalı (test 40 C14 rastgele değişikliklerle karşılaştırır).
// ob: { damga(L, r), harita: Map, idler: { L: Set } }. Önbellek ancak AYNI nesne + AYNI damga ise kullanılır: damga kaydın HER yerinde değişikliğinde
// değişmeli (uygulamada save() → _damgala, kesin artan; damgasız eski kayıt değişince damga alır); veri toptan değişirse (yedekten dönüş) nesneler yeni → yeniden hesaplanır.
// SÖZLEŞME: çağıran dönen etkiyi tabana işler (motor.yakala yapar) — damgası değişmeyen kaydın özeti tabanla aynı sayılır.
export function artimliFark(db, alanlar, taban, ob, izinli = () => true) {
  const etki = {}, kayitlar = [], skalerler = [], kimliksiz = {}; ob.idler = ob.idler || {};
  const ozetKarsilastir = (keys, yeni) => { for (const k of keys) { if (!izinli('ozet', k)) continue; const d = (yeni.get(k) || 0) - (taban.ozet[k] || 0); if (d) etki[k] = (etki[k] || 0) + d; } };
  let tabanDizin = null; const tabanAnahtarlari = (L, id) => { const on = kayitOzetOneki(L, id); if (!on) return [];
    if (!tabanDizin) { tabanDizin = new Map(); for (const k of Object.keys(taban.ozet)) { const i = k.indexOf('|', 2); const p = k.slice(0, i + 1); if (!tabanDizin.has(p)) tabanDizin.set(p, []); tabanDizin.get(p).push(k); } }
    return tabanDizin.get(on) || []; };
  const listeler = [...new Set([...alanlar.listeler, ...Object.keys(KOD)])];
  for (const L of listeler) { const arr = Array.isArray(db[L]) ? db[L] : [], kayitli = alanlar.listeler.includes(L); if (!kayitli && !Array.isArray(db[L]) && !ob.idler[L]) continue;
    const tk = (kayitli && taban.kayit[L]) || {}, gor = new Set(), onceki = ob.idler[L], ozetli = !!kayitOzetOneki(L, 0);
    for (const r of arr) { if (!r || typeof r !== 'object' || r.id == null) { if (kayitli) kimliksiz[L] = (kimliksiz[L] || 0) + 1; continue; }
      const id = String(r.id); gor.add(id); const d = ob.damga(L, r), ke = 'k\u0000' + L + '\u0000' + id; let e = ob.harita.get(ke); let degisti = false;
      if (!(e && e.d === d && e.r === r)) { const j = kararliJSON(kayitTemizle(L, r)); e = { d, r, v: { h: ozetle(j), j } }; ob.harita.set(ke, e); degisti = true; }
      if (kayitli && izinli('kayit', L) && tk[id] !== e.v.h) kayitlar.push({ L, id, j: e.v.j, h: e.v.h, o: tk[id] || null });
      if (!ozetli) continue; const ko = 'o\u0000' + L + '\u0000' + id, eo = ob.harita.get(ko);
      if (eo && eo.d === d && eo.r === r && !degisti) continue;
      const yeni = new Map(kayitOzeti(L, r)); const keys = new Set([...yeni.keys(), ...(eo ? eo.v.map(x => x[0]) : tabanAnahtarlari(L, id))]);
      ozetKarsilastir(keys, yeni); ob.harita.set(ko, { d, r, v: [...yeni.entries()] }); }
    // silinen: önceki çalıştırmada (ya da tabanda) olup şimdi olmayan
    const islenen = new Set(); for (const id of (onceki || new Set(Object.keys(tk)))) if (!gor.has(id)) { islenen.add(kayitOzetOneki(L, id));
      if (izinli('kayit', L) && tk[id]) kayitlar.push({ L, id, j: null, h: null, o: tk[id] });
      if (ozetli) { const eo = ob.harita.get('o\u0000' + L + '\u0000' + id); ozetKarsilastir(new Set([...(eo ? eo.v.map(x => x[0]) : []), ...tabanAnahtarlari(L, id)]), new Map()); ob.harita.delete('o\u0000' + L + '\u0000' + id); }
      ob.harita.delete('k\u0000' + L + '\u0000' + id); }
    // ilk çalıştırma: tabanda özeti olup veride hiç olmayan kayıt (tam taramanın yakaladığı durum) → özet anahtarları sıfırlanır
    if (!onceki && ozetli) { tabanAnahtarlari(L, 0); const gorOn = new Set([...gor].map(id => kayitOzetOneki(L, id))), kod = KOD[L] + '|';
      for (const [p, keys] of tabanDizin) if (p.startsWith(kod) && !gorOn.has(p) && !islenen.has(p)) ozetKarsilastir(keys, new Map()); }
    ob.idler[L] = gor; }
  for (const ad of alanlar.skalerler) { const v = db[ad]; if (v === undefined || !izinli('skaler', ad)) continue; const j = kararliJSON(v), h = ozetle(j); if ((taban.skaler || {})[ad] !== h) skalerler.push({ ad, j, h }); }
  return { etki, kayitlar, skalerler, kimliksiz, bos: !Object.keys(etki).length && !kayitlar.length && !skalerler.length };
}

// Özet değerini uygulama verisine yaz. Kayıt (henüz) yoksa false döner → çağıran bekletir. dizin: { L: Map(id → kayıt) } (büyük pakette hız)
export function ozetUygula(db, k, deger, dizin) {
  const a = anahtarCoz(k); if (!a) return false; const liste = Array.isArray(db[a.L]) ? db[a.L] : null; if (!liste) return false;
  const r = dizin && dizin[a.L] ? dizin[a.L].get(a.id) : liste.find(x => x && String(x.id) === a.id); if (!r) return false;
  if (a.tur === 'para') { r[a.alan] = +((deger || 0) / OLCEK.para).toFixed(2); return true; }
  const v = +((deger || 0) / OLCEK.miktar).toFixed(3), kv = kovaCoz(a.lok);
  const hedef = a.varyant == null ? r : renkler(r).find(x => varyantKimligi(x) === a.varyant); if (!hedef) return false;
  if (kv.tur === 'rezerve') { const m = hedef.rezerve && typeof hedef.rezerve === 'object' ? hedef.rezerve : {}; if (v) m[kv.lok] = v; else delete m[kv.lok]; if (Object.keys(m).length) hedef.rezerve = m; else delete hedef.rezerve; return true; }
  if (kv.tur === 'kirik' || kv.tur === 'rezerveKirik') { if (a.varyant == null) return false; const alan = kv.tur === 'kirik' ? 'kirikLok' : 'rezerveKirik';
    if (alan === 'kirikLok' && !hedef.kirikLok && hedef.kirik && typeof hedef.kirik === 'object') hedef.kirikLok = { '': { ...hedef.kirik } };   /* eski lokasyonsuz kayıt */
    const top = hedef[alan] && typeof hedef[alan] === 'object' ? hedef[alan] : {}; const m = { ...(top[kv.lok] || {}) }; if (v) m[kv.beden] = v; else delete m[kv.beden];
    if (Object.keys(m).length) top[kv.lok] = m; else delete top[kv.lok]; hedef[alan] = top; return true; }   /* x.kirik izdüşümünü uygulama yeniden kurar (stokProjYukle) */
  if (a.lok == null) hedef.stok = v; else { hedef.loklar = hedef.loklar && typeof hedef.loklar === 'object' ? hedef.loklar : {}; hedef.loklar[a.lok] = v; }
  return true;
}

// ---------- KAYIT: sayaç alanları çıkarılmış kopya ----------
// _m (uygulamanın yerel değişiklik damgası) da yazılmaz: bakiye değişince damga değişir → aksi halde her tahsilatta cari/kasa KAYDI boşuna yeniden yazılırdı
export function kayitTemizle(L, r) {
  const c = JSON.parse(JSON.stringify(r)); delete c._m;
  if (OZET_ALAN[L]) for (const f of Object.keys(OZET_ALAN[L])) delete c[f];
  if (STOK_LISTE[L]) { delete c.stok; delete c.loklar; delete c.rezerve; if (Array.isArray(c.renkler)) c.renkler.forEach(x => { if (x && typeof x === 'object') { delete x.stok; delete x.loklar; delete x.rezerve; delete x.kirik; delete x.kirikLok; delete x.rezerveKirik; } }); }
  return c;
}
// Gelen (temiz) kaydı yerel kayıtla birleştir: sayaç alanları YERELDEN korunur (onlar özet belgelerinden gelir)
export function kayitBirlestir(L, yerel, gelen) {
  const r = JSON.parse(JSON.stringify(gelen));
  // Yeni gelen kayıtta sayaç 0'dan başlar (özeti gelince düzelir; rolün okuyamadığı özet hiç gelmez → yerel işlemler doğru FARKI üretir)
  if (!yerel) { if (OZET_ALAN[L]) for (const f of Object.keys(OZET_ALAN[L])) if (r[f] === undefined) r[f] = 0; return r; }
  if (yerel._m !== undefined) r._m = yerel._m;
  if (OZET_ALAN[L]) for (const f of Object.keys(OZET_ALAN[L])) if (yerel[f] !== undefined) r[f] = yerel[f];
  if (STOK_LISTE[L]) { for (const a of ['stok', 'loklar', 'rezerve']) if (yerel[a] !== undefined) r[a] = JSON.parse(JSON.stringify(yerel[a]));
    const yr = renkler(yerel); renkler(r).forEach(x => { const e = yr.find(z => varyantKimligi(z) === varyantKimligi(x)); if (e) for (const a of ['stok', 'loklar', 'rezerve', 'kirik', 'kirikLok', 'rezerveKirik']) if (e[a] !== undefined) x[a] = JSON.parse(JSON.stringify(e[a])); }); }
  return r;
}

// ---------- ANLIK GÖRÜNTÜ ve FARK ----------
// alanlar: { listeler: [kayıt listeleri — her öğe kendi belgesi], skalerler: [tek değer olarak saklanan alanlar] }
// Kayıt listesinde kimliksiz öğe varsa o öğe GÖNDERİLMEZ ve g.kimliksiz'de sayılır (durum ekranında görünür).
// Bu TAM tarama başvuru yöntemidir; motor büyük veride artimliFark kullanır (aynı sonucu verir, test 40 C14).
export function goruntu(db, alanlar) {
  const g = { ozet: ozetCikar(db), kayit: {}, skaler: {}, kimliksiz: {} };
  for (const ad of alanlar.listeler) { const v = db[ad]; if (!Array.isArray(v)) continue; const m = {};
    for (const r of v) { if (!r || typeof r !== 'object' || r.id == null) { g.kimliksiz[ad] = (g.kimliksiz[ad] || 0) + 1; continue; }
      const j = kararliJSON(kayitTemizle(ad, r)); m[String(r.id)] = { h: ozetle(j), j }; }
    g.kayit[ad] = m; }
  for (const ad of alanlar.skalerler) { const v = db[ad]; if (v === undefined) continue; const j = kararliJSON(v); g.skaler[ad] = { h: ozetle(j), j }; }
  return g;
}
// taban: { ozet:{k:int}, kayit:{L:{id:hash}}, skaler:{ad:hash} } — buluta GİTMİŞ (ya da kuyruğa alınmış) son durum
export function bosTaban() { return { ozet: {}, kayit: {}, skaler: {} }; }
export function fark(taban, g, izinli = () => true) {
  const etki = {}, kayitlar = [], skalerler = [];
  const anah = new Set([...Object.keys(taban.ozet || {}), ...Object.keys(g.ozet)]);
  for (const k of anah) { const d = (g.ozet[k] || 0) - ((taban.ozet || {})[k] || 0); if (d && izinli('ozet', k)) etki[k] = d; }
  for (const L of new Set([...Object.keys(taban.kayit || {}), ...Object.keys(g.kayit)])) { if (!izinli('kayit', L)) continue;
    const t = (taban.kayit || {})[L] || {}, s = g.kayit[L] || {};
    for (const id of Object.keys(s)) if (t[id] !== s[id].h) kayitlar.push({ L, id, j: s[id].j, h: s[id].h, o: t[id] || null });
    if (g.kayit[L]) for (const id of Object.keys(t)) if (!s[id]) kayitlar.push({ L, id, j: null, h: null, o: t[id] }); }   // kayıt listeden çıktı → mezar taşı (fiziksel silme yok)
  for (const ad of Object.keys(g.skaler)) if (izinli('skaler', ad) && (taban.skaler || {})[ad] !== g.skaler[ad].h) skalerler.push({ ad, j: g.skaler[ad].j, h: g.skaler[ad].h });
  return { etki, kayitlar, skalerler, bos: !Object.keys(etki).length && !kayitlar.length && !skalerler.length };
}
// Farkı tabana işle (gönderilen kısım artık "bilinen" durumdur)
export function tabanaIsle(taban, f) {
  for (const [k, d] of Object.entries(f.etki)) { const v = ((taban.ozet[k] || 0) + d); if (v) taban.ozet[k] = v; else delete taban.ozet[k]; }
  for (const x of f.kayitlar) { taban.kayit[x.L] = taban.kayit[x.L] || {}; if (x.h) taban.kayit[x.L][x.id] = x.h; else delete taban.kayit[x.L][x.id]; }
  for (const x of f.skalerler) taban.skaler[x.ad] = x.h;
  return taban;
}

// ---------- İŞLEM (değişmez kayıt) ----------
// Fark → bir ya da birkaç işlem (her biri tek toplu yazıma sığar). Her işlem kendi etkisini taşır; parçalar birbirinden bağımsız doğrulanır.
// tur: işlem türü — kurallar yönetici dışı rollerde para farklarını türe göre denetler; sunucu denetçisi (functions/) beklenen etkiyi türe göre hesaplar.
// Türler: ISLEM_TURLERI (firestore.v2.rules'taki listeyle aynı)
// Tahsilat tek parça olmalı (para anahtarları aynı toplu yazımda) — parçalanırsa tür 'genel'e düşer ve yönetici dışı rolde reddedilir.
export function islemlereBol(f, { id, kul, cihaz, tarih = Date.now(), aciklama = '', lokId = null, tur = 'genel', kesik = 0, cariAnahtar = null, kasaAnahtar = null, uyg = null }) {
  const birimler = [...Object.entries(f.etki).map(([k, d]) => ({ t: 'o', k, d })), ...f.kayitlar.map(x => ({ t: 'k', x })), ...f.skalerler.map(x => ({ t: 's', x }))];
  const gruplar = []; for (let i = 0; i < birimler.length; i += PARCA_SINIRI) gruplar.push(birimler.slice(i, i + PARCA_SINIRI));
  return gruplar.map((g, i) => {
    const etki = {}, kayitlar = [], skalerler = [];
    for (const b of g) { if (b.t === 'o') etki[b.k] = b.d; else if (b.t === 'k') kayitlar.push(b.x); else skalerler.push(b.x); }
    return { id: gruplar.length > 1 ? `${id}-p${i + 1}` : id, grup: id, parca: i + 1, parcaSayisi: gruplar.length, surum: SURUM, model: MUHASEBE_MODELI, ...(Number.isInteger(uyg) ? { uyg } : {}), kul, cihaz, tarih, aciklama: String(aciklama).slice(0, 200), lokId,
      etki, anahtarlar: Object.keys(etki), kayitlar, skalerler,
      tur: gruplar.length > 1 ? 'genel' : tur, kesik: Number.isInteger(kesik) && kesik > 0 ? kesik : 0, cariAnahtar: gruplar.length > 1 ? null : cariAnahtar, kasaAnahtar: gruplar.length > 1 ? null : kasaAnahtar };
  });
}
// İşlemi doğrula (kurallarla aynı değişmezler — istemci tarafında erken uyarı için)
export function islemDogrula(op) {
  const h = [];
  if (!op || typeof op.id !== 'string' || !op.id) h.push('kimlik yok');
  if (!op.kul) h.push('kullanıcı yok');
  for (const [k, d] of Object.entries(op.etki || {})) { if (!anahtarCoz(k)) h.push('geçersiz anahtar ' + k); if (!Number.isInteger(d) || d === 0) h.push('geçersiz fark ' + k); }
  if ((op.anahtarlar || []).length !== Object.keys(op.etki || {}).length) h.push('anahtar listesi etkiyle uyuşmuyor');
  for (const x of op.kayitlar || []) if (x.j && x.j.length > KAYIT_SINIRI) h.push(`kayıt çok büyük (${x.L}/${x.id}: ${Math.round(x.j.length / 1024)} KB — büyük olasılıkla içine gömülü fotoğraf)`);
  for (const x of op.skalerler || []) if (x.j && x.j.length > KAYIT_SINIRI) h.push(`ayar çok büyük (${x.ad}: ${Math.round(x.j.length / 1024)} KB)`);
  const yazim = 1 + Object.keys(op.etki || {}).length + (op.kayitlar || []).length + (op.skalerler || []).length; if (yazim > 500) h.push('toplu yazım sınırı aşıldı');
  return h;
}

// ---------- DOĞRULAMA: hareketlerden (işlemlerden) özet yeniden hesaplanır ----------
// islemler: [{id, etki}] (tam liste) · ozet: {k: deger} (sunucu) → uyuşmayan anahtarlar
export function dogrula(islemler, ozet) {
  const top = {}; const goruldu = new Set(); let cift = 0;
  for (const op of islemler) { if (goruldu.has(op.id)) { cift++; continue; } goruldu.add(op.id); for (const [k, d] of Object.entries(op.etki || {})) top[k] = (top[k] || 0) + d; }
  const sorun = [];
  for (const k of new Set([...Object.keys(top), ...Object.keys(ozet)])) { const a = top[k] || 0, b = ozet[k] || 0; if (a !== b) sorun.push({ anahtar: k, hareketToplami: a, ozet: b, fark: b - a }); }
  return { tamam: sorun.length === 0 && cift === 0, sorun, ciftIslem: cift, islemSayisi: goruldu.size, anahtarSayisi: Object.keys(top).length };
}
// Okunur açıklama: "c|9001|bakiye" → "Cari 9001 · bakiye"
export function anahtarAdi(k, adBul = () => null) {
  const a = anahtarCoz(k); if (!a) return k; const ad = adBul(a.L, a.id) || a.id;
  if (a.tur === 'para') return `${a.L === 'cariler' ? 'Cari' : 'Kasa'} ${ad} · ${a.alan}`;
  return `${a.L === 'urunler' ? 'Ürün' : 'Hammadde'} ${ad}${a.varyant ? ' · ' + a.varyant.replace(/^[ra]:/, '') : ''}${a.lok ? ' @ ' + a.lok : ''}`;
}

// ---------- ROL / DOMEN (firestore.v2.rules ile AYNI tablo — biri değişirse öteki de değişmeli; test 40e sınar) ----------
const DOMEN_TABLO = { stok: ['urunler', 'hammadde', 'malSiparis', 'malKat', 'transferler', 'spBildirim', 'kirikTransfer'], cari: ['cariler'], kasa: ['hesaplar', 'hareketler', 'ortakHarcama', 'gunSonu'],
  satis: ['satislar', 'musSiparis', 'bekleyenPortal', 'islenenSiparis', 'kuponlar', 'stokBildirim'], cek: ['cekler'], uretim: ['isemirleri', 'maliyetler', 'uretimPlan'], yonetim: ['rolAyar', 'poslar'] };   /* v188: POS tanımı (komisyon, bağlı hesap) bütün personelce OKUNUR, yalnız yönetici yazar — mağazanın kart satışı POS bilgisini kaydeder */
export function domenBul(L) { for (const [d, l] of Object.entries(DOMEN_TABLO)) if (l.includes(L)) return d; return 'ayar'; }
const OKU = { magaza: ['stok', 'cari', 'satis', 'ayar', 'yonetim'], depocu: ['stok', 'ayar', 'yonetim'], fasontakip: ['stok', 'uretim', 'ayar', 'yonetim'] };
const YAZ = { magaza: ['stok', 'cari', 'satis', 'ayar'], depocu: ['stok'], fasontakip: ['uretim', 'ayar'] };
export const yoneticiRol = (rol) => rol === 'admin' || rol === 'ortak';
// v233: yönetimsel ayarlar yalnız yönetici / ortak yazar (firestore.v2.rules yoneticiAyar ile AYNI liste). Personel cihazında bu ayarlarda yerel bir
// değişiklik olsa bile buluta gönderilmez (işlem reddedilip satış gibi birlikte gönderilen değişiklikler geri alınmasın diye süzülür).
export const YONETICI_AYAR = ['firma', 'firmaSlogan', 'firmaAdres', 'firmaTel', 'firmaWp', 'firmaTelegram', 'firmaLogo', 'firmaSite', 'satici',
  'kademe', 'minSiparis', 'kampanya', 'lokasyonlar'];
export const ayarYazar = (rol, ad) => yoneticiRol(rol) || (ad !== 'rolAyar' && !YONETICI_AYAR.includes(ad) && rolYazar(rol, 'ayar'));
export const rolOkur = (rol, d) => yoneticiRol(rol) || (OKU[rol] || []).includes(d);
export const rolYazar = (rol, d) => yoneticiRol(rol) || (YAZ[rol] || []).includes(d);
const OZET_DOMEN = { c: 'cari', h: 'kasa', u: 'stok', m: 'stok' };
// Rolün okuyabildiği özet türleri (dinleyici sorgusu bu türlerle sınırlanır; kurallar sorguyu bütün olarak denetler)
export const rolOzetTurleri = (rol) => Object.keys(OZET_DOMEN).filter(t => rolOkur(rol, OZET_DOMEN[t]));
// Rolün yazabildiği: kayıt listesi / özet türü / ayar. Lokasyon sınırını yalnız sunucu (kurallar) kesin bilir; burada tür düzeyi.
// v239: fason takipçi ürün / malzeme KAYDINI yalnız üretim işleminde yazar (kurallar uretimEki, yetki.mjs ile aynı). islemTuru: o an yakalanan işlemin türünü
// veren işlev (uygulama verir); eskiden bu koşul erken dönüşün ardında kaldığı için hiç çalışmıyordu → takipçinin açtığı yeni ürün / kumaş kartı buluta gitmiyordu.
export const URETIM_TURLERI = ['uretim', 'fasonIade'];
export function rolIzinli(rol, islemTuru) {
  return (tur, ad) => {
    if (yoneticiRol(rol)) return true;
    if (tur === 'kayit') return rolYazar(rol, domenBul(ad)) || (rol === 'magaza' && (ad === 'hareketler' || ad === 'cekler')) || (rol === 'depocu' && ad === 'satislar')
      || (rol === 'fasontakip' && (ad === 'hammadde' || ad === 'urunler') && typeof islemTuru === 'function' && URETIM_TURLERI.includes(islemTuru()));   /* v230: depocu toplama emrini (satış) günceller */
    if (tur === 'skaler') return ayarYazar(rol, ad);
    if (tur === 'ozet') { const t = String(ad)[0]; return (t === 'c' && (rol === 'magaza' || rol === 'fasontakip')) || (t === 'h' && rol === 'magaza') || (t === 'u' && (rol === 'magaza' || rol === 'depocu' || rol === 'fasontakip')) || (t === 'm' && (rol === 'depocu' || rol === 'fasontakip')); }
    return false; };
}
// Rolün dinleyebildiği alanlar
export const rolAlanlari = (rol, alanlar) => ({ listeler: alanlar.listeler.filter(L => rolOkur(rol, domenBul(L)) || (rol === 'magaza' && L === 'hesaplar') || (rol === 'fasontakip' && L === 'cariler') || (rol === 'depocu' && L === 'satislar')), skalerler: alanlar.skalerler });
// Rolün listeyi yalnız bir alt kümesiyle okuyabildiği durumlar (kurallar sorguyu bütün olarak denetler → sorgu aynı süzgeçle kurulmalı)
// fason takipçi: yalnız FASON tipindeki cari kayıtları (adı, ücret bilgisi) — bakiye ayrı özet belgesinde ve OKUNMAZ
export const rolListeSuzgec = (rol) => rol === 'fasontakip' ? { cariler: ['q_tip', '==', 'fason'] } : {};
