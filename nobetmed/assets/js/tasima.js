/* dupcii — birim değiştirme (4.63.0): Hesabım › Birim değiştir, birim bekleyen hesap ekranı, yönetici geçiş istekleri, sistem paneli */
'use strict';

const MV = { st: null, found: null };
const MV_CARRY = 'Adınız, e-postanız, şifreniz, Google bağınız, fotoğrafınız, telefonunuz, bildirim ve görünüm tercihleriniz, aboneliğiniz';
const MV_STAY = 'Eski birimdeki nöbet geçmişiniz, istekleriniz, değişimleriniz ve mesajlarınız eski biriminizde kalır; yeni hesabınızdan görünmez';

NM_EXT.profileTabs.push({
  key: 'birim', label: 'Birim değiştir', icon: 'building', descr: 'Başka birime ya da hastaneye geçiş',
  visible: () => !!(S.tenant && S.tenant.multi) && !(S.me && S.me.sa_virtual),
  html: () => html`<div id="mvBox" class="stack"><div class="card card-pad"><div class="skel" style="height:14px;width:50%"></div></div></div>`,
  mount: () => mvDraw(),
});
Object.assign(NM_EXT.audit, { 'move.request': 'Birim geçiş isteği gönderdi', 'move.cancel': 'Birim geçiş isteğini geri aldı', 'move.reject': 'Birim geçiş isteğini reddetti',
  'move.in': 'Başka birimden geçti', 'move.out': 'Birimden ayrıldı (başka birime geçti)', 'move.release': 'Kişiyi birimden çıkardı', 'move.restore': 'Kişiyi birime geri aldı' });

/** Kişinin istek kartı (Hesabım ve bekleme ekranı ortak) */
function mvCardHtml(st) {
  const p = st.pending;
  if (p) {
    return html`<div class="card card-pad stack" id="mvPend"><div><h3 class="ph">${icon('clock', 'sm')} Geçiş isteğiniz bekliyor</h3>
      <p class="small"><b>${p.to}</b> birimine ${fmtDateTime(p.created_at)} tarihinde istek gönderdiniz. O birimin yöneticisi onaylayınca hesabınız oraya taşınır.</p>
      <p class="small muted">${st.waiting ? 'Onaylanınca aynı e-posta ve şifreyle giriş yapıp yeni biriminizi kullanırsınız.' : 'Onaylanana kadar şimdiki biriminizi her zamanki gibi kullanırsınız; boşta kalmazsınız. Onaylanınca bu birimdeki oturumunuz kapanır, aynı e-posta ve şifreyle yeniden giriş yaparsınız.'}</p>
      <p class="tiny faint">${fmtDate(p.expires)} tarihine kadar yanıtlanmazsa istek düşer; yeniden gönderebilirsiniz.</p></div>
      <div class="row wrap" style="gap:8px"><button class="btn" data-act="mv-cancel">${icon('x', 'sm')}<span>İsteği geri al</span></button><button class="btn ghost" data-act="mv-refresh">${icon('rotR', 'sm')}<span>Durumu yenile</span></button></div></div>`;
  }
  const f = MV.found;
  return html`<div class="card card-pad stack" id="mvForm">
    ${st.last ? html`<div class="mk-box ${st.last.status === 'rejected' ? 'err' : 'warn'}">${icon('info', 'sm')}<span>${st.last.to} birimine isteğiniz ${st.last.status === 'rejected' ? 'reddedildi' : 'yanıtlanmadığı için düştü'}${st.last.reason ? ': ' + st.last.reason : '.'}</span></div>` : ''}
    <div><h3 class="ph">${icon('building', 'sm')} Yeni biriminiz</h3>
      <p class="small muted">Yeni biriminizin yöneticisinden <b>davet bağlantısını</b> (QR kodun bağlantısı da olur) ya da <b>birim kodunu</b> isteyip buraya yapıştırın. İstek o birimin yöneticisine gider; onaylayınca hesabınız taşınır.</p></div>
    ${st.last_admin ? html`<div class="mk-box warn">${icon('shield', 'sm')}<span>Bu birimin tek yöneticisisiniz. Geçebilmek için önce Kullanıcılar sayfasından başka birini yönetici yapın.</span></div>` : ''}
    <form class="stack" data-form="mv-check">
      <div class="field"><label>Davet bağlantısı ya da birim kodu</label><input class="input" name="code" autocomplete="off" placeholder="https://…?davet=… ya da 8 harfli kod" required value="${f ? f.code : ''}"></div>
      <div class="form-error hidden" data-err></div>
      ${f ? '' : html`<button class="btn primary" type="submit">${icon('search', 'sm')}<span>Birimi bul</span></button>`}
    </form>
    ${f ? html`<div class="mv-found stack" id="mvFound">
      <div class="mv-to"><span class="mv-to-ic">${icon('building')}</span><div class="grow"><b>${f.unit}</b><div class="small muted">${f.hospital}${f.same_hospital ? ' · aynı hastane' : ' · başka hastane'}</div></div>${f.invite ? html`<span class="badge success">Davetli</span>` : ''}</div>
      <ul class="mv-list small"><li><b>Taşınanlar:</b> ${MV_CARRY}.</li><li><b>Taşınmayanlar:</b> ${MV_STAY}.</li><li>Parmak izi / yüz tanıma girişini ve telefon bildirimlerini yeni birimde yeniden açarsınız.</li></ul>
      <div class="row wrap" style="gap:8px"><button class="btn primary" data-act="mv-send">${icon('send', 'sm')}<span>Geçiş isteği gönder</span></button><button class="btn ghost" data-act="mv-reset">Başka kod gir</button></div></div>` : ''}
  </div>`;
}

