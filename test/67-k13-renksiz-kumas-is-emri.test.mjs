// Test 67 — v197 K13 RENKSİZ KUMAŞ VE İŞ EMRİ KUMAŞ DÜŞÜMÜ. GERÇEK index.html, yerel (bulut yok).
// Staging'de bulunan hata (v196): renksiz kumaşa yapılan alım, parti takibi için "—" adlı renk satırına yazılıyor ve kart "renkli" görünüyordu; iş emri
// "Siyah" kumaşı arıyor, bulamıyor, 10 kg yerine 0 kg düşüyor ve gereksiz kumaş alım siparişi açıyordu.
// A1 renksiz kumaşa alım → "—" satırı (staging ile aynı) · A2 iş emri ihtiyacı "—" satırından düşer, alım siparişi AÇILMAZ · A3 kesim eksik gelince
// (36 / 40 parça) mutabaka yalnız fazlayı iade eder (bütün kumaş geri dönmez) · A4 iş emri iptali düşülen kumaşı geri verir · B1 gerçek renkli kumaşta
// renk varsa o renkten düşer · B2 renk yoksa düşülmez, alım siparişi açılır (eski davranış) · C1 karışık kartta (gerçek renk + "—") "—"dan düşülmez · C2 karışık kartta "—" açıkça seçilirse mutabaka iki kez düşmez.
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

const P = 9301, K1 = 7301, K2 = 7302, K3 = 7303;
const RID = { s: 'r_67670000-0000-4000-8000-000000000001', l: 'r_67670000-0000-4000-8000-000000000002' };
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  d.lokasyonlar = [{ id: 'D-ana', ad: 'Ana Depo', tip: 'depo' }, { id: 'D-mamul', ad: 'Mamul Depo', tip: 'depo' }];
  d.personelMod = false; d.rol = 'patron'; d.kurUSD = 40; d.kurEUR = 45; d.kurTarih = Date.now(); d.ornek = false; d._tomb = {}; d.pin = '';
  d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000, ms: 1000, h: 7400, ie: 1000, sp: 1000 };
  d.urunler = [{ id: P, ad: 'Deneme Gömlek', kod: 'DG', birim: 'seri', seri: 4, bedenler: ['S', 'M', 'L', 'XL'].map(b => ({ beden: b, adet: 1 })), satis: 100, alis: 50, pb: 'TL',
    renkler: [{ ad: 'Siyah', hex: '#111', rid: RID.s, barkod: '2990067000001', stok: 0, loklar: {} }, { ad: 'Lacivert', hex: '#123', rid: RID.l, barkod: '2990067000002', stok: 0, loklar: {} }], loklar: {}, stok: 0, _m: 1 }];
  d.hammadde = [{ id: K1, ad: 'Deneme Penye Kumaş', kat: 'Kumaş', birim: 'kg', stok: 200, alis: 100, pb: 'TL' },                  /* renksiz (staging ile aynı) */
    { id: K2, ad: 'Renkli Kumaş', kat: 'Kumaş', birim: 'kg', stok: 30, alis: 100, pb: 'TL', renkler: [{ ad: 'Siyah', stok: 30, top: 0 }] },
    { id: K3, ad: 'Karışık Kumaş', kat: 'Kumaş', birim: 'kg', stok: 55, alis: 100, pb: 'TL', renkler: [{ ad: 'Siyah', stok: 5, top: 0 }, { ad: '—', stok: 50, top: 0 }] }];
  d.cariler = [{ id: 9101, ad: 'Deneme Kumaşçı', tip: 'tedarikci', bakiye: 0 }, { id: 9102, ad: 'Deneme Kesimci', tip: 'fason', bakiye: 0 }];
  d.hesaplar = [{ id: 9201, ad: 'Kasa', tur: 'nakit', lokId: 'D-ana', bakiye: 0 }];
  return JSON.stringify(d); }
