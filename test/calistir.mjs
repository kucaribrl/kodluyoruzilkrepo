#!/usr/bin/env node
// test/calistir.mjs — YEREL test çalıştırıcı: sıralı ya da paralel, CI ile AYNI değerlendirme (.github/workflows/test.yml "Uçtan uca testler").
// CI'da çalışmaz (adı *.test.mjs değil); CI iş akışı değişmedi. Kullanım (depo kökünden):
//   node test/calistir.mjs                    → bütün test/*.test.mjs, paralel (varsayılan 3 kol)
//   node test/calistir.mjs --sira             → bütün testler CI gibi tek tek, dosya sırasıyla
//   node test/calistir.mjs -j 4               → kol sayısı
//   node test/calistir.mjs 68 29              → yalnız bu testler (numara ya da dosya adı); 29 seçilirse imza denetçisi 31 de eklenir
//   node test/calistir.mjs --yeniden-kullan   → ORTAM ANAHTARI birebir aynıysa önceki BAŞARILI sonuçlar yeniden kullanılır (aşağıya bakın)
// Paralel düzen (çakışma taraması: test/OKU.md "Test çalıştırıcı"):
//   • 01–06 sabit port kullanır → kendi aralarında SIRALI (tek kol), öbür testlerle aynı anda (portları rastgele aralıkla çakışmaz)
//   • süre ölçen testler (TEK_BASINA) en sonda, başka hiçbir test çalışmazken TEK TEK
//   • öbürleri rastgele port (listen(0)) ve yalnız kendi geçici klasörlerini kullanır → kollara dağıtılır (önceki sürelere göre uzun olan önce)
// Değerlendirme CI'nın aynısı: geçmek için çıkış 0 + tanınan son satır + 0 başarısız + ≥1 başarılı + hiç "FAIL" satırı yok.
// Test 29 BİLİNÇLİ KIRMIZI: yalnız KESİN imzayla (çıkış 1, "37 PASS, 9 FAIL", 37 PASS satırı, tam 9 FAIL kimliği) VE test 31 geçti + "PASS T40" ise kabul.
// Genel muafiyet YOK: başka her FAIL kırmızıdır.
import { spawn, execFileSync } from 'child_process';
import fs from 'fs'; import path from 'path'; import os from 'os'; import crypto from 'crypto';
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const KURAL = { BILINEN_KIRMIZI: 'test/29-satis-iptal-guvenligi.test.mjs', BEKLENEN_SON: '37 PASS, 9 FAIL', BEKLENEN_PASS: 37, BEKLENEN_FAIL_SATIR: 9,
  BEKLENEN_FAIL: 'T10 T11 T15 T30 T38 T6 T7 T8 T9', DENETCI: 'test/31-yeni-satis-rid.test.mjs', DENETCI_KONTROL: 'T40' };
export const SIRALI = (f) => /^test\/0[1-6]-/.test(f);
export const TEK_BASINA = ['test/36-defter-izleme.test.mjs', 'test/38-defter-ekran.test.mjs', 'test/44-bulut2-performans.test.mjs', 'test/49-bulut2-onay-kirik-portal.test.mjs'];
const ZAMAN_ASIMI = 900000;

/* ---------- değerlendirme (CI bash mantığının birebir karşılığı) ---------- */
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

/* ---------- ortam anahtarı: sonuç yeniden kullanımı ancak BİREBİR aynı ortamda ---------- */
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

/* ---------- çalıştırma ---------- */
const KLASOR = path.join(ROOT, '.test-sonuc'), LOG = path.join(KLASOR, 'log'), ONB = path.join(KLASOR, 'onbellek');
function calistirTek(dosya) {
  return new Promise((coz) => { const lf = path.join(LOG, path.basename(dosya) + '.log'); const fd = fs.openSync(lf, 'w'); const t0 = Date.now();
    const c = spawn(process.execPath, [path.join(ROOT, dosya)], { cwd: ROOT, stdio: ['ignore', fd, fd] }); let asim = false;
    const z = setTimeout(() => { asim = true; c.kill('SIGKILL'); }, ZAMAN_ASIMI);
    c.on('close', (kod) => { clearTimeout(z); fs.closeSync(fd); const log = fs.readFileSync(lf, 'utf8'); const sure = (Date.now() - t0) / 1000;
      const d = degerlendir(dosya, kod == null ? 1 : kod, log); if (asim) { d.durum = 'basarisiz'; d.neden = 'zaman aşımı (' + ZAMAN_ASIMI / 1000 + ' sn)'; }
      coz({ ...d, sure, lf }); }); });
}
function secim(args) {
  const hepsi = fs.readdirSync(path.join(ROOT, 'test')).filter(f => f.endsWith('.test.mjs')).sort().map(f => 'test/' + f);
  if (!args.length) return { liste: hepsi, tam: true };
  const s = new Set(); for (const a of args) { const m = hepsi.filter(f => f === a || path.basename(f) === a || path.basename(f).startsWith(a.padStart(2, '0') + '-')); if (!m.length) throw new Error('test bulunamadı: ' + a); m.forEach(x => s.add(x)); }
  if (s.has(KURAL.BILINEN_KIRMIZI)) s.add(KURAL.DENETCI);
  const liste = hepsi.filter(f => s.has(f)); return { liste, tam: liste.length === hepsi.length };
}
const dk = (sn) => sn >= 60 ? `${Math.floor(sn / 60)} dk ${Math.round(sn % 60)} sn` : `${Math.round(sn)} sn`;

