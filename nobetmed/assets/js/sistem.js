/* dupcii — sistem yönetimi (süper yönetici): hastaneler, birimler, birim yöneticileri, dondurma.
   Süper yönetici birimlerin içeriğini görmez; yalnız sayılar. */
'use strict';

/* ---------------- Giriş (şifre + uygulama kodu) ---------------- */
ACT['sys-login'] = () => renderSysLogin();
function renderSysLogin(step = 'pw') {
  setHTML(APP(), authLayout(step === 'pw' ? html`
    <div class="auth-brand">${brandLogo()}</div>
    <h1>${icon('shield')} Sistem yönetimi</h1>
    <p class="sub">Hastane ve birimleri yöneten hesap. Giriş için şifre ve doğrulama uygulamasındaki kod gerekir.</p>
    <form class="stack" data-form="sys-login">
      <div class="field"><label>E-posta</label><input class="input" type="email" name="email" autocomplete="username" required></div>
      <div class="field"><label>Şifre</label>${pwField('password', '••••••••••••', 'current-password')}</div>
      <div class="form-error hidden" data-err></div>
      <button class="btn primary block" type="submit">Devam</button>
    </form>
    <p class="small muted" style="margin-top:18px;text-align:center"><a href="#" data-act="auth-mode" data-mode="login">Birim girişine dön</a></p>`
    : html`
    <div class="auth-brand">${brandLogo()}</div>
    <h1>Doğrulama kodu</h1>
    <p class="sub">Doğrulama uygulamasındaki (Google Authenticator, Microsoft Authenticator vb.) 6 haneli kodu girin.</p>
    <form class="stack" data-form="sys-totp">
      <div class="field"><label>Kod</label><input class="input" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" required autofocus></div>
      <div class="form-error hidden" data-err></div>
      <button class="btn primary block" type="submit">Giriş yap</button>
    </form>
    <p class="small muted" style="margin-top:18px;text-align:center"><a href="#" data-act="sys-login">Baştan başla</a></p>`));
  const f = $('form', APP()); if (f) { const i = $('input', f); if (i) i.focus(); }
}
FORMS['sys-login'] = (f) => submitForm(f, async (d) => { await api('sa.login', d); renderSysLogin('code'); });
FORMS['sys-totp'] = (f) => submitForm(f, async (d) => { await api('sa.totp', d); location.hash = ''; start(); });

/* ---------------- Panel (5.12.0) ----------------
   Sol menü 8 başlık; alt sayfalar üstte sekme. Birimin ayarları, kişileri ve günlüğü birimin uygulamasına girmeden
   burada açılır: sunucuda o birim (ya da şablon) seçilir (sa.enter panel:true), ekranlar birim yöneticisininkiyle aynıdır. */
const SYS = { data: null, tab: 'genel', run: 0, q: Promise.resolve(), booted: null, pscope: 'g:0', uid: 0, utab: 'ozet', sec: 'gorunum', ppl: null, pq: '', pu: '', pr: '' };
const SYS_MENU = [
  ['genel', 'home', 'Genel bakış', ['genel']],
  ['birimler', 'building', 'Hastaneler ve birimler', ['birimler', 'birim']],
  ['kisiler', 'users', 'Kişiler', ['kisiler', 'gecis']],
  ['ortak', 'sliders', 'Ortak ayarlar', ['ortak']],
  ['basvuru', 'inbox', 'Talepler', ['basvuru', 'destek']],
  ['klinik', 'stethoscope', 'Klinik içerik', ['klinik']],
  ['abonelik', 'wallet', 'Abonelik', ['abonelik']],
  ['site', 'shield', 'Sistem', ['site', 'saglik', 'kullanim', 'gunluk']],
];
const SYS_SUB = { kisiler: 'Kişiler', gecis: 'Birim geçişleri', basvuru: 'Birim başvuruları', destek: 'Destek', site: 'Site ve yedek', saglik: 'Sistem sağlığı', kullanim: 'Kullanım', gunluk: 'İşlem günlüğü' };
const SYS_UTABS = [['ozet', 'Özet'], ['kisiler', 'Kişiler'], ['yetki', 'Modüller ve yetkiler'], ['ayarlar', 'Ayarlar'], ['gunluk', 'Günlük']];
/** Ayar bölümleri: ortak ayarlar ve birim sayfası aynı listeyi kullanır */
const CFG_SECS = [['gorunum', 'sun', 'Görünüm'], ['yapi', 'layers', 'Bölüm, servis, unvan'], ['nobet', 'calendar', 'Nöbet'], ['bildirim', 'bell', 'Bildirim ve arama'], ['bant', 'megaphone', 'Duyuru bandı'],
  ['yetki', 'grid', 'Modüller ve yetkiler'], ['sorun', 'alert', 'Birim sorunları'], ['guvenlik', 'lock', 'Güvenlik']];
