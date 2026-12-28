// Test 57 — v191 FİNANSAL AKIŞLARIN TAMAMLANMASI (gerçek index.html, tek cihaz, yerel kip; bulut yok). v190 çoklu para birimi modelinin kalan
// her ticari yola uygulanması — her senaryo düzeltmeden ÖNCE hatayı gösterir (kırmızı):
//  U1 ürün kartından "alım borcu yaz" EUR → EUR borç (TL'ye çevrilmez)          U2 iş emri fason borcu (cariBorcEkle) USD carili fasoncuda TL (çevrilmez)
//  U3 çek cirosu çekin kendi para biriminde; başka para birimine yalnız açık kurla U4 elle girilen dövizli çek cariye kendi para biriminde
//  U5 eski kur takipli çekin kur farkı TL (USD'ye çevrilmez)                      U6 satış ödeme satırı: o para biriminde kasa yoksa / kart / başka döviz → engel; dövizli çek kendi para biriminde
//  U7 dövizli satışın nakit iadesi başka para birimindeki kasadan yapılamaz      U8 kapora: siparişin para biriminde, başka para birimindeki kasaya alınırsa AÇIK kur; teslimde mahsup; iade
//  U9 taksit tahsilatı satışın para biriminde (başka kasada açık kur)            U10 iptal edilmiş taksitli dövizli satışın geri alınması doğru para biriminde
//  U11 portal satışı muhasebe modeline işaretli                                   U12 döviz bozdurma (farklı para birimindeki hesaplar arası) yalnız açık kurla
//  U13 cari para birimi mahsubu (TL alacak ↔ USD borç) açık kurla, iz kalır    U14 portföydeki çekin carisi / tutarı düzenlenince kur çevrimi yok
//  U15 gün sonu kasa sayımı: dövizli tahsilat / gider / bozdurma kendi para birimi kanalında (TL nakde karışmaz)
//  U16 müşteriye giden ekstre metni dövizli bakiyeyi kendi para biriminde gösterir
// BAĞIMSIZ DEFTER: beklenen bakiyeler iş girdilerinden tamsayı kuruşla (uygulama fonksiyonu kullanılmaz).
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY = 'oztekstil_v2';
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]);
  if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const bekle = (ms) => new Promise(r => setTimeout(r, ms));
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });
const K = (x) => Math.round(x * 100); const BEK = {}; const bk = (k, d) => { BEK[k] = (BEK[k] || 0) + d; };

