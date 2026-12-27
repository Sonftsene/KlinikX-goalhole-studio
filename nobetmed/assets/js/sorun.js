/* dupcii — Birim sorunları (5.9.4 → 5.9.12): arıza, eksik malzeme ve diğer sorunlar (inc/mod_sorun.php)
   Ana sayfada durum panosu (durum sayaçları + en acil kayıtlar), takip sayfası (kategori ve durum süzgeçleri), tek sayfada ayrıntı
   (durum, doğrulama, geri bildirim, geçmiş), tarihli arşiv (ay, kategori, durum, arama, Excel), kolay bildirme penceresi,
   kategori yönetimi (sistem yöneticisi genel, birim yöneticisi birim bazlı). */
'use strict';

NM_EXT.routes.sorun = (view, r) => isPage(view, r[1]);
NM_EXT.nav.push({ sec: 'genel', mod: 'sorun', href: '#/sorun', icon: 'alert', label: 'Birim sorunları', match: (r) => r[0] === 'sorun', count: () => S.issues_open || 0 });
NM_EXT.notif.issue = ['rose', 'alert'];
Object.assign(NM_EXT.audit, { 'issue.add': 'Birim sorunu bildirdi', 'issue.status': 'Birim sorununun durumunu değiştirdi', 'issue.delete': 'Birim sorununu sildi',
  'issue.fb': 'Birim sorununa geri bildirim verdi', 'issue.log': 'Birim sorununun geçmişini sildi' });
// Varsayılan yeri: ana sayfanın üstünde, kısayolların hemen üstü (5.9.8); yeri ortak ana sayfa düzeninden
NM_EXT.homeCards.push({ id: 'sorun', mod: 'sorun', title: 'Birim durumu (arıza, eksik malzeme, sorun)', icon: 'alert', order: 3, place: 'hero', before: 'chips', render: (el) => isHomeCard(el) });

// Durum adları kategorinin tipine göre (sunucudaki IS_LBL ile aynı)
const IS_LBL = {
  ariza: { open: 'Arızada', wait: 'Serviste', part: 'Parça bekleniyor', fail: 'Giderilemedi', done: 'Çözüldü', cancel: 'İptal edildi' },
  malzeme: { open: 'Eksik', wait: 'Temin bekliyor', part: 'Sipariş verildi', fail: 'Temin edilemedi', done: 'Temin edildi', cancel: 'İptal edildi' },
  sorun: { open: 'Bildirildi', wait: 'İlgileniliyor', part: 'Dışarıdan bekleniyor', fail: 'Çözülemedi', done: 'Çözüldü', cancel: 'İptal edildi' },
};
const IS_STS = ['open', 'wait', 'part', 'fail', 'done', 'cancel'];
const IS_OPEN_STS = ['open', 'wait', 'part', 'fail'];
// Kategoriden bağımsız kısa adlar (pano sayaçları, süzgeçler)
const IS_ST_GEN = { open: 'Yeni', wait: 'İşlemde', part: 'Parça / temin', fail: 'Giderilemedi', done: 'Çözüldü', cancel: 'İptal' };
const IS_ST_HELP = { open: 'Henüz bakılmadı', wait: 'Servis ya da ilgili kişi ilgileniyor', part: 'Parça, sipariş ya da dışarıdan destek bekleniyor', fail: 'Başka çözüm gerekiyor (değişim, üst birime yazı)',
  done: 'Sorun giderildi · arşive geçer', cancel: 'Gerek kalmadı ya da yanlış bildirim · arşive geçer' };
const IS_ST_ICON = { open: 'alert', wait: 'clock', part: 'timer', fail: 'x', done: 'checkCircle', cancel: 'trash' };
const IS = { tab: 'acik', cat: '', st: '', data: null, arch: null, month: '', q: '', acat: '', ast: '', cats: [] };

function isCatsSet(c) { if (Array.isArray(c)) { IS.cats = c; IS.catsAt = Date.now(); } }
function isCatOf(x) { return x.cat || IS.cats.find((c) => c.k === x.kind) || { k: x.kind, n: 'Diğer', t: 'sorun', ic: 'alert', c: 'gray' }; }
function isLbl(x, st) { const t = isCatOf(x).t; return (IS_LBL[t] || IS_LBL.sorun)[st || x.status]; }
function isClosedSt(st) { return st === 'done' || st === 'cancel'; }
function isWhen(s) { const d = parseDT(s); if (!d) return ''; const t = new Date(); const y = new Date(t.getTime() - DAY_MS);
  return (ymd(d) === ymd(t) ? 'bugün ' : ymd(d) === ymd(y) ? 'dün ' : `${d.getDate()} ${TR_MONTHS_S[d.getMonth()]} `) + hm(d); }
function isDur(a, b) { const x = parseDT(a), y = parseDT(b); if (!x || !y) return ''; const m = Math.max(0, Math.round((y - x) / 60000));
  return m < 60 ? `${m} dk` : m < 48 * 60 ? `${Math.round(m / 60)} sa` : `${Math.round(m / 1440)} gün`; }
/** Açık kaydın ne zamandır açık olduğu: "az önce", "25 dakikadır", "3 saattir", "2 gündür" */
function isOpenFor(x) { const d = parseDT(x.created_at); if (!d) return ''; const m = Math.max(0, Math.floor((Date.now() - d) / 60000));
  return m < 1 ? 'az önce bildirildi' : m < 60 ? `${m} dakikadır açık` : m < 48 * 60 ? `${Math.floor(m / 60)} saattir açık` : `${Math.floor(m / 1440)} gündür açık`; }
/** Açık kaydın yaşı: 2 günü geçtiyse "3 gündür" */
function isAge(x) { if (x.closed) return ''; const d = parseDT(x.created_at); if (!d) return ''; const g = Math.floor((Date.now() - d) / DAY_MS); return g >= 2 ? html`<span class="is-age">${icon('clock', 'sm')}${g} gündür</span>` : ''; }
function isSetOpen(c) { if (!c) return; const n = c.open || 0; if (S.issues_open !== n) { S.issues_open = n; if (typeof renderNav === 'function') renderNav(); } }
function isRefresh() {
  const h = $('.home-ext-sorun'); if (h) isHomeCard(h);
  if ($('#isBody')) isLoad();
  const d = $('#isDet'); if (d) isDetLoad(+d.dataset.id);
}
/** Belirgin "Sorun bildir" düğmesi (5.9.12): herkesin hemen göreceği, ne işe yaradığı yazan */
function isNewBtn(big) {
  return big ? html`<button type="button" class="is-newbig" data-act="is-new"><span class="is-nb-i">${icon('megaphone')}</span><span class="is-nb-t"><b>Sorun bildir</b><em>Arıza, eksik malzeme ya da başka bir sorun</em></span>${icon('plus')}</button>`
    : html`<button type="button" class="is-newb" data-act="is-new">${icon('megaphone', 'sm')}<span>Sorun bildir</span></button>`;
}

