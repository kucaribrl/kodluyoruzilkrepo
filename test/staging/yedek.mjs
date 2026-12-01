// IQ Basics STAGING Firestore tam yedek / karşılaştırma / geri yükleme. Bütün çağrılar koruma.mjs rest üzerinden (URL'de staging kimliği zorunlu, canlı RED).
// Yedek dosyası işletme verisi içerir — depoya KONMAZ (geçici klasörde tutun).
// node yedek.mjs al <dosya>            → bütün belgeleri (iç içe alt koleksiyonlar dahil) dosyaya yazar
// node yedek.mjs karsilastir <dosya>   → şimdiki durum ile yedek arasındaki farkı yazar (eklenen / silinen / değişen belge)
// node yedek.mjs geriyukle <dosya>     → yedekte olmayan belgeleri SİLER, yedekteki her belgeyi aynen yazar; sonra karşılaştırır
import { spawnSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import crypto from 'crypto';
import { fileURLToPath } from 'url';
const KORUMA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'koruma.mjs'); const G = os.tmpdir();
const KOK = 'projects/' + (process.env.IQ_STAGING_PROJE || 'iq-basics-staging') + '/databases/(default)/documents', API = 'https://firestore.googleapis.com/v1/';
const rest = (m, url, govde) => { let f; if (govde) { f = path.join(G, 'govde-' + crypto.randomUUID() + '.json'); fs.writeFileSync(f, JSON.stringify(govde)); }
  const r = spawnSync('node', [KORUMA, 'rest', m, url, ...(f ? [f] : [])], { encoding: 'utf8', maxBuffer: 256 << 20 }); if (f) fs.rmSync(f);
  const i = r.stdout.indexOf('\n'), ilk = r.stdout.slice(0, i); if (ilk !== 'HTTP 200') throw new Error('REST ' + m + ' ' + url + ' → ' + (r.stdout + r.stderr).slice(0, 400));
  const g = r.stdout.slice(i + 1).trim(); return g ? JSON.parse(g) : {}; };
function koleksiyonlar(ust) { const out = []; let tok = ''; for (;;) { const j = rest('POST', API + ust + ':listCollectionIds', { pageSize: 300, ...(tok ? { pageToken: tok } : {}) }); out.push(...(j.collectionIds || [])); if (!j.nextPageToken) return out; tok = j.nextPageToken; } }
function belgeler(kol) { const out = []; let tok = ''; for (;;) { const j = rest('GET', API + kol + '?pageSize=100&showMissing=true' + (tok ? '&pageToken=' + encodeURIComponent(tok) : '')); out.push(...(j.documents || [])); if (!j.nextPageToken) return out; tok = j.nextPageToken; } }
function hepsi() { const sonuc = {}; const yigin = [KOK];
  while (yigin.length) { const ust = yigin.pop();
    for (const k of koleksiyonlar(ust)) for (const d of belgeler(ust + '/' + k)) { if (d.fields !== undefined || d.createTime) sonuc[d.name] = d.fields || {}; yigin.push(d.name); } }
  return sonuc; }
const kanon = (v) => Array.isArray(v) ? '[' + v.map(kanon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + kanon(v[k])).join(',') + '}' : JSON.stringify(v);
const kisa = (n) => n.replace(KOK + '/', '');
function fark(a, b) { const eklenen = Object.keys(b).filter(k => !(k in a)), silinen = Object.keys(a).filter(k => !(k in b)), degisen = Object.keys(a).filter(k => k in b && kanon(a[k]) !== kanon(b[k]));
  return { eklenen: eklenen.map(kisa), silinen: silinen.map(kisa), degisen: degisen.map(kisa) }; }
const [adim, dosya] = process.argv.slice(2);
if (adim === 'al') { const h = hepsi(); fs.writeFileSync(dosya, JSON.stringify(h)); const say = {}; for (const k of Object.keys(h)) { const p = kisa(k).split('/'); const kol = p.slice(0, -1).filter((_, i) => i % 2 === 0).join('/'); say[kol] = (say[kol] || 0) + 1; }
  console.log('yedek: ' + Object.keys(h).length + ' belge → ' + dosya); console.log(JSON.stringify(say)); }
else if (adim === 'karsilastir') { const f = fark(JSON.parse(fs.readFileSync(dosya, 'utf8')), hepsi()); console.log(JSON.stringify({ eklenen: f.eklenen.length, silinen: f.silinen.length, degisen: f.degisen.length }));
  for (const t of ['eklenen', 'silinen', 'degisen']) if (f[t].length) console.log(t + ': ' + f[t].slice(0, 40).join(', ') + (f[t].length > 40 ? ' …' : '')); process.exit(f.eklenen.length + f.silinen.length + f.degisen.length ? 1 : 0); }
else if (adim === 'geriyukle') { const y = JSON.parse(fs.readFileSync(dosya, 'utf8')), s = hepsi();
  const yaz = [...Object.keys(s).filter(k => !(k in y)).map(k => ({ delete: k })), ...Object.entries(y).filter(([k, v]) => kanon(s[k]) !== kanon(v)).map(([k, v]) => ({ update: { name: k, fields: v } }))];
  for (let i = 0; i < yaz.length; i += 400) rest('POST', API + KOK + ':commit', { writes: yaz.slice(i, i + 400) });
  console.log('geri yükleme: ' + yaz.filter(w => w.delete).length + ' silme, ' + yaz.filter(w => w.update).length + ' yazma');
  const f = fark(y, hepsi()); console.log('sonra fark: ' + JSON.stringify({ eklenen: f.eklenen.length, silinen: f.silinen.length, degisen: f.degisen.length })); process.exit(f.eklenen.length + f.silinen.length + f.degisen.length ? 1 : 0); }
else { console.log('al | karsilastir | geriyukle <dosya>'); process.exit(1); }
