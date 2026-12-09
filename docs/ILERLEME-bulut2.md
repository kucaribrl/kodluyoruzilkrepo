# BULUT 2 — yeniden yapılandırma ilerleme kaydı

Son güncelleme: 2026-11-30 · dal `claude/busy-einstein-wxx9a9` · uygulama v190

## Amaç
Eski senkron (8 büyük Firestore belgesi `isletme/{iid}/veri/{domen}`, bütün belge `set()`) yerine çok cihazlı,
çevrimdışı güvenli, ölçeklenebilir mimari. Eski mimaride ölçülen hatalar (test/emulator/39d): S2b dinleyici geri
yazması + domenler arası tutarsızlık, S2c çevrimdışı eski belgenin üzerine yazması, S2e çakışmada bakiye kaybı.

## Yeni veri modeli (`isletme/{iid}/…`)
| Yol | İçerik | Değişme kuralı |
|---|---|---|
| `islemler/{id}` | değişmez işlem: `etki {anahtar: tamsayı fark}`, `anahtarlar`, `kayitlar`, `tur`, `kesik`, `cariAnahtar`, `kasaAnahtar`, `kul`, `zaman` | yalnız BİR KEZ oluşturulur; güncelleme/silme yok |
| `ozet/{anahtar}` | `deger` (kuruş / binde bir adet), `son`, `t`, `z` | yalnız aynı toplu yazımdaki YENİ işlemin etkisi kadar (increment) |
| `k_{liste}/{id}` | `j` = kaydın JSON'u (bakiye/stok HARİÇ), `q_*` sorgu alanları, `_op`, `z` | yalnız yeni işlemle birlikte |
| `ayar/{alan}` | `j`, `_op`, `z` | yalnız yeni işlemle birlikte |

Anahtarlar: `c|{cari}|bakiye|bakiyeUSD|kesikToplam` · `h|{hesap}|bakiye` · `u|{ürün}|{r:rid|a:ad|-}|{lok|-}` · `m|{hammadde}|…`.
Hiçbir koleksiyon büyüyen tek belge değildir (1 MiB sınırı mimari olarak aşılmaz; tek kayıt > 900 KB ise gönderilmez ve durum ekranında görünür).

## Dosyalar
- `js/bulut2/cekirdek.mjs` — saf mantık: özet/kayıt çıkarma, fark → işlem, parçalama (≤400 yazım), doğrulama, rol tablosu (kurallarla aynı).
- `js/bulut2/motor.mjs` — yakala → kalıcı kuyruk (localStorage) → idempotent gönderim → yeniden deneme; gelen veriyi GERİ YAZMADAN uygular; katılımda sayfalı okuma; `sonZ` ile yalnız sonrası dinlenir.
- `js/bulut2/firestore-adaptor.mjs` — compat SDK ile tek Firestore katmanı (toplu yazım, dinleyiciler, sayfalı okuma, doğrulama okumaları).
- `js/bulut2/bellek-sunucu.mjs` — testler için kuralların değişmezlerini uygulayan bellek sunucusu.
- `firestore.v2.rules` — `firestore.rules`'un TAMAMI + BULUT 2 kuralları (YAYINLANMADI). `firestore.v2.indexes.json` — gereken bileşik dizinler.

## Testler (son sonuç, v190)
- CI (bellek sunucusu / gerçek index.html): 40 çekirdek 54/54 · 41 uygulama 20/20 · 42 denetim 20/20 · 43 çok lokasyon 10/10 · 44 performans 6/6 ·
  45 ekranlar 8/8 · 46 üretim 22/22 · 47 satış bütünlüğü 62/62 · 48 sipariş/stok/numara/beden 60/60 · 49 onay/kırık/portal 39/39 · 50 stres 16/16 ·
  51 kimlik stresi 16/16 · **52 işletme simülasyonu 39/39** (v190 20. bölüm) · 53 portal saf mantık 10/10 · 54 finans / stok bütünlüğü 20/20 ·
  **55 çoklu para birimli cari 34/34** (yeni; düzeltmeden önce kırmızı) · **56 döviz sunucu denetimi 13/13** (yeni).
