/* dupcii — Klinik Araçlar (5.0.0)
   Menüde KLİNİK bölümü, ana sayfada tek "Klinik Araçlar" kartı, #/klinik araç ekranı. İlk araç: Doz Hesaplama
   (tek doz, kilo bazlı günlük doz, seyreltme, pompa hızı, infüzyon süresi). Hesaplar tarayıcıda yapılır; hasta bilgisi gönderilmez.
   İlaç hazırlama kayıtları Genel / Hastane / Birim düzeyinde; alt düzey "kurum değişikliği" yapabilir, onaylı sürümler geçmişte durur.
   Sistem yöneticisi panelinde "Klinik" sekmesi: onaylar, kim ekler, genel içerik, kullanım istatistikleri.
   5.1.0: Hesaplayıcılar (skor ve formüller) — klinik-hesap.js yalnız ilk açılışta yüklenir; içerik = hesaplayıcıya kurum notu.
   5.2.0: Karar Rehberi (ilaç / akış / konu kayıtları) — klinik-karar.js; kayda kurum notu ve kurum değişikliği, genel kayıtları içe aktarma.
   5.3.0: Akademi (eğitim videoları: alan › oynatma listesi › YouTube videosu) — klinik-akademi.js; izleme durumu bu cihazda.
   5.4.0: Doz Hesaplama hazır ilaçlar (hazırlama seçici, ilaç bilgi kartı).
   5.5.0: Kan Gazı (asit-baz yorumu tarayıcıda) — klinik-kangazi.js; görüntüden okumayı sistem yöneticisi açar.
   5.6.0: Doz önerileri (tek doz / günlük doz, en yüksek / en düşük tek doz, en hızlı uygulama), mEq ve mL birimleri, tablet;
          Karar Rehberi'nden ilacın ad parçalarıyla açılması.
   5.7.0: Doz Hesaplama yeni düzen: renkli hesap türü sekmeleri, ilaç başlık kartı, yazdıkça öneren ilaç araması, gruplu doz önerisi
          kartları (erişkin / pediatri), renkli form bölümleri, büyük sonuç kartı ve güvenlik kontrolü; telefona tam uyum.
   5.7.1: İlaç baş harfi kutusu Türkçede uygunsuz iki harf oluşturmaz (Amiodaron → “A”). Kan Gazı: kamera ve galeri ayrı düğme, BE normali −3 … +3.
   5.8.0: Telefonda düzen: liste ↔ ayrıntı ayrı ekran (Listeye dön), alan ipuçları dokununca,
          formül / kaynak katlanır, Kan Gazı isteğe bağlı grupları katlanır, canlı sonuçta alt sonuç çubuğu.
   5.14.0: Damar & Enjeksiyon (3B vücut: damar yolu, IM, SC; yaşa göre) — klinik-atlas.js; ana sayfada kendi düğmesi. */
'use strict';

ICON_PATHS.flask = 'M9 3h6 M10 3v6l-5.6 9.7A1.5 1.5 0 0 0 5.7 21h12.6a1.5 1.5 0 0 0 1.3-2.3L14 9V3 M7.2 15h9.6';
ICON_PATHS.calc = 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z M8 7h8 M8 12h1 M12 12h1 M16 12h0 M8 16h1 M12 16h1 M16 16h0';
ICON_PATHS.drop = 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z';
ICON_PATHS.syringe = 'm18 2 4 4 M17 7l3-3 M19 9 8.7 19.3a2 2 0 0 1-2.8 0L4.7 18a2 2 0 0 1 0-2.8L15 5 M9 11l4 4 M5 19l-3 3 M14 4l6 6';
ICON_PATHS.compass = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z m3.5-12.5-2 5-5 2 2-5z';

/** Araçlar: key = modül anahtarı */
const KX_TOOLS = [
  { key: 'doz', name: 'Doz Hesaplama', icon: 'flask', tone: 'violet', desc: 'İlaç hazırlama, seyreltme, infüzyon ve pompa hızı' },
  { key: 'hesap', name: 'Hesaplayıcılar', icon: 'calc', tone: 'sky', desc: 'Skorlar ve formüller: SOFA, GKS, eGFR, Wells…' },
  { key: 'karar', name: 'Karar Rehberi', icon: 'compass', tone: 'amber', desc: 'İlaç ve akış: ne zaman, kaçının, hazırlama, dikkat' },
  { key: 'akademi', name: 'Akademi', icon: 'play', tone: 'rose', desc: 'Eğitim videoları: ventilatör, kan gazı…' },
  { key: 'kangazi', name: 'Kan Gazı', icon: 'drop', tone: 'teal', desc: 'Asit-baz, anyon gap, oksijenasyon, DKA / HHS', noItems: true },
  { key: 'atlas', name: 'Damar & Enjeksiyon', icon: 'syringe', tone: 'rose', desc: '3B vücutta damar yolu, IM ve SC bölgeleri', noItems: true, solo: true }, // kendi sayfası: #/atlas (5.16.0)
];
const KX_SCOPE = { g: 'Genel', h: 'Hastane', t: 'Birim' };
const KX_TONE = { g: 'violet', h: 'sky', t: 'teal' };
const KX = { tool: null, q: '', src: 'all', mode: 'wizard', list: null, sel: null, last: null, hit: {}, prep: null, pick: null, want: null, dix: {}, dapply: false };

function kxTools() { return KX_TOOLS.filter((t) => !t.solo && modOn(t.key)); }
function kxTool(k) { return KX_TOOLS.find((t) => t.key === k); }

ROUTE_MOD.klinik = null;
NM_EXT.routes.klinik = (view, r) => { if (r[1] === 'atlas') { location.replace('#/atlas'); return; } kxPage(view, r[1] || '', r[2] || '', r[3] || ''); };
ROUTE_MOD.atlas = 'atlas';
NM_EXT.routes.atlas = (view) => kxAtlasPage(view);
NM_EXT.nav.push({ sec: 'genel', mod: 'atlas', href: '#/atlas', icon: 'syringe', label: 'Damar & Enjeksiyon', match: (r) => r[0] === 'atlas' });
NM_EXT.homeCards.push({ id: 'klinik', title: 'Klinik Araçlar', icon: 'stethoscope', order: 4, place: 'top', mod: KX_TOOLS.filter((t) => !t.solo).map((t) => t.key), visible: () => kxTools().length > 0, render: (el) => kxHomeCard(el) });
// Damar & Enjeksiyon'a tek dokunuşla giden düğme (yeri ortak ana sayfa düzeninden)
NM_EXT.homeCards.push({ id: 'atlas', title: 'Damar & Enjeksiyon düğmesi', icon: 'syringe', order: 3, place: 'top', mod: 'atlas',
  render: (el) => setHTML(el, html`<a class="card de-home" href="#/atlas"><span class="cat-ico tone-rose" aria-hidden="true">${icon('syringe')}</span><span class="grow" style="min-width:0"><b>Damar & Enjeksiyon</b><span class="small muted ellipsis">Damar yolu · IM · SC</span></span>${icon('chevR', 'sm')}</a>`) });
Object.assign(NM_EXT.audit, {
  'kx.save': 'Klinik içerik yayımladı', 'kx.suggest': 'Klinik içerik önerdi (onay bekliyor)', 'kx.delete': 'Klinik içeriği kaldırdı', 'kx.withdraw': 'Klinik öneriyi geri çekti',
  'kx.approve': 'Klinik öneriyi onayladı', 'kx.reject': 'Klinik öneriyi reddetti',
});
if (typeof SYS_ACT === 'object') SYS_ACT['kx.import'] = 'Klinik içerik içe aktarma';
if (typeof SYS_ACT === 'object') Object.assign(SYS_ACT, { 'kx.cfg': 'Klinik Araçlar ayarı', 'kx.approve': 'Klinik öneri onaylandı', 'kx.reject': 'Klinik öneri reddedildi', 'kx.save': 'Genel klinik içerik', 'kx.delete': 'Klinik içerik kaldırıldı' });

/** Menüde KLİNİK bölümü (posts.js renderNav çağırır) */
function kxNav(r) {
  const tools = kxTools();
  if (!tools.length) return '';
  return html`<div class="nav-sec">${uiSec('@klinik', 'Klinik')}</div>
    ${tools.map((t) => navItem('#/klinik/' + t.key, html`<span class="cat-ico sm tone-${t.tone}">${icon(t.icon)}</span>`, t.name, 0, r[0] === 'klinik' && (r[1] || tools[0].key) === t.key, 'muted'))}`;
}

/* ---------------- Ortak: birim, sayı, sayaç ---------------- */
const KX_UNITS = [['mg', 'mg'], ['mcg', 'mcg'], ['g', 'g'], ['unit', 'ünite'], ['meq', 'mEq'], ['ml', 'mL']];
const kxUnitText = (u) => (u === 'unit' ? 'ünite' : u === 'meq' ? 'mEq' : u === 'ml' ? 'mL' : u);
/** Birim ailesi: mg / mcg / g birbirine çevrilir; ünite, mEq ve mL ayrı ailedir */
const kxFam = (u) => (u === 'unit' || u === 'meq' || u === 'ml' ? u : 'mass');
/** Doz biçiminin birim ailesi (unitkgh → unit, meqh → meq, mlkgmin → ml) */
const kxFmtFam = (f) => (/^(unit|meq|ml)/.exec(f || '') || [0, 'mass'])[1];
function kxToBase(v, u) { return u === 'g' ? v * 1e6 : u === 'mg' ? v * 1000 : v; }
function kxFromBase(v, u) { return u === 'g' ? v / 1e6 : u === 'mg' ? v / 1000 : v; }
function kxFmt(x, d = 2) {
  if (!isFinite(x)) return '–';
  // Yuvarlamada sıfıra düşen küçük değer (ör. 0,0004 mL) “0” görünmesin: 3 anlamlı basamak
  if (x !== 0 && Math.abs(x) < 0.5 * Math.pow(10, -d)) return Number(x.toPrecision(3)).toLocaleString('tr-TR', { maximumSignificantDigits: 3 });
  return Number(x.toFixed(d)).toLocaleString('tr-TR', { maximumFractionDigits: d });
}
function kxNum(v, label, { req = true, pos = true, zero = false } = {}) {
  const s = String(v == null ? '' : v).replace(',', '.').trim();
  if (s === '') { if (req) throw new Error(label + ' girilmeli.'); return null; }
  const x = Number(s);
  if (!isFinite(x)) throw new Error(label + ' sayı olmalı.');
  if (x < 0) throw new Error(label + ' negatif olamaz.');
  if (pos && !zero && x <= 0) throw new Error(label + ' 0’dan büyük olmalı.');
  return x;
}
/** Konsantrasyonu okunur birimle: 1000 mcg/mL üstü mg/mL */
function kxConcText(base, unit) {
  if (unit === 'unit') return kxFmt(base, 3) + ' ünite/mL';
  if (unit === 'meq') return kxFmt(base, 3) + ' mEq/mL';
  if (unit === 'ml') return 'seyreltilmeden (mL olarak)';
  return base >= 1000 ? kxFmt(base / 1000, 3) + ' mg/mL' : kxFmt(base, 2) + ' mcg/mL';
}
/** Kullanım sayacı: açılış dakikada bir, hesaplama 5 sn'de bir */
function kxHit(tool, ev) {
  if (!S.me || S.me.sa_virtual) return;
  const k = tool + ev, gap = ev === 'open' ? 60000 : 5000;
  if (KX.hit[k] && Date.now() - KX.hit[k] < gap) return;
  KX.hit[k] = Date.now();
  api('kx.hit', { tool, ev }).catch(() => {});
}
function kxLastDrug() { try { return localStorage.getItem('nm-kx-last') || ''; } catch (e) { return ''; } }
function kxSetLast(name) { try { localStorage.setItem('nm-kx-last', name); } catch (e) { /* */ } }

/* ---------------- Ana sayfa kartı ---------------- */
function kxHomeCard(el) {
  const tools = kxTools();
  const sub = (t) => (t.key === 'doz' && kxLastDrug() ? 'Son: ' + kxLastDrug() : t.desc);
  setHTML(el, html`<section class="card kx-home" aria-labelledby="kxHomeT">
    <div class="kx-home-head">
      <span class="cat-ico tone-violet" aria-hidden="true">${icon('stethoscope')}</span>
      <div class="grow" style="min-width:0"><h3 id="kxHomeT">Klinik Araçlar</h3><div class="small muted ellipsis">${tools.map((t) => t.name).join(' · ')}</div></div>
      <a class="small kx-all" href="#/klinik">Tümünü aç ${icon('chevR', 'sm')}</a>
    </div>
    <form class="kx-search" data-form="kx-home-q" role="search">${icon('search', 'sm')}<input class="input" name="q" type="search" aria-label="Klinik araçlarda ara" placeholder="${kxHomePh(tools)}" autocomplete="off"></form>
    <div class="kx-tiles">${tools.map((t) => html`<a class="kx-tile" href="#/klinik/${t.key}"><span class="cat-ico tone-${t.tone}" aria-hidden="true">${icon(t.icon)}</span>
      <b>${t.name}</b><span class="tiny kx-tile-sub tone-txt-${t.tone}">${sub(t)}</span></a>`)}</div>
  </section>`);
}
function kxHomePh(tools) {
  const d = tools.some((t) => t.key === 'doz' || t.key === 'karar'), h = tools.some((t) => t.key === 'hesap');
  return d && h ? 'İlaç ya da hesap ara: noradrenalin, SOFA…' : h ? 'Hesap ara: SOFA, eGFR, GKS…' : 'İlaç ara: noradrenalin, midazolam…';
}
/** Ana sayfa araması: eşleşen hesaplayıcı varsa onu açar, yoksa ilaç listesinde arar */
FORMS['kx-home-q'] = async (f) => {
  const q = (formData(f).q || '').trim(), tools = kxTools(), has = (k) => tools.some((t) => t.key === k);
  if (q && has('hesap')) {
    try { await kxLoadHesap(); } catch (e) { /* çevrimdışı: ilaç listesine düş */ }
    const c = typeof khFind === 'function' ? khFind(q) : null;
    if (c || !has('doz')) { if (typeof KH === 'object') KH.q = c ? '' : q; location.hash = '#/klinik/hesap' + (c ? '/' + c.key : ''); return; }
  }
  // Doz Hesaplama kapalıysa ilaç adı Karar Rehberi'nde aranır
  if (!has('doz') && has('karar')) { try { await kxLoadKarar(); KB.q = q; } catch (e) { /* */ } location.hash = '#/klinik/karar'; return; }
  KX.q = q; location.hash = '#/klinik/' + (has('doz') ? 'doz' : ((tools[0] || {}).key || ''));
};
/** Büyük araç dosyaları yalnız gerektiğinde yüklenir (sw.js ilk kullanımda önbelleğe alır) */
const kxLoaded = {};
function kxLoadScript(file, ready, label) {
  if (ready()) return Promise.resolve();
  if (!kxLoaded[file]) {
    kxLoaded[file] = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'assets/js/' + file + '.js?v=' + encodeURIComponent(BOOT.v || '');
      s.onload = () => res();
      s.onerror = () => { kxLoaded[file] = null; s.remove(); rej(new Error(label + ' yüklenemedi. Bağlantınızı kontrol edip yeniden deneyin.')); };
      document.head.appendChild(s);
    });
  }
  return kxLoaded[file];
}
const kxLoadHesap = () => kxLoadScript('klinik-hesap', () => typeof kxHesapMount === 'function', 'Hesaplayıcılar');
const kxLoadKarar = () => kxLoadScript('klinik-karar', () => typeof kxKararMount === 'function', 'Karar Rehberi');
const kxLoadAkademi = () => kxLoadScript('klinik-akademi', () => typeof kxAkademiMount === 'function', 'Akademi');
const kxLoadKg = () => kxLoadScript('klinik-kangazi', () => typeof kxKgMount === 'function', 'Kan Gazı');
const kxLoadAtlas = () => kxLoadScript('klinik-atlas', () => typeof kxAtlasMount === 'function', 'Damar & Enjeksiyon');

