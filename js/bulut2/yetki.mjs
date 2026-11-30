// IQ Basics — BULUT 2 · YETKİ (saf mantık): firestore.v2.rules'un işlem yazma kurallarının JavaScript karşılığı.
// Güvenilir sunucu katmanı (functions/ → islemUygula) istemcinin işlemini UYGULAMADAN önce bununla denetler; kurallar ile bu dosya AYNI
// kararı vermeli (test/emulator/40g her ikisini de aynı ihlallerle sınar). Bir kural değişirse burası da değişmeli.
import { anahtarCoz, domenBul, rolYazar, yoneticiRol } from './cekirdek.mjs';

const TURLER = ['genel', 'tahsilat', 'tahsilatCek', 'satis', 'satisDuzelt', 'satisIptal', 'satisGeriAl', 'siparis', 'seriDonusum', 'kirikAktar', 'iade', 'iadeIptal', 'transfer', 'stok', 'uretim', 'cekTahsil', 'posTahsil', 'cekOdeme', 'cekCiro', 'cekKarsiliksiz', 'alim', 'kumasAlim',
  'hesapAc', 'virman', 'gunSonu', 'gider', 'gelir', 'ortakHarcama', 'fasonOdeme', 'fasonIade'];
export const YETKI_TURLERI = TURLER;
const lokIzin = (k, lok) => yoneticiRol(k.rol) || !Array.isArray(k.lokler) || k.lokler.includes(lok);

