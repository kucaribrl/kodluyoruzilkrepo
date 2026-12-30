// IQ Basics — BULUT 2 · MÜŞTERİ PORTALI saf mantığı (v188). Firestore'a dokunmaz; güvenilir sunucu (functions/index.js portalSiparisAl,
// musteriYansit) ve testler kullanır. Uygulamadaki karşılıkları: siparisNormalize, musVeriBelge (index.html) — biçim AYNI tutulur (test 52 karşılaştırır).
import { spDurum } from './siparis.mjs';

export const GECMIS_LIMIT = 20, SIPARIS_LIMIT = 30;

// Müşterinin yazdığı portal siparişi GÜVENİLMEZ: alanlar tipine zorlanır, uzunluklar kırpılır; cari kimliği (mid) müşteriden ALINMAZ.
export function siparisNormalize(o) { o = (o && typeof o === 'object') ? o : {};
  const S = (v, n) => (v == null ? '' : (typeof v === 'string' ? v : String(v))).slice(0, n || 400), N = (v) => { const n = +v; return isFinite(n) ? n : 0; };
  const kal = Array.isArray(o.kalemler) ? o.kalemler.slice(0, 200).map(k => { k = (k && typeof k === 'object') ? k : {};
    const r = Array.isArray(k.renkler) ? k.renkler.slice(0, 60).map(x => { x = (x && typeof x === 'object') ? x : {}; return { ad: S(x.ad, 60), mik: Math.max(0, N(x.mik)) }; }) : undefined;
    return { uid: N(k.uid), urun: S(k.urun, 120), mik: Math.max(0, N(k.mik)), birim: S(k.birim, 20), fiyat: Math.max(0, N(k.fiyat)), kademeInd: N(k.kademeInd), renkler: r }; }) : [];
  return { tip: S(o.tip, 20), uid: S(o.uid, 128), mus: S(o.mus, 120), tel: S(o.tel, 40), adres: S(o.adres, 300), sehir: S(o.sehir, 60), not: S(o.not, 500), calisan: S(o.calisan, 80),
    tutar: Math.max(0, N(o.tutar)), tarih: N(o.tarih), olusturma: N(o.olusturma), istekUid: N(o.istekUid), istekUrun: S(o.istekUrun, 120), kalemler: kal,
    kupon: (o.kupon && typeof o.kupon === 'object' && o.kupon.kod) ? { kod: S(o.kupon.kod, 40) } : null, mid: 0 }; }

// Portal siparişinin (siparisler/{belge}) Bulut 2 kaydı kimliği: belge kimliğinden TÜRETİLİR → tetikleyici iki kez çalışsa da AYNI kayıt (çift yok).
// Sayıdır (uygulama onclick'leri sayı bekler), 2^52 ≤ kimlik < 2^53 → teknik kimliklerle (saat × 2^33, 2085'e kadar < 2^52) çakışmaz.
export function portalKayitKimligi(belgeId) { const s = String(belgeId); let a = 0x811c9dc5, b = 0x01000193 ^ 0x9e3779b9;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b ^ c, 2246822519) >>> 0; }
  return 2 ** 52 + (a % 2 ** 20) * 2 ** 32 + b; }

export function portalBekleyenKaydi(belgeId, o, cariId, zaman) { const n = siparisNormalize(o);
  return { id: portalKayitKimligi(belgeId), bulutId: String(belgeId), mus: n.mus, mid: +cariId || 0, uid: n.uid, tarih: n.tarih || n.olusturma || zaman || 0, kalemler: n.kalemler, tutar: n.tutar,
    not: n.not, tel: n.tel, adres: n.adres, sehir: n.sehir, kupon: n.kupon, calisan: n.calisan, sunucuAldi: zaman || 0 }; }

export function stokIstegiKaydi(belgeId, o, zaman) { const n = siparisNormalize(o);
  return { id: portalKayitKimligi(belgeId), uid: n.istekUid || 0, mus: n.mus || '', tel: n.tel || '', tarih: n.tarih || zaman || 0, bulutId: String(belgeId) }; }

