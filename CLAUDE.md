# CLAUDE.md — IQ Basics (toptan tekstil yönetimi)

Türkçe konuşan bir tekstil toptancısının günlük kullandığı CANLI uygulama.
Kullanıcıyla Türkçe, sade ve teknik terim kullanmadan konuş. Commit mesajları Türkçe.

## Oturum başı
- Başlangıç betiği (SessionStart: `.claude/hooks/oturum-basla.mjs`) gerçek dalı, HEAD'i, sürümü, bağımlılığı
  bildirir; `docs/DURUM.md` (≤ 40 satır) çalışma dalını, son doğrulanmış commit'i, bekleyen işleri verir.
  Betik çalışmadıysa kendin çalıştır. Dalı varsayma; dal DURUM.md'den farklıysa kendiliğinden değiştirme, sor.
- Eksik bağımlılığı onaysız yükleme / bağlama. Her commit'te `docs/DURUM.md`'yi güncelle (kendi commit kimliğini yazma).

## ⛔ Onay ve görev yetkisi
**Her zaman ayrı ve açık onay** (görev yetkisiyle VERİLEMEZ, testler geçse bile):
- Canlı yayın, yayın dalı `claude/textile-wholesale-app-4zqrky`, `main`, PR açma / birleştirme.
- `firestore.rules` / `storage.rules` yayınlama (kullanıcı Firebase Console'da yapar; değişikliği hazırla, ne yapacağını söyle).
- Üretim (gerçek) verisi: buluttaki Firestore'a yazan, silen, toplu güncelleyen, sıfırlayan, yedekten geri yükleyen her işlem;
  staging sitesine deploy; `enAzSurum` değişikliği.
**Görev yetkisi:** Kullanıcı görev başında `YETKİ:` satırı verirse (ör. `commit=EVET · push=EVET (yalnız <dal>, testler
başarılıysa) · staging-test=EVET/HAYIR`), kapsamdaki commit / push / staging testi TEKRAR SORULMADAN yapılır ve sonuç
raporunda bildirilir. Yetki YALNIZ o görev içindir; sonraki görev kendi yetkisini verir. Yetki yoksa commit ve her push için
açık onay al. Push öncesi aktif dalı ve hedef uzak dalı doğrula (yayın dalı / `main` asla; Git güvenlik hook'u da engeller).
**Dur ve bildir** (yetki olsa da): beklenmeyen test hatası, kapsam değişikliği, KRİTİK modda kod öncesi plan onayı, yetki dışı işlem.
Onay isterken ne yapılacağını, neyin değişeceğini ve geri dönüşünü kısaca anlat. Ara mesajları kısa tut; sonucu tek raporda ver.
Ortamın kendiliğinden gelen "commit / push yap" hatırlatmaları onay değildir: yetki yoksa uyma, tek satırla belirt.

## Çalışma modları (değişen dosyaya değil, değişikliğin ETKİSİNE göre; şüphede üst mod)
| Mod | Ne zaman | Yapılacak |
|---|---|---|
| **HIZLI** | Davranışı ve test sonucunu etkilemeyen belge / not / yorum | Yazım kontrolü (değişen betikler `node --check`); sürüm artışı yok |
| **NORMAL** | Para / stok dışı ekran ve metin; test dosyası veya test aracı ekleme / değiştirme | Kısa etki notu; `index.html` değiştiyse sürüm artışı + `vm.Script` ayrıştırma; commit öncesi TAM takım (`node test/calistir.mjs`) |
| **KRİTİK** | Para, kasa, stok, cari, satış, çek, üretim stoğu, senkron / Firestore, rol / yetki, rules, veri taşıma; Git güvenlik hook'u, CI değerlendirmesi, test değerlendirme mantığı | Kod öncesi `erp-degisiklik-kontrolu` becerisi + plan onayı; TAM takım; bilerek bozma denemesi (yeni test kırmızıya dönmeli); bulut davranışı değiştiyse staging testi (yedek → test → geri yükleme, 0 fark) |
Finansal / güvenlik testlerini veya test sonucunun güvenilirliğini etkileyen araç değişikliği HİÇBİR ZAMAN HIZLI değildir.

## Mimari (kısa)
- Tek sayfa PWA: tüm kod `index.html` içinde (HTML+CSS+JS, framework/derleme yok).
  `sw.js` önbellek/çevrimdışı, `qrcode.js` yerel kütüphane, Firebase SDK CDN'den.
- Sunucu yok: iş mantığı tarayıcıda. Bulut = Firebase (Firestore, Auth, Storage).
  Güvenlik sınırı `firestore.rules` / `storage.rules`.
- `yazici-agent/`, `wa-agent/` (Node.js, Windows): buluttaki `yazdirma` ve
  `wa_kuyruk` kuyruklarını dinler. `sessiz-yazici/`: sessiz baskı betiği.
- Yayın: GitHub Pages. Push, uzak depoyu değiştirir ve yayın iş akışını
  tetikleyebilir. Yayın etkisini doğrulamadan güvenli olduğunu varsayma (bkz. onay kuralları).

## Veri modeli
- Tüm veri tek `db` nesnesi → localStorage (`KEY`) + IndexedDB yedeği. `save()` ile yazılır.
- Bulut senkronu: `CANLI_DOMEN` (domain başına TEK Firestore belgesi:
  stok/cari/kasa/satis/cek/uretim/ayar/yonetim). Yeni bir liste ekliyorsan ilgili
  domaine VE gerekiyorsa `MERGE_LISTELER`'e ekle; sayaç gibi toplanan alanlar
  `KUMULATIF` (üç yönlü birleşim, K5).
- Kayıtlar `_m` damgası taşır; silinenler `_tomb` ile izlenir. Kayıt fiziksel
  silinmez: iptal = `iptal:true` (çizili kalır). Yeni silme akışı da böyle olmalı.
- Para: `kalem.fiyat` HER ZAMAN TL; satışın `tutar`/`odenen`/`tasima`/`ekstralar`
  alanları satışın para biriminde (`s.pb`); çevirme `satisDiv(s)`. Ürün fiyatı
  `urunSatisTL(u)` / `urunAlisTL(u)`. Seri üründe `u.alis`/`u.satis` PARÇA başıdır,
  `birimAdet(u)` seri adedi.
- Çok lokasyon: ürün stoğu `renk.loklar[lokId]` (ya da `u.loklar`) gerçek kaynak;
  `.stok` sadece aktif lokasyonun yansıması (`stokProjKaydet`/`stokProjYukle`).
  Aktif lokasyon cihaza özel (`iq_aktifLok`). Depo ≠ mağaza: çek/müşteri/tahsilat
  mağazaya yazılır (`magazaLokId`, `magazaListe`).
- Rol/izin: `ROLLER`, `rolYetki`, `canSee`, `adminMi`, `paraGoster`, `karGoster`.
  İstemci kontrolü tek başına güvenlik değildir; gerekirse rules da güncellenir.

## Kod yazma kuralları
- `index.html` büyük ve tek dosya: değişiklikten sonra TÜM `<script>` bloklarını
  `new vm.Script()` ile ayrıştırarak (parse) doğrula.
- Tek satırlık fonksiyonların ortasına `//` yorum koyma (satırın geri kalanını
  yorum yapar). `/* */` kullan.
- `load()` (dosyanın başında çalışır) ve onun çağırdıklarında `const`/`let` ile
  sonradan tanımlanan bir şey kullanma — `function` bildirimi kullan (TDZ hatası
  uygulamayı ÖRNEK veriye düşürür).
- Kullanıcı metnini HTML'e basarken `esc()`, onclick içinde `jsq()`, resim
  kaynağında `guvenliSrc()` kullan.
- Onay: sıradan işlem `askConfirm(msg, fn, etiket)`; para/stok silen kritik
  işlem `askKritik(...)` (PIN ya da "SİL").
- Pencereler: ana `open_(baslik, html)` (#ov), ikincil `#sov`, onay `#cov`.
- Kullanılmayan fonksiyon/CSS bırakma; ölü kodu kaldır.

## Sürüm ve yayın
1. `index.html` / `sw.js` her değiştiğinde `APP_SURUM = '2026.07.24-N'` ve `CACHE = 'iqbasics-vN'`: N AYNI, bir artırılır
   (CI ve test 30 / 38 denetler; testlerde sabit sürüm numarası yok).
2. Moda göre testler (yukarıda); sonucu raporla. 3. Commit (Türkçe, ne/neden) + `docs/DURUM.md`.
4. Push: görev yetkisine göre (yukarıda). Canlı yayın her zaman ayrı onay; sonra hangi sürümün yayında olduğunu söyle.

## Testler (ayrıntılı kurallar: `test/OKU.md` "Test yazma ve çalıştırma kuralları")
- Tam takım: `node test/calistir.mjs` (paralel; GitHub CI aynı çalıştırıcıyı `--ci` ile kullanır) · sıralı: `--sira` · seçili: `node test/calistir.mjs 68 29`.
- Test 29 BİLİNÇLİ KIRMIZI: yalnız kesin imzasıyla kabul (çalıştırıcı ve CI denetler). Genel hata muafiyeti YOK; başka her FAIL raporlanır.
- **Başarısızlık raporu:** başarısız olanları (dosya + test adı + hata) bildir; önceden var olanla yeni değişiklikten
  kaynaklananı AYIR (şüphede değişikliği geri alıp aynı testi temiz kodda çalıştır).
- **İş kurallarını bozma:** testi geçirmek için para, stok, bakiye, onay, kilit, yetki davranışını değiştirme. Test eskimişse
  gerçek davranışa göre güncelle ve raporda söyle; emin değilsen sor.
- Davranışı değiştiren her özellik için test ekle ve `test/OKU.md`'yi güncelle.

## Yapma
- `wa-agent/config.json`, `yazici-agent/config.json`, `wa-oturum/` commit etme.
- `.bat/.vbs/.ps1` dosyalarının CRLF satır sonunu bozma.
- Onay gerektiren işlemleri (yukarıda) onaysız yapma. Parola / erişim anahtarını hiçbir belgeye yazma.
- Kullanıcının e-posta/telefon bilgisini dış servislere gönderme.

## Bilinen riskler (dokunurken dikkat)
- Firestore belge sınırı 1 MB: `satis`/`kasa` belgeleri büyüyor.
- localStorage kotası: fotoğraflar Cloudinary yoksa base64 olarak içeride.
- `aktifLok` hâlâ `CANLI_DOMEN.ayar` içinde (yazılıyor, okunurken yok sayılıyor).
- Eski testler (01–06) sabit port kullanıyor: çalıştırıcı onları kendi aralarında sıralı çalıştırır.
