// Ders 50.3c-3b-4 — S1 FIRESTORE SDK DİNLEYİCİ DAVRANIŞI · S2 ERP UYGULAMASININ GERİ YAZMA DAVRANIŞI (yalnız YEREL emülatör; CI'ya GİRMEZ).
// Çalıştırma: IQ_EMU_DIR=<firebase-tools + firebase@10.12.0 geçici klasörü> node test/emulator/39d-dinleyici-geri-yazma.mjs   (IQ_TEKRAR=20 varsayılan, en az 20; IQ_DENEY=S1 / S2 / S2c,S2d gibi önek(ler) verilirse yalnız o deneyler — uzun çalıştırmayı parçalara bölmek için)
// S1: boş deney sayfasında YALNIZ SDK (uygulama yok). S2: GERÇEK uygulama sayfası (index.html DEĞİŞMEDEN) emülatöre yönlendirilir (39a ile aynı
// sarmalayıcı: gerçek yapılandırma SDK'ya HİÇ verilmez); emülatörde yalnız SENTETİK kayıtlar (9xxx) ve sahte yönetici hesabı; gerçek ERP verisi YOK.
// Yazım ayrımı: SDK kendiliğinden yazmaz; uygulamanın her bulut yazımı DocumentReference.set üzerinden geçer → sayfada set() sarılarak "uygulama kaynaklı
// yazım" sayılır; sunucu tarafı değişim ayrıca emülatördeki belge updateTime / içeriğiyle ölçülür. "Başka istemci" = emülatörün yerel yönetici arayüzü (REST).
// Yalıtım: yalnız "demo-iqbasics-test"; emülatör 127.0.0.1, boş geçici ana klasör, ölü dış vekil; tarayıcı yeni boş profil, DNS düzeyinde localhost dışı
// çözümsüz + localhost dışı her istek gerçekleşmeden engellenir; gstatic SDK dosyaları yerel kopyadan. "Gerçek Firebase" denetimi ANA BİLGİSAYAR adına
// göre yapılır (Auth emülatörünün yolu "/identitytoolkit.googleapis.com/..." içerir ama ana bilgisayar 127.0.0.1'dir).
// Test kuralları (geçici): emulator_test/* serbest; kullanicilar/{uid} yalnız kendisi; isletme/*/veri/* yalnız oturum açmış kullanıcı; gerisi kapalı.
// ÖLÇÜM KURALI: hipotez ve ölçüm AYRI; "BEKLENTİ DIŞI" testi başarısız YAPMAZ. Test yalnız yalıtım / tekrar / temizlik / kapanış / depo yan etkisi bozulursa başarısız.
import { spawn, execFileSync } from 'child_process'; import { createHash } from 'crypto'; import net from 'net'; import http from 'http'; import fs from 'fs'; import os from 'os'; import path from 'path';
import { fileURLToPath } from 'url'; import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PROJE = 'demo-iqbasics-test', GERCEK_PROJE = 'iq-basics', SDK = '10.12.0', N = Math.max(20, +process.env.IQ_TEKRAR || 20);
const GERCEK_HOST = /(^|\.)(googleapis\.com|firebaseio\.com|firebaseapp\.com|firebase\.google\.com|google\.com|gstatic\.com)$/;
const KEY = 'oztekstil_v2', E_POSTA = 'sentetik-yonetici@ornek.test', PAROLA = 'sentetik-parola-123';
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 500) : '')); } };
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
console.log(`ORTAM: Firebase EMÜLATÖRÜ (gerçek Firebase DEĞİL) · proje ${PROJE} · SDK ${SDK} compat · tekrar ${N} · Node ${process.version}` + (process.env.IQ_DENEY ? ` · yalnız ${process.env.IQ_DENEY}* deneyleri` : ''));

// ---------- emülatör ----------
const bosPort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const acikMi = (port) => new Promise(r => { const c = net.connect({ host: '127.0.0.1', port }); c.once('connect', () => { c.destroy(); r(true); }); c.once('error', () => r(false)); });
const P = { firestore: await bosPort(), auth: await bosPort(), hub: await bosPort(), logging: await bosPort(), ws: await bosPort() };
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), 'iq-emu-')), EV = path.join(GECICI, 'ev');
fs.mkdirSync(path.join(EV, '.cache/firebase'), { recursive: true });
const onbellek = path.join(os.homedir(), '.cache/firebase/emulators'); if (!fs.existsSync(onbellek)) dur('emülatör Java dosyası indirilmemiş');
fs.symlinkSync(onbellek, path.join(EV, '.cache/firebase/emulators'));
fs.writeFileSync(path.join(GECICI, 'test.rules'), `rules_version = '2';
service cloud.firestore { match /databases/{database}/documents {
  match /emulator_test/{id} { allow read, write: if true; }
  match /kullanicilar/{uid} { allow read: if request.auth != null && request.auth.uid == uid; }
  match /isletme/{iid}/veri/{domen} { allow read, write: if request.auth != null; }   // yalnız emülatör, yalnız sentetik
  match /{document=**} { allow read, write: if false; }
} }
`);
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
// Beklenmeyen çökmede bile: tarayıcı, sunucu, emülatör kapatılır, geçici klasör silinir (yetim süreç / veri kalmaz)
let _br = null, _srv = null;
const acilKapanis = async (e) => { console.log('DUR: beklenmeyen hata — ' + String(e && (e.stack || e.message) || e).slice(0, 600)); try { if (_br) await _br.close(); } catch (x) { /* kapalı */ } try { if (_srv) _srv.close(); } catch (x) { /* kapalı */ }
  await emuDurdur(); try { fs.rmSync(GECICI, { recursive: true, force: true }); } catch (x) { /* yok */ } console.log('BİLGİ acil kapanış: emülatör ' + (emuBitti ? 'kapandı' : 'KAPANMADI') + ', geçici klasör ' + (fs.existsSync(GECICI) ? 'KALDI' : 'silindi')); console.log(`${ok} PASS, ${fail + 1} FAIL`); process.exit(1); };
