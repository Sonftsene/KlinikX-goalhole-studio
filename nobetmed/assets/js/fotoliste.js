/**
 * Fotoğraftan nöbet listesi (4.61.0)
 * Kâğıt listenin fotoğrafı (kamera ya da galeri) tamamen bu cihazda okunur; sunucuya ya da dış bir servise gönderilmez.
 *   1) Fotoğraf  2) Kırp (tablonun 4 köşesi otomatik bulunur, elle düzeltilir; döndürme)  3) Oku  4) Kontrol ve düzenle
 * Okuma: perspektif düzeltme → uyarlamalı eşik → tablo çizgileri (yatay / dikey) → hücreler → gün başlığı (1..31) → ad sütunu →
 * hücre kodları (Tesseract, Apache-2.0, assets/vendor/tesseract) → kod sözlüğüne eşleme. Belirsiz / okunamayan hücreler işaretlenir,
 * hücreye dokununca fotoğraftaki hali büyütülmüş görünür. Adlar kayıtlı kişilerle eşleştirilir; listedeki “Çalıştığı saat” ve
 * “Toplam” satırı okunursa satır / gün toplamları karşılaştırılır. Sonuç Excel olarak indirilir ya da listeye yüklenir.
 */
VENDOR.tesseract = 'assets/vendor/tesseract/tesseract.min.js';

const FL = { m: null, step: 1, ctx: {}, src: null, quad: null, warp: null, G: null, res: null, cancel: false, eng: null, dirty: false, people: null, q: null, tipsOpen: true };

/* ================================================================== */
/* Görüntü yardımcıları                                                */
/* ================================================================== */
function flCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

async function flDecode(file) {
  let bmp = null;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) {
    bmp = await new Promise((res, rej) => {
      const u = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => { URL.revokeObjectURL(u); res(im); };
      im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Bu fotoğraf açılamadı. Biçimi desteklenmiyor olabilir (ör. HEIC): telefon kamerasında “En Uyumlu” biçimi seçin ya da ekran görüntüsü alıp onu yükleyin.')); };
      im.src = u;
    });
  }
  const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight;
  if (!w || !h) throw new Error('Fotoğraf açılamadı.');
  // Asıl çözünürlük korunur (12 MP telefon fotoğrafı küçültülmez); yalnız çok büyük (48 MP+) fotoğraf bellek için 5000 px’e iner (4.66.3)
  const k = Math.min(1, 5000 / Math.max(w, h));
  const c = flCanvas(w * k, h * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  return c;
}

function flRotate(c, dir) {
  const o = flCanvas(c.height, c.width);
  const x = o.getContext('2d');
  x.translate(o.width / 2, o.height / 2);
  x.rotate(dir * Math.PI / 2);
  x.drawImage(c, -c.width / 2, -c.height / 2);
  return o;
}

function flScaled(c, max) {
  const k = Math.min(1, max / Math.max(c.width, c.height));
  if (k === 1) return { c, k };
  const o = flCanvas(c.width * k, c.height * k);
  o.getContext('2d').drawImage(c, 0, 0, o.width, o.height);
  return { c: o, k: o.width / c.width };
}

function flGray(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  const g = new Uint8Array(c.width * c.height);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
  return g;
}

/** Uyarlamalı eşik: çevresinin ortalamasından C kadar koyu olan piksel “mürekkep” (1). Gri gölgeli sütunlarda da yazı ayrışır. */
function flBin(g, w, h, win, C) {
  const W = w + 1;
  const I = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = 0; x < w; x++) { s += g[y * w + x]; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + s; }
  }
  const r = win >> 1, out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const mean = (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
      if (g[y * w + x] < mean - C) out[y * w + x] = 1;
    }
  }
  return out;
}

/** Fotoğraf kalitesi: çözünürlük, netlik (Laplace varyansı), aydınlık, karşıtlık, parlama */
/**
 * Ekran fotoğrafı mı (4.66.4): bilgisayar / telefon ekranındaki tablo telefonla çekilince ekranın piksel ızgarası kamerayla
 * çakışır (moiré): beyaz zeminde ince, renkli, düzenli çizgiler. Asıl çözünürlükte, tablonun ortasından alınan parçalarda ölçülür:
 *  cs  aydınlık zeminde komşu pikseller arası renk (krom) farkı — kâğıtta renk düzgündür, ekranda alt piksel deseni renk oynatır
 *  ps  aydınlık satırlarda parlaklığın kısa aralıklı (2–8 px) düzenli tekrarı
 */
function flScreenPhoto(c) {
  // Renk: asıl çözünürlükte; düzenli tekrar: asıl çözünürlükte ve 1/3 ölçekte (geniş aralıklı moiré)
  const one = (cv, colour) => {
    const W = cv.width, H = cv.height, P = Math.max(96, Math.min(200, Math.round(Math.min(W, H) / 10)));
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    let cs = 0, cn = 0, ps = 0, pn = 0;
    for (let iy = 1; iy <= 3; iy++) for (let ix = 1; ix <= 4; ix++) {
      const x0 = Math.round((ix / 5) * W - P / 2), y0 = Math.round((iy / 4) * H - P / 2);
      if (x0 < 0 || y0 < 0 || x0 + P > W || y0 + P > H) continue;
      const d = ctx.getImageData(x0, y0, P, P).data;
      const L = new Float32Array(P * P), A = new Float32Array(P * P), B = new Float32Array(P * P);
      for (let k = 0, q = 0; k < L.length; k++, q += 4) { L[k] = (d[q] * 77 + d[q + 1] * 150 + d[q + 2] * 29) >> 8; A[k] = d[q] - d[q + 1]; B[k] = d[q + 2] - d[q + 1]; }
      if (colour) for (let y = 0; y < P - 1; y++) for (let x = 0; x < P - 1; x++) {
        const k = y * P + x;
        if (L[k] < 120 || L[k + 1] < 120 || L[k + P] < 120) continue; // yalnız zemin (yazı / çizgi değil)
        cs += Math.abs(A[k] - A[k + 1]) + Math.abs(B[k] - B[k + 1]) + Math.abs(A[k] - A[k + P]) + Math.abs(B[k] - B[k + P]); cn++;
      }
      // Aydınlık satır parçalarında parlaklık türevinin kısa aralıklı (2–12 px) özilişkisi
      for (let y = 0; y < P; y += 3) {
        const row = L.subarray(y * P, y * P + P);
        let bright = 0; for (let x = 0; x < P; x++) if (row[x] >= 110) bright++;
        if (bright < P * 0.9) continue;
        const df = new Float32Array(P - 1); let m = 0;
        for (let x = 0; x < P - 1; x++) { df[x] = row[x + 1] - row[x]; m += df[x]; }
        m /= df.length; let v0 = 0; for (let x = 0; x < df.length; x++) { df[x] -= m; v0 += df[x] * df[x]; }
        if (v0 / df.length < 3) continue; // düz zemin: desen yok
        let best = 0;
        for (let lag = 2; lag <= 12; lag++) { let r = 0; for (let x = 0; x + lag < df.length; x++) r += df[x] * df[x + lag]; best = Math.max(best, r / v0); }
        ps += best; pn++;
      }
    }
    return { chroma: cn ? cs / cn : 0, cn, period: pn ? ps / pn : 0, rows: pn };
  };
  const a = one(c, true);
  const b = Math.max(c.width, c.height) > 1500 ? one(flScaled(c, Math.max(c.width, c.height) / 3).c, false) : { period: 0, rows: 0 };
  const per = Math.max(a.rows >= 15 ? a.period : 0, b.rows >= 15 ? b.period : 0);
  return { chroma: Math.round(a.chroma * 10) / 10, period: Math.round(per * 100) / 100, screen: (a.cn > 500 && a.chroma >= 15) || per >= 0.25 };
}

/** Ekran fotoğrafı uyarısı: Excel dosyası ya da ekran görüntüsü önerilir */
function flScreenBox() {
  return html`<div class="mk-box err fl-qual" data-fl-screen>${icon('alert', 'sm')}<div><b>Bu bir ekran fotoğrafına benziyor</b>
    <p class="small" style="margin:4px 0 8px">Bilgisayar ya da telefon ekranındaki tablo fotoğraflanınca ekranın piksel deseni (dalgalı çizgiler) rakamları bozar; liste doğru okunamaz.</p>
    <ul><li><b>En iyisi:</b> Excel dosyasının kendisini yükleyin; liste hatasız okunur.</li>
      <li>Dosya yoksa bilgisayarda <b>ekran görüntüsü</b> alıp (Windows: Win + Shift + S) onu yükleyin.</li></ul>
    <div class="row wrap" style="gap:8px;margin-top:8px"><button type="button" class="btn sm primary" data-act="fl-excel">${icon('upload', 'sm')}<span>Excel dosyasını yükle</span></button>
      <button type="button" class="btn sm" data-act="fl-retake">Başka fotoğraf</button></div>
    <span class="tiny muted">Yine de “Tabloyu oku” ile okutabilirsiniz; belirsiz hücreler sarı işaretlenir, kontrol edersiniz.</span></div></div>`;
}
ACT['fl-excel'] = (el, ev) => {
  if (ev) ev.preventDefault();
  if (FL.m) FL.m.close();
  // Nöbet listesi sayfasındaki Excel yükleme alanı
  setTimeout(() => { const inp = document.querySelector('input[data-change="rs-file"]'); if (inp) inp.click(); else { location.hash = '#/nobet'; toast('Nöbet listesi sayfasında “Excel yükle” ile dosyayı seçin.'); } }, 150);
};

function flQuality(c) {
  const { c: s } = flScaled(c, 900);
  const g = flGray(s), w = s.width, h = s.height;
  let sum = 0, sq = 0, hi = 0;
  for (let i = 0; i < g.length; i++) { const v = g[i]; sum += v; sq += v * v; if (v >= 250) hi++; }
  const n = g.length, mean = sum / n, sd = Math.sqrt(Math.max(0, sq / n - mean * mean));
  let ls = 0, lq = 0, m = 0;
  for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) { const i = y * w + x; const L = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; ls += L; lq += L * L; m++; }
  const lap = lq / m - (ls / m) ** 2;
  const warn = [];
  if (Math.max(c.width, c.height) < 1400) warn.push('Çözünürlük düşük: daha yakından ya da telefonun ana kamerasıyla çekin.');
  if (lap < 45) warn.push('Fotoğraf bulanık görünüyor: telefonu sabit tutun, ekrana dokunup odaklanmasını bekleyin.');
  if (mean < 80) warn.push('Fotoğraf karanlık: daha aydınlık bir yerde çekin.');
  else if (sd < 26) warn.push('Yazılar soluk görünüyor (karşıtlık düşük).');
  if (hi / n > 0.08) warn.push('Parlama var: ışığın kâğıttan doğrudan yansımadığı bir açıdan çekin.');
  return { mean, sd, lap, warn };
}

