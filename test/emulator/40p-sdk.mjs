// Test 40p — S bölümü: GERÇEK index.html + GERÇEK js/gunsonu-gecmis.mjs + gerçek Firebase SDK (10.12.0 compat) + GERÇEK kurallar (emülatör).
// 40p-gun-sonu-gecmis.mjs tarafından çağrılır (tek başına çalışmaz). Her "cihaz" ayrı tarayıcı bağlamıdır (ayrı yerel bellek, ayrı SDK örneği);
// cihaz saat dilimleri bilerek İstanbul DIŞINDA seçilir (gün sınırı cihaza bağlı olmamalı). Dış ağ kapalı; sentetik veri.
//  S1 ilk kayıt: sunucuda doğrulanmış (kimlik oturumdan, ad kullanıcı belgesinden — uygulamadaki ad değil —, zaman sunucudan), kopya + ✅ etiketi
//  S2 gerekçesiz değişiklik engellenir; gerekçeli değişiklik: eski / yeni değer geçmişte, beklenen + kur KAYITTAKİ (cihaz kuru değişse de)
//  S3 iki cihaz aynı anda: biri kabul, öbürü "çakışma" taslağı (değer kaybolmaz, sessiz ezme yok); çözüm güncel kayıt üzerine yeni sürüm
//  S4 çevrimdışı bugünkü değişiklik TASLAK (kesinleşmedi); bu arada öbür cihaz değiştirdi → bağlanınca eski sıralı yazım REDDEDİLİR (çakışma)
//  S5 geçmiş gün çevrimdışı kaydedilemez (değer ekranda kalır, taslak yok); çevrimiçi gerekçeli geç kayıt kabul
//  S6 kurcalanmış modül (sahte fark) / doğrudan SDK yazımı (sahte ad, cihaz zamanı) → sunucu REDDEDER, kayıt değişmez, uygulama kesinleşmiş göstermez
//  S7 kurallar yayınlanmamış (v201 kuralları) → kesinleşmiş gösterilmez, değer taslakta; kurallar gelince gönderilir
//  S8 v202 öncesi kayıt: doğrulanmamış başlangıç (kur uydurulmaz) + gerekçeli değişiklik; S9 eski cihazın kopyası farklı → sunucudaki esas + uyarı
//  S10 yetkisiz rol (mağaza) değiştiremez / kaydedemez; S11 zincir sunucudan okunup doğrulanır; S12 stok / cari / kasa / satış / çek DEĞİŞMEDİ
import http from 'http'; import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';

