// Test 40f — BULUT 2 · GERÇEK UYGULAMA (index.html DEĞİŞMEDEN) + gerçek Firestore SDK + firestore.v2.rules (yalnız YEREL emülatör; CI'ya GİRMEZ).
// Çalıştırma: IQ_EMU_DIR=<firebase-tools + firebase@10.12.0 klasörü> node test/emulator/40f-bulut2-uygulama.mjs   (IQ_TEKRAR=5 varsayılan)
// Uygulama 39d'deki sarmalayıcıyla emülatöre yönlendirilir (gerçek yapılandırma SDK'ya HİÇ verilmez); sentetik veri, sahte hesaplar.
// İşlemler GERÇEK ekran fonksiyonlarıyla: tahsilat = formOdeme + kaydetOdeme (kesikli dahil) · transfer = transferForm + transferKaydet + transferTeslim.
// Kapsam: uygulamanın açılış yolu (giriş → bulutProfilYukle → otoSenkron → Bulut 2) · mağaza rolünün GERÇEK tahsilatının sunucu para kuralını
// (kasa = cari düşüşü − kesik, kuruşu kuruşuna) geçmesi · mağazanın kuralı çiğneyen değişikliğinin reddedilip görünmesi ve cihazın buluttaki
// değere dönmesi · S2e (gerçek SDK çevrimdışı kuyruğu) · aynı transferin iki cihazda teslimi · eski 8 belgeye HİÇ yazılmaması.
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

// ================= F1 mağaza rolü: gerçek tahsilat formu sunucu para kuralından geçer =================
if (secili('F1')) await tekrarla('F1', 'yönetici yükler, MAĞAZA katılır ve GERÇEK formla tahsilat (düz + kesikli) yapar; sunucu para kuralı kabul eder', N, async () => {
  const { A, B: M } = await kur('magaza');
  const kat = [A.r.mod, M.r.mod, M.r.rol].join();
  await tahsilat(M, 9001, 50); await sakin(M); await tahsilat(M, 9002, 40.25, 9.75); await sakin(M, A); await bekle(800);
  const s = [await ozetOku('c|9001|bakiye'), await ozetOku('c|9002|bakiye'), await ozetOku('c|9002|kesikToplam'), await ozetOku('h|9101|bakiye')];
  const dm = await durum(M), a = await bakiye(A), eski = [await A.p.evaluate(() => window.__eskiYazim), await M.p.evaluate(() => window.__eskiYazim)];
  await kapat(A, M);
  return { ok: kat === 'yukle,katil,magaza' && s.join() === '45000,25000,975,109025' && dm.r === 0 && dm.h === 0 && a === '450,250|1090.25|2' && eski.join() === '0,0', not: JSON.stringify({ kat, s, dm, a, eski }) }; });

// ================= F2 mağazanın kuralı çiğneyen değişikliği reddedilir, görünür, cihaz buluttaki değere döner =================
if (secili('F2')) { const { A, B: M } = await kur('magaza');
  await M.p.evaluate(() => { db.cariler.find(x => x.id === 9001).bakiye -= 100; save(); });   // kasasız borç düşürme — mağazaya YASAK
  let d = null; for (let i = 0; i < 80 && !(d && d.r); i++) { await bekle(150); d = await durum(M); }
  await bekle(1500);
  const g = await M.p.evaluate(() => ({ rozet: (document.getElementById('b2-rozet') || {}).textContent, c: db.cariler.find(x => x.id === 9001).bakiye }));
  T('F2 mağazanın kasasız borç düşürmesi SUNUCUDA reddedildi; rozet "GÖNDERİLEMEDİ"; bulut 500 kaldı; cihaz buluttaki değere döndü', d && d.r === 1 && /GÖNDERİLEMEDİ/.test(g.rozet) && await ozetOku('c|9001|bakiye') === 50000 && g.c === 500, { d, g });
  await kapat(A, M); }

