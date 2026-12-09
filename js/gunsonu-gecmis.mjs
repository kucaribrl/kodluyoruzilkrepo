/* IQ Basics — v202 GÜN SONU GEÇMİŞİ (saf mantık + Firestore işlemleri).
   Güvenilir kayıt sunucudadır: isletme/{iid}/gunSonuGuncel/{gün_mağaza} (güncel hal) + gunSonuGecmis/{gün_mağaza~sıra} (yalnız eklenebilir sürümler).
   İkisi TEK işlemde (transaction) yazılır; firestore.v2.rules (v202 bloğu) kimliği, sunucu zamanını, sırayı, zinciri, değişmez alanları (beklenen /
   kur / kur zamanı) ve farkı yeniden doğrular. Bu dosya kuralların yerine geçmez: yalnız aynı kuralı önceden uygular ki kullanıcı reddi baştan görsün.
   Gün = İstanbul (UTC+3, yaz saati yok) gece yarısının milisaniyesi. Stok / cari / kasa / satış / çek verisine DOKUNMAZ. */
export const MOTOR_SURUM = 1;
export const IST_OFS = 10800000, GUN_MS = 86400000;
export const KANALLAR = ['nakitTL', 'nakitUSD', 'nakitEUR', 'pos', 'havale', 'cek'];
const DOVIZ = { nakitUSD: 'USD', nakitEUR: 'EUR' };

/* --- gün (İstanbul) --- */
export function istGun0(t) { t = +t; return t - (((t + IST_OFS) % GUN_MS) + GUN_MS) % GUN_MS; }
export function istGunMu(g) { return Number.isSafeInteger(g) && g > 0 && (g + IST_OFS) % GUN_MS === 0; }
export function anahtar(gun, lok) { return String(gun) + '_' + lok; }
export function lokGecerli(l) { return typeof l === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(l); }

/* --- değerler --- */
export function sayimTemiz(o) { const r = {}; if (!o || typeof o !== 'object') return r;
  for (const k of KANALLAR) if (k in o && o[k] != null && o[k] !== '' && Number.isFinite(+o[k])) r[k] = +o[k]; return r; }
export function kurGecerli(k) { return !!k && typeof k === 'object' && Number.isFinite(k.USD) && Number.isFinite(k.EUR) && k.USD > 0 && k.EUR > 0; }
export function kurZamanGecerli(k) { return !!k && typeof k === 'object' && Number.isFinite(k.USD) && Number.isFinite(k.EUR); }
/* toplam fark (TL): sayılan − beklenen; döviz kanalı kayıtlı kurla çevrilir. Kur saklanmamışsa ve döviz sayılmışsa fark HESAPLANAMAZ → null
   (kur uydurulmaz). Kural aynısını ±0,011 toleransla yeniden hesaplar. */
export function farkHesap(sayim, beklenen, kur) { let t = 0; const b = beklenen || {};
  for (const k of Object.keys(sayim || {})) { let d = (+sayim[k] || 0) - (+b[k] || 0);
    if (DOVIZ[k]) { if (!kurGecerli(kur)) return null; d *= kur[DOVIZ[k]]; } t += d; }
  return +t.toFixed(2); }
/* anlamlı gerekçe (kuralla aynı): baştaki / sondaki boşluk hariç en az 10 karakter, en az bir harf, en az iki kelime, en çok 500 karakter */
export function gerekceGecerli(g) { if (typeof g !== 'string' || g.length > 500) return false; const t = g.trim();
  return t.length >= 10 && /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(t) && /^\S+\s+\S/.test(t); }
export function gerekceHatasi(g) { if (gerekceGecerli(g)) return ''; const t = String(g || '').trim();
  if (!t) return 'Gerekçe zorunlu'; if (String(g).length > 500) return 'Gerekçe en çok 500 karakter olabilir';
  if (t.length < 10) return 'Gerekçe en az 10 karakter olmalı'; return 'Gerekçe anlamlı olmalı (en az iki kelime, harf içermeli)'; }
export function esit(a, b) { if (a === b) return true; if (typeof a === 'number' && typeof b === 'number') return a === b;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return a == null && b == null;
  const ka = Object.keys(a).filter(k => a[k] !== undefined).sort(), kb = Object.keys(b).filter(k => b[k] !== undefined).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && esit(a[k], b[k])); }
const ms = z => z && typeof z.toMillis === 'function' ? z.toMillis() : (typeof z === 'number' ? z : null);

/* v202 öncesi (doğrulanmamış) yerel kopyadan geçiş sürümünün değerleri: hiçbir değer UYDURULMAZ — kur / kur zamanı / tarih yoksa null kalır.
   Eski kayıttaki fark, tarih ve sayılan nakit "eskiKayit" içinde olduğu gibi saklanır. */
