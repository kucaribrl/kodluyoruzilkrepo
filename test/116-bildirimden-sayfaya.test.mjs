// v271 — BİLDİRİME DOKUNUNCA İLGİLİ SAYFA AÇILIR: yönetici yeni siparişte Portal'daki siparişe, depocu toplama emrine, mağaza sipariş ayrıntısına gider.
// Yarım yazı sorulmadan silinmez; PIN / müşteri sayfası açıkken bekler; hiçbir işlem kendiliğinden yapılmaz. Sahte Firestore, dış ağ kapalı.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 600) : '')); } };
const srv = http.createServer((req, res) => { const y = req.url.split('?')[0], p = path.join(ROOT, y === '/' ? 'index.html' : y);
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r)); const U = `http://localhost:${srv.address().port}/`;
const br = await chromium.launch(), errs = [];
const c = await br.newContext({ serviceWorkers: 'block' }); await c.route(/^https?:\/\/(?!localhost)/, r => r.abort());
const ac = async (yol = '') => { const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U + yol);
  await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof bildirimAc === 'function'); return p; };
const p = await ac();
const S = () => p.evaluate(() => ({ cur, ov: document.getElementById('ov').classList.contains('show') ? document.getElementById('ov').innerText : '', cov: document.getElementById('cov').classList.contains('show'), bek: db.bekleyenPortal.length, sat: db.satislar.length }));

// 1) Yönetici: canlı gelen müşteri siparişi
const b1 = await p.evaluate(() => { db.rol = 'patron'; window.__bil = []; Object.defineProperty(window, 'Notification', { configurable: true, value: class { constructor(m, o) { __bil.push([m, o]); window.__son = this; } close() {} static permission = 'granted'; static requestPermission() { return Promise.resolve('granted'); } } });
  navigator.serviceWorker.getRegistration = () => Promise.resolve(undefined);
  _fb = { collection: () => ({ where() { return this; }, onSnapshot(f) { window.__dinle = f; return () => {}; }, get: () => Promise.resolve({ forEach() {} }), doc: () => ({ set: async () => {}, delete: async () => {}, get: async () => ({ exists: false }) }) }) };
  bulutBaslat = () => true; bulutGirisli = () => true; portalSunucuAcik = () => false; siparisDinlemeDur(); siparisDinle();
  const k = { urun: 'Polo', mik: 1, birim: 'adet', fiyat: 10 }; __dinle({ forEach: f => f({ id: 'sipX', data: () => ({ mus: 'Ali', tel: '', tutar: 10, tarih: Date.now(), kalemler: [k] }) }) });
  return new Promise(r => setTimeout(() => r({ bil: __bil, id: _bpId('sipX') }), 200)); });
T('B1 yönetici bildirimi kimden geldiğini ve hangi siparişi açacağını taşır', b1.bil.length === 1 && /Ali · 1 yeni sipariş geldi/.test(b1.bil[0][0]) && b1.bil[0][1].data.ac === 'portal:sipX', b1);
const o1 = await S(); await p.evaluate(() => __son.onclick()); const s1 = await S();
const g1 = await p.evaluate(id => { const e = document.getElementById('bp-' + id), r = e && e.getBoundingClientRect(); return !!r && r.top >= 0 && r.top < innerHeight && !!e.style.outline; }, b1.id);
T('B2 dokununca Portal sayfası o siparişin üstünde açılır; sipariş onaylanmaz', s1.cur === 'portal' && g1 && s1.bek === o1.bek && s1.sat === o1.sat, { o1, s1, g1 });
await p.evaluate(() => { go('panel'); _yonBildir('x', '', 'siparis', 'sipX'); }); await p.waitForTimeout(400); await p.click('#toast');
T('B3 uygulama açıkken ekrandaki yazıya dokunmak da aynı yere götürür', (await S()).cur === 'portal');
await p.evaluate(() => toast('düz yazı')); T('B4 sıradan ekran yazısı dokunulmaz kalır', await p.evaluate(() => getComputedStyle(document.getElementById('toast')).pointerEvents === 'none'));

