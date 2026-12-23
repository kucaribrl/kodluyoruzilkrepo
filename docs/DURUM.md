# DURUM — kısa not (en fazla 40 satır)
Gerçek dal, HEAD ve sürüm oturum başlangıç betiğinden okunur (`node .claude/hooks/oturum-basla.mjs`). Bu dosya yalnız önemli bir şey değişince güncellenir.

- Çalışma dalı: `main` (TEK DAL: canlı + GitHub Pages, 09.12.2026). Oturumlar main'den kendi claude/... dalını açar; main'e yalnız PR ile, testler geçince oturum kendisi birleştirir (kullanıcı kararı 23.12.2026, CLAUDE.md "Canlıya alma").
- Çalışma düzeni: kullanıcı görevleri sohbette doğrudan verir; değişiklik → ilgili testler → kısa sonuç (CLAUDE.md "Çalışma düzeni").
- Deneme ortamı (staging) v237'de kalıcı olarak kaldırıldı (kod, betikler, belgeler). Firebase'deki staging projesi elle silinebilir.

## Test durumu
- Tam takım: yalnız test 29 BİLİNÇLİ KIRMIZI (kesin imza; test 31 T40 doğrular). Başka FAIL = gerçek hata.
- Yerel: `node test/calistir.mjs` (paralel, ~5 dk) · seçili: `node test/calistir.mjs 68 70` · sıralı: `--sira`.
- GitHub CI: her dal push'unda aynı çalıştırıcı `--ci` ile, paralel (3 kol), ~5 dk.

## Tamamlanan (son görevler)
- v200/v201: gün sonunda kullanılan kur + para birimi başına zaman, kur değerine bağlı damga (`kurDamgaUSD/EUR`).
- v202: gerekçeli gün sonu değişikliği + yalnız eklenebilir geçmiş (`js/gunsonu-gecmis.mjs`; Firestore `isletme/{iid}/gunSonuGuncel` + `gunSonuGecmis`, kurallar `firestore.v2.rules` v202 bloğu). Yerel tam takım + emülatör (gerçek kurallar) + GitHub CI başarılı.
- v203: canlı adreste bulut açık değilken işlem yapılamaz (kilit ekranı, bütün roller; tek giriş, cihazda hatırlanır; test 71).
- v204: Cloudinary kaldırıldı; fotoğraflar yalnız Firebase Storage (giriş yoksa cihaz); eski linkler Ayarlar'dan taşınır (test 14).
- v205/v206: açılış veri kurtarma — iki yerel kopya çatışınca kilit/ekran YOK: kopyalar IndexedDB arşivine, sonra kayıt kayıt birleşim (`_kBirlestir`; yeni `_m` kazanır, bakiye/stok toplanmaz). Okunamayan veri arşivlenir, buluttan gelir. Kilit yalnız teknik engelde. Test 33 K21–K23i.
- Bulut 2 yayını (07.12.2026): kullanıcı Cloud Shell'den `firestore.v2.rules` + dizinler + 5 işlev (europe-west1; veritabanı eur3) yayınladı; bulutta `veri/*` yoktu.
- v208: eski 8 belgeli senkron uygulamadan kaldırıldı (v207 boyut ekranı ve test 72 dahil); giriş yapan yönetici / onaylı personel doğrudan Bulut 2'ye bağlanır, ilk bağlantıda kimliksiz / aynı kimlikli kayıt varsa yüklemez (71 K7b). Personel çıkışı önce kuyruğu boşaltır. Silinen testler: 34, 35, 72, emülatör 39d, 40k; 40l / 40m yerel veriyle ilk yüklemeye çevrildi. Tam takım + emülatör 40e–40p geçti.
- v209: eski birleştirme kodu (`canliDomenUygula`, `_recMerge`, `KUMULATIF`, boş `canliYazHemen`) çıktı; eski `db._sb` açılışta atılır; `firestore.rules` silindi, `firestore.v2.rules`'tan `veri/*` yolları, `functions` mutabakatından eski yol denetimi çıktı. Yedekten geri dönüş değişmedi.
- v242: satış fişi görünürlüğü — depocu fiş görmez (fiyatsız toplama emri), mağaza elemanı yalnız bugünün fişlerini görür (`satisGorur`, test 96). Yalnız ekran kısıtı; kural değişmedi.
- v245: depocu hareketinde WhatsApp yok; durum müşterinin "Hesabım" ekranına ve yöneticiye uygulama bildirimi olarak kendiliğinden gider. Yönetici / ortak cihazı kapalıysa açılınca yetişir; uygulama hesabı olmayan müşteriye gitmez. Yeni Firestore kuralı gerekmez.
- v246: satışta iki durum (`s.depoIs`): 'yolla' = depocu hazırlar + kargo / teslim aşaması, 'ayir' = depocu yalnız ayırır; ikisi de stok düşer. Açılışta yer sorusu yok; telefonda WhatsApp `whatsapp://` ile açılır (test 97). "Ayır" satışında müşteriye "hazırlandı" bildirimi gitmez, yöneticiye "mal ayrıldı" gider.
- v247: müşteri sipariş takibi + telefon bildirimi — aşama ve hazırlıkta eksik çıkan ürün müşterinin "Hesabım" ekranında; telefon bildirimini sunucu yollar (`siparisBildir`), uygulama ve yönetici cihazı kapalıyken de gider. v245'in uygulama içi bildirimiyle tek düzen: telefon bildirimi açık müşteriye aynı haber iki kez gelmez (test 99, emülatör 40s).
- v248: müşteri telefonu yönetim cihazı sanılmaz — sipariş örnek veri işaretini silmez, v199–v247'de sipariş verip kilitlenmiş telefon kendiliğinden düzelir (`_musteriKalintisi`); girişli müşteri ana adreste de kendi sayfasına gider; müşteri bağlantısından yönetici / personel girişi buluta bağlanmadan çalışmaz (test 100). v249: yönetim cihazında PIN kuruluysa müşteri sayfasının ✕'i PIN sorar (kullanıcı isteği; PIN cihaza özel: Ayarlar → Uygulama Kilidi), senkron rozeti müşteri sayfasının altında kalır (test 84, 100).

