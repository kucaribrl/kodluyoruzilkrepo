// IQ Basics — BULUT 2 MOTORU: yakala → kalıcı kuyruk → gönder (idempotent) → durum; gelen veriyi GERİ YAZMADAN uygula.
// Bağımlılıklar dışarıdan verilir (adaptör, kalıcı depo, uygulama kancaları) → aynı motor tarayıcıda gerçek Firestore ile,
// testte bellek sunucusuyla çalışır.
//
// Değişmezler:
//  1) Uygulama verisi ile "taban" (buluta gitmiş/kuyruktaki son durum) arasındaki fark TEK işlem olur; taban aynı anda ilerler.
//     → aynı değişiklik iki kez işleme dönüşmez.
//  2) Gelen veri uygulanırken taban da aynı değere çekilir → yansıma (geri yazma) farkı SIFIR; dinleyici ASLA yazım üretmez (S2b).
//  3) Sayaçlar fark (increment) olarak gider → çevrimdışı/çakışan cihazlar birbirinin etkisini SİLEMEZ (S2c, S2e).
//  4) İşlem kimliği kalıcıdır; yeniden gönderim kurallarca reddedilirse sunucuda varlığı denetlenir → "zaten uygulanmış".
import { goruntu, fark, tabanaIsle, bosTaban, islemlereBol, islemDogrula, islemKimligi, kararliJSON, ozetle, kayitTemizle, kayitBirlestir, ozetUygula, anahtarCoz } from './cekirdek.mjs';

