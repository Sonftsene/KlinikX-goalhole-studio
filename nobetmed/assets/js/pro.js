/* dupcii — PRO rozeti (4.66.0): Pro verilmiş kişiye (kendi ödediği, kişiye ya da birime verilen), yalnız kendi ekranında.
   Varsayılan görsel: grafit + gümüş metalik kapsül, EKG ritmi ve PRO. Boyut, yerleşim ve görsel sistem yöneticisi ayarıdır (S.pro). */
'use strict';

const PRO_EKG = '<svg viewBox="0 0 30 16" aria-hidden="true"><path d="M1 9h6.5l1.8-4.5 3 9.5 3.2-12 2.2 7H29" fill="none" stroke="#5eead4" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** Rozetin kendisi (ölçek: 1 = 24 px yükseklik) */
function proBadge(scale, img) {
  const s = Math.max(0.3, Math.min(2.5, +scale || 0.5));
  if (img) return html`<img class="pro-img" src="${img}" alt="PRO" style="height:${Math.round(24 * s)}px">`;
  return html`<span class="pro-cap" style="--s:${s}" role="img" aria-label="PRO"><span class="l">${raw(PRO_EKG)}</span><span class="r">PRO</span></span>`;
}
const proOn = (place) => !!(S.pro && (S.pro.places || []).includes(place));
/** Üst çubukta profil resminin köşesi */
function proCornerHtml() { return proOn('corner') ? html`<span class="pro-corner" title="Pro üyesiniz">${proBadge(S.pro.size, S.pro.img)}</span>` : ''; }
/** Ana sayfa selamlaması yanı (biraz daha büyük) */
function proGreetHtml() { return proOn('greet') ? html`<span class="pro-greet">${proBadge(Math.min(1.2, S.pro.size * 1.8), S.pro.img)}</span>` : ''; }
/** Bilgisayarda menüdeki adın yanı */
function proMenuHtml() { return proOn('menu') ? html`<span class="pro-menu">${proBadge(Math.min(1, S.pro.size * 1.4), S.pro.img)}</span>` : ''; }
/** Hesabım: “Pro üyesiniz” satırı */
function proProfileHtml() {
  if (!proOn('profil')) return '';
  const ends = S.pro.ends ? fmtDate(S.pro.ends) : '';
  return html`<a class="card pro-prof" href="#/abonelik">${proBadge(1, S.pro.img)}<span class="grow" style="min-width:0"><b>Pro üyesiniz</b><span class="tiny muted">${[S.pro.plan, ends ? ends + ' tarihine kadar' : ''].filter(Boolean).join(' · ')} · yalnız siz görürsünüz</span></span>${icon('chevR', 'sm')}</a>`;
}

