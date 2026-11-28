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
export const ISLEM_TURLERI = ['genel', 'tahsilat', 'tahsilatCek', 'satis', 'iade', 'transfer', 'stok', 'uretim', 'cekTahsil', 'posTahsil', 'cekOdeme', 'cekCiro', 'cekKarsiliksiz', 'alim', 'kumasAlim', 'hesapAc', 'virman', 'gunSonu', 'gider', 'gelir', 'ortakHarcama', 'fasonOdeme', 'fasonIade'];
export const OLCEK = { para: 100, miktar: 1000 };            // kuruş · 1/1000 adet-metre → özetler HEP tamsayı
export const PARCA_SINIRI = 400;                              // bir toplu yazımdaki en çok belge (Firestore sınırı 500; pay bırakıldı)
export const KAYIT_SINIRI = 900000;                           // bir kaydın JSON'u bundan büyükse gönderilmez (Firestore belge sınırı 1 MiB)
// Sayaç (özet) alanları — eski KUMULATIF listesinin aynısı; bu alanlar kayıt belgesine YAZILMAZ
export const OZET_ALAN = { cariler: { bakiye: 'para', bakiyeUSD: 'para', kesikToplam: 'para' }, hesaplar: { bakiye: 'para' } };
export const STOK_LISTE = { urunler: 'u', hammadde: 'm' };
const KOD = { cariler: 'c', hesaplar: 'h', urunler: 'u', hammadde: 'm' };
const LISTE_KOD = { c: 'cariler', h: 'hesaplar', u: 'urunler', m: 'hammadde' };
// Sunucuda sorgulanabilsin diye kayıt belgesine AYRICA düz alan olarak konan alanlar (yalnız ilkel değerler)
export const SORGU_ALAN = ['cariId', 'mid', 'tarih', 'lokId', 'tip', 'tur', 'durum', 'hesapId', 'urunId', 'iptal'];

// ---------- yardımcılar ----------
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
export const olcekAl = (k) => (String(k)[0] === 'c' || String(k)[0] === 'h') ? OLCEK.para : OLCEK.miktar;

// ---------- uygulama verisinden ÖZET çıkar (sıfırlar yazılmaz) ----------
// onbellek (isteğe bağlı, goruntu ile aynı): damgası değişmeyen kaydın özet anahtarları yeniden hesaplanmaz
export function ozetCikar(db, onbellek) {
  const o = {}; let hedef = null; const koy = (k, v) => { if (v) { o[k] = (o[k] || 0) + v; if (hedef) hedef.push([k, v]); } };
  const kayitla = (L, r, f) => { const d = onbellek ? onbellek.damga(L, r) : undefined; if (d == null) { hedef = null; f(); return; }
    const ka = 'o\u0000' + L + '\u0000' + r.id, e = onbellek.harita.get(ka); if (e && e.d === d) { for (const [k, v] of e.v) o[k] = (o[k] || 0) + v; return; }
    hedef = []; f(); onbellek.harita.set(ka, { d, v: hedef }); hedef = null; };
  for (const L of ['cariler', 'hesaplar']) for (const r of (Array.isArray(db[L]) ? db[L] : [])) { if (!r || r.id == null) continue;
    kayitla(L, r, () => { for (const f of Object.keys(OZET_ALAN[L])) koy(`${KOD[L]}|${parca(r.id)}|${f}`, tam(r[f], OLCEK.para)); }); }
  for (const L of Object.keys(STOK_LISTE)) for (const u of (Array.isArray(db[L]) ? db[L] : [])) { if (!u || u.id == null) continue; kayitla(L, u, () => { const kod = STOK_LISTE[L], id = parca(u.id);
    const rr = renkler(u);
    if (rr.length) for (const r of rr) { const v = parca(varyantKimligi(r));
      if (r.loklar && typeof r.loklar === 'object' && Object.keys(r.loklar).length) { for (const lk of Object.keys(r.loklar)) koy(`${kod}|${id}|${v}|${parca(lk)}`, tam(r.loklar[lk], OLCEK.miktar)); }
      else koy(`${kod}|${id}|${v}|-`, tam(r.stok, OLCEK.miktar)); }
    else if (u.loklar && typeof u.loklar === 'object' && Object.keys(u.loklar).length) { for (const lk of Object.keys(u.loklar)) koy(`${kod}|${id}|-|${parca(lk)}`, tam(u.loklar[lk], OLCEK.miktar)); }
    else koy(`${kod}|${id}|-|-`, tam(u.stok, OLCEK.miktar)); }); }
  return o;
}

