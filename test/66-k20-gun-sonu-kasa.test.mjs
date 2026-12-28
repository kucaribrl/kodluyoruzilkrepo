// Test 66 — v196 K20 GÜN SONU KASA: beklenen nakit = mağazanın nakit kasalarının o günkü hareketleri (her para birimi kendi kasasında). GERÇEK index.html,
// yerel (bulut yok). Staging'de bulunan hata (v195): Merkez'de beklenen TL 490 / USD 0 çıkıyordu, kasaların gerçek hareketi TL 510 / USD 21 idi —
// lokasyonu yazılmamış hareketler (tahsilat, kapora, transfer, bozdurma, kapora iadesi) Merkez'e sayılmıyor, kapora "nakit" sayılmıyor, POS komisyonu
// nakitten düşülüyordu.
// G1 Merkez'in bütün nakit hareketleri (satış, satış iptali, döviz tahsilatı, kapora, kapora iadesi, döviz bozdurma, gider, POS komisyonu, hareket
// iptali, hareket silme, eski kayıtlı satış iptali) → beklenen = kasaların GERÇEK bakiye değişimi (bağımsız ölçüt) · G2 POS komisyonu nakde karışmaz ·
// G3 hareket silme kaydı SİLMEZ (iptal + ters kayıt) · G4 eski kayıtlı satış iptali kasaya ters hareket yazar · R6 TL ödeme, listede önce gelen
// "… Kasa USD"ye değil TL kasaya düşer · B1 döviz kasası olmayan mağaza: $ nakit TL kasaya kurla yazılsa da beklenen $ olarak görünür; banka
// seçilmemiş havale nakde sayılmaz; Bölge Merkez'e karışmaz · E1 ekran metni.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 1200) : '')); } };
const bekle = (ms) => new Promise(r => setTimeout(r, ms));
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY = 'oztekstil_v2';
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]);
  if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  if (y === '/hazirla') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><title>hazırlık</title>'); }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const U = `http://localhost:${srv.address().port}`;
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });
const ctx = await br.newContext({ serviceWorkers: 'block' });
await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
const SEED = await (async () => { const p = await ctx.newPage(); await p.goto(U + '/'); await p.waitForFunction(() => typeof seed === 'function'); const v = await p.evaluate(() => JSON.stringify(seed())); await p.close(); return JSON.parse(v); })();

