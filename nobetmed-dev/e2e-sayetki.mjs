// Sistem yöneticisi yetkileri, hesap güvenliği ve cron (4.64.0) — uydurma verilerle.
// e2e.mjs, e2e-features.mjs, e2e-tenant.mjs SONRASI aynı sitede çalışır (sistem yöneticisi orada açılır):
//   node e2e-sayetki.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
// Kurgu: sistem yöneticisi kendi hastanesini ve birimini açar (Yetki Hastanesi › Yetki Servisi), birim yöneticisi yayıncı / üye ekler.
//  1) Varsayılanlar: tüm birimler > hastane > birim > kişi; yayıncı tavanı birim rolünü sınırlar; yöneticinin modül yetkisi kısılabilir.
//  2) Yönetim yetkileri (kişi / yetki verme / ayarlar) kapatılınca uçlar 403, ekranda not.
//  3) Sorumlular listesi yalnız ad ve yetki döner; panel telefonda taşmaz.
//  4) Hesap güvenliği: başka yöneticinin şifresi / e-postası değiştirilemez, kişisel davet adrese bağlı, cron birim yöneticisine sorulmaz.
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
async function ctx(tag, mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource|ERR_INTERNET_DISCONNECTED|40[1-9]/.test(m.text())) errors.push(`[${tag}] console: ${m.text()}`); });
  return { c, p };
}
const call = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y), [a, d]);
const err = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y).then(() => 'kabul', (e) => `${e.status}:${e.message}`), [a, d]);
const php = (code) => execFileSync('php', ['-r', `require '${path.join(SITE, 'inc/bootstrap.php')}'; ${code}`], { encoding: 'utf8' });
const expectText = async (p, t, timeout = 10000) => { try { await p.getByText(t, { exact: false }).first().waitFor({ timeout }); } catch (e) { await p.screenshot({ path: path.join(OUT, 'FAIL-sayetki.png') }); console.log('BODY:', (await p.locator('body').innerText()).slice(0, 900)); throw e; } };
function totpAt(secret, st) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = ''; for (const ch of secret) bits += abc.indexOf(ch).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const ctr = Buffer.alloc(8); ctr.writeUInt32BE(st, 4);
  const h = crypto.createHmac('sha1', key).update(ctr).digest(); const o = h[19] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
/** Birim bağlantısıyla (?b=) giriş; ilk girişte şifre değiştirilir */
async function loginTo(p, link, email, pw, newPw) {
  await p.goto(link);
  await p.locator('[data-form=login]').waitFor();
  await p.fill('[data-form=login] [name=email]', email);
  await p.fill('[data-form=login] [name=password]', pw);
  await p.click('[data-form=login] button[type=submit]');
  await p.waitForFunction(() => typeof S !== 'undefined' && S.me);
  if (newPw && await p.evaluate(() => !!S.me.must_change)) {
    await call(p, 'me.password', { password: newPw });
    await p.reload();
    await p.waitForFunction(() => typeof S !== 'undefined' && S.me && !S.me.must_change);
  }
}
const boot = (p) => call(p, 'boot');

