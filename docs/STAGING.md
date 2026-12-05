# IQ Basics — Firebase STAGING (test) ortamı

Amaç: kabul testlerini (K1–K22) gerçek işletme verisine ve canlı Firebase projesine (`iq-basics`) DOKUNMADAN, gerçek Firebase servisleri
üzerinde yapmak. Bu belge hazırlık durumunu, kurulum adımlarını, dağıtım ve geri almayı ve maliyeti anlatır.
**Kurulum durumu (2026-11-30, Faz A):** staging projesi `iq-basics-staging` Firebase CLI ile, her adım ayrı onayla kuruldu. Canlı `iq-basics` projesine hiçbir komut gönderilmedi.
- Adres: https://iq-basics-staging.web.app (v193 staging paketi). Firestore (Native, `europe-west1`) + `firestore.v2.rules` + dizinler. Auth e-posta / şifre; yetkili alanlar yalnız staging adresleri.
- Test hesapları (`...@example.com`, bölüm 4 adım 8 tablosu) ve `kullanicilar/{uid}` belgeleri hazır. Parolalar git'e girmeyen `staging/test-hesaplari.local.md` dosyasında.
- Örnek veri uygulamanın kendi yoluyla yüklendi (Bulut 2 "ilk yükleme"). Sunucu özetleri örnek veriyle birebir: cari ve hesap bakiyeleri, lokasyon × renk stokları, hammadde. `isletme/iqbasics`: `muhasebeModeli` = 2, `enAzSurum` = 193.
- **Atlananlar:** Storage (yeni projede Blaze ister; fotoğraf testi yok) ve Cloud Functions (Faz B, Blaze onayı verilmedi). Maliyet: 0 (Spark).
- **Dizin notu (düzeltildi):** `firestore.v2.indexes.json` içindeki `ozet (t, __name__)` ve `k_cariler (q_tip, __name__)` dizinleri Firestore'un tek alanlı otomatik dizininin aynısıydı (her dizin örtük olarak son alanın yönünde `__name__` ile biter); Firestore bunları HTTP 400 "not necessary" ile reddediyor, dizin dağıtımı yarıda kalıyordu. Dosyadan çıkarıldılar; kalan 4 dizin staging'de yüklü olanlarla birebir aynı. Staging'de (gerçek Firestore) fasontakip / mağaza / depocu rolleriyle bu sorgular (sayfalama dahil) dizin hatası vermeden çalıştı. Test 64 bu tür dizinin dosyaya yeniden girmesini engeller. **Pazar analitiği dizini eklendi:** `pazarOlay (magaza artan, guncel azalan)` dosyaya eklendi ve staging'e yüklendi. Dizinden önce staging'de 650 deneme oturumuyla uygulama sırasız yedek okumaya düşüyor ve en yeni 500'ü göstermiyordu. Dizinden sonra yedeğe düşmeden tam olarak en yeni 500 geldi; 200'lük imleç sayfalaması 650 kaydı eksiksiz, kopyasız ve kesintisiz sırada verdi; başka mağazanın kayıtları gelmedi. Deneme kayıtları sonra silindi.

