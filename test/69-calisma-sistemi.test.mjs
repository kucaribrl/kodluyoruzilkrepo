// Test 69 — ÇALIŞMA SİSTEMİ: yerel test çalıştırıcı (test/calistir.mjs), oturum başlangıç betiği (.claude/hooks/oturum-basla.mjs), docs/DURUM.md.
// Tarayıcı açmaz, ağa çıkmaz, depoda dosya değiştirmez (geçici depolar os.tmpdir() altında).
//  A çalıştırıcının değerlendirmesi CI ile AYNI: geçme koşulu, yarım çıktı, FAIL satırı; test 29 yalnız KESİN imzayla + test 31 T40 ile kabul; genel muafiyet yok
//  B kurallar CI iş akışıyla birebir aynı (sabitler .github/workflows/test.yml'den okunur)
//  C paralel düzen: sabit port kullanan her test SIRALI grupta; tek başına grubundaki dosyalar var
//  D sonuç yeniden kullanımı: ortam anahtarı dosya içeriği, izlenmeyen dosya ve ortam değişkeniyle değişir
//  E başlangıç betiği: yalnız okur (dal değiştirmez, yüklemez, dosya yazmaz), yanlış dalı ve eksik bağımlılığı bildirir, her zaman çıkış 0
//  F docs/DURUM.md ≤ 40 satır, sürüm = index.html, parola / anahtar yok · ayarlar: güvenlik hook'u korunur, başlangıç betiği kayıtlı · test 30 / 38'de sabit sürüm yok
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync, spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
import { degerlendir, takimSonucu, ortamAnahtari, KURAL, SIRALI, TEK_BASINA } from './calistir.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 800) : '')); } };
const oku = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const K29 = KURAL.BILINEN_KIRMIZI, K31 = KURAL.DENETCI;
const imza29 = (o = {}) => { const ids = o.ids || KURAL.BEKLENEN_FAIL.split(' '); const pass = Array.from({ length: o.pass ?? 37 }, (_, i) => 'PASS P' + i + ' x');
  return [...pass, ...ids.map(id => 'FAIL ' + id + ' açıklama'), ...(o.ek || []), '', o.son || '37 PASS, 9 FAIL'].join('\n'); };

// ===== A — değerlendirme =====
T('A1 çıkış 0 + "5 PASS, 0 FAIL" + PASS satırları → geçti', degerlendir('test/x.test.mjs', 0, 'PASS a\nPASS b\n\n5 PASS, 0 FAIL\n').durum === 'gecti');
T('A2 çıkış 0 ama bir "FAIL" satırı var → başarısız', degerlendir('test/x.test.mjs', 0, 'PASS a\nFAIL b — x\n5 PASS, 0 FAIL').durum === 'basarisiz');
const yarim = degerlendir('test/x.test.mjs', 0, 'PASS a\nPASS b\n');
T('A3 son satırda özet yok (yarım çıktı) → başarısız, nedeni açık', yarim.durum === 'basarisiz' && /yarım çıktı/.test(yarim.neden), yarim);
T('A4 diğer tanınan özet biçimleri ("SONUÇ: 3 ok, 0 FAIL", "4 geçti, 0 kaldı", "pageErrors: none") → geçti',
  ['PASS a\nSONUÇ: 3 ok, 0 FAIL', 'PASS a\n4 geçti, 0 kaldı', 'PASS a\nPASS b\npageErrors: none'].every(l => degerlendir('test/x.test.mjs', 0, l).durum === 'gecti'));
T('A5 "pageErrors: none" ama hiç PASS yok → başarısız; çıkış 1 + "0 FAIL" → başarısız; "0 PASS, 0 FAIL" → başarısız',
  degerlendir('test/x.test.mjs', 0, 'pageErrors: none').durum === 'basarisiz' && degerlendir('test/x.test.mjs', 1, 'PASS a\n3 PASS, 0 FAIL').durum === 'basarisiz' && degerlendir('test/x.test.mjs', 0, '0 PASS, 0 FAIL').durum === 'basarisiz');
