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
- `test/emulator/40e-bulut2-kurallar.mjs` (yerel emülatör, 10 tekrar) — 46/46; E8 (yetki) ayrıca 32/32. Gerçek Firebase'e 0 istek.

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
1. `index.html` entegrasyonu: Bulut 2 modu (cihaz bayrağı `iq_bulutMimari=2` + bulut ayarındaki `bulutMimari:2` geçiş işareti),
   `save()` → `yakala`, eski yazım yolları (`canliYaz`, `canliYazHemen`, `canliGonder`, `canliBaslat`, `otoSenkron`, dinleyici geri yazması)
   Bulut 2'de KAPALI (çift kayıt olmasın), tahsilat/satış tür etiketi, durum ekranı + rozet, `sw.js` önbelleğine modüller.
2. CI testi: uygulama + bellek sunucusu (iki sayfa, Playwright köprüsü) — tahsilat/satış/transfer uçtan uca.
3. Emülatör testi: GERÇEK uygulama iki cihaz (39d sarmalayıcısıyla) + v2 kuralları.
4. Canlıya geçmeden önce: kuralları/dizinleri sahibin yayınlaması, eski verinin bir kez Bulut 2'ye yüklenmesi (yönetici cihazı), tüm cihazların geçişi.
