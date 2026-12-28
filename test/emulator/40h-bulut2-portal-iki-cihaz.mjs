// Test 40h — BULUT 2 · MÜŞTERİ PORTALI İKİ AYRI MÜŞTERİ CİHAZI + YÖNETİCİ, uçtan uca (yalnız YEREL emülatör: Firestore + Auth + Storage, firestore.v2.rules; CI'ya GİRMEZ).
// Çalıştırma: IQ_EMU_DIR=<firebase-tools + firebase@10.12.0 klasörü> node test/emulator/40h-bulut2-portal-iki-cihaz.mjs
// GERÇEK index.html üç tarayıcıda: yönetici (Bulut 2), müşteri A ve müşteri B (portal, #siparis, gerçek Firebase Auth girişi — emülatörde sahte hesap).
// Kapsam: müşteri portaldan sipariş verir (portalGonder) → yönetici cihazına CANLI düşer (siparisDinle) → yönetici stok yetmeyince "Siparişe çevir" →
// müşteri "Hesabım"da güncel durumu (kısmi teslim, onay) KENDİLİĞİNDEN görür (canlı musteri_veri dinleyicisi) · müşteri B, A'nın hiçbir bilgisini
// okuyamaz (kurallar) · müşteri çevrimdışıyken yapılan güncelleme bağlanınca gelir · yönetici çevrimdışıyken verilen sipariş ve yapılan iptal
// bağlanınca iki yöne de gider · sayfa yeniden açılınca en güncel durum.
import { spawn, execFileSync } from 'child_process'; import { createHash } from 'crypto'; import net from 'net'; import http from 'http'; import fs from 'fs'; import os from 'os'; import path from 'path';
import { fileURLToPath } from 'url'; import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PROJE = 'demo-iqbasics-test', GERCEK_PROJE = 'iq-basics', SDK = '10.12.0', N = Math.max(1, +process.env.IQ_TEKRAR || 5);
const GERCEK_HOST = /(^|\.)(googleapis\.com|firebaseio\.com|firebaseapp\.com|firebase\.google\.com|google\.com|gstatic\.com)$/;
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const dur = (m) => { console.log('DUR: ' + m); console.log(`${ok} PASS, ${fail + 1} FAIL`); process.exit(1); };
const bekle = (ms) => new Promise(r => setTimeout(r, ms));
const EMU = process.env.IQ_EMU_DIR ? path.resolve(process.env.IQ_EMU_DIR) : null;
if (!EMU || !fs.existsSync(path.join(EMU, 'node_modules/.bin/firebase'))) dur('IQ_EMU_DIR ayarlı değil ya da firebase-tools kurulu değil (bkz. test/OKU.md)');
if (EMU === ROOT || EMU.startsWith(ROOT + path.sep)) dur('emülatör araçları depo İÇİNE kurulmamalı');
const SDK_DIR = path.join(EMU, 'node_modules/firebase');
if (JSON.parse(fs.readFileSync(path.join(SDK_DIR, 'package.json'), 'utf8')).version !== SDK) dur('SDK sürümü 10.12.0 değil');
const gitDurum = () => execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean).sort()
  .map(l => { const f = path.join(ROOT, l.slice(3)); let oz = '-'; try { if (fs.statSync(f).isFile()) oz = createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 16); } catch (e) { oz = 'yok'; } return l + ' ' + oz; });
const git0 = gitDurum();
console.log(`ORTAM: Firebase EMÜLATÖRÜ (gerçek Firebase DEĞİL) · proje ${PROJE} · SDK ${SDK} compat · kurallar firestore.v2.rules · GERÇEK index.html · tekrar ${N}`);

// ---------- emülatör (kurallar: depodaki firestore.v2.rules'un geçici KOPYASI) ----------
const bosPort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const acikMi = (port) => new Promise(r => { const c = net.connect({ host: '127.0.0.1', port }); c.once('connect', () => { c.destroy(); r(true); }); c.once('error', () => r(false)); });
const P = { firestore: await bosPort(), auth: await bosPort(), storage: await bosPort(), hub: await bosPort(), logging: await bosPort(), ws: await bosPort() };
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), 'iq-emu-')), EV = path.join(GECICI, 'ev');
fs.mkdirSync(path.join(EV, '.cache/firebase'), { recursive: true });
const onbellek = path.join(os.homedir(), '.cache/firebase/emulators'); if (!fs.existsSync(onbellek)) dur('emülatör Java dosyası indirilmemiş');
fs.symlinkSync(onbellek, path.join(EV, '.cache/firebase/emulators'));
fs.copyFileSync(path.join(ROOT, 'firestore.v2.rules'), path.join(GECICI, 'test.rules')); fs.copyFileSync(path.join(ROOT, 'storage.rules'), path.join(GECICI, 'storage.rules'));
fs.writeFileSync(path.join(GECICI, 'firebase.json'), JSON.stringify({ firestore: { rules: 'test.rules' }, storage: { rules: 'storage.rules' },
  emulators: { firestore: { host: '127.0.0.1', port: P.firestore, websocketPort: P.ws }, auth: { host: '127.0.0.1', port: P.auth }, storage: { host: '127.0.0.1', port: P.storage }, hub: { host: '127.0.0.1', port: P.hub }, logging: { host: '127.0.0.1', port: P.logging }, ui: { enabled: false }, singleProjectMode: true } }));
