// Ortak saf mantığı (js/bulut2/cekirdek.mjs + denetim.mjs) functions/bulut2/ altına kopyalar — Firebase yalnız functions/ klasörünü yükler.
// Kopyalar depoya girmez (.gitignore); kaynak her zaman js/bulut2/. Yayın öncesi: firebase.json → functions.predeploy ile çalışır.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const bu = path.dirname(fileURLToPath(import.meta.url)), kaynak = path.join(bu, '..', 'js', 'bulut2'), hedef = path.join(bu, 'bulut2');
fs.mkdirSync(hedef, { recursive: true });
for (const f of ['cekirdek.mjs', 'denetim.mjs', 'yetki.mjs', 'satis.mjs', 'siparis.mjs', 'numara.mjs', 'portal.mjs', 'doviz.mjs']) fs.copyFileSync(path.join(kaynak, f), path.join(hedef, f));
console.log('functions/bulut2 hazır');
