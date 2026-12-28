// v258 — SİPARİŞ İPTAL SEBEBİ. Gerçek index.html, yerel kip, dış ağ kapalı. A satış iptali · B ön sipariş iptali.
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
const sat = async () => { await ev(() => { formSatis(); sMusId = 9501; sepet = [{ uid: 9521, urun: 'Sentetik Polo', mik: 2, birim: 'adet', fiyat: 250, renkler: [{ ad: 'Siyah', mik: 2 }] }]; cizSepet(); kaydetSatis(); });
  await wait(200); return ev(() => db.satislar[db.satislar.length - 1].id); };
const sil = async () => { await ev(() => { $('kk-txt').value = 'SİL'; return kritikOnayla(); }); await wait(400); };
const oku = id => ev(id => { const s = db.satislar.find(x => x.id === id); return { iptal: !!s.iptal, neden: s.iptalNedeni, stok: urun(9521).renkler[0].stok, bak: cari(9501).bakiye }; }, id);
const liste = () => ev(() => { satisFilt = 'hepsi'; go('satis'); return $('app').innerHTML; });

const a = await sat();
await ev(id => { db.rol = 'patron'; silSatis(id); }, a); await wait(150);
await page.click('#mB button:has-text("Müşteri vazgeçti")');
T('A1 hazır sebebe dokununca alana yazılır', await page.inputValue('#mB [data-iptal-neden]') === 'Müşteri vazgeçti');
await page.fill('#mB [data-iptal-neden]', 'Renk <b id="kotu">uymadı</b>'); await sil();
{ const o = await oku(a); T('A2 iptal: sebep kayıtta, stok / bakiye geri döndü', o.iptal && o.neden === 'Renk <b id="kotu">uymadı</b>' && o.stok === 10 && o.bak === 0, o); }
T('A3 listede ve fişte sebep yazar, HTML olarak çalışmaz', /Sebep:/.test(await liste()) && await ev(id => { satisFis(id); return /Sebep: Renk <b id="kotu">/.test($('mB').textContent) && !document.getElementById('kotu'); }, a));
await ev(id => satisGeriAl(id), a); await wait(150);
T('A4 iptali geri alma penceresinde sebep sorulmaz', !(await page.$('#mB [data-iptal-neden]'))); await sil();
T('A5 satış yeniden aktifken sebep görünmez', !(await oku(a)).iptal && !/Sebep:/.test(await liste()));
await ev(id => silSatis(id), a); await wait(150); await page.fill('#mB [data-iptal-neden]', '   '); await sil();
{ const o = await oku(a); T('A6 sebep boşsa iptal edilmez, pencere açık kalır, uyarı çıkar', !o.iptal && o.stok === 8 && await ev(() => $('ov').classList.contains('show') && /İptal sebebi/.test($('toast').textContent)), o); }
await page.fill('#mB [data-iptal-neden]', 'Yeni sebep'); await sil();
{ const o = await oku(a); T('A7 sebep yazılınca iptal olur, eski sebebin yerine geçer', o.iptal && o.neden === 'Yeni sebep' && o.stok === 10, o); }

const sp = await ev(() => { const o = _spYeni({ mid: 9501, mus: 'Sentetik Müşteri', lokId: aktifLok, pb: 'TL', satisKur: 1, satirlar: [{ uid: 9521, urun: 'Sentetik Polo', birim: 'adet', fiyat: 250, renk: 'Siyah', istenen: 3 }] }); save(); spIptal(o.id); return o.id; });
await page.click('#cYes'); await wait(150);
T('B0 ön sipariş sebepsiz iptal edilmez', await covAcik() && await ev(id => !_spBul(id).iptal, sp));
await page.click('#cEk button:has-text("Ürün yok")'); await page.click('#cYes'); await wait(300);
T('B1 ön sipariş: sebep kayıtta ve ayrıntıda', await ev(id => { const o = _spBul(id); return o.iptal && o.iptalNedeni === 'Ürün yok' && /Sebep: Ürün yok/.test($('mB').textContent); }, sp));
T('B2 ön sipariş listesinde üzeri çizili + sebep', await ev(() => { spListe(); const h = $('mB').innerHTML; return /line-through/.test(h) && /Sebep:<\/b> Ürün yok/.test(h); }));
await ev(() => askConfirm('Başka onay', () => {}));
T('B3 başka onay penceresinde sebep alanı çıkmaz', await covAcik() && !(await page.$('#cEk [data-iptal-neden]')));
T('sayfa hatası yok', !errs.length, errs);
console.log(`${ok} PASS, ${fail} FAIL`);
await br.close(); srv.close(); process.exit(fail ? 1 : 0);
