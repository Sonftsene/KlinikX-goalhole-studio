// Sistem yöneticisi: üç seviyeli birim ayarları ve birimler arası geçiş (4.62.0) — uydurma verilerle.
// e2e.mjs, e2e-tenant.mjs, e2e-hastane.mjs SONRASI aynı sitede çalışır (Dahiliye birimi orada açılır):
//   node e2e-sa-ayar.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
// 1) “Tüm birimler” şablonuna girilir; ayarlar birim yöneticisinin ekranıyla değiştirilir; Genel (kilitli) + Duyuru bandı uygulanır.
// 2) Birimlerde değerler geldi; kilitli ayarı birim yöneticisi değiştiremez (ekranda “Sistem yöneticisi belirledi”), kilitsiz olanı değiştirir.
// 3) Hastane şablonu tüm birimler ayarının üstüne yazar; başka hastanenin birimi etkilenmez.
// 4) Yeni açılan birim katmanları kendiliğinden alır. 5) Birim düzeyinde sabitlenen ayar üstteki uygulamadan etkilenmez.
// 6) Kaldırınca kilit kalkar. 7) Birimin içinden başka birime / şablona doğrudan geçiş.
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
async function ctx(tag) {
  const c = await browser.newContext({ viewport: { width: 1360, height: 900 } });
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
  await p.waitForFunction(() => typeof S !== 'undefined' && S.me);
}
const call = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y), [a, d]);
const err = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y).then(() => 'kabul', (e) => e.message), [a, d]);
const php = (code) => execFileSync('php', ['-r', `require '${path.join(SITE, 'inc/bootstrap.php')}'; ${code}`], { encoding: 'utf8' });
/** Birimin veritabanındaki ayar (birime girmeden) */
const peek = (tkey, k) => php(`$t = nm_tenant_by_key('${tkey}'); echo nm_tenant_peek_setting($t, '${k}');`).trim();
function totpAt(secret, st) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of secret) bits += abc.indexOf(ch).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const ctr = Buffer.alloc(8); ctr.writeUInt32BE(st, 4);
  const h = crypto.createHmac('sha1', key).update(ctr).digest();
  const o = h[19] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
const enter = async (p, key) => { await call(p, 'sa.enter', { key }); await p.goto(BASE + '#/'); await p.reload(); await p.waitForFunction(() => typeof S !== 'undefined' && S.me && S.sa && S.sa.in); };

