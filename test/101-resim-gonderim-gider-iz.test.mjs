// v251 — A WhatsApp'a düz yazı gitmez: mesaj resim / PDF (telefonda dosya paylaşımı, bilgisayarda indirme + sohbet); PDF'te bağlantı dokunulur.
// B ödenen gider görünür: Kasa listesi, Cari → Gider satırı / kartı, rapor (işletme gideri). C her işlemde kim + hangi mağaza / depo.
// Gerçek index.html, yerel kip, dış ağ kapalı, sentetik veri.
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
let ok = 0, fail = 0; const errs = [];
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 600) : '')); } };
const ac = async (ua) => { const ctx = await br.newContext({ viewport: { width: 400, height: 850 }, serviceWorkers: 'block', ...(ua ? { userAgent: ua } : {}) }); const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message)); await p.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction(() => typeof db !== 'undefined' && window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam');
  await p.evaluate(() => { bosBaslat(); }); await p.waitForTimeout(150); await p.evaluate(() => $('cYes').click()); await p.waitForTimeout(250);
  await p.evaluate(() => { window.__pay = []; window.__ac = []; window.__inen = []; window.open = u => { __ac.push(u); return {}; }; waLink = (a, b) => { __ac.push([a, b]); }; dosyaIndir = f => __inen.push(f.name);
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true }); Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { if (window.__red) throw Object.assign(new Error('x'), { name: window.__red }); __pay.push(d); } });
    db.firma = 'Sentetik Tekstil'; db.lokasyonlar = [{ id: 'L-ana', ad: 'Merkez Mağaza', tip: 'magaza' }, { id: 'L-d', ad: 'Arka Depo', tip: 'depo' }]; aktifLok = 'L-ana';
    db.cariler.push({ id: 9001, tip: 'musteri', ad: 'Ayşe Butik', tel: '05321112233', bakiye: 1500, lokId: 'L-ana' }, { id: 9002, tip: 'gider', ad: 'Dükkân Kirası', gidKat: 'Kira', bakiye: 0 }, { id: 9003, tip: 'fason', ad: 'Dikimci', bakiye: 0 });
    db.hesaplar = [{ id: 9101, ad: 'Nakit', tur: 'nakit', lokId: 'L-ana', bakiye: 50000 }]; save(); });
  return p; };
const tel = await ac('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'), pc = await ac();

// ---- A) gönderim
await tel.evaluate(() => waHatirlat(9001));
let o = await tel.evaluate(() => ({ acik: $('sov').classList.contains('show'), kime: $('sB').textContent, img: $('wa-on').src.slice(0, 22), ac: __ac.length }));
T('A1 hatırlatma: gönderme penceresi açılır, kişi yazar, resim önizlenir, WhatsApp yazıyla açılmaz', o.acik && /Ayşe Butik/.test(o.kime) && o.img === 'data:image/jpeg;base64' && o.ac === 0, o);
await tel.evaluate(() => waGonder('jpg'));
o = await tel.evaluate(() => ({ n: __pay.length, tip: __pay[0].files[0].type, yazi: 'text' in __pay[0], acik: $('sov').classList.contains('show') }));
T('A2 telefonda yalnız resim paylaşılır (yazı yok), pencere kapanır', o.n === 1 && o.tip === 'image/jpeg' && !o.yazi && !o.acik, o);
o = await tel.evaluate(async () => { __pay = []; const u = 'https://ornek.test/#siparis?s=a(b)'; waAc('05321112233', 'Merhaba *Ayşe*\nKatalog: ' + u); const ilk = $('sB').querySelector('button').textContent; await waGonder('pdf');
  const f = __pay[0].files[0], b = new Uint8Array(await f.arrayBuffer()); let s = ''; b.forEach(x => s += String.fromCharCode(x)); const xr = +/startxref\n(\d+)/.exec(s)[1];
  return { ilk, tip: f.type, bas: s.slice(0, 5), uri: (s.match(/\/URI \([^)]*\)/g) || []), xref: s.slice(xr, xr + 4), text: __pay[0].text }; });