// 2) Yarım iş ve kilitler
await p.evaluate(() => { go('stok'); open_('Form', '<input id="t-x" value="yarım">'); bildirimAc('portal'); }); const s5 = await S();
await p.click('#cNo'); const s5b = await S(); await p.evaluate(() => bildirimAc('portal')); await p.click('#cYes'); const s5c = await S();
T('K1 açık form sorulmadan kapanmaz: Vazgeç → form durur, Git → sayfa açılır', s5.cov && s5.cur === 'stok' && s5b.ov !== '' && s5b.cur === 'stok' && s5c.cur === 'portal' && s5c.ov === '', { s5, s5b, s5c });
for (const id of ['kilit', 'pov']) { await p.evaluate(i => { go('panel'); document.getElementById(i).style.display = i === 'pov' ? 'block' : 'flex'; bildirimAc('portal'); }, id); await p.waitForTimeout(600); const a = await S();
  await p.evaluate(i => { document.getElementById(i).style.display = 'none'; }, id); await p.waitForTimeout(700); const b = await S();
  T(`K2 ${id === 'pov' ? 'müşteri sayfası' : 'PIN ekranı'} açıkken bekler, kapanınca açar`, a.cur === 'panel' && b.cur === 'portal', { a, b }); }

// 3) Depocu, mağaza
const d = await p.evaluate(async () => { db.rol = 'depocu'; go('panel'); _depoGorulen = null; _depoEmirBildir(); __bil = [];
  db.satislar.push({ id: 77102, tip: 'satis', mus: 'Depo Müşteri', pb: 'TL', tutar: 0, kalemler: [{ urun: 'Polo', mik: 2, birim: 'adet', fiyat: 0 }], odemeler: [], tarih: Date.now(), depo: 'bekliyor' }); _depoEmirBildir();
  await new Promise(r => setTimeout(r, 100)); const a = __bil[0][1].data.ac; bildirimAc(a); return a; });
const sd = await S(); T('D1 depocu yeni emir bildiriminden o toplama emrine gider', d === 'depo:77102' && /Depo Müşteri/.test(sd.ov), { d, sd });
const m = await p.evaluate(() => { closeM(); db.rol = 'magaza'; _sipGorList = [{ bid: 'sipZ', mus: 'Cem', kalemler: [], tarih: Date.now() }]; bildirimAc('sipgor:sipZ'); });
T('D2 mağaza elemanı sipariş ayrıntısına gider', /Cem/.test((await S()).ov), m);
await p.evaluate(() => { closeM(); db.rol = 'depocu'; bildirimAc('portal'); }); T('D3 yetkisi olmayan rol Portal sayfasını açamaz', (await S()).cur === 'panel');
await p.close();

// 4) Uygulama kapalıyken dokunma + servis çalışanı
const p2 = await ac('#bildirim=' + encodeURIComponent('portal')); await p2.waitForFunction(() => cur === 'portal', null, { timeout: 5000 }).catch(() => {});
T('A1 kapalı uygulama bildirimden açılınca doğrudan sayfaya gider, adres temizlenir', await p2.evaluate(() => cur === 'portal' && !location.hash)); await p2.close();
const isle = {}, self_ = { addEventListener: (a, f) => { isle[a] = f; }, registration: {}, location: { origin: 'x' } };
new Function('self', 'caches', 'location', fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'))(self_, {}, {});
const tik = async (data, urller) => { const r = {}, b = []; self_.clients = { matchAll: async () => urller.map(url => ({ url, focus: async () => { r.one = url; }, postMessage: x => { r.mesaj = x; } })), openWindow: async u => { r.acilan = u; } };
  isle.notificationclick({ notification: { data, close() {} }, waitUntil: x => b.push(x) }); await Promise.all(b); return r; };
const t1 = await tik({ ac: 'portal:5' }, []), t2 = await tik({ ac: 'portal:5' }, ['x/#siparis', 'x/']);
T('A2 servis çalışanı: kapalıysa hedefle açar, açıksa yönetim penceresini öne getirip hedefi söyler', t1.acilan === './#bildirim=portal%3A5' && t2.one === 'x/' && t2.mesaj.type === 'BILDIRIM_AC' && t2.mesaj.ac === 'portal:5', { t1, t2 });
const gn = []; self_.registration.showNotification = async (b, o) => { gn.push(o.data); };
for (const [yonetim, etiket] of [['siparis', 'yeni-siparis-sipX'], ['kayit', 'yeni-kayit-a'], ['', 'siparis-7']]) isle.push({ data: { json: () => ({ data: { yonetim, etiket } }) }, waitUntil() {} });
T('A3 sunucudan gelen yönetici bildirimi o siparişi / kayıt onayını, müşteri bildirimi "Hesabım"ı hedefler', JSON.stringify(gn) === '[{"ac":"portal:sipX"},{"ac":"kayit"},{"musteri":1}]', gn);
console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close(); console.log(`${ok} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
