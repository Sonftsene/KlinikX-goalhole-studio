/* dupcii — Birim sorunları (5.9.4): arıza, eksik malzeme ve sorun bildirimi (inc/mod_sorun.php)
   Ana sayfada küçük durum panosu (sayaç düğmeleri + en acil tek satır), takip sayfası (süzgeçler, gün gün),
   tarihli arşiv (ay, arama, Excel), kolay ekleme penceresi (benzer bildirime "Ben de"), düzenleme, bildiren atama. */
'use strict';

NM_EXT.routes.sorun = (view, r) => isPage(view, r[1]);
NM_EXT.nav.push({ sec: 'genel', mod: 'sorun', href: '#/sorun', icon: 'alert', label: 'Birim sorunları', match: (r) => r[0] === 'sorun', count: () => S.issues_open || 0 });
NM_EXT.notif.issue = ['rose', 'alert'];
Object.assign(NM_EXT.audit, { 'issue.add': 'Birim sorunu bildirdi', 'issue.status': 'Birim sorununun durumunu değiştirdi', 'issue.delete': 'Birim sorununu sildi' });
// Varsayılan yeri: ana sayfanın üstünde, kısayolların hemen üstü (5.9.8); kişi Ana sayfam’dan başka bölüme taşıyabilir
NM_EXT.homeCards.push({ id: 'sorun', mod: 'sorun', title: 'Birim durumu (arıza, eksik malzeme, sorun)', icon: 'alert', order: 3, place: 'hero', before: 'chips', render: (el) => isHomeCard(el) });

const IS_KIND = { ariza: ['Arıza', 'alert'], malzeme: ['Eksik malzeme', 'clipboard'], sorun: ['Diğer sorun', 'chat'] };
const IS_ST = { ariza: ['Arızada', 'Serviste', 'Çözüldü'], malzeme: ['Eksik', 'Temin bekliyor', 'Temin edildi'], sorun: ['Bildirildi', 'İlgileniliyor', 'Çözüldü'] };
const IS_ST_I = { open: 0, wait: 1, done: 2 };
// Süzgeçler: anahtar, ad, sayı anahtarı, eşleşme
const IS_F = [
  ['acik', 'Açık', 'open', () => true],
  ['ariza', 'Arızada', 'ariza', (x) => x.kind === 'ariza'],
  ['malzeme', 'Eksik malzeme', 'malzeme', (x) => x.kind === 'malzeme' && x.status === 'open'],
  ['temin', 'Temin bekliyor', 'temin', (x) => x.kind === 'malzeme' && x.status === 'wait'],
  ['sorun', 'Sorun', 'sorun', (x) => x.kind === 'sorun'],
];
const IS = { f: 'acik', data: null, arch: null, month: '', q: '' };

/** Kaydın renk sınıfı: arıza kırmızı, eksik malzeme turuncu, temin bekliyor sarı, sorun mor, kapanan yeşil */
function isTone(x) { return x.status === 'done' ? 'done' : x.kind === 'malzeme' ? (x.status === 'wait' ? 'temin' : 'malzeme') : x.kind; }
function isStLabel(x, st) { return IS_ST[x.kind][IS_ST_I[st || x.status]]; }
function isWhen(s) { const d = parseDT(s); if (!d) return ''; const t = new Date(); const y = new Date(t.getTime() - DAY_MS);
  return (ymd(d) === ymd(t) ? 'bugün ' : ymd(d) === ymd(y) ? 'dün ' : `${d.getDate()} ${TR_MONTHS_S[d.getMonth()]} `) + hm(d); }
function isDur(a, b) { const x = parseDT(a), y = parseDT(b); if (!x || !y) return ''; const m = Math.max(0, Math.round((y - x) / 60000));
  return m < 60 ? `${m} dk` : m < 48 * 60 ? `${Math.round(m / 60)} sa` : `${Math.round(m / 1440)} gün`; }
function isSetOpen(c) { if (!c) return; const n = c.open || 0; if (S.issues_open !== n) { S.issues_open = n; if (typeof renderNav === 'function') renderNav(); } }
function isRefresh() {
  const h = $('.home-ext-sorun'); if (h) isHomeCard(h);
  if ($('#isBody')) isLoad();
}

/* ---------------- Ana sayfa: küçük durum panosu ---------------- */
async function isHomeCard(el) {
  let r;
  try { r = await api('issue.summary'); } catch (e) { el.innerHTML = ''; return; }
  const c = r.counts; isSetOpen(c); if (r.video_mb != null) IS.vmb = r.video_mb;
  const chips = [...IS_F.slice(1).map(([k, l, ck]) => html`<a class="is-chip is-t-${k} ${c[ck] ? '' : 'zero'}" href="#/sorun/${k}"><b>${c[ck] || 0}</b><span>${l}</span></a>`),
    html`<a class="is-chip is-t-done ${c.done_month ? '' : 'zero'}" href="#/sorun/arsiv" title="Bu ay kapanan (çözülen / temin edilen)"><b>${c.done_month || 0}</b><span>Arşiv</span></a>`];
  const tops = r.tops || (r.top ? [r.top] : []);
  const more = (c.open || 0) - tops.length;
  setHTML(el, html`<div class="card is-board">
    <div class="is-bh"><h3><a href="#/sorun">${icon('alert', 'sm')} Birim durumu</a></h3>
      <a class="is-more" href="#/sorun">Takip ve arşiv ${icon('chevR', 'sm')}</a>
      ${r.cfg ? html`<button class="btn ghost icon sm is-cfgb" data-act="is-cfg" aria-label="Birim sorunları ayarları" title="Ana ekranda kaç bildirim görünsün">${icon('sliders', 'sm')}</button>` : ''}
      <button class="btn sm primary" data-act="is-new">${icon('plus', 'sm')}<span>Bildir</span></button></div>
    <div class="is-chips">${chips}</div>
    ${tops.map((t) => html`<a class="is-top is-t-${isTone(t)}" href="#/sorun/${t.id}"><span class="is-dot"></span>
      <span class="grow is-top-t"><span class="is-top-h"><b>${t.title}</b>${t.place ? html`<span class="is-plb">${icon('mapPin', 'sm')}${t.place}</span>` : ''}</span>
        ${t.note ? html`<span class="is-top-n">${t.note}</span>` : ''}
        <em>${isStLabel(t)} · ${t.by_name} · ${isWhen(t.created_at)}${t.joins ? ` · ${t.joins} kişi daha` : ''}${t.photos && t.photos.length ? ` · ${t.photos.length} fotoğraf` : ''}${t.videos && t.videos.length ? ` · ${t.videos.length} video` : ''}</em></span>${icon('chevR', 'sm')}</a>`)}
    ${more > 0 && tops.length ? html`<a class="is-morel" href="#/sorun">${more} bildirim daha ${icon('chevR', 'sm')}</a>` : ''}
  </div>`);
}

