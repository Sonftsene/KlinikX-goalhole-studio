/* dupcii — Klinik Araçlar › Kan Gazı (5.5.0)
   Kan gazı yorumu: asidemi / alkalemi, primer bozukluk, beklenen kompanzasyon (Winter ve diğer kurallar), ek bozukluk,
   iç tutarlılık (Henderson-Hasselbalch), anyon gap (albümine göre düzeltilmiş), delta oranı, osmolalite, DKA / HHS,
   oksijenasyon (P/F, A-a gradyanı), laktat, elektrolit ve dishemoglobin uyarıları.
   Hesaplar tarayıcıda yapılır; girilen değerler sunucuya gitmez, kaydedilmez. Sistem yöneticisi açtıysa cihaz çıktısının
   fotoğrafından değerler okunabilir (kg.ocr): fotoğraf yalnız okuma isteğinde gider, sunucuda saklanmaz.
   Bu dosya yalnız Kan Gazı ilk açıldığında yüklenir (klinik.js → kxLoadKg). */
'use strict';

/** Referans değerleri (erişkin, deniz seviyesi) */
const KG_REF = { ph: [7.35, 7.45], pco2: [35, 45], hco3: [22, 26], be: [-3, 3], po2: [80, 100], so2: 95, ag: 12, alb: 4.0, lac: 2 };
const KG = { info: null, read: {}, res: null, busy: false };

/* Alanlar: [id, etiket, birim, ipucu, isteğe bağlı] */
const KG_GROUPS = [
  ['Asit-baz', [['ph', 'pH', '', '7,35–7,45'], ['pco2', 'PaCO₂ / pCO₂', 'mmHg', '35–45'], ['hco3', 'HCO₃⁻', 'mmol/L', '22–26'], ['be', 'Baz açığı (BE)', 'mmol/L', '−3 … +3', 1]]],
  ['Oksijenasyon', [['po2', 'PaO₂ / pO₂', 'mmHg', 'Arteriyel 80–100', 1], ['fio2', 'FiO₂', '% ya da 0,21–1', 'Oda havası 21', 1], ['so2', 'sO₂', '%', '≥ 95', 1],
    ['age', 'Yaş', 'yıl', 'Beklenen A-a için', 1], ['patm', 'Atmosfer basıncı', 'mmHg', 'Boşsa 760', 1]]],
  ['Elektrolit ve metabolit', [['na', 'Na⁺', 'mmol/L', '135–145', 1], ['cl', 'Cl⁻', 'mmol/L', '98–107', 1], ['k', 'K⁺', 'mmol/L', '3,5–5,0', 1], ['ca', 'İyonize Ca²⁺', 'mmol/L', '1,15–1,30', 1],
    ['albumin', 'Albümin', 'g/dL', 'AG düzeltmesi için', 1], ['lactate', 'Laktat', 'mmol/L', '< 2', 1], ['glucose', 'Glukoz', 'glu', '70–140', 1], ['ure', 'Üre / BUN', 'ure', 'Osmolalite için', 1],
    ['ketone', 'Kan ketonu (β-OHB)', 'mmol/L', '< 0,6', 1]]],
  ['Hemoglobin', [['hb', 'Hemoglobin (ctHb)', 'g/dL', '12–17', 1], ['cohb', 'COHb', '%', '< 3 (sigara < 10)', 1], ['methb', 'MetHb', '%', '< 2', 1]]],
];
const KG_FIELDS = KG_GROUPS.flatMap((g) => g[1]);
/** Mantıklı aralık: dışı yazım hatası sayılır */
const KG_LIM = { ph: [6.5, 8], pco2: [5, 180], hco3: [1, 60], be: [-40, 40], po2: [5, 700], fio2: [0.21, 100], so2: [0, 100], age: [0, 120], patm: [400, 800],
  na: [80, 220], cl: [50, 180], k: [1, 12], ca: [0.1, 5], albumin: [0.5, 7], lactate: [0, 30], glucose: [5, 1500], ure: [0.2, 330], ketone: [0, 15], hb: [1, 30], cohb: [0, 100], methb: [0, 100] };

async function kxKgMount(box) {
  setHTML(box, html`<div class="kx-grid kg-grid">
    <section class="card card-pad kx-calc" id="kgMain"></section>
    <aside class="stack kx-side" id="kgSide"></aside></div>`);
  kgMainRender();
  kgSideRender();
  try { KG.info = await api('kg.info'); } catch (e) { KG.info = { ocr: false }; }
  kgOcrRender();
}

function kgField([id, l, u, hint, opt]) {
  const nm = 'kg_' + id;
  const lab = html`<span class="small">${l}${u && u !== 'glu' && u !== 'ure' ? html` <span class="faint">(${u})</span>` : ''}</span>`;
  const inp = html`<input class="input" id="${nm}" name="${id}" inputmode="decimal" autocomplete="off" placeholder="${opt ? 'isteğe bağlı' : ''}">`;
  if (u === 'glu') return html`<div class="field kx-f"><label class="small" for="${nm}" style="font-weight:600;color:var(--text-2)">${l}</label><div class="kg-uin">${inp}
    <select class="select" name="glucose_u" aria-label="Glukoz birimi"><option value="mg">mg/dL</option><option value="mmol">mmol/L</option></select></div><span class="tiny faint">${hint} mg/dL</span></div>`;
  if (u === 'ure') return html`<div class="field kx-f"><label class="small" for="${nm}" style="font-weight:600;color:var(--text-2)">${l}</label><div class="kg-uin">${inp}
    <select class="select" name="ure_u" aria-label="Üre birimi"><option value="ure">Üre mg/dL</option><option value="bun">BUN mg/dL</option><option value="mmol">Üre mmol/L</option></select></div><span class="tiny faint">${hint}</span></div>`;
  return html`<label class="field kx-f" for="${nm}">${lab}${inp}<span class="tiny faint">${hint}</span></label>`;
}

