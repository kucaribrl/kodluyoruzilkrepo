// v231 — Güvenli çıkıştan sonra açılan "hesabınla giriş yap" ekranına (oturum kilidi) YAZILABİLİR.
// Hata: senkron kilidi (bulut bağlanana kadar işlem yok) klavyeyi yalnız pencerelerde serbest bırakıyordu; oturum kilidi listede yoktu → e-posta / şifre
// alanına hiçbir şey yazılmıyordu. GERÇEK index.html, dış ağ kapalı; canlı adres yerine iq_senkronZorunlu = '1'.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 600) : '')); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]);
  if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });
const ctx = await br.newContext({ serviceWorkers: 'block' });
await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
await ctx.addInitScript(() => { try { localStorage.setItem('iq_senkronZorunlu', '1'); } catch (e) {} });
const p = await ctx.newPage(); const HATA = []; p.on('pageerror', e => HATA.push(e.message));
await p.goto(`http://localhost:${srv.address().port}/`);
await p.waitForFunction(() => typeof db !== 'undefined' && document.getElementById('app') && typeof senkronKilitDenetle === 'function' && window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam');
await p.waitForTimeout(300);

// güvenli çıkıştan sonraki açılış: senkron kilidi açık + oturum kilidi (giriş ekranı) gösterilir
await p.evaluate(() => oturumKilidiGoster()); await p.waitForTimeout(150);
const g1 = await p.evaluate(() => { const i = document.getElementById('ok-mail'), r = i.getBoundingClientRect(); const ust = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { kilit: senkronKilitli(), gorunur: getComputedStyle(document.getElementById('oturumKilit')).display !== 'none', ustte: ust === i }; });
T('G1 senkron kilidi açıkken giriş ekranı görünür ve en üstte (dokunulan yer e-posta alanı)', g1.kilit && g1.gorunur && g1.ustte, g1);

await p.click('#ok-mail'); await p.keyboard.type('05321234567');
await p.click('#ok-pw'); await p.keyboard.type('gizli-parola');
const g2 = await p.evaluate(() => ({ mail: document.getElementById('ok-mail').value, pw: document.getElementById('ok-pw').value }));
T('G2 e-posta / telefon ve şifre alanına YAZILIR', g2.mail === '05321234567' && g2.pw === 'gizli-parola', g2);

await p.keyboard.press('Backspace'); await p.keyboard.press('Backspace');
const g3 = await p.evaluate(() => document.getElementById('ok-pw').value);
T('G3 silme tuşu da çalışır', g3 === 'gizli-paro', g3);

await p.evaluate(() => { document.getElementById('ok-msg').textContent = '-'; }); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
const g4 = await p.evaluate(() => document.getElementById('ok-msg').textContent);
T('G4 şifre alanında Enter girişi başlatır (bu testte bulut yok → mesaj değişti)', g4 !== '-' && g4.length > 0, g4);

// uygulamanın kendisinde klavye kilitli kalır (barkod / yanlış işlem engeli değişmedi)
const g5 = await p.evaluate(() => { const i = document.createElement('input'); i.id = 'test-uyg-girdi'; document.getElementById('app').appendChild(i); i.focus(); return document.activeElement === i; });
await p.keyboard.type('123');
const g5v = await p.evaluate(() => { const i = document.getElementById('test-uyg-girdi'); const v = i.value; i.remove(); return v; });
T('G5 kilitliyken uygulamanın içindeki alanlara klavye YİNE işlemez', g5 && g5v === '', { g5, g5v });

T('G6 sayfa hatası yok', HATA.length === 0, HATA);
console.log(`\n${ok} PASS, ${fail} FAIL`);
await br.close(); srv.close(); process.exit(fail ? 1 : 0);
