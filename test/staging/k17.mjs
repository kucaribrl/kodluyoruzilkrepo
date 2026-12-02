// IQ BASICS — K17 STAGING DOĞRULAMASI (v199): portal siparişinin ONAY ÖNCESİ cari eşlemesi, gerçek staging Firebase'inde, staging sitesine DEPLOY ETMEDEN.
// Uygulama, depodaki index.html'den staging paketi olarak (staging/paketle.mjs: ORTAM_ZORLA = 'staging', canlı kimlik REDDEDİLİR) bu makinede
// 127.0.0.1 üzerinde sunulur; staging'in herkese açık web ayarı staging sitesinden okunur. Yalnız 3 hesap: Yönetici + Portal Müşteri 1 / 2.
// CI'da ÇALIŞMAZ (*.test.mjs değil). Staging VERİSİNE yazar → önce yedek (yedek.mjs al), sonra geri yükleme. Parola / anahtar depoda YOK
// (hesaplar staging/test-hesaplari.local.md, yetki FIREBASE_TOKEN). Canlıya giden her istek tarayıcıda engellenir ve sayılır; REST yalnız koruma.mjs.
// Kullanım (depo kökünden): node test/staging/k17.mjs   [IQ_K17_SIPARIS=5]   → sonuç: $IQ_STAGING_CIKTI/k17/k17-sonuc.json
import { chromium } from 'playwright'; import { spawnSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import crypto from 'crypto'; import http from 'http';
import { fileURLToPath } from 'url'; import { paketle } from '../../staging/paketle.mjs';
const BURA = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(BURA, '../..'), KORUMA = path.join(BURA, 'koruma.mjs');
const S = process.env.IQ_STAGING_CIKTI || fs.mkdtempSync(path.join(os.tmpdir(), 'iq-staging-k17-')), G = os.tmpdir(); fs.mkdirSync(S + '/k17', { recursive: true });
const STG = process.env.IQ_STAGING_PROJE || 'iq-basics-staging', N = Math.max(1, +process.env.IQ_K17_SIPARIS || 5);
if (STG === 'iq-basics' || !/(staging|test)/.test(STG)) { console.error('DUR: staging proje kimliği geçersiz: ' + STG); process.exit(1); }
const DOK = `https://firestore.googleapis.com/v1/projects/${STG}/databases/(default)/documents`, KOK = DOK + '/isletme/iqbasics';
const bekle = (ms) => new Promise(r => setTimeout(r, ms));
const canli = (u) => /(^|[^a-z0-9-])iq-basics(?![a-z0-9-])/i.test(u);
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

// ---------- kimlikler (staging/ornek-isletme.json) ----------
const U_T = 9302, RID_T_BEYAZ = 'r_5a6e0003-0000-4000-8000-000000000003', C_P1 = 9104, C_P2 = 9105, FIYAT = 100;
const SK = (uid, rid, lok) => `u|${uid}|${encodeURIComponent('r:' + rid)}|${encodeURIComponent(lok)}`, CK = (id) => `c|${id}|bakiye`;
const MONEY = (x) => Math.round(x * 100), ADET = (n) => Math.round(n * 1000);

// ---------- sonuç ----------
const SONUC = { kontroller: [], notlar: [], siparisler: [] }; let ok = 0, fail = 0;
const kontrol = (ad, k, x) => { SONUC.kontroller.push({ ad, ok: !!k, ...(k ? {} : { detay: x === undefined ? null : JSON.parse(JSON.stringify(x ?? null)) }) }); k ? ok++ : fail++;
  console.log((k ? '  PASS ' : '  FAIL ') + ad + (k ? '' : ' — ' + JSON.stringify(x ?? null).slice(0, 600))); };
const not = (m) => { SONUC.notlar.push(m); console.log('  NOT ' + m); };
const yaz = () => fs.writeFileSync(S + '/k17/k17-sonuc.json', JSON.stringify(SONUC, null, 1));

// ---------- 1) staging paketi (depodaki index.html, DEPLOY YOK) + yerel sunucu ----------
const siteHtml = await (await fetch(`https://${STG}.web.app/index.html`)).text();
const cfgM = siteHtml.match(/staging:\s*(\{"apiKey"[^}]*\})/); if (!cfgM) { console.error('DUR: staging web ayarı staging sitesinden okunamadı'); process.exit(1); }
const PAKET = paketle({ yapilandirma: JSON.parse(cfgM[1]), cikti: fs.mkdtempSync(path.join(os.tmpdir(), 'iq-k17-paket-')) });
if (PAKET.proje !== STG) { console.error('DUR: paket projesi staging değil: ' + PAKET.proje); process.exit(1); }
const HOST = path.join(PAKET.cikti, 'hosting'), TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html';
  if (p === '/sw.js') { r.writeHead(404); return r.end(); } /* service worker yok (sayfayı yeniden yüklemesin) */
  const f = path.join(HOST, path.normalize(p)); if (!f.startsWith(HOST) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TUR[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const SITE = `http://127.0.0.1:${srv.address().port}/`;
const surumDepo = (fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/APP_SURUM = '([^']+)'/) || [])[1];
not(`uygulama: depodaki index.html (APP_SURUM ${surumDepo}) staging paketi olarak ${SITE} — staging sitesine deploy YOK; proje ${PAKET.proje}`);

// ---------- 2) cihazlar ----------
const br = await chromium.launch(); const CANLI_ISTEK = [], SAYFA_HATA = [];
const AUTH_ENGEL = /unauthorized-domain|referer|referrer|API_KEY_HTTP_REFERRER_BLOCKED|requests-from-referer/i;
async function cihaz(kod, hesapAd, lok, no, { portal = false } = {}) {
  const acc = HSP(hesapAd); const c = await br.newContext({ serviceWorkers: 'block' }); const C = { kod, hesap: hesapAd, ctx: c };
  await c.route('**/*', r => { const u = r.request().url(); if (canli(decodeURIComponent(u))) { CANLI_ISTEK.push(u); return r.abort(); } const h = new URL(u).hostname; if (h === 'open.er-api.com' || h === 'cdn.jsdelivr.net') return r.abort(); return r.continue(); });
  const h = await c.newPage(); await h.goto(SITE + 'manifest.webmanifest'); await h.evaluate(([n, lok]) => { localStorage.clear(); localStorage.setItem('iq_cihaz_no', String(n)); localStorage.setItem('iq_bulutMimari', '2'); if (lok) localStorage.setItem('iq_aktifLok', lok); }, [no, lok]); await h.close();
  const p = await c.newPage(); C.p = p; p.on('pageerror', e => SAYFA_HATA.push(kod + ': ' + e.message)); p.on('dialog', d => d.accept().catch(() => {}));
  const giris = async ([e, s]) => { try { bulutBaslat(); await firebase.auth().signInWithEmailAndPassword(e, s); return null; } catch (x) { return String((x && (x.code || '')) + ' ' + (x && x.message || x)); } };
  if (portal) { await p.goto(SITE + '#siparis'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof portalCiz === 'function', null, { timeout: 40000 });
    const hata = await p.evaluate(giris, [acc.e, acc.s]).catch(x => String(x)); if (hata) return { hata };
    C.r = await p.evaluate(async () => { await bulutProfilYukle(); await bulutRolVerisiYukle(); portalView = 'hesap'; portalCiz();
      return { rol: bulutKul && bulutKul.rol, cari: bulutKul && bulutKul.cariId, ortam: ORTAM, proje: firebase.app().options.projectId, surum: APP_SURUM }; });
  } else { await p.goto(SITE); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof otoSenkron === 'function', null, { timeout: 40000 });
    const hata = await p.evaluate(giris, [acc.e, acc.s]).catch(x => String(x)); if (hata) return { hata };
    C.r = await p.evaluate(async () => { await bulutProfilYukle(); const ok = await otoSenkron(); return { ok, mod: _b2 && _b2.mod, rol: canliRol(), ortam: ORTAM, proje: firebase.app().options.projectId, lok: aktifLok, surum: APP_SURUM }; });
    await p.waitForFunction(() => window.renkMotoru && window.renkMotoru.hazir, null, { timeout: 30000 }).catch(() => {}); }
  if (C.r.ortam !== 'staging' || C.r.proje !== STG) throw new Error('ortam yanlış: ' + JSON.stringify(C.r));
  return C; }
