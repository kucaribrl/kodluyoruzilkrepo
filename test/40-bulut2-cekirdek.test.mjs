// Test 40 — BULUT 2 çekirdek + motor (bellek sunucusu ile; tarayıcı/Firebase gerekmez, CI'da çalışır)
// Eski mimarinin ölçülen hataları (test/emulator/39d) yeni mimaride REGRESYON olarak sınanır:
//   S2b dinleyici geri yazması + domenler arası tutarsızlık · S2c çevrimdışı eski belgenin üzerine yazması · S2e iki cihaz çakışmasında bakiye kaybı
// Ayrıca: idempotency (aynı işlem birden çok gönderim), tarayıcı kapanıp açılma, kısmi başarısızlık, eşzamanlı satış/transfer,
// büyük veri (binlerce ürün/hareket), hareket ↔ bakiye doğrulaması, büyük kayıt reddi, kimliksiz kayıt bildirimi.
import { motorOlustur } from '../js/bulut2/motor.mjs';
import { bellekSunucu, bellekDepo } from '../js/bulut2/bellek-sunucu.mjs';
import { ozetCikar, ozetUygula, anahtarCoz, kayitTemizle, kayitBirlestir, fark, goruntu, artimliFark, bosTaban, tabanaIsle, dogrula, islemlereBol, islemDogrula, parca, PARCA_SINIRI } from '../js/bulut2/cekirdek.mjs';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 600) : '')); } };
const bekle = (ms = 0) => new Promise(r => setTimeout(r, ms));
const sakin = async () => { for (let i = 0; i < 5; i++) await bekle(0); };
const ALANLAR = { listeler: ['cariler', 'hesaplar', 'hareketler', 'urunler', 'satislar', 'transferler', 'hammadde'], skalerler: ['firma', 'kurUSD'] };

// ---- sentetik işletme verisi (gerçek veri DEĞİL) ----
function veri() { return { firma: 'Sentetik', kurUSD: 40,
  cariler: [{ id: 9001, ad: 'Müşteri A', tip: 'musteri', bakiye: 500 }, { id: 9002, ad: 'Müşteri B', tip: 'musteri', bakiye: 300 }],
  hesaplar: [{ id: 9101, ad: 'Nakit', tur: 'nakit', lokId: 'L1', bakiye: 1000 }],
  hareketler: [], satislar: [], transferler: [], hammadde: [{ id: 7001, ad: 'Kumaş', stok: 120.5 }],
  urunler: [{ id: 9201, ad: 'Gömlek', renkler: [{ ad: 'Siyah', rid: 'r_s', stok: 10, loklar: { L1: 10, L2: 0 } }, { ad: 'Beyaz/Gri', rid: 'r_b', stok: 4, loklar: { L1: 4 } }] }] }; }
let seq = 0;
// Uygulamanın yaptığı gibi: veriyi değiştir → save() (burada: motor.yakala)
const islem = {
  tahsilat(db, cid, t) { const c = db.cariler.find(x => x.id === cid); const h = db.hesaplar[0]; c.bakiye -= t; h.bakiye += t; db.hareketler.push({ id: 'hr' + (++seq) + '-' + Math.random().toString(36).slice(2, 6), cariId: cid, tip: 'tahsilat', tutar: t, hesapId: h.id, yon: 'in' }); },
  satis(db, lok, rid, adet, cid) { const u = db.urunler[0], r = u.renkler.find(x => x.rid === rid); r.loklar[lok] = (r.loklar[lok] || 0) - adet; const c = db.cariler.find(x => x.id === cid); c.bakiye += adet * 100;
    db.satislar.push({ id: 's' + (++seq) + '-' + Math.random().toString(36).slice(2, 6), mid: cid, lokId: lok, kalemler: [{ rid, mik: adet, fiyat: 100 }], tutar: adet * 100 }); },
  transfer(db, rid, adet, kaynak, hedef) { const r = db.urunler[0].renkler.find(x => x.rid === rid); r.loklar[kaynak] -= adet; r.loklar[hedef] = (r.loklar[hedef] || 0) + adet;
    db.transferler.push({ id: 't' + (++seq), kaynak, hedef, kalemler: [{ rid, adet }], durum: 'teslim' }); },
};
function cihaz(sunucu, ad, { depo = bellekDepo(), db = veri(), adaptor } = {}) {
  const ctx = { db, ad, depo, adaptor: adaptor || sunucu.istemci(), uygulanan: 0 };
  ctx.m = motorOlustur({ adaptor: ctx.adaptor, depo, cihaz: ad, kul: 'uid-' + ad, alanlar: ALANLAR, dbAl: () => ctx.db, kancalar: { uygulandi: () => { ctx.uygulanan++; } } });
  return ctx; }
const bak = (db, id) => db.cariler.find(x => x.id === id)?.bakiye;
const kasa = (db) => db.hesaplar[0]?.bakiye;
const sOzet = (s, k) => s.ozet.get(k) || 0;