async function ana() {
  const argv = process.argv.slice(2); let j = 3, sira = false, yk = false; const dosyaArg = [];
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === '--sira') sira = true; else if (a === '-j') j = Math.max(1, +argv[++i] || 1); else if (a === '--yeniden-kullan') yk = true; else dosyaArg.push(a); }
  const { liste, tam } = secim(dosyaArg); fs.mkdirSync(LOG, { recursive: true });
  const SURE_F = path.join(KLASOR, 'sureler.json'); let eskiSure = {}; try { eskiSure = JSON.parse(fs.readFileSync(SURE_F, 'utf8')); } catch {}
  const ortam = await ortamAnahtari(); const ONB_F = path.join(KLASOR, 'onbellek.json'); let onb = {}; try { onb = JSON.parse(fs.readFileSync(ONB_F, 'utf8')); } catch {}
  if (onb.anahtar !== ortam.anahtar) onb = { anahtar: ortam.anahtar, sonuclar: {} };
  const sonuclar = [], yeniden = [];
  const isle = (d) => { sonuclar.push(d); if (d.durum === 'basarisiz') console.log(`❌ ${d.dosya} — ${d.neden} (${dk(d.sure)})`); };
  const kos = []; for (const f of liste) { const o = yk && onb.sonuclar[f]; if (o && fs.existsSync(path.join(ONB, ortam.anahtar, path.basename(f) + '.log'))) {
      const d = degerlendir(f, o.kod, fs.readFileSync(path.join(ONB, ortam.anahtar, path.basename(f) + '.log'), 'utf8')); if (d.durum !== 'basarisiz') { yeniden.push(f); sonuclar.push({ ...d, sure: 0, yeniden: true }); continue; } }
    kos.push(f); }
  const t0 = Date.now();
  if (sira) { for (const f of kos) isle(await calistirTek(f)); }
  else {
    const seri = kos.filter(SIRALI), tek = kos.filter(f => TEK_BASINA.includes(f)), par = kos.filter(f => !SIRALI(f) && !TEK_BASINA.includes(f)).sort((a, b) => (eskiSure[b] || 10) - (eskiSure[a] || 10));
    const isler = []; if (seri.length) isler.push(seri); par.forEach(f => isler.push([f])); const agirlik = (is) => is.reduce((t, f) => t + (eskiSure[f] || 10), 0); isler.sort((a, b) => agirlik(b) - agirlik(a));
    let i = 0; await Promise.all(Array.from({ length: Math.min(j, isler.length) }, async () => { while (i < isler.length) { const is = isler[i++]; for (const f of is) isle(await calistirTek(f)); } }));
    for (const f of tek) isle(await calistirTek(f));
  }
  const duvar = (Date.now() - t0) / 1000, toplam = sonuclar.reduce((t, s) => t + (s.sure || 0), 0);
  sonuclar.sort((a, b) => a.dosya < b.dosya ? -1 : 1);
  for (const s of sonuclar) if (!s.yeniden) eskiSure[s.dosya] = +s.sure.toFixed(1);
  fs.writeFileSync(SURE_F, JSON.stringify(eskiSure, null, 1));
  /* önbellek: yalnız bu ortam anahtarı; yalnız başarılı (ve kabul edilebilir kırmızı adayı) sonuçlar */
  fs.mkdirSync(path.join(ONB, ortam.anahtar), { recursive: true });
  for (const d of fs.readdirSync(ONB)) if (d !== ortam.anahtar) fs.rmSync(path.join(ONB, d), { recursive: true, force: true });
  for (const s of sonuclar) if (!s.yeniden && s.durum !== 'basarisiz') { fs.copyFileSync(s.lf, path.join(ONB, ortam.anahtar, path.basename(s.dosya) + '.log')); onb.sonuclar[s.dosya] = { kod: s.kod }; }
  fs.writeFileSync(ONB_F, JSON.stringify(onb, null, 1));
  const T = takimSonucu(sonuclar, tam);
  const rapor = { zaman: new Date().toISOString(), kip: sira ? 'sira' : 'paralel', j: sira ? 1 : j, tamTakim: tam, ortam: ortam.anahtar, duvarSn: +duvar.toFixed(1), testSureToplamSn: +toplam.toFixed(1),
    yenidenKullanilan: yeniden, ok: T.ok, hatalar: T.hatalar, kirmizi: T.kirmizi, sonuclar: sonuclar.map(({ lf, ...s }) => s) };
  fs.writeFileSync(path.join(KLASOR, 'son-calisma.json'), JSON.stringify(rapor, null, 1));
  const gec = sonuclar.filter(s => s.durum === 'gecti').length;
  console.log(`\n== ${sonuclar.length} dosya${tam ? ' (TAM takım)' : ' (KISMİ — tam takım değil)'} · ${sira ? 'sıralı' : 'paralel, ' + j + ' kol'} · duvar saati ${dk(duvar)} · test süreleri toplamı ${dk(toplam)}${yeniden.length ? ' · önceki sonuç yeniden kullanılan: ' + yeniden.length : ''}`);
  console.log(`✅ ${gec} geçti${T.kirmizi ? ' · ⚠️ BİLİNÇLİ KIRMIZI kabul: ' + KURAL.BILINEN_KIRMIZI + ' — ' + T.kirmizi : ''}${T.hatalar.length ? ' · ❌ ' + T.hatalar.length + ' hata' : ''}`);
  for (const h of T.hatalar) console.log('   ❌ ' + h);
  console.log(`ayrıntı: .test-sonuc/son-calisma.json · kayıtlar: .test-sonuc/log/`);
  console.log(T.ok ? 'TAKIM: BAŞARILI' : 'TAKIM: BAŞARISIZ'); process.exit(T.ok ? 0 : 1);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) ana().catch(e => { console.error('çalıştırıcı hatası:', e && e.stack || e); process.exit(2); });
