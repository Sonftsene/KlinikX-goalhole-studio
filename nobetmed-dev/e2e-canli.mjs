// Canlı nöbet tablosu (5.10.0) — uydurma verilerle. e2e.mjs SONRASI aynı sitede çalışır (ayse@test.com yönetici, elif@test.com üye).
//   node e2e-canli.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8240/';
const OUT = process.argv[3] || '.';
const SITE = process.argv[4] || '';
const errors = [];
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] });
const step = (s) => console.log('✓', s);
const fail = (s) => { errors.push(s); console.log('✗', s); };
const check = (ok, s, extra) => (ok ? step(s) : fail(s + (extra !== undefined ? ' · ' + JSON.stringify(extra) : '')));
function watch(page, tag) {
  page.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(`[${tag}] console: ${m.text()}`); });
}
async function ctx(tag, mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  const p = await c.newPage(); watch(p, tag); return { c, p };
}
async function login(p, email, pw) {
  await p.goto(BASE);
  await p.fill('[data-form=login] [name=email]', email);
  await p.fill('[data-form=login] [name=password]', pw);
  await p.click('[data-form=login] button[type=submit]');
  await p.waitForFunction(() => typeof S !== 'undefined' && S.me);
}
const apiCall = (p, action, data = {}) => p.evaluate(([a, d]) => api(a, d), [action, data]);
const apiErr = (p, action, data = {}) => apiCall(p, action, data).then(() => 'kabul', (e) => e.message);
const cron = () => (SITE ? execFileSync('php', [path.join(SITE, 'cron.php'), '--force'], { encoding: 'utf8' }).trim() : '');
const ready = (p) => p.waitForFunction(() => typeof LV !== 'undefined' && LV.sheet && LV.L && document.querySelectorAll('#lvWrap td[data-r]').length > 50 && !LV.loading, null, { timeout: 20000 });
const ymNow = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