// Özet değerini uygulama verisine yaz. Kayıt (henüz) yoksa false döner → çağıran bekletir. dizin: { L: Map(id → kayıt) } (büyük pakette hız)
export function ozetUygula(db, k, deger, dizin) {
  const a = anahtarCoz(k); if (!a) return false; const liste = Array.isArray(db[a.L]) ? db[a.L] : null; if (!liste) return false;
  const r = dizin && dizin[a.L] ? dizin[a.L].get(a.id) : liste.find(x => x && String(x.id) === a.id); if (!r) return false;
  if (a.tur === 'para') { r[a.alan] = +((deger || 0) / OLCEK.para).toFixed(2); return true; }
  const v = +((deger || 0) / OLCEK.miktar).toFixed(3);
  if (a.varyant == null) { if (a.lok == null) r.stok = v; else { r.loklar = r.loklar && typeof r.loklar === 'object' ? r.loklar : {}; r.loklar[a.lok] = v; } return true; }
  const rk = renkler(r).find(x => varyantKimligi(x) === a.varyant); if (!rk) return false;
  if (a.lok == null) rk.stok = v; else { rk.loklar = rk.loklar && typeof rk.loklar === 'object' ? rk.loklar : {}; rk.loklar[a.lok] = v; }
  return true;
}

// ---------- KAYIT: sayaç alanları çıkarılmış kopya ----------
// _m (uygulamanın yerel değişiklik damgası) da yazılmaz: bakiye değişince damga değişir → aksi halde her tahsilatta cari/kasa KAYDI boşuna yeniden yazılırdı
export function kayitTemizle(L, r) {
  const c = JSON.parse(JSON.stringify(r)); delete c._m;
  if (OZET_ALAN[L]) for (const f of Object.keys(OZET_ALAN[L])) delete c[f];
  if (STOK_LISTE[L]) { delete c.stok; delete c.loklar; if (Array.isArray(c.renkler)) c.renkler.forEach(x => { if (x && typeof x === 'object') { delete x.stok; delete x.loklar; } }); }
  return c;
}
// Gelen (temiz) kaydı yerel kayıtla birleştir: sayaç alanları YERELDEN korunur (onlar özet belgelerinden gelir)
export function kayitBirlestir(L, yerel, gelen) {
  const r = JSON.parse(JSON.stringify(gelen));
  // Yeni gelen kayıtta sayaç 0'dan başlar (özeti gelince düzelir; rolün okuyamadığı özet hiç gelmez → yerel işlemler doğru FARKI üretir)
  if (!yerel) { if (OZET_ALAN[L]) for (const f of Object.keys(OZET_ALAN[L])) if (r[f] === undefined) r[f] = 0; return r; }
  if (yerel._m !== undefined) r._m = yerel._m;
  if (OZET_ALAN[L]) for (const f of Object.keys(OZET_ALAN[L])) if (yerel[f] !== undefined) r[f] = yerel[f];
  if (STOK_LISTE[L]) { if (yerel.stok !== undefined) r.stok = yerel.stok; if (yerel.loklar !== undefined) r.loklar = JSON.parse(JSON.stringify(yerel.loklar));
    const yr = renkler(yerel); renkler(r).forEach(x => { const e = yr.find(z => varyantKimligi(z) === varyantKimligi(x)); if (e) { if (e.stok !== undefined) x.stok = e.stok; if (e.loklar !== undefined) x.loklar = JSON.parse(JSON.stringify(e.loklar)); } }); }
  return r;
}