## Bekleyen
- CANLI = v249 (23.12.2026; v242–v249 yukarıda). Öncesi v238 (16.12.2026; #36 staging kaldırıldı (v237) + WhatsApp yalnız elle, wa-agent / wa_kuyruk yok (v238); #35 v236 #35 temizlik: ölü kod, test 27/37/39abc, bitmiş plan belgeleri; #34 v235 #34 para/stok düzeltmeleri: ürün kartı alım borcu, dövizli satış düzenleme, ödenmiş taksit korunur, ana ekran tahsilat/alacak, sayımda ayrılmış mal, portal çift sipariş, iş emri kumaşı, defolu iade; #33 program hesabı (rol `ajan`, yalnız yazdırma/WhatsApp kuyruğu) + yönetimsel ayarlar yalnız yönetici; #32 ödeme iptali borcu geri yazar, bulutta "Test verilerini temizle" kapalı, telefon izin listesi 6 hane/cari no yok, kur elle girişi onaylı + yalnız yönetici; #31 v232, #30 v231; #29 sipariş depocu/ortak/mağaza/fason takipçi ekranlarına, #28 katalog girişsiz kapalı + magaza_vitrin, #27 hızlı sipariş listesi + girişli müşteriden bilgi tekrar istenmez, #26 müşteri sepeti yeni görünüm, #25 fiyatsız katalogda stok adedi yok, #24 müşteri kataloğu yeni görünüm + fiyatsız katalog, #23 fason takipçi menüsü, #22 portal ✕ düğmesi, #21 durak fason ücreti, #20 fason takipçi yeni fason, #19 raporlar döviz). Yayın / geri dönüş / güvence: `YAYINLAMA.md`.
- Canlı Firestore kuralı: YALNIZ `firestore.v2.rules`, v219 hâli (v219 erişimi kapatılan müşteri kendi verisini okuyamaz + fason yalnız onaylıyken, teslim 0–adet; v218 sipariş yalnız onaylı hesaptan + şema / boyut; v212 mağaza masrafı) 10.12.2026 kullanıcı Console'dan yayınladı. v229 kuralı 11.12.2026 yayınlandı (vitrin: yönetici cihazı açılınca yazılır). `fason_siparis` (v232, dış atölye, arındırılmış sipariş kopyası) ve `musteri_cihaz` (müşteri bildirimi) kuralları 22.12.2026 kullanıcı Cloud Shell'den yayınladı. `storage.rules` v233 hâli (okuma/yükleme yalnız sahip + onaylı personel) 16.12.2026 kullanıcı Console'dan yayınladı. `firestore.v2.rules` v234 hâli (`yoneticiAyar` + rol `ajan`; emülatör 40r) 16.12.2026 kullanıcı yayınladı; programlar program hesabına geçirildi (kullanıcı bildirdi). v238 kuralı (`wa_kuyruk` yok) 16.12.2026 yayınlandı; bilgisayardaki WhatsApp programı kapatıldı (kullanıcı bildirdi). Console'daki eski `wa_kuyruk` belgeleri silinebilir. v230 kuralı 12.12.2026 yayınlandı: sipariş okuma ortak/mağaza/fason takipçi, güncelleme + musteri_veri ortak; depocu `k_satislar` okur / var olanı günceller (toplama emri). functions yalnız sunucu kipi açılırsa yeniden yüklenir (yetki.mjs). Sunucu kipi açılırsa `islemUygula` güncellenmeli (yetki.mjs v212).
- Canlı proje Blaze (Google Cloud ücretsiz deneme, 07.12.2026): kredi 15.203 ₺, **7 Mart 2027'de biter** → öncesinde kullanıcı
  ödeme hesabında "Upgrade" yapmalı, yoksa Storage durur. Storage açıldı (`iq-basics.firebasestorage.app`, US-CENTRAL1),
  `storage.rules` (sahip e-postası + onaylı kullanıcı) kullanıcı tarafından yayınlandı; Firestore okuma izni (cross-service) verildi.
- `enAzSurum` ve Console bayrakları (`sunucuZorunlu`, `muhasebeModeli`): kararı kullanıcıda; değiştirilmedi.
- İşlevler: 08.12.2026 `mutabakat` v209 hâliyle güncellendi (eski yol denetimi yok); diğer 4 işlev 07.12.2026 hâlinde. `siparisBildir` (müşteri bildirimi) 22.12.2026 yayınlandı; 23.12.2026 kullanıcı gerçek telefonda denedi, bildirim geldi (telefonun türü not edilmedi).

## Ortam notları
- Emülatör testleri (CI dışı): `IQ_EMU_DIR=/tmp/iq-emu-araclar node test/emulator/40p-gun-sonu-gecmis.mjs` (araçlar depo dışında).
- Parola / anahtar hiçbir belgeye yazılmaz.
- `node_modules/playwright` yoksa başlangıç betiği bildirir.
