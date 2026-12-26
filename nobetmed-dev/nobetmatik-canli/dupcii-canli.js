/* NöbetMatik PRO eki: dupcii ile canlı çalışma (dupcii 5.15.0)
 *
 * 1) NöbetMatik → dupcii: bir ay bir kez "dupcii'ye aktar" ile gönderildikten sonra o aydaki her değişiklik kaydedilince kendiliğinden gider.
 * 2) dupcii → NöbetMatik: gelen nöbet istekleri 20 saniyede bir sorulur ve takvime kendiliğinden işlenir.
 *    Kişinin o gün nöbeti varsa yıllık izin KENDİLİĞİNDEN işlenmez (nöbet boş kalmasın): üstteki bantta sorumluyu bekler. Değişimler de bantta bekler.
 *
 * Sunucuda değişiklik gerekmez; sayfanın var olan işlevlerini ve uçlarını (dupcii_push, ext_events, ext_event_mark) kullanır.
 * Kurulum: index.html'de ana betikten SONRA, </body> öncesine:  <script src="dupcii-canli.js?v=1"></script>
 */
(function () {
  'use strict';
  const GEREKLI = ['apiCall', 'saveState', 'switchService', 'onPeriodChange', 'buildDupciiXlsx', 'blobToBase64', 'loadDupciiConn', 'loadExt', 'applyExtEvents', 'renderExtBanner', 'renderExtBox',
    'dupciiCellText', 'getDaysInMonth', 'getPeriodKey', 'periodStr', 'nameKeyJs', 'getActiveServiceName', 'normalizeRole', 'isEmployee', 'ortakKilit', 'showToast'];
  const eksik = GEREKLI.filter((f) => typeof window[f] !== 'function');
  if (eksik.length) { console.warn('[dupcii-canli] çalışmadı, bulunamayan işlevler:', eksik.join(', ')); return; }

  const BEKLE = 5000;       // son değişiklikten sonra (ms)
  const SOR = 20000;        // istekleri sorma aralığı (ms)
  const kuyruk = new Map(); // 'servis|YYYY-AA' → hazır gönderim
  let zaman = null, gonderiyor = false, hata = '', deneme = 0, sonEl = 0, istekSuruyor = false, olcum = null;

  const anahtar = () => state.activeService + '|' + periodStr(state.year, state.month);
  // Canlı aylar hesapla birlikte saklanır (başka cihazda da geçerli); son gönderilenin özeti yalnız bu cihazda durur
  const depo = (k) => 'nm_dupciiCanli_' + (currentUser ? currentUser.id : 0) + '_' + k;
  const son = (k) => { try { return JSON.parse(localStorage.getItem(depo(k))) || {}; } catch (e) { return {}; } };
  const sonYaz = (k, v) => { try { localStorage.setItem(depo(k), JSON.stringify(v)); } catch (e) { /* özel pencere */ } };
  const canli = (k) => (state.dupciiCanli ? !!state.dupciiCanli[k] : son(k).c === 1);
  function canliYap(k, ac) {
    if (canli(k) === ac && state.dupciiCanli) return;
    state.dupciiCanli = Object.assign({}, state.dupciiCanli);
    // eski aylar birikmesin
    Object.keys(state.dupciiCanli).sort((a, b) => a.split('|')[1].localeCompare(b.split('|')[1])).slice(0, -24).forEach((x) => { delete state.dupciiCanli[x]; });
    if (ac) state.dupciiCanli[k] = 1; else { delete state.dupciiCanli[k]; kuyruk.delete(k); sonYaz(k, {}); }
    scheduleServerSave();
  }

  function ozet() { // listenin dupcii'yi ilgilendiren hâli
    const n = getDaysInMonth(state.year, state.month); let say = 0;
    const l = (state.staff || []).map((s) => {
      const g = []; for (let d = 1; d <= n; d++) { const t = dupciiCellText((state.schedule[s.id] || {})[d]); if (t) say++; g.push(t); }
      return [s.name, normalizeRole(s.role), g.join(',')];
    });
    const m = JSON.stringify([getActiveServiceName(), l]); let h = 5381, h2 = 52711;
    for (let i = 0; i < m.length; i++) { const c = m.charCodeAt(i); h = (h * 33 ^ c) >>> 0; h2 = (h2 * 31 + c) >>> 0; }
    return { h: h.toString(36) + h2.toString(36) + m.length, n: say };
  }

  /** Ekrandaki ay son gönderimden farklıysa sıraya al */
  function yakala() {
    clearTimeout(olcum);
    if (!hazir() || distributing || !canli(anahtar()) || ortakKilit()) { rozet(); return; }
    const k = anahtar(), o = ozet(), s = son(k);
    if (o.h === s.h) { kuyruk.delete(k); rozet(); return; }
    if ((kuyruk.get(k) || {}).h === o.h) return;
    // Silinen / yarım liste dupcii'yi boşaltmasın
    if (!o.n || (s.n && o.n * 2 < s.n)) { kuyruk.delete(k); hata = 'Nöbetlerin yarıdan fazlası silinmiş görünüyor; dupcii’deki liste korunuyor. Liste doğruysa “dupcii’ye aktar”a basın.'; rozet(); return; }
    try {
      const x = buildDupciiXlsx();
      kuyruk.set(k, { h: o.h, n: o.n, blob: x.blob, ad: x.filename.replace(/\.xlsx$/i, '') + '_canli.xlsx', servis: getActiveServiceName(),
        kisiler: state.staff.map((p) => ({ ref: p.id, name: String(p.name || ''), title: ROLES_INFO[normalizeRole(p.role)].short })) });
    } catch (e) { hata = 'Liste hazırlanamadı: ' + e.message; rozet(); return; }
    hata = ''; deneme = 0; planla(BEKLE); rozet();
  }
  function planla(ms) { clearTimeout(zaman); zaman = setTimeout(gonder, ms); }
  const hazir = () => !!(appStarted && currentUser && !window.__offline && !isEmployee());

  async function gonder() {
    if (gonderiyor || !kuyruk.size || !hazir()) return;
    if (pendingSave || saveInFlight || distributing || challengeOpen) { planla(1500); return; } // yalnız sunucuya kaydedilmiş liste gider
    gonderiyor = true; rozet();
    const [k, x] = kuyruk.entries().next().value, [srv, period] = k.split('|');
    try {
      const c = (await loadDupciiConn())[srv];
      if (!c || !c.hasKey) { canliYap(k, false); return; }
      const data = await blobToBase64(x.blob);
      await apiCall('dupcii_push', { srv, filename: x.ad, service: x.servis, period, people: x.kisiler, data });
      sonYaz(k, { h: x.h, n: x.n, t: Date.now(), c: 1 });
      if ((kuyruk.get(k) || {}).h === x.h) kuyruk.delete(k);
      hata = ''; deneme = 0;
    } catch (e) {
      hata = e.message;
      if (/bir kez .*aktar|gönderiliyor; aynı ay|anahtarı geçersiz/i.test(e.message)) { canliYap(k, false); showToast('dupcii canlı güncelleme durdu: ' + e.message, 'error'); }
      else deneme++;
    } finally {
      gonderiyor = false; rozet();
      if (kuyruk.size) planla(deneme ? Math.min(600000, 15000 * 2 ** (deneme - 1)) : 1000);
    }
  }

  /* ---- Sayfanın işlevlerine bağlan ---- */
  const sar = (ad, once, sonra) => { const f = window[ad]; window[ad] = function () { if (once) once(); const r = f.apply(this, arguments); if (sonra) sonra(); return r; }; };
  sar('saveState', null, () => { clearTimeout(olcum); olcum = setTimeout(yakala, 400); });
  // Ay / servis değişmeden önce ekrandaki son hâl alınır, sonra yeni ay denetlenir
  sar('switchService', yakala, () => { olcum = setTimeout(yakala, 400); });
  sar('onPeriodChange', yakala, () => { olcum = setTimeout(yakala, 400); });
  const cagir = window.apiCall;
  window.apiCall = async function (eylem, govde) {
    const o = eylem === 'dupcii_push' && govde && !/_canli\.xlsx$/.test(govde.filename || '') ? ozet() : null, k0 = o ? anahtar() : '';
    const r = await cagir.apply(this, arguments);
    if (o && k0 === govde.srv + '|' + govde.period) { // elle aktarım başarılı: ay artık canlı
      sonYaz(k0, { h: o.h, n: o.n, t: Date.now(), c: 1 }); hata = '';
      const yeni = !canli(k0); canliYap(k0, true);
      if (yeni) setTimeout(() => showToast('🟢 Bu ay artık dupcii’de canlı: bundan sonraki değişiklikler kendiliğinden gider.', 'ok'), 2500);
      rozet();
    }
    return r;
  };

  /* ---- Durum rozeti: "dupcii'ye aktar" düğmesinin yanında ---- */
  function rozet() {
    const b = document.querySelector('.btn-dupcii'); if (!b) return;
    let r = document.getElementById('dupciiCanli');
    if (!r) {
      r = document.createElement('button'); r.type = 'button'; r.id = 'dupciiCanli'; r.className = 'btn btn-secondary nm-ay'; r.style.padding = '7px 10px';
      r.onclick = () => {
        const k = anahtar();
        if (hata && canli(k)) { if (confirm(hata + '\n\nŞimdi yeniden denensin mi?')) { deneme = 0; hata = ''; yakala(); planla(0); } return; }
        if (confirm('Bu ay için dupcii canlı güncelleme kapatılsın mı?\n\nYeniden açmak için “dupcii’ye aktar”a basın.')) { canliYap(k, false); rozet(); }
      };
      b.insertAdjacentElement('afterend', r);
    }
    const k = hazir() ? anahtar() : '', ac = k && canli(k) && !ortakKilit();
    r.classList.toggle('hidden', !ac); if (!ac) return;
    r.textContent = hata ? '⚠️ dupcii bekliyor' : gonderiyor || kuyruk.has(k) ? '⏳ dupcii’ye gidiyor' : '🟢 dupcii canlı';
    const t = son(k).t; r.title = hata || (t ? 'Son gönderim: ' + new Date(t).toLocaleString('tr-TR') : '');
  }

  /* ---- dupcii'den gelen istekler ---- */
  function kendiliginden(e) {
    const d = e.data || {};
    if (e.status !== 'pending' || d.kind !== 'request' || !d.period || !state.services[e.srv]) return false;
    if (e.action === 'cancelled' || d.type !== 'leave') return true;
    const [y, m] = d.period.split('-').map(Number), sv = state.services[e.srv], burada = e.srv === state.activeService && y === state.year && m - 1 === state.month;
    const ad = nameKeyJs((d.person || d.from || {}).name), p = (burada ? state.staff : sv.staff || []).find((s) => nameKeyJs(s.name) === ad);
    const c = burada ? state.schedule : ((sv.periodStore || {})[getPeriodKey(y, m - 1)] || {}).schedule || {};
    return !(p && SHIFTS[(c[p.id] || {})[d.fromDay]]);
  }
  async function istekler() {
    if (istekSuruyor || document.visibilityState !== 'visible' || !hazir() || challengeOpen || !extKeys || !Object.keys(extKeys).length) return;
    istekSuruyor = true;
    try {
      extEvents = (await apiCall('ext_events')).events || [];
      renderExtBanner();
      const kural = document.getElementById('tab-rules'); if (kural && !kural.classList.contains('hidden') && document.getElementById('extBox')) renderExtBox();
      const el = document.activeElement;
      const mesgul = pendingSave || saveInFlight || distributing || Date.now() - sonEl < 4000 || (el && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName));
      const ids = mesgul ? [] : extEvents.filter(kendiliginden).map((e) => e.id);
      if (ids.length) {
        // applyExtEvents onayı ilk satırda, eşzamanlı sorar: yalnız o an "evet" denir
        const c = window.confirm; let p; window.confirm = () => true;
        try { p = applyExtEvents(ids); } finally { window.confirm = c; }
        await p;
      }
    } catch (e) { /* sonraki turda yeniden */ } finally { istekSuruyor = false; }
  }

  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((t) => window.addEventListener(t, () => { sonEl = Date.now(); }, { passive: true, capture: true }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (kuyruk.size) planla(300); } else istekler(); });
  setInterval(istekler, SOR);
  const ilk = setInterval(() => { if (!appStarted || !unitState) return; clearInterval(ilk); setTimeout(() => { yakala(); istekler(); }, 1500); }, 1000);
})();