/* ---------------- Takip sayfası ---------------- */
async function isPage(view, sub) {
  if (sub && /^\d+$/.test(sub)) { IS.f = 'acik'; IS.openId = +sub; }
  else { IS.f = sub === 'arsiv' || IS_F.some((f) => f[0] === sub) ? sub : 'acik'; IS.openId = null; }
  setHTML(view, html`<div class="page-head"><div class="grow"><h1>Birim sorunları</h1><p class="small muted">Arıza, eksik malzeme ve diğer sorunlar. Birimdeki herkes görür, bildirir ve “Ben de” ile ortak olur.</p></div>
      <button class="btn ghost icon hidden" id="isCfgBtn" data-act="is-cfg" aria-label="Ayarlar" title="Ayarlar: ana ekranda kaç bildirim, bildirimler kime gitsin">${icon('sliders', 'sm')}</button>
      <button class="btn primary" data-act="is-new">${icon('plus', 'sm')}<span>Bildir</span></button></div>
    <div class="is-tabs" id="isTabs"></div><div id="isBody"><div class="empty"><div class="spinner"></div></div></div>`);
  const gone = routeGone();
  await isLoad();
  if (IS.openId && !gone()) isDetail(IS.openId);
}
async function isLoad() {
  const body = $('#isBody'); if (!body) return;
  try {
    if (IS.f === 'arsiv') IS.arch = await api('issue.list', { view: 'done', month: IS.month, q: IS.q });
    else IS.data = await api('issue.list', { view: 'open' });
  } catch (e) { setHTML(body, html`<div class="card empty"><p class="small">${e.message}</p></div>`); return; }
  const d = IS.f === 'arsiv' ? IS.arch : IS.data;
  isSetOpen(d.counts);
  IS.places = d.places || []; IS.manage = !!d.manage; IS.ntf = d.ntf || null; if (d.video_mb != null) IS.vmb = d.video_mb;
  const cb = $('#isCfgBtn'); if (cb) cb.classList.toggle('hidden', !IS.ntf);
  isTabs(d.counts);
  if (IS.f === 'arsiv') return isDrawArch();
  isDrawOpen();
}
function isTabs(c) {
  const t = $('#isTabs'); if (!t) return;
  setHTML(t, html`${IS_F.map(([k, l, ck]) => html`<a class="is-tab is-t-${k} ${IS.f === k ? 'on' : ''}" href="#/sorun/${k === 'acik' ? '' : k}"><span>${l}</span><em>${c[ck] || 0}</em></a>`)}
    <a class="is-tab ${IS.f === 'arsiv' ? 'on' : ''}" href="#/sorun/arsiv">${icon('history', 'sm')}<span>Arşiv</span>${c.done_month ? html`<em>${c.done_month}</em>` : ''}</a>`);
}
/** Gün başlıklarıyla gruplu liste */
function isGroup(items, key) {
  const out = []; let last = '';
  items.forEach((x) => { const d = String(x[key] || '').slice(0, 10); if (d !== last) { last = d; out.push(html`<div class="is-day">${dateLabel(d)}</div>`); } out.push(isCard(x)); });
  return out;
}
function isDrawOpen() {
  const f = IS_F.find((x) => x[0] === IS.f) || IS_F[0];
  const items = IS.data.items.filter(f[3]);
  setHTML($('#isBody'), items.length ? html`<div class="is-list">${isGroup(items, 'created_at')}</div>`
    : html`<div class="card empty"><div class="e-ico">${icon('checkCircle', 'lg')}</div><h3>${IS.f === 'acik' ? 'Açık sorun yok' : 'Bu süzgeçte kayıt yok'}</h3><p class="small muted">Bir arıza, eksik malzeme ya da sorun gördüğünüzde “Bildir”e dokunun.</p></div>`);
}
function isCard(x) {
  const done = x.status === 'done';
  const joinBtn = !done && !x.mine ? html`<button class="is-me ${x.joined ? 'on' : ''}" data-act="is-join" data-id="${x.id}" title="${x.join_names.join(', ')}">${x.joined ? icon('check', 'sm') : icon('plus', 'sm')}<span>Ben de</span>${x.joins ? html`<b>${x.joins}</b>` : ''}</button>`
    : x.joins ? html`<span class="is-me ro" title="${x.join_names.join(', ')}">${icon('users', 'sm')}<b>${x.joins}</b></span>` : '';
  return html`<div class="card is-card is-t-${isTone(x)}" data-id="${x.id}">
    <div class="is-ch"><span class="is-st"><i></i>${x.label}</span><span class="is-kind">${icon(IS_KIND[x.kind][1], 'sm')}${IS_KIND[x.kind][0]}</span>${joinBtn}</div>
    <a class="is-tt" href="#/sorun/${x.id}" data-act="is-open" data-id="${x.id}">${x.title}${x.place ? html`<span> · ${x.place}</span>` : ''}</a>
    ${x.note ? html`<div class="is-note">${x.note}</div>` : ''}
    ${(x.photos && x.photos.length) || (x.videos && x.videos.length) ? html`<div class="is-ph">${(x.photos || []).map((p, i) => html`<button type="button" class="is-th" data-act="is-photo" data-id="${x.id}" data-i="${i}" aria-label="Fotoğrafı büyüt"><img src="${p.url}" alt="" loading="lazy"></button>`)}${(x.videos || []).map((v, i) => html`<button type="button" class="is-th is-vt" data-act="is-video" data-id="${x.id}" data-i="${i}" aria-label="Videoyu oynat"><video src="${v.url}#t=0.5" preload="metadata" muted playsinline tabindex="-1"></video><span class="is-vt-ic">${raw(DP_I.play)}</span><span class="is-vt-s">${isMB(v.size)}</span></button>`)}</div>` : ''}
    <div class="is-who">Bildiren <b>${x.by_name}</b> · ${isWhen(x.created_at)}${done ? html` · Kapatan <b>${x.closed_name || ''}</b> · ${isWhen(x.closed_at)} · ${isDur(x.created_at, x.closed_at)} sürdü` : ''}</div>
    ${x.joins ? html`<div class="is-who">Ben de: ${x.join_names.join(', ')}</div>` : ''}
    ${done && x.close_note ? html`<div class="is-note">${icon('check', 'sm')} ${x.close_note}</div>` : ''}
    ${x.can ? html`<div class="is-acts">${done
      ? html`<button class="btn sm" data-act="is-st" data-id="${x.id}" data-s="open">Yeniden aç</button>`
      : html`${x.status === 'open' ? html`<button class="btn sm" data-act="is-st" data-id="${x.id}" data-s="wait">${isStLabel(x, 'wait')}</button>` : html`<button class="btn sm" data-act="is-st" data-id="${x.id}" data-s="open">${isStLabel(x, 'open')}</button>`}
        <button class="btn sm is-ok" data-act="is-close" data-id="${x.id}">${icon('check', 'sm')}<span>${isStLabel(x, 'done')}</span></button>`}
      <button class="btn sm ghost icon" data-act="is-menu" data-id="${x.id}" aria-label="Diğer">${icon('more', 'sm')}</button></div>` : ''}
  </div>`;
}
function isFind(id) {
  return [...((IS.data && IS.data.items) || []), ...((IS.arch && IS.arch.items) || [])].find((x) => x.id === id);
}
function isPut(item) {
  [IS.data, IS.arch].forEach((d) => { if (!d) return; const i = d.items.findIndex((x) => x.id === item.id); if (i >= 0) d.items[i] = item; });
  const el = $(`.is-card[data-id="${item.id}"]`); if (el) el.outerHTML = fmtVal(isCard(item));
}

