// v255 — DEPOCU AYIRDI, SATIŞ İPTAL EDİLDİ. Gerçek index.html, yerel kip, dış ağ kapalı.
// A iptalde stok / bakiye kendiliğinden döner, depocuya bildirim + "yerine koy" işi düşer; onay stoğu ikinci kez artırmaz.
// B iptal geri alınınca yerine konmuş mal yeniden toplanır · C yarım toplanmış emir · D iş açılmayan durumlar, eksik ürün.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srv = http.createServer((req, res) => {
  if (req.url.includes('sw.js')) { res.writeHead(404); return res.end(); }
  const p = path.join(ROOT, req.url.split('?')[0] === '/' ? 'index.html' : req.url.split('?')[0]);
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': p.endsWith('.html') ? 'text/html' : /\.m?js$/.test(p) ? 'text/javascript' : 'application/octet-stream' }); res.end(d); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });
const page = await br.newPage();
await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
const errs = [];
page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
await page.goto(`http://localhost:${srv.address().port}/`);
await page.waitForFunction(() => typeof db !== 'undefined' && document.getElementById('app') && window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 500) : '')); } };
const ev = (fn, a) => page.evaluate(fn, a);
const covAcik = () => ev(() => document.getElementById('cov').classList.contains('show'));
const evet = async () => { await page.waitForTimeout(150); await ev(() => document.getElementById('cYes').click()); await page.waitForTimeout(250); };
await ev(() => bosBaslat()); await evet();
await ev(() => {
  db.cariler.push({ id: 9501, ad: 'Sentetik Müşteri', tip: 'musteri', bakiye: 0, lokId: aktifLok });
  db.hesaplar.push({ id: 9511, ad: 'Sentetik Nakit Kasa', tur: 'nakit', bakiye: 0, lokId: aktifLok }, { id: 9512, ad: 'Sentetik Banka', tur: 'banka', bakiye: 0, lokId: aktifLok });
  db.urunler.push({ id: 9521, ad: 'Sentetik Polo', kod: 'SP1', kat: 'Tişört', birim: 'adet', bedenler: [], seri: 1, pb: 'TL', alis: 100, satis: 250, kritik: 0, stok: 20,
    renkler: [{ ad: 'Siyah', stok: 10, loklar: { [aktifLok]: 10 } }, { ad: 'Beyaz', stok: 10, loklar: { [aktifLok]: 10 } }] });
  lokMig(db); save(); stokProjYukle(); });


const wait = ms => page.waitForTimeout(ms);
const sat = async () => { await ev(() => { formSatis(); sMusId = 9501; sepet = [{ uid: 9521, urun: 'Sentetik Polo', mik: 5, birim: 'adet', fiyat: 250, renkler: [{ ad: 'Siyah', mik: 2 }, { ad: 'Beyaz', mik: 3 }] }]; cizSepet(); kaydetSatis(); });
  await wait(200); return ev(() => db.satislar[db.satislar.length - 1].id); };
const kritik = async () => { await wait(150); await ev(() => { $('kk-txt').value = 'SİL'; return (document.querySelectorAll('[data-iptal-neden]').forEach(n => { n.value = 'Test'; }), kritikOnayla()); }); await wait(400); };
const iptal = async id => { await ev(id => { db.rol = 'patron'; silSatis(id); }, id); await kritik(); };
const oku = id => ev(id => { const s = db.satislar.find(x => x.id === id), u = urun(9521); return { iptal: !!s.iptal, depo: s.depo, geri: s.depoGeri || null, siyah: u.renkler[0].stok, beyaz: u.renkler[1].stok, bak: cari(9501).bakiye, bek: depoGeriBekleyen().map(x => x.id), top: depoBekleyen().map(x => x.id) }; }, id);
await ev(() => { window.__bil = []; _yeniIsBildir = (m, alt) => window.__bil.push([m, alt]); });
const bildir = () => ev(() => { window.__bil = []; db.rol = 'depocu'; _depoEmirBildir(); return window.__bil; });

