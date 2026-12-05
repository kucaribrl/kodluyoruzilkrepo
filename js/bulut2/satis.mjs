// IQ Basics — BULUT 2 · SATIŞ BÜTÜNLÜĞÜ (saf mantık; tarayıcı, Node ve Cloud Functions'ta aynı kod). denetim.mjs → K9 buradan çağrılır.
// Uygulamanın satış hesabının (index.html: satisHesap, applySatis, revertSatis, _satisIptalHazirla, satisGeriAl, iadeKaydet, iadeSil)
// birebir karşılığıdır; o fonksiyonlar değişirse burası da değişmeli (test/47 aynı ekran akışlarını bu denetimden geçirir).
//
// İki katman:
//  (a) SATIR / TOPLAM: yeni ya da düzeltilen satışta her satırın ürünü, rengi (ad + rid), bedeni, adedi, fiyatı; iskonto, vade farkı, KDV,
//      taşıma, ekstralar; para birimi ve kuru; tutar = satırlardan yeniden hesaplanan toplam; ödenen = ödeme satırlarının TL toplamı / kur.
//  (b) ETKİ: satış kaydının ÖNCEKİ (sunucudaki) hali ile YENİ hali arasındaki geçişten beklenen cari / kesik / kasa / stok farkı ve çek
//      kayıtları; işlemin bildirdiği fark bununla karşılaştırılır. Geçişler: yeni satış, düzeltme, iptal, iptali geri alma, iade, iade geri alma.
// Önceki hal yalnız güvenilir sunucuda bilinir (once) → (b) yalnız orada; (a) her yerde çalışır.
import { parca, KIR, kovaCoz } from './cekirdek.mjs';

const kurus = (v) => Math.round((+v || 0) * 100), binde = (v) => Math.round((+v || 0) * 1000);
const sayi = (x) => typeof x === 'number' && isFinite(x);
const PB = ['TL', 'USD', 'EUR'];
const KUCUK = 0.0051;   // para birimi küsurat payı (yarım kuruş; uygulama bazı yerlerde toFixed(2) ile yuvarlar)
const renkler = (u) => (u && Array.isArray(u.renkler) ? u.renkler.filter(x => x && typeof x === 'object') : []);
const seriMi = (u) => !!(u && u.birim === 'seri' && (+u.seri || 1) > 1);
export const satisKuru = (s) => +s.satisKur || (s.pb && s.pb !== 'TL' ? null : 1);   // uygulamadaki satisDiv
const iadeMi = (s) => s && s.tip === 'iade';
// v189: satış geri alınırken çek / POS kaydının "iptal" hali: durum iptal + iptal işareti; para / tür / cari / vade / POS alanları önceki kayıtla AYNI
export function cekIptalGecerli(r, o) { if (!r || r.durum !== 'iptal' || r.iptal !== true) return false; if (!o) return true;
  return ['tutar', 'tur', 'tip', 'cariId', 'vade', 'posId', 'komisyon', 'hesapId', 'lokId'].every(k => JSON.stringify(r[k] === undefined ? null : r[k]) === JSON.stringify(o[k] === undefined ? null : o[k])); }
const aktif = (s) => !!s && !s.iptal;

// Satışın FİNANSAL imzası: bunlar değişmeden (ör. teslim durumu, kargo, sipariş takibi) satış etkisi değişmez → kontrol gerekmez
const IMZA = ['tip', 'mid', 'lokId', 'pb', 'satisKur', 'tutar', 'odenen', 'kesik', 'kalemler', 'odemeler', 'iptal', 'nakit', 'hesapId', 'defolu', 'kaynakId', 'odemeHesapId', 'odemeCekId'];
export const finansImza = (s) => s ? JSON.stringify(IMZA.map(a => s[a] === undefined ? null : s[a])) : 'yok';

// Satır rengini ürünün renk nesnesine çöz: rid varsa rid ile (tek aday), yoksa ad ile. Dönen: { ro, hata }
function renkCoz(u, rr) { const rs = renkler(u);
  if (rr.rid !== undefined) { const a = rs.filter(x => x.rid === rr.rid); if (a.length !== 1) return { ro: null, hata: 'renk kimliği (rid) ' + (a.length ? 'birden fazla' : 'bulunamadı') };
    if (a[0].ad !== rr.ad) return { ro: a[0], hata: 'renk kimliği ile renk adı uyuşmuyor (' + rr.ad + ' ↔ ' + a[0].ad + ')' }; return { ro: a[0] }; }
  const a = rs.filter(x => x.ad === rr.ad); return { ro: a[0] || null, hata: a.length > 1 ? 'aynı adla birden fazla renk' : a.length ? null : 'renk üründe yok' }; }
