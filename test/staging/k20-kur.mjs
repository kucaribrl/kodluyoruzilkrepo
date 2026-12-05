// IQ BASICS — K20-KUR STAGING DOĞRULAMASI (v200–v201): gün sonu kuru, para birimi başına kur zamanı (v201: kur değerine bağlı damga), üç cihaz + eski sürüm cihaz, gerçek staging Firebase'inde,
// staging sitesine DEPLOY ETMEDEN. Yeni sürüm cihazları (A ve D: Yönetici, iki ayrı oturum; B: Merkez mağaza) depodaki index.html'in staging paketiyle (staging/paketle.mjs) bu makinede
// 127.0.0.1 üzerinden çalışır; ESKİ cihaz (C: Yönetici, ikinci cihaz) staging sitesinde ne yayındaysa onu (v198) kullanır.
// Kur servisinin (open.er-api.com, jsdelivr currency-api) yanıtlarını TEST verir (sabit değerler) ya da engeller: sonuç gerçek kura bağlı değildir.
// Beklenen değerler testin kendi defterinden (verilen kur yanıtları, girilen tutarlar). Uygulama hesabı ölçüt olarak kullanılmaz.
// CI'da ÇALIŞMAZ (*.test.mjs değil). Staging VERİSİNE yazar → önce yedek (yedek.mjs al), sonra geri yükleme (yedek.mjs geriyukle). Parola / anahtar depoda YOK
// (hesaplar staging/test-hesaplari.local.md: "Yönetici", "Merkez mağaza"; yetki FIREBASE_TOKEN). Canlıya giden her istek tarayıcıda engellenir ve sayılır.
// Aşamalar: 1 eski veri (zaman bilinmiyor) · 2 kısmi güncelleme (A, yalnız dolar) · 3 iki cihaz arası korunma (B) · 4 ters yön (B, elle yalnız euro) ·
//   5 eşzamanlı kısmi güncelleme · 6 gün sonu kaydı (kur + para birimi zamanları) · 8 eski sürüm cihaz kuru değiştirir (6'dan sonra, saat ileri alınmadan) ·
//   8b eski cihaz AYNI değeri yazar · 8c değer eski hâline döner · 8d iki Yönetici aynı anda DOLAR kurunu farklı değerle yazar ·
//   7 geçmiş gün değişmez (A, D ve B'nin saati 1 gün ileri; o günün kartlı satışı iptal, kur değişir; kayıt bit bit aynı, A ve D'de kilitli görünüm kayıttaki değerler)
// Mağaza rolü kasa bölümünü (gün sonu, kasa hareketleri) güvenlik kuralları gereği OKUYAMAZ: B'de bu kayıtların OLMAMASI ve doğrudan okumanın reddedilmesi beklenir.
// Kayıtlar alan sırasından bağımsız karşılaştırılır (sunucu JSON'u alanları sıralı saklar).
// Kullanım (depo kökünden): node test/staging/k20-kur.mjs   → sonuç: $IQ_STAGING_CIKTI/k20kur/k20kur-sonuc.json
import { chromium } from 'playwright'; import { spawnSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import crypto from 'crypto'; import http from 'http';
import { fileURLToPath } from 'url'; import { paketle } from '../../staging/paketle.mjs';
const BURA = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(BURA, '../..'), KORUMA = path.join(BURA, 'koruma.mjs');
const S = process.env.IQ_STAGING_CIKTI || fs.mkdtempSync(path.join(os.tmpdir(), 'iq-staging-k20kur-')), G = os.tmpdir(); fs.mkdirSync(S + '/k20kur', { recursive: true });
const STG = process.env.IQ_STAGING_PROJE || 'iq-basics-staging';
if (STG === 'iq-basics' || !/(staging|test)/.test(STG)) { console.error('DUR: staging proje kimliği geçersiz: ' + STG); process.exit(1); }
const STG_SITE = process.env.IQ_STAGING_SITE || `https://${STG}.web.app/`;
const DOK = `https://firestore.googleapis.com/v1/projects/${STG}/databases/(default)/documents`, KOK = DOK + '/isletme/iqbasics';
const bekle = (ms) => new Promise(r => setTimeout(r, ms));
const canli = (u) => /(^|[^a-z0-9-])iq-basics(?![a-z0-9-])/i.test(u);
const MD = fs.readFileSync(path.join(ROOT, 'staging/test-hesaplari.local.md'), 'utf8');
const HSP = (ad) => { const m = MD.match(new RegExp('\\| ' + ad + ' \\| `([^`]+)` \\| `([^`]+)`')); if (!m) throw new Error('hesap yok: ' + ad); return { ad, e: m[1], s: m[2] }; };
const GUN = 86400000;

// ---------- REST (yalnız koruma.mjs üzerinden; URL'de staging kimliği zorunlu) ----------
const rest = (m, url, govde) => { let f; if (govde) { f = path.join(G, 'govde-' + crypto.randomUUID() + '.json'); fs.writeFileSync(f, JSON.stringify(govde)); }
  const r = spawnSync('node', [KORUMA, 'rest', m, url, ...(f ? [f] : [])], { encoding: 'utf8', maxBuffer: 256 << 20 }); if (f) fs.rmSync(f);
  const i = r.stdout.indexOf('\n'), ilk = r.stdout.slice(0, i); if (ilk !== 'HTTP 200') { if (/HTTP 404/.test(ilk)) return null; throw new Error('REST ' + m + ' ' + url + ' → ' + (r.stdout + r.stderr).slice(0, 300)); }
  const g = r.stdout.slice(i + 1).trim(); return g ? JSON.parse(g) : {}; };
function liste(kol) { const out = []; let tok = ''; for (;;) { const j = rest('GET', kol + '?pageSize=300' + (tok ? '&pageToken=' + encodeURIComponent(tok) : '')); if (!j) return out; out.push(...(j.documents || [])); if (!j.nextPageToken) return out; tok = j.nextPageToken; } }
const jStr = (d) => d && d.fields && d.fields.j && d.fields.j.stringValue != null ? d.fields.j.stringValue : null;
/* sunucudaki kur ayarları (Bulut 2: her ayar ayrı belge, j = değerin JSON'u); belge yoksa undefined */
const AYAR_K = ['kurUSD', 'kurEUR', 'kurTarih', 'kurDamgaUSD', 'kurDamgaEUR'];
function sunucuKur() { const o = {}; for (const k of AYAR_K) { const s = jStr(rest('GET', KOK + '/ayar/' + k)); o[k] = s == null ? undefined : JSON.parse(s); } return o; }
const skJ = (L, id) => jStr(rest('GET', KOK + '/k_' + L + '/' + encodeURIComponent(String(id))));
const skHepsi = (L) => liste(KOK + '/k_' + L).filter(d => jStr(d)).map(d => ({ id: decodeURIComponent(d.name.split('/').pop()), j: jStr(d), r: JSON.parse(jStr(d)) }));

// ---------- sonuç ----------
const SONUC = { kontroller: [], notlar: [], zaman: {} }; let ok = 0, fail = 0;
const kontrol = (ad, k, x) => { SONUC.kontroller.push({ ad, ok: !!k, ...(k ? {} : { detay: x === undefined ? null : JSON.parse(JSON.stringify(x ?? null)) }) }); k ? ok++ : fail++;
  console.log((k ? '  PASS ' : '  FAIL ') + ad + (k ? '' : ' — ' + JSON.stringify(x ?? null).slice(0, 900))); };
const not = (m) => { SONUC.notlar.push(m); console.log('  NOT ' + m); };
const asama = (m) => { SONUC.kontroller.push({ asama: m }); console.log('\n== ' + m + ' =='); };
const yaz = () => fs.writeFileSync(S + '/k20kur/k20kur-sonuc.json', JSON.stringify(SONUC, null, 1));

// ---------- 1) staging paketi (depodaki index.html, DEPLOY YOK) + yerel sunucu ----------
const siteHtml = await (await fetch(STG_SITE + 'index.html')).text();
const SURUM_SITE = (siteHtml.match(/APP_SURUM = '([^']+)'/) || [])[1];
const cfgM = siteHtml.match(/staging:\s*(\{"apiKey"[^}]*\})/); if (!cfgM) { console.error('DUR: staging web ayarı staging sitesinden okunamadı'); process.exit(1); }
const PAKET = paketle({ yapilandirma: JSON.parse(cfgM[1]), cikti: fs.mkdtempSync(path.join(os.tmpdir(), 'iq-k20kur-paket-')) });
if (PAKET.proje !== STG) { console.error('DUR: paket projesi staging değil: ' + PAKET.proje); process.exit(1); }
const HOST = path.join(PAKET.cikti, 'hosting'), TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html';
  if (p === '/sw.js') { r.writeHead(404); return r.end(); }
  const f = path.join(HOST, path.normalize(p)); if (!f.startsWith(HOST) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TUR[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const SITE = `http://127.0.0.1:${srv.address().port}/`;
const surumDepo = (fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/APP_SURUM = '([^']+)'/) || [])[1];
not(`yeni sürüm cihazları: depodaki index.html (APP_SURUM ${surumDepo}) staging paketi olarak ${SITE} — staging sitesine deploy YOK; proje ${PAKET.proje}. Eski cihaz: ${STG_SITE} (APP_SURUM ${SURUM_SITE})`);

// ---------- 2) cihazlar ----------
const br = await chromium.launch(); const CANLI_ISTEK = [], SAYFA_HATA = [], KUR_ISTEK = [];
/* kur servisi: cihazın C.kur alanı { er, js } — değer varsa o JSON ile yanıtlanır, yoksa istek ENGELLENİR (ağ hatası = servis yanıt vermedi) */
async function baglam(C) { const c = await br.newContext({ serviceWorkers: 'block' });
  await c.route('**/*', r => { const u = r.request().url(); if (canli(decodeURIComponent(u))) { CANLI_ISTEK.push(C.kod + ' ' + u); return r.abort(); }
    const h = new URL(u).hostname, kur = C.kur || {};
    if (h === 'open.er-api.com') { KUR_ISTEK.push(C.kod + ' er ' + (kur.er ? 'yanıt' : 'engel')); return kur.er ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(kur.er) }) : r.abort(); }
    if (h === 'cdn.jsdelivr.net' && /currency-api/.test(u)) { KUR_ISTEK.push(C.kod + ' js ' + (kur.js ? 'yanıt' : 'engel')); return kur.js ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(kur.js) }) : r.abort(); }
    return r.continue(); });
  return c; }
