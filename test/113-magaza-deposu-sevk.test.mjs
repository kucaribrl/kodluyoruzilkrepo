// v267 — MAĞAZANIN DEPOSU + ÖBÜR DEPODAN İSTEME (gerçek index.html): bağlı mağazanın satışı kendi deposundan düşer, parası mağazada kalır;
// depoda olmayan mal öbür depodan istenir (yolla → yolda → geldi), her depocu yalnız kendi deposunun işini görür. v279: bağ yoksa da öbür depolar hesaba katılır (test 122).
// Son bölüm: aynı akış Bulut 2 açıkken; her işlem sunucu denetiminden (denetim.mjs) geçer. Dış ağ kapalı.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fileURLToPath } from 'url';
import { bellekSunucu } from '../js/bulut2/bellek-sunucu.mjs';
import { denetle } from '../js/bulut2/denetim.mjs';
import { dogrula } from '../js/bulut2/cekirdek.mjs';
import { rafBildirimi, depoBildirimi } from '../js/bulut2/portal.mjs';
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
const errs = []; page.on('pageerror', e => errs.push(e.message));
const sunucu = bellekSunucu(), ist = sunucu.istemci(), ops = [];
await page.exposeFunction('__b2Kopru', async (kom, arg) => {
  if (kom === 'uygula') { const op = JSON.parse(arg); ops.push(op); return ist.uygula(op); }
  if (kom === 'dinle') { let sira = Promise.resolve(); ist.dinle(JSON.parse(arg), p => { sira = sira.then(() => page.evaluate(p => window.__b2Gelen && window.__b2Gelen(p), p).catch(() => {})); }, () => {}, b => { page.evaluate(b => window.__b2Baglanti && window.__b2Baglanti(b), b).catch(() => {}); }); return null; }
  return ist[kom](arg); });
await page.addInitScript(() => { window.__b2TestKul = 'uid-A'; const k = window.__b2Kopru; const c = (...a) => (window.__b2Kopru || k)(...a);
  window.__b2TestAdaptor = () => ({ tur: 'kopru', uygula: op => c('uygula', JSON.stringify(op)), varMi: id => c('varMi', id), bosMu: () => c('bosMu'), yazimlariBekle: () => c('yazimlariBekle'), islemleriOku: () => c('islemleriOku'), ozetOku: () => c('ozetOku'),
    dinle(alanlar, cb, hataCb, bCb) { window.__b2Gelen = cb; window.__b2Baglanti = bCb; c('dinle', JSON.stringify(alanlar)); return () => { window.__b2Gelen = null; }; } }); });
await page.goto(`http://localhost:${srv.address().port}/`);
await page.waitForFunction(() => typeof db !== 'undefined' && document.getElementById('app') && window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof bulut2Baslat === 'function');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const ev = (fn, a) => page.evaluate(fn, a), wait = ms => page.waitForTimeout(ms);
const cov = () => ev(() => document.getElementById('cov').classList.contains('show') ? document.getElementById('cov').textContent : '');
const evet = async () => { await wait(150); await ev(() => document.getElementById('cYes').click()); await wait(300); };
await ev(() => bosBaslat()); await evet();
await ev(() => { window.__toast = []; const o = toast; window.toast = (m, ...a) => { __toast.push(String(m)); return o(m, ...a); }; waAc = () => {};
  window.__bil = []; _yeniIsBildir = (m, alt) => __bil.push([m, alt]); db.rol = 'patron';
  db.lokasyonlar = [{ id: 'L-ana', ad: 'Zeytinburnu', tip: 'magaza' }, { id: 'L-mer', ad: 'Merter', tip: 'magaza' }, { id: 'D-zey', ad: 'Zeytinburnu Depo', tip: 'depo' }, { id: 'D-mer', ad: 'Merter Depo', tip: 'depo' }];
  db.cariler.push({ id: 9501, ad: 'Sentetik Müşteri', tip: 'musteri', bakiye: 0 });
  db.hesaplar.splice(0, db.hesaplar.length, { id: 9511, ad: 'Zey Kasa', tur: 'nakit', bakiye: 0, lokId: 'L-ana' }, { id: 9512, ad: 'Mer Kasa', tur: 'nakit', bakiye: 0, lokId: 'L-mer' });
  db.urunler.push({ id: 9521, ad: 'Sentetik Polo', kod: 'SP1', kat: 'Tişört', birim: 'adet', bedenler: [], seri: 1, pb: 'TL', alis: 100, satis: 250, kritik: 0, stok: 0,
    renkler: [{ ad: 'Siyah', stok: 0, loklar: { 'L-mer': 1, 'D-zey': 10, 'D-mer': 3 } }, { ad: 'Beyaz', stok: 0, loklar: { 'D-zey': 4, 'D-mer': 5 } }] });
  aktifLokKur('L-ana'); stokProjYukle(); lokMig(db); save(); });
