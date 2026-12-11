/* dupcii — modüller ve yetkiler (4.1): Ayarlar › Güvenlik › Roller ve yetkiler; sistem panelinde modül aç/kapat */
'use strict';

const PERM_LBL = { off: ['Göremez', ''], use: ['Kullanır', 'info'], manage: ['Yönetir', 'brand'] };
const YT = { roles: [], modules: [] };
Object.assign(NM_EXT.audit, { 'role.create': 'Rol ekledi', 'role.save': 'Rolü düzenledi', 'role.delete': 'Rolü kaldırdı', 'role.assign': 'Kişiye rol verdi', 'sa.create': 'Sistem yöneticisi hesabı açtı', 'sa.enter': 'Sistem yöneticisi birime girdi', 'sa.exit': 'Sistem yöneticisi birimden çıktı' });

/* ---------------- Ayarlar › Güvenlik: roller ---------------- */
NM_EXT.settingsCards.push({
  sec: 'guvenlik', admin: true,
  html: () => html`<div class="card card-pad stack" data-sec="guvenlik" id="rolesCard">
    <div class="row wrap" style="gap:8px"><div class="grow"><h3 style="font-size:15px">${icon('shield', 'sm')} Roller ve yetkiler</h3>
      <p class="small muted">Birime özel roller (ör. “Sorumlu hemşire”, “Eğitim hemşiresi”): her modülde kişinin <b>göremeyeceğini</b>, <b>kullanacağını</b> ya da <b>yöneteceğini</b> seçin. Rolü olmayan kişide temel yetki geçerlidir: yayıncı yönetir, üye kullanır. Yönetici her zaman tam yetkilidir. Rolü kişiye Kullanıcılar › Düzenle’den verin.</p></div>
      <button type="button" class="btn sm" data-act="role-new">${icon('plus', 'sm')}<span>Rol ekle</span></button></div>
    <div id="rolesBox"><div class="tiny faint">Yükleniyor…</div></div></div>`,
  mount: () => rolesLoad(),
});
async function rolesLoad() {
  const box = $('#rolesBox');
  if (!box) return;
  try { const r = await api('roles.list'); YT.roles = r.roles; YT.modules = r.modules; } catch (e) { setHTML(box, html`<div class="small">${e.message}</div>`); return; }
  S.roles = YT.roles.map((x) => ({ id: x.id, name: x.name }));
  const off = YT.modules.filter((m) => !m.on);
  setHTML(box, html`${YT.roles.length ? html`<div class="list">${YT.roles.map((ro) => html`<div class="list-row"><div class="grow"><div class="lr-t">${ro.name} <span class="tiny faint">· ${ro.users} kişi</span></div>
      <div class="lr-s role-perms">${YT.modules.filter((m) => m.on).map((m) => { const v = ro.perms[m.key]; return v ? html`<span class="badge ${PERM_LBL[v][1]}" title="${m.name}">${m.name}: ${PERM_LBL[v][0]}</span>` : ''; })}</div></div>
      <div class="mk-act"><button type="button" class="btn sm" data-act="role-edit" data-id="${ro.id}">Düzenle</button><button type="button" class="btn sm icon ghost danger" data-act="role-remove" data-id="${ro.id}" aria-label="Rolü kaldır">${icon('trash', 'sm')}</button></div></div>`)}</div>`
    : html`<p class="small muted">Henüz rol yok. Herkes temel yetkisiyle çalışıyor.</p>`}
    ${off.length ? html`<p class="tiny faint">${icon('lock', 'sm')} Sistem yöneticisinin bu birimde kapattığı modüller: ${off.map((m) => m.name).join(', ')}</p>` : ''}`);
}
ACT['role-new'] = () => roleModal(null);
ACT['role-edit'] = (el) => roleModal(YT.roles.find((x) => x.id === +el.dataset.id));
ACT['role-remove'] = async (el) => {
  const ro = YT.roles.find((x) => x.id === +el.dataset.id);
  if (!(await confirmDialog({ title: `“${ro.name}” rolü kaldırılsın mı?`, text: ro.users ? `${ro.users} kişi temel yetkisine döner.` : 'Bu rolde kimse yok.', ok: 'Kaldır', danger: true }))) return;
  try { await api('roles.delete', { id: ro.id }); toast('Rol kaldırıldı'); rolesLoad(); } catch (e) { toast(e.message, 'err'); }
};
function roleModal(ro) {
  const mods = YT.modules.filter((m) => m.on);
  const cur = (k) => (ro && ro.perms[k]) || (k === 'icerik' ? 'off' : 'use'); // içerik ekleme: üyelerde başlangıçta kapalı
  const m = openModal({ title: ro ? 'Rolü düzenle' : 'Yeni rol', size: 'wide', body: html`<form class="stack" id="roleF">
      <div class="field"><label>Rol adı</label><input class="input" name="name" required minlength="2" maxlength="80" value="${ro ? ro.name : ''}" placeholder="ör. Sorumlu hemşire"></div>
      <div class="role-grid">${mods.map((md) => html`<div class="role-row"><div class="grow"><div class="small"><b>${md.name}</b></div><div class="tiny faint">${md.desc}</div></div>
        <div class="seg role-seg" data-k="${md.key}">${['off', 'use', 'manage'].map((v) => html`<button type="button" class="${cur(md.key) === v ? 'on' : ''}" data-v="${v}">${PERM_LBL[v][0]}</button>`)}</div></div>`)}</div>
      <p class="tiny faint">Duyurular, belgeler ve okuma takibi herkes için açıktır; onlarda temel yetki (sorumlu / üye) geçerlidir.</p>
      <div class="form-error hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" type="submit" form="roleF">Kaydet</button>` });
  m.el.addEventListener('click', (ev) => {
    const b = ev.target.closest('.role-seg button');
    if (!b) return;
    $$('button', b.parentNode).forEach((x) => x.classList.toggle('on', x === b));
  });
  const f = $('#roleF', m.el);
  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    submitForm(f, async (d) => {
      const perms = {};
      $$('.role-seg', m.el).forEach((sg) => { const on = $('button.on', sg); if (on) perms[sg.dataset.k] = on.dataset.v; });
      await api('roles.save', { id: ro ? ro.id : null, name: d.name.trim(), perms });
      m.close(); toast(ro ? 'Rol güncellendi' : 'Rol eklendi'); rolesLoad();
    });
  });
}

