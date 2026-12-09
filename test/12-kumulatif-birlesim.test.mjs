// K5 (v209): iki cihaz aynı cari / kasa / ürün stoğunu değiştirince para / stok hareketi kaybolmamalı.
// Eskiden bunu 8 belgeli senkronun üç yönlü "kümülatif birleşimi" (KUMULATIF, db._sb taban) yapıyordu; v209'da eski senkronla birlikte
// KALDIRILDI. Bulut 2'de bu alanlar kayıt belgesine yazılmaz, sunucuda ayrı ÖZET / STOK belgelerinde FARK olarak toplanır
// (iki cihazlı davranış: test 41–47 ve emülatör 40e E4). Bu test kapsamın eksiksiz devrini ve eski kalıntıların temizlendiğini denetler.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x ? ' — ' + JSON.stringify(x).slice(0, 240) : '')); } };

// 1) Eski kümülatif alanların HEPSİ Bulut 2'de fark olarak toplanan alan
const C = await import(pathToFileURL(path.join(ROOT, 'js/bulut2/cekirdek.mjs')).href);
const ESKI = { cariler: ['bakiye', 'bakiyeUSD', 'bakiyeEUR', 'kesikToplam'], hesaplar: ['bakiye'] };
const eksik = []; for (const L in ESKI) for (const f of ESKI[L]) if (!(C.OZET_ALAN[L] && C.OZET_ALAN[L][f])) eksik.push(L + '.' + f);
T('K1 cari (TL / USD / EUR / kesik) ve kasa bakiyesi Bulut 2 özet alanı (fark olarak toplanır)', eksik.length === 0, eksik);
T('K2 ürün ve malzeme stoğu Bulut 2 stok listesinde (renk / lokasyon bazında fark olarak toplanır)', !!(C.STOK_LISTE.urunler && C.STOK_LISTE.hammadde), C.STOK_LISTE);

// 2) Uygulama: eski birleştirme kodu yok, eski taban (db._sb) açılışta atılır, yerel kurtarma birleşimi bakiyeleri TOPLAMAZ
const srv = http.createServer((req, res) => {
  if (req.url.includes('sw.js')) { res.writeHead(404); return res.end(); }
  const p = path.join(ROOT, req.url.split('?')[0] === '/' ? 'index.html' : req.url.split('?')[0]);
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': p.endsWith('.html') ? 'text/html' : (p.endsWith('.js') || p.endsWith('.mjs')) ? 'text/javascript' : 'application/octet-stream' }); res.end(d); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });
const ctx = await br.newContext(); const page = await ctx.newPage();
const errs = []; page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
await ctx.route('**/*', r => /^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(r.request().url()) ? r.continue() : r.abort());
const URL0 = `http://localhost:${srv.address().port}/`;
const ac = async () => { await page.goto(URL0); await page.waitForFunction(() => typeof db !== 'undefined' && document.getElementById('app')); };
const ev = (fn, a) => page.evaluate(fn, a);
await ac();

const yok = await ev(() => ['canliDomenUygula', 'canliAl', 'canliSatisUzlas', 'canliYazHemen', '_recMerge', '_sbAl', '_sbGuncelle', '_kumulatifBirlestir', '_kumulatifBildir', '_lokMerge', 'KUMULATIF']
  .filter(f => { try { return typeof eval(f) !== 'undefined'; } catch (e) { return false; } }));
T('K3 eski birleştirme kodu uygulamada yok (canliDomenUygula, _recMerge, KUMULATIF …)', yok.length === 0, yok);

await ev(() => { db.ornek = false; db._sb = { cariler: { 1: { bakiye: 5 } } }; save(); });
const lsOnce = await ev(() => /"_sb"/.test(localStorage.getItem(KEY) || ''));
await ac(); await page.waitForTimeout(300);
const sonra = await ev(() => { const bellek = db._sb === undefined; save(); return { bellek, ls: /"_sb"/.test(localStorage.getItem(KEY) || '') }; });
T('K4 eski taban (db._sb) açılışta bellekten atılır, ilk kayıtta kalıcı depodan da silinir', lsOnce && sonra.bellek && !sonra.ls, { lsOnce, sonra });

const kb = await ev(() => { const a = { cariler: [{ id: 7, ad: 'A', bakiye: 120, _m: 200 }], hesaplar: [{ id: 3, ad: 'K', bakiye: 50, _m: 100 }], _sb: { cariler: { 7: { bakiye: 100 } } }, seq: { s: 4 } };
  const b = { cariler: [{ id: 7, ad: 'A', bakiye: 70, _m: 150 }], hesaplar: [{ id: 3, ad: 'K', bakiye: 80, _m: 300 }], _sb: { cariler: { 7: { bakiye: 100 } } }, seq: { s: 6 } };
  const t = _kBirlestir([a, b]); return { c: t.cariler[0].bakiye, h: t.hesaplar[0].bakiye, sb: t._sb === undefined, seq: t.seq.s }; });
T('K5 yerel kurtarma birleşimi (aynı cihazın iki kopyası) toplamaz: daha yeni kayıt kazanır (cari 120, kasa 80), eski taban taşınmaz, sayaç en büyüğü', kb.c === 120 && kb.h === 80 && kb.sb && kb.seq === 6, kb);

T('K6 sayfa hatası yok', errs.length === 0, errs);
await br.close(); srv.close();
console.log(`\nSONUÇ: ${ok} ok, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