function kgMainRender() {
  const el = $('#kgMain'); if (!el) return;
  setHTML(el, html`<div class="kh-head"><div class="grow" style="min-width:0"><div class="kx-kicker">Klinik</div><h2 class="kh-title">Kan gazı yorumu</h2></div></div>
    <p class="small muted kx-intro" style="margin:4px 0 12px">pH, PaCO₂ ve HCO₃⁻ ile asit-baz yorumu; diğer değerler girildikçe anyon gap, delta oranı, oksijenasyon, osmolalite ve DKA / HHS değerlendirmesi eklenir. Hesaplar cihazınızda yapılır, kaydedilmez.</p>
    <div id="kgOcr"></div>
    <form id="kgForm" class="stack" autocomplete="off" data-nodirty data-input="kg-calc" data-change="kg-calc" style="gap:14px">
      <label class="field kx-f" style="max-width:320px"><span class="small">Örnek</span><select class="select" name="sample">
        <option value="a">Arteriyel</option><option value="v">Venöz</option><option value="c">Kapiller (arterializé)</option></select></label>
      ${KG_GROUPS.map(([t, fs], gi) => html`<details class="kg-grp" ${gi === 0 || !kxMobile() ? 'open' : ''}><summary class="kh-sub">${t}${gi ? html` <span class="tiny faint kg-gn">isteğe bağlı</span>` : ''}</summary><div class="kx-form">${fs.map(kgField)}</div></details>`)}
      <div class="kx-actions"><button class="btn" type="button" data-act="kg-reset">Temizle</button></div></form>
    <div id="kgOut" aria-live="polite"></div>
    <details class="kx-formula small"><summary><b>Kurallar ve formüller</b></summary><div class="muted" style="margin-top:6px">
      Metabolik asidoz: beklenen PaCO₂ = 1,5 × HCO₃⁻ + 8 (± 2) (Winter) · Metabolik alkaloz: beklenen PaCO₂ = 40 + 0,7 × (HCO₃⁻ − 24) (± 5) ·
      Respiratuvar asidoz: her 10 mmHg PaCO₂ artışında HCO₃⁻ akut +1, kronik +4 · Respiratuvar alkaloz: her 10 mmHg düşüşte HCO₃⁻ akut −2, kronik −5 ·
      Hesaplanan pH = 6,1 + log₁₀(HCO₃⁻ / (0,03 × PaCO₂)) · AG = Na⁺ − (Cl⁻ + HCO₃⁻); düzeltilmiş AG = AG + 2,5 × (4,0 − albümin g/dL) ·
      Delta oranı = (düzeltilmiş AG − 12) / (24 − HCO₃⁻) · Etkin osmolalite = 2 × Na⁺ + glukoz / 18; hesaplanan osmolalite = etkin + BUN / 2,8 ·
      Düzeltilmiş Na⁺ = Na⁺ + 1,6 × (glukoz − 100) / 100 · PAO₂ = FiO₂ × (Patm − 47) − PaCO₂ / 0,8; A-a = PAO₂ − PaO₂; beklenen A-a ≈ yaş / 4 + 4 ·
      DKA (ADA / EASD 2024): glukoz ≥ 200 mg/dL (ya da bilinen diyabet), keton ≥ 3,0 mmol/L, pH &lt; 7,30 ya da HCO₃⁻ &lt; 18 ·
      HHS: glukoz ≥ 600 mg/dL, etkin osmolalite &gt; 300, keton &lt; 3,0, pH ≥ 7,30, HCO₃⁻ ≥ 15.</div>
      <b style="display:block;margin-top:8px">Kaynak</b><div class="muted">Berend K, et al. N Engl J Med 2014;371:1434–45 · Kraut JA, Madias NE. Clin J Am Soc Nephrol 2007 · Umpierrez GE, et al. Diabetes Care 2024;47:1257–75 (DKA / HHS uzlaşı raporu) · ARDS Definition Task Force, JAMA 2012.</div></details>
    <p class="tiny faint" style="margin-top:10px">Yorum karar desteğidir; tanı ve tedavi kararının yerine geçmez. Örnek tipini, hastanın kliniğini ve tekrar ölçümü birlikte değerlendirin. Girilen değerler kaydedilmez.</p>`);
  kgCompute();
}
function kgSideRender() {
  const el = $('#kgSide'); if (!el) return;
  const row = (a, b) => html`<div class="kg-ref"><span>${a}</span><b>${b}</b></div>`;
  setHTML(el, html`<div class="card card-pad stack" style="gap:8px"><h3 style="margin:0">${icon('drop', 'sm')} Normal değerler (arteriyel)</h3>
      ${row('pH', '7,35–7,45')}${row('PaCO₂', '35–45 mmHg')}${row('HCO₃⁻', '22–26 mmol/L')}${row('BE', '−3 … +3')}${row('PaO₂', '80–100 mmHg')}${row('Anyon gap', '8–12 (K⁺ hariç)')}${row('Laktat', '< 2 mmol/L')}
      <p class="tiny faint" style="margin:0">Venöz örnekte pH yaklaşık 0,03 düşük, pCO₂ 4–5 mmHg yüksek, HCO₃⁻ 1–2 mmol/L yüksektir; pO₂ oksijenasyonu göstermez.</p></div>
    <div class="card card-pad stack" style="gap:6px"><h3 style="margin:0">${icon('list', 'sm')} Sırayla</h3>
      <ol class="small kg-steps"><li>Asidemi mi, alkalemi mi? (pH)</li><li>Primer bozukluk: PaCO₂ mi, HCO₃⁻ mü pH yönünde?</li><li>Kompanzasyon beklenen aralıkta mı? Değilse ek bozukluk</li>
        <li>Anyon gap (albüminle düzelt); yüksekse delta oranı</li><li>Oksijenasyon: P/F, A-a gradyanı</li><li>Klinik: laktat, keton, glukoz, elektrolitler</li></ol></div>`);
}

