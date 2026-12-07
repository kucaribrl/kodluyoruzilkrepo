// Test 72 — v207 BULUT KAYIT BOYUTU: eski bulut düzeninde her alan (stok/cari/kasa/satis/cek/uretim/ayar/yonetim) TEK Firestore belgesi; sınır 1.048.576 bayt.
// GERÇEK index.html; dış ağ KAPALI; Firebase yok (bulut yazımı bellek içi sahte nesneyle yakalanır). Sentetik veri.
//  B1–B3 boyut Firebase'in depolama kuralıyla: metin = UTF-8 bayt + 1, sayı 8, mantıksal / boş 1, eşleme = anahtar + değer, dizi = değerler; belge = yol + 16 + alanlar + 32
//  B4 Türkçe ağırlıklı veride uyarı KARAKTER sayısına değil BAYTA göre çıkar (eski ölçüm sınırı geç fark ediyordu)
//  B5–B8 ölçüm ekranı: her alan yüzde + renk, en büyük parçalar, gömülü fotoğraf; yalnız ölçer (veri / depolar / bulut değişmez); Ayarlar'da giriş satırı
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 600) : '')); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]);
  if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });
const HATA = [], disari = [];
const ctx = await br.newContext({ serviceWorkers: 'block' });
await ctx.route('**/*', r => { const h = new URL(r.request().url()).hostname; if (h === 'localhost') return r.continue(); disari.push(h); return r.abort(); });
const p = await ctx.newPage(); p.on('pageerror', e => HATA.push(e.message));
await p.goto(`http://localhost:${srv.address().port}/`);
await p.waitForFunction(() => typeof db !== 'undefined' && window.kurtarmaDurumu && window.kurtarmaDurumu.durum === 'tamam' && typeof bulutBoyutEkrani === 'function');

// ===== B1–B3 hesap kuralı =====
const h = await p.evaluate(() => ({
  a: _fsMetin('a'), s: _fsMetin('ş'), euro: _fsMetin('€'), emoji: _fsMetin('😀'), bos: _fsMetin(''),
  deger: _fsDeger({ a: 1, b: 'x', c: [true, null], d: { e: 'ş' } }),
  yol: _fsBelge('satis', {}), yolIc: _fsBelge('satis', { k: 'v' }) }));
T('B1 metin = UTF-8 bayt + 1 (a=2, ş=3, €=4, emoji=5, boş=1)', h.a === 2 && h.s === 3 && h.euro === 4 && h.emoji === 5 && h.bos === 1, h);
/* a:1 → 2+8 · b:'x' → 2+2 · c:[true,null] → 2+1+1 · d:{e:'ş'} → 2+(2+3) = 25 */
T('B2 sayı 8, mantıksal/boş 1, eşleme anahtar+değer, dizi değerler toplamı (örnek = 25 bayt)', h.deger === 25, h.deger);
/* yol: isletme(8)+iqbasics(9)+veri(5)+satis(6)+16 = 44; boş belge 44+32 = 76; {k:'v'} +4 */
T('B3 belge = yol adı (+16) + alanlar + 32 (boş satis belgesi 76 bayt)', h.yol === 76 && h.yolIc === 80, h);

// ===== B4 Türkçe ağırlıklı veride uyarı bayta göre =====
const b4 = await p.evaluate(async () => {
  const yaz = []; window.canliRef = (d) => ({ set: (v) => { yaz.push(d); return Promise.resolve(); } });
  window.canliRol = () => 'admin'; db.ornek = false; canliAcik = true; _canliGolge = {}; window._boyutUyari = {};
  const not = 'şğıüöçŞĞİÜÖÇ'.repeat(40); /* 480 karakter, ~960 bayt */
  db.satislar = []; for (let i = 0; i < 1500; i++) db.satislar.push({ id: 'b4-' + i, tarih: 1, tutar: 1, not, _m: 1 });
  const data = canliAl(db, 'satis'), karakter = JSON.stringify(data).length, bayt = _fsBelge('satis', data);
  $('toast').textContent = ''; await canliYazHemen(['satis']); const t = $('toast').textContent; canliAcik = false;
  return { karakter, bayt, t, yazildi: yaz.includes('satis') }; });
T('B4 Türkçe metinde karakter sayısı eşiğin ALTINDA, bayt ÜSTÜNDE → uyarı yine çıkar (bayta göre)', b4.karakter < 900000 && b4.bayt > 900000 && /yaklaşıyor/.test(b4.t) && b4.yazildi, b4);

// ===== B5–B8 ölçüm ekranı =====
const disariOnce = disari.length;
const b5 = await p.evaluate(() => { const lsOnce = localStorage.getItem('oztekstil_v2'), once = JSON.stringify(db);
  bulutBoyutEkrani(); const ov = document.getElementById('ov'), metin = ov.innerText;
  return { acik: ov.classList.contains('show'), baslik: document.getElementById('mT').textContent, metin, dbAyni: JSON.stringify(db) === once, lsAyni: localStorage.getItem('oztekstil_v2') === lsOnce }; });
T('B5 ekran açılır; her alan yüzdeyle listelenir; ~%90 dolu satış dosyası KRİTİK gösterilir ve en büyük parça "Satışlar (1500 kayıt)"', b5.acik && /Bulut Kayıt Boyutu/.test(b5.baslik) && /KRİTİK/.test(b5.metin) && /Satışlar ve siparişler/.test(b5.metin) && /Stok/.test(b5.metin) && /Kasa/.test(b5.metin) && /Satışlar [\d.,]+ KB \(1500 kayıt\)/.test(b5.metin), b5.metin.slice(0, 500));
T('B6 ekran yalnız ölçer: bellek ve yerel kayıt değişmez, dışarıya istek yok', b5.dbAyni && b5.lsAyni && disari.length === disariOnce, { db: b5.dbAyni, ls: b5.lsAyni, yeni: disari.slice(disariOnce) });
const b7 = await p.evaluate(() => { closeM(); db.satislar = []; const u = db.urunler[0]; u.foto = 'data:image/jpeg;base64,' + 'A'.repeat(20000);
  bulutBoyutEkrani(); return document.getElementById('ov').innerText; });
T('B7 gömülü fotoğraf (base64) bulunur ve Firebase deposuna taşıma önerilir; küçük veride "Güvenli"', /1 fotoğraf gömülü/.test(b7) && /Fotoğraf Depolama/.test(b7) && /Güvenli/.test(b7), b7.slice(0, 400));
const b8 = await p.evaluate(() => { closeM(); go('ayarlar'); const a = document.getElementById('app').innerText; return /Bulut Kayıt Boyutu/.test(a); }).catch(e => 'HATA ' + e.message);
T('B8 Ayarlar → Veri Güvenliği altında "Bulut Kayıt Boyutu" satırı var', b8 === true, b8);
T('B9 sayfa hatası yok', HATA.length === 0, HATA.slice(0, 5));

await br.close(); srv.close();
console.log(`\n${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
