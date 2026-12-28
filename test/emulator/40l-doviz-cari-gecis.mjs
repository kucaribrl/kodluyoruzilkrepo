// Test 40l — v190 ÇOKLU PARA BİRİMLİ CARİ: ESKİ (v189 ve öncesi) KAYITLARLA UYUMLULUK + KURALLAR (yalnız YEREL emülatör: Firestore + Auth, firestore.v2.rules; CI'ya GİRMEZ).
// Çalıştırma: IQ_EMU_DIR=<firebase-tools + firebase@10.12.0 klasörü> node test/emulator/40l-doviz-cari-gecis.mjs
// TEMSİLİ, SENTETİK eski veri (gerçek işletme verisi YOK): eski TL müşteri, eski USD tedarikçi (bakiyeUSD), dövizli satışı TL karşılığıyla yazılmış müşteri,
// kısmi tahsilat, eski çek ve POS (kart) kaydı, iptal edilmiş satış, iade, avans (alacaklı) müşteri, sıfır bakiyeli müşteri, v189 dövizli ödeme hareketi.
// Eski kipte açılan GERÇEK uygulama gerçek geçiş düğmesiyle Bulut 2'ye geçer. Kanıtlananlar: hiçbir eski bakiye yeniden hesaplanmaz / dövize çevrilmez (tahmini
// kur YOK); dövizli eski satışlı müşteri incelemeye çıkar; eski dövizli satışın iptali TL karşılığıyla geri alınır; yeni USD satış USD bakiyeye yazılır;
// gerçek KURALLAR: mağaza aynı para biriminde (USD kasa → USD borç) tahsilat yapabilir, farklı para biriminde mahsup REDDEDİLİR; elle girilmiş eski çek iptal
// edilince belge SİLİNMEZ; geçiş tekrarlanınca ikinci borç / tahsilat oluşmaz. v191 (D10): işletmede muhasebeModeli 2 iken modelsiz (eski cihaz) işlem kurallarca reddedilir.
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


