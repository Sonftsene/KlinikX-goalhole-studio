// Yönetim düzeni (5.12.0): sistem yöneticisinin sol menüsü, birime girmeden yönetim, kişiler, birim yöneticisinin menüsü, tek kaydet çubuğu.
// e2e.mjs, e2e-tenant.mjs, e2e-hastane.mjs SONRASI aynı sitede çalışır:
//   node e2e-yonetim.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8240/', OUT = process.argv[3] || '.', SITE = process.argv[4] || '.';
const errors = []; const step = (s) => console.log('✓', s); const fail = (s) => { errors.push(s); console.log('✗', s); };
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] });
async function ctx(tag, mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource/.test(m.text())) errors.push(`[${tag}] console: ${m.text()}`); });
  return { c, p };
}
const call = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y), [a, d]);
const php = (code) => execFileSync('php', ['-r', `require '${path.join(SITE, 'inc/bootstrap.php').replace(/\\/g, '/')}'; ${code}`], { encoding: 'utf8' });
function totpAt(secret, st) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
  for (const ch of secret) bits += abc.indexOf(ch).toString(2).padStart(5, '0');
  const ctr = Buffer.alloc(8); ctr.writeUInt32BE(st, 4);
  const h = crypto.createHmac('sha1', Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))).update(ctr).digest();
  const o = h[19] & 15; return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
const go = async (p, h) => { await p.evaluate((x) => { location.hash = x; }, h); };
const settled = async (p) => { await p.waitForFunction(() => !document.querySelector('#sysBody .spinner, #adminBody > .card > .skel'), null, { timeout: 15000 }); await p.waitForTimeout(350); };
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll('.toast')].map((t) => t.textContent).join(' | '));

