// Test 40e — BULUT 2 mimarisi GERÇEK Firestore SDK + firestore.v2.rules ile (yalnız YEREL emülatör; CI'ya GİRMEZ).
// Çalıştırma: IQ_EMU_DIR=<firebase-tools + firebase@10.12.0 klasörü> node test/emulator/40e-bulut2-kurallar.mjs   (IQ_TEKRAR=10 varsayılan)
// Kapsam: S2b / S2c / S2e regresyonları (eski mimaride ölçülen hatalar) · aynı işlemin çok kez gönderimi · tarayıcı kapanıp açılma
// (SDK kalıcılığı açık ve kapalı) · eşzamanlı satış + transfer · yetki ihlalleri (doğrudan SDK yazımlarıyla, motoru atlayarak) ·
// büyük veri (binlerce ürün/hareket). Yalıtım 39a–39d ile aynı: demo proje, 127.0.0.1, boş profil, dış istekler engelli, sentetik veri.
import { spawn, execFileSync } from 'child_process'; import { createHash } from 'crypto'; import net from 'net'; import http from 'http'; import fs from 'fs'; import os from 'os'; import path from 'path';
import { fileURLToPath } from 'url'; import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PROJE = 'demo-iqbasics-test', GERCEK_PROJE = 'iq-basics', SDK = '10.12.0', N = Math.max(1, +process.env.IQ_TEKRAR || 10);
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
console.log(`ORTAM: Firebase EMÜLATÖRÜ (gerçek Firebase DEĞİL) · proje ${PROJE} · SDK ${SDK} compat · kurallar firestore.v2.rules · tekrar ${N}`);

// ---------- emülatör (kurallar: depodaki firestore.v2.rules'un geçici KOPYASI) ----------
const bosPort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const acikMi = (port) => new Promise(r => { const c = net.connect({ host: '127.0.0.1', port }); c.once('connect', () => { c.destroy(); r(true); }); c.once('error', () => r(false)); });
const P = { firestore: await bosPort(), auth: await bosPort(), hub: await bosPort(), logging: await bosPort(), ws: await bosPort() };
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), 'iq-emu-')), EV = path.join(GECICI, 'ev');
fs.mkdirSync(path.join(EV, '.cache/firebase'), { recursive: true });
const onbellek = path.join(os.homedir(), '.cache/firebase/emulators'); if (!fs.existsSync(onbellek)) dur('emülatör Java dosyası indirilmemiş');
fs.symlinkSync(onbellek, path.join(EV, '.cache/firebase/emulators'));
fs.copyFileSync(path.join(ROOT, 'firestore.v2.rules'), path.join(GECICI, 'test.rules'));
fs.writeFileSync(path.join(GECICI, 'firebase.json'), JSON.stringify({ firestore: { rules: 'test.rules' },
  emulators: { firestore: { host: '127.0.0.1', port: P.firestore, websocketPort: P.ws }, auth: { host: '127.0.0.1', port: P.auth }, hub: { host: '127.0.0.1', port: P.hub }, logging: { host: '127.0.0.1', port: P.logging }, ui: { enabled: false }, singleProjectMode: true } }));
const OLU = 'http://127.0.0.1:9';
const env = { PATH: process.env.PATH, HOME: EV, XDG_CONFIG_HOME: path.join(EV, '.config'), CLOUDSDK_CONFIG: path.join(EV, 'gcloud'), NO_UPDATE_NOTIFIER: '1', CI: '1',
  HTTP_PROXY: OLU, HTTPS_PROXY: OLU, http_proxy: OLU, https_proxy: OLU, NO_PROXY: 'localhost,127.0.0.1', no_proxy: 'localhost,127.0.0.1',
  JAVA_TOOL_OPTIONS: '-Dhttp.proxyHost=127.0.0.1 -Dhttp.proxyPort=9 -Dhttps.proxyHost=127.0.0.1 -Dhttps.proxyPort=9 -Dhttp.nonProxyHosts=localhost|127.0.0.1' };
let emuCikti = '', emuBitti = null;
const emu = spawn(path.join(EMU, 'node_modules/.bin/firebase'), ['emulators:start', '--only', 'firestore,auth', '--project', PROJE, '--config', path.join(GECICI, 'firebase.json')], { cwd: GECICI, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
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
const KUL = { admin: { e: 'admin@ornek.test', rol: 'admin' }, admin2: { e: 'admin2@ornek.test', rol: 'admin' }, magaza: { e: 'magaza@ornek.test', rol: 'magaza', lokler: ['L1'] }, depocu: { e: 'depocu@ornek.test', rol: 'depocu', lokler: ['L2'] }, fason: { e: 'fasontakip@ornek.test', rol: 'fasontakip', lokler: ['L2'] }, onaysiz: { e: 'onaysiz@ornek.test', rol: 'magaza', onay: false }, ortak: { e: 'ortak@ornek.test', rol: 'ortak' } };
const SIFRE = 'sentetik-parola-123';
async function kullanicilar() { for (const [ad, k] of Object.entries(KUL)) { const r = await istek(P.auth, `/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-anahtar`, 'POST', JSON.stringify({ email: k.e, password: SIFRE, returnSecureToken: true }), null);
  k.uid = JSON.parse(r.b).localId; const belge = { rol: k.rol, onay: k.onay !== false, ad: 'Sentetik ' + ad }; if (k.lokler) belge.lokler = k.lokler; if (!k.uid || !(await sunucuYaz('kullanicilar/' + k.uid, belge))) throw new Error('kullanıcı hazırlanamadı ' + ad); } }

// ---------- sayfa sunucusu ----------
const DENEY = `<!doctype html><meta charset="utf-8"><title>bulut2</title>
<script src="/sdk/firebase-app-compat.js"></script><script src="/sdk/firebase-firestore-compat.js"></script><script src="/sdk/firebase-auth-compat.js"></script>
<script type="module">import * as C from '/js/bulut2/cekirdek.mjs'; import { motorOlustur } from '/js/bulut2/motor.mjs'; import { firestoreAdaptor } from '/js/bulut2/firestore-adaptor.mjs';
window.C = C; window.motorOlustur = motorOlustur; window.firestoreAdaptor = firestoreAdaptor; window.hazir = true;</script>`;
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]);
  if (y === '/deney') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(DENEY); }
  const m = y.match(/^\/sdk\/(firebase-(app|firestore|auth)-compat\.js)$/); if (m) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(fs.readFileSync(path.join(SDK_DIR, m[1]))); }
  const mm = y.match(/^\/js\/bulut2\/([a-z-]+\.mjs)$/); if (mm) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(fs.readFileSync(path.join(ROOT, 'js/bulut2', mm[1]))); }
  res.writeHead(404); res.end(); }).listen(0, '127.0.0.1'); _srv = srv;
await new Promise(r => srv.once('listening', r)); const U = `http://127.0.0.1:${srv.address().port}`;
const br = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1'], ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) }); _br = br;
const AG = { gecen: [], engellenen: [] };
async function baglam() { const ctx = await br.newContext({ serviceWorkers: 'block' });
  await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') { AG.gecen.push(u.href); return r.continue(); } AG.engellenen.push(u.hostname); return r.abort('blockedbyclient'); });
  return ctx; }

// ---------- sentetik veri + cihaz ----------
const ALANLAR = { listeler: ['cariler', 'hesaplar', 'hareketler', 'urunler', 'satislar', 'transferler', 'hammadde', 'isemirleri'], skalerler: ['firma'] };
function veri() { return { firma: 'Sentetik Tekstil',
  cariler: [{ id: 9001, ad: 'Müşteri A', tip: 'musteri', bakiye: 500 }, { id: 9002, ad: 'Müşteri B', tip: 'musteri', bakiye: 300 }],
  hammadde: [{ id: 7001, ad: 'Kumaş', stok: 100 }], isemirleri: [],
  hesaplar: [{ id: 9101, ad: 'Nakit L1', tur: 'nakit', lokId: 'L1', bakiye: 1000 }, { id: 9102, ad: 'Nakit L2', tur: 'nakit', lokId: 'L2', bakiye: 200 }],
  hareketler: [], satislar: [], transferler: [],
  urunler: [{ id: 9201, ad: 'Gömlek', renkler: [{ ad: 'Siyah', rid: 'r_s', loklar: { L1: 10, L2: 0 } }, { ad: 'Beyaz/Gri', rid: 'r_b', loklar: { L1: 4 } }] }] }; }
const KUR = async ([o, PROJE, fsP, auP, ALANLAR]) => {
  await new Promise(r => { const t = () => window.hazir ? r() : setTimeout(t, 20); t(); });
  firebase.initializeApp({ apiKey: 'demo-anahtar', projectId: PROJE, appId: '1:000:web:demo' }); const fs = firebase.firestore(); fs.useEmulator('127.0.0.1', fsP); firebase.auth().useEmulator('http://127.0.0.1:' + auP, { disableWarnings: true });
  window.kalicilik = 'kapali'; if (o.kalici) { try { await fs.enablePersistence({ synchronizeTabs: true }); window.kalicilik = 'acik'; } catch (x) { window.kalicilik = x.code; } }
  await firebase.auth().signInWithEmailAndPassword(o.e, o.s); const uid = firebase.auth().currentUser.uid;
  const kayitli = localStorage.getItem('test_db'); window.db = kayitli ? JSON.parse(kayitli) : (o.db || { cariler: [], hesaplar: [], hareketler: [], urunler: [], satislar: [], transferler: [], hammadde: [], isemirleri: [], firma: '' });
  window.fs = fs; window.FV = firebase.firestore.FieldValue; window.uid = uid;
  window.ad = firestoreAdaptor({ fs, FieldValue: firebase.firestore.FieldValue, Timestamp: firebase.firestore.Timestamp, FieldPath: firebase.firestore.FieldPath, iid: 'iqbasics', ozetTurleri: C.rolOzetTurleri(o.rol), listeSuzgec: C.rolListeSuzgec(o.rol) });
  window.commit = 0; const WB = firebase.firestore.WriteBatch.prototype, oc = WB.commit; WB.commit = function (...a) { window.commit++; return oc.apply(this, a); };
  window.m = motorOlustur({ adaptor: window.ad, depo: { oku: k => localStorage.getItem(k), yaz: (k, v) => localStorage.setItem(k, v) }, cihaz: o.cihaz, kul: uid,
    alanlar: ALANLAR, dinlenecek: C.rolAlanlari(o.rol, ALANLAR), izinli: C.rolIzinli(o.rol), dbAl: () => window.db,
    kancalar: { uygulandi: () => { localStorage.setItem('test_db', JSON.stringify(window.db)); } } });
  window.kaydet = (a, ek) => { localStorage.setItem('test_db', JSON.stringify(window.db)); return window.m.yakala(a, ek); };
  window.is = {
    tahsilat(cid, hid, t) { const c = db.cariler.find(x => x.id === cid), h = db.hesaplar.find(x => x.id === hid); c.bakiye -= t; h.bakiye += t; db.hareketler.push({ id: 'hr-' + Math.random().toString(36).slice(2, 10), cariId: cid, tip: 'tahsilat', tutar: t, hesapId: hid, yon: 'in', tarih: Date.now() }); return kaydet('tahsilat', { tur: 'tahsilat', cariAnahtar: 'c|' + cid + '|bakiye', kasaAnahtar: 'h|' + hid + '|bakiye', kesik: 0 }); },
    satis(lok, rid, adet, cid) { const r = db.urunler[0].renkler.find(x => x.rid === rid); r.loklar[lok] = (r.loklar[lok] || 0) - adet; db.cariler.find(x => x.id === cid).bakiye += adet * 100;
      db.satislar.push({ id: 's-' + Math.random().toString(36).slice(2, 10), mid: cid, lokId: lok, tarih: Date.now(), kalemler: [{ rid, mik: adet, fiyat: 100 }], tutar: adet * 100 }); return kaydet('satış', { tur: 'satis' }); },
    transfer(rid, adet, k, h) { const r = db.urunler[0].renkler.find(x => x.rid === rid); r.loklar[k] -= adet; r.loklar[h] = (r.loklar[h] || 0) + adet; db.transferler.push({ id: 't-' + Math.random().toString(36).slice(2, 10), kaynak: k, hedef: h, kalemler: [{ rid, adet }], durum: 'teslim' }); return kaydet('transfer', { tur: 'transfer' }); } };
  const r = await window.m.baslat({ mod: o.mod }); return { mod: r.mod, uid, kalicilik: window.kalicilik };
};
async function cihaz(kim, { db = null, mod = 'otomatik', kalici = false, ctx = null, ad = kim } = {}) {
  const c = ctx || await baglam(); const p = await c.newPage(); const hatalar = []; p.on('pageerror', e => hatalar.push(e.message)); await p.goto(U + '/deney');
  const r = await p.evaluate(KUR, [{ e: KUL[kim].e, s: SIFRE, rol: KUL[kim].rol, db, mod, kalici, cihaz: ad }, PROJE, P.firestore, P.auth, ALANLAR]);
  return { ctx: c, p, r, hatalar, kim }; }
