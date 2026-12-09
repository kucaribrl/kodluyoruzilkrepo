# Bulut 2 — gerçek Firebase'e geçmeden önce kontrol listesi

Bu liste **işletme sahibi** içindir. Hiçbir madde uygulama tarafından kendiliğinden yapılmaz. Sıra önemlidir: bir madde
tamamlanmadan sonrakine geçmeyin. Geçişin kendisi (cihazları Bulut 2'ye almak, eski yolları kapatmak) için: `docs/GECIS-PLANI-bulut2.md`.

İşaretler: ☐ yapılmadı · ☑ yapıldı · **ENGEL** = bu yapılmadan canlıya geçilmez.

## 1. Firebase planı ve maliyet
- ☐ **ENGEL** Proje **Blaze** (kullandıkça öde) planında. Sunucu işlevleri (Cloud Functions) ücretsiz planda çalışmaz.
  Blaze olmadan güvenilir sunucu kipi (`sunucuZorunlu`) AÇILAMAZ; o durumda satış/fason/sipariş denetimi yalnız sonradan uyarı verir,
  reddetmez ve **mağazaya özel satış numarası verilmez** (satışlar "geçici" kalır). Stok eksiye düşmez kuralı kurallarda olduğu için yine geçerlidir.
- ☐ Google Cloud Console → Faturalandırma → **Bütçe ve uyarı**: aylık bir üst sınır (ör. 10 $) ve %50 / %90 / %100 e-posta uyarısı.
- ☐ Beklenen kullanım: işlem başına 3–5 küçük belge yazımı (~1 KB) + 1 işlev çağrısı. Eski sistemde her işlem 1–2 MB yazıyordu (test 44).
  Yeni cihaz katılımı bütün kayıtları bir kez okur (16 000 kayıtta ≈ 16 000 okuma).

## 2. Güvenlik kuralları (Firestore)
- ☐ **ENGEL** Emülatör testleri bu sürümde geçti mi: `40e` (kurallar), `40f` (gerçek uygulama), `40g` (sunucu işlevleri). Sonuçlar `docs/ILERLEME-bulut2.md`.
- ☐ `firestore.v2.rules` içindeki **sahip e-posta listesi** (`sahipMi`) doğru hesap(lar)ı içeriyor.
- ☐ Firebase Console → Firestore → Kurallar: mevcut kuralların bir kopyasını bilgisayara kaydet (geri dönüş için).
- ☐ `firestore.v2.rules` içeriğini yapıştır → **Yayınla**. Bu dosya eski kuralların TAMAMINI içerir; eski senkron aynen çalışmaya devam eder.
- ☐ Yayından sonra: bir mağaza ve bir yönetici cihazında uygulamayı aç, bir satış yap, hata yok.

## 3. İndeksler
- ☐ `firestore.v2.indexes.json` içindeki bileşik dizinler oluşturuldu (Console → Firestore → Dizinler, ya da `firebase deploy --only firestore:indexes`).
- ☐ (v193) `pazarOlay` (`magaza` artan + `guncel` azalan) dizini **Etkin** — yoksa Pazar analitiği hata vermeden sırasız okumaya düşer ve 500'den fazla oturumda en yenileri göstermez (staging'de doğrulandı). Dosyada artık `__name__` ile biten gereksiz dizin yok; dağıtım yarıda kalmaz.
  Oluşması dakikalar sürebilir; durum "Etkin" olmadan yeni cihaz katılımı yavaş kalır ya da hata verir.
- ☐ Tek alanlı dizinler (ör. iadelerde kaynak satış sorgusu `q_kaynakId`) Firestore'da kendiliğinden vardır; kapatılmadığını doğrula.

