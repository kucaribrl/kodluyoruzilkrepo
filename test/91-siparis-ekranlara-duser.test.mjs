// v230 — Müşteri siparişi ilgili ekranlara düşer: yönetici + ortak cihazı siparişi alır (aynı sipariş tek kayıt — türetilmiş kimlik), mağaza elemanı ve
// fason takipçi yeni siparişi GÖRÜR (fiyatsız), onaylanan sipariş depoya toplama emri olur ve depocuya bildirim gelir; depocu satışı okur / günceller (kurallar).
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
const RULES = fs.readFileSync(path.join(ROOT, 'firestore.v2.rules'), 'utf8');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

// Sahte Firestore: siparisler sorgusu, dinleyici geri çağrısı dışarıdan tetiklenir
await page.evaluate(() => {
  window.__dinle = null; window.__toast = []; const o = window.toast; window.toast = (m, ...a) => { window.__toast.push(String(m)); return o(m, ...a); };
  const sorgu = { where: () => sorgu, onSnapshot: (f) => { window.__dinle = f; return () => { window.__dinle = null; }; }, get: () => Promise.resolve({ forEach: () => {} }) };
  _fb = { collection: () => ({ where: () => sorgu, doc: () => ({ update: () => Promise.resolve(), set: () => Promise.resolve() }) }) };
  bulutBaslat = () => true; bulutGirisli = () => true; portalSunucuAcik = () => false;
  window.__snap = (L) => ({ forEach: (f) => L.forEach(([id, d]) => f({ id, data: () => d })) });
});
const SIP = (mus, tutar, ek) => ({ magaza: 'iqbasics', durum: 'yeni', tip: 'siparis', uid: 'm-' + mus, mus, tutar, tarih: Date.now(), olusturma: Date.now(),
  kalemler: [{ uid: 1, urun: 'Gömlek', mik: 3, birim: 'seri', fiyat: tutar / 3, renkler: [{ ad: 'Siyah', mik: 2 }, { ad: 'Beyaz', mik: 1 }] }], ...(ek || {}) });

// S1 türetilmiş kimlik
const s1 = await page.evaluate(() => ({ a: _bpId('abcDEF123'), b: _bpId('abcDEF123'), c: _bpId('abcDEF124') }));
T('S1 buluttaki siparişten türetilen kimlik sabit, farklı siparişte farklı, güvenli tamsayı', s1.a === s1.b && s1.a !== s1.c && Number.isSafeInteger(s1.a) && s1.a > 0, s1);

// S2 yönetici / ortak cihazı siparişi alır — iki cihaz aynı siparişi aynı kimlikle yazar (tek kayıt)
const s2 = await page.evaluate(([a, b]) => { db.bekleyenPortal = []; db.stokBildirim = []; siparisDinlemeDur(); siparisDinle();
  window.__dinle(__snap([['sipA', a], ['istB', b]])); const bp = db.bekleyenPortal.find(x => x.bulutId === 'sipA'); const ist = db.stokBildirim.find(x => x.bulutId === 'istB');
  const ilk = bp && bp.id; db.bekleyenPortal = []; db.stokBildirim = []; window.__dinle(__snap([['sipA', a], ['istB', b]]));   /* ikinci cihaz */
  const r = { ilk, ikinci: (db.bekleyenPortal[0] || {}).id, bek: _bpId('sipA'), istId: ist && ist.id, istBek: _bpId('istB') }; siparisDinlemeDur(); return r; },
  [SIP('Ali', 300), { ...SIP('Veli', 0), tip: 'istek', istekUid: 1, kalemler: [] }]);
