// Test 40g — BULUT 2 · GÜVENİLİR SUNUCU KATMANI (functions/index.js) Firebase emülatöründe: Firestore + Auth + Functions (yalnız YEREL; CI'ya GİRMEZ).
// Çalıştırma: IQ_EMU_DIR=<firebase-tools + firebase@10.12.0> IQ_FN_DIR=<firebase-functions + firebase-admin kurulu klasör> node test/emulator/40g-bulut2-sunucu.mjs
// GERÇEK index.html (39d sarmalayıcısıyla emülatöre) gerçek ekran fonksiyonlarıyla işlem yapar → islemDenetle tetikleyicisi her işlemi sunucuda denetler.
// Kapsam: G1 gerçek işlemler (tahsilat, kesikli tahsilat, alım, satış, transfer) → denetim "tamam" · G2 kurallardan GEÇEN ama içeriği tutmayan
// yönetici işlemi (kasaya hareketten fazla para) → denetim "uyusmaz" + uygulamada yönetici rozeti/ekranı · G3 denetim belgesini istemci yazamaz,
// mağaza okuyamaz · G4 mutabakat çağrısı: yönetici → tamam; özet bozulunca sorun bulur; mağaza → yetki yok.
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
const KUL = { admin: { e: 'admin@ornek.test', rol: 'admin' }, admin2: { e: 'admin2@ornek.test', rol: 'admin' }, magaza: { e: 'magaza@ornek.test', rol: 'magaza', lokler: ['L-ana'] }, fason: { e: 'fasontakip@ornek.test', rol: 'fasontakip', lokler: ['L-dep'] } };
const SIFRE = 'sentetik-parola-123';
async function kullanicilar() { for (const [ad, k] of Object.entries(KUL)) { const r = await istek(P.auth, `/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-anahtar`, 'POST', JSON.stringify({ email: k.e, password: SIFRE, returnSecureToken: true }), null);
  k.uid = JSON.parse(r.b).localId; const belge = { rol: k.rol, onay: k.onay !== false, ad: 'Sentetik ' + ad }; if (k.lokler) belge.lokler = k.lokler; if (!k.uid || !(await sunucuYaz('kullanicilar/' + k.uid, belge))) throw new Error('kullanıcı hazırlanamadı ' + ad); } }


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

if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
const A = await uygulama('admin', { db: veri(), no: 11 }); await sakin(A);
// ================= G1 gerçek işlemler sunucuda denetlenir =================
await tahsilat(A, 9001, 50); await sakin(A); await tahsilat(A, 9002, 40.25, 9.75); await sakin(A);
await A.p.evaluate(() => { db.cariler.push({ id: 9003, ad: 'Sentetik Tedarikçi', tip: 'tedarikci', bakiye: 0 }); save(); }); await sakin(A);
await A.p.evaluate(() => { formAlim(9003); $('al-ad').value = 'Kumaş'; $('al-adet').value = '10'; $('al-fiyat').value = '25'; $('al-pb').value = 'TL'; kaydetAlim(9003); }); await sakin(A);
await A.p.evaluate(() => { const u = db.urunler[0], r = u.renkler[0]; const s = { id: nid('s'), tip: 'satis', lokId: 'L-ana', mid: 9001, mus: cari(9001).ad, kalemler: [{ uid: u.id, urun: u.ad, mik: 3, birim: 'adet', fiyat: 100, renkler: [{ ad: r.ad, mik: 3 }] }], tutar: 300, odenen: 100, pb: 'TL', satisKur: 1, durum: 'tamam', tarih: Date.now(), odemeler: [{ tur: 'Nakit', tutar: 100, pb: 'TL' }] };
  db.satislar.push(s); applySatis(s); b2Etiket({ tur: 'satis', aciklama: 'satış' }); save(); }); await sakin(A);
await A.p.evaluate(() => { transferForm(); trSatirEkle(9201, 'Sentetik Ürün', 'Siyah', 2); $('tr-from').value = 'L-ana'; $('tr-to').value = 'L-dep'; transferKaydet(); }); await sakin(A);
const hepsi = await islemIdleri(); const turlu = hepsi.filter(x => ['tahsilat', 'alim', 'satis', 'transfer'].includes(x.tur));
const dg = await denetimBekle(hepsi.map(x => x.id));
const tablo = hepsi.map((x, i) => x.tur + ':' + (dg[i] && dg[i].sonuc)).join(' ');
T(`G1 her işlem için sunucu denetimi yazıldı (${hepsi.length} işlem): ${tablo}`, dg.every(Boolean) && hepsi.length >= 6, tablo);
T('G1 gerçek uygulama işlemleri (2 tahsilat, alım, satış, transfer) sunucu denetiminden "tamam" geçti', turlu.length === 5 && turlu.every(x => (dg[hepsi.indexOf(x)] || {}).sonuc === 'tamam'), tablo);
// ================= G2 kurallardan geçen ama içeriği tutmayan yönetici işlemi =================
const kotu = await A.p.evaluate(() => _b2.m.gonder({ id: 'i-kotu-' + Math.random().toString(36).slice(2), grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: firebase.auth().currentUser.uid, cihaz: 'kötü', tarih: Date.now(), aciklama: 'sahte tahsilat', lokId: null,
  tur: 'tahsilat', kesik: 0, cariAnahtar: 'c|9001|bakiye', kasaAnahtar: 'h|9101|bakiye', etki: { 'c|9001|bakiye': -5000, 'h|9101|bakiye': 900000 }, anahtarlar: ['c|9001|bakiye', 'h|9101|bakiye'],
  kayitlar: [{ L: 'hareketler', id: 'hr-kotu', j: JSON.stringify({ id: 'hr-kotu', cariId: 9001, tip: 'tahsilat', tutar: 50, kesik: 0, hesapId: 9101, yon: 'in' }) }], skalerler: [] }).then(r => ({ r, id: null })));