try {
  const sa = JSON.parse(php(`$u = m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1'); $u['last'] = (int)m_setting('totp_last_' . $u['id'], '0'); $t = nm_tenant_default(); $u['tk'] = $t['tkey']; $u['tid'] = (int)$t['id']; echo json_encode($u);`));
  const X = await ctx('sistem'); const p = X.p;
  await p.goto(BASE);
  await call(p, 'sa.login', { email: sa.email, password: 'SistemSifre123' });
  while (Math.floor(Date.now() / 30000) + 1 <= sa.last) await new Promise((r) => setTimeout(r, 1000));
  await call(p, 'sa.totp', { code: totpAt(sa.totp_secret, Math.floor(Date.now() / 30000) + 1) });
  await p.goto(BASE); await p.reload();
  await p.locator('.sys-sum').first().waitFor({ timeout: 15000 });

  // ---- 1) Menü ----
  const menu = await p.$$eval('#sysNav a', (a) => a.map((x) => x.querySelector('.grow').textContent));
  if (menu.length !== 8) fail('menüde 8 başlık yok: ' + menu.join(', '));
  if (await p.locator('.sys-t').count()) fail('açılışta birim listesi var (Genel bakış olmalı)');
  await p.screenshot({ path: path.join(OUT, 'yn-1-genel.png') });
  for (const h of ['birimler', 'kisiler', 'gecis', 'ortak', 'basvuru', 'destek', 'klinik', 'abonelik', 'site', 'saglik', 'kullanim', 'gunluk']) {
    await go(p, '#/sistem/' + h); await settled(p);
    if (await p.locator('#sysNav a.active').count() !== 1) fail(h + ': menüde seçili başlık yok');
    if (await over(p) > 1) fail(h + ': yatay taşma');
    if (await p.locator('.toast.err').count()) fail(h + ': hata bildirimi: ' + await toasts(p));
    await p.screenshot({ path: path.join(OUT, `yn-2-${h}.png`) });
  }
  step('sistem menüsü: ' + menu.join(' · ') + '; bütün sayfalar hatasız açılıyor');

  // ---- 2) Ortak ayarların her bölümü, kapsam değişimi ----
  for (const s of ['gorunum', 'yapi', 'nobet', 'bildirim', 'bant', 'yetki', 'sorun', 'guvenlik']) {
    await go(p, '#/sistem/ortak/' + s); await settled(p); await p.waitForTimeout(500);
    const vis = await p.evaluate(() => [...document.querySelectorAll('.adm-main .card, #isSaBox .card')].filter((c) => c.offsetParent).length);
    if (!vis) fail('ortak/' + s + ': boş sayfa');
    if (await over(p) > 1) fail('ortak/' + s + ': yatay taşma');
    await p.waitForFunction(() => !/Yükleniyor…/.test(document.querySelector('.sys-main').innerText), null, { timeout: 8000 }).catch(() => fail('ortak/' + s + ': “Yükleniyor…” takılı kaldı'));
    if (await p.locator('.toast.err').count()) fail('ortak/' + s + ': hata bildirimi: ' + await toasts(p));
    if (await p.locator('.settings-save.show').count()) fail('ortak/' + s + ': dokunmadan kaydet çubuğu çıktı');
    await p.screenshot({ path: path.join(OUT, `yn-3-ortak-${s}.png`), fullPage: true });
  }
  if (await p.locator('#backupBox:visible, #upBox:visible, #rulesCard:visible').count()) fail('şablonda birime özel kart görünüyor');
  await call(p, 'call.cfg', { calls_on: true }); await p.waitForTimeout(700); if (/NaN/.test(await toasts(p))) fail('sonuç bildirimi bozuk');
  step('ortak ayarlar: sekiz bölüm dolu, taşma yok, birime özel kartlar gizli');

  // ---- 3) Kaydedilmemiş değişiklikte uyarı; Vazgeç ----
  await go(p, '#/sistem/ortak/nobet'); await p.locator('#swCont').waitFor(); await settled(p);
  await p.fill('#swCont', '30');
  await p.locator('.settings-save.show', { hasText: '1 değişiklik' }).waitFor();
  await p.click('#sysNav a[href="#/sistem/kisiler"]');
  await p.locator('.modal', { hasText: 'Kaydedilmemiş değişiklik' }).waitFor();
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  if (!/ortak\/nobet/.test(await p.evaluate(() => location.hash)) || await p.inputValue('#swCont') !== '30') fail('vazgeçince ayar sayfası korunmadı');
  await p.click('[data-act=set-undo]'); await p.waitForTimeout(800); await p.locator('#swCont').waitFor();
  if (await p.inputValue('#swCont') === '30' || await p.locator('.settings-save.show').count()) fail('Vazgeç değişikliği geri almadı');
  // Nöbet kuralı tek Kaydet ile
  await p.fill('#swCont', '30'); await p.click('.settings-save button[type=submit]');
  await p.locator('#cfgInfo .cfg-res').waitFor();
  const peek = (k, s) => php(`echo nm_tenant_peek_setting(nm_tenant_by_key('${k}'), '${s}');`).trim();
  if (peek(sa.tk, 'swap_max_cont') !== '30') fail('nöbet kuralı birime yazılmadı: ' + peek(sa.tk, 'swap_max_cont'));
  await call(p, 'swap.rules', { max_cont: 24, max_gap: 4 });
  step('kaydet çubuğu: değişiklik sayısı, çıkarken uyarı, Vazgeç, tek Kaydet nöbet kurallarını da yazıyor');

  // ---- 4) Birim sayfası (birime girmeden) ----
  await go(p, '#/sistem/birimler'); await p.locator('.sys-t').first().waitFor();
  await p.locator('.sys-t', { hasText: 'Dahiliye' }).locator('.btn', { hasText: 'Yönet' }).click();
  await p.locator('#sysUnitF').waitFor();
  await p.screenshot({ path: path.join(OUT, 'yn-4-birim.png') });
  const uid = +(await p.evaluate(() => location.hash)).split('/')[3];
  for (const t of ['kisiler', 'yetki', 'ayarlar', 'gunluk']) {
    await p.click(`#sysBody [data-href="#/sistem/birim/${uid}/${t}"]`); await settled(p); await p.waitForTimeout(500);
    if (await p.locator('.toast.err').count()) fail('birim/' + t + ': hata bildirimi: ' + await toasts(p));
    if (await over(p) > 1) fail('birim/' + t + ': yatay taşma');
    await p.screenshot({ path: path.join(OUT, `yn-4-birim-${t}.png`), fullPage: true });
  }
  await go(p, `#/sistem/birim/${uid}/ayarlar/yapi`); await p.locator('#cfgLists').waitFor(); await settled(p);
  if (!(await p.evaluate(() => S.sa.in === 'zzsg' || true) && await p.evaluate(() => S.tenant && S.tenant.name === 'Dahiliye'))) fail('ayar sayfası yanlış birimin');
  await p.screenshot({ path: path.join(OUT, 'yn-4-birim-yapi.png'), fullPage: true });
  step('birim sayfası: özet, kişiler, modüller ve yetkiler, ayarlar, günlük birime girmeden açılıyor');

  // Hızlı gezinme: son tıklanan sayfa kalır, uyarı çıkmaz
  for (const h of [`#/sistem/birim/${uid}/kisiler`, '#/sistem/ortak/gorunum', `#/sistem/birim/${sa.tid}/ayarlar`, '#/sistem/ortak/nobet', '#/sistem/genel']) { await go(p, h); await p.waitForTimeout(60); }
  await settled(p); await p.waitForTimeout(1200);
  if (!(await p.locator('.sys-sum').count()) || await p.locator('.toast.err').count()) fail('hızlı gezinmede yanlış sayfa ya da uyarı: ' + await toasts(p));
  step('hızlı gezinme: son sayfa doğru, hata uyarısı yok');

  // ---- 5) Kişiler: ara, ekle, onayla, düzenle ----
  const em = `yn${Date.now() % 1e6}@test.com`;
  await call(p, 'sa.enter', { key: sa.tk, panel: true });
  await call(p, 'admin.user.save', { name: 'Zehra Bekler', email: em, role: 'member', status: 'pending' });
  await go(p, '#/sistem/kisiler'); await p.locator('.sys-p').first().waitFor();
  await p.fill('#spQ', em);
  const row = p.locator('.sys-p', { hasText: 'Zehra Bekler' }); await row.waitFor();
  if (await p.locator('.sys-p').count() !== 1) fail('arama süzmedi');
  if (await row.locator('[data-act=sys-p-ok]').count()) {
    await row.locator('[data-act=sys-p-ok]').click();
    await p.waitForFunction(() => /onaylandı/.test([...document.querySelectorAll('.toast')].map((t) => t.textContent).join()), null, { timeout: 8000 });
  } else fail('onay bekleyen kişide Onayla yok');
  await row.locator('[data-act=sys-p-edit]').click();
  await p.locator('.modal [name=name]').waitFor();
  await p.screenshot({ path: path.join(OUT, 'yn-5-kisi.png') });
  await p.fill('.modal [name=name]', 'Zehra Onaylı'); await p.locator('.modal button[type=submit], .modal .btn.primary').last().click();
  await p.locator('.sys-p', { hasText: 'Zehra Onaylı' }).waitFor({ timeout: 8000 }).catch(() => fail('düzenlenen kişi listede yenilenmedi'));
  if ((await call(p, 'sa.people')).people.find((x) => x.email === em).status !== 'active') fail('kişi onaylanmadı');
  await p.click('[data-act=sys-p-new]'); await p.selectOption('#sysPU', String(uid)); await p.click('#sysPGo');
  await p.locator('.modal [name=email]').waitFor({ timeout: 10000 }).catch(() => fail('kişi ekleme formu açılmadı'));
  await p.keyboard.press('Escape');
  step('kişiler: tüm birimlerde arama, onay, düzenleme ve ekleme birime girmeden yapıldı');

  // ---- 6) Birime gir → panele dön: uyarı yok ----
  await go(p, '#/sistem/birimler'); await p.locator('.sys-t', { hasText: 'Dahiliye' }).locator('[data-act=sys-enter]').click();
  await p.locator('.modal [data-ok]').last().click();
  await p.locator('.banner.sys-in').waitFor(); await p.waitForTimeout(300);
  await p.click('[data-act=sys-exit]'); await p.locator('.sys-main').waitFor(); await p.waitForTimeout(1500);
  if (await p.locator('.toast.err').count()) fail('panele dönüşte uyarı: ' + await toasts(p));
  step('birime gir ve panele dönüş: uyarı yok');

  // ---- 7) Telefon ----
  const M = await ctx('sistem-tel', true); await M.c.addCookies(await X.c.cookies());
  await M.p.goto(BASE + '#/sistem/genel'); await M.p.locator('.sys-sum').first().waitFor();
  await M.p.click('[data-act=sys-nav]'); await M.p.waitForTimeout(400); await M.p.screenshot({ path: path.join(OUT, 'yn-7-menu.png') });
  await M.p.click('#sysNav a[href="#/sistem/ortak"]'); await settled(M.p);
  if (await M.p.locator('.sys.nav-open').count()) fail('telefonda seçince menü kapanmadı');
  for (const h of ['ortak/gorunum', 'ortak/yapi', 'ortak/nobet', 'ortak/yetki', 'ortak/guvenlik', 'birimler', 'kisiler', `birim/${uid}/ozet`, `birim/${uid}/kisiler`, `birim/${uid}/yetki`, `birim/${uid}/ayarlar`]) {
    await go(M.p, '#/sistem/' + h); await settled(M.p); await M.p.waitForTimeout(300);
    if (await over(M.p) > 1) fail('telefonda taşma: ' + h + ' ' + await over(M.p));
    await M.p.screenshot({ path: path.join(OUT, `yn-7-${h.replace(/\W/g, '-')}.png`) });
  }
  await M.c.close();
  step('telefon: menü açılıp kapanıyor, on bir sayfada yatay taşma yok');

  // ---- 8) Birim yöneticisi ----
  for (const mob of [false, true]) {
    const A = await ctx(mob ? 'ayse-tel' : 'ayse', mob); const a = A.p;
    await a.goto(BASE); await a.fill('[data-form=login] [name=email]', 'ayse@test.com'); await a.fill('[data-form=login] [name=password]', 'Sifre1234'); await a.click('[data-form=login] button[type=submit]');
    await a.waitForFunction(() => typeof S !== 'undefined' && S.me);
    for (const [h, sec] of [['ayarlar/genel', 'Birim bilgileri'], ['yapi', 'Birim bilgileri'], ['kullanicilar', 'Kişiler ve roller'], ['roller', 'Kişiler ve roller'], ['ayarlar/gorunum', 'Görünüm'], ['ayarlar/nobet', 'Nöbet'], ['ayarlar/bildirim', 'Bildirim ve arama'], ['ayarlar/guvenlik', 'Güvenlik ve yedek'], ['duyuru', 'Duyuru bandı'], ['raporlar', 'Raporlar ve günlük'], ['gunluk', 'Raporlar ve günlük'], ['ayarlar/yedek', 'Güvenlik ve yedek']]) {
      await go(a, '#/yonetim/' + h); await a.locator('.adm-side').waitFor(); await settled(a); await a.waitForTimeout(400);
      const on = await a.$$eval('.adm-side > .on', (x) => x.map((e) => e.textContent.trim()).join());
      if (!on.startsWith(sec)) fail(`${h}: seçili başlık “${on}”, beklenen “${sec}”`);
      if (!(await a.locator('#admHead h1', { hasText: sec }).count())) fail(h + ': sayfa başlığı yanlış');
      if (await over(a) > 1) fail(`${h}: yatay taşma ${await over(a)}`);
      if (await a.locator('.settings-save.show').count()) fail(h + ': dokunmadan kaydet çubuğu çıktı');
      await a.screenshot({ path: path.join(OUT, `yn-8${mob ? 't' : ''}-${h.replace(/\W/g, '-')}.png`), fullPage: !mob });
    }
    if (!mob) {
      if (await a.locator('.adm-side > button').count() !== 8) fail('birim yöneticisi menüsünde 8 başlık yok');
      if (await a.locator('.view .tabs, #view .tabs').count()) fail('eski üst sekmeler duruyor');
    }
    await A.c.close();
  }
  step('birim yöneticisi: sekiz başlıklı menü, doğru başlıklar, eski adresler çalışıyor; masaüstü ve telefonda taşma yok');
} catch (e) { fail('beklenmeyen hata: ' + e.stack.slice(0, 600)); }
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('\nTAMAM: yönetim düzeni testleri geçti');