const p = await ctx.newPage(); const HATA = []; p.on('pageerror', e => HATA.push(e.message));
{ const h = await ctx.newPage(); await h.goto(U + '/hazirla'); await h.evaluate(([K, v]) => { localStorage.clear(); localStorage.setItem(K, v); localStorage.setItem('iq_aktifLok', 'D-ana'); }, [KEY, veri()]); await h.close(); }
await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof kaydetIsEmri === 'function', null, { timeout: 20000 });
await p.evaluate(() => { bulutKul = { rol: 'admin', ad: 'K13 yönetici', uid: 'x' }; db.personelMod = false; setAktifLok('D-ana'); });
const onayla = async () => { await bekle(150); for (let i = 0; i < 4; i++) { if (await p.locator('#cov.show').count()) { await p.click('#cYes'); await bekle(200); continue; }
  if (await p.locator('#kk-txt').count() && await p.locator('#kk-txt').isVisible()) { await p.fill('#kk-txt', 'SİL'); await p.evaluate(() => kritikOnayla()); await bekle(250); continue; } break; } };
const kart = (k) => p.evaluate((k) => { const h = db.hammadde.find(x => x.id === k); return { stok: +h.stok, renk: Object.fromEntries((h.renkler || []).map(r => [r.ad, +r.stok])) }; }, k);
const msSay = () => p.evaluate(() => (db.malSiparis || []).length);
/* iş emri: Gömlek <renk> <seri> seri × 4 parça, kumaş 250 g / parça, kesim Deneme Kesimci 2 TL */
const isEmri = (k, renk, seri) => p.evaluate(([U, k, renk, seri]) => { const once = new Set(db.isemirleri.map(i => i.id)); formIsEmri(); $('ie-ad').value = 'Deneme Gömlek'; ieUrunId = U; $('ie-birim').value = 'seri';
  ieKumasSecId(k); ieRenk = [{ ad: renk, adet: seri }]; if ($('ie-seriadet')) $('ie-seriadet').value = '4'; $('ie-kumas-tuk').value = '250'; $('dk-kesim-fas').value = 'Deneme Kesimci'; $('dk-kesim-uc').value = '2';
  kaydetIsEmri(); try { closeM(); } catch (e) {} const i = db.isemirleri.find(x => !once.has(x.id)); return i ? { id: i.id, dusen: i.kumasDusenToplam, renk: i.kumasDusenRenk } : null; }, [P, k, renk, seri]);

// A1 — renksiz kumaşa 50 kg alım (sipariş + teslim; kumaşta parti kodu otomatik)
await p.evaluate(() => { malSipForm(0); $('ms-kat').value = 'Kumaş'; try { $('ms-kat').dispatchEvent(new Event('change')); } catch (e) {} $('ms-birim').value = 'kg'; $('ms-ad').value = 'Deneme Penye Kumaş'; $('ms-ted').value = 'Deneme Kumaşçı';
  $('ms-fiyat').value = '120'; if ($('ms-pb')) $('ms-pb').value = 'TL'; msSatir = [{ renk: '', kod: '', miktar: 50 }]; kaydetMalSip(0); }); await onayla();
{ const id = await p.evaluate(() => db.malSiparis.slice(-1)[0].id);
  await p.evaluate((id) => { malSipTeslim(id); mtSatir.forEach(g => g.rows.forEach(r => { r.mik = 50; })); kaydetMalSipTeslim(id); try { closeM(); } catch (e) {} }, id); await onayla(); }
{ const k = await kart(K1);
  T('A1 renksiz kumaşa alım: stok 200 → 250 ve kart yalnız "—" satırıyla (parti takibi) renkli göründü — staging\'deki durum', k.stok === 250 && Object.keys(k.renk).join() === '—' && k.renk['—'] === 250, k); }

// A2 — iş emri Siyah 10 seri (40 parça × 250 g = 10 kg)
const ms0 = await msSay(); const IE1 = await isEmri(K1, 'Siyah', 10); await onayla();
{ const k = await kart(K1), ms = await msSay() - ms0;
  T('A2 iş emri 10 kg kumaşı "—" satırından düştü (250 → 240); düşen renk kaydı "—"', !!IE1 && k.renk['—'] === 240 && k.stok === 240 && IE1.dusen === 10 && IE1.renk && IE1.renk['—'] === 10, { IE1, k });
  T('A2 gereksiz kumaş alım siparişi AÇILMADI', ms === 0, { ms }); }