export const varyant = (ro, ad) => ro ? (ro.rid ? 'r:' + ro.rid : 'a:' + ro.ad) : 'a:' + ad;
export { renkCoz };
// seri içeriği (beden → bir serideki adet), uygulamadaki seriIcerik ile aynı
export const seriIcerik = (u) => { const o = {}; for (const x of (u && u.bedenler) || []) { const b = typeof x === 'object' ? x.beden : x, a = typeof x === 'object' ? (+x.adet || 1) : 1; if (b) o[b] = (o[b] || 0) + a; } return o; };
// stok grubu: ürün + renk (fiziksel lokasyonlar ve rezerve aynı grupta, birim seri/adet) · kırık parça her beden ayrı grup (birim parça)
// kırık parça: lokasyon + beden ayrı grup (rezerve kırık aynı grupta — aynı lokasyonun aynı bedeni)
export const stokGrubu = (k) => { const p = k.split('|'); const kv = kovaCoz(p[3] == null || p[3] === '-' ? null : decodeURIComponent(p[3])); return p.slice(0, 3).join('|') + (kv.beden != null ? '|' + parca((kv.lok || '') + KIR + kv.beden) : ''); };

// ---------- (a) SATIR / TOPLAM ----------
// s: satış kaydı · urunBul(id) · once (önceki hal, düzeltmede) · Dönen: hata listesi
export function satisSatirDenetle(s, urunBul, onceki = null) {
  const h = []; const bir = (m) => { if (h.length < 40) h.push(m); };
  // Portal (müşteri siparişi) onayı uygulamada farklı fiyat kuralıyla satışa döner (portalOnay): katalogda olmayan ürün stok düşmeden kabul
  // edilir, eksik renk açılır, sipariş tutarı satır toplamından en çok 0,5 TL sapabilir (yuvarlama artığı). Bu MEVCUT kural aynen uygulanır.
  const portal = !!s && s.kaynak === 'portal' && (s.pb || 'TL') === 'TL' && !(s.odemeler || []).length;
  if (!s || typeof s !== 'object') return ['satış kaydı okunamadı'];
  if (!PB.includes(s.pb || 'TL')) bir('para birimi geçersiz: ' + s.pb);
  const div = satisKuru(s); if (!sayi(div) || div <= 0) bir('satış kuru geçersiz'); if ((s.pb || 'TL') === 'TL' && div !== 1) bir('TL satışta kur 1 olmalı');
  if (!Array.isArray(s.kalemler) || !s.kalemler.length) bir('satışta satır yok');
  for (const a of ['iskonto', 'vadeFarki', 'kdv', 'tasima']) if (s[a] != null && (!sayi(+s[a]) || +s[a] < 0)) bir(a + ' geçersiz');
  if (+s.iskonto > 100) bir('iskonto %100\'ü aşamaz');
  let ara = 0;
  (s.kalemler || []).forEach((k, i) => { const sira = (i + 1) + '. satır'; if (!k || typeof k !== 'object') return bir(sira + ' okunamadı');
    const u = urunBul(k.uid); if (!u) { if (portal) { if (sayi(k.mik) && sayi(k.fiyat)) ara += k.mik * k.fiyat; return; } return bir(sira + ': ürün bulunamadı (' + k.uid + ')'); }
    if (!sayi(k.fiyat) || k.fiyat < 0) bir(sira + ': fiyat geçersiz (' + k.fiyat + ')');
    if (!sayi(k.mik) || k.mik <= 0) bir(sira + ': adet geçersiz (' + k.mik + ')');
    if (sayi(k.mik) && seriMi(u) && !k.kirik && !Number.isInteger(k.mik)) bir(sira + ': seri ürün adedi tam sayı olmalı');
    const rr = Array.isArray(k.renkler) ? k.renkler : [];
    if (renkler(u).length && !rr.length) bir(sira + ': renkli ürün satırında renk yok');
    if (rr.length) { let top = 0;
      for (const r of rr) { if (!r || typeof r !== 'object') { bir(sira + ': renk satırı okunamadı'); continue; } const c = renkCoz(u, r);
        // düzeltmede eski (rid'siz / yeniden adlandırılmış) renk satırı korunabilir: yalnız önceki halde AYNEN varsa
        const eskidenVar = onceki && (onceki.kalemler || []).some(z => z && z.uid === k.uid && (z.renkler || []).some(y => y && y.ad === r.ad && y.rid === r.rid));
        if (c.hata && !((eskidenVar || portal) && !c.ro)) bir(sira + ' · ' + r.ad + ': ' + c.hata);
        if (k.kirik) { const b = r.beden; if (!b || typeof b !== 'object' || Array.isArray(b) || !Object.keys(b).length || !Object.values(b).every(v => Number.isInteger(v) && v >= 0) || !Object.values(b).some(v => v > 0)) bir(sira + ' · ' + r.ad + ': kırık seri beden dağılımı geçersiz');
          const ic = {}; for (const x of (u.bedenler || [])) { const bd = typeof x === 'object' ? x.beden : x; if (bd) ic[bd] = 1; } if (b && typeof b === 'object') for (const bd of Object.keys(b)) if (Object.keys(ic).length && !ic[bd]) bir(sira + ' · ' + r.ad + ': "' + bd + '" bedeni üründe yok'); }
        else { if (!sayi(r.mik) || r.mik <= 0) bir(sira + ' · ' + r.ad + ': adet geçersiz'); else top += r.mik; if (seriMi(u) && sayi(r.mik) && !Number.isInteger(r.mik)) bir(sira + ' · ' + r.ad + ': seri ürün adedi tam sayı olmalı'); } }
      if (!k.kirik && sayi(k.mik) && Math.abs(top - k.mik) > 1e-9) bir(sira + ': renk adetleri toplamı (' + top + ') satır adedine (' + k.mik + ') eşit değil'); }
    if (sayi(k.mik) && sayi(k.fiyat)) ara += k.mik * k.fiyat; });
  if (h.length) return h;
  // toplam (uygulamadaki satisHesap ile aynı sıra)
  const isk = +s.iskonto || 0, vf = +s.vadeFarki || 0, kdv = +s.kdv || 0, tasima = +s.tasima || 0;
  const ekstra = (s.ekstralar || []).reduce((a, x) => { if (!x || !sayi(+x.tutar) || +x.tutar <= 0) bir('ekstra ücret geçersiz'); return a + (+x.tutar || 0); }, 0);
  const mal = ara * (1 - isk / 100) * (1 + vf / 100), kdvT = mal * kdv / 100, tutar = mal / div + kdvT / div + tasima + ekstra;
  const pay = KUCUK + 1e-9 * Math.abs(tutar);
  if (s.araToplam != null && !portal && Math.abs(+s.araToplam - ara) > pay * div) bir(`ara toplam satırlarla tutmuyor (kayıtta ${s.araToplam}, satırlardan ${+ara.toFixed(4)})`);
  if (!sayi(s.tutar) || Math.abs(s.tutar - tutar) > (portal ? 0.5 + KUCUK : pay)) bir(`satış tutarı satırlardan hesaplanandan farklı (kayıtta ${s.tutar}, hesaplanan ${+tutar.toFixed(4)} ${s.pb || 'TL'})`);
  if (tutar * div <= 0.5) bir('satış tutarı 0 (0 TL satış olmaz)');
  // ödeme
  if (!sayi(s.odenen) || s.odenen < -KUCUK) bir('ödenen tutar geçersiz');
  const kesik = +s.kesik || 0; if (!sayi(kesik) || kesik < 0) bir('kesik geçersiz'); else if (kesik > Math.max(0, (+s.tutar || 0) - (+s.odenen || 0)) + pay) bir('kesik kalan borcu aşamaz');
  let odTL = 0; for (const [i, l] of (s.odemeler || []).entries()) { const sira = 'ödeme ' + (i + 1);
    if (!l || typeof l !== 'object' || !sayi(+l.tutar) || +l.tutar <= 0) { bir(sira + ': tutar geçersiz'); continue; }
    if (!PB.includes(l.pb || 'TL')) bir(sira + ': para birimi geçersiz');
    if (!sayi(l._tl) || l._tl <= 0) { bir(sira + ': TL karşılığı yok'); continue; }
    if ((l.pb || 'TL') === 'TL' && Math.abs(l._tl - l.tutar) > KUCUK) bir(sira + ': TL ödemede TL karşılığı tutarla aynı olmalı');
    if ((l.tur === 'Çek' || l.tur === 'Kredi Kartı') ? l._cekId == null : l._hesapId == null) bir(sira + ': ' + ((l.tur === 'Çek' || l.tur === 'Kredi Kartı') ? 'çek/POS kaydı yok' : 'kasa hesabı yok'));
    odTL += l._tl; }
  const tak = (s.taksitler || []).filter(t => t && t.odendi).reduce((a, t) => a + (+t.tutar || 0), 0);
  if (sayi(s.odenen) && Math.abs(s.odenen * div - odTL - tak * div) > 0.01 * Math.max(1, (s.odemeler || []).length)) bir(`ödenen (${s.odenen} ${s.pb || 'TL'}) ödeme satırlarının toplamıyla tutmuyor (${+(odTL / div).toFixed(4)})`);
  return h;
}

