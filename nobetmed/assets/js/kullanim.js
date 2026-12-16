/* dupcii — Kullanım istatistiği (5.9.12, inc/mod_kullanim.php)
   Birim yöneticisi: Yönetim › Kullanım istatistiği (kişi kişi, bölüm bölüm, gün gün).
   Sistem yöneticisi: Sistem › Kullanım (hastane ve birim toplamları; birime dokununca o birimin kişileri). */
'use strict';

NM_EXT.routes.kullanim = (view) => kuPage(view);
NM_EXT.nav.push({ sec: 'yonetim', href: '#/kullanim', icon: 'chart', label: 'Kullanım istatistiği', admin: true, match: (r) => r[0] === 'kullanim' });
const KU = { days: 30, sa: null };

/** Süre: "2 sa 15 dk", "40 dk", "30 sn" */
function kuDur(s) {
  s = Math.max(0, Math.round(s || 0));
  if (s < 60) return s + ' sn';
  const m = Math.round(s / 60), h = Math.floor(m / 60), r = m % 60;
  return h ? `${h} sa${r ? ' ' + r + ' dk' : ''}` : `${m} dk`;
}
function kuNum(n) { return (n || 0).toLocaleString('tr-TR'); }
function kuDaysSeg(cur, act) {
  return html`<div class="seg ku-seg" role="tablist" aria-label="Dönem">${[[7, 'Son 7 gün'], [30, 'Son 30 gün'], [90, 'Son 3 ay'], [365, 'Son 1 yıl']].map(([d, l]) => html`<button type="button" class="${d === cur ? 'on' : ''}" data-act="${act}" data-d="${d}">${l}</button>`)}</div>`;
}
function kuTiles(t, extra) {
  return html`<div class="ku-tiles">
    <div class="ku-tile"><b>${kuNum(t.people)}</b><span>kişi kullandı${t.users ? html`<em>${t.users} etkin kişiden</em>` : ''}</span></div>
    <div class="ku-tile"><b>${kuNum(t.opens)}</b><span>bölüm açılışı</span></div>
    <div class="ku-tile"><b>${kuDur(t.secs)}</b><span>toplam kullanım</span></div>
    ${extra || ''}</div>`;
}
/** Bölüm çubukları (en çok kullanılan üstte) */
function kuBars(rows, unitsCol) {
  if (!rows.length) return html`<p class="small muted" style="margin:0">Bu dönemde kayıt yok.</p>`;
  const max = Math.max(...rows.map((r) => r.secs || 0), 1);
  return html`<div class="ku-bars">${rows.map((r) => html`<div class="ku-bar"><span class="ku-bl">${r.sec}</span>
    <span class="ku-bt"><i style="width:${Math.max(2, Math.round(((r.secs || 0) / max) * 100))}%"></i></span>
    <span class="ku-bv"><b>${kuDur(r.secs)}</b><em>${kuNum(r.opens)} kez${unitsCol ? ` · ${r[unitsCol]} ${unitsCol === 'units' ? 'birim' : 'kişi'}` : ''}</em></span></div>`)}</div>`;
}
/** Günlük grafik: her gün bir sütun (kullanan kişi sayısı) */
function kuDaily(daily, days) {
  if (!daily.length) return '';
  const map = {}; daily.forEach((d) => { map[d.day] = d; });
  const cols = []; const t = new Date();
  for (let i = days - 1; i >= 0; i--) { const d = new Date(t.getTime() - i * DAY_MS); const k = ymd(d); cols.push({ k, d, v: map[k] || { users: 0, opens: 0, secs: 0 } }); }
  const max = Math.max(...cols.map((c) => c.v.users), 1);
  const step = days > 90 ? 7 : 1; // yılda haftalık toplama
  const bins = [];
  for (let i = 0; i < cols.length; i += step) { const g = cols.slice(i, i + step); bins.push({ k: g[0].k, k2: g[g.length - 1].k, users: Math.max(...g.map((c) => c.v.users)), secs: g.reduce((a, c) => a + c.v.secs, 0) }); }
  const bmax = step > 1 ? Math.max(...bins.map((b) => b.users), 1) : max;
  return html`<div class="ku-daily" style="--n:${bins.length}">${bins.map((b) => html`<span title="${fmtDate(b.k)}${b.k2 !== b.k ? ' – ' + fmtDate(b.k2) : ''}: ${b.users} kişi · ${kuDur(b.secs)}"><i style="height:${b.users ? Math.max(4, Math.round((b.users / bmax) * 100)) : 0}%"></i></span>`)}</div>
    <div class="ku-dlab tiny faint"><span>${fmtDate(bins[0].k)}</span><span>${step > 1 ? 'haftalık en çok kişi' : 'günlük kullanan kişi'}</span><span>bugün</span></div>`;
}
/** Kişi tablosu */
function kuPeople(r, act, tkey) {
  const rows = r.people;
  return html`<div class="card"><div class="ku-ph"><h3>${icon('users', 'sm')} Kişiler</h3><input class="input" type="search" placeholder="Kişi ara" data-input="ku-q" aria-label="Kişi ara"></div>
    ${rows.length ? html`<div class="ku-tbl" id="kuTbl"><div class="ku-tr ku-th"><span>Kişi</span><span>Kullanım</span><span>Açılış</span><span>Gün</span><span>Son</span></div>
      ${rows.map((p) => html`<button type="button" class="ku-tr" data-act="${act}" data-uid="${p.id}" data-t="${tkey || ''}" data-n="${p.name.toLocaleLowerCase('tr')}">
        <span class="ku-pn"><b>${p.name}</b>${p.left ? html`<em class="ku-left">ayrıldı</em>` : ''}<em>${p.top.map((t) => t.sec).join(' · ')}</em></span>
        <span><b>${kuDur(p.secs)}</b></span><span>${kuNum(p.opens)}</span><span>${p.days}</span><span class="tiny">${p.last ? fmtDate(p.last) : ''}</span></button>`)}</div>`
      : html`<div class="card-pad small muted">Bu dönemde kayıt yok.</div>`}
    ${r.never && r.never.length ? html`<details class="ku-never"><summary>${r.never.length} etkin kişi bu dönemde hiç girmedi</summary><p class="small">${r.never.join(', ')}</p></details>` : ''}</div>`;
}
CHANGE['ku-q'] = (el) => { const q = el.value.trim().toLocaleLowerCase('tr'); $$('#kuTbl .ku-tr[data-n]').forEach((b) => b.classList.toggle('hidden', !!q && !b.dataset.n.includes(q))); };
/** Kişinin ayrıntısı (pencerede): bölüm bölüm ve gün gün */
function kuPersonModal(r, name) {
  const p = r.people[0];
  openModal({ title: name || (p && p.name) || 'Kişi', body: p ? html`<div class="stack">
      <div class="ku-tiles">
        <div class="ku-tile"><b>${kuDur(p.secs)}</b><span>toplam kullanım</span></div><div class="ku-tile"><b>${kuNum(p.opens)}</b><span>bölüm açılışı</span></div>
        <div class="ku-tile"><b>${p.days}</b><span>gün girdi${p.last ? html`<em>son: ${fmtDate(p.last)}</em>` : ''}</span></div></div>
      <div><h3 class="ku-h3">Günlere göre</h3>${kuDaily(r.daily, r.days)}</div>
      <div><h3 class="ku-h3">Bölümler</h3>${kuBars(p.top)}</div></div>` : html`<p class="small muted">Bu dönemde kayıt yok.</p>` });
}