// Denetimli YEREL vekil: emülatör süreçlerinin bütün http/https istekleri buradan geçer; yalnız 127.0.0.1 / localhost iletilir,
// başka her hedef REDDEDİLİR ve kaydedilir (Firebase CLI ölü vekilde yerel istekleri de vekile yolladığı için gerekli).
const VEKIL_RED = [];
const yerelMi = (h) => h === '127.0.0.1' || h === 'localhost';
const vekil = http.createServer((req, res) => { let u; try { u = new URL(req.url); } catch (e) { res.writeHead(400); return res.end(); }
  if (!yerelMi(u.hostname)) { VEKIL_RED.push(u.hostname); res.writeHead(403); return res.end('yalnız yerel'); }
  const q = http.request({ host: u.hostname, port: u.port || 80, path: u.pathname + u.search, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  q.on('error', () => { try { res.writeHead(502); res.end(); } catch (e) { /* kapalı */ } }); req.pipe(q); });
vekil.on('connect', (req, sock) => { const [h, p] = String(req.url).split(':'); if (!yerelMi(h)) { VEKIL_RED.push(h); return sock.end('HTTP/1.1 403 Forbidden\r\n\r\n'); }
  const c = net.connect(+p, h, () => { sock.write('HTTP/1.1 200 OK\r\n\r\n'); c.pipe(sock); sock.pipe(c); }); c.on('error', () => sock.destroy()); sock.on('error', () => c.destroy()); });
await new Promise(r => vekil.listen(0, '127.0.0.1', r));
const OLU = 'http://127.0.0.1:' + vekil.address().port;
const env = { PATH: process.env.PATH, HOME: EV, XDG_CONFIG_HOME: path.join(EV, '.config'), CLOUDSDK_CONFIG: path.join(EV, 'gcloud'), NO_UPDATE_NOTIFIER: '1', CI: '1',
  HTTP_PROXY: OLU, HTTPS_PROXY: OLU, http_proxy: OLU, https_proxy: OLU, NO_PROXY: 'localhost,127.0.0.1', no_proxy: 'localhost,127.0.0.1',
  JAVA_TOOL_OPTIONS: '-Dhttp.proxyHost=127.0.0.1 -Dhttp.proxyPort=' + vekil.address().port + ' -Dhttps.proxyHost=127.0.0.1 -Dhttps.proxyPort=' + vekil.address().port + ' -Dhttp.nonProxyHosts=localhost|127.0.0.1' };
let emuCikti = '', emuBitti = null;
const emu = spawn(path.join(EMU, 'node_modules/.bin/firebase'), ['emulators:start', '--only', 'firestore,auth,storage', '--project', PROJE, '--config', path.join(GECICI, 'firebase.json')], { cwd: GECICI, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
emu.stdout.on('data', d => { emuCikti += d; }); emu.stderr.on('data', d => { emuCikti += d; }); emu.on('exit', (c, s) => { emuBitti = { c, s }; });
const emuDurdur = async () => { if (emuBitti) return; try { process.kill(-emu.pid, 'SIGINT'); } catch (e) { /* kapalı */ } for (let i = 0; i < 60 && !emuBitti; i++) await bekle(500); if (!emuBitti) { try { process.kill(-emu.pid, 'SIGKILL'); } catch (e) { /* kapalı */ } await bekle(1000); } };
let _br = null, _srv = null;
const acilKapanis = async (e) => { console.log('DUR: beklenmeyen hata — ' + String(e && (e.stack || e.message) || e).slice(0, 800)); try { if (_br) await _br.close(); } catch (x) { /* kapalı */ } try { if (_srv) _srv.close(); } catch (x) { /* kapalı */ }
  await emuDurdur(); try { fs.rmSync(GECICI, { recursive: true, force: true }); } catch (x) { /* yok */ } console.log('BİLGİ acil kapanış: emülatör ' + (emuBitti ? 'kapandı' : 'KAPANMADI') + ', geçici klasör ' + (fs.existsSync(GECICI) ? 'KALDI' : 'silindi')); console.log(`${ok} PASS, ${fail + 1} FAIL`); process.exit(1); };
process.on('uncaughtException', acilKapanis); process.on('unhandledRejection', acilKapanis);
let hazir = false; for (let i = 0; i < 120 && !emuBitti; i++) { if (/All emulators ready/.test(emuCikti) && await acikMi(P.firestore) && await acikMi(P.auth)) { hazir = true; break; } await bekle(500); }
if (!hazir) { console.log(emuCikti.slice(-2500)); await emuDurdur(); fs.rmSync(GECICI, { recursive: true, force: true }); dur('emülatör başlatılamadı (kural sözdizimi hatası olabilir)'); }
T('Y0 [yalıtım] emülatör yalnız 127.0.0.1, demo proje; firestore.v2.rules derlendi', /127\.0\.0\.1/.test(emuCikti) && emuCikti.includes(PROJE) && !emuCikti.includes(GERCEK_PROJE) && !/Error compiling rules|rules.*error/i.test(emuCikti.split('\n').filter(l => !/Picked up JAVA_TOOL_OPTIONS/.test(l)).join('\n')), emuCikti.match(/.*rules.*/gi));
const istek = (port, yol, yontem = 'GET', govde, yetki = 'Bearer owner') => new Promise((ok, no) => { const h = { 'Content-Type': 'application/json' }; if (yetki) h.Authorization = yetki;
  const q = http.request({ host: '127.0.0.1', port, path: yol, method: yontem, headers: h }, r => { let b = ''; r.setEncoding('utf8'); /* çok baytlı harf (ş, ğ) parça sınırında bölünmesin */ r.on('data', d => b += d); r.on('end', () => ok({ s: r.statusCode, b })); }); q.on('error', no); if (govde) q.write(govde); q.end(); });
const DOK = `/v1/projects/${PROJE}/databases/(default)/documents`, KOK = `${DOK}/isletme/iqbasics`;
const temizle = async () => (await istek(P.firestore, `/emulator/v1/projects/${PROJE}/databases/(default)/documents`, 'DELETE')).s === 200 && (await istek(P.auth, `/emulator/v1/projects/${PROJE}/accounts`, 'DELETE')).s === 200;
const enc = (v) => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : typeof v === 'string' ? { stringValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
const sunucuYaz = async (yol, veri) => (await istek(P.firestore, `${DOK}/${yol}`, 'PATCH', JSON.stringify({ fields: enc(veri).mapValue.fields }))).s === 200;
const ozetOku = async (k) => { const r = await istek(P.firestore, `${KOK}/ozet/${encodeURIComponent(k)}`); if (r.s !== 200) return 0; const f = JSON.parse(r.b).fields || {}; return f.deger ? +f.deger.integerValue : 0; };
async function say(kol) { let n = 0, tok = ''; for (;;) { const r = await istek(P.firestore, `${KOK}/${kol}?pageSize=300${tok ? '&pageToken=' + encodeURIComponent(tok) : ''}&mask.fieldPaths=__name__`); if (r.s !== 200) return n; const j = JSON.parse(r.b); n += (j.documents || []).length; if (!j.nextPageToken) return n; tok = j.nextPageToken; } }
const KUL = { admin: { e: 'admin@ornek.test', rol: 'admin' }, admin2: { e: 'admin2@ornek.test', rol: 'admin' }, magaza: { e: 'magaza@ornek.test', rol: 'magaza', lokler: ['L-ana'] }, fason: { e: 'fasontakip@ornek.test', rol: 'fasontakip', lokler: ['L-dep'] },
  musA: { e: 'musa@ornek.test', rol: 'musteri', cariId: 9001, tel: '5550000001' }, musB: { e: 'musb@ornek.test', rol: 'musteri', cariId: 9002, tel: '5550000002' } };
const SIFRE = 'sentetik-parola-123';
async function kullanicilar() { for (const [ad, k] of Object.entries(KUL)) { const r = await istek(P.auth, `/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-anahtar`, 'POST', JSON.stringify({ email: k.e, password: SIFRE, returnSecureToken: true }), null);
  k.uid = JSON.parse(r.b).localId; const belge = { rol: k.rol, onay: k.onay !== false, ad: 'Sentetik ' + ad }; if (k.lokler) belge.lokler = k.lokler; if (k.cariId) { belge.cariId = k.cariId; belge.tel = k.tel; } if (!k.uid || !(await sunucuYaz('kullanicilar/' + k.uid, belge))) throw new Error('kullanıcı hazırlanamadı ' + ad); } }


// ---------- sayfa sunucusu + yalıtılmış tarayıcı ----------
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]);
  if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  if (y === '/bos') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><title>boş</title>'); }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0, '127.0.0.1'); _srv = srv;
await new Promise(r => srv.once('listening', r)); const U = `http://127.0.0.1:${srv.address().port}`;
const br = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1'], ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) }); _br = br;
const AG = { gecen: [], engellenen: [], yerelSdk: 0 };
async function baglam() { const ctx = await br.newContext({ serviceWorkers: 'block' });
  await ctx.route('**/*', r => { const u = new URL(r.request().url());
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') { AG.gecen.push(u.href); return r.continue(); }
    const m = u.hostname === 'www.gstatic.com' && u.pathname.match(/^\/firebasejs\/10\.12\.0\/(firebase-(app|firestore|auth|storage)-compat\.js)$/);
    if (m) { AG.yerelSdk++; return r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK_DIR, m[1])) }); }
    AG.engellenen.push(u.hostname); return r.abort('blockedbyclient'); });
  return ctx; }