/* ---------------- Ana sayfa: durum panosu ---------------- */
/** Kartın boyut oranı (yüzde; şablondan) */
const isBoardZoom = (v) => `--isz:${(+v || 100) / 100}`;
async function isHomeCard(el) {
  let r;
  try { r = await api('issue.summary'); } catch (e) { el.innerHTML = ''; return; }
  const c = r.counts; isSetOpen(c); isCatsSet(r.cats); if (r.video_mb != null) IS.vmb = r.video_mb;
  const st = c.st || {};
  const chips = [...IS_OPEN_STS.map((k) => html`<a class="is-chip is-s-${k} ${st[k] ? '' : 'zero'}" href="#/sorun/s-${k}"><b>${st[k] || 0}</b><span>${IS_ST_GEN[k]}</span></a>`),
    html`<a class="is-chip is-s-done ${c.done_month ? '' : 'zero'}" href="#/sorun/arsiv" title="Bu ay kapanan (çözülen, temin edilen, iptal)"><b>${c.done_month || 0}</b><span>Arşiv</span></a>`];
  const tops = r.tops || (r.top ? [r.top] : []);
  const more = (c.open || 0) - tops.length;
  setHTML(el, html`<div class="card is-board" style="${isBoardZoom((S.ui_layout || {}).board_size)}">
    <div class="is-bh"><h3><a href="#/sorun">${icon('alert', 'sm')} Birim durumu</a></h3>
      <a class="is-more" href="#/sorun">Tümü ${icon('chevR', 'sm')}</a>
      ${r.cfg ? html`<button class="btn ghost icon sm is-cfgb" data-act="is-cfg" aria-label="Birim sorunları ayarları" title="Ayarlar ve kategoriler">${icon('sliders', 'sm')}</button>` : ''}
      ${isNewBtn(false)}</div>
    <div class="is-chips">${chips}</div>
    ${tops.map((t) => html`<a class="is-top is-t-${isCatOf(t).c} ${t.urgent ? 'is-urg' : ''}" href="#/sorun/${t.id}"><span class="is-dot"></span>
      <span class="grow is-top-t"><b class="is-top-b">${t.urgent ? html`<span class="is-urgb">ACİL</span> ` : ''}${t.title}</b>
        ${t.place ? html`<span class="is-plb">${icon('mapPin', 'sm')}<span>${t.place}</span></span>` : ''}
        ${t.note ? html`<span class="is-top-n">${t.note}</span>` : ''}
        <em class="is-top-m"><span class="is-st is-s-${t.status}">${t.label}</span><span class="is-top-who"><span>${t.by_name}</span><i>· ${isWhen(t.created_at)}</i></span>${t.joins ? html`<i title="Doğrulayan">${icon('users', 'sm')}${t.joins}</i>` : ''}${t.photos && t.photos.length ? html`<i title="Fotoğraf">${icon('camera', 'sm')}${t.photos.length}</i>` : ''}${t.videos && t.videos.length ? html`<i title="Video">${icon('play', 'sm')}${t.videos.length}</i>` : ''}</em></span>${icon('chevR', 'sm')}</a>`)}
    ${more > 0 && tops.length ? html`<a class="is-morel" href="#/sorun">${more} bildirim daha ${icon('chevR', 'sm')}</a>` : ''}
  </div>`);
}

