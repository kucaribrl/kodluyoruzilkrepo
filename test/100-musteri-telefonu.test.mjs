// v248 — MÜŞTERİ TELEFONU: müşteri hiçbir yoldan yönetim ekranına düşmez, sipariş verdikten sonra da kilitlenmez; yönetim cihazı müşteri telefonu sanılmaz.
// Hata (v199–v247): müşteri sipariş gönderince örnek veri işareti siliniyor, telefondaki örnek satış gerçek sanılıyordu → sonraki açılışta telefon yönetim cihazı
// sayılıp kilitleniyordu. Sayfa canlı adreste açılmış gibi YEREL dosyalardan sunulur (test 63 gibi), Firebase sahte; gerçek ağa istek gitmez.
import { chromium } from 'playwright';
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
let ok = 0, fail = 0;
const T = (n, c, x) => { if (c) { ok++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 700) : '')); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), U = 'https://kucaribrl.github.io/kodluyoruzilkrepo/', HATA = [];
const BELGE = { 'kullanicilar/m1': { rol: 'musteri', onay: true, ad: 'Deneme Müşteri', tel: '05321112233', cariId: 9001 }, 'kullanicilar/m2': { rol: 'musteri', onay: false, ad: 'Onaysız' },
  'kullanicilar/a1': { rol: 'admin', onay: true, ad: 'Patron' }, 'kullanicilar/p1': { rol: 'magaza', onay: true, ad: 'Eleman' }, 'magaza_vitrin/iqbasics': { firma: 'Deneme Firma', telIzin: {} },
  'magaza/iqbasics': { firma: 'Deneme Firma', kademe: [], minSiparis: 0, kuponlar: [], urunler: [{ id: 501, ad: 'BULUT POLO', birim: 'seri', seri: 1, satis: 100, bedenler: [], renkler: [{ ad: 'Siyah', stok: 40, hex: '#000' }] }] } };

