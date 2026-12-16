// Test 68 — v200 GÜN SONU KURU (KRİTİK, para): gün sonu farkı TL'ye hangi kurla çevrildi?
// Staging K20 (v198) notu: fark kayıtlı kurla hesaplanıyor ama kayıtta kur ve kurun tarihi SAKLANMIYORDU; geçmiş gün açılınca ekran farkı BUGÜNKÜ kur ve
// BUGÜNKÜ kayıtlarla yeniden hesaplıyordu. GERÇEK index.html, yerel (bulut yok), dış ağ KAPALI (kur servisi yalnız testin verdiği yanıtla açılır).
// Beklenen değerler testin KENDİ defterinden (girilen hareketler × kur) hesaplanır; uygulama fonksiyonu ölçüt olarak kullanılmaz.
//  A canlı ekran: TL / USD / EUR beklenen, kur ve PARA BİRİMİ BAŞINA güncelleme zamanı görünür, kanal kanal ve toplam fark, kayıtta kur + kurZaman {USD, EUR}
//  B ekran açıkken kur arkadan değişirse kayda EKRANDA GÖRÜLEN kur yazılır (gösterilen = kaydedilen); v202: kayıtlı bugün yeniden açılınca DONUK (kayıtlı kur)
//  C eski kur uyarısı PARA BİRİMİ BAŞINA (yalnız eski olan uyarılır); zamanı bilinmeyen kur (v200 öncesi veri: yalnız ortak kurTarih) güncel sayılmaz
//  K kur servisi yalnız doları verirse euronun kuru ve zamanı değişmez (ve tersi: elle yalnız euro); ikinci kaynak euroyu tamamlar
//  M v201: zaman kur DEĞERİNE bağlı damgadır (db.kurDamgaUSD / EUR = {v, t}); eski sürüm cihaz farklı değer yazar / aynı değeri yazar / değer eski hâline döner /
//    damga silinir / iki cihazın yazımı karışır → gösterilen zaman, ekrandaki değerin gerçekten doğrulandığı andan asla daha yeni değildir; uyuşmazsa "bilinmiyor"
//  D kur yenileme BAŞARISIZ → açık mesaj, sayım korunur, kur değişmez, kaydetme engellenmez
//  E kur yenileme BAŞARILI → yeni kurla yeniden çizim, sayım korunur, kayıtta yeni kur
//  (v202: bugünün kaydı da donuk; kur senaryoları her biri temiz gün üzerinde — gerekçeli değişiklik ve geçmiş test 70'te)
//  F geçmiş gün DONUK (kaydı olmayan geçmiş güne geç kayıt gerekçe ister): sonradan eklenen (geriye tarihli) işlem ve bugünkü kur kaydı değiştirmez; düzenleme / kaydetme yok; kayıt bit bit aynı kalır
//  G eski kayıtlar (v170–v199: kursuz; v170 öncesi: yalnız nakit ₺) değiştirilmeden açılır, kur tahmin edilmez, kayıtlı fark korunur
//  H TL kanalları kurdan bağımsız
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 1200) : '')); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]);
  if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0);
await new Promise(r => srv.once('listening', r));
const br = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) });
const ctx = await br.newContext({ serviceWorkers: 'block' });
await ctx.route('**/*', r => new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort());   /* kur servisi dahil dış ağ KAPALI */
const p = await ctx.newPage(); const HATA = []; p.on('pageerror', e => HATA.push(e.message));
await p.goto(`http://localhost:${srv.address().port}/`);
await p.waitForFunction(() => typeof db !== 'undefined' && document.getElementById('app') && typeof gunSonuAc === 'function');
const ev = (fn, a) => p.evaluate(fn, a);
const bekle = ms => p.waitForTimeout(ms);
await ev(() => bosBaslat()); await bekle(150); await ev(() => document.getElementById('cYes').click()); await bekle(250);
/* test yardımcısı: pb'nin ŞU ANKİ kur değerine t anında doğrulanmış damga koyar (t yoksa damgayı siler) — uygulama verisinin kendisi, kısayol değil */
/* v202: bugünün kaydı DONUK (değişiklik yalnız gerekçeyle) → kur senaryoları her biri TEMİZ bir gün üzerinde çalışır: test, bugünün kaydını kaldırır (uygulama kaydı silmez) */
await ev(() => { window.__temizGun = () => { db.gunSonu = db.gunSonu.filter(x => !(x.tip !== 'kapanis' && x.gun === gunGun0(Date.now()))); }; });
await ev(() => { window.__dmg = (pb, t) => { if (t == null) delete db['kurDamga' + pb]; else db['kurDamga' + pb] = { v: +db['kur' + pb], t }; }; });

// ---------- defter: üç nakit kasa (TL / USD / EUR) + POS; kur 40 / 45 ----------
const KUR = { USD: 40, EUR: 45 }, SAAT = 3600000;
const kur0 = await ev(K => { db.gunSonu = []; db.kurUSD = K.USD; db.kurEUR = K.EUR; db.kurTarih = Date.now() - 10 * 60000; __dmg('USD', db.kurTarih); __dmg('EUR', Date.now() - 20 * 60000);
  db.hesaplar = [{ id: 7801, ad: 'Kasa TL', tur: 'nakit', bakiye: 0 }, { id: 7802, ad: 'Kasa USD', tur: 'nakit', pb: 'USD', bakiye: 0 },
    { id: 7803, ad: 'Kasa EUR', tur: 'nakit', pb: 'EUR', bakiye: 0 }, { id: 7804, ad: 'POS', tur: 'pos', bakiye: 0 }];
  kasaHareket(7801, 'in', 1000, 'Gelir', 'test TL'); kasaHareket(7802, 'in', 50, 'Gelir', 'test USD'); kasaHareket(7803, 'in', 20, 'Gelir', 'test EUR'); save(); return { USD: kurZamani('USD'), EUR: kurZamani('EUR') }; }, KUR);