/* ---- Tablonun köşelerini otomatik bulma: ince koyu çizgiler (iki yanı açık) üzerinde Hough ---- */
function flAutoQuad(c) {
  const { c: s, k } = flScaled(c, 1000);
  const w = s.width, h = s.height, g = flGray(s);
  const ink = flBin(g, w, h, (Math.round(Math.min(w, h) / 25) | 1), 8);
  const d = 3, T = 14;
  const mask = (horiz) => {
    const m = new Uint8Array(w * h);
    for (let y = d; y < h - d; y++) for (let x = d; x < w - d; x++) {
      const i = y * w + x;
      if (!ink[i]) continue;
      const a = horiz ? g[i - d * w] : g[i - d], b = horiz ? g[i + d * w] : g[i + d];
      if (a - g[i] > T && b - g[i] > T) m[i] = 1; // kâğıt kenarı (bir yanı koyu zemin) elenir
    }
    return m;
  };
  const hough = (m, horiz) => {
    const A = []; for (let a = -14; a <= 14; a += 0.5) A.push(a * Math.PI / 180);
    const R = Math.ceil(Math.hypot(w, h)), cs = A.map(Math.cos), sn = A.map(Math.sin);
    const acc = A.map(() => new Uint16Array(2 * R + 2));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!m[y * w + x]) continue;
      for (let i = 0; i < A.length; i++) {
        const rho = horiz ? y * cs[i] - x * sn[i] : x * cs[i] + y * sn[i];
        acc[i][Math.round(rho) + R]++;
      }
    }
    const span = horiz ? w : h, min = 0.28 * span, cand = [];
    for (let i = 0; i < A.length; i++) {
      const a = acc[i];
      for (let r = 1; r < a.length - 1; r++) {
        const v = a[r - 1] + a[r] + a[r + 1];
        if (v >= min && a[r] >= a[r - 1] && a[r] >= a[r + 1]) cand.push({ t: A[i], rho: r - R, v });
      }
    }
    cand.sort((p, q) => q.v - p.v);
    const pos = (L) => (horiz ? (L.rho + (w / 2) * Math.sin(L.t)) / Math.cos(L.t) : (L.rho - (h / 2) * Math.sin(L.t)) / Math.cos(L.t));
    const out = [];
    for (const L of cand) {
      if (out.length >= 80) break;
      L.p = pos(L);
      if (out.every((o) => Math.abs(o.p - L.p) > 10)) out.push(L);
    }
    if (!out.length) return null;
    const best = out[0].v;
    const strong = out.filter((L) => L.v >= 0.45 * best).sort((p, q) => p.p - q.p);
    return strong.length >= 2 ? [strong[0], strong[strong.length - 1]] : null;
  };
  const H = hough(mask(true), true), V = hough(mask(false), false);
  if (!H || !V) return null;
  // Yatay: y cos t − x sin t = rho · Dikey: x cos t + y sin t = rho
  const cross = (hl, vl) => {
    const a1 = -Math.sin(hl.t), b1 = Math.cos(hl.t), c1 = hl.rho;
    const a2 = Math.cos(vl.t), b2 = Math.sin(vl.t), c2 = vl.rho;
    const det = a1 * b2 - a2 * b1;
    if (Math.abs(det) < 1e-6) return null;
    return [(c1 * b2 - c2 * b1) / det / k, (a1 * c2 - a2 * c1) / det / k];
  };
  const q = [cross(H[0], V[0]), cross(H[0], V[1]), cross(H[1], V[1]), cross(H[1], V[0])];
  if (q.some((p) => !p || p[0] < -5 || p[1] < -5 || p[0] > c.width + 5 || p[1] > c.height + 5)) return null;
  const area = Math.abs(q.reduce((a, p, i) => { const n = q[(i + 1) % 4]; return a + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;
  if (area < 0.12 * c.width * c.height) return null;
  // Çizginin dış kenarı: birkaç piksel dışarı
  const cx = q.reduce((a, p) => a + p[0], 0) / 4, cy = q.reduce((a, p) => a + p[1], 0) / 4;
  return q.map(([x, y]) => { const dx = x - cx, dy = y - cy, L = Math.hypot(dx, dy) || 1; return [Math.min(c.width, Math.max(0, x + dx / L * 6)), Math.min(c.height, Math.max(0, y + dy / L * 6))]; });
}
const flFullQuad = (c, m = 0.03) => [[c.width * m, c.height * m], [c.width * (1 - m), c.height * m], [c.width * (1 - m), c.height * (1 - m)], [c.width * m, c.height * (1 - m)]];

/* ---- Perspektif düzeltme ---- */
function flSolve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / A[i][i];
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
  return x;
}
function flWarp(c, q, maxW = 3600) {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let W = Math.max(dist(q[0], q[1]), dist(q[3], q[2])), H = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  // Küçük tablo 2400 px’e büyütülür; büyük tablo fotoğraftaki ayrıntısıyla kalır (3600 px’e kadar küçültülmez) (4.66.3)
  // Ekran fotoğrafında en çok 2400 px: küçültme ekranın piksel desenini (moiré) yumuşatır, rakamlar daha iyi okunur (4.66.6)
  const k = W > 2400 ? Math.max(0.5 * 3600 / maxW, Math.min(1, maxW / W)) : Math.min(2.2, 2400 / W);
  W = Math.round(W * k); H = Math.round(H * k);
  const dst = [[0, 0], [W, 0], [W, H], [0, H]];
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = dst[i], [u, v] = q[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const m = flSolve(A, b);
  const sw = c.width, sh = c.height, sd = c.getContext('2d').getImageData(0, 0, sw, sh).data;
  const o = flCanvas(W, H), ctx = o.getContext('2d'), od = ctx.createImageData(W, H), D = od.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const den = m[6] * x + m[7] * y + 1;
      const u = (m[0] * x + m[1] * y + m[2]) / den, v = (m[3] * x + m[4] * y + m[5]) / den;
      const o4 = (y * W + x) * 4;
      if (u < 0 || v < 0 || u >= sw - 1 || v >= sh - 1) { D[o4] = D[o4 + 1] = D[o4 + 2] = 255; D[o4 + 3] = 255; continue; }
      const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
      for (let ch = 0; ch < 3; ch++) {
        D[o4 + ch] = (sd[i00 + ch] * (1 - fx) + sd[i10 + ch] * fx) * (1 - fy) + (sd[i01 + ch] * (1 - fx) + sd[i11 + ch] * fx) * fy;
      }
      D[o4 + 3] = 255;
    }
  }
  ctx.putImageData(od, 0, 0);
  return o;
}

/* ---- Tablo çizgileri: uzun yatay / dikey koşulardan bağlı bileşenler, her biri doğruya oturtulur ---- */
function flRunMask(ink, w, h, horiz, minLen) {
  const m = new Uint8Array(w * h);
  // 1 piksel eğim toleransı: dik yönde genişletilmiş mürekkep
  const at = horiz
    ? (x, y) => ink[y * w + x] || (y > 0 && ink[(y - 1) * w + x]) || (y < h - 1 && ink[(y + 1) * w + x])
    : (x, y) => ink[y * w + x] || (x > 0 && ink[y * w + x - 1]) || (x < w - 1 && ink[y * w + x + 1]);
  const A = horiz ? h : w, B = horiz ? w : h;
  for (let a = 0; a < A; a++) {
    let start = -1;
    for (let b = 0; b <= B; b++) {
      const on = b < B && (horiz ? at(b, a) : at(a, b));
      if (on && start < 0) start = b;
      if (!on && start >= 0) {
        if (b - start >= minLen) for (let t = start; t < b; t++) { const x = horiz ? t : a, y = horiz ? a : t; if (ink[y * w + x]) m[y * w + x] = 1; }
        start = -1;
      }
    }
  }
  return m;
}
function flLines(m, w, h, horiz, minSpan) {
  const lab = new Int32Array(w * h), stack = new Int32Array(w * h);
  const comps = [];
  let id = 0;
  for (let i = 0; i < w * h; i++) {
    if (!m[i] || lab[i]) continue;
    id++;
    let sp = 0; stack[sp++] = i; lab[i] = id;
    let n = 0, sa = 0, sb = 0, saa = 0, sab = 0, lo = Infinity, hi = -Infinity;
    while (sp) {
      const p = stack[--sp], x = p % w, y = (p / w) | 0;
      const a = horiz ? x : y, b = horiz ? y : x;
      n++; sa += a; sb += b; saa += a * a; sab += a * b; if (a < lo) lo = a; if (a > hi) hi = a;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const q = yy * w + xx;
        if (m[q] && !lab[q]) { lab[q] = id; stack[sp++] = q; }
      }
    }
    if (hi - lo >= minSpan * 0.15) comps.push({ n, sa, sb, saa, sab, lo, hi });
  }
  const fit = (c) => { const den = c.n * c.saa - c.sa * c.sa; const s = Math.abs(den) < 1e-9 ? 0 : (c.n * c.sab - c.sa * c.sb) / den; return { s, o: (c.sb - s * c.sa) / c.n }; };
  comps.forEach((c) => Object.assign(c, fit(c)));
  const L = horiz ? w : h;
  const at = (c, a) => c.s * a + c.o;
  comps.sort((p, q) => at(p, L / 2) - at(q, L / 2));
  // Kesik parçaları birleştir (aynı doğru üzerinde)
  const merged = [];
  for (const c of comps) {
    const t = merged.find((M) => Math.abs(at(M, (c.lo + c.hi) / 2) - at(c, (c.lo + c.hi) / 2)) < 5 && Math.abs(at(M, L / 2) - at(c, L / 2)) < 9);
    if (t) {
      t.n += c.n; t.sa += c.sa; t.sb += c.sb; t.saa += c.saa; t.sab += c.sab; t.lo = Math.min(t.lo, c.lo); t.hi = Math.max(t.hi, c.hi); t.len = (t.len || 0) + (c.hi - c.lo);
      Object.assign(t, fit(t));
    } else merged.push(Object.assign({}, c, { len: c.hi - c.lo }));
  }
  const lines = merged.filter((c) => c.len >= minSpan).sort((p, q) => at(p, L / 2) - at(q, L / 2));
  // Çok yakın (kalın çizgi / çift çizgi) olanları tekle
  const out = [];
  for (const c of lines) {
    const last = out[out.length - 1];
    if (last && Math.abs(at(last, L / 2) - at(c, L / 2)) < 8) { if (c.len > last.len) out[out.length - 1] = c; continue; }
    out.push(c);
  }
  return out.map((c) => ({ s: c.s, o: c.o, len: c.len }));
}
/**
 * Sahte dikey çizgiler (4.66.5): ekran fotoğrafındaki dalgalanma, renkli (ör. sarı hafta sonu) sütunun kenarı ya da yazının içinden
 * geçen gölge bir sütunu ikiye böler. Ortanca sütun genişliğinin yarısından dar yan yana parçalar, birleşince normal genişliği
 * aşmıyorsa birleştirilir; silinen çizginin pikselleri de çizgi maskesinden çıkarılır (yazı silinmesin).
 */
function flMergeThin(vl, vm, w, h) {
  if (vl.length < 12) return vl;
  const ym = h / 2, X = (V) => V.s * ym + V.o;
  const L = vl.slice().sort((a, b) => X(a) - X(b));
  const gaps = () => L.slice(1).map((V, i) => X(V) - X(L[i]));
  const med = (() => { const g = gaps().filter((x) => x >= 8).sort((a, b) => a - b); return g[g.length >> 1] || 0; })();
  if (!med) return vl;
  const drop = [];
  const keep = new Set(); // birleştirilemeyen gerçek dar sütunlar (ör. sıra no): solundaki çizgiyle anılır
  for (let guard = 0; guard < 60; guard++) {
    const g = gaps();
    let k = -1; g.forEach((x, i) => { if (x < 0.55 * med && !keep.has(L[i]) && (k < 0 || x < g[k])) k = i; });
    if (k < 0) break;
    // Komşulardan hangisiyle birleşince normal genişliğe (ortanca) en yakın sonuç çıkıyorsa onunla; normali çok aşmasın
    const opts = [];
    if (k > 0 && g[k - 1] + g[k] <= 1.35 * med) opts.push({ rm: k, v: g[k - 1] + g[k] });
    if (k < g.length - 1 && g[k + 1] + g[k] <= 1.35 * med) opts.push({ rm: k + 1, v: g[k + 1] + g[k] });
    if (!opts.length) {
      if (g[k] < 0.25 * med && k < g.length - 1) { drop.push(L.splice(k + 1, 1)[0]); continue; } // çok ince kalıntı: çizgi sayılmaz
      keep.add(L[k]); continue;
    }
    opts.sort((a, b) => Math.abs(a.v - med) - Math.abs(b.v - med));
    drop.push(L.splice(opts[0].rm, 1)[0]);
  }
  // Atılan çizgi bir sınırın hemen yanındaysa (çift kenarlık, renkli sütunun kenarı) gerçek çizgidir: hücre görüntüsünden silinmeye
  // devam etsin (yazıya yapışıp okumayı bozuyordu — 4.66.5). Hücre ortasındaki (hizalı rakamların oluşturduğu) çizgi silinmez.
  drop.filter((V) => !L.some((K) => Math.abs(X(K) - X(V)) < 0.2 * med)).forEach((V) => { for (let y = 0; y < h; y++) { const x0 = Math.round(V.s * y + V.o); for (let x = x0 - 4; x <= x0 + 4; x++) if (x >= 0 && x < w) vm[y * w + x] = 0; } });
  return L;
}
function flGrid(wc) {
  const w = wc.width, h = wc.height, g = flGray(wc);
  const ink = flBin(g, w, h, 41, 11);
  const hm = flRunMask(ink, w, h, true, Math.round(w / 40));
  const vm = flRunMask(ink, w, h, false, Math.round(h / 32));
  const hl = flLines(hm, w, h, true, 0.4 * w);
  const vl = flMergeThin(flLines(vm, w, h, false, 0.22 * h), vm, w, h);
  // Çizgi pikselleri (1 piksel genişletilmiş): hücre okunurken beyaza boyanır. Yalnız bulunan tablo çizgilerinin yakınındakiler:
  // küçük, bulanık büyük harfli yazı (ekran fotoğrafındaki adlar) da uzun yatay koyu şerit oluşturup siliniyordu (4.66.5)
  const near = new Uint8Array(w * h), T = 10;
  hl.forEach((L) => { for (let x = 0; x < w; x++) { const yc = Math.round(L.s * x + L.o); for (let y = Math.max(0, yc - T); y <= Math.min(h - 1, yc + T); y++) near[y * w + x] = 1; } });
  vl.forEach((L) => { for (let y = 0; y < h; y++) { const xc = Math.round(L.s * y + L.o); for (let x = Math.max(0, xc - T - 2); x <= Math.min(w - 1, xc + T + 2); x++) near[y * w + x] = 1; } });
  const lm = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if ((hm[i] || vm[i]) && near[i]) { lm[i] = 1; lm[i - 1] = 1; lm[i + 1] = 1; lm[i - w] = 1; lm[i + w] = 1; }
  }
  return { w, h, g, ink, hl, vl, lm };
}
/** Hücre kutusu: iki yatay ve iki dikey çizginin kesişimleri; içeri doğru pay bırakılır */
function flCellBox(G, r, c) {
  const H1 = G.hl[r], H2 = G.hl[r + 1], V1 = G.vl[c], V2 = G.vl[c + 1];
  const X = (V, y) => V.s * y + V.o, Y = (Hh, x) => Hh.s * x + Hh.o;
  const xl = Math.max(X(V1, Y(H1, X(V1, 0))), X(V1, Y(H2, X(V1, 0))));
  const xr = Math.min(X(V2, Y(H1, X(V2, 0))), X(V2, Y(H2, X(V2, 0))));
  const yt = Math.max(Y(H1, xl), Y(H1, xr)), yb = Math.min(Y(H2, xl), Y(H2, xr));
  return { x0: xl, y0: yt, x1: xr, y1: yb };
}
/**
 * Hücre görüntüsü: çizgi pikselleri silinir, hücrenin kendi içinde eşiklenir (Otsu), kenara değen çizgi kalıntıları ve tozlar
 * atılır. Karşıtlığı düşükse (gri zemin, JPEG gürültüsü) boş sayılır. Dönen: { empty, canvas, box }
 */
