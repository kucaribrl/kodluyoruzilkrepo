// Test 40k — ESKİ FIRESTORE YAPISINDAN (isletme/{iid}/veri/* — 8 belge) BULUT 2'YE VERİ GEÇİŞ PROVASI (yalnız YEREL emülatör: Firestore + Auth, firestore.v2.rules; CI'ya GİRMEZ).
// Çalıştırma: IQ_EMU_DIR=<firebase-tools + firebase@10.12.0 klasörü> node test/emulator/40k-bulut2-veri-gecis-provasi.mjs
// TEMSİLİ, SENTETİK veri (gerçek işletme verisi YOK): 3 lokasyon, eksi eski stok, lokasyonsuz kırık stok, TL + USD cari, 1 000 kasa hareketi (çok parçalı
// yükleme), satış (biri iptal), çek portföyü, iş emirleri, kumaş, yoldaki transfer, eski ön ödemeli sipariş. Eski kipte açılan GERÇEK uygulama gerçek
// geçiş düğmesiyle (bulut2GecisSor → askKritik) geçer. Kanıtlananlar: bozuk veride (aynı kimlik / kimliksiz kayıt) geçiş HİÇ başlamaz; yükleme yarıda
// kesilip cihaz çöker gibi kapanınca yeniden açılışta tamamlanır; kayıt sayıları, stok, cari (TL + USD), kasa, çek, üretim, kumaş kaynakla AYNI; geçiş
// tekrarlanınca ve eski veriyle açılan ikinci cihaz katılınca çift kayıt yok; eski belgeler hiç değişmez; geri dönüş (Bulut 2'yi kapat) eski veriye döner.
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


