// v216 — İş emrini stoğa alırken birim çevirmesi (iş emri ile ürünün birimi farklıysa):
//  A) iş emri "adet", ürün 5'li seri: 100 adet → 20 seri girer (eskiden 100 SERİ = 500 parça giriyordu); başka depoya da çevrilerek girer
//  B) seriye tam bölünmeyen parça (52 adet) reddedilir: stok ve iş emri değişmez
//  C) iş emri 6'lı seri, ürün adet: 10 seri → 60 adet · aynı birimde (5'li / 5'li) değişiklik yok, uyarı yok
//  D) ekran birim farkını söyler · numuneden yeni ürün iş emrinin seri adediyle açılır · ürün alışı PARÇA başı maliyet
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

// iş emri + (varsa) ürün kurar, "Stoğa Al" ekranını açar, girilen adetlerle "Stoğa Al"a basar
const calis = (o) => page.evaluate((o) => {
  db.rol = 'patron'; db.personelMod = false; const lok = aktifLok; let u = null;
  if (o.urun) { u = { id: nid('u'), ad: 'Deneme Ürün ' + Math.random().toString(36).slice(2, 6), kod: 'DN', birim: o.urun.birim, seri: o.urun.seri, bedenler: [], pb: 'TL', alis: 1, satis: 2,
    renkler: o.urun.renkler.map((r, x) => ({ ad: r.ad, hex: '#' + (x + 1) + '11', barkod: '299' + x, stok: r.stok, kirik: null })), stok: 0 }; u.stok = stokTop(u); db.urunler.push(u); }
  const i = { id: nid('ie'), urun: 'Numune İş', kod: 'NM1', urunId: u ? u.id : null, birim: o.ie.birim, seriAdet: o.ie.seriAdet, hedef: o.ie.gelen, durum: 'devam', baslangic: Date.now(), gun: 5,
    renkDagilim: o.ie.renk ? o.ie.renk.map(r => ({ ad: r, adet: 1 })) : [], malzeme: [], duraklar: [{ ad: 'Dikim', durum: 'devam', gelen: o.ie.gelen, ucret: o.ie.ucret || 0 }] };
  db.isemirleri.push(i); save();
  const t0 = []; const eskiT = window.toast; window.toast = (m) => t0.push(m);
  isEmriTamamlaGoster(i.id); const not = (document.getElementById('mB').textContent.match(/📏[^\n]*/) || [''])[0];
  if (o.lok) { const s = document.getElementById('ta-lok'); if (s) s.value = o.lok; }
  const inp = [...document.querySelectorAll('#mB .syrow input[id^="ta-"]')]; inp.forEach((el, x) => { el.value = o.gir[x] != null ? o.gir[x] : 0; });
  isEmriStokla(i.id); window.toast = eskiT;
  const uu = i.urunId ? urun(i.urunId) : null;
  return { not, toast: t0, girdi: inp.length, durum: i.durum, stoklandi: !!i.stoklandi, birim: uu && uu.birim, seri: uu && uu.seri, alis: uu && uu.alis,
    stok: uu ? renkObjs(uu).map(r => +r.stok || 0) : null, stokTop: uu ? +uu.stok || 0 : null, lok: uu && o.lok ? renkObjs(uu).map(r => +(r.loklar || {})[o.lok] || 0) : null, aktif: lok };
}, o);