async function sayfaAc(C, { saat = null } = {}) { const p = await C.ctx.newPage(); C.p = p; p.on('pageerror', e => SAYFA_HATA.push(C.kod + ': ' + e.message)); p.on('dialog', d => d.accept().catch(() => {}));
  if (saat != null) await p.clock.install({ time: saat });
  await p.goto(C.site); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof otoSenkron === 'function', null, { timeout: 40000 });
  const hata = await p.evaluate(async ([e, s]) => { try { bulutBaslat(); await firebase.auth().signInWithEmailAndPassword(e, s); return null; } catch (x) { return String((x && (x.code || '')) + ' ' + (x && x.message || x)); } }, [C.acc.e, C.acc.s]).catch(x => String(x));
  if (hata) return hata;
  C.r = await p.evaluate(async () => { await bulutProfilYukle();
    /* uygulamanın personel girişi (personelBaslat) ile aynı: personel rolü cihazın ekran rolü olur (kabul.mjs ile aynı adım) */ const r = bulutKul && bulutKul.rol; if (['ortak', 'magaza', 'depocu', 'fasontakip'].includes(r)) { db.rol = r; db.personelMod = true; save(); }
    const ok = await otoSenkron(); return { ok, mod: _b2 && _b2.mod, rol: canliRol(), ekranRol: db.rol, ortam: ORTAM, proje: firebase.app().options.projectId, lok: aktifLok, surum: APP_SURUM }; });
  if (C.r.ortam !== 'staging' || C.r.proje !== STG) throw new Error('ortam yanlış: ' + JSON.stringify(C.r));
  return null; }