// İade satırları: kaynak satıştan, satıldığından fazla (önceki iadeler düşülerek) iade edilemez; fiyat / iskonto / KDV / kur kaynakla aynı
export function iadeSatirDenetle(r, kaynak, digerIadeler = []) {
  const h = []; const bir = (m) => { if (h.length < 40) h.push(m); };
  if (!kaynak) return ['iadenin kaynak satışı bulunamadı (' + r.kaynakId + ')'];
  if (iadeMi(kaynak)) return ['iadenin kaynağı bir iade olamaz'];
  if (kaynak.iptal) bir('iptal edilmiş satış iade edilemez');
  if (String(kaynak.mid) !== String(r.mid)) bir('iade carisi kaynak satışın carisi değil');
  if ((kaynak.pb || 'TL') !== (r.pb || 'TL')) bir('iade para birimi kaynak satışla aynı olmalı');
  const div = satisKuru(kaynak) || 1; if (Math.abs((+r.satisKur || 1) - div) > 1e-9) bir('iade kuru kaynak satışın kuruyla aynı olmalı');
  if ((+r.iskonto || 0) !== (+kaynak.iskonto || 0) || (+r.kdv || 0) !== (+kaynak.kdv || 0)) bir('iade iskonto / KDV oranı kaynak satışla aynı olmalı');
  const satilan = {}, iadeli = {}; const anah = (k, ad) => k.uid + '\u0000' + (ad == null ? '_' : ad);
  // kırık seri satırı beden beden sayılır (anahtar: renk|beden)
  const say = (m, k) => { if (!k) return; const ek = (a, v) => { m[a] = (m[a] || 0) + v; };
    if (k.kirik) { for (const x of k.renkler || []) for (const [b, q] of Object.entries(x.beden || {})) ek(anah(k, x.ad + '|' + b), +q || 0); }
    else if (k.renkler && k.renkler.length) for (const x of k.renkler) ek(anah(k, x.ad), +x.mik || 0); else ek(anah(k), +k.mik || 0); };
  for (const k of kaynak.kalemler || []) say(satilan, k);
  for (const d of digerIadeler) if (d && !d.iptal && String(d.id) !== String(r.id)) for (const k of d.kalemler || []) say(iadeli, k);
  let ara = 0; const bu = {};
  for (const [i, k] of (r.kalemler || []).entries()) { const sira = (i + 1) + '. iade satırı';
    const kk = (kaynak.kalemler || []).find(z => z && z.uid === k.uid && !!z.kirik === !!k.kirik); if (!kk) { bir(sira + ': ürün kaynak satışta yok'); continue; }
    if (!sayi(k.fiyat) || Math.abs(k.fiyat - kk.fiyat) > KUCUK) bir(sira + ': fiyat kaynak satıştaki fiyattan farklı');
    if (!sayi(k.mik) || k.mik <= 0) { bir(sira + ': adet geçersiz'); continue; }
    if (k.kirik) { let t = 0; for (const x of k.renkler || []) for (const [b, q] of Object.entries(x.beden || {})) { if (!Number.isInteger(q) || q <= 0) { bir(sira + ' · ' + x.ad + ' ' + b + ': adet geçersiz'); continue; } t += q; bu[anah(k, x.ad + '|' + b)] = (bu[anah(k, x.ad + '|' + b)] || 0) + q; }
      if (t !== k.mik) bir(sira + ': beden adetleri toplamı satır adedine eşit değil'); }
    else if (k.renkler && k.renkler.length) { let t = 0; for (const x of k.renkler) { if (!sayi(x.mik) || x.mik <= 0) { bir(sira + ' · ' + x.ad + ': adet geçersiz'); continue; } t += x.mik; bu[anah(k, x.ad)] = (bu[anah(k, x.ad)] || 0) + x.mik; }
      if (Math.abs(t - k.mik) > 1e-9) bir(sira + ': renk adetleri toplamı satır adedine eşit değil'); }
    else bu[anah(k)] = (bu[anah(k)] || 0) + k.mik;
    ara += (+k.mik || 0) * (+k.fiyat || 0); }
  if (!(r.kalemler || []).length) bir('iadede satır yok');
  for (const a of Object.keys(bu)) { const kalan = (satilan[a] || 0) - (iadeli[a] || 0); if (bu[a] > kalan + 1e-9) bir(`${a.split('\u0000')[1] === '_' ? '' : a.split('\u0000')[1] + ': '}satılandan fazla iade (satılan ${satilan[a] || 0}, önceden iade ${iadeli[a] || 0}, bu iade ${bu[a]})`); }
  const net = ara * (1 - (+kaynak.iskonto || 0) / 100) * (1 + (+kaynak.vadeFarki || 0) / 100) * (1 + (+kaynak.kdv || 0) / 100);
  if (!sayi(r.tutar) || Math.abs(r.tutar - net / div) > KUCUK + 1e-9 * Math.abs(net)) bir(`iade tutarı satırlardan hesaplanandan farklı (kayıtta ${r.tutar}, hesaplanan ${+(net / div).toFixed(4)})`);
  if (r.nakit && r.hesapId == null) bir('nakit iadede kasa yok');
  return h;
}

