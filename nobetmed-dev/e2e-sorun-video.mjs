// Birim sorunlarında video (5.9.10) — uydurma verilerle.
//   node e2e-sorun-video.mjs http://127.0.0.1:8241/ <çıktı klasörü> <site klasörü> <video klasörü: kisa.webm, buyuk.mp4, sahte.mp4, cok-buyuk.mp4>
// - Sistem yöneticisi boyut sınırını seçer (Site ve yedek); 0 = kapalı
// - Galeriden video: seçilir seçilmez parça parça yüklenir, kalite korunur (dosya aynen saklanır); sınırı aşan seçilemez; video olmayan reddedilir
// - Oynatma parça isteğiyle (206); düzenlemede çıkarılan, silmede tüm videolar diskten silinir
// - Durumu yalnız bildiren, yayıncı ve yönetici değiştirir (var olan kural); başkasının yüklediği video kullanılamaz
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://127.0.0.1:8241/';
const OUT = process.argv[3] || '.';
const SITE = process.argv[4];
const MED = process.argv[5];
const errors = [];
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const step = (s) => console.log('✓', s);
const fail = (s) => { errors.push(s); console.log('✗', s); };
async function ctx(tag, mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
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
const med = (f) => path.join(MED, f);
/** Birimin sorun klasöründeki dosyanın boyutu (yoksa 0); veri klasöründe aranır */
function diskSize(f) {
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const q = path.join(d, e.name); if (e.isDirectory()) { const r = walk(q); if (r) return r; } else if (e.name === f && path.basename(d) === 'sorun') return q; } return null; };
  const q = walk(path.join(SITE, 'data')); return q ? fs.statSync(q).size : 0;
}
/** Sayfada uploadFile ile yükler (Bildir penceresi dışında, API denemeleri için) */
const upload = (p, file) => p.evaluate(async ([name, b64]) => { const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); return (await uploadFile(new File([bin], name, { type: 'video/mp4' }))).id; }, [path.basename(file), fs.readFileSync(file).toString('base64')]);

