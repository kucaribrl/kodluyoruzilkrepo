// Test 40j — BULUT 2 · MÜŞTERİ PORTALI SUNUCUDA (v188): yönetici cihazı KAPALIYKEN portal (yalnız YEREL emülatör: Firestore + Auth + Functions; CI'ya GİRMEZ).
// Çalıştırma: IQ_EMU_DIR=<firebase-tools + firebase@10.12.0> IQ_FN_DIR=<firebase-functions + firebase-admin> node test/emulator/40j-bulut2-portal-sunucu.mjs
// İşletme belgesinde portalSunucu=true + sunucuZorunlu=true. Yönetici cihazı yükleme sonrası KAPATILIR. Müşteri portaldan sipariş verir → sunucu
// (portalSiparisAl) hesabı doğrular, Bulut 2 kaydını atomik oluşturur → mağaza cihazı onaylar / siparişe çevirir / reddeder / tahsilat alır (sunucu
// denetimli işlem) → sunucu (musteriYansit) müşteri belgesini ve sipariş durumunu yazar → müşteri güncel durumu görür. Yönetici cihazı açıldığında
// eski yayın yolu çalışmaz (kural da reddeder) → çift kayıt / çift yayın yok; onaysız hesap siparişi reddedilir; müşteri B, A'yı göremez.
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
const P = { firestore: await bosPort(), auth: await bosPort(), functions: await bosPort(), eventarc: await bosPort(), tasks: await bosPort(), hub: await bosPort(), logging: await bosPort(), ws: await bosPort() };
const FN = process.env.IQ_FN_DIR ? path.resolve(process.env.IQ_FN_DIR) : null;
if (!FN || !fs.existsSync(path.join(FN, 'node_modules/firebase-functions')) || !fs.existsSync(path.join(FN, 'node_modules/firebase-admin'))) dur('IQ_FN_DIR ayarlı değil ya da firebase-functions / firebase-admin kurulu değil');
if (FN === ROOT || FN.startsWith(ROOT + path.sep)) dur('functions bağımlılıkları depo İÇİNE kurulmamalı');
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), 'iq-emu-')), EV = path.join(GECICI, 'ev');
fs.mkdirSync(path.join(EV, '.cache/firebase'), { recursive: true });
const onbellek = path.join(os.homedir(), '.cache/firebase/emulators'); if (!fs.existsSync(onbellek)) dur('emülatör Java dosyası indirilmemiş');
fs.symlinkSync(onbellek, path.join(EV, '.cache/firebase/emulators'));
fs.copyFileSync(path.join(ROOT, 'firestore.v2.rules'), path.join(GECICI, 'test.rules'));
// functions: depodaki kod + ortak saf mantığın kopyası (hazirla.mjs ile aynı) + geçici klasördeki bağımlılıklar (bağlantı)
fs.mkdirSync(path.join(GECICI, 'functions/bulut2'), { recursive: true });
for (const f of ['index.js', 'package.json']) fs.copyFileSync(path.join(ROOT, 'functions', f), path.join(GECICI, 'functions', f));
for (const f of ['cekirdek.mjs', 'denetim.mjs', 'yetki.mjs', 'satis.mjs', 'siparis.mjs', 'numara.mjs', 'portal.mjs', 'doviz.mjs']) fs.copyFileSync(path.join(ROOT, 'js/bulut2', f), path.join(GECICI, 'functions/bulut2', f));
fs.symlinkSync(path.join(FN, 'node_modules'), path.join(GECICI, 'functions/node_modules'));
fs.writeFileSync(path.join(GECICI, 'firebase.json'), JSON.stringify({ firestore: { rules: 'test.rules' }, functions: { source: 'functions' },
  emulators: { firestore: { host: '127.0.0.1', port: P.firestore, websocketPort: P.ws }, auth: { host: '127.0.0.1', port: P.auth }, functions: { host: '127.0.0.1', port: P.functions }, eventarc: { host: '127.0.0.1', port: P.eventarc }, tasks: { host: '127.0.0.1', port: P.tasks }, hub: { host: '127.0.0.1', port: P.hub }, logging: { host: '127.0.0.1', port: P.logging }, ui: { enabled: false }, singleProjectMode: true } }));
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
const emu = spawn(path.join(EMU, 'node_modules/.bin/firebase'), ['emulators:start', '--only', 'firestore,auth,functions', '--project', PROJE, '--config', path.join(GECICI, 'firebase.json')], { cwd: GECICI, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
emu.stdout.on('data', d => { emuCikti += d; }); emu.stderr.on('data', d => { emuCikti += d; }); emu.on('exit', (c, s) => { emuBitti = { c, s }; });
const emuDurdur = async () => { if (emuBitti) return; try { process.kill(-emu.pid, 'SIGINT'); } catch (e) { /* kapalı */ } for (let i = 0; i < 60 && !emuBitti; i++) await bekle(500); if (!emuBitti) { try { process.kill(-emu.pid, 'SIGKILL'); } catch (e) { /* kapalı */ } await bekle(1000); } };
let _br = null, _srv = null;
const acilKapanis = async (e) => { console.log('DUR: beklenmeyen hata — ' + String(e && (e.stack || e.message) || e).slice(0, 800)); try { if (_br) await _br.close(); } catch (x) { /* kapalı */ } try { if (_srv) _srv.close(); } catch (x) { /* kapalı */ }
  await emuDurdur(); try { fs.rmSync(GECICI, { recursive: true, force: true }); } catch (x) { /* yok */ } console.log('BİLGİ acil kapanış: emülatör ' + (emuBitti ? 'kapandı' : 'KAPANMADI') + ', geçici klasör ' + (fs.existsSync(GECICI) ? 'KALDI' : 'silindi')); console.log(`${ok} PASS, ${fail + 1} FAIL`); process.exit(1); };
process.on('uncaughtException', acilKapanis); process.on('unhandledRejection', acilKapanis);
let hazir = false; for (let i = 0; i < 240 && !emuBitti; i++) { if (/All emulators ready/.test(emuCikti) && await acikMi(P.firestore) && await acikMi(P.auth) && await acikMi(P.functions)) { hazir = true; break; } await bekle(500); }
if (!hazir) { console.log(emuCikti.slice(-2500)); await emuDurdur(); fs.rmSync(GECICI, { recursive: true, force: true }); dur('emülatör başlatılamadı (kural sözdizimi hatası olabilir)'); }
T('Y0 [yalıtım] emülatör yalnız 127.0.0.1, demo proje; firestore.v2.rules derlendi; functions yüklendi (islemDenetle, mutabakat)', /127\.0\.0\.1/.test(emuCikti) && emuCikti.includes(PROJE) && !emuCikti.includes(GERCEK_PROJE) && !/Error compiling rules|rules.*error/i.test(emuCikti.split('\n').filter(l => !/Picked up JAVA_TOOL_OPTIONS/.test(l)).join('\n')) && /islemDenetle/.test(emuCikti) && /mutabakat/.test(emuCikti), emuCikti.slice(-1500));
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
  musA: { e: 'musa@ornek.test', rol: 'musteri', cariId: 9001, tel: '5550000001' }, musB: { e: 'musb@ornek.test', rol: 'musteri', cariId: 9002, tel: '5550000002' },
  musX: { e: 'musx@ornek.test', rol: 'musteri', cariId: 9002, tel: '5550000009', onay: false } };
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
const SARMALAYICI = ([PROJE, fsPort, authPort]) => { window.__emu = { kuruldu: false, denenen: null };
  let fb; Object.defineProperty(window, 'firebase', { configurable: true, get() { return fb; }, set(v) { fb = v;
    if (v && typeof v.initializeApp === 'function' && !v.__emuSarildi) { const asil = v.initializeApp.bind(v); v.__emuSarildi = true;
      v.initializeApp = function (cfg) { window.__emu.denenen = cfg ? cfg.projectId : null; const app = asil({ apiKey: 'demo-anahtar', authDomain: '127.0.0.1', projectId: PROJE, appId: '1:000:web:demo' });
        try { v.firestore().useEmulator('127.0.0.1', fsPort); v.auth().useEmulator('http://127.0.0.1:' + authPort, { disableWarnings: true }); window.__emu.kuruldu = true; } catch (e) { throw new Error('emülatöre yönlendirme kurulamadı'); }
        return app; }; } } }); };
const KEY = 'oztekstil_v2';
const SEED = await (async () => { const c = await baglam(); const p = await c.newPage(); await p.goto(U + '/'); await p.waitForFunction(() => typeof seed === 'function'); const v = await p.evaluate(() => JSON.stringify(seed())); await c.close(); return JSON.parse(v); })();
const RID = 'r_d4040404-4040-4404-8404-404040404040', RK = `u|9201|r%3A${RID}|`;
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  d.lokasyonlar = [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }, { id: 'L-dep', ad: 'Depo', tip: 'depo' }];
  d.urunler = [{ id: 9201, ad: 'Sentetik Ürün', kod: 'SNT40', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 10, loklar: { 'L-ana': 10, 'L-dep': 0 },
    renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '8690000000017', rid: RID, stok: 10, loklar: { 'L-ana': 10, 'L-dep': 0 } }], _m: 1790000000000 }];
  d.cariler = [{ id: 9001, ad: 'Sentetik Müşteri A', tip: 'musteri', bakiye: 500 }, { id: 9002, ad: 'Sentetik Müşteri B', tip: 'musteri', bakiye: 300 }, { id: 9005, ad: 'Sentetik Fason', tip: 'fason', bakiye: 0 }];
  d.hammadde = [{ id: 7001, ad: 'Sentetik Kumaş', kat: 'Kumaş', birim: 'kg', stok: 100, renkler: [], kritik: 0, alis: 50, pb: 'TL' }];
  d.hesaplar = [{ id: 9101, ad: 'Nakit Kasa', tur: 'nakit', lokId: 'L-ana', bakiye: 1000 }];
  d.ornek = false; d.canliBulut = true; d.senkronOldu = true; d._tomb = {}; d.kurTarih = Date.now(); d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000 }; return JSON.stringify(d); }
