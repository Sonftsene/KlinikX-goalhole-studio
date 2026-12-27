/**
 * Sistem yöneticisi: birimler arası geçiş ve birim ayarı katmanları (4.62.0). Sunucu: inc/mod_katman.php, inc/katman.php
 *  - Birimin içindeyken üstte şerit: birim seçici, birimin ayarları, sistem paneline dönüş.
 *  - Ortak ayarlar (5.12.0): sistem panelinde birim yöneticisinin ayar ekranının aynısı. Kaydedilen her değişiklik
 *    seçilen kapsamdaki birimlere hemen işlenir; birimin kendi özel ayarı korunur. Gruplar kilitlenebilir.
 *  - Birim yöneticisi: kilitli gruplar ayar ekranında “Sistem yöneticisi belirledi” olarak görünür, alanlar kapalıdır.
 */
const KT = { units: null };

function ktBarHtml() {
  const c = S.sa_cfg || {};
  return html`<div class="banner warn sys-in kt-bar">${icon('shield', 'sm')}
    <span class="grow kt-where">Sistem yöneticisi · <b>${S.settings.org_name}</b>${c.hospital ? html` <span class="faint">· ${c.hospital}</span>` : ''}</span>
    <button class="btn sm" data-act="kt-switch">${icon('building', 'sm')}<span>Birim değiştir</span></button>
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
      ${d.hospitals.map((h) => html`<div class="kt-h" data-q="${trLower(h.name + ' ' + h.units.map((u) => u.name).join(' '))}">
        <div class="list-row kt-hh"><b class="grow">${icon('building', 'sm')} ${h.name}</b></div>
        ${h.units.map((u) => row(u.key, u.name, '', d.cur === u.key, u.off))}</div>`)}
    </div></div></div>`);
  $('#ktQ', m.el).addEventListener('input', (e) => { const q = trLower(e.target.value.trim()); $$('.kt-h', m.el).forEach((x) => { x.style.display = !q || x.dataset.q.includes(q) ? '' : 'none'; }); });
  m.el.addEventListener('click', async (e) => {
    const b = e.target.closest('.kt-u[data-k]'); if (!b || b.disabled) return;
    b.disabled = true;
    try { sysSwitch(); await api('sa.enter', { key: b.dataset.k }); if (typeof pwaClearFileCache === 'function') await pwaClearFileCache(); m.close(); location.hash = '#/'; start(); } catch (err) { toast(err.message, 'err'); b.disabled = false; }
  });
};

/* ---- Ayar ekranı (sistem paneli): ortak ayarlar ve birim sayfası ---- */
const CFG = { st: null, t: 0, res: null };
/** Bölümde görünen ayar grupları (kilitler) */
const CFG_LOCK = { gorunum: ['adlar'], nobet: ['kurallar', 'kodlar', 'resmi'], bildirim: ['bildirim', 'eposta', 'arama'], bant: ['bant'], guvenlik: ['genel', 'gorunurluk'] };
/** Ayarın ekrandaki yeri: ada göre alan ya da kendi kartı */
const CFG_SEL = { swap_max_cont: '#swCont', swap_max_gap: '#swGap', rule_rest: '#swRest', rule_leave_wknd: '#swLw', shift_codes: '#codesBox', ui_labels: '#lbCard',
  plan_tpl: '#rsSetCard', plan_tpl_logo: '#rsSetCard', brand_logo: '#brandCard', brand_logo_dark: '#brandCard', brand_icon: '#brandCard', brand_logo_h: '#brandCard', calls_on: '#callCfg', turn_url: '#callCfg', turn_user: '#callCfg', turn_pass: '#callCfg',
  presence_pages: '#prPages', notif_policy: '#nbPolicy', mail_design: '#mdCard' };