// ================= 1) saf çekirdek =================
{ const db = veri(); const o = ozetCikar(db);
  T('C1 özet: para kuruş, stok 1/1000 tamsayı; varyant kimliği rid, "/" içeren adlar güvenli kodlanır', o['c|9001|bakiye'] === 50000 && o['h|9101|bakiye'] === 100000 && o['u|9201|r%3Ar_s|L1'] === 10000 && o['m|7001|-|-'] === 120500 && Object.values(o).every(Number.isInteger), o);
  T('C1 sıfır özet yazılmaz (u|…|L2=0 yok)', !('u|9201|r%3Ar_s|L2' in o));
  const a = anahtarCoz('u|9201|r%3Ar_s|L1'); T('C2 anahtar çözülür', a && a.L === 'urunler' && a.id === '9201' && a.varyant === 'r:r_s' && a.lok === 'L1', a);
  const k = kayitTemizle('urunler', db.urunler[0]); T('C3 kayıt belgesine sayaç alanı (stok/loklar) girmez', !('stok' in k.renkler[0]) && !('loklar' in k.renkler[0]) && k.renkler[0].rid === 'r_s');
  const kc = kayitTemizle('cariler', db.cariler[0]); T('C3 cari kaydına bakiye girmez', !('bakiye' in kc) && kc.ad === 'Müşteri A');
  const b = kayitBirlestir('cariler', { id: 9001, ad: 'eski', bakiye: 777 }, { id: 9001, ad: 'yeni ad' }); T('C4 gelen kayıt yerel sayacı korur (ad değişir, bakiye özetten gelir)', b.ad === 'yeni ad' && b.bakiye === 777);
  const d2 = veri(); T('C5 özet geri uygulanır (para ve stok)', ozetUygula(d2, 'c|9001|bakiye', 12345) && d2.cariler[0].bakiye === 123.45 && ozetUygula(d2, 'u|9201|r%3Ar_b|L2', 7000) && d2.urunler[0].renkler[1].loklar.L2 === 7);
  T('C5 kaydı olmayan özet uygulanmaz (bekletilir)', ozetUygula(d2, 'c|99999|bakiye', 100) === false);
  const t = bosTaban(); const g = goruntu(db, ALANLAR); const f = fark(t, g); tabanaIsle(t, f); const f2 = fark(t, goruntu(db, ALANLAR));
  T('C6 fark tabana işlenince ikinci fark BOŞ (aynı değişiklik iki kez işlem olmaz)', !f.bos && f2.bos);
  db.cariler[0].bakiye -= 50; db.hesaplar[0].bakiye += 50; const f3 = fark(t, goruntu(db, ALANLAR));
  T('C7 tahsilat farkı: cari −5000, kasa +5000 tek farkta; kayıt değişmedi', f3.etki['c|9001|bakiye'] === -5000 && f3.etki['h|9101|bakiye'] === 5000 && Object.keys(f3.etki).length === 2 && f3.kayitlar.length === 0, f3);
  const buyuk = { etki: {}, kayitlar: Array.from({ length: 1000 }, (_, i) => ({ L: 'hareketler', id: 'h' + i, j: '{}', h: 'x' })), skalerler: [] };
  const ops = islemlereBol(buyuk, { id: 'i-x', kul: 'u', cihaz: 'c' });
  T('C8 büyük fark parçalanır: her parça ≤ ' + PARCA_SINIRI + ' yazım, kimlikler kalıcı ve benzersiz', ops.length === 3 && ops.every(x => x.kayitlar.length <= PARCA_SINIRI) && new Set(ops.map(x => x.id)).size === 3 && ops[0].id === 'i-x-p1');
  const kotu = islemlereBol({ etki: { 'c|1|bakiye': 1.5 }, kayitlar: [{ L: 'urunler', id: 1, j: 'x'.repeat(950000) }], skalerler: [] }, { id: 'i-k', kul: 'u', cihaz: 'c' })[0];
  const h = islemDogrula(kotu); T('C9 doğrulama: tamsayı olmayan fark ve 1 MiB sınırını aşan kayıt yakalanır', h.some(x => x.includes('geçersiz fark')) && h.some(x => x.includes('çok büyük')), h);
  const dg = dogrula([{ id: 'a', etki: { k: 5 } }, { id: 'b', etki: { k: -2 } }, { id: 'a', etki: { k: 5 } }], { k: 3 });
  T('C10 doğrulama: hareket toplamı = özet; aynı kimlik ikinci kez SAYILMAZ ama bildirilir', dg.sorun.length === 0 && dg.ciftIslem === 1, dg);
  T('C11 parça kodlama: "." ve "|" anahtarı bozmaz', parca('a.b|c') === 'a%2Eb%7Cc');
}

