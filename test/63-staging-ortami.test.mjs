// Test 63 — STAGING ORTAMI (v193): ortam seçimi, canlı Firebase'e yanlışlıkla bağlanma engelleri, staging paketi (staging/paketle.mjs) ve örnek
// işletme verisi (staging/ornek-isletme.json). Gerçek Firebase'e / ağa ÇIKMAZ: sayfa gerçek adreslerde açılmış gibi YEREL dosyalardan sunulur
// (canlı: kucaribrl.github.io, staging: <proje>.web.app, yerel: localhost); firebase yerine her initializeApp çağrısını KAYDEDEN sahte nesne kullanılır.
// O1 canlı adres → canlı proje · O2 yerel varsayılan geriye uyumlu · O3 yerelde ?ortam=staging → staging, ayarsızken bulut kapalı, şerit, veri ayrı ·
// O4 ?ortam=canli geri alır · O5 staging paketi staging adresinde → staging projesine bağlanır · O6 staging paketi CANLI adrese yüklenirse bulut KAPALI,
// initializeApp hiç çağrılmaz · O7 staging paketine elle canlı bilgi yazılsa bile bağlanmaz · O8 paketleme canlı / şüpheli kimliği reddeder, paket yalnız
// staging projesine dağıtılabilir · O9 örnek işletme verisi: 2 mağaza + 3 depo, TL / USD / EUR hesaplar, stoklar tutarlı, sentetik, Bulut 2'ye yüklenebilir.
import { chromium } from 'playwright';
import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
import { paketle, yapilandirmaDenetle, CANLI_PROJE } from '../staging/paketle.mjs';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), 'iq-staging-'));
const SP = 'iqbasics-staging-t63';
const CFG = { apiKey: 'staging-test-anahtar', authDomain: SP + '.firebaseapp.com', projectId: SP, storageBucket: SP + '.firebasestorage.app', messagingSenderId: '1', appId: '1:1:web:t63' };
const PAKET = path.join(GECICI, 'paket'); paketle({ yapilandirma: CFG, cikti: PAKET });

const br = await chromium.launch();
const HATA = [];
/* host → kök klasör; github.io altında /kodluyoruzilkrepo/ öneki */
async function ac(url, kok, { once = null } = {}) {
  const c = await br.newContext({ serviceWorkers: 'block' });
  await c.route('**/*', (r) => { const u = new URL(r.request().url());
    if (!['kucaribrl.github.io', 'localhost', SP + '.web.app'].includes(u.hostname)) return r.abort();
    let y = decodeURIComponent(u.pathname).replace(/^\/kodluyoruzilkrepo/, ''); if (y === '/' || y === '') y = '/index.html'; if (y.includes('sw.js')) return r.fulfill({ status: 404, body: '' });
    const p = path.join(kok, y); if (!p.startsWith(kok) || !fs.existsSync(p)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: /\.m?js$/.test(p) ? 'text/javascript' : /\.json$/.test(p) ? 'application/json' : 'text/html', body: fs.readFileSync(p) }); });
  /* sahte firebase: SDK betikleri engellendi; her initializeApp kaydedilir (proje kimliği) */
  await c.addInitScript(() => { window.__ia = []; window.firebase = { apps: [], initializeApp(cfg, ad) { window.__ia.push(cfg && cfg.projectId); const a = { name: ad || '[DEFAULT]', options: cfg }; this.apps.push(a); return a; },
    firestore() { return { enablePersistence: () => Promise.resolve(), collection: () => ({}) }; }, auth() { return { currentUser: null, onAuthStateChanged() {} }; } }; });
  if (once) await c.addInitScript(once);
  const p = await c.newPage(); p.on('pageerror', e => HATA.push(url + ': ' + e.message));
  await p.goto(url); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam', null, { timeout: 20000 });
  return { c, p }; }