const bak = (C, ifade) => C.p.evaluate(ifade);
async function bekleKosul(fn, ms = 15000) { const s = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - s > ms) return false; await bekle(100); } }
const sakinlik = (C) => bekleKosul(() => C.p.evaluate(() => m.durum().bekleyen === 0 && m.durum().reddedilen === 0));
const kapatCihaz = async (...cs) => { for (const C of cs) { try { await Promise.race([C.p.evaluate(() => firebase.app().delete()), bekle(4000)]); } catch (e) { /* kapalı */ } await C.ctx.close().catch(() => {}); } };
async function kur2(ikinci = 'admin2', { kalici = false } = {}) { if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
  const A = await cihaz('admin', { db: veri(), mod: 'yukle', kalici }); await sakinlik(A);
  const B = await cihaz(ikinci, { db: { cariler: [], hesaplar: [], hareketler: [], urunler: [], satislar: [], transferler: [], hammadde: [], isemirleri: [], firma: '' }, mod: 'katil', kalici });
  await bekleKosul(() => B.p.evaluate(() => (db.urunler[0] && db.urunler[0].renkler[0].loklar && db.urunler[0].renkler[0].loklar.L1 === 10 && db.cariler.length === 2) || false)); return { A, B }; }
const SONUC = {}; const SECIM = process.env.IQ_DENEY ? process.env.IQ_DENEY.split(',') : null; const secili = (k) => !SECIM || SECIM.includes(k);
async function tekrarla(kod, ad, n, tek) { const s = { ok: 0, bad: 0, notlar: [] }; for (let i = 0; i < n; i++) { let r; try { r = await tek(i); } catch (e) { r = { ok: false, not: 'HATA ' + String(e && e.message).slice(0, 300) }; } if (r.ok) s.ok++; else { s.bad++; if (s.notlar.length < 3) s.notlar.push(r.not); } }
  SONUC[kod] = s; T(`${kod} ${ad} — ${s.ok}/${n} tekrar`, s.bad === 0, s.notlar); }

// ================= E1 ilk yükleme ve katılım =================
if (secili('E1')) { const { A, B } = await kur2(); const n = await say('islemler');
  const v = [await ozetOku('c|9001|bakiye'), await ozetOku('h|9101|bakiye'), await ozetOku('u|9201|r%3Ar_s|L1'), await ozetOku('u|9201|r%3Ar_b|L1')];
  T('E1 ilk yükleme: işlem defteri + özetler (kuruş / binde bir) + kayıt belgeleri sunucuda', n >= 1 && v.join() === '50000,100000,10000,4000' && await say('k_cariler') === 2 && await say('k_urunler') === 1, { n, v });
  const bb = await bak(B, () => ({ c: db.cariler.map(c => c.bakiye), h: db.hesaplar.map(h => h.bakiye), f: db.firma, ad: db.urunler[0].renkler[1].ad }));
  T('E1 ikinci cihaz katıldı: bakiyeler, stok, ayar ve "/" içeren renk adı doğru', bb.c.join() === '500,300' && bb.h.join() === '1000,200' && bb.f === 'Sentetik Tekstil' && bb.ad === 'Beyaz/Gri', bb);
  const yaz0 = await bak(B, () => window.commit); await bekle(1500);
  T('E1 katılan cihaz hiçbir şey YAZMADI (dinleyici geri yazımı yok)', yaz0 === 0 && await bak(B, () => window.commit) === 0, yaz0);
  await kapatCihaz(A, B); }

// ================= E2 S2b — dinleyici geri yazması / domenler arası tutarlılık (mağaza + yönetici) =================
if (secili('E2')) await tekrarla('E2', 'S2b: mağaza tahsilatı (cari + kasa + hareket) ile yöneticinin aynı anda cari düzeltmesi', N, async () => {
  const { A, B: M } = await kur2('magaza');
  const m0 = await bak(M, () => window.commit), a0 = await bak(A, () => window.commit);
  await bak(M, () => is.tahsilat(9001, 9101, 50));
  await bak(A, () => { const c = db.cariler.find(x => x.id === 9002); c.bakiye = 777; c.ad = 'B yeni'; return kaydet('cari düzelt'); });
  await sakinlik(M); await sakinlik(A); await bekle(1200);
  const s = [await ozetOku('c|9001|bakiye'), await ozetOku('h|9101|bakiye'), await ozetOku('c|9002|bakiye')];
  const a = await bak(A, () => ({ c: db.cariler.map(c => c.bakiye), h: db.hesaplar.map(h => h.bakiye), hr: db.hareketler.length, ad: db.cariler[1].ad }));
  const mm = await bak(M, () => ({ c: db.cariler.map(c => c.bakiye), ad: db.cariler.find(x => x.id === 9002).ad }));
  const yazM = await bak(M, () => window.commit) - m0, yazA = await bak(A, () => window.commit) - a0; const hr = await say('k_hareketler'); await kapatCihaz(A, M);
  const tamam = s.join() === '45000,105000,77700' && a.c.join() === '450,777' && a.h.join() === '1050,200' && a.hr === 1 && mm.c.join() === '450,777' && mm.ad === 'B yeni' && yazM === 1 && yazA === 1 && hr === 1;
  return { ok: tamam, not: JSON.stringify({ s, a, mm, yazM, yazA, hr }) }; });

// ================= E3 S2c — çevrimdışı cihaz eski veriyle başkasının yazımını SİLMEZ =================
if (secili('E3')) await tekrarla('E3', 'S2c: A çevrimdışı tahsilat, B aynı belgeye (cari 9002) yazar, A bağlanır', N, async () => {
  const { A, B } = await kur2(); await bak(A, () => fs.disableNetwork());
  await bak(A, () => is.tahsilat(9001, 9101, 50));
  await bak(B, () => { db.cariler.find(x => x.id === 9002).bakiye = 777; return kaydet('B düzelt'); }); await sakinlik(B);
  const ara = await ozetOku('c|9002|bakiye'); await bak(A, () => fs.enableNetwork()); await sakinlik(A); await bekle(1200);
  const s = [await ozetOku('c|9001|bakiye'), await ozetOku('c|9002|bakiye'), await ozetOku('h|9101|bakiye')];
  const a = await bak(A, () => db.cariler.map(c => c.bakiye).join()), b = await bak(B, () => db.cariler.map(c => c.bakiye).join() + '|' + db.hareketler.length); await kapatCihaz(A, B);
  return { ok: ara === 77700 && s.join() === '45000,77700,105000' && a === '450,777' && b === '450,777|1', not: JSON.stringify({ ara, s, a, b }) }; });

// ================= E4 S2e — çakışan iki cihaz, bakiye etkisi kaybolmaz =================
if (secili('E4')) await tekrarla('E4', 'S2e: B çevrimdışıyken A 9001\'den 100, B 9002\'den 50 tahsil eder; B bağlanır', N, async () => {
  const { A, B } = await kur2(); await bak(B, () => fs.disableNetwork());
  await bak(A, () => is.tahsilat(9001, 9101, 100)); await sakinlik(A);
  await bak(B, () => is.tahsilat(9002, 9101, 50)); await bak(B, () => fs.enableNetwork()); await sakinlik(B); await bekle(1500);
  const s = [await ozetOku('c|9001|bakiye'), await ozetOku('c|9002|bakiye'), await ozetOku('h|9101|bakiye')];
  const a = await bak(A, () => [db.cariler.map(c => c.bakiye).join(), db.hesaplar[0].bakiye, db.hareketler.length].join('|')), b = await bak(B, () => [db.cariler.map(c => c.bakiye).join(), db.hesaplar[0].bakiye, db.hareketler.length].join('|'));
  const dg = await bak(A, async () => { const r = await m.dogrulaSunucu(C.dogrula); return r.tamam; }); await kapatCihaz(A, B);
  return { ok: s.join() === '40000,25000,115000' && a === '400,250|1150|2' && b === a && dg, not: JSON.stringify({ s, a, b, dg }) }; });

// ================= E5 aynı işlem birden çok gönderiliyor =================
if (secili('E5')) await tekrarla('E5', 'aynı işlem kimliği 3 kez gönderildi (doğrudan adaptörle) → sunucuda BİR kez', Math.max(3, Math.ceil(N / 2)), async () => {
  const { A, B } = await kur2(); const r = await bak(A, async () => { const op = { id: 'i-tekrar-' + Math.random().toString(36).slice(2), grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: uid, cihaz: 'A', tarih: Date.now(), aciklama: 'tekrar', lokId: null,
    etki: { 'c|9001|bakiye': -1000, 'h|9101|bakiye': 1000 }, anahtarlar: ['c|9001|bakiye', 'h|9101|bakiye'], kayitlar: [], skalerler: [] };
    const x = []; x.push((await ad.uygula(op)).sonuc); x.push((await ad.uygula(op)).sonuc); x.push((await ad.uygula(op)).sonuc); return x; });
  const s = [await ozetOku('c|9001|bakiye'), await ozetOku('h|9101|bakiye')]; await kapatCihaz(A, B);
  return { ok: r.join() === 'tamam,zaten,zaten' && s.join() === '49000,101000', not: JSON.stringify({ r, s }) }; });

