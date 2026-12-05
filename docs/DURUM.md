# DURUM — yeni oturum için kısa durum (en fazla 40 satır)
Gerçek dal, HEAD ve çalışma alanı bu dosyadan DEĞİL, oturum başlangıç betiğinden okunur (`node .claude/hooks/oturum-basla.mjs`).
Bu dosya her commit'te güncellenir; kendi commit kimliğini yazmaz.

- Çalışma dalı: `claude/busy-einstein-wxx9a9` (yayın dalı `claude/textile-wholesale-app-4zqrky` ve `main`e dokunulmaz)
- Sürüm: `2026.07.24-202` (v202 yerelde + emülatörde doğrulandı; staging testi kurallar yayınlanınca)
- Son doğrulanmış uygulama commit'i: `eb595eb` (v201) — yerel tam takım, staging K20-KUR 46/46 (geri yükleme 0 fark), GitHub CI başarılı
- Canlı sitedeki sürüm: bu dosyada tutulmaz (Ayarlar'da görünür); staging sitesi v198 (deploy edilmedi)

## Test durumu
- Tam takım: yalnız test 29 BİLİNÇLİ KIRMIZI (kesin imza `37 PASS, 9 FAIL`, T6 T7 T8 T9 T10 T11 T15 T30 T38; test 31 T40 doğrular). Başka FAIL = gerçek hata.
- Yerel çalıştırma: `node test/calistir.mjs` (paralel, ölçülen ~4 dk 50 sn) / `--sira` (sıralı, ~11 dk 20 sn). Ayrıntı: test/OKU.md "Test çalıştırıcı".
- GitHub CI: her dal push'unda aynı çalıştırıcı `--ci` ile, paralel (en fazla 3 kol), önceki sonuç yeniden kullanımı YOK, yeniden deneme YOK.
  Test adımı ölçülen: ~5 dk (önceki sıralı iş akışı ~11 dk 50 sn); GitHub makinesi 4 CPU → 3 kol.

## Tamamlanan (son görevler)
- v200: gün sonu kaydında kullanılan kur + para birimi başına zaman; geçmiş gün kayıtlı değerlerle kilitli.
- v201: kur zamanı kur değerine bağlı damga (`kurDamgaUSD/EUR`); eski sürüm cihazın yazdığı kur güncel görünmez.
- v202: gerekçeli gün sonu değişikliği + yalnız eklenebilir geçmiş (`js/gunsonu-gecmis.mjs`; Firestore `isletme/{iid}/gunSonuGuncel` + `gunSonuGecmis`,
  kurallar `firestore.rules` ve `firestore.v2.rules` v202 bloğu, ikisinde aynı). Bugünün kaydı da donuk; bulutta sunucu onayı olmadan kesinleşmiş gösterilmez.
- Çalışma sistemi: CLAUDE.md çalışma modları (HIZLI / NORMAL / KRİTİK) ve görev yetkisi; oturum başlangıç betiği;
  paralel test çalıştırıcı; test 30 / 38 sabit sürüm numarası kaldırıldı.
- GitHub CI paralel çalıştırıcıya geçti (`permissions: contents: read`; test 69 B + G sahte testlerle hata yakalama).

## Bekleyen
- v202 kuralları HİÇBİR ortamda yayınlı değil: staging'e yayın kullanıcı onayı ister (Console); sonra staging testi (yedek → test → geri yükleme, 0 fark).
  Kurallar yayınlanmadan bulut kullanan cihazda gün sonu kaydı "sunucu reddetti" taslağı olarak bekler (veri kaybolmaz).
- `enAzSurum` (staging'de 193): eski sürüm cihazları durdurma kararı kullanıcıda; değiştirilmedi.

## Görev yetkisi
- Geçerli yetki: YOK. Her görev kendi `YETKİ:` satırıyla başlar; önceki görevin yetkisi kullanılmaz (CLAUDE.md "Onay ve görev yetkisi").

## Ortam notları
- Staging test hesapları: `staging/test-hesaplari.local.md` (git'e girmez); yetki `FIREBASE_TOKEN` ortam değişkeni. Parola / anahtar hiçbir belgeye yazılmaz.
- Staging testi önce yedek, sonunda geri yükleme ister: test/staging/OKU.md.
- Emülatör testleri (CI dışı): `IQ_EMU_DIR=/tmp/iq-emu-araclar node test/emulator/40p-gun-sonu-gecmis.mjs` (araçlar depo dışında).
- `node_modules/playwright` yoksa başlangıç betiği bildirir; bağlama / yükleme kullanıcı onayıyla.