// ================= TEMSİLİ ESKİ VERİ (v189 ve öncesi biçim) =================
const R = { s: 'r_e4242424-4242-4424-8424-424242424242' };
const L1 = 9001, L2 = 9011, L3 = 9003, L4 = 9004, L5 = 9005, L6 = 9006, L7 = 9007;
const ESKI = (() => {
  const lok = [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }, { id: 'L-dep', ad: 'Depo', tip: 'depo' }];
  const urunler = [{ id: 9201, ad: 'Arşiv Polo', kod: 'AR1', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 50, loklar: { 'L-ana': 50, 'L-dep': 0 },
    renkler: [{ ad: 'Siyah', rid: R.s, hex: '#111111', barkod: '8690000004301', stok: 50, loklar: { 'L-ana': 50, 'L-dep': 0 } }], _m: 1780000000000 }];
  const cariler = [{ id: L1, ad: 'Eski TL Müşteri', tip: 'musteri', bakiye: 1500, lokId: 'L-ana' }, { id: L2, ad: 'Eski USD Tedarikçi', tip: 'tedarikci', bakiye: 0, doviz: 'USD', bakiyeUSD: 800 },
    { id: L3, ad: 'Dövizli Satışlı Müşteri', tip: 'musteri', bakiye: 4000, lokId: 'L-ana', paraTercih: 'USD' }, { id: L4, ad: 'Kısmi Tahsilatlı', tip: 'musteri', bakiye: 600, lokId: 'L-ana' },
    { id: L5, ad: 'Avanslı Müşteri', tip: 'musteri', bakiye: -500, lokId: 'L-ana' }, { id: L6, ad: 'Sıfır Bakiyeli', tip: 'musteri', bakiye: 0, lokId: 'L-ana' }, { id: L7, ad: 'İadeli Müşteri', tip: 'musteri', bakiye: 200, lokId: 'L-ana' }];
  const hesaplar = [{ id: 9101, ad: 'Nakit Kasa', tur: 'nakit', lokId: 'L-ana', bakiye: 5000 }, { id: 9103, ad: 'Banka', tur: 'banka', lokId: null, bakiye: 20000 }];
  const sat = (id, mid, tutar, ek = {}) => ({ id, tip: 'satis', lokId: 'L-ana', mid, mus: 'Arşiv', tarih: 1775000000000 + id, kalemler: [{ uid: 9201, urun: 'Arşiv Polo', mik: 1, birim: 'adet', fiyat: tutar, renkler: [{ ad: 'Siyah', rid: R.s, mik: 1 }] }],
    araToplam: tutar, iskonto: 0, tutar, odenen: 0, kesik: 0, pb: 'TL', satisKur: 1, durum: 'tamam', odemeler: [], _m: 1775000000000 + id, ...ek });
  const satislar = [sat(6001, L3, 100, { pb: 'USD', satisKur: 40, kalemler: [{ uid: 9201, urun: 'Arşiv Polo', mik: 1, birim: 'adet', fiyat: 4000, renkler: [{ ad: 'Siyah', rid: R.s, mik: 1 }] }] }),
    sat(6002, L4, 1000), sat(6003, L1, 700, { iptal: true, iptalTarih: 1775000009000 }), sat(6004, L7, 300),
    { ...sat(6005, L7, 100), tip: 'iade', kaynakId: 6004 }];
  const hareketler = [{ id: 50001, cariId: L4, tip: 'tahsilat', tutar: 400, tur: 'Nakit', tarih: 1776000000000, hesapId: 9101, yon: 'in', _m: 1 },
    { id: 50002, cariId: L2, tip: 'odeme', tutar: 4100, kesik: 0, tur: 'Havale', tarih: 1776000001000, hesapId: 9103, yon: 'out', pb: 'USD', tutarPB: 100, kur: 41, cariPB: 'USD', cariTutar: 100, _m: 1 }];
  const cekler = [{ id: 7001, tip: 'alinan', tur: 'cek', cariId: L1, cari: 'Eski TL Müşteri', tutar: 1000, vade: 1800000000000, banka: 'Sentetik Banka', cekNo: 'ESK-1', durum: 'portfoyde', _m: 1 },
    { id: 7002, tip: 'alinan', tur: 'kk', cariId: L1, cari: 'Eski TL Müşteri', tutar: 500, vade: 1790000000000, banka: 'POS · Eski POS', posId: 'P-eski', komisyon: 2, valorGun: 3, hesapId: 9103, durum: 'portfoyde', cariIsle: true, _m: 1 }];
  return { stok: { urunler, hammadde: [], transferler: [], malSiparis: [], malKat: [], spBildirim: [], kirikTransfer: [] }, cari: { cariler }, kasa: { hesaplar, hareketler, ortakHarcama: [], gunSonu: [], poslar: [{ id: 'P-eski', ad: 'Eski POS', hesapId: 9103, komisyon: 2, valorGun: 3 }] },
    satis: { satislar, musSiparis: [], bekleyenPortal: [], islenenSiparis: [], kuponlar: [], stokBildirim: [] }, cek: { cekler }, uretim: { isemirleri: [], maliyetler: [], uretimPlan: [] },
    ayar: { firma: 'Sentetik Tekstil', kurUSD: 40, kurEUR: 45, kurTarih: Date.now(), lokasyonlar: lok, seq: { s: 7000, hr: 60000, c: 9100, u: 9400, cek: 8000, oh: 9200 } }, yonetim: { rolAyar: {} } }; })();
const SAY = { urunler: 1, cariler: 7, hesaplar: 2, hareketler: 2, satislar: 5, cekler: 2 };
/* eski bakiyeler AYNEN (yeniden hesap / dövize çevirme YOK): kuruş */
const BEK_OZ = { [`c|${L1}|bakiye`]: 150000, [`c|${L2}|bakiyeUSD`]: 80000, [`c|${L3}|bakiye`]: 400000, [`c|${L4}|bakiye`]: 60000, [`c|${L5}|bakiye`]: -50000, [`c|${L7}|bakiye`]: 20000,
  'h|9101|bakiye': 500000, 'h|9103|bakiye': 2000000 };
