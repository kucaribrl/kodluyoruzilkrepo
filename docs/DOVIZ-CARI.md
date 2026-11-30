# Çoklu para birimli cari muhasebe — veri modeli ve politika (v190, v191)

Bu belge IQ BASICS'in TL / USD / EUR cari, kasa, çek ve POS kayıtlarını nasıl tuttuğunu, kurların nasıl uygulandığını
ve eski (v189 ve öncesi) kayıtlarla nasıl uyumlu kalındığını tanımlar. Kod: `index.html` (v190 bölümleri) ve sunucu denetimi
`js/bulut2/doviz.mjs` (K14). Testler: `test/55-coklu-para-cari.test.mjs` (uygulama), `test/56-doviz-sunucu-denetimi.test.mjs` (sunucu,
parite), `test/52` (20. ve 21. bölüm, işletme simülasyonu), `test/emulator/40l-doviz-cari-gecis.mjs` (eski kayıtlar + gerçek kurallar),
v191: `test/57-finansal-yollar.test.mjs` (bütün ticari yollar), `test/58-muhasebe-modeli-eski-cihaz.test.mjs` (eski cihaz engeli), emülatör 40g G15 / 40l D10.

## 1. Bakiyeler birbirinden bağımsızdır
| Kayıt | Alanlar | Birim |
|---|---|---|
| Cari (müşteri, tedarikçi, fason, gider) | `bakiye` (TL), `bakiyeUSD`, `bakiyeEUR` | her alan kendi para biriminde; **birbirine otomatik çevrilmez** |
| Kasa / banka / POS hesabı | `bakiye` + `pb` (`TL` / `USD` / `EUR`, yoksa TL) | hesabın kendi para birimi; farklı para birimi aynı hesapta karışmaz |
| Çek / POS (kart) kaydı | `tutar` + `pb` (yoksa TL) | çekin gerçek para birimi; kart (POS) her zaman POS hesabının para birimi |
| Kasa hareketi | `tutar` | bağlı hesabın para biriminde (`hesapId` → `pb`) |

Pozitif cari bakiye: müşteri BİZE borçlu / biz tedarikçiye borçluyuz (eski işaret kuralı aynen). Negatif: alacak (avans).
Bir müşterinin aynı anda 50 000 TL borcu, 2 000 USD borcu ve 750 EUR alacağı olabilir; üçü ayrı izlenir.

**Temel kural:** işlem hangi para biriminde doğduysa o para biriminin cari hesabına yazılır.
- v190 ve sonrası yeni satış: satış `pb`'si → `cariPB` (satış kaydında saklanır) → o para biriminin bakiyesi `tutar − ödenen − kesik` kadar artar.
- İade: kaynak satışın `cariPB`'si; kayıtsız (eski) satışın iadesi TL.
- Tahsilat / ödeme: kullanıcının seçtiği **kapatılan borç para birimi** (`cariPB`).

## 2. Tahsilat ve mahsup (farklı para biriminden)
Kasa hareketinin para birimi (ödeme para birimi = seçilen kasa / banka / POS / çekin para birimi) ile kapatılan cari borcun
para birimi **bağımsızdır**. Örnek: 1 000 USD borç; müşteri 16 800 TL öder, kur 1 USD = 42 TL →
TL kasaya 16 800 TL, USD borçtan 400 USD düşer, kalan 600 USD.

Her mahsup hareketinde saklananlar (`sema: 2`): `tutar` + `pb` (ödenen tutar ve para birimi), `cariPB` + `cariTutar`
(kapatılan borç para birimi ve mahsup tutarı), `kur`, `kurYon`, `kurKaynak` (`otomatik` / `manuel`), `tarih`, `kul`
(işlemi yapan), `cariId`, `id`, `aciklama`, varsa `kesik` (borç para biriminde), `hesapId`, POS'ta `posId`.

### Kurun yönü (tek tanım)
`kurYon = "A/B"` → **1 B = kur × A**. Çift şöyle seçilir:
- taraflardan biri TL ise A = TL, B = döviz (1 USD = 42 TL; 1 EUR = 45 TL);
- USD ↔ EUR ise A = USD, B = EUR (1 EUR = 1,08 USD).

