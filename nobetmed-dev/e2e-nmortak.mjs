// NöbetMatik PRO ↔ dupcii ortak çalışma (5.13.0): liste gönderimi, birim eşleme, aynı e-postayla bağlama — karşı taraf: nobetmatik-gecis/deneme-site.php, uydurma veriler.
// Çok birimli hazır sitede:  node e2e-nmortak.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8240/', OUT = process.argv[3] || '.', SITE = (process.argv[4] || '.').replace(/\\/g, '/');
const PORT = +new URL(BASE).port + 1000, NM = `http://localhost:${PORT}`, NA = NM + '/api.php?action=gecis', D = BASE + 'api.php?action=gecis';
const errors = [];
const step = (s) => console.log('✓', s);
const ok = (c, s, x = '') => { if (c) step(s); else { errors.push(s); console.log('✗', s, typeof x === 'string' ? x : JSON.stringify(x)); } };
const dir = path.join(OUT, 'nmo-' + Date.now()); fs.mkdirSync(dir, { recursive: true });
const srv = spawn('php', ['-S', `127.0.0.1:${PORT}`, path.join(path.dirname(fileURLToPath(import.meta.url)), 'nobetmatik-gecis', 'deneme-site.php')], { env: { ...process.env, GECIS_KLASOR: dir }, stdio: 'ignore' });
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] });
async function ctx(tag, mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  const p = await c.newPage(); p.on('pageerror', (e) => errors.push(`[${tag}] ${e.message}`)); return p;
}
const call = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y), [a, d]);
const err = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y).then(() => 'kabul', (e) => `${e.status}:${e.message}`), [a, d]);
const LOAD = "foreach (['mail','notify','push','webauthn','gsync','swaps','rules','api_extra'] as $f) require_once $GLOBALS['R'].'/inc/'.$f.'.php'; foreach (glob($GLOBALS['R'].'/inc/mod_*.php') as $f) require_once $f;";
const php = (code, tk) => execFileSync('php', ['-r', `$R = '${SITE}'; require $R.'/inc/bootstrap.php'; ${tk ? LOAD : ''} ${code}`], { encoding: 'utf8', env: { ...process.env, ...(tk ? { NM_TENANT: tk } : {}) } });
const cron = (...a) => execFileSync('php', [SITE + '/cron.php', ...a], { encoding: 'utf8' });
const inApp = (p) => p.waitForFunction(() => typeof S !== 'undefined' && S.me && document.querySelector('#shell') && !location.hash.includes('nmgecis'));
function totpAt(secret, st) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = ''; for (const ch of secret) bits += abc.indexOf(ch).toString(2).padStart(5, '0');
  const ctr = Buffer.alloc(8); ctr.writeUInt32BE(st, 4);
  const h = crypto.createHmac('sha1', Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))).update(ctr).digest(); const o = h[19] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
const post = (url, key, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify(body) }).then(async (r) => [r.status, await r.json().catch(() => null)]);
const nmForm = async (p, email) => { await p.fill('[name=email]', email); await p.fill('[name=sifre]', 'Deneme1234'); await p.click('button'); };
const veri = () => JSON.parse(fs.readFileSync(path.join(dir, 'veri.json'), 'utf8'));
const posta = () => { try { return fs.readFileSync(path.join(dir, 'posta.txt'), 'utf8').trim().split('\n'); } catch (e) { return []; } };
const ay = async (s, ym) => { const t = await (await fetch(`${NM}/ay?s=${s}&ym=${ym}`)).text(); return { kilit: /id="kilit">kilitli/.test(t), t }; };
const YM = (n) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