function flCellImg(G, b, wide) {
  const ch = b.y1 - b.y0, cw = b.x1 - b.x0;
  const ph = Math.max(2, ch * 0.08), pw = Math.max(2, Math.min(cw * 0.06, ch * 0.15));
  const x0 = Math.max(0, Math.round(b.x0 + pw)), x1 = Math.min(G.w - 1, Math.round(b.x1 - pw));
  const y0 = Math.max(0, Math.round(b.y0 + ph)), y1 = Math.min(G.h - 1, Math.round(b.y1 - ph));
  const W = x1 - x0 + 1, H = y1 - y0 + 1;
  if (W < 4 || H < 4) return { empty: true };
  const v = new Uint8Array(W * H), hist = new Uint32Array(256);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y0 + y) * G.w + x0 + x;
    const g = G.lm[i] ? 255 : G.g[i];
    v[y * W + x] = g; hist[g]++;
  }
  const N = W * H;
  // Ad hücresinde zemin soldan sağa koyulaşıp açılabiliyor (ekran fotoğrafı, gölge): sütun sütun zemin düzlenir, yoksa soluk
  // sözcük zeminle aynı eşiğe düşüyor (4.66.5)
  if (wide && W >= 20) {
    const bg = new Float32Array(W), col = [];
    for (let x = 0; x < W; x++) { col.length = 0; for (let y = 0; y < H; y++) { const q = v[y * W + x]; if (q < 255) col.push(q); } col.sort((a, b2) => a - b2); bg[x] = col.length ? col[col.length >> 1] : 255; }
    const sb = new Float32Array(W);
    for (let x = 0; x < W; x++) { let a = 0, n = 0; for (let d = -4; d <= 4; d++) { const xx = x + d; if (xx >= 0 && xx < W && bg[xx] < 255) { a += bg[xx]; n++; } } sb[x] = n ? a / n : 255; }
    const ref = Array.from(sb).filter((q) => q < 255).sort((a, b2) => a - b2);
    const B = ref.length ? ref[ref.length >> 1] : 0;
    if (B && ref[ref.length - 1] - ref[0] > 12) { // zemin düzse dokunulmaz
      hist.fill(0);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (v[i] < 255 && sb[x] < 255) v[i] = Math.max(0, Math.min(254, Math.round(v[i] - sb[x] + B)));
        hist[v[i]]++;
      }
    }
  }
  const pct = (q) => { let c = 0; for (let k = 0; k < 256; k++) { c += hist[k]; if (c >= q * N) return k; } return 255; };
  // Küçük yazı yüksek hücrede alanın %1’inden azını kaplayabilir: en koyu %0,4 ile zemin karşılaştırılır
  const p02 = pct(0.004), p50 = pct(0.5);
  if (p50 - p02 < 60) return { empty: true };
  // Otsu
  let sum = 0; for (let k = 0; k < 256; k++) sum += k * hist[k];
  let sB = 0, wB = 0, best = -1, t = 128;
  for (let k = 0; k < 256; k++) {
    wB += hist[k]; if (!wB) continue;
    const wF = N - wB; if (!wF) break;
    sB += k * hist[k];
    const mB = sB / wB, mF = (sum - sB) / wF, bt = wB * wF * (mB - mF) ** 2;
    if (bt > best) { best = bt; t = k; }
  }
  t = Math.min(t, p50 - 35);
  let bin = new Uint8Array(N);
  for (let i = 0; i < N; i++) bin[i] = v[i] <= t ? 1 : 0;
  // Bağlı bileşenler
  const label = (bn) => {
    const lb = new Int32Array(N), st = new Int32Array(N), cs = [];
    let id = 0;
    for (let i = 0; i < N; i++) {
      if (!bn[i] || lb[i]) continue;
      id++; let sp = 0; st[sp++] = i; lb[i] = id;
      let n = 0, mx = 1e9, Mx = -1, my = 1e9, My = -1;
      while (sp) {
        const p = st[--sp], x = p % W, y = (p / W) | 0;
        n++; if (x < mx) mx = x; if (x > Mx) Mx = x; if (y < my) my = y; if (y > My) My = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const q = yy * W + xx;
          if (bn[q] && !lb[q]) { lb[q] = id; st[sp++] = q; }
        }
      }
      cs.push({ id, n, mx, Mx, my, My });
    }
    return { lab: lb, comps: cs };
  };
  let { lab, comps } = label(bin);
  // Hücre kenarında kalan dikey çizgi (bulunan ızgara çizgisinden kaymış kenar, renkli sütun sınırı, kesik çizgi): yazıya yapışırsa
  // okumayı bozar. Kenara yakın, uzun kesintisiz koyu sütunlar silinir; silince kalan yazı çizgiden belirgin kısaysa (4.66.5)
  {
    const run = new Int32Array(W);
    for (let x = 0; x < W; x++) { let r = 0, m = 0; for (let y = 0; y < H; y++) { if (bin[y * W + x]) { r++; if (r > m) m = r; } else r = 0; } run[x] = m; }
    const cand = [];
    for (let x = 0; x < W; x++) if ((x < W * 0.3 || x >= W * 0.7) && run[x] >= H * 0.5) cand.push(x);
    if (cand.length && cand.length <= Math.max(3, W * 0.12)) {
      const b2 = bin.slice();
      cand.forEach((x) => { for (let xx = Math.max(0, x - 1); xx <= Math.min(W - 1, x + 1); xx++) for (let y = 0; y < H; y++) b2[y * W + xx] = 0; });
      const L2 = label(b2);
      const oh = L2.comps.reduce((a2, c) => (c.n >= 6 && c.Mx - c.mx >= 1 ? Math.max(a2, c.My - c.my + 1) : a2), 0);
      if (!oh || Math.max(...cand.map((x) => run[x])) >= 1.4 * oh) { bin = b2; lab = L2.lab; comps = L2.comps; }
    }
  }
  const touch = (c) => c.mx === 0 || c.my === 0 || c.Mx === W - 1 || c.My === H - 1;
  const residue = (c) => { const cw2 = c.Mx - c.mx + 1, ch2 = c.My - c.my + 1; return touch(c) && (cw2 <= 3 || ch2 <= 3 || (ch2 >= H * 0.9 && cw2 <= W * 0.15) || (cw2 >= W * 0.9 && ch2 <= H * 0.15)); }; // çizgi kalıntısı
  // Harf boyu ölçüsü: en yüksek yazı parçası. Yüksek hücrede küçük yazı (ekran fotoğrafındaki adlar, iki satırlı “08:00- / 16:30”)
  // hücre boyunun %18’inden kısa kalabilir (4.66.5)
  // Hücre içinde kalan ince dikey şerit (renkli sütunun kenarı, kayık çizgi): yazıdan belirgin uzun ve ince parça (4.66.5)
  const thinV = (c) => c.Mx - c.mx + 1 <= Math.max(3, W * 0.1) && c.My - c.my + 1 >= H * 0.6;
  const otherH = comps.reduce((a, c) => (!residue(c) && !thinV(c) && c.n >= 6 ? Math.max(a, c.My - c.my + 1) : a), 0);
  const bar = (c) => thinV(c) && otherH > 0 && c.My - c.my + 1 >= 1.5 * otherH;
  const refH = comps.reduce((a, c) => (!residue(c) && !bar(c) && c.n >= 6 && c.My - c.my + 1 <= H * 0.8 ? Math.max(a, c.My - c.my + 1) : a), 0);
  const minH = Math.max(6, Math.min(H * 0.18, refH * 0.55));
  const big = comps.filter((c) => !residue(c) && !bar(c) && c.My - c.my + 1 >= minH && c.n >= 6);
  if (!big.length) return { empty: true };
  let bx0 = Math.min(...big.map((c) => c.mx)), bx1 = Math.max(...big.map((c) => c.Mx)), by0 = Math.min(...big.map((c) => c.my)), by1 = Math.max(...big.map((c) => c.My));
  // Küçük parçalar (İ noktası, nokta) yalnız yazının yakınındaysa
  const keep = new Set(big.map((c) => c.id));
  const tol = (by1 - by0) * 0.5;
  comps.forEach((c) => { if (!keep.has(c.id) && c.n >= 3 && !touch(c) && c.mx >= bx0 - tol && c.Mx <= bx1 + tol && c.my >= by0 - tol && c.My <= by1 + tol) { keep.add(c.id); bx0 = Math.min(bx0, c.mx); bx1 = Math.max(bx1, c.Mx); by0 = Math.min(by0, c.my); by1 = Math.max(by1, c.My); } });
  // Yazı gri tonlarıyla (kenar yumuşaklığı korunur), karşıtlık gerilerek; tutulan bileşenlerin 1 piksel çevresi dışı beyaz.
  // Siyah-beyaz ve köşeli büyütme “8”i “:” gibi gösteriyordu.
  const m = 2, sx0 = Math.max(0, bx0 - m), sy0 = Math.max(0, by0 - m), sx1 = Math.min(W - 1, bx1 + m), sy1 = Math.min(H - 1, by1 + m);
  const bw = sx1 - sx0 + 1, bh = sy1 - sy0 + 1;
  const near = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && keep.has(lab[yy * W + xx])) return true; } return false; };
  const lo = p02, hiV = Math.max(lo + 1, p50);
  const sm = flCanvas(bw, bh), sctx = sm.getContext('2d'), sd = sctx.createImageData(bw, bh), SD = sd.data;
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const X = sx0 + x, Y = sy0 + y, p = (y * bw + x) * 4;
    const c = near(X, Y) ? Math.max(0, Math.min(255, Math.round((v[Y * W + X] - lo) * 255 / (hiV - lo)))) : 255;
    SD[p] = SD[p + 1] = SD[p + 2] = c; SD[p + 3] = 255;
  }
  sctx.putImageData(sd, 0, 0);
  // İki satırlı hücre (“08:00-” altında “16:30”): satırlar yan yana dizilir; OCR tek satır okur (4.66.5)
  const rowsOn = new Uint8Array(bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (keep.has(lab[(sy0 + y) * W + sx0 + x])) { rowsOn[y] = 1; break; }
  let split = null;
  {
    const bands = []; let y = 0;
    while (y < bh) { if (!rowsOn[y]) { y++; continue; } const a = y; while (y < bh && rowsOn[y]) y++; bands.push([a, y]); }
    if (bands.length === 2 && bands.every(([a, b2]) => b2 - a >= Math.max(5, (by1 - by0 + 1) * 0.25))) split = bands;
  }
  const lineH = split ? Math.max(...split.map(([a, b2]) => b2 - a)) : by1 - by0 + 1;
  const k = Math.max(0.5, Math.min(6, (wide ? 40 : 48) / lineH)), pad = 18;
  let o;
  if (split) {
    const [[a1, b1], [a2, b2]] = split, h1 = b1 - a1 + 2, h2 = b2 - a2 + 2, gap = Math.round(lineH * 0.7 * k);
    o = flCanvas(bw * k * 2 + gap + pad * 2, Math.max(h1, h2) * k + pad * 2);
    const ctx = o.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, o.width, o.height);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    const t1 = Math.max(0, a1 - 1), t2 = Math.max(0, a2 - 1);
    ctx.drawImage(sm, 0, t1, bw, h1, pad, pad, bw * k, h1 * k);
    ctx.drawImage(sm, 0, t2, bw, h2, pad + bw * k + gap, pad, bw * k, h2 * k);
  } else {
    o = flCanvas(bw * k + pad * 2, bh * k + pad * 2);
    const ctx = o.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, o.width, o.height);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sm, pad, pad, bw * k, bh * k);
  }
  return { empty: false, canvas: o, box: { x0: x0 + bx0, y0: y0 + by0, x1: x0 + bx1, y1: y0 + by1 } };
}
/* ================================================================== */
/* OCR motoru                                                          */
/* ================================================================== */
/**
 * Birkaç OCR işçisini tek “işçi” gibi kullanır: işler boştaki işçiye gider (4.66.6). Telefonun birden çok çekirdeği aynı anda
 * çalışır; hücreler önceden tek tek, sırayla okunuyordu.
 */