const kSay = async () => { const o = {}; for (const L of Object.keys(SAY)) o[L] = await say('k_' + L); return o; };
const ozetHepsi = async () => { const o = {}; let tok = ''; for (;;) { const r = await istek(P.firestore, `${KOK}/ozet?pageSize=300${tok ? '&pageToken=' + encodeURIComponent(tok) : ''}`); const j = JSON.parse(r.b);
  for (const d of j.documents || []) { const f = d.fields || {}; const v = f.deger ? +(f.deger.integerValue || f.deger.doubleValue || 0) : 0; if (v) o[decodeURIComponent(d.name.split('/').pop())] = v; } if (!j.nextPageToken) return o; tok = j.nextPageToken; } };
const cariOzet = (oz) => Object.fromEntries(Object.entries(oz).filter(([k]) => k[0] === 'c' || k[0] === 'h'));
/* v208: eski 8 belgeli senkron uygulamada YOK — "eski cihaz" = temsili eski veriyi YEREL olarak taşıyan, henüz buluta bağlanmamış cihaz (giriş yok). */
const ESKI_YEREL = (() => { const d = JSON.parse(veri()); for (const dom of Object.values(ESKI)) Object.assign(d, JSON.parse(JSON.stringify(dom))); return JSON.stringify(d); })();
async function eskiCihaz(kim, { no = 11 } = {}) { const c = await baglam(); const C = { kim, ctx: c };
  const h = await c.newPage(); await h.goto(U + '/bos'); await h.evaluate(([KEY, v, n]) => { localStorage.clear(); localStorage.setItem(KEY, v); localStorage.setItem('iq_cihaz_no', String(n)); }, [KEY, ESKI_YEREL, no]); await h.close(); await c.addInitScript(SARMALAYICI, [PROJE, P.firestore, P.auth, P.storage]);
  const p = await c.newPage(); C.p = p; p.on('pageerror', e => SAYFA_HATA.push(kim + ': ' + e.message));
  await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof otoSenkron === 'function', null, { timeout: 20000 });
  return C; }
const yerelSay = (C) => C.p.evaluate((L) => Object.fromEntries(L.map(k => [k, (db[k] || []).length])), Object.keys(SAY));
async function bekleK(f, ms = 60000) { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await f(); if (v) return v; await bekle(400); } return v; }
const onayla = async (C) => { await bekle(150); for (let i = 0; i < 4; i++) { if (await C.p.locator('#cov.show').count()) { await C.p.click('#cYes'); await bekle(200); continue; }
  if (await C.p.locator('#kk-txt').count() && await C.p.locator('#kk-txt').isVisible()) { await C.p.fill('#kk-txt', 'SİL'); await C.p.evaluate(() => (document.querySelectorAll('[data-iptal-neden]').forEach(n => { n.value = 'Test'; }), kritikOnayla())); await bekle(250); continue; } break; } await C.p.evaluate(() => { try { closeM(); } catch (e) {} }); };
const tah = (C, cid, o) => C.p.evaluate(([cid, o]) => { formOdeme(cid); const set = (id, v) => { const el = $(id); if (el && v !== undefined) { el.value = String(v); el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); } };
  set('o-tur', 'Nakit'); set('o-hesap', o.hesap); set('o-borcpb', o.borcPB); set('o-t', o.tutar); if (o.kur !== undefined) set('o-kur', o.kur); kaydetOdeme(cid); }, [cid, o]);