async function mvLoad() {
  MV.st = await api('move.state');
  return MV.st;
}
async function mvDraw() {
  const box = $('#mvBox'); if (!box) return;
  let st;
  try { st = await mvLoad(); } catch (e) { setHTML(box, html`<div class="card card-pad small">${e.message}</div>`); return; }
  setHTML(box, html`<div class="card card-pad"><div class="small muted">Şu anki biriminiz</div><div><b>${st.unit}</b></div></div>${mvCardHtml(st)}
    <p class="tiny faint">Hastaneler arası geçiş de aynı yoldan yapılır. Biriminizden ayrılıyor ama yeni biriminiz belli değilse hesabınızı silmeyin: yöneticiniz sizi “birimden çıkarır”, hesabınız korunur ve sonradan geçebilirsiniz.</p>`);
}
function mvRedraw() { if (S.waiting && !S.me) return renderWaiting(); return mvDraw(); }

FORMS['mv-check'] = (f) => submitForm(f, async (d) => {
  const r = await api('move.check', { code: d.code });
  MV.found = { ...r, code: d.code.trim() };
  if (S.waiting && !S.me) { S.waiting = MV.st || S.waiting; return renderWaiting(); }
  mvDraw();
});
ACT['mv-reset'] = () => { MV.found = null; mvRedraw(); };
ACT['mv-refresh'] = async () => { if (S.waiting && !S.me) return start(); MV.found = null; mvDraw(); };
ACT['mv-send'] = async (el) => {
  const f = MV.found; if (!f) return;
  if (!(await confirmDialog({ title: `${f.unit} birimine geçiş isteği gönderilsin mi?`, text: `İstek ${f.unit} yöneticisine gider. Onaylanınca hesabınız oraya taşınır; ${MV_STAY.charAt(0).toLowerCase() + MV_STAY.slice(1)}.`, ok: 'İsteği gönder' }))) return;
  await busy(el, async () => {
    try { const st = await api('move.request', { code: f.code }); MV.found = null; MV.st = st; if (S.waiting) S.waiting = st; toast('İsteğiniz gönderildi'); mvRedraw(); } catch (e) { toast(e.message, 'err'); }
  });
};
ACT['mv-cancel'] = async () => {
  if (!(await confirmDialog({ title: 'Geçiş isteği geri alınsın mı?', text: 'Yeni birimin yöneticisi isteği artık görmez.', ok: 'Geri al', danger: true }))) return;
  try { const st = await api('move.cancel'); MV.st = st; if (S.waiting) S.waiting = st; toast('İstek geri alındı'); mvRedraw(); } catch (e) { toast(e.message, 'err'); }
};

