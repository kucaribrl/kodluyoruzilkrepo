# BULUT 2 — güvenli geçiş ve eski belge yollarını kapatma planı

Bu plan, eski senkrondan (8 büyük belge: `isletme/{iid}/veri/stok|cari|satis|kasa|cek|uretim|ayar|yonetim`) Bulut 2'ye
(`isletme/{iid}/islemler|ozet|k_*|ayar`) **veri kaybı ve çift kayıt olmadan** geçmek içindir.
Her adımı **işletme sahibi** yapar (Firebase Console / kendi bilgisayarı). Uygulama hiçbir adımı kendiliğinden yapmaz.

> Hiçbir adım eski belgeleri SİLMEZ. Her adımın bir geri dönüşü vardır (aşağıdaki tablo).

## Neden kapatma gerekli?
Bulut 2'ye geçen cihaz eski belgelere hiç yazmaz (kodda kapalı, test 41 A2 / 40f). Ama:
- güncellenmemiş **eski sürüm** bir cihaz (ör. aylarca açılmamış bir tablet) açılırsa eski belgelere yazmaya devam eder;
- bir cihaz elle "Bulut 2'yi kapat" derse eski senkrona dönebilir.
Bu durumda aynı satış/tahsilat iki sisteme yazılabilir ve iki sistem farklı bakiye gösterebilir. Kalıcı çözüm **sunucu tarafında**:
işletme belgesindeki `eskiKapali: true` işareti ile Firestore kuralları eski belgelere **her yazımı reddeder** (yönetici dahil).
Okuma açık kalır (inceleme ve gerekirse geri dönüş için).

## Adımlar

