/* dupcii — Google E-Tablolar bağlantısı, taraf listesi (kura) ve nöbet değişimi */
'use strict';

function unitShort(u) {
  const t = String(u || '').trim();
  const m = /^([A-Za-zÇĞİÖŞÜçğıöşü0-9])\b/.exec(t) || /^(\S)/.exec(t);
  return m ? m[1].toLocaleUpperCase('tr') : '?';
}
function trTone(x) {
  if (!x) return 'slate';
  if (x.kind && x.kind !== 'shift') return x.kind === 'role' ? 'teal' : 'slate';
  if ((x.hours || 0) >= 24) return 'emerald';
  return x.night ? 'indigo' : 'amber';
}
const shortDate = (d) => { const x = parseDT(d); return x ? `${x.getDate()} ${TR_MONTHS[x.getMonth()].slice(0, 3)}` : d; };

/* =================================================================== */
/* Ayarlar › Nöbet: Google E-Tablolar bağlantısı                        */
/* =================================================================== */
const GS = { data: null, add: false };
function gsyncCardHtml() {
  if (!canRosterAdmin()) return '';
  return html`<div class="card card-pad stack" data-sec="nobet" id="gsCard"><div class="skel" style="height:16px;width:50%"></div></div>`;
}
async function mountGsync() {
  if (!$('#gsCard')) return;
  try { GS.data = (await api('gsync.get')).gs; } catch (e) { setHTML($('#gsCard'), html`<p class="small muted">${e.message}</p>`); return; }
  GS.add = !GS.data.sources.length;
  drawGsync();
}
function gsScript(g) {
  return `// dupcii · Google E-Tablolar otomatik eşitleme
// Bu kod SİZİN Google hesabınızda çalışır; tablolar değişince güncel hâllerini yalnızca kendi sitenize gönderir.
// Hangi tabloların gönderileceğini uygulamadan öğrenir: uygulamada yeni tablo eklediğinizde bu kodu değiştirmeniz gerekmez.
// 1) Kaydedin  2) Üstteki listeden "kur" işlevini seçip Çalıştır'a basın  3) İzin verin. Bu kadar.
var AYAR = {
  adres: '${g.push_url}',
  liste: '${g.tables_url}',
  anahtar: '${g.token}'
};

var SURUM = 3;

function kur() {
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
    ScriptApp.newTrigger('esitle').timeBased().everyMinutes(1).create();
    Logger.log('Zamanlayıcı kuruldu: her dakika kontrol edilecek (değişiklik yoksa hiçbir şey gönderilmez).');
  } catch (e) {
    Logger.log('Zamanlayıcı kurulamadı (' + e.message + '). Biraz sonra "kur"u tekrar çalıştırın ya da soldaki saat simgesi > Tetikleyici ekle: işlev esitle, Zamana dayalı, Dakika zamanlayıcısı, her dakika.');
  }
  esitle(true);
}

function esitle(zorla) {
  var r = UrlFetchApp.fetch(AYAR.liste, { headers: { 'X-Sync-Token': AYAR.anahtar, 'X-Script': String(SURUM) }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('dupcii tablo listesi alınamadı: ' + r.getResponseCode() + ' ' + r.getContentText().slice(0, 200));
  var hatalar = [];
  var j = JSON.parse(r.getContentText());
  var hemen = j.force || []; // uygulamada ayar değişti (ör. ad biçimi): değişmemiş olsa da gönder
  (j.tables || []).forEach(function (id) {
    try { gonder(id, zorla === true || hemen.indexOf(id) >= 0); } catch (e) {
      hatalar.push(e.message);
      // Hatayı uygulamaya da bildir (Ayarlar > Nöbet > Tablolar'da görünür)
      try { UrlFetchApp.fetch(AYAR.adres, { method: 'post', contentType: 'text/plain', payload: 'hata', muteHttpExceptions: true,
        headers: { 'X-Sync-Token': AYAR.anahtar, 'X-Sheet': id, 'X-Sync-Error': encodeURIComponent(String(e.message).slice(0, 220)) } }); } catch (e2) {}
    }
  });
  if (hatalar.length) throw new Error(hatalar.join(' | '));
}

function gonder(id, zorla) {
  var dosya;
  try { dosya = DriveApp.getFileById(id); } catch (e) { throw new Error('Tabloya bu Google hesabıyla erişilemiyor. Tablonun, kodu çalıştıran hesapla paylaşıldığından emin olun.'); }
  var son = String(dosya.getLastUpdated().getTime());
  var ayar = PropertiesService.getScriptProperties();
  if (!zorla && son === ayar.getProperty('son_' + id)) return; // değişiklik yok
  var govde, tur;
  var tip = dosya.getMimeType();
  if (tip === MimeType.MICROSOFT_EXCEL || tip === 'application/vnd.ms-excel.sheet.macroEnabled.12') {
    // Drive'a yüklenmiş gerçek Excel dosyası (.xlsx): olduğu gibi gönder
    govde = dosya.getBlob().getBytes(); tur = 'application/octet-stream';
  } else if (tip !== MimeType.GOOGLE_SHEETS) {
    throw new Error(dosya.getName() + ': Google E-Tablo veya .xlsx değil (' + tip + ')');
  }
  var r = govde ? null : UrlFetchApp.fetch('https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx', {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true
  });
  var b = r ? r.getContent() : [];
  if (govde) {
    // hazır
  } else if (r.getResponseCode() === 200 && b.length > 4 && b[0] === 80 && b[1] === 75) {
    govde = b; tur = 'application/octet-stream';
  } else {
    // Tabloda indirme kapalıysa görünen değerler gönderilir
    var ss = SpreadsheetApp.openById(id);
    var grid = ss.getSheets().map(function (sh) {
      var rg = sh.getDataRange();
      return {
        name: sh.getName(), hidden: sh.isSheetHidden(), values: rg.getDisplayValues(), backgrounds: rg.getBackgrounds(),
        merges: rg.getMergedRanges().map(function (m) { return [m.getRow() - 1, m.getColumn() - 1, m.getLastRow() - 1, m.getLastColumn() - 1]; })
      };
    });
    govde = JSON.stringify({ title: ss.getName(), grid: grid }); tur = 'application/json';
  }
  var y = UrlFetchApp.fetch(AYAR.adres, {
    method: 'post', contentType: tur, payload: govde, muteHttpExceptions: true,
    headers: { 'X-Sync-Token': AYAR.anahtar, 'X-Sheet': id, 'X-Title': encodeURIComponent(dosya.getName()) }
  });
  if (y.getResponseCode() !== 200) throw new Error(dosya.getName() + ': dupcii yanıtı ' + y.getResponseCode() + ' ' + y.getContentText().slice(0, 200));
  ayar.setProperty('son_' + id, son);
  Logger.log('Gönderildi: ' + (JSON.parse(y.getContentText()).message || dosya.getName()));
}
`;
}
const sheetUrl = (id) => 'https://docs.google.com/spreadsheets/d/' + id + '/edit';
function gsSourceHtml(src, g) {
  const st = src.seen ? (src.status_ok ? 'success' : 'danger') : '';
  const bound = (k) => g.rosters.find((r) => r.linked && r.source === src.id && r.tab === k);
  return html`<div class="gs-src" data-sid="${src.id}">
    <div class="row between wrap" style="gap:8px"><div style="min-width:0"><div class="lr-t">${src.name} <span class="badge ${src.purpose === 'tablo' ? 'info' : 'brand'}">${src.purpose === 'tablo' ? 'Yalnızca görüntüleme' : 'Nöbet listesi'}</span> <span class="badge ${st}">${src.seen ? (src.status_ok ? 'Bağlı' : 'Sorun var') : 'Veri bekleniyor'}</span></div>
        <div class="tiny faint ellipsis"><a href="${sheetUrl(src.sheet_id)}" target="_blank" rel="noopener">${src.title || 'Tabloyu aç'}</a>${src.seen ? ' · son veri ' + fmtRel(src.seen) : ''}${src.changed ? ' · son değişiklik ' + fmtRel(src.changed) : ''}</div></div>
      <div class="row" style="gap:4px"><button type="button" class="btn sm" data-act="gs-pull" data-sid="${src.id}" title="${g.mode === 'pull' ? 'Şimdi eşitle' : 'Son veriyi yeniden işle'}">${icon('history', 'sm')}</button>${isAdmin() || src.purpose === 'nobet' ? html`<button type="button" class="btn sm ghost" data-act="gs-del" data-sid="${src.id}" aria-label="Kaldır">${icon('trash', 'sm')}</button>` : ''}</div></div>
    ${src.status ? html`<div class="small ${src.status_ok ? 'muted' : 'err-text'}">${src.status}</div>` : ''}
    ${src.pending && g.mode === 'push' && (g.script_v || 1) < 3 ? html`<div class="gs-wait small">${icon('alert', 'sm')}<span><b>Yeni ad biçimi için tablonun yeniden gelmesi gerekiyor.</b> Google’daki kod eski sürüm olduğu için tablo değişmeden göndermiyor. Aşağıdaki kodu kopyalayıp script.google.com’daki kodun <b>tamamıyla değiştirin</b> ve kaydedin (bir kez; sonra kendiliğinden olur) ya da tabloda herhangi bir hücreyi değiştirip geri alın.</span></div>` : ''}
    ${!src.seen && g.mode === 'push' ? html`<div class="gs-wait small">${icon('info', 'sm')}<span>${!g.tables_at
      ? html`<b>Google’daki kod eski sürüm ya da hiç çalışmadı.</b> Eski kod yalnızca ilk tabloyu gönderir. Aşağıdaki kodu kopyalayıp script.google.com’daki kodun <b>tamamıyla değiştirin</b>, kaydedin ve <b>esitle</b>’yi bir kez çalıştırın.`
      : html`Kod ${fmtRel(g.tables_at)} çalıştı ama bu tablo gelmedi. Tablonun, kodu çalıştıran Google hesabıyla paylaşıldığından emin olun; script.google.com › <b>Yürütmeler</b> bölümünde hata yazısına bakın.`}</span></div>` : ''}
    ${src.fallback ? html`<div class="tiny faint">Tabloda indirme kapalı olduğu için görünen değerler alınıyor (renkler sade görünebilir).</div>` : ''}
    ${src.purpose === 'nobet' && src.kinds.length ? html`<div class="card"><div class="list">${src.kinds.map((k) => {
      const cur = bound(k.kind);
      return html`<div class="list-row gs-kind"><div class="grow" style="min-width:0"><div class="lr-t">${k.label}</div><div class="lr-s">${k.tabs.slice(0, 4).join(' · ')}${k.tabs.length > 4 ? ` · +${k.tabs.length - 4}` : ''}</div>
          ${cur && cur.status ? html`<div class="tiny ${String(cur.status).startsWith('!') ? 'err-text' : 'faint'}">${String(cur.status).replace(/^!/, '')}</div>` : ''}</div>
        <select class="select" data-change="gs-bind" data-sid="${src.id}" data-kind="${k.kind}" style="width:auto;max-width:220px">
          <option value="">— Bağlı değil</option>
          ${g.rosters.filter((r) => r.kind !== 'tablo').map((r) => html`<option value="${r.id}" ${cur && cur.id === r.id ? raw('selected') : ''}>${r.name}${r.linked && (!cur || cur.id !== r.id) ? ' (başka sekmeye bağlı)' : ''}</option>`)}
          <option value="new">+ Yeni liste oluştur</option></select></div>`;
    })}</div></div>${gsTabsRow(src)}` : src.purpose === 'nobet' ? html`<p class="tiny faint">İlk veri gelince tablodaki sekme türleri (ör. 3. BASAMAK, 2. BASAMAK) burada çıkar; her birini bir listeye bağlarsınız.</p>${gsTabsRow(src)}`
      : html`<p class="tiny faint">${icon('table', 'sm')} Uygulamada “${src.name}” adıyla, yalnızca görüntülenen bir liste olarak görünür.</p>
        <div class="gs-mask row wrap"><span class="small">${icon('lock', 'sm')} ${src.mask_mode === 'none' ? html`<b>Adlar kısaltılmıyor</b>` : src.mask_mode === 'bed' ? html`<b>${src.mask_cols.split('\n').join(', ')}</b> sütununda ad yerine yatak numarası: Ayşe Yılmaz → Yatak 1` : html`<b>${src.mask_cols.split('\n').join(', ')}</b> sütunu kısaltılıyor: ${src.mask_mode === 'initials' ? 'Ayşe Yılmaz → A. Y.' : 'Ayşe Yılmaz → Ayşe Y.'} <span class="tiny faint">(önerilen: yatak numarası)</span>`}</span>
          ${isAdmin() ? html`<button type="button" class="btn sm" data-act="gs-mask" data-sid="${src.id}">Değiştir</button>` : ''}</div>
        ${gsTabsRow(src)}`}
  </div>`;
}
function gsTabsRow(src) {
  if (!src.tab_names || !src.tab_names.length) return '';
  return html`<div class="gs-mask row wrap"><span class="small">${icon('table', 'sm')} Görünen sekmeler: <b>${src.show_tabs ? src.show_tabs.join(', ') : 'hepsi'}</b>${src.show_tabs ? html` <span class="faint">(${src.tab_names.length} sekmeden ${src.show_tabs.length})</span>` : ''}</span>
    ${isAdmin() || src.purpose === 'nobet' ? html`<button type="button" class="btn sm" data-act="gs-tabs" data-sid="${src.id}">Seç</button>` : ''}</div>`;
}
function drawGsync() {
  const box = $('#gsCard');
  const g = GS.data;
  if (!box || !g) return;
  setHTML(box, html`
    <div><h3 style="font-size:15px">${icon('link', 'sm')} Google E-Tablolar bağlantısı</h3>
      <p class="small muted">Nöbet listeleriniz Google E-Tablolar’daysa uygulama onları kendiliğinden izler; sorumlu tabloyu düzenledikçe yaklaşık 1–2 dakika içinde güncellenir. Uygulamada kimse listeyi değiştiremez.</p></div>
    <div class="seg seg-block gs-mode">
      <button type="button" class="${g.mode === 'push' ? 'on' : ''}" data-act="gs-mode" data-m="push">Yalnızca bana paylaşıldı</button>
      <button type="button" class="${g.mode === 'pull' ? 'on' : ''}" data-act="gs-mode" data-m="pull">Bağlantıya sahip herkes görebiliyor</button></div>
    <p class="tiny faint">${g.mode === 'push' ? 'Önerilen. Tablolar yalnızca size (görüntüleyen olarak) paylaşıldıysa: kendi Google hesabınızda çalışan küçük bir kod değişiklikleri gönderir.' : 'Tablolar herkese açık bağlantıyla paylaşıldıysa sunucu her 5 dakikada kendisi indirir; kod gerekmez.'}</p>
    ${g.mode === 'push' && g.tables_at && (g.script_v || 1) < 2 ? html`<div class="gs-wait small">${icon('alert', 'sm')}<span><b>Google’daki kod eski sürüm: tabloları 5 dakikada bir kontrol ediyor.</b> Aşağıdaki kodu kopyalayıp script.google.com’daki kodun <b>tamamıyla değiştirin</b>, kaydedin ve <b>kur</b>’u bir kez çalıştırın; değişiklikler 1–2 dakikada gelir.</span></div>` : ''}
    <h4>Tablolar</h4>
    ${g.sources.length ? html`<div class="stack" style="gap:10px">${g.sources.map((x) => gsSourceHtml(x, g))}</div>` : ''}
    ${GS.add ? html`<div class="gs-add stack">
        <div class="field"><label>Tablonun adresi</label><input class="input" id="gsSheet" placeholder="https://docs.google.com/spreadsheets/d/…/edit" autocomplete="off" spellcheck="false"><p class="hint">Tabloyu tarayıcıda açıp adres çubuğundaki bağlantıyı olduğu gibi yapıştırın.</p></div>
        <div class="grid2"><div class="field"><label>Ad</label><input class="input" id="gsName" maxlength="120" value="${g.sources.length ? '' : 'Nöbet listesi'}" placeholder="Örn. Hasta listesi"></div>
          <div class="field"><label>Türü</label><select class="select" id="gsPurpose"><option value="nobet" ${g.sources.length ? '' : raw('selected')}>Nöbet listesi (takvime işlenir)</option><option value="tablo" ${g.sources.length ? raw('selected') : ''}>Yalnızca görüntülenen tablo</option></select></div></div>
        <p class="tiny faint" id="gsKvkk">${icon('lock', 'sm')} Yalnızca görüntülenen tablolarda “Hastanın Adı Soyadı” sütunu kendiliğinden kısaltılır (Ayşe Yılmaz → Ayşe Y.); sütun adını sonra değiştirebilirsiniz. TC, tanı gibi bilgiler de özel nitelikli kişisel veridir (KVKK); kurumunuzun izni olmadan paylaşmayın. Tablo yalnızca giriş yapmış ekip üyelerine görünür.</p>
        <div class="row" style="gap:8px"><button type="button" class="btn primary" data-act="gs-add-save">${icon('check', 'sm')}Tabloyu ekle</button>${g.sources.length ? html`<button type="button" class="btn" data-act="gs-add" data-v="0">Vazgeç</button>` : ''}</div></div>`
      : html`<div><button type="button" class="btn" data-act="gs-add" data-v="1">${icon('plus', 'sm')}Tablo ekle</button></div>`}
    ${g.sources.length && g.mode === 'push' ? html`<div class="gs-steps stack">
      <h4>Kodu kurun (bir kez)</h4>
      <ol class="small">
        <li><a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener"><b>script.google.com</b></a> adresini, tabloları görebildiğiniz Google hesabıyla açın.</li>
        <li>İçindeki kodu silin, aşağıdaki kodu yapıştırın ve <b>Kaydet</b>’e basın. (Eski kodunuz varsa tamamen bununla değiştirin.)</li>
        <li>Üstteki listeden <b>kur</b>’u seçip <b>Çalıştır</b>’a basın. İzin isterse hesabınızı seçin → <b>Gelişmiş</b> → <b>… projesine git</b> → <b>İzin ver</b>.</li>
        <li>Bitti. Sonradan eklediğiniz tablolar da kendiliğinden gönderilir; kodu yeniden yapıştırmanız gerekmez.</li>
      </ol>
      <div class="gs-code"><pre id="gsCode">${gsScript(g)}</pre><button type="button" class="btn sm" data-act="gs-copy">${icon('copy', 'sm')}Kodu kopyala</button></div>
      <p class="tiny faint">Kod, yalnızca sizin sitenize gönderim yapan gizli bir anahtar içerir; başkasıyla paylaşmayın.${isAdmin() ? html` <a href="#" data-act="gs-token">Anahtarı yenile</a> (sonra kodu yeniden yapıştırın).` : ''}</p>
    </div>` : ''}
    ${!g.parser ? html`<div class="small err-text">Sunucuda Excel okuyucu dosyası eksik. Paketi yeniden yükleyin.</div>` : ''}`);
}
ACT['gs-mode'] = async (el) => {
  try { GS.data = (await api('gsync.save', { mode: el.dataset.m })).gs; drawGsync(); } catch (e) { toast(e.message, 'err'); }
};
ACT['gs-add'] = (el) => { GS.add = el.dataset.v === '1'; drawGsync(); if (GS.add) { const x = $('#gsSheet'); if (x) x.focus(); } };
/** Kaydedince kaç kişiye haber gitti */
const gsNtfText = (r, ntf) => (!ntf || (!ntf.push && !ntf.mail) ? ' · bildirim gitmedi' : r.notified ? ` · ${r.notified} kişiye bildirim gitti` : ' · yeni ya da değişen nöbet yok, bildirim gitmedi');
const GS_WHO = 'Yeni ayda nöbeti olanlara ve nöbeti değişenlere gider.';
ACT['gs-add-save'] = async (el) => {
  const d = { sheet: $('#gsSheet').value, name: $('#gsName').value.trim(), purpose: $('#gsPurpose').value };
  if (d.purpose === 'tablo' && d.sheet.trim() && d.name) {
    const ntf = await askNotify({ title: `“${d.name}” eklensin mi?`, text: 'Tablo gelince ekip uygulamada görür.', ok: 'Tabloyu ekle', who: 'Tablo gelince ekipteki herkese gider.' });
    if (!ntf) return;
    d.ntf = ntfOf(ntf);
  }
  await busy(el, () => gsAddSave(d));
};
async function gsAddSave(d) {
  try {
    const r = await api('gsync.source.save', d);
    GS.data = r.gs; GS.add = false;
    drawGsync();
    refreshRosters();
    toast(GS.data.mode === 'push' ? (GS.data.sources.length > 1 ? 'Tablo eklendi. Kod kuruluysa 1–2 dakika içinde gelir.' : 'Tablo eklendi. Şimdi kodu kurun.') : 'Tablo eklendi; eşitleniyor…');
    if (GS.data.mode === 'pull') ACT['gs-pull']({ dataset: { sid: String(r.id) } });
  } catch (e) { toast(e.message, 'err'); }
}
ACT['gs-mask'] = (el) => {
  const src = GS.data.sources.find((x) => x.id === +el.dataset.sid);
  if (!src) return;
  const m = openModal({ title: 'Hasta adlarını gizleme', size: 'narrow', body: html`<div class="stack">
      <p class="small muted">Tablo sunucuya kaydedilmeden önce bu sütunlardaki adlar değiştirilir; tam ad uygulamada ve indirilen dosyada hiç bulunmaz. KVKK için önerilen: <b>Yatak numarası</b>. Tabloda “Yatak” sütunu varsa o numara yazılır (Yatak 12), yoksa satır sırası (Yatak 1, Yatak 2…).</p>
      <div class="field"><label>Sütun başlığı</label><textarea class="textarea" id="gmCols" style="min-height:70px" placeholder="Hastanın Adı Soyadı">${src.mask_cols || 'Hastanın Adı Soyadı'}</textarea><p class="hint">Excel’deki başlık yazıldığı gibi; birden fazlaysa her satıra bir tane. Büyük/küçük harf önemli değil.</p></div>
      <div class="field"><label>Biçim</label><select class="select" id="gmMode">
        <option value="bed" ${src.mask_mode === 'bed' ? raw('selected') : ''}>Yatak numarası: ad hiç görünmez (Yatak 1, Yatak 2) — önerilen</option>
        <option value="surname" ${src.mask_mode === 'surname' ? raw('selected') : ''}>Ad + soyadın baş harfi (Ayşe Y.)</option>
        <option value="initials" ${src.mask_mode === 'initials' ? raw('selected') : ''}>Yalnızca baş harfler (A. Y.)</option>
        <option value="none" ${src.mask_mode === 'none' ? raw('selected') : ''}>Kısaltılmasın (önerilmez — hasta listesinde kullanmayın)</option></select></div></div>`,
    foot: html`<button class="btn" data-act="close-modal">Vazgeç</button><button class="btn primary" data-ok>Kaydet</button>` });
  m.el.querySelector('[data-ok]').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    try {
      const r = await api('gsync.source.mask', { id: src.id, cols: $('#gmCols', m.el).value, mode: $('#gmMode', m.el).value });
      GS.data = r.gs; m.close(); drawGsync(); refreshRosters();
      toast(r.result && r.result.pending ? 'Kaydedildi; yeni biçim tablodan bir sonraki veri gelince uygulanacak' : 'Kaydedildi; liste yeniden işlendi, eski sürümler silindi');
    } catch (err) { toast(err.message, 'err'); }
  }));
};
ACT['gs-tabs'] = (el) => {
  const src = GS.data.sources.find((x) => x.id === +el.dataset.sid);
  if (!src) return;
  const on = (n) => !src.show_tabs || src.show_tabs.includes(n);
  const m = openModal({ title: 'Görünen sekmeler', size: 'narrow', body: html`<div class="stack">
      <p class="small muted">Ekip yalnızca işaretlediğiniz sekmeleri görür; işaretlenmeyenlerin içeriği ekibin açtığı ve indirdiği dosyada bulunmaz.${src.purpose === 'nobet' ? ' Çıkarılan sekmelerdeki nöbetler de okunmaz (takvim, kim nöbette, değişim). Tabloya yeni eklenen ay sekmeleri kendiliğinden görünür.' : ' Tabloya sonradan eklenen sekmeler siz seçene kadar görünmez.'}</p>
      <div class="card"><div class="list">${src.tab_names.map((n) => html`<label class="list-row" style="gap:10px;cursor:pointer"><input type="checkbox" value="${n}" ${on(n) ? raw('checked') : ''}><span class="grow">${n}</span></label>`)}</div></div></div>`,
    foot: html`<button class="btn" data-act="close-modal">Vazgeç</button><button class="btn primary" data-ok>Kaydet</button>` });
  m.el.querySelector('[data-ok]').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const tabs = $$('input[type=checkbox]', m.el).filter((x) => x.checked).map((x) => x.value);
    if (!tabs.length) { toast('En az bir sekme seçin', 'err'); return; }
    const ntf = await askNotify({ title: 'Sekmeler kaydedilsin mi?', text: `“${src.name}”: ${tabs.length} sekme görünecek.`, who: src.purpose === 'nobet' ? GS_WHO : undefined });
    if (!ntf) return;
    await busy(btn, async () => {
      try {
        const r = await api('gsync.source.tabs', { id: src.id, tabs: tabs.length === src.tab_names.length ? [] : tabs, ntf: ntfOf(ntf) });
        GS.data = r.gs; m.close(); drawGsync(); refreshRosters();
        toast('Kaydedildi' + (r.result && r.result.pending ? '; tablodan yeni veri gelince uygulanacak' : gsNtfText(r, ntf)));
      } catch (err) { toast(err.message, 'err'); }
    });
  });
};
ACT['gs-del'] = async (el) => {
  const src = GS.data.sources.find((x) => x.id === +el.dataset.sid);
  if (!src || !(await confirmDialog({ title: `“${src.name}” bağlantısı kaldırılsın mı?`, text: 'Uygulamadaki listeler ve önceki sürümleri silinmez; yalnızca bu tablodan güncelleme gelmez.', ok: 'Kaldır', danger: true }))) return;
  try { GS.data = (await api('gsync.source.delete', { id: src.id })).gs; drawGsync(); refreshRosters(); toast('Bağlantı kaldırıldı'); } catch (e) { toast(e.message, 'err'); }
};
ACT['gs-copy'] = async () => {
  const t = gsScript(GS.data);
  try { await navigator.clipboard.writeText(t); toast('Kod kopyalandı'); } catch (e) {
    const r = document.createRange(); r.selectNodeContents($('#gsCode')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); toast('Kod seçildi; kopyalayın');
  }
};
ACT['gs-token'] = async () => {
  if (!(await confirmDialog({ title: 'Anahtar yenilensin mi?', text: 'Eski kod çalışmayı bırakır; yeni kodu script.google.com’da yeniden yapıştırmanız gerekir.', ok: 'Yenile', danger: true }))) return;
  try { GS.data = (await api('gsync.save', { new_token: true })).gs; drawGsync(); toast('Yeni anahtar oluşturuldu'); } catch (e) { toast(e.message, 'err'); }
};
ACT['gs-pull'] = (el) => busy(el && el.tagName ? el : null, async () => {
  try {
    const r = await api('gsync.pull', { source_id: +el.dataset.sid });
    GS.data = r.gs;
    drawGsync();
    const res = r.result || {};
    toast(res.error || res.message || (res.changed ? 'Güncellendi' : 'Değişiklik yok'), res.error ? 'err' : 'ok');
    refreshRosters();
  } catch (e) { toast(e.message, 'err'); }
});
CHANGE['gs-bind'] = async (el) => {
  const kind = el.dataset.kind;
  const sid = +el.dataset.sid;
  const v = el.value;
  try {
    let r, ntf = null;
    const ask = (n) => askNotify({ title: `“${n}” bağlansın mı?`, text: 'Tablodaki nöbetler listeye işlenir; ekip görür.', ok: 'Bağla', who: GS_WHO });
    if (v === 'new') {
      const src = GS.data.sources.find((x) => x.id === sid);
      const k = src && src.kinds.find((x) => x.kind === kind);
      const name = await promptDialog({ title: 'Yeni liste', label: 'Liste adı', value: k && !/genel liste/.test(k.label) ? k.label : 'Nöbet listesi', ok: 'Oluştur ve bağla' });
      if (!name || !(ntf = await ask(name))) { drawGsync(); return; }
      r = await api('gsync.create', { name, kind, source_id: sid, ntf: ntfOf(ntf) });
    } else if (v === '') {
      const cur = GS.data.rosters.find((x) => x.linked && x.source === sid && x.tab === kind);
      if (!cur) return;
      r = await api('gsync.bind', { roster_id: cur.id, unlink: true });
    } else {
      const to = GS.data.rosters.find((x) => x.id === +v);
      if (!(ntf = await ask(to ? to.name : 'Liste'))) { drawGsync(); return; }
      r = await api('gsync.bind', { roster_id: +v, kind, source_id: sid, ntf: ntfOf(ntf) });
    }
    GS.data = r.gs;
    drawGsync();
    toast(v === '' ? 'Bağlantı kaldırıldı' : 'Liste bağlandı' + gsNtfText(r, ntf));
    refreshRosters();
  } catch (e) { toast(e.message, 'err'); drawGsync(); }
};

