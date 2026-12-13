// Birim durumu kartının ana sayfadaki yeri ve bildirirken durum seçimi (5.9.8) — uydurma verilerle.
//   node e2e-sorun-yer.mjs http://127.0.0.1:8241/ <çıktı klasörü>
// - Varsayılan: kart üst alanda, kısayolların ÜSTÜNDE; panoda Arıza / Eksik / Temin / Sorun / Arşiv sayaçları (sıfırken de)
// - Bildir: Temin bekliyor sekmesinden açınca Eksik malzeme + Temin bekliyor hazır; “Çözüldü (arşive)” doğrudan arşive gider
// - Ana sayfam: oklarla bölüm değiştirme (üst alan → üst kartlar → geri), sürükleyerek yan kartlara taşıma; ana sayfa buna uyar
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:8241/';
const OUT = process.argv[3] || '.';
const errors = [];
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const step = (s) => console.log('✓', s);
const fail = (s) => { errors.push(s); console.log('✗', s); };
async function ctx(tag, mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`));
  return { c, p };
}
async function login(p, email, pw) {
  await p.goto(BASE);
  await p.fill('[data-form=login] [name=email]', email);
  await p.fill('[data-form=login] [name=password]', pw);
  await p.click('[data-form=login] button[type=submit]');
  await p.waitForFunction(() => typeof S !== 'undefined' && S.me, null, { timeout: 15000 });
}
const apiCall = (p, action, data = {}) => p.evaluate(([a, d]) => api(a, d), [action, data]);
const where = (p) => p.evaluate(() => {
  const c = document.querySelector('.home-ext-sorun'); if (!c) return 'yok';
  const ch = document.querySelector('[data-home=chips]');
  if (c.closest('#homeExtHeroA')) return ch && (c.compareDocumentPosition(ch) & Node.DOCUMENT_POSITION_FOLLOWING) ? 'kisayol-ustu' : 'hero-a?';
  if (c.closest('#homeExtHeroB')) return 'kisayol-alti';
  if (c.closest('#homeExtTop')) return 'ust-kartlar';
  if (c.closest('#homeSide')) return 'yan';
  return 'baska';
});
const homeAt = async (p) => { if (await p.evaluate(() => location.hash === '#/' || location.hash === '')) await p.reload(); else await p.goto(BASE + '#/'); await p.locator('.home-ext-sorun .is-board').waitFor({ timeout: 10000 }); return where(p); };

try {
  const M = await ctx('elif'); await login(M.p, 'elif@test.com', 'YeniSifre99');
  let w = await homeAt(M.p);
  if (w !== 'kisayol-ustu') fail('varsayılan yer kısayolların üstü değil: ' + w);
  const chips = await M.p.locator('.home-ext-sorun .is-chip span').allInnerTexts();
  if (chips.join('|') !== 'Arızada|Eksik malzeme|Temin bekliyor|Sorun|Arşiv') fail('pano sayaçları: ' + chips.join('|'));
  await M.p.screenshot({ path: path.join(OUT, 'sorun-yer-masaustu.png') });
  step('varsayılan: Birim durumu kısayolların üstünde; 5 sayaç (Arşiv dahil) sıfırken de görünüyor');

  // Bildir: Temin bekliyor sekmesinden
  await M.p.goto(BASE + '#/sorun/temin');
  await M.p.click('.page-head [data-act=is-new]');
  await M.p.locator('#isSts').waitFor();
  const pre = await M.p.evaluate(() => [document.querySelector('[data-form=is-save] [name=kind]:checked').value, document.querySelector('[data-form=is-save] [name=status]:checked').value]);
  if (pre.join() !== 'malzeme,wait') fail('Temin sekmesinden ön seçim: ' + pre);
  const labels = await M.p.locator('#isSts .is-sp span').allInnerTexts();
  if (!/Temin bekliyor/.test(labels.join('|')) || !/Temin edildi/.test(labels.join('|'))) fail('durum seçenekleri: ' + labels.join('|'));
  await M.p.click('[data-form=is-save] .is-kd:has(input[value=ariza])');
  const l2 = await M.p.locator('#isSts .is-sp span').allInnerTexts();
  if (!/Serviste/.test(l2.join('|'))) fail('tür değişince durum adları değişmedi: ' + l2.join('|'));
  await M.p.click('[data-form=is-save] .is-kd:has(input[value=malzeme])');
  await M.p.fill('[data-form=is-save] [name=title]', 'Eldiven (M) bitti');
  await M.p.click('.modal button[type=submit]');
  await M.p.locator('.is-tab.is-t-temin em', { hasText: '1' }).waitFor({ timeout: 10000 });
  step('Temin bekliyor sekmesinden Bildir: Eksik malzeme + Temin bekliyor hazır geldi; tür değişince durum adları değişti; kayıt Temin bekliyor’da');

  // Doğrudan arşive
  await M.p.click('.page-head [data-act=is-new]');
  await M.p.locator('#isSts').waitFor();
  await M.p.click('[data-form=is-save] .is-kd:has(input[value=ariza])');
  await M.p.click('#isSts .is-sp:has(input[value=done])');
  await M.p.fill('[data-form=is-save] [name=title]', 'Aspiratör hortumu değişti');
  await M.p.click('.modal button[type=submit]');
  await M.p.waitForFunction(() => [...document.querySelectorAll('.toast')].some((t) => /arşive/.test(t.textContent)), null, { timeout: 8000 });
  const arch = await apiCall(M.p, 'issue.list', { view: 'done' });
  const a1 = arch.items.find((x) => x.title === 'Aspiratör hortumu değişti');
  if (!a1 || a1.status !== 'done' || !a1.closed_name) fail('doğrudan arşiv kaydı: ' + JSON.stringify(a1));
  w = await homeAt(M.p);
  const arc = await M.p.locator('.home-ext-sorun .is-chip.is-t-done b').innerText();
  if (+arc < 1) fail('panoda Arşiv sayısı: ' + arc);
  step('“Çözüldü (arşive)” ile kayıt doğrudan arşive gitti; panodaki Arşiv sayacı arttı');

  // Panoda yer ve notuyla en çok 3 bildirim (varsayılan); yönetici sayıyı değiştirir
  for (const [t, pl, n] of [['Monitör kablosu kopuk', 'Yatak 5', 'Ekran gidip geliyor'], ['Serum askısı kırık', 'Yatak 7', 'Tekerleği dönmüyor'], ['Oksijen manometresi', 'Yatak 2', 'İbre oynamıyor']]) {
    await apiCall(M.p, 'issue.add', { kind: 'ariza', title: t, place: pl, note: n });
  }
  await homeAt(M.p);
  const rows = M.p.locator('.home-ext-sorun .is-top');
  if (await rows.count() !== 3) fail('panoda bildirim sayısı (varsayılan 3): ' + await rows.count());
  const r0 = await rows.first().innerText();
  if (!/Yatak \d/.test(r0) || !/(Ekran gidip geliyor|Tekerleği dönmüyor|İbre oynamıyor)/.test(r0)) fail('panoda yer / not görünmüyor: ' + r0.replace(/\s+/g, ' '));
  if (!(await M.p.locator('.home-ext-sorun .is-morel').count())) fail('“bildirim daha” bağlantısı yok');
  if (await M.p.locator('.home-ext-sorun .is-cfgb').count()) fail('üyede pano ayar düğmesi görünüyor');
  if ((await M.p.evaluate(() => api('issue.cfg', { new: 'staff', close: true, home: 5 }).then(() => 'kabul', (e) => e.message))) === 'kabul') fail('üye ayarı değiştirdi');
  await M.p.screenshot({ path: path.join(OUT, 'sorun-yer-pano3.png') });
  const A = await ctx('ayse'); await login(A.p, 'ayse@test.com', 'Sifre1234');
  await homeAt(A.p);
  await A.p.click('.home-ext-sorun .is-cfgb');
  await A.p.locator('[data-form=is-cfg] [name=home]').waitFor();
  if (await A.p.locator('[data-form=is-cfg] [name=home]').inputValue() !== '3') fail('ayarda varsayılan 3 değil');
  await A.p.selectOption('[data-form=is-cfg] [name=home]', '5');
  await A.p.click('#isCfgF ~ * button[type=submit], .modal button[form=isCfgF]');
  await A.p.waitForFunction(() => document.querySelectorAll('.home-ext-sorun .is-top').length === 4, null, { timeout: 8000 });
  await apiCall(A.p, 'issue.cfg', { new: 'staff', close: true, home: 0 });
  await A.p.reload(); await homeAt(A.p);
  if (await A.p.locator('.home-ext-sorun .is-top').count()) fail('0 seçilince panoda bildirim kaldı');
  await apiCall(A.p, 'issue.cfg', { new: 'staff', close: true, home: 3 });
  await A.c.close();
  step('panoda en acil 3 bildirim yeri (yatak) ve notuyla; yönetici panodaki düğmeden 5 yaptı (4 açık göründü), 0 = yalnız sayaçlar; üye değiştiremiyor');

  // Ana sayfam: oklarla bölüm değiştirme
  await M.p.goto(BASE + '#/profil/gorunum');
  const down = () => M.p.click('#homeLayoutCard .hl-item[data-id=sorun] [data-act=hl-move][data-d="1"]');
  const up = () => M.p.click('#homeLayoutCard .hl-item[data-id=sorun] [data-act=hl-move][data-d="-1"]');
  const grp = () => M.p.evaluate(() => { const x = document.querySelector('#homeLayoutCard .hl-item[data-id=sorun]'); return x && x.closest('.hl-list').dataset.g; });
  await M.p.locator('#homeLayoutCard .hl-item[data-id=sorun]').waitFor();
  if (await grp() !== 'hero') fail('editörde varsayılan bölüm: ' + await grp());
  await down(); // kısayolların altına
  await M.p.waitForTimeout(300);
  if (await homeAt(M.p) !== 'kisayol-alti') fail('aşağı ok: kısayolların altına geçmedi');
  await M.p.goto(BASE + '#/profil/gorunum'); await M.p.locator('#homeLayoutCard .hl-item[data-id=sorun]').waitFor();
  let g = await grp();
  for (let k = 0; k < 4 && g === 'hero'; k++) { await down(); await M.p.waitForTimeout(250); g = await grp(); }
  if (g !== 'top') fail('aşağı ok bölüm değiştirmedi: ' + g);
  if (await homeAt(M.p) !== 'ust-kartlar') fail('ana sayfa üst kartlara uymadı');
  await M.p.goto(BASE + '#/profil/gorunum'); await M.p.locator('#homeLayoutCard .hl-item[data-id=sorun]').waitFor();
  await up(); await M.p.waitForTimeout(300);
  if (await grp() !== 'hero') fail('yukarı ok üst alana geri taşımadı: ' + await grp());
  step('oklarla: kısayolların altı → üst kartlar → yeniden üst alan; ana sayfa her seferinde uydu');

  // Sürükleyerek yan kartlara
  const grip = M.p.locator('#homeLayoutCard .hl-item[data-id=sorun] .hl-grip');
  const target = M.p.locator('#homeLayoutCard .hl-list[data-g=side] .hl-item').last();
  const gb = await grip.boundingBox(); const tb = await target.boundingBox();
  await M.p.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2);
  await M.p.mouse.down();
  for (let k = 1; k <= 12; k++) await M.p.mouse.move(gb.x + gb.width / 2, gb.y + (tb.y + tb.height - 4 - gb.y) * (k / 12), { steps: 2 });
  await M.p.mouse.up();
  await M.p.waitForTimeout(400);
  if (await grp() !== 'side') fail('sürükleme yan kartlara taşımadı: ' + await grp());
  const saved = await M.p.evaluate(() => S.my_prefs.ui.home.place);
  if (!saved || saved.sorun !== 'side') fail('bölüm kaydedilmedi: ' + JSON.stringify(saved));
  if (await homeAt(M.p) !== 'yan') fail('ana sayfa yan kartlara uymadı');
  await M.p.reload(); await M.p.waitForFunction(() => S.me);
  if (await homeAt(M.p) !== 'yan') fail('yenileyince yer kayboldu');
  step('sürükleyerek yan kartlara taşındı; kaydedildi, yenileyince de yerinde');

  // Telefon: varsayılan düzene dönünce kısayolların üstü
  await M.p.goto(BASE + '#/profil/gorunum');
  await M.p.click('#homeLayoutCard [data-act=hl-reset]');
  await M.p.waitForTimeout(300);
  const T = await ctx('elif-tel', true); await login(T.p, 'elif@test.com', 'YeniSifre99');
  if (await homeAt(T.p) !== 'kisayol-ustu') fail('telefonda varsayılan yer: ' + await where(T.p));
  const ov = await T.p.evaluate(() => { const b = document.querySelector('.home-ext-sorun .is-chips'); return b.scrollWidth - b.clientWidth; });
  if (ov > 1) fail('telefonda sayaçlar taşıyor: ' + ov);
  await T.p.screenshot({ path: path.join(OUT, 'sorun-yer-telefon.png') });
  step('telefonda kısayolların üstünde; 5 sayaç taşmadan sığıyor');
} catch (e) {
  fail('hata: ' + (e && e.message ? e.message.split('\n')[0] : e));
}
await browser.close();
console.log(errors.length ? `\n${errors.length} sorun:\n` + errors.join('\n') : '\nTÜM ADIMLAR GEÇTİ');
process.exit(errors.length ? 1 : 0);