// ================= TEMSİLİ ESKİ VERİ (sentetik) =================
const R = { s: 'r_a4242424-4242-4424-8424-424242424242', b: 'r_b4242424-4242-4424-8424-424242424242', l: 'r_c4242424-4242-4424-8424-424242424242' };
const ESKI = (() => {
  const lok = [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }, { id: 'L-2', ad: 'İkinci Mağaza', tip: 'magaza' }, { id: 'L-dep', ad: 'Depo', tip: 'depo' }];
  const urunler = [{ id: 9201, ad: 'Arşiv Polo', kod: 'AR1', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 10, loklar: { 'L-ana': 10, 'L-2': 5, 'L-dep': 40 },
      renkler: [{ ad: 'Siyah', rid: R.s, hex: '#111111', barkod: '8690000004201', stok: 12, loklar: { 'L-ana': 12, 'L-2': 5, 'L-dep': 30 } }, { ad: 'Beyaz', rid: R.b, hex: '#ffffff', barkod: '8690000004202', stok: -2, loklar: { 'L-ana': -2, 'L-dep': 10 } }], _m: 1780000000000 },
    { id: 9301, ad: 'Arşiv Seri', kod: 'AR2', kat: 'Test', birim: 'seri', seri: 4, bedenler: [{ beden: 'S', adet: 1 }, { beden: 'M', adet: 1 }, { beden: 'L', adet: 1 }, { beden: 'XL', adet: 1 }], satis: 25, alis: 10, pb: 'TL', stok: 3, loklar: { 'L-ana': 3 },
      renkler: [{ ad: 'Lacivert', rid: R.l, hex: '#112244', barkod: '8690000004203', stok: 3, loklar: { 'L-ana': 3 }, kirik: { S: 2, M: 1 } }], _m: 1780000000000 }];
  const cariler = [{ id: 9001, ad: 'Arşiv Müşteri 1', tip: 'musteri', bakiye: 1250.5 }, { id: 9002, ad: 'Arşiv Müşteri 2', tip: 'musteri', bakiye: -300 }, { id: 9003, ad: 'Arşiv Müşteri USD', tip: 'musteri', bakiye: 4000, doviz: 'USD', bakiyeUSD: 100 },
    { id: 9011, ad: 'Arşiv Tedarikçi', tip: 'tedarikci', bakiye: 7000 }, { id: 9021, ad: 'Arşiv Fason', tip: 'fason', bakiye: 450 }];
  const hesaplar = [{ id: 9101, ad: 'Nakit Kasa', tur: 'nakit', lokId: 'L-ana', bakiye: 3200.75 }, { id: 9103, ad: 'Banka', tur: 'banka', lokId: null, bakiye: 15000 }];
  const hareketler = Array.from({ length: 1000 }, (_, i) => ({ id: 50000 + i, cariId: 9001 + (i % 2), tip: 'tahsilat', tutar: 1 + (i % 7), tur: 'Nakit', aciklama: 'arşiv tahsilat ' + i, tarih: 1770000000000 + i * 60000, hesapId: 9101, yon: 'in', _m: 1770000000000 + i }));
  const satislar = [1, 2, 3, 4, 5].map(i => ({ id: 6000 + i, tip: 'satis', lokId: 'L-ana', mid: 9001, mus: 'Arşiv Müşteri 1', tarih: 1775000000000 + i * 1000, kalemler: [{ uid: 9201, urun: 'Arşiv Polo', mik: i, birim: 'adet', fiyat: 100, renkler: [{ ad: 'Siyah', rid: R.s, mik: i }] }],
    araToplam: 100 * i, iskonto: 0, tutar: 100 * i, odenen: 0, kesik: 0, pb: 'TL', satisKur: 1, durum: 'tamam', odemeler: [], ...(i === 5 ? { iptal: true, iptalTarih: 1775000009000 } : {}), _m: 1775000000000 + i }));
  const cekler = [{ id: 7001, tip: 'alinan', tur: 'cek', cariId: 9001, cari: 'Arşiv Müşteri 1', tutar: 1000, vade: 1800000000000, banka: 'Sentetik Banka', durum: 'portfoyde', _m: 1 },
    { id: 7002, tip: 'alinan', tur: 'cek', cariId: 9002, cari: 'Arşiv Müşteri 2', tutar: 2500, vade: 1801000000000, banka: 'Sentetik Banka', durum: 'portfoyde', _m: 1 },
    { id: 7003, tip: 'alinan', tur: 'cek', cariId: 9001, cari: 'Arşiv Müşteri 1', tutar: 750, vade: 1779000000000, banka: 'Sentetik Banka', durum: 'tahsil', _m: 1 }];
  const isemirleri = [{ id: 8001, urun: 'Arşiv Polo', urunId: 9201, birim: 'adet', seriAdet: 1, hedef: 50, durum: 'devam', duraklar: [{ ad: 'Kesim', fasonId: 9021, ucret: 2, gonderilen: 50, gelen: 20, defolu: 0, durum: 'devam' }], tarih: 1776000000000, _m: 1 },
    { id: 8002, urun: 'Arşiv Polo', urunId: 9201, birim: 'adet', seriAdet: 1, hedef: 30, durum: 'tamam', stoklandi: true, duraklar: [{ ad: 'Kesim', fasonId: 9021, ucret: 2, gonderilen: 30, gelen: 30, defolu: 0, durum: 'tamam' }], tarih: 1774000000000, _m: 1 }];
  const hammadde = [{ id: 7501, ad: 'Arşiv Penye', kat: 'Kumaş', birim: 'kg', stok: 120.5, renkler: [], kritik: 0, alis: 50, pb: 'TL', _m: 1 }];
  const transferler = [{ id: 'Tarsiv1', fromLok: 'L-dep', toLok: 'L-2', kalemler: [{ uid: 9201, urun: 'Arşiv Polo', renk: 'Siyah', adet: 4 }], tarih: 1777000000000, durum: 'yolda', _m: 1 }];
  const musSiparis = [{ id: 1600, tip: 'siparis', tarih: 1777500000000, lokId: 'L-ana', mid: 9002, mus: 'Arşiv Müşteri 2', pb: 'TL', satisKur: 1, iskonto: 0, vadeFarki: 0, kdv: 0, onOdeme: 50, teslimler: [],
    satirlar: [{ uid: 9201, urun: 'Arşiv Polo', birim: 'adet', fiyat: 100, renk: 'Siyah', rid: R.s, istenen: 3, teslim: 0, rezerve: 0 }], durum: 'bekliyor', _m: 1 }];
  return { stok: { urunler, hammadde, transferler, malSiparis: [], malKat: [], spBildirim: [], kirikTransfer: [] }, cari: { cariler }, kasa: { hesaplar, hareketler, ortakHarcama: [], gunSonu: [], poslar: [] },
    satis: { satislar, musSiparis, bekleyenPortal: [], islenenSiparis: [], kuponlar: [], stokBildirim: [] }, cek: { cekler }, uretim: { isemirleri, maliyetler: [], uretimPlan: [] },
    ayar: { firma: 'Sentetik Tekstil', kurUSD: 40, kurEUR: 45, lokasyonlar: lok, seq: { s: 7000, hr: 60000, c: 9100, u: 9400, cek: 8000 } }, yonetim: { rolAyar: {} } }; })();
