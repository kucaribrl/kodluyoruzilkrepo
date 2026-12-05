// Test 69 — ÇALIŞMA SİSTEMİ: test çalıştırıcı (test/calistir.mjs; yerel + GitHub CI), CI iş akışı, oturum başlangıç betiği (.claude/hooks/oturum-basla.mjs), docs/DURUM.md.
// Tarayıcı açmaz, ağa çıkmaz, depoda dosya değiştirmez (geçici depolar ve sahte test deposu os.tmpdir() altında).
//  A değerlendirme: geçme koşulu, yarım çıktı, FAIL satırı; test 29 yalnız KESİN imzayla + test 31 T40 ile kabul; genel muafiyet yok
//  B kurallar SABİT (test 29 imzası bilerek değiştirilmeden değişemez) · CI iş akışı: çalıştırıcıyı --ci ile çağırır, en az yetki, yeniden kullanım /
//    önbellek / hata yutma / yeniden deneme / yayın adımı YOK; tetikleyiciler ve öbür adımlar korunur
//  G sahte testlerle GitHub kipinin hata yakalaması: geçen takım + adım özeti + katlanır kayıt (kayıttaki "::" satırları komut sayılmaz); kasıtlı FAIL,
//    beklenmeyen çıkış kodu, yarım çıktı, çökme, zaman aşımı, sinyal → kırmızı ve öbür testler yine çalışır; 29 imzası değişirse / 31 T40 yoksa /
//    29 yoksa kırmızı; CI'da yeniden kullanım yasak (her test gerçekten çalışır); çalıştırıcı hatası çıkış 2; tamlık ve kol sayısı
//  C paralel düzen: sabit port kullanan her test SIRALI grupta; tek başına grubundaki dosyalar var
//  D sonuç yeniden kullanımı: ortam anahtarı dosya içeriği, izlenmeyen dosya ve ortam değişkeniyle değişir
//  E başlangıç betiği: yalnız okur (dal değiştirmez, yüklemez, dosya yazmaz), yanlış dalı ve eksik bağımlılığı bildirir, her zaman çıkış 0
//  F docs/DURUM.md ≤ 40 satır, sürüm satırı (varsa) = index.html, parola / anahtar yok · ayarlar: güvenlik hook'u korunur, başlangıç betiği kayıtlı · test 30 / 38'de sabit sürüm yok
import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync, spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
import { degerlendir, takimSonucu, tamlikDenetimi, kolSec, ortamAnahtari, KURAL, SIRALI, TEK_BASINA, KOL_UST } from './calistir.mjs';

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

// ===== B — sabit kurallar ve CI iş akışı =====
T('B1 test 29 / test 31 kuralları SABİT değerlerinde (imza bilerek güncellenmeden değişemez)', JSON.stringify(KURAL) === JSON.stringify({ BILINEN_KIRMIZI: 'test/29-satis-iptal-guvenligi.test.mjs',
  BEKLENEN_SON: '37 PASS, 9 FAIL', BEKLENEN_PASS: 37, BEKLENEN_FAIL_SATIR: 9, BEKLENEN_FAIL: 'T10 T11 T15 T30 T38 T6 T7 T8 T9', DENETCI: 'test/31-yeni-satis-rid.test.mjs', DENETCI_KONTROL: 'T40' }), KURAL);
