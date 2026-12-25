// Sorumlunun (yayıncı) nöbet listesi yetkileri (5.10.1) — uydurma verilerle. e2e.mjs + e2e-features.mjs SONRASI aynı sitede:
//   node e2e-sorumlu.mjs http://localhost:8240/ <çıktı klasörü>
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8240/';
const OUT = process.argv[3] || '.';
const errors = [];
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] });
const check = (ok, s, extra) => { if (ok) console.log('✓', s); else { errors.push(s); console.log('✗', s, extra === undefined ? '' : JSON.stringify(extra)); } };
async function open(email, pw, mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await p.goto(BASE);
  await p.fill('[data-form=login] [name=email]', email);
  await p.fill('[data-form=login] [name=password]', pw);
  await p.click('[data-form=login] button[type=submit]');
  await p.waitForFunction(() => typeof S !== 'undefined' && S.me);
  return p;
}
const call = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y), [a, d]);
const err = (p, a, d = {}) => call(p, a, d).then(() => '', (e) => e.message);
try {
  const a = await open('ayse@test.com', 'Sifre1234');
  const stamp = Date.now();
  for (const [n, role] of [['Sorumlu Deneme', 'editor'], ['Uye Deneme', 'member']]) await call(a, 'admin.user.save', { name: n, email: `${role}${stamp}@ornek.com`, password: 'DenemeSifre12', role, status: 'active' });
  const adminId = await a.evaluate(() => S.me.id);
  const users = (await call(a, 'admin.users')).users;
  const e = await open(`editor${stamp}@ornek.com`, 'DenemeSifre12');
  const m = await open(`member${stamp}@ornek.com`, 'DenemeSifre12');
  for (const p of [e, m]) { await call(p, 'me.password', { password: 'DenemeYeni34' }); await p.reload(); await p.waitForFunction(() => typeof S !== 'undefined' && S.me); }
  // Sunucu: sorumlu yapabilir, üye yapamaz
  const codes = await e.evaluate(() => shiftDict().map((c) => ({ ...c })));
  const acts = [
    ['shiftcodes.save', { codes: [...codes, { code: 'KS', label: 'Kısa gün', start: '08:00', end: '14:30', kind: 'shift' }] }],
    ['swap.rules', { max_cont: 24, max_gap: 5, rest: 16, leave_wknd: 5 }],
    ['holidays.save', { date: '2027-03-03', name: 'Deneme tatili' }],
    ['rosters.cfg.save', { month_split: true }], ['gsync.get', {}], ['names.list', {}],
  ];
  for (const [x, d] of acts) { const r = await err(e, x, d); check(!r, 'sorumlu: ' + x, r); check(!!(await err(m, x, d)), 'üye yapamaz: ' + x); }
  check((await call(e, 'rosters.cfg.get')).admin.month_split === true, 'ayar kaydedildi');
  check((await call(e, 'rules.get')).holidays.some((h) => h.date === '2027-03-03'), 'tatil eklendi');
  const g = await call(e, 'side.get', { month: '2027-01' });
  check(g.can_admin && g.rosters.length > 0, 'sorumlu tarafları düzenleyebilir');
  if (g.sides.length) check(!(await err(e, 'side.settings', { sides: g.sides, since: g.since || '' })), 'sorumlu: side.settings');
  // Yönetim yetkileri yöneticide kalır
  for (const [x, d] of [['admin.users', {}], ['settings.get', {}], ['settings.save', { org_name: 'x' }], ['roles.list', {}], ['backup.list', {}], ['gsync.source.mask', { id: 1, mode: 'none' }], ['names.link', { user_id: adminId, name: 'Baska Biri' }],
    ['admin.user.save', { id: users[0].id, name: 'X Y', role: 'admin' }]]) check(!!(await err(e, x, d)), 'sorumluya kapalı: ' + x);
  const sheet = (x) => 'https://docs.google.com/spreadsheets/d/' + x.repeat(44) + '/edit';
  const ht = (await call(a, 'gsync.source.save', { name: 'Deneme hasta tablosu', sheet: sheet('h'), purpose: 'tablo' })).id;
  for (const [x, d] of [['gsync.source.delete', { id: ht }], ['gsync.source.tabs', { id: ht, tabs: [] }], ['gsync.source.save', { id: ht, name: 'Baska', sheet: sheet('k') }], ['gsync.source.save', { name: 'Ayni', sheet: sheet('h'), purpose: 'nobet' }], ['gsync.save', { new_token: 1 }]])
    check(!!(await err(e, x, d)), 'hasta tablosu / anahtar sorumluya kapalı: ' + x);
  const nt = (await call(e, 'gsync.source.save', { name: 'Deneme nöbet tablosu', sheet: sheet('n'), purpose: 'nobet' })).id;
  check(!(await err(e, 'gsync.source.delete', { id: nt })), 'sorumlu nöbet tablosu ekleyip kaldırabilir');
  await call(a, 'gsync.source.delete', { id: ht });
  await call(a, 'holidays.save', { date: '2027-03-03', name: '' });
  await call(a, 'rosters.cfg.save', { month_split: false });
  // Ekran
  await e.reload(); await e.waitForFunction(() => S.me);
  await e.evaluate(() => { location.hash = '#/yonetim/ayarlar/nobet'; }); // eski bağlantı sorumluyu kendi sayfasına götürür
  await e.waitForFunction(() => location.hash === '#/yonetim/nobet' && document.querySelector('#rulesCard') && !document.querySelector('.set-form .skel'), null, { timeout: 15000 });
  const heads = await e.$$eval('.set-form h3', (x) => x.map((h) => h.textContent.trim()));
  check(['Nöbet kodları', 'Gereken nöbetçi sayıları', 'Resmî tatiller ve bayramlar', 'Liste adları ve hesaplar', 'Nöbet kuralları'].every((h) => heads.some((t) => t.includes(h))), 'Nöbet ayarları sayfası', heads);
  check(await e.locator('#sidebar a[href="#/yonetim/nobet"]').count() === 1 && await e.locator('#sidebar a[href="#/yonetim/kullanicilar"]').count() === 0, 'menüde Nöbet ayarları var, Kullanıcılar yok');
  await e.waitForTimeout(600);
  await e.screenshot({ path: path.join(OUT, 'sorumlu-ayar.png'), fullPage: true });
  check(await e.locator('.rs-fold').count() >= 7 && await e.locator('.set-form > .card').count() === 0 && await e.locator('.rs-fold[open]').count() === 0, 'bölümler kapalı başlıklar hâlinde');
  await e.locator('.rs-fold > summary', { hasText: 'Nöbet kodları' }).click();
  check(await e.locator('#codesBox').isVisible(), 'bölüm tıklayınca açılıyor');
  await e.locator('.rs-fold > summary', { hasText: 'Diğer' }).click();
  check(!(await e.locator('[data-form=roster-settings] button[type=submit]').isVisible()), 'değişiklik yokken kaydet çubuğu görünmüyor');
  const ms = e.locator('[data-form=roster-settings] input[name=month_split]'); const ms0 = await ms.isChecked();
  await ms.setChecked(!ms0, { force: true });
  await e.locator('[data-form=roster-settings] button[type=submit]').click();
  await e.waitForFunction(() => /Nöbet ayarları kaydedildi/.test(document.body.textContent));
  await e.evaluate((v) => api('rosters.cfg.save', { month_split: v ? 1 : 0 }), ms0); // eski değer geri
  const t = await open(`editor${stamp}@ornek.com`, 'DenemeYeni34', true);
  await t.goto(BASE + '#/yonetim/nobet'); await t.waitForFunction(() => document.querySelector('#rulesCard') && !document.querySelector('.set-form .skel'), null, { timeout: 15000 });
  check(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'telefonda taşma yok');
  await t.screenshot({ path: path.join(OUT, 'sorumlu-ayar-tel.png') });
  await a.evaluate(() => { location.hash = '#/yonetim/nobet'; });
  await a.waitForFunction(() => location.hash === '#/yonetim/ayarlar/nobet' && document.querySelector('#gsCard'));
  check(true, 'yönetici Ayarlar › Nöbet’e yönlenir');
  // Açılışta oturum anahtarı uyuşmazsa (419) sayfa bir kez yenilenir; sürerse hata ekranı (sonsuz yenileme yok)
  for (const [n, ok] of [[2, true], [99, false]]) {
    const c = await browser.newContext({ serviceWorkers: 'block' }); const p = await c.newPage(); let k = 0, nav = 0;
    p.on('framenavigated', () => { nav++; });
    await p.route('**/api.php?action=boot*', (r) => (k++ < n ? r.fulfill({ status: 419, contentType: 'application/json', body: '{"ok":false,"error":"Oturum süresi doldu."}' }) : r.continue()));
    await p.goto(BASE);
    const seen = await p.locator(ok ? '[data-form=login]' : '[data-act=reload]').waitFor({ timeout: 10000 }).then(() => true, () => false);
    await p.waitForTimeout(800);
    check(seen && nav === 2, ok ? 'açılışta 419: sayfa kendini bir kez yeniledi, giriş ekranı geldi' : 'sürekli 419: tek yenileme, sonra hata ekranı', { seen, nav });
    await c.close();
  }
} catch (x) { errors.push(String(x.stack || x)); }
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('\nTÜM KONTROLLER GEÇTİ');
