// Test 40i — BULUT 2 · LOKASYONSUZ ESKİ KIRIK SERİ STOĞUN GEÇİŞ PROVASI (yalnız YEREL emülatör: Firestore + Auth, firestore.v2.rules; CI'ya GİRMEZ).
// Çalıştırma: IQ_EMU_DIR=<firebase-tools + firebase@10.12.0 klasörü> node test/emulator/40i-bulut2-kirik-gecis-provasi.mjs
// Sentetik ESKİ veri (v184 öncesi: renk.kirik lokasyonsuz, çok lokasyonlu işletme) gerçek uygulamayla buluta yüklenir; parçalar "bilinmeyen" kovaya geçer,
// HİÇBİR lokasyona tahminle atanmaz. Yönetici gerçek "Kırık Stok Geçişi" ekranından fiili sayımı lokasyon × beden girer. Kanıtlananlar: toplam parça
// her adımda korunur (çift stok / kayıp yok), yanlış plan (fazla, geçersiz lokasyon / beden, eksi, kesirli) HİÇBİR şey değiştirmez, mağaza aktaramaz
// (ekran + kural), iki yönetici aynı parçayı aynı anda iki ayrı lokasyona aktaramaz, eski veriyle açılan cihaz katılınca stoğu ikinci kez yüklemez.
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
const SERI = { birim: 'seri', seri: 4, bedenler: [{ beden: 'S', adet: 1 }, { beden: 'M', adet: 1 }, { beden: 'L', adet: 1 }, { beden: 'XL', adet: 1 }], satis: 25, alis: 10, pb: 'TL', kat: 'Test' };
const ESKI = [{ id: 9301, rid: 'r_e4141414-4141-4414-9414-414141414141', ad: 'Eski Seri Gömlek', kirik: { S: 3, M: 2, L: 1 } },
  { id: 9302, rid: 'r_f4141414-4141-4414-9414-414141414141', ad: 'Eski Seri Pantolon', kirik: { S: 4 } },
  { id: 9303, rid: 'r_a4141414-4141-4414-9414-414141414141', ad: 'Eski Seri Etek', kirik: { M: 5, XL: 2 } }];
const KK = (u, rid, l) => `u|${u}|r%3A${rid}|${encodeURIComponent(l)}`;
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  d.lokasyonlar = [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }, { id: 'L-dep', ad: 'Depo', tip: 'depo' }];
  d.urunler = [{ id: 9201, ad: 'Sentetik Ürün', kod: 'SNT40', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 10, loklar: { 'L-ana': 10, 'L-dep': 0 },
    renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '8690000000017', rid: RID, stok: 10, loklar: { 'L-ana': 10, 'L-dep': 0 } }], _m: 1790000000000 }];
  d.lokasyonlar.push({ id: 'L-2', ad: 'İkinci Mağaza', tip: 'magaza' });
  for (const e of ESKI) d.urunler.push({ id: e.id, ad: e.ad, kod: 'E' + e.id, ...SERI, stok: 0, loklar: { 'L-ana': 0 }, renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '869000000' + e.id, rid: e.rid, stok: 0, loklar: { 'L-ana': 0 }, kirik: { ...e.kirik } }], _m: 1790000000000 });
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


const BEDEN = ['S', 'M', 'L', 'XL'], LOK = ['', 'L-ana', 'L-2', 'L-dep'];
const sunucuKirik = async () => { const o = {}; for (const e of ESKI) { o[e.id] = {}; for (const l of LOK) for (const b of BEDEN) { const v = await ozetOku(KK(e.id, e.rid, l + '~K:' + b)); if (v) o[e.id][(l || '?') + ':' + b] = v / 1000; } } return o; };
const toplam = (o) => Object.fromEntries(Object.entries(o).map(([u, m]) => [u, Object.values(m).reduce((a, v) => a + v, 0)]));
const ESKI_TOPLAM = Object.fromEntries(ESKI.map(e => [e.id, Object.values(e.kirik).reduce((a, v) => a + v, 0)]));
const yerelKirik = (C) => C.p.evaluate(() => Object.fromEntries(db.urunler.filter(u => u.id >= 9301).map(u => { const r = u.renkler[0], o = {};
  for (const [l, m] of Object.entries(r.kirikLok || {})) for (const [b, v] of Object.entries(m || {})) if (+v) o[(l || '?') + ':' + b] = +v; return [u.id, o]; })));
const esit = (a, b) => JSON.stringify(Object.fromEntries(Object.entries(a).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).sort())]))) === JSON.stringify(Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).sort())])));