/* ---------------- Birim yöneticisi ---------------- */
async function kuPage(view) {
  if (!isAdmin()) { setHTML(view, html`<div class="card empty"><h3>Bu sayfa yalnız birim yöneticisi içindir.</h3></div>`); return; }
  setHTML(view, html`<div class="page-head"><div class="grow"><h1>Kullanım istatistiği</h1><p class="small muted">Birimde kimin hangi bölümü ne kadar kullandığı. Yalnız bölüm adı ve süre sayılır; içerik ya da yazılanlar kaydedilmez.</p></div>
      <button class="btn" data-act="ku-xlsx">${icon('download', 'sm')}<span>Excel</span></button></div>
    <div id="kuSeg">${kuDaysSeg(KU.days, 'ku-days')}</div><div id="kuBody"><div class="empty"><div class="spinner"></div></div></div>`);
  await kuLoad();
}
async function kuLoad() {
  const box = $('#kuBody'); if (!box) return;
  let r;
  try { r = await api('ku.stats', { days: KU.days }); } catch (e) { setHTML(box, html`<div class="card empty"><p class="small">${e.message}</p></div>`); return; }
  KU.data = r;
  setHTML($('#kuSeg'), kuDaysSeg(KU.days, 'ku-days'));
  setHTML(box, html`<div class="stack">
    ${r.since && r.since > r.from ? html`<p class="tiny faint" style="margin:0">${icon('info', 'sm')} Sayım ${fmtDate(r.since)} tarihinde başladı; daha önceki günler boş görünür.</p>` : ''}
    ${kuTiles(r.total)}
    <div class="card card-pad"><h3 class="ku-h3">${icon('chart', 'sm')} Günlere göre</h3>${kuDaily(r.daily, r.days) || html`<p class="small muted" style="margin:0">Bu dönemde kayıt yok.</p>`}</div>
    <div class="card card-pad"><h3 class="ku-h3">${icon('layers', 'sm')} En çok kullanılan bölümler</h3>${kuBars(r.sections, 'people')}</div>
    ${kuPeople(r, 'ku-person')}</div>`);
}
ACT['ku-days'] = (el) => { KU.days = +el.dataset.d; kuLoad(); };
ACT['ku-person'] = async (el) => {
  try { const r = await api('ku.stats', { days: KU.days, uid: +el.dataset.uid }); kuPersonModal(r); } catch (e) { toast(e.message, 'err'); }
};
ACT['ku-xlsx'] = async () => {
  const r = KU.data; if (!r) return;
  try {
    await loadVendor('exceljs');
    const wb = new ExcelJS.Workbook();
    const a = wb.addWorksheet('Kişiler', { views: [{ state: 'frozen', ySplit: 1 }] });
    a.addRow(['Kişi', 'Kullanım (dk)', 'Açılış', 'Gün', 'Son giriş', 'En çok kullandığı bölümler']).font = { bold: true };
    r.people.forEach((p) => a.addRow([p.name + (p.left ? ' (ayrıldı)' : ''), Math.round(p.secs / 60), p.opens, p.days, p.last || '', p.top.map((t) => t.sec).join(', ')]));
    (r.never || []).forEach((n) => a.addRow([n, 0, 0, 0, '', 'hiç girmedi']));
    [28, 14, 10, 8, 12, 50].forEach((w, i) => { a.getColumn(i + 1).width = w; });
    const b = wb.addWorksheet('Bölümler');
    b.addRow(['Bölüm', 'Kullanım (dk)', 'Açılış', 'Kişi']).font = { bold: true };
    r.sections.forEach((s) => b.addRow([s.sec, Math.round(s.secs / 60), s.opens, s.people]));
    [36, 14, 10, 8].forEach((w, i) => { b.getColumn(i + 1).width = w; });
    const c = wb.addWorksheet('Günler');
    c.addRow(['Gün', 'Kişi', 'Açılış', 'Kullanım (dk)']).font = { bold: true };
    r.daily.forEach((d) => c.addRow([d.day, d.users, d.opens, Math.round(d.secs / 60)]));
    const buf = await wb.xlsx.writeBuffer();
    downloadBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `kullanim-${r.from}-${ymd(new Date())}.xlsx`);
  } catch (e) { toast('Excel dosyası hazırlanamadı. Sayfayı yenileyip tekrar deneyin.', 'err'); }
};