T('A6 test 29 KESİN imza (çıkış 1, "37 PASS, 9 FAIL", 37 PASS satırı, 9 doğru kimlik) → yalnız "kırmızı adayı"', degerlendir(K29, 1, imza29()).durum === 'kirmizi-aday');
const bozuk = [['8 FAIL (biri düzeldi)', 1, imza29({ ids: KURAL.BEKLENEN_FAIL.split(' ').slice(1), son: '38 PASS, 8 FAIL', pass: 38 })],
  ['başka kimlik (T5 yerine T6 değil)', 1, imza29({ ids: ['T5', ...KURAL.BEKLENEN_FAIL.split(' ').filter(x => x !== 'T6')] })],
  ['fazladan FAIL satırı', 1, imza29({ ek: ['FAIL T99 yeni hata'] })], ['çıkış 0', 0, imza29()], ['çıkış 2 (çöktü)', 2, imza29()],
  ['36 PASS satırı', 1, imza29({ pass: 36 })], ['yarım çıktı', 1, imza29().split('\n').slice(0, 20).join('\n')]];
T('A7 test 29 imzası değişirse (daha az / farklı / fazla FAIL, çıkış kodu, PASS sayısı, yarım çıktı) → BAŞARISIZ', bozuk.every(([, k, l]) => degerlendir(K29, k, l).durum === 'basarisiz'),
  bozuk.map(([a, k, l]) => [a, degerlendir(K29, k, l).durum]));
const r31 = (t40) => degerlendir(K31, 0, (t40 ? 'PASS T40 imza denetimi\n' : '') + 'PASS T1 x\n40 PASS, 0 FAIL');
const s29 = degerlendir(K29, 1, imza29());
const tk = takimSonucu([s29, r31(true), degerlendir('test/x.test.mjs', 0, 'PASS a\n1 PASS, 0 FAIL')], true);
T('A8 takım: 29 adayı + test 31 geçti ve "PASS T40" → başarılı, bilinçli kırmızı raporda AÇIKÇA yazılı', tk.ok && /37 PASS, 9 FAIL/.test(tk.kirmizi) && /T40/.test(tk.kirmizi), tk);
T('A9 takım: 31\'de T40 yok / 31 yok / 31 başarısız → test 29 kabul EDİLMEZ', !takimSonucu([s29, r31(false)], true).ok && !takimSonucu([s29], true).ok && !takimSonucu([s29, degerlendir(K31, 1, 'PASS T40 x\nFAIL T2 y\n1 PASS, 1 FAIL')], true).ok);
const tk2 = takimSonucu([s29, r31(true), degerlendir('test/y.test.mjs', 1, 'PASS a\nFAIL b\n1 PASS, 1 FAIL')], true);
T('A10 genel muafiyet YOK: 29 kabul edilse de başka bir testin FAIL\'i takımı kırmızı yapar', !tk2.ok && tk2.hatalar.some(h => /test\/y\.test\.mjs/.test(h)), tk2);
T('A11 tam takımda test 29 dosyası yoksa başarısız; kısmi çalıştırmada (29 seçilmemiş) aranmaz', !takimSonucu([r31(true)], true).ok && takimSonucu([r31(true)], false).ok);

// ===== B — CI ile aynı kurallar =====
const yml = oku('.github/workflows/test.yml'); const ymlDeg = (ad) => (yml.match(new RegExp(ad + '="([^"]*)"')) || [])[1] ?? (yml.match(new RegExp(ad + '=(\\d+)')) || [])[1];
const ciK = { BILINEN_KIRMIZI: ymlDeg('BILINEN_KIRMIZI'), BEKLENEN_SON: ymlDeg('BEKLENEN_SON'), BEKLENEN_PASS: +ymlDeg('BEKLENEN_PASS'), BEKLENEN_FAIL: ymlDeg('BEKLENEN_FAIL'), DENETCI: ymlDeg('DENETCI'), DENETCI_KONTROL: ymlDeg('DENETCI_KONTROL') };
T('B1 çalıştırıcının test 29 / test 31 sabitleri CI iş akışındakilerle birebir aynı', Object.entries(ciK).every(([k, v]) => KURAL[k] === v) && /"\$nfailsatir" = "9"/.test(yml) && KURAL.BEKLENEN_FAIL_SATIR === 9, { ciK, KURAL });
T('B2 CI\'nın tanıdığı özet biçimleri çalıştırıcıda da tanınıyor (aynı dört biçim)', /PASS,\\ \(\[0-9\]\+\)\\ FAIL/.test(yml) && /SONUÇ:/.test(yml) && /geçti,/.test(yml) && /pageErrors: none/.test(yml));