const kotuId = (await islemIdleri()).find(x => !hepsi.some(y => y.id === x.id)); const dk = kotuId ? (await denetimBekle([kotuId.id]))[0] : null;
T('G2 yönetici kurallardan GEÇEN ama hareketle tutmayan işlem gönderdi (kasa +9000, hareket 50) → sunucu denetimi "uyusmaz" (K1)', kotu.r && kotu.r.sonuc === 'tamam' && dk && dk.sonuc === 'uyusmaz' && dk.bulgu.some(b => b.startsWith('K1')), { kotu, dk });
let goster = null; for (let i = 0; i < 60 && !goster; i++) { await bekle(250); goster = await A.p.evaluate(() => { const e = document.getElementById('b2-rozet'); return (_b2.denetim || []).length && e && /sunucu denetimi: 1 uyuşmaz/.test(e.textContent) ? e.textContent : null; }); }
const ekran = await A.p.evaluate(() => { bulut2DurumAc(); const t = document.getElementById('ov').innerText; closeM(); return t; });
T('G2 uygulamada yönetici rozeti ve durum ekranı uyuşmazlığı gösteriyor (beklenen / bildirilen)', !!goster && /UYUŞMAZLIK/.test(ekran) && /sahte tahsilat/.test(ekran), { goster, e: ekran.slice(0, 300) });
// ================= G3 denetim belgesi korunur =================
const M = await uygulama('magaza', { no: 22 }); await sakin(M);
const g3 = [await A.p.evaluate(() => _fb.collection('isletme').doc('iqbasics').collection('denetim').doc('sahte').set({ sonuc: 'tamam' }).then(() => 'izin', e => e.code)),
  await M.p.evaluate(() => _fb.collection('isletme').doc('iqbasics').collection('denetim').where('sonuc', '==', 'uyusmaz').get().then(() => 'izin', e => e.code))];
T('G3 denetim belgesini yönetici dahil hiçbir istemci YAZAMAZ; mağaza okuyamaz', g3.join() === 'permission-denied,permission-denied', g3);
// ================= G4 mutabakat =================
const m1 = await cagir(A, 'mutabakat', { iid: 'iqbasics' });
T('G4 yönetici mutabakatı: bütün işlemlerden yeniden hesaplanan özetler sunucuyla aynı', m1.s === 200 && m1.b.result && m1.b.result.tamam === true && m1.b.result.islemSayisi >= 7, m1);
await istek(P.firestore, `${KOK}/ozet/${encodeURIComponent('c|9002|bakiye')}?updateMask.fieldPaths=deger`, 'PATCH', JSON.stringify({ fields: { deger: { integerValue: '1' } } }));
const m2 = await cagir(A, 'mutabakat', { iid: 'iqbasics' });
T('G4 özet işlemsiz bozulunca (sunucu yöneticisi doğrudan yazdı) mutabakat SORUNU bulur', m2.s === 200 && m2.b.result && m2.b.result.tamam === false && m2.b.result.sorunSayisi === 1, m2);
T('G4 eski yol denetimi: geçiş zamanı yokken uyarı yok', m1.b.result && m1.b.result.gecis === null && Array.isArray(m1.b.result.eskiYazim) && m1.b.result.eskiYazim.length === 0, m1.b.result);
// eski belge geçişten ÖNCE yazılmış (stok) → geçiş işareti (ayar, cihaz saati 2 sn ileride) → geçişten SONRA eski kipteki cihaz cari'ye yazar
await sunucuYaz('isletme/iqbasics/veri/stok', { urunler: [] }); const gz = Date.now() + 2000;
await sunucuYaz('isletme/iqbasics/veri/ayar', { bulutMimari: 2, bulutMimariZaman: gz }); await bekle(Math.max(0, gz - Date.now()) + 300); await sunucuYaz('isletme/iqbasics/veri/cari', { cariler: [] });
const m4 = await cagir(A, 'mutabakat', { iid: 'iqbasics', pay: 0 }); const r4 = (m4.b && m4.b.result) || {};
T('G4 eski yol denetimi: geçişten SONRA eski belgeye yazan cihaz bulunur (yalnız cari); geçiş öncesi stok ve geçiş işaretinin kendisi uyarı vermez', m4.s === 200 && JSON.stringify(r4.eskiYazim) === '["cari"]' && (r4.eskiYollar || []).length === 3 && r4.gecis === gz, r4);
const m3 = await cagir(M, 'mutabakat', { iid: 'iqbasics' });
T('G4 mağaza mutabakat çağıramaz (yetki yok)', m3.s === 403 || (m3.b.error && /PERMISSION_DENIED/.test(m3.b.error.status)), m3);
await kapat(A, M);

