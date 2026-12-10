// v217 — İş emri malzeme düzenleme ("Malzeme / Kumaş" → Kaydet) stok düşümü:
//  A) kaydedilirken stokta karşılığı olmayan (bağsız) satır hiç düşülmemişti: sonradan aynı adda kart olsa da değişmeden kaydedilince stok AZALMAZ
//     (eskiden geri eklenmeden düşülüyordu). Bağlı satırda yalnız fark düşer; silinen bağlı satır geri gelir; yeni satır düşer
//  B) eksi miktar / tutar reddedilir (hiçbir şey değişmez) · C) tamamlanmış iş emrinde kayıt yapılmaz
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

// adlarla hammadde + iş emri kurar; düzenleme ekranını açar, adımları uygular, kaydeder
const calis = (o) => page.evaluate((o) => {
  db.rol = 'patron'; db.personelMod = false; const ek = Math.random().toString(36).slice(2, 6); const H = {};
  for (const [ad, stok] of Object.entries(o.ham)) { const h = { id: nid('h'), ad: ad + ' ' + ek, kat: 'Aksesuar', birim: 'ad', stok, alis: 1, pb: 'TL' }; db.hammadde.push(h); H[ad] = h; }
  const i = { id: nid('ie'), urun: 'Deneme', kod: 'DN', urunId: null, birim: 'adet', hedef: 10, durum: o.durum || 'devam', baslangic: Date.now(), gun: 5, renkDagilim: [], duraklar: [],
    malzeme: o.mal.map(m => ({ ad: m.ad + ' ' + ek, mik: m.mik, birim: 'ad', renk: '', tutar: 0, pb: 'TL', durum: 'var', hid: m.bagli ? H[m.ad].id : null })) };
  db.isemirleri.push(i); save(); const t = []; const eskiT = window.toast; window.toast = (m) => t.push(m);
  ieMalDuzenle(i.id); if (o.durum === 'tamam') { ieMal = i.malzeme.map((m, x) => ({ ...m, _eski: x })); }
  for (const a of (o.adim || [])) { if (a[0] === 'sil') ieMalSil(a[1]); else if (a[0] === 'ekle') { ieMalEkle(); const n = ieMal.length - 1; ieMalSet(n, 'ad', a[1] + ' ' + ek); ieMalSet(n, 'mik', a[2]); } else ieMalSet(a[1], a[0], a[2]); }
  const once = JSON.stringify(i.malzeme); ieMalKaydet(i.id); window.toast = eskiT; try { closeM(); } catch (e) {}
  const st = {}; for (const k in H) st[k] = H[k].stok;
  return { st, bag: i.malzeme.map(m => !!m.hid), mik: i.malzeme.map(m => m.mik), degismedi: JSON.stringify(i.malzeme) === once, toast: t };
}, o);

// ---- A) stok düşümü ----
const a1 = await calis({ ham: { Kumaş: 1240, Etiket: 500 }, mal: [{ ad: 'Kumaş', mik: 180 }, { ad: 'Etiket', mik: 80 }] });
T('A1 bağsız satırlar değişmeden kaydedilince stok azalmaz (1240 / 500 kalır), satırlar bağsız kalır', a1.st.Kumaş === 1240 && a1.st.Etiket === 500 && a1.bag.every(b => !b), a1);
const a2 = await calis({ ham: { Kumaş: 100 }, mal: [{ ad: 'Kumaş', mik: 10, bagli: true }] });
T('A2 bağlı satır değişmeden kaydedilince stok aynı', a2.st.Kumaş === 100 && a2.bag[0], a2);
const a3 = await calis({ ham: { Kumaş: 100 }, mal: [{ ad: 'Kumaş', mik: 10, bagli: true }], adim: [['mik', 0, 15]] });
T('A3 bağlı satırda miktar 10 → 15: yalnız fark (5) düşer', a3.st.Kumaş === 95, a3);
const a4 = await calis({ ham: { Kumaş: 100 }, mal: [{ ad: 'Kumaş', mik: 10, bagli: true }], adim: [['sil', 0]] });
T('A4 bağlı satır silinince düşülen miktar stoğa geri gelir', a4.st.Kumaş === 110 && a4.mik.length === 0, a4);
const a5 = await calis({ ham: { Kumaş: 1240, Düğme: 300 }, mal: [{ ad: 'Kumaş', mik: 180 }], adim: [['ekle', 'Düğme', 40]] });
T('A5 yeni eklenen satır düşer (300 → 260); bağsız eski satır yine düşülmez', a5.st.Düğme === 260 && a5.st.Kumaş === 1240 && JSON.stringify(a5.bag) === '[false,true]', a5);
const a6 = await calis({ ham: { Kumaş: 1240 }, mal: [{ ad: 'Kumaş', mik: 180 }], adim: [['tutar', 0, 2500]] });
T('A6 bağsız satırda yalnız tutar değişince stok azalmaz', a6.st.Kumaş === 1240 && !a6.bag[0], a6);
const a7 = await calis({ ham: { Kumaş: 1240 }, mal: [{ ad: 'Kumaş', mik: 180 }], adim: [['mik', 0, 200]] });
T('A7 bağsız satırın miktarı değiştirilirse artık stoğa bağlanır ve yeni satır gibi düşer (1240 → 1040)', a7.st.Kumaş === 1040 && a7.bag[0], a7);

// ---- B) eksi değer ----
const b1 = await calis({ ham: { Kumaş: 100 }, mal: [{ ad: 'Kumaş', mik: 10, bagli: true }], adim: [['mik', 0, -50]] });
T('B1 eksi miktar reddedilir: stok ve satır değişmez', b1.st.Kumaş === 100 && b1.degismedi && b1.toast.some(m => /eksi olamaz/.test(m)), b1);
const b2 = await calis({ ham: { Kumaş: 100 }, mal: [{ ad: 'Kumaş', mik: 10, bagli: true }], adim: [['tutar', 0, -5]] });
T('B2 eksi tutar reddedilir', b2.st.Kumaş === 100 && b2.degismedi, b2);
T('B3 yeni iş emrinde de eksi malzeme miktarı / tutarı reddedilir', /Malzeme miktarı ve tutarı eksi olamaz/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')));

// ---- C) tamamlanmış iş emri ----
const c1 = await calis({ ham: { Kumaş: 100 }, mal: [{ ad: 'Kumaş', mik: 10, bagli: true }], durum: 'tamam', adim: [['mik', 0, 60]] });
T('C1 tamamlanmış iş emrinde malzeme kaydı yapılmaz (stok 100)', c1.st.Kumaş === 100 && c1.degismedi, c1);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
