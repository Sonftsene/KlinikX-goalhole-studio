// Klinik Araçlar (5.0.0 Doz, 5.1.0 Hesaplayıcılar, 5.2.0 Karar Rehberi, 5.3.0 Akademi, 5.4.0 hazır ilaçlar, 5.5.0 Kan Gazı) testi — uydurma verilerle.
// e2e.mjs (+ isteğe bağlı e2e-tenant.mjs) SONRASI aynı sitede çalışır. Sistem yöneticisi hesabı yoksa yönetici (ayse) ile açılır.
//   node e2e-klinik.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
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
function watch(page, tag) {
  page.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(`[${tag}] console: ${m.text()}`); });
}
async function ctx(tag, mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  const p = await c.newPage(); watch(p, tag); return { c, p };
}
const expectText = async (p, t, timeout = 8000) => { try { await p.getByText(t, { exact: false }).first().waitFor({ timeout }); } catch (e) { await p.screenshot({ path: path.join(OUT, 'FAIL-klinik.png') }); console.log('BODY:', (await p.locator('body').innerText()).slice(0, 1200)); throw e; } };
async function login(p, email, pw) {
  await p.goto(BASE);
  await p.fill('[data-form=login] [name=email]', email);
  await p.fill('[data-form=login] [name=password]', pw);
  await p.click('[data-form=login] button[type=submit]');
  await p.waitForFunction(() => typeof S !== 'undefined' && S.me);
}
const apiCall = (p, action, data = {}) => p.evaluate(([a, d]) => api(a, d), [action, data]);
const apiErr = (p, action, data = {}) => apiCall(p, action, data).then(() => 'kabul', (e) => e.message);
const noOverflow = async (p, tag) => { const w = await p.evaluate(() => document.documentElement.scrollWidth); if (w > 390) fail(`${tag}: telefonda yatay taşma ${w}px`); };
const rebootS = (p) => p.evaluate(async () => { const r = await api('boot'); S.mods = r.mods; S.perm = r.perm; if (typeof renderNav === 'function') renderNav(); return { mods: r.mods, perm: r.perm }; });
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

// ---- 0) Yönetici ve üye; sistem yöneticisi hesabı (yoksa aç) ----
const A = await ctx('ayse');
await login(A.p, 'ayse@test.com', 'Sifre1234');
const E = await ctx('elif', true);
await login(E.p, 'elif@test.com', 'YeniSifre99');
let sa = phpJson(`$u = m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1'); echo json_encode($u ?: null);`);
const SA_PW = 'SistemSifre123';
if (!sa) {
  const r = await apiCall(A.p, 'sa.create', { name: 'Deneme Sistem', email: 'sistem@test.com', password: SA_PW, current: 'Sifre1234' });
  await apiCall(A.p, 'sa.create.confirm', { code: totpAt(r.secret, Math.floor(Date.now() / 30000)) });
  sa = phpJson(`echo json_encode(m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1'));`);
  step('sistem yöneticisi hesabı açıldı (test)');
}
const env = phpJson(`$t = nm_tenant_default(); $u = m_one('SELECT id FROM superadmins WHERE id = ?', [${sa.id}]); echo json_encode(['tid' => (int)$t['id'], 'hid' => (int)$t['hospital_id'], 'last' => (int)m_setting('totp_last_${sa.id}', '0')]);`);

// ---- 1) Başlangıçta kapalı ----
let b = await rebootS(A.p);
if (b.mods.doz !== false) fail('doz başlangıçta açık: ' + b.mods.doz);
if (b.mods.hesap !== false) fail('hesap başlangıçta açık: ' + b.mods.hesap);
if (b.mods.karar !== false) fail('karar başlangıçta açık: ' + b.mods.karar);
if (b.mods.akademi !== false) fail('akademi başlangıçta açık: ' + b.mods.akademi);
if (b.mods.kangazi !== false) fail('kangazi başlangıçta açık: ' + b.mods.kangazi);
if (b.mods.rehber === false) fail('Telefon rehberi modülü etkilendi');
if (!/kapalı/.test(await apiErr(A.p, 'kx.list', { tool: 'doz' }))) fail('kapalı araç sunucuda yanıt verdi');
await A.p.goto(BASE + '#/');
await A.p.waitForTimeout(400);
if (await A.p.locator('.kx-home').count()) fail('kapalıyken ana sayfada kart var');
if (await A.p.locator('#sidebar').getByText('Doz Hesaplama').count()) fail('kapalıyken menüde görünüyor');
step('başlangıç: Doz Hesaplama kapalı (sunucu, menü, ana sayfa)');

// ---- 2) Sistem yöneticisi: Klinik sekmesi, tüm birimlerde aç ----
const SA = await ctx('sistem');
await SA.p.goto(BASE);
await apiCall(SA.p, 'sa.login', { email: sa.email, password: SA_PW });
while (Math.floor(Date.now() / 30000) + 1 <= env.last) await new Promise((r) => setTimeout(r, 1000));
await apiCall(SA.p, 'sa.totp', { code: totpAt(sa.totp_secret, Math.floor(Date.now() / 30000) + 1) });
await SA.p.goto(BASE + '#/sistem/klinik');
await SA.p.reload();
await expectText(SA.p, 'Onay bekleyen değişiklikler');
await expectText(SA.p, 'Genelde kapalı');
await SA.p.click('[data-act=kxs-mods]');
await SA.p.locator('.role-seg[data-k=doz]').waitFor();
if (!(await SA.p.locator('.role-seg[data-k=doz] button.on[data-v=off]').count())) fail('genel modüllerde doz “Kapalı” görünmüyor');
await SA.p.click('.role-seg[data-k=doz] button[data-v=on]');
await SA.p.click('#sysModSave');
await expectText(SA.p, 'Modüller kaydedildi');
b = await rebootS(A.p);
if (b.mods.doz !== true || b.perm.doz !== 'manage') fail('tüm birimlerde açınca: ' + JSON.stringify([b.mods.doz, b.perm.doz]));
const eb = await rebootS(E.p);
if (eb.perm.doz !== 'use') fail('üye yetkisi: ' + eb.perm.doz);
// Hastane modül penceresi "Genele uy" gösterir
const hm = await apiCall(SA.p, 'sa.modules.get', { kind: 'hospital', id: env.hid });
const hd = hm.modules.find((m) => m.key === 'doz');
if (hd.value !== 'inherit' || hd.hospital !== true) fail('hastane modülü: ' + JSON.stringify(hd));
step('sistem yöneticisi Klinik sekmesinden tüm birimlerde açtı; hastane “Genele uy”, birimde yönetici Yönetir, üye Kullanır');

// ---- 3) Genel içerik (panelden) ----
const gen = { name: 'Noradrenalin', group: 'Vazoaktif', stock_amount: '4', stock_unit: 'mg', stock_vol: '4', mix_amount: '8', mix_unit: 'mg', mix_vol: '100', dose_format: 'mcgkgmin', dose_min: '0,01', dose_max: '1', route: 'Santral kateter', note: '' };
const g1 = await apiCall(SA.p, 'sa.kx.save', { tool: 'doz', data: gen });
if (!/birlikte/.test(await apiErr(SA.p, 'sa.kx.save', { tool: 'doz', data: Object.assign({}, gen, { mix_vol: '' }) }))) fail('hazırlama yarım girilince kabul edildi');
if (!/uyumlu/.test(await apiErr(SA.p, 'sa.kx.save', { tool: 'doz', data: Object.assign({}, gen, { mix_unit: 'unit' }) }))) fail('birim uyumsuzluğu kabul edildi');
if ((await apiErr(E.p, 'sa.kx.save', { tool: 'doz', data: gen })) === 'kabul') fail('üye genel içerik ekledi');
let L = await apiCall(A.p, 'kx.list', { tool: 'doz' });
if (L.items.length !== 1 || L.items[0].scope !== 'g' || L.items[0].can_edit) fail('birimde genel kayıt: ' + JSON.stringify(L.items.map((x) => [x.scope, x.can_edit])));
if (JSON.stringify(L.add) !== '["t"]' || !L.approval) fail('yönetici ekleme düzeyi / onay: ' + JSON.stringify([L.add, L.approval]));
const LE = await apiCall(E.p, 'kx.list', { tool: 'doz' });
if (LE.add.length) fail('üye içerik ekleyebiliyor');
if (!/yetki/.test(await apiErr(E.p, 'kx.save', { tool: 'doz', scope: 't', data: gen }))) fail('üye kayıt ekledi');
step('genel içerik eklendi (doğrulama: yarım hazırlama, birim uyumsuzluğu, üye engeli)');

// ---- 4) Birim kurum değişikliği → onay ----
const ov = await apiCall(A.p, 'kx.save', { tool: 'doz', scope: 't', base_id: g1.id, data: Object.assign({}, gen, { mix_amount: '4', mix_vol: '50', note: 'Birimde 4 mg / 50 mL hazırlanır.' }) });
if (ov.status !== 'pending') fail('kurum değişikliği onaya düşmedi: ' + ov.status);
L = await apiCall(A.p, 'kx.list', { tool: 'doz' });
if (L.items.length !== 1 || L.items[0].scope !== 'g' || L.mine.length !== 1) fail('onay beklerken liste: ' + JSON.stringify([L.items.length, L.mine.length]));
if ((await apiErr(A.p, 'kx.decide', { tool: 'doz', id: ov.id, ok: true })) === 'kabul') fail('birim yöneticisi kendi önerisini onayladı');
await SA.p.reload();
await expectText(SA.p, 'Kurum değişikliği');
await SA.p.screenshot({ path: path.join(OUT, 'k-sistem-onay.png'), fullPage: true });
await SA.p.locator('[data-act=kxs-decide][data-ok="1"]').first().click();
await expectText(SA.p, 'Onaylandı ve yayımlandı');
L = await apiCall(A.p, 'kx.list', { tool: 'doz' });
const it = L.items[0];
if (L.items.length !== 1 || it.scope !== 't' || !it.base || it.base.data.mix_vol !== 100 || it.data.mix_vol !== 50 || !it.can_edit) fail('onaydan sonra: ' + JSON.stringify(L.items.map((x) => [x.scope, x.data.mix_vol, x.base && x.base.data.mix_vol])));
const h1 = await apiCall(A.p, 'kx.history', { tool: 'doz', id: it.id });
if (h1.items.length !== 1 || h1.items[0].action !== 'override' || !/Sistem yöneticisi/.test(h1.items[0].approved_by || '')) fail('geçmiş: ' + JSON.stringify(h1.items));
step('birim kurum değişikliği onaya düştü, sistem yöneticisi onayladı; birim kendi değerini, yanında genel değeri görüyor; geçmişte onaylayan');

// ---- 5) Düzenleme onaya, ret nedeni; onay kapalıyken doğrudan ----
const ed = await apiCall(A.p, 'kx.save', { tool: 'doz', id: it.id, data: Object.assign({}, it.data, { note: 'Düzeltme önerisi' }) });
if (ed.status !== 'pending') fail('düzenleme onaya düşmedi');
L = await apiCall(A.p, 'kx.list', { tool: 'doz' });
if (L.items[0].pending_id !== ed.id || L.items[0].data.note !== 'Birimde 4 mg / 50 mL hazırlanır.') fail('bekleyen düzenleme yayındakini değiştirdi');
if (!/neden/i.test(await apiErr(SA.p, 'sa.kx.decide', { id: ed.id, ok: false, reason: '' }))) fail('nedensiz ret kabul edildi');
await apiCall(SA.p, 'sa.kx.decide', { id: ed.id, ok: false, reason: 'Kaynak belirtin.' });
L = await apiCall(A.p, 'kx.list', { tool: 'doz' });
if (L.mine[0].status !== 'rejected' || L.mine[0].reason !== 'Kaynak belirtin.') fail('ret birime görünmüyor');
await apiCall(SA.p, 'sa.kx.cfg', { tool: 'doz', scope: 't', sid: env.tid, approval: '0' });
const ed2 = await apiCall(A.p, 'kx.save', { tool: 'doz', id: it.id, data: Object.assign({}, it.data, { note: 'Onaysız düzeltme' }) });
L = await apiCall(A.p, 'kx.list', { tool: 'doz' });
if (ed2.status !== 'live' || L.items[0].version !== 2 || L.items[0].data.note !== 'Onaysız düzeltme') fail('onay kapalıyken düzenleme: ' + JSON.stringify([ed2.status, L.items[0].version]));
await apiCall(SA.p, 'sa.kx.cfg', { tool: 'doz', scope: 't', sid: env.tid, approval: 'inherit' });
step('düzenleme onaya düştü, nedenli ret birime göründü; birimde onay kapatılınca doğrudan yayınlandı (sürüm 2)');