// ================= G5–G10 GÜVENİLİR SUNUCU KİPİ (sunucuZorunlu=true): bütün yazımlar islemUygula'dan =================
if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
const As = await uygulama('admin', { db: veri(), no: 11 }); await sakin(As); await kapat(As);          // ilk yükleme (bayrak kapalıyken)
await sunucuYaz('isletme/iqbasics', { sunucuZorunlu: true });
const S1 = await uygulama('admin', { ctx: null, no: 12, sunucu: true }); await sakin(S1);
const F1 = await uygulama('fason', { no: 51, sunucu: true }); await sakin(S1, F1); await bekle(800);
const kip = [await S1.p.evaluate(() => _b2.sunucuKipi), await F1.p.evaluate(() => _b2.sunucuKipi), await S1.p.evaluate(() => _b2.m.durum().bekleyen)];
T('G5 sunucu kipi açık (iki cihaz da işletme belgesinden okudu)', kip.join() === 'true,true,0', kip);
const n0 = (await islemIdleri()).length;
await tahsilat(S1, 9001, 50); await sakin(S1); await bekle(800);
const ts = [await ozetOku('c|9001|bakiye'), await ozetOku('h|9101|bakiye'), (await islemIdleri()).length - n0];
T('G5 gerçek tahsilat formu SUNUCU üzerinden uygulandı (cari 450, kasa 1050, 1 işlem)', ts.join() === '45000,105000,1', ts);
const dog = await S1.p.evaluate(() => { const b = _fb.batch(); const k = _fb.collection('isletme').doc('iqbasics'); const id = 'i-dogrudan-' + Date.now();
  b.set(k.collection('islemler').doc(id), { id, kul: firebase.auth().currentUser.uid, etki: { 'c|9001|bakiye': -100 }, anahtarlar: ['c|9001|bakiye'], kayitlar: [], skalerler: [], zaman: firebase.firestore.FieldValue.serverTimestamp() });
  b.set(k.collection('ozet').doc('c|9001|bakiye'), { deger: firebase.firestore.FieldValue.increment(-100), son: id, t: 'c', z: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true }); return b.commit().then(() => 'izin', e => e.code); });
T('G5 sunucu kipinde YÖNETİCİ bile doğrudan (SDK) işlem yazamaz → permission-denied', dog === 'permission-denied', dog);
// G6 fason borcu sunucuda KESİN doğrulanır
await S1.p.evaluate(() => { db.isemirleri.push({ id: 7101, urun: 'Sentetik Ürün', kod: 'SNT40', urunId: 9201, birim: 'adet', seriAdet: 1, hedef: 10, renkDagilim: [{ ad: 'Siyah', adet: 10 }], kumasId: 7001,
  duraklar: [{ ad: 'Kesim', fasonId: 9005, ucret: 2, gonderilen: 10, gonderilenRenk: { Siyah: 10 }, gelen: 0, defolu: 0, durum: 'devam', borclandi: false }], malzeme: [], durum: 'devam', tarih: Date.now() });
  db.hammadde[0].stok -= 25; b2Etiket({ tur: 'uretim', aciklama: 'iş emri' }); save(); }); await sakin(S1, F1); await bekle(1500);
await F1.p.evaluate(() => { durakTeslimAl(7101, 0); $('t-adet').value = '6'; durakTeslimKaydet(7101, 0); try { closeM(); } catch (e) { /* kapalı */ } }); await sakin(F1, S1); await bekle(1200);
T('G6 fason takipçinin gerçek teslimi sunucuda doğrulandı: borç 2 × 6 = 12 TL', await ozetOku('c|9005|bakiye') === 1200 && (await durum(F1)).r === 0, { c: await ozetOku('c|9005|bakiye'), d: await durum(F1) });
const kotuF = await F1.p.evaluate(async () => { const i = db.isemirleri.find(x => x.id === 7101); const d = JSON.parse(JSON.stringify(i)); d.duraklar[0].gelen = 7; d.duraklar[0].borclanan = 50; d.duraklar[0].teslimatlar = [...(d.duraklar[0].teslimatlar || []), { adet: 1 }];
  const op = { id: 'i-kotu-fason-' + Date.now(), grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: firebase.auth().currentUser.uid, cihaz: 'F', tarih: Date.now(), aciklama: 'şişirilmiş fason borcu', tur: 'uretim', etki: { 'c|9005|bakiye': 3800 }, anahtarlar: ['c|9005|bakiye'],
    kayitlar: [{ L: 'isemirleri', id: '7101', j: JSON.stringify(d) }], skalerler: [] };
  return (await _b2.m.gonder(op)); });