export function motorOlustur(o) {
  const { adaptor, depo, cihaz, alanlar, kancalar = {} } = o;
  const dinlenecek = o.dinlenecek || alanlar;   // rolün OKUYABİLDİĞİ alanlar (yazabildikleriyle aynı olmayabilir: mağaza hareket yazar ama okuyamaz)
  const kul = typeof o.kul === 'function' ? o.kul : () => o.kul;
  const izinli = o.izinli || (() => true);
  const dbAl = o.dbAl, simdi = o.simdi || (() => Date.now());
  const onbellek = o.degisimDamgasi ? { damga: o.degisimDamgasi, harita: new Map() } : null;   // büyük veride yakalama hızı (bkz. cekirdek.goruntu)
  const ANAHTAR = { taban: 'iq_b2_taban', kuyruk: 'iq_b2_kuyruk', son: 'iq_b2_son', sonZ: 'iq_b2_sonZ' };
  const oku = (k, v) => { try { const s = depo.oku(ANAHTAR[k]); return s ? JSON.parse(s) : v; } catch (e) { return v; } };
  let taban = oku('taban', null), kuyruk = oku('kuyruk', []), son = oku('son', []), sonZ = oku('sonZ', null);   // sonZ: görülen en yeni sunucu zamanı (yalnız sonrası dinlenir)
  const durum = { kalicilikHatasi: null, sonHata: null, sonGonderim: null, sonAlim: null, cevrimici: null, beklemedeOzet: 0, dinleyiciHatalari: {}, kimliksiz: {} };
  const bekleyenOzet = {}; const dinleyenler = new Set(); let gonderiliyor = new Set(), uyguluyor = false, kapali = false, tekrarT = null;
  const kaydet = () => { try { depo.yaz(ANAHTAR.taban, JSON.stringify(taban)); depo.yaz(ANAHTAR.kuyruk, JSON.stringify(kuyruk)); depo.yaz(ANAHTAR.son, JSON.stringify(son.slice(-50))); depo.yaz(ANAHTAR.sonZ, JSON.stringify(sonZ)); durum.kalicilikHatasi = null; }
    catch (e) { durum.kalicilikHatasi = String(e && e.message || e); } };
  // Onay/durum güncellemeleri ertelenerek yazılır (çökme olursa en kötü ihtimalle işlem yeniden gönderilir → kurallar "zaten" der); yakalama HEMEN yazılır.
  let kaydetT = null; const kaydetErtele = () => { if (kaydetT) return; kaydetT = setTimeout(() => { kaydetT = null; kaydet(); }, 250); };
  const bildir = () => { const d = ozetDurum(); for (const f of dinleyenler) { try { f(d); } catch (e) { /* dinleyici hatası motoru durdurmaz */ } } };
  const opBul = (id) => kuyruk.find(x => x.id === id);

  function ozetDurum() {
    const say = (d) => kuyruk.filter(x => x.durum === d).length;
    return { bekleyen: say('bekliyor') + say('gonderiliyor'), reddedilen: say('reddedildi'), hatali: say('hata'), kuyruk: kuyruk.map(x => ({ id: x.id, durum: x.durum, aciklama: x.aciklama, tarih: x.tarih, hata: x.hata || null, deneme: x.deneme || 0, anahtar: x.anahtarlar.length, kayit: x.kayitlar.length })),
      son: son.slice(-20), ...durum, tabanHazir: !!taban };
  }

  // ---- 1) YAKALA: uygulama verisindeki değişikliği işleme çevir ----
  function yakala(aciklama = '', ek = {}) {
    if (kapali || uyguluyor || !taban) return [];
    const db = dbAl(); const g = goruntu(db, alanlar, onbellek); durum.kimliksiz = g.kimliksiz; const f = fark(taban, g, izinli); if (f.bos) return [];
    const ops = islemlereBol(f, { id: ek.id || islemKimligi(cihaz, simdi()), kul: kul(), cihaz, tarih: simdi(), aciklama, lokId: ek.lokId || null, tur: ek.tur, kesik: ek.kesik, cariAnahtar: ek.cariAnahtar, kasaAnahtar: ek.kasaAnahtar });
    for (const op of ops) { const h = islemDogrula(op); op.durum = h.length ? 'hata' : 'bekliyor'; op.hata = h.length ? h.join(' · ') : null; op.deneme = 0; kuyruk.push(op); }
    tabanaIsle(taban, f); kaydet();
    for (const op of ops) if (op.durum === 'bekliyor') gonder(op);
    bildir(); return ops.map(x => x.id);
  }

  // ---- 2) GÖNDER: idempotent; ağ yoksa SDK kuyruğunda bekler, hata türüne göre yeniden dener ----
  async function gonder(op) {
    if (kapali || gonderiliyor.has(op.id)) return; gonderiliyor.add(op.id); op.durum = 'gonderiliyor'; op.deneme = (op.deneme || 0) + 1; kaydetErtele(); bildir();
    let r; try { r = await adaptor.uygula(op); } catch (e) { r = { sonuc: 'gecici', kod: e && e.code, mesaj: String(e && e.message || e) }; }
    gonderiliyor.delete(op.id); if (kapali) return;
    if (r.sonuc === 'tamam' || r.sonuc === 'zaten') { kuyruk = kuyruk.filter(x => x.id !== op.id); son.push({ id: op.id, aciklama: op.aciklama, sonuc: r.sonuc, zaman: simdi(), anahtar: op.anahtarlar.length, kayit: op.kayitlar.length }); durum.sonGonderim = simdi(); }
    else if (r.sonuc === 'red') { op.durum = 'reddedildi'; op.hata = `${r.kod || ''} ${r.mesaj || ''}`.trim(); durum.sonHata = op.hata; }
    else { op.durum = 'bekliyor'; op.hata = `geçici: ${r.kod || ''} ${r.mesaj || ''}`.trim(); durum.sonHata = op.hata; tekrarPlanla(); }
    kaydetErtele(); bildir();
    // Reddedildi ya da AYNI kimlik başka cihazca uygulandı → yerel iyimser etki geçersiz olabilir: etkilenen belgelerin sunucudaki hali uygulanır.
    // Okunamayan özet (rolün göremediği) yalnız RED'de tersine çevrilir ('zaten' kendi tekrar gönderimimiz olabilir).
    if ((r.sonuc === 'red' || r.sonuc === 'zaten') && adaptor.yenidenOku) { try { const p = await adaptor.yenidenOku(op);
      if (r.sonuc === 'red') { const gelenK = new Set(p.ozet.map(x => x.k)); for (const [k, d] of Object.entries(op.etki)) if (!gelenK.has(k)) p.ozet.push({ k, v: (taban.ozet[k] || 0) - d }); }
      gelen(p, { zorla: true }); } catch (e) { /* bir sonraki dinleyici olayı düzeltir */ } }
    return r;
  }
  function tekrarPlanla() { if (tekrarT || kapali) return; const bekle = Math.min(60000, 2000 * Math.pow(2, Math.min(5, Math.max(0, ...kuyruk.map(x => x.deneme || 0)) - 1)));
    tekrarT = setTimeout(() => { tekrarT = null; for (const op of kuyruk) if (op.durum === 'bekliyor') gonder(op); }, bekle); }
  // Kullanıcı "yeniden dene" der: reddedilenler dahil hepsi tekrar gönderilir (kurallar çift uygulamayı zaten engeller)
  function yenidenDene(id) { for (const op of kuyruk) if ((!id || op.id === id) && op.durum !== 'hata') { op.durum = 'bekliyor'; gonder(op); } }
  // Kalıcı olarak gönderilemeyen işlemi listeden kaldır (yalnız 'hata'/'reddedildi'): etkisi buluta GİTMEDİ — yerel veri ile bulut ayrışır, doğrulama ekranı gösterir
  function vazgec(id) { const op = opBul(id); if (!op || !['hata', 'reddedildi'].includes(op.durum)) return false; kuyruk = kuyruk.filter(x => x.id !== id); son.push({ id, aciklama: op.aciklama, sonuc: 'vazgecildi', zaman: simdi() }); kaydet(); bildir(); return true; }

  // ---- 3) GELEN: başka cihazdan / sunucudan gelen değişiklik — geri yazım YOK ----
  // paket: { ozet: [{k, v}], kayit: [{L, id, j|null}], skaler: [{ad, j}] }
  function gelen(paket, { zorla = false } = {}) {
    if (kapali || !taban) return { uygulanan: 0 };
    // Not: uygulama her değişiklikte save() → yakala() çağırır (eşzamanlı); bu yüzden burada yakalanmamış yerel değişiklik kalmaz.
    // İstenirse kancalar.kirli() true dönünce önce yakalanır (büyük veride her gelen pakette tam tarama yapmamak için koşullu).
    if (kancalar.kirli && kancalar.kirli()) yakala('otomatik: gelen veriden önce');
    const db = dbAl(); let n = 0; const degisen = new Set();
    for (const t of ['ozet', 'kayit', 'skaler']) for (const x of paket[t] || []) if (x.z && (!sonZ || x.z > sonZ)) sonZ = x.z;
    uyguluyor = true;
    try {
      // Pakete özgü dizin (liste → kimlik → konum): büyük katılımda kayıt başına liste taraması yapılmaz
      const dizin = {}; const konum = (L) => { if (!dizin[L]) { const m = new Map(); (db[L] || []).forEach((r, i) => { if (r && r.id != null) m.set(String(r.id), i); }); dizin[L] = m; } return dizin[L]; };
      const silinen = new Set();
      // Yerel gecikme telafisi YOKSA (sunucu kipi): bekleyen işlemlerimizin kayıtları gelen eski sürümle EZİLMEZ, özetlere bekleyen farklar eklenir
      const telafi = adaptor.yerelTelafi === false && !zorla; const bekl = telafi ? kuyruk.filter(o => o.durum === 'bekliyor' || o.durum === 'gonderiliyor') : [];
      const bekKayit = new Set(bekl.flatMap(o => o.kayitlar.map(x => x.L + '\u0000' + x.id))); const bekFark = {}; for (const o of bekl) for (const [k, d] of Object.entries(o.etki)) bekFark[k] = (bekFark[k] || 0) + d;
      for (const x of paket.kayit || []) { if (bekKayit.has(x.L + '\u0000' + x.id)) continue; const liste = db[x.L] = Array.isArray(db[x.L]) ? db[x.L] : []; const kd = konum(x.L), i = kd.has(String(x.id)) ? kd.get(String(x.id)) : -1;
        taban.kayit[x.L] = taban.kayit[x.L] || {};
        if (x.j == null) { if (i >= 0) { liste[i] = null; kd.delete(String(x.id)); silinen.add(x.L); n++; degisen.add(x.L); } delete taban.kayit[x.L][x.id]; continue; }
        const gelenR = JSON.parse(x.j); const yeni = kayitBirlestir(x.L, i >= 0 ? liste[i] : null, gelenR);
        if (i >= 0) liste[i] = yeni; else { kd.set(String(x.id), liste.length); liste.push(yeni); } n++; degisen.add(x.L);
        const jj = kararliJSON(kayitTemizle(x.L, yeni)), hh = ozetle(jj); taban.kayit[x.L][x.id] = hh;
        if (onbellek) { const d = onbellek.damga(x.L, yeni); if (d != null) onbellek.harita.set(x.L + '\u0000' + x.id, { d, v: { h: hh, j: jj } }); else onbellek.harita.delete(x.L + '\u0000' + x.id); } }
      for (const L of silinen) db[L] = db[L].filter(r => r !== null);   // mezar taşları paketin sonunda topluca çıkarılır (konumlar bozulmasın)
      // Ayar alanı: varsayılan son yazan kazanır; kancalar.skalerBirlestir(ad, yerel, gelen) ile alana özel birleşim (ör. sayaçlarda BÜYÜK olan).
      // Taban GELEN değere çekilir → birleşim gelenden farklıysa (yerel daha ileri) sonraki yakalama düzeltilmiş değeri buluta gönderir.
      for (const x of paket.skaler || []) { const v = JSON.parse(x.j); db[x.ad] = kancalar.skalerBirlestir ? kancalar.skalerBirlestir(x.ad, db[x.ad], v) : v; taban.skaler[x.ad] = ozetle(kararliJSON(v)); n++; degisen.add(x.ad); }
      for (const x of paket.ozet || []) bekleyenOzet[x.k] = x.v + (telafi ? (bekFark[x.k] || 0) : 0);
      const kdizin = {}; for (const L of ['cariler', 'hesaplar', 'urunler', 'hammadde']) if (Array.isArray(db[L])) { const m = new Map(); db[L].forEach(r => { if (r && r.id != null) m.set(String(r.id), r); }); kdizin[L] = m; }
      for (const k of Object.keys(bekleyenOzet)) { const v = bekleyenOzet[k];
        if (ozetUygula(db, k, v, kdizin)) { if (onbellek) { const a = anahtarCoz(k); if (a) onbellek.harita.delete('o\u0000' + a.L + '\u0000' + a.id); } /* gelen değer kaydı değiştirdi, damgası DEĞİŞMEDİ → özet önbelleği geçersiz */ if (v) taban.ozet[k] = v; else delete taban.ozet[k]; delete bekleyenOzet[k]; n++; degisen.add('ozet'); } }
      durum.beklemedeOzet = Object.keys(bekleyenOzet).length;
      if (n && kancalar.uygulandi) kancalar.uygulandi([...degisen]);
    } finally { uyguluyor = false; }
    durum.sonAlim = simdi(); kaydet(); if (n) bildir();
    return { uygulanan: n };
  }

  // ---- 4) BAŞLAT / KATIL ----
  // mod: 'devam' (taban kayıtlı) · 'yukle' (bulut boş, yerel veri gönderilir) · 'katil' (yerel liste verisi silinir, buluttan alınır)
  async function baslat({ mod = 'otomatik' } = {}) {
    if (!taban) {
      if (mod === 'otomatik') { let bos = false; try { bos = await adaptor.bosMu(); } catch (e) { bos = false; /* okunamıyorsa (yetki/ağ) bulut DOLU sayılır → yerel veri yüklenmez */ } mod = bos ? 'yukle' : 'katil'; }
      if (mod === 'katil') { const db = dbAl(); if (kancalar.katilmadanOnce) kancalar.katilmadanOnce();
        for (const ad of alanlar.listeler) if (Array.isArray(db[ad])) db[ad] = [];
        taban = goruntu(db, alanlar); taban = { ozet: taban.ozet, kayit: Object.fromEntries(Object.entries(taban.kayit).map(([L, m]) => [L, Object.fromEntries(Object.entries(m).map(([id, v]) => [id, v.h]))])), skaler: Object.fromEntries(Object.entries(taban.skaler).map(([a, v]) => [a, v.h])) };
        kaydet(); if (kancalar.uygulandi) kancalar.uygulandi([...alanlar.listeler]);
        // Büyük veri: önce sayfa sayfa oku (adaptör destekliyorsa), sonra yalnız sonrasını dinle
        if (adaptor.tumunuOku) { try { const z = await adaptor.tumunuOku(dinlenecek, (p) => gelen(p)); if (z && (!sonZ || z > sonZ)) sonZ = z; kaydet(); }
          catch (e) { durum.dinleyiciHatalari.ilkOkuma = String(e && (e.code || e.message) || e); /* yetki/ağ: dinleyiciler yine kurulur, hata durum ekranında */ } } }
      else { taban = bosTaban(); kaydet(); }
    }
    // Önceki oturumdan kalan işlemler: SDK'nın kendi kalıcı kuyruğu bitsin, sonra sunucuda OLMAYANLAR yeniden gönderilir
    const kalan = kuyruk.filter(x => x.durum === 'bekliyor' || x.durum === 'gonderiliyor');
    const dinleSon = adaptor.dinle(dinlenecek, (p) => gelen(p), (ad, e) => { durum.dinleyiciHatalari[ad] = String(e && (e.code || e.message) || e); bildir(); }, (c) => { durum.cevrimici = c; bildir(); }, { sonra: sonZ });
    if (kalan.length) { (async () => { try { await adaptor.yazimlariBekle(); } catch (e) { /* devam */ }
      for (const op of kalan) { if (kapali || !opBul(op.id)) continue; let var_ = false; try { var_ = await adaptor.varMi(op.id); } catch (e) { /* bilinmiyor → gönder; kurallar çifti engeller */ }
        if (var_) { kuyruk = kuyruk.filter(x => x.id !== op.id); son.push({ id: op.id, aciklama: op.aciklama, sonuc: 'zaten', zaman: simdi() }); kaydet(); bildir(); } else gonder(op); } })(); }
    const ilk = mod === 'yukle' ? yakala('ilk yükleme') : [];
    bildir();
    return { mod, ilk, durdur: () => { kapali = true; clearTimeout(tekrarT); if (kaydetT) { clearTimeout(kaydetT); kaydetT = null; kaydet(); } try { dinleSon && dinleSon(); } catch (e) { /* kapalı */ } } };
  }

  // ---- 5) DOĞRULA: hareketler (işlemler) ↔ özet ----
  async function dogrulaSunucu(dogrulaFn) { const [islemler, ozet] = await Promise.all([adaptor.islemleriOku(), adaptor.ozetOku()]); return dogrulaFn(islemler, ozet); }

  return { yakala, gonder, gelen, baslat, yenidenDene, vazgec, durum: ozetDurum, dinle: (f) => { dinleyenler.add(f); return () => dinleyenler.delete(f); }, dogrulaSunucu,
    _ic: { get taban() { return taban; }, get kuyruk() { return kuyruk; }, bekleyenOzet } };
}