- Emülatör (yerel, gerçek SDK; gerçek Firebase'e 0 istek): 40e kurallar 81/81 · 40f gerçek uygulama 25/25 · 40g Cloud Functions 43/43 ·
  40h portal iki müşteri cihazı 20/20 · 40i kırık stok geçiş 20/20 · 40j portal sunucuda 22/22 · 40k veri geçiş 20/20 · **40l döviz cari eski kayıt + kurallar 19/19** (yeni).
- Eski paket 01–39: hepsi geçti (01, 32, 36 v190 davranışına göre güncellendi); 29 bilinen 37/9 (T6 T7 T8 T9 T10 T11 T15 T30 T38, değişmedi), 31 T40 geçti.
- Ölçüm: test 52 işletme günü 86 işlem (3'ü bilinçli red), 421 belge yazımı (ort. 5,1, en çok 43); tahsilat 4, satış 4 belge yazımı (44);
  save() Bulut 2 açık ortanca 96 ms (kapalı 65 ms, 2,9 MB veri).
- Önceki sürüm sonuçları (v186): 50 stres 16/16 — 8 cihaz aynı cihaz numarasıyla 1 200 000 teknik kimlik → 0 tekrar; portal dürüst / zorla /
  eşzamanlı onay → eksi stok yok; 60 rastgele kırık işlemde korunum.
- Ölçüm (49 P1): onay / geri al ≤ 6 belge yazımı, stok geldi bildirimi ≤ 3, seri dönüşümü ≤ 7, beden transferi ≤ 5, portal → sipariş ≤ 6.

## Uygulamaya bağlama (index.html v176)
- Cihaz bayrağı `iq_bulutMimari=2`; yönetici "Bütün cihazları Bulut 2'ye geçir" (Ayarlar → Canlı Bulut) → yedek alınır, eski ayar belgesine
  `bulutMimari:2` işareti yazılır, eski cihazlar işareti görünce kendiliğinden geçer.
- `save()` → `_b2Yakala()` → motor.yakala: her eylem tek işlem. Eski yollar (`canliBaslat`, `canliYaz`, `canliYazHemen`, `canliGonder`, `otoSenkron`)
  Bulut 2'de işlemsiz → aynı işlem iki sisteme yazılmaz (test 41 A2, 40f'de `veri/*` yazım sayacı 0).
- Tür etiketleri: tahsilat (kesik dahil, kuruşa yuvarlanır), çek/POS tahsilatı, satış, satış düzeltmesi, iade, transfer teslim/iptal, satış iptali.
  Teslim ve iptal kimlikleri kayıttan türetilir → iki cihaz aynı işlemi yaparsa ikincisi reddedilir.
- Durum ekranı (`bulut2DurumAc`) + rozet (`b2-rozet`): bekleyen / reddedilen / gönderilemeyen işlemler, neden, yeniden dene, vazgeç,
  hareket ↔ bakiye doğrulaması (yönetici). `sw.js` modülleri çevrimdışı önbelleğe alır.

## Sunucu tarafında garanti edilenler (firestore.v2.rules)
- İşlem değişmez; aynı işlem kimliği ikinci kez uygulanamaz.
- Özet yalnız işlemin bildirdiği fark kadar değişir; işlemsiz bakiye/stok değişimi reddedilir; işlemin ilk 8 anahtarı aynı yazımda güncellenmiş olmalı.
- Yönetici/ortak dışı roller: en çok 8 anahtar; kasa yalnız tahsilat/satışta artar; tahsilatta kasa artışı = cari düşüşü − kesik
  (sunucuda öteki anahtarın farkıyla denetlenir); cari yalnız tahsilatla (ya da çek/POS kaydıyla) azalır; lokasyon sınırı (`kullanicilar/{uid}.lokler`).
- Okuma sınırları: mağaza kasa bakiyesini okuyamaz (hesap listesini okur), başkalarının işlemlerini okuyamaz.

## İşlem türleri ve sunucu denetimi (v177)
- Her eylem kendi türüyle gider (`ISLEM_TURLERI`): tahsilat, tahsilatCek, satis, iade, transfer, stok, uretim, cekTahsil, posTahsil,
  cekOdeme, cekCiro, cekKarsiliksiz, alim, kumasAlim, hesapAc, virman, genel. Tür bağlamı `_B2_TUR` tablosuyla ekran fonksiyonlarına
  bağlanır (yalnız Bulut 2 açıkken; kapalıyken hiçbir fonksiyon sarılmaz).
- `js/bulut2/denetim.mjs` (saf; istemci, test ve sunucuda AYNI kod) beklenen etkiyi kayıtlardan yeniden hesaplar:
  K1 kasa = kasa hareketleri (her tür) · K2 cari = tahsilat/ödeme/alım/ciro hareketleri + yeni satış/iade · K2b çek/POS tahsilinde cari
  yalnız kur farkı kadar · K3 stok = satış/iade/transfer kalemleri (renk adı → rid ürün kaydından) · K4 tür sınırı (ör. üretim kasaya dokunamaz).
- `functions/index.js` (YAYINLANMADI): `islemDenetle` her yeni işlemi sunucuda denetler → `isletme/{iid}/denetim/{işlem}`
  (istemci yazamaz, yalnız yönetici okur); `mutabakat` (yalnız onaylı yönetici) bütün işlemlerden özetleri yeniden hesaplar.
  Uyuşmazlık uygulamada yönetici rozetinde ve durum ekranında görünür. Uyuşmazlık işlemi GERİ ALMAZ (çevrimdışı-öncelikli mimari).
- Ortak kod `node functions/hazirla.mjs` ile `functions/bulut2/` altına kopyalanır (depoya girmez).
- Testler: 42 (CI) 20/20 — gerçek uygulama işlemleri denetimden "tamam", bozulmuş işlemler "uyusmaz"; 40g (emülatör: Firestore + Auth +
  Functions) 17/17 — gerçek uygulama + tetikleyici + mutabakat + yetki; emülatörün dışarı çıkma girişimleri denetimli vekilde reddedildi.

## Çok lokasyon, performans ve ekranlar (v178)
- Test 43 (CI): merkez + iki mağaza + depocu aynı anda — eşzamanlı satış ve çevrimdışı tahsilat (kendi kasalarına), depo→mağaza transfer +
  satış + teslim, merkez iadesi, tedarikçi ödemesi → dört cihaz aynı değerde; bütün işlemler denetimden geçer. Bulunan ve düzeltilen hata:
  katılan cihaz kendi seçtiği mağazayı (iq_aktifLok) kaybediyordu (lokasyonlar henüz gelmemişti) → veri gelince yeniden uygulanır.
- Test 44 (CI) ölçümleri (2000 ürün × 2 renk × 3 lokasyon, 10000 hareket, 4000 satış; 2,9 MB):
  | ölçüm | eski mimari | Bulut 2 |
  |---|---|---|
  | tahsilat yazımı | bütün cari + kasa belgeleri ≈ 1,0 MB | 5 küçük belge ≈ 0,8 KB |
  | satış yazımı | ≈ 1,9 MB | 5 belge ≈ 1,0 KB |
  | transfer yazımı | ≈ 0,8 MB | 3 belge ≈ 0,7 KB |
  | yeni cihaz katılımı | 8 büyük belge | sayfalı okuma ≈ 2,4 sn (28000 belge) |
  | yeniden açılış | — | katılım tekrarlanmaz; yalnız aradaki değişiklik |
  | save() | ≈ 63–110 ms | ≈ 190–220 ms (fark yakalama dahil) |
  Yapılan iyileştirmeler: kayıt belgesine yerel damga `_m` yazılmaz (tahsilatta cari/kasa kaydı boşuna yeniden yazılıyordu: 7 → 5 yazım);
  değişmeyen kayıt/özet yeniden hesaplanmaz (damga önbelleği); gelen pakette dizin (katılım 24,6 sn → 2,4 sn).
- Test 45 (CI): Bulut 2 açıkken bütün ana görünümler ve temel formlar iki cihazda; sayfa hatası yok.
- Kayıt numarası sayacı (seq) buluttan gelince anahtar bazında BÜYÜK olan alınır (geri gitmez) — test 40 SK1.
- Hızlandırmanın kendi hatası yakalandı ve düzeltildi: buluttan gelen bakiye kaydın damgasını değiştirmediği için özet önbelleği eski değeri
  kullanıyor, sonraki işleme HAYALET fark ekliyordu (test 43 + sunucu denetimi yakaladı) → gelen değer önbelleği geçersiz kılar (test 40 C12).

## Üretim, gider/ortak harcama/gün sonu, fason takipçi yetkisi (v179)
- Üretim akışı Bulut 2'de: iş emri açılışı (kumaş/malzeme düşümü) → durak teslimi (kesim, fason, ütü; fason borcu) → mamul depoya giriş
  → (gerekirse) iptal. Her adım "uretim" türüyle; AYNI adım iki cihazda işlenemez — işlem kimliği iş emrinden türetilir:
  `dtk-{ie}-{durak}-{önceki toplam}` (teslim), `ies-{ie}` (stoklama), `iei-{ie}` (iptal). İkinci cihazın işlemi kurallarca reddedilir.
- İzlenebilirlik: stoklamada iş emrine `stokGiris {lok, urunId, toplam, satirlar[{ad, adet}], tarih}` yazılır. `_isEmriStoklaCommit`
  parmak iziyle korunduğu için (test 30 T17, test 32 T42) DEĞİŞTİRİLMEDİ: Bulut 2'de dıştan sarılır (`_b2UretimSar`). İlk denemede fonksiyonun
  içine eklemiştim → koruma testleri kırıldı ve test 29 imzası 37/9'dan 36/10'a kaydı; geri alındı, test 29 yine birebir 37/9.
- Sunucu denetimi K5: mamul girişi = stok giriş satırları; üretimde hammadde yalnız düşer (iptal hariç); cari yalnız iş emri duraklarındaki
  FASON carilere; kasa yasak. K6: ortak harcama kaydı tutarı = kasa çıkışı. Gün sonu (yalnız sayım) para/stok anahtarına dokunamaz;
  gider/gelir yalnız kasa (hareketle).
- Yeni türler: gunSonu, gider, gelir, ortakHarcama (gerçek ekranlar: gunSonuKaydet, kaydetKasaHareket, duzenliGiderIsle, kaydetHarcama).
- Fason takipçi (en az yetki; kurallar + istemci rol tablosu): YALNIZ "uretim" türündeki işlemde → hammadde düşümü (iptalde geri), kendi
  lokasyonuna mamul girişi (düşüm yok), FASON tipindeki carinin borcu; hammadde/ürün kartını yalnız üretim işlemiyle yazar; YALNIZ fason
  cari kayıtlarını okur (süzgeçli sorgu, bakiye okunmaz). Kasa, satış, müşteri carisi yok. Bulunan hata: eskiden bu rolün hammadde ve fason
  borcu değişiklikleri buluta HİÇ gitmiyordu (izin tablosu yazmayı engelliyordu, sessizce kayboluyordu); ayrıca cihaz fason carisini
  okuyamadığı için borç hiç hesaplanmıyordu.
- Fason takipçi fason borcunu YALNIZ aynı işlemde bir iş emri kaydı yazılıyorsa değiştirebilir (kural; tutarın kendisi kurallarca
  denetlenemez → sunucu denetimi K5 fason üyeliğini denetler; tutar doğrulaması henüz yok). Emülatör 40f F5: gerçek uygulamada fason
  takipçinin teslimi ve stoklaması kurallardan geçer, iş emrisiz borç girişimi reddedilir, yeni müşteri kaydı buluta hiç gönderilmez.
- Kısmi uygulama denetimi yönetici dışı rollerde 8 → 12 anahtar (çok renkli iş emri kumaş düşümü 8'i aşabiliyordu).
- Testler: 46 (CI) 15/15 — iki cihaz çevrimdışı aynı teslim/stoklama/iptal BİR kez; emülatör 40e 55/55 (V22–V27 fason takipçi),
  40f 17/17 (F5 gerçek uygulama fason takipçi), 40g 17/17 (bir çalıştırmada Firestore emülatörü başlangıçta çıkış kodu 1 ile kapandı;
  tek başına yeniden çalıştırmada geçti — emülatör başlangıç kararsızlığı, kod değil).
- CI #90 başarısızlığı: test 18 (gün sonu) dış ağı engellemiyordu; uygulama açılışta gerçek kuru internetten çekip testin sabit kurunu
  ezdi (ortama bağlı, eskiden beri var olan kararsızlık; benim değişikliğimden DEĞİL). Test 18, 09 ve 15 artık dış ağı engeller.

## Güvenilir sunucu işlem katmanı (v180)
- `functions/index.js → islemUygula` (callable, YAYINLANMADI): istemci işlemi tek Firestore TRANSACTION içinde uygulanır:
  aynı kimlik varsa "zaten" → kullanıcı rolü + kayıtların ÖNCEKİ hali + kasa/cari/ürün belgeleri okunur → `js/bulut2/yetki.mjs`
  (kuralların JS karşılığı) + `denetim.mjs` (önceki halle kesin K7/K8) → biri tutmazsa HİÇBİR ŞEY yazılmaz → işlem + özet artışları +
  kayıtlar + ayarlar + denetim belgesi atomik yazılır. Sonradan uyarı değil, ÖNCEDEN ret.
- Kip: işletme belgesinde `sunucuZorunlu: true` (yalnız sahip Console'dan açar) → kurallar istemcinin doğrudan işlem yazmasını reddeder
  (yönetici dahil); uygulama işletme belgesini okuyup (çevrimdışıysa son bilinen değer) adaptörü sunucu kipine alır.
- Çevrimdışı: işlem uygulamanın kalıcı kuyruğunda bekler, bağlantı gelince (ve `online` olayında) AYNI kimlikle gönderilir; ikinci gönderim
  "zaten". Sunucu kipinde SDK gecikme telafisi olmadığından motor bekleyen işlemlerin farkını gelen özetlerin üstüne ekler ve bekleyen
  kayıtları gelen eski sürümle ezmez. Ret ya da başka cihazca uygulanmış kimlikte etkilenen belgeler sunucudan yeniden okunur
  (`yenidenOku`); rolün okuyamadığı özetlerde retten sonra yerel fark geri alınır.
- K7 (önceki halle, kesin): fason borcu farkı = durak borç farkı; borç = ücret × gelen × çarpan; gelen artışı = yeni teslimler; gelen yalnız
  defolu iadede azalır; fason takipçi ücreti değiştiremez. K8: defolu iadede mamul düşümü = iade kaydı (stokDus), kasa/hammadde yok.
- Yeni akışlar: **fason ödemesi** (kaydetOdeme, fason cari → `fasonOdeme`), **fasona defolu iade** (uretimDetay → "↩️ Fasona defolu iade";
  gelen ve borç düşer, isteğe bağlı mamul stoktan çıkar; `fdi-{ie}-{durak}-{sıra}` kimliği → iki cihazda bir kez).
- Testler: 40g (emülatör, Functions) 26/26 — G5 sunucu kipi + gerçek tahsilat + doğrudan yazım reddi · G6 gerçek fason teslimi kabul,
  şişirilmiş fason borcu RED (hiçbir şey yazılmaz) · G7 iki cihaz çevrimdışı aynı teslim → bir kez · G8 gerçek defolu iade, stoğu düşmeyen
  sahte iade RED · G9 fason ödemesi. Test 46 (CI) 18/18 — defolu iade ve fason ödemesi iki cihaz.

## Büyük veri hızı, fotoğraflar, eski yolların kapatılması (v181)
- **Artımlı yakalama** (`cekirdek.artimliFark`): `save()` her seferinde 16 000 kaydı ve 12 000 özeti baştan taramıyor; damgası (`_m`) ve nesnesi
  değişmeyen kayıt atlanır, yalnız değişen/yeni/silinen kayıtların JSON'u ve özet anahtarları hesaplanır. Tam tarama (`goruntu`+`fark`) başvuru
  olarak kaldı; test 40 C14 300 rastgele değişiklikte (bakiye, stok, lokasyon, yeni/silinen kayıt, renk ekleme, ayar), ilk çalıştırmada ve
  yedekten dönüşte (aynı damga, yeni nesne) iki yöntemin BİREBİR aynı sonucu verdiğini, C15 iki cihazda sunucu = A = B olduğunu sınar.
  `_damgala` artık kesin artan damga verir (aynı milisaniyedeki iki kayıt da görünür).
  Ölçüm (test 44 verisi, 2000 ürün × 2 renk × 3 lokasyon + 10 000 hareket + 4 000 satış): değişiklik yokken yakalama 82 → 11 ms,
  değişiklikle 104 → 35 ms; `save()` Bulut 2 açık 185 → 108 ms (kapalı 66–80 ms; kalan fark çoğunlukla localStorage yazımı ve eski `_damgala`).
- **Taban günlüğü**: her kayıtta 1+ MB'lık taban kopyası yerine küçük değişiklik günlüğü yazılır (3 sn sonra / 200 kayıtta tam kopya);
  çökme sonrası günlükten kurulur, aynı değişiklik ikinci kez gönderilmez (C13).
- **Belge sınırı**: 1 MiB'ı aşan kayıt (gömülü base64 fotoğraf) işlemden AYRILIR ve bekletilir; işlemin stok/bakiye etkisi gider. Uygulama
  fotoğrafları sessizce Firebase Storage'a (ya da Cloudinary) taşır, kayıtta bağlantı kalır, bekletilen kayıt küçülünce kendiliğinden gider
  (rozet "📷", durum ekranında "Fotoğrafları buluta taşı"). 40f F6: Storage emülatöründe depodaki `storage.rules` ile uçtan uca.
- **Eski yolların kalıcı kapatılması**: `firestore.v2.rules` → işletme belgesinde `eskiKapali: true` iken eski 8 belgeye (`veri/*`) yazım
  REDDEDİLİR (yönetici dahil; okuma açık). Eski sürüm cihaz ya da eski kipe dönmeye çalışan cihaz Bulut 2 işlemlerini eski belgelere ikinci kez
  yazamaz (40e E10 V28–V30). Uygulama işareti okuyup saklar: "Bulut 2'yi kapat" reddedilir, eski senkron başlatılırsa cihaz Bulut 2'ye döner (45 E6).
- **Geçiş gözlemi**: `functions/mutabakat` eski belgelerin son yazım zamanını da döner; geçişten (`veri/ayar.bulutMimariZaman`) sonra yazılan
  belge "hâlâ eski kipte cihaz var" uyarısı verir (40g G4; yönetici ekranı 45 E5b). Adım adım plan: `docs/GECIS-PLANI-bulut2.md`.
- Üretim uçtan uca: test 46 Ü8 GERÇEK iş emri açılış formundan (formIsEmri → kaydetIsEmri) durak teslimine ve mamul depoya girişe kadar.

## Satış bütünlüğü — güvenilir sunucuda K9 (v182)
- `js/bulut2/satis.mjs` (denetim.mjs → K9), uygulamanın satış hesabının birebir karşılığı:
  - **Satır / toplam**: her satırın ürünü, rengi (ad + rid aynı renge ait), seri adedi (tam sayı), adet, fiyat (≥ 0), kırık seri bedenleri;
    iskonto (0–100), vade farkı, KDV, taşıma, ekstralar; para birimi (TL'de kur 1); tutar = satırlardan yeniden hesaplanan toplam;
    ödenen = ödeme satırlarının TL toplamı / kur (+ ödenmiş taksit); kesik ≤ kalan borç.
  - **Etki** (önceki halle, yalnız sunucuda): yeni satış, düzeltme, iptal (ödenmiş taksit dahil), iptali geri alma, taksit tahsilatı, iade
    (kaynak satış + öteki iadelere göre fazla iade yok, fiyat/iskonto/KDV/kur kaynakla aynı), iade geri alma, eski biçim satışın iptali.
    Beklenen cari / kesik / kasa / stok (ürün+renk, satışın lokasyonu) farkı, çek/POS kaydı ve kasa hareketi işlemin bildirdiğiyle
    karşılaştırılır; açıklanamayan her anahtar (başka cari, hammadde, başka lokasyon) RED. Aktif satış kaydı silinemez.
  - **Eşzamanlı değişiklik / kimlik çakışması**: cihaz her kaydı gördüğü önceki sürümle (özet) gönderir; sunucudaki sürüm farklıysa satış
    değişikliği reddedilir (aynı satışı iki cihaz farklı değiştirirse ikincisi; aynı numarayla başka satış). Cihaz red sonrası buluttaki hale döner.
  - **Eksi stok** (v182): o sürümde eksiye düşüren satış kabul edilip uyarı üretiliyordu — **v183'te iş kararıyla değişti**: stok eksiye düşmez (aşağıda).
- İşlem türleri: `satisDuzelt`, `satisIptal`, `satisGeriAl`, `iadeIptal` (kurallar + yetki aynı para kuralıyla); onay penceresinden sonra kaydedilen
  işlemlerde tür bağlamı korunur. Sunucu kipinde işlemler SIRAYLA gönderilir (önceki halle denetim ardışık değişikliklerde haksız red vermesin).
- Testler: **47** (CI) 62/62 — 44 saf senaryo (veresiye, kısmi, döviz, iskonto/KDV/taşıma/ekstra, kesik, çek, POS, düzeltme, iptal, geri alma,
  taksit, iade, nakit iade, fazla iade, iade geri alma, eski kayıt, eşzamanlı değişiklik, kimlik çakışması, eksi stok; 16 sahte işlem RED ve
  sunucuda hiçbir etki yok) + gerçek satış ekranı iki cihaz (alan doldurma / tıklama / onay pencereleri; eşzamanlı son stok satışı; aynı satışın
  eşzamanlı değişikliği; sahte işlem). Denetim kapatılınca 30 test kırmızıya döner (testin gerçekten hata yakaladığı sınandı).
  **40g** G10: gerçek Cloud Functions ile ekrandan satış K9'dan geçer; şişirilmiş satış ve fazla iade sunucuda RED; iki cihaz eşzamanlı son stok →
  ikisi kabul + eksi stok uyarısı. Mevcut akışlar (41, 43, 45, 46) sunucu denetimi açıkken de haksız ret almadan geçti.
- Yayın öncesi kontrol listesi: `docs/YAYIN-ONCESI-KONTROL.md`.

## Stok, bekleyen sipariş, satış numarası, beden bazlı stok (v183)
**İş kararı: fiziksel stok hiçbir ürün, renk, beden ya da lokasyon için eksiye düşmez.** Eski "ön sipariş" (stoğu eksiye düşüren satış) kaldırıldı.

Veri modeli (yeni / değişen):
| Alan | Ne | Nerede |
|---|---|---|
| `u\|ürün\|renk\|<lok>` | satılabilir (kullanılabilir) stok | özet (değişmedi) |
| `u\|ürün\|renk\|<lok>~R` | o lokasyonun REZERVE stoğu (siparişe ayrılmış) — kayıtta `renk.rezerve[lok]` | özet (yeni kova) |
| `u\|ürün\|renk\|~K:<beden>` | KIRIK PARÇA (seriden kopmuş tek beden) — kayıtta `renk.kirik[beden]`; uygulamanın veri modelinde lokasyonsuz | özet (yeni kova; önceden yalnız kayıt içindeydi, sunucu göremiyordu) |
| `musSiparis/{id}` | bekleyen sipariş: müşteri, lokasyon, satırlar {ürün, renk/rid, beden?, fiyat, istenen, teslim, rezerve}, ön ödeme, teslimler, durum | kayıt (satış domeni) |
| `satislar.no`, `noZaman` | mağazaya özel kesin satış numarası (yalnız sunucu yazar) | kayıt |
| `satislar.siparisId` | siparişten teslimle oluşan satış | kayıt |
| `hareketler.siparisId` | siparişe bağlı ön ödeme tahsilatı | kayıt |
| `sayac/{lok}-{yıl}[-I]`, `sayac/_onek` | numara sayaçları ve mağaza önekleri (M01, M02…) — istemci okuyamaz/yazamaz | sunucu |

Kurallar / sunucu (atomik, reddedilen işlem hiçbir şey bırakmaz):
- `firestore.v2.rules`: ürün stok anahtarı (fiziksel, rezerve, kırık) **yönetici dahil** eksiye düşürülemez; eksideki eski stok yalnız artabilir;
  tek istisna yöneticinin toplu ilk yüklemesi (eski veri olduğu gibi taşınır, sıfırlanmaz). Rezerve kovası lokasyon yetkisine bağlı.
  `functions/islemUygula` aynı kuralı transaction içinde önceki değeri okuyarak uygular ve `kod: 'stok'` ile reddeder.
- **K10** (`js/bulut2/siparis.mjs`): sipariş satırları geçerli (ürün, renk ad+rid, beden, seri tam sayı), müşteri/lokasyon/satırlar değişmez,
  teslim yalnız artar ve aynı işlemde siparişe BAĞLI satış kaydıyla olur, rezerve ≤ kalan ve rezerve kovasındaki fark = satırların rezerve farkı,
  ön ödeme = bağlı tahsilat, durum satırlardan hesaplanan, iptal geri alınmaz / iptal edilen değişmez, sipariş silinmez.
- **K9** genişledi: siparişten gelen satış rezerveden düşebilir; **kırık seri kesin**: çıkışta seri `rr.boz` kadar düşer, her beden
  `boz × seri içeriği − satılan` kadar değişir; iptalde bozulan seri en çok `rr.boz` kadar yeniden tamamlanır. Kırık satırda beden bazlı iade.

Durum geçişleri: `bekliyor` → (rezerve) `kismen_hazir` / `hazir` → (teslim) `kismen_teslim` → `tamamlandi`; her aşamadan `iptal`
(rezerve satılabilir stoğa döner; ön ödeme müşteri ALACAĞI olarak kalır). Satış = teslim edilmiş mal: borç ve stok düşümü yalnız teslim kadar.

Akışlar (gerçek ekranlar):
- Satış ekranı: renk satırında "kullanılabilir · rezerve"; stok yetmezse onay penceresi → stokta olan SATIŞ, kalanı BEKLEYEN SİPARİŞ (aynı kayıtta);
  hiç stok yoksa yalnız sipariş (+ tek satır nakit/havale ön ödeme); "🕒 Sipariş olarak kaydet" düğmesi. Düzeltmede stok yetmezse kaydedilmez.
- Satışlar → "🕒 Bekleyen Siparişler": liste, detay (istenen / teslim / rezerve / kalan / şimdi karşılanabilir, ön ödeme, müşteri bakiyesi),
  🔒 Rezerve et, 🔓 Rezervi bırak, 🚚 Teslim et (kısmi), 💵 Ön ödeme al, ✕ İptal; "+ Yeni sipariş (beden bazlı)".
- Müşteri kartı: sipariş geçmişi. "⚠️ Eksi stok" raporu: eski eksi stoklar silinmez/sıfırlanmaz, listelenir; düzeltme = sayım (stok girişi).
- Çevrimdışı satış bağlanınca stok yetmediği için reddedilirse KAYBOLMAZ: cihaz onu sunucudaki gerçek stokla bekleyen siparişe çevirir, hemen
  verilebilen kısmı teslim eder, nakit/havale ödemesini ön ödeme yapar (çek/kart ödemesi yeniden alınmalı — kullanıcıya söylenir).

Mağazaya özel satış numarası (`js/bulut2/numara.mjs`): teknik kimlik cihazda üretilir ve değişmez; görünen numara `M01-2026-000001`
(iade `M01-2026-I00001`) yalnız güvenilir sunucuda, satışın kesinleştiği transaction içinde mağaza + yıl sayacından verilir (yıl İstanbul saatiyle
kesinleşme anına göre). Tekrar gönderimde "zaten" (ikinci numara yok), var olan numara korunur, iptal edilen numara başkasına verilmez,
reddedilen işlem numara harcamaz, numarasız eski satışlar ve toplu ilk yükleme numaralanmaz. Bağlantı gelene kadar ekranda "⏳ geçici #kimlik".

Beden bazlı stok: beden başına kullanılabilir = kırık parça + tam seri × serideki adet (tam seri gerekirse bozulur). Dağıtım beden beden
(`bedenDagit`): 3S 10M 2L 5XL / stok S4 M8 L2 XL0 → 13 teslim, 7 bekler; bir beden yetmese ötekiler kaybolmaz.

Testler: **48** (CI) 59/59 — saf (numara: iki mağaza, aynı mağaza iki cihaz, tekrar, iptal, iade serisi, düzeltmede koruma, yıl değişimi, eski satış;
stok: eksiye düşmez, eski eksi yalnız artar; K10: oluşturma, rezerve, çifte ayırma engeli, siparişsiz rezerve, durum, bağlı satışsız teslim, kısmi teslim,
tekrar, fazla teslim, ön ödeme, değişmezlik, iptal, silme; beden: kırık satış, yanlış beden, seri bozma ve iptalde tamamlama, beden iadesi, fazla iade)
+ gerçek ekranlar iki cihaz (E1–E10). Denetim kapatılınca 12 K10 testi kırmızıya döner. 47 eski "eksi stok kabul + uyarı" senaryoları yeni kurala
göre güncellendi (bilinçli iş kuralı değişikliği). 40e V31–V35 (kurallar), 40g G10–G11 (gerçek işlev: eşzamanlı son stok → sipariş, eşzamanlı numara).
Güncellenen eski testler (davranış iş kararıyla değişti, rapor edildi): **15** ÖS1–ÖS2 (stoğu eksiye düşüren "ön sipariş" satışı) → YS1–YS6
(stokta olan satış, kalanı sipariş, stok 0, mal gelince teslim); ÖS3–ÖS14 (eski ön sipariş kilitleri) silinmedi — eski veride bu kayıtlar var, aynen
sınanıyor (kayıt eski yolla, değişmeyen applySatis ile kurulur). **47** N1–N2/Ç1 (eksi stok kabul + uyarı) → stok reddi ve siparişe dönüşme.
Bu sürümde bulunup düzeltilen hatalar: toplu ilk yükleme eski eksi stoğu taşıyamıyordu (kurala yönetici toplu yükleme istisnası); bölme hesabı
lokasyonsuz eski üründe stoğu yanlış okuyordu (aktif lokasyonda .stok izdüşümü esas); satış formundaki yeni düğme metni ("Kaydet" kelimesi)
test 01'in genel onay yardımcısını şaşırtıyordu ("Siparişe al" olarak değişti); iptal edilmiş sipariş silinebiliyordu (artık hiçbir sipariş silinmez).

## Firebase STAGING ortamı hazırlığı (v193)
Ayrıntı: **`docs/STAGING.md`**. Yeni ticari özellik yok; gerçek Firebase'e dokunulmadı, proje oluşturulmadı, dağıtım yapılmadı.
- **Ortam seçimi** (`index.html` dosya başı): canlı adres her zaman canlı proje; staging yalnız açık işaretle (paket / staging adresi / `?ortam=staging`).
  Staging canlı proje kimliğiyle başlamaz; staging paketi canlı adreste bulutu tamamen kapatır; mor STAGING şeridi; staging tarayıcı verisi ayrı anahtarda.
- **`staging/paketle.mjs`:** dağıtıma hazır klasör (barındırma, kurallar, dizinler, storage, işlevler, `firebase.json`, yalnız staging `.firebaserc`,
  `DAGITIM.txt`). Canlı / şüpheli kimliği reddeder, deploy ETMEZ.
- **`staging/ornek-isletme.json`:** sentetik örnek işletme; `staging/ornek-veri-uret.mjs` üretir.
- **Test 63** (CI).
- **K1–K22 staging eşlemesi:** `docs/KABUL-TESTLERI.md`.

## Canlıya geçiş öncesi son kontroller (v192)
Yeni ticari özellik yok. Kabul listesi: **`docs/KABUL-TESTLERI.md`**; yayın / geri dönüş: `docs/YAYIN-ONCESI-KONTROL.md` 6j, `docs/GECIS-PLANI-bulut2.md`.

1. **Portal stok hatası (40j J3) — gerçek neden ve düzeltme.** Sorun zamanlama değil, motorda ÇİFT SAYIMDI. Güvenilir sunucu kipinde motor,
   gönderilmekte olan işlemin farkını gelen sunucu değerine ekliyordu. Sunucu işlemi kaydedip dinleyici yeni değeri HTTP yanıtından ÖNCE
   getirince fark ikinci kez ekleniyordu (sayım 6 → 2: yerelde −2, portal onayı "0 var"). Onaydan sonra da düzeltilmiyordu; ayrıca onaydan sonra
   gelen ESKİ görüntü yerel değeri geri götürebiliyordu. Aynı yol stokta, kasada ve caride geçerliydi. Düzeltme (`motor.mjs`, `firestore-adaptor.mjs`):
   - özet belgesindeki `son` (son değiştiren işlem) ile kendi yansıması tanınır, farkı yeniden eklenmez;
   - belge başına sunucu zamanı (`z`) izlenir, eski görüntü yeni değeri ezmez;
   - yansıması görülmeden onaylanan işlemin anahtarları sunucudan bir kez okunur.

   Kanıt:
   - **59:** deterministik yarış; 400 rastgele sıra; düzeltmeden önce 5/5 kırmızı.
   - **40j J3a:** yarış zorlanır, stok 5 ms aralıkla izlenir. v191 motoruyla 3 koşuda 2 kırmızı, v192 ile 18/18 yeşil.
   - **62:** test 52'nin işletme günü sunucu kipinde, yarış her adımda zorlanarak koşar. v191 motoruyla onlarca adım kırmızı, v192 ile tamamı yeşil.
2. **Eski işlem kurtarma** (`index.html` ♻️ ekranı, test 60):
   - eski model / eski sürüm nedeniyle reddedilen işlem TAM içerikle saklanır (liste artık kırpılmaz); kuyrukta kalanlar açılışta taranır;
   - işlemler dosyaya dışa aktarılır; dosya bütünlük özetiyle içe aktarılır, değiştirilmiş dosya reddedilir;
   - yalnız TL işlemler yönetici onayıyla AYNI içerik, model 2 ve sabit türetilmiş kimlikle (`kur-…`) aktarılır: ikinci cihazdan tekrar = "zaten";
   - asıl işlemi sunucuda olan aktarılmaz; cihazda benzer (elle girilmiş) kayıt varsa kritik onay istenir;
   - dövizli işlem DÖNÜŞTÜRÜLMEZ (elle girilir).
3. **Gün sonu mutabakatı** (`js/bulut2/gunsonu.mjs`, ekran "🧮 Mağaza mutabakatı", test 61; 52 M13–M14). Mağaza başına TL / USD / EUR kasa-banka,
   cari, stok, çek + POS. Yönetici günü kaydedince kapanış görüntüsü alınır. Dört kontrol:
   - **M1:** kapanış + sonraki işlemler = sunucu; fark varsa işlem kaydı olmadan değişmiş demektir;
   - **M2:** cihaz = sunucu;
   - **M3:** sunucu denetimi bulguları, işlemiyle birlikte;
   - **M4:** çek / POS portföyü.

   Farklar DÜZELTİLMEZ; her fark o değere dokunan işlemlerle (açıklama, cihaz, saat) gösterilir.
4. **Güvenli yayın ve geri dönüş** (40m, 40g G15b, 58 V):
   - işlemler uygulama sürümünü taşır (`uyg`);
   - işletme belgesinde `enAzSurum` ve `engelliSurumler` kurallarda, işlevde ve bellek sunucusunda uygulanır (`surumEski`);
   - `muhasebeModeli` DÜŞÜRÜLMEZ: 40m, iki bayrak da 0 olunca v190 öncesi cihazın yeniden yazabildiğini kanıtlar;
   - güvenli geri dönüş = hatalı sürümü engelli listesine alıp önceki güvenli sürüme dönmek;
   - başarısız geçişte boş projeye yedekten geri yükleme bakiyeleri birebir getirir (40m P5).
5. **Kabul testleri:** test 52 (iki kip; sonda gün sonu mutabakatı), 62 (sunucu kipi), elle kontrol listesi `docs/KABUL-TESTLERI.md` (K1–K22).
6. **Ek düzeltmeler:**
   - bellek sunucusu Firestore gibi `son` / `_op` / `z` taşır;
   - adaptör ret nedenini işletme belgesinden sınıflar;
   - emülatör testlerinin HTTP okuyucusu UTF-8 parça sınırında harf bozmuyor (v191'de düzeltildi).

## Finansal akışların tamamlanması — her işlem kendi para biriminde, eski cihaz engeli (v191)
Yeni ticari özellik yok. Politika: **`docs/DOVIZ-CARI.md`** §9–§11. Korunan (parmak izli) fonksiyonlar DEĞİŞMEDİ — gerekli yerlerde çalışma anında sarıldı.

1. **Kalan TL'ye zorlayan yollar düzeltildi** (her biri test 57'de önce kırmızı): ürün kartından EUR alım borcu (EUR bakiyeye; `kaydetUrun` onay geri
   çağrısı sarıldı) · iş emri fason borcu TL (USD fasoncuda çevrilmez) · çek cirosu çekin para biriminde / açık kurla · elle dövizli çek · portföydeki
   çekin carisi / tutarı düzenlenince bugünkü kurla çevrim yok · kur farkı TL · satış ödeme satırları (o para biriminde kasa yoksa, kart POS para
   birimi dışında, başka döviz satırı → satış kaydedilmez, açık uyarı) · dövizli çek satırı çeki kendi para biriminde oluşturur · dövizli satışın nakit
   iadesi yalnız o para biriminin kasasından · gün sonu kasa sayımı para birimi kanallarında · müşteriye giden ekstre metninde dövizli bakiye.
2. **Özel üretim kaporası, taksit, portal** — kapora siparişin para biriminde avans; kasa farklıysa kur zorunlu; kapora tahsilatı ile teslimde doğan
   satış borcu AYRI (mahsup ayrıca kaydedilir); kapora iadesi siparişin para birimindeki kasadan. Taksit v190+ satışta satışın para biriminde, başka
   kasada açık kur; eski satış eski kuralla TL. Taksitli dövizli satışın iptali / geri alınması para biriminde. Portal satışı `cariPB: 'TL'`.
3. **Açık dönüşüm işlemleri** — döviz bozdurma (farklı para birimindeki hesaplar arası, kur zorunlu, iki hareket) ve cari para birimi mahsubu (yönetici,
   kur zorunlu, `tip: 'mahsup'` hareketi). Sessiz kur dönüşümü yok.
4. **Eski cihaz engeli (sunucu tarafı)** — v191 işlemleri `model: 2` taşır. İşletme belgesinde `muhasebeModeli: 2` iken modelsiz işlem kurallarda
   (`firestore.v2.rules` `modelZorunlu()`), güvenilir sunucu işlevinde (`islemUygula`) ve bellek sunucusunda reddedilir (`modelEski`), dönüştürülmez.
   Cihazda geri alınır; v191 cihazında içerik `iq_b2_eskiModel`'de saklanır, uyarı + durum ekranında liste. Bayrak kapalıyken eski cihazlar çalışır.
5. **Sunucu denetimi** — K9 taksit tahsilatı satışın `cariPB` anahtarıyla ve sema 2 hareketin `cariTutar`ıyla; K10 kapora = bağlı hareketlerin
   `cariTutar`ı; K2 kapora iadesi / para birimi mahsubu hareketini (tür `genel` olsa da) cari anahtarlarıyla birebir; K14 bütün sema 2 hareketler;
   satış çeki kendi para biriminde (`satis.mjs`); defter izleme mahsup hareketinin TL tarafını sayar.

Testler: **57** (yeni; U1–U16, düzeltmeden önce kırmızı), **58** (yeni; eski cihaz engeli + v191 hareket türleri), **52** 21. bölüm (iki mağaza, üç depo,
iki portal, TL / USD / EUR; kapora, kapora iadesi, taksit, döviz bozdurma, cari mahsup, EUR alım; bağımsız defter), emülatör **40g G15** (gerçek işlev)
ve **40l D10** (gerçek kurallar). Güncellenen eski testler (davranış bilerek değişti): **06** #5 (USD fasoncuda iş emri ücreti TL kalır), **15** PB10 (kart satırı POS'un para biriminde), **52** 11c / 11c0 / M3
(EUR havale EUR bankasına; TL bankaya EUR havale baştan engel; USD çek portföyde 10 USD). 21. bölümü yazarken bulunan ve düzeltilen sunucu hataları:
K9 dövizli taksiti TL sanıp reddediyordu; kapora iadesi / para birimi mahsubu (tür `genel`) K2'den geçmiyordu.

## Çoklu para birimli cari muhasebe ve finansal bütünlük (v190)
Politika ve veri modeli: **`docs/DOVIZ-CARI.md`** (kur yönü, yuvarlama, kur farkı, eski kayıt uyumluluğu). Yeni ticari özellik yok.

1. **Bağımsız TL / USD / EUR bakiyeleri** — cari: `bakiye` (TL), `bakiyeUSD`, `bakiyeEUR` (EUR yeni; `KUMULATIF`, Bulut 2 `OZET_ALAN`, kurallar).
   Birbirine otomatik çevrilmez. v190'da oluşan satış `cariPB` (= satışın para birimi) ile işaretlenir ve cari etkisi o para biriminde, çevrimsiz
   yazılır (`applySatis` / `revertSatis` parmak izli ve DEĞİŞMEDİ — çalışma anında sarılır; güvenli iptal yolu, iade, iade geri alma, K9 aynı kural).
   Alım (tedarikçi) borcu alımın para biriminde (eskiden EUR alım kurla TL'ye çevriliyordu; formda EUR yoktu) — cari kartı alımı, mal siparişi teslimi,
   malzeme alımı. İSTİSNA: ürün kartındaki "alım borcu yaz" (kaydetUrun, parmak izli) eski davranışta kalır (EUR → TL kurla) — v191'de düzeltildi.
2. **Kasa / banka para birimi** — hesapta `pb` (yoksa TL). Ödeme para birimi = seçilen kasa / banka / POS hesabı / çekin para birimi. TL
   toplamlarına (elimizdeki para, mağaza kasası, günlük / aylık giriş-çıkış, bekleyen çek) yalnız TL hesaplar girer; döviz kasaları ayrı gösterilir.
   Virman yalnız aynı para biriminde. Satışta USD / EUR nakit ödeme, satış mağazasındaki o para birimindeki kasaya kendi tutarıyla girer.
3. **Farklı para biriminden tahsilat ve mahsup** — formda "Kapatılan borç" para birimi + kur ("1 B = ? A", yön tek tanım). Hareket (`sema: 2`):
   ödenen + pb, mahsup + cariPB, kur, kurYon, kurKaynak (otomatik yalnız 7 günden taze kurdan; yoksa alan boş, kullanıcı girer), kul, açıklama.
   Ters kur / sıfır / eksi kur / geçersiz para birimi reddedilir; tamsayı alt birim + BigInt yuvarlama. Ekranda örnek hesap.
4. **Kur farkı** (yalnız bilgi, kaydedilmez): gerçekleşen (FIFO, TL ile kapatılan döviz × (tahsilat kuru − ilk kur)) ve değerleme (açık bakiye ×
   (güncel − ilk kur)) ayrı; ilk kuru bilinmeyen "bilinmeyen". Cari kartında gösterilir; anaparayı değiştirmez.
5. **Silinmeyen finansal kayıtlar** — elle girilen çek de dahil çek "iptal" olur (numara, tutar, para birimi, vade, cari, tarih, neden, iptal eden);
   tahsilat / ödeme iptali asıl hareketi işaretler ve AYRI ters hareket ekler, cari + kasa (+ bağlı çek) tek işlemde geri döner; kimlik hareketten
   türetilir (iki cihaz → bir kez).
6. **İade geri alma** — kabul lokasyonunda yeterli stok yoksa yapılmaz; işlem kimliği iadeden türetilir (iki cihaz aynı anda → bir kez).
7. **Ekstre ve kart** — ekstre para birimi sekmeli (tarih, tür, borç / alacak, orijinal tutar, mahsup, kur, o para biriminin bakiyesi); kartta üç bakiye
   ayrı + TL karşılığı yalnız bilgi. Portal müşteri belgesinde `dovizBakiye` (uygulama ↔ sunucu birebir).
8. **Eski kayıtlar** — `cariPB`'siz satış tarihsel TL'dir (dövize çevrilmez, iptali TL); v189 hareketi TL kasa olarak okunur; "💱 Döviz geçiş
   incelemesi" ekranı TL bakiyesinde eski dövizli satış karşılığı olan carileri listeler (otomatik düzeltme yok). Geçiş veri yazmaz.
9. **Sunucu** — kurallar / `yetki.mjs`: cari bakiyesi her para biriminde aynı kuralla; mağaza aynı para biriminde tahsilat yapabilir, farklı para
   biriminde mahsup yalnız yönetici / ortak. Denetim K14 (`doviz.mjs`): para birimi, kur yönü / sınırı, mahsup tutarı; K2 v190 hareketini kendi para
   birimi anahtarıyla, K1 / K2 yalnız YENİ hareket kayıtlarını sayar (iptal işareti konan eski kayıt etki saymaz — bulunup düzeltilen hata).

Testler: **55** (yeni, düzeltmeden önce kırmızı), **56** (yeni), **52** 20. bölüm, emülatör **40l** (yeni). Güncellenen eski testler (davranış bilerek değişti):
01 (USD satış USD borca, iade USD'den, USD ekstresi), 36 K4b (tahsilat çekinin silinmesi artık kayıtlı ters işlem → kayıt dışı kayma yok), 47 E2 (USD
veresiye satış USD'ye), 52 11b / 19c / 19f / 19g / 19h, 54 D1–D4 (v190 form alanları). Defter izleme motoru (`js/defter-izleme.mjs`) v190 TL ekstre kuralını
yansıtır (dövizli kayıt TL defterine girmez, iptal çek = silinmiş çek, iptal ters kaydı yön çevirir).

## Finans ve stok bütünlüğü: çek iptal kaydı, iade lokasyonu, dövizli cari, POS lokasyonu, transfer iptali (v189)
Yeni ticari özellik YOK; v188 raporunda belirlenen beş bütünlük sorunu giderildi. Her biri önce hatayı gösteren testle (test 54: 13 kırmızı) yakalandı,
sonra düzeltildi. Parmak izli fonksiyonlar (revertSatis, silSatis, applySatis, stokUygula, kasaHareket, transferStokUygula…) DEĞİŞMEDİ.

1. **Satış iptalinde çek / POS kaydı silinmez.** Kayıt aynı kimlikle `durum: 'iptal'`, `iptal: true`, `iptalTarih`, `iptalNedeni`, `iptalOnceDurum`,
   `satisId` ile kalır (tutar, cari, vade, POS, foto korunur); portföy / tahsil bekleyen / toplamlara girmez; silinemez, tahsil / ciro / karşılıksız /
   düzenleme yapılamaz. Satış iptali (`_satisIptalUygula`, parmak izsiz) iptal KOPYASI koyar (geri alma yolu eski diziyi aynen döndürür); satış
   düzeltmesinde `revertSatis` çalışma anında sarılır (`_revertSatisSarmala`). İptal geri alınınca yeni çek portföye girer, eski çek geçmişte kalır.
   Sunucu denetimi K9 (`satis.mjs` `cekIptalGecerli`): geri alınan satışın çeki ya silinir (eski sürüm cihaz) ya da "iptal" olur — para / tür / cari /
   vade / POS alanları önceki kayıtla AYNI olmalı. Kanıt: bu değişiklik geri alınınca test 52 sunucuda iptali ve satış düzeltmesini reddeder (6 FAIL).
2. **İade doğru lokasyona.** İade formunda "kabul lokasyonu" (varsayılan SATIŞIN lokasyonu, cihazın aktif lokasyonu değil). İade kaydında `satisLokId`,
   `kabulLokId`, `lokId` (= stoğun girdiği yer). Kabul başka yerdeyse uyarı + isteğe bağlı "satış lokasyonuna gönder" → AYRI transfer (`iadeId` ↔
   `transferId`, kendi işlemi). Kırık seri parçası transferi kırık stok ekranından. Transferi gönderilmiş iade, transfer iptal edilmeden geri alınamaz.
   Nakit iadede kabul lokasyonunun kasası önde.
3. **Dövizli tahsilat / ödeme cari para biriminde.** Tahsilat / ödeme formunda para birimi (TL / USD / EUR) + kur (varsayılan TL — eski kullanım aynı).
   Kasa / banka TL: tutar × kur. Cari KENDİ para biriminde azalır: USD cari USD bakiyeden (USD ödemede dönüşüm yok; TL / EUR ödemede TL → USD o günün kuru),
   TL cari TL'den; USD müşteri artık TL bakiyeden düşmez. Hareket: `pb`, `tutarPB`, `kur`, `cariPB`, `cariTutar`, `cariKur` (ekstrede ve ödeme geçmişinde
   görünür). Kesik aynı para biriminde girilir, kesik toplamı TL.
4. **POS gerçek lokasyonda.** Cari kartından kart tahsilatında POS seçilir: kayıt POS'un banka hesabı (`hesapId`), komisyonu, valörü (vade) ve POS
   hesabının mağazasıyla (`lokId`) — eskiden cihazın aktif lokasyonu, %0 komisyon, 34 gün ve seçili (nakit) kasa yazılıyordu; tahsilde para nakit kasaya
   giriyordu. POS yoksa nakit kasa POS hesabı sayılmaz. Çek / nakit / havale tahsilatının lokasyonu paranın girdiği hesabın mağazası (`_tahsilLok`).
5. **Teslim edilmiş transferin iptali.** Hedef stok transfer miktarından azsa (mal satılmış / tüketilmiş) iptal YAPILMAZ, hiçbir şey değişmez, neden
   gösterilir (eskiden hedef eksiye düşüyor, kaynağa olmayan mal ekleniyordu — test 54 T1: −2). Kontrollü yol: "kalan mal için ters transfer" — hedefte
   kalan kadar AYRI transfer (`tersId`), yolda → kaynakta teslim alınır; asıl transfer "teslim" kalır. Stok yeterse iptal eskisi gibi.

Testler: **54** (CI, yeni, 20/20); **52** 19. bölüm (V1–V6, sunucu denetimli, bağımsız defter: 34/34); test 32'de T23 / T24 / T30 / E12j yeni davranışa
göre güncellendi (çek "iptal" kalır). Eski kayıtlar: alanlar yoksa eski davranış (iade `lokId` = stoğun girdiği yer; çek alanları isteğe bağlı).

## Gerçek işletmeye hazırlık: portal sunucuda, işletme simülasyonu, işlem imzası, veri geçiş provası (v188)
Yeni ticari özellik YOK; hedef yönetici bilgisayarı kapalıyken de çalışan portal ve iki mağazalı işletmede kayıtların bağımsız mutabakatla kanıtı.

1. **Portal sunucuda** (`js/bulut2/portal.mjs` saf mantık + `functions/index.js`), işletme belgesinde `portalSunucu: true` ile açılır:
   - `portalSiparisAl` (siparisler/{belge} oluşunca): hesabı `kullanicilar/{uid}` ile doğrular (onaylı müşteri / çalışan), siparişi normalleştirir
     (cari kimliği MÜŞTERİDEN alınmaz, hesaptan), `ps-{belge}` işlemiyle Bulut 2 bekleyen kaydını atomik oluşturur. Kayıt kimliği belge kimliğinden
     türetilir (2^52 üstü, teknik kimliklerle çakışmaz) → tetikleyici iki kez çalışsa da tek kayıt. Onaysız hesap → `durum: 'red'`.
   - `musteriYansit` (her Bulut 2 işlemi oluşunca): işlemin dokunduğu carilerin portal hesapları için müşteri belgesini (`musteri_veri/{uid}`: bakiye,
     son 20 satış, açık siparişler) sunucudaki kayıtlardan yeniden yazar; portal siparişinin durumunu (onaylandı / red) günceller. Eski okuma yeni
     sonucu ezmez (`okuma` damgası). Biçim uygulamanın `musVeriBelge`'siyle birebir (test 53).
   - Eski yönetici yayın yolu kontrollü kapanır: bayrak açıkken uygulama sipariş dinleyicisini başlatmaz, müşteri belgesi / sipariş durumu yazmaz;
     kurallar da (`portalSunucu()`) istemcinin `siparisler` güncellemesini ve `musteri_veri` yazımını reddeder → çift yayın / çift finansal hareket yok.
     Yönetici cihazı açılınca 10 dakikadan eski "alınmamış" portal siparişi varsa uyarır (işlevler yayınlanmamış olabilir).
   - Emülatör: 40j (J0–J7, yönetici cihazı kapalı).
2. **İşlem imzası** (`islemImzasi`): işlem belgesi içeriğin özetini taşır. Aynı RASTGELE kimlik (`i-…`) sunucuda başka içerikle varsa artık "zaten"
   sayılıp düşmez: `islemKimligiCakisti` → cihaz içerikten türetilen kimlikle (`…-y{imza}`) bir kez yeniden gönderir (deterministik; cihaz çöküp
   yeniden gönderse de "zaten"). İş kaydından TÜRETİLEN kimliklerde (`tal-` transfer teslimi, `ipt-` satış iptali, `ies-` stoklama…) ilk gelen geçerli,
   ikincisi "zaten" (iki cihaz aynı işi yaparsa bir kez uygulanır). Sunucunun eklediği satış numarası yüzünden yeniden gönderimin imzası değişmesin
   diye numaralı hali de saklanır (`imzaSon`). Cihaz numarası tekillik garantisi sayılmaz. Testler: 51 I5, 40g G14, 48 N4/K9, 41 TR2/İP1.
3. **Gerçek işletme simülasyonu + bağımsız mutabakat** (test 52, CI): 6 cihaz, 2 mağaza + 3 depo, 2 portal, tek işletme günü zinciri (ürün →
   kumaş → kesim/dikim/ütü fasonu → mamul depo → transfer → seri/kırık → ön sipariş / özel üretim → bildirim → onaylı rezervasyon → kısmi teslim →
   TL/USD/EUR satış, nakit/havale/POS/çek, vadeli → iade, iptal, düzeltme → çevrimdışı + yeniden bağlanma → eşzamanlı satış). Beklenenler testin
   kendi defterinde iş girdilerinden hesaplanır; fark varsa SAPAN ADIM raporlanır, toplamlar zorla eşitlenmez. Defterin kendisi de sınanır (M12).
   Bulunan ve düzeltilen gerçek hatalar: (a) mağaza `poslar` listesini okuyamıyordu (kasa domeni) → POS'lu satış hesabı ve komisyonu kaybolup tahsilat
   nakit kasaya gidiyordu → `poslar` `yonetim` domenine taşındı (herkes okur, yalnız admin/ortak yazar; kurallar + `DOMEN_TABLO`); (b) mağaza iade /
   satış iptali ekranda "başarılı" görünüp sunucuda reddediliyordu → yönetici işi olduğu baştan söylenir, sunucu yetki reddinde genel uyarı.
4. **Veri geçiş provası** (emülatör 40k, sentetik veri): geçişten önce ön denetim (`bulut2GecisDenetimi`) — kimliksiz ya da aynı kimlikli kayıt
   varsa geçiş HİÇ başlamaz ("⛔ DURDURULDU", sebep listesi); 900 KB üstü kayıt / eksi stok uyarı olarak onay metninde. Yarıda kesilen yükleme yeniden
   açılışta tamamlanır; tekrar ve ikinci eski cihaz katılımı çift kayıt üretmez; geri dönüş "Bulut 2'yi kapat". Bulunan ve düzeltilen hata: eski
   senkronla gelen lokasyonsuz kırık stok, lokasyon listesi (ayar belgesi) henüz gelmeden cihazdaki örnek veri listesine bakılarak tek mağazaya
   ATANIYORDU (yasak tahmin) → eski senkronla gelen lokasyonsuz kırık için karar ayar belgesi gelene kadar ertelenir, sonra çok lokasyonda
   "bilinmeyen" kovaya gider. Cihazın kendi oluşturduğu kayıt (ürün kartında yeni renk — `kaydetUrun` çalışma anında sarılır, parmak izi aynı)
   aktif lokasyona yazılır; diskteki eski veri açılışta v184 kuralıyla (`kirikLokGecis`). Test 53 P5 (CI) + 40k R0/R3.
5. Test düzeltmeleri (davranış bilinçli değişti / ölçüm erken): 40 I1 yeniden gönderimi aynı içerikle yapar; 50 K2 cihaz sayımı gelen kayıtları
   bekler (önceki aralıklı kırmızı temiz v187'de de 5'te 2 görüldü, veri kaybı yoktu: 1 sn sonra beş cihaz da 120).

**Maliyet (v188 ölçüm / hesap):**
- Test 52 işletme günü: 55 işlem (2'si bilinçli red), 283 belge yazımı (işlem başına ort. 5,3, en çok 38 — çok satırlı ilk yükleme).
- `musteriYansit` her işlemde 1 çağrı + 1 okuma (işletme belgesi); `portalSunucu` açıkken + işlemin ilgili kayıt başına 1 okuma + cari başına 1 sorgu
  (≥ 1 okuma); yalnız portal hesabı olan caride + 2 belge + en çok 60 satış + en çok 200 sipariş okuması ve hesap başına 1 yazım. Portal müşterisi az
  olan işletmede ek maliyet işlem başına ≈ 2–4 okuma; çok aktif portal müşterisinde satış başına en çok ≈ 265 okuma olabilir (izlenmeli).
- `portalSiparisAl` sipariş başına ≈ 3 okuma + 3 yazım. Geçiş (40k sentetik: 5 işlem + 17 özet + 1 022 kayıt) bir kerelik ≈ 1 044 yazım; tekrar ve katılım 0 yazım.

## Güvenilirlik: çakışmasız kimlikler, sunucu zorunlu kipi, portal uçtan uca, kırık stok geçiş provası (v187)
Yeni ticari özellik YOK; hedef güvenilirlik ve gerçek işletme testine hazırlık.

1. **Satış dışı kayıt kimlikleri** (`nid`): Bulut 2'de ürün dışındaki bütün yeni kayıtlar (sipariş `ms`, kasa/cari hareketi `hr`, çek, cari, hesap,
   beden transferi, plan, portal kaydı…) satışla aynı teknik kimliği alır (saat × 2^33 + oturum tuzu + sayaç); transfer kimliği `'T' + teknik kimlik (36 tabanı)`.
   Ürün kimliği hariç (barkod ürün kimliğinden türetilir; ürün yalnız yönetici açar). Eski kayıtlar ve Bulut 2 kapalı kip değişmedi.
   **K13** (`denetim.mjs`, yalnız sunucu): cihazın "yeni" sandığı kayıt (`o: null`) sunucuda BAŞKA içerikle varsa RED — eskiden cari kartı, çek gibi
   başka denetimin bakmadığı kayıtlarda son yazan kazanırdı. Aynı içerikle tekrar sorun değil. Satış dışı çakışmada işlem atılmaz: kuyrukta "reddedildi"
   kalır, kaydın içeriği cihazda saklanır (`iq_b2_cakisan`), kullanıcı uyarılır (satışta v185'teki gibi otomatik yeni kimlik).
2. **Güvenilir sunucu kipi** (`sunucuZorunlu`): işlev yoksa / yayınlanmamışsa (HTTP 404) işlem `sunucuYok` koduyla BEKLER — doğrudan Firestore'a ya da
   eski senkron yoluna yazılmaz, cihazdaki değişiklik geri alınmaz, kullanıcıya "işlemler bekletiliyor" denir; işlev gelince bir kez uygulanır.
   Bayrağı eski / okunamamış cihaz doğrudan yazmayı dener → kural reddeder → adaptör işletme belgesini yeniden okur, sunucu kipine geçer, işlem
   kaybolmadan sunucuya gider (eskiden "reddedildi" olup cihazdaki değişiklik geri alınıyordu). Kurallar: sunucu kipi açıkken eski 8 belgeye de
   yazılamaz (`eskiAcik` artık `sunucuZorunlu`'yu da sayar; yalnız sıkılaştırma). Motor sıralı gönderimi çalışırken değişen kipe uyar.
   Emülatörde (40f F7) bulunan ve düzeltilen hata: kural reddi anında SDK iyimser yazımı geri çektiği için kip değişimi sırasında cihazda tahsilat
   "geri alınmış" görünüyordu (işlem kuyrukta duruyordu ama kullanıcı yeniden girerse çift kayıt riski). Artık sunucu kipine geçilince motor
   (`sunucuKipineGecildi`) bekleyen işlemlerin kayıtlarını geri yazar ve özetleri sunucudan okuyup bekleyen farkı ekler.
3. **Müşteri portalı**: müşterinin özel belgesi (`musteri_veri`) canlı dinlenir — yönetici siparişi onaylayınca / teslim edince / iptal edince müşteri
   "Hesabım"ı yenilemeden görür. Bulunan ve düzeltilen hatalar: (a) Bulut 2'de yönetici cihazı portal siparişlerini otomatik dinlemiyordu (yalnız eski
   senkronda ya da Portal ekranı açılınca) → admin cihazında Bulut 2 açılışında başlar; (b) portal siparişinin cari eşlemesi geç gelince Bulut 2
   eşitlemesi kaydı değiştirmiş oluyor, eşleme kayboluyordu → güncel kayda yazılır; (c) müşteri belgesi yalnız müşteri kartında `bulutUid` varsa
   yazılıyordu → "Bulut Kullanıcıları"ndan bağlanan hesap (`kullanicilar.cariId`) da bulunur; (d) sipariş iptali ve kapora işlemleri müşteri
   belgesini güncellemiyordu → günceller.
4. **Lokasyonsuz eski kırık stok geçişi**: "✂️ Kırık stok" → "📋 Geçiş: bilinmeyen" ekranı — her ürün/renk için fiili sayım lokasyon × beden girilir,
   tek işlemde aktarılır (`kirikAktar`, K11). Plan önce bütünüyle denetlenir (lokasyon geçerli, adet tam sayı ≥ 0, beden geçerli, toplam ≤ bilinmeyen);
   hatalıysa HİÇBİR şey değişmez. Tahmin yok: tek aktarım formunda lokasyon seçili gelmez, adetler 0 gelir. Girilmeyen kalan bilinmeyende kalır.
   Emülatör provası: `test/emulator/40i` (P0–P6).

Testler: **51** (CI) kimlik stresi; **40h** portal iki müşteri cihazı; **40i** kırık stok geçiş provası; 40e **V37**; 40f **F7**; 40g **G13**.
Kanıt (düzeltme geri alınınca kırmızı): K13 → 51 I2 (2 test); müşteri belgesi canlı dinleyicisi → 40h H1, H3, H4 (4 test).

## Ön sipariş onayı, özel üretim, kırık stok lokasyon bazlı, portal siparişi, teknik satış kimliği (v184–v186)
**İş kararları:** stok gelince sistem KENDİLİĞİNDEN rezervasyon yapmaz; rezervasyon yalnız yönetici (admin) ya da ortak onayıyla. Mağaza sipariş
açabilir, ayıramaz. Normal ön siparişte ödeme alınmaz, borç yazılmaz; yalnız teslim edilen kadar satış olur. Özel üretimde kapora (müşteri avansı).

Sipariş türleri ve durumlar (`musSiparis`):
| Alan | Ne |
|---|---|
| `tur: 'on'` | normal ön sipariş — ödeme yok, borç yok, stok değişmez; bildirim → yönetici onayı → rezervasyon → teslim (satış) |
| `tur: 'ozel'` | özel üretim — isteğe bağlı kapora (siparişe bağlı tahsilat, cari alacak), teslimde satış bedeline mahsup (`kaporaMahsup`), kalan kapora ayrı iade (`kaporaIade` hareketi), iş emri bağlantısı |
| (tür yok) | v184 öncesi kayıt: aynen korunur, yeniden sınıflanmaz; eski ön ödeme (`onOdeme`) kuralı geçerli |
| `onaylar[]` | onay geçmişi (yalnız eklenir): `onay` / `geriAl` / `red` / `ertele` / `iptal`, kullanıcı, zaman, satır, adet, not |
| `satirlar[].isEmriId` | satırın bağlandığı iş emri (bir kez; değişmez → aynı talep iki iş emrine girmez) |
| `tahmini`, `planId`, `aciklama`, `kaynak` (`portal` / `cevrimdisi` / `siparis`), `portalId`, `bulutId` | tahmini teslim, planlanan üretim, özel üretim açıklaması, kaynak |
Durumlar: `bekliyor` → (onay) `kismen_hazir` / `hazir` → (teslim) `kismen_teslim` → `tamamlandi`; her aşamadan `iptal`.

Sunucu (K10, `js/bulut2/siparis.mjs`): yeni sipariş tür `on`/`ozel` olmalı, rezerve ve teslim 0; rezerve artışı yalnız yönetici/ortak rolüyle,
teslimle aynı işlemde olamaz ve geçmişteki yeni `onay` toplamına eşit olmalı; teslimsiz azalış `geriAl` (yönetici) ya da `iptal` kaydı ister;
normal ön siparişe ödeme / bağlı tahsilat yazılamaz; özel üretimde Δkapora = bağlı tahsilat − kapora iadesi, mahsup yalnız artar ve kaporayı aşmaz;
tür ve iş emri bağlantısı değişmez. Kurallar (`firestore.v2.rules`, `yetki.mjs`): rezerve kovası (`~R`, `~R~K:beden`) artışı yönetici/ortak dışında RED.

Stok geldi bildirimi (`spBildirim`, stok domeni): yalnız SUNUCUNUN KABUL ETTİĞİ stok artışından (giriş, transfer teslimi, üretimden mamul, iade,
beden transferi teslimi, seri bozma), açık talep varsa; kimlik işlemden türer (`bn-<işlem>-<ürün>-<renk>`) → aynı girişten ikinci bildirim yok,
yalnız işlemi gönderen cihaz üretir (ötekiler eşitlemeyle alır). İçerik: ürün/renk, gelen (lokasyon, beden, adet), açık ön sipariş toplamı,
müşteriler + istenen + sipariş tarihi + tahmini teslim + iş emri, lokasyon/beden başına kullanılabilir ve ayrılabilir. REZERVASYON YAPMAZ.

"✅ Ön Sipariş Onayları" ekranı (yalnız yönetici/ortak): ürün / renk / beden / lokasyon grupları, en eski ya da en yeni önce, açık talep, canlı
kullanılabilir / ayrılabilir, başka lokasyondaki stok (önce transfer); satır başına kısmi ya da tam onay (✓), ertele (⏸ 7 gün, sona alınır),
reddet (✕); sipariş detayında "🔓 Onayı geri al"; onay geçmişi ekranı. İki yöneticinin aynı stoğu aynı anda ayırması: sunucu transaction'ı +
kayıt sürüm karşılaştırması → biri kabul, öteki RED ve cihazındaki iyimser değişiklik geri alınır (iz bırakmaz).

Planlanan üretim (`uretimPlan`, üretim domeni): planlanan ≠ fiziksel stok ≠ rezervasyon. "📋 Üretim planı / ihtiyaç": planlanan, talep, henüz
talep edilmemiş; ürün/renk/beden bazında üretim ihtiyacı (iş emrine bağlanmamış açık talep − kullanılabilir stok); ihtiyaçtan iş emri formu
doldurulur, kaydedilince talep satırları o iş emrine bağlanır (ikinci hazırlamada aynı talep girmez). Üretim bitince mamul girişi bildirim üretir.

Kırık seri, beden × lokasyon (`renk.kirikLok[lok][beden]` kaynak, `renk.kirik` aktif lokasyon izdüşümü; parmak izli `kirikStokUygula`
değiştirilmedi, çalışma anında sarılır). Sunucu anahtarları: `<lok>~K:<beden>` (parça), `<lok>~R~K:<beden>` (rezerve parça), `~K:<beden>`
(lokasyonu BİLİNMEYEN eski stok). "✂️ Kırık stok" ekranı: lokasyon bazlı sayım/düzeltme (stok), tam seri ↔ kırık parça dönüşümü
(`seriDonusum`, K11: aynı lokasyonda Δseri × içerik + Δparça = 0), bilinmeyen kova → lokasyon aktarımı (`kirikAktar`, yalnız yönetici; K11:
parça yaratılmaz, bilinmeyen kova yalnız azalır), beden bazlı transfer (`kirikTransfer`, K12: gönderimde kaynaktan düşer, kısmi teslim hedefe ekler,
iptal teslim alınmayan kalanı kaynağa döndürür; kaynak/hedef/satırlar değişmez, teslim geri gitmez; teslim kimliği transfer + sıradan → iki cihaz
aynı teslimi alamaz). Bir lokasyonun parçası başka lokasyonda satılamaz / ayrılamaz.
**Eski lokasyonsuz kırık stok geçişi:** tek lokasyonlu işletmede açılışta o lokasyona; çok lokasyonluda "❓ Bilinmeyen" kovaya (SESSİZCE
hiçbir lokasyona atanmaz, satılamaz, ayrılamaz). Yönetici sayıp hangi lokasyonda olduğunu seçerek aktarır; yapılmayan kalem ekranda görünür kalır.

Portal siparişi: portal onayında (`portalOnay` parmak izli, çalışma anında sarılır) stok yetmezse artık "yine de onayla → stok eksiye" YOK:
"🕒 Siparişe çevir" → aynı sipariş sistemine normal ön sipariş (`kaynak: 'portal'`, katalog fiyatıyla), stokta olan kısım hemen teslim, kalan
yönetici onayıyla ayrılır. Çevrimdışı/eşzamanlı onayda sunucu reddederse de siparişe çevrilir (v183). Müşterinin bulut belgesi (`musteri_veri`,
kurallarda yalnız o müşteri + yönetici okur) artık AÇIK siparişlerini taşır (istenen / teslim / ayrılan, durum, tahmini; fiyat ve iç not yok);
portal "Hesabım → 🕒 Bekleyen Siparişlerim" kısmi teslimi gösterir. Belge yönetici cihazından yazılır (sipariş değişince 0,8 sn içinde toplu).

Teknik satış kimliği (Bulut 2, v186): `(2026-01-01'den bu yana saat) × 2^33 + (oturuma özgü kriptografik rastgele başlangıç + sayaç) mod 2^33` —
cihaz numarasına (1–99) dayanmaz, sayıdır (eski bağlantılar ve onclick çalışır), eski kimliklerden büyük, oturumda hep artar, 2145'e kadar güvenli
tamsayı. Çevrimdışı yeniden gönderimde kayıtla saklandığı için değişmez. Yine de çakışırsa sunucu `kimlikCakismasi` koduyla reddeder (öteki satışın
üzerine yazılmaz) ve cihaz satışı YENİ kimlikle kayıpsız yeniden gönderir (`kimlikDuzeltme.eski` izi). Siparişe bağlı teslim / iade çakışırsa otomatik
yazılmaz, kullanıcıya yeniden yapması söylenir. Eski kimlikler (v185'te üretilenler dahil), iade/iptal/düzeltme bağları, mağaza satış numarası değişmedi.
**v185 → v186 nedeni:** v185 formülü (saniye × 2^21) stres testinde (test 50 K1: 8 cihaz, saniyede ~170 bin kimlik) 1,2 milyon kimlikte ~100 bin tekrar
verdi — gerçek satış hızında olası değildi ve sunucu katmanı kayıpsız düzeltiyordu, ama kimlik tek başına çakışmamalıydı. v186 formülüyle aynı test 0 tekrar.
Aynı stres testi ikinci bir hata buldu: ZORLA onaylanan (eski "yine de onayla" yolu) portal siparişi sunucuda stok yüzünden reddedilip siparişe
çevrildiğinde, reddedilen işlem geri alındığı için portal kaydı onay bekleyen listesine geri dönüyordu (ikinci kez onaylanabilirdi; v183'ten beri).
v186'da siparişe çevirme portal kaydını listeden çıkarır ve işlendi olarak işaretler (test 50 P2; düzeltme geri alınınca kırmızı).

Testler: **49** (CI, gerçek index.html, dört cihaz: iki yönetici + mağaza + ortak, sunucu denetimli bellek sunucusu + rol kuralı) — sonuç aşağıda
(Testler bölümü). Güncellenen eski testler (davranış iş kararıyla değişti): **48** (normal ön siparişte ödeme yok, onay geçmişi zorunlu,
kırık anahtar lokasyonlu, düğme adları), **47** Ç2, **40e** V32 (mağaza kendi lokasyonunda rezervasyon yapabiliyordu → artık RED; ortak yapabilir),
V36 eklendi; **40g** G12 eklendi (gerçek işlevde kimlik çakışması kodu, sahte K11/K12).

## Bilinen sınırlar (bilerek)
- (v190) Kapora / özel üretim avansı ve taksit TL'dir (dövizli siparişte de); portal siparişinden doğan satış TL. Satış formundaki dövizli ödeme
  satırı TL kasaya girerse (o para biriminde kasa yoksa) o anki kurla girer (applySatis, parmak izli). Farklı para biriminde mahsubu mağaza rolü
  yapamaz (kural doğrulayamaz) → yönetici / ortak; güvenilir sunucu kipinde K14 denetler. Kur farkı yalnız bilgi; resmî muhasebe fişi üretilmez.
- (v189) Kırık seri parçası iadesinde başka lokasyona otomatik transfer yok (kırık stok ekranından beden transferi). İade geri alınırken iade edilen
  malın hâlâ kabul lokasyonunda olup olmadığına bakılmaz (Bulut 2 sunucusu eksi stoğu reddeder; yerel kipte uyarı yok).
- Satış satırı ↔ cari/kasa/stok eşleşmesi kural dilinde denetlenemez; K9 bunu SUNUCU İŞLEVİNDE yapar. İşlevler yayınlanıp `sunucuZorunlu`
  açılmadan (Blaze gerekir) tutarsız satış yalnız SONRADAN denetim belgesinde görünür, reddedilmez.
- K9 sınırları: kırık seri (beden) stoğu ürün kaydında tutulduğu için satırdaki beden adedi ↔ ürün beden stoğu karşılaştırılmaz (yalnız beden
  geçerliliği); dövizli ödeme satırının kuru (ör. USD ödeme × kur) satış anındaki cihaz kuruyla kaydedilir, sunucu kuru yeniden doğrulamaz;
  satır fiyatının liste fiyatına eşitliği denetlenmez (müşteriye özel fiyat iş kuralı); portal siparişi kuralı (0,5 TL yuvarlama, katalogda
  olmayan ürün) uygulamadaki gibi esnek.
- Teknik kimlik (v187): satış ve ürün dışındaki bütün yeni kayıtlar teknik kimlikli; çakışma olasılığı ≈ o saatteki kimlik sayıları / 8,6 milyar.
  Olursa sunucu reddeder (satış K9, öteki K13): satış yeni kimlikle kayıpsız gider; öteki kayıt otomatik yazılmaz — kullanıcı yeniden yapar (içeriği
  cihazda saklı). Ürün kimliği hâlâ sıra × 100 + cihaz no (yalnız yönetici açar; barkod kimlikten türetilir). Kesin (olasılıksız) tekillik için
  sunucudan cihaz numarası gerekir. K13 yalnız güvenilir sunucu kipinde (`sunucuZorunlu`) ya da sunucu denetiminde kesin; yalnız kurallı kipte
  kurallar içerik karşılaştıramaz.
- Kırık parça: lokasyonu bilinmeyen eski stok yönetici aktarana kadar satılamaz (bilinçli). Bedenli satırda rezervasyon tek parça stoğundan
  yapılır; tam seriden ayırmak için önce "seri boz" gerekir. Rules katmanı K11/K12 korunumunu denetleyemez (yalnız lokasyon/rol); korunum güvenilir
  sunucu kipinde (`sunucuZorunlu`) kesin, yalnız kurallı kipte sonradan denetim belgesinde görünür.
- Portal (v188): `portalSunucu: true` + işlevler yayınlıysa sipariş alımı ve müşteri belgesi SUNUCUDA (yönetici cihazı gerekmez, emülatör 40j).
  Bayrak kapalıysa eski yol: belge ve sipariş dinlemesi yalnız YÖNETİCİ (admin) cihazından. Bayrak açık ama işlevler yayınlanmamışsa portal
  siparişleri bekler (kaybolmaz; yönetici cihazı 10 dk sonra uyarır). Gerçek Firebase'de denenmedi.
- Satış düzeltmesinde stok yetmezse sipariş bölünmez, kaydedilmez (fazla adet için ayrı sipariş).
- Satış numarası ve çevrimdışı satışın sunucuda siparişe çevrilmesi güvenilir sunucu kipini (`sunucuZorunlu`, Blaze) gerektirir; yalnız kurallarla
  çalışan kipte satışlar numarasız kalır, stok kuralı yine geçerlidir (red → cihaz yine siparişe çevirir).
- Yönetici dışı rolde iade, satış düzeltmesi (cariyi azaltan) ve kasadan para çıkışı REDDEDİLİR → yöneticiye kalır (bilinçli iş kuralı).
- Aynı kayıt (ör. cari adı) iki cihazda aynı anda düzenlenirse kayıt düzeyinde son yazan kazanır (sayaçlar etkilenmez).
- `save()` Bulut 2 açıkken hâlâ ≈ 30–40 ms fazla (büyük veride); eski `_damgala` taraması (≈ 27 ms) ile birleştirilebilir.

## Sıradaki adımlar
1. Canlıya geçmeden önce (SAHİP yapar): `docs/YAYIN-ONCESI-KONTROL.md` → `docs/GECIS-PLANI-bulut2.md`.
2. Sunucudan çakışmasız cihaz numarası (teknik kimlik tekilliğini olasılıktan kesinliğe çevirir; ürün kimliği dahil).
3. Eski senkron kodunun uygulamadan kaldırılması (bütün cihazlar geçip eski yollar kapandıktan sonra, ayrı onaylı iş).