const durum = (C) => C.p.evaluate(() => { if (!window._b2) return { b: 0, r: 0, h: 0, k: [] }; const d = _b2.m.durum(); return { b: d.bekleyen, r: d.reddedilen, h: d.hatali, k: d.kuyruk.filter(x => x.hata || x.durum === 'reddedildi').map(x => (x.durum + ':' + (x.hata || '')).slice(0, 200)) }; });
async function sakin(C) { for (let i = 0; i < 400; i++) { await bekle(150); if (!(await durum(C)).b) { await bekle(1800); return true; } } return false; }
const onayla = async (C) => { await bekle(250); for (let i = 0; i < 5; i++) { if (await C.p.locator('#cov.show').count()) { await C.p.click('#cYes'); await bekle(300); continue; } break; } };
async function bekleK(f, ms = 30000) { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await f(); if (v) return v; await bekle(300); } return v; }
const durRapor = async (m) => { console.log('DUR: ' + m); SONUC.dur = m; yaz(); try { await br.close(); } catch (e) {} srv.close(); fs.rmSync(PAKET.cikti, { recursive: true, force: true }); console.log(`${ok} PASS, ${fail + 1} FAIL`); process.exit(3); };

const OZ0 = ozetHepsi(); const BEK = new Map(); const bk = (k, d) => BEK.set(k, (BEK.get(k) || 0) + d);
let A = await cihaz('A', 'Yönetici', 'L-merkez', 11);
if (A.hata) await durRapor('Yönetici girişi yerel adresten REDDEDİLDİ (güvenlik ayarı değiştirilmedi): ' + A.hata.slice(0, 200) + (AUTH_ENGEL.test(A.hata) ? ' — alan adı / referer kısıtı' : ''));
await sakin(A); await A.p.evaluate(() => bulutYayinla()); await bekle(3000); /* kabul.mjs K17 ile aynı: yönetici kataloğu (stokla) yayınlar; yoksa portal sepeti stok 0 sanıp kırpar */
const P1 = await cihaz('P1', 'Deneme Portal Müşteri 1', null, 51, { portal: true }); if (P1.hata) await durRapor('Portal Müşteri 1 girişi reddedildi: ' + P1.hata.slice(0, 200));
const P2 = await cihaz('P2', 'Deneme Portal Müşteri 2', null, 52, { portal: true }); if (P2.hata) await durRapor('Portal Müşteri 2 girişi reddedildi: ' + P2.hata.slice(0, 200));
kontrol(`üç hesap yerel uygulamadan staging'e bağlandı (sürüm ${A.r.surum}); yönetici Bulut 2 ${A.r.mod}; portal müşterileri kendi carilerinde (9104, 9105)`,
  A.r.ok && ['katil', 'yukle'].includes(A.r.mod) && A.r.surum === surumDepo && +P1.r.cari === C_P1 && +P2.r.cari === C_P2 && P1.r.rol === 'musteri' && P2.r.rol === 'musteri', { A: A.r, P1: P1.r, P2: P2.r });