// ================= E6 tarayıcı kapanıp açılıyor (kuyrukta işlem varken) =================
if (secili('E6')) for (const kalici of [true, false]) await tekrarla(kalici ? 'E6a' : 'E6b', `çevrimdışı tahsilat → sekme kapandı → yeniden açıldı (SDK kalıcılığı ${kalici ? 'AÇIK: işlem SDK kuyruğunda da var' : 'KAPALI: yalnız uygulama kuyruğunda'})`, Math.max(3, Math.ceil(N / 2)), async () => {
  if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
  const A = await cihaz('admin', { db: veri(), mod: 'yukle', kalici }); await sakinlik(A); const n0 = await say('islemler');
  await bak(A, () => fs.disableNetwork()); await bak(A, () => is.tahsilat(9001, 9101, 25)); const kuyrukta = await bak(A, () => m.durum().bekleyen); await A.p.close();
  const A2 = await cihaz('admin', { ctx: A.ctx, kalici }); await sakinlik(A2); await bekle(1500);
  const s = [await ozetOku('c|9001|bakiye'), await ozetOku('h|9101|bakiye')]; const n1 = await say('islemler'); const d = await bak(A2, () => ({ b: m.durum().bekleyen, son: m.durum().son.map(x => x.sonuc), k: window.kalicilik, c: db.cariler[0].bakiye }));
  await kapatCihaz(A2);
  return { ok: kuyrukta === 1 && A2.r.mod === 'otomatik' && s.join() === '47500,102500' && n1 === n0 + 1 && d.b === 0 && d.c === 475 && (!kalici || d.k === 'acik'), not: JSON.stringify({ kuyrukta, mod: A2.r.mod, s, n0, n1, d }) }; });

// ================= E7 eşzamanlı satış + transfer; mağazanın başka lokasyondan satışı reddedilir =================
if (secili('E7')) await tekrarla('E7', 'mağaza (L1) çevrimdışı satış + yönetici transferi L1→L2 aynı stoktan; mağazanın L2 satışı reddedilir', Math.max(3, Math.ceil(N / 2)), async () => {
  const { A, B: M } = await kur2('magaza'); await bak(M, () => fs.disableNetwork());
  await bak(M, () => is.satis('L1', 'r_s', 3, 9001)); await bak(A, () => is.transfer('r_s', 2, 'L1', 'L2')); await sakinlik(A);
  await bak(M, () => fs.enableNetwork()); await sakinlik(M); await bekle(1200);
  const s = [await ozetOku('u|9201|r%3Ar_s|L1'), await ozetOku('u|9201|r%3Ar_s|L2'), await ozetOku('c|9001|bakiye')];
  const a = await bak(A, () => [db.urunler[0].renkler[0].loklar.L1, db.urunler[0].renkler[0].loklar.L2, db.satislar.length, db.transferler.length].join());
  await bak(M, () => is.satis('L2', 'r_s', 1, 9002)); const red = await bekleKosul(() => bak(M, () => m.durum().reddedilen === 1 ? m.durum().kuyruk.find(x => x.durum === 'reddedildi').hata : false)); await bekle(1200);
  const s2 = [await ozetOku('u|9201|r%3Ar_s|L2'), await ozetOku('c|9002|bakiye')]; const ml = await bak(M, () => [db.urunler[0].renkler[0].loklar.L2, db.cariler.find(x => x.id === 9002).bakiye].join()); await kapatCihaz(A, M);
  return { ok: s.join() === '5000,2000,80000' && a === '5,2,1,1' && /permission/.test(red || '') && s2.join() === '2000,30000' && ml === '2,300', not: JSON.stringify({ s, a, red, s2, ml }) }; });