| # | Adım | Kim / nerede | Kontrol | Geri dönüş |
|---|---|---|---|---|
| 0 | **Yedek**: Ayarlar → yedek indir (her mağaza cihazında bir kez). İsteğe bağlı: Firestore dışa aktarma (Console → Firestore → Import/Export). | Sahip | Yedek dosyası bilgisayarda | — |
| 1 | **Bütün cihazları v192'ye güncelle** (uygulamayı kapatıp aç; Ayarlar'da sürüm `2026.07.24-192` ya da sonrası; v192 sunucu kipindeki yerel çift sayım hatasını düzeltir). v190 öncesi cihaz USD / EUR satışı TL'ye çevirerek yazar (eski model); v191 öncesi cihaz bazı yollarda (ürün kartı EUR alımı, kapora, taksit, satışta döviz nakit / kart) hâlâ TL'ye çevirir — iki model karışmasın diye bütün cihazlar birlikte güncellenmeli; sonra adım 7c ile eski cihaz sunucuda engellenir. v189 öncesi cihaz satış iptalinde çeki siler (sunucu bunu da kabul eder, ama iz kalmaz). v185 öncesi cihaz mağaza rolünde rezervasyon dener → kural reddeder (veri bozulmaz, güncelleyin). | Her cihaz | Ayarlar'daki sürüm | — |
| 2 | **Kuralları yayınla**: `firestore.v2.rules` içeriğini Console → Firestore → Rules'a yapıştır → Publish. Dizinler: `firestore.v2.indexes.json`. Bu dosya eski kuralların TAMAMINI içerir; `eskiKapali` işareti olmadığı sürece eski senkron aynen çalışır. | Sahip, Console | Uygulama eskisi gibi çalışıyor | Eski `firestore.rules` içeriğini yeniden yapıştır |
| 3 | (Önerilen) **Sunucu katmanını yayınla**: `node functions/hazirla.mjs`, sonra `firebase deploy --only functions` (Blaze planı gerekir). Henüz `sunucuZorunlu` AÇMA. | Sahip, kendi bilgisayarı | Console → Functions'da `islemUygula`, `islemDenetle`, `mutabakat` | `firebase functions:delete …` |
| 3b | **Eksi stok raporu** (v183): yönetici cihazında Satışlar → "⚠️ Eksi stok". Eski eksi stoklar taşınır ama yeni kuralda yalnız artırılabilir; gerçek sayımla düzeltin (silinmez, sıfırlanmaz). | Yönetici | Rapor boş ya da her satır incelendi | — |
| 3c | **Kırık stok lokasyon geçişi** (v184): çok lokasyonlu işletmede eski lokasyonsuz kırık parçalar ilk açılışta "❓ Bilinmeyen" kovaya geçer (sessizce bir mağazaya ATANMAZ, satılamaz). Yönetici: Satışlar → 🕒 Bekleyen Siparişler → "✂️ Kırık stok" → "📋 Geçiş: bilinmeyen" → her ürün/renk için FİİLİ sayımı lokasyon × beden gir → "Sayımı uygula" (plan bütünüyle denetlenir; fazlası, geçersiz lokasyon, eksi ya da kesirli adet varsa hiçbir şey değişmez; sistem tahmin etmez). Önce emülatörde prova: `test/emulator/40i`. Tek lokasyonlu işletmede kendiliğinden o lokasyona geçer. | Yönetici | "Bilinmeyen" satırı kalmadı | Aktarım ters yönde yapılamaz; yanlış lokasyona aktarılan parça beden transferiyle taşınır ya da sayımla düzeltilir |
| 3d | **Sipariş rolleri** (v184): rezervasyonu yalnız admin / ortak onaylar. Ortak kullanıcının onay yetkisi bilinçli verildi (değiştirilmesi `siparis.mjs` YONETICI listesi + kurallar `yonetici()` ile birlikte). | Sahip | — | — |
| 4 | **Geçiş**: yönetici cihazında Ayarlar → Canlı Bulut → "Bütün cihazları Bulut 2'ye geçir". Yedek alınır, veri yeni yapıya yüklenir, eski ayar belgesine `bulutMimari: 2` yazılır; öteki cihazlar açılınca kendiliğinden geçer. | Yönetici | Bulut 2 durum ekranı: bekleyen 0, reddedilen 0 · "🧮 Hareketler ↔ Bakiyeler" doğrulaması ✅ | Her cihazda "Bulut 2'yi kapat" (adım 6'dan önce mümkün); veri yedekten |
| 5 | **Gözlem (en az 7 gün)**: her cihazın Bulut 2 rozetini gör. Yönetici cihazında Bulut 2 durum ekranı → "🔎 Sunucu mutabakatı + eski yol denetimi" (adım 3 gerekir): eski 8 belgenin son yazım zamanı listelenir; geçişten **sonra** yazılan belge kırmızı uyarı verir → o belge türüne yazan cihaz (ör. cari → mağaza) hâlâ eski kipte: uygulamayı kapatıp açtır. Ayrıca bütün işlemlerden bakiye/stok yeniden hesaplanır. | Sahip / yönetici | "✓ Geçişten sonra eski belgelere yazım yok" | Adım 4'ün geri dönüşü |
| 6 | **Eski yolları kapat**: Console → Firestore → `isletme/{iid}` belgesine `eskiKapali` (boolean) = `true` ekle. | Sahip, Console | Bir cihazda "Bulut 2'yi kapat" denenince uygulama "eski senkron kapatıldı" der | Alanı `false` yap (eski yol yeniden yazılabilir) |
| 7 | (İsteğe bağlı, adım 3 yapıldıysa) **Güvenilir sunucu kipi**: aynı belgeye `sunucuZorunlu` = `true`. Bütün işlemler sunucuda doğrulanıp atomik uygulanır; istemci doğrudan işlem yazamaz, eski belgelere de yazamaz (v187). İşlev yoksa işlemler cihazda BEKLER (kaybolmaz) — önce adım 3'ün çalıştığını doğrulayın. | Sahip, Console | Bir tahsilat → durum ekranında gönderildi; `denetim` koleksiyonunda kayıt | Alanı `false` yap |
| 7b | (İsteğe bağlı, adım 3 yapıldıysa, v188) **Portal sunucuda**: aynı belgeye `portalSunucu` = `true`. Portal siparişini ve müşteri belgesini sunucu işler; yönetici bilgisayarı kapalıyken de müşteri güncel durumu görür. Uygulama ve kurallar eski yayın yolunu kapatır. | Sahip, Console | Test müşterisinden sipariş → `siparisler` belgesinde `alindi`; onayda müşteri "Onaylandı" görür | `portalSunucu` = `false` |
| 7d | (v192) **En düşük uygulama sürümü**: 7c ile birlikte `enAzSurum` (number) = `192`. Hatalı bir sürüm çıkarsa: yayın dalını önceki güvenli sürüme al + `engelliSurumler` (array) listesine hatalı numarayı ekle. `muhasebeModeli` ASLA düşürülmez (eski cihazları yeniden açar). | Sahip, Console | Eski sürümlü cihazda işlem → "reddedildi … surumEski" | `engelliSurumler`'den çıkar / `enAzSurum`'u önceki güvenli sürüme çek |
| 7c | (v191) **Muhasebe modeli zorunlu**: bütün cihazlar v191'de ve her cihazda "Gönderilmeyi bekleyen: 0" görüldükten sonra aynı belgeye `muhasebeModeli` (number) = `2`. Güncellenmemiş cihazın işlemi (kuyrukta bekleyen çevrimdışı işlemler dahil) kurallarda / işlevde reddedilir, dönüştürülmez; cihazda geri alınır, v191 cihazında içerik saklanır ve durum ekranında listelenir (`docs/DOVIZ-CARI.md` §10). | Sahip, Console | Eski sürümlü bir cihazda işlem → "reddedildi … modelEski" | Geri ALINMAZ — 0 yapmak eski cihazları yeniden açar (bkz. 7d, 40m P3) |
| 8 | (Aylar sonra, ayrı onaylı iş) Eski senkron kodunun uygulamadan kaldırılması ve eski `veri/*` belgelerinin dışa aktarılıp arşivlenmesi. | Geliştirme + sahip | — | Arşivden geri yükleme |

## Veri geçiş provası ve hatalı geçişte durma / geri dönüş (v188)
- **Ön denetim (otomatik, adım 4'ten önce):** kimliksiz ya da aynı kimlikli kayıt varsa geçiş BAŞLAMAZ (hiçbir şey yüklenmez, eski işaret yazılmaz);
  sebep listesi gösterilir. Uyarılar (900 KB üstü kayıt, eksi stok) onay metninde.
- **Yarıda kesilme:** yükleme parça parça ve idempotenttir; cihaz kapanırsa yeniden açılışta kaldığı yerden tamamlanır. Tekrar çalıştırma ve
  eski veriyle açılan ikinci cihazın katılımı çift kayıt üretmez (emülatör 40k R2, R4).
- **Karşılaştırma (adım 5):** kayıt sayıları (ürün, cari, satış, hareket, çek, iş emri, sipariş), lokasyon bazlı stok, kırık stok (bilinmeyen kova dahil),
  cari TL + USD, kasa, çek portföyü, kumaş — yönetici cihazında "Hareketler ↔ bakiyeler" + sunucu mutabakatı. Emülatör 40k R3 aynı karşılaştırmayı yapar.
- **Hatalı geçişte durma:** fark görülürse `eskiKapali` AÇILMAZ; her cihazda "Bulut 2'yi kapat" → eski 8 belge hiç değişmediği için cihazlar eski veriye
  döner (40k R5). Bulut 2 belgeleri silinmez (inceleme için kalır); düzeltmeden sonra geçiş yeniden yapılır (idempotent).

## `eskiKapali: true` olunca ne olur?
- Kurallar: `isletme/{iid}/veri/*` belgelerine **yazım reddedilir** (yönetici dahil), okuma açık. Bulut 2 işlemleri etkilenmez
  (emülatör testi `test/emulator/40e` E10: V28–V30).
- Uygulama (v181 ve sonrası): işletme belgesini her Bulut 2 açılışında okur ve işareti cihazda saklar. İşaret varken:
  "Bulut 2'yi kapat" reddedilir; eski senkron başlatılmak istenirse cihaz Bulut 2'ye geri döner (test 45 E6).
  Bulut 2'de olmayan bir cihaz eski senkronu açarken işareti okursa kendiliğinden Bulut 2'ye geçer.
- Eski sürüm (v181 öncesi) bir cihaz: eski belgelere yazamaz (veri bozamaz); "izin yok" hatası alır → güncellenmesi gerekir.

## Riskler ve önlemler
| Risk | Önlem |
|---|---|
| Geçiş sırasında bir cihaz çevrimdışıydı, eski kipte satış yaptı | Adım 5 gözlemi: `veri/*` son güncelleme zamanı. Cihaz açılınca `bulutMimari: 2` işaretini görür ve geçer; geçişten önceki yerel değişiklikleri yedekte kalır, elle kontrol edilmeli. |
| Kurallar yayınlanmadan geçiş yapıldı | Yeni yollara yazım reddedilir; durum ekranında "reddedilen" görünür, veri cihazda bekler. Önce adım 2. |
| `eskiKapali` erken açıldı (bir cihaz hâlâ eski kipte) | O cihazın yazımları reddedilir (veri bozulmaz, cihazda kalır). Cihazı güncelle/aç; gerekirse işareti geçici `false` yap. |
| Firestore belge sınırı (1 MB) | Bulut 2'de her kayıt ayrı belge; gömülü fotoğraflı büyük kayıt bekletilir ve fotoğraflar Storage'a taşınır (durum ekranı "📷"). |
| Maliyet | Eski: her işlemde ~1–2 MB belge yazımı. Bulut 2: işlem başına 3–5 küçük belge (~1 KB) — test 44 BİLGİ satırları. |