/** Görüntüden okuma kutusu: yalnız sistem yöneticisi açtıysa */
function kgOcrRender() {
  const el = $('#kgOcr'); if (!el) return;
  const I = KG.info || {};
  if (!I.ocr) { setHTML(el, ''); return; }
  const left = I.left == null ? '' : html` <span class="tiny faint">· bugün kalan ${I.left}</span>`;
  setHTML(el, html`<div class="kg-ocr"><div class="row wrap" style="gap:8px;justify-content:space-between;align-items:center">
      <div class="small"><b>${icon('camera', 'sm')} Cihaz çıktısından oku</b>${left}</div>
      <div class="row wrap" style="gap:6px">${KG.busy ? html`<span class="btn sm disabled">${icon('upload', 'sm')}<span>Okunuyor…</span></span>` : html`
        <label class="btn sm ${I.left === 0 ? 'disabled' : ''}" style="cursor:pointer">${icon('camera', 'sm')}<span>Kamerayla çek</span>
          <input type="file" accept="image/*" capture="environment" data-change="kg-photo" hidden ${I.left === 0 ? 'disabled' : ''}></label>
        <label class="btn sm ${I.left === 0 ? 'disabled' : ''}" style="cursor:pointer">${icon('image', 'sm')}<span>Galeriden seç</span>
          <input type="file" accept="image/*" data-change="kg-photo" hidden ${I.left === 0 ? 'disabled' : ''}></label>`}</div></div>
    <label class="row small" style="gap:8px;margin-top:8px;align-items:flex-start"><input type="checkbox" id="kgKvkk" style="margin-top:3px"><span>Fotoğrafta hasta adı, kimlik ya da protokol numarası görünmüyor (kâğıdın o kısmını katladım / kapattım ya da kırptım).</span></label>
    <p class="tiny faint" style="margin:6px 0 0">Fotoğraf yalnız değerleri okumak için gönderilir; sunucuda saklanmaz. Okunan değerler alanlara yazılır ve sarıyla işaretlenir: <b>her birini cihaz çıktısıyla karşılaştırın.</b></p></div>`);
}

/** Fotoğrafı küçült (en uzun kenar 1600 px, JPEG): hem hız hem gönderilen veri azalır */
function kgShrink(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.85));
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Fotoğraf açılamadı. JPEG ya da PNG seçin.')); };
    im.src = url;
  });
}
const KG_OCR_MAP = { ph: 'ph', pco2: 'pco2', po2: 'po2', hco3: 'hco3', be: 'be', so2: 'so2', cthb: 'hb', fcohb: 'cohb', fmethb: 'methb', na: 'na', k: 'k', ca: 'ca', cl: 'cl', glucose: 'glucose', lactate: 'lactate' };
CHANGE['kg-photo'] = async (el) => {
  const file = el.files && el.files[0];
  el.value = '';
  if (!file || KG.busy) return;
  if (!$('#kgKvkk') || !$('#kgKvkk').checked) { toast('Önce fotoğrafta hasta kimliği görünmediğini onaylayın.', 'err'); return; }
  KG.busy = true; kgOcrRender();
  try {
    const img = await kgShrink(file);
    const r = await api('kg.ocr', { img });
    const f = $('#kgForm'); if (!f) return;
    KG.read = {};
    let n = 0;
    for (const [k, id] of Object.entries(KG_OCR_MAP)) {
      if (r.fields[k] == null) continue;
      const inp = f.elements[id]; if (!inp) continue;
      inp.value = String(r.fields[k]).replace('.', ','); KG.read[id] = true; n++;
    }
    if (r.fields.glucose != null && f.elements.glucose_u) f.elements.glucose_u.value = 'mg';
    if (KG.info && r.left != null) KG.info.left = r.left;
    kgMarkRead();
    kgCompute();
    toast(n + ' değer okundu. Lütfen her birini cihaz çıktısıyla karşılaştırın.' + (r.pressure_unit === 'kPa' ? ' Basınçlar kPa’dan mmHg’ye çevrildi.' : '') + (r.glucose_unit === 'mmol/L' ? ' Glukoz mg/dL’ye çevrildi.' : ''));
  } catch (e) { toast(e.message, 'err'); if (e.status === 429 && KG.info) KG.info.left = 0; } finally { KG.busy = false; kgOcrRender(); }
};
function kgMarkRead() { for (const i of $$('#kgForm .input')) { i.classList.toggle('kg-read', !!KG.read[i.name]); if (KG.read[i.name]) { const g = i.closest('details'); if (g) g.open = true; } } }
ACT['kg-reset'] = () => { KG.read = {}; KG.res = null; kgMainRender(); };
CHANGE['kg-calc'] = (form, ev) => { const el = ev && ev.target; if (el && el.name && KG.read[el.name]) { delete KG.read[el.name]; el.classList.remove('kg-read'); } kgCompute(); };