const sysPanel = () => !!$('.sys');
function sysParse() {
  const r = currentRoute(); if (r[0] !== 'sistem') return false;
  let t = r[1] || 'genel';
  if (t === 'yetki') { t = 'ortak'; r[2] = 'yetki'; } // eski bağlantı
  if (t === 'birim' && +r[2]) { SYS.tab = 'birim'; SYS.uid = +r[2]; SYS.utab = SYS_UTABS.some(([k]) => k === r[3]) ? r[3] : 'ozet'; if (SYS.utab === 'ayarlar') SYS.sec = CFG_SECS.some(([k]) => k === r[4] && !['yetki', 'sorun'].includes(k)) ? r[4] : 'gorunum'; return true; }
  if (!SYS_MENU.some((m) => m[3].includes(t)) || t === 'birim') t = 'genel';
  SYS.tab = t;
  if (t === 'ortak') SYS.sec = CFG_SECS.some(([k]) => k === r[2]) ? r[2] : 'gorunum';
  return true;
}
/** Kaydedilmemiş ayar varken sayfadan çıkma onayı */
async function sysLeaveOk() {
  if (!$('.settings-save.show')) return true;
  return confirmDialog({ title: 'Kaydedilmemiş değişiklik var', text: 'Bu sayfadan çıkarsanız yaptığınız değişiklikler silinir.', ok: 'Kaydetmeden çık', danger: true });
}
window.addEventListener('hashchange', async () => {
  if (!S.sa || !sysPanel()) return;
  if (location.hash === SYS.hash) return;
  if (!(await sysLeaveOk())) { history.replaceState(null, '', SYS.hash || '#/sistem/genel'); return; }
  while (modalStack.length) modalStack[modalStack.length - 1].close();
  if (!sysParse()) {
    // Ekranlardaki birim bağlantıları: karşılığı olan sayfa açılır
    const r = currentRoute();
    if (r[0] === 'yonetim' && SYS.tab === 'birim') { location.replace(`#/sistem/birim/${SYS.uid}/${r[1] === 'kullanicilar' ? 'kisiler' : r[1] === 'gunluk' ? 'gunluk' : 'ayarlar'}`); return; }
    SYS.tab = 'genel';
  }
  sysPaint(); window.scrollTo(0, 0);
});
async function renderSistem() {
  document.title = 'dupcii · Sistem yönetimi';
  sysParse();
  SYS.booted = S.sa.panel && S.me ? S.sa.in : null;
  setHTML(APP(), html`<div class="sys">
    <aside class="sys-side"><a class="brand" href="#/sistem/genel">${BRAND_LOGO_DEF()}<div class="brand-org">Sistem yönetimi</div></a>
      <nav id="sysNav" aria-label="Sistem menüsü"></nav>
      <div class="sys-foot"><span class="small muted ellipsis sys-who" title="${S.sa.name}">${S.sa.name}</span><button class="btn sm ghost icon" data-act="sys-pw" aria-label="Şifre değiştir" title="Şifre değiştir">${icon('key', 'sm')}</button><button class="btn sm ghost icon" data-act="sys-out" aria-label="Çıkış" title="Çıkış">${icon('logout', 'sm')}</button></div></aside>
    <div class="sys-wrap"><header class="sys-top"><button class="btn sm" data-act="sys-nav">${icon('menu', 'sm')}<span>Menü</span></button><b class="ellipsis" id="sysTopT"></b></header>
    <main class="sys-main"><div class="page-head" id="sysHead"></div><div id="sysSub"></div><div id="sysBody"></div></main></div></div>`);
  sysPaint();
}
ACT['sys-nav'] = () => { const el = $('.sys'); el.classList.add('nav-open'); ovOpen(() => el.classList.remove('nav-open'), () => el.classList.contains('nav-open') && document.body.contains(el)); };
document.addEventListener('click', (e) => { const el = $('.sys.nav-open'); if (el && !e.target.closest('[data-act=sys-nav]') && (!e.target.closest('.sys-side') || e.target.closest('#sysNav a'))) el.classList.remove('nav-open'); });
function BRAND_LOGO_DEF() { return html`<span class="brand-logo brand-def"><img class="brand-img logo-light" src="${BRAND_DEF.light}" alt="dupcii"><img class="brand-img logo-dark" src="${BRAND_DEF.dark}" alt="dupcii"></span>`; }
/** Menü, başlık ve alt sekmeler + sayfa */
function sysPaint() {
  SYS.hash = location.hash;
  sysNavDraw();
  const g = SYS_MENU.find((m) => m[3].includes(SYS.tab)) || SYS_MENU[0];
  const t = $('#sysTopT'); if (t) t.textContent = g[2];
  const subs = g[3].filter((k) => SYS_SUB[k]);
  setHTML($('#sysSub'), subs.length > 1 ? html`<div class="seg sys-tabs" role="tablist">${subs.map((k) => html`<button class="${SYS.tab === k ? 'on' : ''}" data-act="sys-tab" data-t="${k}">${SYS_SUB[k]}${sysCount(k) ? html`<span class="count warn">${sysCount(k)}</span>` : ''}</button>`)}</div>` : '');
  sysLoad();
}
const sysCount = (k) => (k === 'basvuru' ? SYS.applyOpen : k === 'destek' ? SYS.supportOpen : k === 'kisiler' ? SYS.pendingN : 0) || 0;
function sysNavDraw() {
  setHTML($('#sysNav'), SYS_MENU.map(([k, ic, l, tabs]) => { const n = tabs.reduce((a, x) => a + sysCount(x), 0); return html`<a class="nav-item ${tabs.includes(SYS.tab) ? 'active' : ''}" href="#/sistem/${k}" ${tabs.includes(SYS.tab) ? raw('aria-current="page"') : ''}>${icon(ic)}<span class="grow">${l}</span>${n ? html`<span class="count warn">${n}</span>` : ''}</a>`; }));
}
const SYS_HEAD = {
  genel: ['Genel bakış', 'Dikkat isteyen işler ve birimlerin durumu.'],
  birimler: ['Hastaneler ve birimler', 'Birime dokunun: kişileri, modülleri, ayarları ve günlüğü burada yönetin. Nöbet listesi gibi günlük işler için “Birime gir”.'],
  kisiler: ['Kişiler', 'Tüm birimlerin kişileri: ara, onayla, düzenle.'],
  ortak: ['Ortak ayarlar', 'Bir kez ayarlayın; kaydedince seçtiğiniz yerdeki birimlere hemen uygulanır.'],
  klinik: ['Klinik içerik', 'Araçları açıp kapatın, genel içeriği yönetin, birimlerden gelen değişiklikleri onaylayın.'],
  gecis: ['Kişiler', 'Bir kişiyi başka birime taşıyın; son geçişler burada.'],
  basvuru: ['Talepler', 'Tanıtım sayfasından gelen birim açma başvuruları.'],
  destek: ['Talepler', 'Birimlerden gelen destek talepleri.'],
  abonelik: ['Abonelik', 'Paketler, deneme süresi, kişilerin abonelikleri ve ödemeler.'],
  site: ['Sistem', 'Sitenin adresi, iki adımlı doğrulama, güncelleme, sunucu dışı yedek ve yasal metinler.'],
  saglik: ['Sistem', 'Sunucu, e-posta, disk ve hata denetimi.'],
  kullanim: ['Sistem', 'Hastane ve birimlere göre portalın ne kadar kullanıldığı. Birime dokununca kişi kişi görünür (salt-okur; yalnız bölüm adı ve süre).'],
  gunluk: ['Sistem', 'Sistem yöneticisi işlemlerinin son 200 kaydı.'],
};
function sysHeadHtml() {
  if (SYS.tab === 'birim') {
    const [h, t] = SYS.data ? sysFind(SYS.uid) : [null, null];
    return html`<div><a class="small sys-back" href="#/sistem/birimler">${icon('chevL', 'sm')}Hastaneler ve birimler</a><h1>${t ? t.name : 'Birim'}</h1><p>${h ? h.name : ''}</p></div>${t ? html`<div class="row sys-head-btns"><button class="btn" data-act="sys-enter" data-k="${t.key}" data-n="${t.name}">${icon('logout', 'sm')}<span>Birime gir</span></button></div>` : ''}`;
  }
  const [t, d] = SYS_HEAD[SYS.tab] || SYS_HEAD.genel;
  return html`<div><h1>${t}</h1><p>${d}</p></div>${SYS.tab === 'birimler' ? html`<div class="row sys-head-btns"><button class="btn primary" data-act="sys-h-new">${icon('plus', 'sm')}<span>Hastane ekle</span></button></div>`
    : SYS.tab === 'kisiler' ? html`<div class="row sys-head-btns"><button class="btn primary" data-act="sys-p-new">${icon('plus', 'sm')}<span>Kişi ekle</span></button></div>` : ''}`;
}
/** Panelde birimi / şablonu seç: ekranların kullandığı açılış verisi o birimin olur. Sıraya konur (hızlı tıklamada karışmasın). */
function sysUse(key) {
  const p = SYS.q.catch(() => {}).then(async () => {
    if (SYS.booted === key) return;
    SYS.booted = null;
    await api('sa.enter', { key, panel: true });
    bootApply(await api('boot'));
    AD.users = null; AD.pres = null;
    SYS.booted = key;
  });
  SYS.q = p;
  return p;
}
const sysScopeKey = () => { const [sc, id] = SYS.pscope.split(':'); if (sc === 'g') return 'zzsg'; if (sc === 'h') return 'zzsh' + id; const [, t] = sysFind(+id); return t ? t.key : 'zzsg'; };
async function sysOverview(force) {
  if (!SYS.data || force) SYS.data = await api('sa.overview');
  SYS.applyOpen = SYS.data.apply_open || 0; SYS.supportOpen = SYS.data.support_open || 0;
  SYS.pendingN = SYS.data.hospitals.reduce((a, h) => a + h.tenants.reduce((b, t) => b + (t.pending || 0), 0), 0);
  sysNavDraw();
}