try {
  const sa = JSON.parse(php(`$u = m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1'); $u['last'] = (int)m_setting('totp_last_' . $u['id'], '0'); $t = nm_tenant_default(); $u['tk'] = $t['tkey']; $u['hid'] = (int)$t['hospital_id']; echo json_encode($u);`));
  const SA = await ctx('sistem');
  await SA.p.goto(BASE);
  await call(SA.p, 'sa.login', { email: sa.email, password: 'SistemSifre123' });
  while (Math.floor(Date.now() / 30000) + 1 <= sa.last) await new Promise((r) => setTimeout(r, 1000));
  await call(SA.p, 'sa.totp', { code: totpAt(sa.totp_secret, Math.floor(Date.now() / 30000) + 1) });
  await SA.p.reload();
  await SA.p.locator('.sys-t').first().waitFor();
  const ov = await call(SA.p, 'sa.overview');
  const units = ov.hospitals.flatMap((h) => h.tenants.map((t) => ({ ...t, hid: h.id })));
  const dah = units.find((t) => t.name === 'Dahiliye');
  if (!dah) throw new Error('Dahiliye birimi yok (test verisi)');
  // Başka hastane + birim (hastane katmanından etkilenmemeli)
  const h2 = await call(SA.p, 'sa.hospital.save', { name: 'Ayar Deneme Hastanesi' });
  const h2id = h2.id || (h2.hospital && h2.hospital.id) || (await call(SA.p, 'sa.overview')).hospitals.find((h) => h.name === 'Ayar Deneme Hastanesi').id;
  const u2 = await call(SA.p, 'sa.tenant.save', { hospital_id: h2id, name: 'Deneme Servisi' });
  await enter(SA.p, u2.key); // veritabanı açılsın (henüz katman yok)
  await call(SA.p, 'sa.exit');

  // ---- 1) Tüm birimler şablonu: panelden gir, birim yöneticisinin ayar ekranı ----
  await SA.p.goto(BASE);
  await SA.p.locator('[data-act=sys-enter][data-k=zzsg]').click();
  await SA.p.waitForFunction(() => S.me && S.sa && S.sa.in && S.sa_cfg && S.sa_cfg.scope === 'g', null, { timeout: 15000 });
  await SA.p.locator('form[data-form=settings]').waitFor({ timeout: 15000 });
  if (!(await SA.p.locator('.kt-bar', { hasText: 'Şablon' }).count())) fail('şablonda sistem yöneticisi şeridi yok');
  await call(SA.p, 'settings.save', { review_warn_days: 21, registration: 'closed', banner_on: true, banner_text: 'Şablondan gelen duyuru bandı' });
  await SA.p.click('[data-act=kt-apply]');
  const md = SA.p.locator('.modal').last();
  await md.locator('.kt-g[data-g=genel]').waitFor();
  await md.locator('.kt-g[data-g=genel] .kt-lock').check();
  await md.locator('.kt-g[data-g=bant] .kt-on').check();
  await SA.p.screenshot({ path: path.join(OUT, 'sa-ayar-uygula.png') });
  await md.locator('#ktGo').click();
  await SA.p.getByText(/birime uygulandı/).first().waitFor({ timeout: 15000 });
  for (const t of [sa.tk, dah.key, u2.key]) {
    if (peek(t, 'review_warn_days') !== '21' || peek(t, 'registration') !== 'closed') fail(`${t}: Genel uygulanmadı (${peek(t, 'review_warn_days')}, ${peek(t, 'registration')})`);
    if (peek(t, 'banner_text') !== 'Şablondan gelen duyuru bandı') fail(`${t}: duyuru bandı uygulanmadı`);
  }
  step('“Tüm birimler” şablonu: birim yöneticisinin ayar ekranında değiştirildi; Genel (kilitli) ve Duyuru bandı üç birime yazıldı (iki hastane)');

  // ---- 2) Birim yöneticisi: kilitli değişmez, kilitsiz değişir; ekranda görünür ----
  const A = await ctx('ayse');
  await login(A.p, 'ayse@test.com', 'Sifre1234');
  const locks = await A.p.evaluate(() => S.cfg_locks || []);
  if (!locks.some((g) => g.key === 'genel')) fail('birim yöneticisinde kilit bilgisi yok: ' + JSON.stringify(locks));
  await call(A.p, 'settings.save', { review_warn_days: 5, registration: 'open', banner_text: 'Birimin kendi bandı' });
  if (peek(sa.tk, 'review_warn_days') !== '21' || peek(sa.tk, 'registration') !== 'closed') fail('birim yöneticisi kilitli ayarı değiştirebildi');
  if (peek(sa.tk, 'banner_text') !== 'Birimin kendi bandı') fail('kilitsiz ayar (duyuru bandı) birim yöneticisince değiştirilemedi');
  await A.p.goto(BASE + '#/yonetim/ayarlar/genel');
  await A.p.locator('.kt-locknote').waitFor({ timeout: 10000 });
  const dis = await A.p.evaluate(() => { const e = document.querySelector('form[data-form=settings] [name=review_warn_days]'); return e ? e.disabled : null; });
  if (dis === false) fail('kilitli alan birim yöneticisinde açık');
  await A.p.screenshot({ path: path.join(OUT, 'sa-ayar-kilit.png') });
  step('birim yöneticisi: kilitli Genel ayarı değişmedi (sunucu korudu), ekranda “Sistem yöneticisi belirledi” ve alanlar kapalı; kilitsiz duyuru bandını değiştirebildi');

  // ---- 3) Hastane şablonu tüm birimler ayarını geçersiz kılar ----
  await SA.p.click('[data-act=kt-switch]');
  await SA.p.locator('.modal .kt-u[data-k="zzsh' + sa.hid + '"]').click();
  await SA.p.waitForFunction(() => S.sa_cfg && S.sa_cfg.scope === 'h', null, { timeout: 15000 });
  await call(SA.p, 'settings.save', { review_warn_days: 30 });
  await call(SA.p, 'sa.cfg.apply', { apply: ['genel'], lock: { genel: 0 } });
  if (peek(sa.tk, 'review_warn_days') !== '30' || peek(dah.key, 'review_warn_days') !== '30') fail('hastane ayarı birimlere yazılmadı');
  if (peek(u2.key, 'review_warn_days') !== '21') fail('başka hastanenin birimi hastane ayarından etkilendi: ' + peek(u2.key, 'review_warn_days'));
  step('hastane şablonu (birim seçiciyle geçildi): Genel 30 gün iki birime yazıldı; başka hastanedeki birim 21’de kaldı');

  // ---- 4) Yeni birim katmanları kendiliğinden alır ----
  const u3 = await call(SA.p, 'sa.tenant.save', { hospital_id: sa.hid, name: 'Yeni Servis' });
  await call(SA.p, 'sa.enter', { key: u3.key });
  await SA.p.goto(BASE + '#/'); await SA.p.reload(); await SA.p.waitForFunction(() => S.me && S.sa && S.sa.in);
  const s3 = (await call(SA.p, 'settings.get')).admin;
  if (s3.review_warn_days !== 30 || peek(u3.key, 'banner_text') !== 'Şablondan gelen duyuru bandı') fail('yeni birim katmanları almadı: ' + s3.review_warn_days);
  step('yeni açılan birim: tüm birimler (duyuru bandı) ve hastane (Genel 30 gün) ayarlarını ilk açılışta aldı');

  // ---- 5) Birim düzeyinde sabitlenen ayar üstteki uygulamadan etkilenmez ----
  await call(SA.p, 'settings.save', { review_warn_days: 9 });
  await call(SA.p, 'sa.cfg.apply', { apply: ['genel'], lock: { genel: 0 } });
  await call(SA.p, 'sa.enter', { key: 'zzsh' + sa.hid });
  await call(SA.p, 'settings.save', { review_warn_days: 40 });
  const r5 = await call(SA.p, 'sa.cfg.apply', { apply: ['genel'], lock: { genel: 0 } });
  if (peek(u3.key, 'review_warn_days') !== '9') fail('birim düzeyinde sabitlenen ayar hastane uygulamasıyla değişti: ' + peek(u3.key, 'review_warn_days'));
  if (peek(sa.tk, 'review_warn_days') !== '40') fail('hastane uygulaması diğer birime yazılmadı');
  step(`birim düzeyinde sabitlenen ayar (9 gün) korundu; hastane uygulaması diğer ${r5.units} birime 40 gün yazdı`);

  // ---- 6) Kaldırınca kilit kalkar ----
  await call(SA.p, 'sa.enter', { key: 'zzsg' });
  await call(SA.p, 'sa.cfg.apply', { clear: ['genel'] });
  await call(A.p, 'settings.save', { review_warn_days: 6 });
  if (peek(sa.tk, 'review_warn_days') !== '6') fail('kilit kaldırıldıktan sonra birim yöneticisi değiştiremedi');
  step('“Tüm birimler”den Genel kaldırıldı: kilit kalktı, birim yöneticisi yeniden değiştirebildi');

  // ---- 7) Yetki: birim yöneticisi katman uçlarını kullanamaz ----
  if ((await err(A.p, 'sa.cfg.apply', { apply: ['genel'] })) === 'kabul') fail('birim yöneticisi katman uygulayabildi');
  if ((await err(A.p, 'sa.enter', { key: 'zzsg' })) === 'kabul') fail('birim yöneticisi şablona girebildi');
  step('birim yöneticisi sistem yöneticisi uçlarını kullanamıyor (şablona giremez, katman uygulayamaz)');
  // Temizlik: sonraki testler için kayıt / band eski hâline, katmanlar kaldırılır
  await call(SA.p, 'sa.enter', { key: 'zzsh' + sa.hid });
  await call(SA.p, 'sa.cfg.apply', { clear: ['genel'] }).catch(() => {});
  await call(SA.p, 'sa.enter', { key: u3.key });
  await call(SA.p, 'sa.cfg.apply', { clear: ['genel'] }).catch(() => {});
  await call(SA.p, 'sa.enter', { key: 'zzsg' });
  await call(SA.p, 'settings.save', { registration: 'approval', review_warn_days: 14, banner_on: false, banner_text: '' });
  await call(SA.p, 'sa.cfg.apply', { apply: ['genel', 'bant'], lock: {} });
  await call(SA.p, 'sa.cfg.apply', { clear: ['genel', 'bant'] });
  if (peek(sa.tk, 'registration') !== 'approval') fail('temizlik: kayıt ayarı geri alınamadı');
  await call(SA.p, 'sa.exit');
} catch (e) {
  fail('beklenmeyen hata: ' + e.message);
}
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('\nTAMAM: sistem yöneticisi ayar katmanları testleri geçti');
