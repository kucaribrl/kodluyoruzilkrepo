// v254 — Fasoncu işletmenin cari bakiyelerini hiçbir ekranda göremez; Rol İzinleri de açamaz. Fason takipçi de görmez, patron eskisi gibi görür.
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

const R = await page.evaluate(() => {
  const BAK = '98.765', r = {}, ov = () => document.getElementById('ov').classList.contains('show') ? document.getElementById('mB').innerText : '';
  const fas = { id: nid('c'), tip: 'fason', ad: 'Gizli Atölye', tel: '', bakiye: 98765, doviz: 'TL' }, ted = { id: nid('c'), tip: 'tedarikci', ad: 'Gizli Kumaşçı', tel: '', bakiye: 98765, doviz: 'TL' },
    mus = { id: nid('c'), tip: 'musteri', ad: 'Gizli Müşteri', tel: '', bakiye: 98765 };
  db.cariler.push(fas, ted, mus);
  const topla = (rol, pm, ayar) => { db.rol = rol; db.personelMod = pm; db.rolAyar = ayar || {}; const x = {};
    closeM(); go('panel'); x.panel = document.getElementById('app').innerText; x.modul = modulListe().map(m => m.ad); go('cari'); x.git = cur; x.cariEkran = document.getElementById('app').innerText;
    x.kart = {}; for (const c of [fas, ted, mus]) { closeM(); cariKart(c.id); x.kart[c.tip] = ov(); } closeM(); ekstreGoster(fas.id); x.ekstre = ov();
    closeM(); fasonKarneListe(); x.karne = ov(); x.karneTik = /cariKart/.test(document.getElementById('mB').innerHTML);
    closeM(); genelAra(); document.getElementById('ga-q').value = 'gizli'; genelAraCiz(); x.ara = document.getElementById('ga-res').innerText; closeM();
    document.body.insertAdjacentHTML('beforeend', '<div id="t-gecici"><input id="h-ted" value="Gizli Kumaşçı"><div id="h-ted-borc"></div><input id="ms-ted" value="Gizli Kumaşçı"><div id="ms-ted-borc"></div></div>');
    hamTedBorc(); msTedBorc(); x.ted = document.getElementById('h-ted-borc').innerText + '|' + document.getElementById('ms-ted-borc').innerText; document.getElementById('t-gecici').remove();
    x.para = paraGoster(); x.sizinti = [x.panel, x.cariEkran, ...Object.values(x.kart), x.ekstre, x.karne, x.ara, x.ted].filter(m => m.includes(BAK)).length; return x; };
  r.fason = topla('fason', true);
  r.izinli = topla('fason', true, { fason: { para: true, views: { cari: true } } });
  r.takip = topla('fasontakip', true);
  r.patron = topla('patron', false);
  db.rol = 'patron'; db.personelMod = false; db.rolAyar = {}; rolIzinAyar(); rolIzinSec('fason'); r.ri = document.getElementById('ri-body').innerHTML; rolIzinSec('magaza'); r.riMag = document.getElementById('ri-body').innerHTML; closeM();
  return r;
});
const kisa = x => ({ git: x.git, modul: x.modul, sizinti: x.sizinti, karne: x.karne.slice(0, 200), ted: x.ted });
T('A1 fasoncu Cari ekranını açamaz, modüllerde Cari yok', R.fason.git === 'panel' && !R.fason.modul.includes('Cari'), kisa(R.fason));
T('A2 fasoncu hiçbir ekranda cari bakiyesi görmez (kart, ekstre, karne, arama, tedarikçi borcu)', R.fason.sizinti === 0 && Object.values(R.fason.kart).every(k => k === '') && R.fason.ekstre === '', kisa(R.fason));
T('A3 Fason Karnesi açılır ama borç kutusu ve cari bağlantısı yok', /Gizli Atölye/.test(R.fason.karne) && !/BORÇ/.test(R.fason.karne) && !R.fason.karneTik, kisa(R.fason));
T('A4 tedarikçi adı tanınır, borcu yazılmaz', R.fason.ted === '✓ Kayıtlı tedarikçi|✓ Kayıtlı tedarikçi', R.fason.ted);
T('B1 Rol İzinleri\'nde eskiden açılmış cari / para izni de göstermez', R.izinli.git === 'panel' && !R.izinli.para && R.izinli.sizinti === 0, kisa(R.izinli));
T('B2 Rol İzinleri: fasoncuda cari / para seçeneği yok, mağazada var', !/'cari'|'para'/.test(R.ri) && /'cari'/.test(R.riMag) && /'para'/.test(R.riMag));
T('C1 fason takipçi de bakiye görmez', R.takip.git === 'panel' && R.takip.sizinti === 0, kisa(R.takip));
T('C2 patron her şeyi eskisi gibi görür', R.patron.git === 'cari' && /98\.765/.test(R.patron.karne) && R.patron.karneTik && /98\.765/.test(R.patron.ted) && Object.values(R.patron.kart).every(k => /98\.765/.test(k)) && /98\.765/.test(R.patron.ara), kisa(R.patron));

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
