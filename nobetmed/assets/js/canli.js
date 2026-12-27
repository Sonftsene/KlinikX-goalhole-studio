/* dupcii — Canlı nöbet tablosu (5.10.0)
 * Ayın Excel’i portalda çizilir; sorumlu nöbet hücrelerini E-Tablolar gibi değiştirir, değişiklik anında kaydedilir ve açık
 * sayfalara 1,5 sn’de yansır. Ad, unvan, başlık ve saat sütunları değişmez. Taslak ay ekibe görünmez; yayına alınca görünür.
 * Sunucu: inc/mod_canli.php (canli.*) */
'use strict';

ROUTE_MOD.canli = 'nobet';
Object.assign(ICON_PATHS, Object.fromEntries(Object.entries({
  undo: 'M9 14L4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3',
  brush: 'M9.06 11.9l8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08 M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z',
  maximize: 'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5',
  minimize: 'M9 4v5H4 M15 4v5h5 M9 20v-5H4 M15 20v-5h5',
}).filter(([k]) => !ICON_PATHS[k])));

const LV = { root: null, rid: 0, ym: null, months: [], roster: null, canEdit: false, sheet: null, wb: null, ws: null, base: {}, cells: {}, rev: -1, baseRev: 0, L: null, log: [],
  status: '', kind: '', pres: [], sel: null, undo: [], Z: 1, brush: null, td: {}, busy: 0, myRow: null, timer: 0, natW: 0, zPrev: null, lastPtr: '', paint: null, loading: false };
const LV_MON = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const LV_DOW = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const lvLabel = (ym) => { const [y, m] = ym.split('-').map(Number); return LV_MON[m - 1] + ' ' + y; };
const lvDay = (ym, d) => { const [y, m] = ym.split('-').map(Number); return d + ' ' + LV_MON[m - 1] + ' ' + LV_DOW[new Date(y, m - 1, d).getDay()]; };
const lvDim = () => { const [y, m] = LV.ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const lvN2C = (n) => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const lvC2N = (c) => [...c].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);
const lvRef = (ref) => { const m = /^([A-Z]+)(\d+)$/.exec(ref || ''); return m ? [m[1], +m[2]] : null; };
const lvShort = (n) => { const w = String(n || '').trim().split(/\s+/).filter(Boolean).map((x) => trLower(x).replace(/^\p{L}/u, (c) => c.toLocaleUpperCase('tr'))); return w.length > 1 ? w.slice(0, -1).join(' ') + ' ' + w[w.length - 1][0] + '.' : (w[0] || ''); };
const lvColor = (id) => ['#0b7a75', '#7b45c4', '#2867c5', '#b5531b', '#1a8a4c', '#c2337a', '#6b6f12'][Math.abs(+id || 0) % 7];
const lvEditable = () => LV.canEdit && LV.kind !== 'past';
const lvLive = () => LV.root && document.body.contains(LV.root);

/* Vardiya sözlüğü (Ayarlar › Nöbet › Nöbet kodları); “07:30-19:30” gibi yazılan her saat aralığı saatiyle sayılır */
function lvRangeHours(v) { const m = String(v).trim().match(/^(\d{1,2})(?:[:.](\d\d))?\s*-\s*(\d{1,2})(?:[:.](\d\d))?$/); if (!m) return 0; const s = +m[1] + (+m[2] || 0) / 60; let e = +m[3] + (+m[4] || 0) / 60; if (e <= s) e += 24; const h = e - s; return h > 8 ? Math.floor(h + 1e-6) : Math.round(h * 100) / 100; }
function lvRangeSE(v) { const m = String(v).trim().match(/^(\d{1,2})(?:[:.](\d\d))?\s*-\s*(\d{1,2})(?:[:.](\d\d))?$/); return m ? [`${m[1]}:${m[2] || '00'}`, `${m[3]}:${m[4] || '00'}`] : null; }
/** Saat yazımı: 08, gece yarısı 24, dakikalı 07.30 */
function lvHm(t) { const [h, mi] = String(t).split(':').map(Number); const hh = h % 24 === 0 ? 24 : h; return String(hh).padStart(2, '0') + (mi ? '.' + String(mi).padStart(2, '0') : ''); }
/** Nöbet kodunun saat aralığı yazımı: G → 08-16, N → 16-08, 24-08…; saati bilinmeyen kod / izin → null */
function lvHourText(v) { const i = lvCodeInfo(v); return i && i.kind === 'shift' && i.start && i.end ? `${lvHm(i.start)}-${lvHm(i.end)}` : null; }
/** Saat yazısını hücreye sığdırır (yazı küçülür, hücre genişlemez) */
function lvFitHtml(t, w, fs) { const f = Math.max(7, Math.min(fs || 14, ((w || 40) - 3) / (t.length * 0.56))); return `<span class="lv-hr" style="font-size:${f.toFixed(1)}px">${esc(t)}</span>`; }
function lvDict() { return (typeof shiftDict === 'function' ? shiftDict() : []).filter((d) => d && d.code); }
function lvCodeInfo(v) {
  const t = String(v || '').trim(); if (!t) return null;
  const k = trLower(t);
  const d = lvDict().find((x) => trLower(x.code) === k || (x.aliases || []).some((a) => trLower(a) === k));
  if (d) { const se = d.start && d.end ? [d.start, d.end] : lvRangeSE(t); return { kind: d.kind || 'shift', hours: d.kind === 'shift' ? (+d.hours || lvRangeHours(t)) : 0, label: d.label || d.code, start: se ? se[0] : null, end: se ? se[1] : null }; }
  const h = lvRangeHours(t); const se = h ? lvRangeSE(t) : null;
  return { kind: 'shift', hours: h, label: h ? h + ' saat' : '', start: se ? se[0] : null, end: se ? se[1] : null };
}

NM_EXT.routes.canli = (view, r) => renderCanli(view, +r[1] || 0, r[2] || null);

async function renderCanli(view, rid, ym) {
  clearInterval(LV.timer);
  lvLeaveFs(true);
  Object.assign(LV, { rid, ym: null, months: [], sheet: null, wb: null, ws: null, base: {}, cells: {}, rev: -1, L: null, log: [], sel: null, undo: [], brush: null, td: {}, pres: [], myRow: null });
  LV.Z = innerWidth < 900 ? 1 : 1.4;
  setHTML(view, html`<div class="lv" id="lvRoot">
    <div class="lv-head">
      <a class="btn sm ghost" href="#/nobet/${rid}" title="Listeye dön">${icon('chevL', 'sm')}<span class="desk-only">Liste</span></a>
      <h1 class="lv-title ellipsis" id="lvTitle">Canlı tablo</h1>
      <span class="lv-saved" id="lvSaved"><span class="dot"></span><span>Yükleniyor…</span></span>
      <span class="grow"></span>
      <div class="lv-pres" id="lvPres"></div>
      <button class="btn sm primary" data-act="lv-dl" id="lvDl" disabled>${icon('download', 'sm')}<span>Excel olarak indir</span></button>
    </div>
    <div class="lv-months" id="lvMonths"></div>
    <div id="lvBand"></div>
    <div class="lv-main">
      <div class="lv-sh" id="lvSh">
        <div class="lv-bar" id="lvBar"></div>
        <div class="lv-brush" id="lvBrush" hidden></div>
        <div class="lv-wrap" id="lvWrap"><div class="lv-loading"><span class="spinner"></span></div></div>
      </div>
      <div class="lv-side" id="lvSide"></div>
    </div>
  </div>`);
  LV.root = $('#lvRoot');
  lvBindWrap();
  let res;
  try { res = await api('canli.months', { roster_id: rid }); }
  catch (e) { setHTML($('#lvWrap'), html`<div class="empty">${e.message}</div>`); $('#lvSaved').hidden = true; return; }
  if (!lvLive()) return;
  LV.months = res.months; LV.roster = res.roster; LV.canEdit = !!res.can_edit;
  $('#lvTitle').textContent = res.roster.name;
  const now = ymd(new Date()).slice(0, 7);
  const pick = (ym && LV.months.find((m) => m.ym === ym)) || LV.months.find((m) => m.ym === now) || LV.months.find((m) => m.ym === res.roster.period) || LV.months[LV.months.length - 1];
  lvDrawMonths();
  if (!pick) { lvEmpty(LV.canEdit ? 'Bu listede henüz ay yok. Önce listenin sayfasından bir ayın Excel’ini yükleyin; sonraki ayları buradan “Ay ekle” ile açabilirsiniz.' : 'Bu listede yayında ay yok.'); return; }
  await lvOpenMonth(pick.ym);
  LV.timer = setInterval(lvTick, 1500);
}