/* ---------------- Arşiv ---------------- */
function isMonthName(m) { const [y, mo] = m.split('-'); return `${TR_MONTHS[+mo - 1]} ${y}`; }
function isDrawArch() {
  const d = IS.arch;
  const months = d.months || [];
  if (!IS.month) IS.month = months[0] || ymd(new Date()).slice(0, 7);
  setHTML($('#isBody'), html`<div class="is-arch-bar">
      <select class="input" data-change="is-month">${months.map((m) => html`<option value="${m}" ${m === IS.month ? raw('selected') : ''}>${isMonthName(m)}</option>`)}</select>
      <input class="input" type="search" placeholder="Ara: başlık, yer, kişi" value="${IS.q}" data-input="is-q">
      <button class="btn" data-act="is-xlsx">${icon('download', 'sm')}<span>Excel</span></button></div>
    ${d.items.length ? html`<div class="is-list">${isGroup(d.items, 'closed_at')}</div>` : html`<div class="card empty"><p class="small muted">${IS.q ? 'Aramaya uyan kapanmış bildirim yok.' : 'Bu ay kapanan bildirim yok.'}</p></div>`}`);
}
CHANGE['is-month'] = (el) => { IS.month = el.value; isLoad(); };
let isQT = null;
CHANGE['is-q'] = (el) => { clearTimeout(isQT); isQT = setTimeout(() => { IS.q = el.value.trim(); isLoad().then(() => { const i = $('[data-input=is-q]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }); }, 350); };
ACT['is-xlsx'] = async () => {
  const d = IS.arch; if (!d || !d.items.length) return toast('Bu ayda dışa aktarılacak kayıt yok', 'err');
  try {
    await loadVendor('exceljs');
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Kapanan bildirimler', { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.addRow(['Tür', 'Durum', 'Başlık', 'Yer', 'Bildiren', 'Bildirim zamanı', 'Kapatan', 'Kapanış zamanı', 'Süre', 'Ben de', 'Kapanış notu', 'Not']).font = { bold: true };
    d.items.forEach((x) => ws.addRow([IS_KIND[x.kind][0], x.label, x.title, x.place, x.by_name, fmtDateTime(x.created_at), x.closed_name || '', fmtDateTime(x.closed_at), isDur(x.created_at, x.closed_at), x.joins, x.close_note, x.note]));
    [12, 14, 40, 16, 20, 18, 20, 18, 10, 8, 30, 30].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    const buf = await wb.xlsx.writeBuffer();
    downloadBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `birim-sorunlari-${IS.month}.xlsx`);
  } catch (e) { toast('Excel dosyası hazırlanamadı. Sayfayı yenileyip tekrar deneyin.', 'err'); }
};

/* ---------------- Ayrıntı (geçmiş) ---------------- */
async function isDetail(id) {
  let r;
  try { r = await api('issue.get', { id }); } catch (e) { toast(e.message, 'err'); return; }
  const x = r.item;
  IS.detail = x;
  openModal({ title: x.title, body: html`${isCard(x)}
    <h4 class="is-lh">${icon('history', 'sm')} Geçmiş</h4>
    <div class="is-log">${x.log.map((l) => html`<div><b>${l.by}</b> ${l.what}<span>${fmtDateTime(l.at)}</span></div>`)}</div>` });
}
ACT['is-open'] = (el, e) => { if (e) e.preventDefault(); isDetail(+el.dataset.id); };

/* ---------------- İşlemler ---------------- */
ACT['is-join'] = async (el) => {
  try { const r = await api('issue.join', { id: +el.dataset.id }); isPut(r.item); $$(`.overlay .is-card[data-id="${r.item.id}"]`).forEach((c) => { c.outerHTML = fmtVal(isCard(r.item)); }); toast(r.item.joined ? 'Bildirime ortak oldunuz' : 'Ortaklıktan çıktınız'); const h = $('.home-ext-sorun'); if (h) isHomeCard(h); }
  catch (e) { toast(e.message, 'err'); }
};
async function isSetStatus(id, status, note) {
  const r = await api('issue.status', { id, status, note: note || '' });
  isSetOpen(r.counts);
  $$('.overlay').forEach((o) => { if (o.querySelector(`.is-card[data-id="${id}"]`)) { const b = o.querySelector('[data-act=close-modal]'); if (b) b.click(); } });
  isRefresh();
  return r.item;
}
ACT['is-st'] = async (el) => {
  try { const it = await isSetStatus(+el.dataset.id, el.dataset.s); toast(`Durum: ${it.label}`); } catch (e) { toast(e.message, 'err'); }
};
ACT['is-close'] = (el) => {
  const x = isFind(+el.dataset.id) || { kind: 'sorun', id: +el.dataset.id, title: '' };
  const lbl = isStLabel(x, 'done');
  const m = openModal({ title: `${lbl} olarak kapat`, size: 'narrow', body: html`<form class="stack" data-form="is-close" id="isCloseF">
      <p class="small muted" style="margin:0">${x.title}</p>
      <div class="field"><label>Ne yapıldı? (isteğe bağlı)</label><input class="input" name="note" maxlength="300" placeholder="${x.kind === 'malzeme' ? 'ör. depodan 2 kutu geldi' : 'ör. teknik servis kartı değiştirdi'}"></div>
      <p class="tiny faint" style="margin:0">Bildiren ve “Ben de” diyenlere haber gider. Kapanan bildirim arşive geçer; adınız “Kapatan” olarak yazılır.</p>
      <div class="form-error hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" form="isCloseF" type="submit">${icon('check', 'sm')}<span>${lbl}</span></button>` });
  FORMS['is-close'] = (f) => submitForm(f, async (d) => { await isSetStatus(x.id, 'done', d.note); m.close(); toast(`${lbl} olarak kapatıldı`); });
};
ACT['is-menu'] = (el) => {
  const x = isFind(+el.dataset.id); if (!x) return;
  openMenu(el, [
    { id: 'h', icon: 'history', label: 'Geçmiş', run: () => isDetail(x.id) },
    { id: 'e', icon: 'edit', label: 'Düzenle', run: () => isForm(x) },
    '-',
    { id: 'd', icon: 'trash', label: 'Sil', danger: true, run: async () => {
      if (!(await confirmDialog({ title: 'Bildirim silinsin mi?', text: `“${x.title}” ve geçmişi kalıcı olarak silinir; arşivde de görünmez. Sorun giderildiyse silmek yerine kapatın.`, ok: 'Sil', danger: true }))) return;
      try { const r = await api('issue.delete', { id: x.id }); isSetOpen(r.counts); isRefresh(); toast('Silindi'); } catch (e) { toast(e.message, 'err'); }
    } },
  ]);
};

/* ---------------- Bildirim ayarı (yönetici) ---------------- */
ACT['is-cfg'] = async () => {
  if (!IS.ntf) { try { const d = await api('issue.list', { view: 'open' }); IS.ntf = d.ntf || null; } catch (e) { /* */ } }
  const n = IS.ntf || { new: 'staff', close: true, home: 3 };
  const hn = n.home == null ? 3 : n.home;
  const m = openModal({ title: 'Birim sorunları ayarları', size: 'narrow', body: html`<form class="stack" data-form="is-cfg" id="isCfgF">
      <div class="field"><label>Ana ekranda kaç bildirim görünsün</label>
        <select class="input" name="home">${[0, 1, 2, 3, 4, 5, 6, 8, 10].map((k) => html`<option value="${k}" ${k === hn ? raw('selected') : ''}>${k === 0 ? 'Hiçbiri (yalnız sayaçlar)' : k + ' bildirim' + (k === 3 ? ' (varsayılan)' : '')}</option>`)}</select>
        <div class="tiny faint">En acilden başlayarak (önce arızalar), yeri ve notuyla birlikte. Birimdeki herkesin ana ekranında geçerli.</div></div>
      <div class="field"><label>Yeni sorun bildirildiğinde</label>
        ${[['staff', 'Yönetici ve sorumlulara', 'Önerilen'], ['all', 'Birimdeki herkese', 'Kalabalık birimde çok bildirim olur'], ['none', 'Kimseye', 'Yalnız ana sayfadaki panoda ve Birim sorunları sayfasında görünür']].map(([k, l, h]) => html`
        <label class="pick" style="border:1px solid var(--border);border-radius:10px"><input type="radio" name="new" value="${k}" ${n.new === k ? raw('checked') : ''}><div><div class="small"><b>${l}</b></div><div class="tiny faint">${h}</div></div></label>`)}</div>
      <label class="switch"><input type="checkbox" name="close" ${n.close ? raw('checked') : ''}><span class="track"></span><span class="s-text"><b>Kapanınca bildirene ve “Ben de” diyenlere haber ver</b><span>Kapalıysa kapanış yalnız arşive yazılır</span></span></label>
      <p class="tiny faint" style="margin:0">Herkes kendi telefonunda Hesabım › Bildirimler › “Birim sorunları”ndan bu bildirimleri ayrıca kapatabilir.</p>
      <div class="form-error hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" form="isCfgF" type="submit">Kaydet</button>` });
  FORMS['is-cfg'] = (f) => submitForm(f, async (d) => { const r = await api('issue.cfg', { new: d.new, close: !!d.close, home: +d.home }); IS.ntf = r.ntf; m.close(); toast('Ayarlar kaydedildi'); isRefresh(); });
};

/* ---------------- Ekleme / düzenleme penceresi ---------------- */
// Bildir: takip sayfasında açık süzgece göre tür ve durum hazır gelir (ör. Temin bekliyor sekmesinde Eksik malzeme + Temin bekliyor)
const IS_PRE = { ariza: ['ariza', 'open'], malzeme: ['malzeme', 'open'], temin: ['malzeme', 'wait'], sorun: ['sorun', 'open'] };
ACT['is-new'] = async (el) => {
  const pre = el && el.closest('.page-head') ? IS_PRE[IS.f] : null;
  if (IS.vmb == null) { try { const r = await api('issue.summary'); IS.vmb = r.video_mb; } catch (e) { /* video alanı çıkmaz */ } } // video sınırı henüz bilinmiyorsa
  isForm(null, pre);
};
function isTone2(kind, st) { return st === 'done' ? 'done' : st === 'wait' && kind === 'malzeme' ? 'temin' : kind; }
function isStsHtml(kind, st) {
  return ['open', 'wait', 'done'].map((s) => html`<label class="is-sp is-t-${isTone2(kind, s)}"><input type="radio" name="status" value="${s}" ${s === st ? raw('checked') : ''}><span>${IS_ST[kind][IS_ST_I[s]]}${s === 'done' ? html`<em>arşive</em>` : ''}</span></label>`);
}
CHANGE['is-kind'] = (el) => { const b = $('#isSts'); if (!b) return; const cur = (el.form.querySelector('[name=status]:checked') || {}).value || 'open'; setHTML(b, isStsHtml(el.value, cur)); };
function isForm(x, pre) {
  const edit = !!x;
  const kind = x ? x.kind : pre ? pre[0] : 'ariza';
  const st0 = pre ? pre[1] : 'open';
  const manage = edit ? IS.manage : (IS.manage || isAdmin() || canManage('sorun'));
  const people = (S.people || []).filter((p) => p.status === undefined || p.status === 'active').slice().sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const places = IS.places || [];
  const m = openModal({ title: edit ? 'Bildirimi düzenle' : 'Sorun bildir', body: html`<form class="stack is-form" data-form="is-save" id="isSaveF">
      ${edit ? '' : html`<p class="small muted" style="margin:0">Birimdeki herkes görür. Adınız, tarih ve saat bildirimde yazar.</p>`}
      <div class="is-kinds" role="radiogroup" aria-label="Tür">${Object.entries(IS_KIND).map(([k, [l, ic]]) => html`<label class="is-kd is-t-${k === 'malzeme' ? 'malzeme' : k}"><input type="radio" name="kind" value="${k}" ${k === kind ? raw('checked') : ''} ${edit ? '' : raw('data-change="is-kind"')}><span>${icon(ic)}${l}</span></label>`)}</div>
      ${edit ? '' : html`<div class="field"><label>Durum</label><div class="is-sts" id="isSts" role="radiogroup" aria-label="Durum">${isStsHtml(kind, st0)}</div>
        <div class="tiny faint">Çoğunlukla ilk seçenek. Servise gönderilmiş ya da temini istenmişse ikincisini, giderilmiş bir sorunu kayda geçirmek için son seçeneği (doğrudan arşive) seçin.</div></div>`}
      <div class="field"><label>Ne oldu?</label><input class="input" name="title" maxlength="140" required value="${x ? x.title : ''}" placeholder="ör. Defibrilatör şarj olmuyor" data-input="is-sim" autocomplete="off"></div>
      <div id="isSim"></div>
      <div class="field"><label>Yer (isteğe bağlı)</label><input class="input" name="place" maxlength="60" value="${x ? x.place : ''}" placeholder="ör. Yatak 3, ilaç odası" list="isPlaces">
        ${places.length ? html`<div class="is-pl">${places.map((p) => html`<button type="button" class="is-plc" data-act="is-place" data-v="${p}">${p}</button>`)}</div>` : ''}</div>
      <div class="field"><label>Not (isteğe bağlı)</label><textarea class="input" name="note" rows="2" maxlength="1000" placeholder="Ayrıntı, kime haber verildi…">${x ? x.note : ''}</textarea></div>
      <div class="field"><label>Fotoğraf (isteğe bağlı, en çok 3)</label>
        <div class="is-up"><div class="is-ph" id="isPh"></div>
          <label class="btn sm is-upb">${icon('camera', 'sm')}<span>Fotoğraf çek</span><input type="file" accept="image/*" capture="environment" data-change="is-ph-add" data-nodirty hidden></label>
          <label class="btn sm is-upb">${icon('image', 'sm')}<span>Galeriden</span><input type="file" accept="image/*" multiple data-change="is-ph-add" data-nodirty hidden></label></div>
        <div class="tiny faint">Arızalı cihazı ya da eksik malzemeyi çekin. Hasta, hasta adı ya da ekranda hasta bilgisi görünmesin.</div></div>
      ${IS.vmb ? html`<div class="field"><label>Video (isteğe bağlı, en çok 2 · en fazla ${IS.vmb} MB)</label>
        <div class="is-vds" id="isVd"></div>
        <label class="btn sm is-upv">${icon('play', 'sm')}<span>Galeriden video</span><input type="file" accept="video/*" data-change="is-vd-add" data-nodirty hidden></label>
        <div class="tiny faint">Kalitesi bozulmadan, parça parça yüklenir; siz formu doldururken yükleme sürer. Telefonda 1080p kayıt yeterlidir (4K dosyayı çok büyütür).</div></div>` : ''}
      ${manage && people.length ? html`<div class="field"><label>Bildiren</label><select class="input" name="by_id">
          ${edit ? '' : html`<option value="">${S.me.sa_virtual ? 'Kişi seçin' : 'Ben (' + S.me.name + ')'}</option>`}
          ${people.map((p) => html`<option value="${p.id}" ${edit ? (p.name === x.by_name ? raw('selected') : '') : ''}>${p.name}</option>`)}</select>
        <div class="tiny faint">Sorunu size sözlü ileten kişiyi seçebilirsiniz; adı bildiren olarak yazılır ve ona da haber gider.</div></div>` : ''}
      <p class="tiny faint" style="margin:0">${icon('lock', 'sm')} Hasta adı ya da kimlik bilgisi yazmayın; gerekirse yatak numarası yeterli.</p>
      <div class="form-error hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" form="isSaveF" type="submit">${edit ? 'Kaydet' : 'Bildir'}</button>` });
  const t = $('[name=title]', m.el); if (t && !edit) setTimeout(() => t.focus(), 50);
  IS.simSkip = edit ? x.id : 0;
  IS.ph = { keep: edit ? (x.photos || []).slice() : [], add: [] };
  isPhDraw();
  IS.vd = { keep: edit ? (x.videos || []).slice() : [], add: [] };
  isVdDraw();
  FORMS['is-save'] = (f) => submitForm(f, async (d) => {
    // Video yüklemesi sürüyorsa bitmesi beklenir (pencere açık kalır, ilerleme görünür)
    const vAdd = IS.vd.add.filter((v) => !v.gone);
    if (vAdd.some((v) => !v.id && !v.err)) { toast('Video yükleniyor; bitince kaydedilecek'); await Promise.all(vAdd.map((v) => v.pr.catch(() => null))); }
    if (vAdd.some((v) => v.err)) throw new Error('Bir video yüklenemedi. Çıkarıp yeniden ekleyin.');
    const p = { kind: d.kind, title: d.title, place: d.place, note: d.note, by_id: d.by_id ? +d.by_id : null, keep: IS.ph.keep.map((k) => k.f), photos: IS.ph.add,
      keep_v: IS.vd.keep.map((v) => v.f), videos: vAdd.map((v) => v.id) };
    if (edit) { const r = await api('issue.edit', Object.assign(p, { id: x.id })); isPut(r.item); m.close(); toast('Kaydedildi'); isRefresh(); return; }
    p.status = d.status || 'open';
    const r = await api('issue.add', p);
    isSetOpen(r.counts); m.close(); toast(p.status === 'done' ? 'Kaydedildi; arşive eklendi.' : 'Bildirildi. Birimdeki herkes görebilir.'); isRefresh();
  });
}
/* Fotoğraflar: tarayıcıda küçültülür (en uzun kenar 1600 px, JPEG ~1 MB) */
function isShrink(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) return reject(new Error('Yalnız fotoğraf eklenebilir.'));
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      let q = 0.82; let d = cv.toDataURL('image/jpeg', q);
      while (d.length > 1400000 && q > 0.4) { q -= 0.12; d = cv.toDataURL('image/jpeg', q); }
      resolve(d);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Fotoğraf açılamadı.')); };
    img.src = url;
  });
}
function isPhDraw() {
  const box = $('#isPh'); if (!box || !IS.ph) return;
  const all = [...IS.ph.keep.map((p, i) => ({ src: p.url, k: 'keep', i })), ...IS.ph.add.map((d, i) => ({ src: d, k: 'add', i }))];
  setHTML(box, all.map((p) => html`<span class="is-th"><img src="${p.src}" alt=""><button type="button" class="is-thx" data-act="is-ph-del" data-k="${p.k}" data-i="${p.i}" aria-label="Fotoğrafı çıkar">${icon('x', 'sm')}</button></span>`));
  const full = all.length >= 3;
  $$('.is-upb').forEach((b) => b.classList.toggle('hidden', full));
}
CHANGE['is-ph-add'] = async (el) => {
  const files = [...(el.files || [])];
  el.value = '';
  if (!IS.ph) return;
  for (const f of files) {
    if (IS.ph.keep.length + IS.ph.add.length >= 3) { toast('En çok 3 fotoğraf eklenebilir', 'err'); break; }
    try { IS.ph.add.push(await isShrink(f)); } catch (e) { toast(e.message, 'err'); }
  }
  isPhDraw();
};
ACT['is-ph-del'] = (el) => { if (!IS.ph) return; IS.ph[el.dataset.k].splice(+el.dataset.i, 1); isPhDraw(); };
ACT['is-photo'] = (el) => {
  const x = isFind(+el.dataset.id) || IS.detail;
  if (!x || !x.photos) return;
  let i = +el.dataset.i;
  const m = openModal({ title: x.title, size: 'wide', body: html`<div class="is-big"><img id="isBig" src="${x.photos[i].url}" alt="">
    ${x.photos.length > 1 ? html`<div class="row" style="justify-content:center;gap:8px;margin-top:10px"><button class="btn sm" data-nav="-1">${icon('chevL', 'sm')}</button><span class="small" id="isBigN">${i + 1} / ${x.photos.length}</span><button class="btn sm" data-nav="1">${icon('chevR', 'sm')}</button></div>` : ''}</div>` });
  m.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-nav]'); if (!b) return;
    i = (i + +b.dataset.nav + x.photos.length) % x.photos.length;
    $('#isBig', m.el).src = x.photos[i].url; $('#isBigN', m.el).textContent = `${i + 1} / ${x.photos.length}`;
  });
};

