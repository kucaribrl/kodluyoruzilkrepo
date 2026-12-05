#!/usr/bin/env node
// test/calistir.mjs — test çalıştırıcı: YEREL ve GitHub CI (.github/workflows/test.yml "Uçtan uca testler" → `node test/calistir.mjs --ci`).
// Değerlendirme kurallarının TEK kaynağı burasıdır: CI ve yerel aynı kodu kullanır. Adı *.test.mjs değil (kendisi test sayılmaz). Kullanım (depo kökünden):
//   node test/calistir.mjs                    → bütün test/*.test.mjs, paralel (kol sayısı makine kapasitesine göre, en fazla 3)
//   node test/calistir.mjs --sira             → tek tek, dosya sırasıyla
//   node test/calistir.mjs -j 2               → kol sayısı (CI kipinde en fazla 3 ve makine kapasitesi kadar)
//   node test/calistir.mjs 68 29              → yalnız bu testler (numara ya da dosya adı); 29 seçilirse imza denetçisi 31 de eklenir
//   node test/calistir.mjs --yeniden-kullan   → YALNIZ YEREL: ORTAM ANAHTARI birebir aynıysa önceki BAŞARILI sonuçlar yeniden kullanılır
//   node test/calistir.mjs --ci               → GitHub kipi (GITHUB_ACTIONS=true ise kendiliğinden açılır):
//        • önceki sonuç yeniden kullanımı YASAK: --yeniden-kullan verilirse çalıştırıcı hatası (çıkış 2); önbellek okunmaz / yazılmaz;
//          kayıtlar her koşuda YENİ geçici klasörde (RUNNER_TEMP) — her test gerçekten çalışır
//        • her testin kaydı ayrı katlanır grupta (içindeki satırlar iş akışı komutu sayılmaz); hata / uyarı notları; adım özeti tablosu
// Paralel düzen (çakışma taraması: test/OKU.md "Test çalıştırıcı"):
//   • 01–06 sabit port kullanır → kendi aralarında SIRALI (tek kol), öbür testlerle aynı anda (portları rastgele aralıkla çakışmaz)
//   • süre ölçen testler (TEK_BASINA) en sonda, başka hiçbir test çalışmazken TEK TEK
//   • öbürleri rastgele port (listen(0)) ve yalnız kendi geçici klasörlerini kullanır → kollara dağıtılır (uzun süren önce; süre ipucu
//     yerelde son ölçüm, yoksa test/sure-tahmini.json — yalnız SIRALAMA içindir, sonucu etkilemez)
// Değerlendirme: geçmek için çıkış 0 + tanınan son satır + 0 başarısız + ≥1 başarılı + hiç "FAIL" satırı yok.
// Test 29 BİLİNÇLİ KIRMIZI: yalnız KESİN imzayla (çıkış 1, "37 PASS, 9 FAIL", 37 PASS satırı, tam 9 FAIL kimliği) VE test 31 geçti + "PASS T40" ise kabul.
// Genel muafiyet YOK: başka her FAIL kırmızıdır. Bulunan her test dosyasının TAM BİR sonucu olmalı (eksik / fazla sonuç = başarısız).
// Çıkış: 0 takım başarılı · 1 takım başarısız (test hatası, eksik test, zaman aşımı, sinyal, beklenmeyen çıkış kodu, imza) · 2 çalıştırıcı hatası.
// Yeniden deneme YOKTUR: başarısız test bir kez daha çalıştırılmaz.
import { spawn, execFileSync } from 'child_process';
import fs from 'fs'; import path from 'path'; import os from 'os'; import crypto from 'crypto';
import { fileURLToPath, pathToFileURL } from 'url';

