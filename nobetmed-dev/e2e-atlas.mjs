// Damar & Enjeksiyon (5.14.0) testi — uydurma verilerle. e2e.mjs SONRASI aynı sitede çalışır; modülü sunucuda genel düzeyde açar.
//   node e2e-atlas.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
import { createRequire } from 'node:module';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.argv[2] || 'http://localhost:8240/', OUT = process.argv[3] || '.', errors = [];
const SITE = process.argv[4];
const mod = (on) => execFileSync('php', ['-r', `define('NM_ROOT_X', 1); require '${path.join(SITE, 'inc/bootstrap.php').replace(/\\/g, '/')}'; m_q("DELETE FROM module_cfg WHERE module = 'atlas'"); if (${on}) m_q("INSERT INTO module_cfg (scope, sid, module, on_) VALUES ('g', 0, 'atlas', 1)");`]);
const step = (s) => console.log('✓', s), fail = (s) => { errors.push(s); console.log('✗', s); };
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP localhost 127.0.0.1', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
async function open(tag, mobile, dark) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
  await c.addInitScript((d) => { try { localStorage.setItem('nm-tour', 'done'); if (d) localStorage.setItem('nm-theme', 'dark'); } catch (e) { /* */ } }, dark);
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(`[${tag}] ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource/.test(m.text())) errors.push(`[${tag}] console: ${m.text().slice(0, 200)}`); });
  await p.goto(BASE);
  await p.fill('[data-form=login] [name=email]', 'ayse@test.com'); await p.fill('[data-form=login] [name=password]', 'Sifre1234');
  await p.click('[data-form=login] button[type=submit]'); await p.waitForFunction(() => typeof S !== 'undefined' && S.me);
  return p;
}
mod(0);
const M = await open('telefon', true, true);
// 0) Başlangıçta kapalı: düğme yok, sayfa açılmaz; sistem yöneticisi açınca gelir
await M.goto(BASE + '#/'); await M.waitForTimeout(800);
if (await M.evaluate(() => S.mods.atlas) !== false || await M.locator('[data-card=atlas] a').count()) fail('modül başlangıçta kapalı değil');
mod(1); await M.reload(); await M.waitForFunction(() => typeof S !== 'undefined' && S.me && S.mods.atlas);
// 1) Ana sayfa düğmesi: doğrudan sayfaya gider, yeri değiştirilebilir
await M.goto(BASE + '#/'); await M.locator('[data-card=atlas] a.de-home').waitFor();
const pos = await M.evaluate(() => homeItems().find((x) => x.id === 'atlas'));
if (!pos || !['hero', 'top', 'side'].includes(pos.place)) fail('düğme ana sayfa düzeninde yok');
await M.screenshot({ path: path.join(OUT, 'atlas-anasayfa.png') });
{ const Y = await open('duzen', false, false, 'ayse@test.com', 'Sifre1234'); await Y.evaluate(() => api('ui.layout.save', { base: { home: { hidden: [], order: [], place: { atlas: 'side' } }, chips_big: true } })); await Y.context().close(); }
await M.waitForTimeout(500); await M.reload(); await M.locator('#homeExtSide [data-card=atlas] a').click();
await M.waitForFunction(() => location.hash === '#/atlas' && typeof DE !== 'undefined' && !!DE.v, null, { timeout: 30000 });
step('ana sayfa düğmesi taşındı ve sayfayı açtı, 3B model yüklendi (CSP dahil)');
// 2) Açılış: Erişkin, Damar yolu
if (await M.locator('.de-age.on b').innerText() !== 'Erişkin') fail('açılış yaşı Erişkin değil');
// 3) Bütün seçim bileşimleri: bölge var, değerler dolu, aynı anahtar bir kez, güvenlik kuralları
const bad = await M.evaluate(() => {
  const out = [], bad = (s) => out.push(s);
  for (const [m] of DE_MODES) for (const a of DE_AGES) for (const [b] of DE_BUILDS) for (const [u] of DE_USES[m]) {
    const R = deRows({ mode: m, age: a.k, build: b, use: { [m]: u } }), t = [m, a.k, b, u].join('/'), st = Object.fromEntries(R.map((r) => [r.k, r.st]));
    if (!R.length && !(m === 'sc' && u === 'sivi' && !['ye', 'ya'].includes(a.k))) bad(t + ' boş');
    if (new Set(R.map((r) => r.k)).size !== R.length) bad(t + ' yinelenen');
    if (R.length > 11) bad(t + ' çok bölge');
    for (const r of R) { if (!DE_SITES[r.k] || DE_SITES[r.k].m !== m || !(r.st in DE_ST)) bad(t + ' bölge ' + r.k); if (r.box.some((x) => !x[1] || /undefined|null|NaN/.test(x[1]))) bad(t + ' değer ' + r.k); }
    const young = ['yd', 'be'].includes(a.k);
    if (m === 'im') { if (st.dg !== 0) bad(t + ' dorsogluteal'); if (young && Object.keys(st).some((k) => !['vl', 'dg'].includes(k))) bad(t + ' bebekte yalnız uyluk'); if (R[0].st !== 1) bad(t + ' önerilen yok'); }
    if (m === 'iv' && u === 'bob' && ['sef', 'baz', 'mav', 'mcv', 'sefu', 'bazu'].some((k) => k in st && st[k] !== 0)) bad(t + ' böbrekte korunmayan ven');
    if (m === 'iv' && u === 'vez' && ['mcv', 'dvn', 'fa', 'gsv', 'tmp'].some((k) => k in st && st[k] !== 0)) bad(t + ' vezikan');
    if (m === 'iv' && u === 'vez' && Object.values(st).includes(1)) bad(t + ' vezikanda önerilen çevresel ven');
    if (m === 'iv' && 'tmp' in st && !young) bad(t + ' saçlı deri');
  }
  return out;
});
if (bad.length) fail('kural: ' + bad.slice(0, 8).join(' | ')); else step('bütün yaş / yapı / amaç bileşimleri tutarlı');
// 4) Dokunarak kullanım, çocukta modelin erişkin olduğu yazar, bakılan bölge ayrılır, işaretler deride, yatay taşma yok
await M.locator('[data-act=de-mode][data-v=im]').click(); await M.locator('[data-act=de-age][data-v=be]').click();
if (!/Uyluk/.test(await M.locator('.de-card h2').innerText())) fail('bebek IM: uyluk değil');
if (!/25 mm/.test(await M.locator('.de-nums').innerText())) fail('bebek IM iğne boyu');
if (!/model erişkin/.test(await M.locator('#deModel').innerText())) fail('çocukta modelin erişkin olduğu yazmıyor');
if (await M.locator('.de-mk[data-k=vl] i').isHidden()) fail('uyluk işareti görünmüyor');
await M.locator('.de-it', { hasText: 'Dorsogluteal' }).click(); if (!/Kaçının/.test(await M.locator('.de-badge').innerText())) fail('dorsogluteal işareti');
await M.locator('[data-act=de-layers]').click(); await M.locator('[data-change=de-layer][data-k=skin]').uncheck(); await M.locator('[data-act=de-layers]').click();
await M.locator('[data-act=de-turn]').click(); await M.locator('[data-act=de-full]').click();
{ // 5.16.1: seçili sekmenin yazısı zeminle aynı renk olmasın
  await M.waitForTimeout(400);
  const c = await M.evaluate(() => { const x = getComputedStyle(document.querySelector('.de-modes button.on')); return [x.color, x.backgroundColor]; });
  if (c[0] === c[1] || c[1] === 'rgb(255, 255, 255)') fail('seçili sekme okunmuyor: ' + c.join(' / ')); else step('seçili sekme okunaklı');
}
for (const m of ['iv', 'im', 'sc']) { await M.locator(`[data-act=de-mode][data-v=${m}]`).click(); const w = await M.evaluate(() => document.documentElement.scrollWidth); if (w > 390) fail(`${m}: yatay taşma ${w}`); }
await M.waitForTimeout(600); await M.screenshot({ path: path.join(OUT, 'atlas-telefon.png'), fullPage: true });
// 5) Sayfadan çıkınca 3B bellek bırakılır; yeniden açılınca yine Erişkin
await M.locator('[data-act=de-age][data-v=yd]').click(); await M.goto(BASE + '#/'); await M.waitForTimeout(700);
await M.goto(BASE + '#/klinik/atlas'); await M.waitForFunction(() => location.hash === '#/atlas'); await M.waitForFunction(() => DE.v && document.querySelector('.de-age.on'));
if (await M.locator('.de-age.on b').innerText() !== 'Erişkin') fail('önceki hastanın yaşı yeni açılışta kaldı');
step('telefon, koyu tema');
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('\nTAMAM');
