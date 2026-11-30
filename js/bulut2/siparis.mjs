// IQ Basics — BULUT 2 · BEKLEYEN SİPARİŞ DENETİMİ (K10, saf mantık; tarayıcı, Node ve Cloud Functions'ta aynı kod). denetim.mjs çağırır.
// Uygulamadaki sipariş akışının (index.html: _spYeni, spRezerveEt, spRezerveBirak, spTeslimKaydet, spOnOdemeKaydet, spIptal) karşılığı.
// İş kuralı: fiziksel stok eksiye düşmez (kurallar + islemUygula); sipariş stoktan düşmez, borç yazmaz. Rezervasyon stoğu lokasyonun rezerve
// kovasına ('<lok>~R') taşır; teslim siparişe bağlı SATIŞ kaydıyla olur (borç ve stok düşümü yalnız teslim edilen kadar, K9).
import { parca, kovaCoz, kovaYaz } from './cekirdek.mjs';
import { renkCoz, varyant, seriIcerik } from './satis.mjs';

const binde = (v) => Math.round((+v || 0) * 1000);
const sayi = (x) => typeof x === 'number' && isFinite(x);
const KUCUK = 0.0005;

export function spDurum(o) { if (o.iptal) return 'iptal'; const s = o.satirlar || []; if (!s.length || s.every(x => x.teslim >= x.istenen)) return 'tamamlandi';
  if (s.some(x => x.teslim > 0)) return 'kismen_teslim'; const kal = s.filter(x => x.teslim < x.istenen);
  if (kal.every(x => (+x.rezerve || 0) >= x.istenen - x.teslim)) return 'hazir'; if (kal.some(x => (+x.rezerve || 0) > 0)) return 'kismen_hazir'; return 'bekliyor'; }
// beden bazlı dağıtım (uygulamadaki bedenDagit ile aynı): beden beden min(istenen, mevcut); biri yetmese ötekiler kaybolmaz
export function bedenDagit(istek, mevcut) { const teslim = {}, bekleyen = {};
  for (const b of Object.keys(istek || {})) { const q = Math.max(0, Math.floor(+istek[b] || 0)), v = Math.max(0, Math.floor(+(mevcut || {})[b] || 0)), t = Math.min(q, v);
    if (t) teslim[b] = t; if (q - t) bekleyen[b] = q - t; } return { teslim, bekleyen }; }
const satirAnah = (uid, renk, beden) => uid + '\u0000' + (renk == null ? '' : renk) + '\u0000' + (beden || '');
const DEGISMEZ = ['uid', 'renk', 'rid', 'beden', 'fiyat', 'istenen'];
export const SP_TURLERI = ['on', 'ozel'];   // on = normal ön sipariş (ödeme alınmaz) · ozel = özel üretim (kapora alınabilir) · (yok) = v183 eski bekleyen sipariş
const YONETICI = ['admin', 'ortak'];   // rezervasyon onayı ve onayı geri alma yalnız yönetici + ortak (firestore.v2.rules yonetici() ile aynı)