function lvEmpty(msg) { setHTML($('#lvWrap'), html`<div class="empty lv-empty">${icon('table', 'lg')}<p>${msg}</p></div>`); $('#lvSaved').hidden = true; setHTML($('#lvBar'), ''); setHTML($('#lvSide'), ''); setHTML($('#lvBand'), ''); }

let _lvTick = 0;
function lvTick() {
  if (!lvLive()) { clearInterval(LV.timer); lvLeaveFs(true); lvClosePick(); return; }
  if (document.visibilityState !== 'visible' || !LV.sheet || LV.loading) return;
  // Düzenleyen 1,5 sn’de, bakan 3 sn’de bir sorar
  if (!LV.canEdit && (_lvTick++ % 2)) return;
  lvPull(false);
}

/* ---------------- aylar ---------------- */
function lvDrawMonths() {
  const box = $('#lvMonths'); if (!box) return;
  const st = (m) => m.status === 'draft' ? html`<span class="st-d">${icon('lock', 'sm')}Taslak · ekip görmüyor</span>`
    : m.kind === 'past' ? html`<span class="st-past">Geçmiş · yalnız bakılır</span>`
      : html`<span class="st-p">${icon('eye', 'sm')}${LV.canEdit ? 'Yayında · ekip görüyor' : m.kind === 'current' ? 'Bu ay' : 'Gelecek ay'}</span>`;
  setHTML(box, html`${LV.months.map((m) => html`<button type="button" class="lv-mo ${m.ym === LV.ym ? 'on' : ''}" data-act="lv-mo" data-ym="${m.ym}"><b>${m.label}</b>${st(m)}</button>`)}
    ${LV.canEdit && LV.months.length ? html`<button type="button" class="lv-mo add" data-act="lv-add">${icon('plus', 'sm')}Ay ekle</button>` : ''}`);
  const on = $('.lv-mo.on', box); if (on && on.scrollIntoView && box.scrollWidth > box.clientWidth) on.scrollIntoView({ block: 'nearest', inline: 'center' });
}
ACT['lv-mo'] = (el) => { if (el.dataset.ym !== LV.ym) lvOpenMonth(el.dataset.ym); };

function lvDrawBand() {
  const m = LV.months.find((x) => x.ym === LV.ym); const box = $('#lvBand');
  if (!m || !box) { if (box) setHTML(box, ''); return; }
  let h;
  if (LV.canEdit && LV.kind !== 'past') {
    h = LV.status === 'draft'
      ? html`<div class="lv-band draft">${icon('lock')}<div class="grow"><b>${m.label} taslak.</b> Ekip bu ayı görmüyor; nöbetler takvimlere işlenmez. Hazır olunca yayına alın: ekip görür ve herkese bildirim gider.</div>
          <button class="btn sm ghost" data-act="lv-del">${icon('trash', 'sm')}Taslağı sil</button><button class="btn primary" data-act="lv-pub">${icon('send', 'sm')}Yayına al</button></div>`
      : html`<div class="lv-band pub">${icon('eye')}<div class="grow"><b>${m.label} yayında.</b> Ekip görüyor. Her değişiklik birkaç saniyede listeye ve kişilerin takvimine işlenir; nöbeti değişen kişiye bildirim gider.</div>
          <button class="btn sm" data-act="lv-unpub">${icon('lock', 'sm')}Yayından kaldır</button></div>`;
  } else if (LV.kind === 'past') {
    h = html`<div class="lv-band past">${icon('history')}<div class="grow"><b>${m.label}</b> geçmiş ay. Yalnız bakılır; üstten başka bir ay seçebilirsiniz.</div></div>`;
  } else {
    h = html`<div class="lv-band info">${icon('eye')}<div class="grow"><b>${m.label}</b> ${LV.kind === 'future' ? 'gelecek ayın listesi' : 'güncel liste'}. Listeyi sorumlu düzenler; değişiklikler burada anında görünür.${LV.myRow ? ' Sizin satırınız mavi.' : ''}</div></div>`;
  }
  setHTML(box, h);
}
ACT['lv-pub'] = async (el) => {
  const ntf = await askNotify({ title: lvLabel(LV.ym) + ' yayına alınsın mı?', text: 'Ekip listeyi görür; nöbetler takvimlere işlenir.', ok: 'Yayına al' });
  if (ntf) busy(el, () => lvSetStatus('published', ntf));
};
ACT['lv-unpub'] = async (el) => {
  const ok = await confirmDialog({ title: lvLabel(LV.ym) + ' yayından kaldırılsın mı?', text: 'Ekip bu ayı göremez; bu ayın nöbetleri takvimlerden ve Kim nöbette’den kalkar. Tablo ve değişiklik geçmişi silinmez; yeniden yayına aldığınızda geri gelir.', ok: 'Yayından kaldır', danger: true });
  if (ok) busy(el, () => lvSetStatus('draft'));
};
ACT['lv-del'] = async (el) => {
  const ok = await confirmDialog({ title: lvLabel(LV.ym) + ' taslağı silinsin mi?', text: 'Bu ayın tablosu ve yaptığınız değişiklikler kalıcı olarak silinir. Ekip bu ayı hiç görmedi.', ok: 'Taslağı sil', danger: true });
  if (!ok) return;
  await busy(el, async () => {
    try { await api('canli.delete', { id: LV.sheet.id }); toast('Taslak silindi'); renderCanli($('#view'), LV.rid, null); }
    catch (e) { toast(e.message, 'err'); }
  });
};
async function lvSetStatus(st, ntf) {
  try {
    await api('canli.status', Object.assign({ id: LV.sheet.id, status: st }, ntf ? { ntf: ntfOf(ntf) } : {}));
    LV.status = st;
    const m = LV.months.find((x) => x.ym === LV.ym); if (m) m.status = st;
    lvDrawMonths(); lvDrawBand(); lvBusy(0); lvPull(true);
    toast(st === 'published' ? 'Liste yayına alındı. Ekip artık görüyor' + (ntf && (ntf.push || ntf.mail) ? '; bildirim gitti.' : '; bildirim gitmedi.') : 'Liste yayından kaldırıldı. Ekip görmüyor.');
    if (typeof refreshRosters === 'function') refreshRosters();
  } catch (e) { toast(e.message, 'err'); }
}
ACT['lv-add'] = () => {
  const last = LV.months[LV.months.length - 1].ym;
  const [y, m] = last.split('-').map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
  const opts = []; { let a = next; for (let i = 0; i < 3; i++) { if (!LV.months.some((x) => x.ym === a)) opts.push(a); const [yy, mm] = a.split('-').map(Number); a = mm === 12 ? `${yy + 1}-01` : `${yy}-${pad(mm + 1)}`; } }
  const tpl = LV.months.filter((x) => x.xlsx).slice().reverse();
  const n = LV.L ? LV.L.rows.length : 0;
  const md = openModal({
    title: 'Yeni ay ekle', size: 'narrow',
    body: html`<div class="grid2 lv-addf"><label class="field"><span>Ay</span><select class="select" id="lvNewYm">${opts.map((o) => html`<option value="${o}">${lvLabel(o)}</option>`)}</select></label>
      <label class="field"><span>Şablon</span><select class="select" id="lvFrom">${tpl.map((x) => html`<option value="${x.ym}" ${x.ym === LV.ym ? 'selected' : ''}>${x.label}</option>`)}</select></label></div>
      <p class="small muted">Şablon ayın Excel’i kopyalanır:</p>
      <ul class="small muted lv-ul"><li>Başlık, logo, imza alanları, sütun genişlikleri ve yazdırma ayarı aynen kalır; başlıktaki ay adı değişir.</li>
      <li>${n ? n + ' kişi' : 'Kişiler'} ve unvanları aynen gelir; nöbet hücreleri boş açılır.</li>
      <li>Gün numaraları, gün adları ve hafta sonu gölgeleri yeni aya göre yerleşir; gereken saat yeni ayın iş günlerinden ve tatillerden hesaplanır.</li>
      <li><b>Taslak</b> olarak açılır: siz yayına alana kadar ekip görmez.</li></ul>`,
    foot: html`<button class="btn" data-act="close-modal">Vazgeç</button><button class="btn primary" id="lvAddOk">${icon('plus', 'sm')}Oluştur</button>`,
  });
  if (!opts.length || !tpl.length) { $('#lvAddOk', md.el).disabled = true; }
  $('#lvAddOk', md.el).addEventListener('click', (ev) => busy(ev.currentTarget, async () => {
    const ym = $('#lvNewYm', md.el).value, from = $('#lvFrom', md.el).value;
    try {
      await api('canli.addmonth', { roster_id: LV.rid, ym, from });
      md.close();
      LV.months = (await api('canli.months', { roster_id: LV.rid })).months;
      await lvOpenMonth(ym);
      toast(lvLabel(ym) + ' taslak olarak oluşturuldu. Ekip görmüyor.');
    } catch (e) { toast(e.message, 'err'); }
  }));
};

