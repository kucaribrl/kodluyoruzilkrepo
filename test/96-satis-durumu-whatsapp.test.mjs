// v241 — SATIŞ DURUMU iki seçenek + telefonda WhatsApp. Gerçek index.html, yerel kip, dış ağ kapalı.
// A formda yalnız "Satışı Yolla" / "Siparişi Ayır"; ikisi de satıştır (stok düşer, borç yazılır) ve depocuya düşer.
// B ayır: depocu yalnız "Mal Ayrıldı" der, sevk edemez; yönetici "Satışı Yolla" deyince depocuya sevk işi olur.
// C yolla: depocu hazırlar → kargoda → teslim (telefonsuz müşteride de); tutar içeren WhatsApp mesajı açılmaz.
// D eski teslim edilmiş satış düzenlenince durumu değişmez.
// E telefonda WhatsApp yeni sekme açmadan (whatsapp://) açılır — dönüşte beyaz sayfa kalmaz; bilgisayarda wa.me.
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
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 500) : '')); } };
const ev = (fn, a) => page.evaluate(fn, a);
const covAcik = () => ev(() => document.getElementById('cov').classList.contains('show'));
const evet = async () => { await page.waitForTimeout(150); await ev(() => document.getElementById('cYes').click()); await page.waitForTimeout(250); };
await ev(() => bosBaslat()); await evet();
await ev(() => {
  db.cariler.push({ id: 9501, ad: 'Sentetik Müşteri', tip: 'musteri', bakiye: 0, lokId: aktifLok });
  db.hesaplar.push({ id: 9511, ad: 'Sentetik Nakit Kasa', tur: 'nakit', bakiye: 0, lokId: aktifLok }, { id: 9512, ad: 'Sentetik Banka', tur: 'banka', bakiye: 0, lokId: aktifLok });
  db.urunler.push({ id: 9521, ad: 'Sentetik Polo', kod: 'SP1', kat: 'Tişört', birim: 'adet', bedenler: [], seri: 1, pb: 'TL', alis: 100, satis: 250, kritik: 0, stok: 20,
    renkler: [{ ad: 'Siyah', stok: 10, loklar: { [aktifLok]: 10 } }, { ad: 'Beyaz', stok: 10, loklar: { [aktifLok]: 10 } }] });
  lokMig(db); save(); stokProjYukle(); });


const wait = ms => page.waitForTimeout(ms);
const sat = async (sec) => { await ev((sec) => { formSatis(); sMusId = 9501; sepet = [{ uid: 9521, urun: 'Sentetik Polo', mik: 2, birim: 'adet', fiyat: 250, renkler: [{ ad: 'Siyah', mik: 2 }] }]; cizSepet(); if (sec) $('td-' + sec).click(); }, sec);
  const form = await ev(() => ({ sec: [...document.querySelectorAll('#mB [id^="td-"]')].map(x => x.id), metin: $('mB').textContent }));
  await ev(() => kaydetSatis()); await wait(200);
  return { form, s: await ev(() => { const s = db.satislar[db.satislar.length - 1]; return { id: s.id, is: s.depoIs, depo: s.depo, t: s.teslimDurum, stok: urun(9521).renkler[0].stok, bak: cari(9501).bakiye }; }) }; };
const oku = id => ev(id => { const s = db.satislar.find(x => x.id === id); return { is: s.depoIs, depo: s.depo, t: s.teslimDurum, a: s.sipDurum }; }, id);
await ev(() => { window.__wa = 0; window.waAc = () => { window.__wa++; }; });

const y = await sat('');
T('A1 formda yalnız iki seçenek; "depocu hazırlasın" kutusu ve "siparişe al" yok', JSON.stringify(y.form.sec) === '["td-yolla","td-ayir"]' && !/Siparişe al|toplama emri gönder/.test(y.form.metin), y.form.sec);
T('A2 varsayılan "Satışı Yolla": depocuya düşer, stok 10→8, borç 500', y.s.is === 'yolla' && y.s.depo === 'bekliyor' && y.s.t === 'ayrildi' && y.s.stok === 8 && y.s.bak === 500, y.s);
const a = await sat('ayir');
T('A3 "Siparişi Ayır": depocuya düşer, stok 8→6, borç 1000', a.s.is === 'ayir' && a.s.depo === 'bekliyor' && a.s.stok === 6 && a.s.bak === 1000, a.s);