/** Formu oku: sayılar; hatalı alanlar ayrı listede */
function kgRead() {
  const f = $('#kgForm'); const raw = formData(f), v = { sample: raw.sample || 'a' }, bad = [];
  for (const [id, l] of KG_FIELDS) {
    const s = String(raw[id] == null ? '' : raw[id]).replace(/\s/g, '').replace(',', '.').replace('−', '-');
    if (s === '') { v[id] = null; continue; }
    let x = Number(s);
    if (!isFinite(x)) { bad.push(l + ' sayı olmalı'); v[id] = null; continue; }
    if (id === 'glucose' && raw.glucose_u === 'mmol') x *= 18.016;
    if (id === 'ure') { x = raw.ure_u === 'bun' ? x : raw.ure_u === 'mmol' ? x * 2.8 : x / 2.14; } // → BUN mg/dL
    const lim = KG_LIM[id];
    if (lim && (x < lim[0] || x > lim[1])) { bad.push(l + ' olası değer dışında'); v[id] = null; continue; }
    v[id] = x;
  }
  if (v.fio2 != null) { v.fio2 = v.fio2 > 1 ? v.fio2 / 100 : v.fio2; if (v.fio2 < 0.21 || v.fio2 > 1) { bad.push('FiO₂ %21–100 olmalı'); v.fio2 = null; } }
  return { v, bad };
}

