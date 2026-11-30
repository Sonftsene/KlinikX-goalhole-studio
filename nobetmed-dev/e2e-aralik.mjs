// Otomatik çizelgede nöbet aralıklarının dengesi (4.60.0) — uydurma kişilerle.
// e2e.mjs SONRASI aynı sitede çalışır (hiçbir şey kaydetmez; yalnız dağıtım önerisini ölçer):
//   node e2e-aralik.mjs http://localhost:8240/ <çıktı klasörü> <site klasörü>
// Kişinin nöbetleri ay boyunca eşit aralıkla gelmeli: gün aşırı + ardından uzun boşluk gibi dağılım olmamalı.
// Saat eşitliği, gün gün kapsama ve istekler (boşluk günleri) korunmalı.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8240/';
const errors = [];
const step = (s) => console.log('✓', s);
const fail = (s) => { errors.push(s); console.log('✗', s); };
const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] });
try {
  const c = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await p.goto(BASE);
  await p.fill('[data-form=login] [name=email]', 'ayse@test.com');
  await p.fill('[data-form=login] [name=password]', 'Sifre1234');
  await p.click('[data-form=login] button[type=submit]');
  await p.waitForFunction(() => typeof S !== 'undefined' && S.me);
  const call = (a, d) => p.evaluate(([x, y]) => api(x, y), [a, d]);
  const ro = (await p.evaluate(() => S.rosters)).find((r) => r.kind !== 'tablo' && !r.linked);
  const now = new Date();
  const nx = new Date(now.getFullYear(), now.getMonth() + 3, 1);
  const ym = `${nx.getFullYear()}-${String(nx.getMonth() + 1).padStart(2, '0')}`;
  const nDays = new Date(nx.getFullYear(), nx.getMonth() + 1, 0).getDate();
  const d = (n) => `${ym}-${String(n).padStart(2, '0')}`;
  await p.goto(BASE + `#/cizelge/${ro.id}/${ym}`);
  await p.locator('#plGrid').waitFor();
  const code = await p.evaluate(() => {
    const sh = (h, st) => (PL2.codes.find((x) => x.kind === 'shift' && +x.hours === h && (!st || x.start === st)) || {}).code;
    return { c24: sh(24), c8: sh(8, '08:00'), c16: sh(16, '16:00') };
  });
  if (!code.c24 || !code.c8 || !code.c16) throw new Error('kodlar bulunamadı: ' + JSON.stringify(code));
  const H = { [code.c24]: 24, [code.c8]: 8, [code.c16]: 16 };
  const CV = { [code.c24]: [1, 1], [code.c8]: [1, 0], [code.c16]: [0, 1] };
  const diff = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);

  // Ölçüm: her kişinin ardışık nöbetleri arasındaki gün farkı (2 = gün aşırı)
  const measure = (ppl, cells, skip = {}) => {
    const rows = [];
    for (const x of ppl) {
      const ds = Object.keys(cells[x.name] || {}).filter((k) => H[cells[x.name][k]]).sort();
      const gaps = ds.slice(1).map((k, i) => diff(ds[i], k));
      const hours = ds.reduce((a, k) => a + H[cells[x.name][k]], 0);
      rows.push({ name: x.name, n: ds.length, hours, gaps, tight: gaps.filter((g) => g <= 2).length, min: Math.min(...gaps), max: Math.max(...gaps), skip: skip[x.name] || 0 });
    }
    return rows;
  };
  const coverOk = (ppl, cells, need, hol) => {
    const bad = [];
    for (let k = 1; k <= nDays; k++) {
      const dd = d(k);
      const w = new Date(dd + 'T12:00:00').getDay();
      const we = w === 0 || w === 6 || hol[dd] !== undefined;
      const nq = need[we ? 'weekend' : 'weekday'];
      const cv = ppl.map((x) => CV[(cells[x.name] || {})[dd]] || [0, 0]).reduce((a, v) => [a[0] + v[0], a[1] + v[1]], [0, 0]);
      if (cv[0] < nq.day || cv[1] < nq.night) bad.push(dd);
    }
    return bad;
  };
  const hol = await p.evaluate(() => PL2.hol || {});

  // ---- 1) 24 saat düzeni: 8 kişi, her gün iki 24 saat (ideal aralık ≈ 4 gün) ----
  const ppl8 = Array.from({ length: 8 }, (_, i) => ({ name: `Aralık Kişi ${i + 1}`, title: '' }));
  const need1 = { weekday: { day: 2, night: 2 }, weekend: { day: 2, night: 2 } };
  let worst = null;
  for (let run = 0; run < 3; run++) {
    const r = await call('plan.auto', { roster_id: ro.id, ym, draft: { people: ppl8, cells: {}, needs: need1, mode: '24', full_code: code.c24, day_code: code.c8, night_code: code.c16, balance: true } });
    const m = measure(ppl8, r.cells);
    const tight = m.reduce((a, x) => a + x.tight, 0);
    const maxGap = Math.max(...m.map((x) => x.max));
    const hs = m.map((x) => x.hours);
    const spread = Math.max(...hs) - Math.min(...hs);
    const cov = coverOk(ppl8, r.cells, need1, hol);
    if (cov.length || r.unfilled.length) fail(`24 saat düzeni: kapsama eksik (${cov.slice(0, 3).join(', ')})`);
    if (!worst || tight > worst.tight || maxGap > worst.maxGap) worst = { tight, maxGap, spread, m, spaced: r.spaced };
  }
  console.log('  24 saat düzeni (en kötü deneme):', worst.m.map((x) => `${x.name.replace('Aralık Kişi ', 'K')}: ${x.gaps.join('-')}`).join(' | '));
  if (worst.tight > 0) fail(`24 saat düzeni: ${worst.tight} kez gün aşırı ya da ardışık nöbet (ideal aralık ~4 gün)`);
  if (worst.maxGap > 6) fail(`24 saat düzeni: ${worst.maxGap} günlük aralık var (ideal ~4)`);
  if (worst.spread > 24) fail(`24 saat düzeni: saat farkı ${worst.spread}`);
  if (!errors.length) step(`24 saat düzeni (8 kişi, 3 deneme): gün aşırı / ardışık yok, en uzun aralık ${worst.maxGap} gün, saat farkı en çok ${worst.spread}`);

  // ---- 2) Gündüz + gece düzeni, 10 kişi; isteklerle (boşluk günleri) ----
  const ppl10 = Array.from({ length: 10 }, (_, i) => ({ name: `Aralık Kişi ${i + 1}`, title: '' }));
  const need2 = { weekday: { day: 2, night: 1 }, weekend: { day: 1, night: 1 } };
  const reqs = { [ppl10[0].name]: { [d(10)]: 'bosluk', [d(11)]: 'bosluk', [d(12)]: 'bosluk' }, [ppl10[3].name]: { [d(20)]: 'bosluk' } };
  let w2 = null;
  for (let run = 0; run < 3; run++) {
    const r = await call('plan.auto', { roster_id: ro.id, ym, draft: { people: ppl10, cells: {}, reqs, needs: need2, mode: 'split', full_code: code.c24, day_code: code.c8, night_code: code.c16, balance: true } });
    const m = measure(ppl10, r.cells);
    const cov = coverOk(ppl10, r.cells, need2, hol);
    if (cov.length || r.unfilled.length) fail(`gündüz/gece düzeni: kapsama eksik (${cov.slice(0, 3).join(', ')})`);
    for (const [n, ds] of Object.entries(reqs)) for (const dd of Object.keys(ds)) if (H[(r.cells[n] || {})[dd]]) fail(`${n} boşluk istediği ${dd} günü nöbete yazıldı`);
    const tight1 = m.reduce((a, x) => a + x.gaps.filter((g) => g <= 1).length, 0);
    const maxGap = Math.max(...m.map((x) => x.max));
    const hs = m.map((x) => x.hours);
    const spread = Math.max(...hs) - Math.min(...hs);
    if (!w2 || tight1 > w2.tight1 || maxGap > w2.maxGap) w2 = { tight1, maxGap, spread, m };
  }
  console.log('  gündüz/gece düzeni (en kötü deneme):', w2.m.map((x) => `${x.name.replace('Aralık Kişi ', 'K')}: ${x.gaps.join('-')}`).join(' | '));
  if (w2.tight1 > 0) fail(`gündüz/gece düzeni: ${w2.tight1} kez ardışık gün nöbet`);
  if (w2.maxGap > 7) fail(`gündüz/gece düzeni: ${w2.maxGap} günlük aralık var`);
  if (w2.spread > 16) fail(`gündüz/gece düzeni: saat farkı ${w2.spread}`);
  if (!errors.length) step(`gündüz + gece düzeni (10 kişi, boşluk istekleriyle, 3 deneme): ardışık gün yok, en uzun aralık ${w2.maxGap} gün, saat farkı en çok ${w2.spread}; istek günlerine nöbet yazılmadı`);
} catch (e) {
  fail('beklenmeyen hata: ' + e.message);
}
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('\nTAMAM: nöbet aralığı dengesi testleri geçti');
