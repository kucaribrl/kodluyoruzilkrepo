// IQ Basics — BULUT 2 · İŞLEM DENETİMİ (saf mantık; tarayıcı, Node ve Cloud Functions'ta aynı kod).
// Bir işlemin bildirdiği etkiyi (op.etki: anahtar → tamsayı fark), aynı işlemde yazılan KAYITLARDAN yeniden hesaplanan
// beklenen etkiyle karşılaştırır. Kural dili döngü kuramadığı için satış toplamı ↔ cari, satış kalemleri ↔ stok, kasa ↔ kasa
// hareketleri eşleşmesi burada (güvenilir sunucuda) denetlenir. Sonuç: 'tamam' | 'uyusmaz' | 'kontrolsuz' (uygulanacak kontrol yok).
//
// KONTROLLER
//  K1 kasa    : her kasa (h|…|bakiye) farkı = işlemdeki kasa hareketlerinin toplamı (giriş +, çıkış −). Uygulamada kasaya giren/çıkan her
//               para (kasaHareket, tahsilat) hareket kaydı üretir → tür ne olursa olsun geçerli. Açılış bakiyesi (hesapAc) ve silinen hareket hariç.
//  K2 cari    : tahsilat / ödeme / alım / çek cirosu hareketleri ve yeni satış / iade kayıtlarından cari farkı (TL cari; dövizli cari atlanır).
//               v191: kapora iadesi / para birimi mahsubu hareketi olan her işlemde (tür 'genel' olsa da).
//  K3 stok    : yeni satış (−), iade (+, defolu hariç), transfer çıkışı / teslimi; renkli üründe renk adı → renk kimliği ürün kaydından.
//  K4 tür     : türün dokunamayacağı anahtar (ör. üretimde kasa) ya da açıklanamayan fark.
//  K9 satış   : satır / toplam / ödeme tutarlılığı (her yerde) + önceki halle satış etkisi (yeni, düzeltme, iptal, geri alma, taksit, iade,
//               iade geri alma; cari, kesik, kasa, stok, çek/POS, kasa hareketi) ve eşzamanlı değişiklik / kimlik çakışması (yalnız sunucuda). satis.mjs
//  K13 kimlik : satış dışı listelerde yeni sanılan kaydın kimliği sunucuda başka kayda aitse RED (yalnız sunucuda).
//  K14 döviz  : v190 tahsilat / ödeme / iptal hareketinde para birimleri, kur yönü ve sınırı, mahsup = ödenen ÷/× kur (kuruşu kuruşuna). doviz.mjs
//  K10 sipariş: bekleyen sipariş yapısı, durum geçişleri, rezerve kovası, teslim = bağlı satış, ön ödeme = bağlı tahsilat. siparis.mjs
import { anahtarCoz, parca, kovaCoz, kovaYaz, ozetle } from './cekirdek.mjs';
import { satisDenetle, seriIcerik } from './satis.mjs';
import { siparisDenetle } from './siparis.mjs';
import { hareketDovizDenetle, hareketCariEtki } from './doviz.mjs';

const kurus = (v) => Math.round((+v || 0) * 100), binde = (v) => Math.round((+v || 0) * 1000);
const PARA_TURLERI_CARI = ['tahsilat', 'tahsilatCek', 'alim', 'cekCiro', 'satis', 'iade', 'fasonOdeme'];
const varyant = (urun, renkAd) => { const r = ((urun && urun.renkler) || []).find(x => x && typeof x === 'object' && x.ad === renkAd); return r ? (r.rid ? 'r:' + r.rid : 'a:' + r.ad) : 'a:' + renkAd; };
const renkliMi = (urun) => ((urun && urun.renkler) || []).some(x => x && typeof x === 'object');

