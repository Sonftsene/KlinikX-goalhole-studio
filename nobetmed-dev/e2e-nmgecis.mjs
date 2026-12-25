// NöbetMatik PRO ↔ dupcii hesapla geçiş (5.11.0) — karşı taraf: nobetmatik-gecis/deneme-site.php (sahte üyeler), uydurma veriler.
// e2e.mjs, e2e-features.mjs, e2e-tenant.mjs SONRASI aynı sitede:  node e2e-nmgecis.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8240/';
const OUT = process.argv[3] || '.';
const SITE = process.argv[4] || '.';
const PORT = +new URL(BASE).port + 1000; const NM = `http://localhost:${PORT}`;
const errors = [];
const step = (s) => console.log('✓', s);
const ok = (c, s, x = '') => { if (c) step(s); else { errors.push(s); console.log('✗', s, x); } };
const dir = path.join(OUT, 'nm-' + Date.now()); fs.mkdirSync(dir, { recursive: true });
const srv = spawn('php', ['-S', `127.0.0.1:${PORT}`, path.join(path.dirname(fileURLToPath(import.meta.url)), 'nobetmatik-gecis', 'deneme-site.php')], { env: { ...process.env, GECIS_KLASOR: dir }, stdio: 'ignore' });
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] });
let shot = null;
async function ctx(tag, mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  const p = await c.newPage(); shot = p;
  p.on('pageerror', (e) => errors.push(`[${tag}] ${e.message}`));
  return p;
}
const call = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y), [a, d]);
const err = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y).then(() => 'kabul', (e) => `${e.status}:${e.message}`), [a, d]);
const php = (code) => execFileSync('php', ['-r', `require '${path.join(SITE, 'inc/bootstrap.php').replace(/\\/g, '/')}'; ${code}`], { encoding: 'utf8' });
const ready = (p) => p.waitForFunction(() => typeof S !== 'undefined' && S.csrf);
const inApp = (p) => p.waitForFunction(() => typeof S !== 'undefined' && S.me && document.querySelector('#shell') && !location.hash.includes('nmgecis'));
function totpAt(secret, st) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = ''; for (const ch of secret) bits += abc.indexOf(ch).toString(2).padStart(5, '0');
  const ctr = Buffer.alloc(8); ctr.writeUInt32BE(st, 4);
  const h = crypto.createHmac('sha1', Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))).update(ctr).digest(); const o = h[19] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
async function dLogin(p, link, email, pw, newPw) {
  await p.goto(link); await p.fill('[data-form=login] [name=email]', email); await p.fill('[data-form=login] [name=password]', pw);
  await p.click('[data-form=login] button[type=submit]'); await p.waitForFunction(() => S.me);
  if (newPw) { await call(p, 'me.password', { password: newPw }); await p.reload(); await p.waitForFunction(() => S.me && !S.me.must_change); }
}
const nmForm = async (p, email) => { await p.fill('[name=email]', email); await p.fill('[name=sifre]', 'Deneme1234'); await p.click('button'); };
const nmMe = (p) => p.evaluate(() => { const e = document.querySelector('#ben'); return e ? { ...e.dataset } : null; });
const post = (url, key, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify(body) }).then(async (r) => [r.status, await r.json()]);

