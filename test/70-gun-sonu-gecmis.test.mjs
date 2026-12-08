// Test 70 — v202 GEREKÇELİ GÜN SONU DEĞİŞİKLİĞİ VE DEĞİŞİKLİK GEÇMİŞİ (KRİTİK, para). GERÇEK index.html + GERÇEK js/gunsonu-gecmis.mjs; dış ağ KAPALI.
// Bulut, bellek içi sahte Firestore ile taklit edilir (gerçek modül bu sahte depoya yazar; sunucu reddi / bağlantı yokluğu / gecikme anahtarla verilir).
// Gerçek güvenlik kuralları + gerçek SDK ile aynı akışlar emülatör testinde: test/emulator/40p-gun-sonu-gecmis.mjs (CI'ya girmez).
// Tarayıcı saat dilimi BİLEREK New York: gün sınırı cihaza değil İstanbul'a bağlı olmalı.
//  A saf mantık: İstanbul günü, fark (kursuz döviz → hesaplanamaz), gerekçe (uygulama = modül), zincir denetimi kurcalamayı yakalar, eski kayıt geçişi değer UYDURMAZ
//  B yerel (bulutsuz) mod: ilk kayıt "yerel"; bugünkü kayıt DONUK; gerekçesiz / anlamsız gerekçeli / değişmeyen değişiklik engellenir; gerekçeli değişiklik KAYITTAKİ kur
//    ve beklenenle, eski / yeni / kullanıcı / zaman yerel geçmişte; geçmiş gün değiştirilemez; geç kayıt gerekçe ister; yalnız yönetici / ortak; v202 öncesi kayıt
//  C bulut (sahte sunucu): ilk kayıt sunucuda doğrulanır + kopya; bağlantı yok → TASLAK (kesinleşmedi) → bağlantı gelince gönderilir; cihaz çevrimdışı → sunucu denenmez;
//    geçmiş gün çevrimdışı yasak; zaman aşımı ama yazılmış → yeniden gönderimde ÇİFT KAYIT YOK; başka cihaz araya girdi → çakışma (sessiz ezme yok) + çözüm; kurallar yayınlanmamış → red, değer korunur; dünkü "ilk" taslak gün
//    kapanınca reddedilir → gerekçeyle geç kayıt; eski cihaz kopyası farklı → sunucudaki esas + uyarı; zincir bozuk → uyarı; cihaz saati sapması uyarısı; başka
//    kullanıcının taslağı gönderilmez; mağaza rolü değiştiremez
//  D sürüm / önbellek / kural bloğu (iki kural dosyasında birebir aynı ve temel korumalar yerinde); E stok / cari / kasa / satış / çek DEĞİŞMEDİ, sayfa hatası yok
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 1200) : '')); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]);
  if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });
const ctx = await br.newContext({ serviceWorkers: 'block', timezoneId: 'America/New_York' });
await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
const p = await ctx.newPage(); const HATA = []; p.on('pageerror', e => HATA.push(e.message));
await p.goto(`http://localhost:${srv.address().port}/`);
await p.waitForFunction(() => typeof db !== 'undefined' && document.getElementById('app') && typeof gunSonuAc === 'function');
const ev = (fn, a) => p.evaluate(fn, a);
const bekle = ms => p.waitForTimeout(ms);
await ev(() => bosBaslat()); await bekle(150); await ev(() => document.getElementById('cYes').click()); await bekle(250);
const GUN = 86400000, ist0 = t => t - (((t + 10800000) % GUN) + GUN) % GUN, BUGUN = ist0(Date.now()), DUN = BUGUN - GUN;

// ---------- defter: TL ve USD nakit kasası; bugün +1000 TL, +10 $; kur 40 / 45 ----------
await ev(() => { db.gunSonu = []; db.kurUSD = 40; db.kurEUR = 45; db.kurTarih = Date.now(); db.kurDamgaUSD = { v: 40, t: Date.now() }; db.kurDamgaEUR = { v: 45, t: Date.now() };
  db.hesaplar = [{ id: 7801, ad: 'Kasa TL', tur: 'nakit', bakiye: 0 }, { id: 7802, ad: 'Kasa USD', tur: 'nakit', pb: 'USD', bakiye: 0 }];
  db.cariler = [{ id: 9001, ad: 'Sentetik Müşteri', tip: 'musteri', bakiye: 250 }];
  kasaHareket(7801, 'in', 1000, 'Gelir', 'test TL'); kasaHareket(7802, 'in', 10, 'Gelir', 'test USD'); save(); });
