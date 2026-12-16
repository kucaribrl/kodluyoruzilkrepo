// Test 40r — v233 YÖNETİMSEL AYARLAR + PROGRAM HESABI, GERÇEK firestore.v2.rules ile (Firebase EMÜLATÖRÜ; yalnız YEREL, CI'ya GİRMEZ).
// Çalıştırma: IQ_EMU_DIR=<firebase-tools + firebase@10.12.0 klasörü, depo DIŞINDA> node test/emulator/40r-ayar-program-hesabi.mjs
// A — ayar/{ad} yazımı (doğrudan REST toplu yazım, işlem belgesiyle birlikte: kurcalanmış istemci gibi): yönetimsel ayarlar (firma, kademe, minSiparis,
//     kampanya, lokasyonlar, satici) yalnız yönetici / ortak; personelin günlük ayarları (kur, sayaç, kupon kullanımı, düzenli gider, durak şablonu)
//     yetkili rolde açık kalır; js/bulut2/cekirdek.mjs YONETICI_AYAR listesi kuraldakiyle aynı.
// C — (v239) fason takipçinin ürün / malzeme kaydı yalnız üretim / fasona iade işleminde kabul edilir (uygulama süzgeci cekirdek.rolIzinli ile aynı).
// B — program hesabı (rol 'ajan'): yazdırma kuyruğunu okur / günceller / siler (v238: WhatsApp kuyruğu kaldırıldı — kimse erişemez), yalnız kendi kalp atışı belgesini oluşturur; işletme verisini
//     (kayıt, özet, ayar, işlem, kullanıcılar, kök) OKUYAMAZ; onaysız program hesabı hiçbir şey yapamaz. Mağaza iş ekler ama kuyruğu okuyamaz (değişmedi).
// Yalıtım 40e / 40p ile aynı: demo proje, 127.0.0.1, sentetik veri; depo değişmez.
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
console.log(`ORTAM: Firebase EMÜLATÖRÜ (gerçek Firebase DEĞİL) · proje ${PROJE} · kurallar firestore.v2.rules`);

// ---------- emülatör ----------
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
const KUL = { admin: { e: 'admin@ornek.test', rol: 'admin' }, ortak: { e: 'ortak@ornek.test', rol: 'ortak' }, magaza: { e: 'magaza@ornek.test', rol: 'magaza' },
  depocu: { e: 'depocu@ornek.test', rol: 'depocu' }, fasontakip: { e: 'fasontakip@ornek.test', rol: 'fasontakip' }, ajan: { e: 'program@ornek.test', rol: 'ajan' },
  ajanOnaysiz: { e: 'program2@ornek.test', rol: 'ajan', onay: false }, musteri: { e: 'musteri@ornek.test', rol: 'musteri' } };
const SIFRE = 'sentetik-parola-123';
async function kullanicilar() { for (const [ad, k] of Object.entries(KUL)) { const r = await istek(P.auth, `/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-anahtar`, 'POST', JSON.stringify({ email: k.e, password: SIFRE, returnSecureToken: true }), null);
  const j = JSON.parse(r.b); k.uid = j.localId; k.tok = j.idToken; if (!k.uid || !(await sunucuYaz('kullanicilar/' + k.uid, { rol: k.rol, onay: k.onay !== false, ad: 'Sentetik ' + ad }))) throw new Error('kullanıcı hazırlanamadı: ' + ad); } }
const B = (k) => 'Bearer ' + KUL[k].tok;
let opNo = 0;
// İşlem belgesi + ayar belgesi tek toplu yazımda (uygulamanın firestore-adaptor yazımıyla aynı şekil)
async function ayarYaz(kim, ad, deger) { const id = 'op-' + kim + '-' + (++opNo), kok = `${AD}/isletme/${IID}`;
  const govde = { writes: [
    { update: { name: `${kok}/islemler/${id}`, fields: enc({ id, kul: KUL[kim].uid, etki: {}, anahtarlar: [], kayitlar: [], skalerler: [ad], tur: 'genel', aciklama: 'ayar' }).mapValue.fields },
      currentDocument: { exists: false }, updateTransforms: [{ fieldPath: 'zaman', setToServerValue: 'REQUEST_TIME' }] },
    { update: { name: `${kok}/ayar/${ad}`, fields: enc({ j: JSON.stringify(deger), _op: id, _m: Date.now() }).mapValue.fields }, updateTransforms: [{ fieldPath: 'z', setToServerValue: 'REQUEST_TIME' }] } ] };
  const r = await istek(P.firestore, `/v1/projects/${PROJE}/databases/(default)/documents:commit`, 'POST', JSON.stringify(govde), B(kim)); return r.s === 200 ? 'ok' : 'red'; }