/* ---------------- Sistem paneli: modül aç/kapat ---------------- */
async function sysModules(kind, id, title) {
  let r;
  try { r = await api('sa.modules.get', { kind, id }); } catch (e) { toast(e.message, 'err'); return; }
  const opts = kind === 'all' ? [['on', 'Açık'], ['off', 'Kapalı']] : [['inherit', kind === 'hospital' ? 'Genele uy' : 'Hastaneye uy'], ['on', 'Açık'], ['off', 'Kapalı']];
  const upL = kind === 'hospital' ? 'Genel' : 'Hastane';
  const m = openModal({ title: `${title} · modüller`, size: 'wide', body: html`<div class="stack">
      <p class="small muted">${kind === 'all' ? 'Tüm hastaneler ve birimler için. Hastane ve birim bazında ayrıca değiştirilebilir.' : kind === 'hospital' ? 'Hastanenin tüm birimleri için. Birim bazında ayrıca değiştirilebilir. “Genele uy” tüm birimler ayarını kullanır.' : 'Bu birim için. “Hastaneye uy” hastanenin ayarını kullanır.'} Kapalı modül menüde görünmez ve sunucuda da kapanır; veriler silinmez.</p>
      <div class="role-grid">${r.modules.map((md) => html`<div class="role-row"><div class="grow"><div class="small"><b>${md.name}</b>${md.dep ? html` <span class="tiny faint">(Nöbet listelerine bağlı)</span>` : ''}</div><div class="tiny faint">${md.desc}${md.hospital !== null && md.hospital !== undefined ? ' · ' + upL + ': ' + (md.hospital ? 'açık' : 'kapalı') : ''}</div></div>
        <div class="seg role-seg" data-k="${md.key}">${opts.map(([v, l]) => html`<button type="button" class="${md.value === v ? 'on' : ''}" data-v="${v}">${l}</button>`)}</div></div>`)}</div>
      <p class="tiny faint">Her zaman açık: ${r.core.join(', ')}.</p></div>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="sysModSave">Kaydet</button>` });
  m.el.addEventListener('click', (ev) => { const b = ev.target.closest('.role-seg button'); if (b) $$('button', b.parentNode).forEach((x) => x.classList.toggle('on', x === b)); });
  $('#sysModSave', m.el).addEventListener('click', (ev) => busy(ev.currentTarget, async () => {
    const modules = {};
    $$('.role-seg', m.el).forEach((sg) => { const on = $('button.on', sg); if (on) modules[sg.dataset.k] = on.dataset.v; });
    try { await api('sa.modules.save', { kind, id, modules }); m.close(); toast('Modüller kaydedildi'); } catch (e) { toast(e.message, 'err'); }
  }));
}