// ---------- işletme: Ana Depo (ANA_LOK değil Merkez!) + Merkez + Bölge; Merkez'de TL / USD / EUR nakit + POS + banka, Bölge'de yalnız TL kasa ----------
const RID = 'r_66660000-0000-4000-8000-000000000001', P = 9301, C1 = 9101, C2 = 9102;
const H = { mUSD: 9202, mTL: 9201, mEUR: 9203, mPOS: 9204, mBanka: 9206, bTL: 9205 };
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  d.lokasyonlar = [{ id: 'L-ana', ad: 'Ana Depo', tip: 'depo' }, { id: 'L-merkez', ad: 'Merkez', tip: 'magaza' }, { id: 'L-bolge', ad: 'Bölge', tip: 'magaza' }];
  d.personelMod = false; d.rol = 'patron'; d.kurUSD = 40; d.kurEUR = 45; d.kurTarih = Date.now(); d.ornek = false; d._tomb = {}; d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000, ms: 1000, h: 7000, sp: 1000 };
  d.urunler = [{ id: P, ad: 'Seri Gömlek', kod: 'SG', birim: 'seri', seri: 4, bedenler: ['S', 'M', 'L', 'XL'].map(b => ({ beden: b, adet: 1 })), satis: 100, alis: 50, pb: 'TL',
    renkler: [{ ad: 'Siyah', hex: '#111', rid: RID, barkod: '2990066000001', stok: 20, loklar: { 'L-ana': 0, 'L-merkez': 10, 'L-bolge': 10 } }], loklar: { 'L-ana': 0, 'L-merkez': 10, 'L-bolge': 10 }, stok: 20, _m: 1 }];
  d.cariler = [{ id: C1, ad: 'K20 Müşteri TL', tip: 'musteri', bakiye: 0 }, { id: C2, ad: 'K20 Müşteri USD', tip: 'musteri', bakiye: 0, bakiyeUSD: 0, paraTercih: 'USD' }];
  /* R6 tuzağı: "Merkez Kasa USD" listede TL kasadan ÖNCE ve adında "Kasa" var */
  d.hesaplar = [{ id: H.mUSD, ad: 'Merkez Kasa USD', tur: 'nakit', pb: 'USD', lokId: 'L-merkez', bakiye: 0 }, { id: H.mTL, ad: 'Merkez Kasa TL', tur: 'nakit', lokId: 'L-merkez', bakiye: 1000 },
    { id: H.mEUR, ad: 'Merkez Kasa EUR', tur: 'nakit', pb: 'EUR', lokId: 'L-merkez', bakiye: 0 }, { id: H.mPOS, ad: 'Merkez POS', tur: 'pos', lokId: 'L-merkez', bakiye: 100 },
    { id: H.mBanka, ad: 'Merkez Banka', tur: 'banka', lokId: 'L-merkez', bakiye: 0 }, { id: H.bTL, ad: 'Bölge Kasa TL', tur: 'nakit', lokId: 'L-bolge', bakiye: 0 }];
  /* eski kayıtlı (odemeler satırı olmayan, tek ödeme hesaplı) DÜNKÜ satış: 100 TL nakit Merkez Kasa TL'ye (bakiyede zaten var) */
  d.satislar = [{ id: 8001, tip: 'satis', lokId: 'L-merkez', mid: C1, mus: 'K20 Müşteri TL', tarih: Date.now() - 86400000 * 2, kalemler: [], tutar: 100, odenen: 100, kesik: 0, pb: 'TL', satisKur: 1, durum: 'tamam', teslimDurum: 'teslim', odemeTur: 'Nakit', odemeHesapId: H.mTL }];
  return JSON.stringify(d); }
const p = await ctx.newPage(); const HATA = []; p.on('pageerror', e => HATA.push(e.message));
{ const h = await ctx.newPage(); await h.goto(U + '/hazirla'); await h.evaluate(([K, v]) => { localStorage.clear(); localStorage.setItem(K, v); localStorage.setItem('iq_aktifLok', 'L-merkez'); }, [KEY, veri()]); await h.close(); }
await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof gunSonuHesap === 'function', null, { timeout: 20000 });
await p.evaluate(() => { bulutKul = { rol: 'admin', ad: 'K20 yönetici', uid: 'x' }; db.personelMod = false; setAktifLok('L-merkez'); }); /* kapora iadesi rolü bulut girişinden okur (canliRol) */
T('S0 cihaz yönetici (kapora iadesi / satış iptali yetkisi)', await p.evaluate(() => _finansYonetici() && spYonetici()));
const onayla = async () => { await bekle(150); for (let i = 0; i < 4; i++) { if (await p.locator('#cov.show').count()) { await p.click('#cYes'); await bekle(200); continue; }
  if (await p.locator('#kk-txt').count() && await p.locator('#kk-txt').isVisible()) { await p.fill('#kk-txt', 'SİL'); await p.evaluate(() => (document.querySelectorAll('[data-iptal-neden]').forEach(n => { n.value = 'Test'; }), kritikOnayla())); await bekle(250); continue; } break; } };