/* IQ_CALISTIR_KOK yalnız test 69'un sahte test deposu içindir (çalıştırıcının hata yakalamasını gerçek testlere dokunmadan doğrular) */
const ROOT = process.env.IQ_CALISTIR_KOK ? path.resolve(process.env.IQ_CALISTIR_KOK) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const KURAL = { BILINEN_KIRMIZI: 'test/29-satis-iptal-guvenligi.test.mjs', BEKLENEN_SON: '37 PASS, 9 FAIL', BEKLENEN_PASS: 37, BEKLENEN_FAIL_SATIR: 9,
  BEKLENEN_FAIL: 'T10 T11 T15 T30 T38 T6 T7 T8 T9', DENETCI: 'test/31-yeni-satis-rid.test.mjs', DENETCI_KONTROL: 'T40' };
export const SIRALI = (f) => /^test\/0[1-6]-/.test(f);
export const TEK_BASINA = ['test/36-defter-izleme.test.mjs', 'test/38-defter-ekran.test.mjs', 'test/44-bulut2-performans.test.mjs', 'test/49-bulut2-onay-kirik-portal.test.mjs'];
export const KOL_UST = 3, KOL_BELLEK_GB = 2.5;
const ZAMAN_ASIMI = (+process.env.IQ_CALISTIR_ZAMAN_ASIMI_SN > 0 ? +process.env.IQ_CALISTIR_ZAMAN_ASIMI_SN : 900) * 1000;

/* ---------- değerlendirme ---------- */
export function degerlendir(dosya, kod, log) {
  const satirlar = String(log).split('\n');
  const son = (satirlar.filter(s => !/^[\s]*$/.test(s)).pop() || '').replace(/\r/g, '').slice(0, 120);
  const npass = satirlar.filter(s => /^PASS /.test(s)).length, nfail = satirlar.filter(s => /^FAIL/.test(s)).length;
  let ozp = null, ozf = null, m;
  if ((m = son.match(/^(\d+) PASS, (\d+) FAIL/))) { ozp = +m[1]; ozf = +m[2]; }
  else if ((m = son.match(/^SONUÇ: (\d+) ok, (\d+) FAIL/))) { ozp = +m[1]; ozf = +m[2]; }
  else if ((m = son.match(/^(\d+) geçti, (\d+) kaldı/))) { ozp = +m[1]; ozf = +m[2]; }
  else if (son === 'pageErrors: none') { ozp = npass; ozf = nfail; }
  const r = { dosya, kod, son, npass, nfail, ozp, ozf };
  if (dosya === KURAL.BILINEN_KIRMIZI) {
    const failler = satirlar.map(s => s.match(/^FAIL (T[0-9A-Za-z]+) /)).filter(Boolean).map(x => x[1]).sort().join(' ');
    r.failler = failler;
    if (kod === 1 && son === KURAL.BEKLENEN_SON && npass === KURAL.BEKLENEN_PASS && nfail === KURAL.BEKLENEN_FAIL_SATIR && failler === KURAL.BEKLENEN_FAIL) return { ...r, durum: 'kirmizi-aday' };
    return { ...r, durum: 'basarisiz', neden: `bilinçli kırmızı testin İMZASI DEĞİŞTİ: çıkış=${kod}, son='${son}', PASS satırı=${npass}, FAIL satırı=${nfail}, FAIL kimlikleri='${failler}'` };
  }
  if (kod === 0 && ozp != null && ozf === 0 && ozp > 0 && nfail === 0) return { ...r, durum: 'gecti', denetciOk: dosya === KURAL.DENETCI && satirlar.some(s => s.startsWith('PASS ' + KURAL.DENETCI_KONTROL + ' ')) };
  return { ...r, durum: 'basarisiz', neden: ozp == null ? 'eksik ya da tanınmayan sonuç özeti (yarım çıktı?)' : `çıkış=${kod}, başarısız=${ozf}, FAIL satırı=${nfail}` };
}
/* takım sonucu: tam takımda test 29 dosyası şart; 29 çalıştıysa kabulü için 31'in T40'ı şart */
export function takimSonucu(sonuclar, tamTakim) {
  const hatalar = sonuclar.filter(s => s.durum === 'basarisiz').map(s => `${s.dosya}: ${s.neden}`);
  const k = sonuclar.find(s => s.dosya === KURAL.BILINEN_KIRMIZI), d = sonuclar.find(s => s.dosya === KURAL.DENETCI);
  let kirmizi = null;
  if (tamTakim && !k) hatalar.push(KURAL.BILINEN_KIRMIZI + ' bulunamadı');
  if (k && k.durum === 'kirmizi-aday') {
    if (d && d.durum === 'gecti' && d.denetciOk) kirmizi = `${k.son} · ${k.failler} (kesin imza + test 31 ${KURAL.DENETCI_KONTROL} doğrulandı)`;
    else hatalar.push(`test 29'un bilinçli kırmızı kabulü için test 31 başarılı olmalı ve 'PASS ${KURAL.DENETCI_KONTROL}' satırı bulunmalı`);
  }
  return { ok: hatalar.length === 0, hatalar, kirmizi };
}
/* tamlık: bulunan HER dosyanın tam bir sonucu olmalı; CI kipinde hiçbir sonuç yeniden kullanılmış olamaz */
export function tamlikDenetimi(liste, sonuclar, { ci = false } = {}) {
  const h = [], say = new Map();
  if (!liste.length) h.push('hiç test dosyası bulunamadı');
  for (const s of sonuclar) say.set(s.dosya, (say.get(s.dosya) || 0) + 1);
  for (const f of liste) if (!say.has(f)) h.push(`${f}: ÇALIŞMADI (sonuç yok)`);
  for (const [f, n] of say) { if (!liste.includes(f)) h.push(`${f}: listede olmayan sonuç`); if (n > 1) h.push(`${f}: ${n} kez sonuç`); }
  if (ci) for (const s of sonuclar) if (s.yeniden) h.push(`${s.dosya}: CI kipinde önceki sonuç kullanılamaz`);
  return h;
}
/* kol sayısı: makine kapasitesi (CPU − 1, her kol için 2,5 GB boş bellek), en fazla 3; CI'da elle verilen -j de bu sınırları aşamaz */
export function kolSec({ istenen = null, ci = false, cpu = os.availableParallelism ? os.availableParallelism() : os.cpus().length, bosBellekGB = os.freemem() / 2 ** 30 } = {}) {
  const kapasite = Math.max(1, Math.min(cpu - 1, Math.floor(bosBellekGB / KOL_BELLEK_GB)));
  if (istenen != null) return Math.max(1, ci ? Math.min(istenen, KOL_UST, kapasite) : istenen);
  return Math.max(1, Math.min(KOL_UST, kapasite));
}