/* ---------------- Excel’i çiz ---------------- */
const LV_THEME = ['FFFFFF', '000000', 'EEECE1', '1F497D', '4F81BD', 'C0504D', '9BBB59', '8064A2', '4BACC6', 'F79646'];
function lvTint(hex, t) { if (!t) return hex; const n = parseInt(hex, 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; const f = (c) => Math.round(t < 0 ? c * (1 + t) : c + (255 - c) * t); r = f(r); g = f(g); b = f(b); return ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1); }
const lvColorOf = (c) => { if (!c) return null; if (c.argb) return '#' + c.argb.slice(-6); if (c.theme !== undefined) return '#' + lvTint(LV_THEME[c.theme] || '000000', c.tint || 0); return null; };
/**
 * Değişen nöbet hücresinin görünüşü: sunucu (lv_style_for) hücreye yeni kodun Excel’deki biçimini yazar; burada aynısı çizilir.
 * Değer tabandakiyle aynıysa ya da eşleme yoksa null (hücrenin kendi biçimi).
 */
function lvLook(ref) {
  const S = LV.L && LV.L.sty; if (!S || !Object.prototype.hasOwnProperty.call(LV.cells, ref)) return null;
  const p = lvRef(ref); if (!p) return null;
  const v = String(LV.cells[ref] ?? '').trim();
  if (v === String(LV.base[ref] ?? '').trim()) return null;
  const pick = (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null);
  let sv = v !== '' ? (pick(pick(S.col, p[0]), v) ?? pick(S.code, v)) : null;
  // 08-16 yazıldıysa Excel’de aynı saatli kodun (ör. G) rengi
  if (sv == null && v !== '') { const ht = lvHourText(v); if (ht) for (const m of [pick(S.col, p[0]) || {}, S.code || {}]) { const k = Object.keys(m).find((c) => lvHourText(c) === ht); if (k) { sv = m[k]; break; } } }
  if (sv == null) sv = pick(S.emp, p[0]) ?? S.emp0;
  const x = sv == null ? null : pick(S.xf, String(sv));
  if (!x) return null;
  return { bg: x.fill ? lvColorOf(x.fill) : null, color: lvColorOf(x.color) || '#000', bold: !!x.bold };
}
const lvBorder = (b) => { if (!b || !b.style) return 'none'; const w = { thin: 1, hair: 1, dotted: 1, dashed: 1, medium: 2, mediumDashed: 2, thick: 3, double: 3 }[b.style] || 1; const t = { dotted: 'dotted', hair: 'dotted', dashed: 'dashed', mediumDashed: 'dashed', double: 'double' }[b.style] || 'solid'; return `${w}px ${t} ${lvColorOf(b.color) || '#000'}`; };
function lvCellText(cell) {
  const v = cell.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object' && v.richText) return v.richText.map((r) => r.text).join('');
  if (typeof v === 'object' && v.result !== undefined) return v.result === null ? '' : String(typeof v.result === 'number' ? Math.round(v.result * 100) / 100 : v.result);
  if (typeof v === 'object' && v.text !== undefined) return String(v.text);
  if (v instanceof Date) return cell.text || '';
  if (typeof v === 'number') return cell.numFmt && /[dmy]/i.test(cell.numFmt) ? (cell.text || String(v)) : String(Math.round(v * 100) / 100);
  return String(v);
}
function lvRich(cell, Z) {
  const v = cell.value;
  if (v && typeof v === 'object' && v.richText) return v.richText.map((r) => { const f = r.font || {}; return `<span style="${f.size ? `font-size:${(f.size * 4 / 3 * Z).toFixed(1)}px;` : ''}${f.bold ? 'font-weight:700;' : ''}${f.italic ? 'font-style:italic;' : ''}">${esc(r.text)}</span>`; }).join('');
  return null;
}
const lvVal = (ref) => (Object.prototype.hasOwnProperty.call(LV.cells, ref) ? LV.cells[ref] : (LV.base[ref] ?? ''));

async function lvLoadFile() {
  const [r] = await Promise.all([api('canli.file', { id: LV.sheet.id }), loadVendor('exceljs')]);
  const bin = atob(r.b64); const buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  // Görüntüleme için gerekmeyen kısımlar atlanır (tüm sütuna uygulanmış açılır liste / koşullu biçim okuyucuyu kilitleyebiliyor; viewer.js ile aynı)
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf.buffer, { ignoreNodes: ['dataValidations', 'hyperlinks', 'extLst', 'tableParts', 'autoFilter', 'sheetProtection', 'rowBreaks', 'colBreaks', 'pageSetup', 'printOptions', 'headerFooter', 'picture', 'legacyDrawing'] });
  LV.wb = wb; LV.baseRev = r.base_rev;
  LV.ws = (LV.L && LV.L.sheetName && wb.getWorksheet(LV.L.sheetName)) || wb.worksheets[LV.L ? LV.L.sheet : 0] || wb.worksheets[0];
  LV.base = {};
  LV.ws.eachRow({ includeEmpty: false }, (row) => row.eachCell({ includeEmpty: false }, (c) => { const t = lvCellText(c); if (t !== '') LV.base[c.address] = t; }));
}