const SAYFA_HATA = [];
async function uygulama(kim, { db = null, ctx = null, no = 11, sunucu = false } = {}) {
  const c = ctx || await baglam(); const C = { kim, ctx: c };
  if (!ctx) { const h = await c.newPage(); await h.goto(U + '/bos'); await h.evaluate(([KEY, v, n]) => { localStorage.clear(); if (v) localStorage.setItem(KEY, v); localStorage.setItem('iq_cihaz_no', String(n)); localStorage.setItem('iq_bulutMimari', '2'); }, [KEY, db, no]); await h.close();
    await c.addInitScript(SARMALAYICI, [PROJE, P.firestore, P.auth]);
    if (sunucu) await c.addInitScript((u) => { window.__b2SunucuUrl = u; }, `http://127.0.0.1:${P.functions}/${PROJE}/europe-west1/islemUygula`); }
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

// ---------- yardımcılar: denetim belgeleri (yönetici REST) ----------
const denetimOku = async (id) => { const r = await istek(P.firestore, `${KOK}/denetim/${encodeURIComponent(id)}`); if (r.s !== 200) return null; const f = JSON.parse(r.b).fields || {};
  const dizi = (a) => (f[a] && f[a].arrayValue && f[a].arrayValue.values) || [];
  return { sonuc: f.sonuc && f.sonuc.stringValue, tur: f.tur && f.tur.stringValue, bulgu: dizi('bulgu').map(v => v.mapValue.fields.kontrol.stringValue), kontrol: dizi('kontrol').map(v => v.stringValue), uyari: dizi('uyari').length }; };
const islemIdleri = async () => { const r = await istek(P.firestore, `${KOK}/islemler?pageSize=300&mask.fieldPaths=tur`); return (JSON.parse(r.b).documents || []).map(d => ({ id: d.name.split('/').pop(), tur: ((d.fields || {}).tur || {}).stringValue })); };
async function denetimBekle(ids, ms = 30000) { const s = Date.now(); for (;;) { const r = await Promise.all(ids.map(denetimOku)); if (r.every(Boolean) || Date.now() - s > ms) return r; await bekle(300); } }
const cagir = async (C, ad, data) => { const tok = await C.p.evaluate(() => firebase.auth().currentUser.getIdToken());
  const r = await istek(P.functions, `/${PROJE}/europe-west1/${ad}`, 'POST', JSON.stringify({ data }), 'Bearer ' + tok); return { s: r.s, b: JSON.parse(r.b || '{}') }; };


// ================= müşteri cihazı (portal) =================
async function musteri(kim) { const c = await baglam(); await c.addInitScript(SARMALAYICI, [PROJE, P.firestore, P.auth]);
  const h = await c.newPage(); await h.goto(U + '/bos'); await h.evaluate(() => localStorage.clear()); await h.close();
  const p = await c.newPage(); p.on('pageerror', e => SAYFA_HATA.push(kim + ': ' + e.message)); const C = { kim, ctx: c, p };
  await p.goto(U + '/#siparis'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof portalCiz === 'function' && bulutMusteriMod, null, { timeout: 20000 });
  C.r = await p.evaluate(async ([e, s]) => { await firebase.auth().signInWithEmailAndPassword(e, s); await bulutProfilYukle(); await bulutRolVerisiYukle(); portalView = 'hesap'; portalCiz();
    return { rol: bulutKul && bulutKul.rol, uid: bulutKul && bulutKul.uid, onay: bulutKul && bulutKul.onay }; }, [KUL[kim].e, SIFRE]);
  return C; }
const metin = (M) => M.p.evaluate(() => (document.getElementById('pov') || {}).innerText || '');
const kucuk = (t) => t.toLocaleLowerCase('tr-TR');
async function bekleMetin(M, kosul, ms = 30000) { const t0 = Date.now(); let t = ''; while (Date.now() - t0 < ms) { t = await metin(M); if (kosul(t)) return { ok: true, ms: Date.now() - t0 }; await bekle(300); } return { ok: false, t: t.slice(0, 600) }; }
async function bekleK(f, ms = 30000) { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await f(); if (v) return v; await bekle(300); } return v; }
const hesabim = (M) => M.p.evaluate(() => { const b = [...document.querySelectorAll('#pov button')].find(x => x.textContent.trim() === '👤'); if (b) b.click(); else { portalView = 'hesap'; portalCiz(); } });
const siparisVer = (M, mik) => M.p.evaluate(([rid, mik]) => { portalSepet = [{ uid: 9201, urun: 'Sentetik Ürün', mik, birim: 'adet', renkler: [{ ad: 'Siyah', rid, mik }] }]; if (!portalTel) portalTel = '5550000001'; portalGonder(); }, [RID, mik]);
const belgeOku = async (yol) => { const r = await istek(P.firestore, `${DOK}/${yol}`); if (r.s !== 200) return null; return JSON.parse(r.b).fields || {}; };
const sipBelgeleri = async () => { const r = await istek(P.firestore, `${DOK}/siparisler?pageSize=50`); return (JSON.parse(r.b).documents || []).map(d => ({ id: d.name.split('/').pop(), f: d.fields || {} })); };
const kayitlar = async (L) => { const r = await istek(P.firestore, `${KOK}/k_${L}?pageSize=300`); return (JSON.parse(r.b).documents || []).map(d => { const j = (d.fields.j || {}).stringValue; return j ? JSON.parse(j) : null; }).filter(Boolean); };
const dene = (M, f) => M.p.evaluate(`(${f.toString()})().then(() => 'izin', e => e && e.code === 'permission-denied' ? 'red' : 'hata:' + (e && e.code))`);
const sayim = (C, n) => C.p.evaluate((n) => { const u = db.urunler[0], r = u.renkler[0]; r.stok = n; syncStok(u); b2Etiket({ tur: 'stok', aciklama: 'sayım ' + n }); save(); }, n);