// ---------- (b) ETKİ ----------
// Bir satış / iade kaydının uygulamadaki etkisi (yon +1 = uygula, −1 = geri al). Dönen: { etki: {anahtar|grup: tamsayı}, cek: {ekle:[], sil:[]}, kasaHareketsiz: {}, atla: [] }
// Stok, lokasyon ayrımı gözetmeden ürün+renk GRUBU ('u|ürün|renk') olarak verilir: tek lokasyonlu eski veride ilk satış özet anahtarını
// 'u|…|-' den 'u|…|lok' a taşır (toplam aynı kalır); lokasyon ayrıca denetlenir.
function etkiHesapla(s, yon, urunBul, ek = {}) {
  const e = { etki: {}, stokLok: s.lokId || null, rezLok: s.siparisId != null && s.lokId ? s.lokId + '~R' : null, cek: { ekle: [], sil: [] }, kasaHareketsiz: {}, hareket: [], atla: [], kirikGeri: [] };
  const ekle = (k, v) => { if (v) e.etki[k] = (e.etki[k] || 0) + v; };
  const div = satisKuru(s); if (!sayi(div) || div <= 0) { e.atla.push('kur geçersiz'); return e; }
  const stok = (isaret) => { for (const k of s.kalemler || []) { if (!k) continue; const u = urunBul(k.uid); if (!u) { e.atla.push('ürün bulunamadı ' + k.uid); continue; }
    if (k.kirik) {   // kırık seri (kirikStokUygula): çıkışta önce tek parça, yetmezse tam seri bozulur (rr.boz kaydedilir); girişte parça döner, bozulan seri en çok rr.boz kadar yeniden tamamlanır
      const ic = seriIcerik(u); for (const rr of k.renkler || []) { const c = renkCoz(u, rr), g = `u|${parca(u.id)}|${parca(varyant(c.ro, rr.ad))}`, q = rr.beden || {};
        const kg = (b) => g + '|' + parca((s.lokId || '') + KIR + b), bedenler = [...new Set([...Object.keys(ic), ...Object.keys(q)])];
        if (isaret < 0) { const boz = +rr.boz || 0; ekle(g, -binde(boz)); for (const b of bedenler) ekle(kg(b), binde((ic[b] || 0) * boz - (+q[b] || 0))); }
        else { for (const b of Object.keys(q)) ekle(kg(b), binde(+q[b] || 0)); if (+rr.boz > 0) e.kirikGeri.push({ g, ic, kg, bozMax: +rr.boz || 0 }); } }
      continue; }
    if (Array.isArray(k.renkler) && k.renkler.length && renkler(u).length) for (const rr of k.renkler) { const c = renkCoz(u, rr); ekle(`u|${parca(u.id)}|${parca(varyant(c.ro, rr.ad))}`, isaret * binde(rr.mik)); }
    else ekle(`u|${parca(u.id)}|-`, isaret * binde(k.mik)); } };
  const cari = s.mid != null ? `c|${parca(s.mid)}|` : null;
  /* v190: cariPB'li satış / iade cari etkisini KENDİ para biriminde (çevrimsiz) yazar; cariPB'siz eski kayıt tarihsel TL (× kur) */
  const cpb = ['USD', 'EUR'].includes(s.cariPB) ? s.cariPB : 'TL', calan = cpb === 'USD' ? 'bakiyeUSD' : cpb === 'EUR' ? 'bakiyeEUR' : 'bakiye', cdiv = cpb === 'TL' ? div : 1;
  if (iadeMi(s)) {   // iadeKaydet (+1) / iadeSil (−1)
    if (!s.defolu) stok(+yon);
    const tl = (+s.tutar || 0) * div;
    if (s.nakit) { if (s.hesapId != null) { const kt = s.hesapTutar != null ? +s.hesapTutar : tl; ekle(`h|${parca(s.hesapId)}|bakiye`, -yon * kurus(kt)); e.hareket.push({ hesapId: s.hesapId, yon: yon > 0 ? 'out' : 'in', tl: kt }); } }
    else if (cari) ekle(cari + calan, -yon * kurus((+s.tutar || 0) * cdiv));
    return e; }
  stok(-yon);
  if (cari) { ekle(cari + calan, yon * kurus(((+s.tutar || 0) - (+s.odenen || 0) - (+s.kesik || 0)) * cdiv)); if (+s.kesik) ekle(cari + 'kesikToplam', yon * kurus((+s.kesik || 0) * div)); }
  if (ek.taksit && cari) { const tak = (s.taksitler || []).filter(t => t && t.odendi).reduce((a, t) => a + (+t.tutar || 0), 0); if (tak) ekle(cari + calan, yon * kurus(tak * cdiv)); }
  if (Array.isArray(s.odemeler) && s.odemeler.length) for (const l of s.odemeler) { if (!l) continue; const tl = l._tl != null ? +l._tl : null; if (!sayi(tl) || tl <= 0) continue;
    if (l._cekId != null) (yon > 0 ? e.cek.ekle : e.cek.sil).push({ id: l._cekId, tl: l._cekPB && l._cekPB !== 'TL' ? +l.tutar || 0 : tl, pb: l._cekPB || 'TL', tur: l.tur });   /* v191: dövizli çek kendi para biriminde */
    else if (l._hesapId != null) { const kt = (l._hesapPB && l._hesapPB !== 'TL' && l._hesapTutar != null) ? +l._hesapTutar : tl;   /* v190: döviz kasasına kendi tutarıyla */
      ekle(`h|${parca(l._hesapId)}|bakiye`, yon * kurus(kt)); e.hareket.push({ hesapId: l._hesapId, yon: yon > 0 ? 'in' : 'out', tl: kt }); } }
  else if (yon < 0 && +s.odenen > 0) {   // eski kayıt uyumu (revertSatis): ödeme satırı olmayan eski satış
    if (s.odemeCekId != null) e.cek.sil.push({ id: s.odemeCekId, tl: null });
    else if (s.odemeHesapId != null) { const k = `h|${parca(s.odemeHesapId)}|bakiye`; ekle(k, -kurus(s.odenen * div)); e.kasaHareketsiz[k] = (e.kasaHareketsiz[k] || 0) - kurus(s.odenen * div); } }
  return e;
}