/* Sahte Firebase: giriş cihazda hatırlanır (localStorage), giriş e-postası "uid@…"; işletme verisini yalnız onaylı personel okur (kurallardaki gibi). Sayfa her karede ne gösterdi: __kare */
const SAHTE = ([BELGE, yerel]) => {
  if (!localStorage.getItem('__k')) { localStorage.setItem('__k', '1'); for (const k in yerel) localStorage.setItem(k, yerel[k]); }
  const D = JSON.parse(localStorage.getItem('__belge') || 'null') || BELGE, kul = () => JSON.parse(localStorage.getItem('__kul') || 'null'), dinle = [];
  const izin = (y) => { const p = kul() && D['kullanicilar/' + kul().uid]; if (/^isletme/.test(y) && !(p && p.onay && ['admin', 'ortak', 'magaza', 'depocu'].includes(p.rol))) throw Object.assign(new Error('izin yok'), { code: 'permission-denied' }); };
  const yaz = (y, v) => { izin(y); D[y] = v; localStorage.setItem('__belge', JSON.stringify(D)); }, anlik = (y) => ({ id: y.split('/').pop(), exists: !!D[y], data: () => D[y] && JSON.parse(JSON.stringify(D[y])), get: (k) => (D[y] || {})[k] });
  const din = (f) => (a, b, c) => { const g = typeof a === 'function' ? [a, b] : [b, c]; setTimeout(() => { try { g[0](f()); } catch (e) { g[1] && g[1](e); } }, 5); return () => {}; };
  const doc = (y) => ({ id: y.split('/').pop(), path: y, collection: (k) => col(y + '/' + k), get: async () => { izin(y); return anlik(y); }, set: async (v, o) => yaz(y, o && o.merge ? { ...D[y], ...v } : v), update: async (v) => yaz(y, { ...D[y], ...v }), delete: async () => {}, onSnapshot: din(() => { izin(y); return anlik(y); }) });
  const liste = (y, F) => { izin(y); const d = Object.keys(D).filter(k => k.startsWith(y + '/') && !k.slice(y.length + 1).includes('/') && F.every(([a, , v]) => D[k][a] === v)).map(anlik); return { docs: d, empty: !d.length, size: d.length, forEach: (f) => d.forEach(f), docChanges: () => [] }; };
  const sorgu = (y, F) => ({ where: (...w) => sorgu(y, [...F, w]), orderBy: () => sorgu(y, F), limit: () => sorgu(y, F), get: async () => liste(y, F), onSnapshot: din(() => liste(y, F)) });
  const yeni = () => 'b' + Math.random().toString(36).slice(2), col = (y) => ({ ...sorgu(y, []), doc: (id) => doc(y + '/' + (id || yeni())), add: async (v) => { const d = doc(y + '/' + yeni()); await d.set(v); return d; } });
  const fsn = () => ({ collection: col, doc, enablePersistence: async () => {}, settings() {}, batch: () => ({ set() {}, update() {}, delete() {}, commit: async () => {} }), runTransaction: async () => {}, enableNetwork: async () => {}, disableNetwork: async () => {} });
  fsn.FieldValue = { serverTimestamp: () => Date.now(), arrayRemove: () => [], arrayUnion: () => [], delete: () => null, increment: (n) => n }; const haber = () => dinle.forEach(f => f(A.currentUser));
  const A = { get currentUser() { return kul(); }, setPersistence: async () => {}, onAuthStateChanged(f) { dinle.push(f); setTimeout(() => f(kul()), 60); return () => dinle.splice(dinle.indexOf(f), 1); }, signOut: async () => { localStorage.removeItem('__kul'); haber(); },
    signInWithEmailAndPassword: async (m) => { localStorage.setItem('__kul', JSON.stringify({ uid: m.split('@')[0], email: m })); haber(); return { user: kul() }; } }, auth = () => A; auth.Auth = { Persistence: { LOCAL: 'local' } };
  window.firebase = { apps: [], initializeApp() { this.apps.push({}); return {}; }, firestore: fsn, auth, storage: () => ({ ref: () => ({}) }) };
  window.__kare = []; const kare = () => { const v = document.getElementById('pov'), k = document.getElementById('senkron-kilit'), a = document.getElementById('app');
    if (a && a.children.length) __kare.push(v && v.style.display === 'block' ? 'musteri' : k && k.style.display !== 'none' && getComputedStyle(k).backgroundColor !== 'rgba(0, 0, 0, 0)' ? 'ortu' : 'YONETIM'); requestAnimationFrame(kare); }; requestAnimationFrame(kare);
};
const br = await chromium.launch();
async function telefon(yerel = {}) { const c = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c.route('**/*', (r) => { const u = r.request().url(); if (!u.startsWith(U)) return r.abort(); const p = path.join(ROOT, decodeURIComponent(new URL(u).pathname).replace('/kodluyoruzilkrepo/', '') || 'index.html');
    if (!p.startsWith(ROOT) || /sw\.js$/.test(p) || !fs.existsSync(p)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ status: 200, contentType: /\.m?js$/.test(p) ? 'text/javascript' : /\.html$/.test(p) ? 'text/html' : 'application/octet-stream', body: fs.readFileSync(p) }); });
  await c.addInitScript(SAHTE, [BELGE, yerel]); return c; }
/* koşul gerçekleşene kadar bekler (en çok 10 sn) → true / false; sabit süreye bağlı ölçüm yok */
const bekle = (p, f) => p.waitForFunction(f, null, { timeout: 10000 }).then(() => true, () => false), hazir = (p) => bekle(p, () => window.kurtarmaDurumu && kurtarmaDurumu.durum === 'tamam');
async function ac(c, adres) { const p = await c.newPage(); p.on('pageerror', e => HATA.push(e.message)); await p.goto(U + adres); await hazir(p); return p; }
const durum = (p) => p.evaluate(() => { senkronKilitDenetle(); /* saniyelik denetimi bekleme */ const e = document.elementFromPoint(195, 400), k = document.getElementById('senkron-kilit');
  return { ekran: e.closest('#pov') ? 'musteri' : e.closest('#senkron-kilit') ? 'kilit' : 'yonetim', view: portalView, musteriModu: bulutMusteriMod, rol: bulutKul && bulutKul.rol, ornek: !!db.ornek, urun: db.urunler.map(u => u.ad).join(), adres: location.hash,
    kilitli: senkronKilitli(), baslik: k && k.style.display !== 'none' && !k.dataset.sessiz ? document.getElementById('sk-baslik').textContent : '', bagli: !!_b2 }; });