// ---- A) adet iş emri → 5'li seri ürün ----
const a1 = await calis({ urun: { birim: 'seri', seri: 5, renkler: [{ ad: 'Siyah', stok: 8 }] }, ie: { birim: 'adet', gelen: 100, ucret: 10 }, gir: [100] });
T('A1 100 adet → 5\'li seri üründe 20 seri girer (8 → 28)', a1.stoklandi && a1.stok[0] === 28 && a1.stokTop === 28, a1);
T('A2 ürün alışı PARÇA başı maliyet (100 parça × 10 TL = 1.000 TL → 10 TL)', a1.alis === 10, a1);
T('A3 sonuç mesajı ürünün biriminde ("20 seri")', a1.toast.some(m => /^20 seri/.test(m)), a1.toast);
const a4 = await calis({ urun: { birim: 'seri', seri: 5, renkler: [{ ad: 'Siyah', stok: 0 }, { ad: 'Beyaz', stok: 3 }] }, ie: { birim: 'adet', gelen: 60, renk: ['Siyah', 'Beyaz'] }, gir: [40, 20] });
T('A4 renk renk çevrilir (40 → 8 seri, 20 → 4 seri)', a4.stoklandi && a4.stok[0] === 8 && a4.stok[1] === 7, a4);
const lokB = await page.evaluate(() => { db.lokasyonlar = db.lokasyonlar || []; if (!db.lokasyonlar.some(x => x.id === 'D-yan')) db.lokasyonlar.push({ id: 'D-yan', ad: 'Yan Depo', tip: 'depo' }); save(); const l = lokListe().find(x => x.id !== aktifLok); return l ? l.id : null; });
if (lokB) { const a5 = await calis({ urun: { birim: 'seri', seri: 5, renkler: [{ ad: 'Siyah', stok: 0 }] }, ie: { birim: 'adet', gelen: 50 }, gir: [50], lok: lokB });
  T('A5 başka depoya da çevrilerek girer (50 adet → 10 seri)', a5.stoklandi && a5.lok[0] === 10 && a5.stok[0] === 0, a5); }
else T('A5 ikinci depo kurulabildi', false);

// ---- B) seriye tam bölünmeyen parça ----
const b1 = await calis({ urun: { birim: 'seri', seri: 5, renkler: [{ ad: 'Siyah', stok: 8 }] }, ie: { birim: 'adet', gelen: 52 }, gir: [52] });
T('B1 52 adet (5\'li seride tam bölünmez) reddedilir: stok 8 kalır, iş emri açık', !b1.stoklandi && b1.durum === 'devam' && b1.stok[0] === 8 && b1.toast.some(m => /5'in katı/.test(m)), b1);

// ---- C) seri iş emri → adet ürün; aynı birim ----
const c1 = await calis({ urun: { birim: 'adet', renkler: [{ ad: 'Siyah', stok: 4 }] }, ie: { birim: 'seri', seriAdet: 6, gelen: 10 }, gir: [10] });
T('C1 6\'lı seri iş emri, adet ürün: 10 seri → 60 adet (4 → 64)', c1.stoklandi && c1.stok[0] === 64, c1);
const c2 = await calis({ urun: { birim: 'seri', seri: 5, renkler: [{ ad: 'Siyah', stok: 2 }] }, ie: { birim: 'seri', seriAdet: 5, gelen: 10 }, gir: [10] });
T('C2 aynı birimde (5\'li / 5\'li) değişiklik yok: 10 seri → 10 seri, birim uyarısı yok', c2.stoklandi && c2.stok[0] === 12 && !c2.not, c2);
const c3 = await calis({ urun: { birim: 'seri', seri: 4, renkler: [{ ad: 'Siyah', stok: 0 }] }, ie: { birim: 'seri', seriAdet: 6, gelen: 10 }, gir: [10] });
T('C3 6\'lı seri iş emri, 4\'lü seri ürün: 10 seri = 60 parça → 15 seri', c3.stoklandi && c3.stok[0] === 15, c3);

// ---- D) ekran ve yeni ürün ----
T('D1 birim farkı varsa "Stoğa Al" ekranı söyler', /adet/.test(a1.not) && /5'li seri/.test(a1.not), a1.not);
const d2 = await calis({ ie: { birim: 'seri', seriAdet: 6, gelen: 10, renk: ['Siyah'] }, gir: [10] });
T('D2 numuneden yeni ürün iş emrinin seri adediyle açılır (6\'lı seri, 10 seri)', d2.stoklandi && d2.birim === 'seri' && d2.seri === 6 && d2.stokTop === 10, d2);
const d3 = await calis({ ie: { birim: 'seri', gelen: 10, renk: ['Siyah'] }, gir: [10] });
T('D3 seri adedi yazılmamış seri iş emrinde yeni ürünün seri adedi iş emriyle aynı (stok × seri = parça)', d3.stoklandi && d3.stokTop * d3.seri === 10, d3);

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