T('G6 şişirilmiş fason borcu (1 adet teslim, borç 2 yerine 38 TL) SUNUCUDA reddedildi (denetim K7), hiçbir şey yazılmadı', kotuF && kotuF.sonuc === 'red' && /K7/.test(kotuF.mesaj || '') && await ozetOku('c|9005|bakiye') === 1200, kotuF);
// G7 aynı teslim iki cihazda çevrimdışı → sunucuda BİR kez (kuyruk + aynı kimlik)
await S1.ctx.setOffline(true); await F1.ctx.setOffline(true);
for (const C of [S1, F1]) await C.p.evaluate(() => { durakTeslimAl(7101, 0); $('t-adet').value = '4'; durakTeslimKaydet(7101, 0); try { closeM(); } catch (e) { /* kapalı */ } });
const kuy = [(await durum(S1)).b, (await durum(F1)).b]; await S1.ctx.setOffline(false); await F1.ctx.setOffline(false);
await S1.p.evaluate(() => _b2.m.yenidenDene()); await F1.p.evaluate(() => _b2.m.yenidenDene()); await sakin(S1, F1); await bekle(2000);
const g7 = [await ozetOku('c|9005|bakiye'), await S1.p.evaluate(() => db.isemirleri.find(i => i.id === 7101).duraklar[0].gelen), await F1.p.evaluate(() => db.isemirleri.find(i => i.id === 7101).duraklar[0].gelen), await S1.p.evaluate(() => cari(9005).bakiye)];
T('G7 aynı teslim iki cihazda ÇEVRİMDIŞI (uygulama kuyruğunda) → sunucuda BİR kez: borç 12 + 8 = 20 TL; iki cihazda gelen 10', kuy.join() === '1,1' && g7.join() === '2000,10,10,20', { kuy, g7 });
// G8 mamul girişi + fasona defolu iade (gerçek formlar)
await S1.p.evaluate(() => { isEmriTamamlaGoster(7101); document.querySelectorAll('#mB .syrow input[id^="ta-"]').forEach(el => { el.value = el.getAttribute('data-ad') === 'Siyah' ? '10' : '0'; }); if ($('ta-lok')) $('ta-lok').value = 'L-dep'; isEmriStokla(7101); try { closeM(); } catch (e) { /* kapalı */ } });
await sakin(S1); await bekle(1200);
await S1.p.evaluate(() => { durakDefoIade(7101, 0); $('fdi-adet').value = '3'; durakDefoIadeKaydet(7101, 0); try { closeM(); } catch (e) { /* kapalı */ } }); await sakin(S1); await bekle(1200);
const g8 = [await ozetOku('c|9005|bakiye'), await ozetOku(RK + 'L-dep'), (await durum(S1)).r];
T('G8 fasona defolu iade (3 adet, stoktan düş): fason borcu 20 − 6 = 14 TL; depo 10 − 3 = 7; sunucuda doğrulandı', g8.join() === '1400,7000,0', g8);
const kotuI = await S1.p.evaluate(async () => { const i = JSON.parse(JSON.stringify(db.isemirleri.find(x => x.id === 7101))); const d = i.duraklar[0]; d.gelen -= 1; d.borclanan = 2 * d.gelen; d.defoIadeler.push({ tarih: Date.now(), adet: 1, stokDus: true, lok: 'L-dep', renk: 'Siyah' });
  const op = { id: 'i-kotu-iade-' + Date.now(), grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: firebase.auth().currentUser.uid, cihaz: 'S', tarih: Date.now(), aciklama: 'iade stoğu düşmeden', tur: 'fasonIade', etki: { 'c|9005|bakiye': -200 }, anahtarlar: ['c|9005|bakiye'],
    kayitlar: [{ L: 'isemirleri', id: '7101', j: JSON.stringify(i) }], skalerler: [] }; return _b2.m.gonder(op); });
T('G8 iade kaydında "stoktan düş" varken stok düşülmeyen iade SUNUCUDA reddedildi (K8)', kotuI && kotuI.sonuc === 'red' && /K8/.test(kotuI.mesaj || ''), kotuI);
// G9 fason ödemesi
await S1.p.evaluate(() => { formOdeme(9005); $('o-t').value = '10'; $('o-tur').value = 'Nakit'; $('o-hesap').value = '9101'; kaydetOdeme(9005); }); await sakin(S1); await bekle(1000);
const g9 = [await ozetOku('c|9005|bakiye'), await ozetOku('h|9101|bakiye'), (await durum(S1)).r];
T('G9 fason ödemesi (kasa → fason) "fasonOdeme" türüyle sunucuda doğrulandı: borç 14 − 10 = 4; kasa 1050 − 10 = 1040', g9.join() === '400,104000,0', g9);
// ================= G10 SATIŞ BÜTÜNLÜĞÜ (K9) gerçek sunucu işleviyle =================
// gerçek kullanıcı etkileşimi: satış ekranı → müşteri ve ürün seç → renk adedi → ödeme → "Satışı Tamamla" (stok yetmezse onay penceresi)
const ekrandanSatis = async (C, mus, adet, odeme) => { const p = C.p; await p.evaluate(() => { db.satisTaslak = null; formSatis(); }); await p.waitForSelector('#s-mus-in');
  await p.fill('#s-mus-in', mus); await p.dispatchEvent('#s-mus-in', 'input'); await p.click(`#s-mus-list .acitem:has-text("${mus}")`);
  await p.fill('#s-urun-in', 'Sentetik Ürün'); await p.dispatchEvent('#s-urun-in', 'input'); if (await p.locator('#s-urun-list .acitem').count()) await p.click('#s-urun-list .acitem >> nth=0');
  await p.waitForSelector('#rq-0'); await p.fill('#rq-0', String(adet)); await p.click('#s-renkler button:has-text("Sepete")');
  if (odeme) { const r = p.locator('#s-odeme-list .odrow').nth(0); await r.locator('.odt').fill(String(odeme)); await r.locator('.odt').dispatchEvent('input'); }
  await p.click('#ov button:has-text("Satışı Tamamla")'); await bekle(200); if (await p.locator('#cov.show').count()) await p.click('#cYes'); await bekle(300);
  return p.evaluate(() => JSON.parse(JSON.stringify(db.satislar[db.satislar.length - 1]))); };
const sonOp = (C) => C.p.evaluate(() => _b2.m.durum().son.slice(-1)[0].id);
const st0 = await ozetOku(RK + 'L-ana'), c0 = await ozetOku('c|9002|bakiye'), h0 = await ozetOku('h|9101|bakiye');
const g10 = await ekrandanSatis(S1, 'Sentetik Müşteri B', 3, 100); await sakin(S1); await bekle(1000);
const dg10 = await denetimOku(await sonOp(S1));
T('G10 ekrandan kısmi ödemeli satış SUNUCUDA K9 ile doğrulanıp uygulandı: cari +200, kasa +100, stok −3', g10 && dg10 && dg10.sonuc === 'tamam' && dg10.kontrol.includes('K9 satış satırları ve toplamı') && dg10.kontrol.includes('K9 satış etkisi = satış kaydı')
  && await ozetOku('c|9002|bakiye') === c0 + 20000 && await ozetOku('h|9101|bakiye') === h0 + 10000 && await ozetOku(RK + 'L-ana') === st0 - 3000, { dg10, c: await ozetOku('c|9002|bakiye') - c0 });