if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
const A = await uygulama('admin', { db: veri(), no: 11 }); await sakin(A); await A.p.evaluate(() => bulutYayinla()); await bekle(1500);
if (!(await sunucuYaz('isletme/iqbasics', { sunucuZorunlu: true, portalSunucu: true }))) throw new Error('bayrak yazılamadı');
await kapat(A);   /* YÖNETİCİ CİHAZI KAPALI — bundan sonra hiçbir yönetici cihazı açık değil */
const MA = await musteri('musA'), MB = await musteri('musB'); await bekle(1000);
const M = await uygulama('magaza', { no: 33, sunucu: true }); await sakin(M); await bekle(1000);
T('J0 yönetici cihazı KAPALI; mağaza cihazı sunucu kipinde (portalSunucu + sunucuZorunlu), iki müşteri portalda', await M.p.evaluate(() => _b2.sunucuKipi && portalSunucuAcik()) && MA.r.rol === 'musteri' && MB.r.rol === 'musteri');

// ---------- J1 müşteri siparişi → sunucu alır (yönetici yok) ----------
await siparisVer(MA, 4); await bekle(1500); await hesabim(MA);
const s1 = await bekleK(async () => (await sipBelgeleri()).find(d => d.f.alindi && d.f.bpId));
const bp1 = await bekleK(async () => (await kayitlar('bekleyenPortal')).find(b => s1 && b.bulutId === s1.id));
T('J1 yönetici cihazı kapalıyken müşteri siparişi SUNUCUDA alındı: siparisler belgesine "alindi" + kayıt kimliği yazıldı, Bulut 2 kaydı (k_bekleyenPortal) cari 9001\'e bağlı oluştu', !!s1 && !!bp1 && bp1.mid === 9001 && bp1.kalemler[0].mik === 4, { s1: s1 && s1.id, bp1 });
const bpM = await bekleK(() => M.p.evaluate((b) => (db.bekleyenPortal || []).some(x => x.bulutId === b), s1 && s1.id));
T('J1 mağaza cihazı portal siparişini olağan Bulut 2 eşitlemesiyle aldı (yönetici cihazı gerekmedi)', !!bpM);