/* ---------------- Rol gözünden görme (4.22) ----------------
 * Yönetici kendi hesabıyla sitenin yayıncı (sorumlu), üye ya da birime özel bir rolün gözünden nasıl göründüğüne bakar.
 * Başkasının hesabına girilmez; önizleme salt okunurdur (sunucu değişiklik isteklerini durdurur). */
const VW_BASE = [
  { role: 'editor', name: 'Sorumlu', desc: 'Duyuru yayımlar, nöbet modüllerini yönetir; kullanıcılar ve ayarlar görünmez.', ic: 'megaphone' },
  { role: 'member', name: 'Üye (normal kullanıcı)', desc: 'Duyuruları okur; kendi nöbetleri, ilanlar, istekler ve mesajlar.', ic: 'user' },
];
function vwCanUse() { return !!(S.me && (S.me.view_as || (S.me.role === 'admin' && !S.me.sa_virtual && !(S.sa && S.sa.in)))); }
function vwBar() {
  const box = $('#vwBar');
  if (!box) return;
  const va = S.me && S.me.view_as ? S.view_as : null;
  document.documentElement.classList.toggle('vw-on', !!va);
  if (!va) return setHTML(box, '');
  setHTML(box, html`<div class="banner vw-bar" role="status">${icon('eye')}<span class="grow"><b>${va.label}</b> gözünden görüyorsunuz<span class="vw-sub"> · kendi hesabınızla, salt okunur önizleme</span></span>
    <button class="bn-btn" data-act="vw-pick">Rolü değiştir</button><button class="bn-btn vw-exit" data-act="vw-exit">Çık</button></div>`);
}
async function vwSet(role, roleId) {
  try {
    await api('me.viewas', { role, role_id: roleId || null });
    // Önbellekteki yönetici verisi kalmasın: sayfa baştan açılır
    location.hash = '#/';
    location.reload();
  } catch (e) { toast(e.message, 'err'); }
}
ACT['vw-pick'] = () => {
  const va = S.view_as || null;
  const roles = (va && va.roles) || S.roles || [];
  const cur = va ? (va.role_id ? 'r' + va.role_id : va.role) : '';
  const row = (key, ic, name, desc) => html`<button type="button" class="list-row vw-opt ${cur === key ? 'on' : ''}" data-k="${key}">
      <span class="vw-ic">${icon(ic)}</span><span class="grow"><span class="lr-t">${name}</span><span class="tiny faint" style="display:block">${desc}</span></span>${cur === key ? html`<span class="badge brand">Açık</span>` : ''}</button>`;
  const m = openModal({ title: 'Başka rolün gözünden gör', size: 'narrow', body: html`<div class="stack">
      <p class="small muted">Siteyi seçtiğiniz rolle giren birinin gördüğü gibi görürsünüz. Kimsenin hesabına girilmez; kendi hesabınızla, <b>salt okunur</b> bakarsınız. Üstteki banttan istediğiniz an çıkabilirsiniz.</p>
      <div class="card"><div class="list">${VW_BASE.map((b) => row(b.role, b.ic, b.name, b.desc))}
        ${roles.map((ro) => row('r' + ro.id, 'shield', ro.name, 'Birime özel rol (üye yetkisi üzerine bu rolün modül izinleri)'))}</div></div></div>`,
    foot: html`${va ? html`<button class="btn" data-act="vw-exit">Kendi görünümüme dön</button>` : ''}<button class="btn" data-close>Vazgeç</button>` });
  $$('.vw-opt', m.el).forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.k;
    if (k === cur) return m.close();
    m.close();
    if (k[0] === 'r') vwSet('member', +k.slice(1)); else vwSet(k, null);
  }));
};
ACT['vw-exit'] = () => vwSet('', null);

