// v211 — Ana ekran "Bekleyen İşler" rol/izin süzgeci: her satır kendi iznine bağlı.
// Eski hâl: "para görür" izni olan her rol (patron/ortak ya da patronun para izni verdiği mağaza) TÜM listeyi görüyordu
// (portal siparişi, düzeltme talebi, çek, düzenli gider, iş emri, hammadde…).
// Sentetik veri; Firebase yok. Sunucu rastgele portta, sw.js → 404.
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
await page.waitForFunction(() => typeof db !== 'undefined' && document.getElementById('app'));
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 400) : '')); } };

// Her türden birer bekleyen iş üret; rol başına rPanel() çiz ve listedeki türleri topla
const sonuc = await page.evaluate(() => {
  const now = Date.now(), gun = 864e5;
  const yedek = { rol: db.rol, personelMod: db.personelMod, rolAyar: JSON.parse(JSON.stringify(db.rolAyar || {})) };
  db.bekleyenPortal = [{ id: 98001, mus: 'PORTAL-MUS', kalemler: [], tutar: 0, tarih: now }];
  db.satislar.push(
    { id: 98011, tip: 'satis', mus: 'DUZELTME-MUS', pb: 'TL', tutar: 0, kalemler: [], odemeler: [], tarih: now, duzeltmeTalep: [{ durum: 'bekliyor', t: now }] },
    { id: 98012, tip: 'satis', mus: 'AYRILAN-MUS', pb: 'TL', tutar: 0, kalemler: [], odemeler: [], tarih: now, teslimDurum: 'ayrildi' },
    { id: 98013, tip: 'satis', mus: 'TOPLAMA-MUS', pb: 'TL', tutar: 0, kalemler: [], odemeler: [], tarih: now, depo: 'bekliyor' },
    { id: 98014, tip: 'satis', mus: 'HAZIR-MUS', pb: 'TL', tutar: 0, kalemler: [], odemeler: [], tarih: now, teslimDurum: 'ayrildi', depo: 'hazir' });
  db.cekler.push({ id: 98021, tip: 'alinan', durum: 'portfoyde', vade: now + gun, cari: 'CEK-CARI', tutar: 1 });
  db.isemirleri.push({ id: 98031, durum: 'devam', baslangic: now - 10 * gun, gun: 1, urun: 'IE-URUN' });
  db.hammadde.push({ id: 98041, ad: 'HAM-AZ', kritik: 5, stok: 1, birim: 'm' });
  db.malSiparis.push({ id: 98051, ad: 'MALSIP', durum: 'bekliyor', beklenen: now + gun, miktar: 1, birim: 'm' });
  db.duzenliGider = (db.duzenliGider || []).concat([{ id: 98061, ad: 'GIDER-X', gun: 1, tutar: 1, aktif: true }]);
  const tur = b => {
    const t = b.t + ' ' + b.s;
    if (/portal siparişi/.test(t)) return 'portal';
    if (/düzeltme talebi/.test(t)) return 'duzeltme';
    if (/AYRILAN-MUS/.test(t) && /mal ayrıldı/.test(t)) return 'ayrilan';
    if (/HAZIR-MUS/.test(t) && /mal ayrıldı/.test(t)) return 'hazir';
    if (/toplama emri/.test(t)) return 'toplama';
    if (/Çek (tahsilatı|ödemesi)/.test(t)) return 'cek';
    if (/İş Emri #98031/.test(t)) return 'isemri';
    if (/HAM-AZ azaldı/.test(t)) return 'hammadde';
    if (/MALSIP siparişi/.test(t)) return 'malsip';
    if (/düzenli gider/.test(t)) return 'gider';
    return null;
  };
  const ciz = (rol, ayar, pm) => {
    db.rol = rol; db.personelMod = pm; db.rolAyar = ayar || {}; window._bek = [];
    rPanel();
    return [...new Set((window._bek || []).map(tur).filter(Boolean))].sort();
  };
  const r = {
    patron: ciz('patron', null, false),
    ortak: ciz('ortak', null, false),
    magaza: ciz('magaza', null, true),
    magazaPara: ciz('magaza', { magaza: { para: true } }, true),
    depocu: ciz('depocu', null, true),
    depocuPara: ciz('depocu', { depocu: { para: true } }, true),
    fason: ciz('fason', null, true),
    fasontakip: ciz('fasontakip', null, true),
  };
  db.rol = yedek.rol; db.personelMod = yedek.personelMod; db.rolAyar = yedek.rolAyar;
  return r;
});
const esit = (a, b) => JSON.stringify(a) === JSON.stringify([...b].sort());
const HEPSI = ['ayrilan', 'hazir', 'portal', 'duzeltme', 'toplama', 'cek', 'isemri', 'hammadde', 'malsip', 'gider'];
T('R1 patron tüm yönetim işlerini görür (portal, düzeltme, çek, gider, üretim, hammadde, toplama, ayrılan)', esit(sonuc.patron, HEPSI), sonuc.patron);
T('R2 ortak da aynı listeyi görür', esit(sonuc.ortak, HEPSI), sonuc.ortak);
T('R3 mağaza: yalnız teslim bekleyen (ayrılan) ve toplama emri', esit(sonuc.magaza, ['ayrilan', 'hazir', 'toplama']), sonuc.magaza);
T('R4 mağazaya "para görür" verilse bile portal / çek / gider / üretim / düzeltme GÖRMEZ', esit(sonuc.magazaPara, ['ayrilan', 'hazir', 'toplama']), sonuc.magazaPara);
T('R5 depocu: yalnız toplama emri ve hazırlanmış teslim bekleyen (depoya gönderilmemiş satış görünmez, v242)', esit(sonuc.depocu, ['hazir', 'toplama']), sonuc.depocu);
T('R6 depocuya "para görür" verilse bile yönetim işleri GÖRÜNMEZ', esit(sonuc.depocuPara, ['hazir', 'toplama']), sonuc.depocuPara);
T('R7 fasoncu: yalnız iş emri (hammadde / mal siparişi / toplama yok)', esit(sonuc.fason, ['isemri']), sonuc.fason);
T('R8 fason takipçi: üretim + hammadde + mal siparişi; satış / para işleri yok', esit(sonuc.fasontakip, ['isemri', 'hammadde', 'malsip']), sonuc.fasontakip);

// v241 — yeni satış patronun listesinde görünür: başa gelir, iki kez yazılmaz, 5'ten fazlası "Tümünü gör" ile açılır
const y = await page.evaluate(() => {
  const yedek = { rol: db.rol, pm: db.personelMod }, now = Date.now(), ort = { tip: 'satis', pb: 'TL', tutar: 0, kalemler: [], odemeler: [], teslimDurum: 'ayrildi' };
  db.rol = 'patron'; db.personelMod = false; window._bekTum = false;
  for (let i = 0; i < 7; i++) db.satislar.push({ ...ort, id: 98100 + i, mus: 'ESKI-' + i, tarih: now - 5 * 864e5 });
  db.satislar.push({ ...ort, id: 98201, mus: 'YENI-AYRI', tarih: now }, { ...ort, id: 98202, mus: 'YENI-DEPO', tarih: now, depo: 'bekliyor' },
    { ...ort, id: 98203, mus: 'YENI-TESLIM', tarih: now, teslimDurum: 'teslim' }, { ...ort, id: 98204, mus: 'YENI-IPTAL', tarih: now, iptal: true });
  rPanel();
  const say = () => document.querySelectorAll('#app .todo').length, metin = () => [...document.querySelectorAll('#app .todo')].map(x => x.textContent).join('|');
  const r = { ilk: say(), ilkMetin: metin(), toplam: window._bek.length, depo: window._bek.filter(b => /YENI-DEPO/.test(b.t)).length };
  const a = [...document.querySelectorAll('#app .sec a')].find(x => /Tümünü gör/.test(x.textContent)); if (a) a.click();
  r.acik = say(); r.acikMetin = metin();
  window._bekTum = false; db.rol = yedek.rol; db.personelMod = yedek.pm;
  return r;
});
T('R9 bugünkü satışlar (ayrılan + toplama emri) ilk 5 satırda görünür', y.ilk === 5 && /YENI-AYRI/.test(y.ilkMetin) && /YENI-DEPO/.test(y.ilkMetin), y);
T('R10 hem ayrılan hem toplama emri olan satış tek satır', y.depo === 1, y);
T('R11 "Tümünü gör" bütün işleri açar', y.acik === y.toplam && y.toplam > 5 && /ESKI-6/.test(y.acikMetin), y);
T('R12 teslim edilmiş ve iptal satış bekleyen işlere düşmez', !/YENI-TESLIM|YENI-IPTAL/.test(y.acikMetin), y);

// v243 — kritik stok bilgisi depocunun ana ekranında yok, diğer rollerde duruyor
const kr = await page.evaluate(() => {
  const yedek = { rol: db.rol, pm: db.personelMod }, r = {};
  for (const rol of ['patron', 'magaza', 'depocu']) { db.rol = rol; db.personelMod = rol !== 'patron'; rPanel(); r[rol] = /Kritik Stok/i.test(document.querySelector('#app').textContent); }
  db.rol = yedek.rol; db.personelMod = yedek.pm;
  return r;
});
T('R13 depocu ana ekranda kritik stok görmez; patron ve mağaza görür', !kr.depocu && kr.patron && kr.magaza, kr);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
