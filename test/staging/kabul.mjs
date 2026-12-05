// IQ BASICS — K1–K22 KABUL TESTLERİ, GERÇEK STAGING (Firebase staging projesi, Spark). Uygulamanın gerçek ekran fonksiyonları, 8 gerçek hesap.
// CI'da ÇALIŞMAZ (dosya adı *.test.mjs değil); ağ, staging projesi ve yetki gerektirir. Ayrıntı: test/staging/OKU.md
// Beklenenler BAĞIMSIZ defterde iş girdilerinden (adet × fiyat, kur, komisyon, ücret) hesaplanır; gerçekleşen = staging Firestore özetlerindeki değişim
// (REST, koruma.mjs). Canlıya giden her istek tarayıcıda engellenir ve sayılır. Uygulama kodunu DEĞİŞTİRMEZ; staging VERİSİNE yazar — önce yedek alın,
// sonra geri yükleyin (yedek.mjs). Depoda parola / anahtar YOK: hesaplar staging/test-hesaplari.local.md (git'e girmez), yetki FIREBASE_TOKEN.
// Kullanım (depo kökünden): node test/staging/kabul.mjs [son-bölüm, ör. K5]   → sonuçlar: $IQ_STAGING_CIKTI/kabul-sonuc.json (varsayılan geçici klasör)
import { chromium } from 'playwright'; import { spawnSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import crypto from 'crypto'; import { fileURLToPath } from 'url';
const BURA = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(BURA, '../..'), KORUMA = path.join(BURA, 'koruma.mjs');
const S = process.env.IQ_STAGING_CIKTI || fs.mkdtempSync(path.join(os.tmpdir(), 'iq-staging-kabul-')), G = os.tmpdir(); fs.mkdirSync(S + '/kabul', { recursive: true });
const STG = process.env.IQ_STAGING_PROJE || 'iq-basics-staging';
if (STG === 'iq-basics' || !/(staging|test)/.test(STG)) { console.error('DUR: staging proje kimliği geçersiz: ' + STG); process.exit(1); }
const SITE = process.env.IQ_STAGING_SITE || `https://${STG}.web.app/`, DOK = `https://firestore.googleapis.com/v1/projects/${STG}/databases/(default)/documents`, KOK = DOK + '/isletme/iqbasics';
console.log('çıktı klasörü: ' + S);
const SON = process.argv[2] || 'SON', SIRA = ['S0', 'Y', 'K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8', 'K9', 'K10', 'K11', 'K12', 'K13', 'K14', 'K15', 'K16', 'K18', 'K19', 'K17', 'K20', 'K22', 'K21', 'SON'];
const calis = (k) => SIRA.indexOf(k) <= SIRA.indexOf(SON) || k === 'SON';
const bekle = (ms) => new Promise(r => setTimeout(r, ms));
const canli = (u) => /(^|[^a-z0-9-])iq-basics(?![a-z0-9-])/i.test(u);

// ---------- hesaplar (parolalar git dışı yerel dosyadan; ekrana yazılmaz) ----------
const MD = fs.readFileSync(path.join(ROOT, 'staging/test-hesaplari.local.md'), 'utf8');
const HSP = (ad) => { const m = MD.match(new RegExp('\\| ' + ad + ' \\| `([^`]+)` \\| `([^`]+)`')); if (!m) throw new Error('hesap yok: ' + ad); return { ad, e: m[1], s: m[2] }; };

// ---------- REST (yalnız koruma.mjs üzerinden; URL'de staging kimliği zorunlu) ----------
const rest = (m, url, govde) => { let f; if (govde) { f = path.join(G, 'govde-' + crypto.randomUUID() + '.json'); fs.writeFileSync(f, JSON.stringify(govde)); }
  const r = spawnSync('node', [KORUMA, 'rest', m, url, ...(f ? [f] : [])], { encoding: 'utf8', maxBuffer: 256 << 20 }); if (f) fs.rmSync(f);
  const i = r.stdout.indexOf('\n'), ilk = r.stdout.slice(0, i); if (ilk !== 'HTTP 200') { if (/HTTP 404/.test(ilk)) return null; throw new Error('REST ' + m + ' ' + url + ' → ' + (r.stdout + r.stderr).slice(0, 300)); }
  const g = r.stdout.slice(i + 1).trim(); return g ? JSON.parse(g) : {}; };
const sayiF = (f) => f ? +(f.integerValue ?? f.doubleValue ?? 0) : 0;
function liste(kol) { const out = []; let tok = ''; for (;;) { const j = rest('GET', kol + '?pageSize=300' + (tok ? '&pageToken=' + encodeURIComponent(tok) : '')); if (!j) return out; out.push(...(j.documents || [])); if (!j.nextPageToken) return out; tok = j.nextPageToken; } }
const ilgili = (k) => /^[uchm]\|/.test(k);
function ozetHepsi() { const m = new Map(); for (const d of liste(KOK + '/ozet')) { const k = d.name.split('/').pop(); const v = sayiF((d.fields || {}).deger); if (v) m.set(k, v); } return m; }
const sk = (L, id) => { const d = rest('GET', KOK + '/k_' + L + '/' + encodeURIComponent(String(id))); const j = d && d.fields && d.fields.j && d.fields.j.stringValue; return j ? JSON.parse(j) : null; };
const skHepsi = (L) => liste(KOK + '/k_' + L).map(d => d.fields && d.fields.j && d.fields.j.stringValue ? JSON.parse(d.fields.j.stringValue) : null).filter(Boolean);
const isletmeYaz = (alanlar) => rest('PATCH', KOK + '?' + Object.keys(alanlar).map(a => 'updateMask.fieldPaths=' + a).join('&'), { fields: Object.fromEntries(Object.entries(alanlar).map(([k, v]) => [k, { integerValue: String(v) }])) });

// ---------- kimlikler (staging/ornek-isletme.json) ----------
const U_G = 9301, U_T = 9302, U_P = 9303, R = { gSiyah: 'r_5a6e0001-0000-4000-8000-000000000001', gBeyaz: 'r_5a6e0002-0000-4000-8000-000000000002', tBeyaz: 'r_5a6e0003-0000-4000-8000-000000000003', tGri: 'r_5a6e0004-0000-4000-8000-000000000004', pLac: 'r_5a6e0005-0000-4000-8000-000000000005' };
const C_TL = 9101, C_USD = 9102, C_EUR = 9103, C_P1 = 9104, C_P2 = 9105, T_KUM = 9111, F_KES = 9121, F_DIK = 9122, F_UTU = 9123, HAM = 7301;
const H = { mTL: 9201, mUSD: 9202, mEUR: 9203, mBanka: 9204, bTL: 9205, bUSD: 9206, bBanka: 9207, bEUR: 9208, ana: 9209 };
const KUR = { USD: 40, EUR: 45 };
const SK = (uid, rid, lok) => `u|${uid}|${encodeURIComponent('r:' + rid)}|${encodeURIComponent(lok)}`;
const GK = (uid, rid, lok, b) => SK(uid, rid, lok + '~K:' + b);
const CK = (id) => `c|${id}|bakiye`, CKU = (id) => `c|${id}|bakiyeUSD`, CKE = (id) => `c|${id}|bakiyeEUR`, HK = (id) => `h|${id}|bakiye`;
const MONEY = (x) => Math.round(x * 100), ADET = (n) => Math.round(n * 1000);
const vade = (gun) => new Date(Date.now() + gun * 864e5).toISOString().slice(0, 10);

// ---------- sonuç defteri ----------
const SONUC = {}; let AKTIF = null;
const kontrol = (ad, ok, x) => { const r = SONUC[AKTIF]; r.kontroller.push({ ad, ok: !!ok, ...(ok ? {} : { detay: x === undefined ? null : JSON.parse(JSON.stringify(x ?? null)) }) }); console.log((ok ? '  PASS ' : '  FAIL ') + ad + (ok ? '' : ' — ' + JSON.stringify(x ?? null).slice(0, 600))); };
const engel = (ad, neden) => { SONUC[AKTIF].engel.push({ ad, neden }); console.log('  BLOCKED ' + ad + ' — ' + neden); };
const not = (m) => { SONUC[AKTIF].notlar.push(m); console.log('  NOT ' + m); };
async function K(k, baslik, hesaplar, f) { if (!calis(k)) return; AKTIF = k; SONUC[k] = { baslik, hesaplar, kontroller: [], engel: [], notlar: [], adimlar: [] }; console.log('\n== ' + k + ' ' + baslik);
  const t0 = Date.now(); try { await f(); } catch (e) { kontrol('beklenmeyen hata: ' + String(e && e.message || e).slice(0, 300), false, String(e && e.stack || e).slice(0, 800)); }
  SONUC[k].sure = Math.round((Date.now() - t0) / 1000); fs.writeFileSync(S + '/kabul/kabul-sonuc.json', JSON.stringify(SONUC, null, 1)); }

// ---------- BAĞIMSIZ DEFTER ----------
const BEK = new Map(); const bk = (k, d) => BEK.set(k, (BEK.get(k) || 0) + Math.round(d));
let OZ0 = null;   /* başlangıç özetleri */
async function adim(ad, f, beklenen = () => [], { yaz = true } = {}) { const once = ozetHepsi(); let hata = null; try { await f(); } catch (e) { hata = String(e && e.message || e).slice(0, 400); }
  await sakin(); const sonra = ozetHepsi(); const exp = new Map(); for (const [k, d] of beklenen()) exp.set(k, (exp.get(k) || 0) + Math.round(d));
  if (yaz) for (const [k, d] of exp) bk(k, d);
  const gercek = new Map(); for (const k of new Set([...once.keys(), ...sonra.keys()])) { if (!ilgili(k)) continue; const d = (sonra.get(k) || 0) - (once.get(k) || 0); if (d) gercek.set(k, d); }
  const sapma = []; for (const k of new Set([...exp.keys(), ...gercek.keys()])) if (!(k.startsWith('m|') && !exp.has(k)) && (exp.get(k) || 0) !== (gercek.get(k) || 0)) sapma.push({ k: k.replace(/%3A/g, ':').replace(/%7E/gi, '~'), beklenen: exp.get(k) || 0, gercek: gercek.get(k) || 0 });
  const kayit = { ad, beklenen: [...exp].map(([k, v]) => [k.replace(/%3A/g, ':'), v]), gercek: [...gercek].map(([k, v]) => [k.replace(/%3A/g, ':'), v]), sapma, hata };
  SONUC[AKTIF].adimlar.push(kayit); kontrol('adım: ' + ad, !sapma.length && !hata, { sapma, hata }); return kayit; }

// ---------- cihazlar ----------
const br = await chromium.launch(); const CANLI_ISTEK = [], SAYFA_HATA = []; const CIHAZ = [];
async function cihaz(kod, hesapAd, lok, no, { portal = false } = {}) {
  const acc = HSP(hesapAd); const c = await br.newContext({ serviceWorkers: 'block' }); const C = { kod, hesap: hesapAd, ctx: c };
  await c.route('**/*', r => { const u = r.request().url(); if (canli(decodeURIComponent(u))) { CANLI_ISTEK.push(u); return r.abort(); } const h = new URL(u).hostname; if (h === 'open.er-api.com' || h === 'cdn.jsdelivr.net') return r.abort(); return r.continue(); });
  const h = await c.newPage(); await h.goto(SITE + 'manifest.webmanifest'); await h.evaluate(([n, lok]) => { localStorage.clear(); localStorage.setItem('iq_cihaz_no', String(n)); localStorage.setItem('iq_bulutMimari', '2'); if (lok) localStorage.setItem('iq_aktifLok', lok); }, [no, lok]); await h.close();
  const p = await c.newPage(); C.p = p; p.on('pageerror', e => SAYFA_HATA.push(kod + ': ' + e.message)); p.on('dialog', d => d.accept().catch(() => {}));
  if (portal) { await p.goto(SITE + '#siparis'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof portalCiz === 'function', null, { timeout: 40000 });
    C.r = await p.evaluate(async ([e, s]) => { bulutBaslat(); await firebase.auth().signInWithEmailAndPassword(e, s); await bulutProfilYukle(); await bulutRolVerisiYukle(); portalView = 'hesap'; portalCiz();
      return { rol: bulutKul && bulutKul.rol, cari: bulutKul && bulutKul.cariId, ortam: ORTAM, proje: firebase.app().options.projectId, musMod: !!bulutMusteriMod }; }, [acc.e, acc.s]);
  } else { await p.goto(SITE); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof otoSenkron === 'function', null, { timeout: 40000 });
    C.r = await p.evaluate(async ([e, s]) => { bulutBaslat(); await firebase.auth().signInWithEmailAndPassword(e, s); await bulutProfilYukle();
      /* uygulamanın personel girişi (personelBaslat) ile aynı: personel rolü cihazın ekran rolü olur */ const r = bulutKul && bulutKul.rol; if (['ortak', 'magaza', 'depocu', 'fasontakip'].includes(r)) { db.rol = r; db.personelMod = true; save(); }
      const ok = await otoSenkron();
      return { ok, mod: _b2 && _b2.mod, rol: canliRol(), ortam: ORTAM, proje: firebase.app().options.projectId, lok: aktifLok, ekranRol: db.rol }; }, [acc.e, acc.s]);
    await p.waitForFunction(() => window.renkMotoru && window.renkMotoru.hazir, null, { timeout: 30000 }).catch(() => {}); CIHAZ.push(C); }
  if (C.r.ortam !== 'staging' || C.r.proje !== STG) throw new Error('ortam yanlış: ' + JSON.stringify(C.r));
  return C; }
