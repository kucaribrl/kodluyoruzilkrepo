// IQ Basics STAGING — CANLI KORUMA SARMALAYICISI. Staging testlerinin Firebase CLI ve REST çağrıları YALNIZ bunun üzerinden yapılır.
// Kullanım:
//   node test/staging/koruma.mjs fb <firebase argümanları...>        (--project <STAGING> zorunlu)
//   node test/staging/koruma.mjs rest <METHOD> <URL> [gövde.json]    (URL staging kimliğini içermeli)
//   node test/staging/koruma.mjs oku <METHOD> <URL> [gövde.json]     (yalnız aşağıdaki salt-okuma adresleri)
// Staging kimliği: IQ_STAGING_PROJE ortam değişkeni (varsayılan iq-basics-staging; "staging" ya da "test" içermeli). Canlı kimlik "iq-basics"
// herhangi bir argümanda / adreste / gövdede tam token olarak geçerse ÇALIŞTIRILMADAN reddedilir.
// Yetki: FIREBASE_TOKEN ortam değişkeni (Firebase CLI yenileme anahtarı). Anahtar YAZDIRILMAZ, dosyaya yazılmaz; depoda anahtar / parola YOKTUR.
// REST için anahtar kısa ömürlü erişim jetonuna çevrilir; Firebase CLI'ın herkese açık OAuth istemci kimliği kurulu firebase-tools paketinden okunur
// (önce bir kez: npx -y firebase-tools@15.37.0 --version).
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process';
const STG = (process.env.IQ_STAGING_PROJE || 'iq-basics-staging').trim();
const CANLI = 'iq-basics';
const LOG = path.join(os.tmpdir(), 'iq-staging-koruma.log');
const red = (m) => { fs.appendFileSync(LOG, new Date().toISOString() + ' RED ' + m + '\n'); console.error('GUARD REDDETTİ: ' + m); process.exit(97); };
if (!/^[a-z0-9-]{6,30}$/.test(STG) || STG === CANLI || !/(staging|test)/.test(STG)) red('staging kimliği geçersiz: ' + STG);
// "iq-basics" ardından harf/rakam/tire GELMEYEN her geçiş canlıdır (iq-basics.firebaseapp.com, projects/iq-basics/, --project=iq-basics ...)
const canliMi = (s) => /(^|[^a-z0-9-])iq-basics(?![a-z0-9-])/i.test(String(s)) || /(^|[^a-z0-9-])iq-basics$/i.test(String(s));
const [mod, ...a] = process.argv.slice(2);
for (const x of a) if (canliMi(x)) red('canlı proje referansı: ' + x);

if (mod === 'fb') {
  // her --project / -P değeri STAGING olmalı; en az bir kez bulunmalı
  let say = 0;
  for (let i = 0; i < a.length; i++) {
    let v = null;
    if (a[i] === '--project' || a[i] === '-P') v = a[i + 1];
    else if (a[i].startsWith('--project=')) v = a[i].slice(10);
    else if (/^-P./.test(a[i])) v = a[i].slice(2);
    if (v !== null) { if (v !== STG) red('--project değeri staging değil: ' + v); say++; }
  }
  if (!say) red('--project ' + STG + ' yok');
  // çalışma klasöründeki .firebaserc / firebase.json canlıyı göstermemeli
  for (const f of ['.firebaserc', 'firebase.json']) if (fs.existsSync(f) && canliMi(fs.readFileSync(f, 'utf8'))) red(f + ' canlı projeyi gösteriyor');
  fs.appendFileSync(LOG, new Date().toISOString() + ' FB ' + a.join(' ') + ' (cwd ' + process.cwd() + ')\n');
  const r = spawnSync('npx', ['-y', 'firebase-tools@15.37.0', ...a, '--non-interactive'], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
} else if (mod === 'rest' || mod === 'oku') {
  const [method, url, govdeDosya] = a;
  if (!/^https:\/\//.test(url || '')) red('URL yok');
  if (mod === 'rest' && !url.includes(STG)) red('URL staging kimliğini içermiyor: ' + url);
  if (mod === 'oku') { // SALT OKUMA: yalnız bu adresler; canlı kimlik yukarıda zaten reddedildi
    const P = '(' + STG + ')';
    const IZIN = [['GET', '^https://openidconnect\\.googleapis\\.com/v1/userinfo$'],
      ['GET', '^https://cloudresourcemanager\\.googleapis\\.com/v1/projects(\\?[a-zA-Z0-9=&._-]*)?$'],
      ['GET', '^https://cloudresourcemanager\\.googleapis\\.com/v1/projects/' + P + '$'],
      ['POST', '^https://cloudresourcemanager\\.googleapis\\.com/v1/projects/' + P + ':getIamPolicy$'],
      ['GET', '^https://firebase\\.googleapis\\.com/v1beta1/projects/' + P + '(/webApps|/androidApps|/iosApps)?$'],
      ['GET', '^https://cloudbilling\\.googleapis\\.com/v1/projects/' + P + '/billingInfo$']];
    if (!IZIN.some(([m, r]) => m === method && new RegExp(r).test(url))) red('salt-okuma listesinde değil: ' + method + ' ' + url);
    if (govdeDosya && fs.readFileSync(govdeDosya, 'utf8').trim() !== '{}') red('salt-okumada gövde yalnız {} olabilir'); }
  let govde;
  if (govdeDosya) { govde = fs.readFileSync(govdeDosya, 'utf8'); if (canliMi(govde)) red('gövde canlı proje referansı içeriyor'); }
  // erişim jetonu: FIREBASE_TOKEN (yenileme jetonu) → kısa ömürlü erişim jetonu; hiçbir yere yazılmaz
  const npx = path.join(os.homedir(), '.npm/_npx'); const api = (fs.existsSync(npx) ? fs.readdirSync(npx) : []).map(d => path.join(npx, d, 'node_modules/firebase-tools/lib/api.js')).find(f => fs.existsSync(f));
  if (!api) red('firebase-tools bulunamadı — önce: npx -y firebase-tools@15.37.0 --version'); if (!process.env.FIREBASE_TOKEN) red('FIREBASE_TOKEN ortam değişkeni yok');
  const src = fs.readFileSync(api, 'utf8');
  const cid = src.match(/"FIREBASE_CLIENT_ID",\s*"([^"]+)"/)[1], cs = src.match(/"FIREBASE_CLIENT_SECRET",\s*"([^"]+)"/)[1];
  const tr = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: process.env.FIREBASE_TOKEN || '', client_id: cid, client_secret: cs }) });
  const tj = await tr.json(); if (!tj.access_token) red('erişim jetonu alınamadı: ' + (tj.error || tr.status));
  fs.appendFileSync(LOG, new Date().toISOString() + ' REST ' + method + ' ' + url + '\n');
  const r = await fetch(url, { method, headers: { authorization: 'Bearer ' + tj.access_token, 'content-type': 'application/json' }, body: govde });
  const t = await r.text(); process.stdout.write('HTTP ' + r.status + '\n' + t + '\n', () => process.exit(r.ok ? 0 : 1));
} else red('bilinmeyen mod: ' + mod);