// ================= 2) iki cihaz — S2b / S2c / S2e regresyonları =================
async function ikiCihaz() { const s = bellekSunucu(); const A = cihaz(s, 'A'); await A.m.baslat(); await sakin();
  const B = cihaz(s, 'B', { db: { cariler: [], hesaplar: [], hareketler: [], urunler: [], satislar: [], transferler: [], hammadde: [] } }); await B.m.baslat(); await sakin(); return { s, A, B }; }
{ const { s, A, B } = await ikiCihaz();
  T('D0 ilk cihaz yükler, ikinci cihaz KATILIR ve aynı veriyi alır (özet + kayıt)', s.islemler.size >= 1 && bak(B.db, 9001) === 500 && kasa(B.db) === 1000 && B.db.urunler[0].renkler[0].loklar.L1 === 10, { b: B.db.cariler, s: s.ozetNesne() });
  // S2b: A'da tahsilat (cari + kasa + hareket) — B aynı anda cari 9002'yi değiştirir
  const n0 = s.islemler.size; islem.tahsilat(A.db, 9001, 50); const idA = A.m.yakala('tahsilat');
  B.db.cariler.find(x => x.id === 9002).ad = 'B yeni ad'; B.db.cariler.find(x => x.id === 9002).bakiye = 777; B.m.yakala('cari düzelt'); await sakin();
  const opA = s.islemler.get(idA[0]);
  T('S2b-1 tahsilat TEK atomik işlem: cari −50, kasa +50 ve hareket kaydı aynı işlemde', opA && opA.etki['c|9001|bakiye'] === -5000 && opA.etki['h|9101|bakiye'] === 5000 && [...s.kayit.values()].some(x => x.L === 'hareketler'), opA);
  T('S2b-2 sunucuda cari ve kasa TUTARLI: 9001=450, kasa=1050, 9002=777 (B\'nin değişikliği de korundu)', sOzet(s, 'c|9001|bakiye') === 45000 && sOzet(s, 'h|9101|bakiye') === 105000 && sOzet(s, 'c|9002|bakiye') === 77700);
  T('S2b-3 dinleyici GERİ YAZMAZ: gelen veriden sonra yeni işlem yok (2 işlem: A tahsilat + B düzeltme)', s.islemler.size === n0 + 2, s.islemler.size - n0);
  T('S2b-4 iki cihaz aynı görünüme ulaştı', bak(A.db, 9002) === 777 && bak(B.db, 9001) === 450 && kasa(B.db) === 1050 && A.db.cariler.find(x => x.id === 9002).ad === 'B yeni ad' && B.db.hareketler.length === 1);
  const say = s.islemler.size; A.m.gelen({ ozet: [{ k: 'c|9001|bakiye', v: 45000 }], kayit: [], skaler: [] }); await sakin();
  T('S2b-5 aynı yankı tekrar gelse de yazım üretmez', s.islemler.size === say);
}
{ // S2c: A çevrimdışıyken tahsilat yapar; bu arada B aynı cariye (9002) yazar; A bağlanınca B'nin değişikliği SİLİNMEZ
  const { s, A, B } = await ikiCihaz(); A.adaptor.agKes();
  islem.tahsilat(A.db, 9001, 50); A.m.yakala('çevrimdışı tahsilat');
  B.db.cariler.find(x => x.id === 9002).bakiye = 777; B.m.yakala('B düzeltme'); await sakin();
  T('S2c-1 A çevrimdışı: işlem kuyrukta bekliyor, sunucuda yok', A.m.durum().bekleyen === 1 && sOzet(s, 'c|9001|bakiye') === 50000);
  A.adaptor.agAc(); await sakin(); await bekle(5);
  T('S2c-2 A bağlanınca B\'nin değişikliği KORUNDU (9002=777) ve A\'nınki uygulandı (9001=450, kasa 1050)', sOzet(s, 'c|9002|bakiye') === 77700 && sOzet(s, 'c|9001|bakiye') === 45000 && sOzet(s, 'h|9101|bakiye') === 105000, s.ozetNesne());
  T('S2c-3 iki cihaz da doğru değerde birleşti, A\'nın kuyruğu boş', bak(A.db, 9002) === 777 && bak(B.db, 9001) === 450 && A.m.durum().bekleyen === 0);
}
{ // S2e: B çevrimdışıyken A 9001'den 100, B 9002'den 50 tahsil eder; B bağlanır → doğrusu 9001=400 9002=250 kasa=1150
  const { s, A, B } = await ikiCihaz(); B.adaptor.agKes();
  islem.tahsilat(A.db, 9001, 100); A.m.yakala('A tahsilat'); await sakin();
  islem.tahsilat(B.db, 9002, 50); B.m.yakala('B tahsilat'); await sakin();
  B.adaptor.agAc(); await sakin(); await bekle(5);
  T('S2e-1 sunucu: 9001=400, 9002=250, kasa=1150 (eski mimaride 9001=500 / kasa=1050 ölçülmüştü)', sOzet(s, 'c|9001|bakiye') === 40000 && sOzet(s, 'c|9002|bakiye') === 25000 && sOzet(s, 'h|9101|bakiye') === 115000, s.ozetNesne());
  T('S2e-2 iki hareket kaydı da var ve iki cihaz aynı DOĞRU değerde', [...s.kayit.values()].filter(x => x.L === 'hareketler' && x.j).length === 2 && bak(A.db, 9001) === 400 && bak(B.db, 9001) === 400 && kasa(A.db) === 1150 && kasa(B.db) === 1150 && A.db.hareketler.length === 2 && B.db.hareketler.length === 2);
  const dg = dogrula(await A.adaptor.islemleriOku(), s.ozetNesne());
  T('S2e-3 hareketlerden yeniden hesaplanan bakiyeler özetle BİREBİR aynı', dg.tamam, dg);
}