/* Ayarlar › Nöbet: değişim kuralları */
function swapRulesCardHtml(A) {
  if (!canRosterAdmin('ilan')) return '';
  return html`<div class="card card-pad stack" data-sec="nobet">
    <div><h3 style="font-size:15px">${icon('history', 'sm')} Nöbet kuralları</h3><p class="small muted">Değiş / Devret, nöbet ilanı ve eksik personel çağrısında yalnızca bu kurallara uyan kişiler ve günler çıkar.</p></div>
    <div class="row wrap"><span class="small muted">Üst üste en fazla</span><input class="input" type="number" id="swCont" aria-label="Üst üste en fazla saat" min="8" max="72" value="${A.swap_max_cont || 24}" style="width:80px"><span class="small muted">saat çalışılabilir (24 = 24 saatlik nöbet çıkışına yeni nöbet eklenemez)</span></div>
    <div class="row wrap"><span class="small muted">İki nöbet arasında en fazla</span><input class="input" type="number" id="swGap" aria-label="En fazla boş gün" min="1" max="30" value="${A.swap_max_gap || 4}" style="width:80px"><span class="small muted">boş gün olabilir (4 = 5 günlük boşluk olamaz; izinli günler boşluk sayılmaz)</span></div>
    <div class="row wrap"><span class="small muted">Nöbetten çıkan en az</span><input class="input" type="number" id="swRest" aria-label="En az dinlenme saati" min="0" max="48" value="${A.swap_rest ?? 16}" style="width:80px"><span class="small muted">saat dinlenmeden yeni nöbete giremez (değişim, devir, ilan ve eksik personel çağrısında uygulanır)</span></div>
    <div class="row wrap"><span class="small muted">Hafta içi en az</span><input class="input" type="number" id="swLw" aria-label="İzin bitişiği hafta sonu kuralı" min="0" max="10" value="${A.swap_leave_wknd ?? 5}" style="width:80px"><span class="small muted">iş günü izinli olan kişi, izninin hemen öncesindeki ve sonrasındaki Cumartesi–Pazar ekstra nöbete çağrılmaz (0 = kapalı; resmî tatiller izin haftasına sayılır)</span></div></div>`;
}
/** Ayarlar “Kaydet” ile birlikte; yalnız değiştiyse */
async function saveSwapRulesIfDirty() {
  const f = ['#swCont', '#swGap', '#swRest', '#swLw'].map((x) => $(x)); if (f.some((x) => !x) || !f.some((x) => x.value !== x.defaultValue)) return;
  await api('swap.rules', { max_cont: +f[0].value, max_gap: +f[1].value, rest: +f[2].value, leave_wknd: +f[3].value }); f.forEach((x) => { x.defaultValue = x.value; });
}