async function cihaz(kod, hesapAd, lok, no, site) { const C = { kod, hesap: hesapAd, acc: HSP(hesapAd), site, kur: null }; C.ctx = await baglam(C);
  const h = await C.ctx.newPage(); await h.goto(site + 'manifest.webmanifest'); await h.evaluate(([n, lok]) => { localStorage.clear(); localStorage.setItem('iq_cihaz_no', String(n)); localStorage.setItem('iq_bulutMimari', '2'); if (lok) localStorage.setItem('iq_aktifLok', lok); }, [no, lok]); await h.close();
  const hata = await sayfaAc(C); if (hata) C.hata = hata; return C; }
const durum = (C) => C.p.evaluate(() => { if (!window._b2) return { b: 0, r: 0, h: 0, k: [] }; const d = _b2.m.durum(); return { b: d.bekleyen, r: d.reddedilen, h: d.hatali, k: d.kuyruk.filter(x => x.hata || x.durum === 'reddedildi').map(x => (x.durum + ':' + (x.hata || '')).slice(0, 200)) }; });
async function sakin(...CC) { for (const C of CC) { for (let i = 0; i < 400; i++) { await bekle(150); if (!(await durum(C)).b) break; } } await bekle(2500); }
const onayla = async (C) => { await bekle(250); for (let i = 0; i < 5; i++) { if (await C.p.locator('#cov.show').count()) { await C.p.click('#cYes'); await bekle(300); continue; }
  if (await C.p.locator('#kk-txt').count() && await C.p.locator('#kk-txt').isVisible()) { await C.p.fill('#kk-txt', 'SİL'); await C.p.evaluate(() => kritikOnayla()); await bekle(350); continue; } break; } };
const kapat = (C) => C.p.evaluate(() => { try { closeM(); } catch (e) {} });
async function bekleK(f, ms = 30000) { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await f(); if (v) return v; await bekle(400); } return v; }
const durRapor = async (m) => { console.log('DUR: ' + m); SONUC.dur = m; yaz(); try { await br.close(); } catch (e) {} srv.close(); fs.rmSync(PAKET.cikti, { recursive: true, force: true }); console.log(`${ok} PASS, ${fail + 1} FAIL`); process.exit(3); };
/* yerel kur: ayar alanları (sunucuyla aynı adlar) + uygulamanın gösterdiği para birimi zamanı (kurZamani: damga değerle uyuşmazsa 0) */
const yerelKur = (C) => C.p.evaluate(() => ({ kurUSD: db.kurUSD, kurEUR: db.kurEUR, kurTarih: db.kurTarih, kurDamgaUSD: db.kurDamgaUSD, kurDamgaEUR: db.kurDamgaEUR,
  tUSD: typeof kurZamani === 'function' ? kurZamani('USD') : null, tEUR: typeof kurZamani === 'function' ? kurZamani('EUR') : null }));
const ayarlar = (y) => Object.fromEntries(AYAR_K.map(k => [k, y[k] === undefined ? null : y[k]]));
const dmg = (d, v, t) => !!d && d.v === v && d.t === t;
/* gün sonu ekranındaki kur kutusu (v200): satırlar ve uygulamanın aynı zamanı nasıl yazdığı (yerel biçim farkı olmasın diye sayfada biçimlenir) */
const gsEkran = (C, gun) => C.p.evaluate((gun) => { gunSonuAc(gun == null ? gunGun0(Date.now()) : gun, 'L-merkez'); const t = (id) => ($(id) || {}).textContent || '';
  return { kur: t('gs-kur'), usd: t('gs-kur-USD'), eur: t('gs-kur-EUR'), uyari: t('gs-kur-uyari'), durum: t('gs-kur-durum'), top: t('gs-fark'), donuk: !!$('gs-donuk'), kn: JSON.parse(JSON.stringify(window._gsKn || {})),
    kaydetVar: [...document.querySelectorAll('#mB button')].some(b => /Günü Kaydet/.test(b.textContent)), girisKapali: ['nakitTL', 'nakitUSD', 'pos'].every(k => $('gs-' + k) && $('gs-' + k).disabled) }; }, gun);
const zamanMetni = (C, t) => C.p.evaluate((t) => _gsZaman(t), t);
/* alan sırasından bağımsız karşılaştırma: nesne anahtarları sıralanarak (iç içe) metne çevrilir; dizi sırası korunur */
const kanon = (v) => Array.isArray(v) ? v.map(kanon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, kanon(v[k])])) : v;
const esit = (a, b) => JSON.stringify(kanon(a)) === JSON.stringify(kanon(b));

// ================= HAZIRLIK =================
const KUR0 = sunucuKur(); SONUC.baslangicKur = KUR0; not('başlangıç sunucu kur ayarları: ' + JSON.stringify(KUR0));
const A = await cihaz('A', 'Yönetici', 'L-merkez', 11, SITE); if (A.hata) await durRapor('Yönetici girişi reddedildi: ' + A.hata.slice(0, 200));
const B = await cihaz('B', 'Merkez mağaza', 'L-merkez', 21, SITE); if (B.hata) await durRapor('Merkez mağaza girişi reddedildi: ' + B.hata.slice(0, 200));
const D = await cihaz('D', 'Yönetici', 'L-merkez', 12, SITE); if (D.hata) await durRapor('ikinci Yönetici oturumu reddedildi: ' + D.hata.slice(0, 200));
kontrol(`A ve D (Yönetici, iki ayrı oturum) ile B (Merkez mağaza) yerel (depodaki sürüm) uygulamasından staging'e bağlandı (Bulut 2: ${A.r.mod} / ${D.r.mod} / ${B.r.mod}; roller ${A.r.rol} / ${D.r.rol} / ${B.r.rol})`,
  [A, D, B].every(C => C.r.ok && C.r.surum === surumDepo) && A.r.rol === 'admin' && D.r.rol === 'admin' && B.r.rol === 'magaza' && B.r.ekranRol === 'magaza', { A: A.r, D: D.r, B: B.r });
