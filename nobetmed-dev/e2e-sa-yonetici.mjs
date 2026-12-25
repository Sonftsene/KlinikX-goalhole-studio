// Sistem yöneticisi her birimin yöneticisi (5.9.3) — uydurma verilerle.
// e2e.mjs (+ e2e-klinik.mjs ya da e2e-tenant.mjs) SONRASI aynı sitede çalışır; sistem yöneticisi hesabı yoksa açılır.
//   node e2e-sa-yonetici.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
// 1) Yöneticisiz yeni birim: panelde “yönetici: siz”, “Birime gir” ile yönetici yetkisi, kişi eklenebilir.
// 2) Son yönetici kuralı: sistem yöneticisi varken birimin tek yöneticisi üyeye düşürülebilir; birim yöneticisiz kalır.
// 3) Yöneticisiz birimde üyelik başvurusu e-postası sistem yöneticisine gider; panelde “onay bekliyor”.
import { createRequire } from 'node:module';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8240/';
const OUT = process.argv[3] || '.';
const SITE = process.argv[4];
const errors = [];
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : { args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] });
const step = (s) => console.log('✓', s);
const fail = (s) => { errors.push(s); console.log('✗', s); };
async function ctx(tag) {
  const c = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`));
  return { c, p };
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

try {
  // ---- 0) Sistem yöneticisi hesabı (yoksa aç) ve giriş ----
  const A = await ctx('ayse');
  await A.p.goto(BASE);
  await A.p.fill('[data-form=login] [name=email]', 'ayse@test.com');
  await A.p.fill('[data-form=login] [name=password]', 'Sifre1234');
  await A.p.click('[data-form=login] button[type=submit]');
  await A.p.waitForFunction(() => typeof S !== 'undefined' && S.me);
  const SA_PW = 'SistemSifre123';
  let sa = phpJson(`echo json_encode(m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1') ?: null);`);
  if (!sa) {
    const r = await apiCall(A.p, 'sa.create', { name: 'Deneme Sistem', email: 'sistem@test.com', password: SA_PW, current: 'Sifre1234' });
    await apiCall(A.p, 'sa.create.confirm', { code: totpAt(r.secret, Math.floor(Date.now() / 30000)) });
    sa = phpJson(`echo json_encode(m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1'));`);
    step('sistem yöneticisi hesabı açıldı (test)');
  }
  const env = phpJson(`$t = nm_tenant_default(); echo json_encode(['hid' => (int)$t['hospital_id'], 'last' => (int)m_setting('totp_last_${sa.id}', '0'), 'locked1' => nm_last_admin_locked(1), 'locked2' => nm_last_admin_locked(2), 'mail' => nm_sa_mail_rows()]);`);
  if (env.locked1 !== false || env.locked2 !== false) fail('sistem yöneticisi varken son yönetici kilitli: ' + JSON.stringify(env));
  if (!env.mail.length || env.mail[0].email !== sa.email) fail('sistem yöneticisi e-posta alıcısı yok: ' + JSON.stringify(env.mail));
  const SA = await ctx('sistem');
  await SA.p.goto(BASE);
  await apiCall(SA.p, 'sa.login', { email: sa.email, password: SA_PW });
  while (Math.floor(Date.now() / 30000) + 1 <= env.last) await new Promise((r) => setTimeout(r, 1000));
  await apiCall(SA.p, 'sa.totp', { code: totpAt(sa.totp_secret, Math.floor(Date.now() / 30000) + 1) });
  step('sistem yöneticisi girdi; son yönetici kilidi kalktı, başvuru e-postası sistem yöneticisine gider');

  // ---- 1) Yöneticisiz yeni birim ----
  const nu = await apiCall(SA.p, 'sa.tenant.save', { hospital_id: env.hid, name: 'Yöneticisiz Servis' });
  let ov = await apiCall(SA.p, 'sa.overview');
  let t = ov.hospitals.flatMap((h) => h.tenants).find((x) => x.key === nu.key);
  if (!t || t.admins !== 0 || t.pending !== 0) fail('yeni birim sayıları: ' + JSON.stringify(t));
  await SA.p.goto(BASE + '#/sistem/birimler');
  await SA.p.reload();
  const row = SA.p.locator('.sys-t', { hasText: 'Yöneticisiz Servis' });
  await row.waitFor({ timeout: 10000 });
  if (!(await row.getByText('yönetici: siz').count())) fail('panelde “yönetici: siz” rozeti yok');
  if (await SA.p.getByText('yönetici bekliyor').count()) fail('eski “yönetici bekliyor” rozeti duruyor');
  await apiCall(SA.p, 'sa.enter', { key: nu.key });
  const me = await apiCall(SA.p, 'boot');
  if (!me.me || me.me.role !== 'admin') fail('birimde yönetici yetkisi yok: ' + JSON.stringify(me.me && me.me.role));
  const add = await apiErr(SA.p, 'admin.user.save', { name: 'Deniz Kaya', email: 'deniz@yoneticisiz.test', role: 'member', status: 'active' });
  if (add !== 'kabul') fail('yöneticisiz birimde sistem yöneticisi kişi ekleyemedi: ' + add);
  await apiCall(SA.p, 'sa.exit');
  step('yöneticisiz birim: panelde “yönetici: siz”, Birime gir ile yönetici yetkisi, kişi eklendi');

  // ---- 2) Son yönetici üyeye düşürülebilir (birim yöneticisiz kalır) ----
  const adm = await apiCall(SA.p, 'sa.tenant.admin', { key: nu.key, name: 'Gizem Tan', email: 'gizem@yoneticisiz.test', copy_mail: '', send_email: false });
  if (!adm.password) fail('birim yöneticisi açılamadı');
  ov = await apiCall(SA.p, 'sa.overview');
  t = ov.hospitals.flatMap((h) => h.tenants).find((x) => x.key === nu.key);
  if (t.admins !== 1) fail('yönetici sayısı 1 değil: ' + t.admins);
  await apiCall(SA.p, 'sa.enter', { key: nu.key });
  const users = (await apiCall(SA.p, 'admin.users')).users || [];
  const g = users.find((u) => u.email === 'gizem@yoneticisiz.test');
  if (!g) fail('yönetici kişi listesinde yok');
  else {
    const dem = await apiErr(SA.p, 'admin.user.save', { id: g.id, name: g.name, email: g.email, role: 'member', status: 'active' });
    if (dem !== 'kabul') fail('tek yönetici üyeye düşürülemedi: ' + dem);
  }
  await apiCall(SA.p, 'sa.exit');
  ov = await apiCall(SA.p, 'sa.overview');
  t = ov.hospitals.flatMap((h) => h.tenants).find((x) => x.key === nu.key);
  if (t.admins !== 0) fail('düşürmeden sonra yönetici sayısı: ' + t.admins);
  step('son yönetici üyeye düşürüldü; birim yöneticisiz kaldı (sistem yöneticisi yönetiyor)');

  // ---- 3) Yöneticisiz birimde başvuru: sistem yöneticisine e-posta, panelde onay bekliyor ----
  const r3 = phpJson(`$t = nm_tenant_by_key('${nu.key}'); nm_tenant_use($t); db(); require_once NM_ROOT . '/inc/mail.php'; require_once NM_ROOT . '/inc/notify.php';
    q("INSERT INTO users (name, email, password_hash, role, status, created_at) VALUES ('Mert Er', 'mert@yoneticisiz.test', 'x', 'member', 'pending', ?)", [now()]);
    set_setting('mail_on', '1'); set_setting('mail_from', 'portal@ornek.test');
    $n = notify_pending_user(['name' => 'Mert Er', 'email' => 'mert@yoneticisiz.test']);
    echo json_encode(['ready' => mail_ready(), 'n' => $n, 'to' => array_column(all("SELECT to_email FROM mail_queue WHERE kind = 'pending_user'"), 'to_email')]);`);
  if (r3.ready && (r3.n !== 1 || !r3.to.includes(sa.email))) fail('başvuru e-postası sistem yöneticisine gitmedi: ' + JSON.stringify(r3));
  if (!r3.ready) console.log('  (e-posta ayarı bu kurulumda hazır sayılmadı; yalnız alıcı seçimi denetlendi)');
  ov = await apiCall(SA.p, 'sa.overview');
  t = ov.hospitals.flatMap((h) => h.tenants).find((x) => x.key === nu.key);
  if (t.pending !== 1) fail('onay bekleyen sayısı: ' + t.pending);
  await SA.p.goto(BASE + '#/sistem/birimler'); await SA.p.reload();
  await SA.p.locator('.sys-t', { hasText: 'Yöneticisiz Servis' }).getByText('1 üyelik onay bekliyor').waitFor({ timeout: 8000 }).catch(() => fail('panelde “onay bekliyor” rozeti yok'));
  await SA.p.screenshot({ path: path.join(OUT, 'sa-yonetici.png') });
  step('yöneticisiz birimde başvuru: e-posta sistem yöneticisine, panelde “1 üyelik onay bekliyor”');
} catch (e) { fail('İSTİSNA ' + e.message); }
await browser.close();
if (errors.length) { console.log('HATA:\n' + errors.join('\n')); process.exit(1); }
console.log('TAMAM: sistem yöneticisi her birimin yöneticisi testleri geçti');