/* =================================================================== */
/* Taraf listesi                                                        */
/* =================================================================== */
const TR = { ym: '', data: null, day: null };
async function renderTaraf(view) {
  if (!TR.ym) TR.ym = ymd(new Date()).slice(0, 7);
  setHTML(view, html`${hubHead('taraf', 'Kim hangi blokta çalıştı · karşı tarafa geçişler ve kura', html`<div class="row wrap" style="gap:6px" id="trActs"></div>`)}
    <div id="trBody"><div class="card card-pad"><div class="skel" style="height:16px;margin:10px 0"></div><div class="skel" style="height:16px;width:60%"></div></div></div>`);
  await loadTaraf();
}
async function loadTaraf() {
  const want = TR.ym;
  let d;
  try { d = await api('side.get', { month: want }); } catch (e) { const b = $('#trBody'); if (b) setHTML(b, html`<div class="card empty"><p class="small">${e.message}</p></div>`); return; }
  if (TR.ym !== want) return;
  TR.data = d;
  const today = ymd(new Date());
  if (!TR.day || !TR.day.startsWith(want)) TR.day = today.startsWith(want) ? today : want + '-01';
  drawTaraf();
}
function trMoveFor(name, day) {
  const ds = `${TR.ym}-${pad(day)}`;
  const k = avKey(name);
  return (TR.data.moves || []).find((m) => m.date === ds && avKey(m.name) === k) || null;
}
function drawTaraf() {
  const d = TR.data;
  const body = $('#trBody');
  const acts = $('#trActs');
  if (!body || !d) return;
  if (acts) setHTML(acts, html`${d.sides.length >= 2 && d.can_record ? html`<button class="btn primary" data-act="tr-draw">${icon('layers', 'sm')}<span>Kura çek</span></button><button class="btn" data-act="tr-manual">${icon('edit', 'sm')}<span>Elle kaydet</span></button>` : ''}
    ${d.can_admin ? html`<button class="btn" data-act="tr-setup">${icon('sliders', 'sm')}<span>Taraflar</span></button>` : ''}`);
  if (d.sides.length < 2) {
    setHTML(body, html`<div class="card empty"><div class="e-ico">${icon('layers', 'lg')}</div><h3>Taraflar tanımlanmadı</h3>
      <p class="small">${d.can_admin ? html`Örneğin <b>3. Basamak → B blok</b> ve <b>2. Basamak → A blok, C blok</b>. Her tarafı kendi nöbet listesine bağlayın; kimin karşı tarafa kaç kez geçtiği buradan izlenir.` : 'Yönetici tarafları (ör. 3. Basamak · B blok, 2. Basamak · A ve C blok) tanımladığında burada görünür.'}</p>
      ${d.can_admin ? html`<button class="btn primary" data-act="tr-setup" style="margin-top:12px">${icon('sliders', 'sm')}Tarafları tanımla</button>` : ''}</div>`);
    return;
  }
  const [y, m] = TR.ym.split('-').map(Number);
  const days = d.days;
  const today = ymd(new Date());
  const sideName = (k) => (d.sides.find((s) => s.key === k) || {}).name || k;
  // Gün panosu: o gün hangi blokta kim var
  const di = +TR.day.slice(8, 10);
  const board = d.sides.map((sd) => {
    const here = sd.people.filter((p) => { const x = p.days[di]; return x && x.kind === 'shift'; });
    const stay = here.filter((p) => { const mv = trMoveFor(p.name, di); return !mv || sd.units.includes(mv.unit); });
    const out = here.filter((p) => { const mv = trMoveFor(p.name, di); return mv && !sd.units.includes(mv.unit); });
    const inc = (d.moves || []).filter((mv) => mv.date === TR.day && sd.units.includes(mv.unit) && mv.from !== sd.key);
    const chip = (p) => { const x = p.days[di]; const mv = trMoveFor(p.name, di); return html`<span class="tr-p">${codeChip({ code: x.code, kind: x.kind, hours: x.hours, start: x.night ? '16:00' : '08:00', end: x.night ? '08:00' : '16:00' })}<span>${p.name}</span>${mv ? html`<span class="tr-unit">${mv.unit}</span>` : ''}</span>`; };
    return html`<div class="card tr-board-c"><div class="card-head"><h3>${sd.name}</h3><span class="tiny faint">${sd.units.join(' · ')}</span></div>
      <div class="tr-board-l">${stay.length ? stay.map(chip) : html`<span class="tiny faint">Listede nöbetçi yok</span>`}
        ${inc.map((mv) => html`<span class="tr-p in">${icon('chevR', 'sm')}<span>${mv.name}</span><span class="tr-unit">${mv.unit}</span><span class="tiny faint">${sideName(mv.from)}’tan</span></span>`)}
        ${out.map((p) => { const mv = trMoveFor(p.name, di); return html`<span class="tr-p out"><span>${p.name}</span><span class="tiny faint">→ ${mv.unit}</span></span>`; })}</div></div>`;
  });
  // Sıra: en az geçen
  const order = d.sides.map((sd) => {
    const ppl = [...sd.people].sort((a, b) => a.total - b.total || a.name.localeCompare(b.name, 'tr'));
    const min = ppl.length ? ppl[0].total : 0;
    return html`<div class="tr-order"><b>${sd.name}</b><span class="tiny faint">Sıradakiler (${min} geçiş):</span>${ppl.filter((p) => p.total === min).map((p) => html`<span class="badge brand">${p.name}</span>`)}</div>`;
  });
  const wd = (dd) => new Date(y, m - 1, dd).getDay();
  const matrix = (sd) => html`<div class="sec-title">${icon('table', 'sm')} ${sd.name} <span class="tiny faint">· ${sd.units.join(', ')}</span></div>
    <div class="card tr-mx-wrap"><div class="tr-mx-scroll"><table class="tr-mx">
      <thead><tr><th class="tr-n">Personel</th>${Array.from({ length: days }, (_, i) => i + 1).map((dd) => html`<th class="${wd(dd) === 0 || wd(dd) === 6 ? 'we' : ''} ${`${TR.ym}-${pad(dd)}` === today ? 'td' : ''} ${dd === di ? 'sel' : ''}"><button type="button" data-act="tr-day" data-d="${dd}">${dd}<small>${['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct'][wd(dd)]}</small></button></th>`)}<th class="tr-c" title="Bu ay karşı tarafa geçiş">Ay</th><th class="tr-c" title="Toplam geçiş${d.since ? ' (' + fmtDate(d.since, true) + '’ten beri)' : ''}">Top.</th></tr></thead>
      <tbody>${sd.people.map((p) => html`<tr><th class="tr-n" title="${p.title || ''}">${p.name}</th>${Array.from({ length: days }, (_, i) => i + 1).map((dd) => {
        const x = p.days[dd];
        const mv = trMoveFor(p.name, dd);
        if (!x) return html`<td class="${dd === di ? 'sel' : ''} ${wd(dd) === 0 || wd(dd) === 6 ? 'we' : ''}"></td>`;
        const c = x.kind === 'shift' ? (x.hours >= 24 ? '24' : x.night ? 'N' : 'G') : String(x.code).slice(0, 3);
        return html`<td class="${dd === di ? 'sel' : ''} ${wd(dd) === 0 || wd(dd) === 6 ? 'we' : ''} ${mv && !sd.units.includes(mv.unit) ? 'tr-moved' : ''}" title="${x.code}${mv ? ' · ' + mv.unit + (mv.counted ? ' (sayıldı)' : '') : ''}"><span class="tr-c-${trTone(x)}">${c}</span>${mv ? html`<i>${unitShort(mv.unit)}</i>` : ''}</td>`;
      })}<td class="tr-c"><b>${p.month || ''}</b></td><td class="tr-c"><b>${p.total}</b></td></tr>`)}</tbody></table></div></div>`;
  const moves = (d.moves || []).slice().reverse();
  setHTML(body, html`
    <div class="tr-nav"><button class="btn sm icon" data-act="tr-mv" data-d="-1" aria-label="Önceki ay">${icon('chevL', 'sm')}</button><b>${TR_MONTHS[m - 1]} ${y}</b><button class="btn sm icon" data-act="tr-mv" data-d="1" aria-label="Sonraki ay">${icon('chevR', 'sm')}</button>
      <span class="grow"></span><span class="tiny faint">Sayılan: gece içeren nöbetler (16-08, 08-08). 08-16 sayılmaz.</span></div>
    <div class="card card-pad tr-orders">${order}</div>
    <div class="sec-title">${icon('calendar', 'sm')} ${dateLabel(TR.day)} · kim nerede</div>
    <div class="tr-board">${board}</div>
    ${d.sides.map(matrix)}
    <div class="sec-title">${icon('history', 'sm')} ${TR_MONTHS[m - 1]} geçişleri</div>
    ${moves.length ? html`<div class="card"><div class="list">${moves.map((mv) => html`<div class="list-row tr-log">
      <span class="tr-unit big">${unitShort(mv.unit)}</span>
      <div class="grow" style="min-width:0"><div class="lr-t">${mv.name} <span class="muted small">→ ${mv.unit}</span></div>
        <div class="lr-s">${shortDate(mv.date)} · ${mv.code} · ${sideName(mv.from)} → ${sideName(mv.to)} · ${mv.method === 'kura' ? 'kura' : 'elle'}${mv.counted ? ' · sayıldı' : ' · sayılmadı'}${mv.by ? ' · ' + mv.by : ''}</div>
        ${mv.pool && mv.pool.pool ? html`<div class="tiny faint">Adaylar: ${mv.pool.pool.map((x) => `${x.name} (${x.total})`).join(', ')}${mv.pool.group ? ' · kura: ' + mv.pool.group.join(', ') : ''}</div>` : ''}</div>
      ${mv.can_delete ? html`<button class="btn ghost icon sm" data-act="tr-del" data-id="${mv.id}" aria-label="Sil">${icon('trash', 'sm')}</button>` : ''}</div>`)}</div></div>`
    : html`<div class="card empty"><p class="small">Bu ay karşı tarafa geçiş kaydı yok.</p></div>`}`);
}
ACT['tr-mv'] = (el) => { const [y, m] = TR.ym.split('-').map(Number); const d = new Date(y, m - 1 + +el.dataset.d, 1); TR.ym = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; TR.day = null; loadTaraf(); };
ACT['tr-day'] = (el) => { TR.day = `${TR.ym}-${pad(+el.dataset.d)}`; drawTaraf(); };
ACT['tr-del'] = async (el) => {
  if (!(await confirmDialog({ title: 'Kayıt silinsin mi?', text: 'Bu geçiş kaydı ve sayımı silinir.', ok: 'Sil', danger: true }))) return;
  try { await api('side.delete', { id: +el.dataset.id }); toast('Silindi'); loadTaraf(); } catch (e) { toast(e.message, 'err'); }
};