T('S2 iki yönetici cihazı (yönetici + ortak) aynı siparişi AYNI kimlikle alır → bulutta tek kayıt', s2.ilk === s2.bek && s2.ikinci === s2.bek, s2);
T('S3 ürün isteği de kimlikle kaydedilir (eskiden kimliksizdi, öteki cihazlara gitmiyordu)', s2.istId === s2.istBek, s2);
T('S4 Bulut 2 açılışında siparişi yönetici + ortak alır, mağaza + fason takipçi yalnız görür',
  /\['admin','ortak'\]\.includes\(rol\)\)\{try\{siparisDinle\(\)/.test(HTML) && /\['magaza','fasontakip'\]\.includes\(rol\)\)\{try\{siparisGorDinle\(\)/.test(HTML));

// S5–S9 mağaza / fason takipçi: yeni sipariş panele düşer, fiyatsız, yeni gelince bildirim
const s5 = await page.evaluate(([a, b]) => { const yedek = { rol: db.rol, pm: db.personelMod, ra: db.rolAyar };
  siparisDinlemeDur(); siparisGorDinle(); window.__toast = []; window.__dinle(__snap([['sipA', a]])); const ilkToast = window.__toast.slice();
  window.__dinle(__snap([['sipA', a], ['sipC', b]])); const ikinciToast = window.__toast.slice();
  const ciz = (rol, ayar) => { db.rol = rol; db.personelMod = true; db.rolAyar = ayar || {}; window._bek = []; rPanel(); return (window._bek || []).filter(x => /yeni müşteri siparişi/.test(x.t)).map(x => x.t + ' | ' + x.s); };
  const r = { ilkToast, ikinciToast, liste: _sipGorList.map(x => x.bid), magaza: ciz('magaza'), magazaPara: ciz('magaza', { magaza: { para: true } }), fasontakip: ciz('fasontakip'), depocu: ciz('depocu'), patron: ciz('patron') };
  db.rol = yedek.rol; db.personelMod = yedek.pm; db.rolAyar = yedek.ra; return r; }, [SIP('Ali', 300), SIP('Cem', 600)]);
T('S5 açılışta bekleyen sipariş listelenir ama bildirim yağmuru olmaz; SONRA gelen siparişte bildirim çıkar', s5.ilkToast.length === 0 && s5.ikinciToast.some(t => /Cem · yeni müşteri siparişi geldi/.test(t)), s5);
T('S6 mağaza elemanının panelinde yeni müşteri siparişleri (onay bekliyor) — fiyat YOK', s5.magaza.length === 2 && s5.magaza.every(x => /onay bekliyor/.test(x) && !/₺/.test(x)), s5.magaza);
T('S7 para izni verilmiş mağaza elemanı tutarı görür', s5.magazaPara.length === 2 && s5.magazaPara.some(x => /₺/.test(x)), s5.magazaPara);
T('S8 fason takipçi de görür; depocu onaydan ÖNCE görmez; yönetici kendi onay listesini görür (bu satır değil)', s5.fasontakip.length === 2 && s5.depocu.length === 0 && s5.patron.length === 0, s5);
const s9 = await page.evaluate(() => { db.rolAyar = {}; const r0 = db.rol; db.rol = 'magaza'; sipGorAc('sipC'); const t = document.getElementById('ov').innerText; closeM(); db.rol = r0;
  siparisDinlemeDur(); return { t, bos: _sipGorList.length }; });
T('S9 sipariş ayrıntısı: müşteri, ürün, renk adetleri, onay bekliyor bilgisi; fiyat yok', /Cem/.test(s9.t) && /Gömlek/.test(s9.t) && /Siyah 2/.test(s9.t) && /Onay bekliyor/i.test(s9.t) && !/₺/.test(s9.t), s9.t.slice(0, 300));
T('S10 çıkışta (dinleme durunca) liste temizlenir', s9.bos === 0, s9);

// S11–S13 onay → depoya toplama emri; depocuya bildirim
const s11 = await page.evaluate(() => { const u = db.urunler.find(x => !x.pasif); const id = 77001;
  db.bekleyenPortal = [{ id, bulutId: null, mus: 'Toplama Müşteri', mid: 0, uid: '', tarih: Date.now(), kalemler: [{ uid: u.id, urun: u.ad, mik: 1, birim: 'adet', fiyat: 100 }], tutar: 100 }];
  portalOnay(id, 100, true); const s = db.satislar.find(x => x.portalId === id); return { depo: s && s.depo, bek: depoBekleyen().some(x => x === s), t: window.__toast.slice(-1)[0] }; });
T('S11 onaylanan müşteri siparişi depoya TOPLAMA EMRİ olarak düşer', s11.depo === 'bekliyor' && s11.bek && /toplama emri/.test(s11.t || ''), s11);
const s12 = await page.evaluate(() => { const r0 = db.rol; window.__toast = []; db.rol = 'depocu'; _depoGorulen = null; _depoEmirBildir(); const ilk = window.__toast.length;
  db.satislar.push({ id: 77002, tip: 'satis', mus: 'Yeni Depo Müşteri', pb: 'TL', tutar: 0, kalemler: [], odemeler: [], tarih: Date.now(), depo: 'bekliyor' }); _depoEmirBildir();
  const ikinci = window.__toast.slice(); window.__toast = []; _depoEmirBildir(); const ucuncu = window.__toast.length;
  db.rol = 'magaza'; db.satislar.push({ id: 77003, tip: 'satis', mus: 'Mağaza Kendi', pb: 'TL', tutar: 0, kalemler: [], odemeler: [], tarih: Date.now(), depo: 'bekliyor' }); _depoEmirBildir();
  const mag = window.__toast.length; db.rol = r0; return { ilk, ikinci, ucuncu, mag }; });
T('S12 depocu cihazına buluttan yeni toplama emri gelince bildirim (açılışta yağmur yok, aynısı iki kez yok)', s12.ilk === 0 && s12.ikinci.some(t => /Yeni Depo Müşteri · yeni toplama emri geldi/.test(t)) && s12.ucuncu === 0, s12);
T('S13 bildirim yalnız depocuda (mağaza kendi açtığı emir için uyarılmaz)', s12.mag === 0, s12);

// S14–S16 eşitleme tabloları + sunucu yetkisi (kurallarla aynı karar)
const s14 = await page.evaluate(async () => { const c = await import('/js/bulut2/cekirdek.mjs'); const y = await import('/js/bulut2/yetki.mjs');
  const f = c.rolIzinli('depocu'); const al = c.rolAlanlari('depocu', { listeler: ['satislar', 'bekleyenPortal', 'kuponlar', 'urunler', 'cariler'], skalerler: [] }).listeler;
  const eski = { id: 5, tip: 'satis', tutar: 100, kalemler: [{ uid: 1, mik: 2, fiyat: 50 }], depo: 'bekliyor' };
  const op = (x) => ({ id: 'i-1', kul: 'd1', etki: {}, anahtarlar: [], kayitlar: [x], skalerler: [] }); const k = { uid: 'd1', rol: 'depocu', onay: true };
  const bilgi = { kayitVar: (L, id) => L === 'satislar' && id === 5, kayitAl: (L, id) => (L === 'satislar' && id === 5 ? eski : null) };
  return { yazSatis: f('kayit', 'satislar'), yazBek: f('kayit', 'bekleyenPortal'), al,
    hazir: y.islemYetkisi(op({ L: 'satislar', id: 5, o: 1, j: JSON.stringify({ ...eski, depo: 'hazir' }) }), k, bilgi),
    yeni: y.islemYetkisi(op({ L: 'satislar', id: 6, j: JSON.stringify({ ...eski, id: 6 }) }), k, bilgi),
    tutar: y.islemYetkisi(op({ L: 'satislar', id: 5, o: 1, j: JSON.stringify({ ...eski, tutar: 1 }) }), k, bilgi),
    kupon: y.islemYetkisi(op({ L: 'kuponlar', id: 9, j: '{}' }), k, bilgi) }; });
T('S14 depocu eşitlemesi: satışları okur / yazar; bekleyen sipariş, kupon, cari okumaz', s14.yazSatis && !s14.yazBek && JSON.stringify(s14.al) === '["satislar","urunler"]', s14);
T('S15 sunucu yetkisi: depocu VAR OLAN satışı "hazırlandı" yapar; yeni satış açamaz, tutar değiştiremez, kupon yazamaz',
  s14.hazir.length === 0 && s14.yeni.length > 0 && s14.tutar.length > 0 && s14.kupon.length > 0, s14);

// S16–S18 kural metni
const blok = (bas) => { const i = RULES.indexOf(bas); return i < 0 ? '' : RULES.slice(i, RULES.indexOf('\n    }', i)); };
const sip = blok('match /siparisler/{id} {');
T('S16 kural: sipariş okuma = sahibi + yönetici/ortak + mağaza + fason takipçi; güncelleme yönetici + ortak',
  /allow read:\s+if girisli\(\) && \(resource\.data\.uid == request\.auth\.uid \|\| siparisGorur\(\)\);/.test(sip) && /allow update, delete: if siparisYonetir\(\) && !portalSunucu\(\);/.test(sip)
  && /function siparisGorur\(\) \{ return siparisYonetir\(\) \|\| \(girisli\(\) && onayliMi\(\) && rolu\(\) in \['magaza', 'fasontakip'\]\); \}/.test(RULES)
  && /function siparisYonetir\(\) \{ return adminMi\(\) \|\| \(girisli\(\) && onayliMi\(\) && rolu\(\) == 'ortak'\); \}/.test(RULES), sip);
T('S17 kural: depocu yalnız satislar listesini okur, yalnız VAR OLAN satışı günceller (tutar / kalem aynası korunur)',
  /function depoEki\(\) \{ return rolAd\(\) == 'depocu' && L\(\) == 'satislar' && resource != null; \}/.test(RULES) && /\(L\(\) == 'satislar' && rolAd\(\) == 'depocu'\)/.test(RULES)
  && /\|\| depoEki\(\)\)\s*\n\s*&& alanlarUygun\(\) && yeniIslem\(request\.resource\.data\._op\) && satisAynaAyni\(\);/.test(RULES));
T('S18 kural: ortak onayladığı siparişi müşterinin geçmişine yansıtabilir', /match \/musteri_veri\/\{uid\} \{[\s\S]*?allow write: if siparisYonetir\(\) && !portalSunucu\(\);/.test(RULES));

T('S19 sayfa hatası yok', errs.length === 0, errs);
console.log(`\n${ok} PASS, ${fail} FAIL`);
await br.close(); srv.close(); process.exit(fail ? 1 : 0);