await ev(() => { db.rol = 'depocu'; });
await ev(id => { depoEmri(id); depoTik(id, '0_0'); }, a.s.id);
T('B1 ayırma emrinde düğme "Mal Ayrıldı"', /Mal Ayrıldı/.test(await ev(() => $('mB').textContent)));
await ev(id => { depoHazirla(id); }, a.s.id); await wait(150);
const b2 = await ev(id => { depoEmri(id); return $('mB').textContent; }, a.s.id);
T('B2 ayrıldıktan sonra depocuda kargo / teslim / yolla düğmesi yok', /Mal ayrıldı/.test(b2) && !/Kargoda|Satışı Yolla/.test(b2), b2);
await ev(id => { depoSevkIlerlet(id); satisDurum(id); satisYolla(id); db.satislar.find(x => x.id === id).sipDurum = 'onaylandi'; sipAsamaSet(id, 'kargoda'); }, a.s.id);
{ const o = await oku(a.s.id); T('B3 depocu ayrılan siparişi hiçbir yoldan sevk edemez', o.t === 'ayrildi' && o.is === 'ayir' && o.a === 'onaylandi', o); }
await ev(id => { db.rol = 'patron'; satisFis(id); }, a.s.id);
T('B4 yöneticide "Satışı Yolla" düğmesi var', /Satışı Yolla/.test(await ev(() => $('mB').textContent)));
await ev(id => { satisYolla(id); db.rol = 'depocu'; go('panel'); }, a.s.id); await wait(400);
T('B5 yollanınca depocunun ekranına "sevk edilecek" düşer', await ev(id => depoSevkBekleyen().some(s => s.id === id) && /sevk edilecek/.test($('app').textContent), a.s.id));

await ev(id => { depoEmri(id); depoTik(id, '0_0'); depoHazirla(id); }, y.s.id); await wait(150);
await ev(() => { window.__wa = 0; });
await ev(id => { depoEmri(id); [...document.querySelectorAll('#mB button')].find(b => /Kargoda/.test(b.textContent)).click(); }, y.s.id); await evet(); await wait(400);
{ const o = await oku(y.s.id); T('C1 depocu hazırladı → kargoda (telefonsuz müşteri)', o.depo === 'hazir' && o.a === 'kargoda' && o.t === 'ayrildi', o); }
await ev(() => [...document.querySelectorAll('#mB button')].find(b => /Teslim/.test(b.textContent)).click()); await evet(); await wait(400);
{ const o = await oku(y.s.id); T('C2 kargoda → teslim; sevk listesinden çıkar', o.a === 'teslim' && o.t === 'teslim' && await ev(id => !depoSevkBekleyen().some(s => s.id === id), y.s.id), o); }
T('C3 depocuda tutarlı WhatsApp mesajı açılmaz', await ev(() => window.__wa) === 0);
T('C4 aşamalar stok ve borcu değiştirmez', await ev(() => urun(9521).renkler[0].stok === 6 && cari(9501).bakiye === 1000));

T('C5 hazırlanan müşteri (portal) siparişi de depocunun sevk listesinde', await ev(() => { const s = { id: 77001, tip: 'satis', mid: 9501, mus: 'P', kaynak: 'portal', depo: 'hazir', teslimDurum: 'ayrildi', tarih: Date.now(), kalemler: [], odemeler: [], tutar: 0 }; db.satislar.push(s); const v = depoSevkBekleyen().includes(s); db.satislar.pop(); return v; }));
await ev(() => { db.rol = 'patron'; });
await ev(id => { formSatis(0, id); $('s-sevk').value = 'not'; kaydetSatis(); }, y.s.id); await wait(200);
{ const o = await oku(y.s.id); T('D1 teslim edilmiş satış düzenlenince durumu aynı', o.t === 'teslim' && o.is === 'yolla' && o.depo === 'hazir', o); }
await ev(id => { const s = db.satislar.find(x => x.id === id); delete s.depoIs; s.depo = null; s.teslimDurum = 'ayrildi'; formSatis(0, id); kaydetSatis(); }, y.s.id); await wait(200);
{ const o = await oku(y.s.id); T('D2 eski "ayrıldı" satış, seçim yapılmadan kaydedilince aynı kalır', o.t === 'ayrildi' && !o.is && !o.depo, o); }

const e = await ev(() => { const r = { adres: waUygAdres('905321112233', 'a & b'), bos: waUygAdres('', 'x') }; const w = window.open; const g = []; window.open = (u, h) => { g.push([u, h]); return {}; }; r.pc = _telefonMu(); waLink('905321112233', 'x'); window.open = w; r.g = g; return r; });
T('E1 bilgisayarda wa.me yeni sekmede', e.pc === false && e.g.length === 1 && /^https:\/\/wa\.me\/905321112233\?text=x$/.test(e.g[0][0]), e);
T('E2 telefon adresi doğrudan uygulama (numaralı / numarasız)', e.adres === 'whatsapp://send?phone=905321112233&text=a%20%26%20b' && e.bos === 'whatsapp://send?text=x', e);
const ctx = await br.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', serviceWorkers: 'block' });
const tp = await ctx.newPage(); await tp.route(/^https?:\/\/(?!localhost)/, r => r.abort());
await tp.goto(`http://localhost:${srv.address().port}/`); await tp.waitForFunction(() => typeof db !== 'undefined' && window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam');
await tp.evaluate(() => { window.__acik = 0; window.open = () => { window.__acik++; return {}; }; waLink('905321112233', 'x'); }); await tp.waitForTimeout(500);
T('E3 telefonda yeni sekme açılmaz, uygulama ekranı yerinde kalır', ctx.pages().length === 1 && await tp.evaluate(() => _telefonMu() && window.__acik === 0 && document.getElementById('app').children.length > 0));
T('Z sayfa hatası yok', errs.length === 0, errs);
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
