/* dupcii — NöbetMatik PRO ile hesapla geçiş (5.11.0). Sunucu: inc/mod_nmgecis.php
   #/nmgecis/git  karşıya geç · /gir  karşıdan geldi · /izin  NöbetMatik bu oturumu soruyor · /hata/<neden> */
'use strict';

const NMG_START = 'api.php?action=gecis&op=basla';
/** Telefona yüklü uygulama (iPhone'da Safari ile oturumu ortak değil) */
const nmgApp = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function nmgIsRoute() { return /^#\/nmgecis\/(gir|izin|hata)(\/|$)/.test(location.hash); }
const NMG_ERR = {
  kapali: 'NöbetMatik geçişi şu an kapalı.', yetki: 'NöbetMatik’teki hesabınız bu geçişi kullanamıyor.', vazgecti: 'Geçişten vazgeçtiniz.',
  sure: 'Geçişin süresi doldu. Yeniden deneyin.', kod: 'NöbetMatik geçişi onaylamadı ya da yanıt vermedi. Yeniden deneyin.', gecersiz: 'Geçiş bağlantısı eksik. NöbetMatik’ten yeniden deneyin.', genel: 'Geçiş tamamlanamadı. Yeniden deneyin.',
};
function nmgBox(inner) { setHTML(APP(), authLayout(html`<div class="auth-brand">${brandLogo()}</div><div data-nmg>${inner}</div>`)); }
const nmgHome = (hash = '#/') => { history.replaceState(null, '', location.pathname + location.search + hash); };
const nmgUnit = (u) => (u ? [u.hospital, u.name].filter(Boolean).join(' · ') : '');

/** main.js start(): açılıştan önce; true dönerse ekranı bu sayfa çizdi */
async function nmgBoot() {
  if (!nmgIsRoute()) return false;
  const [, , part, why] = location.hash.split('/');
  if (part === 'hata') {
    nmgBox(html`<h1>Geçiş yapılamadı</h1><p class="sub">${NMG_ERR[why] || NMG_ERR.genel}</p>
      <a class="btn primary block" href="${NMG_START}">Yeniden dene</a><p class="small" style="margin-top:14px;text-align:center"><a href="#" data-act="nmg-home">${S.me ? 'dupcii’ye dön' : 'dupcii girişine dön'}</a></p>`);
    return true;
  }
  if (part === 'izin') return nmgIzin();
  return nmgGir();
}
ACT['nmg-home'] = () => { nmgHome(); start(); };

const nmgFail = (e) => { nmgBox(html`<h1>Geçiş yapılamadı</h1><p class="sub">${e.message}</p><button class="btn block" data-act="nmg-home">dupcii’ye dön</button>`); return true; };

/* ---------- NöbetMatik'ten geldi ---------- */
async function nmgGir(ok) {
  let r; try { r = await api('nmg.in', { ok: !!ok }); } catch (e) { return nmgFail(e); }
  if (r.totp) { nmgHome(); renderTotp(); return true; }
  if (r.state === 'in') return nmgDone(r);
  if (r.state === 'restart') { location.replace(NMG_START); return true; }
  if (r.state === 'pending') { nmgHome(); renderAuth('pending'); return true; }
  if (r.state === 'ask') {
    nmgBox(html`<h1>${r.name} olarak devam edin</h1><p class="sub">${r.unit} biriminde açılacak.${r.other ? ' Bu tarayıcıda açık olan diğer dupcii hesabından çıkılır.' : ''}</p>
      <button class="btn primary block" data-act="nmg-ok">Devam et</button><p class="small" style="margin-top:14px;text-align:center"><a href="#" data-act="nmg-home">Bu ben değilim, vazgeç</a></p>`);
    return true;
  }
  const p = r.peer;
  const who = html`<div class="mk-box info">${icon('link', 'sm')}<span>NöbetMatik: <b>${p.name}</b>${p.email ? html`<br>${p.email}` : ''}${p.unit ? html`<br>${nmgUnit(p.unit)}` : ''}</span></div>`;
  if (r.blocked) { nmgBox(html`<h1>Hesabınızı bağlayın</h1><p class="sub">Şu an sistem yöneticisi ya da rol önizlemesi açık. Kendi hesabınızla girip yeniden deneyin.</p><button class="btn block" data-act="nmg-home">dupcii’ye dön</button>`); return true; }
  if (r.me) {
    nmgBox(html`<h1>Hesaplarınızı bağlayın</h1><p class="sub">Bir kez onaylayın; bundan sonra iki uygulama arasında şifre girmeden geçersiniz.</p>
      <div class="stack">${who}<div class="mk-box">${icon('user', 'sm')}<span>dupcii: <b>${r.me.name}</b><br>${r.me.email}<br>${r.me.unit}</span></div>
      <p class="tiny faint" style="margin:0">Geçişte ad, e-posta, unvan ve birim bilginiz iki uygulama arasında paylaşılır. Şifreniz ve yetkileriniz paylaşılmaz. Bağı Hesabım › Güvenlik’ten kaldırabilirsiniz.</p>
      <div class="form-error hidden" data-err></div><button class="btn primary block" data-act="nmg-link">İkisi de benim, bağla</button></div>
      <p class="small" style="margin-top:14px;text-align:center"><a href="#" data-act="nmg-home">Vazgeç</a></p>`);
    return true;
  }
  const f = r.fast;
  nmgBox(html`<h1>dupcii’ye hoş geldiniz</h1><p class="sub">NöbetMatik hesabınız henüz bir dupcii hesabına bağlı değil.</p>
    <div class="stack">${who}<div class="form-error hidden" data-err></div>
      ${f ? html`<div class="stack" data-nmg-fast data-proof="${f.proof ? 1 : ''}"><p class="small" style="margin:0">${f.kind === 'link' ? html`Bu e-postayla <b>${f.unit}</b> biriminde bir dupcii hesabınız var.` : html`<b>${f.unit}</b> biriminin sorumlusu olarak hesabınız aynı bilgilerle açılır.`}</p>
        <button class="btn primary block" data-act="nmg-fast">${f.kind === 'link' ? 'Hesabımı bağla ve devam et' : 'Hesabımı aç ve devam et'}</button>
        ${f.kind === 'lead' && S.legal && S.legal.on ? html`<p class="tiny faint" style="margin:0">Devam ederek <a href="yasal.php?s=kvkk" target="_blank" rel="noopener">aydınlatma metnini</a> okuduğunuzu ve <a href="yasal.php?s=kosullar" target="_blank" rel="noopener">kullanım koşullarını</a> kabul ettiğinizi belirtirsiniz.</p>` : ''}</div>` : ''}
      <button class="btn ${f ? '' : 'primary'} block" data-act="nmg-login">dupcii hesabım var, giriş yapıp bağla</button>
      ${r.join ? html`<button class="btn block" data-act="nmg-join">${icon('users', 'sm')}<span>Hesabım yok, üyelik isteği gönder</span></button>
        <p class="tiny faint" style="margin:0"><b>${nmgUnit(r.unit)}</b> birimine ad, e-posta ve unvanınızla istek gider; yönetici onaylayınca girersiniz.${S.legal && S.legal.on ? html` Göndererek <a href="yasal.php?s=kvkk" target="_blank" rel="noopener">aydınlatma metnini</a> okuduğunuzu ve <a href="yasal.php?s=kosullar" target="_blank" rel="noopener">kullanım koşullarını</a> kabul ettiğinizi belirtirsiniz.` : ''}</p>`
    : r.unit ? html`<p class="small muted" style="margin:0"><b>${nmgUnit(r.unit)}</b> birimine katılmak için birim yöneticinizden davet isteyin.</p>`
      : html`<div class="mk-box warn">${icon('building', 'sm')}<span>${p.unit ? html`<b>${nmgUnit(p.unit)}</b> dupcii’de henüz bir birimle eşlenmemiş.` : 'NöbetMatik’te seçili bir servisiniz yok.'} Biriminiz dupcii kullanıyorsa yöneticinizden davet bağlantısı isteyin.</span></div>
        ${r.apply ? html`<a class="btn block" href="#/basvuru" data-act="ap-open">Birimimi dupcii’de açmak istiyorum</a>` : ''}`}</div>
    <p class="small" style="margin-top:14px;text-align:center"><a href="#" data-act="nmg-home">Vazgeç</a></p>`);
  return true;
}
function nmgDone(r) {
  nmgHome(r.to === 'liste' ? '#/nobet' : '#/');
  start().then(() => { if (r.note) toast(r.note); if (r.map) nmgMap(r.map); });
  return true;
}
const nmgErr = (e) => { const b = $('[data-nmg] [data-err]'); if (b) { b.textContent = e.message; b.classList.remove('hidden'); } else toast(e.message, 'err'); };
ACT['nmg-ok'] = (el) => busy(el, () => nmgGir(true));
ACT['nmg-link'] = (el) => busy(el, async () => { try { const r = await api('nmg.link'); toast('Hesaplarınız bağlandı'); nmgDone(r); } catch (e) { nmgErr(e); } });
/** Aynı e-posta: tek tık; e-posta kanıtlı değilse kutuya gelen kodla */
ACT['nmg-fast'] = (el) => busy(el, async () => {
  const b = el.closest('[data-nmg-fast]');
  try {
    if (b.dataset.proof) { const r = await api('nmg.fast'); if (r.totp) { nmgHome(); renderTotp(); } else nmgDone(r); return; }
    await api('nmg.mail');
    setHTML(b, html`<form class="stack" data-form="nmg-fast"><div class="field"><label for="nmgKod">E-postanıza gelen 6 haneli kod</label><input class="input" id="nmgKod" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></div><div class="form-error hidden" data-err></div><button class="btn primary block" type="submit">Doğrula ve devam et</button></form>`);
    $('#nmgKod').focus();
  } catch (e) { nmgErr(e); }
});
FORMS['nmg-fast'] = (f) => submitForm(f, async (d) => { const r = await api('nmg.fast', d); if (r.totp) { nmgHome(); renderTotp(); } else nmgDone(r); });
ACT['nmg-join'] = (el) => busy(el, async () => { try { await api('nmg.join'); nmgHome(); renderAuth('pending'); } catch (e) { nmgErr(e); } });
/** Giriş yapınca start() yeniden çalışır ve adres hâlâ #/nmgecis/… olduğu için kaldığı yerden sürer */
ACT['nmg-login'] = () => renderAuth('login');

/** Yönetici / sorumlu: NöbetMatik servisi = dupcii birimi (bir kez) */
async function nmgMap(m) {
  const m2 = openModal({ title: 'Bu ikisi aynı birim mi?', size: 'narrow', body: html`<div class="stack" data-nmg-map><div class="mk-box info">${icon('link', 'sm')}<span>NöbetMatik: <b>${nmgUnit(m)}</b><br>dupcii: <b>${nmgUnit({ hospital: m.here_hospital, name: m.here })}</b></span></div>
      <p class="small muted" style="margin:0">Evet derseniz bu servisten gelen ve dupcii hesabı olmayan kişiler doğrudan biriminize üyelik isteği gönderebilir. İstekler yine onayınıza düşer.</p></div>`,
  foot: html`<button class="btn" data-nmg-no>Hayır</button><button class="btn primary" data-nmg-yes>Evet, aynı birim</button>` });
  const run = async (ok) => { try { await api('nmg.map', { ok }); m2.close(); if (ok) toast('Birimler eşlendi'); } catch (e) { m2.close(); toast(e.message, 'err'); } };
  $('[data-nmg-yes]', m2.el).addEventListener('click', () => run(true)); $('[data-nmg-no]', m2.el).addEventListener('click', () => run(false));
}

/* ---------- NöbetMatik bu oturumu soruyor ---------- */
const nmgShare = (r) => html`<p class="small muted" style="margin:0"><b>${r.host}</b> adresine şunlar gönderilir: adınız (${r.name}), e-postanız (${r.email}), unvanınız ve biriminiz (${r.unit}). Şifreniz ve yetkileriniz gönderilmez. Bir kez sorulur.</p>`;
async function nmgIzin(d = {}) {
  if (!S.me) { renderAuth('login'); const s = $('.auth-box .sub'); if (s) s.textContent = 'NöbetMatik’e dupcii hesabınızla geçmek için giriş yapın.'; return true; }
  if (S.me.must_change || S.me.tfa_need) return false; // önce zorunlu adım; bitince adres aynı kaldığı için sürer
  let r; try { r = await api('nmg.izin', d); } catch (e) { return nmgFail(e); }
  if (r.url) { nmgHome(); location.replace(r.url); return true; }
  nmgBox(html`<h1>NöbetMatik’e geçin</h1><p class="sub">Hesabınızla şifre girmeden geçeceksiniz.</p><div class="stack">${nmgShare(r)}
    <button class="btn primary block" data-act="nmg-izin">Onayla ve geç</button></div><p class="small" style="margin-top:14px;text-align:center"><a href="#" data-act="nmg-izin-no">Vazgeç</a></p>`);
  return true;
}
ACT['nmg-izin'] = (el) => busy(el, () => nmgIzin({ ok: true }));
ACT['nmg-izin-no'] = () => nmgIzin({ no: true });

/* ---------- Karşıya geç ---------- */
async function nmgGo(to = 'ana') {
  const app = nmgApp();
  try {
    let r = await api('nmg.go', { to, app });
    if (r.ask) {
      const ok = await new Promise((res) => {
        let v = false;
        const m = openModal({ title: 'NöbetMatik’e geç', size: 'narrow', body: html`<div class="stack" data-nmg-ask>${nmgShare(r)}</div>`, foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" data-nmg-yes>Onayla ve geç</button>`, onClose: () => res(v) });
        $('[data-nmg-yes]', m.el).addEventListener('click', () => { v = true; m.close(); });
      });
      if (!ok) return;
      r = await api('nmg.go', { to, app, ok: true });
    }
    location.assign(r.url);
  } catch (e) { toast(e.message, 'err'); }
}
NM_EXT.routes.nmgecis = () => { history.replaceState(null, '', '#/'); route(); nmgGo(); };
ICON_PATHS.nmgo = 'M7 4 3 8l4 4 M3 8h14 M17 12l4 4-4 4 M21 16H7';
/** Telefonda ana sayfada nöbet kartının altında ince satır; Nöbet sayfalarında başlığın yanında küçük düğme (5.16.0) */
function nmgRowHtml() { return S.nmg && modOn('nmgecis') ? html`<button type="button" class="nmg-row mobile-only" data-act="nmg-go">${icon('nmgo', 'sm')}<span class="grow">NöbetMatik’e geç</span>${icon('chevR', 'sm')}</button>` : ''; }
function nmgBtnHtml() { return S.nmg && modOn('nmgecis') ? html`<button type="button" class="btn sm nmg-btn mobile-only" data-act="nmg-go">${icon('nmgo', 'sm')}<span>NöbetMatik</span></button>` : ''; }
NM_EXT.nav.push({ sec: 'ust', mod: 'nmgecis', href: '#/nmgecis/git', icon: 'nmgo', label: 'NöbetMatik’e geç', match: () => false, visible: () => !!S.nmg });

Object.assign(NM_EXT.audit, { 'user.register': 'Üyelik isteği gönderdi' });

/* ---------- Hesabım › Güvenlik ---------- */
function nmgSecHtml() {
  if (!S.nmg) return '';
  setTimeout(nmgSecDraw, 0);
  return html`<div class="card card-pad stack" id="nmgBoxP"><h3 class="ph">${icon('link', 'sm')} NöbetMatik hesabı</h3><div class="tiny faint">Yükleniyor…</div></div>`;
}
async function nmgSecDraw() {
  const box = $('#nmgBoxP'); if (!box) return;
  let r; try { r = await api('nmg.me'); } catch (e) { box.remove(); return; }
  setHTML(box, html`<h3 class="ph">${icon('link', 'sm')} NöbetMatik hesabı <span class="badge ${r.linked ? 'success' : ''}" style="margin-left:auto">${r.linked ? 'Bağlı' : 'Bağlı değil'}</span></h3>
    <p class="small muted" style="margin:0">${r.linked ? html`<b>${r.linked.name}</b> hesabına bağlı (${fmtDate(r.linked.at)}). İki uygulama arasında şifre girmeden geçersiniz.` : 'İlk geçişte hesabınız bir kez bağlanır; sonra iki uygulama arasında şifre girmeden geçersiniz.'}</p>
    <div class="row wrap" style="gap:8px"><button class="btn primary" data-act="nmg-go">${icon('link', 'sm')}<span>NöbetMatik’e geç</span></button>${r.linked ? html`<button class="btn" data-act="nmg-unlink">Bağı kaldır</button>` : ''}</div>`);
}
ACT['nmg-go'] = (el) => nmgGo(el.dataset.to || 'ana');
ACT['nmg-unlink'] = async () => {
  if (!(await confirmDialog({ title: 'NöbetMatik bağı kaldırılsın mı?', text: 'Geçişte yeniden bağlamanız istenir. İki hesabınız da olduğu gibi kalır.', ok: 'Bağı kaldır', danger: true }))) return;
  try { await api('nmg.unlink'); toast('Bağ kaldırıldı'); nmgSecDraw(); } catch (e) { toast(e.message, 'err'); }
};

/* ---------- Sistem yöneticisi › Site ve yedek ---------- */
async function nmgSaDraw(d = {}) {
  const box = $('#nmgSaBox'); if (!box) return;
  let r; try { r = await api('sa.nmg', d); } catch (e) { if (d.do) toast(e.message, 'err'); else box.innerHTML = ''; return; }
  setHTML(box, html`<form class="card card-pad stack" data-form="nmg-sa">
    <div><h3 style="font-size:15px">${icon('link', 'sm')} NöbetMatik PRO ile hesapla geçiş <span class="badge ${r.on ? 'success' : ''}">${r.on ? 'Açık' : 'Kapalı'}</span></h3><p class="small muted" style="margin:0">Kişi bir uygulamadan diğerine şifre girmeden geçer. Aynı anahtar iki siteye de girilir. ${r.linked} bağlı hesap.</p></div>
    <div class="field"><label>dupcii geçiş adresi <span class="faint">· NöbetMatik’e girilecek</span></label><div class="row" style="gap:6px"><input class="input mono" readonly id="nmgMine" value="${r.mine}" style="font-size:12px"><button type="button" class="btn sm" data-act="nmg-copy" data-id="nmgMine">${icon('copy', 'sm')}</button></div></div>
    <div class="field"><label>Ortak anahtar</label>${r.new_key ? html`<div class="row" style="gap:6px"><input class="input mono" readonly id="nmgKey" value="${r.new_key}" style="font-size:12px"><button type="button" class="btn sm" data-act="nmg-copy" data-id="nmgKey">${icon('copy', 'sm')}</button></div><p class="tiny" style="margin:4px 0 0">Yalnız şimdi görünür. Kopyalayıp NöbetMatik’e girin.</p>`
    : html`<div class="row wrap" style="gap:8px;align-items:center"><span class="small">${r.has_key ? 'Kayıtlı' : 'Henüz yok'}</span><button type="button" class="btn sm" data-act="nmg-key" data-has="${r.has_key ? 1 : ''}">${icon('key', 'sm')}<span>${r.has_key ? 'Yenile' : 'Oluştur'}</span></button></div>`}</div>
    <div class="field"><label>NöbetMatik geçiş adresi</label><input class="input mono" name="url" value="${r.url}" style="font-size:12px" required></div>
    <div class="field"><label>Kim kullanabilir?</label><select class="select" name="who"><option value="yonetim" ${r.who === 'yonetim' ? raw('selected') : ''}>Yalnız yönetici ve sorumlular</option><option value="herkes" ${r.who === 'herkes' ? raw('selected') : ''}>Üyeler de</option></select></div>
    <label class="switch"><input type="checkbox" name="on" ${r.on ? raw('checked') : ''}><span class="track"></span><span class="s-text"><b>Geçiş açık</b><span>Birim birim kapatmak için Yetkiler › “NöbetMatik geçişi”.</span></span></label>
    ${r.test ? html`<div class="mk-box ${r.test.ok ? 'info' : 'warn'}" data-nmg-test>${icon(r.test.ok ? 'checkCircle' : 'alert', 'sm')}<span>${r.test.message}</span></div>` : ''}
    <div class="form-error hidden" data-err></div>
    <div class="row wrap" style="gap:8px"><button class="btn primary" type="submit">Kaydet</button>${r.has_key ? html`<button type="button" class="btn" data-act="nmg-test">Bağlantıyı dene</button>` : ''}</div></form>`);
  nmbDraw();
}
FORMS['nmg-sa'] = (f) => submitForm(f, async (d) => { await api('sa.nmg', { do: 'save', ...d }); toast('Kaydedildi'); nmgSaDraw(); });
ACT['nmg-key'] = async (el) => {
  if (el.dataset.has && !(await confirmDialog({ title: 'Ortak anahtar yenilensin mi?', text: 'Yeni anahtar NöbetMatik’e girilene kadar geçiş çalışmaz.', ok: 'Yenile' }))) return;
  nmgSaDraw({ do: 'key' });
};
ACT['nmg-test'] = (el) => busy(el, () => nmgSaDraw({ do: 'test' }));
ACT['nmg-copy'] = async (el) => { if (await copyText($('#' + el.dataset.id).value)) toast('Kopyalandı'); };

/* ---------- Sistem yöneticisi › NöbetMatik birimleri (5.13.0; sunucu: inc/mod_nmortak.php) ---------- */
let NMB = null;
async function nmbDraw(d) {
  const box = $('#nmbBox'); if (!box) return null;
  let r; try { r = await api('sa.nmb', d || {}); } catch (e) { if (d) toast(e.message, 'err'); else box.innerHTML = ''; return null; }
  NMB = r;
  if (!r.ready) { box.innerHTML = ''; return r; }
  const vis = (a) => a.filter((x) => !x.skip);
  const hid = [...r.peers.filter((x) => x.skip).map((x) => ['p:' + x.id, nmgUnit(x) + ' (NöbetMatik)']), ...r.units.filter((x) => x.skip).map((x) => ['u:' + x.key, nmgUnit(x) + ' (dupcii)']), ...r.roles.filter((x) => x.skip).map((x) => [`r:${x.side}:${x.peer}:${x.email}`, `${x.name} · ${x.unit}`])];
  const row = (t, s, btns, skip) => html`<div class="list-row nmb-row"><div class="grow" style="min-width:0"><div class="lr-t">${t}</div><div class="lr-s">${s}</div></div><div class="row wrap" style="gap:6px">${btns}${skip ? html`<button type="button" class="btn sm ghost" data-act="nmb-skip" data-k="${skip}">Gizle</button>` : ''}</div></div>`;
  const P = vis(r.peers), U = vis(r.units).filter((u) => !u.sug), R = vis(r.roles), ex = P.filter((p) => p.exact).length;
  setHTML(box, html`<div class="card card-pad stack">
    <div class="row wrap" style="gap:8px;align-items:flex-start"><div class="grow" style="min-width:220px"><h3 style="font-size:15px">${icon('building', 'sm')} NöbetMatik birimleri ${r.open ? html`<span class="badge warn">${r.open} bekliyor</span>` : r.at && !r.err ? html`<span class="badge success">Eşit</span>` : ''}</h3>
      <p class="small muted" style="margin:0">İki uygulamadaki birimleri bağlayın ya da eksik olanı karşıda tek tıkla açın. Sorumlu iki tarafta da sorumlu olur.</p></div>
      <button type="button" class="btn sm" data-act="nmb-do" data-do="refresh">${icon('rotR', 'sm')}<span>Yenile</span></button></div>
    ${r.err ? html`<div class="mk-box warn">${icon('alert', 'sm')}<span>${r.err}</span></div>` : ''}
    ${r.warn.length ? html`<div class="stack" style="gap:6px" data-nmb-warn>${r.warn.map((w) => html`<div class="mk-box warn">${icon('alert', 'sm')}<span>${w.t}</span></div>`)}</div>` : ''}
    ${P.length ? html`<div><div class="row wrap" style="gap:8px;justify-content:space-between"><b class="small">NöbetMatik’te var, dupcii’ye bağlı değil (${P.length})</b>${ex > 1 ? html`<button type="button" class="btn sm primary" data-act="nmb-do" data-do="link_all">Adı aynı olan ${ex} birimi bağla</button>` : ''}</div><div class="list">${P.map((p) => row(nmgUnit(p), p.clash || (p.exact ? 'dupcii’de aynı adda birim var' : p.sug.length ? 'dupcii’de benzer: ' + p.sug.map((x) => x.name).join(', ') : p.leads.length ? 'Sorumlu: ' + p.leads.map((l) => l.name).join(', ') : 'Sorumlusu yok'),
      html`${p.exact ? html`<button type="button" class="btn sm primary" data-act="nmb-do" data-do="link" data-id="${p.id}" data-key="${p.exact}">Bağla</button>` : html`<button type="button" class="btn sm" data-act="nmb-pick" data-id="${p.id}">Birim seç</button>`}${p.exact ? '' : html`<button type="button" class="btn sm ${p.sug.length || p.clash ? '' : 'primary'}" data-act="nmb-here" data-id="${p.id}">dupcii’de aç</button>`}`, 'p:' + p.id))}</div></div>` : ''}
    ${U.length ? html`<div><b class="small">dupcii’de var, NöbetMatik’te yok (${U.length})</b><div class="list">${U.map((u) => row(nmgUnit(u), u.lead ? 'Sorumlu: ' + u.lead.name : 'Sorumlusu yok', html`<button type="button" class="btn sm primary" data-act="nmb-there" data-key="${u.key}">NöbetMatik’te aç</button>`, 'u:' + u.key))}</div></div>` : ''}
    ${R.length ? html`<div><b class="small">Sorumluluğu iki tarafta aynı olmayanlar (${R.length})</b><div class="list">${R.map((x) => row(x.name, x.unit + ' · ' + (x.side === 'dupcii' ? 'NöbetMatik’te sorumlu, dupcii’de üye' : 'dupcii’de sorumlu, NöbetMatik’te değil'), html`<button type="button" class="btn sm" data-act="nmb-role" data-id="${x.peer}" data-email="${x.email}" data-side="${x.side}">${x.side === 'dupcii' ? 'dupcii’de' : 'NöbetMatik’te'} sorumlu yap</button>`, `r:${x.side}:${x.peer}:${x.email}`))}</div></div>` : ''}
    <label class="switch"><input type="checkbox" data-nmb-auto ${r.auto ? raw('checked') : ''}><span class="track"></span><span class="s-text"><b>Yeni birimleri otomatik bağla ve aç</b><span>Yalnız bundan sonra açılan, sorumlusu belli birimler. Benzer ad ya da çakışma varsa beklenir, size e-posta gelir.</span></span></label>
    ${r.maps.length ? html`<details data-nmb-maps><summary class="small"><b>Bağlı birimler</b> (${r.maps.length})</summary><div class="list">${r.maps.map((u) => row(html`${nmgUnit({ hospital: u.peer_hospital, name: u.peer_name })} → ${u.unit ? nmgUnit({ hospital: u.hospital, name: u.unit }) : 'silinmiş birim'}`, html`${u.by_name} · ${fmtDate(u.at)} · sorumlular ${+u.leads ? 'eşlenir' : 'eşlenmez'}`,
      html`<button type="button" class="btn sm ghost" data-act="nmb-leads" data-id="${u.id}" data-on="${+u.leads ? '' : 1}">${+u.leads ? 'Sorumluları eşleme' : 'Sorumluları eşle'}</button><button type="button" class="btn sm ghost" data-act="nmb-unlink" data-id="${u.id}" aria-label="Bağı kaldır">${icon('trash', 'sm')}</button>`))}</div></details>` : ''}
    ${hid.length ? html`<details><summary class="small">Gizlenenler (${hid.length})</summary><div class="list">${hid.map(([k, t]) => row(t, '', html`<button type="button" class="btn sm ghost" data-act="nmb-skip" data-k="${k}" data-off="1">Geri getir</button>`))}</div></details>` : ''}
    ${r.at ? html`<p class="tiny faint" style="margin:0">Son denetim: ${fmtDateTime(r.at)}</p>` : ''}</div>`);
  const au = $('[data-nmb-auto]', box); if (au) au.addEventListener('change', () => nmbDraw({ do: 'auto', on: au.checked }));
  if (r.made) {
    if (r.made.password) openModal({ title: 'Birim açıldı', size: 'narrow', body: html`<div class="stack"><p class="small" style="margin:0"><b>${r.made.lead}</b> sorumlu olarak eklendi. E-posta gönderilemediği için geçici şifre bir kez gösteriliyor:</p><input class="input mono" readonly value="${r.made.password}"></div>` });
    else toast(r.made.lead ? `Birim açıldı, ${r.made.lead} sorumlu olarak eklendi` : 'Birim açıldı; sorumlusu henüz yok');
  }
  return r;
}
ACT['nmb-do'] = (el) => busy(el, () => nmbDraw({ do: el.dataset.do, id: el.dataset.id, key: el.dataset.key }));
ACT['nmb-skip'] = (el) => busy(el, () => nmbDraw({ do: 'skip', k: el.dataset.k, on: !el.dataset.off }));
ACT['nmb-leads'] = (el) => busy(el, () => nmbDraw({ do: 'leads', id: el.dataset.id, on: !!el.dataset.on }));
ACT['nmb-role'] = (el) => busy(el, () => nmbDraw({ do: 'role', id: el.dataset.id, email: el.dataset.email, side: el.dataset.side }));
ACT['nmb-unlink'] = async (el) => { if (await confirmDialog({ title: 'Birimlerin bağı kaldırılsın mı?', text: 'Bu birimden NöbetMatik’e liste gönderimi durur. Hesaplar ve listeler silinmez.', ok: 'Kaldır', danger: true })) nmbDraw({ do: 'unlink', id: el.dataset.id }); };
ACT['nmb-here'] = async (el) => {
  const p = NMB.peers.find((x) => x.id === el.dataset.id); if (!p) return;
  const l = p.leads[0];
  if (await confirmDialog({ title: 'dupcii’de açılsın mı?', text: `${nmgUnit(p)} birimi açılır.${l ? ` ${l.name} (${l.email}) sorumlu olur ve giriş bilgileri e-postasına gider.` : ' NöbetMatik’te sorumlusu yok; sonra siz eklersiniz.'}`, ok: 'Aç' })) nmbDraw({ do: 'here', id: p.id });
};
ACT['nmb-there'] = async (el) => {
  const u = NMB.units.find((x) => x.key === el.dataset.key); if (!u) return;
  if (await confirmDialog({ title: 'NöbetMatik’te açılsın mı?', text: `${nmgUnit(u)} servisi açılır.${u.lead ? ` ${u.lead.name} (${u.lead.email}) sorumlu olur; hesabı yoksa davet edilir.` : ' Sorumlusu yok; sonra eklersiniz.'}`, ok: 'Aç' })) nmbDraw({ do: 'there', key: u.key });
};
ACT['nmb-pick'] = async (el) => {
  const p = NMB.peers.find((x) => x.id === el.dataset.id); if (!p) return;
  let o; try { o = await api('sa.overview'); } catch (e) { toast(e.message, 'err'); return; }
  const sug = new Set(p.sug.map((x) => x.key));
  const all = o.hospitals.flatMap((h) => h.tenants.filter((t) => t.status === 'active').map((t) => ({ key: t.key, n: nmgUnit({ hospital: h.name, name: t.name }) }))).sort((a, b) => sug.has(b.key) - sug.has(a.key));
  const m = openModal({ title: 'Hangi dupcii birimi?', size: 'narrow', body: html`<div class="stack"><p class="small" style="margin:0">NöbetMatik: <b>${nmgUnit(p)}</b></p><select class="select" data-nmb-sel>${all.map((t) => html`<option value="${t.key}">${t.n}${sug.has(t.key) ? ' (benzer)' : ''}</option>`)}</select></div>`, foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" data-nmb-ok>Bağla</button>` });
  $('[data-nmb-ok]', m.el).addEventListener('click', async () => { const key = $('[data-nmb-sel]', m.el).value; m.close(); nmbDraw({ do: 'link', id: p.id, key }); });
};
