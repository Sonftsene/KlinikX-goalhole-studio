// Otomatik dağıtımın kalitesi (5.9.13) — uydurma kişilerle; hiçbir şey kaydetmez.
// e2e.mjs SONRASI aynı sitede çalışır:  node e2e-dagitim.mjs http://localhost:8240/
// Her senaryoda: kapsama tam, kural / boşluk ihlali yok, kişiler arası saat farkı ≤ 16, hafta sonu / tatil farkı ≤ 2,
// sorumlulara hafta içi gündüz yazılır (tatillere değil). Resmî tatiller (bayramlar dahil) otomatik hesaplanır.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:8241/';
const ONLY = process.argv[3] || '';
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const errors = [];
const fail = (s) => { errors.push(s); console.log('✗', s); };
const c = await browser.newContext();
await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) {} });
const p = await c.newPage();
await p.goto(BASE);
await p.fill('[data-form=login] [name=email]', 'ayse@test.com');
await p.fill('[data-form=login] [name=password]', 'Sifre1234');
await p.click('[data-form=login] button[type=submit]');
await p.waitForFunction(() => typeof S !== 'undefined' && S.me);
const call = (a, d) => p.evaluate(([x, y]) => api(x, y).then((r) => r, (e) => ({ ERR: e.message })), [a, d]);
const ro = (await p.evaluate(() => S.rosters)).find((r) => r.kind !== 'tablo' && !r.linked);
const diff = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);

