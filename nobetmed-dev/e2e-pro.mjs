// PRO rozeti ve sistem yöneticisinin genel ayarları (4.66.0) — uydurma verilerle.
// e2e.mjs, e2e-features.mjs, e2e-tenant.mjs SONRASI aynı sitede (çok birimli) çalışır:
//   node e2e-pro.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
//  1) Ücretli aboneliği etkin olan kişi kendi ekranında profil köşesinde küçük PRO görür; başkası görmez; deneme / birimce ödenmiş PRO değildir.
//  2) Sistem yöneticisi: boyut, yerleşim, kendi görseli (SVG'de betik reddedilir), varsayılana dönüş.
//  3) “Tüm birimlerin ayarları”: logo (dosyasıyla) tüm birimlere uygulanır; sitenin adresi elle girilir, kendiliğinden değişmez.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8240/';
const OUT = process.argv[3] || '.';
const SITE = process.argv[4] || '.';
const errors = [];
const step = (s) => console.log('✓', s);
const fail = (s) => { errors.push(s); console.log('✗', s); };
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] });
async function ctx(tag, mobile = true) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); localStorage.setItem('nm-theme-tip', '1'); } catch (e) { /* */ } });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(`[${tag}] console: ${m.text()}`); });
  return { c, p };
}
const call = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y), [a, d]);
const err = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y).then(() => 'kabul', (e) => `${e.status}:${e.message}`), [a, d]);
const php = (code, tk) => execFileSync('php', ['-r', `require '${path.join(SITE, 'inc/bootstrap.php')}'; ${code}`], { encoding: 'utf8', env: { ...process.env, ...(tk ? { NM_TENANT: tk } : {}) } });
function totpAt(secret, st) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = ''; for (const ch of secret) bits += abc.indexOf(ch).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const ctr = Buffer.alloc(8); ctr.writeUInt32BE(st, 4);
  const h = crypto.createHmac('sha1', key).update(ctr).digest(); const o = h[19] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
async function login(p, email, pw, url = BASE) {
  await p.goto(url); await p.locator('[data-form=login]').waitFor();
  await p.fill('[data-form=login] [name=email]', email); await p.fill('[data-form=login] [name=password]', pw);
  await p.click('[data-form=login] button[type=submit]');
  await p.waitForFunction(() => typeof S !== 'undefined' && S.me); await p.locator('#view').waitFor();
}
const reload = async (p) => { await p.reload(); await p.waitForFunction(() => typeof S !== 'undefined' && S.me); await p.locator('#view').waitFor(); await p.waitForTimeout(300); };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAQCAYAAABQrvyxAAAAOElEQVR4nO3PMQ0AAAjAMESgkxv3IIJjIdmxv4vsms8FDXCABjhAAxygAQ7QAAdogAM0wAEacG0BaNHrTAQLf/IAAAAASUVORK5CYII=';

