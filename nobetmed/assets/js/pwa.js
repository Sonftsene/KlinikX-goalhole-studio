/* dupcii — PWA: service worker kaydı ve push bildirimleri */
'use strict';

let _nmSwReg = null;

function registerSW() {
  if (!('serviceWorker' in navigator) || window.NM_DEMO_API || !window.isSecureContext) return Promise.resolve(null);
  if (_nmSwReg) return _nmSwReg;
  const sw = navigator.serviceWorker;
  let hadController = !!sw.controller;
  let reloading = false;

  // Yeni sürüm devraldığında bir kez yenile (ilk kurulumdaki clients.claim() yenileme yapmaz)
  sw.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; }
    if (reloading) return;
    // Yazılmış kaydedilmemiş bir şey varsa kendiliğinden yenileme: sayfa değişirken / arka plandayken yüklenir (core.js newVersionNotice)
    if (typeof appDirty === 'function' && appDirty()) { newVersionNotice('yeni'); return; }
    reloading = true;
    if (typeof reloadKeepingWork === 'function') reloadKeepingWork(); else location.reload();
  });

  // Bildirime tıklanınca SW buraya adres gönderir
  sw.addEventListener('message', (e) => {
    const d = e.data || {};
    if (d.type !== 'NAVIGATE' || !d.url) return;
    try {
      const u = new URL(d.url, location.href);
      if (u.origin !== location.origin) return;
      const here = new URL(location.href);
      if (u.pathname === here.pathname && u.search === here.search) {
        if (location.hash !== u.hash) location.hash = u.hash;
      } else {
        location.href = u.href;
      }
    } catch (err) { /* */ }
  });

  const activate = (worker) => {
    if (!worker || !sw.controller) return;
    // Yazılmış kaydedilmemiş iş varsa (açık pencere, değiştirilmiş form) bitene kadar bekle
    if (typeof appDirty === 'function' ? appDirty() : (typeof modalStack !== 'undefined' && modalStack.length)) { setTimeout(() => activate(worker), 5000); return; }
    try { toast('Yeni sürüm hazır, sayfa yenileniyor…'); } catch (e) { /* */ }
    worker.postMessage({ type: 'SKIP_WAITING' });
  };

  // Her sürümde aynı adres (4.66.12): kayıt adresi değişince iPhone'da bildirim aboneliği düşebiliyordu. Yeni sürüm, sw.js'in
  // içeriği değişince tarayıcı tarafından kendiliğinden kurulur (updateViaCache: 'none' → her açılışta denetlenir).
  _nmSwReg = sw.register('sw.js', { scope: './', updateViaCache: 'none' }).then((reg) => {
    if (reg.waiting) activate(reg.waiting);
    // sw.js sürümle değişmez (4.66.14): bu sürümün kabuk dosyalarını önbelleğe almasını iste (çevrimdışı açılış)
    const warm = () => { try { const w = reg.active || sw.controller; if (w && typeof BOOT !== 'undefined' && BOOT.v) w.postMessage({ type: 'WARM', v: String(BOOT.v) }); } catch (e) { /* */ } };
    if (document.readyState === 'complete') setTimeout(warm, 3000); else window.addEventListener('load', () => setTimeout(warm, 3000), { once: true });
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      if (!nw) return;
      nw.addEventListener('statechange', () => { if (nw.state === 'installed') activate(nw); });
    });
    // Uzun açık kalan sekmelerde güncellemeyi ara sıra denetle
    let last = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - last > 3600e3) { last = Date.now(); reg.update().catch(() => {}); }
    });
    return reg;
  }).catch((e) => {
    console.warn('Service worker kaydedilemedi:', e);
    _nmSwReg = null;
    return null;
  });
  return _nmSwReg;
}

function _nmIsIOS() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function _nmStandalone() {
  return navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
}