const DEFTER = { nakitTL: 1000, nakitUSD: 50, nakitEUR: 20 };
const SAY = { nakitTL: 990, nakitUSD: 49, nakitEUR: 21 };
const farkTL = (say, bek, k) => +Object.keys(say).reduce((t, x) => t + (say[x] - (bek[x] || 0)) * (x === 'nakitUSD' ? k.USD : x === 'nakitEUR' ? k.EUR : 1), 0).toFixed(2);
const sayGir = (s) => ev(s => { for (const [k, v] of Object.entries(s)) $('gs-' + k).value = v; gsFark(); }, s);
const ekran = () => ev(() => ({ kur: ($('gs-kur') || {}).textContent || '', uyari: !!$('gs-kur-uyari'), durum: ($('gs-kur-durum') || {}).textContent || '', top: ($('gs-fark') || {}).textContent || '',
  kurUSD: ($('gs-kur-USD') || {}).textContent || '', kurEUR: ($('gs-kur-EUR') || {}).textContent || '', uyariMetni: ($('gs-kur-uyari') || {}).textContent || '',
  usd: ($('gsf-nakitUSD') || {}).textContent || '', eur: ($('gsf-nakitEUR') || {}).textContent || '', tl: ($('gsf-nakitTL') || {}).textContent || '', donuk: !!$('gs-donuk'),
  kaydetVar: [...document.querySelectorAll('#mB button')].some(b => /Günü Kaydet/.test(b.textContent)), girisKapali: ['nakitTL', 'nakitUSD', 'nakitEUR', 'pos'].every(k => $('gs-' + k).disabled),
  deger: Object.fromEntries(['nakitTL', 'nakitUSD', 'nakitEUR', 'pos'].map(k => [k, $('gs-' + k).value])), kn: window._gsKn }));
const bugunKayit = () => ev(() => JSON.parse(JSON.stringify(db.gunSonu.find(x => x.gun === gunGun0(Date.now()) && x.tip !== 'kapanis') || null)));

// ===== A — canlı ekran (bugün) =====
await ev(() => gunSonuAc()); await bekle(200);
let e = await ekran();
T('A1 beklenen nakit her para biriminde kendi defterimizle aynı: ₺1000 · $50 · €20', e.kn.nakitTL === 1000 && e.kn.nakitUSD === 50 && e.kn.nakitEUR === 20, e.kn);
T('A2 ekranda kullanılan kur ($ 40,00 · € 45,00) ve HER BİRİNİN son güncelleme zamanı ($ 10 dk, € 20 dk önce) görünür; uyarı yok', /\$ 40,00/.test(e.kur) && /€ 45,00/.test(e.kur) && /son başarılı kur güncellemesi/.test(e.kur) && /10 dk önce/.test(e.kurUSD) && /20 dk önce/.test(e.kurEUR) && !e.uyari && !e.donuk && e.kaydetVar, e);
await sayGir(SAY); e = await ekran();
const fA = farkTL(SAY, DEFTER, KUR);   /* −10 − 1×40 + 1×45 = −5 */
T('A3 kanal kanal fark kendi biriminde: ₺10 eksik · $1 eksik · €1 fazla', /10.*eksik/.test(e.tl) && /\$1 eksik/.test(e.usd) && /€1 fazla/.test(e.eur), e);
T('A4 toplam fark (bağımsız: −10 − 40 + 45 = ' + fA + ' TL) ekranda "5 eksik"', fA === -5 && /Toplam .*5 eksik/.test(e.top), { fA, top: e.top });
await ev(() => gunSonuKaydet()); await bekle(150);
let r = await bugunKayit();
T('A5 kayıt: fark −5, sayım ve beklenen kanal kanal, KULLANILAN kur {USD 40, EUR 45} ve HER BİRİNİN son güncelleme zamanı (ayrı)', r && r.fark === fA && r.kur && r.kur.USD === 40 && r.kur.EUR === 45 && r.kurZaman && r.kurZaman.USD === kur0.USD && r.kurZaman.EUR === kur0.EUR && r.kurZaman.USD !== r.kurZaman.EUR && !('kurTarih' in r) &&
  r.sayim.nakitUSD === 49 && r.beklenen.nakitEUR === 20 && r.beklenen.nakitTL === 1000, r);

// ===== B — gösterilen kur = kaydedilen kur =====
await ev(() => { __temizGun(); gunSonuAc(); }); await bekle(150);
await ev(() => { db.kurUSD = 41; db.kurEUR = 46; db.kurTarih = Date.now(); __dmg('USD', db.kurTarih); __dmg('EUR', db.kurTarih); });   /* ekran açıkken arkadan kur güncellendi (ör. açılıştaki otomatik güncelleme) */
await sayGir(SAY); await ev(() => gunSonuKaydet()); await bekle(150);
r = await bugunKayit();
T('B1 ekran açıkken kur arkadan değişti → kayda ekranda GÖRÜLEN kur (40 / 45, eski zaman) ve onunla hesaplanan fark (−5) yazıldı', r.kur.USD === 40 && r.kur.EUR === 45 && r.kurZaman.USD === kur0.USD && r.kurZaman.EUR === kur0.EUR && r.fark === -5, r);
await ev(() => gunSonuAc()); await bekle(150); e = await ekran();
T('B2 (v202) bugünün kaydı yeniden açılınca DONUK: KAYITLI kur (40 / 45) ve kayıtlı fark (−5); bugünkü 41 / 46 gösterilmez, girişler kilitli, "Günü Kaydet" yok', e.donuk && /Bu kayıtta kullanılan kur/.test(e.kur) && /\$ 40,00/.test(e.kur) && /€ 45,00/.test(e.kur) && !/41,00|46,00/.test(e.kur) && /5 eksik/.test(e.top) && e.girisKapali && !e.kaydetVar, e);
await ev(() => { __temizGun(); gunSonuAc(); }); await bekle(150); await sayGir(SAY); e = await ekran();
T('B3 yeni gün (kayıt yok): yeni kur (41 / 46) gösterilir ve fark onunla hesaplanır: −10 − 41 + 46 = −5', /\$ 41,00/.test(e.kur) && /€ 46,00/.test(e.kur) && /5 eksik/.test(e.top), e);