// v247 — satışın müşteriye görünen aşaması + hazırlıkta eksik çıkan satırlar (uygulamadaki satisTakip ile AYNI; test 53 karşılaştırır). Fiyat / personel adı yok.
// Eksik yalnız sipariş "hazır" denince görünür (toplama sürerken girilen geçici adet müşteriye gitmez); teslim edilince kalkar.
export function satisTakip(s) { if (!s || s.iptal || s.tip === 'iade') return null;
  const eksik = []; if (s.depo === 'hazir' && s.teslimDurum !== 'teslim' && s.depoEksik) (s.kalemler || []).forEach((k, ki) => {
    const satir = (key, renk, mik) => { const b = s.depoEksik[key]; if (b == null) return; const e = (+mik || 0) - (+b || 0);
      if (e > 0.0001) eksik.push({ urun: k.urun || '', renk: renk || '', birim: k.birim || '', istenen: +mik || 0, eksik: +e.toFixed(2) }); };
    if (k.renkler && k.renkler.length) k.renkler.forEach((r, ri) => satir(ki + '_' + ri, r.ad, r.mik)); else satir(ki + '_x', '', k.mik); });
  eksik.sort((a, b) => (a.urun + a.renk < b.urun + b.renk ? -1 : 1));
  if (!s.sipDurum && !eksik.length) return null;
  const g = (s.sipGecmis || []).filter(x => x && x.k === s.sipDurum).pop();
  return { asama: s.sipDurum || '', zaman: (g && +g.t) || 0, eksik }; }

// v247 — müşteriye bildirim gerekiyor mu? gonderilen = bu satış için daha önce gönderilenler ({ asamalar: [...], eksik: hazırlık zamanı }).
// Her aşama ve her hazırlığın eksiği EN ÇOK BİR kez bildirilir; ileri aşama gittiyse geri aşama gönderilmez; 24 saatten eski değişiklik gönderilmez
// (eski satışa ödeme eklenince aylar önceki "teslim edildi" gitmesin). Dönüş: null | { baslik, govde, gonderilen: yeni durum }.
export const ASAMALAR = ['onaylandi', 'hazirlaniyor', 'kargoda', 'teslim'], BILDIRIM_TAZE = 24 * 3600000;
const ASAMA_BASLIK = { onaylandi: '✅ Siparişiniz onaylandı', hazirlaniyor: '📦 Siparişiniz hazırlandı', kargoda: '🚚 Siparişiniz kargoya verildi', teslim: '🎉 Siparişiniz teslim edildi' };
export function bildirimKarari(s, gonderilen, simdi) { const t = satisTakip(s); if (!t) return null; const g = gonderilen || {}, giden = g.asamalar || [];
  const ix = ASAMALAR.indexOf(t.asama), hz = +(s.depoHazir && s.depoHazir.t) || 0;
  const asama = ix >= 0 && simdi - t.zaman < BILDIRIM_TAZE && !giden.some(a => ASAMALAR.indexOf(a) >= ix);
  const eksik = t.eksik.length > 0 && hz > 0 && simdi - hz < BILDIRIM_TAZE && g.eksik !== hz;
  if (!asama && !eksik) return null;
  const gun = new Date(+s.tarih || simdi).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' }) + ' tarihli sipariş';
  const liste = t.eksik.slice(0, 4).map(e => e.urun + (e.renk ? ' ' + e.renk : '') + ': ' + e.eksik + ' ' + (e.birim || 'adet') + ' eksik').join('\n') + (t.eksik.length > 4 ? '\n+' + (t.eksik.length - 4) + ' ürün daha' : '');
  return { baslik: asama ? ASAMA_BASLIK[t.asama] + (eksik ? ' — eksik ürün var' : '') : '⚠️ Siparişinizde eksik ürün var', govde: gun + (eksik ? '\n' + liste : ''),
    gonderilen: { asamalar: asama ? [...giden, t.asama] : giden, eksik: eksik ? hz : (g.eksik || 0) } }; }

// v269 — YÖNETİCİYE bildirim metni: müşteri sipariş verince / kayıt olunca. tur: 'siparis' | 'kayit'. Dönüş: null | { roller, baslik, govde }. Tutar / telefon yazmaz (kilit ekranında görünür).
// Yöneticinin kendi açtığı hesap (acan) ve program hesabı bildirilmez; kaydı yalnız yönetici onaylar → ortağa gitmez.
export function yonetimBildirimi(tur, k) { if (!k) return null; const kisa = (x, n) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, n);
  if (tur === 'kayit') { if (k.onay !== false || !['musteri', 'fason'].includes(k.rol) || k.acan || k.istenenRol === 'ajan') return null;
    const r = { fason: 'fason', calisan: 'çalışan', magaza: 'mağaza', depocu: 'depocu', ortak: 'ortak', fasontakip: 'fason takipçi' }[k.istenenRol];
    return { roller: ['admin'], baslik: '👤 ' + (kisa(k.ad, 60) || 'Yeni müşteri') + ' kayıt oldu', govde: (r ? 'İstenen: ' + r + ' · ' : '') + 'Onayınızı bekliyor' }; }
  if (tur !== 'siparis' || (k.durum && k.durum !== 'yeni')) return null; const mus = kisa(k.mus, 60) || 'Müşteri', roller = ['admin', 'ortak'];
  if (k.tip === 'istek') return { roller, baslik: '🔔 ' + mus + ' · ürün isteği', govde: kisa(k.istekUrun, 80) || 'Stok gelince haber istiyor' };
  const L = Array.isArray(k.kalemler) ? k.kalemler.filter(Boolean) : [];
  return { roller, baslik: '🔔 ' + mus + ' sipariş verdi', govde: L.slice(0, 3).map(x => kisa(x.urun, 40) + ' ×' + (+x.mik || 0)).join(', ') + (L.length > 3 ? ' +' + (L.length - 3) + ' ürün' : '') + (L.length ? '\n' : '') + 'Onay bekliyor' }; }