const kgF = (x, d = 1) => kxFmt(x, d);
/** Asit-baz ve diğer değerlendirme. Sonuç: { band, head, sub, cards, steps, alerts, copy } */
function kgAnalyze(v) {
  const R = KG_REF, out = { cards: [], steps: [], alerts: [], band: 'ok' };
  const alert = (lvl, t) => { out.alerts.push([lvl, t]); if (lvl === 'danger') out.band = 'danger'; else if (lvl === 'warn' && out.band !== 'danger') out.band = 'warn'; };
  const { ph, pco2, hco3 } = v, art = v.sample === 'a';
  const acid = ph < R.ph[0], alk = ph > R.ph[1];
  const pHi = pco2 > R.pco2[1], pLo = pco2 < R.pco2[0], hLo = hco3 < R.hco3[0], hHi = hco3 > R.hco3[1];
  out.status = acid ? 'Asidemi' : alk ? 'Alkalemi' : 'pH normal aralıkta';
  // 1) Primer bozukluk
  let prim = null, head = '', extra = [];
  if (acid) {
    if (hLo && pHi) { head = 'Kombine metabolik ve respiratuvar asidoz'; prim = 'mix-acid'; }
    else if (hLo) { head = 'Metabolik asidoz'; prim = 'metac'; }
    else if (pHi) { head = 'Respiratuvar asidoz'; prim = 'resac'; }
    else head = 'Asidemi var ama PaCO₂ ve HCO₃⁻ normal: değerleri ve örneği kontrol edin';
  } else if (alk) {
    if (hHi && pLo) { head = 'Kombine metabolik ve respiratuvar alkaloz'; prim = 'mix-alk'; }
    else if (hHi) { head = 'Metabolik alkaloz'; prim = 'metalk'; }
    else if (pLo) { head = 'Respiratuvar alkaloz'; prim = 'resalk'; }
    else head = 'Alkalemi var ama PaCO₂ ve HCO₃⁻ normal: değerleri ve örneği kontrol edin';
  } else {
    // Normal pH: iki değer de bozuksa miks bozukluk (kompanzasyon pH'ı nadiren tam normale getirir; kronik respiratuvar alkaloz istisna)
    // pH 7,40'ın hangi yanında olduğu primer bozukluğu gösterir; ek bozukluğu kompanzasyon kuralı söyler
    if (hLo && pLo) { prim = ph < 7.40 ? 'metac' : 'resalk'; head = ph < 7.40 ? 'Metabolik asidoz (pH normal sınırda)' : 'Respiratuvar alkaloz (pH normal sınırda)'; }
    else if (hHi && pHi) { prim = ph < 7.40 ? 'resac' : 'metalk'; head = ph < 7.40 ? 'Respiratuvar asidoz (pH normal sınırda)' : 'Metabolik alkaloz (pH normal sınırda)'; }
    else if ((hLo && pHi) || (hHi && pLo)) head = 'pH normal ama PaCO₂ ve HCO₃⁻ zıt yönde bozuk: değerleri kontrol edin';
    else if (hLo || pLo || hHi || pHi) head = 'pH normal, tek değer sınır dışında: hafif ya da miks bozukluk olabilir';
    else head = 'Asit-baz değerleri normal aralıkta';
  }
  out.prim = prim;
  // 2) Kompanzasyon
  let comp = '';
  if (prim === 'metac') {
    const e = 1.5 * hco3 + 8; out.cards.push(['Beklenen PaCO₂ (Winter)', kgF(e - 2) + '–' + kgF(e + 2) + ' mmHg', 'Ölçülen ' + kgF(pco2)]);
    if (pco2 > e + 2) { comp = 'PaCO₂ beklenenden yüksek: ek respiratuvar asidoz'; extra.push('respiratuvar asidoz'); }
    else if (pco2 < e - 2) { comp = 'PaCO₂ beklenenden düşük: ek respiratuvar alkaloz'; extra.push('respiratuvar alkaloz'); }
    else comp = 'Solunumsal kompanzasyon beklenen aralıkta';
  } else if (prim === 'metalk') {
    const e = 40 + 0.7 * (hco3 - 24); out.cards.push(['Beklenen PaCO₂', kgF(e - 5) + '–' + kgF(e + 5) + ' mmHg', 'Ölçülen ' + kgF(pco2)]);
    if (pco2 > e + 5) { comp = 'PaCO₂ beklenenden yüksek: ek respiratuvar asidoz'; extra.push('respiratuvar asidoz'); }
    else if (pco2 < e - 5) { comp = 'PaCO₂ beklenenden düşük: ek respiratuvar alkaloz'; extra.push('respiratuvar alkaloz'); }
    else comp = 'Solunumsal kompanzasyon beklenen aralıkta (PaCO₂ nadiren 55 mmHg’yi aşar)';
  } else if (prim === 'resac') {
    const d = (pco2 - 40) / 10, a = 24 + d, c = 24 + 4 * d;
    out.cards.push(['Beklenen HCO₃⁻', 'akut ' + kgF(a) + ' · kronik ' + kgF(c), 'Ölçülen ' + kgF(hco3)]);
    if (hco3 > c + 2) { comp = 'HCO₃⁻ kronik kompanzasyondan da yüksek: ek metabolik alkaloz'; extra.push('metabolik alkaloz'); }
    else if (hco3 < a - 2) { comp = 'HCO₃⁻ akut kompanzasyondan da düşük: ek metabolik asidoz'; extra.push('metabolik asidoz'); }
    else comp = Math.abs(hco3 - a) <= Math.abs(hco3 - c) ? 'Akut respiratuvar asidoza uyar' : 'Kronik (kompanse) respiratuvar asidoza uyar';
  } else if (prim === 'resalk') {
    const d = (40 - pco2) / 10, a = 24 - 2 * d, c = 24 - 5 * d;
    out.cards.push(['Beklenen HCO₃⁻', 'akut ' + kgF(a) + ' · kronik ' + kgF(c), 'Ölçülen ' + kgF(hco3)]);
    if (hco3 > a + 2) { comp = 'HCO₃⁻ akut kompanzasyondan yüksek: ek metabolik alkaloz'; extra.push('metabolik alkaloz'); }
    else if (hco3 < c - 2) { comp = 'HCO₃⁻ kronik kompanzasyondan da düşük: ek metabolik asidoz'; extra.push('metabolik asidoz'); }
    else comp = Math.abs(hco3 - a) <= Math.abs(hco3 - c) ? 'Akut respiratuvar alkaloza uyar' : 'Kronik respiratuvar alkaloza uyar';
  } else if (prim === 'mix-acid' || prim === 'mix-alk') comp = 'İki bileşen aynı yönde: kompanzasyon yok, pH’ı birlikte bozuyor';
  // 3) İç tutarlılık
  const hh = 6.1 + Math.log10(hco3 / (0.03 * pco2)), dd = Math.abs(hh - ph);
  out.cards.push(['Hesaplanan pH', kgF(hh, 2), dd <= 0.08 ? 'Girilen pH ile uyumlu' : dd <= 0.15 ? 'Sınırda uyum' : 'Uyumsuz: yazım ya da örnek hatası?']);
  if (dd > 0.08) alert('warn', 'Girilen pH, PaCO₂ ve HCO₃⁻ birbiriyle ' + (dd > 0.15 ? 'uyumsuz' : 'sınırda uyumlu') + ' (hesaplanan pH ' + kgF(hh, 2) + '). Değerleri ve aynı örnekten alındığını kontrol edin.');
  // 4) Anyon gap ve delta oranı
  let agTxt = '';
  if (v.na != null && v.cl != null) {
    const ag = v.na - (v.cl + hco3), agc = v.albumin != null ? ag + 2.5 * (R.alb - v.albumin) : ag;
    out.cards.push([v.albumin != null ? 'Anyon gap · düzeltilmiş' : 'Anyon gap', v.albumin != null ? kgF(ag) + ' · ' + kgF(agc) : kgF(ag), v.albumin != null ? 'Albümin ' + kgF(v.albumin) + ' g/dL' : 'Albümin girilirse düzeltilir']);
    if (agc > R.ag) {
      agTxt = 'Yüksek anyon gap metabolik asidoz (laktat, keton, üremi, toksik alkol, salisilat…)';
      if (prim === 'metac') head = head.replace('Metabolik asidoz', 'Yüksek anyon gap metabolik asidoz');
      if (!(prim === 'metac' || prim === 'mix-acid')) extra.push('yüksek AG metabolik asidoz');
      if (hco3 < 24) {
        const dr = (agc - 12) / (24 - hco3);
        const t = dr < 0.4 ? 'normal AG (hiperkloremik) asidoz baskın' : dr < 0.8 ? 'yüksek AG + normal AG asidoz birlikte' : dr <= 2 ? 'saf yüksek AG asidoz' : 'yüksek AG asidoz + metabolik alkaloz (ya da önceden yüksek HCO₃⁻)';
        out.cards.push(['Delta oranı', kgF(dr, 2), t]);
        if (dr < 0.8 && dr >= 0.4) extra.push('normal AG metabolik asidoz');
        if (dr > 2 && prim !== 'metalk') extra.push('metabolik alkaloz');
      } else { out.cards.push(['Delta oranı', '—', 'HCO₃⁻ ≥ 24 iken AG yüksek: eşlik eden metabolik alkaloz']); if (prim !== 'metalk') extra.push('metabolik alkaloz'); }
    } else if (prim === 'metac' || prim === 'mix-acid') { agTxt = 'Normal anyon gap (hiperkloremik) metabolik asidoz: ishal, RTA, fazla serum fizyolojik… İdrar anyon gap’i yardımcı olur'; if (prim === 'metac') head = head.replace('Metabolik asidoz', 'Normal anyon gap metabolik asidoz'); }
    if (v.albumin == null && ag <= R.ag && (prim === 'metac' || prim === 'mix-acid')) alert('warn', 'Albümin girilmedi: hipoalbüminemide anyon gap olduğundan düşük görünür, yüksek AG asidoz gözden kaçabilir.');
  }
  // 5) Osmolalite, DKA / HHS
  const glu = v.glucose, bun = v.ure;
  let effOsm = null;
  if (v.na != null && glu != null) {
    effOsm = 2 * v.na + glu / 18;
    out.cards.push(['Etkin osmolalite', kgF(effOsm) + ' mOsm/kg', bun != null ? 'Hesaplanan (BUN ile) ' + kgF(effOsm + bun / 2.8) : '2 × Na⁺ + glukoz / 18']);
    if (glu > 200) out.cards.push(['Düzeltilmiş Na⁺', kgF(v.na + 1.6 * (glu - 100) / 100) + ' mmol/L', 'Glukoza göre (1,6 / 100 mg/dL; 2,4 ile ' + kgF(v.na + 2.4 * (glu - 100) / 100) + ')']);
  }
  const ket = v.ketone, acidK = ph < 7.3 || hco3 < 18;
  let dka = '';
  if (ket != null && ket >= 3 && acidK) {
    const sev = ph < 7.0 || hco3 < 10 ? 'ağır' : ph < 7.25 || hco3 < 15 ? 'orta' : 'hafif';
    if (glu == null || glu >= 200) { dka = 'DKA ile uyumlu (' + sev + ')' + (glu == null ? ' — glukoz girilmedi; bilinen diyabette glukoz şartı aranmaz' : ''); alert('danger', 'DKA bulguları: ' + sev + ' DKA. Sıvı, insülin ve potasyum kurum protokolüne göre; potasyumu yakın izleyin.'); }
    else { dka = 'Öglisemik DKA olası (glukoz < 200; SGLT2 inhibitörü, gebelik, açlık?)'; alert('danger', 'Ketozis + asidoz glukoz 200 mg/dL altında: öglisemik DKA olası.'); }
    if (v.k != null && v.k < 3.3) alert('danger', 'K⁺ ' + kgF(v.k) + ': DKA’da K⁺ 3,3 mmol/L altındayken insülin, potasyum yerine konmadan başlanmaz (ADA).');
  } else if (ket != null && ket >= 3) dka = 'Ketozis var, asidoz ölçütü yok (pH ≥ 7,30, HCO₃⁻ ≥ 18)';
  if (glu != null && glu >= 600 && effOsm != null && effOsm > 300 && ph >= 7.3 && hco3 >= 15 && (ket == null || ket < 3)) {
    dka = (dka ? dka + ' · ' : '') + 'HHS ile uyumlu'; alert('danger', 'HHS bulguları: ağır hiperglisemi ve yüksek etkin osmolalite' + (ket == null ? ' (keton girilmedi)' : '') + '.');
  } else if (glu != null && glu >= 600 && effOsm != null && effOsm > 300 && ket != null && ket >= 3 && acidK) dka += ' · HHS bileşeni de var (DKA + HHS)';
  if (dka) out.cards.push(['DKA / HHS', dka, '']);
  // 6) Oksijenasyon
  let oxy = '';
  if (!art && v.po2 != null) oxy = 'Venöz / kapiller pO₂ oksijenasyonu göstermez; P/F ve A-a hesaplanmadı';
  if (art && v.po2 != null) {
    if (v.po2 < 60) alert('danger', 'PaO₂ ' + kgF(v.po2, 0) + ' mmHg: ciddi hipoksemi.');
    else if (v.po2 < 80 && (v.fio2 == null || v.fio2 <= 0.21)) alert('warn', 'PaO₂ ' + kgF(v.po2, 0) + ' mmHg: hafif hipoksemi.');
    if (v.fio2 != null) {
      const pf = v.po2 / v.fio2, patm = v.patm || 760, pA = v.fio2 * (patm - 47) - pco2 / 0.8, aa = pA - v.po2;
      oxy = pf <= 100 ? 'Ağır oksijenasyon bozukluğu (P/F ≤ 100)' : pf <= 200 ? 'Orta oksijenasyon bozukluğu (P/F 101–200)' : pf <= 300 ? 'Hafif oksijenasyon bozukluğu (P/F 201–300)' : 'P/F korunmuş (> 300)';
      out.cards.push(['P/F oranı', kgF(pf, 0), oxy.replace(/ \(.*\)$/, '')]);
      const ex = v.age != null ? v.age / 4 + 4 : null;
      out.cards.push(['A-a gradyanı', kgF(aa, 0) + ' mmHg', 'PAO₂ ' + kgF(pA, 0) + (ex != null ? ' · yaşa göre beklenen ≈ ' + kgF(ex, 0) : '')]);
      if (ex != null && aa > ex + 10 && v.fio2 <= 0.4) oxy += ' · A-a gradyanı artmış: V/Q uyumsuzluğu, şant ya da difüzyon bozukluğu';
      else if (ex != null && aa <= ex + 10 && v.po2 < 80 && pco2 > R.pco2[1]) oxy += ' · A-a normal: hipoksemi hipoventilasyonla açıklanır';
      if (v.fio2 > 0.4) oxy += ' · Yüksek FiO₂’de A-a gradyanı doğal olarak artar; P/F daha anlamlı';
      if (pf <= 200) alert(pf <= 100 ? 'danger' : 'warn', 'P/F ' + kgF(pf, 0) + ': ' + (pf <= 100 ? 'ağır' : 'orta') + ' oksijenasyon bozukluğu (ARDS sınıflaması için PEEP ≥ 5 cmH₂O ve klinik ölçütler gerekir).');
    } else oxy = 'FiO₂ girilirse P/F ve A-a gradyanı hesaplanır';
  }
  if (v.so2 != null && art && v.so2 < 90) alert('warn', 'sO₂ %' + kgF(v.so2, 0) + ': düşük oksijen satürasyonu.');
  // 7) Uyarılar
  if (ph < 7.2) alert('danger', 'pH ' + kgF(ph, 2) + ': ağır asidemi.');
  if (ph > 7.6) alert('danger', 'pH ' + kgF(ph, 2) + ': ağır alkalemi.');
  if (pco2 > 60 || (acid && pHi && pco2 > 50)) alert(pco2 > 60 && ph < 7.25 ? 'danger' : 'warn', 'PaCO₂ ' + kgF(pco2, 0) + ' mmHg' + (ph < 7.35 ? ' ve asidemi: hiperkapnik solunum yetmezliği / hipoventilasyon' : ': hiperkapni') + (art ? '' : ' (venöz örnek)') + '.');
  if (v.lactate != null) { if (v.lactate >= 4) alert('danger', 'Laktat ' + kgF(v.lactate) + ' mmol/L: hipoperfüzyon / sepsis açısından acil değerlendirme.'); else if (v.lactate > R.lac) alert('warn', 'Laktat ' + kgF(v.lactate) + ' mmol/L: yüksek; trendle izleyin.'); }
  if (v.k != null) { if (v.k >= 6.5) alert('danger', 'K⁺ ' + kgF(v.k) + ': ağır hiperkalemi (EKG).'); else if (v.k > 5.5) alert('warn', 'K⁺ ' + kgF(v.k) + ': hiperkalemi.'); else if (v.k < 2.5) alert('danger', 'K⁺ ' + kgF(v.k) + ': ağır hipokalemi.'); else if (v.k < 3.0) alert('warn', 'K⁺ ' + kgF(v.k) + ': hipokalemi.'); if (acid && v.k < 3.5) alert('warn', 'Asidemiye rağmen K⁺ düşük: asidoz düzelirken K⁺ daha da düşer.'); }
  if (v.na != null) { if (v.na < 120) alert('danger', 'Na⁺ ' + kgF(v.na, 0) + ': ağır hiponatremi.'); else if (v.na < 130) alert('warn', 'Na⁺ ' + kgF(v.na, 0) + ': hiponatremi.'); else if (v.na >= 160) alert('danger', 'Na⁺ ' + kgF(v.na, 0) + ': ağır hipernatremi.'); else if (v.na > 150) alert('warn', 'Na⁺ ' + kgF(v.na, 0) + ': hipernatremi.'); }
  if (v.ca != null) { if (v.ca < 0.8) alert('danger', 'İyonize Ca²⁺ ' + kgF(v.ca, 2) + ': ağır hipokalsemi.'); else if (v.ca < 1.0) alert('warn', 'İyonize Ca²⁺ ' + kgF(v.ca, 2) + ': hipokalsemi.'); else if (v.ca > 1.4) alert('warn', 'İyonize Ca²⁺ ' + kgF(v.ca, 2) + ': hiperkalsemi.'); }
  if (glu != null) { if (glu < 54) alert('danger', 'Glukoz ' + kgF(glu, 0) + ' mg/dL: ağır hipoglisemi.'); else if (glu < 70) alert('warn', 'Glukoz ' + kgF(glu, 0) + ' mg/dL: hipoglisemi.'); else if (glu >= 400 && !dka) alert('warn', 'Glukoz ' + kgF(glu, 0) + ' mg/dL: belirgin hiperglisemi; keton ve osmolaliteye bakın.'); }
  if (v.hb != null && v.hb < 7) alert('warn', 'Hemoglobin ' + kgF(v.hb) + ' g/dL: belirgin anemi.');
  if (v.cohb != null) { if (v.cohb >= 10) alert(v.cohb >= 25 ? 'danger' : 'warn', 'COHb %' + kgF(v.cohb) + ': karbonmonoksit zehirlenmesi açısından değerlendirin (nabız oksimetresi yanıltır).'); else if (v.cohb > 3) alert('info', 'COHb %' + kgF(v.cohb) + ': sigara içmeyende yüksek.'); }
  if (v.methb != null) { if (v.methb >= 30) alert('danger', 'MetHb %' + kgF(v.methb) + ': ağır methemoglobinemi.'); else if (v.methb >= 10) alert('warn', 'MetHb %' + kgF(v.methb) + ': methemoglobinemi.'); else if (v.methb > 2) alert('info', 'MetHb %' + kgF(v.methb) + ': hafif yüksek.'); }
  if (v.be != null && v.hco3 != null && ((v.be < -5 && hHi) || (v.be > 5 && hLo))) alert('warn', 'BE ile HCO₃⁻ ters yönde: değerleri kontrol edin.');
  if (!art) alert('info', v.sample === 'v' ? 'Venöz örnek: pH ve HCO₃⁻ arteriyele yakındır (pH ≈ 0,03 düşük); pCO₂ 4–5 mmHg yüksektir ve normal venöz pCO₂ hiperkapniyi dışlamaya yarar, değerini tam göstermez.' : 'Kapiller örnek: perfüzyon bozukluğunda arteriyel değerleri yansıtmaz.');
  // Ek bozukluklar başlığa
  let ex = [...new Set(extra)];
  if (ex.includes('yüksek AG metabolik asidoz')) ex = ex.filter((x) => x !== 'metabolik asidoz');
  ex = ex.filter((x) => !head.toLocaleLowerCase('tr').includes(x.toLocaleLowerCase('tr')));
  out.head = head + (ex.length ? ' + ' + ex.join(' + ') : '');
  out.comp = comp; out.ag = agTxt; out.oxy = oxy; out.dka = dka;
  if (out.band === 'ok' && (acid || alk || ex.length || prim)) out.band = 'warn';
  out.steps = [['pH', kgF(ph, 2) + ' · ' + out.status], ['Primer', head], comp ? ['Kompanzasyon', comp] : null, agTxt ? ['Anyon gap', agTxt] : null, oxy ? ['Oksijenasyon', oxy] : null, dka ? ['DKA / HHS', dka] : null].filter(Boolean);
  return out;
}