// ================= 3) idempotency, yeniden açılış, kısmi hata =================
{ const s = bellekSunucu(); const A = cihaz(s, 'A'); await A.m.baslat(); await sakin();
  islem.tahsilat(A.db, 9001, 10); const [id] = A.m.yakala('t'); const ilk = JSON.parse(JSON.stringify(A.m._ic.kuyruk.find(x => x.id === id))); await sakin(); const op = A.m._ic.kuyruk.find(x => x.id === id) || null;
  /* v188: yeniden gönderim = AYNI içerik (aynı kimliğe FARKLI içerik bir kimlik çakışmasıdır → test 51 I5) */
  const kopya = JSON.parse(JSON.stringify(ilk));
  const r2 = await A.adaptor.uygula(kopya); const r3 = await A.adaptor.uygula(kopya);
  T('I1 aynı işlem 3 kez gönderildi: sunucuda BİR kez uygulandı, tekrarlar "zaten" döndü', op === null && r2.sonuc === 'zaten' && r3.sonuc === 'zaten' && sOzet(s, 'c|9001|bakiye') === 49000, { r2, r3, v: sOzet(s, 'c|9001|bakiye') });
}
{ // Tarayıcı kapanıp açılıyor: işlem kuyrukta (çevrimdışı), SDK'nın bellekteki kuyruğu kayboldu; yeni oturum kalıcı kuyruktan yeniden gönderir
  const s = bellekSunucu(); const depo = bellekDepo(); const A = cihaz(s, 'A', { depo }); await A.m.baslat(); await sakin();
  A.adaptor.agKes(); islem.tahsilat(A.db, 9001, 25); A.m.yakala('kapanmadan önce'); A.adaptor.kuyruguUnut(); A.adaptor.kapat();
  const dbKalici = JSON.parse(JSON.stringify(A.db));
  const A2 = cihaz(s, 'A', { depo, db: dbKalici }); const st = await A2.m.baslat(); await sakin(); await bekle(5);
  T('R1 yeniden açılış: taban kalıcı ("devam"), kuyruktaki işlem gönderildi (9001=475, kasa=1025), kuyruk boş', st.mod === 'otomatik' && sOzet(s, 'c|9001|bakiye') === 47500 && sOzet(s, 'h|9101|bakiye') === 102500 && A2.m.durum().bekleyen === 0, { o: s.ozetNesne(), d: A2.m.durum() });
  // Aynı işlem hem SDK kuyruğunda hem kalıcı kuyrukta kalmışsa (çift gönderim) yine bir kez uygulanır
  const s2 = bellekSunucu(); const depo2 = bellekDepo(); const C = cihaz(s2, 'C', { depo: depo2 }); await C.m.baslat(); await sakin();
  C.adaptor.agKes(); islem.tahsilat(C.db, 9001, 30); C.m.yakala('çift'); const db2 = JSON.parse(JSON.stringify(C.db));
  const C2 = cihaz(s2, 'C', { depo: depo2, db: db2 }); C2.adaptor.agKes(); await C2.m.baslat(); C.adaptor.agAc(); C2.adaptor.agAc(); await sakin(); await bekle(5);
  T('R2 eski oturumun SDK kuyruğu + yeni oturumun yeniden gönderimi: işlem BİR kez uygulandı (9001=470)', sOzet(s2, 'c|9001|bakiye') === 47000 && s2.islemler.size === 2, { v: sOzet(s2, 'c|9001|bakiye'), n: s2.islemler.size });
}
{ // Kısmi başarısızlık: bir işlem reddedilir, diğeri uygulanır; reddedilen görünür, sessizce kaybolmaz; yeniden deneme mümkün
  const s = bellekSunucu(); const A = cihaz(s, 'A'); await A.m.baslat(); await sakin();
  let reddet = true; s.hataEkle((op) => reddet && op.aciklama === 'reddedilecek' ? { hata: 'permission-denied', mesaj: 'sentetik red' } : null);
  islem.tahsilat(A.db, 9001, 40); A.m.yakala('reddedilecek'); await sakin();
  islem.tahsilat(A.db, 9002, 20); A.m.yakala('geçecek'); await sakin();
  const d = A.m.durum();
  T('K1 biri reddedildi biri uygulandı: sunucuda yalnız 9002 değişti; kasa yalnız +20', sOzet(s, 'c|9001|bakiye') === 50000 && sOzet(s, 'c|9002|bakiye') === 28000 && sOzet(s, 'h|9101|bakiye') === 102000, s.ozetNesne());
  T('K1 reddedilen işlem durum ekranında AÇIKÇA görünür (hata nedeniyle)', d.reddedilen === 1 && d.kuyruk.some(x => x.durum === 'reddedildi' && /sentetik red/.test(x.hata)), d);
  reddet = false; A.m.yenidenDene(); await sakin();
  T('K2 neden giderilince "yeniden dene" ile uygulandı, bir kez (9001=460, kasa=1060)', sOzet(s, 'c|9001|bakiye') === 46000 && sOzet(s, 'h|9101|bakiye') === 106000 && A.m.durum().reddedilen === 0, s.ozetNesne());
  const st0 = sOzet(s, 'u|9201|r%3Ar_s|L1'); A.db.urunler[0].foto = 'data:image/jpeg;base64,' + 'A'.repeat(950000); A.db.urunler[0].renkler[0].loklar.L1 -= 1; A.m.yakala('büyük foto + stok'); await sakin();
  const d2 = A.m.durum(), uSun = s.kayit.get('urunler\u00009201');
  T('K3 1 MiB sınırını aşan kayıt BEKLETİLİR (durumda görünür), aynı işlemdeki stok farkı GİDER', d2.hatali === 0 && d2.buyukKayit['urunler/9201'] > 900000 && sOzet(s, 'u|9201|r%3Ar_s|L1') === st0 - 1000 && !/AAAA/.test(uSun.j), { d2: d2.buyukKayit, st0, st: sOzet(s, 'u|9201|r%3Ar_s|L1') });
  A.db.urunler[0].foto = 'https://ornek.test/foto.jpg'; A.m.yakala('foto bağlantıya çevrildi'); await sakin();
  T('K3 kayıt küçülünce (fotoğraf bağlantı olunca) kendiliğinden gönderilir, bekleyen büyük kayıt kalmaz', /ornek\.test\/foto\.jpg/.test(s.kayit.get('urunler\u00009201').j) && !Object.keys(A.m.durum().buyukKayit).length);
  A.db.hareketler.push({ ad: 'kimliksiz' }); A.m.yakala('kimliksiz'); T('K4 kimliksiz kayıt gönderilmez ve sayılır', A.m.durum().kimliksiz.hareketler === 1);
}