// ---------- ANLIK GÖRÜNTÜ ve FARK ----------
// alanlar: { listeler: [kayıt listeleri — her öğe kendi belgesi], skalerler: [tek değer olarak saklanan alanlar] }
// Kayıt listesinde kimliksiz öğe varsa o öğe GÖNDERİLMEZ ve g.kimliksiz'de sayılır (durum ekranında görünür).
// onbellek (isteğe bağlı): { damga(L, r) → değişiklik damgası, harita: Map } — damgası değişmeyen kayıt yeniden JSON'a çevrilmez (büyük veride hız).
// Damga, kaydın HER içerik değişikliğinde değişmeli (uygulamada save() → _damgala bunu yapar); gelen kayıt uygulanınca motor önbelleği günceller.
export function goruntu(db, alanlar, onbellek) {
  const g = { ozet: ozetCikar(db, onbellek), kayit: {}, skaler: {}, kimliksiz: {} };
  for (const ad of alanlar.listeler) { const v = db[ad]; if (!Array.isArray(v)) continue; const m = {};
    for (const r of v) { if (!r || typeof r !== 'object' || r.id == null) { g.kimliksiz[ad] = (g.kimliksiz[ad] || 0) + 1; continue; }
      const ka = ad + '\u0000' + r.id, d = onbellek ? onbellek.damga(ad, r) : undefined, e = onbellek && d != null ? onbellek.harita.get(ka) : null;
      if (e && e.d === d) { m[String(r.id)] = e.v; continue; }
      const j = kararliJSON(kayitTemizle(ad, r)); m[String(r.id)] = { h: ozetle(j), j }; if (onbellek && d != null) onbellek.harita.set(ka, { d, v: m[String(r.id)] }); }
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
    for (const id of Object.keys(s)) if (t[id] !== s[id].h) kayitlar.push({ L, id, j: s[id].j, h: s[id].h });
    if (g.kayit[L]) for (const id of Object.keys(t)) if (!s[id]) kayitlar.push({ L, id, j: null, h: null }); }   // kayıt listeden çıktı → mezar taşı (fiziksel silme yok)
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
export function islemlereBol(f, { id, kul, cihaz, tarih = Date.now(), aciklama = '', lokId = null, tur = 'genel', kesik = 0, cariAnahtar = null, kasaAnahtar = null }) {
  const birimler = [...Object.entries(f.etki).map(([k, d]) => ({ t: 'o', k, d })), ...f.kayitlar.map(x => ({ t: 'k', x })), ...f.skalerler.map(x => ({ t: 's', x }))];
  const gruplar = []; for (let i = 0; i < birimler.length; i += PARCA_SINIRI) gruplar.push(birimler.slice(i, i + PARCA_SINIRI));
  return gruplar.map((g, i) => {
    const etki = {}, kayitlar = [], skalerler = [];
    for (const b of g) { if (b.t === 'o') etki[b.k] = b.d; else if (b.t === 'k') kayitlar.push(b.x); else skalerler.push(b.x); }
    return { id: gruplar.length > 1 ? `${id}-p${i + 1}` : id, grup: id, parca: i + 1, parcaSayisi: gruplar.length, surum: SURUM, kul, cihaz, tarih, aciklama: String(aciklama).slice(0, 200), lokId,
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
export const tersEtki = (etki) => Object.fromEntries(Object.entries(etki).map(([k, d]) => [k, -d]));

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
const DOMEN_TABLO = { stok: ['urunler', 'hammadde', 'malSiparis', 'malKat', 'transferler'], cari: ['cariler'], kasa: ['hesaplar', 'hareketler', 'ortakHarcama', 'gunSonu', 'poslar'],
  satis: ['satislar', 'bekleyenPortal', 'islenenSiparis', 'kuponlar', 'stokBildirim'], cek: ['cekler'], uretim: ['isemirleri', 'maliyetler'], yonetim: ['rolAyar'] };
export function domenBul(L) { for (const [d, l] of Object.entries(DOMEN_TABLO)) if (l.includes(L)) return d; return 'ayar'; }
const OKU = { magaza: ['stok', 'cari', 'satis', 'ayar', 'yonetim'], depocu: ['stok', 'ayar', 'yonetim'], fasontakip: ['stok', 'uretim', 'ayar', 'yonetim'] };
const YAZ = { magaza: ['stok', 'cari', 'satis', 'ayar'], depocu: ['stok'], fasontakip: ['uretim', 'ayar'] };
export const yoneticiRol = (rol) => rol === 'admin' || rol === 'ortak';
export const rolOkur = (rol, d) => yoneticiRol(rol) || (OKU[rol] || []).includes(d);
export const rolYazar = (rol, d) => yoneticiRol(rol) || (YAZ[rol] || []).includes(d);
const OZET_DOMEN = { c: 'cari', h: 'kasa', u: 'stok', m: 'stok' };
// Rolün okuyabildiği özet türleri (dinleyici sorgusu bu türlerle sınırlanır; kurallar sorguyu bütün olarak denetler)
export const rolOzetTurleri = (rol) => Object.keys(OZET_DOMEN).filter(t => rolOkur(rol, OZET_DOMEN[t]));
// Rolün yazabildiği: kayıt listesi / özet türü / ayar. Lokasyon sınırını yalnız sunucu (kurallar) kesin bilir; burada tür düzeyi.
export function rolIzinli(rol) {
  return (tur, ad) => {
    if (yoneticiRol(rol)) return true;
    if (tur === 'kayit') return rolYazar(rol, domenBul(ad)) || (rol === 'magaza' && (ad === 'hareketler' || ad === 'cekler'));
    if (tur === 'skaler') return ad !== 'rolAyar' && rolYazar(rol, 'ayar');
    /* fason takipçi: üretim işleminde hammadde düşümü ve (stoklamada) yeni mamul kaydı — kurallar işlem türünü 'uretim' ile sınırlar */
    if (tur === 'kayit' && rol === 'fasontakip' && (ad === 'hammadde' || ad === 'urunler')) return true;
    if (tur === 'ozet') { const t = String(ad)[0]; return (t === 'c' && (rol === 'magaza' || rol === 'fasontakip')) || (t === 'h' && rol === 'magaza') || (t === 'u' && (rol === 'magaza' || rol === 'depocu' || rol === 'fasontakip')) || (t === 'm' && (rol === 'depocu' || rol === 'fasontakip')); }
    return false; };
}
// Rolün dinleyebildiği alanlar
export const rolAlanlari = (rol, alanlar) => ({ listeler: alanlar.listeler.filter(L => rolOkur(rol, domenBul(L)) || (rol === 'magaza' && L === 'hesaplar') || (rol === 'fasontakip' && L === 'cariler')), skalerler: alanlar.skalerler });
// Rolün listeyi yalnız bir alt kümesiyle okuyabildiği durumlar (kurallar sorguyu bütün olarak denetler → sorgu aynı süzgeçle kurulmalı)
// fason takipçi: yalnız FASON tipindeki cari kayıtları (adı, ücret bilgisi) — bakiye ayrı özet belgesinde ve OKUNMAZ
export const rolListeSuzgec = (rol) => rol === 'fasontakip' ? { cariler: ['q_tip', '==', 'fason'] } : {};
