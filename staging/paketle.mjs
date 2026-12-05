// IQ Basics — STAGING DAĞITIM PAKETİ hazırlayıcı. HİÇBİR ŞEYİ YÜKLEMEZ / DEPLOY ETMEZ; Firebase'e bağlanmaz. Yalnız bir klasör üretir:
//   <çıktı>/hosting/            uygulama (index.html'de ORTAM_ZORLA = 'staging', staging adresleri ve staging Firebase bilgileri)
//   <çıktı>/functions/          sunucu işlevleri (+ bulut2 ortak mantık kopyaları)
//   <çıktı>/firestore.v2.rules, firestore.v2.indexes.json, storage.rules
//   <çıktı>/firebase.json, .firebaserc (YALNIZ staging projesi), DAGITIM.txt (çalıştırılacak komutlar — elle, onaydan sonra)
// Çalıştırma (depo kökünden): node staging/paketle.mjs --yapilandirma staging/staging-firebase.json [--cikti dist-staging]
// GÜVENLİK: canlı proje kimliği (iq-basics) ya da adında "staging" / "test" geçmeyen kimlik REDDEDİLİR; paket kendi içinde yeniden denetlenir.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CANLI_PROJE = 'iq-basics';
const arg = (ad, v = null) => { const i = process.argv.indexOf('--' + ad); return i > 0 ? process.argv[i + 1] : v; };