/** @returns {{ok: boolean, reason: string}} */
function pushSupportInfo() {
  if (window.NM_DEMO_API) return { ok: false, reason: 'Önizleme modunda bildirimler kullanılamaz.' };
  const ios = _nmIsIOS();
  if (ios) {
    const m = /OS (\d+)_(\d+)/.exec(navigator.userAgent || '');
    if (m && (Number(m[1]) < 16 || (Number(m[1]) === 16 && Number(m[2]) < 4))) {
      return { ok: false, reason: 'Bildirimler için iOS 16.4 veya üzeri gerekir. Lütfen iPhone’unuzu güncelleyin.' };
    }
    if (!_nmStandalone()) return { ok: false, reason: 'iPhone’da önce “Ana Ekrana Ekle” ile uygulamayı yükleyin, sonra uygulamayı ana ekrandan açıp bildirimleri açın.' };
  }
  if (!window.isSecureContext) return { ok: false, reason: 'Bildirimler için site HTTPS üzerinden açılmalıdır.' };
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return { ok: false, reason: 'Bu tarayıcı anlık bildirimleri desteklemiyor. Güncel Chrome, Edge, Firefox veya Safari kullanın.' };
  }
  return { ok: true, reason: '' };
}

function pushSupported() { return pushSupportInfo().ok; }

function urlBase64ToUint8Array(b64u) {
  const s = String(b64u).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function _nmPushReg() {
  let reg = await registerSW();
  if (!reg && 'serviceWorker' in navigator) reg = await navigator.serviceWorker.getRegistration();
  if (!reg) throw new Error('Bildirim servisi başlatılamadı. Sayfayı yenileyip tekrar deneyin.');
  if (!reg.active) {
    // Kurulum sürüyorsa etkinleşmesini bekle (en fazla 10 sn)
    await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 10000))]);
  }
  return reg;
}

function _nmSameKey(sub, keyBytes) {
  const cur = sub && sub.options && sub.options.applicationServerKey;
  if (!cur) return true; // bilinmiyorsa dokunma
  const a = new Uint8Array(cur);
  if (a.length !== keyBytes.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== keyBytes[i]) return false;
  return true;
}

/* Bu cihazda bildirim açıktı mı / kişi kendisi mi kapattı (sessiz onarım yalnızca açık olan ama düşen aboneliği geri getirir) */
function _nmPushMark(endpoint) { try { if (endpoint) { localStorage.setItem('nm-push-ep', endpoint); localStorage.removeItem('nm-push-off'); localStorage.removeItem('nm-push-out'); } else { localStorage.removeItem('nm-push-ep'); localStorage.removeItem('nm-push-out'); localStorage.setItem('nm-push-off', '1'); } } catch (e) { /* */ } }
/** Bu cihazda oturumu açık kişinin kimliği (birim + kişi): çıkışta abonelik kimin için kaldırıldı */
function _nmPushOwner() { return typeof S !== 'undefined' && S.me ? ((S.tenant && S.tenant.b) || '') + ':' + S.me.id : ''; }
function _nmPushWasOn() {
  try {
    // Kişi bildirimi bu cihazda kendisi kapattıysa (pushDisable) dokunma
    if (localStorage.getItem('nm-push-off') === '1') return false;
    // Çıkışta kaldırılan abonelik (4.66.19): aynı kişi yeniden girince sessizce geri gelir; ortak cihaza başka biri girerse gelmez
    const out = localStorage.getItem('nm-push-out');
    if (out) return out === _nmPushOwner();
    // İzin verili: kişi bu cihazda bildirimi açmış demektir. Abonelik yoksa düşmüştür (güncelleme, tarayıcı temizliği,
    // eski sürümden kalan eksik kayıt) → sessizce yeniden bağla. Eskiden yalnız yerel kayıt (nm-push-ep) varsa onarılıyordu;
    // kayıt yoksa “bağlantı kopmuş” uyarısı çıkıyordu (4.66.15).
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') return true;
    if (localStorage.getItem('nm-push-ep')) return true;
    const p = typeof S !== 'undefined' && S.me && S.me.push_prev;
    return !!(p && p.state === 'on' && typeof nbPlatform === 'function' && p.platform === nbPlatform());
  } catch (e) { return false; }
}
async function _nmPushSend(sub) {
  const j = sub.toJSON();
  await api('push.subscribe', { endpoint: j.endpoint, p256dh: (j.keys || {}).p256dh || '', auth: (j.keys || {}).auth || '', app: _nmStandalone() });
  _nmPushMark(j.endpoint);
}