const def = JSON.parse(php(`$t = nm_tenant_default(); nm_tenant_use($t); $u = one("SELECT id FROM users WHERE email = 'elif@test.com'"); echo json_encode(['tk' => $t['tkey'], 'elif' => (int)$u['id']]);`));
const proKey = `${def.tk}#u${def.elif}`;
let SA = null;
try {
  // ---- 0) Elif'in kendi ücretli aboneliği etkin ----
  php(`require_once NM_ROOT . '/inc/billing.php'; bl_ensure(); bl_sub_put('${proKey}', ['status' => 'active', 'current_end' => date('Y-m-d H:i:s', time() + 30 * 86400), 'period' => 'm1'], 'test', 'PRO testi');`);
  const E = await ctx('elif');
  await login(E.p, 'elif@test.com', 'YeniSifre99');
  const ep = await E.p.evaluate(() => S.pro);
  if (!ep || ep.size !== 0.5 || JSON.stringify(ep.places) !== '["corner","profil"]' || ep.img) fail('varsayılan PRO ayarı: ' + JSON.stringify(ep));
  const cap = await E.p.locator('#topMe .pro-corner .pro-cap').boundingBox();
  if (!cap) fail('profil köşesinde PRO rozeti yok');
  else {
    if (cap.height > 13 || cap.height < 11) fail('varsayılan rozet küçük değil: ' + cap.height + 'px');
    if (cap.x + cap.width > 390) fail('rozet ekrandan taşıyor');
  }
  if (await E.p.locator('.pro-greet').count()) fail('varsayılanda selamlama yanında rozet var');
  await E.p.screenshot({ path: path.join(OUT, 'pro-varsayilan.png'), clip: { x: 0, y: 0, width: 390, height: 120 } });
  await E.p.goto(BASE + '#/profil'); await E.p.locator('.pro-prof').waitFor({ timeout: 6000 }).catch(() => fail('Hesabım’da “Pro üyesiniz” yok'));
  // Başkası görmez: kişi listesi / kişi kartı verisinde abonelik bilgisi yok
  const B = await ctx('burak');
  await login(B.p, 'burak@test.com', 'Sifre1234');
  if (await B.p.evaluate(() => !!S.pro) || await B.p.locator('.pro-corner').count()) fail('abone olmayan kişide PRO görünüyor');
  const ppl = JSON.stringify(await call(B.p, 'people.list'));
  if (/"pro"|pro-cap|abonelik/i.test(ppl)) fail('kişi listesinde abonelik bilgisi var');
  // Deneme PRO değildir
  php(`require_once NM_ROOT . '/inc/billing.php'; bl_sub_put('${proKey}', ['status' => 'trial', 'trial_ends' => date('Y-m-d H:i:s', time() + 5 * 86400)], 'test', 'deneme');`);
  await reload(E.p);
  if (await E.p.evaluate(() => !!S.pro)) fail('denemedeki kişi PRO gösterildi');
  php(`require_once NM_ROOT . '/inc/billing.php'; bl_sub_put('${proKey}', ['status' => 'active', 'current_end' => date('Y-m-d H:i:s', time() + 30 * 86400)], 'test', 'yeniden etkin');`);
  step('PRO: ücretli abonede profil köşesinde küçük (12 px) metalik kapsül, Hesabım’da “Pro üyesiniz”; başkası görmez, kişi listesinde yok, denemede yok');
  // Kişiye Pro verildi (sistem yöneticisi ücretsiz tanımı) → PRO
  php(`require_once NM_ROOT . '/inc/billing.php'; bl_sub_put('${proKey}', ['status' => 'comp'], 'test', 'kişiye pro');`);
  await reload(E.p);
  if (!(await E.p.evaluate(() => !!S.pro))) fail('kişiye verilen Pro rozeti göstermedi');
  // Birime Pro verildi → birimdeki herkes (yönetici dahil) kendi ekranında görür
  php(`require_once NM_ROOT . '/inc/billing.php'; bl_sub_put('${def.tk}', ['status' => 'comp'], 'test', 'birime pro');`);
  const A0 = await ctx('ayse-pro'); await login(A0.p, 'ayse@test.com', 'Sifre1234');
  await reload(B.p);
  if (!(await A0.p.evaluate(() => !!S.pro)) || !(await A0.p.locator('#topMe .pro-cap').count())) fail('birime Pro verilince birim yöneticisi rozeti görmedi');
  if (!(await B.p.evaluate(() => !!S.pro))) fail('birime Pro verilince üye rozeti görmedi');
  if (/"pro"|pro-cap/i.test(JSON.stringify(await call(B.p, 'people.list')))) fail('birim Pro iken kişi listesinde rozet bilgisi var');
  php(`require_once NM_ROOT . '/inc/billing.php'; bl_ensure(); m_q('DELETE FROM bl_subs WHERE tkey = ?', ['${def.tk}']);`);
  await reload(B.p);
  if (await B.p.evaluate(() => !!S.pro)) fail('birimin Pro’su kaldırılınca rozet kalkmadı');
  await A0.c.close();
  php(`require_once NM_ROOT . '/inc/billing.php'; bl_sub_put('${proKey}', ['status' => 'active', 'current_end' => date('Y-m-d H:i:s', time() + 30 * 86400)], 'test', 'yeniden ödemeli');`);
  await reload(E.p);
  step('kişiye Pro verilince ve birime Pro verilince (birim yöneticisi ve üye dahil) herkes kendi rozetini görüyor; kişi listesinde yok; birimin Pro’su kalkınca rozet kalktı');

  // ---- 1) Sistem yöneticisi ayarları ----
  const sa = JSON.parse(php(`$u = m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1'); $u['last'] = (int)m_setting('totp_last_' . $u['id'], '0'); echo json_encode($u);`));
  SA = await ctx('sistem', false);
  await SA.p.goto(BASE); await SA.p.waitForFunction(() => typeof S !== 'undefined' && S.csrf);
  await call(SA.p, 'sa.login', { email: sa.email, password: 'SistemSifre123' });
  while (Math.floor(Date.now() / 30000) + 1 <= sa.last) await new Promise((r) => setTimeout(r, 1000));
  await call(SA.p, 'sa.totp', { code: totpAt(sa.totp_secret, Math.floor(Date.now() / 30000) + 1) });
  await SA.p.goto(BASE + '#/sistem/abonelik'); await SA.p.reload();
  await SA.p.locator('#proSa').waitFor({ timeout: 10000 }).catch(() => fail('Abonelik sekmesinde PRO rozeti ayarı yok'));
  await SA.p.locator('#proSa').scrollIntoViewIfNeeded().catch(() => {});
  await SA.p.locator('#proSa').screenshot({ path: path.join(OUT, 'pro-sa-ayar.png') }).catch(() => {});
  await call(SA.p, 'sa.pro.save', { size: 0.8, places: ['corner', 'greet'] });
  await E.p.goto(BASE + '#/'); await reload(E.p);
  const cap2 = await E.p.locator('#topMe .pro-cap').boundingBox();
  if (!cap2 || cap2.height < 18) fail('boyut ayarı uygulanmadı: ' + (cap2 && cap2.height));
  if (!(await E.p.locator('.pro-greet .pro-cap').count())) fail('selamlama yanı yerleşimi uygulanmadı');
  await E.p.goto(BASE + '#/profil'); await E.p.waitForTimeout(500);
  if (await E.p.locator('.pro-prof').count()) fail('kaldırılan yerleşim (Hesabım) hâlâ görünüyor');
  // Kendi görseli
  const bad = await err(SA.p, 'sa.pro.save', { img: 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64') });
  if (!/^4/.test(bad)) fail('betikli SVG kabul edildi: ' + bad);
  await call(SA.p, 'sa.pro.save', { img: PNG });
  await E.p.goto(BASE + '#/'); await reload(E.p);
  const src = await E.p.locator('#topMe .pro-img').getAttribute('src').catch(() => null);
  if (!src) fail('yüklenen görsel kullanılmadı');
  else {
    const st = await E.p.evaluate(async (u) => { const r = await fetch(u); return [r.status, r.headers.get('content-type')]; }, src);
    if (st[0] !== 200 || st[1] !== 'image/png') fail('rozet görseli sunulmadı: ' + st);
  }
  // Varsayılana dönüş
  await call(SA.p, 'sa.pro.save', { reset: true });
  await reload(E.p);
  const back = await E.p.evaluate(() => S.pro);
  if (!back || back.img || back.size !== 0.5 || !(await E.p.locator('#topMe .pro-cap').count())) fail('varsayılana dönmedi: ' + JSON.stringify(back));
  step('sistem yöneticisi: boyut ve yerleşim değişti, kendi görseli yüklendi (betikli SVG reddedildi), “varsayılana döndür” kapsülü geri getirdi');

  // ---- 2) Logo tüm birimlere; sitenin adresi ----
  await call(SA.p, 'sa.enter', { key: 'zzsg' });
  await call(SA.p, 'brand.save', { logo: PNG });
  const ap = await call(SA.p, 'sa.cfg.apply', { apply: ['marka'] });
  if (!ap.units) fail('logo birimlere uygulanmadı: ' + JSON.stringify(ap));
  const others = JSON.parse(php(`echo json_encode(array_values(array_map(fn($t) => $t['tkey'], array_filter(nm_tenants(), fn($t) => (int)$t['is_default'] !== 1))));`));
  const other = others[0];
  const logoOther = php(`echo (string)setting('brand_logo', ''); echo '|'; echo is_file(nm_upload_dir() . '/brand/' . setting('brand_logo', '')) ? 'var' : 'yok';`, other).trim();
  if (!/^logo-[a-f0-9]{12}\.png\|var$/.test(logoOther)) fail('diğer birimde logo ya da dosyası yok: ' + logoOther);
  // Temizlik: şablonda logoyu kaldır, uygula, katmanı kaldır
  await call(SA.p, 'brand.save', { logo: null });
  await call(SA.p, 'sa.cfg.apply', { apply: ['marka'] });
  await call(SA.p, 'sa.cfg.apply', { clear: ['marka'] });
  await call(SA.p, 'sa.exit').catch(() => {});
  if (php(`echo (string)setting('brand_logo', '');`, other).trim() !== '') fail('logo katmanı kaldırılamadı');
  const su = await call(SA.p, 'sa.site.url', { url: 'https://portal.ornek-hastane.test' });
  if (su.url !== 'https://portal.ornek-hastane.test/') fail('site adresi kaydedilmedi: ' + su.url);
  const A = await ctx('ayse'); await login(A.p, 'ayse@test.com', 'Sifre1234');
  if (php(`echo m_setting('site_url');`).trim() !== 'https://portal.ornek-hastane.test/') fail('ilk birimin yöneticisi elle girilen adresi değiştirdi');
  if ((await err(SA.p, 'sa.site.url', { url: 'javascript:alert(1)' })) === 'kabul') fail('geçersiz adres kabul edildi');
  await call(SA.p, 'sa.site.url', { url: '' });
  step('genel ayarlar: logo dosyasıyla tüm birimlere uygulandı ve geri alındı; sitenin adresi elle girildi, ilk birimin yöneticisi değiştiremedi');
  for (const x of [E, B, A]) await x.c.close();
} catch (e) {
  fail('beklenmeyen hata: ' + (e && e.stack || e));
} finally {
  try { php(`m_q('DELETE FROM bl_subs WHERE tkey IN (?, ?)', ['${proKey}', '${def.tk}']); m_q("DELETE FROM m_settings WHERE k IN ('pro_badge', 'pro_badge_img', 'site_url_fixed')");`); } catch (e) { fail('temizlik: ' + e.message); }
}
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('TAMAM: PRO rozeti ve genel ayarlar testleri geçti');