function lvRender() {
  const ws = LV.ws, Z = LV.Z, L = LV.L; const wrap = $('#lvWrap'); if (!ws || !L || !wrap) return;
  // Kullanılan alan: değeri, kenarlığı ya da dolgusu olan son satır / sütun
  let maxR = 1, maxC = 1;
  ws.eachRow({ includeEmpty: true }, (row, r) => row.eachCell({ includeEmpty: true }, (c, ci) => { const b = c.border || {}; if (lvCellText(c) !== '' || b.top || b.bottom || b.left || b.right || (c.fill && c.fill.pattern === 'solid')) { maxR = Math.max(maxR, r); maxC = Math.max(maxC, ci); } }));
  Object.keys(LV.cells).forEach((ref) => { const p = lvRef(ref); if (p) { maxR = Math.max(maxR, p[1]); maxC = Math.max(maxC, lvC2N(p[0])); } });
  maxR = Math.min(maxR, 400); maxC = Math.min(maxC, 120);
  const dW = ws.properties.defaultColWidth || 8.43, dH = ws.properties.defaultRowHeight || 15;
  const colPx = []; for (let c = 1; c <= maxC; c++) { const col = ws.getColumn(c); colPx.push(col.hidden ? 0 : Math.round(((col.width || dW) * 7 + 5) * Z)); }
  const rowPx = []; for (let r = 1; r <= maxR; r++) { const row = ws.getRow(r); rowPx.push(row.hidden ? 0 : Math.round((row.height || dH) * 4 / 3 * Z)); }
  const merges = {}; const covered = new Set();
  (ws.model.merges || []).forEach((rg) => { const [a, b] = rg.split(':'); const ma = lvRef(a), mb = lvRef(b); if (!ma || !mb) return; const c1 = lvC2N(ma[0]), r1 = ma[1], c2 = lvC2N(mb[0]), r2 = mb[1]; merges[a] = { cs: c2 - c1 + 1, rs: r2 - r1 + 1, br: b, c2 }; for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (r !== r1 || c !== c1) covered.add(lvN2C(c) + r); });
  const dayCols = new Set(Object.values(L.days || {})); const prow = new Set(L.rows || []);
  const ed = lvEditable(); const dim = lvDim();
  const dayOf = {}; Object.entries(L.days || {}).forEach(([d, c]) => { dayOf[c] = +d; });
  const hasB = (ref, side) => { const b = (ws.getCell(ref).style || {}).border || {}; return !!(b[side] && b[side].style); };
  LV.natW = colPx.reduce((a, b) => a + b, 0) / Z;
  const stickTo = innerWidth >= 900 && L.titleCol ? Math.max(lvC2N(L.titleCol), lvC2N(L.nameCol)) : (L.nameCol ? lvC2N(L.nameCol) : 0);
  const stickLeft = (c) => colPx.slice(0, c - 1).reduce((a, b) => a + b, 0);
  // Ad / unvan sütunları yalnız başlık ve kişi satırlarında sabit; alttaki açıklama satırlarının metni Excel’deki gibi yana taşabilsin
  const stickEnd = Math.max(L.headRow || 0, ...(L.rows || [0]));
  let h = `<table class="lv-xs" style="width:${colPx.reduce((a, b) => a + b, 0)}px"><colgroup>${colPx.map((w) => `<col style="width:${w}px">`).join('')}</colgroup>`;
  for (let r = 1; r <= maxR; r++) {
    h += `<tr style="height:${rowPx[r - 1]}px" class="${LV.myRow === r ? 'mine' : ''}">`;
    for (let c = 1; c <= maxC; c++) {
      const ref = lvN2C(c) + r; if (covered.has(ref)) continue;
      const cell = ws.getCell(ref); const st = cell.style || {}; const f = st.font || {}; const al = st.alignment || {}; const bd = st.border || {};
      const mg = merges[ref]; const brd = mg ? (ws.getCell(mg.br).style || {}).border || {} : bd;
      const lk = prow.has(r) && dayCols.has(lvN2C(c)) ? lvLook(ref) : null;
      const fill = lk ? lk.bg : (st.fill && st.fill.type === 'pattern' && st.fill.pattern === 'solid' ? lvColorOf(st.fill.fgColor) : null);
      const css = [`font-family:${f.name ? `'${String(f.name).replace(/'/g, '')}',` : ''}Arial,sans-serif`, `font-size:${((f.size || 11) * 4 / 3 * Z).toFixed(1)}px`, (lk ? lk.bold : f.bold) ? 'font-weight:700' : '', f.italic ? 'font-style:italic' : '', f.underline ? 'text-decoration:underline' : '', `color:${lk ? lk.color : (lvColorOf(f.color) || '#000')}`,
        fill ? `background-color:${fill}` : '', `text-align:${al.horizontal === 'centerContinuous' || al.horizontal === 'distributed' ? 'center' : (['left', 'center', 'right', 'justify'].includes(al.horizontal) ? al.horizontal : (typeof cell.value === 'number' ? 'right' : 'left'))}`,
        `vertical-align:${al.vertical === 'middle' ? 'middle' : al.vertical === 'top' ? 'top' : 'bottom'}`, al.wrapText ? 'white-space:pre-wrap;word-break:break-word' : 'white-space:pre',
        `border-top:${r > 1 && hasB(lvN2C(c) + (r - 1), 'bottom') ? 'none' : lvBorder(bd.top)}`, `border-left:${c > 1 && hasB(lvN2C(c - 1) + r, 'right') ? 'none' : lvBorder(bd.left)}`, `border-bottom:${lvBorder(brd.bottom)}`, `border-right:${lvBorder(brd.right)}`,
        al.textRotation === 90 || al.textRotation === 'vertical' ? 'writing-mode:vertical-rl;transform:rotate(180deg)' : ''].filter(Boolean).join(';');
      const col = lvN2C(c);
      const isDay = prow.has(r) && dayCols.has(col) && dayOf[col] <= dim;
      const editable = ed && isDay;
      const has = Object.prototype.hasOwnProperty.call(LV.cells, ref);
      const rich = !has ? lvRich(cell, Z) : null;
      const ht = prow.has(r) && dayCols.has(col) ? lvHourText(lvVal(ref)) : null;
      const inner = ht ? lvFitHtml(ht, colPx[c - 1], (f.size || 11) * 4 / 3 * Z) : (rich || esc(lvVal(ref)));
      const stick = L.headRow && r >= L.headRow && r <= stickEnd && c <= stickTo && (!mg || mg.c2 <= stickTo)
        ? `;position:sticky;left:${stickLeft(c)}px;z-index:3;${fill ? '' : 'background-color:#fff'}${c === stickTo || (mg && mg.c2 === stickTo) ? ';box-shadow:3px 0 4px -2px rgba(0,0,0,.18)' : ''}` : '';
      // Excel gibi: kaydırma kapalı, sağdaki hücre boşsa metin yana taşar
      const nx = lvN2C(c + 1) + r;
      const spill = !stick && !mg && !isDay && !al.wrapText && c < maxC && lvVal(ref) !== '' && lvVal(nx) === '' && !merges[nx] && !covered.has(nx);
      h += `<td data-r="${ref}"${mg ? ` colspan="${mg.cs}" rowspan="${mg.rs}"` : ''} class="${editable ? 'ed' : ''}${spill ? ' sp' : ''}${has && isDay && LV.base[ref] !== LV.cells[ref] ? ' chg' : ''}" style="${css}${stick}">${inner}</td>`;
    }
    h += '</tr>';
  }
  h += '</table>';
  // Logo ve resimler
  let imgs = '';
  try {
    ws.getImages().forEach((im) => {
      const media = LV.wb.getImage(+im.imageId); if (!media || !media.buffer) return;
      const tl = im.range.tl; const c0 = Math.floor(tl.nativeCol ?? tl.col), r0 = Math.floor(tl.nativeRow ?? tl.row);
      const left = colPx.slice(0, c0).reduce((a, b) => a + b, 0) + ((tl.nativeColOff || 0) / 9525) * Z;
      const top = rowPx.slice(0, r0).reduce((a, b) => a + b, 0) + ((tl.nativeRowOff || 0) / 9525) * Z;
      let w = 56 * Z, hh = 56 * Z;
      if (im.range.ext) { w = im.range.ext.width * Z; hh = im.range.ext.height * Z; }
      else if (im.range.br) { const br = im.range.br; const c1 = Math.floor(br.nativeCol ?? br.col), r1 = Math.floor(br.nativeRow ?? br.row); w = colPx.slice(0, c1).reduce((a, b) => a + b, 0) + ((br.nativeColOff || 0) / 9525) * Z - left; hh = rowPx.slice(0, r1).reduce((a, b) => a + b, 0) + ((br.nativeRowOff || 0) / 9525) * Z - top; }
      const url = URL.createObjectURL(new Blob([media.buffer], { type: 'image/' + (media.extension === 'jpg' ? 'jpeg' : media.extension) }));
      imgs += `<img class="lv-img" alt="" src="${url}" style="left:${left}px;top:${top}px;width:${Math.max(4, w)}px;height:${Math.max(4, hh)}px">`;
    });
  } catch (e) { /* resimsiz */ }
  (wrap._urls || []).forEach((u) => URL.revokeObjectURL(u));
  wrap.innerHTML = `<div class="lv-paper">${h}${imgs}</div>`; // içerik esc() ile kaçışlı
  wrap._urls = [...wrap.querySelectorAll('img.lv-img')].map((i) => i.src);
  LV.td = {}; wrap.querySelectorAll('td[data-r]').forEach((td) => { LV.td[td.dataset.r] = td; });
  lvDrawSel(); lvDrawPres();
}
/** Yalnız değeri değişen hücreleri günceller (çizimi bozmadan) */
function lvRefresh(changed) {
  const prow = new Set(LV.L.rows); const dayCols = new Set(Object.values(LV.L.days));
  (changed || Object.keys(LV.td)).forEach((ref) => {
    const td = LV.td[ref]; if (!td) return;
    const has = Object.prototype.hasOwnProperty.call(LV.cells, ref);
    const rich = !has ? lvRich(LV.ws.getCell(ref), LV.Z) : null;
    const p = lvRef(ref);
    const ht = prow.has(p[1]) && dayCols.has(p[0]) ? lvHourText(lvVal(ref)) : null;
    if (ht) td.innerHTML = lvFitHtml(ht, td.clientWidth, parseFloat(td.style.fontSize)); else if (rich) td.innerHTML = rich; else td.textContent = lvVal(ref);
    td.classList.toggle('chg', has && prow.has(p[1]) && dayCols.has(p[0]) && LV.base[ref] !== LV.cells[ref]);
    if (prow.has(p[1]) && dayCols.has(p[0])) {
      // Renk: yeni kodun Excel’deki rengi; değer tabana dönünce hücrenin kendi biçimi
      const st = LV.ws.getCell(ref).style || {}; const f = st.font || {};
      const lk = lvLook(ref) || { bg: st.fill && st.fill.type === 'pattern' && st.fill.pattern === 'solid' ? lvColorOf(st.fill.fgColor) : null, color: lvColorOf(f.color) || '#000', bold: !!f.bold };
      td.style.backgroundColor = lk.bg || ''; td.style.color = lk.color; td.style.fontWeight = lk.bold ? '700' : '';
    }
  });
}