/* Video: seçilir seçilmez parça parça yüklenmeye başlar (dosya küçültülmez, kalite korunur) */
function isMB(b) { return b >= 1048576 ? (b / 1048576).toFixed(b >= 104857600 ? 0 : 1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
function isVdDraw() {
  const box = $('#isVd'); if (!box || !IS.vd) return;
  const rows = [...IS.vd.keep.map((v, i) => ({ k: 'keep', i, name: 'Video ' + (i + 1), size: v.size, done: true })),
    ...IS.vd.add.map((v, i) => ({ k: 'add', i, name: v.name, size: v.size, done: !!v.id, err: v.err, p: v.p, gone: v.gone })).filter((v) => !v.gone)];
  setHTML(box, rows.map((v) => html`<div class="is-vd ${v.err ? 'err' : ''}" data-k="${v.k}" data-i="${v.i}">${icon('play', 'sm')}
    <span class="grow"><b>${v.name}</b><em>${isMB(v.size)} · ${v.err ? 'yüklenemedi' : v.done ? 'hazır' : html`yükleniyor <span class="is-vdp">%${Math.floor((v.p || 0) * 100)}</span>`}</em>
      ${v.done || v.err ? '' : html`<i class="is-vbar"><i style="width:${Math.floor((v.p || 0) * 100)}%"></i></i>`}</span>
    <button type="button" class="is-thx" data-act="is-vd-del" data-k="${v.k}" data-i="${v.i}" aria-label="Videoyu çıkar">${icon('x', 'sm')}</button></div>`));
  const n = rows.length;
  $$('.is-upv').forEach((b) => b.classList.toggle('hidden', n >= 2));
}
CHANGE['is-vd-add'] = (el) => {
  const f = el.files && el.files[0];
  if (!f || !IS.vd) { el.value = ''; return; }
  const n = IS.vd.keep.length + IS.vd.add.filter((v) => !v.gone).length;
  if (n >= 2) { el.value = ''; return toast('En çok 2 video eklenebilir', 'err'); }
  if (!/^video\//.test(f.type) && !/\.(mp4|mov|m4v|webm|3gp)$/i.test(f.name)) { el.value = ''; return toast('Yalnız video eklenebilir (MP4, MOV, WEBM).', 'err'); }
  if (f.size > IS.vmb * 1048576) { el.value = ''; return toast(`Video ${isMB(f.size)}; en fazla ${IS.vmb} MB olabilir. Daha kısa bir video seçin ya da telefonda 1080p kaydedin.`, 'err'); }
  const v = { name: f.name, size: f.size, p: 0, id: null, err: null, gone: false };
  let lastDraw = 0;
  v.pr = uploadFile(f, (p) => {
    v.p = p;
    const now = Date.now(); if (now - lastDraw < 250 && p < 1) return; lastDraw = now;
    const row = $(`#isVd .is-vd[data-k=add][data-i="${IS.vd.add.indexOf(v)}"]`);
    if (row) { const t = row.querySelector('.is-vdp'), b = row.querySelector('.is-vbar i'); if (t) t.textContent = '%' + Math.floor(p * 100); if (b) b.style.width = Math.floor(p * 100) + '%'; }
  }).then((a) => { v.id = a.id; isVdDraw(); return a; }, (e) => { v.err = e.message || 'hata'; isVdDraw(); if (!v.gone) toast('Video yüklenemedi: ' + v.err, 'err'); throw e; });
  el.value = '';
  IS.vd.add.push(v);
  isVdDraw();
};
ACT['is-vd-del'] = (el) => { if (!IS.vd) return; if (el.dataset.k === 'keep') IS.vd.keep.splice(+el.dataset.i, 1); else IS.vd.add[+el.dataset.i].gone = true; isVdDraw(); };
ACT['is-video'] = (el) => {
  const x = isFind(+el.dataset.id) || IS.detail;
  if (!x || !x.videos || !x.videos[+el.dataset.i]) return;
  isVideoView(x, +el.dataset.i);
};
// Kartlardaki küçük resimde videonun süresi (ilk kare yüklenince)
document.addEventListener('loadedmetadata', (e) => {
  const v = e.target; if (!v.closest || !v.closest('.is-vt')) return;
  const s = v.closest('.is-vt').querySelector('.is-vt-s'); if (s && isFinite(v.duration)) s.textContent = dpTime(v.duration);
}, true);

/* ---------------- dupcii video oynatıcı (5.9.11) ----------------
   YouTube gibi: video ekranın üstünde açılır, bilgiler altında. Telefonun geri tuşu yalnız videoyu kapatır (ovOpen katmanı).
   Logolu kapak, marka renginde ilerleme çubuğu, iki kez dokun ±10 sn, hız, ses, tam ekran, klavye. */
const DP_I = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4" height="15" rx="1.3"/><rect x="14" y="4.5" width="4" height="15" rx="1.3"/></svg>',
  vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m23 9-6 6M17 9l6 6"/></svg>',
  fs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>',
  fsx: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  fwd: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
};
const DP_LOGO = 'assets/logo-dark.png';
function dpTime(s) { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); }
/** Oynatıcıyı kurar; { destroy } döner */
function dpPlayer(root, src, { title = '', sub = '', autoplay = false } = {}) {
  root.classList.add('dp');
  root.tabIndex = 0;
  root.innerHTML = `
    <video playsinline preload="metadata" src="${esc(src)}"></video>
    <div class="dp-topshade"></div><img class="dp-wm" src="${DP_LOGO}" alt="dupcii">
    <div class="dp-flash l"><span>${DP_I.back}−10 sn</span></div><div class="dp-flash r"><span>${DP_I.fwd}+10 sn</span></div>
    <div class="dp-spin"></div><div class="dp-center"></div>
    <div class="dp-poster"><div class="dp-pin"><img src="${DP_LOGO}" alt="dupcii"><button type="button" class="dp-big" data-dp="play" aria-label="Oynat">${DP_I.play}</button><div class="dp-ttl">${esc(title)}</div><div class="dp-sub">${esc(sub)}</div></div></div>
    <div class="dp-shade"></div>
    <div class="dp-menu" role="menu">${[0.5, 1, 1.5, 2].map((r) => `<button type="button" data-r="${r}" class="${r === 1 ? 'on' : ''}">${String(r).replace('.', ',')}×</button>`).join('')}</div>
    <div class="dp-ctl">
      <div class="dp-prog" aria-label="İlerleme"><div class="dp-rail"><div class="dp-buf"></div><div class="dp-cur"></div><div class="dp-knob"></div></div><div class="dp-tip">0:00</div></div>
      <div class="dp-row">
        <button type="button" class="dp-b" data-dp="play" aria-label="Oynat">${DP_I.play}</button>
        <span class="dp-vgrp"><button type="button" class="dp-b" data-dp="mute" aria-label="Ses">${DP_I.vol}</button><span class="dp-vol"><input type="range" min="0" max="1" step="0.05" value="1" aria-label="Ses düzeyi"></span></span>
        <span class="dp-time">0:00 / 0:00</span><span class="dp-sp"></span>
        <button type="button" class="dp-b dp-rate" data-dp="rate" aria-label="Oynatma hızı">1×</button>
        <button type="button" class="dp-b" data-dp="fs" aria-label="Tam ekran">${DP_I.fs}</button>
      </div>
    </div>`;
  const v = root.querySelector('video'), q = (s) => root.querySelector(s);
  const prog = q('.dp-prog'), cur = q('.dp-cur'), buf = q('.dp-buf'), knob = q('.dp-knob'), tip = q('.dp-tip'), time = q('.dp-time'), menu = q('.dp-menu'), center = q('.dp-center');
  let idleT = 0, drag = false, lastTap = 0, tapT = 0;
  const idle = () => { root.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => { if (!v.paused && !menu.classList.contains('on')) root.classList.add('idle'); }, 3000); };
  const pulse = (svg) => { center.innerHTML = svg; center.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => center.classList.remove('on'))); };
  const play = () => { root.classList.add('started'); const p = v.play(); if (p && p.catch) p.catch(() => { root.classList.remove('started'); }); };
  const toggle = () => { if (v.paused) play(); else v.pause(); };
  const draw = () => {
    const d = v.duration || 0, p = d ? v.currentTime / d : 0;
    cur.style.width = p * 100 + '%'; knob.style.left = p * 100 + '%';
    time.textContent = dpTime(v.currentTime) + ' / ' + dpTime(d);
    if (v.buffered.length && d) buf.style.width = (v.buffered.end(v.buffered.length - 1) / d) * 100 + '%';
  };
  const icons = () => { root.querySelectorAll('.dp-row [data-dp=play]').forEach((b) => { b.innerHTML = v.paused ? DP_I.play : DP_I.pause; b.setAttribute('aria-label', v.paused ? 'Oynat' : 'Durdur'); }); root.classList.toggle('playing', !v.paused); };
  v.addEventListener('play', () => { icons(); pulse(DP_I.play); idle(); });
  v.addEventListener('pause', () => { icons(); if (root.classList.contains('started')) pulse(DP_I.pause); root.classList.remove('idle'); });
  ['timeupdate', 'progress', 'loadedmetadata', 'durationchange'].forEach((ev) => v.addEventListener(ev, draw));
  v.addEventListener('waiting', () => root.classList.add('wait'));
  ['playing', 'canplay', 'seeked', 'pause'].forEach((ev) => v.addEventListener(ev, () => root.classList.remove('wait')));
  v.addEventListener('error', () => { root.classList.remove('wait'); if (v.readyState >= 2 || !v.getAttribute('src')) return; q('.dp-sub').textContent = 'Video oynatılamadı. Bu cihaz videonun biçimini desteklemiyor olabilir.'; root.classList.remove('started'); });
  const seekAt = (x) => { const r = prog.getBoundingClientRect(), p = Math.min(1, Math.max(0, (x - r.left) / r.width)); return [p, p * (v.duration || 0), r]; };
  prog.addEventListener('pointermove', (e) => { const [p, t, r] = seekAt(e.clientX); tip.textContent = dpTime(t); tip.style.left = p * r.width + 'px'; if (drag) { v.currentTime = t; draw(); } });
  prog.addEventListener('pointerdown', (e) => { drag = true; prog.classList.add('drag'); try { prog.setPointerCapture(e.pointerId); } catch (x) { /* */ } const [, t] = seekAt(e.clientX); v.currentTime = t; draw(); e.stopPropagation(); });
  const up = () => { drag = false; prog.classList.remove('drag'); };
  prog.addEventListener('pointerup', up); prog.addEventListener('pointercancel', up);
  const fsToggle = async () => {
    if (document.fullscreenElement) { try { await document.exitFullscreen(); } catch (x) { /* */ } return; }
    if (root.requestFullscreen) { try { await root.requestFullscreen(); await screen.orientation.lock('landscape'); } catch (x) { /* yatay kilit desteklenmiyor */ } }
    else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone
  };
  const onFs = () => { const on = document.fullscreenElement === root; root.classList.toggle('fs', on); q('[data-dp=fs]').innerHTML = on ? DP_I.fsx : DP_I.fs; };
  document.addEventListener('fullscreenchange', onFs);
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-dp], [data-r]');
    if (b && b.dataset.r) { v.playbackRate = +b.dataset.r; menu.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); q('.dp-rate').textContent = b.textContent; menu.classList.remove('on'); return; }
    if (b) {
      const a = b.dataset.dp;
      if (a === 'play') toggle();
      else if (a === 'mute') { v.muted = !v.muted; b.innerHTML = v.muted ? DP_I.mute : DP_I.vol; }
      else if (a === 'rate') menu.classList.toggle('on');
      else if (a === 'fs') fsToggle();
      idle();
      return;
    }
    if (e.target.closest('.dp-ctl, .dp-menu')) return;
    menu.classList.remove('on');
    // Dokunuş: iki kez (kenarlarda) ±10 sn; tek dokunuş düğmeler gizliyse gösterir, değilse oynat / durdur
    const now = Date.now(), r = root.getBoundingClientRect();
    const side = e.clientX < r.left + r.width / 3 ? 'l' : e.clientX > r.right - r.width / 3 ? 'r' : '';
    if (now - lastTap < 300 && side && root.classList.contains('started')) {
      clearTimeout(tapT); lastTap = 0;
      v.currentTime = Math.min(v.duration || 0, Math.max(0, v.currentTime + (side === 'r' ? 10 : -10)));
      const f = q('.dp-flash.' + side); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 450);
      return;
    }
    lastTap = now;
    if (root.classList.contains('idle')) { idle(); return; }
    clearTimeout(tapT);
    if (side && root.classList.contains('started')) tapT = setTimeout(toggle, 300); else toggle();
  });
  root.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') idle(); });
  q('.dp-vol input').addEventListener('input', (e) => { v.volume = +e.target.value; v.muted = v.volume === 0; });
  root.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'k') { e.preventDefault(); toggle(); }
    else if (k === 'arrowright') v.currentTime = Math.min(v.duration || 0, v.currentTime + 5);
    else if (k === 'arrowleft') v.currentTime = Math.max(0, v.currentTime - 5);
    else if (k === 'f') fsToggle();
    else if (k === 'm') q('[data-dp=mute]').click();
    else return;
    idle();
  });
  if (autoplay) play();
  return { video: v, destroy() { clearTimeout(idleT); clearTimeout(tapT); document.removeEventListener('fullscreenchange', onFs); try { v.pause(); v.removeAttribute('src'); v.load(); } catch (x) { /* */ } if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {}); } };
}
/** Video ekranı: üstte oynatıcı, altında bildirimin bilgileri; birden çok video varsa altta liste */
function isVideoView(x, i) {
  const old = $('.dpv'); if (old && old._close) old._close();
  const ov = document.createElement('div');
  ov.className = 'dpv';
  ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', x.title);
  document.body.appendChild(ov);
  document.body.style.overflow = 'hidden';
  let P = null;
  const draw = () => {
    const v = x.videos[i];
    setHTML(ov, html`<div class="dpv-top"><button type="button" class="dpv-x" data-dpv="close" aria-label="Videoyu kapat">${icon('chevL')}</button>
        <b class="grow ellipsis">${x.title}</b>${x.videos.length > 1 ? html`<span class="dpv-n">${i + 1} / ${x.videos.length}</span>` : ''}</div>
      <div class="dpv-stage"><div class="dpv-p"></div></div>
      <div class="dpv-info">
        <div class="is-ch"><span class="is-st is-t-${isTone(x)}"><i></i>${x.label}</span><span class="is-kind">${icon(IS_KIND[x.kind][1], 'sm')}${IS_KIND[x.kind][0]}</span></div>
        <h2 class="dpv-h">${x.title}${x.place ? html`<span class="is-plb is-t-${isTone(x)}">${icon('mapPin', 'sm')}${x.place}</span>` : ''}</h2>
        ${x.note ? html`<p class="dpv-note">${x.note}</p>` : ''}
        <div class="dpv-who">Bildiren <b>${x.by_name}</b> · ${isWhen(x.created_at)}${x.joins ? html` · Ben de: ${x.join_names.join(', ')}` : ''} · ${isMB(v.size)}</div>
        ${x.videos.length > 1 ? html`<div class="dpv-list">${x.videos.map((o, k) => html`<button type="button" class="dpv-it ${k === i ? 'on' : ''}" data-dpv="go" data-k="${k}"><span class="is-th is-vt"><video src="${o.url}#t=0.5" preload="metadata" muted playsinline tabindex="-1"></video><span class="is-vt-ic">${raw(DP_I.play)}</span><span class="is-vt-s">${isMB(o.size)}</span></span><span>Video ${k + 1}${k === i ? ' · oynatılıyor' : ''}</span></button>`)}</div>` : ''}
      </div>`);
    if (P) P.destroy();
    P = dpPlayer(ov.querySelector('.dpv-p'), v.url, { title: x.title, sub: (x.place ? x.place + ' · ' : '') + isMB(v.size), autoplay: true });
    setTimeout(() => { const p = ov.querySelector('.dp'); if (p) p.focus({ preventScroll: true }); }, 30);
  };
  const close = () => {
    if (!document.body.contains(ov)) return;
    if (P) P.destroy();
    ov.remove();
    ovShut(h);
    if (!modalStack.length) document.body.style.overflow = '';
  };
  ov._close = close;
  const h = ovOpen(close, () => document.body.contains(ov)); // telefonun geri tuşu: yalnız videoyu kapatır
  ov.addEventListener('click', (e) => {
    const b = e.target.closest('[data-dpv]'); if (!b) return;
    if (b.dataset.dpv === 'close') close();
    else if (b.dataset.dpv === 'go') { i = +b.dataset.k; draw(); }
  });
  ov.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.fullscreenElement) { e.stopPropagation(); close(); } });
  draw();
}