process.on('uncaughtException', acilKapanis); process.on('unhandledRejection', acilKapanis);
const SECIM = process.env.IQ_DENEY ? String(process.env.IQ_DENEY).split(',').map(x => x.trim()).filter(Boolean) : null;
let hazir = false; for (let i = 0; i < 120 && !emuBitti; i++) { if (/All emulators ready/.test(emuCikti) && await acikMi(P.firestore) && await acikMi(P.auth)) { hazir = true; break; } await bekle(500); }
if (!hazir) { console.log(emuCikti.slice(-1500)); await emuDurdur(); dur('emülatör başlatılamadı'); }
T('Y0 [yalıtım] emülatör yalnız 127.0.0.1 üzerinde, proje demo-iqbasics-test, gerçek proje kimliği yok', /127\.0\.0\.1/.test(emuCikti) && emuCikti.includes(PROJE) && !emuCikti.includes(GERCEK_PROJE));
const istek = (port, yol, yontem = 'GET', govde, yetki = 'Bearer owner') => new Promise((ok, no) => { const h = { 'Content-Type': 'application/json' }; if (yetki) h.Authorization = yetki;
  const q = http.request({ host: '127.0.0.1', port, path: yol, method: yontem, headers: h }, r => { let b = ''; r.setEncoding('utf8'); /* çok baytlı harf (ş, ğ) parça sınırında bölünmesin */ r.on('data', d => b += d); r.on('end', () => ok({ s: r.statusCode, b })); }); q.on('error', no); if (govde) q.write(govde); q.end(); });
const DOK = `/v1/projects/${PROJE}/databases/(default)/documents`;
const temizle = async () => (await istek(P.firestore, `/emulator/v1/projects/${PROJE}/databases/(default)/documents`, 'DELETE')).s === 200 && (await istek(P.auth, `/emulator/v1/projects/${PROJE}/accounts`, 'DELETE')).s === 200;
const tumBelgeler = async () => { const o = []; for (const k of ['emulator_test', 'kullanicilar']) { const r = await istek(P.firestore, `${DOK}/${k}?pageSize=300`); if (r.s === 200) o.push(...(JSON.parse(r.b).documents || []).map(d => d.name.split('/documents/')[1])); }
  const v = await istek(P.firestore, `${DOK}/isletme/iqbasics/veri?pageSize=50`); if (v.s === 200) o.push(...(JSON.parse(v.b).documents || []).map(d => d.name.split('/documents/')[1])); return o; };
// Firestore REST değer kodlama (yalnız emülatörün yerel yönetici arayüzü için)
const enc = (v) => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : typeof v === 'string' ? { stringValue: v } : Array.isArray(v) ? { arrayValue: { values: v.filter(x => x !== undefined).map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, enc(x)])) } };
const dec = (x) => 'nullValue' in x ? null : 'booleanValue' in x ? x.booleanValue : 'integerValue' in x ? Number(x.integerValue) : 'doubleValue' in x ? x.doubleValue : 'stringValue' in x ? x.stringValue
  : 'arrayValue' in x ? (x.arrayValue.values || []).map(dec) : 'mapValue' in x ? Object.fromEntries(Object.entries(x.mapValue.fields || {}).map(([k, y]) => [k, dec(y)])) : null;
const sunucuOku = async (yol) => { const r = await istek(P.firestore, `${DOK}/${yol}`); if (r.s !== 200) return null; const j = JSON.parse(r.b); return { veri: dec({ mapValue: { fields: j.fields || {} } }), guncelleme: j.updateTime }; };
const sunucuYaz = async (yol, veri) => (await istek(P.firestore, `${DOK}/${yol}`, 'PATCH', JSON.stringify({ fields: enc(veri).mapValue.fields }))).s === 200;
const veriYolu = (dm) => `isletme/iqbasics/veri/${dm}`;
const DOMEN = ['stok', 'cari', 'kasa', 'satis', 'cek', 'uretim', 'ayar', 'yonetim'];

// ---------- sunucu: uygulama + deney sayfası (SDK yerel) ----------
const DENEY = `<!doctype html><meta charset="utf-8"><title>deney</title>
<script src="/sdk/firebase-app-compat.js"></script><script src="/sdk/firebase-firestore-compat.js"></script>`;
const srv = http.createServer((req, res) => { const y = decodeURIComponent(req.url.split('?')[0]);
  if (y.includes('sw.js')) { res.writeHead(404); return res.end(); }
  if (y === '/deney') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(DENEY); }
  if (y === '/bos') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><title>boş</title>'); }
  const m = y.match(/^\/sdk\/(firebase-(app|firestore)-compat\.js)$/); if (m) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(fs.readFileSync(path.join(SDK_DIR, m[1]))); }
  const p = path.join(ROOT, y === '/' ? 'index.html' : y); if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const d = fs.readFileSync(p); res.writeHead(200, { 'Content-Type': /\.m?js$/.test(p) ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(d); } catch { res.writeHead(404); res.end(); } }).listen(0, '127.0.0.1');
_srv = srv; await new Promise(r => srv.once('listening', r)); const U = `http://127.0.0.1:${srv.address().port}`;
const br = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1'], ...(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}) }); _br = br;
const AG = { gecen: [], engellenen: [], yerelSdk: 0 };
async function baglam() {
  const ctx = await br.newContext({ serviceWorkers: 'block' });
  await ctx.route('**/*', r => { const u = new URL(r.request().url());
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') { AG.gecen.push(u.href); return r.continue(); }
    const m = u.hostname === 'www.gstatic.com' && u.pathname.match(/^\/firebasejs\/10\.12\.0\/(firebase-(app|firestore|auth|storage)-compat\.js)$/);
    if (m) { AG.yerelSdk++; return r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(SDK_DIR, m[1])) }); }
    AG.engellenen.push(u.hostname); return r.abort('blockedbyclient'); });
  return ctx; }