try {
  // ---- 0) Birim, üyeler ve ayar ----
  const sa = JSON.parse(php(`$u = m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1'); $u['last'] = (int)m_setting('totp_last_' . $u['id'], '0'); echo json_encode($u);`));
  const A = await ctx('sistem'); await A.goto(BASE); await ready(A);
  await call(A, 'sa.login', { email: sa.email, password: 'SistemSifre123' });
  while (Math.floor(Date.now() / 30000) + 1 <= sa.last) await new Promise((r) => setTimeout(r, 1000));
  await call(A, 'sa.totp', { code: totpAt(sa.totp_secret, Math.floor(Date.now() / 30000) + 1) });
  await call(A, 'sa.hospital.save', { name: 'Geçiş Hastanesi' });
  const hid = (await call(A, 'sa.overview')).hospitals.find((h) => h.name === 'Geçiş Hastanesi').id;
  const tn = await call(A, 'sa.tenant.save', { hospital_id: hid, name: 'Geçiş YBÜ' });
  const T = (await call(A, 'sa.overview')).hospitals.find((h) => h.id === hid).tenants.find((t) => t.key === tn.key);
  const adm = await call(A, 'sa.tenant.admin', { key: tn.key, name: 'Gül Yönetici', email: 'gul@test.com' });
  const Y = await ctx('gul'); await dLogin(Y, T.link, 'gul@test.com', adm.password, 'GulSifre1234');
  for (const [n, e, r] of [['Sema Sorumlu', 'sema@test.com', 'editor'], ['Ufuk Üye', 'ufuk@test.com', 'member']]) await call(Y, 'admin.user.save', { name: n, email: e, role: r, status: 'active', password: 'GeciciSifre123' });
  ok(!(await call(Y, 'boot')).nmg, 'başlangıçta kapalı: düğme yok');
  ok(/^403/.test(await err(Y, 'nmg.go')), 'kapalıyken uç da kapalı');
  await A.goto(BASE + '#/sistem/site'); await A.reload(); await A.locator('#nmgSaBox form').waitFor();
  await A.click('[data-act=nmg-key]'); await A.locator('#nmgKey').waitFor();
  const key = await A.inputValue('#nmgKey'); const mine = await A.inputValue('#nmgMine');
  ok(/^gcs_[a-f0-9]{48}$/.test(key) && mine.endsWith('api.php?action=gecis'), 'sistem yöneticisi ortak anahtarı oluşturdu');
  const D = BASE + 'api.php?action=gecis';
  fs.writeFileSync(path.join(dir, 'ayar.json'), JSON.stringify({ acik: true, karsi_adres: D, anahtar: key, kim: 'yonetim' }));
  await A.fill('[data-form=nmg-sa] [name=url]', NM + '/api.php?action=gecis');
  await A.locator('[data-form=nmg-sa] [name=on]').evaluate((e) => { e.checked = true; });
  await A.locator('[data-form=nmg-sa] button[type=submit]').click(); await A.waitForFunction(() => /Açık/.test(document.querySelector('#nmgSaBox .badge')?.textContent || ''));
  ok(!(await A.locator('#nmgKey').count()), 'anahtar yalnız bir kez göründü');
  await A.click('[data-act=nmg-test]'); await A.locator('[data-nmg-test]').waitFor();
  ok(/iki tarafta da hazır/.test(await A.textContent('[data-nmg-test]')), 'bağlantı denemesi: iki taraf hazır');
  await A.screenshot({ path: path.join(OUT, 'nmg-sistem.png') });

  // ---- 1) Sunucu uçları anahtarsız kapalı ----
  ok((await post(D + '&op=ping', 'yanlis', {}))[0] === 401 && (await post(NM + '/api.php?action=gecis&op=ping', 'yanlis', {}))[0] === 401, 'yanlış anahtar iki tarafta da 401');
  ok((await post(D + '&op=token', key, { code: 'a'.repeat(64) }))[0] === 400, 'uydurma kod reddedildi');

  // ---- 2) dupcii → NöbetMatik, ilk kez: onay, giriş, bağlama ----
  const P = await ctx('sema'); await dLogin(P, T.link, 'sema@test.com', 'GeciciSifre123', 'SemaSifre123'); await inApp(P);
  ok(await P.locator('.sidebar a[href="#/nmgecis/git"]').count() === 1, 'sorumlunun menüsünde “NöbetMatik’e geç” var');
  await P.click('.sidebar a[href="#/nmgecis/git"]'); await P.locator('[data-nmg-ask]').waitFor();
  await P.screenshot({ path: path.join(OUT, 'nmg-onay.png') });
  await P.click('[data-nmg-yes]'); await P.waitForURL((u) => u.port === String(PORT));
  await P.click('a.birincil'); await nmForm(P, 'selin@nm.test');
  await P.getByRole('button', { name: 'İkisi de benim, bağla' }).click();
  await P.locator('#ben').waitFor(); let me = await nmMe(P);
  ok(me.id === 'm1' && me.bag === 'Sema Sorumlu', 'hesaplar bağlandı, NöbetMatik açıldı', JSON.stringify(me));

  // ---- 3) Sonraki geçişler: tek tık, iki yönde ----
  await P.click('#gec'); // NöbetMatik tarafının bir kerelik onayı bağlarken verildi
  await inApp(P); ok(await P.evaluate(() => S.me.email) === 'sema@test.com', 'NöbetMatik → dupcii tek tıkla');
  await P.locator('[data-nmg-map]').waitFor(); await P.waitForTimeout(900); await P.screenshot({ path: path.join(OUT, 'nmg-esle.png') });
  await P.click('[data-nmg-yes]'); await P.waitForFunction(() => !document.querySelector('[data-nmg-map]'));
  ok((await call(A, 'sa.nmg')).units.length === 1, 'servis ↔ birim eşlemesi sorumlu onayıyla kaydedildi');
  await P.evaluate(() => { location.hash = '#/nmgecis/git'; }); await P.locator('#ben').waitFor();
  me = await nmMe(P); ok(me.id === 'm1' && me.servis === 's1', 'dupcii → NöbetMatik tek tıkla, eşlenen serviste');
  // oturumlar kapalıyken: karşı sitenin oturumu yeter
  await P.context().clearCookies({ name: 'nm_sid' }); await P.click('#gec'); await inApp(P);
  ok(await P.evaluate(() => S.me.email) === 'sema@test.com', 'dupcii oturumu kapalıyken şifresiz giriş');
  await P.context().clearCookies({ name: 'nm_deneme' }); await P.evaluate(() => nmgGo('liste')); await P.waitForURL(/\/liste$/);
  ok((await nmMe(P)).id === 'm1', 'NöbetMatik oturumu kapalıyken şifresiz giriş, liste sayfası');
  ok((await call(Y, 'audit.list', {})).items.some((x) => /NöbetMatik hesabıyla giriş/.test(JSON.stringify(x))), 'giriş işlem günlüğünde');

  const tfm = (x) => execFileSync('php', ['-r', `require '${path.join(SITE, 'inc/bootstrap.php').replace(/\\/g, '/')}'; ${x}`], { encoding: 'utf8', env: { ...process.env, NM_TENANT: tn.key } });
  // ---- 4) Kod tek kullanımlık; durum anahtarı olmadan bağlama yok ----
  await P.goto(BASE); await inApp(P);
  const tk = new URL((await call(P, 'nmg.go', { app: true })).url);
  const kod = tk.searchParams.get('code');
  const t1 = await post(D + '&op=token', key, { code: kod }); const t2 = await post(D + '&op=token', key, { code: kod });
  ok(t1[0] === 200 && t2[0] === 200 && t1[1].kimlik.sub === t2[1].kimlik.sub, 'aynı kod birkaç saniye içinde yinelenince aynı yanıt (telefon adresi iki kez açabiliyor)');
  tfm(`m_q("UPDATE nmg_code SET exp = ? WHERE kind = 'code2'", [time() - 1]);`);
  ok((await post(D + '&op=token', key, { code: kod }))[0] === 400, 'süre geçince aynı kod reddediliyor');
  ok(!/password|hash|"role"/.test(JSON.stringify(t1[1])) && t1[1].kimlik.sub.startsWith('d_'), 'kimlikte şifre, yetki, hesap no’su yok');
  const X = await ctx('telefon', true); await X.goto((await call(P, 'nmg.go', { app: true })).url);
  ok(/olarak devam edin/.test(await X.textContent('h1')) && !(await X.locator('#ben').count()), 'telefon uygulaması: karşıda tek onay');
  await X.click('button'); await X.locator('#ben').waitFor(); ok((await nmMe(X)).id === 'm1', 'telefon uygulamasından geçiş');
  // Aynı adres iki kez açılır (yüklü uygulama + tarayıcı) ve eski adres sonradan yeniden açılır: hata ekranı yok
  { const u2 = (await call(P, 'nmg.go', { app: true })).url;
    const X2 = await ctx('telefon2', true); await X2.goto(u2); await X2.goto(u2); await X2.click('button'); await X2.locator('#ben').waitFor(); ok((await nmMe(X2)).id === 'm1', 'geçiş adresi iki kez açılınca da girildi');
    tfm(`m_q("DELETE FROM nmg_code WHERE kind = 'code2'");`);
    await X2.goto(u2); await X2.locator('#ben').waitFor(); step('eski geçiş adresi yeniden açılınca NöbetMatik ana sayfası');
    await P.context().clearCookies({ name: 'nm_deneme' }); await P.goto(u2); await P.locator('#ben').waitFor(); ok((await nmMe(P)).id === 'm1', 'eski kodla gelen, oturumu olmayan kişi için geçiş kendiliğinden yenilendi');
    // Ters yön: NöbetMatik → dupcii aynı dönüş adresi iki kez
    let don = ''; const h = (r) => { if (/op=don&code=/.test(r.url()) && r.url().startsWith(BASE)) don = r.url(); }; P.on('request', h);
    await P.context().clearCookies({ name: 'nm_sid' }); await P.goto(NM); await P.click('#gec'); await inApp(P); P.off('request', h);
    ok(!!don, 'dönüş adresi görüldü'); await P.goto(don); await inApp(P); ok(await P.evaluate(() => S.me.email) === 'sema@test.com', 'dupcii dönüş adresi iki kez açılınca hata yok'); }
  const K = await ctx('kurban'); await dLogin(K, T.link, 'ufuk@test.com', 'GeciciSifre123', 'UfukSifre123');
  await K.goto(D + '&op=don&code=' + 'b'.repeat(64) + '&state=' + 'c'.repeat(48)); await K.getByText('Geçişin süresi doldu').waitFor();
  step('başka tarayıcının durum anahtarı reddedildi');

  // ---- 5) Üye: başlangıçta kapalı ----
  ok(!(await call(K, 'boot')).nmg && /^403/.test(await err(K, 'nmg.go')), 'üyeye düğme ve uç kapalı (yalnız yönetici ve sorumlu)');

  // ---- 6) dupcii hesabı olmayan sorumlu: eşlenen birime üyelik isteği ----
  const N = await ctx('yeni', true); await N.goto(NM + '/giris'); await nmForm(N, 'yeni.kisi@nm.test'); await N.click('#gec');
  await N.getByRole('button', { name: 'Onayla ve geç' }).click(); await N.locator('[data-act=nmg-join]').waitFor();
  await N.screenshot({ path: path.join(OUT, 'nmg-yok.png') });
  ok(await N.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'telefonda taşma yok');
  await N.click('[data-act=nmg-join]'); await N.getByText('Kaydınız alındı').waitFor();
  const nu = (await call(Y, 'admin.users')).users.find((u) => u.email === 'yeni.kisi@nm.test');
  ok(nu && nu.status === 'pending' && nu.role === 'member', 'istek yönetici onayına düştü, üye olarak');
  await N.goto(NM); await N.click('#gec'); await N.getByText('Kaydınız alındı').waitFor(); step('onaydan önce giremiyor');
  await call(Y, 'admin.user.save', { id: nu.id, name: nu.name, email: nu.email, role: 'member', status: 'active' });
  await N.goto(NM); await N.click('#gec'); await inApp(N); ok(await N.evaluate(() => S.me.email) === 'yeni.kisi@nm.test', 'onaydan sonra tek tıkla girdi');

  // ---- 7) Eşlenmemiş servis; aynı e-posta kendiliğinden birleşmez ----
  const E = await ctx('essiz'); await E.goto(NM + '/giris'); await nmForm(E, 'essiz@nm.test'); await E.click('#gec'); await E.getByRole('button', { name: 'Onayla ve geç' }).click();
  await E.getByText('henüz bir birimle eşlenmemiş').waitFor(); ok(!(await E.locator('[data-act=nmg-join]').count()), 'birim yoksa yönlendirme ekranı');
  ok(/^404/.test(await err(E, 'nmg.join')), 'eşlenmemiş servisle üyelik ucu da kapalı');
  await call(Y, 'admin.user.save', { name: 'Umay Aynı', email: 'umay@test.com', role: 'member', status: 'active', password: 'GeciciSifre123' }).catch(() => {});
  const O = await ctx('ayni'); await O.goto(NM + '/giris'); await nmForm(O, 'umay@test.com'); await O.click('#gec'); await O.getByRole('button', { name: 'Onayla ve geç' }).click();
  await O.locator('[data-act=nmg-login]').waitFor(); ok(!(await O.evaluate(() => !!S.me)), 'e-posta aynı diye hesaba girilmedi');
  ok(/zaten var/.test(await err(O, 'nmg.join')), 'aynı e-postayla ikinci hesap açılmadı');

  // ---- 8) Bağı kaldırma iki yönü de keser ----
  await P.goto(BASE + '#/profil'); await P.reload(); await inApp(P); await call(P, 'nmg.unlink');
  await P.goto(NM); ok((await nmMe(P)).bag === '', 'bağ karşıda da kalktı');
  await P.context().clearCookies({ name: 'nm_sid' }); await P.click('#gec'); await P.getByRole('button', { name: 'Onayla ve geç' }).click(); await P.locator('[data-act=nmg-login]').waitFor();
  step('bağ kalkınca hesap açılmıyor, yeniden bağlama isteniyor');
  await P.click('[data-act=nmg-login]'); await P.fill('[data-form=login] [name=email]', 'sema@test.com'); await P.fill('[data-form=login] [name=password]', 'SemaSifre123'); await P.click('[data-form=login] button[type=submit]');
  await P.locator('[data-act=nmg-link]').waitFor(); await P.screenshot({ path: path.join(OUT, 'nmg-bagla.png') });
  await P.click('[data-act=nmg-link]'); await inApp(P); await P.goto(NM); ok((await nmMe(P)).bag === 'Sema Sorumlu', 'dupcii tarafından yeniden bağlandı (iki yönlü)');

  // İki adımlı doğrulaması açık hesapta geçiş kodu atlamaz
  const tf = (x) => execFileSync('php', ['-r', `require '${path.join(SITE, 'inc/bootstrap.php').replace(/\\/g, '/')}'; ${x}`], { encoding: 'utf8', env: { ...process.env, NM_TENANT: tn.key } });
  tf("m_q(\"INSERT OR REPLACE INTO m_settings (k, v) VALUES ('tfa_mode', 'optional')\"); $u = one(\"SELECT id FROM users WHERE email = 'sema@test.com'\"); set_setting('tfa_s_' . $u['id'], 'JBSWY3DPEHPK3PXP');");
  await P.context().clearCookies({ name: 'nm_sid' }); await P.click('#gec'); await P.locator('[data-form=tfa-login]').waitFor(); ok(!(await P.evaluate(() => !!S.me)), 'iki adımlı doğrulama açık hesapta kod isteniyor');
  await P.fill('[data-form=tfa-login] [name=code]', totpAt('JBSWY3DPEHPK3PXP', Math.floor(Date.now() / 30000))); await P.click('[data-form=tfa-login] button[type=submit]'); await inApp(P); step('kodla geçiş tamamlandı');
  tf("m_q(\"INSERT OR REPLACE INTO m_settings (k, v) VALUES ('tfa_mode', 'off')\");"); await P.goto(NM);

  // ---- 9) Modül kapatma; hesap silinince bağ gider ----
  await call(A, 'sa.nmg', { do: 'save', on: false, url: NM + '/api.php?action=gecis', who: 'yonetim' });
  await P.click('#gec'); await P.getByText('şu an kapalı').waitFor(); step('sistem yöneticisi kapatınca geçiş durdu');
  await call(Y, 'admin.user.delete', { id: nu.id });
  ok(php(`echo m_val("SELECT COUNT(*) FROM nmg_acc WHERE uid = ${nu.id} AND tkey = '${tn.key}'");`).trim() === '0', 'hesap silinince bağ silindi');
} catch (e) {
  errors.push(e.message); console.log('HATA', e.message.slice(0, 900));
  for (const c of browser.contexts()) for (const p of c.pages()) console.log('  ', p.url(), (await p.evaluate(() => document.body.innerText.slice(0, 250).replace(/\n+/g, ' | ')).catch(() => '')));
}
await browser.close(); srv.kill();
console.log(errors.length ? '\n' + errors.length + ' SORUN\n' + errors.join('\n') : '\nNÖBETMATİK GEÇİŞ TESTLERİ GEÇTİ');
process.exit(errors.length ? 1 : 0);