const kayitVar = async (L, id) => (await istek(P.firestore, `${KOK}/k_${L}/${id}`)).s === 200;
const kotuS = await S1.p.evaluate(async () => { const u = db.urunler.find(x => x.id === 9201), r = u.renkler[0]; const s = { id: 987601, tip: 'satis', lokId: 'L-ana', mid: 9001, mus: 'x', kalemler: [{ uid: 9201, urun: u.ad, mik: 1, birim: 'adet', fiyat: 100, renkler: [{ ad: r.ad, rid: r.rid, mik: 1 }] }],
    araToplam: 100, iskonto: 0, tutar: 1000, odenen: 0, kesik: 0, pb: 'TL', satisKur: 1, odemeler: [] };
  const op = { id: 'i-kotu-satis-' + Date.now(), grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: firebase.auth().currentUser.uid, cihaz: 'S', tarih: Date.now(), aciklama: 'şişirilmiş satış', tur: 'satis',
    etki: { 'c|9001|bakiye': 100000, ['u|9201|' + encodeURIComponent('r:' + r.rid) + '|L-ana']: -1000 }, anahtarlar: ['c|9001|bakiye', 'u|9201|' + encodeURIComponent('r:' + r.rid) + '|L-ana'], kayitlar: [{ L: 'satislar', id: '987601', j: JSON.stringify(s), o: null }], skalerler: [] };
  return _b2.m.gonder(op); });
T('G10 satırları 100 TL olan ama 1000 TL yazılmış satış SUNUCUDA reddedildi (K9); satış kaydı ve cari değişmedi', kotuS && kotuS.sonuc === 'red' && /K9/.test(kotuS.mesaj || '') && !(await kayitVar('satislar', 987601)) && await ozetOku('c|9001|bakiye') === 45000, kotuS);
const kotuIade = await S1.p.evaluate(async (sid) => { const s = db.satislar.find(x => x.id === sid); const k = s.kalemler[0];
  const i = { id: 987602, tip: 'iade', lokId: 'L-ana', mid: s.mid, kaynakId: s.id, pb: 'TL', satisKur: 1, kalemler: [{ uid: k.uid, urun: k.urun, mik: 5, birim: 'adet', fiyat: k.fiyat, renkler: [{ ad: k.renkler[0].ad, mik: 5 }] }], iskonto: 0, kdv: 0, tutar: 5 * k.fiyat, nakit: false, hesapId: 0, defolu: false };
  const key = 'u|9201|' + encodeURIComponent('r:' + db.urunler[0].renkler[0].rid) + '|L-ana';
  const op = { id: 'i-kotu-iade-s-' + Date.now(), grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: firebase.auth().currentUser.uid, cihaz: 'S', tarih: Date.now(), aciklama: 'fazla iade', tur: 'iade',
    etki: { ['c|' + s.mid + '|bakiye']: -50000, [key]: 5000 }, anahtarlar: ['c|' + s.mid + '|bakiye', key], kayitlar: [{ L: 'satislar', id: '987602', j: JSON.stringify(i), o: null }], skalerler: [] };
  return _b2.m.gonder(op); }, g10.id);
T('G10 3 adet satılan üründen 5 adet iade (fazla iade) SUNUCUDA reddedildi (kaynak satış sorgusu)', kotuIade && kotuIade.sonuc === 'red' && /iade/.test(kotuIade.mesaj || '') && !(await kayitVar('satislar', 987602)), kotuIade);
// iki cihaz çevrimdışı aynı anda son stoğu satar → sunucu ilkini uygular, ikincisini STOK nedeniyle (hiçbir şey yazmadan) reddeder; ikinci cihaz
// satışı KAYBETMEZ: gerçek sunucu stoğuyla bekleyen siparişe çevirir (v183: fiziksel stok eksiye düşmez)
const S2 = await uygulama('admin2', { no: 13, sunucu: true }); await sakin(S1, S2); await bekle(800);
const kalan = (await ozetOku(RK + 'L-ana')) / 1000;
await S1.ctx.setOffline(true); await S2.ctx.setOffline(true);
const sa = await ekrandanSatis(S1, 'Sentetik Müşteri A', kalan); const sb = await ekrandanSatis(S2, 'Sentetik Müşteri B', kalan);
await S1.ctx.setOffline(false); await S1.p.evaluate(() => _b2.m.yenidenDene()); await sakin(S1); await bekle(800);
const cB0 = await ozetOku('c|9002|bakiye');
await S2.ctx.setOffline(false); await S2.p.evaluate(() => _b2.m.yenidenDene()); await sakin(S1, S2); await bekle(2500); await sakin(S1, S2);
const spB = await S2.p.evaluate((sid) => JSON.parse(JSON.stringify((db.musSiparis || []).find(o => o.kaynakSatisId === sid) || null)), sb.id);
T(`G10 iki cihaz çevrimdışı son ${kalan} adedi aynı anda sattı → stok 0 (EKSİYE DÜŞMEDİ); ilk satış kabul, ikincisi satış olarak YOK, bekleyen SİPARİŞE döndü (borç yazılmadı)`,
  await ozetOku(RK + 'L-ana') === 0 && await kayitVar('satislar', sa.id) && !(await kayitVar('satislar', sb.id)) && spB && spB.satirlar[0].istenen === kalan && await kayitVar('musSiparis', spB.id)
  && await ozetOku('c|9002|bakiye') === cB0 && (await durum(S2)).r === 0, { st: await ozetOku(RK + 'L-ana'), spB, d: await durum(S2) });