// ===== C — eski kur uyarısı PARA BİRİMİ BAŞINA =====
await ev(K => { db.kurUSD = K.USD; db.kurEUR = K.EUR; __dmg('USD', Date.now() - 4 * 3600000); __dmg('EUR', Date.now() - 30 * 60000); __temizGun(); gunSonuAc(); }, KUR); await bekle(150); e = await ekran();
T('C1 dolar 4 saatlik, euro 30 dk\'lık → yalnız DOLAR uyarılır ("3 saatten eski"), euro satırında uyarı yok; "Kuru yenile" düğmesi var', e.uyari && /Dolar/.test(e.uyariMetni) && !/Euro/.test(e.uyariMetni) &&
  /3 saatten eski/.test(e.kurUSD) && /4 saat önce/.test(e.kurUSD) && !/eski|bilinmiyor/.test(e.kurEUR) && /30 dk önce/.test(e.kurEUR) && /Kuru yenile/.test(e.kur), e);
await ev(() => { __dmg('USD', Date.now() - 30 * 60000); __dmg('EUR', Date.now() - 5 * 3600000); __temizGun(); gunSonuAc(); }); await bekle(150); e = await ekran();
T('C2 tersi: euro 5 saatlik, dolar 30 dk\'lık → yalnız EURO uyarılır', e.uyari && /Euro/.test(e.uyariMetni) && !/Dolar/.test(e.uyariMetni) && /3 saatten eski/.test(e.kurEUR) && !/eski|bilinmiyor/.test(e.kurUSD), e);
await ev(() => { __dmg('USD'); __dmg('EUR'); db.kurTarih = Date.now() - 5 * 60000; __temizGun(); gunSonuAc(); }); await bekle(150); e = await ekran();
T('C3 eski veri (damga yok, yalnız ortak kurTarih, 5 dk önce): para birimi zamanları BİLİNMİYOR gösterilir, güncel gibi gösterilmez; ikisi de uyarılır', e.uyari && /bilinmiyor/.test(e.kurUSD) && /bilinmiyor/.test(e.kurEUR) && !/5 dk önce/.test(e.kur) && /Dolar ve Euro/.test(e.uyariMetni), e);
await ev(() => { __dmg('USD'); __dmg('EUR'); db.kurTarih = 0; __temizGun(); gunSonuAc(); }); await bekle(150); e = await ekran();
T('C4 hiçbir zaman yok (staging durumu) → iki satırda da "zamanı bilinmiyor"', e.uyari && /zamanı bilinmiyor/.test(e.kurUSD) && /zamanı bilinmiyor/.test(e.kurEUR), e);
await ev(() => { __dmg('USD', Date.now() - 2 * 3600000); __dmg('EUR', Date.now() - 2 * 3600000); __temizGun(); gunSonuAc(); }); await bekle(150); e = await ekran();
T('C5 ikisi de 2 saatlik → uyarı yok', !e.uyari && !/eski|bilinmiyor/.test(e.kur), e.kur);
T('C6 açılıştaki otomatik güncelleme kararı para birimi başına: dolar güncel + euro eski → güncelle; ikisi güncel → güncelleme; zamanı bilinmeyen + ortak zaman yok → güncelle; eski veri (yalnız ortak kurTarih 5 dk) → eski davranış, güncelleme yok', await ev(() => {
  const o = [db.kurDamgaUSD, db.kurDamgaEUR, db.kurTarih]; const r = []; db.kurTarih = 0;
  __dmg('USD', Date.now()); __dmg('EUR', Date.now() - 4 * 3600000); r.push(kurOtoGuncellensinMi()); __dmg('EUR', Date.now()); r.push(kurOtoGuncellensinMi());
  __dmg('EUR'); r.push(kurOtoGuncellensinMi()); __dmg('USD'); db.kurTarih = Date.now() - 5 * 60000; r.push(kurOtoGuncellensinMi()); db.kurTarih = Date.now() - 4 * 3600000; r.push(kurOtoGuncellensinMi());
  [db.kurDamgaUSD, db.kurDamgaEUR, db.kurTarih] = o; return r.join() === 'true,false,true,false,true' && /if\(kurOtoGuncellensinMi\(\)\)\{\s*kurCek\(\)/.test(document.documentElement.innerHTML); }));

// ===== D — kur yenileme BAŞARISIZ (dış ağ kapalı) =====
const eskiT = { USD: Date.now() - 5 * SAAT, EUR: Date.now() - 6 * SAAT };
await ev(t => { __dmg('USD', t.USD); __dmg('EUR', t.EUR); db.kurTarih = t.USD; __temizGun(); gunSonuAc(); }, eskiT); await bekle(150); await sayGir(SAY);
await ev(() => gsKurYenile()); await bekle(300); e = await ekran();
const dKur = await ev(() => ({ u: db.kurUSD, e: db.kurEUR, tU: kurZamani('USD'), tE: kurZamani('EUR'), t: db.kurTarih }));
T('D1 kur alınamadı → ekranda açık mesaj "Kur güncellenemedi", kayıtlı kur değişmedi', /Kur güncellenemedi/.test(e.durum) && dKur.u === 40 && dKur.e === 45 && dKur.tU === eskiT.USD && dKur.tE === eskiT.EUR && dKur.t === eskiT.USD, { durum: e.durum, dKur });
T('D2 girilen sayım korunur ve fark kayıtlı kurla hesaplanır (−5)', e.deger.nakitUSD === '49' && e.deger.nakitEUR === '21' && /5 eksik/.test(e.top), e);
await ev(() => gunSonuKaydet()); await bekle(150); r = await bugunKayit();
T('D3 kaydetme ENGELLENMEDİ: kayıt eski kurla (40 / 45) ve o kurun gerçek (eski) zamanıyla yazıldı', r.kur.USD === 40 && r.kur.EUR === 45 && r.kurZaman.USD === eskiT.USD && r.kurZaman.EUR === eskiT.EUR && r.fark === -5, r);

// ===== E — kur yenileme BAŞARILI (kur servisi yanıtı testten) =====
await ctx.route('https://open.er-api.com/**', rt => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ result: 'success', rates: { TRY: 42, EUR: 0.875 } }) }));
await ev(() => { __temizGun(); gunSonuAc(); }); await bekle(150); await sayGir(SAY);
const tE0 = Date.now(); await ev(() => gsKurYenile()); await bekle(400); e = await ekran();
const K2 = { USD: 42, EUR: 48 };   /* 42 / 0.875 */
const fE = farkTL(SAY, DEFTER, K2);  /* −10 − 42 + 48 = −4 */
T('E1 yeni kur alındı ve ekranda: $ 42,00 · € 48,00; uyarı kalktı', /\$ 42,00/.test(e.kur) && /€ 48,00/.test(e.kur) && !e.uyari, e.kur);
T('E2 girilen sayım yeniden çizimde korundu; toplam yeni kurla: ' + fE + ' TL', e.deger.nakitTL === '990' && e.deger.nakitUSD === '49' && e.deger.nakitEUR === '21' && fE === -4 && /4 eksik/.test(e.top), e);
await ev(() => gunSonuKaydet()); await bekle(150); r = await bugunKayit();
T('E3 kayıtta yeni kur {42, 48}, ikisinin de yeni güncelleme zamanı ve fark −4', r.kur.USD === 42 && r.kur.EUR === 48 && r.kurZaman.USD >= tE0 && r.kurZaman.EUR >= tE0 && r.fark === fE, r);
await ctx.unroute('https://open.er-api.com/**');