/* ---------------- Sistem yönetimi › Site ve yedek: video boyut sınırı ---------------- */
async function isSaDraw() {
  const box = $('#isSaBox'); if (!box) return;
  let r; try { r = await api('sa.issue.video'); } catch (e) { box.innerHTML = ''; return; }
  setHTML(box, html`<form class="card card-pad stack" data-form="is-sa">
    <div><h3 style="font-size:15px">${icon('play', 'sm')} Birim sorunları: video (tüm birimler)</h3>
      <p class="small muted" style="margin:0">Kişiler arızalı cihazın ya da eksik malzemenin videosunu galeriden ekleyebilir (bildirim başına en çok 2). Videolar kalitesi bozulmadan, parça parça yüklenir; sunucuda yer kaplar.</p></div>
    <div class="field"><label>Bir videonun en büyük boyutu</label>
      <select class="input" name="mb">${r.opts.map((k) => html`<option value="${k}" ${k === r.mb ? raw('selected') : ''}>${k === 0 ? 'Kapalı (video eklenemez)' : k + ' MB' + (k === 200 ? ' (varsayılan)' : '')}</option>`)}</select>
      <div class="tiny faint">Telefonda 1080p kayıtla 1 dakika ≈ 100–130 MB, 4K ile ≈ 350–400 MB.${r.server_mb ? ` Sunucu ayarında (config.php MAX_UPLOAD_MB) tek dosya sınırı ${r.server_mb} MB.` : ''}</div></div>
    <div class="form-error hidden" data-err></div>
    <div><button class="btn primary" type="submit">Kaydet</button></div></form>`);
}
FORMS['is-sa'] = (f) => submitForm(f, async (d) => { const r = await api('sa.issue.video', { mb: +d.mb }); toast(r.mb ? `Video sınırı: ${r.mb} MB` : 'Video ekleme kapatıldı'); });

