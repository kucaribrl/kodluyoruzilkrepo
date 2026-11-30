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
| K2 | Kırık seri | Merkez'de 1 seriyi boz, 1 M sat | Merkez: 9 tam seri + S, L, XL birer parça; M yok | 52 §6, 48 |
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
| K13 | Üretim, kesim, fason | Kumaş al, iş emri: kesim → dikim → ütü, mamul depoya giriş | Kumaş düşer; fasoncu borçları adet × ücret; mamul depo + | 52 §2–4 |
| K14 | Kapora | Özel üretim, 25 USD kapora (USD kasa, kur 40), 400 TL iade | Avans TL 1 000 − 400 = 600; satış borcu teslimde ayrı | 52 §7, §17, §21 |
| K15 | Taksit | USD satışa 2 taksit; 1.'yi TL bankadan kurla öde | Banka + (taksit × kur); USD borç − taksit; 2. açık | 52 §21c, 57 U9 |
| K16 | İade, iptal | 1 ürün iade (cariye); bir satışı yönetici iptal etsin | İade kabul mağazasına stok +1, cari −; iptal stok/kasa geri, kayıt silinmez | 52 §11d, §14 |
| K17 | Müşteri portalı | Müşteri 2 ürün ister; mağaza onaylar; stok yetmezse "siparişe çevir" | Onayda TL satış; stok yetmezse kısmi teslim + bekleyen sipariş; müşteri ekranında aynı | 52 §18, §21g; 40j |
| K18 | İnternet kesintisi | Bir cihazda Wi-Fi kapat, 1 satış + 1 tahsilat yap, aç | İşlemler bekler, bağlanınca BİR kez işlenir; çift kayıt yok | 52 §15, §20f |
| K19 | Aynı anda iki cihaz | İki cihaz aynı son 4 adedi aynı anda satsın | Biri kabul, öteki reddedilir ya da bekleyen siparişe döner; stok eksiye düşmez | 52 §16, 50 |
| K20 | Gün sonu sayımı | Gün sonu: TL, USD, EUR nakit say, kaydet | Beklenen nakit her para biriminde AYRI; fark varsa gösterilir | 57 U15 |
| K21 | Gün sonu mutabakatı | Yönetici: Gün sonu → "🧮 Mağaza mutabakatı", her mağaza | "Tutarlı"; fark varsa kaynağı (işlem, cihaz, saat) yazılı; HİÇBİR şey kendiliğinden düzeltilmez | 61, 52 M13–M14 |
| K22 | Eski sürüm cihaz | Güncellenmemiş bir cihazla işlem dene (bayraklar açıkken) | Reddedilir, cihazda geri alınır, içerik saklanır; yönetici "♻️ Eski işlemler"den inceler | 58, 60, 40m |

## Onay
- Her satır **geçti / geçmedi** olarak işaretlenir. Bir satır bile geçmediyse canlıya geçilmez (bkz. `docs/YAYIN-ONCESI-KONTROL.md` GO / NO-GO).
- Deneme kayıtları iptal edilir; gün sonu mutabakatı yeniden çalıştırılır ve "tutarlı" olmalıdır.