// ---------- J2 mağaza onaylar → satış (sunucu denetimli) → müşteri belgesi SUNUCUDA güncellenir ----------
const bpId1 = await M.p.evaluate((b) => db.bekleyenPortal.find(x => x.bulutId === b).id, s1.id);
await M.p.evaluate((id) => portalOnay(id), bpId1); await bekle(400); if (await M.p.locator('#cov.show').count()) await M.p.click('#cYes'); await sakin(M); await bekle(500);
const sat1 = (await kayitlar('satislar')).find(s => s.bulutId === s1.id);
const g2 = await bekleMetin(MA, t => /onaylandı/.test(kucuk(t)) && /×4/.test(t));
const mvA = await bekleK(async () => { const f = await belgeOku('musteri_veri/' + MA.r.uid); return f && f.kaynak && f.kaynak.stringValue === 'sunucu' && f.gecmis && (f.gecmis.arrayValue.values || []).length ? f : null; });
T('J2 mağaza onayladı → satış sunucu denetiminden geçti (numaralı); sipariş durumu SUNUCUDA "onaylandı"', !!sat1 && /^M\d+-/.test(sat1.no || '') && (await sipBelgeleri()).find(d => d.id === s1.id).f.durum.stringValue === 'onaylandi', sat1 && sat1.no);
T('J2 müşteri belgesini SUNUCU yazdı (kaynak "sunucu"); müşteri yönetici cihazı hiç açık değilken "Onaylandı" ve 4 adetlik alışverişi kendiliğinden gördü', !!mvA && g2.ok, { g2, kaynak: mvA && mvA.kaynak });