export async function calistir({ ROOT, P, PROJE, SDK_DIR, KUL, SIFRE, IID, T, bekle, temizle, kullanicilar, kuralYukle, oku, say, BUGUN, DUN, GUN, chromium, setBr, setSrv }) {
  const eskiKural = (KD) => execFileSync('git', ['show', '8d2e13f:' + KD], { cwd: ROOT, encoding: 'utf8' });   /* v201 kuralları: gün sonu geçmişi bloğu YOK */
  const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]);
    if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
    if (y === '/bos') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><title>boş</title>'); }
    const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0, '127.0.0.1'); setSrv(srv);
  await new Promise(r => srv.once('listening', r)); const U = `http://127.0.0.1:${srv.address().port}`;
  const br = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1'], ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) }); setBr(br);
  const ENGEL = [];
  const SARMALAYICI = ([PROJE, fsPort, authPort]) => { window.__emu = { kuruldu: false };
    let fb; Object.defineProperty(window, 'firebase', { configurable: true, get() { return fb; }, set(v) { fb = v;
      if (v && typeof v.initializeApp === 'function' && !v.__emuSarildi) { const asil = v.initializeApp.bind(v); v.__emuSarildi = true;
        v.initializeApp = function () { const app = asil({ apiKey: 'demo-anahtar', authDomain: '127.0.0.1', projectId: PROJE, appId: '1:000:web:demo' });
          v.firestore().useEmulator('127.0.0.1', fsPort); v.auth().useEmulator('http://127.0.0.1:' + authPort, { disableWarnings: true }); window.__emu.kuruldu = true; return app; }; } } }); };
  const KEY = 'oztekstil_v2', HATA = [], GOOGLE = /(^|\.)(googleapis\.com|firebaseio\.com|firebaseapp\.com|google\.com|gstatic\.com)$/;
  let SEED = null;
  async function cihaz(kim, tz) {
    const ctx = await br.newContext({ serviceWorkers: 'block', timezoneId: tz });
    await ctx.route('**/*', r => { const u = new URL(r.request().url());
      if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return r.continue();
      const m = u.hostname === 'www.gstatic.com' && u.pathname.match(/^\/firebasejs\/10\.12\.0\/(firebase-(app|firestore|auth|storage)-compat\.js)$/);
      if (m) return r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK_DIR, m[1])) });
      ENGEL.push(u.hostname); return r.abort('blockedbyclient'); });
    if (!SEED) { const p0 = await ctx.newPage(); await p0.goto(U + '/'); await p0.waitForFunction(() => typeof seed === 'function'); SEED = JSON.parse(await p0.evaluate(() => JSON.stringify(seed()))); await p0.close(); }
    const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
    Object.assign(d, { lokasyonlar: [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }], ornek: false, canliBulut: false, _tomb: {}, pin: '', kurUSD: 40, kurEUR: 45, kurTarih: Date.now(),
      kurDamgaUSD: { v: 40, t: Date.now() }, kurDamgaEUR: { v: 45, t: Date.now() }, seq: { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000 },
      hesaplar: [{ id: 7801, ad: 'Kasa TL', tur: 'nakit', lokId: 'L-ana', bakiye: 0 }, { id: 7802, ad: 'Kasa USD', tur: 'nakit', pb: 'USD', lokId: 'L-ana', bakiye: 0 }],
      cariler: [{ id: 9001, ad: 'Sentetik Müşteri', tip: 'musteri', bakiye: 250 }], urunler: [{ id: 9201, ad: 'Sentetik Ürün', kod: 'SNT', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 7, renkler: [] }] });
    const h = await ctx.newPage(); await h.goto(U + '/bos'); await h.evaluate(([K, v]) => { localStorage.clear(); localStorage.setItem(K, v); localStorage.setItem('iq_cihaz_no', '21'); }, [KEY, JSON.stringify(d)]); await h.close();
    await ctx.addInitScript(SARMALAYICI, [PROJE, P.firestore, P.auth]);
    const p = await ctx.newPage(); p.on('pageerror', e => HATA.push(kim + ': ' + e.message));
    await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof gunSonuAc === 'function', null, { timeout: 20000 });
    const r = await p.evaluate(async ([e, s]) => { bulutBaslat(); await firebase.auth().signInWithEmailAndPassword(e, s); await bulutProfilYukle();
      /* test defteri: bugün TL kasaya 1000, USD kasaya 10 giriş */
      if (!db.hareketler.length) { kasaHareket(7801, 'in', 1000, 'Gelir', 'sentetik TL'); kasaHareket(7802, 'in', 10, 'Gelir', 'sentetik USD'); save(); }
      return { emu: window.__emu.kuruldu, proje: firebase.app().options.projectId, mod: _gsBulutMod(), arka: !!_gsArka(), rol: bulutKul && bulutKul.rol }; }, [KUL[kim].e, SIFRE]);
    if (!r.emu || r.proje !== PROJE || !r.mod || !r.arka) throw new Error('cihaz açılamadı: ' + JSON.stringify(r));
    return { kim, ctx, p, ev: (fn, a) => p.evaluate(fn, a) };
  }
  const A0 = (C) => C.ev(() => _gsGun + '_' + _gsLok);
  const ekran = (C) => C.ev(() => ({ donuk: !!$('gs-donuk'), dogrulama: ($('gs-dogrulama') || {}).textContent || '', taslak: ($('gs-taslak') || {}).textContent || '', kopyaUyari: ($('gs-kopya-uyari') || {}).textContent || '',
    mesaj: ($('gs-mesaj') || {}).textContent || '', degisemez: ($('gs-degisemez') || {}).textContent || '', duzBtn: [...document.querySelectorAll('#mB button')].some(b => /Değiştir \(gerekçeli\)/.test(b.textContent)),
    deger: Object.fromEntries(['nakitTL', 'nakitUSD'].map(k => [k, ($('gs-' + k) || {}).value])), kilitli: !!($('gs-nakitTL') || {}).disabled, top: ($('gs-fark') || {}).textContent || '',
    gecmis: ($('gs-gecmis') || {}).textContent || '', gerekceAlan: !!$('gs-gerekce') }));
  const ac = (C, gun) => C.ev(async (g) => { gunSonuAc(g || undefined); await _gsSunucuTazele(); }, gun || null);
  const gir = (C, s, ger) => C.ev(([s, g]) => { for (const [k, v] of Object.entries(s)) $('gs-' + k).value = v; if (g != null) $('gs-gerekce').value = g; gsFark(); }, [s, ger ?? null]);
  const kaydet = (C) => C.ev(async () => { const r = await gunSonuKaydet(); return r === undefined ? null : r; });
  /* bağlantı geri geldikten sonra SDK'nın sunucuya gerçekten ulaştığını bekle */
  const cevrimici = (C) => C.ev(async () => { for (let i = 0; i < 60; i++) { try { await firebase.firestore().collection('kullanicilar').doc(firebase.auth().currentUser.uid).get({ source: 'server' }); return true; } catch (e) { await new Promise(r => setTimeout(r, 250)); } } return false; });
  const taslak = (C, a) => C.ev(a => _gsTaslaklar()[a] || null, a);
  const basOku = (a) => oku(`isletme/${IID}/gunSonuGuncel/${a}`), gOku = (a, r) => oku(`isletme/${IID}/gunSonuGecmis/${a}~${r}`);
  const defter = (C) => C.ev(() => JSON.stringify({ u: db.urunler, c: db.cariler, h: db.hesaplar, hr: db.hareketler, s: db.satislar, ck: db.cekler, pos: db.poslar || null }));

  for (const KD of ['firestore.rules', 'firestore.v2.rules']) {
    const K = KD === 'firestore.rules' ? 'S' : 'W';
    if (!(await temizle())) throw new Error('temizlenemedi'); await kuralYukle(KD); await kullanicilar(); HATA.length = 0;
    const A = await cihaz('admin', 'Pacific/Kiritimati'), B = await cihaz('ortak', 'America/Los_Angeles');
    const D0 = await defter(A);
    // ---- S1 ilk kayıt ----
    await ac(A); const a = await A0(A);
    await A.ev(() => { bulutKul.ad = 'Sahte Ad (uygulamada)'; });   /* uygulamadaki ad geçmişe yazılmamalı: sunucu kullanıcı belgesindeki adı ister */
    await gir(A, { nakitTL: 990, nakitUSD: 10 }); const k1 = await kaydet(A);
    const b1 = await basOku(a), g1 = await gOku(a, 0), e1 = await ekran(A), kop1 = await A.ev(a => JSON.parse(JSON.stringify(db.gunSonu.find(x => x.anahtar === a) || null)), a);
    T(`${K}1 [${KD}] ilk kayıt: gün = İSTANBUL günü (cihaz UTC+14'te), sunucuda doğrulandı; kullanıcı ${KUL.admin.ad} (oturum + kullanıcı belgesi, uygulamadaki sahte ad DEĞİL), e-posta oturumdan, zaman sunucudan; fark −10; kopya + ✅ etiketi`,
      k1 === true && a === BUGUN + '_hepsi' && b1 && b1.rev === 0 && b1.tur === 'ilk' && b1.fark === -10 && b1.kul === KUL.admin.uid && g1 && g1.kulAd === KUL.admin.ad && g1.kulMail === KUL.admin.e && /^\d{4}-/.test(String(g1.z))
        && g1.kur.USD === 40 && g1.gerekce === null && kop1 && kop1.dogrulama === 'sunucu' && kop1.rev === 0 && kop1.fark === -10 && e1.donuk && /Sunucuda doğrulanmış/.test(e1.dogrulama) && e1.kilitli, { k1, a, b1, g1, kop1, e1 });
    // ---- S2 gerekçesiz değişiklik engellenir; gerekçeli değişiklik, kur KAYITTAKİ ----
    await A.ev(() => { db.kurUSD = 50; db.kurDamgaUSD = { v: 50, t: Date.now() }; save(); });
    await A.ev(() => gsDuzenAc()); await gir(A, { nakitTL: 1000, nakitUSD: 9 }, '   kısa  '); const k2a = await kaydet(A); const e2a = await ekran(A);
    await gir(A, { nakitTL: 1000, nakitUSD: 9 }, 'çekmecede unutulan para bulundu'); const e2f = await ekran(A); const k2 = await kaydet(A);
    const b2 = await basOku(a), g2 = await gOku(a, 1);
    T(`${K}2 [${KD}] gerekçesiz / kısa gerekçeyle değişiklik ENGELLENDİ (sunucuya gitmedi); gerekçeli değişiklik: eski {990, $10} → yeni {1000, $9}; fark KAYITTAKİ kurla (40 → −40; cihazın yeni kuru 50 kullanılmadı); beklenen / kur değişmedi`,
      !k2a && /en az 10 karakter/.test(e2a.mesaj) && /40 eksik/.test(e2f.top) && k2 === true && b2.rev === 1 && b2.fark === -40 && b2.kur.USD === 40 && b2.beklenen.nakitTL === 1000 && g2.tur === 'degisiklik' && g2.gerekce === 'çekmecede unutulan para bulundu'
        && g2.eski.sayim.nakitTL === 990 && g2.eski.fark === -10 && g2.yeni.sayim.nakitTL === 1000 && g2.yeni.fark === -40, { k2a, e2a: e2a.mesaj, top: e2f.top, k2, b2, g2 });
    // ---- S3 iki cihaz aynı anda ----
    await ac(A); await ac(B); await A.ev(() => gsDuzenAc()); await B.ev(() => gsDuzenAc());
    await gir(A, { nakitTL: 1010, nakitUSD: 9 }, 'A cihazında yeniden sayıldı'); await gir(B, { nakitTL: 1020, nakitUSD: 9 }, 'B cihazında yeniden sayıldı');
    const [ka, kb] = await Promise.all([kaydet(A), kaydet(B)]); const b3 = await basOku(a);
    const kaybeden = ka ? B : A, kazananTL = ka ? 1010 : 1020, kaybedenTL = ka ? 1020 : 1010, t3 = await taslak(kaybeden, a), e3 = await ekran(kaybeden);
    T(`${K}3 [${KD}] iki cihaz AYNI sürümü aynı anda değiştirdi → biri kabul (${kazananTL}), öbürü REDDEDİLDİ: değeri (${kaybedenTL}) "çakışma" taslağında korunur, ekranda KESİNLEŞMEDİ; sunucuda kazanan (sessiz ezme yok)`,
      ka !== kb && b3.rev === 2 && b3.sayim.nakitTL === kazananTL && t3 && t3.durum === 'cakisma' && t3.sayim.nakitTL === kaybedenTL && /KESİNLEŞMEDİ/.test(e3.taslak) && /başka bir cihazda değişti/.test(e3.taslak), { ka, kb, b3, t3, e3 });
    await kaybeden.ev(a => gsTaslakDuzenle(a), a); const e3d = await ekran(kaybeden); const k3 = await kaydet(kaybeden); const b3b = await basOku(a), g3 = await gOku(a, 3);
    T(`${K}3b [${KD}] çakışma çözümü: taslak güncel kayıt (sürüm 2) üzerine açıldı (değerler + gerekçe dolu), gönderildi → sürüm 3; eski değer = kazananın değeri; taslak silindi`,
      e3d.deger.nakitTL === String(kaybedenTL) && k3 === true && b3b.rev === 3 && g3.eski.sayim.nakitTL === kazananTL && g3.yeni.sayim.nakitTL === kaybedenTL && !(await taslak(kaybeden, a)), { e3d, k3, b3b, g3 });
    // ---- S4 çevrimdışı taslak + bu arada başka cihaz değiştirdi ----
    await ac(A); await A.ctx.setOffline(true); await A.ev(() => gsDuzenAc()); await gir(A, { nakitTL: 1111, nakitUSD: 9 }, 'internet yokken yeniden sayıldı'); const k4 = await kaydet(A);
    const t4 = await taslak(A, a), e4 = await ekran(A), b4a = await basOku(a);
    T(`${K}4 [${KD}] çevrimdışı bugünkü değişiklik → TASLAK ("bekliyor"), ekranda KESİNLEŞMEDİ; ekrandaki kayıt hâlâ sunucudaki sürüm 3; sunucu değişmedi`,
      t4 && t4.durum === 'bekliyor' && t4.onceRev === 3 && /KESİNLEŞMEDİ/.test(e4.taslak) && e4.donuk && b4a.rev === 3, { k4, t4, e4, b4a });
    await ac(B); await B.ev(() => gsDuzenAc()); await gir(B, { nakitTL: 1222, nakitUSD: 9 }, 'ortak akşam kasayı yeniden saydı'); const kB4 = await kaydet(B);
    await A.ctx.setOffline(false); await cevrimici(A); await A.ev(() => window.dispatchEvent(new Event('online')));
    let t4b = null; for (let i = 0; i < 60; i++) { await bekle(500); t4b = await taslak(A, a); if (t4b && t4b.durum !== 'bekliyor') break; }
    const b4 = await basOku(a);
    T(`${K}4b [${KD}] bağlantı gelince eski sıralı (sürüm 3'e dayanan) taslak REDDEDİLDİ (çakışma), değeri korunuyor; sunucuda ortağın sürüm 4'ü duruyor`,
      kB4 === true && t4b && t4b.durum === 'cakisma' && t4b.sayim.nakitTL === 1111 && b4.rev === 4 && b4.sayim.nakitTL === 1222 && (await say('gunSonuGecmis')) === 5, { kB4, t4b, b4 });
    await A.ev(a => _gsTaslakSil(a), a);
    // ---- S5 geçmiş gün ----
    await A.ctx.setOffline(true); await A.ev(D => gunSonuAc(D), DUN); await gir(A, { nakitTL: 0 }, 'dünün sayımı ertesi gün girildi'); const k5a = await kaydet(A);
    const e5 = await ekran(A), t5 = await taslak(A, DUN + '_hepsi');
    await A.ctx.setOffline(false); await cevrimici(A); const k5 = await kaydet(A); const b5 = await basOku(DUN + '_hepsi'), g5 = await gOku(DUN + '_hepsi', 0);
    T(`${K}5 [${KD}] geçmiş gün çevrimdışı KAYDEDİLEMEZ (açık mesaj, taslak yok, girilen değer ve gerekçe ekranda); çevrimiçi gerekçeli GEÇ kayıt kabul`,
      !k5a && /internet bağlantısı/.test(e5.mesaj) && !t5 && e5.deger.nakitTL === '0' && e5.gerekceAlan && k5 === true && b5 && b5.tur === 'gec' && g5.gerekce === 'dünün sayımı ertesi gün girildi', { k5a, e5, t5, k5, b5 });
    // ---- S6 kurcalanmış modül + doğrudan SDK ----
    const s6 = await A.ev(async (a) => { const src = await (await fetch('./js/gunsonu-gecmis.mjs')).text();
      const bozuk = src.replace('const fark = farkHesap(sayim, beklenen, kur), id', 'const fark = farkHesap(sayim, beklenen, kur) + 500, id');
      const M2 = await import(URL.createObjectURL(new Blob([bozuk], { type: 'text/javascript' }))); _gsMotorP = Promise.resolve(M2);
      gunSonuAc(); await _gsSunucuTazele(); gsDuzenAc(); $('gs-nakitTL').value = 1300; $('gs-gerekce').value = 'kurcalanmış istemci denemesi'; const r = await gunSonuKaydet();
      const t = _gsTaslaklar()[a]; _gsMotorP = null; _gsTaslakSil(a);
      const fs = firebase.firestore(), isl = fs.collection('isletme').doc('iqbasics'), u = firebase.auth().currentUser, bas = (await isl.collection('gunSonuGuncel').doc(a).get()).data();
      const dene = async (g) => { try { const b = fs.batch(); const id = a + '~' + (bas.rev + 1);
        b.set(isl.collection('gunSonuGecmis').doc(id), { anahtar: a, gun: bas.gun, lok: bas.lok, rev: bas.rev + 1, tur: 'degisiklik', gerekce: 'doğrudan SDK denemesi', eski: { sayim: bas.sayim, fark: bas.fark }, yeni: { sayim: { nakitTL: 1400, nakitUSD: 9 }, fark: 360 }, beklenen: bas.beklenen, kur: bas.kur, kurZaman: bas.kurZaman, dogrulanmis: true, eskiKayit: null, kul: u.uid, kulAd: 'Sentetik Yönetici', kulMail: u.email, z: firebase.firestore.FieldValue.serverTimestamp(), uyg: 202, ...g });
        b.set(isl.collection('gunSonuGuncel').doc(a), { anahtar: a, gun: bas.gun, lok: bas.lok, rev: bas.rev + 1, son: id, tur: 'degisiklik', sayim: { nakitTL: 1400, nakitUSD: 9 }, fark: g.yeni ? g.yeni.fark : 360, beklenen: bas.beklenen, kur: bas.kur, kurZaman: bas.kurZaman, dogrulanmis: true, kul: u.uid, z: g.z || firebase.firestore.FieldValue.serverTimestamp() });
        await b.commit(); return 'KABUL'; } catch (e) { return e.code; } };
      return { r: r === undefined ? null : r, t, degisti: bozuk !== src, sahteAd: await dene({ kulAd: 'Sahte Yönetici' }), cihazZamani: await dene({ z: new Date() }), sahteFark: await dene({ yeni: { sayim: { nakitTL: 1400, nakitUSD: 9 }, fark: 0 } }), dogru: await dene({}) }; }, a);
    const b6 = await basOku(a);
    T(`${K}6 [${KD}] kurcalanmış modül (fark +500) → sunucu REDDETTİ, uygulama kesinleşmiş göstermedi (taslak "red"); doğrudan SDK yazımı: sahte ad / cihaz zamanı / sahte fark RED, doğru yazım KABUL (sürüm 5)`,
      s6.degisti && !s6.r && s6.t && s6.t.durum === 'red' && s6.sahteAd === 'permission-denied' && s6.cihazZamani === 'permission-denied' && s6.sahteFark === 'permission-denied' && s6.dogru === 'KABUL' && b6.rev === 5 && b6.sayim.nakitTL === 1400, { s6, b6 });
    // ---- S7 kurallar yayınlanmamış ----
    const G7 = DUN - GUN; await kuralYukle(KD, eskiKural(KD));
    await A.ev(D => gunSonuAc(D), G7); await gir(A, { nakitTL: 5 }, 'kurallar yayınlanmadan geç kayıt'); const k7 = await kaydet(A); const t7 = await taslak(A, G7 + '_hepsi'), e7 = await ekran(A);
    const kop7 = await A.ev(G => !!db.gunSonu.find(x => x.gun === G && x.tip !== 'kapanis'), G7);
    await kuralYukle(KD); await A.ev(a => gsTaslakGonder(a), G7 + '_hepsi'); const b7 = await basOku(G7 + '_hepsi'), t7b = await taslak(A, G7 + '_hepsi');
    T(`${K}7 [${KD}] kurallar yayınlanmamışken (v201 kuralları) kayıt KESİNLEŞMİŞ gösterilmez: taslak "red" + "kurallar yayınlanmamış olabilir" mesajı, kopya yazılmadı, değer taslakta; kurallar gelince "Şimdi gönder" → kabul, taslak silindi`,
      !k7 && t7 && t7.durum === 'red' && /kuralları henüz yayınlanmamış/.test(e7.taslak) && t7.sayim.nakitTL === 5 && !kop7 && !e7.donuk && b7 && b7.tur === 'gec' && !t7b, { b7, t7b: t7b && { durum: t7b.durum, mesaj: t7b.mesaj }, k7, kop7, t7: t7 && t7.durum, e7: e7.taslak.slice(0, 200) });
    // ---- S8 v202 öncesi kayıt ----
    const G8 = DUN - 2 * GUN, a8 = G8 + '_hepsi';
    await A.ev(G => { db.gunSonu.push({ id: 'gs-eski1', gun: G, key: 'hepsi', lokId: null, sayim: { nakitTL: 900, nakitUSD: 48 }, beklenen: { nakitTL: 900, nakitUSD: 50, nakitEUR: 0, pos: 0, havale: 0, cek: 0 }, sayilanNakit: 900, beklenenNakit: 900, fark: -80, tarih: G + 20 * 3600000 }); save(); }, G8);
    await ac(A, G8); const e8a = await ekran(A);
    await A.ev(() => gsDuzenAc()); await gir(A, { nakitTL: 900, nakitUSD: 50 }, 'dolar kasası yeniden sayıldı, eksik yok'); const e8f = await ekran(A); const k8 = await kaydet(A);
    const b8 = await basOku(a8), g80 = await gOku(a8, 0), g81 = await gOku(a8, 1); await ac(A, G8); const e8 = await ekran(A);
    T(`${K}8 [${KD}] v202 öncesi (kursuz) kayıt: önce "sunucuda doğrulanmış karşılığı yok"; değişiklikte toplam fark "hesaplanamaz" (bugünkü kur kullanılmaz); sunucuda sürüm 0 = DOĞRULANMAMIŞ geçiş (eski fark −80 ve tarih saklı, kur null), sürüm 1 = gerekçeli değişiklik; etiket "doğrulanmamış başlangıç"`,
      /karşılığı yok/.test(e8a.dogrulama) && /hesaplanamaz/.test(e8f.top) && k8 === true && g80.tur === 'gecis' && g80.dogrulanmis === false && g80.kur === null && g80.eskiKayit.fark === -80 && g80.eskiKayit.tarih === G8 + 20 * 3600000
        && g81.tur === 'degisiklik' && g81.yeni.fark === null && b8.dogrulanmis === false && b8.rev === 1 && /Doğrulanmamış başlangıç/.test(e8.dogrulama), { e8a: e8a.dogrulama, top: e8f.top, k8, g80, g81, b8, e8: e8.dogrulama });
    // ---- S9 eski cihazın kopyası farklı ----
    await A.ev(a => { const r = db.gunSonu.find(x => x.anahtar === a); Object.assign(r, { sayim: { nakitTL: 5 }, sayilanNakit: 5, fark: -995, tarih: Date.now() }); save(); }, a);   /* v201 cihazının Object.assign ile üzerine yazması gibi */
    await ac(A); const e9 = await ekran(A);
    T(`${K}9 [${KD}] eski sürüm cihaz kopyayı değiştirdi → ekranda SUNUCUDAKİ doğrulanmış değer (1400) ve açık uyarı; kopyadaki 5 TL esas alınmadı`,
      e9.deger.nakitTL === '1400' && /FARKLI/.test(e9.kopyaUyari) && /5,00|₺5/.test(e9.kopyaUyari) && /Sunucuda doğrulanmış/.test(e9.dogrulama), e9);
    // ---- S10 yetkisiz rol ----
    const M = await cihaz('magaza', 'UTC'); await ac(M); const e10 = await ekran(M);
    await M.ev(D => gunSonuAc(D), DUN - 3 * GUN); await gir(M, { nakitTL: 1 }, 'mağaza kullanıcısı denemesi'); const k10 = await kaydet(M); const t10 = await taslak(M, (DUN - 3 * GUN) + '_hepsi');
    T(`${K}10 [${KD}] mağaza rolü: gün sonu kaydını sunucudan OKUYAMAZ, "Değiştir" yok; kayıt denemesi sunucuda RED (taslak, kesinleşmedi); sunucuda belge yok`,
      !e10.duzBtn && !e10.donuk && !k10 && t10 && t10.durum === 'red' && !(await basOku((DUN - 3 * GUN) + '_hepsi')), { e10, k10, t10 });
    await M.ctx.close();
    // ---- S11 zincir + geçmiş ekranı ----
    const z11 = await A.ev(async (a) => { const r = await _gsArka().oku(a); return { ok: r.zincir.ok, n: r.gecmis.length, sorun: r.zincir.sorunlar }; }, a); const e11 = await ekran(A);
    T(`${K}11 [${KD}] geçmiş sunucudan okunup zincir doğrulandı (6 sürüm: ilk + 5 değişiklik); ekranda "Değişiklik geçmişi (6)", gerekçeler ve kullanıcılar görünür`,
      z11.ok && z11.n === 6 && /Değişiklik geçmişi \(6\)/.test(e11.gecmis) && /çekmecede unutulan para bulundu/.test(e11.gecmis) && /Sentetik Ortak/.test(e11.gecmis), { z11, g: e11.gecmis.slice(0, 400) });
    // ---- S12 defter değişmedi ----
    const D1 = await defter(A);
    T(`${K}12 [${KD}] bütün gün sonu işlemlerinden sonra ürün / stok, cari, kasa hesapları, kasa hareketleri, satış, çek, POS bu cihazda DEĞİŞMEDİ; sayfa hatası yok; gerçek Firebase'e istek yok`, D0 === D1 && HATA.length === 0 && !ENGEL.some(h => GOOGLE.test(h)), { esit: D0 === D1, HATA, ENGEL: [...new Set(ENGEL)] });
    await A.ctx.close(); await B.ctx.close();
  }
}