const defter = () => ev(() => JSON.stringify({ u: db.urunler, c: db.cariler, h: db.hesaplar, hr: db.hareketler, s: db.satislar, ck: db.cekler, pos: db.poslar || null }));
const D0 = await defter();
const ekran = () => ev(() => ({ donuk: !!$('gs-donuk'), dogrulama: ($('gs-dogrulama') || {}).textContent || '', taslak: ($('gs-taslak') || {}).textContent || '', kopyaUyari: ($('gs-kopya-uyari') || {}).textContent || '',
  zincirUyari: ($('gs-zincir-uyari') || {}).textContent || '', saat: ($('gs-saat') || {}).textContent || '', mesaj: ($('gs-mesaj') || {}).textContent || '', degisemez: ($('gs-degisemez') || {}).textContent || '',
  duzBtn: [...document.querySelectorAll('#mB button')].some(b => /Değiştir \(gerekçeli\)/.test(b.textContent)), kaydetBtn: [...document.querySelectorAll('#mB button')].some(b => /Günü Kaydet/.test(b.textContent)),
  deger: Object.fromEntries(['nakitTL', 'nakitUSD'].map(k => [k, ($('gs-' + k) || {}).value])), kilitli: !!($('gs-nakitTL') || {}).disabled, top: ($('gs-fark') || {}).textContent || '',
  gecmis: ($('gs-gecmis') || {}).textContent || '', gerekceAlan: !!$('gs-gerekce'), tarih: ($('gs-tar') || {}).value, kur: ($('gs-kur') || {}).textContent || '' }));
const gir = (s, g) => ev(([s, g]) => { for (const [k, v] of Object.entries(s)) $('gs-' + k).value = v; if (g != null) $('gs-gerekce').value = g; gsFark(); }, [s, g ?? null]);
const kaydet = () => ev(async () => { const r = await gunSonuKaydet(); return r === undefined ? null : r; });
const kayit = (g) => ev(g => JSON.parse(JSON.stringify(db.gunSonu.find(x => x.gun === g && x.tip !== 'kapanis') || null)), g);

// ===== A — saf mantık =====
const A = await ev(async () => { const M = await _gsMotor(); const g = M.istGun0(Date.UTC(2026, 0, 1, 20, 59, 59, 999)), g2 = M.istGun0(Date.UTC(2026, 0, 1, 21, 0, 0, 0));
  const ornek = ['', '   ', 'kısa söz', 'aaaaaaaaaaaa', '1234567 89012', 'POS slibi bulundu', '  sayım  hatası  ', 'x'.repeat(501), 'tek-kelimeli-uzun-gerekce', 'Çekmecede unutulan para', '!!!!!! ??????', 'ab cd ef gh ij'];
  const esit = ornek.every(s => M.gerekceGecerli(s) === !_gsGerekceHata(s));
  const v0 = { rev: 0, eski: null, yeni: { sayim: { nakitTL: 1 }, fark: 1 }, beklenen: { nakitTL: 0 }, kur: { USD: 40, EUR: 45 }, kurZaman: { USD: 1, EUR: 1 }, id: 'a~0' };
  const v1 = { ...v0, rev: 1, eski: v0.yeni, yeni: { sayim: { nakitTL: 2 }, fark: 2 }, id: 'a~1' }, bas = { anahtar: 'a', rev: 1, son: 'a~1', sayim: { nakitTL: 2 }, fark: 2 };
  const z = (gs, b = bas) => M.zincirDenetle(b, gs).ok;
  return { g: g === Date.UTC(2025, 11, 31, 21), g2: g2 === Date.UTC(2026, 0, 1, 21), gunMu: M.istGunMu(g2) && !M.istGunMu(g2 + 3600000) && !M.istGunMu(Date.UTC(2026, 0, 2)),
    f: [M.farkHesap({ nakitTL: 990, nakitUSD: 49 }, { nakitTL: 1000, nakitUSD: 50 }, { USD: 40, EUR: 45 }), M.farkHesap({ nakitUSD: 49 }, { nakitUSD: 50 }, null), M.farkHesap({ nakitTL: 990, pos: 5 }, { nakitTL: 1000 }, null)],
    esit, kabul: ornek.filter(s => M.gerekceGecerli(s)),
    zin: { ok: z([v0, v1]), eksik: z([v1]), kopuk: z([v0, { ...v1, eski: { sayim: { nakitTL: 9 }, fark: 9 } }]), kur: z([v0, { ...v1, kur: { USD: 50, EUR: 45 } }]), bas: z([v0, v1], { ...bas, sayim: { nakitTL: 3 } }), fazla: z([v0, v1, { ...v1, rev: 2, eski: v1.yeni, id: 'a~2' }]) },
    g199: M.gecisHazirla({ gun: g2, sayim: { nakitTL: 900, nakitUSD: 48 }, beklenen: { nakitTL: 900, nakitUSD: 50 }, fark: -80, tarih: 123 }),
    g170: M.gecisHazirla({ gun: g2, sayilanNakit: 480, beklenenNakit: 500, fark: -20 }), gYanlisGun: M.gecisHazirla({ gun: g2 + 3600000, sayim: { nakitTL: 1 } }).hata, gSayimsiz: M.gecisHazirla({ gun: g2, fark: 1 }).hata,
    iso: [_gsIso(g2), _gsIsoGun('2026-01-02') === g2, gunGun0(Date.UTC(2026, 0, 1, 21, 30)) === g2] }; });
T('A1 İstanbul günü: UTC 20:59:59 önceki güne, 21:00 yeni güne ait; yalnız İstanbul gece yarısı "gün" sayılır; uygulama (gunGun0, tarih kutusu) aynı sınırı kullanır — tarayıcı New York saatinde',
  A.g && A.g2 && A.gunMu && A.iso[0] === '2026-01-02' && A.iso[1] && A.iso[2], A);