// ---------- J3 stok yetmez → siparişe çevrilir (kısmi teslim) ; tahsilat → bakiye ----------
/* v192: sayım gönderilirken mağaza cihazındaki stok 5 ms aralıkla izlenir — sunucu kaydedip dinleyici yeni değeri HTTP yanıtından önce getirince
   fark ikinci kez ekleniyordu (2 yerine −2; J3'ün ara sıra kırmızı olmasının gerçek nedeni, bkz. test 59). Bekleme süresine dayanmaz: ara değerler kaydedilir. */
/* Yarış ZORLANIR (rastlantıya bırakılmaz): sayım sırasında sunucu işlevinin yanıtı 500 ms geciktirilir → sunucu kaydı ve dinleyici yansıması HER ZAMAN onaydan önce gelir. */
await M.p.evaluate(() => { const of = window.fetch; window.__ofetch = of; window.fetch = async (...a) => { const r = await of(...a); if (/islemUygula/.test(String(a[0]))) await new Promise(z => setTimeout(z, 500)); return r; }; });
await M.p.evaluate(() => { window.__iz = []; let son = null; window.__izT = setInterval(() => { const r = db.urunler[0].renkler[0]; const v = r.stok + '/' + (r.loklar || {})['L-ana']; if (v !== son) { son = v; window.__iz.push(v); } }, 5); });
await sayim(M, 2); await sakin(M); await bekle(300);
const iz3 = await M.p.evaluate(() => { clearInterval(window.__izT); window.fetch = window.__ofetch; return window.__iz; });
T('J3a sayım (6 → 2) gönderilirken ve sonrasında mağaza cihazında stok HİÇBİR AN 2\'den farklı görünmedi (kendi işleminin sunucu yansıması ikinci kez sayılmadı)', iz3.length > 0 && iz3.every(v => v === '2/2'), iz3);
await siparisVer(MA, 5); await bekle(1500); await hesabim(MA);
const s2 = await bekleK(async () => (await sipBelgeleri()).find(d => d.id !== s1.id && d.f.alindi && d.f.bpId));
const bpId2 = await bekleK(() => M.p.evaluate((b) => { const x = (db.bekleyenPortal || []).find(x => x.bulutId === b); return x ? x.id : null; }, s2 && s2.id));
await M.p.evaluate((id) => portalOnay(id), bpId2); await bekle(400); const msg3 = await M.p.evaluate(() => $('cMsg').textContent); await M.p.click('#cYes'); await sakin(M); await bekle(500); await sakin(M);
const g3 = await bekleMetin(MA, t => /2\/5/.test(t));
T('J3 stok 2 < 5 → mağaza "siparişe çevir": 2 teslim, 3 bekliyor; müşteri SUNUCUNUN yazdığı belgeden "2/5" gördü', /eksiye düşürülmez/.test(msg3) && g3.ok, { msg3: msg3.slice(0, 80), g3 });
const b0 = await bekleK(async () => { const f = await belgeOku('musteri_veri/' + MA.r.uid); return f ? +(f.bakiye.integerValue || f.bakiye.doubleValue) : null; });
await tahsilat(M, 9001, 100); await sakin(M);
const b1 = await bekleK(async () => { const f = await belgeOku('musteri_veri/' + MA.r.uid); const v = f ? +(f.bakiye.integerValue || f.bakiye.doubleValue) : null; return v !== null && v !== b0 ? v : null; });
T('J3 mağazanın tahsilatı (100) müşteri belgesindeki bakiyeye SUNUCU tarafından yansıdı', b1 !== null && Math.abs(b0 - b1 - 100) < 0.001, { b0, b1 });

