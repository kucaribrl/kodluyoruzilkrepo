// Test 59 — v192 GÜVENİLİR SUNUCU KİPİ YARIŞI (emülatör 40j J3'ün kök nedeni). Tarayıcı / Firebase gerekmez; CI'da çalışır.
// Sunucu kipinde (adaptör yerelTelafi: false) motor, gönderilmekte olan işlemin farkını gelen sunucu değerine ekler ("telafi").
// Hata: sunucu işlemi kaydedip dinleyici yeni değeri HTTP yanıtından ÖNCE getirirse fark İKİNCİ kez eklenir (stok 6 → sayım 2 → yerelde −2);
// onaydan sonra da düzeltilmez. Ayrıca onaydan sonra gelen ESKİ anlık görüntü yerel değeri geri götürür.
// Bu test yarışları ZAMANLA değil, olay SIRASIYLA kurar (deterministik) ve 400 rastgele sırada tekrarlar. Bekleme süresine dayanmaz.
// Y1 yansıma onaydan önce (son = bizim işlem) · Y2 onaydan sonra eski görüntü · Y3 başka cihaz bizden sonra yazdı, yansıma onaydan önce (belirsiz)
// Y4 uçuştaki işlemin yansıması gelirken arkada gönderilmemiş işlem var · Y5 400 rastgele sıra: her olaydan sonra yerel = sunucu + gönderilmemiş farklar
import { motorOlustur } from '../js/bulut2/motor.mjs';
import { bellekDepo } from '../js/bulut2/bellek-sunucu.mjs';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const ALANLAR = { listeler: ['cariler'], skalerler: [] };
const K = 'c|9001|bakiye';
const bosAkis = () => new Promise(r => setTimeout(r, 0));

/* Firestore'un özet belgesini taklit eder: değer + son işlem kimliği + sunucu zamanı (her yazımda artar). Olaylar ELLE yayınlanır. */
function kur() {
  const S = { ozet: new Map(), saat: 1000, cb: null, kanca: {}, gonderilen: [] };
  S.yaz = (id, etki) => { const z = ++S.saat; for (const [k, d] of Object.entries(etki)) { const e = S.ozet.get(k) || { v: 0 }; S.ozet.set(k, { v: e.v + d, son: id, z }); } };
  S.goruntu = (k = K) => { const e = S.ozet.get(k) || { v: 0, son: null, z: null }; return { ozet: [{ k, v: e.v, son: e.son, z: e.z }], kayit: [], skaler: [] }; };
  S.yayinla = (g) => { if (S.cb) S.cb(g); };
  const adaptor = { tur: 'yaris', yerelTelafi: false,
    async uygula(op) { S.gonderilen.push(op.id); if (S.kanca.once) await S.kanca.once(op); S.yaz(op.id, op.etki); if (S.kanca.sonra) await S.kanca.sonra(op); return { sonuc: 'tamam' }; },
    dinle(al, cb) { S.cb = cb; return () => { S.cb = null; }; }, bosMu: async () => true, yazimlariBekle: async () => {}, varMi: async () => false,
    async yenidenOku(op) { const p = { ozet: [], kayit: [], skaler: [] }; for (const k of op.anahtarlar) p.ozet.push(S.goruntu(k).ozet[0]); return p; },
    islemleriOku: async () => [], ozetOku: async () => Object.fromEntries([...S.ozet].map(([k, e]) => [k, e.v])) };
  const db = { cariler: [{ id: 9001, ad: 'Sentetik Müşteri', tip: 'musteri', bakiye: 100 }] };
  const m = motorOlustur({ adaptor, depo: bellekDepo(), cihaz: 'Y', kul: 'uid-Y', alanlar: ALANLAR, dbAl: () => db });
  return { S, db, m, yerel: () => Math.round(db.cariler[0].bakiye * 100), sunucu: () => (S.ozet.get(K) || { v: 0 }).v };
}
async function hazir() { const x = kur(); await x.m.baslat({ mod: 'yukle' }); for (let i = 0; i < 20 && x.m.durum().bekleyen; i++) await bosAkis(); return x; }
const bitir = async (x) => { for (let i = 0; i < 200 && x.m.durum().bekleyen; i++) await bosAkis(); for (let i = 0; i < 5; i++) await bosAkis(); };
const degistir = (x, tl) => { x.db.cariler[0].bakiye = Math.round((x.db.cariler[0].bakiye + tl) * 100) / 100; return x.m.yakala('değişiklik ' + tl); };

