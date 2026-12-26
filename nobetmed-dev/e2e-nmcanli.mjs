// NöbetMatik ↔ dupcii canlı çalışma (5.15.0): nobetmatik-canli/dupcii-canli.js + mod_nobetmatik.php — uydurma veriler.
// NöbetMatik'in kendi sayfası depoda YOK; sayfanın bir kopyası parametreyle verilir, sunucusu burada taklit edilir (gerçek siteye istek gitmez).
// e2e.mjs SONRASI:  node e2e-nmcanli.mjs http://localhost:8240/ <çıktı> <site klasörü> <NöbetMatik index.html kopyası>
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , BASE, OUT, SITE, NMHTML] = process.argv;
if (!NMHTML) { console.log('NöbetMatik sayfası verilmedi; test atlandı'); process.exit(2); }
const EK = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'nobetmatik-canli', 'dupcii-canli.js'), 'utf8');
const errors = [];
const ok = (c, s, x = '') => { console.log(c ? '✓' : '✗', s, c ? '' : typeof x === 'string' ? x : JSON.stringify(x)); if (!c) errors.push(s); };
const bekle = async (f, ms = 20000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await f(); if (v) return v; await new Promise((r) => setTimeout(r, 250)); } return v; };
const T = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1), Y = T.getFullYear(), M = T.getMonth(), ym = `${Y}-${String(M + 1).padStart(2, '0')}`;
const php = (code) => execFileSync('php', ['-r', `chdir('${SITE}'); require 'inc/bootstrap.php'; foreach (['mail','notify','push','gsync','swaps','rules','api_extra'] as $f) if (is_file("inc/$f.php")) require_once "inc/$f.php"; foreach (glob('inc/mod_*.php') as $f) require_once $f; ${code}`], { encoding: 'utf8' }).trim();
const TAG = String(Date.now()).slice(-5).split('').map((d) => 'abcdefghjk'[+d]).join('');
const AD = [`Deneme Bir${TAG}`, `Deneme İki${TAG}`, `Deneme Üç${TAG}`];

// ---- NöbetMatik sunucusunun taklidi ----
const KEY = 'nm-anahtar-' + TAG + '-0123456789';
let hedef = null, itme = [], olay = [], veri = null, rev = 1, html200 = false, gelen = [];
const srv = http.createServer((q, s) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => {
  if (html200) { s.writeHead(200, { 'Content-Type': 'text/html' }); s.end('<html>One moment, please...</html>'); return; }
  if (q.headers.authorization !== 'Bearer ' + KEY) { s.writeHead(401); s.end('{"ok":false}'); return; }
  const j = JSON.parse(b); gelen.push(j);
  if (/^request/.test(j.action)) {
    const d = { kind: 'request', type: j.type, person: j.person, period: j.period, fromDay: j.day }, iptal = j.action === 'request_cancelled';
    if (!olay.some((e) => e.externalId === j.externalId && e.action === (iptal ? 'cancelled' : 'accepted'))) olay.push({ id: olay.length + 1, srv: 'A', status: 'pending', action: iptal ? 'cancelled' : 'accepted', externalId: j.externalId, data: d, receivedAt: '' });
  }
  s.writeHead(200, { 'Content-Type': 'application/json' }); s.end('{"ok":true,"message":"alındı"}');
}); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r));