## 4. Sunucu işlevleri (Cloud Functions)
- ☐ **ENGEL** Kendi bilgisayarında: `node functions/hazirla.mjs` → `cd functions && npm ci` → `firebase deploy --only functions`.
- ☐ Console → Functions: `islemUygula`, `islemDenetle`, `mutabakat`, `portalSiparisAl`, `musteriYansit` görünüyor; bölge **europe-west1**.
- ☐ (v188) `firestore.v2.indexes.json` içindeki `k_satislar` ve `k_musSiparis` (`q_mid` artan + `q_tarih` azalan) dizinleri **Etkin** — `musteriYansit` bunlarla okur.
- ☐ Uygulamanın çağırdığı adres `https://europe-west1-<proje>.cloudfunctions.net/islemUygula` ve `/mutabakat` — tarayıcıdan bu adrese
  POST (giriş yapmadan) "unauthenticated" yanıtı vermeli (işlev ayakta, giriş istiyor).
- ☐ Yönetici cihazında Bulut 2 durum ekranı → "🔎 Sunucu mutabakatı" çalışıyor.
- ☐ İşlev günlüklerinde (Logs) hata yok.

## 5. Fotoğraflar (Storage)
- ☐ Firebase Storage etkin; `storage.rules` yayınlandı (yalnız giriş yapmış personel yükler).
- ☐ Bir ürüne fotoğraf ekle → başka cihazda görünüyor. (v204: Cloudinary kaldırıldı; eski Cloudinary fotoğrafları Ayarlar → Fotoğraf Depolama'dan Firebase deposuna taşınır.)
- ☐ Bulut 2 durum ekranında "📷 belge sınırını aşan kayıt" uyarısı YOK (varsa "Fotoğrafları buluta taşı").

## 6. Yedekleme (geçişten ÖNCE, sonra da düzenli)
- ☐ **ENGEL** Her mağaza cihazında Ayarlar → **yedek indir** (dosya bilgisayarda saklanır).
- ☐ **ENGEL** Firestore yönetilen dışa aktarma: `gcloud firestore export gs://<kova>/iq-yedek-<tarih>` (Blaze gerekir). Geri yükleme
  `gcloud firestore import …` ile yapılır — üretim verisinin ÜZERİNE yazar; yalnız gerçek felaket durumunda.
- ☐ (Önerilir) Firestore **zamana nokta geri dönüş (PITR)** açık: son 7 günün her dakikasına dönülebilir.
- ☐ Yedekten **prova**: dışa aktarılan veriyi emülatöre yükleyip (`firebase emulators:start --import`) uygulamayı onunla aç; mutabakat ✅.

## 6b. Eksi stok ve stok politikası (v183)
- ☐ **ENGEL** Geçişten önce yönetici cihazında Satışlar → "⚠️ Eksi stok" raporu incelendi. Eski "ön sipariş" kuralıyla eksiye düşmüş stoklar
  SİLİNMEZ / SIFIRLANMAZ; yeni kuralda bu satırlardan satış yapılamaz, yalnız stok girişi / sayım düzeltmesi yapılabilir. Her satır için gerçek
  sayım girilmeli (ürün kartı). Eski "ön sipariş" satışlar (mal bekleniyor) listesi ayrıca gözden geçirilmeli.
- ☐ Personele anlatıldı: stok yetmezse satış ekranı eksik kısmı **bekleyen siparişe** alır (stoktan düşmez, borç yazılmaz); siparişler
  Satışlar → "🕒 Bekleyen Siparişler" ekranından rezerve edilir, teslim edilir (teslim edilen kadar satış ve borç yazılır), iptal edilir.
- ☐ (v184) Kırık parça (tek beden) stoğu artık LOKASYON BAZLI. Çok lokasyonlu işletmede eski lokasyonsuz kırık stok ilk açılışta
  "❓ Bilinmeyen" kovaya geçer (satılamaz). **ENGEL değil ama yapılmalı:** Satışlar → 🕒 Bekleyen Siparişler → "✂️ Kırık stok" ekranında her
  "Bilinmeyen" satırı fiilen sayılıp yönetici tarafından doğru lokasyona aktarıldı ("lokasyona aktar"); kalan satır yok.

## 6d. Güvenilir sunucu kipi ve geçiş provası (v187)
- ☐ **ENGEL (sunucu kipi açılacaksa)** `sunucuZorunlu` açılmadan ÖNCE işlevler yayınlanmış ve bir yönetici cihazında bir tahsilat sunucudan
  geçmiş olmalı. İşlev yokken bayrak açılırsa işlemler cihazlarda BEKLER (kaybolmaz, yazılmaz) ve "⛔ Güvenilir sunucu işlevi bulunamadı" uyarısı çıkar —
  bu güvenli ama işletmeyi durdurur. Geri dönüş: bayrağı kapat; bekleyen işlemler cihazlar yeniden açılınca doğrudan yoldan gider.
- ☐ Sunucu kipi açıkken eski 8 belgeli senkrona da yazılamaz (kurallar). Eski sürüm cihaz kalmadığından emin olun.
- ☐ Kırık stok geçiş provası emülatörde gerçek verinin yedeğiyle yapıldı (`test/emulator/40i` sentetik veriyle; gerçek yedekle aynı adımlar:
  yükle → "Geçiş: bilinmeyen" → sayım gir → toplamlar korunuyor mu). Gerçek veride geçiş yalnız fiili sayımla yapılır.
- ☐ Portal: müşteri "Hesabım" ekranı canlı güncellenir. `portalSunucu` kapalıyken yönetici (admin) cihazı açık olmalı (portal siparişlerini ve müşteri belgesini admin yazar).

## 6e. Portal sunucuda — yönetici cihazı kapalıyken (v188)
- ☐ **ENGEL (portal sunucuya alınacaksa)** Önce işlevler (`portalSiparisAl`, `musteriYansit`) ve v188 dizinleri yayınlı (bölüm 3–4), bütün cihazlar v188.
- ☐ Console → Firestore → `isletme/{iid}` belgesine `portalSunucu` (boolean) = `true`. Bundan sonra: portal siparişini SUNUCU alır, müşteri belgesini
  ve sipariş durumunu SUNUCU yazar; uygulama (yönetici dahil) bu yazımları yapmaz, kurallar da reddeder → çift yayın / çift finansal hareket yok.
- ☐ Deneme: test müşteri hesabından bir sipariş → birkaç saniyede `siparisler` belgesinde `alindi` görünür; mağaza cihazında "Portal" listesinde çıkar;
  onaylanınca müşteri "Onaylandı" görür — yönetici bilgisayarı KAPALIYKEN.
- ☐ Yönetici cihazı "alınmamış portal siparişi" uyarısı verirse: işlev günlüklerine bak (işlev yok / hata). Geri dönüş: `portalSunucu` = `false`
  (eski yol: yönetici cihazı dinler ve yayınlar; bekleyen siparişler kaybolmaz).
- ☐ Maliyet izlenir: `musteriYansit` her işlemde çalışır (bayrak kapalıyken 1 okuma). Çok aktif portal müşterisinde satış başına birkaç yüz okumaya
  çıkabilir (`docs/ILERLEME-bulut2.md` → v188 Maliyet). Console → Usage ilk hafta günlük izlenir.

## 6f. Veri geçiş provası (v188)
- ☐ (v208) Geçiş düğmesi yok: giriş yapan yönetici cihazı ilk bağlantıda veriyi denetler — kimliksiz / aynı kimlikli kayıt varsa "⛔ Buluta bağlanma DURDURULDU",
  HİÇBİR şey yüklenmez. Listelenen kayıtlar düzeltilmeden bağlanılmaz. Eksi stok olduğu gibi taşınır.
- ☐ Prova emülatörde: `test/emulator/40m` (sentetik; v208'den beri geçiş = giriş yapan yönetici cihazının boş buluta otomatik ilk yüklemesi, denetim `otoSenkron` içinde; eski belgelerden taşıyan 40k kaldırıldı). Gerçek yedekle aynı adımlar emülatörde (gerçek Firebase'e dokunmadan) tekrarlanabilir:
  kayıt sayıları, stok, cari (TL + USD), kasa, çek, iş emri, kumaş toplamları kaynakla aynı olmalı.
- ☐ Yükleme yarıda kesilirse (ağ, cihaz kapandı): aynı cihazı yeniden aç — yükleme kaldığı yerden tamamlanır, çift kayıt olmaz. Başka cihazdan yeniden başlatma.

## 6a. Ön sipariş onayı ve sipariş türleri (v184)
- ☐ Personele anlatıldı: **stok gelince sistem kendiliğinden ayırmaz**; "🔔 stok geldi" bildirimi gelir, ayırmayı yalnız yönetici / ortak
  "✅ Ön Sipariş Onayları" ekranından yapar (kısmi / tam, ertele, reddet, geri al; geçmiş tutulur). Mağaza sipariş açar ama ayıramaz.
- ☐ Normal ön siparişte **ödeme alınmaz** (borç da yazılmaz); para alınacaksa sipariş "🧵 Özel üretim" olarak açılır (kapora = müşteri avansı,
  teslimde mahsup, kalan kapora ayrı iade). Eski ön ödemeli siparişler olduğu gibi kalır (yeniden sınıflanmaz).
- ☐ Portal onayında stok yetmezse "🕒 Siparişe çevir" çıkar (eskiden "yine de onayla → stok eksiye" vardı). Müşteri portalda "Bekleyen
  Siparişlerim"i görür (yönetici cihazı müşteri belgesini günceller).
- ☐ Üretim planı (planlanan üretim) fiziksel stok ya da rezervasyon DEĞİLDİR; iş emri ön siparişlerden hazırlanabilir (talep bir kez bağlanır).

## 6c. Satış numarası (v183)
- ☐ Güvenilir sunucu kipi açıldıktan sonra yapılan ilk satışların numarası `M01-<yıl>-000001` biçiminde geldi (Ayarlar'dan değil, satış fişinde görünür).
  Mağaza önekleri (M01, M02 …) ilk satış sırasına göre kalıcı atanır; istenirse sahip `sayac/_onek` belgesinde Console'dan değiştirebilir (ilk satıştan ÖNCE).
- ☐ Eski satışlar numarasız kalır (kendiliğinden numaralanmaz). Bağlantısız satışlar "⏳ geçici" görünür; bağlanınca kesin numara gelir.
- ☐ (v186) Yeni satışların TEKNİK kimliği uzun sayıdır (2026–2027 için 14 hane); ekranda müşteriye görünen numara mağaza numarasıdır.
  Eski satış kimlikleri ve bağlantıları değişmez.

## 6g. Personele anlatılacaklar (v189)
- ☐ Satış iptalinde çek silinmez: Çekler ekranında "🚫 İptal" olarak görünür, portföy toplamına girmez, üzerinde işlem yapılamaz.
- ☐ İade formunda "İade hangi lokasyonda kabul ediliyor?" — varsayılan satışın mağazası. Mal başka mağazaya getirildiyse orayı seçin; malı satış
  mağazasına göndermek için "Malı … gönder" kutusu ayrı bir transfer oluşturur (karşı mağaza teslim alır).
- ☐ Tahsilat / ödeme formunda "Para birimi" ve "Kur": dolar / euro ödemede tutarı o para biriminde girin, kuru kontrol edin. USD tedarikçinin borcu USD
  azalır. Kart tahsilatında POS seçin (banka, komisyon, valör POS'tan gelir).
- ☐ Teslim alınmış transferin malı satılmışsa transfer iptal edilemez; ekrandaki "Kalan mal için ters transfer" kullanılır.

## 6h. Çoklu para birimi (v190)
- ☐ Döviz kasası / bankası varsa Kasa → "+ Hesap" ile **para birimi seçilerek** açıldı (USD / EUR; sonradan değişmez). Eski hesaplar TL.
- ☐ Kur Ayarlar'dan güncel (son 7 gün). Güncel değilse tahsilat formu kuru boş getirir — personel kuru açıkça girer ("1 USD = ? TL").
- ☐ Yönetici "💱 Döviz geçiş incelemesi" listesini gözden geçirdi: TL bakiyesinde eski dövizli satış karşılığı olan cariler (otomatik düzeltme
  yok; gerekirse kurla açık mahsup kaydı).
- ☐ Personele anlatıldı: tahsilatta "Kapatılan borç" para birimi; farklıysa kur; mağaza farklı para biriminde mahsup yapamaz (yöneticiye kalır);
  çek / tahsilat silinmez, iptal edilir (ters kayıt); cari kartında TL / USD / EUR ayrı.
- ☐ `firestore.v2.rules` yeniden yayınlandı (v190: `bakiyeUSD` / `bakiyeEUR` tahsilat kuralı) ve işlevler (`node functions/hazirla.mjs` — `doviz.mjs` dahil).

## 6i. Bütün işlemler kendi para biriminde + eski cihaz engeli (v191)
- ☐ Her mağazada döviz nakit alınıyorsa o para biriminde kasa açık (yoksa USD / EUR nakit ödemeli satış KAYDEDİLMEZ — uygulama ne yapılacağını söyler).
  Döviz havalesi için o para biriminde banka hesabı; kart için POS'un banka hesabının para birimi doğru.
- ☐ Personele anlatıldı: farklı para birimindeki kasalar arası para → "Transfer" ekranında **döviz bozdurma** (kur zorunlu); bir carinin TL alacağını
  USD borcuna saymak → yönetici "💱 Para birimi mahsubu" (kur zorunlu); kapora / taksit başka para birimindeki kasaya alınırsa kur girilir.
- ☐ `firestore.v2.rules` yeniden yayınlandı (v191: `modelZorunlu()`, işlem `model` alanı) ve işlevler (`node functions/hazirla.mjs`, sonra deploy).
- ☐ **Bütün cihazlar v191'de** (Ayarlar'da `2026.07.24-191` ya da sonrası) VE her cihazın Bulut 2 durum ekranında "Gönderilmeyi bekleyen: 0".
- ☐ Ancak bundan SONRA sahip, Console → Firestore → `isletme/{iid}` belgesine `muhasebeModeli` (number) = `2` ekler. Bu andan sonra güncellenmemiş
  cihazın işlemi (kuyrukta bekleyen çevrimdışı işlemler dahil) sunucuda reddedilir, dönüştürülmez; cihazda geri alınır. Geri dönüş: alanı `0` yapmak
  (eski cihazlar yeniden yazabilir — yalnız acil durumda).
- ☐ Bayrak açıldıktan sonra birkaç gün yönetici cihazlarında Bulut 2 durum ekranı kontrol edilir: "Eski sürümle yapılmış … işlem" listesi varsa
  içerik cihazda saklıdır; işlem gerekiyorsa v191'de yeniden girilir.

## 6j. Canlıya geçiş öncesi son kontroller (v192)
- ☐ Kabul testleri `docs/KABUL-TESTLERI.md` K1–K22 mağazada denendi; hepsi "geçti".
- ☐ Gün sonu: yönetici her mağazada günü kaydetti (kapanış görüntüsü alınır); ertesi gün "🧮 Mağaza mutabakatı" her mağazada "Tutarlı".
  Fark çıkarsa kaynağı ekranda yazılıdır; DÜZELTMEDEN geliştiriciye iletin.
- ☐ `firestore.v2.rules` yeniden yayınlandı (v192: `enAzSurum`, `engelliSurumler`, işlem `uyg` alanı) ve işlevler (`node functions/hazirla.mjs`, deploy).
- ☐ Bütün cihazlar v192'de ve her cihazda "Gönderilmeyi bekleyen: 0". Sonra Console → `isletme/{iid}`: `muhasebeModeli` = 2 ve `enAzSurum` = 192.
- ☐ Eski cihazlardan kalan işlemler: yönetici Bulut 2 durum ekranı → "♻️ Eski işlemleri incele" (gerekirse cihazdan dosyayla dışa aktarılıp
  yöneticide içe aktarılır). TL olanlar kontrollü aktarılır; dövizliler elle girilir ve "Elle girildi — kapat" ile kapatılır.
- ☐ **GERİ DÖNÜŞ KURALI:** `muhasebeModeli` ASLA düşürülmez; `enAzSurum` geri dönüş dışında düşürülmez. Yeni bir sürüm hatalı çıkarsa:
  (1) yayın dalını önceki güvenli sürüme al, (2) Console'da hatalı sürüm numarasını `engelliSurumler` listesine ekle (o sürümde kalan cihazlar
  yazamaz, işlemleri kurtarma listesine düşer), (3) gerekirse `enAzSurum`'u önceki güvenli sürüme çek. Emülatör provası: `test/emulator/40m`.
- ☐ Yedek: geçişten hemen önce yönetici cihazında "Yedek indir" + Firestore dışa aktarma. Başarısız geçişte boş projeye yedekten geri yükleme
  bakiyeleri birebir getirir (40m P5).

### GO / NO-GO ölçütleri
GO için hepsi gerekir:
- otomatik testler (01–62, emülatör 39a–40m) ve CI yeşil — test 29'un bilinen 9 hatası dışında;
- K1–K22 geçti;
- birinci gün sonu mutabakatı her mağazada tutarlı;
- durum ekranlarında reddedilen / gönderilemeyen işlem yok;
- kurallar ve işlevler v192.

NO-GO: bunlardan biri eksikse ya da mutabakatta açıklanamayan bir fark varsa.

## 6k. Kırık parça ve satış düzeltmesi (v194, K2)
- ☐ **Sıra önemli:**
  1. Önce uygulama (v194) yayınlanır ve **bütün cihazlar v194'e geçer** (Ayarlar'da sürüm görünür).
  2. Sonra AYNI ANDA: `firestore.v2.rules` (v194, **satış aynası** `satisAynaAyni`) yayınlanır ve `isletme/iqbasics` → `enAzSurum` = 194 yapılır.
  - Kurallar v193 cihazlar açıkken yayınlanırsa: v193 mağaza / depo cihazının aynalı satışa yazımı (depo işareti, sipariş aşaması) reddedilir. Aynasız yazan v193 yönetici cihazının yazımı da reddedilir (koruma sessizce kalkmasın diye).
  - Sonuç: yönetici / ortak olmayan kullanıcı mevcut satışın tutarını ya da kalemlerini değiştiremez; işlem **bütünüyle** reddedilir. v193 ve önceki cihazlar kırık düzeltmesini iki işleme bölen eski yolu kullanır — `enAzSurum` onları kapatır.