// ===================================================================== S1 — SDK DİNLEYİCİ (uygulama yok) =====================================================================
const SONUC = {};
async function deney(kod, ad, hipotez, tek) {
  if (SECIM && !SECIM.some(x => kod.startsWith(x))) return;
  const k = { kod, ad, hipotez, sinif: { HIPOTEZE_UYDU: 0, BEKLENTI_DISI: 0, ZAMAN_ASIMI: 0, SDK_HATASI: 0 }, tasinma: 0, sayac: {}, n: 0, ornek: null, notlar: new Set() };
  for (let i = 0; i < N; i++) {
    if (!(await temizle())) dur(kod + ': emülatör temizlenemedi'); if ((await tumBelgeler()).length) k.tasinma++;
    let r, zs; try { r = await Promise.race([tek(i), new Promise(ok => { zs = setTimeout(() => ok({ sinif: 'ZAMAN_ASIMI', not: 'tekrar 90 sn içinde bitmedi' }), 90000); })]); } catch (e) { r = { sinif: 'SDK_HATASI', not: String(e && e.message).slice(0, 240) }; } clearTimeout(zs);
    if (r.sinif === 'ZAMAN_ASIMI' || r.sinif === 'SDK_HATASI') for (const c of br.contexts()) await c.close().catch(() => {}); // yarım kalan tekrarın tarayıcı bağlamı açık kalmasın
    k.n++; k.sinif[r.sinif] = (k.sinif[r.sinif] || 0) + 1; if (r.not) k.notlar.add(r.not); if (!k.ornek && r.ornek) k.ornek = r.ornek;
    for (const [a, v] of Object.entries(r.sayac || {})) k.sayac[a] = (k.sayac[a] || 0) + v;
  }
  if (!(await temizle()) || (await tumBelgeler()).length) k.tasinma++;
  SONUC[kod] = k;
  console.log(`\n=== ${kod} — ${ad}\n    HİPOTEZ  : ${hipotez}\n    ÖLÇÜLEN  : ${Object.entries(k.sinif).map(([a, v]) => a + '=' + v).join(' · ')}`);
  if (Object.keys(k.sayac).length) console.log(`    SAYAÇLAR : ${Object.entries(k.sayac).map(([a, v]) => a + '=' + v).join(' · ')}`);
  if (k.ornek) console.log('    ÖRNEK    : ' + k.ornek); if (k.notlar.size) console.log('    NOTLAR   : ' + [...k.notlar].slice(0, 4).join(' | '));
  console.log(`    SONUÇ    : ${k.sinif.HIPOTEZE_UYDU === N ? 'hipotez ' + N + '/' + N + ' tekrarda TUTTU' : 'BEKLENTİ DIŞI / tutarsız — ' + (N - k.sinif.HIPOTEZE_UYDU) + ' tekrarda hipotez tutmadı (rapor edilir, test sonucunu değiştirmez)'}`);
  T(`${kod} [ölçüm] ${N} tekrar tamamlandı ve sınıflandırıldı (her tekrar öncesi emülatör boş, taşınma yok)`, k.n === N && k.tasinma === 0, { tasinma: k.tasinma });
}
// Deney sayfası: SDK + dinleyici olay günlüğü (her olay: içerik, fromCache, hasPendingWrites)
async function sdkSayfa(ctx) { const p = await ctx.newPage(); await p.goto(U + '/deney');
  await p.evaluate(([PROJE, port]) => (async () => { const app = firebase.initializeApp({ apiKey: 'demo-anahtar', projectId: PROJE, appId: '1:000:web:demo' }); const fs = firebase.firestore(); fs.useEmulator('127.0.0.1', port);
    try { await fs.enablePersistence({ synchronizeTabs: true }); } catch (e) { /* yutulur */ }
    window.__s = { app, fs, olay: {}, dinle(ad, id, meta) { const o = this.olay[ad] = []; this['un_' + ad] = fs.collection('emulator_test').doc(id).onSnapshot(meta ? { includeMetadataChanges: true } : {}, s => o.push({ var: s.exists, deger: s.exists ? s.data().deger : null, onbellek: s.metadata.fromCache, bekleyen: s.metadata.hasPendingWrites }), e => o.push({ hata: e.code })); },
      kes(ad) { if (this['un_' + ad]) this['un_' + ad](); }, oku(ad) { return (this.olay[ad] || []).slice(); } }; })(), [PROJE, P.firestore]);
  return p; }
const olaylar = (p, ad) => p.evaluate((ad) => window.__s.oku(ad), ad);
const olayBekle = async (p, ad, n, ms = 8000) => { const s = Date.now(); for (;;) { const o = await olaylar(p, ad); if (o.length >= n || Date.now() - s > ms) return o; await bekle(25); } };
const yaz = (p, id, deger) => p.evaluate(([id, deger]) => window.__s.fs.collection('emulator_test').doc(id).set({ deger }), [id, deger]);
const ozet = (o) => o.map(x => x.hata ? 'HATA:' + x.hata : `${x.var ? x.deger : '∅'}[${x.onbellek ? 'önbellek' : 'sunucu'}${x.bekleyen ? ',bekleyen' : ''}]`).join(' → ');