/* ---------- ortam anahtarı (YALNIZ YEREL): sonuç yeniden kullanımı ancak BİREBİR aynı ortamda ---------- */
export async function ortamAnahtari(kok = ROOT) {
  const h = crypto.createHash('sha256');
  const dosyalar = execFileSync('git', ['ls-files', '-z', '-co', '--exclude-standard'], { cwd: kok }).toString().split('\0').filter(Boolean).sort();
  for (const f of dosyalar) { let icerik; try { icerik = fs.readFileSync(path.join(kok, f)); } catch { icerik = Buffer.from('<yok>'); } h.update(f + '\0' + crypto.createHash('sha256').update(icerik).digest('hex') + '\n'); }
  let pw = 'yok', pwYol = 'yok';
  /* testlerin ESM import'u gibi: kökten yukarı node_modules (NODE_PATH'e bakılmaz) */
  try { let p = null; for (let d = path.resolve(kok); ; d = path.dirname(d)) { const q = path.join(d, 'node_modules', 'playwright', 'package.json'); if (fs.existsSync(q)) { p = q; break; } if (path.dirname(d) === d) break; }
    pwYol = fs.realpathSync(path.dirname(p)); pw = JSON.parse(fs.readFileSync(path.join(pwYol, 'package.json'), 'utf8')).version; } catch {}
  let tarayici = 'yok'; try { const { chromium } = await import(pathToFileURL(path.join(pwYol, 'index.mjs')).href); const y = chromium.executablePath(); const st = fs.statSync(y); tarayici = `${y}|${st.size}|${st.mtimeMs}`; } catch {}
  const env = Object.keys(process.env).filter(k => /^(IQ_|PLAYWRIGHT_)/.test(k)).sort().map(k => k + '=' + process.env[k]);
  h.update(JSON.stringify({ node: process.version, pw, pwYol, tarayici, env, platform: os.platform(), arch: os.arch() }));
  return { anahtar: h.digest('hex').slice(0, 32), pwYol };
}

