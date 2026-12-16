// Test 40n — MÜŞTERİ BULUT HESABI (giriş bilgisi → gerçek kullanıcı hesabı) ve TOPLU hesap açma (yalnız YEREL emülatör: Firestore + Auth + Storage,
// firestore.v2.rules; CI'ya GİRMEZ). Çalıştırma: IQ_EMU_DIR=<firebase-tools + firebase@10.12.0 klasörü> node test/emulator/40n-musteri-bulut-hesabi.mjs
// Şikâyet (v194): "👤 Müşteri Giriş Bilgileri"nde verilen kullanıcı adı / şifre yalnız işletme cihazlarında geçerliydi; bulut kullanıcısı oluşmuyor,
// uyarı da çıkmıyordu. v195: yönetici bulut girişliyken "🎲 Otomatik oluştur" bulut hesabını da açar; açamazsa nedenini söyler; gruba / seçime göre
// toplu hesap açma + müşteri başına sonuç. GERÇEK index.html; müşteri hesabı ikincil Firebase uygulamasında açılır (yönetici oturumu bozulmaz).
// H0 uyarı kutusu · H1 tek müşteri: Auth hesabı + kullanicilar (onaylı, cariye bağlı) + musteri_veri; yönetici oturumu yerinde · H2 telefonsuz → açık neden
// · H3 yönetici bulut girişi yok → "yalnız işletme cihazı" uyarısı, hesap yok · H4 bulut hesabı olanda şifre yeniden üretilmez · H5 toplu (grup Bayi, 5
// müşteri: 3 açılır, 1 aynı telefon → "zaten hesap", 1 telefonsuz) + sonuç listesi · H6 toplu yeniden çalıştırma çift hesap açmaz · H7 müşteri kendi
// cihazından telefon + şifreyle girer, yalnız kendi cari bağı · H8 önceden telefonla kayıt olmuş yabancı hesap OTOMATİK bağlanmaz.
// R (müşterinin KENDİ kaydı, şikâyet "kayıt ol linki kaydetmiyor"): R0 izin listesi katalog yayını olmadan yazılır · R1 yeni müşteri eklenince kendiliğinden
// güncellenir · R2 eski açılmış sayfa taze listeyi okur, yeni müşteri kayıt olur · R3 listede olmayan numara reddedilir · R4 telefonu sonradan eklenen
// müşteri kayıt olur · R5 müşteri listeyi yazamaz · R6 davet linki etkilenmez.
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
// Sarmalayıcı (39d / 40h ile aynı) + İKİNCİL uygulama: müşteri hesabı ikincil Firebase uygulamasında ('iqb-sec') açılır → o da emülatöre çevrilir
const SARMALAYICI = ([PROJE, fsPort, authPort, stPort]) => { window.__emu = { kuruldu: false, denenen: null, ikincil: [] };
  let fb; Object.defineProperty(window, 'firebase', { configurable: true, get() { return fb; }, set(v) { fb = v;
    if (v && typeof v.initializeApp === 'function' && !v.__emuSarildi) { const asil = v.initializeApp.bind(v); v.__emuSarildi = true;
      v.initializeApp = function (cfg, ad) { window.__emu.denenen = cfg ? cfg.projectId : null; const ayar = { apiKey: 'demo-anahtar', authDomain: '127.0.0.1', projectId: PROJE, appId: '1:000:web:demo', storageBucket: PROJE + '.appspot.com' };
        const app = ad ? asil(ayar, ad) : asil(ayar);
        try { (ad ? app.firestore() : v.firestore()).useEmulator('127.0.0.1', fsPort); (ad ? app.auth() : v.auth()).useEmulator('http://127.0.0.1:' + authPort, { disableWarnings: true });
          if (!ad && stPort && v.storage) v.storage().useEmulator('127.0.0.1', stPort); if (ad) window.__emu.ikincil.push(ad); else window.__emu.kuruldu = true; } catch (e) { throw new Error('emülatöre yönlendirme kurulamadı'); }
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

// ================= senaryolar =================
const toastSar = (C) => C.p.evaluate(() => { window.__t = []; if (!window.__tSar) { window.__tSar = true; const o = window.toast; window.toast = (m, ...a) => { window.__t.push(String(m)); return o(m, ...a); }; } });
const toastlar = (C) => C.p.evaluate(() => (window.__t || []).join(' | '));
const authHesaplar = async () => { const q = await istek(P.auth, `/identitytoolkit.googleapis.com/v1/projects/${PROJE}/accounts:query`, 'POST', JSON.stringify({ returnUserInfo: true }));
  return ((JSON.parse(q.b || '{}').userInfo) || []).map(u => u.email); };
const belge = async (yol) => { const r = await istek(P.firestore, `${DOK}/${yol}`); if (r.s !== 200) return null; const f = JSON.parse(r.b).fields || {};
  const coz = (x) => x.stringValue ?? (x.integerValue !== undefined ? +x.integerValue : x.booleanValue ?? (x.doubleValue ?? (x.nullValue !== undefined ? null : x.mapValue ? '{…}' : x.arrayValue ? '[…]' : x))); return Object.fromEntries(Object.entries(f).map(([k, v]) => [k, coz(v)])); };
const TELLER = { 9011: '5551110011', 9021: '5551110021', 9022: '5551110022', 9023: '5551110023', 9024: '5551110011' /* 9011 ile AYNI telefon */ };
async function musteriTel(tel, sifre) { const c = await baglam(); await c.addInitScript(SARMALAYICI, [PROJE, P.firestore, P.auth, P.storage]);
  const h = await c.newPage(); await h.goto(U + '/bos'); await h.evaluate(() => localStorage.clear()); await h.close();
  const p = await c.newPage(); p.on('pageerror', e => SAYFA_HATA.push('musteri: ' + e.message)); const M = { kim: 'musteri', ctx: c, p };
  await p.goto(U + '/#siparis'); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof portalCiz === 'function' && bulutMusteriMod, null, { timeout: 20000 });
  M.r = await p.evaluate(async ([t, s]) => { await firebase.auth().signInWithEmailAndPassword(kimlikMail(t), s); await bulutProfilYukle(); await bulutRolVerisiYukle(); portalView = 'hesap'; portalCiz();
    return { rol: bulutKul && bulutKul.rol, onay: bulutKul && bulutKul.onay, cari: bulutKul && bulutKul.cariId, emu: window.__emu.kuruldu, proje: firebase.app().options.projectId }; }, [tel, sifre]);
  return M; }

if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
const A = await uygulama('admin', { db: veri(), no: 11 }); await sakin(A);
await A.p.evaluate((T) => { const g = { 9011: 'Toptancı', 9021: 'Bayi', 9022: 'Bayi', 9023: 'Bayi', 9024: 'Bayi', 9025: 'Bayi', 9031: 'Perakende' };
  for (const id of Object.keys(g)) db.cariler.push({ id: +id, ad: 'Sentetik Müşteri ' + id, tip: 'musteri', bakiye: 0, grup: g[id], ...(T[id] ? { tel: '0' + T[id] } : {}) });
  b2Etiket({ tur: 'genel', aciklama: 'test müşterileri' }); save(); }, TELLER); await sakin(A);
await toastSar(A);

// H0
{ const u = await A.p.evaluate(() => { portalKullanicilar(); return { uyari: _pkBulutUyari(), metin: ($('ov') || document.body).innerText }; });
  T('H0 yönetici bulut girişliyken "yalnız işletme cihazı" uyarısı YOK; ekranda grup süzgeci ve toplu seçim var', u.uyari === '' && /Bütün gruplar/.test(await A.p.evaluate(() => document.getElementById('pk-grup') ? 'Bütün gruplar' : '')) && /Listedekileri seç/.test(u.metin), u); }

// H1
let sifre11;
{ const e0 = await authHesaplar(); await A.p.evaluate(() => { window.__t = []; return cariKulUret(9011); });
  const s = await bekleA(A, () => { const c = cari(9011); return c && c.bulutUid ? { uid: c.bulutUid, sifre: c.sifre, kul: c.kullanici } : null; });
  const e1 = await authHesaplar(), k = s && await belge('kullanicilar/' + s.uid), mv = s && await belge('musteri_veri/' + s.uid);
  const admin = await A.p.evaluate(() => ({ e: firebase.auth().currentUser && firebase.auth().currentUser.email, rol: bulutKul && bulutKul.rol })); sifre11 = s && s.sifre;
  T('H1 "🎲 Otomatik oluştur" bulut hesabını da açtı: Auth hesabı (telefon kimliği) + kullanicilar (müşteri, ONAYLI, cari 9011) + musteri_veri', !!s && e1.length === e0.length + 1 && e1.includes('u05551110011@iqbasics.app')
    && k && k.rol === 'musteri' && k.onay === true && k.cariId === 9011 && !!mv, { s, e: e1.filter(x => !e0.includes(x)), k, mv: !!mv, t: await toastlar(A) });
  T('H1 yönetici oturumu bozulmadı (hâlâ admin) ve "hesap hazır" bildirimi', admin.e === 'admin@ornek.test' && admin.rol === 'admin' && /Bulut hesabı hazır/.test(await toastlar(A)), { admin, t: await toastlar(A) }); }

// H2
{ const e0 = await authHesaplar(); await A.p.evaluate(() => { window.__t = []; return cariKulUret(9025); }); await bekle(800);
  const c = await A.p.evaluate(() => ({ uid: cari(9025).bulutUid || null, kul: cari(9025).kullanici })), t = await toastlar(A);
  T('H2 telefonsuz müşteri: giriş bilgisi oluştu ama bulut hesabı AÇILMADI ve nedeni söylendi (telefon)', !c.uid && !!c.kul && /AÇILMADI/.test(t) && /telefon/i.test(t) && (await authHesaplar()).length === e0.length, { c, t }); }

// H3
{ const e0 = await authHesaplar();
  const r = await A.p.evaluate(async () => { const k = bulutKul; bulutKul = { ...k, rol: 'magaza' }; window.__t = []; try { const u = _pkBulutUyari(); await cariKulUret(9031); return { u, uid: cari(9031).bulutUid || null, t: window.__t.join(' | ') }; } finally { bulutKul = k; } });
  T('H3 yönetici bulut girişi yokken: ekranda uyarı, giriş bilgisi "YALNIZ işletme cihazlarında geçerli" uyarısıyla oluştu, bulut hesabı yok', /Yönetici bulut girişi yok/.test(r.u) && /YALNIZ işletme cihazlarında/.test(r.t) && !r.uid && (await authHesaplar()).length === e0.length, r); }

// H4
{ const r = await A.p.evaluate(async () => { const c = cari(9011), s0 = c.sifreH, k0 = c.kullanici; window.__t = []; await cariKulUret(9011); return { ayni: c.sifreH === s0 && c.kullanici === k0, t: window.__t.join(' | ') }; });
  T('H4 bulut hesabı olan müşteride "Otomatik oluştur" şifreyi DEĞİŞTİRMEZ (müşteriye yanlış şifre gitmez) ve nedenini söyler', r.ayni && /şifresi buradan değişmez/.test(r.t), r); }

// H8 (H5'ten önce): yabancı biri 9022'nin telefonuyla ÖNCEDEN kayıt olmuş (onaysız müşteri) → toplu işlem bu hesabı otomatik BAĞLAMAZ
let yabanci;
{ const r = await istek(P.auth, `/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-anahtar`, 'POST', JSON.stringify({ email: 'u05551110022@iqbasics.app', password: 'yabanci-parola-1', returnSecureToken: true }), null);
  yabanci = JSON.parse(r.b).localId; await sunucuYaz('kullanicilar/' + yabanci, { rol: 'musteri', istenenRol: 'musteri', onay: false, cariId: 0, ad: 'Yabancı', girisMail: 'u05551110022@iqbasics.app' }); }

// H5
let sonucMetin = '';
{ const e0 = await authHesaplar();
  await A.p.evaluate(() => { portalKullanicilar(); pkGrup = 'Bayi'; $('pk-grup').value = 'Bayi'; cizPortalKul(''); pkHepsiniSec(); window.__t = []; musteriTopluHesap(); });
  await A.p.waitForSelector('#cov.show', { timeout: 5000 }); const onayMetin = await A.p.locator('#cMsg').innerText(); await A.p.click('#cYes');
  await A.p.waitForFunction(() => /Toplu Bulut Hesabı — Sonuç/.test((document.getElementById('ov') || {}).innerText || ''), null, { timeout: 60000 });
  sonucMetin = await A.p.evaluate(() => document.getElementById('ov').innerText);
  const gonder = await A.p.evaluate(() => [...document.querySelectorAll('#ov button')].filter(b => /📤 Gönder/.test(b.textContent)).length); /* bilgi satırındaki "📤 Gönder" sözü sayılmaz */
  const d = await A.p.evaluate(() => [9021, 9022, 9023, 9024, 9025].map(id => ({ id, uid: cari(id).bulutUid || null })));
  const e1 = await authHesaplar(), yeni = e1.filter(x => !e0.includes(x)), ky = await belge('kullanicilar/' + yabanci);
  T('H5 toplu onay metni sayıyı ve "şifreler otomatik gönderilmez" bilgisini veriyor', /5 müşteriye bulut hesabı açılsın mı/.test(onayMetin) && /otomatik gönderilmez/.test(onayMetin), onayMetin);
  T('H5 grup "Bayi" toplu: 9021 ve 9023 için hesap açıldı (2 yeni Auth hesabı); 9022 / 9024 / 9025 açılmadı', d.filter(x => x.uid).map(x => x.id).join() === '9021,9023' && yeni.length === 2, { d, yeni });
  T('H5 sonuç listesi müşteri başına: "2 / 5", aynı telefon (9024 ↔ 9011) ve önceden kayıtlı (9022) için "zaten bir bulut hesabı var", telefonsuz (9025) için telefon nedeni, açılanlarda "📤 Gönder"',
    /2 \/ 5 müşteriye bulut hesabı açıldı/.test(sonucMetin) && (sonucMetin.match(/zaten bir bulut hesabı var/g) || []).length === 2 && /aynı telefon: Sentetik Müşteri 9011/.test(sonucMetin) && /telefonu yok/i.test(sonucMetin) && gonder === 2, { gonder, metin: sonucMetin.slice(0, 1400) });
  T('H8 önceden telefonla kayıt olmuş YABANCI hesap otomatik bağlanmadı (onaysız, cari yok); 9022 kartı bağsız', ky && ky.onay === false && !ky.cariId && !d.find(x => x.id === 9022).uid, { ky, d }); }

// H6
{ const e0 = await authHesaplar();
  await A.p.evaluate(() => { portalKullanicilar(); pkGrup = 'Bayi'; $('pk-grup').value = 'Bayi'; cizPortalKul(''); pkHepsiniSec(); musteriTopluHesap(); });
  await A.p.waitForSelector('#cov.show', { timeout: 5000 }); const m = await A.p.locator('#cMsg').innerText(); await A.p.click('#cYes');
  await A.p.waitForFunction(() => /Toplu Bulut Hesabı — Sonuç/.test((document.getElementById('ov') || {}).innerText || ''), null, { timeout: 60000 });
  T('H6 toplu yeniden çalıştırma: bulut hesabı olanlar seçilmez (3 müşteri), yeni Auth hesabı açılmaz', /3 müşteriye bulut hesabı açılsın mı/.test(m) && (await authHesaplar()).length === e0.length, { m, e: (await authHesaplar()).length - e0.length }); }

// H7
{ const M = await musteriTel('05551110011', sifre11);
  T('H7 müşteri KENDİ cihazından telefon + şifreyle girdi: rol müşteri, onaylı, cari 9011', M.r.rol === 'musteri' && M.r.onay === true && M.r.cari === 9011 && M.r.emu && M.r.proje === PROJE, M.r);
  const o = await dene(M, new Function(`return firebase.firestore().collection('musteri_veri').doc('${yabanci}').get()`));
  T('H7 müşteri başkasının musteri_veri belgesini okuyamaz (kurallar)', o === 'red', o);
  const k = await dene(M, () => firebase.firestore().collection('magaza').doc('iqbasics').get());
  T('H10 ONAYLI müşteri girişten sonra katalog belgesini okuyabilir (kurallar)', k === 'izin', k); await kapat(M); }

// ================= R: müşterinin KENDİ kaydı — kayıt izin listesi (telIzin) güncel kalır =================
// Şikâyet: "kayıt ol linki kaydetmiyor" → "Bu numara kayıtlı müşterimiz değil": liste yalnız katalog yayınında güncelleniyordu.
const izinSunucu = async () => { const r = await istek(P.firestore, `${DOK}/magaza_vitrin/iqbasics`); /* v229: izin listesi herkese açık VİTRİN belgesinde */ if (r.s !== 200) return null; const f = JSON.parse(r.b).fields || {};
  return f.telIzin ? Object.keys((f.telIzin.mapValue || {}).fields || {}).sort() : null; };
const izinBekle = async (kosul, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await izinSunucu(); if (kosul(v)) return v; await bekle(400); } return v; };
const ozetA = (tel) => A.p.evaluate(async (t) => (await sifreOzet('tel|' + telNorm(t))).slice(0, 6), tel);
async function kayitSayfasi(hash) { const c = await baglam(); await c.addInitScript(SARMALAYICI, [PROJE, P.firestore, P.auth, P.storage]);
  const h = await c.newPage(); await h.goto(U + '/bos'); await h.evaluate(() => localStorage.clear()); await h.close();
  const p = await c.newPage(); p.on('pageerror', e => SAYFA_HATA.push('kayit: ' + e.message)); const M = { kim: 'kayit', ctx: c, p };
  await p.goto(U + '/' + hash); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof portalBulutKayit === 'function' && bulutMusteriMod, null, { timeout: 20000 });
  await bekle(1500); return M; }
const kayitOl = (M, tel, ad) => M.p.evaluate(async ([tel, ad]) => { window.__t = []; const o = window.toast; window.toast = (m, ...a) => { window.__t.push(String(m)); return o(m, ...a); };
  portalView = 'bulutgiris'; bulutAuthTab = 'kayit'; portalCiz(); $('pb-ad').value = ad; $('pb-tel').value = tel; $('pb-pw').value = 'kayit-parola-1'; if ($('pb-rol') && !$('pb-rol').disabled) $('pb-rol').value = 'musteri';
  try { await portalBulutKayit(); } finally { window.toast = o; } return { t: window.__t.join(' | '), uid: firebase.auth().currentUser && firebase.auth().currentUser.uid }; }, [tel, ad]);
{ const beklenen = await A.p.evaluate(async () => Object.keys(await telIzinMapYap()).sort());
  const v = await izinBekle(x => x && JSON.stringify(x) === JSON.stringify(beklenen));
  T('R0 yönetici girişinden sonra kayıt izin listesi KATALOG YAYINLANMADAN buluta yazıldı (müşteri telefonlarının özetleri; açık telefon yok)', JSON.stringify(v) === JSON.stringify(beklenen) && beklenen.length >= 4
    && !JSON.stringify((await istek(P.firestore, `${DOK}/magaza_vitrin/iqbasics`)).b).includes('5551110021'), { v, beklenen }); }
const Meski = await kayitSayfasi('#siparis'); /* bu müşteri sayfası 9041 eklenmeden ÖNCE açıldı (listesi eski) */
{ await A.p.evaluate(() => { db.cariler.push({ id: 9041, ad: 'Sentetik Yeni Müşteri 9041', tip: 'musteri', bakiye: 0, grup: 'Bayi', tel: '0555 111 00 41' }); b2Etiket({ tur: 'genel', aciklama: 'yeni müşteri' }); save(); });
  const h = await ozetA('05551110041'), v = await izinBekle(x => x && x.includes(h));
  T('R1 yeni müşteri eklenince izin listesi birkaç saniyede kendiliğinden güncellendi (katalog yayını yok)', !!v && v.includes(h), { h, v }); }
{ const r = await kayitOl(Meski, '05551110041', 'Yeni Müşteri'); const k = r.uid && await belge('kullanicilar/' + r.uid);
  T('R2 listesi ESKİ açılmış müşteri sayfası buluttan taze listeyi okudu; yeni müşteri KAYIT OLDU (onay bekliyor; v233: liste cari numarası taşımaz → istenen cari yok, yönetici onayda telefondan eşleştirir)', /Kaydınız alındı/.test(r.t) && k && k.onay === false && k.rol === 'musteri' && !k.istenenCari, { r, k });
  const ok = await dene(Meski, () => firebase.firestore().collection('magaza').doc('iqbasics').get());
  const ur = await Meski.p.evaluate(() => db.urunler.filter(u => !u.iptal).map(u => u.ad));
  T('R8 kayıt olmuş ama ONAY BEKLEYEN hesap katalog belgesini (ürün / fiyat) okuyamaz (kurallar)', ok === 'red', { ok, ur }); await kapat(Meski); }
{ const M = await kayitSayfasi('#siparis'); const e0 = await authHesaplar(); const r = await kayitOl(M, '05559999999', 'Tanımsız');
  T('R3 müşteri listesinde olmayan numara yine REDDEDİLDİ (yol gösteren mesaj), hesap açılmadı', /müşteri listemizde bulunamadı/.test(r.t) && !r.uid && (await authHesaplar()).length === e0.length, r);
  const yaz = await dene(M, new Function(`return firebase.firestore().collection('magaza').doc('iqbasics').set({ telIzin: { sahte: 1 } }, { merge: true })`));
  const yazV = await dene(M, new Function(`return firebase.firestore().collection('magaza_vitrin').doc('iqbasics').set({ telIzin: { sahte: 1 } }, { merge: true })`));
  T('R5 yönetici olmayan (müşteri cihazı) izin listesini / vitrini yazamaz (kurallar)', yaz === 'red' && yazV === 'red', { yaz, yazV });
  const okK = await dene(M, () => firebase.firestore().collection('magaza').doc('iqbasics').get());
  const okV = await dene(M, () => firebase.firestore().collection('magaza_vitrin').doc('iqbasics').get());
  const ekran = await M.p.evaluate(() => ({ firma: db.firma, ur: db.urunler.map(u => u.ad), giris: firebase.auth().currentUser }));
  T('R7 GİRİŞSİZ ziyaretçi katalog belgesini (ürün / fiyat / kupon) okuyamaz, yalnız vitrini (firma adı / logo) okur (kurallar)', okK === 'red' && okV === 'izin' && !ekran.giris, { okK, okV, ekran }); await kapat(M); }
{ await A.p.evaluate(() => { cari(9025).tel = '0555 111 00 25'; b2Etiket({ tur: 'genel', aciklama: 'telefon eklendi' }); save(); });
  const h = await ozetA('05551110025'); await izinBekle(x => x && x.includes(h));
  const M = await kayitSayfasi('#siparis'); const r = await kayitOl(M, '05551110025', 'Telefonu Eklenen');
  T('R4 telefonu sonradan eklenen / değişen müşteri yeni numarasıyla kayıt oldu', /Kaydınız alındı/.test(r.t) && !!r.uid, r); await kapat(M); }
{ const M = await kayitSayfasi('#kayit=musteri'); const r = await kayitOl(M, '05558888888', 'Davetli');
  T('R6 "Davet Linki" (müşteri rolü) eskisi gibi izin listesine takılmadan kayıt açar', /Kaydınız alındı/.test(r.t) && !!r.uid, r); await kapat(M); }

T('H9 ikincil uygulama emülatöre yönlendirildi; sayfa hatası yok', await A.p.evaluate(() => window.__emu.ikincil.includes('iqb-sec')) && SAYFA_HATA.length === 0, SAYFA_HATA.slice(0, 5));
await kapat(A);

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