/* ---- Birim sayfası ---- */
async function sysUnitDraw(box, run) {
  const [, t] = sysFind(SYS.uid);
  if (!t) { setHTML(box, html`<div class="card card-pad small">Birim bulunamadı.</div>`); return; }
  setHTML(box, html`<div class="seg sys-tabs" role="tablist">${SYS_UTABS.map(([k, l]) => html`<button class="${SYS.utab === k ? 'on' : ''}" data-act="go" data-href="#/sistem/birim/${t.id}/${k}">${l}</button>`)}</div><div id="sysUnit"><div class="empty"><div class="spinner"></div></div></div>`);
  const b = $('#sysUnit');
  if (SYS.utab === 'ozet') return sysUnitHome(b, t);
  if (SYS.utab === 'yetki') { SYS.pscope = 't:' + t.id; return spRender(b); }
  await sysUse(t.key);
  if (run !== SYS.run) return;
  if (SYS.utab === 'ayarlar') { SYS.pscope = 't:' + t.id; return cfgDraw(b, `#/sistem/birim/${t.id}/ayarlar/`); }
  setHTML(b, html`<div id="adminBody"></div>`);
  if (SYS.utab === 'kisiler') { AD.tab = 'kullanicilar'; AD.users = null; await drawUsers($('#adminBody')); if (SYS.addTo === t.id) { SYS.addTo = 0; userModal(null); } } else { AD.tab = 'gunluk'; drawAudit($('#adminBody')); }
}
function sysUnitHome(box, t) {
  setHTML(box, html`<div class="stack">
    <div class="card card-pad sys-sum"><div class="sys-sum-n"><div><b>${t.active_users}</b><span>etkin kişi</span></div><div><b>${t.admins}</b><span>birim yöneticisi</span></div><div><b>${t.pending || 0}</b><span>onay bekleyen</span></div><div><b>${t.disk_mb} MB</b><span>dosya</span></div></div>
      ${t.pending ? html`<div class="sys-sum-w"><button type="button" class="sys-w tone-warn" data-act="go" data-href="#/sistem/birim/${t.id}/kisiler">${icon('alert', 'sm')}<span class="grow"><b>${t.pending} üyelik onay bekliyor</b></span>${icon('chevR', 'sm')}</button></div>` : ''}</div>
    <div class="card"><div class="card-head"><h3>Birim bilgileri</h3>${t.last_seen ? html`<span class="tiny faint">son etkinlik ${fmtRel(t.last_seen)}</span>` : ''}</div><div class="list sys-set">
      <form class="list-row" id="sysUnitF"><div class="grow"><div class="lr-t">Birim adı ve not</div><div class="lr-s">Ad panelde, birimin içinde ve e-postalarda aynı görünür. Notu yalnız siz görürsünüz.</div></div>
        <div class="sys-in2"><input class="input" name="name" aria-label="Birim adı" required minlength="2" maxlength="120" value="${t.name}"><input class="input" name="note" aria-label="Not" maxlength="300" placeholder="Not (isteğe bağlı)" value="${t.note || ''}"><button class="btn" type="submit">Kaydet</button></div><div class="form-error hidden" data-err style="width:100%"></div></form>
      <div class="list-row"><div class="grow"><div class="lr-t">Giriş bağlantısı</div><div class="lr-s">Birimin çalışanlarına bu bağlantıyı gönderin.</div></div><button class="btn" id="sysUL">${icon('link', 'sm')}<span>Bağlantıyı kopyala</span></button></div>
      <div class="list-row"><div class="grow"><div class="lr-t">Ayarlarını diğer birimlere uygula</div><div class="lr-s">Nöbet kuralları, kodlar, bildirimler ve modüller; kişiler ve listeler kopyalanmaz.</div></div><button class="btn" data-act="cfg-copy" data-from="${t.id}">${icon('copy', 'sm')}<span>Uygula</span></button></div>
      <div class="list-row"><div class="grow"><div class="lr-t">Birim yöneticisi</div><div class="lr-s">${t.admins ? `${t.admins} yönetici var. Kişiler sekmesinden birini de yönetici yapabilirsiniz.` : 'Henüz yok; birimi siz yönetiyorsunuz. Atamak isteğe bağlı.'}</div></div><button class="btn" data-act="sys-t-admin" data-k="${t.key}" data-n="${t.name}">${icon('user', 'sm')}<span>Yönetici ekle</span></button></div>
      <div class="list-row"><div class="grow"><div class="lr-t">${t.status === 'frozen' ? 'Birim dondurulmuş' : 'Birimi dondur'}</div><div class="lr-s">Dondurulan birime kimse giremez; veriler silinmez.</div></div>${t.status === 'frozen' ? html`<button class="btn" id="sysUF">${icon('checkCircle', 'sm')}<span>Birimi aç</span></button>` : html`<button class="btn danger" id="sysUF">${icon('lock', 'sm')}<span>Dondur</span></button>`}</div>
    </div></div></div>`);
  $('#sysUL').addEventListener('click', async () => toast((await copyText(t.link)) ? 'Bağlantı kopyalandı' : t.link));
  $('#sysUF').addEventListener('click', () => (t.status === 'frozen' ? sysStatus('tenant', t.id, 'active') : sysStatus('tenant', t.id, 'frozen', `${t.name} dondurulsun mu?`, 'Bu birimde kimse giriş yapamaz, Google eşitlemesi ve bildirimler durur; veriler silinmez. İstediğinizde açabilirsiniz.')));
  const f = $('#sysUnitF');
  f.addEventListener('submit', (ev) => { ev.preventDefault(); submitForm(f, async (d) => { await api('sa.tenant.save', { id: t.id, name: d.name.trim(), note: d.note }); SYS.booted = null; toast('Birim kaydedildi'); sysLoad(); }); });
}

