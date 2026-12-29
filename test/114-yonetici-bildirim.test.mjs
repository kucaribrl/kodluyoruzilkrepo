// v269 — YÖNETİCİYE BİLDİRİM: müşteri kayıt olunca (yönetici) / sipariş verince (yönetici + ortak). Sentetik veri, sahte Firestore (sunucu tarafı: test/emulator/40s).
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { yonetimBildirimi } from '../js/bulut2/portal.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 600) : '')); } };

// ---- A sunucunun kullandığı metin / alıcı kararı ----
const sip = { uid: 'm1', mus: 'Ali Tekstil', tel: '05551112233', durum: 'yeni', tutar: 4321, kalemler: [1, 2, 3, 4].map(i => ({ urun: 'Ürün' + i, mik: i })) };
const a1 = yonetimBildirimi('siparis', sip), a2 = yonetimBildirimi('kayit', { rol: 'musteri', istenenRol: 'depocu', onay: false, ad: 'Veli', tel: '05551112233' });
T('A1 sipariş: yönetici + ortak, müşteri adı ve ürünler; tutar / telefon yazmaz', a1.roller.join() === 'admin,ortak' && a1.baslik.includes('Ali Tekstil') && a1.govde.includes('Ürün3 ×3 +1 ürün') && !/4321|0555/.test(JSON.stringify(a1)), a1);
T('A2 kayıt: yalnız yönetici, ad + istenen görev; telefon yazmaz', a2.roller.join() === 'admin' && /Veli kayıt oldu/.test(a2.baslik) && /depocu/.test(a2.govde) && !/0555/.test(JSON.stringify(a2)), a2);
T('A3 yöneticinin açtığı hesap, onaylı kayıt ve işlenmiş sipariş bildirilmez', [['kayit', { rol: 'musteri', onay: false, acan: 'yonetim' }], ['kayit', { rol: 'admin', onay: true }], ['siparis', { ...sip, durum: 'onay' }], ['siparis', null]].every(([t, k]) => yonetimBildirimi(t, k) === null));

// ---- B uygulama ----
const srv = http.createServer((req, res) => { const y = req.url.split('?')[0], p = path.join(ROOT, y === '/' ? 'index.html' : y);
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r)); const U = `http://localhost:${srv.address().port}/`;
const br = await chromium.launch(), errs = [], c = await br.newContext({ serviceWorkers: 'block' }); await c.route(/^https?:\/\/(?!localhost)/, r => r.abort());
const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U);
await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof kayitDinle === 'function');
await p.evaluate(() => { window.__d = {}; window.__b = []; window.__belge = {};
  _fb = { collection: k => { const s = { where: () => s, onSnapshot: f => { __d[k] = f; return () => { delete __d[k]; }; }, get: async () => ({ forEach() {} }),
    doc: id => ({ get: async () => ({ exists: !!__belge[k + '/' + id], data: () => __belge[k + '/' + id] }), set: async v => { __belge[k + '/' + id] = v; }, update: async v => { __belge[k + '/' + id] = { ...__belge[k + '/' + id], ...v }; } }) }; return s; } };
  bulutBaslat = () => true; bulutGirisli = () => true; portalSunucuAcik = () => false; _yeniIsBildir = (m, a, ek) => __b.push([m, a, ek]);
  window.__snap = (L, onbellek) => ({ metadata: { fromCache: !!onbellek }, forEach: f => L.forEach(([id, d]) => f({ id, data: () => d })) });
  window.__k = (ad, ek) => ({ rol: 'musteri', istenenRol: 'musteri', onay: false, ad, cariId: 0, olusturma: Date.now(), ...ek }); });