T('A3 bağlantılı mesajda PDF önde; PDF\'te dokunulur bağlantı, yazı olarak yalnız bağlantı', /PDF/.test(o.ilk) && o.tip === 'application/pdf' && o.bas === '%PDF-' && o.uri.length === 2 && o.uri[0].includes('ornek.test/#siparis?s=a%28b%29') && o.xref === 'xref' && /^https:/.test(o.text), o);
o = await tel.evaluate(async () => { const c = cari(9001); c.kullanici = 'ayse'; c.sifre = 'gizli123'; c.sifreH = 'x'; __red = 'AbortError'; cariKulPaylas(9001); await waGonder('jpg'); const vaz = c.sifre, acik = $('sov').classList.contains('show'); __red = ''; await waGonder('jpg'); return { vaz, acik, son: c.sifre, inen: __inen.length }; });
T('A4 şifre: vazgeçilirse durur ve pencere kalır; gönderilince silinir', o.vaz === 'gizli123' && o.acik && o.son === '' && o.inen === 0, o);
o = await pc.evaluate(async () => { waHatirlat(9001); await waGonder('pdf'); return { pay: __pay.length, inen: __inen, ac: __ac }; });
T('A5 bilgisayarda dosya iner, kişinin sohbeti mesaj yazısı olmadan açılır', o.pay === 0 && o.inen[0] === 'mesaj.pdf' && JSON.stringify(o.ac) === '[["905321112233",""]]', o);
o = await pc.evaluate(() => { db.stokBildirim = [{ uid: 1, mus: 'Gizli Müşteri', tel: '0500' }, { uid: 1, mus: 'İkinci', tel: '0501' }]; portalHaberVer(1); $('cYes').click(); const r = { txt: _waG.txt, not: $('sB').textContent }; $('sov').classList.remove('show'); return r; });
T('A6 "Haber Ver" belgesinde öteki müşterilerin adı / telefonu yazmaz, gönderene gösterilir', !/Gizli|0500/.test(o.txt) && /Gizli Müşteri/.test(o.not), o);
o = await pc.evaluate(() => { const g = mesajCiz('Uzun '.repeat(60) + '\n' + 'x'.repeat(300) + '\n━━━━\nson'), b = mesajCiz(('satır\n').repeat(900)); return { h: g.c.height, w: g.c.width, piksel: b.c.width * b.c.height, bh: b.c.height }; });
T('A7 uzun satır alta geçer; çok uzun liste cihaz sınırını aşmaz', o.w === 1440 && o.h > 800 && o.piksel <= 16.1e6 && o.bh <= 16001, o);

// ---- B) gider
o = await pc.evaluate(() => { db.rol = 'patron'; formKasaHareket(0, 'out'); const sec = $('kh-out').classList.contains('on') && !$('kh-in').classList.contains('on'); $('kh-t').value = '750'; $('kh-a').value = 'Elektrik'; kaydetKasaHareket();
  go('cari'); formOdeme(9002); $('o-t').value = '12000'; odemeGuncelle(); kaydetOdeme(9002); cariTab = 'gider'; rCari(); const liste = $('app').textContent; cariKart(9002); const kart = $('mB').textContent; closeM(); go('kasa'); const kasa = $('app').textContent;
  const R = rapCtx(), d = document.createElement('div'); d.innerHTML = rapGider(R); return { sec, liste, kart, kasa, ig: R.isletmeGider, rap: d.textContent, bak: db.hesaplar[0].bakiye }; });
T('B1 "Gider" düğmesi doğrudan gider seçili açılır; para kasadan düşer', o.sec && o.bak === 37250, o.bak);
T('B2 Kasa: ayın giderleri tek tek (tutar + kasa + yer)', /Bu Ayın Giderleri −₺12\.750/.test(o.kasa) && /Elektrik/.test(o.kasa) && /Dükkân Kirası/.test(o.kasa) && /Merkez Mağaza/.test(o.kasa), o.kasa.slice(0, 700));
T('B3 Cari → Gider: ödenen para satırda ve kartta', /₺12\.000bu ay ödenen/.test(o.liste) && /Ödediklerin \(1\).*₺12\.000/.test(o.kart), [o.liste, o.kart]);
T('B4 rapor: gider ödemesi kendi adıyla, işletme giderinde sayılır', o.ig === 12750 && /Dükkân Kirası/.test(o.rap) && !/Fason/.test(o.rap), [o.ig, o.rap]);
o = await pc.evaluate(() => { formOdeme(9003); $('o-t').value = '1000'; odemeGuncelle(); kaydetOdeme(9003); return rapCtx().isletmeGider; });
T('B5 fason ödemesi işletme giderine karışmaz', o === 12750, o);

