// Test 62 — v192 GERÇEK İŞLETME KABUL TESTİ · GÜVENİLİR SUNUCU KİPİ. Test 52'nin bütün işletme günü (iki mağaza + üç depo, altı cihaz; ürün / renk / beden /
// seri / kırık stok, kumaş alımı, üretim + kesim + fason, transfer, toptan satış TL / USD / EUR, nakit / havale / POS / çek, tahsilat, kapora, taksit, iade, iptal,
// müşteri portalı + sipariş, çevrimdışı satış + yeniden bağlanma, aynı stoğa iki cihazdan eşzamanlı satış, döviz bozdurma, cari mahsubu, gün sonu mutabakatı)
// canlıda kullanılacak GÜVENİLİR SUNUCU KİPİNDE koşar: motor bekleyen işlemleri telafi eder, işlemler sırayla gider ve HER işlemin sunucu yansıması onaydan
// ÖNCE gelir (40j J3'ün yarışı her adımda zorlanır). Beklenen sonuçlar 52'deki gibi testin KENDİ defterinde bağımsız hesaplanır.
// v191 motoruyla bu koşu onlarca adımda kırmızıdır (stok, kasa, çek, portal bakiyesi yerelde çift sayılır); v192 motoruyla tamamı yeşil olmalıdır.
import { spawn } from 'child_process'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const c = spawn(process.execPath, [path.join(ROOT, 'test/52-bulut2-isletme-simulasyonu.test.mjs')], { env: { ...process.env, IQ_KIP: 'sunucu' }, stdio: 'inherit' });
c.on('exit', (kod) => { console.log(kod === 0 ? 'KABUL (sunucu kipi): 52 işletme günü — hepsi geçti' : 'KABUL (sunucu kipi): BAŞARISIZ (çıkış ' + kod + ')'); process.exit(kod === 0 ? 0 : 1); });
