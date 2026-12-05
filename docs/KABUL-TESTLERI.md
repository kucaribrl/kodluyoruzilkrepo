# Kullanıcı kabul testleri (v192) — mağazada canlıya geçmeden önce

Bu liste, IQ BASICS'i gerçek işletmede kullanmaya başlamadan önce **sahibin / yöneticinin** elle yapacağı kontrollerdir.
Her satırdaki beklenen sonucu **uygulamaya bakmadan önce kâğıtta hesaplayın** (adet × fiyat, kur, komisyon); sonra uygulamadaki
değerle karşılaştırın. Tutmayan satırda DURUN, ekran görüntüsü alın, düzeltme yapmadan geliştiriciye iletin.

Ortam: iki mağaza (Merkez, Bölge), üç depo (Ana, Mamul, Sevk), en az iki cihaz (biri yönetici). Önce **yedek alın** (Ayarlar → Yedek indir).
Gerçek müşteri yerine "Deneme" adlı cariler açın; deneme kayıtlarını sonra iptal edin (silmeyin — iz kalmalı).

Otomatik karşılıklar: `test/52` (aynı gün, bağımsız defter), `test/62` (aynı gün güvenilir sunucu kipinde), `test/57` (para birimi yolları),
`test/61` (gün sonu mutabakatı), `test/60` (eski işlem kurtarma), emülatör `40j` (portal), `40m` (yayın provası).

