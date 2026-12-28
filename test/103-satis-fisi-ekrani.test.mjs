// v256 — SATIŞ FİŞİ EKRANI: sık kullanılan düğmeler + sıradaki iş dışarıda, öbürleri "Diğer işlemler"de; işlev kaybı yok. Gerçek index.html, yerel kip, dış ağ kapalı.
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
await ev(() => bosBaslat()); await page.waitForTimeout(150); await ev(() => $('cYes').click()); await page.waitForTimeout(300);
await ev(() => {
  db.cariler.push({ id: 9501, ad: 'Sentetik Müşteri', tel: '05320000000', tip: 'musteri', bakiye: 500, lokId: aktifLok });
  db.urunler.push({ id: 9521, ad: 'Sentetik Polo', birim: 'adet', bedenler: [], seri: 1, pb: 'TL', alis: 100, satis: 250, stok: 20, renkler: [{ ad: 'Siyah', stok: 20, loklar: { [aktifLok]: 20 } }] });
  const k = { tip: 'satis', lokId: aktifLok, mid: 9501, mus: 'Sentetik Müşteri', pb: 'TL', satisKur: 1, tarih: Date.now(), kalemler: [{ uid: 9521, urun: 'Sentetik Polo', mik: 2, birim: 'adet', fiyat: 250, renkler: [{ ad: 'Siyah', mik: 2 }] }], araToplam: 500, tutar: 500, odemeler: [], depoIs: 'yolla' };
  db.satislar.push({ ...k, id: 1, odenen: 500, teslimDurum: 'teslim', sipDurum: 'teslim', depo: 'hazir' }, { ...k, id: 2, odenen: 0, teslimDurum: 'ayrildi', sipDurum: 'onaylandi', depo: 'bekliyor' },
    { ...k, id: 3, odenen: 0, teslimDurum: 'ayrildi', iptal: true, iptalTarih: Date.now(), depo: 'hazir' }, { ...k, id: 4, odenen: 0, teslimDurum: 'ayrildi', depo: 'hazir', depoIs: 'ayir' });
});
/* fişteki düğmeler: ana = doğrudan görünen, diger = "Diğer işlemler" içi */
const fis = (id, bulut) => ev(([id, bulut]) => { bulutVar = bulutGirisli = () => bulut; satisFis(id); const d = $('sf-diger'), t = b => b.textContent.trim();
  return { ana: [...document.querySelectorAll('#mB button')].filter(b => !d.contains(b)).map(t).join('|'), diger: [...d.querySelectorAll('button')].map(t).join('|'), kapali: !d.open, takip: /Sipariş Takibi/.test($('mB').textContent) }; }, [id, bulut]);
const var_ = (s, ...a) => a.every(x => s.includes(x)), yok = (s, ...a) => a.every(x => !s.includes(x));

const a = await fis(1, true);
T('A1 biten satışta yalnız 4 ana düğme', a.ana === '🖨️ Yazdır|📱 WhatsApp|✏️ Düzenle|↩️ İade Al' && a.kapali, a);
T('A2 öbür işlevlerin hepsi "Diğer işlemler"de', var_(a.diger, 'Fişi Gör / PDF', 'A4 Fatura', 'İrsaliye', 'Durumu Bildir', 'Toplama Emri', 'Teslimi Geri Al', 'Satışı İptal Et'), a.diger);
T('A3 borcu kalmayan satışta "Ödeme Planı" yok; bitmiş aşama çizgisi yok', yok(a.ana + a.diger, 'Ödeme Planı') && !a.takip, a);
const y = await fis(1, false);
T('A4 buluta giriş yoksa ana düğme fişi açar, ikinci kez listelenmez', var_(y.ana, 'Fişi Yazdır') && yok(y.diger, 'Fişi Gör'), y);
const b = await fis(2, true);
T('B1 bekleyen işler dışarıda: toplama emri, teslim, sıradaki aşama', var_(b.ana, 'Toplama Emri', 'Teslim Et', 'Hazırlandı ›', 'Durumu Bildir') && b.takip, b);
T('B2 borçlu satışta "Ödeme Planı" var; "Teslimi Geri Al" yok', var_(b.diger, 'Ödeme Planı', 'Satışı İptal Et') && yok(b.diger, 'Teslimi Geri Al', 'Durumu Bildir'), b);
const c = await fis(3, true);
T('C1 iptal satışta düzenle / iade / teslim / iptal yok; geri al + yerine koy var', var_(c.ana, 'İptali Geri Al', 'Yerine Konacak') && yok(c.ana + c.diger, 'Düzenle', 'İade Al', 'Teslim', 'Satışı İptal Et', 'Ödeme Planı') && var_(c.diger, 'A4 Fatura', 'İrsaliye'), c);
const d = await fis(4, true);
T('D1 ayrılan satışta "Satışı Yolla" dışarıda; takip başlatılabilir', var_(d.ana, 'Satışı Yolla', 'Takibini Başlat', 'Teslim Et'), d);
const e = await ev(() => { const es = _b2YoneticiIsi; _b2YoneticiIsi = () => true; satisFis(1); [...document.querySelectorAll('#mB button')].find(b => /İade Al/.test(b.textContent)).click(); _b2YoneticiIsi = es; return { acik: $('ov').classList.contains('show'), bas: $('mT').textContent }; });
T('E1 iade yetkisi olmayanda "İade Al" fişi kapatmaz', e.acik && e.bas === 'Satış Fişi', e);
await ev(() => { satisFis(1); $('sf-diger').open = true; [...document.querySelectorAll('#sf-diger button')].find(b => /Teslimi Geri Al/.test(b.textContent)).click(); });
T('E2 "Teslimi Geri Al" satışı ayrıldıya döndürür; tutar / ödenen değişmez', await ev(() => { const s = db.satislar.find(x => x.id === 1); return s.teslimDurum === 'ayrildi' && s.sipDurum === 'kargoda' && s.tutar === 500 && s.odenen === 500; }));
T('Z sayfa hatası yok', errs.length === 0, errs);
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