const RS = 'r_57575757-5757-4575-8575-575757575757';
const P1 = 9571, CA = 9501, CB = 9502, CK = 9503, TE = 9511, TU = 9512, FU = 9521;
const HT = 9101, HU = 9102, HE = 9103, HT2 = 9104;   /* Merkez TL / USD / EUR kasa; Bölge TL kasa (Bölge'de döviz kasası YOK) */
const c = await br.newContext({ serviceWorkers: 'block' }); await c.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());
const p = await c.newPage(); const HATA = []; p.on('pageerror', e => HATA.push(e.message)); p.on('dialog', d => d.accept().catch(() => {}));
await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction(() => typeof seed === 'function' && window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam');
{ const d = await p.evaluate(() => { const d = seed(); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = []; return d; });
  Object.assign(d, { lokasyonlar: [{ id: 'L-m1', ad: 'Merkez', tip: 'magaza' }, { id: 'L-m2', ad: 'Bölge', tip: 'magaza' }], kurUSD: 40, kurEUR: 45, kurTarih: Date.now(), ornek: false, pin: '', _tomb: {},
    urunler: [{ id: P1, ad: 'Yol Polo', kod: 'YP-57', birim: 'adet', pb: 'TL', alis: 50, satis: 400, kritik: 0, stok: 0, renkler: [{ ad: 'Siyah', rid: RS, hex: '#111', barkod: '957101', stok: 0, loklar: { 'L-m1': 100, 'L-m2': 100 } }] }],
    cariler: [{ id: CA, ad: 'TL Müşteri', tip: 'musteri', bakiye: 0, lokId: 'L-m1' }, { id: CB, ad: 'Dolar Müşteri', tip: 'musteri', bakiye: 0, lokId: 'L-m1', paraTercih: 'USD' },
      { id: CK, ad: 'Kaporalı Müşteri', tip: 'musteri', bakiye: 0, lokId: 'L-m1' },
      { id: TE, ad: 'Euro Tedarikçi', tip: 'tedarikci', bakiye: 0 }, { id: TU, ad: 'Dolar Tedarikçi', tip: 'tedarikci', bakiye: 0, bakiyeUSD: 500, doviz: 'USD' },
      { id: FU, ad: 'Dolar Fasoncu', tip: 'fason', bakiye: 0, bakiyeUSD: 100, doviz: 'USD' }],
    hesaplar: [{ id: HT, ad: 'Merkez Kasa TL', tur: 'nakit', bakiye: 100000, lokId: 'L-m1' }, { id: HU, ad: 'Merkez Kasa USD', tur: 'nakit', pb: 'USD', bakiye: 1000, lokId: 'L-m1' },
      { id: HE, ad: 'Merkez Kasa EUR', tur: 'nakit', pb: 'EUR', bakiye: 0, lokId: 'L-m1' }, { id: HT2, ad: 'Bölge Kasa TL', tur: 'nakit', bakiye: 0, lokId: 'L-m2' }],
    seq: { s: 1000, hr: 1000, c: 9600, u: 9600, cek: 1000, ms: 1000, h: 7000 } });
  await p.evaluate(([KEY, v]) => { localStorage.setItem(KEY, v); localStorage.setItem('iq_aktifLok', 'L-m1'); }, [KEY, JSON.stringify(d)]);
  await p.reload(); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && db.urunler.some(u => u.id === 9571)); await p.evaluate(() => { aktifLok = 'L-m1'; stokProjYukle(); }); }
for (const [k, v] of [[`c|${TU}|USD`, 500], [`c|${FU}|USD`, 100], [`h|${HT}`, 100000], [`h|${HU}`, 1000]]) bk(k, K(v));
const onayla = async () => { await bekle(100); for (let i = 0; i < 4; i++) { if (await p.locator('#cov.show').count()) { await p.click('#cYes'); await bekle(120); continue; }
  if (await p.locator('#kk-txt').count() && await p.locator('#kk-txt').isVisible()) { await p.fill('#kk-txt', 'SİL'); await p.evaluate(() => (document.querySelectorAll('[data-iptal-neden]').forEach(n => { n.value = 'Test'; }), kritikOnayla())); await bekle(150); continue; } break; } await p.evaluate(() => { try { closeM(); } catch (e) {} }); };
const durum = () => p.evaluate(([cs, hs]) => ({ c: Object.fromEntries(cs.map(id => { const x = cari(id); return [id, { TL: Math.round((+x.bakiye || 0) * 100), USD: Math.round((+x.bakiyeUSD || 0) * 100), EUR: Math.round((+x.bakiyeEUR || 0) * 100) }]; })),
  h: Object.fromEntries(hs.map(id => [id, Math.round((+hesap(id).bakiye || 0) * 100)])) }), [[CA, CB, CK, TE, TU, FU], [HT, HU, HE, HT2]]);
const defter = async (ad, x) => { const d = await durum(), fark = [];
  for (const id of [CA, CB, CK, TE, TU, FU]) for (const pb of ['TL', 'USD', 'EUR']) { const b = BEK[`c|${id}|${pb}`] || 0; if (d.c[id][pb] !== b) fark.push({ k: `c|${id}|${pb}`, beklenen: b, gercek: d.c[id][pb] }); }
  for (const id of [HT, HU, HE, HT2]) { const b = BEK[`h|${id}`] || 0; if (d.h[id] !== b) fark.push({ k: `h|${id}`, beklenen: b, gercek: d.h[id] }); }
  T(ad, fark.length === 0 && (x === undefined || !!x), fark.length ? fark : x); };