const ymlHam = oku('.github/workflows/test.yml'), yml = ymlHam.split('\n').filter(s => !/^\s*#/.test(s)).join('\n');
const adimlar = yml.split('\n').filter(s => /^      - (name|uses):/.test(s)).map(s => s.trim());
T('B2 CI test adımı YALNIZ çalıştırıcıyı --ci ile çağırır; yeniden kullanım bayrağı, önbellek eylemi, hata yutma, yeniden deneme, yayın / deploy, yazma yetkisi YOK',
  /- name: Uçtan uca testler\n\s+shell: bash\n\s+run: node test\/calistir\.mjs --ci\n?$/.test(yml) && (yml.match(/calistir\.mjs/g) || []).length === 1
  && !/yeniden-kullan|actions\/cache|continue-on-error|retry|deploy|pages|firebase|upload-artifact|write|secrets\.|GITHUB_TOKEN/i.test(yml), adimlar);
T('B3 en az yetki (permissions: contents: read); tetikleyiciler (her dal push + pull_request), zaman sınırı ve öbür adımlar (kurulum, sürüm = önbellek, CRLF) KORUNDU',
  /\npermissions:\n  contents: read\njobs:/.test(yml) && /on:\n  push:\n    branches: \['\*\*'\]\n  pull_request:\n/.test(yml) && /timeout-minutes: 30/.test(yml)
  && JSON.stringify(adimlar) === JSON.stringify(['- uses: actions/checkout@v4', '- uses: actions/setup-node@v4', '- name: Playwright kur', '- name: Sürüm / önbellek tutarlılığı', '- name: Satır sonu (bat/vbs/ps1 CRLF)', '- name: Uçtan uca testler'])
  && /test "\$A" = "\$B"/.test(yml) && /i\/crlf/.test(yml), adimlar);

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
T('F1 docs/DURUM.md en fazla 40 satır; çalışma dalı satırı var; sürüm satırı varsa = index.html APP_SURUM (sürüm satırı zorunlu değil)', DURUM.trimEnd().split('\n').length <= 40 && /Çalışma dalı: `[^`]+`/.test(DURUM) && [undefined, APP].includes((DURUM.match(/Sürüm: `([^`]+)`/) || [])[1]), { satir: DURUM.split('\n').length, APP });
T('F2 docs/DURUM.md\'de parola / anahtar / e-posta benzeri bilgi yok', !/AIza[0-9A-Za-z_-]{20,}|-----BEGIN|gh[pousr]_[A-Za-z0-9]{20,}|(parola|şifre|password|token)\s*[:=]\s*\S|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/i.test(DURUM));
const ayar = JSON.parse(oku('.claude/settings.json')); const komut = (o) => JSON.stringify(o || []);
T('F3 ayarlar: Git güvenlik hook\'u (Bash + GitHub yazma araçları, onFailure: block) KORUNDU; başlangıç betiği SessionStart\'ta kayıtlı',
  (ayar.hooks.PreToolUse || []).filter(h => /git-guvenlik-kontrolu\.mjs/.test(komut(h)) && /"onFailure":"block"/.test(komut(h))).length === 2 && (ayar.hooks.PreToolUse || []).some(h => h.matcher === 'Bash')
  && /oturum-basla\.mjs/.test(komut(ayar.hooks.SessionStart)), ayar.hooks);
const no = (APP.match(/-(\d+)$/) || [])[1];
T('F4 test 30 ve 38\'de sabit sürüm numarası yok (her sürüm artışında elle güncellenmez); sürüm = önbellek denetimi duruyor',
  ['test/30-renk-motoru-pwa.test.mjs', 'test/38-defter-ekran.test.mjs'].every(f => { const s = oku(f); return !s.includes(`'${no}'`) && !s.includes('iqbasics-v' + no) && /no\(APP\)/.test(s) && /CACHE/.test(s); }));

// ===== G — sahte testlerle hata yakalama (çalıştırıcının kendisi, GitHub kipinde; gerçek testlere dokunulmaz) =====
const CALISTIR = path.join(ROOT, 'test/calistir.mjs'), SAHTE = path.join(TMP, 'sahte'), IZ = path.join(TMP, 'calisan.txt'), OZET = path.join(TMP, 'adim-ozeti.md');
const sahteTest = (govde) => `import fs from 'fs'; fs.appendFileSync(process.env.IQ_T69_IZ, process.argv[1] + '\\n');\n${govde}\n`;
const yaz = (satirlar, kod = 0) => `process.stdout.write(${JSON.stringify(satirlar.join('\n') + '\n')}); process.exitCode = ${kod};`;
const TEMEL = { '10-gecer.test.mjs': yaz(['::error::SAHTE-KOMUT kayıt içinde', 'PASS a x', '', '1 PASS, 0 FAIL']),
  '29-satis-iptal-guvenligi.test.mjs': yaz(imza29().split('\n'), 1), '31-yeni-satis-rid.test.mjs': yaz(['PASS T40 imza denetimi', 'PASS T1 x', '2 PASS, 0 FAIL']) };