// ---- 6) Kim ekler: hastane “yalnız sistem yöneticisi”, birim üstüne yazar; hastane içeriği ekleyen birim ----
await apiCall(SA.p, 'sa.kx.cfg', { tool: 'doz', scope: 'h', sid: env.hid, unit_author: 'sa' });
L = await apiCall(A.p, 'kx.list', { tool: 'doz' });
if (L.add.length || L.items[0].can_edit) fail('“yalnız sistem yöneticisi” iken yönetici ekleyebiliyor');
if (!/yetki/.test(await apiErr(A.p, 'kx.save', { tool: 'doz', id: it.id, data: it.data }))) fail('yetkisiz düzenleme kabul edildi');
await apiCall(SA.p, 'sa.kx.cfg', { tool: 'doz', scope: 't', sid: env.tid, unit_author: 'admin' });
L = await apiCall(A.p, 'kx.list', { tool: 'doz' });
if (JSON.stringify(L.add) !== '["t"]') fail('birim ayarı hastaneyi geçmedi: ' + JSON.stringify(L.add));
await apiCall(SA.p, 'sa.kx.cfg', { tool: 'doz', scope: 'h', sid: env.hid, unit_author: 'inherit', hosp_units: [env.tid] });
await apiCall(SA.p, 'sa.kx.cfg', { tool: 'doz', scope: 't', sid: env.tid, unit_author: 'inherit' });
L = await apiCall(A.p, 'kx.list', { tool: 'doz' });
if (JSON.stringify(L.add) !== '["h","t"]') fail('hastane içeriği ekleyen birim: ' + JSON.stringify(L.add));
const hp = await apiCall(A.p, 'kx.save', { tool: 'doz', scope: 'h', data: { name: 'Midazolam', group: 'Sedatif', stock_amount: '5', stock_unit: 'mg', stock_vol: '5', mix_amount: '50', mix_unit: 'mg', mix_vol: '50', dose_format: 'mgkgh', dose_min: '0,02', dose_max: '0,1' } });
if (hp.status !== 'pending') fail('hastane içeriği onaya düşmedi');
await apiCall(SA.p, 'sa.kx.decide', { id: hp.id, ok: true });
L = await apiCall(A.p, 'kx.list', { tool: 'doz' });
if (!L.items.some((x) => x.title === 'Midazolam' && x.scope === 'h')) fail('hastane içeriği listede yok');
if (!/yetki/.test(await apiErr(E.p, 'kx.delete', { tool: 'doz', id: hp.id }))) fail('üye hastane içeriğini kaldırdı');
await SA.p.reload();
await SA.p.locator('#kxsCfg select[data-change=kxs-scope]').selectOption(`h:${env.hid}`);
await SA.p.locator('.kxs-hu').first().waitFor();
if (!(await SA.p.locator('.kxs-hu:checked').count())) fail('panel: hastane içeriği ekleyen birim işaretli değil');
step('kim ekler: hastane “yalnız sistem yöneticisi” birimi kapattı, birim ayarı üstüne yazdı; seçilen birim hastane içeriği ekledi (onayla)');