if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
// ---------- P0 eski veri yüklenir: bilinmeyen kovaya, tahmin yok ----------
const A = await uygulama('admin', { db: veri(), no: 11 }); await sakin(A); await bekle(1000);
const s0 = await sunucuKirik();
T('P0 eski lokasyonsuz kırık stok yüklendi: HEPSİ "bilinmeyen" kovada (sunucu), hiçbir lokasyona atanmadı; toplamlar eski veriyle aynı (9301: 6, 9302: 4, 9303: 7)',
  ESKI.every(e => Object.keys(s0[e.id]).every(k => k.startsWith('?:'))) && JSON.stringify(toplam(s0)) === JSON.stringify(ESKI_TOPLAM), { s0 });
const satilamaz = await A.p.evaluate(() => db.urunler.filter(u => u.id >= 9301).every(u => ['S', 'M', 'L', 'XL'].every(b => ['L-ana', 'L-2', 'L-dep'].every(l => spKullanilabilir({ uid: u.id, renk: 'Siyah', rid: u.renkler[0].rid, beden: b }, l) === 0))));
T('P0 bilinmeyen kovadaki parça hiçbir lokasyonda satılabilir / ayrılabilir görünmez', satilamaz);
// ---------- P1 ikinci yönetici ve mağaza katılır ----------
const B = await uygulama('admin2', { no: 22 }); const M = await uygulama('magaza', { no: 33 }); await sakin(A, B, M); await bekle(1500);
await B.p.evaluate(() => kirikGecisEkrani()); const ekB = await B.p.evaluate(() => document.getElementById('ov').innerText);
T('P1 ikinci yönetici aynı bilinmeyen stoğu görüyor; geçiş ekranı 3 ürün / 17 parça listeliyor ve TAHMİN yapmadığını söylüyor', esit(await yerelKirik(B), await yerelKirik(A)) && /3 ürün\/renkte toplam 17 parça/.test(ekB) && /TAHMİN ETMEZ/.test(ekB), ekB.slice(0, 300));
const mTost = await M.p.evaluate(() => { const r = kirikGecisUygula(9302, 0, { 'L-ana': { S: 1 } }); return [r && r.hata, $('toast').textContent]; });
const n0 = await say('islemler');
await M.p.evaluate(() => { const r = urun(9302).renkler[0]; _kirikEkle(r, '', 'S', -1); _kirikEkle(r, 'L-ana', 'S', 1); b2Etiket({ tur: 'kirikAktar', aciklama: 'mağaza aktarma denemesi (ekranı atlayarak)' }); save(); });
let dM = null; for (let i = 0; i < 60 && !(dM && dM.r); i++) { await bekle(200); dM = await durum(M); } await bekle(1500);
T('P1 mağaza ekrandan aktaramaz ("yalnız yönetici"); ekranı atlayıp denediğinde KURAL reddetti, sunucuda hiçbir şey değişmedi, cihaz buluttaki değere döndü',
  mTost[0] === 'yetki' && /yönetici/.test(mTost[1]) && dM && dM.r === 1 && await say('islemler') === n0 && esit(await sunucuKirik(), s0) && esit(await yerelKirik(M), await yerelKirik(A)), { mTost, dM });
// ---------- P2 hatalı planlar hiçbir şey değiştirmez ----------
const hatali = await A.p.evaluate(() => [
  kirikGecisUygula(9301, 0, { 'L-ana': { S: 2 }, 'L-dep': { S: 2 } }),        /* S toplam 4 > 3 */
  kirikGecisUygula(9301, 0, { 'L-yok': { S: 1 } }),                            /* geçersiz lokasyon */
  kirikGecisUygula(9301, 0, { 'L-ana': { S: -1 } }),                           /* eksi */
  kirikGecisUygula(9301, 0, { 'L-ana': { S: 1.5 } }),                          /* kesirli */
  kirikGecisUygula(9301, 0, { 'L-ana': { XXL: 1 } }),                          /* geçersiz beden */
  kirikGecisUygula(9301, 0, { 'L-ana': { S: 0 } })].map(r => r && r.hata));   /* boş */
