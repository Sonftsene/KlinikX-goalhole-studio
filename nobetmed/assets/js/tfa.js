/* dupcii — iki adımlı doğrulama (5.9.4)
   Girişte şifreden sonra uygulama kodu; Hesabım › Güvenlik'ten açma/kapatma; yönetici zorunlu yaparsa ilk girişte kurulum ekranı;
   Ayarlar › Güvenlik: yönetici ve sorumlularda zorunlu; Kullanıcılar menüsü: kayıp telefon için sıfırlama. */

/** Kurulum adımları (QR + elle girilecek anahtar + ilk kod) — hem zorunlu ekranda hem Hesabım'daki pencerede */
async function tfaQrLib() { try { if (typeof loadVendor === 'function') await loadVendor('qrcode'); } catch (e) { /* QR yoksa anahtar elle girilir */ } }
function tfaSetupHtml(r, formId) {
  const key = r.secret.replace(/(.{4})/g, '$1 ').trim();
  const svg = typeof qrSvg === 'function' ? qrSvg(r.uri, 200) : '';
  return html`<ol class="tfa-steps">
      <li>Telefonunuza bir doğrulama uygulaması kurun (Google Authenticator, Microsoft Authenticator ya da benzeri).</li>
      <li>Uygulamada "QR kod tara" deyip bu kodu okutun. Okutamıyorsanız anahtarı elle girin.</li>
    </ol>
    ${svg ? html`<div class="tfa-qr">${raw(svg)}</div>` : ''}
    <div class="tfa-key"><code>${key}</code><button type="button" class="btn sm" data-act="tfa-copy" data-k="${r.secret}">${icon('copy', 'sm')}<span>Kopyala</span></button></div>
    <form class="stack" data-form="${formId}" style="margin-top:12px">
      <div class="field"><label>Uygulamadaki 6 haneli kod</label><input class="input tfa-code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" required placeholder="000000"></div>
      <div class="form-error hidden" data-err></div>
      <button class="btn primary" type="submit">Doğrula ve aç</button>
    </form>`;
}
ACT['tfa-copy'] = async (el) => toast((await copyText(el.dataset.k)) ? 'Anahtar kopyalandı' : el.dataset.k);

/* ---------- Giriş: şifreden sonra kod ---------- */
function renderTotp() {
  setHTML(APP(), authLayout(html`
    <div class="auth-brand">${brandLogo()}</div>
    <h1>Doğrulama kodu</h1>
    <p class="sub">Telefonunuzdaki doğrulama uygulamasında görünen 6 haneli kodu girin.</p>
    <form class="stack" data-form="tfa-login">
      <div class="field"><label>Kod</label><input class="input tfa-code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" required autofocus placeholder="000000"></div>
      <div class="form-error hidden" data-err></div>
      <button class="btn primary block" type="submit">Giriş yap</button>
    </form>
    <p class="small muted" style="margin-top:14px;text-align:center">Telefonunuzu kaybettiyseniz birim yöneticinizden kodunuzu sıfırlamasını isteyin.</p>
    <p class="small" style="margin-top:6px;text-align:center"><a href="#" data-act="tfa-back">Girişe dön</a></p>`));
  const i = $('[data-form=tfa-login] [name=code]'); if (i) i.focus();
}
FORMS['tfa-login'] = (f) => submitForm(f, async (d) => { await api('auth.totp', { code: d.code }); await start(); });
ACT['tfa-back'] = () => renderAuth('login');

/* ---------- Zorunlu kurulum (yönetici/sorumlu, birimde zorunlu) ---------- */
async function renderForceTfa() {
  setHTML(APP(), authLayout(html`<div class="auth-brand">${brandLogo()}</div><div class="empty"><div class="spinner"></div></div>`));
  let r;
  try { [r] = await Promise.all([api('me.tfa.start'), tfaQrLib()]); } catch (e) { setHTML(APP(), authLayout(html`<p class="small">${e.message}</p><p><a href="#" data-act="logout">Çıkış yap</a></p>`)); return; }
  setHTML(APP(), authLayout(html`
    <div class="auth-brand">${brandLogo()}</div>
    <h1>İki adımlı doğrulamayı açın</h1>
    <p class="sub">Biriminizde yönetici ve sorumlular için zorunlu. Bundan sonra girişte şifrenizden sonra telefonunuzdaki kod da istenir.</p>
    ${tfaSetupHtml(r, 'tfa-force')}
    <p class="small muted" style="margin-top:16px;text-align:center"><a href="#" data-act="logout">Çıkış yap</a></p>`));
}
FORMS['tfa-force'] = (f) => submitForm(f, async (d) => {
  await api('me.tfa.confirm', { code: d.code });
  S.me.tfa = true; S.me.tfa_need = false;
  renderShell(); route();
  toast('İki adımlı doğrulama açıldı');
});