Mahsup: borç B ise `mahsup = ödenen ÷ kur`; borç A ise `mahsup = ödenen × kur`. Aynı para biriminde kur yoktur (1).
| Borç | Ödeme | Kur | Hesap |
|---|---|---|---|
| USD 1 000 | TL 16 800 | TL/USD 42 | 16 800 ÷ 42 = 400 USD |
| TL 2 000 | EUR 10 | TL/EUR 45 | 10 × 45 = 450 TL |
| EUR 500 | USD 108 | USD/EUR 1,08 | 108 ÷ 1,08 = 100 EUR |
| USD 500 | EUR 100 | USD/EUR 1,08 | 100 × 1,08 = 108 USD |

**Ters kur / çift dönüşüm koruması:** kur her zaman yukarıdaki yönde girilir (ekranda "1 USD = ? TL" ve örnek hesap görünür).
Kur > 0 ve makul aralıkta olmalı: TL çiftinde güncel kurun ½–2 katı (güncel kur yoksa ≥ 1); USD/EUR 0,5–2. Aralık dışı (ör. 1/42
girilmiş) → kayıt reddedilir. Ara para birimine iki kez çevirme yapılmaz: tek kur, tek dönüşüm.

**Kur kaynağı:** "otomatik" yalnız uygulamadaki kur son 7 gün içinde güncellendiyse (Ayarlar → kur, `kurTarih`) önerilir;
yoksa alan BOŞ gelir ve kullanıcı açıkça kur girmek ZORUNDADIR (sessiz varsayılan kur yok). Önerilen değer değiştirilirse "manuel".

## 3. Hassasiyet ve yuvarlama
- Para tutarları 2 ondalıktır (kuruş / sent). Hesap tamsayı alt birimde yapılır (`kuruş = round(tutar × 100)`).
- Kur 6 ondalıklı tamsayıya çevrilir (`kurMikro = round(kur × 10⁶)`); mahsup tamsayı aritmetiğiyle (BigInt) yarım yukarı yuvarlanır.
- Bakiyeye yazılan değer 2 ondalığa yuvarlanır; sunucu (Bulut 2) özetleri zaten kuruş tamsayısıdır.

## 4. Kur farkı politikası (bilgi amaçlı; bakiye değiştirmez)
- **Gerçekleşmiş kur farkı:** dövizli borcun TL ile (ya da dövizli alacağın TL ile) kapatılmasında, kapatılan döviz tutarı ×
  (tahsilat kuru − borcun ilk kayıt kuru). İlk kayıt kuru FIFO ile bulunur: o para birimindeki borç kalemleri (satış kuru `satisKur`)
  oluş sırasıyla kapatılır. Tutar TL'dir; müşterinin döviz cinsinden kalan anaparasını DEĞİŞTİRMEZ, kasa / cari kaydı üretmez.
- **Değerleme farkı (dönem sonu, raporlama):** açık döviz bakiyesi × (güncel kur − açık kalemlerin FIFO ilk kuru). Yalnız ekranda
  bilgi; kaydedilmez, gerçekleşmiş farkla toplanmaz.
- İlk kuru bilinmeyen kalem (eski kayıt, açılış bakiyesi, USD ↔ EUR mahsubu) için kur farkı **hesaplanmaz**, "bilinmiyor" yazılır (tahmin yok).
- Resmî muhasebe fişi / vergi kaydı ÜRETİLMEZ. Bu sayılar mali müşavire bilgi içindir.

