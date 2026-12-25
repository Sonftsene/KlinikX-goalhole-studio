// Birim sorunları + yayıncı duyuru bandı + iki adımlı doğrulama (5.9.4) — uydurma verilerle.
// e2e.mjs verisi üstünde çalışır (ayse yönetici, elif ve burak üye).
//   node e2e-sorun.mjs http://127.0.0.1:8241/ <çıktı klasörü>
// 1) Üye ana sayfadaki panodan arıza bildirir; sayaç düğmeleri ve en acil satır görünür.
// 2) Yönetici: "Doğrula", benzer bildirim önerisi, düzenleme, bildiren atama, durum (Serviste), kapatma (Kapatan), arşiv, yeniden açma, silme.
// 3) Yetki: üye başkasının bildirimini kapatamaz, bildiren atayamaz; kendi bildirimini düzenler.
// 4) Yayıncı (sorumlu) Yönetim › Duyuru bandı'nı düzenler; üye düzenleyemez.
// 5) İki adımlı doğrulama: kurulum, girişte kod, zorunlulukta kurulum ekranı, yönetici sıfırlaması.
import { createRequire } from 'node:module';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:8241/';
const OUT = process.argv[3] || '.';
const SITE = process.argv[4];
// İki adımlı doğrulama varsayılan kapalı (5.9.6): bu test için sistem yöneticisi ayarı “birime bırak”
const tfaMode = (m) => execFileSync('php', ['-r', `define('NM_ROOT_X', 1); require '${path.join(SITE, 'inc/bootstrap.php').replace(/\\/g, '/')}'; if (nm_multi()) m_q('INSERT OR REPLACE INTO m_settings (k, v) VALUES (?, ?)', ['tfa_mode', '${m}']);`], { encoding: 'utf8' });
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
}
const loggedIn = (p) => p.waitForFunction(() => typeof S !== 'undefined' && S.me, null, { timeout: 15000 });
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
const stepNow = () => Math.floor(Date.now() / 1000 / 30);