/* ---------- Hesabım › Güvenlik ---------- */
function tfaSecHtml() {
  if (!S.me || S.me.sa_virtual || S.me.tfa_mode === 'off') return '';
  const on = !!S.me.tfa;
  return html`<div class="card card-pad stack" id="tfaBox">
    <h3 class="ph">${icon('shield', 'sm')} İki adımlı doğrulama <span class="badge ${on ? 'success' : ''}" style="margin-left:auto">${on ? 'Açık' : 'Kapalı'}</span></h3>
    <p class="small muted" style="margin:0">${on ? 'Girişte şifrenizden sonra telefonunuzdaki doğrulama uygulamasının kodu istenir. Parmak izi / Face ID ve QR ile girişte kod gerekmez.'
      : 'Şifreniz başkasının eline geçse bile hesabınıza girilemez: girişte telefonunuzdaki uygulamanın 6 haneli kodu da istenir. Hasta listelerine erişen yönetici ve sorumlular için önerilir.'}</p>
    <div>${on ? html`<button class="btn" data-act="tfa-off">${icon('lock', 'sm')}<span>Kapat</span></button>` : html`<button class="btn primary" data-act="tfa-on">${icon('shield', 'sm')}<span>Aç</span></button>`}</div>
  </div>`;
}
function tfaSecRefresh() { const b = $('#tfaBox'); if (b) b.outerHTML = fmtVal(tfaSecHtml()); }
ACT['tfa-on'] = async () => {
  let r;
  try { [r] = await Promise.all([api('me.tfa.start'), tfaQrLib()]); } catch (e) { toast(e.message, 'err'); return; }
  const m = openModal({ title: 'İki adımlı doğrulamayı aç', body: tfaSetupHtml(r, 'tfa-on') });
  FORMS['tfa-on'] = (f) => submitForm(f, async (d) => {
    await api('me.tfa.confirm', { code: d.code });
    S.me.tfa = true; m.close(); tfaSecRefresh(); toast('İki adımlı doğrulama açıldı');
  });
};
ACT['tfa-off'] = () => {
  const m = openModal({ title: 'İki adımlı doğrulama kapatılsın mı?', size: 'narrow', body: html`<form class="stack" data-form="tfa-off">
      <p class="small muted" style="margin:0">Onaylamak için şifrenizi ya da uygulamadaki güncel kodu girin.</p>
      <div class="field"><label>Şifre</label><input class="input" type="password" name="password" autocomplete="current-password"></div>
      <div class="field"><label>ya da kod</label><input class="input" name="code" inputmode="numeric" maxlength="7" autocomplete="one-time-code"></div>
      <div class="form-error hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn danger" form="tfaOffF" type="submit">Kapat</button>` });
  const f = $('[data-form=tfa-off]', m.el); f.id = 'tfaOffF';
  FORMS['tfa-off'] = (ff) => submitForm(ff, async (d) => { await api('me.tfa.off', d); S.me.tfa = false; m.close(); tfaSecRefresh(); toast('İki adımlı doğrulama kapatıldı'); });
};