/* Kura çekme penceresi */
ACT['tr-draw'] = () => openSideModal('draw');
ACT['tr-manual'] = () => openSideModal('manual');
async function openSideModal(mode) {
  const sides = TR.data.sides;
  const m = openModal({ title: mode === 'draw' ? 'Karşı tarafa kura' : 'Geçişi elle kaydet', body: html`<div class="stack" id="sdBody"></div>`,
    foot: html`<button class="btn" data-act="close-modal">Vazgeç</button><button class="btn primary" id="sdGo">${mode === 'draw' ? 'Kura çek' : 'Kaydet'}</button>` });
  const st = { date: TR.day && TR.day >= ymd(new Date()).slice(0, 7) ? TR.day : ymd(new Date()), from: sides[0].key, unit: '', count: 1, day: null, picked: null, name: '' };
  const otherUnits = () => sides.filter((s) => s.key !== st.from).flatMap((s) => s.units);
  st.unit = otherUnits()[0] || '';
  const load = async () => {
    try { st.day = await api('side.day', { date: st.date }); } catch (e) { st.day = null; toast(e.message, 'err'); }
    st.picked = null;
    draw();
  };
  const pool = () => { const s = st.day && st.day.sides.find((x) => x.key === st.from); return s ? s.people.filter((p) => !p.moved) : []; };
  const draw = () => {
    const ppl = pool();
    if (!st.picked) st.picked = new Set(ppl.filter((p) => p.night).map((p) => p.name));
    const chosen = ppl.filter((p) => st.picked.has(p.name));
    const min = chosen.length ? Math.min(...chosen.map((p) => p.total)) : 0;
    const grp = chosen.filter((p) => p.total === min);
    const allPeople = st.day ? st.day.sides.flatMap((s) => s.people.map((p) => ({ ...p, side: s.key }))) : [];
    setHTML($('#sdBody', m.el), html`
      <div class="grid2"><div class="field"><label>Tarih</label><input class="input" type="date" id="sdDate" value="${st.date}"></div>
        ${mode === 'draw' ? html`<div class="field"><label>Kaç kişi</label><select class="select" id="sdCount">${[1, 2, 3].map((n) => html`<option ${n === st.count ? raw('selected') : ''}>${n}</option>`)}</select></div>` : html`<span></span>`}</div>
      ${mode === 'draw' ? html`<div class="grid2"><div class="field"><label>Hangi taraftan</label><select class="select" id="sdFrom">${sides.map((s) => html`<option value="${s.key}" ${s.key === st.from ? raw('selected') : ''}>${s.name}</option>`)}</select></div>
        <div class="field"><label>Hangi birime</label><select class="select" id="sdUnit">${otherUnits().map((u) => html`<option ${u === st.unit ? raw('selected') : ''}>${u}</option>`)}</select></div></div>
        <div class="sec-label">Adaylar (o gün ${(sides.find((s) => s.key === st.from) || {}).name} listesinde nöbetçi olanlar)</div>
        ${ppl.length ? html`<div class="card"><div class="list">${ppl.map((p) => html`<label class="list-row sd-cand ${p.total === min && st.picked.has(p.name) ? 'prio' : ''}">
            <input type="checkbox" data-n="${p.name}" ${st.picked.has(p.name) ? raw('checked') : ''}>
            ${codeChip({ code: p.code, kind: 'shift', hours: p.hours, start: p.night ? '16:00' : '08:00', end: p.night ? '08:00' : '16:00' })}
            <span class="grow">${p.name}${p.night ? '' : html` <span class="tiny faint">(gündüz · geçerse sayılmaz)</span>`}</span>
            <span class="badge ${p.total === min && st.picked.has(p.name) ? 'brand' : ''}">${p.total} geçiş</span></label>`)}</div></div>
          <p class="small ${grp.length ? '' : 'muted'}">${grp.length ? html`Öncelik en az geçmiş olanlarda (<b>${min}</b>): <b>${grp.map((p) => p.name).join(', ')}</b>${grp.length > st.count ? ' — kura bu kişiler arasında çekilir.' : grp.length === st.count ? ' — kura gerekmeden bu kişi gider.' : ''}` : 'Kuraya girecek kişileri işaretleyin.'}</p>`
        : html`<p class="small muted">Bu tarihte bu tarafın listesinde nöbetçi görünmüyor.</p>`}`
      : html`<div class="field"><label>Kim</label><select class="select" id="sdName"><option value="">Seçin</option>${allPeople.filter((p) => !p.moved).map((p) => html`<option value="${p.name}" ${p.name === st.name ? raw('selected') : ''}>${p.name} · ${p.code} · ${(sides.find((s) => s.key === p.side) || {}).name}</option>`)}</select></div>
        <div class="field"><label>Nerede çalıştı</label><select class="select" id="sdUnit">${sides.flatMap((s) => s.units).map((u) => html`<option ${u === st.unit ? raw('selected') : ''}>${u}</option>`)}</select></div>
        <p class="tiny faint">Kura başka yerde çekildiyse veya görevlendirme yapıldıysa buradan kaydedin. Karşı tarafa gece içeren nöbetle geçiş 1 sayılır.</p>`}
      <div class="field"><label>Not <span class="faint">(isteğe bağlı)</span></label><input class="input" id="sdNote" maxlength="200"></div>`);
  };
  m.el.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'sdDate') { st.date = t.value; load(); }
    else if (t.id === 'sdFrom') { st.from = t.value; st.unit = otherUnits()[0] || ''; st.picked = null; draw(); }
    else if (t.id === 'sdUnit') st.unit = t.value;
    else if (t.id === 'sdCount') { st.count = +t.value; draw(); }
    else if (t.id === 'sdName') st.name = t.value;
    else if (t.dataset.n) { if (t.checked) st.picked.add(t.dataset.n); else st.picked.delete(t.dataset.n); draw(); }
  });
  $('#sdGo', m.el).addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const note = ($('#sdNote', m.el) || {}).value || '';
    try {
      if (mode === 'draw') {
        const names = [...st.picked];
        if (!names.length) { toast('Kuraya girecek kişileri işaretleyin', 'err'); return; }
        const r = await api('side.draw', { date: st.date, from: st.from, unit: st.unit, count: st.count, names, note });
        await revealDraw(m, r, st);
      } else {
        if (!st.name) { toast('Kişiyi seçin', 'err'); return; }
        await api('side.save', { date: st.date, name: st.name, unit: st.unit || $('#sdUnit', m.el).value, note });
        m.close();
        toast('Kaydedildi');
      }
      TR.ym = st.date.slice(0, 7); TR.day = st.date;
      loadTaraf();
    } catch (err) { toast(err.message, 'err'); }
  }));
  load();
}
/** Kura sonucu: kısa bir döndürme ve sonuç */
function revealDraw(m, r, st) {
  return new Promise((resolve) => {
    const names = r.chosen.flatMap((c) => c.group);
    m.setTitle('Kura');
    m.setFoot(html`<button class="btn primary" data-act="close-modal">Tamam</button>`);
    m.setBody(html`<div class="draw-box"><div class="draw-roll" id="drRoll">${names[0] || ''}</div><div class="tiny faint" id="drSub">Kura çekiliyor…</div></div>`);
    let i = 0;
    const roll = $('#drRoll', m.el);
    const t = setInterval(() => { i++; if (roll) roll.textContent = names[i % names.length]; }, 90);
    setTimeout(() => {
      clearInterval(t);
      m.setBody(html`<div class="draw-box done"><div class="tiny faint">${dateLabel(st.date)} · ${st.unit}</div>
        ${r.chosen.map((c) => html`<div class="draw-roll win">${c.name}</div><div class="small muted">${c.group.length > 1 ? `${c.group.length} kişi (${c.total} geçiş) arasından kura ile seçildi: ${c.group.join(', ')}` : `En az geçen kişi olduğu için kurasız seçildi (${c.total} geçiş)`}</div>`)}
        <p class="tiny faint" style="margin-top:12px">Sonuç kaydedildi ve kişiye bildirim gitti. Adaylar ve sayılar kayıtta görünür.</p></div>`);
      resolve();
    }, names.length > 1 ? 1400 : 300);
  });
}

