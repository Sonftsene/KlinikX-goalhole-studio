/**
 * Sistem yöneticisi: birimler arası geçiş ve birim ayarı katmanları (4.62.0). Sunucu: inc/mod_katman.php, inc/katman.php
 *  - Birimin / şablonun içindeyken üstte şerit: birim seçici, “Ayarları uygula”, sistem paneline dönüş.
 *  - Şablon (Tüm birimler / hastane): birim yöneticisinin ayar ekranının aynısı; “Ayarları uygula” ile seçilen gruplar
 *    o kapsamdaki birimlere yazılır, istenirse kilitlenir.
 *  - Birim yöneticisi: kilitli gruplar ayar ekranında “Sistem yöneticisi belirledi” olarak görünür, alanlar kapalıdır.
 */
const KT = { units: null };

function ktBarHtml() {
  const c = S.sa_cfg || {};
  const where = c.tpl ? html`<b>Şablon · ${c.label}</b>` : html`<b>${S.settings.org_name}</b>${c.hospital ? html` <span class="faint">· ${c.hospital}</span>` : ''}`;
  return html`<div class="banner warn sys-in kt-bar">${icon('shield', 'sm')}
    <span class="grow kt-where">Sistem yöneticisi · ${where}${c.tpl ? html`<span class="tiny kt-hint">Ayar ekranında yaptıklarınız “Ayarları uygula” ile ${c.scope === 'g' ? 'tüm birimlere' : 'bu hastanenin birimlerine'} yazılır.</span>` : ''}</span>
    <button class="btn sm" data-act="kt-switch">${icon('building', 'sm')}<span>Birim değiştir</span></button>
    <button class="btn sm ${c.tpl ? 'primary' : ''}" data-act="kt-apply">${icon('layers', 'sm')}<span>Ayarları uygula</span></button>
    <button class="btn sm ghost" data-act="sys-exit">${icon('logout', 'sm')}<span>Sistem paneli</span></button></div>`;
}

/* ---- Birim seçici ---- */
ACT['kt-switch'] = async () => {
  const m = openModal({ title: 'Birime geç', size: 'narrow', body: html`<div class="empty"><div class="spinner"></div></div>` });
  let d;
  try { d = KT.units = await api('sa.cfg.units'); } catch (e) { m.setBody(html`<p class="muted">${e.message}</p>`); return; }
  const row = (k, name, sub, cur, off) => html`<button type="button" class="list-row kt-u ${cur ? 'on' : ''}" data-k="${k}" ${cur ? raw('disabled') : ''}><span class="grow"><span class="lr-t">${name}${off ? html` <span class="badge warn">dondurulmuş</span>` : ''}</span>${sub ? html`<span class="lr-s">${sub}</span>` : ''}</span>${cur ? html`<span class="badge">şu an</span>` : icon('chevR', 'sm')}</button>`;
  m.setBody(html`<div class="stack" style="gap:12px">
    <input class="input" id="ktQ" placeholder="Birim ya da hastane ara" autocomplete="off">
    <div class="card"><div class="list" id="ktL">
      ${row(d.all, 'Tüm birimlerin ayarları', 'Şablon: kaydettikleriniz tüm birimlere uygulanır', d.cur === d.all)}
      ${d.hospitals.map((h) => html`<div class="kt-h" data-q="${trLower(h.name + ' ' + h.units.map((u) => u.name).join(' '))}">
        <div class="list-row kt-hh"><b class="grow">${icon('building', 'sm')} ${h.name}</b></div>
        ${row(h.tpl, h.name + ' · hastane ayarları', 'Şablon: bu hastanenin birimlerine uygulanır', d.cur === h.tpl)}
        ${h.units.map((u) => row(u.key, u.name, '', d.cur === u.key, u.off))}</div>`)}
    </div></div></div>`);
  $('#ktQ', m.el).addEventListener('input', (e) => { const q = trLower(e.target.value.trim()); $$('.kt-h', m.el).forEach((x) => { x.style.display = !q || x.dataset.q.includes(q) ? '' : 'none'; }); });
  m.el.addEventListener('click', async (e) => {
    const b = e.target.closest('.kt-u[data-k]'); if (!b || b.disabled) return;
    b.disabled = true;
    try { await api('sa.enter', { key: b.dataset.k }); if (typeof pwaClearFileCache === 'function') await pwaClearFileCache(); m.close(); location.hash = '#/'; start(); } catch (err) { toast(err.message, 'err'); b.disabled = false; }
  });
};

