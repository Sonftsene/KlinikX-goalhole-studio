// Test listelerini içinde bulunulan aya taşır (fixay.py). Testler “bugün / yarın kim nöbette” gibi adımlarda gerçek
import { fileURLToPath } from 'node:url'; // Windows'ta da doğru yol (pathname /D:/… verir)
// tarihe bakar; sabit Kasım 2026 listeleri ay değişince boş kalır. Nöbet günü 08:00’de başladığı için ay, (şimdi − 8 saat) ayıdır.
//   import { fxMonth } from './fxay.mjs'; path = fxMonth('personel-nobet-kasim-2026.xlsx')
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const DIR = path.dirname(fileURLToPath(import.meta.url));
export function fxYm(now = new Date()) {
  const d = new Date(now.getTime() - 8 * 3600e3);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
export function fxMonth(name, ym = fxYm()) {
  const src = path.join(DIR, 'fixtures', name);
  if (ym === '2026-11') return src;
  const out = path.join(os.tmpdir(), 'nm-fixay-' + ym);
  fs.mkdirSync(out, { recursive: true });
  // Dosya adındaki ay da taşınır (uygulama ayı dosya adından da tahmin eder): personel-nobet-kasim-2026 → personel-nobet-aralik-2026
  const SLUG = ['ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik'];
  const [y, m] = ym.split('-');
  const dst = path.join(out, name.replace('kasim-2026', `${SLUG[+m - 1]}-${y}`).replace('kasim', SLUG[+m - 1]));
  if (!fs.existsSync(dst) || fs.statSync(dst).mtimeMs < fs.statSync(src).mtimeMs) execFileSync('python3', [path.join(DIR, 'fixay.py'), src, dst, ym]);
  return dst;
}