// ================= F3 S2e — gerçek SDK çevrimdışı kuyruğu, iki yönetici cihazı =================
if (secili('F3')) await tekrarla('F3', 'S2e: B çevrimdışıyken A 9001\'den 100, B 9002\'den 50 tahsil eder (gerçek form); B bağlanır', N, async () => {
  const { A, B } = await kur('admin2'); await agKes(B);
  await tahsilat(A, 9001, 100); await sakin(A); await tahsilat(B, 9002, 50); await agAc(B); await sakin(A, B); await bekle(1500);
  const s = [await ozetOku('c|9001|bakiye'), await ozetOku('c|9002|bakiye'), await ozetOku('h|9101|bakiye')]; const a = await bakiye(A), b = await bakiye(B);
  const eski = [await A.p.evaluate(() => window.__eskiYazim), await B.p.evaluate(() => window.__eskiYazim)]; await kapat(A, B);
  return { ok: s.join() === '40000,25000,115000' && a === '400,250|1150|2' && b === a && eski.join() === '0,0', not: JSON.stringify({ s, a, b, eski }) }; });

// ================= F4 aynı transferin iki cihazda teslimi =================
if (secili('F4')) await tekrarla('F4', 'transfer (gerçek form) iki cihazda çevrimdışı teslim alınır → hedef stok BİR kez artar', Math.max(2, Math.ceil(N / 2)), async () => {
  const { A, B } = await kur('admin2');
  await A.p.evaluate(() => { transferForm(); trSatirEkle(9201, 'Sentetik Ürün', 'Siyah', 2); $('tr-from').value = 'L-ana'; $('tr-to').value = 'L-dep'; transferKaydet(); }); await sakin(A, B); await bekle(1000);
  const tid = await B.p.evaluate(() => (db.transferler[0] || {}).id); await agKes(A); await agKes(B);
  await A.p.evaluate((id) => transferTeslim(id), tid); await B.p.evaluate((id) => transferTeslim(id), tid);
  await agAc(A); await sakin(A); await agAc(B); await sakin(A, B); await bekle(2000);
  const s = [await ozetOku(RK + 'L-ana'), await ozetOku(RK + 'L-dep'), await A.p.evaluate(() => db.urunler[0].renkler[0].loklar['L-dep']), await B.p.evaluate(() => db.urunler[0].renkler[0].loklar['L-dep'])];
  const dB = await durum(B); await kapat(A, B);
  return { ok: !!tid && s.join() === '8000,2000,2,2' && dB.b === 0, not: JSON.stringify({ tid, s, dB }) }; });

