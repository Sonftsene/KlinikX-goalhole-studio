// Bildirim bağlantısı: çıkış yapıp aynı kişi yeniden girince kendiliğinden geri gelir; başkası girince gelmez;
// kişi kendisi kapattıysa gelmez. Apple cihazında (ana ekran uygulaması dahil) her push görünür bildirim gösterilir (4.66.19).
// e2e.mjs SONRASI aynı sitede çalışır (php -S ile, 127.0.0.1):
//   node e2e-pushcikis.mjs http://127.0.0.1:8240/ <çıktı klasörü>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:8240/';
const OUT = process.argv[3] || '.';
const errors = [];
const step = (s) => console.log('✓', s);
const fail = (s) => { errors.push(s); console.log('✗', s); };

// 1) sw.js mustShowAlways: kimlik yazısına göre Apple cihazı tanınır
const swSrc = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../nobetmed/sw.js'), 'utf8');
const fnSrc = /function mustShowAlways\(\) \{[\s\S]*?\n\}/.exec(swSrc)[0];
const must = (ua, vendor = '') => new Function('self', fnSrc + '; return mustShowAlways();')({ navigator: { userAgent: ua, vendor } });
const UA = {
  iphoneApp: ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', 'Apple Computer, Inc.', true],
  iphoneAppNoVendor: ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', '', true],
  ipadApp: ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)', 'Apple Computer, Inc.', true],
  macSafari: ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 'Apple Computer, Inc.', true],
  androidChrome: ['Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', 'Google Inc.', false],
  winChrome: ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', 'Google Inc.', false],
  winEdge: ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', 'Google Inc.', false],
  firefox: ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0', '', false],
  macChrome: ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', 'Google Inc.', false],
};
for (const [k, [ua, v, want]] of Object.entries(UA)) if (must(ua, v) !== want) fail(`mustShowAlways(${k}) = ${!want}, beklenen ${want}`);
step('Apple cihazları (ana ekran iPhone/iPad uygulaması, Mac Safari) her push için bildirim gösterir; Android, Windows, Chrome, Edge, Firefox göstermez');

// 2) Çıkış / giriş: test tarayıcısında gerçek push servisi yok, PushManager taklit edilir (e2e-adbag ile aynı)
const fakePush = () => {
  Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
  let sub = null;
  const mk = () => { const ep = 'http://127.0.0.1:9/ep-' + Math.random().toString(36).slice(2); return { endpoint: ep, options: {}, toJSON: () => ({ endpoint: ep, keys: { p256dh: 'BPx' + 'a'.repeat(84), auth: 'b'.repeat(22) } }), unsubscribe: async () => { sub = null; return true; } }; };
  PushManager.prototype.getSubscription = async function () { return sub; };
  PushManager.prototype.subscribe = async function () { window.__subCalls = (window.__subCalls || 0) + 1; sub = mk(); return sub; };
};
const browser = await chromium.launch();
try {
  const H = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await H.grantPermissions(['notifications'], { origin: new URL(BASE).origin });
  await H.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  await H.addInitScript(fakePush);
  const p = await H.newPage();
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const call = (a, d = {}) => p.evaluate(([x, y]) => api(x, y), [a, d]);
  const login = async (email) => {
    await p.goto(BASE);
    await p.fill('[data-form=login] [name=email]', email);
    await p.fill('[data-form=login] [name=password]', 'Sifre1234');
    await p.click('[data-form=login] button[type=submit]');
    await p.waitForFunction(() => typeof S !== 'undefined' && S.me);
  };
  const logout = async () => {
    await Promise.all([p.waitForNavigation(), p.evaluate(() => logout())]);
    await p.locator('[data-form=login]').waitFor({ timeout: 10000 });
  };
  const subs = () => p.evaluate(() => window.__subCalls || 0);
  const ls = (k) => p.evaluate((x) => localStorage.getItem(x), k);
  const nag = async () => { await p.waitForTimeout(1500); return p.locator('#pushNag').count(); };

  await login('burak@test.com');
  if (!(await call('boot')).settings.push_ready) { step('sunucuda push kapalı, çıkış testleri atlandı'); } else {
    await p.evaluate(() => { ['nm-push-ep', 'nm-push-off', 'nm-push-out', 'nm-push-nag'].forEach((k) => localStorage.removeItem(k)); });
    await p.reload(); await p.waitForFunction(() => typeof S !== 'undefined' && S.me);
    await p.waitForFunction(() => window.__subCalls >= 1 && !!localStorage.getItem('nm-push-ep'), null, { timeout: 12000 }).catch(() => fail('başlangıçta bildirim bağlanmadı'));
    await p.waitForTimeout(800);
    const d0 = (await call('notif.devices')).items.length;
    if (d0 < 1) fail('başlangıçta cihaz kaydı yok');

    // a) Çıkış: sunucudaki kayıt silinir, cihaz “kişi kapattı” diye işaretlenmez
    await logout();
    if (await ls('nm-push-off')) fail('çıkış “kişi kapattı” (nm-push-off) diye işaretledi');
    if (!(await ls('nm-push-out'))) fail('çıkışta kişi (nm-push-out) saklanmadı');
    // b) Aynı kişi yeniden girer → izin sormadan, uyarısız geri gelir
    await login('burak@test.com');
    await p.waitForFunction(() => window.__subCalls >= 1 && !!localStorage.getItem('nm-push-ep'), null, { timeout: 12000 }).catch(() => fail('aynı kişi yeniden girince bildirim kendiliğinden bağlanmadı'));
    if (await nag()) fail('aynı kişi yeniden girince “bağlantı kopmuş” uyarısı çıktı');
    const d1 = (await call('notif.devices')).items.length;
    if (d1 !== d0) fail(`yeniden bağlanan cihaz sunucuya kaydedilmedi: ${d0} → ${d1}`);
    if (await ls('nm-push-out')) fail('yeniden bağlanınca nm-push-out silinmedi');
    step(`çıkış yapıp aynı kişi yeniden girince bildirim izin sormadan ve uyarısız geri geldi (cihaz ${d0} → ${d1})`);

    // c) Ortak cihaz: çıkıştan sonra başka biri girer → onun adına kendiliğinden bağlanmaz
    await logout();
    await login('ayse@test.com');
    await p.waitForTimeout(2500);
    if (await subs()) fail('ortak cihazda başka kişi girince bildirim kendiliğinden onun adına bağlandı');
    step('ortak cihazda çıkıştan sonra başka biri girince bildirim kendiliğinden bağlanmadı');
    await logout();

    // d) Kişi bu cihazda bildirimi kendisi kapattı, sonra çıkış-giriş → yine kapalı kalır
    await login('burak@test.com');
    await p.waitForFunction(() => window.__subCalls >= 1 && !!localStorage.getItem('nm-push-ep'), null, { timeout: 12000 }).catch(() => fail('burak yeniden bağlanmadı'));
    await p.evaluate(() => pushDisable());
    await logout();
    if ((await ls('nm-push-off')) !== '1') fail('kişinin kapattığı bildirim işareti çıkışta silindi');
    await login('burak@test.com');
    await p.waitForTimeout(2500);
    if (await subs()) fail('kişinin kendisi kapattığı bildirim çıkış-girişten sonra kendiliğinden açıldı');
    step('kişi bildirimi kendisi kapattıysa çıkış-girişten sonra da kapalı kaldı');
    await p.evaluate(() => { localStorage.removeItem('nm-push-off'); });
  }
  await H.close();
} catch (e) {
  fail('beklenmeyen hata: ' + e.message);
}
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('\nTümü geçti.');