for (const meta of [false, true]) {
  const etiket = meta ? 'includeMetadataChanges AÇIK' : 'includeMetadataChanges KAPALI';
  await deney(`S1a-${meta ? 'M' : 'K'}`, `ilk açılış, boş önbellek, belge sunucuda var — ${etiket}`, 'tek olay: sunucudan (fromCache=false), bekleyen yazım yok; ek metadata olayı yok (önbellek boş olduğundan önbellek olayı gelmez)', async (i) => {
    const id = 's1a-' + i; await sunucuYaz('emulator_test/' + id, { deger: 'v' + i }); const ctx = await baglam(); const p = await sdkSayfa(ctx);
    await p.evaluate(([id, meta]) => window.__s.dinle('d', id, meta), [id, meta]); await olayBekle(p, 'd', 1); await bekle(600); const o = await olaylar(p, 'd'); await ctx.close();
    const uydu = o.length === 1 && o[0].var && !o[0].onbellek && !o[0].bekleyen;
    return { sinif: uydu ? 'HIPOTEZE_UYDU' : 'BEKLENTI_DISI', not: uydu ? null : ozet(o), ornek: ozet(o), sayac: { olay: o.length } }; });
  await deney(`S1b-${meta ? 'M' : 'K'}`, `ikinci açılış, dolu önbellek (aynı profil), sunucuda değişiklik yok — ${etiket}`, meta ? 'iki olay: önce ÖNBELLEKTEN (fromCache=true), sonra aynı içerik SUNUCUDAN (yalnız metadata değişimi)' : 'tek olay: ÖNBELLEKTEN (fromCache=true); sunucu onayı içerik değiştirmediği için olay GELMEZ',
    async (i) => { const id = 's1b-' + i; await sunucuYaz('emulator_test/' + id, { deger: 'v' + i }); const ctx = await baglam(); const p1 = await sdkSayfa(ctx);
      await p1.evaluate((id) => window.__s.dinle('d', id, false), id); await olayBekle(p1, 'd', 1); await bekle(300); await p1.evaluate(() => window.__s.app.delete()); await p1.close();
      const p = await sdkSayfa(ctx); await p.evaluate(([id, meta]) => window.__s.dinle('d', id, meta), [id, meta]); await olayBekle(p, 'd', meta ? 2 : 1); await bekle(800); const o = await olaylar(p, 'd'); await ctx.close();
      const uydu = meta ? (o.length === 2 && o[0].onbellek && !o[1].onbellek && o[0].deger === o[1].deger) : (o.length === 1 && o[0].onbellek);
      return { sinif: uydu ? 'HIPOTEZE_UYDU' : 'BEKLENTI_DISI', not: uydu ? null : ozet(o), ornek: ozet(o), sayac: { olay: o.length, 'önbellek olayı': o.filter(x => x.onbellek).length } }; });
  await deney(`S1c-${meta ? 'M' : 'K'}`, `yerel yazım (aynı istemci) — ${etiket}`, meta ? 'hemen bekleyen yazımlı olay (hasPendingWrites=true, yeni içerik), sonra onayla yalnız metadata olayı (hasPendingWrites=false)' : 'hemen bekleyen yazımlı TEK olay (yeni içerik); onay yalnız metadata değiştirdiği için olay GELMEZ',
    async (i) => { const id = 's1c-' + i; await sunucuYaz('emulator_test/' + id, { deger: 'eski' }); const ctx = await baglam(); const p = await sdkSayfa(ctx);
      await p.evaluate(([id, meta]) => window.__s.dinle('d', id, meta), [id, meta]); await olayBekle(p, 'd', 1); await bekle(300); const n0 = (await olaylar(p, 'd')).length;
      await yaz(p, id, 'yeni'); await bekle(1200); const o = (await olaylar(p, 'd')).slice(n0); await ctx.close();
      const uydu = meta ? (o.length === 2 && o[0].deger === 'yeni' && o[0].bekleyen && o[1].deger === 'yeni' && !o[1].bekleyen) : (o.length === 1 && o[0].deger === 'yeni' && o[0].bekleyen);
      return { sinif: uydu ? 'HIPOTEZE_UYDU' : 'BEKLENTI_DISI', not: uydu ? null : ozet(o), ornek: ozet(o), sayac: { 'yazım sonrası olay': o.length } }; });
  await deney(`S1d-${meta ? 'M' : 'K'}`, `başka istemci aynı belgeye yazar — ${etiket}`, 'tek olay: yeni içerik SUNUCUDAN, bekleyen yazım yok', async (i) => {
    const id = 's1d-' + i; await sunucuYaz('emulator_test/' + id, { deger: 'eski' }); const ctx = await baglam(); const p = await sdkSayfa(ctx);
    await p.evaluate(([id, meta]) => window.__s.dinle('d', id, meta), [id, meta]); await olayBekle(p, 'd', 1); await bekle(300); const n0 = (await olaylar(p, 'd')).length;
    await sunucuYaz('emulator_test/' + id, { deger: 'baska' }); await olayBekle(p, 'd', n0 + 1); await bekle(600); const o = (await olaylar(p, 'd')).slice(n0); await ctx.close();
    const uydu = o.length === 1 && o[0].deger === 'baska' && !o[0].onbellek && !o[0].bekleyen;
    return { sinif: uydu ? 'HIPOTEZE_UYDU' : 'BEKLENTI_DISI', not: uydu ? null : ozet(o), ornek: ozet(o) }; });
  await deney(`S1e-${meta ? 'M' : 'K'}`, `get({source:'server'}) — dinleyici açık, sunucuda değişiklik yok — ${etiket}`, "okuma dinleyiciyi TETİKLEMEZ ve sunucuda HİÇBİR yazım oluşturmaz (belge güncelleme zamanı aynı)", async (i) => {
    const id = 's1e-' + i; await sunucuYaz('emulator_test/' + id, { deger: 'v' }); const ctx = await baglam(); const p = await sdkSayfa(ctx);
    await p.evaluate(([id, meta]) => window.__s.dinle('d', id, meta), [id, meta]); await olayBekle(p, 'd', 1); await bekle(400); const n0 = (await olaylar(p, 'd')).length; const u0 = (await sunucuOku('emulator_test/' + id)).guncelleme;
    const g = await p.evaluate(async (id) => { const s = await window.__s.fs.collection('emulator_test').doc(id).get({ source: 'server' }); return { onbellek: s.metadata.fromCache, deger: s.data().deger }; }, id);
    await bekle(800); const o = (await olaylar(p, 'd')).slice(n0); const u1 = (await sunucuOku('emulator_test/' + id)).guncelleme; await ctx.close();
    const uydu = o.length === 0 && u0 === u1 && g.onbellek === false;
    return { sinif: uydu ? 'HIPOTEZE_UYDU' : 'BEKLENTI_DISI', not: uydu ? null : JSON.stringify({ olay: ozet(o), u0, u1, g }), ornek: `okuma fromCache=${g.onbellek} · okuma sonrası dinleyici olayı ${o.length} · sunucu güncelleme zamanı ${u0 === u1 ? 'AYNI' : 'DEĞİŞTİ'}`, sayac: { 'okuma sonrası dinleyici olayı': o.length, 'okuma sonrası sunucu yazımı': u0 === u1 ? 0 : 1 } }; });
  await deney(`S1f-${meta ? 'M' : 'K'}`, `çevrimdışı → başka istemci yazar → çevrimiçi — ${etiket}`, meta ? 'kopunca yalnız metadata olayı (fromCache=true, eski içerik); bağlanınca yeni içerik sunucudan' : 'kopukken OLAY YOK (yalnız metadata değişimi); bağlanınca tek olay: yeni içerik sunucudan',
    async (i) => { const id = 's1f-' + i; await sunucuYaz('emulator_test/' + id, { deger: 'eski' }); const ctx = await baglam(); const p = await sdkSayfa(ctx);
      await p.evaluate(([id, meta]) => window.__s.dinle('d', id, meta), [id, meta]); await olayBekle(p, 'd', 1); await bekle(300); const n0 = (await olaylar(p, 'd')).length;
      await p.evaluate(() => window.__s.fs.disableNetwork()); await bekle(500); const kopuk = (await olaylar(p, 'd')).slice(n0);
      await sunucuYaz('emulator_test/' + id, { deger: 'baska' }); await bekle(500); const kopuk2 = (await olaylar(p, 'd')).slice(n0);
      await p.evaluate(() => window.__s.fs.enableNetwork()); await bekle(1500); const o = (await olaylar(p, 'd')).slice(n0); await ctx.close();
      const son = o[o.length - 1] || {}, kopukOk = meta ? (kopuk.length === 1 && kopuk[0].onbellek && kopuk[0].deger === 'eski') : kopuk.length === 0;
      const uydu = kopukOk && kopuk2.length === kopuk.length && son.deger === 'baska' && !son.onbellek;
      return { sinif: uydu ? 'HIPOTEZE_UYDU' : 'BEKLENTI_DISI', not: uydu ? null : ozet(o), ornek: ozet(o), sayac: { 'kopukken olay': kopuk.length } }; });
}

