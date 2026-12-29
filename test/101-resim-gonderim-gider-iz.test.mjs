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
T('A5 bilgisayarda dosya iner, kişinin sohbeti mesaj yazısı olmadan açılır', o.pay === 0 && o.inen[0] === 'hesap-bilgisi.pdf' && JSON.stringify(o.ac) === '[["905321112233",""]]', o);
o = await pc.evaluate(() => { db.stokBildirim = [{ uid: 1, mus: 'Gizli Müşteri', tel: '0500' }, { uid: 1, mus: 'İkinci', tel: '0501' }]; portalHaberVer(1); $('cYes').click(); const r = { txt: _waG.ic, not: $('sB').textContent }; $('sov').classList.remove('show'); return r; });
T('A6 "Haber Ver" belgesinde öteki müşterilerin adı / telefonu yazmaz, gönderene gösterilir', !/Gizli|0500/.test(o.txt) && /Gizli Müşteri/.test(o.not), o);
o = await pc.evaluate(() => { const g = mesajCiz('Uzun '.repeat(60) + '\n' + 'x'.repeat(300) + '\n━━━━\nson'), b = mesajCiz(('satır\n').repeat(900)); return { h: g.c.height, w: g.c.width, piksel: b.c.width * b.c.height, bh: b.c.height }; });
T('A7 uzun satır alta geçer; çok uzun liste cihaz sınırını aşmaz', o.w === 1440 && o.h > 800 && o.piksel <= 16.1e6 && o.bh <= 16001, o);

// A8+ (v254) satış fişi = termal yazıcıdan çıkan fiş: yazıcıya giden baytların yazısı, resme çizilen satırlarla aynı
o = await pc.evaluate(() => { const s = { id: 1284, tarih: Date.now(), mid: 9001, mus: 'Ayşe Butik', pb: 'USD', satisKur: 40, araToplam: 12000, iskonto: 10, tutar: 270, odenen: 100, kesik: 0, kalemler: [{ uid: 1, urun: 'Oversize Tişört', mik: 3, birim: 'seri', fiyat: 4000, renkler: [{ ad: 'Siyah', mik: 2 }, { ad: 'Beyaz', mik: 1 }] }] };
  const kayit = [], duz = atob(fisEscPosText(s)); fisEscPosText(s, kayit); const satir = kayit.filter(x => x.t).map(x => x.t), eksik = satir.filter(x => /^[\x20-\x7e]+$/.test(x) && !duz.includes(x));
  const b = fisBelge(s), m = makbuzBelge({ ad: 'A', bakiye: 1500, bakiyeUSD: 50 }, 20, 0, 'Nakit', 'USD', 'USD'); waAc('', b); const url = _waUrl(), once = $('wa-on').src; const y = $('wa-txt'); y.value = 'Cuma kargoda'; y.oninput(); const notlu = $('wa-on').src !== once, saf = !JSON.stringify(b).includes('Cuma'); $('sov').classList.remove('show');
  const c = mesajCiz(b), uzunS = { ...s, kalemler: Array.from({ length: 300 }, () => s.kalemler[0]) }, u = mesajCiz(fisBelge(uzunS)), kSon = fisResimCiz({ ...s, kalemler: Array.from({ length: 150 }, () => s.kalemler[0]) }), alt = [...kSon.c.getContext('2d').getImageData(0, kSon.c.height - 330, kSon.c.width, 200).data].some((v, i) => i % 4 === 0 && v < 90);
  const gy = db.yaziciMetin; db.yaziciMetin = false; const r = mesajCiz(b); db.yaziciMetin = gy;
  return { satir, eksik, mak: m.govde[0].toplam, url, notlu, saf, w: c.c.width, bag: c.baglar.length, uzun: [u.c.width * u.c.height, u.c.height], alt, resim: [r.c.width, r.baglar.length] }; });