await sakin(A);
const ekran = await A.p.evaluate(() => { if (typeof cur !== 'undefined' && cur === 'portal') go('panel'); return cur; });
kontrol('yönetici Portal ekranında DEĞİL (orada eşleme yeniden denenir — hata gizlenirdi)', ekran !== 'portal', ekran);
/* yönetici cihazında her bulut siparişinin mid geçmişi (25 ms aralıkla): 9104'ten sonra başka değere dönüş = eşleme kaybı */
await A.p.evaluate(() => { window.__mid = {}; window.__midT = setInterval(() => { for (const o of (db.bekleyenPortal || [])) { if (!o || !o.bulutId) continue; const g = window.__mid[o.id] = window.__mid[o.id] || []; const m = +o.mid || 0; if (!g.length || g[g.length - 1] !== m) g.push(m); } }, 25); });

// ---------- 3) N sipariş: her biri onay ÖNCESİ yerelde + bulutta 9104, yankılardan sonra bozulmuyor ----------
const gorulen = new Set();
for (let i = 1; i <= N; i++) {
  /* her siparişte hesap AĞDAN okunsun (hatanın yolu): yönetici cihazının bu oturumda hatırladığı eşleme silinir — yalnız test, uygulama kodu değişmez */
  SONUC.notlar.push('sipariş ' + i + ' öncesi hatırlanan eşleme silindi: ' + await A.p.evaluate(() => { const n = Object.keys(_kulCariCache).length; for (const k of Object.keys(_kulCariCache)) delete _kulCariCache[k]; for (const k of Object.keys(_kulDogru)) delete _kulDogru[k]; return n; }));
  const g = await P1.p.evaluate(([rid]) => { portalSepet = [{ uid: 9302, urun: 'Deneme Tişört', mik: 1, birim: 'adet', renkler: [{ ad: 'Beyaz', rid, mik: 1 }] }]; if (!portalTel) portalTel = '5550000001';
    window.__ts = ''; const ot = window.toast; window.toast = (m) => { window.__ts = String(m); return ot(m); }; try { portalGonder(); } finally { window.toast = ot; } return window.__ts; }, [RID_T_BEYAZ]);
  const bp = await bekleK(() => A.p.evaluate((gor) => { const o = (db.bekleyenPortal || []).find(x => x.bulutId && /Portal Müşteri 1/.test(x.mus || '') && !gor.includes(x.id)); return o ? { id: o.id, bulutId: o.bulutId } : null; }, [...gorulen]), 40000);
  if (!bp) { kontrol(`sipariş ${i}: yöneticiye düştü`, false, { musteriMesaji: g }); continue; } gorulen.add(bp.id);
  const t0 = Date.now(); const ilk = await bekleK(() => A.p.evaluate((id) => { const o = db.bekleyenPortal.find(x => x.id === id); return o && +o.mid === 9104 ? true : null; }, bp.id), 20000);
  const sure = Date.now() - t0; await sakin(A); await bekle(3000);
  const yerel = await A.p.evaluate((id) => { const o = db.bekleyenPortal.find(x => x.id === id); return { mid: o && +o.mid, gecmis: (window.__mid[id] || []).slice() }; }, bp.id);
  const bulut = sk('bekleyenPortal', bp.id); const geriDonus = yerel.gecmis.some((m, j) => j > 0 && yerel.gecmis[j - 1] === C_P1 && m !== C_P1);
  SONUC.siparisler.push({ no: i, id: bp.id, eslemeMs: ilk ? sure : null, yerelMid: yerel.mid, bulutMid: bulut && bulut.mid, gecmis: yerel.gecmis, geriDonus });
  kontrol(`sipariş ${i}: hesap ağdan okundu, eşleme ${ilk ? sure + ' ms' : 'YOK'}; onay öncesi yerelde ${yerel.mid}, Firestore kaydında ${bulut && bulut.mid}; eski yankılardan sonra 9104'ten geri dönüş yok (geçmiş ${yerel.gecmis.join('→')})`,
    !!ilk && yerel.mid === C_P1 && bulut && +bulut.mid === C_P1 && !geriDonus, { bp, ilk, sure, yerel, bulut: bulut && { mid: bulut.mid } }); yaz();
}