// v279 — DEPOCUYA bildirim: L = 'satislar' (yeni toplama emri) | 'transferler' (öbür depodan istenen mal: istendi → gönderen depo, yolda → alan depo).
// Dönüş: null | { lok: işin yapılacağı stok yeri, anahtar: bir kez gönderme izi, ac: dokununca açılacak yer, baslik, govde }. Tutar yazmaz; 24 saatten eski iş gitmez.
export function depoBildirimi(L, k, lokasyonlar, simdi) { if (!k || k.iptal || k.tip === 'iade') return null; const lk = id => (lokasyonlar || []).find(x => x && x.id === id) || null, ad = id => (lk(id) || {}).ad || 'Depo';
  const stokYeri = id => { const l = lk(id), d = l && l.tip !== 'depo' && l.depoId ? lk(l.depoId) : null; return d && !d.pasif && d.tip === 'depo' ? d.id : id; }, taze = t => +t > 0 && simdi - t < BILDIRIM_TAZE;   /* uygulamadaki stokLok ile aynı */
  if (L === 'satislar') { const t = +k.depoTekrar || +k.tarih; if (k.depo !== 'bekliyor' || !taze(t)) return null; const yer = stokYeri(k.lokId || 'L-ana'), n = (k.kalemler || []).length;
    return { lok: yer, anahtar: 'depo-' + k.id + (k.depoTekrar ? '-' + k.depoTekrar : ''), ac: 'depo:' + k.id, baslik: '📦 ' + (k.mus || 'Müşteri') + ' · yeni toplama emri', govde: ad(yer) + ' · ' + n + ' kalem' + (k.depoIs === 'ayir' ? ' · yalnız ayrılacak' : '') }; }
  if (L !== 'transferler' || !k.sevk) return null; const d = k.sevk.d, yolla = d === 'istendi'; if (!yolla && d !== 'yolda') return null; if (!taze(yolla ? k.tarih : k.sevk.yoldaT)) return null;
  const mal = (k.kalemler || []).filter(x => !x.yok).map(x => x.urun + (x.renk ? ' ' + x.renk : '') + ' ×' + (x.bul != null ? x.bul : x.adet)).join(', ').slice(0, 160);
  return { lok: yolla ? k.fromLok : k.toLok, anahtar: 'sevk-' + k.id + '-' + d, ac: 'sevk:' + k.id, baslik: yolla ? '📤 ' + ad(k.toLok) + ' için mal yollanacak' : '📥 ' + ad(k.fromLok) + ' deposundan mal geliyor', govde: ad(yolla ? k.fromLok : k.toLok) + ' · ' + mal }; }
// Kime: o depodaki depocular + deposu bilinmeyenler; hiçbiri yoksa bütün depocular (iş sahipsiz kalmasın). kisiler: [{ uid, lok }]
export function depoHedef(kisiler, yer) { const u = kisiler.filter(k => !k.lok || k.lok === yer); return (u.length ? u : kisiler).map(k => k.uid); }

// v284 — PATRON / ORTAĞA: stokta görünüp rafta çıkmayan mal (kayıt satışta rafYok[] / depo isteğinde kalemler[].raf; uygulamadaki _rafBildir ile aynı haber, aynı etiket).
// Dönüş: null | { anahtar: bir kez gönderme izi (yeni sayım = yeni haber), etiket, baslik, govde }. Tutar yazmaz; incelenmiş ve 24 saatten eski kayıt gitmez.
export function rafBildirimi(L, k, lokasyonlar, simdi) { if (!k || !['satislar', 'transferler'].includes(L)) return null;
  const R = (L === 'satislar' ? k.rafYok || [] : (k.kalemler || []).map(x => x && x.raf)).filter(r => r && !r.ok && +r.t > 0 && simdi - r.t < BILDIRIM_TAZE).sort((a, b) => b.t - a.t); if (!R.length) return null;
  const kisa = (x, n) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, n), mal = r => kisa(r.urun, 50) + (r.renk ? ' ' + kisa(r.renk, 30) : ''), yuv = n => Math.round(n * 1000) / 1000;
  const satir = r => { const sis = yuv((+r.ist || 0) + (+r.sil || 0)), bul = +r.bul || 0; return 'sistemde ' + sis + ', rafta ' + bul + ' · ' + yuv(sis - bul) + ' kayıp'; }, l = (lokasyonlar || []).find(x => x && x.id === R[0].lok), iz = (L === 'satislar' ? 's' : 't') + k.id;
  return { anahtar: 'raf-' + iz + '-' + R[0].t, etiket: 'raf-' + iz, baslik: '🚨 ' + (R.length > 1 ? R.length + ' üründe' : mal(R[0]) + ' ·') + ' stokta var, rafta yok',
    govde: ((l && l.ad) || 'Depo') + (R.length > 1 ? '\n' + R.slice(0, 4).map(r => mal(r) + ': ' + satir(r)).join('\n') : ' · ' + satir(R[0])) }; }