// ===== K — kısmi kur: servis yalnız doları verirse euro DOKUNULMAZ =====
const ER = 'https://open.er-api.com/**', JS = 'https://cdn.jsdelivr.net/**';
const kurDurum = () => ev(() => ({ u: db.kurUSD, e: db.kurEUR, tU: kurZamani('USD'), tE: kurZamani('EUR'), t: db.kurTarih || 0, dU: db.kurDamgaUSD || null, dE: db.kurDamgaEUR || null }));
await ev(() => { db.kurUSD = 40; db.kurEUR = 45; db.kurTarih = Date.now() - 5 * 3600000; __dmg('USD', db.kurTarih); __dmg('EUR', Date.now() - 6 * 3600000); save(); });
let k0 = await kurDurum();
await ctx.route(ER, rt => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ result: 'success', rates: { TRY: 43 } }) }));   /* EUR YOK; ikinci kaynak kapalı */
await ev(() => { __temizGun(); gunSonuAc(); }); await bekle(150); await sayGir(SAY);
const tK = Date.now(); await ev(() => gsKurYenile()); await bekle(400); e = await ekran();
let k1 = await kurDurum();
T('K1 servis yalnız DOLAR verdi → dolar 43 ve damgası {43, yeni zaman} birlikte; EURO kuru (45) ve damgası DEĞİŞMEDİ', k1.u === 43 && k1.tU >= tK && k1.dU.v === 43 && k1.dU.t === k1.t && k1.e === 45 && k1.tE === k0.tE && JSON.stringify(k1.dE) === JSON.stringify(k0.dE) && k1.t >= tK, { k0, k1 });
T('K2 ekranda: "Euro kuru güncellenemedi" açıkça yazılı, euro satırı hâlâ "3 saatten eski", dolar satırında uyarı yok; sayım korundu', /Euro kuru güncellenemedi/.test(e.durum) && /3 saatten eski/.test(e.kurEUR) && !/eski|bilinmiyor/.test(e.kurUSD) &&
  /Euro/.test(e.uyariMetni) && !/Dolar/.test(e.uyariMetni) && e.deger.nakitUSD === '49', e);
