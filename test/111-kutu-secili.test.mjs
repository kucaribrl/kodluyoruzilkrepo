// v265 — Kutucuğa dokununca içindeki yazı seçili gelir, yazınca silinir; ikinci dokunuş imleci koyar. Gerçek fare + klavye.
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

const deger = (s) => page.locator(s).inputValue();
await page.evaluate(() => { db.rol = 'patron'; db.personelMod = false; formUrun(); });
const yaz = async (s, v) => page.evaluate(([s, v]) => { document.querySelector(s).value = v; }, [s, v]);
await yaz('#u-ad', 'Eski Ad'); await yaz('#u-alis', '125'); await yaz('#u-not', 'eski not');
await page.click('#u-ad'); await page.keyboard.type('Yeni');
T('A1 yazı kutusu: dokununca seçili, yazınca eskisi silinir', await deger('#u-ad') === 'Yeni', await deger('#u-ad'));
await page.click('#u-alis'); await page.keyboard.type('90');
T('A2 sayı kutusu: dokununca seçili, yazınca eskisi silinir', await deger('#u-alis') === '90', await deger('#u-alis'));
await page.click('#u-alis'); await page.keyboard.press('End'); await page.keyboard.type('5');
T('A3 açık kutuya ikinci dokunuş seçmez, yazılan korunur', await deger('#u-alis') === '905', await deger('#u-alis'));
await page.click('#u-ad'); await page.click('#u-alis'); 
T('A4 yalnız dokunmak değeri değiştirmez', await deger('#u-alis') === '905' && await deger('#u-ad') === 'Yeni');
await page.click('#u-not'); await page.keyboard.press('End'); await page.keyboard.type('X');
T('A5 çok satırlı not alanı seçilmez', await deger('#u-not') === 'eski notX', await deger('#u-not'));
await page.evaluate(() => { document.activeElement.blur(); document.getElementById('u-ad').focus(); });
await page.keyboard.press('End'); await page.keyboard.type('Z');
const kod = await page.evaluate(() => { const e = document.getElementById('u-marka'); e.value = 'abc'; e.setSelectionRange(3, 3); e.focus(); return [e.selectionStart, e.selectionEnd]; });
T('A6 kodun kendi odaklaması seçmez (arama yazarken harf kaybolmaz)', kod[0] === 3 && kod[1] === 3 && await deger('#u-ad') === 'YeniZ', kod);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