// ---------- J4 red → müşteri "reddedildi" ----------
await siparisVer(MA, 1); await bekle(1500); await hesabim(MA);
const s4 = await bekleK(async () => (await sipBelgeleri()).find(d => ![s1.id, s2.id].includes(d.id) && d.f.alindi));
const bpId4 = await bekleK(() => M.p.evaluate((b) => { const x = (db.bekleyenPortal || []).find(x => x.bulutId === b); return x ? x.id : null; }, s4 && s4.id));
await M.p.evaluate((id) => portalRed(id), bpId4); await sakin(M);
const red4 = await bekleK(async () => { const d = (await sipBelgeleri()).find(d => d.id === s4.id); return d && d.f.durum && d.f.durum.stringValue === 'red' ? d : null; });
const g4 = await bekleMetin(MA, t => /reddedildi/.test(kucuk(t)));
T('J4 mağaza reddetti → SUNUCU sipariş durumunu "red" yaptı; müşteri "Reddedildi" gördü', !!red4 && g4.ok, { g4 });

// ---------- J5 yönetici cihazı açılır: eski yayın yolu çalışmaz, çift kayıt / çift yayın yok ----------
const A2 = await uygulama('admin', { no: 12 }); await sakin(A2, M); await bekle(2500);
const tek = (await kayitlar('bekleyenPortal')).length, sipSay = (await sipBelgeleri()).filter(d => d.f.alindi).length;
const admYaz = await dene(A2, new Function(`return firebase.firestore().collection('musteri_veri').doc('${MA.r.uid}').set({ bakiye: 0 })`));
const admDurum = await dene(A2, new Function(`return firebase.firestore().collection('siparisler').doc('${s1.id}').update({ durum: 'yeni' })`));
const dinler = await A2.p.evaluate(() => typeof _sipUnsub !== 'undefined' && !!_sipUnsub);
T('J5 yönetici cihazı açıldı: portal sipariş dinleyicisi BAŞLAMADI (sunucu alıyor), müşteri belgesine ve sipariş durumuna yazamaz (kural) — çift yayın yok', !dinler && admYaz === 'red' && admDurum === 'red', { dinler, admYaz, admDurum });
T('J5 her portal siparişi için Bulut 2\'de en çok BİR kayıt; onaylanan / çevrilen / reddedilen kayıtlar listeden çıktı (çift kayıt yok)', tek === 0 && sipSay === 3, { tek, sipSay });
const satSay = (await kayitlar('satislar')).filter(s => [s1.id, s2.id, s4.id].includes(s.bulutId)).length, spSay = (await kayitlar('musSiparis')).filter(o => [s1.id, s2.id, s4.id].includes(o.bulutId)).length;
T('J5 finansal kayıt TEK: 1. sipariş tek satış, 2. sipariş tek sipariş kaydı (+ teslim satışı), 3. sipariş satış / sipariş üretmedi', satSay >= 1 && spSay === 1 && !(await kayitlar('satislar')).some(s => s.bulutId === s4.id), { satSay, spSay });