/* ---------- GitHub iş akışı çıktısı ---------- */
const ghVeri = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const ghOzellik = (s) => ghVeri(s).replace(/:/g, '%3A').replace(/,/g, '%2C');
const isaret = (d) => d.durum === 'gecti' ? '✅' : d.durum === 'kirmizi-aday' ? '⚠️' : '❌';
/* test kaydı katlanır grupta; stop-commands: testin bastığı "::..." satırları iş akışı komutu olarak YORUMLANMAZ */
function ciKayit(d) {
  const jeton = 'iqlog' + crypto.randomBytes(12).toString('hex');
  let log = ''; try { log = fs.readFileSync(d.lf, 'utf8'); } catch (e) { log = '(kayıt okunamadı: ' + e.message + ')'; }
  process.stdout.write(`::group::${isaret(d)} ${d.dosya} (${d.sure.toFixed(1)} sn)${d.durum === 'basarisiz' ? ' — ' + d.neden.replace(/[\r\n]/g, ' ') : ''}\n::stop-commands::${jeton}\n`);
  process.stdout.write(log.endsWith('\n') ? log : log + '\n');
  process.stdout.write(`::${jeton}::\n::endgroup::\n`);
}
function adimOzeti(dosya, sonuclar, T, ust) {
  const hucre = (s) => String(s ?? '').replace(/[\r\n]/g, ' ').replace(/\|/g, '\\|').replace(/`/g, "'");
  const satir = (s) => { let r; if (s.durum === 'gecti') r = '✅ geçti'; else if (s.durum === 'kirmizi-aday') r = T.kirmizi ? '⚠️ bilinçli kırmızı (kabul edildi)' : '❌ bilinçli kırmızı kabul EDİLMEDİ (test 31 T40)'; else r = '❌ başarısız (' + hucre(s.neden) + ')';
    return `| \`${s.dosya}\` | ${r} | ${hucre(s.son)} | ${s.sure.toFixed(1)} |`; };
  const m = ['## Uçtan uca testler', '', ust, '', '| Test | Sonuç | Son satır | Süre (sn) |', '|---|---|---|---|', ...sonuclar.map(satir)];
  if (T.kirmizi) m.push('', `**⚠️ BİLİNÇLİ KIRMIZI — \`${KURAL.BILINEN_KIRMIZI}\`:** ${hucre(T.kirmizi)} (düzeltilmedi, gizlenmedi)`);
  if (T.hatalar.length) m.push('', '**❌ Hatalar:**', ...T.hatalar.map(h => '- ' + hucre(h)));
  m.push('', `Toplam ${sonuclar.length} test dosyası çalıştırıldı · sonuç: ${T.ok ? 'BAŞARILI' : 'BAŞARISIZ'}`, '');
  fs.appendFileSync(dosya, m.join('\n'));
}