// ================= F5 fason takipçi GERÇEK uygulamada üretim adımları (kurallar en az yetki) =================
if (secili('F5')) { globalThis.__fasonVeri = true; const { A, B: F } = await kur('fason'); globalThis.__fasonVeri = false;
  await A.p.evaluate(() => { const k = db.hammadde.find(h => h.id === 7001); k.stok = 75; db.isemirleri.push({ id: 7101, urun: 'Sentetik Ürün', kod: 'SNT40', urunId: 9201, birim: 'adet', seriAdet: 1, hedef: 10, renkDagilim: [{ ad: 'Siyah', adet: 10 }], kumasId: 7001, kumasTukToplam: 25,
    duraklar: [{ ad: 'Kesim', fasonId: 9005, ucret: 2, gonderilen: 10, gonderilenRenk: { Siyah: 10 }, gelen: 0, defolu: 0, durum: 'devam', borclandi: false }], malzeme: [], durum: 'devam', tarih: Date.now() }); b2Etiket({ tur: 'uretim', aciklama: 'iş emri' }); save(); }); await sakin(A, F); await bekle(1500);
  const gor = await F.p.evaluate(() => ({ ie: db.isemirleri.some(i => i.id === 7101), cariler: db.cariler.map(c => c.tip).join(), ham: (db.hammadde[0] || {}).stok, satis: db.satislar.length, kasa: db.hesaplar.length, rol: canliRol(), h: _b2.m.durum().dinleyiciHatalari }));
  T('F5 fason takipçi iş emrini ve kumaşı görüyor; YALNIZ fason cariyi görüyor; kasa/satış görmüyor; dinleyici hatası yok', gor.ie && gor.cariler === 'fason' && gor.ham === 75 && gor.kasa === 0 && gor.rol === 'fasontakip' && Object.keys(gor.h).length === 0, gor);
  await F.p.evaluate(() => { durakTeslimAl(7101, 0); $('t-adet').value = '10'; durakTeslimKaydet(7101, 0); try { closeM(); } catch (e) { /* kapalı */ } }); await sakin(F, A); await bekle(1500);
  const d1 = await durum(F);
  T('F5 fason takipçinin GERÇEK durak teslimi kurallardan geçti: fason borcu 2 × 10 = 20 TL (sunucu), reddedilen yok', await ozetOku('c|9005|bakiye') === 2000 && d1.r === 0 && d1.h === 0, { d1, c: await ozetOku('c|9005|bakiye') });
  await F.p.evaluate(() => { isEmriTamamlaGoster(7101); document.querySelectorAll('#mB .syrow input[id^="ta-"]').forEach(el => { el.value = el.getAttribute('data-ad') === 'Siyah' ? '10' : '0'; }); if ($('ta-lok')) $('ta-lok').value = 'L-dep'; isEmriStokla(7101); try { closeM(); } catch (e) { /* kapalı */ } });
  await sakin(F, A); await bekle(1500); const d2 = await durum(F);
  T('F5 fason takipçi mamulü KENDİ deposuna (L-dep) girdi: 0 + 10 = 10 (sunucu); yönetici cihazında da 10', await ozetOku(RK + 'L-dep') === 10000 && d2.r === 0 && await A.p.evaluate(() => db.urunler[0].renkler[0].loklar['L-dep']) === 10, { d2, s: await ozetOku(RK + 'L-dep') });
  await F.p.evaluate(() => { db.cariler[0].bakiye += 999; b2Etiket({ tur: 'uretim', aciklama: 'yetkisiz deneme' }); save(); }); let d3 = null; for (let i = 0; i < 40 && !(d3 && d3.r); i++) { await bekle(200); d3 = await durum(F); }
  T('F5 fason takipçinin İŞ EMRİSİZ fason borcu yazma girişimi (üretim türüyle bile) REDDEDİLDİ ve görünür; bulut 20 TL kaldı', d3 && d3.r >= 1 && await ozetOku('c|9005|bakiye') === 2000, d3);
  const yeniCari = await F.p.evaluate(() => { db.cariler.push({ id: 9009, ad: 'sahte', tip: 'musteri', bakiye: 0 }); save(); return _b2.m.durum().kuyruk.filter(x => x.kayit > 0 && /9009/.test(x.aciklama || '')).length; }); await bekle(800);
  const sunucudaYok = (await istek(P.firestore, `${KOK}/k_cariler/9009`)).s === 404;
  T('F5 fason takipçinin yeni müşteri kaydı buluta HİÇ gönderilmez (rol süzgeci) ve sunucuda yok', sunucudaYok, { yeniCari, sunucudaYok });
  await kapat(A, F); }