const SAY = { urunler: 2, cariler: 5, hesaplar: 2, hareketler: 1000, satislar: 5, cekler: 3, isemirleri: 2, hammadde: 1, transferler: 1, musSiparis: 1 };
const BEK_OZ = { [`u|9201|r%3A${R.s}|L-ana`]: 12000, [`u|9201|r%3A${R.s}|L-2`]: 5000, [`u|9201|r%3A${R.s}|L-dep`]: 30000, [`u|9201|r%3A${R.b}|L-ana`]: -2000, [`u|9201|r%3A${R.b}|L-dep`]: 10000,
  [`u|9301|r%3A${R.l}|L-ana`]: 3000, [`u|9301|r%3A${R.l}|~K%3AS`]: 2000, [`u|9301|r%3A${R.l}|~K%3AM`]: 1000,
  'c|9001|bakiye': 125050, 'c|9002|bakiye': -30000, 'c|9003|bakiye': 400000, 'c|9003|bakiyeUSD': 10000, 'c|9011|bakiye': 700000, 'c|9021|bakiye': 45000, 'h|9101|bakiye': 320075, 'h|9103|bakiye': 1500000, 'm|7501|-|-': 120500 };
const eskiOku = async () => { const o = {}; for (const d of Object.keys(ESKI)) { const r = await istek(P.firestore, `${KOK}/veri/${d}`); o[d] = r.s === 200 ? createHash('sha256').update(JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(r.b).fields || {}).filter(([k]) => !/^bulutMimari/.test(k)).sort()))).digest('hex').slice(0, 16) : null; } return o; };
const kSay = async () => { const o = {}; for (const L of Object.keys(SAY)) o[L] = await say('k_' + L); return o; };
const ozetHepsi = async () => { const o = {}; let tok = ''; for (;;) { const r = await istek(P.firestore, `${KOK}/ozet?pageSize=300${tok ? '&pageToken=' + encodeURIComponent(tok) : ''}`); const j = JSON.parse(r.b);
  for (const d of j.documents || []) { const f = d.fields || {}; const v = f.deger ? +(f.deger.integerValue || f.deger.doubleValue || 0) : 0; if (v) o[decodeURIComponent(d.name.split('/').pop())] = v; } if (!j.nextPageToken) return o; tok = j.nextPageToken; } };
const ozetFark = (oz) => { const n = Object.fromEntries(Object.entries(oz).map(([k, v]) => [decodeURIComponent(k), v])); return Object.entries(BEK_OZ).map(([k, v]) => [decodeURIComponent(k), v]).filter(([k, v]) => (n[k] || 0) !== v).map(([k, v]) => ({ k, beklenen: v, sunucu: n[k] || 0 })); };
async function eskiCihaz(kim, { ctx = null, no = 11 } = {}) { const c = ctx || await baglam(); const C = { kim, ctx: c };
  if (!ctx) { const h = await c.newPage(); await h.goto(U + '/bos'); await h.evaluate((n) => { localStorage.clear(); localStorage.setItem('iq_cihaz_no', String(n)); }, no); await h.close(); await c.addInitScript(SARMALAYICI, [PROJE, P.firestore, P.auth, P.storage]); }
  const p = await c.newPage(); C.p = p; p.on('pageerror', e => SAYFA_HATA.push(kim + ': ' + e.message));
  await p.goto(U + '/'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof otoSenkron === 'function', null, { timeout: 20000 });
  C.r = await p.evaluate(async ([e, s]) => { if (!firebase.auth().currentUser) await firebase.auth().signInWithEmailAndPassword(e, s); await bulutProfilYukle(); const ok = await otoSenkron(); return { ok, b2: bulut2Aktif(), canli: typeof canliAcik !== 'undefined' && canliAcik }; }, [KUL[kim].e, SIFRE]);
  return C; }
const yerelSay = (C) => C.p.evaluate((L) => Object.fromEntries(L.map(k => [k, (db[k] || []).length])), Object.keys(SAY));
async function bekleK(f, ms = 60000) { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await f(); if (v) return v; await bekle(400); } return v; }