/* ---------------- Sistem yöneticisi: Sistem › Kullanım ---------------- */
async function kuSaRender(box) {
  setHTML(box, html`<div id="kuSaSeg">${kuDaysSeg(KU.days, 'ku-sa-days')}</div><div id="kuSaBody"><div class="empty"><div class="spinner"></div></div></div>`);
  await kuSaLoad();
}
async function kuSaLoad() {
  const box = $('#kuSaBody'); if (!box) return;
  setHTML($('#kuSaSeg'), kuDaysSeg(KU.days, 'ku-sa-days'));
  let r;
  try { r = await api('sa.ku', { days: KU.days }); } catch (e) { setHTML(box, html`<div class="card card-pad small">${e.message}</div>`); return; }
  setHTML(box, html`<div class="stack">${kuTiles(r.total)}
    ${r.hospitals.map((h) => html`<div class="card"><div class="ku-hh"><h3>${icon('building', 'sm')} ${h.name || 'Hastanesiz'}</h3><span class="small muted">${h.people} / ${h.users} kişi · ${kuNum(h.opens)} açılış · <b>${kuDur(h.secs)}</b></span></div>
      <div class="ku-tbl">${h.units.map((u) => html`<button type="button" class="ku-tr ku-tr4" data-act="ku-sa-unit" data-t="${u.tkey}">
        <span class="ku-pn"><b>${u.name}</b><em>${u.last ? 'son kullanım ' + fmtDate(u.last) : 'bu dönemde kullanım yok'}</em></span>
        <span><b>${kuDur(u.secs)}</b></span><span>${u.people} / ${u.users} kişi</span><span>${kuNum(u.opens)}</span></button>`)}</div></div>`)}
    <div class="card card-pad"><h3 class="ku-h3">${icon('layers', 'sm')} Tüm birimlerde en çok kullanılan bölümler</h3>${kuBars(r.sections, 'units')}</div></div>`);
}
ACT['ku-sa-days'] = (el) => { KU.days = +el.dataset.d; kuSaLoad(); };
/** Bir birimin kişi kişi istatistiği (salt-okur) */
ACT['ku-sa-unit'] = async (el) => {
  const tkey = el.dataset.t;
  let r;
  try { r = await api('sa.ku', { days: KU.days, tkey }); } catch (e) { return toast(e.message, 'err'); }
  openModal({ title: `${r.unit.name}${r.unit.hospital ? ' · ' + r.unit.hospital : ''}`, size: 'wide', body: html`<div class="stack">
    <p class="tiny faint" style="margin:0">Son ${KU.days} gün · yalnız bölüm adı ve süre</p>
    ${kuTiles(r.total)}
    <div class="card card-pad"><h3 class="ku-h3">Günlere göre</h3>${kuDaily(r.daily, r.days) || html`<p class="small muted" style="margin:0">Kayıt yok.</p>`}</div>
    <div class="card card-pad"><h3 class="ku-h3">Bölümler</h3>${kuBars(r.sections, 'people')}</div>
    ${kuPeople(r, 'ku-sa-person', tkey)}</div>` });
};
ACT['ku-sa-person'] = async (el) => {
  try { const r = await api('sa.ku', { days: KU.days, tkey: el.dataset.t, uid: +el.dataset.uid }); kuPersonModal(r); } catch (e) { toast(e.message, 'err'); }
};