// ================= F6 büyük fotoğraf: stok etkisi gider, fotoğraf Storage'a taşınır, kayıt küçülüp gider =================
if (secili('F6')) { const { A, B } = await kur('admin2');
  const st0 = await ozetOku(RK + 'L-ana');
  await A.p.evaluate(() => { const u = db.urunler[0]; u.foto = 'data:image/jpeg;base64,' + 'A'.repeat(1200000); u.renkler[0].stok -= 2; save(); });   /* aktif lokasyonun stoğu .stok'ta (save() loklar'a yansıtır) */
  let son = null; for (let i = 0; i < 120; i++) { await bekle(250); son = await A.p.evaluate(() => ({ buyuk: Object.keys(_b2.m.durum().buyukKayit || {}).length, foto: (db.urunler[0].foto || '').slice(0, 40), bek: _b2.m.durum().bekleyen }));
    if (!son.buyuk && !/^data:/.test(son.foto) && !son.bek) break; }
  if (son && son.buyuk) console.log('TANI F6 yükleme denemesi: ' + await A.p.evaluate(async () => { try { return 'tamam ' + (await fotoStorageYukle('data:image/png;base64,iVBORw0KGgo=')).slice(0, 80); } catch (e) { return 'HATA ' + (e.code || '') + ' ' + String(e.message || e).slice(0, 200) + ' tur=' + fotoDepoTur(); } }));
  await sakin(A, B); await bekle(1500);
  const kayit = await istek(P.firestore, `${KOK}/k_urunler/9201`); const j = JSON.parse(kayit.b).fields.j.stringValue;
  /* Storage'daki nesne: kayıttaki indirme bağlantısı emülatörden açılır (boyut = yüklenen fotoğrafın çözülmüş hali) */
  let nesneler = 0; try { const url = JSON.parse(j).foto; const u = new URL(url); const r = await istek(+u.port, u.pathname + u.search, 'GET', null, null); nesneler = r.s === 200 && r.b.length > 800000 ? 1 : 0; } catch (e) { nesneler = 0; }
  T('F6 1,2 MB gömülü fotoğraflı üründe stok farkı HEMEN gitti (10 − 2 = 8)', st0 === 10000 && await ozetOku(RK + 'L-ana') === 8000, { st0, s: await ozetOku(RK + 'L-ana') });
  T('F6 fotoğraf kendiliğinden Firebase Storage\'a (emülatör) taşındı; ürün kaydı küçülüp buluta gitti; bekleyen büyük kayıt kalmadı', nesneler >= 1 && j.length < 20000 && /appspot\.com|127\.0\.0\.1/.test(j) && !/data:image/.test(j) && son && !son.buyuk, { nesneler, uzunluk: j.length, son });
  T('F6 ikinci cihaz ürünü fotoğraf BAĞLANTISIYLA aldı', await B.p.evaluate(() => /^https?:/.test(db.urunler[0].foto || '')));
  await kapat(A, B); }

// ================= F7 GÜVENİLİR SUNUCU KİPİ, işlev YAYINLANMAMIŞ (v187): işlem engellenir ama kaybolmaz; doğrudan / eski yola düşülmez =================
if (secili('F7')) { const { A, B } = await kur('admin2');
  const yok = U + '/islemUygula-yayinlanmamis';   /* sayfa sunucusu 404 döner = işlev yayınlanmamış */
  const n0 = await say('islemler'), c0 = await ozetOku('c|9001|bakiye');
  if (!(await sunucuYaz('isletme/iqbasics', { sunucuZorunlu: true }))) throw new Error('bayrak yazılamadı');
  /* A açıkken bayrak açıldı (cihazdaki bilgi ESKİ: doğrudan kip) */
  await A.p.evaluate((u) => { window.__b2SunucuUrl = u; }, yok);
  await tahsilat(A, 9001, 30); let dA = null; for (let i = 0; i < 60; i++) { await bekle(200); dA = await durum(A); if (dA.k.some(k => /sunucuYok/.test(k))) break; }
  await bekle(1500); dA = await durum(A);
  const gA = await A.p.evaluate(() => ({ kip: _b2.sunucuKipi, yerel: localStorage.getItem('iq_b2_sunucu'), c: db.cariler.find(x => x.id === 9001).bakiye, eski: window.__eskiYazim, tost: ($('toast') || {}).textContent }));
  T('F7 bayrağı ESKİ cihaz: doğrudan yazma kuralca reddedildi → cihaz işletme belgesini okuyup SUNUCU KİPİNE geçti; işlem REDDEDİLMEDİ (bekliyor, "sunucuYok")',
    dA.b === 1 && dA.r === 0 && dA.k.some(k => /sunucuYok/.test(k)) && gA.kip === true && gA.yerel === '1', { dA, gA });
  T('F7 işlev yokken HİÇBİR şey yazılmadı (işlem, özet; eski belgeler dahil) ve cihazdaki tahsilat GERİ ALINMADI (bekliyor); kullanıcı uyarıldı',
    await say('islemler') === n0 && await ozetOku('c|9001|bakiye') === c0 && gA.c === c0 / 100 - 30 && gA.eski === 0 && /BEKLETİLİYOR/.test(gA.tost || ''), { n: await say('islemler') - n0, c: await ozetOku('c|9001|bakiye'), gA });
  /* B: açılışta bayrağı okur (sunucu kipi) — işlev yok */
  await kapat(B); const B2 = await uygulama('admin2', { no: 23 }); await B2.p.evaluate((u) => { window.__b2SunucuUrl = u; }, yok); await bekle(800);
  const c2 = await ozetOku('c|9002|bakiye'); await tahsilat(B2, 9002, 20); await bekle(3000); const dB = await durum(B2), kipB = await B2.p.evaluate(() => _b2.sunucuKipi);
  T('F7 açılışta bayrağı okuyan cihaz doğrudan SUNUCU kipinde; işlev yokken işlem bekliyor, reddedilmedi, hiçbir şey yazılmadı', kipB === true && dB.b === 1 && dB.r === 0 && await say('islemler') === n0 && await ozetOku('c|9002|bakiye') === c2, { dB, kipB });
  /* doğrudan yazma denemesi (uygulamayı atlayarak SDK ile) */
  const dog = await B2.p.evaluate(() => firebase.firestore().collection('isletme').doc('iqbasics').collection('islemler').doc('dogrudan-deneme').set({ id: 'dogrudan-deneme' }).then(() => 'izin', e => e.code));
  T('F7 SDK ile doğrudan işlem yazma girişimi REDDEDİLDİ (permission-denied)', dog === 'permission-denied', dog);
  /* bayrak kapanınca (sahip kararı) bekleyen işlemler kaybolmadan gider: cihazlar işlev adresi yerine doğrudan yolu ancak yeniden açılışta seçer */
  await sunucuYaz('isletme/iqbasics', { sunucuZorunlu: false });
  await kapat(A, B2); }