let _nmHeal = null;
/**
 * Sessiz onarım: bu cihazda bildirim açıktı, izin hâlâ verili ama tarayıcıdaki abonelik düşmüş
 * (ör. uygulama güncellenip service worker yenilenince bazı telefonlarda) → izin penceresi açmadan yeniden abone olur.
 * Kişi bildirimi kendisi kapattıysa ya da çıkış yaptıysa dokunmaz. true: abonelik geri geldi.
 */
function pushHeal() {
  if (_nmHeal) return _nmHeal;
  if (window.NM_DEMO_API || !pushSupported() || Notification.permission !== 'granted' || !_nmPushWasOn()) return Promise.resolve(false);
  if (typeof S === 'undefined' || !S.me || S.me.sa_virtual || S.me.push_on === false || !S.settings || !S.settings.push_ready) return Promise.resolve(false);
  _nmHeal = (async () => {
    const reg = await _nmPushReg();
    if (await reg.pushManager.getSubscription()) return false;
    const { key } = await api('push.key');
    if (!key) return false;
    const kb = urlBase64ToUint8Array(key);
    let sub;
    const sub1 = () => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: kb });
    try { sub = await sub1(); }
    catch (e) {
      // Servis çalışanı o an değişiyor olabilir ya da push servisi anlık hata verdi: hazır olunca bir kez daha dene
      try {
        await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 5000))]);
        await new Promise((r) => setTimeout(r, 1500));
        if (await reg.pushManager.getSubscription()) return false;
        sub = await sub1();
      } catch (e2) { _nmArmTapHeal(reg, kb); return false; } // iPhone: dokunuş olmadan izin vermez → ilk dokunuşta
    }
    await _nmPushSend(sub);
    _nmPushMark(sub.endpoint);
    return true;
  })().catch(() => false);
  // Sonuç oturum boyunca saklanmaz: abonelik sonradan düşerse bir sonraki denetimde yeniden onarılır (4.55.0)
  _nmHeal.finally(() => { setTimeout(() => { _nmHeal = null; }, 60000); });
  return _nmHeal;
}

/*
 * Dokunuşla sessiz onarım (4.66.12): izin verili ve bildirim bu cihazda açıktı ama abonelik düştüyse (iPhone yalnız bir dokunuşla
 * yeniden abone olmaya izin verir), kişinin uygulamada yaptığı ilk dokunuşta / tuşta abonelik sessizce yenilenir. Bu sırada
 * “Bildirimleriniz kapalı” uyarısı gösterilmez; yenilenemezse uyarı yine çıkar.
 */
let _nmTapHeal = null;
function pushTapHealArmed() { return !!_nmTapHeal; }
function _nmArmTapHeal(reg, keyBytes) {
  if (_nmTapHeal) return;
  const h = () => {
    for (const t of ['click', 'touchend', 'keydown']) document.removeEventListener(t, h, true);
    // subscribe ilk bekleme: dokunuşun verdiği izin süresi içinde kalsın
    reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes }).then(async (sub) => {
      _nmTapHeal = null;
      await _nmPushSend(sub);
      _nmPushMark(sub.endpoint);
      const n = document.getElementById('pushNag'); if (n) n.remove();
    }).catch(() => { _nmTapHeal = null; if (typeof pushNagMount === 'function') pushNagMount(); });
  };
  _nmTapHeal = h;
  // Safari kullanıcı etkinleştirmesini click / touchend / keydown ile verir (pointerup ile vermeyebilir)
  for (const t of ['click', 'touchend', 'keydown']) document.addEventListener(t, h, true);
}

