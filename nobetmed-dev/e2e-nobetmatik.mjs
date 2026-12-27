// NöbetMatik PRO “dupcii'ye aktar” dosyası (4.66.8) ve doğrudan gönderim (4.66.9) — uydurma verilerle.
// NöbetMatik listeyi Sağlık Bakanlığı KY.LS.20 “Sağlık Personeli Çalışma Listesi” şablonunda .xlsx olarak indirir; sorumlu dupcii'de
// listeye yükler. Bu test o dosyanın düzenini birebir kurar (B sıra, C:F ad soyad, G:H unvan, I..AM günler, AN/AO/AP toplamlar,
// kişi başı iki birleşik satır; hücrelerde “08:00-16:30”, “16:00-08:00”, “24:00-08:00”, Y.İ / R / EV / Ö / SÜ), listeye yükler ve
// okunan kod, tür ve saatleri karşılaştırır.
// e2e.mjs SONRASI aynı sitede çalışır:  node e2e-nobetmatik.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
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

// Ay: iki ay sonrası (geçmiş ay kuralları karışmasın)
const now = new Date();
const T = new Date(now.getFullYear(), now.getMonth() + 2, 1);
const Y = T.getFullYear(), M = T.getMonth() + 1, DIM = new Date(Y, M, 0).getDate();
const ym = `${Y}-${String(M).padStart(2, '0')}`;
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
// NöbetMatik vardiyaları ve “dupcii'ye aktar” hücre yazımı (dupciiCellText) → dupcii'de beklenen kod, tür, saat
const NM = [
  ['08-16', '08:00-16:30', '8 16:30', 'shift', 8], ['08-08', '08:00-08:00', '8 8', 'shift', 24], ['16-08', '16:00-08:00', '16 8', 'shift', 16],
  ['16-24', '16:00-24:00', '16 24', 'shift', 8], ['08-24', '08:00-24:00', '8 24', 'shift', 16], ['24-08', '24:00-08:00', '24 8', 'shift', 8],
  ['20-08', '20:00-08:00', '20 8', 'shift', 12], ['08-20', '08:00-20:00', '8 20', 'shift', 12], ['08-12', '08:00-12:00', '8 12', 'shift', 4],
  ['08-13', '08:00-13:00', '8 13', 'shift', 5], ['08-15', '08:00-15:00', '8 15', 'shift', 7],
  ['IZIN', 'Y.İ', 'Yİ', 'leave', 0], ['RAPOR', 'R', 'Rp', 'leave', 0], ['EVLILIK', 'EV', 'EV.İ', 'leave', 0], ['OLUM', 'Ö', 'Ö', 'leave', 0], ['SUT', 'SÜ', 'SÜ', 'leave', 0],
];
// Her çalıştırmada farklı soyad (aynı sitede yeniden çalışınca önceki ad bağlarıyla çakışmasın)
const TAG = String(Date.now()).slice(-5).split('').map((d) => 'ABCDEFGHJK'[+d]).join('');
const STAFF = [[`Deneme Hemşire Bir${TAG}`, 'HEMŞİRE'], [`Deneme Hemşire İki${TAG}`, 'HEMŞİRE'], [`Deneme Hekim Üç${TAG}`, 'HEKİM'], [`Deneme Personel Dört${TAG}`, 'PERSONEL']];
const exp = STAFF.map(([n], i) => {
  const cells = {};
  for (let d = 1; d <= DIM; d++) { const k = (d + i * 5) % (NM.length + 3); if (k < NM.length) cells[d] = NM[k]; }
  return { name: n.toLocaleUpperCase('tr-TR'), cells };
});