| # | Süreç | Mağazada yapılacak | Beklenen (kâğıtta hesaplayın) | Otomatik |
|---|---|---|---|---|
| K1 | Ürün, renk, beden, seri | Yeni ürün: 2 renk, S-M-L-XL seri (4'lü), Ana Depo'ya 10 seri | Stok her renkte 10 seri = 40 parça; başka depoda 0 | 52 §1 |
| K2 | Kırık seri | Merkez'de 1 seriyi boz, 1 M sat (v194: satış formunda "✂️ Tek parça"); kesinleşmiş satışı depo toplamada kırığa çevirmeyi dene | Merkez: 9 tam seri + S, L, XL birer parça; M yok. Mağazanın kesinleşmiş satış düzeltmesi **düzeltme talebi** olur (satış / stok / cari değişmez); yönetici onaylayınca tek işlemle uygulanır | 52 §6, 48, 65 |
| K3 | Transfer | Ana Depo → Merkez 5 seri; Merkez teslim alsın | Gönderince depo −5, "yolda"; teslimde Merkez +5; toplam aynı | 52 §5 |
| K4 | Mağazalar arası transfer + iptal | Merkez → Bölge 2 seri, teslim, sonra iptal dene | Teslim alınıp satılmışsa iptal ENGELLENİR; satılmadıysa iki taraf eski haline | 52 §19, 54 |
| K5 | Toptan satış TL | 3 seri × 400 TL, 500 nakit + 700 vadeli | Kasa +500; cari TL +700; stok −3 seri | 52 §11 |
| K6 | Satış USD | 2 seri, kur 40 → 20 USD; 10 USD nakit (USD kasası) | USD kasa +10 USD; cari USD +10; TL bakiyesi DEĞİŞMEZ | 52 §11b, 57 U6 |
| K7 | Satış EUR havale | EUR bankası olan mağazada 20 EUR havale | EUR banka +20 EUR; TL bankaya EUR yazmak ENGELLENİR | 52 §11c |
| K8 | Tahsilat aynı para birimi | USD borçlu müşteriden 6 USD nakit (USD kasa) | USD borç −6, USD kasa +6 | 52 §20b |
| K9 | Tahsilat farklı para birimi | Yönetici: USD borca TL bankadan 168 TL, kur 42 | USD borç −4, TL banka +168; mağaza yapmak isterse REDDEDİLİR | 52 §20c–d |
| K10 | POS | 500 TL kart (POS %2) → tahsil | Bekleyen POS 500; tahsilde banka +490 | 52 §13 |
| K11 | Çek | 1 000 TL çek al, vadesi 30 gün; dövizli çek | Portföyde kendi para biriminde; satış iptalinde çek SİLİNMEZ, "iptal" | 52 §12, §19 |
| K12 | Döviz bozdurma | USD kasadan TL kasaya 10 USD, kur 41 | USD kasa −10; TL kasa +410; kursuz olmaz | 52 §21d, 57 U12 |
| K13 | Üretim, kesim, fason | Kumaş al, iş emri: kesim → dikim → ütü, mamul depoya giriş | Kumaş düşer; fasoncu borçları adet × ücret; mamul depo + | 52 §2–4, 67 (v197: rengi takip edilmeyen kumaşta iş emri "—" satırından düşer) |
| K14 | Kapora | Özel üretim, 25 USD kapora (USD kasa, kur 40), 400 TL iade | Avans TL 1 000 − 400 = 600; satış borcu teslimde ayrı | 52 §7, §17, §21 |
| K15 | Taksit | USD satışa 2 taksit; 1.'yi TL bankadan kurla öde | Banka + (taksit × kur); USD borç − taksit; 2. açık | 52 §21c, 57 U9 |
| K16 | İade, iptal | 1 ürün iade (cariye); bir satışı yönetici iptal etsin | İade kabul mağazasına stok +1, cari −; iptal stok/kasa geri, kayıt silinmez | 52 §11d, §14 |
| K17 | Müşteri portalı | Müşteri 2 ürün ister; mağaza onaylar; stok yetmezse "siparişe çevir" | Onayda TL satış; stok yetmezse kısmi teslim + bekleyen sipariş; müşteri ekranında aynı | 52 §18, §21g; 40j; 40o (v198: sipariş yalnız hesabın kendi carisine; onaysız / bağsız hesap onaylanamaz; katalog stoğu = şirket toplamı) |
| K18 | İnternet kesintisi | Bir cihazda Wi-Fi kapat, 1 satış + 1 tahsilat yap, aç | İşlemler bekler, bağlanınca BİR kez işlenir; çift kayıt yok | 52 §15, §20f |
| K19 | Aynı anda iki cihaz | İki cihaz aynı son 4 adedi aynı anda satsın | Biri kabul, öteki reddedilir ya da bekleyen siparişe döner; stok eksiye düşmez | 52 §16, 50 |
| K20 | Gün sonu sayımı | Gün sonu: TL, USD, EUR nakit say, kaydet | Beklenen nakit her para biriminde AYRI; fark varsa gösterilir | 57 U15, 66 (v196: beklenen nakit = mağazanın nakit kasalarının günlük hareketleri) |
| K21 | Gün sonu mutabakatı | Yönetici: Gün sonu → "🧮 Mağaza mutabakatı", her mağaza | "Tutarlı"; fark varsa kaynağı (işlem, cihaz, saat) yazılı; HİÇBİR şey kendiliğinden düzeltilmez | 61, 52 M13–M14 |
| K22 | Eski sürüm cihaz | Güncellenmemiş bir cihazla işlem dene (bayraklar açıkken) | Reddedilir, cihazda geri alınır, içerik saklanır; yönetici "♻️ Eski işlemler"den inceler | 58, 60, 40m |

## Onay
- Her satır **geçti / geçmedi** olarak işaretlenir. Bir satır bile geçmediyse canlıya geçilmez (bkz. `docs/YAYIN-ONCESI-KONTROL.md` GO / NO-GO).
- Deneme kayıtları iptal edilir; gün sonu mutabakatı yeniden çalıştırılır ve "tutarlı" olmalıdır.

## Staging'de çalıştırma (v193)
Ortam: `docs/STAGING.md` (staging projesi, staging adresi, mor "🧪 STAGING" şeridi görünmeli — görünmüyorsa DURUN, canlı adrestesiniz).
Başlangıç: örnek veri `staging/ornek-isletme.json` yüklü; bayraklar `muhasebeModeli` = 2, `enAzSurum` = 193; yönetici gün başında "📸 Kapanış görüntüsü".
Kur her işlemde elle girilir (örnek verinin kur tarihi eskidir). Hesaplar: Merkez Kasa TL / USD / EUR, Merkez Banka TL, Bölge Kasa TL / USD,
Bölge Banka TL / EUR, Ana Banka (lokasyonsuz); POS: Merkez POS (%2, 1 gün) → Merkez Banka TL, Bölge POS (%1,5, 3 gün) → Bölge Banka TL.

| # | Staging verisiyle | Beklenen (bağımsız hesap) |
|---|---|---|
| K1 | Yeni ürün "Deneme Ceket": 2 renk, S-M-L-XL seri, Ana Depo'ya 10 seri | Her renk Ana Depo 10 seri; diğer yerler 0 |
| K2 | Merkez: Deneme Gömlek Siyah 1 seriyi boz, 1 M sat ("✂️ Tek parça"); başka bir satışı toplama emrinde kırığa çevirmeyi dene; yönetici talebi onaylar | Merkez Siyah 10 → 9 tam seri + S, L, XL birer parça; mağazanın düzeltmesi talep olur, onayda tutar / stok / cari birlikte değişir |
| K3 | Depocu: Ana Depo → Merkez 5 seri Deneme Gömlek Beyaz; Merkez teslim alır | Ana 30 → 25; yolda 5; teslimde Merkez 6 → 11 |
| K4 | Merkez → Bölge 2 seri Gömlek Beyaz; teslim; satılmadan iptal dene | İptal iki tarafı geri alır; Bölge'de satıldıysa iptal ENGELLENİR |
| K5 | Merkez, Deneme Müşteri TL: 3 seri Gömlek Siyah (3 × 400) = 1 200 TL; 500 nakit (Merkez Kasa TL) + 700 vadeli | Merkez Kasa TL 5 000 → 5 500; cari TL +700; Merkez Siyah −3 seri |
| K6 | Merkez, Deneme Müşteri USD: 2 seri Gömlek (800 TL, kur 40) = 20 USD; 10 USD nakit Merkez Kasa USD | Merkez Kasa USD 200 → 210; cari USD +10; TL bakiye değişmez |
| K7 | Bölge, Deneme Müşteri EUR: 9 Tişört Beyaz (900 TL, kur 45) = 20 EUR havale Bölge Banka EUR; TL bankaya EUR havale dene | Bölge Banka EUR 0 → 20; TL bankaya EUR ENGELLENİR |
| K8 | Merkez mağaza: Deneme Müşteri USD'den 6 USD nakit (Merkez Kasa USD) | USD borç −6; Merkez Kasa USD +6 |
| K9 | Mağaza farklı para birimi mahsubu dener (TL kasadan USD borca) → RED; yönetici: Merkez Banka TL 168 TL, kur 42 | Mağaza reddedilir; yönetici: USD borç −4, Merkez Banka TL +168 |
| K10 | 500 TL kart (Merkez POS) → yönetici POS tahsili | Bekleyen POS 500; tahsilde Merkez Banka TL +490 |
| K11 | Deneme Müşteri TL'den 1 000 TL çek (30 gün); bir çekli satışı iptal et | Portföyde 1 000 TL; iptal edilen satışın çeki "iptal" görünür, silinmez |
| K12 | Döviz bozdurma: Merkez Kasa USD → Merkez Kasa TL 10 USD, kur 41 | USD −10; TL +410; kursuz kayıt olmaz |
| K13 | Deneme Kumaşçı'dan Deneme Penye Kumaş alımı; iş emri Deneme Kesimci → Dikimci → Ütücü; Mamul Depo'ya giriş | Kumaş düşer; fasoncu borçları adet × ücret; Mamul Depo + |
| K14 | Deneme Müşteri USD için özel üretim (TL); 25 USD kapora Merkez Kasa USD, kur 40; 400 TL iade Merkez Kasa TL | Kapora 1 000 TL avans; iade sonrası 600; USD kasadan TL iade ENGELLENİR |
| K15 | Deneme Müşteri USD'nin USD satışına 2 taksit; 1. taksit Merkez Banka TL, kur 41 | Banka + taksit × 41; USD borç − taksit; 2. taksit açık |
| K16 | K5 satışından 1 Tişört iadesi (cariye); bir satışı yönetici iptal eder | İade kabul mağazası stok +1, cari −; iptalde stok / kasa geri, kayıt çizili kalır |
| K17 | Deneme Portal Müşteri 1 portaldan 2 Tişört ister; Merkez onaylar; stok yetmezse "siparişe çevir" | TL satış; müşteri ekranında aynı durum; kısmi teslim + bekleyen sipariş |
| K18 | Bölge cihazında Wi-Fi kapalı: 1 satış + 1 tahsilat; Wi-Fi aç | Bekler, bağlanınca bir kez işlenir |
| K19 | İki cihaz Merkez'de Deneme Pantolon Lacivert'in son serilerini aynı anda satar | Biri kabul, diğeri red / bekleyen sipariş; stok eksiye düşmez |
| K20 | Gün sonu sayımı (Merkez): TL, USD, EUR nakit say | Beklenen nakit her para biriminde ayrı |
| K21 | Yönetici: "🧮 Mağaza mutabakatı" — Merkez, Bölge, Ana / Mamul / Sevk Depo, lokasyonsuz | Hepsi "Tutarlı" |
| K22 | Yönetici Console'da `enAzSurum` = 194 yapar; bir cihazda işlem dener; sonra 193'e geri alır | İşlem "surumEski" ile reddedilir, cihazda geri alınır, "♻️ Eski işlemler"de görünür; 193'e dönünce normal |

Tur sonunda: deneme kayıtları iptal edilir, mutabakat "Tutarlı"; bir sonraki tur için `docs/STAGING.md` bölüm 5 "Test verisi sıfırlama".