T('A2 fark: döviz kayıtlı kurla (−10 − 40 = −50); kur saklanmamışsa döviz farkı HESAPLANAMAZ (null, kur uydurulmaz); yalnız TL kanallarında kur gerekmez (−5)', A.f[0] === -50 && A.f[1] === null && A.f[2] === -5, A.f);
T('A3 gerekçe kuralı uygulamada ve modülde AYNI (12 örnek); kabul edilenler yalnız anlamlı olanlar', A.esit && JSON.stringify(A.kabul) === JSON.stringify(['POS slibi bulundu', '  sayım  hatası  ', 'Çekmecede unutulan para', 'ab cd ef gh ij']), A.kabul);
T('A4 zincir denetimi: sağlam zincir geçer; eksik sürüm, kopuk zincir (eski ≠ önceki yeni), sonradan değişen kur, güncel kayıt ≠ son sürüm, fazladan sürüm YAKALANIR',
  A.zin.ok && !A.zin.eksik && !A.zin.kopuk && !A.zin.kur && !A.zin.bas && !A.zin.fazla, A.zin);
T('A5 eski kayıt geçişi değer UYDURMAZ: kursuz kayıtta kur ve kur zamanı null, eski fark / tarih saklı; v170 kaydında sayım = sayılan nakit, tarih yoksa null; İstanbul günü olmayan / sayımsız kayıt geçemez',
  A.g199.kur === null && A.g199.kurZaman === null && A.g199.eskiKayit.fark === -80 && A.g199.eskiKayit.tarih === 123 && A.g170.sayim.nakitTL === 480 && A.g170.beklenen.nakitTL === 500 && A.g170.eskiKayit.tarih === null
    && /İstanbul/.test(A.gYanlisGun) && /sayım saklanmamış/.test(A.gSayimsiz), A);

// ===== B — yerel (bulutsuz) mod =====
await ev(() => gunSonuAc()); await bekle(100); let e = await ekran();
T('B0 bulutsuz cihaz; bugünün tarih kutusu İSTANBUL tarihini gösterir', await ev(() => !_gsBulutMod()) && e.tarih === new Date(BUGUN + 10800000).toISOString().slice(0, 10) && e.kaydetBtn && !e.gerekceAlan, e.tarih);
await gir({ nakitTL: 990, nakitUSD: 10 }); await kaydet(); let r = await kayit(BUGUN);
T('B1 ilk kayıt (gerekçesiz): "yerel" etiketli, yerel geçmişte sürüm 0 ("ilk"), fark −10, kur 40 / 45', r && r.dogrulama === 'yerel' && r.fark === -10 && r.kur.USD === 40 && r.yerelGecmis.length === 1 && r.yerelGecmis[0].tur === 'ilk' && r.yerelGecmis[0].gerekce === null, r);
const R1 = JSON.stringify(r);
await ev(() => gunSonuAc()); await bekle(100); e = await ekran();
T('B2 bugünün kaydı yeniden açılınca DONUK (girişler kilitli, "Günü Kaydet" yok); "📱 Yerel kayıt" etiketi; yönetici için "✏️ Değiştir (gerekçeli)" var', e.donuk && e.kilitli && !e.kaydetBtn && /Yerel kayıt/.test(e.dogrulama) && e.duzBtn, e);
await ev(() => { $('gs-nakitTL').disabled = false; $('gs-nakitTL').value = 1; }); await kaydet();
T('B3 donuk kayıt kaydetme yoluyla (kilit DOM\'dan kaldırılsa bile) DEĞİŞMEZ', JSON.stringify(await kayit(BUGUN)) === R1);
await ev(() => { db.kurUSD = 50; db.kurDamgaUSD = { v: 50, t: Date.now() }; gunSonuAc(); gsDuzenAc(); }); e = await ekran();
T('B4 değiştirme ekranı: girişler açık ve kayıttaki sayımla dolu, gerekçe alanı var, kur kutusu KAYITTAKİ kur (40; bugünkü 50 değil)', !e.kilitli && e.deger.nakitTL === '990' && e.gerekceAlan && /\$ 40,00/.test(e.kur) && !/50,00/.test(e.kur), e);
await gir({ nakitTL: 1000, nakitUSD: 9 }); const bG = []; for (const g of ['', 'kısa söz', 'aaaaaaaaaaaa', '1234567 89012']) { await gir({}, g); await kaydet(); bG.push((await ekran()).mesaj); }
T('B5 gerekçesiz / kısa / anlamsız gerekçeyle değişiklik ENGELLENDİ, kayıt aynı; açık mesaj', JSON.stringify(await kayit(BUGUN)) === R1 && /zorunlu/.test(bG[0]) && /10 karakter/.test(bG[1]) && /anlamlı/.test(bG[2]) && /anlamlı/.test(bG[3]), bG);
await gir({ nakitTL: 990, nakitUSD: 10 }, 'aynı değerlerle deneme'); await kaydet(); e = await ekran();
T('B6 sayım değişmeden "değişiklik" kaydedilmez', /değişmedi/.test(e.mesaj) && JSON.stringify(await kayit(BUGUN)) === R1, e.mesaj);
await gir({ nakitTL: 1000, nakitUSD: 9 }, 'çekmecede unutulan para bulundu'); e = await ekran(); await kaydet(); r = await kayit(BUGUN);
T('B7 gerekçeli değişiklik: fark KAYITTAKİ kur (40) ve KAYITTAKİ beklenenle (−40; bugünkü kurla −50 olurdu); beklenen / kur / kur zamanı aynı; geçmişte eski {990, $10, −10} → yeni {1000, $9, −40}, gerekçe, kullanıcı, zaman',
  /40 eksik/.test(e.top) && r.fark === -40 && r.kur.USD === 40 && JSON.stringify(r.beklenen) === JSON.stringify(JSON.parse(R1).beklenen) && JSON.stringify(r.kurZaman) === JSON.stringify(JSON.parse(R1).kurZaman)
    && r.yerelGecmis.length === 2 && r.yerelGecmis[1].tur === 'degisiklik' && r.yerelGecmis[1].eski.sayim.nakitTL === 990 && r.yerelGecmis[1].eski.fark === -10 && r.yerelGecmis[1].yeni.fark === -40
    && r.yerelGecmis[1].gerekce === 'çekmecede unutulan para bulundu' && r.yerelGecmis[1].tarih > 0 && 'kul' in r.yerelGecmis[1] && JSON.stringify(r.yerelGecmis[0]) === JSON.stringify(JSON.parse(R1).yerelGecmis[0]), { top: e.top, r });