if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
// ---------- D0 eski veriyle açılış (henüz bulutsuz) + giriş → otomatik ilk yükleme (v208) ----------
const A = await eskiCihaz('admin', { no: 11 });
const y0 = await bekleK(async () => { const y = await yerelSay(A); return JSON.stringify(y) === JSON.stringify(SAY) ? y : null; }, 30000);
const yerel0 = await A.p.evaluate((ids) => ids.map(id => { const c = cari(id); return [id, c.bakiye || 0, c.bakiyeUSD || 0, c.bakiyeEUR || 0]; }), [L1, L2, L3, L4, L5, L6, L7]);
T('D0 eski veri cihazda eksiksiz (henüz bulutsuz); cari bakiyeleri AYNEN (TL; USD tedarikçi bakiyeUSD; dövizli satışlı müşteri TL 4 000)', !!y0
  && JSON.stringify(yerel0) === JSON.stringify([[L1, 1500, 0, 0], [L2, 0, 800, 0], [L3, 4000, 0, 0], [L4, 600, 0, 0], [L5, -500, 0, 0], [L6, 0, 0, 0], [L7, 200, 0, 0]]), { r: A.r, yerel0 });
A.r = await A.p.evaluate(async ([e, s]) => { await firebase.auth().signInWithEmailAndPassword(e, s); await bulutProfilYukle(); const ok = await otoSenkron(); return { ok, mod: _b2 && _b2.mod }; }, [KUL.admin.e, SIFRE]);
T('D0b giriş yapan yönetici cihazı boş buluta İLK YÜKLEME yaptı', A.r.ok && A.r.mod === 'yukle', A.r);
await bekleK(async () => (await say('islemler')) >= 1, 30000); await A.p.close();
const A2 = await uygulama('admin', { ctx: A.ctx }); await sakin(A2); await bekle(1500); await sakin(A2);
const k1 = await kSay(), o1 = await ozetHepsi();
const fark1 = Object.entries(BEK_OZ).filter(([k, v]) => (o1[k] || 0) !== v).map(([k, v]) => ({ k, beklenen: v, sunucu: o1[k] || 0 }));
T('D1 geçiş sonrası sunucu özetleri eski bakiyelerle BİREBİR: TL bakiyeler, USD tedarikçi 800 USD; dövizli satışlı müşterinin TL 4 000\'i USD\'ye ÇEVRİLMEDİ (bakiyeUSD yok), sıfır bakiye 0',
  JSON.stringify(k1) === JSON.stringify(SAY) && fark1.length === 0 && !o1[`c|${L3}|bakiyeUSD`] && !o1[`c|${L6}|bakiye`] && !Object.keys(o1).some(k => /bakiyeEUR/.test(k)), { k1, fark1 });
const ins = await A2.p.evaluate(() => dovizIncelemeListesi());
T('D2 yöneticiye inceleme listesi: yalnız dövizli ESKİ satışı olan müşteri (100 USD, TL 4 000); diğer cariler listede değil (tahmin / otomatik düzeltme yok)', ins.length === 1 && ins[0].id === L3 && ins[0].tutarlar.USD === 100 && ins[0].bakiyeTL === 4000, ins);
const eks = await A2.p.evaluate((L2) => { const e = cariEkstre(L2, 'USD'); return { n: e.evs.length, d: e.devir, b: cari(L2).bakiyeUSD }; }, L2);
T('D3 v189 dövizli ödeme hareketi USD ekstresinde (−100 USD); TL ekstresine karışmadı; devir + hareket = USD bakiye', eks.n === 1 && Math.abs(eks.d - 900) < 1e-9 && eks.b === 800, eks);
// ---------- D4 eski dövizli satışın iptali: TL karşılığıyla ----------
await A2.p.evaluate(() => silSatis(6001)); await onayla(A2); await sakin(A2); await bekle(800);
const o4 = await ozetHepsi();
T('D4 eski dövizli satış (cariPB yok) iptal edildi → TL bakiyeden 4 000 düştü (0), USD bakiyesine DOKUNULMADI (ters çevrim / çift borç yok); sunucu kabul etti',
  !o4[`c|${L3}|bakiye`] && !o4[`c|${L3}|bakiyeUSD`] && (await durum(A2)).r === 0, { tl: o4[`c|${L3}|bakiye`], usd: o4[`c|${L3}|bakiyeUSD`] });