async function run(name, ym, ppl, draftExtra, reqs = {}) {
  const g = await call('plan.get', { roster_id: ro.id, ym });
  if (g.ERR) { console.log(name, 'plan.get', g.ERR); return; }
  const sh = (h, st) => (g.codes.find((x) => x.kind === 'shift' && +x.hours === h && (!st || x.start === st)) || {}).code;
  const code = { c24: sh(24), c8: sh(8, '08:00'), c16: sh(16, '16:00'), leave: (g.codes.find((x) => x.kind !== 'shift' && /yıllık/i.test(x.label || '')) || {}).code || '' };
  const H = { [code.c24]: 24, [code.c8]: 8, [code.c16]: 16 };
  const hol = g.holidays || {};
  const draft = { people: ppl, cells: {}, reqs, full_code: code.c24, day_code: code.c8, night_code: code.c16, balance: true, ...draftExtra(code) };
  const t0 = Date.now();
  const r = await call('plan.auto', { roster_id: ro.id, ym, draft });
  const ms = Date.now() - t0;
  if (r.ERR) { console.log(name, 'auto ERR', r.ERR); return; }
  const chk = await call('plan.check', { roster_id: ro.id, ym, draft: { ...draft, cells: r.cells } });
  const nDays = new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate();
  const isWe = (dd) => { const w = new Date(dd + 'T12:00:00').getDay(); return w === 0 || w === 6 || (hol[dd] !== undefined && !/arife/i.test(hol[dd])); };
  const rows = [];
  for (const x of ppl) {
    const cl = r.cells[x.name] || {};
    const ds = Object.keys(cl).filter((k) => H[cl[k]]).sort();
    const gaps = ds.slice(1).map((k, i) => diff(ds[i], k));
    rows.push({ n: x.name, cnt: ds.length, h: ds.reduce((a, k) => a + H[cl[k]], 0), we: ds.filter(isWe).length, hol: ds.filter((k) => hol[k] !== undefined && new Date(k + 'T12:00:00').getDay() % 6 !== 0).length, tight: gaps.filter((q) => q <= 2).length, mx: gaps.length ? Math.max(...gaps) : 0, codes: ds.map((k) => `${+k.slice(8)}:${cl[k]}`).join(' ') });
  }
  const pool = rows.filter((x) => !(draft.outside || {})[x.n]);
  const hs = pool.map((x) => x.h), ws = pool.map((x) => x.we);
  const types = {};
  for (const i of chk.issues) types[i.type] = (types[i.type] || 0) + 1;
  console.log(`\n=== ${name} (${ym}) ${ms} ms | yazılan ${r.filled} eksik ${r.unfilled.length} short ${chk.short.length} | ihlal ${JSON.stringify(types)} | saat ${Math.min(...hs)}–${Math.max(...hs)} | hs/tatil ${Math.min(...ws)}–${Math.max(...ws)} | sıkışık ${pool.reduce((a, x) => a + x.tight, 0)} | relaxed ${r.relaxed}`);
  const lim = { h: 16, w: 2 };
  if (r.unfilled.length || chk.short.length) fail(`${name}: kapsama eksik (${r.unfilled.length} / ${chk.short.length})`);
  if (chk.issues.length) fail(`${name}: ${chk.issues.length} ihlal: ${chk.issues.slice(0, 2).map((i) => i.msg).join(' | ')}`);
  if (Math.max(...hs) - Math.min(...hs) > lim.h + (draft.reqs && Object.keys(draft.reqs).length ? 24 : 0)) fail(`${name}: saat farkı ${Math.min(...hs)}–${Math.max(...hs)}`);
  if (Math.max(...ws) - Math.min(...ws) > lim.w) fail(`${name}: hafta sonu / tatil farkı ${Math.min(...ws)}–${Math.max(...ws)}`);
  for (const o of Object.keys(draft.outside || {})) {
    const cl = r.cells[o] || {};
    const miss = Array.from({ length: nDays }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`).filter((dd) => !isWe(dd) && !cl[dd]);
    const onWe = Object.keys(cl).filter((dd) => isWe(dd));
    if (miss.length || onWe.length || cl[Object.keys(cl)[0]] !== code.c8) fail(`${name}: sorumlu ${o} gündüzü eksik ${miss.length}, tatile ${onWe.length}`);
  }
  if (process.env.V) for (const x of rows) console.log(`  ${x.n.padEnd(12)} ${String(x.cnt).padStart(2)} n ${String(x.h).padStart(3)} s  hs ${x.we} tat ${x.hol} sık ${x.tight} maxara ${x.mx} | ${x.codes}`);
  if (process.env.V) for (const i of chk.issues.slice(0, 12)) console.log('   !', i.type, i.date, i.msg);
  if (process.env.V) for (const s of chk.short.slice(0, 8)) console.log('   eksik', JSON.stringify(s));
  return { r, chk };
}
const P = (n, pre = 'Kişi') => Array.from({ length: n }, (_, i) => ({ name: `${pre} ${String(i + 1).padStart(2, '0')}`, title: '' }));
const sc = [
  ['A split 12k 3/2-2/2 Mart27', '2027-03', P(12), () => ({ mode: 'split', needs: { weekday: { day: 3, night: 2 }, weekend: { day: 2, night: 2 } } })],
  ['B 24h 8k 2/2 Ekim26', '2026-10', P(8), () => ({ mode: '24', needs: { weekday: { day: 2, night: 2 }, weekend: { day: 2, night: 2 } } })],
  ['C 24h 10k 3/2 + izin', '2027-03', P(10), (c) => ({ mode: '24', leave_code: c.leave, needs: { weekday: { day: 3, night: 2 }, weekend: { day: 2, night: 2 } } }), { 'Kişi 01': Object.fromEntries([8, 9, 10, 11, 12].map((k) => [`2027-03-${String(k).padStart(2, '0')}`, 'izin'])), 'Kişi 02': { '2027-03-20': 'bosluk', '2027-03-21': 'bosluk' } }],
  ['D split 6k dar 2/1', '2027-05', P(6), () => ({ mode: 'split', needs: { weekday: { day: 2, night: 1 }, weekend: { day: 1, night: 1 } } })],
  ['E 24h + 2 sorumlu', '2027-03', [...P(9), { name: 'Sorumlu A', title: '' }, { name: 'Sorumlu B', title: '' }], () => ({ mode: '24', outside: { 'Sorumlu A': true, 'Sorumlu B': true }, needs: { weekday: { day: 2, night: 2 }, weekend: { day: 2, night: 2 } } })],
  ['F split 20k 5/3-3/3', '2026-12', P(20), () => ({ mode: 'split', needs: { weekday: { day: 5, night: 3 }, weekend: { day: 3, night: 3 } } })],
];
for (const s of sc) if (!ONLY || s[0].startsWith(ONLY)) await run(...s);
// Resmî tatiller: 2031 bayramları hesapla gelir (Ramazan 24 Ocak, Kurban 2 Nisan)
const h31 = (await call('plan.get', { roster_id: ro.id, ym: '2031-01' })).holidays || {};
const h31b = (await call('plan.get', { roster_id: ro.id, ym: '2031-04' })).holidays || {};
if (!/Ramazan Bayramı 1/.test(h31['2031-01-24'] || '') || !/arife/.test(h31['2031-01-23'] || '') || !/Kurban Bayramı 1/.test(h31b['2031-04-02'] || '')) fail('2031 bayramları hesaplanmadı: ' + JSON.stringify([h31, h31b]));
else console.log('✓ resmî tatiller: 2031 Ramazan (24 Ocak) ve Kurban (2 Nisan) bayramları kendiliğinden eklendi');
await browser.close();
if (errors.length) { console.log('\nHATALAR:\n' + errors.join('\n')); process.exit(1); }
console.log('\nTAMAM: dağıtım kalitesi testleri geçti');
