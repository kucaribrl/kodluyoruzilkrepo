// Test 64 — FIRESTORE DİZİN DOSYASI (firestore.v2.indexes.json) — statik denetim; ağa / Firebase'e / tarayıcıya ÇIKMAZ.
// Neden: Firestore, tek alanlı dizinin AYNISI olan bileşik dizini ("alan ASC + __name__ ASC") HTTP 400 "this index is not necessary,
// configure using single field index controls" ile reddeder ve `firebase deploy --only firestore:indexes` YARIDA KALIR (staging kurulumunda
// yaşandı: ozet (t, __name__) ve k_cariler (q_tip, __name__)). Her dizin girdisi örtük olarak son alanın yönünde __name__ ile biter; tek alanlı
// otomatik dizin = (alan, __name__ aynı yön). Emülatör dizinleri HİÇ uygulamaz; bu yüzden dosya burada denetlenir.
// D1 dosya geçerli · D2 gereksiz (tek alanlıya eşdeğer) dizin yok · D3 kopya yok · D4 koddaki sorguların gerektirdiği bileşik dizinler var ve
// kaynak sorgular kodda hâlâ duruyor (pazarOlay magaza + guncel azalan dahil) · D5 bu alanlar fieldOverrides ile tek alanlı dizinden çıkarılmamış (kaldırılan iki dizinin yerini o tutar) · D6 pazarAnaliz yedek okuması sırasız (dizin zorunlu).
// IQ_DIZIN_DOSYA=<yol> ile başka bir dosya denetlenebilir (ör. eski sürümün reddedildiğini görmek için).
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOSYA = process.env.IQ_DIZIN_DOSYA ? path.resolve(process.env.IQ_DIZIN_DOSYA) : path.join(ROOT, 'firestore.v2.indexes.json');
const oku = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

let d = null; try { d = JSON.parse(fs.readFileSync(DOSYA, 'utf8')); } catch (e) { /* aşağıda FAIL */ }
const dizinler = (d && Array.isArray(d.indexes)) ? d.indexes : [];
T('D1 dosya geçerli JSON; her dizinde collectionGroup, queryScope ve en az 2 alan (alan + yön)', !!d && dizinler.length > 0 && dizinler.every(i => i.collectionGroup && i.queryScope
  && Array.isArray(i.fields) && i.fields.length >= 2 && i.fields.every(f => f.fieldPath && (f.order === 'ASCENDING' || f.order === 'DESCENDING' || f.arrayConfig))), dizinler.length);

/* son alanla aynı yöndeki sondaki __name__ örtüktür; atılınca tek alan kalıyorsa dizin tek alanlı otomatik dizinin aynısıdır */
const yalin = (i) => { const f = i.fields.slice(); const s = f[f.length - 1];
  if (f.length >= 2 && s.fieldPath === '__name__' && s.order === (f[f.length - 2].order || 'ASCENDING')) f.pop(); return f; };
const imza = (i) => i.collectionGroup + '|' + i.queryScope + '|' + yalin(i).map(f => f.fieldPath + ':' + (f.order || JSON.stringify(f.arrayConfig))).join(',');
const gereksiz = dizinler.filter(i => yalin(i).length < 2).map(i => i.collectionGroup + ' (' + i.fields.map(f => f.fieldPath + ' ' + (f.order || f.arrayConfig)).join(', ') + ')');
T('D2 Firestore\'un "gereksiz" diye REDDETTİĞİ dizin yok (alan + __name__ aynı yön = tek alanlı otomatik dizin; deploy yarıda kalır)', gereksiz.length === 0, gereksiz);
const imzalar = dizinler.map(imza);
T('D3 aynı dizin iki kez yok (örtük __name__ hesaba katılarak)', new Set(imzalar).size === imzalar.length, imzalar);

