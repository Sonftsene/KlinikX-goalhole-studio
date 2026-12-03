// Taraf sayılarının aylık sıfırlanması ve ay içinde bölünmüş 24 (4.59.0) — uydurma verilerle.
// e2e.mjs ve e2e-features.mjs SONRASI aynı sitede çalışır (taraf ayarlarını geçici değiştirir, sonunda geri koyar):
//   node e2e-taraf-ay.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
// 1) Ayar açıkken ay içinde “8 24” + ertesi gün “24 8” / “0 8”: ertesi günün parçası tarafta ayrı nöbet değil.
// 2) Ay sonu “8 24” + ayın 1’i “24 8”: ayın 1’indeki parça da ayrı nöbet / geçiş sayılmaz (4.62.2).
// 3) Ayar kapalıyken de ertesi günün parçası ayrı görünmez (4.62.2).
// 4) Geçiş sayıları ay değişince sıfırlanır (ayar açık), geçmiş ay kayıtta kalır; ayar kapalıyken birikir.
// 5) Ayar yönetici ayarlarında (Nöbet) ve Taraf ayar penceresinde.
import { createRequire } from 'node:module';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8240/';
const OUT = process.argv[3] || '.';
const SITE = process.argv[4] || '.';
const errors = [];
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] });
const step = (s) => console.log('✓', s);
const fail = (s) => { errors.push(s); console.log('✗', s); };
async function login(email, pw) {
  const c = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(`[${email}] pageerror: ${e.message}`));
  await p.goto(BASE);
  await p.fill('[data-form=login] [name=email]', email);
  await p.fill('[data-form=login] [name=password]', pw);
  await p.click('[data-form=login] button[type=submit]');
  await p.waitForFunction(() => typeof S !== 'undefined' && S.me);
  return p;
}
const call = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y), [a, d]);
const pad = (n) => String(n).padStart(2, '0');