const katalogda = (p) => bekle(p, () => bulutMusteriMod && bulutKul && portalView === 'katalog' && /BULUT POLO/.test(document.getElementById('pov').textContent)), girisEkrani = (p) => bekle(p, () => portalView === 'bulutgiris' && document.getElementById('pb-mail'));
const giris = async (p, uid) => { await girisEkrani(p); await p.fill('#pb-mail', uid + '@deneme.com'); await p.fill('#pb-pw', '123456'); await p.click('#pov button:has-text("Giriş Yap")'); };
const kapat = (p) => p.click('#pov button[aria-label="Kapat"]', { timeout: 4000 }).then(() => p.waitForTimeout(250)).then(() => true, () => false);
const siparis = (p) => p.evaluate(async () => { const u = db.urunler[0]; portalUrunAc(u.id); portalRenkMik(u.id, 'Siyah', 1); portalGonder(); const son = Date.now() + 5000; while (portalView !== 'tesekkur' && Date.now() < son) await new Promise(r => setTimeout(r, 30));
  return { view: portalView, ornek: db.ornek, gercek: gercekVeriVar(), buluttaki: Object.keys(JSON.parse(localStorage.getItem('__belge') || '{}')).filter(k => k.startsWith('siparisler/')).length }; });
const { ornekDb, PIN } = await (async () => { const c = await telefon(), p = await ac(c, ''); const v = await p.evaluate(async () => ({ ornekDb: JSON.parse(JSON.stringify(seed())), PIN: await pinOzet('2580') })); await c.close(); return v; })();
const YONETICI = { ...ornekDb, ornek: false, firma: 'GERÇEK', cariler: [{ id: 5001, ad: 'Gerçek Cari', tip: 'musteri', bakiye: 1234, lokId: 'ana' }] };
/* v199–v247'de sipariş vermiş müşteri telefonunda kalan veri */
const KALINTI = JSON.stringify({ ...ornekDb, ornek: false, firma: 'Deneme Firma', cariler: [], hareketler: [], urunler: [{ ...BELGE['magaza/iqbasics'].urunler[0], ad: 'ESKİ KATALOG' }] });
const M1 = JSON.stringify({ uid: 'm1', email: 'm1@deneme.com' }), A1 = JSON.stringify({ uid: 'a1', email: 'a1@deneme.com' });