// ================= F8 v212 MAĞAZA MASRAFI: gerçek "Masraf Gir" ekranı → tek kasa anahtarlı "gider" işlemi kurallardan geçer =================
if (secili('F8')) { const { A, B: M } = await kur('magaza');
  const masraf = (C, t, a) => C.p.evaluate(([t, a]) => { magazaMasraf(); const sec = [...$('mm-h').options].map(o => o.value).join(); $('mm-t').value = String(t); $('mm-a').value = a; magazaMasrafKaydet(); return sec; }, [t, a]);
  await M.p.evaluate(() => { db.rol = canliRol(); db.personelMod = true; });   /* personel girişi (personelBaslat) ekran rolünü hesabın rolüne çeker */
  const modul = await M.p.evaluate(() => modulListe().some(x => x.act === 'magazaMasraf()'));
  const sec = await masraf(M, 25, 'Kargo'); await sakin(M, A); await bekle(800);
  const h1 = await ozetOku('h|9101|bakiye'), d1 = await durum(M);
  const hA = await A.p.evaluate(() => { const x = db.hareketler.find(z => /🏪 Kargo/.test(z.aciklama || '')); return x ? [x.yon, x.tutar, x.tur, x.hesapId, x.lokId].join() : null; });
  T('F8 mağaza panelde "Masraf Gir"i görür; ekran yalnız kendi kasasını sunar; 25 TL masraf kurallardan GEÇTİ (kasa 1000 → 975)', modul && sec === '9101' && h1 === 97500 && d1.r === 0 && d1.h === 0, { modul, sec, h1, d1 });
  T('F8 yönetici cihazında masraf hareketi göründü (çıkış · 25 · Gider · kasa 9101 · Ana Mağaza)', hA === 'out,25,Gider,9101,L-ana', hA);
  await masraf(M, 5000, 'Fazla'); let d2 = null; for (let i = 0; i < 80 && !(d2 && d2.r); i++) { await bekle(150); d2 = await durum(M); }
  T('F8 kasadaki paradan büyük masraf SUNUCUDA reddedildi; bulut kasa 975 kaldı', d2 && d2.r === 1 && await ozetOku('h|9101|bakiye') === 97500, { d2 });
  await kapat(A, M); }