// ================= E8 yetki ihlalleri (motoru atlayan doğrudan SDK yazımları) =================
if (secili('E8')) { if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
  const A = await cihaz('admin', { db: veri(), mod: 'yukle' }); await sakinlik(A);
  // ret kodunu SAYFA İÇİNDE okur (FirebaseError.code); mesaj metnine bakılmaz
  const dene = (C, f) => C.p.evaluate(`(${f.toString()})().then(() => 'izin', e => e && e.code === 'permission-denied' ? 'red' : 'hata:' + (e && e.code) + ' ' + String(e).slice(0, 100))`);
  const opYap = (kim, etki, ek = {}) => `({ id: 'i-ihlal-' + Math.random().toString(36).slice(2), grup: 'g', parca: 1, parcaSayisi: 1, surum: 1, kul: uid, cihaz: '${kim}', tarih: Date.now(), aciklama: 'ihlal', lokId: null, etki: ${JSON.stringify(etki)}, anahtarlar: ${JSON.stringify(Object.keys(etki))}, kayitlar: [], skalerler: [], ...${JSON.stringify(ek)} })`;
  const kokJ = `fs.collection('isletme').doc('iqbasics')`;
  T('V1 işlemsiz özet yazımı (bakiyeyi doğrudan değiştirme) REDDEDİLİR', await dene(A, new Function(`return ${kokJ}.collection('ozet').doc('c|9001|bakiye').set({ deger: 1, son: 'yok', t: 'c', z: FV.serverTimestamp() })`)) === 'red');
  T('V2 işlemdeki etkiden FARKLI artış REDDEDİLİR (−100 yazıp −200 düşmek)', await dene(A, new Function(`const op=${opYap('A', { 'c|9001|bakiye': -100 })}; const b=fs.batch(); const k=${kokJ}; b.set(k.collection('islemler').doc(op.id), {id:op.id,kul:uid,etki:op.etki,anahtarlar:op.anahtarlar,kayitlar:[],skalerler:[],zaman:FV.serverTimestamp()}); b.set(k.collection('ozet').doc('c|9001|bakiye'), {deger:FV.increment(-200),son:op.id,t:'c',z:FV.serverTimestamp()},{merge:true}); return b.commit();`)) === 'red');
  T('V3 işlem iki anahtar bildirip yalnız birini güncellerse (kısmi uygulama) REDDEDİLİR', await dene(A, new Function(`const op=${opYap('A', { 'c|9001|bakiye': -100, 'h|9101|bakiye': 100 })}; const b=fs.batch(); const k=${kokJ}; b.set(k.collection('islemler').doc(op.id), {id:op.id,kul:uid,etki:op.etki,anahtarlar:op.anahtarlar,kayitlar:[],skalerler:[],zaman:FV.serverTimestamp()}); b.set(k.collection('ozet').doc('c|9001|bakiye'), {deger:FV.increment(-100),son:op.id,t:'c',z:FV.serverTimestamp()},{merge:true}); return b.commit();`)) === 'red');
  const varOlan = await A.p.evaluate(() => m.durum().son[0].id);
  T('V4 işlem defteri DEĞİŞTİRİLEMEZ (güncelleme)', await dene(A, new Function(`return ${kokJ}.collection('islemler').doc('${varOlan}').update({ aciklama: 'değişti' })`)) === 'red');
  T('V4 işlem defteri SİLİNEMEZ', await dene(A, new Function(`return ${kokJ}.collection('islemler').doc('${varOlan}').delete()`)) === 'red');
  T('V5 zamanı sunucu zamanı olmayan işlem REDDEDİLİR', await dene(A, new Function(`const op=${opYap('A', { 'c|9001|bakiye': -100 })}; const b=fs.batch(); const k=${kokJ}; b.set(k.collection('islemler').doc(op.id), {id:op.id,kul:uid,etki:op.etki,anahtarlar:op.anahtarlar,kayitlar:[],skalerler:[],zaman:new Date(0)}); b.set(k.collection('ozet').doc('c|9001|bakiye'), {deger:FV.increment(-100),son:op.id,t:'c',z:FV.serverTimestamp()},{merge:true}); return b.commit();`)) === 'red');
  T('V6 başkası adına (kul ≠ oturum) işlem REDDEDİLİR', await A.p.evaluate(new Function(`return ad.uygula({...${opYap('A', { 'c|9001|bakiye': -100 })}, kul: 'baska-uid'}).then(r => r.sonuc)`)) === 'red');
  T('V7 işlemsiz kayıt yazımı REDDEDİLİR', await dene(A, new Function(`return ${kokJ}.collection('k_cariler').doc('9001').set({ j: '{}', _op: 'yok', _m: 1, z: FV.serverTimestamp() })`)) === 'red');
  const M = await cihaz('magaza'); const D = await cihaz('depocu'); const X = await cihaz('onaysiz');
  const uyg = (C, etki, kayitlar = [], ek = {}) => C.p.evaluate(new Function(`return ad.uygula({...${opYap(C.kim, etki)}, kayitlar: ${JSON.stringify(kayitlar)}, ...${JSON.stringify(ek)}}).then(r => r.sonuc)`));
  const THS = (c, h, kesik = 0) => ({ tur: 'tahsilat', cariAnahtar: c, kasaAnahtar: h, kesik });
  T('V8 mağaza kendi lokasyonunun kasasına (L1) tahsilat yazabilir', await uyg(M, { 'c|9001|bakiye': -500, 'h|9101|bakiye': 500 }, [], THS('c|9001|bakiye', 'h|9101|bakiye')) === 'tamam');
  T('V8 mağaza BAŞKA lokasyonun kasasına (L2) yazamaz', await uyg(M, { 'c|9001|bakiye': -500, 'h|9102|bakiye': 500 }, [], THS('c|9001|bakiye', 'h|9102|bakiye')) === 'red');
  T('V17 mağaza tür bildirmeden (genel) cari borcu DÜŞÜREMEZ ve kasaya yazamaz', await uyg(M, { 'c|9001|bakiye': -500, 'h|9101|bakiye': 500 }) === 'red' && await uyg(M, { 'c|9001|bakiye': -500 }) === 'red');
  T('V18 tahsilatta kasa artışı cari düşüşüyle EŞLEŞMELİ (cari −300, kasa +500 reddedilir)', await uyg(M, { 'c|9001|bakiye': -300, 'h|9101|bakiye': 500 }, [], THS('c|9001|bakiye', 'h|9101|bakiye')) === 'red');
  T('V19 kesikli tahsilat: cari −600 = kasa +500 + kesik 100, kesikToplam +100 kabul', await uyg(M, { 'c|9001|bakiye': -600, 'h|9101|bakiye': 500, 'c|9001|kesikToplam': 100 }, [], THS('c|9001|bakiye', 'h|9101|bakiye', 100)) === 'tamam');
  T('V19 kesik bildirilenden fazla kesikToplam artışı reddedilir', await uyg(M, { 'c|9001|bakiye': -600, 'h|9101|bakiye': 500, 'c|9001|kesikToplam': 300 }, [], THS('c|9001|bakiye', 'h|9101|bakiye', 100)) === 'red');
  T('V20 mağaza kasadan PARA ÇIKARAMAZ (h −100, satış türüyle bile)', await uyg(M, { 'h|9101|bakiye': -100 }, [], { tur: 'satis' }) === 'red');
  { const GID = { tur: 'gider' };
    T('V38 v212 mağaza kendi lokasyonunun kasasından (L1) "gider" türüyle masraf yazar (h −100, hareket kaydıyla)', await uyg(M, { 'h|9101|bakiye': -100 }, [{ L: 'hareketler', id: 'hr-mm1', j: '{"id":"hr-mm1","yon":"out","tutar":1,"tur":"Gider"}' }], GID) === 'tamam');
    T('V38 mağaza BAŞKA lokasyonun kasasından (L2) masraf yazamaz', await uyg(M, { 'h|9102|bakiye': -100 }, [], GID) === 'red');
    T('V38 masraf işlemine cari / stok / ikinci anahtar eklenemez', await uyg(M, { 'h|9101|bakiye': -100, 'c|9001|bakiye': 100 }, [], GID) === 'red' && await uyg(M, { 'h|9101|bakiye': -100, 'u|9201|r%3Ar_s|L1': -1000 }, [], GID) === 'red');
    T('V38 masraf kasayı EKSİYE düşüremez (bakiyeden fazla çıkış reddedilir)', await uyg(M, { 'h|9101|bakiye': -99999999 }, [], GID) === 'red');
    T('V38 "gelir" türüyle ya da kasaya ARTI yazarak masraf girilemez; depocu masraf yazamaz', await uyg(M, { 'h|9101|bakiye': -100 }, [], { tur: 'gelir' }) === 'red'
      && await uyg(M, { 'h|9101|bakiye': 100 }, [], GID) === 'red' && await uyg(D, { 'h|9102|bakiye': -100 }, [], GID) === 'red'); }
  T('V21 çek/POS tahsilatı (kasasız) çek kaydı OLMADAN reddedilir, çek kaydıyla kabul', await uyg(M, { 'c|9001|bakiye': -200 }, [], { tur: 'tahsilatCek', cariAnahtar: 'c|9001|bakiye', kasaAnahtar: null, kesik: 0 }) === 'red'
    && await uyg(M, { 'c|9001|bakiye': -200 }, [{ L: 'cekler', id: 'cek-m1', j: '{"id":"cek-m1","tutar":200}' }], { tur: 'tahsilatCek', cariAnahtar: 'c|9001|bakiye', kasaAnahtar: null, kesik: 0 }) === 'tamam');
  T('V9 mağaza L1 stoğunu düşebilir, L2 stoğunu düşemez', await uyg(M, { 'u|9201|r%3Ar_s|L1': -1000 }) === 'tamam' && await uyg(M, { 'u|9201|r%3Ar_s|L2': -1000 }) === 'red');
  T('V10 depocu cari bakiyesine dokunamaz; kendi lokasyonu (L2) stoğuna dokunabilir', await uyg(D, { 'c|9001|bakiye': 100 }) === 'red' && await uyg(D, { 'u|9201|r%3Ar_s|L2': 1000 }) === 'tamam');
  const v11 = [await uyg(X, { 'c|9001|bakiye': 100 }, [], { tur: 'satis' }), await dene(X, new Function(`return ${kokJ}.collection('k_cariler').get()`))];
  T('V11 onaysız kullanıcı hiçbir işlem yapamaz ve kayıt okuyamaz', v11.join() === 'red,red', v11);
  const v12 = [await dene(M, new Function(`return ${kokJ}.collection('ozet').doc('h|9101|bakiye').get({source:'server'})`)), await dene(M, new Function(`return ${kokJ}.collection('k_hesaplar').get({source:'server'})`)),
    await dene(M, new Function(`return ${kokJ}.collection('islemler').doc('${varOlan}').get({source:'server'})`)), await dene(M, new Function(`return ${kokJ}.collection('ozet').where('t','in',['h']).get({source:'server'})`))];
  T('V12 mağaza kasa BAKİYESİNİ okuyamaz (tek belge ve sorgu); hesap LİSTESİNİ okur; yönetici işlemlerini okuyamaz', v12.join() === 'red,izin,red,red', v12);
  T('V12 mağazanın özet dinleyicisi (cari + stok türleri) çalışıyor, dinleyici hatası yok', await M.p.evaluate(() => Object.keys(m.durum().dinleyiciHatalari).length === 0 && db.cariler.length >= 2), await M.p.evaluate(() => ({ h: m.durum().dinleyiciHatalari, n: db.cariler.length })));
  const hj = JSON.stringify({ id: 'hr-m1', cariId: 9001, tip: 'tahsilat', tutar: 5 });
  T('V13 mağaza yeni hareket kaydı OLUŞTURABİLİR, var olanı DEĞİŞTİREMEZ', await uyg(M, { 'c|9001|bakiye': -500, 'h|9101|bakiye': 500 }, [{ L: 'hareketler', id: 'hr-m1', j: hj }], THS('c|9001|bakiye', 'h|9101|bakiye')) === 'tamam' && await uyg(M, { 'c|9001|bakiye': -1, 'h|9101|bakiye': 1 }, [{ L: 'hareketler', id: 'hr-m1', j: hj.replace('5', '9') }], THS('c|9001|bakiye', 'h|9101|bakiye')) === 'red');
  T('V14 depocu cari KAYDI yazamaz; mağaza rol tablosunu (rolAyar) yazamaz', await uyg(D, {}, [{ L: 'cariler', id: '9001', j: '{"id":9001,"ad":"x"}' }]) === 'red'
    && await M.p.evaluate(new Function(`return ad.uygula({...${opYap('M', {})}, skalerler: [{ ad: 'rolAyar', j: '{}' }]}).then(r => r.sonuc)`)) === 'red');
  T('V15 13+ anahtarlı işlem yönetici dışında REDDEDİLİR (kısmi uygulama denetimi 12 anahtarla sınırlı)', await uyg(M, Object.fromEntries(Array.from({ length: 13 }, (_, i) => ['u|9201|r%3Ar_s|L1'.replace('9201', String(9201 + i)), -1]))) === 'red');
  // ---- fason takipçi: en az yetki ----
  await A.p.evaluate(() => { db.cariler.push({ id: 9005, ad: 'Fason Kesim', tip: 'fason', bakiye: 0 }); return kaydet('fason cari'); }); await sakinlik(A);
  const FT = await cihaz('fason'); const URT = { tur: 'uretim' };
  const ie = JSON.stringify({ id: 7101, urun: 'x', duraklar: [{ ad: 'Kesim', fasonId: 9005 }] });
  T('V22 fason takipçi ÜRETİM işlemiyle hammadde düşer ve iş emri kaydı yazar', await uyg(FT, { 'm|7001|-|-': -1000 }, [{ L: 'isemirleri', id: '7101', j: ie }], URT) === 'tamam');
  T('V22 fason takipçi aynı düşümü "genel" türle yapamaz', await uyg(FT, { 'm|7001|-|-': -1000 }) === 'red');
  const IEK = [{ L: 'isemirleri', id: '7101', j: ie }];
  T('V23 fason takipçi FASON carisine üretim borcunu iş emri kaydıyla yazar; MÜŞTERİ carisine yazamaz', await uyg(FT, { 'c|9005|bakiye': 2000 }, IEK, URT) === 'tamam' && await uyg(FT, { 'c|9001|bakiye': 2000 }, IEK, URT) === 'red');
  T('V23 fason takipçi İŞ EMRİ KAYDI OLMADAN fason borcu yazamaz (üretim türüyle bile)', await uyg(FT, { 'c|9005|bakiye': 2000 }, [], URT) === 'red');
  T('V24 fason takipçi kendi lokasyonuna (L2) mamul girer; başka lokasyona (L1) giremez; mamul DÜŞEMEZ', await uyg(FT, { 'u|9201|r%3Ar_s|L2': 3000 }, [], URT) === 'tamam'
    && await uyg(FT, { 'u|9201|r%3Ar_s|L1': 3000 }, [], URT) === 'red' && await uyg(FT, { 'u|9201|r%3Ar_s|L2': -1000 }, [], URT) === 'red');
  T('V25 fason takipçi kasaya ve satış kaydına dokunamaz', await uyg(FT, { 'h|9101|bakiye': 100 }, [], URT) === 'red' && await uyg(FT, {}, [{ L: 'satislar', id: 's-x', j: '{"id":"s-x"}' }], URT) === 'red');
  T('V26 fason takipçi hammadde KARTINI yalnız üretim işlemiyle yazar', await uyg(FT, {}, [{ L: 'hammadde', id: '7001', j: '{"id":7001,"ad":"Kumaş"}' }], URT) === 'tamam' && await uyg(FT, {}, [{ L: 'hammadde', id: '7001', j: '{"id":7001,"ad":"Kumaş2"}' }]) === 'red');
  const v27 = [await dene(FT, new Function(`return ${kokJ}.collection('k_cariler').where('q_tip','==','fason').get({source:'server'})`)), await dene(FT, new Function(`return ${kokJ}.collection('k_cariler').get({source:'server'})`)),
    await dene(FT, new Function(`return ${kokJ}.collection('ozet').doc('c|9005|bakiye').get({source:'server'})`))];
  T('V27 fason takipçi YALNIZ fason cari kayıtlarını okur (süzgeçli sorgu); bütün cariler ve cari bakiyesi okunamaz', v27.join() === 'izin,red,red', v27);
  T('V27 fason takipçinin dinleyicileri (fason süzgeçli cariler dahil) hatasız; cihazda yalnız fason cari var', await FT.p.evaluate(() => Object.keys(m.durum().dinleyiciHatalari).length === 0 && db.cariler.length === 1 && db.cariler[0].tip === 'fason'), await FT.p.evaluate(() => ({ h: m.durum().dinleyiciHatalari, c: db.cariler.map(c => c.tip) })));
  await kapatCihaz(FT);
  const s = [await ozetOku('c|9001|bakiye'), await ozetOku('h|9101|bakiye'), await ozetOku('h|9102|bakiye')];
  T('V16 reddedilen hiçbir girişim sunucuda iz bırakmadı (yalnız izinli işlemler uygulandı: V8, V13, V19, V21, V38)', s.join() === '48200,101400,20000' && await ozetOku('c|9001|kesikToplam') === 100, s);
  // ---- v183: FİZİKSEL STOK EKSİYE DÜŞMEZ (kural), rezerve kovası lokasyon yetkisi, kırık parça (beden) kovası ----
  const SK1 = 'u|9201|r%3Ar_s|L1', st1 = await ozetOku(SK1);
  T(`V31 YÖNETİCİ bile stoğu eksiye düşüremez (L1 ${st1 / 1000} → −1) → RED`, await uyg(A, { [SK1]: -(st1 + 1000) }, [], { tur: 'stok' }) === 'red' && await ozetOku(SK1) === st1);
  T('V31 stoğun tamamı düşülebilir (→ 0) ve geri girilebilir', await uyg(A, { [SK1]: -st1 }, [], { tur: 'stok' }) === 'tamam' && await ozetOku(SK1) === 0 && await uyg(A, { [SK1]: st1 }, [], { tur: 'stok' }) === 'tamam');
  const SP = (id, lok) => [{ L: 'musSiparis', id, j: JSON.stringify({ id, tip: 'siparis', lokId: lok, mid: 9001, satirlar: [{ uid: 9201, renk: 'Siyah', rid: 'r_s', istenen: 1, teslim: 0, rezerve: 1, fiyat: 100 }], durum: 'hazir' }) }];
  /* v184 iş kararı: rezervasyon YALNIZ yönetici onayıyla (admin / ortak) — mağaza sipariş açar ama stok ayıramaz (v183'te kendi lokasyonunda ayırabiliyordu) */
  const OR = await cihaz('ortak');
  T('V32 mağaza KENDİ lokasyonunda (L1) bile stoğu siparişe AYIRAMAZ (L1 → L1~R) → RED (v184: rezervasyon yönetici onayıyla)', await uyg(M, { [SK1]: -1000, 'u|9201|r%3Ar_s|L1~R': 1000 }, SP('sp-1', 'L1'), { tur: 'siparis' }) === 'red' && await ozetOku('u|9201|r%3Ar_s|L1~R') === 0);
  T('V32 ORTAK rezervasyonu onaylayabilir (L1 → L1~R) → kabul', await uyg(OR, { [SK1]: -1000, 'u|9201|r%3Ar_s|L1~R': 1000 }, SP('sp-1', 'L1'), { tur: 'siparis' }) === 'tamam' && await ozetOku('u|9201|r%3Ar_s|L1~R') === 1000);
  T('V32 mağaza rezerveyi teslimde AZALTABİLİR (L1~R → satış)', await uyg(M, { 'u|9201|r%3Ar_s|L1~R': -1000 }, [], { tur: 'satis' }) === 'tamam');
  T('V32 mağaza rezerve KIRIK kovasını (L1~R~K:M) da artıramaz', await uyg(M, { 'u|9201|r%3Ar_s|L1~R~K%3AM': 1000 }, [], { tur: 'siparis' }) === 'red');
  await uyg(A, { [SK1]: 1000 }, [], { tur: 'stok' });
  T('V33 mağaza BAŞKA lokasyonun (L2) rezerve kovasına yazamaz', await uyg(M, { 'u|9201|r%3Ar_s|L2': -1000, 'u|9201|r%3Ar_s|L2~R': 1000 }, SP('sp-2', 'L2'), { tur: 'siparis' }) === 'red');
  T('V33 rezerve kovası da eksiye düşmez (rezervede 1 varken 2 teslim) → RED', await uyg(A, { 'u|9201|r%3Ar_s|L1~R': -2000 }, [], { tur: 'satis' }) === 'red');
  const KK = 'u|9201|r%3Ar_s|~K%3AM';
  T('V34 kırık parça (beden M) kovası: giriş kabul, eldekinden fazla çıkış RED', await uyg(A, { [KK]: 2000 }, [], { tur: 'stok' }) === 'tamam' && await uyg(M, { [KK]: -3000 }, [], { tur: 'satis' }) === 'red' && await ozetOku(KK) === 2000);
  /* v184: lokasyonu BİLİNMEYEN eski kırık kova ('~K:b', boş lokasyon) yalnız yöneticinindir; lokasyonlu kırık kova lokasyon yetkisiyle */
  const LK = 'u|9201|r%3Ar_s|L1~K%3AM';
  T('V36 mağaza bilinmeyen kırık kovadan (eldekinden az bile) DÜŞEMEZ; yönetici bilinmeyen → L1 aktarır (kirikAktar)', await uyg(M, { [KK]: -1000 }, [], { tur: 'satis' }) === 'red'
    && await uyg(A, { [KK]: -2000, [LK]: 2000 }, [], { tur: 'kirikAktar' }) === 'tamam' && await ozetOku(KK) === 0 && await ozetOku(LK) === 2000);
  T('V36 mağaza KENDİ lokasyonunun kırık kovasından satar; başka lokasyonun (L2) kırık kovasına yazamaz', await uyg(M, { [LK]: -1000 }, [], { tur: 'satis' }) === 'tamam' && await uyg(M, { 'u|9201|r%3Ar_s|L2~K%3AM': 1000 }, [], { tur: 'stok' }) === 'red');
  T('V36 mağaza kendi lokasyonunda seri ↔ kırık dönüşümü (seriDonusum) yazabilir; ortak da', await uyg(M, { [SK1]: -1000, [LK]: 1000 }, [], { tur: 'seriDonusum' }) === 'tamam' && await uyg(OR, { [SK1]: 1000, [LK]: -1000 }, [], { tur: 'seriDonusum' }) === 'tamam');
  await kapatCihaz(OR);
  const EK = 'u|9999|-|L1';
  T('V35 yöneticinin TOPLU İLK YÜKLEMESİ eski eksi stoğu (−3) yeni anahtar olarak taşıyabilir (sıfırlanmaz)', await uyg(A, { [EK]: -3000 }, [], { aciklama: 'ilk yükleme' }) === 'tamam' && await ozetOku(EK) === -3000);
  T('V35 eksideki eski stok AZALTILAMAZ (−3 → −4) ama ARTABİLİR (−3 → −2)', await uyg(A, { [EK]: -1000 }, [], { tur: 'stok' }) === 'red' && await uyg(A, { [EK]: 1000 }, [], { tur: 'stok' }) === 'tamam' && await ozetOku(EK) === -2000);
  T('V35 mağaza "ilk yükleme" diyerek eksi stok OLUŞTURAMAZ', await uyg(M, { 'u|9998|-|L1': -1000 }, [], { aciklama: 'ilk yükleme' }) === 'red');
  await kapatCihaz(A, M, D, X); }

