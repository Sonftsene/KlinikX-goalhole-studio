// İki adımlı doğrulamayı sistem yöneticisi yönetir (5.9.5) — uydurma verilerle.
// e2e.mjs verisi üstünde çalışır; sistem yöneticisi hesabı yoksa açılır.
//   node e2e-tfa-sa.mjs http://127.0.0.1:8241/ <çıktı klasörü> <site klasörü>
// Kapalı: kimse açamaz, Hesabım'da ve Ayarlar'da görünmez · İsteğe bağlı: birim yöneticisi zorunlu yapamaz ·
// Zorunlu: yönetici ve sorumlular kurmadan devam edemez, birim yöneticisi değiştiremez · Birime bırak: eski davranış.
import { createRequire } from 'node:module';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:8241/';
const OUT = process.argv[3] || '.';
const SITE = process.argv[4];
const errors = [];
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const step = (s) => console.log('✓', s);
const fail = (s) => { errors.push(s); console.log('✗', s); };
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
  await p.waitForFunction(() => typeof S !== 'undefined' && S.me, null, { timeout: 15000 });
}
const apiCall = (p, action, data = {}) => p.evaluate(([a, d]) => api(a, d), [action, data]);
const apiErr = (p, action, data = {}) => apiCall(p, action, data).then(() => 'kabul', (e) => e.message);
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
const phpJson = (code) => JSON.parse(execFileSync('php', ['-r', `define('NM_ROOT_X', 1); require '${path.join(SITE, 'inc/bootstrap.php').replace(/\\/g, '/')}'; ${code}`], { encoding: 'utf8' }));
const st30 = () => Math.floor(Date.now() / 30000);