## 1. Mevcut yapı (inceleme bulguları)
| Bileşen | Bugünkü durum | Staging için anlamı |
|---|---|---|
| Firebase bağlantı bilgileri | `index.html` içinde sabitti (canlı `iq-basics`) | v193: `FB_ORTAMLAR` (canlı + staging) ve ORTAM seçimi (bölüm 2) |
| Firestore kuralları | `firestore.v2.rules` (Bulut 2 + eski 8 belge kuralları birlikte); `firestore.rules` eski | Staging'e `firestore.v2.rules` yüklenir |
| Dizinler | `firestore.v2.indexes.json` | Staging'e yüklenir |
| Storage kuralları | `storage.rules` (yol `isletme/iqbasics/…`) | Aynen; fotoğraf testi isteğe bağlı |
| Cloud Functions | `functions/` — Node 22, `firebase-functions` 6 (2. nesil), `firebase-admin` 13, bölge `europe-west1`. İşlevler: `islemUygula` (çağrılabilir), `mutabakat` (çağrılabilir), `islemDenetle`, `musteriYansit`, `portalSiparisAl` (Firestore tetikleyicileri) | Uygulama işlev adresini proje kimliğinden kurar → staging'de kendiliğinden staging işlevleri |
| Kimlik doğrulama | Firebase Auth e-posta / şifre; roller `kullanicilar/{uid}` (`rol`, `onay`, `lokler`) | Staging'de AYRI test hesapları |
| PWA dağıtımı | GitHub Pages: `https://kucaribrl.github.io/kodluyoruzilkrepo/`; `sw.js` önbellek (`iqbasics-vN`) | Staging AYRI adreste (Firebase Hosting `<proje>.web.app`) → ayrı önbellek ve ayrı tarayıcı verisi |
| Yazıcı / WhatsApp ajanları | `yazici-agent/agent.js`, `wa-agent/…` içinde canlı proje sabit | Staging'de ÇALIŞTIRILMAZ (K1–K22 bunları gerektirmez) |
| Dış servisler | Kur (`open.er-api.com`), Cloudinary (ayarlıysa) | Staging örnek verisinde Cloudinary yok; kur elle girilir |

## 2. Canlıya yanlışlıkla bağlanmayı engelleyen kontroller (v193, test 63)
- **Canlı adres** (`kucaribrl.github.io`) her zaman canlı projeyi kullanır; davranış değişmedi.
- **Staging yalnız açık işaretle seçilir:**
  - staging paketi (`ORTAM_ZORLA = 'staging'`);
  - staging barındırma adresi (`<proje>.web.app`, `<proje>.firebaseapp.com`);
  - yerelde `?ortam=staging` (cihazda hatırlanır; `?ortam=canli` ile geri alınır).
- **Staging, canlı proje kimliğiyle ASLA başlamaz.** Elle canlı bilgi yazılsa bile bağlanmaz.
- **Staging paketi canlı adrese yüklenirse bulut tamamen KAPALI kalır.** Kırmızı uyarı çıkar; ne canlı ne staging projesine bağlanılır.
- **Staging ayarları boşken bulut kapalıdır.**
- **Ekranda sürekli mor "🧪 STAGING" şeridi** ve başlıkta `[STAGING]` görünür.
- **Staging tarayıcı verisi ayrı anahtarda tutulur** (`oztekstil_v2_staging`). Aynı tarayıcıda canlı veriyle karışmaz.
- **Paketleme betiği** (`staging/paketle.mjs`) şunları reddeder:
  - canlı proje kimliği;
  - adında `staging` ya da `test` geçmeyen kimlik;
  - projeyle uyuşmayan `authDomain`;
  - eksik alan.

  Ürettiği `.firebaserc` yalnız staging projesini, `DAGITIM.txt` yalnız `--project <staging>` komutlarını içerir.
- Bilinen sınır: işaretsiz yerel açılış (`localhost`) geriye uyum için canlı yapılandırmayı kullanır. Yerelde staging için `?ortam=staging` kullanın.

## 3. Gerekli servisler, plan ve maliyet
| Servis | Gerekli mi | Plan | Not |
|---|---|---|---|
| Firestore (Native) | Evet | Spark (ücretsiz) yeter | Ücretsiz kota (fiyat sayfasındaki güncel değerler): günde ~50 000 okuma, ~20 000 yazma, 1 GiB depolama. K1–K22 bir günde birkaç bin işlem |
| Authentication (e-posta / şifre) | Evet | Spark | Test hesapları |
| Hosting | Evet (staging adresi) | Spark | Ücretsiz kota: ~10 GB depolama, ~360 MB / gün aktarım |
| Cloud Functions | **Güvenilir sunucu kipi ve portal sunucusu denenecekse** | **Blaze (kullandıkça öde)** | 2. nesil işlevler Cloud Run + Cloud Build + Artifact Registry kullanır. Ücretsiz kotalar (çağrı, CPU, derleme dakikası) staging'i karşılar. Asıl olası küçük gider işlev imajlarının Artifact Registry'de saklanması (aylık birkaç sent – 1 USD civarı) |
| Cloud Storage (fotoğraf) | İsteğe bağlı | Yeni projelerde varsayılan bucket için Blaze gerekebilir | Firebase 2024'ten beri yeni projelerde Storage için Blaze istiyor; fotoğrafsız test edilebilir |
| App Check, Analytics, Crashlytics | Hayır | — | Açmayın |