await sakin(A, D, B);

// ================= AŞAMA 1 — eski veri: para birimi zamanı yok =================
asama('1 · eski veri: para birimi zamanı bilinmiyor');
const s1 = sunucuKur();
kontrol('sunucuda kur damgası YOK (kurDamgaUSD / kurDamgaEUR belgesi yok); cihazların açılışı kuru değiştirmedi (kur servisi kapalı)', s1.kurDamgaUSD === undefined && s1.kurDamgaEUR === undefined && esit(s1, KUR0), { s1, KUR0 });
const yA1 = await yerelKur(A), yB1 = await yerelKur(B);
kontrol(`iki cihazda kur sunucuyla aynı ($ ${s1.kurUSD} · € ${s1.kurEUR}), para birimi zamanı yok`, [yA1, yB1].every(y => y.kurUSD === s1.kurUSD && y.kurEUR === s1.kurEUR && y.tUSD === 0 && y.tEUR === 0), { yA1, yB1 });
let eA = await gsEkran(A); await kapat(A); let eB = await gsEkran(B); await kapat(B);
kontrol('gün sonu ekranında (A ve B) iki kurun zamanı "zamanı bilinmiyor"; güncelmiş gibi gösterilmiyor; uyarı var', [eA, eB].every(e => /zamanı bilinmiyor/.test(e.usd) && /zamanı bilinmiyor/.test(e.eur) && /Dolar ve Euro/.test(e.uyari) && !/önce\)/.test(e.kur)), { A: eA, B: eB });

// ================= AŞAMA 2 — A: kur servisi yalnız DOLAR verir =================
asama('2 · kısmi güncelleme (A): servis yalnız dolar (41) verir');
A.kur = { er: { result: 'success', rates: { TRY: 41 } }, js: null };
await A.p.evaluate(() => gunSonuAc(gunGun0(Date.now()), 'L-merkez')); await A.p.evaluate(() => gsKurYenile()); await bekle(1500);
const d2 = await A.p.evaluate(() => (($('gs-kur-durum') || {}).textContent || '')); await kapat(A); A.kur = null;
await sakin(A); await bekle(2000);
const yA2 = await yerelKur(A), s2 = sunucuKur(); const tA = yA2.tUSD; SONUC.zaman.tA = tA;
kontrol('A ekranında "Euro kuru güncellenemedi" açıkça yazıyor', /Euro kuru güncellenemedi/.test(d2), d2);
kontrol('sunucu: dolar 41 + dolar damgası {41, A\'nın zamanı}, ortak kurTarih = dolar zamanı; EURO kuru (' + KUR0.kurEUR + ') DEĞİŞMEDİ ve euro damgası YOK',
  s2.kurUSD === 41 && tA > 0 && dmg(s2.kurDamgaUSD, 41, tA) && s2.kurTarih === tA && s2.kurEUR === KUR0.kurEUR && s2.kurDamgaEUR === undefined, { s2, yA2 });

// ================= AŞAMA 3 — B: iki cihaz arasında korunma =================
asama('3 · iki cihaz arası korunma (B)');
const yB3 = await bekleK(async () => { const y = await yerelKur(B); return y.kurUSD === 41 && y.tUSD === tA ? y : null; }, 40000) || await yerelKur(B);
kontrol('B, A\'nın dolar kurunu ve dolar zamanını AYNEN aldı (41, aynı zaman damgası); euro zamanı B\'de de yok', yB3.kurUSD === 41 && yB3.tUSD === tA && dmg(yB3.kurDamgaUSD, 41, tA) && yB3.tEUR === 0 && yB3.kurEUR === KUR0.kurEUR, yB3);
eB = await gsEkran(B); await kapat(B); const zA_B = await zamanMetni(B, tA);
kontrol(`B gün sonu ekranı: dolar satırı A\'nın zamanını gösteriyor (${zA_B}), uyarısız; euro satırı "zamanı bilinmiyor"`, eB.usd.includes(zA_B) && !/eski|bilinmiyor/.test(eB.usd) && /zamanı bilinmiyor/.test(eB.eur) && /Euro/.test(eB.uyari) && !/Dolar/.test(eB.uyari), eB);

// ================= AŞAMA 4 — B: elle YALNIZ euro =================
asama('4 · ters yön (B): elle yalnız euro (46)');
await B.p.evaluate(() => { formKur(); $('k-usd').value = ''; $('k-eur').value = '46'; kaydetKur(); }); await sakin(B); await bekle(2000);
const yB4 = await yerelKur(B), s4 = sunucuKur(); const tB = yB4.tEUR; SONUC.zaman.tB = tB;
kontrol('sunucu: euro 46 + B\'nin euro zamanı; DOLAR kuru (41), dolar zamanı ve ortak kurTarih B\'nin eski görünümüyle EZİLMEDİ', s4.kurEUR === 46 && tB > tA && dmg(s4.kurDamgaEUR, 46, tB) && s4.kurUSD === 41 && dmg(s4.kurDamgaUSD, 41, tA) && s4.kurTarih === tA, { s4, yB4 });
const yA4 = await bekleK(async () => { const y = await yerelKur(A); return y.kurEUR === 46 && y.tEUR === tB ? y : null; }, 40000) || await yerelKur(A);
kontrol('A, B\'nin euro kurunu ve zamanını aldı; A\'nın dolar zamanı aynı kaldı', yA4.kurEUR === 46 && yA4.tEUR === tB && yA4.kurUSD === 41 && yA4.tUSD === tA, yA4);