let hid = 0; let tid = 0;
try {
  // ---- 0) Sistem yöneticisi: hastane + birim + yönetici ----
  const sa = JSON.parse(php(`$u = m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1'); $u['last'] = (int)m_setting('totp_last_' . $u['id'], '0'); echo json_encode($u);`));
  const SA = await ctx('sistem');
  await SA.p.goto(BASE);
  await SA.p.waitForFunction(() => typeof S !== 'undefined' && S.csrf);
  await call(SA.p, 'sa.login', { email: sa.email, password: 'SistemSifre123' });
  while (Math.floor(Date.now() / 30000) + 1 <= sa.last) await new Promise((r) => setTimeout(r, 1000));
  await call(SA.p, 'sa.totp', { code: totpAt(sa.totp_secret, Math.floor(Date.now() / 30000) + 1) });
  await call(SA.p, 'sa.hospital.save', { name: 'Yetki Hastanesi' });
  hid = (await call(SA.p, 'sa.overview')).hospitals.find((h) => h.name === 'Yetki Hastanesi').id;
  const tN = await call(SA.p, 'sa.tenant.save', { hospital_id: hid, name: 'Yetki Servisi' });
  const ov = await call(SA.p, 'sa.overview');
  const T = ov.hospitals.find((h) => h.id === hid).tenants.find((t) => t.key === tN.key);
  tid = T.id;
  const adm = await call(SA.p, 'sa.tenant.admin', { key: tN.key, name: 'Yeter Yönetici', email: 'yeter@test.com' });
  const Y = await ctx('yeter');
  await loginTo(Y.p, T.link, 'yeter@test.com', adm.password, 'YeterSifre123');
  // Yayıncı, üye ve ikinci yönetici
  const mk = async (name, email, role) => (await call(Y.p, 'admin.user.save', { name, email, role, status: 'active', password: 'GeciciSifre123' })).id;
  const idYay = await mk('Yavuz Yayıncı', 'yavuz@test.com', 'editor');
  const idUye = await mk('Umay Üye', 'umay@test.com', 'member');
  const idAdm2 = await mk('İkinci Yönetici', 'ikinci@test.com', 'admin');
  const YY = await ctx('yavuz'); await loginTo(YY.p, T.link, 'yavuz@test.com', 'GeciciSifre123', 'YavuzSifre123');
  const UU = await ctx('umay'); await loginTo(UU.p, T.link, 'umay@test.com', 'GeciciSifre123', 'UmaySifre123');
  step('sistem yöneticisi hastane + birim açtı; birim yöneticisi yayıncı, üye ve ikinci yönetici ekledi');

  // ---- 1) Cron birim yöneticisine sorulmaz ----
  const st = (await call(Y.p, 'setup.status')).status;
  if (!st.cron || !st.cron_central) fail('çok birimli kurulumda cron birim yöneticisine soruluyor: ' + JSON.stringify(st));
  await Y.p.goto(T.link + '#/');
  await Y.p.waitForTimeout(800);
  if (await Y.p.getByText('Zamanlanmış görevi kur').count()) fail('ana sayfadaki kurulum listesinde cron adımı var');
  step('cron: çok birimli kurulumda birim yöneticisinin kurulum listesinde yok (sunucuda sistem yöneticisi kurar)');

  // ---- 2) Genel varsayılan → hastane → birim → kişi ----
  const yp = async (p, m) => (await boot(p)).perm[m];
  await call(SA.p, 'sa.perms.save', { scope: 'g', id: 0, values: { editor: { ilan: 'use' } } });
  if (await yp(YY.p, 'ilan') !== 'use') fail('genel varsayılan (yayıncı: ilan Kullanır) uygulanmadı');
  if (await yp(Y.p, 'ilan') !== 'manage') fail('yayıncı ayarı yöneticiyi etkiledi');
  await call(SA.p, 'sa.perms.save', { scope: 'h', id: hid, values: { editor: { ilan: 'off' } } });
  if (await yp(YY.p, 'ilan') !== 'off') fail('hastane ayarı genelin üstüne geçmedi');
  if (!/^403/.test(await err(YY.p, 'listing.list'))) fail('yetkisi kapalı yayıncı ilan ucunu açabildi');
  await call(SA.p, 'sa.perms.save', { scope: 't', id: tid, values: { editor: { ilan: 'manage' } } });
  if (await yp(YY.p, 'ilan') !== 'manage') fail('birim ayarı hastanenin üstüne geçmedi');
  await call(SA.p, 'sa.perms.person', { tenant_id: tid, user_id: idYay, values: { ilan: 'use' } });
  if (await yp(YY.p, 'ilan') !== 'use') fail('kişiye özel ayar uygulanmadı');
  const g1 = await call(SA.p, 'sa.perms.get', { scope: 't', id: tid });
  if (g1.own.editor.ilan !== 'manage' || g1.inherit.editor.ilan.v !== 'off' || g1.inherit.editor.ilan.from !== 'hastane') fail('kapsam okuma: ' + JSON.stringify([g1.own, g1.inherit.editor.ilan]));
  // Üyelerin genel varsayılanı
  await call(SA.p, 'sa.perms.save', { scope: 'g', id: 0, values: { member: { rehber: 'off' } } });
  if (await yp(UU.p, 'rehber') !== 'off') fail('üye genel varsayılanı uygulanmadı');
  step('katmanlar: tüm birimler (yayıncı ilan: Kullanır) → hastane (Kapalı, uç 403) → birim (Yönetir) → kişi (Kullanır); üye genel varsayılanı');

  // ---- 3) Yöneticinin modül yetkisi + yayıncı tavanı birim rolünü sınırlar ----
  await call(SA.p, 'sa.perms.save', { scope: 't', id: tid, values: { admin: { taraf: 'use' } } });
  if (await yp(Y.p, 'taraf') !== 'use') fail('yöneticinin modül yetkisi kısılamadı');
  const sideErr = await err(Y.p, 'side.settings', { lists: [] });
  if (!/^403:.*sistem yöneticisince/.test(sideErr)) fail('kısıtlı yönetici taraf ayarını değiştirebildi: ' + sideErr);
  // Yönetici kendisine kapatılan yetkiyi rol ile üyeye veremez
  const role = await call(Y.p, 'roles.save', { name: 'Taraf sorumlusu', perms: { taraf: 'manage' } });
  await call(Y.p, 'roles.assign', { user_id: idUye, role_id: role.role.id });
  if (await yp(UU.p, 'taraf') !== 'use') fail('birim rolü yöneticinin tavanını aştı: ' + await yp(UU.p, 'taraf'));
  // Yayıncı sınıfı da tavanı aşamaz (yayıncı ayarı yoksa yönetici düzeyi)
  if (await yp(YY.p, 'taraf') !== 'use') fail('yayıncı yöneticiye kapatılan yetkiyi aldı');
  step('yöneticinin taraf yetkisi “Kullanır”: ayar ucu 403; aynı yetki birim rolüyle ya da yayıncı hesabıyla verilemiyor (tavan)');

  // ---- 4) Yönetim yetkileri ----
  await call(SA.p, 'sa.perms.save', { scope: 't', id: tid, values: { admin: { y_kisi: 'off' } } });
  const kErr = await err(Y.p, 'admin.user.save', { name: 'Yeni Kişi', email: 'yeni-kisi@test.com', role: 'member', status: 'active', password: 'GeciciSifre123' });
  if (!/^403/.test(kErr)) fail('kişi yönetimi kapalıyken kişi eklendi: ' + kErr);
  if ((await boot(Y.p)).acaps.y_kisi !== false) fail('açılış verisinde yönetim yetkisi yok');
  await Y.p.goto(T.link + '#/yonetim/kullanicilar');
  await Y.p.reload();
  await Y.p.locator('[data-acap-note]').waitFor({ timeout: 8000 }).catch(() => fail('kullanıcılar sayfasında kapalı yetki notu yok'));
  // Kişiye özel: ikinci yöneticide açık
  await call(SA.p, 'sa.perms.person', { tenant_id: tid, user_id: idAdm2, values: { y_kisi: 'manage' } });
  const I2 = await ctx('ikinci'); await loginTo(I2.p, T.link, 'ikinci@test.com', 'GeciciSifre123', 'IkinciSifre123');
  const ok2 = await err(I2.p, 'admin.user.save', { name: 'Yeni Kişi', email: 'yeni-kisi@test.com', role: 'member', status: 'active', password: 'GeciciSifre123' });
  if (ok2 !== 'kabul') fail('kişiye özel açılan yetki çalışmadı: ' + ok2);
  // Yetki verme kapalı: rol / yetki değiştirilemez, taşımada gelen kişi üye olur
  await call(SA.p, 'sa.perms.save', { scope: 't', id: tid, values: { admin: { y_kisi: 'inherit', y_rol: 'off' } } });
  const rErr = await err(Y.p, 'admin.user.save', { id: idUye, name: 'Umay Üye', email: 'umay@test.com', role: 'editor', status: 'active' });
  if (!/^403/.test(rErr)) fail('yetki verme kapalıyken üye yayıncı yapıldı: ' + rErr);
  if (!/^403/.test(await err(Y.p, 'roles.assign', { user_id: idUye, role_id: null }))) fail('yetki verme kapalıyken rol atandı');
  if ((await err(Y.p, 'admin.user.save', { id: idUye, name: 'Umay Üye', email: 'umay@test.com', role: 'member', status: 'active' })) !== 'kabul') fail('yetki değişmeyen düzenleme reddedildi');
  // Ayarlar kapalı
  await call(SA.p, 'sa.perms.save', { scope: 't', id: tid, values: { admin: { y_rol: 'inherit', y_ayar: 'off' } } });
  if (!/^403/.test(await err(Y.p, 'swap.rules', { max_cont: 24, max_gap: 7 }))) fail('ayarlar kapalıyken kural değişti');
  if (!/^403/.test(await err(Y.p, 'ui.labels.save', { labels: {} }))) fail('ayarlar kapalıyken sayfa adları değişti');
  await call(SA.p, 'sa.perms.save', { scope: 't', id: tid, values: { admin: { y_ayar: 'inherit' } } });
  step('yönetim yetkileri: kişi yönetimi kapalı → ekleme 403 + ekranda not, kişiye özel açık; yetki verme kapalı → rol / yayıncı 403; ayarlar kapalı → 403');

  // ---- 5) Sorumlular listesi ve panel ----
  const pp = await call(SA.p, 'sa.perms.people', { id: tid });
  const emails = pp.people.map((x) => x.email).sort();
  if (JSON.stringify(emails) !== JSON.stringify(['ikinci@test.com', 'umay@test.com', 'yavuz@test.com', 'yeter@test.com'])) fail('sorumlular: ' + JSON.stringify(emails));
  const yav = pp.people.find((x) => x.id === idYay);
  if (!yav || yav.eff.ilan.v !== 'use' || yav.eff.ilan.src !== 'kisi') fail('sorumlu etkin yetkisi: ' + JSON.stringify(yav && yav.eff.ilan));
  if (JSON.stringify(pp).match(/password|body|phone|message/i)) fail('sorumlular listesinde ad / yetki dışında bilgi var');
  const SAm = await ctx('sistem-tel', true);
  await SAm.c.addCookies(await SA.c.cookies());
  await SAm.p.goto(BASE + '#/sistem/yetki');
  await SAm.p.locator('#spScope').waitFor();
  await SAm.p.selectOption('#spScope', `t:${tid}`);
  await expectText(SAm.p, 'Yavuz Yayıncı');
  await SAm.p.screenshot({ path: path.join(OUT, 'sa-yetki.png') });
  const w = await SAm.p.evaluate(() => document.documentElement.scrollWidth);
  if (w > 390) fail(`yetkiler paneli telefonda taşıyor: ${w}px`);
  await SAm.p.click(`[data-act=sp-person][data-id="${idYay}"]`);
  await SAm.p.locator('.modal select[data-pm=ilan]').waitFor();
  await SAm.p.selectOption('.modal select[data-pm=ilan]', 'inherit');
  await SAm.p.click('#spPSave');
  await expectText(SAm.p, 'Kişinin yetkileri kaydedildi');
  if (await yp(YY.p, 'ilan') !== 'manage') fail('panelden kişiye özel ayar kaldırılamadı');
  step('sorumlular: yönetici / yayıncı / rollü kişi, yalnız ad ve yetki; panel telefonda taşmıyor, kişiye özel ayar panelden kaldırıldı');

  // ---- 6) Hesap güvenliği ----
  const r1 = await err(Y.p, 'admin.user.resetpw', { id: idAdm2 });
  if (!/^403/.test(r1)) fail('yönetici başka yöneticinin şifresini sıfırladı: ' + r1);
  const r2 = await err(Y.p, 'admin.user.save', { id: idAdm2, name: 'İkinci Yönetici', email: 'el-koyma@test.com', role: 'admin', status: 'active' });
  if (!/^403/.test(r2)) fail('yönetici başka yöneticinin e-postasını değiştirdi: ' + r2);
  const r3 = await call(Y.p, 'admin.user.resetpw', { id: idUye, send_email: true });
  if (r3.mailed && r3.password) fail('e-postayla giden geçici şifre yöneticiye de gösterildi');
  if (!r3.mailed && !r3.password) fail('e-posta yokken geçici şifre verilmedi');
  // Birime giren sistem yöneticisi kimsenin şifresini sıfırlayamaz
  await call(SA.p, 'sa.enter', { key: tN.key });
  const r4 = await SA.p.evaluate(async ([k, id]) => { try { await api('admin.user.resetpw', { id }); return 'kabul'; } catch (e) { return e.status + ':' + e.message; } }, [tN.key, idUye]);
  await call(SA.p, 'sa.exit').catch(() => {});
  if (!/^403/.test(r4)) fail('birime giren sistem yöneticisi şifre sıfırladı: ' + r4);
  // E-postayla gönderilen kişisel davet yalnız o adresle kullanılır
  const inv = (await call(Y.p, 'invites.personal', { people: [{ name: 'Davetli Dilek', email: 'dilek@test.com' }] })).items[0];
  const G = await ctx('davet');
  await G.p.goto(inv.url.replace('http://127.0.0.1', 'http://localhost'));
  await G.p.locator('[data-form=invite-reg]').waitFor();
  if (!(await G.p.locator('[data-form=invite-reg] [name=email][readonly]').count())) fail('kişisel davette e-posta kilitli değil');
  const tok = inv.token;
  const regErr = await G.p.evaluate(async (t) => { try { await api('auth.register', { invite: t, name: 'Davetli Dilek', email: 'baskasi@test.com', password: 'BaskaSifre123' }); return 'kabul'; } catch (e) { return e.status + ':' + e.message; } }, tok);
  if (!/^403/.test(regErr)) fail('kişisel davet başka adresle kullanıldı: ' + regErr);
  step('hesap güvenliği: başka yöneticinin şifresi / e-postası değiştirilemiyor, birime giren sistem yöneticisi şifre sıfırlamıyor, e-postayla giden şifre yöneticiye gösterilmiyor, kişisel davet adrese bağlı');
  for (const x of [Y, YY, UU, I2, G, SAm]) await x.c.close();
  await SA.c.close();
} catch (e) {
  fail('beklenmeyen hata: ' + (e && e.stack || e));
} finally {
  // Sonraki testler etkilenmesin: katmanlar ve deneme hastanesi
  try { php(`m_q('DELETE FROM perm_cfg');`); } catch (e) { fail('temizlik: ' + e.message); }
}
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('TAMAM: sistem yöneticisi yetkileri ve hesap güvenliği testleri geçti');
