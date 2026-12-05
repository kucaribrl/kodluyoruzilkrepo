// Test 40p — v202 GÜN SONU DEĞİŞİKLİK GEÇMİŞİ, GERÇEK güvenlik kurallarıyla (Firebase EMÜLATÖRÜ; yalnız YEREL, CI'ya GİRMEZ).
// Çalıştırma: IQ_EMU_DIR=<firebase-tools + firebase@10.12.0 klasörü, depo DIŞINDA> node test/emulator/40p-gun-sonu-gecmis.mjs
// Kurallar: depodaki firestore.rules VE firestore.v2.rules (ikisi de ayrı ayrı yüklenip AYNI senaryolar koşulur).
// R — doğrudan Firestore yazımı (REST; kurcalanmış istemci gibi, uygulama kodu atlanır): yetki, işletme izolasyonu, sahte kullanıcı / ad / e-posta / zaman,
//     sıra atlama, zincir (eski ≠ önceki yeni), beklenen / kur / kur zamanı değişimi, sahte fark, gerekçesiz değişiklik, tek başına geçmiş ya da tek başına
//     güncel kayıt yazımı (atomik bağ), güncelleme / silme, eşzamanlı aynı sıra, İstanbul günü (bugün / dün / yarın / UTC gece yarısı), eski kayıt geçişi.
// S — GERÇEK uygulama modülü (js/gunsonu-gecmis.mjs) + gerçek Firebase SDK, tarayıcıda: kaydet / değiştir / geçmiş oku; iki cihaz eşzamanlı (biri reddedilir,
//     değer kaybolmaz); çevrimdışı kuyruktaki eski sıralı yazım bağlanınca reddedilir; kurcalanmış modülün sahte farkı reddedilir.
// Yalıtım 40e ile aynı: demo proje, 127.0.0.1, dış istekler engelli, sentetik veri; depo değişmez.
import { spawn, execFileSync } from 'child_process'; import { createHash } from 'crypto'; import net from 'net'; import http from 'http'; import fs from 'fs'; import os from 'os'; import path from 'path';
import { fileURLToPath } from 'url'; import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PROJE = 'demo-iqbasics-test', GERCEK_PROJE = 'iq-basics', SDK = '10.12.0', IID = 'iqbasics';
const GERCEK_HOST = /(^|\.)(googleapis\.com|firebaseio\.com|firebaseapp\.com|firebase\.google\.com|google\.com|gstatic\.com)$/;
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 900) : '')); } };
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
console.log(`ORTAM: Firebase EMÜLATÖRÜ (gerçek Firebase DEĞİL) · proje ${PROJE} · SDK ${SDK} compat · kurallar firestore.rules + firestore.v2.rules`);

// ---------- emülatör ----------
const bosPort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const acikMi = (port) => new Promise(r => { const c = net.connect({ host: '127.0.0.1', port }); c.once('connect', () => { c.destroy(); r(true); }); c.once('error', () => r(false)); });
const P = { firestore: await bosPort(), auth: await bosPort(), hub: await bosPort(), logging: await bosPort(), ws: await bosPort() };
const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), 'iq-emu-')), EV = path.join(GECICI, 'ev');
fs.mkdirSync(path.join(EV, '.cache/firebase'), { recursive: true });
const onbellek = path.join(os.homedir(), '.cache/firebase/emulators'); if (!fs.existsSync(onbellek)) dur('emülatör Java dosyası indirilmemiş');
fs.symlinkSync(onbellek, path.join(EV, '.cache/firebase/emulators'));
fs.copyFileSync(path.join(ROOT, 'firestore.rules'), path.join(GECICI, 'test.rules'));
fs.writeFileSync(path.join(GECICI, 'firebase.json'), JSON.stringify({ firestore: { rules: 'test.rules' },
  emulators: { firestore: { host: '127.0.0.1', port: P.firestore, websocketPort: P.ws }, auth: { host: '127.0.0.1', port: P.auth }, hub: { host: '127.0.0.1', port: P.hub }, logging: { host: '127.0.0.1', port: P.logging }, ui: { enabled: false }, singleProjectMode: true } }));