async function kayitYaz(kim, L, id, tur) { const op = 'op-' + kim + '-' + (++opNo), kok = `${AD}/isletme/${IID}`;
  const govde = { writes: [
    { update: { name: `${kok}/islemler/${op}`, fields: enc({ id: op, kul: KUL[kim].uid, etki: {}, anahtarlar: [], kayitlar: [L + '/' + id], skalerler: [], tur }).mapValue.fields },
      currentDocument: { exists: false }, updateTransforms: [{ fieldPath: 'zaman', setToServerValue: 'REQUEST_TIME' }] },
    { update: { name: `${kok}/k_${L}/${id}`, fields: enc({ j: JSON.stringify({ id, ad: 'Sentetik numune' }), _op: op, _m: Date.now() }).mapValue.fields }, updateTransforms: [{ fieldPath: 'z', setToServerValue: 'REQUEST_TIME' }] } ] };
  const r = await istek(P.firestore, `/v1/projects/${PROJE}/databases/(default)/documents:commit`, 'POST', JSON.stringify(govde), B(kim)); return r.s === 200 ? 'ok' : 'red'; }
const yaz = async (kim, yol, veri, yontem = 'PATCH') => (await istek(P.firestore, `${DOK}/${yol}`, yontem, JSON.stringify({ fields: enc(veri).mapValue.fields }), B(kim))).s === 200 ? 'ok' : 'red';
const olustur = async (kim, kol, id, veri) => (await istek(P.firestore, `${DOK}/${kol}?documentId=${encodeURIComponent(id)}`, 'POST', JSON.stringify({ fields: enc(veri).mapValue.fields }), B(kim))).s === 200 ? 'ok' : 'red';
const okuK = async (kim, yol) => (await istek(P.firestore, `${DOK}/${yol}`, 'GET', null, B(kim))).s === 200 ? 'ok' : 'red';
const sil = async (kim, yol) => (await istek(P.firestore, `${DOK}/${yol}`, 'DELETE', null, B(kim))).s === 200 ? 'ok' : 'red';