/* ---------------- seçim, düzenleme ---------------- */
function lvInfo(ref) {
  const p = lvRef(ref); if (!p || !LV.L) return { day: null, person: '', row: 0 };
  const d = Object.keys(LV.L.days).find((k) => LV.L.days[k] === p[0]);
  return { col: p[0], row: p[1], day: d && LV.L.rows.includes(p[1]) && +d <= lvDim() ? +d : null, person: LV.L.rows.includes(p[1]) ? lvVal(LV.L.nameCol + p[1]) : '' };
}
const lvIsFs = () => { const sh = $('#lvSh'); return !!(sh && sh.classList.contains('fs')); };
function lvDrawSel() {
  if (!$('#lvBar')) return;
  LV.root.querySelectorAll('td.sel').forEach((t) => t.classList.remove('sel'));
  if (LV.sel && LV.td[LV.sel]) LV.td[LV.sel].classList.add('sel');
  const ref = LV.sel; const inf = ref ? lvInfo(ref) : null; const v = ref ? lvVal(ref) : '';
  const ci = inf && inf.day ? lvCodeInfo(v) : null;
  const who = inf && inf.person ? lvShort(inf.person) + (inf.day ? ' · ' + lvDay(LV.ym, inf.day) : '') + (ci && ci.hours ? ' · ' + ci.hours + ' saat' : ci && ci.kind !== 'shift' && ci.label ? ' · ' + ci.label : '')
    : lvEditable() ? 'Bir nöbet hücresine tıklayın' : LV.canEdit ? 'Geçmiş ay: değişiklik kapalı' : 'Yalnız görüntüleme · listeyi sorumlu düzenler';
  const fsBtn = html`<button class="btn sm" data-act="lv-fs" title="${lvIsFs() ? 'Tam ekrandan çık (Esc)' : 'Yalnız liste görünsün'}">${icon(lvIsFs() ? 'minimize' : 'maximize', 'sm')}<span class="desk-only">${lvIsFs() ? 'Tam ekrandan çık' : 'Tam ekran'}</span></button>`;
  setHTML($('#lvBar'), html`${lvEditable() ? html`<button class="lv-ib" data-act="lv-undo" title="Geri al (Ctrl+Z)" aria-label="Geri al" ${LV.undo.length ? '' : 'disabled'}>${icon('undo', 'sm')}</button><span class="lv-sep"></span>` : ''}
    <span class="lv-ref">${ref || '—'}</span><div class="lv-fx"><i>fx</i><span class="ellipsis">${v}</span><span class="lv-who">${who}</span></div>
    <span class="lv-sep"></span><button class="lv-ib" data-act="lv-zoom" data-d="-1" title="Küçült" aria-label="Küçült">−</button><span class="lv-zoom">%${Math.round(LV.Z * 100)}</span><button class="lv-ib" data-act="lv-zoom" data-d="1" title="Büyüt" aria-label="Büyüt">+</button>${fsBtn}`);
}
ACT['lv-undo'] = () => lvUndo();
ACT['lv-zoom'] = (el) => { LV.Z = Math.min(3, Math.max(0.5, Math.round((LV.Z + (+el.dataset.d) * 0.2) * 10) / 10)); lvClosePick(); lvRender(); };
ACT['lv-fs'] = () => lvToggleFs();