function flPool(ws) {
  const free = ws.slice(), wait = [];
  const run = async (fn) => {
    const w = free.length ? free.pop() : await new Promise((r) => wait.push(r));
    try { return await fn(w); } finally { const n = wait.shift(); if (n) n(w); else free.push(w); }
  };
  return {
    size: ws.length,
    recognize: (img) => run((w) => w.recognize(img)),
    setParameters: (p) => Promise.all(ws.map((w) => w.setParameters(p))),
    terminate: () => Promise.all(ws.map((w) => w.terminate().catch(() => {}))),
  };
}
/** Aynı anda kaç OCR işçisi (her tür için): çekirdek sayısına göre 1–3 */
function flPoolSize() {
  const hc = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2;
  return Math.max(1, Math.min(3, Math.floor(hc / 3)));
}
async function flEngine() {
  await loadVendor('tesseract');
  const base = new URL('assets/vendor/tesseract/', location.href).href;
  const opt = { workerPath: base + 'worker.min.js', corePath: base, langPath: base.replace(/\/$/, ''), gzip: false, workerBlobURL: false, cacheMethod: 'none' };
  // Rakam okuyucu (8, 16, 24, saat aralıkları, toplamlar) ve serbest okuyucu (adlar, Yİ / Rp gibi kısaltmalar, başlıklar);
  // her biri çekirdek sayısına göre birkaç işçi; ayrıca başlık (ay / yıl) okuyucusu
  const n = flPoolSize(), made = [];
  const mk = async (params) => { const w = await Tesseract.createWorker('tur', 1, opt); made.push(w); await w.setParameters(params); return w; };
  let nums, texts, title;
  try {
    // İlk işçi tek başına: OCR dosyaları (~9 MB) bir kez indirilip önbelleğe girsin, diğerleri oradan alsın
    const first = await mk({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789 ', user_defined_dpi: '300' });
    let tw;
    [nums, texts, tw] = await Promise.all([
      Promise.all(Array.from({ length: n - 1 }, () => mk({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789 ', user_defined_dpi: '300' }))).then((a) => [first, ...a]),
      Promise.all(Array.from({ length: n }, () => mk({ tessedit_pageseg_mode: '7', user_defined_dpi: '300' }))),
      mk({ tessedit_pageseg_mode: '6', user_defined_dpi: '300' }), // başlık (ay / yıl) okuyucu
    ]);
    title = flPool([tw]);
  } catch (e) { await Promise.all(made.map((w) => w.terminate().catch(() => {}))); throw e; }
  const num = flPool(nums), text = flPool(texts);
  return { num, text, title, async end() { await num.terminate(); await text.terminate(); await title.terminate(); } };
}
async function flRead(worker, canvas) {
  const r = await worker.recognize(canvas);
  return { text: String((r.data && r.data.text) || '').replace(/\s+/g, ' ').trim(), conf: Math.round((r.data && r.data.confidence) || 0) };
}

/** Hücrede kod: uzun saat aralığı (“8 16:30”) iki satır, küçük yazıyla (dar hücreden taşmasın — 4.66.5) */
function flCodeHtml(code) {
  if (!code) return '?';
  const m = /^(\S+) (\S+)$/.exec(code);
  return m && code.length > 5 ? html`<span class="fl-2l"><span>${m[1]}</span><span>${m[2]}</span></span>` : code;
}
/* ---- Kod eşleme: okunan yazı → sözlükteki kod ---- */
function flInDict(s, dict) { return !!(s && spDictIndex(dict).get(codeKey(s))); }
function flCanon(s, dict) { const e = spDictIndex(dict).get(codeKey(s)); return e ? e.code : s; }
function flSnap(raw, conf, dict) {
  let s = String(raw || '').replace(/[|!]/g, 'I').replace(/[‘’'"`,;_~]/g, '').replace(/\s+/g, ' ').replace(/^[.:\-/ ]+|[.:\-/ ]+$/g, '').trim();
  if (!s) return { code: '', st: 'bad' };
  // “1 6” / “2 4”: rakamlar arasına yanlış boşluk girmiş (01-06 saat aralığı olamaz)
  const j = /^([12]) (\d)$/.exec(s);
  if (j && flInDict(j[1] + j[2], dict)) s = j[1] + j[2];
  // Rakam okuyucu “:” ve “-” yazmaz: “0800 1630” / “08001630” = 08:00-16:30 (4.66.5)
  // Saat yazımındaki OCR karışıklıkları: “15-00”, “16/30”, “16730” (“:” → 7), “08.00”, “16:00:” (4.66.5)
  {
    const tk = s.replace(/[Oo]/g, '0').replace(/[)(\]\[]/g, '').replace(/[:;.]+(?=\s|$)/g, '').split(/\s*-\s+|\s+-?\s*/).filter(Boolean);
    const one = (x) => { const q = /^(\d{1,2})[:.\-/]?([0-5]\d)$/.exec(x) || /^(\d{2})[7:.][:.]?([0-5]\d)$/.exec(x); return q && +q[1] <= 24 ? `${q[1].padStart(2, '0')}:${q[2]}` : null; };
    let a = null, b = null;
    if (tk.length === 2) { a = one(tk[0].replace(/-$/, '')); b = one(tk[1]); }
    else if (tk.length === 1 && /^\d{7,8}$/.test(tk[0])) { const L = tk[0].length >> 1; a = one(tk[0].slice(0, tk[0].length - 4)); b = one(tk[0].slice(-4)); if (L < 0) a = null; }
    if (a && b) s = `${a}-${b}`;
  }
  if (flInDict(s, dict)) return { code: flCanon(s, dict), st: conf >= 62 ? 'ok' : 'unsure' };
  let t = s;
  // Sık karışanlar: rakam içeren okumalarda harf → rakam
  if (/\d/.test(t)) t = t.replace(/[Oo]/g, '0').replace(/[IlıiİL]/g, '1').replace(/[Bb]/g, '8').replace(/[Ss]/g, '5').replace(/[Zz]/g, '2').replace(/[Aa]/g, '4').replace(/[Gg]/g, '6');
  else if (/^[Bb]$/.test(t)) t = '8';
  // İzin kısaltmaları
  if (/^y\s*[iıl1İI]?$/i.test(t) && flInDict('Yİ', dict)) t = 'Yİ';
  if (/^r\s*[pP]?$/i.test(t) && flInDict('Rp', dict)) t = 'Rp';
  if (/^n\s*[iıl1İI]$/i.test(t) && flInDict('Nİ', dict)) t = 'Nİ';
  if (flInDict(t, dict)) return { code: flCanon(t, dict), st: conf >= 80 ? 'ok' : 'unsure', fixed: t !== s };
  // Sözlükte yok ama saat aralığı gibi okunabiliyor (ör. “7 19”)
  const k = classifyCode(t, dict);
  // Tam yazılmış saat aralığı (“08:00-16:30”) yüksek güvenle okunduysa kesin sayılır
  if (k && k.hours) return { code: k.code, st: conf >= 70 && /^\d\d:\d\d-\d\d:\d\d$/.test(t) ? 'ok' : 'unsure' };
  return { code: s, st: 'bad' };
}
const flHours = (code, dict) => { if (!code) return 0; const k = classifyCode(code, dict); return k && k.kind === 'shift' ? +(k.hours || 0) : 0; };

/* ---- Ad eşleme: kayıtlı kişilerle ---- */
function flLev(a, b) {
  const m = a.length, n = b.length;
  if (!m || !n) return Math.max(m, n);
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
const flNameKey = (s) => spFold(String(s || '')).replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
function flNameMatch(raw, people) {
  const a = flNameKey(raw);
  if (!a || !people || !people.length) return [];
  // Soyadı birebir tutan tek kayıtlı kişi: ad kısmı bulanık okunsa da (“SLAĞDLAN BAYRAKTAR”) o kişi önerilir (4.66.5)
  const last = (k) => k.split(' ').pop(), sur = last(a);
  const sameSur = sur.length >= 4 ? people.filter((p) => last(flNameKey(p)) === sur) : [];
  return people.map((p) => {
    const b = flNameKey(p);
    let sim = 1 - flLev(a, b) / Math.max(a.length, b.length);
    if (sameSur.length === 1 && sameSur[0] === p && a.includes(' ')) {
      const fa = a.slice(0, -sur.length).trim(), fb = b.slice(0, -sur.length).trim();
      if (fa && fb && 1 - flLev(fa, fb) / Math.max(fa.length, fb.length) >= 0.2) sim = Math.max(sim, 0.87);
    }
    return { name: p, sim };
  }).sort((x, y) => y.sim - x.sim).slice(0, 4);
}
function flCleanName(t) {
  return String(t || '').replace(/^[\s\d.,:;|)\-–]+/, '').replace(/[^\p{L}.'’()\- ]+/gu, ' ').replace(/\s+/g, ' ').trim();
}
// Ad sütununda listenin bittiğini gösteren alt satırlar. Yalnız satırın BAŞINDA aranır: “Sonay”, “(Sorumlu Hemşire)” gibi adlar listeyi kesmesin
const FL_STOP = /^(?:(?:genel )?toplam|imza|sorumlu|m[uü]d[uü]r|ba[sş]hekim|onay|not|a[cç][iı]klama|haz[iı]rlayan)\b/i;

/* ================================================================== */
/* Okuma                                                               */
/* ================================================================== */
async function flAnalyze(progress) {
  const dict = shiftDict();
  progress(0.02, 'Tablo düzleştiriliyor…');
  await new Promise((r) => setTimeout(r, 30));
  FL.warp = flWarp(FL.src, FL.quad, FL.scr && FL.scr.screen ? 2400 : 3600);
  progress(0.06, 'Tablo çizgileri bulunuyor…');
  await new Promise((r) => setTimeout(r, 30));
  const G = flGrid(FL.warp);
  FL.G = G;
  const R = G.hl.length - 1, C = G.vl.length - 1;
  if (R < 3 || C < 10) throw Object.assign(new Error('Tablonun çizgileri bulunamadı.'), { tips: true });
  const cols = Array.from({ length: C }, (_, c) => { const b = flCellBox(G, Math.min(R - 1, 1), c); return b.x1 - b.x0; });
  const rowsH = Array.from({ length: R }, (_, r) => { const b = flCellBox(G, r, 0); return b.y1 - b.y0; });
  progress(0.1, 'OCR hazırlanıyor (ilk kullanımda indirilir)…');
  const eng = await flEngine();
  FL.eng = eng;
  if (FL.cancel) throw new Error('İptal edildi');
  const cellText = async (r, c, worker = eng.num) => {
    const b = flCellBox(G, r, c);
    if (b.x1 - b.x0 < 6 || b.y1 - b.y0 < 6) return { empty: true, b };
    const im = flCellImg(G, b, worker === eng.text);
    if (im.empty) return { empty: true, b };
    const o = await flRead(worker, im.canvas);
    return { empty: false, b, text: o.text, conf: o.conf, img: im.canvas };
  };
  // Nöbet hücresi: önce rakam okuyucu; sözlükte yoksa ya da güven düşükse serbest okuyucu (Yİ, Rp …)
  const codeCell = async (r, c) => {
    const a = await cellText(r, c);
    if (a.empty) return a;
    const sa = flSnap(a.text.replace(/\s+/g, ' '), a.conf, dict);
    if (sa.st === 'ok' && a.conf >= 55) return Object.assign(a, { snap: sa });
    const t2 = await flRead(eng.text, a.img);
    const sb = flSnap(t2.text, t2.conf, dict);
    if (sb.st !== 'bad' && sa.st !== 'bad' && sb.code === sa.code) return Object.assign(a, { snap: { code: sa.code, st: 'ok' }, conf: Math.max(a.conf, t2.conf) });
    if (sb.st === 'ok') return Object.assign(a, { text: t2.text, conf: t2.conf, snap: sb });
    if (sa.st !== 'bad') return Object.assign(a, { snap: { code: sa.code, st: 'unsure' } });
    if (sb.st !== 'bad') return Object.assign(a, { text: t2.text, conf: t2.conf, snap: { code: sb.code, st: 'unsure' } });
    return Object.assign(a, { text: t2.text || a.text, snap: { code: (t2.text || a.text).trim(), st: 'bad' } });
  };
  // 1) Gün başlığı satırı: 1, 2, 3 … dizisi
  progress(0.16, 'Gün başlıkları okunuyor…');
  let hdr = -1, off = 0, best = 0;
  const colMed = (() => { const a = cols.filter((x) => x > 8).sort((x, y) => x - y); return a[a.length >> 1] || 1; })();
  for (let r = 0; r < Math.min(R, 9) && best < 14; r++) {
    const votes = new Map();
    // geniş sütun (ad) gün olamaz (ölçü: ortanca sütun; tek bir dar sütun ölçüyü bozmasın); satırın hücreleri aynı anda okunur
    const cs = Array.from({ length: C }, (_, c) => c).filter((c) => cols[c] <= 2.5 * colMed);
    const ts = await Promise.all(cs.map((c) => cellText(r, c)));
    if (FL.cancel) throw new Error('İptal edildi');
    ts.forEach((t, i) => {
      const n = t.empty ? NaN : parseInt(String(t.text).replace(/[^0-9]/g, ''), 10);
      if (n >= 1 && n <= 31) votes.set(cs[i] - n, (votes.get(cs[i] - n) || 0) + 1);
    });
    for (const [o, v] of votes) if (v > best) { best = v; off = o; hdr = r; }
  }
  const warnings = [];
  if (best < 8) {
    // Yedek: art arda benzer genişlikte 28–31 sütun = günler
    const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
    let run = null;
    for (let i = 0; i < C; i++) {
      let j = i; const m0 = cols[i];
      while (j + 1 < C && Math.abs(cols[j + 1] - m0) < 0.35 * m0) j++;
      if (j - i + 1 >= 28 && (!run || j - i > run[1] - run[0])) run = [i, j];
    }
    if (!run) throw Object.assign(new Error('Gün sütunları (1–31) bulunamadı.'), { tips: true });
    off = run[0] - 1; hdr = rowsH.findIndex((h0) => h0 > 0.5 * med(rowsH));
    warnings.push('Gün numaraları okunamadı; sütun düzenine göre 1’den başlayarak sıralandı. Lütfen bir iki günü kontrol edin.');
  }
  const day1 = 1 + off;
  let lastCol = Math.min(C - 1, 31 + off);
  // 2) Ay / yıl: tablonun üstü ve fotoğrafın üst bölümü. Ayrı bir okuyucuyla satırlar okunurken aynı anda aranır (4.66.6);
  // satırlar 31 güne kadar okunur, ay bulununca fazlası atılır
  const ymP = (async () => {
    let found = '';
    try {
      const top = Math.max(0, Math.min(...FL.quad.map((p) => p[1])));
      const strips = [];
      if (top > 30) { const s = flCanvas(FL.src.width, top); s.getContext('2d').drawImage(FL.src, 0, 0); strips.push(flScaled(s, 1800).c); }
      if (hdr > 0) { const b = flCellBox(G, hdr - 1, 0); const s = flCanvas(G.w, Math.max(20, b.y1)); s.getContext('2d').drawImage(FL.warp, 0, 0); strips.push(flScaled(s, 1800).c); }
      // Tablonun hemen üstündeki şerit (başlık, “AY: … YIL: …”) perspektifi düzeltilerek
      {
        const q = FL.quad, f = 0.3, sx = 0.07;
        const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const up = (a, b) => [a[0] - (b[0] - a[0]) * f, a[1] - (b[1] - a[1]) * f];
        // Yanlara %7 taşan şerit: “AY: … YIL: …” çoğu zaman tablonun sağ ucunda
        const L0 = lerp(q[0], q[1], -sx), R0 = lerp(q[0], q[1], 1 + sx);
        const tl = up(L0, lerp(q[3], q[2], -sx)), tr = up(R0, lerp(q[3], q[2], 1 + sx));
        const cl = (p) => [Math.min(FL.src.width - 1, Math.max(0, p[0])), Math.min(FL.src.height - 1, Math.max(0, p[1]))];
        if (Math.min(tl[1], tr[1]) > -FL.src.height * 0.08) {
          const band = flWarp(FL.src, [cl(tl), cl(tr), cl(R0), cl(L0)]);
          strips.unshift(band);
        }
      }
      let txt = '';
      (await Promise.all(strips.map((s) => flRead(eng.title, s)))).forEach((o) => { txt += ' ' + o.text; });
      const mo = spFindMonth(txt);
      // Yıl tek başına yazılmamışsa başlıktaki tarihten (“… ARALIK AYI ÇALIŞMA LİSTESİ 01.12.2026”): ayı tutan tarih (4.66.5)
      const yr = spFindYear(txt) || (() => { const re = /(?:^|\D)\d{1,2}[./-](\d{1,2})[./-](20[2-9]\d)(?!\d)/g; let m; while ((m = re.exec(txt))) if (+m[1] === mo) return +m[2]; return 0; })();
      if (mo) found = `${yr || (FL.ctx.ym ? +FL.ctx.ym.slice(0, 4) : new Date().getFullYear())}-${String(mo).padStart(2, '0')}`;
      FL.titleText = txt;
    } catch (e) { /* ay elle seçilir */ }
    return found;
  })();
  ymP.catch(() => {});
  // 3) Ad sütunu: gün 1’in solundaki en geniş sütun
  let nameCol = -1;
  for (let c = 0; c < day1; c++) if (nameCol < 0 || cols[c] > cols[nameCol]) nameCol = c;
  if (nameCol < 0) throw Object.assign(new Error('Ad sütunu bulunamadı: tablonun sol kenarı kadrajda olmalı.'), { tips: true });
  const sumCols = {};
  // 5) Satırlar
  const ppl = [];
  let totals = null;
  const people = FL.people || [];
  const rowsAll = [];
  for (let r = hdr + 1; r < R; r++) rowsAll.push(r);
  const dataCells = rowsAll.length * (lastCol - day1 + 1);
  let done = 0;
  for (const r of rowsAll) {
    if (FL.cancel) throw new Error('İptal edildi');
    progress(0.28 + 0.68 * (done / Math.max(1, dataCells)), `Satırlar okunuyor (${ppl.length + 1}. kişi)…`);
    // Ad ve gün hücreleri aynı anda okunur (işçi havuzu)
    const dayCols = []; for (let c = day1; c <= lastCol; c++) dayCols.push(c);
    const cellP = Promise.all(dayCols.map((c) => codeCell(r, c).then((t) => { done++; return t; })));
    cellP.catch(() => {}); // ad “Toplam” çıkıp erken çıkılırsa yakalanmamış hata olmasın
    const nt = await cellText(r, nameCol, eng.text);
    // Ad zayıf okunduysa siyah-beyaz hâliyle bir kez daha (küçük, bulanık adlarda kimi zaman yalnız bu okunuyor — 4.66.5)
    if (!nt.empty && (nt.conf < 60 || flCleanName(nt.text).replace(/[^\p{L}]/gu, '').length < 4)) {
      const c0 = nt.img, c2 = flCanvas(c0.width, c0.height), x2 = c2.getContext('2d');
      x2.drawImage(c0, 0, 0);
      const d = x2.getImageData(0, 0, c2.width, c2.height);
      for (let i = 0; i < d.data.length; i += 4) d.data[i] = d.data[i + 1] = d.data[i + 2] = d.data[i] < 150 ? 0 : 255;
      x2.putImageData(d, 0, 0);
      const o2 = await flRead(eng.text, c2);
      const len = (t) => flCleanName(t).replace(/[^\p{L}]/gu, '').length;
      if (len(o2.text) >= 4 && (o2.conf > nt.conf || len(nt.text) < 4)) Object.assign(nt, { text: o2.text, conf: o2.conf });
    }
    const rawName = nt.empty ? '' : flCleanName(nt.text);
    const fn = spFold(rawName).replace(/[^a-z ]/g, '').trim();
    if (rawName && (FL_STOP.test(fn) || /^(to)?p?lam$|toplam/.test(fn.replace(/ /g, '')))) {
      if (/plam|toplam/.test(fn.replace(/ /g, ''))) {
        totals = {};
        await cellP.catch(() => {});
        const tt = await Promise.all(dayCols.map((c) => cellText(r, c)));
        tt.forEach((t, i) => { const n = t.empty ? NaN : parseInt(String(t.text).replace(/[^0-9]/g, ''), 10); if (n >= 0) totals[dayCols[i] - off] = n; });
      }
      await cellP.catch(() => {});
      break;
    }
    const cells = {};
    let any = 0, valid = 0;
    const got = await cellP;
    if (FL.cancel) throw new Error('İptal edildi');
    for (let k = 0; k < dayCols.length; k++) {
      const day = dayCols[k] - off;
      const t = got[k];
      if (t.empty) continue;
      any++;
      const s = t.snap;
      if (s.st !== 'bad') valid++;
      cells[day] = { code: s.code, raw: t.text, conf: t.conf, st: s.st, box: t.b };
      delete t.img;
    }
    if (!rawName && !any) continue; // boş numaralı satır
    // Adsız ve gün hücrelerinde 31’den büyük sayılar: “Toplam” satırı
    // (saat aralığı olarak okunan hücreler — “08:00-16:30” — toplam sayılmaz: ad okunamamış kişi satırı olabilir)
    if (!rawName && Object.values(cells).filter((x) => { const d = String(x.raw).replace(/[^0-9]/g, ''); return +d > 31 && !/:/.test(x.raw) && d.length < 7; }).length >= Math.max(2, any * 0.3)) {
      totals = {};
      Object.entries(cells).forEach(([d, x]) => { const n = parseInt(String(x.raw).replace(/[^0-9]/g, ''), 10); if (n >= 0) totals[d] = n; });
      break;
    }
    if (!rawName && valid < Math.max(2, any * 0.5)) continue; // gün adları vb. başlık satırı
    const listed = null;
    const sug = flNameMatch(rawName, people);
    // Ad: kayıtlı kişiyle yakın eşleşirse kayıtlı yazılış; kayıtlı olmayan ad net okunduysa olduğu gibi (listede kayıtsız kişi olabilir)
    const looksOk = /^[\p{Lu}\p{Ll}][\p{L}.'’-]+( [\p{L}.'’()-]+)+$/u.test(rawName) && rawName.length >= 5;
    let name = rawName, nameSt = rawName ? (nt.conf >= 65 && looksOk ? 'ok' : 'unsure') : 'bad';
    if (sug[0] && sug[0].sim >= 0.86 && (!sug[1] || sug[1].sim < sug[0].sim - 0.06)) { name = sug[0].name; nameSt = sug[0].sim >= 0.999 ? 'ok' : 'matched'; }
    ppl.push({ name, raw: rawName, nameSt, sug, nameBox: nt.b, cells, listed, row: r });
  }
  // Ay / yıl (satırlarla aynı anda arandı)
  let ym = await ymP;
  const ymRead = !!ym;
  if (!ym) { ym = FL.ctx.ym || ymNow(); warnings.push('Ay ve yıl fotoğrafta okunamadı; seçili ay kullanıldı. Üstten değiştirebilirsiniz.'); }
  // Ayın gün sayısı kadar gün sütunu (sağdaki özet sütunları gün sanılmasın). Ay fotoğraftan okunamadıysa 31 güne kadar okunur:
  // tahmin edilen ay kısaysa (ör. Şubat) sonradan seçilen uzun ayın son günleri boş kalmasın
  {
    const [yy, mm] = ym.split('-').map(Number), dim = ymRead ? new Date(yy, mm, 0).getDate() : 31;
    lastCol = Math.min(lastCol, off + dim);
    ppl.forEach((p) => Object.keys(p.cells).forEach((d) => { if (+d > dim) delete p.cells[d]; }));
    if (totals) Object.keys(totals).forEach((d) => { if (+d > dim) delete totals[d]; });
  }
  // Belirsiz saat aralıkları: tam ve temiz yazılmış (“08:00 16:30”) ve aynı kod tabloda en az 3 hücrede kesin okunduysa kesin
  // sayılır (ekran fotoğrafında iki okuyucu sık ayrışıyor; okunan değer doğru olduğu halde yarısı “belirsiz” çıkıyordu — 4.66.5)
  {
    const okN = new Map();
    ppl.forEach((p) => Object.values(p.cells).forEach((x) => { if (x.st === 'ok') okN.set(x.code, (okN.get(x.code) || 0) + 1); }));
    ppl.forEach((p) => Object.values(p.cells).forEach((x) => {
      if (x.st === 'unsure' && (okN.get(x.code) || 0) >= 3 && /^\d\d:\d\d\s*-?\s*\d\d:\d\d$/.test(String(x.raw || '').trim()) && flSnap(x.raw, 99, dict).code === x.code) x.st = 'ok';
    }));
  }
  // 6) “Çalıştığı saat” sütunu: gün sütunlarının sağında, okunan satır saatleriyle en çok tutan sütun (başlık okunamasa da bulunur)
  if (ppl.length >= 2 && lastCol < C - 1) {
    progress(0.97, 'Satır toplamları karşılaştırılıyor…');
    let bestC = -1, bestS = 0, vals = null;
    for (let c = lastCol + 1; c < Math.min(C, lastCol + 7); c++) {
      const v = [];
      let sc = 0;
      const ts = await Promise.all(ppl.map((p) => cellText(p.row, c)));
      for (let i = 0; i < ppl.length; i++) {
        const p = ppl[i], t = ts[i];
        const n = t.empty ? null : parseInt(String(t.text).replace(/[^0-9]/g, ''), 10);
        v.push(Number.isFinite(n) ? n : null);
        const h0 = Object.entries(p.cells).reduce((a, [d, x]) => a + flHours(x.code, dict), 0);
        if (n === h0 && n > 0) sc++;
      }
      if (sc > bestS) { bestS = sc; bestC = c; vals = v; }
    }
    if (bestC >= 0 && bestS >= Math.max(2, ppl.length * 0.4)) { sumCols.worked = bestC; ppl.forEach((p, i) => { p.listed = vals[i]; }); }
  }
  progress(1, 'Bitti');
  return { ym, people: ppl, totals, warnings, off, day1, lastCol, hdr, nameCol, sumCols };
}

/* ================================================================== */
/* Arayüz                                                              */
/* ================================================================== */
const FL_STEPS = ['Fotoğraf', 'Kırp', 'Oku', 'Kontrol'];
function flStepsBar() {
  return html`<ol class="fl-steps">${FL_STEPS.map((t, i) => html`<li class="${i + 1 === FL.step ? 'on' : i + 1 < FL.step ? 'done' : ''}"><span>${i + 1 < FL.step ? icon('check', 'sm') : i + 1}</span>${t}</li>`)}</ol>`;
}

/** Sihirbazı aç. ctx: { rosterId, ym, file } */
async function flOpen(ctx = {}) {
  if (FL.m) FL.m.close();
  Object.assign(FL, { step: 1, ctx, src: null, quad: null, warp: null, G: null, res: null, cancel: false, dirty: false, q: null });
  const r = ctx.rosterId ? rosterById(ctx.rosterId) : null;
  FL.ctx.rosterName = r ? r.name : '';
  FL.ctx.ym = ctx.ym || (r && typeof rmViewYm === 'function' ? rmViewYm(r) : '') || '';
  FL.ctx.canUpload = !!(r && isPublisher() && !r.linked);
  FL.m = openModal({ title: 'Fotoğraftan liste', size: 'full', body: html`<div class="fl-wrap" id="flWrap"></div>`, onClose: () => { FL.cancel = true; if (FL.eng) FL.eng.end(); FL.eng = null; FL.m = null; FL.src = FL.warp = FL.G = null; document.removeEventListener('paste', flPaste); } });
  FL.m.guard = () => FL.step === 4 && FL.dirty;
  document.addEventListener('paste', flPaste);
  if (!FL.people) api('people.list').then((x) => { FL.people = (x.people || []).map((p) => p.name).filter(Boolean); }).catch(() => { FL.people = []; });
  if (ctx.file) await flTake(ctx.file);
  else flDraw();
}
function flPaste(e) {
  if (FL.step !== 1) return;
  const it = [...((e.clipboardData && e.clipboardData.items) || [])].find((x) => x.type && x.type.startsWith('image/'));
  if (it) { e.preventDefault(); flTake(it.getAsFile()); }
}
function flDraw() {
  const w = $('#flWrap');
  if (!w) return;
  if (FL.step === 1) return flDrawPick(w);
  if (FL.step === 2) return flDrawCrop(w);
  if (FL.step === 3) return flDrawRead(w);
  return flDrawReview(w);
}

/* ---- 1) Fotoğraf ---- */
function flDrawPick(w) {
  setHTML(w, html`${flStepsBar()}
    <div class="fl-pick">
      <div class="fl-pick-btns">
        <label class="fl-big">${icon('camera', 'lg')}<b>Kamerayla çek</b><span>Listeyi şimdi fotoğraflayın</span><input type="file" hidden accept="image/*" capture="environment" data-change="fl-file"></label>
        <label class="fl-big">${icon('image', 'lg')}<b>Galeriden seç</b><span>Daha önce çekilmiş fotoğraf</span><input type="file" hidden accept="image/*" data-change="fl-file"></label>
      </div>
      <p class="tiny faint desk-only" style="text-align:center">Bilgisayarda fotoğrafı bu pencereye sürükleyebilir ya da Ctrl+V ile yapıştırabilirsiniz.</p>
      <div class="fl-tips card card-pad">
        <b class="small">İyi bir okuma için</b>
        <ul class="small">
          <li>${icon('scan', 'sm')}<span>Tablonun <b>dört köşesi</b> de kadrajda olsun; adlar ve 31. gün dahil.</span></li>
          <li>${icon('layers', 'sm')}<span>Kâğıdı düz bir yüzeye koyun, telefonu kâğıda <b>paralel</b> tutup üstten çekin.</span></li>
          <li>${icon('sun', 'sm')}<span><b>Aydınlık</b> bir yerde çekin; gölge ve parlama olmasın (flaş yerine gün ışığı).</span></li>
          <li>${icon('eye', 'sm')}<span>Yazılar <b>net</b> olsun: odaklanmasını bekleyin, yakınlaştırmak yerine yaklaşın.</span></li>
          <li>${icon('table', 'sm')}<span>Okunan tablo size gösterilir; şüpheli hücreleri kontrol edip düzeltirsiniz. Onaylamadan hiçbir şey kaydedilmez.</span></li>
        </ul>
        <p class="tiny faint">${icon('lock', 'sm')} Fotoğraf yalnız bu cihazda okunur, sunucuya gönderilmez. Listeye yüklerseniz yalnız oluşan Excel yüklenir.</p>
      </div>
    </div>`);
  const pick = w.querySelector('.fl-pick');
  pick.addEventListener('dragover', (e) => { e.preventDefault(); pick.classList.add('over'); });
  pick.addEventListener('dragleave', () => pick.classList.remove('over'));
  pick.addEventListener('drop', (e) => { e.preventDefault(); pick.classList.remove('over'); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) flTake(f); });
}
CHANGE['fl-file'] = (el) => { const f = el.files && el.files[0]; el.value = ''; if (f) flTake(f); };
async function flTake(file) {
  if (!file || !/^image\//.test(file.type || 'image/')) { toast('Bir fotoğraf seçin (JPG, PNG).', 'err'); return; }
  const w = $('#flWrap');
  if (w) setHTML(w, html`${flStepsBar()}<div class="fl-center"><span class="spinner"></span><p class="small muted">Fotoğraf açılıyor…</p></div>`);
  try {
    FL.src = await flDecode(file);
    FL.qual = flQuality(FL.src);
    try { FL.scr = flScreenPhoto(FL.src); } catch (e) { FL.scr = null; }
    FL.quad = flAutoQuad(FL.src);
    FL.autoFound = !!FL.quad;
    if (!FL.quad) FL.quad = flFullQuad(FL.src);
    FL.step = 2;
  } catch (e) {
    toast(e.message || 'Fotoğraf açılamadı', 'err');
    FL.step = 1;
  }
  // Tablo otomatik bulunduysa okuma kendiliğinden başlar (4.66.6); “Vazgeç” köşe adımına döner. Bulunamazsa köşeler elle.
  if (FL.step === 2 && FL.autoFound) { FL.auto = true; flRun(); return; }
  FL.auto = false;
  flDraw();
}

/* ---- 2) Kırp: dört köşe ---- */
function flDrawCrop(w) {
  const q = FL.qual || { warn: [] };
  setHTML(w, html`${flStepsBar()}
    <div class="fl-crop">
      <div class="fl-crop-tools row wrap">
        <span class="small grow fl-crop-hint">${FL.autoFound ? html`${icon('checkCircle', 'sm')} Tablo bulundu. Köşeleri tablonun <b>dış çizgisine</b> denk getirin.` : html`${icon('info', 'sm')} Köşeleri sürükleyip tablonun <b>dış çizgisine</b> getirin.`}</span>
        <button class="btn sm icon" data-act="fl-rot" data-d="-1" title="Sola döndür" aria-label="Sola döndür">${icon('rotL', 'sm')}</button>
        <button class="btn sm icon" data-act="fl-rot" data-d="1" title="Sağa döndür" aria-label="Sağa döndür">${icon('rotR', 'sm')}</button>
        <button class="btn sm" data-act="fl-auto">${icon('scan', 'sm')}<span>Otomatik bul</span></button>
        <button class="btn sm ghost" data-act="fl-all">Tamamı</button>
      </div>
      ${FL.scr && FL.scr.screen ? flScreenBox() : ''}
      ${q.warn.length ? html`<div class="mk-box warn fl-qual">${icon('alert', 'sm')}<div><b>Fotoğraf daha net olabilir</b><ul>${q.warn.map((t) => html`<li>${t}</li>`)}</ul><span class="tiny">Okumaya devam edebilir ya da <a href="#" data-act="fl-retake">yeniden çekebilirsiniz</a>.</span></div></div>` : ''}
      <div class="fl-stage" id="flStage"><canvas id="flCv"></canvas><svg class="fl-poly" id="flPoly"></svg>${[0, 1, 2, 3].map((i) => html`<div class="fl-h" data-i="${i}" role="slider" aria-label="Köşe ${i + 1}" tabindex="0"></div>`)}<canvas class="fl-loupe hidden" id="flLoupe" width="132" height="132"></canvas></div>
    </div>
    <div class="fl-foot row"><button class="btn" data-act="fl-retake">${icon('chevL', 'sm')}<span>Başka fotoğraf</span></button><span class="grow"></span><button class="btn primary" data-act="fl-go">${icon('scan', 'sm')}<span>Tabloyu oku</span></button></div>`);
  flMountCrop();
}
function flMountCrop() {
  const stage = $('#flStage'), cv = $('#flCv');
  if (!stage || !cv) return;
  const fit = () => {
    const maxW = (stage.parentElement && stage.parentElement.clientWidth) || 600, maxH = Math.max(240, window.innerHeight - 290);
    const k = Math.min(maxW / FL.src.width, maxH / FL.src.height);
    cv.width = Math.round(FL.src.width * k); cv.height = Math.round(FL.src.height * k);
    cv.style.width = cv.width + 'px'; cv.style.height = cv.height + 'px';
    stage.style.width = cv.width + 'px'; stage.style.height = cv.height + 'px';
    cv.getContext('2d').drawImage(FL.src, 0, 0, cv.width, cv.height);
    FL.vk = k;
    flPlace();
  };
  const loupe = $('#flLoupe');
  let drag = -1;
  const toImg = (e) => { const r = cv.getBoundingClientRect(); return [Math.min(FL.src.width, Math.max(0, (e.clientX - r.left) / FL.vk)), Math.min(FL.src.height, Math.max(0, (e.clientY - r.top) / FL.vk))]; };
  const showLoupe = (p) => {
    const L = loupe.getContext('2d'), z = 3 / FL.vk, s = 132 / z;
    L.fillStyle = '#fff'; L.fillRect(0, 0, 132, 132);
    L.drawImage(FL.src, p[0] - s / 2 / FL.vk * FL.vk, p[1] - s / 2, s, s, 0, 0, 132, 132);
    L.strokeStyle = '#e11d48'; L.lineWidth = 1.5; L.beginPath(); L.moveTo(66, 50); L.lineTo(66, 82); L.moveTo(50, 66); L.lineTo(82, 66); L.stroke();
    loupe.classList.remove('hidden');
    const cx = p[0] * FL.vk, cy = p[1] * FL.vk;
    loupe.style.left = (cx > cv.width / 2 ? cx - 150 : cx + 18) + 'px';
    loupe.style.top = Math.max(0, cy - 150) + 'px';
  };
  stage.querySelectorAll('.fl-h').forEach((h) => {
    h.addEventListener('pointerdown', (e) => { drag = +h.dataset.i; h.setPointerCapture(e.pointerId); e.preventDefault(); });
    h.addEventListener('pointermove', (e) => { if (drag !== +h.dataset.i) return; FL.quad[drag] = toImg(e); flPlace(); showLoupe(FL.quad[drag]); });
    const up = () => { drag = -1; loupe.classList.add('hidden'); };
    h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
    h.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      const i = +h.dataset.i, st = (e.shiftKey ? 10 : 2) / FL.vk;
      FL.quad[i] = [FL.quad[i][0] + d[0] * st, FL.quad[i][1] + d[1] * st];
      flPlace();
    });
  });
  fit();
  FL.onResize = () => { if (FL.step === 2) fit(); };
  window.addEventListener('resize', FL.onResize, { once: true });
}
function flPlace() {
  const k = FL.vk, poly = $('#flPoly'), cv = $('#flCv');
  if (!poly || !cv) return;
  poly.setAttribute('width', cv.width); poly.setAttribute('height', cv.height);
  poly.setAttribute('viewBox', `0 0 ${cv.width} ${cv.height}`);
  const pts = FL.quad.map(([x, y]) => `${(x * k).toFixed(1)},${(y * k).toFixed(1)}`).join(' ');
  poly.innerHTML = `<defs><mask id="flM"><rect width="100%" height="100%" fill="#fff"/><polygon points="${pts}" fill="#000"/></mask></defs><rect width="100%" height="100%" fill="rgba(15,23,42,.45)" mask="url(#flM)"/><polygon points="${pts}" fill="none" stroke="#7c3aed" stroke-width="2.5"/>`;
  document.querySelectorAll('#flStage .fl-h').forEach((h) => { const [x, y] = FL.quad[+h.dataset.i]; h.style.left = (x * k) + 'px'; h.style.top = (y * k) + 'px'; });
}
ACT['fl-rot'] = (el) => {
  const d = +el.dataset.d;
  const W = FL.src.width, H = FL.src.height;
  FL.src = flRotate(FL.src, d);
  FL.quad = FL.quad.map(([x, y]) => (d > 0 ? [H - y, x] : [y, W - x]));
  // köşe sırası: sol üst, sağ üst, sağ alt, sol alt
  FL.quad = d > 0 ? [FL.quad[3], FL.quad[0], FL.quad[1], FL.quad[2]] : [FL.quad[1], FL.quad[2], FL.quad[3], FL.quad[0]];
  flDraw();
};
ACT['fl-auto'] = () => { const q = flAutoQuad(FL.src); if (q) { FL.quad = q; FL.autoFound = true; flPlace(); toast('Tablo kenarları bulundu'); } else toast('Tablo kenarları otomatik bulunamadı; köşeleri elle yerleştirin.', 'err'); };
ACT['fl-all'] = () => { FL.quad = flFullQuad(FL.src, 0.01); flPlace(); };
ACT['fl-retake'] = (el, e) => { if (e) e.preventDefault(); FL.step = 1; FL.res = null; flDraw(); };
ACT['fl-go'] = () => { FL.auto = false; flRun(); };

/* ---- 3) Oku ---- */
function flDrawRead(w) {
  setHTML(w, html`${flStepsBar()}<div class="fl-center fl-reading"><div class="progress" style="width:min(420px,90%)"><span id="flBar" style="width:2%"></span></div><p class="small" id="flMsg">Hazırlanıyor…</p><p class="tiny faint">Okuma bu cihazda yapılır; listenin büyüklüğüne göre 20–60 saniye sürebilir.</p>${FL.auto ? html`<p class="tiny muted" data-fl-autorun>Tablo otomatik bulundu ve okunuyor. Köşeleri düzeltmek isterseniz “Vazgeç”e basın.</p>` : ''}<button class="btn sm" data-act="fl-cancel">Vazgeç</button></div>`);
}
ACT['fl-cancel'] = () => { FL.cancel = true; };
async function flRun() {
  FL.step = 3; FL.cancel = false;
  flDraw();
  const t0 = performance.now();
  try {
    const res = await flAnalyze((p, msg) => { const b = $('#flBar'), m = $('#flMsg'); if (b) b.style.width = Math.round(p * 100) + '%'; if (m) m.textContent = msg; });
    res.secs = Math.round((performance.now() - t0) / 1000);
    FL.res = res;
    flFinish();
    FL.step = 4; FL.dirty = false;
  } catch (e) {
    if (FL.eng) { FL.eng.end(); FL.eng = null; }
    if (!FL.m) return;
    if (/İptal/.test(e.message)) { FL.step = 2; flDraw(); return; }
    FL.step = 2;
    flDraw();
    const w = $('#flWrap .fl-crop');
    if (w) w.insertAdjacentHTML('afterbegin', fmtVal(html`<div class="mk-box err fl-qual">${icon('alert', 'sm')}<div><b>${e.message}</b><ul>
      <li>Köşelerin tablonun <b>dış çizgisinde</b> olduğundan emin olun.</li>
      <li>Fotoğrafı tablo kadrajı dolduracak kadar yakından, dik açıyla ve aydınlık bir yerde yeniden çekin.</li>
      <li>Liste çizgisiz (kenarlıksız) yazılmışsa bu sürüm okuyamaz; Excel dosyasını isteyin.</li>
      <li><b>Bilgisayar ekranındaki Excel’i fotoğrafladıysanız:</b> ekranın piksel deseni rakamları bozar. Excel dosyasını doğrudan yükleyin ya da bilgisayarda ekran görüntüsü alın. <a href="#" data-act="fl-excel">Excel dosyasını yükle</a></li></ul></div></div>`));
    return;
  } finally {
    if (FL.eng) { FL.eng.end(); FL.eng = null; }
  }
  flDraw();
}
/** Okuma sonrası: istatistik, uyarılar, toplam karşılaştırmaları */
function flFinish() {
  const R = FL.res, dict = shiftDict();
  const [y, m] = R.ym.split('-').map(Number);
  R.dim = new Date(y, m, 0).getDate();
  const hrs = (p) => Object.entries(p.cells).reduce((a, [d, c]) => a + (+d <= R.dim ? flHours(c.code, dict) : 0), 0);
  R.people.forEach((p) => { p.hours = hrs(p); });
  const unsure = [], bad = [];
  R.people.forEach((p, i) => Object.entries(p.cells).forEach(([d, c]) => { if (+d > R.dim) return; if (c.st === 'unsure') unsure.push([i, +d]); if (c.st === 'bad') bad.push([i, +d]); }));
  const rowsOff = R.people.filter((p) => p.listed != null && Math.abs(p.listed - p.hours) > 0.01);
  const colsOff = [];
  if (R.totals) for (let d = 1; d <= R.dim; d++) {
    if (R.totals[d] == null) continue;
    const s = R.people.reduce((a, p) => a + (p.cells[d] ? flHours(p.cells[d].code, dict) : 0), 0);
    if (Math.abs(s - R.totals[d]) > 0.01) colsOff.push(d);
  }
  const W = R.warnings.slice();
  const nCells = R.people.reduce((a, p) => a + Object.keys(p.cells).length, 0);
  if (!R.people.length) W.unshift('Hiç kişi satırı okunamadı.');
  // Okuma kendiliğinden başladıysa kırpma adımındaki fotoğraf kalitesi uyarıları burada
  if (FL.auto && FL.qual && FL.qual.warn.length) FL.qual.warn.forEach((t) => W.push(t));
  const scr = !!(FL.scr && FL.scr.screen);
  if (scr) W.push('Ekran fotoğrafı: ekranın piksel deseni bazı rakamları bozabilir; sarı hücreleri kontrol edin. Hatasız sonuç için Excel dosyasının kendisini yükleyebilirsiniz.');
  if (nCells && (unsure.length + bad.length) / nCells > (scr ? 0.25 : 0.12)) W.unshift(`Hücrelerin %${Math.round((unsure.length + bad.length) / nCells * 100)}’i belirsiz: fotoğraf yeterince net değil. Daha yakından, aydınlık ve dik açıyla yeniden çekmeniz önerilir.`);
  const noName = R.people.filter((p) => !p.name).length;
  if (noName) W.push(`${noName} satırda ad okunamadı; adı yazın ya da satırı silin.`);
  if (rowsOff.length) W.push(`${rowsOff.length} kişide okunan saat, listedeki “Çalıştığı saat” ile tutmuyor (satır kırmızı). O satırdaki hücreleri kontrol edin.`);
  if (colsOff.length) W.push(`${colsOff.length} günde okunan toplam, listedeki “Toplam” satırıyla tutmuyor (${colsOff.slice(0, 6).join(', ')}${colsOff.length > 6 ? '…' : ''}. gün).`);
  R.view = { warn: W, colsOff };
}
const flStats = () => {
  const R = FL.res; let n = 0, sh = 0, un = 0, bad = 0, ed = 0;
  const dim = R.dim || 31;
  R.people.forEach((p) => Object.entries(p.cells).filter(([d]) => +d <= dim).map(([, c]) => c).forEach((c) => { n++; if (flHours(c.code, shiftDict()) > 0) sh++; if (c.st === 'unsure') un++; if (c.st === 'bad') bad++; if (c.st === 'edited') ed++; }));
  const names = R.people.filter((p) => p.nameSt === 'unsure' || p.nameSt === 'bad').length;
  return { n, sh, un, bad, ed, names };
};

/** Tatil açıklaması: art arda aynı bayram günleri tek parça (“9–11 Ramazan Bayramı”), arife “yarım gün” */
function flHolText(days, holOf) {
  const parts = [];
  days.forEach((d) => {
    const h = holOf(d), base = h.half ? h.name + ' (yarım gün)' : String(h.name).replace(/\s*\d+\.\s*gün$/i, '');
    const last = parts[parts.length - 1];
    if (last && last.base === base && last.to === d - 1) last.to = d; else parts.push({ base, from: d, to: d });
  });
  return parts.map((x) => `${x.from}${x.to > x.from ? '–' + x.to : ''} ${x.base}`).join(' · ');
}
/* ---- 4) Kontrol ve düzenle ---- */
function flDrawReview(w) {
  const R = FL.res, dict = shiftDict();
  const [y, m] = R.ym.split('-').map(Number);
  const dim = R.dim = new Date(y, m, 0).getDate();
  const hol = typeof holidayMapOrNull === 'function' ? holidayMapOrNull() || {} : {};
  const iso = (d) => `${R.ym}-${String(d).padStart(2, '0')}`;
  const isWe = (d) => { const wd = new Date(y, m - 1, d).getDay(); return wd === 0 || wd === 6; };
  // Resmî tatil ve bayramlar ayrı renkte, adı başlıkta (4.66.7); arife yarım gün
  const holOf = (d) => hol[iso(d)] || null;
  const dc = (d) => [isWe(d) ? 'we' : '', holOf(d) ? (holOf(d).half ? 'hol half' : 'hol') : ''].filter(Boolean).join(' ');
  const holDays = Array.from({ length: dim }, (_, i) => i + 1).filter((d) => holOf(d));
  const WD = ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct'];
  const st = flStats();
  const todo = st.un + st.bad + st.names;
  R.people.forEach((p) => { p.hours = Object.entries(p.cells).reduce((a, [d, c]) => a + (+d <= dim ? flHours(c.code, dict) : 0), 0); });
  const colSum = (d) => R.people.reduce((a, p) => a + (p.cells[d] ? flHours(p.cells[d].code, dict) : 0), 0);
  const days = Array.from({ length: dim }, (_, i) => i + 1);
  setHTML(w, html`${flStepsBar()}
    <div class="fl-rev">
      <div class="fl-rev-top row wrap">
        <div class="fl-chips">
          <span class="fl-chip">${icon('users', 'sm')}<b>${R.people.length}</b> kişi</span>
          <span class="fl-chip">${icon('calendar', 'sm')}<b>${st.sh}</b> nöbet</span>
          <span class="fl-chip ${st.un ? 'warn' : 'ok'}">${icon('alert', 'sm')}<b>${st.un}</b> belirsiz</span>
          <span class="fl-chip ${st.bad ? 'err' : 'ok'}">${icon('x', 'sm')}<b>${st.bad}</b> okunamadı</span>
          ${st.names ? html`<span class="fl-chip warn">${icon('user', 'sm')}<b>${st.names}</b> ad kontrolü</span>` : ''}
          ${st.ed ? html`<span class="fl-chip info">${icon('edit', 'sm')}<b>${st.ed}</b> düzeltildi</span>` : ''}
        </div>
        <span class="grow"></span>
        <label class="small row" style="gap:6px">Ay <select class="select" data-change="fl-month" style="width:auto">${TR_MONTHS.map((t, i) => html`<option value="${i + 1}" ${i + 1 === m ? raw('selected') : ''}>${t}</option>`)}</select><input class="input" type="number" min="2020" max="2099" value="${y}" data-change="fl-year" style="width:84px"></label>
        ${todo ? html`<button class="btn sm primary" data-act="fl-next">${icon('chevR', 'sm')}<span>Sıradaki kontrol (${todo})</span></button>` : html`<span class="fl-chip ok">${icon('checkCircle', 'sm')}Kontrol edilecek hücre yok</span>`}
      </div>
      ${R.view.warn.length ? html`<div class="mk-box warn fl-qual">${icon('alert', 'sm')}<div><ul>${R.view.warn.map((t) => html`<li>${t}</li>`)}</ul><div class="row wrap" style="gap:12px">${R.view.warn.some((t) => /net değil|okunamadı/.test(t)) ? html`<a href="#" data-act="fl-retake" class="tiny">Fotoğrafı yeniden çek</a>` : ''}${FL.scr && FL.scr.screen ? html`<a href="#" data-act="fl-excel" class="tiny" data-fl-screen>Excel dosyasını yükle</a>` : ''}</div></div></div>` : ''}
      <div class="fl-legend tiny"><span><span class="lg unsure"></span>Belirsiz</span><span><span class="lg bad"></span>Okunamadı</span><span><span class="lg edited"></span>Düzeltildi</span><span><span class="lg we"></span>Hafta sonu</span>${holDays.length ? html`<span data-fl-hol><span class="lg hol"></span>Resmî tatil: ${flHolText(holDays, holOf)}</span>` : ''}<span class="desk-only">· Hücreye dokununca fotoğraftaki hali büyütülmüş görünür.</span></div>
      <div class="fl-grid-wrap"><table class="fl-grid">
        <thead><tr><th class="fl-n">#</th><th class="fl-name">Ad Soyad</th>${days.map((d) => html`<th class="${dc(d)} ${R.view.colsOff.includes(d) ? 'off' : ''}" title="${holOf(d) ? holOf(d).name + (holOf(d).half ? ' (yarım gün)' : '') : ''}"><b>${d}</b><i>${holOf(d) ? (holOf(d).half ? 'Arife' : 'Tatil') : WD[new Date(y, m - 1, d).getDay()]}</i></th>`)}<th class="fl-h">Saat</th>${R.people.some((p) => p.listed != null) ? html`<th class="fl-h" title="Listede yazan çalıştığı saat">Liste</th>` : ''}</tr></thead>
        <tbody>${R.people.map((p, i) => html`<tr class="${p.listed != null && Math.abs(p.listed - p.hours) > 0.01 ? 'off' : ''}">
          <td class="fl-n">${i + 1}</td>
          <td class="fl-name"><button type="button" class="fl-nb st-${p.nameSt}" data-act="fl-name" data-i="${i}" title="${p.raw && p.raw !== p.name ? 'Okunan: ' + p.raw : ''}">${p.name || html`<em>Ad okunamadı</em>`}${p.nameSt === 'matched' ? html` ${icon('checkCircle', 'sm')}` : ''}</button></td>
          ${days.map((d) => { const c = p.cells[d]; return html`<td class="${dc(d)}"><button type="button" class="fl-c ${c ? 'st-' + c.st : ''}" data-act="fl-cell" data-i="${i}" data-d="${d}" aria-label="${p.name} ${d}">${c ? flCodeHtml(c.code) : ''}</button></td>`; })}
          <td class="fl-h"><b>${p.hours}</b></td>${R.people.some((x) => x.listed != null) ? html`<td class="fl-h">${p.listed != null ? p.listed : ''}</td>` : ''}</tr>`)}
          <tr class="fl-add"><td></td><td colspan="${dim + 2}"><button type="button" class="btn sm ghost" data-act="fl-addrow">${icon('plus', 'sm')}Satır ekle</button></td></tr>
        </tbody>
        <tfoot><tr><td></td><td class="fl-name">Gün toplamı (saat)</td>${days.map((d) => html`<td class="${R.view.colsOff.includes(d) ? 'off' : ''}" title="${R.totals && R.totals[d] != null ? 'Listede: ' + R.totals[d] : ''}">${colSum(d) || ''}</td>`)}<td></td>${R.people.some((p) => p.listed != null) ? html`<td></td>` : ''}</tr></tfoot>
      </table></div>
      <p class="tiny faint">Okuma ${R.secs || 0} sn sürdü · ${FL.ctx.rosterName ? `“${FL.ctx.rosterName}” listesi` : 'Liste'} · ${TR_MONTHS[m - 1]} ${y}</p>
    </div>
    <div class="fl-foot row wrap">
      <button class="btn" data-act="fl-back-crop">${icon('chevL', 'sm')}<span>Köşelere dön</span></button>
      <button class="btn" data-act="fl-photo">${icon('image', 'sm')}<span>Fotoğraf</span></button>
      <span class="grow"></span>
      <button class="btn" data-act="fl-xlsx">${icon('download', 'sm')}<span>Excel indir</span></button>
      ${FL.ctx.canUpload ? html`<button class="btn primary" data-act="fl-upload">${icon('upload', 'sm')}<span>Listeye yükle</span></button>` : ''}
    </div>`);
}
CHANGE['fl-month'] = (el) => { FL.res.ym = `${FL.res.ym.slice(0, 4)}-${String(+el.value).padStart(2, '0')}`; FL.dirty = true; flFinish(); flDraw(); };
CHANGE['fl-year'] = (el) => { const y = Math.max(2020, Math.min(2099, +el.value || new Date().getFullYear())); FL.res.ym = `${y}-${FL.res.ym.slice(5)}`; FL.dirty = true; flFinish(); flDraw(); };
ACT['fl-back-crop'] = async () => { if (FL.dirty && !(await confirmDialog({ title: 'Köşelere dönülsün mü?', text: 'Yaptığınız düzeltmeler silinir; tablo yeniden okunur.', ok: 'Dön' }))) return; FL.step = 2; flDraw(); };
ACT['fl-photo'] = () => {
  if (!FL.warp) return;
  const u = FL.warp.toDataURL('image/jpeg', 0.95);
  openModal({ title: 'Düzleştirilmiş fotoğraf', size: 'wide', body: html`<div class="fl-photo"><img src="${u}" alt="Düzleştirilmiş liste fotoğrafı"></div>` });
};

/** Hücrenin fotoğraftaki hali: hücre + çevresi büyütülmüş, hücre çerçeveli */
function flPreview(box, wide) {
  if (!FL.warp || !box) return null;
  const cw = box.x1 - box.x0, ch = box.y1 - box.y0;
  const mx = wide ? cw * 0.4 : cw * 1.4, my = ch * 0.9;
  const sx = Math.max(0, box.x0 - mx), sy = Math.max(0, box.y0 - my), sw = Math.min(FL.warp.width - sx, cw + 2 * mx), sh = Math.min(FL.warp.height - sy, ch + 2 * my);
  const k = Math.min(3.5, 320 / sw);
  const o = flCanvas(sw * k, sh * k), x = o.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(FL.warp, sx, sy, sw, sh, 0, 0, o.width, o.height);
  x.strokeStyle = '#7c3aed'; x.lineWidth = 3;
  x.strokeRect((box.x0 - sx) * k, (box.y0 - sy) * k, cw * k, ch * k);
  return o.toDataURL('image/png');
}
function flNextTodo(fromI = -1, fromD = 0) {
  const R = FL.res;
  const list = [];
  R.people.forEach((p, i) => {
    if (p.nameSt === 'unsure' || p.nameSt === 'bad') list.push({ i, d: 0 });
    Object.keys(p.cells).map(Number).filter((d) => d <= (R.dim || 31)).sort((a, b) => a - b).forEach((d) => { const c = p.cells[d]; if (c.st === 'unsure' || c.st === 'bad') list.push({ i, d }); });
  });
  if (!list.length) return null;
  return list.find((x) => x.i > fromI || (x.i === fromI && x.d > fromD)) || list[0];
}
ACT['fl-next'] = () => { const n = flNextTodo(); if (!n) return; if (n.d) flEditCell(n.i, n.d); else flEditName(n.i); };
ACT['fl-cell'] = (el) => flEditCell(+el.dataset.i, +el.dataset.d);
ACT['fl-name'] = (el) => flEditName(+el.dataset.i);

function flEditCell(i, d) {
  const R = FL.res, p = R.people[i], c = p.cells[d] || null, dict = shiftDict();
  let box = c && c.box;
  if (!box && FL.G && p.row != null && R.off != null) { const col = d + R.off; if (col >= 0 && col < FL.G.vl.length - 1) box = flCellBox(FL.G, p.row, col); }
  const prev = flPreview(box, false);
  const top = ['8', '16', '24', ...dict.filter((x) => !['8', '16', '24'].includes(x.code)).map((x) => x.code)].filter((v, j, a) => a.indexOf(v) === j).slice(0, 14);
  const [y, m] = R.ym.split('-').map(Number);
  const wd = new Date(y, m - 1, d).toLocaleDateString('tr-TR', { weekday: 'long' });
  const em = openModal({ title: `${p.name || 'Ad okunamadı'} · ${d} ${TR_MONTHS[m - 1]} ${wd}`, size: 'narrow', body: html`<div class="stack fl-ed">
      ${prev ? html`<div class="fl-prev"><img src="${prev}" alt="Fotoğraftaki hücre"></div>` : html`<p class="tiny faint">Bu hücrenin fotoğrafı yok.</p>`}
      ${c ? html`<p class="tiny ${c.st === 'bad' ? 'err-text' : c.st === 'unsure' ? 'warn-text' : 'faint'}">${c.st === 'edited' ? 'Elle düzeltildi' : `Okunan: “${c.raw || '—'}”`}${c.st !== 'edited' && c.conf != null ? ` · güven %${c.conf}` : ''}${c.st === 'bad' ? ' · sözlükte yok' : ''}</p>` : ''}
      <div class="field"><label>Kod</label><input class="input" id="flCode" value="${c ? c.code : ''}" autocomplete="off" placeholder="ör. 8, 16, 24, Yİ" list="flCodes"><datalist id="flCodes">${dict.map((x) => html`<option value="${x.code}">${x.label}</option>`)}</datalist><p class="hint" id="flCodeHint"></p></div>
      <div class="fl-codes">${top.map((t) => html`<button type="button" class="code-chip tone-${typeof planTone === 'function' ? planTone(t) : 'x'}" data-v="${t}">${t}</button>`)}<button type="button" class="btn sm ghost" data-v="">${icon('x', 'sm')}Boş</button></div>
    </div>`,
  foot: html`<button class="btn" data-act="close-modal">Vazgeç</button><button class="btn" data-ok="1">Kaydet</button><button class="btn primary" data-ok="2">Kaydet, sıradaki</button>` });
  const inp = $('#flCode', em.el), hint = $('#flCodeHint', em.el);
  const desc = () => { const v = inp.value.trim(); if (!v) { hint.textContent = 'Boş: o gün nöbet yok'; return; } const k = classifyCode(v, dict); hint.textContent = flInDict(v, dict) ? (typeof shiftDesc === 'function' ? shiftDesc(k) : k.label) : k && k.hours ? `${k.label} · ${k.hours} saat (sözlükte yok)` : 'Sözlükte olmayan kod: saat hesaplanmaz'; };
  inp.addEventListener('input', desc); desc();
  setTimeout(() => { inp.focus(); inp.select(); }, 50);
  const save = (next) => {
    const v = inp.value.trim();
    const code = v && flInDict(v, dict) ? flCanon(v, dict) : v;
    if (!code) delete p.cells[d];
    else p.cells[d] = Object.assign({}, c || {}, { code, st: 'edited', box: box || null });
    FL.dirty = true;
    em.close();
    flFinish();
    flDraw();
    if (next) { const n = flNextTodo(i, d); if (n) { if (n.d) flEditCell(n.i, n.d); else flEditName(n.i); } else toast('Kontrol edilecek hücre kalmadı'); }
  };
  em.el.querySelectorAll('.fl-codes [data-v]').forEach((b) => b.addEventListener('click', () => { inp.value = b.dataset.v; desc(); save(true); }));
  em.el.querySelector('[data-ok="1"]').addEventListener('click', () => save(false));
  em.el.querySelector('[data-ok="2"]').addEventListener('click', () => save(true));
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(true); } });
}
function flEditName(i) {
  const R = FL.res, p = R.people[i];
  const prev = flPreview(p.nameBox, true);
  const sug = flNameMatch(p.raw || p.name, FL.people || []).filter((s) => s.sim > 0.45);
  const em = openModal({ title: `${i + 1}. satır · ad`, size: 'narrow', body: html`<div class="stack fl-ed">
      ${prev ? html`<div class="fl-prev"><img src="${prev}" alt="Fotoğraftaki ad"></div>` : ''}
      ${p.raw ? html`<p class="tiny faint">Okunan: “${p.raw}”</p>` : ''}
      <div class="field"><label>Ad Soyad</label><input class="input" id="flNm" value="${p.name}" autocomplete="off" list="flPpl"><datalist id="flPpl">${(FL.people || []).map((n) => html`<option value="${n}"></option>`)}</datalist></div>
      ${sug.length ? html`<div><span class="tiny faint">Kayıtlı kişilerden:</span><div class="fl-codes">${sug.map((s) => html`<button type="button" class="btn sm" data-v="${s.name}">${s.name} <span class="faint">%${Math.round(s.sim * 100)}</span></button>`)}</div></div>` : ''}
      <button type="button" class="btn sm ghost danger" data-del="1" style="align-self:flex-start">${icon('trash', 'sm')}Bu satırı sil</button>
    </div>`,
  foot: html`<button class="btn" data-act="close-modal">Vazgeç</button><button class="btn primary" data-ok="1">Kaydet</button>` });
  const inp = $('#flNm', em.el);
  setTimeout(() => inp.focus(), 50);
  const save = () => { const v = inp.value.trim().replace(/\s+/g, ' '); p.name = v; p.nameSt = v ? 'edited' : 'bad'; FL.dirty = true; em.close(); flFinish(); flDraw(); };
  em.el.querySelectorAll('.fl-codes [data-v]').forEach((b) => b.addEventListener('click', () => { inp.value = b.dataset.v; save(); }));
  em.el.querySelector('[data-ok]').addEventListener('click', save);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
  em.el.querySelector('[data-del]').addEventListener('click', () => { R.people.splice(i, 1); FL.dirty = true; em.close(); flFinish(); flDraw(); });
}
ACT['fl-addrow'] = () => { FL.res.people.push({ name: '', raw: '', nameSt: 'bad', sug: [], cells: {}, listed: null, row: null }); FL.dirty = true; flFinish(); flDraw(); flEditName(FL.res.people.length - 1); };

/* ---- Excel ---- */
async function flXlsx() {
  await loadVendor('exceljs');
  const R = FL.res, dict = shiftDict();
  const [y, m] = R.ym.split('-').map(Number);
  const dim = new Date(y, m, 0).getDate();
  const hol = typeof holidayMapOrNull === 'function' ? holidayMapOrNull() || {} : {};
  const isHol = (d) => !!hol[`${R.ym}-${String(d).padStart(2, '0')}`];
  const isWe = (d) => { const wd = new Date(y, m - 1, d).getDay(); return wd === 0 || wd === 6 || isHol(d); };
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(`${TR_MONTHS[m - 1]} ${y}`, { views: [{ state: 'frozen', xSplit: 2, ySplit: 2 }] });
  const title = `${FL.ctx.rosterName ? FL.ctx.rosterName.toLocaleUpperCase('tr-TR') + ' · ' : ''}${TR_MONTHS[m - 1].toLocaleUpperCase('tr-TR')} ${y} NÖBET LİSTESİ`;
  ws.addRow([title]);
  ws.mergeCells(1, 1, 1, dim + 3);
  ws.getRow(1).font = { bold: true, size: 13 };
  ws.getRow(1).alignment = { horizontal: 'center' };
  ws.addRow(['S. No', 'Ad Soyad', ...Array.from({ length: dim }, (_, i) => i + 1), 'Toplam saat']);
  const people = R.people.filter((p) => p.name);
  people.forEach((p, i) => {
    const row = [i + 1, p.name];
    let h = 0;
    for (let d = 1; d <= dim; d++) { const c = p.cells[d]; const v = c ? c.code : ''; row.push(/^\d+$/.test(v) ? +v : v); h += c ? flHours(c.code, dict) : 0; }
    row.push(h);
    ws.addRow(row);
  });
  const thin = { style: 'thin', color: { argb: 'FF9CA3AF' } };
  const last = people.length + 2;
  for (let r = 2; r <= last; r++) {
    const row = ws.getRow(r);
    for (let c = 1; c <= dim + 3; c++) {
      const cell = row.getCell(c);
      cell.border = { top: thin, left: thin, bottom: thin, right: thin };
      cell.alignment = { horizontal: c === 2 ? 'left' : 'center', vertical: 'middle' };
      if (c >= 3 && c <= dim + 2 && isWe(c - 2)) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isHol(c - 2) ? 'FFFDE2E2' : 'FFE5E7EB' } };
      if (r === 2) { cell.font = { bold: true }; if (!(c >= 3 && c <= dim + 2 && isWe(c - 2))) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } }; }
    }
  }
  ws.getColumn(1).width = 6; ws.getColumn(2).width = 28;
  for (let c = 3; c <= dim + 2; c++) ws.getColumn(c).width = 4.6;
  ws.getColumn(dim + 3).width = 12;
  const buf = await wb.xlsx.writeBuffer();
  const base = `${FL.ctx.rosterName ? FL.ctx.rosterName.replace(/[\\/:*?"<>|]+/g, ' ').trim() + ' - ' : ''}${TR_MONTHS[m - 1]} ${y} (fotoğraftan).xlsx`;
  return new File([buf], base, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
async function flCheckBefore() {
  const st = flStats(), R = FL.res;
  const left = st.un + st.bad;
  const noName = R.people.filter((p) => !p.name).length;
  if (!R.people.length) { toast('Tabloda kişi yok.', 'err'); return false; }
  if (left || noName || st.names) {
    const parts = [];
    if (left) parts.push(`${left} hücre kontrol edilmedi`);
    if (st.names) parts.push(`${st.names} ad kontrol edilmedi`);
    if (noName) parts.push(`${noName} satırın adı yok (bu satırlar alınmaz)`);
    return confirmDialog({ title: 'Kontrol edilmeyen yerler var', text: parts.join(', ') + '. Yine de devam edilsin mi? (Belirsiz hücreler okunduğu gibi yazılır.)', ok: 'Devam et' });
  }
  return true;
}
ACT['fl-xlsx'] = async (el) => {
  if (!(await flCheckBefore())) return;
  await busy(el, async () => {
    const f = await flXlsx();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    FL.dirty = false;
    toast('Excel indirildi');
  });
};
ACT['fl-upload'] = async (el) => {
  if (!(await flCheckBefore())) return;
  const r = rosterById(FL.ctx.rosterId);
  if (!r) { toast('Liste bulunamadı', 'err'); return; }
  const [y, m] = FL.res.ym.split('-').map(Number);
  const ntf = await askNotify({ title: 'Listeye yüklensin mi?', text: `“${r.name}” · ${TR_MONTHS[m - 1]} ${y} için oluşturulan Excel yeni sürüm olarak yüklenir; nöbetler takvimlere işlenir. Fotoğrafın kendisi yüklenmez.`, ok: 'Yükle' });
  if (!ntf) return;
  if (typeof RS !== 'undefined' && RS.busy) { toast('Başka bir yükleme sürüyor; bitince tekrar deneyin. Tablonuz burada duruyor.', 'err'); return; }
  await busy(el, async () => {
    const f = await flXlsx();
    FL.dirty = false;
    const ym = FL.res.ym;
    if (FL.m) FL.m.close();
    RS.active = r.id;
    await uploadRosterFile(f, { ym, fromPhoto: true, ntf });
  });
};

/** Liste yüklemesinde fotoğraf seçilince sor: tabloya çevir ya da fotoğraf olarak yükle */
function flAskImage() {
  return new Promise((resolve) => {
    let done = false;
    const m = openModal({ title: 'Fotoğraf seçtiniz', size: 'narrow', body: html`<div class="stack"><p class="small">Bu fotoğraftaki nöbet tablosu okunup <b>Excel’e çevrilsin</b> mi? Böylece nöbetler takvimlere, saat hesaplarına ve “Kim nöbette”ye işlenir.</p><p class="tiny faint">Fotoğraf olarak yüklerseniz yalnız görüntü olarak görünür; nöbetler okunmaz.</p></div>`,
      foot: html`<button class="btn" data-c="img">Fotoğraf olarak yükle</button><button class="btn primary" data-c="ocr">${icon('scan', 'sm')}Tabloya çevir</button>`, onClose: () => { if (!done) resolve(null); } });
    m.el.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { done = true; resolve(b.dataset.c); m.close(); }));
  });
}
ACT['fl-open'] = (el, e) => { if (e) e.preventDefault(); flOpen({ rosterId: (el && el.dataset.id ? +el.dataset.id : RS.active) || 0 }); };
