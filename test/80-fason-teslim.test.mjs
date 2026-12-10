// v218 (kural v219) — Fasoncunun "Teslim Bildir" ekranı: teslim adedi 0 ile gönderilen adet arasında tam sayı olmalı (kural da reddeder: emülatör 40e S3).
// Sentetik veri; Firebase yok (buluta yazma sahte).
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

const dene = (adet, girilen) => page.evaluate(async ([adet, girilen]) => {
  fasonIsler = [{ bid: 'f1', adet, durum: 'bitti' }]; const g = [], t = []; const S = { d: window.bulutFasonDurum, t: window.toast, c: window.portalCiz };
  window.bulutFasonDurum = async (bid, durum, a) => { g.push([bid, durum, a]); return true; }; window.toast = (m) => t.push(m); window.portalCiz = () => {};
  portalFasonTeslim('f1', adet); document.getElementById('ft-adet').value = girilen; await portalFasonTeslimOnay('f1');
  window.bulutFasonDurum = S.d; window.toast = S.t; window.portalCiz = S.c; try { closeM(); } catch (e) {} return { g, t };
}, [adet, girilen]);
const a = await dene(100, '100'), b = await dene(100, '37'), c = await dene(0, '12');
T('A1 gönderilen adede kadar (100 / 37) teslim bildirilir; adedi yazılmamış işte eksi olmayan teslim bildirilir', a.g.length === 1 && a.g[0][2] === '100' && b.g.length === 1 && c.g.length === 1, { a, b, c });
const r = { eksi: await dene(100, '-50'), fazla: await dene(100, '101'), bos: await dene(100, ''), kesir: await dene(100, '2.5') };
T('A2 eksi, gönderilenden fazla, boş ve küsuratlı teslim buluta gönderilmez, uyarı verilir', Object.values(r).every(x => x.g.length === 0 && x.t.some(m => /⚠️/.test(m))), r);
T('A3 fazla teslim uyarısı gönderilen adedi söyler', r.fazla.t.some(m => /100 adetten fazla/.test(m)), r.fazla.t);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