// A3 — kesim 36 parça geldi (4 eksik) → tamamla + stokla → mutabaka yalnız 1 kg iade eder
await p.evaluate((id) => { durakTeslimAl(id, 0); $('t-adet').value = '36'; if ($('t-defo')) $('t-defo').value = '0'; durakTeslimKaydet(id, 0); try { closeM(); } catch (e) {} }, IE1.id); await onayla();
await p.evaluate((id) => isEmriTamamla(id), IE1.id); await onayla();
await p.evaluate((id) => { isEmriTamamlaGoster(id); document.querySelectorAll('#mB .syrow input[id^="ta-"]').forEach(el => { el.value = el.getAttribute('data-ad') === 'Siyah' ? '9' : '0'; }); if ($('ta-lok')) $('ta-lok').value = 'D-mamul'; isEmriStokla(id); try { closeM(); } catch (e) {} }, IE1.id); await onayla();
{ const k = await kart(K1), ie = await p.evaluate((id) => { const i = db.isemirleri.find(x => x.id === id); return i && { durum: i.durum, mut: i.kumasMutabaka }; }, IE1.id);
  T('A3 kesim 36 / 40 parça: mutabaka yalnız fazla düşen 1 kg\'ı iade etti (240 → 241; bütün kumaş geri dönmedi); iş emri tamam', ie && ie.durum === 'tamam' && k.renk['—'] === 241, { k, ie }); }

// A4 — ikinci iş emri (2 seri = 2 kg) açılıp İPTAL edilir → kumaş geri
const IE2 = await isEmri(K1, 'Siyah', 2); await onayla();
const kA4 = await kart(K1);
await p.evaluate((id) => isEmriIptal(id), IE2.id); await onayla();
{ const k = await kart(K1);
  T('A4 iş emri iptali "—" satırından düşülen 2 kg\'ı geri verdi (241 → 239 → 241)', kA4.renk['—'] === 239 && k.renk['—'] === 241, { once: kA4, sonra: k }); }

// B — gerçek renkli kumaş: Siyah varsa ondan düşer; Lacivert yoksa düşülmez, alım açılır
{ const IE3 = await isEmri(K2, 'Siyah', 2); await onayla(); const k = await kart(K2);
  T('B1 renkli kumaşta Siyah 30 → 28 (eski davranış)', !!IE3 && k.renk.Siyah === 28 && IE3.renk && IE3.renk.Siyah === 2, { IE3, k }); }
{ const ms1 = await msSay(); const IE4 = await isEmri(K2, 'Lacivert', 2); await onayla(); const k = await kart(K2);
  T('B2 renkli kumaşta Lacivert yok: kumaş DÜŞÜLMEDİ, kumaş alım siparişi açıldı (eski davranış)', !!IE4 && k.renk.Siyah === 28 && !IE4.dusen && (await msSay()) - ms1 === 1, { IE4, k }); }

// C — karışık kart (Siyah 5 + "—" 50): Lacivert iş emri "—"dan DÜŞMEZ
{ const ms1 = await msSay(); const IE5 = await isEmri(K3, 'Lacivert', 2); await onayla(); const k = await kart(K3);
  T('C1 karışık kartta (gerçek renk + "—") başka rengin ihtiyacı "—" satırından düşülmedi; alım açıldı', !!IE5 && k.renk['—'] === 50 && k.renk.Siyah === 5 && (await msSay()) - ms1 === 1, { IE5, k }); }