const sonToast = () => p.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
const set = (id, v) => p.evaluate(([id, v]) => { const el = $(id); if (el) { el.value = String(v); el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); } return !!el; }, [id, v]);
const satis = (mid, pb, adet, odemeler = [], lok = 'L-m1') => p.evaluate(async ([mid, pb, adet, odemeler, lok]) => { aktifLok = lok; stokProjYukle(); db.satisTaslak = null; formSatis(); musSec(mid); if (pb !== sPB) setPB(pb);
  urunSec(9571); renkObjs(urun(9571)).forEach((r, i) => { const el = $('rq-' + i); if (el) el.value = String(adet); }); sepEkle();
  sOdemeler.splice(0, sOdemeler.length); for (const x of odemeler) { odemeEkle(); const i = sOdemeler.length - 1; odemeSet(i, 'tur', x.tur); odemeSet(i, 'pb', x.pb || pb); odemeSet(i, 'tutar', x.tutar); if (x.hesapId) odemeSet(i, 'hesapId', x.hesapId); }
  const once = new Set(db.satislar.map(s => s.id)); kaydetSatis(); const s = db.satislar.find(s => !once.has(s.id)); try { closeM(); } catch (e) {} aktifLok = 'L-m1'; stokProjYukle();
  return s ? { id: s.id, tutar: s.tutar, cariPB: s.cariPB, odenen: s.odenen } : null; }, [mid, pb, adet, odemeler, lok]);

// ================= U1 ürün kartından EUR alım borcu =================
await p.evaluate((TE) => { formUrun(0); $('u-ad').value = 'Euro Kumaş Top'; $('u-kod').value = 'EKT-1'; $('u-kat').value = 'Kumaş'; $('u-alis').value = '10'; $('u-satis').value = '20';
  setBirim('adet'); setKaynak('alim'); if ($('u-ted')) $('u-ted').value = String(TE); uPB = 'EUR'; fRenk = [{ ad: 'Gri', hex: '#888888', foto: '', barkod: genBarkod(), stok: 5, kirik: null }]; cizRenk(); kaydetUrun(0); }, TE);
