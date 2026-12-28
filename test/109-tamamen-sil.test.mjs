// v263 — PATRONA ÖZEL TAMAMEN SİLME. Gerçek index.html, yerel kip, dış ağ kapalı. A yetki · B satış / iade · C ürün · D malzeme siparişi. (Bulut 2 + sunucu denetimi: test 47 E9–E11)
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
const sat = async (uid = 9521, durum = 'teslim') => { await ev(([uid, durum]) => { formSatis(); sMusId = 9501; const u = urun(uid); sepet = [{ uid, urun: u.ad, mik: 2, birim: 'adet', fiyat: 250, renkler: [{ ad: 'Siyah', mik: 2 }] }]; cizSepet(); kaydetSatis();
    if (durum === 'teslim') { const s = db.satislar[db.satislar.length - 1]; s.teslimDurum = 'teslim'; s.depo = null; save(); } }, [uid, durum]);
  await wait(200); return ev(() => db.satislar[db.satislar.length - 1].id); };
const sil = async () => { await ev(() => { $('kk-txt').value = 'SİL'; return kritikOnayla(); }); await wait(400); };
const pencere = () => ev(() => $('ov').classList.contains('show') && !!$('kk-txt'));
const kapat = () => ev(() => { closeM(); $('toast').textContent = ''; });
const durum = () => ev(() => ({ stok: urun(9521).renkler[0].stok, bak: cari(9501).bakiye, n: db.satislar.length }));
const rol = (r, pm = false) => ev(([r, pm]) => { db.rol = r; db.personelMod = pm; }, [r, pm]);

// ---- A yetki ----
await rol('patron'); const a = await sat();
for (const [r, pm] of [['ortak', false], ['magaza', true], ['depocu', true], ['patron', true]]) { await rol(r, pm); await kapat();
  const o = await ev(id => { satisTamSil(id); const x = $('ov').classList.contains('show'), t1 = $('toast').textContent; silUrun(9521); return { x: x || $('ov').classList.contains('show'), t1, t2: $('toast').textContent, s: !!db.satislar.find(s => s.id === id), u: !!urun(9521) }; }, a);
  T(`A1 ${r}${pm ? ' (personel kipi)' : ''} tamamen silemez, pencere açılmaz`, !o.x && /yalnız patron/.test(o.t1) && /yalnız patron/.test(o.t2) && o.s && o.u, o); }
const dugme = () => ev(id => { satisFis(id); const f = $('mB').innerHTML; closeM(); urunDetay(9521); const u = $('mB').innerHTML; closeM(); formUrun(9521); const d = $('mB').innerHTML; closeM(); return [f.includes('satisTamSil('), u.includes('silUrun('), d.includes('silUrun(')]; }, a);
await rol('ortak'); T('A2 ortakta silme düğmeleri görünmez', (await dugme()).every(x => !x), await dugme());
await rol('patron'); T('A3 patronda satış fişi, ürün kartı ve düzenlemede görünür', (await dugme()).every(Boolean), await dugme());
T('A4 bulutta ortak hesabı patron görünümüne geçse de silemez', await ev(() => { const e = bulutKul; bulutKul = { rol: 'ortak', onay: true }; const o = patronMu(); bulutKul = { rol: 'admin', onay: true }; const y = patronMu(); bulutKul = e; return !o && y; }));

// ---- B satış / iade ----
{ const d = await durum(); T('B0 satış: stok 8, borç 500', d.stok === 8 && d.bak === 500, d); }
await ev(id => satisTamSil(id), a); await wait(150);
T('B1 onay ister, onaylanmadan bir şey değişmez', await pencere() && (await durum()).stok === 8);
await sil();
{ const d = await durum(), o = await ev(id => { satisFilt = 'tum'; go('satis'); return { var: db.satislar.some(s => s.id === id), html: $('app').innerHTML.includes('satisFis(' + id + ')'), ls: JSON.parse(localStorage.getItem(KEY)).satislar.some(s => s.id === id) }; }, a);
  T('B2 aktif satış tek onayla silinir: stok ve borç geri döner, kayıt hiçbir yerde yok', d.stok === 10 && d.bak === 0 && !o.var && !o.html && !o.ls, { d, o }); }
const b = await sat(); await ev(id => silSatis(id), b); await wait(150); await page.fill('#mB [data-iptal-neden]', 'Test'); await sil();
await ev(id => satisTamSil(id), b); await wait(150); await sil();
{ const d = await durum(); T('B3 önceden iptal edilmiş satış silinince stok / borç İKİNCİ KEZ değişmez', d.stok === 10 && d.bak === 0 && !(await ev(id => db.satislar.some(s => s.id === id), b)), d); }
const c = await sat(); await ev(id => { iadeAl(id); }, c); await page.waitForSelector('#iade-list'); await page.click('#iade-list .pstep button:has-text("+")'); await page.click('#ov button:has-text("İadeyi Onayla")'); await wait(300);
const iade = await ev(id => (db.satislar.find(s => s.tip === 'iade' && s.kaynakId === id) || {}).id, c); await kapat();
{ const once = await durum(); await ev(id => satisTamSil(id), c); const t1 = await ev(() => $('toast').textContent); await ev(id => satisTamSil(id), iade); const t2 = await ev(() => $('toast').textContent);
  T('B4 iadesi duran satış ve geri alınmamış iade silinmez', iade != null && !(await pencere()) && /iade/.test(t1) && /Geri Al/.test(t2) && JSON.stringify(once) === JSON.stringify(await durum()), { iade, t1, t2 }); }