/* ---------------- Birim bekleyen hesap: sade ekran ---------------- */
function renderWaiting() {
  const st = S.waiting;
  document.title = 'dupcii · Birim bekleniyor';
  const sub = st.sub;
  setHTML(APP(), html`<div class="mv-wait">
    <header class="mv-wait-top"><div class="row" style="gap:10px">${brandLogo()}</div><span class="grow"></span><button class="btn sm" data-act="logout">${icon('logout', 'sm')}<span>Çıkış</span></button></header>
    <main class="mv-wait-main stack">
      <div class="card card-pad stack"><div class="row" style="gap:12px;align-items:flex-start"><span class="mv-wait-ic">${icon('building', 'lg')}</span>
        <div class="grow"><h1 class="mv-wait-h">Merhaba ${st.name.split(' ')[0]}, hesabınız bir birim bekliyor</h1>
        <p class="small">${st.unit} biriminden ${fmtDate(st.since)} tarihinde çıkarıldınız. <b>Hesabınız silinmedi.</b> Yeni biriminizin kodunu girin; yöneticisi onaylayınca oraya geçersiniz.</p>
        <p class="small muted">Bu süre içinde birim içeriği (nöbetler, duyurular, mesajlar) görünmez. ${fmtDate(st.delete_at)} tarihine kadar bir birime geçmezseniz hesabınız silinir.</p></div></div>
        ${sub ? html`<div class="small">Aboneliğiniz: <b>${sub.txt}</b>${sub.ends ? html` · bitiş ${fmtDate(sub.ends)}` : ''} <span class="tiny faint">— yeni biriminize geçince sizinle taşınır.</span></div>` : ''}
      </div>
      ${mvCardHtml(st)}
      <details class="card card-pad mv-det"><summary><b>${icon('lock', 'sm')} Şifremi değiştir</b></summary>
        <form class="stack" data-form="mv-pw" style="margin-top:10px">
          ${st.has_password ? html`<div class="field"><label>Mevcut şifre</label>${pwField('current', '', 'current-password')}</div>` : ''}
          <div class="field"><label>Yeni şifre</label>${pwField('password', 'En az 8 karakter', 'new-password')}</div>
          <div class="field"><label>Yeni şifre (tekrar)</label>${pwField('password2', '', 'new-password')}</div>
          <div class="form-error hidden" data-err></div><button class="btn primary" type="submit">Şifreyi kaydet</button></form></details>
      <details class="card card-pad mv-det"><summary><b>${icon('shield', 'sm')} Verilerim ve hesabımı silme</b></summary>
        <div class="stack" style="margin-top:10px">
          <p class="small muted">Eski biriminizdeki kişisel verilerinizin kopyasını indirebilirsiniz (KVKK md. 11).</p>
          <div><a class="btn" href="api.php?action=me.export" download>${icon('download', 'sm')}<span>Verilerimi indir</span></a></div>
          <p class="small muted">Artık bir birime geçmeyecekseniz hesabınızı şimdi silebilirsiniz. Nöbet listelerindeki adınız eski biriminizin resmî kaydı olduğu için listelerden çıkarılmaz.</p>
          <div><button class="btn danger" data-act="mv-del">${icon('trash', 'sm')}<span>Hesabımı sil</span></button></div></div></details>
    </main></div>`);
}
FORMS['mv-pw'] = (f) => submitForm(f, async (d) => {
  checkNewPassword(d);
  await api('move.password', { current: d.current || '', password: d.password });
  f.reset(); S.waiting.has_password = true;
  toast('Şifreniz değiştirildi');
});
ACT['mv-del'] = async () => {
  const st = S.waiting || {};
  const pw = st.has_password ? await mvPwPrompt() : ((await confirmDialog({ title: 'Hesabınız silinsin mi?', text: 'Bu işlem geri alınamaz.', ok: 'Sil', danger: true })) ? '' : null);
  if (pw === null) return;
  try { const r = await api('move.delete', { password: pw }); if (r.csrf) S.csrf = r.csrf; S.waiting = null; S.me = null; toast('Hesabınız silindi'); renderAuth('login'); } catch (e) { toast(e.message, 'err'); }
};
function mvPwPrompt() {
  return new Promise((resolve) => {
    let done = false;
    const m = openModal({ title: 'Hesabınız silinsin mi?', size: 'narrow',
      body: html`<form class="stack" data-mvdel><p class="small muted">Hesabınız ve kişisel verileriniz silinir. Bu işlem geri alınamaz. Onaylamak için şifrenizi yazın.</p><div class="field"><label>Şifre</label>${pwField('pw', '', 'current-password')}</div></form>`,
      foot: html`<button class="btn" data-act="close-modal">Vazgeç</button><button class="btn solid-danger" data-ok>Hesabımı sil</button>`,
      onClose: () => { if (!done) resolve(null); } });
    const fin = () => { done = true; const v = m.el.querySelector('[name=pw]').value; m.close(); resolve(v); };
    m.el.querySelector('[data-ok]').addEventListener('click', fin);
    m.el.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); fin(); });
  });
}