// k: { uid, rol, onay, lokler? } · bilgi: { hesapLok(id) → lokId, cariTip(id) → tip, kayitVar(L, id) → bool (işlemden ÖNCE) }
// Dönen: ihlal listesi (boş = izinli)
export function islemYetkisi(op, k, bilgi = {}) {
  const h = []; const etki = op.etki || {}, anah = op.anahtarlar || [], tur = op.tur || 'genel', yon = yoneticiRol(k.rol);
  if (!k || !k.onay || !['admin', 'ortak', 'magaza', 'depocu', 'fasontakip'].includes(k.rol)) return ['onaylı personel değil'];
  if (op.kul !== k.uid) h.push('işlem başkası adına');
  if (!TURLER.includes(tur)) h.push('bilinmeyen işlem türü ' + tur);
  if (anah.length !== Object.keys(etki).length || !anah.every(a => a in etki)) h.push('anahtar listesi etkiyle uyuşmuyor');
  if (!yon && anah.length > 12) h.push('yönetici dışı rolde en çok 12 anahtar');
  if (anah.length > 400) h.push('en çok 400 anahtar');
  if (['tahsilat', 'tahsilatCek'].includes(tur)) { if (!Number.isInteger(op.kesik || 0) || (op.kesik || 0) < 0) h.push('kesik geçersiz'); if (!anah.includes(op.cariAnahtar)) h.push('cari anahtarı yok');
    if (tur === 'tahsilat' && !anah.includes(op.kasaAnahtar)) h.push('kasa anahtarı yok'); if (tur === 'tahsilatCek' && (op.kasaAnahtar != null || !(op.kayitlar || []).length)) h.push('çek tahsilatı kasasız ve kayıtlı olmalı'); }
  const ieVar = (op.kayitlar || []).slice(0, 4).some(x => (x.L || String(x).split('/')[0]) === 'isemirleri');
  for (const [key, d] of Object.entries(etki)) { const a = anahtarCoz(key); if (!a || !Number.isInteger(d)) { h.push('geçersiz anahtar/fark ' + key); continue; }
    const p = key.split('|'); const uLok = p[0] === 'u' && p.length === 4 ? decodeURIComponent(p[3]).split('~')[0] : null;
    const rezArt = p[0] === 'u' && p.length === 4 && /~R(~K:.*)?$/.test(decodeURIComponent(p[3])) && d > 0;   /* rezervasyon = yönetici onayı */
    const uIzin = p[0] === 'u' && p.length === 4 && p[3] !== '-' && uLok !== '' && lokIzin(k, uLok) && !rezArt;
    // anahtar yetkisi (kurallar: anahtarYetki)
    let ay = yon || (p[0] === 'c' && k.rol === 'magaza') || (p[0] === 'h' && k.rol === 'magaza' && lokIzin(k, bilgi.hesapLok ? bilgi.hesapLok(a.id) : undefined))
      || (p[0] === 'u' && ['magaza', 'depocu'].includes(k.rol) && uIzin) || (p[0] === 'm' && k.rol === 'depocu');
    if (!ay && k.rol === 'fasontakip' && tur === 'uretim') ay = p[0] === 'm' || (p[0] === 'u' && uIzin && d > 0)
      || (p[0] === 'c' && p[2] === 'bakiye' && bilgi.cariTip && bilgi.cariTip(a.id) === 'fason' && ieVar);
    if (!ay && k.rol === 'fasontakip' && tur === 'fasonIade' && ieVar) ay = (p[0] === 'u' && uIzin && d < 0)
      || (p[0] === 'c' && p[2] === 'bakiye' && bilgi.cariTip && bilgi.cariTip(a.id) === 'fason');
    if (!ay) { h.push('anahtar yetkisi yok: ' + key); continue; }
    if (yon) continue;
    // para kuralı (kurallar: paraKurali)
    let pk = false;
    if (p[0] === 'h') pk = ['tahsilat', 'satis'].includes(tur) && d > 0 && (tur !== 'tahsilat' || (op.kasaAnahtar === key && etki[op.cariAnahtar] === -(d + (op.kesik || 0))));
    else if (p[0] === 'c' && ['bakiye', 'bakiyeUSD', 'bakiyeEUR'].includes(p[2])) pk = (p[2] === 'bakiye' && k.rol === 'fasontakip' && ['uretim', 'fasonIade'].includes(tur)) || d > 0 || (tur === 'tahsilat' && op.cariAnahtar === key && op.kasaAnahtar != null && etki[op.kasaAnahtar] === -d - (op.kesik || 0))   /* v190: her para biriminde aynı kural */
      || (tur === 'tahsilatCek' && op.cariAnahtar === key && op.kasaAnahtar == null);
    else if (p[0] === 'c' && p[2] === 'kesikToplam') pk = (['tahsilat', 'tahsilatCek'].includes(tur) && d === (op.kesik || 0)) || (tur === 'satis' && d > 0);
    else pk = p[0] === 'u' || p[0] === 'm';
    if (!pk) h.push('para kuralı: ' + key + ' (' + tur + ', ' + d + ')'); }
  // fiziksel stok eksiye düşmez (kurallarla aynı): bilgi.ozet(k) → işlemden önceki değer
  const topluYukleme = yon && ((op.parcaSayisi || 1) > 1 || /ilk yükleme/.test(op.aciklama || ''));   /* eski veri olduğu gibi taşınır (yeni anahtar) */
  if (bilgi.ozet) for (const [key, d] of Object.entries(etki)) if (key[0] === 'u' && d < 0 && (+bilgi.ozet(key) || 0) + d < 0 && !(topluYukleme && bilgi.ozet(key) == null)) h.push('stok eksiye düşer: ' + key + ' (' + (+bilgi.ozet(key) || 0) / 1000 + ' → ' + ((+bilgi.ozet(key) || 0) + d) / 1000 + ')');
  for (const x of op.kayitlar || []) { const L = x.L; if (!L) continue;
    const ok = rolYazar(k.rol, domenBul(L)) || (k.rol === 'magaza' && ['hareketler', 'cekler'].includes(L) && bilgi.kayitVar && !bilgi.kayitVar(L, x.id))
      || (k.rol === 'fasontakip' && ['hammadde', 'urunler'].includes(L) && ['uretim', 'fasonIade'].includes(tur));
    if (!ok) h.push('kayıt yazma yetkisi yok: ' + L + '/' + x.id); }
  for (const x of op.skalerler || []) if (!(x.ad === 'rolAyar' ? yon : rolYazar(k.rol, 'ayar'))) h.push('ayar yazma yetkisi yok: ' + x.ad);
  return h;
}