// ===================================================================== S2 — GERÇEK UYGULAMA (index.html değişmeden), sentetik veri =====================================================================
// Sentetik başlangıç verisi: uygulamanın kendi seed() şeması alınır, listeler 9xxx sentetik kayıtlarla değiştirilir (test 34 düzeneğiyle aynı).
const SEED = await (async () => { const c = await baglam(); const p = await c.newPage(); await p.goto(U + '/'); await p.waitForFunction(() => typeof seed === 'function'); const v = await p.evaluate(() => JSON.stringify(seed())); await c.close(); return JSON.parse(v); })();
function veri() { const d = JSON.parse(JSON.stringify(SEED)); for (const k of Object.keys(d)) if (Array.isArray(d[k])) d[k] = [];
  const T0 = 1790000000000; d.lokasyonlar = [{ id: 'L-ana', ad: 'Ana Mağaza', tip: 'magaza' }];
  d.urunler = [{ id: 9201, ad: 'Sentetik Ürün', kod: 'SNT39', kat: 'Test', birim: 'adet', seri: 1, satis: 100, alis: 50, pb: 'TL', stok: 5, loklar: { 'L-ana': 5 }, renkler: [{ ad: 'Siyah', hex: '#111111', barkod: '8690000000017', rid: 'r_d3939393-3939-4393-8393-393939393939', stok: 5, loklar: { 'L-ana': 5 } }], _m: T0 }];
  d.cariler = [{ id: 9001, ad: 'Sentetik Müşteri A', tip: 'musteri', tel: '05000000001', bakiye: 500, _m: T0 }, { id: 9002, ad: 'Sentetik Müşteri B', tip: 'musteri', tel: '05000000002', bakiye: 300, _m: T0 }];
  d.hesaplar = [{ id: 9101, ad: 'Nakit Kasa', tur: 'nakit', lokId: 'L-ana', bakiye: 1000, _m: T0 }];
  d.ornek = false; d.canliBulut = true; d.senkronOldu = true; d._tomb = {}; d.kurTarih = Date.now(); d.pin = ''; d.seq = { s: 1000, hr: 1000, c: 9100, u: 9300, cek: 1000, oh: 9150 };
  return JSON.stringify(d); }
const SARMALAYICI = ([PROJE, fsPort, authPort]) => { window.__emu = { kuruldu: false, denenen: null };
  let fb; Object.defineProperty(window, 'firebase', { configurable: true, get() { return fb; }, set(v) { fb = v;
    if (v && typeof v.initializeApp === 'function' && !v.__emuSarildi) { const asil = v.initializeApp.bind(v); v.__emuSarildi = true;
      v.initializeApp = function (cfg) { window.__emu.denenen = cfg ? cfg.projectId : null; const app = asil({ apiKey: 'demo-anahtar', authDomain: '127.0.0.1', projectId: PROJE, appId: '1:000:web:demo' });
        try { v.firestore().useEmulator('127.0.0.1', fsPort); v.auth().useEmulator('http://127.0.0.1:' + authPort, { disableWarnings: true }); window.__emu.kuruldu = true; } catch (e) { throw new Error('emülatöre yönlendirme kurulamadı'); }
        return app; }; } } }); };
let UID = null;
async function hesapHazirla() { const r = await istek(P.auth, `/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-anahtar`, 'POST', JSON.stringify({ email: E_POSTA, password: PAROLA, returnSecureToken: true }), null);
  UID = JSON.parse(r.b).localId; return r.s === 200 && UID && await sunucuYaz('kullanicilar/' + UID, { rol: 'admin', onay: true, ad: 'Sentetik Yönetici' }); }