// op: { id, tur, etki, parcaSayisi, aciklama } · kayitlar: [{ L, id, j (string | null = mezar | undefined = sonradan değişti) }]
// bul: { urun(id) → ürün kaydı | null, cari(id) → cari kaydı | null } (işlemdeki kayıtlar önceliklidir)
// once (isteğe bağlı, YALNIZ güvenilir sunucu katmanında bilinir): { L: { id: işlemden ÖNCEKİ kayıt | null } } → K7 kesin kontroller
export function denetle(op, kayitlar, bul = {}, once = null) {
  const kontrol = [], bulgu = [], atlanan = [];
  const kay = {}; for (const x of kayitlar || []) { (kay[x.L] = kay[x.L] || []).push(x); }
  const coz = (x) => { try { return x.j ? JSON.parse(x.j) : null; } catch (e) { return null; } };
  const liste = (L) => (kay[L] || []).map(coz).filter(Boolean);
  const urunBul = (id) => liste('urunler').find(u => String(u.id) === String(id)) || (bul.urun ? bul.urun(id) : null);
  const cariBul = (id) => liste('cariler').find(c => String(c.id) === String(id)) || (bul.cari ? bul.cari(id) : null);
  const etki = op.etki || {}, tur = op.tur || 'genel';
  if ((op.parcaSayisi || 1) > 1 || /ilk yükleme/.test(op.aciklama || '')) return { sonuc: 'kontrolsuz', kontrol, bulgu, atlanan: ['toplu yükleme / parçalı işlem'] };
  if ((kayitlar || []).some(x => x.j === undefined)) atlanan.push('bazı kayıtlar sonradan değişmiş (denetimde kullanılamadı)');
  const karsilastir = (ad, beklenen, filtre) => { kontrol.push(ad);
    const anah = new Set([...Object.keys(beklenen), ...Object.keys(etki).filter(filtre)]);
    for (const k of anah) { const b = beklenen[k] || 0, g = etki[k] || 0; if (b !== g) bulgu.push({ kontrol: ad, anahtar: k, beklenen: b, gercek: g }); } };
  const ekle = (m, k, v) => { if (v) m[k] = (m[k] || 0) + v; };

  // ---- K9 satış bütünlüğü (önceki hal biliniyorsa K2/K3'ün satış kısmının yerini alır) ----
  const k9 = satisDenetle(op, kayitlar, bul, once); kontrol.push(...k9.kontrol); bulgu.push(...k9.bulgu); atlanan.push(...k9.atlanan);
  const k9Etki = !!once && k9.kontrol.includes('K9 satış etkisi = satış kaydı');
  // ---- K10 bekleyen sipariş: durum geçişleri, rezerve kovası, teslim = siparişe bağlı satış, ön ödeme = bağlı tahsilat ----
  { const k10 = siparisDenetle(op, kayitlar, bul, once); kontrol.push(...k10.kontrol); bulgu.push(...k10.bulgu); atlanan.push(...k10.atlanan); }

  // ---- K1 kasa ----
  const hareket = (kay.hareketler || []).filter(x => x.o == null);   /* yalnız YENİ hareket kayıtları (önceki hali olan = var olan kaydın güncellenmesi, ör. v190 iptal işareti; yeniden etki saymaz) */
  if (tur === 'hesapAc') atlanan.push('K1: açılış bakiyesi hareket üretmez');
  else if (hareket.some(x => x.j === null)) atlanan.push('K1: işlemde silinen hareket var');
  else { const b = {}; for (const h of hareket.map(coz).filter(Boolean)) if (h.hesapId != null && (h.yon === 'in' || h.yon === 'out')) ekle(b, `h|${parca(h.hesapId)}|bakiye`, (h.yon === 'in' ? 1 : -1) * kurus(h.tutar));
    for (const [k, v] of Object.entries(k9.kasaHareketsiz)) ekle(b, k, v);   /* eski satış kaydının iptali: ödeme satırı olmayan eski satışta kasa hareketsiz düşer (revertSatis) */
    if (Object.keys(b).length || Object.keys(etki).some(k => k[0] === 'h')) karsilastir('K1 kasa = kasa hareketleri', b, k => k[0] === 'h'); }

  // ---- K2 cari ----
  /* v191: kapora iadesi ve cari para birimi mahsubu 'genel' türle gelir → hareket varsa K2 yine uygulanır (cari anahtarı hareketle birebir) */
  const v2Cari = hareket.map(coz).some(h => h && h.sema === 2 && h.cariId != null && ['kaporaIade', 'mahsup'].includes(h.tip === 'iptal' ? h.asilTip : h.tip));
  if ((PARA_TURLERI_CARI.includes(tur) || v2Cari) && !(k9Etki && ['satis', 'iade'].includes(tur))) { const b = {}; let dovizli = false;
    const cariTL = (id) => { const c = cariBul(id); if (c && c.doviz === 'USD') { dovizli = true; return false; } return true; };
    for (const h of hareket.map(coz).filter(Boolean)) { if (h.cariId == null) continue;
      if (h.sema === 2) { if (!h.iptalTarih || h.tip === 'iptal') for (const [k, v] of Object.entries(hareketCariEtki(h, parca))) ekle(b, k, v); continue; }   /* v190: kendi para birimi anahtarı (iptal işaretlenen ASIL kayıt yeniden etki üretmez) */
      if (!cariTL(h.cariId)) continue; const ck = `c|${parca(h.cariId)}|`;
      if (h.tip === 'tahsilat') { ekle(b, ck + 'bakiye', -kurus((+h.tutar || 0) + (+h.kesik || 0))); ekle(b, ck + 'kesikToplam', kurus(h.kesik)); }
      else if (h.tip === 'odeme') ekle(b, ck + 'bakiye', -kurus(h.tutar));
      else if (h.tip === 'alim') { if (['USD', 'EUR'].includes(h.cariPB)) ekle(b, ck + (h.cariPB === 'USD' ? 'bakiyeUSD' : 'bakiyeEUR'), kurus(h.cariTutar)); else ekle(b, ck + 'bakiye', kurus(h.tutar)); } }   /* v190: alım kendi para biriminde */
    for (const s of liste('satislar')) { if (s.mid == null || s.iptal) continue; const ck = `c|${parca(s.mid)}|`;
      if (['USD', 'EUR'].includes(s.cariPB)) { const a = ck + (s.cariPB === 'USD' ? 'bakiyeUSD' : 'bakiyeEUR');   /* v190: satışın kendi para birimi, çevrimsiz */
        if (tur === 'satis' && s.tip !== 'iade') ekle(b, a, kurus((+s.tutar || 0) - (+s.odenen || 0) - (+s.kesik || 0)));
        if (tur === 'iade' && s.tip === 'iade' && !s.nakit) ekle(b, a, -kurus(+s.tutar || 0)); continue; }
      if (!cariTL(s.mid)) continue; const div = +s.satisKur || (s.pb && s.pb !== 'TL' ? null : 1);   // uygulamadaki satisDiv ile aynı
      if (div == null) { dovizli = true; continue; }
      if (tur === 'satis' && s.tip !== 'iade') { ekle(b, ck + 'bakiye', kurus(((+s.tutar || 0) - (+s.odenen || 0) - (+s.kesik || 0)) * div)); ekle(b, ck + 'kesikToplam', kurus((+s.kesik || 0) * div)); }
      if (tur === 'iade' && s.tip === 'iade' && !s.nakit) ekle(b, ck + 'bakiye', -kurus((+s.tutar || 0) * div)); }
    if (dovizli) atlanan.push('K2: dövizli cari (bakiyeUSD) — kur nedeniyle atlandı');
    else karsilastir('K2 cari = hareket/satış kayıtları', b, k => k[0] === 'c'); }

  // ---- K14 döviz mahsubu (v190 hareketleri): para birimi, kur yönü / sınırı, mahsup tutarı ----
  { const v2 = hareket.map(coz).filter(h => h && h.sema === 2); if (v2.length) { const ad = 'K14 döviz mahsubu'; kontrol.push(ad);
    for (const h of v2) for (const n of hareketDovizDenetle(h)) bulgu.push({ kontrol: ad, anahtar: 'hareketler/' + h.id, beklenen: 'tutarlı', gercek: 'uyuşmaz', not: n }); } }

  // ---- K2b çek / POS tahsili ve çek ödemesi: cari YALNIZ çekteki kur farkı kadar değişir ----
  if (['cekTahsil', 'posTahsil', 'cekOdeme'].includes(tur)) { const b = {};
    for (const c of liste('cekler')) if (c.kurFarki && c.cariId != null) { const cc = cariBul(c.cariId); if (cc && cc.doviz === 'USD') { atlanan.push('K2b: dövizli cari kur farkı'); continue; } ekle(b, `c|${parca(c.cariId)}|bakiye`, kurus(c.kurFarki)); }
    karsilastir('K2b cari = çek kur farkı', b, k => k[0] === 'c'); }

  // ---- K3 stok ----
  const stokBek = {}; let stokVar = false, stokAtla = null;
  const kalemEtki = (k, isaret, lok) => { const u = urunBul(k.uid); if (!u) { stokAtla = 'ürün kaydı bulunamadı ' + k.uid; return; }
    if (k.kirik) { stokAtla = 'kırık seri'; return; }
    if (Array.isArray(k.renkler) && k.renkler.length && renkliMi(u)) for (const rr of k.renkler) ekle(stokBek, `u|${parca(u.id)}|${parca(varyant(u, rr.ad))}|${parca(lok)}`, isaret * binde(rr.mik));
    else ekle(stokBek, `u|${parca(u.id)}|-|${parca(lok)}`, isaret * binde(k.mik)); };
  if (tur === 'satis') for (const s of liste('satislar')) if (s.tip !== 'iade' && !s.iptal) { stokVar = true; for (const k of s.kalemler || []) kalemEtki(k, -1, s.lokId); }
  if (tur === 'iade') for (const s of liste('satislar')) if (s.tip === 'iade' && !s.defolu) { stokVar = true; for (const k of s.kalemler || []) kalemEtki(k, +1, s.lokId); }
  if (tur === 'transfer') for (const t of liste('transferler')) { if (t.iptal) { stokAtla = 'transfer iptali'; continue; } stokVar = true;
    for (const k of t.kalemler || []) { const kk = { uid: k.uid, renkler: k.renk ? [{ ad: k.renk, mik: k.adet }] : null, mik: k.adet };
      if (t.durum === 'yolda') kalemEtki(kk, -1, t.fromLok); else if (t.durum === 'teslim') kalemEtki(kk, +1, t.toLok); } }
  if (k9Etki && ['satis', 'iade'].includes(tur)) { stokVar = false; stokAtla = null; }   /* K9 kesin denetledi */
  if (stokAtla) atlanan.push('K3: ' + stokAtla);
  else if (stokVar) karsilastir('K3 stok = satış/iade/transfer kalemleri', stokBek, k => k[0] === 'u');

  // ---- K5 üretim: mamul girişi yalnız iş emrinin stok giriş satırları kadar; hammadde yalnız düşer (iptalde geri); cari yalnız durak fasonları ----
  if (tur === 'uretim') { const ies = liste('isemirleri'); const b = {}; let atla = null;
    for (const i of ies) { const g = i.stokGiris; if (!(i.stoklandi && g && Array.isArray(g.satirlar))) continue; const u = urunBul(i.urunId != null ? i.urunId : g.urunId);   /* numunede ürün stoklamada oluşur → kimlik iş emrinde */ if (!u) { atla = 'mamul kaydı bulunamadı'; continue; }
      const rr = renkliMi(u) ? u.renkler.filter(x => x && typeof x === 'object') : [];
      for (const r of g.satirlar) { if (!(+r.adet > 0)) continue; let ro = rr.find(x => (x.ad || '').toLocaleLowerCase('tr-TR') === (r.ad || '').toLocaleLowerCase('tr-TR')); if (!ro && rr.length === 1) ro = rr[0];
        const vk = rr.length ? (ro ? (ro.rid ? 'r:' + ro.rid : 'a:' + ro.ad) : 'a:' + (r.ad || '—')) : '-'; ekle(b, `u|${parca(u.id)}|${vk === '-' ? '-' : parca(vk)}|${parca(g.lok)}`, binde(r.adet)); } }
    if (atla) atlanan.push('K5: ' + atla); else karsilastir('K5 mamul girişi = iş emri stok giriş satırları', b, k => k[0] === 'u');
    const iptalVar = ies.some(i => i.iptal || i.durum === 'iptal');
    kontrol.push('K5 hammadde yalnız düşer'); for (const k of Object.keys(etki)) if (k[0] === 'm' && etki[k] > 0 && !iptalVar) bulgu.push({ kontrol: 'K5 hammadde yalnız düşer', anahtar: k, beklenen: 0, gercek: etki[k], not: 'üretimde hammadde ARTMAZ (iptal dışında)' });
    const fasonlar = new Set(); for (const i of ies) for (const d of i.duraklar || []) for (const f of [d.fasonId, d.borcFasonId]) if (f != null) fasonlar.add(String(f));
    kontrol.push('K5 cari yalnız durak fasonu'); for (const k of Object.keys(etki)) if (k[0] === 'c') { const a = anahtarCoz(k); const c = a && cariBul(a.id);
      if (!a || !fasonlar.has(String(a.id)) || (c && c.tip !== 'fason')) bulgu.push({ kontrol: 'K5 cari yalnız durak fasonu', anahtar: k, beklenen: 0, gercek: etki[k], not: 'üretim işlemi yalnız iş emri duraklarındaki FASON carilere borç yazar' }); } }

  // ---- K7 (önceki halle, yalnız sunucu): fason borcu = iş emri duraklarındaki borç farkı; borç = ücret × gelen × çarpan; gelen artışı = yeni teslimler ----
  if (once && ['uretim', 'fasonIade'].includes(tur)) { const b = {}; kontrol.push('K7 fason borcu = durak borç farkı');
    const carpan = (i) => i && i.birim === 'seri' ? Math.max(1, +i.seriAdet || 1) : 1;
    const katki = (i, isaret) => { for (const d of (i && i.duraklar) || []) { const F = d.borcFasonId != null ? d.borcFasonId : (+d.borclanan || 0) ? d.fasonId : null; if (F == null) continue; const cf = cariBul(F);
      if (cf && cf.doviz === 'USD') { atlanan.push('K7: dövizli fason'); continue; } ekle(b, `c|${parca(F)}|bakiye`, isaret * kurus(+d.borclanan || 0)); } };
    for (const i of liste('isemirleri')) { const o = (once.isemirleri || {})[String(i.id)] || null; katki(i, +1); katki(o, -1);
      (i.duraklar || []).forEach((d, x) => { const od = o && (o.duraklar || [])[x];
        if (d.fasonId != null && d.borclanan != null && (+d.borclanan || 0) !== Math.round((+d.ucret || 0) * (+d.gelen || 0) * carpan(i)))
          bulgu.push({ kontrol: 'K7 borç = ücret × gelen × çarpan', anahtar: `isemri ${i.id} durak ${x}`, beklenen: Math.round((+d.ucret || 0) * (+d.gelen || 0) * carpan(i)), gercek: +d.borclanan || 0 });
        if (od && bul.rol === 'fasontakip' && (+od.ucret || 0) !== (+d.ucret || 0)) bulgu.push({ kontrol: 'K7 ücret değişmez (fason takipçi)', anahtar: `isemri ${i.id} durak ${x}`, beklenen: +od.ucret || 0, gercek: +d.ucret || 0 });
        const artis = (+d.gelen || 0) - (+(od && od.gelen) || 0), yeniTes = ((d.teslimatlar || []).slice(((od && od.teslimatlar) || []).length)).reduce((a, t) => a + (+t.adet || 0), 0);
        if (tur === 'uretim' && artis > 0 && artis !== yeniTes) bulgu.push({ kontrol: 'K7 gelen artışı = yeni teslimler', anahtar: `isemri ${i.id} durak ${x}`, beklenen: yeniTes, gercek: artis });
        if (tur === 'uretim' && artis < 0) bulgu.push({ kontrol: 'K7 gelen azalmaz (yalnız fasona defolu iade)', anahtar: `isemri ${i.id} durak ${x}`, beklenen: 0, gercek: artis }); }); }
    for (const k of Object.keys(b)) if (!b[k]) delete b[k];
    // K5'in "yalnız durak fasonları" bulgusu K7'nin kesin karşılaştırmasıyla değiştirilir
    for (let n = bulgu.length - 1; n >= 0; n--) if (bulgu[n].kontrol === 'K5 cari yalnız durak fasonu') bulgu.splice(n, 1);
    karsilastir('K7 fason borcu = durak borç farkı', b, k => k[0] === 'c'); }

  // ---- K8 fasona defolu iade: mamul stoğu yalnız iade kaydındaki adet kadar düşer (stokDus); hammadde/kasa yok ----
  if (tur === 'fasonIade') { const b = {}; let atla = null;
    for (const i of liste('isemirleri')) { const o = once && (once.isemirleri || {})[String(i.id)];
      (i.duraklar || []).forEach((d, x) => { const od = o && (o.duraklar || [])[x]; const yeni = (d.defoIadeler || []).slice(od ? (od.defoIadeler || []).length : Math.max(0, (d.defoIadeler || []).length - 1));
        for (const e of yeni) { if (!e.stokDus) continue; const u = urunBul(i.urunId); if (!u) { atla = 'mamul kaydı yok'; continue; }
          const rr = renkliMi(u) ? u.renkler.filter(z => z && typeof z === 'object') : []; const ro = rr.find(z => z.ad === e.renk);
          const vk = rr.length ? (ro ? (ro.rid ? 'r:' + ro.rid : 'a:' + ro.ad) : null) : '-'; if (vk == null) { atla = 'renk bulunamadı'; continue; }
          ekle(b, `u|${parca(u.id)}|${vk === '-' ? '-' : parca(vk)}|${parca(e.lok)}`, -binde(e.adet)); } }); }
    if (atla) atlanan.push('K8: ' + atla); else karsilastir('K8 mamul düşümü = defolu iade kaydı', b, k => k[0] === 'u');
    kontrol.push('K8 tür sınırı'); for (const k of Object.keys(etki)) if (k[0] === 'h' || k[0] === 'm') bulgu.push({ kontrol: 'K8 tür sınırı', anahtar: k, beklenen: 0, gercek: etki[k], not: 'defolu iade kasaya / hammaddeye dokunamaz' }); }

  // ---- K11 tam seri ↔ kırık parça dönüşümü ve lokasyonu bilinmeyen eski kırık stoğun aktarılması: parça KORUNUR ----
  //   seriDonusum: aynı lokasyonda her beden için Δseri × serideki adet + Δparça = 0 (seri bozulunca parçalar o lokasyonda açılır)
  //   kirikAktar : her beden için bilinmeyen kova ('~K:b') düşüşü = hedef lokasyon artışı (yeni parça yaratılmaz)
  if (tur === 'seriDonusum' || tur === 'kirikAktar') { const ad = 'K11 ' + (tur === 'seriDonusum' ? 'seri ↔ kırık dönüşümü' : 'kırık stok aktarımı'); kontrol.push(ad);
    const G = {}; for (const [k, d] of Object.entries(etki)) { const p = k.split('|'); if (p[0] !== 'u' || p.length !== 4 || p[2] === '-') { bulgu.push({ kontrol: ad, anahtar: k, beklenen: 0, gercek: d, not: 'yalnız renkli ürünün stok anahtarı' }); continue; }
      const kv = kovaCoz(decodeURIComponent(p[3])); if (kv.rezerve) { bulgu.push({ kontrol: ad, anahtar: k, beklenen: 0, gercek: d, not: 'rezerve stok dönüştürülmez' }); continue; }
      const g = G[p[1] + '|' + p[2]] || (G[p[1] + '|' + p[2]] = { uid: decodeURIComponent(p[1]), seri: {}, parca: {} });
      if (kv.tur === 'fiziksel') g.seri[kv.lok] = (g.seri[kv.lok] || 0) + d; else (g.parca[kv.lok] = g.parca[kv.lok] || {})[kv.beden] = ((g.parca[kv.lok] || {})[kv.beden] || 0) + d; }
    for (const g of Object.values(G)) { const u = urunBul(isNaN(+g.uid) ? g.uid : +g.uid), ic = seriIcerik(u);
      if (tur === 'seriDonusum') { const loks = new Set([...Object.keys(g.seri), ...Object.keys(g.parca)]); for (const L of loks) { if (!L) { bulgu.push({ kontrol: ad, anahtar: g.uid, beklenen: 'lokasyonlu', gercek: 'bilinmeyen kova', not: 'dönüşüm bir lokasyonda yapılır' }); continue; }
        const ds = (g.seri[L] || 0) / 1000; if (!Number.isInteger(ds)) bulgu.push({ kontrol: ad, anahtar: g.uid + ' ' + L, beklenen: 'tam seri', gercek: ds });
        for (const b of new Set([...Object.keys(ic), ...Object.keys(g.parca[L] || {})])) { const bek = -ds * (ic[b] || 0) * 1000, ger = (g.parca[L] || {})[b] || 0; if (bek !== ger) bulgu.push({ kontrol: ad, anahtar: kovaYaz(L, { beden: b }) + ' ' + g.uid, beklenen: bek, gercek: ger }); } } }
      else { if (Object.values(g.seri).some(Boolean)) bulgu.push({ kontrol: ad, anahtar: g.uid, beklenen: 'seri değişmez', gercek: 'değişti' });
        const top = {}; for (const [L, m] of Object.entries(g.parca)) for (const [b, d] of Object.entries(m)) { top[b] = (top[b] || 0) + d; if (L === '' && d > 0) bulgu.push({ kontrol: ad, anahtar: '~K:' + b, beklenen: 'yalnız azalır', gercek: d }); }
        for (const [b, t] of Object.entries(top)) if (t !== 0) bulgu.push({ kontrol: ad, anahtar: b, beklenen: 0, gercek: t, not: 'aktarımda parça yaratılmaz / kaybolmaz' }); } } }

  // ---- K12 beden bazlı (kırık parça) transfer: gönderim kaynağın parçasını düşer, teslim (kısmi olabilir) hedefe ekler, iptal kalanı kaynağa döndürür ----
  if (kay.kirikTransfer && once) { const ad = 'K12 kırık transfer'; kontrol.push(ad); const b = {}, zorunlu = new Set();
    for (const x of kay.kirikTransfer) { const t = coz(x), o = (once.kirikTransfer || {})[String(x.id)] || null; if (!t) { if (o) bulgu.push({ kontrol: ad, anahtar: 'kirikTransfer/' + x.id, beklenen: 'iptal', gercek: 'silme' }); continue; }
      const u = urunBul(t.uid), ro = ((u && u.renkler) || []).find(r => r && typeof r === 'object' && (t.rid != null ? r.rid === t.rid : r.ad === t.renk));
      const v = parca(ro ? (ro.rid ? 'r:' + ro.rid : 'a:' + ro.ad) : 'a:' + t.renk), key = (L, bd) => `u|${parca(t.uid)}|${v}|${parca(kovaYaz(L, { beden: bd }))}`;
      if (!t.fromLok || !t.toLok || t.fromLok === t.toLok) bulgu.push({ kontrol: ad, anahtar: 'kirikTransfer/' + x.id, beklenen: 'iki ayrı lokasyon', gercek: t.fromLok + '→' + t.toLok });
      if (o && (o.iptal && JSON.stringify(o) !== JSON.stringify(t) || o.fromLok !== t.fromLok || o.toLok !== t.toLok || JSON.stringify((o.satirlar || []).map(z => [z.beden, z.adet])) !== JSON.stringify((t.satirlar || []).map(z => [z.beden, z.adet])))) bulgu.push({ kontrol: ad, anahtar: 'kirikTransfer/' + x.id, beklenen: 'kaynak, hedef, satırlar değişmez; iptal kesin', gercek: 'değişti' });
      (t.satirlar || []).forEach((z, i) => { const p = (o && o.satirlar[i]) || { teslim: 0 }, dT = (+z.teslim || 0) - (+p.teslim || 0);
        if (!(z.adet > 0) || z.teslim < 0 || z.teslim > z.adet || dT < 0) bulgu.push({ kontrol: ad, anahtar: 'kirikTransfer/' + x.id, beklenen: '0 ≤ teslim ≤ adet, teslim geri gitmez', gercek: z.teslim });
        if (!o) { ekle(b, key(t.fromLok, z.beden), -Math.round(z.adet * 1000)); if (z.teslim) bulgu.push({ kontrol: ad, anahtar: 'kirikTransfer/' + x.id, beklenen: 'yeni transferde teslim 0', gercek: z.teslim }); }
        ekle(b, key(t.toLok, z.beden), Math.round(dT * 1000));
        if (t.iptal && !(o && o.iptal)) ekle(b, key(t.fromLok, z.beden), Math.round((z.adet - z.teslim) * 1000));
        zorunlu.add(key(t.fromLok, z.beden)); zorunlu.add(key(t.toLok, z.beden)); }); }
    const yalniz = !kay.transferler && !kay.satislar && !kay.isemirleri;   /* yalnız kırık transferi taşıyan işlem başka stok anahtarına dokunamaz */
    for (const k of new Set([...Object.keys(b), ...zorunlu, ...(yalniz ? Object.keys(etki).filter(k => k[0] === 'u') : [])])) if ((b[k] || 0) !== (etki[k] || 0)) bulgu.push({ kontrol: ad, anahtar: k, beklenen: b[k] || 0, gercek: etki[k] || 0 }); }

  // ---- K13 kimlik çakışması (satış dışı bütün listeler; satış K9'da): cihazın YENİ sandığı kayıt (o: null) sunucuda BAŞKA içerikle varsa ----
  //   iki cihaz aynı kimliği üretmiş demektir → öteki kaydın üzerine yazılmaz (eskiden son yazan kazanırdı). Aynı içerik (tekrar gönderim) sorun değil.
  //   Yalnız sunucuda (önceki sürüm bilgisi bul.onceHash) çalışır.
  if (bul.onceHash) { const ad = 'K13 kimlik çakışması'; kontrol.push(ad);
    for (const x of kayitlar || []) { if (x.L === 'satislar' || x.o !== null || x.j == null) continue; const g = [].concat(bul.onceHash(x.L, x.id) || []); if (!g.length) continue;
      if (g.includes(x.h || ozetle(x.j))) continue;
      bulgu.push({ kontrol: ad, anahtar: x.L + '/' + x.id, beklenen: 'yeni kayıt', gercek: 'sunucuda başka kayıt', not: 'bu kayıt kimliği sunucuda BAŞKA bir kayda ait (kimlik çakışması) — üzerine yazılmaz' }); } }

  // ---- K6 ortak harcama: harcama kaydı tutarı = kasa çıkışı ----
  if (tur === 'ortakHarcama') { const b = {}; for (const o of liste('ortakHarcama')) if (o.hesapId != null) ekle(b, `h|${parca(o.hesapId)}|bakiye`, -kurus(o.tutar)); karsilastir('K6 ortak harcama = kasa çıkışı', b, k => k[0] === 'h'); }

  // ---- K4 tür sınırları ----
  const yasak = { siparis: ['c', 'h', 'm'], seriDonusum: ['c', 'h', 'm'], kirikAktar: ['c', 'h', 'm'], uretim: ['h'], stok: ['c', 'h'], transfer: ['c', 'h'], gunSonu: ['c', 'h', 'u', 'm'], gider: ['c', 'u', 'm'], gelir: ['c', 'u', 'm'], ortakHarcama: ['c', 'u', 'm'] }[tur];
  if (yasak && yasak.length) { kontrol.push('K4 tür sınırı'); for (const k of Object.keys(etki)) if (yasak.includes(k[0])) bulgu.push({ kontrol: 'K4 tür sınırı', anahtar: k, beklenen: 0, gercek: etki[k], not: `"${tur}" işlemi bu anahtara dokunamaz` }); }
  for (const k of Object.keys(etki)) if (!anahtarCoz(k)) bulgu.push({ kontrol: 'anahtar biçimi', anahtar: k, beklenen: 0, gercek: etki[k] });

  return { sonuc: bulgu.length ? 'uyusmaz' : kontrol.length ? 'tamam' : 'kontrolsuz', kontrol, bulgu, atlanan };
}
