// v224 (+v225 stok adedi) — Müşteri kataloğu yeni görünüm (vitrin + ürün sayfası) ve aracıya gönderilecek FİYATSIZ katalog PDF'i.
// Fiyatsız katalogda hiçbir fiyat / indirim / "KDV" yazısı çizilmez; "firmasız" seçenekte firma adı ve telefon da yazılmaz. Sentetik veri; Firebase yok.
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
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 400) : '')); } };

const R = await page.evaluate(() => {
  const r = {}; const pov = document.getElementById('pov');
  const u = db.urunler.find(x => renkObjs(x).length && stokTop(x) > 0);
  portalSepet = []; portalOnizle();
  r.basBeyaz = !!pov.querySelector('.pvhd') && !pov.innerHTML.includes('linear-gradient(135deg,#c14b47');
  r.arama = !!document.getElementById('p-search');
  r.adet = pov.querySelector('.pcard .pfy').textContent.includes('/adet');
  r.kartDugme = pov.querySelectorAll('.pcard .pcta, .pcard .pqty').length === pov.querySelectorAll('.pcard').length;
  r.barYok = !pov.querySelector('.pvbar');
  // ürün sayfası: 2 seri seç
  portalUrunAc(u.id); const rk = renkObjs(u).find(x => (+x.stok || 0) >= 2); portalRenkMik(u.id, rk.ad, 1); portalRenkMik(u.id, rk.ad, 1);
  const h = pov.innerHTML; const kd = kademeler()[0];
  r.cubuk = (pov.querySelector('.pvkad') || {}).textContent || '';
  r.cubukDogru = r.cubuk.includes((kd.min - 2) + ' ') && r.cubuk.includes('%' + kd.ind) && r.cubuk.includes('2 / ' + kd.min);
  r.renkOnce = h.indexOf('Renk seç') > 0 && h.indexOf('Ürün Özellikleri') > 0 && h.indexOf('Renk seç') < h.indexOf('Ürün Özellikleri');
  r.renkAdim = pov.querySelectorAll('.pqty').length >= 1;
  const it = portalSepet.find(k => k.uid === u.id); r.satirTutar = pov.textContent.includes(TL(portalKalemFiyat(it).net * 2));
  pov.querySelector('.pvrnd').click(); r.geri = portalView === 'katalog';
  r.bar = !!pov.querySelector('.pvbar') && pov.querySelector('.pvbar').textContent.includes(TL(portalTotal()));
  portalKapat();
  return r;
});
T('A1 katalog: beyaz üst çubuk (kırmızı başlık yok), arama kutusu duruyor', R.basBeyaz && R.arama, R);
T('A2 kartta fiyat adet başı kalır; her kartta "Renk ve seri seç / Sepete ekle" ya da adet seçici var', R.adet && R.kartDugme, R);
T('A3 sepet boşken alt sepet şeridi yok; ürün eklenince tutarıyla görünür', R.barYok && R.bar, R);
T('A4 ürün sayfası: kademe çubuğu indirime kalan miktarı doğru yazar', R.cubukDogru, R.cubuk);
T('A5 ürün sayfası: renk seçimi ürün özelliklerinin üstünde, renklerde adet seçici var', R.renkOnce && R.renkAdim, R);
T('A6 alt çubukta bu ürünün tutarı yazar; fotoğraftaki geri düğmesi kataloğa döner', R.satirTutar && R.geri, R);

const K = await page.evaluate(async () => {
  const yaz = async o => { const t = []; const orj = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (s, ...a) { t.push(String(s)); return orj.call(this, s, ...a); };
    try { await new Promise(res => fiyatListesiResim((b, c) => res(c), o)); } finally { CanvasRenderingContext2D.prototype.fillText = orj; }
    return t.join(' | '); };
  db.firmaWp = '0500 111 22 33';
  const fiyatli = await yaz(), fiyatsiz = await yaz({ fiyatsiz: true }), firmasiz = await yaz({ fiyatsiz: true, firmasiz: true });
  fiyatListesiPaylas(); const dlg = document.getElementById('ov').innerHTML; try { closeM(); } catch (e) {}
  return { fiyatli, fiyatsiz, firmasiz, firma: db.firma || 'IQ Basics', dlg: dlg.includes('id="fl-firma"') && dlg.includes('Fiyatsız Katalog Gönder') };
});
const fiyatVar = t => /₺|KDV|indirim/i.test(t);
T('B1 normal katalogda fiyat ve "KDV hariç" yazısı var (karşılaştırma için)', fiyatVar(K.fiyatli) && K.fiyatli.includes('KDV'), K.fiyatli.slice(0, 300));
T('B2 fiyatsız katalogda hiçbir fiyat / indirim / KDV yazısı yok; firma adı ve telefon var', !fiyatVar(K.fiyatsiz) && K.fiyatsiz.includes(K.firma) && K.fiyatsiz.includes('0500 111 22 33') && K.fiyatsiz.includes('Polo Yaka Triko'), K.fiyatsiz.slice(0, 400));
T('B3 firmasız seçenekte firma adı ve telefon da yok', !fiyatVar(K.firmasiz) && !K.firmasiz.includes(K.firma) && !K.firmasiz.includes('0500 111 22 33') && K.firmasiz.includes('Polo Yaka Triko'), K.firmasiz.slice(0, 400));
T('B5 (v225) normal katalogda renk yanında stok adedi var, fiyatsız ve firmasız katalogda yok', /Lacivert \(\d+\)/.test(K.fiyatli) && !/\(\d+\)/.test(K.fiyatsiz) && !/\(\d+\)/.test(K.firmasiz) && K.fiyatsiz.includes('Lacivert'), K.fiyatsiz.slice(0, 400));
T('B4 Katalog Oluştur penceresinde "Fiyatsız Katalog Gönder" ve firma seçeneği var', K.dlg, K.dlg);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
