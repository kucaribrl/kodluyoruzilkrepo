# CLAUDE.md — IQ Basics (toptan tekstil yönetimi)

Türkçe konuşan bir tekstil toptancısının günlük kullandığı CANLI uygulama.
Kullanıcıyla Türkçe, sade ve teknik terim kullanmadan konuş. Commit mesajları Türkçe.

## Çalışma düzeni
- Kullanıcı görevleri sohbette doğrudan verir: istenen değişikliği doğrudan yap, ilgili testleri çalıştır, sonucu KISA bildir.
  Uzun risk analizi ya da plan onayı isteme; yalnız istek belirsizse veya aşağıdaki "kendiliğinden yapma" listesine giriyorsa sor.
- Testler geçince commit (Türkçe, ne / neden) ve çalışma dalına push serbesttir. Dalı kendiliğinden değiştirme.
- Test beklenmedik şekilde düşerse önce düzeltmeye çalış; çözemezsen ne olduğunu kısaca söyle.
- Oturum başı: `.claude/hooks/oturum-basla.mjs` dalı, sürümü ve test bağımlılığını bildirir; `docs/DURUM.md` kısa not dosyasıdır.

## Kendiliğinden yapma (kullanıcı açıkça isterse yapılır)
- `main`'e doğrudan push (Git güvenlik hook'u da engeller): canlıya yalnız PR ile çıkılır, bkz. "Canlıya alma".
- Canlı Firestore verisine yazma / silme / toplu güncelleme / geri yükleme; `enAzSurum` değişikliği.
- `firestore.v2.rules` / `storage.rules` / `functions` yayınlama: kullanıcı Console ya da Cloud Shell'den yapar. Değişikliği hazırla, hangi dosyanın
  hangi projeye yükleneceğini söyle (v209'dan beri tek Firestore kural dosyası `firestore.v2.rules`; eski `firestore.rules` silindi).
- Deneme ortamı (staging) v237'de kalıcı olarak kaldırıldı: uygulama yalnız canlı projeyi bilir (test 63 canlı proje korumasını denetler).

## Canlıya alma (kullanıcı kararı, 23.12.2026: "Hep sen canlıya al")
- Kullanıcının istediği iş bitince PR'yi aç; GitHub testleri PR'nin SON gönderiminde geçince kendin birleştir, ayrıca sorma. Yayının çıktığını doğrula, sonucu
  KISA bildir. Kullanıcı bir iş için "bekle" ya da "canlıya çıkmasın" derse ona uy.
- Birleştirmeden hemen önce `git fetch origin main`: `main` ilerlediyse dalına al, uygulama değiştiyse `APP_SURUM`'u `main` + 1 yap, testleri yeniden bekle. İki dal aynı numarayı
  alırsa Git çakışma göstermez ama telefonlar yeni sürümü fark etmez.
- Birleştirirken denenen gönderimi sabitle: `gh api -X PUT repos/<sahip>/<depo>/pulls/<no>/merge -f merge_method=merge -f sha=<son gönderim>`.
- Test kırmızıysa canlıya çıkılmaz. Şunlarda önce kullanıcıya SOR: `firestore.v2.rules` / `storage.rules` / `functions` yayını gerektiren değişiklik,
  canlı veriyi toplu değiştiren iş, `enAzSurum`, kullanıcının istemediği davranış değişikliği.

## Mimari (kısa)
- Tek sayfa PWA: tüm kod `index.html` içinde (HTML+CSS+JS, framework/derleme yok).
  `sw.js` önbellek/çevrimdışı, `qrcode.js` yerel kütüphane, `js/*.mjs` modüller, Firebase SDK CDN'den.
- Sunucu yok: iş mantığı tarayıcıda. Bulut = Firebase (Firestore, Auth, Storage). Güvenlik sınırı `firestore.v2.rules` / `storage.rules` (+ `functions/`).
- `yazici-agent/` (Node.js, Windows): buluttaki `yazdirma` kuyruğunu dinler (program hesabıyla, rol `ajan`). `sessiz-yazici/`: sessiz baskı betiği.
  WhatsApp v238'den beri yalnız elle: mesaj uygulamada hazırlanır, WhatsApp'ta açılır (`waAc`); otomatik gönderim / `wa_kuyruk` / `wa-agent` yok.
  v251: mesaj düz yazı değil resim / PDF gider: yeni gönderim `waAc(tel, metin ya da belge, {ad, bas, not, diger, sonra})` ile yazılır (test 101).
  v253: görünüm "Kurumsal" (kullanıcının seçimi; `mesajCiz`: lacivert başlık + logo, bilgi kutusu, tablo, toplam bandı); tutar / kalem taşıyan mesaj belge nesnesidir (`makbuzBelge`, `ekstreBelge`…).
  v254: satış fişi bu görünümde değil, termal yazıcıdan çıkan fişin AYNISI gider (kullanıcı kararı): `fisTermalCiz`, `fisEscPosText`'in satırlarını çizer; fişi değiştirince ikisi birlikte değişir. v268: satıştan sonraki ilk mesaj, "Fişi Gör" ekranı ve tarayıcı baskısı (`fisHTML`) da bu resimdir.
  v274 (kullanıcı kararı): aşama, ret ve iptal WhatsApp'tan GİTMEZ (kimsede pencere / fiş sorusu açılmaz), yalnız uygulaması olan müşteriye gider; satış kaydedilince fiş penceresi durur (`otoSipBildir`, test 118).
  v245: depocuda WhatsApp hiç açılmaz; sipariş aşaması müşterinin portal belgesine yönetici / ortak cihazından kendiliğinden yazılır (`sipMusteriYansit`), uygulamada bildirim çıkar (test 98).
- Yayın: GitHub Pages, `main` dalından. Çalışma dalına push yalnız GitHub testlerini çalıştırır.

## Dal düzeni (09.12.2026'dan beri TEK DAL)
- `main` = canlı uygulama = depo varsayılan dalı. Tek gerçek kaynak budur; başka uzun ömürlü dal yok.
- Her oturum kendi `claude/...` dalını `main`'in güncel hâlinden açar; iş bitince `main`'e PR (bkz. "Canlıya alma").
- Oturum başında `git fetch origin main` yap; çalışma dalın `main`'in gerisindeyse önce güncelle. `index.html`'deki `APP_SURUM`
  numarası `main`'dekinden küçükse ESKİ koddasın: hiçbir şey yazma / yayınlama, kullanıcıya söyle.
- Neden: 08.12.2026'da bir oturum 4,5 ay eski `main` üzerinde çalıştı ve ona göre yazılan Firestore kuralları canlı Bulut 2'yi kesti.

## Veri modeli
- Tüm veri tek `db` nesnesi → localStorage (`KEY`) + IndexedDB yedeği. `save()` ile yazılır.
- Bulut senkronu (v208'den beri YALNIZ Bulut 2, `js/bulut2/*`): her kayıt ayrı belge, her değişiklik `save()` içinde işlem olarak yakalanır (`_b2Yakala`).
  Eski 8 belgeli senkron (`isletme/{iid}/veri/*`) ve birleştirme kodu (v209) tamamen kaldırıldı; kurallarda `veri/*` yolu yok. `CANLI_DOMEN` / `MERGE_LISTELER`
  Bulut 2'nin alan listesidir (`_b2Alanlar`) — yeni listeyi ilgili domaine VE gerekiyorsa `MERGE_LISTELER`'e ekle; toplanan sayaç alanları (bakiye/stok)
  `js/bulut2/cekirdek.mjs` `OZET_ALAN` / `STOK_LISTE`.
- Kayıtlar `_m` damgası taşır; silinenler `_tomb` ile izlenir. Kayıt fiziksel silinmez: iptal = `iptal:true` (çizili kalır).
  Tek istisna (v263, kullanıcı kararı): yalnız patron (`patronMu`; ortak değil) satışı / malzeme siparişini / ürünü "Tamamen Sil"er. Geçmişi olan ürün `silindi:true` ile ekranlardan kalkar (kâr maliyeti karttan okunur): ekranda ürün listelerken `urunListe()` ya da `!u.pasif` kullan.
- Kim / nerede (v251): `_damgala` yeni kayda `yapan:{ad,lok,t}` yazar (`_IZ_LISTE`), iptal / transfer teslimi `iptalYapan` / `teslimYapan`; `lokId`'nin yerine geçmez. Ayrı liste yok (kullanıcı kararı, v252): işleme dokununca açılan ayrıntıda yazar (`_izBlok`, `hareketDetay`). Sayım: ürün / malzeme kaydında `sayimlar` (`_sayimIz`, son 30; kartta `_sayimGecmisi`).
- Para: `kalem.fiyat` HER ZAMAN TL; satışın `tutar`/`odenen`/`tasima`/`ekstralar` alanları satışın para biriminde (`s.pb`); çevirme `satisDiv(s)`.
  Ürün fiyatı `urunSatisTL(u)` / `urunAlisTL(u)`. Seri üründe `u.alis`/`u.satis` PARÇA başıdır, `birimAdet(u)` seri adedi.
- Çok lokasyon: ürün stoğu `renk.loklar[lokId]` (ya da `u.loklar`) gerçek kaynak; `.stok` sadece aktif lokasyonun yansıması
  (`stokProjKaydet`/`stokProjYukle`). Aktif lokasyon cihaza özel (`iq_aktifLok`). Depo ≠ mağaza: çek/müşteri/tahsilat mağazaya yazılır
  (`magazaLokId`, `magazaListe`).
- Mağazanın deposu (v267): `lok.depoId` bağlıysa `aktifLok` = o DEPO (stok), `secL()` = cihazda seçilen yer, `paraLok()` = mağaza (kasa / çek / ciro). Satışta `lokId` = depo, `magLok` = mağaza: para / ciro
  süzgecinde `satLok(s)` kullan. Depoda olmayan mal öbür depodan istenir: `db.transferler` kaydı `{satisId, sevk:{d:'istendi'|'yolda'|'geldi'|'yok'}}`; stok satış anında taşınır, `sevk.d` stoğa dokunmaz (test 113).
  v279 (kullanıcı kararı): satışta ve portal onayında BÜTÜN stok yerleri hesaba katılır, bağ şart değil (`digerDepolar`, önce depolar; portalda `portalOnay(id,…,'sevk')`, test 122). Depocuya uygulama kapalıyken `functions` `depoBildir`
  haber verir (metin `depoBildirimi`, hedef `depoHedef`, `js/bulut2/portal.mjs`); depocunun yeri `musteri_cihaz/{uid}.lok`.
  v282 (kullanıcı isteği): sevkte iki depocu da saydığı adedi girer (`sevkAdetGir`: `k.bul` / `k.yok`; `k.adet` istenen kalır), eksik toplama emrine geçer; yollanan / hazırlanan iş depocunun ana ekranında
  7 gün, Satış ekranında 30 gün tutarsız kalır (`depoYollanan`, `satisDepocuGorur`, test 113 H / 96).
  v283 (kullanıcı kararı): eksikte stok kendiliğinden düzelir. Rafta eksik → o depodaki kalan stok 0 + patron / ortağa "stokta var, rafta yok" raporu (`_rafSay`, `rafRapor`; kayıt `s.rafYok` / `k.raf`);
  yolda eksik → gönderen depoya geri (`k.geri`). Satıştan çıkan eksik mal stoğa dönmez (`_eksikStokTakip`): satışı geri alan / düzelten yeni kod bunu da çağırsın (test 113 H / I).
  v284: bu rapor uygulama kapalıyken `functions` `depoBildir` ile gider (metin `rafBildirimi`, `js/bulut2/portal.mjs`; etiket uygulamadakiyle aynı, test 113 A0 / emülatör 40s S17–S18).
- Müşteri takibi (v247): satışın aşaması + eksik ürünü `satisTakip` (index.html ↔ `js/bulut2/portal.mjs`, test 53 / 99 aynı tutar) → `musteri_veri` (`sipMusteriYansit`); telefon bildirimini
  `functions` `siparisBildir` gönderir (cihaz anahtarı `musteri_cihaz/{uid}`, gönderilenler `isletme/{iid}/bildirim`), `sw.js` gösterir. Kural / işlev dosyasındaki açıklamada "v241" yazar.
- Eksik ürün cevabı (v276, kullanıcı kararı): müşterinin cevabı `siparisler`'e tip `istek`, not `EKSIKCEVAP|…` belgesiyle gelir (`_eksikCevapAl`), satışta `eksikCevap` alanında durur; tutar / stok / bakiye YALNIZ yönetici / ortak onaylayınca (`eksikCevapOnayla`) değişir (test 120).
- Yönetici bildirimi (v269): kayıt / sipariş gelince açık uygulamada `kayitDinle` / `siparisDinle`, kapalıyken `functions` `yeniKayitBildir` / `yeniSiparisBildir` (metin `yonetimBildirimi`,
  `js/bulut2/portal.mjs`); anahtar yine kişinin `musteri_cihaz/{uid}` belgesinde, iki yol aynı etiketi kullanır (test 114).
- Bildirime dokunma (v272): `_yeniIsBildir(m, alt, {data:{ac:'portal:<bulutId>'}})` — `ac` dokununca açılacak yerdir (`bildirimAc`, `sw.js` aynı hedefi taşır, test 117); yeni bildirim eklerken hedefini de ver.
- Ret / iptal sebebi (v273): müşterinin siparişi / ürün isteği reddedilince ya da portaldan gelen (`bulutId`) satış / ön sipariş iptal edilince `siparisler/{id}` belgesine `durum:'red'|'iptal'` + `redNedeni` + `redTarih` yazılır
  (`bulutSiparisDurum`); müşteri uygulaması gösterir ve bir kez bildirir (`_musRedBildir`, test 118). Uygulama kapalıyken `functions` `retBildir` gönderir (metin `retBildirimi`, `js/bulut2/portal.mjs`); iki yol aynı etiketi (`ret-{id}`) taşır.
- Gün sonu (v202): bulutta `isletme/{iid}/gunSonuGuncel` + yalnız eklenebilir `gunSonuGecmis` (`js/gunsonu-gecmis.mjs`); `db.gunSonu` yalnız kopya.
- Rol/izin: `ROLLER`, `rolYetki`, `canSee`, `adminMi`, `paraGoster`, `karGoster`. İstemci kontrolü tek başına güvenlik değildir; gerekirse kurallar da güncellenir.
- Her şeyi sıfırla (v262): bulut açıkken toplu silme yalnız `sifirlaAc` ile; yeni liste eklersen iş kaydıysa `_veriBosalt`'a da ekle (test 108).

## Kod yazma kuralları
- `index.html` büyük ve tek dosya: değişiklikten sonra TÜM `<script>` bloklarını `new vm.Script()` ile ayrıştırarak doğrula.
- Tek satırlık fonksiyonların ortasına `//` yorum koyma (satırın geri kalanını yorum yapar). `/* */` kullan.
- `load()` (dosyanın başında çalışır) ve onun çağırdıklarında `const`/`let` ile sonradan tanımlanan bir şey kullanma — `function` bildirimi kullan
  (TDZ hatası uygulamayı ÖRNEK veriye düşürür).
- Kullanıcı metnini HTML'e basarken `esc()`, onclick içinde `jsq()`, resim kaynağında `guvenliSrc()` kullan.
- Onay: sıradan işlem `askConfirm(msg, fn, etiket)`; para/stok silen kritik işlem `askKritik(...)` (PIN ya da "SİL").
- Pencereler: ana `open_(baslik, html)` (#ov), ikincil `#sov`, onay `#cov`. Müşteri sayfası (`#pov`, z-index 60) yöneticinin telefonunda da açılır ve telefon müşterinin eline
  verilir: üstüne uygulamaya ait dokunulabilir öğe koyma (çıkış yalnız ✕, PIN kuruluysa PIN'li: `portalPinSor`, v249, test 84 / 100).
- Kullanılmayan fonksiyon/CSS bırakma; ölü kodu kaldır.

## Sürüm
- `index.html` / `sw.js` her değiştiğinde `APP_SURUM = '2026.07.24-N'` ve `CACHE = 'iqbasics-vN'`: N AYNI, bir artırılır (test 30 / 38 ve CI denetler).

## Testler (ayrıntı: `test/OKU.md`)
- İlgili testler: `node test/calistir.mjs 68 70` (numaralarla). Belge / yorum değişikliğinde test gerekmez.
- Para, stok, kasa, cari, satış, çek, senkron ya da ortak kod değiştiyse tam takım: `node test/calistir.mjs` (paralel, ~5 dk). Push'ta GitHub da tam takımı çalıştırır.
- Test 29 BİLİNÇLİ KIRMIZI: çalıştırıcı yalnız kesin imzasıyla kabul eder; başka her FAIL gerçek hatadır.
- Testi geçirmek için para, stok, bakiye, onay, kilit, yetki davranışını değiştirme. Davranışı değiştiren özellikte ilgili testi ekle / güncelle.
- Firestore kuralı değişirse emülatör testi (CI dışı, araçlar kuruluysa): `IQ_EMU_DIR=/tmp/iq-emu-araclar node test/emulator/40p-gun-sonu-gecmis.mjs`.

## Yapma
- `yazici-agent/config.json` commit etme.
- `.bat/.vbs/.ps1` dosyalarının CRLF satır sonunu bozma.
- Parola / erişim anahtarını hiçbir belgeye yazma. Kullanıcının e-posta/telefon bilgisini dış servislere gönderme.

## Bilinen riskler (dokunurken dikkat)
- v202 gün sonu kural bloğu yalnız `firestore.v2.rules`'ta: kural dosyası yayınlanırken bu blok eksik kalırsa bulut kullanan cihazlarda gün sonu kaydı
  taslakta bekler (veri kaybolmaz ama kesinleşmez).
- Müşteri telefonunda (`bulutMusteriMod`) kayıt açan kod `nid(k,false)` kullanır: `db.ornek` silinirse telefon yönetim cihazı sanılıp kilitlenir (`gercekVeriVar`, v248, test 100).
- Bulut 2 kaydı başına 1 MB: gömülü (base64) fotoğraflı kayıt bekletilir, fotoğraf Storage'a taşınınca gönderilir.
- `aktifLok` hâlâ `CANLI_DOMEN.ayar` içinde (Bulut 2 ayar alanı olarak yazılıyor, okunurken yok sayılıyor: aktif lokasyon cihaza özel `iq_aktifLok`).
- localStorage kotası: fotoğraflar Cloudinary yoksa base64 olarak içeride.
- Eski testler (01–06) sabit port kullanıyor: çalıştırıcı onları kendi aralarında sıralı çalıştırır.
