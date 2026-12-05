// Varsayılan açık tema, koyu temadakilere bir kerelik bilgi, gece / gündüz düğmesi (4.65.0) — uydurma verilerle.
// e2e.mjs SONRASI aynı sitede çalışır (tek ya da çok birimli):  node e2e-tema.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8240/';
const OUT = process.argv[3] || '.';
const errors = [];
const step = (s) => console.log('✓', s);
const fail = (s) => { errors.push(s); console.log('✗', s); };
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] });
/** colorScheme: cihazın sistem teması; ls: cihazda önceden kayıtlı değerler */
async function ctx(tag, { dark = false, ls = {} } = {}) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: dark ? 'dark' : 'light' });
  await c.addInitScript((kv) => { try { localStorage.setItem('nm-tour', 'done'); for (const k of Object.keys(kv)) localStorage.setItem(k, kv[k]); } catch (e) { /* */ } }, ls);
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(`[${tag}] console: ${m.text()}`); });
  return { c, p };
}
async function login(p, email, pw) {
  await p.goto(BASE);
  await p.locator('[data-form=login]').waitFor();
  await p.fill('[data-form=login] [name=email]', email);
  await p.fill('[data-form=login] [name=password]', pw);
  await p.click('[data-form=login] button[type=submit]');
  await p.waitForFunction(() => typeof S !== 'undefined' && S.me);
  if (await p.evaluate(() => !!S.me.must_change)) { await p.evaluate(() => api('me.password', { password: 'TemaSifre1234' })); await p.reload(); await p.waitForFunction(() => typeof S !== 'undefined' && S.me && !S.me.must_change); }
  await p.locator('#view').waitFor();
}
const call = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y), [a, d]);
const theme = (p) => p.evaluate(() => document.documentElement.getAttribute('data-theme'));
const visible = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && e.offsetParent !== null && getComputedStyle(e).display !== 'none'; }, sel);