// ================= F9 v214 ÇIKIŞ TEMİZLİĞİ: güvenli çıkış → aynı cihazda yeniden giriş buluttaki veriyi BOZMAZ; cihazda işletme verisi kalmaz =================
if (secili('F9')) { if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
  const A = await uygulama('admin', { db: veri(), no: 11 }); await sakin(A); await tahsilat(A, 9001, 50); await sakin(A); await bekle(800);
  const once = [await ozetOku('c|9001|bakiye'), await ozetOku('h|9101|bakiye'), await say('k_urunler'), await say('k_cariler')];
  /* gerçek "Güvenli Çıkış" akışı: buluta gönder → cihazı temizle → sayfa yeniden açılır */
  const nav = A.p.waitForNavigation({ timeout: 30000 }).catch(() => null);
  await A.p.evaluate(() => { guvenliCikis(); document.getElementById('cYes').click(); }); await nav; await bekle(1500);
  const iz = await A.p.evaluate(async () => { const ls = Object.keys(localStorage).filter(k => k === KEY || /^iq_b2_(taban|gunluk|kuyruk|son|sonZ|eskiModel|cakisan)$/.test(k) || k === 'iq_yedekler' || k.startsWith(KEY + '_gs'));
    const kv = await new Promise(r => { const q = indexedDB.open('iqbasics', 1); q.onupgradeneeded = () => { try { q.result.createObjectStore('kv'); } catch (e) {} }; q.onsuccess = () => { try { const g = q.result.transaction('kv', 'readonly').objectStore('kv').getAllKeys(); g.onsuccess = () => { r(g.result.map(String)); q.result.close(); }; g.onerror = () => r(['?']); } catch (e) { r(['?']); } }; q.onerror = () => r(['?']); });
    const fsDb = (await indexedDB.databases()).map(d => d.name).filter(n => /firestore/i.test(n || ''));
    let fsKayit = 0; for (const n of fsDb) fsKayit += await new Promise(r => { const q = indexedDB.open(n); q.onsuccess = () => { const v = q.result; const st = [...v.objectStoreNames].filter(x => /remoteDocuments/.test(x)); if (!st.length) { v.close(); return r(0); } const t = v.transaction(st, 'readonly'); const c = t.objectStore(st[0]).count(); c.onsuccess = () => { r(c.result); v.close(); }; c.onerror = () => { r(-1); v.close(); }; }; q.onerror = () => r(0); });
    return { ls, kv, fsKayit, kilit: localStorage.getItem('iq_oturumKilit') }; });
  T('F9 güvenli çıkıştan sonra cihazda işletme verisi kalmadı (uygulama verisi, yedekler, bulut defteri, güvence kopyası, Firestore önbelleği); oturum kilidi açık', iz.ls.length === 0 && iz.kv.length === 0 && iz.fsKayit === 0 && iz.kilit === '1', iz);
  /* aynı cihazda (aynı tarayıcı profili) yeniden giriş — GERÇEK oturum kilidi ekranından (e-posta + şifre) */
  const A2 = { kim: 'admin', ctx: A.ctx, p: A.p };
  await A2.p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof oturumKilitGiris === 'function', null, { timeout: 20000 });
  const kilitEkrani = await A2.p.evaluate(() => getComputedStyle(document.getElementById('oturumKilit')).display !== 'none');
  await A2.p.evaluate(async ([e, s]) => { $('ok-mail').value = e; $('ok-pw').value = s; await oturumKilitGiris(); }, [KUL.admin.e, SIFRE]);
  for (let i = 0; i < 100; i++) { await bekle(200); if (await A2.p.evaluate(() => !!(_b2 && _b2.m && db.cariler.length >= 2))) break; }
  await sakin(A2); await bekle(1500);
  await A2.p.evaluate(() => { try { save(); } catch (e) {} }); await sakin(A2); await bekle(1500);
  const sonra = [await ozetOku('c|9001|bakiye'), await ozetOku('h|9101|bakiye'), await say('k_urunler'), await say('k_cariler')];
  const a2 = await A2.p.evaluate(() => ({ ornek: !!db.ornek, c: db.cariler.map(c => c.id).sort().join(), b: db.cariler.map(c => c.bakiye).sort().join(), d: _b2 && JSON.stringify(_b2.m.durum().dinleyiciHatalari) }));
  T('F9 yeniden açılışta oturum kilidi ekranı çıktı', kilitEkrani);
  T('F9 kilit ekranından yeniden girişte bulut veri DEĞİŞMEDİ (cari, kasa, ürün ve cari sayısı aynı); cihaz buluttaki gerçek veriyi aldı (örnek veri yok)', JSON.stringify(sonra) === JSON.stringify(once) && a2.c === '9001,9002' && a2.b === '300,450' && !a2.ornek, { once, sonra, a2 });
  await kapat(A2); }