// ================= 4) stok: eşzamanlı satış ve transfer =================
{ const { s, A, B } = await ikiCihaz(); B.adaptor.agKes();
  islem.satis(A.db, 'L1', 'r_s', 3, 9001); A.m.yakala('A satış'); islem.satis(B.db, 'L1', 'r_s', 4, 9002); B.m.yakala('B satış'); B.adaptor.agAc(); await sakin(); await bekle(5);
  T('ST1 iki mağaza aynı stoktan eşzamanlı sattı: L1 siyah = 10 − 3 − 4 = 3 (sunucu + iki cihaz)', sOzet(s, 'u|9201|r%3Ar_s|L1') === 3000 && A.db.urunler[0].renkler[0].loklar.L1 === 3 && B.db.urunler[0].renkler[0].loklar.L1 === 3, s.ozetNesne());
  T('ST1 iki satış kaydı da korundu, cari etkileri doğru (9001=800, 9002=700)', A.db.satislar.length === 2 && B.db.satislar.length === 2 && bak(A.db, 9001) === 800 && bak(B.db, 9002) === 700);
  A.adaptor.agKes(); islem.transfer(A.db, 'r_s', 2, 'L1', 'L2'); A.m.yakala('transfer'); islem.satis(B.db, 'L1', 'r_s', 1, 9001); B.m.yakala('satış'); A.adaptor.agAc(); await sakin(); await bekle(5);
  T('ST2 eşzamanlı transfer (L1→L2, 2) ve satış (L1, 1): L1=0, L2=2; toplam stok korunur', sOzet(s, 'u|9201|r%3Ar_s|L1') === 0 && sOzet(s, 'u|9201|r%3Ar_s|L2') === 2000 && A.db.urunler[0].renkler[0].loklar.L1 === 0 && B.db.urunler[0].renkler[0].loklar.L2 === 2, s.ozetNesne());
  const dg = dogrula(await A.adaptor.islemleriOku(), s.ozetNesne()); T('ST3 stok ve bakiye özetleri hareketlerden doğrulanır', dg.tamam, dg);
  s.ozet.set('c|9001|bakiye', s.ozet.get('c|9001|bakiye') + 123); const dg2 = dogrula(await A.adaptor.islemleriOku(), s.ozetNesne());
  T('ST4 işlemsiz (kurcalanmış) özet doğrulamada YAKALANIR', !dg2.tamam && dg2.sorun.length === 1 && dg2.sorun[0].fark === 123, dg2);
}

// ================= 5) büyük veri =================
{ const s = bellekSunucu(); const db = veri(); db.urunler = []; db.hareketler = [];
  for (let i = 0; i < 3000; i++) db.urunler.push({ id: 10000 + i, ad: 'Ürün ' + i, renkler: [{ ad: 'R1', rid: 'r' + i + 'a', loklar: { L1: 5, L2: 3 } }, { ad: 'R2', rid: 'r' + i + 'b', loklar: { L1: 1 } }] });
  for (let i = 0; i < 12000; i++) db.hareketler.push({ id: 'h' + i, cariId: 9001 + (i % 2), tip: 'tahsilat', tutar: 1 });
  const A = cihaz(s, 'A', { db }); const t0 = Date.now(); await A.m.baslat(); await sakin(); await bekle(10); const t1 = Date.now() - t0;
  const parcalar = s.islemler.size;
  T(`B1 ilk yükleme 3000 ürün + 12000 hareket + 9000 stok özeti: ${parcalar} parçaya bölündü, her parça ≤ ${PARCA_SINIRI} yazım (${t1} ms)`, parcalar >= 60 && [...s.islemler.values()].every(x => x.anahtarlar.length <= PARCA_SINIRI) && s.kayit.size === 3000 + 12000 + 4 && s.ozet.size >= 9000, { parcalar, k: s.kayit.size, o: s.ozet.size });
  const n0 = s.islemler.size; const t2 = Date.now(); db.urunler[1500].renkler[0].loklar.L1 -= 1; A.m.yakala('tek satış'); await sakin(); const t3 = Date.now() - t2; const son = [...s.islemler.values()].pop();
  T(`B2 büyük veride tek değişiklik = tek küçük işlem (1 özet farkı, 0 kayıt) (${t3} ms)`, s.islemler.size === n0 + 1 && son.anahtarlar.length === 1 && t3 < 3000, { n: s.islemler.size - n0, a: son.anahtarlar });
  const B = cihaz(s, 'B', { db: { cariler: [], hesaplar: [], hareketler: [], urunler: [], satislar: [], transferler: [], hammadde: [] } }); const t4 = Date.now(); await B.m.baslat(); await sakin(); await bekle(10); const t5 = Date.now() - t4;
  T(`B3 yeni cihaz binlerce kaydı alır ve stoklar doğru (${t5} ms)`, B.db.urunler.length === 3000 && B.db.hareketler.length === 12000 && B.db.urunler[1500].renkler[0].loklar.L1 === 4 && B.db.urunler[2999].renkler[1].loklar.L1 === 1 && B.m.durum().beklemedeOzet === 0, { u: B.db.urunler.length, h: B.db.hareketler.length, b: B.m.durum().beklemedeOzet });
  const dg = dogrula(await A.adaptor.islemleriOku(), s.ozetNesne()); T('B4 binlerce hareketle doğrulama tamam', dg.tamam && dg.anahtarSayisi >= 9000, { t: dg.tamam, n: dg.anahtarSayisi });
}