**Öneri:**
- **Faz A — Spark, ücretsiz:** Firestore + Auth + Hosting ile K1–K22'nin işlev gerektirmeyenleri (doğrudan yazım kipi).
- **Faz B — Blaze:** yalnız sunucu kipi (`sunucuZorunlu`) / portal sunucusu denenecekse; bütçe uyarısıyla.
  - Google Cloud → Faturalandırma → Bütçeler: aylık **5 USD** bütçe, %50 / %90 / %100 e-posta uyarısı.
  - Bütçe harcamayı DURDURMAZ, yalnız uyarır.
  - Beklenen staging maliyeti ~0–1 USD / ay.

Fiyatlar değişebilir; açmadan önce https://firebase.google.com/pricing sayfasından doğrulayın.
**Blaze'e geçmek ve kart tanımlamak sizin onayınızı gerektiren dış servis işlemidir.**

## 4. Firebase Console'da staging kurulumu (sizin yapacağınız adımlar)
1. **Proje oluştur:** https://console.firebase.google.com → Proje ekle.
   - Ad / kimlik: `iq-basics-staging` (kimlikte `staging` geçmeli; paketleme başka kimliği kabul etmez).
   - Google Analytics: **kapalı**.
2. **Firestore:** Build → Firestore Database → Create database → **Production mode** → konum `europe-west1` (işlevlerle aynı bölge; sonradan değişmez).
3. **Authentication:** Build → Authentication → Get started → Sign-in method → **Email/Password → Enable**.
   - Settings → Authorized domains: `iq-basics-staging.web.app` ve `iq-basics-staging.firebaseapp.com` listede olmalı (varsayılan).
   - **Canlı adresi (`kucaribrl.github.io`) EKLEMEYİN.**
4. **Hosting:** Build → Hosting → Get started. Yalnız etkinleştirin; dağıtım 6. adımda.
5. **Web uygulaması bilgileri:** Proje ayarları → Genel → "Web uygulaması ekle" (takma ad: `iq-staging`, Hosting kutusu işaretsiz) → yapılandırma bilgilerini kopyalayın.
   Depoda `staging/staging-firebase.ornek.json` → `staging/staging-firebase.json` olarak kopyalayıp doldurun. Bu dosya depoya girmez (`.gitignore`); bilgiler gizli değildir.
6. **Paket ve dağıtım** — kendi bilgisayarınızda; Firebase CLI gerekir: `npm install -g firebase-tools`, sonra `firebase login`:
   ```bash
   node staging/paketle.mjs --yapilandirma staging/staging-firebase.json --cikti dist-staging
   ```
   ```bash
   cd dist-staging
   ```
   ```bash
   firebase deploy --project iq-basics-staging --only firestore:rules,firestore:indexes,storage
   ```
   ```bash
   firebase deploy --project iq-basics-staging --only hosting
   ```
   Komutlar `dist-staging/DAGITIM.txt` içinde de yazılıdır. Hiçbir komutta `--project iq-basics` YAZMAYIN.
7. **(Faz B, isteğe bağlı) Blaze + işlevler:**
   - Proje ayarları → Kullanım ve faturalandırma → Blaze; önce bütçe uyarısını (bölüm 3) kurun.
   - Sonra `dist-staging` içinde:
     ```bash
     cd functions && npm install && cd .. && firebase deploy --project iq-basics-staging --only functions
     ```
