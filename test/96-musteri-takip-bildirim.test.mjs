// v241 — MÜŞTERİ SİPARİŞ TAKİBİ + TELEFON BİLDİRİMİ: aşama ve eksik ürün müşterinin "Hesabım" ekranında görünür; bildirim kararı (saf mantık) tekrar /
// eski / geri aşama göndermez; sw.js gelen bildirimi gösterir; izin → cihaz anahtarı yalnız müşterinin kendi belgesine yazılır, çıkışta silinir.
// Sentetik veri; gerçek Firebase yok (sunucu tarafı: test/emulator/40s).
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { satisTakip, bildirimKarari } from '../js/bulut2/portal.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 600) : '')); } };
const Z = Date.UTC(2026, 11, 20, 12), SAAT = 3600000;
const satis = (o = {}) => ({ id: 7001, tip: 'satis', mid: 9001, tarih: Z, tutar: 500, pb: 'TL', sipDurum: 'onaylandi', sipGecmis: [{ k: 'onaylandi', t: Z }],
  kalemler: [{ uid: 1, urun: 'Polo', mik: 5, birim: 'seri', fiyat: 100, renkler: [{ ad: 'Siyah', mik: 3 }, { ad: 'Beyaz', mik: 2 }] }, { uid: 2, urun: 'Kemer', mik: 4, birim: 'adet', fiyat: 10 }], ...o });

// ---- A saf mantık ----
const k1 = bildirimKarari(satis(), null, Z + 1000);
T('A1 yeni satışta "onaylandı" bildirimi; fiyat / tutar yazmaz', k1 && /onaylandı/.test(k1.baslik) && /20 Aralık/.test(k1.govde) && !/500|₺/.test(k1.baslik + k1.govde), k1);
T('A2 aynı aşama ikinci kez bildirilmez', bildirimKarari(satis(), k1.gonderilen, Z + 2000) === null);
const hz = satis({ sipDurum: 'hazirlaniyor', sipGecmis: [{ k: 'onaylandi', t: Z }, { k: 'hazirlaniyor', t: Z + 5000 }], depo: 'hazir', depoHazir: { t: Z + 5000 }, depoEksik: { '0_1': 1, '1_x': 0 } });
const k2 = bildirimKarari(hz, k1.gonderilen, Z + 6000);
T('A3 hazırlandı + eksik → TEK bildirim, eksik ürün / renk / adet yazar', k2 && /hazırlandı.*eksik/.test(k2.baslik) && k2.govde.includes('Polo Beyaz: 1 seri eksik') && k2.govde.includes('Kemer: 4 adet eksik'), k2);
T('A4 eksiğin biri çözülünce yeniden "eksik" gönderilmez', bildirimKarari({ ...hz, depoEksik: { '1_x': 0 } }, k2.gonderilen, Z + 9000) === null);
T('A5 toplama sürerken girilen eksik (hazır denmeden) müşteriye gitmez', satisTakip({ ...hz, depo: 'bekliyor' }).eksik.length === 0);
T('A9 teslim edilmiş siparişte eski eksik uyarısı görünmez', satisTakip({ ...hz, teslimDurum: 'teslim' }).eksik.length === 0);
T('A6 24 saatten eski aşama bildirilmez (eski satışa sonradan dokunma)', bildirimKarari(hz, null, Z + 30 * SAAT) === null);
const kargo = (s) => ({ ...s, sipDurum: 'kargoda', sipGecmis: [...s.sipGecmis, { k: 'kargoda', t: Z + 8000 }] });
T('A7 teslim geri alınınca (kargoya düşünce) yeni bildirim yok', bildirimKarari(kargo(hz), { asamalar: ['onaylandi', 'teslim'], eksik: Z + 5000 }, Z + 9000) === null);
T('A8 iptal satış ve iade bildirilmez', bildirimKarari(satis({ iptal: true }), null, Z) === null && bildirimKarari(satis({ tip: 'iade' }), null, Z) === null);

// ---- B uygulama ----
const srv = http.createServer((req, res) => { const y = req.url.split('?')[0], p = path.join(ROOT, y === '/' ? 'index.html' : y);
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r)); const U = `http://localhost:${srv.address().port}/`;
const br = await chromium.launch(), errs = [];
const c = await br.newContext({ serviceWorkers: 'block' }); await c.route(/^https?:\/\/(?!localhost)/, r => r.abort());
const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U);
await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof musVeriBelge === 'function');
const s0 = [satis(), hz, kargo(hz), { ...hz, sipDurum: '', sipGecmis: [] }, { ...hz, depo: '' }, { ...hz, teslimDurum: 'teslim' }, satis({ sipDurum: undefined, sipGecmis: undefined })];
const ist = await p.evaluate((L) => L.map(s => satisTakip(s)), s0);
T('B1 uygulamanın ve sunucunun takip bilgisi BİREBİR aynı', JSON.stringify(ist) === JSON.stringify(s0.map(satisTakip)), ist);
const D = await p.evaluate((s) => { db.cariler = [{ id: 9001, ad: 'M', tip: 'musteri', bakiye: 0 }]; db.satislar = [JSON.parse(JSON.stringify(s))]; const plan = []; const o = musVeriPlan; musVeriPlan = m => plan.push(m); const k = []; const sv = save; save = () => { k.push([db.satislar[0].depo, db.satislar[0].sipDurum]); };
  db.otoSipBildir = false; try { depoHazirla(7001); const e = document.getElementById('cov'); if (e.classList.contains('show')) document.getElementById('cYes').click(); sipAsamaSet(7001, 'kargoda'); } finally { musVeriPlan = o; save = sv; }
  return { plan, k, durum: db.satislar[0].sipDurum }; }, satis({ depo: 'bekliyor', depoCheck: { '0_0': 1, '0_1': 1, '1_x': 1 } }));