// ================= 5a) damga önbelleği: gelen değer kaydın damgasını değiştirmeden bakiyesini değiştirir =================
{ const s = bellekSunucu(); const yap = (ad, db) => { const C = cihaz(s, ad, { db }); C.m = motorOlustur({ adaptor: C.adaptor, depo: C.depo, cihaz: ad, kul: 'uid-' + ad, alanlar: ALANLAR, dbAl: () => C.db, degisimDamgasi: (L, r) => r._m }); return C; };
  const d0 = veri(); for (const L of ['cariler', 'hesaplar', 'urunler']) d0[L].forEach(r => { r._m = 1; });
  const A = yap('A', d0); await A.m.baslat(); await sakin(); const B = yap('B', { cariler: [], hesaplar: [], hareketler: [], urunler: [], satislar: [], transferler: [], hammadde: [] }); await B.m.baslat(); await sakin();
  B.db.cariler.forEach(r => { r._m = 1; }); B.db.hesaplar.forEach(r => { r._m = 1; }); B.m.yakala('önbelleği doldur'); await sakin();
  A.db.cariler[0].bakiye -= 100; A.db.cariler[0]._m = 2; A.db.hesaplar[0].bakiye += 100; A.db.hesaplar[0]._m = 2; A.m.yakala('A tahsilat'); await sakin();
  const n = s.islemler.size; B.db.cariler[1].bakiye += 30; B.db.cariler[1]._m = 2; B.m.yakala('B yalnız 9002'); await sakin();
  const son = [...s.islemler.values()].pop();
  T('C12 damga önbelleği: gelen bakiye (damga değişmeden) sonrası B\'nin işlemi YALNIZ kendi farkını taşır (hayalet fark yok)', s.islemler.size === n + 1 && Object.keys(son.etki).join() === 'c|9002|bakiye' && son.etki['c|9002|bakiye'] === 3000 && sOzet(s, 'c|9001|bakiye') === 40000, son.etki);
}

// ================= 5c) taban günlüğü: tam kopya YAZILMADAN çökme → değişiklik kaybolmaz, iki kez gönderilmez =================
{ const s = bellekSunucu(); const depo = bellekDepo(); const A = cihaz(s, 'A', { depo }); await A.m.baslat(); await sakin();
  const tamOnce = depo.oku('iq_b2_taban');
  islem.tahsilat(A.db, 9001, 15); A.m.yakala('günlükte'); await sakin();
  const tamSonra = depo.oku('iq_b2_taban'), gun = JSON.parse(depo.oku('iq_b2_gunluk') || '[]');
  A.adaptor.kapat(); const dbK = JSON.parse(JSON.stringify(A.db)); const n0 = s.islemler.size;
  const A2 = cihaz(s, 'A', { depo, db: dbK }); await A2.m.baslat(); await sakin(); A2.m.yakala('yeniden açılış sonrası'); await sakin();
  T('C13 tahsilattan sonra tam kopya (1+ MB olabilir) YAZILMADI, yalnız küçük günlük yazıldı', tamOnce === tamSonra && gun.length >= 1, { ayni: tamOnce === tamSonra, g: gun.length });
  T('C13 "çökme" sonrası yeni oturum tabanı günlükten kurdu: aynı değişiklik İKİNCİ KEZ gönderilmedi; bakiye bir kez düştü', s.islemler.size === n0 && sOzet(s, 'c|9001|bakiye') === 48500, { n: s.islemler.size - n0, v: sOzet(s, 'c|9001|bakiye') });
}