/** Bildirimleri açar. true: açıldı, false: izin penceresi kapatıldı. Reddedilirse/hata olursa Error fırlatır. */
async function pushEnable() {
  const info = pushSupportInfo();
  if (!info.ok) throw new Error(info.reason);
  // İzin isteği kullanıcı etkileşiminden hemen sonra yapılmalı (Safari), bu yüzden ilk await bu.
  let perm = Notification.permission;
  if (perm === 'default') {
    perm = await new Promise((resolve) => {
      const p = Notification.requestPermission(resolve); // eski Safari geri çağırma kullanır
      if (p && p.then) p.then(resolve, () => resolve('default'));
    });
  }
  if (perm === 'denied') throw new Error('Bildirim izni reddedildi. Tarayıcı ya da telefon ayarlarından dupcii için bildirimlere izin verin.');
  if (perm !== 'granted') return false;

  const reg = await _nmPushReg();
  const { key } = await api('push.key');
  if (!key) throw new Error('Sunucuda bildirim anahtarı tanımlı değil.');
  const keyBytes = urlBase64ToUint8Array(key);
  let sub = await reg.pushManager.getSubscription();
  if (sub && !_nmSameKey(sub, keyBytes)) { try { await sub.unsubscribe(); } catch (e) { /* */ } sub = null; }
  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes });
    } catch (e) {
      if (Notification.permission === 'denied') throw new Error('Bildirim izni reddedildi. Tarayıcı ya da telefon ayarlarından dupcii için bildirimlere izin verin.');
      console.warn('push subscribe', e); throw new Error('Bildirimler açılamadı. Sayfayı yenileyip tekrar deneyin; sürerse Hesabım › Bildirimler’deki adımlara bakın.');
    }
  }
  await _nmPushSend(sub);
  return true;
}

/** Bildirimleri kapatır (bu cihaz). */
async function pushDisable() {
  _nmPushMark('');
  if (!('serviceWorker' in navigator)) return true;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
  if (!sub) return true;
  const endpoint = sub.endpoint;
  try { await sub.unsubscribe(); } catch (e) { /* */ }
  try { await api('push.unsubscribe', { endpoint }); } catch (e) { /* sunucu sonraki gönderimde 410 alıp siler */ }
  return true;
}

/**
 * Çıkışta çağrılır (4.66.19): ortak cihazda başkasına bildirim gitmesin diye abonelik kaldırılır, ama “kişi kapattı” sayılmaz.
 * Eskiden pushDisable kullanılıyordu: cihaz “kapattı” diye işaretlendiği için aynı kişi geri girince sessiz onarım hiç
 * çalışmıyor, “bağlantı kopmuş” uyarısı çıkıyordu. Kişi bu cihazda bildirimi kendisi kapatmışsa o işaret korunur.
 */
async function pushLogout() {
  const owner = _nmPushOwner();
  if (!('serviceWorker' in navigator)) return true;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
  // Abonelik yoksa (bu kişi bu cihazda bildirimi hiç açmadı) önceki sahibin işaretine dokunulmaz
  if (!sub) return true;
  try {
    if (localStorage.getItem('nm-push-off') !== '1' && owner) localStorage.setItem('nm-push-out', owner);
    localStorage.removeItem('nm-push-ep');
  } catch (e) { /* */ }
  const endpoint = sub.endpoint;
  try { await sub.unsubscribe(); } catch (e) { /* */ }
  try { await api('push.unsubscribe', { endpoint }); } catch (e) { /* sunucu sonraki gönderimde 410 alıp siler */ }
  return true;
}

/** @returns {Promise<'unsupported'|'denied'|'on'|'off'>} */
async function pushState() {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  await pushHeal();
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
    return sub && Notification.permission === 'granted' ? 'on' : 'off';
  } catch (e) { return 'off'; }
}

/** Oturum açıldıktan sonra çağrılabilir: tarayıcının yenilediği aboneliği sunucuya yeniden bildirir. */
async function pushSync() {
  if ((await pushState()) !== 'on') return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    let sub = await reg.pushManager.getSubscription();
    // Abonelik başka bir birimin anahtarıyla açılmışsa (birim değişti / başka birimde oturum) bu birimin anahtarıyla yenilenir;
    // yoksa sunucu her gönderimde 401/403 alır, bildirim hiç gelmez (4.66.13)
    try {
      const { key } = await api('push.key');
      if (key && sub && !_nmSameKey(sub, urlBase64ToUint8Array(key))) {
        try { await sub.unsubscribe(); } catch (e) { /* */ }
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
      }
    } catch (e) { /* anahtar alınamadı: eski davranış */ }
    if (!sub) return false;
    await _nmPushSend(sub);
    return true;
  } catch (e) { return false; }
}

/** Çıkışta çağrılmalı: bu cihazda önbelleğe alınmış ek dosyalarını siler. */
async function pwaClearFileCache() {
  try { if (window.caches) await caches.delete('nm-files'); } catch (e) { /* */ }
}
