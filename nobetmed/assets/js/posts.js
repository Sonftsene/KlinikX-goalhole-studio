/* dupcii — kabuk, içerik akışı, içerik detayı ve editör */
'use strict';

/* ================= Kabuk ================= */
function renderShell() {
  setHTML(APP(), html`
  <div class="shell" id="shell">
    <aside class="sidebar" id="sidebar"></aside>
    <div class="main">
      <div id="vwBar"></div>
      <div id="bannerSlot"></div>
      <div id="blBar"></div>
      <header class="topbar">
        <button class="btn ghost icon mobile-only" data-act="nav-open" aria-label="Menü">${icon('menu')}</button>
        <a class="top-logo mobile-only" href="#/" aria-label="Ana sayfa">${brandLogo()}</a>
        <form class="search" data-form="search" role="search">
          ${icon('search')}
          <input class="input" id="searchInput" name="q" type="search" placeholder="İçeriklerde ara…" autocomplete="off">
          <kbd>/</kbd>
        </form>
        <div class="grow"></div>
        <a class="btn ghost icon mobile-only" href="#/telefon" aria-label="Telefon rehberi" title="Telefon rehberi">${icon('phone')}</a>
        <button class="btn ghost icon mobile-only" data-act="search-open" aria-label="Ara">${icon('search')}</button>
        ${canCompose() ? html`<button class="btn primary desk-only" data-act="compose">${icon('plus')}Yeni içerik</button>` : ''}
        ${notifButtonHtml()}
        <button class="btn ghost icon" data-act="theme" aria-label="Gece / gündüz teması" title="Gece / gündüz teması" id="themeBtn">${icon(isDark() ? 'sun' : 'moon')}</button>
        <a class="top-me" href="#/profil" id="topMe" aria-label="Hesabım" title="Hesabım">${avatar(S.me.name, 'sm')}${typeof proCornerHtml === 'function' ? proCornerHtml() : ''}</a>
      </header>
      <div class="content" id="view"></div>
    </div>
    <nav class="bottom-nav no-print" id="bottomNav"></nav>
  </div>`);
  renderNav();
  renderBanner();
  if (typeof applyShellLayout === 'function') applyShellLayout();
  if (typeof vwBar === 'function') vwBar();
  if (typeof blBanner === 'function') blBanner();
  updateNotifBadge();
  if (typeof themeTip === 'function') setTimeout(themeTip, 1200);
}