ACT['is-place'] = (el) => { const i = el.closest('form').querySelector('[name=place]'); if (i) { i.value = el.dataset.v; i.focus(); } };
let isSimT = null;
CHANGE['is-sim'] = (el) => {
  clearTimeout(isSimT);
  const v = el.value.trim();
  const box = $('#isSim'); if (!box) return;
  if (v.length < 3) { box.innerHTML = ''; return; }
  isSimT = setTimeout(async () => {
    let r; try { r = await api('issue.similar', { title: v }); } catch (e) { return; }
    const items = (r.items || []).filter((x) => x.id !== IS.simSkip);
    setHTML(box, items.length ? html`<div class="is-sim"><b>Benzer açık bildirim var</b>${items.map((x) => html`<div class="is-sim-r"><span class="grow">${x.title}${x.place ? ' · ' + x.place : ''} <em>${x.by_name}, ${isWhen(x.created_at)}${x.joins ? ` · ${x.joins} kişi daha` : ''}</em></span>
        ${x.mine ? html`<span class="tiny faint">sizin</span>` : html`<button type="button" class="btn sm ${x.joined ? '' : 'primary'}" data-act="is-sim-join" data-id="${x.id}">${x.joined ? 'Ortaksınız' : 'Ben de yaşadım'}</button>`}</div>`)}
      <div class="tiny faint">Aynı sorunsa yeni bildirim açmak yerine “Ben de yaşadım” deyin.</div></div>` : '');
  }, 300);
};
ACT['is-sim-join'] = async (el) => {
  try {
    const r = await api('issue.join', { id: +el.dataset.id });
    if (!r.item.joined) await api('issue.join', { id: +el.dataset.id }); // zaten ortaksa kapatmasın
    const b = el.closest('.overlay').querySelector('[data-act=close-modal]'); if (b) b.click();
    toast('Bildirime ortak oldunuz'); isRefresh();
  } catch (e) { toast(e.message, 'err'); }
};