function lvSelect(ref, pick) {
  LV.sel = ref; lvClosePick(); lvDrawSel();
  if (LV.canEdit && LV.sheet) api('canli.presence', { id: LV.sheet.id, ref }).catch(() => {});
  if (pick && lvEditable() && LV.td[ref] && LV.td[ref].classList.contains('ed')) lvOpenPick(ref);
}
function lvCodesInUse() { const s = new Set(); LV.L.rows.forEach((r) => Object.values(LV.L.days).forEach((c) => { const v = String(lvVal(c + r)).trim(); if (v) s.add(v); })); return s; }
function lvCodes() {
  const dict = lvDict().map((d) => ({ code: d.code, label: d.kind === 'shift' ? (d.start && d.end ? `${d.start.slice(0, 5)}–${d.end.slice(0, 5)}` : (d.hours ? d.hours + ' saat' : d.label)) : (d.label || d.code), kind: d.kind || 'shift', title: d.label || d.code }));
  const known = new Set(dict.map((d) => trLower(d.code)));
  [...lvCodesInUse()].filter((c) => !known.has(trLower(c))).forEach((c) => { const i = lvCodeInfo(c); dict.push({ code: c, label: i.hours ? i.hours + ' saat' : 'Excel’deki kod', kind: i.kind, title: c }); });
  // Çalışma saatleri kod yerine saatle (08-16, 16-08, 24-08…); aynı saate denk gelen kodlar tek düğme
  const out = []; const seen = new Map();
  dict.forEach((d) => {
    const ht = d.kind === 'shift' ? lvHourText(d.code) : null;
    if (!ht) { out.push(d); return; }
    const o = seen.get(ht);
    if (o) { if (!o.names.includes(d.code)) { o.names.push(d.code); o.title = `${o.names.join(', ')} · ${o.lab}`; } return; }
    const i = lvCodeInfo(d.code);
    const n = { code: ht, label: i && i.hours ? i.hours + ' saat' : d.label, kind: 'shift', names: [d.code], lab: d.title, title: `${d.code} · ${d.title}` };
    seen.set(ht, n); out.push(n);
  });
  return out;
}
function lvOpenPick(ref) {
  lvClosePick();
  const inf = lvInfo(ref); const cur = String(lvVal(ref)).trim(); const ci = lvCodeInfo(cur); const curH = lvHourText(cur);
  const codes = lvCodes(); const curK = trLower(curH || cur);
  const btn = (d) => html`<button type="button" class="lv-cd ${trLower(d.code) === curK ? 'on' : ''} ${d.kind !== 'shift' ? 'lvz' : ''}" data-v="${d.code}" title="${d.title}">${d.code}<small>${d.label}</small></button>`;
  const el = document.createElement('div'); el.className = 'lv-pick'; el.id = 'lvPick'; el.setAttribute('role', 'dialog');
  setHTML(el, html`<div class="lv-pt">${lvShort(inf.person)} · ${lvDay(LV.ym, inf.day)}</div><div class="lv-ps">Şu an: <b>${curH || cur || 'boş'}</b>${curH && curH !== cur ? ` (${cur})` : ''}${ci && ci.hours ? ' · ' + ci.hours + ' saat' : ''}</div>
    <div class="lv-pg">Çalışma saatleri</div><div class="lv-cg">${codes.filter((d) => d.kind === 'shift').map(btn)}</div>
    <div class="lv-pg">İzin, rapor ve boş gün</div><div class="lv-cg">${codes.filter((d) => d.kind !== 'shift').map(btn)}<button type="button" class="lv-cd" data-v="">Boş<small>Nöbet yok</small></button></div>
    <div class="lv-prow"><input class="input" id="lvCust" maxlength="20" placeholder="Başka saat ya da kod: 07:30-19:30" autocomplete="off"><button type="button" class="btn sm primary" id="lvCustOk">Yaz</button></div>
    <div class="lv-hint">Kodlar birimin nöbet kodlarından gelir; “07:30-19:30” gibi yazılan her saat aralığı saatiyle sayılır.</div>`);
  document.body.appendChild(el);
  LV.pickAt = Date.now();
  if (innerWidth > 900) lvPlacePick(el, LV.td[ref].getBoundingClientRect());
  el.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => { lvSetCells([{ ref, val: b.dataset.v }]); lvClosePick(); }));
  const ok = () => { const v = $('#lvCust', el).value.trim(); if (!v) return; lvSetCells([{ ref, val: v }]); lvClosePick(); };
  $('#lvCustOk', el).addEventListener('click', ok);
  $('#lvCust', el).addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') lvClosePick(); e.stopPropagation(); });
  el.addEventListener('click', (e) => e.stopPropagation());
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
}
/** Seçici ekrandan taşmaz, sayfayı kaydırmaz: hücrenin altına, sığmazsa üstüne, o da olmazsa yanına yerleşir */
function lvPlacePick(el, r) {
  const m = 8, W = el.offsetWidth, H = Math.min(el.offsetHeight, innerHeight - 2 * m);
  let left = Math.min(Math.max(m, r.left), innerWidth - W - m), top;
  if (r.bottom + 6 + H <= innerHeight - m) top = r.bottom + 6;
  else if (r.top - 6 - H >= m) top = r.top - 6 - H;
  else { top = Math.max(m, Math.min(r.top - H / 2, innerHeight - H - m)); left = r.right + 8 + W <= innerWidth - m ? r.right + 8 : Math.max(m, r.left - W - 8); }
  top = Math.max(m, Math.min(top, innerHeight - H - m)); left = Math.max(m, Math.min(left, innerWidth - W - m));
  el.style.left = Math.round(left) + 'px'; el.style.top = Math.round(top) + 'px';
}
function lvClosePick() { const p = $('#lvPick'); if (p) p.remove(); const t = $('.lv-cellin'); if (t) t.remove(); }
function lvOpenText(ref, first) {
  lvClosePick();
  const td = LV.td[ref]; if (!td) return; const r = td.getBoundingClientRect();
  const inp = document.createElement('input'); inp.className = 'lv-cellin'; inp.maxLength = 20;
  const w = Math.max(r.width, 120);
  Object.assign(inp.style, { left: Math.min(r.left, innerWidth - w - 8) + 'px', top: r.top + 'px', width: w + 'px', height: Math.max(r.height, 28) + 'px' });
  inp.value = first !== undefined ? first : lvVal(ref);
  document.body.appendChild(inp); inp.focus({ preventScroll: true });
  let gone = false;
  const done = (save) => { if (gone) return; gone = true; if (save && inp.value.trim() !== String(lvVal(ref)).trim()) lvSetCells([{ ref, val: inp.value.trim() }]); inp.remove(); };
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
  inp.addEventListener('blur', () => done(true));
}
async function lvSetCells(changes, isUndo, prev) {
  if (!lvEditable() || !changes.length) return;
  const before = prev || changes.map((c) => ({ ref: c.ref, val: lvVal(c.ref) }));
  changes.forEach((c) => { LV.cells[c.ref] = c.val; });
  lvRefresh(changes.map((c) => c.ref)); lvDrawSel();
  if (!isUndo) { LV.undo.push(before); if (LV.undo.length > 100) LV.undo.shift(); }
  lvBusy(1);
  const sid = LV.sheet.id;
  try {
    const r = await api('canli.set', { id: sid, changes, undo: !!isUndo });
    if (LV.sheet && LV.sheet.id === sid) { lvApply(r.cells, false); LV.rev = r.rev; LV.synced = r.changed ? false : LV.synced; }
  } catch (e) { toast(e.message, 'err'); await lvPull(true); }
  lvBusy(-1);
  lvPull(true);
}
function lvUndo() { const b = LV.undo.pop(); if (b) lvSetCells(b, true); }
function lvBusy(d) {
  LV.busy = Math.max(0, LV.busy + d); const s = $('#lvSaved'); if (!s) return;
  s.hidden = false;
  const saving = LV.busy > 0;
  s.classList.toggle('busy', saving || (LV.canEdit && LV.status === 'published' && LV.synced === false));
  s.lastElementChild.textContent = saving ? 'Kaydediliyor…' : !LV.canEdit ? 'Canlı' : LV.status === 'draft' ? 'Kaydedildi · taslak' : LV.synced === false ? 'Kaydedildi · takvime işleniyor' : 'Kaydedildi · ekibe yansıdı';
}
function lvApply(next, flash) {
  const nw = next || {};
  const changed = [...new Set([...Object.keys(LV.cells), ...Object.keys(nw)])].filter((k) => (LV.cells[k] ?? null) !== (nw[k] ?? null));
  LV.cells = { ...nw };
  lvRefresh(changed);
  if (flash) changed.forEach((ref) => { const td = LV.td[ref]; if (td) { td.classList.remove('flash'); void td.offsetWidth; td.classList.add('flash'); } });
  return changed;
}