/* ---------------- Araç ekranı ---------------- */
async function kxPage(view, key, sub, sub2) {
  const tools = kxTools();
  document.title = 'Klinik Araçlar';
  if (!tools.length) { setHTML(view, html`<div class="card empty"><h3>Klinik Araçlar biriminizde kapalı</h3><p class="small muted">Açılması için sistem yöneticisine başvurun.</p></div>`); return; }
  const tool = kxTool(key) && tools.some((t) => t.key === key) ? key : tools[0].key;
  if (KX.tool !== tool) { KX.tool = tool; KX.sel = null; KX.list = null; }
  setHTML(view, html`<div class="kx-page">
    <div class="page-head kx-phead"><div><div class="kx-kicker">Klinik</div><h1>Klinik Araçlar</h1></div></div>
    ${tools.length > 1 ? html`<div class="seg kx-tabs" role="tablist">${tools.map((t) => html`<a role="tab" class="${t.key === tool ? 'on' : ''}" href="#/klinik/${t.key}" aria-selected="${String(t.key === tool ? 'true' : 'false')}">${t.name}</a>`)}</div>` : ''}
    <div id="kxBody"></div></div>`);
  { const on = $('.kx-tabs a.on'), bar = $('.kx-tabs'); if (on && bar && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2; }
  kxHit(tool, 'open');
  if (tool === 'doz') return kxDozMount($('#kxBody'));
  if (tool === 'hesap' || tool === 'karar' || tool === 'akademi' || tool === 'kangazi') {
    const box = $('#kxBody');
    setHTML(box, html`<div class="card card-pad"><div class="skel" style="height:14px;width:50%"></div></div>`);
    try { await (tool === 'hesap' ? kxLoadHesap() : tool === 'karar' ? kxLoadKarar() : tool === 'kangazi' ? kxLoadKg() : kxLoadAkademi()); } catch (e) { setHTML(box, html`<div class="card card-pad stack"><p class="small">${e.message}</p><div><button class="btn" data-act="reload">Yenile</button></div></div>`); return; }
    if ($('#kxBody') !== box) return;
    if (tool === 'akademi') return kxAkademiMount(box, sub, sub2);
    if (tool === 'kangazi') return kxKgMount(box);
    return tool === 'hesap' ? kxHesapMount(box, sub) : kxKararMount(box, sub);
  }
}

/** Damar & Enjeksiyon: Klinik Araçlar'dan ayrı sayfa (5.16.0) */
async function kxAtlasPage(view) {
  document.title = 'Damar & Enjeksiyon';
  setHTML(view, html`<div class="kx-page"><div class="page-head kx-phead"><div><a class="small sys-back" href="#/">${icon('chevL', 'sm')}Ana sayfa</a><h1>${uiL('#/atlas', 'Damar & Enjeksiyon')}</h1></div></div><div id="kxBody"><div class="card card-pad"><div class="skel" style="height:14px;width:50%"></div></div></div></div>`);
  kxHit('atlas', 'open');
  const box = $('#kxBody');
  try { await kxLoadAtlas(); } catch (e) { setHTML(box, html`<div class="card card-pad stack"><p class="small">${e.message}</p><div><button class="btn" data-act="reload">Yenile</button></div></div>`); return; }
  if ($('#kxBody') === box) kxAtlasMount(box);
}

/* ================= Doz Hesaplama ================= */
const KX_ROUTES = [['IV', 'IV'], ['IM', 'IM'], ['SC', 'SC'], ['IO', 'IO'], ['PO', 'PO / enteral'], ['IN', 'İntranazal'], ['INH', 'Nebül / inhaler']];
const KX_FORMATS = [['mcgkgmin', 'mcg/kg/dk'], ['mcgkgh', 'mcg/kg/saat'], ['mgkgmin', 'mg/kg/dk'], ['mgkgh', 'mg/kg/saat'], ['unitkgmin', 'ünite/kg/dk'], ['unitkgh', 'ünite/kg/saat'], ['mcgmin', 'mcg/dk'], ['mgmin', 'mg/dk'], ['unitmin', 'ünite/dk'], ['mgh', 'mg/saat'], ['mcgh', 'mcg/saat'], ['unith', 'ünite/saat'],
  ['meqh', 'mEq/saat'], ['meqkgh', 'mEq/kg/saat'], ['mlh', 'mL/saat'], ['mlkgh', 'mL/kg/saat'], ['mlkgmin', 'mL/kg/dk']];
const KX_ALL_FORMATS = KX_FORMATS.concat([['mgkg', 'mg/kg (tek doz)'], ['mcgkg', 'mcg/kg (tek doz)'], ['mg', 'mg (sabit doz)']]);
const kxFmtLabel = (f) => (KX_ALL_FORMATS.find((x) => x[0] === f) || [f, f])[1];

/** Hesap türleri: alanlar ve hesap. Sonuç { cards: [[etiket, değer, not, sınıf]], copy, warn: [], danger: [] } */
const KX_MODES = [
  { id: 'wizard', name: 'Tek doz', desc: 'Ampul / flakon bilgisinden çekilecek mL, gereken ampul, uygulama noktası ve uygulama hızı.',
    formula: 'Konsantrasyon = stok miktarı / stok hacmi · Çekilecek mL = hedef doz / konsantrasyon · Ampul = mL / ampul hacmi',
    fields: [
      { id: 'doseMode', label: 'Doz tipi', opts: [['fixed', 'Sabit tek doz'], ['perKg', 'Kilo başına tek doz']] },
      { id: 'dose', label: 'İstenen doz', ph: '5' }, { id: 'doseUnit', label: 'Doz birimi', opts: KX_UNITS },
      { id: 'weight', label: 'Hasta kilosu (kg)', ph: '70', note: 'Kilo başına dozda gerekir' },
      { id: 'stockAmount', label: 'Ampul / flakon içeriği', ph: '10', drug: 'stock_amount' }, { id: 'stockUnit', label: 'Stok birimi', opts: KX_UNITS, drug: 'stock_unit' },
      { id: 'stockVol', label: 'Ampul / flakon hacmi (mL)', ph: '2', drug: 'stock_vol' },
      { id: 'route', label: 'Uygulama yolu', opts: KX_ROUTES }, { id: 'maxSite', label: 'Bir noktaya en çok (mL)', ph: 'IM 3 · SC 1', note: 'IM / SC; boşsa IM 3, SC 1 mL', opt: true },
      { id: 'pushTime', label: 'Uygulama süresi (dk)', ph: '2', note: 'Boş bırakılırsa hız hesaplanmaz', opt: true }],
    calc(v) {
      if (kxFam(v.doseUnit) !== kxFam(v.stockUnit)) throw new Error('Doz birimi ile stok birimi uyumsuz: ünite ile mg / mcg karıştırılamaz.');
      const amt = kxNum(v.stockAmount, 'Ampul / flakon içeriği'), vol = kxNum(v.stockVol, 'Ampul / flakon hacmi');
      const dose = kxNum(v.dose, 'İstenen doz');
      const wt = v.doseMode === 'perKg' ? kxNum(v.weight, 'Hasta kilosu') : 1;
      const conc = kxToBase(amt, v.stockUnit) / vol, target = kxToBase(dose * wt, v.doseUnit), draw = target / conc, amps = draw / vol;
      const split = v.route === 'IM' || v.route === 'SC';
      const max = kxNum(v.maxSite, 'Bir noktaya en çok', { req: false }) || (v.route === 'SC' ? 1 : 3);
      const sites = split ? Math.max(1, Math.ceil(draw / max - 1e-9)) : 1;
      const push = kxNum(v.pushTime, 'Uygulama süresi', { req: false, zero: true });
      const tu = kxUnitText(v.stockUnit), solid = kxSolid(), mlF = v.stockUnit === 'ml';
      const goal = ['Hedef toplam doz', kxFmt(kxFromBase(target, v.stockUnit), 4) + ' ' + tu, v.doseMode === 'perKg' ? kxFmt(dose, 4) + ' ' + kxUnitText(v.doseUnit) + '/kg × ' + kxFmt(wt, 1) + ' kg' : 'Sabit doz'];
      const r = solid ? { cards: [
        ['Tablet / kapsül', kxFmt(amps, 2) + ' adet', kxFmt(amt, 4) + ' ' + tu + ' gücünde', 'primary'], goal, ['Uygulama yolu', v.route, '']],
      copy: `Hedef ${kxFmt(kxFromBase(target, v.stockUnit), 4)} ${tu}; ${kxFmt(amps, 2)} tablet (${kxFmt(amt, 4)} ${tu}); ${v.route}`, warn: [], danger: [] } : { cards: [
        [mlF ? 'Verilecek hacim' : 'Çekilecek hacim', kxFmt(draw, 3) + ' mL', mlF ? 'Üründen verilecek hacim' : 'Stoktan enjektöre çekilecek hacim', 'primary'],
        goal,
        [mlF ? 'Gereken ünite / torba' : 'Gereken ampul / flakon', kxFmt(amps, 2) + ' adet', (mlF ? 'Tam ünite / torba olarak: ' : 'Tam ampul olarak: ') + Math.ceil(amps - 1e-9) + ' adet'],
        mlF ? ['Ünite / torba hacmi', kxFmt(vol, 1) + ' mL', ''] : ['Stok konsantrasyonu', kxConcText(conc, v.stockUnit), ''],
        split ? ['Uygulama noktası', sites + ' nokta', v.route + ' · nokta başına ' + kxFmt(draw / sites, 2) + ' mL (en çok ' + kxFmt(max, 1) + ' mL)'] : ['Uygulama yolu', v.route, ''],
        ['Uygulama hızı', push ? kxFmt(draw / push, 3) + ' mL/dk' : '—', push ? kxFmt(push, 1) + ' dakikada' + (push >= 10 ? ' · ' + kxFmt(draw / push * 60, 1) + ' mL/saat' : '') : 'Süre girilmedi; hız hesaplanmadı']],
      copy: `Hedef ${kxFmt(kxFromBase(target, v.stockUnit), 4)} ${tu}; ${mlF ? 'verilecek' : 'çekilecek'} ${kxFmt(draw, 3)} mL; ${kxFmt(amps, 2)} ${mlF ? 'ünite/torba' : 'ampul/flakon'}; ${split ? sites + ' nokta ' : ''}(${v.route})`, warn: [], danger: [] };
      // İlacın kayıtlı tek doz aralığıyla karşılaştırma için (mg/kg, mcg/kg, sabit mg…)
      r.dose = dose; r.format = v.doseMode === 'perKg' ? v.doseUnit + 'kg' : v.doseUnit;
      if (!solid && draw < 0.1) r.warn.push('Çekilecek hacim 0,1 mL’den az: doğru ölçmek için önce seyreltin.');
      // Çok ampul uyarısı: ilacın doz önerisinin aralığındaysa gösterilmez (ör. dantrolen, levetirasetam)
      if (solid ? amps > 4 : draw > vol * 3) r.many = solid ? 'Gereken tablet sayısı 4’ten fazla. Dozu ve tablet gücünü kontrol edin.' : 'Gereken hacim 3 ampul / flakon hacminden fazla. Dozu, stok birimini ve ampul hacmini kontrol edin.';
      return r;
    } },
  { id: 'daily', name: 'Günlük doz', desc: 'mg/kg/gün gibi dozu günlük toplam, tek doz ve mL/doz olarak verir.',
    formula: 'Günlük doz = doz/kg/gün × kg · Tek doz = günlük doz / doz sayısı · mL/doz = tek doz / konsantrasyon',
    fields: [
      { id: 'dose', label: 'Günlük doz (kg başına)', ph: '20' }, { id: 'doseUnit', label: 'Doz birimi', opts: KX_UNITS },
      { id: 'weight', label: 'Hasta kilosu (kg)', ph: '70' }, { id: 'dosesPerDay', label: 'Günde kaç doz', ph: '4' },
      { id: 'stockAmount', label: 'Ampul / flakon içeriği', ph: '100', drug: 'stock_amount' }, { id: 'stockUnit', label: 'Stok birimi', opts: KX_UNITS, drug: 'stock_unit' },
      { id: 'stockVol', label: 'Ampul / flakon hacmi (mL)', ph: '10', drug: 'stock_vol' }],
    calc(v) {
      if (kxFam(v.doseUnit) !== kxFam(v.stockUnit)) throw new Error('Doz birimi ile stok birimi uyumsuz.');
      const amt = kxNum(v.stockAmount, 'Ampul / flakon içeriği'), vol = kxNum(v.stockVol, 'Ampul / flakon hacmi');
      const wt = kxNum(v.weight, 'Hasta kilosu'), d = kxNum(v.dose, 'Günlük doz'), n = kxNum(v.dosesPerDay, 'Günde doz sayısı');
      if (n !== Math.round(n) || n > 24) throw new Error('Günde doz sayısı 1–24 arasında tam sayı olmalı.');
      const conc = kxToBase(amt, v.stockUnit) / vol, daily = kxToBase(d * wt, v.doseUnit), per = daily / n, tu = kxUnitText(v.stockUnit);
      return { cards: [
        ['Günlük toplam', kxFmt(kxFromBase(daily, v.stockUnit), 3) + ' ' + tu, '', 'primary'],
        ['Tek doz', kxFmt(kxFromBase(per, v.stockUnit), 3) + ' ' + tu, '', 'primary'],
        ['mL / doz', kxFmt(per / conc, 3) + ' mL', ''],
        ['Günlük toplam hacim', kxFmt(daily / conc, 2) + ' mL', ''],
        ['Doz aralığı', kxFmt(24 / n, 1) + ' saatte bir', '']],
      copy: `Günlük ${kxFmt(kxFromBase(daily, v.stockUnit), 3)} ${tu}; tek doz ${kxFmt(kxFromBase(per, v.stockUnit), 3)} ${tu} = ${kxFmt(per / conc, 3)} mL; ${kxFmt(24 / n, 1)} saatte bir`,
      warn: ['Günlük en yüksek doz, yaş, böbrek ve karaciğer işlevi ayrıca kontrol edilmelidir.'], danger: [] };
    } },
  { id: 'dilution', name: 'Seyreltme', desc: 'Çekilen hacimden son konsantrasyonu ya da hedef konsantrasyondan çekilecek hacmi verir.',
    formula: 'C1 × V1 = C2 × V2 · Eklenecek sıvı = son hacim − çekilen stok hacmi',
    fields: [
      { id: 'dmode', label: 'Hesap', opts: [['knownDraw', 'Çekilen hacimden son konsantrasyon'], ['targetConc', 'Hedef konsantrasyondan çekilecek hacim']] },
      { id: 'stockAmount', label: 'Stok içeriği', ph: '100', drug: 'stock_amount' }, { id: 'stockUnit', label: 'Stok birimi', opts: KX_UNITS, drug: 'stock_unit' },
      { id: 'stockVol', label: 'Stok hacmi (mL)', ph: '10', drug: 'stock_vol' },
      { id: 'drawVol', label: 'Çekilen stok hacmi (mL)', ph: '2', note: 'İlk hesapta', opt: true },
      { id: 'targetConc', label: 'Hedef konsantrasyon (stok birimi/mL)', ph: '1', note: 'İkinci hesapta', opt: true },
      { id: 'finalVol', label: 'Son toplam hacim (mL)', ph: '50', drug: 'mix_vol' }],
    calc(v) {
      const amt = kxNum(v.stockAmount, 'Stok içeriği'), vol = kxNum(v.stockVol, 'Stok hacmi'), fv = kxNum(v.finalVol, 'Son toplam hacim');
      const conc = kxToBase(amt, v.stockUnit) / vol, tu = kxUnitText(v.stockUnit);
      if (v.dmode === 'knownDraw') {
        const draw = kxNum(v.drawVol, 'Çekilen stok hacmi');
        if (draw > fv) throw new Error('Çekilen hacim son toplam hacimden büyük olamaz.');
        const drug = draw * conc, fc = drug / fv;
        return { cards: [['Eklenecek sıvı', kxFmt(fv - draw, 2) + ' mL', '', 'primary'], ['Son konsantrasyon', kxConcText(fc, v.stockUnit), '', 'primary'],
          ['Toplam ilaç', kxFmt(kxFromBase(drug, v.stockUnit), 3) + ' ' + tu, ''], ['Seyreltme oranı', kxFmt(fv / draw, 2) + ' kat', '']],
        copy: `${kxFmt(draw, 2)} mL stok + ${kxFmt(fv - draw, 2)} mL sıvı = ${kxFmt(fv, 1)} mL; son konsantrasyon ${kxConcText(fc, v.stockUnit)}`, warn: [], danger: [] };
      }
      const target = kxNum(v.targetConc, 'Hedef konsantrasyon'), tb = kxToBase(target, v.stockUnit), draw = (tb * fv) / conc;
      if (draw > fv) throw new Error('Bu hedef için gereken stok hacmi son hacimden büyük. Hedefi ya da son hacmi değiştirin.');
      return { cards: [['Çekilecek stok', kxFmt(draw, 3) + ' mL', '', 'primary'], ['Eklenecek sıvı', kxFmt(fv - draw, 2) + ' mL', '', 'primary'],
        ['Hedef konsantrasyon', kxFmt(target, 4) + ' ' + tu + '/mL', ''], ['Toplam ilaç', kxFmt(kxFromBase(draw * conc, v.stockUnit), 3) + ' ' + tu, '']],
      copy: `Çekilecek stok ${kxFmt(draw, 3)} mL + ${kxFmt(fv - draw, 2)} mL sıvı; hedef ${kxFmt(target, 4)} ${tu}/mL`, warn: ['Hedef konsantrasyon ilacın geçimliliği ve uygun seyrelticiyle uyumlu olmalıdır.'], danger: [] };
    } },
  { id: 'pump', name: 'Pompa hızı', desc: 'Hedef dozdan mL/saat ya da mevcut mL/saatten verilen dozu hesaplar.',
    formula: 'Konsantrasyon = hazırlanan ilaç / son hacim · mL/saat = saatlik ilaç / konsantrasyon · Ters hesap: mL/saat × konsantrasyon',
    fields: [
      { id: 'direction', label: 'Hesap yönü', opts: [['doseToRate', 'Hedef dozdan mL/saat'], ['rateToDose', 'mL/saatten verilen doz']] },
      { id: 'doseFormat', label: 'Doz biçimi', opts: KX_FORMATS, drug: 'dose_format' },
      { id: 'target', label: 'Hedef doz', ph: '0,1', note: 'Hedef dozdan hesapta', opt: true },
      { id: 'rate', label: 'Mevcut hız (mL/saat)', ph: '5', note: 'Ters hesapta', opt: true },
      { id: 'weight', label: 'Hasta kilosu (kg)', ph: '70', note: 'kg içeren biçimlerde', opt: true },
      { id: 'drugAmount', label: 'Hazırlanan ilaç miktarı', ph: '4', drug: 'mix_amount' }, { id: 'drugUnit', label: 'İlaç birimi', opts: KX_UNITS, drug: 'mix_unit' },
      { id: 'finalVol', label: 'Son toplam hacim (mL)', ph: '50', drug: 'mix_vol' }, { id: 'dropFactor', label: 'Damla faktörü (damla/mL)', value: '20' }],
    calc(v) {
      const f = v.doseFormat, perKg = f.includes('kg');
      const ff = kxFmtFam(f);
      if (ff !== kxFam(v.drugUnit)) throw new Error(ff === 'mass' ? (v.drugUnit === 'unit' ? 'mg / mcg bazlı doz için ilaç birimi ünite olamaz.' : 'mg / mcg bazlı doz için ilaç birimi mg, mcg ya da g olmalı.') : (ff === 'unit' ? 'Ünite' : kxUnitText(ff)) + ' bazlı doz için ilaç birimi ' + kxUnitText(ff) + ' olmalı.');
      const amt = kxNum(v.drugAmount, 'Hazırlanan ilaç miktarı'), fv = kxNum(v.finalVol, 'Son toplam hacim'), drop = kxNum(v.dropFactor, 'Damla faktörü');
      const pp = kxPrepCalc();
      if (pp && Math.abs(kxToBase(amt, v.drugUnit) - kxToBase(pp.amount, pp.unit)) < 1e-9 * kxToBase(pp.amount, pp.unit) && fv < pp.drugVol - 1e-9) throw new Error('Son toplam hacim, çekilen ilacın hacminden (' + kxFmt(pp.drugVol, 2) + ' mL) küçük olamaz.');
      const wt = perKg ? kxNum(v.weight, 'Hasta kilosu') : 1;
      const conc = kxToBase(amt, v.drugUnit) / fv;
      const mult = f.endsWith('min') ? 60 : 1; // dakikalık doz saatliğe
      const toBase = (x) => (f.startsWith('mg') ? x * 1000 : x); // mg → mcg; mcg ve ünite aynı
      const fromBase = (x) => (f.startsWith('mg') ? x / 1000 : x);
      const du = kxUnitText(v.drugUnit);
      const r = { warn: ['Titrasyon hedefi, izlem ve en düşük / en yüksek doz ilaca göre ayrıca kontrol edilmelidir.'], danger: [] };
      let rate, hourly, dose;
      if (v.direction === 'doseToRate') {
        dose = kxNum(v.target, 'Hedef doz');
        hourly = toBase(dose * wt * mult); rate = hourly / conc;
        r.cards = [['Pompa hızı', kxFmt(rate, 2) + ' mL/saat', '', 'primary'], ['Damla karşılığı', kxFmt(rate * drop / 60, 0) + ' damla/dk', 'Yaklaşık; sete göre değişir'],
          ['Saatlik ilaç', kxFmt(kxFromBase(hourly, v.drugUnit), 3) + ' ' + du + '/saat', ''], ['Konsantrasyon', kxConcText(conc, v.drugUnit), ''],
          ['1 mL/saat karşılığı', kxFmt(fromBase(conc) / wt / mult, 4) + ' ' + kxFmtLabel(f), ''], ['Torba / enjektör süresi', rate > 0 ? kxFmt(fv / rate, 1) + ' saat' : '—', kxFmt(fv, 1) + ' mL']];
        r.copy = `${kxFmt(dose, 4)} ${kxFmtLabel(f)} → ${kxFmt(rate, 2)} mL/saat (${kxFmt(amt, 3)} ${du} / ${kxFmt(fv, 1)} mL)`;
        if (rate > 999 && v.drugUnit !== 'ml') r.danger.push('Hesaplanan hız çok yüksek. Konsantrasyonu, dozu ve birimi kontrol edin.'); // mL ile dozlanan üründe (ör. lipid) yüksek hız beklenir
        else if (rate > 0 && rate < 0.1) r.danger.push('Hız 0,1 mL/saat’in altında: çoğu pompa bunu veremez. Daha seyreltik hazırlayın.');
        else if (rate < 0.5) r.warn.push('Çok düşük hız (0,5 mL/saat altı): akış düzensiz olabilir; daha seyreltik hazırlamayı düşünün.');
      } else {
        rate = kxNum(v.rate, 'Mevcut hız', { zero: true });
        hourly = rate * conc; dose = fromBase(hourly) / wt / mult;
        r.cards = [['Verilen doz', kxFmt(dose, 4) + ' ' + kxFmtLabel(f), kxFmt(rate, 2) + ' mL/saat hızda', 'primary'], ['Saatlik ilaç', kxFmt(kxFromBase(hourly, v.drugUnit), 3) + ' ' + du + '/saat', ''],
          ['Konsantrasyon', kxConcText(conc, v.drugUnit), ''], ['Damla karşılığı', kxFmt(rate * drop / 60, 0) + ' damla/dk', ''],
          ['Torba / enjektör süresi', rate > 0 ? kxFmt(fv / rate, 1) + ' saat' : '—', kxFmt(fv, 1) + ' mL']];
        r.copy = `${kxFmt(rate, 2)} mL/saat → ${kxFmt(dose, 4)} ${kxFmtLabel(f)}`;
      }
      r.dose = dose; r.format = f;
      return r;
    } },
  { id: 'infusion', name: 'İnfüzyon süresi', desc: 'Toplam hacim ve süreden mL/saat, mL/dk ve damla/dk; içindeki ilacın saatlik miktarı.',
    formula: 'mL/saat = hacim / süre · damla/dk = mL/saat × damla faktörü / 60',
    fields: [
      { id: 'volume', label: 'Toplam hacim (mL)', ph: '100' }, { id: 'duration', label: 'Süre', ph: '30' },
      { id: 'durationUnit', label: 'Süre birimi', opts: [['min', 'dakika'], ['h', 'saat']] }, { id: 'dropFactor', label: 'Damla faktörü (damla/mL)', value: '20' },
      { id: 'drugAmount', label: 'İçindeki ilaç (isteğe bağlı)', ph: '0', opt: true }, { id: 'drugUnit', label: 'İlaç birimi', opts: KX_UNITS }],
    calc(v) {
      const vol = kxNum(v.volume, 'Toplam hacim'), dur = kxNum(v.duration, 'Süre'), drop = kxNum(v.dropFactor, 'Damla faktörü');
      const h = v.durationUnit === 'min' ? dur / 60 : dur, mlh = vol / h;
      const amt = kxNum(v.drugAmount, 'İçindeki ilaç', { req: false, zero: true }) || 0;
      const hourly = amt ? (kxToBase(amt, v.drugUnit) / vol) * mlh : 0;
      return { cards: [['Hız', kxFmt(mlh, 2) + ' mL/saat', '', 'primary'], ['mL/dk', kxFmt(mlh / 60, 3) + ' mL/dk', ''], ['Damla', kxFmt(mlh * drop / 60, 0) + ' damla/dk', 'Sete göre yaklaşık'],
        ['Saatlik ilaç', amt ? kxFmt(kxFromBase(hourly, v.drugUnit), 3) + ' ' + kxUnitText(v.drugUnit) + '/saat' : 'İlaç girilmedi', ''], ['Toplam süre', kxFmt(h, 2) + ' saat', '']],
      copy: `${kxFmt(vol, 1)} mL / ${kxFmt(h, 2)} saat = ${kxFmt(mlh, 2)} mL/saat, ${kxFmt(mlh * drop / 60, 0)} damla/dk`, warn: [], danger: [] };
    } },
];
const kxMode = () => KX_MODES.find((m) => m.id === KX.mode) || KX_MODES[0];
/* ---- 5.7.0 görünüm: hesap türü simgeleri, form alan grupları, ilaç grubu rengi ---- */
const KX_MODE_UI = { wizard: ['pill', 'teal'], daily: ['calendar', 'violet'], pump: ['timer', 'sky'], dilution: ['layers', 'amber'], infusion: ['clock', 'emerald'] };
const KX_FG = { direction: 'how', dmode: 'how', weight: 'pt', doseMode: 'dose', dose: 'dose', doseUnit: 'dose', dosesPerDay: 'dose', doseFormat: 'dose', target: 'dose', rate: 'dose',
  stockAmount: 'drug', stockUnit: 'drug', stockVol: 'drug', drugAmount: 'drug', drugUnit: 'drug', finalVol: 'drug', drawVol: 'drug', targetConc: 'drug',
  route: 'adm', maxSite: 'adm', pushTime: 'adm', dropFactor: 'adm', volume: 'adm', duration: 'adm', durationUnit: 'adm' };
const KX_GROUPS = { how: ['Hesap', 'teal', 'sliders'], pt: ['Hasta', 'sky', 'user'], dose: ['Doz', 'violet', 'pill'], drug: ['Ampul / flakon', 'amber', 'layers'], adm: ['Uygulama', 'slate', 'clock'] };
const KX_GLABEL = { dilution: { drug: 'Stok ve seyreltme' }, pump: { drug: 'Hazırlanan karışım' }, infusion: { drug: 'İçindeki ilaç (isteğe bağlı)', adm: 'Sıvı ve süre' } };
const KX_GTONE = [[/vazopres|inotrop|resüsit|kanama|kan ürün|antitrombo|antikoag/, 'rose'], [/aritmi/, 'violet'], [/sedasyon|rsi|havayolu|analjez|antiepilep/, 'indigo'],
  [/elektrolit|metabolik|osmotik|endokrin|kortiko/, 'amber'], [/antibiyo|antiemet|gastro/, 'emerald'], [/antidot|solunum|antihist|diüret/, 'sky']];
function kxTone(g) { const s = trLower(g || ''); if (!s) return 'slate'; const t = KX_GTONE.find(([re]) => re.test(s)); return t ? t[1] : 'teal'; }
/** İki harf Türkçede uygunsuz bir sözcük ya da kısaltma oluşturuyorsa (ör. Amiodaron → “Am”) yalnız ilk harf gösterilir */
const KX_INIT_BAD = new Set(['am', 'aq', 'mk', 'oç', 'sg', 'sk', 'gt']);
function kxInit(t) {
  const s = String(t || '').replace(/^[^A-Za-zÇĞİÖŞÜçğıöşü]+/, '');
  if (!s) return '?';
  const a = s.charAt(0).toLocaleUpperCase('tr-TR'), b = (s.charAt(1) || '').toLocaleLowerCase('tr-TR');
  return KX_INIT_BAD.has((a + b).toLocaleLowerCase('tr-TR')) ? a : a + b;
}
/* ---- Telefonda düzen (5.8.0) ----
   Liste ve ayrıntı ayrı ekran: bir kayıt seçilince liste gizlenir, ayrıntının başında “Listeye dön” düğmesi çıkar (yalnız ≤ 900 px).
   Canlı hesaplarda sonuç ekranın dışındaysa altta küçük sonuç çubuğu: dokununca sonuca kayar. */
const kxMobile = () => matchMedia('(max-width: 900px)').matches;
function kxPicked(id, on) { const m = $('#' + id), g = m && m.closest('.kx-grid'); if (g) g.classList.toggle('kx-picked', !!on); }
function kxBackHtml(t, label) { return html`<button type="button" class="kx-back" data-act="kx-back" data-t="${t}">${icon('chevL', 'sm')}<span>${label}</span></button>`; }
ACT['kx-back'] = (el) => {
  const t = el.dataset.t;
  if (t === 'hesap' && typeof KH === 'object') { KH.sel = null; try { history.replaceState(null, '', '#/klinik/hesap'); } catch (e) { /* */ } khMainRender(); khSideRender(); }
  else if (t === 'karar' && typeof KB === 'object') { KB.sel = null; try { history.replaceState(null, '', '#/klinik/karar'); } catch (e) { /* */ } kbMainRender(); kbSideRender(); }
  else if (t === 'doz') { KX.sel = null; KX.prep = null; kxCalcRender(kxKeep()); kxLibRender(); }
  kxFloat(null);
  window.scrollTo(0, 0);
};
let kxFloatObs = null;
function kxFloat(outSel, text, band) {
  let f = $('#kxFloat');
  if (kxFloatObs) { kxFloatObs.disconnect(); kxFloatObs = null; }
  const out = outSel && $(outSel), page = $('.kx-page');
  if (!out || !text || !page || !kxMobile() || typeof IntersectionObserver !== 'function') { if (f) f.remove(); return; }
  if (!f) { f = document.createElement('button'); f.type = 'button'; f.id = 'kxFloat'; f.className = 'kx-float hidden'; page.appendChild(f); }
  f.dataset.band = band || 'info';
  setHTML(f, html`<span class="kx-float-k">Sonuç</span><b class="ellipsis">${text}</b>${icon('chevD', 'sm')}`);
  f.onclick = () => out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  kxFloatObs = new IntersectionObserver((es) => { for (const e of es) f.classList.toggle('hidden', e.isIntersecting || e.boundingClientRect.top < 0); });
  kxFloatObs.observe(out);
}

/** Ampul / tablet kısa yazımı: “1 mg / 1 mL”, “500 mg tablet” */
function kxStockTxt(d) { return d.pro && d.pro.solid ? kxFmt(d.stock_amount, 4) + ' ' + kxUnitText(d.stock_unit) + ' tablet' : kxFmt(d.stock_amount, 4) + ' ' + kxUnitText(d.stock_unit) + ' / ' + kxFmt(d.stock_vol, 2) + ' mL'; }

async function kxDozMount(box) {
  setHTML(box, html`<div class="kx-grid kxb">
    <section class="card card-pad kx-calc" id="kxCalc"></section>
    <aside class="stack kx-side" id="kxSide"><div class="card card-pad"><div class="skel" style="height:14px;width:60%"></div></div></aside></div>`);
  kxCalcRender();
  await kxLibLoad();
}

function kxField(f, val) {
  const v = val != null ? val : (f.value || '');
  return html`<label class="field kx-f ${f.id === 'weight' ? 'kxb-key' : ''} ${f.opts && f.opts.length && f.opts.some((o) => o[1].length > 14) ? 'kxb-wide' : ''}"><span class="small">${f.label}</span>
    ${f.opts ? html`<select class="select" name="${f.id}">${f.opts.map(([k, l]) => html`<option value="${k}" ${String(v) === k ? 'selected' : ''}>${l}</option>`)}</select>`
    : html`<input class="input" name="${f.id}" inputmode="decimal" autocomplete="off" placeholder="${f.ph ? 'örn. ' + f.ph : ''}" value="${v}">`}
    ${f.note ? html`<span class="tiny faint">${f.note}</span>` : ''}</label>`;
}

function kxCalcRender(keep) {
  const box = $('#kxCalc');
  if (!box) return;
  const m = kxMode(), d = KX.sel ? KX.sel.data : null;
  const prev = keep || {};
  // Hazır ilaçta seçili hazırlama (form · güç · adet · final hacim) karışımı belirler; elle girilmiş eski değerin önüne geçer
  const pp = m.id === 'pump' ? kxPrepCalc() : null;
  const val = (f) => {
    if (pp && f.drug === 'mix_amount') return kxNumTxt(pp.amount);
    if (pp && f.drug === 'mix_unit') return pp.unit;
    if (pp && f.drug === 'mix_vol') return kxNumTxt(pp.vol);
    if (prev[f.id] != null && prev[f.id] !== '') return prev[f.id];
    if (!d || !f.drug) return null;
    if (f.drug === 'mix_unit') return d.mix_unit || d.stock_unit;
    if (f.drug === 'dose_format') return d.dose_format && KX_FORMATS.some((x) => x[0] === d.dose_format) ? d.dose_format : null;
    return d[f.drug] != null ? String(d[f.drug]).replace('.', ',') : null;
  };
  // Hazır ilaçta hedef doz boşsa önerilen başlangıç dozu
  if (d && d.pro && d.pro.dose_def != null && m.id === 'pump' && prev.target == null) prev.target = kxNumTxt(d.pro.dose_def);
  // Tek doz / günlük doz önerisi: ilaç, hesap türü ya da öneri değişince forma yüklenir (kilo korunur)
  const DL = m.id === 'wizard' || m.id === 'daily' ? kxDoses(m.id) : [], di = kxDoseIx(m.id), dps = di >= 0 ? DL[di] : null;
  if (dps && KX.dapply) Object.assign(prev, kxDoseVals(dps));
  KX.dapply = false;
  const gl = KX_GLABEL[m.id] || {}, order = m.id === 'infusion' ? ['how', 'pt', 'dose', 'adm', 'drug'] : ['how', 'pt', 'dose', 'drug', 'adm'];
  const srch = html`<div class="kxb-ac"><label class="kx-search">${icon('search', 'sm')}<input class="input" type="search" id="kxAc" data-input="kx-ac" role="combobox" aria-expanded="false" aria-controls="kxAcL" aria-autocomplete="list" aria-label="İlaç ara" placeholder="${KX.sel ? 'Başka ilaç ara' : 'İlaç adı ya da grubu yazın'}" autocomplete="off"></label>
    <div class="kxb-acl hidden" id="kxAcL" role="listbox" aria-label="İlaç önerileri"></div></div>`;
  setHTML(box, html`<div class="kx-modes kxb-tabs" role="tablist" aria-label="Hesap türü">${KX_MODES.map((x) => html`<button type="button" role="tab" aria-selected="${String(x.id === m.id)}" class="tone-txt-${KX_MODE_UI[x.id][1]} ${x.id === m.id ? 'on' : ''}" data-act="kx-mode" data-m="${x.id}">${icon(KX_MODE_UI[x.id][0], 'sm')}<span>${x.name}</span></button>`)}</div>
    <p class="small muted kx-intro" style="margin:10px 0 0">${m.desc}</p>
    ${KX.sel ? html`<section class="kxb-drug kx-chosen" aria-label="Seçili ilaç"><span class="kxb-ico tone-${kxTone(d.group)}" aria-hidden="true">${kxInit(KX.sel.title)}</span>
        <div class="kxb-dm"><div class="kxb-dt"><b>${KX.sel.title}</b>${kxSrcBadge(KX.sel)}</div>
          <div class="kxb-tags">${d.group ? html`<span class="kxb-tag tone-${kxTone(d.group)}">${d.group}</span>` : ''}<span class="kxb-tag tone-slate">${kxStockTxt(d)}</span>${d.route ? html`<span class="kxb-tag tone-sky">${d.route}</span>` : ''}</div></div>
        <div class="kxb-da"><button type="button" class="btn sm ghost kx-mob" data-act="kx-info">${icon('info', 'sm')}<span>Bilgi</span></button><button type="button" class="btn sm ghost" data-act="kx-unsel">Temizle</button></div>${srch}</section>`
    : html`<section class="kxb-drug kxb-none" aria-label="İlaç seçimi"><span class="kxb-ico tone-slate" aria-hidden="true">${icon('pill')}</span>
        <div class="kxb-dm"><b>İlaç seçin</b><div class="small muted">Yazdıkça ilaçlar önerilir. İlaç seçmeden değerleri elle de girebilirsiniz.</div></div>${srch}</section>`}
    ${m.id === 'pump' && kxPrepForms() ? html`<div class="kx-prep" id="kxPrep">${kxPrepHtml()}</div>` : ''}
    ${DL.length ? kxPresetHtml(DL, di, dps) : ''}
    <form id="kxForm" data-form="kx-calc" class="kx-form kxb-form" autocomplete="off" data-nodirty>${order.map((g) => {
      const F = m.fields.filter((f) => (KX_FG[f.id] || 'dose') === g); if (!F.length) return '';
      const [lab, tone, ic] = KX_GROUPS[g];
      return html`<fieldset class="kxb-g"><legend><span class="kxb-gi tone-${tone}" aria-hidden="true">${icon(ic, 'sm')}</span>${gl[g] || lab}</legend><div class="kxb-gf">${F.map((f) => kxField(f, val(f)))}</div></fieldset>`;
    })}
      <div class="kx-actions"><button class="btn primary" type="submit">${icon('calc', 'sm')}<span>Hesapla</span></button><button class="btn" type="button" data-act="kx-clear">Temizle</button></div></form>
    <div id="kxErr" class="kx-err hidden" role="alert"></div>
    <div id="kxOut" aria-live="polite"></div>
    <details class="kx-formula small"><summary><b>Formül</b></summary><div class="muted" style="margin-top:6px">${m.formula}</div></details>
    <p class="tiny faint" style="margin:10px 0 0">Hesap sonucu klinik kararın yerine geçmez. Endikasyon, en yüksek doz, geçimlilik ve kurum protokolünü uygulamadan önce doğrulayın; mümkünse ikinci kişiyle kontrol edin. Hasta bilgisi kaydedilmez.</p>`);
  const tb = $('.kxb-tabs'), ton = tb && tb.querySelector('.on'); if (ton && tb.scrollWidth > tb.clientWidth) tb.scrollLeft = Math.max(0, ton.offsetLeft - (tb.clientWidth - ton.offsetWidth) / 2); // telefonda seçili sekme ortada
  kxPicked('kxCalc', !!KX.sel);
  const ac = $('#kxAc'), acl = $('#kxAcL');
  if (ac) {
    ac.addEventListener('keydown', kxAcKey);
    ac.addEventListener('focus', () => { if (ac.value.trim()) kxAcRender(ac.value); });
    // Kapanış yalnız bu kutu hâlâ sayfadaysa ve odağı geri almadıysa: Enter ile seçimde form yeniden çizilir, eski kutunun
    // gecikmeli kapanışı yeni kutunun öneri listesini kapatmasın
    ac.addEventListener('blur', () => setTimeout(() => { if (ac.isConnected && document.activeElement !== ac) kxAcClose(); }, 180));
    acl.addEventListener('mousedown', (e) => e.preventDefault()); // öneriye tıklarken arama kutusu odağı kaybetmesin
  }
}
/* ---- Yazdıkça ilaç önerisi (5.7.0): Türkçe harfler gevşek eşleşir (ı/i, ş/s, ç/c, ğ/g, ö/o, ü/u); ad başı önce, sonra kelime başı, ad içi, grup ---- */
function kxFold(s) { return trLower(s).replace(/[ıîİ]/g, 'i').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/[üû]/g, 'u').replace(/â/g, 'a'); }
function kxAcMatches(q) {
  const f = kxFold(q).trim();
  if (!f || !KX.list) return [];
  const sc = (it) => { const t = kxFold(it.title); return t.startsWith(f) ? 0 : t.split(/[\s\/()·,-]+/).some((w) => w.startsWith(f)) ? 1 : t.includes(f) ? 2 : kxFold(it.data.group || '').includes(f) ? 3 : 9; };
  return KX.list.items.map((it) => [sc(it), it]).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].title.localeCompare(b[1].title, 'tr')).slice(0, 8).map((x) => x[1]);
}
function kxMark(t, q) {
  const f = kxFold(q).trim(), i = f ? kxFold(t).indexOf(f) : -1;
  return i < 0 || kxFold(t).length !== t.length ? t : html`${t.slice(0, i)}<mark>${t.slice(i, i + f.length)}</mark>${t.slice(i + f.length)}`;
}
function kxAcRender(q) {
  const box = $('#kxAcL'), inp = $('#kxAc');
  if (!box || !inp) return;
  if (!q.trim()) { kxAcClose(); return; }
  const L = kxAcMatches(q);
  KX.ac = { L, i: L.length ? 0 : -1 };
  setHTML(box, L.length ? L.map((it, i) => {
    const d = it.data, n = d.pro && d.pro.doses ? d.pro.doses.length : 0;
    const sub = [d.group, kxStockTxt(d), n ? n + ' doz önerisi' : '', kxPumpOk(d) ? 'pompa' : ''].filter(Boolean).join(' · ');
    return html`<button type="button" role="option" id="kxAcO${i}" aria-selected="${String(i === 0)}" class="kxb-aci ${i === 0 ? 'on' : ''}" data-act="kx-acpick" data-id="${it.id}">
      <span class="kxb-ico sm tone-${kxTone(d.group)}" aria-hidden="true">${kxInit(it.title)}</span><span class="grow kxb-acx"><b class="ellipsis">${kxMark(it.title, q)}</b><span class="tiny muted ellipsis">${sub}</span></span>${kxSrcBadge(it)}</button>`;
  }) : html`<div class="kxb-acn small muted">“${q.trim()}” ile eşleşen ilaç yok. Yazımı kontrol edin ya da grup adıyla arayın.</div>`);
  box.classList.remove('hidden'); inp.setAttribute('aria-expanded', 'true');
  if (L.length) inp.setAttribute('aria-activedescendant', 'kxAcO0'); else inp.removeAttribute('aria-activedescendant');
}
function kxAcClose() { const box = $('#kxAcL'), inp = $('#kxAc'); if (box) { box.classList.add('hidden'); setHTML(box, ''); } if (inp) { inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); } KX.ac = null; }
function kxAcKey(e) {
  const A = KX.ac;
  if (e.key === 'Escape') { kxAcClose(); return; }
  if (!A || !A.L.length) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    A.i = (A.i + (e.key === 'ArrowDown' ? 1 : -1) + A.L.length) % A.L.length;
    document.querySelectorAll('#kxAcL .kxb-aci').forEach((b, i) => { b.classList.toggle('on', i === A.i); b.setAttribute('aria-selected', String(i === A.i)); if (i === A.i) b.scrollIntoView({ block: 'nearest' }); });
    e.target.setAttribute('aria-activedescendant', 'kxAcO' + A.i);
  } else if (e.key === 'Enter') { e.preventDefault(); const it = A.L[Math.max(0, A.i)]; kxAcClose(); kxSelect(it); }
}
CHANGE['kx-ac'] = (el) => kxAcRender(el.value);
ACT['kx-acpick'] = (el) => { const it = KX.list && KX.list.items.find((x) => x.id === +el.dataset.id); kxAcClose(); if (it) kxSelect(it); };
/* ---- Doz önerisi kartları (5.7.0): erişkin / pediatri / diğer grupları ---- */
function kxPop(lb) { const s = trLower(lb); return /pediatri|yenidoğan|çocuk|<\s*\d+\s*kg/.test(s) ? 'p' : /erişkin|≥\s*\d+\s*kg|>\s*\d+\s*kg/.test(s) ? 'a' : 'o'; }
function kxPopTitle(lb) {
  const t = String(lb).replace(/(^|\s*·\s*)(erişkin|pediatri)(?=\s|$|\s*·|\s*\()/gi, '').replace(/^\s*·\s*/, '').trim();
  return t ? t.charAt(0).toLocaleUpperCase('tr-TR') + t.slice(1) : 'Standart doz';
}
function kxPresetHtml(DL, di, dps) {
  const G = [['a', 'Erişkin', 'teal'], ['p', 'Pediatri', 'sky'], ['o', 'Diğer', 'violet']].map(([k, l, t]) => [k, l, t, DL.map((x, i) => [x, i]).filter(([x]) => kxPop(x.label) === k)]).filter((g) => g[3].length);
  const one = G.length === 1 && G[0][0] === 'o';
  return html`<section class="kxb-pre" id="kxDose" aria-label="Önerilen doz">
    <div class="kxb-h"><b>Önerilen doz · ${KX.sel.title}</b><button type="button" class="kxb-man ${di < 0 ? 'on' : ''}" aria-pressed="${String(di < 0)}" data-act="kx-dose" data-i="-1">${icon('edit', 'sm')}<span>Elle gireceğim</span></button></div>
    <div class="kxb-pg">${G.map(([k, l, t, L]) => html`<div class="kxb-pc kxb-pc-${t}">${one ? '' : html`<div class="kxb-pl"><i class="kxb-dot tone-${t}"></i>${l}</div>`}
      <div class="kxb-cards">${L.map(([x, i]) => { 
        return html`<button type="button" class="kxb-card ${i === di ? 'on' : ''}" aria-pressed="${String(i === di)}" data-act="kx-dose" data-i="${i}"><b>${kxPopTitle(x.label)}</b><span>${kxDoseRange(x)}${x.route ? ' · ' + x.route : ''}</span>${x.cap != null ? html`<span class="kxb-cap">en çok ${kxFmt(x.cap, 4)} ${kxUnitText(x.unit)}${x.mode === 'daily' ? '/gün' : ''}</span>` : ''}</button>`; })}</div></div>`)}</div>
    ${dps ? html`<div class="kxb-pinfo small">${icon('info', 'sm')}<span>${kxDoseInfo(dps)}</span></div>` : ''}</section>`;
}
/* ---- Hazır ilaç: hazırlama seçici (5.4.0) ----
   Konsantrasyon = güç × adet ÷ final hacim. Final hacim ilacın kendi hacminden küçük olamaz; "seyreltmeden" seçeneği ilacın hacmidir.
   dil_max varsa (ör. propofol 1:4 → 5 kat) final hacim ilaç hacminin o katını aşamaz. */
const kxNumTxt = (x) => String(+(+x).toFixed(6)).replace('.', ',');
function kxPrepForms() { const p = KX.sel && KX.sel.data.pro; return p && p.forms && p.forms.length ? p.forms : null; }
/** Seçili form için seçilebilen final hacimler (mL): ilacın hacminden büyük olanlar; seyreltilmeden kullanılabilen ilaçta (neat) ilacın kendi hacmi de */
function kxPrepFinals(f, s, n) {
  if (f.premix) return [s.vol];
  const drug = s.vol * n, max = f.dil_max ? drug * f.dil_max : Infinity;
  const big = (f.finals || []).length ? Math.max(...f.finals) : Infinity; // seyreltmeden de en büyük enjektör / torba hacmini aşamaz
  const o = f.neat && drug <= big + 1e-9 ? [drug] : [];
  (f.finals || []).forEach((x) => { if (x > drug + 1e-9 && x <= max + 1e-9) o.push(x); });
  return o;
}
/** İlaç seçilince: kayıttaki standart hazırlamaya uyan seçenek, yoksa ilk formun varsayılanı */
function kxPrepInit() {
  const F = kxPrepForms();
  if (!F) { KX.prep = null; return; }
  const d = KX.sel.data, same = (a, b) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a));
  const amtIn = (x, u) => kxToBase(x, u);
  if (d.mix_amount != null) {
    for (let fi = 0; fi < F.length; fi++) {
      const f = F[fi];
      for (let si = 0; si < f.strengths.length; si++) {
        const s = f.strengths[si];
        if (kxFam(s.unit) !== kxFam(d.mix_unit)) continue;
        const n = f.premix ? 1 : amtIn(d.mix_amount, d.mix_unit) / amtIn(s.amount, s.unit);
        if (n < 1 || n > 50 || !same(n, Math.round(n))) continue;
        if (f.premix ? same(s.vol, d.mix_vol) : kxPrepFinals(f, s, Math.round(n)).some((v) => same(v, d.mix_vol))) { KX.prep = { f: fi, s: si, n: Math.round(n), v: d.mix_vol }; return; }
      }
    }
  }
  const f = F[0], s = f.strengths[0], n = f.count || 1, fin = kxPrepFinals(f, s, n);
  KX.prep = { f: 0, s: 0, n, v: fin.includes(f.def_final) ? f.def_final : fin[0] };
}
/** Bu seçimde hiç uygun final hacim kalmıyor mu (ör. adet çok yüksek) */
function kxPrepBad(st) { const f = kxPrepForms()[st.f]; if (!f) return true; const s = f.strengths[st.s] || f.strengths[0]; return !kxPrepFinals(f, s, f.premix ? 1 : st.n).length; }
function kxPrepCalc() {
  const F = kxPrepForms();
  if (!F || !KX.prep) return null;
  const f = F[KX.prep.f] || F[0], s = f.strengths[KX.prep.s] || f.strengths[0], n = f.premix ? 1 : KX.prep.n;
  const fin = kxPrepFinals(f, s, n);
  if (!fin.length) return null;
  const vol = fin.some((x) => Math.abs(x - KX.prep.v) < 1e-9) ? KX.prep.v : fin[0];
  return { f, s, n, amount: s.amount * n, unit: s.unit, vol, drugVol: f.premix ? s.vol : s.vol * n, finals: fin };
}
function kxPrepHtml() {
  const F = kxPrepForms(), p = kxPrepCalc();
  if (!F || !p) return '';
  const u = kxUnitText(p.unit), conc = kxToBase(p.amount, p.unit) / p.vol, add = p.vol - p.drugVol;
  return html`<div class="small"><b>Hazırlama</b> <span class="faint">· ${KX.sel.title}</span></div>
    <div class="kx-prep-g">
      ${F.length > 1 ? html`<label class="field kx-f"><span class="small">Form</span><select class="select" data-change="kx-prep" data-k="f">${F.map((f, i) => html`<option value="${i}" ${i === KX.prep.f ? 'selected' : ''}>${f.label}</option>`)}</select></label>` : ''}
      <label class="field kx-f"><span class="small">${p.f.premix ? 'Karışım' : 'Ampul / flakon'}</span><select class="select" data-change="kx-prep" data-k="s">${p.f.strengths.map((s, i) => html`<option value="${i}" ${s === p.s ? 'selected' : ''}>${s.label || kxFmt(s.amount, 4) + ' ' + kxUnitText(s.unit) + ' / ' + kxFmt(s.vol, 2) + ' mL'}</option>`)}</select></label>
      ${p.f.premix ? '' : html`<label class="field kx-f"><span class="small">Adet</span><input class="input" type="number" min="1" max="50" step="1" inputmode="numeric" data-change="kx-prep" data-k="n" value="${p.n}"></label>
      <label class="field kx-f"><span class="small">Final hacim</span><select class="select" data-change="kx-prep" data-k="v">${p.finals.map((v) => html`<option value="${v}" ${Math.abs(v - p.vol) < 1e-9 ? 'selected' : ''}>${Math.abs(v - p.drugVol) < 1e-9 ? 'Seyreltmeden · ' + kxFmt(v, 2) + ' mL' : kxFmt(v, 1) + ' mL'}</option>`)}</select></label>`}
    </div>
    <div class="kx-prep-sum tiny">${kxFmt(p.amount, 4)} ${u} / ${kxFmt(p.vol, 2)} mL · <b>${kxConcText(conc, p.unit)}</b>${p.f.premix ? ' · hazır karışım' : add > 1e-9 ? ' · ' + kxFmt(p.drugVol, 2) + ' mL ilaç + ' + kxFmt(add, 2) + ' mL seyreltici' : ' · seyreltilmeden'}</div>`;
}
CHANGE['kx-prep'] = (el) => {
  if (!KX.prep) return;
  const k = el.dataset.k, keep = kxKeep(), old = Object.assign({}, KX.prep);
  if (k === 'f') { const f = kxPrepForms()[+el.value]; if (!f) return; const s = f.strengths[0], n = f.count || 1, fin = kxPrepFinals(f, s, n); KX.prep = { f: +el.value, s: 0, n, v: fin.includes(f.def_final) ? f.def_final : fin[0] }; }
  else if (k === 's') { KX.prep.s = +el.value; }
  else if (k === 'n') { const n = Math.round(+el.value); if (!(n >= 1 && n <= 50)) { toast('Adet 1–50 arasında olmalı', 'err'); el.value = KX.prep.n; return; } KX.prep.n = n; }
  else if (k === 'v') { KX.prep.v = +el.value; }
  if (kxPrepBad(KX.prep)) { KX.prep = old; toast('Bu seçimde ilaç hacmi en büyük final hacmi aşıyor; adedi azaltın ya da başka güç seçin.', 'err'); kxCalcRender(keep); return; }
  // Final hacim artık seçilemiyorsa (ör. adet arttı) ilk uygun değer
  const p = kxPrepCalc(); if (p) KX.prep.v = p.vol;
  kxCalcRender(keep);
};

