// 5.16.0: tek ana sayfa düzeni (sistem şablonu), logo yalnız sistem yöneticisinde, unvanı sorumlu değiştirir, bir birimin ayarlarını
// diğerlerine uygula + geri al, sorumlunun nöbet ayarları, telefon görünümü — uydurma verilerle.
// e2e.mjs, e2e-tenant.mjs, e2e-hastane.mjs SONRASI:  node e2e-tekduzen.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , BASE = 'http://localhost:8240/', OUT = '.', SITE = '.'] = process.argv;
const errors = [];
const ok = (c, s, x) => { console.log(c ? '✓' : '✗', s, c || x === undefined ? '' : JSON.stringify(x)); if (!c) errors.push(s); };
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] });
async function ctx(tag, mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); localStorage.setItem('nm-push-nag', new Date().toISOString().slice(0, 10)); } catch (e) { /* */ } });
  const p = await c.newPage(); p.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`)); return p;
}
const ready = (p) => p.waitForFunction(() => typeof S !== 'undefined' && S.me);
async function login(p, email, pw) {
  await p.goto(BASE); await p.fill('[data-form=login] [name=email]', email); await p.fill('[data-form=login] [name=password]', pw);
  await p.click('[data-form=login] button[type=submit]'); await ready(p);
}
const call = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y), [a, d]);
const err = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y).then(() => 'kabul', (e) => e.status + ' ' + e.message), [a, d]);
const php = (code) => execFileSync('php', ['-r', `require '${path.join(SITE, 'inc/bootstrap.php')}'; ${code}`], { encoding: 'utf8' });
const setIn = (key, k, v) => php(`$d = nm_tenant_peek(nm_tenant_by_key('${key}')); $d->prepare('DELETE FROM settings WHERE k = ?')->execute(['${k}']); $d->prepare('INSERT INTO settings (k, v) VALUES (?, ?)')->execute(['${k}', '${v}']);`);
const getIn = (key, k) => php(`echo nm_tenant_peek_setting(nm_tenant_by_key('${key}'), '${k}');`).trim();
const go = async (p, h) => { await p.goto(BASE + h); await p.reload(); await ready(p); };
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
function totpAt(secret, st) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
  for (const ch of secret) bits += abc.indexOf(ch).toString(2).padStart(5, '0');
  const ctr = Buffer.alloc(8); ctr.writeUInt32BE(st, 4);
  const h = crypto.createHmac('sha1', Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))).update(ctr).digest(); const o = h[19] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
try {
  // ---- 0) Geçiş: ilk birimin düzeni şablona taşınır ----
  const sa = JSON.parse(php("$u = m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1'); $u['last'] = (int)m_setting('totp_last_' . $u['id'], '0'); $u['tk'] = nm_tenant_default()['tkey']; echo json_encode($u);"));
  const rid = php(`echo nm_tenant_peek(nm_tenant_by_key('${sa.tk}'))->query("SELECT id FROM rosters WHERE COALESCE(kind, '') <> 'tablo' ORDER BY sort, id LIMIT 1")->fetchColumn();`).trim();
  setIn(sa.tk, 'ui_layout', JSON.stringify({ base: { preset: 'ozel', lock: false, home: { hidden: ['today'], order: [], place: { sorun: 'hero' } }, top_hide: ['phone', 'search'], bottom_hide: ['todo'], chips: ['nobetim', 'p:#/nobet/' + rid, 'p:#/klinik/atlas'], chips_big: true, chips_size: 's', chips_cols: 0 }, ver: 'eski' }));
  php("m_q(\"DELETE FROM m_settings WHERE k IN ('ui_layout', 'cfg_undo')\");");
  const Y = await ctx('ayse'); await login(Y, 'ayse@test.com', 'Sifre1234');
  const K = await ctx('kerem', true); await login(K, 'kerem@test.com', 'KeremSifre123');
  const [ly, lk] = [await Y.evaluate(() => S.ui_layout), await K.evaluate(() => S.ui_layout)];
  ok(ly && ly.chips.join() === 'nobetim,l1,p:#/atlas,p:#/eksik' && ly.top_hide.join() === 'phone,search', 'ilk birimin düzeni şablona taşındı (liste kısayolu sıraya, damar kısayolu yeni sayfasına çevrildi, eksik personel eklendi)', ly);
  ok(JSON.stringify(ly) === JSON.stringify(lk), 'başka birim aynı düzeni alıyor', lk);
  await go(K, '#/'); await K.locator('#view .hero').waitFor();
  const vis = (p, s) => p.evaluate((q) => [...document.querySelectorAll(q)].some((e) => e.getClientRects().length > 0), s);
  ok(!(await vis(K, '.topbar a[href="#/telefon"], .topbar [data-act=search-open]')), 'diğer birimde üstte arama ve telefon simgesi yok');
  ok(/^403/.test(await err(Y, 'ui.layout.save', { base: null })), 'birim yöneticisi ortak düzeni değiştiremiyor');
  ok(/^403/.test(await err(Y, 'brand.save', { remove: true, kind: 'logo' })), 'birim yöneticisi logoyu değiştiremiyor');
  await go(Y, '#/yonetim/ayarlar/gorunum'); await Y.waitForTimeout(700);
  ok(!(await Y.locator('#ulCard [data-act=ul-save], [data-act=ul-save], #brandCard input[type=file], [data-change=brand-up]').count()), 'birim ayarlarında düzen ve logo kartı yok');

  // ---- 1) Sistem yöneticisi: şablondan devam eder ----
  const SA = await ctx('sistem'); await SA.goto(BASE); await SA.waitForFunction(() => typeof S !== 'undefined' && S.csrf);
  await call(SA, 'sa.login', { email: sa.email, password: 'SistemSifre123' });
  while (Math.floor(Date.now() / 30000) + 1 <= sa.last) await new Promise((r) => setTimeout(r, 1000));
  await call(SA, 'sa.totp', { code: totpAt(sa.totp_secret, Math.floor(Date.now() / 30000) + 1) });
  await SA.reload(); await SA.evaluate(() => { location.hash = '#/sistem/ortak/gorunum'; });
  await SA.locator('#ulCard .hl-item').first().waitFor({ timeout: 15000 });
  ok((await SA.locator('#ulCard .ul-chip').count()) >= 3, 'şablon düzenleyicisi ilk birimin kısayollarıyla açıldı');
  await SA.locator('#ulCard').screenshot({ path: path.join(OUT, 'td-sablon.png') });
  await SA.evaluate(() => { ulSet({ chips: [...ulCur().chips, 'istekler'] }); });
  const olc = () => SA.evaluate(() => document.querySelector('#ulBsp .is-top-b').getBoundingClientRect().height);
  const h100 = await olc();
  await SA.locator('#ulBs').focus(); for (let i = 0; i < 6; i++) await SA.keyboard.press('ArrowRight');
  const h130 = await olc();
  ok((await SA.locator('#ulBsv').innerText()) === '%130' && h130 > h100 * 1.2, 'birim durumu boyutu kaydırıldı, örnek kart büyüdü', [h100, h130]);
  await SA.locator('#ulBs').scrollIntoViewIfNeeded(); await SA.screenshot({ path: path.join(OUT, 'td-boyut.png') });
  await SA.click('#ulCard [data-act=ul-save]'); await SA.waitForTimeout(800);
  const nk = (await call(K, 'boot')).ui_layout;
  ok(nk.chips.includes('istekler') && nk.chips.length === 5, 'sistem yöneticisinin kaydı diğer birimde hemen geçerli', nk);
  ok(nk.board_size === 130, 'birim durumu boyutu diğer birime geçti', nk.board_size);
  const snr = []; for (const v of [999, 1, null]) snr.push((await call(SA, 'ui.layout.save', { base: { ...nk, board_size: v } })).base.board_size);
  ok(snr[0] === 140 && snr[1] === 80, 'boyut sınırları 80–140', snr);
  await call(SA, 'ui.layout.save', { base: { ...nk, board_size: 100 } });

  // ---- 2) Bir birimin ayarlarını diğerlerine uygula + geri al ----
  const units = (await call(SA, 'sa.overview')).hospitals.flatMap((h) => h.tenants.map((t) => ({ ...t, hid: h.id })));
  const src = units.find((t) => t.key === sa.tk), hedef = units.find((t) => t.key !== sa.tk && t.users > 0 && getIn(t.key, 'rest_min_hours') !== undefined);
  const KEY = php("echo implode(',', nm_cfg_keys('kurallar'));").trim().split(',')[0];
  const ilk = getIn(hedef.key, KEY); setIn(src.key, KEY, '7'); setIn(hedef.key, KEY, '3');
  await SA.evaluate(() => sysUse('zzsg'));
  const dry = await call(SA, 'sa.cfg.copy', { from: src.id, to: 'g', groups: ['kurallar'], dry: true });
  const row = dry.units.find((u) => u.name === hedef.name);
  ok(row && row.keep.includes('Nöbet kuralları') && getIn(hedef.key, KEY) === '3', 'özet: özel ayarı olan birim “korunacak” yazıyor, hiçbir şey yazılmadı', row);
  await call(SA, 'sa.cfg.copy', { from: src.id, to: 'g', groups: ['kurallar'] });
  ok(getIn(hedef.key, KEY) === '3', '“hepsini değiştir” kapalıyken özel ayar korundu', getIn(hedef.key, KEY));
  await call(SA, 'sa.cfg.copy', { from: src.id, to: 'g', groups: ['kurallar', 'moduller'], force: true });
  ok(getIn(hedef.key, KEY) === '7' && php("echo nm_tenant_peek_setting(nm_cfg_tpl_tenant('zzsg'), '" + KEY + "');").trim() === '7', '“hepsini değiştir” açıkken birim ve şablon kaynağın değerini aldı');
  const mm = (k) => JSON.parse(php(`require_once NM_ROOT . "/inc/mod_yetki.php"; echo json_encode(nm_mods_for(nm_tenant_by_key('${k}')));`));
  ok(JSON.stringify(mm(src.key)) === JSON.stringify(mm(hedef.key)), 'modüller de kaynakla aynı');
  await call(SA, 'sa.cfg.copy.undo');
  ok(getIn(hedef.key, KEY) === '3' && /Geri alınacak/.test(await err(SA, 'sa.cfg.copy.undo')), 'geri al: birimin önceki ayarı geldi, ikinci kez geri alınmıyor', getIn(hedef.key, KEY));
  const tek = await call(SA, 'sa.cfg.copy', { from: src.id, to: 't', units: [hedef.id], groups: ['kurallar'] });
  ok(tek.n === 1 && getIn(hedef.key, KEY) === '7', 'yalnız seçilen birime uygulandı', tek);
  await call(SA, 'sa.cfg.copy.undo');
  ok(/^403|^401/.test(await err(Y, 'sa.cfg.copy', { from: src.id, to: 'g', groups: ['kurallar'] })), 'birim yöneticisi bu işlemi yapamıyor');
  await SA.reload(); await SA.evaluate(() => { location.hash = '#/sistem/ortak/kurallar'; }); await SA.locator('[data-act=cfg-copy]').first().waitFor({ timeout: 15000 });
  await SA.locator('[data-act=cfg-copy]').first().click(); await SA.locator('#cpF').waitFor(); await SA.click('#cpDry'); await SA.locator('#cpRes .mk-box').waitFor({ timeout: 15000 });
  await SA.screenshot({ path: path.join(OUT, 'td-uygula.png') });
  await SA.click('#cpGo'); await SA.getByText(/birime uygulandı/).first().waitFor({ timeout: 15000 });
  await SA.locator('[data-act=cfg-copy-undo]').waitFor({ timeout: 10000 }); await SA.click('[data-act=cfg-copy-undo]'); await SA.click('.modal [data-ok]');
  await SA.getByText('Önceki ayarlar geri geldi').first().waitFor({ timeout: 15000 });
  ok(true, 'ekrandan: özet → Uygula → Son kopyalamayı geri al');
  setIn(hedef.key, KEY, ilk);

  // ---- 3) Unvan ----
  const b = await call(Y, 'admin.users'); const by = (e) => b.users.find((u) => u.email === e);
  const tit = await Y.evaluate(() => S.titles.map((t) => t.id));
  const st = Date.now().toString(36), mk = async (n, role, title_id) => { const e = `${n}-${st}@test.com`; const id = (await call(Y, 'admin.user.save', { name: `Unvan ${n} ${st}`, email: e, role, status: 'active', title_id, password: 'UnvanSifre123' })).id; php(`nm_tenant_peek(nm_tenant_by_key('${sa.tk}'))->exec("UPDATE users SET must_change = 0 WHERE id = ${id}");`); return { id, e }; };
  const uye = await mk('uye', 'member', null), sor = await mk('sorumlu', 'editor', tit[0]), sor2 = await mk('sorumluiki', 'editor', tit[0]);
  const U = await ctx('uye', true); await login(U, uye.e, 'UnvanSifre123');
  await go(U, '#/'); await U.locator('.ta-card').waitFor({ timeout: 8000 });
  await U.screenshot({ path: path.join(OUT, 'td-unvan-sor.png') });
  await U.selectOption('.ta-card select', String(tit[0])); await U.click('.ta-card button'); await U.getByText('Unvanınız kaydedildi').first().waitFor();
  ok(/^403/.test(await err(U, 'me.update', { title_id: tit[1] })) && /^403/.test(await err(U, 'staff.title', { id: uye.id, title_id: tit[1] })), 'üye unvanını bir kez seçti, sonra değiştiremiyor');
  await go(U, '#/profil/bilgiler'); await U.locator('[data-form=me-profile]').waitFor();
  ok(!(await U.locator('[data-form=me-profile] [name=title_id]').count()) && await U.getByText('sorumlunuza başvurun').count() > 0, 'profilde unvan kilitli ve açıklamalı');
  await U.fill('[data-form=me-profile] [name=phone]', '0532 111 22 33'); await U.click('[data-form=me-profile] button[type=submit]'); await U.getByText('Profiliniz kaydedildi').first().waitFor();
  ok((await call(U, 'boot')).me.title_id === tit[0], 'telefon kaydedilince unvan silinmedi');
  const E = await ctx('sorumlu'); await login(E, sor.e, 'UnvanSifre123');
  await go(E, '#/'); await E.evaluate((id) => personCard({ uid: id }), uye.id); await E.locator('[data-pc=title]').click();
  await E.selectOption('#tmSel', String(tit[1])); await E.screenshot({ path: path.join(OUT, 'td-unvan-degistir.png') }); await E.click('#tmOk'); await E.getByText(/^Unvan:/).first().waitFor();
  const ub = await call(U, 'boot'); ok(ub.me.title_id === tit[1], 'sorumlu kişi kartından unvanı değiştirdi');
  const bil = (await call(U, 'live', { since: '2000-01-01 00:00:00' })).items || [];
  ok(bil.some((x) => x.title === 'Unvanınız değiştirildi'), 'üyeye bildirim gitti');
  ok(/^403/.test(await err(E, 'staff.title', { id: sor2.id, title_id: tit[1] })) && /^403/.test(await err(E, 'staff.title', { id: by('ayse@test.com').id, title_id: tit[1] })), 'sorumlu başka sorumlunun ve yöneticinin unvanını değiştiremiyor');
  ok(await err(E, 'me.update', { title_id: tit[1] }) === 'kabul' && await err(Y, 'staff.title', { id: sor2.id, title_id: tit[1] }) === 'kabul', 'sorumlu kendi unvanını, yönetici sorumlununkini değiştirebiliyor');

  // ---- 4) Sorumlunun nöbet ayarları: kurallar, otomatik duyuru, E-Tablolar ----
  await go(E, '#/yonetim/ayarlar/nobet'); await E.waitForTimeout(1500);
  const set = await E.evaluate(() => document.querySelector('#view').innerText);
  ok(/kural/i.test(set) && /duyuru/i.test(set) && /E-Tablolar/i.test(set), 'sorumlunun nöbet ayarlarında kurallar, otomatik duyuru ve E-Tablolar var', set.slice(0, 900));
  await E.screenshot({ path: path.join(OUT, 'td-sorumlu-nobet.png'), fullPage: true });
  const cfg = await call(E, 'rosters.cfg.get'); ok(!!cfg, 'sorumlu nöbet ayarlarını okuyabiliyor');

  // ---- 5) Hesabım: QR en üstte; bilgisayarda geniş iki bölüm ----
  await go(U, '#/profil'); await U.locator('button.ph-qr').waitFor();
  const q = await U.locator('button.ph-qr').boundingBox(); ok(q.y + q.height < 844 && await over(U) <= 1, 'telefonda QR düğmesi ilk ekranda, taşma yok', q);
  await U.screenshot({ path: path.join(OUT, 'td-profil-tel.png') });
  await go(E, '#/profil'); await E.locator('.ph-hub').waitFor();
  const w = await E.locator('.ph-hub').boundingBox(); ok(w.width > 900 && await vis(E, 'div.ph-qr') && !(await vis(E, 'button.ph-qr')), 'bilgisayarda profil geniş, QR bilgisi görünür', w);
  await E.screenshot({ path: path.join(OUT, 'td-profil-pc.png') });
  for (const t of ['bilgiler', 'guvenlik']) { await go(E, '#/profil/' + t); await E.waitForTimeout(600); await E.screenshot({ path: path.join(OUT, `td-profil-${t}.png`) }); }

  // ---- 6) Birim durumu kartı + form ----
  php(`$t = nm_tenant_by_key('${sa.tk}');`);
  await call(U, 'issue.add', { kind: 'ariza', title: 'Yatak 4’teki infüzyon pompası sürekli alarm veriyor, yedek pompa da çalışmıyor', place: 'Yatak 4 – izolasyon odası', note: 'Biyomedikale haber verildi, akşam vardiyasında yeniden bakılacak. Hasta yedek cihaza alındı.', urgent: true, keep: [], photos: [], status: 'open' });
  await go(U, '#/'); await U.locator('.is-top .is-top-b').first().waitFor();
  const c = await U.evaluate(() => { const t = document.querySelector('.is-top.is-urg') || document.querySelector('.is-top'), b = t.querySelector('.is-top-b'), i = t.querySelector('.is-top-who i'), r = i.getBoundingClientRect(); return { kesik: b.scrollHeight > b.clientHeight + 2, saat: i.scrollWidth <= i.clientWidth + 1 && r.right <= innerWidth && /\d\d:\d\d/.test(i.textContent), fs: getComputedStyle(b).fontSize }; });
  ok(!c.kesik && c.saat && c.fs === '13px' && await over(U) <= 1, 'kartta başlık ve saat tam okunuyor, taşma yok', c);
  await U.locator('.is-board').scrollIntoViewIfNeeded(); await U.locator('.is-board').screenshot({ path: path.join(OUT, 'td-durum-tel.png') });
  await U.screenshot({ path: path.join(OUT, 'td-ana-tel.png'), fullPage: true });
  await U.click('.is-board [data-act=is-new]'); await U.locator('#isSaveF').waitFor(); await U.waitForTimeout(350);
  const n0 = await U.locator('#isSaveF [name=note]').evaluate((t) => t.clientHeight); await U.fill('#isSaveF [name=note]', 'Uzun not satırı. '.repeat(40));
  const n1 = await U.locator('#isSaveF [name=note]').evaluate((t) => [t.clientHeight, t.scrollHeight]);
  await U.fill('#isSaveF [name=title]', 'Uzun başlık '.repeat(9)); const mb = await U.locator('.modal.is-modal').boundingBox();
  ok(n0 >= 100 && n1[0] > n0 && n1[1] <= n1[0] + 4 && mb.height >= 840 && mb.width === 390, 'form telefonda tam ekran, not kutusu yazdıkça büyüyor', [n0, n1, mb]);
  await U.screenshot({ path: path.join(OUT, 'td-form-tel.png') });
  await go(E, '#/'); await E.locator('.is-board').waitFor(); await E.screenshot({ path: path.join(OUT, 'td-ana-pc.png'), fullPage: true });
  for (const p of [U, E]) for (const v of [80, 140]) { // 5.17.0: uç oranlarda taşma yok
    await p.evaluate((x) => document.querySelector('.is-board').style.setProperty('--isz', x / 100), v); await p.waitForTimeout(150);
    const t = await p.evaluate(() => { const b = document.querySelector('.is-board').getBoundingClientRect(); return [...document.querySelectorAll('.is-board .is-top')].some((e) => { const r = e.getBoundingClientRect(); return r.right > b.right + 1 || r.left < b.left - 1; }) || (innerWidth > 480 && [...document.querySelectorAll('.is-board .is-chip')].some((e) => e.scrollWidth > e.clientWidth + 1)); });
    ok(!t && await over(p) <= 1, `kart %${v}: taşma yok (${p === U ? 'telefon' : 'bilgisayar'})`);
    await p.locator('.is-board').screenshot({ path: path.join(OUT, `td-kart-${p === U ? 'tel' : 'pc'}-${v}.png`) });
  }
  await E.click('.is-board [data-act=is-new]'); await E.locator('#isSaveF').waitFor(); await E.waitForTimeout(350);
  ok((await E.locator('.modal.is-modal').boundingBox()).width > 700, 'form bilgisayarda 720 px'); await E.screenshot({ path: path.join(OUT, 'td-form-pc.png') });

  // ---- 7) NöbetMatik satırı ve Damar & Enjeksiyon ayrı sayfa ----
  ok(!(await U.locator('.nmg-row').count()), 'geçiş kapalı birimde NöbetMatik satırı yok');
  await go(U, '#/nobetim'); await U.evaluate(() => { S.nmg = S.nmg || { url: 'x' }; S.mods.nmgecis = true; S.mods.atlas = true; renderNav(); route(); }); await U.waitForTimeout(700);
  ok(await vis(U, '.nmg-btn') && await over(U) <= 1, 'Nöbet sayfasında başlık yanında NöbetMatik düğmesi'); await U.screenshot({ path: path.join(OUT, 'td-nobet-tel.png') });
  await U.evaluate(() => { location.hash = '#/'; }); await U.locator('.nmg-row').waitFor();
  ok(await U.evaluate(() => { const r = document.querySelector('.nmg-row').getBoundingClientRect(), h = document.querySelector('#heroShift').getBoundingClientRect(); return r.top >= h.top && r.height <= 52; }), 'ana sayfada nöbet kartının altında ince satır'); await U.screenshot({ path: path.join(OUT, 'td-nmg-tel.png') });
  const nav = await E.evaluate(() => { S.nmg = S.nmg || { url: 'x' }; S.mods.nmgecis = true; S.mods.atlas = true; S.mods.doz = true; S.perm = Object.assign({}, S.perm, { atlas: 'view', doz: 'view' }); renderNav(); return [[...document.querySelectorAll('#sidebar a.nav-item')].slice(0, 2).map((a) => a.getAttribute('href')), !!document.querySelector('#sidebar a[href="#/atlas"]'), kxTools().some((t) => t.key === 'atlas')]; });
  ok(nav[0].join() === '#/,#/nmgecis/git' && nav[1] && !nav[2], 'menüde Ana sayfa’nın altında NöbetMatik; Damar & Enjeksiyon kendi satırında, Klinik Araçlar’da değil', nav);
  await E.keyboard.press('Escape'); await E.evaluate(() => { document.querySelectorAll('.overlay').forEach((x) => x.remove()); }); await E.screenshot({ path: path.join(OUT, 'td-menu-pc.png') });
} catch (e) { ok(false, 'beklenmeyen hata: ' + (e.stack || e)); }
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('\nTAMAM: tek düzen testleri geçti');
