// v226 — Müşteri sepeti yeni görünüm: ürün satırında renk dağılımı ve satır tutarı, Düzenle / Çıkar (onaylı), indirime en yakın ürün çubuğu,
// özet (ara toplam, miktar indirimi, toplam), iletişim alanları ve Siparişi Gönder tutarı. Hesap mantığı değişmedi. Sentetik veri; Firebase yok.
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
  const r = {}; const pov = document.getElementById('pov');
  portalOnizle(); portalSepet = [];
  const a = db.urunler.find(u => renkObjs(u).filter(x => (+x.stok || 0) >= 25).length && !portalEskiFiyat(u));
  const b = db.urunler.find(u => u !== a && renkObjs(u).some(x => (+x.stok || 0) >= 1));
  const ra = renkObjs(a).find(x => (+x.stok || 0) >= 25);
  for (let i = 0; i < 3; i++) portalRenkMik(a.id, ra.ad, 1);
  portalRenkMik(b.id, renkObjs(b).find(x => (+x.stok || 0) >= 1).ad, 1);
  portalView = 'sepet'; portalCiz();
  const kd = kademeler()[0];
  r.cubuk = (pov.querySelector('.pvkad') || {}).textContent || '';
  r.cubukDogru = r.cubuk.includes(a.ad) && r.cubuk.includes((kd.min - 3) + ' ') && r.cubuk.includes('3 / ' + kd.min);
  const t = pov.textContent;
  r.renk = t.includes(ra.ad + ' 3');
  r.satir = t.includes(TL(portalKalemFiyat(portalSepet.find(k => k.uid === a.id)).net * 3));
  r.alanlar = ['p-ad', 'p-tel', 'p-sehir', 'p-adres', 'p-not', 'p-kupon'].every(id => document.getElementById(id));
  const gonder = [...pov.querySelectorAll('button')].find(x => x.textContent.includes('Siparişi Gönder'));
  r.gonder = !!gonder && gonder.textContent.includes(TL(portalNetTotal()));
  r.indirimYok = !t.includes('Miktar indirimi');
  // kademe eşiğini geç → özet satırında miktar indirimi
  for (let i = 3; i < kd.min; i++) portalRenkMik(a.id, ra.ad, 1);
  portalView = 'sepet'; portalCiz();
  const kaz = portalListeTotal() - portalTotal();
  r.kaz = kaz > 0 && pov.textContent.includes('Miktar indirimi') && pov.textContent.includes('−' + TL(kaz));
  // Çıkar: onay sorulur, Vazgeç → kalır, Evet → çıkar
  const cik = () => [...pov.querySelectorAll('a')].find(x => x.textContent === 'Çıkar' && x.getAttribute('onclick').includes('(' + b.id + ')'));
  cik().click(); r.onay = document.getElementById('cov').classList.contains('show') && document.getElementById('cMsg').textContent.includes(b.ad);
  document.getElementById('cNo').click(); r.vazgec = portalSepet.some(k => k.uid === b.id);
  cik().click(); document.getElementById('cYes').click(); r.cikti = !portalSepet.some(k => k.uid === b.id) && portalSepet.some(k => k.uid === a.id);
  portalSepet = []; portalCiz(); r.bos = pov.textContent.includes('Sepetiniz boş') && !document.getElementById('p-ad');
  portalKapat();
  return r;
});
T('A1 indirime en yakın ürün çubuğu: ürün adı, kalan miktar ve ilerleme doğru', R.cubukDogru, R.cubuk);
T('A2 satırda renk dağılımı ve satır tutarı yazar', R.renk && R.satir, R);
T('A3 iletişim / kupon alanları duruyor; Siparişi Gönder düğmesinde net toplam yazar', R.alanlar && R.gonder, R);
T('A4 eşik altında "Miktar indirimi" satırı yok, eşik geçilince indirim tutarıyla görünür', R.indirimYok && R.kaz, R);
T('A5 Çıkar onay sorar; Vazgeç ürünü bırakır, Evet yalnız o ürünü çıkarır', R.onay && R.vazgec && R.cikti, R);
T('A6 boş sepette "Sepetiniz boş" ekranı, form yok', R.bos, R);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
