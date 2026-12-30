# ☁️ IQ Basics — Yayınlama & Kullanıcı Rehberi

Uygulama tek sayfalık bir web uygulamasıdır (`index.html`, GitHub Pages'te `main` dalından yayında).
Bulut = Firebase (iq-basics projesi): Firestore (her kayıt ayrı belge, "Bulut 2"), Authentication, Storage (fotoğraflar)
ve birkaç Cloud Functions işlevi. Proje **Blaze** (kullandıkça öde) planındadır.

---

## Roller
| Rol | Görür / yapar | Görmez |
|-----|---------------|--------|
| **Yönetici (sahip) / Ortak** | Her şey; kur, kampanya, kupon, lokasyon, firma ayarları | — |
| **Mağaza** | Kendi mağazasının stok, satış, müşteri, tahsilat işleri | Kâr / maliyet ekranları (izin verilmedikçe), yönetim ayarları |
| **Depocu** | Stok, sayım, toplama emirleri | Para, cari, kasa |
| **Fason takipçi** | Üretim / iş emirleri, fasoncular | Satış, kasa, müşteri carileri |
| **Müşteri** (portal) | Katalog, kendi bakiyesi, kendi siparişleri | Başka müşteri, maliyet, kasa |
| **Fason** (dış atölye, portal) | Kendisine atanan iş emirleri, onay bekleyen siparişlerin arındırılmış kopyası | Fiyat, cari, kâr |
| **Program** (yazıcı) | Yalnız fiş kuyruğu | İşletme verisinin tamamı |

Kayıt olan hesap yönetici olamaz: kayıtta rol yalnız müşteri / fason olabilir ve onaysız başlar. Rolleri ve onayı
**Ayarlar → 👥 Bulut Kullanıcıları**'ndan yönetici verir. Sahip e-postası kurallarda kalıcı yöneticidir.

---

## Güncelleme nasıl yayına çıkar
1. Değişiklik bir çalışma dalında yapılır, testler geçer, **`main`'e PR** açılır.
2. GitHub'da testler (yeşil tik) geçince Claude birleştirir; sahibe ayrıca sorulmaz (sahibin 23.12.2026 kararı). Sahip isterse kendisi de
   birleştirebilir: **Merge pull request → Confirm merge**. Kural ya da functions yayını gerektiren değişiklik sahibe sorulmadan birleştirilmez.
3. GitHub Pages birkaç dakikada yayınlar; cihazlarda "yeni sürüm var" uyarısı çıkar → **Yenile**.
4. Değişiklik kural da içeriyorsa sahip, birleştirmeden SONRA ilgili dosyayı Console'da yayınlar:
   - `firestore.v2.rules` → Firebase Console → **Firestore Database → Rules** → yapıştır → **Publish**
   - `storage.rules` → Firebase Console → **Storage → Rules** → yapıştır → **Publish**

Kural yayınlamadan önce Console'daki mevcut kuralın tamamını kopyalayıp bilgisayara kaydet: sorun çıkarsa onu
geri yapıştırmak en hızlı geri dönüştür (Console'un kural geçmişinden de önceki sürüm seçilebilir).

## Güvence (bir kez kur, ara sıra kontrol et)
- **Yedek:** Ayarlar → **Yedek Al (indir)** dosyasını düzenli olarak bilgisayarda sakla.
- **Firestore zamana geri dönüş (PITR):** Google Cloud Console → Firestore → açık olduğunu kontrol et (son 7 günün
  herhangi bir dakikasına dönülebilir). İstenirse `gcloud firestore export gs://<kova>/iq-yedek-<tarih>` ile tam dışa aktarma.
- **Bütçe uyarısı:** Google Cloud Console → Faturalandırma → **Bütçe ve uyarılar**: aylık üst sınır ve %50 / %90 / %100
  e-posta uyarısı. Ücretsiz deneme kredisi bitmeden ödeme hesabı yükseltilmeli (yoksa Storage durur; tarih `docs/DURUM.md`).
- **GitHub dal koruması (önerilir):** GitHub → Settings → Branches → `main` için "Require a pull request" +
  "Require status checks (Testler)". Böylece canlı kod yalnız testten geçmiş PR ile değişir.

---

## Günlük kullanım

### Müşteri kabulü
1. Müşteri `.../#siparis` → **Kayıt Ol** (kayıtlı telefonuyla).
2. Sen: **👥 Bulut Kullanıcıları** → onay bekleyen kartta telefon kayıtlı cariyle eşleşiyorsa önerilir;
   müşteriyi gerekirse arayıp teyit et → cari bağla → **Onayla**.
3. Müşteri girer → katalog, kendi bakiyesi ve siparişleri; sipariş verir → yönetici onayına düşer.

### Fason (dış atölye)
1. **Kayıt Ol → Fason** → sen onayla, **cari bağla** (iş emirleri bu cariyle eşleşir).
2. Fason girer → iş emirlerini görür, durum bildirir. Teslim alma / stok / ödeme yine Üretim ekranından yapılır.

### Yazıcı programı (Windows bilgisayar)
- **👥 Bulut Kullanıcıları → "🖨️ Yazıcı programı için hesap aç"** → çıkan e-posta + şifreyi programın
  `config.json` dosyasına yaz (yönetici şifreni YAZMA). Kurulum: `yazici-agent/BASLA-TR.md`.

### WhatsApp
- Sipariş aşamaları, ret ve iptal WhatsApp'tan gitmez; uygulaması olan müşteriye kendiliğinden gider (v274).
- Mesajlar (satış fişi, makbuz, ekstre, hatırlatma) uygulamada hazırlanır ve WhatsApp'ta açılır; **gönder'e siz basarsınız**.
  Otomatik gönderim (bilgisayardaki WhatsApp programı) v238'de kaldırıldı.

### Müşteri bildirimi (v247)
Müşteri portalda **Hesabım → 🔔 Bildirimleri aç** der; sipariş hazırlanınca, kargoya verilince, teslimde, eksik ürün çıkınca ve sipariş / istek reddedilince ya da iptal edilince (v273, `retBildir`) telefonuna bildirim gider.
iPhone'da önce müşteri bağlantısı Safari'de açılıp *Paylaş → Ana Ekrana Ekle* yapılmalı.
Sunucu tarafı (kural + `siparisBildir` işlevi) 22.12.2026'da yayınlandı. Yalnız `firestore.v2.rules`, `functions/` ya da `js/bulut2/portal.mjs` içindeki bildirim metni / kararı değişirse yeniden yüklenir (Google Cloud Shell: https://shell.cloud.google.com, `iq-basics` projesinin sahibi olan Google hesabıyla):
```bash
cd ~ && K=iq-yayin-$(date +%s) && git clone --depth 1 https://github.com/kucaribrl/kodluyoruzilkrepo.git $K && cd $K && echo '{"firestore":{"rules":"firestore.v2.rules"},"functions":{"source":"functions"}}' > firebase.json && (cd functions && npm install && npm run hazirla) && firebase deploy --project iq-basics --only firestore:rules,functions:siparisBildir,functions:yeniSiparisBildir,functions:yeniKayitBildir,functions:retBildir,functions:depoBildir
```
Bitince "Deploy complete!" yazar. Bir adım hata verirse sonrakiler çalışmaz; komut baştan yeniden çalıştırılabilir (her seferinde yeni klasör açar, hiçbir şey silmez).

### Yönetici bildirimi (v269)
Müşteri kayıt olunca (yönetici) ve sipariş verince (yönetici + ortak) bildirim gelir. Açma / kapama: **Portal → 📲 satırı** (bildirim izni verilmişse kendiliğinden açılır).
Uygulama açıkken sunucu gerekmez; **kapalıyken** gelmesi için `yeniSiparisBildir` + `yeniKayitBildir` işlevleri yukarıdaki komutla yayınlanmış olmalı. Yeni kural gerekmez.

### Depocu bildirimi (v279)
Yeni toplama emri ve öbür depodan istenen mal ilgili deponun depocusuna gider. Depocu ana ekranında **📲 🔔 Aç** der ve üstten kendi deposunu seçer.
Uygulama kapalıyken gelmesi için `depoBildir` işlevi ve `firestore.v2.rules` yukarıdaki komutla yayınlanmış olmalı (kural yayınlanmazsa bütün depo işleri her depocuya gider).

### "Stokta var, rafta yok" bildirimi (v284)
Depocu rafta eksik girince yönetici + ortağa gider (açma / kapama: **Portal → 📲 satırı**). Uygulama kapalıyken gelmesi için `depoBildir` işlevi yukarıdaki komutla YENİDEN yayınlanmalı; yeni kural gerekmez.

### Uygulamayı telefona kurma
- Android/Chrome: **"📲 Uygulamayı Yükle"** ya da menü → *Ana ekrana ekle* · iPhone/Safari: Paylaş → *Ana Ekrana Ekle*.

---

## Yeni bir Firebase projesine kurulum (yalnız sıfırdan kurarken)
1. Console → proje → **Firestore Database** (Production, bölge ör. `eur3`) + **Authentication → Email/Password** + **Storage**.
2. Kurallar: `firestore.v2.rules`, `storage.rules` (yukarıdaki gibi); dizinler: `firestore.v2.indexes.json`.
3. İşlevler: `functions/` (Node 22, europe-west1) — `npm run hazirla` sonra `firebase deploy --only functions`.
4. Proje bilgileri `index.html` başındaki `FB_CANLI` / `CANLI_PROJE` / `CANLI_ALANLAR` içinde (gizli değildir; başka projede değiştir).
5. Kurallardaki sahip e-postasıyla kayıt ol → otomatik yönetici.