try {
  const A = await ctx('ayse', false); await login(A.p, 'ayse@test.com', 'Sifre1234'); await loggedIn(A.p);
  const M = await ctx('elif', true); await login(M.p, 'elif@test.com', 'YeniSifre99'); await loggedIn(M.p);
  const users = (await apiCall(A.p, 'admin.users')).users;
  const elif = users.find((u) => u.email === 'elif@test.com');
  const burak = users.find((u) => u.email === 'burak@test.com');

  // 1) Üye ana sayfadan bildirir
  await M.p.goto(BASE + '#/');
  await M.p.locator('.is-board').waitFor({ timeout: 15000 });
  await M.p.screenshot({ path: path.join(OUT, 'sorun-1-bos.png') });
  await M.p.click('.is-board [data-act=is-new]');
  await M.p.locator('[data-form=is-save]').waitFor();
  if (await M.p.locator('[data-form=is-save] [name=by_id]').count()) fail('üyeye "Bildiren" seçimi görünüyor');
  await M.p.check('[data-form=is-save] .is-kd input[value=ariza]', { force: true });
  await M.p.fill('[data-form=is-save] [name=title]', 'Defibrilatör şarj olmuyor');
  await M.p.fill('[data-form=is-save] [name=place]', 'Yatak 3');
  // Fotoğraf: galeriden (ekran görüntüsü dosyası) — tarayıcıda küçültülüp önizlenir
  await M.p.locator('[data-form=is-save] input[data-change=is-ph-add]:not([capture])').setInputFiles(path.join(OUT, 'sorun-1-bos.png'));
  await M.p.locator('#isPh .is-th img').waitFor({ timeout: 8000 });
  if (!(await M.p.locator('[data-form=is-save] input[type=file][capture=environment]').count())) fail('kamera ile çekme düğmesi yok');
  await M.p.screenshot({ path: path.join(OUT, 'sorun-0-form.png') });
  await M.p.click('button[form=isSaveF]');
  await M.p.locator('.is-board .is-chip.is-s-open b', { hasText: '1' }).waitFor({ timeout: 10000 });
  await M.p.locator('.is-board .is-top', { hasText: 'Defibrilatör şarj olmuyor' }).filter({ hasText: 'Yatak 3' }).waitFor(); // 5.9.9: yer ayrı rozet
  const h = await M.p.locator('.is-board').boundingBox();
  if (h.height > 170) fail(`ana sayfa panosu çok yüksek: ${Math.round(h.height)} px`);
  await M.p.screenshot({ path: path.join(OUT, 'sorun-2-pano.png') });
  step(`Üye ana sayfadan arıza bildirdi; pano ${Math.round(h.height)} px, sayaç ve en acil satır görünüyor`);

  // 2) Yönetici: takip sayfası
  await A.p.goto(BASE + '#/sorun');
  const card = A.p.locator('.is-card', { hasText: 'Defibrilatör şarj olmuyor' });
  await card.waitFor();
  const it0 = (await apiCall(A.p, 'issue.list', { view: 'open' })).items.find((x) => x.title === 'Defibrilatör şarj olmuyor');
  if (it0.by_name !== 'Elif Şahin' && !it0.by_name.startsWith('Elif')) fail('bildiren adı yanlış: ' + it0.by_name);
  await card.locator('[data-act=is-join]').click();
  await A.p.locator('.is-card[data-id="' + it0.id + '"] .is-me.on b', { hasText: '1' }).waitFor();
  step('Yönetici “Doğrula”ya dokundu (sayı 1)');
  // Fotoğraf kartta görünüyor, büyütülüyor; giriş yapmamış kişi göremez
  const th = A.p.locator(`.is-card[data-id="${it0.id}"] .is-th img`);
  await th.waitFor();
  await A.p.waitForFunction((id) => { const i = document.querySelector(`.is-card[data-id="${id}"] .is-th img`); return i && i.complete && i.naturalWidth > 0; }, it0.id, { timeout: 8000 });
  await A.p.locator(`.is-card[data-id="${it0.id}"] [data-act=is-photo]`).click();
  await A.p.locator('.is-big img').waitFor();
  await A.p.click('.overlay [data-act=close-modal]');
  const purl = it0.photos[0].url;
  const anon = await browser.newContext(); const ar = await anon.request.get(BASE + purl); await anon.close();
  if (ar.status() !== 404) fail('giriş yapmamış kişi fotoğrafı açabildi: ' + ar.status());
  step('Fotoğraf kartta görünüyor ve büyütülüyor; giriş yapmamış kişiye kapalı');
  // Benzer bildirim önerisi
  await A.p.click('.is-newbig[data-act=is-new]');
  await A.p.fill('[data-form=is-save] [name=title]', 'defibrilatör bozuk');
  await A.p.locator('#isSim .is-sim', { hasText: 'Defibrilatör şarj olmuyor' }).waitFor({ timeout: 8000 });
  step('Yazarken benzer açık bildirim öneriliyor');
  // Bildiren atama: burak adına eksik malzeme
  await A.p.check('[data-form=is-save] .is-kd input[value=malzeme]', { force: true });
  await A.p.fill('[data-form=is-save] [name=title]', '10 cc enjektör stoğu bitti');
  await A.p.selectOption('[data-form=is-save] [name=by_id]', String(burak.id));
  await A.p.click('button[form=isSaveF]');
  const c2 = A.p.locator('.is-card', { hasText: '10 cc enjektör stoğu bitti' });
  await c2.waitFor();
  if (!(await c2.locator('.is-who').first().innerText()).includes(burak.name)) fail('atanan bildiren yazmıyor');
  step('Yönetici bildireni atadı (' + burak.name + ' adına eksik malzeme)');
  // Düzenleme
  const id2 = (await apiCall(A.p, 'issue.list', { view: 'open' })).items.find((x) => x.title.startsWith('10 cc')).id;
  await c2.locator('[data-act=is-menu]').click();
  await A.p.click('.menu [data-mi=e]');
  await A.p.fill('[data-form=is-save] [name=title]', '10 cc enjektör stoğu bitti (depo)');
  await A.p.click('button[form=isSaveF]');
  await A.p.locator('.is-card', { hasText: '10 cc enjektör stoğu bitti (depo)' }).waitFor();
  step('Bildirim düzenlendi');
  // Durum: Temin bekliyor → sayaç
  await A.p.locator(`.is-card[data-id="${id2}"] [data-act=is-sto]`).click();
  await A.p.click('.overlay [data-st=wait]');
  await A.p.click('button[form=isStF]');
  await A.p.locator(`.is-card[data-id="${id2}"] .is-st`, { hasText: 'Temin bekliyor' }).waitFor();
  const cnt = (await apiCall(A.p, 'issue.summary')).counts;
  if (cnt.st.wait !== 1 || cnt.st.open !== 1 || cnt.cats.ariza !== 1 || cnt.cats.malzeme !== 1) fail('sayılar yanlış: ' + JSON.stringify(cnt));
  step('Durum “Temin bekliyor”; sayılar doğru (yeni 1, işlemde 1; arıza 1, malzeme 1)');
  // Kapatma
  await A.p.locator(`.is-card[data-id="${id2}"] [data-act=is-stp][data-s=done]`).click();
  await A.p.fill('[data-form=is-stf] [name=note]', 'Depodan 2 kutu geldi');
  await A.p.click('button[form=isStF]');
  await A.p.locator(`.is-card[data-id="${id2}"]`).waitFor({ state: 'detached' });
  await A.p.goto(BASE + '#/sorun/arsiv');
  const arc = A.p.locator('.is-card', { hasText: '10 cc enjektör stoğu bitti (depo)' });
  await arc.waitFor();
  const at = await arc.innerText();
  if (!at.includes('Kapatan') || !at.includes('Temin edildi') || !at.includes('Depodan 2 kutu geldi')) fail('arşiv kartı eksik: ' + at.replace(/\s+/g, ' '));
  if (/Çözen/.test(await A.p.locator('#isBody').innerText())) fail('“Çözen” kelimesi hâlâ var');
  await A.p.screenshot({ path: path.join(OUT, 'sorun-3-arsiv.png') });
  step('Kapatıldı; arşivde “Temin edildi · Kapatan” ve not görünüyor');
  // Excel
  const [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 15000 }), A.p.click('[data-act=is-xlsx]')]);
  if (!/birim-sorunlari-\d{4}-\d{2}\.xlsx/.test(dl.suggestedFilename())) fail('Excel adı: ' + dl.suggestedFilename());
  step('Arşiv Excel’e aktarıldı');
  // Yeniden aç ve sil
  await arc.locator('[data-act=is-stp][data-s=open]').click();
  await A.p.click('button[form=isStF]');
  await A.p.waitForFunction((id) => !document.querySelector(`.is-card[data-id="${id}"]`), id2);
  const del = await apiErr(A.p, 'issue.delete', { id: id2 });
  if (del !== 'kabul') fail('silinemedi: ' + del);
  const log = (await apiCall(A.p, 'issue.get', { id: it0.id })).item.log.map((l) => l.what);
  if (!log.some((w) => w.startsWith('Doğruladı'))) fail('geçmişte “Doğruladı” yok');
  step('Yeniden açıldı ve silindi; geçmiş kayıtları tutuluyor');

  // 3) Yetkiler
  const mine = await apiCall(A.p, 'issue.add', { kind: 'sorun', title: 'Hemşire odası kliması çalışmıyor' });
  if (await apiErr(M.p, 'issue.status', { id: mine.id, status: 'done' }) === 'kabul') fail('üye başkasının bildirimini kapattı');
  if (await apiErr(M.p, 'issue.delete', { id: mine.id }) === 'kabul') fail('üye başkasının bildirimini sildi');
  if (await apiErr(M.p, 'issue.add', { kind: 'sorun', title: 'Deneme sorunu', by_id: burak.id }) === 'kabul') fail('üye bildiren atadı');
  const e1 = await apiErr(M.p, 'issue.edit', { id: it0.id, title: 'Defibrilatör şarj olmuyor (kablo)', kind: 'ariza', place: 'Yatak 3', keep: [] });
  const g1 = (await apiCall(M.p, 'issue.get', { id: it0.id })).item;
  if (g1.photos.length) fail('düzenlemede çıkarılan fotoğraf kaldı');
  const gone = await A.p.request.get(BASE + purl);
  if (gone.status() !== 404) fail('çıkarılan fotoğraf dosyası hâlâ açılıyor: ' + gone.status());
  if (e1 !== 'kabul') fail('üye kendi bildirimini düzenleyemedi: ' + e1);
  step('Üye: başkasınınkini kapatamaz/silemez, bildiren atayamaz; kendi bildirimini düzenler');
  // Kapanınca bildirene haber
  await apiCall(A.p, 'issue.status', { id: it0.id, status: 'done', note: 'Teknik servis kartı değiştirdi' });
  const nl = await apiCall(M.p, 'notif.list');
  if (!nl.items.some((n) => n.kind === 'issue' && /Çözüldü/.test(n.title))) fail('bildirene kapanış bildirimi gitmedi');
  const al = await apiCall(A.p, 'notif.list');
  if (!al.items.some((n) => n.kind === 'issue' && /Cihaz arızası bildirildi/.test(n.title))) fail('yöneticiye yeni bildirim gitmedi');
  step('Yeni bildirim yöneticiye, kapanış bildirene gitti (varsayılan ayar)');
  // Yönetici bildirimleri kapatır: yeni kayıt ve kapanış kimseye gitmez
  await A.p.goto(BASE + '#/sorun');
  await A.p.locator('#isCfgBtn:not(.hidden)').click();
  await A.p.check('[data-form=is-cfg] input[name=new][value=none]', { force: true });
  await A.p.uncheck('[data-form=is-cfg] input[name=close]', { force: true });
  await A.p.click('button[form=isCfgF]');
  await A.p.waitForFunction(() => IS.ntf && IS.ntf.new === 'none' && !IS.ntf.close);
  const before = (await apiCall(A.p, 'notif.list')).items.filter((n) => n.kind === 'issue').length;
  const q1 = await apiCall(M.p, 'issue.add', { kind: 'malzeme', title: 'Eldiven (M) bitti' });
  await apiCall(A.p, 'issue.status', { id: q1.id, status: 'done' });
  const after = (await apiCall(A.p, 'notif.list')).items.filter((n) => n.kind === 'issue').length;
  const mAfter = (await apiCall(M.p, 'notif.list')).items.filter((n) => n.kind === 'issue' && /Eldiven/.test(n.title)).length;
  if (after !== before || mAfter) fail(`ayar kapalıyken bildirim gitti (yönetici ${before}→${after}, bildiren ${mAfter})`);
  if (await apiErr(M.p, 'issue.cfg', { new: 'all', close: true }) === 'kabul') fail('üye bildirim ayarını değiştirdi');
  const cats = (await apiCall(M.p, 'notif.prefs.get')).cats.map((c) => c.key);
  if (!cats.includes('sorun')) fail('kişisel bildirim ayarlarında “Birim sorunları” yok');
  await apiCall(A.p, 'issue.cfg', { new: 'staff', close: true });
  step('Yönetici “Kimseye” seçince bildirim gitmedi; kişisel ayarlarda “Birim sorunları” kategorisi var');

  // 4) Yayıncı duyuru bandı
  if (await apiErr(M.p, 'banner.save', { banner_on: true, banner_text: 'Üye duyurusu' }) === 'kabul') fail('üye duyuru bandını değiştirdi');
  await apiCall(A.p, 'admin.user.save', { id: elif.id, name: elif.name, email: elif.email, role: 'editor', status: 'active' });
  // 5.12.2: “İçerik ekleme: Kullanır” rolü duran sorumlu bandı yayımlayamaz; rol kalkınca yayımlar
  if (elif.role_id && await apiErr(M.p, 'banner.save', { banner_on: true, banner_text: 'Öneri rolü' }) === 'kabul') fail('içeriği onaya düşen sorumlu bandı değiştirdi');
  await apiCall(A.p, 'roles.assign', { user_id: elif.id, role_id: null });
  await M.p.reload(); await loggedIn(M.p);
  await M.p.goto(BASE + '#/yonetim/duyuru');
  await M.p.locator('[data-form=banner-save] [name=banner_text]').waitFor({ timeout: 10000 });
  await M.p.fill('[data-form=banner-save] [name=banner_text]', 'Yarın 10:00 yangın tatbikatı');
  const on = M.p.locator('[data-form=banner-save] [name=banner_on]');
  if (!(await on.isChecked())) await on.check({ force: true });
  await M.p.click('[data-form=banner-save] button[type=submit]');
  await M.p.locator('.banner, #banner, [class*=banner]', { hasText: 'Yarın 10:00 yangın tatbikatı' }).first().waitFor({ timeout: 8000 });
  step('Yayıncı Yönetim › Duyuru bandı’nı düzenledi; üye düzenleyemiyor');

  // 5) İki adımlı doğrulama (yönetici)
  tfaMode('unit'); await A.p.reload(); await loggedIn(A.p);
  const st = await apiCall(A.p, 'me.tfa.start');
  await apiCall(A.p, 'me.tfa.confirm', { code: totpAt(st.secret, stepNow()) });
  await A.p.goto(BASE + '#/profil/guvenlik'); await A.p.reload(); await loggedIn(A.p);
  await A.p.locator('#tfaBox .badge', { hasText: 'Açık' }).waitFor({ timeout: 10000 });
  await apiCall(A.p, 'auth.logout').catch(() => {});
  const A2 = await ctx('ayse2', false);
  await login(A2.p, 'ayse@test.com', 'Sifre1234');
  await A2.p.locator('[data-form=tfa-login]').waitFor({ timeout: 10000 });
  await A2.p.fill('[data-form=tfa-login] [name=code]', '000000');
  await A2.p.click('[data-form=tfa-login] button[type=submit]');
  await A2.p.locator('[data-form=tfa-login] [data-err]:not(.hidden)').waitFor();
  await A2.p.fill('[data-form=tfa-login] [name=code]', totpAt(st.secret, stepNow() + 1));
  await A2.p.click('[data-form=tfa-login] button[type=submit]');
  await loggedIn(A2.p);
  await A2.p.screenshot({ path: path.join(OUT, 'tfa-giris.png') });
  step('Yönetici iki adımlı doğrulamayı açtı; girişte yanlış kod reddedildi, doğru kodla girdi');
  // Zorunluluk: sorumlu (elif) kurmadan devam edemez
  const pol = await apiCall(A2.p, 'tfa.policy', { on: true });
  if (!pol.on || pol.without < 1) fail('zorunluluk durumu: ' + JSON.stringify(pol));
  if (await apiErr(M.p, 'issue.list', { view: 'open' }) === 'kabul') fail('kodu kurmamış sorumlu işlem yapabildi');
  await M.p.reload();
  await M.p.locator('[data-form=tfa-force]').waitFor({ timeout: 10000 });
  await M.p.screenshot({ path: path.join(OUT, 'tfa-zorunlu.png') });
  const ms = await M.p.evaluate(() => api('me.tfa.start'));
  void ms;
  // Ekrandaki anahtar (kurulum ekranı kendi anahtarını üretti): kopyala düğmesindeki değer
  const key = await M.p.locator('[data-act=tfa-copy]').getAttribute('data-k');
  await M.p.fill('[data-form=tfa-force] [name=code]', totpAt(key, stepNow()));
  await M.p.click('[data-form=tfa-force] button[type=submit]');
  // me.tfa.start yeniden çağrıldığı için ekrandaki anahtar eskidi: hata bekleniyor, ekranı yenileyip tekrar
  await M.p.waitForTimeout(800);
  if (await M.p.locator('[data-form=tfa-force]').count()) {
    await M.p.reload();
    await M.p.locator('[data-form=tfa-force]').waitFor();
    const key2 = await M.p.locator('[data-act=tfa-copy]').getAttribute('data-k');
    await M.p.fill('[data-form=tfa-force] [name=code]', totpAt(key2, stepNow()));
    await M.p.click('[data-form=tfa-force] button[type=submit]');
  }
  await M.p.locator('#app .sidebar, #sidebar, .bottom-nav').first().waitFor({ timeout: 10000 });
  step('Zorunlulukta sorumlu önce kurulum ekranını gördü, kurunca uygulamaya geçti');
  // Yönetici sıfırlar; zorunluluk kapanır
  const r1 = await apiErr(A2.p, 'admin.tfa.reset', { id: elif.id });
  if (r1 !== 'kabul') fail('sıfırlanamadı: ' + r1);
  await apiCall(A2.p, 'tfa.policy', { on: false });
  const off = await apiErr(A2.p, 'me.tfa.off', { password: 'Sifre1234' });
  if (off !== 'kabul') fail('kapatılamadı: ' + off);
  step('Yönetici kişinin kodunu sıfırladı; zorunluluk ve kendi kodu kapatıldı');
} catch (e) {
  fail('hata: ' + (e && e.message ? e.message.split('\n')[0] : e));
}
try { tfaMode('off'); } catch (e) { /* */ }
await browser.close();
console.log(errors.length ? `\n${errors.length} sorun:\n` + errors.join('\n') : '\nTÜM ADIMLAR GEÇTİ');
process.exit(errors.length ? 1 : 0);