/* ---------------- Yönetici: gelen istekler, birim kodu, birimden çıkar ---------------- */
async function mvIncomingMount() {
  const box = $('#mvIn'); if (!box || !S.move_code) return;
  let items = [];
  try { items = (await api('move.incoming')).items; } catch (e) { return; }
  if (!$('#mvIn')) return;
  MV.inc = items;
  setHTML(box, html`${items.length ? html`<div class="card mv-inc"><div class="card-head"><div><h3>${icon('building', 'sm')} Başka birimden geçmek isteyenler</h3><div class="tiny faint">Onaylarsanız hesap biriminize taşınır (şifresi, fotoğrafı, tercihleri ve aboneliğiyle); eski birimindeki geçmişi orada kalır.</div></div></div>
      <div class="list">${items.map((r) => html`<div class="list-row mv-inc-r" data-mvid="${r.id}"><span class="us-av">${avatar(r.name)}</span>
        <div class="grow" style="min-width:0"><div class="lr-t">${r.name}${r.invite ? html` <span class="badge success">Davetli</span>` : ''}</div>
          <div class="lr-s">${r.email}${r.title ? ' · ' + r.title : ''}</div><div class="tiny faint">${r.from} → biriminiz · ${fmtDateTime(r.created_at)}</div></div>
        <div class="row" style="gap:6px"><button class="btn sm primary" data-act="mv-ok" data-id="${r.id}">${icon('check', 'sm')}Onayla</button><button class="btn sm" data-act="mv-no" data-id="${r.id}">Reddet</button></div></div>`)}</div></div>` : ''}
    <div class="mv-code tiny faint">${icon('building', 'sm')} Birim kodunuz: <b class="mono">${S.move_code}</b> <button class="btn sm ghost" data-act="mv-code-copy">Kopyala</button> · Başka birimden geçecek kişi bunu Hesabım › Birim değiştir’e yazar.</div>`);
}
ACT['mv-code-copy'] = async () => toast((await copyText(S.move_code)) ? 'Birim kodu kopyalandı' : 'Kopyalanamadı');
ACT['mv-ok'] = (el) => {
  const r = (MV.inc || []).find((x) => x.id === +el.dataset.id); if (!r) return;
  const m = openModal({ title: `${r.name} biriminize katılsın mı?`, size: 'narrow',
    body: html`<form class="stack" id="mvOkF" data-form="mv-ok">
      <p class="small muted">${r.from} biriminden geliyor. Hesap e-postası, şifresi ve tercihleriyle taşınır; eski birimindeki nöbet geçmişi orada kalır.</p>
      <div class="grid2"><div class="field"><label>Unvan</label><select class="select" name="title_id">${options(S.titles, r.title_id, '—')}</select></div>
        <div class="field"><label>Birim (servis)</label><select class="select" name="unit_id">${options(S.units, null, '—')}</select></div></div>
      <div class="field"><label>Yetki</label><select class="select" name="role">${['member', 'editor', 'admin'].map((k) => html`<option value="${k}">${ROLE_LABEL[k]}</option>`)}</select></div>
      <div class="form-error hidden" data-err></div></form>`,
    foot: html`<button class="btn" data-act="close-modal">Vazgeç</button><button class="btn primary" type="submit" form="mvOkF">Onayla ve taşı</button>` });
  m.el.querySelector('form')._r = r; m.el.querySelector('form')._m = m;
};
FORMS['mv-ok'] = (f) => submitForm(f, async (d) => {
  const r = await api('move.decide', { id: f._r.id, ok: true, title_id: d.title_id ? +d.title_id : null, unit_id: d.unit_id ? +d.unit_id : null, role: d.role });
  f._m.close();
  toast(`${r.name} biriminize katıldı`);
  afterUserChange();
});
ACT['mv-no'] = async (el) => {
  const r = (MV.inc || []).find((x) => x.id === +el.dataset.id); if (!r) return;
  const reason = await promptDialog({ title: `${r.name} isteği reddedilsin mi?`, label: 'Gerekçe (isteğe bağlı, kişiye gider)', ok: 'Reddet', danger: true });
  if (reason === null) return;
  try { await api('move.decide', { id: r.id, ok: false, reason }); toast('İstek reddedildi'); afterUserChange(); } catch (e) { toast(e.message, 'err'); }
};
async function mvRelease(u) {
  const ok = await confirmDialog({ title: `${u.name} birimden çıkarılsın mı?`, text: 'Hesabı silinmez: kişi giriş yapınca yalnız “birim bekleniyor” ekranını görür ve yeni biriminin kodunu girerek oraya geçer. Birim içeriğini artık göremez; açık değişim / devir teklifleri ve ilanları kapanır. Geçmiş nöbetleri ve kayıtları biriminizde kalır. ' + (S.mail_ready ? 'Kişiye e-postayla bilgi gider. ' : '') + '180 gün içinde bir birime geçmezse hesabı silinir.', ok: 'Birimden çıkar', danger: true });
  if (!ok) return;
  try { await api('move.release', { id: u.id }); toast('Kişi birimden çıkarıldı; hesabı korunuyor'); afterUserChange(); } catch (e) { toast(e.message, 'err'); }
}
async function mvRestore(u) {
  try { await api('move.restore', { id: u.id }); toast('Kişi birime geri alındı'); afterUserChange(); } catch (e) { toast(e.message, 'err'); }
}