// ===== C — paralel düzen =====
const testler = fs.readdirSync(path.join(ROOT, 'test')).filter(f => f.endsWith('.test.mjs')).map(f => 'test/' + f);
const sabitPort = testler.filter(f => /\.listen\(\s*[1-9]\d{2,}/.test(oku(f)));
T('C1 sabit port kullanan her test SIRALI grupta (yeni bir sabit portlu test paralel çalışamaz)', sabitPort.length >= 6 && sabitPort.every(SIRALI), sabitPort);
T('C2 süre ölçen testler (tek başına grubu) mevcut ve performans ölçümü içeriyor', TEK_BASINA.every(f => fs.existsSync(path.join(ROOT, f)) && /performans|< *\d+ *ms|ortanca|onay ekranı < /.test(oku(f))), TEK_BASINA);
const gecici = testler.filter(f => !SIRALI(f)).filter(f => /writeFileSync\(|createWriteStream\(/.test(oku(f)) && !/mkdtempSync\(/.test(oku(f)));
T('C3 paralel çalışan testlerde dosya yazan her test kendi geçici klasörünü (mkdtemp) kullanıyor', gecici.length === 0, gecici);

// ===== D — sonuç yeniden kullanımı: ortam anahtarı =====
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'iq-t69-'));
const gitT = (d, ...a) => execFileSync('git', a, { cwd: d, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const D1 = path.join(TMP, 'depo'); fs.mkdirSync(D1); gitT(D1, 'init', '-q', '-b', 'deneme-dal'); fs.writeFileSync(path.join(D1, 'a.txt'), 'bir');
const k1 = (await ortamAnahtari(D1)).anahtar, k1b = (await ortamAnahtari(D1)).anahtar;
fs.writeFileSync(path.join(D1, 'a.txt'), 'iki'); const k2 = (await ortamAnahtari(D1)).anahtar;
fs.writeFileSync(path.join(D1, 'a.txt'), 'bir'); fs.writeFileSync(path.join(D1, 'yeni.txt'), 'x'); const k3 = (await ortamAnahtari(D1)).anahtar;
fs.rmSync(path.join(D1, 'yeni.txt')); process.env.IQ_T69_DENEME = '1'; const k4 = (await ortamAnahtari(D1)).anahtar; delete process.env.IQ_T69_DENEME;
const k5 = (await ortamAnahtari(D1)).anahtar;
T('D1 ortam anahtarı: aynı ortamda aynı; dosya içeriği, izlenmeyen yeni dosya ya da IQ_ / PLAYWRIGHT_ ortam değişkeni değişince FARKLI (eski sonuç kullanılmaz)',
  k1 === k1b && k2 !== k1 && k3 !== k1 && k4 !== k1 && k5 === k1, { k1, k1b, k2, k3, k4, k5 });
const kaynak = oku('test/calistir.mjs');
T('D2 anahtar bağımlılık ve test ortamını da içerir (node sürümü, playwright sürümü + yolu, tarayıcı dosyası) ve yalnız başarılı sonuç yeniden kullanılır',
  /node: process\.version/.test(kaynak) && /pw, pwYol, tarayici/.test(kaynak) && /s\.durum !== 'basarisiz'/.test(kaynak) && /if \(d\.durum !== 'basarisiz'\)/.test(kaynak));

// ===== E — oturum başlangıç betiği =====
const HOOK = path.join(ROOT, '.claude/hooks/oturum-basla.mjs');
const durumOnce = gitT(ROOT, 'status', '--porcelain'), dalOnce = gitT(ROOT, 'branch', '--show-current');
const h1 = spawnSync(process.execPath, [HOOK], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: ROOT }, timeout: 15000 });
T('E1 depoda: çıkış 0, gerçek dal + HEAD + sürüm + bağımlılık satırı; çalışma alanı ve dal DEĞİŞMEDİ', h1.status === 0 && h1.stdout.includes('Dal: ' + dalOnce) && /HEAD: [0-9a-f]{7}/.test(h1.stdout) && /Sürüm: APP_SURUM/.test(h1.stdout)
  && /playwright/.test(h1.stdout) && gitT(ROOT, 'status', '--porcelain') === durumOnce && gitT(ROOT, 'branch', '--show-current') === dalOnce, h1.stdout);
const D2 = path.join(TMP, 'yanlis'); fs.mkdirSync(path.join(D2, 'docs'), { recursive: true }); gitT(D2, 'init', '-q', '-b', 'baska-dal');
fs.writeFileSync(path.join(D2, 'docs/DURUM.md'), '- Çalışma dalı: `claude/busy-einstein-wxx9a9`\n- Sürüm: `2026.07.24-201`\n');
const h2 = spawnSync(process.execPath, [HOOK], { cwd: D2, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: D2 }, timeout: 15000 });
T('E2 yanlış dal → açık uyarı, dal DEĞİŞTİRİLMEDİ; bağımlılık yok → "EKSİK — YÜKLENMEDİ", node_modules OLUŞTURULMADI; yine çıkış 0',
  h2.status === 0 && /DURUM\.md'deki çalışma dalı DEĞİL/.test(h2.stdout) && gitT(D2, 'branch', '--show-current') === 'baska-dal' && /EKSİK.*YÜKLENMEDİ/.test(h2.stdout) && !fs.existsSync(path.join(D2, 'node_modules')), h2.stdout);
const h3 = spawnSync(process.execPath, [HOOK], { cwd: TMP, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: path.join(TMP, 'yok') }, timeout: 15000 });
T('E3 bozuk ortamda (git deposu ve dosyalar yok) bile çıkış 0, oturumu engellemez', h3.status === 0 && /oturum-basla/.test(h3.stdout), h3.stdout + h3.stderr);
const hk = oku('.claude/hooks/oturum-basla.mjs');
T('E4 betikte yazma / yükleme / dal değiştirme / ağ komutu yok', !/writeFileSync|appendFileSync|mkdirSync|symlinkSync|rmSync|'(checkout|switch|fetch|pull|reset|stash)'|npm (i|install)|fetch\(|https?:\/\//.test(hk.replace(/\/\*[\s\S]*?\*\//g, '')));

// ===== F — DURUM.md, ayarlar, sabit sürüm =====
const DURUM = oku('docs/DURUM.md'), APP = (oku('index.html').match(/const APP_SURUM = '([^']+)'/) || [])[1];
T('F1 docs/DURUM.md en fazla 40 satır; çalışma dalı ve sürüm satırı var; sürüm = index.html APP_SURUM', DURUM.trimEnd().split('\n').length <= 40 && /Çalışma dalı: `[^`]+`/.test(DURUM) && (DURUM.match(/Sürüm: `([^`]+)`/) || [])[1] === APP, { satir: DURUM.split('\n').length, APP });
T('F2 docs/DURUM.md\'de parola / anahtar / e-posta benzeri bilgi yok', !/AIza[0-9A-Za-z_-]{20,}|-----BEGIN|gh[pousr]_[A-Za-z0-9]{20,}|(parola|şifre|password|token)\s*[:=]\s*\S|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/i.test(DURUM));
const ayar = JSON.parse(oku('.claude/settings.json')); const komut = (o) => JSON.stringify(o || []);
T('F3 ayarlar: Git güvenlik hook\'u (Bash + GitHub yazma araçları, onFailure: block) KORUNDU; başlangıç betiği SessionStart\'ta kayıtlı',
  (ayar.hooks.PreToolUse || []).filter(h => /git-guvenlik-kontrolu\.mjs/.test(komut(h)) && /"onFailure":"block"/.test(komut(h))).length === 2 && (ayar.hooks.PreToolUse || []).some(h => h.matcher === 'Bash')
  && /oturum-basla\.mjs/.test(komut(ayar.hooks.SessionStart)), ayar.hooks);
const no = (APP.match(/-(\d+)$/) || [])[1];
T('F4 test 30 ve 38\'de sabit sürüm numarası yok (her sürüm artışında elle güncellenmez); sürüm = önbellek denetimi duruyor',
  ['test/30-renk-motoru-pwa.test.mjs', 'test/38-defter-ekran.test.mjs'].every(f => { const s = oku(f); return !s.includes(`'${no}'`) && !s.includes('iqbasics-v' + no) && /no\(APP\)/.test(s) && /CACHE/.test(s); }));

fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${ok} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