export function yapilandirmaDenetle(c) { const h = [];
  if (!c || typeof c !== 'object') return ['yapılandırma okunamadı'];
  for (const a of ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId']) if (!c[a] || typeof c[a] !== 'string') h.push(a + ' boş');
  const p = String(c.projectId || '');
  if (p === CANLI_PROJE || String(c.authDomain || '').startsWith(CANLI_PROJE + '.') || String(c.storageBucket || '').startsWith(CANLI_PROJE + '.')) h.push('CANLI proje (' + CANLI_PROJE + ') staging olarak kullanılamaz');
  if (p && !/^[a-z0-9-]{6,30}$/.test(p)) h.push('proje kimliği geçersiz: ' + p);
  if (p && !/(staging|test)/.test(p)) h.push('staging proje kimliğinde "staging" ya da "test" geçmeli (yanlış projeye yüklemeyi önler): ' + p);
  if (p && !String(c.authDomain || '').startsWith(p + '.')) h.push('authDomain projeyle uyuşmuyor');
  return h; }

// index.html → staging: üç satır birebir değiştirilir; her biri TAM BİR kez bulunmalı (yapı değişmişse paketleme durur)
export function stagingIndex(html, c) { const p = c.projectId, deg = [
  ['var ORTAM_ZORLA = null;', "var ORTAM_ZORLA = 'staging';"],
  ['var STAGING_ALANLAR = [];', `var STAGING_ALANLAR = ${JSON.stringify([p + '.web.app', p + '.firebaseapp.com'])};`],
  ['  staging: { apiKey: "", authDomain: "", projectId: "", storageBucket: "", messagingSenderId: "", appId: "" } };',
   '  staging: ' + JSON.stringify({ apiKey: c.apiKey, authDomain: c.authDomain, projectId: c.projectId, storageBucket: c.storageBucket, messagingSenderId: c.messagingSenderId, appId: c.appId }) + ' };']];
  for (const [a, b] of deg) { const n = html.split(a).length - 1; if (n !== 1) throw new Error('index.html beklenen satırı içermiyor (' + n + ' kez): ' + a.slice(0, 60)); html = html.replace(a, b); }
  return html; }

export function paketle({ yapilandirma, cikti }) {
  const h = yapilandirmaDenetle(yapilandirma); if (h.length) throw new Error('Staging yapılandırması REDDEDİLDİ: ' + h.join(' · '));
  const p = yapilandirma.projectId, O = path.resolve(cikti);
  if (O === ROOT) throw new Error('çıktı klasörü depo kökü olamaz');
  fs.rmSync(O, { recursive: true, force: true }); fs.mkdirSync(path.join(O, 'hosting'), { recursive: true });
  const kopya = (a, b = a) => { const s = path.join(ROOT, a), d = path.join(O, b); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.cpSync(s, d, { recursive: true }); };
  for (const f of ['sw.js', 'manifest.webmanifest', 'qrcode.js', 'favicon-32.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable.png', 'js']) kopya(f, 'hosting/' + f);
  fs.writeFileSync(path.join(O, 'hosting/index.html'), stagingIndex(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), yapilandirma));
  for (const f of ['functions/package.json', 'functions/index.js', 'functions/hazirla.mjs', 'firestore.v2.rules', 'firestore.v2.indexes.json', 'storage.rules']) kopya(f);
  fs.mkdirSync(path.join(O, 'functions/bulut2'), { recursive: true });
  for (const f of ['cekirdek.mjs', 'denetim.mjs', 'yetki.mjs', 'satis.mjs', 'siparis.mjs', 'numara.mjs', 'portal.mjs', 'doviz.mjs']) fs.copyFileSync(path.join(ROOT, 'js/bulut2', f), path.join(O, 'functions/bulut2', f));
  fs.writeFileSync(path.join(O, 'firebase.json'), JSON.stringify({
    hosting: { public: 'hosting', ignore: ['**/.*'], headers: [{ source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }, { source: '/index.html', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }] },
    firestore: { rules: 'firestore.v2.rules', indexes: 'firestore.v2.indexes.json' }, storage: { rules: 'storage.rules' },
    functions: [{ source: 'functions', codebase: 'default', runtime: 'nodejs22' }] }, null, 2) + '\n');
  fs.writeFileSync(path.join(O, '.firebaserc'), JSON.stringify({ projects: { default: p, staging: p } }, null, 2) + '\n');
  fs.writeFileSync(path.join(O, 'DAGITIM.txt'), [
    'IQ Basics STAGING dağıtımı — proje: ' + p + ' (CANLI DEĞİL). Komutlar ELLE ve onaydan sonra, bu klasörün içinde çalıştırılır.', '',
    '0) Doğru hesap / proje:   firebase login   ·   firebase projects:list   (listede ' + p + ' görünmeli)',
    '1) Kurallar + dizinler:   firebase deploy --project ' + p + ' --only firestore:rules,firestore:indexes,storage',
    '2) Uygulama (barındırma): firebase deploy --project ' + p + ' --only hosting',
    '3) Sunucu işlevleri (Blaze planı gerekir): cd functions && npm install && cd .. && firebase deploy --project ' + p + ' --only functions',
    '', 'Asla "--project ' + CANLI_PROJE + '" yazmayın. Geri alma: docs/STAGING.md "Geri alma".', ''].join('\n'));
  /* paketin kendi içinde son denetim: index staging'e zorlanmış, canlı kimlik staging alanında yok, .firebaserc yalnız staging */
  const idx = fs.readFileSync(path.join(O, 'hosting/index.html'), 'utf8'), rc = fs.readFileSync(path.join(O, '.firebaserc'), 'utf8');
  if (!idx.includes("var ORTAM_ZORLA = 'staging';") || rc.includes('"' + CANLI_PROJE + '"') || !idx.includes('"projectId":"' + p + '"')) throw new Error('paket son denetimi başarısız');
  return { cikti: O, proje: p }; }

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const y = arg('yapilandirma', 'staging/staging-firebase.json'), c = arg('cikti', 'dist-staging');
  if (!fs.existsSync(y)) { console.error('Yapılandırma dosyası yok: ' + y + ' (staging/staging-firebase.ornek.json kopyalanıp doldurulur — docs/STAGING.md)'); process.exit(1); }
  try { const r = paketle({ yapilandirma: JSON.parse(fs.readFileSync(y, 'utf8')), cikti: c }); console.log('Staging paketi hazır: ' + r.cikti + ' (proje ' + r.proje + '). DEPLOY YAPILMADI — DAGITIM.txt'); }
  catch (e) { console.error('DURDU: ' + e.message); process.exit(1); } }