const a = await sat(); await bildir();
await ev(id => { depoTik(id, '0_0'); depoTik(id, '0_1'); depoHazirla(id); }, a); await wait(200);
T('A1 depocu hazırladı: stok 8 / 7, geri konacak iş yok', await (async () => { const o = await oku(a); return o.depo === 'hazir' && o.siyah === 8 && o.beyaz === 7 && !o.bek.length; })(), await oku(a));
await iptal(a);
{ const o = await oku(a); T('A2 iptal: stok 10 / 10 ve bakiye 0 kendiliğinden döner, iş açılır', o.iptal && o.siyah === 10 && o.beyaz === 10 && o.bak === 0 && o.bek.join() === String(a), o); }
{ const b = await bildir(); T('A3 depocuya bir kez bildirim gider, ürünleri yazar', b.length === 1 && /Sentetik Müşteri · satış iptal edildi — ürünleri yerine koy/.test(b[0][0]) && /Siyah ×2/.test(b[0][1]) && /Beyaz ×3/.test(b[0][1]) && !(await bildir()).length, b); }
T('A4 depocunun ana ekranında görünür', /satış iptal — ürünler yerine konacak/.test(await ev(() => { go('panel'); return $('app').textContent; })));
{ const m = await ev(id => { depoEmri(id); return $('mB').textContent; }, a); T('A5 açılan ekranda ürünler + "Yerine Koydum", tutar yok', /Bu satış iptal edildi/.test(m) && /Siyah/.test(m) && /Yerine Koydum/.test(m) && !/₺|1\.250/.test(m), m); }
await ev(() => [...document.querySelectorAll('#mB button')].find(b => /Yerine Koydum/.test(b.textContent)).click()); await wait(200);
{ const o = await oku(a); T('A6 onaylanınca iş kapanır, stok İKİNCİ KEZ artmaz', o.geri && o.geri.rol === 'depocu' && !o.bek.length && o.siyah === 10 && o.beyaz === 10 && o.bak === 0, o); }
T('A7 yönetici fişte "Yerine kondu" görür', /Yerine kondu/.test(await ev(id => { db.rol = 'patron'; satisFis(id); return $('mB').textContent; }, a)));
await ev(id => satisGeriAl(id), a); await kritik();
{ const o = await oku(a); T('B1 iptal geri alınınca, yerine konmuş mal yeniden toplanacak emir olur', !o.iptal && o.depo === 'bekliyor' && !o.geri && o.top.includes(a) && o.siyah === 8 && o.beyaz === 7 && o.bak === 1250, o); }
{ const b = await bildir(); T('B2 depocuya yeniden toplama emri bildirimi gider', b.length === 1 && /yeni toplama emri/.test(b[0][0]), b); }
await ev(id => { depoTik(id, '0_0'); }, a); await iptal(a);
{ const k = await ev(id => depoGeriKalem(db.satislar.find(x => x.id === id)).map(l => l.renk + l.adet), a); T('C1 yarım toplanmışken iptal: yalnız toplanan ürün listelenir', k.join() === 'Siyah2', k); }
T('C2 iptal edilmiş satış açık kalan ekrandan hazırlanamaz', await ev(id => { db.rol = 'depocu'; depoHazirla(id); depoTik(id, '0_1'); const s = db.satislar.find(x => x.id === id); return s.depo === 'bekliyor' && !s.depoCheck['0_1']; }, a));
await ev(id => { db.rol = 'patron'; satisGeriAl(id); }, a); await kritik();
{ const c = await ev(id => { const s = db.satislar.find(x => x.id === id); return { c: s.depoCheck, d: s.depo }; }, a); T('C3 yerine konmadan iptal geri alınırsa toplananlar korunur', c.d === 'bekliyor' && c.c['0_0'] === true, c); }
const d = await sat(); await iptal(d);
{ const o = await oku(d); T('D1 hiç toplanmamış satışın iptalinde iş açılmaz', o.iptal && !o.bek.includes(d) && !o.top.includes(d), o); }
const e = await sat(); await ev(id => { const s = db.satislar.find(x => x.id === id); s.depoEksik = { '0_1': 1 }; s.depoCheck = { '0_0': true, '0_1': true }; db.rol = 'depocu'; depoHazirla(id); }, e); await wait(150); await iptal(e);
{ const k = await ev(id => depoGeriKalem(db.satislar.find(x => x.id === id)).map(l => l.renk + l.adet), e); T('D2 eksik çıkan üründe yalnız bulunan adet geri konur', k.sort().join() === 'Beyaz1,Siyah2', k); }
T('D3 teslim edilmiş ya da eski (21.12.2026 öncesi) iptal iş açmaz', await ev(id => { const s = db.satislar.find(x => x.id === id), t = s.iptalTarih, v = () => depoGeriBekleyen().some(x => x.id === id), r = [v()]; s.iptalTarih = Date.UTC(2026, 11, 1); r.push(v()); s.iptalTarih = t; s.teslimDurum = 'teslim'; r.push(v()); s.teslimDurum = 'ayrildi'; return r.join() === 'true,false,false'; }, e));
T('Z sayfa hatası yok', errs.length === 0, errs);
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
