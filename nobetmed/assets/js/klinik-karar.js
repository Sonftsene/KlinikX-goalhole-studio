/* dupcii — Klinik Araçlar: Karar Rehberi (5.2.0). klinik.js ilk açılışta yükler.
   Kayıt türleri: İlaç, Akış (algoritma), Konu. Bölümler: ne zaman, kaçının, akış adımları, uygulama ve doz, hazırlama, seyreltme,
   dikkat, izlem, antidot. Kayıtlar Genel / Hastane / Birim düzeyinde; alt düzey üst kaydı "kurum değişikliği" ile değiştirebilir
   ya da altına kurum notu ekler (notlar düzeylere göre üst üste gösterilir). Kişisel liste ve kişisel not yalnız bu cihazda. */
'use strict';

const KB_SECTIONS = [
  ['when', 'Ne zaman', ''], ['avoid', 'Kaçının / kontrendikasyon', 'danger'], ['steps', 'Akış adımları', 'steps'], ['admin', 'Uygulama ve doz', ''],
  ['prep', 'Hazırlama', ''], ['dil', 'Seyreltme / uyumlu sıvılar', ''], ['mix', 'Etkileşim / geçimsizlik', ''], ['safety', 'Dikkat', 'warn'], ['mon', 'İzlem', ''], ['antidote', 'Antidot / geri çevirme', 'info'],
];
const KB_TYPES = [['ilac', 'İlaç'], ['akis', 'Akış'], ['konu', 'Konu']];
/** Her ilaç kaydında geçerli genel güvenlik ilkeleri (kayıtlarda tek tek tekrarlanmaz) */
const KB_GENERAL = [
  'Uygulama öncesi hasta kimliği, endikasyon, doz, maksimum doz, damar yolu, monitörizasyon ve kurum protokolü birlikte doğrulanmalıdır.',
  'Hazırlama ve uygulama konsantrasyonu kurum pompa kütüphanesi, KÜB/KT ve kullanılan ticari preparata göre doğrulanmalıdır.',
  'Ampul/flakon konsantrasyonu, toplam doz ve uygulama hızı etiketlenir; yüksek riskte çift kontrol uygulanır.',
  'Aynı enjektör/hat içinde rutin karışım yapılmaz; geçimsizlik şüphesinde ayrı lümen ve flush kullanılır.',
  'Monitörizasyon, hasta yanıtı ve advers etki izlemi zorunludur; kayıt tek başına order değildir.',
];
const KB_TYPE = Object.fromEntries(KB_TYPES);
const KB_RANK = { g: 0, h: 1, t: 2 };
const KB = { q: '', type: '', cat: '', sel: null, list: null, base: false };

const kbNorm = (s) => String(s || '').toLocaleLowerCase('tr-TR').replace(/[çğıöşüâîû]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' }[c]));
function kbLs(k, def) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? def : v; } catch (e) { return def; } }
function kbLsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* */ } }
const kbFavs = () => { const v = kbLs('nm-kb-fav', []); return Array.isArray(v) ? v : []; };
const kbMyNotes = () => { const v = kbLs('nm-kb-note', {}); return v && typeof v === 'object' ? v : {}; };