function kgCompute() {
  const form = $('#kgForm'), el = $('#kgOut');
  if (!form || !el) return;
  const { v, bad } = kgRead();
  if (v.ph == null || v.pco2 == null || v.hco3 == null) {
    KG.res = null; kxFloat(null);
    setHTML(el, html`${bad.length ? html`<div class="kh-res band-warn"><div class="kh-txt">${bad.join(' · ')}</div></div>` : ''}<p class="small muted" style="margin:12px 0 0">Yorum için pH, PaCO₂ ve HCO₃⁻ girin.</p>`);
    return;
  }
  const r = kgAnalyze(v);
  KG.res = r;
  const lv = { danger: 'Kritik', warn: 'Dikkat', info: 'Bilgi' };
  setHTML(el, html`<div class="kh-res band-${r.band}"><div class="kx-kicker">${r.status}</div><div class="kg-head">${r.head}</div>${r.comp ? html`<div class="kh-txt">${r.comp}</div>` : ''}</div>
    ${bad.length ? html`<div class="kh-res band-warn"><div class="kh-txt">Hesaba katılmadı: ${bad.join(' · ')}</div></div>` : ''}
    ${r.alerts.length ? html`<ul class="kg-alerts">${r.alerts.map(([l, t]) => html`<li class="kg-al ${l}"><b>${lv[l]}:</b> ${t}</li>`)}</ul>` : ''}
    <div class="kx-out">${r.cards.map(([a, b, c]) => html`<div class="kx-res"><span>${a}</span><strong>${b}</strong>${c ? html`<em>${c}</em>` : ''}</div>`)}</div>
    <div class="kg-sum"><div class="row wrap" style="justify-content:space-between;gap:8px;align-items:center"><b class="small">Yorum adımları</b>
      <button type="button" class="btn sm" data-act="kg-copy">${icon('copy', 'sm')}<span>Özeti kopyala</span></button></div>
      <dl>${r.steps.map(([a, b]) => html`<dt>${a}</dt><dd>${b}</dd>`)}</dl></div>`);
  kxFloat('#kgOut', r.head, r.band);
  kxHit('kangazi', 'calc');
}
ACT['kg-copy'] = async () => {
  const r = KG.res; if (!r) return;
  const { v } = kgRead();
  const val = [['pH', v.ph, 2], ['PaCO₂', v.pco2, 0], ['HCO₃', v.hco3, 1], ['BE', v.be, 1], ['PaO₂', v.po2, 0], ['Laktat', v.lactate, 1]].filter((x) => x[1] != null).map(([a, b, d]) => a + ' ' + kgF(b, d)).join(', ');
  const t = 'Kan gazı (' + ({ a: 'arteriyel', v: 'venöz', c: 'kapiller' }[v.sample]) + '): ' + val + '\n' + r.steps.map(([a, b]) => a + ': ' + b).join('\n')
    + (r.alerts.length ? '\nUyarılar: ' + r.alerts.filter((x) => x[0] !== 'info').map((x) => x[1]).join(' ') : '') + '\n(Karar desteği; klinik değerlendirme esastır.)';
  toast((await copyText(t)) ? 'Özet kopyalandı' : 'Kopyalanamadı', 'ok');
};