// ================= 5d) artımlı fark = tam tarama (büyük veride kayıt hızı) =================
{ let tohum = 7; const rnd = (n) => { tohum = (tohum * 1103515245 + 12345) % 2147483648; return tohum % n; };
  const db = veri(); let m = 1; const dam = (r) => { r._m = ++m; }; for (const L of ALANLAR.listeler) db[L].forEach(dam);
  for (let i = 0; i < 40; i++) { const c = { id: 8000 + i, ad: 'C' + i, bakiye: i * 3 }; dam(c); db.cariler.push(c); const u = { id: 9300 + i, ad: 'U' + i, renkler: [{ ad: 'R', rid: 'r' + i, stok: i, loklar: { L1: i, L2: 1 } }] }; dam(u); db.urunler.push(u); }
  const taban = bosTaban(); const ob = { damga: (L, r) => r._m, harita: new Map() }; const norm = (f) => JSON.stringify({ e: Object.entries(f.etki).sort(), k: f.kayitlar.map(x => x.L + '/' + x.id + '/' + x.h).sort(), s: f.skalerler.map(x => x.ad + x.h).sort() });
  let ayni = 0, farkli = null; const turler = [];
  for (let tur = 0; tur < 300; tur++) { const t = rnd(9); turler.push(t);
    if (t === 0) { const c = db.cariler[rnd(db.cariler.length)]; c.bakiye += rnd(500) - 250; dam(c); }
    else if (t === 1) { const u = db.urunler[rnd(db.urunler.length)]; const r = u.renkler[rnd(u.renkler.length)]; const lk = ['L1', 'L2', 'L3'][rnd(3)]; if (r.loklar) r.loklar[lk] = (r.loklar[lk] || 0) + rnd(9) - 4; else r.stok += 1; dam(u); }
    else if (t === 2) { const c = { id: 'n' + tur, ad: 'Yeni', bakiye: rnd(100) }; dam(c); db.cariler.push(c); }
    else if (t === 3 && db.cariler.length > 3) db.cariler.splice(rnd(db.cariler.length), 1);
    else if (t === 4 && db.urunler.length > 3) db.urunler.splice(rnd(db.urunler.length), 1);
    else if (t === 5) { const h = { id: 'hr' + tur, cariId: 9001, tutar: rnd(50) }; dam(h); db.hareketler.push(h); }
    else if (t === 6) { const u = db.urunler[rnd(db.urunler.length)]; u.renkler.push({ ad: 'Ek' + tur, rid: 'e' + tur, stok: 2 }); dam(u); }
    else if (t === 7) { db.kurUSD = 40 + rnd(5); }
    else { const u = db.urunler[rnd(db.urunler.length)]; delete u.renkler[0].loklar; u.renkler[0].stok = rnd(7); dam(u); }
    const tam = fark(taban, goruntu(db, ALANLAR)), art = artimliFark(db, ALANLAR, taban, ob);
    if (norm(tam) === norm(art)) ayni++; else if (!farkli) farkli = { tur, t, tam: norm(tam).slice(0, 300), art: norm(art).slice(0, 300) };
    tabanaIsle(taban, art); }   // motor gibi: yakalanan fark tabana işlenir (gönderim kuyrukta beklese bile)
  T('C14 artımlı fark 300 rastgele değişiklikte (bakiye, stok, lokasyon, yeni/silinen kayıt, renk ekleme, ayar) TAM TARAMA ile birebir aynı', ayni === 300 && !farkli, farkli);
  // tabanda olup veride hiç olmayan kayıt (ilk çalıştırma) ve damgasız kayıt
  const db2 = veri(); const t2 = bosTaban(); tabanaIsle(t2, fark(t2, goruntu(db2, ALANLAR))); db2.cariler.pop(); db2.urunler[0].renkler[0].loklar.L1 = 3;
  const a2 = artimliFark(db2, ALANLAR, t2, { damga: (L, r) => r._m, harita: new Map() }), f2 = fark(t2, goruntu(db2, ALANLAR));
  T('C14 ilk çalıştırma: silinmiş kayıt + damgasız değişiklik de tam tarama ile aynı', norm(a2) === norm(f2) && a2.etki['c|9002|bakiye'] === -30000, { a: norm(a2), f: norm(f2) });
  // veri toptan değişti (yedekten dönüş): kayıtlar AYNI damgayla ama yeni nesne ve farklı içerikle gelir → önbellek kullanılmamalı
  const ob3 = { damga: (L, r) => r._m, harita: new Map() }; const db3 = veri(); db3.cariler.forEach(r => { r._m = 5; }); const t3 = bosTaban(); tabanaIsle(t3, artimliFark(db3, ALANLAR, t3, ob3));
  const db3b = JSON.parse(JSON.stringify(db3)); db3b.cariler[0].bakiye = 777; db3b.cariler[1].not = 'geri yüklendi'; const a3 = artimliFark(db3b, ALANLAR, t3, ob3), f3 = fark(t3, goruntu(db3b, ALANLAR));
  T('C14 yedekten dönüş (aynı damga, yeni nesne): bakiye ve kayıt değişikliği kaçmaz, tam tarama ile aynı', norm(a3) === norm(f3) && a3.etki['c|9001|bakiye'] === 27700 && a3.kayitlar.length === 1, { a: norm(a3), f: norm(f3) });
}

// ================= 5e) artımlı yakalama ile iki cihaz rastgele işlemler → sunucu, iki cihaz ve hareket doğrulaması tutarlı =================
{ const s = bellekSunucu(); let m = 1; const yap = (ad, db) => { const C = cihaz(s, ad, { db }); C.m = motorOlustur({ adaptor: C.adaptor, depo: C.depo, cihaz: ad, kul: 'uid-' + ad, alanlar: ALANLAR, dbAl: () => C.db, degisimDamgasi: (L, r) => r._m }); return C; };
  const d0 = veri(); for (const L of ALANLAR.listeler) d0[L].forEach(r => { r._m = ++m; });
  const A = yap('A', d0); await A.m.baslat(); await sakin(); const B = yap('B', { cariler: [], hesaplar: [], hareketler: [], urunler: [], satislar: [], transferler: [], hammadde: [] }); await B.m.baslat(); await sakin();
  const damgala = (db) => { for (const L of ALANLAR.listeler) for (const r of db[L]) if (r && r._m == null) r._m = ++m; };
  let tohum = 3; const rnd = (n) => { tohum = (tohum * 1103515245 + 12345) % 2147483648; return tohum % n; };
  for (let i = 0; i < 60; i++) { const C = rnd(2) ? A : B; const cid = rnd(2) ? 9001 : 9002;
    if (rnd(2)) { islem.tahsilat(C.db, cid, 1 + rnd(9)); C.db.cariler.find(x => x.id === cid)._m = ++m; C.db.hesaplar[0]._m = ++m; }
    else { islem.satis(C.db, rnd(2) ? 'L1' : 'L2', 'r_s', 1, cid); C.db.urunler[0]._m = ++m; C.db.cariler.find(x => x.id === cid)._m = ++m; }
    damgala(C.db); C.m.yakala('rastgele ' + i); if (rnd(3) === 0) { await sakin(); await bekle(1); } }
  for (let i = 0; i < 4; i++) { await sakin(); await bekle(5); A.m.yakala('son'); B.m.yakala('son'); }
  const dg = dogrula(await A.adaptor.islemleriOku(), s.ozetNesne());
  const esit = ['cariler', 'hesaplar'].every(L => A.db[L].every(r => { const b = B.db[L].find(x => x.id === r.id); return b && b.bakiye === r.bakiye && Math.round(r.bakiye * 100) === sOzet(s, (L === 'cariler' ? 'c|' : 'h|') + r.id + '|bakiye'); }));
  const stok = A.db.urunler[0].renkler[0].loklar.L1 === B.db.urunler[0].renkler[0].loklar.L1 && Math.round(A.db.urunler[0].renkler[0].loklar.L1 * 1000) === sOzet(s, 'u|9201|r%3Ar_s|L1');
  T('C15 artımlı yakalamalı iki cihaz 60 rastgele tahsilat/satış: sunucu = A = B (bakiye, kasa, stok) ve işlem toplamı = özet', dg.tamam && esit && stok && A.m.durum().beklemedeOzet === 0, { dg: dg.tamam, esit, stok, a: A.db.cariler.map(x => x.bakiye), b: B.db.cariler.map(x => x.bakiye) });
}

