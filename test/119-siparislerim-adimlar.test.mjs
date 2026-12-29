// v275 — Müşterinin "Siparişlerim" kartında siparişin adımları ve eksik çıkan ürün görünür; iptal edilende adım kalkar. Yönetici / ortak cihazı adımı siparişin kendi belgesine yazar.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const srv = http.createServer((req, res) => { const y = req.url.split('?')[0], p = path.join(ROOT, y === '/' ? 'index.html' : y);
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch(), errs = [], c = await br.newContext({ serviceWorkers: 'block' }); await c.route(/^https?:\/\/(?!localhost)/, r => r.abort());
const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(`http://localhost:${srv.address().port}/`);
await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof portalSipTakip === 'function');

const A = await p.evaluate(async () => { const yaz = [], t = Date.now(), r = {}; let hata = false;
  _fb = { collection: ad => ({ doc: id => ({ update: async b => { if (hata) throw { code: 'unavailable' }; yaz.push({ ad, id, b: JSON.parse(JSON.stringify(b)) }); } }) }) };
  canliRol = () => 'ortak'; portalSunucuAcik = () => false; musVeriGuncelle = async () => 'yazildi'; localStorage.removeItem('iq_sipYansi');
  const s = { id: 8001, tip: 'satis', mid: 9001, mus: 'M', tarih: t, tutar: 500, pb: 'TL', kaynak: 'portal', bulutId: 'sip-1', depo: 'bekliyor', teslimDurum: 'ayrildi', sipDurum: 'onaylandi', sipGecmis: [{ k: 'onaylandi', t }],
    kalemler: [{ uid: 1, urun: 'Polo', mik: 2, birim: 'seri', fiyat: 250, renkler: [{ ad: 'Beyaz', mik: 2 }] }] };
  db.satislar = [s, { ...s, id: 8002, kaynak: undefined, bulutId: null }];
  await _sipYansitCalis(); await _sipYansitCalis(); r.ilk = yaz.splice(0);
  Object.assign(s, { depo: 'hazir', sipDurum: 'hazirlaniyor', depoEksik: { '0_0': 1 }, depoHazir: { t } }); s.sipGecmis.push({ k: 'hazirlaniyor', t });
  hata = true; await _sipYansitCalis(); hata = false; _syHata = {}; await _sipYansitCalis(); r.eksik = yaz.splice(0);
  s.iptal = true; s.iptalTarih = t; await _sipYansitCalis(); r.iptal = yaz.splice(0); s.iptal = false; await _sipYansitCalis(); r.geri = yaz.splice(0); return r; });
T('A1 aşama siparişin kendi belgesine bir kez yazılır; elle girilen satış için yazılmaz', A.ilk.length === 1 && A.ilk[0].ad === 'siparisler' && A.ilk[0].id === 'sip-1' && A.ilk[0].b.takip.satis === 8001 && A.ilk[0].b.takip.asama === 'onaylandi', A.ilk);
T('A2 depocu eksik hazırlayınca adım + eksik yazılır; yazılamayan yeniden denenir; fiyat gitmez', A.eksik.length === 1 && A.eksik[0].b.takip.asama === 'hazirlaniyor' && A.eksik[0].b.takip.eksik[0].eksik === 1 && !/fiyat|tutar/.test(JSON.stringify(A.eksik)), A.eksik);
T('A3 iptal edilen satışın adımı yazılmaz; iptal geri alınınca yeniden yazılır', A.iptal.length === 0 && A.geri.length === 1 && A.geri[0].b.takip.asama === 'hazirlaniyor', A);

const B = await p.evaluate((A) => { bulutMusteriMod = true; bulutKul = { uid: 'm1', rol: 'musteri', onay: true, ad: 'M', mail: '' }; portalView = 'hesap'; const pov = document.getElementById('pov'); pov.style.display = 'block';
  const o = (durum, takip) => ({ bid: 'sip-1', durum, olusturma: Date.now(), tutar: 500, kalemler: [{ urun: 'Polo', mik: 2 }], ...(takip ? { takip } : {}) });
  const ciz = (L, v) => { bulutSiparislerim = L; bulutMusVeri = v || null; portalCiz(); return pov.innerText.toLocaleLowerCase('tr-TR'); }, tk = A.eksik[0].b.takip, r = {};
  r.bekler = ciz([o('yeni')]); r.eski = ciz([o('onaylandi')]); r.eksik = ciz([o('onaylandi', tk)]);
  portalBulutSipAc(0); r.detay = document.getElementById('ov').innerText.toLocaleLowerCase('tr-TR'); closeM();
  const g = { id: 8001, tarih: Date.now(), tutar: 500, kalemler: [{ urun: 'Polo', mik: 2 }], takip: { asama: 'kargoda', zaman: Date.now(), eksik: [] } };
  r.belge = ciz([o('onaylandi', tk)], { bakiye: 0, gecmis: [g, { ...g, id: 8002 }] }); r.adet = pov.innerHTML.split('>Kargoda<').length - 1;
  r.canli = ciz([o('onaylandi', tk)], { bakiye: 0, gecmis: [], canliTakip: { 8001: { asama: 'teslim', zaman: Date.now(), eksik: [] } } });
  r.iptal = ciz([{ ...o('iptal', tk), redNedeni: 'Stokta yok' }]); return r; }, A);
T('B1 onay bekleyen ve takipsiz eski sipariş eskisi gibi görünür', /onay bekliyor/.test(B.bekler) && !/kargoda/.test(B.bekler) && /onaylandı/.test(B.eski) && !/kargoda/.test(B.eski), B.eski);
T('B2 "Siparişlerim" kartında dört adım ve eksik çıkan ürün görünür; ayrıntıda da', ['onaylandı', 'hazırlandı', 'kargoda', 'teslim', 'eksik çıkan', 'polo · beyaz — 1 seri'].every(x => B.eksik.includes(x) && B.detay.includes(x)), B.eksik);
T('B3 aynı sipariş "Sipariş Takibim"de ikinci kez çıkmaz; elle girilen satış orada kalır', B.adet === 2 && /sipariş takibim/.test(B.belge) && !/eksik çıkan/.test(B.belge), B);
T('B4 sunucunun yazdığı en güncel aşama önceliklidir (teslim)', /🎉 teslim/.test(B.canli) && !/eksik çıkan/.test(B.canli), B.canli);
T('B5 iptal edilen siparişte "İptal edildi" + sebep yazar, adım görünmez', /iptal edildi/.test(B.iptal) && /stokta yok/.test(B.iptal) && !/kargoda/.test(B.iptal), B.iptal);
console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close(); console.log(`${ok} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