/* ---- Ayarları uygula / kilitle ---- */
ACT['kt-apply'] = async () => {
  const m = openModal({ title: 'Ayarları uygula', size: 'wide', body: html`<div class="empty"><div class="spinner"></div></div>` });
  let d;
  try { d = await api('sa.cfg.state'); } catch (e) { m.setBody(html`<p class="muted">${e.message}</p>`); return; }
  const scopeTxt = d.scope === 'g' ? 'tüm birimlere' : d.scope === 'h' ? `${d.label.replace(' (tüm birimleri)', '')} hastanesinin birimlerine` : 'bu birime';
  m.setTitle(d.scope === 'g' ? 'Tüm birimlere uygula' : d.scope === 'h' ? 'Hastanenin birimlerine uygula' : 'Bu birimin ayarlarını sabitle');
  m.setBody(html`<div class="stack" style="gap:12px">
    <p class="small muted">${d.tpl ? html`Seçtiğiniz gruplar bu şablondaki değerleriyle <b>${scopeTxt}</b> yazılır. Daha özel ayarı olan birimler (hastane ya da birim düzeyinde ayarlanmış) etkilenmez.` : html`Seçtiğiniz gruplar bu birimin şu anki değerleriyle sabitlenir: üstteki (hastane / tüm birimler) ayarlar bu birimde artık bunları değiştirmez.`}
      <b>Kilitli</b> grubu birim yöneticisi değiştiremez; ayar ekranında “Sistem yöneticisi belirledi” yazar.</p>
    <div class="card"><div class="list">${d.groups.map((g) => html`<div class="list-row kt-g" data-g="${g.key}">
      <label class="row grow" style="gap:10px;align-items:flex-start;min-width:0"><input type="checkbox" class="kt-on" style="margin-top:3px"><span style="min-width:0"><b class="small">${g.name}</b>
        <span class="tiny faint" style="display:block">${g.desc}</span>
        <span class="tiny" style="display:block">${g.set ? html`<span class="badge ${g.locked ? 'warn' : 'info'}">${g.locked ? 'kilitli' : 'uygulandı'}</span> ${fmtRel(g.updated_at)}${g.by ? ' · ' + g.by : ''}` : g.inherited ? html`<span class="faint">${g.inherited.from} ayarından geliyor${g.inherited.locked ? ' (kilitli)' : ''}</span>` : html`<span class="faint">ayarlanmadı (birimin kendi ayarı)</span>`}${d.tpl ? html` <span class="faint">· ${g.targets} birim</span>` : ''}</span></span></label>
      <label class="small row kt-lk" style="gap:6px;white-space:nowrap" title="Birim yöneticisi değiştiremesin">${icon('lock', 'sm')}<input type="checkbox" class="kt-lock" ${g.locked ? raw('checked') : ''}> Kilitle</label>
      ${g.set ? html`<button type="button" class="btn sm ghost danger" data-clear="${g.key}" title="Bu kapsamdan kaldır: birimler üst seviyedeki ayara döner (yoksa mevcut değerler kalır), kilit kalkar">${icon('x', 'sm')}Kaldır</button>` : ''}</div>`)}</div></div>
    <div class="row" style="gap:8px"><button type="button" class="btn sm ghost" id="ktAll">Hepsini seç</button><span class="grow"></span></div></div>`);
  m.setFoot(html`<button class="btn" data-act="close-modal">Vazgeç</button><button class="btn primary" id="ktGo">${icon('check', 'sm')}Seçilenleri uygula</button>`);
  // Kilit işaretlenince grup da seçilir (kilit, uygulamayla kaydedilir)
  $$('.kt-lock', m.el).forEach((c) => c.addEventListener('change', () => { if (c.checked) c.closest('.kt-g').querySelector('.kt-on').checked = true; }));
  $('#ktAll', m.el).addEventListener('click', () => $$('.kt-on', m.el).forEach((c) => { c.checked = true; }));
  m.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-clear]'); if (!b) return;
    const g = d.groups.find((x) => x.key === b.dataset.clear);
    if (!(await confirmDialog({ title: `“${g.name}” bu kapsamdan kaldırılsın mı?`, text: 'Üst seviyede (hastane ya da tüm birimler) bu grup ayarlıysa birimler ona döner; değilse mevcut değerlerini korur. Kilit kalkar, birim yöneticisi yeniden değiştirebilir.', ok: 'Kaldır' }))) return;
    try { await api('sa.cfg.apply', { clear: [g.key] }); toast('Kaldırıldı'); m.close(); ACT['kt-apply'](); } catch (err) { toast(err.message, 'err'); }
  });
  $('#ktGo', m.el).addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const apply = [], lock = {};
    $$('.kt-g', m.el).forEach((r) => { if (r.querySelector('.kt-on').checked) { apply.push(r.dataset.g); lock[r.dataset.g] = r.querySelector('.kt-lock').checked ? 1 : 0; } });
    if (!apply.length) { toast('Uygulanacak grubu seçin', 'err'); return; }
    try {
      const r = await api('sa.cfg.apply', { apply, lock });
      m.close();
      toast(d.tpl ? `${r.units} birime uygulandı${r.pending ? ` · ${r.pending} birim ilk açılışında alacak` : ''}` : 'Bu birimin ayarları sabitlendi');
    } catch (err) { toast(err.message, 'err'); }
  }));
};