async function cfgDraw(box, base) {
  const sec = SYS.sec; const tpl = SYS.pscope[0] !== 't'; const unit = SYS.tab === 'birim';
  const secs = CFG_SECS.filter(([k]) => (k !== 'yetki' || !unit) && (k !== 'sorun' || SYS.pscope === 'g:0'));
  if (!secs.some(([k]) => k === sec)) SYS.sec = 'gorunum';
  setHTML(box, html`<div class="adm"><nav class="adm-side" aria-label="Ayar bölümleri">${secs.map(([k, ic, l]) => html`<a class="${SYS.sec === k ? 'on' : ''}" href="${base}${k}">${icon(ic, 'sm')}<span>${l}</span></a>`)}</nav>
    <div class="adm-main ${tpl ? 'cfg-tpl' : 'cfg-unit'}"><div id="cfgInfo"></div><div id="cfgOwn"></div><div id="adminBody"></div><div id="cfgLocks"></div></div></div>`);
  const on = $('.adm-side .on', box); if (on) on.parentNode.scrollLeft = on.offsetLeft - 40;
  const body = $('#adminBody'); CFG.st = null;
  AD.tab = SYS.sec === 'yapi' ? 'yapi' : SYS.sec === 'bant' ? 'duyuru' : 'ayarlar';
  if (SYS.sec === 'yetki') return spRender(body);
  if (SYS.sec === 'sorun') { setHTML(body, html`<div id="isSaBox"></div>`); return isSaDraw(); }
  if (SYS.sec === 'yapi') {
    setHTML(body, html`<div class="stack"><div id="cfgLists"></div>${rolesCardHtml()}</div>`);
    drawStructure($('#cfgLists')); rolesLoad();
  } else if (SYS.sec === 'bant') drawBannerTab(body);
  else await drawSettings(body);
  cfgState();
}
/** Ayar ayar durum: “bu birime özel” / “N birimde farklı” rozetleri ve kilitler */
async function cfgState() {
  let d; try { d = CFG.st = await api('sa.cfg.state'); } catch (e) { return; }
  const L = $('#cfgLocks'); if (!L) return;
  const gs = (CFG_LOCK[SYS.sec] || []).map((k) => d.groups.find((g) => g.key === k)).filter(Boolean);
  setHTML(L, gs.length ? html`<details class="card cfg-locks"><summary>${icon('lock', 'sm')}<span class="grow">Birim yöneticisi neyi değiştirebilir?</span><span class="badge ${gs.some((g) => g.locked || (g.inherited && g.inherited.locked)) ? 'warn' : ''}">${(() => { const n = gs.filter((g) => g.locked || (g.inherited && g.inherited.locked)).length; return n ? `${n} kilitli` : 'Hepsini'; })()}</span></summary>
    <div class="list">${gs.map((g) => { const up = g.inherited && g.inherited.locked; const lk = g.locked || up; return html`<label class="list-row"><span class="grow"><span class="lr-t">${g.name}</span><span class="lr-s">${g.desc}${up ? html` · <b>${g.inherited.from} düzeyinde kilitli</b>` : ''}</span></span>
      <span class="switch"><input type="checkbox" data-nodirty data-change="cfg-lock" data-g="${g.key}" ${lk ? '' : raw('checked')} ${up ? raw('disabled') : ''} aria-label="${g.name}: birim yöneticisi değiştirebilir"><span class="track"></span></span></label>`; })}</div></details>` : '');
  cfgMarks(); setTimeout(cfgMarks, 700); // bazı kartlar geç çizilir
}
CHANGE['cfg-lock'] = async (el) => { try { await api('sa.cfg.lock', { grp: el.dataset.g, on: !el.checked }); toast(el.checked ? 'Birim yöneticisi yeniden değiştirebilir' : 'Kilitlendi: birim yöneticisi değiştiremez'); } catch (e) { el.checked = !el.checked; toast(e.message, 'err'); } };
function cfgHost(k) {
  const root = $('#adminBody'); if (!root) return null;
  if (CFG_SEL[k]) { const x = root.querySelector(CFG_SEL[k]); return x ? (x.classList.contains('card') ? x : x.closest('.row, label.switch') || x) : null; }
  const all = root.querySelectorAll(`[name="${k}"]`); if (!all.length) return null;
  const el = all[all.length - 1]; if (el.type === 'radio') return el.closest('.pick, .bn-tones') || el;
  return el.closest('label.switch, .field') || el.closest('.row') || el;
}
function cfgMarks() {
  const d = CFG.st; const root = $('#adminBody'); if (!d || !root) return;
  root.querySelectorAll('.cfg-mark').forEach((x) => x.remove());
  const by = new Map();
  (d.scope === 't' ? d.own || [] : Object.keys(d.diff || {})).forEach((k) => { const h = cfgHost(k); if (!h) return; if (!by.has(h)) by.set(h, []); by.get(h).push(k); });
  by.forEach((keys, h) => {
    const names = d.scope === 't' ? [] : [...new Set(keys.flatMap((k) => d.diff[k]))];
    const m = document.createElement('div'); m.className = 'cfg-mark';
    m.innerHTML = fmtVal(d.scope === 't' ? html`<span class="badge info">Bu birime özel</span><button type="button" class="btn sm ghost" data-act="cfg-reset" data-k="${keys.join(',')}">Ortak ayara dön</button>`
      : html`<span class="badge" title="${names.join(', ')}">${names.length} birimde farklı</span><span class="tiny faint">${names.slice(0, 3).join(', ')}${names.length > 3 ? '…' : ''}</span>`);
    if (h.classList.contains('card')) h.prepend(m); else h.after(m);
  });
  const own = $('#cfgOwn'); if (!own) return;
  if (d.scope === 't' && d.common === false) setHTML(own, html`<p class="small muted">Henüz ortak ayar yapılmadı; bu birim kendi ayarlarını kullanıyor.</p>`);
  else setHTML(own, '');
}
ACT['cfg-reset'] = async (el) => {
  if (!(await confirmDialog({ title: 'Ortak ayara dönülsün mü?', text: 'Bu birimin özel değeri silinir; ortak ayar geçerli olur ve sonraki ortak değişiklikler de bu birime uygulanır.', ok: 'Ortak ayara dön' }))) return;
  if (!(await sysLeaveOk())) return;
  try { await api('sa.cfg.reset', { keys: el.dataset.k.split(',') }); await cfgReload(); toast('Ortak ayar geçerli'); } catch (e) { toast(e.message, 'err'); }
};
/** Açık ayar sayfasını birimin güncel değerleriyle yeniden çiz */
async function cfgReload() { const k = SYS.booted; SYS.booted = null; if (k) await sysUse(k); sysLoad(); }
/** Ortak ayar kaydedildi (her API yanıtında gelebilir): art arda gelen sonuçları birleştir */
function cfgSaved(r) {
  const a = CFG.res || (CFG.res = { units: 0, pending: 0, kept: {} });
  a.units = Math.max(a.units, r.units); a.pending = Math.max(a.pending, r.pending || 0);
  r.kept.forEach((k) => { const o = a.kept[k.key] || (a.kept[k.key] = { ...k, why: [], keys: [] }); o.why = [...new Set([...o.why, ...k.why])]; o.keys = [...new Set([...o.keys, ...k.keys])]; });
  clearTimeout(CFG.t);
  CFG.t = setTimeout(() => {
    CFG.res = null; const kept = Object.values(a.kept); const keys = [...new Set(kept.flatMap((k) => k.keys))];
    toast(`${a.units} birime uygulandı${kept.length ? ` · ${kept.length} birim kendi ayarını korudu` : ''}`);
    const box = $('#cfgInfo');
    if (box) {
      setHTML(box, html`<div class="mk-box ${kept.length ? 'info' : 'ok'} cfg-res">${icon(kept.length ? 'info' : 'checkCircle', 'sm')}<div class="grow"><b>${a.units} birime uygulandı.</b>${a.pending ? html` ${a.pending} birim ilk açılışında alacak.` : ''}
        ${kept.length ? html`<div class="small">Kendi ayarını koruyan: ${kept.map((k, i) => html`${i ? '; ' : ''}<b>${k.name}</b> (${k.why.join(', ')})`)}.</div>` : ''}</div>
        ${keys.length ? html`<button type="button" class="btn sm" data-act="cfg-force" data-k="${keys.join(',')}">Onlara da uygula</button>` : ''}</div>`);
    }
    if ($('#cfgLocks')) cfgState();
  }, 500);
}
ACT['cfg-force'] = async (el) => {
  if (!(await confirmDialog({ title: 'Özel ayarı olan birimlere de uygulansın mı?', text: 'Bu birimlerin kendi değeri silinir, ortak değer yazılır.', ok: 'Hepsine uygula' }))) return;
  busy(el, async () => { try { await api('sa.cfg.force', { keys: el.dataset.k.split(',') }); } catch (e) { toast(e.message, 'err'); } });
};