// Ana denetim. kayitlar: [{ L, id, j }] (op'un yazdığı) · once: { L: { id: önceki | null } } · bul: { urun, satis(id), iadeler(kaynakId) → [], onceHash(L,id) }
// Dönen: { aktif, kontrol, bulgu, atlanan, kasaHareketsiz }
export function satisDenetle(op, kayitlar, bul = {}, once = null) {
  const sonuc = { aktif: false, kontrol: [], bulgu: [], atlanan: [], kasaHareketsiz: {} };
  const coz = (x) => { try { return x.j ? JSON.parse(x.j) : null; } catch (e) { return undefined; } };
  const satis = (kayitlar || []).filter(x => x.L === 'satislar'); if (!satis.length) return sonuc;
  const opKayit = (L, id) => { const x = (kayitlar || []).find(y => y.L === L && String(y.id) === String(id)); return x ? coz(x) : undefined; };
  const urunOnce = (id) => (once && once.urunler && once.urunler[String(id)]) || opKayit('urunler', id) || (bul.urun ? bul.urun(id) : null);
  const B = (kontrol, anahtar, beklenen, gercek, not) => sonuc.bulgu.push({ kontrol, anahtar, beklenen, gercek, ...(not ? { not } : {}) });
  // (a) satır / toplam — önceki hali bilinmese de (yeni satış türünde) çalışır
  for (const x of satis) { const s = coz(x); if (s === undefined) { B('K9 satış kaydı', 'satislar/' + x.id, 'okunur kayıt', 'bozuk'); continue; } if (!s) continue;
    const o = once ? ((once.satislar || {})[String(x.id)] || null) : undefined;
    const yeniMi = o === null || (o === undefined && op.tur === 'satis' && !iadeMi(s));
    const duzeltme = o && aktif(o) && aktif(s) && !iadeMi(s) && finansImza(o) !== finansImza(s) && finansImza({ ...o, odenen: 0 }) !== finansImza({ ...s, odenen: 0 });   /* yalnız ödenen değiştiyse taksit tahsilatı */
    if (aktif(s) && !iadeMi(s) && (yeniMi || duzeltme)) { sonuc.kontrol.push('K9 satış satırları ve toplamı'); sonuc.aktif = true;
      for (const m of satisSatirDenetle(s, urunOnce, duzeltme ? o : null)) B('K9 satış satırları ve toplamı', 'satislar/' + x.id, 'geçerli', 'geçersiz', m); }
    if (aktif(s) && iadeMi(s) && (o === null || (o === undefined && op.tur === 'iade'))) { sonuc.kontrol.push('K9 iade satırları'); sonuc.aktif = true;
      const kaynak = bul.satis ? bul.satis(s.kaynakId) : undefined; if (kaynak === undefined) sonuc.atlanan.push('K9: iadenin kaynak satışı okunamadı (yalnız sunucuda)');
      else for (const m of iadeSatirDenetle(s, kaynak, bul.iadeler ? bul.iadeler(s.kaynakId) || [] : [])) B('K9 iade satırları', 'satislar/' + x.id, 'geçerli', 'geçersiz', m); } }
  if (!once) { if (sonuc.aktif) sonuc.atlanan.push('K9: satışın önceki hali bilinmiyor — etki kesin denetimi yalnız güvenilir sunucuda'); return sonuc; }

  // (b) etki: önceki hal → yeni hal
  const bek = { etki: {}, lok: {}, cekEkle: [], cekSil: [], hareket: [], kirikGeri: [] }; let gecis = 0, atla = [];
  const topla = (e, isaret = 1) => { for (const [k, v] of Object.entries(e.etki)) bek.etki[k] = (bek.etki[k] || 0) + isaret * v;
    for (const k of Object.keys(e.etki)) if (k[0] === 'u') { const st = (bek.lok[k] = bek.lok[k] || new Set()); st.add(e.stokLok); if (e.rezLok) st.add(e.rezLok); }
    bek.kirikGeri.push(...e.kirikGeri);
    bek.cekEkle.push(...e.cek.ekle); bek.cekSil.push(...e.cek.sil); bek.hareket.push(...e.hareket); atla.push(...e.atla);
    for (const [k, v] of Object.entries(e.kasaHareketsiz)) sonuc.kasaHareketsiz[k] = (sonuc.kasaHareketsiz[k] || 0) + v; };
  for (const x of satis) { const s = coz(x); if (s === undefined) continue; const o = (once.satislar || {})[String(x.id)] || null;
    // eşzamanlı değişiklik / kimlik çakışması: işlemi hazırlayan cihazın gördüğü önceki sürüm sunucudakiyle aynı olmalı
    if (bul.onceHash && x.o !== undefined) { const gercek = o ? [].concat(bul.onceHash('satislar', x.id) || []) : []; if (x.o ? !gercek.includes(x.o) : gercek.length)
      B('K9 eşzamanlı değişiklik', 'satislar/' + x.id, 'cihazın gördüğü sürüm', o ? 'sunucuda başka sürüm' : 'kayıt sunucuda yok',
        !x.o && o ? 'bu satış kimliği sunucuda BAŞKA bir satışa ait (kimlik çakışması) — üzerine yazılmaz' : 'satış bu cihaz görmeden başka cihazda değişmiş — yeniden açıp tekrar deneyin'); }
    if (s === null) { if (aktif(o)) B('K9 satış silinemez', 'satislar/' + x.id, 'iptal', 'silme', 'satış kaydı fiziksel silinmez; iptal edilir'); continue; }
    if (finansImza(o) === finansImza(s)) continue;
    gecis++; sonuc.aktif = true;
    if (o && iadeMi(o) !== iadeMi(s)) { B('K9 satış türü değişmez', 'satislar/' + x.id, o.tip || 'satis', s.tip || 'satis'); continue; }
    if (iadeMi(s)) { if (!o && aktif(s)) topla(etkiHesapla(s, +1, urunOnce));
      else if (o && aktif(o) && !aktif(s)) topla(etkiHesapla(s, -1, urunOnce));   /* iadeSil kırık satırda bozduğu seriyi yeni kayda yazar */
      else if (o && aktif(o) && aktif(s)) B('K9 iade değiştirilemez', 'satislar/' + x.id, 'değişmez', 'değişti', 'iade fişi düzeltilmez; geri alınıp yeniden yapılır');
      else if (o && !aktif(o) && aktif(s)) B('K9 iade geri alması geri alınamaz', 'satislar/' + x.id, 'iptal', 'aktif');
      continue; }
    if (!o) { if (aktif(s)) topla(etkiHesapla(s, +1, urunOnce)); continue; }                                   // yeni satış (iptal olarak doğan satış etkisizdir)
    if (aktif(o) && !aktif(s)) { topla(etkiHesapla(o, -1, urunOnce, { taksit: true })); continue; }           // iptal (ödenmiş taksit de cariden düşer)
    if (!aktif(o) && aktif(s)) { topla(etkiHesapla(s, +1, urunOnce, { taksit: true })); continue; }           // iptali geri alma
    if (aktif(o) && aktif(s) && finansImza({ ...o, odenen: 0 }) === finansImza({ ...s, odenen: 0 })) {   // taksit tahsilatı (taksitOdeKaydet): yalnız ödenen artar
      const div = satisKuru(s) || 1, yeni = (s.taksitler || []).filter((t, i) => t && t.odendi && !((o.taksitler || [])[i] || {}).odendi).reduce((a, t) => a + (+t.tutar || 0), 0), d = (+s.odenen || 0) - (+o.odenen || 0);
      if (!(d > 0) || Math.abs(d - yeni) > KUCUK) { B('K9 taksit tahsilatı', 'satislar/' + x.id, `ödenen +${yeni} (tahsil edilen taksitler)`, `ödenen ${d >= 0 ? '+' : ''}${+d.toFixed(4)}`); continue; }
      /* v191: cariPB'li satışın taksiti KENDİ para biriminde kapanır (hareket sema 2: cariTutar = mahsup, tutar = kasaya giren, kasanın para biriminde); eski satış TL × kur */
      const cpb = ['USD', 'EUR'].includes(s.cariPB) ? s.cariPB : 'TL', cdiv = cpb === 'TL' ? div : 1;
      const ck = `c|${parca(s.mid)}|${cpb === 'USD' ? 'bakiyeUSD' : cpb === 'EUR' ? 'bakiyeEUR' : 'bakiye'}`; bek.etki[ck] = (bek.etki[ck] || 0) - kurus(d * cdiv);
      const th = (kayitlar || []).filter(y => y.L === 'hareketler' && y.o == null).map(coz).filter(h => h && h.tip === 'tahsilat' && String(h.cariId) === String(s.mid) && h.yon === 'in');
      for (const h of th) if (h.sema === 2 && h.cariPB !== cpb) B('K9 taksit tahsilatı', 'hareketler/' + h.id, `kapatılan borç ${cpb}`, String(h.cariPB));
      const top = th.reduce((a, h) => a + (h.sema === 2 ? +h.cariTutar || 0 : +h.tutar || 0), 0); if (Math.abs(top - d * cdiv) > 0.01) B('K9 taksit tahsilatı', 'hareketler', `${+(d * cdiv).toFixed(2)} ${cpb} karşılığı tahsilat`, +top.toFixed(2));
      for (const h of th) { const hk = `h|${parca(h.hesapId)}|bakiye`; bek.etki[hk] = (bek.etki[hk] || 0) + kurus(h.tutar); }
      continue; }
    if (aktif(o) && aktif(s)) { topla(etkiHesapla(o, -1, urunOnce)); topla(etkiHesapla(s, +1, urunOnce)); continue; }   // düzeltme
  }
  if (!gecis) return sonuc;
  const ad = 'K9 satış etkisi = satış kaydı'; sonuc.kontrol.push(ad);
  const etki = op.etki || {};
  if (atla.length) { sonuc.atlanan.push('K9: ' + [...new Set(atla)].join(', ')); }
  // cari + kasa: anahtar anahtar (küsurat payı: 1 kuruş + katkı başına yarım kuruş)
  const pay = 2; const paraAnah = new Set([...Object.keys(bek.etki).filter(k => k[0] === 'c' || k[0] === 'h'), ...Object.keys(etki).filter(k => k[0] === 'c' || k[0] === 'h')]);
  for (const k of paraAnah) { const b = bek.etki[k] || 0, g = etki[k] || 0; if (Math.abs(b - g) > pay) B(ad, k, b, g); }
  // stok: ürün+renk grubu toplamı; grup dışı stok anahtarı yasak; lokasyon satışın lokasyonu (ya da eski tek lokasyon '-') olmalı
  const gGercek = {}; for (const [k, v] of Object.entries(etki)) if (k[0] === 'u') { const g = stokGrubu(k); gGercek[g] = (gGercek[g] || 0) + v;
    const lk = decodeURIComponent(k.split('|')[3] || '-'), izin = bek.lok[g];
    if (v && lk !== '-' && kovaCoz(lk).beden == null && izin && !izin.has(null) && !izin.has(lk)) B(ad + ' (lokasyon)', k, 0, v, 'stok satışın lokasyonundan düşmeli'); }
  // kırık seri geri dönüşü: kaç seri yeniden tamamlandı (m) gerçek seri farkından okunur; 0 ≤ m ≤ bozulan seri, parçalar m × içerik kadar azalır
  for (const kg of bek.kirikGeri) { const art = (gGercek[kg.g] || 0) - (bek.etki[kg.g] || 0), m = art / 1000;
    if (!Number.isInteger(m) || m < 0 || m > kg.bozMax) { B(ad + ' (kırık seri)', kg.g, `0…${kg.bozMax} seri yeniden tamamlanır`, m); continue; }
    if (m) { bek.etki[kg.g] = (bek.etki[kg.g] || 0) + art; for (const b of Object.keys(kg.ic)) bek.etki[kg.kg(b)] = (bek.etki[kg.kg(b)] || 0) - binde(kg.ic[b] * m); } }
  for (const g of new Set([...Object.keys(bek.etki).filter(k => k[0] === 'u'), ...Object.keys(gGercek)])) {
    const b = bek.etki[g] || 0, r = gGercek[g] || 0; if (Math.abs(b - r) > 1) B(ad + ' (stok)', g, b, r); }
  for (const k of Object.keys(etki)) if (k[0] === 'm' && etki[k]) B(ad, k, 0, etki[k], 'satış hammaddeye dokunamaz');
  // kasa hareketleri: her nakit/havale ödeme satırı için aynı kasada aynı tutarda hareket kaydı
  const hareketler = (kayitlar || []).filter(x => x.L === 'hareketler').map(coz).filter(Boolean);
  const kalanH = hareketler.slice(); for (const h of bek.hareket) { const i = kalanH.findIndex(z => String(z.hesapId) === String(h.hesapId) && z.yon === h.yon && Math.abs((+z.tutar || 0) - h.tl) <= KUCUK);
    if (i < 0) B(ad + ' (kasa hareketi)', `h|${parca(h.hesapId)}|bakiye`, `${h.yon} ${+h.tl.toFixed(2)}`, 'hareket yok'); else kalanH.splice(i, 1); }
  // çek / POS kayıtları
  const cekler = (kayitlar || []).filter(x => x.L === 'cekler');
  const sat0 = satis.map(coz).find(Boolean) || {};
  for (const c of bek.cekEkle) { const x = cekler.find(y => String(y.id) === String(c.id)); const r = x ? coz(x) : null;
    if (!r) { B(ad + ' (çek/POS)', 'cekler/' + c.id, 'yeni kayıt', 'yok'); continue; }
    if (Math.abs((+r.tutar || 0) - c.tl) > 0.01 || (r.pb || 'TL') !== (c.pb || 'TL') || r.tip !== 'alinan' || String(r.cariId) !== String(sat0.mid) || r.durum !== 'portfoyde') B(ad + ' (çek/POS)', 'cekler/' + c.id, `alınan, portföyde, ${+c.tl.toFixed(2)} TL, cari ${sat0.mid}`, `${r.tip}, ${r.durum}, ${r.tutar}, cari ${r.cariId}`); }
  for (const c of bek.cekSil) { const x = cekler.find(y => String(y.id) === String(c.id)); if (!x || x.j !== null) {
    const o = once.cekler && once.cekler[String(c.id)]; if (o === null && !x) continue;   /* zaten yok */
    /* v189: çek / POS kaydı SİLİNMEZ — aynı kayıt "iptal" durumunda kalır (tutar, tür, cari, vade değişmeden). Eski sürümün silmesi de kabul edilir. */
    const r = x ? coz(x) : null; if (r && cekIptalGecerli(r, o)) continue;
    B(ad + ' (çek/POS)', 'cekler/' + c.id, 'iptal edilir (satış geri alındı; tutar / cari / vade aynı) ya da silinir', x ? (r ? `${r.durum}${r.iptal ? ', iptal' : ''}` : 'duruyor') : 'işlemde yok'); } }
  for (const x of cekler) { if (bek.cekEkle.some(c => String(c.id) === String(x.id)) || bek.cekSil.some(c => String(c.id) === String(x.id))) continue;
    B(ad + ' (çek/POS)', 'cekler/' + x.id, 'dokunulmaz', 'değişti', 'satış işlemi ilgisiz çek kaydını değiştiremez'); }
  return sonuc;
}