const fK = farkTL(SAY, DEFTER, { USD: 43, EUR: 45 });   /* −10 − 43 + 45 = −8 */
await ev(() => gunSonuKaydet()); await bekle(150); r = await bugunKayit();
T('K3 kaydetme engellenmedi; kayıtta dolar 43 + YENİ zaman, euro 45 + ESKİ (gerçek) zaman, fark ' + fK, r.kur.USD === 43 && r.kur.EUR === 45 && r.kurZaman.USD === k1.tU && r.kurZaman.EUR === k0.tE && r.fark === fK && fK === -8, r);
const kc = await ev(async () => { const o = await kurCek(); return o; });
T('K4 kurCek sonucu hangi para biriminin alındığını söyler ({USD: true, EUR: false})', kc && kc.USD === true && kc.EUR === false, kc);
/* birinci kaynak yalnız doları verir, ikinci kaynak euroyu tamamlar */
await ctx.route(JS, rt => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ usd: { try: 44, eur: 0.9 } }) }));
const tK2 = Date.now(); const kc2 = await ev(() => kurCek()); const k2 = await kurDurum();
T('K5 ikinci kaynak euroyu tamamladı: dolar 43 (ilk kaynaktan), euro 44 / 0,9 = 48,89; ikisinin de zamanı yeni', kc2.USD && kc2.EUR && k2.u === 43 && k2.e === 48.89 && k2.tU >= tK2 && k2.tE >= tK2, { kc2, k2 });
await ctx.unroute(ER); await ctx.unroute(JS);
/* kur servisi hiç yanıt vermiyor → hiçbir zaman değişmez */
const k3a = await kurDurum(); const kc3 = await ev(() => kurCek()); const k3 = await kurDurum();
T('K6 servis yanıtsız → false; kurlar ve zamanları aynen kaldı', kc3 === false && JSON.stringify(k3) === JSON.stringify(k3a), { kc3, k3a, k3 });
/* USD için aynı kural: elle yalnız EURO girilir → doların kuru ve zamanı değişmez */
await ev(() => { db.kurTarih = Date.now() - 7 * 3600000; __dmg('USD', db.kurTarih); save(); }); const k4a = await kurDurum();
await ev(() => { formKur(); $('k-usd').value = ''; $('k-eur').value = '47'; kaydetKur(); }); await bekle(150); const k4 = await kurDurum();
T('K7 elle yalnız euro girildi → euro 47 + damgası {47, yeni zaman}; DOLAR kuru, dolar damgası ve ortak kurTarih DEĞİŞMEDİ', k4.e === 47 && k4.tE > k4a.tE && k4.dE.v === 47 && k4.u === k4a.u && k4.tU === k4a.tU && JSON.stringify(k4.dU) === JSON.stringify(k4a.dU) && k4.t === k4a.t, { k4a, k4 });
await ev(() => { formKur(); $('k-usd').value = '41,5'.replace(',', '.'); $('k-eur').value = ''; kaydetKur(); }); await bekle(150); const k5 = await kurDurum();
T('K8 elle yalnız dolar girildi → dolar 41,5 + yeni zaman (ortak kurTarih de); euro ve zamanı değişmedi', k5.u === 41.5 && k5.tU > k4.tU && k5.t === k5.tU && k5.e === 47 && k5.tE === k4.tE, { k4, k5 });
await ev(() => { formKur(); $('k-usd').value = ''; $('k-eur').value = ''; kaydetKur(); }); await bekle(150);
T('K9 iki kutu boş → kayıt yapılmaz, hiçbir zaman güncellenmiş sayılmaz', JSON.stringify(await kurDurum()) === JSON.stringify(k5));
{ /* v233: eski kurun yarısından az / iki katından fazla → açık onay; vazgeçilirse kur değişmez, onaylanırsa yazılır */
  await ev(() => { formKur(); $('k-usd').value = '4.15'; $('k-eur').value = ''; kaydetKur(); }); await bekle(150);
  const s1 = await ev(() => ({ acik: document.getElementById('cov').classList.contains('show'), m: (document.getElementById('cMsg') || document.getElementById('cov')).textContent, u: db.kurUSD }));
  await ev(() => { const b = document.getElementById('cNo') || [...document.querySelectorAll('#cov button')].find(x => x.id !== 'cYes'); b && b.click(); }); await bekle(150);
  const s2 = await kurDurum();
  T('K9b 41,5 yerine 4,15 → "çok farklı" onayı açıldı; vazgeçilince kur ve zaman DEĞİŞMEDİ', s1.acik && /çok farklı/.test(s1.m) && s1.u === 41.5 && JSON.stringify(s2) === JSON.stringify(k5), { s1, s2 });
  await ev(() => { formKur(); $('k-usd').value = '4.15'; $('k-eur').value = ''; kaydetKur(); }); await bekle(150); await ev(() => document.getElementById('cYes').click()); await bekle(200);
  const s3 = await kurDurum();
  T('K9c onaylanınca 4,15 yazıldı (bilerek düzeltme mümkün)', s3.u === 4.15, s3);
  await ev(() => { formKur(); $('k-usd').value = '41.5'; kaydetKur(); }); await bekle(150); await ev(() => document.getElementById('cYes').click()); await bekle(200);
  const s4 = await ev(() => { const r = db.rol, pm = db.personelMod; db.personelMod = true; formKur(); $('k-usd').value = '42'; kaydetKur(); const u = db.kurUSD; db.personelMod = pm; db.rol = r; return u; });
  T('K9d kur geri 41,5; personel (yönetici değil) elle kur değiştiremez', s4 === 41.5, s4);
  await ev(() => { try { closeM(); } catch (e) {} }); }
await ev(() => { try { closeM(); } catch (e) {} });
T('K10 kur damgaları bulutla eşitlenir (ayar alanları: kurDamgaUSD, kurDamgaEUR); v200 ara alanları (kurTarihUSD / EUR) artık yok', await ev(() => CANLI_DOMEN.ayar.includes('kurDamgaUSD') && CANLI_DOMEN.ayar.includes('kurDamgaEUR') && _b2Alanlar().skalerler.includes('kurDamgaEUR')
  && !CANLI_DOMEN.ayar.includes('kurTarihUSD') && !CANLI_DOMEN.ayar.includes('kurTarihEUR')));