const satis = (o) => p.evaluate((o) => { db.satisTaslak = null; formSatis(); musSec(o.mid); if (o.pb && o.pb !== sPB) setPB(o.pb);
  urunSec(o.uid); const u = urun(o.uid); renkObjs(u).forEach((r, i) => { const el = $('rq-' + i); if (el) el.value = r.ad === 'Siyah' ? String(o.adet) : '0'; }); sepEkle(); sOdemeler.splice(0, sOdemeler.length);
  for (const x of o.odemeler || []) { odemeEkle(); const i = sOdemeler.length - 1; odemeSet(i, 'tur', x.tur); odemeSet(i, 'pb', x.pb || o.pb || 'TL'); odemeSet(i, 'tutar', x.tutar); if (x.hesapId !== undefined) odemeSet(i, 'hesapId', x.hesapId); }
  const once = new Set(db.satislar.map(s => s.id)); kaydetSatis(); try { closeM(); } catch (e) {} return (db.satislar.find(s => !once.has(s.id)) || {}).id || null; }, o);
const tah = (cid, o) => p.evaluate(([cid, o]) => { formOdeme(cid); const set = (id, v) => { const el = $(id); if (el && v !== undefined) { el.value = String(v); el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); } };
  set('o-tur', o.tur || 'Nakit'); set('o-hesap', o.hesap); set('o-borcpb', o.borcPB); set('o-t', o.tutar); if (o.kur !== undefined) set('o-kur', o.kur); kaydetOdeme(cid); try { closeM(); } catch (e) {}
  return (db.hareketler.filter(h => h.cariId === cid).slice(-1)[0] || {}).id; }, [cid, o]);
const bak = () => p.evaluate((H) => Object.fromEntries(Object.entries(H).map(([k, id]) => [k, +(hesap(id).bakiye || 0)])), H);
const kn = (lok) => p.evaluate((l) => { const r = gunSonuHesap(gunGun0(Date.now()), l); return { ...r.kn, kaynak: r.kasaKaynak }; }, lok);
const y2 = (x) => Math.round(x * 100) / 100;

