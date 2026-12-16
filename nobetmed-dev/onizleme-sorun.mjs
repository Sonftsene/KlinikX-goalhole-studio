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
const A0 = await ctx(false); await login(A0.p, 'ayse@test.com', 'Sifre1234');
// Kullanım sayacı için birkaç bölüm (gerçek yoklama ucu)
const tick = async (p, pg, pgl, ms) => { await apiCall(p, 'live', { pg, pgl, vis: 'visible' }); await new Promise((r) => setTimeout(r, ms)); };
await tick(M.p, '#/sorun', 'Birim sorunları', 1500); await tick(M.p, '#/mesajlar', 'Mesajlar', 1200); await tick(M.p, '#/nobet', 'Nöbet › Takvimim', 900); await tick(M.p, '#/', 'Ana sayfa', 10);
await tick(A0.p, '#/kullanicilar', 'Kişiler', 1300); await tick(A0.p, '#/sorun', 'Birim sorunları', 900); await tick(A0.p, '#/', 'Ana sayfa', 10);
// Birime özel kategori
await apiCall(A0.p, 'issue.cats', { op: 'save', k: '', n: 'Asansör', h: 'Asansör ve kapıları', t: 'ariza', ic: 'building', c: 'orange' });
const asn = (await apiCall(A0.p, 'issue.cats')).cats.find((x) => x.n === 'Asansör').k;
// Bildirimler: acil, fotoğraf + video, parça bekleniyor, giderilemedi, temin bekliyor, bina
const vid = await upload(M.p, 'ornek-video.webm');
const s1 = await apiCall(M.p, 'issue.add', { kind: 'malzeme', title: 'Serum seti (yetişkin) azaldı', place: 'Malzeme odası', note: 'Depoya istek yazıldı, 2 koli bekleniyor', photos: [dataUrl('foto-raf.jpg')] });
const s2 = await apiCall(M.p, 'issue.add', { kind: 'teknik', title: 'Hemşire odası kliması su damlatıyor', place: 'Hemşire odası' });
const s3 = await apiCall(M.p, 'issue.add', { kind: 'ariza', title: 'Serum askısının tekerleği kırık', place: 'Yatak 7', note: 'Askı devrilebilir, kenara çekildi' });
const s4 = await apiCall(M.p, 'issue.add', { kind: asn, title: 'B blok asansörü katlar arasında duruyor', place: 'B blok', urgent: true });
const s5 = await apiCall(M.p, 'issue.add', { kind: 'ariza', title: 'Monitör kablosu kopuk', place: 'Yatak 5', note: 'Ekran gidip geliyor, EKG kesiliyor', photos: [dataUrl('foto-monitor.jpg')], videos: [vid] });
await apiCall(A0.p, 'issue.status', { id: s1.id, status: 'wait', note: 'Depoya istek yazıldı' });
await apiCall(A0.p, 'issue.status', { id: s3.id, status: 'part', note: 'Tekerlek siparişi verildi, 1 hafta' });
await apiCall(A0.p, 'issue.status', { id: s2.id, status: 'fail', note: 'Klima değişmeli; teknik müdürlüğe yazı yazıldı' });
await apiCall(A0.p, 'issue.status', { id: s5.id, status: 'wait', note: 'Biyomedikal arandı' });
const B = await ctx(true); await login(B.p, 'burak@test.com', 'Sifre1234');
await apiCall(B.p, 'issue.join', { id: s5.id });
await apiCall(B.p, 'issue.join', { id: s4.id });
await apiCall(B.p, 'issue.fb', { id: s2.id, v: 'still' });
await tick(B.p, '#/sorun', 'Birim sorunları', 1100); await tick(B.p, '#/', 'Ana sayfa', 10);
// Arşiv: çözülen ve iptal
const d1 = await apiCall(A0.p, 'issue.add', { kind: 'bilgi', title: 'Yazıcı kâğıt sıkıştırıyor', place: 'Sekreterlik' });
await apiCall(A0.p, 'issue.status', { id: d1.id, status: 'done', note: 'Silindir temizlendi' });
const d2 = await apiCall(B.p, 'issue.add', { kind: 'malzeme', title: 'Eldiven (M) bitti', place: 'Malzeme odası' });
await apiCall(A0.p, 'issue.status', { id: d2.id, status: 'done', note: 'Depodan 3 kutu geldi' });
await A0.c.close();

