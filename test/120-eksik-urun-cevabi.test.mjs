// v276 — Müşteri eksik ürüne cevap verir ("Mevcudu gönderin" / "Beni arayın"); tutar, stok ve bakiye YALNIZ yönetici onaylayınca değişir. Sahte Firestore.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 900) : '')); } };
const srv = http.createServer((req, res) => { const y = req.url.split('?')[0], p = path.join(ROOT, y === '/' ? 'index.html' : y);
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch(), errs = [], c = await br.newContext({ serviceWorkers: 'block' }); await c.route(/^https?:\/\/(?!localhost)/, r => r.abort());
const ac = async () => { const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(`http://localhost:${srv.address().port}/`);
  await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof eksikCevapla === 'function'); return p; };

// ---- A müşteri telefonu ----
const m = await ac();
const A = await m.evaluate(async () => { const r = {}, yaz = []; bulutBaslat = () => true;
  _fb = { collection: ad => ({ add: async b => { yaz.push({ ad, b: JSON.parse(JSON.stringify(b)) }); } }) };
  bulutMusteriMod = true; bulutKul = { uid: 'm1', rol: 'musteri', onay: true, ad: 'M', tel: '05551112233', mail: '' }; portalView = 'hesap'; const pov = document.getElementById('pov'); pov.style.display = 'block';
  const E = (n) => [{ urun: 'Kemer', renk: '', birim: 'adet', istenen: 4, eksik: 4 }, { urun: 'Polo', renk: 'Beyaz', birim: 'seri', istenen: 2, eksik: n }], tk = n => ({ satis: 8001, asama: 'hazirlaniyor', zaman: Date.now(), eksik: E(n) });
  const ciz = (docs) => { _musSipAl(docs.map((x, i) => ({ id: x.bid || 'd' + i, data: () => x }))); portalCiz(); return pov.innerText; };
  const sip = n => ({ bid: 'sip-1', durum: 'onaylandi', olusturma: 1, tutar: 640, kalemler: [{ urun: 'Polo', mik: 5 }], takip: tk(n) });
  r.ilk = ciz([sip(1)]); [...pov.querySelectorAll('button')].find(b => /Mevcudu gönderin/.test(b.innerText)).click(); r.sorar = document.getElementById('cov').classList.contains('show'); r.once = yaz.length; document.getElementById('cYes').click();
  await new Promise(z => setTimeout(z, 100)); r.yaz = yaz.slice(); r.sonra = pov.innerText;
  r.belge = ciz([sip(1), yaz[0].b]); r.kart = bulutSiparislerim.length; r.degisti = ciz([sip(2), yaz[0].b]); return r; });
T('A1 eksik çıkan siparişte iki cevap düğmesi görünür', /Nasıl ilerleyelim/.test(A.ilk) && /Mevcudu gönderin/.test(A.ilk) && /Beni arayın/.test(A.ilk), A.ilk);
const RK = ['tip', 'mus', 'tel', 'kalemler', 'tutar', 'not', 'uid', 'magaza', 'durum', 'olusturma', 'istekUid', 'istekUrun'];
T('A2 cevap onay sorulduktan sonra bir kez, yayındaki kuralın izin verdiği biçimde yazılır', A.sorar && A.once === 0 && A.yaz.length === 1 && A.yaz[0].ad === 'siparisler' && Object.keys(A.yaz[0].b).every(k => RK.includes(k)) && A.yaz[0].b.uid === 'm1' && /^EKSIKCEVAP\|kabul\|8001\|\d+\|sip-1$/.test(A.yaz[0].b.not), A.yaz);
T('A3 cevaptan sonra "iletildi" yazar, düğmeler kalkar; cevap ayrı sipariş gibi listelenmez', [A.sonra, A.belge].every(x => /Cevabınız iletildi/.test(x) && !/Beni arayın/.test(x)) && A.kart === 1, A.belge);
T('A4 eksik listesi değişirse yeniden sorulur', /Beni arayın/.test(A.degisti) && !/iletildi/.test(A.degisti), A.degisti);

// ---- B yönetici cihazı ----
const y = await ac();
const B = await y.evaluate(async (not0) => { const r = {}, durum = [], bil = [], kul = {}; bulutBaslat = () => true; bulutGirisli = () => true; portalSunucuAcik = () => false; sipMusteriYansit = () => {}; musVeriGuncelle = async () => {}; musBildirimAcik = () => false;
  _yeniIsBildir = (a, b, e) => bil.push([a, b, e]); let dinle; const q = { where: () => q, onSnapshot: f => { dinle = f; return () => {}; }, get: async () => ({ forEach() {} }), doc: id => ({ update: async b => { durum.push([id, b.durum]); }, get: async () => ({ exists: !!kul[id], data: () => kul[id] }), delete: async () => {}, set: async () => {} }) }; _fb = { collection: () => q };
  db.rol = 'patron'; bulutKul = { uid: 'y1', rol: 'admin', onay: true, ad: 'Y' }; _sipUnsub = null;
  const L = aktifLok; db.urunler = [{ id: 1, ad: 'Polo', birim: 'seri', satis: 100, alis: 50, renkler: [{ ad: 'Beyaz', stok: 10, loklar: { [L]: 10 } }, { ad: 'Siyah', stok: 10, loklar: { [L]: 10 } }] }, { id: 2, ad: 'Kemer', birim: 'adet', satis: 10, alis: 5, stok: 20, loklar: { [L]: 20 }, renkler: [] }];
  db.cariler = [{ id: 9001, tip: 'musteri', ad: 'M', tel: '0555', bakiye: 0 }]; db.satislar = []; db.stokBildirim = []; db.bekleyenPortal = []; db.islenenSiparis = [];
  const s = { id: 8001, tip: 'satis', lokId: L, mid: 9001, mus: 'M', tarih: Date.now(), pb: 'TL', satisKur: 1, araToplam: 540, iskonto: 0, tutar: 540, odenen: 0, kesik: 0, durum: 'tamam', teslimDurum: 'ayrildi', odemeler: [], ekstralar: [], kaynak: 'portal', bulutId: 'sip-1', sipDurum: 'hazirlaniyor', sipGecmis: [{ k: 'hazirlaniyor', t: Date.now() }],
    kalemler: [{ uid: 2, urun: 'Kemer', mik: 4, birim: 'adet', fiyat: 10 }, { uid: 1, urun: 'Polo', mik: 5, birim: 'seri', fiyat: 100, renkler: [{ ad: 'Siyah', mik: 3 }, { ad: 'Beyaz', mik: 2 }] }] };
  db.satislar.push(s); applySatis(s); Object.assign(s, { depo: 'hazir', depoHazir: { t: Date.now() }, depoEksik: { '0_x': 0, '1_1': 1 } }); stokProjKaydet();
  const st = () => { stokProjYukle(); const g = db.satislar[0]; return { tutar: g.tutar, bak: db.cariler[0].bakiye, beyaz: db.urunler[0].renkler[0].loklar[L], siyah: db.urunler[0].renkler[1].loklar[L], kemer: db.urunler[1].loklar[L] }; }, bek = () => new Promise(z => setTimeout(z, 60));
  const gel = async (L0) => { dinle({ forEach: f => L0.forEach(f) }); await bek(); }, belge = (id, uid, not, t) => ({ id, data: () => ({ tip: 'istek', uid, mus: 'M', not, olusturma: t || Date.now(), durum: 'yeni', istekUid: 8001, istekUrun: 'x' }) });
  const not = not0.replace(/\|\d+\|sip-1$/, '|' + _eksikImza(satisTakip(s).eksik) + '|sip-1'); r.imza = not === not0; siparisDinle(); r.bas = st();
  kul.kotu = { rol: 'musteri', onay: true, cariId: 7 }; await gel([belge('e0', 'kotu', not.replace('sip-1', 'uydurma'))]); r.kotu = !!s.eksikCevap;
  await gel([belge('e1', 'm1', not.replace('kabul', 'ara'), 1000)]); r.ara = eksikCevabi(s); await gel([belge('e2', 'm1', not, 2000)]); r.kabul = eksikCevabi(s); r.degismedi = st(); r.durum = durum; r.bil = bil; r.stokIstek = db.stokBildirim.length; await gel([belge('e2', 'm1', not, 2000)]); r.tek = bil.length;
  eksikCozPanel(8001); r.panel = document.getElementById('ov').innerText; closeM(); go('panel'); r.ana = document.getElementById('app').innerText;
  bildirimAc('portal:e2'); await bek(); r.sayfa = document.getElementById('ov').innerText; closeM();
  bulutKul.rol = 'magaza'; eksikCevapOnayla(8001); r.magaza = document.getElementById('cov').classList.contains('show'); bulutKul.rol = 'admin';
  const kopya = JSON.stringify(db); eksikCevapOnayla(8001); r.soru = document.getElementById('cMsg').textContent; document.getElementById('cYes').click(); r.son = st(); r.kal = s.kalemler.map(k => k.urun + k.mik); r.temiz = !satEksikList(s).length && !s.eksikCevap; r.gecmis = s.eksikCozum.length;
  db = JSON.parse(kopya); const g = db.satislar[0]; _eksikCik(g, '0_x'); r.kayma = satEksikList(g).map(e => e.urun + e.renk + e.eksik); r.eskiCevap = eksikCevabi(g); return r; }, A.yaz[0].b.not);
T('B0 müşteri ve yönetici aynı eksik listesinden aynı izi üretir', B.imza, B);
T('B1 başka müşterinin uydurduğu cevap kabul edilmez', B.kotu === false, B.kotu);
T('B2 cevap satışa yazılır, son cevap geçerlidir, belge "islendi" olur; stok isteği sanılmaz', B.ara && B.ara.c === 'ara' && B.kabul.c === 'kabul' && B.durum.filter(d => d[1] === 'islendi').length >= 2 && B.stokIstek === 0, B);
T('B3 cevap gelince tutar / stok / bakiye DEĞİŞMEZ', JSON.stringify(B.bas) === JSON.stringify(B.degismedi) && B.bas.tutar === 540 && B.bas.bak === 540, [B.bas, B.degismedi]);
T('B4 yöneticiye bir kez bildirilir; ana ekranda ve eksik ekranında görünür; bildirim o ekranı açar', B.bil.length === 2 && B.tek === 2 && /Mevcudu gönderin/.test(B.bil[1][0]) && B.bil[1][2].tag === 'yeni-siparis-e2' && /Onayla/.test(B.panel) && /Mevcudu gönderin/.test(B.ana) && /Mevcudu gönderin/.test(B.sayfa), B);
T('B5 mağaza elemanı onaylayamaz; yöneticiye ne düşeceği sorulur', !B.magaza && /Kemer −4/.test(B.soru) && /Polo · Beyaz −1/.test(B.soru), B.soru);
T('B6 onayda bütün eksikler birlikte düşer: tutar ve bakiye doğru, olmayan mal stoğa dönmez (v283)', B.son.tutar === 400 && B.son.bak === 400 && B.son.kemer === 16 && B.son.beyaz === 8 && B.son.siyah === 7 && B.kal.join() === 'Polo4' && B.temiz && B.gecmis === 1, B.son);
T('B7 eksiklerden biri elle çıkarılınca öbürü kaybolmaz; eski cevap geçerliliğini yitirir', JSON.stringify(B.kayma) === '["PoloBeyaz1"]' && !B.eskiCevap, B.kayma);
console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close(); console.log(`${ok} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