try {
  const sa = JSON.parse(php(`$u = m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1'); $u['last'] = (int)m_setting('totp_last_' . $u['id'], '0'); echo json_encode($u);`));
  const A = await ctx('sistem'); await A.goto(BASE); await A.waitForFunction(() => typeof S !== 'undefined' && S.csrf);
  await call(A, 'sa.login', { email: sa.email, password: 'SistemSifre123' });
  while (Math.floor(Date.now() / 30000) + 1 <= sa.last) await new Promise((r) => setTimeout(r, 1000));
  await call(A, 'sa.totp', { code: totpAt(sa.totp_secret, Math.floor(Date.now() / 30000) + 1) });
  // Birimler: biri NöbetMatik'tekiyle aynı ad (s1), biri yalnız dupcii'de
  await call(A, 'sa.hospital.save', { name: 'ÖRNEK HASTANESİ' });
  const hid = (await call(A, 'sa.overview')).hospitals.find((h) => h.name === 'ÖRNEK HASTANESİ').id;
  const t1 = (await call(A, 'sa.tenant.save', { hospital_id: hid, name: 'Yoğun Bakım Ünitesi' })).key;
  const t2 = (await call(A, 'sa.tenant.save', { hospital_id: hid, name: 'Üroloji' })).key;
  const link = (await call(A, 'sa.overview')).hospitals.find((h) => h.id === hid).tenants.find((t) => t.key === t1).link;
  const a1 = await call(A, 'sa.tenant.admin', { key: t1, name: 'Gül Yönetici', email: 'gul.o@test.com' });
  await call(A, 'sa.tenant.admin', { key: t2, name: 'Ümit Lider', email: 'umit.o@test.com' });
  const key = (await call(A, 'sa.nmg', { do: 'key' })).new_key;
  fs.writeFileSync(path.join(dir, 'ayar.json'), JSON.stringify({ acik: true, karsi_adres: D, anahtar: key, kim: 'yonetim' }));
  await call(A, 'sa.nmg', { do: 'save', on: true, url: NA, who: 'yonetim' });

  // ---- 1) Uçlar ----
  ok((await post(NA + '&op=birimler', 'yanlis', {}))[0] === 401, 'yanlış anahtarla birim listesi alınamıyor');
  ok((await post(NA + '&op=ping', key, {}))[1].ozellik.length === 5, 'ping ortak özellikleri bildiriyor');
  ok((await post(NA + '&op=liste', key, { birim: 'yok', liste: 'x-1', ym: YM(0) }))[1].kod === 'birim_yok', 'olmayan servise liste reddedildi');

  // ---- 2) Birim eşleme ekranı ----
  await A.goto(BASE + '#/sistem/site'); await A.reload(); await A.locator('#nmbBox .card').waitFor(); await A.click('[data-act=nmb-do][data-do=refresh]');
  await A.locator('#nmbBox [data-act=nmb-do][data-do=link]').first().waitFor();
  let s = await call(A, 'sa.nmb');
  const p1 = s.peers.find((p) => p.id === 's1'), p2 = s.peers.find((p) => p.id === 's2');
  ok(p1.exact === t1 && !p1.clash, 'aynı adlı birim bulundu (büyük/küçük harf ve “Ünitesi” farkına rağmen)', p1);
  ok(!p2.exact && !p2.sug.length && p2.leads.length >= 5, 'dupcii’de olmayan servis ve sorumluları görünüyor', p2);
  ok(s.units.some((u) => u.key === t2 && !u.sug && u.lead.email === 'umit.o@test.com'), 'NöbetMatik’te olmayan dupcii birimi görünüyor');
  await A.locator('#nmbBox').scrollIntoViewIfNeeded(); await A.locator('#nmbBox').screenshot({ path: path.join(OUT, 'nmb-liste.png') });
  ok((await call(A, 'sa.overview')).nmb_open === s.open && s.open > 0, 'genel bakışta bekleyen sayısı');
  await A.click('#nmbBox [data-act=nmb-do][data-do=link][data-id=s1]'); await A.waitForFunction(() => NMB && !NMB.peers.some((p) => p.id === 's1'));
  step('tek tıkla bağlandı');
  ok(/^409/.test(await err(A, 'sa.nmb', { do: 'link', id: 's1', key: t2 })), 'aynı servis ikinci birime bağlanamıyor');
  // karşıda aç
  await A.click(`#nmbBox [data-act=nmb-there][data-key="${t2}"]`); await A.locator('.modal [data-ok]').last().click(); await A.waitForFunction((k) => !NMB.units.some((u) => u.key === k), t2);
  const yeni = Object.values(veri().servis).filter((x) => x.name === 'Üroloji');
  ok(yeni.length === 1 && Object.values(veri().uye).some((u) => u[1] === 'umit.o@test.com' && u[2] && u[3].includes(yeni[0].id)), 'NöbetMatik’te servis ve sorumlusu açıldı');
  ok(posta().some((x) => x.startsWith('umit.o@test.com | NöbetMatik daveti')), 'sorumluya davet gitti');
  const tek = await post(NA + '&op=birim_ac', key, { istek: 'dupcii-' + t2, name: 'Üroloji', hospital: 'ÖRNEK HASTANESİ' });
  ok(tek[1].id === yeni[0].id && !tek[1].yeni && Object.values(veri().servis).filter((x) => x.name === 'Üroloji').length === 1, 'aynı istek yinelenince ikinci servis açılmadı');
  // burada aç
  await A.click('#nmbBox [data-act=nmb-here][data-id=s2]'); await A.locator('.modal [data-ok]').last().click(); await A.waitForFunction(() => !NMB.peers.some((p) => p.id === 's2'));
  const T3 = (await call(A, 'sa.overview')).hospitals.find((h) => h.id === hid).tenants.find((t) => t.name === 'Acil Servis');
  ok(T3 && T3.active_users === 1, 'dupcii’de aynı hastanede birim ve sorumlusu açıldı', T3);
  ok(php(`$p = nm_tenant_peek(nm_tenant_by_key('${T3.key}')); echo $p->query("SELECT role FROM users WHERE email = 'selin@nm.test'")->fetchColumn();`).trim() === 'editor', 'NöbetMatik’teki sorumlu dupcii’de de sorumlu (birim yöneticisi değil)');
  await A.keyboard.press('Escape');

  // ---- 3) Liste gönderimi ----
  const Y = await ctx('gul'); await Y.goto(link); await Y.fill('[data-form=login] [name=email]', 'gul.o@test.com'); await Y.fill('[data-form=login] [name=password]', a1.password); await Y.click('[data-form=login] button[type=submit]'); await Y.waitForFunction(() => S.me);
  await call(Y, 'me.password', { password: 'GulSifre1234' });
  const rid = (await call(Y, 'rosters.save', { name: 'Hemşire Nöbet Listesi' })).id;
  const yaz = (ym, kisi, kod = '08-16') => php(`rm_ensure(); $me = one("SELECT * FROM users WHERE email = 'gul.o@test.com'"); q("INSERT INTO attachments (post_id, roster_id, user_id, orig_name, stored_name, mime, size, created_at) VALUES (NULL, NULL, ?, 'a.xlsx', ?, 'x', 1, ?)", [$me['id'], bin2hex(random_bytes(8)) . '.bin', now()]); $a = insert_id();
    q('INSERT INTO roster_files (roster_id, attachment_id, user_id, created_at, ym, parsed) VALUES (${rid}, ?, ?, ?, ?, 1)', [$a, $me['id'], now(), '${ym}']);
    $e = []; foreach (json_decode('${JSON.stringify(kisi)}', true) as $i => $n) for ($d = 1; $d <= 24; $d += 1) if (($d + $i) % 2) $e[] = ['name' => $n, 'title' => 'Hemşire', 'date' => sprintf('${ym}-%02d', $d), 'code' => '${kod}', 'label' => 'Gündüz', 'kind' => 'shift', 'hours' => 8, 'start' => '08:00', 'end' => '16:00'];
    echo roster_shifts_apply(${rid}, $a, '${ym}', $e, '${ym}' === date('Y-m'), $me); echo ' ' . $a;`, t1);
  const K = ['Ayşe Deneme', 'Berk Deneme', 'Ceren Deneme', 'Derya Deneme'];
  yaz(YM(0), K); yaz(YM(1), K);
  await Y.goto(BASE + '#/nobet/' + rid); await Y.reload(); await Y.locator('#rsInfo').waitFor();
  await Y.click('[data-act=rs-menu]'); await Y.getByText('NöbetMatik bağlantısı').click(); await Y.locator('[data-nmo-on]').waitFor();
  await Y.waitForTimeout(400); await Y.screenshot({ path: path.join(OUT, 'nmo-kapali.png') });
  fs.writeFileSync(path.join(dir, `dolu-s1-${YM(1)}`), '1');
  await Y.click('[data-nmo-on]'); await Y.locator('[data-nmo-months]').waitFor();
  let g = await call(Y, 'rosters.nmo.get', { id: rid });
  const m = (x, ym) => x.months.find((o) => o.ym === ym) || {};
  ok(m(g, YM(0)).sent_at && m(g, YM(0)).people === 4, 'bu ay gönderildi', g.months);
  ok(m(g, YM(1)).hold === 'dolu' && !(await ay('s1', YM(1))).kilit, 'NöbetMatik’te hazırlanmış ayın üstüne sessizce yazılmadı');
  let a = await ay('s1', YM(0));
  ok(a.kilit && K.every((k) => a.t.includes(k)) && a.t.includes('08-16'), 'NöbetMatik’te liste kişi ve saatleriyle görünüyor, ay kilitli');
  await Y.waitForTimeout(300); await Y.screenshot({ path: path.join(OUT, 'nmo-acik.png') });
  await Y.click(`[data-nmo-force="${YM(1)}"]`); await Y.locator('.modal [data-ok]').last().click(); await Y.waitForFunction((ym) => document.querySelector(`[data-nmo-ym="${ym}"]`)?.dataset.st === 'ok', YM(1));
  ok((await ay('s1', YM(1))).kilit, 'sorumlu onaylayınca o ay da gitti');
  // değişiklik görevle kendiliğinden gider
  yaz(YM(0), [...K, 'Emre Deneme'], '16-08');
  const run = () => php("q('UPDATE nmo_months SET try_at = 0'); echo nmo_run();", t1);
  run(); a = await ay('s1', YM(0)); ok(a.t.includes('Emre Deneme') && a.t.includes('16-08'), 'listedeki değişiklik kendiliğinden gitti');
  const h0 = php(`echo val("SELECT sent_at || try_at FROM nmo_months WHERE ym = '${YM(0)}'");`, t1); php('echo nmo_run();', t1);
  ok(php(`echo val("SELECT sent_at || try_at FROM nmo_months WHERE ym = '${YM(0)}'");`, t1) === h0, 'değişiklik yoksa yeniden gönderilmiyor');
  // kabul edilen değişim
  php(`$u = one("SELECT id FROM users LIMIT 1"); q("INSERT INTO swap_requests (roster_id, kind, from_user, from_name, from_date, from_code, to_name, status, created_at, decided_at) VALUES (${rid}, 'give', ?, 'Berk Deneme', '${YM(0)}-01', '16-08', 'Ayşe Deneme', 'accepted', ?, ?)", [$u['id'], now(), now()]);`, t1);
  run(); const pl = JSON.parse(php(`echo json_encode(nmo_people(${rid}, '${YM(0)}'));`, t1));
  const g1 = (n) => pl.find((x) => x.ad === n).gunler.some((x) => x.g === 1);
  const row = (t, n) => { const r = t.split('<tr>').find((x) => x.includes('>' + n + '<')) || ''; return (r.match(/<td[^>]*>([^<]*)/g) || []).map((x) => x.replace(/<[^>]*>/, '')); };
  a = await ay('s1', YM(0)); ok(row(a.t, 'Ayşe Deneme')[2] !== '' === g1('Ayşe Deneme') && row(a.t, 'Berk Deneme')[2] !== '' === g1('Berk Deneme') && g1('Ayşe Deneme') !== g1('Berk Deneme'), 'kabul edilen değişim giden listenin içinde', [row(a.t, 'Ayşe Deneme').slice(0, 5), row(a.t, 'Berk Deneme').slice(0, 5)]);
  ok(!JSON.stringify(pl).includes('@'), 'gönderilen listede e-posta yok');
  // koruma: yarım okuma ve boş
  yaz(YM(0), K.slice(0, 2)); run(); g = await call(Y, 'rosters.nmo.get', { id: rid });
  ok(m(g, YM(0)).hold === 'azaldi' && (await ay('s1', YM(0))).t.includes('Emre Deneme'), 'yarım okunan liste gönderilmedi, son sağlam hâli duruyor');
  yaz(YM(0), K); run(); g = await call(Y, 'rosters.nmo.get', { id: rid }); ok(!m(g, YM(0)).hold && !(await ay('s1', YM(0))).t.includes('Emre Deneme'), 'liste düzelince gönderim sürdü', g.months);
  // geç gelen eski sürüm
  const es = await post(NA + '&op=liste', key, { birim: 's1', liste: `${t1}-${rid}`, ym: YM(0), surum: 5, kisiler: [{ ad: 'Eski Kişi', gunler: [{ g: 1, kod: 'X' }] }] });
  ok(es[1].degisti === false && !(await ay('s1', YM(0))).t.includes('Eski Kişi'), 'geç gelen eski gönderim yok sayıldı');
  // tek kaynak: giden ay NöbetMatik'ten kabul edilmez; NöbetMatik'ten gelen ay geri gitmez
  const tok = (await call(Y, 'rosters.nmx.create', { id: rid })).token;
  const fd = new FormData(); fd.set('period', YM(0)); fd.set('file', new Blob([new Uint8Array([80, 75, 3, 4])]), 'a.xlsx');
  const pr = await fetch(`${BASE}api.php?action=nmx.push&b=${t1}`, { method: 'POST', headers: { Authorization: 'Bearer ' + tok }, body: fd });
  ok(pr.status === 409 && /iki yerden/.test((await pr.json()).error), 'dupcii’den giden ay NöbetMatik’ten kabul edilmiyor');
  php(`nmo_mark_from(${rid}, '${YM(1)}', (int)val("SELECT MAX(attachment_id) FROM roster_files WHERE roster_id = ${rid} AND ym = '${YM(1)}'"));`, t1);
  g = await call(Y, 'rosters.nmo.get', { id: rid }); ok(g.from.join() === YM(1) && /^409/.test(await err(Y, 'rosters.nmo.now', { id: rid, ym: YM(1) })), 'NöbetMatik’ten gelen ay geri gönderilmiyor', g.from);
  // karşı taraf kapalıyken: hata kaydı, sonra toparlanma
  fs.writeFileSync(path.join(dir, 'ayar.json'), JSON.stringify({ acik: false, karsi_adres: D, anahtar: key, kim: 'yonetim' }));
  yaz(YM(0), [...K, 'Filiz Deneme']); run(); g = await call(Y, 'rosters.nmo.get', { id: rid }); ok(m(g, YM(0)).fails === 1, 'karşı taraf kapalıyken hata kaydı');
  fs.writeFileSync(path.join(dir, 'ayar.json'), JSON.stringify({ acik: true, karsi_adres: D, anahtar: key, kim: 'yonetim' }));
  run(); g = await call(Y, 'rosters.nmo.get', { id: rid }); ok(!m(g, YM(0)).fails && (await ay('s1', YM(0))).t.includes('Filiz Deneme'), 'açılınca kendiliğinden gönderildi');
  // telefon görünümü, kapatma
  await Y.setViewportSize({ width: 390, height: 844 }); await Y.reload(); await Y.locator('#rsInfo').waitFor(); await Y.click('[data-act=rs-menu]'); await Y.getByText('NöbetMatik bağlantısı').click(); await Y.locator('[data-nmo-off]').waitFor(); await Y.waitForTimeout(400);
  await Y.screenshot({ path: path.join(OUT, 'nmo-telefon.png') }); ok(await Y.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'telefonda taşma yok');
  await Y.click('[data-nmo-off]'); await Y.locator('.modal [data-ok]').last().click(); await Y.locator('[data-nmo-on]').waitFor();
  ok(!(await ay('s1', YM(0))).kilit && !(await ay('s1', YM(1))).kilit, 'gönderim kapanınca aylar NöbetMatik’te serbest kaldı');

  // ---- 4) Aynı e-posta: kod ve kanıt ----
  const kisi = async (n, e, r) => php(`q("INSERT INTO users (name, email, role, status, created_at, password_hash) VALUES (?, ?, ?, 'active', ?, 'x')", ['${n}', '${e}', '${r}', now()]); nm_dir_put('${e}');`, t1);
  await kisi('Kemal Kodlu', 'kemal@test.com', 'editor'); await kisi('Pelin Kanıtlı', 'pelin@test.com', 'editor');
  const gec = async (p, e) => { await p.goto(NM + '/giris'); await nmForm(p, e); await p.click('#gec'); await p.getByRole('button', { name: 'Onayla ve geç' }).click(); await p.locator('[data-act=nmg-fast]').waitFor(); };
  const P = await ctx('pelin', true); await gec(P, 'pelin@test.com'); await P.screenshot({ path: path.join(OUT, 'nmg-kisa.png') });
  await P.click('[data-act=nmg-fast]'); await inApp(P); ok(await P.evaluate(() => S.me.email) === 'pelin@test.com', 'kanıtlı e-posta: tek tıkla bağlandı ve girdi');
  const Q = await ctx('kemal'); await gec(Q, 'kemal@test.com');
  ok(/^410/.test(await err(Q, 'nmg.fast')) && !(await Q.evaluate(() => !!S.me)), 'kanıtsız e-posta: kod olmadan girilemiyor');
  // Sahte e-posta sunucusu: kod gerçekten kutuya gidiyor mu
  const mdir = path.join(OUT, 'ortak-mail'), mp = PORT + 1000;
  // Çok birimlide yerel adres ve farklı port engellidir; site sahibinin izin dosyası (KURULUM.md) test boyunca konur
  const yerel = path.join(SITE, 'data', '.smtp-yerel'), yerelVar = fs.existsSync(yerel); fs.writeFileSync(yerel, ''); process.on('exit', () => { if (!yerelVar) fs.rmSync(yerel, { force: true }); });
  const smtp = spawn('python3', [path.join(path.dirname(fileURLToPath(import.meta.url)), 'fake-smtp.py'), String(mp), mdir, 'bildirim@ornek.com', 'SmtpSifre1'], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 900));
  php(`foreach (['mail_on' => '1', 'mail_from' => 'bildirim@ornek.com', 'mail_from_name' => 'dupcii', 'mail_host' => '127.0.0.1', 'mail_port' => '${mp}', 'mail_secure' => 'none', 'mail_user' => 'bildirim@ornek.com', 'mail_pass' => 'SmtpSifre1'] as $k => $v) set_setting($k, $v);`, php(`$x = array_values(array_filter(nm_tenants(), fn($t) => (int)$t['is_default'] === 1)); echo ($x[0] ?? nm_tenants()[0])['tkey'];`, t1).trim());
  const kutu = async (to) => { for (let i = 0; i < 60; i++) { const f = fs.existsSync(mdir) ? fs.readdirSync(mdir).filter((x) => x.endsWith('-' + to + '.eml')).sort().pop() : null; if (f) { const m = [...fs.readFileSync(path.join(mdir, f), 'utf8').matchAll(/base64\r?\n\r?\n([A-Za-z0-9+/=\r\n]+)/g)].map((x) => Buffer.from(x[1].replace(/\s+/g, ''), 'base64').toString('utf8')).join(' ').match(/kodunuz: (\d{6})/i); if (m) return m[1]; } await new Promise((r) => setTimeout(r, 250)); } throw new Error('kod e-postası gelmedi: ' + to); };
  await Q.click('[data-act=nmg-fast]'); await Q.locator('#nmgKod').waitFor(); const kod = await kutu('kemal@test.com');
  await Q.fill('#nmgKod', kod === '000000' ? '111111' : '000000'); await Q.click('[data-form=nmg-fast] button'); await Q.getByText('Kod hatalı').waitFor(); step('yanlış kod reddedildi');
  await Q.fill('#nmgKod', kod); await Q.click('[data-form=nmg-fast] button'); await inApp(Q); ok(await Q.evaluate(() => S.me.email) === 'kemal@test.com', 'e-postaya gelen doğru kodla bağlandı ve girdi');
  // dupcii'de hesabı olmayan ikinci sorumlu: onaylı eşlemede hesabı açılır (kanıt ister)
  const C = await ctx('can'); await gec(C, 'can@nm.test'); ok(/sorumlusu olarak hesabınız/.test(await C.textContent('[data-nmg-fast]')), 'hesabı olmayan sorumluya hesap açma öneriliyor');
  ok(/^410/.test(await err(C, 'nmg.fast')), 'kanıtsız hesap açılamıyor');
  await call(A, 'sa.nmb', { do: 'leads', id: 's2', on: false }); ok(/^409/.test(await err(C, 'nmg.fast')), 'sorumlu eşlemesi kapalıysa hesap açma yok');
  await call(A, 'sa.nmb', { do: 'leads', id: 's2', on: true });
  await C.reload(); await C.locator('[data-act=nmg-fast]').click(); await C.locator('#nmgKod').waitFor(); await C.fill('#nmgKod', await kutu('can@nm.test')); await C.click('[data-form=nmg-fast] button'); await inApp(C);
  ok(await C.evaluate(() => S.me.role) === 'editor' && await C.evaluate(() => S.me.email) === 'can@nm.test', 'kodla hesabı açıldı ve sorumlu oldu');
  // Google'a bağlı ama e-postası sonradan değişmiş hesap kanıtlı sayılmaz
  ok(php(`$_SESSION = []; $u = one("SELECT * FROM users WHERE email = 'gul.o@test.com'"); $u['google_sub'] = 'g1'; $_SESSION['g_mail'] = 'baska@test.com'; nmg_issue($u, nmg_acc($u, true), 'ana'); $x = m_one('SELECT * FROM nmg_code ORDER BY rowid DESC LIMIT 1'); echo strpos(stripslashes(json_encode($x)), chr(34) . 'email_kanit' . chr(34) . ':false') !== false ? 'hayir' : 'evet';`, t1).trim() === 'hayir', 'Google bağı tek başına e-posta kanıtı sayılmıyor');
  // Ters yön: dupcii → NöbetMatik, aynı e-posta, kodla
  const U = await ctx('umit', true); const au = JSON.parse(php(`$u = one("SELECT * FROM users WHERE email = 'umit.o@test.com'"); q("UPDATE users SET must_change = 0, password_hash = ? WHERE id = ?", [password_hash('UmitSifre123', PASSWORD_DEFAULT), $u['id']]); echo json_encode(['ok' => 1]);`, t2));
  await U.goto(BASE + '?b=' + t2); await U.fill('[data-form=login] [name=email]', 'umit.o@test.com'); await U.fill('[data-form=login] [name=password]', 'UmitSifre123'); await U.click('[data-form=login] button[type=submit]'); await U.waitForFunction(() => S.me);
  await U.evaluate(() => { nmgGo(); }); await U.locator('[data-nmg-yes]').click(); await U.waitForURL((u) => u.port === String(PORT));
  await U.getByRole('button', { name: 'Hesabımı bağla ve devam et' }).click(); await U.locator('[name=kod]').waitFor();
  ok(!(await U.locator('#ben').count()), 'NöbetMatik’te de kod istendi'); await U.fill('[name=kod]', '000000'); await U.click('button'); await U.getByText('Kod hatalı').waitFor();
  await U.fill('[name=kod]', posta().filter((x) => x.startsWith('umit.o@test.com | NöbetMatik doğrulama')).pop().match(/Kodunuz: (\d{6})/)[1]); await U.click('button'); await U.locator('#ben').waitFor();
  ok(await U.getAttribute('#ben', 'data-bag') === 'Ümit Lider' && await U.getAttribute('#ben', 'data-servis') === yeni[0].id, 'kodla bağlandı; kendi servisi açıldı');

  // ---- 5) Sorumlu farkı ve çakışma ----
  s = await call(A, 'sa.nmb', { do: 'refresh' });
  ok(s.roles.some((r) => r.side === 'nobetmatik' && r.email === 'kemal@test.com' && r.peer === 's1'), 'NöbetMatik’te sorumlu olmayan dupcii sorumlusu görünüyor');
  ok(s.warn.some((w) => /Kemal/.test(w.t) && /tek birimde/.test(w.t)), 'başka birimde hesabı olan sorumlu çakışma olarak bildirildi', s.warn);
  s = await call(A, 'sa.nmb', { do: 'role', id: 's1', email: 'kemal@test.com', side: 'nobetmatik' }); ok(veri().uye.m6[3].includes('s1') && !s.roles.some((r) => r.email === 'kemal@test.com' && r.side === 'nobetmatik'), 'tek tıkla NöbetMatik’te de sorumlu yapıldı');
  ok(/^409/.test(await err(A, 'sa.nmb', { do: 'role', id: 's1', email: 'gul.o@test.com', side: 'dupcii' })), 'listede görünmeyen kişiye yetki verilemiyor');
  await kisi('Yeni Kişi', 'yeni.kisi@nm.test', 'member'); s = await call(A, 'sa.nmb', { do: 'role', id: 's1', email: 'yeni.kisi@nm.test', side: 'dupcii' });
  ok(php(`echo val("SELECT role FROM users WHERE email = 'yeni.kisi@nm.test'");`, t1).trim() === 'editor', 'NöbetMatik sorumlusu dupcii’de de sorumlu yapıldı');
  ok(/^40[13]/.test(await err(Y, 'sa.nmb', { do: 'refresh' })), 'birim yöneticisi eşleme ucuna giremiyor');

  // ---- 6) Otomatik ----
  await call(A, 'sa.nmb', { do: 'auto', on: true }); await new Promise((r) => setTimeout(r, 1100));
  const v = veri(); v.servis.s8 = { id: 's8', name: 'Nöroloji', hospital: 'Örnek Hastanesi' }; v.servis.s9 = { id: 's9', name: 'Yoğun Bakım', hospital: 'Örnek Hastanesi' }; v.uye.m20 = ['Nur Nöroloji', 'nur@nm.test', true, ['s8', 's9']]; fs.writeFileSync(path.join(dir, 'veri.json'), JSON.stringify(v));
  const t4 = (await call(A, 'sa.tenant.save', { hospital_id: hid, name: 'Ortopedi' })).key; await call(A, 'sa.tenant.admin', { key: t4, name: 'Orhan Lider', email: 'orhan.o@test.com' });
  console.log(cron('--ortak', '--force').trim());
  ok(Object.values(veri().servis).some((x) => x.name === 'Ortopedi'), 'yeni dupcii birimi NöbetMatik’te kendiliğinden açıldı');
  ok((await call(A, 'sa.overview')).hospitals.find((h) => h.id === hid).tenants.filter((t) => t.name === 'Nöroloji').length === 1, 'yeni NöbetMatik servisi dupcii’de kendiliğinden açıldı');
  s = await call(A, 'sa.nmb'); ok(s.peers.find((p) => p.id === 's9')?.clash, 'aynı adlı ikinci servis otomatik açılmadı, çakışma olarak bekliyor');
  cron('--ortak', '--force'); ok(Object.values(veri().servis).filter((x) => x.name === 'Ortopedi').length === 1 && (await call(A, 'sa.overview')).hospitals.find((h) => h.id === hid).tenants.filter((t) => t.name === 'Nöroloji').length === 1, 'ikinci çalıştırmada çift kayıt yok');
  cron('--ortak', '--force'); // aynı kayıtlar için ikinci e-posta gitmemeli
  const sm = fs.readdirSync(mdir).filter((f) => f.endsWith('-' + sa.email + '.eml')).map((f) => [...fs.readFileSync(path.join(mdir, f), 'utf8').matchAll(/base64\r?\n\r?\n([A-Za-z0-9+/=\r\n]+)/g)].map((x) => Buffer.from(x[1].replace(/\s+/g, ''), 'base64').toString('utf8')).join(' '));
  ok(sm.length === 1 && /aynı adda 2 servis/.test(sm[0]) && /tek birimde/.test(sm[0]), 'sistem yöneticisine çakışma e-postası gitti', sm.map((x) => x.slice(0, 600)));
  await A.goto(BASE + '#/sistem/site'); await A.reload(); await A.locator('#nmbBox [data-nmb-warn], #nmbBox .list-row').first().waitFor(); await A.waitForTimeout(500); await A.locator('#nmbBox').screenshot({ path: path.join(OUT, 'nmb-son.png') });
  await A.setViewportSize({ width: 390, height: 844 }); await A.waitForTimeout(500); ok(await A.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'eşleme bölümü telefonda taşmıyor'); await A.locator('#nmbBox').screenshot({ path: path.join(OUT, 'nmb-telefon.png') });
  await call(A, 'sa.nmb', { do: 'auto', on: false }); smtp.kill();
} catch (e) {
  errors.push(e.message); console.log('HATA', e.message.slice(0, 900));
  for (const c of browser.contexts()) for (const p of c.pages()) console.log('  ', p.url(), (await p.evaluate(() => document.body.innerText.slice(-300).replace(/\n+/g, ' | ')).catch(() => '')));
}
await browser.close(); srv.kill();
console.log(errors.length ? '\n' + errors.length + ' SORUN\n' + errors.join('\n') : '\nNÖBETMATİK ORTAK ÇALIŞMA TESTLERİ GEÇTİ');
process.exit(errors.length ? 1 : 0);