const stok = () => ev(() => { stokProjKaydet(); return urun(9521).renkler.map(r => ['L-ana', 'L-mer', 'D-zey', 'D-mer'].map(l => (r.loklar || {})[l] || 0).join('/')).join(' · '); });
const ac = async (kal, od) => { await ev(([kal, od]) => { formSatis(); sMusId = 9501; sepet = [{ uid: 9521, urun: 'Sentetik Polo', mik: kal.reduce((a, k) => a + k[1], 0), birim: 'adet', fiyat: 250, renkler: kal.map(([ad, mik]) => ({ ad, mik })) }];
  if (od) sOdemeler = [{ tur: 'Nakit', tutar: od, pb: 'TL' }]; cizSepet(); kaydetSatis(); }, [kal, od || 0]); await wait(250); };
const son = () => ev(() => JSON.parse(JSON.stringify(db.satislar[db.satislar.length - 1])));
const oku = id => ev(id => { const s = db.satislar.find(x => x.id === id); return { iptal: !!s.iptal, depo: s.depo, tes: s.teslimDurum, bak: cari(9501).bakiye, sevk: db.transferler.filter(t => t.satisId === id).map(t => ({ id: t.id, f: t.fromLok, t: t.toLok, d: t.sevk.d, dr: t.durum, n: t.kalemler.map(k => k.renk + k.adet).join() })) }; }, id);
const kritik = async () => { await wait(150); await ev(() => { $('kk-txt').value = 'SİL'; document.querySelectorAll('[data-iptal-neden]').forEach(n => { n.value = 'Test'; }); return kritikOnayla(); }); await wait(450); };
const git = lok => ev(lok => { setAktifLok(lok); }, lok);
const depocu = lok => ev(lok => { db.rol = 'depocu'; setAktifLok(lok); go('panel'); const g = []; const say = sevkIsleri().map(x => x.is); return { say, top: depoBekleyen().map(s => s.id), t: $('app').textContent }; }, lok);

// A0) v284 uygulama kapalıyken giden metin (functions depoBildir)
{ const z = Date.now(), LK = [{ id: 'D', ad: 'Zey Depo', tip: 'depo' }], r = { lok: 'D', uid: 1, urun: 'Polo', renk: 'Siyah', ist: 5, bul: 3, sil: 5, t: z }, s = { id: 7, rafYok: [r] }, a = rafBildirimi('satislar', s, LK, z), t = rafBildirimi('transferler', { id: 'T1', kalemler: [{}, { raf: r }] }, LK, z);
  T('A01 rafta eksik metni: ürün, depo, sistemdeki / bulunan / kayıp', a && a.baslik === '🚨 Polo Siyah · stokta var, rafta yok' && a.govde === 'Zey Depo · sistemde 10, rafta 3 · 7 kayıp' && a.etiket === 'raf-s7' && t.etiket === 'raf-tT1', { a, t });
  T('A02 incelenmiş, eski ve eksiksiz kayıt bildirilmez; yeni sayım yeni haberdir', [{ id: 7 }, { id: 7, rafYok: [{ ...r, ok: { t: z } }] }, { id: 7, rafYok: [{ ...r, t: z - 25 * 3600000 }] }].every(x => rafBildirimi('satislar', x, LK, z) === null) && rafBildirimi('satislar', { id: 7, rafYok: [{ ...r, t: z - 5 }] }, LK, z).anahtar !== a.anahtar);
  T('A03 yoldaki mal bildirimi yollanan gerçek adedi yazar', /Polo ×3$/.test(depoBildirimi('transferler', { id: 'T1', fromLok: 'D', toLok: 'D', sevk: { d: 'yolda', yoldaT: z }, kalemler: [{ urun: 'Polo', adet: 5, bul: 3 }] }, LK, z).govde)); }