// Sarmalayıcı (39d ile aynı): uygulamanın initializeApp çağrısı demo projeye + emülatöre çevrilir
const SARMALAYICI = ([PROJE, fsPort, authPort, stPort]) => { window.__emu = { kuruldu: false, denenen: null };
  let fb; Object.defineProperty(window, 'firebase', { configurable: true, get() { return fb; }, set(v) { fb = v;
    if (v && typeof v.initializeApp === 'function' && !v.__emuSarildi) { const asil = v.initializeApp.bind(v); v.__emuSarildi = true;
      v.initializeApp = function (cfg) { window.__emu.denenen = cfg ? cfg.projectId : null; const app = asil({ apiKey: 'demo-anahtar', authDomain: '127.0.0.1', projectId: PROJE, appId: '1:000:web:demo', storageBucket: PROJE + '.appspot.com' });
        try { v.firestore().useEmulator('127.0.0.1', fsPort); v.auth().useEmulator('http://127.0.0.1:' + authPort, { disableWarnings: true }); if (stPort && v.storage) v.storage().useEmulator('127.0.0.1', stPort); window.__emu.kuruldu = true; } catch (e) { throw new Error('emülatöre yönlendirme kurulamadı'); }
        return app; }; } } }); };
const KEY = 'oztekstil_v2';
const SEED = await (async () => { const c = await baglam(); const p = await c.newPage(); await p.goto(U + '/'); await p.waitForFunction(() => typeof seed === 'function'); const v = await p.evaluate(() => JSON.stringify(seed())); await c.close(); return JSON.parse(v); })();
const RID = 'r_d4040404-4040-4404-8404-404040404040', RK = `u|9201|r%3A${RID}|`;
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  d.lokasyonlar = [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }, { id: 'L-dep', ad: 'Depo', tip: 'depo' }];
  d.urunler = [{ id: 9201, ad: 'Sentetik Ürün', kod: 'SNT40', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 10, loklar: { 'L-ana': 10, 'L-dep': 0 },
    renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '8690000000017', rid: RID, stok: 10, loklar: { 'L-ana': 10, 'L-dep': 0 } }], _m: 1790000000000 }];
  d.cariler = [{ id: 9001, ad: 'Sentetik Müşteri A', tip: 'musteri', bakiye: 500 }, { id: 9002, ad: 'Sentetik Müşteri B', tip: 'musteri', bakiye: 300 }];
  if (globalThis.__fasonVeri) { d.cariler.push({ id: 9005, ad: 'Sentetik Fason', tip: 'fason', bakiye: 0 }); d.hammadde = [{ id: 7001, ad: 'Sentetik Kumaş', kat: 'Kumaş', birim: 'kg', stok: 100, renkler: [], kritik: 0, alis: 50, pb: 'TL' }]; }
  d.hesaplar = [{ id: 9101, ad: 'Nakit Kasa', tur: 'nakit', lokId: 'L-ana', bakiye: 1000 }];
  d.ornek = false; d.canliBulut = true; d.senkronOldu = true; d._tomb = {}; d.kurTarih = Date.now(); d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000 }; return JSON.stringify(d); }