// ---- 7) Arayüz: menü, ana sayfa kartı, hesaplar ----
await A.p.goto(BASE + '#/');
await A.p.reload();
await A.p.locator('.kx-home').waitFor();
await A.p.locator('#sidebar').getByText('Doz Hesaplama').waitFor();
await A.p.screenshot({ path: path.join(OUT, 'k-anasayfa.png') });
await A.p.locator('.kx-home [name=q]').fill('noradrenalin');
await A.p.locator('.kx-home [name=q]').press('Enter');
await A.p.waitForURL(/#\/klinik\/doz/);
await A.p.locator('.kx-chosen').waitFor();
if (!(await A.p.locator('.kx-mode, .kx-modes button.on', { hasText: 'Pompa hızı' }).count())) fail('hazırlaması olan ilaç seçilince pompa hızına geçmedi');
await A.p.fill('#kxForm [name=weight]', '70');
await A.p.fill('#kxForm [name=target]', '0,1');
await A.p.click('#kxForm button[type=submit]');
await expectText(A.p, '5,25 mL/saat'); // 4 mg / 50 mL = 80 mcg/mL; 0,1 × 70 × 60 = 420 mcg/saat
await expectText(A.p, '80 mcg/mL');
if (await A.p.locator('.kx-note.danger').count()) fail('aralık içindeki dozda uyarı');
await A.p.fill('#kxForm [name=target]', '2');
await A.p.click('#kxForm button[type=submit]');
await expectText(A.p, 'kayıtlı aralığın dışında');
await A.p.screenshot({ path: path.join(OUT, 'k-doz-pompa.png'), fullPage: true });
await A.p.fill('#kxForm [name=target]', '');
await A.p.click('[data-act=kx-mode][data-m=wizard]');
if ((await A.p.inputValue('#kxForm [name=weight]')) !== '70') fail('hesap türü değişince kilo silindi');
await A.p.click('[data-act=kx-unsel]');
await A.p.fill('#kxForm [name=dose]', '5');
await A.p.fill('#kxForm [name=stockAmount]', '10');
await A.p.fill('#kxForm [name=stockVol]', '2');
await A.p.click('#kxForm button[type=submit]');
await expectText(A.p, 'Tam ampul olarak: 1 adet'); // 5 mg; 10 mg / 2 mL → 1 mL, 0,5 ampul
if ((await A.p.locator('.kx-res.primary strong').first().innerText()) !== '1 mL') fail('tek doz çekilecek hacim: ' + await A.p.locator('.kx-res.primary strong').first().innerText());
await A.p.click('[data-act=kx-mode][data-m=pump]');
await A.p.selectOption('#kxForm [name=doseFormat]', 'unitkgmin');
await A.p.fill('#kxForm [name=target]', '1');
await A.p.fill('#kxForm [name=drugAmount]', '5');
await A.p.fill('#kxForm [name=finalVol]', '50');
await A.p.click('#kxForm button[type=submit]');
await expectText(A.p, 'ünite bazlı doz için ilaç birimi ünite olmalı');
const draftKeys = await A.p.evaluate(() => Object.keys(localStorage).filter((k) => /resume|draft|taslak/i.test(k)).map((k) => localStorage.getItem(k)).join(' '));
if (/\b70\b/.test(draftKeys)) fail('hesap değerleri taslak olarak saklandı');
step('arayüz: menüde KLİNİK, ana sayfa kartından arama → ilaç seçildi, pompa 5,25 mL/saat, aralık dışı uyarı, tek doz 1 mL, birim uyumsuzluğu hatası; değerler saklanmıyor');

// İçerik ekleme formu (arayüz) → onaya
await A.p.click('[data-act=kx-new]');
await A.p.locator('#kxItemF').waitFor();
await A.p.fill('#kxItemF [name=name]', 'Dobutamin');
await A.p.fill('#kxItemF [name=stock_amount]', '250');
await A.p.fill('#kxItemF [name=stock_vol]', '20');
await A.p.click('.modal button[form=kxItemF]');
await expectText(A.p, 'onayına gönderildi');
await expectText(A.p, 'Birimin önerileri');
step('arayüz: “İçerik ekle” formu (düzey seçimi) öneriyi onaya gönderdi');

// ---- 8) Telefon ----
await E.p.goto(BASE + '#/');
await E.p.reload();
await E.p.locator('.kx-home').waitFor();
await noOverflow(E.p, 'ana sayfa');
await E.p.screenshot({ path: path.join(OUT, 'k-anasayfa-mobile.png') });
await E.p.click('.kx-tile');
await E.p.locator('#kxForm').waitFor();
await E.p.locator('.kx-lib .kx-row', { hasText: 'Noradrenalin' }).click();
await E.p.fill('#kxForm [name=weight]', '80');
await E.p.fill('#kxForm [name=target]', '0,05');
await E.p.click('#kxForm button[type=submit]');
await expectText(E.p, '3 mL/saat'); // 0,05 × 80 × 60 = 240 mcg/saat ÷ 80 mcg/mL
await noOverflow(E.p, 'doz ekranı');
await E.p.screenshot({ path: path.join(OUT, 'k-doz-mobile.png'), fullPage: true });
if (await E.p.locator('[data-act=kx-new]').count()) fail('üyede İçerik ekle düğmesi');
const LE2 = await apiCall(E.p, 'kx.list', { tool: 'doz' });
const dob = (await apiCall(A.p, 'kx.list', { tool: 'doz' })).mine.find((x) => x.title === 'Dobutamin');
if (LE2.mine.length) fail('üye birimin önerilerini görüyor');
if (!dob || !/sorumlusu/.test(await apiErr(E.p, 'kx.delete', { tool: 'doz', id: dob.id }))) fail('üye birimin önerisini geri çekebildi');
if (!/örn\./.test(await E.p.getAttribute('#kxForm [name=drugAmount]', 'placeholder') || '')) fail('örnek değer “örn.” ile gösterilmiyor');
step('telefon: kart, araç ekranı ve hesap taşmasız; üyede ekleme düğmesi yok');

// ---- 9) Kullanım istatistikleri ----
await A.p.waitForTimeout(300);
let st = await apiCall(SA.p, 'sa.kx.stats', { days: 30, level: 'g' });
if (st.total.opens < 2 || st.total.calcs < 2 || st.total.users !== 2 || st.rows.length !== 1 || st.rows[0].id !== env.hid) fail('genel istatistik: ' + JSON.stringify(st.total) + JSON.stringify(st.rows));
st = await apiCall(SA.p, 'sa.kx.stats', { days: 7, level: 't', id: env.tid, tool: 'doz' });
const names = st.rows.map((x) => x.name).sort().join(',');
if (!/Ayşe/.test(names) || !/Elif/.test(names)) fail('kişi istatistiği: ' + names);
await SA.p.reload();
await expectText(SA.p, 'Kullanım istatistikleri');
await SA.p.locator('#kxsStats [data-act=kxs-down]').first().click();
await SA.p.locator('#kxsStats .kx-trail [data-act=kxs-up]').first().waitFor();
await SA.p.locator('#kxsStats th', { hasText: 'Birim' }).waitFor();
await SA.p.locator('#kxsStats [data-act=kxs-down]').first().click();
try { await SA.p.waitForFunction(() => document.querySelectorAll('#kxsStats .kx-trail [data-act=kxs-up]').length === 2, null, { timeout: 8000 }); } catch (e) { fail('istatistik düzey yolu: ' + await SA.p.locator('#kxsStats .kx-trail').innerText()); }
if ((await SA.p.locator('#kxsStats thead th').first().innerText()) !== 'Kişi') fail('kişi düzeyi tablosu yok');
await SA.p.locator('#kxsStats').getByText('Ayşe', { exact: false }).first().waitFor();
await SA.p.screenshot({ path: path.join(OUT, 'k-sistem-istatistik.png'), fullPage: true });
await SA.p.click('#kxsStats [data-act=kxs-up][data-i="0"]');
await expectText(SA.p, 'Kullanan birim');
step('istatistik: genel → hastane → birim → kişi (açılış, hesaplama, kişi sayısı); birim yöneticisi göremez');

// ---- 10) Kaldırma: birim değişikliği kalkınca genel değer geri gelir ----
await apiCall(SA.p, 'sa.kx.cfg', { tool: 'doz', scope: 'h', sid: env.hid, hosp_units: [] });
await apiCall(A.p, 'kx.delete', { tool: 'doz', id: it.id });
L = await apiCall(A.p, 'kx.list', { tool: 'doz' });
const nor = L.items.find((x) => x.title === 'Noradrenalin');
if (!nor || nor.scope !== 'g' || nor.data.mix_vol !== 100) fail('kaldırınca genel değer dönmedi');
const h2 = await apiCall(SA.p, 'sa.audit');
if (!h2.items.some((x) => x.action === 'kx.cfg') || !h2.items.some((x) => x.action === 'kx.approve')) fail('sistem günlüğünde klinik kayıtları yok');
step('birim değişikliği kaldırılınca genel değer geri geldi; sistem günlüğünde ayar ve onay kayıtları');

// ---- 11) Hesaplayıcılar (5.1.0) ----
if (!/kapalı/.test(await apiErr(A.p, 'kx.list', { tool: 'hesap' }))) fail('kapalı Hesaplayıcılar sunucuda yanıt verdi');
await apiCall(SA.p, 'sa.modules.save', { kind: 'all', id: 0, modules: { hesap: 'on' } });
b = await rebootS(A.p);
if (b.mods.hesap !== true || b.perm.hesap !== 'manage') fail('hesap açılınca: ' + JSON.stringify([b.mods.hesap, b.perm.hesap]));
await A.p.goto(BASE + '#/klinik/hesap');
await A.p.reload();
await A.p.locator('#khSide .kh-list').first().waitFor();
if ((await A.p.locator('#khSide .kh-pick').count()) < 80) fail('hesaplayıcı listesi eksik: ' + await A.p.locator('#khSide .kh-pick').count());
await A.p.locator('[data-input=kh-q]').pressSequentially('egfr');
await A.p.waitForTimeout(200);
if ((await A.p.locator('[data-input=kh-q]').inputValue()) !== 'egfr') fail('arama kutusu yazarken odağı kaybetti');
await A.p.click('[data-act=kh-pick][data-k=ckdepi2021]');
await A.p.locator('#khForm').waitFor();
if (!/#\/klinik\/hesap\/ckdepi2021$/.test(A.p.url())) fail('adres güncellenmedi: ' + A.p.url());
await expectText(A.p, 'Sonuç için girin');
await A.p.fill('#kh_scr', '1');
await A.p.fill('#kh_age', '60');
await A.p.selectOption('#kh_sex', 'm');
await A.p.locator('.kh-res .kh-val strong', { hasText: '86' }).waitFor();
await expectText(A.p, 'G2');
await A.p.fill('#kh_scr', '88');
await A.p.locator('#khOut .kx-err').waitFor();
await A.p.fill('#kh_scr', '1,0');
await A.p.locator('.kh-res').waitFor();
await A.p.click('.kh-head [data-act=kh-fav]');
if (!(await A.p.evaluate(() => (localStorage.getItem('nm-kh-fav') || '').includes('ckdepi2021')))) fail('favori kaydedilmedi');
await A.p.click('[data-act=kh-pick][data-k=ckdepi2021]');
await A.p.screenshot({ path: path.join(OUT, 'k-hesap.png'), fullPage: true });
// SOFA: alanlar ve değer
await A.p.goto(BASE + '#/');
await A.p.locator('.kx-home [name=q]').fill('sofa');
await A.p.locator('.kx-home [name=q]').press('Enter');
await A.p.waitForURL(/#\/klinik\/hesap\/sofa$/);
await A.p.locator('#khForm').waitFor();
for (const [k, x] of [['pf', '250'], ['plt', '120'], ['bili', '1,5'], ['gcs', '13'], ['cr', '2,5']]) await A.p.fill('#kh_' + k, x);
await A.p.selectOption('#kh_cv', '3');
await A.p.selectOption('#kh_uo', '9');
await A.p.locator('.kh-res .kh-val strong', { hasText: '10' }).waitFor();
await A.p.goto(BASE + '#/');
await A.p.locator('.kx-home [name=q]').fill('noradrenalin');
await A.p.locator('.kx-home [name=q]').press('Enter');
await A.p.waitForURL(/#\/klinik\/doz/);
step('hesaplayıcılar: liste, arama, seçim (adres), canlı eGFR 86 / G2, birim hatası, favori; ana sayfa araması SOFA’yı açtı (10), ilaç adı Doz Hesaplama’ya gitti');

// Kurum notları: birim notu onaya, yineleme engeli, panelden genel not
L = await apiCall(A.p, 'kx.list', { tool: 'hesap' });
if (JSON.stringify(L.add) !== '["t"]' || !L.approval) fail('hesap ekleme düzeyi / onay: ' + JSON.stringify([L.add, L.approval]));
await A.p.goto(BASE + '#/klinik/hesap/ckdepi2021');
await A.p.locator('[data-act=kh-note-new]').click();
await A.p.fill('#khNoteF [name=note]', 'Birimimizde kontrast öncesi eGFR < 30 ise nefroloji ile görüşülür.');
await A.p.click('.modal button[form=khNoteF]');
await expectText(A.p, 'onayına gönderildi');
await expectText(A.p, 'Onay bekliyor');
if (!/zaten/.test(await apiErr(A.p, 'kx.save', { tool: 'hesap', scope: 't', data: { calc: 'ckdepi2021', name: 'x', note: 'ikinci' } }))) fail('aynı hesaplayıcıya ikinci not kabul edildi');
if (!/Geçersiz|bulunamadı|hesaplayıcı/i.test(await apiErr(A.p, 'kx.save', { tool: 'hesap', scope: 't', data: { calc: 'Bad Key!', name: 'x', note: 'y' } }))) fail('geçersiz hesaplayıcı anahtarı kabul edildi');
if ((await apiErr(E.p, 'kx.save', { tool: 'hesap', scope: 't', data: { calc: 'gcs', name: 'GKS', note: 'üye' } })) === 'kabul') fail('üye not ekledi');
await SA.p.reload();
await expectText(SA.p, 'Hesaplayıcı notu');
const pend = (await apiCall(SA.p, 'sa.kx.get')).pending.find((x) => x.tool === 'hesap' || (x.data && x.data.calc));
if (!pend) fail('hesap notu onay listesinde yok');
else await apiCall(SA.p, 'sa.kx.decide', { id: pend.id, ok: true });
const gn = await apiCall(SA.p, 'sa.kx.save', { tool: 'hesap', data: { calc: 'sofa', name: 'SOFA', note: 'Genel not: SOFA günlük hesaplanır.' } });
if (!/zaten/.test(await apiErr(SA.p, 'sa.kx.save', { tool: 'hesap', data: { calc: 'sofa', name: 'SOFA', note: 'ikinci' } }))) fail('ikinci genel not kabul edildi');
if (!/değiştirilemez/.test(await apiErr(SA.p, 'sa.kx.save', { tool: 'hesap', id: gn.id, data: { calc: 'gcs', name: 'GKS', note: 'taşı' } }))) fail('not başka hesaplayıcıya taşındı');
await A.p.reload();
await A.p.locator('.kh-note-t', { hasText: 'nefroloji' }).waitFor();
await A.p.screenshot({ path: path.join(OUT, 'k-hesap-not.png'), fullPage: true });
await E.p.goto(BASE + '#/klinik/hesap/sofa');
await E.p.reload();
await E.p.locator('.kh-note-t', { hasText: 'SOFA günlük' }).waitFor();
if (await E.p.locator('[data-act=kh-note-new]').count()) fail('üyede Not ekle düğmesi');
await E.p.fill('#kh_pf', '90');
await E.p.selectOption('#kh_vent', '1');
for (const [k, x] of [['plt', '15'], ['bili', '13'], ['gcs', '5'], ['cr', '1']]) await E.p.fill('#kh_' + k, x);
await E.p.selectOption('#kh_cv', '4');
await E.p.selectOption('#kh_uo', '4');
await E.p.locator('.kh-res .kh-val strong', { hasText: '24' }).waitFor();
await noOverflow(E.p, 'hesaplayıcı');
await E.p.screenshot({ path: path.join(OUT, 'k-hesap-mobile.png'), fullPage: true });
step('kurum notu: birim notu onaya düştü (arayüz), yineleme / geçersiz anahtar / üye engellendi, onaylanınca birimde göründü; genel not tüm birimlere, başka hesaplayıcıya taşınamaz; telefonda SOFA 24 taşmasız');

// Kullanım: hesaplayıcı bazında
await A.p.waitForTimeout(300);
st = await apiCall(SA.p, 'sa.kx.stats', { days: 30, level: 'g', tool: 'hesap' });
const ck = (st.calcs || []).find((x) => x.key === 'ckdepi2021'), so = (st.calcs || []).find((x) => x.key === 'sofa');
if (!ck || !so || so.users !== 2 || st.total.calcs < 3) fail('hesaplayıcı istatistiği: ' + JSON.stringify([st.total, st.calcs]));
if (!/Geçersiz/.test(await apiErr(A.p, 'kx.hit', { tool: 'hesap', ev: 'c:Bad Key' }))) fail('geçersiz olay kabul edildi');
await SA.p.reload();
await expectText(SA.p, 'En çok kullanılan hesaplayıcılar');
await SA.p.locator('#kxsStats td', { hasText: 'CKD-EPI' }).first().waitFor();
await SA.p.screenshot({ path: path.join(OUT, 'k-sistem-hesap.png'), fullPage: true });
step('istatistik: hesaplayıcı bazında kullanım (kişi sayısıyla) ve panelde adıyla liste');

// ---- 12) Karar Rehberi (5.2.0) ----
if (!/kapalı/.test(await apiErr(A.p, 'kx.list', { tool: 'karar' }))) fail('kapalı Karar Rehberi sunucuda yanıt verdi');
await apiCall(SA.p, 'sa.modules.save', { kind: 'all', id: 0, modules: { karar: 'on' } });
b = await rebootS(A.p);
if (b.mods.karar !== true || b.perm.karar !== 'manage') fail('karar açılınca: ' + JSON.stringify([b.mods.karar, b.perm.karar]));
// İçe aktarma: geçerli, hatalı, yinelenen
const imp = [
  { name: 'Noradrenalin', type: 'ilac', cat: 'Vazoaktif', sub: 'Vazopressör · α1 agonist', summary: 'Deneme kaydı.', sec: { when: ['Sıvıya dirençli hipotansiyon'], avoid: '- Düzeltilmemiş hipovolemi', prep: ['4 mg / 50 mL'], safety: ['Santral kateter tercih edilir', 'Ekstravazasyonda infüzyonu durdur'], mon: ['MAP, laktat'], mix: ['Alkali çözeltilerle aynı hattan verilmez'] }, tags: ['şok'], ref: 'Deneme kaynağı', refs: [{ label: 'Deneme kılavuzu', url: 'https://example.org/kilavuz', note: 'Kılavuz' }], evidence: 'Deneme kanıtı', reviewed: '2026-05-09' },
  { name: 'Anafilaksi akışı', type: 'akis', cat: 'Acil', sec: { steps: '1. Tetikleyiciyi kaldır\n2. Adrenalin IM\n3. Sıvı' } },
  { name: '', cat: 'X', sec: { when: ['a'] } },
  { name: 'Boş kayıt', cat: 'X' },
  { name: 'Noradrenalin', cat: 'Vazoaktif', sec: { when: ['yinelenen'] } },
];
let ir = await apiCall(SA.p, 'sa.kx.import', { tool: 'karar', items: imp });
if (ir.added !== 2 || ir.skipped !== 1 || ir.error_count !== 2) fail('içe aktarma: ' + JSON.stringify(ir));
ir = await apiCall(SA.p, 'sa.kx.import', { tool: 'karar', items: [imp[0]] });
if (ir.added !== 0 || ir.skipped !== 1) fail('ikinci içe aktarma atlamadı: ' + JSON.stringify(ir));
ir = await apiCall(SA.p, 'sa.kx.import', { tool: 'karar', items: [Object.assign({}, imp[0], { summary: 'Güncellendi.' })], replace: 1 });
if (ir.updated !== 1) fail('güncellemeli içe aktarma: ' + JSON.stringify(ir));
if ((await apiErr(A.p, 'sa.kx.import', { tool: 'karar', items: imp })) === 'kabul') fail('birim yöneticisi içe aktardı');
ir = await apiCall(SA.p, 'sa.kx.import', { tool: 'karar', items: [{ name: 'Kötü bağlantı', cat: 'X', sec: { when: ['a'] }, refs: [{ label: 'x', url: 'javascript:alert(1)' }] }, { name: 'Kötü tarih', cat: 'X', sec: { when: ['a'] }, reviewed: '09.05.2026' }] });
if (ir.added !== 0 || ir.error_count !== 2) fail('geçersiz kaynak bağlantısı/tarih kabul edildi: ' + JSON.stringify(ir));
if (!/zaten/.test(await apiErr(SA.p, 'sa.kx.save', { tool: 'karar', data: { name: 'Noradrenalin', cat: 'Vazoaktif', sec: { when: ['x'] } } }))) fail('aynı adlı ikinci genel kayıt kabul edildi');
L = await apiCall(A.p, 'kx.list', { tool: 'karar' });
const nk = L.items.find((x) => x.data.key === 'noradrenalin');
if (!nk || nk.data.summary !== 'Güncellendi.' || nk.data.sec.avoid[0] !== 'Düzeltilmemiş hipovolemi' || L.items.find((x) => x.data.key === 'anafilaksi-akisi').data.sec.steps.length !== 3) fail('içe aktarılan kayıt: ' + JSON.stringify(nk && nk.data));
step('Karar Rehberi: genelde kapalı → açıldı; içe aktarma (2 eklendi, 2 hatalı, yinelenen atlandı, güncelleme), madde işaretleri temizlendi, birim aktaramaz');

// Arayüz: liste, arama, kayıt, kişisel liste ve not
await A.p.goto(BASE + '#/klinik/karar');
await A.p.reload();
await A.p.locator('#kbSide .kh-list').waitFor();
await A.p.locator('[data-input=kb-q]').pressSequentially('nora');
await A.p.click('[data-act=kb-pick][data-k=noradrenalin]');
if (!/#\/klinik\/karar\/noradrenalin$/.test(A.p.url())) fail('adres güncellenmedi: ' + A.p.url());
await A.p.locator('.kb-sec.kb-danger', { hasText: 'Düzeltilmemiş hipovolemi' }).waitFor();
await A.p.locator('.kb-sec.kb-warn li', { hasText: 'Santral kateter' }).waitFor();
await A.p.locator('.kb-sec', { hasText: 'Etkileşim / geçimsizlik' }).waitFor();
if ((await A.p.locator('.kb-refs a[href="https://example.org/kilavuz"][rel~=noopener]').count()) !== 1) fail('kaynak bağlantısı gösterilmedi');
if (!/Deneme kanıtı/.test(await A.p.locator('#kbMain').innerText())) fail('kanıt düzeyi gösterilmedi');
if ((await A.p.locator('#kbMain .kb-gen').count()) !== 1) fail('ilaç kaydında genel güvenlik ilkeleri yok');
await A.p.click('#kbMain [data-act=kb-fav]');
if (!(await A.p.evaluate(() => (localStorage.getItem('nm-kb-fav') || '').includes('noradrenalin')))) fail('kişisel listeye eklenmedi');
await A.p.locator('.kb-my summary').click();
await A.p.fill('.kb-my textarea', 'Kendi notum');
await A.p.waitForTimeout(600);
if (!(await A.p.evaluate(() => (localStorage.getItem('nm-kb-note') || '').includes('Kendi notum')))) fail('kişisel not saklanmadı');
// Kurum notu (birim) → onay
await A.p.click('[data-act=kb-note-new]');
await A.p.fill('#kbNoteF [name=note]', 'Pompa değişiminde çift pompa ile köprü yapılır.');
await A.p.click('.modal button[form=kbNoteF]');
await expectText(A.p, 'onayına gönderildi');
if (!/zaten/.test(await apiErr(A.p, 'kx.save', { tool: 'karar', scope: 't', data: { kind: 'note', key: 'noradrenalin', name: 'Noradrenalin', note: 'ikinci' } }))) fail('ikinci birim notu kabul edildi');
// Kurum değişikliği (birim) → onay
await A.p.click('[data-act=kb-override]');
await A.p.locator('#kbForm').waitFor();
if ((await A.p.inputValue('#kbForm [name=name]')) !== 'Noradrenalin') fail('kurum değişikliği formu üst kaydı kopyalamadı');
await A.p.fill('#kbForm [name=sec_prep]', '8 mg / 100 mL (birim standardı)');
await A.p.fill('#kbForm [name=name]', 'Noradrenalin');
await A.p.click('.modal button[form=kbForm]');
await expectText(A.p, 'onayına gönderildi');
// Yeni birim kaydı (arayüz) → onay
await A.p.click('[data-act=kb-new]');
await A.p.fill('#kbForm [name=name]', 'Deneme protokolü');
await A.p.selectOption('#kbForm [name=type]', 'konu');
await A.p.fill('#kbForm [name=cat]', 'Birim');
await A.p.fill('#kbForm [name=sec_when]', 'Birim içi deneme');
await A.p.click('.modal button[form=kbForm]');
await expectText(A.p, 'onayına gönderildi');
await expectText(A.p, 'Birimin önerileri');
if ((await apiErr(E.p, 'kx.save', { tool: 'karar', scope: 't', data: { name: 'Üye', cat: 'X', sec: { when: ['x'] } } })) === 'kabul') fail('üye rehber kaydı ekledi');
await A.p.screenshot({ path: path.join(OUT, 'k-karar.png'), fullPage: true });
// Sistem yöneticisi onaylar
const pk = (await apiCall(SA.p, 'sa.kx.get')).pending.filter((x) => x.tool === 'karar');
if (pk.length !== 3) fail('onay bekleyen rehber önerisi: ' + pk.length);
for (const p of pk) await apiCall(SA.p, 'sa.kx.decide', { id: p.id, ok: true });
L = await apiCall(A.p, 'kx.list', { tool: 'karar' });
const ov2 = L.items.find((x) => x.data.key === 'noradrenalin' && x.data.kind === 'entry');
if (!ov2 || ov2.scope !== 't' || !ov2.base || ov2.data.sec.prep[0] !== '8 mg / 100 mL (birim standardı)' || ov2.base.data.sec.prep[0] !== '4 mg / 50 mL') fail('kurum değişikliği: ' + JSON.stringify(ov2 && [ov2.scope, ov2.data.sec.prep, ov2.base && ov2.base.data.sec.prep]));
if (!L.items.some((x) => x.data.kind === 'note' && x.scope === 't')) fail('birim notu yayında değil');
if (!/değiştirilemez/.test(await apiErr(A.p, 'kx.save', { tool: 'karar', id: ov2.id, data: Object.assign({}, ov2.data, { key: 'baska' }) }))) fail('kurum değişikliğinin anahtarı değişti');
// Genel not (sistem yöneticisi, birimde sanal değil: panelden) → birim üye görür; telefon
await apiCall(SA.p, 'sa.kx.save', { tool: 'karar', data: { kind: 'note', key: 'noradrenalin', name: 'Noradrenalin', note: 'Genel not: hedef MAP ≥ 65.' } });
await E.p.goto(BASE + '#/klinik/karar/noradrenalin');
await E.p.reload();
await E.p.locator('.kh-note-t', { hasText: 'hedef MAP' }).waitFor();
await E.p.locator('.kh-note-t', { hasText: 'çift pompa' }).waitFor();
await E.p.locator('.kb-sec li', { hasText: '8 mg / 100 mL' }).waitFor();
await E.p.click('[data-act=kb-base]');
await E.p.locator('.kb-basebox li', { hasText: '4 mg / 50 mL' }).waitFor();
if (await E.p.locator('[data-act=kb-note-new], [data-act=kb-new], [data-act=kb-edit]').count()) fail('üyede düzenleme düğmeleri');
await noOverflow(E.p, 'karar rehberi');
await E.p.screenshot({ path: path.join(OUT, 'k-karar-mobile.png'), fullPage: true });
await E.p.click('[data-act=kb-doz]');
await E.p.waitForURL(/#\/klinik\/doz/);
step('Karar Rehberi arayüz: arama, kayıt (bölümler renkli), kişisel liste / not; birim notu, kurum değişikliği ve yeni kayıt onaya → onaylandı; üye genel + birim notunu, değişikliği ve üst kaydı görüyor; Doz Hesaplama’ya geçiş; telefonda taşmasız');

// İstatistik ve panel
await A.p.waitForTimeout(300);
st = await apiCall(SA.p, 'sa.kx.stats', { days: 30, level: 'g', tool: 'karar' });
const gk = (st.guides || []).find((x) => x.key === 'noradrenalin');
if (!gk || gk.users !== 2 || gk.name !== 'Noradrenalin') fail('rehber istatistiği: ' + JSON.stringify(st.guides));
await SA.p.reload();
await expectText(SA.p, 'En çok açılan rehber kayıtları');
await SA.p.click('[data-act=kxs-gen][data-t=karar]');
await SA.p.locator('.modal [data-act=kxs-import]').waitFor();
await SA.p.screenshot({ path: path.join(OUT, 'k-sistem-karar.png'), fullPage: true });
step('istatistik: en çok açılan rehber kayıtları; panelde genel içerik ve içe aktar');

// ---- 13) Akademi (5.3.0) ----
// YouTube'a gerçekten bağlanılmaz: küçük resim ve oynatıcı istekleri boş yanıtlanır
for (const c of [A.c, E.c, SA.c]) {
  await c.route(/^https:\/\/(i\.ytimg\.com|www\.youtube-nocookie\.com)\//, (r) => r.fulfill(r.request().resourceType() === 'image' ? { status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64') } : { status: 200, contentType: 'text/html', body: '<!doctype html><title>oynatici</title>' }));
}
if (!/kapalı/.test(await apiErr(A.p, 'kx.list', { tool: 'akademi' }))) fail('kapalı Akademi sunucuda yanıt verdi');
await apiCall(SA.p, 'sa.modules.save', { kind: 'all', id: 0, modules: { akademi: 'on' } });
b = await rebootS(A.p);
if (b.mods.akademi !== true || b.perm.akademi !== 'manage') fail('akademi açılınca: ' + JSON.stringify([b.mods.akademi, b.perm.akademi]));
// İçe aktarma: video dosyada listeden önce gelse de türe göre sıralanır; hatalı bağlantı, listesiz video, alansız liste, yinelenen video
const akImp = [
  { kind: 'video', name: 'Deneme video 1', list: 'deneme-listesi', url: 'https://youtu.be/AAAAAAAAAAA?si=iz', tags: '#kangazı, vent', order: 10, date: '2026-05-10' },
  { kind: 'area', name: 'Yoğun bakım', icon: '🫁', desc: 'Ventilatör ve kan gazı', order: 10 },
  { kind: 'list', name: 'Deneme listesi', area: 'yogun-bakim', desc: 'Deneme serisi', order: 10 },
  { kind: 'video', name: 'Kısa deneme', list: 'deneme-listesi', url: 'https://youtube.com/shorts/BBBBBBBBBBB?si=x', order: 20 },
  { kind: 'video', name: 'Hatalı bağlantı', list: 'deneme-listesi', url: 'https://example.com/watch?v=CCCCCCCCCCC' },
  { kind: 'video', name: 'Listesiz', list: 'yok-liste', url: 'https://youtu.be/DDDDDDDDDDD' },
  { kind: 'list', name: 'Alansız', area: 'yok-alan' },
  { kind: 'video', name: 'Yinelenen', list: 'deneme-listesi', url: 'https://www.youtube.com/watch?v=AAAAAAAAAAA' },
];
ir = await apiCall(SA.p, 'sa.kx.import', { tool: 'akademi', items: akImp });
if (ir.added !== 4 || ir.error_count !== 3 || ir.skipped !== 1) fail('akademi içe aktarma: ' + JSON.stringify(ir));
ir = await apiCall(SA.p, 'sa.kx.import', { tool: 'akademi', items: akImp.slice(0, 4) });
if (ir.added !== 0 || ir.skipped !== 4) fail('ikinci akademi içe aktarma atlamadı: ' + JSON.stringify(ir));
if ((await apiErr(A.p, 'sa.kx.import', { tool: 'akademi', items: akImp })) === 'kabul') fail('birim yöneticisi akademi içe aktardı');
L = await apiCall(A.p, 'kx.list', { tool: 'akademi' });
const av1 = L.items.find((x) => x.data.kind === 'video' && x.data.yt === 'AAAAAAAAAAA'), av2 = L.items.find((x) => x.data.kind === 'video' && x.data.yt === 'BBBBBBBBBBB');
const alist = L.items.find((x) => x.data.kind === 'list' && x.data.key === 'deneme-listesi'), aarea = L.items.find((x) => x.data.kind === 'area');
if (!av1 || av1.data.short || av1.data.tags.join() !== 'kangazı,vent' || av1.data.list !== 'deneme-listesi' || !av2 || !av2.data.short || !alist || !aarea || aarea.data.icon !== '🫁') fail('içe aktarılan akademi: ' + JSON.stringify(L.items.map((x) => x.data)));
if (alist.can_override.length) fail('akademide kurum değişikliği önerildi');
// Koruma: dolu liste / alan kaldırılmaz; tür ve liste anahtarı değişmez; kurum değişikliği yok; üye ekleyemez; geçersiz olay
if (!/video var/.test(await apiErr(SA.p, 'sa.kx.delete', { id: alist.id }))) fail('içinde video olan liste kaldırıldı');
if (!/listesi var/.test(await apiErr(SA.p, 'sa.kx.delete', { id: aarea.id }))) fail('içinde liste olan alan kaldırıldı');
if (!/değiştirilemez/.test(await apiErr(SA.p, 'sa.kx.save', { tool: 'akademi', id: alist.id, data: { kind: 'list', key: 'baska-liste', name: 'Deneme listesi', area: 'yogun-bakim' } }))) fail('liste anahtarı değişti');
if (!/değiştirilemez/.test(await apiErr(SA.p, 'sa.kx.save', { tool: 'akademi', id: aarea.id, data: { kind: 'list', key: 'yogun-bakim', name: 'X', area: 'yogun-bakim' } }))) fail('kayıt türü değişti');
if (!/kurum değişikliği yok/.test(await apiErr(A.p, 'kx.save', { tool: 'akademi', scope: 't', base_id: av1.id, data: { kind: 'video', name: 'X', list: 'deneme-listesi', url: 'https://youtu.be/AAAAAAAAAAA' } }))) fail('akademide kurum değişikliği kabul edildi');
if (!/YouTube/.test(await apiErr(A.p, 'kx.save', { tool: 'akademi', scope: 't', data: { kind: 'video', name: 'X', list: 'deneme-listesi', url: 'javascript:alert(1)' } }))) fail('geçersiz video bağlantısı kabul edildi');
if (!/bulunamadı/.test(await apiErr(A.p, 'kx.save', { tool: 'akademi', scope: 't', data: { kind: 'video', name: 'X', list: 'yok-liste', url: 'https://youtu.be/FFFFFFFFFFF' } }))) fail('olmayan listeye video eklendi');
if ((await apiErr(E.p, 'kx.save', { tool: 'akademi', scope: 't', data: { kind: 'area', name: 'Üye alanı' } })) === 'kabul') fail('üye akademi içeriği ekledi');
if (!/Geçersiz/.test(await apiErr(A.p, 'kx.hit', { tool: 'akademi', ev: 'v:<b>' }))) fail('geçersiz akademi olayı kabul edildi');
step('Akademi: genelde kapalı → açıldı; içe aktarma (türe göre sıra, 4 eklendi, 3 hatalı, yinelenen atlandı), kısa video ve etiketler; dolu liste/alan kaldırılmaz, anahtar ve tür değişmez, kurum değişikliği yok, üye ekleyemez');

// Arayüz: alan › liste › video; oynatıcı yalnız "Oynat"la yüklenir; İzlendi oynayan videoyu kesmez
await A.p.goto(BASE + '#/klinik/akademi');
await A.p.reload();
await A.p.locator('.ka-area h3', { hasText: 'Yoğun bakım' }).waitFor();
await A.p.click('.ka-card[data-k=deneme-listesi]');
if (!/#\/klinik\/akademi\/liste\/deneme-listesi$/.test(A.p.url())) fail('liste adresi: ' + A.p.url());
if ((await A.p.locator('#kaMain .ka-vrow').count()) !== 2) fail('listede video sayısı');
if (!/Deneme video 1/.test(await A.p.locator('#kaMain .ka-vrow').first().innerText())) fail('liste sırası yanlış');
await A.p.click('#kaMain .ka-vrow [data-act=ka-video]');
if (!/#\/klinik\/akademi\/video\/v-[a-f0-9]{10}$/.test(A.p.url())) fail('video adresi: ' + A.p.url());
if (await A.p.locator('.ka-player iframe').count()) fail('oynatıcı tıklanmadan yüklendi');
await A.p.click('.ka-poster');
const src = await A.p.getAttribute('.ka-player iframe', 'src');
if (!/^https:\/\/www\.youtube-nocookie\.com\/embed\/AAAAAAAAAAA\?/.test(src || '')) fail('oynatıcı adresi: ' + src);
if (!(await A.p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('nm-ka-seen') || '{}')).length === 1))) fail('oynatılan video izlendi sayılmadı');
await A.p.evaluate(() => { document.querySelector('.ka-player iframe').dataset.mark = '1'; });
await A.p.click('#kaVidInfo [data-act=ka-seen]');
await A.p.click('#kaVidInfo [data-act=ka-fav]');
if ((await A.p.locator('.ka-player iframe[data-mark="1"]').count()) !== 1) fail('İzlendi / Listem oynayan videoyu yeniden yükledi');
if (await A.p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('nm-ka-seen') || '{}')).length)) fail('İzlendi işareti geri alınamadı');
await A.p.click('#kaVidInfo [data-act=ka-seen]');
await A.p.locator('#kaVidInfo .ka-done').waitFor();
if ((await A.p.locator('#kaVidInfo a[href="https://www.youtube.com/watch?v=AAAAAAAAAAA"][rel~=noopener]').count()) !== 1) fail('YouTube bağlantısı yok');
await A.p.click('#kaVidInfo [data-act=ka-video] >> text=Sonraki');
await A.p.locator('.ka-player.short').waitFor();
await A.p.click('.ka-crumb [data-act=ka-list]');
await A.p.locator('.ka-vlist .ka-seen').first().waitFor();
await A.p.click('.ka-crumb [data-act=ka-home]');
await A.p.locator('.ka-resume').waitFor();
await A.p.locator('[data-input=ka-q]').pressSequentially('kangaz');
if ((await A.p.locator('#kaMain .ka-vrow').count()) !== 1) fail('etiket araması');
await A.p.fill('[data-input=ka-q]', '');
await A.p.locator('[data-input=ka-q]').dispatchEvent('input');
await A.p.click('[data-act=ka-favs]');
if ((await A.p.locator('#kaMain .ka-vrow').count()) !== 1) fail('Listem');
await A.p.click('[data-act=ka-favs]');
// Birim videosu (arayüz) → onay
await A.p.click('.ka-card[data-k=deneme-listesi]');
await A.p.click('#kaMain [data-act=ka-add]');
await A.p.click('.ka-addpick [data-k=video]');
await A.p.fill('#kaForm [name=url]', 'https://youtube.com/shorts/EEEEEEEEEEE');
if (!(await A.p.isChecked('#kaForm [name=short]'))) fail('shorts bağlantısında kısa video işaretlenmedi');
if ((await A.p.inputValue('#kaForm [name=list]')) !== 'deneme-listesi') fail('bulunulan liste seçili gelmedi');
await A.p.fill('#kaForm [name=name]', 'Birim eğitim videosu');
await A.p.fill('#kaForm [name=tags]', 'birim');
await A.p.click('.modal button[form=kaForm]');
await expectText(A.p, 'onayına gönderildi');
await expectText(A.p, 'Birimin önerileri');
await A.p.screenshot({ path: path.join(OUT, 'k-akademi.png'), fullPage: true });
const pa = (await apiCall(SA.p, 'sa.kx.get')).pending.filter((x) => x.tool === 'akademi');
if (pa.length !== 1) fail('onay bekleyen akademi önerisi: ' + pa.length);
await apiCall(SA.p, 'sa.kx.decide', { id: pa[0].id, ok: true });
// Üye (telefon): listede birim videosu da var, ekleme düğmesi yok, taşma yok
await E.p.goto(BASE + '#/klinik/akademi/liste/deneme-listesi');
await E.p.reload();
await E.p.locator('#kaMain .ka-vrow', { hasText: 'Birim eğitim videosu' }).waitFor();
if ((await E.p.locator('#kaMain .ka-vrow').count()) !== 3) fail('üyede listede 3 video yok');
if (!/Birim eğitim videosu/.test(await E.p.locator('#kaMain .ka-vrow').last().innerText())) fail('yeni video listenin sonuna eklenmedi');
if (await E.p.locator('[data-act=ka-add], [data-act=ka-edit], [data-act=ka-del]').count()) fail('üyede düzenleme düğmeleri');
await noOverflow(E.p, 'akademi liste');
await E.p.screenshot({ path: path.join(OUT, 'k-akademi-mobile.png'), fullPage: true });
await E.p.click('#kaMain .ka-vrow [data-act=ka-video] >> nth=0');
await E.p.click('.ka-poster');
await E.p.locator('.ka-player iframe').waitFor();
await noOverflow(E.p, 'akademi video');
step('Akademi arayüz: alan › liste › video (adres), oynatıcı yalnız tıklanınca (youtube-nocookie), İzlendi / Listem oynayan videoyu kesmiyor, kısa video dikey, etiket araması, Listem; birim videosu onaya → onaylandı; üye telefonda görüyor, taşmasız');

// İstatistik ve panel
st = await apiCall(SA.p, 'sa.kx.stats', { days: 30, level: 'g', tool: 'akademi' });
const gv = (st.videos || []).find((x) => x.name === 'Deneme video 1');
if (!gv || gv.users !== 2) fail('video istatistiği: ' + JSON.stringify(st.videos));
await SA.p.reload();
await expectText(SA.p, 'En çok izlenen Akademi videoları');
await SA.p.click('[data-act=kxs-gen][data-t=akademi]');
await SA.p.locator('.modal [data-act=kxs-import]').waitFor();
await SA.p.click('.modal [data-act=kxs-gen-new]');
await SA.p.locator('.ka-addpick [data-k=area]').waitFor();
await SA.p.screenshot({ path: path.join(OUT, 'k-sistem-akademi.png'), fullPage: true });
step('istatistik: en çok izlenen videolar (kişi sayısıyla); panelde genel içerik, tür seçimi ve içe aktar');

// ---- 14) Doz Hesaplama: hazır ilaçlar (5.4.0) ----
const dzPro = (forms, extra = {}) => Object.assign({ sub: 'Sedatif', weight: false, dose_def: 2, dose_step: 0.1, forms,
  info: { onset: '2–5 dk', half: '2–3 saat', line: 'Ayrı hat tercih edilir.' }, lists: { compat_yes: ['%0.9 NaCl'], compat_no: ['Alkali çözeltiler'], warn: ['Solunum depresyonu'], checks: ['Sedasyon skoru hedefi yazılı mı?'] },
  protocols: [{ name: '50 mg / 50 mL', summary: '1 mg/mL', steps: ['10 ampul çek.', '50 mL’ye tamamla.'] }], mixes: [{ label: '50 mg / 50 mL', summary: 'eski metin' }] }, extra);
const dzImp = [
  { name: 'Deneme Midazolam', group: 'Sedasyon', stock_amount: 5, stock_unit: 'mg', stock_vol: 5, mix_amount: 10, mix_unit: 'mg', mix_vol: 50, dose_format: 'mgh', dose_min: 0.5, dose_max: 20, route: 'IV infüzyon', note: 'Deneme notu',
    pro: dzPro([{ label: 'Ampulden', premix: false, count: 2, finals: [20, 50, 100], def_final: 50, neat: true, strengths: [{ label: '5 mg / 5 mL', amount: 5, unit: 'mg', vol: 5 }, { label: '50 mg / 10 mL', amount: 50, unit: 'mg', vol: 10 }] }]) },
  { name: 'Deneme Noradrenalin', group: 'Vazopresör', stock_amount: 4, stock_unit: 'mg', stock_vol: 4, mix_amount: 4, mix_unit: 'mg', mix_vol: 50, dose_format: 'mcgkgmin', dose_min: 0.01, dose_max: 1, route: 'IV infüzyon',
    pro: dzPro([{ label: 'Ampulden', premix: false, count: 1, finals: [50, 100, 250], def_final: 50, strengths: [{ label: '4 mg', amount: 4, unit: 'mg', vol: 4 }] },
      { label: 'Hazır karışım', premix: true, strengths: [{ label: '8 mg / 250 mL', amount: 8, unit: 'mg', vol: 250 }] }], { weight: true, dose_def: 0.05 }) },
  { name: 'Deneme Vazopressin', group: 'Vazopresör', stock_amount: 20, stock_unit: 'unit', stock_vol: 1, mix_amount: 20, mix_unit: 'unit', mix_vol: 50, dose_format: 'unitmin', dose_min: 0.01, dose_max: 0.04 },
  { name: 'Hatalı form', stock_amount: 4, stock_unit: 'mg', stock_vol: 4, pro: dzPro([{ label: 'x', strengths: [{ label: 'x', amount: 4, unit: 'unit', vol: 4 }] }]) },
  { name: '', stock_amount: 1, stock_unit: 'mg', stock_vol: 1 },
  // 5.6.0: tek doz önerileri (en yüksek tek doz), mEq birimi ve mEq/saat
  { name: 'Deneme Adenozin', group: 'Antiaritmik', stock_amount: 6, stock_unit: 'mg', stock_vol: 2, route: 'IV',
    pro: { sub: 'AV nodal blokör', start: 'wizard', doses: [{ label: 'Erişkin 1. doz', mode: 'wizard', unit: 'mg', def: 6, route: 'IV' }, { label: 'Pediatri', mode: 'wizard', unit: 'mg', kg: true, def: 0.1, cap: 6, route: 'IV', note: 'Hızlı bolus' }] } },
  { name: 'Deneme KCl', group: 'Elektrolit', stock_amount: 10, stock_unit: 'meq', stock_vol: 10, mix_amount: 20, mix_unit: 'meq', mix_vol: 500, dose_format: 'meqh', dose_min: 1, dose_max: 20, pro: { dose_def: 10 } },
  { name: 'Hatalı öneri', stock_amount: 6, stock_unit: 'mg', stock_vol: 2, pro: { doses: [{ label: 'x', unit: 'unit', def: 1 }] } },
  { name: 'Hatalı öneri aralığı', stock_amount: 6, stock_unit: 'mg', stock_vol: 2, pro: { doses: [{ label: 'x', unit: 'mg', def: 9, min: 1, max: 6 }] } },
];
ir = await apiCall(SA.p, 'sa.kx.import', { tool: 'doz', items: dzImp });
if (ir.added !== 5 || ir.error_count !== 4 || !/uyumlu/.test(ir.errors[0].error) || !/birimi stok birimiyle/.test(ir.errors[2].error) || !/aralığın dışında/.test(ir.errors[3].error)) fail('doz içe aktarma: ' + JSON.stringify(ir));
ir = await apiCall(SA.p, 'sa.kx.import', { tool: 'doz', items: dzImp.slice(0, 1) });
if (ir.skipped !== 1 || ir.added) fail('aynı adlı ilaç atlanmadı: ' + JSON.stringify(ir));
if ((await apiErr(A.p, 'sa.kx.import', { tool: 'doz', items: dzImp })) === 'kabul') fail('birim yöneticisi doz içe aktardı');
L = await apiCall(A.p, 'kx.list', { tool: 'doz' });
const dzm = L.items.find((x) => x.title === 'Deneme Midazolam');
if (!dzm || !dzm.data.pro || dzm.data.pro.forms[0].neat !== true || dzm.data.pro.forms[0].finals.join() !== '20,50,100' || (dzm.data.pro.forms[0].strengths || []).map((s) => s.amount + s.unit + s.vol).join() !== '5mg5,50mg10' || dzm.data.pro.lists.warn[0] !== 'Solunum depresyonu') fail('hazır ilaç kartı: ' + JSON.stringify(dzm && dzm.data.pro));
if (L.items.find((x) => x.title === 'Deneme Vazopressin').data.dose_format !== 'unitmin') fail('ünite/dk biçimi saklanmadı');
const dza = L.items.find((x) => x.title === 'Deneme Adenozin');
if (!dza || dza.data.pro.start !== 'wizard' || dza.data.pro.doses.length !== 2 || dza.data.pro.doses[1].cap !== 6 || dza.data.pro.doses[1].kg !== true) fail('doz önerileri saklanmadı: ' + JSON.stringify(dza && dza.data.pro));
if (L.items.find((x) => x.title === 'Deneme KCl').data.dose_format !== 'meqh') fail('mEq/saat biçimi saklanmadı');
step('Doz Hesaplama hazır ilaçlar: içe aktarma (5 eklendi, 4 hatalı: birim uyumsuz form, adsız, öneri birimi, öneri aralığı), aynı ad atlandı, birim aktaramaz; ünite/dk, mEq/saat biçimi; tek doz önerileri');

// Arayüz: Hesaplayıcılar'dan ilaç → Doz Hesaplama pompa hızı, hazırlama seçici
await A.p.goto(BASE + '#/klinik/hesap');
await A.p.reload();
await A.p.locator('[data-act=kh-doz]', { hasText: 'Deneme Midazolam' }).waitFor();
await A.p.fill('[data-input=kh-q]', 'noradre');
await A.p.locator('[data-input=kh-q]').dispatchEvent('input');
const khd = await A.p.locator('[data-act=kh-doz]').allInnerTexts();
if (!khd.length || !khd.some((t) => /Deneme Noradrenalin/.test(t)) || khd.some((t) => !/noradrenalin/i.test(t))) fail('Hesaplayıcılar ilaç araması: ' + khd.join(' | '));
await A.p.fill('[data-input=kh-q]', '');
await A.p.locator('[data-input=kh-q]').dispatchEvent('input');
await A.p.click('[data-act=kh-doz] >> text=Deneme Midazolam');
await A.p.waitForURL(/#\/klinik\/doz/);
await A.p.locator('#kxPrep').waitFor();
if ((await A.p.inputValue('#kxForm [name=drugAmount]')) !== '10' || (await A.p.inputValue('#kxForm [name=finalVol]')) !== '50') fail('hazırlama forma yüklenmedi: ' + (await A.p.inputValue('#kxForm [name=drugAmount]')) + '/' + (await A.p.inputValue('#kxForm [name=finalVol]')));
if ((await A.p.inputValue('#kxForm [name=target]')) !== '2') fail('önerilen başlangıç dozu gelmedi');
if (!/Seyreltmeden · 10/.test(await A.p.locator('#kxPrep [data-k=v]').innerText())) fail('seyreltmeden seçeneği yok');
// 50 mg / 10 mL × 5 = 50 mL ilaç: yalnız 50 (seyreltmeden) ve 100 mL seçilebilir
await A.p.selectOption('#kxPrep [data-k=s]', '1');
await A.p.fill('#kxPrep [data-k=n]', '5');
await A.p.locator('#kxPrep [data-k=n]').dispatchEvent('change');
await A.p.waitForTimeout(200);
const fin = await A.p.locator('#kxPrep [data-k=v] option').allInnerTexts();
if (fin.length !== 2 || !/Seyreltmeden · 50/.test(fin[0]) || !/100/.test(fin[1])) fail('final hacim seçenekleri: ' + fin.join(' | '));
if ((await A.p.inputValue('#kxForm [name=drugAmount]')) !== '250' || (await A.p.inputValue('#kxForm [name=finalVol]')) !== '50') fail('seçim forma yansımadı');
await A.p.fill('#kxPrep [data-k=n]', '11'); // 110 mL ilaç: hiçbir final hacme sığmaz
await A.p.locator('#kxPrep [data-k=n]').dispatchEvent('change');
await A.p.waitForTimeout(200);
if ((await A.p.inputValue('#kxPrep [data-k=n]')) !== '5') fail('sığmayan adet kabul edildi');
await A.p.click('#kxForm button[type=submit]');
await A.p.locator('#kxOut .kx-res.primary', { hasText: '0,4 mL/saat' }).waitFor(); // 2 mg/saat ÷ 5 mg/mL
await A.p.locator('#kxOut .kx-res', { hasText: '1 mL/saat karşılığı' }).waitFor();
// Bilgi kartı
await A.p.locator('.kx-pro .kx-note.danger', { hasText: 'Solunum depresyonu' }).waitFor();
await A.p.locator('.kx-sec[open] summary', { hasText: 'İlaç bilgi kartı' }).waitFor();
await A.p.click('.kx-sec summary >> text=Karışım kartları');
await A.p.locator('.kx-sec li', { hasText: '1 mL/saat ≈ 1 mg/saat' }).waitFor();
await A.p.screenshot({ path: path.join(OUT, 'k-doz-hazir.png'), fullPage: true });
// Noradrenalin: hazır karışım formu, kilo, mcg/kg/dk; 8 mg/250 mL, 70 kg, 0,05 → 6,56 mL/saat
await A.p.click('[data-act=kx-pick] >> text=Deneme Noradrenalin');
await A.p.locator('#kxPrep [data-k=f]').waitFor();
if (/Seyreltmeden/.test(await A.p.locator('#kxPrep [data-k=v]').innerText())) fail('noradrenalinde seyreltmeden seçeneği var');
if ((await A.p.inputValue('#kxForm [name=target]')) !== '0,05') fail('noradrenalin başlangıç dozu: ' + (await A.p.inputValue('#kxForm [name=target]')));
await A.p.selectOption('#kxPrep [data-k=f]', '1');
await A.p.fill('#kxForm [name=weight]', '70');
await A.p.click('#kxForm button[type=submit]');
await A.p.locator('#kxOut .kx-res.primary', { hasText: '6,56 mL/saat' }).waitFor();
// Vazopressin: ünite/dk; 20 ünite/50 mL, 0,03 → 4,5 mL/saat (hazır kartı yok, seçici görünmez)
await A.p.click('[data-act=kx-pick] >> text=Deneme Vazopressin');
if (await A.p.locator('#kxPrep').count()) fail('hazır kartı olmayan ilaçta seçici');
await A.p.click('[data-act=kx-mode][data-m=pump]').catch(() => {});
await A.p.fill('#kxForm [name=target]', '0,03');
await A.p.click('#kxForm button[type=submit]');
await A.p.locator('#kxOut .kx-res.primary', { hasText: '4,5' }).waitFor();
// Birim düzenlemesi hazır kartı korur
L = await apiCall(A.p, 'kx.list', { tool: 'doz' });
const dzm2 = L.items.find((x) => x.title === 'Deneme Midazolam');
await apiCall(A.p, 'kx.save', { tool: 'doz', scope: 't', base_id: dzm2.id, data: Object.assign({}, dzm2.data, { mix_amount: '50', mix_vol: '50' }) });
const dzp = (await apiCall(SA.p, 'sa.kx.get')).pending.filter((x) => x.tool === 'doz');
for (const p of dzp) await apiCall(SA.p, 'sa.kx.decide', { id: p.id, ok: true });
L = await apiCall(E.p, 'kx.list', { tool: 'doz' });
const dzo = L.items.find((x) => x.title === 'Deneme Midazolam' && x.scope === 't');
if (!dzo || !dzo.data.pro || dzo.data.mix_amount !== 50) fail('kurum değişikliğinde hazır kart: ' + JSON.stringify(dzo && [dzo.data.mix_amount, !!dzo.data.pro]));
await E.p.goto(BASE + '#/klinik/doz');
await E.p.reload();
await E.p.click('[data-act=kx-pick] >> text=Deneme Midazolam');
await E.p.locator('#kxPrep').waitFor();
if ((await E.p.inputValue('#kxPrep [data-k=s]')) !== '0' || (await E.p.inputValue('#kxPrep [data-k=n]')) !== '10') fail('birim standardı (10 × 5 mg / 50 mL) seçiciye yansımadı');
await noOverflow(E.p, 'doz hazır ilaç');
await E.p.screenshot({ path: path.join(OUT, 'k-doz-hazir-mobile.png'), fullPage: true });
// 5.6.0: Karar Rehberi'nden ad parçasıyla açılış (parantezli ad), tek doz önerisi, en yüksek tek doz; mEq/saat pompa
await E.p.goto(BASE + '#/klinik/hesap');
await E.p.reload();
await E.p.locator('[data-act=kh-doz]', { hasText: 'Deneme Adenozin' }).waitFor();
await E.p.evaluate(() => { KX.want = 'Deneme Adenozin (Adenosin)'; KX.sel = null; KX.q = ''; location.hash = '#/klinik/doz'; });
await E.p.locator('#kxDose .kxb-card.on').waitFor();
let dzs = await E.p.evaluate(() => [KX.sel && KX.sel.title, KX.mode]);
if (dzs[0] !== 'Deneme Adenozin' || dzs[1] !== 'wizard') fail('Karar adıyla ilaç açılmadı: ' + JSON.stringify(dzs));
if ((await E.p.inputValue('#kxForm [name=dose]')) !== '6' || (await E.p.inputValue('#kxForm [name=doseMode]')) !== 'fixed') fail('erişkin önerisi forma yüklenmedi');
await E.p.click('#kxForm button[type=submit]');
await E.p.locator('#kxOut .kx-res.primary', { hasText: '2 mL' }).waitFor();
await E.p.click('#kxDose [data-act=kx-dose][data-i="1"]');
await E.p.waitForTimeout(150);
if ((await E.p.inputValue('#kxForm [name=dose]')) !== '0,1' || (await E.p.inputValue('#kxForm [name=doseMode]')) !== 'perKg') fail('pediatri önerisi forma yüklenmedi');
await E.p.fill('#kxForm [name=weight]', '80');
await E.p.click('#kxForm button[type=submit]');
await E.p.locator('#kxOut .kx-res.primary', { hasText: '2,667 mL' }).waitFor();
await E.p.locator('#kxOut .kx-note.danger', { hasText: 'en yüksek tek doz 6 mg' }).waitFor();
await E.p.locator('#kxOut .kx-note.danger', { hasText: '= 2 mL' }).waitFor();
await E.p.locator('#kxOut .kx-note', { hasText: 'Hızlı bolus' }).waitFor();
// 5.7.0: erişkin önerisi aralıkta ve sınır altında → güvenlik kontrolünde olumlu satırlar
await E.p.click('#kxDose [data-act=kx-dose][data-i="0"]');
await E.p.waitForTimeout(150);
await E.p.click('#kxForm button[type=submit]');
await E.p.locator('#kxOut .kx-note.ok', { hasText: 'aralığında' }).waitFor();
if (await E.p.locator('#kxOut .kx-note.danger').count()) fail('aralık içindeki erişkin önerisinde kırmızı uyarı');
// 5.7.0: yazdıkça ilaç önerisi (Türkçe harf gevşek), ok tuşu ve Enter ile seçim
await E.p.fill('#kxAc', 'kcl');
await E.p.locator('#kxAcL .kxb-aci', { hasText: 'Deneme KCl' }).first().waitFor();
await E.p.fill('#kxAc', 'deneme mıda');
await E.p.locator('#kxAcL .kxb-aci mark').first().waitFor();
await E.p.press('#kxAc', 'Enter');
await E.p.waitForTimeout(150);
if ((await E.p.evaluate(() => KX.sel && KX.sel.title)) !== 'Deneme Midazolam') fail('arama önerisinden Enter ile ilaç seçilmedi');
await E.p.fill('#kxAc', 'zzzyok');
await E.p.locator('#kxAcL .kxb-acn').waitFor();
await E.p.press('#kxAc', 'Escape');
await noOverflow(E.p, 'doz yeni düzen');
await E.p.screenshot({ path: path.join(OUT, 'k-doz-b-mobile.png'), fullPage: true });
// 5.8.0: telefonda ilaç seçiliyken ilaç listesi gizli (başka ilaç üstteki aramadan); Temizle listeyi geri getirir
if (await E.p.locator('.kx-libcard').isVisible()) fail('telefonda ilaç seçiliyken ilaç listesi göründü');
await E.p.click('#kxCalc [data-act=kx-unsel]');
await E.p.locator('.kx-libcard').waitFor();
await E.p.click('[data-act=kx-pick] >> text=Deneme Midazolam');
await E.p.locator('.kx-libcard').waitFor({ state: 'hidden' });
// Başka ilaca geçince önceki doz taşınmaz; tek doz önerisi olmayan infüzyon ilacı pompa hızında açılır
await E.p.fill('#kxAc', 'kcl');
await E.p.click('#kxAcL .kxb-aci >> text=Deneme KCl');
await E.p.waitForTimeout(150);
dzs = await E.p.evaluate(() => KX.mode);
if (dzs !== 'pump' || (await E.p.inputValue('#kxForm [name=target]')) !== '10') fail('KCl pompa hızında açılmadı: ' + dzs);
await E.p.click('#kxForm button[type=submit]');
await E.p.locator('#kxOut .kx-res.primary', { hasText: '250 mL/saat' }).waitFor(); // 10 mEq/saat ÷ (20 mEq / 500 mL)
// Ad eşleşmezse tek sonuçlu arama o ilacı açar
await E.p.goto(BASE + '#/klinik/hesap');
await E.p.evaluate(() => { KX.want = 'Adenozin'; KX.sel = null; KX.q = ''; location.hash = '#/klinik/doz'; });
await E.p.locator('.kx-chosen').waitFor();
if ((await E.p.evaluate(() => KX.sel && KX.sel.title)) !== 'Deneme Adenozin') fail('tek sonuçlu aramada ilaç açılmadı');
step('Doz önerileri (kart düzeni, yazdıkça arama önerisi): Karar adından (parantezli) eşleşen ilaç tek dozda açılır; öneri forma yüklenir; 80 kg pediatride en yüksek tek doz uyarısı ve sınır hacmi; ilaç değişince doz taşınmaz; mEq/saat pompa hızı; tek sonuçlu aramada ilaç açılır');

step('Doz hazır ilaçlar arayüz: Hesaplayıcılar → Doz Hesaplama (ilaç seçili), hazırlama seçici (güç · adet · final hacim; ilaç hacminden küçük final hacim yok, seyreltmeden yalnız uygun ilaçta, sığmayan adet reddedildi), başlangıç dozu, hazır karışım; mg/saat, mcg/kg/dk, ünite/dk doğru; bilgi kartı ve karışım kartı; kurum değişikliği kartı korur; telefonda taşmasız');

// ---- 15) Kan Gazı (5.5.0) ----
if (!/kapalı/.test(await apiErr(E.p, 'kg.info'))) fail('kapalı Kan Gazı sunucuda yanıt verdi');
await apiCall(SA.p, 'sa.modules.save', { kind: 'all', id: 0, modules: { kangazi: 'on' } });
b = await rebootS(E.p);
if (b.mods.kangazi !== true) fail('kangazi açılınca: ' + JSON.stringify([b.mods.kangazi, b.perm.kangazi]));
let kgi = await apiCall(E.p, 'kg.info');
if (kgi.ocr !== false) fail('okuma başlangıçta açık');
if (!/içerik kaydı almaz/.test(await apiErr(A.p, 'kx.save', { tool: 'kangazi', scope: 't', data: { title: 'x' } }))) fail('Kan Gazı içerik kaydı kabul etti');
await E.p.goto(BASE + '#/klinik/kangazi');
await E.p.reload();
await E.p.locator('#kgForm').waitFor();
if (await E.p.locator('#kgOcr .kg-ocr').count()) fail('okuma kapalıyken fotoğraf kutusu göründü');
// 5.8.0: telefonda yalnız Asit-baz grubu açık, isteğe bağlı gruplar kapalı gelir; dokununca açılır
if ((await E.p.locator('#kgForm details.kg-grp[open]').count()) !== 1) fail('telefonda isteğe bağlı kan gazı grupları kapalı gelmedi');
await E.p.click('#kgForm details.kg-grp:nth-of-type(2) > summary');
if ((await E.p.locator('#kgForm details.kg-grp[open]').count()) !== 2) fail('kan gazı grubu dokununca açılmadı');
const kgSet = async (o) => {
  await E.p.click('[data-act=kg-reset]');
  await E.p.evaluate(() => { for (const d of document.querySelectorAll('#kgForm details.kg-grp')) d.open = true; });
  for (const [k, x] of Object.entries(o)) {
    if (k === 'sample' || k.endsWith('_u')) await E.p.selectOption(`#kgForm [name=${k}]`, x); else await E.p.fill('#kg_' + k, String(x));
  }
  await E.p.waitForTimeout(80);
  return E.p.locator('#kgOut').innerText();
};
// a) DKA: yüksek AG metabolik asidoz + Winter'e göre ek respiratuvar asidoz, delta oranı 0,94, ağır DKA (HCO₃⁻ < 10)
let kt = await kgSet({ ph: '7,12', pco2: 22, hco3: 7, na: 135, cl: 100, albumin: 4, glucose: 450, ketone: 5, k: '5,2' });
for (const s of ['Yüksek anyon gap metabolik asidoz + respiratuvar asidoz', '16,5–20,5 mmHg', '0,94', 'DKA ile uyumlu (ağır)', 'saf yüksek AG asidoz', '7,13'])
  if (!kt.includes(s)) fail('DKA örneği: “' + s + '” yok → ' + kt.slice(0, 300));
// AG 28: K hariç
if (!kt.includes('Anyon gap · düzeltilmiş') || !/28\s*·\s*28/.test(kt)) fail('AG 28 değil: ' + kt.slice(0, 400));
// b) KOAH: kronik respiratuvar asidoz
kt = await kgSet({ ph: '7,34', pco2: 60, hco3: 31 });
if (!kt.includes('Respiratuvar asidoz') || !kt.includes('Kronik (kompanse) respiratuvar asidoza uyar') || !kt.includes('akut 26 · kronik 32')) fail('KOAH örneği: ' + kt.slice(0, 300));
// c) Normal AG asidoz + albümin uyarısı yok (albümin girildi); düşük albüminde AG düzeltmesi yüksek AG'yi ortaya çıkarır
kt = await kgSet({ ph: '7,30', pco2: 31, hco3: 15, na: 140, cl: 115, albumin: 4 });
if (!kt.includes('Normal anyon gap metabolik asidoz') || kt.includes('Yüksek anyon gap')) fail('normal AG örneği: ' + kt.slice(0, 300));
kt = await kgSet({ ph: '7,30', pco2: 31, hco3: 15, na: 140, cl: 115, albumin: 2 });
if (!kt.includes('Yüksek anyon gap metabolik asidoz') || !/10\s*·\s*15/.test(kt)) fail('albümin düzeltmesi: ' + kt.slice(0, 400));
// d) Oksijenasyon: P/F 160, A-a 227 (PAO₂ 307); venözde hesaplanmaz
kt = await kgSet({ ph: '7,40', pco2: 40, hco3: 24, po2: 80, fio2: 50, age: 60 });
if (!kt.includes('Asit-baz değerleri normal aralıkta') || !/P\/F oranı\s*160/.test(kt) || !/A-a gradyanı\s*227 mmHg/.test(kt) || !kt.includes('PAO₂ 307')) fail('oksijenasyon: ' + kt.slice(0, 500));
kt = await kgSet({ sample: 'v', ph: '7,40', pco2: 40, hco3: 24, po2: 40, fio2: 50 });
if (kt.includes('P/F oranı') || !kt.includes('Venöz örnek')) fail('venöz örnekte P/F hesaplandı: ' + kt.slice(0, 300));
// e) HHS: etkin osmolalite (BUN katılmaz), düzeltilmiş Na
kt = await kgSet({ ph: '7,36', pco2: 38, hco3: 21, na: 140, glucose: 900, ure: 107, ketone: 1 });
if (!kt.includes('HHS ile uyumlu') || !/Etkin osmolalite\s*330 mOsm\/kg/.test(kt) || !kt.includes('Hesaplanan (BUN ile) 347,9') || !kt.includes('152,8')) fail('HHS örneği: ' + kt.slice(0, 600));
// f) İç tutarlılık uyarısı ve yazım hatası
kt = await kgSet({ ph: '7,10', pco2: 40, hco3: 24 });
if (!kt.includes('uyumsuz')) fail('HH uyumsuzluğu uyarısı yok: ' + kt.slice(0, 300));
kt = await kgSet({ ph: '74', pco2: 40, hco3: 24 });
if (!kt.includes('pH olası değer dışında')) fail('olası olmayan pH reddedilmedi: ' + kt.slice(0, 200));
await noOverflow(E.p, 'kan gazı');
await E.p.screenshot({ path: path.join(OUT, 'k-kangazi-mobile.png'), fullPage: true });
step('Kan Gazı: kapalıyken yok; DKA (Winter, AG 28, delta 0,94, ağır), KOAH kronik kompanzasyon, normal / albüminle düzeltilmiş AG, P/F ve A-a, venöz örnek, HHS (etkin osmolalite BUN’suz, düzeltilmiş Na), iç tutarlılık ve yazım hatası');

// Görüntüden okuma: sistem yöneticisi açar; anahtar şifreli saklanır, geri verilmez; sınır ağa çıkmadan uygulanır
if (!/anahtarı geçersiz/.test(await apiErr(SA.p, 'sa.kg.cfg', { key: 'kisa' }))) fail('kısa anahtar kabul edildi');
const fakeKey = 'sk-test-' + 'x'.repeat(40);
let kgc = await apiCall(SA.p, 'sa.kg.cfg', { ocr_on: true, key: fakeKey, limit: 1, model: 'gpt-4.1-mini' });
if (!kgc.kg.ocr_on || !kgc.kg.key_set || kgc.kg.limit !== 1) fail('okuma ayarı: ' + JSON.stringify(kgc.kg));
const kgRow = phpJson(`require '${path.join(SITE, 'inc/mod_klinik.php').replace(/\\/g, '/')}'; echo json_encode(['v' => m_val("SELECT v FROM kx_cfg WHERE tool = 'kangazi' AND k = 'ocr_key'"), 'dec' => kg_dec((string)m_val("SELECT v FROM kx_cfg WHERE tool = 'kangazi' AND k = 'ocr_key'"))]);`);
if (!kgRow.v || kgRow.v.includes('sk-test') || kgRow.dec !== fakeKey) fail('anahtar şifreli saklanmadı / çözülemedi');
const sg = await apiCall(SA.p, 'sa.kx.get');
if (JSON.stringify(sg).includes(kgRow.v) || JSON.stringify(sg).includes('sk-test') || !sg.kg.key_set) fail('anahtar panele sızdı');
if ((await apiErr(A.p, 'sa.kg.cfg', { ocr_on: false })) === 'kabul') fail('birim yöneticisi okuma ayarını değiştirdi');
kgi = await apiCall(E.p, 'kg.info');
if (kgi.ocr !== true || kgi.left !== 1) fail('okuma açıkken bilgi: ' + JSON.stringify(kgi));
if (!/Görüntü okunamadı/.test(await apiErr(E.p, 'kg.ocr', { img: 'data:image/gif;base64,R0lGOD' }))) fail('geçersiz görüntü kabul edildi');
// Günlük sınır dolu: istek dış servise gitmeden reddedilir
// Elif'in birimi ve kimliği: arayüzdeki hesaplamanın kullanım satırından
const kgIns = phpJson(`m_q("INSERT INTO kx_usage (day, hid, tid, uid, tool, ev, n) SELECT day, hid, tid, uid, 'kangazi', 'ocr', 1 FROM kx_usage WHERE tool = 'kangazi' AND ev = 'calc' AND day = ? LIMIT 1", [date('Y-m-d')]); echo json_encode((int)m_val("SELECT COUNT(*) FROM kx_usage WHERE tool = 'kangazi' AND ev = 'ocr'"));`);
if (kgIns !== 1) fail('kullanım satırı eklenemedi: ' + kgIns);
const big = 'data:image/jpeg;base64,' + Buffer.alloc(3000, 7).toString('base64');
const limErr = await apiErr(E.p, 'kg.ocr', { img: big });
if (!/sınırınız \(1\) doldu/.test(limErr)) fail('günlük sınır uygulanmadı: ' + limErr);
// Arayüz: kimlik onayı olmadan gönderilmez; okunan değerler alana yazılır ve işaretlenir (yanıt tarayıcıda taklit edilir, dış servise gidilmez)
await apiCall(SA.p, 'sa.kg.cfg', { limit: 30 });
await E.p.route(/api\.php\?action=kg\.ocr/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, fields: { ph: 7.21, pco2: 58, hco3: 22.6, lactate: 3.4, na: 138 }, pressure_unit: 'mmHg', glucose_unit: null, notes: [], left: 28 }) }));
await E.p.reload();
await E.p.locator('#kgOcr .kg-ocr').waitFor();
if ((await E.p.locator('#kgOcr input[type=file][capture]').count()) !== 1 || (await E.p.locator('#kgOcr input[type=file]:not([capture])').count()) !== 1) fail('kan gazı: kamera ve galeri seçenekleri yok');
if (/yapay/i.test(await E.p.locator('#kgOcr').innerText())) fail('kan gazı: yapay zekâ yazısı göründü');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
await E.p.setInputFiles('#kgOcr input[type=file]:not([capture])', { name: 'kg.png', mimeType: 'image/png', buffer: png });
await expectText(E.p, 'hasta kimliği görünmediğini onaylayın');
if ((await E.p.inputValue('#kg_ph')) !== '') fail('onaysız fotoğraf okundu');
await E.p.check('#kgKvkk');
await E.p.setInputFiles('#kgOcr input[type=file]:not([capture])', { name: 'kg.png', mimeType: 'image/png', buffer: png });
await expectText(E.p, '5 değer okundu');
if ((await E.p.inputValue('#kg_ph')) !== '7,21' || (await E.p.inputValue('#kg_pco2')) !== '58') fail('okunan değerler alana yazılmadı');
if ((await E.p.locator('#kgForm .input.kg-read').count()) !== 5) fail('okunan alanlar işaretlenmedi');
kt = await E.p.locator('#kgOut').innerText();
if (!kt.includes('Respiratuvar asidoz') || !kt.includes('Laktat 3,4')) fail('okuma sonrası yorum: ' + kt.slice(0, 300));
await E.p.fill('#kg_ph', '7,22');
if ((await E.p.locator('#kgForm .input.kg-read').count()) !== 4) fail('düzeltilen alanın işareti kalkmadı');
if (!/bugün kalan 28/.test(await E.p.locator('#kgOcr').innerText())) fail('kalan hak güncellenmedi');
await E.p.unroute(/api\.php\?action=kg\.ocr/);
await E.p.screenshot({ path: path.join(OUT, 'k-kangazi-ocr-mobile.png'), fullPage: true });
// Sistem yöneticisi paneli: düğme ve pencere; anahtar silinince okuma kapanır
await SA.p.goto(BASE + '#/sistem/klinik').catch(() => {});
await apiCall(SA.p, 'sa.kg.cfg', { key: '' });
kgi = await apiCall(E.p, 'kg.info');
if (kgi.ocr !== false) fail('anahtar silinince okuma kapanmadı');
if (!/kapalı/.test(await apiErr(E.p, 'kg.ocr', { img: big }))) fail('kapalı okuma istek kabul etti');
step('Kan Gazı görüntüden okuma: yalnız sistem yöneticisi açar, anahtar şifreli ve panele sızmıyor, geçersiz görüntü ve günlük sınır dış servise gitmeden reddedildi, kimlik onayı zorunlu, okunan alanlar işaretli, anahtar silinince kapandı');

// Temizlik: sonraki testler için aracı genelde kapat
await A.p.goto(BASE + '#/');
await apiCall(SA.p, 'sa.modules.save', { kind: 'all', id: 0, modules: { doz: 'off', hesap: 'off', karar: 'off', akademi: 'off', kangazi: 'off', atlas: 'off' } });
await A.p.waitForTimeout(500);
b = await rebootS(A.p).catch(async () => { await A.p.waitForLoadState(); return rebootS(A.p); }); // kapanınca açık sayfa yönlenebilir
if (b.mods.doz !== false || b.mods.hesap !== false || b.mods.karar !== false || b.mods.akademi !== false || b.mods.kangazi !== false) fail('genelde kapatınca kapanmadı');

// En sonda: birim kullanıcısı sistem uçlarını çağıramaz (401 istemcide oturum yenilemesi başlatır; bu yüzden son adım)
if ((await apiErr(A.p, 'sa.kx.stats', {})) === 'kabul') fail('birim yöneticisi istatistikleri gördü');

await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('\nKlinik testi geçti.');
