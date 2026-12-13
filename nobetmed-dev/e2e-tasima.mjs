// Birim değiştirme (4.63.0) — uydurma verilerle.
import { fileURLToPath } from 'node:url'; // Windows'ta da doğru yol (pathname /D:/… verir)
// e2e.mjs, e2e-features.mjs, e2e-tenant.mjs SONRASI aynı sitede çalışır (sistem yöneticisi orada açılır):
//   node e2e-tasima.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
// Kurgu: sistem yöneticisi iki hastanede üç birim açar (Kaynak Servis, Hedef Servis — aynı hastane; Uzak Servis — başka hastane).
//  1) Kişi Hesabım › Birim değiştir'den kodu girer, istek gönderir; eski birimi çalışmaya devam eder; yeni birim yöneticisi onaylar →
//     hesap taşınır (şifre, telefon, tercih, fotoğraf, abonelik), eski oturum kapanır, eski birimde "Ayrıldı → Hedef Servis" arşivi.
//  2) Yönetici kişiyi birimden çıkarır → kişi "birim bekleniyor" ekranını görür (birim içeriği kapalı), şifresini değiştirir,
//     başka hastanenin davet bağlantısıyla istek gönderir; ret gerekçesi görünür; yeniden istek → onay → yeni hastanede.
//  3) Korumalar: tek yönetici, kendi birimi, geçersiz kod, kapalı kayıt + davet, şablon kodu, yetkisiz uçlar, aynı ad, kayıt formu.
//  4) Geri alma, birim bekleyen hesabın kendini silmesi, süre dolunca silinme, sistem yöneticisinin elle taşıması.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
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
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(`[${tag}] console: ${m.text()}`); });
  return { c, p };
}
const call = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y), [a, d]);
const err = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y).then(() => 'kabul', (e) => e.message), [a, d]);
const php = (code, tk) => execFileSync('php', ['-r', `require '${path.join(SITE, 'inc/bootstrap.php')}'; ${code}`], { encoding: 'utf8', env: { ...process.env, ...(tk ? { NM_TENANT: tk } : {}) } });
const expectText = async (p, t, timeout = 10000) => { try { await p.getByText(t, { exact: false }).first().waitFor({ timeout }); } catch (e) { await p.screenshot({ path: path.join(OUT, 'FAIL-tasima.png') }); console.log('BODY:', (await p.locator('body').innerText()).slice(0, 1200)); throw e; } };
async function loginForm(p, email, pw) {
  await p.goto(BASE);
  await p.locator('[data-form=login]').waitFor();
  await p.fill('[data-form=login] [name=email]', email);
  await p.fill('[data-form=login] [name=password]', pw);
  await p.click('[data-form=login] button[type=submit]');
}
async function login(p, email, pw) {
  await loginForm(p, email, pw);
  await p.waitForFunction(() => typeof S !== 'undefined' && S.me, null, { timeout: 15000 });
  if (await p.evaluate(() => S.me.must_change)) {
    await call(p, 'me.password', { password: pw + 'x' });
    await p.reload(); await p.waitForFunction(() => typeof S !== 'undefined' && S.me && !S.me.must_change);
    return pw + 'x';
  }
  return pw;
}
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
const tq = (tk, sql) => JSON.parse(php(`echo json_encode(all(${JSON.stringify(sql)}));`, tk) || '[]');