const B = await p.evaluate(() => { const r = {}, al = () => __b.splice(0); localStorage.removeItem('iq_kayitGor');
  bulutKul = { uid: 'o1', rol: 'ortak', onay: true }; kayitDinle(); r.ortak = !!__d.kullanicilar;
  bulutKul = { uid: 'y1', rol: 'admin', onay: true }; db.rol = 'patron'; kayitDinle(); const f = L => { __d.kullanicilar(__snap(L)); return al(); };
  __d.kullanicilar(__snap([], true)); const e = ['e', __k('Eski')]; r.ilk = f([e]); r.yeni = f([e, ['a', __k('Ayşe')]]); r.tekrar = f([e, ['a', __k('Ayşe')]]);
  r.sessiz = f([e, ['a', __k('Ayşe')], ['x1', __k('Elle', { acan: 'yonetim' })], ['x2', __k('Kapalı', { kapatildi: 1 })], ['x3', __k('Kartlı', { cariId: 5 })], ['x4', __k('Eskimiş', { olusturma: Date.now() - 40 * 86400000 })]]);
  cur = 'panel'; window._bek = []; rPanel(); r.panel = (window._bek || []).filter(x => /yeni kayıt/.test(x.t)).map(x => x.t + '|' + x.s);
  siparisDinlemeDur(); r.durdu = !__d.kullanicilar && !_kayitBek.length; kayitDinle(); r.kapaliyken = f([e, ['a', __k('Ayşe')], ['b', __k('Berk', { istenenRol: 'depocu' })]]); return r; });
T('B1 kayıtları yalnız yönetici dinler; ilk açılışta eskiler sessiz', !B.ortak && B.ilk.length === 0, B);
T('B2 yeni kayıt BİR kez, adıyla ve sunucuyla aynı etiketle bildirilir', B.yeni.length === 1 && /Ayşe kayıt oldu/.test(B.yeni[0][0]) && B.yeni[0][2].tag === 'yeni-kayit-a' && B.tekrar.length === 0, B);
T('B3 yöneticinin açtığı, erişimi kapatılan, karta bağlı ve çok eski kayıt bildirilmez', B.sessiz.length === 0, B.sessiz);
T('B4 ana ekranda onay bekleyen kayıtlar görünür', B.panel.length === 1 && /2 yeni kayıt\|Ayşe, Eski · onayınızı bekliyor|2 yeni kayıt\|Eski, Ayşe · onayınızı bekliyor/.test(B.panel[0]), B.panel);
T('B5 uygulama kapalıyken gelen kayıt açılışta bildirilir (istenen görevle)', B.durdu && B.kapaliyken.length === 1 && /Berk \(Depocu\) kayıt oldu/.test(B.kapaliyken[0][0]), B);
const S = await p.evaluate((sip) => { const r = {}, al = () => __b.splice(0), ts = []; siparisDinlemeDur(); db.bekleyenPortal = []; db.stokBildirim = []; siparisDinle(); const o = { ...sip, magaza: 'iqbasics', tarih: Date.now(), olusturma: Date.now() };
  __d.siparisler(__snap([['s1', o]])); r.bir = al(); __d.siparisler(__snap([['s1', o]])); r.tekrar = al(); __d.siparisler(__snap([['s2', o], ['s3', { ...o, mus: 'Can' }]])); r.iki = al();
  const a = musBildirimAcik, t = toast, h = document.hasFocus; musBildirimAcik = () => true; document.hasFocus = () => true; toast = m => ts.push(m); __d.siparisler(__snap([['s4', o]])); r.ekranda = [al().length, ts.length]; musBildirimAcik = a; toast = t; document.hasFocus = h; siparisDinlemeDur(); return r; }, sip);