// C2 — karışık kartta kullanıcı "—" rengini AÇIKÇA seçer (Siyah 1 seri + "—" 2 seri) → tam kesim → mutabaka hiçbir rengi iki kez düşmez
{ const id = await p.evaluate(([U, k]) => { const once = new Set(db.isemirleri.map(i => i.id)); formIsEmri(); $('ie-ad').value = 'Deneme Gömlek'; ieUrunId = U; $('ie-birim').value = 'seri';
    ieKumasSecId(k); ieRenk = [{ ad: 'Siyah', adet: 1 }, { ad: '—', adet: 2 }]; if ($('ie-seriadet')) $('ie-seriadet').value = '4'; $('ie-kumas-tuk').value = '250'; $('dk-kesim-fas').value = 'Deneme Kesimci'; $('dk-kesim-uc').value = '2';
    kaydetIsEmri(); try { closeM(); } catch (e) {} const i = db.isemirleri.find(x => !once.has(x.id)); return i ? i.id : null; }, [P, K3]); await onayla();
  const k0 = await kart(K3);
  await p.evaluate((id) => { durakTeslimAl(id, 0); durakTeslimKaydet(id, 0); try { closeM(); } catch (e) {} }, id); await onayla(); /* renk kutuları kalan miktarla dolu gelir → tam kesim */
  await p.evaluate((id) => isEmriTamamla(id), id); await onayla();
  await p.evaluate((id) => { isEmriTamamlaGoster(id); document.querySelectorAll('#mB .syrow input[id^="ta-"]').forEach(el => { el.value = el.getAttribute('data-ad') === 'Siyah' ? '1' : '0'; }); if ($('ta-lok')) $('ta-lok').value = 'D-mamul'; isEmriStokla(id); try { closeM(); } catch (e) {} }, id); await onayla();
  const k = await kart(K3), ie = await p.evaluate((id) => { const i = db.isemirleri.find(x => x.id === id); return i && { durum: i.durum, dus: i.kumasDusenRenk, tire: i.kumasTireRenk || null, kes: (i.duraklar[0] || {}).renkGelen }; }, id);
  T('C2 karışık kartta açıkça seçilen "—": açılışta Siyah 5 → 4, "—" 50 → 48; tam kesimde mutabaka iki kez DÜŞMEDİ (Siyah 4, "—" 48)', k0.renk.Siyah === 4 && k0.renk['—'] === 48 && ie && ie.durum === 'tamam' && !ie.tire && k.renk.Siyah === 4 && k.renk['—'] === 48, { k0, k, ie }); }

// D (v235) — stokta OLMAYAN renk için iş emri açılır → kumaş alım siparişi otomatik açılır; kumaş gelince iş emrine DÜŞÜLÜR (eskiden stokta kalıyordu); iptal geri verir
{ const K9 = 7309; await p.evaluate((K9) => { db.hammadde.push({ id: K9, ad: 'Deneme Lacivert Kumaş', kat: 'Kumaş', birim: 'kg', stok: 0, renkler: [{ ad: 'Lacivert', stok: 0, top: 0 }], kritik: 0, alis: 100, pb: 'TL', foto: '', ted: '' }); save(); }, K9);
  const ie = await isEmri(K9, 'Lacivert', 2); await onayla();
  const ms = await p.evaluate((id) => { const s = db.malSiparis.find(x => x.ieId === id && x.kumasAlim); return s && { id: s.id, satir: s.satirlar.map(l => [l.renk, l.miktar]) }; }, ie && ie.id);
  T('D1 stokta olmayan Lacivert için iş emri: 2 seri × 4 × 0,25 = 2 kg kumaş alım siparişi açıldı, stoktan düşülen yok', !!ie && !!ms && ms.satir.length === 1 && ms.satir[0][0] === 'Lacivert' && Math.abs(ms.satir[0][1] - 2) < 1e-9 && !ie.dusen, { ie, ms });
  await p.evaluate((id) => { malSipTeslim(id); mtSatir.forEach(g => g.rows.forEach(r => { r.mik = 2; })); kaydetMalSipTeslim(id); try { closeM(); } catch (e) {} }, ms.id); await onayla();
  const k1 = await kart(K9), i1 = await p.evaluate((id) => { const i = db.isemirleri.find(x => x.id === id); return { kid: i.kumasId, dus: i.kumasDusenRenk, top: i.kumasDusenToplam }; }, ie.id);
  T('D2 2 kg kumaş geldi → iş emrine düşüldü: Lacivert stok 0 (eskiden 2 kg stokta kalıyordu), iş emrinde Lacivert 2 kg düşülmüş', k1.renk.Lacivert === 0 && i1.kid === K9 && i1.dus && i1.dus.Lacivert === 2 && i1.top === 2, { k1, i1 });
  await p.evaluate((id) => isEmriIptal(id), ie.id); await onayla();
  const k2 = await kart(K9);
  T('D3 iş emri iptal edilince düşülen 2 kg kumaş stoğa geri döndü', k2.renk.Lacivert === 2, k2); }

T('Z sayfa hatası yok', HATA.length === 0, HATA.slice(0, 5));
await br.close(); srv.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