let A = null, orig = null;
const rids = [];
try {
  A = await login('ayse@test.com', 'Sifre1234');
  // Dört ay sonrası: diğer testlerin ayları ile çakışmaz
  const now = new Date();
  const m0 = new Date(now.getFullYear(), now.getMonth() + 4, 1);
  const m1 = new Date(now.getFullYear(), now.getMonth() + 5, 1);
  const ym = `${m0.getFullYear()}-${pad(m0.getMonth() + 1)}`;
  const ym1 = `${m1.getFullYear()}-${pad(m1.getMonth() + 1)}`;
  const last = new Date(m0.getFullYear(), m0.getMonth() + 1, 0).getDate();
  const d = (n) => `${ym}-${pad(n)}`;
  const first1 = `${ym1}-01`;
  orig = await call(A, 'side.get', { month: ym });

  const S824 = { code: '8 24', label: '08-24', kind: 'shift', start: '08:00', end: '24:00', hours: 16 };
  const S248 = { code: '24 8', label: '24-08', kind: 'shift', start: '24:00', end: '08:00', hours: 8 };
  const S08 = { code: '0 8', label: '00-08', kind: 'shift', start: '00:00', end: '08:00', hours: 8 };
  const N = { code: 'N', label: 'Gece', kind: 'shift', start: '16:00', end: '08:00', hours: 16 };
  const mk = async (name, entries) => {
    const id = (await call(A, 'rosters.save', { name })).id; rids.push(id);
    const fid = await A.evaluate(async (t) => (await uploadFile(new File([`%PDF-1.4\n% ${t} ${Math.random()}\n`], `${t}.pdf`, { type: 'application/pdf' }))).id, name);
    await call(A, 'rosters.upload', { id, attachment_id: fid, ym, primary: true });
    await call(A, 'rosters.shifts', { roster_id: id, file_id: fid, period: ym, entries, primary: true });
    return id;
  };
  const E = 'Elif Yılmaz', B = 'Burak Demir';
  const r1 = await mk('Taraf ay T1', [
    { name: E, date: d(5), ...N },
    { name: E, date: d(10), ...S824 }, { name: E, date: d(11), ...S248 },
    { name: E, date: d(20), ...S824 }, { name: E, date: d(21), ...S08 },
    { name: E, date: d(last), ...S824 }, { name: E, date: first1, ...S248 },
    { name: E, date: `${ym1}-03`, ...N }, // yeni ayda geçiş sayısını okumak için
    { name: B, date: d(last), ...S824 },
  ]);
  // Burak: ay sonu “8 24” T1 listesinde, ayın 1’i “24 8” T2 listesinde (ay değişince başka basamağa geçmiş) — tek nöbet (4.62.5)
  const r2 = await mk('Taraf ay T2', [{ name: B, date: d(5), ...N }, { name: B, date: first1, ...S248 }]);
  const sides = [
    { key: 'ta', name: 'Taraf ay T1', roster_id: r1, units: ['T1 blok'], cross_in: [], max_streak: 0 },
    { key: 'tb', name: 'Taraf ay T2', roster_id: r2, units: ['T2 blok'], cross_in: [], max_streak: 0 },
  ];
  const set = (on) => call(A, 'side.settings', { sides, since: '', month_reset: on ? 1 : 0 });
  const who = async (date) => (await call(A, 'placement.day', { date })).people;
  const elif = (ppl) => ppl.find((x) => x.name === E);

  // ---- 1-3) Bölünmüş 24 ----
  const g = await set(true);
  if (!g.month_reset) fail('Taraf ayarında aylık sıfırlama kaydedilmedi');
  if (!elif(await who(d(10)))) fail(`${d(10)} “8 24” nöbeti tarafta görünmüyor`);
  if (elif(await who(d(11)))) fail(`${d(11)} “24 8” parçası ayrı nöbet sayıldı (sonraki güne sarktı)`);
  if (elif(await who(d(21)))) fail(`${d(21)} “0 8” parçası ayrı nöbet sayıldı`);
  if (elif(await who(first1))) fail(`ay başı ${first1} “24 8” parçası ayrı nöbet / geçiş sayıldı`);
  if ((await who(first1)).some((x) => x.name === B)) fail(`${first1} “24 8” başka listede (T2) olunca ayrı nöbet sayıldı (ay sonu T1’de “8 24”)`);
  step(`ayar açık: ${d(10)} “8 24” + ${d(11)} “24 8”, ${d(20)} + ${d(21)} “0 8” ve ay sonu ${d(last)} + ${first1} “24 8” tek nöbet (başka basamağın listesinde olsa da); ertesi günün parçası ayrı geçiş sayılmıyor`);
  await set(false);
  if (elif(await who(d(11))) || elif(await who(first1))) fail('ayar kapalıyken ertesi günün parçası ayrı nöbet sayıldı');
  step('ayar kapalı: ertesi günün “24 8” parçası yine ayrı sayılmıyor');

  // ---- 4) Aylık sıfırlama ----
  await set(true);
  const sv = await call(A, 'placement.save', { date: d(5), people: [
    { name: E, segs: [{ unit: 'T2 blok', period: 'night', status: 'work' }] },
    { name: B, segs: [{ unit: 'T1 blok', period: 'night', status: 'work' }] },
  ] });
  void sv;
  const cnt = async (date) => { const x = await call(A, 'placement.day', { date }); const p = x.people.find((y) => y.name === E); return p ? p.cross_now : null; };
  const inM = await cnt(d(10));
  const nextM = await cnt(`${ym1}-03`);
  if (inM !== 1) fail(`aynı ay içinde geçiş sayısı 1 değil: ${inM}`);
  if (nextM !== 0) fail(`ayın 1’inde sayı sıfırlanmadı: ${nextM}`);
  // Blok sayıları da (A / B / C sütunları) aylık (4.62.4): bu ay T2 blok 1, sonraki ay 0
  const unitsOf = async (date) => { const x = await call(A, 'placement.day', { date }); const p = x.people.find((y) => y.name === E); return p ? p.units || {} : null; };
  const uIn = await unitsOf(d(10)), uNext = await unitsOf(`${ym1}-03`);
  if (!uIn || uIn['T2 blok'] !== 1) fail('bu ayın blok sayısı yanlış: ' + JSON.stringify(uIn));
  if (!uNext || (uNext['T2 blok'] || 0) !== 0) fail('blok sayıları ayın 1’inde sıfırlanmadı: ' + JSON.stringify(uNext));
  // Eski kurala göre kaydedilmiş 1’i parçası (ay sonu 24’ünün devamı) + aynı gün ayrıca çağrılma kaydı: güncellemeden sonraki ilk açılışta
  // parça (work) bir kez temizlenir, çağrılma kalır; parça blok / geçiş / ay tablosu / gün yerleşiminde görünmez (4.62.4)
  const sq = (v) => "'" + String(v).replace(/'/g, "''") + "'";
  const php = (code) => execFileSync('php', ['-r', `require '${path.join(SITE, 'inc/bootstrap.php')}'; db(); ${code}`]).toString();
  php(`q("INSERT INTO placements (date, name, side, unit, code, period, method, counted, created_at, status) VALUES (${sq(first1)}, ${sq(E)}, 'ta', 'T2 blok', '24 8', 'night', 'elle', 1, ?, 'work')", [now()]);
    q("INSERT INTO placements (date, name, side, unit, code, period, method, counted, created_at, status) VALUES (${sq(first1)}, ${sq(E)}, 'ta', 'T1 blok', '', 'day', 'elle', 0, ?, 'called')", [now()]);
    q("INSERT INTO placements (date, name, side, unit, code, period, method, counted, created_at, status) VALUES (${sq(first1)}, ${sq(B)}, 'tb', 'T1 blok', '24 8', 'night', 'elle', 1, ?, 'work')", [now()]);
    set_setting('pl_tail_sig', '');`); // güncelleme öncesi durum: temizlik henüz yapılmamış
  const mo1 = await call(A, 'placement.month', { month: ym1 });
  const cell1 = ((mo1.placed || {})[first1] || {});
  const ek = Object.keys(cell1).find((k) => /elif/i.test(k));
  const st1 = (mo1.stats || []).find((x) => x.name === E);
  const day1 = await call(A, 'placement.day', { date: first1 });
  const left = php(`echo json_encode(all("SELECT status, unit FROM placements WHERE date = ${sq(first1)} AND name = ${sq(E)}"));`);
  if (/"work"/.test(left)) fail(`${first1} eski parça kaydı temizlenmedi: ` + left);
  const leftB = php(`echo json_encode(all("SELECT status FROM placements WHERE date = ${sq(first1)} AND name = ${sq(B)}"));`);
  if (leftB !== '[]') fail(`${first1} başka listedeki parça kaydı (Burak) temizlenmedi: ` + leftB);
  if (!/"called"/.test(left)) fail('aynı gün ayrıca çağrılma kaydı da silindi: ' + left);
  if (ek && (cell1[ek].u || []).includes('T2 blok')) fail(`${first1} parçası ay tablosunda T2 blok olarak görünüyor: ` + JSON.stringify(cell1[ek]));
  if (st1 && st1.units && st1.units['T2 blok']) fail('1’i parçası blok sayıldı: ' + JSON.stringify(st1));
  if ((day1.saved || []).some((x) => x.name === E && x.status === 'work')) fail('1’i parçası gün yerleşiminde görünüyor');
  if (!(day1.saved || []).some((x) => x.name === E && x.status === 'called')) fail('1’inde ayrıca çağrılan kişi gün yerleşiminde görünmüyor');
  php(`q("DELETE FROM placements WHERE date = ${sq(first1)} AND name = ${sq(E)}");`);
  step(`blok sayıları aylık (bu ay T2: ${uIn && uIn['T2 blok']}, sonraki ay: ${(uNext && uNext['T2 blok']) || 0}); eskiden kaydedilmiş ${first1} parçası bir kez temizlendi (blok / geçiş / ay tablosu / gün yerleşiminde yok), aynı gün çağrılma kaydı kaldı`);
  const mon = await call(A, 'placement.month', { month: ym }).catch(() => null);
  void mon;
  await set(false);
  // Ayar kapalı: sayılar ay değişince sıfırlanmaz (önceki testlerden kalan geçişler de toplamdadır)
  const inOff = await cnt(d(10));
  const nextOff = await cnt(`${ym1}-03`);
  if (inOff < 1 || nextOff !== inOff) fail(`ayar kapalıyken sayı birikmedi: ay içinde ${inOff}, ayın 1’inde ${nextOff}`);
  step(`aylık sıfırlama: ${ym} içinde Elif’in geçişi 1, ${first1}’de 0 (geçmiş ay kayıtta); ayar kapalıyken birikiyor (${inOff} → ${nextOff})`);
  await call(A, 'placement.clear', { date: d(5) }).catch(() => {});

  // ---- 5) Arayüz ----
  await A.goto(BASE + '#/yonetim/ayarlar/nobet');
  const sw = A.locator('form[data-form=settings] input[name=side_month_reset]');
  await sw.waitFor({ state: 'attached', timeout: 10000 });
  if (await sw.isChecked()) fail('yönetici ayarı kapalıyken işaretli');
  await sw.locator('..').click();
  await A.locator('form[data-form=settings] [data-sec=nobet]', { hasText: 'Taraf sayıları' }).first().screenshot({ path: path.join(OUT, 'taraf-ay-ayar.png') }).catch(() => {});
  await A.click('form[data-form=settings] .settings-save button[type=submit]');
  await A.getByText('Ayarlar kaydedildi').first().waitFor({ timeout: 8000 });
  const after = await call(A, 'side.get', { month: ym });
  if (!after.month_reset) fail('yönetici ayarlarından açılan ayar kaydedilmedi');
  step('yönetici ayarları › Nöbet: “Taraf sayıları” anahtarı açıldı ve kaydedildi');
} catch (e) {
  fail('beklenmeyen hata: ' + e.message);
}
try {
  if (A && orig) await call(A, 'side.settings', { sides: orig.sides, since: orig.since || '', month_reset: orig.month_reset ? 1 : 0 });
} catch (e) { fail('taraf ayarı geri konamadı: ' + e.message); }
for (const id of rids) { try { await call(A, 'rosters.delete', { id }); } catch (e) { /* */ } }
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('\nTAMAM: taraf aylık sıfırlama ve bölünmüş 24 testleri geçti');