try {
  // ---- Hazırlık: sistem yöneticisi, iki hastane, üç birim, birim yöneticileri ----
  const sa = JSON.parse(php(`$u = m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1'); $u['last'] = (int)m_setting('totp_last_' . $u['id'], '0'); echo json_encode($u);`));
  const SA = await ctx('sistem');
  await SA.p.goto(BASE);
  await call(SA.p, 'sa.login', { email: sa.email, password: 'SistemSifre123' });
  while (Math.floor(Date.now() / 30000) + 1 <= sa.last) await new Promise((r) => setTimeout(r, 1000));
  await call(SA.p, 'sa.totp', { code: totpAt(sa.totp_secret, Math.floor(Date.now() / 30000) + 1) });
  const h1 = (await call(SA.p, 'sa.hospital.save', { name: 'Geçiş Eğitim Hastanesi' })).id;
  const h2 = (await call(SA.p, 'sa.hospital.save', { name: 'Geçiş Şehir Hastanesi' })).id;
  const K = (await call(SA.p, 'sa.tenant.save', { hospital_id: h1, name: 'Kaynak Servis' })).key;
  const D = (await call(SA.p, 'sa.tenant.save', { hospital_id: h1, name: 'Hedef Servis' })).key;
  const E = (await call(SA.p, 'sa.tenant.save', { hospital_id: h2, name: 'Uzak Servis' })).key;
  const mk = async (key, name, email) => (await call(SA.p, 'sa.tenant.admin', { key, name, email })).password;
  const pK = await mk(K, 'Oya Kurt', 'oya@gecis.test');
  const pD = await mk(D, 'Levent Su', 'levent@gecis.test');
  const pE = await mk(E, 'Nazlı Er', 'nazli@gecis.test');
  const AK = await ctx('kaynak-yon'); const pwK = await login(AK.p, 'oya@gecis.test', pK);
  const AD = await ctx('hedef-yon'); await login(AD.p, 'levent@gecis.test', pD);
  const AE = await ctx('uzak-yon'); await login(AE.p, 'nazli@gecis.test', pE);
  // Kaynak birimin kişileri
  const add = async (name, email) => (await call(AK.p, 'admin.user.save', { name, email, role: 'member', status: 'active', password: 'GecisSifre1' })).id;
  const idDeniz = await add('Deniz Aksoy', 'deniz@gecis.test');
  const idEce = await add('Ece Tan', 'ece@gecis.test');
  const idSelin = await add('Selin Koç', 'selin@gecis.test');
  const idMert = await add('Mert Ay', 'mert@gecis.test');
  const idCan = await add('Can Yurt', 'can@gecis.test');
  for (const a of [AK, AD, AE]) await call(a.p, 'settings.save', { registration: 'approval' }).catch(() => {});
  await call(AD.p, 'admin.user.save', { name: 'Can Yurt', email: 'canyurt@gecis.test', role: 'member', status: 'active', password: 'GecisSifre1' });
  step(`hazırlık: 2 hastane, 3 birim (${K}, ${D}, ${E}), yöneticiler ve 5 kişi`);

  // ---- 1) Kişi isteği → yeni birim onayı ----
  const P = await ctx('deniz', true);
  const pwDeniz = await login(P.p, 'deniz@gecis.test', 'GecisSifre1');
  await call(P.p, 'me.update', { phone: '0532 111 22 33', notify_mode: 'digest' });
  // fotoğraf (dosya + kayıt) — taşınınca yeni birimin klasörüne kopyalanmalı
  const avName = 'a1b2c3d4e5f60718.png';
  const kUp = path.join(SITE, 'uploads/b', K, 'avatars'); fs.mkdirSync(kUp, { recursive: true });
  fs.copyFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixture.png'), path.join(kUp, avName));
  php(`q('UPDATE users SET avatar = ? WHERE id = ?', ['${avName}', ${idDeniz}]);`, K);
  // açık değişim teklifi: taşınınca kapanmalı
  php(`q("INSERT INTO swap_requests (roster_id, kind, from_user, from_name, from_date, from_code, to_name, status, created_at) VALUES (1, 'swap', ${idDeniz}, 'Deniz Aksoy', '2030-01-05', 'N', 'Ece Tan', 'pending', ?)", [now()]);`, K);
  const subBefore = JSON.parse(php(`require '${path.join(SITE, 'inc/billing.php')}'; echo json_encode(bl_sub('${K}#u${idDeniz}'));`));
  await P.p.goto(BASE + '#/profil/birim');
  await P.p.locator('[data-form=mv-check]').waitFor();
  const own = await err(P.p, 'move.check', { code: K });
  if (!/şu anki biriminiz/.test(own)) fail('kendi birimi kabul edildi: ' + own);
  const bad = await err(P.p, 'move.check', { code: 'yokyok99' });
  if (!/bulunamadı/.test(bad)) fail('geçersiz kod: ' + bad);
  const tpl = await err(P.p, 'move.check', { code: 'zzsg' });
  if (!/bulunamadı/.test(tpl)) fail('ayar şablonu hedef olabildi: ' + tpl);
  for (const a of ['move.incoming', 'move.release', 'move.decide']) if ((await err(P.p, a, { id: 1 })) === 'kabul') fail('üye yönetici ucunu kullandı: ' + a);
  // önce başka birime istek, sonra asıl birime: yenisi eskisinin yerine geçer
  await call(P.p, 'move.request', { code: E });
  await call(P.p, 'move.request', { code: D });
  const rq0 = JSON.parse(php(`echo json_encode(m_all('SELECT dst_tkey, status FROM mv_requests WHERE src_uid = ? AND src_tkey = ? ORDER BY id', [${idDeniz}, '${K}']));`));
  if (rq0.length !== 2 || rq0[0].status !== 'cancelled' || rq0[1].status !== 'pending' || rq0[1].dst_tkey !== D) fail('yeni istek eskisinin yerine geçmedi: ' + JSON.stringify(rq0));
  // ekranda bekleyen istek görünür; geri alınca form döner
  await P.p.goto(BASE + '#/profil/birim'); await P.p.reload();
  await expectText(P.p, 'Geçiş isteğiniz bekliyor');
  await expectText(P.p, 'Hedef Servis');
  await P.p.click('[data-act=mv-cancel]');
  await P.p.click('.modal [data-ok]');
  await P.p.locator('[data-form=mv-check]').waitFor();
  if (JSON.parse(php(`echo json_encode(m_one("SELECT COUNT(*) n FROM mv_requests WHERE status = 'pending' AND src_uid = ? AND src_tkey = ?", [${idDeniz}, '${K}']));`)).n != 0) fail('geri alınan istek bekliyor');
  await P.p.fill('[data-form=mv-check] [name=code]', `  ${D.toUpperCase()} `);
  await P.p.click('[data-form=mv-check] button[type=submit]');
  await expectText(P.p, 'Hedef Servis');
  await expectText(P.p, 'Taşınanlar');
  await P.p.click('[data-act=mv-send]');
  await P.p.click('.modal [data-ok]');
  await expectText(P.p, 'Geçiş isteğiniz bekliyor');
  const mvRows = JSON.parse(php(`echo json_encode(m_all("SELECT dst_tkey, status FROM mv_requests WHERE src_uid = ${idDeniz} ORDER BY id"));`));
  if (mvRows.length !== 3 || mvRows.slice(0, 2).some((r) => r.status !== 'cancelled') || mvRows[2].status !== 'pending' || mvRows[2].dst_tkey !== D) fail('istek kayıtları: ' + JSON.stringify(mvRows));
  if ((await err(P.p, 'counts')) !== 'kabul') fail('istek beklerken eski birim çalışmıyor');
  if ((await err(AE.p, 'move.decide', { id: (await call(AD.p, 'move.incoming')).items[0].id, ok: true })) === 'kabul') fail('başka birimin isteği onaylanabildi');
  if ((await call(AE.p, 'move.incoming')).items.length) fail('geri alınan istek hâlâ görünüyor');
  await P.p.screenshot({ path: path.join(OUT, 'mv-istek-mobil.png'), fullPage: true });
  step('istek: kod (boşluk / büyük harf) çözüldü, hedef ve taşınanlar gösterildi; tek bekleyen istek; eski birim çalışıyor; kendi birimi / geçersiz / şablon kodu ve yetkisiz uçlar reddedildi');

  // Hedef birim yöneticisi: Kullanıcılar sayfasında istek kartı + birim kodu, rozet
  const cnt = (await call(AD.p, 'counts')).counts;
  if (!(cnt.pending_users >= 1)) fail('onay bekleyen sayısına geçiş isteği eklenmedi');
  await AD.p.goto(BASE + '#/yonetim/kullanicilar');
  await AD.p.locator('#mvIn .mv-inc-r', { hasText: 'Deniz Aksoy' }).waitFor({ timeout: 15000 });
  if (!(await AD.p.locator('#mvIn', { hasText: D }).count())) fail('birim kodu görünmüyor');
  await AD.p.screenshot({ path: path.join(OUT, 'mv-yonetici-istek.png'), fullPage: true });
  await AD.p.locator('#mvIn .mv-inc-r', { hasText: 'Deniz Aksoy' }).locator('[data-act=mv-ok]').click();
  await AD.p.locator('#mvOkF').waitFor();
  await AD.p.click('.modal button[form=mvOkF]');
  await expectText(AD.p, 'biriminize katıldı');
  // Eski oturum kapandı, giriş ekranında bilgi
  await P.p.reload();
  await P.p.locator('[data-form=login]').waitFor();
  await expectText(P.p, 'Hedef Servis · Geçiş Eğitim Hastanesi birimine taşındı');
  await P.p.fill('[data-form=login] [name=email]', 'deniz@gecis.test');
  await P.p.fill('[data-form=login] [name=password]', pwDeniz);
  await P.p.click('[data-form=login] button[type=submit]');
  await P.p.waitForFunction(() => typeof S !== 'undefined' && S.me, null, { timeout: 15000 });
  const me = await P.p.evaluate(() => ({ me: S.me, t: S.tenant }));
  if (me.t.name !== 'Hedef Servis') fail('yeni birime girilmedi: ' + JSON.stringify(me.t));
  if (me.me.phone !== '0532 111 22 33' || me.me.notify_mode !== 'digest' || !me.me.avatar || me.me.role !== 'member') fail('taşınan alanlar: ' + JSON.stringify(me.me));
  const nb = await call(P.p, 'notif.list', {});
  if (!JSON.stringify(nb).includes('Yeni biriminize hoş geldiniz')) fail('hoş geldiniz bildirimi yok');
  if (!fs.readdirSync(path.join(SITE, 'uploads/b', D, 'avatars')).some((f) => /\.png$/.test(f)) || fs.existsSync(path.join(kUp, avName))) fail('fotoğraf yeni birime taşınmadı / eskisi kaldı');
  // Eski birimde arşiv
  const kRow = tq(K, `SELECT status, email, password_hash, phone, avatar, left_to FROM users WHERE id = ${idDeniz}`)[0];
  if (kRow.status !== 'left' || !/@ayrildi\.invalid$/.test(kRow.email) || kRow.password_hash || kRow.phone || kRow.avatar || !/Hedef Servis/.test(kRow.left_to)) fail('eski birim arşivi: ' + JSON.stringify(kRow));
  if (tq(K, `SELECT user_id FROM presence WHERE user_id = ${idDeniz}`).length) fail('ayrılan kişi eski birimde çevrimiçi görünüyor');
  const sw = tq(K, `SELECT status FROM swap_requests WHERE from_user = ${idDeniz}`)[0];
  if (!sw || sw.status !== 'cancelled') fail('açık değişim teklifi kapanmadı: ' + JSON.stringify(sw));
  const dir = php(`echo nm_dir_find('deniz@gecis.test')['tkey'] ?? '';`).trim();
  if (dir !== D) fail('e-posta dizini yeni birimi göstermiyor: ' + dir);
  const dId = (await P.p.evaluate(() => S.me.id));
  const subs = JSON.parse(php(`require '${path.join(SITE, 'inc/billing.php')}'; echo json_encode([bl_sub('${K}#u${idDeniz}'), bl_sub('${D}#u${dId}')]);`));
  if (subBefore.updated_at && (subs[1].status !== subBefore.status || subs[0].status !== 'none' || subs[0].acct !== 'moved')) fail('abonelik taşınmadı: ' + JSON.stringify(subs));
  // Eski birimde yönetici: Ayrılanlar sekmesi ve bildirim
  await AK.p.goto(BASE + '#/yonetim/kullanicilar'); await AK.p.reload();
  await AK.p.locator('[data-act=u-filter][data-f=gone]').click();
  await AK.p.locator('tr', { hasText: 'Deniz Aksoy' }).locator('text=Ayrıldı → Hedef Servis').waitFor();
  if (await AK.p.locator('tr', { hasText: 'Deniz Aksoy' }).locator('text=ayrildi.invalid').count()) fail('arşiv kaydında yer tutucu e-posta görünüyor');
  const nbK = await call(AK.p, 'notif.list', {});
  if (!JSON.stringify(nbK).includes('Birimden ayrıldı: Deniz Aksoy')) fail('eski birim yöneticisine bilgi gitmedi');
  if (JSON.stringify(await call(P.p, 'admin.users').catch(() => ({}))).includes('Kaynak')) fail('yeni hesaptan eski birim görünüyor');
  await AK.p.screenshot({ path: path.join(OUT, 'mv-ayrilanlar.png'), fullPage: true });
  step(`onay: hesap Hedef Servis’e taşındı (şifre, telefon, e-posta tercihi, fotoğraf${subBefore.updated_at ? ', abonelik ' + subBefore.status : ''}); eski oturum kapandı ve giriş ekranında bilgi; eski birimde “Ayrıldı → Hedef Servis” arşivi (kişisel alanlar silindi), açık teklif kapandı, yöneticiye bilgi`);

  // ---- 2) Birimden çıkar → birim bekleniyor → başka hastane ----
  await AK.p.locator('[data-act=u-filter][data-f=all]').click();
  await AK.p.locator('tr', { hasText: 'Ece Tan' }).locator('[data-act=u-menu]').click();
  await AK.p.locator('.menu').getByText('Birimden çıkar').click();
  await AK.p.click('.modal [data-ok]');
  await expectText(AK.p, 'hesabı korunuyor');
  const W = await ctx('ece', true);
  await loginForm(W.p, 'ece@gecis.test', 'GecisSifre1');
  await W.p.locator('.mv-wait').waitFor({ timeout: 15000 });
  await expectText(W.p, 'hesabınız bir birim bekliyor');
  if ((await err(W.p, 'counts')) === 'kabul' || (await err(W.p, 'rosters.list')) === 'kabul' || (await err(W.p, 'people.list')) === 'kabul') fail('birim bekleyen kişi birim içeriğine erişti');
  const ow = await W.p.evaluate(() => document.documentElement.scrollWidth);
  if (ow > 390) fail('bekleme ekranı telefonda taşıyor: ' + ow);
  await W.p.screenshot({ path: path.join(OUT, 'mv-bekleme-mobil.png'), fullPage: true });
  // şifre değiştir (geçici şifre zorunlu değişikliği bekleme ekranında da yapılabilir)
  await W.p.locator('details', { hasText: 'Şifremi değiştir' }).locator('summary').click();
  await W.p.fill('[data-form=mv-pw] [name=current]', 'GecisSifre1');
  await W.p.fill('[data-form=mv-pw] [name=password]', 'EceYeniSifre1');
  await W.p.fill('[data-form=mv-pw] [name=password2]', 'EceYeniSifre1');
  await W.p.click('[data-form=mv-pw] button[type=submit]');
  await expectText(W.p, 'Şifreniz değiştirildi');
  // Uzak Servis kayda kapalı: kod tek başına yetmez, davet bağlantısı gerekir
  await call(AE.p, 'settings.save', { registration: 'closed' });
  const closed = await err(W.p, 'move.check', { code: E });
  if (!/kapalı/.test(closed)) fail('kayda kapalı birime koddan istek: ' + closed);
  const inv = await call(AE.p, 'invites.general', { days: 30 });
  await W.p.fill('[data-form=mv-check] [name=code]', inv.invite.url);
  await W.p.click('[data-form=mv-check] button[type=submit]');
  await expectText(W.p, 'Uzak Servis');
  await expectText(W.p, 'başka hastane');
  await W.p.click('[data-act=mv-send]');
  await W.p.click('.modal [data-ok]');
  await expectText(W.p, 'Geçiş isteğiniz bekliyor');
  // ret → gerekçe görünür
  const eReq = (await call(AE.p, 'move.incoming')).items.find((r) => r.name === 'Ece Tan');
  if (!eReq || !/Kaynak Servis/.test(eReq.from) || !eReq.invite) fail('gelen istek: ' + JSON.stringify(eReq));
  await call(AE.p, 'move.decide', { id: eReq.id, ok: false, reason: 'Kadro dolu' });
  await W.p.click('[data-act=mv-refresh]');
  await expectText(W.p, 'Kadro dolu');
  // yeniden istek → onay
  await call(W.p, 'move.request', { code: inv.invite.url });
  const eReq2 = (await call(AE.p, 'move.incoming')).items.find((r) => r.name === 'Ece Tan');
  await call(AE.p, 'move.decide', { id: eReq2.id, ok: true, role: 'editor' });
  await W.p.reload();
  await W.p.locator('[data-form=login]').waitFor();
  await expectText(W.p, 'Uzak Servis · Geçiş Şehir Hastanesi birimine taşındı');
  await W.p.fill('[data-form=login] [name=email]', 'ece@gecis.test');
  await W.p.fill('[data-form=login] [name=password]', 'EceYeniSifre1');
  await W.p.click('[data-form=login] button[type=submit]');
  await W.p.waitForFunction(() => typeof S !== 'undefined' && S.me, null, { timeout: 15000 });
  const ece = await W.p.evaluate(() => ({ t: S.tenant, role: S.me.role }));
  if (ece.t.name !== 'Uzak Servis' || ece.t.hospital !== 'Geçiş Şehir Hastanesi' || ece.role !== 'editor') fail('başka hastaneye geçiş: ' + JSON.stringify(ece));
  const invUses = tq(E, `SELECT uses FROM invites WHERE token = '${inv.invite.url.match(/davet=([^&]+)/)[1]}'`)[0];
  if (+invUses.uses !== 1) fail('davet kullanımı sayılmadı: ' + JSON.stringify(invUses));
  step('birimden çıkar: hesap korundu, bekleme ekranı (içerik kapalı, telefonda taşmıyor), şifre değişti; kayda kapalı birime yalnız davetle; ret gerekçesi kişiye göründü; yeniden istek + onay → başka hastane, seçilen yetkiyle');

  // ---- 3) Korumalar ----
  // 5.9.3: sistem yöneticisi her birimin yöneticisi sayılır; birimin tek yöneticisi de birim değiştirmek isteyebilir (istek geri alınır)
  const lastAdm = await err(AK.p, 'move.request', { code: D });
  if (/tek yöneticisi/.test(lastAdm)) fail('sistem yöneticisi varken birimin tek yöneticisi istek gönderemedi: ' + lastAdm);
  if (lastAdm === 'kabul') await call(AK.p, 'move.cancel');
  if (!/Kendinizi/.test(await err(AK.p, 'move.release', { id: await AK.p.evaluate(() => S.me.id) }))) fail('yönetici kendini birimden çıkarabildi');
  const CN = await ctx('can');
  await login(CN.p, 'can@gecis.test', 'GecisSifre1');
  await call(CN.p, 'move.request', { code: D });
  const cReq = (await call(AD.p, 'move.incoming')).items.find((r) => r.name === 'Can Yurt');
  const same = await err(AD.p, 'move.decide', { id: cReq.id, ok: true });
  if (!/aynı adla/.test(same)) fail('aynı adlı hesap varken taşındı: ' + same);
  if (tq(K, `SELECT status FROM users WHERE id = ${idCan}`)[0].status !== 'active') fail('başarısız onayda eski hesap bozuldu');
  if (tq(D, "SELECT COUNT(*) n FROM users WHERE email = 'can@gecis.test'")[0].n !== 0) fail('başarısız onayda hedefte hesap kaldı');
  await call(AD.p, 'move.decide', { id: cReq.id, ok: false });
  // kayıt formu: başka birimdeki e-posta → Birim değiştir yönlendirmesi
  const RG = await ctx('kayit');
  await RG.p.goto(BASE + '?b=' + D);
  await RG.p.waitForFunction(() => typeof api === 'function');
  const regE = await err(RG.p, 'auth.register', { name: 'Deneme Kişi', email: 'selin@gecis.test', password: 'GecisSifre1' });
  if (!/Birim değiştir/.test(regE)) fail('kayıtta yönlendirme yok: ' + regE);
  step('korumalar: birimin tek yöneticisi (sistem yöneticisi varken) istek gönderebilir; hedefte aynı ad varsa onay olmaz ve iki taraf bozulmaz; kayıt formu “Birim değiştir”e yönlendirir');

  // ---- 4) Geri al, kendini silme, süre dolması, sistem yöneticisi ----
  await call(AK.p, 'move.release', { id: idSelin });
  await call(AK.p, 'move.restore', { id: idSelin });
  if (tq(K, `SELECT status FROM users WHERE id = ${idSelin}`)[0].status !== 'active') fail('geri alınamadı');
  await call(AK.p, 'move.release', { id: idMert });
  const MT = await ctx('mert');
  await loginForm(MT.p, 'mert@gecis.test', 'GecisSifre1');
  await MT.p.locator('.mv-wait').waitFor({ timeout: 15000 });
  await MT.p.locator('details', { hasText: 'Verilerim' }).locator('summary').click();
  await MT.p.click('[data-act=mv-del]');
  await MT.p.fill('.modal [name=pw]', 'yanlis-sifre');
  await MT.p.click('.modal [data-ok]');
  await expectText(MT.p, 'Şifre hatalı');
  await MT.p.click('[data-act=mv-del]');
  await MT.p.fill('.modal [name=pw]', 'GecisSifre1');
  await MT.p.click('.modal [data-ok]');
  await MT.p.locator('[data-form=login]').waitFor();
  if (tq(K, `SELECT COUNT(*) n FROM users WHERE id = ${idMert}`)[0].n !== 0 || php("echo nm_dir_find('mert@gecis.test') ? 'var' : 'yok';").trim() !== 'yok') fail('kendini silme olmadı');
  // süre dolunca silinme (görev)
  await call(AK.p, 'move.release', { id: idCan });
  php(`q('UPDATE users SET left_at = ? WHERE id = ${idCan}', [date('Y-m-d H:i:s', time() - 181 * 86400)]); set_setting('jobs_last', '0');`, K);
  execFileSync('php', [path.join(SITE, 'cron.php'), '--tenant=' + K, '--force'], { encoding: 'utf8' });
  if (tq(K, `SELECT COUNT(*) n FROM users WHERE id = ${idCan}`)[0].n !== 0) fail('180 günü geçen bekleyen hesap silinmedi');
  // sistem yöneticisi elle taşır (panelden)
  await SA.p.goto(BASE + '#/sistem/gecis'); await SA.p.reload();
  await SA.p.locator('[data-form=mv-sa]').waitFor({ timeout: 15000 });
  await SA.p.fill('[data-form=mv-sa] [name=email]', 'selin@gecis.test');
  await SA.p.selectOption('[data-form=mv-sa] [name=to]', E);
  await SA.p.click('[data-form=mv-sa] button[type=submit]');
  await SA.p.click('.modal [data-ok]');
  await expectText(SA.p, 'Selin Koç → Uzak Servis');
  if (php("echo nm_dir_find('selin@gecis.test')['tkey'] ?? '';").trim() !== E) fail('sistem yöneticisi taşıması olmadı');
  const SL = await ctx('selin');
  await login(SL.p, 'selin@gecis.test', 'GecisSifre1');
  if ((await SL.p.evaluate(() => S.tenant.name)) !== 'Uzak Servis') fail('taşınan kişi yeni birime girmedi');
  const ov = JSON.stringify(await call(SA.p, 'sa.move.list'));
  if (!/Taşındı|done/.test(ov)) fail('sistem panelinde geçiş listesi');
  await SA.p.screenshot({ path: path.join(OUT, 'mv-sistem.png'), fullPage: true });
  step('geri al çalıştı; birim bekleyen hesap şifresiyle kendini sildi (yanlış şifre reddedildi); 180 gün dolan hesap görevle silindi; sistem yöneticisi panelden taşıdı');
} catch (e) {
  fail('beklenmeyen hata: ' + (e && e.stack || e));
}
await browser.close();
if (errors.length) { console.log('HATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('e2e-tasima: TAMAM');