function sahteKur(ek = {}, cikar = []) { fs.rmSync(path.join(SAHTE, 'test'), { recursive: true, force: true }); fs.mkdirSync(path.join(SAHTE, 'test'), { recursive: true });
  for (const [ad, g] of Object.entries({ ...TEMEL, ...ek })) if (!cikar.includes(ad)) fs.writeFileSync(path.join(SAHTE, 'test', ad), sahteTest(g)); }
const izSay = () => { try { return fs.readFileSync(IZ, 'utf8').split('\n').filter(Boolean).length; } catch { return 0; } };
function kos(args = [], { ci = true, env = {} } = {}) { const e = { ...process.env, IQ_CALISTIR_KOK: SAHTE, IQ_T69_IZ: IZ, GITHUB_STEP_SUMMARY: OZET, RUNNER_TEMP: TMP, ...env };
  delete e.GITHUB_ACTIONS; if (ci) e.GITHUB_ACTIONS = 'true'; fs.rmSync(OZET, { force: true }); const once = izSay(), t0 = Date.now();
  const r = spawnSync(process.execPath, [CALISTIR, ...args], { cwd: SAHTE, env: e, encoding: 'utf8', timeout: 90000 });
  let ozet = ''; try { ozet = fs.readFileSync(OZET, 'utf8'); } catch {}
  return { kod: r.status, out: r.stdout || '', err: r.stderr || '', ozet, calisan: izSay() - once, sn: (Date.now() - t0) / 1000 }; }
fs.mkdirSync(SAHTE, { recursive: true }); fs.writeFileSync(path.join(SAHTE, '.gitignore'), '.test-sonuc/\n'); gitT(SAHTE, 'init', '-q', '-b', 'sahte');