## 5. Kasa, banka, POS, çek
- USD nakit tahsilat → USD kasa; TL havale → TL banka; EUR nakit → EUR kasa. Ödeme para birimi seçilen hesabın para birimidir.
- Satışta nakit ödeme satırı ödeme para biriminde bir kasa arar (satış mağazasında); o para biriminde kasa YOKSA satış KAYDEDİLMEZ ve
  kullanıcıya açık uyarı verilir (v191; v190'da TL kasaya kurla yazılıyordu). Havale seçilen hesabın, kart POS hesabının para biriminde olmalı;
  satırın para birimi TL ya da satışın para birimi olabilir (USD satışta EUR satırı → engel; ayrı tahsilatla açık kurla mahsup edilir).
- POS: kart tahsilatı POS'un banka hesabının para biriminde (TL POS ile USD borç kapatma → TL POS kaydı + USD cari mahsubu);
  komisyon, valör, tahsil tarihi ve banka hesabı korunur.
- Çek: kendi para biriminde; tahsilde aynı para biriminde hesaba girer. Çek iptali / karşılıksızlığı cariyi çekin kaydındaki
  mahsup tutarı ve para birimiyle geri düzeltir.
- Virman aynı para birimindeki hesaplar arasında. Farklı para biriminde → **döviz bozdurma** (v191): kur ZORUNLU, iki kasa hareketi
  (`tur: 'Döviz Bozdurma'`, `kur`, `kurYon`, `kurKaynak`, `kul`, `pb`, `karsiPB`, `karsiTutar`). Sessiz çevrim yok.

## 6. Finansal kayıtlar silinmez
- Çekler (elle girilenler dahil) fiziksel silinmez: "iptal" kaydı (numara, tutar, para birimi, vade, cari, iptal tarihi, neden, kullanıcı korunur).
- Tahsilat / ödeme iptali: asıl hareket `iptal: true` olur; AYRI ters hareket (`tip: 'iptal'`, `iptalEdilen`) eklenir; kasa ve cari
  TEK işlemde (atomik) geri döner. Kasa yetmezse iptal yapılmaz. Aynı hareket iki kez iptal edilemez (Bulut 2'de işlem kimliği
  hareketten türetilir → ikinci cihazın iptali "zaten").

## 7. Eski kayıtlar (v189 ve öncesi) — tarihsel TL muhasebesi
- Eski satışlarda `cariPB` YOKTUR → etkisi TL'dir (dövizli satış TL karşılığıyla yazılmıştı). Bu kayıtlar **dövize çevrilmez**
  (çift borç olurdu), yeniden hesaplanmaz; iptal / geri alma / iade de TL olarak yapılır.
- Eski USD tedarikçi bakiyesi (`bakiyeUSD`) zaten USD'dir, aynen kullanılır.
- v189 tahsilat hareketi (`pb`, `tutarPB`, `kur`, `cariPB`, `cariTutar` ama `sema` yok): `tutar` TL'dir, kasa TL'dir; okunurken böyle yorumlanır.
- Yönetici ekranı **"💱 Döviz geçiş incelemesi"**: TL bakiyesinde geçmiş dövizli satışların TL karşılığı bulunan cariler listelenir
  (inceleme gerekir; otomatik düzeltme yok). Gerekirse yönetici, kurla açıkça mahsup (cari para birimi virmanı) yapar.
- Geçiş VERİ YAZMAZ (eski kayıtlara dokunmaz); tekrar açılış / tekrar yükleme ikinci borç ya da tahsilat üretmez.

## 8. Güvenlik ve atomiklik (Bulut 2)
- Tahsilat tek işlemdir: cari anahtarı (`c|id|bakiye` / `bakiyeUSD` / `bakiyeEUR`), kasa anahtarı ve hareket kaydı birlikte yazılır ya da hiçbiri.
- Kurallar (`firestore.v2.rules`): mağaza / depocu aynı para biriminde tahsilat yapabilir (kasa artışı = cari düşüşü − kesik, her para
  biriminde). Para birimleri FARKLI mahsup kuralla doğrulanamaz → yalnız yönetici / ortak, ya da güvenilir sunucu kipinde K14 denetimi.
- Sunucu denetimi **K14** (`doviz.mjs`): hareketteki ödenen / mahsup / kur / yön / para birimleri tutarlı mı, kasa ve cari anahtar farkı
  hareketle birebir mi, kur > 0 ve makul mü, para birimi geçerli mi. Uyuşmazsa işlem reddedilir.
- İdempotency: aynı işlem iki kez gönderilirse "zaten" (imza aynı); iptal kimliği hareketten türetilir.

## 9. v191 — bütün ticari yollar işlemin kendi para biriminde
| Yol | v191 davranışı |
|---|---|
| Ürün kartından "alım borcu yaz" | Ürün para biriminde: EUR → `bakiyeEUR`, USD → `bakiyeUSD`, TL → `bakiye` (eskiden EUR × kur TL'ye yazılıyordu). Korunan `kaydetUrun` değişmedi; onay penceresinin geri çağrısı sarmalanır (`_kaydetUrunSarmala` / `_alimOnayDuzelt`). |
| İş emri fason borcu (`cariBorcEkle`) | TL (fason ücreti TL); dövizli fasoncuda da USD'ye ÇEVRİLMEZ. |
| Çek cirosu | Çekin para biriminde kapatılır; başka para biriminde borca yalnız AÇIK kurla (`ci-borcpb`, `ci-kur`); çekte `ciroCariPB`, `ciroCariTutar`, `ciroKur`; sema 2 hareket (`tur: 'Çek Ciro'`). |
| Elle girilen çek | Para birimi seçilir (`ck-pb`); cariye işlenince o para biriminin bakiyesi (çekte `sema: 2`, `cariPB`, `cariTutar`). Kur farkı takibi yalnız TL çekte. Portföydeki çek DÜZENLENİNCE eski etki kaydın kendi kuralıyla geri alınır, yeni etki çekin para biriminde (eskiden USD carili firmada bugünkü kurla USD'ye çevriliyordu). |
| Kur takipli çekin kur farkı | TL (fark TL'dir); USD'ye çevrilmez. |
| Satış ödeme satırları | §5: kasa / banka / POS yoksa ya da para birimi uymazsa satış kaydedilmez, açık uyarı. Dövizli çek satırı çeki KENDİ para biriminde oluşturur. |
| Nakit iade | v190+ satışta satışın cari para birimindeki kasadan; başka para birimindeki kasa → engel (önce döviz bozdurma). Eski (cariPB'siz) satış TL. |
| Özel üretim kaporası | Siparişin para biriminde avans. Kasa farklı para birimindeyse kur ZORUNLU; sema 2 hareket (`tur: 'Kapora'`, `siparisId`). Kapora tahsilatı ile satıştan doğan borç AYRI: teslimde satış borcu yazılır, kaporadan mahsup ayrıca kaydedilir (`kaporaMahsup`) — çift borç / çift tahsilat yok. İade siparişin para birimindeki kasadan (`tip: 'kaporaIade'`). |
| Taksit | v190+ satışta borç satışın para biriminde; kasa farklıysa AÇIK kur (`tk-kur`); sema 2 hareket (`satisId`, `taksit`). Eski satış eski kuralla TL. İptal edilen taksitli dövizli satışın GERİ ALINMASI ödenmiş taksiti para biriminde geri yazar. |
| Portal satışı | Portal fiyatı TL → satış `cariPB: 'TL'` işaretli doğar. |
| Cari para birimi mahsubu (yönetici) | Bir para birimindeki alacağı / borcu başka para birimine AÇIK kurla aktarır: `tip: 'mahsup'`, kaynak `pb` + `tutar`, hedef `cariPB` + `cariTutar`, `kur`, `kurYon`. Kasa değişmez. |
| Gün sonu kasa sayımı | Kasa hareketi bağlı hesabın para birimi kanalında (TL / USD / EUR nakit ayrı); döviz bozdurma iki tarafıyla. |
| İlgili para biriminde kasa / banka yok | Tahsilat formunda uyarı (`o-pbuyari`); satış / kapora / taksit / iade KAYDEDİLMEZ, kullanıcıya ne yapacağı söylenir. |

Sunucu (Bulut 2): K9 taksit tahsilatı satışın `cariPB` anahtarını ve sema 2 hareketin `cariTutar`ını denetler; K10 kapora = bağlı
hareketlerin `cariTutar`ı; K2 kapora iadesi ve para birimi mahsubu hareketini (tür `genel` olsa da) cari anahtarlarıyla birebir karşılaştırır;
K14 her sema 2 hareketin kurunu / yönünü / mahsubunu doğrular.

## 10. v191 — eski cihaz engeli (muhasebe modeli)
- v191 ve sonrası her Bulut 2 işlemine `model: 2` yazar (`cekirdek.mjs` → `MUHASEBE_MODELI`). Eski uygulama (v190 dahil) bu alanı yazmaz.
- İşletme belgesinde (`isletme/{iid}`) `muhasebeModeli: 2` iken modelsiz / model < 2 işlem **sunucuda reddedilir** — üç katmanda:
  `firestore.v2.rules` (doğrudan yazım), `functions/islemUygula` (güvenilir sunucu kipi), bellek sunucusu (testler). İşlem dönüştürülmez,
  bakiyeye uygulanmaz, işlem kaydı oluşmaz.
- Bayrak KAPALIYKEN (varsayılan) eski cihazlar çalışmaya devam eder: geçiş dönemi işletmeyi durdurmaz.
- Bayrağı yalnız sahip açar (Firebase Console ya da sunucu; istemci işletme belgesini yazamaz) — bkz. `docs/YAYIN-ONCESI-KONTROL.md` 6i.
- v192: işlemler uygulama sürümünü de taşır (`uyg`). `enAzSurum` / `engelliSurumler` ile eski ya da hatalı sürüm engellenir (`surumEski`).
  **`muhasebeModeli` geri dönüşte DÜŞÜRÜLMEZ** — 0 yapmak v190 öncesi cihazların TL'ye çevrilmiş kayıt yazmasını yeniden açar (40m P3).
- v192: reddedilen işlemler "♻️ Eski işlemler" ekranında incelenir; yalnız TL olanlar kontrollü aktarılır (sabit kimlik → iki kez işlenmez), dövizli olanlar elle girilir.

### Bekleyen çevrimdışı işlemler (veri kaybı yok)
1. Önce BÜTÜN cihazlar v191'e güncellenir; her cihazın Bulut 2 durum ekranında "Gönderilmeyi bekleyen: 0" görülür (eski sürümde
   kuyrukta kalan işlemler bayrak kapalıyken normal gönderilir).
2. Sonra bayrak açılır. Bu andan sonra güncellenmemiş bir cihazın işlemi — kuyrukta bekleyen çevrimdışı işlemler dahil — reddedilir:
   - eski cihazda değişiklik geri alınır, işlem kuyrukta "reddedildi" olarak KALIR (silinmez, kendiliğinden yeniden gönderilmez);
   - cihaz v191'e güncellenmişse reddedilen işlemin içeriği (açıklama, etki, kayıtlar) `iq_b2_eskiModel`'e kalıcı yazılır, kullanıcıya
     uyarı gösterilir ve Bulut 2 durum ekranında liste olarak görünür;
   - yönetici listeyi kontrol eder, gerekiyorsa işlemi v191'de yeniden girer (eski para birimi modeliyle oluşmuş işlem otomatik çevrilmez).

## 11. Kalan TL'ye dönüşüm yolları ve gerekçeleri (bilerek korunanlar)
| Yol | Neden korunuyor |
|---|---|
| `cariPB`'siz eski satışların cari etkisi, iptali, iadesi, geri alınması (korunan `applySatis` / `revertSatis` / `silSatis` / `satisGeriAl` içindeki `× satisDiv`) | Kayıt TL karşılığıyla yazılmıştı; dövize çevirmek çift borç ya da tahmini kur olur. v190+ satışta sarmalayıcılar etkiyi para birimine taşır. |
| USD satışta TL ödeme satırı (`odemeKalan`, `odemeOzet`, `_tl`) | Satış formunda AÇIKÇA girilen satış kuruyla; kur kayıtta (`satisKur`). |
| Eski USD carili çekin geri alınması (`islemKur`) | Eski etkinin TAM tersini almak için (yeni etki üretmez). |
| Eski satışta taksit (`taksitOdeKaydet` eski dal) | Eski satışın borcu TL'dir; kasa TL olmak zorunda (başka kasa → engel). |
| Özel üretim siparişi TL | Sipariş formu TL fiyatla açar; kapora başka para birimindeki kasaya yalnız açık kurla girer. |
| Portal fiyatları TL | Portal TL fiyat gösterir; satış `cariPB: 'TL'` işaretli. |
| Bilgi amaçlı ≈TL toplamlar (ana sayfa, raporlar, ciro, nakit akışı, stok değeri) | Ekranda "≈" bilgi; kayıt / bakiye üretmez. |
| WhatsApp ekstre metni | TL ekstre metni; dövizli bakiyeler ayrıca yazılır, kayıt üretmez. |