/* ---- Birim yöneticisi: kilitli gruplar ---- */
function ktLockedKeys() { const o = new Set(); (S.cfg_locks || []).forEach((g) => g.keys.forEach((k) => o.add(k))); return o; }
/** Ayar ekranı çizildikten sonra: kilitli anahtarların alanları kapalı, üstte açıklama */
function ktApplyLocks(root) {
  const L = S.cfg_locks || [];
  if (!L.length || !root) return;
  const keys = ktLockedKeys();
  const form = root.querySelector('form[data-form=settings]') || root;
  if (!root.querySelector('.kt-locknote')) form.insertAdjacentHTML('afterbegin', fmtVal(html`<div class="mk-box info kt-locknote">${icon('lock', 'sm')}<span><b>Sistem yöneticisi belirledi:</b> ${L.map((g) => g.name + (g.by ? ` (${g.by})` : '')).join(', ')}. Bu ayarlar burada değiştirilemez.</span></div>`));
  root.querySelectorAll('input[name], select[name], textarea[name]').forEach((el) => {
    if (!keys.has(el.name)) return;
    el.disabled = true;
    const lab = el.closest('label, .field');
    if (lab) { lab.classList.add('kt-locked'); lab.title = 'Sistem yöneticisi belirledi'; }
  });
  // Kendi kartı olan gruplar
  const CARD = { anasayfa: '#ulCard', adlar: '#lbCard', kodlar: '#codesBox', resmi: '#rsSetCard', bildirim: '#mdCard' };
  L.forEach((g) => { const sel = CARD[g.key]; if (!sel) return; root.querySelectorAll(sel).forEach((c) => { c.classList.add('kt-card-locked'); c.setAttribute('inert', ''); if (!c.querySelector('.kt-lockchip')) c.insertAdjacentHTML('afterbegin', fmtVal(html`<div class="kt-lockchip">${icon('lock', 'sm')} Sistem yöneticisi belirledi</div>`)); }); });
}