// ================= F10 v214 ÇEVRİMDIŞI "yine de çık": gönderilemeyen tahsilat kaybolmaz — aynı hesapla yeniden girişte buluta gider, örnek veri gitmez =================
if (secili('F10')) { if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
  const A = await uygulama('admin', { db: veri(), no: 11 }); await sakin(A); await agKes(A); await tahsilat(A, 9001, 30); await bekle(500);
  const nav = A.p.waitForNavigation({ timeout: 60000 }).catch(() => null);
  await A.p.evaluate(() => { guvenliCikis(); document.getElementById('cYes').click(); });
  let sor = null; for (let i = 0; i < 150 && !sor; i++) { await bekle(200); sor = await A.p.evaluate(() => { const c = document.getElementById('cov'); return c && getComputedStyle(c).display !== 'none' && /gönderilemedi/.test(c.innerText) ? c.innerText.slice(0, 120) : null; }); }
  await A.p.evaluate(() => document.getElementById('cYes').click()); await nav; await bekle(1500);
  const kal = await A.p.evaluate(() => ({ kuyruk: (JSON.parse(localStorage.getItem('iq_b2_kuyruk') || '[]')).length, taban: localStorage.getItem('iq_b2_taban'), yedek: JSON.parse(localStorage.getItem('iq_yedekler') || '[]').length }));
  T('F10 çevrimdışı güvenli çıkış "gönderilemedi" diye sordu; "yine de çık" sonrası kuyruk ve yedek KALDI, bulut kopyası silindi', !!sor && kal.kuyruk >= 1 && kal.taban == null && kal.yedek >= 1, { sor, kal });
  await A.p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof oturumKilitGiris === 'function', null, { timeout: 20000 });
  await A.p.evaluate(async ([e, s]) => { $('ok-mail').value = e; $('ok-pw').value = s; await oturumKilitGiris(); }, [KUL.admin.e, SIFRE]);
  for (let i = 0; i < 100; i++) { await bekle(200); if (await A.p.evaluate(() => !!(_b2 && _b2.m && db.cariler.length >= 2))) break; }
  await sakin(A); await bekle(2500);
  const s = [await ozetOku('c|9001|bakiye'), await ozetOku('h|9101|bakiye'), await say('k_urunler'), await say('k_cariler')];
  const a = await A.p.evaluate(() => ({ c: db.cariler.map(c => c.id + ':' + c.bakiye).sort().join(), ornek: !!db.ornek }));
  T('F10 yeniden girişte bekleyen tahsilat buluta gitti (cari 500 → 470, kasa 1000 → 1030); örnek veri buluta GİTMEDİ', s.join() === '47000,103000,1,2' && a.c === '9001:470,9002:300' && !a.ornek, { s, a });
  await kapat(A); }

