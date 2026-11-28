// IQ Basics — BULUT 2 · MAĞAZAYA ÖZEL SATIŞ NUMARASI (saf mantık; functions/islemUygula ve testlerin bellek sunucusu aynı kodu kullanır).
// Teknik kimlik (satış id) cihazda üretilir ve DEĞİŞMEZ. Görünen numara (no) ayrı alandır ve YALNIZ güvenilir sunucuda, satışın sunucuda
// kesinleştiği transaction içinde verilir: <mağaza öneki>-<yıl>-<sıra> (ör. M01-2026-000001; iade: M01-2026-I00001).
//  • Sayaç belgesi mağaza + yıl (+ iade) başınadır → iki mağaza birbirini beklemez; aynı mağazanın cihazları transaction ile sıralanır (çakışmaz).
//  • Yıl, sunucuda kesinleşme anında İstanbul saatiyle; sıra kesinleşme sırası (cihazdaki işlem anı değil).
//  • Tekrar gönderim: işlem zaten varsa transaction "zaten" döner, numara verilmez. Var olan numara korunur (cihaz eski kopyayla yazsa bile).
//  • İptal edilen satışın numarası boşa çıkar, başkasına verilmez (sayaç geri gitmez). Numarasız eski satışlara numara VERİLMEZ.
//  • Toplu ilk yükleme (eski kayıtlar) numaralanmaz.
import { parca, kararliJSON, ozetle } from './cekirdek.mjs';

export const SUNUCU_ALAN = ['no', 'noZaman'];   // istemcinin değil sunucunun yazdığı alanlar
export const yilAl = (t) => new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Istanbul', year: 'numeric' }).format(new Date(t));
export const sayacKimlik = (lok, yil, iade) => `${parca(lok || '-')}-${yil}${iade ? '-I' : ''}`;
export const ONEK_BELGE = '_onek';
const coz = (j) => { try { return JSON.parse(j); } catch (e) { return null; } };

// Hangi kayıt numara alacak / hangisinin numarası korunacak. once: { satislar: { id: önceki | null } }
export function numaraPlani(op, once, simdi) {
  const plan = []; if ((op.parcaSayisi || 1) > 1 || /ilk yükleme/.test(op.aciklama || '')) return plan;
  (op.kayitlar || []).forEach((x, i) => { if (x.L !== 'satislar' || !x.j) return; const r = coz(x.j); if (!r) return;
    const p = ((once && once.satislar) || {})[String(x.id)] || null;
    if (p) { if (p.no && (r.no !== p.no || r.noZaman !== p.noZaman)) plan.push({ i, koru: { no: p.no, noZaman: p.noZaman } }); return; }   // var olan satış: numarası korunur; numarasız eski satış numaralanmaz
    if (r.iptal) return;
    plan.push({ i, yeni: true, lok: r.lokId || '-', yil: yilAl(simdi), iade: r.tip === 'iade' }); });
  return plan; }
// Okunması gereken sayaç belgeleri (transaction'da yazmadan ÖNCE okunur)
export const sayacGerek = (plan) => [...new Set([ONEK_BELGE, ...plan.filter(p => p.yeni).map(p => sayacKimlik(p.lok, p.yil, p.iade))])];
// sayac: { kimlik: belge verisi | null } → op.kayitlar[i].j güncellenir; dönen: yazılacak sayaç belgeleri { kimlik: veri } ve verilen numaralar
export function numaraUygula(op, plan, sayac, simdi) {
  const yaz = {}, verilen = {}; if (!plan.length) return { yaz, verilen };
  const onek = JSON.parse(JSON.stringify(sayac[ONEK_BELGE] || { n: 0, m: {} })); onek.m = onek.m || {};
  for (const p of plan) { const x = op.kayitlar[p.i], r = coz(x.j);
    if (p.koru) { Object.assign(r, p.koru); x.j = kararliJSON(r); continue; }
    if (!onek.m[p.lok]) { onek.n = (+onek.n || 0) + 1; onek.m[p.lok] = 'M' + String(onek.n).padStart(2, '0'); yaz[ONEK_BELGE] = onek; }
    const id = sayacKimlik(p.lok, p.yil, p.iade), mevcut = yaz[id] || sayac[id] || { n: 0 }; const n = (+mevcut.n || 0) + 1;
    yaz[id] = { n, lok: p.lok, yil: p.yil, iade: !!p.iade };
    r.no = `${onek.m[p.lok]}-${p.yil}-${p.iade ? 'I' + String(n).padStart(5, '0') : String(n).padStart(6, '0')}`; r.noZaman = simdi;
    x.j = kararliJSON(r); verilen[String(x.id)] = r.no; }
  return { yaz, verilen };
}
// Kayıt sürüm özeti karşılaştırması için: sunucu alanları çıkarılmış kopya (cihaz numarayı görmeden düzeltme gönderebilir)
export function sunucuAlansiz(r) { if (!r || typeof r !== 'object') return r; const c = { ...r }; for (const a of SUNUCU_ALAN) delete c[a]; return c; }
// sunucudaki kaydın kabul edilen sürüm özetleri: olduğu gibi + sunucu alanları çıkarılmış (cihaz numarayı henüz görmemiş olabilir)
export function surumOzetleri(j) { const r = coz(j); return [ozetle(j), ...(r ? [ozetle(kararliJSON(r)), ozetle(kararliJSON(sunucuAlansiz(r)))] : [])]; }