const b0 = await bak();
// 1 — R6: TL nakit satış 400 TL (hesap seçilmeden) → TL kasaya
const S1 = await satis({ mid: C1, uid: P, adet: 1, odemeler: [{ tur: 'Nakit', tutar: 400, pb: 'TL' }] });
{ const r = await p.evaluate((id) => { const s = db.satislar.find(x => x.id === id); const l = s.odemeler[0]; const hr = db.hareketler.filter(h => /Satış #/.test(h.aciklama || '') && h.aciklama.includes(String(id))); return { hes: l._hesapId, hr: hr.map(h => [h.hesapId, h.tutar, h.odemeTur, h.odemePB]) }; }, S1);
  const b = await bak();
  T('R6 TL ödeme, listede ÖNCE gelen "Merkez Kasa USD"ye değil Merkez Kasa TL\'ye düştü (USD kasa 0, TL kasa +400); hareket ödeme türünü / birimini taşır', r.hes === H.mTL && b.mUSD === b0.mUSD && y2(b.mTL - b0.mTL) === 400 && r.hr.length === 1 && r.hr[0][0] === H.mTL && r.hr[0][2] === 'Nakit' && r.hr[0][3] === 'TL', { r, b }); }
// 2 — USD satış 10 USD nakit, sonra İPTAL
const S2 = await satis({ mid: C2, pb: 'USD', uid: P, adet: 1, odemeler: [{ tur: 'Nakit', tutar: 10, pb: 'USD' }] });
await p.evaluate((id) => silSatis(id), S2); await onayla();
// 3 — döviz tahsilatı 6 USD (hareketin lokId'si yazılmaz)
await tah(C2, { tur: 'Nakit', hesap: H.mUSD, borcPB: 'USD', tutar: 6 });
// 4 — kapora 25 USD (özel üretim siparişi) + 400 TL kapora iadesi TL kasadan
const SP = await p.evaluate(([U, C]) => { spYeniForm('ozel'); $('spn-m').value = String(C); $('spn-acik').value = 'K20 kapora'; $('spn-u').value = String(U); spYeniUrun(); ['S', 'M', 'L', 'XL'].forEach(b => { const e = $('spn-b-' + b); if (e) e.value = '1'; }); spYeniEkle(); spYeniKaydet(); try { closeM(); } catch (e) {} return db.musSiparis.slice(-1)[0].id; }, [P, C2]);
await p.evaluate(([id, h]) => { spKaporaForm(id); $('sp-hs').value = String(h); spKaporaGuncelle(); $('sp-od').value = '25'; $('sp-kur').value = '40'; spKaporaGuncelle(); spKaporaKaydet(id); try { closeM(); } catch (e) {} }, [SP, H.mUSD]); await onayla();
await p.evaluate(([id, h]) => spKaporaIade(id, 400, h), [SP, H.mTL]); await onayla(); await p.evaluate(() => { try { closeM(); } catch (e) {} });
// 5 — döviz bozdurma 10 USD → TL, kur 41
await p.evaluate(([a, b]) => { formTransfer(a); $('tr-from').value = String(a); $('tr-to').value = String(b); trGuncelle(); $('tr-t').value = '10'; $('tr-kur').value = '41'; kaydetTransfer(); try { closeM(); } catch (e) {} }, [H.mUSD, H.mTL]);
// 6 — gider 50 TL; POS komisyonu 10 TL (POS hesabından); 20 TL gider sonra SİLİNİR
await p.evaluate(([t, pos]) => { kasaHareket(t, 'out', 50, 'Gider', 'çay'); kasaHareket(pos, 'out', 10, 'POS Komisyonu', 'komisyon'); kasaHareket(t, 'out', 20, 'Gider', 'yanlış kayıt'); save(); }, [H.mTL, H.mPOS]);
const silinecek = await p.evaluate(() => db.hareketler.filter(h => h.tur === 'Gider' && h.aciklama === 'yanlış kayıt').slice(-1)[0].id);
await p.evaluate((id) => silHareket(id), silinecek); await onayla();
// 7 — 3 USD tahsilat sonra hareket İPTALİ (iptal işareti + ters kayıt)
const tIptal = await tah(C2, { tur: 'Nakit', hesap: H.mUSD, borcPB: 'USD', tutar: 3 });
await p.evaluate((id) => hareketIptal(id), tIptal); await onayla();
// 8 — eski kayıtlı dünkü satışın İPTALİ (100 TL nakit geri)
const hr8 = await p.evaluate(() => db.hareketler.length);
await p.evaluate(() => silSatis(8001)); await onayla();

const b1 = await bak(), g = await kn('L-merkez');
const gercek = { TL: y2(b1.mTL - b0.mTL), USD: y2(b1.mUSD - b0.mUSD), EUR: y2(b1.mEUR - b0.mEUR) };
T('G1 Merkez beklenen nakit = kasaların GERÇEK bakiye değişimi (TL, USD, EUR ayrı); kaynak "hareket"', g.kaynak === 'hareket' && g.nakitTL === gercek.TL && g.nakitUSD === gercek.USD && g.nakitEUR === gercek.EUR, { g, gercek });
T('G1 elle hesap: TL 400 + 410 − 400 − 50 − 100 = 260; USD 10 − 10 + 6 + 25 − 10 = 21; EUR 0', g.nakitTL === 260 && g.nakitUSD === 21 && g.nakitEUR === 0, g);
T('G2 POS komisyonu (POS hesabı) nakit kasadan düşülmedi; POS hesabı −10', y2(b1.mPOS - b0.mPOS) === -10 && g.nakitTL === 260, { pos: b1.mPOS - b0.mPOS });
{ const r = await p.evaluate((id) => { const x = db.hareketler.find(h => h.id === id); const ters = db.hareketler.filter(h => h.iptalEdilen === id); return { var: !!x, iptal: x && x.iptal, ters: ters.map(h => [h.yon, h.tutar, h.hesapId]) }; }, silinecek);
  T('G3 "kasa kaydı sil" kaydı SİLMEDİ: iptal işaretli duruyor + bugüne ters kayıt (+20 TL), bakiye geri döndü', r.var && r.iptal === true && r.ters.length === 1 && r.ters[0][0] === 'in' && r.ters[0][1] === 20 && r.ters[0][2] === H.mTL, r); }
{ const r = await p.evaluate((n) => db.hareketler.slice(n).filter(h => h.tur === 'Satış İptali').map(h => [h.hesapId, h.yon, h.tutar]), hr8);
  T('G4 eski kayıtlı satışın iptali sunucu denetiminin beklediği gibi hareket YAZMADI (kasaHareketsiz); kasa −100 ve gün sonu bunu ayrıca düştü (G1)', r.length === 0 && g.nakitTL === gercek.TL, { r, g: g.nakitTL, gercek: gercek.TL }); }
{ const r = await p.evaluate((H) => { const top = (id) => Math.round((db.hareketler || []).filter(h => h.hesapId === id).reduce((a, h) => a + ((h.yon || 'in') === 'out' ? -1 : 1) * (+h.tutar || 0), 0) * 100) / 100; return [top(H.mTL), top(H.mUSD), top(H.mEUR)]; }, H);
  T('G5 her nakit kasada hareket toplamı = bakiyedeki değişim; tek fark eski kayıtlı satışın hareketsiz 100 TL düşüşü', y2(r[0] - 100) === gercek.TL && r[1] === gercek.USD && r[2] === gercek.EUR, { r, gercek }); }
{ const r = await p.evaluate(() => { const c = rapCtx(); return { isletme: c.isletmeGider, gider: c.giderTop }; });
  T('G6 iptal edilen (silinen) 20 TL gider kâr-zarar işletme giderinde SAYILMADI ve ters kaydı gelir / gider olmadı: işletme gideri = 50 (çay)', r.isletme === 50, r); }

// B — Bölge: TL satış 300 TL nakit + 100 TL HAVALE (banka seçilmeden → nakit kasaya yazılır) + 999 TL gelir. (Döviz kasası olmayan mağazada dövizle
//     nakit satış artık engelli; "$ TL kasada" eski kayıt durumu test 18 GS1'de.)
await p.evaluate(() => { setAktifLok('L-bolge'); });
const bb0 = await bak();
const SB = await satis({ mid: C1, uid: P, adet: 1, odemeler: [{ tur: 'Nakit', tutar: 300, pb: 'TL' }, { tur: 'Havale', tutar: 100, pb: 'TL', hesapId: 0 }] }); /* banka seçilmemiş havale (eski kayıtlarda / seçim boşken) */
await p.evaluate((t) => { kasaHareket(t, 'in', 999, 'Gelir', 'bölge'); save(); }, H.bTL);
const bb1 = await bak(), gb = await kn('L-bolge'), gm = await kn('L-merkez');
T('B1 Bölge: banka seçilmemiş havale nakit kasaya yazıldı (kasa +1399) ama nakde SAYILMADI: beklenen 300 + 999 = 1299', !!SB && y2(bb1.bTL - bb0.bTL) === 300 + 100 + 999 && gb.nakitTL === 1299 && gb.nakitUSD === 0, { SB, gb, bTL: bb1.bTL - bb0.bTL });
T('B1 Bölge hareketleri Merkez\'in beklenenine karışmadı', gm.nakitTL === g.nakitTL && gm.nakitUSD === g.nakitUSD, { gm, g });
// E — ekran
{ const t = await p.evaluate(() => { gunSonuAc(gunGun0(Date.now()), 'L-merkez'); return (document.getElementById('ov') || {}).innerText || ''; });
  T('E1 gün sonu ekranı beklenen nakdin kasa hareketlerinden geldiğini söylüyor; üç para birimi ayrı satır', /nakit kasalarına bugün giren − çıkan/.test(t) && /Nakit ₺/.test(t) && /Nakit Dolar/.test(t) && /Nakit Euro/.test(t), t.slice(0, 400)); }
T('Z sayfa hatası yok', HATA.length === 0, HATA.slice(0, 5));
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
