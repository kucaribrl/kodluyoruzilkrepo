// IQ Basics — BULUT 2 · bellek içi SUNUCU + istemci adaptörü (testler ve ağsız deneme için).
// firestore.v2.rules'un temel değişmezlerini aynen uygular: işlem kimliği yalnız BİR KEZ oluşturulur; özet yalnız işlemdeki
// fark kadar değişir (increment); toplu yazım atomiktir (biri reddedilirse hiçbiri uygulanmaz). Ağ kesintisi ve hata enjeksiyonu var.
import { denetle } from './denetim.mjs';
import { islemImzasi, islemKimligiTuret, ISLEM_EK, islemKimligiRastgele, modelYeterli, surumYeterli } from './cekirdek.mjs';
import { numaraPlani, sayacGerek, numaraUygula, surumOzetleri } from './numara.mjs';
// sunucuDenetim: true → GÜVENİLİR SUNUCU KİPİNİN (functions/islemUygula) içerik denetimi aynen uygulanır: kayıtların ÖNCEKİ hali, kaynak satış,
// öteki iadeler, cihazın gördüğü sürüm (eşzamanlı değişiklik) ve stokların önceki değeriyle denetle(); uyuşmazsa HİÇBİR ŞEY yazılmaz.
// rolBul(kul) → rol (verilirse kurallardaki rol kuralları da uygulanır: rezervasyon yalnız yönetici + ortak)
export function bellekSunucu({ izin = () => null, sunucuDenetim = false, saat = () => Date.now(), rolBul = null, modelZorunlu = () => false, enAzSurum = () => 0, engelliSurumler = () => [] } = {}) {
  const denetimler = [], sayac = new Map();
  /* v192: Firestore gibi her belge son değiştiren işlemi (son / _op) ve TEK YÖNLÜ artan sunucu zamanını (z) taşır */
  const meta = new Map(); let zSon = 0; const zYeni = () => (zSon = Math.max(zSon + 1, saat()));
  const islemler = new Map(), ozet = new Map(), kayit = new Map(), ayar = new Map(); let surum = 0; const degisim = [];   // degisim: {s, t, anahtar}
  const istemciler = new Set(); const enjeksiyon = [];
  const not = (t, a) => degisim.push({ s: ++surum, t, a });
  function uygula(op) {   // atomik: önce hepsi denetlenir, sonra hepsi yazılır
    for (const f of enjeksiyon) { const r = f(op); if (r) return r; }
    const imza = islemImzasi(op);   /* islemUygula ile aynı: imza GELEN içerikten (satış numarası eklenmeden önce) */
    if (islemler.has(op.id)) { const i = islemler.get(op.id).imza; if (i && i !== imza && islemler.get(op.id).imzaSon !== imza && islemKimligiRastgele(op.id)) return { hata: 'islemKimligiCakisti', mesaj: 'bu işlem kimliği sunucuda BAŞKA içerikli bir işleme ait — uygulanmadı' }; return { hata: 'permission-denied', mesaj: 'işlem zaten var' }; }
    if (modelZorunlu() && !modelYeterli(op)) return { hata: 'modelEski', mesaj: 'işlem eski muhasebe modeliyle (v190 öncesi uygulama) oluşturulmuş — işletmede muhasebeModeli 2 zorunlu; dönüştürülmeden REDDEDİLDİ' };   /* v191 = islemUygula + kurallar */
    if (!surumYeterli(op, enAzSurum(), engelliSurumler())) return { hata: 'surumEski', mesaj: 'işlemi üreten uygulama sürümü (' + (op.uyg || 'yok') + ') işletmece izinli değil (en az ' + enAzSurum() + ', engelli: ' + engelliSurumler().join(',') + ') — reddedildi' };   /* v192 = islemUygula + kurallar */
    const red = izin(op); if (red) return { hata: 'permission-denied', mesaj: red };
    // kurallarla aynı: ürün stoğu (fiziksel / rezerve / kırık) eksiye düşmez; eksideki eski stok yalnız artabilir
    const toplu = (op.parcaSayisi || 1) > 1 || /ilk yükleme/.test(op.aciklama || '');   /* yöneticinin toplu ilk yüklemesi eski eksi stoğu YENİ anahtar olarak taşır */
    const eksi = Object.entries(op.etki).filter(([k, d]) => k[0] === 'u' && d < 0 && (ozet.get(k) || 0) + d < 0 && !(toplu && !ozet.has(k)));
    if (rolBul && !['admin', 'ortak'].includes(rolBul(op.kul)) && Object.entries(op.etki).some(([k, d]) => k[0] === 'u' && d > 0 && /~R(~K:.*)?$/.test(decodeURIComponent(k.split('|')[3] || ''))))
      return { hata: 'permission-denied', mesaj: 'rezervasyon yalnız yönetici onayıyla' };
    if (eksi.length) return { hata: sunucuDenetim ? 'stok' : 'permission-denied', mesaj: 'stok eksiye düşer: ' + eksi.slice(0, 5).map(([k, d]) => k + ' (' + (ozet.get(k) || 0) / 1000 + ' → ' + ((ozet.get(k) || 0) + d) / 1000 + ')').join(', ') };
    if (sunucuDenetim) { const oku = (L, id) => { const v = kayit.get(L + '\u0000' + String(id)); return v && v.j ? v : null; };
      const once = {}, onceH = {}; for (const x of op.kayitlar) { const v = oku(x.L, x.id); (once[x.L] = once[x.L] || {})[String(x.id)] = v ? JSON.parse(v.j) : null; if (v) onceH[x.L + '/' + x.id] = surumOzetleri(v.j); }
      const kb = (L) => (id) => { const x = op.kayitlar.find(y => y.L === L && String(y.id) === String(id)); if (x && x.j) return JSON.parse(x.j); const v = oku(L, id); return v ? JSON.parse(v.j) : null; };
      const iadeler = (kid) => [...kayit.values()].filter(v => v.L === 'satislar' && v.j).map(v => JSON.parse(v.j)).filter(r => r.tip === 'iade' && String(r.kaynakId) === String(kid));
      const r = denetle(op, op.kayitlar.map(x => ({ L: x.L, id: String(x.id), j: x.j, ...(x.o !== undefined ? { o: x.o } : {}) })), { urun: kb('urunler'), cari: kb('cariler'),
        rol: rolBul ? rolBul(op.kul) : undefined, satis: (id) => (once.satislar || {})[String(id)] || (oku('satislar', id) ? JSON.parse(oku('satislar', id).j) : null), iadeler, onceHash: (L, id) => onceH[L + '/' + id] || null }, once);
      denetimler.push({ id: op.id, tur: op.tur, aciklama: op.aciklama, sonuc: r.sonuc, kontrol: r.kontrol, bulgu: r.bulgu, atlanan: r.atlanan });
      if (r.sonuc === 'uyusmaz') return { hata: 'denetim', mesaj: r.bulgu.slice(0, 3).map(b => b.kontrol + ': ' + b.anahtar + (b.not ? ' — ' + b.not : '')).join(' · ') };
      // satış numarası (islemUygula ile aynı): yeni satışa mağaza + yıl sayacından, var olan numara korunur
      const simdi = saat(), plan = numaraPlani(op, once, simdi);
      if (plan.length) { const sy = {}; for (const id of sayacGerek(plan)) sy[id] = sayac.has(id) ? JSON.parse(JSON.stringify(sayac.get(id))) : null;
        const n = numaraUygula(op, plan, sy, simdi); for (const [id, v] of Object.entries(n.yaz)) sayac.set(id, v); denetimler[denetimler.length - 1].numaralar = n.verilen; } }
    for (const [k, d] of Object.entries(op.etki)) if (!Number.isInteger(d)) return { hata: 'permission-denied', mesaj: 'fark tamsayı değil ' + k };
    if (op.anahtarlar.length !== Object.keys(op.etki).length) return { hata: 'permission-denied', mesaj: 'anahtar listesi' };
    islemler.set(op.id, JSON.parse(JSON.stringify({ id: op.id, imza, imzaSon: islemImzasi(op), model: op.model || null, uyg: op.uyg || null, zaman: (op.__z = zYeni()), etki: op.etki, kul: op.kul, cihaz: op.cihaz, tarih: op.tarih, aciklama: op.aciklama, anahtarlar: op.anahtarlar })));
    not('islem', op.id);
    for (const [k, d] of Object.entries(op.etki)) { ozet.set(k, (ozet.get(k) || 0) + d); meta.set('o' + k, { son: op.id, z: op.__z }); not('ozet', k); }
    for (const x of op.kayitlar) { kayit.set(x.L + '\u0000' + x.id, { L: x.L, id: String(x.id), j: x.j }); meta.set('k' + x.L + '\u0000' + x.id, { op: op.id, z: op.__z }); not('kayit', x.L + '\u0000' + x.id); }
    delete op.__z;
    for (const x of op.skalerler) { ayar.set(x.ad, x.j); not('ayar', x.ad); }
    for (const c of istemciler) c._yay();
    return null;
  }
  function paket(sonra, alanlar) { const p = { ozet: [], kayit: [], skaler: [] }; const gor = new Set();
    for (let i = sonra; i < degisim.length; i++) { const d = degisim[i]; if (gor.has(d.t + d.a)) continue; gor.add(d.t + d.a);   // degisim[i].s === i + 1
      if (d.t === 'ozet') p.ozet.push({ k: d.a, v: ozet.get(d.a) || 0, ...(meta.get('o' + d.a) || {}) });
      else if (d.t === 'kayit') { const x = kayit.get(d.a); if (alanlar.listeler.includes(x.L)) p.kayit.push({ L: x.L, id: x.id, j: x.j, ...(meta.get('k' + d.a) || {}) }); }
      else if (d.t === 'ayar') { if (alanlar.skalerler.includes(d.a)) p.skaler.push({ ad: d.a, j: ayar.get(d.a) }); } }
    return p; }
  // ---- istemci (cihaz) adaptörü: kendi ağ durumu ve SDK benzeri bekleyen yazım kuyruğu ----
  function istemci() {
    let cevrimici = true, gorulen = 0, dinleyici = null, baglantiCb = null; const bekleyen = []; let bekleyenSoz = [];
    const c = {
      tur: 'bellek',
      _yay() { if (cevrimici && dinleyici) { const p = paket(gorulen, dinleyici.alanlar); gorulen = surum; if (p.ozet.length || p.kayit.length || p.skaler.length) dinleyici.cb(p); } },
      uygula(op) { return new Promise((coz) => { const dene = () => { let h = uygula(op); if (h && h.hata === 'islemKimligiCakisti' && !ISLEM_EK.test(op.id)) { op.id = islemKimligiTuret(op); h = uygula(op); } if (!h) return coz({ sonuc: 'tamam' }); if (islemler.has(op.id) && h.hata === 'permission-denied') return coz({ sonuc: 'zaten', kod: h.hata }); coz({ sonuc: 'red', kod: h.hata, mesaj: h.mesaj }); };
        if (cevrimici) { dene(); } else bekleyen.push(dene); }); },
      dinle(alanlar, cb, hataCb, bCb) { dinleyici = { alanlar, cb }; baglantiCb = bCb; gorulen = 0; if (bCb) bCb(cevrimici); queueMicrotask(() => c._yay()); return () => { dinleyici = null; }; },
      async varMi(id) { if (!cevrimici) throw Object.assign(new Error('çevrimdışı'), { code: 'unavailable' }); return islemler.has(id); },
      async bosMu() { return islemler.size === 0; },
      // red / "zaten" sonrası etkilenen belgelerin sunucudaki hali (firestore-adaptor.yenidenOku ile aynı biçim)
      async yenidenOku(op) { if (!cevrimici) throw Object.assign(new Error('çevrimdışı'), { code: 'unavailable' });
        return { ozet: op.anahtarlar.map(k => ({ k, v: ozet.get(k) || 0, ...(meta.get('o' + k) || {}) })), kayit: op.kayitlar.map(x => { const v = kayit.get(x.L + '\u0000' + String(x.id)); return { L: x.L, id: String(x.id), j: v ? v.j : null, ...(meta.get('k' + x.L + '\u0000' + String(x.id)) || {}) }; }),
          skaler: op.skalerler.filter(x => ayar.has(x.ad)).map(x => ({ ad: x.ad, j: ayar.get(x.ad) })) }; },
      yazimlariBekle() { return bekleyen.length ? new Promise(r => bekleyenSoz.push(r)) : Promise.resolve(); },
      async islemleriOku({ anahtar, sonra } = {}) { return [...islemler.values()].filter(x => (!anahtar || x.anahtarlar.includes(anahtar)) && (sonra == null || (x.zaman || 0) > sonra)).map(x => JSON.parse(JSON.stringify(x))); },
      async denetimOku() { return denetimler.filter(d => d.sonuc === 'uyusmaz').map(d => JSON.parse(JSON.stringify(d))); },
      async ozetOku({ ileZaman } = {}) { const o = Object.fromEntries([...ozet.entries()].filter(([, v]) => v)); return ileZaman ? { ozet: o, z: zSon || null } : o; },
      // test denetimi
      agKes() { cevrimici = false; if (baglantiCb) baglantiCb(false); },
      agAc() { cevrimici = true; if (baglantiCb) baglantiCb(true); while (bekleyen.length) bekleyen.shift()(); const s = bekleyenSoz; bekleyenSoz = []; s.forEach(r => r()); c._yay(); },
      kapat() { istemciler.delete(c); dinleyici = null; },
      // "tarayıcı kapandı": SDK'nın bellekteki kuyruğu kaybolur (kalıcılık yoksa)
      kuyruguUnut() { bekleyen.length = 0; },
      get bekleyenSayisi() { return bekleyen.length; },
    };
    istemciler.add(c); return c;
  }
  return { denetimler, sayac, istemci, hataEkle: (f) => enjeksiyon.push(f), hataTemizle: () => { enjeksiyon.length = 0; },
    islemler, ozet, kayit, ayar, get surum() { return surum; },
    ozetNesne: () => Object.fromEntries([...ozet.entries()].filter(([, v]) => v)) };
}
// Senkron anahtar/değer deposu (localStorage benzeri) — testlerde "tarayıcı kapanıp açıldı" için paylaşılabilir
export function bellekDepo(m = new Map()) { return { oku: (k) => m.has(k) ? m.get(k) : null, yaz: (k, v) => { m.set(k, v); }, harita: m }; }