// ---------- 4) bir siparişi onayla: satış / cari / stok bağımsız hesapla ----------
const onayId = [...gorulen][0]; const once = ozetHepsi(); const satisOnce = new Set(skHepsi('satislar').map(s => s.id));
await A.p.evaluate(() => { window.__t = []; const o = window.toast; if (!window.__tS) { window.__tS = 1; window.toast = (m, ...a) => { window.__t.push(String(m)); return o(m, ...a); }; } });
await A.p.evaluate((id) => portalOnay(id), onayId); await bekle(800); await onayla(A); await sakin(A); await bekle(2000);
const sonra = ozetHepsi(); bk(SK(U_T, RID_T_BEYAZ, 'L-merkez'), -ADET(1)); bk(CK(C_P1), MONEY(FIYAT));
const bek1 = new Map([[SK(U_T, RID_T_BEYAZ, 'L-merkez'), -ADET(1)], [CK(C_P1), MONEY(FIYAT)]]), sapma = [];
for (const k of new Set([...once.keys(), ...sonra.keys(), ...bek1.keys()])) { if (!ilgili(k) || k.startsWith('m|')) continue; const d = (sonra.get(k) || 0) - (once.get(k) || 0); if (d !== (bek1.get(k) || 0)) sapma.push({ k: k.replace(/%3A/g, ':'), beklenen: bek1.get(k) || 0, gercek: d }); }
kontrol('onay: Merkez Tişört Beyaz −1 adet, Portal Müşteri 1 (9104) cari +100 TL; başka hiçbir stok / cari / kasa değeri değişmedi (bağımsız hesap)', sapma.length === 0, { sapma, toast: await A.p.evaluate(() => window.__t.join(' | ')) });
const yeniSatis = skHepsi('satislar').filter(s => !satisOnce.has(s.id) && !s.iptal);
not('onaydan doğan satış: ' + JSON.stringify(yeniSatis.map(s => ({ mid: s.mid, tutar: s.tutar, pb: s.pb || 'TL', lok: s.lokId, kaynak: s.kaynak }))));
kontrol('onaydan doğan TEK satış Portal Müşteri 1 carisinde (9104), 100 TL, TL, Merkez, kaynak portal', yeniSatis.length === 1 && +yeniSatis[0].mid === C_P1 && +yeniSatis[0].tutar === FIYAT && (yeniSatis[0].pb || 'TL') === 'TL' && yeniSatis[0].lokId === 'L-merkez' && yeniSatis[0].kaynak === 'portal', yeniSatis);
const kalan = await A.p.evaluate((id) => (db.bekleyenPortal || []).filter(x => x.bulutId && /Portal Müşteri 1/.test(x.mus || '')).map(x => ({ id: x.id, mid: +x.mid })), onayId);
kontrol(`onaylanmayan ${N - 1} sipariş hâlâ bekliyor ve hepsi 9104'e bağlı`, kalan.length === N - 1 && kalan.every(x => x.mid === C_P1) && !kalan.some(x => x.id === onayId), kalan);