await onayla(); bk(`c|${TE}|EUR`, K(50));
await defter('U1 ürün kartı "alım borcu yaz": 5 × 10 EUR = 50 EUR → tedarikçinin EUR borcu (TL bakiyesine kurla ÇEVRİLMEDİ)');
// ================= U2 fason borcu (iş emri ücreti, TL) USD carili fasoncuda =================
await p.evaluate((FU) => cariBorcEkle(cari(FU), 300), FU); bk(`c|${FU}|TL`, K(300));
await defter('U2 iş emri fason ücreti 300 TL → fasoncunun TL borcu; USD borcu (100) kurla DEĞİŞMEDİ');
// ================= U3 çek cirosu =================
const cekEkle = (o) => p.evaluate((o) => { const c = { id: nid('cek'), tur: 'cek', tip: 'alinan', lokId: 'L-m1', cariId: 9501, cari: 'TL Müşteri', tutar: o.tutar, vade: Date.now() + 30 * 864e5, banka: '—', durum: 'portfoyde', ...(o.pb ? { pb: o.pb } : {}) }; db.cekler.push(c); save(); return c.id; }, o);
let ck = await cekEkle({ tutar: 1000 });
await p.evaluate(([id, TU]) => { cekCiro(id); $('ci-cari').value = String(TU); try { ciroGuncelle(); } catch (e) {} cekCiroKaydet(id); }, [ck, TU]); await onayla(); bk(`c|${TU}|TL`, -K(1000));
await defter('U3a 1 000 TL çek USD tedarikçiye ciro (kur yok) → tedarikçinin TL hesabı −1 000 (çekin para birimi); USD borcu kurla AZALTILMADI');
ck = await cekEkle({ tutar: 2000 });
await p.evaluate(([id, TU]) => { cekCiro(id); $('ci-cari').value = String(TU); if ($('ci-borcpb')) { $('ci-borcpb').value = 'USD'; try { ciroGuncelle(); } catch (e) {} } if ($('ci-kur')) $('ci-kur').value = '40'; cekCiroKaydet(id); }, [ck, TU]); await onayla(); bk(`c|${TU}|USD`, -K(50));
const ckr = await p.evaluate((id) => db.cekler.find(c => c.id === id), ck);
await defter('U3b 2 000 TL çek USD borca AÇIK kurla ciro (1 USD = 40) → USD borç −50; çekte kapatılan para birimi / tutar / kur kayıtlı', ckr && ckr.ciroCariPB === 'USD' && ckr.ciroCariTutar === 50 && ckr.ciroKur === 40);
// ================= U4 elle girilen dövizli çek =================
await p.evaluate((TU) => { cekTab = 'verilen'; cekForm(); ckCariId = TU; $('ck-cari-in').value = 'Dolar Tedarikçi'; $('ck-tut').value = '100'; if ($('ck-pb')) $('ck-pb').value = 'USD'; $('ck-vade').value = new Date(Date.now() + 864e5 * 40).toISOString().slice(0, 10); if ($('ck-isle')) $('ck-isle').checked = true; kaydetCek(0); }, TU);
await onayla(); bk(`c|${TU}|USD`, -K(100));
const ck4 = await p.evaluate(() => db.cekler.filter(c => c.tip === 'verilen').slice(-1)[0]);
await defter('U4 elle girilen 100 USD verilen çek (cariye işle) → çek USD, tedarikçinin USD borcu −100 (TL\'den kurla değil)', ck4 && ck4.pb === 'USD' && ck4.tutar === 100);
// ================= U5 eski kur takipli çekin kur farkı =================
const ck5 = await p.evaluate((TU) => { const c = { id: nid('cek'), tur: 'cek', tip: 'verilen', lokId: 'L-m1', cariId: TU, cari: 'Dolar Tedarikçi', tutar: 4000, vade: Date.now() + 864e5, banka: '—', durum: 'portfoyde', kurTakip: true, kurPB: 'USD', verilisKur: 40 }; db.cekler.push(c); db.kurUSD = 42; save(); return c.id; }, TU);
await p.evaluate((id) => cekTahsil(id), ck5); await onayla(); bk(`h|${HT}`, -K(4000)); bk(`c|${TU}|TL`, K(200));
await p.evaluate(() => { db.kurUSD = 40; save(); });
await defter('U5 kur takipli 4 000 TL çek ödendi (40 → 42): kur farkı +200 TL tedarikçinin TL hesabına; USD borcuna kurla ÇEVRİLMEDİ');
// ================= U6 satış ödeme satırları =================
let n0 = await p.evaluate(() => db.satislar.length);
let r = await satis(CB, 'USD', 1, [{ tur: 'Nakit', pb: 'USD', tutar: 10 }], 'L-m2'); let t6a = await sonToast();
T('U6a Bölge\'de USD kasası YOK: USD nakit ödemeli satış ENGELLENDİ (sessizce TL kasaya kurla yazılmadı), açık uyarı', !r && /kasa/i.test(t6a) && await p.evaluate(() => db.satislar.length) === n0, { r, t6a });
r = await satis(CB, 'USD', 1, [{ tur: 'Kredi Kartı', pb: 'USD', tutar: 10 }]); let t6b = await sonToast();
T('U6b kart ödemesi POS hesabının para birimi dışında (USD) girildi → engellendi', !r && /kart|POS/i.test(t6b), { r, t6b });
r = await satis(CB, 'USD', 1, [{ tur: 'Nakit', pb: 'EUR', tutar: 9 }]); let t6c = await sonToast();
T('U6c USD satışa EUR ödeme satırı (iki kurla gizli çapraz çevrim) → engellendi', !r && /EUR/i.test(t6c), { r, t6c });
r = await satis(CB, 'USD', 1, [{ tur: 'Çek', pb: 'USD', tutar: 10 }]); bk(`c|${CB}|USD`, K(10) - K(10));
const ck6 = await p.evaluate((sid) => { const s = db.satislar.find(x => x.id === sid); const id = s && s.odemeler[0]._cekId; return db.cekler.find(c => c.id === id); }, r && r.id);
await defter('U6d USD satışta 10 USD çek → çek kaydı USD 10 (TL 400 değil); cari USD net 0', !!r && ck6 && ck6.pb === 'USD' && ck6.tutar === 10);
r = await satis(CB, 'USD', 2, [{ tur: 'Nakit', pb: 'USD', tutar: 20 }]); bk(`h|${HU}`, K(20));
await defter('U6e Merkez\'de USD nakit → Merkez USD kasası +20 USD (o para biriminde kasa var)', !!r);
// ================= U7 dövizli satışın nakit iadesi =================
const s7 = await satis(CB, 'USD', 3); bk(`c|${CB}|USD`, K(30));
await p.evaluate((id) => { iadeAl(id); iadeAdet(0, 'Siyah', 1, 3); $('iade-nakit').checked = true; iadeCiz(); $('iade-hs').value = '9101'; iadeKaydet(); }, s7.id); await onayla();
const t7 = await sonToast();
await defter('U7a USD satışın nakit iadesi TL kasadan istendi → ENGELLENDİ (sessiz kur yok), hiçbir bakiye değişmedi', /USD|kasa/i.test(t7));
await p.evaluate((id) => { iadeAl(id); iadeAdet(0, 'Siyah', 1, 3); $('iade-nakit').checked = true; iadeCiz(); $('iade-hs').value = '9102'; iadeKaydet(); }, s7.id); await onayla(); bk(`h|${HU}`, -K(10));
await defter('U7b aynı iade USD kasadan → USD kasa −10 USD; cari değişmez (nakit iade)');
// ================= U8 kapora (özel üretim) =================
const sp8 = await p.evaluate((CK) => { const o = _spYeni({ tur: 'ozel', mid: CK, mus: 'Kaporalı Müşteri', lokId: 'L-m1', pb: 'TL', satisKur: 1, iskonto: 0, vadeFarki: 0, kdv: 0, kaynak: 'siparis', satirlar: [{ uid: 9571, urun: 'Yol Polo', birim: 'adet', fiyat: 400, renk: 'Siyah', rid: 'r_57575757-5757-4575-8575-575757575757', istenen: 10, teslim: 0, rezerve: 0 }] }); save(); return o.id; }, CK);
await p.evaluate((id) => { spKaporaForm(id); $('sp-od').value = '100'; $('sp-hs').value = '9102'; try { spKaporaGuncelle(); } catch (e) {} if ($('sp-kur')) $('sp-kur').value = ''; spKaporaKaydet(id); }, sp8);
const t8a = await sonToast();
await defter('U8a TL siparişe USD kasaya kapora, kur GİRİLMEDİ → engellendi (sessiz çevrim yok)', /kur/i.test(t8a));
await p.evaluate((id) => { spKaporaForm(id); $('sp-od').value = '100'; $('sp-hs').value = '9102'; try { spKaporaGuncelle(); } catch (e) {} if ($('sp-kur')) { $('sp-kur').value = '40'; $('sp-kur').dispatchEvent(new Event('input')); } spKaporaKaydet(id); }, sp8);
bk(`h|${HU}`, K(100)); bk(`c|${CK}|TL`, -K(4000));
const o8 = await p.evaluate((id) => { const o = _spBul(id); const h = db.hareketler.filter(x => x.siparisId === id).slice(-1)[0]; return { kapora: o.kapora, h: h && { pb: h.pb, tutar: h.tutar, cariPB: h.cariPB, cariTutar: h.cariTutar, kur: h.kur } }; }, sp8);
await defter('U8b 100 USD kapora (1 USD = 40): USD kasa +100 USD; sipariş avansı 4 000 TL (siparişin para birimi), cari TL −4 000; dönüşüm harekette açık',
  o8.kapora === 4000 && o8.h && o8.h.pb === 'USD' && o8.h.tutar === 100 && o8.h.cariPB === 'TL' && o8.h.cariTutar === 4000 && o8.h.kur === 40);