// ================= E10 eski belge yolları (veri/*) — v209: kurallardan kaldırıldı, tamamen kapalı =================
if (secili('E10')) { if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
  const A = await cihaz('admin', { db: veri(), mod: 'yukle' }); await sakinlik(A); const M = await cihaz('magaza', { mod: 'katil' }); await sakinlik(M);
  const dene = (C, f) => C.p.evaluate(`(${f.toString()})().then(() => 'izin', e => e && e.code === 'permission-denied' ? 'red' : 'hata:' + (e && e.code) + ' ' + String(e).slice(0, 100))`);
  const eskiYaz = (d) => new Function(`return fs.collection('isletme').doc('iqbasics').collection('veri').doc('${d}').set({ guncelleme: Date.now(), cariler: [] }, { merge: true })`);
  const eskiOku = (d) => new Function(`return fs.collection('isletme').doc('iqbasics').collection('veri').doc('${d}').get()`);
  /* v209: eski 8 belgeli senkron uygulamadan ve kurallardan KALDIRILDI — veri/* için kural yok: yönetici dahil okuma ve yazma kapalı, bayrak gerekmez */
  const v28 = {}; for (const d of ['stok', 'cari', 'satis', 'kasa', 'cek', 'uretim', 'ayar', 'yonetim', 'baska']) v28[d] = [await dene(A, eskiYaz(d)), await dene(A, eskiOku(d))];
  T('V28 v209: YÖNETİCİ dahil eski 8 belgenin HİÇBİRİ yazılamaz ve okunamaz (stok/cari/satış/kasa/çek/üretim/ayar/yönetim/diğer)', Object.values(v28).every(x => x[0] === 'red' && x[1] === 'red'), v28);
  T('V29 v209: mağaza da eski stok/cari/ayar belgesine yazamaz ve okuyamaz', await dene(M, eskiYaz('stok')) === 'red' && await dene(M, eskiYaz('cari')) === 'red' && await dene(M, eskiYaz('ayar')) === 'red' && await dene(M, eskiOku('stok')) === 'red');
  T('V29 işletme belgesi istemciden yazılamaz (eski kapatma bayrağı dahil)', await dene(A, new Function(`return fs.collection('isletme').doc('iqbasics').set({ eskiKapali: false }, { merge: true })`)) === 'red');
  const n0 = await say('islemler'); const b0 = await ozetOku('c|9001|bakiye'); await A.p.evaluate(() => is.tahsilat(9001, 9101, 25)); await sakinlik(A);
  T('V30 Bulut 2 işlemleri çalışır (tahsilat 1 işlem, bakiye −25)', await say('islemler') === n0 + 1 && await ozetOku('c|9001|bakiye') === b0 - 2500 && await bak(A, () => m.durum().reddedilen) === 0);
  /* v187: güvenilir sunucu kipi — sunucu denetimi zorunluyken ne Bulut 2 işlemi doğrudan yazılır ne de eski (denetimsiz) belgelere yazılır */
  if (!(await sunucuYaz('isletme/iqbasics', { sunucuZorunlu: true }))) throw new Error('bayrak yazılamadı');
  const n1 = await say('islemler'), b1 = await ozetOku('c|9001|bakiye'); await A.p.evaluate(() => is.tahsilat(9001, 9101, 25)); await bekleKosul(() => A.p.evaluate(() => m.durum().bekleyen === 0)); await bekle(500);
  T('V37 sunucuZorunlu=true: yönetici istemcisi Bulut 2 işlemini DOĞRUDAN yazamaz (kural reddi) — işlem, özet, kayıt hiçbiri yazılmadı', await say('islemler') === n1 && await ozetOku('c|9001|bakiye') === b1 && await bak(A, () => m.durum().reddedilen) >= 1, { n: await say('islemler') - n1 });
  T('V37 sunucu kipi bayrağı istemciden kapatılamaz', await dene(A, new Function(`return fs.collection('isletme').doc('iqbasics').set({ sunucuZorunlu: false }, { merge: true })`)) === 'red');
  await sunucuYaz('isletme/iqbasics', { sunucuZorunlu: false });
  await kapatCihaz(A, M); }

