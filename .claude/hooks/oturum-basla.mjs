#!/usr/bin/env node
/* oturum-basla — Claude Code SessionStart hook'u: oturumun başında kısa durum özeti.
 * YALNIZ OKUR ve BİLDİRİR: dal değiştirmez, bağımlılık yüklemez / bağlamaz, ağa çıkmaz, dosya yazmaz.
 * Kontroller: gerçek dal ve HEAD (git) · docs/DURUM.md'deki çalışma dalı ve sürümle karşılaştırma ·
 * APP_SURUM (index.html) = CACHE (sw.js) · test bağımlılığı (playwright) · çalışma alanı temiz mi.
 * Hiçbir koşulda oturumu engellemez (her zaman çıkış 0). Çıktısı oturumun bağlamına eklenir: kısa tutulur. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const ROOT = process.env.CLAUDE_PROJECT_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const git = (...a) => { try { return execFileSync('git', a, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'], timeout: 4000 }).toString().trim(); } catch { return null; } };
/* testler playwright'ı ESM `import` ile yükler: NODE_PATH'e bakılmaz, yalnız kökten yukarı doğru node_modules aranır — aynısı */
export function playwrightBul(kok) { for (let d = path.resolve(kok); ; d = path.dirname(d)) { const p = path.join(d, 'node_modules', 'playwright', 'package.json'); if (fs.existsSync(p)) return p; if (path.dirname(d) === d) return null; } }
const oku = (f) => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch { return null; } };

export function ozet() {
  const s = [], uyari = [];
  const dal = git('branch', '--show-current'), head = git('log', '-1', '--format=%h %s'), kirli = git('status', '--porcelain');
  const iz = git('rev-list', '--left-right', '--count', '@{upstream}...HEAD');
  const DURUM = oku('docs/DURUM.md') || '';
  const durumDal = (DURUM.match(/Çalışma dalı:\s*`([^`]+)`/) || [])[1], durumSurum = (DURUM.match(/Sürüm:\s*`([^`]+)`/) || [])[1];
  const APP = ((oku('index.html') || '').match(/const APP_SURUM = '([^']+)'/) || [])[1], CACHE = ((oku('sw.js') || '').match(/const CACHE = '([^']+)'/) || [])[1];
  const no = (x) => (String(x || '').match(/(\d+)$/) || [])[1];
  s.push(`Dal: ${dal || '(ayrık HEAD / okunamadı)'} · HEAD: ${head || '?'}`);
  if (iz) { const [geri, ileri] = iz.split(/\s+/).map(Number); s.push(`Uzak dala göre (son fetch'e göre): ${ileri} commit ileride, ${geri} geride`); }
  s.push(`Çalışma alanı: ${kirli === null ? '?' : kirli ? kirli.split('\n').length + ' değişmiş / izlenmeyen dosya' : 'temiz'}`);
  if (!DURUM) uyari.push('docs/DURUM.md yok — oturum durumu bilinmiyor');
  else if (durumDal === 'main' && dal !== 'main') {
    /* Tek dal düzeni: oturum dalı main'den açılır; main'in gerisindeyse ESKİ kodla çalışılıyor demektir (son fetch'e göre). */
    const geri = git('rev-list', '--count', 'HEAD..origin/main');
    if (geri && Number(geri) > 0) uyari.push(`ŞU ANKİ DAL (${dal || '?'}) main'in ${geri} commit GERİSİNDE — eski kodla çalışıyorsun. Önce main'i al (git fetch origin main && git merge origin/main), sonra işe başla.`);
  }
  else if (durumDal && dal !== durumDal) uyari.push(`ŞU ANKİ DAL (${dal || '?'}) docs/DURUM.md'deki çalışma dalı DEĞİL (${durumDal}). Dalı kendiliğinden değiştirme; görevin hangi dalda yapılacağını kullanıcıya sor / görev talimatına bak.`);
  s.push(`Sürüm: APP_SURUM ${APP || '?'} · CACHE ${CACHE || '?'}${durumSurum ? ' · DURUM.md ' + durumSurum : ''}`);
  if (!APP || !CACHE || no(APP) !== no(CACHE)) uyari.push('APP_SURUM ve CACHE numarası aynı değil');
  if (durumSurum && APP && durumSurum !== APP) uyari.push('docs/DURUM.md sürümü index.html ile aynı değil (DURUM.md eski olabilir)');
  let pw = null; try { const p = playwrightBul(ROOT); if (p) pw = JSON.parse(fs.readFileSync(p, 'utf8')).version; } catch {}
  if (pw) s.push(`Test bağımlılığı: playwright ${pw} hazır`);
  else { const g = path.join(path.dirname(process.execPath), '..', 'lib', 'node_modules', 'playwright');
    uyari.push(`Test bağımlılığı EKSİK: node_modules/playwright yok — YÜKLENMEDİ.${fs.existsSync(g) ? ' Genel kurulum var; bağlamak için (kullanıcı onayıyla): mkdir -p node_modules && ln -s ' + g + ' node_modules/playwright' : ' Genel kurulum da bulunamadı.'}`); }
  return { satirlar: s, uyarilar: uyari };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { const { satirlar, uyarilar } = ozet();
    console.log(['[oturum-basla] ' + satirlar.join('\n'), ...uyarilar.map(u => '⚠️ ' + u), 'Kısa not (bekleyen işler): docs/DURUM.md · çalışma düzeni: CLAUDE.md'].join('\n'));
  } catch (e) { console.log('[oturum-basla] özet çıkarılamadı: ' + (e && e.message || e)); }
  process.exit(0);
}