// ===== M — v201: zaman, kur DEĞERİNE bağlı damga (eski sürüm cihaz uyumu) =====
/* eski sürüm cihaz kur yazınca yalnız kurUSD / kurEUR ve ortak kurTarih'i değiştirir, damgaya dokunmaz (staging K20-KUR aşama 8) */
const eskiCihaz = (u, e) => ev(([u, e]) => { if (u != null) db.kurUSD = u; if (e != null) db.kurEUR = e; db.kurTarih = Date.now(); save(); }, [u, e]);
const mEkran = async () => { await ev(() => { __temizGun(); gunSonuAc(); }); await bekle(120); const x = await ekran(); await ev(() => { try { closeM(); } catch (e) {} }); return x; };
const t10 = await ev(() => { db.kurUSD = 42; db.kurEUR = 47; const t = Date.now() - 10 * 60000; db.kurTarih = t; __dmg('USD', t); __dmg('EUR', t); save(); return t; });
e = await mEkran();
T('M0 başlangıç: damga değerle uyuşuyor → iki kurun zamanı gösterilir (10 dk önce), uyarı yok', /10 dk önce/.test(e.kurUSD) && /10 dk önce/.test(e.kurEUR) && !e.uyari, e);
await eskiCihaz(40, 48); e = await mEkran(); let mz = await ev(() => [kurZamani('USD'), kurZamani('EUR')]);
T('M1 eski cihaz FARKLI değer yazdı (40 / 48, ortak kurTarih şimdi) → iki kurun zamanı BİLİNMİYOR; "10 dk önce" ya da "az önce" gösterilmez; açık uyarı', mz[0] === 0 && mz[1] === 0 &&
  /\$ 40,00/.test(e.kurUSD) && /zamanı bilinmiyor/.test(e.kurUSD) && /zamanı bilinmiyor/.test(e.kurEUR) && !/önce/.test(e.kurUSD + e.kurEUR) && /Dolar ve Euro/.test(e.uyariMetni), { mz, e });
await ev(() => { __temizGun(); gunSonuAc(); }); await bekle(100); await sayGir(SAY); await ev(() => gunSonuKaydet()); await bekle(150); r = await bugunKayit();
T('M2 bu durumda kaydedilen gün sonu: kur 40 / 48, zamanları BİLİNMİYOR (0) — güncel gibi saklanmaz; kaydetme engellenmez', r.kur.USD === 40 && r.kur.EUR === 48 && r.kurZaman.USD === 0 && r.kurZaman.EUR === 0, r);
await ev(() => { db.kurUSD = 42; db.kurEUR = 47; db.kurTarih = Date.now() - 10 * 60000; __dmg('USD', db.kurTarih); __dmg('EUR', db.kurTarih); save(); });
const tD = await ev(() => db.kurDamgaUSD.t);
await eskiCihaz(42, null); e = await mEkran(); mz = await ev(() => kurZamani('USD'));
T('M3 eski cihaz AYNI değeri (42) yeniden yazdı → gösterilen zaman bu değerin son DOĞRULANDIĞI an (damga, 10 dk önce); eski cihazın yazma anı ("az önce") gösterilmez', mz === tD && /10 dk önce/.test(e.kurUSD) && !/az önce/.test(e.kurUSD), { mz, tD, e: e.kurUSD });
await ev(() => { db.kurUSD = 42; db.kurTarih = Date.now() - 4 * 3600000; __dmg('USD', db.kurTarih); save(); }); const t4 = await ev(() => db.kurDamgaUSD.t);
await eskiCihaz(40, null); e = await mEkran(); const mA = await ev(() => kurZamani('USD'));
await eskiCihaz(42, null); e = await mEkran(); const mB = await ev(() => kurZamani('USD'));
T('M4 değer değişip ESKİ HÂLİNE döndü (42 → 40 → 42; damga 4 saat önce) → arada bilinmiyor; dönüşte 42\'nin gerçek doğrulanma anı (4 saat önce) ve "3 saatten eski" uyarısı — güncel gösterilmez',
  mA === 0 && mB === t4 && /4 saat önce/.test(e.kurUSD) && /3 saatten eski/.test(e.kurUSD) && /Dolar/.test(e.uyariMetni), { mA, mB, t4, e: e.kurUSD, u: e.uyariMetni });
await ev(() => { db.kurTarih = Date.now() - 5 * 60000; __dmg('USD', db.kurTarih); __dmg('EUR', db.kurTarih); save(); });
const mS = await ev(() => { const r = []; const o = [db.kurDamgaUSD, db.kurDamgaEUR];
  delete db.kurDamgaUSD; r.push(kurZamani('USD')); db.kurDamgaUSD = null; r.push(kurZamani('USD')); db.kurDamgaUSD = Date.now(); r.push(kurZamani('USD'));   /* v200 ara biçimi: yalnız sayı */
  db.kurDamgaUSD = { v: db.kurUSD }; r.push(kurZamani('USD')); db.kurDamgaUSD = { t: Date.now() }; r.push(kurZamani('USD')); db.kurDamgaUSD = { v: String(db.kurUSD) + '1', t: Date.now() }; r.push(kurZamani('USD'));
  delete db.kurDamgaUSD; return { r, eurDokunulmadi: kurZamani('EUR') === o[1].t }; });
e = await mEkran();
T('M5 damga SİLİNDİ / boş / bozuk (yalnız sayı, zamansız, değersiz, başka değer) → hep BİLİNMİYOR (0); euro damgası etkilenmedi; ekranda dolar "zamanı bilinmiyor" + uyarı',
  mS.r.every(x => x === 0) && mS.eurDokunulmadi && /zamanı bilinmiyor/.test(e.kurUSD) && !/bilinmiyor/.test(e.kurEUR) && /Dolar/.test(e.uyariMetni) && !/Euro/.test(e.uyariMetni), { mS, e });