const durum = (C) => C.p.evaluate(() => { if (!window._b2) return { b: 0, r: 0, h: 0, k: [] }; const d = _b2.m.durum(); return { b: d.bekleyen, r: d.reddedilen, h: d.hatali, k: d.kuyruk.filter(x => x.hata || x.durum === 'reddedildi').map(x => (x.durum + ':' + (x.hata || '')).slice(0, 200)) }; });
async function sakin(...cs) { cs = cs.length ? cs : CIHAZ; for (let i = 0; i < 400; i++) { await bekle(150); let h = true; for (const C of cs) if ((await durum(C)).b) h = false; if (h) { await bekle(1800); return true; } } return false; }
const onayla = async (C) => { await bekle(250); for (let i = 0; i < 5; i++) { if (await C.p.locator('#cov.show').count()) { await C.p.click('#cYes'); await bekle(300); continue; }
  if (await C.p.locator('#kk-txt').count() && await C.p.locator('#kk-txt').isVisible()) { await C.p.fill('#kk-txt', 'SİL'); await C.p.evaluate(() => kritikOnayla()); await bekle(350); continue; } break; } };
const kapat = (C) => C.p.evaluate(() => { try { closeM(); } catch (e) { /* kapalı */ } const sv = document.getElementById('sov'); if (sv) sv.classList.remove('show'); });
const toastYakala = (C) => C.p.evaluate(() => { window.__toastlar = []; if (!window.__toastSarili) { window.__toastSarili = true; const ot = window.toast; window.toast = (m, ...a) => { (window.__toastlar = window.__toastlar || []).push(String(m)); return ot(m, ...a); }; } });
const toastlar = (C) => C.p.evaluate(() => (window.__toastlar || []).join(' | '));
async function bekleK(f, ms = 30000) { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await f(); if (v) return v; await bekle(400); } return v; }
const lokSec = (C, lok) => C.p.evaluate((l) => setAktifLok(l), lok);
const ofline = async (C) => { await C.ctx.setOffline(true); await C.p.evaluate(() => { try { _fb.disableNetwork(); } catch (e) {} window.dispatchEvent(new Event('offline')); }); };
const online = async (C) => { await C.ctx.setOffline(false); await C.p.evaluate(() => { try { _fb.enableNetwork(); } catch (e) {} window.dispatchEvent(new Event('online')); }); };

// ---------- ekran yardımcıları (test 52 ile aynı gerçek fonksiyonlar) ----------
const satis = (C, o) => C.p.evaluate(async (o) => { db.satisTaslak = null; formSatis(); musSec(o.mid); if (o.pb && o.pb !== sPB) setPB(o.pb);
  for (const k of o.kalemler) { urunSec(k.uid); const u = urun(k.uid); renkObjs(u).forEach((r, i) => { const el = $('rq-' + i); if (el) el.value = r.ad === k.renk ? String(k.adet) : '0'; }); sepEkle(); }
  sOdemeler.splice(0, sOdemeler.length);
  for (const x of o.odemeler || []) { odemeEkle(); const i = sOdemeler.length - 1; odemeSet(i, 'tur', x.tur); odemeSet(i, 'pb', x.pb || o.pb || 'TL'); odemeSet(i, 'tutar', x.tutar); if (x.hesapId) odemeSet(i, 'hesapId', x.hesapId); if (x.posId) odemeSet(i, 'posId', x.posId); if (x.vade) odemeSet(i, 'vade', x.vade); }
  const once = new Set(db.satislar.map(s => s.id)); window.__sonSatis = () => (db.satislar.find(s => !once.has(s.id)) || {}).id || null; window.__sonToast = ''; const ot = window.toast; window.toast = (m) => { window.__sonToast = String(m); return ot(m); }; try { kaydetSatis(); } finally { window.toast = ot; } }, o);
const sonSatis = (C) => C.p.evaluate(() => window.__sonSatis && window.__sonSatis());
const transfer = (C, uid, renk, adet, from, to) => C.p.evaluate(([uid, renk, adet, from, to]) => { trKalem = []; transferForm(); trSatirEkle(uid, urun(uid).ad, renk, adet); $('tr-from').value = from; $('tr-to').value = to; transferKaydet(); try { closeM(); } catch (e) {} return (db.transferler.slice(-1)[0] || {}).id; }, [uid, renk, adet, from, to]);
const trTeslim = async (C, id) => { await bekleK(() => C.p.evaluate((id) => !!(db.transferler || []).find(t => t.id === id), id)); await C.p.evaluate((id) => { transferTeslim(id); try { closeM(); } catch (e) {} }, id); };
const tah = (C, cid, o) => C.p.evaluate(([cid, o]) => { formOdeme(cid); const set = (id, v) => { const el = $(id); if (el && v !== undefined) { el.value = String(v); el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); } };
  set('o-tur', o.tur || 'Nakit'); set('o-hesap', o.hesap); set('o-borcpb', o.borcPB); set('o-t', o.tutar); if (o.kur !== undefined) set('o-kur', o.kur); kaydetOdeme(cid);
  return (db.hareketler.filter(h => h.cariId === cid).slice(-1)[0] || {}).id; }, [cid, o]);
const yerelOz = (C, k) => C.p.evaluate((k) => { try { return _b2.C.ozetCikar(db)[k] || 0; } catch (e) { return null; } }, k);

// =====================================================================================================================
let A, O, M1, M2, D, F, P1, P2;
await K('S0', 'Kurulum: 6 cihaz gerçek hesaplarla staging\'e bağlanır; yönetici gün başı kapanış görüntüsü', 'tümü', async () => {
  OZ0 = ozetHepsi();
  A = await cihaz('A', 'Yönetici', 'L-merkez', 11); O = await cihaz('O', 'Ortak', 'L-merkez', 12); M1 = await cihaz('M1', 'Merkez mağaza', 'L-merkez', 21);
  M2 = await cihaz('M2', 'Bölge mağaza', 'L-bolge', 22); D = await cihaz('D', 'Depocu', 'D-ana', 31); F = await cihaz('F', 'Fason takipçi', 'D-mamul', 41);
  for (const C of CIHAZ) kontrol(`${C.kod} (${C.hesap}) bağlandı: rol ${C.r.rol}, ekran rolü ${C.r.ekranRol}, Bulut 2 ${C.r.mod}, lokasyon ${C.r.lok}, proje staging`, C.r.ok && ['katil', 'yukle'].includes(C.r.mod) && (C.r.rol === 'admin' ? C.r.ekranRol === 'patron' : C.r.ekranRol === C.r.rol), C.r);
  await sakin();
  const kap = await A.p.evaluate(() => gunSonuKapanisAl(null, true)); await sakin();
  kontrol('yönetici gün başı "📸 Kapanış görüntüsü" aldı', !!kap, kap);
  const ilk = await A.p.evaluate(() => ({ lok: db.lokasyonlar.length, urun: db.urunler.length, cari: db.cariler.length, hesap: db.hesaplar.length }));
  kontrol('yönetici cihazında örnek işletme: 5 lokasyon, 3 ürün, 10 cari, 9 hesap', ilk.lok === 5 && ilk.urun === 3 && ilk.cari === 10 && ilk.hesap === 9, ilk);
});

await K('Y', 'Kullanıcı yetkileri: rol başına görünürlük ve yasak işlemler', 'tümü', async () => {
  const gor = {}; for (const C of CIHAZ) gor[C.kod] = await C.p.evaluate(() => ({ rol: canliRol(), lok: aktifLok, cari: db.cariler.length, cariTip: [...new Set(db.cariler.map(c => c.tip))].join(','), hesap: db.hesaplar.map(h => h.id).join(','), urun: db.urunler.length,
    kasaGor: (() => { try { return canSee('kasa'); } catch (e) { return '?'; } })(), cariGor: (() => { try { return canSee('cari'); } catch (e) { return '?'; } })() }));
  not('rol görünürlükleri: ' + JSON.stringify(gor));
  kontrol('fason takipçi yalnız fason carileri görür (sunucu süzgeci q_tip == fason)', gor.F.cari > 0 && gor.F.cariTip === 'fason', gor.F);
  kontrol('yönetici ve ortak bütün carileri (10) ve hesapları (9) görür', gor.A.cari === 10 && gor.O.cari === 10 && gor.A.hesap.split(',').length === 9, { A: gor.A, O: gor.O });
  /* mağaza başka lokasyonun stoğunu transferle düşüremez (kural: lokasyon yetkisi) */
  const once = ozetHepsi().get(SK(U_T, R.tBeyaz, 'L-merkez')) || 0;
  await toastYakala(M2); await lokSec(M2, 'L-bolge');
  const tid = await transfer(M2, U_T, 'Beyaz', 1, 'L-merkez', 'L-bolge').catch(e => 'hata:' + e.message); await sakin(); await bekle(500);
  const d2 = await durum(M2), sonra = ozetHepsi().get(SK(U_T, R.tBeyaz, 'L-merkez')) || 0;
  kontrol('Bölge mağaza, MERKEZ\'in stoğundan transfer başlatamaz (ekran ya da kurallar reddeder; Merkez stoğu değişmez)', sonra === once, { tid, d2, toast: await toastlar(M2), once, sonra });
  if (d2.r) await M2.p.evaluate(() => { _b2.m.durum().kuyruk.filter(x => x.durum === 'reddedildi').forEach(x => _b2.m.vazgec(x.id)); });
  await kapat(M2);
  /* depocu satış yapamaz / kasa göremez */
  kontrol('depocu kasa ekranını göremez', gor.D.kasaGor === false, gor.D);
  kontrol('mağaza hesaplarda yalnız kendi lokasyonunun kasalarını görür (Merkez: 9201–9204; Bölge: 9205–9208) ya da kasa ekranı kapalı', (gor.M1.kasaGor === false || !/920[5-9]/.test(gor.M1.hesap)) && (gor.M2.kasaGor === false || !/920[1-4]|9209/.test(gor.M2.hesap)), { M1: gor.M1, M2: gor.M2 });
});