try {
  const A = await ctx('admin');
  const a = A.p;
  await login(a, 'ayse@test.com', 'Sifre1234');
  const { rosters } = await apiCall(a, 'rosters.list');
  const r = rosters.find((x) => !x.linked && x.kind !== 'tablo' && (x.months || []).some((m) => /\.xlsx$/i.test(m.file.name)));
  if (!r) throw new Error('Excel’li liste bulunamadı');
  const ym = (r.months.find((m) => m.ym === ymNow() && /\.xlsx$/i.test(m.file.name)) || r.months.find((m) => /\.xlsx$/i.test(m.file.name))).ym;
  const fileBefore = r.months.find((m) => m.ym === ym).file.id;

  // 1) Liste sayfasından giriş
  await a.goto(BASE + '#/nobet/' + r.id);
  await a.locator('.rs-actions a[href^="#/canli/"]').first().click();
  await ready(a);
  const L = await a.evaluate(() => ({ rows: LV.L.rows.length, days: Object.keys(LV.L.days).length, ed: document.querySelectorAll('#lvWrap td.ed').length, dim: lvDim(), status: LV.status, name: LV.L.nameCol, title: LV.L.titleCol }));
  check(L.rows > 3 && L.ed === L.rows * Math.min(L.days, L.dim), 'canlı tablo açıldı: yalnız nöbet hücreleri düzenlenebilir', L);
  check(L.status === 'published', 'yüklenmiş ay yayında açılır');
  // G / N yerine saat: hücrede 08-16 gibi yazı, hücreye sığıyor
  const hr = await a.evaluate(() => { const td = [...document.querySelectorAll('#lvWrap td.ed')].find((t) => t.querySelector('.lv-hr')); if (!td) return null; const sp = td.querySelector('.lv-hr'); return { raw: lvVal(td.dataset.r), shown: sp.textContent, fits: sp.getBoundingClientRect().width <= td.getBoundingClientRect().width + 0.5 }; });
  check(hr && /^\d\d(\.\d\d)?-\d\d(\.\d\d)?$/.test(hr.shown) && hr.fits, 'kod yerine saat gösteriliyor ve hücreye sığıyor', hr);
  const btns = await a.evaluate(() => [...document.querySelectorAll('[data-act=lv-brush]')].map((b) => b.dataset.b));
  check(btns.some((b) => /^\d\d-\d\d$/.test(b)) && !btns.includes('G') && new Set(btns).size === btns.length, 'fırçada saatler (tekrarsız), G/N yok', btns.slice(0, 8));

  // 2) Ad / unvan hücresine tıklayınca hiçbir şey açılmaz; sunucu da reddeder
  const nameRef = await a.evaluate(() => LV.L.nameCol + LV.L.rows[0]);
  await a.click(`#lvWrap td[data-r="${nameRef}"]`);
  check(!(await a.locator('#lvPick').count()), 'ad hücresine tıklanınca seçici açılmaz');
  const sheetId = await a.evaluate(() => LV.sheet.id);
  // Birimin nöbet kodları (sözlük); testte bunlar kullanılır
  const [C1, C2] = await a.evaluate(() => lvCodes().filter((d) => d.kind === 'shift').map((d) => d.code));
  const nameRes = await apiCall(a, 'canli.set', { id: sheetId, changes: [{ ref: nameRef, val: 'Başka Ad' }] });
  check(nameRes.changed === 0, 'sunucu ad hücresini değiştirmez');

  // 3) Üye (Elif) satırındaki bir gün: seçiciden kod seç
  const M = await ctx('uye');
  const m = M.p;
  await login(m, 'elif@test.com', 'YeniSifre99');
  const elif = await m.evaluate(() => S.me.name);
  const cell = await a.evaluate((nm) => {
    const mt = nameMatcher(nm); const row = LV.L.rows.find((rr) => mt(String(lvVal(LV.L.nameCol + rr))));
    const day = Math.min(lvDim(), 20); return row ? { ref: LV.L.days[day] + row, row, day, old: lvVal(LV.L.days[day] + row) } : null;
  }, elif);
  if (!cell) throw new Error('Üyenin satırı bulunamadı');
  await a.click(`#lvWrap td[data-r="${cell.ref}"]`);
  await a.locator('#lvPick').waitFor();
  const pk = await a.evaluate(() => { const r = document.querySelector('#lvPick').getBoundingClientRect(); return { inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, scroll: scrollY }; });
  check(pk.inView, 'seçici ekranın içinde', pk);
  const target = await a.evaluate((old) => [...document.querySelectorAll('#lvPick .lv-cd[data-v]')].map((b) => b.dataset.v).find((v) => v && v !== old && /\d/.test(v)), cell.old);
  await a.click(`#lvPick .lv-cd[data-v="${target}"]`);
  await a.waitForFunction(([ref, v]) => LV.cells[ref] === v && !LV.busy, [cell.ref, target]);
  step(`hücre değişti: ${cell.ref} ${cell.old || 'boş'} → ${target}`);

  // 4) Üye aynı ayı açar, değişikliği görür; değiştiremez
  await m.goto(BASE + `#/canli/${r.id}/${ym}`);
  await ready(m);
  const mv = await m.evaluate((ref) => ({ v: lvVal(ref), ed: document.querySelectorAll('#lvWrap td.ed').length, mine: LV.myRow, brush: !document.querySelector('#lvBrush') || document.querySelector('#lvBrush').hidden }), cell.ref);
  check(mv.v === target && mv.ed === 0 && mv.brush, 'üye değişikliği görüyor, düzenleyemiyor', mv);
  check(mv.mine === cell.row, 'üyenin kendi satırı işaretli');
  check(/sorumlu/i.test(await apiErr(m, 'canli.set', { id: sheetId, changes: [{ ref: cell.ref, val: '08-16' }] })), 'sunucu üyenin değişikliğini reddeder');
  // Canlı: sorumlu bir hücre daha değiştirir, üye sayfayı yenilemeden görür
  const cell2 = await a.evaluate((c) => { const ref = LV.L.days[c.day + 1] + c.row; return { ref, old: lvVal(ref) }; }, cell);
  await apiCall(a, 'canli.set', { id: sheetId, changes: [{ ref: cell2.ref, val: C2 }] });
  await m.waitForFunction(([ref, v]) => lvVal(ref) === v, [cell2.ref, C2], { timeout: 8000 });
  step('üye ikinci değişikliği sayfayı yenilemeden gördü');

  // 5) Takvime yansıma: birkaç saniye sonra listenin o ayının yeni sürümü ve nöbet kaydı
  await a.waitForFunction(() => LV.synced === true, null, { timeout: 15000 });
  const after = (await apiCall(a, 'rosters.list')).rosters.find((x) => x.id === r.id).months.find((x) => x.ym === ym);
  // Listenin o ayının Excel’i (Liste sayfası, indirme, sürümler) değişikliği içeriyor
  const inFile = await a.evaluate(async ([url, ref]) => { const buf = await (await fetch(url)).arrayBuffer(); const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf, { ignoreNodes: ['dataValidations', 'extLst'] }); const ws = wb.getWorksheet(LV.L.sheetName) || wb.worksheets[0]; return ws.getCell(ref).text; }, [after.file.url, cell2.ref]);
  check(inFile === C2, 'listenin o ayının Excel dosyası güncellendi' + (after.file.id !== fileBefore ? ' (yeni sürüm)' : ' (canlı sürüm yerinde)'), inFile);
  const date = `${ym}-${String(cell.day + 1).padStart(2, '0')}`;
  const day = await apiCall(m, 'shifts.day', { date });
  const elifId = await m.evaluate(() => S.me.id);
  const has = await m.evaluate(([gs, c, id]) => gs.some((g) => lvHourText(g.code) === c && g.people.some((pp) => pp.user_id === id)), [day.groups, C2, elifId]);
  check(has, 'Kim nöbette yeni nöbeti gösteriyor', day.groups.map((g) => g.code));

  // 6) Nöbeti değişen kişiye bildirim (5 dk’lık görev)
  if (SITE) {
    cron();
    const nl = await apiCall(m, 'notif.list', {});
    const items = nl.items || nl.notifications || [];
    check(items.some((n) => /Nöbetiniz değişti/.test(n.title || '')), 'nöbeti değişen üyeye bildirim gitti', items.slice(0, 3).map((n) => n.title));
  }

  // 7) Hızlı fırça: sürükleyerek 3 hücre, tek geri al
  await a.click(`[data-act=lv-brush][data-b="${C1}"]`);
  const refs = await a.evaluate((c) => [3, 4, 5].map((d) => LV.L.days[d] + LV.L.rows[1]), cell);
  const prevVals = await a.evaluate((rs) => { document.querySelector('#lvWrap').scrollLeft = 0; return rs.map((x) => lvVal(x)); }, refs);
  await a.waitForTimeout(150);
  const box = async (ref) => a.locator(`#lvWrap td[data-r="${ref}"]`).boundingBox();
  const b0 = await box(refs[0]), b2 = await box(refs[2]);
  await a.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2); await a.mouse.down();
  await a.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2, { steps: 8 }); await a.mouse.up();
  await a.waitForFunction(([rs, v]) => rs.every((x) => lvVal(x) === v) && !LV.busy, [refs, C1]);
  step('fırçayla 3 hücre boyandı');
  await a.keyboard.press('Escape');
  await a.keyboard.press('Control+z');
  await a.waitForFunction(([rs, pv]) => rs.every((x, i) => lvVal(x) === pv[i]) && !LV.busy, [refs, prevVals]);
  step('tek geri alma sürüklemeyi geri aldı');

  // 7b) Renk: boş hücreye Excel’de boyalı bir kod yazılınca o kodun rengini alır (ekranda ve indirilen dosyada)
  const col = await a.evaluate(() => {
    const cnt = {}; LV.L.rows.forEach((rr) => Object.values(LV.L.days).forEach((c) => { const v = String(LV.base[c + rr] || '').trim(); if (v) (cnt[v] = cnt[v] || []).push(c + rr); }));
    const code = Object.keys(cnt).sort((x, y) => cnt[y].length - cnt[x].length).find((k) => { const td = LV.td[cnt[k][0]]; return td && td.style.backgroundColor; });
    const empty = LV.L.rows.flatMap((rr) => Object.values(LV.L.days).map((c) => c + rr)).find((ref) => !String(LV.base[ref] || '').trim() && !LV.cells[ref] && LV.td[ref] && LV.td[ref].classList.contains('ed') && !LV.td[ref].style.backgroundColor);
    return code && empty ? { code, ex: cnt[code][0], ref: empty, bg: LV.td[cnt[code][0]].style.backgroundColor } : null;
  });
  if (col) {
    await apiCall(a, 'canli.set', { id: sheetId, changes: [{ ref: col.ref, val: col.code }] });
    await a.waitForFunction((c) => lvVal(c.ref) === c.code && LV.td[c.ref].style.backgroundColor === c.bg, col, { timeout: 8000 });
    const fileBg = await a.evaluate(async (c) => { const r = await api('canli.download', { id: LV.sheet.id }); const bin = atob(r.b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const wb = new ExcelJS.Workbook(); await wb.xlsx.load(u.buffer, { ignoreNodes: ['dataValidations', 'extLst'] }); const ws = wb.getWorksheet(LV.L.sheetName) || wb.worksheets[0]; const f = (x) => JSON.stringify((ws.getCell(x).fill || {}).fgColor || null); return [f(c.ref), f(c.ex)]; }, col);
    check(fileBg[0] === fileBg[1], `kod rengi: boş hücreye “${col.code}” yazılınca Excel’deki rengini aldı (ekran + dosya)`, fileBg);
    await apiCall(a, 'canli.set', { id: sheetId, changes: [{ ref: col.ref, val: '' }] });
    await a.waitForFunction((c) => lvVal(c.ref) === '' && !LV.td[c.ref].style.backgroundColor, col, { timeout: 8000 });
    step('boşaltınca hücre yine renksiz');
  } else fail('renk denemesi için boyalı kod bulunamadı');

  // 8) Tam ekran: tarayıcı tam ekranı değil, sayfayı kaplar; Esc ile çıkar
  await a.click('[data-act=lv-fs]');
  await a.waitForTimeout(300);
  const fs = await a.evaluate(() => { const r = document.querySelector('#lvSh').getBoundingClientRect(); return { fsApi: !!document.fullscreenElement, cover: r.left === 0 && r.top === 0 && Math.abs(r.width - innerWidth) < 20 && Math.abs(r.height - innerHeight) < 2 }; });
  check(!fs.fsApi && fs.cover, 'tam ekran sayfayı kaplıyor (tarayıcı tam ekranı değil)', fs);
  await a.screenshot({ path: path.join(OUT, 'canli-tamekran.png') });
  await a.keyboard.press('Escape');
  check(!(await a.evaluate(() => lvIsFs())), 'Esc tam ekrandan çıkarıyor');

  // 9) Ay ekle (taslak): üye görmez; yayına alınca görür
  await a.click('[data-act=lv-add]');
  // Şablonun gün sütunu kadar günü olan ilk ay (örnek Excel 30 sütunlu: 31 günlük ay açılmaz, açık bir uyarı verir)
  const next = await a.evaluate((n) => { const s = document.querySelector('#lvNewYm'); const o = [...s.options].find((x) => { const [y, m] = x.value.split('-').map(Number); return new Date(y, m, 0).getDate() <= n; }); s.value = o.value; return o.value; }, L.days);
  await a.locator('#lvAddOk').click();
  await a.waitForFunction((n) => LV.ym === n && LV.sheet && LV.status === 'draft' && !LV.loading && document.querySelectorAll('#lvWrap td.ed').length > 0, next, { timeout: 20000 });
  const dr = await a.evaluate(() => ({ filled: LV.L.rows.flatMap((rr) => Object.values(LV.L.days).map((c) => lvVal(c + rr))).filter(Boolean).length, d1: lvVal(LV.L.days[1] + LV.L.dayRow), ed: document.querySelectorAll('#lvWrap td.ed').length, dim: lvDim(), rows: LV.L.rows.length }));
  check(dr.filled === 0 && dr.ed === dr.rows * Math.min(dr.dim, L.days) && String(dr.d1).trim() === '1', 'yeni ay taslak, nöbetler boş, günler yeni aya göre', dr);
  await a.screenshot({ path: path.join(OUT, 'canli-taslak.png') });
  const mm = await apiCall(m, 'canli.months', { roster_id: r.id });
  check(!mm.months.some((x) => x.ym === next), 'üye taslak ayı görmüyor');
  check(/yayında değil|görüntülenemez|bulunamadı|yok/i.test(await apiErr(m, 'canli.open', { roster_id: r.id, ym: next })), 'üye taslak ayı açamıyor');
  const draftId = await a.evaluate(() => LV.sheet.id);
  const dRef = await a.evaluate(() => LV.L.days[2] + LV.L.rows[0]);
  await apiCall(a, 'canli.set', { id: draftId, changes: [{ ref: dRef, val: C1 }] });
  const beforePub = (await apiCall(m, 'shifts.day', { date: `${next}-02` })).groups.length;
  check(beforePub === 0, 'taslaktaki nöbet takvime işlenmedi');
  await a.click('[data-act=lv-pub]');
  await a.locator('.modal:has(.ntf-box) [data-ok]').click();
  await a.waitForFunction(() => LV.status === 'published', null, { timeout: 15000 });
  const mm2 = await apiCall(m, 'canli.months', { roster_id: r.id });
  check(mm2.months.some((x) => x.ym === next && x.status === 'published'), 'yayına alınınca üye görüyor');
  const afterPub = await m.evaluate(([gs, c]) => gs.some((g) => lvHourText(g.code) === c), [(await apiCall(m, 'shifts.day', { date: `${next}-02` })).groups, C1]);
  check(afterPub, 'yayına alınınca nöbet takvime işlendi');
  // Yayından kaldır: üye görmez, nöbet takvimden kalkar
  await a.click('[data-act=lv-unpub]');
  await a.locator('.modal [data-ok]').click();
  await a.waitForFunction(() => LV.status === 'draft', null, { timeout: 15000 });
  check(!(await apiCall(m, 'canli.months', { roster_id: r.id })).months.some((x) => x.ym === next), 'yayından kaldırılınca üye görmüyor');
  check((await apiCall(m, 'shifts.day', { date: `${next}-02` })).groups.length === 0, 'yayından kalkınca nöbet takvimden kalktı');
  // İndir: dosya Excel, değişiklik içinde
  const dl = await a.evaluate(async (ref) => { const r = await api('canli.download', { id: LV.sheet.id }); const bin = atob(r.b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const wb = new ExcelJS.Workbook(); await wb.xlsx.load(u.buffer, { ignoreNodes: ['dataValidations', 'extLst'] }); const ws = wb.getWorksheet(LV.L.sheetName) || wb.worksheets[0]; return { name: r.name, v: ws.getCell(ref).text, n: wb.worksheets.length }; }, dRef);
  check(dl.v === C1 && /\.xlsx$/.test(dl.name), 'Excel olarak indir: değişiklik dosyada', dl);
  // Taslağı sil
  await a.click('[data-act=lv-del]');
  await a.locator('.modal [data-ok]').click();
  await a.waitForFunction((n) => !LV.months.some((x) => x.ym === n), next, { timeout: 15000 });
  step('taslak silindi');
  check(/Geçmiş/.test(await apiErr(a, 'canli.addmonth', { roster_id: r.id, ym: '2020-01', from: ym })), 'geçmiş ay eklenemez');

  // 10) Telefon: üye görünümü taşmaz
  const T = await ctx('tel', true);
  const t = T.p;
  await login(t, 'elif@test.com', 'YeniSifre99');
  await t.goto(BASE + `#/canli/${r.id}/${ym}`);
  await ready(t);
  const ov = await t.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth }));
  check(ov.sw <= ov.w + 1, 'telefonda yatay taşma yok', ov);
  await t.screenshot({ path: path.join(OUT, 'canli-telefon.png') });
  await a.screenshot({ path: path.join(OUT, 'canli-masaustu.png') });
  // Değişiklikleri geri al (diğer testler aynı veriyle devam etsin)
  await a.evaluate(async (ym) => { await lvOpenMonth(ym); }, ym);
  await ready(a);
  await apiCall(a, 'canli.set', { id: sheetId, changes: [{ ref: cell.ref, val: cell.old }, { ref: cell2.ref, val: cell2.old }] });
  await T.c.close(); await M.c.close(); await A.c.close();
} catch (e) {
  errors.push('HATA: ' + (e && e.stack || e));
}
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('\nCANLI TABLO TESTLERİ GEÇTİ');