// ================= F11 v262 her şeyi sıfırla: 400'ü aşan (parçalı) silme + bulut yan belgeleri gerçek kurallardan geçer =================
if (secili('F11')) { if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar(); const d = JSON.parse(veri());
  for (let i = 0; i < 130; i++) d.urunler.push({ id: 20000 + i, ad: 'Toplu ' + i, kod: 'T' + i, kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 14, renkler: ['Siyah', 'Beyaz'].map((r, k) => ({ ad: r, hex: '#111111', barkod: '', rid: `r_${String(i).padStart(8, '0')}-4040-4404-8404-40404040404${k}`, stok: 7, loklar: { 'L-ana': 7, 'L-dep': 3 } })) });
  for (let i = 0; i < 200; i++) d.cariler.push({ id: 30000 + i, ad: 'Toplu Cari ' + i, tip: 'musteri', bakiye: 100 + i });
  const A = await uygulama('admin', { db: JSON.stringify(d), no: 11 }); await sakin(A); const B = await uygulama('admin2', { no: 22 }); await sakin(A, B);
  const uid = KUL.fason.uid; await sunucuYaz('kullanicilar/mus-1', { rol: 'musteri', onay: true, cariId: 9001, ad: 'Sentetik' }); await sunucuYaz('musteri_veri/mus-1', { bakiye: 5 });
  const MID = await A.p.evaluate(() => MAGAZA_ID); await sunucuYaz('magaza/' + MID, { urunler: [{ ad: 'eski ürün' }] });
  for (const [k, v] of [['siparisler/s1', { magaza: MID, durum: 'yeni', uid: 'mus-1', mus: 'Sentetik', kalemler: [], tarih: Date.now() }], ['siparisler/s2', { magaza: MID, durum: 'onay', uid: 'mus-1' }], ['siparisler/baska', { magaza: 'baska', durum: 'yeni' }], ['fason_siparis/f1', { magaza: MID, tarih: 1, kalemler: [] }], ['fason_isemri/i_0', { magaza: MID, fasonUid: uid }]]) await sunucuYaz(k, v);
  await bekle(1500); await A.p.evaluate(() => { window.__h = []; const w = console.warn; console.warn = (...a) => { window.__h.push(a.map(String).join(' ')); w(...a); }; sifirlaAc(); sifirlaYedek(); $('sf-indi').checked = true; $('sf-ornek').checked = true; sifirlaOnay(); $('kk-txt').value = 'SİL'; kritikOnayla(); });
  let m = ''; for (let i = 0; i < 400 && !/✅|⚠️/.test(m); i++) { await bekle(300); m = await A.p.evaluate(() => $('mT').textContent + ' | ' + $('mB').innerText); } await sakin(A, B); await bekle(2500);
  const say2 = (C) => C.p.evaluate(() => [db.urunler.length, db.cariler.length, db.satislar.length, db.cekler.length, db.isemirleri.length, db.bekleyenPortal.length].join());
  const var_ = async (y) => (await istek(P.firestore, `${DOK}/${y}`)).s === 200, yan = {}; for (const y of ['siparisler/s1', 'siparisler/s2', 'fason_siparis/f1', 'fason_isemri/i_0', 'musteri_veri/mus-1', 'siparisler/baska', 'kullanicilar/mus-1']) yan[y] = await var_(y);
  const kat = (await istek(P.firestore, `${DOK}/magaza/${MID}`)).b, a = await say2(A), b = await say2(B), da = await durum(A), db_ = await durum(B), dog = await A.p.evaluate(async () => (await _b2.m.dogrulaSunucu(_b2.C.dogrula)).tamam);
  T('F11a parçalı silme gerçek kurallardan geçti: iki cihazda yalnız yeni örnek veri, eski bakiye / stok 0, reddedilen yok, defter = bakiyeler', /✅/.test(m) && a === '4,6,4,1,1,0' && b === a && !da.r && !da.h && !db_.r && dog && await ozetOku('c|30050|bakiye') === 0 && await ozetOku('c|9001|bakiye') === 0 && await ozetOku(RK + 'L-ana') === 0, { m, a, b, da, db_, dog, h: await A.p.evaluate(() => window.__h.slice(0, 6)) });
  T('F11b siparişler, fason kopyaları ve müşteri özeti silindi; başka işletme ve giriş hesabı durur; katalog yenilendi', !yan['siparisler/s1'] && !yan['siparisler/s2'] && !yan['fason_siparis/f1'] && !yan['fason_isemri/i_0'] && !yan['musteri_veri/mus-1'] && yan['siparisler/baska'] && yan['kullanicilar/mus-1'] && !kat.includes('eski ürün') && kat.includes('Oduncu'), { yan, kat: kat.slice(0, 200) });
  await kapat(A, B); }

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