8. **Test hesapları:** staging adresinde (`https://iq-basics-staging.web.app/#siparis`) her hesap için Kayıt Ol. Firestore → Data → `kullanicilar/{uid}`:
   | Hesap | `rol` | `onay` | `lokler` |
   |---|---|---|---|
   | yönetici | `admin` | `true` | — |
   | ortak | `ortak` | `true` | — |
   | Merkez mağaza | `magaza` | `true` | `["L-merkez"]` |
   | Bölge mağaza | `magaza` | `true` | `["L-bolge"]` |
   | depocu | `depocu` | `true` | `["D-ana","D-mamul","D-sevk"]` |
   | fason takipçi | `fasontakip` | `true` | `["D-mamul"]` |
   | 2 müşteri (portal) | — | — | Portalda Kayıt Ol → Müşteri; yönetici onaylar ve "Deneme Portal Müşteri 1 / 2" carisine bağlar |

   Gerçek kişilerin e-postasını kullanmayın; test için ayrı adresler açın.
9. **Örnek veri:** yönetici hesabıyla staging adresinde Ayarlar → Yedek yükle → `staging/ornek-isletme.json`. Sonra Ayarlar → Canlı Bulut → "Bütün cihazları Bulut 2'ye geçir".
   Sonuç: 2 mağaza, 3 depo, 3 ürün, 10 cari, TL / USD / EUR hesaplar, 2 POS.
10. **Bayraklar** (Firestore → Data → `isletme/iqbasics`): `muhasebeModeli` = 2, `enAzSurum` = 193.
    Faz B'de ayrıca `sunucuZorunlu` = true (ve isteğe bağlı `portalSunucu` = true).

## 5. Geri alma (yalnız STAGING projesinde)
| Ne | Nasıl |
|---|---|
| Uygulama (Hosting) | Console → Hosting → Release history → önceki sürümde "Rollback" |
| Firestore / Storage kuralları | Console → Firestore → Rules (Storage → Rules) → geçmişten önceki sürüm → Publish; ya da önceki commit'ten paketleyip `--only firestore:rules` |
| Dizinler | Önceki commit'ten paketle → `--only firestore:indexes` (fazla dizin silinmez; sorun değil) |
| Sunucu işlevleri | Önceki commit'ten paketle → `--only functions`; acil durumda `firebase functions:delete islemUygula --project iq-basics-staging` ve `sunucuZorunlu` = false |
| Test verisi sıfırlama | En temizi: staging projesini silip yeniden oluşturmak (bölüm 4). Ya da Firestore'da `isletme` koleksiyonunu silip örnek veriyi yeniden yüklemek. Her cihazda tarayıcı verisini temizleyin (staging adresi için) |
| Blaze'den çıkış | Proje ayarları → Kullanım ve faturalandırma → planı Spark'a düşür (önce işlevleri silin) |

Canlı projede (`iq-basics`) bu adımların HİÇBİRİ yapılmaz.

## 6. Staging'de K1–K22
`docs/KABUL-TESTLERI.md` → "Staging'de çalıştırma". Örnek verideki ürün, cari ve hesap adları K adımlarıyla eşleşir.
Her test turundan önce veri sıfırlanır (bölüm 5) ve gün başında yönetici "📸 Kapanış görüntüsü" alır. Gün sonunda "🧮 Mağaza mutabakatı" her mağazada "Tutarlı" olmalıdır.

## 6b. Staging test düzeneği (v194)
`test/staging/` — K1–K22'yi staging'de gerçek ekranlarla çalıştıran, beklenenleri bağımsız defterde hesaplayan betik; canlı koruma (`koruma.mjs`) ve yedek / geri yükleme (`yedek.mjs`). Parola / anahtar depoda yoktur (hesaplar `staging/test-hesaplari.local.md`, yetki `FIREBASE_TOKEN`). Çalıştırma: `test/staging/OKU.md`. Testler staging verisine yazar: önce yedek, sonra geri yükleme.