// ================= AŞAMA 5 — eşzamanlı kısmi güncelleme =================
asama('5 · eşzamanlı: A servisle yalnız doları (42), B elle yalnız euroyu (47) aynı anda günceller');
A.kur = { er: { result: 'success', rates: { TRY: 42 } }, js: null };
const [r5A] = await Promise.all([A.p.evaluate(() => kurCek()), B.p.evaluate(() => { formKur(); $('k-usd').value = ''; $('k-eur').value = '47'; kaydetKur(); return true; })]);
A.kur = null; await sakin(A, B); await bekle(3000);
const yA5 = await yerelKur(A), yB5 = await yerelKur(B), s5 = sunucuKur(); const tA2 = yA5.tUSD, tB2 = yB5.tEUR; SONUC.zaman.tA2 = tA2; SONUC.zaman.tB2 = tB2;
kontrol('A\'nın kur alma sonucu {USD: alındı, EUR: alınamadı}', r5A && r5A.USD === true && r5A.EUR === false, r5A);
kontrol('sunucuda dört değer de var, hiçbiri kaybolmadı: dolar 42 + A\'nın zamanı, euro 47 + B\'nin zamanı', s5.kurUSD === 42 && dmg(s5.kurDamgaUSD, 42, tA2) && tA2 > tA && s5.kurEUR === 47 && dmg(s5.kurDamgaEUR, 47, tB2) && tB2 > tB && s5.kurTarih === tA2, { s5, yA5, yB5 });
const yA5b = await bekleK(async () => { const a = await yerelKur(A), b = await yerelKur(B); return esit(a, b) && a.kurEUR === 47 && a.kurUSD === 42 && a.tUSD === tA2 && a.tEUR === tB2 ? [a, b] : null; }, 40000);
kontrol('iki cihaz aynı sonuca ulaştı (kurlar, damgalar ve gösterilen iki zaman sunucuyla aynı)', !!yA5b && esit(ayarlar(yA5b[0]), ayarlar(s5)), { yA5b, s5 });

// ================= AŞAMA 6 — gün sonu kaydı =================
asama('6 · gün sonu kaydı (A, Merkez): 3 Tişört kartla 300 TL + 1 Tişört nakit 100 TL; sayım: ₺100, $1 (beklenen 0), POS 300');
const satis = (C, o) => C.p.evaluate(async (o) => { db.satisTaslak = null; formSatis(); musSec(o.mid); for (const k of o.kalemler) { urunSec(k.uid); const u = urun(k.uid); renkObjs(u).forEach((r, i) => { const el = $('rq-' + i); if (el) el.value = r.ad === k.renk ? String(k.adet) : '0'; }); sepEkle(); }
  sOdemeler.splice(0, sOdemeler.length); for (const x of o.odemeler) { odemeEkle(); const i = sOdemeler.length - 1; odemeSet(i, 'tur', x.tur); odemeSet(i, 'pb', x.pb || 'TL'); odemeSet(i, 'tutar', x.tutar); if (x.hesapId) odemeSet(i, 'hesapId', x.hesapId); if (x.posId) odemeSet(i, 'posId', x.posId); }
  const once = new Set(db.satislar.map(s => s.id)); kaydetSatis(); try { closeM(); } catch (e) {} return (db.satislar.find(s => !once.has(s.id)) || {}).id || null; }, o);
await A.p.evaluate(() => { if (aktifLok !== 'L-merkez') setAktifLok('L-merkez'); });
const kartId = await satis(A, { mid: 9101, kalemler: [{ uid: 9302, renk: 'Beyaz', adet: 3 }], odemeler: [{ tur: 'Kredi Kartı', tutar: 300, posId: 'P-merkez' }] }); await onayla(A); await sakin(A);
const nakitId = await satis(A, { mid: 9101, kalemler: [{ uid: 9302, renk: 'Beyaz', adet: 1 }], odemeler: [{ tur: 'Nakit', tutar: 100, hesapId: 9201 }] }); await onayla(A); await sakin(A); await bekle(2000);
SONUC.satislar = { kartId, nakitId };
kontrol('iki satış sunucuda (kart 300 TL, nakit 100 TL, Merkez)', !!kartId && !!nakitId && !!skJ('satislar', kartId) && !!skJ('satislar', nakitId), { kartId, nakitId });
const GUN6 = await A.p.evaluate(() => gunGun0(Date.now())); SONUC.zaman.gun = GUN6;
const BEK6 = { nakitTL: 100, nakitUSD: 0, nakitEUR: 0, pos: 300, havale: 0, cek: 0 }, SAY6 = { nakitTL: 100, nakitUSD: 1, pos: 300 }, FARK6 = 1 * 42;   /* bağımsız defter */
const knA = await A.p.evaluate((g) => JSON.parse(JSON.stringify(gunSonuHesap(g, 'L-merkez').kn)), GUN6);
kontrol('uygulamanın beklenen değerleri bağımsız defterle aynı (₺100 nakit, $0, €0, POS 300)', esit(knA, BEK6), { app: knA, defter: BEK6 });
await A.p.evaluate(([g, s]) => { gunSonuAc(g, 'L-merkez'); for (const [k, v] of Object.entries(s)) $('gs-' + k).value = String(v); gsFark(); gunSonuKaydet(); }, [GUN6, SAY6]); await onayla(A); await sakin(A); await bekle(3000);
const gsK = skHepsi('gunSonu').filter(x => x.r.tip !== 'kapanis' && x.r.key === 'L-merkez' && x.r.gun === GUN6);
const R0 = gsK.length === 1 ? gsK[0].j : null, rec = R0 && JSON.parse(R0); SONUC.kayit = rec;
kontrol(`sunucudaki kayıt: fark +${FARK6} ($1 fazla × 42), sayım ve beklenen bağımsız defterle aynı, kur {USD 42, EUR 47}, para birimi zamanları ayrı (dolar = A, euro = B)`,
  !!rec && rec.fark === FARK6 && esit(rec.beklenen, BEK6) && esit(rec.sayim, SAY6) && esit(rec.kur, { USD: 42, EUR: 47 }) && esit(rec.kurZaman, { USD: tA2, EUR: tB2 }), { adet: gsK.length, rec });