// Telefon: ana sayfa, birim sorunları, ayrıntı sayfası, bildir penceresi, durum seçimi
await M.p.goto(BASE + '#/'); await M.p.reload(); await M.p.locator('.home-ext-sorun .is-top').first().waitFor();
await M.p.evaluate(() => { const b = document.querySelector('.home-ext-sorun'); window.scrollTo(0, b.getBoundingClientRect().top + scrollY - 160); });
await shot(M.p, 'tel-1-anasayfa.png');
await M.p.goto(BASE + '#/sorun'); await M.p.locator('.is-card').first().waitFor();
await M.p.locator('.is-card .is-th img').first().waitFor();
await shot(M.p, 'tel-2-sorunlar.png');
await M.p.evaluate(() => window.scrollTo(0, 560));
await M.p.waitForTimeout(1200);
await shot(M.p, 'tel-3-sorunlar-asagi.png');
await M.p.goto(BASE + '#/sorun/' + s5.id); await M.p.locator('#isDet .is-dcard').waitFor();
await M.p.waitForTimeout(1200);
await shot(M.p, 'tel-4-ayrinti.png', { fullPage: true });
await M.p.goto(BASE + '#/sorun/' + s2.id); await M.p.locator('#isDet .is-dcard').waitFor();
await shot(M.p, 'tel-5-giderilemedi.png', { fullPage: true });
await M.p.goto(BASE + '#/sorun'); await M.p.locator('.is-newbig').waitFor();
await M.p.click('.is-newbig'); await M.p.locator('[data-form=is-save] .is-kd').first().waitFor(); await M.p.waitForTimeout(600);
await shot(M.p, 'tel-6-bildir.png');
await M.p.keyboard.press('Escape'); await M.p.waitForTimeout(400);
await M.p.locator(`.is-card[data-id="${s4.id}"] [data-act=is-sto]`).click(); await M.p.locator('.overlay .is-stgrid').waitFor(); await M.p.waitForTimeout(500);
await shot(M.p, 'tel-7-durum.png');
await M.p.keyboard.press('Escape');
await M.p.locator(`.is-card[data-id="${s5.id}"] .is-vt`).first().click();
await M.p.waitForFunction(() => { const v = document.querySelector('.dpv video'); return v && v.readyState >= 2; }, null, { timeout: 15000 });
await M.p.evaluate(() => { const v = document.querySelector('.dpv video'); v.pause(); v.currentTime = 2.6; document.querySelector('.dpv .dp').classList.add('started'); });
await M.p.waitForTimeout(500);
await shot(M.p, 'tel-8-video.png');

// Masaüstü (yönetici)
const D = await ctx(false); await login(D.p, 'ayse@test.com', 'Sifre1234');
await D.p.goto(BASE + '#/'); await D.p.locator('.home-ext-sorun .is-top').first().waitFor();
await shot(D.p, 'masa-1-anasayfa.png');
await D.p.goto(BASE + '#/sorun'); await D.p.locator('.is-card .is-th img').first().waitFor();
await shot(D.p, 'masa-2-sorunlar.png');
await D.p.goto(BASE + '#/sorun/' + s5.id); await D.p.locator('#isDet .is-dcard').waitFor(); await D.p.waitForTimeout(1000);
await shot(D.p, 'masa-3-ayrinti.png', { fullPage: true });
await D.p.goto(BASE + '#/sorun/arsiv'); await D.p.locator('#isBody .is-card').first().waitFor();
await shot(D.p, 'masa-4-arsiv.png');
await D.p.goto(BASE + '#/sorun'); await D.p.locator('#isCfgBtn:not(.hidden)').click(); await D.p.click('[data-act=is-cats]');
await D.p.locator('.is-catr').first().waitFor(); await D.p.waitForTimeout(500);
await shot(D.p, 'masa-5-kategoriler.png');
await D.p.click('.overlay [data-c=add]'); await D.p.locator('[data-form=is-catf]').waitFor(); await D.p.waitForTimeout(400);
await shot(D.p, 'masa-6-kategori-ekle.png');
await D.p.keyboard.press('Escape');
await D.p.goto(BASE + '#/kullanim'); await D.p.locator('.ku-tiles').waitFor(); await D.p.waitForTimeout(600);
await shot(D.p, 'masa-7-kullanim.png', { fullPage: true });
await D.p.locator('#kuTbl button.ku-tr').first().click(); await D.p.locator('.overlay .ku-bars').waitFor(); await D.p.waitForTimeout(400);
await shot(D.p, 'masa-8-kullanim-kisi.png');
await browser.close();
