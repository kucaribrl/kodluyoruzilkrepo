// Test 40s — v247 MÜŞTERİ BİLDİRİMİ sunucu tarafı (yalnız YEREL emülatör: Firestore + Auth + Functions; CI'ya GİRMEZ; tarayıcı yok).
// Çalıştırma: IQ_EMU_DIR=<firebase-tools> IQ_FN_DIR=<firebase-functions + firebase-admin> node test/emulator/40s-musteri-bildirim.mjs
// Gerçek functions/index.js + firestore.v2.rules: satış işlemi → siparisBildir müşteri belgesinde canliTakip'i yazar, bildirimi bir kez işaretler; musteri_cihaz kuralları.
import { spawn } from 'child_process'; import net from 'net'; import http from 'http'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), PROJE = 'demo-iqbasics-test', EMU = process.env.IQ_EMU_DIR, FN = process.env.IQ_FN_DIR;
let ok = 0, fail = 0; const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
if (!EMU || !FN) { console.log('DUR: IQ_EMU_DIR / IQ_FN_DIR ayarlı değil (bkz. test/OKU.md)'); process.exit(1); }
const bekle = ms => new Promise(r => setTimeout(r, ms)), bosPort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const P = {}; for (const a of ['firestore', 'auth', 'functions', 'eventarc', 'tasks', 'hub', 'logging', 'ws']) P[a] = await bosPort();
const G = fs.mkdtempSync(path.join(os.tmpdir(), 'iq-emu-')); fs.mkdirSync(path.join(G, 'functions/bulut2'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'firestore.v2.rules'), path.join(G, 'test.rules'));
for (const f of ['index.js', 'package.json']) fs.copyFileSync(path.join(ROOT, 'functions', f), path.join(G, 'functions', f));
for (const f of fs.readdirSync(path.join(ROOT, 'js/bulut2'))) fs.copyFileSync(path.join(ROOT, 'js/bulut2', f), path.join(G, 'functions/bulut2', f));
fs.symlinkSync(path.join(path.resolve(FN), 'node_modules'), path.join(G, 'functions/node_modules'));
const em = Object.fromEntries(Object.entries(P).filter(([a]) => a !== 'ws').map(([a, port]) => [a, { host: '127.0.0.1', port }])); em.firestore.websocketPort = P.ws; em.ui = { enabled: false };
fs.writeFileSync(path.join(G, 'firebase.json'), JSON.stringify({ firestore: { rules: 'test.rules' }, functions: { source: 'functions' }, emulators: em }));
const OLU = 'http://127.0.0.1:9'; /* dışarı çıkış yok */
const emu = spawn(path.join(EMU, 'node_modules/.bin/firebase'), ['emulators:start', '--only', 'firestore,auth,functions', '--project', PROJE], { cwd: G, detached: true, stdio: ['ignore', 'pipe', 'pipe'],
  env: { PATH: process.env.PATH, HOME: process.env.HOME, CI: '1', NO_UPDATE_NOTIFIER: '1', NO_PROXY: 'localhost,127.0.0.1', no_proxy: 'localhost,127.0.0.1', HTTPS_PROXY: OLU, https_proxy: OLU } });