// Uygulama cihazı: yeni boş profil → sentetik veri → uygulama (sarmalayıcıyla) → sahte hesapla giriş → uygulamanın kendi otoSenkron() yolu
async function uygulama(cihazNo) {
  const ctx = await baglam(); const p = await ctx.newPage(); const C = { ctx, p, hatalar: [] }; p.on('pageerror', e => C.hatalar.push(e.message));
  await p.goto(U + '/bos'); await p.evaluate(([KEY, v, n]) => { localStorage.clear(); localStorage.setItem(KEY, v); localStorage.setItem('iq_cihaz_no', String(n)); }, [KEY, veri(), cihazNo]);
  await ctx.addInitScript(SARMALAYICI, [PROJE, P.firestore, P.auth]); await p.goto(U + '/');
  await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam' && typeof otoSenkron === 'function', null, { timeout: 20000 });
  const g = await p.evaluate(async ([e, s]) => { await firebase.auth().signInWithEmailAndPassword(e, s); await bulutProfilYukle(); const r = await otoSenkron(); return { r, canli: canliAcik, rol: bulutKul && bulutKul.rol, proje: firebase.app().options.projectId, emu: window.__emu.kuruldu, denenen: window.__emu.denenen }; }, [E_POSTA, PAROLA]);
  if (!g.canli || g.proje !== PROJE || !g.emu) throw new Error('uygulama emülatöre bağlanamadı: ' + JSON.stringify(g));
  for (let i = 0; i < 200 && (await p.evaluate(() => Object.keys(_canliGolge).length)) < 8; i++) await bekle(50);
  // Ölçüm sarmalayıcıları (geçişli): uygulamanın her bulut yazımı DocumentReference.set'ten geçer; canliYazHemen / canliYaz / save / canliDomenUygula sayılır
  await p.evaluate(() => { const y = window.__y = { set: [], canliYazHemen: 0, canliYaz: 0, save: 0, uygula: [] };
    const DP = firebase.firestore.DocumentReference.prototype, os = DP.set; DP.set = function (...a) { y.set.push({ yol: this.path, t: Date.now() }); return os.apply(this, a); };
    for (const f of ['canliYazHemen', 'canliYaz', 'save']) { const o = window[f]; window[f] = function (...a) { y[f]++; return o.apply(this, a); }; }
    const ou = window.canliDomenUygula; window.canliDomenUygula = function (dm, d) { y.uygula.push(dm); return ou.apply(this, arguments); }; });
  C.olc = () => p.evaluate(() => ({ set: window.__y.set.map(x => x.yol.split('/').pop()), canliYazHemen: window.__y.canliYazHemen, canliYaz: window.__y.canliYaz, save: window.__y.save, uygula: window.__y.uygula.slice() }));
  C.sifirla = () => p.evaluate(() => { const y = window.__y; y.set = []; y.canliYazHemen = 0; y.canliYaz = 0; y.save = 0; y.uygula = []; });
  C.yerel = () => p.evaluate(() => ({ c: db.cariler.map(c => [c.id, c.bakiye]), k: db.hesaplar.map(h => [h.id, h.bakiye]), hr: db.hareketler.length }));
  C.tahsilat = (cid, t) => p.evaluate(([cid, t]) => { formOdeme(cid); $('o-t').value = String(t); $('o-tur').value = 'Nakit'; $('o-hesap').value = '9101'; kaydetOdeme(cid); }, [cid, t]); // save() — buluta YAZMAZ
  C.gonder = () => p.evaluate(() => { canliYazHemen(); return true; }); // uygulamanın sekme gizlenince çalışan yolu; çevrimdışıyken söz (promise) bitmez → BEKLENMEZ
  return C; }
const kapat = async (...cs) => { for (const C of cs) { try { await Promise.race([C.p.evaluate(() => { try { canliDur(); } catch (e) { /* kapalı */ } return firebase.app().delete(); }), bekle(5000)]); } catch (e) { /* kapalı */ } await C.ctx.close(); } };
const sunucuCari = async () => { const s = await sunucuOku(veriYolu('cari')); return s ? { c: s.veri.cariler.map(c => [c.id, c.bakiye]), t: s.guncelleme, ham: s.veri } : null; };
const sunucuKasa = async () => { const s = await sunucuOku(veriYolu('kasa')); return s ? { k: s.veri.hesaplar.map(h => [h.id, h.bakiye]), hr: (s.veri.hareketler || []).length, t: s.guncelleme } : null; };
const sunucuZamanlar = async () => Object.fromEntries(await Promise.all(DOMEN.map(async d => [d, ((await sunucuOku(veriYolu(d))) || {}).guncelleme || null])));
const bakiye = (liste, id) => (liste.find(x => x[0] === id) || [])[1];
const sakinBekle = async (ms = 1500) => bekle(ms);
const hazirlik = async () => { if (!(await hesapHazirla())) throw new Error('sahte hesap hazırlanamadı'); };

// S2a — salt okuma: uygulama okuma yapar (Defter Kontrolü + tanılama + 8 sunucu okuması), hiçbir şey değişmemiş
await deney('S2a', 'uygulama — salt okuma (Defter Kontrolü, tanılama, 8 domen için get({source:"server"}))', 'uygulama kaynaklı yazım 0 (set / canliYazHemen / canliYaz / save 0); sunucudaki 8 belgenin güncelleme zamanı AYNI', async (i) => {
  await hazirlik(); const A = await uygulama(11); await sakinBekle(); await A.sifirla(); const z0 = await sunucuZamanlar();
  const g = await A.p.evaluate(async (dm) => { defterKontrolAc(); await defterTanilamaCalistir(); const r = []; for (const d of dm) { const s = await canliRef(d).get({ source: 'server' }); r.push(s.metadata.fromCache); } return r; }, DOMEN);
  await sakinBekle(); const o = await A.olc(); const z1 = await sunucuZamanlar(); const h = A.hatalar.length; await kapat(A);
  const ayni = DOMEN.every(d => z0[d] === z1[d]); const uydu = o.set.length === 0 && o.canliYazHemen === 0 && o.canliYaz === 0 && o.save === 0 && ayni && g.every(x => x === false) && h === 0;
  return { sinif: uydu ? 'HIPOTEZE_UYDU' : 'BEKLENTI_DISI', not: uydu ? null : JSON.stringify({ o, ayni, g, h }), ornek: `uygulama set()=${o.set.length} · canliYazHemen=${o.canliYazHemen} · save=${o.save} · dinleyici uygulaması=${o.uygula.length} · 8 sunucu belgesi zamanı ${ayni ? 'AYNI' : 'DEĞİŞTİ'}`,
    sayac: { 'uygulama set()': o.set.length, 'dinleyici uygulaması': o.uygula.length } }; });

