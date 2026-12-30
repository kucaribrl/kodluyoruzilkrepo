// v285 — Mal bütün depolarda toplam yetmiyorsa daha sepete eklerken uyarı penceresi çıkar; stok eksiye düşmez.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 900) : '')); } };
const srv = http.createServer((req, res) => { const y = req.url.split('?')[0], p = path.join(ROOT, y === '/' ? 'index.html' : y);
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch(), errs = [], c = await br.newContext({ serviceWorkers: 'block' }); await c.route(/^https?:\/\/(?!localhost)/, r => r.abort());
const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(`http://localhost:${srv.address().port}/`);
await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof _sepStokUyari === 'function');
const ev = (f, a) => p.evaluate(f, a), bekle = ms => p.waitForTimeout(ms);
await ev(() => { waAc = () => {}; db.rol = 'patron'; db.satislar = []; db.transferler = []; db.musSiparis = []; db.satisTaslak = null; db.cariler = [{ id: 9501, ad: 'M', tip: 'musteri', bakiye: 0 }];
  db.lokasyonlar = [{ id: 'L-mer', ad: 'Merter', tip: 'magaza', depoId: 'D-mer' }, { id: 'D-mer', ad: 'Merter Depo', tip: 'depo' }, { id: 'D-zey', ad: 'ZB Depo', tip: 'depo' }];
  db.urunler = [{ id: 1, ad: 'Polo', kod: 'P', birim: 'adet', seri: 1, bedenler: [], pb: 'TL', alis: 50, satis: 100, stok: 0, renkler: [{ ad: 'Siyah', stok: 0, loklar: { 'D-mer': 1, 'D-zey': 2 } }, { ad: 'Beyaz', stok: 0, loklar: { 'D-mer': 9 } }] }, { id: 2, ad: 'Kemer', kod: 'K', birim: 'adet', seri: 1, bedenler: [], pb: 'TL', alis: 5, satis: 10, stok: 0, renkler: [], loklar: { 'D-mer': 2, 'D-zey': 1 } }];
  aktifLokKur('L-mer'); stokProjYukle(); save(); formSatis(); sMusId = 9501;
  window.__cov = () => document.getElementById('cov').classList.contains('show') ? document.getElementById('cMsg').textContent : '';
  window.__sep = () => sepet.map(k => k.urun + k.mik + (k.renkler ? '(' + k.renkler.map(r => r.ad + r.mik) + ')' : '')).join(); });
const ekle = async (uid, a, fiyat) => { await ev(([uid, a, fiyat]) => { if (sDuzenleIdx == null) urunSec(uid); if (fiyat) { $('s-fiyat').value = fiyat; sFiyatYaz($('s-fiyat')); } if (Array.isArray(a)) a.forEach((v, i) => { $('rq-' + i).value = v; }); else $('s-mik').value = a; sepEkle(); }, [uid, a, fiyat]); await bekle(60); return ev(() => ({ m: __cov(), s: __sep() })); };
const bas = async (id) => { await ev(id => document.getElementById(id).click(), id); await bekle(60); return ev(() => ({ m: __cov(), s: __sep() })); };

const a1 = await ekle(1, [3, 1]); T('A1 iki depoda toplam yetiyorsa sorulmaz', !a1.m && a1.s === 'Polo4(Siyah3,Beyaz1)', a1);
/* sepetteki ürünü yeniden seçmek satırı düzenlemeye açar (adet toplanmaz) */
const a2 = await ekle(1, [4, 3]); T('A2 yetmiyorsa sorulur: istenen, depo depo eldeki, eksik; yeten renk yazmaz; sepet değişmez', /Siyah: 4 istendi, 3 var \(Merter Depo 1 · ZB Depo 2\) → 1 eksik/.test(a2.m) && !/Beyaz/.test(a2.m) && /eksiye düşmez/.test(a2.m) && a2.s === a1.s, a2);
const a3 = await bas('cNo'); T('A3 vazgeçince sepet aynı kalır', !a3.m && a3.s === a1.s, a3);
await ekle(1, [4, 3]); const a4 = await bas('cYes'); T('A4 "Yine de Ekle" bir kez ekler', !a4.m && a4.s === 'Polo7(Siyah4,Beyaz3)', a4);
await ev(() => sepDuzenle(0)); await bekle(250); const a5 = await ekle(1, [3, 3]); T('A5 satır düzenlenirken kendi eski adedi iki kez sayılmaz', !a5.m && a5.s === 'Polo6(Siyah3,Beyaz3)', a5);
const b1 = await ekle(2, 3), b2 = await ekle(2, 5); T('B1 renksiz üründe de çalışır', !b1.m && /Kemer: mal hiçbir depoda yetmiyor/.test(b2.m) && /5 istendi, 3 var/.test(b2.m) && b2.s === b1.s, { b1, b2 }); await bas('cNo');
const b3 = await ev(() => { let n = 0; const r = _sepStokUyari(urun(2), [{ mik: 1 }], null, () => n++); return { r, m: __cov() }; }); T('B3 sepette ayrı satırda duran aynı ürün de sayılır', b3.r && /4 istendi, 3 var/.test(b3.m), b3); await bas('cNo');
await ev(() => { sepet.splice(0); sDuzenleIdx = null; satisReset(); cizSepet(); }); const c1 = await ekle(2, 4, '3'), c2 = await bas('cYes'), c3 = await bas('cYes'); T('B2 maliyetin altındaysa önce o, sonra stok sorulur; ikisi de onaylanınca eklenir', /MALİYETİN ALTINDA/.test(c1.m) && /4 istendi/.test(c2.m) && c2.s === '' && !c3.m && c3.s === 'Kemer4', { c1, c2, c3 });
await ev(() => { sepet.splice(0); sDuzenleIdx = null; satisReset(); cizSepet(); }); await ekle(1, [5, 0]); await bas('cYes'); await ev(() => kaydetSatis()); await bekle(200); const k = await ev(() => __cov()); await bas('cYes'); await bekle(300);
const d = await ev(() => { stokProjKaydet(); return { sat: db.satislar[0] && db.satislar[0].kalemler[0].mik, bek: db.musSiparis[0] && db.musSiparis[0].satirlar[0].istenen, l: db.urunler[0].renkler[0].loklar }; });
T('C1 eklenip kaydedilince olan satılır, olmayan bekleyen siparişe geçer; hiçbir depo eksiye düşmez', /BEKLEYEN SİPARİŞE/.test(k) && d.sat === 3 && d.bek === 2 && Object.values(d.l).every(v => v >= 0), { k, d });
await ev(() => { closeM(); formSatis(0, db.satislar[0].id); }); const ed = await ev(() => ({ e: sEdit, id: db.satislar[0].id })); if (ed.e !== ed.id) await ev(() => formSatis(db.satislar[0].id)); await bekle(150);
await ev(() => sepDuzenle(0)); await bekle(250); const e1 = await ekle(1, [3, 0]); await ev(() => sepDuzenle(0)); await bekle(250); const e2 = await ekle(1, [4, 0]);
T('D1 satış düzeltilirken eski adet elde sayılır; fazlasında "kaydedilmez" diye uyarır', await ev(() => !!sEdit) && !e1.m && /4 istendi, 3 var/.test(e2.m) && /kaydedilmez/.test(e2.m), { ed, e1, e2 });
console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close(); console.log(`${ok} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
