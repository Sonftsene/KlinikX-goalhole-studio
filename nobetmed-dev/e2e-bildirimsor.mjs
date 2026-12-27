// Liste/tablo kaydederken bildirim sorusu (5.18.0) — uydurma verilerle, e2e temel sitesinde:
//   node e2e-bildirimsor.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawn, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const [, , BASE, OUT, SITE] = process.argv;
const errors = [];
const ok = (c, s, x) => { if (c) console.log('✓', s); else { errors.push(s); console.log('✗', s, x === undefined ? '' : JSON.stringify(x)); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sql = (q) => JSON.parse(execFileSync('php', ['-r', `$f = array_values(array_filter(glob($argv[1] . '/data/*.sqlite')))[0]; $d = new PDO('sqlite:' . $f); $d->setAttribute(3, 2); $d->exec('PRAGMA busy_timeout = 5000'); $s = $d->query($argv[2]); echo json_encode($s->columnCount() ? $s->fetchAll(2) : []);`, SITE, q], { encoding: 'utf8' }));
const setS = (k, v) => { sql(`DELETE FROM settings WHERE k = '${k}'`); sql(`INSERT INTO settings (k, v) VALUES ('${k}', '${v}')`); };
const FP = 8097, FLOG = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nm-fp-')), 'log.json');
const fp = spawn('php', ['-S', '127.0.0.1:' + FP, path.join(HERE, 'push-test/fake-push.php')], { env: { ...process.env, FAKE_PUSH_LOG: FLOG }, stdio: 'ignore' });
const pushN = () => { try { return JSON.parse(fs.readFileSync(FLOG, 'utf8')).filter((x) => x.path === '/push/elif').length; } catch (e) { return 0; } };
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] });
async function login(tag, email, pw, mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  const p = await c.newPage(); p.on('pageerror', (e) => errors.push(`[${tag}] ${e.message}`));
  await p.goto(BASE); await p.fill('[data-form=login] [name=email]', email); await p.fill('[data-form=login] [name=password]', pw);
  await p.click('[data-form=login] button[type=submit]'); await p.waitForFunction(() => typeof S !== 'undefined' && S.me); return p;
}
const call = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y), [a, d]);
/** İşlem sırasında Elif’e giden: uygulama içi, telefon, e-posta */
async function sent(fn) {
  const n0 = +sql("SELECT COALESCE(MAX(id), 0) AS n FROM notifications")[0].n, m0 = +sql('SELECT COALESCE(MAX(id), 0) AS n FROM mail_queue')[0].n, p0 = pushN();
  await fn(); await sleep(2500);
  const E = "(SELECT id FROM users WHERE email = 'elif@test.com')";
  return { app: sql(`SELECT title FROM notifications WHERE id > ${n0} AND user_id = ${E}`).map((x) => x.title), mail: sql(`SELECT subject FROM mail_queue WHERE id > ${m0} AND to_email = 'elif@test.com'`).map((x) => x.subject), push: pushN() - p0 };
}
const none = (r) => !r.app.length && !r.mail.length && !r.push;
try {
  setS('mail_on', '1'); setS('mail_from', 'portal@example.com'); setS('mail_host', '127.0.0.1'); setS('mail_port', '1'); setS('notify_roster', '1'); setS('auto_post_roster', '0');
  sql("UPDATE users SET notify_mode = 'instant' WHERE email = 'elif@test.com'");
  const M = await login('elif', 'elif@test.com', 'YeniSifre99');
  const A = await login('ayse', 'ayse@test.com', 'Sifre1234');
  await call(M, 'push.subscribe', { endpoint: `http://127.0.0.1:${FP}/push/elif`, p256dh: (() => { const d = crypto.createECDH('prime256v1'); return d.generateKeys().toString('base64url'); })(), auth: crypto.randomBytes(16).toString('base64url'), app: true });
  const now = new Date(), mon = (k) => { const d = new Date(now.getFullYear(), now.getMonth() + k, 1); return { y: d.getFullYear(), m: d.getMonth() + 1 }; };
  const MN = ['OCAK', 'ŞUBAT', 'MART', 'NİSAN', 'MAYIS', 'HAZİRAN', 'TEMMUZ', 'AĞUSTOS', 'EYLÜL', 'EKİM', 'KASIM', 'ARALIK'];
  const [m1, m2] = [mon(1), mon(2)], T1 = MN[m1.m - 1] + ' 3.BASAMAK', T2 = MN[m2.m - 1] + ' 3.BASAMAK';
  const book = async (tabs) => Buffer.from(await A.evaluate(async (tabs) => {
    await loadVendor('exceljs'); const wb = new ExcelJS.Workbook();
    for (const [name, y, m, people] of tabs) {
      const ws = wb.addWorksheet(name); ws.getCell(5, 4).value = 'AYLIK NÖBET ÜCRET ÇİZELGESİ';
      ws.getCell(7, 20).value = 'AİT OLDUĞU DÖNEM'; ws.getCell(7, 26).value = y; ws.getCell(7, 27).value = m;
      ws.getCell(9, 2).value = 'PERSONEL LİSTESİ'; ws.getCell(9, 3).value = 'ÜNVANI';
      for (let d = 1; d <= new Date(y, m, 0).getDate(); d++) { ws.getCell(9, 3 + d).value = d; ws.getCell(10, 3 + d).value = ['Paz.', 'Pzt.', 'Sal.', 'Çar.', 'Per.', 'Cum.', 'Cmt.'][new Date(y, m - 1, d).getDay()]; }
      Object.entries(people).forEach(([nm, c], i) => { ws.getCell(11 + i, 1).value = i + 1; ws.getCell(11 + i, 2).value = nm.toLocaleUpperCase('tr'); ws.getCell(11 + i, 3).value = 'HEMŞİRE'; Object.entries(c).forEach(([d, v]) => { ws.getCell(11 + i, 3 + +d).value = v; }); });
    }
    let bin = ''; new Uint8Array(await wb.xlsx.writeBuffer()).forEach((x) => { bin += String.fromCharCode(x); }); return btoa(bin);
  }, tabs), 'base64');
  const P = (d) => ({ 'Elif Yılmaz': { 3: '8 8', [d]: '8 16' }, 'Burak Demir': { 5: '16 8', 8: '8 8' }, 'Ayşe Kaya': { 2: '8 8' } });
  const SH = '1BildirimBildirimBildirimBildirim123456', HS = '1HastaHastaHastaHastaHastaHastaHasta999';
  const token = async () => (await call(A, 'gsync.get')).gs.token;
  const push = async (id, body) => (await fetch(BASE + 'api.php?action=gsync.push', { method: 'POST', headers: { 'X-Sync-Token': await token(), 'X-Sheet': id, 'Content-Type': 'application/octet-stream' }, body })).json();
  const src = async (id) => (await call(A, 'gsync.get')).gs.sources.find((x) => x.sheet_id === id);
  const dlg = A.locator('.modal:has(.ntf-box)');
  const answer = async (push, mail) => { await dlg.waitFor(); for (const [k, v] of [['push', push], ['mail', mail]]) { const i = dlg.locator(`[name=ntf_${k}]`); if ((await i.isChecked()) !== v) await dlg.locator(`.ntf-row:has([name=ntf_${k}])`).click(); if ((await i.isChecked()) !== v) throw new Error('anahtar değişmedi: ' + k); } await dlg.locator('[data-ok]').click(); await dlg.waitFor({ state: 'detached' }); };
  const reload = async () => { await A.goto(BASE + '#/yonetim/ayarlar/nobet'); await A.reload(); await A.locator('#gsCard .gs-src, #gsCard #gsSheet').first().waitFor(); };

  // 1) Tablo ekle, veri gelsin, listeye bağla: soru
  await call(A, 'gsync.source.save', { sheet: `https://docs.google.com/spreadsheets/d/${SH}/edit`, name: 'Deneme tablosu', purpose: 'nobet' });
  await push(SH, await book([[T1, m1.y, m1.m, P(12)], [T2, m2.y, m2.m, P(9)]]));
  const s1 = await src(SH);
  await reload();
  const bind = async (v) => A.selectOption(`[data-change=gs-bind][data-sid="${s1.id}"][data-kind="3basamak"]`, v);
  let r = await sent(async () => {
    await bind('new'); await A.locator('.modal [name=v]').waitFor(); await A.locator('.modal form[data-prompt] [name=v]').press('Enter');
    await dlg.waitFor(); await A.waitForTimeout(400); await A.screenshot({ path: path.join(OUT, 'ntf-masa.png') });
    ok(await dlg.locator('[name=ntf_push]').isChecked() && await dlg.locator('[name=ntf_mail]').isChecked(), 'soru çıktı; ayar açıkken iki anahtar da açık');
    await dlg.locator('[data-act=close-modal]').last().click();
  });
  ok(none(r) && !(await call(A, 'gsync.get')).gs.rosters.some((x) => x.source === s1.id && x.linked), 'vazgeçince liste bağlanmadı, bildirim gitmedi', r);
  r = await sent(async () => { await bind('new'); await A.locator('.modal form[data-prompt] [name=v]').press('Enter'); await answer(false, false); await A.getByText('bildirim gitmedi').first().waitFor(); });
  ok(none(r), 'ikisi de kapalı: bağlandı, hiçbir bildirim gitmedi', r);
  const rid = (await call(A, 'gsync.get')).gs.rosters.find((x) => x.source === s1.id && x.linked).id;

  // 2) Sekme çıkar / ekle
  const tabs = async (names, p, m) => {
    await A.locator(`[data-act=gs-tabs][data-sid="${s1.id}"]`).click();
    for (const c of await A.locator('.modal .list input[type=checkbox]').all()) await c.setChecked(names.includes(await c.inputValue()));
    await A.locator('.modal [data-ok]').first().click(); await answer(p, m);
    await A.waitForFunction(() => !document.querySelector('.modal'), null, { timeout: 15000 });
  };
  r = await sent(() => tabs([T1], true, true));
  ok(none(r), 'sekme gizlenince “nöbetiniz değişti” bildirimi gitmiyor', r);
  r = await sent(() => tabs([T1, T2], true, false));
  ok(r.app.length === 1 && /nöbet listesi yayımlandı/.test(r.app[0]) && r.push >= 1 && !r.mail.length, 'yeni sekme + yalnız telefon: telefona gitti, e-posta gitmedi', r);
  await sent(() => tabs([T1], false, false));
  r = await sent(() => tabs([T1, T2], false, true));
  ok(r.mail.length === 1 && r.push === 0, 'yeni sekme + yalnız e-posta: e-posta gitti, telefon gitmedi', r);
  await sent(() => tabs([T1], false, false));
  r = await sent(() => tabs([T1, T2], false, false));
  ok(none(r), 'yeni sekme + ikisi kapalı: hiçbir şey gitmedi', r);

  // 3) Kendiliğinden eşitleme: ayar kapalıyken gitmez, açıkken gider
  setS('notify_roster', '0');
  r = await sent(async () => push(SH, await book([[T1, m1.y, m1.m, P(14)], [T2, m2.y, m2.m, P(9)]])));
  ok(none(r), 'ayar kapalı: tablo değişince bildirim gitmiyor', r);
  setS('notify_roster', '1');
  r = await sent(async () => push(SH, await book([[T1, m1.y, m1.m, P(15)], [T2, m2.y, m2.m, P(9)]])));
  ok(r.app.length === 1 && /değişiklik/.test(r.app[0]) && r.push >= 1 && r.mail.length === 1, 'ayar açık: nöbeti değişene telefon ve e-posta gitti', r);

  // 4) Yalnız görüntülenen tablo: seçim ilk veri gelince bir kez uygulanır
  for (const [id, p, m] of [[HS, false, true], [HS + 'b', false, false]]) {
    await reload(); await A.click('[data-act=gs-add][data-v="1"]');
    await A.fill('#gsSheet', `https://docs.google.com/spreadsheets/d/${id}/edit`); await A.fill('#gsName', 'Görev tablosu ' + id.slice(-1)); await A.selectOption('#gsPurpose', 'tablo');
    r = await sent(async () => { await A.click('[data-act=gs-add-save]'); await answer(p, m); await A.getByText('Tablo eklendi').first().waitFor(); });
    ok(none(r), 'tablo eklendi, veri yokken bildirim yok', r);
    const wb = (t) => A.evaluate(async (t) => { const w = new ExcelJS.Workbook(); const s = w.addWorksheet('A'); s.addRow(['Yatak', 'Hastanın Adı Soyadı', 'Görev']); s.addRow(['1', 'Deneme Kişi', t]); let b = ''; new Uint8Array(await w.xlsx.writeBuffer()).forEach((x) => { b += String.fromCharCode(x); }); return btoa(b); }, t).then((x) => Buffer.from(x, 'base64'));
    await A.evaluate(() => loadVendor('exceljs'));
    const d1 = await wb('bir'), d2 = await wb('iki');
    r = await sent(() => push(id, d1));
    ok(m ? r.mail.length === 1 && !r.push : none(r), m ? 'ilk veri gelince yalnız e-posta gitti' : 'kapalı seçildi: ilk veride bildirim yok', r);
    r = await sent(() => push(id, d2));
    ok(none(r), 'sonraki güncellemelerde yeniden bildirim yok', r);
  }

  // 5) Dosya yükleme: ayar kapalıyken anahtarlar kapalı gelir; seçim ayardan üstün
  setS('notify_roster', '0');
  const r2 = (await call(A, 'rosters.save', { name: 'Yükleme denemesi' })).id;
  await A.goto(BASE + '#/nobet/' + r2); await A.reload(); await A.locator('#rsInfo').waitFor();
  const f = path.join(OUT, 'yukle.xlsx'); let gun = 11;
  const yaz = async () => fs.writeFileSync(f, await book([[MN[m1.m - 1] + ' ' + m1.y, m1.y, m1.m, P(++gun)]])); // her seferinde başka içerik (aynı dosya yeniden yüklenmez)
  await yaz();
  const up = async (p, m) => { await yaz(); await A.setInputFiles('.rs-actions input[data-change=rs-file]', f); await answer(p, m); await A.getByText('güncellendi').first().waitFor({ timeout: 15000 }); };
  await A.setInputFiles('.rs-actions input[data-change=rs-file]', f); await dlg.waitFor();
  ok(!(await dlg.locator('[name=ntf_push]').isChecked()) && !(await dlg.locator('[name=ntf_mail]').isChecked()), 'ayar kapalı: soru iki anahtar kapalı gelir');
  await dlg.locator('[data-act=close-modal]').last().click(); await sleep(400);
  r = await sent(() => up(false, false)); ok(none(r), 'yükleme, ikisi kapalı: bildirim yok', r);
  r = await sent(() => up(true, false)); ok(r.app.length === 1 && r.push >= 1 && !r.mail.length, 'yükleme, yalnız telefon', r);
  r = await sent(() => up(false, true)); ok(r.mail.length === 1 && !r.push, 'yükleme, yalnız e-posta', r);

  // 6) Telefon görünümü; e-posta kurulu değilse anahtar kapalı ve seçilemez
  setS('mail_on', '0'); setS('notify_roster', '1');
  const B = await login('telefon', 'ayse@test.com', 'Sifre1234', true);
  await B.evaluate(() => { askNotify({ title: 'Sekmeler kaydedilsin mi?', text: '“Deneme tablosu”: 2 sekme görünecek.' }); }); await sleep(500);
  const v = await B.evaluate(() => ({ dis: document.querySelector('[name=ntf_mail]').disabled, on: document.querySelector('[name=ntf_mail]').checked, ov: document.documentElement.scrollWidth - innerWidth }));
  ok(v.dis && !v.on && v.ov <= 0, 'telefon: taşma yok; e-posta kurulu değilken anahtar kapalı', v);
  await B.screenshot({ path: path.join(OUT, 'ntf-tel.png') });
} catch (e) { errors.push(e.message); console.log('✗ DURDU', e.stack.slice(0, 900)); for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: path.join(OUT, `FAIL-ntf-${Math.random().toString(36).slice(2, 5)}.png`) }).catch(() => {}); }
await browser.close(); fp.kill();
console.log(errors.length ? 'HATALAR:\n' + errors.join('\n') : 'TAMAM');
process.exit(errors.length ? 1 : 0);