// S2b — dinleyici geri yazması: yerelde GÖNDERİLMEMİŞ değişiklik varken başka istemci aynı domen belgesini yazar
await deney('S2b', 'uygulama — dinleyici geri yazması (yerelde gönderilmemiş tahsilat + başka istemcinin cari yazımı)',
  "dinleyici birleşir (canliDomenUygula 'cari'), yerel ≠ gelen → ~300 ms sonra canliYazHemen(['cari']) → YALNIZ cari belgesi yazılır (save / canliYaz çağrılmaz); sunucuda iki değişiklik birlikte; kasa belgesi YAZILMAZ → sunucuda cari bakiyesi düşmüş ama tahsilat hareketi yok (domenler arası tutarsızlık)", async (i) => {
  await hazirlik(); const A = await uygulama(11); await sakinBekle(); await A.tahsilat(9001, 50); await bekle(500); await A.sifirla(); const k0 = await sunucuKasa();
  const c0 = await sunucuCari(); const yeni = JSON.parse(JSON.stringify(c0.ham)); const b = yeni.cariler.find(c => c.id === 9002); b.bakiye = 777; b._m = Date.now(); await sunucuYaz(veriYolu('cari'), yeni);
  await bekle(1800); const o = await A.olc(); const c1 = await sunucuCari(); const k1 = await sunucuKasa(); const y = await A.yerel(); const h = A.hatalar.length; await kapat(A);
  const yalnizCari = o.set.length >= 1 && o.set.every(x => x === 'cari');
  const uydu = o.uygula.includes('cari') && yalnizCari && o.canliYazHemen >= 1 && o.save === 0 && o.canliYaz === 0 && bakiye(c1.c, 9001) === 450 && bakiye(c1.c, 9002) === 777 && k1.t === k0.t && k1.hr === k0.hr && h === 0;
  return { sinif: uydu ? 'HIPOTEZE_UYDU' : 'BEKLENTI_DISI', not: uydu ? null : JSON.stringify({ o, c1: c1.c, k: [k0.hr, k1.hr, k0.t === k1.t], y, h }),
    ornek: `dinleyici uyguladı=[${o.uygula.join(',')}] · ardından set()=[${o.set.join(',')}] (canliYazHemen ${o.canliYazHemen}, save ${o.save}, canliYaz ${o.canliYaz}) · sunucu cari: 9001=${bakiye(c1.c, 9001)} 9002=${bakiye(c1.c, 9002)} · sunucu kasa ${k1.t === k0.t ? 'YAZILMADI' : 'yazıldı'} (hareket ${k1.hr}, yerel ${y.hr})`,
    sayac: { 'geri yazma (uygulama set)': o.set.length, 'kasa yazılmadan kalan tekrar': k1.t === k0.t ? 1 : 0 } }; });

// S2c — eski yerel verinin üzerine yazma: uygulama çevrimdışıyken (kuyrukta) yazar, başka istemci aynı belgeyi değiştirir, uygulama bağlanır
await deney('S2c', 'uygulama — çevrimdışı kuyruktaki ESKİ belge, başka istemcinin yeni yazımının üzerine yazar',
  "bağlanınca kuyruktaki bütün-belge set() sunucuya gider ve başka istemcinin değişikliğini (9002=777) SİLER; dinleyici bunu düzeltmez (yerel görünüm kendi bekleyen yazımını gösterir) → sunucuda 9002=300, 9001=450", async (i) => {
  await hazirlik(); const A = await uygulama(11); await sakinBekle(); await A.ctx.setOffline(true); await A.tahsilat(9001, 50); await A.gonder(); await bekle(300); await A.sifirla();
  const c0 = await sunucuCari(); const yeni = JSON.parse(JSON.stringify(c0.ham)); const b = yeni.cariler.find(c => c.id === 9002); b.bakiye = 777; b._m = Date.now(); await sunucuYaz(veriYolu('cari'), yeni);
  const ara = await sunucuCari(); await A.ctx.setOffline(false); await bekle(2500); const o = await A.olc(); const c1 = await sunucuCari(); const y = await A.yerel(); const h = A.hatalar.length; await kapat(A);
  const silindi = bakiye(c1.c, 9002) === 300, uydu = bakiye(ara.c, 9002) === 777 && silindi && bakiye(c1.c, 9001) === 450;
  return { sinif: uydu ? 'HIPOTEZE_UYDU' : 'BEKLENTI_DISI', not: uydu ? null : JSON.stringify({ ara: ara.c, son: c1.c, o, y, h }),
    ornek: `başka istemciden sonra sunucu 9002=${bakiye(ara.c, 9002)} → uygulama bağlanınca 9002=${bakiye(c1.c, 9002)}, 9001=${bakiye(c1.c, 9001)} · uygulama yerel 9002=${bakiye(y.c, 9002)} · bağlandıktan sonra dinleyici uygulaması=[${o.uygula.join(',')}] set()=[${o.set.join(',')}]`,
    sayac: { 'başka istemcinin değişikliği SİLİNDİ': silindi ? 1 : 0, 'uygulama yerelinde de 300': bakiye(y.c, 9002) === 300 ? 1 : 0 } }; });

// S2d — iki uygulama cihazı, aynı belge, FARKLI zamanlarda (her biri yazımı buluta gönderir, diğeri alır)
await deney('S2d', 'iki uygulama cihazı — aynı cari belgesi, farklı zamanlarda güncellenir', 'iki değişiklik de korunur: sunucuda ve iki cihazda 9001=400, 9002=250, kasa 1150 (2 hareket)', async (i) => {
  await hazirlik(); const A = await uygulama(11); const B = await uygulama(22); await sakinBekle();
  await A.tahsilat(9001, 100); await A.gonder(); await bekle(1500); await B.tahsilat(9002, 50); await B.gonder(); await bekle(2000);
  const c = await sunucuCari(), k = await sunucuKasa(), ya = await A.yerel(), yb = await B.yerel(); const h = A.hatalar.length + B.hatalar.length; await kapat(A, B);
  const dogru = (cc, kk) => bakiye(cc, 9001) === 400 && bakiye(cc, 9002) === 250 && bakiye(kk, 9101) === 1150;
  const uydu = dogru(c.c, k.k) && k.hr === 2 && dogru(ya.c, ya.k) && dogru(yb.c, yb.k) && h === 0;
  return { sinif: uydu ? 'HIPOTEZE_UYDU' : 'BEKLENTI_DISI', not: uydu ? null : JSON.stringify({ srv: [c.c, k.k, k.hr], A: ya, B: yb, h }), ornek: `sunucu 9001=${bakiye(c.c, 9001)} 9002=${bakiye(c.c, 9002)} kasa=${bakiye(k.k, 9101)} (${k.hr} hareket) · A ${JSON.stringify(ya.c)} · B ${JSON.stringify(yb.c)}` }; });