/* ---------------- Sistem yöneticisi: Abonelik sekmesinde ayar kartı ---------------- */
const PRO_SA = { d: null, img: undefined };
async function proSaMount(box) {
  if (!box) return;
  try { PRO_SA.d = await api('sa.pro.get'); PRO_SA.img = undefined; } catch (e) { setHTML(box, html`<div class="card card-pad small">${e.message}</div>`); return; }
  proSaDraw(box);
}
function proSaDraw(box) {
  const D = PRO_SA.d; if (!D || !box) return;
  const c = D.cfg;
  const img = PRO_SA.img === undefined ? c.img : (PRO_SA.img || null);
  setHTML(box, html`<div class="card card-pad stack" id="proSa">
    <div><h3 style="font-size:15px">${icon('star', 'sm')} PRO rozeti</h3>
      <p class="small muted">Pro olan herkes (kendi ödeyen, kişiye ya da birime Pro verilen; birim yöneticileri dahil) yalnız kendi ekranında görür; başkalarına (kişi kartı, mesajlar, listeler, yöneticiler) hiç gösterilmez. Deneme sürümünde görünmez.</p></div>
    <label class="switch"><input type="checkbox" id="proOn" ${c.on ? raw('checked') : ''}><span class="track"></span><span class="s-text"><b>Rozet açık</b><span>Kapatılırsa hiçbir yerde görünmez</span></span></label>
    <div class="field"><label>Boyut <span class="tiny faint" id="proSzV">${Math.round(c.size * 100)}%</span></label>
      <input type="range" id="proSz" min="30" max="120" step="2" value="${Math.round(c.size * 100)}" style="width:100%"><p class="hint">Varsayılan ${Math.round(D.default.size * 100)}%. Profil köşesindeki boyuttur; diğer yerler buna göre ölçeklenir.</p></div>
    <div class="field"><label>Nerede görünsün</label>
      <div class="stack" style="gap:6px">${Object.entries(D.places).map(([k, l]) => html`<label class="row" style="gap:8px;cursor:pointer"><input type="checkbox" data-pro-place="${k}" ${c.places.includes(k) ? raw('checked') : ''}><span class="small">${l}</span></label>`)}</div></div>
    <div class="field"><label>Görsel</label>
      <div class="row wrap" style="gap:8px;align-items:center">
        <label class="btn sm">${icon('upload', 'sm')}<span>Görsel yükle</span><input type="file" accept="image/png,image/webp,image/svg+xml,image/jpeg" hidden id="proFile"></label>
        ${img ? html`<button type="button" class="btn sm" data-act="pro-img-def">Varsayılan görsele dön</button>` : html`<span class="tiny muted">Varsayılan: metalik kapsül, EKG ritmi</span>`}</div>
      <p class="hint">PNG, WebP, JPG ya da SVG; en fazla 300 KB. Yatay, saydam zeminli bir görsel en iyi sonucu verir.</p></div>
    <div><div class="tiny faint" style="margin-bottom:6px">Önizleme (açık ve koyu zemin)</div>
      <div class="row wrap pro-prev" id="proPrev"></div></div>
    <div class="row wrap" style="gap:8px;justify-content:space-between">
      <button type="button" class="btn ghost sm" data-act="pro-reset">Tümünü varsayılana döndür</button>
      <button type="button" class="btn primary" data-act="pro-save">${icon('check', 'sm')}<span>Kaydet</span></button></div>
  </div>`);
  const prev = () => {
    const sz = +$('#proSz', box).value / 100;
    $('#proSzV', box).textContent = Math.round(sz * 100) + '%';
    const one = (bg, cls) => html`<div class="pro-prev-av ${cls}" style="background:${bg}"><span class="av-demo">AY</span><span class="pro-corner">${proBadge(sz, img)}</span></div>`;
    setHTML($('#proPrev', box), html`${one('#f4f7f8', '')}${one('#0d1418', 'dark')}<span class="pro-prev-big">${proBadge(1.6, img)}</span>`);
  };
  $('#proSz', box).addEventListener('input', prev);
  $('#proFile', box).addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    if (f.size > 300 * 1024) { toast('Görsel en fazla 300 KB olabilir.', 'err'); return; }
    const r = new FileReader(); r.onload = () => { PRO_SA.img = String(r.result); proSaDraw(box); }; r.readAsDataURL(f);
  });
  prev();
}
ACT['pro-img-def'] = () => { PRO_SA.img = ''; proSaDraw($('#proSa') && $('#proSa').parentNode); };
ACT['pro-save'] = (el) => busy(el, async () => {
  const box = $('#proSa').parentNode;
  const body = { on: $('#proOn', box).checked, size: +$('#proSz', box).value / 100, places: $$('[data-pro-place]', box).filter((x) => x.checked).map((x) => x.dataset.proPlace) };
  if (PRO_SA.img !== undefined) body.img = PRO_SA.img;
  try { PRO_SA.d = await api('sa.pro.save', body); PRO_SA.img = undefined; proSaDraw(box); toast('PRO rozeti kaydedildi'); } catch (e) { toast(e.message, 'err'); }
});
ACT['pro-reset'] = async (el) => {
  if (!(await confirmDialog({ title: 'PRO rozeti varsayılana dönsün mü?', text: 'Boyut, yerleşim ve görsel ilk hâline (metalik kapsül, profil köşesi, küçük boy) döner; yüklenen görsel silinir.', ok: 'Varsayılana döndür' }))) return;
  const box = $('#proSa').parentNode;
  try { PRO_SA.d = await api('sa.pro.save', { reset: true }); PRO_SA.img = undefined; proSaDraw(box); toast('Varsayılana döndü'); } catch (e) { toast(e.message, 'err'); }
};