await ev(() => gunSonuAc()); e = await ekran();
T('B8 ikinci değişiklik de geçmişe eklenir; ekranda "Değişiklik geçmişi (2)" ve gerekçe', /Değişiklik geçmişi \(2\)/.test(e.gecmis) && /çekmecede unutulan para bulundu/.test(e.gecmis) && /990/.test(e.gecmis), e.gecmis.slice(0, 300));
await ev(() => { db.personelMod = true; gunSonuAc(); }); e = await ekran(); const pm = await ev(() => { gsDuzenAc(); return _gsDuzen; });
T('B9 yönetici / ortak olmayan (personel modu): "Değiştir" yok, açık neden; değiştirme ekranı açılmaz', !e.duzBtn && /yönetici ve ortak/.test(e.degisemez) && pm === false, e);
await ev(() => { db.personelMod = false; db.kurUSD = 40; db.kurDamgaUSD = { v: 40, t: Date.now() }; save(); });
// geçmiş gün
await ev(D => gunSonuAc(D), DUN); await gir({ nakitTL: 0 }); await kaydet(); e = await ekran();
T('B10 kaydı olmayan geçmiş gün: gerekçe alanı var; gerekçesiz geç kayıt ENGELLENDİ', e.gerekceAlan && /zorunlu/.test(e.mesaj) && !(await kayit(DUN)), e);
await gir({ nakitTL: 0 }, 'dünün sayımı ertesi gün girildi'); await kaydet(); r = await kayit(DUN);
T('B11 gerekçeli geç kayıt: "gec" türü, gerekçe yerel geçmişte', r && r.yerelGecmis[0].tur === 'gec' && r.yerelGecmis[0].gerekce === 'dünün sayımı ertesi gün girildi' && r.dogrulama === 'yerel', r);
await ev(D => gunSonuAc(D), DUN); e = await ekran(); const dunJ = JSON.stringify(r); await ev(() => { _gsDuzen = true; gunSonuCiz(); }); await gir({ nakitTL: 5 }, 'zorla değiştirme denemesi yapıldı'); await kaydet();
T('B12 bulutsuz cihazda geçmiş günün kaydı DEĞİŞTİRİLEMEZ: "Değiştir" yok (sunucu doğrulaması gerekir), zorla açılsa bile kaydetme reddedilir', !e.duzBtn && /sunucu doğrulaması/.test(e.degisemez) && JSON.stringify(await kayit(DUN)) === dunJ, e.degisemez);
// v202 öncesi kayıt (bugün) — eski cihazdan eşitlenmiş gibi
await ev(G => { db.gunSonu = db.gunSonu.filter(x => x.gun !== G); db.gunSonu.push({ id: 'gs-eski1', gun: G, key: 'hepsi', lokId: null, sayim: { nakitTL: 900, nakitUSD: 48 }, beklenen: { nakitTL: 900, nakitUSD: 50, nakitEUR: 0, pos: 0, havale: 0, cek: 0 }, sayilanNakit: 900, beklenenNakit: 900, fark: -80, tarih: G + 3600000 }); save(); gunSonuAc(); }, BUGUN);
e = await ekran(); await ev(() => gsDuzenAc()); await gir({ nakitUSD: 50 }); const eT = await ekran(); await gir({}, 'dolar kasası yeniden sayıldı'); await kaydet(); r = await kayit(BUGUN);
T('B13 v202 öncesi (kursuz) kayıt: "doğrulanmamış" etiketi; değişiklikte toplam fark "hesaplanamaz" (bugünkü kur kullanılmaz); yerel geçmiş = [geçiş (eski değerler, kullanıcı / zaman uydurulmadı), değişiklik]',
  /Doğrulanmamış/.test(e.dogrulama) && /hesaplanamaz/.test(eT.top) && r.fark === null && r.yerelGecmis.length === 2 && r.yerelGecmis[0].tur === 'gecis' && r.yerelGecmis[0].kul === null && r.yerelGecmis[0].yeni.fark === -80
    && r.yerelGecmis[0].tarih === BUGUN + 3600000 && r.yerelGecmis[1].eski.sayim.nakitUSD === 48 && r.yerelGecmis[1].yeni.sayim.nakitUSD === 50 && !r.kur, { e: e.dogrulama, top: eT.top, r });

