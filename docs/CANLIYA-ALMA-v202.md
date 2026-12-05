# v202'yi canlıya alma — kısa kontrol listesi

**Durum:** yayın dalında (canlı site) v171 var (12.11.2026). Hazır sürüm v202: arada 31 sürüm.
**Yol:** ÖNCE v202 eski bulut düzeniyle (Bulut 2'ye GEÇMEDEN) canlıya alınır. Bulut 2 geçişi ayrı ve sonraki iştir
(`docs/YAYIN-ONCESI-KONTROL.md`, `docs/GECIS-PLANI-bulut2.md`; Blaze planı, sunucu işlevleri vb. ister).

İşaretler: ☐ yapılmadı · ☑ yapıldı. Sıra önemlidir.

## A. Hazırlık (canlı hâlâ v171'deyken)
- ☐ Her cihazda Ayarlar → **Yedek indir** (dosya bilgisayarda saklanır).
- ☐ Firebase Console → **IQ Basics (canlı)** → Firestore Database → Rules: mevcut kuralın tamamını kopyalayıp bilgisayara kaydet (geri dönüş için).
  Beklenen: ilk satır `rules_version = '2';`, ikinci satır `// IQ Basics — Firestore güvenlik kuralları (Faz 2 …`, 133 satır
  (yayın dalındaki `firestore.rules`). İlk satır `// ⚠️ BULUT 2 TASLAĞI` ise canlı `firestore.v2.rules` kullanıyor → yayınlanacak dosya o olur.
- ☐ Kural geçmişinde beklenmeyen (ör. 5 Aralık 2026 tarihli) bir sürüm yok; varsa önceki sürüme dönülür.

## B. Yayın günü (iş bitiminde, gün sonu kaydedildikten sonra)
1. ☐ **Kurallar:** canlıya `firestore.rules` (v202) yayınlanır. Mevcut kuraldan fark: yalnız sona eklenen "v202 GÜN SONU" bölümü
   (206 satır; hiçbir eski satır değişmez). Yayından sonra kural geçmişinde bugünün tarihli kaydı görünmeli.
2. ☐ **Uygulama:** kullanıcı "yayına al" der → yayın dalı v202'ye alınır (GitHub Pages birkaç dakikada yayınlar).
3. ☐ **Bütün cihazlar AYNI GÜN güncellenir** (uygulamayı kapat-aç; Ayarlar'da `2026.07.24-202`). Eski sürüm cihaz bırakılmaz:
   v190 öncesi sürüm dövizli satışı TL'ye çevirerek kaydeder, iki düzen karışır.

## C. İlk açılışta kontroller (yönetici)
- ☐ Bir satış + bir tahsilat → başka cihazda görünüyor.
- ☐ Gün sonu: kayıt "sunucu onaylı" etiketiyle görünüyor (kurallar yayınlı değilse "sunucu reddetti" taslağı çıkar → B1'e dön).
- ☐ Satışlar → "⚠️ Eksi stok" raporu incelendi (eski eksi stoklar silinmez; gerçek sayımla düzeltilir).
- ☐ Çok mağazalıysa: Satışlar → 🕒 Bekleyen Siparişler → "✂️ Kırık stok" → "Bilinmeyen" satırları fiilen sayılıp doğru mağazaya aktarıldı.
- ☐ Dövizli nakit alınıyorsa Kasa → "+ Hesap" ile USD / EUR kasa açıldı (yoksa dövizli nakit satış kaydedilmez, uygulama söyler).
- ☐ Kur Ayarlar'dan güncel.

## D. Personele anlatılacaklar (v172–v202 başlıca değişiklikler)
- Stok yetmezse satış eksik kısmı **bekleyen siparişe** alır; stok gelince ayırmayı yönetici / ortak "Ön Sipariş Onayları"ndan yapar.
- Para alınacak sipariş "🧵 Özel üretim" olarak açılır (kapora); normal ön siparişte ödeme alınmaz.
- Tek parça satış: "✂️ Tek parça". Kesinleşmiş satışın tutar / kalem / ödeme değişikliği mağazada **düzeltme talebi** olur, yönetici onaylar.
- Satış iptalinde çek silinmez, "🚫 İptal" görünür. İadede kabul edilen mağaza seçilir.
- Tahsilat / ödemede para birimi ve kur girilir; cari kartında TL / USD / EUR ayrı. Kasalar arası döviz → "Transfer" ekranında bozdurma.
- Gün sonu (v202): kaydedilen gün donar. Değiştirmeyi yalnız yönetici / ortak yapar, en az 10 karakter gerekçe ister;
  her değişiklik "🕘 Değişiklik geçmişi"nde kalır. İnternet yokken bugünün kaydı "bekliyor" olarak saklanır, bağlantı gelince gider.

## Geri dönüş
| Ne | Nasıl | Not |
|---|---|---|
| Kurallar | A'da kaydedilen eski kuralı yeniden yapıştır → Publish | Gün sonu geçmişi silinmez, yalnız yazılamaz / okunamaz olur |
| Uygulama | Yayın dalı v171'e geri alınır | v202'nin dönüştürdüğü veriler (kırık stok mağazası, dövizli kayıtlar) v171'de tam görünmeyebilir → asıl güvence A'daki yedekler |
