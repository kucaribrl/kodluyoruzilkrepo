// v266 — Ürün kopyası renkleri ve (açık lokasyondaki) adetleriyle gelir; kaynak ürün ve öbür lokasyonların stoğu değişmez.
// Sentetik veri; Firebase yok.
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

const R = await page.evaluate(async () => {
  const el = (i) => document.getElementById(i), r = {}; db.rol = 'patron'; db.personelMod = false;
  if (!lok('L-t2')) db.lokasyonlar.push({ id: 'L-t2', ad: 'Depo T2', tip: 'depo' });
  const renk = (ad, n, ek) => ({ ad, hex: '#111111', foto: '', barkod: genBarkod(), rid: yeniRid(), stok: n, loklar: { [aktifLok]: n, 'L-t2': 50 }, kirik: null, kirikLok: {}, ...ek });
  const a = { ...JSON.parse(JSON.stringify(db.urunler[0])), id: nid('u'), ad: 'KAYNAK', kod: 'KYN-1', kaynak: 'uretim', birim: 'seri', bedenler: [{ beden: 'S', adet: 1 }, { beden: 'M', adet: 2 }], alis: 10, satis: 20, pasif: false,
    renkler: [renk('Siyah', 7, { defo: 2, kirik: { M: 3 }, kirikLok: { [aktifLok]: { M: 3 } } }), renk('Beyaz', 4), renk('Bej', -2)] };
  db.urunler.push(a); stokProjYukle(); save(); const once = JSON.stringify(a.renkler);
  cogaltUrun(a.id); await new Promise(z => setTimeout(z, 300));
  r.form = fRenk.map(x => [x.ad, x.stok, !!(x.kirik && Object.keys(x.kirik).length)]);
  el('u-kod').value = 'KYN-2'; el('u-ad').value = 'KOPYA'; kaydetUrun(0);
  const k = db.urunler.find(u => u.kod === 'KYN-2'); r.kayit = !!k; if (!k) return r;
  r.stok = k.renkler.map(x => [x.ad, x.loklar[aktifLok], +x.loklar['L-t2'] || 0, +x.defo || 0]); r.toplam = stokTop(k);
  r.beden = JSON.stringify(k.bedenler) === JSON.stringify(a.bedenler);
  r.kimlik = k.renkler.every((x, i) => x.rid && x.rid !== a.renkler[i].rid && x.barkod !== a.renkler[i].barkod);
  r.kaynak = JSON.stringify(a.renkler) === once; return r;
});
T('A1 form renkler ve adetlerle açılır (eksi stok 0, kırık taşınmaz)', JSON.stringify(R.form) === JSON.stringify([['Siyah', 7, false], ['Beyaz', 4, false], ['Bej', 0, false]]), R);
T('A2 kaydedilen kopyanın stoğu yalnız açık lokasyonda, defolu taşınmaz', R.kayit && JSON.stringify(R.stok) === JSON.stringify([['Siyah', 7, 0, 0], ['Beyaz', 4, 0, 0], ['Bej', 0, 0, 0]]) && R.toplam === 11 && R.beden, R);
T('A3 kopya renkleri yeni kimlik ve barkod alır', R.kimlik, R);
T('A4 kaynak ürünün stoğu değişmez', R.kaynak, R);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