T('B2 "Hazırladım" depo + aşamayı AYNI kayıtta yazar; her aşamada müşteri belgesi yenilenir', D.k[0][0] === 'hazir' && D.k[0][1] === 'hazirlaniyor' && D.durum === 'kargoda' && D.plan.includes(9001), D);
const E = await p.evaluate((L) => { db.satislar = L; const v = musVeriBelge(cari(9001)); bulutMusteriMod = true; bulutKul = { uid: 'm1', rol: 'musteri', onay: true, ad: 'M', mail: '' }; bulutSiparislerim = []; bulutMusVeri = v; portalView = 'hesap';
  const pov = document.getElementById('pov'); pov.style.display = 'block'; portalCiz(); const t1 = pov.innerText;
  bulutMusVeri = { ...v, canliTakip: { 7001: { asama: 'teslim', zaman: Date.now(), eksik: [] } } }; portalCiz(); const t2 = pov.innerText;
  portalGecmisAc(0); const m = document.getElementById('ov').innerText; closeM(); return { t1, t2, m, fiyat: JSON.stringify(v.gecmis).includes('fiyat') }; }, [hz]);
const kuc = s => s.toLocaleLowerCase('tr-TR');
T('B3 "Hesabım": Sipariş Takibim, aşamalar ve eksik ürün görünür; belgede birim fiyat yok', /sipariş takibim/.test(kuc(E.t1)) && E.t1.includes('Hazırlandı') && /Polo · Beyaz — 1 seri/.test(E.t1) && !E.fiyat, E.t1);
T('B4 sunucunun yazdığı canlı aşama (teslim) önceliklidir: sipariş geçmişe iner, eksik uyarısı kalkar', !/sipariş takibim/.test(kuc(E.t2)) && !/eksik çıkan/.test(kuc(E.t2)) && /eksik|teslim/i.test(E.m), E.t2);
const F = await p.evaluate(async () => { const r = {}, belge = {}; _fb = { collection: k => ({ doc: id => ({ get: async () => ({ exists: !!belge[k + '/' + id], data: () => belge[k + '/' + id] }), set: async v => { belge[k + '/' + id] = v; }, update: async () => { r.silindi = k + '/' + id; } }) }) };
  let izin = 'default'; window.Notification = { get permission() { return izin; }, requestPermission: async () => (izin = 'granted') }; window.PushManager = window.PushManager || function () {};
  _mbJeton = async () => 'jeton-1'; _mbSdk = async () => {}; window.firebase = { firestore: { FieldValue: { arrayRemove: x => x } }, messaging: () => ({ deleteToken: async () => { r.jetonSilindi = 1; } }) };
  portalCiz(); r.dugme = document.getElementById('pov').innerText.includes('Bildirimleri aç'); await musBildirimAc(); r.belge = belge; r.acik = document.getElementById('pov').innerText.includes('Bildirimleri kapat');
  await musBildirimYaz(); r.tek = belge['musteri_cihaz/m1'].jetonlar.length; await _mbSil(); r.kapali = !musBildirimAcik(); bulutKul = { uid: 'x', rol: 'fason', onay: true }; r.fason = musBildirimKart(); return r; });
T('B5 "Bildirimleri aç" → cihaz anahtarı yalnız müşterinin kendi belgesine, bir kez yazılır', F.dugme && F.acik && F.tek === 1 && Object.keys(F.belge).join() === 'musteri_cihaz/m1', F);
T('B6 çıkışta anahtar belgeden ve cihazdan silinir; müşteri olmayana bildirim kartı çıkmaz', F.kapali && F.silindi === 'musteri_cihaz/m1' && F.jetonSilindi === 1 && F.fason === '', F);
await c.close();

// ---- C servis çalışanı: gerçek push olayı (tarayıcı geliştirici arayüzüyle) ----
const c2 = await br.newContext({ permissions: ['notifications'] }); await c2.route(/^https?:\/\/(?!localhost)/, r => r.abort());
const q = await c2.newPage(); await q.goto(U + 'qrcode.js');
const cdp = await c2.newCDPSession(q); const kayit = new Promise(r => cdp.on('ServiceWorker.workerRegistrationUpdated', e => { const x = e.registrations.find(y => !y.isDeleted); if (x) r(x.registrationId); })); await cdp.send('ServiceWorker.enable');
await q.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; });
const sw = c2.serviceWorkers()[0] || await c2.waitForEvent('serviceworker');   /* başsız tarayıcı bildirim izni vermez → yalnız gösterme çağrısı yakalanır, push olayı gerçektir */
await sw.evaluate(() => { self.__n = []; self.registration.showNotification = async (b, o) => { self.__n.push([b, o.body, o.tag]); }; });
await cdp.send('ServiceWorker.deliverPushMessage', { origin: new URL(U).origin, registrationId: await kayit, data: JSON.stringify({ data: { baslik: 'B1', govde: 'G1', etiket: 'siparis-7001' }, from: '1' }) });
let N = []; for (let i = 0; i < 40 && !N.length; i++) { await q.waitForTimeout(100); N = await sw.evaluate(() => self.__n); }
T('C1 sw.js gelen bildirimi başlık ve metniyle gösterir', JSON.stringify(N) === '[["B1","G1","siparis-7001"]]', N);
const m2 = await c2.newPage(); await m2.goto(U + '#siparis'); const mh = await m2.getAttribute('link[rel=manifest]', 'href'); const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'musteri.webmanifest'), 'utf8'));
T('C2 müşteri bağlantısından ana ekrana eklenen uygulama müşteri sayfasını açar', mh === './musteri.webmanifest' && man.start_url === './#siparis', { mh });
console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close(); console.log(`${ok} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