const OLU = 'http://127.0.0.1:9';
const env = { PATH: process.env.PATH, HOME: EV, XDG_CONFIG_HOME: path.join(EV, '.config'), CLOUDSDK_CONFIG: path.join(EV, 'gcloud'), NO_UPDATE_NOTIFIER: '1', CI: '1',
  HTTP_PROXY: OLU, HTTPS_PROXY: OLU, http_proxy: OLU, https_proxy: OLU, NO_PROXY: 'localhost,127.0.0.1', no_proxy: 'localhost,127.0.0.1',
  JAVA_TOOL_OPTIONS: '-Dhttp.proxyHost=127.0.0.1 -Dhttp.proxyPort=9 -Dhttps.proxyHost=127.0.0.1 -Dhttps.proxyPort=9 -Dhttp.nonProxyHosts=localhost|127.0.0.1' };
let emuCikti = '', emuBitti = null;
const emu = spawn(path.join(EMU, 'node_modules/.bin/firebase'), ['emulators:start', '--only', 'firestore,auth', '--project', PROJE, '--config', path.join(GECICI, 'firebase.json')], { cwd: GECICI, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
emu.stdout.on('data', d => { emuCikti += d; }); emu.stderr.on('data', d => { emuCikti += d; }); emu.on('exit', (c, s) => { emuBitti = { c, s }; });
const emuDurdur = async () => { if (emuBitti) return; try { process.kill(-emu.pid, 'SIGINT'); } catch (e) { /* kapalı */ } for (let i = 0; i < 60 && !emuBitti; i++) await bekle(500); if (!emuBitti) { try { process.kill(-emu.pid, 'SIGKILL'); } catch (e) { /* kapalı */ } } };
let _br = null, _srv = null;
const acilKapanis = async (e) => { console.log('DUR: beklenmeyen hata — ' + String(e && (e.stack || e.message) || e).slice(0, 800)); try { if (_br) await _br.close(); } catch (x) { /* kapalı */ } try { if (_srv) _srv.close(); } catch (x) { /* kapalı */ }
  await emuDurdur(); try { fs.rmSync(GECICI, { recursive: true, force: true }); } catch (x) { /* yok */ } console.log(`${ok} PASS, ${fail + 1} FAIL`); process.exit(1); };
process.on('uncaughtException', acilKapanis); process.on('unhandledRejection', acilKapanis);
let hazir = false; for (let i = 0; i < 120 && !emuBitti; i++) { if (/All emulators ready/.test(emuCikti) && await acikMi(P.firestore) && await acikMi(P.auth)) { hazir = true; break; } await bekle(500); }
if (!hazir) { console.log(emuCikti.slice(-2500)); await emuDurdur(); fs.rmSync(GECICI, { recursive: true, force: true }); dur('emülatör başlatılamadı'); }
T('Y0 [yalıtım] emülatör yalnız 127.0.0.1, demo proje', /127\.0\.0\.1/.test(emuCikti) && emuCikti.includes(PROJE) && !emuCikti.includes(GERCEK_PROJE));

const istek = (port, yol, yontem = 'GET', govde, yetki = 'Bearer owner') => new Promise((ok, no) => { const h = { 'Content-Type': 'application/json' }; if (yetki) h.Authorization = yetki;
  const q = http.request({ host: '127.0.0.1', port, path: yol, method: yontem, headers: h }, r => { let b = ''; r.setEncoding('utf8'); r.on('data', d => b += d); r.on('end', () => ok({ s: r.statusCode, b })); });
  q.on('error', no); if (govde) q.write(govde); q.end(); });
const DOK = `/v1/projects/${PROJE}/databases/(default)/documents`, AD = `projects/${PROJE}/databases/(default)/documents`;
const temizle = async () => (await istek(P.firestore, `/emulator/v1/projects/${PROJE}/databases/(default)/documents`, 'DELETE')).s === 200 && (await istek(P.auth, `/emulator/v1/projects/${PROJE}/accounts`, 'DELETE')).s === 200;
async function kuralYukle(dosya, icerik) { const r = await istek(P.firestore, `/emulator/v1/projects/${PROJE}:securityRules`, 'PUT', JSON.stringify({ rules: { files: [{ name: dosya, content: icerik ?? fs.readFileSync(path.join(ROOT, dosya), 'utf8') }] } }));
  if (r.s !== 200) throw new Error('kural yüklenemedi: ' + dosya + ' ' + r.b.slice(0, 600)); }
const enc = (v) => v === null || v === undefined ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : typeof v === 'string' ? { stringValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
const dec = (f) => 'nullValue' in f ? null : 'booleanValue' in f ? f.booleanValue : 'integerValue' in f ? +f.integerValue : 'doubleValue' in f ? f.doubleValue : 'stringValue' in f ? f.stringValue
  : 'timestampValue' in f ? f.timestampValue : 'arrayValue' in f ? (f.arrayValue.values || []).map(dec) : 'mapValue' in f ? Object.fromEntries(Object.entries(f.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : undefined;
const sunucuYaz = async (yol, veri) => (await istek(P.firestore, `${DOK}/${yol}`, 'PATCH', JSON.stringify({ fields: enc(veri).mapValue.fields }))).s === 200;
async function oku(yol) { const r = await istek(P.firestore, `${DOK}/${yol}`); if (r.s !== 200) return null; return dec({ mapValue: JSON.parse(r.b) }); }
async function say(kol) { const r = await istek(P.firestore, `${DOK}/isletme/${IID}/${kol}?pageSize=300`); if (r.s !== 200) return 0; return (JSON.parse(r.b).documents || []).length; }
const KUL = { admin: { e: 'admin@ornek.test', rol: 'admin', ad: 'Sentetik Yönetici' }, ortak: { e: 'ortak@ornek.test', rol: 'ortak', ad: 'Sentetik Ortak' },
  magaza: { e: 'magaza@ornek.test', rol: 'magaza', ad: 'Sentetik Mağaza', lokler: ['L1'] }, depocu: { e: 'depocu@ornek.test', rol: 'depocu', ad: 'Sentetik Depocu' },
  onaysiz: { e: 'onaysiz@ornek.test', rol: 'admin', ad: 'Onaysız', onay: false }, baska: { e: 'baska@ornek.test', rol: 'admin', ad: 'Başka İşletme', isletme: 'baska-isletme' } };
const SIFRE = 'sentetik-parola-123';
async function kullanicilar() { for (const [ad, k] of Object.entries(KUL)) { const r = await istek(P.auth, `/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-anahtar`, 'POST', JSON.stringify({ email: k.e, password: SIFRE, returnSecureToken: true }), null);
  const j = JSON.parse(r.b); k.uid = j.localId; k.tok = j.idToken; const belge = { rol: k.rol, onay: k.onay !== false, ad: k.ad }; if (k.lokler) belge.lokler = k.lokler; if (k.isletme) belge.isletme = k.isletme;
  if (!k.uid || !(await sunucuYaz('kullanicilar/' + k.uid, belge))) throw new Error('kullanıcı hazırlanamadı: ' + ad); } }

// ---------- gün sonu belgeleri (uygulama modülünden BAĞIMSIZ, elle kurulur: kurcalanmış istemci) ----------
const GUN = 86400000, ist0 = (t) => Math.floor((t + 3 * 3600000) / GUN) * GUN - 3 * 3600000;
const BUGUN = ist0(Date.now()), DUN = BUGUN - GUN, YARIN = BUGUN + GUN;
const KUR0 = { USD: 32.5, EUR: 35.25 }, KZ0 = { USD: 1700000000000, EUR: 1700000000000 }, BEK = { nakitTL: 1000, nakitUSD: 10, pos: 500 };
const farkH = (s, b, k) => { let t = 0; for (const [c, v] of Object.entries(s)) t += (v - (b[c] || 0)) * (c === 'nakitUSD' ? k.USD : c === 'nakitEUR' ? k.EUR : 1); return +t.toFixed(2); };
function surum({ kim = 'admin', gun = BUGUN, lok = 'hepsi', rev = 0, tur = rev ? 'degisiklik' : 'ilk', gerekce = rev ? 'sayım hatası düzeltildi' : null, eski = null, sayim = { nakitTL: 990, pos: 500 },
  beklenen = BEK, kur = KUR0, kurZaman = KZ0, fark, dogrulanmis = tur !== 'gecis', eskiKayit = null, kul, kulAd, kulMail, ozel = {}, basOzel = {} } = {}) {
  const k = KUL[kim], a = gun + '_' + lok, id = a + '~' + rev, y = { sayim, fark: fark !== undefined ? fark : (kur ? farkH(sayim, beklenen, kur) : farkH(sayim, beklenen, { USD: 1, EUR: 1 })) };
  const g = { anahtar: a, gun, lok, rev, tur, gerekce, eski, yeni: y, beklenen, kur, kurZaman, dogrulanmis, eskiKayit, kul: kul ?? k.uid, kulAd: kulAd ?? k.ad, kulMail: kulMail ?? k.e, uyg: 202, ...ozel };
  const b = { anahtar: a, gun, lok, rev, son: id, tur, sayim: y.sayim, fark: y.fark, beklenen, kur, kurZaman, dogrulanmis, kul: kul ?? k.uid, ...basOzel };
  return { a, id, g, b, k }; }
const yazim = (yol, veri, zaman = true) => ({ update: { name: `${AD}/${yol}`, fields: enc(veri).mapValue.fields }, ...(zaman ? { updateTransforms: [{ fieldPath: 'z', setToServerValue: 'REQUEST_TIME' }] } : {}) });
let SON_RED = '';
async function gonder(kim, yazimlar) { const r = await istek(P.firestore, `${DOK}:commit`, 'POST', JSON.stringify({ writes: yazimlar }), 'Bearer ' + KUL[kim].tok); if (r.s !== 200) { SON_RED = r.b.slice(0, 1500); if (process.env.IQ_HATA) console.log('RED:', SON_RED); } return r.s === 200; }
const ikili = (s, { yalniz = null, zaman = true } = {}) => [...(yalniz !== 'bas' ? [yazim(`isletme/${IID}/gunSonuGecmis/${s.id}`, s.g, zaman)] : []), ...(yalniz !== 'gecmis' ? [yazim(`isletme/${IID}/gunSonuGuncel/${s.a}`, s.b, zaman)] : [])];
const kaydet = (s, o) => gonder(s.k ? Object.keys(KUL).find(x => KUL[x] === s.k) : 'admin', ikili(s, o));
async function zincir(o = {}) { const s0 = surum({ ...o, rev: 0, tur: o.tur0 || 'ilk', gerekce: o.tur0 === 'gec' ? 'akşam internet yoktu, geç kaydedildi' : null, dogrulanmis: o.tur0 !== 'gecis', eskiKayit: o.tur0 === 'gecis' ? { tarih: 1700000000000, fark: -10, sayilanNakit: 990 } : null });
  if (!(await kaydet(s0))) return null; return s0; }
const sonraki = (onceki, o = {}) => surum({ gun: onceki.g.gun, lok: onceki.g.lok, rev: onceki.g.rev + 1, eski: onceki.g.yeni, beklenen: onceki.g.beklenen, kur: onceki.g.kur, kurZaman: onceki.g.kurZaman, dogrulanmis: onceki.g.dogrulanmis, ...o });

const RAPOR = {};
for (const KD of ['firestore.rules', 'firestore.v2.rules']) {
  if (!(await temizle())) dur('temizlenemedi'); await kuralYukle(KD); await kullanicilar(); const K = KD === 'firestore.rules' ? 'R' : 'V';
  // R1 mutlu yol
  const s0 = surum(); const r1 = await kaydet(s0);
  const s1 = sonraki(s0, { sayim: { nakitTL: 1000, pos: 500 } }); const r2 = await kaydet(s1);
  const s2 = sonraki(s1, { kim: 'ortak', sayim: { nakitTL: 1000, pos: 500, nakitUSD: 10 }, gerekce: 'dolar kasası da sayıldı' }); const r3 = await kaydet(s2);
  const bas = await oku(`isletme/${IID}/gunSonuGuncel/${s0.a}`), g0 = await oku(`isletme/${IID}/gunSonuGecmis/${s0.id}`);
  T(`${K}1 [${KD}] ilk kayıt (gerekçesiz) + yönetici değişikliği + ortak değişikliği (gerekçeli) KABUL; güncel kayıt son sürümü gösterir, zaman sunucudan`,
    r1 && r2 && r3 && bas && bas.rev === 2 && bas.son === s0.a + '~2' && bas.sayim.nakitUSD === 10 && g0 && /^\d{4}-/.test(String(g0.z)) && g0.yeni.sayim.nakitTL === 990, { r1, r2, r3, bas, g0 });
  // R2 yetki ve izolasyon
  const yt = {}; for (const kim of ['magaza', 'depocu', 'onaysiz', 'baska']) yt[kim] = await kaydet(sonraki(s2, { kim, sayim: { nakitTL: 1, pos: 1 } }));
  const okuma = {}; for (const kim of ['magaza', 'depocu', 'baska']) okuma[kim] = (await istek(P.firestore, `${DOK}/isletme/${IID}/gunSonuGecmis/${s0.id}`, 'GET', null, 'Bearer ' + KUL[kim].tok)).s;
  T(`${K}2 [${KD}] mağaza, depocu, onaysız kullanıcı ve BAŞKA işletmenin yöneticisi yazamaz ve okuyamaz`, Object.values(yt).every(x => x === false) && Object.values(okuma).every(x => x === 403), { yt, okuma });
  // R3 sahte kimlik / ad / e-posta / zaman
  const sahte = { kul: await kaydet(sonraki(s2, { kul: KUL.ortak.uid })), kulAd: await kaydet(sonraki(s2, { kulAd: 'Başkası' })), kulMail: await kaydet(sonraki(s2, { kulMail: 'baska@ornek.test' })),
    zaman: await gonder('admin', ikili(sonraki(s2), { zaman: false }).map(w => ({ ...w, update: { ...w.update, fields: { ...w.update.fields, z: { integerValue: '1700000000000' } } } }))),
    zamanYalnizGecmis: await gonder('admin', ikili(sonraki(s2)).map((w, i) => i === 0 ? { update: { ...w.update, fields: { ...w.update.fields, z: { integerValue: '1700000000000' } } } } : w)),
    zamanYalnizBas: await gonder('admin', ikili(sonraki(s2)).map((w, i) => i === 1 ? { update: { ...w.update, fields: { ...w.update.fields, z: { integerValue: '1700000000000' } } } } : w)) };
  T(`${K}3 [${KD}] sahte kullanıcı kimliği, sahte ad, sahte e-posta ve cihazdan gelen zaman (ikisinde, yalnız geçmişte, yalnız güncel kayıtta) REDDEDİLİR`, Object.values(sahte).every(x => x === false), sahte);
  // R4 zincir / sıra / atomik bağ
  const zn = { atla: await kaydet(sonraki(s2, { rev: 4 })), geri: await kaydet(sonraki(s2, { rev: 2 })), eskiYanlis: await kaydet(sonraki(s2, { eski: s1.g.yeni })),
    yalnizGecmis: await gonder('admin', ikili(sonraki(s2), { yalniz: 'gecmis' })), yalnizBas: await gonder('admin', ikili(sonraki(s2), { yalniz: 'bas' })),
    basUyusmaz: await kaydet(sonraki(s2, { basOzel: { sayim: { nakitTL: 7 } } })), sonYanlis: await kaydet(sonraki(s2, { basOzel: { son: s0.a + '~1' } })),
    basEskiSurumeGeri: await gonder('admin', [yazim(`isletme/${IID}/gunSonuGuncel/${s0.a}`, s1.b)]) };   /* güncel kaydı var olan eski sürüme (1) geri çevirme */
  T(`${K}4 [${KD}] sıra atlama / geri alma, güncel kaydı eski sürüme geri çevirme, eski değer ≠ önceki yeni, yalnız geçmiş ya da yalnız güncel kayıt, güncel kayıt geçmişle uyuşmaz → REDDEDİLİR (ikisi birlikte ya da hiç)`,
    Object.values(zn).every(x => x === false) && (await oku(`isletme/${IID}/gunSonuGuncel/${s0.a}`)).rev === 2 && await say('gunSonuGecmis') === 3, zn);
  // R5 değiştirilemez alanlar + fark + gerekçe
  const dg = { beklenen: await kaydet(sonraki(s2, { beklenen: { ...BEK, nakitTL: 990 } })), kur: await kaydet(sonraki(s2, { kur: { USD: 40, EUR: 35.25 } })), kurZaman: await kaydet(sonraki(s2, { kurZaman: { USD: Date.now(), EUR: KZ0.EUR } })),
    sahteFark: await kaydet(sonraki(s2, { sayim: { nakitTL: 900, pos: 500, nakitUSD: 10 }, fark: 0 })), gerekceYok: await kaydet(sonraki(s2, { gerekce: null })),
    gerekceKisa: await kaydet(sonraki(s2, { gerekce: 'kısa düz' })), gerekceAnlamsiz: await kaydet(sonraki(s2, { gerekce: '..........!!' })), tekKelime: await kaydet(sonraki(s2, { gerekce: 'aaaaaaaaaaaaaa' })),
    degisiklikYok: await kaydet(sonraki(s2, { sayim: s2.g.yeni.sayim })), gun: await kaydet(sonraki(s2, { ozel: { gun: DUN } })), lok: await kaydet(sonraki(s2, { ozel: { lok: 'L1' } })),
    dogrulanmis: await kaydet(sonraki(s2, { dogrulanmis: false })), fazlaAlan: await kaydet(sonraki(s2, { ozel: { not: 'x' } })), yabanciKanal: await kaydet(sonraki(s2, { sayim: { nakitTL: 1, altin: 5 } })) };
  T(`${K}5 [${KD}] beklenen, kur, kur zamanı, gün, mağaza, doğrulanmış işareti değiştirilemez; sahte fark, gerekçesiz / kısa / anlamsız gerekçe, değişikliksiz sürüm, fazla alan, bilinmeyen kanal REDDEDİLİR`,
    Object.values(dg).every(x => x === false), dg);
  const s3 = sonraki(s2, { sayim: { nakitTL: 1005, pos: 500, nakitUSD: 9.5 }, gerekce: '   akşam dolar yeniden sayıldı   ' });
  T(`${K}5b [${KD}] döviz farkı kayıtlı kurla hesaplanır (bugünkü kur değil): 9,5 $ × 32,5 → kabul`, await kaydet(s3) && Math.abs(s3.g.yeni.fark - (5 - 0.5 * 32.5)) < 0.001, s3.g.yeni);
  // R6 değiştirme / silme
  const g3yol = `${DOK}/isletme/${IID}/gunSonuGecmis/${s3.id}`, b3yol = `${DOK}/isletme/${IID}/gunSonuGuncel/${s3.a}`, T_ = 'Bearer ' + KUL.admin.tok;
  const ds = { gecmisGuncelle: (await istek(P.firestore, g3yol + '?updateMask.fieldPaths=gerekce', 'PATCH', JSON.stringify({ fields: { gerekce: { stringValue: 'sonradan değiştirilen gerekçe' } } }), T_)).s,
    gecmisSil: (await istek(P.firestore, g3yol, 'DELETE', null, T_)).s, gecmis0Sil: (await istek(P.firestore, `${DOK}/isletme/${IID}/gunSonuGecmis/${s0.id}`, 'DELETE', null, T_)).s,
    basSil: (await istek(P.firestore, b3yol, 'DELETE', null, T_)).s, basGuncelle: (await istek(P.firestore, b3yol + '?updateMask.fieldPaths=sayim', 'PATCH', JSON.stringify({ fields: { sayim: enc({ nakitTL: 5 }) } }), T_)).s,
    ilkUstuneYaz: await kaydet(surum({ sayim: { nakitTL: 1 } })) };
  T(`${K}6 [${KD}] geçmiş sürümü değiştirme / silme, ilk sürümü silme, güncel kaydı silme ya da tek başına değiştirme, ilk sürümün üstüne yeniden "ilk" yazma → REDDEDİLİR (yönetici dahil)`,
    ds.gecmisGuncelle === 403 && ds.gecmisSil === 403 && ds.gecmis0Sil === 403 && ds.basSil === 403 && ds.basGuncelle === 403 && ds.ilkUstuneYaz === false && await say('gunSonuGecmis') === 4, ds);
  // R7 eşzamanlı aynı sıra: iki istek aynı anda — biri kabul, öbürü RED; kazananın değeri durur
  const sA = sonraki(s3, { sayim: { nakitTL: 1111, pos: 500, nakitUSD: 9.5 }, gerekce: 'birinci cihaz yeniden saydı' }), sB = sonraki(s3, { kim: 'ortak', sayim: { nakitTL: 2222, pos: 500, nakitUSD: 9.5 }, gerekce: 'ikinci cihaz yeniden saydı' });
  const [ea, eb] = await Promise.all([kaydet(sA), kaydet(sB)]); const bs = await oku(`isletme/${IID}/gunSonuGuncel/${s0.a}`), son = await oku(`isletme/${IID}/gunSonuGecmis/${s0.a}~4`);
  T(`${K}7 [${KD}] iki cihaz AYNI sırayı aynı anda yazar → yalnız biri kabul, öbürü REDDEDİLİR; güncel kayıt ve geçmiş kazananla aynı (sessiz ezme yok)`,
    (ea !== eb) && bs.rev === 4 && son && son.yeni.sayim.nakitTL === bs.sayim.nakitTL && bs.sayim.nakitTL === (ea ? 1111 : 2222), { ea, eb, bs: bs && bs.sayim, son: son && son.yeni });
  // R8 İstanbul günü
  const gn = { dunIlk: await kaydet(surum({ gun: DUN, lok: 'L1' })), yarinIlk: await kaydet(surum({ gun: YARIN, lok: 'L1' })), utcGeceYarisi: await kaydet(surum({ gun: BUGUN + 3 * 3600000, lok: 'L2' })),
    dunGecGerekcesiz: await kaydet(surum({ gun: DUN, lok: 'L1', tur: 'gec', gerekce: null })), bugunGec: await kaydet(surum({ gun: BUGUN, lok: 'L3', tur: 'gec', gerekce: 'bugün geç kayıt denemesi' })),
    anahtarUyusmaz: await gonder('admin', ikili(surum({ lok: 'L4' })).map(w => ({ ...w, update: { ...w.update, name: w.update.name.replace(/_L4/g, '_L5') } }))) };
  const dunGec = await kaydet(surum({ gun: DUN, lok: 'L1', tur: 'gec', gerekce: 'akşam internet yoktu, geç kaydedildi' }));
  T(`${K}8 [${KD}] sunucu saatine göre İstanbul günü: dün için "ilk" RED, yarın RED, İstanbul gece yarısı olmayan gün RED, gerekçesiz geç kayıt RED, bugün için "geç" RED, kimlik/anahtar uyuşmazlığı RED; dün için gerekçeli GEÇ kayıt KABUL`,
    Object.values(gn).every(x => x === false) && dunGec === true, { gn, dunGec });
  // R9 eski kayıt geçişi (doğrulanmamış başlangıç) + sonrası
  const sg = surum({ gun: DUN - GUN, lok: 'hepsi', tur: 'gecis', dogrulanmis: false, kur: null, kurZaman: null, beklenen: { nakitTL: 1000 }, sayim: { nakitTL: 990 }, eskiKayit: { tarih: null, fark: -10, sayilanNakit: 990 } });
  const gc = { gecis: await kaydet(sg), gecisDogrulanmisDiye: await kaydet(surum({ gun: DUN - 2 * GUN, tur: 'gecis', dogrulanmis: true, eskiKayit: { tarih: null, fark: null, sayilanNakit: null } })),
    dovizKursuz: await kaydet(sonraki(sg, { sayim: { nakitTL: 990, nakitUSD: 3 }, fark: 0, gerekce: 'dolar da sayılmış, eklendi' })),
    dovizKursuzNull: await kaydet(sonraki(sg, { sayim: { nakitTL: 990, nakitUSD: 3 }, fark: null, gerekce: 'dolar da sayılmış, eklendi' })) };
  const bg = await oku(`isletme/${IID}/gunSonuGuncel/${sg.a}`);
  T(`${K}9 [${KD}] eski kayıt "doğrulanmamış başlangıç" olarak geçer (kur uydurulmaz: kursuz kayıtta döviz sayımının farkı yalnız "hesaplanamaz" olabilir); "doğrulanmış" etiketiyle geçiş RED; doğrulanmamış işaret sonraki sürümlerde korunur`,
    gc.gecis && !gc.gecisDogrulanmisDiye && !gc.dovizKursuz && gc.dovizKursuzNull && bg.dogrulanmis === false && bg.rev === 1 && bg.fark === null, { gc, bg });
  RAPOR[KD] = { gecmis: await say('gunSonuGecmis'), guncel: await say('gunSonuGuncel') };
}
T('R10 iki kural dosyasındaki gün sonu bloğu BİREBİR aynı', (() => { const b = (f) => { const s = fs.readFileSync(path.join(ROOT, f), 'utf8'); return s.slice(s.indexOf('// >>> v202 GÜN SONU'), s.indexOf('// <<< v202 GÜN SONU')); }; return b('firestore.rules').length > 1000 && b('firestore.rules') === b('firestore.v2.rules'); })());

// ================= S — gerçek uygulama modülü + gerçek SDK (tarayıcı) =================
if (fs.existsSync(path.join(ROOT, 'js/gunsonu-gecmis.mjs')) && !process.env.IQ_YALNIZ_R) {
  await import(path.join(ROOT, 'test/emulator/40p-sdk.mjs')).then(m => m.calistir({ ROOT, P, PROJE, SDK_DIR, KUL, SIFRE, IID, T, bekle, temizle, kullanicilar, kuralYukle, oku, say, BUGUN, DUN, GUN, chromium, setBr: (b) => { _br = b; }, setSrv: (s) => { _srv = s; } }));
}

await temizle(); try { if (_br) await _br.close(); } catch (e) { /* kapalı */ } try { if (_srv) _srv.close(); } catch (e) { /* kapalı */ } await emuDurdur();
T('Y1 [yalıtım] emülatör kapandı, geçici klasör silindi', !!emuBitti && (fs.rmSync(GECICI, { recursive: true, force: true }), !fs.existsSync(GECICI)));
T('Y2 [depo] git durumu başta ve sonda aynı', JSON.stringify(gitDurum()) === JSON.stringify(git0));
console.log('BİLGİ belge sayıları (kural dosyası başına):', JSON.stringify(RAPOR));
console.log(`\n${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