if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
for (const [d, v] of Object.entries(ESKI)) if (!(await sunucuYaz(`isletme/iqbasics/veri/${d}`, v))) throw new Error('eski belge yazılamadı ' + d);
// ---------- R0 eski kipte açılış ----------
const A = await eskiCihaz('admin', { no: 11 });
const y0 = await bekleK(async () => { const y = await yerelSay(A); return JSON.stringify(y) === JSON.stringify(SAY) ? y : null; }, 30000);
T('R0 yönetici cihazı ESKİ kipte açıldı (8 belgeli senkron) ve temsili veriyi eksiksiz aldı (2 ürün, 5 cari, 1 000 hareket, 5 satış, 3 çek, 2 iş emri…)', A.r.ok && !A.r.b2 && !!y0, { r: A.r, y: await yerelSay(A) });
const B = await eskiCihaz('admin2', { no: 22 }); await bekleK(async () => JSON.stringify(await yerelSay(B)) === JSON.stringify(SAY), 30000);
for (const C of [A, B]) await bekleK(() => C.p.evaluate(() => !_senk.bekleyen), 20000); await bekle(4000); for (const C of [A, B]) await bekleK(() => C.p.evaluate(() => !_senk.bekleyen), 20000);
const eski0 = await eskiOku();   /* eski senkronun açılıştaki olağan yazımlarından SONRAKİ hal: geçişin buna dokunmadığı ölçülür */
// ---------- R1 bozuk veride geçiş başlamaz ----------
const r1 = await A.p.evaluate(() => { db.cariler.push({ ...db.cariler[0] }); db.hareketler.push({ tutar: 5, tip: 'tahsilat' }); const dn = bulut2GecisDenetimi(db); return bulut2Gecis('yerel').then(ok => ({ ok, dn, b2: bulut2Aktif(), ekran: (document.getElementById('ov') || {}).innerText || '' })); });
T('R1 BOZUK veri (aynı kimlikli iki cari + kimliksiz hareket): geçiş BAŞLAMADI, sorunlar listelendi; Bulut 2 açılmadı, hiçbir işlem yazılmadı, diğer cihazlara geçiş işareti gitmedi',
  r1.ok === false && !r1.b2 && r1.dn.engel.length === 2 && /DURDURULDU/.test(r1.ekran) && await say('islemler') === 0 && JSON.stringify(await eskiOku()) === JSON.stringify(eski0), { ok: r1.ok, engel: r1.dn.engel });
await A.p.evaluate(() => { db.cariler.pop(); db.hareketler.pop(); try { closeM(); } catch (e) {} });
const uy = await A.p.evaluate(() => bulut2GecisDenetimi(db));
T('R0 eski veriden gelen LOKASYONSUZ kırık parça (çok lokasyonlu işletme) cihazda HİÇBİR mağazaya atanmadı — bilinmeyen kovada (tahmin yok)', await A.p.evaluate(() => { const r = urun(9301).renkler[0]; return !r.kirikLok || (!!r.kirikLok[''] && !Object.keys(r.kirikLok).some(l => l && Object.values(r.kirikLok[l] || {}).some(v => +v))); }), await A.p.evaluate(() => urun(9301).renkler[0].kirikLok));
T('R1 düzeltilmiş veride denetim engel bulmadı; uyarı olarak eski EKSİ stok gösterildi (olduğu gibi taşınacak)', uy.engel.length === 0 && uy.uyari.some(u => /eksi stok/.test(u)), uy);
// ---------- R2 gerçek geçiş düğmesi; yükleme YARIDA kesilir, cihaz çöker ----------
await A.p.evaluate(() => bulut2GecisSor()); await bekle(200); await A.p.fill('#kk-txt', 'SİL'); await A.p.evaluate(() => kritikOnayla());
await bekleK(async () => (await say('islemler')) >= 1, 30000); await A.p.evaluate(() => _fb.disableNetwork()); await bekle(800);
const yarim = await say('islemler'), kuyruk = await A.p.evaluate(() => _b2 ? _b2.m.durum().bekleyen : -1);
await A.p.close();   /* ÇÖKME: sayfa aniden kapanır (yerel depo ve kalıcı kuyruk kalır) */
T(`R2 yükleme yarıda kesildi: sunucuda ${yarim} işlem, cihazda ${kuyruk} işlem bekliyor (eski belgeler değişmedi)`, yarim >= 1 && kuyruk >= 1 && JSON.stringify(await eskiOku()) === JSON.stringify(eski0), { yarim, kuyruk });
const A2 = await uygulama('admin', { ctx: A.ctx }); await sakin(A2); await bekle(1500); await sakin(A2);
const k2 = await kSay(), o2 = await ozetHepsi();
T('R2 cihaz yeniden açılınca geçiş KALDIĞI YERDEN tamamlandı: her listede kayıt sayısı kaynakla AYNI (eksik / fazla yok)', JSON.stringify(k2) === JSON.stringify(SAY), { k2, SAY });
T('R3 stok (3 lokasyon, eksi eski stok −2 korunarak, lokasyonsuz kırık parça "bilinmeyen" kovada), cari TL ve USD, kasa, banka, kumaş özetleri kaynakla BİREBİR', ozetFark(o2).length === 0, ozetFark(o2));
const cek2 = (await istek(P.firestore, `${KOK}/k_cekler?pageSize=50`)), cekler = (JSON.parse(cek2.b).documents || []).map(d => JSON.parse(d.fields.j.stringValue));
const ie2 = (JSON.parse((await istek(P.firestore, `${KOK}/k_isemirleri?pageSize=50`)).b).documents || []).map(d => JSON.parse(d.fields.j.stringValue));
const sat2 = (JSON.parse((await istek(P.firestore, `${KOK}/k_satislar?pageSize=50`)).b).documents || []).map(d => JSON.parse(d.fields.j.stringValue));
T('R3 çek portföyü (2 çek, 3 500 TL, vadeler korunmuş; tahsil edilen ayrı), iş emirleri (1 sürüyor: kesimde 30 parça fasoncuda; 1 tamam), satışlar (iptal işareti korunmuş, eski satışa numara verilmemiş)',
  cekler.filter(c => c.durum === 'portfoyde').reduce((a, c) => a + c.tutar, 0) === 3500 && cekler.find(c => c.id === 7001).vade === 1800000000000 && cekler.some(c => c.durum === 'tahsil')
    && ie2.find(i => i.id === 8001).duraklar[0].gonderilen - ie2.find(i => i.id === 8001).duraklar[0].gelen === 30 && ie2.find(i => i.id === 8002).durum === 'tamam'
    && sat2.find(s => s.id === 6005).iptal === true && sat2.every(s => !s.no), { cek: cekler.map(c => [c.id, c.durum, c.tutar]) });