T('B6 sipariş müşteri adıyla, aynı etiketle, bir kez; birden çok sipariş tek bildirim', S.bir.length === 1 && /Ali Tekstil · 1 yeni sipariş geldi/.test(S.bir[0][0]) && S.bir[0][2].tag === 'yeni-siparis-s1' && S.tekrar.length === 0 && S.iki.length === 1 && /2 yeni sipariş/.test(S.iki[0][0]), S);
T('B7 telefon bildirimi açık ve uygulama ekrandayken yalnız ekran yazısı (aynı haber iki kez gelmez)', S.ekranda.join() === '0,1', S.ekranda);
const G = await p.evaluate(async () => { const r = {}; let izin = 'default'; window.Notification = { get permission() { return izin; }, requestPermission: async () => (izin = 'granted') }; window.PushManager = window.PushManager || function () {};
  _mbJeton = async () => 'j1'; _mbSdk = async () => {}; window.firebase = { firestore: { FieldValue: { arrayRemove: x => 'sil:' + x } }, messaging: () => ({ deleteToken: async () => {} }) }; const bek = () => new Promise(r => setTimeout(r, 50));
  r.kapali = yonBildirimKart(); await yonBildirimAc(); r.acik = yonBildirimKart(); r.belge = Object.keys(__belge).filter(k => k.startsWith('musteri_cihaz')); await yonBildirimKapat(); r.silindi = __belge['musteri_cihaz/y1'].jetonlar; yonBildirimYenile(); await bek(); r.kendiliginden = musBildirimAcik();
  localStorage.removeItem('iq_yonBildirim'); yonBildirimYenile(); await bek(); r.otomatik = musBildirimAcik(); bulutKul = { uid: 'd1', rol: 'depocu', onay: true }; r.depocu = yonBildirimKart(); bulutKul = { uid: 'y1', rol: 'admin', onay: true };
  const o = bulutKullaniciYonet, g = go; let ac = []; bulutKullaniciYonet = () => ac.push('kayit'); go = v => ac.push(v); bildirimAc('kayit'); bildirimAc('portal'); const pv = document.getElementById('pov'), d = pv.style.display; pv.style.display = 'block'; bildirimAc('kayit'); clearTimeout(_bilAc && _bilAc.z); _bilAc = null; pv.style.display = d; bulutKullaniciYonet = o; go = g; r.ac = ac; return r; });
T('B8 aç / kapat: anahtar yalnız kişinin kendi belgesine; kapatan kişide kendiliğinden açılmaz, izin varsa kendiliğinden kaydolur; v278: depocuda da var (depo işleri)', /🔔 Aç/.test(G.kapali) && /✓ açık/.test(G.acik) && G.belge.join() === 'musteri_cihaz/y1' && G.silindi === 'sil:j1' && !G.kendiliginden && G.otomatik && /depo isteği gelince/.test(G.depocu), G);
T('B9 bildirime dokununca kayıt → onay ekranı, sipariş → Portal; müşteri sayfası açıkken hiçbiri açılmaz', G.ac.join() === 'panel,kayit,portal', G.ac);
await c.close();

// ---- C servis çalışanı ----
const c2 = await br.newContext(); await c2.route(/^https?:\/\/(?!localhost)/, r => r.abort()); const q = await c2.newPage(); await q.goto(U + 'qrcode.js');
await q.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; });
const sw = c2.serviceWorkers()[0] || await c2.waitForEvent('serviceworker');
const C = await sw.evaluate(async () => { const r = {}, bekle = []; self.registration.showNotification = async (b, o) => { r.n = [b, o.tag, o.data]; };
  const e = new Event('push'); e.data = { json: () => ({ data: { baslik: 'B', govde: 'G', etiket: 'yeni-kayit-a', yonetim: 'kayit' } }) }; e.waitUntil = x => bekle.push(x); self.dispatchEvent(e); await Promise.all(bekle);
  const tik = async urller => { const s = {}; self.clients.matchAll = async () => urller.map(u => ({ url: u, focus: async () => { s.one = u; }, postMessage: m => { s.m = m; } })); self.clients.openWindow = async u => { s.ac = u; };
    const t = new Event('notificationclick'), b = []; t.notification = { data: { ac: 'kayit' }, close() {} }; t.waitUntil = x => b.push(x); self.dispatchEvent(t); await Promise.all(b); return s; };
  r.acik = await tik(['x/#siparis', 'x/']); r.kapali = await tik([]); return r; });
T('C1 yönetici bildirimi gösterilir; dokununca yönetim penceresi öne gelir, kapalıysa uygulama o ekranla açılır', JSON.stringify(C) === JSON.stringify({ n: ['B', 'yeni-kayit-a', { ac: 'kayit' }], acik: { m: { type: 'BILDIRIM_AC', ac: 'kayit' }, one: 'x/' }, kapali: { ac: './#bildirim=kayit' } }), C);
console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close(); console.log(`${ok} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
