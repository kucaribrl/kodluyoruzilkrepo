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

## K17'ye özel kısa doğrulama — `k17.mjs` (v199)
Staging sitesine **deploy etmeden** depodaki uygulamayı doğrular: `staging/paketle.mjs` ile staging paketi (ORTAM_ZORLA = staging, canlı kimlik reddedilir)
geçici klasörde üretilir ve yalnız bu makinede `127.0.0.1` üzerinde sunulur; staging'in herkese açık web ayarı staging sitesinden okunur. Yalnız 3 hesap
(Yönetici, Portal Müşteri 1 / 2). Staging verisine yazar → önce yedek, sonra geri yükleme (yukarıdaki `yedek.mjs` adımları).
```bash
IQ_STAGING_CIKTI=$(mktemp -d) node test/staging/k17.mjs          # IQ_K17_SIPARIS=5 (varsayılan): Portal Müşteri 1'in sipariş sayısı
```
| Kontrol | İçerik |
|---|---|
| Bağlantı | 3 hesap yerel uygulamadan staging'e; sürüm = depodaki `APP_SURUM`; yönetici Portal ekranında değil (orada eşleme yeniden denenir) |
| Her sipariş | Yönetici cihazının hatırladığı eşleme silinir → hesap her siparişte AĞDAN okunur (hatanın yolu). Onay ÖNCESİ yönetici cihazında cari 9104, Firestore `k_bekleyenPortal` kaydında 9104; 25 ms aralıklı geçmişte 9104'ten geri dönüş yok (eski yankı eşlemeyi silmez) |
| Onay | Bir sipariş onaylanır: Merkez Tişört Beyaz −1, 9104 cari +100 TL, başka değer değişmez (bağımsız hesap); tek satış 9104 / 100 TL / TL / Merkez / portal; kalan siparişler 9104'te bekler |
| Gizlilik | Portal Müşteri 2, Müşteri 1'in sipariş / bekleyen / satış / bakiye kayıtlarını okuyamaz |
| Son | Bütün stok / cari / kasa = başlangıç + defter; kuyruk boş; canlıya istek 0; sayfa hatası yok |

Yönetici girişi yerel adresten reddedilirse (alan adı / referer kısıtı) test **hiçbir şey yazmadan** `DUR` ile çıkar (çıkış 3); güvenlik ayarı değiştirilmez.
Sonuç: `$IQ_STAGING_CIKTI/k17/k17-sonuc.json` (her sipariş: eşleme süresi, yerel / bulut cari, mid geçmişi).

## Gün sonu kuru — `k20-kur.mjs` (v200–v201)
Staging sitesine **deploy etmeden** depodaki uygulamayı doğrular (`k17.mjs` gibi yerel staging paketi). Cihazlar: A ve D = Yönetici (iki ayrı oturum),
B = Merkez mağaza (depodaki sürüm); C = Yönetici, staging sitesinde yayında olan **eski sürüm**. Kur servisinin yanıtlarını test verir ya da engeller.
Staging verisine yazar → önce yedek, sonra geri yükleme (yukarıdaki `yedek.mjs` adımları).
```bash
IQ_STAGING_CIKTI=$(mktemp -d) node test/staging/k20-kur.mjs
```
| Aşama | İçerik |
|---|---|
| 1 | Eski veri: para birimi zamanı yok → "zamanı bilinmiyor" + uyarı; açılış kuru değiştirmez |
| 2–5 | Kısmi güncelleme (yalnız dolar / yalnız euro), iki cihaz arası korunma, eşzamanlı güncelleme — öbür para biriminin değeri ve zamanı ezilmez |
| 6 | Gün sonu kaydı: fark, kur, para birimi zamanları bağımsız defterle aynı; A ve D'de kayıt sunucuyla alan alan aynı (alan sırasından bağımsız). Mağaza (B) kaydı almaz, doğrudan okuması reddedilir |
| 8 | Eski sürüm cihaz kuru değiştirir → depodaki sürüm bu kuru eski zamanla "güncel" göstermemeli (v201: "zamanı bilinmiyor" + uyarı) |
| 8b–8d | Eski cihaz aynı değeri yeniden yazar (zaman = değerin doğrulandığı an, eski cihazın yazma anı değil); değer 42 → 40 → 42 (arada bilinmiyor, dönüşte gerçek doğrulanma anı); iki Yönetici aynı anda farklı dolar kuru yazar (üç cihaz sunucuyla aynı; zaman ya bilinmiyor ya da ekrandaki değerin kendi damgası) |
| 7 | Saat 1 gün ileri: o günün satışı iptal + kur değişir → kayıt bit bit aynı; A ve D'de kilitli görünüm kayıttaki değerler |
| SON | Kuyruk boş; canlıya istek 0; sayfa hatası yok |

Sonuç: `$IQ_STAGING_CIKTI/k20kur/k20kur-sonuc.json`. Son sonuç kaydı: `docs/STAGING.md` bölüm 6e.