// ===== C — bulut (sahte sunucu: bellek içi Firestore; GERÇEK modül) =====
await ev(() => { db.gunSonu = []; save();
  /* sahte Firestore (compat API'nin modülün kullandığı kadarı): belge yolu → veri; işlem (transaction) tek seferde uygulanır */
  const S = window.__S = { d: {}, cagri: 0, red: false, cevrimdisi: false, yavas: false, now: () => Date.now() };
  const kopya = v => JSON.parse(JSON.stringify(v));
  const snap = (p, v) => ({ exists: !!v, id: p.split('/').pop(), data: () => (v ? kopya(v) : undefined) });
  const kontrol = () => { S.cagri++; if (S.cevrimdisi) { const e = new Error('Failed to get document because the client is offline.'); e.code = 'unavailable'; throw e; } };
  const doc = p => ({ path: p, id: p.split('/').pop(), collection: c => col(p + '/' + c), get: async () => { kontrol(); return snap(p, S.d[p]); } });
  const col = p => ({ doc: id => doc(p + '/' + id), where: (f, op, v) => ({ get: async () => { kontrol();
    const docs = Object.keys(S.d).filter(k => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/') && (op === '==' ? S.d[k][f] === v : S.d[k][f] >= v)).map(k => snap(k, S.d[k])); return { docs }; } }) });
  const fs = { collection: c => col(c), runTransaction: async fn => { kontrol(); const w = []; const out = await fn({ get: async r => snap(r.path, S.d[r.path]), set: (r, v) => w.push([r.path, v]) });
    /* kuralların yerine geçmez; yalnız "sunucu reddi" ve "ilk kayıt yalnız bugün" taklit edilir */
    const red = () => { const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; throw e; };
    if (S.red) red(); for (const [pp, v] of w) { if (pp.includes('/gunSonuGecmis/') && S.d[pp]) red(); if (v.tur === 'ilk' && v.gun !== gunGun0(S.now())) red(); }
    const z = S.now(); for (const [pp, v] of w) S.d[pp] = { ...kopya(v), z };
    if (S.yavas) await new Promise(r => setTimeout(r, 1500)); return out; } };
  S.fs = fs; S.uid = 'u-yonetici';
  window._gsArkaTest = null; bulutKul = { uid: 'u-yonetici', rol: 'admin', ad: 'Sentetik Yönetici' };
  return true; });
await ev(async () => { const M = await _gsMotor(); const ctx = { fs: __S.fs, FV: { serverTimestamp: () => '__ZAMAN__' }, iid: 'iqbasics', uid: 'u-yonetici', mail: 'yonetici@ornek.test', uyg: 202 };
  window._gsArkaTest = { uid: 'u-yonetici', yaz: i => M.bulutYaz(ctx, i, { sureSn: 1 }), oku: a => M.gecmisOku(ctx, a, { sureSn: 1 }), basliklar: g => M.basliklarOku(ctx, g, { sureSn: 1 }) }; });
const sv = (yol) => ev(y => { const v = __S.d['isletme/iqbasics/' + y]; return v ? JSON.parse(JSON.stringify(v)) : null; }, yol);
const a = BUGUN + '_hepsi';
await ev(async () => { gunSonuAc(); await _gsSunucuTazele(); }); await gir({ nakitTL: 990, nakitUSD: 10 }); const k1 = await kaydet(); e = await ekran(); r = await kayit(BUGUN);
let b = await sv('gunSonuGuncel/' + a), g0 = await sv('gunSonuGecmis/' + a + '~0');
T('C1 bulut: ilk kayıt SUNUCUYA yazıldı (güncel + geçmiş sürüm 0, kullanıcı kimliği, ad, e-posta, sunucu zamanı); onaydan SONRA kopya ("sunucu", sürüm 0); ekran donuk + ✅',
  k1 === true && b && b.rev === 0 && b.tur === 'ilk' && b.fark === -10 && g0 && g0.kul === 'u-yonetici' && g0.kulMail === 'yonetici@ornek.test' && g0.z > 0 && r && r.dogrulama === 'sunucu' && r.rev === 0 && e.donuk && /Sunucuda doğrulanmış/.test(e.dogrulama), { k1, b, g0, r, e });
// sunucuya ulaşılamıyor (cihaz çevrimiçi sanıyor)
await ev(() => { __S.cevrimdisi = true; gunSonuAc(); gsDuzenAc(); }); await gir({ nakitTL: 1000, nakitUSD: 10 }, 'kasa yeniden sayıldı, fark yok'); const k2 = await kaydet(); e = await ekran();
let t = await ev(a => _gsTaslaklar()[a] || null, a); r = await kayit(BUGUN); b = await sv('gunSonuGuncel/' + a);
T('C2 sunucuya ulaşılamadı → TASLAK ("bekliyor"), ekranda "KESİNLEŞMEDİ"; ekrandaki kayıt hâlâ sunucudaki sürüm 0, kopya ve sunucu DEĞİŞMEDİ', !k2 && t && t.durum === 'bekliyor' && t.sayim.nakitTL === 1000 && /KESİNLEŞMEDİ/.test(e.taslak) && e.donuk && e.deger.nakitTL === '990' && r.rev === 0 && r.sayim.nakitTL === 990 && b.rev === 0, { k2, t, e, r, b });
T('C3 bekleyen taslak varken ikinci değişiklik açılmaz (önce gönder / düzenle / sil)', !(await ekran()).duzBtn && /taslak var/.test((await ekran()).degisemez));
await ev(() => { __S.cevrimdisi = false; window.dispatchEvent(new Event('online')); }); await bekle(400); t = await ev(a => _gsTaslaklar()[a] || null, a); b = await sv('gunSonuGuncel/' + a); r = await kayit(BUGUN);
T('C4 bağlantı gelince taslak KENDİLİĞİNDEN gönderildi: sunucuda sürüm 1 (gerekçe, eski 990 → yeni 1000), kopya güncellendi, taslak silindi', !t && b.rev === 1 && r.rev === 1 && r.sayim.nakitTL === 1000 && (await sv('gunSonuGecmis/' + a + '~1')).eski.sayim.nakitTL === 990, { t, b, r });
// cihaz çevrimdışı (tarayıcı): sunucu hiç denenmez
await ctx.setOffline(true); const c0 = await ev(() => __S.cagri); await ev(() => { gunSonuAc(); gsDuzenAc(); }); await gir({ nakitTL: 1001, nakitUSD: 10 }, 'internet yokken yeniden sayıldı'); await kaydet();
t = await ev(a => _gsTaslaklar()[a] || null, a); const c1 = await ev(() => __S.cagri);
await ev(D => gunSonuAc(D), DUN); await gir({ nakitTL: 7 }, 'dünün sayımı çevrimdışı girildi'); const k5 = await kaydet(); e = await ekran(); const tDun = await ev(D => _gsTaslaklar()[D + '_hepsi'] || null, DUN);
T('C5 tarayıcı çevrimdışı: bugünkü değişiklik sunucu DENENMEDEN taslak; geçmiş gün kaydı ENGELLENDİ (internet gerekli), taslak yok, girilen değer ve gerekçe ekranda',
  t && t.durum === 'bekliyor' && c1 === c0 && !k5 && /internet bağlantısı/.test(e.mesaj) && !tDun && e.deger.nakitTL === '7' && e.gerekceAlan, { t, c0, c1, e, tDun });
await ctx.setOffline(false); await ev(() => _gsTaslakGonder(true)); await bekle(200); b = await sv('gunSonuGuncel/' + a);
T('C6 bağlantı geri geldi → bekleyen bugünkü taslak gönderildi (sürüm 2)', b.rev === 2 && b.sayim.nakitTL === 1001 && !(await ev(a => _gsTaslaklar()[a] || null, a)), b);
// zaman aşımı ama sunucuya yazılmış → yeniden gönderimde çift kayıt yok
await ev(() => { __S.yavas = true; gunSonuAc(); gsDuzenAc(); }); await gir({ nakitTL: 1002, nakitUSD: 10 }, 'yavaş bağlantıda kaydedildi'); const k7 = await kaydet(); t = await ev(a => _gsTaslaklar()[a] || null, a);
await bekle(1700); await ev(() => { __S.yavas = false; }); await ev(a => gsTaslakGonder(a), a); await bekle(100);
const say = await ev(a => Object.keys(__S.d).filter(k => k.includes('/gunSonuGecmis/' + a + '~')).length, a); b = await sv('gunSonuGuncel/' + a);
T('C7 sunucu geç yanıt verdi (zaman aşımı, ama yazılmıştı) → taslak "bekliyor" (sonuç belirsiz); yeniden gönderimde AYNI yazım tanındı: ÇİFT SÜRÜM YOK (4 sürüm), taslak silindi',
  !k7 && t && t.durum === 'bekliyor' && /belirsiz/.test(t.mesaj) && say === 4 && b.rev === 3 && b.sayim.nakitTL === 1002 && !(await ev(a => _gsTaslaklar()[a] || null, a)), { k7, t, say, b });
// başka cihaz araya girdi: bu cihazın değişikliği ESKİ sürüme dayanıyor → sessizce ezmez, çakışma taslağı
await ev(() => { gunSonuAc(); gsDuzenAc(); }); await gir({ nakitTL: 1003, nakitUSD: 10 }, 'bu cihazda yeniden sayıldı');
await ev(async (g) => { const M = await _gsMotor(); await M.bulutYaz({ fs: __S.fs, FV: { serverTimestamp: () => '__ZAMAN__' }, iid: 'iqbasics', uid: 'u-ortak', mail: 'ortak@ornek.test', uyg: 202 },
  { gun: g, lok: 'hepsi', sayim: { nakitTL: 1004, nakitUSD: 10 }, gerekce: 'ortak araya girip yeniden saydı', onceRev: 3 }); }, BUGUN);
const k7b = await kaydet(); t = await ev(a => _gsTaslaklar()[a] || null, a); b = await sv('gunSonuGuncel/' + a); e = await ekran();
T('C7b başka cihaz araya girdi (sürüm 4) → bu cihazın sürüm 3\'e dayanan değişikliği sunucuya YAZILMADI (sessiz ezme yok): "çakışma" taslağı, değeri (1003) korunur, sunucuda ortağın değeri',
  !k7b && t && t.durum === 'cakisma' && t.sayim.nakitTL === 1003 && b.rev === 4 && b.sayim.nakitTL === 1004 && b.kul === 'u-ortak' && /başka bir cihazda değişti/.test(e.taslak), { k7b, t, b });
await ev(a => gsTaslakDuzenle(a), a); e = await ekran(); const k7c = await kaydet(); b = await sv('gunSonuGuncel/' + a); const g5 = await sv('gunSonuGecmis/' + a + '~5');
T('C7c çakışma çözümü: taslak güncel kayıt üzerine açıldı (değer + gerekçe dolu) → sürüm 5, eski = ortağın 1004, yeni = 1003; taslak silindi',
  e.deger.nakitTL === '1003' && k7c === true && b.rev === 5 && g5.eski.sayim.nakitTL === 1004 && g5.yeni.sayim.nakitTL === 1003 && !(await ev(a => _gsTaslaklar()[a] || null, a)), { e: e.deger, k7c, b, g5 });
// kurallar yayınlanmamış (sunucu reddi)
await ev(() => { __S.red = true; }); await ev(D => gunSonuAc(D), DUN - GUN); await gir({ nakitTL: 3 }, 'kurallar yokken geç kayıt denemesi'); const k8 = await kaydet(); e = await ekran(); const a8 = (DUN - GUN) + '_hepsi';
t = await ev(a => _gsTaslaklar()[a] || null, a8); const kop8 = await kayit(DUN - GUN);
T('C8 sunucu reddetti (kurallar yayınlanmamış / yetki yok) → KESİNLEŞMİŞ gösterilmez: taslak "red", açık mesaj, kopya yazılmadı, girilen değer taslakta', !k8 && t && t.durum === 'red' && /kuralları henüz yayınlanmamış/.test(e.taslak) && !kop8 && !e.donuk && t.sayim.nakitTL === 3, { k8, t, e, kop8 });
await ev(() => { __S.red = false; }); await ev(a => gsTaslakGonder(a), a8); b = await sv('gunSonuGuncel/' + a8);
T('C9 kurallar gelince "Şimdi gönder" → geç kayıt kabul, taslak silindi', b && b.tur === 'gec' && !(await ev(a => _gsTaslaklar()[a] || null, a8)), b);
// dün çevrimdışı alınmış "ilk" taslak: gün kapandı → reddedilir → gerekçeyle geç kayıt
const a9 = (DUN - 2 * GUN) + '_hepsi';
await ev(([a, g]) => { localStorage.setItem(KEY + '_gsTaslak', JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY + '_gsTaslak') || '{}'), [a]: { a, gun: g, lok: 'hepsi', tur: 'ilk', sayim: { nakitTL: 4 }, gerekce: null, beklenen: { nakitTL: 0 }, kur: { USD: 40, EUR: 45 }, kurZaman: { USD: 0, EUR: 0 }, onceRev: null, gecis: null, t: g + 3600000, uid: 'u-yonetici', bugun: true, durum: 'bekliyor', mesaj: 'internet yok' } })); }, [a9, DUN - 2 * GUN]);
await ev(() => _gsTaslakGonder(true)); await bekle(100); t = await ev(a => _gsTaslaklar()[a] || null, a9);
await ev(D => gunSonuAc(D), DUN - 2 * GUN); e = await ekran(); await ev(a => gsTaslakDuzenle(a), a9); const e9 = await ekran(); await gir({}, 'gün sonu internet yokken alınmıştı'); const k9 = await kaydet(); b = await sv('gunSonuGuncel/' + a9);
T('C10 çevrimdışı alınmış "ilk" taslak gün kapandıktan sonra gönderilince REDDEDİLDİ → "Gün kapandı" (kendiliğinden geç kayda çevrilmez); Düzenle → değerler dolu, gerekçe istenir → GEÇ kayıt kabul',
  t && t.durum === 'gecKaldi' && /Gün kapandı/.test(e.taslak) && e9.deger.nakitTL === '4' && e9.gerekceAlan && k9 === true && b && b.tur === 'gec' && b.sayim.nakitTL === 4, { t, e: e.taslak, e9, k9, b });
// eski cihaz kopyası farklı + zincir bozuk + saat sapması
await ev(a => { const r = db.gunSonu.find(x => x.anahtar === a); Object.assign(r, { sayim: { nakitTL: 5 }, sayilanNakit: 5, fark: -995 }); save(); }, a);
await ev(async () => { gunSonuAc(); await _gsSunucuTazele(); }); e = await ekran();
T('C11 eski sürüm cihaz kopyayı değiştirdi → ekranda SUNUCUDAKİ doğrulanmış değer (1003) + açık uyarı (kopyadaki 5 TL esas alınmadı)', e.deger.nakitTL === '1003' && /FARKLI/.test(e.kopyaUyari) && /₺5/.test(e.kopyaUyari) && /Sunucuda doğrulanmış/.test(e.dogrulama), e);
await ev(a => { __S.d['isletme/iqbasics/gunSonuGecmis/' + a + '~1'].eski.sayim.nakitTL = 1; }, a); await ev(async () => { gunSonuAc(); await _gsSunucuTazele(); }); e = await ekran();
T('C12 geçmiş sunucuda kural dışı değiştirilmiş (zincir kopuk) → açık uyarı', /tutarsız/.test(e.zincirUyari) && /zincirlenmiyor/.test(e.zincirUyari), e.zincirUyari);
await ev(a => { __S.d['isletme/iqbasics/gunSonuGecmis/' + a + '~1'].eski.sayim.nakitTL = 990; const o = _gsOnb(); o.saatFark = 10 * 60000; _gsOnbYaz(o); }, a); await ev(async () => { gunSonuAc(); await _gsSunucuTazele(); }); e = await ekran();
T('C13 cihaz saati sunucudan 10 dk geride → uyarı ("Bugün" sunucu saatine göre)', /10 dk geride/.test(e.saat) && !e.zincirUyari, e.saat);
await ev(() => { const o = _gsOnb(); delete o.saatFark; _gsOnbYaz(o); });
// başka kullanıcının taslağı + mağaza rolü
const a10 = (DUN - 3 * GUN) + '_hepsi';
await ev(([a, g]) => { const o = _gsTaslaklar(); o[a] = { a, gun: g, lok: 'hepsi', tur: 'gec', sayim: { nakitTL: 8 }, gerekce: 'başka kullanıcının geç kaydı', beklenen: { nakitTL: 0 }, kur: { USD: 40, EUR: 45 }, kurZaman: { USD: 0, EUR: 0 }, onceRev: null, gecis: null, t: Date.now(), uid: 'u-baska', bugun: false, durum: 'bekliyor', mesaj: '' }; localStorage.setItem(KEY + '_gsTaslak', JSON.stringify(o)); }, [a10, DUN - 3 * GUN]);
await ev(() => _gsTaslakGonder(true)); await bekle(100); t = await ev(a => _gsTaslaklar()[a] || null, a10);
T('C14 başka kullanıcının bu cihazda kalan taslağı bu kullanıcı adına GÖNDERİLMEZ (taslak korunur)', t && /başka bir kullanıcıya ait/.test(t.mesaj) && !(await sv('gunSonuGuncel/' + a10)), t);
await ev(a => _gsTaslakSil(a), a10);
await ev(async () => { bulutKul.rol = 'magaza'; gunSonuAc(); await _gsSunucuTazele(); }); e = await ekran(); const mz = await ev(() => { gsDuzenAc(); return _gsDuzen; });
T('C15 mağaza rolü: "Değiştir" yok (yalnız yönetici / ortak), değiştirme ekranı açılmaz', !e.duzBtn && /yönetici ve ortak/.test(e.degisemez) && mz === false, e.degisemez);
await ev(() => { bulutKul.rol = 'admin'; closeM(); });

// ===== D — sürüm, önbellek, kural bloğu =====
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const N = (html.match(/APP_SURUM = '2026\.07\.24-(\d+)'/) || [])[1], C = (sw.match(/const CACHE = 'iqbasics-v(\d+)'/) || [])[1];
T('D1 sürüm ve önbellek aynı numara; gün sonu motoru İSTEĞE BAĞLI önbellek listesinde (kritik liste yalnız renk motoru — test 30 / 36)', N && N === C && /const ISTEGE_BAGLI = \[[^\]]*'\.\/js\/gunsonu-gecmis\.mjs'/.test(sw) && !/const KRITIK = \[[^\]]*gunsonu/.test(sw), { N, C });
const blok = f => { const s = fs.readFileSync(path.join(ROOT, f), 'utf8'); const i = s.indexOf('// >>> v202 GÜN SONU'), j = s.indexOf('// <<< v202 GÜN SONU'); return i > 0 && j > i ? s.slice(i, j) : ''; };
const b1 = blok('firestore.v2.rules'); /* v209: eski firestore.rules kaldırıldı — tek kural dosyası */
T('D2 gün sonu kural bloğu kural dosyasında (firestore.v2.rules) yerinde; eski firestore.rules yok; temel korumalar yerinde (geçmiş güncellenemez / silinemez, güncel kayıt silinemez, sunucu zamanı, atomik bağ, sıra, kimlik)',
  b1.length > 3000 && !fs.existsSync(path.join(ROOT, 'firestore.rules')) && /match \/isletme\/\{iid\}\/gunSonuGecmis\/\{id\} \{[\s\S]*?allow update, delete: if false;/.test(b1) && /gunSonuGuncel\/\{a\} \{[\s\S]*?allow delete: if false;/.test(b1)
    && /d\.z == request\.time/.test(b1) && /getAfter\(/.test(b1) && /d\.kul == request\.auth\.uid/.test(b1) && /request\.resource\.data\.rev == resource\.data\.rev \+ 1/.test(b1) && /d\.kulAd == gsKulAd\(\)/.test(b1), { b1: b1.length });

// ===== E =====
T('E1 bütün gün sonu işlemlerinden sonra ürün / stok, cari, kasa hesapları, kasa hareketleri, satış, çek, POS DEĞİŞMEDİ', (await defter()) === D0);
T('Z sayfa hatası yok', HATA.length === 0, HATA);
console.log(`\n${ok} PASS, ${fail} FAIL`);
await br.close(); srv.close();
process.exit(fail ? 1 : 0);