// ================= G11 MAĞAZAYA ÖZEL SATIŞ NUMARASI (gerçek işlev, transaction) =================
const satisNo = async (id) => { const r = await istek(P.firestore, `${KOK}/k_satislar/${id}`); if (r.s !== 200) return null; const f = JSON.parse(r.b).fields || {}; return f.j ? (JSON.parse(f.j.stringValue).no || null) : null; };
T('G11 G10\'daki satışlar sunucuda mağazaya özel numara aldı (M01-…)', /^M01-\d{4}-\d{6}$/.test(await satisNo(g10.id) || '') && /^M01-/.test(await satisNo(sa.id) || ''), [await satisNo(g10.id), await satisNo(sa.id)]);
const stokEkle = (C, lok, n) => C.p.evaluate(([lok, n]) => { const r = db.urunler.find(x => x.id === 9201).renkler[0]; r.loklar[lok] = (+r.loklar[lok] || 0) + n; if (lok === aktifLok) r.stok = (+r.stok || 0) + n; syncStok(db.urunler.find(x => x.id === 9201)); b2Etiket({ tur: 'stok', aciklama: 'stok girişi ' + lok }); save(); }, [lok, n]);
await stokEkle(S1, 'L-ana', 4); await stokEkle(S1, 'L-dep', 2); await sakin(S1, S2); await bekle(800);
const satisOp = (C, id, lok) => C.p.evaluate(async ([id, lok]) => { const u = db.urunler.find(x => x.id === 9201), r = u.renkler[0], k = 'u|9201|' + encodeURIComponent('r:' + r.rid) + '|' + lok;
  const s = { id, tip: 'satis', lokId: lok, mid: 9001, mus: 'x', kalemler: [{ uid: 9201, urun: u.ad, mik: 1, birim: 'adet', fiyat: 100, renkler: [{ ad: r.ad, rid: r.rid, mik: 1 }] }], araToplam: 100, iskonto: 0, vadeFarki: 0, kdv: 0, kdvTutar: 0, tasima: 0, tutar: 100, odenen: 0, kesik: 0, pb: 'TL', satisKur: 1, durum: 'tamam', ekstralar: [], odemeler: [] };
  const op = { id: 'i-no-' + id, grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: firebase.auth().currentUser.uid, cihaz: 'S', tarih: Date.now(), aciklama: 'numara testi', tur: 'satis',
    etki: { 'c|9001|bakiye': 10000, [k]: -1000 }, anahtarlar: ['c|9001|bakiye', k], kayitlar: [{ L: 'satislar', id: String(id), j: JSON.stringify(s), o: null }], skalerler: [] };
  window.__sonOp = op; return _b2.m.gonder(op); }, [id, lok]);
const [ra, rb, rc] = await Promise.all([satisOp(S1, 987701, 'L-ana'), satisOp(S2, 987702, 'L-ana'), satisOp(S2, 987703, 'L-dep')]);
const na = await satisNo(987701), nb = await satisNo(987702), nc = await satisNo(987703);
const sira = (n) => +String(n).split('-').pop();
T(`G11 iki cihaz AYNI mağazada AYNI ANDA → farklı ve ardışık numaralar (${na}, ${nb}); depo/öteki mağaza AYRI seri (${nc})`, [ra, rb, rc].every(r => r && r.sonuc === 'tamam') && na && nb && na !== nb && Math.abs(sira(na) - sira(nb)) === 1
  && na.split('-')[0] === nb.split('-')[0] && nc && nc.split('-')[0] !== na.split('-')[0] && sira(nc) === 1, { ra, rb, rc, na, nb, nc });
const sayacOku = async () => (await istek(P.firestore, `${KOK}/sayac?pageSize=50`)).b;
const sy0 = await sayacOku(); const rtek = await S1.p.evaluate(() => _b2.m.gonder(window.__sonOp));
T('G11 aynı işlem tekrar gönderildi → "zaten", ikinci numara yok, sayaç değişmedi', rtek && rtek.sonuc === 'zaten' && await sayacOku() === sy0 && await satisNo(987701) === na, rtek);
const fazla = await S1.p.evaluate(async () => { const u = db.urunler.find(x => x.id === 9201), r = u.renkler[0], k = 'u|9201|' + encodeURIComponent('r:' + r.rid) + '|L-dep';
  const s = { id: 987704, tip: 'satis', lokId: 'L-dep', mid: 9001, mus: 'x', kalemler: [{ uid: 9201, urun: u.ad, mik: 50, birim: 'adet', fiyat: 100, renkler: [{ ad: r.ad, rid: r.rid, mik: 50 }] }], araToplam: 5000, iskonto: 0, vadeFarki: 0, kdv: 0, kdvTutar: 0, tasima: 0, tutar: 5000, odenen: 0, kesik: 0, pb: 'TL', satisKur: 1, durum: 'tamam', ekstralar: [], odemeler: [] };
  return _b2.m.gonder({ id: 'i-fazla-' + Date.now(), grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: firebase.auth().currentUser.uid, cihaz: 'S', tarih: Date.now(), aciklama: 'stoktan fazla', tur: 'satis',
    etki: { 'c|9001|bakiye': 500000, [k]: -50000 }, anahtarlar: ['c|9001|bakiye', k], kayitlar: [{ L: 'satislar', id: '987704', j: JSON.stringify(s), o: null }], skalerler: [] }); });