// ---------------- K1 ----------------
let PK, PK_R1, PK_R2;
await K('K1', 'Ürün, renk, beden, seri: yeni ürün 2 renk, S-M-L-XL seri, Ana Depo\'ya 10\'ar seri', 'Yönetici (Ana Depo); kontrol: Depocu, Merkez mağaza', async () => {
  await lokSec(A, 'D-ana');
  await adim('Deneme Ceket: Siyah + Lacivert, S-M-L-XL (4\'lü seri), her renkte 10 seri Ana Depo', async () => {
    const r = await A.p.evaluate(() => { formUrun(0); $('u-ad').value = 'Deneme Ceket'; $('u-kod').value = 'DC-01'; $('u-kat').value = 'Ceket'; $('u-alis').value = '60'; $('u-satis').value = '120';
      setBirim('seri'); bedenPreset(['S', 'M', 'L', 'XL']); try { setKaynak('uretim'); } catch (e) {}
      fRenk = [{ ad: 'Siyah', hex: '#111111', foto: '', barkod: genBarkod(), stok: 10, kirik: null }, { ad: 'Lacivert', hex: '#1b2a4a', foto: '', barkod: genBarkod(), stok: 10, kirik: null }]; cizRenk(); kaydetUrun(0);
      const u = db.urunler.find(x => x.kod === 'DC-01'); return u ? { id: u.id, r: u.renkler.map(x => x.rid), seri: birimAdet(u) } : null; });
    await onayla(A); if (!r) throw new Error('ürün oluşmadı'); PK = r.id; [PK_R1, PK_R2] = r.r; },
    () => PK ? [[SK(PK, PK_R1, 'D-ana'), ADET(10)], [SK(PK, PK_R2, 'D-ana'), ADET(10)]] : []);
  const oz = ozetHepsi(); const diger = [...oz.keys()].filter(k => k.startsWith('u|' + PK + '|') && !k.endsWith('|D-ana'));
  kontrol('başka hiçbir lokasyonda bu ürünün stoğu yok (0)', !!PK && diger.length === 0, diger);
  const urunK = sk('urunler', PK); kontrol('ürün kartı sunucuda: seri, 4 beden (S-M-L-XL), 2 renk', !!urunK && urunK.birim === 'seri' && (urunK.bedenler || []).length === 4 && (urunK.renkler || []).length === 2, urunK && { birim: urunK.birim, bedenler: urunK.bedenler, renk: (urunK.renkler || []).map(r => r.ad) });
  await bekleK(() => D.p.evaluate((id) => !!urun(id), PK));
  const dGor = await D.p.evaluate((id) => { const u = urun(id); return u ? u.renkler.map(r => (r.loklar || {})['D-ana'] || 0) : null; }, PK);
  const mGor = await M1.p.evaluate((id) => { const u = urun(id); return u ? u.renkler.map(r => (r.loklar || {})['L-merkez'] || 0) : null; }, PK);
  kontrol('depocu cihazı Ana Depo\'da her renkte 10 seri görür; Merkez mağaza cihazı 0 görür', JSON.stringify(dGor) === '[10,10]' && JSON.stringify(mGor) === '[0,0]', { dGor, mGor });
});

// ---------------- K2 (v194) ----------------
const islemSay = () => liste(KOK + '/islemler').length; let K2D = null, SK2 = null;
await K('K2', 'Kırık seri (v194): Merkez 1 seriyi bozar; İLK SATIŞTA 1 M parça satar; kesinleşmiş satışın kırık düzeltmesi TALEP olur, yönetici onaylar; satış düzenleme talebi reddedilir; ekranı atlayan doğrudan yazım kurallarca reddedilir', 'Merkez mağaza, Yönetici', async () => {
  await lokSec(M1, 'L-merkez');
  await adim('Merkez mağaza 1 tam seri Gömlek Siyah\'ı bozar → S, M, L, XL birer parça', async () => { await M1.p.evaluate(() => { const u = urun(9301); const ri = renkObjs(u).findIndex(r => r.ad === 'Siyah'); seriDonustur(9301, ri, 'L-merkez', 1, 'boz'); try { closeM(); } catch (e) {} }); },
    () => [[SK(U_G, R.gSiyah, 'L-merkez'), -ADET(1)], ...['S', 'M', 'L', 'XL'].map(b => [GK(U_G, R.gSiyah, 'L-merkez', b), ADET(1)])]);
  let n0 = islemSay(), sA;
  await adim('Merkez MAĞAZA İLK SATIŞTA 1 M parça satar (Deneme Müşteri TL, vadeli, parça 100 TL) — satış formundaki "✂️ Tek parça" girişi', async () => {
    await M1.p.evaluate(async () => { db.satisTaslak = null; formSatis(); musSec(9101); urunSec(9301); const u = urun(9301), objs = renkObjs(u), bd = Object.keys(seriIcerik(u));
      objs.forEach((r, i) => { const el = $('rq-' + i); if (el) el.value = '0'; if (r.ad === 'Siyah') bd.forEach((b, bi) => { const k = $('rk-' + i + '-' + bi); if (k) k.value = b === 'M' ? '1' : '0'; }); });
      sepEkle(); sOdemeler.splice(0); const once = new Set(db.satislar.map(s => s.id)); window.__son = () => (db.satislar.find(s => !once.has(s.id)) || {}).id; kaydetSatis(); });
    await onayla(M1); sA = await M1.p.evaluate(() => window.__son && window.__son()); },
    () => [[GK(U_G, R.gSiyah, 'L-merkez', 'M'), -ADET(1)], [CK(C_TL), MONEY(100)]]);
  const sa = sA && sk('satislar', sA); kontrol('ilk satışta tek parça satış TEK işlem oldu; belge 100 TL, kırık kalem', !!sa && +sa.tutar === 100 && sa.kalemler.some(k => k.kirik) && islemSay() - n0 === 1, { tutar: sa && sa.tutar, islem: islemSay() - n0 });
  await adim('Merkez mağaza 1 seri Gömlek Siyah satar (Deneme Müşteri TL, vadeli 400 TL)', async () => {
    await satis(M1, { mid: C_TL, pb: 'TL', kalemler: [{ uid: U_G, renk: 'Siyah', adet: 1 }], odemeler: [] }); await onayla(M1); SK2 = await sonSatis(M1); if (!SK2) throw new Error('satış oluşmadı: ' + await M1.p.evaluate(() => window.__sonToast)); },
    () => [[SK(U_G, R.gSiyah, 'L-merkez'), -ADET(1)], [CK(C_TL), MONEY(400)]]);
  await toastYakala(M1); n0 = islemSay();
  await adim('Merkez MAĞAZA kesinleşmiş satışı depo toplamada "0 tam + 1 S" yapmak ister → DÜZELTME TALEBİ; satış, stok, cari DEĞİŞMEZ', async () => {
    await M1.p.evaluate((id) => { depoKirikGir(id, 9301, 'Siyah'); $('dk-tam').value = '0'; $('dk-b-' + _depoKirikCtx.bd.indexOf('S')).value = '1'; depoKirikOzet(); depoKirikKaydet(); try { closeM(); } catch (e) {} }, SK2); await onayla(M1); }, () => []);
  const sT = sk('satislar', SK2) || {}, tM = await toastlar(M1);
  kontrol('mağazanın düzeltmesi uygulanmadı, talep gönderildi; sunucuda satış 400 TL, 1 seri; 1 bekleyen talep; tek işlem', /Düzeltme talebi yöneticiye gönderildi/.test(tM) && +sT.tutar === 400 && !(sT.kalemler || []).some(k => k.kirik)
    && (sT.duzeltmeTalep || []).filter(x => x.durum === 'bekliyor').length === 1 && islemSay() - n0 === 1 && !(await durum(M1)).r, { toast: tM, tutar: sT.tutar, talep: sT.duzeltmeTalep, islem: islemSay() - n0 });
  await lokSec(A, 'L-merkez'); await bekleK(() => A.p.evaluate((id) => !!(db.satislar.find(s => s.id === id) || {}).duzeltmeTalep, SK2));
  const panel = await A.p.evaluate(() => duzeltmeTalepleri().length); kontrol('yönetici panelinde bekleyen düzeltme talebi görünür', panel >= 1, panel);
  /* lokasyon seçimi (aktifLok ayarı) ayrı bir işlem olarak buluta gider — sayaç, bütün cihazların bekleyen yazımı bittikten SONRA başlar */
  await sakin(); n0 = islemSay();
  await adim('YÖNETİCİ talebi onaylar → TEK işlem: satış 1 S parça (100 TL), cari −300, 1 tam seri geri, S −1', async () => {
    const tid = (sk('satislar', SK2).duzeltmeTalep || []).find(x => x.durum === 'bekliyor').id; await A.p.evaluate(([s, t]) => duzeltmeTalebiOnayla(s, t), [SK2, tid]); await onayla(A); },
    () => [[SK(U_G, R.gSiyah, 'L-merkez'), ADET(1)], [GK(U_G, R.gSiyah, 'L-merkez', 'S'), -ADET(1)], [CK(C_TL), -MONEY(300)]]);
  const sO = sk('satislar', SK2) || {}; kontrol('onay sonrası belge, stok ve cari tutarlı; talep "onaylandı"; tek işlem', +sO.tutar === 100 && (sO.duzeltmeTalep || []).some(x => x.durum === 'onaylandi') && islemSay() - n0 === 1, { tutar: sO.tutar, islem: islemSay() - n0 });
  await adim('Merkez mağaza satışı "Düzenle" ile 1 → 2 seri yapmak ister → talep; yönetici REDDEDER; hiçbir şey değişmez', async () => {
    await satis(M1, { mid: C_TL, pb: 'TL', kalemler: [{ uid: U_G, renk: 'Siyah', adet: 1 }], odemeler: [] }); await onayla(M1); const yeni = await sonSatis(M1); await sakin();
    await M1.p.evaluate((id) => { formSatis(0, id); sepet[0].renkler[0].mik = 2; sepet[0].mik = 2; cizSepet(); kaydetSatis(); }, yeni); await onayla(M1); await sakin();
    await bekleK(() => A.p.evaluate((id) => ((db.satislar.find(s => s.id === id) || {}).duzeltmeTalep || []).some(x => x.durum === 'bekliyor'), yeni));
    const tid = await A.p.evaluate((id) => (db.satislar.find(s => s.id === id).duzeltmeTalep.find(x => x.durum === 'bekliyor') || {}).id, yeni);
    await A.p.evaluate(([s, t]) => duzeltmeTalebiReddet(s, t), [yeni, tid]); await onayla(A); K2D = yeni; },
    () => [[SK(U_G, R.gSiyah, 'L-merkez'), -ADET(1)], [CK(C_TL), MONEY(400)]]);
  /* ekranı ATLAYAN doğrudan yazım (eski / kurcalanmış istemci benzetimi): mağaza cihazında satış belgesinin tutarı doğrudan değiştirilip kaydedilir */
  await adim('Merkez mağaza cihazında ekranı ATLAYAN doğrudan yazım (satış tutarı 400 → 1) → DAĞITILMIŞ KURALLAR reddeder; belge, stok, cari değişmez', async () => {
    await M1.p.evaluate((id) => { const s = db.satislar.find(x => x.id === id); s.tutar = 1; save(); }, K2D);
    await sakin(M1); await bekle(3000); }, () => []);
  const dR = await durum(M1), sD = sk('satislar', K2D) || {}; kontrol('doğrudan yazım sunucuda REDDEDİLDİ (permission-denied); sunucudaki belge 400 TL kaldı', dR.r >= 1 && dR.k.some(x => /permission/.test(x)) && +sD.tutar === 400, { dR, tutar: sD.tutar });
  await M1.p.evaluate(() => { _b2.m.durum().kuyruk.filter(x => x.durum === 'reddedildi').forEach(x => _b2.m.vazgec(x.id)); });
  const oz = ozetHepsi(); const v = { tam: (oz.get(SK(U_G, R.gSiyah, 'L-merkez')) || 0) / 1000, ...Object.fromEntries(['S', 'M', 'L', 'XL'].map(b => [b, (oz.get(GK(U_G, R.gSiyah, 'L-merkez', b)) || 0) / 1000])) };
  kontrol('Merkez Gömlek Siyah son durum: 10 − 1 bozulan − 1 satış + 1 (onayla geri) − 1 (düzenleme denemesindeki satış) = 8 tam; S 0, M 0, L 1, XL 1', JSON.stringify(v) === JSON.stringify({ tam: 8, S: 0, M: 0, L: 1, XL: 1 }), v);
});

