// Birim sorunları 5.9.12 + kullanım istatistiği — uydurma verilerle (e2e.mjs verisi: ayse yönetici, elif ve burak üye).
//   node e2e-sorun-pro.mjs http://127.0.0.1:8241/ <çıktı klasörü> <site klasörü>
// 1) Kategoriler: birim yöneticisi ekler, düzenler, gizler, sıralar; üye düzenleyemez; bildir penceresinde tek liste.
// 2) Durumlar: Parça bekleniyor / Giderilemedi / İptal; düzenlemede kategori ve durum değişir; acil en üstte.
// 3) Tek sayfa ayrıntı (#/sorun/<id>), "Doğrula", tek dokunuşla geri bildirim (bildirene haber), 10 dk sınırı.
// 4) Geçmiş: birim yöneticisi tek satırı ve tümünü siler; yayıncı ve üye silemez; yayıncı başkasının bildirimini düzenler/siler.
// 5) Arşiv süzgeci: tüm aylar + kategori + durum.
// 6) Kullanıcı silinince bildirimleri ve geçmişi kalır; yeni hesap eski kaydın sahibi olmaz.
// 7) Kullanım istatistiği: kişi adıyla birim ekranı; sistem yöneticisi hastane / birim toplamı ve birimin kişileri.
import { createRequire } from 'node:module';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:8241/';
const OUT = process.argv[3] || '.';
const SITE = process.argv[4];
const errors = [];
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const step = (s) => console.log('✓', s);
const fail = (s) => { errors.push(s); console.log('✗', s); };
async function ctx(tag, mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`));
  return { c, p };
}
async function login(p, email, pw) {
  await p.goto(BASE);
  await p.fill('[data-form=login] [name=email]', email);
  await p.fill('[data-form=login] [name=password]', pw);
  await p.click('[data-form=login] button[type=submit]');
  await p.waitForFunction(() => typeof S !== 'undefined' && S.me, null, { timeout: 15000 });
}
const apiCall = (p, action, data = {}) => p.evaluate(([a, d]) => api(a, d), [action, data]);
const apiErr = (p, action, data = {}) => apiCall(p, action, data).then(() => 'kabul', (e) => e.message);
function totpAt(secret, st) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of secret) bits += abc.indexOf(ch).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const ctr = Buffer.alloc(8); ctr.writeUInt32BE(st, 4);
  const h = crypto.createHmac('sha1', key).update(ctr).digest();
  const o = h[19] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
const phpJson = (code) => JSON.parse(execFileSync('php', ['-r', `define('NM_ROOT_X', 1); require '${path.join(SITE, 'inc/bootstrap.php').replace(/\\/g, '/')}'; ${code}`], { encoding: 'utf8' }));
const st30 = () => Math.floor(Date.now() / 30000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  const A = await ctx('ayse'); await login(A.p, 'ayse@test.com', 'Sifre1234');
  const M = await ctx('elif', true); await login(M.p, 'elif@test.com', 'YeniSifre99');
  const B = await ctx('burak', true); await login(B.p, 'burak@test.com', 'Sifre1234');
  const users = (await apiCall(A.p, 'admin.users')).users;
  const elif = users.find((u) => u.email === 'elif@test.com');
  const burak = users.find((u) => u.email === 'burak@test.com');

  // ---- Kullanım sayacı için gezinme (gerçek yoklama + elle iki bölüm) ----
  await apiCall(M.p, 'live', { pg: '#/sorun', pgl: 'Birim sorunları', vis: 'visible' });
  await sleep(2100);
  await apiCall(M.p, 'live', { pg: '#/mesajlar', pgl: 'Mesajlar', vis: 'visible' });
  await sleep(1100);
  await apiCall(M.p, 'live', { pg: '#/', pgl: 'Ana sayfa', vis: 'visible' });
  await apiCall(B.p, 'live', { pg: '#/sorun', pgl: 'Birim sorunları', vis: 'visible' });

  // ---- 1) Kategoriler ----
  let c = await apiCall(A.p, 'issue.cats');
  const defKeys = c.cats.map((x) => x.k);
  for (const k of ['ariza', 'malzeme', 'teknik', 'bilgi', 'temiz', 'sorun']) if (!defKeys.includes(k)) fail('varsayılan kategori yok: ' + k);
  if (await apiErr(M.p, 'issue.cats', { op: 'save', k: '', n: 'Üye kategorisi', t: 'sorun', ic: 'alert', c: 'red' }) === 'kabul') fail('üye kategori ekledi');
  // UI ile ekle: Ayarlar › Kategoriler › Kategori ekle
  await A.p.goto(BASE + '#/sorun');
  await A.p.locator('#isCfgBtn:not(.hidden)').click();
  await A.p.click('[data-act=is-cats]');
  await A.p.click('.overlay [data-c=add]');
  await A.p.fill('[data-form=is-catf] [name=n]', 'Asansör');
  await A.p.fill('[data-form=is-catf] [name=h]', 'Asansör ve kapıları');
  await A.p.check('[data-form=is-catf] [name=t][value=ariza]', { force: true });
  await A.p.check('[data-form=is-catf] [name=ic][value=building]', { force: true });
  await A.p.check('[data-form=is-catf] [name=c][value=orange]', { force: true });
  await A.p.click('[data-form=is-catf] button[type=submit]');
  await A.p.locator('.is-catr', { hasText: 'Asansör' }).waitFor();
  await A.p.screenshot({ path: path.join(OUT, 'pro-1-kategoriler.png') });
  c = await apiCall(A.p, 'issue.cats');
  const asn = c.cats.find((x) => x.n === 'Asansör');
  if (!asn || asn.t !== 'ariza' || asn.c !== 'orange' || asn.g) fail('birim kategorisi yanlış: ' + JSON.stringify(asn));
  // Genel kategoriyi birimde yeniden adlandır, "Temizlik"i gizle, Asansör'ü yukarı taşı
  await apiCall(A.p, 'issue.cats', { op: 'save', k: 'bilgi', n: 'Bilgisayar, yazıcı ve ağ', h: '', ic: 'printer', c: 'teal' });
  await apiCall(A.p, 'issue.cats', { op: 'del', k: 'temiz' });
  for (let i = 0; i < 6; i++) await apiCall(A.p, 'issue.cats', { op: 'move', k: asn.k, dir: -1 });
  c = await apiCall(A.p, 'issue.cats');
  if (c.cats[0].k !== asn.k) fail('sıralama çalışmadı: ' + c.cats.map((x) => x.n).join(', '));
  if (!c.cats.find((x) => x.k === 'temiz').hid) fail('Temizlik gizlenmedi');
  if (c.cats.find((x) => x.k === 'bilgi').n !== 'Bilgisayar, yazıcı ve ağ') fail('genel kategori birimde yeniden adlandırılmadı');
  const s0 = await apiCall(M.p, 'issue.summary');
  const on = s0.cats.filter((x) => x.on).map((x) => x.k);
  if (on[0] !== asn.k || on.includes('temiz')) fail('üyenin listesi yanlış: ' + on.join(','));
  if (await apiErr(M.p, 'issue.add', { kind: 'temiz', title: 'Gizli kategoriye bildirim' }) === 'kabul') fail('gizli kategoriye bildirim açıldı');
  // Hepsini gizlemek: en az biri açık kalmalı
  const tmp = await apiCall(A.p, 'issue.cats');
  let lastErr = '';
  for (const x of tmp.cats.filter((y) => !y.hid && y.g)) { const e = await apiErr(A.p, 'issue.cats', { op: 'del', k: x.k }); if (e !== 'kabul') lastErr = e; }
  lastErr = await apiErr(A.p, 'issue.cats', { op: 'del', k: asn.k }); // tek açık kalan birime özel kategori
  if (!/En az bir kategori/.test(lastErr)) fail('son kategori de kapatılabildi: ' + lastErr);
  for (const x of (await apiCall(A.p, 'issue.cats')).cats) if (x.hid && x.k !== 'temiz') await apiCall(A.p, 'issue.cats', { op: 'show', k: x.k });
  // Kaldırılan birim kategorisinin eski bildirimi adıyla kalır
  const tk = await apiCall(A.p, 'issue.cats', { op: 'save', k: '', n: 'Geçici kategori', t: 'sorun', ic: 'alert', c: 'gray' });
  const tmpK = tk.cats.find((x) => x.n === 'Geçici kategori').k;
  const old = await apiCall(A.p, 'issue.add', { kind: tmpK, title: 'Geçici kategoride kayıt' });
  await apiCall(A.p, 'issue.cats', { op: 'del', k: tmpK });
  const oldG = (await apiCall(A.p, 'issue.get', { id: old.id })).item;
  if (oldG.cat.n !== 'Geçici kategori') fail('kaldırılan kategorinin adı kayboldu: ' + oldG.cat.n);
  step('Kategoriler: yönetici ekledi (Asansör), birimde yeniden adlandırdı, gizledi, sıraladı; son kategori kapatılamıyor; kaldırılanın eski kaydı adıyla duruyor');

  // Bildir penceresi: tek liste, Asansör ilk sırada, durum seçimi yok
  await M.p.goto(BASE + '#/sorun');
  await M.p.locator('.is-newbig').waitFor();
  await M.p.click('.is-newbig');
  await M.p.locator('[data-form=is-save] .is-kd').first().waitFor();
  const kinds = await M.p.locator('[data-form=is-save] .is-kd b').allInnerTexts();
  if (kinds[0] !== 'Asansör' || kinds.includes('Temizlik') || !kinds.includes('Bilgisayar, yazıcı ve ağ')) fail('bildir listesi: ' + kinds.join(', '));
  if (await M.p.locator('[data-form=is-save] [name=status]').count()) fail('bildir penceresinde durum seçimi var');
  await M.p.screenshot({ path: path.join(OUT, 'pro-2-bildir.png') });
  await M.p.fill('[data-form=is-save] [name=title]', 'B blok asansörü 3. katta kalıyor');
  await M.p.click('button[form=isSaveF]');
  await M.p.locator('[data-form=is-save] [data-err]:not(.hidden)', { hasText: 'Ne ile ilgili' }).waitFor();
  await M.p.check(`[data-form=is-save] .is-kd input[value=${asn.k}]`, { force: true });
  await M.p.fill('[data-form=is-save] [name=place]', 'B blok');
  await M.p.click('.is-urgsw .track');
  if (!(await M.p.isChecked('[data-form=is-save] [name=urgent]'))) fail('Acil anahtarı dokununca açılmadı');
  await M.p.click('button[form=isSaveF]');
  await M.p.locator('.is-card.is-urg', { hasText: 'B blok asansörü' }).waitFor();
  step('Bildir: tek listede kategoriler (Asansör başta, gizlenen yok), kategori seçmeden kayıt yok, acil işaretlendi');

  // ---- 2) Durumlar ----
  const it = (await apiCall(M.p, 'issue.list', { view: 'open' })).items.find((x) => x.title.startsWith('B blok asansörü'));
  if (!it.urgent || it.label !== 'Arızada') fail('acil / durum adı: ' + JSON.stringify([it.urgent, it.label]));
  const n1 = await apiCall(M.p, 'issue.add', { kind: 'ariza', title: 'Ventilatör alarm veriyor' });
  const n2 = await apiCall(B.p, 'issue.add', { kind: 'malzeme', title: 'Steril gazlı bez bitti' });
  const sum = await apiCall(A.p, 'issue.summary');
  if (sum.tops[0].id !== it.id) fail('acil bildirim panoda en üstte değil');
  // Yönetici durumları sayfadan değiştirir
  await A.p.goto(BASE + '#/sorun/' + n1.id);
  await A.p.locator('#isDet .is-dcard').waitFor();
  await A.p.click('#isDet [data-act=is-stp][data-s=part]');
  await A.p.fill('[data-form=is-stf] [name=note]', 'Sensör siparişi verildi');
  await A.p.click('button[form=isStF]');
  await A.p.locator('#isDet .is-st', { hasText: 'Parça bekleniyor' }).waitFor();
  await A.p.click('#isDet [data-act=is-stp][data-s=fail]');
  await A.p.click('button[form=isStF]');
  await A.p.locator('#isDet .is-st', { hasText: 'Giderilemedi' }).waitFor();
  const cnt = (await apiCall(A.p, 'issue.summary')).counts;
  if (cnt.st.fail !== 1 || cnt.urgent !== 1) fail('sayılar: ' + JSON.stringify(cnt));
  const nM = (await apiCall(M.p, 'notif.list')).items.filter((x) => x.kind === 'issue' && /Giderilemedi|Parça bekleniyor/.test(x.title));
  if (nM.length < 2) fail('bildirene durum haberleri gitmedi: ' + nM.length);
  await A.p.goto(BASE + '#/');
  await A.p.locator('.is-board .is-chip.is-s-fail b', { hasText: '1' }).waitFor({ timeout: 10000 });
  await A.p.screenshot({ path: path.join(OUT, 'pro-3-pano.png') });
  // Malzeme: Sipariş verildi → Temin edilemedi; İptal arşive gider
  await apiCall(A.p, 'issue.status', { id: n2.id, status: 'part' });
  if ((await apiCall(A.p, 'issue.get', { id: n2.id })).item.label !== 'Sipariş verildi') fail('malzeme “part” adı yanlış');
  // Düzenleme: kategori değişir (malzeme → sorun "Diğer"), durum düzenlemeden İptal
  const ed = await apiCall(A.p, 'issue.edit', { id: n2.id, kind: 'sorun', title: 'Steril gazlı bez bitti', place: '', note: '', keep: [], keep_v: [], status: 'cancel', st_note: 'Yanlış birime yazıldı' });
  if (ed.item.kind !== 'sorun' || ed.item.status !== 'cancel' || !ed.item.closed || ed.item.label !== 'İptal edildi') fail('düzenleme: ' + JSON.stringify([ed.item.kind, ed.item.status, ed.item.label]));
  const lg = (await apiCall(A.p, 'issue.get', { id: n2.id })).item.log.map((l) => l.what).join(' | ');
  if (!/kategori: Diğer/.test(lg) || !/İptal edildi — Yanlış birime yazıldı/.test(lg)) fail('düzenleme geçmişi: ' + lg);
  step('Durumlar: Parça bekleniyor, Giderilemedi (bildirene haber), Sipariş verildi; düzenlemede kategori değişti ve İptal ile arşive geçti; acil panoda en üstte');

  // ---- 3) Tek sayfa ayrıntı, Doğrula, geri bildirim ----
  await B.p.goto(BASE + '#/sorun');
  await B.p.locator(`.is-card[data-id="${it.id}"]`).waitFor();
  await B.p.locator(`.is-card[data-id="${it.id}"] .is-who`).click(); // kartın boş yerine dokunma → ayrıntı sayfası
  await B.p.waitForFunction((id) => location.hash === '#/sorun/' + id, it.id);
  await B.p.locator('#isDet .is-dh', { hasText: 'B blok asansörü' }).waitFor();
  if (await B.p.locator('.overlay').count()) fail('ayrıntı hâlâ pencerede açılıyor');
  await B.p.click('#isDet .is-dbar [data-act=is-join]');
  await B.p.locator('#isDet .is-me.on').waitFor();
  await B.p.click('#isDet .is-dfb [data-act=is-fb][data-v=fixed]');
  await B.p.locator('#isDet .is-log', { hasText: 'Geri bildirim: düzelmiş görünüyor' }).waitFor();
  await B.p.screenshot({ path: path.join(OUT, 'pro-4-ayrinti.png'), fullPage: true });
  const fb2 = await apiErr(B.p, 'issue.fb', { id: it.id, v: 'still' });
  if (!/az önce/.test(fb2)) fail('10 dakika sınırı çalışmadı: ' + fb2);
  if (await apiErr(M.p, 'issue.fb', { id: it.id, v: 'fixed' }) === 'kabul') fail('bildiren kendine geri bildirim verdi');
  const nE = (await apiCall(M.p, 'notif.list')).items.filter((x) => x.kind === 'issue' && /Düzelmiş görünüyor/.test(x.title));
  if (!nE.length) fail('bildirene geri bildirim haberi gitmedi');
  // Geri tuşu listeye döner
  await B.p.click('#isDet [data-act=is-back]');
  await B.p.locator('#isBody .is-card').first().waitFor();
  step('Karta dokununca tek sayfa ayrıntı açılıyor (pencere yok); Doğrula ve “Düzelmiş” geri bildirimi bildirene gitti; 10 dk sınırı var');

  // ---- 4) Geçmiş silme ve yayıncı yetkisi ----
  if (await apiErr(M.p, 'issue.log.del', { id: it.id, all: true }) === 'kabul') fail('üye geçmişi sildi');
  await apiCall(A.p, 'admin.user.save', { id: burak.id, name: burak.name, email: burak.email, role: 'editor', status: 'active' });
  await B.p.reload(); await B.p.waitForFunction(() => typeof S !== 'undefined' && S.me);
  if (await apiErr(B.p, 'issue.log.del', { id: it.id, all: true }) === 'kabul') fail('yayıncı geçmişi sildi (yalnız birim yöneticisi silmeli)');
  const e3 = await apiErr(B.p, 'issue.edit', { id: n1.id, kind: asn.k, title: 'Ventilatör alarm veriyor (Y5)', place: 'Yoğun bakım 5', note: '', keep: [], keep_v: [] });
  if (e3 !== 'kabul') fail('yayıncı başkasının bildirimini düzenleyemedi: ' + e3);
  const tmpDel = await apiCall(M.p, 'issue.add', { kind: 'sorun', title: 'Silinecek deneme bildirimi' });
  const d3 = await apiErr(B.p, 'issue.delete', { id: tmpDel.id });
  if (d3 !== 'kabul') fail('yayıncı başkasının bildirimini silemedi: ' + d3);
  await A.p.goto(BASE + '#/sorun/' + it.id);
  await A.p.locator('#isDet .is-logx').first().waitFor();
  const before = await A.p.locator('#isDet .is-log > div').count();
  await A.p.locator('#isDet .is-logx').last().click();
  await A.p.waitForFunction((n) => document.querySelectorAll('#isDet .is-log > div').length === n - 1, before);
  await A.p.click('#isDet [data-act=is-log-all]');
  await A.p.click('.overlay [data-ok]');
  await A.p.locator('#isDet .is-log', { hasText: 'Geçmiş kaydı yok' }).waitFor();
  const still = (await apiCall(A.p, 'issue.get', { id: it.id })).item;
  if (!still || still.title !== it.title) fail('geçmiş silinince bildirim de gitti');
  step('Geçmiş: birim yöneticisi tek satırı ve tümünü sildi, bildirim duruyor; üye ve yayıncı silemiyor; yayıncı başkasının bildirimini düzenledi ve sildi');

  // ---- 5) Arşiv süzgeci ----
  await apiCall(A.p, 'issue.status', { id: old.id, status: 'done' });
  const all = await apiCall(A.p, 'issue.list', { view: 'done', month: 'all' });
  if (all.items.length < 2) fail('tüm aylar: ' + all.items.length);
  const onlyC = await apiCall(A.p, 'issue.list', { view: 'done', month: 'all', st: 'cancel' });
  if (!onlyC.items.length || onlyC.items.some((x) => x.status !== 'cancel')) fail('durum süzgeci');
  const onlyK = await apiCall(A.p, 'issue.list', { view: 'done', month: 'all', cat: tmpK });
  if (onlyK.items.length !== 1 || onlyK.items[0].id !== old.id) fail('kategori süzgeci: ' + onlyK.items.length);
  await A.p.goto(BASE + '#/sorun/arsiv');
  await A.p.locator('[data-change=is-acat]').waitFor();
  await A.p.selectOption('[data-change=is-month]', 'all');
  await A.p.locator('#isBody .is-card').first().waitFor();
  await A.p.selectOption('[data-change=is-acat]', 'sorun');
  await A.p.waitForFunction(() => [...document.querySelectorAll('#isBody .is-card')].length === 1);
  await A.p.screenshot({ path: path.join(OUT, 'pro-5-arsiv.png') });
  step('Arşiv: tüm aylar, kategori ve durum süzgeçleri çalışıyor');

  // ---- 6) Kullanıcı silinince bildirimleri kalır ----
  const bkp = (await apiCall(A.p, 'issue.list', { view: 'open' })).items.filter((x) => x.by_name === elif.name).length;
  const del = await apiErr(A.p, 'admin.user.delete', { id: elif.id });
  if (del !== 'kabul') fail('kişi silinemedi: ' + del);
  const after = (await apiCall(A.p, 'issue.list', { view: 'open' })).items.filter((x) => x.by_name === elif.name);
  if (after.length !== bkp || !bkp) fail(`silinen kişinin bildirimleri: ${bkp} → ${after.length}`);
  const raw = phpJson(`$t = nm_tenants()[0] ?? null; $p = $t ? nm_tenant_peek($t) : db(); echo json_encode($p->query("SELECT COUNT(*) FROM issues WHERE by_id = ${elif.id}")->fetchColumn());`);
  if (+raw !== 0) fail('silinen kişinin hesap bağı kalmış: ' + raw);
  step(`Kişi silindi; ${bkp} bildirimi adıyla duruyor, hesap bağı koptu`);

  // ---- 7) Kullanım istatistiği ----
  const ks = await apiCall(A.p, 'ku.stats', { days: 7 });
  const kb = ks.people.find((p) => p.name === burak.name);
  if (!kb || kb.opens < 1) fail('burak sayılmadı: ' + JSON.stringify(ks.people));
  const sec = ks.sections.find((x) => x.sec === 'Birim sorunları');
  if (!sec || sec.secs < 2) fail('bölüm süresi yok: ' + JSON.stringify(ks.sections));
  if (ks.people.some((p) => p.id === elif.id)) fail('silinen kişinin kullanım satırı kalmış');
  if (await apiErr(B.p, 'ku.stats', { days: 7 }) === 'kabul') fail('yayıncı kullanım istatistiğini gördü');
  await A.p.goto(BASE + '#/kullanim');
  await A.p.locator('.ku-tiles').waitFor();
  await A.p.locator('#kuTbl .ku-tr', { hasText: burak.name }).click();
  await A.p.locator('.overlay .ku-bars').waitFor();
  await A.p.screenshot({ path: path.join(OUT, 'pro-6-kullanim.png'), fullPage: true });
  await A.p.click('.overlay [data-act=close-modal]');
  const [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 15000 }), A.p.click('[data-act=ku-xlsx]')]);
  if (!/kullanim-.*\.xlsx/.test(dl.suggestedFilename())) fail('Excel adı: ' + dl.suggestedFilename());
  step('Kullanım istatistiği: kişi adıyla süre ve açılış, bölüm çubukları, kişi ayrıntısı, Excel; yayıncı göremiyor');

  // Sistem yöneticisi
  const SA_PW = 'SistemSifre123';
  let sa = phpJson(`echo json_encode(m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1') ?: null);`);
  if (!sa) {
    const r = await apiCall(A.p, 'sa.create', { name: 'Deneme Sistem', email: 'sistem@test.com', password: SA_PW, current: 'Sifre1234' });
    await apiCall(A.p, 'sa.create.confirm', { code: totpAt(r.secret, st30()) });
    sa = phpJson(`echo json_encode(m_one('SELECT id, email, totp_secret FROM superadmins WHERE totp_on = 1'));`);
  }
  const last = phpJson(`echo json_encode((int)m_setting('totp_last_${sa.id}', '0'));`);
  const SA = await ctx('sistem');
  await SA.p.goto(BASE);
  await apiCall(SA.p, 'sa.login', { email: sa.email, password: SA_PW });
  while (st30() + 1 <= last) await sleep(1000);
  await apiCall(SA.p, 'sa.totp', { code: totpAt(sa.totp_secret, st30() + 1) });
  await SA.p.goto(BASE + '#/sistem'); await SA.p.reload();
  await SA.p.evaluate(() => { location.hash = '#/sistem/kullanim'; });
  await SA.p.locator('#kuSaBody .ku-tr4').first().waitFor({ timeout: 10000 });
  const sk = await apiCall(SA.p, 'sa.ku', { days: 7 });
  if (!sk.hospitals.length || sk.total.opens < 1) fail('sistem toplamı: ' + JSON.stringify(sk.total));
  // Çok birimli tabanda ilk satır başka birim olabilir: Burak'ın birimini bul
  let bt = null;
  for (const u of sk.hospitals.flatMap((h) => h.units)) if ((await apiCall(SA.p, 'sa.ku', { days: 7, tkey: u.tkey })).people.some((x) => x.name === burak.name)) { bt = u.tkey; break; }
  if (bt === null) fail('kişinin kullanımı hiçbir birimde görünmüyor');
  await SA.p.locator(`#kuSaBody .ku-tr4[data-t="${bt}"]`).click();
  await SA.p.locator('.overlay #kuTbl .ku-tr', { hasText: burak.name }).waitFor();
  await SA.p.screenshot({ path: path.join(OUT, 'pro-7-sa-kullanim.png') });
  await SA.p.click('.overlay [data-act=close-modal]');
  if (await apiErr(A.p, 'sa.ku', { days: 7 }) === 'kabul') fail('birim yöneticisi sistem istatistiğini gördü');
  // Genel kategoriler: sistem yöneticisi ekler → birimde görünür
  await SA.p.evaluate(() => { SYS.pscope = 'g:0'; location.hash = '#/sistem/ortak/sorun'; });
  await SA.p.locator('#isSaBox [data-act=is-cats]').click();
  await SA.p.click('.overlay [data-c=add]');
  await SA.p.fill('[data-form=is-catf] [name=n]', 'Oksijen ve gaz');
  await SA.p.check('[data-form=is-catf] [name=t][value=ariza]', { force: true });
  await SA.p.click('[data-form=is-catf] button[type=submit]');
  await SA.p.locator('.is-catr', { hasText: 'Oksijen ve gaz' }).waitFor();
  const s2 = await apiCall(B.p, 'issue.summary');
  if (!s2.cats.some((x) => x.n === 'Oksijen ve gaz' && x.on)) fail('genel kategori birimde görünmüyor');
  if (await apiErr(A.p, 'sa.issue.cats', { op: 'reset' }) === 'kabul') fail('birim yöneticisi genel kategorileri değiştirdi');
  await apiCall(SA.p, 'sa.issue.cats', { op: 'reset' });
  step('Sistem yöneticisi: Kullanım sekmesinde hastane/birim toplamı ve birimin kişileri; genel kategori ekledi, birimde göründü');
} catch (e) {
  fail('hata: ' + (e && e.message ? e.message.split('\n').slice(0, 3).join(' | ') : e));
}
await browser.close();
console.log(errors.length ? `\n${errors.length} sorun:\n` + errors.join('\n') : '\nTÜM ADIMLAR GEÇTİ');
process.exit(errors.length ? 1 : 0);