/** Yayındaki kayıtlar (en yakın düzey) ve anahtara göre kurum notları */
function kbEntries() { return KB.list ? KB.list.items.filter((x) => x.data && x.data.kind === 'entry') : []; }
function kbNotes(key) { return KB.list ? KB.list.items.filter((x) => x.data && x.data.kind === 'note' && x.data.key === key).sort((a, b) => KB_RANK[a.scope] - KB_RANK[b.scope]) : []; }
const kbByKey = (k) => kbEntries().find((x) => x.data.key === k) || null;
function kbCats() { return [...new Set(kbEntries().map((x) => x.data.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr')); }
function kbMatches() {
  const q = kbNorm(KB.q).trim(), favs = kbFavs();
  let L = kbEntries();
  if (KB.type === 'fav') L = L.filter((x) => favs.includes(x.data.key));
  else if (KB.type) L = L.filter((x) => x.data.type === KB.type);
  if (KB.cat) L = L.filter((x) => x.data.cat === KB.cat);
  if (q) {
    const hay = (x) => kbNorm([x.data.name, x.data.sub, x.data.cat, (x.data.tags || []).join(' ')].join(' '));
    L = L.filter((x) => q.split(/\s+/).every((w) => hay(x).includes(w)));
    // Başlığı aramayla başlayanlar önce
    L = L.slice().sort((a, b) => (kbNorm(b.data.name).startsWith(q) ? 1 : 0) - (kbNorm(a.data.name).startsWith(q) ? 1 : 0));
  }
  return L;
}

/* ---------------- Ekran ---------------- */
async function kxKararMount(box, key) {
  if (key) KB.sel = key;
  setHTML(box, html`<div class="kx-grid kb-grid">
    <section class="card card-pad kx-calc" id="kbMain"><div class="skel" style="height:14px;width:40%"></div></section>
    <aside class="stack kx-side" id="kbSide"></aside></div>`);
  await kbLoad();
}
async function kbLoad() {
  try { KB.list = await api('kx.list', { tool: 'karar' }); } catch (e) {
    const m = $('#kbMain'); if (m) setHTML(m, html`<p class="small">${e.message}</p><button class="btn" data-act="reload">Yenile</button>`); return;
  }
  if (KB.sel && !kbByKey(KB.sel)) KB.sel = null;
  kbSideRender(); kbMainRender();
}
function kbSideRender() {
  const el = $('#kbSide');
  if (!el || !KB.list) return;
  const L = KB.list, items = kbMatches(), favs = kbFavs(), cats = kbCats();
  const chip = (v, l) => html`<button type="button" class="kx-chip ${KB.type === v ? 'on' : ''}" data-act="kb-type" data-v="${v}">${l}</button>`;
  const mine = (L.mine || []);
  setHTML(el, html`${L.sa && L.approvals.length ? html`<div class="card"><div class="card-head"><h3 class="row" style="gap:6px">${icon('checkCircle', 'sm')}<span>Onay bekleyenler</span><span class="badge warn">${L.approvals.length}</span></h3></div>
      <div class="list">${L.approvals.map((p) => kxApprovalRow(p, 'kb-decide'))}</div></div>` : ''}
    <div class="card"><div class="card-head"><h3>${icon('compass', 'sm')} Karar Rehberi <span class="tiny faint">${kbEntries().length}</span></h3>${L.add.length ? html`<button class="btn sm primary" data-act="kb-new">${icon('plus', 'sm')}<span>Kayıt ekle</span></button>` : ''}</div>
      <div class="card-pad stack" style="padding-top:0;gap:10px">
        <div class="kx-search">${icon('search', 'sm')}<input class="input" type="search" data-input="kb-q" value="${KB.q}" placeholder="İlaç, akış ya da konu ara" aria-label="Karar Rehberi'nde ara" autocomplete="off"></div>
        <div class="kx-chips">${chip('', 'Tümü')}${KB_TYPES.map(([k, l]) => chip(k, l))}${chip('fav', '★ Listem')}
          ${cats.length > 1 ? html`<select class="select sm kh-catsel" data-change="kb-cat" aria-label="Kategori"><option value="">Kategori…</option>${cats.map((c) => html`<option value="${c}" ${KB.cat === c ? 'selected' : ''}>${c}</option>`)}</select>` : ''}</div></div>
      <div class="list kx-lib kh-list" role="list">${items.length ? items.map((x) => { const n = kbNotes(x.data.key).length; return html`<div class="list-row kx-row ${KB.sel === x.data.key ? 'on' : ''}" role="listitem">
          <button type="button" class="kh-pick grow" data-act="kb-pick" data-k="${x.data.key}"><span class="lr-t ellipsis">${x.data.name}</span>
            <span class="lr-s ellipsis">${KB_TYPE[x.data.type] || ''} · ${x.data.cat}${x.data.sub ? ' · ' + x.data.sub : ''}</span>
            <span class="row" style="gap:4px;margin-top:3px">${kxSrcBadge(x)}${x.base ? html`<span class="badge warn tiny">Kurum değişikliği</span>` : ''}${n ? html`<span class="badge tiny">${n} not</span>` : ''}</span></button>
          <button type="button" class="icon-btn sm kh-star ${favs.includes(x.data.key) ? 'on' : ''}" data-act="kb-fav" data-k="${x.data.key}" aria-label="${favs.includes(x.data.key) ? 'Listemden çıkar' : 'Listeme ekle'}" aria-pressed="${favs.includes(x.data.key) ? 'true' : 'false'}">${favs.includes(x.data.key) ? '★' : '☆'}</button></div>`; })
        : html`<div class="list-row small muted">${kbEntries().length ? (KB.type === 'fav' ? 'Listeniz boş: kayıtlarda yıldıza basın.' : 'Eşleşen kayıt yok.') : 'Henüz kayıt yok.'}</div>`}</div></div>
    ${mine.length ? html`<div class="card"><div class="card-head"><h3>${icon('clock', 'sm')} Birimin önerileri</h3></div><div class="list">${mine.map((p) => html`<div class="list-row"><div class="grow" style="min-width:0">
        <div class="lr-t">${p.title} <span class="badge ${p.status === 'rejected' ? 'danger' : 'warn'}">${p.status === 'rejected' ? 'Reddedildi' : 'Onay bekliyor'}</span> <span class="badge tone-${KX_TONE[p.scope]}">${KX_SCOPE[p.scope]}</span> <span class="badge">${p.data.kind === 'note' ? 'Not' : p.base_id ? 'Kurum değişikliği' : p.replaces ? 'Değişiklik' : 'Yeni kayıt'}</span></div>
        <div class="lr-s">${kxSummary(p.data)}</div>${p.reason ? html`<div class="tiny" style="color:var(--danger)">Ret nedeni: ${p.reason}</div>` : ''}</div>
        <button class="btn sm icon ghost" data-act="kb-editp" data-id="${p.id}" aria-label="Düzelt">${icon('edit', 'sm')}</button><button class="btn sm icon ghost" data-act="kb-wd" data-id="${p.id}" aria-label="Geri çek">${icon('trash', 'sm')}</button></div>`)}</div></div>` : ''}`);
}
CHANGE['kb-q'] = (el) => { KB.q = el.value; const pos = el.selectionStart; kbSideRender(); const n = $('[data-input=kb-q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* */ } } };
CHANGE['kb-cat'] = (el) => { KB.cat = el.value; kbSideRender(); };
ACT['kb-type'] = (el) => { KB.type = el.dataset.v; kbSideRender(); };
ACT['kb-fav'] = (el) => { const k = el.dataset.k, s = kbFavs(), i = s.indexOf(k); if (i >= 0) s.splice(i, 1); else s.unshift(k); kbLsSet('nm-kb-fav', s.slice(0, 200)); kbSideRender(); if (KB.sel === k) kbMainRender(); };
ACT['kb-pick'] = (el) => {
  KB.sel = el.dataset.k; KB.base = false;
  try { history.replaceState(null, '', '#/klinik/karar/' + KB.sel); } catch (e) { /* */ }
  kbMainRender(); kbSideRender();
  if (window.innerWidth <= 900) { const m = $('#kbMain'); if (m) m.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
};

function kbSecHtml(d) {
  return KB_SECTIONS.filter(([k]) => d.sec && d.sec[k] && d.sec[k].length).map(([k, l, cls]) => html`<div class="kb-sec ${cls ? 'kb-' + cls : ''}"><h3>${l}</h3>
    ${cls === 'steps' ? html`<ol>${d.sec[k].map((x) => html`<li>${x}</li>`)}</ol>` : html`<ul>${d.sec[k].map((x) => html`<li>${x}</li>`)}</ul>`}</div>`);
}
function kbMainRender() {
  const el = $('#kbMain');
  if (!el || !KB.list) return;
  const L = KB.list, x = KB.sel ? kbByKey(KB.sel) : null;
  kxPicked('kbMain', !!x);
  el.classList.toggle('kx-home', !x && kbEntries().length > 0);
  if (!x) {
    const n = kbEntries().length, favs = kbFavs().map(kbByKey).filter(Boolean).slice(0, 8);
    const sa = L.sa;
    setHTML(el, html`<h2 class="kh-title">Karar Rehberi</h2>
      <p class="small muted">${n ? n + ' kayıt. Listeden seçin ya da arayın: ilacın ne zaman verileceği, nelerden kaçınılacağı, hazırlama, dikkat ve izlem; akışlarda adım adım yol.' : 'Henüz yayında kayıt yok.'}</p>
      ${!n ? html`<p class="small muted">${sa ? 'Genel kayıtları Sistem yönetimi › Klinik › Karar Rehberi › “Genel içerik” penceresinden ekleyin ya da dosyadan içe aktarın.' : L.add.length ? '“Kayıt ekle” ile biriminizin ya da hastanenizin kaydını ekleyebilirsiniz.' : 'Kayıtları sistem yöneticisi ve yetkili birimler ekler.'}</p>` : ''}
      ${favs.length ? html`<h3 class="kh-sub">★ Listem</h3><div class="kh-tiles">${favs.map((f) => html`<button type="button" class="kh-tile" data-act="kb-pick" data-k="${f.data.key}"><b>${f.data.name}</b><span class="tiny faint">${f.data.cat}</span></button>`)}</div>` : ''}
      ${kbCats().length ? html`<h3 class="kh-sub">Kategoriler</h3><div class="kx-chips">${kbCats().map((c) => html`<button type="button" class="kx-chip" data-act="kb-catpick" data-v="${c}">${c} <span class="faint">${kbEntries().filter((e) => e.data.cat === c).length}</span></button>`)}</div>` : ''}`);
    return;
  }
  const d = x.data, fav = kbFavs().includes(d.key), notes = kbNotes(d.key), my = kbMyNotes()[d.key] || '';
  const dozOn = kxTools().some((t) => t.key === 'doz') && d.type === 'ilac';
  const myNotes = (L.mine || []).filter((p) => p.data.kind === 'note' && p.data.key === d.key);
  kxHit('karar', 'r:' + d.key);
  setHTML(el, html`${kxBackHtml('karar', 'Tüm kayıtlar')}<div class="kh-head"><div class="grow" style="min-width:0"><div class="kx-kicker">${KB_TYPE[d.type] || ''} · ${d.cat}</div><h2 class="kh-title">${d.name}</h2>
      ${d.sub ? html`<div class="small muted" style="margin-top:2px">${d.sub}</div>` : ''}</div>
    <button type="button" class="btn sm ghost kh-star ${fav ? 'on' : ''}" data-act="kb-fav" data-k="${d.key}" aria-pressed="${fav ? 'true' : 'false'}">${fav ? '★ Listemde' : '☆ Listeme ekle'}</button></div>
    <div class="row wrap" style="gap:6px;margin:8px 0 4px">${kxSrcBadge(x)}${x.base ? html`<span class="badge warn">Kurum değişikliği · ${KX_SCOPE[x.base.scope]} kayıttan</span>` : ''}
      <span class="tiny faint">sürüm ${x.version} · ${x.by_unit || ''} · ${fmtRel(x.updated_at)}</span>${x.pending_id ? html`<span class="badge warn">Değişiklik onay bekliyor</span>` : ''}</div>
    ${d.summary ? html`<p class="kb-sum">${d.summary}</p>` : ''}
    ${kbSecHtml(d)}
    ${d.type === 'ilac' ? html`<details class="kb-gen"><summary class="small">Tüm ilaçlar için genel güvenlik ilkeleri</summary><ul>${KB_GENERAL.map((l) => html`<li>${l}</li>`)}</ul></details>` : ''}
    ${(d.tags || []).length ? html`<div class="row wrap" style="gap:6px;margin-top:10px">${d.tags.map((t) => html`<span class="badge">${t}</span>`)}</div>` : ''}
    ${d.ref || (d.refs || []).length || d.evidence || d.reviewed ? html`<div class="kx-formula small"><b>Kaynak</b>${d.ref ? html`<div class="muted">${d.ref}</div>` : ''}
      ${(d.refs || []).length ? html`<ul class="kb-refs">${d.refs.map((r) => html`<li>${r.url ? html`<a href="${r.url}" target="_blank" rel="noopener noreferrer">${r.label}</a>` : r.label}${r.note ? html` <span class="faint">· ${r.note}</span>` : ''}</li>`)}</ul>` : ''}
      ${d.evidence || d.reviewed ? html`<div class="tiny faint" style="margin-top:6px">${d.evidence ? 'Kanıt: ' + d.evidence : ''}${d.evidence && d.reviewed ? ' · ' : ''}${d.reviewed ? 'Son gözden geçirme: ' + fmtDate(d.reviewed) : ''}</div>` : ''}</div>` : ''}
    ${x.base ? html`<div style="margin-top:10px"><button type="button" class="btn sm ghost" data-act="kb-base">${icon(KB.base ? 'chevD' : 'chevR', 'sm')}<span>${KB.base ? 'Üst kaydı gizle' : KX_SCOPE[x.base.scope] + ' kaydı göster (değişiklikten önceki)'}</span></button>
      ${KB.base ? html`<div class="kb-basebox">${x.base.data.summary ? html`<p class="kb-sum">${x.base.data.summary}</p>` : ''}${kbSecHtml(x.base.data)}</div>` : ''}</div>` : ''}
    <div class="row wrap" style="gap:6px;margin-top:12px">
      ${dozOn ? html`<button type="button" class="btn sm" data-act="kb-doz">${icon('flask', 'sm')}<span>Doz Hesaplama'da aç</span></button>` : ''}
      ${x.can_edit ? html`<button type="button" class="btn sm" data-act="kb-edit">${icon('edit', 'sm')}<span>Düzenle</span></button>` : ''}
      ${x.can_override && x.can_override.length ? html`<button type="button" class="btn sm" data-act="kb-override">${icon('layers', 'sm')}<span>Kurum değişikliği</span></button>` : ''}
      ${x.can_edit || L.sa ? html`<button type="button" class="btn sm ghost" data-act="kx-hist" data-id="${x.id}">${icon('clock', 'sm')}<span>Geçmiş</span></button>` : ''}
      ${x.can_edit ? html`<button type="button" class="btn sm ghost danger" data-act="kb-del" data-id="${x.id}">${icon('trash', 'sm')}<span>${x.base ? 'Değişikliği kaldır' : 'Kaldır'}</span></button>` : ''}</div>
    <div class="kh-notes"><div class="row" style="justify-content:space-between;gap:8px"><h3 class="kh-sub" style="margin:0">Kurum notları</h3>
        ${L.add.length ? html`<button type="button" class="btn sm" data-act="kb-note-new">${icon('plus', 'sm')}<span>Not ekle</span></button>` : ''}</div>
      ${notes.length ? notes.map((n) => html`<div class="kh-note tone-${KX_TONE[n.scope]}"><div class="kb-note-h">${n.scope === 't' ? (KB.list.unit || 'Birim') + ' notu' : n.scope === 'h' ? 'Hastane notu' : 'Genel not'}</div>
          <div class="kh-note-t">${n.data.note}</div>
          <div class="row wrap" style="gap:6px"><span class="tiny faint">sürüm ${n.version} · ${fmtRel(n.updated_at)}</span>${n.pending_id ? html`<span class="badge warn tiny">Değişiklik onay bekliyor</span>` : ''}
            ${n.can_edit ? html`<button type="button" class="btn sm ghost" data-act="kb-note-edit" data-id="${n.id}">${icon('edit', 'sm')}<span>Düzenle</span></button><button type="button" class="btn sm ghost danger" data-act="kb-del" data-id="${n.id}">${icon('trash', 'sm')}<span>Kaldır</span></button>` : ''}</div></div>`)
        : html`<p class="small muted" style="margin:6px 0 0">Bu kayıt için kurum notu yok.</p>`}
      ${myNotes.map((p) => html`<div class="kh-note"><div class="row" style="gap:6px"><span class="badge ${p.status === 'rejected' ? 'danger' : 'warn'}">${p.status === 'rejected' ? 'Reddedildi' : 'Onay bekliyor'}</span><span class="badge tone-${KX_TONE[p.scope]}">${KX_SCOPE[p.scope]}</span></div>
        <div class="kh-note-t">${p.data.note}</div>${p.reason ? html`<div class="tiny" style="color:var(--danger)">Ret nedeni: ${p.reason}</div>` : ''}</div>`)}
      <details class="kb-my" ${my ? 'open' : ''}><summary class="small">Kişisel notum ${my ? '' : html`<span class="faint">(yalnız bu cihazda)</span>`}</summary>
        <textarea class="textarea" data-input="kb-my" data-k="${d.key}" rows="3" maxlength="1000" placeholder="Yalnız bu cihazda saklanır; hasta bilgisi yazmayın.">${my}</textarea></details></div>
    <p class="tiny faint" style="margin-top:10px">Rehber bilgisi klinik kararın yerine geçmez; kurumunuzun protokolü ve güncel kaynaklarla birlikte değerlendirin.</p>`);
}
ACT['kb-catpick'] = (el) => { KB.cat = el.dataset.v; KB.type = ''; kbSideRender(); const s = $('#kbSide'); if (s && window.innerWidth <= 900) s.scrollIntoView({ behavior: 'smooth' }); };
ACT['kb-base'] = () => { KB.base = !KB.base; kbMainRender(); };
// Doz Hesaplama'da ad parçalarıyla eşleşen ilaç açılır (ör. “Adrenalin (Epinefrin)” → Adrenalin)
ACT['kb-doz'] = () => { const x = kbByKey(KB.sel); if (!x) return; KX.want = x.data.name; KX.q = ''; KX.sel = null; KX.prep = null; KX.pick = null; location.hash = '#/klinik/doz'; };
let kbMyT = null;
CHANGE['kb-my'] = (el) => {
  clearTimeout(kbMyT);
  kbMyT = setTimeout(() => { const all = kbMyNotes(), v = el.value.trim(); if (v) all[el.dataset.k] = v.slice(0, 1000); else delete all[el.dataset.k]; kbLsSet('nm-kb-note', all); }, 400);
};

/* ---------------- Kayıt formu ---------------- */
/** Kayıt formu: birimde (scopes) ve sistem yöneticisi panelinde (sa) ortak. base = kurum değişikliğinde üst kayıt */
function kbEntryForm({ title, item = null, base = null, scopes = [], sa = false, cats = [], onSave }) {
  const d = (item || base || {}).data || { type: 'ilac', sec: {} };
  const L = KB.list || {};
  const scopeName = (s) => (s === 'g' ? 'Genel · tüm hastaneler' : s === 'h' ? 'Hastane · ' + (L.hospital || 'bu hastane') : 'Birim · ' + (L.unit || 'bu birim'));
  const needOk = !sa && L.approval && !L.sa;
  const allCats = [...new Set(cats.concat(kbCats()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
  const m = openModal({ title, size: 'wide', body: html`<form id="kbForm" class="stack" autocomplete="off">
      ${scopes.length ? html`<div class="field"><label>Yayın düzeyi</label><div class="kx-scopes">${scopes.map((s, i) => html`<label class="kx-scope"><input type="radio" name="scope" value="${s}" ${i === scopes.length - 1 ? 'checked' : ''}><span><b>${KX_SCOPE[s]}</b><em class="tiny">${scopeName(s)}</em></span></label>`)}</div></div>` : ''}
      ${base ? html`<p class="small kx-note info" style="margin:0">${icon('info', 'sm')}<span>${KX_SCOPE[base.scope]} kayıt “${base.data.name}” kopyalandı. Değiştirdiğiniz sürüm ${scopes.map((s) => KX_SCOPE[s].toLocaleLowerCase('tr-TR')).join(' / ')} düzeyinde onun yerine gösterilir; üst kayıt yanında görülebilir.</span></p>` : ''}
      <div class="kx-3"><label class="field"><span>Başlık</span><input class="input" name="name" maxlength="80" required value="${d.name || ''}" placeholder="Ör. Noradrenalin"></label>
        <label class="field"><span>Tür</span><select class="select" name="type">${KB_TYPES.map(([k, l]) => html`<option value="${k}" ${d.type === k ? 'selected' : ''}>${l}</option>`)}</select></label>
        <label class="field"><span>Kategori</span><input class="input" name="cat" maxlength="40" required list="kbCatList" value="${d.cat || ''}" placeholder="Ör. Vazoaktif"><datalist id="kbCatList">${allCats.map((c) => html`<option value="${c}"></option>`)}</datalist></label></div>
      <label class="field"><span>Alt başlık <span class="faint">· isteğe bağlı</span></span><input class="input" name="sub" maxlength="120" value="${d.sub || ''}" placeholder="Ör. Vazopressör · α1 agonist"></label>
      <label class="field"><span>Özet <span class="faint">· isteğe bağlı</span></span><textarea class="textarea" name="summary" rows="2" maxlength="800">${d.summary || ''}</textarea></label>
      <p class="tiny faint" style="margin:0">Bölümlerde her satır bir madde olur. Boş bırakılan bölüm gösterilmez.</p>
      <div class="kb-fgrid">${KB_SECTIONS.map(([k, l]) => html`<label class="field"><span>${l}</span><textarea class="textarea" name="sec_${k}" rows="${k === 'steps' ? 5 : 3}">${((d.sec || {})[k] || []).join('\n')}</textarea></label>`)}</div>
      <div class="kx-3" style="grid-template-columns:1fr 2fr"><label class="field"><span>Etiketler <span class="faint">· virgülle</span></span><input class="input" name="tags" maxlength="300" value="${(d.tags || []).join(', ')}" placeholder="şok, vazopressör"></label>
        <label class="field"><span>Kaynak <span class="faint">· isteğe bağlı</span></span><input class="input" name="ref" maxlength="400" value="${d.ref || ''}" placeholder="Ör. Kılavuz adı, yılı"></label></div>
      <label class="field"><span>Kaynak bağlantıları <span class="faint">· her satır “Ad | https://…”</span></span><textarea class="textarea" name="refs" rows="3">${(d.refs || []).map((r) => r.label + (r.url ? ' | ' + r.url : '')).join('\n')}</textarea></label>
      <div class="kx-3" style="grid-template-columns:2fr 1fr"><label class="field"><span>Kanıt düzeyi <span class="faint">· isteğe bağlı</span></span><input class="input" name="evidence" maxlength="200" value="${d.evidence || ''}" placeholder="Ör. KÜB/KT + güncel kılavuz"></label>
        <label class="field"><span>Son gözden geçirme</span><input class="input" type="date" name="reviewed" value="${d.reviewed || ''}"></label></div>
      <p class="tiny faint" style="margin:0">Hasta bilgisi yazmayın.${needOk ? ' Kaydettiğinizde sistem yöneticisinin onayına gider.' : ''}</p>
      <div class="small err hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" type="submit" form="kbForm">${needOk ? 'Onaya gönder' : 'Yayımla'}</button>` });
  $('#kbForm', m.el).addEventListener('submit', (ev) => {
    ev.preventDefault();
    submitForm(ev.currentTarget, async (fd) => {
      const sec = {};
      KB_SECTIONS.forEach(([k]) => { sec[k] = fd['sec_' + k] || ''; });
      // Kaynak bağlantıları: her satır "Ad | https://…"
      const refs = String(fd.refs || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const m = l.split('|'); const url = (m.length > 1 ? m.pop() : /^https?:/i.test(l) ? l : '').trim(); return { label: (m.length && url !== l ? m.join('|') : l).trim(), url }; });
      const old = d.refs || [];
      refs.forEach((r) => { const o = old.find((x) => x.url && x.url === r.url && x.label === r.label); if (o && o.note) r.note = o.note; });
      const data = { kind: 'entry', name: fd.name, type: fd.type, cat: fd.cat, sub: fd.sub, summary: fd.summary, sec, tags: fd.tags, ref: fd.ref, refs, evidence: fd.evidence, reviewed: fd.reviewed };
      if (item) data.key = item.data.key; else if (base) data.key = base.data.key;
      const r = await onSave(data, fd.scope);
      m.close();
      toast(r && r.status === 'pending' ? 'Sistem yöneticisinin onayına gönderildi' : 'Yayımlandı');
      if (!sa) { if (r && r.status !== 'pending' && !item && !base) KB.sel = null; await kbLoad(); }
    });
  });
}
function kbNoteForm({ title, item = null, scopes = [], onSave }) {
  const L = KB.list, x = kbByKey(KB.sel);
  if (!x) return;
  const scopeName = (s) => (s === 'g' ? 'Genel · tüm hastaneler' : s === 'h' ? 'Hastane · ' + (L.hospital || 'bu hastane') : 'Birim · ' + (L.unit || 'bu birim'));
  const m = openModal({ title, body: html`<form id="kbNoteF" class="stack">
      ${scopes.length ? html`<div class="field"><label>Yayın düzeyi</label><div class="kx-scopes">${scopes.map((s, i) => html`<label class="kx-scope"><input type="radio" name="scope" value="${s}" ${i === scopes.length - 1 ? 'checked' : ''}><span><b>${KX_SCOPE[s]}</b><em class="tiny">${scopeName(s)}</em></span></label>`)}</div></div>` : ''}
      <label class="field"><span>Not · ${x.data.name}</span><textarea class="textarea" name="note" maxlength="1500" rows="5" required placeholder="Ör. Hazır karışım eczaneden 4 mg / 50 mL gelir.">${item ? item.data.note : ''}</textarea></label>
      <p class="tiny faint" style="margin:0">Hasta bilgisi yazmayın. ${L.approval && !L.sa ? 'Kaydettiğinizde sistem yöneticisinin onayına gider.' : ''}</p>
      <div class="small err hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" type="submit" form="kbNoteF">${L.approval && !L.sa ? 'Onaya gönder' : 'Yayımla'}</button>` });
  $('#kbNoteF', m.el).addEventListener('submit', (ev) => {
    ev.preventDefault();
    submitForm(ev.currentTarget, async (fd) => {
      const r = await onSave({ kind: 'note', key: x.data.key, name: x.data.name, note: fd.note }, fd.scope);
      m.close();
      toast(r && r.status === 'pending' ? 'Sistem yöneticisinin onayına gönderildi' : 'Yayımlandı');
      await kbLoad();
    });
  });
}
const kbSave = (data, scope, extra) => api('kx.save', Object.assign({ tool: 'karar', data }, scope ? { scope } : {}, extra || {}));
ACT['kb-new'] = () => kbEntryForm({ title: 'Rehber kaydı ekle', scopes: KB.list.add, onSave: (data, scope) => kbSave(data, scope) });
ACT['kb-edit'] = () => { const x = kbByKey(KB.sel); if (x) kbEntryForm({ title: x.title + ' · düzenle', item: x, onSave: (data) => kbSave(data, null, { id: x.id }) }); };
ACT['kb-override'] = () => {
  const x = kbByKey(KB.sel); if (!x) return;
  kbEntryForm({ title: x.title + ' · kurum değişikliği', base: x, scopes: x.can_override, onSave: (data, scope) => kbSave(data, scope, { base_id: x.id }) });
};
ACT['kb-note-new'] = () => kbNoteForm({ title: 'Kurum notu ekle', scopes: KB.list.add, onSave: (data, scope) => kbSave(data, scope) });
ACT['kb-note-edit'] = (el) => { const n = KB.list.items.find((x) => x.id === +el.dataset.id); if (n) kbNoteForm({ title: 'Kurum notunu düzenle', item: n, onSave: (data) => kbSave(data, null, { id: n.id }) }); };
ACT['kb-editp'] = (el) => {
  const p = KB.list.mine.find((x) => x.id === +el.dataset.id); if (!p) return;
  if (p.data.kind === 'note') { KB.sel = p.data.key; kbNoteForm({ title: 'Öneriyi düzelt', item: p, onSave: (data) => kbSave(data, null, { id: p.id }) }); return; }
  kbEntryForm({ title: 'Öneriyi düzelt', item: p, onSave: (data) => kbSave(data, null, { id: p.id }) });
};
ACT['kb-del'] = async (el) => {
  const it = KB.list.items.find((x) => x.id === +el.dataset.id); if (!it) return;
  const note = it.data.kind === 'note';
  const text = note ? 'Bu kurum notu kaldırılsın mı? Geçmişi saklanır.' : it.base ? 'Kurum değişikliği kaldırılsın mı? Üst düzeydeki kayıt yeniden gösterilir.' : `“${it.title}” kaldırılsın mı? Geçmişi saklanır.`;
  if (!(await confirmDialog({ title: note ? 'Notu kaldır' : 'Kaydı kaldır', text, ok: 'Kaldır', danger: true }))) return;
  try { await api('kx.delete', { tool: 'karar', id: it.id }); toast('Kaldırıldı'); await kbLoad(); } catch (e) { toast(e.message, 'err'); }
};
ACT['kb-wd'] = async (el) => {
  if (!(await confirmDialog({ title: 'Öneriyi geri çek', text: 'Bu öneri silinsin mi?', ok: 'Geri çek', danger: true }))) return;
  try { await api('kx.delete', { tool: 'karar', id: +el.dataset.id }); toast('Öneri geri çekildi'); await kbLoad(); } catch (e) { toast(e.message, 'err'); }
};
ACT['kb-decide'] = async (el) => {
  const d = await kxDecideAsk(el); if (!d) return;
  try { await api('kx.decide', Object.assign({ tool: 'karar' }, d)); toast(d.ok ? 'Onaylandı ve yayımlandı' : 'Reddedildi'); await kbLoad(); } catch (e) { toast(e.message, 'err'); }
};

/* ---------------- İçe aktarma (sistem yöneticisi paneli) ---------------- */
/** JSON dosyası: kayıt dizisi ya da { items: [...] }. Alanlar: name, type (ilac|akis|konu), cat, sub, summary, sec { when, avoid, … } (satır dizisi ya da metin), tags, ref, key */
function kbImportDialog() {
  const m = openModal({ title: 'Karar Rehberi · içe aktar', body: html`<form id="kbImpF" class="stack">
      <p class="small muted" style="margin:0">JSON dosyası seçin: kayıt dizisi ya da <code>{"items": [...]}</code>. Her kayıtta <code>name</code>, <code>cat</code>, <code>type</code> (ilac / akis / konu) ve en az bir bölüm (<code>sec.when</code>, <code>sec.avoid</code>, <code>sec.steps</code>, <code>sec.admin</code>, <code>sec.prep</code>, <code>sec.dil</code>, <code>sec.safety</code>, <code>sec.mon</code>, <code>sec.antidote</code>) ya da <code>summary</code> olmalı. Kayıtlar genel düzeyde yayımlanır.</p>
      <input class="input" type="file" name="file" accept=".json,application/json" required>
      <label class="row" style="gap:8px"><input type="checkbox" name="replace"><span class="small">Aynı adlı genel kayıt varsa güncelle (işaretsizse atlanır)</span></label>
      <div id="kbImpOut"></div><div class="small err hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Kapat</button><button class="btn primary" type="submit" form="kbImpF">${icon('upload', 'sm')}<span>İçe aktar</span></button>` });
  $('#kbImpF', m.el).addEventListener('submit', (ev) => {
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
      let tot = { added: 0, updated: 0, skipped: 0, error_count: 0, errors: [] };
      for (let i = 0; i < items.length; i += 400) {
        const r = await api('sa.kx.import', { tool: 'karar', items: items.slice(i, i + 400), replace: f.elements.replace.checked ? 1 : 0 });
        tot = { added: tot.added + r.added, updated: tot.updated + r.updated, skipped: tot.skipped + r.skipped, error_count: tot.error_count + r.error_count,
          errors: tot.errors.concat(r.errors.map((e) => Object.assign({}, e, { row: e.row + i }))) };
      }
      setHTML($('#kbImpOut', m.el), html`<div class="kx-note ${tot.error_count ? '' : 'info'}">${icon('info', 'sm')}<span>${tot.added} kayıt eklendi, ${tot.updated} güncellendi, ${tot.skipped} atlandı${tot.error_count ? ', ' + tot.error_count + ' hatalı' : ''}.</span></div>
        ${tot.errors.length ? html`<div class="list" style="max-height:200px;overflow:auto">${tot.errors.slice(0, 50).map((e) => html`<div class="list-row small"><span>${e.row}. ${e.name || '(adsız)'}: ${e.error}</span></div>`)}</div>` : ''}`);
      if (typeof kxsGenReopen === 'function' && (tot.added || tot.updated)) setTimeout(() => { m.close(); kxsGenReopen(); toast(tot.added + ' kayıt eklendi'); }, 1200);
    });
  });
}
