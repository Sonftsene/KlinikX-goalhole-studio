// Sistem yöneticisi: ortak ayarlar (4.62.0 katmanları, 5.12.0’da kaydedince hemen uygulanır) — uydurma verilerle.
// e2e.mjs, e2e-tenant.mjs, e2e-hastane.mjs SONRASI aynı sitede çalışır (Dahiliye birimi orada açılır):
//   node e2e-sa-ayar.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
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
  await SA.p.goto(BASE); await SA.p.waitForFunction(() => typeof api !== 'undefined' && typeof S !== 'undefined' && S.csrf);
  await call(SA.p, 'sa.login', { email: sa.email, password: 'SistemSifre123' });
  while (Math.floor(Date.now() / 30000) + 1 <= sa.last) await new Promise((r) => setTimeout(r, 1000));
  await call(SA.p, 'sa.totp', { code: totpAt(sa.totp_secret, Math.floor(Date.now() / 30000) + 1) });
  await SA.p.reload();
  await SA.p.evaluate(() => { location.hash = '#/sistem/birimler'; }); await SA.p.locator('.sys-t').first().waitFor();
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

  const T = [sa.tk, dah.key, u2.key];
  const use = (key) => call(SA.p, 'sa.enter', { key, panel: true });
  const g0 = await (async () => { await use('zzsg'); return (await call(SA.p, 'settings.get')).admin; })();

  // ---- 1) Ekrandan: değiştir, tek Kaydet → üç birime hemen; “uygula” adımı yok ----
  await SA.p.reload(); await SA.p.locator('.sys-main').waitFor(); await SA.p.evaluate(() => { location.hash = '#/sistem/ortak/guvenlik'; });
  const f = SA.p.locator('form[data-form=settings]'); await f.waitFor({ timeout: 15000 });
  if (await SA.p.locator('.settings-save.show').count()) fail('değişiklik yokken kaydet çubuğu görünüyor');
  if (await SA.p.locator('[data-act=kt-apply]').count()) fail('eski “Ayarları uygula” düğmesi duruyor');
  const reg0 = peek(sa.tk, 'registration') || 'approval';
  const reg1 = reg0 === 'closed' ? 'approval' : 'closed';
  await SA.p.evaluate((v) => { const e = document.querySelector('form[data-form=settings] [name=registration]' + (document.querySelector('select[name=registration]') ? '' : `[value="${v}"]`)); if (e.tagName === 'SELECT') e.value = v; else e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); }, reg1);
  await SA.p.locator('.settings-save.show', { hasText: '1 değişiklik' }).waitFor({ timeout: 5000 });
  const sent = SA.p.waitForRequest((r) => /settings\.save/.test(r.url() + (r.postData() || '')));
  await SA.p.click('.settings-save button[type=submit]');
  const pd = (await sent).postData() || '';
  if (/review_warn_days|banner_text|mail_host/.test(pd)) fail('dokunulmamış ayar da gönderildi: ' + pd.slice(0, 200));
  await SA.p.locator('#cfgInfo .cfg-res').waitFor({ timeout: 15000 });
  for (const t of T) if (peek(t, 'registration') !== reg1) fail(`${t}: kayıt ayarı uygulanmadı (${peek(t, 'registration')})`);
  await SA.p.screenshot({ path: path.join(OUT, 'sa-ayar-uygula.png') });
  step('ortak ayar: ekranda değiştirilip kaydedildi; yalnız değişen alan gitti; iki hastanenin üç birimine hemen yazıldı');

  // ---- 2) Birimin kendi değeri korunur, adı söylenir; “onlara da uygula”; ortak ayara dön ----
  const A = await ctx('ayse');
  await login(A.p, 'ayse@test.com', 'Sifre1234');
  await call(A.p, 'settings.save', { review_warn_days: 5 });
  await use('zzsg');
  let r = await call(SA.p, 'settings.save', { review_warn_days: 21 });
  if (!r.ortak || r.ortak.kept.length !== 1 || r.ortak.kept[0].key !== sa.tk || !r.ortak.kept[0].keys.includes('review_warn_days')) fail('korunan birim bildirilmedi: ' + JSON.stringify(r.ortak));
  if (peek(sa.tk, 'review_warn_days') !== '5') fail('birimin özel ayarı ezildi');
  if (peek(dah.key, 'review_warn_days') !== '21' || peek(u2.key, 'review_warn_days') !== '21') fail('ortak değer öbür birimlere yazılmadı');
  const st = await call(SA.p, 'sa.cfg.state');
  if (!st.diff.review_warn_days || st.diff.review_warn_days.length !== 1) fail('“birimde farklı” bilgisi yok: ' + JSON.stringify(st.diff.review_warn_days));
  r = await call(SA.p, 'settings.save', { review_warn_days: 21 });
  if (r.ortak) fail('değişmeyen kayıt yine birimlere yazdı');
  await call(SA.p, 'sa.cfg.force', { keys: ['review_warn_days'] });
  if (peek(sa.tk, 'review_warn_days') !== '21') fail('“onlara da uygula” çalışmadı');
  await call(A.p, 'settings.save', { review_warn_days: 7 });
  await use(sa.tk);
  if (!(await call(SA.p, 'sa.cfg.state')).own.includes('review_warn_days')) fail('birimde “özel” bilgisi yok');
  await call(SA.p, 'sa.cfg.reset', { keys: ['review_warn_days'] });
  if (peek(sa.tk, 'review_warn_days') !== '21') fail('ortak ayara dönmedi');
  step('birimin özel değeri korundu ve adıyla bildirildi; “onlara da uygula” yazdı; birimde “ortak ayara dön” çalıştı; aynı değeri kaydetmek hiçbir şeye dokunmadı');

  // ---- 3) Kilit ----
  await use('zzsg');
  await call(SA.p, 'sa.cfg.lock', { grp: 'genel', on: true });
  await call(A.p, 'settings.save', { review_warn_days: 3 });
  if (peek(sa.tk, 'review_warn_days') !== '21') fail('kilitli ayarı birim yöneticisi değiştirebildi');
  await A.p.goto(BASE + '#/yonetim/ayarlar/genel'); await A.p.reload();
  await A.p.waitForFunction(() => S.me && S.cfg_locks && S.cfg_locks.some((g) => g.key === 'genel'));
  await A.p.waitForFunction(() => { const e = document.querySelector('form[data-form=settings] [name=review_warn_days]'); return e && e.disabled; }, null, { timeout: 10000 }).catch(() => fail('kilitli alan birim yöneticisinde açık'));
  await A.p.screenshot({ path: path.join(OUT, 'sa-ayar-kilit.png') });
  await call(SA.p, 'sa.cfg.lock', { grp: 'genel', on: false });
  await call(A.p, 'settings.save', { review_warn_days: 21 });
  step('kilit: birim yöneticisi değiştiremedi (sunucu ve ekran); kaldırınca değiştirebildi');

  // ---- 4) Hastane kapsamı yalnız kendi birimlerine; sonraki genel değişiklik hastaneninkini ezmez ----
  await use('zzsh' + sa.hid);
  await call(SA.p, 'settings.save', { review_warn_days: 30 });
  if (peek(sa.tk, 'review_warn_days') !== '30' || peek(dah.key, 'review_warn_days') !== '30' || peek(u2.key, 'review_warn_days') !== '21') fail('hastane kapsamı yanlış birimlere yazdı');
  await use('zzsg');
  r = await call(SA.p, 'settings.save', { review_warn_days: 25 });
  if (peek(sa.tk, 'review_warn_days') !== '30' || peek(u2.key, 'review_warn_days') !== '25') fail('genel değişiklik hastane ayarını ezdi');
  step('hastane ayarı yalnız o hastanenin iki birimine gitti; sonraki genel değişiklik onu ezmedi, başka hastaneye uygulandı');

  // ---- 5) Listeler: servis, unvan, bölüm, rol, resmî tatil ----
  const names = (k, t) => JSON.parse(php(`$t = nm_tenant_by_key('${k}'); $p = nm_tenant_peek($t); echo json_encode($p->query('SELECT name FROM ${t}')->fetchAll(PDO::FETCH_COLUMN), JSON_UNESCAPED_UNICODE);`));
  const add = async (type, name, id) => call(SA.p, 'tax.save', id ? { kind: type, id, name } : { kind: type, name });
  await add('units', 'Uyku Merkezi'); await add('titles', 'Odyolog'); await add('categories', 'Ortak Bölüm');
  await call(SA.p, 'roles.save', { name: 'Ortak rol', perms: { ilan: 'off' } });
  await call(SA.p, 'holidays.save', { date: '2028-05-05', name: 'Deneme tatili' });
  for (const t of T) for (const [tb, n] of [['units', 'Uyku Merkezi'], ['titles', 'Odyolog'], ['categories', 'Ortak Bölüm'], ['roles', 'Ortak rol'], ['holidays', 'Deneme tatili']]) if (!names(t, tb).includes(n)) fail(`${t}: ${tb} listesine “${n}” gelmedi`);
  const boot = await call(SA.p, 'boot');
  const un = boot.units.find((x) => x.name === 'Uyku Merkezi'), ti = boot.titles.find((x) => x.name === 'Odyolog');
  await add('units', 'Uyku Laboratuvarı', un.id);
  if (T.some((t) => !names(t, 'units').includes('Uyku Laboratuvarı') || names(t, 'units').includes('Uyku Merkezi'))) fail('servis adı değişikliği birimlere gitmedi');
  // Birimde kullanılan unvan silinmez
  const ab = await call(A.p, 'boot'); const au = (await call(A.p, 'admin.users')).users.find((x) => x.role === 'member');
  await call(A.p, 'admin.user.save', { ...au, title_id: ab.titles.find((x) => x.name === 'Odyolog').id });
  r = await call(SA.p, 'tax.delete', { kind: 'titles', id: ti.id });
  if (!names(sa.tk, 'titles').includes('Odyolog')) fail('birimde kullanılan unvan silindi');
  if (names(dah.key, 'titles').includes('Odyolog')) fail('kullanılmayan unvan birimde kaldı');
  if (!r.ortak || !/kullanılıyor/.test(JSON.stringify(r.ortak.kept))) fail('kullanılan unvan bildirilmedi: ' + JSON.stringify(r.ortak));
  await call(A.p, 'admin.user.save', { ...au });
  step('listeler: servis, unvan, bölüm, rol ve tatil üç birime eklendi; ad değişikliği gitti; birimde kullanılan unvan silinmedi ve bildirildi');

  // ---- 6) Yeni birim ortak ayarlarla açılır ----
  const u3 = await call(SA.p, 'sa.tenant.save', { hospital_id: sa.hid, name: 'Yeni Servis' });
  await use(u3.key);
  const s3 = (await call(SA.p, 'settings.get')).admin;
  if (s3.review_warn_days !== 30 || peek(u3.key, 'registration') !== reg1) fail(`yeni birim ortak ayarları almadı: ${s3.review_warn_days} ${peek(u3.key, 'registration')}`);
  const n3 = names(u3.key, 'units');
  if (!n3.includes('Uyku Laboratuvarı') || !names(u3.key, 'roles').includes('Ortak rol') || !names(u3.key, 'holidays').includes('Deneme tatili')) fail('yeni birim ortak listeleri almadı: ' + n3);
  step('yeni birim: hastane ve genel ayarlar ile ortak listeler hazır geldi');

  // ---- 7) Birim adı tek: panel ↔ birim ----
  await call(SA.p, 'sa.tenant.save', { id: u3.id || (await call(SA.p, 'sa.overview')).hospitals.flatMap((h) => h.tenants).find((t) => t.key === u3.key).id, name: 'Yeni Ad Servisi' });
  if (peek(u3.key, 'org_name') !== 'Yeni Ad Servisi') fail('panelde değişen ad birime gitmedi: ' + peek(u3.key, 'org_name'));
  await use(u3.key);
  await call(SA.p, 'settings.save', { org_name: 'İçeriden Servis' });
  if (!(await call(SA.p, 'sa.overview')).hospitals.flatMap((h) => h.tenants).some((t) => t.name === 'İçeriden Servis')) fail('birimde değişen ad panele gitmedi');
  step('birim adı panelde ve birimde aynı (iki yönde)');

  // ---- 8) Yetki ----
  for (const [x, d] of [['sa.cfg.state', {}], ['sa.cfg.lock', { grp: 'genel', on: true }], ['sa.cfg.reset', { keys: ['registration'] }], ['sa.cfg.force', { keys: ['registration'] }], ['sa.people', {}], ['sa.enter', { key: 'zzsg', panel: true }]])
    if ((await err(A.p, x, d)) === 'kabul') fail('birim yöneticisi ' + x + ' kullanabildi');
  await use('zzsg');
  for (const [x, d] of [['posts.save', { title: 'x', body: 'y' }], ['admin.user.save', { name: 'x', email: 'x@y.test' }]]) if ((await err(SA.p, x, d)) === 'kabul') fail('şablonda ' + x + ' çalıştı');
  step('birim yöneticisi panel uçlarını kullanamıyor; şablonda kişi ve içerik açılamıyor');

  // Temizlik: sonraki testler için
  await call(SA.p, 'settings.save', { registration: reg0, review_warn_days: g0.review_warn_days });
  await call(SA.p, 'sa.cfg.force', { keys: ['registration', 'review_warn_days'] });
  if (peek(sa.tk, 'registration') !== reg0) fail('temizlik: kayıt ayarı geri alınamadı');
  await call(SA.p, 'sa.exit');
} catch (e) {
  fail('beklenmeyen hata: ' + e.stack); for (const c of browser.contexts()) for (const q of c.pages()) await q.screenshot({ path: path.join(OUT, 'FAIL-ayar.png') }).catch(() => {});
}
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('\nTAMAM: ortak ayar testleri geçti');