// ================= K2 (v194) SATIŞ AYNASI — GERÇEK firestore.v2.rules: mağaza MEVCUT satışın tutarını / kalemlerini değiştiremez; işlem bütünüyle reddedilir =================
if (secili('K2')) { const { A, B } = await kur2('magaza'); const bakA = (C, f, a) => C.p.evaluate(f, a);
  const sid = await bak(B, async () => { is.satis('L1', 'r_s', 1, 9001); await new Promise(r => setTimeout(r, 50)); return db.satislar.slice(-1)[0].id; }); await sakinlik(B);
  const belge = async () => { const r = await istek(P.firestore, `${KOK}/k_satislar/${encodeURIComponent(sid)}`); if (r.s !== 200) return null; const f = JSON.parse(r.b).fields || {}; return { tutar: JSON.parse(f.j.stringValue).tutar, q_tutar: f.q_tutar && +f.q_tutar.integerValue, q_kalem: f.q_kalem && f.q_kalem.stringValue, depo: JSON.parse(f.j.stringValue).depoCheck || null }; };
  const b0 = await belge();
  T('K2.1 mağazanın YENİ satışı kabul edildi; belgede satış aynası var (q_tutar = 10000 kuruş, q_kalem)', !!b0 && b0.tutar === 100 && b0.q_tutar === 10000 && /^[0-9a-f]{8}-\d+$/.test(b0.q_kalem || ''), b0);
  const isl0 = await say('islemler'), c0 = await ozetOku('c|9001|bakiye'), u0 = await ozetOku('u|9201|r%3Ar_s|L1');
  /* v193'teki hata biçimi: YALNIZ satış belgesini değiştiren işlem (stok / cari anahtarı yok) */
  await bakA(B, (sid) => { const s = db.satislar.find(x => x.id === sid); s.tutar = 25; s.kalemler[0].mik = 0.25; return kaydet('belge düzeltme', { tur: 'genel' }); }, sid);
  await bekleKosul(() => B.p.evaluate(() => m.durum().reddedilen === 1)); await bekle(500);
  const b1 = await belge(), d1 = await bak(B, () => m.durum().kuyruk.map(x => x.durum + ':' + (x.hata || '').slice(0, 60)));
  T('K2.2 mağazanın YALNIZ satış belgesini değiştiren işlemi (tutar 100 → 25) KURALLARCA REDDEDİLDİ; belge değişmedi, işlem defterine yazılmadı', b1.tutar === 100 && b1.q_tutar === 10000 && await say('islemler') === isl0 && d1.some(x => /reddedildi:.*permission/.test(x)), { b1, d1 });
  await bak(B, () => { m.yenidenDene(); }); await bekle(1500);
  T('K2.3 aynı işlemin YENİDEN gönderimi de reddedildi; belge yine değişmedi', (await belge()).tutar === 100 && await say('islemler') === isl0, await belge());
  await bak(B, () => { m.durum().kuyruk.forEach(x => m.vazgec(x.id)); });
  /* para ve stokla BİRLİKTE (cari −75, stok +0,75) — atomik: hiçbir parçası yazılmamalı */
  await bakA(B, (sid) => { const s = db.satislar.find(x => x.id === sid); s.tutar = 25; s.kalemler[0].mik = 0.25; db.cariler.find(c => c.id === 9001).bakiye -= 75; db.urunler[0].renkler[0].loklar.L1 += 0.75; return kaydet('tam düzeltme', { tur: 'satisDuzelt' }); }, sid);
  await bekleKosul(() => B.p.evaluate(() => m.durum().reddedilen === 1)); await bekle(500);
  T('K2.4 mağazanın para + stok + belge düzeltmesi BÜTÜNÜYLE reddedildi: cari, stok, belge, işlem defteri aynı (kısmi başarı yok)', (await belge()).tutar === 100 && await ozetOku('c|9001|bakiye') === c0 && await ozetOku('u|9201|r%3Ar_s|L1') === u0 && await say('islemler') === isl0,
    { tutar: (await belge()).tutar, c: await ozetOku('c|9001|bakiye'), u: await ozetOku('u|9201|r%3Ar_s|L1') });
  await bak(B, () => { m.durum().kuyruk.forEach(x => m.vazgec(x.id)); });
  await kapatCihaz(B); const B2 = await cihaz('magaza', { db: { cariler: [], hesaplar: [], hareketler: [], urunler: [], satislar: [], transferler: [], hammadde: [], isemirleri: [], firma: '' }, mod: 'katil', ad: 'magaza2' });
  await bekleKosul(() => B2.p.evaluate((sid) => !!db.satislar.find(x => x.id === sid), sid));
  await bakA(B2, (sid) => { const s = db.satislar.find(x => x.id === sid); s.depoCheck = { k0: true }; return kaydet('depo işareti'); }, sid); await sakinlik(B2); await bekle(300);
  T('K2.5 mağazanın para / stok DEĞİŞTİRMEYEN güncellemesi (depo işareti) kabul edildi', JSON.stringify((await belge()).depo) === '{"k0":true}' && (await belge()).q_tutar === 10000, await belge());
  await bekleKosul(() => A.p.evaluate((sid) => !!db.satislar.find(x => x.id === sid), sid));
  await bakA(A, (sid) => { const s = db.satislar.find(x => x.id === sid); s.tutar = 25; s.kalemler[0].mik = 0.25; db.cariler.find(c => c.id === 9001).bakiye -= 75; db.urunler[0].renkler[0].loklar.L1 += 0.75; return kaydet('yönetici düzeltme', { tur: 'satisDuzelt' }); }, sid);
  await sakinlik(A); await bekle(300); const b6 = await belge();
  T('K2.6 YÖNETİCİ aynı düzeltmeyi yaptı: belge 25, ayna güncellendi, cari −75 — hepsi tek işlemde', b6.tutar === 25 && b6.q_tutar === 2500 && await ozetOku('c|9001|bakiye') === c0 - 7500, { b6, c: await ozetOku('c|9001|bakiye') });
  /* BİLİNEN SINIR: aynası olmayan ESKİ (v194 öncesi) belge kuralla korunmaz (yalnız enAzSurum ve sunucu işlevi) — ölçülür, gizlenmez */
  await istek(P.firestore, `${KOK}/k_satislar/eski-1`, 'PATCH', JSON.stringify({ fields: { j: { stringValue: JSON.stringify({ id: 'eski-1', mid: 9001, lokId: 'L1', tutar: 100, kalemler: [{ rid: 'r_s', mik: 1, fiyat: 100 }] }) }, _op: { stringValue: 'eski' }, _m: { integerValue: '1' }, z: { timestampValue: new Date().toISOString() } } }));
  const geldi = await bekleKosul(() => B2.p.evaluate(() => !!db.satislar.find(x => x.id === 'eski-1')), 10000);
  if (geldi) { await bak(B2, () => { const s = db.satislar.find(x => x.id === 'eski-1'); s.tutar = 1; return kaydet('eski belge', { tur: 'genel' }); }); await bekle(2500); }
  const eskiT = await (async () => { const r = await istek(P.firestore, `${KOK}/k_satislar/eski-1`); return r.s === 200 ? JSON.parse(JSON.parse(r.b).fields.j.stringValue).tutar : null; })();
  console.log('BİLGİ K2.7 [bilinen sınır] aynası olmayan eski satış belgesine mağazanın tutar yazımı ' + (eskiT === 1 ? 'KABUL EDİLDİ (kural korumuyor; eski sürümler enAzSurum ile kapatılmalı)' : 'reddedildi') + ' — tutar ' + eskiT);
  await kapatCihaz(A, B2); }

// ================= E9 büyük veri =================
if (secili('E9')) { if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar();
  const OL = +process.env.IQ_OLCEK || 1; const NU = Math.round(1500 * OL), NH = Math.round(4000 * OL);
  const b = veri(); b.urunler = []; for (let i = 0; i < NU; i++) b.urunler.push({ id: 20000 + i, ad: 'Ürün ' + i, renkler: [{ ad: 'R1', rid: 'x' + i + 'a', loklar: { L1: 5, L2: 2 } }, { ad: 'R2', rid: 'x' + i + 'b', loklar: { L1: 1 } }] });
  for (let i = 0; i < NH; i++) b.hareketler.push({ id: 'hb' + i, cariId: 9001, tip: 'tahsilat', tutar: 0, tarih: 1790000000000 + i });
  const t0 = Date.now(); const A = await cihaz('admin', { db: b, mod: 'yukle' }); await bekleKosul(() => bak(A, () => m.durum().bekleyen === 0), 240000); const t1 = Date.now() - t0;
  const n = await say('islemler'), nk = await say('k_urunler'), nh = await say('k_hareketler');
  T(`B1 ilk yükleme ${NU} ürün + ${NH} hareket + ${NU * 3} stok özeti: ${n} işlem (toplu yazım ≤ 400), ${(t1 / 1000).toFixed(1)} sn`, n >= Math.ceil((NU * 4 + NH) / 400) && nk === NU && nh === NH, { n, nk, nh });
  const t2 = Date.now(); const B = await cihaz('admin2', { db: { cariler: [], hesaplar: [], hareketler: [], urunler: [], satislar: [], transferler: [], hammadde: [], isemirleri: [], firma: '' }, mod: 'katil' });
  const tam = await bekleKosul(() => B.p.evaluate(([NU, NH]) => db.urunler.length === NU && db.hareketler.length === NH && db.urunler[NU - 1].renkler[1].loklar && db.urunler[NU - 1].renkler[1].loklar.L1 === 1, [NU, NH]), 240000); const t3 = Date.now() - t2;
  T(`B2 yeni cihaz binlerce kaydı ve stok özetini aldı (${(t3 / 1000).toFixed(1)} sn)`, !!tam, { tani: await bak(B, async () => { const t = Date.now(); let ayar = null; try { ayar = (await fs.collection('isletme').doc('iqbasics').collection('ayar').get({ source: 'server' })).size; } catch (e) { ayar = 'hata ' + e.code; }
    return { u: db.urunler.length, h: db.hareketler.length, bekleyenOzet: m.durum().beklemedeOzet, hata: m.durum().dinleyiciHatalari, alim: m.durum().sonAlim, kalicilik: m.durum().kalicilikHatasi, ayarOku: ayar, ayarMs: Date.now() - t }; }), sayfaHatalari: B.hatalar.slice(0, 5), aKalicilik: await bak(A, () => m.durum().kalicilikHatasi) });
  if (!tam) { await kapatCihaz(A, B); throw new Error('B2 başarısız — büyük veri katılımı tamamlanmadı'); }
  const IX = Math.floor(NU / 2); const t4 = Date.now(); await A.p.evaluate((IX) => { db.urunler[IX].renkler[0].loklar.L1 -= 1; return kaydet('tek satış'); }, IX); await sakinlik(A); const t5 = Date.now() - t4;
  const gel = await bekleKosul(() => B.p.evaluate((IX) => db.urunler[IX].renkler[0].loklar.L1 === 4, IX), 30000);
  T(`B3 büyük veride tek değişiklik küçük işlem olarak gider ve öteki cihaza ulaşır (${t5} ms)`, !!gel && await ozetOku(`u|${20000 + IX}|r%3Ax${IX}a|L1`) === 4000);
  const dg = await bak(A, async () => { const r = await m.dogrulaSunucu(C.dogrula); return { t: r.tamam, n: r.islemSayisi, a: r.anahtarSayisi, s: r.sorun.slice(0, 3) }; });
  T('B4 bütün işlemlerden yeniden hesaplanan özetler sunucudaki özetlerle birebir aynı', dg.t && dg.a >= NU * 3, dg);
  await kapatCihaz(A, B); }