// ---------------- K3 ----------------
let TR3;
await K('K3', 'Transfer: Ana Depo → Merkez 5 seri Gömlek Beyaz; Merkez teslim alır', 'Depocu → Merkez mağaza', async () => {
  await lokSec(D, 'D-ana');
  await adim('depocu gönderir: Ana Depo −5 seri, transfer "yolda"', async () => { TR3 = await transfer(D, U_G, 'Beyaz', 5, 'D-ana', 'L-merkez'); }, () => [[SK(U_G, R.gBeyaz, 'D-ana'), -ADET(5)]]);
  const t = TR3 && sk('transferler', TR3);
  kontrol('sunucuda transfer kaydı "yolda": Ana Depo → Merkez, 5 seri Gömlek Beyaz; Merkez stoğu henüz değişmedi', !!t && t.durum === 'yolda' && t.fromLok === 'D-ana' && t.toLok === 'L-merkez' && (ozetHepsi().get(SK(U_G, R.gBeyaz, 'L-merkez')) || 0) === ADET(6), t && { durum: t.durum, from: t.fromLok, to: t.toLok });
  await adim('Merkez mağaza teslim alır: Merkez 6 → 11 seri', async () => { await trTeslim(M1, TR3); }, () => [[SK(U_G, R.gBeyaz, 'L-merkez'), ADET(5)]]);
  const t2 = sk('transferler', TR3); kontrol('transfer "teslim"; toplam stok aynı (Ana 25 + Merkez 11)', t2 && t2.durum === 'teslim', t2 && t2.durum);
  await adim('aynı transfer İKİNCİ kez teslim alınmaya çalışılır → etkisiz (çift giriş yok)', async () => { await M1.p.evaluate((id) => { try { transferTeslim(id); } catch (e) {} try { closeM(); } catch (e) {} }, TR3); }, () => []);
});

// ---------------- K4 ----------------
await K('K4', 'Mağazalar arası transfer + iptal: Merkez → Bölge 2 seri; satılmadıysa iptal geri alır, satıldıysa engellenir', 'Merkez mağaza → Bölge mağaza; iptal: Yönetici', async () => {
  let id;
  await adim('Merkez → Bölge 2 seri Gömlek Beyaz gönderilir ve Bölge teslim alır', async () => { await lokSec(M1, 'L-merkez'); id = await transfer(M1, U_G, 'Beyaz', 2, 'L-merkez', 'L-bolge'); await sakin(); await trTeslim(M2, id); },
    () => [[SK(U_G, R.gBeyaz, 'L-merkez'), -ADET(2)], [SK(U_G, R.gBeyaz, 'L-bolge'), ADET(2)]]);
  await adim('yönetici iptal eder (mal satılmadı) → iki taraf eski haline (Merkez +2, Bölge −2)', async () => { await bekleK(() => A.p.evaluate((id) => !!(db.transferler || []).find(t => t.id === id && t.durum === 'teslim'), id)); await A.p.evaluate((id) => transferIptal(id), id); await onayla(A); },
    () => [[SK(U_G, R.gBeyaz, 'L-merkez'), ADET(2)], [SK(U_G, R.gBeyaz, 'L-bolge'), -ADET(2)]]);
  const t = sk('transferler', id); kontrol('iptal edilen transfer silinmedi, "iptal" işaretli', !!t && (t.iptal === true || t.durum === 'iptal'), t && { durum: t.durum, iptal: t.iptal });
  let id2;
  await adim('ikinci transfer: Merkez → Bölge 2 seri, Bölge teslim alır', async () => { id2 = await transfer(M1, U_G, 'Beyaz', 2, 'L-merkez', 'L-bolge'); await sakin(); await trTeslim(M2, id2); },
    () => [[SK(U_G, R.gBeyaz, 'L-merkez'), -ADET(2)], [SK(U_G, R.gBeyaz, 'L-bolge'), ADET(2)]]);
  await adim('Bölge 7 seri Gömlek Beyaz satar (Deneme Müşteri TL, vadeli 2 800 TL) → Bölge\'de 1 seri kalır (gelen 2 seri tüketildi)', async () => { await lokSec(M2, 'L-bolge'); await satis(M2, { mid: C_TL, pb: 'TL', kalemler: [{ uid: U_G, renk: 'Beyaz', adet: 7 }], odemeler: [] }); await onayla(M2); },
    () => [[SK(U_G, R.gBeyaz, 'L-bolge'), -ADET(7)], [CK(C_TL), MONEY(7 * 400)]]);
  await toastYakala(A);
  await adim('yönetici bu transferi iptal etmek ister → ENGELLENİR, hiçbir stok değişmez', async () => { await bekleK(() => A.p.evaluate((id) => !!(db.transferler || []).find(t => t.id === id && t.durum === 'teslim'), id2)); await A.p.evaluate((id) => transferIptal(id), id2); await onayla(A); await kapat(A); }, () => []);
  const tt = await toastlar(A); const t2 = sk('transferler', id2);
  kontrol('iptal reddi kullanıcıya bildirildi ve transfer "teslim" kaldı', /iptal edilemez|engel/i.test(tt) && t2 && t2.durum === 'teslim' && !t2.iptal, { tt, durum: t2 && t2.durum });
});

// ---------------- K5 ----------------
let SK5;
await K('K5', 'Toptan satış TL: 3 seri × 400 TL = 1 200; 500 nakit + 700 vadeli', 'Merkez mağaza; kontrol: Yönetici', async () => {
  await adim('Merkez, Deneme Müşteri TL: 3 seri Gömlek Siyah; 500 TL nakit Merkez Kasa TL, 700 vadeli', async () => {
    await satis(M1, { mid: C_TL, pb: 'TL', kalemler: [{ uid: U_G, renk: 'Siyah', adet: 3 }], odemeler: [{ tur: 'Nakit', tutar: 500, hesapId: H.mTL }] }); await onayla(M1); SK5 = await sonSatis(M1); },
    () => [[SK(U_G, R.gSiyah, 'L-merkez'), -ADET(3)], [CK(C_TL), MONEY(700)], [HK(H.mTL), MONEY(500)]]);
  const s = SK5 && sk('satislar', SK5); kontrol('satış kaydı: tutar 1 200 TL, ödenen 500, TL', !!s && +s.tutar === 1200 && +s.odenen === 500 && (s.pb || 'TL') === 'TL', s && { tutar: s.tutar, odenen: s.odenen, pb: s.pb });
  const kasa = await bekleK(async () => { const v = await A.p.evaluate(() => (db.hesaplar.find(h => h.id === 9201) || {}).bakiye); return v === 5500 ? v : null; }, 15000);
  kontrol('yönetici ekranında Merkez Kasa TL 5 000 → 5 500', kasa === 5500, kasa);
});

// ---------------- K6 ----------------
let SK6;
await K('K6', 'Satış USD: 2 seri Gömlek (800 TL, kur 40) = 20 USD; 10 USD nakit USD kasaya', 'Merkez mağaza', async () => {
  await adim('Merkez, Deneme Müşteri USD: 2 seri Gömlek Siyah USD; 10 USD nakit Merkez Kasa USD', async () => {
    await satis(M1, { mid: C_USD, pb: 'USD', kalemler: [{ uid: U_G, renk: 'Siyah', adet: 2 }], odemeler: [{ tur: 'Nakit', tutar: 10, pb: 'USD', hesapId: H.mUSD }] }); await onayla(M1); SK6 = await sonSatis(M1); },
    () => [[SK(U_G, R.gSiyah, 'L-merkez'), -ADET(2)], [CKU(C_USD), MONEY(10)], [HK(H.mUSD), MONEY(10)]]);
  const s = SK6 && sk('satislar', SK6); kontrol('satış USD: tutar 20 USD (kur 40), TL bakiyesi değişmedi', !!s && s.pb === 'USD' && +s.tutar === 20 && !ozetHepsi().get(CK(C_USD)), s && { pb: s.pb, tutar: s.tutar, kur: s.kur });
});

// ---------------- K7 ----------------
await K('K7', 'Satış EUR havale: 9 Tişört (900 TL, kur 45) = 20 EUR, Bölge Banka EUR; TL bankaya EUR havale engellenir', 'Bölge mağaza', async () => {
  await lokSec(M2, 'L-bolge');
  await adim('önce TL bankaya (Bölge Banka TL) 20 EUR havale denenir → BAŞTAN engellenir', async () => { await satis(M2, { mid: C_EUR, pb: 'EUR', kalemler: [{ uid: U_T, renk: 'Beyaz', adet: 9 }], odemeler: [{ tur: 'Havale', tutar: 20, pb: 'EUR', hesapId: H.bBanka }] }); await onayla(M2);
    not('TL bankaya EUR: ' + await M2.p.evaluate(() => window.__sonToast)); await kapat(M2); }, () => []);
  kontrol('TL bankaya EUR havale ekranda reddedildi (mesaj)', /EUR havale bu hesaba yazılamaz|yazılamaz/i.test(SONUC.K7.notlar.slice(-1)[0] || ''), SONUC.K7.notlar.slice(-1)[0]);
  await adim('Bölge, Deneme Müşteri EUR: 9 Tişört Beyaz = 20 EUR, havale Bölge Banka EUR', async () => { await satis(M2, { mid: C_EUR, pb: 'EUR', kalemler: [{ uid: U_T, renk: 'Beyaz', adet: 9 }], odemeler: [{ tur: 'Havale', tutar: 20, pb: 'EUR', hesapId: H.bEUR }] }); await onayla(M2); },
    () => [[SK(U_T, R.tBeyaz, 'L-bolge'), -ADET(9)], [HK(H.bEUR), MONEY(20)]]);
});