/* ---------------- canlı eşitleme ---------------- */
async function lvPull(force) {
  if (!LV.sheet) return;
  const sid = LV.sheet.id;
  let r;
  try { r = await api('canli.state', { id: sid, since: force ? -1 : LV.rev }); }
  catch (e) {
    if (e.status === 404 && LV.sheet && LV.sheet.id === sid) { toast('Bu ay yayından kaldırıldı; ekip görmüyor.'); renderCanli($('#view'), LV.rid, null); }
    return;
  }
  if (!LV.sheet || LV.sheet.id !== sid || !lvLive()) return;
  LV.pres = r.presence || []; lvDrawPres();
  LV.synced = r.synced;
  if (r.base_rev !== LV.baseRev) { // aynı aya yeni Excel yüklendi: dosya yeniden çizilir
    LV.L = r.layout || LV.L; LV.loading = true;
    try { await lvLoadFile(); LV.cells = { ...(r.cells || {}) }; LV.rev = r.rev; lvRender(); toast('Bu aya yeni Excel yüklendi; tablo güncellendi.'); } finally { LV.loading = false; }
  }
  if (r.status !== LV.status || r.kind !== LV.kind) {
    LV.status = r.status; LV.kind = r.kind;
    const m = LV.months.find((x) => x.ym === LV.ym); if (m) m.status = r.status;
    lvDrawMonths(); lvDrawBand(); lvDrawBrush(); lvRender();
  }
  if (r.same) { if (!LV.busy) lvBusy(0); return; }
  const oldRev = LV.rev; LV.rev = r.rev;
  const meId = S.me && S.me.id;
  const fresh = (r.log || []).filter((x) => x.rev > oldRev && x.uid !== meId && oldRev >= 0 && x.ref);
  if (!LV.busy) lvApply(r.cells, oldRev >= 0 && !force);
  LV.log = r.log || []; lvDrawSide();
  if (fresh.length) { const x = fresh[0]; toast(`${x.who}: ${x.person ? lvShort(x.person) + ', ' : ''}${x.day ? x.day + ' ' + LV_MON[+LV.ym.slice(5) - 1].slice(0, 3) + ' ' : ''}${x.old || 'boş'} → ${x.new || 'boş'}${fresh.length > 1 ? ` (+${fresh.length - 1} değişiklik)` : ''}`); }
  if (!LV.busy) lvBusy(0);
}
function lvDrawPres() {
  const box = $('#lvPres'); if (!box || !S.me) return;
  const ps = LV.pres;
  setHTML(box, html`${avatar(S.me.name, 'sm')}${ps.slice(0, 5).map((p) => html`<span class="lv-av" style="background:${lvColor(p.id)}" title="${p.name}">${initials(p.name)}</span>`)}
    <span class="desk-only small muted">${ps.length ? (LV.canEdit ? 'Siz ve ' + ps.map((p) => p.name).join(', ') + ' burada' : ps.map((p) => p.name).join(', ') + ' düzenliyor') : (LV.canEdit ? 'Şu an yalnız siz buradasınız' : '')}</span>`);
  if (!LV.root) return;
  LV.root.querySelectorAll('td.oth').forEach((t) => t.classList.remove('oth')); LV.root.querySelectorAll('.lv-paper .lv-tg').forEach((g) => g.remove());
  const paper = $('.lv-paper', LV.root); if (!paper) return; const pr = paper.getBoundingClientRect();
  ps.forEach((p) => {
    if (!p.editor || !p.ref || !LV.td[p.ref]) return;
    const td = LV.td[p.ref]; const col = lvColor(p.id);
    td.classList.add('oth'); td.style.setProperty('--oc', col);
    const r = td.getBoundingClientRect(); const g = document.createElement('span'); g.className = 'lv-tg'; g.textContent = p.name;
    g.style.left = (r.left - pr.left) + 'px'; g.style.top = (r.top - pr.top) + 'px'; g.style.setProperty('--oc', col);
    paper.appendChild(g);
  });
}

function lvDrawSide() {
  const box = $('#lvSide'); if (!box) return;
  const items = LV.log.slice(0, 40); const mon = LV_MON[+LV.ym.slice(5) - 1].slice(0, 3);
  const row = (x) => {
    const when = x.at ? fmtRel(x.at) : '';
    if (x.ev) return html`<div class="lv-ev"><span class="lv-av lv-sysav">${icon('check', 'sm')}</span><div class="grow"><div><b>${x.who}</b> · ${x.ev}</div><div class="tiny faint">${when}</div></div></div>`;
    const what = x.person && x.day ? `${lvShort(x.person)}, ${x.day} ${mon}` : x.ref;
    return html`<div class="lv-ev"><span class="lv-av" style="background:${lvColor(x.uid)}">${initials(x.who)}</span><div class="grow"><div><b>${x.who}</b> · ${what}</div>
      <div><span class="lv-c">${x.old || '—'}</span> → <span class="lv-c n">${x.new || '—'}</span>${x.undo ? html` <span class="tiny faint">(geri alındı)</span>` : ''}</div><div class="tiny faint">${when}</div></div>
      ${lvEditable() && x.ref ? html`<button class="btn sm" data-act="lv-revert" data-ref="${x.ref}" data-old="${x.old || ''}" title="Bu hücreyi eski değerine döndür">Geri al</button>` : ''}</div>`;
  };
  setHTML(box, html`<div class="card"><div class="lv-ch">${icon('history', 'sm')}Son değişiklikler<span>${lvLabel(LV.ym)}</span></div>
      <div class="lv-log">${items.length ? items.map(row) : html`<div class="empty small">Henüz değişiklik yok.${lvEditable() ? ' Bir nöbet hücresine tıklayıp kod seçin.' : ''}</div>`}</div></div>
    <div class="card"><div class="lv-ch">${icon('info', 'sm')}Nasıl çalışır?</div><ul class="lv-note">
      ${LV.canEdit ? html`<li>Yalnız nöbet hücreleri değişir: hücreye tıklayıp vardiyayı seçin. Ad, unvan, başlık ve diğer alanlar korunur.</li>
        <li>Kaydet düğmesi yok: her değişiklik anında kaydedilir; yayındaki ayda ekip birkaç saniyede görür, nöbeti değişen kişiye bildirim gider.</li>
        <li><b>Hızlı fırça</b>: bir kod seçip hücrelere tıklayın ya da basılı tutup sürükleyin.</li>
        <li>Saat sütunları vardiya saatlerinden ve tatillerden kendiliğinden hesaplanır.</li>
        <li><b>Excel olarak indir</b>: yüklediğiniz dosyanın aynısı; yalnız değişen hücreler yazılır.</li>
        <li>Sonraki ayı <b>Ay ekle</b> ile taslak açın; hazır olunca yayına alın.</li>`
      : html`<li>Listeyi sorumlu düzenler; değişiklikler burada anında görünür.</li><li>Üstten geçmiş ayları seçip bakabilirsiniz.</li><li>Hazırlanan ay, sorumlu yayına alana kadar görünmez.</li>`}</ul></div>`);
}
ACT['lv-revert'] = (el) => lvSetCells([{ ref: el.dataset.ref, val: el.dataset.old }]);

/* ---------------- hızlı fırça ---------------- */
function lvDrawBrush() {
  const el = $('#lvBrush'); if (!el) return;
  const on = lvEditable() && LV.L;
  el.hidden = !on; if (!on) { LV.brush = null; document.body.classList.remove('lv-painting'); return; }
  const codes = lvCodes();
  setHTML(el, html`<span class="lv-bl">${icon('brush', 'sm')}Hızlı fırça</span>
    ${codes.map((d) => html`<button type="button" class="lv-bc ${d.kind !== 'shift' ? 'lvz' : ''} ${LV.brush === d.code ? 'on' : ''}" data-act="lv-brush" data-b="${d.code}" title="${d.title} · ${d.label}">${d.code}</button>`)}
    <button type="button" class="lv-bc er ${LV.brush === '' ? 'on' : ''}" data-act="lv-brush" data-b="" title="Hücreleri boşalt">Silgi</button>
    ${LV.brush !== null ? html`<span class="lv-bh">${LV.brush === '' ? 'Silgi' : html`<b>${LV.brush}</b>`}: hücrelere tıklayın ya da basılı tutup sürükleyin</span><button type="button" class="btn sm ghost" data-act="lv-brush-x">Kapat (Esc)</button>`
      : html`<span class="lv-bh faint">Bir saat ya da izin seçin, sonra hücrelere tek tek tıklayın ya da sürükleyin</span>`}`);
}
ACT['lv-brush'] = (el) => lvSetBrush(LV.brush === el.dataset.b ? null : el.dataset.b);
ACT['lv-brush-x'] = () => lvSetBrush(null);
function lvSetBrush(v) { LV.brush = v; lvClosePick(); document.body.classList.toggle('lv-painting', v !== null); lvDrawBrush(); }
function lvPaintCell(ref) {
  if (!LV.paint || LV.paint.has(ref) || !LV.td[ref] || !LV.td[ref].classList.contains('ed') || !lvInfo(ref).day) return;
  LV.paint.set(ref, lvVal(ref)); LV.cells[ref] = LV.brush; lvRefresh([ref]);
  const td = LV.td[ref]; td.classList.remove('flash'); void td.offsetWidth; td.classList.add('flash');
}
function lvEndPaint() {
  if (!LV.paint) return;
  const prev = [...LV.paint].map(([ref, v]) => ({ ref, val: v })); LV.paint = null;
  const changed = prev.filter((p) => p.val !== LV.brush);
  if (changed.length) lvSetCells(changed.map((p) => ({ ref: p.ref, val: LV.brush })), false, changed);
  else lvRefresh(prev.map((p) => p.ref));
}
function lvBindWrap() {
  const w = $('#lvWrap'); if (!w) return;
  w.addEventListener('pointerdown', (e) => {
    LV.lastPtr = e.pointerType;
    if (LV.brush === null || e.pointerType !== 'mouse' || e.button !== 0) return;
    const td = e.target.closest('td.ed'); if (!td) return;
    e.preventDefault(); LV.paint = new Map(); lvPaintCell(td.dataset.r);
  });
  w.addEventListener('pointerover', (e) => { if (LV.paint && (e.buttons & 1)) { const td = e.target.closest('td.ed'); if (td) lvPaintCell(td.dataset.r); } });
  w.addEventListener('click', (e) => {
    const td = e.target.closest('td[data-r]');
    if (!td || !td.classList.contains('ed')) return; // yalnız nöbet hücreleri: ad, unvan, başlık, saat sütunlarında hiçbir şey açılmaz
    e.stopPropagation();
    if (LV.brush !== null) { if (LV.lastPtr !== 'mouse') { LV.paint = new Map(); lvPaintCell(td.dataset.r); lvEndPaint(); } return; }
    lvSelect(td.dataset.r, true);
  });
  // Liste kaydırılınca seçici kapanır (hücreden kopmasın); hücreye tıklamanın kendi kaydırması sayılmaz
  w.addEventListener('scroll', () => { if ($('#lvPick') && innerWidth > 900 && Date.now() - (LV.pickAt || 0) > 400) lvClosePick(); lvDrawPres(); }, { passive: true });
}
document.addEventListener('pointerup', () => { if (LV.paint) lvEndPaint(); });
addEventListener('resize', () => { if ($('#lvPick') && innerWidth > 900) lvClosePick(); });
document.addEventListener('click', (e) => { if ($('#lvPick') && !e.target.closest('#lvPick')) lvClosePick(); });

