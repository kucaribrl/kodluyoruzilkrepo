// v279 — SATIŞTA BÜTÜN DEPOLAR: mağazaya depo bağlanmamış olsa da öbür depodaki mal oradan istenir; portal siparişinin onayı da böyle;
// depocu bildirimi yalnız ilgili depoya (functions depoBildir metni / hedefi, cihaz belgesine depo yazımı). Sahte Firestore; sunucu tarafı: emülatör 40s S14–S16.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { depoBildirimi, depoHedef } from '../js/bulut2/portal.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 900) : '')); } };

// ---- A sunucu mantığı ----
const Z = Date.UTC(2026, 11, 29, 12), LK = [{ id: 'L-mer', ad: 'Merter', tip: 'magaza', depoId: 'D-mer' }, { id: 'D-mer', ad: 'Merter Depo', tip: 'depo' }, { id: 'D-zey', ad: 'ZB Depo', tip: 'depo' }];
const tr = (o = {}) => ({ id: 'T1', fromLok: 'D-zey', toLok: 'D-mer', tarih: Z, sevk: { d: 'istendi' }, kalemler: [{ urun: 'Polo', renk: 'Siyah', adet: 2 }, { urun: 'Kemer', adet: 1, yok: true }], ...o });
const a1 = depoBildirimi('transferler', tr(), LK, Z), a2 = depoBildirimi('transferler', tr({ sevk: { d: 'yolda', yoldaT: Z } }), LK, Z), a3 = depoBildirimi('satislar', { id: 5, mus: 'M', lokId: 'L-mer', tarih: Z, tutar: 987, depo: 'bekliyor', kalemler: [{}, {}] }, LK, Z);
T('A1 istenen mal gönderen depoya, yola çıkan mal alan depoya, toplama emri satışın deposuna bildirilir', a1.lok === 'D-zey' && /Merter Depo için mal yollanacak/.test(a1.baslik) && a1.govde === 'ZB Depo · Polo Siyah ×2' && a2.lok === 'D-mer' && /ZB Depo deposundan mal geliyor/.test(a2.baslik) && a3.lok === 'D-mer' && a3.ac === 'depo:5' && !/987/.test(JSON.stringify(a3)), { a1, a2, a3 });
T('A2 iptal, eski, hazırlanmış ve sıradan transfer bildirilmez', [['transferler', tr({ iptal: true })], ['transferler', tr({ tarih: Z - 25 * 3600000 })], ['transferler', tr({ sevk: undefined })], ['transferler', tr({ sevk: { d: 'geldi' } })], ['satislar', { id: 5, tarih: Z, depo: 'hazir' }]].every(([L, k]) => depoBildirimi(L, k, LK, Z) === null));
T('A3 hedef: o deponun depocusu + yeri bilinmeyen; kimse yoksa bütün depocular', depoHedef([{ uid: 'z', lok: 'D-zey' }, { uid: 'm', lok: 'D-mer' }, { uid: 'y', lok: '' }], 'D-zey').join() === 'z,y' && depoHedef([{ uid: 'm', lok: 'D-mer' }], 'D-zey').join() === 'm');