/* Taraf ayarları */
ACT['tr-setup'] = () => {
  const d = TR.data;
  const list = d.sides.length ? d.sides.map((s) => ({ ...s, units: s.units.join(', ') })) : [
    { key: 's3', name: '3. Basamak', roster_id: 0, units: 'B blok' }, { key: 's2', name: '2. Basamak', roster_id: 0, units: 'A blok, C blok' }];
  const rosters = d.rosters || [];
  // Liste adından tahmin
  list.forEach((s) => { if (!s.roster_id) { const n = (s.name.match(/\d/) || [])[0]; const r = n && rosters.find((x) => x.name.includes(n)); if (r) s.roster_id = r.id; } });
  const row = (s, i) => html`<div class="card card-pad stack tr-side-f" data-i="${i}">
    <div class="grid2"><div class="field"><label>Taraf adı</label><input class="input" name="name" value="${s.name}" placeholder="3. Basamak"></div>
      <div class="field"><label>Nöbet listesi</label><select class="select" name="roster_id"><option value="0">— Seçin</option>${rosters.map((r) => html`<option value="${r.id}" ${r.id === +s.roster_id ? raw('selected') : ''}>${r.name}</option>`)}</select></div></div>
    <div class="field"><label>Birimler <span class="faint">(virgülle)</span></label><input class="input" name="units" value="${s.units}" placeholder="A blok, C blok"><input type="hidden" name="key" value="${s.key}"></div></div>`;
  const m = openModal({ title: 'Taraflar', size: 'wide', body: html`<div class="stack"><p class="small muted">Her taraf bir nöbet listesine bağlanır. Listesindeki kişiler normalde o tarafın birimlerinde çalışır; kura ile başka tarafın birimine geçenler sayılır.</p>
      <div class="stack" id="tsList">${list.map(row)}</div>
      <div class="field"><label>Sayımın başlangıcı <span class="faint">(isteğe bağlı)</span></label><input class="input" type="date" id="tsSince" value="${d.since || ''}" style="max-width:200px"><p class="hint">Herkes eşitlendiğinde yeni bir dönem başlatmak için tarih seçin; bu tarihten önceki geçişler sayılmaz.</p></div></div>`,
    foot: html`<button class="btn" data-act="close-modal">Vazgeç</button><button class="btn primary" id="tsSave">Kaydet</button>` });
  $('#tsSave', m.el).addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const sides = $$('.tr-side-f', m.el).map((c) => ({ key: c.querySelector('[name=key]').value, name: c.querySelector('[name=name]').value, roster_id: +c.querySelector('[name=roster_id]').value, units: c.querySelector('[name=units]').value.split(',').map((x) => x.trim()).filter(Boolean) }));
    try { await api('side.settings', { sides, since: $('#tsSince', m.el).value }); m.close(); toast('Taraflar kaydedildi'); loadTaraf(); } catch (err) { toast(err.message, 'err'); }
  }));
};