const br = await chromium.launch({ args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] });
try {
  const A = await (await br.newContext()).newPage();
  await A.goto(BASE); await A.fill('[data-form=login] [name=email]', 'ayse@test.com'); await A.fill('[data-form=login] [name=password]', 'Sifre1234'); await A.click('[data-form=login] button[type=submit]');
  await A.waitForFunction(() => typeof S !== 'undefined' && S.me);
  const api = (a, d = {}) => A.evaluate(([x, y]) => api(x, y), [a, d]);
  const rid = (await api('rosters.save', { name: 'Canlı deneme ' + TAG })).id;
  const L = await api('rosters.nmx.create', { id: rid }); hedef = { url: new URL(L.url), tok: L.token };
  await api('rosters.nmx.back', { id: rid, url: `http://127.0.0.1:${srv.address().port}/x`, key: KEY, pend: false });

  // ---- NöbetMatik sayfası ----
  const N = await (await br.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
  const hatalar = []; N.on('pageerror', (e) => hatalar.push(e.message)); const sorular = []; N.on('dialog', (d) => { sorular.push(d.message()); d.accept(); });
  const kod = ['08-16', '16-08', '', '08-08', '', 'IZIN'];
  const sch = {}; AD.forEach((_, i) => { sch['p' + i] = {}; for (let d = 1; d <= 28; d++) { const c = kod[(d + i * 2) % 6]; if (c) sch['p' + i][d] = c; } });
  const kisi = AD.map((name, i) => ({ id: 'p' + i, name, role: 'hemsire', tc: '', wantsOvertime: true, shifts: ['08-16', '16-08', '08-08', '16-24', '20-08', '08-12'], allowedShifts: ['08-16', '16-08', '08-08'] }));
  await N.route('**/*', async (rt) => {
    const q = rt.request(), u = new URL(q.url()); const js = (o, st = 200) => rt.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(o) });
    if (u.host !== 'nm.test') return rt.abort();
    if (u.pathname === '/') return rt.fulfill({ contentType: 'text/html', body: fs.readFileSync(NMHTML, 'utf8').replace(/<\/body>(?![\s\S]*<\/body>)/, '<script src="dupcii-canli.js?v=2"></script></body>') });
    if (u.pathname === '/dupcii-canli.js') return rt.fulfill({ contentType: 'text/javascript', body: EK });
    if (!u.pathname.endsWith('api.php')) return rt.abort();
    const a = u.searchParams.get('action'), b = q.postDataJSON && q.method() === 'POST' ? JSON.parse(q.postData() || '{}') : {};
    if (a === 'me') return js({ ok: true, user: { id: 7, username: 'deneme', role: 'user', email: 'x@test.com', kvkkOk: true } });
    if (a === 'load') return js({ ok: true, data: veri, rev });
    if (a === 'save') { veri = b.data; return js({ ok: true, rev: ++rev }); }
    if (a === 'rev') return js({ ok: true, rev });
    if (a === 'unit_state') return js({ ok: true, membership: null, pubs: [] });
    if (a === 'dupcii_get') return js({ ok: true, conn: { A: { url: 'x', hasKey: true, keyHint: '…' } } });
    if (a === 'ext_key_get') return js({ ok: true, keys: { A: { hint: '…' } } });
    if (a === 'ext_events') return js({ ok: true, events: olay });
    if (a === 'ext_event_mark') { const e = olay.find((x) => x.id === b.id); e.status = b.status; e.undo = b.undo || e.undo; e.note = b.note; return js({ ok: true }); }
    if (a === 'dupcii_push') {
      const f = new FormData(); f.set('period', b.period); f.set('service', b.service); f.set('people', JSON.stringify(b.people)); f.set('file', new Blob([Buffer.from(b.data, 'base64')]), b.filename);
      const r = await fetch(hedef.url, { method: 'POST', headers: { Authorization: 'Bearer ' + hedef.tok }, body: f }), j = await r.json();
      itme.push({ ad: b.filename, st: r.status, j }); return js(r.ok ? { ok: true, message: j.message } : { ok: false, error: j.error }, r.ok ? 200 : 502);
    }
    return js({ ok: true });
  });
  await N.goto('http://nm.test/'); await N.waitForFunction(() => appStarted && unitState, null, { timeout: 15000 }).catch(async (e) => { console.log(hatalar, await N.evaluate(() => [typeof appStarted !== 'undefined' && appStarted, document.getElementById('authMessage')?.textContent])); await N.screenshot({ path: path.join(OUT, 'FAIL-nm.png') }); throw e; });
  await N.evaluate(([k, s, y, m]) => { state.year = y; state.month = m; state.staff = k; state.schedule = s; saveState(); switchTab('schedule'); renderAll(); }, [kisi, sch, Y, M]);
  await N.waitForTimeout(7500);
  ok(itme.length === 0, 'ay elle aktarılmadan kendiliğinden hiçbir şey gitmedi', itme);
  await N.evaluate(() => exportToDupcii());
  ok(itme.length === 1 && itme[0].st === 200 && !/_canli/.test(itme[0].ad), 'ilk aktarım elle yapıldı', itme);
  ok(await bekle(() => N.evaluate(() => /canlı/.test(document.getElementById('dupciiCanli').textContent) && !document.getElementById('dupciiCanli').classList.contains('hidden'))), 'rozet: 🟢 dupcii canlı');
  const gunler = (d) => php(`echo json_encode(all("SELECT name, code FROM roster_shifts WHERE roster_id = ${rid} AND date = '${ym}-${String(d).padStart(2, '0')}' ORDER BY name"), JSON_UNESCAPED_UNICODE);`);
  const duyuru = () => +php(`echo (int)val("SELECT COUNT(*) FROM notifications WHERE kind = 'roster' AND url LIKE '%/${rid}'");`);
  const d0 = duyuru();
  // değişiklik → kendiliğinden
  const t0 = Date.now(); const g3 = gunler(3);
  await N.evaluate(() => { state.schedule.p0[3] = '16-24'; saveState(); });
  ok(await bekle(() => gunler(3) !== g3 && /16 24/.test(gunler(3))), 'hücre değişince dupcii’ye kendiliğinden gitti', gunler(3));
  console.log('  geçen süre (sn):', ((Date.now() - t0) / 1000).toFixed(1));
  ok(/_canli\.xlsx$/.test(itme[itme.length - 1].ad), 'kendiliğinden gönderim işaretli');
  // düzenleyip hemen ay değiştirme
  await N.evaluate(() => { state.schedule.p1[4] = '20-08'; saveState(); const s = document.getElementById('monthSelect'); s.value = String((state.month + 1) % 12); onPeriodChange(); });
  ok(await bekle(() => /20 8/.test(gunler(4))), 'düzenleyip hemen başka aya geçince de gitti', gunler(4));
  await N.evaluate(([y, m]) => { document.getElementById('yearSelect').value = String(y); document.getElementById('monthSelect').value = String(m); onPeriodChange(); }, [Y, M]);
  ok(duyuru() === d0, 'ara güncellemelerde herkese yeni duyuru gitmedi', [d0, duyuru()]);
  ok(+php(`echo (int)val("SELECT COUNT(*) FROM roster_files WHERE roster_id = ${rid} AND ym = '${ym}'");`) <= 2, 'ara sürümler birikmedi');
  // kişi bildirimi: ilk hâl ile son hâl karşılaştırılır
  ok(php(`$j = json_decode(setting('nmx_ch_${rid}_${ym}'), true); echo count($j['o']);`) === '2', 'değişen iki hücrenin ilk hâli saklandı');
  ok(php(`echo var_export(nmx_change_flush(), true), setting('nmx_ch_${rid}_${ym}') !== '' ? 'duruyor' : 'yok';`) === 'NULLduruyor', 'değişiklik sürerken bildirim gitmiyor');
  const uid = +php(`echo (int)val("SELECT id FROM users WHERE email = 'ayse@test.com'");`);
  const eskiAd = php(`echo val("SELECT name FROM users WHERE id = ${uid}");`);
  php(`q("UPDATE users SET name = ? WHERE id = ?", ['${AD[0]}', ${uid}]); q("DELETE FROM name_links WHERE user_id = ?", [${uid}]);`);
  const nb = php(`nmx_change_flush(true); echo val("SELECT body FROM notifications WHERE user_id = ${uid} ORDER BY id DESC LIMIT 1");`);
  php(`q("UPDATE users SET name = ? WHERE id = ?", ['${eskiAd}', ${uid}]);`);
  ok(/^3 .*16 24$/.test(nb), 'değişiklikler durulunca yalnız nöbeti değişen kişiye bildirim', nb);
  // silinen liste
  const yedek = await N.evaluate(() => { const s = JSON.stringify(state.schedule); state.schedule = {}; saveState(); return s; });
  await N.waitForTimeout(7500);
  ok(/20 8/.test(gunler(4)) && await N.evaluate(() => /bekliyor/.test(document.getElementById('dupciiCanli').textContent)), 'liste silinince dupcii korunuyor, rozet uyarıyor');
  await N.evaluate((s) => { state.schedule = JSON.parse(s); saveState(); }, yedek);

  // ---- istekler: dupcii → NöbetMatik ----
  const bos = await N.evaluate(() => { for (let d = 1; d <= 27; d++) if (!state.schedule.p2[d] && !state.schedule.p2[d + 1]) return d; for (let d = 1; d <= 27; d++) if (!state.schedule.p2[d]) return d; });
  const dolu = await N.evaluate(() => { for (let d = 1; d <= 27; d++) if (SHIFTS[state.schedule.p2[d]]) return d; });
  const gun = (d) => `${ym}-${String(d).padStart(2, '0')}`;
  const [r1, r2] = php(`q("INSERT INTO req_periods (ym, roster_id, deadline, status, created_at) VALUES ('${ym}', NULL, NULL, 'open', ?)", [now()]); $p = insert_id();
    foreach ([['${gun(bos)}','bosluk'],['${gun(dolu)}','izin']] as $x) { q("INSERT INTO shift_requests (period_id, user_id, name, roster_id, date, kind, note, status, created_at) VALUES (?, 0, '${AD[2]}', NULL, ?, ?, 'gizli not', 'pending', ?)", [$p, $x[0], $x[1], now()]); echo insert_id(), ','; }`).split(',');
  await api('req.periods'); await A.waitForTimeout(1500);
  ok(!gelen.some((x) => x.action === 'request'), 'ayar kapalıyken onay bekleyen istek gitmiyor');
  html200 = true; await api('req.decide', { ids: [+r1, +r2], status: 'approved' }); await A.waitForTimeout(1500); html200 = false;
  ok(php(`$l = nmx_links()['${rid}']; echo $l['bk_last_ok'] ? 'ok' : 'hata';`) === 'hata', 'araya giren HTML sayfası “gönderildi” sayılmıyor');
  await new Promise((r) => setTimeout(r, 20500)); await api('req.periods');
  ok(await bekle(() => gelen.filter((x) => x.action === 'request').length === 2), 'onaylanan iki istek ilk işlemde yeniden denenip ulaştı', gelen);
  ok(!JSON.stringify(gelen).includes('gizli'), 'istek notu gönderilmedi');
  const bant = () => N.evaluate(() => { const b = document.getElementById('extBanner'); return !b.classList.contains('hidden') && b.textContent; });
  ok(/2 değişim\/istek bekliyor/.test(await bekle(bant, 30000)), 'istekler NöbetMatik’te beklemede göründü', await bant());
  await N.waitForTimeout(23000); // bir tur daha sorulsun
  ok(olay.every((e) => e.status === 'pending') && await N.evaluate(([a, b]) => !(state.preferences.p2 || {})[a] && !(state.preferences.p2 || {})[b], [bos, dolu]), 'hiçbiri takvime kendiliğinden eklenmedi');
  await N.evaluate((id) => applyExtEvents([id]), olay.find((e) => e.data.type !== 'leave').id);
  ok(await N.evaluate((d) => state.preferences.p2[d] === 'ISTEK', bos) && olay.filter((e) => e.status === 'pending').length === 1, 'sorumlu “Takvime işle” deyince yalnız o istek işlendi');
  // geri çek + yeniden onayla: yeni numarayla gider
  await api('req.decide', { ids: [+r1], status: 'pending' }); ok(await bekle(() => gelen.some((x) => x.action === 'request_cancelled')), 'onayı geri alınan istek geri çekildi');
  await api('req.decide', { ids: [+r1], status: 'approved' });
  const son = await bekle(() => gelen.filter((x) => x.action === 'request').length === 3 && gelen[gelen.length - 1]);
  ok(son && son.externalId.endsWith(`r${r1}-2`), 'yeniden onaylanan istek yeni numarayla gitti', son);
  // onay beklemeden
  await api('rosters.nmx.back', { id: rid, pend: true, url: `http://127.0.0.1:${srv.address().port}/x`, key: '' });
  await api('req.decide', { ids: [+r1], status: 'rejected' });
  ok(await bekle(() => gelen.filter((x) => x.action === 'request_cancelled').length === 2), 'reddedilen istek geri çekildi');
  await api('req.decide', { ids: [+r1], status: 'pending' });
  ok(await bekle(() => gelen.filter((x) => x.action === 'request').length === 4), 'ayar açıkken onay bekleyen istek hemen gitti');
  php(`q("UPDATE shift_requests SET kind = 'izin' WHERE id = ${r1}");`); await api('req.periods');
  ok(await bekle(() => gelen[gelen.length - 1].action === 'request' && gelen[gelen.length - 1].type === 'leave' && gelen[gelen.length - 2].action === 'request_cancelled'), 'türü değişen istek: eskisi geri çekilip yenisi gitti', gelen.slice(-2));

  // dupcii'de değiştirilen ayın üstüne kendiliğinden yazılmaz
  php(`$j = json_decode(setting('nmx_orig'), true); $j['${rid}'] = []; set_setting('nmx_orig', json_encode($j));`);
  const n0 = itme.length, g6 = gunler(6);
  await N.evaluate(() => { state.schedule.p0[6] = '08-12'; saveState(); });
  await bekle(() => itme.length > n0);
  ok(itme[itme.length - 1].st === 409 && gunler(6) === g6, 'dupcii’de değiştirilmiş ay ezilmedi; elle aktarma istendi', itme[itme.length - 1]);
  // sayfa ve pencere görüntüsü
  await N.evaluate(() => exportToDupcii()); await N.screenshot({ path: path.join(OUT, 'nmcanli-nm.png') });
  const P = await (await br.newContext({ viewport: { width: 390, height: 844 }, storageState: await A.context().storageState() })).newPage();
  await P.goto(BASE + '#/nobet/' + rid); await P.locator('#rsInfo').waitFor(); await P.evaluate((id) => nmxOpen(rosterById(id)), rid); await P.locator('#nmxBkPend').scrollIntoViewIfNeeded(); await P.waitForTimeout(500);
  ok(await P.evaluate(() => document.documentElement.scrollWidth <= 390), 'telefon: taşma yok'); await P.screenshot({ path: path.join(OUT, 'nmcanli-dupcii.png') });
  ok(!hatalar.length, 'NöbetMatik sayfasında betik hatası yok', hatalar);
} catch (e) { errors.push(e.message); console.log('✗', e.stack); } finally { await br.close(); srv.close(); }
console.log(errors.length ? '\nHATALAR:\n' + errors.join('\n') : '\nTAMAM'); process.exit(errors.length ? 1 : 0);