/* ---------------- Takip sayfası ---------------- */
async function isPage(view, sub) {
  sub = sub || '';
  if (/^\d+$/.test(sub)) return isDetPage(view, +sub);
  IS.tab = sub === 'arsiv' ? 'arsiv' : 'acik';
  IS.cat = ''; IS.st = '';
  if (/^s-[a-z]+$/.test(sub) && IS_OPEN_STS.includes(sub.slice(2))) IS.st = sub.slice(2);
  else if (/^k-[a-z0-9]+$/.test(sub)) IS.cat = sub.slice(2);
  else if (sub === 'temin') { IS.cat = 'malzeme'; IS.st = 'wait'; } // eski bağlantılar (5.9.4–5.9.11)
  else if (sub && sub !== 'arsiv') IS.cat = sub;
  setHTML(view, html`<div class="page-head"><div class="grow"><h1>Birim sorunları</h1><p class="small muted">Arıza, eksik malzeme ve diğer sorunlar. Birimdeki herkes görür; aynı sorunu görenler “Doğrula”ya dokunur.</p></div>
      <button class="btn ghost icon hidden" id="isCfgBtn" data-act="is-cfg" aria-label="Ayarlar" title="Ayarlar ve kategoriler">${icon('sliders', 'sm')}</button></div>
    ${isNewBtn(true)}
    <div class="is-tabs" id="isTabs"></div><div id="isFil"></div><div id="isBody"><div class="empty"><div class="spinner"></div></div></div>`);
  await isLoad();
}
async function isLoad() {
  const body = $('#isBody'); if (!body) return;
  try {
    if (IS.tab === 'arsiv') IS.arch = await api('issue.list', { view: 'done', month: IS.month || '', q: IS.q, cat: IS.acat, st: IS.ast });
    else IS.data = await api('issue.list', { view: 'open' });
  } catch (e) { setHTML(body, html`<div class="card empty"><p class="small">${e.message}</p></div>`); return; }
  const d = IS.tab === 'arsiv' ? IS.arch : IS.data;
  isSetOpen(d.counts); isCatsSet(d.cats);
  IS.places = d.places || []; IS.manage = !!d.manage; IS.admin = !!d.admin; IS.ntf = d.ntf || null; if (d.video_mb != null) IS.vmb = d.video_mb;
  const cb = $('#isCfgBtn'); if (cb) cb.classList.toggle('hidden', !IS.admin);
  isTabs(d.counts);
  if (IS.tab === 'arsiv') { setHTML($('#isFil'), ''); return isDrawArch(); }
  isDrawOpen();
}
function isTabs(c) {
  const t = $('#isTabs'); if (!t) return;
  setHTML(t, html`<a class="is-tab ${IS.tab === 'acik' ? 'on' : ''}" href="#/sorun">${icon('alert', 'sm')}<span>Açık</span><em>${c.open || 0}</em></a>
    <a class="is-tab ${IS.tab === 'arsiv' ? 'on' : ''}" href="#/sorun/arsiv">${icon('history', 'sm')}<span>Arşiv</span>${c.done_month ? html`<em>${c.done_month}</em>` : ''}</a>`);
}
/** Açık kayıtlar için süzgeçler: kategori ve durum (sayılarıyla) */
function isFilters() {
  const items = IS.data.items;
  const cc = {}; items.forEach((x) => { cc[x.kind] = (cc[x.kind] || 0) + 1; });
  const sc = {}; items.filter((x) => !IS.cat || x.kind === IS.cat).forEach((x) => { sc[x.status] = (sc[x.status] || 0) + 1; });
  const cats = IS.cats.filter((c) => c.on || cc[c.k]);
  const urg = items.filter((x) => x.urgent).length;
  setHTML($('#isFil'), html`<div class="is-fil" role="group" aria-label="Kategori">
      <button type="button" class="is-fc ${IS.cat ? '' : 'on'}" data-act="is-fc" data-k="">Tümü<em>${items.length}</em></button>
      ${cats.map((c) => html`<button type="button" class="is-fc is-t-${c.c} ${IS.cat === c.k ? 'on' : ''} ${cc[c.k] ? '' : 'zero'}" data-act="is-fc" data-k="${c.k}">${icon(c.ic, 'sm')}${c.n}<em>${cc[c.k] || 0}</em></button>`)}</div>
    <div class="is-fil is-fil2" role="group" aria-label="Durum">
      <button type="button" class="is-fs ${IS.st ? '' : 'on'}" data-act="is-fs" data-s="">Tüm durumlar</button>
      ${urg ? html`<button type="button" class="is-fs is-s-urg ${IS.st === 'urg' ? 'on' : ''}" data-act="is-fs" data-s="urg">Acil<em>${urg}</em></button>` : ''}
      ${IS_OPEN_STS.map((s) => html`<button type="button" class="is-fs is-s-${s} ${IS.st === s ? 'on' : ''} ${sc[s] ? '' : 'zero'}" data-act="is-fs" data-s="${s}">${IS_ST_GEN[s]}<em>${sc[s] || 0}</em></button>`)}</div>`);
}
ACT['is-fc'] = (el) => { IS.cat = el.dataset.k; navStep(IS.cat ? '#/sorun/k-' + IS.cat : '#/sorun'); isDrawOpen(); };
ACT['is-fs'] = (el) => { IS.st = el.dataset.s; isDrawOpen(); };
/** Gün başlıklarıyla gruplu liste */
function isGroup(items, key) {
  const out = []; let last = '';
  items.forEach((x) => { const d = String(x[key] || '').slice(0, 10); if (d !== last) { last = d; out.push(html`<div class="is-day">${dateLabel(d)}</div>`); } out.push(isCard(x)); });
  return out;
}
function isDrawOpen() {
  if (!IS.data || !$('#isBody')) return;
  isFilters();
  const items = IS.data.items.filter((x) => (!IS.cat || x.kind === IS.cat) && (!IS.st || (IS.st === 'urg' ? x.urgent : x.status === IS.st)));
  const urg = items.filter((x) => x.urgent), rest = items.filter((x) => !x.urgent);
  setHTML($('#isBody'), items.length ? html`<div class="is-list">${urg.length ? html`<div class="is-day is-day-urg">${icon('alert', 'sm')} Acil</div>${urg.map(isCard)}` : ''}${isGroup(rest, 'created_at')}</div>`
    : html`<div class="card empty"><div class="e-ico">${icon('checkCircle', 'lg')}</div><h3>${IS.cat || IS.st ? 'Bu süzgeçte açık kayıt yok' : 'Açık sorun yok'}</h3><p class="small muted">Bir arıza, eksik malzeme ya da sorun gördüğünüzde yukarıdaki “Sorun bildir”e dokunun.</p></div>`);
}
/** Doğrula düğmesi ("Ben de" yerine, 5.9.12) */
function isVerifyBtn(x, big) {
  if (x.closed || x.mine) return x.joins ? html`<span class="is-me ro" title="${x.join_names.join(', ')}">${icon('users', 'sm')}<b>${x.joins}</b></span>` : '';
  return html`<button type="button" class="is-me ${x.joined ? 'on' : ''} ${big ? 'big' : ''}" data-act="is-join" data-id="${x.id}" title="${x.joined ? 'Doğrulamayı geri al' : 'Aynı sorunu ben de gördüm'}">${x.joined ? icon('check', 'sm') : icon('users', 'sm')}<span>${x.joined ? 'Doğruladın' : 'Doğrula'}</span>${x.joins ? html`<b>${x.joins}</b>` : ''}</button>`;
}
function isMedia(x) {
  return (x.photos && x.photos.length) || (x.videos && x.videos.length) ? html`<div class="is-ph">${(x.photos || []).map((p, i) => html`<button type="button" class="is-th" data-act="is-photo" data-id="${x.id}" data-i="${i}" aria-label="Fotoğrafı büyüt"><img src="${p.url}" alt="" loading="lazy"></button>`)}${(x.videos || []).map((v, i) => html`<button type="button" class="is-th is-vt" data-act="is-video" data-id="${x.id}" data-i="${i}" aria-label="Videoyu oynat"><video src="${v.url}#t=0.5" preload="metadata" muted playsinline tabindex="-1"></video><span class="is-vt-ic">${raw(DP_I.play)}</span><span class="is-vt-s">${isMB(v.size)}</span></button>`)}</div>` : '';
}
/** Geri bildirim düğmeleri: bildiren dışındaki herkes tek dokunuşla bildirene haber verir */
function isFbBtns(x) {
  if (!x.fb) return '';
  return x.closed ? html`<button type="button" class="btn sm is-fbb still" data-act="is-fb" data-id="${x.id}" data-v="still">${icon('alert', 'sm')}<span>Sorun tekrar etti</span></button>`
    : html`<button type="button" class="btn sm is-fbb ok" data-act="is-fb" data-id="${x.id}" data-v="fixed">${icon('checkCircle', 'sm')}<span>Düzelmiş</span></button><button type="button" class="btn sm is-fbb still" data-act="is-fb" data-id="${x.id}" data-v="still">${icon('alert', 'sm')}<span>Hâlâ var</span></button>`;
}
function isCard(x) {
  const cat = isCatOf(x);
  return html`<div class="card is-card is-t-${cat.c} ${x.urgent ? 'is-urg' : ''}" data-id="${x.id}" data-href="#/sorun/${x.id}">
    <div class="is-ch"><span class="is-st is-s-${x.status}"><i></i>${x.label}</span>${x.urgent ? html`<span class="is-urgb">ACİL</span>` : ''}<span class="is-kind">${icon(cat.ic, 'sm')}${cat.n}</span>${isAge(x)}${isVerifyBtn(x)}</div>
    <a class="is-tt" href="#/sorun/${x.id}">${x.title}${x.place ? html`<span> · ${x.place}</span>` : ''}</a>
    ${x.note ? html`<div class="is-note clamp">${x.note}</div>` : ''}
    ${isMedia(x)}
    <div class="is-who">Bildiren <b>${x.by_name}</b> · ${isWhen(x.created_at)}${x.closed ? html` · Kapatan <b>${x.closed_name || ''}</b> · ${isWhen(x.closed_at)} · ${isDur(x.created_at, x.closed_at)} sürdü` : ''}${x.joins ? html` · <span title="${x.join_names.join(', ')}">${x.joins} kişi doğruladı</span>` : ''}</div>
    ${x.close_note ? html`<div class="is-snote is-s-${x.status}">${icon(IS_ST_ICON[x.status] || 'info', 'sm')}<span>${x.close_note}</span></div>` : ''}
    ${x.can ? html`<div class="is-acts">${x.closed
      ? html`<button class="btn sm" data-act="is-stp" data-id="${x.id}" data-s="open">${icon('rotL', 'sm')}<span>Yeniden aç</span></button>`
      : html`<button class="btn sm" data-act="is-sto" data-id="${x.id}">${icon('list', 'sm')}<span>Durumu değiştir</span></button>
        <button class="btn sm is-ok" data-act="is-stp" data-id="${x.id}" data-s="done">${icon('check', 'sm')}<span>${isLbl(x, 'done')}</span></button>`}
      <button class="btn sm ghost icon" data-act="is-menu" data-id="${x.id}" aria-label="Diğer">${icon('more', 'sm')}</button></div>`
    : x.fb ? html`<div class="is-acts">${isFbBtns(x)}</div>` : ''}
  </div>`;
}
// Kartın boş yerine dokununca ayrıntı sayfası açılır (düğme, bağlantı ve küçük resimler kendi işini yapar)
document.addEventListener('click', (e) => {
  const c = e.target.closest && e.target.closest('.is-card[data-href]');
  if (!c || e.target.closest('button, a, input, label, select, textarea, video')) return;
  location.hash = c.dataset.href;
});
function isFind(id) {
  return [...((IS.data && IS.data.items) || []), ...((IS.arch && IS.arch.items) || []), ...(IS.detail ? [IS.detail] : [])].find((x) => x.id === id);
}
function isPut(item) {
  [IS.data, IS.arch].forEach((d) => { if (!d) return; const i = d.items.findIndex((x) => x.id === item.id); if (i >= 0) d.items[i] = item; });
  if (IS.detail && IS.detail.id === item.id) { const log = IS.detail.log, ld = IS.detail.log_del; IS.detail = Object.assign(item, item.log ? {} : { log, log_del: ld }); isDetDraw(); }
  const el = $(`#isBody .is-card[data-id="${item.id}"]`); if (el) el.outerHTML = fmtVal(isCard(item));
}

