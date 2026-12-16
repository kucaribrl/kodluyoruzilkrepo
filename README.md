# IQ Basics — Toptan Tekstil Yönetimi

Tek dosyalık (index.html) çevrimdışı çalışabilen bir PWA: stok, satış, cari, kasa/çek,
üretim (iş emri, fason), envanter (kumaş/aksesuar siparişi ve teslim), müşteri sipariş
portalı, raporlar, termal fiş, WhatsApp ve yazıcı otomasyonu. Çok cihazda Firebase
üzerinden canlı senkron çalışır ("Bulut 2": her kayıt ayrı belge, `js/bulut2/`).

- **Canlı uygulama:** https://kucaribrl.github.io/kodluyoruzilkrepo/
- **Yayınlama / bulut kurulumu:** `YAYINLAMA.md`
- **Bulut kuralları:** `firestore.v2.rules` ve `storage.rules` (Console'a yapıştırılıp yayınlanır — `YAYINLAMA.md`)

## Klasörler
| Yer | Ne |
|---|---|
| `index.html` | Uygulamanın tamamı (arayüz + veri modeli) |
| `js/` | Modüller: Bulut 2 senkronu (`js/bulut2/`), renk motoru, gün sonu geçmişi, defter izleme |
| `functions/` | Cloud Functions (sunucu denetimi, mutabakat) |
| `sw.js`, `manifest.webmanifest` | PWA: çevrimdışı önbellek, kurulum |
| `yazici-agent/` | Bilgisayardaki termal yazıcıdan otomatik fiş basan ajan (Windows) — `BASLA-TR.md` |
| `wa-agent/` | WhatsApp mesajlarını otomatik gönderen ajan (Windows) — `OKU.md` |
| `sessiz-yazici/` | Tarayıcıdan sessiz yazdırma kısayolu |
| `test/` | Playwright uçtan uca testler — `test/OKU.md` |

## Geliştirme
- Sürüm damgası `index.html` içinde `APP_SURUM`, önbellek adı `sw.js` içinde `CACHE`; ikisi
  aynı numarayı taşımalı (CI kontrol eder). Her yayında ikisi birlikte artırılır.
- Para modeli: kalem fiyatları TL'dir; satışın `tutar` alanı satış para birimindedir,
  `satisDiv(s)` PB→TL çarpanıdır.
- Testler: `npm i playwright` (bir kez) → `node test/calistir.mjs` (tam takım, paralel) · seçili: `node test/calistir.mjs 55 94` — ayrıntı `test/OKU.md`
- GitHub Actions her push'ta testleri, sürüm tutarlılığını ve bat/vbs/ps1 satır sonlarını kontrol eder.

## Lisans
MIT