- ☐ Personele anlatıldı: tek parça satışı satış formunda "✂️ Tek parça" ile yapılır. Kesinleşmiş satışın tutar / kalem / ödeme değişikliği mağazada **düzeltme talebi** olur; yönetici Panel → "📝 düzeltme talebi" kartından onaylar ya da reddeder.
- Davranış özeti (personel için):
  - Mağaza / depo satışın **yalnız sevkiyat notu, teslim durumu, depo işareti, fotoğrafı** gibi para ve stok etkisi olmayan alanlarını doğrudan düzenler.
  - Müşteri, tutar, iskonto / vade farkı / KDV / taşıma / ekstra, ödeme, kesik ve kalem değişikliği **talep** olur.
  - Talepten sonra satış değiştiyse (taksit tahsilatı, başka bir onaylı düzeltme, sevkiyat / teslim / depo durumu), yönetici o talebi onaylayamaz. Uygulama "talepten sonra değişmiş" der; talep reddedilir ve mağaza yeniden ister. Böylece eski veri yeni değişikliğin üzerine yazılmaz.
- **Bilinen sınırlar:**
  - Talepler satış kaydının içinde tutulur. Aynı satışa iki cihaz aynı anda talep yazarsa kayıt düzeyinde son yazan kazanır ve taleplerden biri düşebilir; hiçbir para / stok değişmez, yalnız talep yeniden istenir. Kalıcı çözüm ayrı bir talep listesidir.