const yerelGs = (C, g) => C.p.evaluate((g) => { const r = (db.gunSonu || []).find(x => x.tip !== 'kapanis' && x.key === 'L-merkez' && x.gun === g); return r ? JSON.parse(JSON.stringify(r)) : null; }, g);
const recD = await bekleK(() => yerelGs(D, GUN6), 40000), recA = await yerelGs(A, GUN6);
const GS_ALAN = ['id', 'gun', 'key', 'lokId', 'sayim', 'beklenen', 'sayilanNakit', 'beklenenNakit', 'fark', 'kur', 'kurZaman'], gsSec = (x) => x && Object.fromEntries(GS_ALAN.map(k => [k, x[k] === undefined ? null : x[k]]));
kontrol('ikinci Yönetici oturumu (D) kaydı aldı; A ve D\'deki kayıt sunucudakiyle alan alan AYNI (kur, para birimi zamanları, fark, sayım, beklenen)', !!rec && !!recD && !!recA && esit(gsSec(recD), gsSec(rec)) && esit(gsSec(recA), gsSec(rec)), { rec: gsSec(rec), recA: gsSec(recA), recD: gsSec(recD) });
not('kayıt tümüyle (meta alanlar dahil) aynı mı: A ' + esit(recA, rec) + ', D ' + esit(recD, rec));
/* güvenlik: mağaza rolü kasa bölümünü okuyamaz (firestore.v2.rules okur()); D kaydı aldıktan sonra B'de hâlâ yok ve doğrudan okuma reddedilir */
const gB6 = await B.p.evaluate((g) => ({ kayit: (db.gunSonu || []).filter(x => x.gun === g).length, kasaGorur: canSee('kasa') }), GUN6);
kontrol('Merkez mağaza (B): gün sonu kaydı cihaza GELMEDİ ve kasa ekranı yetkisi yok (doğru güvenlik davranışı)', gB6.kayit === 0 && gB6.kasaGorur === false, gB6);
const okuB = await B.p.evaluate(async (id) => { const r = {}; for (const [ad, f] of [['belge', () => firebase.firestore().doc('isletme/iqbasics/k_gunSonu/' + id).get()], ['liste', () => firebase.firestore().collection('isletme/iqbasics/k_gunSonu').limit(1).get()]]) {
  try { const x = await f(); r[ad] = 'OKUDU:' + (x.exists !== undefined ? x.exists : x.size); } catch (e) { r[ad] = e && e.code || String(e); } } return r; }, gsK.length === 1 ? gsK[0].id : 'yok');
kontrol('Merkez mağaza (B): gün sonu kaydını doğrudan okuma denemesi sunucuda REDDEDİLDİ (belge ve liste: permission-denied)', okuB.belge === 'permission-denied' && okuB.liste === 'permission-denied', okuB);
yaz();

// ================= AŞAMA 8 — eski sürüm cihaz kuru değiştirir (saat ileri alınmadan) =================
asama(`8 · eski sürüm cihaz (C: Yönetici, staging sitesi ${SURUM_SITE}) kuru elle değiştirir: dolar 40 (testten önceki eski değer), euro 48`);
const Cc = await cihaz('C', 'Yönetici', 'L-merkez', 13, STG_SITE); if (Cc.hata) await durRapor('eski cihaz girişi reddedildi: ' + Cc.hata.slice(0, 200));
kontrol(`C eski sürümle bağlandı (${Cc.r.surum}, Bulut 2 ${Cc.r.mod})`, Cc.r.ok && Cc.r.surum !== surumDepo && Cc.r.rol === 'admin', Cc.r);
await sakin(Cc);
await Cc.p.evaluate(() => { formKur(); $('k-usd').value = '40'; $('k-eur').value = '48'; kaydetKur(); }); await sakin(Cc); await bekle(2000);
const s8 = sunucuKur(), dC = await durum(Cc); const tC = s8.kurTarih; SONUC.zaman.tC = tC;
kontrol('eski cihazın işlemi kabul edildi; sunucu: dolar 40, euro 48, ortak kurTarih = eski cihazın zamanı', !dC.r && !dC.h && s8.kurUSD === 40 && s8.kurEUR === 48 && tC > tB2, { s8, dC });
not('eski cihaz kur damgasını bilmez: sunucuda kurDamgaUSD = ' + JSON.stringify(s8.kurDamgaUSD) + ' (A, aşama 5), kurDamgaEUR = ' + JSON.stringify(s8.kurDamgaEUR) + ' (B, aşama 5), kurTarih = ' + tC + ' (C)');
const yA8 = await bekleK(async () => { const y = await yerelKur(A); return y.kurUSD === 40 && y.kurEUR === 48 ? y : null; }, 40000) || await yerelKur(A);
const m8 = await A.p.evaluate(() => ({ zU: kurZamani('USD'), zE: kurZamani('EUR'), oto: kurOtoGuncellensinMi() }));
eA = await gsEkran(A); await kapat(A); const zEskiU = await zamanMetni(A, tA2), zEskiE = await zamanMetni(A, tB2);
SONUC.eskiCihaz = { yA8, m8, ekran: eA };
kontrol('yeni sürüm (A) eski cihazın yazdığı kuru aldı (40 / 48)', yA8.kurUSD === 40 && yA8.kurEUR === 48, yA8);
const dogruU = m8.zU === 0 || m8.zU >= tC, dogruE = m8.zE === 0 || m8.zE >= tC;
kontrol('yeni sürüm dolar kurunun (40) zamanını eski damgayla (aşama 5) GÜNCEL göstermiyor: zaman ya "bilinmiyor" ya da eski cihazın değişiklik anı', dogruU && (m8.zU !== 0 || /zamanı bilinmiyor/.test(eA.usd)) && !(m8.zU === tA2 && eA.usd.includes(zEskiU)),
  { kurZamaniUSD: m8.zU, eskiDamga: tA2, eskiCihazZamani: tC, ekranDolar: eA.usd });