let A = null; let layoutBefore = null;
try {
  A = await ctx('ayse');
  await login(A.p, 'ayse@test.com', 'Sifre1234');
  layoutBefore = await call(A.p, 'ui.layout.get');
  const stamp = Date.now() % 100000;
  const mk = async (n) => (await call(A.p, 'admin.user.save', { name: `Tema Deneme ${n} ${stamp}`, email: `tema${n}-${stamp}@test.com`, role: 'member', status: 'active', password: 'GeciciSifre123' })).id;
  await mk(1); await mk(2);

  // ---- 1) Hiç seçmemiş kişi: sistemi koyu olsa da açık tema ----
  const T1 = await ctx('tema1', { dark: true });
  await T1.p.goto(BASE);
  await T1.p.locator('[data-form=login]').waitFor();
  if (await theme(T1.p) !== 'light') fail('giriş ekranı varsayılan açık temada değil: ' + await theme(T1.p));
  await login(T1.p, `tema1-${stamp}@test.com`, 'GeciciSifre123');
  if (await theme(T1.p) !== 'light') fail('hiç seçim yapmamış kişi açık temada değil');
  // Gece / gündüz düğmesi telefonda profilin yanında
  if (!(await visible(T1.p, '#themeBtn'))) fail('tema düğmesi telefonda görünmüyor');
  const near = await T1.p.evaluate(() => { const b = document.querySelector('#themeBtn'); return !!b && b.nextElementSibling && b.nextElementSibling.id === 'topMe'; });
  if (!near) fail('tema düğmesi profilin yanında değil');
  const w = await T1.p.evaluate(() => document.documentElement.scrollWidth);
  if (w > 390) fail(`üst çubuk telefonda taşıyor: ${w}px`);
  await T1.p.screenshot({ path: path.join(OUT, 'tema-acik.png') });
  if (await T1.p.locator('#themeTip').count()) fail('açık temada tema bilgisi gösterildi');
  step('varsayılan: sistemi koyu olan telefonda bile açık tema; gece / gündüz düğmesi telefonda profilin yanında, taşma yok');

  // ---- 2) Düğmeyle koyu tema: hesaba kaydolur, başka cihazda koyu açılır; düğmeyi kendisi kullanan kişiye bilgi gösterilmez ----
  await T1.p.click('#themeBtn');
  if (await theme(T1.p) !== 'dark') fail('düğmeyle koyu temaya geçilmedi');
  await T1.p.waitForTimeout(900); // tercih kaydı (gecikmeli)
  const T1b = await ctx('tema1-ikinci-cihaz');
  await login(T1b.p, `tema1-${stamp}@test.com`, 'TemaSifre1234');
  if (await theme(T1b.p) !== 'dark') fail('koyu tema seçimi ikinci cihaza gelmedi');
  await T1b.p.waitForTimeout(2200);
  if (await T1b.p.locator('#themeTip').count()) fail('temayı düğmeyle kendisi değiştiren kişiye “buradan değiştirebilirsiniz” bilgisi gösterildi');
  step('koyu tema hesaba kaydoldu, ikinci cihazda koyu açıldı; düğmeyi kendisi kullandığı için bilgi gösterilmedi');

  // ---- 2b) Koyu temada açılan (düğmeyi kullanmamış) kişiye bilgi bir kez; hesapta hatırlanır, başka cihazda yeniden çıkmaz (4.66.10) ----
  await mk(3);
  const T3 = await ctx('tema3');
  await login(T3.p, `tema3-${stamp}@test.com`, 'GeciciSifre123');
  await call(T3.p, 'me.prefs.save', { kind: 'ui', value: { theme: 'dark' } }); // eski sürümde / başka yerden seçilmiş koyu tema
  const T3b = await ctx('tema3-ikinci-cihaz');
  await login(T3b.p, `tema3-${stamp}@test.com`, 'TemaSifre1234');
  if (await theme(T3b.p) !== 'dark') fail('hesaptaki koyu tema ikinci cihazda açılmadı');
  await T3b.p.locator('#themeTip').waitFor({ timeout: 6000 }).catch(() => fail('koyu temada “buradan değiştirebilirsiniz” bilgisi çıkmadı'));
  if (!/Koyu temadasınız/.test(await T3b.p.locator('#themeTip').innerText().catch(() => ''))) fail('tema bilgisi metni');
  await T3b.p.screenshot({ path: path.join(OUT, 'tema-koyu-bilgi.png') });
  await T3b.p.reload(); await T3b.p.locator('#view').waitFor(); await T3b.p.waitForTimeout(1800);
  if (await T3b.p.locator('#themeTip').count()) fail('tema bilgisi ikinci kez gösterildi');
  if (await theme(T3b.p) !== 'dark') fail('bilgi gösterilince kişinin koyu seçimi değişti');
  const T3c = await ctx('tema3-ucuncu-cihaz');
  await login(T3c.p, `tema3-${stamp}@test.com`, 'TemaSifre1234');
  await T3c.p.waitForTimeout(2200);
  if (await T3c.p.locator('#themeTip').count()) fail('tema bilgisi başka cihazda (bellek boşken) yeniden çıktı');
  for (const x of [T3, T3b, T3c]) await x.c.close();
  step('koyu temada açılan kişiye “gündüz temasına buradan geçebilirsiniz” bilgisi bir kez çıktı; yenileyince ve üçüncü cihazda (bellek boşken) yeniden çıkmadı, seçim değişmedi');

  // ---- 3) Önceden seçim yapanlara dokunulmaz ----
  // a) Cihazda “koyu” kayıtlı (eski sürümden): koyu kalır
  const T2 = await ctx('tema2', { ls: { 'nm-theme': 'dark', 'nm-theme-tip': '1' } });
  await login(T2.p, `tema2-${stamp}@test.com`, 'GeciciSifre123');
  if (await theme(T2.p) !== 'dark') fail('cihazda koyu seçmiş kişi açık temaya çevrildi');
  // b) Hesabında “Otomatik” seçili: cihazın sistemini izler
  await call(T2.p, 'me.prefs.save', { kind: 'ui', value: { theme: 'auto' } });
  const T2b = await ctx('tema2-oto', { dark: true, ls: { 'nm-theme-tip': '1' } });
  await login(T2b.p, `tema2-${stamp}@test.com`, 'TemaSifre1234');
  if (await theme(T2b.p) !== 'dark') fail('“Otomatik” seçmiş kişi sistemin koyu temasını almadı');
  step('önceden seçenler: cihazda koyu kalan koyu, hesabında “Otomatik” olan sistem temasını izliyor');

  // ---- 4) Düğme, diğer üst çubuk düğmeleri gibi ana sayfa düzeninden kaldırılabilir ----
  const base = Object.assign({ preset: 'ozel', home: { hidden: [], shown: [], order: [], side_first: false }, lock: false, top_hide: [], bottom_hide: [], chips: null }, (layoutBefore && layoutBefore.base) || {});
  base.top_hide = [...new Set([...(base.top_hide || []), 'theme'])];
  await call(A.p, 'ui.layout.save', { base, publisher: (layoutBefore && layoutBefore.publisher) || null });
  await T1.p.reload(); await T1.p.locator('#view').waitFor();
  if (await visible(T1.p, '#themeBtn')) fail('düzende kaldırılan tema düğmesi hâlâ görünüyor');
  base.top_hide = base.top_hide.filter((x) => x !== 'theme');
  await call(A.p, 'ui.layout.save', { base, publisher: (layoutBefore && layoutBefore.publisher) || null });
  await T1.p.reload(); await T1.p.locator('#view').waitFor();
  if (!(await visible(T1.p, '#themeBtn'))) fail('düzende geri açılan tema düğmesi görünmüyor');
  step('tema düğmesi ana sayfa düzeninden kaldırılıp geri eklenebiliyor');
  for (const x of [T1, T1b, T2, T2b]) await x.c.close();
} catch (e) {
  fail('beklenmeyen hata: ' + (e && e.stack || e));
} finally {
  // Ana sayfa düzenini eski haline getir
  try { if (A) await call(A.p, 'ui.layout.save', { base: (layoutBefore && layoutBefore.base) || null, publisher: (layoutBefore && layoutBefore.publisher) || null }); } catch (e) { fail('düzen geri alınamadı: ' + e.message); }
}
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('TAMAM: tema testleri geçti');