/* iki cihazın yazımı karışırsa (değer bir cihazdan, damga ötekinden) — v209: bulut birleşimi yerine sonuç durumu doğrudan kurulur */
const mC = await ev(() => { const s = Date.now(), o = [];
  /* değer 44 geldi ama damga hâlâ 43'e ait (yazımlar karıştı) */
  db.kurUSD = 44; db.kurDamgaUSD = { v: 43, t: s - 60000 }; o.push([db.kurUSD, kurZamani('USD')]);
  /* 45 tutarlı yazıldı (değer ve damga birlikte) */
  db.kurUSD = 45; db.kurDamgaUSD = { v: 45, t: s - 10000 }; o.push([db.kurUSD, kurZamani('USD'), s - 10000]);
  /* eski sürüm cihaz yalnız kuru yazdı (41), damga 45'te kaldı */
  db.kurUSD = 41; db.kurTarih = s; o.push([db.kurUSD, kurZamani('USD')]); return o; });
T('M6 iki cihazın yazımı karıştı (değer 44, damga 43\'e ait) → BİLİNMİYOR; tutarlı yazım (45 + damgası) → o damga; ardından eski sürüm belgesi (41, damgasız) → BİLİNMİYOR',
  mC[0][0] === 44 && mC[0][1] === 0 && mC[1][0] === 45 && mC[1][1] === mC[1][2] && mC[2][0] === 41 && mC[2][1] === 0, mC);
const mY = await ev(() => { formKur(); $('k-usd').value = '44.25'; $('k-eur').value = ''; kaydetKur(); return { u: db.kurUSD, d: db.kurDamgaUSD, t: db.kurTarih }; }); await ev(() => { try { closeM(); } catch (e) {} });
T('M7 v201 cihazı kur yazınca değer ve damga BİRLİKTE yazılır ({v: 44,25, t = ortak kurTarih}); zaman yeniden doğrulanmış olur', mY.u === 44.25 && mY.d.v === 44.25 && mY.d.t === mY.t && (await ev(() => kurZamani('USD'))) === mY.t, mY);

// ===== F — geçmiş gün DONUK =====
const DUN = await ev(() => gunGun0(gunGun0(Date.now()) - 12 * 3600000));
await ev(([D, K]) => { db.kurUSD = K.USD; db.kurEUR = K.EUR; db.kurTarih = Date.now() - 30 * 60000; __dmg('USD', db.kurTarih); __dmg('EUR');
  const a = kasaHareket(7801, 'in', 2000, 'Gelir', 'dün TL'), b = kasaHareket(7802, 'in', 10, 'Gelir', 'dün USD');
  for (const id of [a, b]) db.hareketler.find(h => h.id === id).tarih = D + 12 * 3600000; save(); gunSonuAc(D); }, [DUN, KUR]); await bekle(150);
e = await ekran();
T('F0 kaydı olmayan geçmiş gün canlı hesaplanır (yalnız o günün hareketleri): ₺2000 · $10; kaydedilebilir', e.kn.nakitTL === 2000 && e.kn.nakitUSD === 10 && e.kn.nakitEUR === 0 && !e.donuk && e.kaydetVar, e.kn);
await sayGir({ nakitTL: 2000, nakitUSD: 8 }); await ev(() => { $('gs-gerekce').value = 'Dünün sayımı ertesi gün girildi'; gunSonuKaydet(); }); await bekle(150);
const dunKayit = () => ev(D => JSON.stringify(db.gunSonu.find(x => x.gun === D && x.tip !== 'kapanis') || null), DUN);
const F0 = await dunKayit(); const f0 = JSON.parse(F0);
T('F1 dünün kaydı: fark −2 × 40 = −80, kur 40 / 45; dolar zamanı var, euro zamanı BİLİNMİYOR (0) olarak saklandı', f0 && f0.fark === -80 && f0.kur.USD === 40 && f0.kur.EUR === 45 && f0.kurZaman.USD > 0 && f0.kurZaman.EUR === 0, f0);
/* sonradan: düne GERİYE TARİHLİ işlem (+500 TL, +3 $) ve bugün kur değişti (50 / 60) */
await ev(([D]) => { const a = kasaHareket(7801, 'in', 500, 'Gelir', 'geriye tarihli'), b = kasaHareket(7802, 'in', 3, 'Gelir', 'geriye tarihli $');
  for (const id of [a, b]) db.hareketler.find(h => h.id === id).tarih = D + 15 * 3600000; db.kurUSD = 50; db.kurEUR = 60; db.kurTarih = Date.now(); __dmg('USD', db.kurTarih); __dmg('EUR', db.kurTarih); save(); }, [DUN]);
const canli = await ev(D => gunSonuHesap(D, 'hepsi').kn, DUN);
T('F2 (sorunun kanıtı) dünün CANLI hesabı artık farklı: ₺2500 · $13 — eski ekran bunu gösterirdi', canli.nakitTL === 2500 && canli.nakitUSD === 13, canli);
await ev(D => gunSonuAc(D), DUN); await bekle(150); e = await ekran();
T('F3 dün açıldı → DONUK: beklenen kayıttaki ₺2000 · $10 (geriye tarihli işlem eklenmedi), girişler kilitli, "Günü Kaydet" yok', e.donuk && e.kn.nakitTL === 2000 && e.kn.nakitUSD === 10 && e.girisKapali && !e.kaydetVar, e);
T('F4 toplam fark KAYITLI değer (80 eksik), bugünkü kurla (50) yeniden hesaplanmadı (100 olurdu)', /Toplam .*80 eksik/.test(e.top) && !/100/.test(e.top), e.top);
T('F5 kur kutusu kayıttaki kuru ve para birimi başına zamanı gösterir ($ 40,00 · € 45,00; euro zamanı "bilinmiyor"), bugünkü 50 / 60\'ı değil; uyarı / yenile düğmesi yok', /Bu kayıtta kullanılan kur/.test(e.kur) && /\$ 40,00/.test(e.kur) && /€ 45,00/.test(e.kur) && !/50,00/.test(e.kur) && !e.uyari && !/Kuru yenile/.test(e.kur)
  && /30 dk önce|\d\d:\d\d/.test(e.kurUSD) && !/bilinmiyor/.test(e.kurUSD) && /bilinmiyor/.test(e.kurEUR) && /kayıt anında bilinmiyordu/.test(e.kurEUR), e);
