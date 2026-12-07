# CLAUDE.md — IQ Basics (toptan tekstil yönetimi)

Türkçe konuşan bir tekstil toptancısının günlük kullandığı CANLI uygulama.
Kullanıcıyla Türkçe, sade ve teknik terim kullanmadan konuş. Commit mesajları Türkçe.

## Çalışma düzeni
- Kullanıcı görevleri sohbette doğrudan verir: istenen değişikliği doğrudan yap, ilgili testleri çalıştır, sonucu KISA bildir.
  Uzun risk analizi ya da plan onayı isteme; yalnız istek belirsizse veya aşağıdaki "kendiliğinden yapma" listesine giriyorsa sor.
- Testler geçince commit (Türkçe, ne / neden) ve çalışma dalına push serbesttir. Dalı kendiliğinden değiştirme.
- Test beklenmedik şekilde düşerse önce düzeltmeye çalış; çözemezsen ne olduğunu kısaca söyle.
- Oturum başı: `.claude/hooks/oturum-basla.mjs` dalı, sürümü ve test bağımlılığını bildirir; `docs/DURUM.md` kısa not dosyasıdır.

## Kendiliğinden yapma (kullanıcı açıkça isterse yapılır)
- Canlı yayın: yayın dalı `claude/textile-wholesale-app-4zqrky`, `main`; PR açma / birleştirme (Git güvenlik hook'u da engeller).
- Canlı Firestore verisine yazma / silme / toplu güncelleme / geri yükleme; `enAzSurum` değişikliği.
- `firestore.rules` / `firestore.v2.rules` / `storage.rules` yayınlama: kullanıcı Firebase Console'da yapar. Değişikliği hazırla, hangi dosyanın
  hangi projeye yükleneceğini söyle (staging = `firestore.v2.rules`; canlıda hangisinin yayında olduğunu kullanıcıyla doğrula).
- Staging işlemleri (staging verisi, staging kuralları, staging deploy): KAPALI.

## Mimari (kısa)
- Tek sayfa PWA: tüm kod `index.html` içinde (HTML+CSS+JS, framework/derleme yok).
  `sw.js` önbellek/çevrimdışı, `qrcode.js` yerel kütüphane, `js/*.mjs` modüller, Firebase SDK CDN'den.
- Sunucu yok: iş mantığı tarayıcıda. Bulut = Firebase (Firestore, Auth, Storage). Güvenlik sınırı `firestore.rules` (eski) / `firestore.v2.rules` (Bulut 2) / `storage.rules`.
- `yazici-agent/`, `wa-agent/` (Node.js, Windows): buluttaki `yazdirma` ve `wa_kuyruk` kuyruklarını dinler. `sessiz-yazici/`: sessiz baskı betiği.
- Yayın: GitHub Pages (yayın dalı). Çalışma dalına push yalnız GitHub testlerini çalıştırır.

## Veri modeli
- Tüm veri tek `db` nesnesi → localStorage (`KEY`) + IndexedDB yedeği. `save()` ile yazılır.
- Bulut senkronu (v208'den beri YALNIZ Bulut 2, `js/bulut2/*`): her kayıt ayrı belge, her değişiklik `save()` içinde işlem olarak yakalanır (`_b2Yakala`).
  Eski 8 belgeli senkron (`isletme/{iid}/veri/*`) kaldırıldı; `CANLI_DOMEN` / `MERGE_LISTELER` hâlâ Bulut 2'nin alan listesidir (`_b2Alanlar`) — yeni listeyi
  ilgili domaine VE gerekiyorsa `MERGE_LISTELER`'e ekle; sayaç gibi toplanan alanlar `KUMULATIF`. Birleştirme kodu (`canliDomenUygula` vb.) parmak izi testleri (29–32) için duruyor.
- Kayıtlar `_m` damgası taşır; silinenler `_tomb` ile izlenir. Kayıt fiziksel silinmez: iptal = `iptal:true` (çizili kalır).
- Para: `kalem.fiyat` HER ZAMAN TL; satışın `tutar`/`odenen`/`tasima`/`ekstralar` alanları satışın para biriminde (`s.pb`); çevirme `satisDiv(s)`.
  Ürün fiyatı `urunSatisTL(u)` / `urunAlisTL(u)`. Seri üründe `u.alis`/`u.satis` PARÇA başıdır, `birimAdet(u)` seri adedi.
- Çok lokasyon: ürün stoğu `renk.loklar[lokId]` (ya da `u.loklar`) gerçek kaynak; `.stok` sadece aktif lokasyonun yansıması
  (`stokProjKaydet`/`stokProjYukle`). Aktif lokasyon cihaza özel (`iq_aktifLok`). Depo ≠ mağaza: çek/müşteri/tahsilat mağazaya yazılır
  (`magazaLokId`, `magazaListe`).
- Gün sonu (v202): bulutta `isletme/{iid}/gunSonuGuncel` + yalnız eklenebilir `gunSonuGecmis` (`js/gunsonu-gecmis.mjs`); `db.gunSonu` yalnız kopya.
- Rol/izin: `ROLLER`, `rolYetki`, `canSee`, `adminMi`, `paraGoster`, `karGoster`. İstemci kontrolü tek başına güvenlik değildir; gerekirse kurallar da güncellenir.

## Kod yazma kuralları
- `index.html` büyük ve tek dosya: değişiklikten sonra TÜM `<script>` bloklarını `new vm.Script()` ile ayrıştırarak doğrula.
- Tek satırlık fonksiyonların ortasına `//` yorum koyma (satırın geri kalanını yorum yapar). `/* */` kullan.
- `load()` (dosyanın başında çalışır) ve onun çağırdıklarında `const`/`let` ile sonradan tanımlanan bir şey kullanma — `function` bildirimi kullan
  (TDZ hatası uygulamayı ÖRNEK veriye düşürür).
- Kullanıcı metnini HTML'e basarken `esc()`, onclick içinde `jsq()`, resim kaynağında `guvenliSrc()` kullan.
- Onay: sıradan işlem `askConfirm(msg, fn, etiket)`; para/stok silen kritik işlem `askKritik(...)` (PIN ya da "SİL").
- Pencereler: ana `open_(baslik, html)` (#ov), ikincil `#sov`, onay `#cov`.
- Kullanılmayan fonksiyon/CSS bırakma; ölü kodu kaldır.

## Sürüm
- `index.html` / `sw.js` her değiştiğinde `APP_SURUM = '2026.07.24-N'` ve `CACHE = 'iqbasics-vN'`: N AYNI, bir artırılır (test 30 / 38 ve CI denetler).

## Testler (ayrıntı: `test/OKU.md`)
- İlgili testler: `node test/calistir.mjs 68 70` (numaralarla). Belge / yorum değişikliğinde test gerekmez.
- Para, stok, kasa, cari, satış, çek, senkron ya da ortak kod değiştiyse tam takım: `node test/calistir.mjs` (paralel, ~5 dk). Push'ta GitHub da tam takımı çalıştırır.
- Test 29 BİLİNÇLİ KIRMIZI: çalıştırıcı yalnız kesin imzasıyla kabul eder; başka her FAIL gerçek hatadır.
- Testi geçirmek için para, stok, bakiye, onay, kilit, yetki davranışını değiştirme. Davranışı değiştiren özellikte ilgili testi ekle / güncelle.
- Firestore kuralı değişirse emülatör testi (CI dışı, araçlar kuruluysa): `IQ_EMU_DIR=/tmp/iq-emu-araclar node test/emulator/40p-gun-sonu-gecmis.mjs`.

## Yapma
- `wa-agent/config.json`, `yazici-agent/config.json`, `wa-oturum/`, `staging/test-hesaplari.local.md` commit etme.
- `.bat/.vbs/.ps1` dosyalarının CRLF satır sonunu bozma.
- Parola / erişim anahtarını hiçbir belgeye yazma. Kullanıcının e-posta/telefon bilgisini dış servislere gönderme.

## Bilinen riskler (dokunurken dikkat)
- v202 gün sonu kuralları HİÇBİR ortamda yayınlı değil (blok iki kural dosyasında aynı). v202 canlıya alınmadan ÖNCE canlıda yayındaki kural dosyasının v202 hâli yayınlanmalı;
  yoksa bulut kullanan cihazlarda gün sonu kaydı taslakta bekler (veri kaybolmaz ama kesinleşmez).
- Bulut 2 kaydı başına 1 MB: gömülü (base64) fotoğraflı kayıt bekletilir, fotoğraf Storage'a taşınınca gönderilir.
- `aktifLok` hâlâ `CANLI_DOMEN.ayar` içinde (Bulut 2 ayar alanı olarak yazılıyor, okunurken yok sayılıyor: aktif lokasyon cihaza özel `iq_aktifLok`).
- localStorage kotası: fotoğraflar Cloudinary yoksa base64 olarak içeride.
- Eski testler (01–06) sabit port kullanıyor: çalıştırıcı onları kendi aralarında sıralı çalıştırır.