/* ---- Kişiler (tüm birimler) ---- */
async function sysPeopleDraw(box, run) {
  if (!SYS.ppl) setHTML(box, html`<div class="empty"><div class="spinner"></div></div>`);
  const r = await api('sa.people');
  if (run !== SYS.run) return;
  SYS.ppl = r.people;
  setHTML(box, html`<div class="toolbar sys-ptools"><div class="search">${icon('search')}<input class="input" id="spQ" placeholder="Ad ya da e-posta ara" value="${SYS.pq}" autocomplete="off"></div>
    <select class="select" id="spU" aria-label="Birim"><option value="">Tüm birimler</option>${SYS.data.hospitals.map((h) => html`<optgroup label="${h.name}">${h.tenants.map((t) => html`<option value="${t.id}" ${SYS.pu === String(t.id) ? raw('selected') : ''}>${t.name}</option>`)}</optgroup>`)}</select>
    <select class="select" id="spR" aria-label="Yetki">${[['', 'Tüm yetkiler'], ['admin', 'Birim yöneticisi'], ['editor', 'Sorumlu'], ['member', 'Üye'], ['pending', 'Onay bekleyen'], ['disabled', 'Pasif']].map(([k, l]) => html`<option value="${k}" ${SYS.pr === k ? raw('selected') : ''}>${l}</option>`)}</select></div>
    <div class="card" id="spList"></div>`);
  const draw = () => {
    const q = trLower(SYS.pq.trim());
    const L = SYS.ppl.filter((p) => (!q || trLower(p.name + ' ' + p.email).includes(q)) && (!SYS.pu || p.tid === +SYS.pu) && (!SYS.pr || (['pending', 'disabled'].includes(SYS.pr) ? p.status === SYS.pr : p.role === SYS.pr)))
      .sort((a, b) => (b.status === 'pending') - (a.status === 'pending') || a.name.localeCompare(b.name, 'tr'));
    setHTML($('#spList'), html`<div class="card-head"><h3>${L.length} kişi</h3></div><div class="list">${L.slice(0, SYS.pn || 100).map((p) => html`<div class="list-row sys-p">${avatar(p.name)}<div class="grow" style="min-width:0"><div class="lr-t">${p.name} <span class="badge ${p.role === 'admin' ? 'brand' : p.role === 'editor' ? 'info' : ''}">${{ admin: 'Birim yöneticisi', editor: 'Sorumlu', member: 'Üye' }[p.role] || p.role}</span>${{ pending: html` <span class="badge warn">Onay bekliyor</span>`, disabled: html` <span class="badge">Pasif</span>`, waiting: html` <span class="badge warn">Birim bekliyor</span>` }[p.status] || ''}</div>
      <div class="lr-s">${p.title ? p.title + ' · ' : ''}${p.hospital} › ${p.unit}</div><div class="lr-s ellipsis">${p.email}</div></div>
      <div class="mk-act">${p.status === 'pending' ? html`<button class="btn sm primary" data-act="sys-p-ok" data-t="${p.tid}" data-id="${p.id}">${icon('check', 'sm')}Onayla</button>` : ''}<button class="btn sm" data-act="sys-p-edit" data-t="${p.tid}" data-id="${p.id}">Düzenle</button></div></div>`)}${L.length ? '' : html`<div class="list-row small muted">Kişi bulunamadı.</div>`}</div>
      ${L.length > (SYS.pn || 100) ? html`<div class="card-pad"><button class="btn" id="spMore">Daha fazla göster</button></div>` : ''}`);
    const m = $('#spMore'); if (m) m.addEventListener('click', () => { SYS.pn = (SYS.pn || 100) + 100; draw(); });
  };
  $('#spQ').addEventListener('input', (e) => { SYS.pq = e.target.value; SYS.pn = 0; draw(); });
  $('#spU').addEventListener('change', (e) => { SYS.pu = e.target.value; SYS.pn = 0; draw(); });
  $('#spR').addEventListener('change', (e) => { SYS.pr = e.target.value; SYS.pn = 0; draw(); });
  draw();
}
/** Kişinin birimini seçip kaydını getir (birim yöneticisinin gördüğü tam kayıt) */
async function sysPerson(el) {
  const [, t] = sysFind(+el.dataset.t);
  await sysUse(t.key);
  AD.users = (await api('admin.users')).users;
  const u = AD.users.find((x) => x.id === +el.dataset.id);
  if (!u) throw new Error('Kişi bulunamadı. Sayfayı yenileyin.');
  return u;
}
ACT['sys-p-edit'] = (el) => busy(el, async () => { try { userModal(await sysPerson(el)); } catch (e) { toast(e.message, 'err'); } });
ACT['sys-p-ok'] = (el) => busy(el, async () => { try { const u = await sysPerson(el); await saveUser(u, { status: 'active' }); toast(`${u.name} onaylandı`); afterUserChange(); } catch (e) { toast(e.message, 'err'); } });
ACT['sys-p-new'] = () => {
  const m = openModal({ title: 'Kişi ekle', size: 'narrow', body: html`<div class="field"><label>Hangi birime?</label><select class="select" id="sysPU">${SYS.data.hospitals.map((h) => html`<optgroup label="${h.name}">${h.tenants.map((t) => html`<option value="${t.id}" ${SYS.pu === String(t.id) ? raw('selected') : ''}>${t.name}</option>`)}</optgroup>`)}</select></div>`,
    foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="sysPGo">Devam</button>` });
  $('#sysPGo', m.el).addEventListener('click', () => { const id = +$('#sysPU', m.el).value; m.close(); if (!id) return; SYS.addTo = id; location.hash = `#/sistem/birim/${id}/kisiler`; });
};

/* ---- Ortak ayarlar ---- */
function sysScopeHtml() {
  const [sc] = SYS.pscope.split(':');
  const n = SYS.data.hospitals.reduce((a, h) => a + (sc === 'g' || SYS.pscope === 'h:' + h.id ? h.tenants.length : 0), 0);
  return html`<div class="cfg-scope"><label for="spScope">Kimin için?</label><select class="select" id="spScope"><option value="g:0">Tüm birimler</option>${SYS.data.hospitals.map((h) => html`<optgroup label="${h.name}"><option value="h:${h.id}" ${SYS.pscope === 'h:' + h.id ? raw('selected') : ''}>${h.name}: tüm birimleri</option>${h.tenants.map((t) => html`<option value="t:${t.id}" ${SYS.pscope === 't:' + t.id ? raw('selected') : ''}>${t.name}</option>`)}</optgroup>`)}</select>
    <span class="small">${sc === 't' ? 'Yalnız bu birim değişir.' : `${n} birime uygulanır. Kendi özel ayarı olan birim onu korur.`}</span></div>
    <div class="row wrap cp-bar"><button type="button" class="btn sm" data-act="cfg-copy">${icon('copy', 'sm')}<span>Bir birimin ayarlarını uygula</span></button>
      ${SYS.data.cfg_undo ? html`<button type="button" class="btn sm ghost" data-act="cfg-copy-undo">${icon('rotL', 'sm')}<span>Son kopyalamayı geri al</span></button><span class="tiny faint">${SYS.data.cfg_undo.src} · ${fmtRel(SYS.data.cfg_undo.at)}</span>` : ''}</div>`;
}
async function sysCommonDraw(box, run) {
  if (SYS.pscope[0] === 't' && !sysFind(+SYS.pscope.slice(2))[1]) SYS.pscope = 'g:0';
  setHTML(box, html`${sysScopeHtml()}<div id="cfgBox"><div class="empty"><div class="spinner"></div></div></div>`);
  $('#spScope').addEventListener('change', async (e) => { const v = e.target.value; if (!(await sysLeaveOk())) { e.target.value = SYS.pscope; return; } SYS.pscope = v; const sv = $('.settings-save'); if (sv) sv.classList.remove('show'); sysLoad(); });
  if (!['yetki', 'sorun'].includes(SYS.sec)) await sysUse(sysScopeKey());
  if (run === SYS.run) cfgDraw($('#cfgBox'), '#/sistem/ortak/');
}

/** Birimler sekmesinin üstünde özet (5.9.4): sayılar ve dikkat isteyen işler */
function sysSummaryHtml(d) {
  const ts = d.hospitals.flatMap((h) => h.tenants.map((t) => ({ ...t, h: h.name })));
  const users = ts.reduce((a, t) => a + (t.active_users || 0), 0);
  const noAdm = ts.filter((t) => !t.admins && t.status !== 'frozen');
  const bk = d.backup || null;
  const warn = [];
  if (bk) {
    const age = bk.last ? Math.floor((Date.now() - new Date(bk.last.replace(' ', 'T')).getTime()) / 86400000) : null;
    if (!bk.on) warn.push(['danger', 'Sunucu dışı yedek kapalı', 'Sunucuya bir şey olursa veriler kurtarılamaz. Site ve yedek sekmesinden açın.', 'site']);
    else if (bk.last && !bk.last_ok) warn.push(['danger', 'Son yedek gönderilemedi', bk.last_msg || '', 'site']);
    else if (age !== null && age > 9) warn.push(['warn', `Son yedek ${age} gün önce`, 'Haftalık yedek gitmiyor olabilir; Site ve yedek sekmesinden şimdi gönderin.', 'site']);
    else if (!bk.last) warn.push(['warn', 'Henüz yedek gönderilmedi', 'İlk yedek seçilen günde gece gider; isterseniz şimdi gönderin.', 'site']);
  }
  if (d.support_open) warn.push(['info', `${d.support_open} destek talebi yanıt bekliyor`, '', 'destek']);
  if (d.nmb_open) warn.push(['info', `NöbetMatik birimlerinde ${d.nmb_open} kayıt kararınızı bekliyor`, '', 'site']);
  if (d.apply_open) warn.push(['info', `${d.apply_open} birim başvurusu bekliyor`, '', 'basvuru']);
  ts.filter((t) => t.pending).forEach((t) => warn.push(['warn', `${t.h} › ${t.name}: ${t.pending} üyelik onay bekliyor`, t.admins ? 'Birim yöneticisi onaylar.' : 'Birimin yöneticisi yok; siz onaylayın.', 'birim/' + t.id + '/kisiler']));
  const row = ([tone, t, s, tab]) => {
    const inner = html`${icon(tone === 'info' ? 'info' : 'alert', 'sm')}<span class="grow"><b>${t}</b>${s ? html`<span class="tiny">${s}</span>` : ''}</span>`;
    return tab ? html`<button type="button" class="sys-w tone-${tone}" data-act="sys-tab" data-t="${tab}">${inner}${icon('chevR', 'sm')}</button>` : html`<div class="sys-w tone-${tone}">${inner}</div>`;
  };
  return html`<div class="card card-pad sys-sum">
    <div class="sys-sum-n">
      <div><b>${d.hospitals.length}</b><span>hastane</span></div><div><b>${ts.length}</b><span>birim</span></div><div><b>${users}</b><span>etkin kişi</span></div>
      <div><b>${noAdm.length}</b><span>yöneticisi siz olan birim</span></div>
    </div>
    ${warn.length ? html`<div class="sys-sum-w">${warn.map(row)}</div>` : html`<div class="small muted" style="margin-top:10px">${icon('checkCircle', 'sm')} Dikkat isteyen iş yok.</div>`}
  </div>`;
}
ACT['sys-tab'] = (el) => { const h = '#/sistem/' + el.dataset.t; if (location.hash === h) sysLoad(); else location.hash = h; };

async function sysLoad() {
  const box = $('#sysBody');
  if (!box) return;
  const run = ++SYS.run;
  setHTML($('#sysHead'), sysHeadHtml());
  setHTML(box, html`<div class="empty"><div class="spinner"></div></div>`);
  if (SYS.tab === 'klinik') return kxSaRender(box);
  if (SYS.tab === 'gecis') return mvSaRender(box);
  if (SYS.tab === 'abonelik') return blSaRender(box);
  if (SYS.tab === 'basvuru') return apSaRender(box);
  if (SYS.tab === 'destek') return spSaRender(box);
  if (SYS.tab === 'site') return lgSaRender(box);
  if (SYS.tab === 'saglik') return hlRender(box, 'sa.health');
  if (SYS.tab === 'kullanim') return kuSaRender(box);
  try {
    if (SYS.tab === 'gunluk') { const r = await api('sa.audit'); if (run === SYS.run) setHTML(box, html`<div class="card"><div class="list">${sysAuditRows(r.items)}</div></div>`); return; }
    await sysOverview(SYS.tab !== 'ortak');
    if (run !== SYS.run) return;
    if (SYS.tab === 'birim') { setHTML($('#sysHead'), sysHeadHtml()); return await sysUnitDraw(box, run); }
    if (SYS.tab === 'kisiler') return await sysPeopleDraw(box, run);
    if (SYS.tab === 'ortak') return await sysCommonDraw(box, run);
    if (SYS.tab === 'genel') {
      setHTML(box, html`<div class="stack">${sysSummaryHtml(SYS.data)}<div class="card"><div class="card-head"><h3>Son işlemler</h3><a class="small" href="#/sistem/gunluk">Tümü</a></div><div class="list" id="sysLast"><div class="list-row"><div class="skel" style="height:14px;width:60%"></div></div></div></div></div>`);
      const r = await api('sa.audit'); if (run === SYS.run) setHTML($('#sysLast'), sysAuditRows(r.items.slice(0, 6)));
      return;
    }
  } catch (e) {
    if (run !== SYS.run) return;
    if (e.status === 401) { S.sa = null; return start(); }
    setHTML(box, html`<div class="card card-pad small">${e.message}</div>`); return;
  }
  const hs = SYS.data.hospitals;
  setHTML(box, hs.length ? html`<div class="stack">${hs.map((h) => html`<div class="card sys-h ${h.status === 'frozen' ? 'frozen' : ''}">
      <div class="card-head"><div><h3>${icon('building', 'sm')} ${h.name}</h3><div class="tiny faint">${h.tenants.length} birim${h.status === 'frozen' ? ' · dondurulmuş' : ''}</div></div>
        <div class="row" style="gap:6px"><button class="btn sm" data-act="sys-t-new" data-h="${h.id}">${icon('plus', 'sm')}<span>Birim ekle</span></button>
          <button class="btn sm icon ghost" data-act="sys-h-menu" data-h="${h.id}" aria-label="Hastane işlemleri">${icon('more', 'sm')}</button></div></div>
      <div class="list">${h.tenants.length ? h.tenants.map((t) => sysTenantRow(t)) : html`<div class="list-row small muted">Henüz birim yok. “Birim ekle” ile başlayın.</div>`}</div></div>`)}</div>`
    : html`<div class="card empty"><h3>Henüz hastane yok</h3><p>“Hastane ekle” ile başlayın.</p></div>`);
}
const sysAuditRows = (items) => (items.length ? items.map((x) => html`<div class="list-row"><div class="grow"><div class="lr-t">${SYS_ACT[x.action] || x.action}${x.target ? ' · ' + x.target : ''}</div>
  <div class="lr-s">${fmtDate(x.at)} ${x.at.slice(11, 16)} · ${x.who || '—'}${x.detail ? ' · ' + x.detail : ''} · ${x.ip}</div></div></div>`) : html`<div class="list-row small muted">Kayıt yok.</div>`);
/** Başvuru / destek ekranları sayıyı değiştirince menüyü tazeler */
function sysTabBadge() { sysNavDraw(); }
const SYS_ACT = {
  'nmg.cfg': 'NöbetMatik geçişi', 'cfg.apply': 'Ortak ayar uygulandı', 'cfg.lock': 'Ayar kilidi', 'layout.save': 'Ana sayfa düzeni', 'cfg.reset': 'Ortak ayara döndürüldü', 'tenant.panel': 'Birimi panelden açtı',
  login: 'Giriş', logout: 'Çıkış', 'move.run': 'Kişiyi başka birime taşıdı', password: 'Şifre değişti', 'sa.created': 'Hesap etkinleşti', 'hospital.create': 'Hastane eklendi', 'hospital.rename': 'Hastane adı değişti',
  'hospital.freeze': 'Hastane donduruldu', 'hospital.unfreeze': 'Hastane açıldı', 'tenant.create': 'Birim eklendi', 'tenant.rename': 'Birim düzenlendi',
  'tenant.enter': 'Birime girdi', 'tenant.exit': 'Birimden çıktı', 'tenant.freeze': 'Birim donduruldu', 'tenant.unfreeze': 'Birim açıldı', 'tenant.admin': 'Birim yöneticisi açıldı', modules: 'Modüller değişti', perms: 'Varsayılan yetkiler değişti', 'perms.person': 'Kişiye özel yetki', 'pro.badge': 'PRO rozeti', 'site.url': 'Sitenin adresi',
  'billing.cfg': 'Abonelik ayarları', 'billing.plan': 'Paket kaydedildi', 'billing.plan.off': 'Paket satıştan kaldırıldı', 'billing.plan.del': 'Paket silindi', 'billing.sub': 'Birim aboneliği değişti',
  'billing.bulk': 'Toplu deneme', 'billing.pay': 'Ödeme işlemi', 'billing.note': 'Abonelik bildirimi',
  'apply.cfg': 'Başvuru ayarları', 'apply.approve': 'Başvuru onaylandı', 'apply.reject': 'Başvuru reddedildi', 'apply.info': 'Başvurudan bilgi istendi', 'apply.spam': 'Başvuru geçersiz sayıldı',
  'apply.reopen': 'Başvuru yeniden açıldı', 'apply.delete': 'Başvuru silindi', 'apply.note': 'Başvuruya not',
  'support.reply': 'Destek yanıtı', 'support.close': 'Destek talebi kapandı', 'support.reopen': 'Destek talebi yeniden açıldı', 'support.unit': 'Destek talebi birime aktarıldı',
  'update.apply': 'Güncelleme kuruldu', 'update.rollback': 'Güncelleme geri alındı', 'update.maint': 'Bakım modu',
  'support.delete': 'Destek talebi silindi', 'support.canned': 'Hazır yanıtlar',
  'legal.save': 'Yasal metinler / künye', 'health.mail': 'Deneme e-postası', 'backup.cfg': 'Yedek ayarları', 'backup.send': 'Yedek gönderildi', 'backup.download': 'Yedek indirildi',
  'issue.cats': 'Birim sorunları kategorileri', 'issue.video': 'Birim sorunları video sınırı',
};
function sysTenantRow(t) {
  return html`<div class="list-row sys-t ${t.status === 'frozen' ? 'frozen' : ''}"><div class="grow">
      <div class="lr-t"><a class="sys-ua" href="#/sistem/birim/${t.id}">${t.name}</a>${t.is_default ? html` <span class="badge">ilk kurulum</span>` : ''}${t.status === 'frozen' ? html` <span class="badge warn">dondurulmuş</span>` : ''}${!t.admins ? html` <span class="badge info" title="Birimin kendi yöneticisi yok; sistem yöneticisi olarak “Birime gir” ile siz yönetirsiniz">yönetici: siz</span>` : ''}${t.pending ? html` <span class="badge warn">${t.pending} üyelik onay bekliyor</span>` : ''}</div>
      <div class="lr-s">${t.active_users} etkin kişi · ${t.disk_mb} MB dosya${t.last_seen ? ' · son etkinlik ' + fmtRel(t.last_seen) : ''}${t.note ? ' · ' + t.note : ''}</div></div>
    <div class="mk-act"><button class="btn sm primary" data-act="go" data-href="#/sistem/birim/${t.id}">${icon('sliders', 'sm')}<span>Yönet</span></button>
      <button class="btn sm" data-act="sys-enter" data-k="${t.key}" data-n="${t.name}">${icon('logout', 'sm')}<span>Birime gir</span></button>
      <button class="btn sm icon ghost" data-act="sys-t-menu" data-id="${t.id}" aria-label="Birim işlemleri">${icon('more', 'sm')}</button></div></div>`;
}
function sysFind(id) { for (const h of SYS.data.hospitals) for (const t of h.tenants) if (t.id === id) return [h, t]; return [null, null]; }

ACT['sys-h-new'] = () => sysNameModal('Hastane ekle', 'Hastane adı', '', async (name) => { await api('sa.hospital.save', { name }); toast('Hastane eklendi'); sysLoad(); });
ACT['sys-t-new'] = (el) => {
  const h = SYS.data.hospitals.find((x) => x.id === +el.dataset.h);
  sysNameModal(`${h.name} · birim ekle`, 'Birim adı (ör. Yoğun Bakım, Acil Servis)', '', async (name) => {
    await api('sa.tenant.save', { hospital_id: h.id, name }); toast('Birim eklendi. “Birime gir” ile kendiniz yönetebilirsiniz; birim yöneticisi eklemek isteğe bağlı.'); sysLoad();
  });
};
ACT['sys-h-menu'] = (el) => {
  const h = SYS.data.hospitals.find((x) => x.id === +el.dataset.h);
  sysMenu(el, [
    { label: 'Hastanenin ortak ayarları', icon: 'sliders', run: () => sysGoCfg('h:' + h.id, 'gorunum') },
    { label: 'Modüller ve yetkiler', icon: 'grid', run: () => sysGoCfg('h:' + h.id, 'yetki') },
    { label: 'Adını değiştir', icon: 'edit', run: () => sysNameModal('Hastane adı', 'Hastane adı', h.name, async (name) => { await api('sa.hospital.save', { id: h.id, name }); sysLoad(); }) },
    h.status === 'frozen'
      ? { label: 'Hastaneyi aç', icon: 'checkCircle', run: () => sysStatus('hospital', h.id, 'active') }
      : { label: 'Hastaneyi dondur (tüm birimleri)', icon: 'lock', danger: true, run: () => sysStatus('hospital', h.id, 'frozen', `${h.name} dondurulsun mu?`, 'Bu hastanenin tüm birimlerinde kimse giriş yapamaz; veriler silinmez, istediğinizde açabilirsiniz.') },
  ]);
};
ACT['sys-t-menu'] = (el) => {
  const [, t] = sysFind(+el.dataset.id);
  sysMenu(el, [
    { label: 'Modüller ve yetkiler', icon: 'grid', run: () => { location.hash = `#/sistem/birim/${t.id}/yetki`; } },
    { label: 'Yönetici ekle', icon: 'user', run: () => sysAdminModal(t.key, t.name) },
    { label: 'Giriş bağlantısını kopyala', icon: 'link', run: async () => toast((await copyText(t.link)) ? 'Bağlantı kopyalandı' : t.link) },
    { label: 'Adını / notunu değiştir', icon: 'edit', run: () => sysNameModal('Birim adı', 'Birim adı', t.name, async (name) => { await api('sa.tenant.save', { id: t.id, name, note: t.note }); sysLoad(); }) },
    t.status === 'frozen'
      ? { label: 'Birimi aç', icon: 'checkCircle', run: () => sysStatus('tenant', t.id, 'active') }
      : { label: 'Birimi dondur', icon: 'lock', danger: true, run: () => sysStatus('tenant', t.id, 'frozen', `${t.name} dondurulsun mu?`, 'Bu birimde kimse giriş yapamaz, Google eşitlemesi ve bildirimler durur; veriler silinmez. İstediğinizde açabilirsiniz.') },
  ]);
};
function sysGoCfg(sc, sec) { SYS.pscope = sc; location.hash = '#/sistem/ortak/' + sec; }
function sysMenu(el, items) {
  const m = openModal({ title: 'İşlemler', size: 'narrow', body: html`<div class="list">${items.map((x, i) => html`<button type="button" class="list-row ${x.danger ? 'tone-danger' : ''}" data-i="${i}" style="width:100%;border:0;background:none;text-align:left">${icon(x.icon, 'sm')}<span>${x.label}</span></button>`)}</div>` });
  m.el.addEventListener('click', (ev) => { const b = ev.target.closest('[data-i]'); if (!b) return; m.close(); items[+b.dataset.i].run(); });
}
async function sysStatus(kind, id, status, title, text) {
  if (status === 'frozen' && !(await confirmDialog({ title, text, ok: 'Dondur', danger: true }))) return;
  try { await api('sa.status', { kind, id, status }); toast(status === 'frozen' ? 'Donduruldu' : 'Açıldı'); sysLoad(); } catch (e) { toast(e.message, 'err'); }
}
function sysNameModal(title, label, val, save) {
  const m = openModal({ title, size: 'narrow', body: html`<form class="stack" id="sysNameF"><div class="field"><label>${label}</label><input class="input" name="name" value="${val}" required minlength="2" maxlength="120"></div><div class="form-error hidden" data-err></div></form>`,
    foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" form="sysNameF" type="submit">Kaydet</button>` });
  const f = $('#sysNameF', m.el);
  $('input', f).focus();
  f.addEventListener('submit', (ev) => { ev.preventDefault(); submitForm(f, async (d) => { await save(d.name.trim()); m.close(); }); });
}
ACT['sys-t-admin'] = (el) => sysAdminModal(el.dataset.k, el.dataset.n);
function sysAdminModal(key, unit) {
  const el = { dataset: { k: key, n: unit } };
  const others = SYS.data.hospitals.flatMap((h) => h.tenants.map((t) => ({ ...t, h: h.name }))).filter((t) => t.key !== el.dataset.k && t.users);
  const m = openModal({ title: `${el.dataset.n} · yönetici ekle`, body: html`<form class="stack" id="sysAdmF">
      <p class="small muted">İsteğe bağlı: sistem yöneticisi olarak her birimin yöneticisi zaten sizsiniz (Birime gir). Birimin yöneticisi kendi biriminde ekibini davet eder, nöbet listelerini ve ayarları yönetir. Geçici şifre bir kez gösterilir; ilk girişte değiştirmesi istenir.</p>
      <div class="field"><label>Ad soyad</label><input class="input" name="name" required minlength="3"></div>
      <div class="field"><label>E-posta</label><input class="input" type="email" name="email" required></div>
      ${others.length ? html`<div class="field"><label>E-posta (SMTP) ayarlarını kopyala</label><select class="select" name="copy_mail"><option value="">Kopyalama (birim kendisi ayarlar)</option>${others.map((t) => html`<option value="${t.key}">${t.h} › ${t.name}</option>`)}</select>
        <div class="tiny faint">Aynı e-posta hesabıyla gönderim yapılacaksa seçin; birim yöneticisi sonradan değiştirebilir.</div></div>` : ''}
      <label class="small"><input type="checkbox" name="send_email" checked> Giriş bilgilerini e-postayla gönder (e-posta ayarlıysa)</label>
      <div class="form-error hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" form="sysAdmF" type="submit">Yönetici ekle</button>` });
  const f = $('#sysAdmF', m.el);
  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    submitForm(f, async (d) => {
      const r = await api('sa.tenant.admin', { key: el.dataset.k, name: d.name, email: d.email, copy_mail: d.copy_mail || '', send_email: !!d.send_email });
      m.setBody(html`<div class="stack"><div class="mk-box ok">${icon('checkCircle', 'sm')}<span><b>${d.name}</b> birim yöneticisi olarak eklendi${r.mailed ? '; giriş bilgileri e-postayla gönderildi' : ''}.</span></div>
        <div class="field"><label>Geçici şifre (bir kez gösterilir)</label><input class="input" readonly value="${r.password}"></div>
        <div class="field"><label>Giriş adresi</label><input class="input" readonly value="${r.link}"></div>
        <p class="tiny faint">Bu bilgileri kişiye güvenli bir yoldan iletin. İlk girişte kendi şifresini belirleyecek.</p></div>`);
      m.setFoot(html`<button class="btn primary" data-close>Tamam</button>`);
      sysLoad();
    });
  });
}
ACT['sys-enter'] = async (el) => {
  if (!(await confirmDialog({ title: `${el.dataset.n} birimine girilsin mi?`, text: 'Kişiler, modüller ve ayarlar için girmeniz gerekmez (Yönet). Birimde yönetici yetkisiyle her şeyi görür ve yönetirsiniz (kişiler, nöbet listeleri, hasta listeleri dahil). Giriş, çıkış ve yaptığınız her işlem birimin kendi işlem günlüğüne de yazılır. Hasta bilgisine yalnız gerektiğinde bakın.', ok: 'Birime gir' }))) return;
  try { sysSwitch(); await api('sa.enter', { key: el.dataset.k }); if (typeof pwaClearFileCache === 'function') await pwaClearFileCache(); location.hash = '#/'; start(); } catch (e) { toast(e.message, 'err'); }
};
/** Birim değişirken yolda kalan eski istekler sessizce düşer (“giriş yapmalısınız” uyarısı çıkmasın — 5.12.0) */
function sysSwitch() { S.epoch = (S.epoch || 0) + 1; SYS.booted = null; SYS.data = null; }
ACT['sys-exit'] = async () => {
  sysSwitch(); S.me = null;
  try { await api('sa.exit'); } catch (e) { /* oturum düştüyse de panele dön */ }
  if (typeof pwaClearFileCache === 'function') await pwaClearFileCache(); // başka birimin ek dosyası önbellekten gösterilmesin
  history.replaceState(null, '', '#/sistem/genel'); start();
};
ACT['sys-out'] = async () => { sysSwitch(); S.me = null; try { const r = await api('sa.logout'); S.csrf = r.csrf || S.csrf; } catch (e) { /* */ } S.sa = null; start(); };
ACT['sys-pw'] = () => {
  const m = openModal({ title: 'Sistem yöneticisi şifresi', size: 'narrow', body: html`<form class="stack" id="sysPwF">
      <div class="field"><label>Mevcut şifre</label>${pwField('current', '', 'current-password')}</div>
      <div class="field"><label>Yeni şifre</label><input class="input" type="password" name="password" minlength="12" required autocomplete="new-password" placeholder="En az 12 karakter"></div>
      <div class="form-error hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" form="sysPwF" type="submit">Kaydet</button>` });
  const f = $('#sysPwF', m.el);
  f.addEventListener('submit', (ev) => { ev.preventDefault(); submitForm(f, async (d) => { await api('sa.password', d); m.close(); toast('Şifre değişti'); }); });
};

/* ---------------- Ayarlar › Güvenlik: sistem yöneticisi hesabı (bir kez, ilk birimin yöneticisi) ---------------- */
NM_EXT.settingsCards.push({
  sec: 'guvenlik', admin: true,
  html: () => (S.tenant && S.tenant.sa_setup ? html`<div class="card card-pad stack" data-sec="guvenlik" id="saSetupCard">
    <div><h3 style="font-size:15px">${icon('shield', 'sm')} Sistem yönetimi (birden çok hastane / birim)</h3>
      <p class="small muted">Başka birimleri veya hastaneleri eklemek için bir kez <b>sistem yöneticisi</b> hesabı oluşturun. Bu hesap ayrı girişle açılır, doğrulama uygulaması kodu ister ve birimlerin içeriğini göremez; yalnız hastane/birim ekler, birim yöneticisi açar, birimi dondurur.</p></div>
    <fieldset class="stack" id="saSetupF" style="border:0;padding:0;margin:0">
      <div class="grid2"><div class="field"><label>Ad soyad</label><input class="input" form="sa-none" name="name" required minlength="3" value="${S.me.name}"></div>
        <div class="field"><label>E-posta</label><input class="input" form="sa-none" type="email" name="email" required value="${S.me.email}"></div></div>
      <div class="grid2"><div class="field"><label>Sistem yöneticisi şifresi</label><input class="input" form="sa-none" type="password" name="password" minlength="12" required autocomplete="new-password" placeholder="En az 12 karakter, birim şifrenizden farklı"></div>
        <div class="field"><label>Kendi (birim) şifreniz</label><input class="input" form="sa-none" type="password" name="current" required autocomplete="current-password" placeholder="Onay için"></div></div>
      <div class="form-error hidden" data-err></div>
      <div><button class="btn primary" type="button" id="saSetupGo">Hesabı oluştur</button></div>
    </fieldset></div>` : ''),
  mount: () => {
    // Ayarlar sayfası zaten bir form: bu alanlar ona bağlı değil (form="sa-none"), iç içe form yok
    const f = $('#saSetupF');
    if (!f) return;
    $('#saSetupGo').addEventListener('click', () => {
      submitForm(f, async (d) => {
        const r = await api('sa.create', d);
        try { await loadVendor('qrcode'); } catch (e) { /* QR yoksa anahtar elle girilir */ }
        const m = openModal({ title: 'Doğrulama uygulamasını bağla', body: html`<div class="stack">
            <p class="small">1) Telefonunuza <b>Google Authenticator</b> veya <b>Microsoft Authenticator</b> kurun. 2) Uygulamada “QR kod tara” ile aşağıdaki kodu okutun. 3) Uygulamanın gösterdiği 6 haneli kodu yazın.</p>
            <div style="text-align:center">${raw(typeof qrSvg === 'function' ? qrSvg(r.uri, 200) : '')}</div>
            <div class="field"><label>QR okutamıyorsanız anahtar</label><input class="input" readonly value="${r.secret}"></div>
            <form class="stack" id="saCodeF"><div class="field"><label>Uygulamadaki kod</label><input class="input" name="code" inputmode="numeric" maxlength="7" required></div><div class="form-error hidden" data-err></div></form>
            <p class="tiny faint">Telefonu kaybederseniz bu hesaba giremezsiniz; anahtarı güvenli bir yere not edin.</p></div>`,
        foot: html`<button class="btn primary" form="saCodeF" type="submit">Doğrula ve etkinleştir</button>` });
        const cf = $('#saCodeF', m.el);
        cf.addEventListener('submit', (e2) => {
          e2.preventDefault();
          submitForm(cf, async (d2) => {
            await api('sa.create.confirm', d2);
            m.close();
            S.tenant.sa_setup = false;
            const card = $('#saSetupCard');
            if (card) setHTML(card, html`<div class="mk-box ok">${icon('checkCircle', 'sm')}<span><b>Sistem yöneticisi hesabı etkin.</b> Çıkış yapıp giriş ekranındaki “Sistem yönetimi” bağlantısından girebilirsiniz.</span></div>`);
          });
        });
      });
    });
  },
});