await ev(id => iadeSil(id), iade); await wait(150); await sil(); await ev(id => satisTamSil(id), c); await wait(150); await sil();
{ const d = await durum(); T('B5 iade geri alınınca satış silinir, geri alınmış iadesi de listeden çıkar', d.n === 0 && d.stok === 10 && d.bak === 0, d); }
{ const e = await sat(); const once = await durum();
  await ev(id => { satisTamSil(id); window._save = save; let n = 0; save = () => ++n === 2 ? false : _save(); }, e); await wait(150); await sil();
  const o = await ev(id => { save = _save; const s = db.satislar.find(x => x.id === id); return { iptal: !!(s && s.iptal), tomb: !!((db._tomb.satislar || {})[id]), t: $('toast').textContent }; }, e);
  T('B6 cihaza yazılamazsa kayıt kaybolmaz: iptal hâlinde kalır, söylenir', o.iptal && !o.tomb && /Silinemedi/.test(o.t), { o, once });
  await ev(id => satisTamSil(id), e); await wait(150); await sil(); T('B7 yeniden denenince silinir', (await durum()).n === 0); }

// ---- C ürün ----
await ev(() => { const L = aktifLok; [[9531, 'Kullanılmamış'], [9532, 'Satılmış'], [9533, 'Açık İşli']].forEach(([id, ad]) => db.urunler.push({ id, ad: 'Sentetik ' + ad, kod: 'K' + id, kat: 'Yalnız' + id, birim: 'adet', bedenler: [], seri: 1, pb: 'TL', alis: 100, satis: 250, kritik: 0, stok: 10, fotolar: ['x'], renkler: [{ ad: 'Siyah', barkod: 'B' + id, stok: 10, loklar: { [L]: 10 } }] })); save(); });
await ev(() => silUrun(9531)); await wait(150);
T('C1 stok varsa onayda yazar', /Stokta 10/.test(await page.textContent('#mB'))); await sil();
T('C2 geçmişi olmayan ürün listeden tamamen çıkar', await ev(() => !urun(9531)));
const s2 = await sat(9532); const kar = () => ev(() => { const s = db.satislar[0]; return urunAlisTL(urun(s.kalemler[0].uid)); }); const kar0 = await kar();
await ev(() => silUrun(9532)); await wait(150); await sil();
{ const o = await ev(() => { go('stok'); stokKat = 'Tümü'; rStok(); let st = $('app').innerHTML; stokPasif = true; rStok(); st += $('app').innerHTML; stokPasif = false; urunDetay(9532); const t = $('toast').textContent; formSatis(); $('s-urun-in').value = 'Sentetik Sat'; try { urunAra(); } catch (e) {} const sec = ($('s-urun-list') || {}).innerHTML || ''; closeM();
    const u = urun(9532); return { st: /Satılmış|Yalnız9532/.test(st), t, sec: /Satılmış/.test(sec), gizli: u && u.silindi, stok: u && stokTop(u), kod: u && u.kod, foto: u && u.fotolar, bk: u && u.renkler[0].barkod }; }).catch(e => ({ hata: e.message }));
  T('C3 satılmış ürün silinir: stok listesinde, kategorilerde ve satışta görünmez; kartı açılmaz; stoğu sıfır, kodu / barkodu boşa çıkar', o.gizli === true && !o.st && !o.sec && /silinmiş/.test(o.t) && o.stok === 0 && o.kod === '' && !o.foto && !o.bk, o); }
T('C4 eski satışın maliyeti (kâr hesabı) değişmez, fiş açılır', kar0 === 100 && await kar() === 100 && await ev(id => { satisFis(id); const x = /Sentetik Satılmış/.test($('mB').textContent); closeM(); return x; }, s2));
T('C5 silinen ürün "Pasif" düğmesiyle geri gelmez', await ev(() => { urunAktifToggle(9532); return urun(9532).pasif === true; }));
await ev(id => satisTamSil(id), s2); await wait(150); await sil();
T('C6 ürünü silinmiş satış da tamamen silinebilir', await ev(id => !db.satislar.some(s => s.id === id) && cari(9501).bakiye === 0, s2));
await sat(9533, 'ayrildi'); await kapat(); await ev(() => { const s = db.satislar[db.satislar.length - 1]; s.teslimDurum = 'ayrildi'; silUrun(9533); });
T('C7 teslim edilmemiş satışı olan ürün silinmez, sebebi söylenir', !(await pencere()) && await ev(() => /teslim edilmemiş satış/.test($('toast').textContent) && !urun(9533).silindi));
await ev(() => { for (const v of ['panel', 'stok', 'satis', 'rapor', 'uretim', 'portal']) go(v); }); await wait(200);

// ---- D malzeme siparişi ----
await ev(() => { db.malSiparis.push({ id: 9601, ad: 'Sentetik Kumaş', kat: 'Kumaş', birim: 'kg', miktar: 5, durum: 'bekliyor', silindi: true, tarih: Date.now() }, { id: 9602, ad: 'Sentetik Açık', kat: 'Kumaş', birim: 'kg', miktar: 5, durum: 'bekliyor', tarih: Date.now() }); save(); });
await ev(() => malSipTamSil(9602)); T('D1 açık malzeme siparişi doğrudan tamamen silinmez', !(await pencere()));
await rol('ortak'); T('D2 ortakta düğme yok', await ev(() => { malSipDetay(9601); const x = $('mB').innerHTML.includes('malSipTamSil('); closeM(); return !x; }));
await rol('patron'); await ev(() => malSipDetay(9601)); await page.click('#mB button:has-text("Tamamen Sil")'); await wait(150); await sil();
T('D3 iptal edilmiş malzeme siparişi patronda tamamen silinir', await ev(() => !db.malSiparis.some(s => s.id === 9601) && db.malSiparis.some(s => s.id === 9602)));
T('sayfa hatası yok', !errs.length, errs);
console.log(`${ok} PASS, ${fail} FAIL`);
await br.close(); srv.close(); process.exit(fail ? 1 : 0);