T('F6 kanal satırı kayıttan: $2 eksik (kayıtlı sayım 8 − kayıtlı beklenen 10)', /\$2 eksik/.test(e.usd) && e.deger.nakitUSD === '8', e);
await ev(() => { $('gs-nakitUSD').value = 99; gunSonuKaydet(); }); await bekle(150);
T('F7 geçmiş kayıt kaydetme yoluyla DEĞİŞTİRİLEMEZ (kayıt bit bit aynı)', (await dunKayit()) === F0, { once: F0, sonra: await dunKayit() });
T('F8 "Son Gün Sonu Kayıtları" listesi kayıtlı farkı gösterir (−80)', await ev(() => /80/.test(document.getElementById('mB').textContent.split('Son Gün Sonu Kayıtları')[1] || '')));

// ===== G — eski kayıtlar (değiştirilmez, kur tahmin edilmez) =====
const G1 = await ev(() => gunGun0(gunGun0(Date.now()) - 36 * 3600000)), G2 = await ev(() => gunGun0(gunGun0(Date.now()) - 60 * 3600000)), G3 = await ev(() => gunGun0(gunGun0(Date.now()) - 84 * 3600000));
await ev(([a, b, c]) => { db.gunSonu.push(
  { id: 'gs-eski1', gun: a, key: 'hepsi', lokId: null, sayim: { nakitTL: 900, nakitUSD: 48 }, beklenen: { nakitTL: 900, nakitUSD: 50, nakitEUR: 0, pos: 0, havale: 0, cek: 0 }, sayilanNakit: 900, beklenenNakit: 900, fark: -80, tarih: a + 20 * 3600000 },
  { id: 'gs-eski2', gun: b, key: 'hepsi', lokId: null, sayilanNakit: 480, beklenenNakit: 500, fark: -20, tarih: b + 20 * 3600000 },
  { id: 'gs-eski3', gun: c, key: 'hepsi', lokId: null, sayim: { nakitTL: 10 }, beklenen: { nakitTL: 10 }, tarih: c + 20 * 3600000 }); save(); }, [G1, G2, G3]);
const eskiJson = () => ev(() => JSON.stringify(db.gunSonu.filter(x => /^gs-eski/.test(x.id))));
const E0 = await eskiJson();
await ev(D => gunSonuAc(D), G1); await bekle(150); e = await ekran();
T('G1 v170–v199 kaydı (kur alanı YOK): "kur saklanmamış" açıkça yazıyor, kur tahmin edilmiyor (bugünkü 50 / 60 gösterilmiyor)', e.donuk && /kur saklanmamış/.test(e.kur) && /tahmin edilmez/.test(e.kur) && !/50,00|40,00/.test(e.kur), e.kur);
T('G2 aynı kayıt: toplam fark KAYITLI −80 korunur; $ satırı kayıttan ($2 eksik); ₺ tutuyor', /Toplam .*80 eksik/.test(e.top) && /\$2 eksik/.test(e.usd) && /tutuyor/.test(e.tl), e);
await ev(D => gunSonuAc(D), G2); await bekle(150); e = await ekran();
T('G3 v170 öncesi kayıt (yalnız sayılan / beklenen nakit): ₺480 sayım, ₺500 beklenen, diğer kanallar "—", toplam kayıtlı −20', e.donuk && e.deger.nakitTL === '480' && e.kn.nakitTL === 500 && e.kn.nakitUSD == null && /20 eksik/.test(e.top) && /kur saklanmamış/.test(e.kur), e);
await ev(D => gunSonuAc(D), G3); await bekle(150); e = await ekran();
T('G4 farkı hiç saklanmamış kayıt: fark uydurulmaz, "toplam fark saklanmamış" yazılır', /toplam fark saklanmamış/.test(e.top), e.top);
await ev(() => closeM());
T('G5 eski kayıtlar açılıp kapandıktan sonra bit bit aynı (göç / yeniden yazım yok)', (await eskiJson()) === E0);

// ===== H — TL kanalları kurdan bağımsız =====
const h = await ev(() => [gsFarkTL({ nakitTL: 990, pos: 100, havale: 50, cek: 0 }, { nakitTL: 1000, pos: 150, havale: 50, cek: 10 }, { USD: 40, EUR: 45 }),
  gsFarkTL({ nakitTL: 990, pos: 100, havale: 50, cek: 0 }, { nakitTL: 1000, pos: 150, havale: 50, cek: 10 }, { USD: 99, EUR: 99 }),
  gsFarkTL({ nakitUSD: 1, nakitEUR: 2 }, {}, { USD: 40, EUR: 45 })]);
T('H1 TL / POS / havale / çek farkı kurdan bağımsız (−70 her iki kurda); döviz kendi kuruyla ($1×40 + €2×45 = 130)', h[0] === -70 && h[1] === -70 && h[2] === 130, h);

T('Z sayfa hatası yok', HATA.length === 0, HATA);
console.log(`\n${ok} PASS, ${fail} FAIL`);
await br.close(); srv.close();
process.exit(fail ? 1 : 0);