// ---- B uygulama ----
const srv = http.createServer((req, res) => { const y = req.url.split('?')[0], p = path.join(ROOT, y === '/' ? 'index.html' : y);
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch(), errs = [], c = await br.newContext({ serviceWorkers: 'block' }); await c.route(/^https?:\/\/(?!localhost)/, r => r.abort());
const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(`http://localhost:${srv.address().port}/`);
await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof sevkPlan === 'function');
const ev = (f, a) => p.evaluate(f, a), bekle = ms => p.waitForTimeout(ms);
await ev(() => { waAc = () => {}; db.rol = 'patron'; db.lokasyonlar = [{ id: 'L-ana', ad: 'Zeytinburnu', tip: 'magaza' }, { id: 'L-mer', ad: 'Merter', tip: 'magaza' }, { id: 'D-mer', ad: 'Merter Depo', tip: 'depo' }, { id: 'D-zey', ad: 'ZB Depo', tip: 'depo' }];
  db.satislar = []; db.transferler = []; db.musSiparis = []; db.bekleyenPortal = []; db.cariler.push({ id: 9501, ad: 'M', tip: 'musteri', bakiye: 0 });
  db.urunler = [{ id: 9521, ad: 'Polo', kod: 'P1', birim: 'adet', bedenler: [], seri: 1, pb: 'TL', alis: 100, satis: 250, stok: 0, renkler: [{ ad: 'Siyah', stok: 0, loklar: { 'L-ana': 20, 'L-mer': 2, 'D-zey': 5, 'D-mer': 1 } }] }]; aktifLokKur('L-mer'); stokProjYukle(); save(); });
const stok = () => ev(() => { stokProjKaydet(); return ['L-ana', 'L-mer', 'D-zey', 'D-mer'].map(l => urun(9521).renkler[0].loklar[l] || 0).join('/'); });
const cov = () => ev(() => document.getElementById('cov').classList.contains('show') ? document.getElementById('cMsg').textContent : ''), evet = async () => { await ev(() => document.getElementById('cYes').click()); await bekle(300); };
await ev(() => { formSatis(); sMusId = 9501; sepet = [{ uid: 9521, urun: 'Polo', mik: 9, birim: 'adet', fiyat: 250, renkler: [{ ad: 'Siyah', mik: 9 }] }]; cizSepet(); kaydetSatis(); }); await bekle(250);
const m1 = await cov(); await evet();
const b1 = await ev(() => { const s = db.satislar[0]; return { mik: s.kalemler[0].mik, bek: db.musSiparis.length, sevk: sevkler(s).map(t => t.fromLok + t.kalemler[0].adet).sort().join() }; });
T('B1 depo bağlı değilken de öbür yerler hesaba katılır: önce depolar, yetmezse öbür mağaza; satış tam yazılır, hiçbir yer eksiye düşmez', /Siyah: 5 ← ZB Depo/.test(m1) && /Siyah: 1 ← Merter Depo/.test(m1) && /Siyah: 1 ← Zeytinburnu/.test(m1) && b1.mik === 9 && !b1.bek && b1.sevk === 'D-mer1,D-zey5,L-ana1' && await stok() === '19/0/0/0', { m1, b1, s: await stok() });
const b2 = await ev(() => { db.rol = 'depocu'; const g = l => { setAktifLok(l); return sevkIsleri().map(x => x.t.fromLok).sort().join(); }; const r = { zey: g('D-zey'), mer: g('D-mer') }; db.rol = 'patron'; setAktifLok('L-mer'); return r; });
T('B2 bağ yokken de bir deponun isteği öbür deponun depocusuna düşmez', b2.zey === 'D-zey,L-ana' && b2.mer === 'D-mer,L-ana', b2);
// portal siparişi
await ev(() => { urun(9521).renkler[0].loklar = { 'D-mer': 1, 'D-zey': 3, 'L-mer': 7 }; lok('L-mer').depoId = 'D-mer'; aktifLokKur('L-mer'); stokProjYukle(); save();
  window.__po = (id, n) => { db.bekleyenPortal.push({ id, mus: 'M', mid: 9501, uid: '', tarih: Date.now(), tutar: n * 250, kalemler: [{ uid: 9521, urun: 'Polo', mik: n, birim: 'adet', fiyat: 250, renkler: [{ ad: 'Siyah', mik: n }] }] }); portalOnay(id); }; __po(71, 3); }); await bekle(200);
const m3 = await cov(); T('B3 portal onayında yetmeyen mal öbür depodan istenir; depoya bağlı mağazanın kendi üstündeki stok sayılmaz', /Siyah: 2 ← ZB Depo/.test(m3) && !/eksiye/.test(m3) && await ev(() => !db.satislar.some(s => s.portalId === 71)), m3); await evet();
const fiyatSor = await cov(); if (fiyatSor) await evet();
const b4 = await ev(() => { const s = db.satislar.find(x => x.portalId === 71); return s && { lok: s.lokId, ek: !!s.eksikStok, sevk: sevkler(s).map(t => t.fromLok + t.kalemler[0].adet).join(), kilit: sevkBekle(s).length }; });
T('B4 onaylanınca satış Merter deposuna, istek ZB deposuna yazılır; stok eksiye düşmez, mal gelmeden hazırlanamaz', b4 && b4.lok === 'D-mer' && !b4.ek && b4.sevk === 'D-zey2' && b4.kilit === 1 && await stok() === '0/7/1/0', { b4, fiyatSor, s: await stok() });
await ev(() => __po(72, 4)); await bekle(200); const m5 = await cov(); await evet();
const b5 = await ev(() => { const o = db.musSiparis.find(x => x.portalId === 72); return { on: !!o && o.satirlar[0].istenen, sat: db.satislar.some(s => s.portalId === 72) }; });
T('B5 hiçbir depoda yetmeyen portal siparişi eskisi gibi bekleyen siparişe çevrilir; öbür depoda olan kısım söylenir', /Siyah: 1 ← ZB Depo/.test(m5) && /BEKLEYEN SİPARİŞİNE/.test(m5) && b5.on === 4 && !b5.sat && await stok() === '0/7/1/0', { m5, b5, s: await stok() });
// depocu cihazı
const C = await ev(async () => { const belge = {}, r = {}; let kural = true; _fb = { collection: k => ({ doc: id => ({ get: async () => ({ exists: !!belge[id], data: () => belge[id] }), set: async v => { if (v.lok && !kural) throw { code: 'permission-denied' }; belge[id] = v; } }) }) };
  _mbJeton = async () => 'j1'; window.PushManager = window.PushManager || function () {}; let izin = 'default'; window.Notification = { get permission() { return izin; }, requestPermission: async () => (izin = 'granted') };
  Object.defineProperty(navigator, 'serviceWorker', { value: { getRegistration: async () => null, addEventListener() {}, ready: Promise.resolve({}) }, configurable: true });
  db.rol = 'depocu'; bulutKul = { uid: 'd1', rol: 'depocu', onay: true, ad: 'D' }; setAktifLok('D-zey'); go('panel'); r.kart = /depo isteği gelince/.test(document.getElementById('app').innerText);
  kural = false; await yonBildirimAc(); r.eskiKural = JSON.parse(JSON.stringify(belge.d1)); kural = true; await musBildirimYaz(); r.yeni = belge.d1.lok; r.tek = belge.d1.jetonlar.length;
  setAktifLok('L-mer'); await new Promise(z => setTimeout(z, 100)); r.degisti = belge.d1.lok; go('panel'); r.gizli = !/depo isteği gelince/.test(document.getElementById('app').innerText); return r; });
T('C1 depocunun ana ekranında "bildirim aç" çıkar, açınca kaybolur', C.kart && C.gizli, C);
T('C2 cihaz belgesine depocunun deposu yazılır, yer değişince yenilenir; kural yayınlanmamışsa bildirim yine açılır', !('lok' in C.eskiKural) && C.eskiKural.jetonlar.length === 1 && C.yeni === 'D-zey' && C.tek === 1 && C.degisti === 'D-mer', C);
T('C3 sw.js depocu bildirimine hedefini koyar', /d\.ac \? \{ ac: String\(d\.ac\) \}/.test(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8')));
console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close(); console.log(`${ok} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
