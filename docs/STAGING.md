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

## 7. Dosyalar
- `staging/paketle.mjs` — dağıtım paketi (deploy etmez).
- `staging/staging-firebase.ornek.json` — doldurulacak şablon.
- `staging/ornek-veri-uret.mjs` → `staging/ornek-isletme.json` — sentetik örnek işletme verisi.
- `test/63-staging-ortami.test.mjs` — ortam seçimi, engeller, paket ve örnek veri testi (CI'da).