// A) Bağ yokken eski davranış
await git('L-mer'); await ac([['Siyah', 2]]);
T('A1 v279: bağ yokken de öbür stok yerleri hesaba katılır, önce depolardan istenir', /Siyah: 1 ← Zeytinburnu Depo/.test(await cov()) && !/BEKLEYEN SİPARİŞE/.test(await cov()), await cov());
await ev(() => { closeConfirm ? closeConfirm() : 0; }).catch(() => ev(() => document.getElementById('cov').classList.remove('show'))); await ev(() => closeM());
// B) Ayar
await ev(() => { lokForm('L-mer'); $('lk-depo').value = 'D-mer'; lokKaydet('L-mer'); lokForm('L-ana'); $('lk-depo').value = 'D-zey'; lokKaydet('L-ana'); }); await wait(200);
T('B1 mağaza seçiliyken stok kendi deposundan okunur, seçili yer mağaza kalır', await ev(() => aktifLok === 'D-mer' && secL() === 'L-mer' && paraLok() === 'L-mer' && urun(9521).renkler[0].stok === 3), await stok());
await ev(() => lokYonet()); T('B2 mağazada kalan stok uyarısı çıkar', /hâlâ/.test(await ev(() => $('mB').textContent)));
await ev(() => lokStokAktar('L-mer')); await evet();
T('B3 kalan stok tek dokunuşla depoya geçer, toplam değişmez', await stok() === '0/0/10/4 · 0/0/4/5', await stok());
T('B4 bağlı depo pasife alınamaz', await ev(() => { lokPasifToggle('D-mer'); return !lok('D-mer').pasif; }));
// C) Yeterli stok: kendi deposu + mağazanın kasası
await ac([['Siyah', 1]], 250); const c = await son();
T('C1 satış Merter deposundan düşer, mağazası Merter, para Merter kasasına girer', c.lokId === 'D-mer' && c.magLok === 'L-mer' && await stok() === '0/0/10/3 · 0/0/4/5' && await ev(() => hesap(9512).bakiye === 250 && hesap(9511).bakiye === 0 && db.hareketler.slice(-1)[0].lokId === 'L-mer'), { c, st: await stok(), h: await ev(() => db.hesaplar.map(h => h.bakiye)) });
T('C2 ciro Merter mağazasına yazılır', await ev(() => bugunCiroLok('L-mer') === 250 && bugunCiroLok('D-mer') === 0 && bugunCiroLok('L-ana') === 0));
// D) Öbür depodan isteme
await ac([['Siyah', 5], ['Beyaz', 2]]); const cv = await cov();
T('D1 onayda yalnız eksik kısım öbür depodan istenir', /Siyah: 2 ← Zeytinburnu Depo/.test(cv) && !/Beyaz/.test(cv) && !/BEKLEYEN/.test(cv), cv);
await evet(); const d = await son(); let o = await oku(d.id);
T('D2 satış tam yazılır; hiçbir depo eksiye düşmez', d.kalemler[0].mik === 7 && await stok() === '0/0/8/0 · 0/0/4/3' && o.bak === 1750 && o.sevk.length === 1 && o.sevk[0].n === 'Siyah2' && o.sevk[0].d === 'istendi', { o, s: await stok() });
let z = await depocu('D-zey'), m = await depocu('D-mer');
T('D3 Zeytinburnu depocusu "yolla" işini görür, Merter\'in toplama emrini görmez', z.say.join() === 'yolla' && !z.top.length && /Merter Depo için mal yollanacak/.test(z.t), z);
T('D4 Merter depocusu toplama emrini görür (öbür depodan bekleniyor), "yolla" işini görmez', m.top.includes(d.id) && !m.say.length && /öbür depodan mal bekleniyor/.test(m.t), m);
const bil = await ev(() => { const g = lok => { setAktifLok(lok); _depoGorulen = new Set(); __bil = []; _depoEmirBildir(); return __bil.slice(); }; return { z: g('D-zey'), m: g('D-mer') }; });
T('D5 bildirim yalnız ilgili depocuya gider', bil.z.length === 1 && /^📤 Merter Depo için mal yollanacak/.test(bil.z[0][0]) && /Siyah ×2/.test(bil.z[0][1]) && !JSON.stringify(bil.z).includes('toplama emri') && /2 yeni depo işi/.test(JSON.stringify(bil.m)) /* C1 + D siparişi */ && !JSON.stringify(bil.m).includes('yollanacak'), bil);
await ev(id => { depoHazirla(id); }, d.id); await wait(150);
T('D6 mal gelmeden hazırlanamaz', /gelecek/.test(await cov()) && (await oku(d.id)).depo === 'bekliyor', await cov()); await evet();
await ev(id => { db.rol = 'patron'; satisDurum(id); }, d.id); await wait(200);
T('D7 mal gelmeden teslim edilemez', (await oku(d.id)).tes !== 'teslim' && /gelecek/.test(await cov()), await cov()); await evet();
await ev(id => { db.rol = 'depocu'; setAktifLok('D-zey'); sevkAc(id); }, o.sevk[0].id);
T('D8 yollama ekranı ürünü, rafı ve düğmeyi gösterir', await ev(() => /Sentetik Polo · Siyah/.test($('mB').textContent) && /RAF/.test($('mB').textContent) && /Yolladım/.test($('mB').textContent) && !/₺/.test($('mB').textContent)));
await ev(id => sevkDurum(id, 'yolda'), o.sevk[0].id); await wait(150); z = await depocu('D-zey'); m = await depocu('D-mer');
T('D9 yollayınca iş Zeytinburnu\'ndan düşer, Merter\'e "geliyor" olur; stok değişmez', !z.say.length && m.say.join() === 'gelecek' && await stok() === '0/0/8/0 · 0/0/4/3', { z: z.say, m: m.say, s: await stok() });
await ev(id => sevkDurum(id, 'geldi'), o.sevk[0].id); await wait(150);
await ev(id => { const s = db.satislar.find(x => x.id === id); depoLines(s).forEach(l => depoTik(id, l.key)); depoHazirla(id); }, d.id); await wait(200);
T('D10 mal gelince sipariş hazırlanır', (await oku(d.id)).depo === 'hazir', await cov());
// E) İki depoda da yetmeyen + iptal
await ev(() => { db.rol = 'patron'; }); await git('L-mer'); await ac([['Beyaz', 9]]); const ce = await cov();
T('E1 iki depoda da olmayan kısım bekleyen siparişe ayrılır, öbür depodaki istenir', /Beyaz: 4 ← Zeytinburnu Depo/.test(ce) && /BEKLEYEN SİPARİŞE[\s\S]*Beyaz: 2/.test(ce), ce);
await evet(); const e = await son(); o = await oku(e.id);
T('E2 satış 7, bekleyen 2; satış kimliği sevk kaydıyla aynı', e.kalemler[0].mik === 7 && o.sevk.length === 1 && o.sevk[0].n === 'Beyaz4' && await stok() === '0/0/8/0 · 0/0/0/0' && await ev(() => db.musSiparis.length === 1), { o, s: await stok(), k: e.kalemler });
const bak0 = o.bak; await ev(id => silSatis(id), e.id); await kritik(); o = await oku(e.id);
T('E3 iptalde yola çıkmamış mal öbür depoya geri yazılır, iş düşer', o.iptal && o.sevk[0].dr === 'iptal' && await stok() === '0/0/8/0 · 0/0/4/3' && o.bak === bak0 - 1750, { o, bak0, s: await stok() });
await ev(id => { __toast = []; satisGeriAl(id); }, e.id); await wait(200);
T('E4 mal geri yazıldıysa iptal geri alınamaz (stok eksiye düşmez)', (await oku(e.id)).iptal && await ev(() => __toast.some(t => /geri alınamaz/.test(t))) && await stok() === '0/0/8/0 · 0/0/4/3', await ev(() => __toast));
// F) Tersi + bulunamadı + nakit iade
await git('L-ana'); await ac([['Beyaz', 6]], 1500); T('F1 tersi: Zeytinburnu satışı Merter deposundan ister', /Beyaz: 2 ← Merter Depo/.test(await cov()), await cov()); await evet();
const f = await son(); o = await oku(f.id); T('F2 para Zeytinburnu kasasına girer', await ev(() => hesap(9511).bakiye) === 1500 && f.magLok === 'L-ana' && f.lokId === 'D-zey', f);
await ev(id => { db.rol = 'depocu'; setAktifLok('D-mer'); sevkAdetGir(id, 0); $('dpe-adet').value = 0; depoEksikKaydet(); sevkDurum(id, 'yolda'); }, o.sevk[0].id); await wait(150);
T('F3 rafta bulunamayan mal mağazaya / yöneticiye iş olur', await ev(() => { const a = sevkIsleri().length; db.rol = 'patron'; const x = sevkIsleri(); return a === 0 && x.length === 1 && x[0].is === 'yok' && x[0].t.sevk.d === 'yok'; }));
await git('L-mer'); await ev(id => { iadeAl(id); }, c.id); await wait(150);
await ev(() => { iadeAdet(0, 'Siyah', 1, 1); $('iade-nakit').checked = true; iadeCiz(); }); await wait(100);
await ev(() => { const h = $('iade-hs'); if (h) h.value = '9512'; iadeKaydet(); }); await wait(250);
T('F4 nakit iade Merter kasasından çıkar, hareket mağazaya yazılır, mal depoya döner', await ev(() => { const h = db.hareketler.slice(-1)[0]; return hesap(9512).bakiye === 0 && h.tur === 'İade' && h.lokId === 'L-mer'; }) && /^0\/0\/8\/1/.test(await stok()), { h: await ev(() => db.hareketler.slice(-1)[0]), s: await stok(), t: await ev(() => __toast.slice(-3)) });
// H) v282: iki depocu da eksik adet girer; yollanan iş kaybolmaz
await git('L-mer'); await ev(() => { stokProjKaydet(); const r = urun(9521).renkler[0]; r.loklar['D-zey'] = 8; r.loklar['D-mer'] = 1; stokProjYukle(); save(); }); await ac([['Siyah', 6]]); await evet();
const hs = await son(), hid = (await oku(hs.id)).sevk[0].id, hst = await stok(), gir = (n, i = 0) => ev(([id, i, n]) => { sevkAdetGir(id, i); const v = $('dpe-adet').value; $('dpe-adet').value = n; depoEksikKaydet(); return v; }, [hid, i, n]);
await depocu('D-zey'); await gir(4); await ev(id => sevkDurum(id, 'yolda'), hid); z = await depocu('D-zey');
T('H1 yollayan depocu eksik adet girer; "Yolladım" deyince iş ana ekranda "Yolladıklarım"da kalır', /Yolladıklarım/.test(z.t) && /Siyah ×4/.test(z.t) && !z.say.length && await stok() === '0/0/0/0' + hst.slice(7), z);
T('H1b rafta eksik: kalan stok 0 olur, patrona "stokta var, rafta yok" raporu düşer', await ev(() => { db.rol = 'patron'; go('panel'); const p = $('app').textContent, a = rafAcik(); rafRapor(); const m = $('mB').textContent; closeM(); return a.length === 2 /* F3 + bu */ && a[0].r.sil === 3 && /stokta var, rafta yok/.test(p) && /sistemde 8 adet görünüyordu, rafta 4 bulundu · 4 adet kayıp/.test(m) && /İnceledim/.test(m); }));
await depocu('D-zey');
T('H2 öbür depoya yollanan iş Satış ekranında da görünür, tutar yazmaz', await ev(() => { satisFilt = 'tum'; rSatis(); const t = $('app').textContent; return /Öbür depoya yollananlar/.test(t) && /Siyah ×4/.test(t) && !/₺/.test(t); }));
await depocu('D-mer'); const onceki = await gir(3); await ev(id => sevkDurum(id, 'geldi'), hid);
T('H3 alan depocu sayıp düzeltir; yoldaki eksik gönderen depoya geri yazılır', onceki === '4' && await ev(id => { const k = db.transferler.find(t => t.id === id).kalemler[0]; return k.adet === 5 && k.bul === 3; }, hid) && await stok() === '0/0/1/0' + hst.slice(7), { onceki });
T('H4 mal gelince yöneticiye "eksik çıktı" işi düşer', await ev(id => { db.rol = 'patron'; const x = sevkIsleri().find(x => x.t.id === id); return x && x.is === 'yok' && /eksik çıktı/.test(sevkBaslik(x)) && /2 eksik/.test(sevkEksikOzet(x.t)); }, hid));
await depocu('D-mer'); T('H5 toplama satırına dokununca bulunan adet hazır gelir', await ev(id => { depoTik(id, '0_0'); const v = $('dpe-adet').value; depoEksikKaydet(); return v; }, hs.id) === '4');
await gir(5); T('H6 yanlış sayım düzeltilince toplama işareti ve eksik kalkar', await ev(id => { const s = db.satislar.find(x => x.id === id); return !(s.depoCheck || {})['0_0'] && !satEksikList(s).length; }, hs.id));
await gir(0); T('H7 hepsi yanlış çıkarsa "bulunamadı" olur, geri düzeltilebilir', await ev(id => db.transferler.find(t => t.id === id).sevk.d, hid) === 'yok'); await gir(3);
T('H8 düzeltince yeniden "geldi" olur', await ev(id => db.transferler.find(t => t.id === id).sevk.d, hid) === 'geldi');
await ev(id => depoHazirla(id), hs.id); await evet();
T('H9 işaretlemeden kapatılsa da eksik mağazaya geçer; hazırlanınca sayım kilitlenir', await ev(([id, h]) => { const s = db.satislar.find(x => x.id === id); return s.depo === 'hazir' && satEksikList(s)[0]?.eksik === 2 && !sevkSayilir(db.transferler.find(t => t.id === h)); }, [hs.id, hid]) && await stok() === '0/0/1/0' + hst.slice(7), await stok());
T('H10 teslim edilen sipariş depocunun Satış ekranından kaybolmaz', await ev(id => { const s = db.satislar.find(x => x.id === id), d = s.teslimDurum; s.teslimDurum = 'teslim'; satisFilt = 'tum'; rSatis(); const t = $('app').textContent; s.teslimDurum = d; db.rol = 'patron'; return t.includes('#' + id) && /teslim edildi/.test(t) && !/₺/.test(t); }, hs.id));
await ev(id => { db.rol = 'patron'; _eksikCik(db.satislar.find(x => x.id === id), '0_0'); }, hs.id); await wait(100);
T('H11 eksik satıştan çıkarılınca olmayan mal stoğa geri dönmez', await stok() === '0/0/1/0' + hst.slice(7) && await ev(id => db.satislar.find(x => x.id === id).kalemler[0].mik, hs.id) === 4, await stok());
await ev(id => silSatis(id), hs.id); await kritik();
T('H12 satış iptalinde yalnız gerçekten olan mal stoğa döner', await stok() === '0/0/1/4' + hst.slice(7), await stok());
// tek depo: rafta eksik + düzeltme + iptal; istek yola çıkmadan iptal
const koy = (z, m) => ev(([z, m]) => { db.rol = 'patron'; stokProjKaydet(); const r = urun(9521).renkler[0]; r.loklar['D-zey'] = z; r.loklar['D-mer'] = m; stokProjYukle(); save(); }, [z, m]), eks = (id, n) => ev(([id, n]) => { depoEksikGir(id, '0_0', depoLines(db.satislar.find(s => s.id === id))[0].mik); $('dpe-adet').value = n; depoEksikKaydet(); }, [id, n]);
await koy(0, 10); await git('L-mer'); await ac([['Siyah', 5]]); const i1 = await son(); await depocu('D-mer'); await eks(i1.id, 3);
T('I1 toplama emrinde eksik: 10 görünen stokta 5 istenip 3 bulununca kalan 0 olur', (await stok()).startsWith('0/0/0/0'), await stok());
await eks(i1.id, 5); T('I2 yanlış girildiyse düzeltince stok geri gelir, rapor kalkar', (await stok()).startsWith('0/0/0/5') && await ev(id => !db.satislar.find(s => s.id === id).rafYok, i1.id), await stok());
await eks(i1.id, 3); await eks(i1.id, 2); T('I3 iki kez eksik girmek stoğu iki kez düşmez', await ev(id => { const s = db.satislar.find(s => s.id === id); return s.rafYok.length === 1 && s.rafYok[0].sil === 5 && s.rafYok[0].bul === 2; }, i1.id) && (await stok()).startsWith('0/0/0/0'));
await ev(id => { db.rol = 'patron'; silSatis(id); }, i1.id); await kritik(); T('I4 iptalde bulunan 2 adet döner; iptal geri alınamaz', (await stok()).startsWith('0/0/0/2') && await ev(id => { __toast = []; satisGeriAl(id); return db.satislar.find(s => s.id === id).iptal && __toast.some(t => /eksik çıkan mal/.test(t)); }, i1.id), await stok());
T('I5 "İnceledim" deyince rapor işi kalkar, geçmişte durur', await ev(() => { rafAcik().forEach(x => rafIncele(x.tur, String(x.id), x.i, x.r.t)); closeM(); return !rafAcik().length && rafKayitlari().length > 0; }));
await koy(8, 0); await ac([['Siyah', 5]]); await evet(); const i6 = await son(), i6h = (await oku(i6.id)).sevk[0].id; await depocu('D-zey'); await ev(id => { sevkAdetGir(id, 0); $('dpe-adet').value = 3; depoEksikKaydet(); db.rol = 'patron'; }, i6h);
await ev(id => silSatis(id), i6.id); await kritik(); T('I6 yola çıkmadan iptal: gönderen depoda yalnız bulunan 3 adet kalır', (await stok()).startsWith('0/0/3/0'), await stok());
await git('L-mer'); await ev(() => { stokProjKaydet(); const r = urun(9521).renkler; r[0].loklar['D-zey'] = 8; r[0].loklar['D-mer'] = 1; stokProjYukle(); save(); });
// G) Bulut 2
const g0 = await ev(async () => { bulutKul = { rol: 'admin' }; localStorage.setItem('iq_bulutMimari', '2'); const ok = await bulut2Baslat(); return { ok, mod: _b2 && _b2.mod }; });
const bos = async () => { for (let i = 0; i < 80; i++) { await wait(80); if (!(await ev(() => _b2.m.durum().bekleyen))) break; } await wait(200); }; await bos();
const n0 = ops.length; await git('L-mer'); await ac([['Siyah', 4]]); await evet(); await bos(); const g = await son(); o = await oku(g.id);
await ev(id => sevkDurum(id, 'yolda'), o.sevk[0].id); await bos(); await ev(id => sevkDurum(id, 'geldi'), o.sevk[0].id); await bos();
await ac([['Siyah', 3]]); if (await cov()) await evet(); await bos(); const g3 = await son(); await ev(id => { db.rol = 'depocu'; depoEksikGir(id, '0_0', 3); $('dpe-adet').value = 1; depoEksikKaydet(); db.rol = 'patron'; }, g3.id); await bos(); await ev(id => _eksikCik(db.satislar.find(s => s.id === id), '0_0'), g3.id); await bos();
await ac([['Beyaz', 5]]); const gi = await cov(); if (gi) { await evet(); } await bos(); const g2 = await son(); await ev(id => silSatis(id), g2.id); await kritik(); await bos();
const kay = (L, id) => { const x = sunucu.kayit.get(L + '\u0000' + String(id)); return x && x.j ? JSON.parse(x.j) : null; };
const yeni = ops.slice(n0), den = yeni.map(op => ({ tur: op.tur, r: denetle(op, op.kayitlar, { urun: id => kay('urunler', id), cari: id => kay('cariler', id) }) })), dg = dogrula([...sunucu.islemler.values()], sunucu.ozetNesne());
const du = await ev(() => { const d = _b2.m.durum(); return { b: d.bekleyen, r: d.reddedilen, h: d.hatali }; });
T('G1 Bulut 2: istek, satış, yola çıkış, geliş ve iptal ayrı işlemler; hepsi sunucuya gider', g0.ok && yeni.length >= 6 && yeni.filter(x => x.tur === 'transfer').length >= 2 && !du.b && !du.r && !du.h, { g0, t: yeni.map(x => x.tur), du });
T('G2 sunucu denetimi uyuşmazlık bulmaz; hareketlerden hesaplanan stok / bakiye bulutla aynı', !den.some(x => x.r.sonuc === 'uyusmaz') && den.filter(x => x.r.sonuc === 'tamam').length >= 4 && dg.tamam, { den: den.map(x => [x.tur, x.r.sonuc, x.r.bulgu]), dg });
T('G3 buluttaki sevk kaydı "geldi"', (kay('transferler', o.sevk[0].id) || {}).sevk?.d === 'geldi', kay('transferler', o.sevk[0].id));
T('Z sayfa hatası yok', errs.length === 0, errs);
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