await p.evaluate((id) => { spTeslimKaydet(id, [6]); try { closeM(); } catch (e) {} }, sp8); bk(`c|${CK}|TL`, K(2400));
const m8 = await p.evaluate((id) => ({ mah: _spBul(id).kaporaMahsup, cari: cari(9503).bakiye }), sp8);
await defter('U8c 6 adet teslim (2 400 TL satış): satış borcu AYRI yazıldı, kaporadan 2 400 mahsup kaydı; cari −4 000 + 2 400 = −1 600 (kalan avans) — çift borç / çift tahsilat yok', m8.mah === 2400);
await p.evaluate(() => { bulutKul = { rol: 'admin', ad: 'Test Yönetici' }; });   /* kapora iadesi iş kuralı gereği yalnız yönetici / ortak (spYonetici) */
await p.evaluate((id) => { spKaporaIade(id, 1000, 9102); }, sp8); const t8d = await sonToast();
await defter('U8d TL kaporanın iadesi USD kasadan istendi → engellendi (açık kur gerekir)', /TL|kasa|kur/i.test(t8d));
await p.evaluate((id) => { spKaporaIade(id, 1000, 9101); }, sp8); bk(`h|${HT}`, -K(1000)); bk(`c|${CK}|TL`, K(1000));
await defter('U8e kapora iadesi TL kasadan 1 000 TL → kasa −1 000, kalan avans 600', await p.evaluate((id) => _spBul(id).kapora, sp8) === 3000);
// ================= U9 taksit tahsilatı =================
const s9 = await satis(CB, 'USD', 4); bk(`c|${CB}|USD`, K(40));   /* 4 × 400 / 40 = 40 USD */
await p.evaluate((id) => { odemePlaniAc(id); $('op-n').value = '2'; odemePlaniKaydet(id); }, s9.id);
await p.evaluate((id) => { taksitOde(id, 0); $('tk-hs').value = '9102'; taksitOdeKaydet(id, 0); }, s9.id); bk(`c|${CB}|USD`, -K(20)); bk(`h|${HU}`, K(20));
await defter('U9a 1. taksit 20 USD USD kasaya → USD borç −20, USD kasa +20 (TL karşılığı yazılmadı)');
await p.evaluate((id) => { taksitOde(id, 1); $('tk-hs').value = '9101'; if ($('tk-kur')) $('tk-kur').value = ''; taksitOdeKaydet(id, 1); }, s9.id); const t9 = await sonToast();
await defter('U9b 2. taksit TL kasaya kur GİRİLMEDEN → engellendi', /kur/i.test(t9));
await p.evaluate((id) => { taksitOde(id, 1); $('tk-hs').value = '9101'; if ($('tk-kur')) { $('tk-kur').value = '41'; $('tk-kur').dispatchEvent(new Event('input')); } taksitOdeKaydet(id, 1); }, s9.id); bk(`c|${CB}|USD`, -K(20)); bk(`h|${HT}`, K(820));
await defter('U9c 2. taksit TL kasaya 1 USD = 41 → TL kasa +820, USD borç −20 (kapandı)', await p.evaluate((id) => db.satislar.find(x => x.id === id).taksitler.every(t => t.odendi), s9.id));
// ================= U10 iptal edilmiş taksitli dövizli satışın geri alınması =================
const s10 = await satis(CB, 'USD', 2); bk(`c|${CB}|USD`, K(20));
await p.evaluate((id) => { odemePlaniAc(id); $('op-n').value = '2'; odemePlaniKaydet(id); taksitOde(id, 0); $('tk-hs').value = '9102'; taksitOdeKaydet(id, 0); }, s10.id); bk(`c|${CB}|USD`, -K(10)); bk(`h|${HU}`, K(10));
await p.evaluate((id) => silSatis(id), s10.id); await onayla(); bk(`c|${CB}|USD`, -K(20));   /* iptal: kalan borç (10) + ödenen taksit (10) alacağa */
await defter('U10a taksiti ödenmiş USD satış iptal edildi → USD hesabında borç kalkar, ödenen taksit USD alacak olur (TL\'ye dokunulmadı)');
await p.evaluate((id) => satisGeriAl(id), s10.id); await onayla(); bk(`c|${CB}|USD`, K(20));
await defter('U10b iptal GERİ ALINDI → USD borç / taksit eski haline döndü (ödenen taksit TL × kurla geri yazılmadı)');
// ================= U11 portal satışı =================
const s11 = await p.evaluate(() => { db.bekleyenPortal.push({ id: 88001, mus: 'TL Müşteri', mid: 9501, tel: '', tarih: Date.now(), kalemler: [{ uid: 9571, urun: 'Yol Polo', mik: 1, birim: 'adet', fiyat: 400, renkler: [{ ad: 'Siyah', mik: 1 }] }], tutar: 400 }); save();
  const n = db.satislar.length; portalOnay(88001); return n; });