/* ---- Doz önerileri (5.6.0): ilacın tek doz / günlük doz önerileri; en yüksek / en düşük tek doz, en hızlı uygulama ---- */
function kxDoses(mode) { const p = KX.sel && KX.sel.data.pro; return p && p.doses ? p.doses.filter((x) => (x.mode || 'wizard') === mode) : []; }
function kxDoseIx(mode) { const L = kxDoses(mode), i = KX.dix[mode] != null ? KX.dix[mode] : 0; return i >= 0 && i < L.length ? i : L.length ? -1 : -1; }
const kxSolid = () => !!(KX.sel && KX.sel.data.pro && KX.sel.data.pro.solid);
function kxDoseRange(ps) {
  const u = kxUnitText(ps.unit) + (ps.kg ? '/kg' : '') + (ps.mode === 'daily' ? '/gün' : '');
  const a = ps.min != null ? kxFmt(ps.min, 4) : '', b = ps.max != null ? kxFmt(ps.max, 4) : '';
  return (a && b && a !== b ? a + '–' + b : a || b || kxFmt(ps.def, 4)) + ' ' + u;
}
function kxDoseInfo(ps) {
  const u = kxUnitText(ps.unit), R = KX_ROUTES.find((x) => x[0] === ps.route), p = ['Önerilen ' + kxDoseRange(ps), R ? R[1] : ps.route];
  if (ps.mode === 'daily') { p.push('günde ' + ps.per_day + ' doza bölünür'); if (ps.cap != null) p.push('günlük en çok ' + kxFmt(ps.cap, 4) + ' ' + u); }
  else { if (ps.cap != null) p.push('tek doz en çok ' + kxFmt(ps.cap, 4) + ' ' + u); if (ps.floor != null) p.push('tek doz en az ' + kxFmt(ps.floor, 4) + ' ' + u); }
  if (ps.stock) p.push(kxFmt(ps.stock.amount, 4) + ' ' + kxUnitText(ps.stock.unit) + ' / ' + kxFmt(ps.stock.vol, 2) + ' mL ampulle');
  if (ps.time) p.push(kxFmt(ps.time, 1) + ' dakikada'); if (ps.rate_max) p.push('en hızlı ' + kxFmt(ps.rate_max, 3) + ' ' + u + '/dk');
  return p.join(' · ') + (ps.note ? ' · ' + ps.note : '');
}
function kxDoseVals(ps) {
  const st = ps.stock ? { stockAmount: kxNumTxt(ps.stock.amount), stockUnit: ps.stock.unit, stockVol: kxNumTxt(ps.stock.vol) } : {};
  if (ps.mode === 'daily') return Object.assign({ dose: kxNumTxt(ps.def), doseUnit: ps.unit, dosesPerDay: String(ps.per_day) }, st);
  return Object.assign({ doseMode: ps.kg ? 'perKg' : 'fixed', dose: kxNumTxt(ps.def), doseUnit: ps.unit, route: ps.route, pushTime: ps.time ? kxNumTxt(ps.time) : '' }, st);
}
ACT['kx-dose'] = (el) => { const k = kxKeep(), i = +el.dataset.i; KX.dix = Object.assign({}, KX.dix, { [kxMode().id]: i }); KX.dapply = i >= 0; kxCalcRender(k); };
/** Seçili öneriyle formu karşılaştırır (birim ve kilo başına uyuyorsa); aralık içindeyse true */
function kxDoseCheck(mode, v, r) {
  const L = kxDoses(mode), i = kxDoseIx(mode), ps = i >= 0 ? L[i] : null;
  if (!ps || v.doseUnit !== ps.unit || (mode === 'wizard' && (v.doseMode === 'perKg') !== !!ps.kg)) return false;
  const dose = kxNum(v.dose, 'Doz'), u = kxUnitText(ps.unit), lab = '“' + ps.label + '”';
  let ok = true;
  const good = r.ok || (r.ok = []);
  if (ps.max != null && dose > ps.max + 1e-12) { ok = false; r.danger.push(`Doz, ${lab} için önerilen aralığın üstünde (${kxDoseRange(ps)}).`); }
  else if (ps.min != null && dose < ps.min - 1e-12) { ok = false; r.warn.push(`Doz, ${lab} için önerilen aralığın altında (${kxDoseRange(ps)}).`); }
  else good.push(`Doz, ${lab} önerisinin aralığında (${kxDoseRange(ps)}).`);
  const wt = ps.kg ? kxNum(v.weight, 'Hasta kilosu') : 1;
  const amt = kxNum(v.stockAmount, 'Ampul / flakon içeriği'), vol = kxNum(v.stockVol, 'Ampul / flakon hacmi'), conc = kxToBase(amt, v.stockUnit) / vol;
  const how = (x) => (kxSolid() ? kxFmt(kxToBase(x, ps.unit) / kxToBase(amt, v.stockUnit), 2) + ' tablet' : kxFmt(kxToBase(x, ps.unit) / conc, 3) + ' mL');
  if (mode === 'daily') {
    const daily = dose * wt, n = kxNum(v.dosesPerDay, 'Günde doz sayısı');
    if (ps.cap != null && daily <= ps.cap + 1e-9) good.push(`Günlük en çok doz (${kxFmt(ps.cap, 4)} ${u}) aşılmadı.`);
    if (ps.cap != null && daily > ps.cap + 1e-9) r.danger.push(`Günlük toplam ${kxFmt(daily, 3)} ${u} çıkıyor; bu öneride günlük en çok ${kxFmt(ps.cap, 4)} ${u}. Sınırda tek doz ${kxFmt(ps.cap / n, 3)} ${u} = ${how(ps.cap / n)}.`);
  } else {
    const tot = dose * wt;
    let give = tot;
    if (ps.cap != null && tot <= ps.cap + 1e-9) good.push(`En yüksek tek doz (${kxFmt(ps.cap, 4)} ${u}) aşılmadı.`);
    if (ps.cap != null && tot > ps.cap + 1e-9) { give = ps.cap; r.danger.push(`${ps.kg ? 'Kiloya göre' : 'Girilen doz'} ${kxFmt(tot, 4)} ${u}; bu öneride en yüksek tek doz ${kxFmt(ps.cap, 4)} ${u}. Verilecek doz ${kxFmt(ps.cap, 4)} ${u} = ${how(ps.cap)}.`); }
    if (ps.floor != null && tot < ps.floor - 1e-9) { give = ps.floor; r.warn.push(`Kiloya göre ${kxFmt(tot, 4)} ${u}; bu öneride en düşük tek doz ${kxFmt(ps.floor, 4)} ${u} = ${how(ps.floor)}.`); }
    if (ps.rate_max) {
      const tmin = give / ps.rate_max, pt = kxNum(v.pushTime, 'Uygulama süresi', { req: false, zero: true });
      const msg = `En hızlı ${kxFmt(ps.rate_max, 3)} ${u}/dk: bu doz en az ${kxFmt(tmin, 1)} dakikada verilmeli.`;
      if (pt && pt < tmin - 1e-9) r.danger.push('Uygulama süresi çok kısa. ' + msg); else r.warn.push(msg);
    }
  }
  if (ps.note) (r.info || (r.info = [])).push(ps.label + ': ' + ps.note);
  return ok;
}
/** Ad eşleştirme (Karar Rehberi → Doz Hesaplama): “Adrenalin (Epinefrin)” → adrenalin, epinefrin; “Dormicum / Midazolam” → dormicum, midazolam */
function kxNameParts(s) {
  return trLower(s).split(/[()\/,;]+/).map((x) => x.replace(/%\s*\d+([.,]\d+)?|\d+([.,]\d+)?\s*%/g, ' ').replace(/(^|\s)(iv|im|sc|po)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim()).filter((x) => x.length >= 3);
}
function kxFindByName(name) {
  const items = KX.list ? KX.list.items : [], want = trLower(name).trim(), parts = kxNameParts(name);
  return items.find((x) => trLower(x.title).trim() === want) || items.find((x) => kxNameParts(x.title).some((p) => parts.includes(p))) || null;
}
const kxPumpOk = (d) => d.mix_amount != null && !!d.dose_format && KX_FORMATS.some((x) => x[0] === d.dose_format);
/** İlaç açılırken hesap türü: kayıttaki tercih, yoksa pompa (infüzyon hazırlığı varsa) ya da tek doz */
function kxStartMode(it) {
  const p = it.data.pro || {}, has = (mm) => (p.doses || []).some((x) => (x.mode || 'wizard') === mm);
  if (p.start && (p.start !== 'pump' || kxPumpOk(it.data))) return p.start;
  return kxPumpOk(it.data) ? 'pump' : has('daily') && !has('wizard') ? 'daily' : 'wizard';
}

/** Formda kullanıcının yazdığı, ilaçtan gelmeyen değerler (kilo, doz…): hesap türü ya da ilaç değişince korunur */
function kxKeep() {
  const f = $('#kxForm'); if (!f) return {};
  const v = formData(f), o = {};
  // Herhangi bir hesap türünde ilaçtan gelen alan (ör. drugAmount) korunmaz: yoksa önceki ilacın değeri yeni ilaca taşınır
  const fromDrug = new Set(KX_MODES.flatMap((m) => m.fields.filter((x) => x.drug).map((x) => x.id)));
  KX_MODES.forEach((m) => m.fields.forEach((x) => { if (!x.drug && !x.opts && !fromDrug.has(x.id) && v[x.id] != null && v[x.id] !== '') o[x.id] = v[x.id]; }));
  return o;
}
ACT['kx-mode'] = (el) => { const k = kxKeep(); KX.mode = el.dataset.m; KX.dapply = true; kxCalcRender(k); };
ACT['kx-clear'] = () => { KX.sel = null; KX.prep = null; kxCalcRender(); };
ACT['kx-info'] = () => { const d = $('.kx-detail'); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
ACT['kx-unsel'] = () => { KX.sel = null; KX.prep = null; kxCalcRender(kxKeep()); kxLibRender(); };
FORMS['kx-calc'] = (f) => {
  const m = kxMode(), v = formData(f), err = $('#kxErr'), out = $('#kxOut');
  try {
    const r = m.calc(v);
    r.ok = [];
    const inRange = (m.id === 'wizard' || m.id === 'daily') && kxDoseCheck(m.id, v, r);
    if (r.many && !inRange) r.danger.push(r.many);
    if (KX.sel && r.dose != null && KX.sel.data.dose_format === r.format) {
      const d = KX.sel.data;
      if ((d.dose_min != null && r.dose < d.dose_min - 1e-12) || (d.dose_max != null && r.dose > d.dose_max + 1e-12)) r.danger.push(`Doz, ${KX.sel.title} için kayıtlı aralığın dışında (${kxRange(d)}).`);
      else if ((d.dose_min != null || d.dose_max != null) && !inRange) r.ok.push(`Doz, ${KX.sel.title} için kayıtlı aralıkta (${kxRange(d).trim()}).`);
    }
    err.classList.add('hidden');
    const TN = ['violet', 'amber', 'sky', 'emerald', 'rose', 'indigo', 'slate'];
    let ti = 0, hero = false;
    const cards = r.cards.map(([l, val, n, c]) => {
      const cls = c === 'primary' ? (hero ? 'primary' : (hero = true, 'primary kxb-hero')) : 'kxb-t tone-' + TN[ti++ % TN.length];
      return html`<div class="kx-res ${cls}"><span>${l}</span><strong>${val}</strong>${n ? html`<em>${n}</em>` : ''}</div>`;
    });
    setHTML(out, html`<div class="kx-out kxb-out">${cards}</div>
      <section class="kxb-safe" aria-label="Güvenlik kontrolü"><div class="kxb-sh">${icon('shield', 'sm')}<b>Güvenlik kontrolü</b></div>
      ${r.danger.map((t) => html`<div class="kx-note danger">${icon('alert', 'sm')}<span>${t}</span></div>`)}
      ${r.warn.map((t) => html`<div class="kx-note">${icon('info', 'sm')}<span>${t}</span></div>`)}
      ${(r.info || []).map((t) => html`<div class="kx-note info">${icon('info', 'sm')}<span>${t}</span></div>`)}
      ${r.ok.map((t) => html`<div class="kx-note ok">${icon('checkCircle', 'sm')}<span>${t}</span></div>`)}
      ${!r.danger.length && !r.warn.length && !r.ok.length && !(r.info || []).length ? html`<div class="kx-note info">${icon('info', 'sm')}<span>Bu hesap için kayıtlı sınır yok; dozu kurum protokolüyle doğrulayın.</span></div>` : ''}</section>
      <div class="kx-copy"><span class="small grow">${r.copy}</span><button type="button" class="btn sm" data-act="kx-copy" data-t="${r.copy}">${icon('copy', 'sm')}<span>Kopyala</span></button></div>`);
    if (KX.sel) kxSetLast(KX.sel.title);
    if (matchMedia('(max-width: 900px)').matches) out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    kxHit(KX.tool || 'doz', 'calc');
  } catch (e) {
    err.textContent = e.message || 'Hesaplanamadı.'; err.classList.remove('hidden'); setHTML(out, '');
  }
};
ACT['kx-copy'] = (el) => { if (navigator.clipboard) navigator.clipboard.writeText(el.dataset.t).then(() => toast('Kopyalandı'), () => toast('Kopyalanamadı', 'err')); };

/* ---------------- İlaç listesi (Genel / Hastane / Birim) ---------------- */
function kxSrcBadge(it) {
  const l = it.scope === 't' ? 'Birim' : it.scope === 'h' ? 'Hastane protokolü' : 'Genel';
  return html`<span class="badge kx-src tone-${KX_TONE[it.scope]}">${l}</span>`;
}
function kxRange(d) {
  if (!d.dose_format) return '';
  const a = d.dose_min != null ? kxFmt(d.dose_min, 4) : '', b = d.dose_max != null ? kxFmt(d.dose_max, 4) : '';
  return (a && b ? a + '–' + b : a ? 'en az ' + a : b ? 'en çok ' + b : '') + ' ' + kxFmtLabel(d.dose_format);
}
function kxSummary(d) {
  if (!d) return '';
  if (d.kind === 'video') return 'Video' + (d.short ? ' (kısa)' : '') + ' · liste: ' + d.list + ' · youtu.be/' + d.yt + ((d.tags || []).length ? ' · #' + d.tags.join(' #') : '');
  if (d.kind === 'list') return 'Oynatma listesi · alan: ' + d.area + (d.desc ? ' · ' + (d.desc.length > 140 ? d.desc.slice(0, 140) + '…' : d.desc) : '');
  if (d.kind === 'area') return 'Alan' + (d.icon ? ' ' + d.icon : '') + (d.desc ? ' · ' + d.desc : '');
  if (d.calc || d.kind === 'note') return d.note ? (d.note.length > 220 ? d.note.slice(0, 220) + '…' : d.note) : '';
  if (d.kind === 'entry') { const n = Object.values(d.sec || {}).reduce((a, x) => a + x.length, 0); const s = [d.cat, d.sub].filter(Boolean).join(' · '); return (s ? s + ' · ' : '') + n + ' madde' + (d.summary ? ' · ' + (d.summary.length > 140 ? d.summary.slice(0, 140) + '…' : d.summary) : ''); }
  const p = [kxFmt(d.stock_amount, 4) + ' ' + kxUnitText(d.stock_unit) + ' / ' + kxFmt(d.stock_vol, 2) + ' mL'];
  if (d.mix_amount != null) p.push('Hazırlama ' + kxFmt(d.mix_amount, 4) + ' ' + kxUnitText(d.mix_unit) + ' / ' + kxFmt(d.mix_vol, 1) + ' mL (' + kxConcText(kxToBase(d.mix_amount, d.mix_unit) / d.mix_vol, d.mix_unit) + ')');
  if (d.dose_format) p.push('Doz ' + kxRange(d).trim());
  if (d.route) p.push(d.route);
  if (d.pro && d.pro.doses && d.pro.doses.length) p.push(d.pro.doses.length + ' doz önerisi');
  return p.join(' · ');
}

async function kxLibLoad() {
  try { KX.list = await api('kx.list', { tool: KX.tool || 'doz' }); } catch (e) { const s = $('#kxSide'); if (s) setHTML(s, html`<div class="card card-pad small">${e.message}</div>`); return; }
  if (KX.sel) { KX.sel = KX.list.items.find((x) => x.id === KX.sel.id) || null; if (!KX.sel) KX.prep = null; }
  kxLibRender();
  if (KX.pick) { const it = KX.list.items.find((x) => x.id === KX.pick); KX.pick = null; if (it) { KX.q = ''; KX.mode = kxStartMode(it); kxLibRender(); kxSelect(it); kxToCalc(); return; } }
  // Karar Rehberi'nden: ad parçalarıyla eşleşen ilaç açılır; bulunamazsa listede aranır
  if (KX.want) {
    const w = KX.want, it = kxFindByName(w); KX.want = null;
    if (it) { KX.q = ''; KX.mode = kxStartMode(it); kxLibRender(); kxSelect(it); kxToCalc(); return; }
    KX.q = kxNameParts(w)[0] || w; kxLibRender(); // aşağıda: tek sonuç kalırsa o ilaç açılır
    const L = kxFiltered(); if (L.length === 1) KX.mode = kxStartMode(L[0]);
  }
  if (KX.q && !KX.sel) { const L = kxFiltered(), q = trLower(KX.q).trim(); const one = L.length === 1 ? L[0] : L.find((x) => trLower(x.title) === q); if (one) kxSelect(one); }
}
/** Telefonda başka araçtan ilaçla gelince hesap formuna kaydır (liste ve bilgi kartı üstte kalır) */
function kxToCalc() { if (matchMedia('(max-width: 900px)').matches) { const c = $('#kxCalc'); if (c) c.scrollIntoView({ block: 'start' }); } }
function kxFiltered() {
  const q = trLower(KX.q || '');
  return (KX.list ? KX.list.items : []).filter((it) => (KX.src === 'all' || it.scope === KX.src) && (!q || trLower(it.title + ' ' + (it.data.group || '')).includes(q)));
}
function trLower(s) { return String(s).toLocaleLowerCase('tr-TR'); }

function kxLibRender() {
  const side = $('#kxSide');
  if (!side || !KX.list) return;
  const L = KX.list, items = kxFiltered();
  const sel = KX.sel;
  setHTML(side, html`
    ${L.approvals && L.approvals.length ? html`<div class="card"><div class="card-head"><h3>${icon('checkCircle', 'sm')} Onay bekleyenler <span class="badge warn">${L.approvals.length}</span></h3></div>
      <div class="list">${L.approvals.map((p) => kxApprovalRow(p, 'kx-decide'))}</div></div>` : ''}
    <div class="card kx-libcard">
      <div class="card-head"><h3>${icon('list', 'sm')} İlaç listesi</h3>${L.add.length ? html`<button class="btn sm primary" data-act="kx-new">${icon('plus', 'sm')}<span>İçerik ekle</span></button>` : ''}</div>
      <div class="card-pad stack" style="padding-top:0;gap:10px">
        <label class="kx-search">${icon('search', 'sm')}<input class="input" type="search" data-input="kx-q" value="${KX.q}" aria-label="İlaç listesinde ara" placeholder="İlaç ya da grup ara"></label>
        <div class="kx-chips">${[['all', 'Tümü'], ['g', 'Genel'], ['h', 'Hastane'], ['t', 'Birim']].map(([k, l]) => html`<button type="button" class="kx-chip ${KX.src === k ? 'on' : ''} ${k !== 'all' ? 'tone-' + KX_TONE[k] : ''}" data-act="kx-src" data-s="${k}">${l}</button>`)}</div>
      </div>
      <div class="list kx-lib">${items.length ? items.map((it) => html`<button type="button" class="list-row kx-row ${sel && sel.id === it.id ? 'on' : ''}" data-act="kx-pick" data-id="${it.id}">
          ${(KX.tool || 'doz') === 'doz' ? html`<span class="kxb-ico sm tone-${kxTone(it.data.group)}" aria-hidden="true">${kxInit(it.title)}</span>` : ''}<div class="grow" style="min-width:0"><div class="lr-t ellipsis">${it.title}${it.base ? html` <span class="badge warn tiny">Kurum değişikliği</span>` : ''}</div><div class="lr-s ellipsis">${it.data.group ? it.data.group + ' · ' : ''}${kxSummary(it.data)}</div></div>
          ${kxSrcBadge(it)}</button>`)
        : html`<div class="list-row small muted">${L.items.length ? 'Aramaya uyan kayıt yok.' : L.shared ? 'Henüz kayıtlı ilaç hazırlaması yok.' + (L.add.length ? ' “İçerik ekle” ile başlayın.' : ' Sistem yöneticisi genel listeyi ekleyebilir.') : 'Kurum içerikleri bu kurulumda kullanılamıyor; hesaplar elle girilen değerlerle çalışır.'}</div>`}</div>
    </div>
    ${sel ? kxDetail(sel) : ''}
    ${L.add.length && L.mine && L.mine.length ? html`<div class="card"><div class="card-head"><h3>${icon('clock', 'sm')} Birimin önerileri</h3></div><div class="list">${L.mine.map((p) => html`<div class="list-row">
        <div class="grow" style="min-width:0"><div class="lr-t ellipsis">${p.title} · ${KX_SCOPE[p.scope]}</div>
          <div class="lr-s">${p.status === 'pending' ? 'Sistem yöneticisi onayı bekleniyor' : 'Reddedildi: ' + (p.reason || '')} · ${fmtRel(p.updated_at)}</div></div>
        <span class="badge ${p.status === 'pending' ? 'warn' : 'danger'}">${p.status === 'pending' ? 'Bekliyor' : 'Reddedildi'}</span>
        <button class="btn sm icon ghost" data-act="kx-edit-p" data-id="${p.id}" aria-label="Düzelt">${icon('edit', 'sm')}</button>
        <button class="btn sm icon ghost" data-act="kx-withdraw" data-id="${p.id}" aria-label="Geri çek">${icon('trash', 'sm')}</button></div>`)}</div></div>` : ''}
    ${L.add.length ? html`<p class="tiny faint" style="margin:0">Ekleyebildiğiniz düzey: ${L.add.map((s) => s === 't' ? 'Birim (' + L.unit + ')' : s === 'h' ? 'Hastane' : 'Genel').join(', ')}.${L.approval ? ' Değişiklikler sistem yöneticisi onaylayınca yayınlanır.' : ''}</p>` : ''}`);
}
CHANGE['kx-q'] = (el) => { KX.q = el.value; const pos = el.selectionStart; kxLibRender(); const n = $('[data-input=kx-q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* */ } } };
ACT['kx-src'] = (el) => { KX.src = el.dataset.s; kxLibRender(); };
/** İlacı seç: değerleri forma yükler; hazırlaması ve infüzyon doz biçimi olan ilaçta pompa hızına geçer */
function kxSelect(it) {
  const keep = kxKeep();
  if (!KX.sel || KX.sel.id !== it.id) { ['target', 'dose', 'pushTime', 'dosesPerDay'].forEach((k) => delete keep[k]); KX.dix = {}; KX.dapply = true; } // başka ilaçta önceki doz anlamsız
  KX.sel = it;
  kxPrepInit();
  const has = (mm) => kxDoses(mm).length > 0;
  if (KX.mode === 'pump' && !kxPumpOk(it.data)) KX.mode = has('daily') && !has('wizard') ? 'daily' : 'wizard';
  else if (KX.mode === 'wizard' && kxPumpOk(it.data) && !has('wizard')) KX.mode = 'pump';
  kxCalcRender(keep); kxLibRender();
}
ACT['kx-pick'] = (el) => {
  const it = KX.list.items.find((x) => x.id === +el.dataset.id);
  if (!it) return;
  kxSelect(it);
  if (matchMedia('(max-width: 900px)').matches) { const c = $('#kxCalc'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
};

function kxDetail(it) {
  const d = it.data, b = it.base;
  return html`<div class="card card-pad kx-detail">
    <div class="row" style="gap:8px;align-items:flex-start"><div class="grow"><h3 style="margin:0">${it.title}</h3><div class="tiny faint">Sürüm ${it.version} · ${it.by_unit || ''} · ${fmtRel(it.updated_at)}</div></div>${kxSrcBadge(it)}</div>
    <dl class="kx-dl">
      <dt>Ampul / flakon</dt><dd>${kxFmt(d.stock_amount, 4)} ${kxUnitText(d.stock_unit)} / ${kxFmt(d.stock_vol, 2)} mL</dd>
      ${d.mix_amount != null ? html`<dt>Standart hazırlama</dt><dd>${kxFmt(d.mix_amount, 4)} ${kxUnitText(d.mix_unit)} / ${kxFmt(d.mix_vol, 1)} mL · ${kxConcText(kxToBase(d.mix_amount, d.mix_unit) / d.mix_vol, d.mix_unit)}</dd>` : ''}
      ${d.dose_format ? html`<dt>Doz aralığı</dt><dd>${kxRange(d)}</dd>` : ''}
      ${d.route ? html`<dt>Uygulama</dt><dd>${d.route}</dd>` : ''}
      ${d.pro && d.pro.doses && d.pro.doses.length ? html`<dt>Doz önerileri</dt><dd>${d.pro.doses.map((x) => html`<div>${x.label}: ${kxDoseRange(x)}</div>`)}</dd>` : ''}
    </dl>
    ${d.note ? html`<p class="small" style="white-space:pre-wrap;margin:8px 0 0">${d.note}</p>` : ''}
    ${d.pro ? kxProHtml(d) : ''}
    ${b ? html`<div class="kx-note info">${icon('info', 'sm')}<span><b>${it.scope === 'h' ? 'Hastane' : 'Birim'} değişikliği.</b> ${KX_SCOPE[b.scope]} değer: ${kxSummary(b.data)}</span></div>` : ''}
    ${it.pending_id ? html`<div class="kx-note">${icon('clock', 'sm')}<span>Bu kayıt için biriminizin bir değişiklik önerisi onay bekliyor.</span></div>` : ''}
    <div class="row wrap" style="gap:6px;margin-top:10px">
      <button class="btn sm ghost" data-act="kx-hist" data-id="${it.id}">${icon('history', 'sm')}<span>Değişiklik geçmişi</span></button>
      ${it.can_edit ? html`<button class="btn sm" data-act="kx-edit" data-id="${it.id}">${icon('edit', 'sm')}<span>Düzenle</span></button>` : ''}
      ${it.can_override && it.can_override.length ? html`<button class="btn sm" data-act="kx-override" data-id="${it.id}">${icon('layers', 'sm')}<span>Kurum değişikliği yap</span></button>` : ''}
      ${it.can_edit ? html`<button class="btn sm ghost danger" data-act="kx-del" data-id="${it.id}">${icon('trash', 'sm')}<span>Kaldır</span></button>` : ''}
    </div></div>`;
}

/** Hazır ilaç bilgi kartı: farmakoloji, uyumluluk / hat, uyarılar, kontrol listesi, hazırlama rehberi, karışım kartları */
const KX_INFO = [['onset', 'Etki başlangıcı'], ['peak', 'Pik etki'], ['duration', 'Etki süresi'], ['half', 'Yarılanma ömrü'], ['elim', 'Eliminasyon']];
function kxProHtml(d) {
  const p = d.pro, i = p.info || {}, L = p.lists || {};
  const ul = (a, cls) => (a && a.length ? html`<ul class="kx-ul ${cls || ''}">${a.map((x) => html`<li>${x}</li>`)}</ul>` : '');
  const sec = (t, body, open) => (body ? html`<details class="kx-sec" ${open ? 'open' : ''}><summary>${t}</summary><div class="kx-sec-b">${body}</div></details>` : '');
  const fam = KX_INFO.filter(([k]) => i[k]);
  // Karışım kartı: 1 mL/saat karşılığı (kilo gerektiren biçimde 70 kg örneği) hesapla
  const mixRate = (m) => {
    const mm = /^([\d.,]+)\s*(mg|mcg|unit|ünite|IU)\s*\/\s*([\d.,]+)\s*mL/i.exec(m.label.replace(/(^|[^\d.])([1-9]\d{0,2})\.(?=\d{3}(?![\d.,]))/g, '$1$2'));
    if (!mm || !d.dose_format) return '';
    const amt = parseFloat(mm[1].replace(',', '.')), u = /mcg/i.test(mm[2]) ? 'mcg' : /mg/i.test(mm[2]) ? 'mg' : 'unit', vol = parseFloat(mm[3].replace(',', '.'));
    const f = d.dose_format; if ((u === 'unit') !== f.startsWith('unit')) return '';
    const conc = kxToBase(amt, u) / vol, kg = f.includes('kg') ? 70 : 1, per = (f.startsWith('mg') ? conc / 1000 : conc) / kg / (f.endsWith('min') ? 60 : 1);
    return kxConcText(conc, u) + ' · 1 mL/saat ≈ ' + kxFmt(per, 4) + ' ' + kxFmtLabel(f) + (kg > 1 ? ' (70 kg)' : '');
  };
  return html`<div class="kx-pro">
    ${p.sub ? html`<div class="tiny faint">${p.sub}</div>` : ''}
    ${L.warn && L.warn.length ? html`<div class="kx-note danger">${icon('alert', 'sm')}<span><b>Kritik:</b> ${L.warn.join(' · ')}</span></div>` : ''}
    ${sec('İlaç bilgi kartı', fam.length || i.line || i.push || i.stab ? html`${fam.length ? html`<dl class="kx-dl">${fam.map(([k, l]) => html`<dt>${l}</dt><dd>${i[k]}</dd>`)}</dl>` : ''}
      ${i.line ? html`<p class="small"><b>Hat:</b> ${i.line}</p>` : ''}${i.push ? html`<p class="small"><b>IV puşe:</b> ${i.push}</p>` : ''}${i.stab ? html`<p class="small"><b>Stabilite:</b> ${i.stab}</p>` : ''}` : '', true)}
    ${sec('Uyumluluk', L.compat_yes || L.compat_no ? html`${L.compat_yes ? html`<div class="tiny faint">Uyumlu / uygun</div>${ul(L.compat_yes, 'ok')}` : ''}${L.compat_no ? html`<div class="tiny faint">Kaçının / ayrıca doğrulayın</div>${ul(L.compat_no, 'no')}` : ''}` : '')}
    ${sec('Yüksek risk kontrolleri', ul(L.checks, 'chk'))}
    ${sec('Birim güvenliği', ul(L.unit_safety))}
    ${sec('Hızlı ipuçları', ul(L.quick))}
    ${sec('Hazırlama rehberi', p.protocols && p.protocols.length ? p.protocols.map((x) => html`<div class="kx-prot"><b class="small">${x.name}</b>${x.summary ? html`<div class="tiny muted">${x.summary}</div>` : ''}${x.steps.length ? html`<ol class="kx-ul">${x.steps.map((s) => html`<li>${s}</li>`)}</ol>` : ''}</div>`) : '')}
    ${sec('Karışım kartları', p.mixes && p.mixes.length ? html`<ul class="kx-ul">${p.mixes.map((m) => { const c = mixRate(m); return html`<li><b>${m.label}</b>${c ? html` · ${c}` : m.summary ? html` · ${m.summary}` : ''}</li>`; })}</ul>` : '')}
    <p class="tiny faint" style="margin:6px 0 0">Eğitim ve hızlı kontrol içindir; hazırlama, hız, hat, geçimlilik ve stabilitede kurum protokolü, eczane kaynağı ve ürün bilgisi esastır.</p></div>`;
}

/* ---------------- İçerik formu ---------------- */
function kxItemForm({ title, item = null, data = null, scopes = [], base = null, onSave, approval = false, sa = false }) {
  const d = data || (item ? item.data : {}) || {};
  const n = (x) => (x == null ? '' : String(x).replace('.', ','));
  const unitSel = (name, v) => html`<select class="select" name="${name}">${KX_UNITS.map(([k, l]) => html`<option value="${k}" ${(v || 'mg') === k ? 'selected' : ''}>${l}</option>`)}</select>`;
  const scopeName = (s) => (s === 'g' ? 'Genel · tüm hastaneler' : s === 'h' ? 'Hastane · ' + ((KX.list && KX.list.hospital) || 'bu hastane') : 'Birim · ' + ((KX.list && KX.list.unit) || 'bu birim'));
  const m = openModal({ title, size: 'wide', body: html`<form id="kxItemF" class="stack" data-kx-item>
      ${base ? html`<div class="kx-note info">${icon('layers', 'sm')}<span><b>${KX_SCOPE[base.scope]} kayıt:</b> ${kxSummary(base.data)}. Değiştirdiğiniz değerler yalnız seçtiğiniz düzeyde geçerli olur; ${KX_SCOPE[base.scope].toLocaleLowerCase('tr-TR')} değer yanında gösterilir.</span></div>` : ''}
      ${scopes.length ? html`<div class="field"><label>Yayın düzeyi</label><div class="kx-scopes">${scopes.map((s, i) => html`<label class="kx-scope"><input type="radio" name="scope" value="${s}" ${i === scopes.length - 1 ? 'checked' : ''}><span><b>${KX_SCOPE[s]}</b><em class="tiny">${scopeName(s)}</em></span></label>`)}</div></div>` : ''}
      <div class="grid2"><label class="field"><span>İlaç adı</span><input class="input" name="name" maxlength="80" required value="${d.name || ''}" placeholder="Etken madde"></label>
        <label class="field"><span>Grup (isteğe bağlı)</span><input class="input" name="group" maxlength="40" value="${d.group || ''}" placeholder="Vazoaktif, sedatif…"></label></div>
      <div class="kx-fs"><div class="small"><b>Ampul / flakon</b></div><div class="kx-3">
        <label class="field"><span>İçerik</span><input class="input" name="stock_amount" inputmode="decimal" required value="${n(d.stock_amount)}"></label>
        <label class="field"><span>Birim</span>${unitSel('stock_unit', d.stock_unit)}</label>
        <label class="field"><span>Hacim (mL)</span><input class="input" name="stock_vol" inputmode="decimal" required value="${n(d.stock_vol)}"></label></div></div>
      <div class="kx-fs"><div class="small"><b>Standart hazırlama</b> <span class="faint">(isteğe bağlı: torba / enjektör)</span></div><div class="kx-3">
        <label class="field"><span>İlaç miktarı</span><input class="input" name="mix_amount" inputmode="decimal" value="${n(d.mix_amount)}"></label>
        <label class="field"><span>Birim</span>${unitSel('mix_unit', d.mix_unit || d.stock_unit)}</label>
        <label class="field"><span>Son hacim (mL)</span><input class="input" name="mix_vol" inputmode="decimal" value="${n(d.mix_vol)}"></label></div></div>
      <div class="kx-fs"><div class="small"><b>Doz aralığı</b> <span class="faint">(isteğe bağlı; hesapta aralık dışı uyarı verir)</span></div><div class="kx-3">
        <label class="field"><span>Doz biçimi</span><select class="select" name="dose_format"><option value="">—</option>${KX_ALL_FORMATS.map(([k, l]) => html`<option value="${k}" ${d.dose_format === k ? 'selected' : ''}>${l}</option>`)}</select></label>
        <label class="field"><span>En düşük</span><input class="input" name="dose_min" inputmode="decimal" value="${n(d.dose_min)}"></label>
        <label class="field"><span>En yüksek</span><input class="input" name="dose_max" inputmode="decimal" value="${n(d.dose_max)}"></label></div></div>
      <label class="field"><span>Uygulama yolu ve seyreltici (isteğe bağlı)</span><input class="input" name="route" maxlength="60" value="${d.route || ''}" placeholder="Santral kateter · %5 dekstroz"></label>
      <label class="field"><span>Not (isteğe bağlı)</span><textarea class="textarea" name="note" maxlength="800" placeholder="Hazırlama, geçimlilik, izlem…">${d.note || ''}</textarea></label>
      ${d.pro ? html`<p class="tiny faint" style="margin:0">Bu ilacın hazır hazırlama seçenekleri ve bilgi kartı korunur; standart hazırlama yukarıdaki değerdir.</p>` : ''}
      ${approval && !sa ? html`<p class="tiny faint" style="margin:0">Kaydettiğinizde sistem yöneticisinin onayına gider; onaylanınca yayınlanır.</p>` : ''}
      <div class="small err hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" type="submit" form="kxItemF">${approval && !sa ? 'Onaya gönder' : 'Yayımla'}</button>` });
  $('#kxItemF', m.el).addEventListener('submit', (ev) => {
    ev.preventDefault();
    submitForm(ev.currentTarget, async (fd) => {
      const scope = fd.scope; delete fd.scope;
      if (d.pro) fd.pro = d.pro; // hazır hazırlama seçenekleri ve bilgi kartı formda düzenlenmez, korunur
      const r = await onSave(fd, scope);
      m.close();
      toast(r && r.status === 'pending' ? 'Sistem yöneticisinin onayına gönderildi' : 'Yayımlandı');
    });
  });
}
const kxReload = async () => { await kxLibLoad(); kxCalcRender(); };
ACT['kx-new'] = () => {
  const L = KX.list;
  kxItemForm({ title: 'İlaç hazırlaması ekle', scopes: L.add, approval: L.approval, sa: L.sa,
    onSave: async (data, scope) => { const r = await api('kx.save', { tool: KX.tool, scope, data }); await kxReload(); return r; } });
};
ACT['kx-edit'] = (el) => {
  const it = KX.list.items.find((x) => x.id === +el.dataset.id); if (!it) return;
  kxItemForm({ title: it.title + ' · düzenle', item: it, base: it.base, approval: KX.list.approval, sa: KX.list.sa,
    onSave: async (data) => { const r = await api('kx.save', { tool: KX.tool, id: it.id, data }); await kxReload(); return r; } });
};
ACT['kx-edit-p'] = (el) => {
  const p = KX.list.mine.find((x) => x.id === +el.dataset.id); if (!p) return;
  kxItemForm({ title: p.title + ' · öneriyi düzelt', item: p, approval: true, sa: KX.list.sa,
    onSave: async (data) => { const r = await api('kx.save', { tool: KX.tool, id: p.id, data }); await kxReload(); return r; } });
};
ACT['kx-override'] = (el) => {
  const it = KX.list.items.find((x) => x.id === +el.dataset.id); if (!it) return;
  kxItemForm({ title: it.title + ' · kurum değişikliği', data: it.data, scopes: it.can_override, base: it, approval: KX.list.approval, sa: KX.list.sa,
    onSave: async (data, scope) => { const r = await api('kx.save', { tool: KX.tool, scope, base_id: it.id, data }); await kxReload(); return r; } });
};
ACT['kx-del'] = async (el) => {
  const it = KX.list.items.find((x) => x.id === +el.dataset.id); if (!it) return;
  if (!(await confirmDialog({ title: 'Kaydı kaldır', text: `“${it.title}” (${KX_SCOPE[it.scope]}) listeden kaldırılsın mı? Geçmişi saklanır.${it.base ? ' Kaldırınca üst düzeydeki değer yeniden görünür.' : ''}`, ok: 'Kaldır', danger: true }))) return;
  try { await api('kx.delete', { tool: KX.tool, id: it.id }); if (KX.sel && KX.sel.id === it.id) KX.sel = null; toast('Kaldırıldı'); await kxReload(); } catch (e) { toast(e.message, 'err'); }
};
ACT['kx-withdraw'] = async (el) => {
  if (!(await confirmDialog({ title: 'Öneriyi geri çek', text: 'Bu öneri silinsin mi?', ok: 'Geri çek', danger: true }))) return;
  try { await api('kx.delete', { tool: KX.tool, id: +el.dataset.id }); toast('Öneri geri çekildi'); await kxLibLoad(); } catch (e) { toast(e.message, 'err'); }
};
ACT['kx-hist'] = async (el) => {
  let r;
  try { r = await api('kx.history', { tool: KX.tool, id: +el.dataset.id }); } catch (e) { toast(e.message, 'err'); return; }
  openModal({ title: 'Değişiklik geçmişi', body: kxHistHtml(r.items), foot: html`<button class="btn" data-close>Kapat</button>` });
};
const KX_ACTION = { create: 'Eklendi', edit: 'Değiştirildi', override: 'Kurum değişikliği', archive: 'Kaldırıldı' };
function kxHistHtml(items) {
  return html`<div class="list">${items.length ? items.map((x) => html`<div class="list-row"><div class="grow" style="min-width:0">
    <div class="lr-t">Sürüm ${x.version} · ${KX_ACTION[x.action] || x.action}</div>
    <div class="lr-s">${fmtDate(x.at)} ${x.at.slice(11, 16)} · ${x.by_name}${x.by_unit && x.by_unit !== x.by_name ? ' (' + x.by_unit + ')' : ''}${x.approved_by ? ' · onaylayan: ' + x.approved_by : ''}</div>
    <div class="small" style="margin-top:4px">${kxSummary(x.data)}</div></div></div>`) : html`<div class="list-row small muted">Kayıt yok.</div>`}</div>`;
}

/** Onay satırı (birimde sanal sistem yöneticisi ve panel ortak) */
function kxApprovalRow(p, act) {
  const before = p.before;
  return html`<div class="list-row kx-appr"><div class="grow" style="min-width:0">
    <div class="lr-t">${p.title}${p.data && p.data.calc ? html` <span class="badge">Hesaplayıcı notu</span>` : p.data && p.data.kind === 'note' ? html` <span class="badge">Rehber notu</span>` : p.data && p.data.kind === 'entry' ? html` <span class="badge">Karar Rehberi</span>` : p.data && ['area', 'list', 'video'].includes(p.data.kind) ? html` <span class="badge">Akademi · ${{ area: 'alan', list: 'liste', video: 'video' }[p.data.kind]}</span>` : ''} <span class="badge tone-${KX_TONE[p.scope]}">${KX_SCOPE[p.scope]}</span> ${before ? html`<span class="badge warn">${before.kind === 'edit' ? 'Değişiklik' : 'Kurum değişikliği'}</span>` : html`<span class="badge info">Yeni</span>`}</div>
    <div class="lr-s">${p.by_unit}${p.hospital ? ' · ' + p.hospital : ''} · ${p.by_name} · ${fmtRel(p.updated_at)}</div>
    ${before ? html`<div class="small kx-diff"><span class="faint">Önce:</span> ${kxSummary(before.data)}</div>` : ''}
    <div class="small kx-diff"><span class="faint">${before ? 'Sonra:' : 'Öneri:'}</span> ${kxSummary(p.data)}</div>
    ${p.data.note && !p.data.calc ? html`<div class="tiny faint" style="white-space:pre-wrap">${p.data.note}</div>` : ''}
    <div class="row" style="gap:6px;margin-top:8px"><button class="btn sm primary" data-act="${act}" data-id="${p.id}" data-ok="1">${icon('check', 'sm')}<span>Onayla</span></button>
      <button class="btn sm ghost danger" data-act="${act}" data-id="${p.id}" data-ok="0">${icon('x', 'sm')}<span>Reddet</span></button></div></div></div>`;
}
async function kxDecideAsk(el) {
  const ok = el.dataset.ok === '1';
  let reason = '';
  if (!ok) { reason = await promptDialog({ title: 'Öneriyi reddet', label: 'Neden (öneriyi gönderen birim görür)', multiline: true, ok: 'Reddet', danger: true }); if (!reason) return null; }
  return { id: +el.dataset.id, ok, reason };
}
ACT['kx-decide'] = async (el) => {
  const d = await kxDecideAsk(el); if (!d) return;
  try { await api('kx.decide', Object.assign({ tool: KX.tool }, d)); toast(d.ok ? 'Onaylandı ve yayımlandı' : 'Reddedildi'); await kxReload(); } catch (e) { toast(e.message, 'err'); }
};

/* ================= Sistem yöneticisi paneli: Klinik sekmesi ================= */
const KXS = { tool: 'doz', scope: 'g', sid: 0, days: 30, level: 'g', lid: 0, trail: [], stool: '' };
async function kxSaRender(box) {
  let r;
  try { r = await api('sa.kx.get'); } catch (e) { if (e.status === 401) { S.sa = null; return start(); } setHTML(box, html`<div class="card card-pad small">${e.message}</div>`); return; }
  KXS.data = r;
  const cnt = (k, s) => ((r.counts[k] || {})[s] || 0);
  setHTML(box, html`<div class="stack">
    <div class="card"><div class="card-head"><h3>${icon('checkCircle', 'sm')} Onay bekleyen değişiklikler ${r.pending.length ? html`<span class="badge warn">${r.pending.length}</span>` : ''}</h3></div>
      <div class="list">${r.pending.length ? r.pending.map((p) => kxApprovalRow(p, 'kxs-decide')) : html`<div class="list-row small muted">Bekleyen öneri yok.</div>`}</div></div>
    <div class="card"><div class="card-head"><h3>${icon('stethoscope', 'sm')} Araçlar</h3><button class="btn sm" data-act="kxs-mods">${icon('sliders', 'sm')}<span>Tüm birimlerde aç / kapat</span></button></div>
      <div class="list">${r.tools.map((t) => html`<div class="list-row"><span class="cat-ico sm tone-${(kxTool(t.key) || {}).tone || 'violet'}">${icon((kxTool(t.key) || {}).icon || 'flask')}</span>
        <div class="grow"><div class="lr-t">${t.name} <span class="badge ${t.on_all ? 'success' : ''}">${t.on_all ? 'Tüm birimlerde açık' : 'Genelde kapalı'}</span></div>
          <div class="lr-s">${t.key === 'kangazi' ? html`İçerik kaydı yok; yorum tarayıcıda yapılır. Görüntüden okuma: <b>${r.kg && r.kg.ocr_on ? 'açık' : 'kapalı'}</b>.` : t.key === 'atlas' ? 'İçerik kaydı yok; seçimler kaydedilmez.' : html`Yayındaki içerik: genel ${cnt(t.key, 'g')} · hastane ${cnt(t.key, 'h')} · birim ${cnt(t.key, 't')}.`} Hastane ya da birim bazında açmak için Birimler sekmesinde “Modüller”.</div></div>
        ${t.key === 'kangazi' ? html`<button class="btn sm" data-act="kxs-kg">${icon('camera', 'sm')}<span>Görüntüden okuma</span></button>` : t.key === 'atlas' ? '' : html`<button class="btn sm" data-act="kxs-gen" data-t="${t.key}">${icon('list', 'sm')}<span>${t.key === 'hesap' ? 'Genel notlar' : 'Genel içerik'}</span></button>`}</div>`)}</div></div>
    <div class="card card-pad stack" id="kxsCfg"></div>
    <div class="card card-pad stack" id="kxsStats"></div></div>`);
  kxsCfgRender();
  kxsStatsLoad();
}
ACT['kxs-mods'] = () => { if (typeof sysModules === 'function') sysModules('all', 0, 'Tüm birimler'); };
ACT['kxs-decide'] = async (el) => {
  const d = await kxDecideAsk(el); if (!d) return;
  try { await api('sa.kx.decide', d); toast(d.ok ? 'Onaylandı ve yayımlandı' : 'Reddedildi'); kxSaRender($('#sysBody')); } catch (e) { toast(e.message, 'err'); }
};

/* Kim ekler, onay, hastane içeriği ekleyen birimler */
function kxsCfgVal(k) { const c = KXS.data.cfg.find((x) => x.scope === KXS.scope && x.sid === KXS.sid && x.tool === KXS.tool && x.k === k); return c ? c.v : null; }
function kxsCfgRender() {
  const el = $('#kxsCfg'); if (!el) return;
  const r = KXS.data, hs = r.hospitals;
  const sc = KXS.scope, au = kxsCfgVal('unit_author'), ap = kxsCfgVal('approval'), hu = kxsCfgVal('hosp_units') || [];
  const hosp = sc === 'h' ? hs.find((h) => h.id === KXS.sid) : null;
  const opt = (name, v, l, cur) => html`<button type="button" class="${(cur == null ? 'inherit' : cur) === v ? 'on' : ''}" data-v="${v}">${l}</button>`;
  const inh = sc === 'g' ? null : 'Üst düzeye uy';
  setHTML(el, html`<div class="row wrap" style="gap:8px;justify-content:space-between"><h3 style="margin:0">${icon('shield', 'sm')} Kim içerik ekler ve onay</h3>
      <div class="row wrap" style="gap:6px"><select class="select" data-change="kxs-tool" aria-label="Araç">${r.tools.filter((t) => !(kxTool(t.key) || {}).noItems).map((t) => html`<option value="${t.key}" ${KXS.tool === t.key ? 'selected' : ''}>${t.name}</option>`)}</select>
      <select class="select" data-change="kxs-scope" aria-label="Kapsam"><option value="g:0" ${sc === 'g' ? 'selected' : ''}>Genel (tüm birimler)</option>
        ${hs.map((h) => html`<optgroup label="${h.name}"><option value="h:${h.id}" ${sc === 'h' && KXS.sid === h.id ? 'selected' : ''}>${h.name} · hastane</option>${h.tenants.map((t) => html`<option value="t:${t.id}" ${sc === 't' && KXS.sid === t.id ? 'selected' : ''}>${t.name}</option>`)}</optgroup>`)}</select></div></div>
    <p class="small muted" style="margin:0">Genel içeriği yalnız sistem yöneticisi ekler. Birim düzeyinde kimin ekleyeceği ve değişikliklerin onaya düşüp düşmeyeceği genel → hastane → birim sırasıyla ayarlanır; özel olan geçerlidir. Sistem yöneticisi her düzeyde her zaman ekleyebilir.</p>
    <div class="field"><label>Birim içeriğini kim ekler</label><div class="seg kxs-seg" data-k="unit_author">${inh ? opt('a', 'inherit', inh, au) : ''}${Object.entries(r.authors).map(([k, l]) => opt('a', k, l, au == null && sc === 'g' ? 'admin' : au))}</div></div>
    <div class="field"><label>Hastane / birim değişikliği onaya düşsün mü</label><div class="seg kxs-seg" data-k="approval">${inh ? opt('p', 'inherit', inh, ap) : ''}${opt('p', '1', 'Evet, sistem yöneticisi onaylar', ap == null && sc === 'g' ? '1' : ap)}${opt('p', '0', 'Hayır, doğrudan yayınlanır', ap)}</div></div>
    ${hosp ? html`<div class="field"><label>Hastane düzeyinde içerik ekleyebilen birimler</label><p class="tiny faint" style="margin:0 0 6px">Örneğin eczane ya da eğitim birimi. Seçilen birimin yöneticisi (ve ayara göre sorumlusu) hastanenin tüm birimlerine görünen içerik ekler.</p>
      <div class="kx-checks">${hosp.tenants.length ? hosp.tenants.map((t) => html`<label class="row" style="gap:8px"><input type="checkbox" class="kxs-hu" value="${t.id}" ${hu.includes(t.id) ? 'checked' : ''}><span class="small">${t.name}</span></label>`) : html`<span class="small muted">Bu hastanede birim yok.</span>`}</div></div>` : ''}
    <div><button class="btn primary" data-act="kxs-cfg-save">Kaydet</button></div>`);
}
CHANGE['kxs-tool'] = (el) => { KXS.tool = el.value; kxsCfgRender(); };
CHANGE['kxs-scope'] = (el) => { const [s, id] = el.value.split(':'); KXS.scope = s; KXS.sid = +id; kxsCfgRender(); };
document.addEventListener('click', (ev) => { const b = ev.target.closest('.kxs-seg button'); if (b) $$('button', b.parentNode).forEach((x) => x.classList.toggle('on', x === b)); });
ACT['kxs-cfg-save'] = (el) => busy(el, async () => {
  const p = { tool: KXS.tool, scope: KXS.scope, sid: KXS.sid };
  $$('.kxs-seg').forEach((sg) => { const on = $('button.on', sg); if (on) p[sg.dataset.k] = on.dataset.v; });
  if (KXS.scope === 'h') p.hosp_units = $$('.kxs-hu').filter((x) => x.checked).map((x) => +x.value);
  try { await api('sa.kx.cfg', p); toast('Kaydedildi'); KXS.data = await api('sa.kx.get'); kxsCfgRender(); } catch (e) { toast(e.message, 'err'); }
});

/* Genel içerik (panelden) */
ACT['kxs-gen'] = async (el) => {
  const tool = el.dataset.t;
  let r;
  try { r = await api('sa.kx.items', { tool, scope: 'g' }); } catch (e) { toast(e.message, 'err'); return; }
  const m = openModal({ title: (kxTool(tool) || {}).name + ' · genel içerik', size: 'wide', body: html`<div class="stack">
      <p class="small muted" style="margin:0">Genel içerik, aracın açık olduğu tüm hastanelerde görünür. Hastaneler ve birimler kendi değişikliklerini yapabilir; yanında genel değer gösterilir.</p>
      <div class="list" id="kxsGenL">${r.items.length ? r.items.map((it) => html`<div class="list-row"><div class="grow" style="min-width:0"><div class="lr-t">${it.title}</div><div class="lr-s">${kxSummary(it.data)}</div></div>
        <button class="btn sm icon ghost" data-act="kxs-gen-edit" data-id="${it.id}" aria-label="Düzenle">${icon('edit', 'sm')}</button><button class="btn sm icon ghost" data-act="kxs-gen-del" data-id="${it.id}" aria-label="Kaldır">${icon('trash', 'sm')}</button></div>`)
        : html`<div class="list-row small muted">Henüz genel içerik yok.</div>`}</div></div>`,
  foot: html`<button class="btn" data-close>Kapat</button>${tool === 'doz' || tool === 'karar' || tool === 'akademi' ? html`<button class="btn" data-act="kxs-import">${icon('upload', 'sm')}<span>İçe aktar</span></button>` : ''}<button class="btn primary" data-act="kxs-gen-new">${icon('plus', 'sm')}<span>Ekle</span></button>` });
  KXS.gen = { tool, items: r.items, modal: m };
};
const kxsGenReopen = () => { const g = KXS.gen; if (g) { g.modal.close(); ACT['kxs-gen']({ dataset: { t: g.tool } }); } };
ACT['kxs-gen-new'] = () => (KXS.gen.tool === 'hesap' ? kxsNoteForm(null) : KXS.gen.tool === 'karar' ? kxsKararForm(null) : KXS.gen.tool === 'akademi' ? kxsAkademiForm(null) : kxItemForm({ title: 'Genel içerik ekle', sa: true, onSave: async (data) => { const r = await api('sa.kx.save', { tool: KXS.gen.tool, data }); kxsGenReopen(); return r; } }));
ACT['kxs-gen-edit'] = (el) => { const it = KXS.gen.items.find((x) => x.id === +el.dataset.id); if (!it) return; if (KXS.gen.tool === 'hesap') { kxsNoteForm(it); return; } if (KXS.gen.tool === 'karar') { kxsKararForm(it); return; } if (KXS.gen.tool === 'akademi') { kxsAkademiForm(it); return; } kxItemForm({ title: it.title + ' · düzenle', item: it, sa: true, onSave: async (data) => { const r = await api('sa.kx.save', { tool: KXS.gen.tool, id: it.id, data }); kxsGenReopen(); return r; } }); };
ACT['kxs-gen-del'] = async (el) => {
  const it = KXS.gen.items.find((x) => x.id === +el.dataset.id); if (!it) return;
  if (!(await confirmDialog({ title: 'Genel içeriği kaldır', text: `“${it.title}” tüm hastanelerden kaldırılsın mı? Geçmişi saklanır.`, ok: 'Kaldır', danger: true }))) return;
  try { await api('sa.kx.delete', { id: it.id }); toast('Kaldırıldı'); kxsGenReopen(); } catch (e) { toast(e.message, 'err'); }
};

/** Panelden genel Karar Rehberi kaydı (form klinik-karar.js'te) */
async function kxsKararForm(it) {
  try { await kxLoadKarar(); } catch (e) { toast(e.message, 'err'); return; }
  if (it && it.data.kind === 'note') {
    // Genel not: yalnız metni düzenlenir (yeni genel not, birime girip kaydın altından eklenir)
    const note = await promptDialog({ title: it.title + ' · genel not', label: 'Not', multiline: true, value: it.data.note, ok: 'Kaydet' });
    if (!note) return;
    try { await api('sa.kx.save', { tool: 'karar', id: it.id, data: Object.assign({}, it.data, { note }) }); toast('Kaydedildi'); kxsGenReopen(); } catch (e) { toast(e.message, 'err'); }
    return;
  }
  kbEntryForm({ title: it ? it.title + ' · genel kayıt' : 'Genel rehber kaydı ekle', item: it, sa: true, cats: KXS.gen.items.map((x) => x.data.cat),
    onSave: async (data) => { const r = await api('sa.kx.save', Object.assign({ tool: 'karar', data }, it ? { id: it.id } : {})); kxsGenReopen(); return Object.assign({ status: 'live' }, r); } });
}
/** Kan Gazı: görüntüden okuma ayarları (yalnız sistem yöneticisi). Anahtar sunucuda şifreli durur, geri gösterilmez. */
ACT['kxs-kg'] = () => {
  const g = (KXS.data && KXS.data.kg) || {};
  const m = openModal({ title: 'Kan Gazı · görüntüden okuma', body: html`<form id="kxsKgF" class="stack" autocomplete="off">
      <p class="small muted" style="margin:0">Açıkken kullanıcılar kan gazı cihaz çıktısının fotoğrafını çekip değerleri alanlara okutabilir. Fotoğraf yalnız okuma isteğinde OpenAI servisine gönderilir (kayıt tutulmaması istenir); sunucuda saklanmaz, günlüğe yazılmaz. Kullanıcı göndermeden önce fotoğrafta hasta kimliği görünmediğini onaylar.</p>
      ${!g.curl ? html`<p class="small" style="margin:0;color:var(--danger)">Sunucuda cURL yok: okuma çalışmaz.</p>` : ''}
      <label class="row" style="gap:8px"><input type="checkbox" name="ocr_on" ${g.ocr_on ? 'checked' : ''}><span class="small"><b>Görüntüden okuma açık</b> (Kan Gazı açık olan tüm birimlerde)</span></label>
      <label class="field"><span class="small">OpenAI API anahtarı ${g.key_set ? html`<span class="badge success">kayıtlı</span>` : html`<span class="badge">yok</span>`}</span>
        <input class="input" name="key" type="password" autocomplete="new-password" placeholder="${g.key_set ? 'Değiştirmek için yeni anahtarı yazın' : 'sk-…'}"></label>
      ${g.key_set ? html`<label class="row" style="gap:8px"><input type="checkbox" name="key_del"><span class="small">Kayıtlı anahtarı sil (okuma kapanır)</span></label>` : ''}
      <div class="row wrap" style="gap:10px"><label class="field grow"><span class="small">Model</span><input class="input" name="model" value="${g.model || 'gpt-4.1-mini'}"></label>
        <label class="field" style="width:180px"><span class="small">Kişi başı günlük sınır</span><input class="input" name="limit" inputmode="numeric" value="${g.limit || 30}"></label></div></form>`,
    foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" data-act="kxs-kg-save">Kaydet</button>` });
  KXS.kgModal = m;
};
ACT['kxs-kg-save'] = (el) => busy(el, async () => {
  const f = $('#kxsKgF'); if (!f) return;
  const d = formData(f), p = { ocr_on: !!d.ocr_on, model: String(d.model || '').trim(), limit: parseInt(d.limit, 10) || 0 };
  if (d.key_del) p.key = ''; else if (String(d.key || '').trim()) p.key = String(d.key).trim();
  if (p.ocr_on && !p.key && (d.key_del || !(KXS.data.kg || {}).key_set)) { toast('Okumayı açmak için API anahtarı girin.', 'err'); return; }
  try { const r = await api('sa.kg.cfg', p); KXS.data.kg = r.kg; toast(r.kg.ocr_on ? 'Kaydedildi: görüntüden okuma açık' : 'Kaydedildi: görüntüden okuma kapalı'); if (KXS.kgModal) KXS.kgModal.close(); kxSaRender($('#sysBody')); } catch (e) { toast(e.message, 'err'); }
});
ACT['kxs-import'] = async () => {
  if (KXS.gen && KXS.gen.tool === 'doz') { kxDozImportDialog(kxsGenReopen); return; }
  const ak = KXS.gen && KXS.gen.tool === 'akademi';
  try { await (ak ? kxLoadAkademi() : kxLoadKarar()); } catch (e) { toast(e.message, 'err'); return; }
  if (ak) kaImportDialog(kxsGenReopen); else kbImportDialog();
};
/** Doz Hesaplama genel ilaç listesini içe aktar (ör. eski sitenin hazır ilaç hesaplayıcıları) */
function kxDozImportDialog(done) {
  const m = openModal({ title: 'Doz Hesaplama · içe aktar', body: html`<form id="kxDozImpF" class="stack">
      <p class="small muted" style="margin:0">JSON dosyası seçin: ilaç dizisi ya da <code>{"items": [...]}</code>. Her ilaçta <code>name</code>, <code>stock_amount</code>, <code>stock_unit</code>, <code>stock_vol</code>; isteğe bağlı <code>group</code>, <code>mix_amount</code> / <code>mix_unit</code> / <code>mix_vol</code>, <code>dose_format</code>, <code>dose_min</code>, <code>dose_max</code>, <code>route</code>, <code>note</code> ve hazır hazırlama seçenekleri ile bilgi kartı için <code>pro</code>. Aynı adlı genel ilaç atlanır ya da güncellenir.</p>
      <input class="input" type="file" name="file" accept=".json,application/json" required>
      <label class="row" style="gap:8px"><input type="checkbox" name="replace"><span class="small">Aynı adlı genel ilaç varsa güncelle (işaretsizse atlanır)</span></label>
      <div id="kxDozImpOut"></div><div class="small err hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Kapat</button><button class="btn primary" type="submit" form="kxDozImpF">${icon('upload', 'sm')}<span>İçe aktar</span></button>` });
  $('#kxDozImpF', m.el).addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = ev.currentTarget;
    submitForm(f, async () => {
      const file = f.elements.file.files[0];
      if (!file) throw new Error('Dosya seçin.');
      if (file.size > 8 * 1024 * 1024) throw new Error('Dosya en çok 8 MB olabilir.');
      let j;
      try { j = JSON.parse(await file.text()); } catch (e) { throw new Error('Dosya geçerli bir JSON değil.'); }
      const items = Array.isArray(j) ? j : j && Array.isArray(j.items) ? j.items : null;
      if (!items || !items.length) throw new Error('Dosyada kayıt bulunamadı.');
      if (items.length > 2000) throw new Error('Bir seferde en çok 2000 kayıt aktarılır.');
      const r = await api('sa.kx.import', { tool: 'doz', items, replace: f.elements.replace.checked ? 1 : 0 });
      setHTML($('#kxDozImpOut', m.el), html`<div class="kx-note ${r.error_count ? '' : 'info'}">${icon('info', 'sm')}<span>${r.added} ilaç eklendi, ${r.updated} güncellendi, ${r.skipped} atlandı${r.error_count ? ', ' + r.error_count + ' hatalı' : ''}.</span></div>
        ${r.errors.length ? html`<div class="list" style="max-height:200px;overflow:auto">${r.errors.map((e) => html`<div class="list-row small"><span>${e.row}. ${e.name || '(adsız)'}: ${e.error}</span></div>`)}</div>` : ''}`);
      if (done && (r.added || r.updated) && !r.error_count) setTimeout(() => { m.close(); done(); toast(r.added + ' ilaç eklendi'); }, 1200);
    });
  });
}
/** Panelden genel Akademi içeriği (form klinik-akademi.js'te): yeni → tür seçimi */
async function kxsAkademiForm(it) {
  try { await kxLoadAkademi(); } catch (e) { toast(e.message, 'err'); return; }
  if (it) kaSaForm(it.data.kind, it, KXS.gen.items, kxsGenReopen); else kaSaPick(KXS.gen.items, kxsGenReopen);
}

/** Panelden genel hesaplayıcı notu: hesaplayıcı seç + not */
async function kxsNoteForm(it) {
  try { await kxLoadHesap(); } catch (e) { toast(e.message, 'err'); return; }
  const m = openModal({ title: it ? it.title + ' · genel not' : 'Genel hesaplayıcı notu ekle', body: html`<form id="kxsNoteF" class="stack">
      <label class="field"><span>Hesaplayıcı</span><select class="select" name="calc" ${it ? 'disabled' : ''}>${KH_CALCS.map((c) => html`<option value="${c.key}" ${it && it.data.calc === c.key ? 'selected' : ''}>${c.name} · ${c.cat}</option>`)}</select></label>
      <label class="field"><span>Not</span><textarea class="textarea" name="note" maxlength="1500" rows="6" required>${it ? it.data.note : ''}</textarea></label>
      <p class="tiny faint" style="margin:0">Genel not, aracın açık olduğu tüm hastanelerde bu hesaplayıcının altında görünür. Hasta bilgisi yazmayın.</p>
      <div class="small err hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" type="submit" form="kxsNoteF">Yayımla</button>` });
  $('#kxsNoteF', m.el).addEventListener('submit', (ev) => {
    ev.preventDefault();
    submitForm(ev.currentTarget, async (fd) => {
      const key = it ? it.data.calc : fd.calc, c = KH_BY[key];
      await api('sa.kx.save', Object.assign({ tool: 'hesap', data: { calc: key, name: c ? c.name : it.title, note: fd.note } }, it ? { id: it.id } : {}));
      m.close(); toast('Yayımlandı'); kxsGenReopen();
    });
  });
}

/* Kullanım istatistikleri: Tüm hastaneler → hastane → birim → kişi */
async function kxsStatsLoad() {
  const el = $('#kxsStats'); if (!el) return;
  let r;
  KXS.loading = true;
  try {
    r = await api('sa.kx.stats', { days: KXS.days, level: KXS.level, id: KXS.lid, tool: KXS.stool });
    if (r.calcs && r.calcs.length) await kxLoadHesap().catch(() => {});
  } catch (e) { setHTML(el, html`<div class="small">${e.message}</div>`); return; } finally { KXS.loading = false; }
  const cname = (k) => (typeof KH_BY === 'object' && KH_BY[k] ? KH_BY[k].name : k);
  const days = [];
  for (let i = r.days - 1; i >= 0; i--) { const d = new Date(Date.now() - i * 86400000); days.push(ymd(d)); }
  const ser = days.map((d) => { const x = r.series[d] || { opens: 0, calcs: 0 }; return { d, v: x.opens + x.calcs, o: x.opens, c: x.calcs }; });
  const max = Math.max(1, ...ser.map((x) => x.v));
  const rowKind = { h: 'hastane', t: 'birim', u: 'kişi' };
  const trail = [{ level: 'g', id: 0, name: 'Tüm hastaneler' }].concat(KXS.trail);
  setHTML(el, html`<div class="row wrap" style="gap:8px;justify-content:space-between"><h3 style="margin:0">${icon('chart', 'sm')} Kullanım istatistikleri</h3>
      <div class="row wrap" style="gap:6px"><select class="select" data-change="kxs-stool" aria-label="Araç"><option value="">Tüm araçlar</option>${KXS.data.tools.map((t) => html`<option value="${t.key}" ${KXS.stool === t.key ? 'selected' : ''}>${t.name}</option>`)}</select>
        <div class="seg">${[7, 30, 90, 365].map((d) => html`<button type="button" class="${KXS.days === d ? 'on' : ''}" data-act="kxs-days" data-d="${d}">${d === 365 ? '1 yıl' : d + ' gün'}</button>`)}</div></div></div>
    <nav class="kx-trail small" aria-label="Düzey">${trail.map((t, i) => i < trail.length - 1 ? html`<button type="button" class="linkish" data-act="kxs-up" data-i="${i}">${t.name}</button> › ` : html`<b>${t.name}</b>`)}</nav>
    <div class="kx-stats">
      <div class="kx-stat"><span>Açılış</span><strong>${r.total.opens.toLocaleString('tr-TR')}</strong></div>
      <div class="kx-stat"><span>Hesaplama</span><strong>${r.total.calcs.toLocaleString('tr-TR')}</strong></div>
      <div class="kx-stat"><span>Kullanan kişi</span><strong>${r.total.users.toLocaleString('tr-TR')}</strong></div>
      <div class="kx-stat"><span>${KXS.level === 't' ? 'Son kullanım' : 'Kullanan birim'}</span><strong>${KXS.level === 't' ? (r.total.last ? fmtDate(r.total.last) : '—') : r.total.units.toLocaleString('tr-TR')}</strong></div></div>
    <div class="kx-bars" role="img" aria-label="${'Günlük kullanım, son ' + r.days + ' gün'}">${ser.map((x) => html`<span class="kx-bar" style="height:${Math.round((x.v / max) * 100)}%" title="${fmtDate(x.d)}: ${x.o} açılış, ${x.c} hesaplama"></span>`)}</div>
    <div class="row tiny faint" style="justify-content:space-between"><span>${fmtDate(r.from)}</span><span>${fmtDate(r.to)}</span></div>
    ${!KXS.stool && r.tools.length > 1 ? html`<div class="small">${r.tools.map((t) => html`<span class="badge" style="margin-right:6px">${t.name}: ${t.opens + t.calcs}</span>`)}</div>` : ''}
    <div class="table-wrap"><table class="kx-table"><thead><tr><th>${KXS.level === 'g' ? 'Hastane' : KXS.level === 'h' ? 'Birim' : 'Kişi'}</th><th>Açılış</th><th>Hesaplama</th>${KXS.level !== 't' ? html`<th>Kişi</th>` : ''}<th>Son</th></tr></thead>
      <tbody>${r.rows.length ? r.rows.map((x) => html`<tr>${x.kind !== 'u' ? html`<td><button type="button" class="linkish" data-act="kxs-down" data-k="${x.kind}" data-id="${x.id}" data-n="${x.name}">${x.name}</button></td>` : html`<td>${x.name}</td>`}
        <td>${x.opens}</td><td>${x.calcs}</td>${KXS.level !== 't' ? html`<td>${x.users}</td>` : ''}<td>${x.last ? fmtDate(x.last) : '—'}</td></tr>`)
        : html`<tr><td colspan="5" class="muted small">Bu dönemde kullanım yok.</td></tr>`}</tbody></table></div>
    ${r.guides && r.guides.length ? html`<div><h4 class="small" style="margin:6px 0">En çok açılan rehber kayıtları</h4><div class="table-wrap"><table class="kx-table"><thead><tr><th>Kayıt</th><th>Açılış</th><th>Kişi</th></tr></thead>
      <tbody>${r.guides.map((x) => html`<tr><td>${x.name}</td><td>${x.n}</td><td>${x.users}</td></tr>`)}</tbody></table></div></div>` : ''}
    ${r.videos && r.videos.length ? html`<div><h4 class="small" style="margin:6px 0">En çok izlenen Akademi videoları</h4><div class="table-wrap"><table class="kx-table"><thead><tr><th>Video</th><th>Oynatma</th><th>Kişi</th></tr></thead>
      <tbody>${r.videos.map((x) => html`<tr><td>${x.name}</td><td>${x.n}</td><td>${x.users}</td></tr>`)}</tbody></table></div></div>` : ''}
    ${r.calcs && r.calcs.length ? html`<div><h4 class="small" style="margin:6px 0">En çok kullanılan hesaplayıcılar</h4><div class="table-wrap"><table class="kx-table"><thead><tr><th>Hesaplayıcı</th><th>Hesaplama</th><th>Kişi</th></tr></thead>
      <tbody>${r.calcs.map((x) => html`<tr><td>${cname(x.key)}</td><td>${x.n}</td><td>${x.users}</td></tr>`)}</tbody></table></div></div>` : ''}
    <p class="tiny faint" style="margin:0">Sayılan: aracın açılması ve “Hesapla” (Hesaplayıcılarda sonucun çıkması, Karar Rehberi'nde kaydın açılması, Akademi'de videonun oynatılması). Girilen değerler ve hasta bilgisi kaydedilmez. Sistem yöneticisinin birimdeki kullanımı sayılmaz. ${KXS.level === 'g' ? 'Ayrıntı için bir ' + rowKind.h + ' seçin.' : KXS.level === 'h' ? 'Kişi bazında görmek için bir birim seçin.' : ''}</p>`);
}
CHANGE['kxs-stool'] = (el) => { KXS.stool = el.value; kxsStatsLoad(); };
ACT['kxs-days'] = (el) => { KXS.days = +el.dataset.d; kxsStatsLoad(); };
ACT['kxs-down'] = (el) => { if (KXS.loading) return; KXS.level = el.dataset.k; KXS.lid = +el.dataset.id; KXS.trail.push({ level: KXS.level, id: KXS.lid, name: el.dataset.n }); kxsStatsLoad(); };
ACT['kxs-up'] = (el) => {
  if (KXS.loading) return;
  const i = +el.dataset.i;
  KXS.trail = KXS.trail.slice(0, i);
  const t = i === 0 ? { level: 'g', id: 0 } : KXS.trail[i - 1];
  KXS.level = t.level; KXS.lid = t.id; kxsStatsLoad();
};