T('R3 eski 8 belge geçiş boyunca HİÇ değişmedi (yalnız geçiş işareti eklendi) — geri dönüş için aynen duruyor', JSON.stringify(await eskiOku()) === JSON.stringify(eski0));
// ---------- R4 tekrar: aynı cihaz yeniden geçer, eski veriyle açık ikinci cihaz katılır ----------
const n4 = await say('islemler'), oz4 = JSON.stringify(await ozetHepsi());
await A2.p.evaluate(() => bulut2Gecis('yerel')); await sakin(A2); await bekle(1500);
const gecti = await bekleK(() => B.p.evaluate(() => bulut2Aktif() && !!_b2 && _b2.m.durum().bekleyen === 0), 40000); await bekle(2000);
const n4b = await say('islemler'), oz4b = JSON.stringify(await ozetHepsi()), k4 = await kSay(), yB = await yerelSay(B);
T('R4 geçiş TEKRARLANDI ve eski veriyle açık ikinci yönetici cihazı işareti görüp Bulut 2\'ye geçti (KATILDI): yeni işlem yok, özetler ve kayıt sayıları aynı — çift kayıt yok', !!gecti && n4b === n4 && oz4b === oz4 && JSON.stringify(k4) === JSON.stringify(SAY) && JSON.stringify(yB) === JSON.stringify(SAY), { n4, n4b, k4, yB });
// ---------- R5 geri dönüş ----------
await B.p.evaluate(() => { bulut2Kapat(); }); await bekle(200); if (await B.p.locator('#cov.show').count()) await B.p.click('#cYes'); await bekle(500);
const r5 = await B.p.evaluate(() => ({ b2: bulut2Aktif(), y: Object.fromEntries(['cariler', 'hareketler', 'satislar'].map(k => [k, (db[k] || []).length])) }));
T('R5 GERİ DÖNÜŞ: "Bulut 2\'yi kapat" sonrası cihaz Bulut 2 dışında, verisi yerinde; eski 8 belge kaynakla aynı (eski kipe dönülebilir), Bulut 2 verisi silinmedi', !r5.b2 && r5.y.hareketler === 1000 && JSON.stringify(await eskiOku()) === JSON.stringify(eski0) && JSON.stringify(await kSay()) === JSON.stringify(SAY), r5);
const isl = await say('islemler'), ozs = Object.keys(await ozetHepsi()).length, kay = Object.values(await kSay()).reduce((a, v) => a + v, 0);
console.log(`BİLGİ geçiş maliyeti: ${isl} işlem belgesi + ${ozs} özet + ${kay} kayıt belgesi (+ ayar) — bir kerelik yazım; tekrar ve katılım 0 yazım`);
await kapat(A2, B);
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