/* ---------- çalıştırma ---------- */
function calistirTek(dosya, LOG) {
  return new Promise((coz) => {
    const lf = path.join(LOG, path.basename(dosya) + '.log'); const fd = fs.openSync(lf, 'w'); const t0 = Date.now(); let asim = false, bitti = false, z = null;
    const bitir = (kod, sinyal, hata) => { if (bitti) return; bitti = true; clearTimeout(z); try { fs.closeSync(fd); } catch {}
      const log = fs.readFileSync(lf, 'utf8'), sure = (Date.now() - t0) / 1000;
      const d = degerlendir(dosya, kod == null ? 1 : kod, log);
      if (hata) { d.durum = 'basarisiz'; d.neden = 'başlatılamadı: ' + hata.message; }
      else if (asim) { d.durum = 'basarisiz'; d.neden = 'zaman aşımı (' + ZAMAN_ASIMI / 1000 + ' sn)'; }
      else if (sinyal) { d.durum = 'basarisiz'; d.neden = 'sinyal ile sonlandı (' + sinyal + ')'; }
      coz({ ...d, sure, lf }); };
    const c = spawn(process.execPath, [path.join(ROOT, dosya)], { cwd: ROOT, stdio: ['ignore', fd, fd] });
    z = setTimeout(() => { asim = true; c.kill('SIGKILL'); }, ZAMAN_ASIMI);
    c.on('error', (e) => bitir(null, null, e)); c.on('close', (kod, sinyal) => bitir(kod, sinyal));
  });
}
function secim(args) {
  const klasor = path.join(ROOT, 'test'); if (!fs.existsSync(klasor)) throw new Error('test klasörü yok: ' + klasor);
  const hepsi = fs.readdirSync(klasor).filter(f => f.endsWith('.test.mjs')).sort().map(f => 'test/' + f);
  if (!args.length) return { liste: hepsi, tam: true };
  const s = new Set(); for (const a of args) { const m = hepsi.filter(f => f === a || path.basename(f) === a || path.basename(f).startsWith(a.padStart(2, '0') + '-')); if (!m.length) throw new Error('test bulunamadı: ' + a); m.forEach(x => s.add(x)); }
  if (s.has(KURAL.BILINEN_KIRMIZI)) s.add(KURAL.DENETCI);
  const liste = hepsi.filter(f => s.has(f)); return { liste, tam: liste.length === hepsi.length };
}
const dk = (sn) => sn >= 60 ? `${Math.floor(sn / 60)} dk ${Math.round(sn % 60)} sn` : `${Math.round(sn)} sn`;
const jsonOku = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };

async function ana() {
  const argv = process.argv.slice(2); let istenenJ = null, sira = false, yk = false, ciBayrak = false; const dosyaArg = [];
  for (let i = 0; i < argv.length; i++) { const a = argv[i];
    if (a === '--sira') sira = true; else if (a === '--yeniden-kullan') yk = true; else if (a === '--ci') ciBayrak = true;
    else if (a === '-j') { const n = Number(argv[++i]); if (!Number.isInteger(n) || n < 1) throw new Error('-j için pozitif tam sayı gerekli'); istenenJ = n; }
    else if (a.startsWith('-')) throw new Error('bilinmeyen seçenek: ' + a); else dosyaArg.push(a); }
  const CI = ciBayrak || process.env.GITHUB_ACTIONS === 'true';
  if (CI && yk) throw new Error('GitHub / CI kipinde önceki test sonuçlarının yeniden kullanımı YASAK: --yeniden-kullan kaldırılmalı');
  const { liste, tam } = secim(dosyaArg);
  if (!liste.length) throw new Error('hiç test dosyası bulunamadı: ' + path.join(ROOT, 'test'));
  /* CI: kayıt klasörü her koşuda YENİ ve boş; önceki koşudan hiçbir şey okunmaz */
  const KLASOR = CI ? fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'iq-testler-')) : path.join(ROOT, '.test-sonuc');
  const LOG = path.join(KLASOR, 'log'), ONB = path.join(KLASOR, 'onbellek'), ONB_F = path.join(KLASOR, 'onbellek.json'), SURE_F = path.join(KLASOR, 'sureler.json');
  fs.mkdirSync(LOG, { recursive: true });
  const ipucu = jsonOku(path.join(ROOT, 'test', 'sure-tahmini.json')), eskiSure = CI ? {} : jsonOku(SURE_F);
  const sureOf = (f) => (typeof eskiSure[f] === 'number' ? eskiSure[f] : typeof ipucu[f] === 'number' ? ipucu[f] : 10);
  let ortam = null, onb = { sonuclar: {} };
  if (!CI) { ortam = await ortamAnahtari(); onb = jsonOku(ONB_F); if (onb.anahtar !== ortam.anahtar || !onb.sonuclar) onb = { anahtar: ortam.anahtar, sonuclar: {} }; }
  const cpu = os.availableParallelism ? os.availableParallelism() : os.cpus().length, bosGB = os.freemem() / 2 ** 30;
  const j = sira ? 1 : kolSec({ istenen: istenenJ, ci: CI, cpu, bosBellekGB: bosGB });
  const ust = `${liste.length} test dosyası bulundu${tam ? ' (TAM takım)' : ' (KISMİ — tam takım değil)'} · ${CI ? 'GitHub kipi: önceki sonuç yeniden kullanımı KAPALI' : 'yerel'} · `
    + (sira ? 'sıralı' : `paralel, ${j} kol (makine: ${cpu} CPU, ${bosGB.toFixed(1)} GB boş bellek; üst sınır ${KOL_UST})`);
  console.log('== ' + ust);
  const sonuclar = [], yeniden = [];
  const isle = (d) => { sonuclar.push(d); if (CI) ciKayit(d); else if (d.durum === 'basarisiz') console.log(`❌ ${d.dosya} — ${d.neden} (${dk(d.sure)})`); };
  const kos = [];
  for (const f of liste) {
    const o = !CI && yk && onb.sonuclar[f], olog = path.join(ONB, ortam ? ortam.anahtar : '-', path.basename(f) + '.log');
    if (o && fs.existsSync(olog)) { const d = degerlendir(f, o.kod, fs.readFileSync(olog, 'utf8')); if (d.durum !== 'basarisiz') { yeniden.push(f); sonuclar.push({ ...d, sure: 0, yeniden: true }); continue; } }
    kos.push(f);
  }
  const t0 = Date.now();
  if (sira) { for (const f of kos) isle(await calistirTek(f, LOG)); }
  else {
    const seri = kos.filter(SIRALI), tek = kos.filter(f => TEK_BASINA.includes(f)), par = kos.filter(f => !SIRALI(f) && !TEK_BASINA.includes(f)).sort((a, b) => sureOf(b) - sureOf(a));
    const isler = []; if (seri.length) isler.push(seri); par.forEach(f => isler.push([f])); const agirlik = (is) => is.reduce((t, f) => t + sureOf(f), 0); isler.sort((a, b) => agirlik(b) - agirlik(a));
    let i = 0; await Promise.all(Array.from({ length: Math.min(j, isler.length) }, async () => { while (i < isler.length) { const is = isler[i++]; for (const f of is) isle(await calistirTek(f, LOG)); } }));
    for (const f of tek) isle(await calistirTek(f, LOG));
  }
  const duvar = (Date.now() - t0) / 1000, toplam = sonuclar.reduce((t, s) => t + (s.sure || 0), 0);
  sonuclar.sort((a, b) => a.dosya < b.dosya ? -1 : 1);
  const T = takimSonucu(sonuclar, tam), eksik = tamlikDenetimi(liste, sonuclar, { ci: CI });
  T.hatalar.push(...eksik); T.ok = T.hatalar.length === 0;
  const calisan = sonuclar.filter(s => !s.yeniden).length;
  if (!CI) {
    for (const s of sonuclar) if (!s.yeniden) eskiSure[s.dosya] = +s.sure.toFixed(1);
    fs.writeFileSync(SURE_F, JSON.stringify(eskiSure, null, 1));
    /* önbellek: yalnız bu ortam anahtarı; yalnız başarılı (ve kabul edilebilir kırmızı adayı) sonuçlar */
    fs.mkdirSync(path.join(ONB, ortam.anahtar), { recursive: true });
    for (const d of fs.readdirSync(ONB)) if (d !== ortam.anahtar) fs.rmSync(path.join(ONB, d), { recursive: true, force: true });
    for (const s of sonuclar) if (!s.yeniden && s.durum !== 'basarisiz') { fs.copyFileSync(s.lf, path.join(ONB, ortam.anahtar, path.basename(s.dosya) + '.log')); onb.sonuclar[s.dosya] = { kod: s.kod }; }
    fs.writeFileSync(ONB_F, JSON.stringify(onb, null, 1));
  }
  const rapor = { zaman: new Date().toISOString(), kip: sira ? 'sira' : 'paralel', ci: CI, j, tamTakim: tam, bulunan: liste.length, calisan, ortam: ortam ? ortam.anahtar : null,
    duvarSn: +duvar.toFixed(1), testSureToplamSn: +toplam.toFixed(1), yenidenKullanilan: yeniden, ok: T.ok, hatalar: T.hatalar, kirmizi: T.kirmizi, sonuclar: sonuclar.map(({ lf, ...s }) => s) };
  fs.writeFileSync(path.join(KLASOR, 'son-calisma.json'), JSON.stringify(rapor, null, 1));
  if (CI) {
    const testHatasi = new Set(sonuclar.filter(s => s.durum === 'basarisiz').map(s => `${s.dosya}: ${s.neden}`));
    for (const s of sonuclar) if (s.durum === 'basarisiz') console.log(`::error file=${ghOzellik(s.dosya)},title=${ghOzellik('Test başarısız')}::${ghVeri(s.neden + " — son satır: '" + s.son + "'")}`);
    for (const h of T.hatalar) if (!testHatasi.has(h)) console.log(`::error title=${ghOzellik('Test takımı')}::${ghVeri(h)}`);
    if (T.kirmizi) console.log(`::warning file=${ghOzellik(KURAL.BILINEN_KIRMIZI)},title=${ghOzellik('BİLİNÇLİ KIRMIZI (kabul edildi)')}::${ghVeri(T.kirmizi)}`);
    if (process.env.GITHUB_STEP_SUMMARY) adimOzeti(process.env.GITHUB_STEP_SUMMARY, sonuclar, T, ust + ` · duvar saati ${dk(duvar)} · test süreleri toplamı ${dk(toplam)}`);
  }
  const gec = sonuclar.filter(s => s.durum === 'gecti').length;
  console.log(`\n== ${liste.length} dosya bulundu, ${calisan} çalıştırıldı${yeniden.length ? ', ' + yeniden.length + ' önceki sonuç yeniden kullanıldı' : ''}${tam ? ' (TAM takım)' : ' (KISMİ — tam takım değil)'} · ${sira ? 'sıralı' : 'paralel, ' + j + ' kol'} · duvar saati ${dk(duvar)} · test süreleri toplamı ${dk(toplam)}`);
  console.log(`✅ ${gec} geçti${T.kirmizi ? ' · ⚠️ BİLİNÇLİ KIRMIZI kabul: ' + KURAL.BILINEN_KIRMIZI + ' — ' + T.kirmizi : ''}${T.hatalar.length ? ' · ❌ ' + T.hatalar.length + ' hata' : ''}`);
  for (const h of T.hatalar) console.log('   ❌ ' + h);
  console.log(`ayrıntı: ${CI ? KLASOR : '.test-sonuc'}/son-calisma.json · kayıtlar: ${CI ? LOG : '.test-sonuc/log/'}`);
  console.log(T.ok ? 'TAKIM: BAŞARILI' : 'TAKIM: BAŞARISIZ'); process.exitCode = T.ok ? 0 : 1;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) ana().catch(e => { console.error('çalıştırıcı hatası:', e && e.stack || e); if (process.env.GITHUB_ACTIONS === 'true') console.log('::error title=' + ghOzellik('Test çalıştırıcı hatası') + '::' + ghVeri(e && e.message || e)); process.exit(2); });
