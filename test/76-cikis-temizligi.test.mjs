// v214 — Çıkışta cihaz temizliği (Güvenli Çıkış / personel "Çıkış yap ve temizle"):
//  A) her şey buluta geçmişse: uygulama verisi, yerel yedekler, Bulut 2 defteri (taban / günlük / kuyruk / son), gün sonu önbelleği ve taslakları,
//     IndexedDB güvence + kurtarma kopyaları silinir; cihaz ayarları (cihaz no, aktif mağaza, bulut mimarisi) ve kurtarma nesli kalır
//  B) "yine de çık" (buluta geçmemiş bir şey varken): bulut kopyası (taban) yine silinir, ama yerel yedek, gönderilmeyi bekleyen kuyruk ve gün sonu taslakları KALIR
//  C) kesinleşmemiş gün sonu taslağı varken temizlik sormadan yapılmaz
// Gerçek akışın emülatör kanıtı (yeniden girişte örnek veri buluta gitmez): test/emulator/40f F9. Sentetik veri; Firebase yok.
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

const IZ = ['iq_b2_taban', 'iq_b2_gunluk', 'iq_b2_son', 'iq_b2_sonZ', 'iq_b2_kuyruk', 'iq_b2_eskiModel', 'iq_b2_cakisan', 'iq_b2_sunucu', 'iq_b2_sunucuBas', 'iq_yedekler', 'oz_portal_oturum'];
const AYAR = ['iq_cihaz_no', 'iq_aktifLok', 'iq_bulutMimari', 'iq_nesil', 'iq_b2_cihaz'];
const hazirla = () => page.evaluate(async ([IZ, AYAR]) => {
  for (const k of IZ) localStorage.setItem(k, k === 'iq_b2_eskiModel' || k === 'iq_b2_cakisan' ? '[]' : '{"x":1}');
  for (const k of AYAR) if (localStorage.getItem(k) == null) localStorage.setItem(k, '1');
  localStorage.setItem(KEY, JSON.stringify(db)); localStorage.setItem(KEY + '_gsOnbellek', '{"a":1}'); localStorage.setItem(KEY + '_gsTaslak', '{"a":{"a":"a"}}');
  await _kIdbKoy(KEY, '{"x":1}'); await _kIdbKoy('kurtarma_arsiv_1', '{"x":1}'); await _kIdbKoy('yedek_ls_1', '{"x":1}');
}, [IZ, AYAR]);
const durum = () => page.evaluate(async ([IZ, AYAR]) => {
  const kv = await new Promise(r => { const t = _idb.transaction('kv', 'readonly').objectStore('kv').getAllKeys(); t.onsuccess = () => r(t.result.map(String).sort()); t.onerror = () => r(['?']); });
  return { kalan: [KEY, KEY + '_gsOnbellek', KEY + '_gsTaslak', ...IZ].filter(k => localStorage.getItem(k) != null), ayar: AYAR.filter(k => localStorage.getItem(k) != null).length === AYAR.length, kv };
}, [IZ, AYAR]);

// ---- C) gün sonu taslağı varken temizlik sorulur ----
await hazirla();
const c = await page.evaluate(() => ({ bek: _cihazBekleyen() }));
T('C1 kesinleşmemiş gün sonu taslağı "buluta geçmemiş bilgi" sayılır', c.bek.some(x => /gün sonu/.test(x)), c);

// ---- B) "yine de çık": bulut kopyası silinir, kuyruk / yedek / taslak kalır ----
await page.evaluate(async () => { _cihazIzSil(true); await _idbTemizle(true); });
const b = await durum();
T('B1 "yine de çık": uygulama verisi, bulut kopyası (taban / günlük / son) ve gün sonu önbelleği silindi', !b.kalan.some(k => ['oztekstil_v2', 'oztekstil_v2_gsOnbellek', 'iq_b2_taban', 'iq_b2_gunluk', 'iq_b2_son', 'iq_b2_sonZ'].includes(k)), b);
T('B2 "yine de çık": gönderilmeyi bekleyen kuyruk, yerel yedekler, gün sonu taslağı ve yeniden girilecek işlem listeleri KALDI', ['iq_b2_kuyruk', 'iq_yedekler', 'oztekstil_v2_gsTaslak', 'iq_b2_eskiModel', 'iq_b2_cakisan'].every(k => b.kalan.includes(k)), b);
T('B3 "yine de çık": IndexedDB\'den yalnız uygulama verisi silindi (kurtarma kopyaları kaldı)', !b.kv.includes('oztekstil_v2') && b.kv.includes('kurtarma_arsiv_1'), b.kv);

// ---- A) her şey buluttaysa: tam temizlik ----
await hazirla();
await page.evaluate(async () => { _cihazIzSil(false); await _idbTemizle(false); });
const a = await durum();
T('A1 uygulama verisi, yedekler, bulut defteri, kuyruk, gün sonu önbelleği / taslağı ve portal oturumu silindi', a.kalan.length === 0, a.kalan);
T('A2 IndexedDB güvence ve kurtarma kopyaları silindi', a.kv.length === 0, a.kv);
T('A3 cihaz ayarları (cihaz no, aktif mağaza, bulut mimarisi, kurtarma nesli, cihaz kimliği) korundu', a.ayar, a);

// ---- örnek veri günlük yedeklenmez (açılış satırı) ----
T('D1 açılışta örnek (deneme) verinin günlük yedeği alınmıyor (çıkış sonrası boş cihaz yedek listesini doldurmaz)', /if\(!db\.ornek&&\(!_yy\.length/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')));

console.log('pageErrors:', errs.length ? errs : 'none'); if (errs.length) fail++;
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