- **Bilinen sınır (ücretsiz plan):**
  - Kurallar satış belgesinin JSON içeriğini okuyamaz; belge ile bakiye / stok arasındaki tutarlılığı yalnız ayna alanları üzerinden denetler.
  - Kurcalanmış bir istemciye karşı tam koruma ve aynası olmayan **eski (v194 öncesi)** satış belgelerinin korunması ancak güvenilir sunucu kipinde (Cloud Functions, `yetki.mjs`) sağlanır.
  - Eski belgeler, ilk v194 yazımından sonra korunur.

## 7. Uygulama sürümü
- ☐ Yayın dalı (GitHub Pages kaynağı) bu sürümü içeriyor; Ayarlar'da sürüm `2026.07.24-192` ya da sonrası.
- ☐ **Bütün cihazlar** güncellendi (uygulamayı kapatıp aç; eski sürüm cihaz eski yollara yazmaya devam eder).

## 8. Gerçek veriyle prova (önerilir, ENGEL değil)
- ☐ Gerçek verinin yedek dosyasıyla emülatörde (gerçek Firebase'e DOKUNMADAN) ilk yükleme denendi: yükleme tamamlandı, "Hareketler ↔ bakiyeler"
  doğrulaması ✅, durum ekranında reddedilen / gönderilemeyen yok. Eski kayıtlarda sunucu denetiminin red verdiği satış varsa önce incelenir.

## 9. Geçiş ve geri dönüş
- ☐ `docs/GECIS-PLANI-bulut2.md` adım 4 (geçiş), 5 (en az 7 gün gözlem: mutabakat + eski yol denetimi), 6 (`eskiKapali`), 7 (`sunucuZorunlu`).
- Geri dönüş, her adım için:

| Adım | Geri dönüş |
|---|---|
| Kurallar yayını | Kaydedilen eski kuralları yeniden yapıştır |
| İşlev yayını | `firebase functions:delete islemUygula islemDenetle mutabakat portalSiparisAl musteriYansit` (önce `portalSunucu` = `false`) |
| `portalSunucu: true` | Alanı `false` yap (yönetici cihazı yeniden dinler / yayınlar) |
| Geçiş (cihazlar Bulut 2'de) | Her cihazda "Bulut 2'yi kapat" (yalnız `eskiKapali` yokken); veri gerekirse cihaz yedeğinden |
| `eskiKapali: true` | Alanı `false` yap |
| `sunucuZorunlu: true` | Alanı `false` yap (işlemler yine kurallarla doğrudan yazılır) |
| Veri bozulması | PITR ile dakikası seçilerek geri dön ya da yönetilen dışa aktarmadan içe aktar |
| `muhasebeModeli: 2` | **Geri alınmaz** (0 yapmak v190 öncesi cihazların TL'ye çevrilmiş kayıt yazmasını yeniden açar — 40m P3) |
| Hatalı yeni sürüm (ör. 193) | Yayın dalını 192'ye al + `engelliSurumler: [193]`; gerekirse `enAzSurum` = 192 (40m P4) |
| Başarısız geçiş | Boş projeye yedekten geri yükleme (40m P5) ya da cihazlarda "Bulut 2'yi kapat" (eskiKapali yokken) |

## Canlıya geçişi ENGELLEYEN bilinen eksikler (bu sürüm)
Ayrıntı ve güncel durum: `docs/ILERLEME-bulut2.md` → "Bilinen sınırlar". Rapor sonunda da listelenir.