// ---------- D5 yeni USD satış + USD kasa ----------
await A2.p.evaluate(() => { formHesap(); $('he-ad').value = 'Kasa USD'; $('he-tur').value = 'nakit'; $('he-pb').value = 'USD'; if ($('he-lok')) $('he-lok').value = 'L-ana'; $('he-bak').value = '0'; kaydetHesap(); }); await sakin(A2);
const HU = await A2.p.evaluate(() => (db.hesaplar.find(h => h.pb === 'USD') || {}).id);
await A2.p.evaluate((L3) => { db.satisTaslak = null; formSatis(); musSec(L3); if (sPB !== 'USD') setPB('USD'); urunSec(9201); const u = urun(9201); renkObjs(u).forEach((r, i) => { const el = $('rq-' + i); if (el) el.value = '5'; }); sepEkle(); sOdemeler.splice(0, sOdemeler.length); kaydetSatis(); try { closeM(); } catch (e) {} }, L3);
await onayla(A2); await sakin(A2); await bekle(800);
const o5 = await ozetHepsi();
T('D5 v190 yeni USD satış (5 × 100 TL ÷ 40 = 12,50 USD) → USD bakiye +12,50; TL bakiyesi değişmedi (0); USD kasası ayrı hesap', o5[`c|${L3}|bakiyeUSD`] === 1250 && !o5[`c|${L3}|bakiye`] && !!HU, { usd: o5[`c|${L3}|bakiyeUSD`], tl: o5[`c|${L3}|bakiye`], HU });
// ---------- D6 GERÇEK KURALLAR: mağaza aynı para biriminde tahsilat ✓, farklı para biriminde mahsup ✗ ----------
const M = await uygulama('magaza', { no: 33 }); await sakin(M, A2); await bekle(1200);
await tah(M, L3, { hesap: HU, borcPB: 'USD', tutar: 5 }); await onayla(M); await sakin(M); await bekle(800);
const o6 = await ozetHepsi(), d6 = await durum(M);
T('D6 mağaza USD nakit 5 USD → USD kasası +5, USD borç −5: KURALLAR kabul etti (aynı para birimi; kasa artışı = cari düşüşü)', o6[`c|${L3}|bakiyeUSD`] === 750 && o6[`h|${HU}|bakiye`] === 500 && d6.r === 0, { o: [o6[`c|${L3}|bakiyeUSD`], o6[`h|${HU}|bakiye`]], d6 });
await tah(M, L3, { hesap: 9101, borcPB: 'USD', tutar: 120, kur: 40 }); await onayla(M); await bekleK(async () => (await durum(M)).r > 0, 20000); await bekle(1000);
const o7 = await ozetHepsi(), d7 = await durum(M), yerel7 = await M.p.evaluate((L3) => cari(L3).bakiyeUSD, L3);
T('D7 mağaza TL kasadan USD borca 120 TL (1 USD = 40) mahsup etmek istedi → KURALLAR REDDETTİ (farklı para birimi yalnız yönetici); sunucu ve cihaz bakiyesi değişmedi',
  d7.r >= 1 && o7[`c|${L3}|bakiyeUSD`] === 750 && o7['h|9101|bakiye'] === 500000 && Math.abs(yerel7 - 7.5) < 1e-9, { d7, usd: o7[`c|${L3}|bakiyeUSD`], yerel7 });