/* ---------------- Sistem yöneticisi: yetkiler (4.64.0) ----------------
 * Varsayılan yetkiler sınıf başına (birim yöneticisi / yayıncı / üye): Tüm birimler › Hastane › Birim; kişiye özel ayar en üsttedir.
 * Birim rolleri yayıncı düzeyini aşamaz. Yönetim yetkileri (kişi, yetki verme, ayarlar) yalnız birim yöneticisinde.
 * Sistem yöneticisi kişilerin yalnız adını ve yetkisini görür; birimin içeriğini görmez. */
const SP_LVL = { off: 'Kapalı', use: 'Kullanır', manage: 'Yönetir' };
const SP_CAP = { manage: 'Açık', off: 'Kapalı' };
const SP_FROM = { genel: 'tüm birimler', hastane: 'hastane', yerlesik: 'varsayılan' };
function spScopes() {
  const o = [['g:0', 'Tüm birimler (genel varsayılan)']];
  for (const h of (SYS.data && SYS.data.hospitals) || []) {
    o.push([`h:${h.id}`, `${h.name} · hastane geneli`]);
    for (const t of h.tenants) o.push([`t:${t.id}`, `${h.name} › ${t.name}`]);
  }
  return o;
}
async function spRender(box) {
  try { if (!SYS.data) SYS.data = await api('sa.overview'); } catch (e) { setHTML(box, html`<div class="card card-pad small">${e.message}</div>`); return; }
  SYS.pscope = SYS.pscope || 'g:0';
  setHTML(box, html`<div class="stack">
    <div class="card card-pad stack"><div><h3 style="font-size:15px">${icon('shield', 'sm')} Yetkiler</h3>
      <p class="small muted">Birim yöneticilerinin, yayıncıların (sorumlular) ve üyelerin modüllerdeki yetkisi. Önce <b>tüm birimler</b> için genel varsayılanı, gerekirse hastane ya da birim için farklısını, en son da kişiye özel ayarı yapın: özel olan genelin üstündedir. Birim yöneticisinin tanımladığı roller, burada yayıncılara verilen düzeyi aşamaz. İçerik görülmez; yalnız ad ve yetki.</p></div>
      <div class="field"><label>Kapsam</label><select class="select" id="spScope">${spScopes().map(([v, l]) => html`<option value="${v}" ${v === SYS.pscope ? raw('selected') : ''}>${l}</option>`)}</select></div></div>
    <div id="spGrid"><div class="empty"><div class="spinner"></div></div></div>
    <div id="spPeople"></div></div>`);
  $('#spScope', box).addEventListener('change', (e) => { SYS.pscope = e.target.value; spLoad(); });
  spLoad();
}
function spSel(name, cur, opts, inh) {
  return html`<select class="select sm" ${raw(name)}>${[['inherit', inh]].concat(opts).map(([v, l]) => html`<option value="${v}" ${v === cur ? raw('selected') : ''}>${l}</option>`)}</select>`;
}
async function spLoad() {
  const [scope, id] = SYS.pscope.split(':');
  const g = $('#spGrid'); const pp = $('#spPeople');
  if (!g) return;
  let r;
  try { r = await api('sa.perms.get', { scope, id: +id }); } catch (e) { setHTML(g, html`<div class="card card-pad small">${e.message}</div>`); return; }
  const own = r.own || {};
  const inhL = (cls, k, map) => { const x = r.inherit[cls][k]; return `${scope === 'g' ? 'Değiştirme' : 'Üst ayara uy'}: ${map[x.v] || x.v}${x.from !== 'yerlesik' ? ' (' + SP_FROM[x.from] + ')' : ''}`; };
  const lv = Object.entries(SP_LVL); const cv = Object.entries(SP_CAP);
  setHTML(g, html`<div class="card"><div class="list">
    ${r.modules.map((md) => html`<div class="list-row sp-row" style="flex-wrap:wrap;gap:8px"><div class="grow" style="min-width:180px"><div class="small"><b>${md.name}</b></div><div class="tiny faint">${md.desc}</div></div>
      <div class="row wrap" style="gap:6px">${Object.entries(r.classes).map(([cls, cl]) => html`<label class="tiny faint" style="display:flex;flex-direction:column;gap:2px">${cl}${spSel(`data-cls="${cls}" data-m="${md.key}"`, (own[cls] || {})[md.key] || 'inherit', lv, inhL(cls, md.key, SP_LVL))}</label>`)}</div></div>`)}
    <div class="list-row"><div class="grow"><div class="small"><b>Birim yöneticisinin yönetim yetkileri</b></div><div class="tiny faint">Kapatılırsa birim yöneticisi o işi yapamaz; görüntüleyebilir.</div></div></div>
    ${r.caps.map((c) => html`<div class="list-row sp-row" style="flex-wrap:wrap;gap:8px"><div class="grow" style="min-width:180px"><div class="small"><b>${c.name}</b></div><div class="tiny faint">${c.desc}</div></div>
      <label class="tiny faint" style="display:flex;flex-direction:column;gap:2px">${r.classes.admin}${spSel(`data-cls="admin" data-m="${c.key}"`, (own.admin || {})[c.key] || 'inherit', cv, inhL('admin', c.key, SP_CAP))}</label></div>`)}
  </div><div class="card-pad row" style="justify-content:flex-end"><button class="btn primary" id="spSave">${icon('check', 'sm')}<span>Kaydet</span></button></div></div>`);
  $('#spSave', g).addEventListener('click', (ev) => busy(ev.currentTarget, async () => {
    const values = {};
    $$('select[data-cls]', g).forEach((s) => { (values[s.dataset.cls] = values[s.dataset.cls] || {})[s.dataset.m] = s.value; });
    try { await api('sa.perms.save', { scope, id: +id, values }); toast('Yetkiler kaydedildi'); spLoad(); } catch (e) { toast(e.message, 'err'); }
  }));
  if (pp) { if (scope === 't') spPeople(pp, +id); else setHTML(pp, ''); }
}
async function spPeople(box, tid) {
  let r;
  try { r = await api('sa.perms.people', { id: tid }); } catch (e) { setHTML(box, html`<div class="card card-pad small">${e.message}</div>`); return; }
  SYS.pp = r;
  const ROLE = { admin: 'Birim yöneticisi', editor: 'Yayıncı', member: 'Üye' };
  const diff = (p) => Object.entries(p.eff).filter(([k, x]) => x.src === 'kisi' || (x.v !== 'manage' && x.src !== 'modul' && (p.role !== 'member' || x.v === 'off'))).map(([k, x]) => {
    const md = r.modules.find((z) => z.key === k) || r.caps.find((z) => z.key === k);
    return `${md ? md.name : k}: ${(SP_LVL[x.v] && !r.caps.find((z) => z.key === k)) ? SP_LVL[x.v] : SP_CAP[x.v]}${x.src === 'kisi' ? ' (kişiye özel)' : x.src === 'tavan' ? ' (tavan)' : ''}`;
  });
  setHTML(box, html`<div class="card"><div class="card-head"><div><h3>${icon('users', 'sm')} Sorumlular ve yetkileri</h3><div class="tiny faint">Birim yöneticileri, yayıncılar ve birim rolü verilmiş kişiler. Kişiye özel ayar her şeyin üstündedir.</div></div></div>
    <div class="list">${r.people.length ? r.people.map((p) => { const d = diff(p); return html`<div class="list-row" data-sp-p="${p.id}"><div class="grow" style="min-width:0">
      <div class="lr-t">${p.name} <span class="badge">${ROLE[p.role] || p.role}</span>${p.role_name ? html` <span class="badge info">${p.role_name}</span>` : ''}${p.status !== 'active' ? html` <span class="badge warn">${p.status === 'pending' ? 'onay bekliyor' : 'kapalı'}</span>` : ''}</div>
      <div class="lr-s">${p.email}</div><div class="tiny faint">${d.length ? d.join(' · ') : 'Tüm bölümlerde tam yetkili'}</div></div>
      <button class="btn sm" data-act="sp-person" data-t="${tid}" data-id="${p.id}">${icon('sliders', 'sm')}<span>Yetkileri</span></button></div>`; })
      : html`<div class="list-row small muted">Bu birimde henüz sorumlu yok.</div>`}</div></div>`);
}
ACT['sp-person'] = (el) => {
  const r = SYS.pp; const tid = +el.dataset.t;
  const p = r && r.people.find((x) => x.id === +el.dataset.id);
  if (!p) return;
  const own = p.own || {};
  const lv = Object.entries(SP_LVL); const cv = Object.entries(SP_CAP);
  const inh = (k, map) => own[k] ? 'Varsayılana dön' : `Varsayılan: ${map[p.eff[k].v] || p.eff[k].v}${p.eff[k].src === 'rol' ? ' (birim rolü)' : p.eff[k].src === 'tavan' ? ' (yayıncı tavanı)' : ''}`;
  const m = openModal({ title: `${p.name} · yetkiler`, size: 'wide', body: html`<div class="stack">
      <p class="small muted">Yalnız bu kişi için. “Varsayılan” birim / hastane / genel ayarı ve kişinin birim rolünü izler.</p>
      <div class="list">${r.modules.map((md) => html`<div class="list-row" style="flex-wrap:wrap;gap:8px"><div class="grow" style="min-width:160px"><div class="small"><b>${md.name}</b></div>${p.eff[md.key].src === 'modul' ? html`<div class="tiny faint">Modül bu birimde kapalı</div>` : ''}</div>
        ${spSel(`data-pm="${md.key}"`, own[md.key] || 'inherit', lv, inh(md.key, SP_LVL))}</div>`)}
      ${p.role === 'admin' ? r.caps.map((c) => html`<div class="list-row" style="flex-wrap:wrap;gap:8px"><div class="grow" style="min-width:160px"><div class="small"><b>${c.name}</b></div><div class="tiny faint">${c.desc}</div></div>
        ${spSel(`data-pm="${c.key}"`, own[c.key] || 'inherit', cv, inh(c.key, SP_CAP))}</div>`) : ''}</div></div>`,
    foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="spPSave">Kaydet</button>` });
  $('#spPSave', m.el).addEventListener('click', (ev) => busy(ev.currentTarget, async () => {
    const values = {};
    $$('select[data-pm]', m.el).forEach((s) => { values[s.dataset.pm] = s.value; });
    try { await api('sa.perms.person', { tenant_id: tid, user_id: p.id, values }); m.close(); toast('Kişinin yetkileri kaydedildi'); const pp = $('#spPeople'); if (pp) spPeople(pp, tid); } catch (e) { toast(e.message, 'err'); }
  }));
};