/* =================================================================== */
/* Nöbet değişimi / devri                                               */
/* =================================================================== */
const SWAP = { items: [], todo: [] };
const SWAP_ST = { pending: ['Yanıt bekleniyor', 'warn'], accepted: ['Kabul edildi · Listeye işlenmeyi bekliyor', 'info'], applied: ['Listeye işlendi', 'success'], declined: ['Reddedildi', 'danger'], cancelled: ['İptal edildi', ''], expired: ['Süresi doldu', ''] };
/** 24 saatlik nöbetin parçası: '' (tümü) | 'day' | 'night' */
const PART_TXT = { day: 'yalnız gündüz 08-16', night: 'yalnız gece 16-08' };
function partTxt(p) { return PART_TXT[p] || ''; }
function swapText(r) {
  return r.kind === 'swap' ? html`<b>${r.from_name}</b> ${shortDate(r.from_date)} (${r.from_code}) ⇄ <b>${r.to_name}</b> ${shortDate(r.to_date)} (${r.to_code})`
    : html`<b>${r.from_name}</b> ${shortDate(r.from_date)} (${r.from_code}${r.part ? ', ' + partTxt(r.part) : ''}) → <b>${r.to_name}</b>`;
}
async function mountSwapBox() {
  try { const r = await api('swap.list'); SWAP.items = r.items; SWAP.todo = r.todo || []; } catch (e) { return; }
  drawSwapBox();
}
function drawSwapBox() {
  const box = $('#swapBox');
  if (!box) return;
  const live = SWAP.items.filter((r) => ['pending', 'accepted'].includes(r.status) || (r.decided_at && Date.now() - parseDT(r.decided_at).getTime() < 5 * 86400000) || (r.applied_at && Date.now() - parseDT(r.applied_at).getTime() < 5 * 86400000));
  const todo = SWAP.todo.filter((r) => !live.some((x) => x.id === r.id));
  if (!live.length && !todo.length) { setHTML(box, ''); return; }
  const row = (r, pub) => {
    const [t, tone] = SWAP_ST[r.status] || [r.status, ''];
    return html`<div class="list-row swap-row"><span class="np-ico tone-violet">${icon('history', 'sm')}</span>
      <div class="grow" style="min-width:0"><div class="small">${swapText(r)}</div><div class="tiny"><span class="badge ${tone}">${t}</span>${r.note ? html` <span class="faint">“${r.note}”</span>` : ''}</div></div>
      <div class="row" style="gap:6px">${r.incoming && r.status === 'pending' ? html`<button class="btn sm primary" data-act="swap-ans" data-id="${r.id}" data-a="1">Kabul et</button><button class="btn sm" data-act="swap-ans" data-id="${r.id}" data-a="0">Reddet</button>` : ''}
        ${pub && r.status === 'accepted' ? html`<button class="btn sm" data-act="swap-done" data-id="${r.id}" title="Listede güncellendi ama otomatik eşleşmediyse">${icon('check', 'sm')}İşlendi</button>` : ''}
        ${(r.mine || pub) && ['pending', 'accepted'].includes(r.status) ? html`<button class="btn sm ghost" data-act="swap-cancel" data-id="${r.id}">İptal</button>` : ''}
        ${!pub && swapHideable(r) ? html`<button class="btn sm ghost icon" data-act="swap-hide" data-id="${r.id}" aria-label="Listemden kaldır" title="Listemden kaldır">${icon('x', 'sm')}</button>` : ''}
        ${isPublisher() ? html`<button class="btn sm ghost icon" data-act="swap-del" data-id="${r.id}" aria-label="Teklifi sil" title="Teklifi tamamen sil (sorumlu)">${icon('trash', 'sm')}</button>` : ''}</div></div>`;
  };
  const doneN = live.filter(swapHideable).length;
  setHTML(box, html`${live.length ? html`<div class="card swap-card"><div class="card-head"><h3>${icon('history', 'sm')} Değişim ve devir teklifleri</h3>${doneN > 1 ? html`<button class="btn ghost sm" data-act="swap-hide-all">Sonuçlananları kaldır (${doneN})</button>` : ''}</div><div class="list">${live.map((r) => row(r, false))}</div></div>` : ''}
    ${todo.length ? html`<div class="card swap-card"><div class="card-head"><h3>${icon('table', 'sm')} Listeye işlenmeyi bekleyen değişimler (${todo.length})</h3><span class="tiny faint">Liste güncellenince kendiliğinden kapanır</span></div><div class="list">${todo.map((r) => row(r, true))}</div></div>` : ''}`);
}
ACT['swap-ans'] = (el) => busy(el, async () => {
  try { await api('swap.respond', { id: +el.dataset.id, accept: el.dataset.a === '1' }); toast(el.dataset.a === '1' ? 'Kabul edildi; sorumluya iletildi' : 'Reddedildi'); mountSwapBox(); } catch (e) { toast(e.message, 'err'); }
});
/** Sonuçlanmış istek (bekleyen değil) kişinin listesinden kaldırılabilir */
function swapHideable(r) { return ['declined', 'cancelled', 'applied', 'expired'].includes(r.status) || (r.status === 'accepted' && !r.mine); }
async function swapHide(ids) {
  try { await api('swap.hide', { ids }); SWAP.items = SWAP.items.filter((x) => !ids.includes(x.id)); drawSwapBox(); toast('Listenizden kaldırıldı'); } catch (e) { toast(e.message, 'err'); }
}
ACT['swap-hide'] = (el) => swapHide([+el.dataset.id]);
ACT['swap-hide-all'] = () => swapHide(SWAP.items.filter(swapHideable).map((x) => x.id));
ACT['swap-done'] = async (el) => {
  if (!(await confirmDialog({ title: 'Değişim işlendi sayılsın mı?', text: 'Listede güncellendiği hâlde otomatik eşleşmediyse kullanın. İki kişiye bildirim gider.', ok: 'İşlendi say' }))) return;
  try { await api('swap.done', { id: +el.dataset.id }); toast('İşlendi olarak kapatıldı'); mountSwapBox(); } catch (e) { toast(e.message, 'err'); }
};
ACT['swap-del'] = async (el) => {
  if (!(await confirmDialog({ title: 'Teklif tamamen silinsin mi?', text: 'Hatalı veya gereksiz teklifler için. Kimseye bildirim gitmez; işlem günlüğünde kalır.', ok: 'Sil', danger: true }))) return;
  try { await api('swap.delete', { id: +el.dataset.id }); toast('Teklif silindi'); mountSwapBox(); } catch (e) { toast(e.message, 'err'); }
};
ACT['swap-cancel'] = async (el) => {
  if (!(await confirmDialog({ title: 'Teklif iptal edilsin mi?', text: 'Karşı tarafa bildirim gider.', ok: 'İptal et', danger: true }))) return;
  try { await api('swap.cancel', { id: +el.dataset.id }); toast('İptal edildi'); mountSwapBox(); } catch (e) { toast(e.message, 'err'); }
};