// ---------------- K8 ----------------
await K('K8', 'Tahsilat aynı para birimi: Deneme Müşteri USD\'den 6 USD nakit (Merkez Kasa USD)', 'Merkez mağaza', async () => {
  await adim('Merkez mağaza 6 USD nakit tahsilat, USD kasaya', async () => { await tah(M1, C_USD, { hesap: H.mUSD, borcPB: 'USD', tutar: 6 }); await onayla(M1); }, () => [[HK(H.mUSD), MONEY(6)], [CKU(C_USD), -MONEY(6)]]);
});

// ---------------- K9 ----------------
await K('K9', 'Tahsilat farklı para birimi: mağaza TL kasadan USD borca → RED; yönetici Merkez Banka TL 168 TL, kur 42 → USD borç −4', 'Merkez mağaza (red), Yönetici', async () => {
  const r0 = (await durum(M1)).r;
  await adim('Merkez mağaza USD borca Merkez Kasa TL\'den 168 TL (kur 42) mahsup dener → sunucu (kurallar) reddeder, iz kalmaz', async () => { await tah(M1, C_USD, { hesap: H.mTL, borcPB: 'USD', tutar: 168, kur: 42 }); await onayla(M1); await sakin(); await bekle(1500); }, () => []);
  const d = await durum(M1); const yerel = await M1.p.evaluate(() => Math.round((cari(9102).bakiyeUSD || 0) * 100)); const sunucu = ozetHepsi().get(CKU(C_USD)) || 0;
  kontrol('mağazanın farklı para birimi mahsubu REDDEDİLDİ ve cihazda geri alındı (yerel USD bakiye = sunucu)', d.r > r0 && yerel === sunucu, { d, yerel, sunucu });
  await M1.p.evaluate(() => { _b2.m.durum().kuyruk.filter(x => x.durum === 'reddedildi').forEach(x => _b2.m.vazgec(x.id)); });
  await adim('yönetici: Merkez Banka TL\'ye 168 TL havale, 1 USD = 42 → USD borç −4, banka +168', async () => { await lokSec(A, 'L-merkez'); await tah(A, C_USD, { tur: 'Havale', hesap: H.mBanka, borcPB: 'USD', tutar: 168, kur: 42 }); await onayla(A); },
    () => [[HK(H.mBanka), MONEY(168)], [CKU(C_USD), -MONEY(4)]]);
});

// ---------------- K10 ----------------
await K('K10', 'POS: 500 TL kart (Merkez POS %2, 1 gün) → yönetici tahsil → Merkez Banka TL +490', 'Merkez mağaza, Yönetici', async () => {
  let s;
  await adim('Merkez, Deneme Müşteri TL: 5 Tişört Beyaz = 500 TL, kredi kartı Merkez POS', async () => { await satis(M1, { mid: C_TL, pb: 'TL', kalemler: [{ uid: U_T, renk: 'Beyaz', adet: 5 }], odemeler: [{ tur: 'Kredi Kartı', tutar: 500, posId: 'P-merkez', hesapId: H.mBanka }] }); await onayla(M1); s = await sonSatis(M1); },
    () => [[SK(U_T, R.tBeyaz, 'L-merkez'), -ADET(5)]]);
  const kk = skHepsi('cekler').filter(c => c.tur === 'kk' && c.durum === 'portfoyde' && c.posId === 'P-merkez');
  kontrol('bekleyen POS 500 TL (Merkez POS, %2, Merkez Banka TL)', kk.length === 1 && +kk[0].tutar === 500 && kk[0].hesapId === H.mBanka && +kk[0].komisyon === 2, kk.map(c => ({ tutar: c.tutar, kom: c.komisyon, h: c.hesapId })));
  await adim('yönetici POS tahsili → Merkez Banka TL +490', async () => { const id = kk[0] && kk[0].id; await bekleK(() => A.p.evaluate((id) => !!(db.cekler || []).find(c => c.id === id), id)); await A.p.evaluate((id) => cekTahsil(id), id); await onayla(A); }, () => [[HK(H.mBanka), MONEY(490)]]);
});

// ---------------- K11 ----------------
let CEK11, SK11, CEK11U;
await K('K11', 'Çek: 1 000 TL çek (30 gün); dövizli çek kendi para biriminde; çekli satış iptalinde çek silinmez, "iptal"', 'Merkez mağaza, Yönetici (iptal)', async () => {
  await adim('Merkez: Deneme Müşteri TL 1 000 TL çek verir → borç −1 000, çek portföyde', async () => { await M1.p.evaluate(() => { formOdeme(9101); $('o-t').value = '1000'; $('o-tur').value = 'Çek'; try { $('o-tur').dispatchEvent(new Event('change')); } catch (e) {} kaydetOdeme(9101); }); await onayla(M1); },
    () => [[CK(C_TL), -MONEY(1000)]]);
  const c1 = skHepsi('cekler').filter(c => c.tur !== 'kk' && c.cariId === C_TL && +c.tutar === 1000 && c.durum === 'portfoyde'); CEK11 = c1[0];
  kontrol('çek portföyde: 1 000 TL, TL', c1.length === 1 && (c1[0].pb || 'TL') === 'TL', c1.map(c => ({ tutar: c.tutar, pb: c.pb, vade: c.vade })));
  await adim('Merkez, Deneme Müşteri USD: 1 seri Gömlek Siyah = 10 USD, tamamı USD çek (60 gün)', async () => { await satis(M1, { mid: C_USD, pb: 'USD', kalemler: [{ uid: U_G, renk: 'Siyah', adet: 1 }], odemeler: [{ tur: 'Çek', tutar: 10, pb: 'USD', vade: vade(60) }] }); await onayla(M1); SK11 = await sonSatis(M1); },
    () => [[SK(U_G, R.gSiyah, 'L-merkez'), -ADET(1)]]);
  /* Uygulama açık çeke satış numarası yazmaz; bağ satışın ödeme satırındaki _cekId'dir (iptalde çeke satisId eklenir). */
  const cu = await bekleK(async () => { const s = SK11 && sk('satislar', SK11); const ids = ((s && s.odemeler) || []).filter(l => l && l.tur === 'Çek' && l._cekId).map(l => l._cekId); const x = ids.map(id => sk('cekler', id)).filter(c => c && c.cariId === C_USD); return x.length ? x : null; }, 30000) || []; CEK11U = cu[0];
  kontrol('dövizli çek portföyde KENDİ para biriminde: 10 USD', cu.length === 1 && cu[0].pb === 'USD' && +cu[0].tutar === 10, cu.map(c => ({ tutar: c.tutar, pb: c.pb })));
  await adim('yönetici bu çekli satışı İPTAL eder → stok +1 seri', async () => { await bekleK(() => A.p.evaluate((id) => !!db.satislar.find(s => s.id === id), SK11)); await A.p.evaluate((id) => silSatis(id), SK11); await onayla(A); }, () => [[SK(U_G, R.gSiyah, 'L-merkez'), ADET(1)]]);
  const c2 = CEK11U && await bekleK(async () => { const x = sk('cekler', CEK11U.id); return x && x.durum === 'iptal' ? x : null; }, 30000) || (CEK11U && sk('cekler', CEK11U.id)), s2 = SK11 && sk('satislar', SK11);
  kontrol('çek SİLİNMEDİ: aynı kimlik, durum "iptal"; satış kaydı da duruyor (iptal)', !!c2 && c2.durum === 'iptal' && !!s2 && s2.iptal === true, { cek: c2 && { durum: c2.durum, iptal: c2.iptal }, satis: s2 && s2.iptal });
});

// ---------------- K12 ----------------
await K('K12', 'Döviz bozdurma: Merkez Kasa USD → Merkez Kasa TL 10 USD, kur 41; kursuz kayıt olmaz', 'Yönetici', async () => {
  await lokSec(A, 'L-merkez'); await toastYakala(A);
  await adim('kur boş bırakılarak bozdurma denenir → kayıt OLMAZ', async () => { await A.p.evaluate(([a, b]) => { formTransfer(a); $('tr-from').value = String(a); $('tr-to').value = String(b); trGuncelle(); $('tr-t').value = '10'; $('tr-kur').value = ''; kaydetTransfer(); try { closeM(); } catch (e) {} }, [H.mUSD, H.mTL]); }, () => []);
  not('kursuz deneme mesajı: ' + await toastlar(A));
  await adim('10 USD, 1 USD = 41 → USD kasa −10, TL kasa +410', async () => { await A.p.evaluate(([a, b]) => { formTransfer(a); $('tr-from').value = String(a); $('tr-to').value = String(b); trGuncelle(); $('tr-t').value = '10'; $('tr-kur').value = '41'; kaydetTransfer(); try { closeM(); } catch (e) {} }, [H.mUSD, H.mTL]); },
    () => [[HK(H.mUSD), -MONEY(10)], [HK(H.mTL), MONEY(410)]]);
});