// v273 — müşterinin siparişi / ürün isteği reddedilince ya da siparişi iptal edilince MÜŞTERİYE bildirim metni (uygulamadaki _musRedBildir ile aynı haber).
// once / sonra: siparisler/{id} belgesinin değişiklikten önceki / sonraki hali. Yalnız yeni ret / iptal, 24 saatten taze olan; tutar yazmaz. Dönüş: null | { uid, baslik, govde }.
export function retBildirimi(once, sonra, simdi) { const o = sonra || {}, e = once || {}; if (!o.uid || !['red', 'iptal'].includes(o.durum) || !(+o.redTarih > 0)) return null;
  if ((e.durum === o.durum && +e.redTarih === +o.redTarih) || simdi - o.redTarih >= BILDIRIM_TAZE) return null; const kisa = (x, n) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const istek = o.tip === 'istek', L = Array.isArray(o.kalemler) ? o.kalemler.filter(Boolean) : [], neden = kisa(o.redNedeni, 200);
  const urun = istek ? kisa(o.istekUrun, 80) : L.slice(0, 3).map(x => kisa(x.urun, 40) + ' ×' + (+x.mik || 0)).join(', ') + (L.length > 3 ? ' +' + (L.length - 3) + ' ürün' : '');
  return { uid: String(o.uid), baslik: istek ? '❌ Ürün isteğiniz reddedildi' : o.durum === 'iptal' ? '🚫 Siparişiniz iptal edildi' : '❌ Siparişiniz reddedildi', govde: [neden && 'Sebep: ' + neden, urun].filter(Boolean).join('\n') }; }

// Müşterinin özel belgesi (musteri_veri/{uid}) — uygulamadaki musVeriBelge ile AYNI alanlar. bakiye TL (özet kuruş / 100).
export function musteriBelgesi({ cari, bakiyeKurus = 0, dovizKurus = {}, satislar = [], siparisler = [], zaman = 0 }) { const id = cari && cari.id;
  const gecmis = satislar.filter(s => s && String(s.mid) === String(id) && s.tip !== 'iade' && !s.iptal).sort((a, b) => (b.tarih || 0) - (a.tarih || 0)).slice(0, GECMIS_LIMIT)
    .map(s => { const tk = satisTakip(s); return { id: s.id, ...(s.sipDurum ? { sipDurum: s.sipDurum } : {}), tarih: s.tarih, tutar: s.tutar, pb: s.pb || 'TL', kalemler: (s.kalemler || []).map(k => ({ urun: k.urun, mik: k.mik, birim: k.birim })), ...(tk ? { takip: tk } : {}) }; });
  const acik = siparisler.filter(o => o && String(o.mid) === String(id) && !o.iptal && spDurum(o) !== 'tamamlandi').sort((a, b) => (b.tarih || 0) - (a.tarih || 0)).slice(0, SIPARIS_LIMIT)
    .map(o => ({ id: o.id, tarih: o.tarih, tur: o.tur || 'on', durum: spDurum(o), tahmini: o.tahmini || null, ...(o.tur === 'ozel' ? { kapora: +o.kapora || 0 } : {}),
      satirlar: (o.satirlar || []).map(x => ({ urun: x.urun, renk: x.renk || null, beden: x.beden || null, birim: x.birim || '', istenen: +x.istenen || 0, teslim: +x.teslim || 0, ayrildi: +x.rezerve || 0 })) }));
  return { ad: (cari && cari.ad) || '', bakiye: Math.round(+bakiyeKurus || 0) / 100, dovizBakiye: { USD: Math.round(+dovizKurus.USD || 0) / 100, EUR: Math.round(+dovizKurus.EUR || 0) / 100 },   /* v190: para birimleri ayrı */
    limit: +(cari && cari.limit) || 0, gecmis, siparisler: acik, guncelleme: zaman }; }