## 6c. Staging sonuç kaydı — v198, K20 doğrulaması (2026-12-02)
Staging sitesi: `iq-basics-staging.web.app`, `APP_SURUM 2026.07.24-198` / `iqbasics-v198` (siteden okundu). Canlı projeye istek: 0. Ücretli işlem / deploy yok.

**Hazırlık**
- Test hesapları dosyası (`staging/test-hesaplari.local.md`) önceki oturumla kaybolmuştu. Sahibin onayıyla staging'deki 8 test hesabının (yönetici, ortak, Merkez / Bölge mağaza, depocu,
  fason takipçi, Portal Müşteri 1 / 2) **yalnız şifresi** yenilendi (rol, onay, lokasyon, cari bağı değişmedi; her hesapla giriş denendi). Yeni şifreler yalnız git dışı yerel dosyada.
- Yedek: 85 belge; yedek ↔ staging karşılaştırması 0 fark.
- `test/staging/kabul.mjs` için `node_modules/playwright` global kurulumdan bağlandı (git dışı).

**Çalıştırma:** `node test/staging/kabul.mjs K20` (S0, Y, K1–K16, K18, K19, K17, K20, SON). Sonuç **117 PASS, 1 FAIL**.

| Bölüm | Sonuç | Bölüm | Sonuç | Bölüm | Sonuç |
|---|---|---|---|---|---|
| S0 | 8/8 | K6 | 2/2 | K13 | 9/9 |
| Y | 5/5 | K7 | 3/3 | K14 | 5/5 |
| K1 | 4/4 | K8 | 1/1 | K15 | 3/3 |
| K2 | 13/13 | K9 | 3/3 | K16 | 7/7 |
| K3 | 5/5 | K10 | 3/3 | K18 | 3/3 |
| K4 | 7/7 | K11 | 6/6 | K19 | 4/4 |
| K5 | 3/3 | K12 | 2/2 | K17 | **9/10** |
| K20 | **3/3** | SON | 9/9 (37 stok / cari / kasa anahtarı bağımsız defterle aynı) | | |

**K20 (Merkez gün sonu) — GEÇTİ**
- Beklenen nakit (uygulama `gunSonuHesap`): TL 510, USD 21, EUR 0. Bağımsız defter (o gün Merkez nakit kasalarına giren / çıkan): TL 510, USD 21, EUR 0 — birebir aynı.
  v196 öncesi staging'de aynı tabloda uygulama TL 490 / USD 0 buluyordu; düzeltme gerçek ortamda doğrulandı.
- Para birimleri ayrı: kayıtta `beklenen` = `{nakitTL: 510, nakitUSD: 21, nakitEUR: 0, pos: 500, havale: 0, cek: 0}`; POS (500) nakde karışmadı. Ekranda Nakit ₺ / Dolar / Euro ayrı satırda.
- 1 USD eksik sayım: kayıt `sayim = {nakitTL: 510, nakitUSD: 20, nakitEUR: 0}`, `fark = −40`. Fark TL karşılığıdır: `gsFarkTL` → (20 − 21) × `pbKur('USD')`.
  Kullanılan kur, işletmede kayıtlı `kurUSD` = 40 (staging `ayar/kurUSD`, test boyunca değişmedi) → −40 TL doğru. Ekran metni (koddan, `gsFark`; bu turda ekranda ayrıca okunmadı): dolar satırı "$1 eksik", toplam "40 TL eksik".
