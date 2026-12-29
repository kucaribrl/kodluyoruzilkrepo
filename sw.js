/* IQ Basics — Service Worker (çevrimdışı çalışma + kurulabilir PWA) */
const CACHE = 'iqbasics-v279';

/* Uygulama kabuğu: internet olmasa da açılması gereken dosyalar */
const SHELL = [
  './index.html',   /* v236: './' (aynı sayfanın ikinci kopyası) çıktı — çevrimdışı açılış './index.html' kopyasını kullanır */
  './qrcode.js',
  './manifest.webmanifest',
  './musteri.webmanifest',
  './favicon-32.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable.png',
  './apple-touch-icon.png',
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.0/firebase-storage-compat.js'
];

/* KRİTİK dosyalar: önbelleğe alınamazsa kurulum BAŞARISIZ olur (yeni sürüm hazır sayılmaz, eski sürüm çalışmaya devam eder).
   Renk motoru index.html ile aynı sürümde olmalı; HTTP önbelleği atlanır (eski motor yeni önbelleğe girmesin). */
const KRITIK = ['./js/renk-cozumleme.mjs'];
/* İSTEĞE BAĞLI dosyalar: HTTP önbelleği atlanır (eski sürüm karışmasın) ama önbelleğe alınamazsa kurulum BOZULMAZ —
   yalnız o özellik çevrimdışı kullanılamaz. Defter izleme motoru (Defter Kontrolü → Tanılama) yalnız elle açılır. Gün sonu geçmişi motoru (v202)
   yalnız sunucuya yazarken gerekir; çevrimdışı bugünkü işlem motorsuz taslak olarak saklanır. */
const ISTEGE_BAGLI = ['./js/defter-izleme.mjs', './js/gunsonu-gecmis.mjs', './js/bulut2/cekirdek.mjs', './js/bulut2/motor.mjs', './js/bulut2/firestore-adaptor.mjs'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.all([
        // tek tek ekle: biri düşse bile kurulum bozulmasın
        ...SHELL.map((u) => c.add(u).catch(() => null)),
        // kritik: hata yutulmaz
        ...KRITIK.map((u) => c.add(new Request(u, { cache: 'reload' }))),
        // isteğe bağlı: hata yutulur
        ...ISTEGE_BAGLI.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => null))
      ])
    )
  );
});

/* v252: yeni sürüm sorulmadan yüklenir; ne zaman devralacağına sayfa karar verir (ekran boştayken, satış / form ortasında değil: guncelleMusait) */
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return; // sipariş yazma vb. → dokunma

  const url = new URL(req.url);

  // Firestore/Firebase API çağrıları → HER ZAMAN ağdan (asla önbellek)
  if (/firestore\.googleapis\.com|firebaseio\.com|identitytoolkit\.googleapis\.com|googleapis\.com\/(identitytoolkit|securetoken)/.test(url.href)) {
    return; // varsayılan ağ davranışı
  }

  // Sayfa açılışı (navigation) → HER ZAMAN taze HTML (HTTP önbelleğini de atla),
  // sadece internet yoksa önbellekteki index.html'e düş (offline).
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req.url, { cache: 'no-store' }).then((res) => {
        // yalnız başarılı ve gerçekten ana sayfa olan yanıtı sakla (404/başka yol kabuğu bozmasın)
        if (res.ok && (url.pathname.endsWith('/') || url.pathname.endsWith('/index.html'))) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Diğer statik dosyalar (ikon, CDN scriptleri) → önce önbellek, yoksa ağdan çek + sakla
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.status === 200 && (url.origin === location.origin || /gstatic\.com/.test(url.host))) {   /* v236: jsdelivr saklanmaz — kur yedeği her seferinde taze alınır (saklanınca eski kur "güncel" görünüyordu) */
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => Response.error()))
  );
});

/* v279: d.ac = depocuya giden iş bildirimi (functions depoBildir), dokununca açılacak yer. */
/* v269: d.yonetim ('siparis' | 'kayit') = yöneticiye giden bildirim (functions yeniSiparisBildir / yeniKayitBildir). */
/* v247 — MÜŞTERİ BİLDİRİMİ: sunucunun (functions siparisBildir) gönderdiği sipariş bildirimi. Uygulama kapalıyken de gösterilir. */
self.addEventListener('push', (e) => {
  let d = {};
  try { d = (e.data && e.data.json().data) || {}; } catch (x) { /* bozuk içerik: genel metin gösterilir */ }
  e.waitUntil(self.registration.showNotification(d.baslik || 'Siparişinizde yenilik var', {
    body: d.govde || '', tag: d.etiket || 'siparis', renotify: true, icon: './icon-192.png', badge: './favicon-32.png', data: d.ac ? { ac: String(d.ac) } : d.yonetim ? { ac: d.yonetim === 'kayit' ? 'kayit' : 'portal' + (/^yeni-siparis-(.+)$/.test(d.etiket) ? ':' + d.etiket.slice(13) : '') } : { musteri: 1 }
  }));
});
/* Bildirime dokununca açık uygulama öne gelir, yoksa açılır. Müşteri bildirimi (data.musteri) müşterinin "Hesabım" ekranını açar;
   personel bildirimi (v245: depocu hazırladı, yeni sipariş) uygulamayı açar; data.ac varsa (v272) ilgili sayfaya gider (index.html bildirimAc). */
self.addEventListener('notificationclick', (e) => {
  const veri = e.notification.data || {}, musteri = !!veri.musteri, ac = !musteri && veri.ac ? String(veri.ac) : '';
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => {
    const c = l.find((x) => x.url.includes('#siparis') === musteri) || l[0];
    if (!c) return self.clients.openWindow(musteri ? './#siparis?hesap=1' : ac ? './#bildirim=' + encodeURIComponent(ac) : './');
    if (musteri) c.postMessage({ type: 'SIPARIS_BILDIRIM' });
    if (ac) c.postMessage({ type: 'BILDIRIM_AC', ac });
    return c.focus();
  }));
});