// ================= 5f) güvenilir sunucu kipinde işlemler SIRAYLA gönderilir (önceki halle denetim ardışık değişiklikleri ters sırada görmesin) =================
{ const s = bellekSunucu(); const ic = s.istemci(); let ucus = 0, enCok = 0; const sira = [];
  const adaptor = { ...ic, yerelTelafi: false, uygula: async (op) => { ucus++; enCok = Math.max(enCok, ucus); sira.push(op.aciklama); await bekle(op.aciklama === 'ilk' ? 30 : 5); const r = await ic.uygula(op); ucus--; return r; } };
  const db = veri(); const m = motorOlustur({ adaptor, depo: bellekDepo(), cihaz: 'S', kul: 'uid-S', alanlar: ALANLAR, dbAl: () => db }); await m.baslat({ mod: 'yukle' }); await bekle(80); sira.length = 0; enCok = 0;
  for (const a of ['ilk', 'ikinci', 'ucuncu']) { db.cariler[0].bakiye += 1; m.yakala(a); }
  for (let i = 0; i < 40 && m.durum().bekleyen; i++) await bekle(20);
  const dis = await m.gonder({ id: 'dogrudan-1', grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: 'uid-S', cihaz: 'S', tarih: 1, aciklama: 'dogrudan', etki: { 'c|9002|bakiye': 100 }, anahtarlar: ['c|9002|bakiye'], kayitlar: [], skalerler: [], tur: 'genel' });
  T('C16 sunucu kipi: aynı anda en çok 1 işlem uçuşta, sıra korunur (ilk → ikinci → üçüncü); kuyruk dışı doğrudan gönderim de sonuç döner', enCok === 1 && sira.slice(0, 3).join() === 'ilk,ikinci,ucuncu' && dis && dis.sonuc === 'tamam' && sOzet(s, 'c|9001|bakiye') === 50300, { enCok, sira, dis, v: sOzet(s, 'c|9001|bakiye') });
}

// ================= 5b) ayar birleştirme kancası: sayaç geri gitmez =================
{ const s = bellekSunucu(); const max = (ad, y, g) => ad === 'kurUSD' && typeof y === 'number' ? Math.max(y, g) : g;
  const A = cihaz(s, 'A'); A.m = motorOlustur({ adaptor: A.adaptor, depo: A.depo, cihaz: 'A', kul: 'uid-A', alanlar: ALANLAR, dbAl: () => A.db, kancalar: { skalerBirlestir: max } }); await A.m.baslat(); await sakin();
  const B = cihaz(s, 'B', { db: { cariler: [], hesaplar: [], hareketler: [], urunler: [], satislar: [], transferler: [], hammadde: [] } }); await B.m.baslat(); await sakin();
  A.db.kurUSD = 50; A.m.yakala('A ileri'); await sakin(); A.adaptor.agKes(); A.db.kurUSD = 60; A.m.yakala('A çevrimdışı daha ileri');
  B.db.kurUSD = 55; B.m.yakala('B'); await sakin(); A.adaptor.agAc(); await sakin(); await bekle(5);
  T('SK1 alana özel birleşim (büyük olan kazanır): A yerel 60, buluttan 55 geldi → A 60 kalır ve 60 buluta gider; B de 60 alır', A.db.kurUSD === 60 && JSON.parse(s.ayar.get('kurUSD')) === 60 && B.db.kurUSD === 60, { a: A.db.kurUSD, s: s.ayar.get('kurUSD'), b: B.db.kurUSD });
}

// ================= 6) yetki (bellek sunucusunda izin denetimi kancası) =================
{ const s = bellekSunucu({ izin: (op) => op.kul === 'uid-M' && op.anahtarlar.some(k => k.startsWith('h|')) ? 'mağaza kasaya yazamaz' : null });
  const A = cihaz(s, 'A'); await A.m.baslat(); await sakin(); const M = cihaz(s, 'M', { db: { cariler: [], hesaplar: [], hareketler: [], urunler: [], satislar: [], transferler: [], hammadde: [] } }); await M.m.baslat(); await sakin();
  islem.tahsilat(M.db, 9001, 70); M.m.yakala('yetkisiz'); await sakin();
  T('Y1 yetkisiz işlem reddedildi: sunucuda HİÇBİR etki yok (atomik), cihazda reddedildi olarak görünür', sOzet(s, 'c|9001|bakiye') === 50000 && sOzet(s, 'h|9101|bakiye') === 100000 && M.m.durum().reddedilen === 1);
}
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
