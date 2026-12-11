/* dupcii — Klinik Araçlar: Akademi (5.3.0). klinik.js ilk açılışta yükler.
   Eğitim videoları: alan (ör. Yoğun bakım) › oynatma listesi › video. Video YouTube bağlantısıdır; dosya saklanmaz,
   oynatıcı (youtube-nocookie) yalnız "Oynat"a basınca yüklenir. Kayıtlar Genel / Hastane / Birim düzeyinde; her düzey kendi
   alanını, listesini ve videosunu ekler (alt düzey üst düzeyin listesine video ekleyebilir). İzleme durumu ve "Listem" yalnız bu cihazda. */
'use strict';

const KA = { list: null, q: '', area: '', fav: false, view: 'home', key: '', play: '' };
const KA_KIND = { area: 'Alan', list: 'Oynatma listesi', video: 'Video' };
const KA_YT = /^[A-Za-z0-9_-]{11}$/;

function kaLs(k, def) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? def : v; } catch (e) { return def; } }
function kaLsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* */ } }
const kaFavs = () => { const v = kaLs('nm-ka-fav', []); return Array.isArray(v) ? v : []; };
const kaSeen = () => { const v = kaLs('nm-ka-seen', {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
const kaNorm = (s) => String(s || '').toLocaleLowerCase('tr-TR').replace(/[çğıöşüâîû]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' }[c]));

/* ---------------- Veri ---------------- */
const kaOrd = (a, b) => (a.data.order || 0) - (b.data.order || 0) || String(a.data.name).localeCompare(String(b.data.name), 'tr', { numeric: true });
function kaAll(kind) { return KA.list ? KA.list.items.filter((x) => x.data && x.data.kind === kind) : []; }
// Aynı anahtar birden çok düzeyde olabilir (ör. hastanenin de "Acil" alanı): en yakın düzey gösterilir, içerikler birleşir
function kaUniq(kind) {
  const m = new Map();
  kaAll(kind).forEach((x) => { const o = m.get(x.data.key); if (!o || KA_RANK[x.scope] > KA_RANK[o.scope]) m.set(x.data.key, x); });
  return [...m.values()].sort(kaOrd);
}
const KA_RANK = { g: 0, h: 1, t: 2 };
const kaAreas = () => kaUniq('area');
const kaLists = (area) => kaUniq('list').filter((l) => !area || l.data.area === area);
const kaVideos = (list) => kaUniq('video').filter((v) => !list || v.data.list === list);
const kaArea = (k) => kaAreas().find((x) => x.data.key === k) || null;
const kaListBy = (k) => kaLists().find((x) => x.data.key === k) || null;
const kaVideo = (k) => kaVideos().find((x) => x.data.key === k) || null;
const kaThumb = (v) => 'https://i.ytimg.com/vi/' + v.data.yt + '/hqdefault.jpg';
const kaWatchUrl = (v) => (v.data.short ? 'https://www.youtube.com/shorts/' : 'https://www.youtube.com/watch?v=') + v.data.yt;
function kaProgress(list) { const vs = kaVideos(list), s = kaSeen(); return { n: vs.length, seen: vs.filter((v) => s[v.data.key]).length }; }
function kaSearch() {
  const q = kaNorm(KA.q).trim(), favs = kaFavs();
  let L = kaVideos();
  if (KA.fav) L = L.filter((v) => favs.includes(v.data.key));
  if (KA.area) L = L.filter((v) => { const l = kaListBy(v.data.list); return l && l.data.area === KA.area; });
  if (q) {
    const hay = (v) => { const l = kaListBy(v.data.list); return kaNorm([v.data.name, v.data.desc, (v.data.tags || []).join(' '), l ? l.data.name : ''].join(' ')); };
    L = L.filter((v) => q.split(/\s+/).every((w) => hay(v).includes(w)));
  }
  return L;
}

/* ---------------- Ekran ---------------- */
async function kxAkademiMount(box, sub, key) {
  KA.view = sub === 'liste' && key ? 'list' : sub === 'video' && key ? 'video' : 'home';
  KA.key = KA.view === 'home' ? '' : key;
  KA.play = '';
  setHTML(box, html`<div class="stack" id="kaBox"><section class="card card-pad"><div class="skel" style="height:14px;width:40%"></div></section></div>`);
  await kaLoad();
}
async function kaLoad() {
  try { KA.list = await api('kx.list', { tool: 'akademi' }); } catch (e) {
    const m = $('#kaBox'); if (m) setHTML(m, html`<div class="card card-pad stack"><p class="small">${e.message}</p><div><button class="btn" data-act="reload">Yenile</button></div></div>`); return;
  }
  kaRender();
}
function kaGo(view, key) {
  KA.view = view; KA.key = key || ''; KA.play = '';
  try { history.pushState(null, '', '#/klinik/akademi' + (view === 'list' ? '/liste/' + key : view === 'video' ? '/video/' + key : '')); } catch (e) { /* */ }
  kaRender();
  const b = $('#kaBox'); if (b) b.scrollIntoView({ block: 'start' });
}
function kaRender() {
  const el = $('#kaBox');
  if (!el || !KA.list) return;
  if (KA.view === 'video' && !kaVideo(KA.key)) KA.view = 'home';
  if (KA.view === 'list' && !kaListBy(KA.key)) KA.view = 'home';
  const L = KA.list, mine = L.mine || [];
  setHTML(el, html`${L.sa && L.approvals.length ? html`<div class="card"><div class="card-head"><h3 class="row" style="gap:6px">${icon('checkCircle', 'sm')}<span>Onay bekleyenler</span><span class="badge warn">${L.approvals.length}</span></h3></div>
      <div class="list">${L.approvals.map((p) => kxApprovalRow(p, 'ka-decide'))}</div></div>` : ''}
    <section class="card card-pad ka-main" id="kaMain">${KA.view === 'video' ? kaVideoHtml(kaVideo(KA.key)) : KA.view === 'list' ? kaListHtml(kaListBy(KA.key)) : kaHomeHtml()}</section>
    ${mine.length ? html`<div class="card"><div class="card-head"><h3>${icon('clock', 'sm')} Birimin önerileri</h3></div><div class="list">${mine.map((p) => html`<div class="list-row"><div class="grow" style="min-width:0">
        <div class="lr-t">${p.title} <span class="badge ${p.status === 'rejected' ? 'danger' : 'warn'}">${p.status === 'rejected' ? 'Reddedildi' : 'Onay bekliyor'}</span> <span class="badge tone-${KX_TONE[p.scope]}">${KX_SCOPE[p.scope]}</span> <span class="badge">${KA_KIND[p.data.kind] || ''}${p.replaces ? ' · değişiklik' : ''}</span></div>
        <div class="lr-s">${kxSummary(p.data)}</div>${p.reason ? html`<div class="tiny" style="color:var(--danger)">Ret nedeni: ${p.reason}</div>` : ''}</div>
        <button class="btn sm icon ghost" data-act="ka-editp" data-id="${p.id}" aria-label="Düzelt">${icon('edit', 'sm')}</button><button class="btn sm icon ghost" data-act="ka-wd" data-id="${p.id}" aria-label="Geri çek">${icon('trash', 'sm')}</button></div>`)}</div></div>` : ''}`);
}

function kaCrumb(parts) {
  return html`<nav class="kx-trail small ka-crumb" aria-label="Konum"><button type="button" class="linkish" data-act="ka-home">Akademi</button>${parts.map((p) => html` › ${p.k ? html`<button type="button" class="linkish" data-act="${p.act}" data-k="${p.k}">${p.t}</button>` : html`<b>${p.t}</b>`}`)}</nav>`;
}
function kaAddBtn() {
  return KA.list.add.length ? html`<button type="button" class="btn sm primary" data-act="ka-add">${icon('plus', 'sm')}<span>Ekle</span></button>` : '';
}
function kaListCard(l) {
  const vs = kaVideos(l.data.key), p = kaProgress(l.data.key), a = kaArea(l.data.area), pct = p.n ? Math.round((p.seen / p.n) * 100) : 0;
  return html`<button type="button" class="ka-card" data-act="ka-list" data-k="${l.data.key}">
    <span class="ka-cover">${vs.length ? html`<img src="${kaThumb(vs[0])}" alt="" loading="lazy" referrerpolicy="no-referrer">` : html`<span class="ka-cover-empty">${icon('play')}</span>`}<span class="ka-count">${p.n} video</span></span>
    <span class="ka-card-b"><b>${l.data.name}</b><span class="tiny faint ellipsis">${a ? (a.data.icon ? a.data.icon + ' ' : '') + a.data.name : ''}${l.scope !== 'g' ? ' · ' + (l.scope === 'h' ? 'Hastane' : 'Birim') : ''}</span>
      ${p.n ? html`<span class="ka-prog" aria-label="${p.seen + ' / ' + p.n + ' izlendi'}"><span style="width:${pct}%"></span></span><span class="tiny faint">${p.seen} / ${p.n} izlendi</span>` : ''}</span></button>`;
}
function kaVideoRow(v, opts = {}) {
  const s = kaSeen()[v.data.key], fav = kaFavs().includes(v.data.key), l = opts.list ? kaListBy(v.data.list) : null;
  return html`<div class="list-row ka-vrow ${opts.on ? 'on' : ''}" role="listitem">
    <button type="button" class="ka-vpick grow" data-act="ka-video" data-k="${v.data.key}">
      <span class="ka-vthumb"><img src="${kaThumb(v)}" alt="" loading="lazy" referrerpolicy="no-referrer">${s ? html`<span class="ka-seen" aria-label="İzlendi">${icon('check', 'sm')}</span>` : ''}</span>
      <span class="ka-vtxt"><span class="lr-t">${opts.n ? html`<span class="faint">${opts.n}.</span> ` : ''}${v.data.name}</span>
        <span class="lr-s ellipsis">${[l ? l.data.name : '', v.data.short ? 'Kısa video' : '', v.scope !== 'g' ? (v.scope === 'h' ? 'Hastane' : 'Birim') : '', (v.data.tags || []).map((t) => '#' + t).join(' ')].filter(Boolean).join(' · ')}</span></span></button>
    <button type="button" class="icon-btn sm kh-star ${fav ? 'on' : ''}" data-act="ka-fav" data-k="${v.data.key}" aria-label="${fav ? 'Listemden çıkar' : 'Listeme ekle'}" aria-pressed="${fav ? 'true' : 'false'}">${fav ? '★' : '☆'}</button></div>`;
}

function kaHomeHtml() {
  const L = KA.list, areas = kaAreas(), nv = kaVideos().length;
  const last = kaLs('nm-ka-last', null), lv = last && last.k ? kaVideo(last.k) : null;
  const searching = KA.q.trim() || KA.fav;
  const lists = kaLists(KA.area);
  const chip = (v, l, n) => html`<button type="button" class="kx-chip ${KA.area === v && !KA.fav ? 'on' : ''}" data-act="ka-area" data-v="${v}">${l}${n != null ? html` <span class="faint">${n}</span>` : ''}</button>`;
  return html`<div class="kh-head"><div class="grow" style="min-width:0"><h2 class="kh-title">${icon('play', 'sm')} Akademi</h2>
      <p class="small muted" style="margin:4px 0 0">${nv ? nv + ' eğitim videosu, ' + kaLists().length + ' oynatma listesi.' : 'Henüz yayında video yok.'}</p></div>${kaAddBtn()}</div>
    ${!nv ? html`<p class="small muted">${L.sa ? 'Genel videoları Sistem yönetimi › Klinik › Akademi › “Genel içerik” penceresinden ekleyin ya da dosyadan içe aktarın.' : L.add.length ? '“Ekle” ile biriminizin ya da hastanenizin alanını, listesini ve videosunu ekleyebilirsiniz.' : 'Videoları sistem yöneticisi ve yetkili birimler ekler.'}</p>` : ''}
    ${nv ? html`<div class="kx-search">${icon('search', 'sm')}<input class="input" type="search" data-input="ka-q" value="${KA.q}" placeholder="Video, konu ya da etiket ara" aria-label="Akademi'de ara" autocomplete="off"></div>
      <div class="kx-chips" style="margin-top:10px">${chip('', 'Tümü')}${areas.map((a) => chip(a.data.key, (a.data.icon ? a.data.icon + ' ' : '') + a.data.name, kaLists(a.data.key).length))}
        <button type="button" class="kx-chip ${KA.fav ? 'on' : ''}" data-act="ka-favs">★ Listem</button></div>` : ''}
    ${lv && !searching ? html`<button type="button" class="ka-resume" data-act="ka-video" data-k="${lv.data.key}"><span class="ka-vthumb"><img src="${kaThumb(lv)}" alt="" loading="lazy" referrerpolicy="no-referrer"></span>
      <span class="grow" style="min-width:0"><span class="tiny faint">Son açtığınız</span><b class="ellipsis" style="display:block">${lv.data.name}</b><span class="tiny faint ellipsis" style="display:block">${(kaListBy(lv.data.list) || { data: {} }).data.name || ''}</span></span>${icon('chevR', 'sm')}</button>` : ''}
    ${!searching && !KA.area && nv > 3 ? (() => { const R = kaVideos().slice().sort((a, b) => String(b.data.date || (b.updated_at || '').slice(0, 10)).localeCompare(String(a.data.date || (a.updated_at || '').slice(0, 10)))).slice(0, 4);
      return html`<h3 class="kh-sub">Yeni eklenenler</h3><div class="list ka-vlist" role="list">${R.map((v) => kaVideoRow(v, { list: true }))}</div>`; })() : ''}
    ${searching ? (() => { const R = kaSearch(); return html`<h3 class="kh-sub">${KA.fav ? '★ Listem' : 'Arama sonuçları'} <span class="tiny faint">${R.length}</span></h3>
      <div class="list" role="list">${R.length ? R.map((v) => kaVideoRow(v, { list: true })) : html`<div class="list-row small muted">${KA.fav ? 'Listeniz boş: videolarda yıldıza basın.' : 'Eşleşen video yok.'}</div>`}</div>`; })()
    : areas.filter((a) => !KA.area || a.data.key === KA.area).map((a) => { const ls = kaLists(a.data.key); return html`<div class="ka-area">
        <div class="row" style="gap:8px;align-items:baseline;justify-content:space-between"><h3 class="kh-sub" style="margin:0">${a.data.icon ? a.data.icon + ' ' : ''}${a.data.name}</h3>
          ${a.can_edit ? html`<span class="row" style="gap:2px"><button type="button" class="btn sm icon ghost" data-act="ka-edit" data-id="${a.id}" aria-label="Alanı düzenle">${icon('edit', 'sm')}</button><button type="button" class="btn sm icon ghost" data-act="ka-del" data-id="${a.id}" aria-label="Alanı kaldır">${icon('trash', 'sm')}</button></span>` : ''}</div>
        ${a.data.desc ? html`<p class="small muted" style="margin:2px 0 8px">${a.data.desc}</p>` : ''}
        ${ls.length ? html`<div class="ka-cards">${ls.map(kaListCard)}</div>` : html`<p class="small muted" style="margin:4px 0 0">Bu alanda henüz oynatma listesi yok.</p>`}</div>`; })}
    ${!searching && !KA.area ? (() => { const orphan = kaLists().filter((l) => !kaArea(l.data.area)); return orphan.length ? html`<div class="ka-area"><h3 class="kh-sub">Diğer</h3><div class="ka-cards">${orphan.map(kaListCard)}</div></div>` : ''; })() : ''}
    <p class="tiny faint" style="margin-top:14px">Videolar YouTube'dan oynatılır; oynatıcı yalnız “Oynat”a basınca yüklenir. İzleme durumu ve Listem yalnız bu cihazda saklanır.</p>`;
}

function kaListHtml(l) {
  const vs = kaVideos(l.data.key), a = kaArea(l.data.area), p = kaProgress(l.data.key);
  return html`${kaCrumb([a ? { t: a.data.name, act: 'ka-areago', k: a.data.key } : null, { t: l.data.name }].filter(Boolean))}
    <div class="kh-head" style="margin-top:8px"><div class="grow" style="min-width:0"><div class="kx-kicker">Oynatma listesi${a ? ' · ' + a.data.name : ''}</div><h2 class="kh-title">${l.data.name}</h2></div>${kaAddBtn()}</div>
    <div class="row wrap" style="gap:6px;margin:8px 0 4px">${kxSrcBadge(l)}<span class="tiny faint">${p.n} video · ${p.seen} izlendi · ${l.by_unit || ''}</span>${l.pending_id ? html`<span class="badge warn">Değişiklik onay bekliyor</span>` : ''}</div>
    ${l.data.desc ? html`<p class="kb-sum">${l.data.desc}</p>` : ''}
    ${p.n ? html`<div class="ka-prog lg"><span style="width:${Math.round((p.seen / p.n) * 100)}%"></span></div>` : ''}
    <div class="list ka-vlist" role="list">${vs.length ? vs.map((v, i) => kaVideoRow(v, { n: i + 1 })) : html`<div class="list-row small muted">Bu listede henüz video yok.</div>`}</div>
    ${vs.length ? html`<div class="row wrap" style="gap:6px;margin-top:12px"><button type="button" class="btn sm primary" data-act="ka-video" data-k="${(vs.find((v) => !kaSeen()[v.data.key]) || vs[0]).data.key}">${icon('play', 'sm')}<span>${p.seen && p.seen < p.n ? 'Kaldığım yerden devam' : 'Baştan izle'}</span></button></div>` : ''}
    ${kaItemBtns(l)}`;
}
function kaItemBtns(x) {
  const L = KA.list;
  if (!x.can_edit && !L.sa) return '';
  return html`<div class="row wrap" style="gap:6px;margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
    ${x.can_edit ? html`<button type="button" class="btn sm" data-act="ka-edit" data-id="${x.id}">${icon('edit', 'sm')}<span>Düzenle</span></button>` : ''}
    <button type="button" class="btn sm ghost" data-act="kx-hist" data-id="${x.id}">${icon('clock', 'sm')}<span>Geçmiş</span></button>
    ${x.can_edit ? html`<button type="button" class="btn sm ghost danger" data-act="ka-del" data-id="${x.id}">${icon('trash', 'sm')}<span>Kaldır</span></button>` : ''}</div>`;
}

function kaVideoHtml(v) {
  const l = kaListBy(v.data.list), a = l ? kaArea(l.data.area) : null, playing = KA.play === v.data.key;
  kaLsSet('nm-ka-last', { k: v.data.key, at: Date.now() });
  return html`${kaCrumb([a ? { t: a.data.name, act: 'ka-areago', k: a.data.key } : null, l ? { t: l.data.name, act: 'ka-list', k: l.data.key } : null, { t: v.data.name }].filter(Boolean))}
    <div class="ka-player ${v.data.short ? 'short' : ''}">${playing
      ? html`<iframe src="${'https://www.youtube-nocookie.com/embed/' + v.data.yt + '?autoplay=1&rel=0&playsinline=1'}" title="${v.data.name}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`
      : html`<button type="button" class="ka-poster" data-act="ka-play" data-k="${v.data.key}" aria-label="${'Oynat: ' + v.data.name}"><img src="${kaThumb(v)}" alt="" referrerpolicy="no-referrer"><span class="ka-playbtn">${icon('play')}</span></button>`}</div>
    <div id="kaVidInfo">${kaVideoInfo(v)}</div>`;
}
/** Oynatıcının altı: "İzlendi" / "Listem" değişince yalnız bu bölüm yenilenir (oynayan video kesilmez) */
function kaVideoInfo(v) {
  const l = kaListBy(v.data.list), vs = l ? kaVideos(l.data.key) : [v];
  const i = vs.findIndex((x) => x.data.key === v.data.key), prev = vs[i - 1], next = vs[i + 1];
  const seen = !!kaSeen()[v.data.key], fav = kaFavs().includes(v.data.key);
  return html`<div class="kh-head" style="margin-top:12px"><div class="grow" style="min-width:0"><div class="kx-kicker">${l ? l.data.name : 'Video'}${vs.length > 1 ? ' · ' + (i + 1) + ' / ' + vs.length : ''}</div><h2 class="kh-title">${v.data.name}</h2></div>
      <button type="button" class="btn sm ghost kh-star ${fav ? 'on' : ''}" data-act="ka-fav" data-k="${v.data.key}" aria-pressed="${fav ? 'true' : 'false'}">${fav ? '★ Listemde' : '☆ Listeme ekle'}</button></div>
    <div class="row wrap" style="gap:6px;margin:8px 0 4px">${kxSrcBadge(v)}${v.data.short ? html`<span class="badge">Kısa video</span>` : ''}<span class="tiny faint">${v.data.date ? fmtDate(v.data.date) + ' · ' : ''}${v.by_unit || ''}</span>${v.pending_id ? html`<span class="badge warn">Değişiklik onay bekliyor</span>` : ''}</div>
    ${v.data.desc ? html`<p class="kb-sum" style="white-space:pre-wrap">${v.data.desc}</p>` : ''}
    ${(v.data.tags || []).length ? html`<div class="row wrap" style="gap:6px;margin-top:8px">${v.data.tags.map((t) => html`<button type="button" class="badge ka-tag" data-act="ka-tag" data-v="${t}">#${t}</button>`)}</div>` : ''}
    <div class="row wrap" style="gap:6px;margin-top:12px">
      <button type="button" class="btn sm ${seen ? 'ka-done' : ''}" data-act="ka-seen" data-k="${v.data.key}" aria-pressed="${seen ? 'true' : 'false'}">${icon(seen ? 'checkCircle' : 'check', 'sm')}<span>${seen ? 'İzlendi' : 'İzledim olarak işaretle'}</span></button>
      <a class="btn sm ghost" href="${kaWatchUrl(v)}" target="_blank" rel="noopener noreferrer">${icon('link', 'sm')}<span>YouTube'da aç</span></a>
      ${prev ? html`<button type="button" class="btn sm ghost" data-act="ka-video" data-k="${prev.data.key}">${icon('chevL', 'sm')}<span>Önceki</span></button>` : ''}
      ${next ? html`<button type="button" class="btn sm" data-act="ka-video" data-k="${next.data.key}"><span>Sonraki</span>${icon('chevR', 'sm')}</button>` : ''}</div>
    ${vs.length > 1 ? html`<h3 class="kh-sub" style="margin-top:16px">Bu listede</h3><div class="list ka-vlist" role="list">${vs.map((x, n) => kaVideoRow(x, { n: n + 1, on: x.data.key === v.data.key }))}</div>` : ''}
    ${kaItemBtns(v)}`;
}

CHANGE['ka-q'] = (el) => {
  KA.q = el.value; const pos = el.selectionStart;
  const m = $('#kaMain'); if (m) setHTML(m, kaHomeHtml());
  const n = $('[data-input=ka-q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* */ } }
};
ACT['ka-home'] = () => { KA.area = ''; KA.fav = false; kaGo('home'); };
ACT['ka-area'] = (el) => { KA.area = el.dataset.v; KA.fav = false; kaRender(); };
ACT['ka-areago'] = (el) => { KA.area = el.dataset.k; KA.fav = false; KA.q = ''; kaGo('home'); };
ACT['ka-favs'] = () => { KA.fav = !KA.fav; KA.area = ''; kaRender(); };
ACT['ka-tag'] = (el) => { KA.q = el.dataset.v; KA.fav = false; KA.area = ''; kaGo('home'); };
ACT['ka-list'] = (el) => kaGo('list', el.dataset.k);
ACT['ka-video'] = (el) => kaGo('video', el.dataset.k);
ACT['ka-play'] = (el) => {
  const k = el.dataset.k, v = kaVideo(k); if (!v || !KA_YT.test(v.data.yt)) return;
  KA.play = k;
  // Oynatılan video izlendi sayılır (geri alınabilir); kullanım sayacı: v:<anahtar>
  const s = kaSeen(); if (!s[k]) { s[k] = Date.now(); kaLsSet('nm-ka-seen', s); }
  kxHit('akademi', 'v:' + k);
  kaRender();
};
/** Video ekranında yalnız bilgi bölümü, öteki ekranlarda tümü yenilenir */
function kaRefresh() {
  const box = $('#kaVidInfo'), v = KA.view === 'video' ? kaVideo(KA.key) : null;
  if (box && v) setHTML(box, kaVideoInfo(v)); else kaRender();
}
ACT['ka-seen'] = (el) => { const k = el.dataset.k, s = kaSeen(); if (s[k]) delete s[k]; else s[k] = Date.now(); kaLsSet('nm-ka-seen', s); kaRefresh(); };
ACT['ka-fav'] = (el) => { const k = el.dataset.k, s = kaFavs(), i = s.indexOf(k); if (i >= 0) s.splice(i, 1); else s.unshift(k); kaLsSet('nm-ka-fav', s.slice(0, 300)); kaRefresh(); };

/* ---------------- Ekleme / düzenleme ---------------- */
function kaScopeName(s) { const L = KA.list || {}; return s === 'g' ? 'Genel · tüm hastaneler' : s === 'h' ? 'Hastane · ' + (L.hospital || 'bu hastane') : 'Birim · ' + (L.unit || 'bu birim'); }
/** Form: kind = area | list | video. Birimde (scopes) ve sistem yöneticisi panelinde (sa: genel alan / listeler) ortak */
/** Yeni kaydın sırası boş bırakılırsa aynı listenin / alanın sonuna eklenir */
function kaNextOrder(all, kind, parent) {
  const same = all.filter((x) => x.kind === kind && (kind === 'video' ? x.list === parent : kind === 'list' ? x.area === parent : true));
  return same.length ? Math.min(100000, Math.max(...same.map((x) => +x.order || 0)) + 10) : 10;
}
function kaForm({ kind, item = null, scopes = [], sa = false, areas = null, lists = null, all = null, preset = {}, onSave }) {
  const d = item ? item.data : Object.assign({ kind }, preset);
  const L = KA.list || {};
  const needOk = !sa && L.approval && !L.sa;
  const A = (areas || kaAreas().map((x) => x.data)).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const LS = (lists || kaLists().map((x) => x.data)).slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'tr'));
  const url = d.yt ? (d.short ? 'https://www.youtube.com/shorts/' : 'https://youtu.be/') + d.yt : '';
  const title = (item ? (item.title + ' · düzenle') : KA_KIND[kind] + ' ekle');
  const body = kind === 'video' ? html`
      <label class="field"><span>YouTube bağlantısı</span><input class="input" name="url" required value="${url}" placeholder="https://youtu.be/… ya da https://www.youtube.com/shorts/…" inputmode="url" autocomplete="off"></label>
      <div class="kx-3" style="grid-template-columns:2fr 1fr"><label class="field"><span>Başlık</span><input class="input" name="name" maxlength="150" required value="${d.name || ''}"></label>
        <label class="field"><span>Oynatma listesi</span><select class="select" name="list" required>${LS.length ? LS.map((x) => html`<option value="${x.key}" ${d.list === x.key ? 'selected' : ''}>${x.name}</option>`) : html`<option value="">Önce liste ekleyin</option>`}</select></label></div>
      <label class="field"><span>Açıklama <span class="faint">· isteğe bağlı</span></span><textarea class="textarea" name="desc" rows="3" maxlength="3000">${d.desc || ''}</textarea></label>
      <div class="kx-3"><label class="field"><span>Etiketler <span class="faint">· virgülle</span></span><input class="input" name="tags" maxlength="300" value="${(d.tags || []).join(', ')}" placeholder="kangazı, ventilatör"></label>
        <label class="field"><span>Yayın tarihi</span><input class="input" type="date" name="date" value="${d.date || ''}"></label>
        <label class="field"><span>Sıra <span class="faint">· küçük önce</span></span><input class="input" type="number" name="order" min="0" max="100000" value="${item ? d.order || 0 : ''}" placeholder="Sona"></label></div>
      <label class="row" style="gap:8px"><input type="checkbox" name="short" ${d.short ? 'checked' : ''}><span class="small">Kısa (dikey) video</span></label>`
    : kind === 'list' ? html`
      <div class="kx-3" style="grid-template-columns:2fr 1fr"><label class="field"><span>Liste adı</span><input class="input" name="name" maxlength="150" required value="${d.name || ''}" placeholder="Ör. Kan Gazı Yorumlama Serisi"></label>
        <label class="field"><span>Alan</span><select class="select" name="area" required>${A.length ? A.map((x) => html`<option value="${x.key}" ${d.area === x.key ? 'selected' : ''}>${x.name}</option>`) : html`<option value="">Önce alan ekleyin</option>`}</select></label></div>
      <label class="field"><span>Açıklama <span class="faint">· isteğe bağlı</span></span><textarea class="textarea" name="desc" rows="3" maxlength="800">${d.desc || ''}</textarea></label>
      <label class="field" style="max-width:160px"><span>Sıra</span><input class="input" type="number" name="order" min="0" max="100000" value="${item ? d.order || 0 : ''}" placeholder="Sona"></label>`
    : html`
      <div class="kx-3" style="grid-template-columns:2fr 1fr 1fr"><label class="field"><span>Alan adı</span><input class="input" name="name" maxlength="60" required value="${d.name || ''}" placeholder="Ör. Yoğun bakım"></label>
        <label class="field"><span>Simge <span class="faint">· emoji</span></span><input class="input" name="icon" maxlength="8" value="${d.icon || ''}" placeholder="🫁"></label>
        <label class="field"><span>Sıra</span><input class="input" type="number" name="order" min="0" max="100000" value="${item ? d.order || 0 : ''}" placeholder="Sona"></label></div>
      <label class="field"><span>Açıklama <span class="faint">· isteğe bağlı</span></span><textarea class="textarea" name="desc" rows="2" maxlength="800">${d.desc || ''}</textarea></label>`;
  const m = openModal({ title, size: kind === 'video' ? 'wide' : '', body: html`<form id="kaForm" class="stack" autocomplete="off">
      ${scopes.length ? html`<div class="field"><label>Yayın düzeyi</label><div class="kx-scopes">${scopes.map((s, i) => html`<label class="kx-scope"><input type="radio" name="scope" value="${s}" ${i === scopes.length - 1 ? 'checked' : ''}><span><b>${KX_SCOPE[s]}</b><em class="tiny">${kaScopeName(s)}</em></span></label>`)}</div></div>` : ''}
      ${body}
      <p class="tiny faint" style="margin:0">${kind === 'video' ? 'Video dosyası yüklenmez; YouTube bağlantısı saklanır. Herkese açık ya da liste dışı videolar oynatılabilir. ' : ''}Hasta bilgisi yazmayın.${needOk ? ' Kaydettiğinizde sistem yöneticisinin onayına gider.' : ''}</p>
      <div class="small err hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" type="submit" form="kaForm">${needOk ? 'Onaya gönder' : 'Yayımla'}</button>` });
  const f = $('#kaForm', m.el);
  // Bağlantı yapıştırılınca kısa video kutusu kendiliğinden işaretlenir
  if (kind === 'video') f.elements.url.addEventListener('input', () => { if (/\/shorts\//i.test(f.elements.url.value)) f.elements.short.checked = true; });
  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    submitForm(ev.currentTarget, async (fd) => {
      const parent = kind === 'video' ? fd.list : kind === 'list' ? fd.area : '';
      const order = String(fd.order == null ? '' : fd.order).trim() === '' ? kaNextOrder(all || (KA.list ? KA.list.items.map((x) => x.data) : []), kind, parent) : +fd.order || 0;
      const data = { kind, name: fd.name, desc: fd.desc || '', order };
      if (kind === 'video') Object.assign(data, { url: fd.url, list: fd.list, tags: fd.tags || '', date: fd.date || '', short: f.elements.short.checked ? 1 : 0 });
      else if (kind === 'list') Object.assign(data, { area: fd.area });
      else data.icon = fd.icon || '';
      if (item && kind !== 'video') data.key = item.data.key;
      const r = await onSave(data, fd.scope);
      m.close();
      toast(r && r.status === 'pending' ? 'Sistem yöneticisinin onayına gönderildi' : 'Yayımlandı');
      if (!sa) await kaLoad();
    });
  });
}
const kaSave = (data, scope, extra) => api('kx.save', Object.assign({ tool: 'akademi', data }, scope ? { scope } : {}, extra || {}));
/** "Ekle": bulunduğun yere göre — listedeyken video, alan seçiliyken liste; seçim penceresi */
ACT['ka-add'] = () => {
  const L = KA.list, here = KA.view === 'list' ? KA.key : KA.view === 'video' ? (kaVideo(KA.key) || { data: {} }).data.list : '';
  const m = openModal({ title: 'Akademi’ye ekle', size: 'narrow', body: html`<div class="stack ka-addpick">
      <button type="button" class="kh-tile" data-k="video" ${kaLists().length ? '' : 'disabled'}><b>${icon('play', 'sm')} Video</b><span class="tiny faint">${kaLists().length ? 'YouTube bağlantısıyla bir oynatma listesine' : 'Önce oynatma listesi ekleyin'}</span></button>
      <button type="button" class="kh-tile" data-k="list" ${kaAreas().length ? '' : 'disabled'}><b>${icon('list', 'sm')} Oynatma listesi</b><span class="tiny faint">${kaAreas().length ? 'Bir alanın altında video dizisi' : 'Önce alan ekleyin'}</span></button>
      <button type="button" class="kh-tile" data-k="area"><b>${icon('layers', 'sm')} Alan</b><span class="tiny faint">Ör. Yoğun bakım, Acil, Servis</span></button></div>`,
  foot: html`<button class="btn" data-close>Vazgeç</button>` });
  m.el.addEventListener('click', (ev) => {
    const b = ev.target.closest('.ka-addpick [data-k]'); if (!b || b.disabled) return;
    m.close();
    const kind = b.dataset.k;
    kaForm({ kind, scopes: L.add, preset: kind === 'video' && here ? { list: here } : kind === 'list' && KA.area ? { area: KA.area } : {}, onSave: (data, scope) => kaSave(data, scope) });
  });
};
ACT['ka-edit'] = (el) => { const x = KA.list.items.find((i) => i.id === +el.dataset.id); if (x) kaForm({ kind: x.data.kind, item: x, onSave: (data) => kaSave(data, null, { id: x.id }) }); };
ACT['ka-editp'] = (el) => { const p = (KA.list.mine || []).find((x) => x.id === +el.dataset.id); if (p) kaForm({ kind: p.data.kind, item: p, onSave: (data) => kaSave(data, null, { id: p.id }) }); };
ACT['ka-del'] = async (el) => {
  const it = KA.list.items.find((x) => x.id === +el.dataset.id); if (!it) return;
  if (!(await confirmDialog({ title: KA_KIND[it.data.kind] + ' kaldır', text: `“${it.title}” kaldırılsın mı? Geçmişi saklanır.`, ok: 'Kaldır', danger: true }))) return;
  try {
    await api('kx.delete', { tool: 'akademi', id: it.id }); toast('Kaldırıldı');
    if (it.data.kind === 'video' && KA.view === 'video') { KA.view = 'list'; KA.key = it.data.list; }
    if (it.data.kind === 'list' && KA.view === 'list') KA.view = 'home';
    await kaLoad();
  } catch (e) { toast(e.message, 'err'); }
};
ACT['ka-wd'] = async (el) => {
  if (!(await confirmDialog({ title: 'Öneriyi geri çek', text: 'Bu öneri silinsin mi?', ok: 'Geri çek', danger: true }))) return;
  try { await api('kx.delete', { tool: 'akademi', id: +el.dataset.id }); toast('Öneri geri çekildi'); await kaLoad(); } catch (e) { toast(e.message, 'err'); }
};
ACT['ka-decide'] = async (el) => {
  const d = await kxDecideAsk(el); if (!d) return;
  try { await api('kx.decide', Object.assign({ tool: 'akademi' }, d)); toast(d.ok ? 'Onaylandı ve yayımlandı' : 'Reddedildi'); await kaLoad(); } catch (e) { toast(e.message, 'err'); }
};

/* ---------------- Sistem yöneticisi paneli: genel içerik ve içe aktarma ---------------- */
/** Panelden genel alan / liste / video: önce tür seçilir */
function kaSaPick(items, done) {
  const data = items.map((x) => x.data), areas = data.filter((x) => x.kind === 'area'), lists = data.filter((x) => x.kind === 'list');
  const m = openModal({ title: 'Genel Akademi içeriği ekle', size: 'narrow', body: html`<div class="stack ka-addpick">
      <button type="button" class="kh-tile" data-k="video" ${lists.length ? '' : 'disabled'}><b>Video</b><span class="tiny faint">${lists.length ? 'Genel bir oynatma listesine' : 'Önce oynatma listesi ekleyin'}</span></button>
      <button type="button" class="kh-tile" data-k="list" ${areas.length ? '' : 'disabled'}><b>Oynatma listesi</b><span class="tiny faint">${areas.length ? 'Genel bir alanın altında' : 'Önce alan ekleyin'}</span></button>
      <button type="button" class="kh-tile" data-k="area"><b>Alan</b><span class="tiny faint">Ör. Yoğun bakım, Acil</span></button></div>`,
  foot: html`<button class="btn" data-close>Vazgeç</button>` });
  m.el.addEventListener('click', (ev) => {
    const b = ev.target.closest('.ka-addpick [data-k]'); if (!b || b.disabled) return;
    m.close();
    kaSaForm(b.dataset.k, null, items, done);
  });
}
function kaSaForm(kind, it, items, done) {
  const data = items.map((x) => x.data);
  kaForm({ kind, item: it, sa: true, areas: data.filter((x) => x.kind === 'area'), lists: data.filter((x) => x.kind === 'list'), all: data,
    onSave: async (d) => { const r = await api('sa.kx.save', Object.assign({ tool: 'akademi', data: d }, it ? { id: it.id } : {})); done(); return Object.assign({ status: 'live' }, r); } });
}

/** JSON dosyası: kayıt dizisi ya da { items: [...] }. Kayıt: kind (area | list | video), name; liste: area; video: url, list */
function kaImportDialog(done) {
  const m = openModal({ title: 'Akademi · içe aktar', body: html`<form id="kaImpF" class="stack">
      <p class="small muted" style="margin:0">JSON dosyası seçin: kayıt dizisi ya da <code>{"items": [...]}</code>. Her kayıtta <code>kind</code> (<code>area</code> / <code>list</code> / <code>video</code>) ve <code>name</code> olmalı. Liste için <code>area</code> (alan anahtarı), video için <code>url</code> (YouTube bağlantısı) ve <code>list</code> (liste anahtarı). İsteğe bağlı: <code>key</code>, <code>desc</code>, <code>icon</code>, <code>order</code>, <code>tags</code>, <code>date</code>, <code>short</code>. Kayıtlar genel düzeyde yayımlanır.</p>
      <input class="input" type="file" name="file" accept=".json,application/json" required>
      <label class="row" style="gap:8px"><input type="checkbox" name="replace"><span class="small">Aynı genel kayıt varsa güncelle (işaretsizse atlanır)</span></label>
      <div id="kaImpOut"></div><div class="small err hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Kapat</button><button class="btn primary" type="submit" form="kaImpF">${icon('upload', 'sm')}<span>İçe aktar</span></button>` });
  $('#kaImpF', m.el).addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    submitForm(f, async () => {
      const file = f.elements.file.files[0];
      if (!file) throw new Error('Dosya seçin.');
      if (file.size > 8 * 1024 * 1024) throw new Error('Dosya en çok 8 MB olabilir.');
      let j;
      try { j = JSON.parse(await file.text()); } catch (e) { throw new Error('Dosya geçerli bir JSON değil.'); }
      const items = Array.isArray(j) ? j : j && Array.isArray(j.items) ? j.items : null;
      if (!items || !items.length) throw new Error('Dosyada kayıt bulunamadı.');
      if (items.length > 2000) throw new Error('Bir seferde en çok 2000 kayıt aktarılır.');
      // Alanlar ve listeler videolardan önce gitsin diye tek istekte gönderilir (sunucu türe göre sıralar)
      const r = await api('sa.kx.import', { tool: 'akademi', items, replace: f.elements.replace.checked ? 1 : 0 });
      setHTML($('#kaImpOut', m.el), html`<div class="kx-note ${r.error_count ? '' : 'info'}">${icon('info', 'sm')}<span>${r.added} kayıt eklendi, ${r.updated} güncellendi, ${r.skipped} atlandı${r.error_count ? ', ' + r.error_count + ' hatalı' : ''}.</span></div>
        ${r.errors.length ? html`<div class="list" style="max-height:200px;overflow:auto">${r.errors.map((e) => html`<div class="list-row small"><span>${e.row}. ${e.name || '(adsız)'}: ${e.error}</span></div>`)}</div>` : ''}`);
      if (done && (r.added || r.updated) && !r.error_count) setTimeout(() => { m.close(); done(); toast(r.added + ' kayıt eklendi'); }, 1200);
    });
  });
}