/* ---- Bir birimin ayarlarını diğer birimlere uygula (5.16.0) ---- */
const CP_GROUPS = [['kurallar', 'Nöbet kuralları', 'Üst üste saat, dinlenme, boş gün, ay sonu bölme'], ['kodlar', 'Vardiya kodları', '8, 16, 24, Yİ gibi kodlar ve saatleri'], ['bildirim', 'Bildirimler', 'Hatırlatma, sabah özeti, hangi olayda haber gideceği'],
  ['genel', 'Genel', 'Üyelik biçimi, otomatik duyuru, misafir bağlantısı'], ['adlar', 'Sayfa ve menü adları', 'Verdiğiniz özel adlar'], ['gorunurluk', 'Çevrimiçi görünürlük', ''], ['moduller', 'Modüller (açık / kapalı)', 'Yemek, kura, damar atlası gibi bölümler']];
ACT['cfg-copy'] = async (el) => {
  if (!(await sysLeaveOk())) return;
  const all = SYS.data.hospitals.flatMap((h) => h.tenants.map((t) => ({ ...t, h: h.name })));
  const from = +el.dataset.from || (all.find((t) => t.is_default) || all[0] || {}).id;
  const m = openModal({ title: 'Bir birimin ayarlarını uygula', size: 'wide', body: html`<form class="stack cp-f" id="cpF">
      <div class="grid2"><div class="field"><label for="cpFrom">Hangi birimin ayarları?</label><select class="select" id="cpFrom">${all.map((t) => html`<option value="${t.id}" ${t.id === from ? raw('selected') : ''}>${t.h} › ${t.name}</option>`)}</select></div>
        <div class="field"><label for="cpTo">Nereye?</label><select class="select" id="cpTo"><option value="g">Tüm hastaneler ve birimler</option>${SYS.data.hospitals.map((h) => html`<option value="h:${h.id}">${h.name}: tüm birimleri</option>`)}<option value="t">Seçeceğim birimler</option></select></div></div>
      <div class="cp-units hidden" id="cpUnits"></div>
      <div><div class="ph-sec">Hangi ayarlar?</div><div class="cp-gs">${CP_GROUPS.map(([k, l, d]) => html`<label class="cp-g"><input type="checkbox" name="g" value="${k}" ${k === 'moduller' ? '' : raw('checked')}><span><b>${l}</b>${d ? html`<em>${d}</em>` : ''}</span></label>`)}</div></div>
      <label class="switch" id="cpForceL"><input type="checkbox" id="cpForce"><span class="track"></span><span class="s-text"><b>Kendi özel ayarı olan birimlerinkini de değiştir</b><span>Kapalıyken o birimlerin özel ayarı korunur.</span></span></label>
      <p class="tiny faint" style="margin:0">Kişiler, nöbet listeleri, E-Tablolar ve NöbetMatik bağlantıları, birim adı, logo ve e-posta sunucusu kopyalanmaz. Ana sayfa düzeni zaten bütün birimlerde ortaktır.</p>
      <div id="cpRes"></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn" id="cpDry">Ne değişecek?</button><button class="btn primary" id="cpGo" disabled>Uygula</button>` });
  const $m = (s) => $(s, m.el);
  const units = () => { const t = $m('#cpTo').value === 't'; $m('#cpUnits').classList.toggle('hidden', !t); $m('#cpForceL').classList.toggle('hidden', t);
    if (t) setHTML($m('#cpUnits'), html`<div class="ph-sec">Birimler</div>${all.filter((x) => x.id !== +$m('#cpFrom').value).map((x) => html`<label class="cp-g"><input type="checkbox" name="u" value="${x.id}"><span><b>${x.name}</b><em>${x.h}</em></span></label>`)}`); };
  const body = () => { const to = $m('#cpTo').value; return { from: +$m('#cpFrom').value, to: to[0], hid: to[0] === 'h' ? +to.slice(2) : 0, units: $$('[name=u]:checked', m.el).map((x) => +x.value), groups: $$('[name=g]:checked', m.el).map((x) => x.value), force: $m('#cpForce').checked && to !== 't' }; };
  const call = async (dry) => { const b = body(); await sysUse(b.to === 'h' ? 'zzsh' + b.hid : 'zzsg'); return api('sa.cfg.copy', { ...b, dry }); };
  $m('#cpF').addEventListener('change', (e) => { if (['cpFrom', 'cpTo'].includes(e.target.id)) units(); $m('#cpGo').disabled = true; setHTML($m('#cpRes'), ''); });
  $m('#cpDry').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    try {
      const r = await call(true); const w = r.units.filter((u) => u.write.length || u.new), k = r.units.filter((u) => u.keep.length);
      setHTML($m('#cpRes'), html`<div class="mk-box ${w.length ? 'info' : 'ok'}" style="display:block"><b>${w.length ? `${w.length} birim değişecek` : 'Değişecek bir şey yok; ayarlar zaten aynı.'}</b>
        ${w.map((u) => html`<div class="small">• <b>${u.name}</b>: ${u.new ? 'ilk açılışında alacak' : u.write.join(', ')}</div>`)}
        ${k.length ? html`<div class="small" style="margin-top:8px"><b>Özel ayarı korunacak:</b> ${k.map((u) => `${u.name} (${u.keep.join(', ')})`).join('; ')}</div>` : ''}</div>`);
      $m('#cpGo').disabled = false; $m('#cpRes').scrollIntoView({ block: 'nearest' });
    } catch (err) { toast(err.message, 'err'); }
  }));
  $m('#cpGo').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    try { const r = await call(false); m.close(); SYS.booted = null; await sysOverview(true); sysLoad(); toast(r.fail.length ? `${r.n} birime uygulandı · yazılamayan: ${r.fail.join(', ')}` : `${r.n} birime uygulandı`, r.fail.length ? 'err' : undefined); } catch (err) { toast(err.message, 'err'); }
  }));
};
ACT['cfg-copy-undo'] = async (el) => {
  if (!(await confirmDialog({ title: 'Son kopyalama geri alınsın mı?', text: 'Birimlerin kopyalamadan önceki ayarları geri gelir. Sonradan bu ayarlarda yaptığınız değişiklikler de silinir.', ok: 'Geri al' }))) return;
  busy(el, async () => { try { await api('sa.cfg.copy.undo'); SYS.booted = null; await sysOverview(true); sysLoad(); toast('Önceki ayarlar geri geldi'); } catch (e) { toast(e.message, 'err'); } });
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
  const CARD = { adlar: '#lbCard', kodlar: '#codesBox', resmi: '#rsSetCard', marka: '#brandCard', arama: '#callCfg' };
  if (keys.has('swap_max_cont')) root.querySelectorAll('#swCont, #swGap, #swRest, #swLw').forEach((el) => { el.disabled = true; });
  L.forEach((g) => { const sel = CARD[g.key]; if (!sel) return; root.querySelectorAll(sel).forEach((c) => { c.classList.add('kt-card-locked'); c.setAttribute('inert', ''); if (!c.querySelector('.kt-lockchip')) c.insertAdjacentHTML('afterbegin', fmtVal(html`<div class="kt-lockchip">${icon('lock', 'sm')} Sistem yöneticisi belirledi</div>`)); }); });
}