// ---------- S1 (v218) portal siparişi: yalnız onaylı hesap, şema + boyut sınırı (REST, kullanıcı kimliğiyle) ----------
if (secili('S1')) { await temizle();
  const hesap = async (ad, profil) => { const r = JSON.parse((await istek(P.auth, `/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-anahtar`, 'POST', JSON.stringify({ email: ad + '@ornek.test', password: SIFRE, returnSecureToken: true }), null)).b);
    if (profil && !(await sunucuYaz('kullanicilar/' + r.localId, profil))) throw new Error('S1 profil yazılamadı'); return { uid: r.localId, tok: 'Bearer ' + r.idToken }; };
  const MO = await hesap('s1musteri', { rol: 'musteri', onay: true, ad: 'Sentetik Müşteri' }), MN = await hesap('s1onaysiz', { rol: 'musteri', onay: false, ad: 'Sentetik Onaysız' }),
    MK = await hesap('s1kapali', { rol: 'musteri', onay: false, cariId: 9001, ad: 'Sentetik Erişimi Kapatılan' }), MP = await hesap('s1profilsiz', null), CA = await hesap('s1calisan', { rol: 'calisan', onay: true, ad: 'Sentetik Çalışan' });
  const sip = (h, ek = {}) => ({ id: 'bp' + Math.random().toString(36).slice(2, 8), mus: 'Sentetik Müşteri', mid: 0, tarih: 1790000000000, kalemler: [{ uid: 9201, urun: 'Ürün', mik: 2, birim: 'seri', fiyat: 100, listeFiyat: 100, kademeInd: 0 }],
    tutar: 200, not: '', tel: '05320000000', adres: '', sehir: '', uid: h.uid, magaza: 'iqbasics', durum: 'yeni', olusturma: 1790000000000, ...ek });
  const yaz = async (h, d) => { const r = await istek(P.firestore, `${DOK}/siparisler`, 'POST', JSON.stringify({ fields: enc(d).mapValue.fields }), h.tok); return r.s === 200 ? 'izin' : r.s === 403 ? 'red' : 'hata:' + r.s; };
  T('S1 onaylı müşteri uygulamanın gönderdiği biçimde sipariş yazar (kupon ve stok isteği dahil); onaylı çalışan da yazar', await yaz(MO, sip(MO)) === 'izin' && await yaz(MO, sip(MO, { kupon: { kod: 'YAZ10', indirim: 20 } })) === 'izin'
    && await yaz(MO, sip(MO, { tip: 'istek', kalemler: [], tutar: 0, not: 'STOK İSTEĞİ: Ürün', istekUid: 9201, istekUrun: 'Ürün' })) === 'izin' && await yaz(CA, sip(CA, { calisan: 'Sentetik Çalışan' })) === 'izin');
  const ret = { onaysiz: await yaz(MN, sip(MN)), kapali: await yaz(MK, sip(MK)), profilsiz: await yaz(MP, sip(MP)) };
  T('S1 onay bekleyen, erişimi kapatılan ve profili olmayan hesap sipariş YAZAMAZ', Object.values(ret).every(x => x === 'red'), ret);
  const bozuk = { baskasi: await yaz(MO, sip(MO, { uid: MN.uid })), eksi: await yaz(MO, sip(MO, { tutar: -500 })), dev: await yaz(MO, sip(MO, { tutar: 5e9 })),
    kalem: await yaz(MO, sip(MO, { kalemler: Array.from({ length: 201 }, (_, i) => ({ uid: i, mik: 1 })) })), alan: await yaz(MO, sip(MO, { cariBakiye: 0 })),
    durum: await yaz(MO, sip(MO, { durum: 'onaylandi' })), not: await yaz(MO, sip(MO, { not: 'x'.repeat(1001) })), mus: await yaz(MO, sip(MO, { mus: 'x'.repeat(121) })), metin: await yaz(MO, sip(MO, { tutar: '200' })) };
  T('S1 başkası adına, eksi / aşırı tutarlı, 200\'den fazla kalemli, bilinmeyen alanlı, durumu "yeni" olmayan, çok uzun notlu / adlı ya da metin tutarlı sipariş reddedilir', Object.values(bozuk).every(x => x === 'red'), bozuk);
  const sinir = await yaz(MO, sip(MO, { kalemler: Array.from({ length: 200 }, (_, i) => ({ uid: i, mik: 1 })), not: 'x'.repeat(1000) }));
  T('S1 sınırda (200 kalem, 1000 harf not) sipariş kabul edilir', sinir === 'izin', sinir);
  const oku = await istek(P.firestore, `${DOK}/siparisler?pageSize=50`, 'GET', null, MN.tok);
  T('S1 onaysız hesap siparişleri listeleyemez', oku.s === 403, oku.s);
}

// ---------- S2 (v219) müşteri verisi yalnız onaylı hesaba; S3 fason teslimi sınırlı (REST, kullanıcı kimliğiyle) ----------
if (secili('S2')) { await temizle();
  const hesap = async (ad, profil) => { const r = JSON.parse((await istek(P.auth, `/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-anahtar`, 'POST', JSON.stringify({ email: ad + '@ornek.test', password: SIFRE, returnSecureToken: true }), null)).b);
    if (profil && !(await sunucuYaz('kullanicilar/' + r.localId, profil))) throw new Error('S2 profil yazılamadı'); return { uid: r.localId, tok: 'Bearer ' + r.idToken }; };
  const oku = async (h, yol) => { const r = await istek(P.firestore, `${DOK}/${yol}`, 'GET', null, h.tok); return r.s === 200 ? 'izin' : r.s === 403 ? 'red' : 'hata:' + r.s; };
  const AD = await hesap('s2admin', { rol: 'admin', onay: true }), MO = await hesap('s2musteri', { rol: 'musteri', onay: true, cariId: 9001 }),
    MK = await hesap('s2kapali', { rol: 'musteri', onay: false, cariId: 9002 }), MB = await hesap('s2baska', { rol: 'musteri', onay: true, cariId: 9003 });
  for (const h of [MO, MK]) await sunucuYaz('musteri_veri/' + h.uid, { bakiye: 1500, fiyatlar: {}, gecmis: [] });
  const r2 = { kendi: await oku(MO, 'musteri_veri/' + MO.uid), kapali: await oku(MK, 'musteri_veri/' + MK.uid), baska: await oku(MB, 'musteri_veri/' + MO.uid), admin: await oku(AD, 'musteri_veri/' + MK.uid) };
  T('S2 onaylı müşteri kendi bakiyesini okur; ERİŞİMİ KAPATILAN müşteri kendi belgesini OKUYAMAZ; başka müşteri okuyamaz; yönetici okur', r2.kendi === 'izin' && r2.kapali === 'red' && r2.baska === 'red' && r2.admin === 'izin', r2);

  const FO = await hesap('s3fason', { rol: 'fason', onay: true, cariId: 9101 }), FK = await hesap('s3kapali', { rol: 'fason', onay: false, cariId: 9102 });
  const is = async (id, uid, adet) => sunucuYaz('fason_isemri/' + id, { fasonUid: uid, magaza: 'iqbasics', isEmriId: 1, durakIx: 0, urun: 'Ürün', islem: 'Dikim', adet, birim: 'adet', ucret: 10, aktif: true, durum: 'yeni' });
  await is('f1', FO.uid, 100); await is('f2', FK.uid, 100); await is('f3', FO.uid, 0);
  const guncelle = async (h, id, alanlar) => { const q = Object.keys(alanlar).map(k => 'updateMask.fieldPaths=' + k).join('&') + '&currentDocument.exists=true';
    const r = await istek(P.firestore, `${DOK}/fason_isemri/${id}?${q}`, 'PATCH', JSON.stringify({ fields: enc(alanlar).mapValue.fields }), h.tok); return r.s === 200 ? 'izin' : r.s === 403 ? 'red' : 'hata:' + r.s; };
  const iyi = { basla: await guncelle(FO, 'f1', { durum: 'basladi', guncelleme: 1790000000000 }), teslim: await guncelle(FO, 'f1', { durum: 'teslim', teslimAdet: 100, guncelleme: 1790000000001 }),
    kismi: await guncelle(FO, 'f1', { durum: 'teslim', teslimAdet: 37, guncelleme: 1790000000002 }), adetsiz: await guncelle(FO, 'f3', { durum: 'teslim', teslimAdet: 12, guncelleme: 1790000000003 }) };
  T('S3 onaylı fason durum bildirir; 0–gönderilen adet arası teslim (tam / kısmi) kabul; adedi yazılmamış işte eksi olmayan teslim kabul', Object.values(iyi).every(x => x === 'izin'), iyi);
  const kotu = { eksi: await guncelle(FO, 'f1', { durum: 'teslim', teslimAdet: -50, guncelleme: 1 }), fazla: await guncelle(FO, 'f1', { durum: 'teslim', teslimAdet: 101, guncelleme: 1 }),
    metin: await guncelle(FO, 'f1', { durum: 'teslim', teslimAdet: '50', guncelleme: 1 }), durum: await guncelle(FO, 'f1', { durum: 'odendi', guncelleme: 1 }),
    ucret: await guncelle(FO, 'f1', { ucret: 99 }), kapali: await guncelle(FK, 'f2', { durum: 'basladi', guncelleme: 1 }), kapaliOku: await oku(FK, 'fason_isemri/f2'), baska: await guncelle(FO, 'f2', { durum: 'basladi', guncelleme: 1 }) };
  T('S3 eksi / gönderilenden fazla / metin teslim adedi, bilinmeyen durum, ücret değişikliği, erişimi kapatılan fasonun okuma-yazması, başka fasonun işi reddedilir', Object.values(kotu).every(x => x === 'red'), kotu);
  const son = JSON.parse((await istek(P.firestore, `${DOK}/fason_isemri/f1`)).b).fields;
  T('S3 belgede son geçerli teslim (37) duruyor', son.teslimAdet && +son.teslimAdet.integerValue === 37 && son.durum.stringValue === 'teslim', son.teslimAdet);
}

// ---------- K3 (v230) DEPOCU toplama emri: satış kaydını OKUR, VAR OLAN satışı "hazırlandı" yapar; tutar değiştiremez, yeni satış açamaz, bekleyen siparişi okuyamaz ----------
if (secili('K3')) { if (!(await temizle())) throw new Error('temizlenemedi'); await kullanicilar(); const bakA = (C, f, a) => C.p.evaluate(f, a);
  const dene = (C, f) => C.p.evaluate(`(${f.toString()})().then(() => 'izin', e => e && e.code === 'permission-denied' ? 'red' : 'hata:' + (e && e.code) + ' ' + String(e).slice(0, 100))`);
  const A = await cihaz('admin', { db: veri(), mod: 'yukle' }); await sakinlik(A);
  const sid = await bak(A, async () => { is.satis('L1', 'r_s', 1, 9001); await new Promise(r => setTimeout(r, 50)); const s = db.satislar.slice(-1)[0]; s.depo = 'bekliyor'; kaydet('depoya toplama emri'); return s.id; }); await sakinlik(A);
  const belge = async () => { const r = await istek(P.firestore, `${KOK}/k_satislar/${encodeURIComponent(sid)}`); if (r.s !== 200) return null; const j = JSON.parse(JSON.parse(r.b).fields.j.stringValue); return { tutar: j.tutar, depo: j.depo || null, chk: j.depoCheck || null }; };
  const D = await cihaz('depocu', { db: { cariler: [], hesaplar: [], hareketler: [], urunler: [], satislar: [], transferler: [], hammadde: [], isemirleri: [], firma: '' }, mod: 'katil' });
  const geldi = await bekleKosul(() => D.p.evaluate((sid) => !!db.satislar.find(x => x.id === sid && x.depo === 'bekliyor'), sid));
  T('K3.1 depocu cihazına toplama emri (depo: bekliyor) olan satış buluttan GELDİ', !!geldi, await bak(D, () => db.satislar.length));
  await bakA(D, (sid) => { const s = db.satislar.find(x => x.id === sid); s.depoCheck = { k0: true }; s.depo = 'hazir'; s.depoHazir = { t: Date.now(), by: 'Depocu', rol: 'depocu' }; return kaydet('hazırlandı'); }, sid); await sakinlik(D); await bekle(300);
  const b1 = await belge();
  T('K3.2 depocu "hazırlandı" yazdı: belgede depo = hazir, toplama işareti var, tutar aynı', b1 && b1.depo === 'hazir' && JSON.stringify(b1.chk) === '{"k0":true}' && b1.tutar === 100 && await bak(D, () => m.durum().reddedilen) === 0, b1);
  await bakA(D, (sid) => { const s = db.satislar.find(x => x.id === sid); s.tutar = 1; s.kalemler[0].mik = 0.01; return kaydet('tutar değiştirme', { tur: 'genel' }); }, sid);
  await bekleKosul(() => D.p.evaluate(() => m.durum().reddedilen >= 1)); await bekle(400);
  T('K3.3 depocu satış TUTARINI / kalemini değiştiremez (işlem reddedildi, belge aynı)', (await belge()).tutar === 100 && await bak(D, () => m.durum().reddedilen) >= 1, await belge());
  await bak(D, () => { m.durum().kuyruk.forEach(x => m.vazgec(x.id)); });
  await bakA(D, () => { db.satislar.push({ id: 's-depocu-yeni', mid: 9001, lokId: 'L2', tarih: Date.now(), kalemler: [], tutar: 0 }); return kaydet('yeni satış', { tur: 'genel' }); });
  await bekleKosul(() => D.p.evaluate(() => m.durum().reddedilen >= 1)); await bekle(400);
  const yeniVar = (await istek(P.firestore, `${KOK}/k_satislar/s-depocu-yeni`)).s === 200;
  T('K3.4 depocu YENİ satış açamaz (kural reddi, bulutta yok)', !yeniVar, yeniVar);
  await bak(D, () => { m.durum().kuyruk.forEach(x => m.vazgec(x.id)); });
  await sunucuYaz('isletme/iqbasics/k_bekleyenPortal/bp1', { j: '{"id":"bp1","mus":"x"}', _op: 'yok', _m: 1, z: 1 });
  const r5 = { bekleyen: await dene(D, () => fs.collection('isletme').doc('iqbasics').collection('k_bekleyenPortal').doc('bp1').get()),
    kupon: await dene(D, () => fs.collection('isletme').doc('iqbasics').collection('k_kuponlar').get()), cari: await dene(D, () => fs.collection('isletme').doc('iqbasics').collection('k_cariler').get()) };
  T('K3.5 depocu onay bekleyen siparişleri, kuponları, carileri OKUYAMAZ', Object.values(r5).every(x => x === 'red'), r5);
  await kapatCihaz(A, D); }