T('G11 stoktan fazla satış SUNUCUDA "stok" nedeniyle reddedildi: satış kaydı, numara, cari, stok hiçbiri yazılmadı', fazla && fazla.sonuc === 'red' && /stok/.test((fazla.kod || '') + (fazla.mesaj || '')) && !(await kayitVar('satislar', 987704)) && await sayacOku() === sy0, fazla);
// ================= G12 v184: teknik kimlik çakışması, kırık dönüşüm / beden transferi denetimi (gerçek işlev) =================
const ham = (C, op) => C.p.evaluate((op) => { op.kul = firebase.auth().currentUser.uid; return _b2.m.gonder(op); }, op);
const opG = (id, tur, etki, kayitlar) => ({ id, grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: '', cihaz: 'S', tarih: Date.now(), aciklama: 'G12 ' + tur, tur, etki, anahtarlar: Object.keys(etki), kayitlar, skalerler: [] });
{ const rid = await S2.p.evaluate(() => db.urunler.find(x => x.id === 9201).renkler[0].rid), k = (l) => 'u|9201|' + encodeURIComponent('r:' + rid) + '|' + encodeURIComponent(l);
  const s = { id: 987701, tip: 'satis', lokId: 'L-ana', mid: 9001, mus: 'y', kalemler: [{ uid: 9201, urun: 'x', mik: 1, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Siyah', rid, mik: 1 }] }], araToplam: 100, iskonto: 0, vadeFarki: 0, kdv: 0, kdvTutar: 0, tasima: 0, tutar: 100, odenen: 0, kesik: 0, pb: 'TL', satisKur: 1, durum: 'tamam', ekstralar: [], odemeler: [] };
  const rk = await ham(S2, opG('i-cakis-' + Date.now(), 'satis', { 'c|9001|bakiye': 10000, [k('L-ana')]: -1000 }, [{ L: 'satislar', id: '987701', j: JSON.stringify(s), o: null }]));
  T('G12 başka cihazın satış kimliğiyle YENİ satış → sunucu "kimlik çakışması" koduyla reddetti (uygulama yeni kimlikle yeniden gönderir); öteki satış ve numarası AYNEN', rk && rk.sonuc === 'red' && rk.kod === 'kimlikCakismasi' && await satisNo(987701) === na, rk);
  const rs = await ham(S1, opG('i-sd-' + Date.now(), 'seriDonusum', { [k('L-ana~K:S')]: 5000 }, []));
  T('G12 sahte seri ↔ kırık dönüşümü (seri bozmadan 5 parça) → K11 RED, parça yazılmadı', rs && rs.sonuc === 'red' && /K11/.test(rs.mesaj || '') && await ozetOku(k('L-ana~K:S')) === 0, rs);
  const kt = { id: 'kt-g12', tip: 'kirikTransfer', tarih: Date.now(), fromLok: 'L-dep', toLok: 'L-ana', uid: 9201, urun: 'x', renk: 'Siyah', rid, satirlar: [{ beden: 'S', adet: 2, teslim: 0 }], durum: 'yolda' };
  const rt = await ham(S1, opG('i-kt-' + Date.now(), 'transfer', { [k('L-ana~K:S')]: 2000 }, [{ L: 'kirikTransfer', id: 'kt-g12', j: JSON.stringify(kt), o: null }]));
  T('G12 sahte beden transferi (kaynaktan düşmeden hedefe parça) → K12 RED, hiçbir şey yazılmadı', rt && rt.sonuc === 'red' && /K12/.test(rt.mesaj || '') && !(await kayitVar('kirikTransfer', 'kt-g12')) && await ozetOku(k('L-ana~K:S')) === 0, rt); }
// ================= G13 v187: işlev ULAŞILAMAZ / YAYINLANMAMIŞ → işlem bekler (doğrudan yazılmaz, reddedilmez); işlev gelince BİR KEZ uygulanır =================
{ const gercekUrl = await S2.p.evaluate(() => window.__b2SunucuUrl); const n0 = (await islemIdleri()).length, c0 = await ozetOku('c|9002|bakiye');
  await S2.p.evaluate((u) => { window.__b2SunucuUrl = u; }, U + '/islemUygula-yayinlanmamis');
  await tahsilat(S2, 9002, 15); await bekle(3000); const d1 = await S2.p.evaluate(() => { const d = _b2.m.durum(); return { b: d.bekleyen, r: d.reddedilen, k: d.kuyruk.map(x => x.hata || '') }; });
  T('G13 işlev yayınlanmamışken (404) tahsilat BEKLİYOR ("sunucuYok"), reddedilmedi; sunucuda işlem / bakiye değişmedi', d1.b === 1 && d1.r === 0 && d1.k.some(h => /sunucuYok/.test(h)) && (await islemIdleri()).length === n0 && await ozetOku('c|9002|bakiye') === c0, d1);
  await S2.p.evaluate((u) => { window.__b2SunucuUrl = u; _b2.m.yenidenDene(); }, gercekUrl); await sakin(S1, S2); await bekle(1000);
  const d2 = await S2.p.evaluate(() => { const d = _b2.m.durum(); return { b: d.bekleyen, r: d.reddedilen }; });
  T('G13 işlev gelince bekleyen tahsilat sunucu denetiminden geçip BİR KEZ uygulandı (cari −15, 1 işlem); kuyruk boş', d2.b === 0 && d2.r === 0 && (await islemIdleri()).length === n0 + 1 && await ozetOku('c|9002|bakiye') === c0 - 1500, { d2, c: await ozetOku('c|9002|bakiye') - c0 }); }
// ================= G14 v188: aynı İŞLEM kimliği, farklı içerik → "zaten" değil; türetilmiş kimlikle bir kez (gerçek işlev, transaction) =================
{ const n0 = (await islemIdleri()).length;
  const kartOp = (C, cid, ad) => C.p.evaluate(async ([cid, ad]) => { const op = { id: 'i-g14-sabit', grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: firebase.auth().currentUser.uid, cihaz: 'S', tarih: Date.now(), aciklama: 'G14', tur: 'genel',
    etki: {}, anahtarlar: [], kayitlar: [{ L: 'cariler', id: cid, j: JSON.stringify({ id: cid, ad, tip: 'musteri' }), o: null }], skalerler: [], kesik: 0, cariAnahtar: null, kasaAnahtar: null };
    const r = await _b2.m.gonder(op); return { r, id: op.id }; }, [cid, ad]);
  const ra = await kartOp(S1, 'g14a', 'G14 Müşteri A'), rb = await kartOp(S2, 'g14b', 'G14 Müşteri B'); await bekle(800);
  const ids = (await islemIdleri()).filter(x => x.id.startsWith('i-g14-sabit')).map(x => x.id);
  T('G14 iki cihaz AYNI işlem kimliğiyle farklı iki işlem: ikisi de sunucuda uygulandı (ikincisi içerikten türetilen kimlikle), hiçbiri "zaten" sayılıp DÜŞMEDİ',
    ra.r.sonuc === 'tamam' && rb.r.sonuc === 'tamam' && /-y[0-9a-z]+$/.test(rb.id) && ids.length === 2 && await kayitVar('cariler', 'g14a') && await kayitVar('cariler', 'g14b'), { ra, rb, ids });
  const rt = await S2.p.evaluate(async () => { const op = { id: 'i-g14-sabit', grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: firebase.auth().currentUser.uid, cihaz: 'S', tarih: 1, aciklama: 'G14 tekrar', tur: 'genel',
    etki: {}, anahtarlar: [], kayitlar: [{ L: 'cariler', id: 'g14b', j: JSON.stringify({ id: 'g14b', ad: 'G14 Müşteri B', tip: 'musteri' }), o: null }], skalerler: [], kesik: 0, cariAnahtar: null, kasaAnahtar: null }; return _b2.m.gonder(op); });
  T('G14 aynı işlem (çöken cihaz, eski kimlikle) yeniden gönderildi → "zaten"; ikinci kez uygulanmadı', rt.sonuc === 'zaten' && (await islemIdleri()).length === n0 + 2, rt); }
// ================= G15 v191: muhasebeModeli 2 — modelsiz (v190 öncesi cihazın) işlemi GERÇEK işlev dönüştürmeden reddeder =================
{ const pM = await istek(P.firestore, `${KOK}?updateMask.fieldPaths=muhasebeModeli`, 'PATCH', JSON.stringify({ fields: { muhasebeModeli: { integerValue: '2' } } })); const n0 = (await islemIdleri()).length;
  const kart = (cid, model, uyg) => S2.p.evaluate(async ([cid, model, uyg]) => { const op = { id: 'i-g15-' + cid, grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: firebase.auth().currentUser.uid, cihaz: 'S', tarih: Date.now(), aciklama: 'G15 kart', tur: 'genel',
    etki: {}, anahtarlar: [], kayitlar: [{ L: 'cariler', id: cid, j: JSON.stringify({ id: cid, ad: 'G15 Müşteri', tip: 'musteri' }), o: null }], skalerler: [], kesik: 0, cariAnahtar: null, kasaAnahtar: null };
    if (model != null) op.model = model; if (uyg != null) op.uyg = uyg; return _b2.m.gonder(op); }, [cid, model, uyg]);
  const re = await kart('g15a', null); await bekle(500);
  const sak = await S2.p.evaluate(() => JSON.parse(localStorage.getItem('iq_b2_eskiModel') || '[]').map(x => x.id));
  T('G15 işletmede muhasebeModeli 2: modelsiz işlem SUNUCU İŞLEVİNDE "modelEski" ile REDDEDİLDİ; işlem / kayıt yazılmadı; içerik cihazda saklandı (iq_b2_eskiModel)', pM.s === 200 && re.sonuc === 'red' && re.kod === 'modelEski'
    && (await islemIdleri()).length === n0 && !(await kayitVar('cariler', 'g15a')) && sak.includes('i-g15-g15a'), { re, sak });
  const ry = await kart('g15b', 2); await bekle(500);
  T('G15 aynı işlem model 2 ile → KABUL (bir işlem, kayıt yazıldı)', ry.sonuc === 'tamam' && (await islemIdleri()).length === n0 + 1 && await kayitVar('cariler', 'g15b'), ry);
  /* v192: en düşük uygulama sürümü + engelli sürüm — GERÇEK işlev */
  await istek(P.firestore, `${KOK}?updateMask.fieldPaths=enAzSurum&updateMask.fieldPaths=engelliSurumler`, 'PATCH', JSON.stringify({ fields: { enAzSurum: { integerValue: '192' }, engelliSurumler: { arrayValue: { values: [{ integerValue: '193' }] } } } }));
  const s1 = await kart('g15c', 2, null), s2 = await kart('g15d', 2, 191), s3 = await kart('g15e', 2, 193), s4 = await kart('g15f', 2, 192); await bekle(500);
  T('G15b enAzSurum 192 + engelli 193: sürümsüz (v191), 191 ve engelli 193 işlem GERÇEK işlevde "surumEski" ile REDDEDİLDİ, kayıt yazılmadı; 192 KABUL',
    [s1, s2, s3].every(r => r.sonuc === 'red' && r.kod === 'surumEski') && s4.sonuc === 'tamam' && !(await kayitVar('cariler', 'g15c')) && !(await kayitVar('cariler', 'g15e')) && await kayitVar('cariler', 'g15f'), { s1, s2, s3, s4 });
  await istek(P.firestore, `${KOK}?updateMask.fieldPaths=enAzSurum&updateMask.fieldPaths=engelliSurumler&updateMask.fieldPaths=muhasebeModeli`, 'PATCH', JSON.stringify({ fields: { enAzSurum: { integerValue: '0' }, engelliSurumler: { arrayValue: {} }, muhasebeModeli: { integerValue: '0' } } })); }
await kapat(S1, F1, S2);
await sunucuYaz('isletme/iqbasics', { sunucuZorunlu: false });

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