await onayla(); bk(`c|${CA}|TL`, K(400));
const p11 = await p.evaluate((n) => db.satislar.slice(n).map(s => ({ kaynak: s.kaynak, pb: s.pb, cariPB: s.cariPB })), s11);
await defter('U11 portal siparişi onaylandı → TL satış, muhasebe modelinde işaretli (cariPB TL), cari TL +400', p11.length === 1 && p11[0].cariPB === 'TL' && p11[0].kaynak === 'portal');
// ================= U12 döviz bozdurma =================
await p.evaluate(() => { formTransfer(9102); $('tr-from').value = '9102'; $('tr-to').value = '9101'; try { trGuncelle(); } catch (e) {} $('tr-t').value = '100'; if ($('tr-kur')) $('tr-kur').value = ''; kaydetTransfer(); }); const t12 = await sonToast();
await defter('U12a USD kasadan TL kasaya kur GİRİLMEDEN aktarma → engellendi', /kur/i.test(t12));
await p.evaluate(() => { formTransfer(9102); $('tr-from').value = '9102'; $('tr-to').value = '9101'; try { trGuncelle(); } catch (e) {} $('tr-t').value = '100'; if ($('tr-kur')) { $('tr-kur').value = '40.5'; $('tr-kur').dispatchEvent(new Event('input')); } kaydetTransfer(); });
bk(`h|${HU}`, -K(100)); bk(`h|${HT}`, K(4050));
const hr12 = await p.evaluate(() => db.hareketler.filter(h => h.tur === 'Döviz Bozdurma').slice(-2).map(h => ({ hid: h.hesapId, yon: h.yon, tutar: h.tutar, pb: h.pb, kur: h.kur, kurYon: h.kurYon })));
await defter('U12b döviz bozdurma 100 USD → 4 050 TL (1 USD = 40,5): iki kasa hareketi, kur ve yönüyle', hr12.length === 2 && hr12.some(h => h.hid === HU && h.yon === 'out' && h.tutar === 100) && hr12.some(h => h.hid === HT && h.yon === 'in' && h.tutar === 4050) && hr12.every(h => h.kur === 40.5 && h.kurYon === 'TL/USD'));
// ================= U13 cari para birimi mahsubu =================
const sCB = await durum();
await p.evaluate(() => { cariMahsupForm(9502); $('cm-kaynak').value = 'USD'; $('cm-hedef').value = 'TL'; $('cm-t').value = '10'; $('cm-kur').value = '40'; cariMahsupKaydet(9502); }); await onayla();
const h13 = await p.evaluate(() => db.hareketler.filter(h => h.tip === 'mahsup').slice(-1)[0]);
/* Dolar Müşteri'nin USD alacağından 10 USD, TL borcuna (yoksa TL alacak olur) 400 TL olarak aktarılır: USD +10, TL −400 */
bk(`c|${CB}|USD`, K(10)); bk(`c|${CB}|TL`, -K(400));
await defter('U13 cari para birimi mahsubu (yönetici, açık kur): USD hesabından 10 USD ↔ TL hesabına 400 TL; mahsup hareketi kur / yön / iki tutarla, kasa değişmedi',
  !!h13 && h13.sema === 2 && h13.pb === 'USD' && h13.tutar === 10 && h13.cariPB === 'TL' && h13.cariTutar === 400 && h13.kurYon === 'TL/USD' && sCB.h[HT] === (await durum()).h[HT]);