// S2e — çevrimdışı uygulama cihazı tekrar bağlanır (iki uygulama; test 34 S3/S4'ün gerçek SDK ile karşılığı)
await deney('S2e', 'iki uygulama cihazı — B çevrimdışıyken A ve B tahsilat yapar, B tekrar bağlanır',
  'B\'nin kuyruktaki ESKİ belgeleri A\'nın değişikliğinin üzerine yazar; dinleyici birleşimi kayıtları korur ama A\'nın bakiye etkisi KAYBOLUR (test 34 S3/S4 imzası: 9001=500 yerine doğrusu 400) — ölçülüyor', async (i) => {
  await hazirlik(); const A = await uygulama(11); const B = await uygulama(22); await sakinBekle();
  await B.ctx.setOffline(true); await A.tahsilat(9001, 100); await A.gonder(); await bekle(1200); await B.tahsilat(9002, 50); await B.gonder(); await bekle(300);
  await B.ctx.setOffline(false); await bekle(4000);
  const c = await sunucuCari(), k = await sunucuKasa(), ya = await A.yerel(), yb = await B.yerel(); const h = A.hatalar.length + B.hatalar.length; await kapat(A, B);
  const kayip = bakiye(c.c, 9001) !== 400 || bakiye(c.c, 9002) !== 250 || bakiye(k.k, 9101) !== 1150, cihazlarAyni = JSON.stringify(ya.c) === JSON.stringify(c.c) && JSON.stringify(yb.c) === JSON.stringify(c.c);
  const uydu = bakiye(c.c, 9001) === 500 && h === 0;
  return { sinif: uydu ? 'HIPOTEZE_UYDU' : 'BEKLENTI_DISI', not: `sunucu 9001=${bakiye(c.c, 9001)} 9002=${bakiye(c.c, 9002)} kasa=${bakiye(k.k, 9101)} hareket=${k.hr} · A=${JSON.stringify(ya.c)} B=${JSON.stringify(yb.c)} · cihazlar sunucuyla aynı: ${cihazlarAyni}`,
    ornek: `doğrusu 9001=400 9002=250 kasa=1150 (2 hareket) · ölçülen sunucu 9001=${bakiye(c.c, 9001)} 9002=${bakiye(c.c, 9002)} kasa=${bakiye(k.k, 9101)} (${k.hr} hareket)`,
    sayac: { 'bakiye kaybı olan tekrar': kayip ? 1 : 0, 'hareket kaydı eksik tekrar': k.hr < 2 ? 1 : 0, 'cihazlar sunucuyla aynı': cihazlarAyni ? 1 : 0 } }; });

// ---------- özet, yalıtım kanıtı, kapanış ----------
console.log('\n=== ÖZET (hipotez ↔ ölçüm)');
for (const k of Object.values(SONUC)) console.log(`${k.kod.padEnd(6)} ${String(k.sinif.HIPOTEZE_UYDU).padStart(2)}/${N} uydu · beklenti dışı ${k.sinif.BEKLENTI_DISI} · zaman aşımı ${k.sinif.ZAMAN_ASIMI} · SDK hatası ${k.sinif.SDK_HATASI} — ${k.ad}`);
const host = (u) => new URL(u).hostname, disaGiden = AG.gecen.filter(u => !['localhost', '127.0.0.1'].includes(host(u)));
T('Y1 [ağ] gerçekleşen bütün istekler yalnız localhost / 127.0.0.1 (' + AG.gecen.length + ' istek)', disaGiden.length === 0 && AG.gecen.length > 0, disaGiden.slice(0, 3));
T('Y1 [ağ] gerçek Firebase / Google ANA BİLGİSAYARLARINA giden istek sayısı 0', AG.gecen.filter(u => GERCEK_HOST.test(host(u))).length === 0);
T('Y1 [ağ] gerçek proje kimliği ("iq-basics") hiçbir istekte yok; emülatör istekleri demo projesine', !AG.gecen.some(u => u.includes(GERCEK_PROJE)) && AG.gecen.some(u => u.includes(String(P.firestore))));
console.log(`BİLGİ engellenen dış istek: ${AG.engellenen.length} (${[...new Set(AG.engellenen)].join(', ')}) · yerelden verilen SDK dosyası: ${AG.yerelSdk}`);
const sonBelge = await tumBelgeler();
T('Y2 [veri] deney sonunda emülatör boş', sonBelge.length === 0, sonBelge.slice(0, 5));
T('Y2 [süreç] açık tarayıcı bağlamı kalmadı', br.contexts().length === 0, br.contexts().length);
await br.close(); srv.close(); await emuDurdur();
const portlar = await Promise.all(Object.values(P).map(acikMi));
T('Y3 [kapanış] emülatör süreci kapandı, bütün portlar serbest', !!emuBitti && portlar.every(x => !x), { emuBitti, portlar });
fs.rmSync(GECICI, { recursive: true, force: true });
T('Y3 [kalıcılık] geçici yapılandırma ve emülatör verisi silindi', !fs.existsSync(GECICI));
const git1 = gitDurum();
T('Y3 [depo] deney depoda hiçbir yan etki bırakmadı: başlangıç ve bitişteki git durumu (durum, izlenmeyen dosyalar, içerik özeti) birebir aynı', JSON.stringify(git1) === JSON.stringify(git0), { git0, git1 });
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