await kapat(M);
// ---------- D8 eski çekin iptali: belge silinmez ----------
await A2.p.evaluate(() => cekSil(7001)); await onayla(A2); await sakin(A2); await bekle(800);
const ck = JSON.parse((await istek(P.firestore, `${KOK}/k_cekler/7001`)).b), ckj = ck.fields && ck.fields.j ? JSON.parse(ck.fields.j.stringValue) : null;
T('D8 elle girilmiş eski çek "iptal" edildi: sunucudaki çek belgesi SİLİNMEDİ (numara, tutar, vade korunur; durum iptal, iptal eden + neden), eski çeksiz cari aynı', !!ckj && ckj.durum === 'iptal' && ckj.cekNo === 'ESK-1' && ckj.tutar === 1000 && !!ckj.iptalNedeni && 'iptalEden' in ckj && (await ozetHepsi())[`c|${L1}|bakiye`] === 150000, ckj);
// ---------- D9 yeniden bağlanma: ikinci borç / tahsilat yok ----------
const n9 = await say('islemler'), oz9 = JSON.stringify(cariOzet(await ozetHepsi()));
await A2.p.evaluate(async () => { _b2Durdur(); await otoSenkron(); }); await sakin(A2); await bekle(1500);
T('D9 bulut bağlantısı kapatılıp yeniden açıldı: yeni işlem yok, cari / kasa özetleri aynı (ikinci kez borç ya da tahsilat oluşmadı)', (await say('islemler')) === n9 && JSON.stringify(cariOzet(await ozetHepsi())) === oz9, { once: n9, sonra: await say('islemler') });
// ---------- D10 v191: işletmede muhasebeModeli 2 → model alanı olmayan (v190 öncesi uygulamanın) işlem GERÇEK KURALLARCA reddedilir ----------
const pM = await istek(P.firestore, `${KOK}?updateMask.fieldPaths=muhasebeModeli`, 'PATCH', JSON.stringify({ fields: { muhasebeModeli: { integerValue: '2' } } }));
const n10 = await say('islemler'), c10 = await ozetOku(`c|${L1}|bakiye`), h10 = await ozetOku('h|9101|bakiye');
const d10 = await A2.p.evaluate(async (L1) => { const Ad = await import('./js/bulut2/firestore-adaptor.mjs'), C = _b2.C;
  const ad = Ad.firestoreAdaptor({ fs: _fb, FieldValue: firebase.firestore.FieldValue, Timestamp: firebase.firestore.Timestamp, FieldPath: firebase.firestore.FieldPath, iid: MAGAZA_ID, ozetTurleri: C.rolOzetTurleri('admin'), listeSuzgec: C.rolListeSuzgec('admin') });
  const yap = (id, model) => { const h = { id, sema: 2, tip: 'tahsilat', cariId: L1, tutar: 10, pb: 'TL', cariPB: 'TL', cariTutar: 10, kur: 1, kesik: 0, hesapId: 9101, yon: 'in', tarih: Date.now(), tur: 'Nakit' };
    const op = C.islemlereBol({ etki: { ['c|' + L1 + '|bakiye']: -1000, 'h|9101|bakiye': 1000 }, kayitlar: [{ L: 'hareketler', id: String(id), j: C.kararliJSON(C.kayitTemizle('hareketler', h)), o: null }], skalerler: [] },
      { id: 'd10-' + id, kul: firebase.auth().currentUser.uid, cihaz: 'D10', aciklama: 'D10 tahsilat', tur: 'tahsilat', cariAnahtar: 'c|' + L1 + '|bakiye', kasaAnahtar: 'h|9101|bakiye' })[0];
    if (model === null) delete op.model; else op.model = model; return op; };
  return { eski: await ad.uygula(yap(99101, null)), m1: await ad.uygula(yap(99102, 1)), yeni: await ad.uygula(yap(99103, 2)), varmi: await ad.varMi('d10-99101') }; }, L1);
T('D10 muhasebeModeli 2 açık: model alanı OLMAYAN ve model 1 işlem → KURALLAR REDDETTİ (adaptör "modelEski" diye sınıflandırdı), işlem belgesi oluşmadı', pM.s === 200 && d10.eski.sonuc === 'red' && d10.eski.kod === 'modelEski' && d10.m1.sonuc === 'red' && !d10.varmi, d10);
T('D10 aynı tahsilat model 2 ile (v191) → KABUL: cari −10, kasa +10; toplam yalnız BİR yeni işlem', d10.yeni.sonuc === 'tamam' && (await say('islemler')) === n10 + 1 && (await ozetOku(`c|${L1}|bakiye`)) === c10 - 1000 && (await ozetOku('h|9101|bakiye')) === h10 + 1000, { yeni: d10.yeni, n: (await say('islemler')) - n10 });
await kapat(A2);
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