// ================= U14 portföydeki çekin carisi / tutarı DÜZENLENİR =================
const ck14 = await p.evaluate((TE) => { cekTab = 'verilen'; cekForm(); ckCariId = TE; $('ck-cari-in').value = 'Euro Tedarikçi'; $('ck-tut').value = '1000'; if ($('ck-pb')) $('ck-pb').value = 'TL'; $('ck-vade').value = new Date(Date.now() + 864e5 * 30).toISOString().slice(0, 10); if ($('ck-isle')) $('ck-isle').checked = true;
  const once = new Set(db.cekler.map(c => c.id)); kaydetCek(0); return (db.cekler.find(c => !once.has(c.id)) || {}).id; }, TE);
bk(`c|${TE}|TL`, -K(1000));
await defter('U14a 1 000 TL verilen çek Euro Tedarikçi\'ye (cariye işle) → TL borç −1 000', !!ck14);
await p.evaluate(([id, TU]) => { cekForm(id); ckCariId = TU; $('ck-cari-in').value = 'Dolar Tedarikçi'; $('ck-tut').value = '1200'; kaydetCek(id); }, [ck14, TU]); await onayla();
bk(`c|${TE}|TL`, K(1000)); bk(`c|${TU}|TL`, -K(1200));
const c14 = await p.evaluate((id) => { const c = db.cekler.find(x => x.id === id); return { pb: c.pb || 'TL', tutar: c.tutar, cariId: c.cariId, cariPB: c.cariPB, cariTutar: c.cariTutar }; }, ck14);
await defter('U14b çek USD carili tedarikçiye 1 200 TL olarak düzenlendi → eski cariye 1 000 TL geri, yeni carinin TL bakiyesi −1 200; USD bakiyesine bugünkü kurla ÇEVRİLMEDİ',
  c14.pb === 'TL' && c14.tutar === 1200 && c14.cariId === TU && c14.cariPB === 'TL' && c14.cariTutar === 1200);