kontrol('yeni sürüm euro kurunun (48) zamanını eski damgayla (aşama 5) GÜNCEL göstermiyor', dogruE && (m8.zE !== 0 || /zamanı bilinmiyor/.test(eA.eur)) && !(m8.zE === tB2 && eA.eur.includes(zEskiE)),
  { kurZamaniEUR: m8.zE, eskiDamga: tB2, eskiCihazZamani: tC, ekranEuro: eA.eur });
await sakin(A, D, B); yaz();

// ================= AŞAMA 8b — eski cihaz AYNI değeri yeniden yazar =================
asama('8b · A elle dolar 42 girer (damga); eski cihaz (C) dolar kurunu AYNI değerle (42) yeniden kaydeder');
await A.p.evaluate(() => { formKur(); $('k-usd').value = '42'; $('k-eur').value = ''; kaydetKur(); }); await sakin(A); await bekle(2000);
const yS = await yerelKur(A), tS = yS.tUSD; SONUC.zaman.tS = tS;
kontrol('A: dolar 42 + damga {42, A\'nın zamanı}; gösterilen zaman = bu an', yS.kurUSD === 42 && tS > tC && dmg(yS.kurDamgaUSD, 42, tS), yS);
await bekleK(() => Cc.p.evaluate(() => db.kurUSD === 42 ? true : null), 40000);
const eskiYaz = async (u, e) => { await Cc.p.evaluate(([u, e]) => { formKur(); $('k-usd').value = String(u); $('k-eur').value = String(e); kaydetKur(); }, [u, e]); await sakin(Cc); await bekle(2000); return sunucuKur(); };
const s8b = await eskiYaz(42, 48); const tC2 = s8b.kurTarih; SONUC.zaman.tC2 = tC2;
const yA8b = await bekleK(async () => { const y = await yerelKur(A); return y.kurTarih === tC2 ? y : null; }, 40000) || await yerelKur(A);
eA = await gsEkran(A); await kapat(A); const zS = await zamanMetni(A, tS);
kontrol('sunucu: ortak kurTarih eski cihazın yeni yazma anı, dolar damgası DEĞİŞMEDİ {42, A\'nın anı}', tC2 > tS && s8b.kurUSD === 42 && dmg(s8b.kurDamgaUSD, 42, tS), s8b);
kontrol(`A: dolar zamanı 42\'nin DOĞRULANDIĞI an (${zS}); eski cihazın daha yeni yazma anı gösterilmez`, yA8b.kurTarih === tC2 && yA8b.tUSD === tS && eA.usd.includes(zS) && yA8b.tUSD < tC2, { yA8b, ekran: eA.usd });

// ================= AŞAMA 8c — değer değişir ve eski hâline döner =================
asama('8c · eski cihaz dolar kurunu 40 yapar, sonra yeniden 42 yapar');
await eskiYaz(40, 48);
const yA8c1 = await bekleK(async () => { const y = await yerelKur(A); return y.kurUSD === 40 ? y : null; }, 40000) || await yerelKur(A);
eA = await gsEkran(A); await kapat(A);
kontrol('dolar 40 olunca A\'da zaman BİLİNMİYOR, ekranda "zamanı bilinmiyor" + uyarı', yA8c1.tUSD === 0 && /zamanı bilinmiyor/.test(eA.usd) && /Dolar/.test(eA.uyari), { yA8c1, ekran: eA });
await eskiYaz(42, 48);
const yA8c2 = await bekleK(async () => { const y = await yerelKur(A); return y.kurUSD === 42 ? y : null; }, 40000) || await yerelKur(A);
eA = await gsEkran(A); await kapat(A);
kontrol(`dolar 42\'ye dönünce A 42\'nin gerçek doğrulanma anını (${zS}) gösterir — eski cihazın yazma anını değil, daha yeni bir zamanı değil`, yA8c2.tUSD === tS && eA.usd.includes(zS) && yA8c2.tUSD < yA8c2.kurTarih, { yA8c2, ekran: eA.usd });

// ================= AŞAMA 8d — iki Yönetici aynı anda dolar kurunu farklı değerle yazar =================
asama('8d · A (42,50) ve D (42,70) aynı anda elle dolar kuru yazar');
await Promise.all([A.p.evaluate(() => { formKur(); $('k-usd').value = '42.5'; $('k-eur').value = ''; kaydetKur(); }), D.p.evaluate(() => { formKur(); $('k-usd').value = '42.7'; $('k-eur').value = ''; kaydetKur(); })]);
await sakin(A, D); await bekle(3000);
const s8d = sunucuKur();
const y8d = await bekleK(async () => { const y = await Promise.all([A, D, B].map(yerelKur)); return y.every(x => esit(ayarlar(x), ayarlar(s8d))) ? y : null; }, 40000) || await Promise.all([A, D, B].map(yerelKur));
const tutarli = (y) => y.tUSD === 0 || (dmg(y.kurDamgaUSD, y.kurUSD, y.tUSD));
kontrol('sunucuda dolar 42,50 ya da 42,70; A, D ve B sunucuyla aynı (değer + damga)', [42.5, 42.7].includes(s8d.kurUSD) && y8d.every(x => esit(ayarlar(x), ayarlar(s8d))), { s8d, y8d });
kontrol('üç cihazda gösterilen dolar zamanı ya "bilinmiyor" ya da EKRANDAKİ değerin kendi damgası (başka değerin zamanı asla)', y8d.every(tutarli) && (s8d.kurDamgaUSD ? (s8d.kurDamgaUSD.v === s8d.kurUSD) === (y8d[0].tUSD > 0) : y8d[0].tUSD === 0),
  y8d.map(x => ({ kurUSD: x.kurUSD, damga: x.kurDamgaUSD, t: x.tUSD })));
