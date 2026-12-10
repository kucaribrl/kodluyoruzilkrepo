// v221 — Aşama (durak) düzenlerken fason ücreti otomatik dolar: fason seçilince o fasonun bu işlem için kayıtlı fiyatı (Cari → fason fiyatları),
// yoksa iş emrinin plan ücreti. Elle yazılan ücret ezilmez. Sentetik veri; Firebase yok.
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
  db.rol = 'patron'; db.personelMod = false; const ek = Math.random().toString(36).slice(2, 6);
  const A = { id: nid('c'), tip: 'fason', ad: 'Fiyatlı Atölye ' + ek, bakiye: 0, fiyatlar: { Dikim: 12, Ütü: 3 } }, B = { id: nid('c'), tip: 'fason', ad: 'Fiyatsız Atölye ' + ek, bakiye: 0 };
  db.cariler.push(A, B);
  const i = { id: nid('ie'), urun: 'Deneme', kod: 'DN', birim: 'adet', hedef: 10, durum: 'devam', baslangic: Date.now(), gun: 5, renkDagilim: [{ ad: 'Siyah', adet: 10 }], malzeme: [], planUcret: { Dikim: 9 },
    duraklar: [{ ad: 'Kesim', fasonId: null, ucret: 0, gonderilen: 10, gelen: 10, defolu: 0, renkGelen: { Siyah: 10 }, durum: 'tamam' },
      { ad: 'Dikim', fasonId: null, ucret: 0, gonderilen: 10, gelen: 0, defolu: 0, durum: 'devam' }, { ad: 'Ütü', fasonId: B.id, ucret: 8, gonderilen: 0, gelen: 0, defolu: 0, durum: 'bekliyor' }] };
  db.isemirleri.push(i); save();
  const yaz = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); return document.getElementById('d-uc').value; };
  const r = {};
  durakGuncelle(i.id, 1); r.a = yaz('d-fas', A.ad); r.b = yaz('d-fas', B.ad); r.bos = yaz('d-fas', '');
  yaz('d-fas', A.ad); durakKaydet(i.id, 1); r.kayit = i.duraklar[1].ucret; r.fason = i.duraklar[1].fasonId === A.id;
  durakGuncelle(i.id, 1); yaz('d-uc', '15'); r.elle = yaz('d-fas', B.ad); try { closeM(); } catch (e) {}
  durakGuncelle(i.id, 2); r.acilis = document.getElementById('d-uc').value; r.utu = yaz('d-fas', A.ad); try { closeM(); } catch (e) {}
  return r;
});
T('A1 fiyatı kayıtlı fason seçilince ücret o fasonun bu işlem fiyatıyla dolar (Dikim 12)', R.a === '12', R);
T('A2 fiyatı olmayan fasona geçince iş emrinin plan ücreti gelir (9); fason silinince ücret olduğu gibi kalır', R.b === '9' && R.bos === '9', R);
T('A3 kaydedince durağın ücreti ve fasonu yazılır', R.kayit === 12 && R.fason, R);
T('A4 elle yazılan ücret (15) fason değişince EZİLMEZ', R.elle === '15', R);
T('A5 pencere açılırken mevcut ücret (8) korunur; fason değişince o işlemin fiyatı gelir (Ütü 3)', R.acilis === '8' && R.utu === '3', R);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