const adaptor = oku('js/bulut2/firestore-adaptor.mjs'), cekirdek = oku('js/bulut2/cekirdek.mjs'), fn = oku('functions/index.js'), html = oku('index.html');
const GEREKLI = [
  { ad: 'ozet (t ASC, z ASC) — dinleyici: t in + z >', g: 'ozet', f: [['t', 'ASCENDING'], ['z', 'ASCENDING']],
    kaynak: /collection\('ozet'\)\.where\('t', 'in'/.test(adaptor) && /where\('z', '>'/.test(adaptor) },
  { ad: 'k_cariler (q_tip ASC, z ASC) — fasontakip dinleyicisi: q_tip == + z >', g: 'k_cariler', f: [['q_tip', 'ASCENDING'], ['z', 'ASCENDING']],
    kaynak: /cariler: \['q_tip', '==', 'fason'\]/.test(cekirdek) && /where\('z', '>'/.test(adaptor) },
  { ad: 'k_satislar (q_mid ASC, q_tarih DESC) — musteriYansit', g: 'k_satislar', f: [['q_mid', 'ASCENDING'], ['q_tarih', 'DESCENDING']],
    kaynak: /collection\('k_satislar'\)\.where\('q_mid', '==', idv\)\.orderBy\('q_tarih', 'desc'\)/.test(fn) },
  { ad: 'k_musSiparis (q_mid ASC, q_tarih DESC) — musteriYansit', g: 'k_musSiparis', f: [['q_mid', 'ASCENDING'], ['q_tarih', 'DESCENDING']],
    kaynak: /collection\('k_musSiparis'\)\.where\('q_mid', '==', idv\)\.orderBy\('q_tarih', 'desc'\)/.test(fn) },
  /* pazar analitiği (yalnız yönetici okur): dizin yoksa .catch sırasız limit(500) okumaya düşer → 500'den fazla oturumda en YENİLER yerine
     belge adına göre ilk 500 gelir. guncel = Date.now() (sayı), magaza = MAGAZA_ID (metin). */
  { ad: 'pazarOlay (magaza ASC, guncel DESC) — pazarAnaliz: magaza == + guncel azalan + limit(500)', g: 'pazarOlay', f: [['magaza', 'ASCENDING'], ['guncel', 'DESCENDING']],
    kaynak: /collection\('pazarOlay'\)\.where\('magaza','==',MAGAZA_ID\)\.orderBy\('guncel','desc'\)\.limit\(500\)/.test(html) }];
for (const r of GEREKLI) {
  const var_ = dizinler.some(i => i.collectionGroup === r.g && i.queryScope === 'COLLECTION' && JSON.stringify(yalin(i).map(f => [f.fieldPath, f.order])) === JSON.stringify(r.f));
  T('D4 gerekli bileşik dizin: ' + r.ad + ' (dosyada var; kaynak sorgu kodda duruyor)', var_ && r.kaynak, { dizin: var_, kaynakSorgu: r.kaynak }); }

/* kaldırılan (t, __name__) ve (q_tip, __name__) sorgularını (in / == + orderBy(documentId) + sayfalama) tek alanlı otomatik dizin karşılar —
   alan fieldOverrides ile dizinden çıkarılırsa o sorgular "requires an index" ile düşer */
const muaf = ((d && d.fieldOverrides) || []).filter(o => ['ozet', 'k_cariler', 'k_satislar', 'k_musSiparis', 'pazarOlay'].includes(o.collectionGroup) && ['t', 'q_tip', 'z', 'q_mid', 'q_tarih', 'magaza', 'guncel'].includes(o.fieldPath))
  .map(o => o.collectionGroup + '.' + o.fieldPath);
T('D5 t / q_tip / z / q_mid / q_tarih tek alanlı dizinden çıkarılmamış (fieldOverrides) — sayfalı okuma (in / == + orderBy(__name__)) bunlarla çalışır', muaf.length === 0, muaf);
T('D5 sayfalı okuma kodu hâlâ orderBy(documentId) ARTAN kullanıyor (azalan kullanılırsa bu denetim yeniden düşünülmeli)', /orderBy\(FieldPath \? FieldPath\.documentId\(\) : '__name__'\)\.limit\(sayfa\)/.test(adaptor));

/* yedek okuma sırasızdır: sıralı sonuç yalnız dizinle gelir. Yedek kalkar ya da sıralı olursa bu denetim (ve staging doğrulaması) yeniden düşünülmeli. */
T('D6 pazarAnaliz dizin hatasında SIRASIZ okumaya düşer (bu yüzden pazarOlay dizini zorunlu; staging\'de 500+ kayıtla doğrulandı)',
  /\.limit\(500\)\.get\(\)\.catch\(\(\)=>_fb\.collection\('pazarOlay'\)\.where\('magaza','==',MAGAZA_ID\)\.limit\(500\)\.get\(\)\)/.test(html));

console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