const BANNER_ICON = { danger: 'alert', amber: 'alert', info: 'info', success: 'checkCircle', violet: 'megaphone' };
function bannerHtml(b) {
  return html`<div class="banner ${b.tone || 'danger'}">${icon(BANNER_ICON[b.tone] || 'alert')}<span class="grow bn-t">${raw(typeof richText === 'function' ? richText(b.text) : esc(b.text))}</span>
    ${b.btn_text && b.btn_url ? html`<a class="bn-btn" href="${b.btn_url}" ${/^#\//.test(b.btn_url) ? '' : raw('target="_blank" rel="noopener noreferrer"')}>${b.btn_text}</a>` : ''}
    ${b.close !== 'none' ? html`<button class="x" data-act="hide-banner" aria-label="Gizle">${icon('x', 'sm')}</button>` : ''}</div>`;
}
function renderBanner() {
  const slot = $('#bannerSlot');
  if (!slot) return;
  const b = S.settings.banner;
  let hid = S.bannerHidden;
  if (b && b.close === 'until') { try { hid = hid || localStorage.getItem('nm-bn') === b.ver; } catch (e) { /* */ } }
  if (!b || (hid && b.close !== 'none')) return setHTML(slot, '');
  setHTML(slot, bannerHtml(b));
}
ACT['hide-banner'] = () => {
  S.bannerHidden = true;
  const b = S.settings.banner;
  if (b && b.close === 'until') { try { localStorage.setItem('nm-bn', b.ver); } catch (e) { /* */ } }
  renderBanner();
};

function currentRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  return h.split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } });
}

function navItem(href, ic, label, count, active, countCls = '') {
  // Liste ve bölüm adları kendi yerlerinden değiştirilir; diğer sayfalar yöneticinin verdiği adla
  if (!/^#\/(b|nobet)\/\d+$/.test(href)) label = uiL(href, label);
  return html`<a class="nav-item ${active ? 'active' : ''}" href="${href}">${ic}<span class="grow">${label}</span>${count ? html`<span class="count ${countCls}">${count > 99 ? '99+' : count}</span>` : ''}</a>`;
}

/**
 * Yan menü sadeleştirme (5.9.4): Nöbet bölümünde Takvimim, Kim nöbette ve nöbet listeleri görünür;
 * İstekler, İlanlar, Ekstra nöbet, Çizelge… "Daha fazla" ile açılır (bunlar nöbet sayfalarının sekmelerinde de var).
 * Bölümler'de ilk 5 bölüm görünür. Açık olan sayfa ve sayısı olan öğe hiçbir zaman gizlenmez. Tercih cihazda saklanır.
 */
const NAV_KEEP = { nobet: (h) => h === '#/nobetim' || h === '#/rehber' || /^#\/nobet(\/\d+)?$/.test(h), bolum: (h, i) => i < 5 };
function navMoreApply() {
  const sb = $('#sidebar'); if (!sb) return;
  let sec = null; let idx = 0; const hid = { nobet: [], bolum: [] }; const last = {};
  [...sb.children].forEach((el) => {
    if (el.classList.contains('nav-sec')) { sec = NAV_KEEP[el.dataset.s] ? el.dataset.s : null; idx = 0; return; }
    if (!sec || !el.classList.contains('nav-item')) return;
    last[sec] = el;
    const h = el.getAttribute('href') || '';
    if (!NAV_KEEP[sec](h, idx) && !el.classList.contains('active') && !el.querySelector('.count')) { el.classList.add('nav-more'); el.dataset.s = sec; hid[sec].push(el); }
    idx++;
  });
  Object.keys(hid).forEach((s) => {
    if (hid[s].length < 2) { hid[s].forEach((el) => el.classList.remove('nav-more')); return; }
    const open = localStorage.getItem('nm-nav-more-' + s) === '1';
    sb.classList.toggle('more-' + s, open);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'nav-item nav-more-btn'; b.dataset.act = 'nav-more'; b.dataset.s = s;
    b.setAttribute('aria-expanded', String(open));
    b.innerHTML = fmtVal(html`${icon('chevD', 'sm')}<span class="grow">${open ? 'Daha az' : 'Daha fazla · ' + hid[s].length}</span>`);
    last[s].after(b);
  });
}
ACT['nav-more'] = (el) => { const s = el.dataset.s; const open = localStorage.getItem('nm-nav-more-' + s) !== '1'; localStorage.setItem('nm-nav-more-' + s, open ? '1' : '0'); renderNav(); };

/** Yan menünün içeriği (ortak düzenin kısayol listesi de bundan üretilir) */
function navHtml(r) {
  const c = S.counts;
  const me = S.me;
  UI_GRP = 'Genel';
  return html`
    <a class="brand ${(S.settings.brand || {}).logo ? 'custom' : ''}" href="#/" aria-label="Ana sayfa">${brandLogo()}<div class="brand-org ellipsis">${S.settings.org_name}</div></a>
    ${navItem('#/', icon('home'), 'Ana sayfa', c.unread, !r[0])}
    ${NM_EXT.nav.filter((n) => n.sec === 'ust' && modOn(n.mod) && (!n.visible || n.visible())).map((n) => navItem(n.href, icon(n.icon), n.label, 0, n.match(r)))}
    ${navItem('#/okunacak', icon('checkCircle'), 'Okunacaklar', c.todo, r[0] === 'okunacak', 'warn')}
    ${navItem('#/kaydedilenler', icon('bookmark'), 'Kaydedilenler', 0, r[0] === 'kaydedilenler')}
    ${modOn('rehber') ? navItem('#/telefon', icon('phone'), 'Telefon rehberi', 0, r[0] === 'telefon') : ''}
    ${NM_EXT.nav.filter((n) => n.sec === 'genel' && modOn(n.mod) && (!n.visible || n.visible())).map((n) => navItem(n.href, icon(n.icon), n.label, n.count ? n.count() : 0, n.match(r), 'warn'))}
    ${typeof kxNav === 'function' ? kxNav(r) : ''}
    ${modOn('nobet') ? html`<div class="nav-sec" data-s="nobet">${uiSec('@nobet', 'Nöbet')}</div>
    ${navItem('#/nobetim', icon('calendar'), 'Takvimim', 0, r[0] === 'nobetim')}
    ${navItem('#/rehber', icon('users'), 'Kim nöbette', 0, r[0] === 'rehber')}
    ${modOn('taraf') ? navItem('#/taraf', icon('layers'), 'Taraf listesi', 0, r[0] === 'taraf') : ''}
    ${NM_EXT.hubTabs.filter((x) => modOn(x.mod) && (!x.pub || canManage(x.mod))).map((x) => navItem(x.href, icon(x.icon), x.label, 0, x.href.slice(2).split('/')[0] === r[0]))}
    ${NM_EXT.nav.filter((n) => (n.sec || 'nobet') === 'nobet' && modOn(n.mod) && (!n.pub || canManage(n.mod)) && (!n.admin || isAdmin())).map((n) => navItem(n.href, icon(n.icon), n.label, n.count ? n.count() : 0, n.match(r)))}
    ${S.rosters.some((ro) => ro.kind !== 'tablo') ? S.rosters.filter((ro) => ro.kind !== 'tablo').map((ro) => navItem('#/nobet/' + ro.id, icon('table'), ro.name, 0, r[0] === 'nobet' && (+r[1] === ro.id || (!r[1] && RS.active === ro.id))))
      : navItem('#/nobet', icon('table'), 'Nöbet listesi', 0, r[0] === 'nobet')}
    ${S.rosters.some((ro) => ro.kind === 'tablo') ? html`<div class="nav-sec">${uiSec('@tablolar', 'Tablolar')}</div>${S.rosters.filter((ro) => ro.kind === 'tablo').map((ro) => navItem('#/nobet/' + ro.id, icon('clipboard'), ro.name, 0, r[0] === 'nobet' && +r[1] === ro.id))}` : ''}` : ''}
    <div class="nav-sec" data-s="bolum">${uiSec('@bolumler', 'Bölümler')}</div>
    ${S.categories.map((cat) => navItem('#/b/' + cat.id, html`<span class="cat-ico sm tone-${cat.color}">${icon(cat.icon)}</span>`, cat.name, (c.unread_by_cat || {})[cat.id] || 0, r[0] === 'b' && +r[1] === cat.id, 'muted'))}
    ${isPublisherBase() || canPublishPost() || mgmtNav().length ? html`
      <div class="nav-sec">${uiSec('@yonetim', 'Yönetim')}</div>
      ${canPublishPost() ? navItem('#/yonetim/onaylar', icon('inbox'), 'Onay bekleyenler', c.pending_posts, r[0] === 'yonetim' && (r[1] || 'onaylar') === 'onaylar', 'warn') : ''}
      ${mgmtNav().map((n) => navItem(n.href, icon(n.icon), n.label, n.count ? n.count() : 0, n.match(r), 'warn'))}
      ${isAdmin() ? html`
        ${navItem('#/yonetim/kullanicilar', icon('users'), 'Kişiler ve roller', c.pending_users, r[0] === 'yonetim' && ['kullanicilar', 'roller'].includes(r[1]), 'warn')}
        ${navItem('#/yonetim/ayarlar', icon('sliders'), 'Birim ayarları', 0, r[0] === 'yonetim' && ['ayarlar', 'yapi', 'duyuru'].includes(r[1]))}
        ${navItem('#/yonetim/raporlar', icon('chart'), 'Raporlar ve günlük', 0, r[0] === 'yonetim' && ['raporlar', 'gunluk'].includes(r[1]))}` : html`
        ${isAdmin() || canPublishPost() ? navItem('#/yonetim/duyuru', icon('megaphone'), 'Duyuru bandı', 0, r[0] === 'yonetim' && r[1] === 'duyuru') : ''}
        ${canRosterAdmin() ? navItem('#/yonetim/nobet', icon('sliders'), 'Nöbet ayarları', 0, r[0] === 'yonetim' && r[1] === 'nobet') : ''}
        ${navItem('#/yonetim/raporlar', icon('chart'), 'Okuma raporu', 0, r[0] === 'yonetim' && r[1] === 'raporlar')}`}` : ''}
    <div class="sidebar-foot">
      <button class="me-card" data-act="me-menu">${avatar(me.name)}<div class="grow"><div class="n ellipsis">${me.name}${typeof proMenuHtml === 'function' ? proMenuHtml() : ''}</div><div class="t ellipsis">${titleName(me.title_id) || ROLE_LABEL[me.role]}${unitName(me.unit_id) ? ' · ' + unitName(me.unit_id) : ''}</div></div>${icon('more', 'sm')}</button>
    </div>`;
}
function renderNav() {
  const r = currentRoute();
  const c = S.counts;
  const pendingAdmin = (c.pending_posts || 0) + (c.pending_users || 0);
  setHTML($('#sidebar'), navHtml(r));
  navMoreApply();
  // Ana sayfa sekmesinde sayı yerine nokta (üst çubuktaki mesaj / bildirim sayılarıyla karışmasın — 4.56.0)
  const tab = (href, ic, label, on, count, cls = '', bn = '') => html`<button class="${on ? 'on' : ''} ${cls}" data-act="go" data-href="${href}" data-bn="${bn}">${ic}<span>${label}</span>${count ? (bn === 'home' ? html`<span class="count dot" aria-label="${count} okunmamış içerik"></span>` : html`<span class="count">${count > 99 ? '99+' : count}</span>`) : ''}</button>`;
  setHTML($('#bottomNav'), html`
    ${tab('#/', icon('home'), uiL('bn:home', 'Ana sayfa', 'Alt menü (telefon)'), !r[0], c.unread, '', 'home')}
    ${modOn('nobet') ? tab(hubHref(), icon('calendar'), uiL('@nobet', 'Nöbet'), (['nobet', 'nobetim', 'rehber', 'taraf'].includes(r[0]) || NM_EXT.hubTabs.some((t) => t.href === '#/' + r[0])), 0, '', 'nobet') : tab('#/kaydedilenler', icon('bookmark'), 'Kaydedilenler', r[0] === 'kaydedilenler', 0, '', 'nobet')}
    ${canCompose() ? html`<button class="plus" data-act="compose" aria-label="Yeni içerik"><span class="pl">${icon('plus')}</span></button>` : ''}
    ${tab('#/okunacak', icon('checkCircle'), uiL('bn:todo', 'Okunacaklar', 'Alt menü (telefon)'), r[0] === 'okunacak', c.todo, '', 'todo')}
    ${tab('#/menu', icon('grid'), uiL('bn:menu', 'Menü', 'Alt menü (telefon)'), ['menu', 'profil', 'yonetim'].includes(r[0]), isPublisherBase() || canPublishPost() ? pendingAdmin : 0, 'bn-menu')}`);
}

/* ---------------- Menü sekmesi: tüm bölümler kutucuklarla (yan menüyle aynı yetkiler; içeriği ondan üretilir) ---------------- */
const MN_TONES = ['ind', 'teal', 'amb', 'rose', 'vio', 'grn'];
NM_EXT.routes.menu = (view) => {
  renderNav();
  const groups = [];
  let cur = { t: 'Genel', items: [] };
  groups.push(cur);
  [...(($('#sidebar') || {}).children || [])].forEach((el) => {
    if (el.classList.contains('nav-sec')) { cur = { t: el.textContent.trim(), items: [] }; groups.push(cur); return; }
    if (!el.classList.contains('nav-item')) return;
    const href = el.getAttribute('href');
    if (!href || href === '#/') return;
    const ic = el.firstElementChild;
    const cnt = el.querySelector('.count');
    cur.items.push({ href, ic: ic && !ic.classList.contains('grow') ? ic.outerHTML : '', label: ((el.querySelector('.grow') || el).textContent || '').trim(), count: cnt ? cnt.textContent.trim() : '' });
  });
  const me = S.me;
  setHTML(view, html`<div class="mn-page">
    <h1 class="mn-h">${uiL('bn:menu', 'Menü', 'Alt menü (telefon)')}</h1>
    <label class="mn-q">${icon('search', 'sm')}<input class="input" type="search" id="mnQ" placeholder="Ara: takvim, izin, telefon…" autocomplete="off" aria-label="Menüde ara (takvim, izin, liste, telefon…)"></label>
    <p class="small muted hidden" id="mnNone">Menüde bulunamadı. <a href="#" data-act="search-open">İçeriklerde arayın</a></p>
    <a class="mn-me" href="#/profil">${avatar(me.name, 'lg')}<span class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${me.name}</b><span class="small muted">Hesabım, bildirimler, ayarlar</span></span><span class="badge danger hidden" id="mnPush">Bildirim kapalı</span>${icon('chevR', 'sm')}</a>
    ${groups.filter((g) => g.items.length).map((g) => html`<div class="mn-sec">${g.t}</div>
      <div class="mn-grid">${g.items.map((it, i) => html`<a class="mn-tile" href="${it.href}" data-k="${mnKeys(it.label, it.href)}"><span class="mn-ic t-${MN_TONES[i % MN_TONES.length]}">${raw(it.ic)}</span><span class="mn-l">${it.label}</span>${it.count ? html`<span class="mn-c">${it.count}</span>` : ''}</a>`)}</div>`)}
  </div>`);
  if (S.settings.push_ready && typeof pushState === 'function') pushState().then((st) => { const b = $('#mnPush'); if (b && st !== 'on') b.classList.remove('hidden'); }).catch(() => {});
  const q = $('#mnQ');
  if (q) q.addEventListener('input', () => mnFilter(q.value));
};
/** Menü araması: sayfa adı + gündelik sözcükler (ör. “izin” → İstekler, “numara” → Telefon rehberi) */
const MN_SYN = [
  [/takvim|nobetim|nöbetim/, 'takvim nöbetlerim ay görünümü'], [/istek/, 'izin boşluk yıllık izin istek dilek'], [/excel|liste/, 'liste excel nöbet listesi çizelge'],
  [/telefon/, 'telefon numara dahili rehber'], [/kim-nobette|rehber/, 'kim nöbette bugün nöbetçi ekip'], [/mesaj/, 'mesaj sohbet yazış whatsapp'],
  [/ilan/, 'ilan değişim takas devir nöbet ver al'], [/ekstra/, 'ekstra fazla mesai ücret para'], [/cizelge|plan/, 'çizelge plan hazırla otomatik doldur'],
  [/yemek/, 'yemek menü öğle akşam'], [/kura/, 'kura çekiliş'], [/okunacak/, 'okunacak zorunlu duyuru protokol'], [/kaydedilen/, 'kaydedilen yer imi'],
  [/destek/, 'destek yardım sorun'], [/taraf/, 'taraf blok yerleşim'], [/ayarlar/, 'ayarlar yönetim'], [/kullanici/, 'kullanıcı üye onay hesap'],
];
function mnKeys(label, href) { const h = String(href || '').toLocaleLowerCase('tr'); return (label + ' ' + MN_SYN.filter(([re]) => re.test(h) || re.test(label.toLocaleLowerCase('tr'))).map(([, w]) => w).join(' ')).toLocaleLowerCase('tr'); }
function mnFilter(v) {
  const q = String(v || '').trim().toLocaleLowerCase('tr');
  let any = false;
  $$('.mn-page .mn-tile').forEach((t) => { const ok = !q || (t.dataset.k || '').includes(q); t.classList.toggle('hidden', !ok); if (ok) any = true; });
  $$('.mn-page .mn-sec').forEach((s) => { const g = s.nextElementSibling; const show = !g || [...g.children].some((c) => !c.classList.contains('hidden')); s.classList.toggle('hidden', !show); if (g) g.classList.toggle('hidden', !show); });
  const n = $('#mnNone'); if (n) n.classList.toggle('hidden', any || !q);
}

ACT.go = (el) => { location.hash = el.dataset.href; };
ACT['nav-open'] = () => { const sh = $('#shell'); if (!sh || sh.classList.contains('nav-open')) return; sh.classList.add('nav-open'); ovOpen(() => sh.classList.remove('nav-open'), () => sh.classList.contains('nav-open') && document.body.contains(sh)); };
document.addEventListener('click', (e) => {
  const sh = $('#shell');
  if (sh && sh.classList.contains('nav-open') && !e.target.closest('.sidebar') && !e.target.closest('[data-act="nav-open"]')) sh.classList.remove('nav-open');
});
ACT['me-menu'] = (el) => openMenu(el, [
  { head: html`<div class="small"><b>${S.me.name}</b><div class="faint">${S.me.email}</div><div class="tiny faint">dupcii ${BOOT.v || ''}</div></div>` },
  { id: 'p', icon: 'user', label: 'Hesabım', run: () => { location.hash = '#/profil'; } },
  ...(S.support ? [{ id: 's', icon: 'help', label: 'Destek', run: () => ACT['sp-open']() }] : []),
  ...(typeof vwCanUse === 'function' && vwCanUse() ? [{ id: 'v', icon: 'eye', label: S.me.view_as ? 'Rol önizlemesi: değiştir / çık' : 'Başka rolün gözünden gör', run: () => ACT['vw-pick']() }] : []),
  { id: 't', icon: isDark() ? 'sun' : 'moon', label: isDark() ? 'Açık tema' : 'Koyu tema', run: () => ACT.theme() },
  '-',
  { id: 'o', icon: 'logout', label: 'Çıkış yap', danger: true, run: logout },
]);
async function logout() {
  // Ortak cihazlarda başkasının bildirimleri gelmesin
  // (4.66.19) pushLogout: “kişi kapattı” sayılmaz; aynı kişi yeniden girince bildirim kendiliğinden geri gelir
  if (typeof pushLogout === 'function' && S.settings.push_ready) { try { await Promise.race([pushLogout(), new Promise((r) => setTimeout(r, 2500))]); } catch (e) { /* */ } }
  try { await api('auth.logout'); } catch (e) { /* */ }
  S.me = null;
  offlineCacheClear();
  if (typeof resetAppState === 'function') resetAppState();
  if (typeof pwaClearFileCache === 'function') await pwaClearFileCache();
  // Ortak cihaz: taslaklar ve görünüm tercihleri bir sonraki kişiye geçmesin
  try { Object.keys(localStorage).filter((k) => k.startsWith('nm-draft-')).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* */ }
  if (typeof applyUi === 'function') applyUi({ theme: 'auto', accent: 'varsayilan', fs: '', shape: 'round', density: 'cozy', oled: false });
  // Sayfayı tamamen yenile: modüllerin bellekteki durumu (seçili kişi, kaydedilmemiş öneri vb.) temizlensin
  location.replace(location.pathname);
}
// Telefonda arama kutusu üst çubuğu kaplayarak açılır
ACT['search-open'] = () => {
  const tb = $('.topbar');
  if (!tb) return;
  tb.classList.add('searching');
  const i = $('#searchInput'); if (i) i.focus();
};
document.addEventListener('focusout', (e) => {
  if (e.target && e.target.id === 'searchInput') setTimeout(() => { const tb = $('.topbar'); if (tb && document.activeElement !== $('#searchInput')) tb.classList.remove('searching'); }, 150);
});
FORMS.search = (f) => {
  const q = f.q.value.trim();
  if (q) location.hash = '#/ara/' + encodeURIComponent(q);
  f.q.blur();
};
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !e.target.closest('input, textarea, select') && $('#searchInput') && !modalStack.length) {
    e.preventDefault();
    $('#searchInput').focus();
  }
});

async function refreshCounts() {
  try {
    const r = await api('counts');
    S.counts = r.counts;
    renderNav();
    updateNotifBadge();
    $$('[data-count]').forEach((el) => { const n = S.counts[el.dataset.count] || 0; if (el.classList.contains('hc-badge')) { el.textContent = n > 99 ? '99+' : n; el.hidden = !n; } else el.textContent = n; });
    if (FEED && document.body.contains(FEED.host) && !FEED.loading) renderFeed();
  } catch (e) { /* sessiz */ }
}

/** Yönetim menüsündeki modül sayfaları: kişinin o modülde “Yönetir” yetkisi olanlar */
function mgmtNav() { return NM_EXT.nav.filter((n) => n.sec === 'yonetim' && modOn(n.mod) && (n.mod ? canManage(n.mod) : isPublisherBase()) && (!n.admin || isAdmin()) && (!n.visible || n.visible())); }

/* ================= Yönlendirme ================= */
function route() {
  if (!S.me || !$('#view')) return;
  closeMenu();
  if (typeof closeNotifPop === 'function') closeNotifPop();
  // Geri tuşu / sayfa değişimi: açık pencereler kapanır (yeni içerik taslağı zaten saklanıyor)
  while (modalStack.length) modalStack[modalStack.length - 1].close();
  const sh = $('#shell');
  if (sh) sh.classList.remove('nav-open');
  const r = currentRoute();
  const view = $('#view');
  const si = $('#searchInput');
  if (si && r[0] !== 'ara') si.value = '';
  // Kapalı modülün / yetkisi olmayan bölümün sayfası açılmaz
  if (r[0] && ROUTE_MOD[r[0]] && !modOn(ROUTE_MOD[r[0]])) { toast('Bu bölüm biriminizde kapalı veya yetkiniz yok', 'err'); location.hash = '#/'; return; }
  // Modül sayfaları yerleşik sayfaların yerine geçebilir (ör. #/taraf -> blok yerleşimi)
  if (r[0] && NM_EXT.routes[r[0]]) { NM_EXT.routes[r[0]](view, r); renderNav(); window.scrollTo(0, 0); return; }
  switch (r[0]) {
    case undefined: renderHome(view); break;
    case 'b':
      if (!S.categories.some((c) => c.id === +r[1])) { toast('Bu bölüm bulunamadı', 'err'); location.hash = '#/'; return; }
      renderFeedPage(view, { cat: +r[1] }); break;
    case 'okunacak': renderFeedPage(view, { filter: 'todo', fixed: true }); break;
    case 'kaydedilenler': renderFeedPage(view, { filter: 'saved', fixed: true }); break;
    case 'ara': if (si) si.value = r[1] || ''; renderFeedPage(view, { q: r[1] || '' }); break;
    case 'nobet':
      if (RS.stage && document.body.contains(RS.stage) && rosterById(+r[1]) && (rosterById(+r[1]).kind === 'tablo' ? 'tablo' : 'nobet') === RS.group) { showRoster(+r[1]); return; }
      renderRosters(view, +r[1] || null);
      break;
    case 'yonetim': if (isPublisherBase() || canPublishPost()) { renderAdmin(view, r[1] || 'onaylar'); } else location.hash = '#/'; break;
    case 'profil': renderProfile(view); break;
    case 'nobetim': renderMyShifts(view); break;
    case 'rehber': renderDirectory(view); break;
    case 'telefon': renderPhonebook(view); break;
    case 'taraf': renderTaraf(view); break;
    case 'p':
      history.replaceState(null, '', '#/');
      renderHome(view);
      openPost(+r[1]);
      break;
    default:
      if (NM_EXT.routes[r[0]]) { NM_EXT.routes[r[0]](view, r); break; }
      location.hash = '#/';
  }
  renderNav();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

/* ================= Ana sayfa ================= */
function greeting() {
  const h = new Date().getHours();
  return h < 6 ? 'İyi geceler' : h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : 'İyi akşamlar';
}

function renderHome(view) {
  setHTML(view, html`
    ${heroHtml()}
    <div id="homeExtTop" class="home-ext-top"></div>
    <div class="home-grid">
      <section id="feedHost" data-home="feed"></section>
      <aside class="side-col" id="homeSide">
        ${isAdmin() ? html`<div id="setupBox"></div>` : ''}
        <div id="homeExtSide"></div>
        <div id="homeTips" data-home="tips"></div>
        ${modOn('nobet') ? html`<div class="card" data-home="today" id="todayCard"><div class="card-head"><h3>${icon('users', 'sm')} Bugün nöbette</h3></div><div class="list-row"><div class="skel" style="height:14px;width:70%"></div></div></div>
        <div class="card" data-home="rosters" id="rosterCard">${rosterCard()}</div>` : ''}
      </aside>
    </div>`);
  mountFeed($('#feedHost'), { filter: 'all', home: true });
  loadHomeExtras();
  mountHomeExt();
  if (typeof applyHomeLayout === 'function') applyHomeLayout();
  if (typeof ulNoticeMount === 'function') ulNoticeMount();
  if (typeof titleAskMount === 'function') titleAskMount();
  maybeShowTour();
  refreshRosters().then(() => {
    const c = $('#rosterCard'); if (c) setHTML(c, rosterCard());
  });
}

/** Modüllerin ana sayfa kartları (sıra ve görünürlük ortak ana sayfa düzenine göre) */
function mountHomeExt() {
  const top = $('#homeExtTop'), side = $('#homeExtSide');
  if (!top || !side) return;
  const heroA = $('#homeExtHeroA'), heroB = $('#homeExtHeroB');
  const prefs = typeof homePrefs === 'function' ? homePrefs() : { hidden: [], order: [] };
  // Sıra ve bölüm: ortak ana sayfa düzeni (kart üst alanda kısayolların üstünde / altında, üst kartlarda ya da yanda — 5.9.8)
  const items = typeof homeItems === 'function' ? homeItems(prefs) : [];
  const at = {}; items.forEach((x, i) => { at[x.id] = { i, place: x.place }; });
  const chipsI = at.chips ? at.chips.i : -1;
  const cards = NM_EXT.homeCards.filter((c) => !prefs.hidden.includes(c.id) && (!c.mod || [].concat(c.mod).some(modOn)) && (!c.visible || c.visible()))
    .sort((a, b) => (at[a.id] ? at[a.id].i : 900 + (a.order || 50)) - (at[b.id] ? at[b.id].i : 900 + (b.order || 50)));
  top.innerHTML = ''; side.innerHTML = '';
  if (heroA) heroA.innerHTML = ''; if (heroB) heroB.innerHTML = '';
  cards.forEach((c) => {
    const el = document.createElement('div');
    el.className = 'home-ext home-ext-' + c.id;
    el.dataset.card = c.id;
    const pl = at[c.id] ? at[c.id].place : c.place;
    const box = pl === 'hero' && heroA && heroB ? (chipsI >= 0 && at[c.id].i > chipsI ? heroB : heroA) : pl === 'top' || pl === 'hero' ? top : side;
    box.appendChild(el);
    Promise.resolve().then(() => c.render(el)).catch(() => { el.remove(); });
  });
}

function rosterCard() {
  return html`<div class="card-head"><h3>Nöbet listesi</h3>${isPublisher() ? html`<a class="small" href="#/nobet">Yönet</a>` : ''}</div>
    <div class="list">${S.rosters.length ? S.rosters.map((r) => html`<a class="list-row" href="#/nobet/${r.id}" style="color:inherit;text-decoration:none">
      <span class="cat-ico sm tone-emerald">${icon('table')}</span>
      <div class="grow" style="min-width:0"><div class="lr-t ellipsis">${r.name}</div><div class="lr-s">${r.file ? fmtRel(r.file.updated_at) + ' güncellendi' : 'Henüz yüklenmedi'}</div></div>
      ${r.file && isFresh(r.file.updated_at) ? html`<span class="badge brand">Yeni</span>` : ''}${icon('chevR', 'sm')}
    </a>`) : html`<div class="list-row small muted">Henüz liste oluşturulmadı.</div>`}</div>`;
}

/* ================= Akış ================= */
let FEED = null;
const FILTERS = [
  ['all', 'Tümü'], ['unread', 'Okunmamış'], ['todo', 'Okunacaklar'], ['saved', 'Kaydedilenler'],
];

function renderFeedPage(view, opts) {
  let head;
  if (opts.cat) {
    const cat = byId(S.categories, opts.cat);
    if (!cat) { location.hash = '#/'; return; }
    head = html`<div class="row" style="gap:12px">${catIcon(cat)}<div><h1>${cat.name}</h1></div></div>`;
  } else if (opts.filter === 'todo') {
    head = html`<div><h1>Okunacaklar</h1><p>Okuduğunuzu onaylamanız beklenen zorunlu içerikler</p></div>`;
  } else if (opts.filter === 'saved') {
    head = html`<div><h1>Kaydedilenler</h1></div>`;
  } else {
    head = html`<div><h1>Arama sonuçları</h1><p>“${opts.q}”</p></div>`;
  }
  setHTML(view, html`<div class="page-head">${head}</div><section id="feedHost"></section>`);
  mountFeed($('#feedHost'), { filter: opts.filter || 'all', cat: opts.cat || null, q: opts.q || '', fixed: opts.fixed });
}

function mountFeed(host, { filter = 'all', cat = null, q = '', fixed = false, home = false }) {
  // Ana sayfada telefonda ilk 8 kart; “Tümünü göster” ile devamı (bugünkü nöbet ve diğer kartlar aşağıda gömülmesin — 4.56.0)
  FEED = { host, filter, cat, q, fixed, items: [], offset: 0, hasMore: false, loading: false, token: 0, cap: home && window.innerWidth < 900 ? 8 : 0 };
  renderFeed();
  loadFeed(true);
}

function renderFeed() {
  const F = FEED;
  if (!F || !document.body.contains(F.host)) return;
  const c = S.counts;
  const countFor = { unread: F.cat ? (c.unread_by_cat || {})[F.cat] : c.unread, todo: F.cat ? 0 : c.todo };
  const toolbar = F.fixed || F.q ? '' : html`
    <div class="toolbar">
      <div class="seg" role="tablist">${FILTERS.map(([k, label]) => html`<button class="${F.filter === k ? 'on' : ''}" data-act="feed-filter" data-filter="${k}">${label}${countFor[k] ? html`<span class="count ${k === 'todo' ? 'warn' : ''}">${countFor[k]}</span>` : ''}</button>`)}</div>
    </div>`;
  let list;
  if (F.loading && !F.items.length) {
    list = html`<div class="feed">${[1, 2, 3].map(() => html`<div class="post" style="cursor:default"><div class="skel" style="width:34px;height:34px;border-radius:9px"></div><div class="p-body"><div class="skel" style="height:11px;width:30%;margin-bottom:10px"></div><div class="skel" style="height:15px;width:80%;margin-bottom:8px"></div><div class="skel" style="height:12px;width:95%"></div></div></div>`)}</div>`;
  } else if (!F.items.length) {
    const msg = {
      unread: ['Okunmamış içerik yok', 'Tüm içerikleri görüntülediniz.'],
      todo: ['Okunacak içerik yok', 'Onaylamanız gereken bir içerik kalmadı.'],
      saved: ['Kaydedilen içerik yok', 'İçeriklerdeki yer imi simgesiyle kaydedebilirsiniz.'],
      pending: ['Onay bekleyen içerik yok', 'Ekibin gönderdiği içerikler burada onayınıza sunulur.'],
      mine: ['Henüz içerik göndermediniz', 'Eklediğiniz duyuru ve belgelerin durumunu burada takip edebilirsiniz.'],
    }[F.filter] || (F.q ? ['Sonuç bulunamadı', 'Farklı bir kelimeyle aramayı deneyin.'] : ['Henüz içerik yok', canCompose() ? 'İlk duyuruyu veya belgeyi eklemek için “Yeni içerik” butonunu kullanın.' : 'Yöneticileriniz duyuru eklediğinde burada görünür.']);
    list = html`<div class="card empty"><div class="e-ico">${icon(F.filter === 'saved' ? 'bookmark' : F.filter === 'todo' ? 'checkCircle' : 'inbox', 'lg')}</div><h3>${msg[0]}</h3><p class="small">${msg[1]}</p></div>`;
  } else {
    const capped = F.cap && F.items.length > F.cap;
    list = html`<div class="feed">${(capped ? F.items.slice(0, F.cap) : F.items).map(postCard)}</div>
      ${capped ? html`<div style="text-align:center;margin-top:14px"><button class="btn" data-act="feed-all">Tümünü göster (${F.items.length - F.cap}${F.hasMore ? '+' : ''} içerik daha)</button></div>` : F.hasMore ? html`<div style="text-align:center;margin-top:14px"><button class="btn" data-act="feed-more" ${F.loading ? raw('disabled') : ''}>${F.loading ? 'Yükleniyor…' : 'Daha fazla göster'}</button></div>` : ''}`;
  }
  setHTML(F.host, html`${toolbar}${list}`);
}

async function loadFeed(reset) {
  const F = FEED;
  if (!F) return;
  const token = ++F.token;
  if (reset) { F.items = []; F.offset = 0; }
  F.loading = true;
  renderFeed();
  try {
    const r = await api('posts.list', { filter: F.filter, category_id: F.cat, q: F.q, offset: F.offset });
    if (token !== F.token || FEED !== F) return;
    F.items = F.items.concat(r.items);
    F.offset = F.items.length;
    F.hasMore = r.has_more;
  } catch (e) {
    toast(e.message, 'err');
  }
  if (token !== F.token) return;
  F.loading = false;
  renderFeed();
}
ACT['feed-all'] = () => { if (FEED) { FEED.cap = 0; renderFeed(); } };
ACT['feed-filter'] = (el) => {
  if (!FEED || !document.body.contains(FEED.host)) return;
  FEED.filter = el.dataset.filter;
  loadFeed(true);
  if (el.classList.contains('kpi') || el.classList.contains('hchip')) FEED.host.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
ACT['feed-more'] = () => loadFeed(false);

function reloadCurrent() {
  if (FEED && document.body.contains(FEED.host)) loadFeed(true);
  // Sekmelerdeki sayılar güncel gelsin diye önce sayıları al, sonra yönetim sayfasını çiz
  refreshCounts().then(() => { if (typeof onAdminChanged === 'function') onAdminChanged(); });
}

function postBadges(p, full) {
  const out = [];
  if (p.status === 'pending') out.push(html`<span class="badge warn">${icon('clock')}Onay bekliyor</span>`);
  if (p.status === 'rejected') out.push(html`<span class="badge danger">${icon('x')}Reddedildi</span>`);
  if (p.pinned) out.push(html`<span class="badge brand">${icon('pin')}Sabit</span>`);
  if (p.required && p.status === 'published') {
    out.push(p.acked ? html`<span class="badge success">${icon('check')}Okudunuz</span>` : html`<span class="badge warn">${icon('alert')}Okumanız gerekiyor</span>`);
  }
  if (p.unit_id) out.push(html`<span class="badge">${icon('building')}${unitName(p.unit_id)}</span>`);
  if (!full && p.att_count) out.push(html`<span class="badge">${icon('paperclip')}${p.att_count}</span>`);
  return out;
}

function ackMini(p) {
  if (!p.required || p.status !== 'published' || !canPublishPost()) return '';
  const pct = p.audience ? Math.min(100, Math.round((p.ack_count / p.audience) * 100)) : 0;
  return html`<span class="ack-mini" title="Okundu onayı"><span class="progress"><span style="width:${pct}%"></span></span>${p.ack_count}/${p.audience}</span>`;
}

function postCard(p) {
  const cat = catOf(p.category_id);
  const unread = p.status === 'published' && !p.viewed;
  return html`
  <div class="post ${unread ? 'unread' : ''}" role="button" tabindex="0" data-act="open-post" data-id="${p.id}">
    ${catIcon(cat)}
    <div class="p-body">
      <div class="p-meta"><span style="color:var(--c-${cat.color});font-weight:600">${cat.name}</span><span class="sep"></span><span>${p.author_name}</span><span class="sep"></span><span>${fmtRel(p.published_at || p.created_at)}</span>${unread ? html`<span class="dot" title="Yeni" style="margin-left:2px"></span>` : ''}</div>
      <h3>${p.title}</h3>
      <p class="p-ex">${p.excerpt}</p>
      ${p.match ? html`<p class="p-match">${icon(p.match.where === 'file' ? 'paperclip' : 'search', 'sm')}${p.match.where === 'file' ? html`<b>${p.match.file}</b>: ` : ''}${hiText(p.match.text, FEED && FEED.q)}</p>` : ''}
      ${(() => { const b = postBadges(p); const a = ackMini(p); return b.length || fmtVal(a) ? html`<div class="p-foot">${b}${a}</div>` : ''; })()}
    </div>
    ${p.status === 'published' ? html`<div class="p-side"><button class="bm ${p.saved ? 'on' : ''}" data-act="bookmark" data-id="${p.id}" aria-label="${p.saved ? 'Kaydı kaldır' : 'Kaydet'}" title="${p.saved ? 'Kaydı kaldır' : 'Kaydet'}">${icon('bookmark')}</button></div>` : ''}
  </div>`;
}
document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.post[data-act]')) { e.preventDefault(); e.target.click(); }
});

ACT['open-post'] = (el) => openPost(+el.dataset.id);
ACT.bookmark = async (el) => {
  const id = +el.dataset.id;
  const on = !el.classList.contains('on');
  el.classList.toggle('on', on);
  try {
    await api('posts.bookmark', { id, saved: on });
    const it = FEED && FEED.items.find((x) => x.id === id);
    if (it) it.saved = on;
    S.counts.saved += on ? 1 : -1;
    toast(on ? 'Kaydedilenlere eklendi' : 'Kaydedilenlerden çıkarıldı');
    if (FEED && FEED.filter === 'saved' && !on) loadFeed(true);
  } catch (e) { el.classList.toggle('on', !on); toast(e.message, 'err'); }
};

/* ================= Ekler ================= */
function fileKind(mime, name) {
  const ext = (String(name).split('.').pop() || '').toLowerCase();
  if (mime.startsWith('image/')) return { k: 'image', label: (ext || 'IMG').toUpperCase().slice(0, 4), tone: 'violet' };
  if (mime.startsWith('video/')) return { k: 'video', label: (ext || 'VID').toUpperCase().slice(0, 4), tone: 'rose' };
  if (mime.startsWith('audio/')) return { k: 'audio', label: (ext || 'SES').toUpperCase().slice(0, 4), tone: 'amber' };
  if (mime === 'application/pdf') return { k: 'pdf', label: 'PDF', tone: 'rose' };
  if (['xls', 'xlsx', 'xlsm', 'ods', 'csv'].includes(ext)) return { k: 'sheet', label: ext.toUpperCase(), tone: 'emerald' };
  if (['doc', 'docx'].includes(ext)) return { k: 'doc', label: ext.toUpperCase(), tone: 'sky' };
  if (['ppt', 'pptx'].includes(ext)) return { k: 'slide', label: ext.toUpperCase(), tone: 'amber' };
  return { k: 'file', label: (ext || 'DOSYA').toUpperCase().slice(0, 4), tone: 'slate' };
}
function attachmentsBlock(atts) {
  if (!atts || !atts.length) return '';
  const auto = atts.filter((a) => previewKind(a) !== 'none').slice(0, 4).map((a) => a.id);
  return html`<div class="stack" style="gap:10px">
    <div class="label">${icon('paperclip', 'sm')} Ekler (${atts.length})</div>
    ${atts.map((a) => fileCard(a, auto.includes(a.id)))}
  </div>`;
}

/* ================= İçerik detayı ================= */
let DETAIL = null;

async function openPost(id) {
  const m = openModal({ title: 'İçerik', drawer: true, body: html`<div style="display:grid;place-items:center;padding:60px"><div class="spinner"></div></div>` });
  const d = { m, id, post: null, tab: 'readers' };
  DETAIL = d;
  const stale = () => DETAIL !== d || !modalStack.includes(m);
  try {
    const r = await api('posts.get', { id });
    if (stale()) return;
    DETAIL.post = r.post;
    renderDetail();
    // okunmamış göstergesini güncelle
    const it = FEED && FEED.items.find((x) => x.id === id);
    if (it && !it.viewed) { it.viewed = true; renderFeed(); refreshCounts(); }
  } catch (e) {
    if (stale()) return;
    m.setBody(html`<div class="empty"><div class="e-ico">${icon('lock', 'lg')}</div><h3>Açılamadı</h3><p>${e.message}</p></div>`);
  }
}

function canEdit(p) {
  return canPublishPost() || (canCompose() && p.author_id === S.me.id && p.status !== 'published');
}

function renderDetail() {
  const { m, post: p } = DETAIL;
  const cat = catOf(p.category_id);
  m.setTitle(cat.name);
  const ackBox = p.required && p.status === 'published' ? (p.acked
    ? html`<div class="ack-box done">${icon('checkCircle', 'lg')}<div class="grow"><b>Okudunuz ve onayladınız</b><div class="small muted">Teşekkürler, onayınız kaydedildi.</div></div></div>`
    : html`<div class="ack-box todo"><span style="color:var(--warn)">${icon('alert', 'lg')}</span><div class="grow"><b>Bu içeriği okuduğunuzu onaylayın</b><div class="small muted">Zorunlu okuma olarak işaretlendi.</div></div><button class="btn primary" data-act="ack" data-id="${p.id}">${icon('check')}Okudum, anladım</button></div>`) : '';
  const statusNote = p.status === 'pending'
    ? html`<div class="form-note warn">${canPublishPost() ? 'Bu içerik onayınızı bekliyor. Onayladığınızda tüm ilgili üyelere yayımlanır.' : 'İçeriğiniz yönetici onayı bekliyor. Onaylanınca yayımlanacak.'}</div>`
    : p.status === 'rejected' ? html`<div class="form-note" style="background:var(--danger-soft);color:var(--danger)"><b>Reddedildi.</b> ${p.reject_reason || 'Gerekçe belirtilmedi.'} ${p.author_id === S.me.id ? 'Düzenleyip tekrar gönderebilirsiniz.' : ''}</div>` : '';

  m.setBody(html`
    <div class="stack" style="gap:18px">
      ${statusNote}
      <div class="stack" style="gap:10px">
        ${(() => { const b = postBadges(p, true); if (p.review_at && canPublishPost()) b.push(reviewBadge(p.review_at)); return b.length ? html`<div class="row wrap" style="gap:6px">${b}</div>` : ''; })()}
        <h1 class="detail-title">${p.title}</h1>
        <div class="row small muted" style="gap:10px">${pAvatar(p.author_name, 'sm', null, p.author_id)}<span><b style="color:var(--text)">${pName(p.author_name, p.author_id)}</b>${p.author_title_id ? ' · ' + titleName(p.author_title_id) : ''}</span><span class="faint">·</span><span title="${fmtDateTime(p.published_at || p.created_at)}">${fmtDate(p.published_at || p.created_at, true)}</span></div>
      </div>
      ${ackBox}
      <div class="detail-body">${raw(linkify(p.body))}</div>
      ${(() => { const m = /#\/nobet\/(\d+)/.exec(p.body); return m ? html`<div><a class="btn primary" href="#/nobet/${m[1]}" data-act="close-and-go">${icon('table', 'sm')}Nöbet listesini aç</a></div>` : ''; })()}
      ${attachmentsBlock(p.attachments)}
      <div id="detReaders">${detailReadersHtml(p)}</div>
      ${p.updated_at && p.published_at && p.updated_at > p.published_at ? html`<p class="tiny faint">Son düzenleme: ${fmtDateTime(p.updated_at)}</p>` : ''}
    </div>`);
  hydrateViewers(m.body);
  m.setFoot(detailFoot(p));
}

/** Okuma durumu kartı (sekme değişince yalnızca bu bölüm yenilenir; ekler yeniden yüklenmez) */
function detailReadersHtml(p) {
  let readers = '';
  if (p.readers) {
    const total = p.readers.length + p.missing.length;
    const pct = total ? Math.round((p.readers.length / total) * 100) : 0;
    const list = DETAIL.tab === 'readers' ? p.readers : p.missing;
    readers = html`
      <div class="card">
        <div class="card-head"><h3>Okuma durumu</h3><span class="small muted"><b style="color:var(--text)">${p.readers.length}</b> / ${total} kişi · %${pct}</span></div>
        <div style="padding:12px 18px 0"><div class="progress"><span style="width:${pct}%"></span></div></div>
        <div class="seg" style="margin:12px 18px 4px">
          <button class="${DETAIL.tab === 'readers' ? 'on' : ''}" data-act="readers-tab" data-tab="readers">Okuyanlar <span class="count muted">${p.readers.length}</span></button>
          <button class="${DETAIL.tab === 'missing' ? 'on' : ''}" data-act="readers-tab" data-tab="missing">Okumayanlar <span class="count ${p.missing.length ? 'warn' : 'muted'}">${p.missing.length}</span></button>
        </div>
        <div class="list" style="max-height:280px;overflow:auto">
          ${list.length ? list.map((u) => html`<div class="list-row">${pAvatar(u.name, 'sm', null, u.id)}<div class="grow"><div class="lr-t">${pName(u.name, u.id)}</div><div class="lr-s">${titleName(u.title_id)}</div></div>${u.at ? html`<span class="tiny faint">${fmtRel(u.at)}</span>` : ''}</div>`)
            : html`<div class="list-row muted small">${DETAIL.tab === 'readers' ? 'Henüz kimse onaylamadı.' : 'Herkes okudu.'}</div>`}
        </div>
        ${DETAIL.tab === 'missing' && p.missing.length ? html`<div class="row wrap" style="padding:10px 18px 14px">
          <button class="btn sm primary" data-act="remind">${icon('send', 'sm')}Okumayanlara hatırlat</button>
          <button class="btn sm" data-act="copy-missing">${icon('copy', 'sm')}Listeyi kopyala</button></div>` : ''}
      </div>`;
  }
  return readers;
}

/** Detay alt çubuğu (Kaydet/Paylaş/Onayla) */
function detailFoot(p) {
  const foot = [];
  if (p.status === 'pending' && canPublishPost()) {
    foot.push(html`<button class="btn danger" data-act="reject" data-id="${p.id}">${icon('x')}Reddet</button>`);
    foot.push(html`<div class="grow"></div>`);
    foot.push(html`<button class="btn icon" data-act="post-menu" aria-label="Diğer">${icon('more')}</button>`);
    foot.push(html`<button class="btn primary" data-act="approve" data-id="${p.id}">${icon('check')}Onayla ve yayımla</button>`);
  } else {
    if (p.status === 'published') {
      foot.push(html`<button class="btn ${p.saved ? 'active' : ''}" data-act="detail-save">${icon('bookmark')}${p.saved ? 'Kaydedildi' : 'Kaydet'}</button>`);
      foot.push(html`<button class="btn" data-act="share">${icon('link')}Paylaş</button>`);
      foot.push(html`<button class="btn icon" data-act="wa-share" aria-label="WhatsApp ile paylaş" title="WhatsApp ile paylaş">${icon('chat')}</button>`);
    }
    foot.push(html`<div class="grow"></div>`);
    if (canEdit(p)) foot.push(html`<button class="btn icon" data-act="post-menu" aria-label="Diğer">${icon('more')}</button>`);
  }
  return foot;
}
ACT['readers-tab'] = (el) => { DETAIL.tab = el.dataset.tab; const box = $('#detReaders'); if (box) setHTML(box, detailReadersHtml(DETAIL.post)); else renderDetail(); };
ACT['close-and-go'] = (el) => {
  const href = el.getAttribute('href');
  while (modalStack.length) modalStack[modalStack.length - 1].close();
  location.hash = href;
};
ACT.remind = (el) => busy(el, async () => {
  try {
    const r = await api('posts.remind', { id: DETAIL.post.id });
    toast(`${r.notified || r.sent} kişiye hatırlatma gönderildi${r.sent ? ` · ${r.sent} e-posta` : ''}`);
  } catch (e) { toast(e.message, 'err'); }
});
ACT['copy-missing'] = async () => {
  const p = DETAIL.post;
  const txt = `"${p.title}" içeriğini henüz okumayanlar:\n` + p.missing.map((u) => '• ' + u.name).join('\n');
  toast((await copyText(txt)) ? 'Liste panoya kopyalandı' : 'Kopyalanamadı', 'ok');
};
ACT.ack = (el) => busy(el, async () => {
  try {
    await api('posts.ack', { id: DETAIL.post.id });
    const r = await api('posts.get', { id: DETAIL.post.id });
    DETAIL.post = r.post;
    renderDetail();
    toast('Okuma onayınız kaydedildi');
    const it = FEED && FEED.items.find((x) => x.id === r.post.id);
    if (it) { it.acked = true; it.ack_count = r.post.ack_count; if (FEED.filter === 'todo') FEED.items = FEED.items.filter((x) => x.id !== it.id); renderFeed(); }
    refreshCounts();
  } catch (e) { toast(e.message, 'err'); }
});
ACT['detail-save'] = async () => {
  const p = DETAIL.post;
  if (p._busy) return; // çift dokunuş: iki istek, iki kez çevirme → yanlış durum (4.66.13)
  p._busy = true;
  try {
    await api('posts.bookmark', { id: p.id, saved: !p.saved });
    p.saved = !p.saved;
    S.counts.saved += p.saved ? 1 : -1;
    DETAIL.m.setFoot(detailFoot(p));
    const it = FEED && FEED.items.find((x) => x.id === p.id);
    if (it) { it.saved = p.saved; renderFeed(); }
    toast(p.saved ? 'Kaydedilenlere eklendi' : 'Kaydedilenlerden çıkarıldı');
  } catch (e) { toast(e.message, 'err'); } finally { p._busy = false; }
};
ACT.approve = (el) => busy(el, async () => {
  try {
    const r = await api('posts.approve', { id: +el.dataset.id });
    toast(r.mailed ? `İçerik yayımlandı · ${r.mailed} kişiye e-posta gönderiliyor` : 'İçerik yayımlandı');
    const top = modalStack[modalStack.length - 1];
    if (DETAIL && top === DETAIL.m) DETAIL.m.close();
    reloadCurrent();
  } catch (e) { toast(e.message, 'err'); }
});
ACT.reject = async (el) => {
  const reason = await promptDialog({ title: 'İçeriği reddet', label: 'Gerekçe (yazara gösterilir)', placeholder: 'Örn: Lütfen güncel form sürümünü ekleyin', ok: 'Reddet', multiline: true, danger: true });
  if (reason === null) return;
  try {
    await api('posts.reject', { id: +el.dataset.id, reason });
    toast('İçerik reddedildi');
    if (DETAIL && DETAIL.post && DETAIL.post.id === +el.dataset.id) DETAIL.m.close();
    reloadCurrent();
  } catch (e) { toast(e.message, 'err'); }
};
ACT['post-menu'] = (el) => {
  const p = DETAIL.post;
  const items = [{ id: 'e', icon: 'edit', label: 'Düzenle', run: () => openComposer(p) }];
  if (canPublishPost() && p.status === 'published') {
    items.push({ id: 'p', icon: 'pin', label: p.pinned ? 'Sabitlemeyi kaldır' : 'En üste sabitle', run: () => togglePin(p) });
  }
  items.push({ id: 'l', icon: 'copy', label: 'Portal içi bağlantıyı kopyala', run: async () => toast((await copyText(appBaseUrl() + '#/p/' + p.id)) ? 'Bağlantı kopyalandı' : 'Kopyalanamadı') });
  items.push('-', { id: 'd', icon: 'trash', label: 'Sil', danger: true, run: () => deletePost(p) });
  openMenu(el, items);
};
async function togglePin(p) {
  try {
    await api('posts.pin', { id: p.id, pinned: !p.pinned });
    p.pinned = !p.pinned;
    renderDetail();
    toast(p.pinned ? 'İçerik en üste sabitlendi' : 'Sabitleme kaldırıldı');
    reloadCurrent();
  } catch (e) { toast(e.message, 'err'); }
}
async function deletePost(p) {
  const ok = await confirmDialog({ title: 'İçerik silinsin mi?', text: `“${p.title}” ve ekli dosyaları kalıcı olarak silinecek. Bu işlem geri alınamaz.`, ok: 'Sil', danger: true });
  if (!ok) return;
  try {
    await api('posts.delete', { id: p.id });
    DETAIL.m.close();
    toast('İçerik silindi');
    reloadCurrent();
  } catch (e) { toast(e.message, 'err'); }
}

/* ---------------- Paylaşım ---------------- */
ACT.share = () => {
  const p = DETAIL.post;
  const canGuest = S.settings.allow_guest && (canPublishPost() || p.author_id === S.me.id);
  const m = openModal({ title: 'Paylaş', size: 'narrow' });
  const render = () => {
    const link = p.share ? appBaseUrl() + '?s=' + encodeURIComponent(p.share.token) + tenantQ() : '';
    m.setBody(html`
      <div class="stack" style="gap:18px">
        <div class="stack" style="gap:8px">
          <div class="label">Ekip içi bağlantı</div>
          <p class="small muted">Yalnızca portala giriş yapmış üyeler açabilir.</p>
          <button class="btn" data-copy="${appBaseUrl() + '#/p/' + p.id}">${icon('copy', 'sm')}Bağlantıyı kopyala</button>
        </div>
        ${canGuest ? html`
        <div class="stack" style="gap:8px;border-top:1px solid var(--border);padding-top:16px">
          <div class="label">Misafir bağlantısı</div>
          <p class="small muted">Üye olmayan biri yalnızca bu içeriği ve eklerini görebilir. İstediğiniz zaman iptal edebilirsiniz.</p>
          ${p.share ? html`
            <div class="row"><input class="input" readonly value="${link}"><button class="btn icon" data-copy="${link}" aria-label="Kopyala">${icon('copy')}</button></div>
            <div class="row between"><span class="tiny faint">${p.share.expires ? 'Geçerlilik: ' + fmtDateTime(p.share.expires) : 'Süresiz'}</span><button class="btn sm danger" data-share-days="0">Bağlantıyı iptal et</button></div>`
          : html`<div class="row wrap">${[[1, '1 gün'], [7, '7 gün'], [30, '30 gün'], [365, '1 yıl']].map(([d, l]) => html`<button class="btn sm" data-share-days="${d}">${l}</button>`)}</div>`}
        </div>` : ''}
      </div>`);
  };
  render();
  m.el.addEventListener('click', async (e) => {
    const c = e.target.closest('[data-copy]');
    if (c) { toast((await copyText(c.dataset.copy)) ? 'Bağlantı kopyalandı' : 'Kopyalanamadı'); return; }
    const b = e.target.closest('[data-share-days]');
    if (!b) return;
    await busy(b, async () => {
      try {
        const r = await api('posts.share', { id: p.id, days: +b.dataset.shareDays });
        p.share = r.share;
        render();
        if (r.share) toast((await copyText(appBaseUrl() + '?s=' + encodeURIComponent(r.share.token) + tenantQ())) ? 'Misafir bağlantısı oluşturuldu ve kopyalandı' : 'Misafir bağlantısı oluşturuldu');
        else toast('Misafir bağlantısı iptal edildi');
      } catch (err) { toast(err.message, 'err'); }
    });
  });
};

/* ================= Editör ================= */
ACT.compose = () => { if (!canCompose()) { toast('İçerik ekleme yetkiniz yok. Birim yöneticiniz rolünüze bu yetkiyi verebilir.', 'err'); return; } openComposer(null); };

function openComposer(post) {
  const editing = !!post;
  const st = {
    atts: (post && post.attachments ? post.attachments : []).map((a) => ({ ...a, state: 'done', existing: true })),
    removed: [],
  };
  const defaultCat = post ? post.category_id : (FEED && FEED.cat) || (S.categories[0] || {}).id;
  const m = openModal({
    title: editing ? 'İçeriği düzenle' : 'Yeni içerik',
    size: 'wide',
    body: html`
      <form class="stack" id="composer" data-form="composer" style="gap:16px">
        ${!canPublishPost() ? html`<div class="form-note">${icon('info', 'sm')} İçeriğiniz yönetici onayından sonra yayımlanacaktır.</div>` : ''}
        <div id="tplBox"></div>
        <div class="field"><label>Başlık</label><input class="input" name="title" required minlength="3" maxlength="200" value="${post ? post.title : ''}" placeholder="Örn: Yüksek riskli ilaçlarda çift kontrol protokolü"></div>
        <div class="grid2">
          <div class="field"><label>Bölüm</label><select class="select" name="category_id" required>${options(S.categories, defaultCat)}</select></div>
          <div class="field"><label>Kimler görsün?</label><select class="select" name="unit_id">${options(S.units, post ? post.unit_id : null, 'Tüm birimler')}</select></div>
        </div>
        <div class="field"><label>İçerik</label><textarea class="textarea" name="body" required maxlength="20000" placeholder="Açıklama, talimat veya duyuru metni…">${post ? post.body : ''}</textarea>${typeof linkTool === 'function' ? html`<div class="lnk-row">${linkTool('body')}</div>` : ''}</div>
        <div class="field">
          <label>Ekler</label>
          <label class="dropzone" id="dropzone">
            <input type="file" multiple hidden id="fileInput">
            ${icon('upload', 'lg')}<div style="margin-top:6px"><b>Dosya seçin</b> veya buraya sürükleyin</div>
            <div class="hint">Her tür dosya: PDF, Excel, Word, görsel, video… ${S.upload_max_mb ? `· dosya başına en fazla ${S.upload_max_mb} MB` : '· boyut sınırı yok'}</div>
          </label>
          <div class="att-list" id="attList"></div>
        </div>
        <div class="stack" style="gap:12px;padding:14px;border:1px solid var(--border);border-radius:12px">
          <label class="switch"><input type="checkbox" name="required" ${post && post.required ? raw('checked') : ''}><span class="track"></span><span class="s-text"><b>Okundu onayı iste</b><span>Ekip “Okudum, anladım” ile onaylar; kimin okuduğunu takip edersiniz.</span></span></label>
          ${canPublishPost() && !editing && S.settings.notify_post ? html`<label class="switch"><input type="checkbox" name="notify" checked><span class="track"></span><span class="s-text"><b>E-posta ile bildir</b><span>Yayımlanınca ilgili ekibe e-posta gider.</span></span></label>` : ''}
          ${canPublishPost() ? html`<label class="switch"><input type="checkbox" name="pinned" ${post && post.pinned ? raw('checked') : ''}><span class="track"></span><span class="s-text"><b>En üste sabitle</b><span>Ana sayfada her zaman ilk sırada görünür.</span></span></label>` : ''}
        </div>
        ${composerExtraFields(post)}
        <div class="form-error hidden" data-err></div>
      </form>`,
    foot: html`${canPublishPost() ? html`<button class="btn desk-only" type="button" data-act="tpl-save" title="Bu metni sonra tekrar kullanmak için saklar">${icon('bookmark', 'sm')}Şablon olarak kaydet</button><div class="grow"></div>` : ''}<button class="btn" data-act="close-modal">Vazgeç</button><button class="btn primary" type="submit" form="composer">${icon('send', 'sm')}${editing ? 'Kaydet' : canPublishPost() ? 'Yayımla' : 'Onaya gönder'}</button>`,
  });
  const form = m.el.querySelector('#composer');
  form._st = st;
  form._post = post;
  form._modal = m;
  // Taslak: yeni içerik yazılırken otomatik saklanır, pencere kapanınca/geri tuşunda kaybolmaz
  const dkey = 'nm-draft-' + S.me.id;
  const initial = { title: form.title.value, body: form.body.value };
  if (!editing) {
    let dr = null;
    try { dr = JSON.parse(localStorage.getItem(dkey) || 'null'); } catch (e) { /* */ }
    if (dr && (dr.title || dr.body)) {
      form.title.value = dr.title || ''; form.body.value = dr.body || '';
      if (dr.category_id && S.categories.some((c) => c.id === dr.category_id)) form.category_id.value = dr.category_id;
      const note = document.createElement('div');
      note.className = 'form-note';
      note.innerHTML = fmtVal(html`${icon('info', 'sm')} Kaydedilmemiş taslağınız geri yüklendi. <a href="#" data-draft-clear>Temizle</a>`);
      form.prepend(note);
      note.querySelector('[data-draft-clear]').addEventListener('click', (e) => { e.preventDefault(); form.title.value = ''; form.body.value = ''; try { localStorage.removeItem(dkey); } catch (err) { /* */ } note.remove(); });
    }
    form.addEventListener('input', debounce(() => {
      try {
        if (form.title.value.trim() || form.body.value.trim()) localStorage.setItem(dkey, JSON.stringify({ title: form.title.value, body: form.body.value, category_id: +form.category_id.value || null }));
        else localStorage.removeItem(dkey);
      } catch (e) { /* */ }
    }, 400));
  }
  m.guard = () => form.title.value !== initial.title || form.body.value !== initial.body || st.atts.some((a) => !a.existing) || st.removed.length > 0;
  const _close = m.close;
  m.close = () => { _close(); if (!editing && !(form.title.value.trim() || form.body.value.trim())) { try { localStorage.removeItem(dkey); } catch (e) { /* */ } } };
  form._dkey = dkey;
  if (!editing) m.onDiscard = () => { try { localStorage.removeItem(dkey); } catch (e) { /* */ } };
  composerExtras(form, post);
  const list = m.el.querySelector('#attList');
  const renderAtts = () => setHTML(list, st.atts.map((a, i) => {
    const fk = fileKind(a.mime || '', a.name);
    return html`<div class="att">
      <span class="a-ico tone-${fk.tone}">${fk.label}</span>
      <div class="grow"><div class="a-name">${a.name}</div>
        <div class="a-sub">${a.state === 'err' ? html`<span style="color:var(--danger)">${a.error}</span>` : a.state === 'up' ? (a.progress ? `Yükleniyor… %${Math.round(a.progress * 100)} · ${fmtSize(a.size)}` : `Sırada · ${fmtSize(a.size)}`) : fmtSize(a.size)}</div>
        ${a.state === 'up' ? html`<div class="bar"><span style="width:${Math.round(a.progress * 100)}%"></span></div>` : ''}
      </div>
      <button type="button" class="btn ghost icon sm" data-rm="${i}" aria-label="Kaldır" ${a.state === 'up' ? raw('disabled') : ''}>${icon('x', 'sm')}</button>
    </div>`;
  }));
  renderAtts();
  const addFiles = (files) => {
    for (const file of files) {
      const a = { name: file.name, size: file.size, mime: file.type || '', state: 'up', progress: 0 };
      if (S.upload_max_mb && file.size > S.upload_max_mb * 1048576) { a.state = 'err'; a.error = `Dosya ${S.upload_max_mb} MB sınırını aşıyor`; st.atts.push(a); continue; }
      st.atts.push(a);
      // Sırayla yükle: ekler seçildikleri sırada kalır
      st.queue = (st.queue || Promise.resolve()).then(() => uploadFile(file, (p) => { a.progress = p; renderAtts(); })
        .then((res) => { Object.assign(a, res, { state: 'done' }); renderAtts(); indexAttachmentText(res, file); })
        .catch((e) => { a.state = 'err'; a.error = e.message; renderAtts(); }));
    }
    renderAtts();
  };
  m.el.querySelector('#fileInput').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
  const dz = m.el.querySelector('#dropzone');
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); addFiles(e.dataTransfer.files); });
  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rm]');
    if (!b) return;
    const [a] = st.atts.splice(+b.dataset.rm, 1);
    if (a && a.existing) st.removed.push(a.id);
    renderAtts();
  });
}

FORMS.composer = (f) => submitForm(f, async (d) => {
  const st = f._st;
  if (st.atts.some((a) => a.state === 'up')) throw new Error('Dosyaların yüklenmesi bitmeden kaydedilemez.');
  const payload = {
    id: f._post ? f._post.id : null,
    title: d.title, body: d.body,
    category_id: +d.category_id,
    unit_id: d.unit_id ? +d.unit_id : null,
    required: !!d.required, pinned: !!d.pinned,
    attachment_ids: st.atts.filter((a) => a.state === 'done' && !a.existing).map((a) => a.id),
    remove_attachment_ids: st.removed,
    review_at: d.review_at || null,
  };
  if ('notify' in d) payload.notify = !!d.notify;
  const r = await api('posts.save', payload);
  if (!f._post) { try { localStorage.removeItem(f._dkey); } catch (e) { /* */ } }
  f._modal.guard = null;
  f._modal.close();
  toast(r.status === 'published' ? (f._post ? 'Değişiklikler kaydedildi' : r.mailed ? `İçerik yayımlandı · ${r.mailed} kişiye e-posta gönderiliyor` : 'İçerik yayımlandı') : 'İçerik onaya gönderildi');
  if (DETAIL && f._post && DETAIL.post && DETAIL.post.id === f._post.id && modalStack.includes(DETAIL.m)) {
    const g = await api('posts.get', { id: f._post.id });
    DETAIL.post = g.post;
    renderDetail();
  }
  reloadCurrent();
});


/* ---------------- Sayfa başlıkları: yöneticinin verdiği adla (sayfalar başlığı kendi yazar; burada eşlenir) ---------------- */
function uiTitleFix() {
  const m = S && S.ui_labels; if (!m || !Object.keys(m).length) return;
  const map = {};
  Object.entries(UI_DEF).forEach(([k, d]) => { if (m[k] && d.l !== m[k]) map[d.l] = m[k]; });
  $$('#view .page-head h1, #view h1.mn-h').forEach((h) => {
    const tn = [...h.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    if (tn && map[tn.textContent.trim()]) tn.textContent = tn.textContent.replace(tn.textContent.trim(), map[tn.textContent.trim()]);
  });
}
(function uiTitleWatch() {
  let t = 0;
  // Uygulama kökü izlenir: kabuk yeniden kurulup yeni #view oluşunca (birime girip çıkma) da başlıklar eşlenir (4.55.0)
  const go = () => { const v = APP(); if (!v) { setTimeout(go, 500); return; } new MutationObserver(() => { clearTimeout(t); t = setTimeout(uiTitleFix, 30); }).observe(v, { childList: true, subtree: true }); };
  go();
})();