ACT['swap-open'] = async (el) => {
  const date = el.dataset.d;
  const m = openModal({ title: 'Nöbetinizi değişin veya devredin', size: 'wide', body: html`<div style="display:grid;place-items:center;padding:30px"><div class="spinner"></div></div>` });
  let o;
  try { o = await api('swap.options', { date }); } catch (e) { m.setBody(html`<p class="muted">${e.message}</p>`); return; }
  const st = { tab: o.swap.length || !o.give.length ? 'swap' : 'give', same: true, pick: null, why: false, part: '' };
  const full = o; // tümü için seçenekler (parça seçilince devir listesi yeniden hesaplanır)
  const mineEntry = { code: o.mine.code, kind: 'shift', hours: o.mine.hours, start: o.mine.start, end: o.mine.end, label: o.mine.label };
  const draw = () => {
    if (st.pick) return drawPick();
    const swaps = o.swap.map((p) => ({ ...p, options: p.options.filter((x) => !st.same || x.hours === o.mine.hours) })).filter((p) => p.options.length);
    const n = { swap: swaps.reduce((a, p) => a + p.options.length, 0), give: o.give.length };
    m.setBody(html`<div class="stack">
      <div class="sw-mine">${codeChip(mineEntry, true)}<div><b>${dateLabel(o.mine.date)}</b><div class="tiny faint">${shiftDesc(mineEntry)} · ${o.mine.roster}</div></div></div>
      <div class="seg seg-block"><button type="button" class="${st.tab === 'swap' ? 'on' : ''}" data-t="swap">Değiş (${n.swap})</button><button type="button" class="${st.tab === 'give' ? 'on' : ''}" data-t="give">Devret (${n.give})</button></div>
      ${st.tab === 'swap' ? html`
        <label class="small"><input type="checkbox" id="swSame" ${st.same ? raw('checked') : ''}> Yalnızca aynı süredeki nöbetler (${o.mine.hours || '?'} saat)</label>
        ${swaps.length ? html`<div class="card"><div class="list">${swaps.map((p, pi) => html`<div class="list-row sw-row"><div class="grow" style="min-width:0"><div class="lr-t">${p.name}${p.user_id ? '' : html` <span class="badge">hesabı yok</span>`}${p.roster ? html` <span class="badge info" title="Başka listedeki kişi (kuralları kendi listesindeki nöbetlerine göre denetlendi)">${p.roster}</span>` : ''}</div><div class="lr-s">${p.title || ''}</div></div>
            <div class="sw-opts">${p.options.map((x, xi) => html`<button type="button" class="sw-opt" data-p="${o.swap.indexOf(o.swap.find((q) => q.name === p.name))}" data-x="${p.options[xi].date}">${shortDate(x.date)} ${codeChip({ code: x.code, kind: 'shift', hours: x.hours })}</button>`)}</div></div>`)}</div></div>`
          : html`<div class="card empty"><p class="small">Kurallara uyan değişim seçeneği yok${st.same ? '; “aynı süre” işaretini kaldırmayı deneyin' : ''}.</p></div>`}
        <p class="tiny faint">Seçtiğiniz gün karşı tarafın nöbetidir; o günü siz tutarsınız, bu günkü nöbetiniz ona geçer. Diğer listelerdeki (ve tablonun diğer sekmelerindeki) kişiler de görünür; liste adı yanında yazar.</p>`
      : html`
        ${o.mine.parts ? html`<div class="seg seg-block sw-parts" role="group" aria-label="Nöbetin hangi kısmı">${[['', 'Tümü (24 saat)'], ['day', 'Yalnız gündüz 08-16'], ['night', 'Yalnız gece 16-08']].map(([k, l]) => html`<button type="button" class="${st.part === k ? 'on' : ''}" data-part="${k}">${l}</button>`)}</div>
          <p class="tiny faint" style="margin:-4px 0 0">${st.part ? `Yalnız ${st.part === 'day' ? 'gündüzü (08-16)' : 'gecesi (16-08)'} devredilir; ${st.part === 'day' ? 'gecesi (16-08)' : 'gündüzü (08-16)'} sizde kalır.` : '24 saatlik nöbetinizin yalnız gündüzünü ya da gecesini de devredebilirsiniz.'}</p>` : ''}
        ${o.give_error ? html`<div class="banner danger">${icon('alert')}<span>Devredemezsiniz: ${o.give_error}</span></div>` : ''}
        ${o.give.length ? html`<div class="card"><div class="list">${o.give.map((p, i) => html`<button type="button" class="list-row sw-give" data-g="${i}"><div class="grow" style="min-width:0;text-align:left"><div class="lr-t">${p.name}${p.user_id ? '' : html` <span class="badge">hesabı yok</span>`}${p.roster ? html` <span class="badge info" title="Başka listedeki kişi (kuralları kendi listesindeki nöbetlerine göre denetlendi)">${p.roster}</span>` : ''}</div><div class="lr-s">${p.title || ''} · o gün boş</div></div>${icon('chevR', 'sm')}</button>`)}</div></div>`
          : !o.give_error ? html`<div class="card empty"><p class="small">Bu nöbeti kurallara uyarak alabilecek kimse yok.</p></div>` : ''}`}
      ${o.blocked.length ? html`<button type="button" class="btn sm ghost" data-why="1">${icon('info', 'sm')}${st.why ? 'Gizle' : `Neden bazı kişiler listede yok? (${o.blocked.length})`}</button>
        ${st.why ? html`<div class="card"><div class="list">${o.blocked.map((b) => html`<div class="list-row"><div class="grow"><div class="lr-t small">${b.name}${b.roster ? html` <span class="faint">· ${b.roster}</span>` : ''}</div><div class="lr-s" style="white-space:normal">${b.reason}</div></div></div>`)}</div></div>` : ''}` : ''}
      <p class="tiny faint">Nöbet kuralları: en az ${o.rules.rest} saat dinlenme · üst üste en fazla ${o.rules.max_cont} saat (24 saat çıkışına nöbet eklenemez) · nöbetler arası en fazla ${o.rules.max_gap} boş gün · izinli günler boşluk sayılmaz.</p></div>`);
    m.setFoot('');
  };
  const drawPick = () => {
    const p = st.pick;
    const x = p.x;
    const pt = st.part ? ` (${partTxt(st.part)})` : '';
    const txt = x ? `${p.name} ile değişim: ${shortDate(x.date)} (${x.code}) nöbetini siz, ${shortDate(o.mine.date)} (${o.mine.code}) nöbetini ${p.name.split(' ')[0]} tutar.`
      : `Kime: ${p.name} · ${shortDate(o.mine.date)} (${o.mine.code})${pt} nöbetinizi devredin.${st.part ? ` ${st.part === 'day' ? 'Gecesi (16-08)' : 'Gündüzü (08-16)'} sizde kalır.` : ''}`;
    const wa = `Merhaba ${p.name.split(' ')[0]}, ${x ? `${shortDate(o.mine.date)} (${o.mine.code}) nöbetimi senin ${shortDate(x.date)} (${x.code}) nöbetinle değişebilir miyiz?` : `${shortDate(o.mine.date)} (${o.mine.code}) nöbetimin${st.part ? ' ' + (st.part === 'day' ? 'gündüzünü (08-16)' : 'gecesini (16-08)') : 'i'} alabilir misin?`}`;
    m.setBody(html`<div class="stack"><div class="sw-sum">${txt}</div>
      ${p.user_id ? html`<div class="field"><label>Not <span class="faint">(isteğe bağlı)</span></label><input class="input" id="swNote" maxlength="300" placeholder="Örn. ailevi bir durum var"></div>
        <p class="tiny faint">${p.name.split(' ')[0]} kabul ederse sorumluya iletilir. Sorumlu listeyi güncelleyince takvimlerinize işlenir.</p>`
        : html`<p class="small muted">${p.name} uygulamada kayıtlı değil. Teklifi WhatsApp ile iletebilir, anlaşınca sorumluya bildirebilirsiniz.</p>
          ${p.phone ? html`<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${waNumber(p.phone)}?text=${encodeURIComponent(wa)}">${icon('chat', 'sm')}WhatsApp ile sor</a>` : html`<button type="button" class="btn" data-copy="1">${icon('copy', 'sm')}Mesajı kopyala</button>`}`}</div>`);
    m.setFoot(html`<button class="btn" data-back="1">Geri</button>${p.user_id ? html`<button class="btn primary" data-send="1">Teklif gönder</button>` : ''}`);
    st.wa = wa;
  };
  m.el.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-t],[data-why],.sw-opt,.sw-give,[data-back],[data-send],[data-copy],[data-part]');
    if (!t) return;
    if (t.dataset.part !== undefined) {
      if (t.dataset.part === st.part) return;
      st.part = t.dataset.part;
      if (!st.part) { o = full; draw(); return; }
      m.setBody(html`<div style="display:grid;place-items:center;padding:30px"><div class="spinner"></div></div>`);
      try { o = await api('swap.options', { date, part: st.part }); } catch (er) { toast(er.message, 'err'); st.part = ''; o = full; }
      draw();
      return;
    }
    if (t.dataset.t) { st.tab = t.dataset.t; draw(); }
    else if (t.dataset.why) { st.why = !st.why; draw(); }
    else if (t.classList.contains('sw-opt')) { const p = o.swap[+t.dataset.p]; st.pick = { ...p, x: p.options.find((x) => x.date === t.dataset.x) }; draw(); }
    else if (t.classList.contains('sw-give')) { st.pick = { ...o.give[+t.dataset.g], x: null }; draw(); }
    else if (t.dataset.back) { st.pick = null; draw(); }
    else if (t.dataset.copy) { try { await navigator.clipboard.writeText(st.wa); toast('Mesaj kopyalandı'); } catch (er) { toast(st.wa); } }
    else if (t.dataset.send) {
      await busy(t, async () => {
        try {
          await api('swap.request', { date: o.mine.date, to_name: st.pick.name, to_date: st.pick.x ? st.pick.x.date : '', part: st.pick.x ? '' : st.part, note: ($('#swNote', m.el) || {}).value || '' });
          m.close(); toast('Teklif gönderildi'); mountSwapBox();
        } catch (er) { toast(er.message, 'err'); }
      });
    }
  });
  m.el.addEventListener('change', (e) => { if (e.target.id === 'swSame') { st.same = e.target.checked; draw(); } });
  draw();
};