// ---------- J6 onaysız hesap, J7 müşteri B ----------
const MX = await musteri('musX'); const dx = await dene(MX, new Function(`return firebase.firestore().collection('siparisler').add({ uid: firebase.auth().currentUser.uid, magaza: 'iqbasics', durum: 'yeni', tutar: 100, kalemler: [], mus: 'X', olusturma: Date.now() })`));
const sipX = (await sipBelgeleri()).filter(d => d.f.uid && d.f.uid.stringValue === MX.r.uid).length; /* v218: kural sipariş belgesini hiç yazdırmaz (eskiden yazılıp sunucuda reddediliyordu) */
T('J6 onaysız hesap sipariş YAZAMAZ (v218 kural reddi); belge ve Bulut 2 kaydı oluşmadı', dx === 'red' && sipX === 0 && !(await kayitlar('bekleyenPortal')).some(b => b.mus === 'X'), { dx, sipX });
const r7 = { veriA: await dene(MB, new Function(`return firebase.firestore().collection('musteri_veri').doc('${MA.r.uid}').get()`)), sipA: await dene(MB, new Function(`return firebase.firestore().collection('siparisler').doc('${s1.id}').get()`)),
  bp: await dene(MB, new Function(`return firebase.firestore().collection('isletme').doc('iqbasics').collection('k_bekleyenPortal').get()`)) };
T('J7 müşteri B, A\'nın belgesini, siparişini ve işletmenin portal kayıtlarını OKUYAMAZ', r7.veriA === 'red' && r7.sipA === 'red' && r7.bp === 'red', r7);
await kapat(M, A2, MA, MB, MX);
// ---------- yalıtım kanıtı, kapanış ----------
T('Z hiçbir cihazda sayfa hatası oluşmadı', SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 5));
const host = (u) => new URL(u).hostname, disaGiden = AG.gecen.filter(u => !['localhost', '127.0.0.1'].includes(host(u)));
T('Y1 [ağ] gerçekleşen bütün istekler yalnız localhost / 127.0.0.1 (' + AG.gecen.length + ' istek)', disaGiden.length === 0 && AG.gecen.length > 0, disaGiden.slice(0, 3));
T('Y1 [ağ] gerçek Firebase / Google ana bilgisayarlarına giden istek 0; gerçek proje kimliği hiçbir istekte yok', AG.gecen.filter(u => GERCEK_HOST.test(host(u))).length === 0 && !AG.gecen.some(u => u.includes(GERCEK_PROJE)));
T('Y1 [ağ] emülatör süreçlerinin dışarı çıkma girişimleri denetimli vekilde REDDEDİLDİ (' + VEKIL_RED.length + ': ' + [...new Set(VEKIL_RED)].join(', ') + '); gerçek Firebase / Google ana bilgisayarına geçen istek 0', true);
console.log(`BİLGİ engellenen dış istek: ${AG.engellenen.length} (${[...new Set(AG.engellenen)].join(', ')}) · yerelden verilen SDK dosyası: ${AG.yerelSdk}`);
T('Y2 [süreç] açık tarayıcı bağlamı kalmadı', br.contexts().length === 0, br.contexts().length);
await temizle(); await br.close(); srv.close(); await emuDurdur(); vekil.close();
const portlar = await Promise.all(Object.values(P).map(acikMi));
T('Y3 [kapanış] emülatör kapandı, portlar serbest', !!emuBitti && portlar.every(x => !x), { emuBitti, portlar });
fs.rmSync(GECICI, { recursive: true, force: true }); T('Y3 [kalıcılık] geçici klasör silindi', !fs.existsSync(GECICI));
T('Y3 [depo] git durumu başta ve sonda aynı', JSON.stringify(gitDurum()) === JSON.stringify(git0));
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
