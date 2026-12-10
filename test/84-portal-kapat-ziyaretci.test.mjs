// v222 — Portal ✕ düğmesi: giriş yapmamış ziyaretçi (müşteri cihazı, #siparis bağlantısı) ✕'e basınca portal kapanıp arkadaki
// örnek veriyle yönetici ekranı AÇILMAZ; portalda (katalogda) kalır. Yönetici cihazında / önizlemede ✕ yine portalı kapatır. Firebase yok.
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
  const r = {}; const pov = () => document.getElementById('pov').style.display;
  // 1) Ziyaretçi: müşteri cihazı (bulutMusteriMod), giriş yok (portal giriş ekranını gösterir) — ✕
  bulutMusteriMod = true; portalAc(); r.acik = pov() === 'block'; r.ilkView = portalView;
  portalKapat(); r.ziyGiris = { pov: pov(), view: portalView };
  portalKapat(); r.ziyKatalog = { pov: pov(), view: portalView };
  // 2) Önizleme (yönetici portalı gösteriyor) — müşteri cihazı olsa da önizlemede kapanır
  portalPreview = true; document.getElementById('pov').style.display = 'block'; portalKapat(); r.oniz = pov(); portalPreview = false;
  // 3) Yönetici cihazı (müşteri modu değil, giriş yok): ✕ portalı kapatıp uygulamaya döner
  bulutMusteriMod = false; portalAc(); portalKapat(); r.yonetici = { pov: pov(), cur };
  return r;
});
T('A1 ziyaretçi ✕ → portal açık kalır (yönetici ekranı açılmaz), giriş ekranı gösterilir', R.acik && R.ziyGiris.pov === 'block' && R.ziyGiris.view === 'bulutgiris', R);
T('A2 ikinci ✕ de portalı kapatmaz', R.ziyKatalog.pov === 'block', R);
T('A3 önizlemede ✕ portalı kapatır', R.oniz === 'none', R);
T('A4 yönetici cihazında ✕ portalı kapatıp uygulamaya döner', R.yonetici.pov === 'none' && R.yonetici.cur === 'portal', R);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