let A = null;
try {
  const c = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  A = await c.newPage();
  A.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await A.goto(BASE);
  await A.fill('[data-form=login] [name=email]', 'ayse@test.com');
  await A.fill('[data-form=login] [name=password]', 'Sifre1234');
  await A.click('[data-form=login] button[type=submit]');
  await A.waitForFunction(() => typeof S !== 'undefined' && S.me);

  // ---- 1) NöbetMatik'in KY.LS.20 dosyası (aynı düzen, uydurma kişiler) ----
  const b64 = await A.evaluate(async ({ exp, Y, M, DIM, AY, STAFF }) => {
    await loadVendor('exceljs');
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Çizelge');
    const box = (c1, r1, c2, r2) => { if (c1 !== c2 || r1 !== r2) ws.mergeCells(r1, c1, r2, c2); };
    const put = (c, r, v) => { ws.getCell(r, c).value = v; };
    const mm = String(M).padStart(2, '0');
    put(2, 2, `T.C. Sağlık Bakanlığı\nÖrnek Şehir Hastanesi\nA SERVİSİ BİRİMİ ${AY.toLocaleUpperCase('tr-TR')} AYI ÇALIŞMA LİSTESİ 01.${mm}.${Y}`); box(2, 2, 37, 5);
    [['Doküman Kodu', 'KY.LS.20'], ['Yayın Tarihi', '01.12.2021'], ['Revizyon Tarihi', '03.10.2022'], ['Revizyon No', '1']].forEach(([k, v], i) => { put(38, 2 + i, k); box(38, 2 + i, 40, 2 + i); put(41, 2 + i, v); box(41, 2 + i, 42, 2 + i); });
    put(2, 7, 'Sıra No'); box(2, 7, 2, 8); put(3, 7, 'ADI SOYADI'); box(3, 7, 6, 8); put(7, 7, 'Unvan'); box(7, 7, 8, 8);
    const DS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
    for (let d = 1; d <= 31; d++) { put(8 + d, 7, d <= DIM ? DS[new Date(Y, M - 1, d).getDay()] : ''); if (d <= DIM) put(8 + d, 8, d); }
    put(40, 7, 'Toplam Çalışılan Saat'); box(40, 7, 40, 8); put(41, 7, 'Aylık Çalışılması Gereken'); box(41, 7, 41, 8); put(42, 7, 'Fazla Çalışılan Süre'); box(42, 7, 42, 8);
    let r = 9;
    exp.forEach((e, i) => {
      put(2, r, i + 1); box(2, r, 2, r + 1);
      put(3, r, e.name); box(3, r, 6, r + 1);
      put(7, r, STAFF[i][1]); box(7, r, 8, r + 1);
      let worked = 0;
      for (let d = 1; d <= 31; d++) { const x = e.cells[d]; put(8 + d, r, d <= DIM && x ? x[1] : ''); box(8 + d, r, 8 + d, r + 1); if (x && d <= DIM) worked += x[0] === '08-16' ? 8 : x[4]; }
      put(40, r, worked); box(40, r, 40, r + 1); put(41, r, 160); box(41, r, 41, r + 1); put(42, r, Math.max(0, worked - 160)); box(42, r, 42, r + 1);
      r += 2;
    });
    put(2, r, '* Listede belirtilen kare kutucuklara 08-16:30, 16-08 veya 24-08 vb. şeklinde vardiyalar yazılacaktır. Hafta içi gündüz mesaisinde çalışanlar için 30 dk. ihtiyaç ve dinlenme molası vardır.\nYİ:Yıllık İzin  R:Rapor  EV:Evlilik İzni  Ö:Ölüm İzni  SÜ:Süt İzni  RT:Resmi Tatil'); box(2, r, 42, r);
    r++;
    put(4, r, 'BİRİM SORUMLUSU'); put(32, r, 'SAĞLIK BAKIM HİZMETLERİ MÜDÜRÜ'); box(32, r, 39, r);
    const buf = new Uint8Array(await wb.xlsx.writeBuffer());
    let bin = ''; buf.forEach((x) => { bin += String.fromCharCode(x); });
    return btoa(bin);
  }, { exp, Y, M, DIM, AY: AYLAR[M - 1], STAFF });
  const file = path.join(OUT, `nobetmatik-${ym}.xlsx`);
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  step(`NöbetMatik “dupcii'ye aktar” düzeninde (KY.LS.20) ${exp.length} kişilik ${AYLAR[M - 1]} ${Y} listesi hazırlandı`);

  // ---- 2) Yeni listeye yükle ----
  const rid = (await A.evaluate(() => api('rosters.save', { name: 'NöbetMatik deneme' }))).id;
  await A.goto(BASE + '#/nobet/' + rid);
  await A.locator('#rsInfo').waitFor();
  await A.setInputFiles('.rs-actions input[data-change=rs-file]', file);
  await A.locator('.modal:has(.ntf-box) [data-ok]').click();
  let mo = null;
  for (let i = 0; i < 40 && !mo; i++) {
    const r = (await A.evaluate(() => api('rosters.list'))).rosters.find((x) => x.id === rid);
    const m = r && (r.months || []).find((x) => x.ym === ym);
    if (m && m.parsed && m.count > 0) mo = m; else await A.waitForTimeout(500);
  }
  if (!mo) { await A.screenshot({ path: path.join(OUT, 'FAIL-nobetmatik.png') }); throw new Error(`${ym} ayı dosyadan okunmadı (ay / yıl başlıktaki “01.${String(M).padStart(2, '0')}.${Y}” tarihinden bulunmalı)`); }
  const nExp = exp.reduce((a, e) => a + Object.keys(e.cells).length, 0);
  if (mo.count !== nExp) fail(`okunan kayıt ${mo.count} (beklenen ${nExp})`);
  await A.screenshot({ path: path.join(OUT, 'nobetmatik-liste.png') });
  step(`listeye yüklendi: ay başlıktaki tarihten bulundu (${AYLAR[M - 1]} ${Y}), ${mo.count}/${nExp} kayıt okundu`);

  // ---- 3) Her gün: kod, tür ve saat ----
  const got = await A.evaluate(async ({ ym, DIM }) => {
    const out = {};
    for (let d = 1; d <= DIM; d++) {
      const r = await api('shifts.day', { date: `${ym}-${String(d).padStart(2, '0')}` });
      (r.groups || []).forEach((g) => g.people.filter((p) => p.roster === 'NöbetMatik deneme').forEach((p) => {
        const k = classifyCode(g.code, shiftDict());
        (out[p.name] = out[p.name] || {})[d] = { code: g.code, kind: g.kind, start: g.start, end: g.end, hours: k ? k.hours : null };
      }));
    }
    return out;
  }, { ym, DIM });
  let ok = 0, tot = 0;
  const bad = [];
  exp.forEach((e) => {
    const g = got[e.name] || {};
    for (let d = 1; d <= DIM; d++) {
      const w = e.cells[d], x = g[d];
      if (!w) { if (x) bad.push(`${e.name} ${d}: boş olmalı, “${x.code}” okundu`); continue; }
      tot++;
      if (!x) { bad.push(`${e.name} ${d}: “${w[1]}” okunmadı`); continue; }
      if (x.code !== w[2] || x.kind !== w[3] || +x.hours !== w[4]) { bad.push(`${e.name} ${d}: “${w[1]}” → ${x.code} / ${x.kind} / ${x.hours} sa (beklenen ${w[2]} / ${w[3]} / ${w[4]} sa)`); continue; }
      ok++;
    }
  });
  if (bad.length) fail(`${bad.length} hücre yanlış: ` + bad.slice(0, 8).join(' · '));
  const t1630 = Object.values(got).flatMap((g) => Object.values(g)).find((x) => x.code === '8 16:30');
  if (!t1630 || t1630.start !== '08:00' || t1630.end !== '16:30') fail('08:00-16:30 saatleri yanlış kaydedildi: ' + JSON.stringify(t1630));
  step(`${ok}/${tot} hücre doğru: 08:00-16:30 = 8 sa (bitiş 16:30), 16:00-08:00, 24:00-08:00, 08:00-12/13/15 (süt izni vardiyaları) ve Y.İ, R, EV, Ö, SÜ izin olarak`);

  // ---- 4) Birim kendi kod sözlüğünü tanımlamışsa da izin kodları tanınır ----
  const cust = await A.evaluate(() => {
    const d = [{ code: 'G', label: 'Gündüz', start: '08:00', end: '16:00', hours: 8, kind: 'shift' }];
    return ['EV', 'Ö', 'SÜ', 'Y.İ', 'R', 'XYZ'].map((t) => { const k = classifyCode(t, d); return `${t}:${k.code}/${k.kind}`; }).join(' ');
  });
  if (cust !== 'EV:EV.İ/leave Ö:Ö/leave SÜ:SÜ/leave Y.İ:Yİ/leave R:Rp/leave XYZ:XYZ/shift') fail('özel sözlükte izin kodları: ' + cust);
  step('birimin kendi kod sözlüğü olsa da standart izin kodları (KY.LS.20) tanınıyor; bilinmeyen kod yine “bilinmeyen” kalıyor');
  await A.evaluate((id) => api('rosters.delete', { id }), rid).catch(() => {});

  // ---- 5) Doğrudan gönderim (4.66.9): NöbetMatik sunucusu dosyayı anahtarla bu listeye POST eder ----
  const stamp = Date.now() % 100000;
  const mail = `nmx-${stamp}@test.com`;
  const uid = (await A.evaluate((d) => api('admin.user.save', d), { name: `Bağlı Kişi ${stamp}`, email: mail, role: 'member', status: 'active', password: 'GeciciSifre123' })).id;
  const rid2 = (await A.evaluate(() => api('rosters.save', { name: 'NöbetMatik bağlı' }))).id;
  await A.goto(BASE + '#/nobet/' + rid2);
  await A.waitForFunction((id) => RS.active === id && document.querySelector('#rsInfo'), rid2); // önceki (silinen) listenin sayfası değil
  await A.click('[data-act=rs-menu]');
  await A.click('.menu [data-mi=nmx]');
  await A.locator('[data-nmx-new]').click();
  await A.locator('#nmxTok').waitFor();
  const url = await A.inputValue('#nmxUrl'), tok = await A.inputValue('#nmxTok');
  if (!/api\.php\?action=nmx\.push/.test(url) || !/^nmx_[0-9a-f]{40}$/.test(tok)) fail('bağlantı adresi / anahtar biçimi: ' + url + ' ' + tok.slice(0, 6));
  await A.screenshot({ path: path.join(OUT, 'nobetmatik-baglanti.png') });
  const target = new URL('api.php' + new URL(url).search, BASE).href;
  const people = exp.map((e, i) => ({ name: e.name, title: STAFF[i][1], ...(i === 1 ? { email: mail } : {}) }));
  const send = async ({ token = tok, period = ym, buf = fs.readFileSync(file), name = path.basename(file) } = {}) => {
    const fd = new FormData();
    fd.append('file', new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name);
    fd.append('period', period); fd.append('service', 'A Servisi'); fd.append('people', JSON.stringify(people)); fd.append('source', 'nobetmatik');
    const r = await fetch(target, { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: fd, redirect: 'manual' });
    let j = null; try { j = await r.json(); } catch (e) { /* */ }
    return { status: r.status, j };
  };
  const badTok = await send({ token: 'nmx_' + '0'.repeat(40) });
  if (badTok.status !== 401 || !badTok.j || !badTok.j.error) fail("yanlış anahtar 401 dönmedi: " + JSON.stringify(badTok));
  const other = new Date(Y, M, 1); const wrongYm = `${other.getFullYear()}-${String(other.getMonth() + 1).padStart(2, '0')}`;
  const wr = await send({ period: wrongYm });
  if (wr.status !== 422 || !/tutmuyor/.test((wr.j || {}).error || '')) fail('dosyadaki ay ile dönem farkı reddedilmedi: ' + JSON.stringify(wr));
  const nx = await send({ buf: Buffer.from('bu bir excel değil') });
  if (nx.status !== 400) fail('Excel olmayan dosya reddedilmedi: ' + JSON.stringify(nx));
  step(`güvenlik: yanlış anahtar 401, dosyadaki ayla tutmayan dönem 422 (“${(wr.j || {}).error}”), Excel olmayan dosya 400`);
  const ok1 = await send();
  if (ok1.status !== 200 || !ok1.j || !/aktarıldı/.test(ok1.j.message || '')) fail('gönderim kabul edilmedi: ' + JSON.stringify(ok1));
  const ro2 = (await A.evaluate(() => api('rosters.list'))).rosters.find((x) => x.id === rid2);
  const m2 = (ro2.months || []).find((x) => x.ym === ym);
  if (!m2 || !m2.parsed || m2.count !== nExp) fail('gönderilen liste ay olarak işlenmedi: ' + JSON.stringify(m2));
  const g2 = await A.evaluate(async ({ ym, DIM }) => {
    const out = {}; let uidOf = {};
    for (let d = 1; d <= DIM; d++) {
      const r = await api('shifts.day', { date: `${ym}-${String(d).padStart(2, '0')}` });
      (r.groups || []).forEach((g) => g.people.filter((p) => p.roster === 'NöbetMatik bağlı').forEach((p) => { (out[p.name] = out[p.name] || {})[d] = g.code; if (p.user_id) uidOf[p.name] = p.user_id; }));
    }
    return { out, uidOf };
  }, { ym, DIM });
  let same = 0;
  exp.forEach((e) => { for (let d = 1; d <= DIM; d++) if (e.cells[d] && (g2.out[e.name] || {})[d] === e.cells[d][2]) same++; });
  if (same !== nExp) fail(`sunucuda okunan ${same}/${nExp} hücre elle yüklemeyle aynı`);
  if (g2.uidOf[exp[1].name] !== uid) fail('e-postası gönderilen kişi hesabına bağlanmadı: ' + JSON.stringify(g2.uidOf));
  step(`gönderim kabul edildi (“${ok1.j.message}”); sunucuda okunan ${same}/${nExp} hücre elle yüklemeyle aynı; e-postası gelen kişi hesabına bağlandı`);
  const ok2 = await send();
  if (ok2.status !== 200 || !/değişiklik yok/.test((ok2.j || {}).message || '')) fail('aynı dosya ikinci kez: ' + JSON.stringify(ok2));
  const vers = await A.evaluate(({ id, ym }) => api('rosters.versions', { id, ym }), { id: rid2, ym });
  if (vers.versions.length !== 1) fail('aynı dosya yeni sürüm oluşturdu: ' + vers.versions.length);
  // Pencerede son gönderim
  await A.reload(); await A.locator('#rsInfo').waitFor();
  await A.click('[data-act=rs-menu]'); await A.click('.menu [data-mi=nmx]');
  await A.locator('[data-nmx-last]').waitFor();
  const last = await A.locator('[data-nmx-last]').innerText();
  if (!/A Servisi/.test(last) || !/değişiklik yok|aktarıldı/.test(last)) fail('son gönderim bilgisi: ' + last);
  if (await A.locator('#nmxTok').count()) fail('anahtar ikinci açılışta yeniden gösterildi');
  // Anahtarı yenile: eski anahtar geçersiz
  A.once('dialog', (dlg) => dlg.accept());
  await A.click('[data-nmx-new]');
  await A.locator('.modal [data-ok]').last().click().catch(() => {});
  await A.locator('#nmxTok').waitFor();
  const old = await send();
  if (old.status !== 401) fail('yenilenen anahtardan sonra eski anahtar çalıştı: ' + old.status);
  await A.screenshot({ path: path.join(OUT, 'nobetmatik-son.png') });
  step('aynı dosya tekrar gelince “değişiklik yok”, yeni sürüm yok; pencerede son gönderim görünüyor; anahtar bir kez gösteriliyor, yenilenince eskisi geçersiz');

  // ---- 6) Geri yön (4.66.10): dupcii'de kabul edilen devir / değişim ve iptali NöbetMatik'e bildirilir ----
  // Sahte NöbetMatik alıcısı (yerel); dupcii yerelde çalıştığı için yerel adrese izin verir (gerçek sitede yalnız https / dış ağ)
  const got6 = [];
  const KEY6 = 'nm-geri-anahtar-' + stamp + '-abcdef';
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => {
      const auth = req.headers.authorization || '';
      if (auth !== 'Bearer ' + KEY6) { res.writeHead(401, { 'Content-Type': 'application/json' }); res.end('{"error":"anahtar"}'); return; }
      let j = null; try { j = JSON.parse(b); } catch (e) { /* */ }
      got6.push(j); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ message: 'NöbetMatik aldı: ' + (j && j.action) }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const backUrl = `http://127.0.0.1:${srv.address().port}/api.php?action=ext_swap`;
  if (!(await A.locator('[data-nmx-backbox]').count())) { await A.reload(); await A.locator('#rsInfo').waitFor(); await A.click('[data-act=rs-menu]'); await A.click('.menu [data-mi=nmx]'); }
  await A.locator('[data-nmx-backbox] summary').click();
  await A.fill('#nmxBkUrl', 'http://10.0.0.5/ext_swap'); await A.fill('#nmxBkKey', KEY6);
  await A.click('[data-nmx-bksave]');
  await A.getByText('https:// ile başlamalı').first().waitFor({ timeout: 5000 }).catch(() => fail('iç ağ / http adresi reddedilmedi'));
  await A.fill('#nmxBkUrl', backUrl); await A.fill('#nmxBkKey', KEY6);
  await A.click('[data-nmx-bksave]');
  await A.locator('[data-nmx-bktest]').waitFor({ timeout: 8000 });
  await A.click('[data-nmx-bktest]');
  await A.getByText('deneme bildirimini aldı').first().waitFor({ timeout: 8000 }).catch(() => fail('deneme bildirimi gitmedi'));
  if (!got6.some((x) => x && x.action === 'ping')) fail('alıcıya “ping” gelmedi');
  // Kabul edilmiş devir (sunucu tarafında doğrudan; kuralları e2e-market / e2e-ekstra denetliyor)
  const fd = `${ym}-05`;
  const sid = SITE ? String(execFileSync('php', ['-r', `chdir($argv[1]); require 'inc/bootstrap.php';
    $rid = (int)val("SELECT id FROM rosters WHERE name = 'NöbetMatik bağlı' ORDER BY id DESC LIMIT 1");
    if (!$rid) { echo 'ERR'; exit; }
    q("INSERT INTO swap_requests (roster_id, kind, from_user, from_name, from_date, from_code, to_user, to_name, to_date, to_code, status, note, created_at, decided_at) VALUES (?, 'give', ?, ?, ?, '8 16:30', ?, ?, NULL, NULL, 'accepted', NULL, ?, ?)",
      [$rid, (int)$argv[2], $argv[3], $argv[4], (int)$argv[2], $argv[5], now(), now()]);
    echo insert_id();`, SITE, String(uid), exp[0].name, fd, exp[1].name])).trim() : '';
  if (!/^\d+$/.test(sid)) fail('deneme değişimi eklenemedi (komut satırı birimi farklı olabilir): ' + sid);
  else {
    await A.evaluate(() => api('swap.list')); // değişimle ilgili bir istek: yanıttan sonra gönderilir
    for (let i = 0; i < 20 && !got6.some((x) => x && x.action === 'accepted'); i++) await A.waitForTimeout(300);
    const acc = got6.find((x) => x && x.action === 'accepted');
    if (!acc) fail('kabul edilen devir NöbetMatik’e bildirilmedi');
    else {
      if (acc.kind !== 'give' || acc.period !== ym || acc.fromDay !== 5 || acc.toDay !== null || acc.part !== 'all' || acc.from.name !== exp[0].name || acc.to.name !== exp[1].name || !/^dupcii-.*\d+$/.test(acc.externalId)) fail('bildirim biçimi: ' + JSON.stringify(acc));
      if (!acc.to.email || acc.to.email !== mail) fail('kişi eşleşmesi açıkken e-posta gitmedi: ' + JSON.stringify(acc.to));
    }
    await A.evaluate(() => api('swap.list')); await A.waitForTimeout(600);
    if (got6.filter((x) => x && x.action === 'accepted').length !== 1) fail('aynı değişim iki kez bildirildi');
    execFileSync('php', ['-r', `chdir($argv[1]); require 'inc/bootstrap.php'; q("UPDATE swap_requests SET status = 'cancelled', decided_at = ? WHERE id = ?", [now(), (int)$argv[2]]);`, SITE, sid]);
    await A.evaluate(() => api('swap.list'));
    for (let i = 0; i < 20 && !got6.some((x) => x && x.action === 'cancelled'); i++) await A.waitForTimeout(300);
    const can = got6.find((x) => x && x.action === 'cancelled');
    if (!can || can.externalId !== (acc || {}).externalId) fail('iptal NöbetMatik’e bildirilmedi: ' + JSON.stringify(can));
    await A.reload(); await A.locator('#rsInfo').waitFor(); await A.click('[data-act=rs-menu]'); await A.click('.menu [data-mi=nmx]');
    await A.locator('[data-nmx-backlast]').waitFor({ timeout: 8000 }).catch(() => {});
    const bl = await A.locator('[data-nmx-backlast]').innerText().catch(() => '');
    if (!/İptal/.test(bl)) fail('pencerede son geri bildirim görünmüyor: ' + bl);
    // Onaylanan nöbet isteği (4.66.11): “Boşluk” → type off; onay geri alınınca request_cancelled; not gönderilmez
    const rqd = `${ym}-10`;
    const rqid = String(execFileSync('php', ['-r', `chdir($argv[1]); require 'inc/bootstrap.php';
      $rid = (int)val("SELECT id FROM rosters WHERE name = 'NöbetMatik bağlı' ORDER BY id DESC LIMIT 1");
      q("INSERT INTO req_periods (ym, roster_id, deadline, status, created_at) VALUES (?, ?, NULL, 'open', ?)", [substr($argv[3], 0, 7), $rid, now()]);
      $pid = insert_id();
      q("INSERT INTO shift_requests (period_id, user_id, name, roster_id, date, kind, note, status, decided_at, created_at) VALUES (?, ?, ?, NULL, ?, 'bosluk', 'özel gerekçe', 'approved', ?, ?)", [$pid, (int)$argv[2], $argv[4], $argv[3], now(), now()]);
      echo insert_id();`, SITE, String(uid), rqd, exp[1].name])).trim();
    await A.evaluate(() => api('req.periods').catch(() => null));
    for (let i = 0; i < 20 && !got6.some((x) => x && x.action === 'request'); i++) await A.waitForTimeout(300);
    const rq = got6.find((x) => x && x.action === 'request');
    if (!rq) fail('onaylanan istek NöbetMatik’e bildirilmedi');
    else if (rq.type !== 'off' || rq.date !== rqd || rq.day !== 10 || rq.period !== ym || (rq.person || {}).name !== exp[1].name || !/r\d+$/.test(rq.externalId) || JSON.stringify(rq).includes('özel gerekçe')) fail('istek bildirimi biçimi: ' + JSON.stringify(rq));
    execFileSync('php', ['-r', `chdir($argv[1]); require 'inc/bootstrap.php'; q("UPDATE shift_requests SET status = 'rejected', decided_at = ? WHERE id = ?", [now(), (int)$argv[2]]);`, SITE, rqid]);
    await A.evaluate(() => api('req.periods').catch(() => null));
    for (let i = 0; i < 20 && !got6.some((x) => x && x.action === 'request_cancelled'); i++) await A.waitForTimeout(300);
    const rqc = got6.find((x) => x && x.action === 'request_cancelled');
    if (!rqc || rqc.externalId !== (rq || {}).externalId) fail('onayı geri alınan istek NöbetMatik’e bildirilmedi: ' + JSON.stringify(rqc));
    if (!errors.length) step(`onaylanan nöbet isteği gitti (${rq.type}, ${rq.date}, ${rq.person.name}; gerekçe gönderilmedi), onay geri alınınca “request_cancelled” gitti`);
    // 4.66.13 gerilemesi: daha önce gönderilmiş çok sayıda (>200) kabul edilmiş değişim varken yenisi de gitmeli
    // (eski sorgu en eski 200 kaydı getirip yenileri hiç görmüyordu)
    const nid = String(execFileSync('php', ['-r', `chdir($argv[1]); require 'inc/bootstrap.php';
      $rid = (int)val("SELECT id FROM rosters WHERE name = 'NöbetMatik bağlı' ORDER BY id DESC LIMIT 1");
      $sent = json_decode((string)setting('nmx_sent', ''), true) ?: [];
      for ($i = 0; $i < 260; $i++) {
        q("INSERT INTO swap_requests (roster_id, kind, from_user, from_name, from_date, from_code, to_user, to_name, to_date, to_code, status, note, created_at, decided_at) VALUES (?, 'give', 0, ?, ?, '8 16:30', NULL, ?, NULL, NULL, 'accepted', NULL, ?, ?)",
          [$rid, $argv[3], $argv[2], $argv[4], now(), now()]);
        $sent[(string)insert_id()] = ['a' => 'accepted', 't' => time()];
      }
      set_setting('nmx_sent', json_encode((object)$sent));
      q("INSERT INTO swap_requests (roster_id, kind, from_user, from_name, from_date, from_code, to_user, to_name, to_date, to_code, status, note, created_at, decided_at) VALUES (?, 'give', 0, ?, ?, '8 16:30', NULL, ?, NULL, NULL, 'accepted', NULL, ?, ?)",
        [$rid, $argv[3], $argv[2], $argv[4], now(), now()]);
      echo insert_id();`, SITE, `${ym}-06`, exp[0].name, exp[1].name])).trim();
    await A.evaluate(() => api('swap.list'));
    const want = new RegExp('-' + nid + '$');
    for (let i = 0; i < 20 && !got6.some((x) => x && x.action === 'accepted' && want.test(x.externalId)); i++) await A.waitForTimeout(300);
    if (!got6.some((x) => x && x.action === 'accepted' && want.test(x.externalId))) fail('260 gönderilmiş değişimden sonra yenisi NöbetMatik’e gitmedi');
    else step('260 gönderilmiş değişim varken yeni kabul edilen değişim de gitti (giden kutusu eski kayıtlarda takılmıyor)');
    await A.screenshot({ path: path.join(OUT, 'nobetmatik-geri.png') });
    if (!errors.length) step(`geri yön: kabul edilen devir NöbetMatik’e gitti (${acc.kind}, ${acc.period} gün ${acc.fromDay}, ${acc.from.name} → ${acc.to.name}, e-posta ile), bir kez; iptali de gitti; iç ağ / http adresi reddedildi; “Deneme gönder” çalıştı`);
  }
  srv.close();

  // ---- 7) Google E-Tablolar'a bağlı liste (5.12.3): bağlantı kurulur; gönderilen ay NöbetMatik'ten, diğer aylar tablodan ----
  {
    const J = new Date(Y, M - 2, 1), jy = J.getFullYear(), jm = J.getMonth() + 1, ymJ = `${jy}-${String(jm).padStart(2, '0')}`; // NöbetMatik ayından önceki ay
    const SH = '1Nmx' + 'T'.repeat(30) + stamp, KT = `Tablo Kişi${TAG}`.toLocaleUpperCase('tr-TR');
    const src = (await A.evaluate((d) => api('gsync.source.save', d), { sheet: SH, name: 'NM tablo ' + stamp, purpose: 'nobet' }));
    const srcId = src.id || src.gs.sources.find((x) => x.name === 'NM tablo ' + stamp).id, token = (await A.evaluate(() => api('gsync.get'))).gs.token;
    const sheet = async (v) => Buffer.from(await A.evaluate(async ({ v, tabs, KT }) => {
      await loadVendor('exceljs');
      const wb = new ExcelJS.Workbook();
      tabs.forEach(([nm, y, m]) => {
        const ws = wb.addWorksheet(nm + ' 7.BASAMAK'); const n = new Date(y, m, 0).getDate();
        ws.getCell(5, 4).value = 'AYLIK NÖBET ÜCRET ÇİZELGESİ'; ws.getCell(7, 20).value = 'AİT OLDUĞU DÖNEM'; ws.getCell(7, 26).value = y; ws.getCell(7, 27).value = m;
        ws.getCell(9, 2).value = 'PERSONEL LİSTESİ'; ws.getCell(9, 3).value = 'ÜNVANI';
        for (let d = 1; d <= n; d++) { ws.getCell(9, 3 + d).value = d; ws.getCell(10, 3 + d).value = ['Paz.', 'Pzt.', 'Sal.', 'Çar.', 'Per.', 'Cum.', 'Cmt.'][new Date(y, m - 1, d).getDay()]; }
        [KT, KT.replace('TABLO', 'İKİNCİ')].forEach((k, i) => { ws.getCell(11 + i, 1).value = i + 1; ws.getCell(11 + i, 2).value = k; ws.getCell(11 + i, 3).value = 'HEMŞİRE'; [3, 6 + i, 9, 14, 10 + (v % 3) * 5].forEach((d) => { ws.getCell(11 + i, 3 + d).value = '8 8'; }); });
        ws.getCell(20, 1).value = 'sürüm ' + v;
      });
      const buf = await wb.xlsx.writeBuffer(); let bin = ''; new Uint8Array(buf).forEach((x) => { bin += String.fromCharCode(x); }); return btoa(bin);
    }, { v, tabs: [[AYLAR[jm - 1].toLocaleUpperCase('tr-TR'), jy, jm], [AYLAR[M - 1].toLocaleUpperCase('tr-TR'), Y, M]], KT }), 'base64');
    const gpush = async (v) => {
      const r = await fetch(BASE + 'api.php?action=gsync.push', { method: 'POST', headers: { 'X-Sync-Token': token, 'X-Sheet': SH, 'Content-Type': 'application/octet-stream', 'X-Title': 'NM' }, body: await sheet(v) });
      const j = await r.json().catch(() => null);
      if (r.status !== 200 || !j || !j.changed) fail(`tablo gönderimi ${v}: ` + r.status + ' ' + JSON.stringify(j));
    };
    const LN = 'E-Tablolar + NöbetMatik ' + stamp;
    // Ayın kayıtları: tablo kişisinin günleri, NöbetMatik kişilerinin hücre sayısı
    const read = (y) => A.evaluate(async ({ y, KT, LN }) => {
      const [a, b] = y.split('-').map(Number); const o = { t: [], nm: 0 };
      for (let d = 1; d <= new Date(a, b, 0).getDate(); d++) {
        const r = await api('shifts.day', { date: `${y}-${String(d).padStart(2, '0')}` });
        (r.groups || []).forEach((g) => g.people.filter((p) => p.roster === LN).forEach((p) => { if (p.name.toLocaleUpperCase('tr') === KT) o.t.push(d); else if (/^DENEME/i.test(p.name)) o.nm++; }));
      }
      return o;
    }, { y, KT, LN });
    const get = async () => (await A.evaluate(() => api('rosters.list'))).rosters.find((x) => x.name === LN);
    await gpush(0);
    await A.evaluate((d) => api('gsync.create', d), { name: LN, kind: '7basamak', source_id: srcId });
    let L = await get();
    if (!L || !L.linked || (L.tab_months || []).length !== 2) fail('tabloya bağlı liste kurulamadı: ' + JSON.stringify(L));
    const b0 = await read(ym); if (!b0.t.length || b0.nm) fail('başta tablo ayı okunmadı: ' + JSON.stringify(b0));
    await A.goto(BASE + '#/nobet/' + L.id); await A.reload();
    await A.waitForFunction((id) => RS.active === id && document.querySelector('#rsInfo [data-act=rs-menu]'), L.id);
    await A.click('[data-act=rs-menu]');
    if (!(await A.locator('.menu [data-mi=nmx]').count())) fail('E-Tablolar’a bağlı listede “NöbetMatik bağlantısı” yok');
    await A.click('.menu [data-mi=nmx]');
    await A.locator('[data-nmx-gs]').waitFor();
    await A.click('[data-nmx-new]'); await A.locator('#nmxTok').waitFor();
    const tk = await A.inputValue('#nmxTok');
    await A.screenshot({ path: path.join(OUT, 'nobetmatik-etablo-pencere.png') });
    const s1 = await send({ token: tk });
    if (s1.status !== 200 || !s1.j.changed || !/E-Tablolar/.test(s1.j.message)) fail('bağlı listeye gönderim: ' + JSON.stringify(s1));
    let n = await read(ym), j = await read(ymJ);
    if (n.t.length || n.nm !== nExp || !j.t.length || j.nm) fail('gönderimden sonra aylar karıştı: ' + JSON.stringify([n, nExp, j]));
    // Tablo değişir: önceki ay güncellenir, NöbetMatik ayı aynı kalır (15'ten çok sürümde dosyası da silinmez)
    const j0 = j.t.join();
    for (let v = 1; v <= 17; v++) await gpush(v);
    n = await read(ym); j = await read(ymJ); L = await get();
    if (n.t.length || n.nm !== nExp) fail('tablo eşitlemesi NöbetMatik ayını ezdi: ' + JSON.stringify(n));
    if (j.t.join() === j0 || !j.t.length) fail('tablo ayı güncellenmedi: ' + j0 + ' / ' + j.t.join());
    if ((L.nmx_months || []).length !== 1 || L.nmx_months[0].ym !== ym || L.nmx_months[0].count !== nExp || L.file.id === L.nmx_months[0].file.id || !/NöbetMatik/.test(L.sync_status)) fail('liste bilgisi: ' + JSON.stringify([L.nmx_months, L.file, L.sync_status]));
    if (L.tabs.length !== 1) fail('NöbetMatik ayının tablo sekmesi hâlâ gösteriliyor: ' + L.tabs.join());
    await A.evaluate((id) => api('gsync.source.tabs', { id, tabs: [] }), srcId); // eski tablo sürümlerini siler
    L = await get(); n = await read(ym);
    if ((L.nmx_months || []).length !== 1 || n.nm !== nExp) fail('sekme ayarı NöbetMatik dosyasını sildi');
    if ((await fetch(BASE + L.nmx_months[0].file.url)).status === 500) fail('NöbetMatik dosyası açılmıyor');
    step(`E-Tablolar’a bağlı liste: bağlantı kuruldu, ${ym} NöbetMatik’ten geldi; 17 tablo güncellemesinden sonra da korundu, ${ymJ} tablodan güncellendi`);
    // Ekran: aylar arasında geçiş, geri dönüş
    await A.reload(); await A.locator(`#rsInfo [data-act=rs-mo][data-ym="${ym}"]`).waitFor();
    await A.click(`#rsInfo [data-act=rs-mo][data-ym="${ym}"]`);
    await A.locator('[data-nmx-note]').waitFor();
    await A.locator('.rs-view:not(.hidden)', { hasText: exp[0].name }).waitFor({ timeout: 15000 }).catch(() => fail('NöbetMatik dosyası görüntülenmedi'));
    await A.waitForTimeout(500);
    await A.screenshot({ path: path.join(OUT, 'nobetmatik-etablo-ay.png') });
    await A.click('#rsInfo [data-act=rs-mo][data-ym=gs]');
    await A.locator('.rs-view:not(.hidden)', { hasText: KT }).waitFor({ timeout: 15000 }).catch(() => fail('tablo ayı görüntülenmedi'));
    await A.screenshot({ path: path.join(OUT, 'nobetmatik-etablo-tablo.png') });
    await A.click(`#rsInfo [data-act=rs-mo][data-ym="${ym}"]`);
    await A.click('[data-act=rs-nmx-back]');
    await A.locator('.modal [data-ok]').last().click();
    await A.getByText('yeniden E-Tablolar’dan geliyor').first().waitFor({ timeout: 15000 }).catch(() => fail('ay tabloya geri verilmedi'));
    n = await read(ym); L = await get();
    if (!n.t.length || n.nm || (L.nmx_months || []).length || L.tabs.length !== 2) fail('geri dönüşten sonra: ' + JSON.stringify([n, L.nmx_months, L.tabs]));
    step('listede NöbetMatik ayı ile tablo arasında geçildi; “Bu ayı E-Tablolar’dan al” ile ay tabloya döndü');
    // Yeniden gönderim, ardından tablodan ayrılma: iki ay da kalır
    const s2 = await send({ token: tk });
    if (s2.status !== 200 || !s2.j.changed) fail('geri dönüşten sonra yeniden gönderim: ' + JSON.stringify(s2));
    await A.evaluate((id) => api('gsync.bind', { roster_id: id, unlink: true }), L.id);
    L = await get(); n = await read(ym); j = await read(ymJ);
    if (L.linked || (L.months || []).map((x) => x.ym).sort().join() !== [ymJ, ym].join() || n.nm !== nExp || !j.t.length) fail('tablodan ayrılınca aylar kayboldu: ' + JSON.stringify([L.months, n, j]));
    step('yeniden gönderim alındı; liste E-Tablolar’dan ayrılınca iki ay da listede kaldı');
    await A.evaluate((id) => api('rosters.delete', { id }), L.id);
    await A.evaluate((id) => api('gsync.source.delete', { id }), srcId);
  }
  await A.evaluate((id) => api('rosters.delete', { id }), rid2).catch(() => {});
  await A.evaluate((id) => api('admin.user.delete', { id }), uid).catch(() => {});
} catch (e) {
  fail('beklenmeyen hata: ' + (e && e.message || e));
  if (A) await A.screenshot({ path: path.join(OUT, 'FAIL-nobetmatik.png') }).catch(() => {});
}
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('TAMAM: NöbetMatik aktarım testleri geçti');
