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
  nmgBox(html`<h1>dupcii’ye hoş geldiniz</h1><p class="sub">NöbetMatik hesabınız henüz bir dupcii hesabına bağlı değil.</p>
    <div class="stack">${who}<div class="form-error hidden" data-err></div>
      <button class="btn primary block" data-act="nmg-login">dupcii hesabım var, giriş yapıp bağla</button>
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
NM_EXT.nav.push({ sec: 'genel', mod: 'nmgecis', href: '#/nmgecis/git', icon: 'link', label: 'NöbetMatik’e geç', match: () => false, visible: () => !!S.nmg });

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
    <div class="row wrap" style="gap:8px"><button class="btn primary" type="submit">Kaydet</button>${r.has_key ? html`<button type="button" class="btn" data-act="nmg-test">Bağlantıyı dene</button>` : ''}</div>
    ${r.units.length ? html`<details><summary class="small"><b>Eşlenen birimler</b> (${r.units.length})</summary><div class="list">${r.units.map((u) => html`<div class="list-row"><div class="grow"><div class="lr-t">${nmgUnit({ hospital: u.peer_hospital, name: u.peer_name })} → ${u.unit ? nmgUnit({ hospital: u.hospital, name: u.unit }) : 'silinmiş birim'}</div><div class="lr-s">${u.by_name} · ${fmtDate(u.at)}</div></div><button type="button" class="btn sm ghost" data-act="nmg-unit-del" data-id="${u.id}" aria-label="Eşlemeyi sil">${icon('trash', 'sm')}</button></div>`)}</div></details>` : ''}</form>`);
}
FORMS['nmg-sa'] = (f) => submitForm(f, async (d) => { await api('sa.nmg', { do: 'save', ...d }); toast('Kaydedildi'); nmgSaDraw(); });
ACT['nmg-key'] = async (el) => {
  if (el.dataset.has && !(await confirmDialog({ title: 'Ortak anahtar yenilensin mi?', text: 'Yeni anahtar NöbetMatik’e girilene kadar geçiş çalışmaz.', ok: 'Yenile' }))) return;
  nmgSaDraw({ do: 'key' });
};
ACT['nmg-test'] = (el) => busy(el, () => nmgSaDraw({ do: 'test' }));
ACT['nmg-unit-del'] = async (el) => { if (await confirmDialog({ title: 'Eşleme silinsin mi?', text: 'Hesaplar ve bağlar değişmez.', ok: 'Sil', danger: true })) nmgSaDraw({ do: 'unit.del', id: el.dataset.id }); };
ACT['nmg-copy'] = async (el) => { if (await copyText($('#' + el.dataset.id).value)) toast('Kopyalandı'); };