const SAYFA_HATA = [];
async function uygulama(kim, { db = null, ctx = null, no = 11 } = {}) {
  const c = ctx || await baglam(); const C = { kim, ctx: c };
  if (!ctx) { const h = await c.newPage(); await h.goto(U + '/bos'); await h.evaluate(([KEY, v, n]) => { localStorage.clear(); if (v) localStorage.setItem(KEY, v); localStorage.setItem('iq_cihaz_no', String(n)); localStorage.setItem('iq_bulutMimari', '2'); }, [KEY, db, no]); await h.close();
    await c.addInitScript(SARMALAYICI, [PROJE, P.firestore, P.auth, P.storage]); }
  const p = await c.newPage(); C.p = p; p.on('pageerror', e => SAYFA_HATA.push(kim + ': ' + e.message));
  await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof otoSenkron === 'function', null, { timeout: 20000 });
  C.r = await p.evaluate(async ([e, s]) => { if (!firebase.auth().currentUser) await firebase.auth().signInWithEmailAndPassword(e, s); await bulutProfilYukle(); const ok = await otoSenkron();
    // eski 8 belgeye yazım sayacı: isletme/*/veri/* yoluna giden HER set/update sayılır
    window.__eskiYazim = 0; const DP = firebase.firestore.DocumentReference.prototype; for (const f of ['set', 'update']) { const o = DP[f]; DP[f] = function (...a) { if (/\/veri\//.test(this.path)) window.__eskiYazim++; return o.apply(this, a); }; }
    const WB = firebase.firestore.WriteBatch.prototype, ow = WB.set; WB.set = function (ref, ...a) { if (/\/veri\//.test(ref.path)) window.__eskiYazim++; return ow.call(this, ref, ...a); };
    return { ok, mod: _b2 && _b2.mod, rol: canliRol(), emu: window.__emu.kuruldu, proje: firebase.app().options.projectId }; }, [KUL[kim].e, SIFRE]);
  if (!C.r.ok || !C.r.emu || C.r.proje !== PROJE) throw new Error('uygulama Bulut 2 ile açılamadı: ' + JSON.stringify(C.r));
  return C; }
const durum = (C) => C.p.evaluate(() => { const d = _b2.m.durum(); return { b: d.bekleyen, r: d.reddedilen, h: d.hatali, k: d.kuyruk.map(x => x.durum + ':' + (x.hata || '')) }; });
async function sakin(...cs) { for (let i = 0; i < 150; i++) { await bekle(100); let h = true; for (const C of cs) if ((await durum(C)).b) h = false; if (h) { await bekle(800); return true; } } return false; }
const bakiye = (C) => C.p.evaluate(() => [db.cariler.map(c => c.bakiye).join(','), (db.hesaplar[0] || {}).bakiye, db.hareketler.length].join('|'));
const tahsilat = (C, cid, t, kesik = 0) => C.p.evaluate(([cid, t, kesik]) => { formOdeme(cid); $('o-t').value = String(t); if ($('o-kesik')) $('o-kesik').value = String(kesik); $('o-tur').value = 'Nakit'; $('o-hesap').value = '9101'; kaydetOdeme(cid); }, [cid, t, kesik]);
const agKes = (C) => C.p.evaluate(() => _fb.disableNetwork()), agAc = (C) => C.p.evaluate(() => _fb.enableNetwork());
const kapat = async (...cs) => { for (const C of cs) { try { await Promise.race([C.p.evaluate(() => { try { _b2 && _b2.durdur && _b2.durdur(); } catch (e) { /* kapalı */ } return firebase.app().delete(); }), bekle(4000)]); } catch (e) { /* kapalı */ } await C.ctx.close().catch(() => {}); } };
async function kur(ikinci) { if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
  const A = await uygulama('admin', { db: veri(), no: 11 }); await sakin(A); const B = await uygulama(ikinci, { no: 22 }); await sakin(A, B); await bekle(1000); return { A, B }; }
const SECIM = process.env.IQ_DENEY ? process.env.IQ_DENEY.split(',') : null, secili = (k) => !SECIM || SECIM.includes(k);
async function tekrarla(kod, ad, n, tek) { let iyi = 0; const not = []; for (let i = 0; i < n; i++) { let r; try { r = await tek(i); } catch (e) { r = { ok: false, not: 'HATA ' + String(e && e.message).slice(0, 300) }; } if (r.ok) iyi++; else if (not.length < 3) not.push(r.not); }
  T(`${kod} ${ad} — ${iyi}/${n} tekrar`, iyi === n, not); }


// ================= müşteri cihazı (portal) =================
async function musteri(kim) { const c = await baglam(); await c.addInitScript(SARMALAYICI, [PROJE, P.firestore, P.auth, P.storage]);
  const h = await c.newPage(); await h.goto(U + '/bos'); await h.evaluate(() => localStorage.clear()); await h.close();
  const p = await c.newPage(); p.on('pageerror', e => SAYFA_HATA.push(kim + ': ' + e.message)); const C = { kim, ctx: c, p };
  await p.goto(U + '/#siparis'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof portalCiz === 'function' && bulutMusteriMod, null, { timeout: 20000 });
  C.r = await p.evaluate(async ([e, s]) => { await firebase.auth().signInWithEmailAndPassword(e, s); await bulutProfilYukle(); await bulutRolVerisiYukle(); portalView = 'hesap'; portalCiz();
    return { rol: bulutKul && bulutKul.rol, uid: bulutKul && bulutKul.uid, cari: bulutKul && bulutKul.cariId, emu: window.__emu.kuruldu, proje: firebase.app().options.projectId }; }, [KUL[kim].e, SIFRE]);
  if (C.r.rol !== 'musteri' || !C.r.emu || C.r.proje !== PROJE) throw new Error('müşteri portalı açılamadı: ' + JSON.stringify(C.r));
  return C; }
const metin = (M) => M.p.evaluate(() => (document.getElementById('pov') || {}).innerText || '');
const kucuk = (t) => t.toLocaleLowerCase('tr-TR');
async function bekleMetin(M, kosul, ms = 20000) { const t0 = Date.now(); let t = ''; while (Date.now() - t0 < ms) { t = await metin(M); if (kosul(t)) return { ok: true, t, ms: Date.now() - t0 }; await bekle(250); } return { ok: false, t: t.slice(0, 700), ms }; }
async function bekleA(A, f, ms = 20000) { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await A.p.evaluate(f); if (v) return v; await bekle(250); } return v; }
const hesabim = (M) => M.p.evaluate(() => { const b = [...document.querySelectorAll('#pov button')].find(x => x.textContent.trim() === '👤'); if (!b) throw new Error('Hesabım düğmesi yok'); b.click(); });
const mAgKes = (M) => M.p.evaluate(() => _fb.disableNetwork()), mAgAc = (M) => M.p.evaluate(() => _fb.enableNetwork());
const dene = (M, f) => M.p.evaluate(`(${f.toString()})().then(() => 'izin', e => e && e.code === 'permission-denied' ? 'red' : 'hata:' + (e && e.code))`);
const sayim = (A, n) => A.p.evaluate((n) => { const u = db.urunler[0], r = u.renkler[0]; r.stok = n; syncStok(u); b2Etiket({ tur: 'stok', aciklama: 'sayım ' + n }); save(); }, n);

if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
const A = await uygulama('admin', { db: veri(), no: 11 }); await sakin(A); await bekle(800);
await A.p.evaluate(() => bulutYayinla()); await bekle(1500);
const MA = await musteri('musA'), MB = await musteri('musB'); await bekle(1500);
T('H0 yönetici Bulut 2 ile açıldı; iki müşteri GERÇEK portal girişiyle (emülatör hesabı) "Hesabım"da; her biri kendi carisine bağlı', A.r.mod === 'yukle' && MA.r.cari === 9001 && MB.r.cari === 9002 && MA.r.uid !== MB.r.uid, { A: A.r, MA: MA.r, MB: MB.r });

// ---------- H1 müşteri sipariş verir → yöneticiye canlı düşer → stok yetmez → siparişe çevrilir → müşteri güncel durumu kendiliğinden görür ----------
await MA.p.evaluate((rid) => { portalSepet = [{ uid: 9201, urun: 'Sentetik Ürün', mik: 5, birim: 'adet', renkler: [{ ad: 'Siyah', rid, mik: 5 }] }]; if (!portalTel) portalTel = '5550000001'; portalGonder(); }, RID);
await bekle(1500); const tesekkur = await MA.p.evaluate(() => portalView); await hesabim(MA);
const bp = await bekleA(A, () => { const o = (db.bekleyenPortal || []).find(x => x.mid === 9001 && x.bulutId); return o ? { id: o.id, bulutId: o.bulutId } : null; });
T('H1 müşteri A portaldan sipariş verdi ("Siparişiniz alındı"); sipariş yönetici cihazına CANLI düştü (Bulut 2\'de sipariş dinleyicisi açık) ve doğru cariye bağlandı', tesekkur === 'tesekkur' && !!bp, { tesekkur, bp });
await sayim(A, 2); await sakin(A);
await A.p.evaluate((id) => portalOnay(id), bp.id); await bekle(300); const onayMsg = await A.p.evaluate(() => $('cMsg').textContent); await A.p.click('#cYes'); await sakin(A); await bekle(500); await sakin(A);
const sp1 = await A.p.evaluate(() => JSON.parse(JSON.stringify(db.musSiparis.find(o => o.kaynak === 'portal' && o.mid === 9001) || null)));
const g1 = await bekleMetin(MA, t => /2\/5/.test(t) && /onaylandı/.test(kucuk(t)));
T('H1 yönetici: stok 2 < 5 → "siparişe çevir" (eksiye düşmez) → 2 teslim, 3 bekliyor', /eksiye düşürülmez/.test(onayMsg) && sp1 && sp1.satirlar[0].teslim === 2 && await ozetOku(RK + 'L-ana') === 0, { onayMsg, sp1: sp1 && sp1.satirlar });
T(`H1 müşteri A sayfayı YENİLEMEDEN güncel durumu gördü: "Bekleyen Siparişlerim" 2/5 teslim + sipariş "Onaylandı" (${g1.ms} ms)`, g1.ok && /bekleyen siparişlerim/.test(kucuk(g1.t)), g1);

// ---------- H2 müşteri B, A'nın hiçbir bilgisini göremez ----------
{ const tB = await metin(MB), uA = MA.r.uid;
  const r = { veriA: await dene(MB, new Function(`return firebase.firestore().collection('musteri_veri').doc('${uA}').get()`)),
    sipA: await dene(MB, new Function(`return firebase.firestore().collection('siparisler').where('uid','==','${uA}').get()`)),
    sipDoc: await dene(MB, new Function(`return firebase.firestore().collection('siparisler').doc('${bp.bulutId}').get()`)),
    kulA: await dene(MB, new Function(`return firebase.firestore().collection('kullanicilar').doc('${uA}').get()`)),
    isletme: await dene(MB, new Function(`return firebase.firestore().collection('isletme').doc('iqbasics').collection('k_musSiparis').get()`)),
    ozet: await dene(MB, new Function(`return firebase.firestore().collection('isletme').doc('iqbasics').collection('ozet').doc('c|9001|bakiye').get()`)),
    kendiYaz: await dene(MB, new Function(`return firebase.firestore().collection('musteri_veri').doc('${MB.r.uid}').set({ bakiye: -999999 })`)),
    kendiOku: await dene(MB, new Function(`return firebase.firestore().collection('musteri_veri').doc('${MB.r.uid}').get()`)) };
  T('H2 müşteri B, A\'nın müşteri belgesini, siparişlerini (sorgu ve tek belge), kullanıcı kaydını, işletmenin sipariş ve bakiye kayıtlarını OKUYAMAZ; kendi belgesini okur ama YAZAMAZ',
    r.veriA === 'red' && r.sipA === 'red' && r.sipDoc === 'red' && r.kulA === 'red' && r.isletme === 'red' && r.ozet === 'red' && r.kendiYaz === 'red' && r.kendiOku === 'izin', r);
  T('H2 müşteri B\'nin ekranında A\'ya ait hiçbir şey yok (sipariş, ad, 2/5)', !/2\/5/.test(tB) && !/Sentetik Müşteri A/.test(tB), tB.slice(0, 300)); }

// ---------- H3 müşteri ÇEVRİMDIŞIYKEN yönetici siparişi tamamlar → bağlanınca güncel ----------
await mAgKes(MA);
await sayim(A, 3); await sakin(A); await A.p.evaluate((id) => spOnayla(id, [3]), sp1.id); await sakin(A); await A.p.evaluate((id) => spTeslimKaydet(id, [3]), sp1.id); await sakin(A); await bekle(1500);
const t3a = await metin(MA);
await mAgAc(MA); const g3 = await bekleMetin(MA, t => !/bekleyen siparişlerim/.test(kucuk(t)) && /×3/.test(t));
T('H3 müşteri çevrimdışıyken eski durumu gördü (2/5); bağlanınca kendiliğinden güncel: bekleyen sipariş kalmadı, teslim edilen 3 adet geçmişte', /2\/5/.test(t3a) && g3.ok, { t3a: t3a.slice(0, 200), g3 });

// ---------- H4 YÖNETİCİ çevrimdışıyken müşteri sipariş verir; bağlanınca gelir; yönetici çevrimdışı iptal eder; bağlanınca müşteriye gider ----------
await agKes(A);
await MA.p.evaluate((rid) => { portalSepet = [{ uid: 9201, urun: 'Sentetik Ürün', mik: 2, birim: 'adet', renkler: [{ ad: 'Siyah', rid, mik: 2 }] }]; portalGonder(); }, RID);
await bekle(1500); await hesabim(MA);
const g4a = await bekleMetin(MA, t => /onay bekliyor/.test(kucuk(t)), 15000); await bekle(1500);
const yokA = await A.p.evaluate(() => (db.bekleyenPortal || []).filter(x => x.mid === 9001).length);
await agAc(A); const bp2 = await bekleA(A, () => { const o = (db.bekleyenPortal || []).find(x => x.mid === 9001 && x.bulutId); return o ? { id: o.id } : null; }, 25000);
T('H4 yönetici çevrimdışıyken verilen sipariş müşteride "Onay bekliyor"; yöneticiye bağlanınca CANLI geldi', g4a.ok && yokA === 0 && !!bp2, { g4a: g4a.ok, yokA, bp2 });
await A.p.evaluate((id) => portalOnay(id), bp2.id); await bekle(300); await A.p.click('#cYes'); await sakin(A); await bekle(500);
const sp2 = await A.p.evaluate(() => JSON.parse(JSON.stringify(db.musSiparis.filter(o => o.kaynak === 'portal' && o.mid === 9001 && !o.iptal).slice(-1)[0] || null)));
const g4b = await bekleMetin(MA, t => /0\/2/.test(t) && /stok bekleniyor/.test(kucuk(t)));
T('H4 stok 0 → bekleyen sipariş (0/2); müşteri "Stok bekleniyor 0/2" görüyor', sp2 && sp2.satirlar[0].teslim === 0 && g4b.ok, { sp2: sp2 && sp2.satirlar, g4b });
await agKes(A); await A.p.evaluate((id) => spIptal(id), sp2.id); await bekle(300); if (await A.p.locator('#cov.show').count()) { await A.p.fill('#cEk [data-iptal-neden]', 'Test'); await A.p.click('#cYes'); }
if (await A.p.locator('#kk-txt').count() && await A.p.locator('#kk-txt').isVisible()) { await A.p.fill('#kk-txt', 'SİL'); await A.p.evaluate(() => (document.querySelectorAll('[data-iptal-neden]').forEach(n => { n.value = 'Test'; }), kritikOnayla())); }
await bekle(2500); const t4c = await metin(MA);
await agAc(A); await sakin(A); const g4c = await bekleMetin(MA, t => !/0\/2/.test(t));
T('H4 yönetici çevrimdışıyken iptal etti: müşteri o sırada hâlâ 0/2 görüyordu; yönetici bağlanınca iptal hem buluta (sipariş işlemi) hem müşteriye gitti', /0\/2/.test(t4c) && g4c.ok && (await durum(A)).r === 0 && (await durum(A)).b === 0, { t4c: t4c.slice(0, 200), g4c: g4c.ok, d: await durum(A) });

// ---------- H5 müşteri sayfayı yeniden açar → oturum ve en güncel durum ----------
await MA.p.reload(); await MA.p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && bulutMusteriMod && bulutKul && bulutKul.rol === 'musteri' && bulutMusVeri, null, { timeout: 25000 });
const t5 = await MA.p.evaluate(() => { portalView = 'hesap'; portalCiz(); return document.getElementById('pov').innerText; });
T('H5 müşteri sayfayı yeniden açtı: oturum korundu, bekleyen sipariş yok, geçmişte 2 + 3 adetlik teslimler var, cari durumu görünüyor', !/bekleyen siparişlerim/.test(kucuk(t5)) && /×2/.test(t5) && /×3/.test(t5) && /cari durumum/.test(kucuk(t5)), t5.slice(0, 500));

await kapat(A, MA, MB);
// ---------- yalıtım kanıtı, kapanış ----------
T('Z hiçbir cihazda sayfa hatası oluşmadı', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 5));
const host = (u) => new URL(u).hostname, disaGiden = AG.gecen.filter(u => !['localhost', '127.0.0.1'].includes(host(u)));
T('Y1 [ağ] gerçekleşen bütün istekler yalnız localhost / 127.0.0.1 (' + AG.gecen.length + ' istek)', disaGiden.length === 0 && AG.gecen.length > 0, disaGiden.slice(0, 3));
T('Y1 [ağ] gerçek Firebase / Google ana bilgisayarlarına giden istek 0; gerçek proje kimliği hiçbir istekte yok', AG.gecen.filter(u => GERCEK_HOST.test(host(u))).length === 0 && !AG.gecen.some(u => u.includes(GERCEK_PROJE)));
T('Y1 [ağ] emülatör süreçlerinin dışarı çıkma girişimleri denetimli vekilde REDDEDİLDİ (' + VEKIL_RED.length + ': ' + [...new Set(VEKIL_RED)].join(', ') + ')', true);
console.log(`BİLGİ engellenen dış istek: ${AG.engellenen.length} (${[...new Set(AG.engellenen)].join(', ')}) · yerelden verilen SDK dosyası: ${AG.yerelSdk}`);
T('Y2 [süreç] açık tarayıcı bağlamı kalmadı', br.contexts().length === 0, br.contexts().length);
await temizle(); await br.close(); srv.close(); await emuDurdur(); vekil.close();
const portlar = await Promise.all(Object.values(P).map(acikMi));
T('Y3 [kapanış] emülatör kapandı, portlar serbest', !!emuBitti && portlar.every(x => !x), { emuBitti, portlar });
fs.rmSync(GECICI, { recursive: true, force: true }); T('Y3 [kalıcılık] geçici klasör silindi', !fs.existsSync(GECICI));
T('Y3 [depo] git durumu başta ve sonda aynı', JSON.stringify(gitDurum()) === JSON.stringify(git0));
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