export function gecisHazirla(rec) {
  if (!rec || !istGunMu(rec.gun)) return { hata: 'Bu eski kaydın günü İstanbul gününe denk gelmiyor; sunucuya taşınamaz.' };
  const sayim = sayimTemiz(rec.sayim || (rec.sayilanNakit != null ? { nakitTL: rec.sayilanNakit } : {}));
  if (!Object.keys(sayim).length) return { hata: 'Bu eski kayıtta sayım saklanmamış; düzeltilemez.' };
  const beklenen = sayimTemiz(rec.beklenen || (rec.beklenenNakit != null ? { nakitTL: rec.beklenenNakit } : {}));
  const kur = kurGecerli(rec.kur) ? { USD: rec.kur.USD, EUR: rec.kur.EUR } : null;
  const kurZaman = kur && kurZamanGecerli(rec.kurZaman) ? { USD: rec.kurZaman.USD, EUR: rec.kurZaman.EUR } : null;
  const n = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return { sayim, beklenen, kur, kurZaman, eskiKayit: { tarih: n(rec.tarih), fark: n(rec.fark), sayilanNakit: n(rec.sayilanNakit) } };
}

/* zincir denetimi (istemci tarafı ikinci göz): sıra 0..n kesintisiz, her sürümün "eski" değeri bir öncekinin "yeni" değeri,
   değişmez alanlar ilk sürümle aynı, güncel kayıt son sürümle aynı. Kural bunları zaten zorlar; bu, kural dışı (konsol) müdahaleyi yakalar. */
export function zincirDenetle(bas, gecmis) {
  const s = []; const g = (gecmis || []).slice().sort((a, b) => a.rev - b.rev);
  if (!bas) { if (g.length) s.push('güncel kayıt yok ama geçmiş var'); return { ok: !s.length, sorunlar: s }; }
  g.forEach((v, i) => { if (v.rev !== i) s.push('sıra ' + i + ' eksik');
    if (v.id && v.id !== bas.anahtar + '~' + v.rev) s.push('sürüm ' + v.rev + ' kimliği tutmuyor');
    if (i === 0 ? v.eski != null : !esit(v.eski, g[i - 1].yeni)) s.push('sürüm ' + v.rev + ' önceki değerle zincirlenmiyor');
    if (!esit(v.beklenen, g[0].beklenen) || !esit(v.kur, g[0].kur) || !esit(v.kurZaman, g[0].kurZaman)) s.push('sürüm ' + v.rev + ' beklenen / kur değişmiş'); });
  const son = g[g.length - 1];
  if (!son || son.rev !== bas.rev || bas.son !== bas.anahtar + '~' + bas.rev || !esit(son.yeni && son.yeni.sayim, bas.sayim) || !esit(son.yeni && son.yeni.fark, bas.fark))
    s.push('güncel kayıt son sürümle aynı değil');
  return { ok: !s.length, sorunlar: s };
}