// ---------------- K13 ----------------
let IE13;
await K('K13', 'Üretim: kumaş alımı, iş emri kesim → dikim → ütü (fason), Mamul Depo girişi', 'Yönetici; teslimler: Fason takipçi', async () => {
  const mTop = () => [...ozetHepsi().entries()].filter(([k]) => k.startsWith('m|' + HAM + '|')).reduce((a, [, v]) => a + v, 0);
  const m0 = mTop(); await lokSec(A, 'D-ana');
  await adim('Deneme Kumaşçı\'dan 50 kg Deneme Penye Kumaş, 120 TL/kg (sipariş + teslim) → tedarikçi borcu 6 000 TL', async () => {
    await A.p.evaluate(() => { malSipForm(0); $('ms-kat').value = 'Kumaş'; try { $('ms-kat').dispatchEvent(new Event('change')); } catch (e) {} $('ms-birim').value = 'kg'; $('ms-ad').value = 'Deneme Penye Kumaş'; $('ms-ted').value = 'Deneme Kumaşçı';
      $('ms-fiyat').value = '120'; if ($('ms-pb')) $('ms-pb').value = 'TL'; msSatir = [{ renk: '', kod: '', miktar: 50 }]; kaydetMalSip(0); }); await onayla(A); await sakin();
    const id = await A.p.evaluate(() => db.malSiparis.slice(-1)[0].id);
    await A.p.evaluate((id) => { malSipTeslim(id); mtSatir.forEach(g => g.rows.forEach(r => { r.mik = 50; })); kaydetMalSipTeslim(id); }, id); await onayla(A); },
    () => [[CK(T_KUM), MONEY(50 * 120)]]);
  const m1 = mTop(); kontrol('kumaş stoğu 200 → 250 kg (hammadde 7301)', m1 - m0 === ADET(50), { once: m0 / 1000, sonra: m1 / 1000, yeniHam: await A.p.evaluate(() => db.hammadde.map(h => h.id + ':' + h.ad)) });
  await adim('iş emri: Gömlek Siyah 10 seri (40 parça), kumaş 250 g/parça (= 10 kg), kesim Deneme Kesimci 2 TL/parça', async () => {
    IE13 = await A.p.evaluate(([U, K]) => { const once = new Set(db.isemirleri.map(i => i.id)); formIsEmri(); $('ie-ad').value = 'Deneme Gömlek'; try { ieUrunAra && ieUrunAra(); } catch (e) {} ieUrunId = U; $('ie-birim').value = 'seri';
      ieKumasSecId(K); ieRenk = [{ ad: 'Siyah', adet: 10 }]; if ($('ie-seriadet')) $('ie-seriadet').value = '4'; $('ie-kumas-tuk').value = '250'; $('dk-kesim-fas').value = 'Deneme Kesimci'; $('dk-kesim-uc').value = '2';
      kaydetIsEmri(); try { closeM(); } catch (e) {} const i = db.isemirleri.find(x => !once.has(x.id)); return i ? i.id : null; }, [U_G, HAM]); await onayla(A); }, () => []);
  not('kumaş kartı (yönetici cihazı) iş emrinden önce: ' + JSON.stringify(await A.p.evaluate((k) => { const h = db.hammadde.find(x => x.id === k); return h && { stok: h.stok, renkler: (h.renkler || []).map(r => r.ad + ':' + r.stok) }; }, HAM)));
  const ieK = sk('isemirleri', IE13) || {}; not('iş emri kumaş alanları: ihtiyaç ' + ieK.kumasTukToplam + ' kg, düşen ' + ieK.kumasDusenToplam + ' kg, düşen renkler ' + JSON.stringify(ieK.kumasDusenRenk));
  const m2 = mTop(); kontrol('iş emri açıldı; kumaştan 40 parça × 250 g = 10 kg düştü', !!IE13 && m1 - m2 === ADET(10), { IE13, dus: (m1 - m2) / 1000 });
  const teslim = (C, id, x, n) => C.p.evaluate(([id, x, n]) => { durakTeslimAl(id, x); $('t-adet').value = String(n); if ($('t-defo')) $('t-defo').value = '0'; durakTeslimKaydet(id, x); try { closeM(); } catch (e) {} }, [id, x, n]);
  const durakEkle = (C, id, islem, fas, uc) => C.p.evaluate(([id, islem, fas, uc]) => { formDurakEkle(id); $('de-islem').value = islem; $('de-fas').value = fas; $('de-uc').value = String(uc); durakEkleKaydet(id); }, [id, islem, fas, uc]);
  await bekleK(() => F.p.evaluate((id) => !!(db.isemirleri || []).find(i => i.id === id), IE13));
  await adim('fason takipçi kesim teslimi 40 parça → Deneme Kesimci borcu 80 TL', async () => { await teslim(F, IE13, 0, 40); await onayla(F); }, () => [[CK(F_KES), MONEY(80)]]);
  await adim('dikim durağı (Deneme Dikimci 10 TL) + fason takipçi teslimi 40 → 400 TL', async () => { await durakEkle(A, IE13, 'Dikim', 'Deneme Dikimci', 10); await onayla(A); await sakin(); await bekleK(() => F.p.evaluate((id) => ((db.isemirleri.find(i => i.id === id) || {}).duraklar || []).length >= 2, IE13)); await teslim(F, IE13, 1, 40); await onayla(F); }, () => [[CK(F_DIK), MONEY(400)]]);
  await adim('ütü durağı (Deneme Ütücü 3 TL) + teslim 40 → 120 TL', async () => { await durakEkle(A, IE13, 'Ütü / Paket', 'Deneme Ütücü', 3); await onayla(A); await sakin(); await bekleK(() => F.p.evaluate((id) => ((db.isemirleri.find(i => i.id === id) || {}).duraklar || []).length >= 3, IE13)); await teslim(F, IE13, 2, 40); await onayla(F); }, () => [[CK(F_UTU), MONEY(120)]]);
  await adim('yönetici iş emrini tamamlar, Mamul Depo\'ya 10 seri Siyah girer', async () => { await sakin(); await A.p.evaluate((id) => isEmriTamamla(id), IE13); await onayla(A);
    await A.p.evaluate((id) => { isEmriTamamlaGoster(id); document.querySelectorAll('#mB .syrow input[id^="ta-"]').forEach(el => { el.value = el.getAttribute('data-ad') === 'Siyah' ? '10' : '0'; }); if ($('ta-lok')) $('ta-lok').value = 'D-mamul'; isEmriStokla(id); try { closeM(); } catch (e) {} }, IE13); await onayla(A); },
    () => [[SK(U_G, R.gSiyah, 'D-mamul'), ADET(10)]]);
  const ie = sk('isemirleri', IE13); kontrol('iş emri "tamam"', ie && ie.durum === 'tamam', ie && ie.durum);
});

// ---------------- K14 ----------------
let SP14;
await K('K14', 'Kapora: özel üretim (TL), 25 USD kapora Merkez Kasa USD kur 40; 400 TL iade Merkez Kasa TL; USD kasadan TL iade engellenir', 'Yönetici', async () => {
  await lokSec(A, 'L-merkez');
  await adim('özel üretim siparişi (Deneme Müşteri USD, Gömlek her bedenden 1) + 25 USD kapora, 1 USD = 40 → USD kasa +25, TL avans 1 000', async () => {
    SP14 = await A.p.evaluate(([U, C]) => { spYeniForm('ozel'); $('spn-m').value = String(C); $('spn-acik').value = 'K14 kapora'; $('spn-u').value = String(U); spYeniUrun(); ['S', 'M', 'L', 'XL'].forEach(b => { $('spn-b-' + b).value = '1'; }); spYeniEkle(); spYeniKaydet(); try { closeM(); } catch (e) {} return db.musSiparis.slice(-1)[0].id; }, [U_G, C_USD]);
    await sakin(); await A.p.evaluate(([id, h]) => { spKaporaForm(id); $('sp-hs').value = String(h); spKaporaGuncelle(); $('sp-od').value = '25'; $('sp-kur').value = '40'; spKaporaGuncelle(); spKaporaKaydet(id); try { closeM(); } catch (e) {} }, [SP14, H.mUSD]); },
    () => [[HK(H.mUSD), MONEY(25)], [CK(C_USD), -MONEY(1000)]]);
  await toastYakala(A);
  await adim('TL kaporanın 400 TL iadesi USD kasadan istenir → BAŞTAN engellenir', async () => { await A.p.evaluate(([id, h]) => spKaporaIade(id, 400, h), [SP14, H.mUSD]); await onayla(A); await kapat(A); }, () => []);
  kontrol('USD kasadan TL iade engellendi (mesaj)', /TL kasasından|kasasından/i.test(await toastlar(A)), await toastlar(A));
  await adim('400 TL iade Merkez Kasa TL\'den → kasa −400, avans 600 kalır', async () => { await A.p.evaluate(([id, h]) => spKaporaIade(id, 400, h), [SP14, H.mTL]); await onayla(A); }, () => [[HK(H.mTL), -MONEY(400)], [CK(C_USD), MONEY(400)]]);
  const sp = sk('musSiparis', SP14); kontrol('sipariş avansı 1 000 − 400 = 600 TL; satış borcu oluşmadı', sp && +sp.kapora === 600, sp && sp.kapora);
});

// ---------------- K15 ----------------
let SK15;
await K('K15', 'Taksit: USD satışa 2 taksit; 1. taksit Merkez Banka TL\'den kur 41', 'Merkez mağaza (satış), Yönetici (taksit)', async () => {
  await adim('Merkez, Deneme Müşteri USD: 2 seri Gömlek Siyah USD veresiye = 20 USD', async () => { await satis(M1, { mid: C_USD, pb: 'USD', kalemler: [{ uid: U_G, renk: 'Siyah', adet: 2 }], odemeler: [] }); await onayla(M1); SK15 = await sonSatis(M1); },
    () => [[SK(U_G, R.gSiyah, 'L-merkez'), -ADET(2)], [CKU(C_USD), MONEY(20)]]);
  await adim('yönetici 2 taksit planı; 1. taksit (10 USD) Merkez Banka TL\'ye, 1 USD = 41 → banka +410, USD borç −10', async () => {
    await bekleK(() => A.p.evaluate((id) => !!db.satislar.find(s => s.id === id), SK15));
    await A.p.evaluate((id) => { odemePlaniAc(id); $('op-n').value = '2'; odemePlaniKaydet(id); try { closeM(); } catch (e) {} }, SK15); await sakin();
    await A.p.evaluate(([id, h]) => { taksitOde(id, 0); $('tk-hs').value = String(h); taksitGuncelle(); $('tk-kur').value = '41'; taksitGuncelle(); taksitOdeKaydet(id, 0); try { closeM(); } catch (e) {} }, [SK15, H.mBanka]); await onayla(A); },
    () => [[HK(H.mBanka), MONEY(410)], [CKU(C_USD), -MONEY(10)]]);
  const s = sk('satislar', SK15); kontrol('1. taksit ödendi, 2. taksit açık', s && s.taksitler && s.taksitler.length === 2 && s.taksitler[0].odendi && !s.taksitler[1].odendi, s && s.taksitler);
});

// ---------------- K16 ----------------
await K('K16', 'İade ve iptal: K5 satışından 1 seri iade (cariye); yönetici bir satışı (K6) iptal eder', 'Merkez mağaza (red), Ortak (iade), Yönetici (iptal)', async () => {
  await toastYakala(M1);
  await adim('Merkez mağaza iade almak ister → BAŞTAN engellenir', async () => { await M1.p.evaluate((id) => iadeAl(id), SK5); await kapat(M1); }, () => []);
  kontrol('mağazanın iadesi engellendi ("yalnız yönetici / ortak")', /yalnız yönetici/i.test(await toastlar(M1)), await toastlar(M1));
  await lokSec(O, 'L-merkez');
  await adim('ortak: K5 satışından 1 seri Gömlek Siyah iadesi (cari alacak) → stok Merkez +1, cari −400', async () => { await bekleK(() => O.p.evaluate((id) => !!db.satislar.find(s => s.id === id), SK5));
    await O.p.evaluate((id) => { iadeAl(id); const s = db.satislar.find(x => x.id === id); const i = s.kalemler.findIndex(k => /Gömlek/.test(k.urun)); iadeAdet(i, 'Siyah', 1, s.kalemler[i].mik); if ($('iade-nakit')) $('iade-nakit').checked = false; iadeKaydet(); try { closeM(); } catch (e) {} }, SK5); await onayla(O); },
    () => [[SK(U_G, R.gSiyah, 'L-merkez'), ADET(1)], [CK(C_TL), -MONEY(400)]]);
  await toastYakala(M1);
  await adim('Merkez mağaza satış iptal etmek ister → BAŞTAN engellenir', async () => { await M1.p.evaluate((id) => silSatis(id), SK6); await kapat(M1); }, () => []);
  kontrol('mağazanın iptali engellendi', /yalnız yönetici/i.test(await toastlar(M1)), await toastlar(M1));
  await adim('yönetici K6 USD satışını iptal eder → stok +2 seri, USD kasa −10, USD borç −10', async () => { await A.p.evaluate((id) => silSatis(id), SK6); await onayla(A); },
    () => [[SK(U_G, R.gSiyah, 'L-merkez'), ADET(2)], [HK(H.mUSD), -MONEY(10)], [CKU(C_USD), -MONEY(10)]]);
  const s = sk('satislar', SK6); kontrol('iptal edilen satış SİLİNMEDİ: iptal işaretli duruyor', !!s && s.iptal === true, s && { iptal: s.iptal });
});

