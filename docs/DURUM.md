# DURUM — kısa not (en fazla 40 satır)
Gerçek dal, HEAD ve sürüm oturum başlangıç betiğinden okunur (`node .claude/hooks/oturum-basla.mjs`). Bu dosya yalnız önemli bir şey değişince güncellenir.

- Çalışma dalı: `claude/busy-einstein-wxx9a9` (yayın dalı `claude/textile-wholesale-app-4zqrky` ve `main`e kendiliğinden dokunulmaz)
- Çalışma düzeni: kullanıcı görevleri sohbette doğrudan verir; değişiklik → ilgili testler → kısa sonuç (CLAUDE.md "Çalışma düzeni").
- Staging işlemleri KAPALI (staging verisi ve kuralları v202 testi öncesindeki hâlinde; değiştirilmedi).

## Test durumu
- Tam takım: yalnız test 29 BİLİNÇLİ KIRMIZI (kesin imza; test 31 T40 doğrular). Başka FAIL = gerçek hata.
- Yerel: `node test/calistir.mjs` (paralel, ~5 dk) · seçili: `node test/calistir.mjs 68 70` · sıralı: `--sira`.
- GitHub CI: her dal push'unda aynı çalıştırıcı `--ci` ile, paralel (3 kol), ~5 dk.

## Tamamlanan (son görevler)
- v200: gün sonu kaydında kullanılan kur + para birimi başına zaman; geçmiş gün kayıtlı değerlerle kilitli.
- v201: kur zamanı kur değerine bağlı damga (`kurDamgaUSD/EUR`); eski sürüm cihazın yazdığı kur güncel görünmez.
- v202: gerekçeli gün sonu değişikliği + yalnız eklenebilir geçmiş (`js/gunsonu-gecmis.mjs`; Firestore `isletme/{iid}/gunSonuGuncel` + `gunSonuGecmis`,
  kurallar `firestore.rules` ve `firestore.v2.rules` v202 bloğu, ikisinde aynı). Yerel tam takım + emülatör (gerçek kurallar) + GitHub CI başarılı.
- Paralel test çalıştırıcı ve paralel GitHub CI; test 30 / 38 sabit sürüm numarası yok.
- v203: canlı adreste bulut senkronu açık değilken hiçbir işlem yapılamaz (kilit ekranı; bütün roller, müşteri portalı dahil;
  tek giriş e-posta / telefon + şifre, cihazda hatırlanır, açılışta otomatik bağlanır; test 71). Not: test 14 paralel çalışmada bir kez yarım kaldı (tek başına ve tekrarda geçti).
- v204: Cloudinary kaldırıldı; fotoğraflar yalnız Firebase Storage (giriş yoksa cihaz). Eski Cloudinary
  linkleri görünür, Ayarlar → Fotoğraf Depolama'dan Firebase deposuna taşınır (test 14).
- v205: açılış veri kurtarma kilidi — aynı damgalı kaydın damgasız farkı (alan sırası vb.) artık çatışma sayılmaz; gerçek çatışmada
  kilit ekranı (açık tema) iki kopyayı özetler, kullanıcı birini seçer, diğeri IndexedDB arşivinde kalır (test 33 K90–K97). Dal: `claude/veri-kurtarma-179663124424598`.
- v206: iki yerel kopya çatışınca kilit/seçim ekranı YOK — önce iki kopya IndexedDB arşivine, sonra kayıt kayıt otomatik birleşim (`_kBirlestir`:
  yeni `_m` kazanır, tek kopyadaki kayıt korunur, mezar taşı yalnız daha yeniyse; bakiye/stok toplanmaz, `_sb` kaydı veren kopyadan). İki kopya da
  okunamıyorsa bozuk metinler arşivlenir, cihaz boş açılır, veri buluttan gelir. Kilit yalnız teknik engelde (kota/yedek/döngü/sekme). Test 33 K21–K23i.
- Çalışma düzeni sadeleştirildi: görev yetkisi / çalışma modları / zorunlu staging süreci kaldırıldı.

## Bekleyen
- CANLI = v206 (07.12.2026, kucaribrl/kodluyoruzilkrepo#5; v205 = #4, v204 = #3, v203 = #2, v202 = #1; eski bulut düzeni, Bulut 2 geçişi ayrı iş). Kontrol listesi: `docs/CANLIYA-ALMA-v202.md`.
- Canlı Firestore kuralı: `firestore.rules` (v202) kullanıcı tarafından Console'dan yayınlandı (05.12.2026, kullanıcı bildirimi;
  buradaki Firebase yetkisi canlıya erişemediği için buradan doğrulanamaz — doğrulama: uygulamada gün sonu "sunucu onaylı").
- Canlı proje Blaze (Google Cloud ücretsiz deneme, 07.12.2026): kredi 15.203 ₺, **7 Mart 2027'de biter** → öncesinde kullanıcı
  ödeme hesabında "Upgrade" yapmalı, yoksa Storage durur. Storage açıldı (`iq-basics.firebasestorage.app`, US-CENTRAL1),
  `storage.rules` (sahip e-postası + onaylı kullanıcı) kullanıcı tarafından yayınlandı; Firestore okuma izni (cross-service) verildi.
- `enAzSurum` (staging'de 193): eski sürüm cihazları durdurma kararı kullanıcıda; değiştirilmedi.

## Ortam notları
- Emülatör testleri (CI dışı): `IQ_EMU_DIR=/tmp/iq-emu-araclar node test/emulator/40p-gun-sonu-gecmis.mjs` (araçlar depo dışında).
- Staging betikleri `test/staging/` duruyor ama kullanılmıyor; hesaplar `staging/test-hesaplari.local.md` (git'e girmez). Parola / anahtar hiçbir belgeye yazılmaz.
- `node_modules/playwright` yoksa başlangıç betiği bildirir.
