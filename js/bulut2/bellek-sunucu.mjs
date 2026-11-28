// IQ Basics — BULUT 2 · bellek içi SUNUCU + istemci adaptörü (testler ve ağsız deneme için).
// firestore.v2.rules'un temel değişmezlerini aynen uygular: işlem kimliği yalnız BİR KEZ oluşturulur; özet yalnız işlemdeki
// fark kadar değişir (increment); toplu yazım atomiktir (biri reddedilirse hiçbiri uygulanmaz). Ağ kesintisi ve hata enjeksiyonu var.
export function bellekSunucu({ izin = () => null } = {}) {
  const islemler = new Map(), ozet = new Map(), kayit = new Map(), ayar = new Map(); let surum = 0; const degisim = [];   // degisim: {s, t, anahtar}
  const istemciler = new Set(); const enjeksiyon = [];
  const not = (t, a) => degisim.push({ s: ++surum, t, a });
  function uygula(op) {   // atomik: önce hepsi denetlenir, sonra hepsi yazılır
    for (const f of enjeksiyon) { const r = f(op); if (r) return r; }
    if (islemler.has(op.id)) return { hata: 'permission-denied', mesaj: 'işlem zaten var' };
    const red = izin(op); if (red) return { hata: 'permission-denied', mesaj: red };
    for (const [k, d] of Object.entries(op.etki)) if (!Number.isInteger(d)) return { hata: 'permission-denied', mesaj: 'fark tamsayı değil ' + k };
    if (op.anahtarlar.length !== Object.keys(op.etki).length) return { hata: 'permission-denied', mesaj: 'anahtar listesi' };
    islemler.set(op.id, JSON.parse(JSON.stringify({ id: op.id, etki: op.etki, kul: op.kul, cihaz: op.cihaz, tarih: op.tarih, aciklama: op.aciklama, anahtarlar: op.anahtarlar })));
    not('islem', op.id);
    for (const [k, d] of Object.entries(op.etki)) { ozet.set(k, (ozet.get(k) || 0) + d); not('ozet', k); }
    for (const x of op.kayitlar) { kayit.set(x.L + '\u0000' + x.id, { L: x.L, id: String(x.id), j: x.j }); not('kayit', x.L + '\u0000' + x.id); }
    for (const x of op.skalerler) { ayar.set(x.ad, x.j); not('ayar', x.ad); }
    for (const c of istemciler) c._yay();
    return null;
  }
  function paket(sonra, alanlar) { const p = { ozet: [], kayit: [], skaler: [] }; const gor = new Set();
    for (let i = sonra; i < degisim.length; i++) { const d = degisim[i]; if (gor.has(d.t + d.a)) continue; gor.add(d.t + d.a);   // degisim[i].s === i + 1
      if (d.t === 'ozet') p.ozet.push({ k: d.a, v: ozet.get(d.a) || 0 });
      else if (d.t === 'kayit') { const x = kayit.get(d.a); if (alanlar.listeler.includes(x.L)) p.kayit.push({ L: x.L, id: x.id, j: x.j }); }
      else if (d.t === 'ayar') { if (alanlar.skalerler.includes(d.a)) p.skaler.push({ ad: d.a, j: ayar.get(d.a) }); } }
    return p; }
  // ---- istemci (cihaz) adaptörü: kendi ağ durumu ve SDK benzeri bekleyen yazım kuyruğu ----
  function istemci() {
    let cevrimici = true, gorulen = 0, dinleyici = null, baglantiCb = null; const bekleyen = []; let bekleyenSoz = [];
    const c = {
      tur: 'bellek',
      _yay() { if (cevrimici && dinleyici) { const p = paket(gorulen, dinleyici.alanlar); gorulen = surum; if (p.ozet.length || p.kayit.length || p.skaler.length) dinleyici.cb(p); } },
      uygula(op) { return new Promise((coz) => { const dene = () => { const h = uygula(op); if (!h) return coz({ sonuc: 'tamam' }); if (islemler.has(op.id) && h.hata === 'permission-denied') return coz({ sonuc: 'zaten', kod: h.hata }); coz({ sonuc: 'red', kod: h.hata, mesaj: h.mesaj }); };
        if (cevrimici) { dene(); } else bekleyen.push(dene); }); },
      dinle(alanlar, cb, hataCb, bCb) { dinleyici = { alanlar, cb }; baglantiCb = bCb; gorulen = 0; if (bCb) bCb(cevrimici); queueMicrotask(() => c._yay()); return () => { dinleyici = null; }; },
      async varMi(id) { if (!cevrimici) throw Object.assign(new Error('çevrimdışı'), { code: 'unavailable' }); return islemler.has(id); },
      async bosMu() { return islemler.size === 0; },
      yazimlariBekle() { return bekleyen.length ? new Promise(r => bekleyenSoz.push(r)) : Promise.resolve(); },
      async islemleriOku({ anahtar } = {}) { return [...islemler.values()].filter(x => !anahtar || x.anahtarlar.includes(anahtar)).map(x => JSON.parse(JSON.stringify(x))); },
      async ozetOku() { return Object.fromEntries([...ozet.entries()].filter(([, v]) => v)); },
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
  return { istemci, hataEkle: (f) => enjeksiyon.push(f), hataTemizle: () => { enjeksiyon.length = 0; },
    islemler, ozet, kayit, ayar, get surum() { return surum; },
    ozetNesne: () => Object.fromEntries([...ozet.entries()].filter(([, v]) => v)) };
}
// Senkron anahtar/değer deposu (localStorage benzeri) — testlerde "tarayıcı kapanıp açıldı" için paylaşılabilir
export function bellekDepo(m = new Map()) { return { oku: (k) => m.has(k) ? m.get(k) : null, yaz: (k, v) => { m.set(k, v); }, harita: m }; }