try {
  const A = await ctx('ayse'); await login(A.p, 'ayse@test.com', 'Sifre1234');
  const SA_PW = 'SistemSifre123';
  let sa = phpJson(`echo json_encode(m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1') ?: null);`);
  if (!sa) {
    const r = await apiCall(A.p, 'sa.create', { name: 'Deneme Sistem', email: 'sistem@test.com', password: SA_PW, current: 'Sifre1234' });
    await apiCall(A.p, 'sa.create.confirm', { code: totpAt(r.secret, st30()) });
    sa = phpJson(`echo json_encode(m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1'));`);
  }
  const last = phpJson(`echo json_encode((int)m_setting('totp_last_${sa.id}', '0'));`);
  const SA = await ctx('sistem');
  await SA.p.goto(BASE);
  await apiCall(SA.p, 'sa.login', { email: sa.email, password: SA_PW });
  while (st30() + 1 <= last) await new Promise((r) => setTimeout(r, 1000));
  await apiCall(SA.p, 'sa.totp', { code: totpAt(sa.totp_secret, st30() + 1) });
  await SA.p.goto(BASE + '#/sistem'); await SA.p.reload();
  await SA.p.evaluate(() => { location.hash = '#/sistem/site'; });
  await SA.p.locator('#tfaSaBox [data-form=tfa-sa]').waitFor({ timeout: 10000 });
  if (!(await SA.p.locator('#tfaSaBox input[value=off]').isChecked())) fail('varsayılan “Kapalı” seçili değil');
  if ((await apiCall(SA.p, 'sa.tfa', { mode: 'unit' })).mode !== 'unit') fail('birime bırak kaydedilmedi');
  await SA.p.screenshot({ path: path.join(OUT, 'tfa-sa.png') });
  step('Sistem yönetimi › Site ve yedek’te iki adımlı doğrulama kartı (varsayılan: Kapalı)');

  // Kapalı
  await SA.p.check('#tfaSaBox input[value=off]', { force: true });
  await SA.p.click('#tfaSaBox button[type=submit]');
  await SA.p.waitForFunction(() => [...document.querySelectorAll('.toast')].some((t) => /Kapalı/.test(t.textContent)), null, { timeout: 8000 });
  await A.p.reload(); await A.p.waitForFunction(() => S.me);
  if (await apiErr(A.p, 'me.tfa.start') === 'kabul') fail('kapalıyken kurulum başladı');
  await A.p.goto(BASE + '#/profil/guvenlik'); await A.p.locator('#pkBox').waitFor();
  if (await A.p.locator('#tfaBox').count()) fail('kapalıyken Hesabım’da kart görünüyor');
  await A.p.goto(BASE + '#/yonetim/ayarlar/guvenlik'); await A.p.waitForTimeout(800);
  if (await A.p.locator('#tfaPol').count()) fail('kapalıyken Ayarlar’da zorunluluk anahtarı görünüyor');
  step('Kapalı: kimse açamıyor; Hesabım ve Ayarlar’da görünmüyor');

  // İsteğe bağlı: birim zorunlu yapamaz
  await apiCall(SA.p, 'sa.tfa', { mode: 'optional' });
  await A.p.reload(); await A.p.waitForFunction(() => S.me);
  if (await apiErr(A.p, 'tfa.policy', { on: true }) === 'kabul') fail('isteğe bağlıda birim zorunlu yaptı');
  await A.p.goto(BASE + '#/yonetim/ayarlar/guvenlik');
  await A.p.locator('#tfaPol').waitFor();
  await A.p.waitForFunction(() => { const c = document.querySelector('#tfaPol'); return c && c.disabled; }, null, { timeout: 8000 });
  const s1 = await apiCall(A.p, 'me.tfa.start');
  if (!s1.secret) fail('isteğe bağlıda kişi kurulum başlatamadı');
  step('İsteğe bağlı: kişi açabiliyor, birim yöneticisi zorunlu yapamıyor (anahtar kilitli)');

  // Zorunlu: sorumlu kurmadan devam edemez
  const users = (await apiCall(A.p, 'admin.users')).users;
  const elif = users.find((u) => u.email === 'elif@test.com');
  await apiCall(A.p, 'admin.user.save', { id: elif.id, name: elif.name, email: elif.email, role: 'editor', status: 'active' });
  await apiCall(SA.p, 'sa.tfa', { mode: 'required' });
  const M = await ctx('elif'); await login(M.p, 'elif@test.com', 'YeniSifre99');
  await M.p.locator('[data-form=tfa-force]').waitFor({ timeout: 10000 });
  if (await apiErr(M.p, 'issue.list', { view: 'open' }) === 'kabul') fail('zorunluda kurmamış sorumlu işlem yaptı');
  if (await apiErr(A.p, 'tfa.policy', { on: false }) === 'kabul') fail('zorunluda birim yöneticisi kapattı');
  step('Zorunlu: sorumlu önce kurulum ekranını görüyor, birim yöneticisi değiştiremiyor');

  // Birime bırak: zorunluluk birim ayarına döner (kapalı)
  await apiCall(SA.p, 'sa.tfa', { mode: 'unit' });
  await M.p.reload(); await M.p.waitForFunction(() => typeof S !== 'undefined' && S.me);
  if (await M.p.locator('[data-form=tfa-force]').count()) fail('birime bırakınca zorunluluk sürdü');
  const pol = await apiCall(A.p, 'tfa.policy');
  if (pol.mode !== 'unit' || pol.on) fail('birim ayarı: ' + JSON.stringify(pol));
  const audit = (await apiCall(SA.p, 'sa.audit')).items.filter((x) => x.action === 'tfa.mode').length;
  if (audit < 5) fail('sistem günlüğünde değişiklikler yok: ' + audit);
  step('Birime bırakınca eski davranış; her değişiklik sistem günlüğünde');
  await apiCall(SA.p, 'sa.tfa', { mode: 'off' });
} catch (e) {
  fail('hata: ' + (e && e.message ? e.message.split('\n')[0] : e));
}
await browser.close();
console.log(errors.length ? `\n${errors.length} sorun:\n` + errors.join('\n') : '\nTÜM ADIMLAR GEÇTİ');
process.exit(errors.length ? 1 : 0);