await p.evaluate((id) => { cekSil(id); }, ck14); await onayla(); bk(`c|${TU}|TL`, K(1200));
await defter('U14c düzenlenen çek iptal edildi → yeni carinin TL bakiyesine 1 200 geri (kayıttaki para birimi ve tutarla)');
// ================= U15 gün sonu kasa sayımı: her para birimi kendi kanalında =================
const gs = () => p.evaluate(() => { const k = gunSonuHesap(gunGun0(Date.now()), 'hepsi').kn; return { TL: Math.round(k.nakitTL * 100), USD: Math.round(k.nakitUSD * 100), EUR: Math.round(k.nakitEUR * 100) }; });
const g0 = await gs();
await p.evaluate(() => { formOdeme(9502); const set = (id, v) => { const el = $(id); if (el) { el.value = String(v); el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); } };
  set('o-tur', 'Nakit'); set('o-hesap', 9102); set('o-borcpb', 'USD'); set('o-t', 7); kaydetOdeme(9502); }); await onayla(); bk(`c|${CB}|USD`, -K(7)); bk(`h|${HU}`, K(7));
await p.evaluate(() => { kasaHareket(9102, 'out', 3, 'Gider', 'U15 USD gider'); save(); }); bk(`h|${HU}`, -K(3));
await p.evaluate(() => { formTransfer(9102); $('tr-from').value = '9102'; $('tr-to').value = '9101'; trGuncelle(); $('tr-t').value = '2'; $('tr-kur').value = '40'; trGuncelle(); kaydetTransfer(); }); bk(`h|${HU}`, -K(2)); bk(`h|${HT}`, K(80));
const g1 = await gs();
await defter('U15 gün sonu (tüm lokasyonlar): 7 USD nakit tahsilat, 3 USD gider, 2 USD → 80 TL bozdurma → beklenen USD nakit +2 USD, TL nakit +80 TL (USD tutarlar TL nakde KARIŞMADI)',
  g1.USD - g0.USD === K(2) && g1.TL - g0.TL === K(80) && g1.EUR === g0.EUR);
// ================= U16 müşteriye giden ekstre metni dövizli bakiyeyi kendi para biriminde gösterir =================
{ const m = await p.evaluate(() => ({ t: ekstreMetin(9502), usd: cari(9502).bakiyeUSD }));
  T('U16 WhatsApp ekstre metni: Dolar Müşteri\'nin USD bakiyesi USD olarak yazıldı (TL\'ye çevrilmedi, atlanmadı)', /USD bakiye: \$/.test(m.t) && Math.abs(m.usd) >= 0.005, m); }
T('Z sayfa hatası yok', HATA.length === 0, HATA);
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