// ---------- S4 (v230) yeni müşteri siparişi: yönetici + ortak alır/günceller; mağaza + fason takipçi görür; depocu ve başka müşteri göremez ----------
if (secili('S4')) { await temizle();
  const hesap = async (ad, profil) => { const r = JSON.parse((await istek(P.auth, `/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-anahtar`, 'POST', JSON.stringify({ email: ad + '@ornek.test', password: SIFRE, returnSecureToken: true }), null)).b);
    if (profil && !(await sunucuYaz('kullanicilar/' + r.localId, profil))) throw new Error('S4 profil yazılamadı'); return { uid: r.localId, tok: 'Bearer ' + r.idToken }; };
  const kod = (r) => r.s === 200 ? 'izin' : r.s === 403 ? 'red' : 'hata:' + r.s;
  const MO = await hesap('s4musteri', { rol: 'musteri', onay: true }), MB = await hesap('s4baska', { rol: 'musteri', onay: true }), AD = await hesap('s4admin', { rol: 'admin', onay: true }),
    OR = await hesap('s4ortak', { rol: 'ortak', onay: true }), MG = await hesap('s4magaza', { rol: 'magaza', onay: true }), FT = await hesap('s4fasontakip', { rol: 'fasontakip', onay: true }),
    DP = await hesap('s4depocu', { rol: 'depocu', onay: true }), OK = await hesap('s4ortakKapali', { rol: 'ortak', onay: false }), MK = await hesap('s4magazaKapali', { rol: 'magaza', onay: false });
  const sipD = { id: 'bp-s4', mus: 'Sentetik Müşteri', mid: 0, tarih: 1790000000000, kalemler: [{ uid: 9201, urun: 'Ürün', mik: 2, birim: 'seri', fiyat: 100 }], tutar: 200, uid: MO.uid, magaza: 'iqbasics', durum: 'yeni', olusturma: 1790000000000 };
  const yr = await istek(P.firestore, `${DOK}/siparisler`, 'POST', JSON.stringify({ fields: enc(sipD).mapValue.fields }), MO.tok); if (yr.s !== 200) throw new Error('S4 sipariş yazılamadı ' + yr.s);
  const sipId = JSON.parse(yr.b).name.split('/').pop();
  const liste = async (h) => kod(await istek(P.firestore, `${DOK}:runQuery`, 'POST', JSON.stringify({ structuredQuery: { from: [{ collectionId: 'siparisler' }],
    where: { compositeFilter: { op: 'AND', filters: [{ fieldFilter: { field: { fieldPath: 'magaza' }, op: 'EQUAL', value: { stringValue: 'iqbasics' } } }, { fieldFilter: { field: { fieldPath: 'durum' }, op: 'EQUAL', value: { stringValue: 'yeni' } } }] } } } }), h.tok));
  const gor = { admin: await liste(AD), ortak: await liste(OR), magaza: await liste(MG), fasontakip: await liste(FT) };
  T('S4 yeni siparişleri yönetici, ortak, mağaza elemanı ve fason takipçi LİSTELER (uygulamanın sorgusuyla)', Object.values(gor).every(x => x === 'izin'), gor);
  const gormez = { depocu: await liste(DP), baskaMusteri: await liste(MB), ortakKapali: await liste(OK), magazaKapali: await liste(MK) };
  T('S4 depocu (onaydan önce), başka müşteri, erişimi kapatılan ortak / mağaza siparişleri LİSTELEYEMEZ', Object.values(gormez).every(x => x === 'red'), gormez);
  const guncelle = async (h, alanlar) => kod(await istek(P.firestore, `${DOK}/siparisler/${sipId}?updateMask.fieldPaths=durum&currentDocument.exists=true`, 'PATCH', JSON.stringify({ fields: enc(alanlar).mapValue.fields }), h.tok));
  const g = { magaza: await guncelle(MG, { durum: 'onaylandi' }), fasontakip: await guncelle(FT, { durum: 'onaylandi' }), depocu: await guncelle(DP, { durum: 'onaylandi' }), ortak: await guncelle(OR, { durum: 'onaylandi' }) };
  T('S4 sipariş durumunu (onay / ret) yalnız yönetici + ORTAK günceller; mağaza, fason takipçi, depocu güncelleyemez', g.ortak === 'izin' && g.magaza === 'red' && g.fasontakip === 'red' && g.depocu === 'red', g);
  const mv = async (h) => kod(await istek(P.firestore, `${DOK}/musteri_veri/${MO.uid}`, 'PATCH', JSON.stringify({ fields: enc({ bakiye: 1, gecmis: [] }).mapValue.fields }), h.tok));
  const m4 = { ortak: await mv(OR), magaza: await mv(MG), depocu: await mv(DP) };
  T('S4 onaylanan siparişi müşterinin geçmişine ortak da yansıtır; mağaza / depocu yazamaz', m4.ortak === 'izin' && m4.magaza === 'red' && m4.depocu === 'red', m4);
  /* v232 DIŞ FASON ATÖLYESİ: siparişin arındırılmış kopyasını (fason_siparis) okur; asıl siparişi (müşteri, telefon, fiyat) okuyamaz */
  const FA = await hesap('s4atolye', { rol: 'fason', onay: true }), FK = await hesap('s4atolyeKapali', { rol: 'fason', onay: false });
  const kopya = { magaza: 'iqbasics', tarih: 1790000000000, kalemler: [{ urun: 'Ürün', birim: 'seri', mik: 2, renkler: [{ ad: 'Siyah', mik: 2 }] }] };
  const kyaz = async (h, d, id = 'k1') => kod(await istek(P.firestore, `${DOK}/fason_siparis/${id}`, 'PATCH', JSON.stringify({ fields: enc(d).mapValue.fields }), h.tok));
  const ky = { admin: await kyaz(AD, kopya), ortak: await kyaz(OR, kopya, 'k2'), telefonlu: await kyaz(AD, { ...kopya, tel: '05320000000' }, 'k3'), magaza: await kyaz(MG, kopya, 'k4'), atolye: await kyaz(FA, kopya, 'k5') };
  T('S5 atölye kopyasını yalnız yönetici + ortak yazar; telefon / müşteri gibi fazladan alan REDDEDİLİR; mağaza ve atölye yazamaz',
    ky.admin === 'izin' && ky.ortak === 'izin' && ky.telefonlu === 'red' && ky.magaza === 'red' && ky.atolye === 'red', ky);
  const kliste = async (h) => kod(await istek(P.firestore, `${DOK}:runQuery`, 'POST', JSON.stringify({ structuredQuery: { from: [{ collectionId: 'fason_siparis' }],
    where: { fieldFilter: { field: { fieldPath: 'magaza' }, op: 'EQUAL', value: { stringValue: 'iqbasics' } } } } }), h.tok));
  const ko = { atolye: await kliste(FA), atolyeKapali: await kliste(FK), musteri: await kliste(MO), depocu: await kliste(DP), atolyeAsil: await liste(FA) };
  T('S5 onaylı atölye kopyayı LİSTELER; asıl siparişleri (müşteri / fiyat) listeleyemez; erişimi kapatılan atölye, müşteri, depocu kopyayı okuyamaz',
    ko.atolye === 'izin' && ko.atolyeAsil === 'red' && ko.atolyeKapali === 'red' && ko.musteri === 'red' && ko.depocu === 'red', ko);
}

// ---------- yalıtım kanıtı, kapanış ----------
const host = (u) => new URL(u).hostname, disaGiden = AG.gecen.filter(u => !['localhost', '127.0.0.1'].includes(host(u)));
T('Y1 [ağ] gerçekleşen bütün istekler yalnız localhost / 127.0.0.1 (' + AG.gecen.length + ' istek)', disaGiden.length === 0 && AG.gecen.length > 0, disaGiden.slice(0, 3));
T('Y1 [ağ] gerçek Firebase / Google ANA BİLGİSAYARLARINA giden istek 0; gerçek proje kimliği hiçbir istekte yok', AG.gecen.filter(u => GERCEK_HOST.test(host(u))).length === 0 && !AG.gecen.some(u => u.includes(GERCEK_PROJE)));
console.log(`BİLGİ engellenen dış istek: ${AG.engellenen.length} (${[...new Set(AG.engellenen)].join(', ')})`);
T('Y2 [süreç] açık tarayıcı bağlamı kalmadı', br.contexts().length === 0, br.contexts().length);
await temizle(); await br.close(); srv.close(); await emuDurdur();
const portlar = await Promise.all(Object.values(P).map(acikMi));
T('Y3 [kapanış] emülatör kapandı, portlar serbest', !!emuBitti && portlar.every(x => !x), { emuBitti, portlar });
fs.rmSync(GECICI, { recursive: true, force: true }); T('Y3 [kalıcılık] geçici klasör silindi', !fs.existsSync(GECICI));
T('Y3 [depo] git durumu başta ve sonda aynı', JSON.stringify(gitDurum()) === JSON.stringify(git0));
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