await Promise.all([
  // A — müşteri: giriş → sipariş → favori → yeniden açma
  (async () => { const c = await telefon(), p = await ac(c, '#siparis'); await giris(p, 'm1'); const k = await katalogda(p), s = await siparis(p); await p.evaluate(() => portalFavToggle(501)); const x = await kapat(p), d1 = await durum(p); await p.waitForTimeout(1000); await p.close();
    T('A1 müşteri siparişi buluta gider; örnek veri işareti silinmez, telefon yönetim cihazı sayılmaz', k && s.view === 'tesekkur' && s.buluttaki === 1 && s.ornek === true && s.gercek === false, { k, s });
    T('A2 siparişten sonra ✕ müşteri sayfasında kalır', x && d1.ekran === 'musteri' && d1.view === 'katalog', { x, d1 });
    const q = await ac(c, '#siparis'), k2 = await katalogda(q), d2 = await durum(q), x2 = await kapat(q), d3 = await durum(q);
    T('A3 sipariş + favoriden sonra yeniden açılınca kilit yok, giriş hatırlanır, katalog açık; ✕ yine müşteri sayfasında kalır', k2 && d2.ekran === 'musteri' && !d2.kilitli && d2.rol === 'musteri' && x2 && d3.ekran === 'musteri', { k2, d2, x2, d3 });
    await q.evaluate(() => portalBulutCikis()); await q.waitForTimeout(1000); await q.close(); const w = await ac(c, '#siparis'); await girisEkrani(w); const d4 = await durum(w);
    T('A4 çıkış yapıp yeniden açınca müşteri giriş ekranı gelir (yönetici girişi değil)', d4.ekran === 'musteri' && d4.view === 'bulutgiris' && !d4.kilitli, d4); await c.close(); })(),
  // B — eski sürümde kilitlenmiş telefon kendiliğinden düzelir
  (async () => { const c = await telefon({ oztekstil_v2: KALINTI, __kul: M1 }), p = await ac(c, '#siparis'), k = await katalogda(p), d = await durum(p), x = await kapat(p), d2 = await durum(p); await p.close();
    T('B1 eski sürümde kilitlenmiş müşteri telefonu: bağlantı yeniden müşteri sayfasını açar, katalog yüklenir', k && d.ekran === 'musteri' && !d.kilitli && d.rol === 'musteri' && x && d2.ekran === 'musteri', { k, d, d2 });
    const q = await ac(c, ''), k2 = await katalogda(q), d3 = await durum(q), g = await q.evaluate(() => [...new Set(__kare)]);
    T('B2 aynı telefon ana adresten (eski simge / açık kalmış sekme) de müşteri sayfasına gider; yönetim ekranı hiçbir karede görünmez', k2 && d3.ekran === 'musteri' && d3.adres === '#siparis' && g.includes('musteri') && !g.includes('YONETIM'), { k2, d3, g }); await c.close(); })(),
  (async () => { const c = await telefon({ oztekstil_v2: KALINTI }), p = await ac(c, '#siparis'); await girisEkrani(p); const d = await durum(p);
    T('B3 eski sürümde sipariş verip çıkmış telefon: müşteri giriş ekranı (yönetici giriş kilidi değil)', d.ekran === 'musteri' && d.view === 'bulutgiris' && !d.kilitli, d); await c.close(); })(),
  // C — ana adres
  (async () => { const c = await telefon({ __kul: M1 }), p = await ac(c, ''), k = await katalogda(p), d = await durum(p), g = await p.evaluate(() => [...new Set(__kare)]);
    T('C1 girişli müşteri ana adresi açınca kendi sayfası gelir; yönetim ekranı hiçbir karede görünmez', k && d.ekran === 'musteri' && d.adres === '#siparis' && !g.includes('YONETIM'), { k, d, g }); await c.close(); })(),
  (async () => { const c = await telefon({ __kul: JSON.stringify({ uid: 'm2', email: 'm2@deneme.com' }) }), p = await ac(c, ''); await bekle(p, () => bulutKul && /onay bekliyor/.test((document.getElementById('sk-baslik') || {}).textContent || '')); const d = await durum(p);
    T('C2 onaysız hesap ana adreste yine "Hesap onay bekliyor" görür (yönlendirilmez)', d.baslik === 'Hesap onay bekliyor' && d.adres === '' && !d.musteriModu, d); await c.close(); })(),
  // H — v280: ana ekran simgesi yönetim giriş ekranını açtıysa müşteri oradan da girer
  ...[['m1', 'H1'], ['m2', 'H2']].map(async ([uid, ad]) => { const c = await telefon(), p = await ac(c, ''); await bekle(p, () => { senkronKilitDenetle(); return /Giriş yapın/.test((document.getElementById('sk-baslik') || {}).textContent || ''); }); await p.evaluate(() => oturumKilidiGoster());
    await p.fill('#ok-mail', uid + '@deneme.com'); await p.fill('#ok-pw', '123456'); await p.click('#oturumKilit button');
    if (uid === 'm1') { const k = await katalogda(p), d = await durum(p), man = await p.getAttribute('link[rel=manifest]', 'href'), g = await p.isVisible('#oturumKilit'); await p.close(); const q = await ac(c, ''), k2 = await katalogda(q), g2 = await q.isVisible('#oturumKilit');
      T('H1 onaylı müşteri yönetim giriş ekranından girince reddedilmez, kendi sayfası açılır; simge müşteri sayfasını açar; sonraki açılışta giriş istemez', k && !g && d.ekran === 'musteri' && d.adres === '#siparis' && man === './musteri.webmanifest' && k2 && !g2, { k, d, man, g, k2, g2 }); }
    else { const y = await bekle(p, () => /henüz onaylanmadı/.test(document.getElementById('ok-msg').textContent)), d = await durum(p); T('H2 onaysız hesaba "onaylanmadı" yazar, giriş açılmaz', y && !d.rol && !d.musteriModu && await p.isVisible('#oturumKilit'), { y, d }); }
    await c.close(); }),
  (async () => { const c = await telefon({ oztekstil_v2: JSON.stringify(YONETICI) }), p = await ac(c, ''); await p.evaluate(() => oturumKilidiGoster()); await p.fill('#ok-mail', 'm1@deneme.com'); await p.fill('#ok-pw', '123456'); await p.click('#oturumKilit button');
    const y = await bekle(p, () => /onaylı personeli/.test(document.getElementById('ok-msg').textContent)), d = await durum(p); T('H3 işletme verisi olan cihazı müşteri hesabı yine açamaz', y && !d.rol && !d.musteriModu, { y, d }); await c.close(); })(),
  // D — yöneticinin kendi telefonu
  (async () => { const c = await telefon({ oztekstil_v2: JSON.stringify(YONETICI), __kul: A1 }), p = await ac(c, '#siparis'); await bekle(p, () => bulutKul && !!_b2 && document.getElementById('pov').style.display === 'block');
    const d = await durum(p), cari = await p.evaluate(() => db.cariler.some(c => c.ad === 'Gerçek Cari')), x = await kapat(p), d2 = await durum(p);
    T('D1 yöneticinin kendi telefonunda bağlantı yalnız önizleme açar (müşteri modu yok, veriye katalog yazılmaz); ✕ uygulamasına döner', d.ekran === 'musteri' && !d.musteriModu && cari && !/BULUT POLO/.test(d.urun) && x && d2.ekran !== 'musteri', { d, cari, d2 }); await c.close(); })(),
  (async () => { const c = await telefon({ oztekstil_v2: JSON.stringify({ ...YONETICI, pin: PIN }), __kul: A1 }), p = await ac(c, '#siparis'), acKilit = async () => { const v = await p.isVisible('#kilit'); await p.fill('#kilit-pin', '2580'); await p.click('#kilit button'); await bekle(p, () => document.getElementById('kilit').style.display === 'none'); return v; };
    const k = await acKilit(), hazirMi = await bekle(p, () => { senkronKilitDenetle(); return !!_b2 && !senkronKilitli() && !!document.getElementById('b2-rozet'); });
    const ust = await p.evaluate(() => { const s = new Set(); for (let y = 3; y < innerHeight; y += 5) for (let x = 3; x < innerWidth; x += 5) { const e = document.elementFromPoint(x, y); if (e && !e.closest('#pov')) s.add(e.id || e.tagName); } return [...s]; });
    T('D4 müşteri sayfası açıkken uygulamanın hiçbir parçası (senkron rozeti dahil) üstte kalıp dokunulamaz', hazirMi && ust.length === 0, { hazirMi, ust });
    const d = await durum(p), x = await kapat(p); await p.fill('#pk-pin', '1111'); await p.click('#mB button:has-text("Uygulamayı Aç")'); const y = await bekle(p, () => /Yanlış PIN/.test(document.getElementById('pk-msg').textContent)); await p.click('#mB button:has-text("Vazgeç")'); const d2 = await durum(p);
    await kapat(p); await p.fill('#pk-pin', '2580'); await p.press('#pk-pin', 'Enter'); await bekle(p, () => document.getElementById('pov').style.display === 'none'); const d3 = await durum(p);
    T('D2 v249: yöneticinin PIN kurulu telefonunda ✕ PIN sorar — yanlış PIN / vazgeç müşteri sayfasında bırakır, doğru PIN uygulamayı açar', k && d.ekran === 'musteri' && x && y && d2.ekran === 'musteri' && d2.view === d.view && d3.ekran !== 'musteri' && d3.adres === '', { k, d, y, d2, d3 });
    await p.evaluate(() => portalOnizle()); await p.reload(); await hazir(p); const v = await p.isVisible('#kilit'); T('D3 müşteri sayfası açıkken sayfa yenilenirse uygulama yine PIN ister', v, { v }); await c.close(); })(),
  // E — yeni telefonda bağlantıdan yönetici / personel hesabı
  (async () => { const c = await telefon(), p = await ac(c, '#siparis'); await giris(p, 'a1'); const k = await katalogda(p); await kapat(p); await p.waitForURL(U, { timeout: 10000 }).catch(() => {}); await hazir(p); const b = await bekle(p, () => !!_b2 && !db.ornek), d = await durum(p);
    T('E1 yeni telefonda bağlantıdan yönetici girişi: ✕ uygulamayı kendi adresinden, buluta BAĞLI açar (örnek veriyle bağlantısız çalışmaz)', k && b && d.adres === '' && !d.musteriModu && d.ekran !== 'musteri' && !d.ornek && d.bagli, { k, b, d }); await c.close(); })(),
  (async () => { const c = await telefon(), p = await ac(c, '#siparis'); await p.evaluate(() => { bulut2Baslat = () => (_b2Basliyor = new Promise(() => {})); }); await giris(p, 'p1'); await bekle(p, () => !bulutMusteriMod && bulutKul && (document.getElementById('senkron-kilit') || { style: { display: 'none' } }).style.display !== 'none'); const d = await durum(p);
    T('E2 yeni telefonda bağlantıdan personel girişi: buluta bağlanana kadar işlem kilitli, adres müşteri adresi kalmaz', d.kilitli && d.ekran === 'kilit' && d.adres === '' && !d.bagli, d); await c.close(); })(),
  // F — gerçek veri koruması + yayın
  (async () => { const c = await telefon(), p = await ac(c, ''); const r = await p.evaluate((K) => { const y = {}, G = (f, bagli) => { db = JSON.parse(K); f(db); if (bagli) localStorage.setItem('iq_bulutMimari', '2'); const v = gercekVeriVar(); localStorage.removeItem('iq_bulutMimari'); return v; };
      y.kalinti = G(() => {}); y.satis = G(d => d.satislar.push({ id: 1001, tutar: 50 })); y.degisik = G(d => { d.satislar[0].tutar = 2700; }); y.baska = G(d => { d.satislar[0].id = 'S-abc'; }); y.cari = G(d => d.cariler.push({ id: 1, ad: 'Yılmaz Tekstil' })); y.hareket = G(d => d.hareketler.push({ id: 1000, tutar: 5 })); y.bagli = G(() => {}, true);
      db = seed(); const n1 = nid('bp', false), o1 = db.ornek; nid('bp'); y.isaret = [typeof n1, o1, db.ornek]; return y; }, KALINTI);
    T('F1 yalnız dokunulmamış örnek satış "müşteri telefonu" sayılır; tek bir satış, cari, hareket ya da Bulut 2 bağlantısı varsa cihaz korunur', r.kalinti === false && r.satis && r.degisik && r.baska && r.cari && r.hareket && r.bagli, r);
    T('F2 yönetim cihazında açılan kayıt örnek işaretini eskisi gibi siler', JSON.stringify(r.isaret) === '["number",true,false]', r.isaret);
    const y = await p.evaluate(() => { bulutKul = { uid: 'a1', rol: 'admin', onay: true }; const dene = () => { clearTimeout(window._telIzinT); window._telIzinT = null; telIzinTetik(); const v = !!window._telIzinT; clearTimeout(window._telIzinT); return v; }; db = seed(); const ornek = dene(); db.ornek = false; return { ornek, gercek: dene() }; });
    T('F3 veri inmeden örnek firma bilgisi ve telefonlar herkese açık listeye yazılmaz; gerçek veriyle yayın sürer', y.ornek === false && y.gercek === true, y); await c.close(); })(),
  // G — ana ekran simgesi
  (async () => { const c = await telefon(), r = {}; for (const h of ['#kayit=depocu&c=0', '#kayit=fasontakip', '#kayit=fason&c=2', '#kayit=musteri']) { const p = await ac(c, h); r[h] = await p.getAttribute('link[rel=manifest]', 'href'); await p.close(); }
    T('G1 personel davetinden ana ekrana eklenen simge uygulamayı, müşteri / fason davetinden eklenen müşteri sayfasını açar', r['#kayit=depocu&c=0'] === './manifest.webmanifest' && r['#kayit=fasontakip'] === './manifest.webmanifest' && r['#kayit=fason&c=2'] === './musteri.webmanifest' && r['#kayit=musteri'] === './musteri.webmanifest', r); await c.close(); })()
]);
T('Z sayfa hatası yok', HATA.length === 0, [...new Set(HATA)]);
await br.close();
console.log(`${ok} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
