// Test 63 — CANLI PROJE KORUMASI (v237: deneme ortamı / staging kalıcı olarak kaldırıldı). Gerçek Firebase'e / ağa ÇIKMAZ: sayfa gerçek adreste açılmış
// gibi YEREL dosyalardan sunulur; firebase yerine her initializeApp çağrısını KAYDEDEN sahte nesne kullanılır.
// O1 canlı adres → yalnız canlı proje (iq-basics), veri anahtarı oztekstil_v2 · O2 canlı adreste başka projeye bağlanma reddedilir · O3 yerel adres aynı
// yapılandırma · O4 staging kalıntısı yok (?ortam=staging etkisiz, ayrı veri anahtarı / şerit yok, staging klasörleri silindi).
import { chromium } from 'playwright';
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CANLI_PROJE = 'iq-basics';
const br = await chromium.launch();
const HATA = [];
/* host → kök klasör; github.io altında /kodluyoruzilkrepo/ öneki */
async function ac(url, kok, { once = null } = {}) {
  const c = await br.newContext({ serviceWorkers: 'block' });
  await c.route('**/*', (r) => { const u = new URL(r.request().url());
    if (!['kucaribrl.github.io', 'localhost'].includes(u.hostname)) return r.abort();
    let y = decodeURIComponent(u.pathname).replace(/^\/kodluyoruzilkrepo/, ''); if (y === '/' || y === '') y = '/index.html'; if (y.includes('sw.js')) return r.fulfill({ status: 404, body: '' });
    const p = path.join(kok, y); if (!p.startsWith(kok) || !fs.existsSync(p)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: /\.m?js$/.test(p) ? 'text/javascript' : /\.json$/.test(p) ? 'application/json' : 'text/html', body: fs.readFileSync(p) }); });
  /* sahte firebase: SDK betikleri engellendi; her initializeApp kaydedilir (proje kimliği) */
  await c.addInitScript(() => { window.__ia = []; window.firebase = { apps: [], initializeApp(cfg, ad) { window.__ia.push(cfg && cfg.projectId); const a = { name: ad || '[DEFAULT]', options: cfg }; this.apps.push(a); return a; },
    firestore() { return { enablePersistence: () => Promise.resolve(), collection: () => ({}) }; }, auth() { return { currentUser: null, onAuthStateChanged() {} }; } }; });
  if (once) await c.addInitScript(once);
  const p = await c.newPage(); p.on('pageerror', e => HATA.push(url + ': ' + e.message));
  await p.goto(url); await p.waitForFunction(() => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam', null, { timeout: 20000 });
  return { c, p }; }
const durum = (p) => p.evaluate(() => ({ proje: FB_CONFIG.projectId, hata: _ortamHatasi(FB_CONFIG), yabanci: _ortamHatasi({ projectId: 'baska-proje' }), bulutVar: bulutVar(), key: KEY, serit: !!document.getElementById('ortam-serit'), baslik: document.title }));
const baglan = (p) => p.evaluate(() => { let b = false; try { b = bulutBaslat(); } catch (e) { b = 'hata:' + e.message; } return { b, ia: window.__ia.slice() }; });

// ---------- O1 / O2 canlı adres ----------
{ const { c, p } = await ac('https://kucaribrl.github.io/kodluyoruzilkrepo/', ROOT); const d = await durum(p), b = await baglan(p);
  T('O1 canlı adres (kucaribrl.github.io): proje iq-basics, veri anahtarı oztekstil_v2, şerit yok; bulut canlı projeye bağlanır', d.proje === CANLI_PROJE && !d.hata && !d.serit && d.key === 'oztekstil_v2' && b.b === true && b.ia.join() === CANLI_PROJE, { d, b });
  T('O2 canlı adreste başka bir projeye bağlanma reddedilir', /canlı proje dışında/.test(d.yabanci), d);
  await c.close(); }
// ---------- O3 yerel adres ----------
{ const { c, p } = await ac('http://localhost/', ROOT); const d = await durum(p);
  T('O3 yerel adres: aynı canlı yapılandırma (testler ve araçlar değişmeden çalışır), yerelde başka proje denetimi yok', d.proje === CANLI_PROJE && d.key === 'oztekstil_v2' && !d.hata && d.yabanci === '', d); await c.close(); }
// ---------- O4 staging kalıntısı yok ----------
{ const { c, p } = await ac('http://localhost/?ortam=staging', ROOT); const d = await durum(p);
  const ih = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  T('O4 ?ortam=staging etkisiz (aynı proje ve veri anahtarı, şerit yok); kodda staging yapılandırması ve staging klasörleri yok', d.proje === CANLI_PROJE && d.key === 'oztekstil_v2' && !d.serit
    && !/FB_ORTAMLAR|ORTAM_ZORLA|oztekstil_v2_staging|STAGING_ALANLAR/.test(ih) && !fs.existsSync(path.join(ROOT, 'staging')) && !fs.existsSync(path.join(ROOT, 'test/staging')), d);
  await c.close(); }
T('Z sayfa hatası yok', HATA.length === 0, HATA);
await br.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