/* ---------------- Ayrıntı: tek sayfada her şey (5.9.12) ---------------- */
async function isDetPage(view, id) {
  setHTML(view, html`<div class="is-det" id="isDet" data-id="${id}">
    <div class="is-back"><a class="btn ghost sm" href="#/sorun" data-act="is-back">${icon('chevL', 'sm')}<span>Birim sorunları</span></a></div>
    <div id="isDetBody"><div class="empty"><div class="spinner"></div></div></div></div>`);
  await isDetLoad(id);
}
// Listeden gelindiyse geri tuşu gibi önceki sayfaya (süzgeç ve kaydırma yerinde kalır)
ACT['is-back'] = () => { if (IS.fromList && history.length > 1) history.back(); else location.hash = '#/sorun'; };
async function isDetLoad(id) {
  let r;
  try { r = await api('issue.get', { id }); } catch (e) { const b = $('#isDetBody'); if (b) setHTML(b, html`<div class="card empty"><div class="e-ico">${icon('alert', 'lg')}</div><h3>${e.message}</h3><p><a href="#/sorun">Birim sorunlarına dön</a></p></div>`); return; }
  isCatsSet(r.cats); IS.manage = !!r.manage; IS.admin = !!r.admin; if (r.video_mb != null) IS.vmb = r.video_mb;
  IS.detail = r.item;
  isDetDraw();
}
function isDetDraw() {
  const box = $('#isDetBody'), x = IS.detail; if (!box || !x || +$('#isDet').dataset.id !== x.id) return;
  document.title = x.title + ' · Birim sorunları';
  const cat = isCatOf(x);
  const opts = IS_STS.filter((s) => s !== x.status);
  setHTML(box, html`<div class="card is-dcard is-t-${cat.c} ${x.urgent ? 'is-urg' : ''}">
      <div class="is-ch"><span class="is-st big is-s-${x.status}"><i></i>${x.label}</span>${x.urgent ? html`<span class="is-urgb">ACİL</span>` : ''}<span class="is-kind">${icon(cat.ic, 'sm')}${cat.n}</span>${isAge(x)}</div>
      <h1 class="is-dh">${x.title}</h1>
      ${x.place ? html`<div class="is-dplace is-t-${cat.c}">${icon('mapPin', 'sm')}${x.place}</div>` : ''}
      ${x.note ? html`<div class="is-dnote">${x.note}</div>` : ''}
      ${x.close_note ? html`<div class="is-snote is-s-${x.status}">${icon(IS_ST_ICON[x.status] || 'info', 'sm')}<span><b>${x.label}:</b> ${x.close_note}</span></div>` : ''}
      ${isMedia(x)}
      <dl class="is-meta">
        <div><dt>Bildiren</dt><dd><b>${x.by_name}</b> · ${fmtDateTime(x.created_at)}</dd></div>
        ${x.closed ? html`<div><dt>Kapatan</dt><dd><b>${x.closed_name || ''}</b> · ${fmtDateTime(x.closed_at)} · ${isDur(x.created_at, x.closed_at)} sürdü</dd></div>`
          : html`<div><dt>Ne zamandır</dt><dd>${isOpenFor(x)}</dd></div>`}
        <div><dt>Doğrulayan</dt><dd>${x.joins ? x.join_names.join(', ') : html`<span class="muted">henüz kimse</span>`}</dd></div>
      </dl>
      ${!x.closed && !x.mine ? html`<div class="is-dbar">${isVerifyBtn(x, true)}<span class="tiny faint">Aynı sorunu siz de gördüyseniz dokunun; sorunun ne kadar yaygın olduğu görünür.</span></div>` : ''}
      ${x.fb ? html`<div class="is-dfb"><b>Bildirene haber ver</b><span class="tiny faint">${x.closed ? 'Sorun yeniden çıktıysa dokunun; bildiren ve kapatan kişiye haber gider.' : 'Tek dokunuşla bildiren kişiye iletilir.'}</span><div class="row" style="gap:8px;flex-wrap:wrap">${isFbBtns(x)}</div></div>` : ''}
    </div>
    ${x.can ? html`<div class="card card-pad is-dst">
      <h3>${icon('list', 'sm')} Durumu değiştir</h3>
      <div class="is-stgrid">${opts.map((s) => html`<button type="button" class="is-sto is-s-${s}" data-act="is-stp" data-id="${x.id}" data-s="${s}">${icon(IS_ST_ICON[s], 'sm')}<span><b>${s === 'open' && x.closed ? 'Yeniden aç' : isLbl(x, s)}</b><em>${IS_ST_HELP[s]}</em></span></button>`)}</div>
      <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn sm" data-act="is-edit" data-id="${x.id}">${icon('edit', 'sm')}<span>Düzenle</span></button>
        <button class="btn sm danger-ghost" data-act="is-del" data-id="${x.id}">${icon('trash', 'sm')}<span>Sil</span></button></div></div>` : ''}
    <div class="card card-pad is-dlog">
      <div class="row" style="gap:8px;align-items:center"><h3 class="grow">${icon('history', 'sm')} Geçmiş</h3>
        ${x.log_del && x.log && x.log.length ? html`<button class="btn sm ghost" data-act="is-log-all" data-id="${x.id}">${icon('trash', 'sm')}<span>Tümünü sil</span></button>` : ''}</div>
      <div class="is-log">${(x.log || []).length ? x.log.map((l) => html`<div><span class="grow"><b>${l.by}</b> ${l.what}<span>${fmtDateTime(l.at)}</span></span>${x.log_del ? html`<button type="button" class="is-logx" data-act="is-log-del" data-id="${x.id}" data-l="${l.id}" aria-label="Bu satırı sil">${icon('x', 'sm')}</button>` : ''}</div>`)
        : html`<p class="small muted" style="margin:0">Geçmiş kaydı yok.</p>`}</div>
    </div>`);
}
ACT['is-open'] = (el, e) => { if (e) e.preventDefault(); location.hash = '#/sorun/' + el.dataset.id; };
window.addEventListener('hashchange', (e) => { IS.fromList = /#\/sorun(\/(arsiv|s-[a-z]+|k-[a-z0-9]+))?$/.test(e.oldURL || '') && /#\/sorun\/\d+$/.test(location.hash); });

/* ---------------- Arşiv ---------------- */
function isMonthName(m) { if (m === 'all') return 'Tüm aylar'; const [y, mo] = m.split('-'); return `${TR_MONTHS[+mo - 1]} ${y}`; }
function isDrawArch() {
  const d = IS.arch;
  const months = d.months || [];
  if (!IS.month) IS.month = months[0] || ymd(new Date()).slice(0, 7);
  const done = d.items.filter((x) => x.status === 'done');
  const mins = done.map((x) => { const a = parseDT(x.created_at), b = parseDT(x.closed_at); return a && b ? (b - a) / 60000 : null; }).filter((v) => v != null);
  const avg = mins.length ? mins.reduce((a, b) => a + b, 0) / mins.length : 0;
  const avgT = !mins.length ? '' : avg < 60 ? `${Math.round(avg)} dk` : avg < 48 * 60 ? `${Math.round(avg / 60)} sa` : `${Math.round(avg / 1440)} gün`;
  setHTML($('#isBody'), html`<div class="is-arch-bar">
      <select class="input" data-change="is-month" aria-label="Ay">${['all', ...months].map((m) => html`<option value="${m}" ${m === IS.month ? raw('selected') : ''}>${isMonthName(m)}</option>`)}</select>
      <select class="input" data-change="is-acat" aria-label="Kategori"><option value="">Tüm kategoriler</option>${IS.cats.map((c) => html`<option value="${c.k}" ${c.k === IS.acat ? raw('selected') : ''}>${c.n}${c.on ? '' : ' (kaldırıldı)'}</option>`)}</select>
      <select class="input" data-change="is-ast" aria-label="Durum"><option value="">Çözülen ve iptal</option><option value="done" ${IS.ast === 'done' ? raw('selected') : ''}>Yalnız çözülen</option><option value="cancel" ${IS.ast === 'cancel' ? raw('selected') : ''}>Yalnız iptal</option></select>
      <input class="input" type="search" placeholder="Ara: başlık, yer, kişi, not" value="${IS.q}" data-input="is-q">
      <button class="btn" data-act="is-xlsx">${icon('download', 'sm')}<span>Excel</span></button></div>
    ${d.items.length ? html`<div class="is-asum small muted">${d.items.length} kayıt${done.length ? html` · ${done.length} çözüldü` : ''}${avgT ? html` · ortalama çözüm süresi <b>${avgT}</b>` : ''}</div><div class="is-list">${isGroup(d.items, 'closed_at')}</div>`
      : html`<div class="card empty"><p class="small muted">${IS.q || IS.acat || IS.ast ? 'Süzgece uyan kapanmış bildirim yok.' : 'Bu dönemde kapanan bildirim yok.'}</p></div>`}`);
}
CHANGE['is-month'] = (el) => { IS.month = el.value; isLoad(); };
CHANGE['is-acat'] = (el) => { IS.acat = el.value; isLoad(); };
CHANGE['is-ast'] = (el) => { IS.ast = el.value; isLoad(); };
let isQT = null;
CHANGE['is-q'] = (el) => { clearTimeout(isQT); isQT = setTimeout(() => { IS.q = el.value.trim(); isLoad().then(() => { const i = $('[data-input=is-q]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }); }, 350); };
ACT['is-xlsx'] = async () => {
  const d = IS.arch; if (!d || !d.items.length) return toast('Dışa aktarılacak kayıt yok', 'err');
  try {
    await loadVendor('exceljs');
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Kapanan bildirimler', { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.addRow(['Kategori', 'Durum', 'Acil', 'Başlık', 'Yer', 'Bildiren', 'Bildirim zamanı', 'Kapatan', 'Kapanış zamanı', 'Süre', 'Doğrulayan', 'Durum notu', 'Not']).font = { bold: true };
    d.items.forEach((x) => ws.addRow([isCatOf(x).n, x.label, x.urgent ? 'evet' : '', x.title, x.place, x.by_name, fmtDateTime(x.created_at), x.closed_name || '', fmtDateTime(x.closed_at), isDur(x.created_at, x.closed_at), x.joins, x.close_note, x.note]));
    [18, 14, 6, 40, 16, 20, 18, 20, 18, 10, 10, 30, 30].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    const buf = await wb.xlsx.writeBuffer();
    downloadBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `birim-sorunlari-${IS.month === 'all' ? 'tum' : IS.month}.xlsx`);
  } catch (e) { toast('Excel dosyası hazırlanamadı. Sayfayı yenileyip tekrar deneyin.', 'err'); }
};

/* ---------------- İşlemler ---------------- */
ACT['is-join'] = async (el) => {
  try {
    const r = await api('issue.join', { id: +el.dataset.id });
    isPut(r.item);
    toast(r.item.joined ? 'Doğruladınız: aynı sorunu siz de gördünüz' : 'Doğrulamanız geri alındı');
    const h = $('.home-ext-sorun'); if (h) isHomeCard(h);
  } catch (e) { toast(e.message, 'err'); }
};
ACT['is-fb'] = async (el) => {
  try {
    const r = await api('issue.fb', { id: +el.dataset.id, v: el.dataset.v });
    if (IS.detail && IS.detail.id === r.item.id) { IS.detail = r.item; isDetDraw(); }
    toast(el.dataset.v === 'fixed' ? 'Bildirene “düzelmiş görünüyor” diye iletildi' : 'Bildirene “sorun sürüyor” diye iletildi');
  } catch (e) { toast(e.message, 'err'); }
};
async function isSetStatus(id, status, note) {
  const r = await api('issue.status', { id, status, note: note || '' });
  isSetOpen(r.counts);
  isRefresh();
  return r.item;
}
/** Durum seçimi: kartta "Durumu değiştir" — büyük, açıklamalı seçenekler */
ACT['is-sto'] = (el) => {
  const x = isFind(+el.dataset.id); if (!x) return;
  const m = openModal({ title: 'Durumu değiştir', size: 'narrow', body: html`<p class="small muted" style="margin:0 0 10px">${x.title}${x.place ? ' · ' + x.place : ''}</p>
    <div class="is-stgrid one">${IS_STS.filter((s) => s !== x.status).map((s) => html`<button type="button" class="is-sto is-s-${s}" data-st="${s}">${icon(IS_ST_ICON[s], 'sm')}<span><b>${isLbl(x, s)}</b><em>${IS_ST_HELP[s]}</em></span></button>`)}</div>` });
  m.el.addEventListener('click', (e) => { const b = e.target.closest('[data-st]'); if (!b) return; m.close(); isStatusAsk(x, b.dataset.st); });
};
ACT['is-stp'] = (el) => { const x = isFind(+el.dataset.id); if (x) isStatusAsk(x, el.dataset.s); };
/** Seçilen durum: kısa not (isteğe bağlı) ve onay */
function isStatusAsk(x, st) {
  const lbl = st === 'open' && x.closed ? 'Yeniden aç' : isLbl(x, st);
  const ph = { done: x.cat && x.cat.t === 'malzeme' ? 'ör. depodan 2 kutu geldi' : 'ör. teknik servis kartı değiştirdi', part: 'ör. parça siparişi verildi, 1 hafta', fail: 'ör. cihaz değişecek, yenisi istendi', wait: 'ör. teknik servis arandı', cancel: 'ör. yanlış bildirim', open: 'ör. sorun yeniden başladı' }[st] || '';
  const m = openModal({ title: lbl, size: 'narrow', body: html`<form class="stack" data-form="is-stf" id="isStF">
      <p class="small muted" style="margin:0">${x.title}</p>
      <div class="field"><label>Not (isteğe bağlı)</label><input class="input" name="note" maxlength="300" placeholder="${ph}"></div>
      <p class="tiny faint" style="margin:0">${isClosedSt(st) ? 'Kapanan bildirim arşive geçer; adınız “Kapatan” olarak yazılır. ' : ''}Bildiren ve doğrulayanlara haber gider.</p>
      <div class="form-error hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" form="isStF" type="submit">${icon(IS_ST_ICON[st] || 'check', 'sm')}<span>${lbl}</span></button>` });
  FORMS['is-stf'] = (f) => submitForm(f, async (d) => { const it = await isSetStatus(x.id, st, d.note); m.close(); toast(`Durum: ${it.label}`); });
}
async function isDelete(x) {
  if (!(await confirmDialog({ title: 'Bildirim silinsin mi?', text: `“${x.title}” ve geçmişi kalıcı olarak silinir; arşivde de görünmez. Sorun giderildiyse silmek yerine “${isLbl(x, 'done')}” ya da “İptal” deyin.`, ok: 'Sil', danger: true }))) return;
  try { const r = await api('issue.delete', { id: x.id }); isSetOpen(r.counts); toast('Silindi'); if ($('#isDet')) location.hash = '#/sorun'; else isRefresh(); } catch (e) { toast(e.message, 'err'); }
}
ACT['is-del'] = (el) => { const x = isFind(+el.dataset.id); if (x) isDelete(x); };
ACT['is-edit'] = (el) => { const x = isFind(+el.dataset.id); if (x) isForm(x); };
ACT['is-menu'] = (el) => {
  const x = isFind(+el.dataset.id); if (!x) return;
  openMenu(el, [
    { id: 'h', icon: 'eye', label: 'Ayrıntı ve geçmiş', run: () => { location.hash = '#/sorun/' + x.id; } },
    { id: 'e', icon: 'edit', label: 'Düzenle', run: () => isForm(x) },
    '-',
    { id: 'd', icon: 'trash', label: 'Sil', danger: true, run: () => isDelete(x) },
  ]);
};
ACT['is-log-del'] = async (el) => {
  try { const r = await api('issue.log.del', { id: +el.dataset.id, log: +el.dataset.l }); IS.detail = r.item; isDetDraw(); toast('Geçmiş satırı silindi'); } catch (e) { toast(e.message, 'err'); }
};
ACT['is-log-all'] = async (el) => {
  if (!(await confirmDialog({ title: 'Geçmiş silinsin mi?', text: 'Bu bildirimin tüm geçmiş satırları kalıcı olarak silinir. Bildirimin kendisi kalır.', ok: 'Tümünü sil', danger: true }))) return;
  try { const r = await api('issue.log.del', { id: +el.dataset.id, all: true }); IS.detail = r.item; isDetDraw(); toast('Geçmiş silindi'); } catch (e) { toast(e.message, 'err'); }
};

/* ---------------- Ayarlar (birim yöneticisi) ---------------- */
ACT['is-cfg'] = async () => {
  if (!IS.ntf) { try { const d = await api('issue.list', { view: 'open' }); IS.ntf = d.ntf || null; isCatsSet(d.cats); } catch (e) { /* */ } }
  const n = IS.ntf || { new: 'staff', close: true, home: 3 };
  const hn = n.home == null ? 3 : n.home;
  const m = openModal({ title: 'Birim sorunları ayarları', size: 'narrow', body: html`<form class="stack" data-form="is-cfg" id="isCfgF">
      <button type="button" class="is-catbtn" data-act="is-cats" data-scope="u">${icon('layers')}<span><b>Kategoriler</b><em>Ekle, adını değiştir, gizle, sırala (${IS.cats.filter((c) => c.on).length} kategori)</em></span>${icon('chevR', 'sm')}</button>
      <div class="field"><label>Ana ekranda kaç bildirim görünsün</label>
        <select class="input" name="home">${[0, 1, 2, 3, 4, 5, 6, 8, 10].map((k) => html`<option value="${k}" ${k === hn ? raw('selected') : ''}>${k === 0 ? 'Hiçbiri (yalnız sayaçlar)' : k + ' bildirim' + (k === 3 ? ' (varsayılan)' : '')}</option>`)}</select>
        <div class="tiny faint">En acilden başlayarak (önce acil ve giderilemeyenler), yeri ve notuyla birlikte. Birimdeki herkesin ana ekranında geçerli.</div></div>
      <div class="field"><label>Yeni sorun bildirildiğinde</label>
        ${[['staff', 'Yönetici ve sorumlulara', 'Önerilen'], ['all', 'Birimdeki herkese', 'Kalabalık birimde çok bildirim olur'], ['none', 'Kimseye', 'Yalnız panoda görünür; “Acil” işaretlenenler yine yönetici ve sorumlulara gider']].map(([k, l, h]) => html`
        <label class="pick" style="border:1px solid var(--border);border-radius:10px"><input type="radio" name="new" value="${k}" ${n.new === k ? raw('checked') : ''}><div><div class="small"><b>${l}</b></div><div class="tiny faint">${h}</div></div></label>`)}</div>
      <label class="switch"><input type="checkbox" name="close" ${n.close ? raw('checked') : ''}><span class="track"></span><span class="s-text"><b>Durum değişince bildirene ve doğrulayanlara haber ver</b><span>Serviste, parça bekleniyor, giderilemedi, çözüldü…</span></span></label>
      <p class="tiny faint" style="margin:0">Herkes kendi telefonunda Hesabım › Bildirimler › “Birim sorunları”ndan bu bildirimleri ayrıca kapatabilir.</p>
      <div class="form-error hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" form="isCfgF" type="submit">Kaydet</button>` });
  FORMS['is-cfg'] = (f) => submitForm(f, async (d) => { const r = await api('issue.cfg', { new: d.new, close: !!d.close, home: +d.home }); IS.ntf = r.ntf; m.close(); toast('Ayarlar kaydedildi'); isRefresh(); });
};

/* ---------------- Kategori yönetimi (sistem yöneticisi: genel · birim yöneticisi: birim) ---------------- */
const IS_TYPE_N = { ariza: ['Arıza', 'Arızada → Serviste → Parça bekleniyor → Çözüldü'], malzeme: ['Malzeme', 'Eksik → Temin bekliyor → Sipariş verildi → Temin edildi'], sorun: ['Genel', 'Bildirildi → İlgileniliyor → Çözüldü'] };
ACT['is-cats'] = (el) => isCatsModal(el.dataset.scope || 'u');
async function isCatsModal(scope) {
  const ep = scope === 'sa' ? 'sa.issue.cats' : 'issue.cats';
  let d;
  try { d = await api(ep); } catch (e) { return toast(e.message, 'err'); }
  const m = openModal({ title: scope === 'sa' ? 'Birim sorunları kategorileri (tüm birimler)' : 'Birim sorunları kategorileri', body: '', foot: html`<button class="btn" data-close>Kapat</button>` });
  const run = async (p) => { try { d = await api(ep, p); draw(); isRefresh(); } catch (e) { toast(e.message, 'err'); } };
  const draw = () => {
    m.setBody(html`<p class="small muted" style="margin:0 0 10px">${scope === 'sa' ? 'Bu liste tüm birimlerde görünür. Birim yöneticileri kendi birimlerinde gizleyebilir, adını değiştirebilir ve kendi kategorilerini ekleyebilir.'
      : d.multi ? 'Genel kategoriler sistem yöneticisinden gelir: birimde gizleyebilir ya da adını değiştirebilirsiniz. “Birime özel” olanlar yalnız sizin biriminizde görünür.' : 'Bildir penceresinde bu sırayla görünür.'} Kaldırılan kategorinin eski bildirimleri arşivde adıyla kalır.</p>
      <div class="is-cats">${d.cats.map((c, i) => html`<div class="is-catr is-t-${c.c} ${c.hid ? 'hid' : ''}">
        <span class="is-cati">${icon(c.ic)}</span>
        <span class="grow"><b>${c.n}</b><em>${c.h || ''}${c.h ? ' · ' : ''}${IS_TYPE_N[c.t][0]} tipi${scope === 'u' ? (c.g ? ' · genel' : ' · birime özel') : ''}${c.used ? ` · ${c.used} bildirim` : ''}${c.hid ? ' · gizli' : ''}</em></span>
        <span class="is-catb">
          <button type="button" class="btn sm ghost icon" data-c="up" data-k="${c.k}" aria-label="Yukarı" ${i === 0 ? raw('disabled') : ''}>${icon('up', 'sm')}</button>
          <button type="button" class="btn sm ghost icon" data-c="down" data-k="${c.k}" aria-label="Aşağı" ${i === d.cats.length - 1 ? raw('disabled') : ''}>${icon('down', 'sm')}</button>
          <button type="button" class="btn sm ghost icon" data-c="edit" data-k="${c.k}" aria-label="Düzenle">${icon('edit', 'sm')}</button>
          ${c.hid ? html`<button type="button" class="btn sm" data-c="show" data-k="${c.k}">Göster</button>`
            : html`<button type="button" class="btn sm ghost icon" data-c="del" data-k="${c.k}" aria-label="${scope === 'u' && c.g ? 'Birimde gizle' : 'Kaldır'}" title="${scope === 'u' && c.g ? 'Birimde gizle' : 'Kaldır'}">${icon(scope === 'u' && c.g ? 'eyeOff' : 'trash', 'sm')}</button>`}
        </span></div>`)}</div>
      <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap"><button type="button" class="btn primary" data-c="add">${icon('plus', 'sm')}<span>Kategori ekle</span></button>
        ${scope === 'sa' ? html`<button type="button" class="btn ghost" data-c="reset">Varsayılanlara dön</button>` : ''}</div>`);
  };
  const form = (c) => {
    const isG = scope === 'u' && c && c.g;
    const cur = c || { n: '', h: '', t: 'ariza', ic: 'alert', c: 'blue' };
    m.setBody(html`<form class="stack" data-form="is-catf" id="isCatF">
      <div class="field"><label>Ad</label><input class="input" name="n" maxlength="40" required value="${cur.n}" placeholder="ör. Asansör, Mutfak, Oksijen"></div>
      <div class="field"><label>Açıklama (isteğe bağlı)</label><input class="input" name="h" maxlength="80" value="${cur.h}" placeholder="ör. Asansör ve yürüyen merdiven"><div class="tiny faint">Bildir penceresinde adın altında küçük yazar; ne zaman seçileceğini anlatır.</div></div>
      <div class="field"><label>Tip (durum adlarını belirler)</label>
        ${Object.entries(IS_TYPE_N).map(([k, [l, h]]) => html`<label class="pick" style="border:1px solid var(--border);border-radius:10px"><input type="radio" name="t" value="${k}" ${k === cur.t ? raw('checked') : ''} ${isG ? raw('disabled') : ''}><div><div class="small"><b>${l}</b></div><div class="tiny faint">${h}</div></div></label>`)}
        ${isG ? html`<div class="tiny faint">Genel kategorinin tipini yalnız sistem yöneticisi değiştirir.</div>` : ''}</div>
      <div class="field"><label>Simge</label><div class="is-icg">${d.icons.map((ic) => html`<label><input type="radio" name="ic" value="${ic}" ${ic === cur.ic ? raw('checked') : ''}><span>${icon(ic)}</span></label>`)}</div></div>
      <div class="field"><label>Renk</label><div class="is-clg">${d.colors.map((k) => html`<label class="is-t-${k}"><input type="radio" name="c" value="${k}" ${k === cur.c ? raw('checked') : ''}><span></span></label>`)}</div></div>
      <div class="form-error hidden" data-err></div>
      <div class="row" style="gap:8px"><button type="button" class="btn" data-c="back">Vazgeç</button><button class="btn primary" type="submit">${c ? 'Kaydet' : 'Ekle'}</button></div></form>`);
    FORMS['is-catf'] = (f) => submitForm(f, async (v) => { d = await api(ep, { op: 'save', k: c ? c.k : '', n: v.n, h: v.h, t: v.t || cur.t, ic: v.ic, c: v.c }); toast(c ? 'Kaydedildi' : 'Kategori eklendi'); draw(); isRefresh(); });
  };
  m.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-c]'); if (!b || b.disabled) return;
    const c = d.cats.find((x) => x.k === b.dataset.k);
    const op = b.dataset.c;
    if (op === 'add') return form(null);
    if (op === 'edit') return form(c);
    if (op === 'back') return draw();
    if (op === 'up' || op === 'down') return run({ op: 'move', k: c.k, dir: op === 'up' ? -1 : 1 });
    if (op === 'show') return run({ op: 'show', k: c.k });
    if (op === 'reset') { if (await confirmDialog({ title: 'Varsayılan kategorilere dönülsün mü?', text: 'Eklediğiniz genel kategoriler listeden kalkar (eski bildirimler adıyla kalır).', ok: 'Varsayılana dön' })) run({ op: 'reset' }); return; }
    if (op === 'del') {
      const hide = scope === 'u' && c.g;
      if (await confirmDialog({ title: hide ? `“${c.n}” birimde gizlensin mi?` : `“${c.n}” kaldırılsın mı?`, text: hide ? 'Bildir penceresinde görünmez; istediğiniz zaman yeniden gösterebilirsiniz. Eski bildirimler kalır.' : 'Bildir penceresinden kalkar. Bu kategorideki eski bildirimler silinmez, adıyla görünür.', ok: hide ? 'Gizle' : 'Kaldır', danger: !hide })) run({ op: 'del', k: c.k });
    }
  });
  draw();
}

/* ---------------- Bildir / düzenle penceresi ---------------- */
ACT['is-new'] = async () => {
  // Kategoriler yönetici tarafından az önce değişmiş olabilir: pencere her açılışta güncel listeyle açılır
  { try { const r = await api('issue.summary'); IS.vmb = r.video_mb; isCatsSet(r.cats); } catch (e) { /* video alanı çıkmaz */ } }
  isForm(null, IS.tab === 'acik' && $('#isBody') ? IS.cat : '');
};
function isStOpts(cat, cur) {
  return IS_STS.map((s) => html`<option value="${s}" ${s === cur ? raw('selected') : ''}>${(IS_LBL[cat.t] || IS_LBL.sorun)[s]}${isClosedSt(s) ? ' (arşive)' : ''}</option>`);
}
CHANGE['is-kind'] = (el) => {
  const sel = el.form.querySelector('select[name=status]'); if (!sel) return;
  const c = IS.cats.find((x) => x.k === el.value) || { t: 'sorun' };
  setHTML(sel, isStOpts(c, sel.value));
};
function isForm(x, preCat) {
  const edit = !!x;
  const cats = IS.cats.filter((c) => c.on || (edit && c.k === x.kind));
  const kind = x ? x.kind : (preCat && cats.some((c) => c.k === preCat) ? preCat : '');
  const manage = edit ? IS.manage : (IS.manage || isAdmin() || canManage('sorun'));
  const people = (S.people || []).filter((p) => p.status === undefined || p.status === 'active').slice().sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const places = IS.places || [];
  const m = openModal({ title: edit ? 'Bildirimi düzenle' : 'Sorun bildir', size: 'is-modal', body: html`<form class="stack is-form" data-form="is-save" id="isSaveF">
      ${edit ? '' : html`<p class="small muted" style="margin:0">Birimdeki herkes görür. Adınız, tarih ve saat bildirimde yazar.</p>`}
      <div class="field"><label>Ne ile ilgili?</label>
        <div class="is-kinds" role="radiogroup" aria-label="Kategori">${cats.map((c) => html`<label class="is-kd is-t-${c.c}"><input type="radio" name="kind" value="${c.k}" ${c.k === kind ? raw('checked') : ''} data-change="is-kind"><span>${icon(c.ic)}<b>${c.n}</b>${c.h ? html`<em>${c.h}</em>` : ''}</span></label>`)}</div></div>
      <div class="field"><label>Ne oldu?</label><textarea class="textarea is-grow" name="title" rows="1" maxlength="140" required placeholder="ör. Defibrilatör şarj olmuyor" data-input="is-sim" autocomplete="off">${x ? x.title : ''}</textarea></div>
      <div id="isSim"></div>
      <div class="field"><label>Yer (isteğe bağlı)</label><input class="input" name="place" maxlength="60" value="${x ? x.place : ''}" placeholder="ör. Yatak 3, ilaç odası">
        ${places.length ? html`<div class="is-pl">${places.map((p) => html`<button type="button" class="is-plc" data-act="is-place" data-v="${p}">${p}</button>`)}</div>` : ''}</div>
      <div class="field"><label>Not (isteğe bağlı)</label><textarea class="textarea is-grow" name="note" rows="4" maxlength="1000" placeholder="Ayrıntı, kime haber verildi…">${x ? x.note : ''}</textarea></div>
      <label class="switch is-urgsw"><input type="checkbox" name="urgent" ${x && x.urgent ? raw('checked') : ''}><span class="track"></span><span class="s-text"><b>Acil</b><span>Hemen bakılmalı (hasta güvenliği, çalışmayan hayati cihaz). Listenin en üstünde kırmızı görünür.</span></span></label>
      ${edit ? html`<div class="field"><label>Durum</label><select class="input" name="status">${isStOpts(isCatOf(x), x.status)}</select>
          <input class="input" name="st_note" maxlength="300" placeholder="Durum notu (isteğe bağlı), ör. parça siparişi verildi" style="margin-top:6px"></div>`
        : html`<label class="switch"><input type="checkbox" name="done"><span class="track"></span><span class="s-text"><b>Sorun zaten giderildi</b><span>Yalnız kayda geçer, doğrudan arşive eklenir; kimseye haber gitmez.</span></span></label>`}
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
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" form="isSaveF" type="submit">${edit ? 'Kaydet' : html`${icon('megaphone', 'sm')}<span>Bildir</span>`}</button>` });
  // Yazdıkça büyüyen alanlar; başlıkta Enter alt satır açmaz
  $$('.is-grow', m.el).forEach((t) => {
    const fit = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
    t.addEventListener('input', fit); fit();
    if (t.name === 'title') t.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  });
  IS.simSkip = edit ? x.id : 0;
  IS.ph = { keep: edit ? (x.photos || []).slice() : [], add: [] };
  isPhDraw();
  IS.vd = { keep: edit ? (x.videos || []).slice() : [], add: [] };
  isVdDraw();
  FORMS['is-save'] = (f) => submitForm(f, async (d) => {
    if (!d.kind) throw new Error('Ne ile ilgili olduğunu seçin (ör. Cihaz arızası).');
    // Video yüklemesi sürüyorsa bitmesi beklenir (pencere açık kalır, ilerleme görünür)
    const vAdd = IS.vd.add.filter((v) => !v.gone);
    if (vAdd.some((v) => !v.id && !v.err)) { toast('Video yükleniyor; bitince kaydedilecek'); await Promise.all(vAdd.map((v) => v.pr.catch(() => null))); }
    if (vAdd.some((v) => v.err)) throw new Error('Bir video yüklenemedi. Çıkarıp yeniden ekleyin.');
    const p = { kind: d.kind, title: d.title.replace(/\s+/g, ' ').trim(), place: d.place, note: d.note, urgent: !!d.urgent, by_id: d.by_id ? +d.by_id : null, keep: IS.ph.keep.map((k) => k.f), photos: IS.ph.add,
      keep_v: IS.vd.keep.map((v) => v.f), videos: vAdd.map((v) => v.id) };
    if (edit) {
      const r = await api('issue.edit', Object.assign(p, { id: x.id, status: d.status || x.status, st_note: d.st_note || '' }));
      isSetOpen(r.counts); isPut(r.item); m.close(); toast('Kaydedildi'); isRefresh(); return;
    }
    p.status = d.done ? 'done' : 'open';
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
        <div class="is-ch"><span class="is-st is-s-${x.status}"><i></i>${x.label}</span>${x.urgent ? html`<span class="is-urgb">ACİL</span>` : ''}<span class="is-kind">${icon(isCatOf(x).ic, 'sm')}${isCatOf(x).n}</span></div>
        <h2 class="dpv-h">${x.title}${x.place ? html`<span class="is-plb is-t-${isCatOf(x).c}">${icon('mapPin', 'sm')}${x.place}</span>` : ''}</h2>
        ${x.note ? html`<p class="dpv-note">${x.note}</p>` : ''}
        <div class="dpv-who">Bildiren <b>${x.by_name}</b> · ${isWhen(x.created_at)}${x.joins ? html` · Doğrulayan: ${x.join_names.join(', ')}` : ''} · ${isMB(v.size)}</div>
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
  setHTML(box, html`<div class="card card-pad stack"><div><h3 style="font-size:15px">${icon('layers', 'sm')} Birim sorunları: kategoriler (tüm birimler)</h3>
      <p class="small muted" style="margin:0">Bildir penceresindeki seçenekler (Cihaz arızası, Eksik malzeme, Bina ve tesisat…). Birim yöneticileri kendi birimlerinde gizleyebilir, adını değiştirebilir ve birime özel kategori ekleyebilir.</p></div>
    <div><button type="button" class="btn" data-act="is-cats" data-scope="sa">${icon('edit', 'sm')}<span>Kategorileri düzenle</span></button></div></div>
  <form class="card card-pad stack" data-form="is-sa">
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
    setHTML(box, items.length ? html`<div class="is-sim"><b>Benzer açık bildirim var</b>${items.map((x) => html`<div class="is-sim-r"><span class="grow">${x.title}${x.place ? ' · ' + x.place : ''} <em>${x.by_name}, ${isWhen(x.created_at)}${x.joins ? ` · ${x.joins} kişi doğruladı` : ''}</em></span>
        ${x.mine ? html`<span class="tiny faint">sizin</span>` : html`<button type="button" class="btn sm ${x.joined ? '' : 'primary'}" data-act="is-sim-join" data-id="${x.id}">${x.joined ? 'Doğruladınız' : 'Doğrula'}</button>`}</div>`)}
      <div class="tiny faint">Aynı sorunsa yeni bildirim açmak yerine “Doğrula”ya dokunun.</div></div>` : '');
  }, 300);
};
ACT['is-sim-join'] = async (el) => {
  try {
    const r = await api('issue.join', { id: +el.dataset.id });
    if (!r.item.joined) await api('issue.join', { id: +el.dataset.id }); // zaten doğruladıysa geri almasın
    const b = el.closest('.overlay').querySelector('[data-act=close-modal]'); if (b) b.click();
    toast('Doğruladınız: bildirimde adınız görünür'); isRefresh();
  } catch (e) { toast(e.message, 'err'); }
};