try {
  if (!(await temizle())) throw new Error('emülatör temizlenemedi');
  await kuralYukle('firestore.v2.rules'); await kullanicilar();

  // ---------------- A: ayarlar ----------------
  const YON = ['firma', 'firmaTel', 'satici', 'kademe', 'minSiparis', 'kampanya', 'lokasyonlar'], GUN = ['kurUSD', 'kurDamgaUSD', 'seq', 'kuponlar', 'duzenliGider', 'portalTaslak', 'durakSablon', 'malKat'];
  const a1 = {}; for (const ad of YON) a1[ad] = await ayarYaz('magaza', ad, ad === 'kademe' ? [{ min: 1, ind: 95 }] : 'kurcalanmış');
  T('A1 mağaza yönetimsel ayarları YAZAMAZ (firma, satıcı, kademe, en az sipariş, kampanya, lokasyonlar)', Object.values(a1).every(x => x === 'red'), a1);
  const a2 = {}; for (const ad of YON) a2[ad] = await ayarYaz('fasontakip', ad, 'kurcalanmış');
  T('A2 fason takipçi yönetimsel ayarları YAZAMAZ', Object.values(a2).every(x => x === 'red'), a2);
  const a3 = {}; for (const ad of GUN) a3[ad] = await ayarYaz('magaza', ad, ad === 'kurUSD' ? 42.5 : [{ x: 1 }]);
  T('A3 mağaza günlük ayarları yazmaya DEVAM EDER (kur, kur damgası, sayaç, kupon kullanımı, düzenli gider, portal taslağı, durak şablonu, malzeme kategorisi)', Object.values(a3).every(x => x === 'ok'), a3);
  const a4 = { durakSablon: await ayarYaz('fasontakip', 'durakSablon', { Kesim: ['x'] }), kurUSD: await ayarYaz('fasontakip', 'kurUSD', 42.6) };
  T('A4 fason takipçi günlük ayarları yazmaya devam eder (durak şablonu, kur)', a4.durakSablon === 'ok' && a4.kurUSD === 'ok', a4);
  const a5 = {}; for (const kim of ['admin', 'ortak']) for (const ad of YON) a5[kim + ':' + ad] = await ayarYaz(kim, ad, 'yönetici');
  T('A5 yönetici ve ortak yönetimsel ayarları YAZAR', Object.values(a5).every(x => x === 'ok'), a5);
  const a6 = { depocu: await ayarYaz('depocu', 'kurUSD', 1), rolAyar: await ayarYaz('magaza', 'rolAyar', {}), ajan: await ayarYaz('ajan', 'seq', {}) };
  T('A6 değişmeyenler: depocu ayar yazamaz, mağaza rolAyar yazamaz, program hesabı hiçbir ayar yazamaz', Object.values(a6).every(x => x === 'red'), a6);
  { const C = await import(path.join(ROOT, 'js/bulut2/cekirdek.mjs')); const kural = fs.readFileSync(path.join(ROOT, 'firestore.v2.rules'), 'utf8');
    const m = /function yoneticiAyar\(ad\) \{ return ad in \[([\s\S]*?)\]; \}/.exec(kural); const kListe = m ? [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]).sort() : [];
    const izinM = C.rolIzinli('magaza'), izinA = C.rolIzinli('admin');
    T('A7 uygulama süzgeci kuralla AYNI: YONETICI_AYAR = kuraldaki liste; mağaza cihazı bunları göndermez (işlem reddedilmez, süzülür), günlükleri gönderir',
      JSON.stringify([...C.YONETICI_AYAR].sort()) === JSON.stringify(kListe) && C.YONETICI_AYAR.every(ad => !izinM('skaler', ad) && izinA('skaler', ad)) && GUN.every(ad => izinM('skaler', ad)) && !izinM('skaler', 'rolAyar'),
      { kod: C.YONETICI_AYAR, kural: kListe }); }

  // ---------------- C (v239): fason takipçinin ürün / malzeme kaydı yalnız üretim işleminde ----------------
  const c1 = { urunUretim: await kayitYaz('fasontakip', 'urunler', 'u-numune1', 'uretim'), hmIade: await kayitYaz('fasontakip', 'hammadde', 'h-numune1', 'fasonIade'),
    urunStok: await kayitYaz('fasontakip', 'urunler', 'u-numune2', 'stok'), urunGenel: await kayitYaz('fasontakip', 'urunler', 'u-numune3', 'genel'), satis: await kayitYaz('fasontakip', 'satislar', 's-1', 'uretim') };
  T('C1 fason takipçi yeni ürün / malzeme kaydını ÜRETİM işlemiyle yazar (uygulama süzgeci artık gönderir); stok / genel işlemde ve satış kaydında reddedilir',
    c1.urunUretim === 'ok' && c1.hmIade === 'ok' && c1.urunStok === 'red' && c1.urunGenel === 'red' && c1.satis === 'red', c1);
  // ---------------- B: program hesabı ----------------
  for (const [id, v] of [['yazdirma/is1', { durum: 'bekliyor', fis: 'x' }], ['yazdirma/is2', { durum: 'bekliyor' }], ['wa_kuyruk/m1', { durum: 'bekliyor', tel: '905550000000', metin: 'x' }],
    ['k_urunler/u1', { j: '{}' }], ['ozet/u-1', { deger: 5 }], ['ayar/kurUSD', { j: '42' }], ['islemler/opX', { kul: 'x' }]]) await sunucuYaz(`isletme/${IID}/${id}`, v);
  await sunucuYaz(`isletme/${IID}`, { ad: 'Sentetik İşletme' });
  const K = `isletme/${IID}`;
  const b1 = { okuIs: await okuK('ajan', `${K}/yazdirma/is1`), guncelle: await yaz('ajan', `${K}/yazdirma/is1`, { durum: 'basildi' }), sil: await sil('ajan', `${K}/yazdirma/is2`),
    kalpAtisi: await olustur('ajan', `${K}/yazdirma`, '_ajan_durum', { t: Date.now() }), kalpGuncelle: await yaz('ajan', `${K}/yazdirma/_ajan_durum`, { t: Date.now() + 1 }) };
  T('B1 program hesabı yazdırma kuyruğunu okur / günceller / siler, kalp atışı belgesini oluşturur', Object.values(b1).every(x => x === 'ok'), b1);
  const b1w = {}; for (const kim of ['admin', 'ortak', 'magaza', 'ajan']) { b1w[kim + ':oku'] = await okuK(kim, `${K}/wa_kuyruk/m1`); b1w[kim + ':ekle'] = await olustur(kim, `${K}/wa_kuyruk`, 'yeni-' + kim, { tel: '1' }); }
  T('B1w (v238) WhatsApp kuyruğu kaldırıldı: yönetici dahil kimse okuyamaz / ekleyemez', Object.values(b1w).every(x => x === 'red'), b1w);
  const b2 = { isEkle: await olustur('ajan', `${K}/yazdirma`, 'sahte-is', { durum: 'bekliyor' }) };
  T('B2 program hesabı kuyruğa İŞ EKLEYEMEZ (yalnız kalp atışı)', Object.values(b2).every(x => x === 'red'), b2);
  const b3 = { kayit: await okuK('ajan', `${K}/k_urunler/u1`), ozet: await okuK('ajan', `${K}/ozet/u-1`), ayar: await okuK('ajan', `${K}/ayar/kurUSD`), islem: await okuK('ajan', `${K}/islemler/opX`),
    kok: await okuK('ajan', K), baskaKul: await okuK('ajan', `kullanicilar/${KUL.admin.uid}`), kayitYaz: await yaz('ajan', `${K}/k_urunler/u9`, { j: '{}' }) };
  T('B3 program hesabı işletme verisini OKUYAMAZ / YAZAMAZ (kayıt, bakiye/stok özeti, ayar, işlem, kök belge, başka kullanıcı)', Object.values(b3).every(x => x === 'red'), b3);
  await sunucuYaz(`${K}/yazdirma/is3`, { durum: 'bekliyor' }); await sunucuYaz(`${K}/wa_kuyruk/m2`, { durum: 'bekliyor' });
  const b4 = { oku: await okuK('ajanOnaysiz', `${K}/yazdirma/is3`), guncelle: await yaz('ajanOnaysiz', `${K}/yazdirma/is3`, { durum: 'x' }),
    kalp: await olustur('ajanOnaysiz', `${K}/yazdirma`, '_ajan_durum2', { t: 1 }) };
  T('B4 onaysız (erişimi kapatılmış) program hesabı kuyruklara erişemez', Object.values(b4).every(x => x === 'red'), b4);
  const b5 = { magazaIs: await olustur('magaza', `${K}/yazdirma`, 'is-m', { durum: 'bekliyor' }), magazaOku: await okuK('magaza', `${K}/yazdirma/is3`),
    musteriOku: await okuK('musteri', `${K}/yazdirma/is3`), adminOku: await okuK('admin', `${K}/yazdirma/is3`), ortakOku: await okuK('ortak', `${K}/yazdirma/is3`) };
  T('B5 değişmeyenler: mağaza iş ekler ama kuyruğu okuyamaz; müşteri okuyamaz; yönetici ve ortak okur',
    b5.magazaIs === 'ok' && b5.magazaOku === 'red' && b5.musteriOku === 'red' && b5.adminOku === 'ok' && b5.ortakOku === 'ok', b5);
  const b6 = { kendiRol: await yaz('ajan', `kullanicilar/${KUL.ajan.uid}`, { rol: 'admin', onay: true, ad: 'x' }), musteriRol: await yaz('musteri', `kullanicilar/${KUL.musteri.uid}`, { rol: 'ajan', onay: true, ad: 'x' }) };
  T('B6 kimse kendini program / yönetici yapamaz (rolü yalnız yönetici verir)', Object.values(b6).every(x => x === 'red'), b6);
} catch (e) { await acilKapanis(e); }
await emuDurdur(); try { fs.rmSync(GECICI, { recursive: true, force: true }); } catch (e) { /* yok */ }
T('Y9 [depo] git durumu başta ve sonda aynı', JSON.stringify(gitDurum()) === JSON.stringify(git0));
console.log(`\n${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
