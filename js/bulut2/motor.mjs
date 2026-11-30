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
import { KAYIT_SINIRI, goruntu, fark, artimliFark, kayitOzetOneki, bosTaban, islemlereBol, islemDogrula, islemKimligi, kararliJSON, ozetle, kayitTemizle, kayitBirlestir, ozetUygula, anahtarCoz } from './cekirdek.mjs';

export function motorOlustur(o) {
  const { adaptor, depo, cihaz, alanlar, kancalar = {} } = o;
  const dinlenecek = o.dinlenecek || alanlar;   // rolün OKUYABİLDİĞİ alanlar (yazabildikleriyle aynı olmayabilir: mağaza hareket yazar ama okuyamaz)
  const kul = typeof o.kul === 'function' ? o.kul : () => o.kul;
  const izinli = o.izinli || (() => true);
  const dbAl = o.dbAl, simdi = o.simdi || (() => Date.now());
  const onbellek = o.degisimDamgasi ? { damga: o.degisimDamgasi, harita: new Map() } : null;   // büyük veride yakalama hızı (bkz. cekirdek.goruntu)
  const ANAHTAR = { taban: 'iq_b2_taban', gunluk: 'iq_b2_gunluk', kuyruk: 'iq_b2_kuyruk', son: 'iq_b2_son', sonZ: 'iq_b2_sonZ' };
  const oku = (k, v) => { try { const s = depo.oku(ANAHTAR[k]); return s ? JSON.parse(s) : v; } catch (e) { return v; } };
  let kuyruk = oku('kuyruk', []), son = oku('son', []), sonZ = oku('sonZ', null);   // sonZ: görülen en yeni sunucu zamanı (yalnız sonrası dinlenir)
  // TABAN KALICILIĞI = tam kopya (seyrek, sessiz anda) + DEĞİŞİKLİK GÜNLÜĞÜ (her değişiklikte, küçük, EŞZAMANLI).
  // Büyük veride her kayıtta 1+ MB tabanı yeniden yazmak hem yavaş hem depolama kotasını zorluyordu. Günlük mutlak değer tutar (yeniden
  // uygulanabilir); açılışta tam kopya + sırası büyük günlük kayıtları birleştirilir → çökmede hiçbir değişiklik kaybolmaz / iki kez gönderilmez.
  let taban = null, sira = 0, gunluk = []; { const tk = oku('taban', null); if (tk && tk.t) { taban = tk.t; sira = tk.s || 0; } else taban = tk;
    gunluk = oku('gunluk', []); for (const g of gunluk) if (taban && g.s > sira) { gunlukUygula(taban, g.e); sira = g.s; } }
  function gunlukUygula(t, e) { for (const [k, v] of Object.entries(e.ozet || {})) { if (v) t.ozet[k] = v; else delete t.ozet[k]; }
    for (const [k, h] of Object.entries(e.kayit || {})) { const i = k.indexOf('\u0000'), L = k.slice(0, i), id = k.slice(i + 1); t.kayit[L] = t.kayit[L] || {}; if (h) t.kayit[L][id] = h; else delete t.kayit[L][id]; }
    for (const [ad, h] of Object.entries(e.skaler || {})) t.skaler[ad] = h; }
  let degisim = null; const isaret = (tur, k, v) => { degisim = degisim || { ozet: {}, kayit: {}, skaler: {} }; degisim[tur][k] = v == null ? 0 : v; };
  const tOzet = (k, v) => { if (v) taban.ozet[k] = v; else delete taban.ozet[k]; isaret('ozet', k, v || 0); };
  const tKayit = (L, id, h) => { taban.kayit[L] = taban.kayit[L] || {}; if (h) taban.kayit[L][id] = h; else delete taban.kayit[L][id]; isaret('kayit', L + '\u0000' + id, h || 0); };
  const tSkaler = (ad, h) => { taban.skaler[ad] = h; isaret('skaler', ad, h); };
  let tamT = null; const tamKopya = () => { if (tamT) { clearTimeout(tamT); tamT = null; } if (!taban) return; try { depo.yaz(ANAHTAR.taban, JSON.stringify({ s: sira, t: taban })); gunluk = []; depo.yaz(ANAHTAR.gunluk, '[]'); } catch (e) { durum.kalicilikHatasi = String(e && e.message || e); } };
  const durum = { kalicilikHatasi: null, sonHata: null, sonGonderim: null, sonAlim: null, cevrimici: null, beklemedeOzet: 0, dinleyiciHatalari: {}, kimliksiz: {}, buyukKayit: {} };
  const bekleyenOzet = {}; const dinleyenler = new Set();
  /* v192: belge başına görülen en yeni SUNUCU zamanı (eski anlık görüntü yeni değeri ezmez) ve bekleyen işlemin sunucu yansıması görülen anahtarları */
  const gorulenZ = new Map(), yansiyan = new Map(); const yansidi = (op, k) => !!(yansiyan.get(op.id) || yansiyan.get(op._gid || '') || new Set()).has(k); let gonderiliyor = new Set(), uyguluyor = false, kapali = false, tekrarT = null;
  let toplu = false;   /* katılımda (binlerce belge) günlük yerine her pakette tam kopya — önceki güvenli davranış */
  const kaydet = () => { try { if (degisim && toplu) { degisim = null; tamKopya(); } else if (degisim) { gunluk.push({ s: ++sira, e: degisim }); degisim = null; depo.yaz(ANAHTAR.gunluk, JSON.stringify(gunluk)); clearTimeout(tamT); tamT = setTimeout(tamKopya, gunluk.length > 200 ? 0 : 3000); } depo.yaz(ANAHTAR.kuyruk, JSON.stringify(kuyruk)); depo.yaz(ANAHTAR.son, JSON.stringify(son.slice(-50))); depo.yaz(ANAHTAR.sonZ, JSON.stringify(sonZ)); durum.kalicilikHatasi = null; }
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
    const db = dbAl(); let f; if (onbellek) { f = artimliFark(db, alanlar, taban, onbellek, izinli); durum.kimliksiz = f.kimliksiz; } else { const g = goruntu(db, alanlar); durum.kimliksiz = g.kimliksiz; f = fark(taban, g, izinli); }
    // Belge sınırını aşan kayıt / ayar işlemden AYRILIR ve bekletilir (taban ilerlemez → küçülünce, ör. fotoğraf Storage'a taşınınca, kendiliğinden gider);
    // işlemin geri kalanı (stok, bakiye, öteki kayıtlar) GİDER — büyük bir kayıt yüzünden stok/para etkisi kaybolmaz.
    const buyuk = {}; f.kayitlar = f.kayitlar.filter(x => { if (x.j && x.j.length > KAYIT_SINIRI) { buyuk[x.L + '/' + x.id] = x.j.length; return false; } return true; });
    f.skalerler = f.skalerler.filter(x => { if (x.j && x.j.length > KAYIT_SINIRI) { buyuk['ayar/' + x.ad] = x.j.length; return false; } return true; });
    durum.buyukKayit = buyuk; f.bos = !Object.keys(f.etki).length && !f.kayitlar.length && !f.skalerler.length; if (f.bos) { bildir(); return []; }
    const ops = islemlereBol(f, { id: ek.id || islemKimligi(cihaz, simdi()), kul: kul(), cihaz, tarih: simdi(), aciklama, lokId: ek.lokId || null, tur: ek.tur, kesik: ek.kesik, cariAnahtar: ek.cariAnahtar, kasaAnahtar: ek.kasaAnahtar, uyg: o.uygSurum });
    for (const op of ops) { const h = islemDogrula(op); op.durum = h.length ? 'hata' : 'bekliyor'; op.hata = h.length ? h.join(' · ') : null; op.deneme = 0; kuyruk.push(op); }
    for (const [k, d] of Object.entries(f.etki)) tOzet(k, (taban.ozet[k] || 0) + d);
    for (const x of f.kayitlar) tKayit(x.L, x.id, x.h); for (const x of f.skalerler) tSkaler(x.ad, x.h); kaydet();
    for (const op of ops) if (op.durum === 'bekliyor') gonder(op);
    bildir(); return ops.map(x => x.id);
  }

  // ---- 2) GÖNDER: idempotent; ağ yoksa SDK kuyruğunda bekler, hata türüne göre yeniden dener ----
  // Güvenilir sunucu kipinde (adaptör kendi gecikme telafisini yapmaz) işlemler SIRAYLA gönderilir: sunucu her işlemi kayıtların ÖNCEKİ
  // haliyle denetler (K7/K9); aynı satışın / iş emrinin ardışık iki değişikliği ters sırayla ulaşırsa ikincisi haksız reddedilirdi.
  // SDK kipinde Firestore yazımları zaten sırayla gider.
  const sirali_ = () => adaptor.yerelTelafi === false;   /* adaptör çalışırken sunucu kipine geçebilir (v187) → her gönderimde yeniden bakılır */
  async function gonder(op) {
    const sirali = sirali_();
    if (sirali && kuyruk.includes(op)) { if (gonderiliyor.size) return; const ilk = kuyruk.find(x => x.durum === 'bekliyor'); if (!ilk) return; op = ilk; }   /* kuyruk dışı (doğrudan) gönderim sıraya girmez */
    if (kapali || gonderiliyor.has(op.id)) return; const gid = op.id; op._gid = gid; gonderiliyor.add(gid); op.durum = 'gonderiliyor';   /* adaptör kimlik çakışmasında op.id'yi türetebilir (v188) → başlangıç kimliği tutulur */ op.deneme = (op.deneme || 0) + 1; kaydetErtele(); bildir();
    let r; try { r = await adaptor.uygula(op); } catch (e) { r = { sonuc: 'gecici', kod: e && e.code, mesaj: String(e && e.message || e) }; }
    gonderiliyor.delete(gid); if (kapali) return;
    if (r.sonuc === 'tamam' && kancalar.kabulEdildi) { try { kancalar.kabulEdildi(op); } catch (e) { /* uygulama hatası motoru durdurmaz */ } }   /* yalnız SUNUCUNUN KABUL ETTİĞİ yerel işlem (ör. stok geldi bildirimi) */
    if (r.sonuc === 'tamam' || r.sonuc === 'zaten') { kuyruk = kuyruk.filter(x => x.id !== op.id); son.push({ id: op.id, aciklama: op.aciklama, sonuc: r.sonuc, zaman: simdi(), anahtar: op.anahtarlar.length, kayit: op.kayitlar.length }); durum.sonGonderim = simdi(); }
    else if (r.sonuc === 'red') { op.durum = 'reddedildi'; op.hata = `${r.kod || ''} ${r.mesaj || ''}`.trim(); durum.sonHata = op.hata; }
    else { op.durum = 'bekliyor'; op.hata = `geçici: ${r.kod || ''} ${r.mesaj || ''}`.trim(); durum.sonHata = op.hata; tekrarPlanla(); }
    kaydetErtele(); bildir();
    // v192 — SUNUCU KİPİNDE onaylanan işlemin özet yansıması henüz görülmediyse (dinleyici geç kaldı ya da yalnız başka cihazın sonraki yazımı geldi →
    // bizimkini içerip içermediği belirsiz) o anahtarların SUNUCUDAKİ hali bir kez okunur: onaydan sonra okunan değer işlemi kesin içerir; sıradaki işlem
    // gönderilmeden ÖNCE uygulanır (gönderilmemiş işlemlerin farkı telafiyle eklenir). Yansıma zaten geldiyse okuma yapılmaz.
    if (r.sonuc === 'tamam' && sirali && adaptor.yenidenOku && !kapali) { const ak = op.anahtarlar.filter(k => !yansidi(op, k));
      if (ak.length) { try { const p = await adaptor.yenidenOku({ ...op, anahtarlar: ak, kayitlar: [], skalerler: [] }); gelen({ ozet: p.ozet || [], kayit: [], skaler: [] }); } catch (e) { /* çevrimdışı: dinleyici düzeltir */ } } }
    if (r.sonuc !== 'gecici') { yansiyan.delete(gid); yansiyan.delete(op.id); }
    // Reddedildi ya da AYNI kimlik başka cihazca uygulandı → yerel iyimser etki geçersiz olabilir: etkilenen belgelerin sunucudaki hali uygulanır.
    // Okunamayan özet (rolün göremediği) yalnız RED'de tersine çevrilir ('zaten' kendi tekrar gönderimimiz olabilir).
    if ((r.sonuc === 'red' || r.sonuc === 'zaten') && adaptor.yenidenOku) { try { const p = await adaptor.yenidenOku(op);
      if (r.sonuc === 'red') { const gelenK = new Set(p.ozet.map(x => x.k)); for (const [k, d] of Object.entries(op.etki)) if (!gelenK.has(k)) p.ozet.push({ k, v: (taban.ozet[k] || 0) - d }); }
      gelen(p, { zorla: true });
      // Uygulama reddedilen işlemi kaybetmeden yeniden planlayabilsin (ör. çevrimdışı satış stok yetmediği için → bekleyen sipariş): sunucudaki değerlerle
      if (r.sonuc === 'red' && kancalar.reddedildi) { try { kancalar.reddedildi(op, r, p); } catch (e) { /* uygulama hatası motoru durdurmaz */ } } } catch (e) { /* bir sonraki dinleyici olayı düzeltir */ } }
    if (sirali && kuyruk.length && r.sonuc !== 'gecici' && !kapali) { const sonraki = kuyruk.find(x => x.durum === 'bekliyor'); if (sonraki) gonder(sonraki); }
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
      // v192 — eski anlık görüntü: aynı belge için daha YENİ sunucu zamanı görüldüyse (onaydan sonra okunan kesin değer ya da sonraki yansıma) yok sayılır
      const eski = (a, z) => z != null && gorulenZ.has(a) && z < gorulenZ.get(a), gor = (a, z) => { if (z != null && !(gorulenZ.get(a) >= z)) gorulenZ.set(a, z); };
      // v192 — bekleyen işlemin KENDİ sunucu yansıması (özet 'son' / kayıt '_op' = işlem kimliği): işlem sunucuda uygulanmış → farkı yeniden eklenmez
      const bekOp = (id) => id && bekl.find(o => o.id === id || o._gid === id);
      for (const x of paket.ozet || []) { const o = bekOp(x.son); if (o && !eski('o' + x.k, x.z)) { const id = o._gid || o.id; if (!yansiyan.has(id)) yansiyan.set(id, new Set()); yansiyan.get(id).add(x.k); } }
      const bekKayitOp = new Map(); for (const o of bekl) for (const x of o.kayitlar) { const a = x.L + '\u0000' + x.id; if (!bekKayitOp.has(a)) bekKayitOp.set(a, []); bekKayitOp.get(a).push(o); }
      for (const x of paket.kayit || []) { const a = x.L + '\u0000' + x.id; if (eski('k' + a, x.z)) continue;
        const ko = bekKayitOp.get(a); if (ko && !(ko.length === 1 && bekOp(x.op) === ko[0])) continue;   /* yalnız bu kaydı değiştiren TEK bekleyen işlemin kendi yansıması uygulanır (ör. sunucunun verdiği satış numarası) */
        gor('k' + a, x.z); const liste = db[x.L] = Array.isArray(db[x.L]) ? db[x.L] : []; const kd = konum(x.L), i = kd.has(String(x.id)) ? kd.get(String(x.id)) : -1;
        if (x.j == null) { if (i >= 0) { liste[i] = null; kd.delete(String(x.id)); silinen.add(x.L); n++; degisen.add(x.L); } tKayit(x.L, x.id, null);
          /* başka cihaz kaydı sildi: kaydın özet anahtarları tabandan da çıkar (yoksa sıradaki yakalama onları "biz sildik" sanıp İKİNCİ kez sıfırlardı) */
          const on = kayitOzetOneki(x.L, x.id); if (on) for (const k of Object.keys(taban.ozet)) if (k.startsWith(on)) tOzet(k, 0);
          if (onbellek) { onbellek.harita.delete('k\u0000' + x.L + '\u0000' + x.id); onbellek.harita.delete('o\u0000' + x.L + '\u0000' + x.id); if (onbellek.idler && onbellek.idler[x.L]) onbellek.idler[x.L].delete(String(x.id)); }
          continue; }
        const gelenR = JSON.parse(x.j); const yeni = kayitBirlestir(x.L, i >= 0 ? liste[i] : null, gelenR);
        if (i >= 0) liste[i] = yeni; else { kd.set(String(x.id), liste.length); liste.push(yeni); } n++; degisen.add(x.L);
        const jj = kararliJSON(kayitTemizle(x.L, yeni)), hh = ozetle(jj); tKayit(x.L, x.id, hh);
        if (onbellek) { onbellek.harita.set('k\u0000' + x.L + '\u0000' + x.id, { d: onbellek.damga(x.L, yeni), r: yeni, v: { h: hh, j: jj } });
          onbellek.harita.delete('o\u0000' + x.L + '\u0000' + x.id); if (onbellek.idler && onbellek.idler[x.L]) onbellek.idler[x.L].add(String(x.id)); } }
      for (const L of silinen) db[L] = db[L].filter(r => r !== null);   // mezar taşları paketin sonunda topluca çıkarılır (konumlar bozulmasın)
      // Ayar alanı: varsayılan son yazan kazanır; kancalar.skalerBirlestir(ad, yerel, gelen) ile alana özel birleşim (ör. sayaçlarda BÜYÜK olan).
      // Taban GELEN değere çekilir → birleşim gelenden farklıysa (yerel daha ileri) sonraki yakalama düzeltilmiş değeri buluta gönderir.
      for (const x of paket.skaler || []) { const v = JSON.parse(x.j); db[x.ad] = kancalar.skalerBirlestir ? kancalar.skalerBirlestir(x.ad, db[x.ad], v) : v; tSkaler(x.ad, ozetle(kararliJSON(v))); n++; degisen.add(x.ad); }
      for (const x of paket.ozet || []) { if (eski('o' + x.k, x.z)) continue; gor('o' + x.k, x.z);
        let f = 0; if (telafi) for (const o of bekl) { const d = o.etki[x.k]; if (d && !yansidi(o, x.k)) f += d; }
        bekleyenOzet[x.k] = x.v + f; }
      const kdizin = {}; for (const L of ['cariler', 'hesaplar', 'urunler', 'hammadde']) if (Array.isArray(db[L])) { const m = new Map(); db[L].forEach(r => { if (r && r.id != null) m.set(String(r.id), r); }); kdizin[L] = m; }
      for (const k of Object.keys(bekleyenOzet)) { const v = bekleyenOzet[k];
        if (ozetUygula(db, k, v, kdizin)) { if (onbellek) { const a = anahtarCoz(k); if (a) onbellek.harita.delete('o\u0000' + a.L + '\u0000' + a.id); } /* gelen değer kaydı değiştirdi, damgası DEĞİŞMEDİ → özet önbelleği geçersiz */ tOzet(k, v); delete bekleyenOzet[k]; n++; degisen.add('ozet'); } }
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
        kaydet(); tamKopya(); if (kancalar.uygulandi) kancalar.uygulandi([...alanlar.listeler]);
        // Büyük veri: önce sayfa sayfa oku (adaptör destekliyorsa), sonra yalnız sonrasını dinle
        if (adaptor.tumunuOku) { toplu = true; try { const z = await adaptor.tumunuOku(dinlenecek, (p) => gelen(p)); if (z && (!sonZ || z > sonZ)) sonZ = z; kaydet(); }
          catch (e) { durum.dinleyiciHatalari.ilkOkuma = String(e && (e.code || e.message) || e); /* yetki/ağ: dinleyiciler yine kurulur, hata durum ekranında */ } finally { toplu = false; tamKopya(); } } }
      else { taban = bosTaban(); kaydet(); tamKopya(); }
    }
    // Önceki oturumdan kalan işlemler: SDK'nın kendi kalıcı kuyruğu bitsin, sonra sunucuda OLMAYANLAR yeniden gönderilir
    const kalan = kuyruk.filter(x => x.durum === 'bekliyor' || x.durum === 'gonderiliyor');
    const dinleSon = adaptor.dinle(dinlenecek, (p) => gelen(p), (ad, e) => { durum.dinleyiciHatalari[ad] = String(e && (e.code || e.message) || e); bildir(); }, (c) => { durum.cevrimici = c; bildir(); }, { sonra: sonZ });
    if (kalan.length) { (async () => { try { await adaptor.yazimlariBekle(); } catch (e) { /* devam */ }
      for (const op of kalan) { if (kapali || !opBul(op.id)) continue; let var_ = false; try { var_ = await adaptor.varMi(op.id); } catch (e) { /* bilinmiyor → gönder; kurallar çifti engeller */ }
        if (var_) { kuyruk = kuyruk.filter(x => x.id !== op.id); son.push({ id: op.id, aciklama: op.aciklama, sonuc: 'zaten', zaman: simdi() }); kaydet(); bildir(); } else gonder(op); } })(); }
    const ilk = mod === 'yukle' ? yakala('ilk yükleme') : [];
    bildir();
    return { mod, ilk, durdur: () => { kapali = true; clearTimeout(tekrarT); if (kaydetT) { clearTimeout(kaydetT); kaydetT = null; kaydet(); } tamKopya(); try { dinleSon && dinleSon(); } catch (e) { /* kapalı */ } } };
  }

  // ---- 5) DOĞRULA: hareketler (işlemler) ↔ özet ----
  async function dogrulaSunucu(dogrulaFn) { const [islemler, ozet] = await Promise.all([adaptor.islemleriOku(), adaptor.ozetOku()]); return dogrulaFn(islemler, ozet); }

  // Adaptör çalışırken DOĞRUDAN kipten SUNUCU kipine geçti (v187): kural reddiyle SDK iyimser yazımı geri çekmiş, o sırada telafi kapalı olduğundan
  // bekleyen işlemlerin kayıtları / etkileri yerelden silinmiş olabilir. Bekleyen işlemlerin kayıtları geri yazılır (taban da o sürüme → ikinci kez
  // yakalanmaz), özetler SUNUCUDAN okunup bekleyen farklar eklenir (geri çekme olayı önce de sonra da gelse doğru değer). Kullanıcı işlemi kaybolmuş sanmaz.
  async function sunucuKipineGecildi() { const bekl = kuyruk.filter(o => o.durum === 'bekliyor' || o.durum === 'gonderiliyor'); if (!bekl.length || kapali || !taban) return;
    const db = dbAl(), degisen = new Set();
    for (const o of bekl) for (const x of o.kayitlar) { const liste = db[x.L] = Array.isArray(db[x.L]) ? db[x.L] : []; const i = liste.findIndex(r => r && String(r.id) === String(x.id));
      const idl = onbellek && onbellek.idler && onbellek.idler[x.L];
      if (x.j == null) { if (i >= 0) liste.splice(i, 1); tKayit(x.L, x.id, null); if (idl) idl.delete(String(x.id)); degisen.add(x.L); continue; }
      const r = kayitBirlestir(x.L, i >= 0 ? liste[i] : null, JSON.parse(x.j)); if (i >= 0) liste[i] = r; else liste.push(r); tKayit(x.L, x.id, x.h || ozetle(x.j)); if (idl) idl.add(String(x.id)); degisen.add(x.L); }
    if (onbellek) onbellek.harita.clear();
    for (const o of bekl) { try { const p = await adaptor.yenidenOku({ ...o, kayitlar: [], skalerler: [] }); gelen({ ozet: p.ozet, kayit: [], skaler: [] }); } catch (e) { /* çevrimdışı: sıradaki dinleyici olayı telafiyle uygular */ } }
    if (degisen.size && kancalar.uygulandi) kancalar.uygulandi([...degisen]); kaydetErtele(); bildir(); }
  return { yakala, gonder, gelen, baslat, yenidenDene, vazgec, sunucuKipineGecildi, durum: ozetDurum, dinle: (f) => { dinleyenler.add(f); return () => dinleyenler.delete(f); }, dogrulaSunucu,
    _ic: { get taban() { return taban; }, get kuyruk() { return kuyruk; }, bekleyenOzet } };
}