// ---------- Y1 yansıma onaydan ÖNCE (J3: sayım işlemi gönderilirken sunucu kaydetti, dinleyici yeni değeri getirdi) ----------
{ const x = await hazir(); let ani = null;
  x.S.kanca.sonra = async () => { x.S.yayinla(x.S.goruntu()); ani = x.yerel(); };
  degistir(x, -40); await bitir(x);
  T('Y1 sunucu kipi: işlemin kendi yansıması (son = işlem kimliği) HTTP onayından önce geldi → fark İKİNCİ kez eklenmedi (100 − 40 = 60; eskiden 20)', ani === 6000 && x.yerel() === 6000 && x.sunucu() === 6000, { ani, yerel: x.yerel(), sunucu: x.sunucu() }); }

// ---------- Y2 onaydan SONRA eski anlık görüntü (işlemden önceki değer, daha eski sunucu zamanı) ----------
{ const x = await hazir(); let eski = null;
  x.S.kanca.once = async () => { eski = x.S.goruntu(); };
  degistir(x, -40); await bitir(x); x.S.yayinla(eski); await bitir(x);
  T('Y2 onaydan sonra gelen ESKİ görüntü (daha eski sunucu zamanı) yerel değeri geri götürmedi: 60 kaldı (eskiden 100)', x.yerel() === 6000, { yerel: x.yerel(), sunucu: x.sunucu() }); }

// ---------- Y3 başka cihaz BİZDEN SONRA yazdı; yansıması bizim onayımızdan önce geldi (son = başka işlem → içerip içermediği belirsiz) ----------
{ const x = await hazir();
  x.S.kanca.sonra = async () => { x.S.yaz('baska-cihaz-1', { [K]: 1000 }); x.S.yayinla(x.S.goruntu()); };
  degistir(x, -40); await bitir(x);
  T('Y3 belirsiz yansıma (başka cihazın işlemi bizimkini de içeriyor) → onaydan sonra sunucudan kesin değer okundu: yerel = sunucu = 70 (eskiden 30 kalıyordu)', x.yerel() === 7000 && x.sunucu() === 7000, { yerel: x.yerel(), sunucu: x.sunucu() }); }

// ---------- Y4 uçuştaki işlemin yansıması gelirken arkada GÖNDERİLMEMİŞ ikinci işlem var ----------
{ const x = await hazir(); let ani = null, ilk = true;
  x.S.kanca.sonra = async (op) => { if (!ilk) return; ilk = false; degistir(x, -10); x.S.yayinla(x.S.goruntu()); ani = x.yerel(); };
  degistir(x, -40); await bitir(x);
  T('Y4 birinci işlemin yansıması geldi, ikincisi henüz gönderilmedi → yerel = sunucu (60) + bekleyen (−10) = 50 (eskiden 10); ikisi bitince 50', ani === 5000 && x.yerel() === 5000 && x.sunucu() === 5000, { ani, yerel: x.yerel(), sunucu: x.sunucu() }); }

// ---------- Y5 400 rastgele sıra: yerel değişiklik, başka cihaz yazımı, yansımanın onaydan önce / sonra gelmesi, eski görüntünün geç gelmesi ----------
{ let tohum = 192; const rnd = () => { tohum = (tohum * 1103515245 + 12345) % 2147483648; return tohum / 2147483648; };
  const ihlal = []; let tur = 0;
  for (; tur < 400; tur++) { const x = await hazir(); const eskiler = []; let baska = 0;
    const kontrol = (an) => { /* onaylanmamış işlem yoksa yerel tam olarak sunucuya eşit olmalı */ if (!x.m.durum().bekleyen && x.yerel() !== x.sunucu()) ihlal.push({ tur, an, yerel: x.yerel(), sunucu: x.sunucu() }); };
    x.S.kanca.once = async () => { eskiler.push(x.S.goruntu()); if (rnd() < 0.3) { x.S.yaz('dis-' + tur + '-' + (++baska), { [K]: Math.round(rnd() * 900) - 450 }); if (rnd() < 0.5) x.S.yayinla(x.S.goruntu()); } };
    x.S.kanca.sonra = async () => { const r = rnd(); if (r < 0.4) x.S.yayinla(x.S.goruntu()); else if (r < 0.55) { x.S.yaz('dis-' + tur + '-' + (++baska), { [K]: 300 }); x.S.yayinla(x.S.goruntu()); } if (rnd() < 0.3) await bosAkis(); };
    const n = 1 + Math.floor(rnd() * 4); for (let i = 0; i < n; i++) { degistir(x, Math.round(rnd() * 80) - 40); if (rnd() < 0.5) await bosAkis(); }
    await bitir(x); kontrol('bitti');
    for (const e of eskiler.sort(() => rnd() - 0.5)) if (rnd() < 0.6) { x.S.yayinla(e); await bosAkis(); kontrol('eski görüntü geldi'); }
    if (ihlal.length > 5) break; }
  T(`Y5 ${tur} rastgele sıralamada (yansıma onaydan önce / sonra, başka cihaz yazımı, gecikmiş eski görüntü): işlem bitince ve her eski görüntüden sonra yerel = sunucu`, ihlal.length === 0, ihlal.slice(0, 5)); }

console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