try {
  // ---- Sistem yöneticisi: sınır 50 MB ----
  const A = await ctx('ayse'); await login(A.p, 'ayse@test.com', 'Sifre1234');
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
  while (st30() + 1 <= last) await new Promise((r) => setTimeout(r, 1000));
  await apiCall(SA.p, 'sa.totp', { code: totpAt(sa.totp_secret, st30() + 1) });
  await SA.p.goto(BASE + '#/sistem'); await SA.p.reload();
  await SA.p.click('[data-act=sys-tab][data-t=site]');
  await SA.p.locator('#isSaBox [name=mb]').waitFor({ timeout: 10000 });
  if (await SA.p.locator('#isSaBox [name=mb]').inputValue() !== '200') fail('varsayılan video sınırı 200 değil');
  await SA.p.selectOption('#isSaBox [name=mb]', '50');
  await SA.p.click('#isSaBox button[type=submit]');
  await SA.p.waitForFunction(() => [...document.querySelectorAll('.toast')].some((t) => /50 MB/.test(t.textContent)), null, { timeout: 8000 });
  await SA.p.screenshot({ path: path.join(OUT, 'video-sa.png') });
  step('sistem yöneticisi video sınırını 50 MB yaptı (varsayılan 200)');

  // ---- Üye: galeriden iki video ----
  const M = await ctx('elif', true); await login(M.p, 'elif@test.com', 'YeniSifre99');
  await M.p.goto(BASE + '#/sorun');
  await M.p.locator('#isTabs .is-tab').first().waitFor();
  await M.p.click('.page-head [data-act=is-new]');
  await M.p.locator('[data-change=is-vd-add]').waitFor({ state: 'attached' });
  if (!/50 MB/.test(await M.p.locator('#isSaveF').innerText())) fail('formda sınır yazmıyor');
  await M.p.setInputFiles('[data-change=is-vd-add]', med('cok-buyuk.mp4'));
  await M.p.waitForFunction(() => [...document.querySelectorAll('.toast')].some((t) => /en fazla 50 MB/.test(t.textContent)), null, { timeout: 8000 });
  if (await M.p.locator('#isVd .is-vd').count()) fail('sınırı aşan video listeye girdi');
  await M.p.setInputFiles('[data-change=is-vd-add]', med('buyuk.mp4'));
  await M.p.setInputFiles('[data-change=is-vd-add]', med('kisa.webm'));
  await M.p.fill('[data-form=is-save] [name=title]', 'Aspiratör sesli çalışıyor');
  await M.p.fill('[data-form=is-save] [name=place]', 'Yatak 4');
  if (await M.p.locator('.is-upv').isVisible()) fail('2 videodan sonra ekleme düğmesi görünüyor');
  await M.p.screenshot({ path: path.join(OUT, 'video-form.png') });
  await M.p.click('.modal button[type=submit]'); // yükleme sürüyorsa bitince kaydeder
  await M.p.waitForFunction(() => [...document.querySelectorAll('.toast')].some((t) => /Bildirildi/.test(t.textContent)), null, { timeout: 60000 });
  const list = await apiCall(M.p, 'issue.list', { view: 'open' });
  const it = list.items.find((x) => x.title === 'Aspiratör sesli çalışıyor');
  if (!it || it.videos.length !== 2) fail('kayıtta 2 video yok: ' + JSON.stringify(it && it.videos));
  const big = it.videos.find((v) => v.size === fs.statSync(med('buyuk.mp4')).size);
  if (!big) fail('büyük video boyutu değişti (kalite korunmalı): ' + JSON.stringify(it.videos));
  const onDisk = it.videos.map((v) => diskSize(v.f));
  if (onDisk[0] !== it.videos[0].size || onDisk[1] !== it.videos[1].size) fail('diskteki dosyalar: ' + onDisk);
  step('galeriden iki video seçildi, parça parça yüklendi (5 MB dosya baytı baytına aynı); 50 MB’ı aşan seçilemedi; 2’den sonra düğme gizlendi');

  // Oynatma: parça isteği ve oynatıcı
  const rng = await M.p.evaluate(async (u) => { const r = await fetch(u, { headers: { Range: 'bytes=0-99' } }); return [r.status, r.headers.get('content-range'), (await r.arrayBuffer()).byteLength]; }, big.url);
  if (rng[0] !== 206 || !/^bytes 0-99\//.test(rng[1] || '') || rng[2] !== 100) fail('parça isteği: ' + rng);
  await M.p.goto(BASE + '#/sorun/' + it.id);
  await M.p.locator('.overlay .is-vt').first().waitFor({ timeout: 10000 });
  const webmI = it.videos.findIndex((v) => /\.webm$/.test(v.f));
  await M.p.locator(`.overlay .is-vt[data-i="${webmI}"]`).click();
  await M.p.waitForFunction(() => { const v = document.querySelector('.is-big video'); return v && v.readyState >= 1 && v.duration > 1; }, null, { timeout: 15000 });
  step('video parça isteğiyle (206) geliyor; bildirimden açınca oynatıcıda oynuyor');
  await M.p.keyboard.press('Escape'); await M.p.keyboard.press('Escape');

  // Video olmayan dosya
  const fakeId = await upload(M.p, med('sahte.mp4'));
  const e1 = await apiErr(M.p, 'issue.add', { kind: 'ariza', title: 'Sahte video denemesi', videos: [fakeId] });
  if (!/MP4, MOV ya da WEBM/.test(e1)) fail('video olmayan dosya: ' + e1);
  const left = (await apiCall(M.p, 'issue.list', { view: 'open' })).items.filter((x) => x.title === 'Sahte video denemesi').length;
  if (left) fail('reddedilen bildirim kaydedildi');
  step('video olmayan dosya reddedildi; bildirim yarım kaydedilmedi');

  // Başkasının yüklediği video, durum yetkisi (var olan kural)
  const B = await ctx('burak'); await login(B.p, 'burak@test.com', 'Sifre1234');
  const elifUp = await upload(M.p, med('kisa.webm'));
  const e2 = await apiErr(B.p, 'issue.add', { kind: 'ariza', title: 'Başkasının videosu', videos: [elifUp] });
  if (!/Video bulunamadı/.test(e2)) fail('başkasının videosu kullanıldı: ' + e2);
  for (const st of ['wait', 'done']) {
    const e = await apiErr(B.p, 'issue.status', { id: it.id, status: st });
    if (e === 'kabul') fail(`üye başkasının bildirimini “${st}” yaptı`);
  }
  await B.p.goto(BASE + '#/sorun');
  await B.p.locator(`.is-card[data-id="${it.id}"]`).waitFor();
  if (await B.p.locator(`.is-card[data-id="${it.id}"] .is-acts`).count()) fail('üyede başkasının bildiriminde durum düğmeleri var');
  step('üye başkasının bildiriminde “Serviste” / “Çözüldü” yapamıyor, düğmeleri görmüyor; başkasının yüklediği video kullanılamıyor');

  // Düzenle: bir videoyu çıkar → diskten silinir; sil → hepsi silinir
  const keepOne = it.videos[0].f, dropOne = it.videos[1].f;
  const r3 = await apiCall(M.p, 'issue.edit', { id: it.id, kind: 'ariza', title: it.title, place: it.place, note: '', keep: [], keep_v: [keepOne] });
  if (r3.item.videos.length !== 1) fail('düzenlemede video çıkarılmadı');
  const gone1 = diskSize(dropOne) > 0;
  if (gone1) fail('çıkarılan video diskte kaldı');
  await apiCall(M.p, 'issue.delete', { id: it.id });
  const gone2 = diskSize(keepOne) > 0;
  if (gone2) fail('silinen bildirimin videosu diskte kaldı');
  step('düzenlemede çıkarılan video ve silinen bildirimin videosu diskten silindi');

  // Kapalı
  await apiCall(SA.p, 'sa.issue.video', { mb: 0 });
  await M.p.goto(BASE + '#/sorun'); await M.p.reload(); await M.p.waitForFunction(() => S.me);
  await M.p.locator('.page-head [data-act=is-new]').click();
  await M.p.locator('#isSaveF').waitFor();
  if (await M.p.locator('[data-change=is-vd-add]').count()) fail('kapalıyken video düğmesi var');
  const up2 = await upload(M.p, med('kisa.webm'));
  if (!/kapatıldı/.test(await apiErr(M.p, 'issue.add', { kind: 'ariza', title: 'Kapalıyken video', videos: [up2] }))) fail('kapalıyken video kabul edildi');
  await apiCall(SA.p, 'sa.issue.video', { mb: 200 });
  step('sistem yöneticisi kapatınca video düğmesi kalktı, sunucu da kabul etmedi (200 MB’a geri alındı)');
} catch (e) {
  fail('hata: ' + (e && e.message ? e.message.split('\n')[0] : e));
}
await browser.close();
console.log(errors.length ? `\n${errors.length} sorun:\n` + errors.join('\n') : '\nTÜM ADIMLAR GEÇTİ');
process.exit(errors.length ? 1 : 0);