- Not (hata değil, bilgi): fark, gün sonu kaydedildiği andaki **kayıtlı** kurla hesaplanır; o gün işlemlerde elle girilen kurlar (41, 42) kullanılmaz ve kayıtta kur
  saklanmaz. Kayıtlı kur güncellenmezse (staging'de `kurTarih` = 0) TL karşılığı eski kurla çıkar.

**K17 — 1 kontrol başarısız (K20'yi etkilemez)**
- Başarısız: "portal siparişi yöneticiye düştükten sonra 30 sn içinde Portal Müşteri 1'in carisine (9104) bağlandı" → bağlanmadı (`mid 0`).
- Sonuç yine doğru: onay anındaki taze kontrol ("Müşteri hesabı doğrulanıyor…") satışı 9104'e yazdı (200 TL, TL, Merkez); bekleyen sipariş de 9104'te; Portal Müşteri 2 göremedi.
- Etkisi: onaydan önce yönetici listesinde sipariş carisiz görünür. Önceki tam çalıştırmada (K11 düzeltmesi, 129 PASS) bu kontrol geçmişti → zamanlamaya bağlı olabilir; ayrıca incelenmeli.

**Geri yükleme:** `yedek.mjs geriyukle` → 140 silme, 19 yazma; ardından başlangıç yedeğiyle karşılaştırma **0 fark** (eklenen 0, silinen 0, değişen 0).
Çalıştırılmayanlar: K22, K21 (bu tur yalnız K20'ye kadar); K21 M3 Cloud Functions ister (Spark'ta yok).

## 6d. Staging sonuç kaydı — v199, K17 doğrulaması (2026-12-02)
Düzeltme: v199 `portalCariCoz` (commit 0dac39d) — onay öncesi cari eşlemesi kaydediliyor (eskiden yalnız bellekte kalıp ilk yazımın yankısıyla siliniyordu).
**Staging sitesine deploy YOK** (sitede v198 duruyor): `test/staging/k17.mjs` depodaki v199'u `staging/paketle.mjs` ile staging paketi yapıp yalnız bu makinede
`127.0.0.1` üzerinde sundu; uygulama gerçek staging Firestore / Auth'a bağlandı (yerel adresten giriş kabul edildi). Hesaplar: Yönetici, Portal Müşteri 1 / 2. Canlıya istek: 0.

**Sonuç: 15 PASS, 0 FAIL**
- Yedek: 85 belge, staging ile 0 fark; K20 turunun başlangıç yedeğiyle birebir aynı.
- 5 sipariş (Portal Müşteri 1, her biri 1 Tişört Beyaz). Her siparişten önce yönetici cihazının hatırladığı eşleme silindi → hesap her seferinde **ağdan** okundu (hatanın yolu).

| Sipariş | Eşleme süresi | Onay öncesi yerel | Onay öncesi Firestore (`k_bekleyenPortal`) | Cari geçmişi (25 ms) |
|---|---|---|---|---|
| 1 | 304 ms | 9104 | 9104 | 0 → 9104 |
| 2 | 908 ms | 9104 | 9104 | 0 → 9104 |
| 3 | 908 ms | 9104 | 9104 | 0 → 9104 |
| 4 | 910 ms | 9104 | 9104 | 0 → 9104 |
| 5 | 303 ms | 9104 | 9104 | 0 → 9104 |

- Eski yankılar geldikten sonra hiçbir siparişte 9104'ten geri dönüş yok (v198'de staging'de sipariş 30 sn carisiz kalmıştı).
- Onay (sipariş 1): Merkez Tişört Beyaz −1 adet, 9104 cari +100 TL; başka hiçbir stok / cari / kasa değeri değişmedi (bağımsız hesap). Tek satış: 9104, 100 TL, TL, Merkez, portal.
  Onaylanmayan 4 sipariş 9104'e bağlı bekliyor. Bütün değerler = başlangıç + bağımsız defter; yönetici kuyruğu boş; sayfa hatası yok.
- Portal Müşteri 2: Müşteri 1'in sipariş / bekleyen / satış / bakiye kayıtlarını okuyamadı (izin reddi); ekranında Müşteri 1'e ait bir şey yok.
- Düzenek notları: ilk denemede katalog yayınlanmadığı için müşteri sepeti stok 0 sanıp kırptı (test kurulum eksiği; yönetici artık kabul testindeki gibi
  önce `bulutYayinla()` yapar). İkinci denemede 2–5. siparişler hatırlanan eşlemeyle anında bağlandı (ağ yolu denenmedi) → test her siparişte eşlemeyi
  silecek şekilde düzeltildi; yukarıdaki tablo bu üçüncü çalıştırmadır. Her denemeden sonra staging yedekten geri yüklendi.

**Geri yükleme:** `yedek.mjs geriyukle` → 27 silme, 3 yazma; ardından başlangıç yedeğiyle ayrı karşılaştırma **0 fark** (eklenen 0, silinen 0, değişen 0).

## 6e. Staging sonuç kaydı — v200, K20-KUR doğrulaması (2026-12-04)
Doğrulanan: v200 (commit 6a70751) — gün sonu kaydı kullanılan kuru ve para birimi başına son güncelleme zamanını saklar; kısmi kur güncellemesi
öbür para birimine dokunmaz; 3 saatlik uyarı para birimi başına; geçmiş gün kayıtlı değerlerle kilitli açılır.
**Staging sitesine deploy YOK** (sitede v198 duruyor): `test/staging/k20-kur.mjs` depodaki v200'ü `staging/paketle.mjs` ile staging paketi yapıp yalnız bu
makinede `127.0.0.1` üzerinde sundu. Cihazlar: A ve D = Yönetici (iki ayrı oturum, v200), B = Merkez mağaza (v200), C = Yönetici (staging sitesindeki
**eski sürüm v198**). Kur servisi yanıtları testten (sabit değer ya da engel); sonuç gerçek kura bağlı değil. Canlıya istek: 0.
Yalnız Yönetici ve Merkez mağaza test hesaplarının staging parolaları yenilendi (parolalar depoda / raporda yok).

**Sonuç (son çalıştırma): 37 PASS, 2 FAIL** — iki FAIL gerçek bir v200 açığı (aşağıda, aşama 8); v201'de düzeltilecek.

| Aşama | Sonuç |
|---|---|
| 1 Eski veri | Para birimi zamanı yok → iki cihazda "zamanı bilinmiyor" + uyarı; açılış kuru değiştirmedi — PASS |
| 2 Kısmi güncelleme | Servis yalnız dolar (41) → "Euro kuru güncellenemedi"; euro (45) ve euro zamanı değişmedi — PASS |
| 3 İki cihaz | B dolar kurunu ve zamanını aynen aldı; euro "bilinmiyor" — PASS |
| 4 Ters yön | B elle yalnız euro (46) → dolar, dolar zamanı ve ortak zaman ezilmedi — PASS |
| 5 Eşzamanlı | A dolar 42 (servis), B euro 47 (elle) aynı anda → dört değer de korundu, iki cihaz aynı — PASS |
| 6 Gün sonu kaydı | Fark +42, kur {USD 42, EUR 47}, zamanlar ayrı; D'de ve A'da kayıt sunucuyla alan alan aynı — PASS |
| 6 Güvenlik | Merkez mağaza (B) gün sonu kaydını almadı, kasa ekranı yetkisi yok, doğrudan okuma `permission-denied` — PASS (beklenen davranış) |
| 8 Eski sürüm cihaz | C (v198) dolar 40 / euro 48 yazdı; v200 aldı — PASS. **v200 bu kurları eski damgayla "1 dk önce" gösterdi — 2 FAIL** |
| 7 Geçmiş gün | Saat 1 gün ileri; kartlı satış iptal, kur 43: kayıt bit bit aynı; A ve D'de kilitli görünüm ₺100 / POS 300 / +42 / $42 / €47 — PASS |
| SON | Dört cihazda bekleyen / reddedilen işlem yok; canlıya istek 0; sayfa hatası yok — PASS |

- **Gerçek açık (aşama 8):** eski sürüm para birimi zamanlarını bilmez, yalnız ortak `kurTarih`'i günceller. v200, eski cihazın yazdığı kuru (40 / 48)
  aşama 5'teki **başka bir değere ait** para birimi zamanıyla "güncel" gösterdi; uyarı ve otomatik yenileme çalışmadı. Ekip içinde eski sürümde cihaz
  kaldıkça ve o cihaz kur girdikçe olur. Düzeltme: v201 (bölüm 6f); `enAzSurum` değiştirilmedi.
- **Düzenek notları (ilk çalıştırma 30 PASS / 5 FAIL):** 3 FAIL test betiğindendi, uygulamadan değil — (1) kayıt karşılaştırması alan sırasına
  bakıyordu (sunucu alanları sıralı saklar), artık sıradan bağımsız; (2–3) mağaza cihazından gün sonu kaydı bekleniyordu, oysa mağaza rolü kasa bölümünü
  güvenlik kuralı gereği okuyamaz (v200 öncesinden beri) → artık bu engel doğrulanıyor, iki cihaz görünümü ikinci Yönetici oturumuyla (D) ölçülüyor.
  İkinci çalıştırmada betik girişte uygulamanın personel girişindeki "ekran rolü" adımını atladığı için mağaza cihazı kasa yetkisi var sandı
  (`kabul.mjs` ile aynı adım eklendi). Her çalıştırmadan önce yedek alındı, sonra geri yüklendi.

**Geri yükleme:** her çalıştırmadan sonra `yedek.mjs geriyukle` (20 silme, 6 yazma) → **0 fark**; ilk başlangıç yedeğiyle (85 belge) ayrı karşılaştırma da
**0 fark** (eklenen 0, silinen 0, değişen 0).

## 6f. Staging sonuç kaydı — v201, K20-KUR yeniden doğrulama (2026-12-05)
Düzeltme: v201 — kurun zamanı artık kur DEĞERİNE bağlı damga (`kurDamgaUSD` / `kurDamgaEUR` = `{v, t}`, tek ayar alanı; v200'ün ayrı
`kurTarihUSD` / `kurTarihEUR` alanlarının yerine — v200 yayınlanmadığı için taşıma yok). Zaman yalnız ekrandaki kur damgadaki değere eşitse gösterilir;
değilse "zamanı bilinmiyor" + uyarı. Bölüm 6e'deki açığı (eski sürüm cihazın yazdığı kurun başka değere ait zamanla güncel görünmesi) kapatır.
**Staging sitesine deploy YOK** (sitede v198 duruyor; eski sürüm cihaz C onu kullandı), `enAzSurum` değiştirilmedi. Canlıya istek: 0.

**Sonuç: 46 PASS, 0 FAIL** (6e'deki bütün aşamalar + yeni 8b–8d).

| Aşama | Sonuç |
|---|---|
| 1–7, SON | 6e'deki bütün kontroller — PASS (damga alanlarıyla: sunucuda değer ve damga birlikte, öbür para birimi ezilmez) |
| 8 Eski cihaz farklı değer | C dolar 40 / euro 48 yazdı → A'da iki kurun zamanı "bilinmiyor" + uyarı — PASS (v200'de FAIL'di) |
| 8b Eski cihaz aynı değer | A dolar 42 girdi (damga); C 42'yi yeniden kaydetti → sunucuda damga değişmedi, A 42'nin doğrulandığı anı gösterir, eski cihazın daha yeni yazma anını değil — PASS |
| 8c Değer eski hâline döner | C 40 → arada "bilinmiyor"; C yeniden 42 → A 42'nin gerçek doğrulanma anını gösterir — PASS |
| 8d Aynı anda aynı kur | A 42,50 ve D 42,70 aynı anda → sunucuda 42,70 ve damgası {42,70}; A, D, B sunucuyla aynı, zaman tutarlı — PASS |

**Geri yükleme:** `yedek.mjs geriyukle` (26 silme, 6 yazma) → **0 fark**; bu turun yedeğiyle ve ilk başlangıç yedeğiyle (85 belge) ayrı karşılaştırma
**0 fark** (eklenen 0, silinen 0, değişen 0).

## 7. Dosyalar
- `staging/paketle.mjs` — dağıtım paketi (deploy etmez).
- `staging/staging-firebase.ornek.json` — doldurulacak şablon.
- `staging/ornek-veri-uret.mjs` → `staging/ornek-isletme.json` — sentetik örnek işletme verisi.
- `test/63-staging-ortami.test.mjs` — ortam seçimi, engeller, paket ve örnek veri testi (CI'da).