// ---------------- K18 ----------------
await K('K18', 'İnternet kesintisi: Bölge çevrimdışı 1 satış + 1 tahsilat; bağlanınca BİR kez işlenir', 'Bölge mağaza; kontrol: Yönetici', async () => {
  const say0 = { s: skHepsi('satislar').length, h: skHepsi('hareketler').length };
  await lokSec(M2, 'L-bolge'); await ofline(M2);
  const oz1 = ozetHepsi();
  await satis(M2, { mid: C_TL, pb: 'TL', kalemler: [{ uid: U_T, renk: 'Beyaz', adet: 3 }], odemeler: [{ tur: 'Nakit', tutar: 300, hesapId: H.bTL }] }); await onayla(M2);
  await tah(M2, C_TL, { hesap: H.bTL, borcPB: 'TL', tutar: 50 }); await onayla(M2); await bekle(4000);
  const bek = (await durum(M2)).b, oz2 = ozetHepsi();
  const ayni = [...new Set([...oz1.keys(), ...oz2.keys()])].every(k => (oz1.get(k) || 0) === (oz2.get(k) || 0));
  kontrol('çevrimdışıyken işlemler cihazda BEKLİYOR (' + bek + ' işlem) ve sunucuda henüz hiçbir şey değişmedi', bek >= 2 && ayni, { bek, ayni });
  await adim('Bölge yeniden bağlanır → bekleyen satış ve tahsilat işlenir', async () => { await online(M2); await sakin(M2); await bekle(3000); },
    () => [[SK(U_T, R.tBeyaz, 'L-bolge'), -ADET(3)], [HK(H.bTL), MONEY(350)], [CK(C_TL), -MONEY(50)]]);
  await M2.p.evaluate(() => window.dispatchEvent(new Event('online'))); await sakin(); await bekle(2000);
  const say1 = { s: skHepsi('satislar').length, h: skHepsi('hareketler').length }; const ozSon = ozetHepsi();
  kontrol('ÇİFT KAYIT YOK: sunucuda tam 1 yeni satış ve tahsilat; ikinci "online" sinyalinden sonra bakiye değişmedi', say1.s - say0.s === 1 && ozSon.get(HK(H.bTL)) === oz2.get(HK(H.bTL)) + MONEY(350), { say0, say1 });
});

// ---------------- K19 ----------------
await K('K19', 'Aynı anda iki cihaz: Merkez\'deki son 5 seri Pantolon Lacivert\'i iki cihaz aynı anda satar', 'Merkez mağaza + Yönetici (Merkez\'de)', async () => {
  await lokSec(A, 'L-merkez'); await lokSec(M1, 'L-merkez');
  const kalan = (ozetHepsi().get(SK(U_P, R.pLac, 'L-merkez')) || 0) / 1000;
  kontrol('başlangıç: Merkez\'de ' + kalan + ' seri Pantolon Lacivert', kalan === 5, kalan);
  const sp0 = skHepsi('musSiparis').length;
  await adim(`iki cihaz (ikisi çevrimdışı) aynı ${kalan} seriyi Deneme Müşteri TL'ye vadeli satar, AYNI ANDA bağlanır → stok eksiye düşmez; ikinci satış reddedilir ya da bekleyen siparişe döner`, async () => {
    await ofline(A); await ofline(M1);
    await satis(A, { mid: C_TL, pb: 'TL', kalemler: [{ uid: U_P, renk: 'Lacivert', adet: kalan }], odemeler: [] }); await onayla(A);
    await satis(M1, { mid: C_TL, pb: 'TL', kalemler: [{ uid: U_P, renk: 'Lacivert', adet: kalan }], odemeler: [] }); await onayla(M1);
    await Promise.all([online(A), online(M1)]); await sakin(A, M1); await bekle(5000); await sakin(); },
    () => [[SK(U_P, R.pLac, 'L-merkez'), -ADET(kalan)], [CK(C_TL), MONEY(kalan * 450)]]);
  const son = ozetHepsi().get(SK(U_P, R.pLac, 'L-merkez')) || 0; const sp = skHepsi('musSiparis').filter(o => o.mid === C_TL && !o.iptal).slice(sp0 ? 0 : 0);
  const bekleyen = skHepsi('musSiparis').filter(o => o.mid === C_TL && !o.iptal && (o.satirlar || []).some(x => x.uid === U_P)).reduce((a, o) => a + o.satirlar.filter(x => x.uid === U_P).reduce((b, x) => b + (x.istenen - (x.teslim || 0)), 0), 0);
  const dA = await durum(A), dM = await durum(M1);
  kontrol('Merkez Pantolon stoğu 0 (EKSİYE DÜŞMEDİ)', son === 0, son);
  kontrol('fazla istenen ' + kalan + ' seri bekleyen siparişe döndü (ya da açıkça reddedildi ve görünür)', bekleyen === kalan || dA.r + dM.r >= 1, { bekleyen, dA, dM });
  not('eşzamanlı satış sonrası: bekleyen sipariş ' + bekleyen + ' seri; cihaz durumları A=' + JSON.stringify(dA) + ' M1=' + JSON.stringify(dM));
});

// ---------------- K17 ----------------
await K('K17', 'Müşteri portalı: Portal Müşteri 1 2 Tişört ister, Merkez (yönetici) onaylar; stok yetmezse siparişe çevrilir; müşteri ekranında aynı durum; Portal Müşteri 2 göremez', 'Deneme Portal Müşteri 1 ve 2, Yönetici (Merkez), Merkez mağaza (negatif)', async () => {
  await lokSec(A, 'L-merkez');
  await A.p.evaluate(() => bulutYayinla()); await bekle(3000);
  P1 = await cihaz('P1', 'Deneme Portal Müşteri 1', null, 51, { portal: true }); P2 = await cihaz('P2', 'Deneme Portal Müşteri 2', null, 52, { portal: true });
  kontrol('iki portal müşterisi gerçek hesaplarıyla girdi, kendi carilerine bağlı (9104, 9105)', P1.r.rol === 'musteri' && +P1.r.cari === C_P1 && +P2.r.cari === C_P2, { P1: P1.r, P2: P2.r });
  const metin = (P) => P.p.evaluate(() => (document.getElementById('pov') || {}).innerText || '');
  const hesabim = (P) => P.p.evaluate(() => { const b = [...document.querySelectorAll('#pov button')].find(x => x.textContent.trim() === '👤'); if (b) b.click(); });
  const bekleMetin = async (P, f, ms = 30000) => { const t0 = Date.now(); let t = ''; while (Date.now() - t0 < ms) { t = await metin(P); if (f(t)) return { ok: true, t }; await bekle(500); } return { ok: false, t: t.slice(0, 600) }; };
  let bp, PMID = null;
  await adim('Portal Müşteri 1 portaldan 2 Tişört Beyaz ister; yönetici (Merkez) onaylar → TL satış 200 TL, Merkez stok −2', async () => {
    await P1.p.evaluate((rid) => { portalSepet = [{ uid: 9302, urun: 'Deneme Tişört', mik: 2, birim: 'adet', renkler: [{ ad: 'Beyaz', rid, mik: 2 }] }]; if (!portalTel) portalTel = '5550000001'; portalGonder(); }, R.tBeyaz);
    await bekle(2000); await hesabim(P1);
    bp = await bekleK(() => A.p.evaluate(() => { const o = (db.bekleyenPortal || []).find(x => x.bulutId && /Portal Müşteri 1/.test(x.mus || '')); return o ? { id: o.id, mid: o.mid } : null; }), 40000);
    if (!bp) throw new Error('portal siparişi yöneticiye hiç düşmedi');
    const bp30 = await bekleK(() => A.p.evaluate((id) => { const o = (db.bekleyenPortal || []).find(x => x.id === id); return o && o.mid ? { mid: o.mid } : null; }, bp.id), 30000);
    PMID = bp30 ? bp30.mid : 0; SONUC.K17.notlar.push('yöneticiye düşen sipariş cari eşlemesi: ' + (PMID || 'YOK (mid 0)'));
    await toastYakala(A); await A.p.evaluate((id) => portalOnay(id), bp.id); await bekle(600); SONUC.K17.notlar.push('onay penceresi: ' + await A.p.evaluate(() => (document.querySelector('#cov.show #cMsg') || {}).textContent || '(yok)')); await onayla(A); await bekle(1500);
    SONUC.K17.notlar.push('onay mesajları: ' + await toastlar(A)); },
    () => { const s = skHepsi('satislar').filter(x => x.kaynak === 'portal' && !x.iptal).slice(-1)[0]; return [[SK(U_T, R.tBeyaz, 'L-merkez'), -ADET(2)], [CK(s ? s.mid : C_P1), MONEY(200)]]; });
  kontrol('portal siparişi Portal Müşteri 1\'in carisine (9104) BAĞLANDI', PMID === C_P1, { mid: PMID });
  const ps = skHepsi('satislar').filter(s => s.kaynak === 'portal' && !s.iptal); not('portal satışı: ' + JSON.stringify(ps.map(s => ({ mid: s.mid, mus: s.musteri || s.mus, tutar: s.tutar, lok: s.lokId })))); kontrol('portal satışı Portal Müşteri 1 carisinde (9104), TL, 200 TL, Merkez', ps.length === 1 && +ps[0].mid === C_P1 && (ps[0].pb || 'TL') === 'TL' && +ps[0].tutar === 200 && ps[0].lokId === 'L-merkez', ps.map(s => ({ t: s.tutar, pb: s.pb, lok: s.lokId })));
  const g1 = await bekleMetin(P1, t => /onaylandı/i.test(t)); kontrol('müşteri 1 ekranında sipariş "Onaylandı" (sayfa yenilenmeden)', g1.ok, g1.t && g1.t.slice(0, 300));
  await adim('Portal Müşteri 1 2 seri Pantolon Lacivert ister (Merkez\'de stok 0); yönetici onaylarken "siparişe çevir" → bekleyen sipariş 0/2, stok eksiye düşmez', async () => {
    await P1.p.evaluate((rid) => { portalSepet = [{ uid: 9303, urun: 'Deneme Pantolon', mik: 2, birim: 'seri', renkler: [{ ad: 'Lacivert', rid, mik: 2 }] }]; portalGonder(); }, R.pLac);
    await bekle(2000); await hesabim(P1);
    const bp2 = await bekleK(() => A.p.evaluate((eski) => { const o = (db.bekleyenPortal || []).find(x => x.bulutId && /Portal Müşteri 1/.test(x.mus || '') && x.id !== eski); return o ? { id: o.id } : null; }, bp.id), 40000);
    if (!bp2) throw new Error('ikinci portal siparişi düşmedi — müşteri ekranındaki son mesaj: ' + await P1.p.evaluate(() => (document.getElementById('toast') || {}).textContent || '(yok)')); /* v198: sipariş müşteri tarafında gönderilmediyse nedeni (stok kırpma vb.) görünür */ await A.p.evaluate((id) => portalOnay(id), bp2.id); await bekle(500); not('onay mesajı: ' + await A.p.evaluate(() => ($('cMsg') || {}).textContent || '')); await onayla(A); }, () => []);
  const spP = skHepsi('musSiparis').filter(o => o.kaynak === 'portal' && !o.iptal); not('portal bekleyen siparişler: ' + JSON.stringify(spP.map(o => ({ mid: o.mid, satir: (o.satirlar || []).map(x => x.uid + ':' + (x.teslim || 0) + '/' + x.istenen) })))); const pan = spP.flatMap(o => o.satirlar || []).filter(x => x.uid === U_P);
  kontrol('portal siparişi bekleyen siparişe çevrildi: Pantolon 0/2 teslim', pan.length === 1 && pan[0].istenen === 2 && !(pan[0].teslim > 0), pan);
  const g2 = await bekleMetin(P1, t => /0\/2/.test(t)); kontrol('müşteri 1 ekranında "0/2" bekleyen sipariş', g2.ok, g2.t && g2.t.slice(0, 300));
  const t2 = await metin(P2); const dene = (P, f) => P.p.evaluate(`(${f})().then(() => 'izin', e => e && e.code === 'permission-denied' ? 'red' : 'hata:' + (e && e.code))`);
  const r = { sipQ: await dene(P2, `() => firebase.firestore().collection('siparisler').where('mid','==',9104).get()`), isletme: await dene(P2, `() => firebase.firestore().collection('isletme').doc('iqbasics').collection('k_satislar').get()`),
    ozet: await dene(P2, `() => firebase.firestore().collection('isletme').doc('iqbasics').collection('ozet').doc('c|9104|bakiye').get()`) };
  kontrol('Portal Müşteri 2, Müşteri 1\'in siparişlerini / işletme kayıtlarını / bakiyesini OKUYAMAZ; ekranında Müşteri 1\'e ait bir şey yok', r.sipQ === 'red' && r.isletme === 'red' && r.ozet === 'red' && !/Portal Müşteri 1|0\/2/.test(t2), { r, t2: t2.slice(0, 200) });
  const mDene = await dene(M1, `() => firebase.firestore().collection('siparisler').get()`);
  kontrol('Merkez MAĞAZA hesabı portal siparişlerini okuyamaz (onay yalnız yöneticide — test metnindeki "Merkez onaylar" adımı yönetici hesabıyla yapıldı)', mDene === 'red', mDene);
  not('K17 notu: portal onayını uygulama yalnız YÖNETİCİYE açıyor (siparisler okuma/güncelleme adminMi). "Merkez onaylar" adımı yönetici hesabı aktif lokasyon Merkez iken yapıldı.');
});