await bekle(1500);
T('P2 hatalı 6 plan (fazla, geçersiz lokasyon, eksi, kesirli, geçersiz beden, boş) REDDEDİLDİ; yerel ve sunucu stoğu, işlem sayısı DEĞİŞMEDİ', hatali.every(Boolean) && esit(await sunucuKirik(), s0) && await say('islemler') === n0, hatali);
// ---------- P3 gerçek geçiş ekranından sayım (kısmi: L bedeni sayılmadı) ----------
await A.p.evaluate(() => kirikGecisEkrani()); const i0 = await A.p.evaluate(() => window._kgL.findIndex(x => x.u.id === 9301));
for (const [l, b, q] of [['L-ana', 'S', 2], ['L-ana', 'M', 2], ['L-dep', 'S', 1]]) await A.p.fill(`.kg-${i0}[data-lok="${l}"][data-beden="${b}"]`, String(q));
await A.p.locator('#ov .card').nth(i0).locator('button:has-text("Sayımı uygula")').click(); await sakin(A, B, M); await bekle(1000);
const s3 = await sunucuKirik();
T('P3 ekrandan girilen sayım uygulandı: 9301 → Ana Mağaza S2 M2, Depo S1; SAYILMAYAN L1 bilinmeyende kaldı; 9301 toplamı 6 (korundu)',
  JSON.stringify(Object.fromEntries(Object.entries(s3[9301]).sort())) === JSON.stringify({ '?:L': 1, 'L-ana:M': 2, 'L-ana:S': 2, 'L-dep:S': 1 }) && toplam(s3)[9301] === 6 && esit({ 9302: s3[9302], 9303: s3[9303] }, { 9302: s0[9302], 9303: s0[9303] }), s3[9301]);
T('P3 üç cihazın yerel kırık stoğu sunucuyla aynı', esit(await yerelKirik(A), await yerelKirik(B)) && esit(await yerelKirik(A), await yerelKirik(M)));
// ---------- P4 iki yönetici aynı parçayı aynı anda iki ayrı lokasyona aktarmaya çalışır ----------
await agKes(A); await agKes(B);
await A.p.evaluate(() => kirikGecisUygula(9302, 0, { 'L-ana': { S: 4 } })); await B.p.evaluate(() => kirikGecisUygula(9302, 0, { 'L-2': { S: 4 } }));
await agAc(A); await sakin(A); await agAc(B); await sakin(A, B, M); await bekle(2000);
const s4 = await sunucuKirik(), dB = await durum(B);
T('P4 iki yönetici çevrimdışıyken aynı 4 parçayı iki ayrı lokasyona aktardı: önce bağlananınki geçti (Ana Mağaza 4), öteki REDDEDİLDİ (bilinmeyen kova eksiye düşemez) — çift stok yok, toplam 4',
  JSON.stringify(s4[9302]) === JSON.stringify({ 'L-ana:S': 4 }) && toplam(s4)[9302] === 4 && dB.r === 1, { s4: s4[9302], dB });
T('P4 reddedilen cihaz buluttaki değere döndü (yerelde de İkinci Mağaza\'da parça yok)', esit(await yerelKirik(B), await yerelKirik(A)), { B: (await yerelKirik(B))[9302] });
await B.p.evaluate(() => { _b2.m.durum().kuyruk.filter(x => x.durum === 'reddedildi').forEach(x => _b2.m.vazgec(x.id)); });
// ---------- P5 kalanlar tamamlanır; rapor boşalır ----------
await A.p.evaluate(() => { kirikGecisUygula(9301, 0, { 'L-2': { L: 1 } }); kirikGecisUygula(9303, 0, { 'L-2': { M: 3 }, 'L-dep': { M: 2, XL: 2 } }); }); await sakin(A, B, M); await bekle(1000);
const s5 = await sunucuKirik(); await A.p.evaluate(() => kirikGecisEkrani()); const ek5 = await A.p.evaluate(() => document.getElementById('ov').innerText);
T('P5 bütün kalemler sayılıp aktarıldı: bilinmeyen kovada parça kalmadı, rapor "kalmadı" diyor; ürün başına toplam eski veriyle AYNI (6, 4, 7)',
  ESKI.every(e => !Object.keys(s5[e.id]).some(k => k.startsWith('?:'))) && JSON.stringify(toplam(s5)) === JSON.stringify(ESKI_TOPLAM) && /kalmadı/.test(ek5), { s5, ek5: ek5.slice(0, 120) });
// ---------- P6 ESKİ veriyle açılan cihaz katılır: stoğu ikinci kez yüklemez ----------
const n6 = await say('islemler');
const C = await uygulama('admin2', { db: veri(), no: 44 }); await sakin(A, C); await bekle(2000);
const s6 = await sunucuKirik();
T('P6 eski lokasyonsuz veriyle açılan üçüncü cihaz KATILDI (yüklemedi): sunucu stoğu değişmedi, cihaz sunucudaki lokasyonlu stoğu gördü, bilinmeyen yok',
  C.r.mod === 'katil' && esit(s6, s5) && esit(await yerelKirik(C), await yerelKirik(A)) && await C.p.evaluate(() => kirikGecisListe().length) === 0, { mod: C.r.mod, s6eq: esit(s6, s5), islem: await say('islemler') - n6 });
await kapat(A, B, M, C);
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
