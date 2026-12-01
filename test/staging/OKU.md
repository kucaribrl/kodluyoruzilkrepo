# Staging kabul testleri (K1–K22) — gerçek Firebase staging projesinde

Bu klasördeki betikler, uygulamanın **gerçek ekran fonksiyonlarını** 8 gerçek test hesabıyla **staging** projesinde (`iq-basics-staging`) çalıştırır.
Her adımın beklenen etkisi testin kendi defterinde iş girdilerinden hesaplanır ve staging Firestore özetleriyle karşılaştırılır.

- CI'da **çalışmaz** (dosya adları `*.test.mjs` değil): ağ, staging projesi ve yetki ister.
- Canlı `iq-basics` projesine **hiçbir istek gitmez**: Firebase CLI ve REST çağrıları `koruma.mjs` üzerinden yapılır; canlı kimlik geçen her komut
  çalıştırılmadan reddedilir. Tarayıcıda da canlıya giden istekler engellenir ve sayılır.
- Depoda **parola, anahtar ya da Firebase yapılandırma dosyası yoktur.**
  - Test hesapları: `staging/test-hesaplari.local.md` (git'e girmez; `docs/STAGING.md` bölüm 4 adım 8 tablosuna göre hazırlanır).
  - Yetki: `FIREBASE_TOKEN` ortam değişkeni (Firebase CLI yenileme anahtarı). Anahtar yazdırılmaz, dosyaya yazılmaz.
  - Staging web adresi ve proje: `IQ_STAGING_PROJE` (varsayılan `iq-basics-staging`), `IQ_STAGING_SITE` (varsayılan `https://<proje>.web.app/`).
- Testler staging **verisine yazar**. Önce yedek alın, sonra geri yükleyin. Yedek dosyası işletme verisi içerir — depoya koymayın.

## Çalıştırma (depo kökünden)

```bash
npx -y firebase-tools@15.37.0 --version          # bir kez: koruma.mjs Firebase CLI'ın herkese açık OAuth istemci kimliğini buradan okur
```
```bash
Y=$(mktemp -d)/baslangic.json; node test/staging/yedek.mjs al "$Y"
```
```bash
IQ_STAGING_CIKTI=$(mktemp -d) node test/staging/kabul.mjs          # bütün bölümler; yalnız bir yere kadar: node test/staging/kabul.mjs K5
```
```bash
node test/staging/yedek.mjs geriyukle "$Y"                          # test verisini sil, başlangıç verisini birebir geri yükle (sonunda 0 fark beklenir)
```

## Kapsam
| Bölüm | İçerik |
|---|---|
| S0 / Y | 6 cihaz gerçek hesaplarla bağlanır (personel girişiyle ekran rolü); rol görünürlükleri ve yasak işlemler |
| K1–K22 | `docs/KABUL-TESTLERI.md` "Staging'de çalıştırma" tablosu. K17 portal onayı yönetici hesabıyla (uygulama yalnız yöneticiye açar) |
| K2 (v194) | Seri bozma; **ilk satışta tek parça** (mağaza); kesinleşmiş satışın kırık düzeltmesi **talep** olur, satış / stok / cari değişmez; yönetici **onayı tek işlem**; düzenleme talebinin **reddi**; ekranı atlayan doğrudan yazımın **dağıtılmış kurallarca reddi** |
| K21 | Mağaza mutabakatı; "sunucu denetimi uyuşmazlığı" bölümü Cloud Functions ister → **BLOCKED** (Spark'ta yok) |
| SON | Sunucudaki bütün stok / cari / kasa anahtarları = başlangıç + bağımsız defter; canlıya istek 0; sayfa hatası yok |

Sonuçlar `$IQ_STAGING_CIKTI/kabul/kabul-sonuc.json` dosyasına yazılır (her kontrol: ad, sonuç, sapma ayrıntısı; her adım: beklenen ve gerçekleşen değişim).