const durum = (p) => p.evaluate(() => ({ ortam: ORTAM, proje: FB_CONFIG.projectId, hata: _ortamHatasi(FB_CONFIG), bulutVar: bulutVar(), key: KEY, serit: (document.getElementById('ortam-serit') || {}).textContent || '', baslik: document.title }));
const baglan = (p) => p.evaluate(() => { let b = false; try { b = bulutBaslat(); } catch (e) { b = 'hata:' + e.message; } return { b, ia: window.__ia.slice() }; });

// ---------- O1 canlı adres ----------
{ const { c, p } = await ac('https://kucaribrl.github.io/kodluyoruzilkrepo/', ROOT); const d = await durum(p), b = await baglan(p);
  T('O1 canlı adres (kucaribrl.github.io): ortam CANLI, proje iq-basics, şerit yok, veri anahtarı değişmedi (oztekstil_v2); bulut canlı projeye bağlanır', d.ortam === 'canli' && d.proje === CANLI_PROJE && !d.hata && !d.serit && d.key === 'oztekstil_v2' && b.b === true && b.ia.join() === CANLI_PROJE, { d, b });
  await c.close(); }
// ---------- O2 yerel varsayılan ----------
{ const { c, p } = await ac('http://localhost/', ROOT); const d = await durum(p);
  T('O2 yerel adres işaretsiz: geriye uyumlu (canlı yapılandırma, mevcut testler ve araçlar değişmeden çalışır)', d.ortam === 'canli' && d.key === 'oztekstil_v2', d); await c.close(); }