/* ---------------- tam ekran: yalnız liste, sitenin içinde ---------------- */
function lvFitWidth() { const w = $('#lvWrap').clientWidth - 24; const z = Math.floor(w / (LV.natW || 1240) * 100) / 100; if (z >= 0.8) LV.Z = Math.min(2.4, z); lvRender(); }
function lvToggleFs() {
  const sh = $('#lvSh'); if (!sh) return; lvClosePick();
  if (!lvIsFs()) { LV.zPrev = LV.Z; sh.classList.add('fs'); document.body.classList.add('lv-fsb'); requestAnimationFrame(() => { lvFitWidth(); lvDrawSel(); }); }
  else lvLeaveFs();
}
function lvLeaveFs(silent) {
  document.body.classList.remove('lv-fsb');
  const sh = $('#lvSh'); if (!sh || !sh.classList.contains('fs')) return;
  sh.classList.remove('fs'); lvClosePick();
  if (!silent) { LV.Z = LV.zPrev || LV.Z; lvRender(); lvDrawSel(); }
}

/* ---------------- indir ---------------- */
ACT['lv-dl'] = (el) => busy(el, async () => {
  try {
    const r = await api('canli.download', { id: LV.sheet.id });
    const bin = atob(r.b64); const buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = document.createElement('a'); a.href = url; a.download = r.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch (e) { toast(e.message, 'err'); }
});

/* ---------------- ay aç ---------------- */
async function lvOpenMonth(ym) {
  const m = LV.months.find((x) => x.ym === ym); if (!m) return;
  Object.assign(LV, { ym, rev: -1, sel: null, undo: [], cells: {}, sheet: null, L: null, log: [], pres: [] });
  lvSetBrush(null); lvClosePick();
  if (location.hash !== `#/canli/${LV.rid}/${ym}`) history.replaceState(null, '', `#/canli/${LV.rid}/${ym}`);
  lvDrawMonths();
  setHTML($('#lvWrap'), html`<div class="lv-loading"><span class="spinner"></span><span class="small muted">Liste yükleniyor…</span></div>`);
  $('#lvDl').disabled = true;
  if (!m.xlsx) { LV.kind = m.kind; lvEmpty('Bu ayın listesi Excel (.xlsx) dosyası değil; canlı tabloda açılamaz. Listeyi “Liste” sayfasından görebilirsiniz.'); lvDrawBand(); return; }
  LV.loading = true;
  try {
    const o = await api('canli.open', { roster_id: LV.rid, ym });
    if (LV.ym !== ym || !lvLive()) return;
    LV.sheet = o.sheet; LV.L = o.sheet.layout; LV.status = o.sheet.status; LV.kind = o.sheet.kind;
    if (!m.live) m.live = o.sheet.id;
    await lvLoadFile();
    const r = await api('canli.state', { id: LV.sheet.id, since: -1 });
    if (LV.ym !== ym || !lvLive()) return;
    LV.rev = r.rev; LV.cells = { ...(r.cells || {}) }; LV.log = r.log || []; LV.pres = r.presence || []; LV.synced = r.synced; LV.L = r.layout || LV.L;
    LV.myRow = null;
    if (!LV.canEdit && S.me && typeof nameMatcher === 'function') { const mt = nameMatcher(S.me.name); LV.myRow = LV.L.rows.find((rr) => mt(String(lvVal(LV.L.nameCol + rr)))) || null; }
    lvRender(); lvDrawBand(); lvDrawSide(); lvDrawBrush(); lvBusy(0);
    $('#lvDl').disabled = false;
    if (LV.myRow && LV.td[LV.L.nameCol + LV.myRow]) { const td = LV.td[LV.L.nameCol + LV.myRow]; const w = $('#lvWrap'); w.scrollTop = Math.max(0, td.offsetTop - w.clientHeight / 2); }
  } catch (e) {
    if (LV.ym === ym) { lvEmpty(e.message || 'Bu ay açılamadı.'); lvDrawBand(); }
  } finally { LV.loading = false; }
}

/* ---------------- klavye ---------------- */
document.addEventListener('keydown', (e) => {
  if (!lvLive() || !LV.L) return;
  if (typeof modalStack !== 'undefined' && modalStack.length) return;
  const tag = document.activeElement && document.activeElement.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (document.activeElement && document.activeElement.isContentEditable);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && lvEditable() && !typing) { e.preventDefault(); lvUndo(); return; }
  if (e.key === 'Escape' && !typing) {
    if ($('#lvPick')) { lvClosePick(); return; }
    if (LV.brush !== null) { lvSetBrush(null); return; }
    if (lvIsFs()) { lvLeaveFs(); return; }
  }
  if (!LV.sel || !lvEditable() || typing) return;
  const inf = lvInfo(LV.sel); if (!inf.day) return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
    e.preventDefault(); let d = inf.day, ri = LV.L.rows.indexOf(inf.row);
    if (e.key === 'ArrowLeft') d = Math.max(1, d - 1); if (e.key === 'ArrowRight') d = Math.min(lvDim(), d + 1);
    if (e.key === 'ArrowUp') ri = Math.max(0, ri - 1); if (e.key === 'ArrowDown') ri = Math.min(LV.L.rows.length - 1, ri + 1);
    const ref = LV.L.days[d] + LV.L.rows[ri]; lvSelect(ref, false);
    const td = LV.td[ref]; if (td && td.scrollIntoView) td.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return;
  }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); lvSetCells([{ ref: LV.sel, val: '' }]); return; }
  if (e.key === 'Enter') { e.preventDefault(); lvOpenPick(LV.sel); return; }
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); lvOpenText(LV.sel, e.key); }
});

NM_EXT.audit['canli.publish'] = 'Canlı tabloyu yayına aldı';
NM_EXT.audit['canli.unpublish'] = 'Canlı tabloyu yayından kaldırdı';
NM_EXT.audit['canli.addmonth'] = 'Canlı tabloya ay ekledi';
NM_EXT.audit['canli.delete'] = 'Canlı tablo taslağını sildi';