// ---------- 5) Portal Müşteri 2 göremez ----------
const t2 = await P2.p.evaluate(() => (document.getElementById('pov') || {}).innerText || '');
const dene = (P, f) => P.p.evaluate(`(${f})().then(() => 'izin', e => e && e.code === 'permission-denied' ? 'red' : 'hata:' + (e && e.code))`);
const r2 = { sipQ: await dene(P2, `() => firebase.firestore().collection('siparisler').where('mid','==',9104).get()`), bekleyen: await dene(P2, `() => firebase.firestore().collection('isletme').doc('iqbasics').collection('k_bekleyenPortal').get()`),
  satis: await dene(P2, `() => firebase.firestore().collection('isletme').doc('iqbasics').collection('k_satislar').get()`), ozet: await dene(P2, `() => firebase.firestore().collection('isletme').doc('iqbasics').collection('ozet').doc('c|9104|bakiye').get()`) };
kontrol('Portal Müşteri 2, Müşteri 1\'in siparişlerini / bekleyen kayıtlarını / satışlarını / bakiyesini OKUYAMAZ; ekranında Müşteri 1\'e ait bir şey yok', Object.values(r2).every(v => v === 'red') && !/Portal Müşteri 1/.test(t2), { r2, t2: t2.slice(0, 200) });

// ---------- 6) son: başlangıç + bağımsız defter, kuyruk, canlı istek, sayfa hatası ----------
await sakin(A); await bekle(2000); const son = ozetHepsi(), fark = [];
for (const k of new Set([...OZ0.keys(), ...son.keys(), ...BEK.keys()])) { if (!ilgili(k) || k.startsWith('m|')) continue; const b = (OZ0.get(k) || 0) + (BEK.get(k) || 0), g = son.get(k) || 0; if (b !== g) fark.push({ k: k.replace(/%3A/g, ':'), beklenen: b, gercek: g }); }
kontrol('bütün stok / cari / kasa değerleri = başlangıç + bağımsız defter (siparişler onaysızken hiçbir şey değiştirmedi)', fark.length === 0, fark.slice(0, 20));
const d = await durum(A); kontrol('yönetici cihazında bekleyen / reddedilen / hatalı işlem yok', !d.b && !d.r && !d.h, d);
kontrol('canlı projeye giden istek: 0 (tarayıcıda engellenen: ' + CANLI_ISTEK.length + ')', CANLI_ISTEK.length === 0, CANLI_ISTEK.slice(0, 5));
kontrol('sayfa hatası yok', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 10));
await A.p.evaluate(() => clearInterval(window.__midT));
await br.close(); srv.close(); fs.rmSync(PAKET.cikti, { recursive: true, force: true }); yaz();
console.log(`\n${ok} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