T('A8 fiş satırları yazıcıya giden satırlarla aynı; tutar, kalan, bakiye var', o.eksik.length === 0 && o.satir.length > 25 && ['Siyah', 'Toplam Adet:  3', '270,00$', '170,00$', 'Son Bakiye'].every(x => o.satir.some(z => z.includes(x))), o);
T('A9 dövizli tahsilat makbuzu ₺ yazmaz', /\$/.test(o.mak[1][1]) && /\$50/.test(o.mak[2][1]) && !/₺/.test(JSON.stringify(o.mak)), o.mak);
T('A10 fişe not eklenir, kayıt değişmez; karekod PDF\'te dokunulur; resim baskısı seçiliyse o fiş gider', o.notlu && o.saf && o.bag === 1 && !!o.url && o.resim[0] === 1152 && o.resim[1] === 1, o);
T('A11 çok kalemli fiş kesilmez, tuval sınırı aşılmaz', o.uzun[0] <= 16.1e6 && o.uzun[1] <= 16001 && o.alt, [o.uzun, o.alt]);

// A12+ (v268) müşteriye / ekrana / kâğıda giden fiş TEK: satıştan sonraki mesaj, "Fişi Gör" ekranı ve tarayıcıdan yazdırma termal fişin resmi
o = await pc.evaluate(async () => { const gr = db.rol; db.rol = 'patron'; const s = { id: 98121, tip: 'satis', tarih: Date.now(), mid: 9001, mus: 'Ayşe Butik', pb: 'TL', araToplam: 500, tutar: 500, odenen: 0, kesik: 0, sipDurum: 'onaylandi', teslimDurum: 'ayrildi', kalemler: [{ uid: 1, urun: 'Tişört', mik: 2, birim: 'adet', fiyat: 250 }] }; db.satislar.push(s);
  const w = [], ea = waAc, ep = window.print; waAc = (t, m) => w.push(m); sipBildir(98121, true, 'onaylandi'); sipBildir(98121, true, 'kargoda'); waAc = ea;
  const png = fisTermalCiz(s).c.toDataURL('image/png'); fisTermalOnizle(98121); const ekran = $('mB').querySelector('img.fisdoc').src === png; let kagit = false, gen = 0; window.print = () => { const i = $('printarea').querySelector('img'); kagit = i.src === png; gen = i.naturalWidth; };
  fisTermal(98121); await new Promise(r => setTimeout(r, 700)); window.print = ep; fisPrintTemizle(); closeM(); db.satislar = db.satislar.filter(x => x.id !== 98121); db.rol = gr; return { ilk: w[0].fis && w[0].fis.id, ayni: mesajCiz(w[0]).c.toDataURL('image/png') === png, kargo: !w[1].fis && /kargoya verildi/.test(JSON.stringify(w[1])), ekran, kagit, gen }; });
T('A12 satıştan sonra müşteriye termal fişin aynısı gider; kargo haberi ayrı mesaj kalır', o.ilk === 98121 && o.ayni && o.kargo, o);
T('A13 "Fişi Gör" ekranı ve tarayıcı baskısı aynı fiş', o.ekran && o.kagit && o.gen > 1000, o);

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
o = await pc.evaluate(() => { closeM(); $('cov').classList.remove('show'); const det = () => { const x = $('sB').textContent; $('sov').classList.remove('show'); return x; };
  hesapDetay(9101); const satir = [...$('mB').querySelectorAll('.exrow')].find(x => /Çay/.test(x.textContent)), liste = satir.textContent; satir.click(); const cay = det(); hareketDetay(5550001); const eski = det();
  cariKart(9002); [...$('mB').querySelectorAll('.exrow')].pop().click(); const gid = det(); ekstreGoster(9003); [...$('mB').querySelectorAll('.exrow')].pop().click(); const eks = det();
  transferDetay('T1'); const tr = $('mB').textContent; closeM(); return { liste, cay, eski, gid, eks, tr, kutu: modulListe().some(x => /Kim Ne/.test(x.ad)), kasa: (go('kasa'), /Kim Ne Yaptı/.test($('app').textContent)) }; });