not('8d sonucu: dolar ' + s8d.kurUSD + ', damga ' + JSON.stringify(s8d.kurDamgaUSD) + ' → ' + (y8d[0].tUSD ? 'tutarlı, zaman gösteriliyor' : 'zaman bilinmiyor'));
await sakin(A, D, B, Cc); yaz();

// ================= AŞAMA 7 — geçmiş gün değişmez (A ve B'nin saati 1 gün ileri) =================
asama('7 · geçmiş gün: A, D ve B\'nin saati 1 gün ileri; o günün kartlı satışı iptal, kur değişir; kayıt ve kilitli görünüm (A ve D) değişmez');
const T1 = Date.now() + GUN;
for (const C of [A, D, B]) { await C.p.close(); const h = await sayfaAc(C, { saat: T1 }); if (h) await durRapor(C.kod + ' saat ileri alınınca yeniden bağlanamadı: ' + h.slice(0, 200)); }
await sakin(A, D, B);
const bugun7 = await A.p.evaluate(() => gunGun0(Date.now()));
kontrol('A, D ve B\'de "bugün" = kayıt gününden sonraki gün (kayıt artık geçmiş gün)', bugun7 === GUN6 + GUN && (await D.p.evaluate(() => gunGun0(Date.now()))) === GUN6 + GUN && (await B.p.evaluate(() => gunGun0(Date.now()))) === GUN6 + GUN, { bugun7, GUN6 });
await A.p.evaluate((id) => silSatis(id), kartId); await onayla(A); await sakin(A); await bekle(2000);
const kartSon = JSON.parse(skJ('satislar', kartId) || 'null');
kontrol('kayıt gününün kartlı satışı (300 TL) sunucuda İPTAL', !!kartSon && kartSon.iptal === true, kartSon && { iptal: kartSon.iptal, iptalTarih: kartSon.iptalTarih });
await A.p.evaluate(() => { formKur(); $('k-usd').value = '43'; $('k-eur').value = ''; kaydetKur(); }); await sakin(A); await bekle(2000);
const s7 = sunucuKur(); kontrol('kur yeniden değişti (dolar 43)', s7.kurUSD === 43, s7);
const canli7 = await A.p.evaluate((g) => JSON.parse(JSON.stringify(gunSonuHesap(g, 'L-merkez').kn)), GUN6);
kontrol('(sorunun kanıtı) kayıt gününün CANLI hesabı artık farklı: POS 0 (iptal edilen 300 düştü)', canli7.pos === 0 && canli7.nakitTL === 100, canli7);
const gsK7 = skHepsi('gunSonu').filter(x => x.r.tip !== 'kapanis' && x.r.key === 'L-merkez' && x.r.gun === GUN6);
kontrol('sunucudaki gün sonu kaydı BİT BİT aynı (iptal ve kur değişikliği kaydı değiştirmedi)', gsK7.length === 1 && gsK7[0].j === R0, { adet: gsK7.length, once: R0, sonra: gsK7[0] && gsK7[0].j });
for (const C of [A, D]) { if (C === D) await bekleK(() => D.p.evaluate((id) => { const s = db.satislar.find(x => x.id === id); return s && s.iptal ? true : null; }, kartId), 40000);
  const e = await gsEkran(C, GUN6); const ksay = await C.p.evaluate(() => { const once = JSON.stringify(db.gunSonu); gunSonuKaydet(); return once === JSON.stringify(db.gunSonu); }); await kapat(C);
  kontrol(`${C.kod}: kayıt günü KİLİTLİ açılıyor — beklenen kayıttaki ₺100 / POS 300 (canlı 0 değil), fark +42, kur kutusu kayıttaki $ 42 / € 47 (bugünkü 43 / 48 değil), giriş kapalı, kaydet yok`,
    e.donuk && e.kn.pos === 300 && e.kn.nakitTL === 100 && /42/.test(e.top) && /fazla/.test(e.top) && /42,00/.test(e.usd) && /47,00/.test(e.eur) && !/43,00|48,00/.test(e.kur) && e.girisKapali && !e.kaydetVar && ksay, e); }
const gsK7b = skHepsi('gunSonu').filter(x => x.r.tip !== 'kapanis' && x.r.key === 'L-merkez' && x.r.gun === GUN6);
kontrol('kaydetme denemesinden sonra da sunucudaki kayıt bit bit aynı', gsK7b.length === 1 && gsK7b[0].j === R0);
const gB7 = await B.p.evaluate((g) => (db.gunSonu || []).filter(x => x.gun === g).length, GUN6);
kontrol('Merkez mağaza (B): ertesi gün de gün sonu kaydı cihazda yok (kasa bölümü mağaza rolüne kapalı)', gB7 === 0, gB7);

// ================= SON =================
asama('SON');
await sakin(A, D, B, Cc);
for (const C of [A, D, B, Cc]) { const d = await durum(C); kontrol(`${C.kod}: bekleyen / reddedilen / hatalı işlem yok`, !d.b && !d.r && !d.h, d); }
kontrol('canlı projeye giden istek: 0 (tarayıcıda engellenen: ' + CANLI_ISTEK.length + ')', CANLI_ISTEK.length === 0, CANLI_ISTEK.slice(0, 5));
kontrol('sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 10));
not('kur servisi istekleri: ' + KUR_ISTEK.length + ' (' + [...new Set(KUR_ISTEK)].join(', ') + ')');
await br.close(); srv.close(); fs.rmSync(PAKET.cikti, { recursive: true, force: true }); yaz();
console.log(`\n${ok} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