export function siparisDenetle(op, kayitlar, bul = {}, once = null) {
  const sonuc = { kontrol: [], bulgu: [], atlanan: [] };
  const coz = (x) => { try { return x.j ? JSON.parse(x.j) : null; } catch (e) { return undefined; } };
  const etki = op.etki || {};
  const sps = (kayitlar || []).filter(x => x.L === 'musSiparis');
  const rezAnah = Object.keys(etki).filter(k => k[0] === 'u' && etki[k] && k.split('|')[3] && kovaCoz(decodeURIComponent(k.split('|')[3])).rezerve);
  if (!sps.length && !rezAnah.length) return sonuc;
  const B = (kontrol, anahtar, beklenen, gercek, not) => sonuc.bulgu.push({ kontrol, anahtar, beklenen, gercek, ...(not ? { not } : {}) });
  const opKayit = (L, id) => { const x = (kayitlar || []).find(y => y.L === L && String(y.id) === String(id)); return x ? coz(x) : undefined; };
  const urunBul = (id) => (once && once.urunler && once.urunler[String(id)]) || opKayit('urunler', id) || (bul.urun ? bul.urun(id) : null);
  const ad = 'K10 sipariş'; sonuc.kontrol.push(ad);
  const satislar = (kayitlar || []).filter(x => x.L === 'satislar').map(coz).filter(Boolean);
  const hareketler = (kayitlar || []).filter(x => x.L === 'hareketler').map(coz).filter(Boolean);
  const bekRez = {}, bekFiz = {}; const ekle = (m, k, v) => { if (v) m[k] = (m[k] || 0) + v; };
  for (const x of sps) { const s = coz(x), yer = 'musSiparis/' + x.id; if (s === undefined) { B(ad, yer, 'okunur kayıt', 'bozuk'); continue; }
    const o = once ? ((once.musSiparis || {})[String(x.id)] || null) : undefined;
    if (s === null) { if (o) B(ad + ' silinemez', yer, o.iptal ? 'iptal kaydı kalır' : 'iptal', 'silme', 'sipariş kaydı fiziksel silinmez (iptal edilir, çizili kalır)'); continue; }
    // ---- yapı ----
    const st = Array.isArray(s.satirlar) ? s.satirlar : []; if (!st.length) B(ad + ' satırları', yer, 'en az 1 satır', 0);
    if (s.mid == null) B(ad + ' satırları', yer, 'müşteri', 'yok');
    st.forEach((r, i) => { const sira = (i + 1) + '. satır'; const u = urunBul(r && r.uid);
      if (!r || !u) return B(ad + ' satırları', yer, 'geçerli ürün', sira + ': ürün bulunamadı');
      if (!sayi(r.istenen) || r.istenen <= 0) B(ad + ' satırları', yer, 'istenen > 0', sira + ': ' + r.istenen);
      if (!sayi(r.teslim) || r.teslim < 0 || r.teslim > r.istenen + KUCUK) B(ad + ' satırları', yer, '0 ≤ teslim ≤ istenen', sira + ': ' + r.teslim);
      if (!sayi(+r.rezerve || 0) || (+r.rezerve || 0) < 0 || (+r.rezerve || 0) > r.istenen - r.teslim + KUCUK) B(ad + ' satırları', yer, '0 ≤ rezerve ≤ kalan', sira + ': ' + r.rezerve);
      if (!sayi(r.fiyat) || r.fiyat < 0) B(ad + ' satırları', yer, 'fiyat ≥ 0', sira + ': ' + r.fiyat);
      const renkli = (u.renkler || []).some(z => z && typeof z === 'object');
      if (renkli) { const c = renkCoz(u, { ad: r.renk, rid: r.rid }); if (!r.renk || c.hata) B(ad + ' satırları', yer, 'geçerli renk', sira + ': ' + (c.hata || 'renk yok')); }
      const ic = seriIcerik(u);
      if (r.beden && Object.keys(ic).length && !ic[r.beden]) B(ad + ' satırları', yer, 'üründe olan beden', sira + ': ' + r.beden);
      if (u.birim === 'seri' && (+u.seri || 1) > 1 && !r.beden && !Number.isInteger(r.istenen)) B(ad + ' satırları', yer, 'tam seri', sira + ': ' + r.istenen); });
    if (s.durum !== spDurum(s)) B(ad + ' durumu', yer, spDurum(s), s.durum, 'durum satırlardan hesaplanır');
    if (o === undefined) { sonuc.atlanan.push('K10: siparişin önceki hali bilinmiyor — geçiş denetimi yalnız güvenilir sunucuda'); continue; }
    // ---- geçiş ----
    if (o) { if (String(o.mid) !== String(s.mid) || String(o.lokId) !== String(s.lokId)) B(ad + ' değişmez', yer, 'aynı müşteri ve lokasyon', 'değişti');
      if ((o.satirlar || []).length !== st.length || st.some((r, i) => DEGISMEZ.some(a => JSON.stringify(r[a] ?? null) !== JSON.stringify((o.satirlar[i] || {})[a] ?? null)))) B(ad + ' değişmez', yer, 'satırlar (ürün, renk, beden, fiyat, istenen) aynı', 'değişti', 'istenen değişikliği yeni sipariştir');
      if (o.iptal && JSON.stringify(o) !== JSON.stringify(s)) B(ad + ' iptal', yer, 'iptal edilmiş sipariş değişmez', 'değişti');
      if (o.iptal && !s.iptal) B(ad + ' iptal', yer, 'iptal geri alınmaz', 'aktif');
      if (s.iptal && !o.iptal && st.some(r => +r.rezerve)) B(ad + ' iptal', yer, 'iptalde rezerve 0', 'rezerve kaldı');
      st.forEach((r, i) => { if (r.teslim + KUCUK < ((o.satirlar[i] || {}).teslim || 0)) B(ad + ' teslim', yer, 'teslim geri gitmez', (i + 1) + '. satır'); });
      if ((+s.onOdeme || 0) + 0.005 < (+o.onOdeme || 0)) B(ad + ' ön ödeme', yer, 'ön ödeme azalmaz', s.onOdeme); }
    else { if (st.some(r => r.teslim || +r.rezerve)) B(ad + ' oluşturma', yer, 'yeni siparişte teslim ve rezerve 0 (ayrı işlemle yapılır)', 'dolu');
      if (!SP_TURLERI.includes(s.tur)) B(ad + ' oluşturma', yer, 'sipariş türü: normal ön sipariş (on) ya da özel üretim (ozel)', s.tur || 'yok'); }
    // ---- yönetici onayı (rezervasyon) ve onay geçmişi: geçmiş yalnız eklenir; her rezerve artışı bir 'onay', teslimsiz azalış 'geriAl' / 'iptal' kaydıyla ----
    const ol = (o && o.onaylar) || [], sl = s.onaylar || [];
    if (ol.length > sl.length || JSON.stringify(sl.slice(0, ol.length)) !== JSON.stringify(ol)) B(ad + ' onay geçmişi', yer, 'geçmiş yalnız eklenir', 'değiştirildi / silindi');
    const yeniLog = sl.slice(ol.length), logTop = (tur, i) => yeniLog.filter(e => e && e.tur === tur && e.satir === i).reduce((a, e) => a + (+e.adet || 0), 0);
    st.forEach((r, i) => { const p = (o && o.satirlar[i]) || {}, R = +((+r.rezerve || 0) - (+p.rezerve || 0)).toFixed(3), T = +((r.teslim || 0) - (p.teslim || 0)).toFixed(3);
      if (R > 0) { if (T) B(ad + ' onay', yer, 'rezervasyon ile teslim ayrı işlem', (i + 1) + '. satır');
        if (bul.rol && !YONETICI.includes(bul.rol)) B(ad + ' onay yetkisi', yer, 'rezervasyonu yalnız yönetici / ortak onaylar', bul.rol);
        if (Math.abs(logTop('onay', i) - R) > KUCUK) B(ad + ' onay geçmişi', yer, `${i + 1}. satır onay ${R}`, logTop('onay', i)); }
      if (R < 0 && !T) { const tur = s.iptal && !(o && o.iptal) ? 'iptal' : 'geriAl'; if (tur === 'geriAl' && bul.rol && !YONETICI.includes(bul.rol)) B(ad + ' onay yetkisi', yer, 'onayı yalnız yönetici / ortak geri alır', bul.rol);
        if (Math.abs(logTop(tur, i) + R) > KUCUK) B(ad + ' onay geçmişi', yer, `${i + 1}. satır ${tur} ${-R}`, logTop(tur, i)); }
      if (p.isEmriId != null && r.isEmriId !== p.isEmriId) B(ad + ' iş emri', yer, 'satırın iş emri bağlantısı değişmez (aynı talep iki iş emrine girmez)', (i + 1) + '. satır'); });
    if (o && o.tur !== s.tur) B(ad + ' değişmez', yer, 'sipariş türü değişmez', s.tur);
    // teslim edilen = aynı işlemde bu siparişe bağlı YENİ satış kayıtlarının satırları
    const verilen = {}; for (const sa of satislar) { if (String(sa.siparisId) !== String(s.id) || sa.iptal) continue;
      for (const k of sa.kalemler || []) { if (k.kirik) for (const rr of k.renkler || []) for (const [b, q] of Object.entries(rr.beden || {})) ekle(verilen, satirAnah(k.uid, rr.ad, b), +q || 0);
        else if (k.renkler && k.renkler.length) for (const rr of k.renkler) ekle(verilen, satirAnah(k.uid, rr.ad, null), +rr.mik || 0); else ekle(verilen, satirAnah(k.uid, null, null), +k.mik || 0); } }
    const dTes = {}; st.forEach((r, i) => ekle(dTes, satirAnah(r.uid, r.renk, r.beden), (r.teslim || 0) - ((o && o.satirlar[i] || {}).teslim || 0)));
    for (const a of new Set([...Object.keys(verilen), ...Object.keys(dTes)])) if (Math.abs((verilen[a] || 0) - (dTes[a] || 0)) > KUCUK)
      B(ad + ' teslim = satış', yer + ' ' + a.split('\u0000').filter(Boolean).join(' · '), `teslim artışı ${+(dTes[a] || 0).toFixed(3)}`, `bağlı satışta ${+(verilen[a] || 0).toFixed(3)}`, 'teslim yalnız siparişe bağlı satış kaydıyla olur');
    // ödeme: NORMAL ön siparişte ödeme yok (0 kalır) · ÖZEL üretimde kapora = bağlı tahsilat − bağlı kapora iadesi; mahsup kaporayı aşmaz · eski (v183) ön ödeme = bağlı tahsilat
    const bagli = (tip, yon) => hareketler.filter(h => String(h.siparisId) === String(s.id) && h.tip === tip && h.yon === yon && String(h.cariId) === String(s.mid)).reduce((a, h) => a + (h.sema === 2 ? +h.cariTutar || 0 : +h.tutar || 0), 0);   /* v191: kapora siparişin para biriminde (sema 2: mahsup tutarı) */
    const th = bagli('tahsilat', 'in'), ti = bagli('kaporaIade', 'out');
    if (s.tur === 'on') { if ((+s.onOdeme || 0) !== (+(o && o.onOdeme) || 0) || +s.kapora || th || ti) B(ad + ' ödeme', yer, 'normal ön siparişte ödeme alınmaz', `ön ödeme ${s.onOdeme || 0}, kapora ${s.kapora || 0}, tahsilat ${th}`); }
    else if (s.tur === 'ozel') { const dK = (+s.kapora || 0) - (+(o && o.kapora) || 0); if (Math.abs(dK - (th - ti)) > 0.01) B(ad + ' kapora', yer, `kapora farkı ${+dK.toFixed(2)}`, `tahsilat ${th} − iade ${ti}`);
      if ((+s.kapora || 0) < -0.005) B(ad + ' kapora', yer, 'kapora ≥ 0', s.kapora);
      /* kapora = alınan − iade edilen (net avans); mahsup yalnız artar ve kaporayı aşamaz → mahsup edilmiş kapora iade edilemez */
      if ((+s.kaporaMahsup || 0) + 0.005 < (+(o && o.kaporaMahsup) || 0) || (+s.kaporaMahsup || 0) > (+s.kapora || 0) + 0.005) B(ad + ' kapora mahsubu', yer, 'mahsup artar ve kaporayı (net) aşmaz', `mahsup ${s.kaporaMahsup || 0}, kapora ${s.kapora || 0}`); }
    else { const dOn = (+s.onOdeme || 0) - (+(o && o.onOdeme) || 0); if (Math.abs(dOn - th) > 0.01) B(ad + ' ön ödeme', yer, `ön ödeme artışı ${+dOn.toFixed(2)}`, `tahsilat ${+th.toFixed(2)}`); }
    // stok kovaları: rezerve farkı = satırların rezerve farkı; rezerve fiziksel stoktan gelir (teslim ayrıca satışta düşer)
    st.forEach((r, i) => { const u = urunBul(r.uid); if (!u) return; const renkli = (u.renkler || []).some(z => z && typeof z === 'object');
      const v = renkli ? parca(varyant(renkCoz(u, { ad: r.renk, rid: r.rid }).ro, r.renk)) : '-';
      const R = (+r.rezerve || 0) - (+(o && o.satirlar[i] || {}).rezerve || 0), T = (r.teslim || 0) - ((o && o.satirlar[i] || {}).teslim || 0);
      const b = r.beden || null;   /* bedenli satır: o lokasyonun kırık parça kovası ↔ rezerve kırık kovası */
      ekle(bekRez, `u|${parca(u.id)}|${v}|${parca(kovaYaz(s.lokId, { rezerve: true, beden: b }))}`, binde(R)); ekle(bekFiz, `u|${parca(u.id)}|${v}|${parca(kovaYaz(s.lokId, { beden: b }))}`, -binde(R + T)); }); }
  if (once === undefined || once === null) { if (rezAnah.length && !sps.length) B(ad + ' rezerve', rezAnah[0], 'rezerve yalnız siparişle değişir', etki[rezAnah[0]]); return sonuc; }
  for (const k of new Set([...Object.keys(bekRez), ...rezAnah])) if (Math.abs((bekRez[k] || 0) - (etki[k] || 0)) > 1) B(ad + ' rezerve', k, bekRez[k] || 0, etki[k] || 0, 'rezerve stok yalnız sipariş satırlarının rezervesi kadar değişir');
  // fiziksel stok yalnız siparişsiz bir satış yoksa burada; satış varsa K9 ürün+renk grubunu (fiziksel + rezerve) denetler
  if (!satislar.length) for (const k of new Set([...Object.keys(bekFiz), ...Object.keys(etki).filter(k => k[0] === 'u' && !rezAnah.includes(k))])) if (Math.abs((bekFiz[k] || 0) - (etki[k] || 0)) > 1) B(ad + ' stok', k, bekFiz[k] || 0, etki[k] || 0);
  return sonuc;
}