/* ---------- Ayarlar › Güvenlik: zorunluluk ---------- */
NM_EXT.settingsCards.push({
  sec: 'guvenlik', admin: true,
  // Ortak ayarlarda gösterilmez: tüm birimlerin ayarı Sistem › Site ve yedek'te
  html: () => (S.me && S.me.tfa_mode === 'off') || (typeof sysPanel === 'function' && sysPanel() && SYS.pscope[0] !== 't') ? '' : html`<div class="card card-pad stack" data-sec="guvenlik"><h3 style="font-size:15px">${icon('shield', 'sm')} İki adımlı doğrulama</h3>
    <p class="small muted" style="margin:0">Açıkken yönetici ve sorumlular girişte şifreden sonra telefonlarındaki uygulamanın kodunu da girer. Kurmamış olan, bir sonraki girişinde kurmadan devam edemez. Üyeler isterse kendi hesabında açabilir.</p>
    <label class="switch"><input type="checkbox" id="tfaPol" data-change="tfa-pol"><span class="track"></span><span class="s-text"><b>Yönetici ve sorumlularda zorunlu</b><span id="tfaPolInfo">Yükleniyor…</span></span></label></div>`,
  mount: async () => { try { tfaPolShow(await api('tfa.policy')); } catch (e) { /* */ } },
});
function tfaPolShow(r) {
  const c = $('#tfaPol'); if (c) { c.checked = !!r.on; c.disabled = r.mode && r.mode !== 'unit'; }
  const lock = { optional: 'Sistem yöneticisi zorunlu yapılmasına izin vermiyor; isteyen kendi hesabında açar. ', required: 'Sistem yöneticisi tüm birimlerde zorunlu yaptı. ' }[r.mode] || '';
  const i = $('#tfaPolInfo'); if (i) i.textContent = lock + (r.staff ? `${r.staff} yönetici/sorumludan ${r.staff - r.without} kişi kurdu${r.without ? `, ${r.without} kişi henüz kurmadı` : ''}.` : 'Birimde yönetici ya da sorumlu yok.');
}
CHANGE['tfa-pol'] = async (el) => {
  try { tfaPolShow(await api('tfa.policy', { on: el.checked })); toast(el.checked ? 'Yönetici ve sorumlularda zorunlu' : 'İki adımlı doğrulama isteğe bağlı'); }
  catch (e) { el.checked = !el.checked; toast(e.message, 'err'); }
};

/* ---------- Sistem yönetimi › Site ve yedek: özelliği yönet ---------- */
const TFA_SA_OPTS = [
  ['off', 'Kapalı', 'Varsayılan. Kimse açamaz; açmış olanlardan da girişte kod istenmez.'],
  ['optional', 'İsteğe bağlı', 'İsteyen kendi hesabında açar; birim yöneticisi zorunlu yapamaz.'],
  ['unit', 'İsteğe bağlı, birim yöneticisi zorunlu yapabilir', 'Birim yöneticisi Ayarlar › Güvenlik’ten kendi biriminde yönetici ve sorumlulara zorunlu yapabilir.'],
  ['required', 'Yönetici ve sorumlulara zorunlu', 'Tüm birimlerde; kurmamış olan bir sonraki açılışta önce kurar. Üyeler isterse açar.'],
];
async function tfaSaDraw() {
  const box = $('#tfaSaBox'); if (!box) return;
  let r; try { r = await api('sa.tfa'); } catch (e) { box.innerHTML = ''; return; }
  setHTML(box, html`<form class="card card-pad stack" data-form="tfa-sa">
    <div><h3 style="font-size:15px">${icon('shield', 'sm')} İki adımlı doğrulama (tüm birimler)</h3><p class="small muted" style="margin:0">Girişte şifreden sonra telefondaki uygulamanın 6 haneli kodu. Parmak izi / Face ID ve QR ile girişte istenmez.</p></div>
    ${TFA_SA_OPTS.map(([k, l, h]) => html`<label class="pick" style="border:1px solid var(--border);border-radius:10px"><input type="radio" name="mode" value="${k}" ${r.mode === k ? raw('checked') : ''}><div><div class="small"><b>${l}</b></div><div class="tiny faint">${h}</div></div></label>`)}
    <div class="form-error hidden" data-err></div>
    <div><button class="btn primary" type="submit">Kaydet</button></div></form>`);
}
FORMS['tfa-sa'] = (f) => submitForm(f, async (d) => { const r = await api('sa.tfa', { mode: d.mode }); toast('İki adımlı doğrulama: ' + TFA_SA_OPTS.find((o) => o[0] === r.mode)[1]); });

/* ---------- Kullanıcılar: kayıp telefon ---------- */
async function tfaReset(u) {
  if (!(await confirmDialog({ title: `${u.name}: iki adımlı doğrulama sıfırlansın mı?`, text: 'Telefonunu kaybeden ya da değiştiren kişi içindir. Açık oturumları kapanır; şifresiyle girip kodu yeniden kurar.', ok: 'Sıfırla', danger: true }))) return;
  try { await api('admin.tfa.reset', { id: u.id }); toast('Sıfırlandı'); if (typeof refreshPeople === 'function') await refreshPeople(); if (typeof afterUserChange === 'function') afterUserChange(); } catch (e) { toast(e.message, 'err'); }
}