/* --- Firestore (compat SDK) --- ctx: {fs, FV (firebase.firestore.FieldValue), iid, uid, mail, uyg} */
function hata(kod, mesaj, ek) { const e = new Error(mesaj || kod); e.kod = kod; if (ek) Object.assign(e, ek); return e; }
export function hataTuru(e) { if (e && e.kod) return e.kod; const c = e && e.code ? String(e.code).replace(/^firestore\//, '') : '';
  if (c === 'permission-denied' || c === 'unauthenticated') return 'izin';
  if (c === 'unavailable' || c === 'deadline-exceeded' || c === 'failed-precondition' || /offline/i.test(String(e && e.message))) return 'baglanti';
  if (c === 'aborted') return 'cakisma'; return 'bilinmeyen'; }
function belgeCevir(d) { const v = d.data(); return { ...v, id: d.id, z: ms(v.z) }; }
function refler(ctx, a) { const isl = ctx.fs.collection('isletme').doc(ctx.iid);
  return { isl, bas: isl.collection('gunSonuGuncel').doc(a), gecmis: isl.collection('gunSonuGecmis') }; }
function sureli(p, sn) { let t; return Promise.race([p, new Promise((_, r) => { t = setTimeout(() => r(hata('zaman', 'sunucu yanıt vermedi')), sn * 1000); })]).finally(() => clearTimeout(t)); }

/* ist: {gun, lok, tur ('ilk' | 'gec' | 'gecis' | 'degisiklik'), sayim, gerekce, beklenen, kur, kurZaman, eskiKayit, onceRev (yeni kayıt: null)}
   Değişiklikte beklenen / kur / kur zamanı / doğrulama SUNUCUDAKİ güncel kayıttan alınır (istemcinin gönderdiği yok sayılır).
   Güncel kayıt beklenen sırada değilse 'cakisma' hatası (bas = sunucudaki güncel kayıt) — sessizce üzerine YAZILMAZ. */
export async function bulutYaz(ctx, ist, o = {}) {
  const sayim = sayimTemiz(ist.sayim); if (!Object.keys(sayim).length) throw hata('gecersiz', 'sayım boş');
  if (!istGunMu(ist.gun) || !lokGecerli(ist.lok)) throw hata('gecersiz', 'gün / mağaza geçersiz');
  const a = anahtar(ist.gun, ist.lok), R = refler(ctx, a), kulRef = ctx.fs.collection('kullanicilar').doc(ctx.uid);
  const is = ctx.fs.runTransaction(async tx => {
    const bs = await tx.get(R.bas), ks = await tx.get(kulRef);
    const bas = bs.exists ? bs.data() : null, kd = ks.exists ? ks.data() : null;
    const kulAd = kd && 'ad' in kd ? kd.ad : '';
    if (ist.onceRev == null ? !!bas : (!bas || bas.rev !== ist.onceRev)) throw hata('cakisma', 'kayıt başka bir cihazda değişti', { bas: bas ? { ...bas, z: ms(bas.z) } : null });
    let rev, tur, eski = null, beklenen, kur, kurZaman, dogrulanmis, gerekce = null, eskiKayit = null;
    if (!bas) { rev = 0; tur = ist.tur; beklenen = sayimTemiz(ist.beklenen); kur = ist.kur || null; kurZaman = ist.kurZaman || null; dogrulanmis = tur !== 'gecis';
      if (tur === 'gec') gerekce = ist.gerekce; if (tur === 'gecis') eskiKayit = ist.eskiKayit;
      if (!['ilk', 'gec', 'gecis'].includes(tur)) throw hata('gecersiz', 'ilk sürüm türü geçersiz'); }
    else { rev = bas.rev + 1; tur = 'degisiklik'; eski = { sayim: bas.sayim, fark: bas.fark }; beklenen = bas.beklenen; kur = bas.kur; kurZaman = bas.kurZaman; dogrulanmis = bas.dogrulanmis; gerekce = ist.gerekce;
      if (esit(sayim, bas.sayim)) throw hata('degismedi', 'sayım değişmedi'); }
    if ((tur === 'gec' || tur === 'degisiklik') && !gerekceGecerli(gerekce)) throw hata('gerekce', gerekceHatasi(gerekce));
    const fark = farkHesap(sayim, beklenen, kur), id = a + '~' + rev, z = ctx.FV.serverTimestamp();
    tx.set(R.gecmis.doc(id), { anahtar: a, gun: ist.gun, lok: ist.lok, rev, tur, gerekce: gerekce == null ? null : gerekce, eski, yeni: { sayim, fark }, beklenen, kur, kurZaman,
      dogrulanmis, eskiKayit, kul: ctx.uid, kulAd, kulMail: ctx.mail || '', z, uyg: ctx.uyg });
    tx.set(R.bas, { anahtar: a, gun: ist.gun, lok: ist.lok, rev, son: id, tur, sayim, fark, beklenen, kur, kurZaman, dogrulanmis, kul: ctx.uid, z });
    return { id, rev };
  });
  await sureli(is, o.sureSn || 20);
  const bs = await sureli(R.bas.get({ source: 'server' }), o.sureSn || 20);
  return { bas: belgeCevir(bs) };
}
/* bir günün güncel kaydı + bütün geçmişi (sunucudan; çevrimdışıysa hata) + zincir denetimi */
export async function gecmisOku(ctx, a, o = {}) { const R = refler(ctx, a);
  const [bs, qs] = await sureli(Promise.all([R.bas.get({ source: 'server' }), R.gecmis.where('anahtar', '==', a).get({ source: 'server' })]), o.sureSn || 20);
  const bas = bs.exists ? belgeCevir(bs) : null, gecmis = qs.docs.map(belgeCevir).sort((x, y) => x.rev - y.rev);
  return { bas, gecmis, zincir: zincirDenetle(bas, gecmis) }; }
/* son günlerin güncel kayıtları (liste ve donuk gösterim için) */
export async function basliklarOku(ctx, sonGun, o = {}) { const R = refler(ctx, '_');
  const qs = await sureli(R.isl.collection('gunSonuGuncel').where('gun', '>=', sonGun).get({ source: 'server' }), o.sureSn || 20);
  return qs.docs.map(belgeCevir); }