sahteKur(); const g1 = kos();
const iSahte = g1.out.indexOf('::error::SAHTE-KOMUT'), tok = ([...g1.out.slice(0, Math.max(0, iSahte)).matchAll(/::stop-commands::(iqlog[0-9a-f]+)/g)].pop() || [])[1];
T('G1 GitHub kipi, geçen sahte takım → çıkış 0; 3 dosya bulundu + 3 GERÇEKTEN çalıştı; ≤ 3 kol; her test katlanır grupta; 29 için uyarı notu; adım özeti tablosu ve "Toplam 3 … BAŞARILI"',
  g1.kod === 0 && g1.calisan === 3 && /3 test dosyası bulundu \(TAM takım\) · GitHub kipi/.test(g1.out) && /3 dosya bulundu, 3 çalıştırıldı/.test(g1.out) && +(g1.out.match(/paralel, (\d) kol/) || [])[1] <= KOL_UST
  && (g1.out.match(/^::group::/gm) || []).length === 3 && (g1.out.match(/^::endgroup::/gm) || []).length === 3 && /^::warning file=test\/29-satis-iptal-guvenligi\.test\.mjs,/m.test(g1.out) && !/^::error/m.test(g1.out.replace(/::stop-commands::[\s\S]*?::endgroup::/g, ''))
  && /\| Test \| Sonuç \| Son satır \| Süre \(sn\) \|/.test(g1.ozet) && (g1.ozet.match(/^\| `test\//gm) || []).length === 3 && /⚠️ bilinçli kırmızı \(kabul edildi\)/.test(g1.ozet) && /Toplam 3 test dosyası çalıştırıldı · sonuç: BAŞARILI/.test(g1.ozet), g1);
T('G2 testin bastığı "::error::" satırı kayıt içinde komut olarak YORUMLANMAZ (stop-commands jetonu arasında)', iSahte > 0 && !!tok && g1.out.indexOf('::stop-commands::' + tok) < iSahte && iSahte < g1.out.indexOf('::' + tok + '::'), g1.out.slice(Math.max(0, iSahte - 300), iSahte + 300));

const g3a = kos(['--yeniden-kullan']);
T('G3 GitHub kipinde --yeniden-kullan → çalıştırıcı hatası (çıkış 2), hiçbir test çalışmadı', g3a.kod === 2 && /yeniden kullanımı YASAK/.test(g3a.err) && g3a.calisan === 0, g3a);
const y1 = kos(['--yeniden-kullan'], { ci: false }), y2 = kos(['--yeniden-kullan'], { ci: false }), g3c = kos();
T('G4 yerelde aynı ortamda sonuç yeniden kullanılır; ama GitHub kipi aynı klasörde önbellek varken bile önbelleği OKUMAZ: 3 test yeniden GERÇEKTEN çalışır, önbelleğe yazmaz',
  y1.kod === 0 && y1.calisan === 3 && y2.kod === 0 && y2.calisan === 0 && /3 önceki sonuç yeniden kullanıldı/.test(y2.out)
  && g3c.kod === 0 && g3c.calisan === 3 && /3 çalıştırıldı/.test(g3c.out) && !/yeniden kullanıldı/.test(g3c.out) && fs.existsSync(path.join(SAHTE, '.test-sonuc/onbellek.json'))
  && JSON.parse(fs.readFileSync(path.join(SAHTE, '.test-sonuc/son-calisma.json'), 'utf8')).ci === false, { y1: y1.out.slice(-300), y2: y2.out.slice(-300), g3c: g3c.out.slice(-300) });

sahteKur({ '20-kasitli-fail.test.mjs': yaz(['PASS a x', 'FAIL b kasıtlı', '1 PASS, 1 FAIL'], 1), '21-cikis-3.test.mjs': yaz(['PASS a x', '1 PASS, 0 FAIL'], 3),
  '22-yarim.test.mjs': yaz(['PASS a x']), '23-coker.test.mjs': "console.log('PASS a x'); throw new Error('sahte çökme');",
  '24-asim.test.mjs': "console.log('PASS a x'); setTimeout(() => console.log('1 PASS, 0 FAIL'), 60000);", '25-sinyal.test.mjs': yaz(['PASS a x', '1 PASS, 0 FAIL']) + " process.kill(process.pid, 'SIGTERM'); setTimeout(() => {}, 5000);" });
const g5 = kos([], { env: { IQ_CALISTIR_ZAMAN_ASIMI_SN: '3' } });
const hataNot = (f) => (g5.out.match(new RegExp('^::error file=test/' + f + '[^:]*::(.*)$', 'm')) || [])[1] || '';
T('G5 kasıtlı FAIL, beklenmeyen çıkış kodu (3), yarım çıktı, çökme, zaman aşımı, sinyal → her biri ayrı hata notuyla KIRMIZI (çıkış 1); takım BAŞARISIZ; bir kırık test öbürlerini durdurmaz (9 dosyanın 9\'u çalıştı)',
  g5.kod === 1 && g5.calisan === 9 && /FAIL satırı=1/.test(hataNot('20-')) && /çıkış=3/.test(hataNot('21-')) && /yarım çıktı/.test(hataNot('22-')) && /çıkış=1|yarım/.test(hataNot('23-'))
  && /zaman aşımı \(3 sn\)/.test(hataNot('24-')) && /sinyal ile sonlandı \(SIGTERM\)/.test(hataNot('25-')) && g5.sn < 40 && /sonuç: BAŞARISIZ/.test(g5.ozet) && /❌ başarısız/.test(g5.ozet) && /TAKIM: BAŞARISIZ/.test(g5.out),
  { kod: g5.kod, calisan: g5.calisan, sn: g5.sn, notlar: ['20-', '21-', '22-', '23-', '24-', '25-'].map(hataNot) });

sahteKur({ '29-satis-iptal-guvenligi.test.mjs': yaz(imza29({ ids: KURAL.BEKLENEN_FAIL.split(' ').slice(1), son: '38 PASS, 8 FAIL', pass: 38 }).split('\n'), 1) }); const g6 = kos();
sahteKur({ '31-yeni-satis-rid.test.mjs': yaz(['PASS T1 x', '1 PASS, 0 FAIL']) }); const g7 = kos();
sahteKur({}, ['29-satis-iptal-guvenligi.test.mjs']); const g8 = kos();
T('G6 test 29 imzası değişti (bir FAIL düzeldi) → KIRMIZI; test 31\'de T40 yok → 29 kabul edilmez; test 29 dosyası yok → KIRMIZI',
  g6.kod === 1 && /İMZASI DEĞİŞTİ/.test(g6.out) && !/^::warning/m.test(g6.out) && g7.kod === 1 && /bilinçli kırmızı kabulü için test 31/.test(g7.out) && /kabul EDİLMEDİ/.test(g7.ozet)
  && g8.kod === 1 && /29-satis-iptal-guvenligi\.test\.mjs bulunamadı/.test(g8.out), { g6: g6.out.slice(-400), g7: g7.out.slice(-400), g8: g8.out.slice(-400) });

sahteKur(); const r1 = kos(['--bilinmeyen']), r2 = kos(['99']), r3 = kos([], { env: { IQ_CALISTIR_KOK: path.join(TMP, 'test-klasoru-yok') } });
T('G7 çalıştırıcı hatası (bilinmeyen seçenek, olmayan test, test klasörü yok) → çıkış 2 + hata notu, hiçbir test çalışmadı',
  [r1, r2, r3].every(r => r.kod === 2 && /çalıştırıcı hatası/.test(r.err) && /^::error title=/m.test(r.out) && r.calisan === 0), [r1, r2, r3].map(r => [r.kod, r.err.split('\n')[0]]));

const L = ['test/a.test.mjs', 'test/b.test.mjs'], ss = (f, o = {}) => ({ dosya: f, durum: 'gecti', ...o });
T('G8 tamlık: eksik sonuç, iki kez sonuç, listede olmayan sonuç, CI\'da yeniden kullanılmış sonuç, boş liste → hata; tam ve tek sonuç → hata yok',
  tamlikDenetimi(L, [ss(L[0])]).some(h => /b\.test\.mjs: ÇALIŞMADI/.test(h)) && tamlikDenetimi(L, [ss(L[0]), ss(L[1]), ss(L[1])]).some(h => /2 kez/.test(h))
  && tamlikDenetimi(L, [ss(L[0]), ss(L[1]), ss('test/c.test.mjs')]).some(h => /listede olmayan/.test(h)) && tamlikDenetimi(L, [ss(L[0]), ss(L[1], { yeniden: true })], { ci: true }).some(h => /CI kipinde/.test(h))
  && tamlikDenetimi([], []).length === 1 && tamlikDenetimi(L, [ss(L[0]), ss(L[1])], { ci: true }).length === 0);
const kc = (o) => kolSec({ ci: true, ...o });
T('G9 kol sayısı makine kapasitesine göre, en fazla 3: GitHub (4 CPU, 16 GB) → 3; 2 CPU → 1; 4 GB boş bellek → 1; büyük makine → 3; CI\'da -j 8 → 3',
  KOL_UST === 3 && kc({ cpu: 4, bosBellekGB: 15 }) === 3 && kc({ cpu: 2, bosBellekGB: 15 }) === 1 && kc({ cpu: 4, bosBellekGB: 4 }) === 1 && kc({ cpu: 64, bosBellekGB: 256 }) === 3
  && kc({ istenen: 8, cpu: 64, bosBellekGB: 256 }) === 3 && kc({ cpu: 1, bosBellekGB: 1 }) === 1);

fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${ok} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
