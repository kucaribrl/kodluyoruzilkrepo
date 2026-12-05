// IQ Basics — BULUT 2 · ÇOKLU PARA BİRİMİ saf mantığı (v190). Firestore'a dokunmaz; sunucu denetimi (denetim.mjs K2 / K14) ve testler kullanır.
// Uygulamadaki karşılıkları (index.html): pbGecerli, pbAlan, kurCifti, mahsupHesapla — AYNI tanım (test 56 karşılaştırır). Politika: docs/DOVIZ-CARI.md.
export const PB = ['TL', 'USD', 'EUR'];
export const pbGecerli = (pb) => PB.includes(pb);
export const pbAlan = (pb) => (pb === 'USD' ? 'bakiyeUSD' : pb === 'EUR' ? 'bakiyeEUR' : 'bakiye');
const kurus = (x) => Math.round((+x || 0) * 100);

// Kur yönü TEK tanım: "A/B" → 1 B = kur × A. TL içeren çiftte A = TL; USD ↔ EUR'da A = USD, B = EUR. Aynı para biriminde kur yok (null).
export function kurCifti(odemePB, borcPB) { if (odemePB === borcPB) return null; if (odemePB === 'TL' || borcPB === 'TL') return { A: 'TL', B: odemePB === 'TL' ? borcPB : odemePB }; return { A: 'USD', B: 'EUR' }; }

// Mahsup: borç B ise ödenen ÷ kur, borç A ise ödenen × kur. Tamsayı alt birim (kuruş / sent), kur 6 ondalık; BigInt, yarım yukarı.
export function mahsupHesapla(odemePB, borcPB, odenen, kur) {
  if (!pbGecerli(odemePB) || !pbGecerli(borcPB)) return { hata: 'Geçersiz para birimi' };
  const oK = kurus(odenen); if (!isFinite(+odenen) || oK < 0) return { hata: 'Geçersiz tutar' };
  if (odemePB === borcPB) return { mahsupK: oK, mahsup: oK / 100, kur: 1, kurMikro: 1000000, kurYon: null };
  const km = Math.round((+kur || 0) * 1e6); if (!isFinite(+kur) || !(km > 0)) return { hata: 'Kur sıfırdan büyük olmalı' };
  const c = kurCifti(odemePB, borcPB), O = BigInt(oK), K = BigInt(km), M = 1000000n; const [num, den] = borcPB === c.B ? [O * M, K] : [O * K, M];
  const q = Number((2n * num + den) / (2n * den)); return { mahsupK: q, mahsup: q / 100, kur: km / 1e6, kurMikro: km, kurYon: c.A + '/' + c.B }; }

// Sunucu tarafı (güncel kuru bilmeden) ters kur koruması: TL çiftinde 1 döviz ≥ 1 TL (≤ 100 000), USD/EUR 0,5–2.
export function kurSiniri(c, kur) { if (!c) return true; if (!(kur > 0) || !isFinite(kur)) return false; return c.A === 'TL' ? (kur >= 1 && kur <= 100000) : (kur >= 0.5 && kur <= 2); }
const ikiOndalik = (x) => isFinite(+x) && Math.abs(+x * 100 - Math.round(+x * 100)) < 1e-6;

// K14 — v190 hareketinin (sema 2) kendi içinde tutarlılığı: para birimleri geçerli, tutarlar ≥ 0 ve en çok 2 ondalık, aynı para biriminde
// mahsup = ödenen ve kur yok; farklıysa kur > 0, yönü doğru, sınır içinde ve mahsup = ödenen ÷/× kur (kuruşu kuruşuna).
export function hareketDovizDenetle(h) { const b = [], not = (x) => b.push(x);
  if (!h || h.sema !== 2) return b;
  if (!pbGecerli(h.pb)) not('ödeme para birimi geçersiz: ' + h.pb);
  if (!pbGecerli(h.cariPB)) not('cari para birimi geçersiz: ' + h.cariPB);
  if (b.length) return b;
  if (!ikiOndalik(h.tutar) || +h.tutar < 0) not('ödenen tutar geçersiz (≥ 0, en çok 2 ondalık): ' + h.tutar);
  if (!ikiOndalik(h.cariTutar) || +h.cariTutar < 0) not('mahsup tutarı geçersiz (≥ 0, en çok 2 ondalık): ' + h.cariTutar);
  if (h.kesik != null && (!ikiOndalik(h.kesik) || +h.kesik < 0)) not('kesik geçersiz: ' + h.kesik);
  const c = kurCifti(h.pb, h.cariPB);
  if (!c) { if (kurus(h.cariTutar) !== kurus(h.tutar)) not(`aynı para biriminde mahsup = ödenen olmalı (${h.tutar} ↔ ${h.cariTutar})`); if (h.kurYon) not('aynı para biriminde kur yönü olmaz'); return b; }
  if (!(+h.kur > 0)) { not('kur sıfır / eksi / yok'); return b; }
  if (h.kurYon !== c.A + '/' + c.B) not(`kur yönü ${c.A}/${c.B} olmalı (kayıtta ${h.kurYon})`);
  if (!kurSiniri(c, +h.kur)) not(`kur sınır dışı (1 ${c.B} = ${h.kur} ${c.A}) — ters kur olabilir`);
  const m = mahsupHesapla(h.pb, h.cariPB, h.tutar, h.kur); if (m.hata) not(m.hata); else if (m.mahsupK !== kurus(h.cariTutar)) not(`mahsup ${h.cariTutar} ${h.cariPB} olmamalı: ${h.tutar} ${h.pb} ${h.cariPB === c.B ? '÷' : '×'} ${h.kur} = ${m.mahsup}`);
  return b; }

// K2 için: v190 hareketinin cari özet etkisi (alt birim). tahsilat → borç düşer (−mahsup − kesik); ödeme → borcumuz düşer (−mahsup);
// iptal → asıl hareketin tersi (asilTip). Kesik toplamı yalnız TL'de (istatistik).
export function hareketCariEtki(h, parca = (x) => encodeURIComponent(String(x))) { const e = {}; if (!h || h.sema !== 2 || h.cariId == null || !pbGecerli(h.cariPB)) return e;
  const ck = `c|${parca(h.cariId)}|`, k = ck + pbAlan(h.cariPB), m = kurus(h.cariTutar), ks = kurus(h.kesik);
  const ekle = (a, v) => { if (v) e[a] = (e[a] || 0) + v; };
  const tip = h.tip === 'iptal' ? h.asilTip : h.tip, yon = h.tip === 'iptal' ? -1 : 1;
  if (tip === 'tahsilat') { ekle(k, -yon * (m + ks)); if (h.cariPB === 'TL') ekle(ck + 'kesikToplam', yon * ks); }
  else if (tip === 'odeme') ekle(k, -yon * m);
  else if (tip === 'kaporaIade') ekle(k, yon * m);   /* v191: avans geri ödendi → alacak kapanır */
  else if (tip === 'mahsup' && pbGecerli(h.pb)) { ekle(ck + pbAlan(h.pb), yon * kurus(h.tutar)); ekle(k, -yon * m); }   /* v191: para birimi mahsubu — kaynak + tutar, hedef − karşılık */
  return e; }