// ---------------- K20 ----------------
await K('K20', 'Gün sonu sayımı (Merkez): TL, USD, EUR nakit ayrı; fark gösterilir', 'Yönetici (Merkez)', async () => {
  await lokSec(A, 'L-merkez');
  const kn = await A.p.evaluate(() => { const r = gunSonuHesap(gunGun0(Date.now()), 'L-merkez'); return JSON.parse(JSON.stringify(r.kn)); });
  SONUC.K20.hareketler = await A.p.evaluate(() => { const g0 = gunGun0(Date.now()); return (db.hareketler || []).filter(h => h.tarih >= g0).map(h => ({ tip: h.tip, tur: h.tur, yon: h.yon, hesap: h.hesapId, lok: h.lokId, pb: h.pb, tutar: h.tutar, iptal: !!h.iptal })); });
  /* bağımsız: bugün Merkez nakit kasalarına giren / çıkan (defter) — 9201 TL, 9202 USD, 9203 EUR */
  const bTL = (BEK.get(HK(H.mTL)) || 0) / 100, bUSD = (BEK.get(HK(H.mUSD)) || 0) / 100, bEUR = (BEK.get(HK(H.mEUR)) || 0) / 100;
  not('gün sonu beklenen (uygulama): TL ' + kn.nakitTL + ', USD ' + kn.nakitUSD + ', EUR ' + kn.nakitEUR + ' · bağımsız defter (bugünkü kasa hareketleri): TL ' + bTL + ', USD ' + bUSD + ', EUR ' + bEUR);
  kontrol('beklenen nakit her para biriminde AYRI ve bağımsız defterle aynı (TL ' + bTL + ', USD ' + bUSD + ', EUR ' + bEUR + ')', Math.abs(kn.nakitTL - bTL) < 0.005 && Math.abs(kn.nakitUSD - bUSD) < 0.005 && Math.abs(kn.nakitEUR - bEUR) < 0.005, { app: { TL: kn.nakitTL, USD: kn.nakitUSD, EUR: kn.nakitEUR }, defter: { TL: bTL, USD: bUSD, EUR: bEUR } });
  await A.p.evaluate(([tl, usd, eur]) => { gunSonuAc(gunGun0(Date.now()), 'L-merkez'); $('gs-nakitTL').value = String(tl); $('gs-nakitUSD').value = String(usd - 1); $('gs-nakitEUR').value = String(eur); gunSonuKaydet(); }, [kn.nakitTL, kn.nakitUSD, kn.nakitEUR]); await onayla(A); await sakin();
  const gs = await A.p.evaluate(() => JSON.parse(JSON.stringify((db.gunSonu || []).filter(x => x.tip !== 'kapanis').slice(-1)[0] || null)));
  kontrol('sayım kaydedildi; USD\'de 1 USD eksik sayıldı → fark gösterildi (TL karşılığı −40)', !!gs && Math.round(+gs.fark) === -40, gs && { fark: gs.fark, say: gs.say });
  const ekran = await A.p.evaluate(() => { gunSonuAc(gunGun0(Date.now()), 'L-merkez'); return (document.getElementById('ov') || {}).innerText || ''; }); await kapat(A);
  kontrol('gün sonu ekranında üç para birimi ayrı satırda', /Nakit ₺/.test(ekran) && /Nakit Dolar/.test(ekran) && /Nakit Euro/.test(ekran), ekran.slice(0, 300));
});

// ---------------- K22 ----------------
await K('K22', 'Eski sürüm cihaz: enAzSurum cihazın sürümünden BÜYÜK iken işlem reddedilir, geri alınır, "Eski işlemler"de görünür; eski değere dönünce normal', 'Merkez mağaza; bayrak: staging veritabanı (sahip)', async () => {
  /* v198: eşik cihazın KENDİ sürümünün bir üstü (eskiden sabit 194 — cihazlar 194'ü geçince test eskidi); sonunda başlangıç değerine döner */
  const SURUM = await M1.p.evaluate(() => _uygNo()), ENAZ0 = +((((rest('GET', KOK) || {}).fields || {}).enAzSurum || {}).integerValue || 0);
  not('cihaz sürümü ' + SURUM + ', başlangıç enAzSurum ' + ENAZ0 + ' → deneme eşiği ' + (SURUM + 1));
  await sakin(); isletmeYaz({ enAzSurum: SURUM + 1 }); await bekle(4000);
  await adim('enAzSurum = cihaz sürümü + 1: Merkez mağaza 10 TL nakit tahsilat yapar → sunucu reddeder ("surumEski"), hiçbir bakiye değişmez', async () => { await tah(M1, C_TL, { hesap: H.mTL, borcPB: 'TL', tutar: 10 }); await onayla(M1); await sakin(M1); await bekle(3000); }, () => []);
  const d = await durum(M1), eski = await M1.p.evaluate(() => _b2EskiModelListe().map(x => ({ id: x.id, durum: x.durum || 'bekliyor' })));
  const yerel = await M1.p.evaluate(() => Math.round((cari(9101).bakiye || 0) * 100)), sunucu = ozetHepsi().get(CK(C_TL)) || 0;
  kontrol('red sebebi "surumEski"; işlem cihazda geri alındı (yerel = sunucu) ve "♻️ Eski işlemler" listesinde saklandı', d.k.some(x => /surumEski/.test(x)) && yerel === sunucu && eski.length >= 1, { d, eski, yerel, sunucu });
  const ekran = await M1.p.evaluate(() => { try { eskiIslemEkrani(); } catch (e) { return 'hata:' + e.message; } return (document.getElementById('ov') || {}).innerText || ''; }); await kapat(M1);
  kontrol('"♻️ Eski işlemler" ekranı işlemi gösteriyor', /10/.test(ekran) && ekran.length > 20, ekran.slice(0, 300));
  isletmeYaz({ enAzSurum: ENAZ0 }); await bekle(4000);
  await M1.p.evaluate(() => { _b2.m.durum().kuyruk.filter(x => x.durum === 'reddedildi').forEach(x => _b2.m.vazgec(x.id)); });
  await adim('enAzSurum başlangıç değerine geri alındı: aynı tahsilat yeniden yapılır → normal işlenir', async () => { await tah(M1, C_TL, { hesap: H.mTL, borcPB: 'TL', tutar: 10 }); await onayla(M1); }, () => [[HK(H.mTL), MONEY(10)], [CK(C_TL), -MONEY(10)]]);
});

// ---------------- K21 ----------------
await K('K21', 'Gün sonu mutabakatı: yönetici "🧮 Mağaza mutabakatı" her lokasyon → "Tutarlı"', 'Yönetici', async () => {
  await sakin(); await bekle(3000);
  const MUT = {}; for (const l of ['L-merkez', 'L-bolge', 'D-ana', 'D-mamul', 'D-sevk', '']) MUT[l || 'lokasyonsuz'] = await A.p.evaluate(async (l) => { try { const r = await gunSonuMutabakatHesapla(l); return { tamam: r.tamam, acilis: r.acilisVar, isl: r.islemSayisi, sorun: (r.sorunlar || []).slice(0, 5).map(s => JSON.stringify(s).slice(0, 300)), satir: (r.satirlar || []).map(s => [s.k, s.bitis ?? s.sunucu ?? s.deger]) }; } catch (e) { return { hata: e.message }; } }, l);
  for (const [l, r] of Object.entries(MUT)) kontrol(`${l}: "Tutarlı" (açılış görüntüsü var, ${r.isl} işlem, bulgu yok)`, r.tamam === true && r.acilis === true, { tamam: r.tamam, acilis: r.acilis, sorun: r.sorun, hata: r.hata });
  const ekran = await A.p.evaluate(async () => { await gunSonuMutabakatAc('L-merkez'); return (document.getElementById('ov') || {}).innerText || ''; }); await kapat(A);
  kontrol('mutabakat ekranı Merkez için açıldı ve "Tutarlı" diyor', /tutarlı/i.test(ekran), ekran.slice(0, 300));
  engel('M3 "sunucu denetimi uyuşmazlığı" denetimi', 'Bu bölüm Cloud Functions (islemDenetle / islemUygula) tarafından yazılan denetim kayıtlarını okur; staging Spark planında işlevler yok, denetim koleksiyonu boş. Çalıştırılmadı.');
});

// ---------------- SON: bağımsız toplam mutabakat ----------------
await K('SON', 'Bağımsız toplam mutabakat: sunucudaki her stok / cari / kasa değeri = başlangıç + defter', '—', async () => {
  await sakin(); await bekle(2000); const son = ozetHepsi(); const fark = [];
  for (const k of new Set([...OZ0.keys(), ...son.keys(), ...BEK.keys()])) { if (!ilgili(k) || k.startsWith('m|')) continue; const bek = (OZ0.get(k) || 0) + (BEK.get(k) || 0), ger = son.get(k) || 0; if (bek !== ger) fark.push({ k: k.replace(/%3A/g, ':'), beklenen: bek, gercek: ger }); }
  kontrol('bütün stok / cari / kasa anahtarları bağımsız defterle aynı (' + [...son.keys()].filter(k => ilgili(k) && !k.startsWith('m|')).length + ' anahtar)', fark.length === 0, fark.slice(0, 20));
  for (const C of CIHAZ) { const d = await durum(C); kontrol(`${C.kod} cihazında bekleyen / hatalı işlem kalmadı`, !d.b && !d.h, d); }
  kontrol('canlı projeye giden istek: 0 (tarayıcıda engellenen: ' + CANLI_ISTEK.length + ')', CANLI_ISTEK.length === 0, CANLI_ISTEK.slice(0, 5));
  kontrol('sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 10));
});

await br.close();
let p = 0, f = 0; for (const r of Object.values(SONUC)) for (const k of r.kontroller) k.ok ? p++ : f++;
console.log(`\n${p} PASS, ${f} FAIL`); fs.writeFileSync(S + '/kabul/kabul-sonuc.json', JSON.stringify(SONUC, null, 1));