T('C4 işleme dokununca kişi + yer yazar (kasa, gider, cari ekstre, transfer); satırda yazmaz', !/Mehmet/.test(o.liste) && /₺200.*Arka Depo · 👤 Mehmet Usta/.test(o.cay) && /₺12\.000/.test(o.gid) && /Kaydeden/.test(o.eks) && /Kaydeden.*Mehmet Usta.*Teslim alan.*Zeynep/.test(o.tr), o);
T('C5 kişisi bilinmeyen kayıtta ad uydurulmaz; "Kim Ne Yaptı" listesi ve düğmesi yok', /kayıtlı değil/.test(o.eski) && !o.kutu && !o.kasa, o);
o = await pc.evaluate(() => { closeM(); bulutKul = { uid: 'z', rol: 'admin', ad: 'Zeynep' }; aktifLok = 'L-d';
  db.urunler = [{ id: 7001, ad: 'Sayım Gömlek', kod: 'SG', birim: 'seri', bedenler: [{ beden: 'S', adet: 1 }], renkler: [{ ad: 'Siyah', hex: '#111111', stok: 10, rezerve: { 'L-d': 2 } }, { ad: 'Beyaz', hex: '#ffffff', stok: 5 }], stok: 15 }, { id: 7002, ad: 'Eski Sayılan', kod: 'ES', birim: 'adet', renkler: [{ ad: 'Siyah', hex: '#111111', stok: 1 }], stok: 1, sonSayim: Date.now() - 86400000 }];
  db.hammadde = [{ id: 7101, ad: 'Düğme', birim: 'adet', stok: 100 }]; stokProjKaydet(); save();
  formSayim(7001); $('sy-0').value = '9'; sayKirikSet(0, 'S', 3); kaydetSayim(7001); formHamSayim(7101); $('hsy-0').value = '100.5'; kaydetHamSayim(7101); const u = urun(7001), ilk = u.sayimlar.length;
  const st = [u.renkler[0].stok, u.renkler[1].stok, u.stok, db.hammadde[0].stok], kart = (f, x) => { f(x); const y = $('mB').textContent; closeM(); return y; }, g = kart(urunDetay, 7001), d = kart(formHammadde, 7101), e = kart(urunDetay, 7002);
  for (let i = 0; i < 35; i++) { formSayim(7001); kaydetSayim(7001); } return { g, d, e, st, ilk, son: u.sayimlar.length }; });
T('C6 ürün kartında sayım: kişi, depo, raftaki (ayrılmış dahil) → sayılan, kırık ve fark; stok sonucu aynı', /Sistemde 17, sayılan 14 · kırık 0 → 3.*Arka Depo · 👤 Zeynep.*fark −3 seri/.test(o.g) && JSON.stringify(o.st) === '[7,5,12,100.5]', o);
T('C7 malzeme kartında sayım; eski sayımda kişi uydurulmaz; kayıt başına son 30 sayım', /sayılan 100,5.*Zeynep.*fark \+0,5 adet/.test(o.d) && /Son Sayımlar.*kayıtlı değil/.test(o.e) && o.ilk === 1 && o.son === 30, o);
if (process.env.IQ_GORUNTU) { const g = process.env.IQ_GORUNTU; await tel.evaluate(() => waAc('05321112233', makbuzBelge(cari(9001), 500, 0, 'Nakit'))); await tel.screenshot({ path: g + '/a.png' }); await tel.evaluate(() => { $('sov').classList.remove('show'); waAc('05321112233', 'Merhaba *Ayşe* 👋\nKatalog:\nhttps://ornek.test/#siparis?s=abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz'); }); await tel.screenshot({ path: g + '/b.png' });
  await pc.evaluate(() => { $('cov').classList.remove('show'); closeM(); go('kasa'); }); await pc.screenshot({ path: g + '/c.png' }); await pc.evaluate(() => { hesapDetay(9101); hareketDetay(db.hareketler.find(x => x.aciklama === 'Çay').id); }); await pc.waitForTimeout(400); await pc.screenshot({ path: g + '/d.png' }); await pc.evaluate(() => { $('sov').classList.remove('show'); formHammadde(7101); $('mB').scrollTop = 9999; $('mB').parentNode.scrollTop = 9999; }); await pc.waitForTimeout(3500); await pc.screenshot({ path: g + '/e.png' }); }
T('Z sayfa hatası yok', errs.length === 0, errs);
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