let cik = '', bitti = false; emu.stdout.on('data', d => cik += d); emu.stderr.on('data', d => cik += d); emu.on('exit', () => bitti = true);
const kapat = async () => { try { process.kill(-emu.pid, 'SIGINT'); } catch (e) { /* kapalı */ } for (let i = 0; i < 40 && !bitti; i++) await bekle(250); if (!bitti) try { process.kill(-emu.pid, 'SIGKILL'); } catch (e) { /* kapalı */ } fs.rmSync(G, { recursive: true, force: true }); };
const istek = (port, yol, yontem, govde, yetki = 'owner') => new Promise((r, no) => { const q = http.request({ host: '127.0.0.1', port, path: yol, method: yontem, headers: { 'Content-Type': 'application/json', ...(yetki ? { Authorization: 'Bearer ' + yetki } : {}) } }, x => { let b = ''; x.setEncoding('utf8'); x.on('data', d => b += d); x.on('end', () => r({ s: x.statusCode, b: b ? JSON.parse(b) : {} })); }); q.on('error', no); if (govde) q.write(JSON.stringify(govde)); q.end(); });
const enc = v => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : typeof v === 'string' ? { stringValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
const coz = f => f.mapValue ? Object.fromEntries(Object.entries(f.mapValue.fields || {}).map(([k, x]) => [k, coz(x)])) : f.arrayValue ? (f.arrayValue.values || []).map(coz) : 'integerValue' in f ? +f.integerValue : Object.values(f)[0];
const D = `/v1/projects/${PROJE}/databases/(default)/documents/`;
const yaz = (yol, v, y) => istek(P.firestore, D + yol, 'PATCH', { fields: enc(v).mapValue.fields }, y).then(r => r.s), oku = async (yol, y) => { const r = await istek(P.firestore, D + yol, 'GET', null, y); return r.s === 200 ? coz({ mapValue: r.b }) : r.s; };
const kadar = async (f, ms = 15000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f(); if (v) return v; await bekle(200); } return v; };
try {
  for (let i = 0; i < 200 && !bitti && !/All emulators ready/.test(cik); i++) await bekle(300);
  T('S0 emülatör açıldı, kurallar derlendi, siparisBildir yüklendi', /All emulators ready/.test(cik) && /siparisBildir/.test(cik), cik.slice(-1500)); if (fail) throw new Error('emülatör');
  const kisi = {}; for (const [a, k] of Object.entries({ A: { rol: 'musteri', onay: true, cariId: 9001 }, B: { rol: 'musteri', onay: true, cariId: 9002 }, K: { rol: 'musteri', onay: false, cariId: 9001 }, Y: { rol: 'admin', onay: true } })) {
    const r = (await istek(P.auth, '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', 'POST', { email: a.toLowerCase() + '@ornek.test', password: 'sentetik-1', returnSecureToken: true }, null)).b; kisi[a] = { uid: r.localId, t: r.idToken }; await yaz('kullanicilar/' + r.localId, k); }
  const { A, B, K, Y } = kisi, cihaz = 'musteri_cihaz/' + A.uid, jet = (n = 1) => ({ jetonlar: Array.from({ length: n }, (_, i) => 'j' + i), guncelleme: 1 });
  T('S1 müşteri yalnız KENDİ cihaz belgesini yazar / okur', await yaz(cihaz, jet(), A.t) === 200 && (await oku(cihaz, A.t)).jetonlar.length === 1 && await oku(cihaz, B.t) === 403 && await oku(cihaz, Y.t) === 403 && await yaz(cihaz, jet(), B.t) === 403);
  T('S2 onaysız hesap, 10\'dan çok cihaz ve yabancı alan reddedilir', await yaz('musteri_cihaz/' + K.uid, jet(), K.t) === 403 && await yaz(cihaz, jet(11), A.t) === 403 && await yaz(cihaz, { ...jet(), x: 1 }, A.t) === 403);
  await istek(P.firestore, D + cihaz, 'DELETE'); await yaz('musteri_veri/' + A.uid, { ad: 'A', bakiye: 5 }); await yaz('musteri_veri/' + B.uid, { ad: 'B', bakiye: 7 });
  const kok = 'isletme/iqbasics/', z = Date.now(); let no = 0; const islem = async (s, sil) => { await yaz(kok + 'k_satislar/' + s.id, sil ? { _s: true } : { j: JSON.stringify(s) }); await yaz(kok + 'islemler/t' + (++no), { kayitlar: ['satislar/' + s.id], anahtarlar: [] }); };
  const s = { id: 7001, tip: 'satis', mid: 9001, tarih: z, sipDurum: 'onaylandi', sipGecmis: [{ k: 'onaylandi', t: z }], kalemler: [{ urun: 'Polo', mik: 2, birim: 'seri', renkler: [{ ad: 'Siyah', mik: 2 }] }] };
  await islem(s); const m = () => oku('musteri_veri/' + A.uid), b = () => oku(kok + 'bildirim/7001');
  const m1 = await kadar(async () => { const v = await m(); return v.canliTakip && v; }), b1 = await kadar(async () => { const v = await b(); return v.asamalar && v; });
  T('S3 satış → müşterinin belgesinde canlı aşama; bakiye alanına dokunulmadı; öteki müşteriye yazılmadı', m1 && m1.canliTakip['7001'].asama === 'onaylandi' && m1.bakiye === 5 && !(await oku('musteri_veri/' + B.uid)).canliTakip, m1);
  T('S4 bildirim bir kez işaretlendi (onaylandı)', b1 && b1.asamalar.join() === 'onaylandi' && /onaylandı/.test(b1.baslik), b1);
  Object.assign(s, { sipDurum: 'hazirlaniyor', depo: 'hazir', depoHazir: { t: z + 1 }, depoEksik: { '0_0': 1 } }); s.sipGecmis.push({ k: 'hazirlaniyor', t: z + 1 }); await islem(s);
  const b2 = await kadar(async () => { const v = await b(); return v.asamalar.length === 2 && v; });
  T('S5 depo "hazır" + eksik → tek bildirimde eksik ürün; müşteri belgesinde eksik satır', b2 && b2.eksik === z + 1 && /Polo Siyah: 1 seri eksik/.test(b2.govde) && (await m()).canliTakip['7001'].eksik[0].eksik === 1, b2);
  await islem(s); await islem(s); await bekle(2500); const b3 = await b();
  T('S6 aynı satışa yeniden dokunulunca yeni bildirim yok', JSON.stringify(b3) === JSON.stringify(b2), b3);
  T('S7 gönderim kayıtları müşteriye ve yöneticiye kapalı', await oku(kok + 'bildirim/7001', A.t) === 403 && await oku(kok + 'bildirim/7001', Y.t) === 403);
  await yaz(cihaz, jet()); s.sipDurum = 'kargoda'; s.sipGecmis.push({ k: 'kargoda', t: z + 2 }); await islem(s); const b4 = await kadar(async () => { const v = await b(); return v.asamalar.length === 3 && v; });
  T('S8 cihaz anahtarı varken aşama işlenir; gönderim hatası (emülatörde internet yok) işlevi düşürmez', !!b4 && await kadar(() => /siparisBildir["' ,]*7001/.test(cik) || /siparisBildir 7001/.test(cik), 40000), cik.slice(-900));
  // v269 yönetici bildirimi: gönderim internetsiz emülatörde hata verir → hata satırı "kime gönderilmeye çalışıldı"yı gösterir
  const say = r => (cik.match(r) || []).length; await yaz('musteri_cihaz/' + Y.uid, jet());
  T('S9 yönetici kendi cihaz belgesini yazabilir (yeni kural gerekmez)', await yaz('musteri_cihaz/' + Y.uid, jet(), Y.t) === 200);
  await yaz('siparisler/sp1', { uid: A.uid, mus: 'A', durum: 'yeni', tutar: 5, kalemler: [{ urun: 'Polo', mik: 2 }] }); await yaz('kullanicilar/yeni1', { rol: 'musteri', onay: false, ad: 'Yeni' }); await yaz('kullanicilar/yeni2', { rol: 'musteri', onay: false, ad: 'Elle', acan: 'yonetim' });
  T('S10 yeni sipariş ve yeni kayıt yöneticinin cihazına gönderilir', await kadar(() => say(/yonetimeBildir["' ,]*siparis["' ,]*sp1/g) && say(/yonetimeBildir["' ,]*kayit["' ,]*yeni1/g), 60000), cik.slice(-900));
  T('S11 yöneticinin kendi açtığı hesap bildirilmez', !say(/kayit["' ,]*yeni2/g));
  // v273 ret / iptal bildirimi: müşterinin kendi cihazına
  await yaz(cihaz, jet()); await yaz('siparisler/sp2', { uid: A.uid, mus: 'A', durum: 'yeni', tutar: 5, kalemler: [{ urun: 'Polo', mik: 2 }] }); const s2 = await oku('siparisler/sp2');
  await yaz('siparisler/sp1', { ...s2, durum: 'onaylandi' }); await yaz('siparisler/sp2', { ...s2, durum: 'red', redNedeni: 'Stokta yok', redTarih: Date.now() }, Y.t);
  T('S12 yönetici reddedince müşterinin cihazına bildirim gönderilir', await kadar(() => say(/retBildir["' ,]*sp2/g), 60000), cik.slice(-900));
  T('S13 onaylanan sipariş ret bildirimi üretmez', !say(/retBildir["' ,]*sp1/g));
  // v279 depocu bildirimi: yalnız ilgili deponun depocusu; her iş bir kez
  const dep = {}; for (const [a, k] of Object.entries({ D: { rol: 'depocu', onay: true }, E: { rol: 'depocu', onay: true } })) {
    const r = (await istek(P.auth, '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', 'POST', { email: a.toLowerCase() + '@ornek.test', password: 'sentetik-1', returnSecureToken: true }, null)).b; dep[a] = { uid: r.localId, t: r.idToken }; await yaz('kullanicilar/' + r.localId, k); }
  T('S14 depocu kendi deposunu cihaz belgesine yazabilir; bozuk değer reddedilir', await yaz('musteri_cihaz/' + dep.D.uid, { ...jet(), lok: 'D-zey' }, dep.D.t) === 200 && await yaz('musteri_cihaz/' + dep.E.uid, { ...jet(), lok: 'D-mer' }, dep.E.t) === 200 && await yaz('musteri_cihaz/' + dep.D.uid, { ...jet(), lok: 5 }, dep.D.t) === 403);
  await yaz(kok + 'ayar/lokasyonlar', { j: JSON.stringify([{ id: 'L-mer', ad: 'Merter', tip: 'magaza', depoId: 'D-mer' }, { id: 'D-mer', ad: 'Merter Depo', tip: 'depo' }, { id: 'D-zey', ad: 'Zeytinburnu Depo', tip: 'depo' }]) });
  const kayit = async (L, k) => { await yaz(kok + 'k_' + L + '/' + k.id, { j: JSON.stringify(k) }); await yaz(kok + 'islemler/t' + (++no), { kul: 'x', kayitlar: [L + '/' + k.id], anahtarlar: [] }); }, bk = a => kadar(async () => { const v = await oku(kok + 'bildirim/' + a); return v.hedef && v; });
  const tr = { id: 'T1', fromLok: 'D-zey', toLok: 'D-mer', tarih: Date.now(), durum: 'teslim', satisId: 7100, sevk: { d: 'istendi' }, kalemler: [{ uid: 1, urun: 'Polo', renk: 'Siyah', adet: 2 }] };
  await kayit('transferler', tr); await kayit('satislar', { id: 7100, tip: 'satis', mid: 9001, mus: 'A', lokId: 'D-mer', magLok: 'L-mer', tarih: Date.now(), depo: 'bekliyor', kalemler: [{}, {}] });
  const d1 = await bk('sevk-T1-istendi'), d2 = await bk('depo-7100');
  T('S15 istenen mal yalnız Zeytinburnu depocusuna, toplama emri yalnız Merter depocusuna gider', d1 && d1.hedef.join() === dep.D.uid && /Merter Depo için mal yollanacak/.test(d1.baslik) && /Siyah ×2/.test(d1.govde) && d2 && d2.hedef.join() === dep.E.uid, { d1, d2 });
  await kayit('transferler', { ...tr, sevk: { d: 'yolda', yoldaT: Date.now() } }); const d3 = await bk('sevk-T1-yolda'); T('S16 yola çıkınca alan depoya haber gider; gönderim denenir', d3 && d3.hedef.join() === dep.E.uid && await kadar(() => say(/depoBildir["' ,]*sevk:T1/g), 60000), d3);
  // v284 stokta var, rafta yok: patron + ortağa, işaretleyene değil; aynı kayda yeniden dokunulunca tekrar yok
  await yaz('kullanicilar/ortak1', { rol: 'ortak', onay: true }); const rt = Date.now(), rs = { id: 7200, tip: 'satis', mus: 'A', lokId: 'D-zey', tarih: rt - 90000000, depo: 'bekliyor', kalemler: [], rafYok: [{ key: '0_0', lok: 'D-zey', uid: 1, urun: 'Polo', renk: 'Siyah', ist: 5, bul: 3, sil: 5, t: rt }] };
  await kayit('satislar', rs); const e1 = await bk('raf-s7200-' + rt); T('S17 rafta eksik patron ve ortağa gider, depocuya gitmez; gönderim denenir', e1 && e1.hedef.length === 2 && e1.hedef.includes(Y.uid) && e1.hedef.includes('ortak1') && /Zeytinburnu Depo · sistemde 10, rafta 3/.test(e1.govde) && await kadar(() => say(/rafBildir["' ,]*raf-s7200/g), 60000), e1);
  await kayit('satislar', { ...rs, not: 'x' }); await bekle(2500); T('S18 aynı kayda yeniden dokunulunca ikinci bildirim yok', JSON.stringify(await oku(kok + 'bildirim/raf-s7200-' + rt)) === JSON.stringify(e1));
} catch (e) { fail++; console.log('FAIL beklenmeyen — ' + (e && e.stack)); }
await kapat(); console.log(`${ok} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
