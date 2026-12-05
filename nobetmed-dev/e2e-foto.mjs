// Fotoğraftan nöbet listesi (4.61.0) — uydurma adlarla, gerçek fotoğrafa benzetilmiş görüntü.
// e2e.mjs SONRASI aynı sitede çalışır:
//   node e2e-foto.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
// Kâğıt listeye benzeyen tablo (gündüz 8, gece 16, tam gün 24, Yİ; sağda Rapor+İzin / Çalıştığı saat / Gereken / Fazla;
// boş numaralı satırlar; TOPLAM satırı; hafta sonu gri sütunlar) perspektif + eğim + gölgeyle “fotoğraf” yapılır.
// Sihirbaz: galeriden seç → köşeler otomatik → oku → kontrol: okunan değerler beklenenle karşılaştırılır (sessiz hata yok),
// belirsiz hücre düzeltilir, Excel indirilir ve listeye yüklenir; nöbetler kişinin takvimine işlenir.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8240/';
const OUT = process.argv[3] || '.';
const SITE = process.argv[4] || '';
const errors = [];
const step = (s) => console.log('✓', s);
const fail = (s) => { errors.push(s); console.log('✗', s); };
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] });
const AYLAR = ['OCAK', 'ŞUBAT', 'MART', 'NİSAN', 'MAYIS', 'HAZİRAN', 'TEMMUZ', 'AĞUSTOS', 'EYLÜL', 'EKİM', 'KASIM', 'ARALIK'];
const now = new Date();
const T = new Date(now.getFullYear(), now.getMonth() + 3, 1);
const Y = T.getFullYear(), M = T.getMonth() + 1, DIM = new Date(Y, M, 0).getDate();
const ym = `${Y}-${String(M).padStart(2, '0')}`;
// Uydurma kişiler (sitede Elif Yılmaz / Burak Demir / Ayşe Kaya kayıtlı; diğerleri yalnız listede)
const NAMES = ['AYŞE KAYA', 'ELİF YILMAZ', 'BURAK DEMİR', 'CEREN AKSOY', 'DENİZ ŞAHİN', 'KEMAL BULUT', 'MERT TAN', 'OKAN ÇELİK', 'ZEYNEP KOÇ', 'SEDA NUR AYDIN', 'HAKAN YILDIZ', 'MEHMET ÖZTÜRK'];
const H = { '8': 8, '16': 16, '24': 24, 'Yİ': 0, 'Rp': 0, '8 16': 8, '16 8': 16, '8 8': 24 };
const exp = NAMES.map((n, i) => {
  const cells = {};
  for (let d = 1; d <= DIM; d++) {
    const k = (d * 7 + i * 5) % 11;
    if (i === 0) { const w = new Date(Y, M - 1, d).getDay(); if (w !== 0 && w !== 6) cells[d] = '8'; continue; } // sorumlu: hafta içi gündüz
    if (i === 4 && d >= 14 && d <= 18) { cells[d] = 'Yİ'; continue; }
    if (i === 6 && (d === 9 || d === 10)) { cells[d] = 'Rp'; continue; }
    if (i === 8 && d === 4) { cells[d] = '8 16'; continue; }
    if (i === 9 && d === 12) { cells[d] = '16 8'; continue; }
    if (i === 10 && d === 2) { cells[d] = '8 8'; continue; }
    if (k === 0 || k === 6) cells[d] = '24'; else if (k === 3) cells[d] = '16'; else if (k === 9 && d % 2) cells[d] = '8';
  }
  return { name: n, cells };
});
const hoursOf = (c) => Object.values(c).reduce((a, x) => a + (H[x] || 0), 0);

