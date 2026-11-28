# BULUT 2 — yeniden yapılandırma ilerleme kaydı

Son güncelleme: 2026-11-28 · dal `claude/busy-einstein-wxx9a9`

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

## Testler (son sonuç)
- `test/40-bulut2-cekirdek.test.mjs` (CI) — 44/44.
- `test/41-bulut2-uygulama.test.mjs` (CI) — 20/20: GERÇEK uygulama iki cihaz (bellek sunucusu köprüsü).
- `test/emulator/40e-bulut2-kurallar.mjs` (yerel emülatör, 10 tekrar) — 46/46; E8 (yetki, V1–V21) 32/32. Gerçek Firebase'e 0 istek.
- `test/emulator/40f-bulut2-uygulama.mjs` (yerel emülatör, GERÇEK uygulama + gerçek SDK + v2 kuralları) — F1–F4 geçti.
- Eski paket 01–39: değişmedi (29 bilinen 37/9; 30 T34 sürüm beklentisi 176'ya güncellendi — her sürümde yapılan güncelleme).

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

## Bilinen sınırlar (bilerek)
- Satışın kalem toplamı ↔ cari etkisi, stok etkisinin satış kalemleriyle eşleşmesi kurallarla denetlenemez (kural dilinde döngü yok):
  tam güven için sunucu katmanı (Cloud Functions) gerekir — henüz yok.
- Yönetici dışı rolde iade, satış düzeltmesi (cariyi azaltan) ve kasadan para çıkışı REDDEDİLİR → yöneticiye kalır (bilinçli iş kuralı).
- Aynı kayıt (ör. cari adı) iki cihazda aynı anda düzenlenirse kayıt düzeyinde son yazan kazanır (sayaçlar etkilenmez).
- Büyük veride her `save()` tam tarama yapar (3000 ürün + 12000 hareket ≈ 130 ms); kirli-kayıt izlemesi ileride.

## Sıradaki adımlar
1. Diğer modüllerin tür etiketleri ve uçtan uca testleri: çek tahsil/ciro, POS valörü, kumaş alımı, üretim (iş emri, fason), gün sonu,
   ortak harcama, gider — şu an "genel" işlem olarak gider (yönetici/ortak rolünde çalışır; mağaza/depocu rolünde kurallar reddeder ve ekranda görünür).
2. Sunucu katmanı (Cloud Functions) tasarımı: satış toplamı ↔ cari etkisi, stok ↔ kalem eşleşmesi, iade — kural dilinin denetleyemediği kısım.
3. Büyük veri: kirli-kayıt izlemesiyle `save()` taramasını küçültmek; satış/hareket geçmişini tarih penceresiyle dinlemek.
4. Eski `veri/*` belgelerinin geçişten sonra salt okunur yapılması (kural) ve eski senkron kodunun kaldırılması (bütün cihazlar geçince).
5. Canlıya geçmeden önce: kuralları/dizinleri sahibin yayınlaması, eski verinin bir kez Bulut 2'ye yüklenmesi (yönetici cihazı), tüm cihazların geçişi.