/* ---------------- Sistem yöneticisi: birim geçişleri ---------------- */
const MV_ST = { pending: ['Bekliyor', 'warn'], done: ['Taşındı', 'success'], rejected: ['Reddedildi', 'danger'], cancelled: ['Geri alındı', ''], expired: ['Süresi doldu', ''], failed: ['Yapılamadı', 'danger'] };
async function mvSaRender(box) {
  let d;
  try { d = await api('sa.move.list'); } catch (e) { if (e.status === 401) { S.sa = null; return start(); } setHTML(box, html`<div class="card card-pad small">${e.message}</div>`); return; }
  MV.saUnits = d.units;
  setHTML(box, html`<div class="stack">
    <div class="card card-pad stack"><div><h3 class="ph">${icon('building', 'sm')} Kişiyi başka birime taşı</h3>
      <p class="small muted">Kişinin hesabı (şifresi, fotoğrafı, tercihleri, aboneliği) hedef birime taşınır; eski birimde “ayrıldı” olarak arşivlenir. Hedef birimin onayı beklenmez. Kişi kendi isteğiyle de geçebilir: Hesabım › Birim değiştir.</p></div>
      <form class="stack" data-form="mv-sa"><div class="grid2"><div class="field"><label>Kişinin e-postası</label><input class="input" type="email" name="email" required autocomplete="off"></div>
        <div class="field"><label>Hedef birim</label><select class="select" name="to" required><option value="">Seçin</option>${d.units.map((u) => html`<option value="${u.key}">${u.name}</option>`)}</select></div></div>
        <div class="form-error hidden" data-err></div><div><button class="btn primary" type="submit">${icon('send', 'sm')}<span>Taşı</span></button></div></form></div>
    <div class="card"><div class="card-head"><h3>Son geçişler</h3></div><div class="list">${d.items.length ? d.items.map((r) => html`<div class="list-row"><div class="grow" style="min-width:0">
      <div class="lr-t">${r.name || 'Kişi'} <span class="badge ${(MV_ST[r.status] || ['', ''])[1]}">${(MV_ST[r.status] || [r.status])[0]}</span>${r.via === 'sa' ? html` <span class="badge">Sistem yöneticisi</span>` : ''}</div>
      <div class="lr-s">${r.from} → ${r.to} · ${fmtDateTime(r.created_at)}${r.reason ? ' · ' + r.reason : ''}</div></div></div>`) : html`<div class="list-row small muted">Henüz geçiş yok.</div>`}</div></div></div>`);
}
FORMS['mv-sa'] = (f) => submitForm(f, async (d) => {
  const u = (MV.saUnits || []).find((x) => x.key === d.to);
  if (!(await confirmDialog({ title: 'Kişi taşınsın mı?', text: `${d.email} hesabı ${u ? u.name : 'seçilen birim'} birimine taşınacak. Eski birimdeki geçmişi orada kalır.`, ok: 'Taşı' }))) return;
  const r = await api('sa.move.run', d);
  toast(`${r.name} → ${r.to}`);
  mvSaRender($('#sysBody'));
});