async function makePhoto(o = {}) {
  const p = await browser.newPage({ viewport: { width: 2000, height: 1400 }, deviceScaleFactor: o.dpr || 1.4 });
  const isWe = (d) => { const w = new Date(Y, M - 1, d).getDay(); return w === 0 || w === 6; };
  const days = Array.from({ length: DIM }, (_, i) => i + 1);
  const rows = exp.map((r, i) => `<tr><td>${i + 1}</td><td class="nm">${r.name}</td>${days.map((d) => `<td class="${isWe(d) ? 'we' : ''}">${r.cells[d] || ''}</td>`).join('')}<td>${Object.values(r.cells).filter((x) => x === 'Yİ').length * 8}</td><td>${hoursOf(r.cells)}</td><td>184</td><td>${hoursOf(r.cells) - 184}</td></tr>`).join('')
    + [0, 1, 2].map((k) => `<tr><td>${exp.length + k + 1}</td><td class="nm"></td>${days.map((d) => `<td class="${isWe(d) ? 'we' : ''}"></td>`).join('')}<td>0</td><td>0</td><td>184</td><td>-184</td></tr>`).join('')
    + `<tr><td colspan="2" class="nm"><b>TOPLAM</b></td>${days.map((d) => `<td class="${isWe(d) ? 'we' : ''}">${exp.reduce((a, r) => a + (H[r.cells[d]] || 0), 0)}</td>`).join('')}<td></td><td></td><td></td><td></td></tr>`;
  await p.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    body { margin:0; background: radial-gradient(circle at 30% 20%, #6b6b6b, #2b2b2b); height: 1400px; overflow: hidden; font-family: Calibri, Carlito, Arial, sans-serif; }
    .paper { position:absolute; left: 70px; top: 60px; width: 1850px; padding: 34px 34px 50px; background: linear-gradient(105deg, #fbfbf8 0%, #f1f1ec 55%, #e6e6df 100%); transform: ${o.tf || 'perspective(2200px) rotateX(9deg) rotateY(-4deg) rotateZ(-1.6deg)'}; box-shadow: 0 30px 60px rgba(0,0,0,.5); filter: ${o.filter || 'none'}; }
    h1 { text-align:center; font-size: 17px; margin: 0 0 4px; font-weight: 600 } .meta { display:flex; justify-content: space-between; font-weight: 700; font-size: 15px; margin: 14px 0 6px; }
    table { border-collapse: collapse; width: 100%; font-size: 15px; } td, th { border: 1.6px solid #222; height: 25px; text-align: center; padding: 0; }
    th { font-size: 14px; height: 40px; } .we { background: #a9a9a9; } .nm { text-align: left; padding-left: 6px; width: 190px; font-weight: 600; white-space: nowrap; }
    .sh { position:absolute; inset:0; background: linear-gradient(160deg, rgba(0,0,0,0) 40%, rgba(0,0,0,.13) 100%); pointer-events:none; }
  </style></head><body><div class="paper"><h1>T.C.</h1><h1>ÖRNEK İL SAĞLIK MÜDÜRLÜĞÜ</h1><h1>Örnek Eğitim ve Araştırma Hastanesi</h1>
    <div class="meta"><span>ÖRNEK BİRİM ÇALIŞMA LİSTESİ</span><span>B GRUBU</span><span>AY:${AYLAR[M - 1]} &nbsp; YIL:${Y}</span></div>
    <table><tr><th>S. NO</th><th class="nm">ADI - SOYADI</th>${days.map((d) => `<th class="${isWe(d) ? 'we' : ''}">${d}</th>`).join('')}<th>RAPOR+<br>İZİN</th><th>ÇALIŞTIĞI<br>SAAT</th><th>ÇALIŞMASI<br>GEREKEN</th><th>FAZLA<br>MESAİ</th></tr>${rows}</table>
    <div class="meta" style="margin-top:30px"><span>BİRİM SORUMLUSU</span><span>MÜDÜR</span><span>BAŞHEKİM</span></div><div class="sh"></div></div></body></html>`);
  const buf = await p.screenshot({ type: 'jpeg', quality: o.q || 88 });
  await p.close();
  return buf;
}

let A = null;
try {
  const photo = await makePhoto();
  fs.writeFileSync(path.join(OUT, 'foto-ornek.jpg'), photo);
  const c = await browser.newContext({ viewport: { width: 1400, height: 950 }, acceptDownloads: true });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  A = await c.newPage();
  A.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  A.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await A.goto(BASE);
  await A.fill('[data-form=login] [name=email]', 'ayse@test.com');
  await A.fill('[data-form=login] [name=password]', 'Sifre1234');
  await A.click('[data-form=login] button[type=submit]');
  await A.waitForFunction(() => typeof S !== 'undefined' && S.me);
  const rid = await A.evaluate(() => (S.rosters.find((r) => !r.linked && r.kind !== 'tablo') || {}).id);
  await A.goto(BASE + '#/nobet/' + rid);
  await A.locator('[data-act=fl-open]').first().waitFor({ timeout: 15000 });

  // ---- 0) Çözünürlük korunur (4.66.3): 12 MP (4032 px) fotoğraf küçültülmez; büyük tablo 3600 px’e kadar ayrıntısıyla düzleşir ----
  const res = await A.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 4032; c.height = 3024; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const src = await flDecode(new File([blob], 'b.png', { type: 'image/png' }));
    const wide = flWarp(src, [[100, 100], [3900, 100], [3900, 2900], [100, 2900]]);
    const small = flWarp(src, [[100, 100], [1100, 100], [1100, 800], [100, 800]]);
    return { src: [src.width, src.height], wide: wide.width, small: small.width };
  });
  if (res.src[0] !== 4032 || res.src[1] !== 3024) fail('12 MP fotoğraf küçültüldü: ' + res.src.join('x'));
  if (res.wide !== 3600) fail('büyük tablo ayrıntısı korunmadı (genişlik ' + res.wide + ', beklenen 3600)');
  if (res.small !== 2200) fail('küçük tablo büyütülmedi (genişlik ' + res.small + ', beklenen 2200)');
  step(`çözünürlük: 12 MP fotoğraf asıl boyutunda (${res.src.join('×')}), büyük tablo ${res.wide} px, küçük tablo ${res.small} px’e büyütülerek okunuyor`);

  // ---- 1) Fotoğraf seçilir, köşeler otomatik bulunur ----
  await A.locator('[data-act=fl-open]').first().click();
  await A.locator('.fl-pick').waitFor();
  if ((await A.locator('.fl-big input[capture=environment]').count()) !== 1) fail('kamera ile çekme seçeneği yok');
  const t0 = Date.now();
  await A.locator('.fl-big input:not([capture])').setInputFiles({ name: 'liste.jpg', mimeType: 'image/jpeg', buffer: photo });
  // 4.66.6: tablo bulununca okuma düğmeye basmadan başlar
  await A.locator('[data-fl-autorun]').waitFor({ timeout: 20000 }).catch(() => fail('tablo bulununca okuma kendiliğinden başlamadı'));
  const auto = await A.evaluate(() => ({ found: FL.autoFound, quad: FL.quad.map((p) => p.map(Math.round)), w: FL.src.width, h: FL.src.height, scr: FL.scr }));
  if (auto.scr && auto.scr.screen) fail('kâğıt liste fotoğrafı ekran fotoğrafı sanıldı: ' + JSON.stringify(auto.scr));
  if (!auto.found) fail('tablo köşeleri otomatik bulunamadı: ' + JSON.stringify(auto));
  await A.screenshot({ path: path.join(OUT, 'foto-okunuyor.png') });
  step(`fotoğraf açıldı (${auto.w}×${auto.h}); tablo köşeleri otomatik bulundu ve okuma düğmeye basmadan başladı`);

  // ---- 2) Okuma ----
  await A.locator('.fl-grid').waitFor({ timeout: 240000 });
  const secs = Math.round((Date.now() - t0) / 1000);
  // Resmî tatil ve bayramlar (4.66.7): kontrol ekranında ayrı renk + adı; 2028–2030 dini bayramları da tanımlı
  {
    const H = await A.evaluate(async (ymx) => {
      const hol = holidayMapOrNull() || {};
      const want = Object.keys(hol).filter((d) => d.startsWith(ymx + '-')).length;
      const r = await api('rules.get');
      const all = (r.holidays || []).map((h) => h.date);
      return { want, th: document.querySelectorAll('.fl-grid thead th.hol').length, legend: (document.querySelector('[data-fl-hol]') || {}).textContent || '',
        future: ['2028-02-26', '2028-05-05', '2029-02-14', '2029-04-24', '2030-02-04', '2030-04-13'].filter((d) => !all.includes(d)) };
    }, ym);
    if (H.th !== H.want) fail(`kontrol ekranında tatil sütunu ${H.th} (beklenen ${H.want})`);
    if (H.want && !/Resmî tatil/.test(H.legend)) fail('kontrol ekranında tatil açıklaması yok');
    if (H.future.length) fail('2028–2030 bayramları eksik: ' + H.future.join(', '));
    step(`resmî tatiller: kontrol ekranında ${H.want} gün ayrı renkte${H.want ? ` (“${H.legend.slice(0, 60)}…”)` : ''}; 2028–2030 Ramazan / Kurban bayramları tanımlı`);
  }
  await A.screenshot({ path: path.join(OUT, 'foto-kontrol.png') });
  const R = await A.evaluate(() => ({ ym: FL.res.ym, warn: FL.res.view.warn, people: FL.res.people.map((p) => ({ name: p.name, raw: p.raw, nameSt: p.nameSt, listed: p.listed, cells: Object.fromEntries(Object.entries(p.cells).map(([d, c]) => [d, { code: c.code, st: c.st, raw: c.raw }])) })) }));
  if (R.ym !== ym) fail(`ay/yıl yanlış okundu: ${R.ym} (beklenen ${ym})`);
  if (R.people.length !== exp.length) fail(`kişi sayısı ${R.people.length} (beklenen ${exp.length}): ` + R.people.map((p) => p.name || '?' + p.raw).join(', '));
  let total = 0, right = 0, flagged = 0, silent = [];
  const fold = (s) => String(s || '').toLocaleUpperCase('tr-TR').replace(/\s+/g, ' ').trim();
  let nameOk = 0;
  exp.forEach((e, i) => {
    const r = R.people[i];
    if (!r) return;
    if (fold(r.name) === fold(e.name)) nameOk++;
    for (let d = 1; d <= DIM; d++) {
      const want = e.cells[d] || '', got = r.cells[d] ? r.cells[d].code : '';
      const st = r.cells[d] ? r.cells[d].st : 'empty';
      total++;
      if (want === got) { right++; continue; }
      if (st === 'unsure' || st === 'bad') { flagged++; continue; }
      silent.push(`${e.name} ${d}: beklenen “${want}” okunan “${got}” (${r.cells[d] ? r.cells[d].raw : 'boş'})`);
    }
  });
  const acc = right / total;
  console.log(`  okuma: ${secs} sn · ${right}/${total} hücre doğru (%${(acc * 100).toFixed(1)}), ${flagged} yanlış okuma işaretli, ${silent.length} sessiz hata · ad ${nameOk}/${exp.length}`);
  if (silent.length) console.log('  sessiz hatalar: ' + silent.slice(0, 8).join(' | '));
  if (process.env.FOTO_DEBUG) {
    const D = await A.evaluate(() => FL.res.people.map((p) => ({ n: p.raw, l: p.listed, c: Object.fromEntries(Object.entries(p.cells).map(([d, c]) => [d, [c.raw, c.conf, c.code, c.st]])) })));
    exp.forEach((e, i) => { const r = D[i]; if (!r) return; for (let d = 1; d <= DIM; d++) { const w = e.cells[d] || '', g = r.c[d]; if ((g ? g[2] : '') !== w || (g && g[3] !== 'ok')) console.log(`    ${i}/${d} beklenen=${w} ham=${g ? JSON.stringify(g) : 'boş'}`); } });
    console.log('    adlar/listed', JSON.stringify(D.map((x) => [x.n, x.l])));
    console.log('    başlık', await A.evaluate(() => [FL.res.sumCols, FL.res.hdr, FL.res.nameCol, FL.res.day1, FL.res.lastCol, FL.G.hl.length, FL.G.vl.length, (FL.titleText || '').slice(0, 200)]));
  }
  if (R.warn.length) console.log('  uyarılar: ' + R.warn.join(' | '));
  if (acc < 0.97) fail(`hücre doğruluğu düşük: %${(acc * 100).toFixed(1)}`);
  if (silent.length > Math.max(2, total * 0.004)) fail(`${silent.length} yanlış okuma işaretlenmeden geçti`);
  if (nameOk < exp.length - 1) fail(`adlar: ${nameOk}/${exp.length} doğru: ` + R.people.map((p) => p.name + '←' + p.raw).join(', '));
  const listedOk = R.people.filter((p, i) => exp[i] && p.listed === hoursOf(exp[i].cells)).length;
  if (listedOk < exp.length * 0.8) fail(`“Çalıştığı saat” sütunu okunamadı (${listedOk}/${exp.length})`);
  step(`okuma: ${secs} sn; ${exp.length} kişi, %${(acc * 100).toFixed(1)} hücre doğru, ${flagged} hatalı okuma işaretli, ${silent.length} sessiz hata; ${nameOk}/${exp.length} ad doğru; ay ${R.ym}; “Çalıştığı saat” ${listedOk}/${exp.length} satırda okundu`);

  // ---- 3) Düzenleme: bir hücreyi arayüzden değiştir ----
  const tgt = await A.locator('.fl-c.st-unsure, .fl-c.st-bad').count() ? '.fl-c.st-unsure, .fl-c.st-bad' : '.fl-c';
  const cell = A.locator(tgt).first();
  const [ci, cd] = [await cell.getAttribute('data-i'), await cell.getAttribute('data-d')];
  await cell.click();
  const ed = A.locator('.modal').last();
  await ed.locator('#flCode').waitFor();
  if (!(await ed.locator('.fl-prev img').count())) fail('hücre düzenlemede fotoğraf parçası görünmüyor');
  await ed.screenshot({ path: path.join(OUT, 'foto-hucre.png') });
  const want = exp[+ci] ? exp[+ci].cells[+cd] || '' : '24';
  await ed.locator('#flCode').fill(want);
  await ed.locator('[data-ok="1"]').click();
  await A.waitForTimeout(300);
  const after = await A.evaluate(([i, d]) => { const c = FL.res.people[i].cells[d]; return c ? c.code + '/' + c.st : ''; }, [+ci, +cd]);
  if (want && after !== want + '/edited') fail('hücre düzenlenemedi: ' + after);
  // Kalan farkları kullanıcı düzeltmiş gibi (test kısayolu) — ardından ad düzenleme ve Excel
  await A.evaluate((E) => { FL.res.people.length = Math.min(FL.res.people.length, E.length); E.forEach((e, i) => { const p = FL.res.people[i]; if (!p) return; p.name = p.name || e.name; p.nameSt = 'ok'; p.cells = {}; Object.entries(e.cells).forEach(([d, c]) => { p.cells[d] = { code: c, st: 'edited' }; }); }); flFinish(); flDraw(); }, exp);
  step('hücreye dokununca fotoğraftaki hali büyütülmüş görünüyor; kod düzeltildi');

  // ---- 4) Excel indir ----
  const [dl] = await Promise.all([A.waitForEvent('download'), A.click('[data-act=fl-xlsx]')]);
  const xp = path.join(OUT, 'foto-liste.xlsx');
  await dl.saveAs(xp);
  // İndirilen Excel: uygulamanın okuyucusuyla (dosyadan kurulan model) okunur
  const parsed = await A.evaluate(async (b64) => {
    await loadVendor('exceljs');
    const bin = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bin.buffer);
    const ws = wb.worksheets[0];
    const cells = new Map();
    ws.eachRow((row, r) => row.eachCell((cell, c) => { const v = cell.value; cells.set((r - 1) * 100000 + (c - 1), { text: v == null ? '' : String(v), v: typeof v === 'number' ? v : undefined }); }));
    const r = extractShifts({ sheets: [{ name: ws.name, cells, nRows: ws.rowCount, nCols: ws.columnCount, merges: [] }], active: 0 }, { dict: shiftDict() });
    return { ok: r.ok, year: r.year, month: r.month, n: r.entries.length, people: r.people.length };
  }, fs.readFileSync(xp).toString('base64')).catch((e) => ({ err: e.message }));
  const nExp = exp.reduce((a, e) => a + Object.keys(e.cells).length, 0);
  if (parsed.err) console.log('  (Excel içeriği tarayıcıda doğrulanamadı: ' + parsed.err + ')');
  else if (!parsed.ok || parsed.n !== nExp || `${parsed.year}-${String(parsed.month).padStart(2, '0')}` !== ym) fail('indirilen Excel okunamadı: ' + JSON.stringify(parsed));
  step(`Excel indirildi${parsed.err ? '' : ` ve uygulamanın okuyucusu ${parsed.n} kaydı, ${parsed.people} kişiyi, ${parsed.month}/${parsed.year} ayını okudu`}`);

  // ---- 5) Listeye yükle ----
  await A.click('[data-act=fl-upload]');
  await A.locator('.modal').last().locator('[data-ok]').click();
  await A.waitForFunction(() => !FL.m, null, { timeout: 30000 });
  await A.getByText(/güncellendi/).first().waitFor({ timeout: 30000 });
  // Listenin o ayı okunmuş olmalı (yükleme sonrası tarayıcı Excel’den nöbetleri çıkarıp kaydeder)
  const nExp2 = exp.reduce((a, e) => a + Object.values(e.cells).length, 0);
  let cnt = -1;
  for (let t = 0; t < 30; t++) {
    cnt = await A.evaluate(([id, m]) => { const r = rosterById(id); const mo = r && rmMonths(r).find((x) => x.ym === m); return mo && mo.parsed ? mo.count || 0 : -1; }, [rid, ym]);
    if (cnt >= nExp2 - 2) break;
    await A.waitForTimeout(1000);
    if (t % 5 === 4) await A.evaluate(() => api('rosters.list').then((r) => { S.rosters = r.rosters; }).catch(() => {}));
  }
  if (cnt < nExp2 - 2) fail(`yüklenen listenin nöbetleri okunmadı: ${cnt}/${nExp2}`);
  step(`listeye yüklendi: ${ym} yeni sürüm, ${cnt} nöbet kaydı okundu (izin dahil ${nExp2})`);

  // ---- 6) Zor çekim: güçlü perspektif, eğiklik, hafif bulanıklık, düşük JPEG kalitesi ve çözünürlük ----
  const measure = async (photo, label, E = exp) => {
    await A.evaluate(() => flOpen({ rosterId: S.rosters[0].id, ym: '2025-01' })); // seçili ay farklı: ay fotoğraftan okunmalı
    await A.locator('.fl-big input:not([capture])').setInputFiles({ name: label + '.jpg', mimeType: 'image/jpeg', buffer: photo });
    // Tablo bulunduysa okuma kendiliğinden başlar; bulunamazsa kırpma adımında “Tabloyu oku”
    await Promise.race([A.locator('#flStage .fl-h').first().waitFor({ timeout: 20000 }), A.locator('.fl-reading').waitFor({ timeout: 20000 }), A.locator('.fl-grid').waitFor({ timeout: 20000 })]);
    const q = await A.evaluate(() => ({ warn: FL.qual.warn, auto: FL.autoFound }));
    if (await A.locator('#flStage .fl-h').count()) await A.click('[data-act=fl-go]');
    await Promise.race([A.locator('.fl-grid').waitFor({ timeout: 240000 }), A.locator('.mk-box.err').waitFor({ timeout: 240000 })]);
    const res = await A.evaluate(() => FL.res && FL.step === 4 ? { ym: FL.res.ym, warn: FL.res.view.warn, people: FL.res.people.map((p) => ({ name: p.name, cells: Object.fromEntries(Object.entries(p.cells).map(([d, c]) => [d, { code: c.code, st: c.st }])) })) } : null);
    const errBox = res ? null : await A.locator('.mk-box.err').innerText().catch(() => '');
    await A.screenshot({ path: path.join(OUT, `foto-${label}.png`) });
    await A.evaluate(() => { FL.dirty = false; if (FL.m) FL.m.close(); });
    if (!res) return { q, err: errBox };
    let total = 0, right = 0, flagged = 0, silent = 0, names = 0;
    E.forEach((e, i) => {
      const r = res.people[i]; if (!r) return;
      if (fold(r.name) === fold(e.name)) names++;
      for (let d = 1; d <= DIM; d++) { const w = e.cells[d] || '', g = r.cells[d]; total++; if ((g ? g.code : '') === w) right++; else if (g && (g.st === 'unsure' || g.st === 'bad')) flagged++; else silent++; }
    });
    return { q, acc: right / total, flagged, silent, names, n: res.people.length, warn: res.warn, ym: res.ym };
  };
  const hard = await makePhoto({ tf: 'perspective(1600px) rotateX(15deg) rotateY(-8deg) rotateZ(-3.5deg)', filter: 'blur(0.5px) brightness(.93)', q: 62, dpr: 1.15 });
  fs.writeFileSync(path.join(OUT, 'foto-zor.jpg'), hard);
  const H1 = await measure(hard, 'zor');
  console.log('  zor çekim:', JSON.stringify(H1));
  if (H1.err) fail('zor çekim okunamadı: ' + H1.err);
  else {
    if (H1.ym !== ym) fail(`zor çekimde ay/yıl okunamadı: ${H1.ym}`);
    if (H1.acc < 0.93) fail(`zor çekim doğruluğu düşük: %${(H1.acc * 100).toFixed(1)}`);
    if (H1.silent > Math.max(3, DIM * exp.length * 0.01)) fail(`zor çekimde ${H1.silent} hata işaretlenmeden geçti`);
    if (!errors.length) step(`zor çekim (perspektif 15°, eğik, bulanık, düşük kalite): %${(H1.acc * 100).toFixed(1)} doğru, ${H1.flagged} hata işaretli, ${H1.silent} sessiz; ${H1.names}/${exp.length} ad`);
  }
  // ---- 6b) Ekran fotoğrafı (4.66.4): ekrandaki Excel'in telefonla çekilmiş hali (alt piksel deseni, moiré) → uyarı ve Excel'e yönlendirme ----
  {
    const flat = await makePhoto({ tf: 'none', dpr: 1, q: 95 });
    const scr = Buffer.from(await A.evaluate(async (s) => {
      const im = new Image(); im.src = 'data:image/jpeg;base64,' + s; await im.decode();
      const sw = 1400, sh = 980, sc = 3;
      const src = document.createElement('canvas'); src.width = sw; src.height = sh; src.getContext('2d').drawImage(im, 0, 0, sw, sh, 0, 0, sw, sh);
      const sd = src.getContext('2d').getImageData(0, 0, sw, sh).data;
      const big = document.createElement('canvas'); big.width = sw * sc; big.height = sh * sc; const bx = big.getContext('2d'); const bd = bx.createImageData(big.width, big.height);
      for (let y = 0; y < big.height; y++) for (let x = 0; x < big.width; x++) {
        const si = ((y / sc | 0) * sw + (x / sc | 0)) * 4, ch = x % 3, bi = (y * big.width + x) * 4, gap = (y % sc) === sc - 1 ? 0.35 : 1;
        bd.data[bi] = ch === 0 ? sd[si] * gap : 18; bd.data[bi + 1] = ch === 1 ? sd[si + 1] * gap : 18; bd.data[bi + 2] = ch === 2 ? sd[si + 2] * gap : 18; bd.data[bi + 3] = 255;
      }
      bx.putImageData(bd, 0, 0);
      const cam = document.createElement('canvas'); cam.width = 3000; cam.height = 2100; const cx = cam.getContext('2d');
      cx.fillStyle = '#222'; cx.fillRect(0, 0, cam.width, cam.height); cx.translate(1500, 1050); cx.rotate(1.3 * Math.PI / 180); cx.scale(0.47, 0.47); cx.translate(-big.width / 2, -big.height / 2);
      cx.drawImage(big, 0, 0); cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalCompositeOperation = 'screen'; cx.fillStyle = 'rgb(60,60,60)'; cx.fillRect(0, 0, cam.width, cam.height);
      return cam.toDataURL('image/jpeg', 0.88).split(',')[1];
    }, flat.toString('base64')), 'base64');
    fs.writeFileSync(path.join(OUT, 'foto-ekran.jpg'), scr);
    await A.goto(BASE + '#/nobet/' + rid); await A.locator('[data-act=fl-open]').first().waitFor({ timeout: 15000 });
    await A.locator('[data-act=fl-open]').first().click(); await A.locator('.fl-pick').waitFor();
    await A.locator('.fl-big input:not([capture])').setInputFiles({ name: 'ekran.jpg', mimeType: 'image/jpeg', buffer: scr });
    // Okuma kendiliğinden başladıysa “Vazgeç”: köşe adımına döner, uyarı orada
    await Promise.race([A.locator('[data-fl-screen]').waitFor({ timeout: 20000 }), A.locator('[data-fl-autorun]').waitFor({ timeout: 20000 })]).catch(() => {});
    if (await A.locator('[data-fl-autorun]').count()) {
      await A.click('[data-act=fl-cancel]');
      await A.locator('#flStage .fl-h').first().waitFor({ timeout: 60000 }).catch(() => fail('“Vazgeç” köşe adımına dönmedi'));
    }
    await A.locator('[data-fl-screen]').waitFor({ timeout: 20000 }).catch(() => fail('ekran fotoğrafı uyarısı çıkmadı: ' + 'ölçüm'));
    const sm = await A.evaluate(() => FL.scr);
    await A.screenshot({ path: path.join(OUT, 'foto-ekran-uyari.png') });
    if (!(await A.locator('[data-fl-screen] [data-act=fl-excel]').count())) fail('ekran fotoğrafı uyarısında “Excel dosyasını yükle” yok');
    // “Excel dosyasını yükle”: pencere kapanır, nöbet listesi sayfasının dosya seçicisi açılır
    const fc = A.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
    await A.click('[data-fl-screen] [data-act=fl-excel]');
    if (!(await fc)) fail('“Excel dosyasını yükle” dosya seçiciyi açmadı');
    if (await A.evaluate(() => !!FL.m)) fail('Excel’e geçince fotoğraf penceresi kapanmadı');
    step(`ekran fotoğrafı: uyarı çıktı (renk oynaması ${sm.chroma}, kâğıtta çıkmadı), “Excel dosyasını yükle” dosya seçiciyi açtı`);
  }
  // ---- 6c) Ekrandaki Excel listesi (4.66.5): gri hücreler, yüksek satırlarda küçük adlar, iki satırlı saat aralıkları
  //      (“08:00-” altında “16:30”, buçuklu saat), “Y.İ”, sarı hafta sonu sütunları, sütun harfleri satırı ----
  {
    const XN = ['ASLI KORKMAZ', 'BERNA ÇİFTÇİ', 'CANAN ERDEM', 'DİLEK GÜNEŞ', 'EBRU KARACA', 'FATMA ÖNAL', 'GÜLAY TEKİN', 'HÜLYA ŞEN'];
    const TXT = { '8 16:30': '08:00-<br>16:30', '16 8': '16:00-<br>08:00', '8 15': '08:00-<br>15:00', 'Yİ': 'Y.İ', '8 8': '08:00-<br>08:00' };
    const HX = { '8 16:30': 8, '16 8': 16, '8 15': 7, 'Yİ': 0, '8 8': 24 };
    const isWe = (d) => { const w = new Date(Y, M - 1, d).getDay(); return w === 0 || w === 6; };
    const ex = XN.map((n, i) => {
      const cells = {};
      for (let d = 1; d <= DIM; d++) {
        if (i === 0) { if (!isWe(d)) cells[d] = (d === 9 || d === 10) ? 'Yİ' : '8 15'; continue; }
        const k = (d * 5 + i * 3) % 9;
        if (i === 3 && d >= 20 && d <= 23) cells[d] = 'Yİ';
        else if (k === 0 || k === 4) cells[d] = '16 8'; else if ((k === 2 || k === 7) && !isWe(d)) cells[d] = '8 16:30'; else if (k === 6 && i === 5) cells[d] = '8 8';
      }
      return { name: n, cells };
    });
    const days = Array.from({ length: DIM }, (_, i) => i + 1);
    const tot = (c) => Object.values(c).reduce((a, x) => a + (HX[x] || 0), 0);
    const p = await browser.newPage({ viewport: { width: 2000, height: 760 }, deviceScaleFactor: 1.2 });
    const col = (d) => (isWe(d) ? ' class="we"' : '');
    await p.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
      body { margin:0; background:#1d1d1d; height:760px; overflow:hidden; font-family: Calibri, Carlito, Arial, sans-serif; }
      .scr { position:absolute; left:20px; top:16px; width:1900px; padding: 14px 18px 22px 26px; background: linear-gradient(90deg, #c9c9c9, #dedede 40%, #d2d2d2); transform: perspective(2400px) rotateX(5deg) rotateY(-3deg) rotateZ(-0.8deg); filter: blur(0.35px); }
      table { border-collapse: collapse; width: 100%; table-layout: fixed; border: 2.5px solid #333; } td { border: 1px solid #6b6b6b; text-align:center; padding:0; color:#2b2b2b; font-size: 12px; line-height: 15px; }
      .lt td { height: 18px; color:#666; font-size: 11px; } .ttl td { height: 46px; font-size: 17px; font-weight: 700; color:#333; } .hd td { height: 22px; font-weight: 700; }
      .r td { height: 66px; vertical-align: bottom; padding-bottom: 3px; } .r td.nm { font-size: 9px; vertical-align: middle; width: 190px; font-weight: 700; color:#3a3a3a; }
      .un { font-size: 8px; width: 52px; } .we { background: #e6d300; }
    </style></head><body><div class="scr"><table><colgroup><col style="width:190px"><col style="width:52px">${days.map(() => '<col>').join('')}<col style="width:50px"><col style="width:50px"><col style="width:40px"></colgroup>
      <tr class="lt"><td>C</td><td>G</td>${days.map((d) => `<td>${String.fromCharCode(72 + (d % 18))}</td>`).join('')}<td>AN</td><td>AO</td><td>AP</td></tr>
      <tr class="ttl"><td colspan="${DIM + 5}">ÖRNEK BİRİMİ ${AYLAR[M - 1]} AYI ÇALIŞMA LİSTESİ 01.${String(M).padStart(2, '0')}.${Y}</td></tr>
      <tr class="hd"><td class="nm">ADI SOYADI</td><td class="un">Unvan</td>${days.map((d) => `<td${col(d)}>${d}</td>`).join('')}<td style="font-size:9px">Toplam</td><td style="font-size:9px">Gereken</td><td style="font-size:9px">Fazla</td></tr>
      ${ex.map((r) => `<tr class="r"><td class="nm">${r.name}</td><td class="un">HEMŞİRE</td>${days.map((d) => `<td${col(d)}>${TXT[r.cells[d]] || ''}</td>`).join('')}<td>${tot(r.cells)}</td><td>160</td><td>${Math.max(0, tot(r.cells) - 160)}</td></tr>`).join('')}
    </table></div></body></html>`);
    const shot = await p.screenshot({ type: 'jpeg', quality: 82 });
    await p.close();
    fs.writeFileSync(path.join(OUT, 'foto-excel-ekran.jpg'), shot);
    await A.goto(BASE + '#/nobet/' + rid); await A.locator('[data-act=fl-open]').first().waitFor({ timeout: 15000 });
    const X1 = await measure(shot, 'excel-ekran', ex);
    console.log('  ekrandaki Excel:', JSON.stringify(X1));
    if (X1.err) fail('ekrandaki Excel listesi okunamadı: ' + X1.err);
    else {
      if (X1.n !== ex.length) fail(`ekrandaki Excel: kişi sayısı ${X1.n} (beklenen ${ex.length})`);
      if (X1.ym !== ym) fail(`ekrandaki Excel: ay/yıl okunamadı: ${X1.ym}`);
      if (X1.acc < 0.9) fail(`ekrandaki Excel: doğruluk düşük %${(X1.acc * 100).toFixed(1)}`);
      if (X1.silent > Math.max(3, DIM * ex.length * 0.015)) fail(`ekrandaki Excel: ${X1.silent} hata işaretlenmeden geçti`);
      if (X1.names < ex.length - 2) fail(`ekrandaki Excel: yalnız ${X1.names}/${ex.length} ad okundu`);
    }
    // Buçuklu saat: 08:00-16:30 = 8 saat (yarım saat mola), hem tarayıcıda hem sunucuda (Excel yüklemesi) aynı
    const js = await A.evaluate(() => [classifyCode('08:00-16:30'), classifyCode('07:30-19:30'), classifyCode('0800 1630')].map((k) => k && [k.code, k.hours, k.start, k.end]));
    if (JSON.stringify(js.slice(0, 2)) !== JSON.stringify([['8 16:30', 8, '08:00', '16:30'], ['7:30 19:30', 12, '07:30', '19:30']])) fail('buçuklu saat (tarayıcı): ' + JSON.stringify(js));
    if (SITE) {
      const php = execFileSync('php', ['-r', 'require $argv[1]; echo json_encode(array_map(fn($t) => ($k = sp_classify_code($t)) ? [$k["code"], $k["hours"], $k["start"], $k["end"]] : null, ["08:00-16:30", "07:30-19:30"]));', path.join(SITE, 'inc/shiftparse.php')]).toString();
      if (php !== JSON.stringify(js.slice(0, 2))) fail('buçuklu saat sunucuda farklı: ' + php);
    }
    if (!errors.length) step(`ekrandaki Excel (gri hücre, küçük ad, iki satırlı “08:00- / 16:30”, Y.İ, sarı hafta sonu): ${X1.n} kişi, %${(X1.acc * 100).toFixed(1)} doğru, ${X1.flagged} işaretli, ${X1.silent} sessiz; ${X1.names}/${ex.length} ad; 08:00-16:30 = 8 saat (tarayıcı ve sunucu aynı)`);
  }
  // ---- 7) Kötü çekim: bulanık ve karanlık → uyarı verir ----
  const bad = await makePhoto({ filter: 'blur(2.2px) brightness(.42)', q: 55, dpr: 0.75 });
  const B1 = await measure(bad, 'kotu');
  console.log('  kötü çekim:', JSON.stringify({ q: B1.q, err: B1.err, acc: B1.acc, warn: B1.warn }));
  if (!B1.q.warn.length) fail('bulanık / karanlık fotoğrafta kalite uyarısı çıkmadı');
  if (!B1.err && !(B1.warn || []).length && B1.acc < 0.99) fail('kötü çekimde okuma sonrası uyarı yok');
  if (!errors.length) step(`kötü çekim (bulanık, karanlık, düşük çözünürlük): kırpma adımında uyarı (“${B1.q.warn[0]}”)${B1.err ? '; tablo okunamadı, yeniden çekme önerildi' : `; okumada %${(B1.acc * 100).toFixed(0)} doğru, ${B1.flagged} işaretli`}`);
} catch (e) {
  fail('beklenmeyen hata: ' + e.message);
  if (A) await A.screenshot({ path: path.join(OUT, 'foto-hata.png') }).catch(() => {});
}
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('\nTAMAM: fotoğraftan liste testleri geçti');