// ---------- O3 yerelde ?ortam=staging ----------
{ const { c, p } = await ac('http://localhost/', ROOT);
  await p.evaluate(() => { db.cariler.push({ id: 99999, ad: 'CANLI VERİ (dokunulmamalı)', tip: 'musteri', bakiye: 0 }); save(); });   /* canlı kipte uygulamanın kendi kaydı */
  const canli0 = await p.evaluate(() => localStorage.getItem('oztekstil_v2'));
  await p.goto('http://localhost/?ortam=staging'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam');
  const d = await durum(p), b = await baglan(p); await p.evaluate(() => { try { save(); } catch (e) {} });
  const canli1 = await p.evaluate(() => localStorage.getItem('oztekstil_v2'));
  T('O3 yerelde ?ortam=staging: ortam STAGING, staging ayarları boşken bulut KAPALI ("ayarları henüz girilmedi"), initializeApp HİÇ çağrılmadı', d.ortam === 'staging' && /henüz girilmedi/.test(d.hata) && d.bulutVar === false && b.b === false && b.ia.length === 0, { d, b });
  T('O3 ekranda mor "🧪 STAGING" şeridi ve başlıkta [STAGING]; staging verisi AYRI anahtarda (oztekstil_v2_staging), canlı yerel veri DEĞİŞMEDİ', /STAGING — test ortamı/.test(d.serit) && /^\[STAGING\]/.test(d.baslik) && d.key === 'oztekstil_v2_staging' && canli0 === canli1 && /CANLI VERİ/.test(canli1), { serit: d.serit, key: d.key });
  // ---------- O4 ?ortam=canli geri alır ----------
  await p.goto('http://localhost/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam'); const d2 = await durum(p);
  await p.goto('http://localhost/?ortam=canli'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam'); const d3 = await durum(p);
  T('O4 seçim cihazda hatırlanır (işaretsiz açılışta da staging); ?ortam=canli ile geri alınır', d2.ortam === 'staging' && d3.ortam === 'canli' && !d3.serit, { d2: d2.ortam, d3: d3.ortam });
  await c.close(); }
// ---------- O5 staging paketi staging adresinde ----------
{ const { c, p } = await ac('https://' + SP + '.web.app/', path.join(PAKET, 'hosting')); const d = await durum(p), b = await baglan(p);
  T('O5 staging paketi staging adresinde: ortam STAGING, proje ' + SP + ', bulut YALNIZ staging projesine bağlanır, şeritte proje adı', d.ortam === 'staging' && d.proje === SP && !d.hata && b.b === true && b.ia.join() === SP && d.serit.includes(SP), { d, b });
  await c.close(); }
// ---------- O6 staging paketi CANLI adrese yüklenmiş ----------
{ const { c, p } = await ac('https://kucaribrl.github.io/kodluyoruzilkrepo/', path.join(PAKET, 'hosting')); const d = await durum(p), b = await baglan(p);
  T('O6 staging paketi YANLIŞLIKLA canlı adrese yüklendi: bulut KAPALI ("CANLI adreste açıldı"), initializeApp HİÇ çağrılmadı (ne canlı ne staging), kırmızı şerit', d.ortam === 'hatali' && /CANLI adreste/.test(d.hata) && b.b === false && b.ia.length === 0 && /⛔/.test(d.serit), { d, b });
  await c.close(); }
// ---------- O7 staging paketine elle canlı bilgi yazılmış ----------
{ const bozuk = path.join(GECICI, 'bozuk'); fs.cpSync(path.join(PAKET, 'hosting'), bozuk, { recursive: true });
  const ix = path.join(bozuk, 'index.html'); fs.writeFileSync(ix, fs.readFileSync(ix, 'utf8').replace('"projectId":"' + SP + '"', '"projectId":"' + CANLI_PROJE + '"').replace('"authDomain":"' + SP + '.firebaseapp.com"', '"authDomain":"' + CANLI_PROJE + '.firebaseapp.com"'));
  const { c, p } = await ac('https://' + SP + '.web.app/', bozuk); const d = await durum(p), b = await baglan(p);
  T('O7 staging paketine elle CANLI proje bilgisi yazılsa bile: "Staging CANLI projeye bağlanamaz", bağlantı yok', d.ortam === 'staging' && /CANLI projeye bağlanamaz/.test(d.hata) && b.b === false && b.ia.length === 0, { d, b });
  await c.close(); }
// ---------- O8 paketleme ----------
{ const red = (c) => { try { paketle({ yapilandirma: c, cikti: path.join(GECICI, 'x') }); return null; } catch (e) { return e.message; } };
  const r1 = red({ ...CFG, projectId: CANLI_PROJE, authDomain: CANLI_PROJE + '.firebaseapp.com', storageBucket: CANLI_PROJE + '.firebasestorage.app' }), r2 = red({ ...CFG, projectId: 'iqbasics-yeni', authDomain: 'iqbasics-yeni.firebaseapp.com' }),
    r3 = red({ ...CFG, authDomain: 'baska-staging.firebaseapp.com' }), r4 = red({ ...CFG, apiKey: '' });
  T('O8 paketleme REDDEDER: canlı proje, adında staging / test geçmeyen kimlik, uyuşmayan authDomain, eksik alan', /CANLI proje/.test(r1 || '') && /staging" ya da "test"/.test(r2 || '') && /authDomain/.test(r3 || '') && /apiKey boş/.test(r4 || '') && yapilandirmaDenetle(CFG).length === 0, { r1, r2, r3, r4 });
  const fj = JSON.parse(fs.readFileSync(path.join(PAKET, 'firebase.json'), 'utf8')), rc = JSON.parse(fs.readFileSync(path.join(PAKET, '.firebaserc'), 'utf8')), dg = fs.readFileSync(path.join(PAKET, 'DAGITIM.txt'), 'utf8');
  const komut = dg.split('\n').filter(l => /firebase deploy/.test(l));
  T('O8 paket: firebase.json (barındırma hosting/, kurallar v2, dizinler, storage, işlevler nodejs22), .firebaserc YALNIZ staging, dağıtım komutlarının hepsi --project ' + SP + '; canlı projeye komut yok',
    fj.hosting.public === 'hosting' && fj.firestore.rules === 'firestore.v2.rules' && fj.firestore.indexes === 'firestore.v2.indexes.json' && fj.storage.rules === 'storage.rules' && fj.functions[0].runtime === 'nodejs22'
    && Object.values(rc.projects).every(v => v === SP) && komut.length === 3 && komut.every(l => l.includes('--project ' + SP) && !l.includes('--project ' + CANLI_PROJE)), { fj, rc, komut });
  const fnler = fs.readdirSync(path.join(PAKET, 'functions/bulut2')).sort(), host = fs.readdirSync(path.join(PAKET, 'hosting')).sort();
  T('O8 paket içeriği: işlevler ortak mantığıyla (8 modül), barındırmada uygulama dosyaları; kural / işlev dosyaları barındırmaya KOPYALANMADI; depodaki index.html DEĞİŞMEDİ',
    fnler.length === 8 && fnler.includes('doviz.mjs') && host.includes('index.html') && host.includes('js') && !host.includes('functions') && !host.includes('firestore.v2.rules')
    && fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('var ORTAM_ZORLA = null;'), { fnler, host }); }
// ---------- O9 örnek işletme verisi ----------
{ const veri = JSON.parse(fs.readFileSync(path.join(ROOT, 'staging/ornek-isletme.json'), 'utf8'));
  const { c, p } = await ac('http://localhost/?ortam=staging', ROOT);
  await p.evaluate((v) => { localStorage.setItem('oztekstil_v2_staging', v); }, JSON.stringify(veri)); await p.reload(); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam');
  const o = await p.evaluate(() => { const L = db.lokasyonlar; const pb = (l) => [...new Set(db.hesaplar.filter(h => (h.lokId || '') === l).map(h => hesapPB(h)))].sort().join(',');
    return { magaza: L.filter(l => l.tip === 'magaza').length, depo: L.filter(l => l.tip === 'depo').length, pbMerkez: pb('L-merkez'), pbBolge: pb('L-bolge'), cari: db.cariler.length,
      tip: [...new Set(db.cariler.map(c => c.tip))].sort().join(','), cariPB: [...new Set(db.cariler.map(c => c.paraTercih || 'TL'))].sort().join(','), urun: db.urunler.length, pos: db.poslar.length,
      stok: Object.fromEntries(db.urunler.flatMap(u => u.renkler.map(r => [u.kod + ' ' + r.ad, Object.values(r.loklar || {}).reduce((a, v) => a + v, 0)]))),
      denetim: bulut2GecisDenetimi(db), firma: db.firma, kurTarih: db.kurTarih }; });
  T('O9 örnek işletme: 2 mağaza + 3 depo; Merkez TL / USD / EUR, Bölge TL / USD / EUR hesapları; müşteri (TL, USD, EUR), tedarikçi, fason; 3 ürün (seri ve adet); 2 POS',
    o.magaza === 2 && o.depo === 3 && o.pbMerkez === 'EUR,TL,USD' && o.pbBolge === 'EUR,TL,USD' && o.tip === 'fason,musteri,tedarikci' && o.cariPB === 'EUR,TL,USD' && o.urun === 3 && o.pos === 2, o);
  T('O9 stoklar lokasyon bazında tutarlı (dosyadaki kontrol toplamlarıyla aynı) ve Bulut 2 geçiş denetiminde ENGEL yok (boş staging projesine yüklenebilir)', JSON.stringify(o.stok) === JSON.stringify(veri._kontrol.stok) && o.denetim.engel.length === 0, { stok: o.stok, kontrol: veri._kontrol.stok, engel: o.denetim.engel });
  const metin = JSON.stringify(veri);
  T('O9 veri SENTETİK: firma / müşteri / tedarikçi adları "Deneme", e-posta / telefon yok, gerçek adres yok; kur tarihi eski (kur elle girilir)', /STAGING/.test(o.firma) && veri.cariler.every(c => /^Deneme /.test(c.ad)) && !/@/.test(metin) && !/\b0?5\d{9}\b/.test(metin) && !/Güngören|İstanbul/.test(metin) && o.kurTarih === 0, { firma: o.firma });
  await c.close(); }
T('Z sayfa hatası yok', HATA.length === 0, HATA.slice(0, 5));
await br.close(); fs.rmSync(GECICI, { recursive: true, force: true });
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
