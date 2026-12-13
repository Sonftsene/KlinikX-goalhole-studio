// Önizleme görüntüleri: fotoğraflı ve videolu birim sorunu bildirimleri (uydurma verilerle; test değil, ekran görüntüsü üretir).
//   node onizleme-sorun.mjs http://127.0.0.1:8241/ <çıktı klasörü> <site klasörü> <medya klasörü: foto-monitor.jpg, foto-raf.jpg, ornek-video.webm>
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [BASE, OUT, , MED] = process.argv.slice(2);
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
async function ctx(mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 900 } });
  await c.addInitScript(() => { try { localStorage.setItem('nm-tour', 'done'); } catch (e) { /* */ } });
  return { c, p: await c.newPage() };
}
async function login(p, email, pw) {
  await p.goto(BASE);
  await p.fill('[data-form=login] [name=email]', email);
  await p.fill('[data-form=login] [name=password]', pw);
  await p.click('[data-form=login] button[type=submit]');
  await p.waitForFunction(() => typeof S !== 'undefined' && S.me, null, { timeout: 15000 });
}
const apiCall = (p, a, d = {}) => p.evaluate(([x, y]) => api(x, y), [a, d]);
const dataUrl = (f) => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(MED, f)).toString('base64');
const upload = (p, f) => p.evaluate(async ([name, b64]) => { const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); return (await uploadFile(new File([bin], name, { type: 'video/webm' }))).id; }, [f, fs.readFileSync(path.join(MED, f)).toString('base64')]);
const shot = async (p, name, opts = {}) => { try { await p.mouse.move(1, 1); } catch (e) { /* */ } await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, name), ...opts }); console.log('görüntü', name); };

const M = await ctx(true); await login(M.p, 'elif@test.com', 'YeniSifre99');
// Bildirimler (en acil önce arıza): fotoğraf + video, yalnız fotoğraf, temin bekliyor, sorun
const vid = await upload(M.p, 'ornek-video.webm');
await apiCall(M.p, 'issue.add', { kind: 'malzeme', title: 'Serum seti (yetişkin) azaldı', place: 'Malzeme odası', note: 'Depoya istek yazıldı, 2 koli bekleniyor', status: 'wait', photos: [dataUrl('foto-raf.jpg')] });
await apiCall(M.p, 'issue.add', { kind: 'sorun', title: 'Hemşire çağrı zili ses vermiyor', place: 'Oda 4' });
await apiCall(M.p, 'issue.add', { kind: 'ariza', title: 'Serum askısının tekerleği kırık', place: 'Yatak 7', note: 'Askı devrilebilir, kenara çekildi' });
await apiCall(M.p, 'issue.add', { kind: 'ariza', title: 'Monitör kablosu kopuk', place: 'Yatak 5', note: 'Ekran gidip geliyor, EKG kesiliyor', photos: [dataUrl('foto-monitor.jpg')], videos: [vid] });
const B = await ctx(true); await login(B.p, 'burak@test.com', 'Sifre1234');
const it = (await apiCall(B.p, 'issue.list', { view: 'open' })).items.find((x) => x.title === 'Monitör kablosu kopuk');
await apiCall(B.p, 'issue.join', { id: it.id });
await B.c.close();

// Telefon: ana sayfa, birim sorunları, ayrıntı, video
await M.p.goto(BASE + '#/'); await M.p.reload(); await M.p.locator('.home-ext-sorun .is-top').first().waitFor();
await M.p.evaluate(() => { const b = document.querySelector('.home-ext-sorun'); window.scrollTo(0, b.getBoundingClientRect().top + scrollY - 160); });
await shot(M.p, 'tel-1-anasayfa.png');
await M.p.goto(BASE + '#/sorun'); await M.p.locator('.is-card').first().waitFor();
await M.p.locator('.is-card .is-th img').first().waitFor();
await shot(M.p, 'tel-2-sorunlar.png');
await M.p.evaluate(() => window.scrollTo(0, 420));
await shot(M.p, 'tel-3-sorunlar-asagi.png');
await M.p.goto(BASE + '#/sorun/' + it.id); await M.p.locator('.overlay .is-card').waitFor();
await shot(M.p, 'tel-4-ayrinti.png');
await M.p.locator('.overlay .is-th img').first().click(); await M.p.locator('.is-big img').waitFor();
await shot(M.p, 'tel-5-foto.png');
await M.p.keyboard.press('Escape');
await M.p.locator('.overlay .is-vt').first().click();
await M.p.waitForFunction(() => { const v = document.querySelector('.dpv video'); return v && v.readyState >= 2; }, null, { timeout: 15000 });
await M.p.evaluate(() => { const v = document.querySelector('.dpv video'); v.pause(); v.currentTime = 0; document.querySelector('.dpv .dp').classList.remove('started'); });
await shot(M.p, 'tel-6-video-acilis.png');
await M.p.evaluate(() => { const v = document.querySelector('.dpv video'); v.currentTime = 2.6; document.querySelector('.dpv .dp').classList.add('started'); });
await M.p.waitForTimeout(500);
await shot(M.p, 'tel-7-video-oynarken.png');
await M.p.goBack(); await M.p.waitForTimeout(500);
await shot(M.p, 'tel-8-geri-tusu.png');
await M.p.keyboard.press('Escape');
await M.p.goto(BASE + '#/sorun'); await M.p.waitForTimeout(400);
await M.p.evaluate(() => window.scrollTo(0, 420));
await M.p.waitForTimeout(1500);
await M.p.locator('.is-vt').first().scrollIntoViewIfNeeded(); await M.p.evaluate(() => window.scrollBy(0, 120));
await shot(M.p, 'tel-3-sorunlar-asagi.png');

// Masaüstü
const D = await ctx(false); await login(D.p, 'ayse@test.com', 'Sifre1234');
await D.p.goto(BASE + '#/'); await D.p.locator('.home-ext-sorun .is-top').first().waitFor();
await shot(D.p, 'masa-1-anasayfa.png');
await D.p.goto(BASE + '#/sorun'); await D.p.locator('.is-card .is-th img').first().waitFor();
await shot(D.p, 'masa-2-sorunlar.png');
await D.p.locator('.is-vt').first().click();
await D.p.waitForFunction(() => { const v = document.querySelector('.dpv video'); return v && v.readyState >= 2; }, null, { timeout: 15000 });
await D.p.evaluate(() => { const v = document.querySelector('.dpv video'); v.pause(); v.currentTime = 2.6; });
await D.p.waitForTimeout(500);
await shot(D.p, 'masa-3-video.png');
await browser.close();