// ---- C) kim / nerede
o = await pc.evaluate(() => { bulutKul = { uid: 'm', rol: 'admin', ad: 'Mehmet Usta' }; aktifLok = 'L-d'; kasaHareket(9101, 'out', 200, 'Gider', 'Çay'); save(); const h = db.hareketler[db.hareketler.length - 1], y = JSON.stringify(h.yapan), m = h._m; save();
  db.hareketler.push({ id: 5550001, tarih: Date.now() - 1000, hesapId: 9101, yon: 'out', tutar: 5, tur: 'Gider', aciklama: 'Buluttan', lokId: null, _m: 5 }); save(); const u = db.hareketler.find(x => x.id === 5550001);
  db.transferler = [{ id: 'T1', fromLok: 'L-d', toLok: 'L-ana', kalemler: [], tarih: Date.now(), durum: 'yolda' }]; save(); bulutKul.ad = 'Zeynep'; aktifLok = 'L-ana'; transferTeslim('T1'); const t = db.transferler[0];
  return { y, lokId: h.lokId, ayniM: m === h._m, uzak: u.yapan === undefined, g: t.yapan.ad + t.yapan.lok, a: t.teslimYapan.ad + t.teslimYapan.lok }; });
T('C1 yeni gidere kişi + depo yazılır; lokId (gün sonu) değişmez; yeniden kayıtta damga oynamaz', /Mehmet Usta/.test(o.y) && /L-d/.test(o.y) && o.lokId === null && o.ayniM, o);
T('C2 buluttan gelen kayda bu cihazın adı yazılmaz', o.uzak, o);
T('C3 transferde gönderen ve teslim alan ayrı', o.g === 'Mehmet UstaL-d' && o.a === 'ZeynepL-ana', o);
o = await pc.evaluate(() => { closeM(); $('cov').classList.remove('show'); islemGecmisi(); const hep = $('ig').textContent; _igF.kim = 'Mehmet Usta'; islemGecmisiCiz(); const m = $('ig').querySelectorAll('.exrow').length, mt = [...$('ig').querySelectorAll('.exrow')].map(x => x.textContent); _igF = { lok: 'L-d', kim: '', tur: 'Gider' }; islemGecmisiCiz(); const d = [...$('ig').querySelectorAll('.exrow')].map(x => x.textContent);
  closeM(); const kutu = r => { db.rol = r; return modulListe().some(x => x.act === 'islemGecmisi()'); }; bulutKul = null; const k = { p: kutu('patron'), m: kutu('magaza'), d: kutu('depocu') }; db.rol = 'magaza'; islemGecmisi(); const mag = $('ov').classList.contains('show'); db.rol = 'patron'; return { hep, m, mt, d, k, mag }; });
T('C4 "Kim Ne Yaptı": kişi, yer, tutar; kişiye ve yere göre süzülür', /Çay/.test(o.hep) && o.m > 0 && o.mt.every(x => /Mehmet Usta/.test(x)) && o.d.length === 1 && /Çay.*Arka Depo · 👤 Mehmet Usta.*₺200/.test(o.d[0]), [o.mt, o.d]);
T('C5 yalnız patron / ortak görür', o.k.p && !o.k.m && !o.k.d && !o.mag, o);
if (process.env.IQ_GORUNTU) { const g = process.env.IQ_GORUNTU; await tel.evaluate(() => waAc('05321112233', makbuzText(cari(9001), 500, 0, 'Nakit'))); await tel.screenshot({ path: g + '/a.png' }); await tel.evaluate(() => { $('sov').classList.remove('show'); waAc('05321112233', 'Merhaba *Ayşe* 👋\nKatalog:\nhttps://ornek.test/#siparis?s=abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz'); }); await tel.screenshot({ path: g + '/b.png' });
  await pc.evaluate(() => { $('cov').classList.remove('show'); closeM(); go('kasa'); }); await pc.screenshot({ path: g + '/c.png' }); await pc.evaluate(() => islemGecmisi()); await pc.waitForTimeout(400); await pc.screenshot({ path: g + '/d.png' }); }
T('Z sayfa hatası yok', errs.length === 0, errs);
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
