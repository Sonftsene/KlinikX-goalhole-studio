/* dupcii — Klinik Araçlar › Hesaplayıcılar (5.1.0)
   Skorlar ve klinik formüller; tamamı tarayıcıda hesaplanır, girilen değerler sunucuya gitmez, saklanmaz.
   Bu dosya yalnız Hesaplayıcılar ilk açıldığında yüklenir (klinik.js → kxLoadHesap).
   Her hesaplayıcı: { key, name, cat, kw, desc, f: alanlar, calc(v) → sonuç, formula, ref }
   Alan: { id, l: etiket, t: 'n' sayı | 's' seçim | 'c' onay kutusu (p puan) | 'd' tarih | 'u' üre/BUN, u: birim, min, max, opts, def, opt: isteğe bağlı }
   Sonuç: { v: değer, u: birim, band: ok | warn | danger | info, txt: yorum, rows: [[etiket, değer]], notes: [], copy } */
'use strict';

/* ---------------- Yardımcılar ---------------- */
const khF = (x, d = 1) => kxFmt(x, d);
/** Eşik tablosu: [[üst sınır (dahil değil), band, metin]] — son satır sınırsız */
/** Ekranda görünen (yuvarlanmış) değer: yorum ve renk buna göre verilir */
const khR = (x, d) => Number(x.toFixed(d));
function khBand(x, rows) { for (const r of rows) if (r[0] == null || x < r[0]) return { band: r[1], txt: r[2] }; return { band: 'info', txt: '' }; }
/** Puan tablosu: ilk koşulu sağlayan satırın puanı */
const khPts = (x, rows) => { for (const [ok, p] of rows) if (ok(x)) return p; return 0; };
const YN = [['0', 'Hayır'], ['1', 'Evet']];
const SEX = [['m', 'Erkek'], ['f', 'Kadın']];
/** Toplam vücut suyu katsayısı (Adrogué-Madias) */
const khTbwF = (sex, age) => (age < 18 ? 0.6 : sex === 'f' ? (age >= 65 ? 0.45 : 0.5) : (age >= 65 ? 0.5 : 0.6));
/** PBW / ARDSNet ideal kilo (cm) */
const khPbw = (sex, cm) => (sex === 'f' ? 45.5 : 50) + 0.91 * (cm - 152.4);
/** Tarih: YYYY-AA-GG → gün başı UTC */
const khDay = (s) => { const [y, m, d] = String(s).split('-').map(Number); return Date.UTC(y, m - 1, d); };
const khDateTxt = (ms) => new Date(ms).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long', timeZone: 'UTC' });
const khToday = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const khGa = (days) => Math.floor(days / 7) + ' hafta ' + (days % 7) + ' gün';
/** Seçimdeki puanları ve işaretli kutuları topla */
function khSum(v, ids) { return ids.reduce((a, id) => a + (typeof v[id] === 'number' ? v[id] : +v[id] || 0), 0); }
const FIO2 = { id: 'fio2', l: 'FiO₂', t: 'n', u: '% ya da 0,21–1', min: 0.21, max: 100, fio2: true };

/* ---------------- Hesaplayıcılar ---------------- */
const KH_CALCS = [
  /* ===== Hemodinami ===== */
  { key: 'map', name: 'Ortalama arter basıncı (MAP)', cat: 'Hemodinami', kw: 'ortalama arteriyel basinc mean arterial pressure',
    desc: 'Sistolik ve diyastolik basınçtan ortalama arter basıncı.',
    f: [{ id: 'sbp', l: 'Sistolik', t: 'n', u: 'mmHg', min: 30, max: 300 }, { id: 'dbp', l: 'Diyastolik', t: 'n', u: 'mmHg', min: 10, max: 200 }],
    calc(v) {
      if (v.dbp >= v.sbp) throw new Error('Diyastolik basınç sistolikten küçük olmalı.');
      const m = (v.sbp + 2 * v.dbp) / 3;
      return { v: khF(m, 0), u: 'mmHg', ...khBand(khR(m, 0), [[65, 'danger', 'MAP < 65 mmHg: doku perfüzyonu için çoğu şok protokolünün hedefinin altında.'], [100, 'ok', 'Olağan aralık (hedef çoğunlukla ≥ 65 mmHg).'], [null, 'warn', 'Yüksek ortalama basınç.']]),
        rows: [['Nabız basıncı', khF(v.sbp - v.dbp, 0) + ' mmHg']] };
    }, formula: 'MAP = (SKB + 2 × DKB) / 3', ref: 'Standart fizyoloji formülü; Surviving Sepsis Campaign 2021 (MAP hedefi 65 mmHg).' },
  { key: 'shockindex', name: 'Şok indeksi', cat: 'Hemodinami', kw: 'shock index si nabiz sistolik',
    desc: 'Nabız / sistolik basınç; gizli hipoperfüzyonun hızlı göstergesi.',
    f: [{ id: 'hr', l: 'Nabız', t: 'n', u: '/dk', min: 20, max: 300 }, { id: 'sbp', l: 'Sistolik', t: 'n', u: 'mmHg', min: 30, max: 300 }, { id: 'age', l: 'Yaş (isteğe bağlı)', t: 'n', u: 'yıl', min: 0, max: 120, opt: true }],
    calc(v) {
      const si = v.hr / v.sbp;
      const r = { v: khF(si, 2), u: '', ...khBand(khR(si, 2), [[0.5, 'info', 'Olağandan düşük.'], [0.7, 'ok', 'Olağan aralık (0,5–0,7).'], [1.0, 'warn', '≥ 0,7: artmış; yakından izleyin.'], [null, 'danger', '≥ 1,0: belirgin hipoperfüzyon / kan kaybı olasılığı yüksek.']]) };
      if (v.age != null) r.rows = [['Yaşla çarpılmış şok indeksi', khF(si * v.age, 1) + (v.age >= 65 && si * v.age >= 50 ? ' (≥ 50: yaşlıda yüksek risk)' : '')]];
      return r;
    }, formula: 'Şok indeksi = nabız / sistolik basınç', ref: 'Allgöwer & Burri 1967; yaşla çarpılmış ŞI: Zarzaur 2008.' },

  /* ===== Solunum ve ventilatör ===== */
  { key: 'pfratio', name: 'P/F oranı (PaO₂/FiO₂)', cat: 'Solunum', kw: 'pf orani ards berlin oksijenasyon',
    desc: 'Oksijenasyonu ve ARDS şiddetini (Berlin) sınıflar.',
    f: [{ id: 'pao2', l: 'PaO₂', t: 'n', u: 'mmHg', min: 20, max: 700 }, FIO2, { id: 'peep', l: 'PEEP / CPAP', t: 'n', u: 'cmH₂O', min: 0, max: 30, opt: true }],
    calc(v) {
      const pf = khR(v.pao2 / v.fio2, 0);
      const b = pf <= 100 ? ['danger', '≤ 100: ağır ARDS aralığı (Berlin).'] : pf <= 200 ? ['danger', '101–200: orta ARDS aralığı.'] : pf <= 300 ? ['warn', '201–300: hafif ARDS aralığı.'] : ['ok', '> 300: ARDS ölçütü karşılanmıyor.'];
      const r = { v: khF(pf, 0), u: 'mmHg', band: b[0], txt: b[1] };
      r.notes = ['Berlin tanımı ayrıca PEEP / CPAP ≥ 5 cmH₂O, 1 hafta içinde başlangıç, iki taraflı opasite ve kalp yetmezliğiyle açıklanamayan ödem ister.'];
      if (v.peep != null && v.peep < 5) r.notes.unshift('PEEP < 5 cmH₂O: Berlin sınıflaması bu değerle uygulanmaz.');
      return r;
    }, formula: 'P/F = PaO₂ / FiO₂ (FiO₂ 0,21–1)', ref: 'ARDS Definition Task Force, JAMA 2012 (Berlin tanımı).' },
  { key: 'aa_gradient', name: 'A-a oksijen gradyanı', cat: 'Solunum', kw: 'alveolar arteriyel gradient aa gradyan',
    desc: 'Alveol ve arter oksijeni farkı; beklenen değer yaşa göre.',
    f: [{ id: 'pao2', l: 'PaO₂', t: 'n', u: 'mmHg', min: 20, max: 700 }, { id: 'paco2', l: 'PaCO₂', t: 'n', u: 'mmHg', min: 10, max: 150 }, FIO2,
      { id: 'age', l: 'Yaş', t: 'n', u: 'yıl', min: 0, max: 120 }, { id: 'patm', l: 'Atmosfer basıncı', t: 'n', u: 'mmHg', min: 400, max: 800, def: '760' }],
    calc(v) {
      const pA = v.fio2 * (v.patm - 47) - v.paco2 / 0.8, g = pA - v.pao2, exp = v.age / 4 + 4;
      return { v: khF(g, 0), u: 'mmHg', band: g > exp ? 'warn' : 'ok', txt: g > exp ? 'Yaşa göre beklenenden yüksek: V/Q uyumsuzluğu, şant ya da difüzyon bozukluğu düşünülür.' : 'Yaşa göre beklenen sınırda.',
        rows: [['Alveoler PO₂ (PAO₂)', khF(pA, 0) + ' mmHg'], ['Yaşa göre beklenen üst sınır', khF(exp, 0) + ' mmHg']],
        notes: ['Hesap solunum katsayısını 0,8 ve su buharı basıncını 47 mmHg kabul eder; yüksek FiO₂’de gradyan doğal olarak büyür.'] };
    }, formula: 'PAO₂ = FiO₂ × (Patm − 47) − PaCO₂ / 0,8 · A-a = PAO₂ − PaO₂ · beklenen ≈ yaş / 4 + 4', ref: 'Alveoler gaz denklemi; Mellemgaard 1966 (yaşa göre beklenen).' },
  { key: 'oxygenation_index', name: 'Oksijenasyon indeksi (OI)', cat: 'Solunum', kw: 'oi oxygenation index pediatrik pards ecmo',
    desc: 'Ortalama hava yolu basıncını da hesaba katan oksijenasyon ölçüsü (çocuk ve yenidoğanda).',
    f: [FIO2, { id: 'paw', l: 'Ortalama hava yolu basıncı', t: 'n', u: 'cmH₂O', min: 1, max: 60 }, { id: 'pao2', l: 'PaO₂', t: 'n', u: 'mmHg', min: 20, max: 700 }],
    calc(v) {
      const oi = (v.fio2 * 100 * v.paw) / v.pao2;
      return { v: khF(oi, 1), u: '', ...khBand(khR(oi, 1), [[4, 'ok', '< 4: PARDS ölçütü yok.'], [8, 'warn', '4–8: hafif PARDS (PALICC-2).'], [16, 'danger', '8–16: orta PARDS.'], [null, 'danger', '≥ 16: ağır PARDS; yenidoğanda OI > 40 ECMO için değerlendirilir.']]) };
    }, formula: 'OI = FiO₂ (%) × ortalama hava yolu basıncı / PaO₂', ref: 'PALICC-2, Pediatr Crit Care Med 2023.' },
  { key: 'rox', name: 'ROX indeksi', cat: 'Solunum', kw: 'rox hfnc yuksek akim nazal',
    desc: 'Yüksek akımlı nazal oksijende entübasyon gereksinimini öngörür.',
    f: [{ id: 'spo2', l: 'SpO₂', t: 'n', u: '%', min: 50, max: 100 }, FIO2, { id: 'rr', l: 'Solunum sayısı', t: 'n', u: '/dk', min: 4, max: 80 }],
    calc(v) {
      const rox = (v.spo2 / v.fio2) / v.rr;
      return { v: khF(rox, 2), u: '', ...khBand(khR(rox, 2), [[3.85, 'danger', '< 3,85: HFNC başarısızlığı riski yüksek; entübasyonu geciktirmeyin.'], [4.88, 'warn', '3,85–4,88: ara bölge; yeniden ölçün.'], [null, 'ok', '≥ 4,88 (2, 6 ya da 12. saatte): entübasyon riski düşük.']]) };
    }, formula: 'ROX = (SpO₂ / FiO₂) / solunum sayısı', ref: 'Roca O. et al., Am J Respir Crit Care Med 2019.' },
  { key: 'pbw_tv', name: 'İdeal kilo (PBW) ve tidal hacim', cat: 'Solunum', kw: 'pbw predicted body weight tidal volum ardsnet akciger koruyucu',
    desc: 'Boy ve cinsiyetten öngörülen vücut ağırlığı; akciğer koruyucu tidal hacim.',
    f: [{ id: 'sex', l: 'Cinsiyet', t: 's', opts: SEX }, { id: 'cm', l: 'Boy', t: 'n', u: 'cm', min: 120, max: 230 }, { id: 'mlkg', l: 'Hedef', t: 's', opts: [['6', '6 mL/kg'], ['4', '4 mL/kg'], ['5', '5 mL/kg'], ['7', '7 mL/kg'], ['8', '8 mL/kg']] }],
    calc(v) {
      const pbw = khPbw(v.sex, v.cm), tv = pbw * +v.mlkg;
      return { v: khF(tv, 0), u: 'mL', band: 'info', txt: 'Hedef tidal hacim (' + v.mlkg + ' mL/kg PBW).',
        rows: [['PBW', khF(pbw, 1) + ' kg'], ['6 mL/kg', khF(pbw * 6, 0) + ' mL'], ['8 mL/kg', khF(pbw * 8, 0) + ' mL']],
        notes: ['ARDS’te 4–8 mL/kg PBW, plato basıncı ≤ 30 cmH₂O önerilir. Gerçek kilo değil boy kullanılır.'] };
    }, formula: 'PBW erkek = 50 + 0,91 × (boy − 152,4) · kadın = 45,5 + 0,91 × (boy − 152,4)', ref: 'ARDSNet, N Engl J Med 2000.' },
  { key: 'driving_pressure', name: 'Sürücü basınç (ΔP)', cat: 'Solunum', kw: 'driving pressure plato peep',
    desc: 'Plato basıncı − PEEP; ARDS’te sağkalımla ilişkili.',
    f: [{ id: 'pplat', l: 'Plato basıncı', t: 'n', u: 'cmH₂O', min: 5, max: 60 }, { id: 'peep', l: 'PEEP', t: 'n', u: 'cmH₂O', min: 0, max: 30 }],
    calc(v) {
      if (v.pplat <= v.peep) throw new Error('Plato basıncı PEEP’ten büyük olmalı.');
      const dp = v.pplat - v.peep;
      const r = { v: khF(dp, 0), u: 'cmH₂O', ...khBand(khR(dp, 0), [[15, 'ok', '< 15 cmH₂O: önerilen sınırda.'], [null, 'danger', '≥ 15 cmH₂O: artmış mortaliteyle ilişkili; tidal hacmi azaltmayı düşünün.']]) };
      if (v.pplat > 30) r.notes = ['Plato basıncı 30 cmH₂O’nun üstünde.'];
      return r;
    }, formula: 'ΔP = Pplato − PEEP', ref: 'Amato MBP et al., N Engl J Med 2015.' },
  { key: 'static_compliance', name: 'Statik kompliyans', cat: 'Solunum', kw: 'compliance kompliyans crs',
    desc: 'Solunum sisteminin statik kompliyansı.',
    f: [{ id: 'vt', l: 'Tidal hacim', t: 'n', u: 'mL', min: 20, max: 2000 }, { id: 'pplat', l: 'Plato basıncı', t: 'n', u: 'cmH₂O', min: 5, max: 60 }, { id: 'peep', l: 'PEEP', t: 'n', u: 'cmH₂O', min: 0, max: 30 }],
    calc(v) {
      if (v.pplat <= v.peep) throw new Error('Plato basıncı PEEP’ten büyük olmalı.');
      const c = v.vt / (v.pplat - v.peep);
      return { v: khF(c, 1), u: 'mL/cmH₂O', ...khBand(khR(c, 1), [[30, 'danger', '< 30: belirgin düşük (ağır ARDS, fibrozis, abdominal / göğüs duvarı kısıtlılığı).'], [50, 'warn', '30–50: düşük.'], [null, 'ok', '≥ 50: mekanik ventilasyonda olağan (50–100).']]) };
    }, formula: 'Cstat = Vt / (Pplato − PEEP)', ref: 'Standart solunum mekaniği.' },
  { key: 'rsbi', name: 'RSBI (hızlı yüzeysel solunum indeksi)', cat: 'Solunum', kw: 'rsbi tobin weaning ayirma',
    desc: 'Spontan solunum denemesinde ventilatörden ayrılma başarısını öngörür.',
    f: [{ id: 'rr', l: 'Solunum sayısı', t: 'n', u: '/dk', min: 2, max: 80 }, { id: 'vt', l: 'Tidal hacim', t: 'n', u: 'mL', min: 20, max: 2000 }],
    calc(v) {
      const x = v.rr / (v.vt / 1000);
      return { v: khF(x, 0), u: 'soluk/dk/L', ...khBand(khR(x, 0), [[105, 'ok', '< 105: ayırmanın başarılı olma olasılığı yüksek.'], [null, 'danger', '≥ 105: ayırma başarısızlığı olasılığı yüksek.']]) };
    }, formula: 'RSBI = solunum sayısı / tidal hacim (L)', ref: 'Yang & Tobin, N Engl J Med 1991.' },

  /* ===== Böbrek ===== */
  { key: 'ckdepi2021', name: 'eGFR · CKD-EPI 2021', cat: 'Böbrek', kw: 'egfr gfr ckd epi kreatinin bobrek fonksiyonu',
    desc: 'Irk katsayısı olmayan güncel CKD-EPI kreatinin denklemi (erişkin).',
    f: [{ id: 'scr', l: 'Kreatinin', t: 'n', u: 'mg/dL', min: 0.1, max: 25 }, { id: 'age', l: 'Yaş', t: 'n', u: 'yıl', min: 18, max: 120 }, { id: 'sex', l: 'Cinsiyet', t: 's', opts: SEX }],
    calc(v) {
      const f = v.sex === 'f', k = f ? 0.7 : 0.9, a = f ? -0.241 : -0.302, r = v.scr / k;
      const g = 142 * Math.pow(Math.min(r, 1), a) * Math.pow(Math.max(r, 1), -1.2) * Math.pow(0.9938, v.age) * (f ? 1.012 : 1);
      return { v: khF(g, 0), u: 'mL/dk/1,73 m²', ...khGfrBand(khR(g, 0)) };
    }, formula: '142 × min(Scr/κ, 1)^α × max(Scr/κ, 1)^−1,200 × 0,9938^yaş × 1,012 [kadın]; κ 0,7 / 0,9, α −0,241 / −0,302', ref: 'Inker LA et al., N Engl J Med 2021; KDIGO 2024.' },
  { key: 'egfr_mdrd', name: 'eGFR · MDRD', cat: 'Böbrek', kw: 'mdrd egfr',
    desc: 'Eski MDRD denklemi (IDMS); güncel kullanımda CKD-EPI 2021 tercih edilir.',
    f: [{ id: 'scr', l: 'Kreatinin', t: 'n', u: 'mg/dL', min: 0.1, max: 25 }, { id: 'age', l: 'Yaş', t: 'n', u: 'yıl', min: 18, max: 120 }, { id: 'sex', l: 'Cinsiyet', t: 's', opts: SEX }],
    calc(v) {
      const g = 175 * Math.pow(v.scr, -1.154) * Math.pow(v.age, -0.203) * (v.sex === 'f' ? 0.742 : 1);
      return { v: khF(g, 0), u: 'mL/dk/1,73 m²', ...khGfrBand(khR(g, 0)), notes: ['Irk katsayısı kullanılmadı. 60’ın üstünde MDRD gerçek GFR’yi olduğundan düşük gösterir.'] };
    }, formula: '175 × Scr^−1,154 × yaş^−0,203 × 0,742 [kadın]', ref: 'Levey AS et al., Clin Chem 2007 (IDMS-MDRD).' },
  { key: 'crcl', name: 'Kreatinin klirensi · Cockcroft-Gault', cat: 'Böbrek', kw: 'cockcroft gault kreatinin klirens ilac dozu',
    desc: 'İlaç dozu ayarlamasında sık kullanılan klirens tahmini.',
    f: [{ id: 'age', l: 'Yaş', t: 'n', u: 'yıl', min: 18, max: 120 }, { id: 'wt', l: 'Gerçek kilo', t: 'n', u: 'kg', min: 25, max: 300 }, { id: 'scr', l: 'Kreatinin', t: 'n', u: 'mg/dL', min: 0.1, max: 25 },
      { id: 'sex', l: 'Cinsiyet', t: 's', opts: SEX }, { id: 'cm', l: 'Boy (ideal / düzeltilmiş kilo için)', t: 'n', u: 'cm', min: 120, max: 230, opt: true },
      { id: 'w', l: 'Kullanılacak kilo', t: 's', opts: [['auto', 'Otomatik (obezde düzeltilmiş)'], ['actual', 'Gerçek kilo'], ['ibw', 'İdeal kilo'], ['abw', 'Düzeltilmiş kilo']] }],
    calc(v) {
      let wt = v.wt, which = 'gerçek kilo';
      const ibw = v.cm != null ? khPbw(v.sex, v.cm) : null;
      if (v.w !== 'actual') {
        if (ibw == null) { if (v.w !== 'auto') throw new Error('İdeal / düzeltilmiş kilo için boy girilmeli.'); }
        else {
          const abw = ibw + 0.4 * (v.wt - ibw);
          if (v.w === 'ibw') { wt = Math.min(ibw, v.wt); which = 'ideal kilo'; }
          else if (v.w === 'abw') { wt = abw; which = 'düzeltilmiş kilo'; }
          else if (v.wt > 1.3 * ibw) { wt = abw; which = 'düzeltilmiş kilo (gerçek > 1,3 × ideal)'; }
          else { wt = Math.min(ibw, v.wt); which = 'ideal kilo (gerçek kilodan küçükse)'; }
        }
      }
      const c = ((140 - v.age) * wt) / (72 * v.scr) * (v.sex === 'f' ? 0.85 : 1);
      const r = { v: khF(c, 0), u: 'mL/dk', ...khBand(khR(c, 0), [[15, 'danger', '< 15 mL/dk: çoğu ilaçta belirgin doz azaltımı / kaçınma.'], [30, 'danger', '15–29 mL/dk: ağır azalma.'], [60, 'warn', '30–59 mL/dk: orta azalma; ilaç dozlarını kontrol edin.'], [90, 'ok', '60–89 mL/dk: hafif azalma.'], [null, 'ok', '≥ 90 mL/dk.']]),
        rows: [['Kullanılan kilo', khF(wt, 1) + ' kg · ' + which]] };
      if (ibw != null) r.rows.push(['İdeal kilo', khF(ibw, 1) + ' kg']);
      r.notes = ['Kreatinini hızla değişen (akut böbrek hasarı), çok düşük kas kütleli ve yaşlı hastada tahmin güvenilmezdir.'];
      return r;
    }, formula: 'CrCl = (140 − yaş) × kilo / (72 × Scr) × 0,85 [kadın]', ref: 'Cockcroft & Gault, Nephron 1976; düzeltilmiş kilo: IBW + 0,4 × (gerçek − IBW).' },
  { key: 'schwartz_egfr', name: 'Pediatrik eGFR · Bedside Schwartz', cat: 'Pediatri', kw: 'schwartz cocuk egfr',
    desc: '1–18 yaş çocukta boy ve kreatininden eGFR.',
    f: [{ id: 'cm', l: 'Boy', t: 'n', u: 'cm', min: 40, max: 210 }, { id: 'scr', l: 'Kreatinin', t: 'n', u: 'mg/dL', min: 0.1, max: 15 }],
    calc(v) {
      const g = 0.413 * v.cm / v.scr;
      return { v: khF(g, 0), u: 'mL/dk/1,73 m²', ...khBand(khR(g, 0), [[15, 'danger', '< 15: böbrek yetmezliği aralığı.'], [30, 'danger', '15–29: ağır azalma.'], [60, 'warn', '30–59: orta azalma.'], [90, 'warn', '60–89: hafif azalma.'], [null, 'ok', '≥ 90: olağan.']]) };
    }, formula: 'eGFR = 0,413 × boy (cm) / Scr (mg/dL)', ref: 'Schwartz GJ et al., J Am Soc Nephrol 2009 (enzimatik kreatinin).' },
  { key: 'kdigo_aki', name: 'Akut böbrek hasarı evresi · KDIGO', cat: 'Böbrek', kw: 'aki abh akut bobrek hasari kdigo evre',
    desc: 'Kreatinin artışı ve idrar çıkışına göre ABH evresi.',
    f: [{ id: 'base', l: 'Bazal kreatinin', t: 'n', u: 'mg/dL', min: 0.1, max: 15 }, { id: 'now', l: 'Güncel kreatinin', t: 'n', u: 'mg/dL', min: 0.1, max: 25 },
      { id: 'd48', l: '48 saatte en az 0,3 mg/dL artış', t: 's', opts: YN }, { id: 'rrt', l: 'Böbrek replasman tedavisi başladı', t: 's', opts: YN },
      { id: 'uo', l: 'İdrar çıkışı', t: 's', opts: [['0', 'Ölçüt yok / bilinmiyor'], ['1', '< 0,5 mL/kg/saat · 6–12 saat'], ['2', '< 0,5 mL/kg/saat · ≥ 12 saat'], ['3', '< 0,3 mL/kg/saat · ≥ 24 saat ya da ≥ 12 saat anüri']] }],
    calc(v) {
      const ratio = v.now / v.base;
      let cr = 0;
      if (v.rrt === '1' || ratio >= 3 || v.now >= 4) cr = 3; else if (ratio >= 2) cr = 2; else if (ratio >= 1.5 || v.d48 === '1') cr = 1;
      const st = Math.max(cr, +v.uo);
      return { v: st ? 'Evre ' + st : 'ABH yok', u: '', band: st >= 2 ? 'danger' : st === 1 ? 'warn' : 'ok',
        txt: st ? 'Kreatinin ölçütü: ' + (cr ? 'evre ' + cr : 'yok') + ' · idrar ölçütü: ' + (+v.uo ? 'evre ' + v.uo : 'yok') + '. Yüksek olan evre geçerlidir.' : 'Girilen değerlerle KDIGO ölçütü karşılanmıyor.',
        rows: [['Kreatinin artış oranı', khF(ratio, 2) + ' kat']],
        notes: ['Kreatinin ölçütü: evre 1 bazalin 1,5–1,9 katı ya da 48 saatte ≥ 0,3 mg/dL; evre 2 2,0–2,9 katı; evre 3 ≥ 3 katı, ≥ 4,0 mg/dL ya da diyaliz başlanması. Bazal değer son 7 gün içinde bilinmeli.'] };
    }, formula: 'Evre = kreatinin ve idrar ölçütlerinden yüksek olanı', ref: 'KDIGO Clinical Practice Guideline for AKI, 2012.' },
  { key: 'urine_output', name: 'İdrar çıkışı (mL/kg/saat)', cat: 'Böbrek', kw: 'idrar diurez oligüri',
    desc: 'Belirli sürede toplanan idrardan saatlik kiloya düşen çıkış.',
    f: [{ id: 'ml', l: 'İdrar', t: 'n', u: 'mL', min: 0, max: 20000, zero: true }, { id: 'h', l: 'Süre', t: 'n', u: 'saat', min: 0.5, max: 72 }, { id: 'wt', l: 'Kilo', t: 'n', u: 'kg', min: 0.5, max: 300 }],
    calc(v) {
      const x = v.ml / v.wt / v.h;
      return { v: khF(x, 2), u: 'mL/kg/saat', ...khBand(khR(x, 2), [[0.3, 'danger', '< 0,3: belirgin oligüri (≥ 24 saat sürerse KDIGO evre 3).'], [0.5, 'warn', '< 0,5: oligüri (6 saati aşarsa KDIGO ölçütü).'], [null, 'ok', '≥ 0,5: yeterli.']]),
        rows: [['Saatlik', khF(v.ml / v.h, 0) + ' mL/saat'], ['24 saate oranla', khF(v.ml / v.h * 24, 0) + ' mL/gün']] };
    }, formula: 'İdrar (mL) / kilo / saat', ref: 'KDIGO 2012.' },
  { key: 'crrt_dose', name: 'CRRT efluent dozu', cat: 'Böbrek', kw: 'crrt cvvhdf hemofiltrasyon efluent doz',
    desc: 'Verilen efluent akımlarından doz, ya da hedef dozdan gereken efluent akımı.',
    f: [{ id: 'wt', l: 'Kilo', t: 'n', u: 'kg', min: 2, max: 300 }, { id: 'dial', l: 'Diyalizat', t: 'n', u: 'mL/saat', min: 0, max: 10000, zero: true },
      { id: 'pre', l: 'Replasman · predilüsyon', t: 'n', u: 'mL/saat', min: 0, max: 10000, zero: true }, { id: 'post', l: 'Replasman · postdilüsyon', t: 'n', u: 'mL/saat', min: 0, max: 10000, zero: true },
      { id: 'uf', l: 'Net sıvı çekimi', t: 'n', u: 'mL/saat', min: 0, max: 1000, zero: true }, { id: 'qb', l: 'Kan akımı (predilüsyon düzeltmesi için)', t: 'n', u: 'mL/dk', min: 30, max: 500, opt: true },
      { id: 'hct', l: 'Hematokrit', t: 'n', u: '%', min: 10, max: 65, opt: true }, { id: 'target', l: 'Hedef doz', t: 'n', u: 'mL/kg/saat', min: 10, max: 60, def: '25' }],
    calc(v) {
      const eff = v.dial + v.pre + v.post + v.uf, dose = eff / v.wt;
      let corr = 1;
      if (v.pre > 0 && v.qb != null && v.hct != null) { const qp = v.qb * 60 * (1 - v.hct / 100); corr = qp / (qp + v.pre); }
      const real = dose * corr;
      const r = { v: khF(real, 1), u: 'mL/kg/saat', ...khBand(khR(real, 1), [[20, 'warn', '< 20: KDIGO’nun önerdiği verilen dozun (20–25) altında.'], [30.0001, 'ok', '20–30: önerilen aralık (duruşlar için 25–30 reçete edilir).'], [null, 'info', '> 30: önerilenden yüksek; yarar kanıtlanmamış, elektrolit / ilaç kaybı artar.']]),
        rows: [['Toplam efluent', khF(eff, 0) + ' mL/saat'], ['Düzeltmesiz doz', khF(dose, 1) + ' mL/kg/saat'], ['Hedef ' + khF(v.target, 0) + ' mL/kg/saat için efluent', khF(v.target * v.wt / corr, 0) + ' mL/saat']] };
      if (corr < 1) r.rows.splice(2, 0, ['Predilüsyon düzeltme katsayısı', khF(corr, 2)]);
      else if (v.pre > 0) r.notes = ['Predilüsyon varken kan akımı ve hematokrit girilirse seyrelme düzeltmesi yapılır.'];
      return r;
    }, formula: 'Doz = (diyalizat + replasman + net çekim) / kilo × Qp / (Qp + predilüsyon) · Qp = Qb × 60 × (1 − Hct)', ref: 'KDIGO AKI 2012 (20–25 mL/kg/saat); RENAL 2009, ATN 2008.' },

  /* ===== Asit-baz ve elektrolit ===== */
  { key: 'aniongap', name: 'Anyon açığı (albüminle düzeltilmiş)', cat: 'Asit-baz', kw: 'anion gap anyon acigi ag',
    desc: 'Metabolik asidozun türünü ayırmak için.',
    f: [{ id: 'na', l: 'Na', t: 'n', u: 'mmol/L', min: 90, max: 200 }, { id: 'cl', l: 'Cl', t: 'n', u: 'mmol/L', min: 50, max: 160 }, { id: 'hco3', l: 'HCO₃', t: 'n', u: 'mmol/L', min: 1, max: 60 },
      { id: 'alb', l: 'Albümin (isteğe bağlı)', t: 'n', u: 'g/dL', min: 0.5, max: 7, opt: true }, { id: 'k', l: 'K (isteğe bağlı)', t: 'n', u: 'mmol/L', min: 1, max: 10, opt: true }],
    calc(v) {
      const ag = v.na - (v.cl + v.hco3), c = v.alb != null ? ag + 2.5 * (4 - v.alb) : ag, use = c;
      const r = { v: khF(use, 1), u: 'mmol/L', ...khBand(khR(use, 1), [[3, 'warn', 'Çok düşük: hipoalbüminemi, laboratuvar hatası, paraproteinemi, lityum / brom düşünün.'], [12.0001, 'ok', '3–12: olağan (laboratuvara göre değişir).'], [null, 'danger', '> 12: artmış anyon açıklı metabolik asidoz (laktat, keton, toksik alkol, üremi…).']]),
        rows: [['Ham anyon açığı', khF(ag, 1) + ' mmol/L']] };
      if (v.alb != null) r.rows.push(['Albümin düzeltmesi', '+' + khF(2.5 * (4 - v.alb), 1) + ' mmol/L']); else r.notes = ['Albümin girilmezse hipoalbüminemide yüksek anyon açığı gözden kaçabilir.'];
      if (v.k != null) r.rows.push(['K dahil', khF(v.na + v.k - v.cl - v.hco3, 1) + ' mmol/L (olağan 10–20)']);
      return r;
    }, formula: 'AG = Na − (Cl + HCO₃) · düzeltilmiş = AG + 2,5 × (4 − albümin g/dL)', ref: 'Figge J et al., Crit Care Med 1998.' },
  { key: 'delta_ratio', name: 'Delta oranı (Δ/Δ)', cat: 'Asit-baz', kw: 'delta delta gap ratio karma asidoz',
    desc: 'Yüksek anyon açıklı asidozda eşlik eden ikinci bozukluğu gösterir.',
    f: [{ id: 'ag', l: 'Anyon açığı', t: 'n', u: 'mmol/L', min: 0, max: 60, zero: true }, { id: 'hco3', l: 'HCO₃', t: 'n', u: 'mmol/L', min: 1, max: 60 }, { id: 'nag', l: 'Olağan anyon açığı', t: 'n', u: 'mmol/L', min: 4, max: 16, def: '12' }],
    calc(v) {
      if (v.hco3 >= 24) throw new Error('Delta oranı HCO₃ < 24 mmol/L (asidoz) iken anlamlıdır.');
      const dr = (v.ag - v.nag) / (24 - v.hco3);
      return { v: khF(dr, 2), u: '', ...khBand(khR(dr, 2), [[0.4, 'warn', '< 0,4: hiperkloremik (olağan anyon açıklı) asidoz.'], [0.8, 'warn', '0,4–0,8: yüksek ve olağan anyon açıklı asidoz birlikte (ör. böbrek yetmezliği).'], [2.0001, 'ok', '0,8–2: tek başına yüksek anyon açıklı asidoz (laktik asidozda ~1,6, ketoasidozda ~1).'], [null, 'info', '> 2: eşlik eden metabolik alkaloz ya da önceden yüksek HCO₃ (kronik solunumsal asidoz).']]) };
    }, formula: 'Δ oranı = (AG − 12) / (24 − HCO₃)', ref: 'Rastegar A, J Am Soc Nephrol 2007.' },
  { key: 'winters', name: 'Beklenen PaCO₂ · Winter formülü', cat: 'Asit-baz', kw: 'winter kompansasyon metabolik asidoz',
    desc: 'Metabolik asidozda solunumsal yanıtın yeterliliği.',
    f: [{ id: 'hco3', l: 'HCO₃', t: 'n', u: 'mmol/L', min: 1, max: 40 }, { id: 'paco2', l: 'Ölçülen PaCO₂ (isteğe bağlı)', t: 'n', u: 'mmHg', min: 5, max: 150, opt: true }],
    calc(v) {
      const e = 1.5 * v.hco3 + 8, lo = e - 2, hi = e + 2;
      const r = { v: khF(lo, 0) + '–' + khF(hi, 0), u: 'mmHg', band: 'info', txt: 'Beklenen PaCO₂ aralığı.' };
      if (v.paco2 != null) {
        if (v.paco2 > hi) Object.assign(r, { band: 'danger', txt: 'Ölçülen PaCO₂ beklenenden yüksek: eşlik eden solunumsal asidoz.' });
        else if (v.paco2 < lo) Object.assign(r, { band: 'warn', txt: 'Ölçülen PaCO₂ beklenenden düşük: eşlik eden solunumsal alkaloz.' });
        else Object.assign(r, { band: 'ok', txt: 'Solunumsal kompansasyon yeterli.' });
      }
      return r;
    }, formula: 'Beklenen PaCO₂ = 1,5 × HCO₃ + 8 ± 2', ref: 'Albert MS, Dell RB, Winters RW, Ann Intern Med 1967.' },
  { key: 'corrected_na', name: 'Hiperglisemide düzeltilmiş sodyum', cat: 'Asit-baz', kw: 'duzeltilmis sodyum hiperglisemi katz hillier',
    desc: 'Yüksek glukozun sodyumu seyreltici etkisini düzeltir.',
    f: [{ id: 'na', l: 'Na', t: 'n', u: 'mmol/L', min: 90, max: 200 }, { id: 'glu', l: 'Glukoz', t: 'n', u: 'mg/dL', min: 20, max: 3000 }],
    calc(v) {
      const k = v.na + 1.6 * (v.glu - 100) / 100, h = v.na + 2.4 * (v.glu - 100) / 100;
      return { v: khF(h, 1), u: 'mmol/L', ...khBand(khR(h, 1), [[135, 'warn', 'Düzeltilmiş değer düşük: gerçek hiponatremi.'], [145.0001, 'ok', 'Düzeltilmiş değer olağan.'], [null, 'danger', 'Düzeltilmiş değer yüksek: serbest su açığı var.']]),
        rows: [['Hillier (2,4 katsayı)', khF(h, 1) + ' mmol/L'], ['Katz (1,6 katsayı)', khF(k, 1) + ' mmol/L']], notes: ['Glukoz > 400 mg/dL iken Hillier katsayısı (2,4) daha doğrudur.'] };
    }, formula: 'Na + 2,4 × (glukoz − 100) / 100 (Hillier) · Na + 1,6 × … (Katz)', ref: 'Hillier TA et al., Am J Med 1999; Katz MA, NEJM 1973.' },
  { key: 'corrected_ca', name: 'Albüminle düzeltilmiş kalsiyum', cat: 'Asit-baz', kw: 'duzeltilmis kalsiyum albumin payne',
    desc: 'Hipoalbüminemide total kalsiyumu düzeltir.',
    f: [{ id: 'ca', l: 'Total kalsiyum', t: 'n', u: 'mg/dL', min: 2, max: 20 }, { id: 'alb', l: 'Albümin', t: 'n', u: 'g/dL', min: 0.5, max: 7 }],
    calc(v) {
      const c = v.ca + 0.8 * (4 - v.alb);
      return { v: khF(c, 2), u: 'mg/dL', ...khBand(khR(c, 2), [[8.5, 'warn', 'Düşük (hipokalsemi).'], [10.5001, 'ok', 'Olağan (8,5–10,5).'], [null, 'danger', 'Yüksek (hiperkalsemi).']]),
        notes: ['Kritik hastada, asit-baz bozukluğunda ve böbrek yetmezliğinde formül güvenilmez: iyonize kalsiyum ölçün.'] };
    }, formula: 'Düzeltilmiş Ca = Ca + 0,8 × (4 − albümin)', ref: 'Payne RB et al., BMJ 1973.' },
  { key: 'serum_osm', name: 'Hesaplanan serum osmolalitesi', cat: 'Asit-baz', kw: 'osmolalite osmolarite hesaplanan',
    desc: 'Sodyum, glukoz ve üreden hesaplanan osmolalite.',
    f: [{ id: 'na', l: 'Na', t: 'n', u: 'mmol/L', min: 90, max: 200 }, { id: 'glu', l: 'Glukoz', t: 'n', u: 'mg/dL', min: 20, max: 3000 }, { id: 'urea', l: 'Üre / BUN', t: 'u' },
      { id: 'etoh', l: 'Etanol (isteğe bağlı)', t: 'n', u: 'mg/dL', min: 0, max: 800, opt: true, zero: true }],
    calc(v) {
      const o = 2 * v.na + v.glu / 18 + v.urea.bun / 2.8 + (v.etoh ? v.etoh / 3.7 : 0);
      return { v: khF(o, 0), u: 'mOsm/kg', ...khBand(khR(o, 0), [[275, 'warn', 'Düşük.'], [295.0001, 'ok', 'Olağan (275–295).'], [null, 'danger', 'Yüksek.']]) };
    }, formula: '2 × Na + glukoz / 18 + BUN / 2,8 (+ etanol / 3,7)', ref: 'Standart formül; Purssell 2001 (etanol katsayısı).' },
  { key: 'osm_gap', name: 'Osmolar açık', cat: 'Toksikoloji', kw: 'osmolar gap toksik alkol metanol etilen glikol',
    desc: 'Ölçülen ve hesaplanan osmolalite farkı; toksik alkol şüphesinde.',
    f: [{ id: 'meas', l: 'Ölçülen osmolalite', t: 'n', u: 'mOsm/kg', min: 200, max: 500 }, { id: 'na', l: 'Na', t: 'n', u: 'mmol/L', min: 90, max: 200 },
      { id: 'glu', l: 'Glukoz', t: 'n', u: 'mg/dL', min: 20, max: 3000 }, { id: 'urea', l: 'Üre / BUN', t: 'u' }, { id: 'etoh', l: 'Etanol (isteğe bağlı)', t: 'n', u: 'mg/dL', min: 0, max: 800, opt: true, zero: true }],
    calc(v) {
      const calc = 2 * v.na + v.glu / 18 + v.urea.bun / 2.8 + (v.etoh ? v.etoh / 3.7 : 0), gap = v.meas - calc;
      return { v: khF(gap, 0), u: 'mOsm/kg', ...khBand(khR(gap, 0), [[-10, 'info', 'Belirgin negatif: ölçüm / hesap hatasını kontrol edin.'], [10.0001, 'ok', '≤ 10: olağan (olağan açık toksik alkolü dışlamaz).'], [null, 'danger', '> 10: ölçülmeyen ozmotik madde (metanol, etilen glikol, izopropanol, mannitol, ketoasidoz…).']]),
        rows: [['Hesaplanan osmolalite', khF(calc, 0) + ' mOsm/kg']] };
    }, formula: 'Osmolar açık = ölçülen − (2 × Na + glukoz / 18 + BUN / 2,8 + etanol / 3,7)', ref: 'Kraut & Kurtz, Clin J Am Soc Nephrol 2008.' },
  { key: 'sodium_deficit', name: 'Hiponatremi: sodyum açığı ve düzeltme sınırı', cat: 'Asit-baz', kw: 'sodyum acigi hiponatremi duzeltme',
    desc: 'Hedef sodyuma ulaşmak için toplam sodyum açığı; güvenli düzeltme hızı uyarısı.',
    f: [{ id: 'na', l: 'Serum Na', t: 'n', u: 'mmol/L', min: 90, max: 145 }, { id: 'target', l: 'Hedef Na (24 saat)', t: 'n', u: 'mmol/L', min: 95, max: 145 },
      { id: 'wt', l: 'Kilo', t: 'n', u: 'kg', min: 2, max: 300 }, { id: 'age', l: 'Yaş', t: 'n', u: 'yıl', min: 0, max: 120 }, { id: 'sex', l: 'Cinsiyet', t: 's', opts: SEX },
      { id: 'risk', l: 'Osmotik demiyelinizasyon riski yüksek', t: 's', opts: YN, hint: 'Na ≤ 105, alkol, malnütrisyon, hipokalemi, ilerlemiş karaciğer hastalığı' }],
    calc(v) {
      if (v.target <= v.na) throw new Error('Hedef sodyum mevcut değerden yüksek olmalı.');
      const tbw = v.wt * khTbwF(v.sex, v.age), d = tbw * (v.target - v.na), rise = v.target - v.na, lim = v.risk === '1' ? 8 : 10;
      const r = { v: khF(d, 0), u: 'mmol Na', band: rise > lim ? 'danger' : 'info', txt: rise > lim ? '24 saatte ' + khF(rise, 0) + ' mmol/L artış önerilen üst sınırı (' + lim + ') aşıyor: hedefi düşürün.' : 'Hedefe ulaşmak için gereken toplam sodyum (kayıplar hariç).',
        rows: [['Toplam vücut suyu', khF(tbw, 1) + ' L'], ['%3 NaCl karşılığı', khF(d / 513 * 1000, 0) + ' mL'], ['%0,9 NaCl karşılığı', khF(d / 154 * 1000, 0) + ' mL']],
        notes: ['Hesap süregiden kayıpları ve su atılımını içermez; sodyumu 2–4 saatte bir ölçün. Ağır belirtili hiponatremide %3 NaCl 150 mL bolus (gerekirse tekrarlanır) önerilir; ilk saatlerde 4–6 mmol/L artış genellikle yeterlidir.'] };
      return r;
    }, formula: 'Na açığı = TVS × (hedef − mevcut) · TVS = kilo × 0,6 (erkek) / 0,5 (kadın, yaşlı erkek) / 0,45 (yaşlı kadın)', ref: 'Spasovski G et al., Eur J Endocrinol 2014 (Avrupa hiponatremi kılavuzu).' },
  { key: 'hypertonic_na', name: 'Sıvının sodyumu değiştirmesi · Adrogué-Madias', cat: 'Asit-baz', kw: 'hipertonik salin adrogue madias %3 nacl sodyum artis',
    desc: '1 L sıvının serum sodyumunu ne kadar değiştireceğini öngörür.',
    f: [{ id: 'na', l: 'Serum Na', t: 'n', u: 'mmol/L', min: 90, max: 190 }, { id: 'fluid', l: 'Sıvı', t: 's', opts: [['513', '%3 NaCl (513 mmol/L)'], ['154', '%0,9 NaCl (154)'], ['130', 'Laktatlı Ringer (130)'], ['77', '%0,45 NaCl (77)'], ['34', '%0,2 NaCl (34)'], ['0', '%5 Dekstroz (0)'], ['855', '%5 NaCl (855)']] },
      { id: 'kinf', l: 'Sıvıya eklenen K (isteğe bağlı)', t: 'n', u: 'mmol/L', min: 0, max: 80, opt: true, zero: true },
      { id: 'wt', l: 'Kilo', t: 'n', u: 'kg', min: 2, max: 300 }, { id: 'age', l: 'Yaş', t: 'n', u: 'yıl', min: 0, max: 120 }, { id: 'sex', l: 'Cinsiyet', t: 's', opts: SEX },
      { id: 'want', l: 'İstenen artış (isteğe bağlı)', t: 'n', u: 'mmol/L', min: 1, max: 20, opt: true }],
    calc(v) {
      const tbw = v.wt * khTbwF(v.sex, v.age), inf = +v.fluid + (v.kinf || 0), dl = (inf - v.na) / (tbw + 1);
      const r = { v: (dl > 0 ? '+' : '') + khF(dl, 2), u: 'mmol/L · 1 L sıvıyla', band: 'info', txt: dl >= 0 ? '1 L sıvı serum sodyumunu bu kadar artırır (tahmini).' : '1 L sıvı serum sodyumunu bu kadar düşürür (tahmini).',
        rows: [['Toplam vücut suyu', khF(tbw, 1) + ' L']] };
      if (v.want != null) {
        if (dl <= 0) r.notes = ['Bu sıvı serum sodyumunu artırmaz.'];
        else r.rows.push(['İstenen ' + khF(v.want, 0) + ' mmol/L için', khF(v.want / Math.abs(dl) * 1000, 0) + ' mL']);
      }
      (r.notes = r.notes || []).push('Kronik hiponatremide 24 saatte 10 mmol/L (riskli hastada 8) aşılmamalı. Formül idrar kaybını hesaba katmaz; sodyumu sık ölçün.');
      return r;
    }, formula: 'ΔNa = (sıvı Na + sıvı K − serum Na) / (TVS + 1)', ref: 'Adrogué HJ, Madias NE, N Engl J Med 2000.' },
  { key: 'free_water', name: 'Hipernatremi: serbest su açığı', cat: 'Asit-baz', kw: 'serbest su acigi hipernatremi free water deficit',
    desc: 'Hipernatremide sodyumu hedefe indirmek için gereken su.',
    f: [{ id: 'na', l: 'Serum Na', t: 'n', u: 'mmol/L', min: 146, max: 200 }, { id: 'target', l: 'Hedef Na', t: 'n', u: 'mmol/L', min: 135, max: 160, def: '140' },
      { id: 'wt', l: 'Kilo', t: 'n', u: 'kg', min: 2, max: 300 }, { id: 'age', l: 'Yaş', t: 'n', u: 'yıl', min: 0, max: 120 }, { id: 'sex', l: 'Cinsiyet', t: 's', opts: SEX }],
    calc(v) {
      if (v.target >= v.na) throw new Error('Hedef sodyum mevcut değerden düşük olmalı.');
      const tbw = v.wt * khTbwF(v.sex, v.age), fw = tbw * (v.na / v.target - 1), h = Math.max(24, (v.na - v.target) / 10 * 24);
      return { v: khF(fw, 2), u: 'L', band: 'info', txt: 'Süregiden kayıplar hariç serbest su açığı.',
        rows: [['Toplam vücut suyu', khF(tbw, 1) + ' L'], ['En az süre (≤ 10 mmol/L/gün)', khF(h, 0) + ' saat'], ['Bu sürede ek hız', khF(fw * 1000 / h, 0) + ' mL/saat + kayıplar']],
        notes: ['Kronik hipernatremide düşüş 24 saatte 10–12 mmol/L’yi geçmemeli (beyin ödemi riski).'] };
    }, formula: 'Serbest su açığı = TVS × (Na / hedef − 1)', ref: 'Adrogué & Madias, N Engl J Med 2000.' },

  /* ===== Sepsis ve yoğun bakım skorları ===== */
  { key: 'qsofa', name: 'qSOFA', cat: 'Sepsis', kw: 'qsofa sepsis hizli', desc: 'Enfeksiyon şüphesinde yatak başı kötü sonuç riski taraması.',
    f: [{ id: 'rr', l: 'Solunum sayısı ≥ 22/dk', t: 'c', p: 1 }, { id: 'sbp', l: 'Sistolik ≤ 100 mmHg', t: 'c', p: 1 }, { id: 'ms', l: 'Bilinç değişikliği (GKS < 15)', t: 'c', p: 1 }],
    calc(v) {
      const s = khSum(v, ['rr', 'sbp', 'ms']);
      return { v: s, u: '/ 3', ...(s >= 2 ? { band: 'danger', txt: '≥ 2: kötü sonuç riski yüksek; organ yetmezliğini (SOFA) değerlendirin.' } : { band: 'ok', txt: '< 2: düşük risk; ancak sepsisi dışlamaz.' }),
        notes: ['Surviving Sepsis Campaign 2021 qSOFA’nın tek başına tarama aracı olarak kullanılmamasını önerir (NEWS2 / SIRS ile birlikte değerlendirin).'] };
    }, formula: 'Her ölçüt 1 puan', ref: 'Seymour CW et al., JAMA 2016 (Sepsis-3); SSC 2021.' },
  { key: 'sofa', name: 'SOFA', cat: 'Yoğun bakım', kw: 'sofa organ yetmezligi sepsis', desc: 'Altı organ sistemi için yetmezlik skoru (0–24).',
    f: [{ id: 'pf', l: 'PaO₂ / FiO₂', t: 'n', u: 'mmHg', min: 20, max: 700 }, { id: 'vent', l: 'Solunum desteği (MV / NIV)', t: 's', opts: YN },
      { id: 'plt', l: 'Trombosit', t: 'n', u: '×10³/µL', min: 0, max: 2000, zero: true }, { id: 'bili', l: 'Bilirubin', t: 'n', u: 'mg/dL', min: 0.1, max: 60 },
      { id: 'cv', l: 'Kardiyovasküler', t: 's', opts: [['0', 'MAP ≥ 70 mmHg'], ['1', 'MAP < 70 mmHg'], ['2', 'Dopamin ≤ 5 ya da dobutamin (herhangi)'], ['3', 'Dopamin > 5, adrenalin ≤ 0,1 ya da noradrenalin ≤ 0,1'], ['4', 'Dopamin > 15, adrenalin > 0,1 ya da noradrenalin > 0,1']], hint: 'mcg/kg/dk, en az 1 saat' },
      { id: 'gcs', l: 'GKS', t: 'n', u: '3–15', min: 3, max: 15 }, { id: 'cr', l: 'Kreatinin', t: 'n', u: 'mg/dL', min: 0.1, max: 25 },
      { id: 'uo', l: 'İdrar (24 saat)', t: 's', opts: [['9', '≥ 500 mL ya da bilinmiyor'], ['3', '< 500 mL'], ['4', '< 200 mL']] }],
    calc(v) {
      const p = {
        resp: v.pf < 100 && v.vent === '1' ? 4 : v.pf < 200 && v.vent === '1' ? 3 : v.pf < 300 ? 2 : v.pf < 400 ? 1 : 0,
        coag: khPts(v.plt, [[(x) => x < 20, 4], [(x) => x < 50, 3], [(x) => x < 100, 2], [(x) => x < 150, 1]]),
        liver: khPts(v.bili, [[(x) => x >= 12, 4], [(x) => x >= 6, 3], [(x) => x >= 2, 2], [(x) => x >= 1.2, 1]]),
        cv: +v.cv,
        cns: khPts(v.gcs, [[(x) => x < 6, 4], [(x) => x <= 9, 3], [(x) => x <= 12, 2], [(x) => x <= 14, 1]]),
        renal: Math.max(khPts(v.cr, [[(x) => x >= 5, 4], [(x) => x >= 3.5, 3], [(x) => x >= 2, 2], [(x) => x >= 1.2, 1]]), v.uo === '9' ? 0 : +v.uo),
      };
      const s = Object.values(p).reduce((a, b) => a + b, 0);
      const r = { v: s, u: '/ 24', ...khBand(s, [[2, 'ok', 'Bazale göre ≥ 2 puan artış sepsisle ilişkili organ yetmezliğini gösterir.'], [7, 'warn', '2–6: organ yetmezliği var; bazale göre ≥ 2 puan artış sepsisi destekler. Günlük tekrarlayın.'], [10, 'danger', '7–9: belirgin organ yetmezliği; mortalite riski artar. Günlük değişimi izleyin.'], [null, 'danger', '≥ 10: ağır organ yetmezliği, yüksek mortalite.']]),
        rows: [['Solunum', p.resp], ['Pıhtılaşma', p.coag], ['Karaciğer', p.liver], ['Kardiyovasküler', p.cv], ['Santral sinir sistemi', p.cns], ['Böbrek', p.renal]] };
      if (v.pf < 200 && v.vent !== '1') r.notes = ['P/F < 200 ama solunum desteği yok: solunum puanı 2 ile sınırlı.'];
      return r;
    }, formula: 'Altı sistem × 0–4 puan', ref: 'Vincent JL et al., Intensive Care Med 1996; Singer M et al., JAMA 2016.' },
  { key: 'news2', name: 'NEWS2', cat: 'Acil ve servis', kw: 'news erken uyari skoru kotulesme', desc: 'Klinik kötüleşmeyi erken saptama skoru.',
    f: [{ id: 'rr', l: 'Solunum sayısı', t: 'n', u: '/dk', min: 2, max: 80 }, { id: 'spo2', l: 'SpO₂', t: 'n', u: '%', min: 50, max: 100 },
      { id: 'scale', l: 'SpO₂ ölçeği', t: 's', opts: [['1', 'Ölçek 1 (olağan)'], ['2', 'Ölçek 2 (hiperkapnik, hedef %88–92)']] }, { id: 'o2', l: 'Oksijen alıyor', t: 's', opts: YN },
      { id: 'sbp', l: 'Sistolik', t: 'n', u: 'mmHg', min: 30, max: 300 }, { id: 'hr', l: 'Nabız', t: 'n', u: '/dk', min: 20, max: 300 },
      { id: 'cons', l: 'Bilinç', t: 's', opts: [['0', 'Uyanık (A)'], ['3', 'Yeni konfüzyon, sese, ağrıya yanıt ya da yanıtsız (C/V/P/U)']] }, { id: 't', l: 'Ateş', t: 'n', u: '°C', min: 25, max: 45 }],
    calc(v) {
      const p = {
        rr: khPts(v.rr, [[(x) => x <= 8, 3], [(x) => x <= 11, 1], [(x) => x <= 20, 0], [(x) => x <= 24, 2], [() => true, 3]]),
        spo2: v.scale === '2'
          ? (v.spo2 <= 83 ? 3 : v.spo2 <= 85 ? 2 : v.spo2 <= 87 ? 1 : v.spo2 <= 92 || v.o2 !== '1' ? 0 : v.spo2 <= 94 ? 1 : v.spo2 <= 96 ? 2 : 3)
          : khPts(v.spo2, [[(x) => x <= 91, 3], [(x) => x <= 93, 2], [(x) => x <= 95, 1]]),
        o2: v.o2 === '1' ? 2 : 0,
        sbp: khPts(v.sbp, [[(x) => x <= 90, 3], [(x) => x <= 100, 2], [(x) => x <= 110, 1], [(x) => x <= 219, 0], [() => true, 3]]),
        hr: khPts(v.hr, [[(x) => x <= 40, 3], [(x) => x <= 50, 1], [(x) => x <= 90, 0], [(x) => x <= 110, 1], [(x) => x <= 130, 2], [() => true, 3]]),
        cons: +v.cons,
        t: khPts(v.t, [[(x) => x <= 35, 3], [(x) => x <= 36, 1], [(x) => x <= 38, 0], [(x) => x <= 39, 1], [() => true, 2]]),
      };
      const s = Object.values(p).reduce((a, b) => a + b, 0), red = Object.values(p).some((x) => x === 3);
      const r = s >= 7 ? { band: 'danger', txt: '≥ 7: yüksek klinik risk; acil yanıt ekibi, sürekli izlem.' } : s >= 5 ? { band: 'danger', txt: '5–6: orta risk; acil hekim değerlendirmesi, en az saatlik izlem.' }
        : red ? { band: 'warn', txt: 'Tek parametrede 3 puan: düşük-orta risk; acil hekim değerlendirmesi.' } : s >= 1 ? { band: 'warn', txt: '1–4: düşük risk; hemşire değerlendirmesi, 4–6 saatte bir izlem.' } : { band: 'ok', txt: '0: en az 12 saatte bir izlem.' };
      return { v: s, u: 'puan', ...r, rows: [['Solunum', p.rr], ['SpO₂', p.spo2], ['Oksijen', p.o2], ['Sistolik', p.sbp], ['Nabız', p.hr], ['Bilinç', p.cons], ['Ateş', p.t]] };
    }, formula: 'Yedi parametrenin puan toplamı', ref: 'Royal College of Physicians, NEWS2 (2017).' },
  { key: 'apache2', name: 'APACHE II', cat: 'Yoğun bakım', kw: 'apache 2 mortalite yogun bakim', desc: 'Yoğun bakıma kabulün ilk 24 saatindeki en kötü değerlerle hastalık ağırlığı.',
    f: [{ id: 'age', l: 'Yaş', t: 'n', u: 'yıl', min: 16, max: 120 }, { id: 't', l: 'Ateş (rektal)', t: 'n', u: '°C', min: 20, max: 45 }, { id: 'map', l: 'Ortalama arter basıncı', t: 'n', u: 'mmHg', min: 10, max: 250 },
      { id: 'hr', l: 'Nabız', t: 'n', u: '/dk', min: 10, max: 300 }, { id: 'rr', l: 'Solunum sayısı', t: 'n', u: '/dk', min: 0, max: 90, zero: true }, FIO2,
      { id: 'pao2', l: 'PaO₂', t: 'n', u: 'mmHg', min: 20, max: 700 }, { id: 'paco2', l: 'PaCO₂ (FiO₂ ≥ 0,5 ise)', t: 'n', u: 'mmHg', min: 5, max: 150, opt: true },
      { id: 'ph', l: 'Arter pH', t: 'n', u: '', min: 6.5, max: 8 }, { id: 'na', l: 'Na', t: 'n', u: 'mmol/L', min: 90, max: 200 }, { id: 'k', l: 'K', t: 'n', u: 'mmol/L', min: 1, max: 10 },
      { id: 'cr', l: 'Kreatinin', t: 'n', u: 'mg/dL', min: 0.1, max: 25 }, { id: 'arf', l: 'Akut böbrek yetmezliği', t: 's', opts: YN }, { id: 'hct', l: 'Hematokrit', t: 'n', u: '%', min: 5, max: 75 },
      { id: 'wbc', l: 'Lökosit', t: 'n', u: '×10³/µL', min: 0, max: 300, zero: true }, { id: 'gcs', l: 'GKS', t: 'n', u: '3–15', min: 3, max: 15 },
      { id: 'chr', l: 'Ağır organ yetmezliği / bağışıklık baskılanması öyküsü', t: 's', opts: [['0', 'Yok'], ['5', 'Var · ameliyatsız ya da acil ameliyat sonrası'], ['2', 'Var · elektif ameliyat sonrası']] }],
    calc(v) {
      const P = (x, hi, lo) => { for (const [lim, p] of hi) if (x >= lim) return p; for (const [lim, p] of lo) if (x <= lim) return p; return 0; };
      let oxy, oxyTxt;
      if (v.fio2 >= 0.5) {
        if (v.paco2 == null) throw new Error('FiO₂ ≥ 0,5 iken A-a gradyanı için PaCO₂ girilmeli.');
        const aa = v.fio2 * 713 - v.paco2 / 0.8 - v.pao2; oxy = aa >= 500 ? 4 : aa >= 350 ? 3 : aa >= 200 ? 2 : 0; oxyTxt = 'A-a ' + khF(aa, 0) + ' mmHg';
      } else { oxy = v.pao2 > 70 ? 0 : v.pao2 >= 61 ? 1 : v.pao2 >= 55 ? 3 : 4; oxyTxt = 'PaO₂ ' + khF(v.pao2, 0) + ' mmHg'; }
      const p = {
        'Ateş': P(v.t, [[41, 4], [39, 3], [38.5, 1]], [[29.9999, 4], [31.9999, 3], [33.9999, 2], [35.9999, 1]]),
        'MAP': P(v.map, [[160, 4], [130, 3], [110, 2]], [[49.9999, 4], [69.9999, 2]]),
        'Nabız': P(v.hr, [[180, 4], [140, 3], [110, 2]], [[39.9999, 4], [54.9999, 3], [69.9999, 2]]),
        'Solunum': P(v.rr, [[50, 4], [35, 3], [25, 1]], [[5.9999, 4], [9.9999, 2], [11.9999, 1]]),
        ['Oksijenasyon (' + oxyTxt + ')']: oxy,
        'pH': P(v.ph, [[7.7, 4], [7.6, 3], [7.5, 1]], [[7.1499, 4], [7.2499, 3], [7.3299, 2]]),
        'Na': P(v.na, [[180, 4], [160, 3], [155, 2], [150, 1]], [[110.9999, 4], [119.9999, 3], [129.9999, 2]]),
        'K': P(v.k, [[7, 4], [6, 3], [5.5, 1]], [[2.4999, 4], [2.9999, 2], [3.4999, 1]]),
        'Kreatinin': P(v.cr, [[3.5, 4], [2, 3], [1.5, 2]], [[0.5999, 2]]) * (v.arf === '1' ? 2 : 1),
        'Hematokrit': P(v.hct, [[60, 4], [50, 2], [46, 1]], [[19.9999, 4], [29.9999, 2]]),
        'Lökosit': P(v.wbc, [[40, 4], [20, 2], [15, 1]], [[0.9999, 4], [2.9999, 2]]),
        'GKS (15 − GKS)': 15 - v.gcs,
        'Yaş': v.age >= 75 ? 6 : v.age >= 65 ? 5 : v.age >= 55 ? 3 : v.age >= 45 ? 2 : 0,
        'Kronik sağlık': +v.chr,
      };
      const s = Object.values(p).reduce((a, b) => a + b, 0);
      const mort = s < 5 ? '~%4' : s < 10 ? '~%8' : s < 15 ? '~%15' : s < 20 ? '~%25' : s < 25 ? '~%40' : s < 30 ? '~%55' : s < 35 ? '~%75' : '~%85';
      return { v: s, u: '/ 71', band: s >= 25 ? 'danger' : s >= 15 ? 'warn' : 'ok', txt: 'Ameliyatsız hastada kabaca hastane mortalitesi ' + mort + ' (Knaus 1985; tanıya göre değişir).',
        rows: Object.entries(p).map(([k, x]) => [k, x]) };
    }, formula: 'Akut fizyoloji (12 değişken, ilk 24 saatin en kötüsü) + yaş + kronik sağlık puanı', ref: 'Knaus WA et al., Crit Care Med 1985.' },

  /* ===== Nöroloji ===== */
  { key: 'gcs', name: 'Glasgow Koma Skalası (GKS)', cat: 'Nöroloji', kw: 'gks gcs glasgow bilinc', desc: 'Göz, sözel ve motor yanıt toplamı (3–15).',
    f: [{ id: 'e', l: 'Göz açma (E)', t: 's', opts: [['4', '4 · Kendiliğinden'], ['3', '3 · Sese'], ['2', '2 · Basınca / ağrıya'], ['1', '1 · Yok']] },
      { id: 'vv', l: 'Sözel yanıt (V)', t: 's', opts: [['5', '5 · Oryante'], ['4', '4 · Konfüze'], ['3', '3 · Uygunsuz sözcükler'], ['2', '2 · Anlaşılmaz sesler'], ['1', '1 · Yok'], ['T', 'T · Entübe / değerlendirilemiyor']] },
      { id: 'm', l: 'Motor yanıt (M)', t: 's', opts: [['6', '6 · Emirlere uyar'], ['5', '5 · Ağrıyı lokalize eder'], ['4', '4 · Normal fleksiyon (çekme)'], ['3', '3 · Anormal fleksiyon'], ['2', '2 · Ekstansiyon'], ['1', '1 · Yok']] }],
    calc(v) {
      if (v.vv === 'T') { const em = +v.e + +v.m; return { v: em + 'T', u: '', band: 'info', txt: 'Sözel yanıt değerlendirilemiyor: E' + v.e + 'VT M' + v.m + '. Toplam yerine bileşenleri bildirin.' }; }
      const s = +v.e + +v.vv + +v.m;
      return { v: s, u: '/ 15', ...khBand(s, [[9, 'danger', '≤ 8: ağır beyin hasarı; hava yolu korumasını değerlendirin.'], [13, 'warn', '9–12: orta.'], [null, 'ok', '13–15: hafif.']]), copy: 'GKS ' + s + ' (E' + v.e + 'V' + v.vv + 'M' + v.m + ')' };
    }, formula: 'GKS = E + V + M', ref: 'Teasdale & Jennett, Lancet 1974; Glasgow Structured Approach 2014.' },
  { key: 'pediatric_gcs', name: 'Pediatrik GKS (< 2 yaş)', cat: 'Pediatri', kw: 'cocuk gks bebek', desc: 'Sözel yanıtı bebeğe uyarlanmış Glasgow skalası.',
    f: [{ id: 'e', l: 'Göz açma', t: 's', opts: [['4', '4 · Kendiliğinden'], ['3', '3 · Sese'], ['2', '2 · Ağrıya'], ['1', '1 · Yok']] },
      { id: 'vv', l: 'Sözel yanıt', t: 's', opts: [['5', '5 · Agular, gülümser, sesleri izler'], ['4', '4 · Huzursuz ağlar, avutulabilir'], ['3', '3 · Ağrıyla ağlar / inler, avutulamaz'], ['2', '2 · Ağrıyla inler, huzursuz'], ['1', '1 · Yok']] },
      { id: 'm', l: 'Motor yanıt', t: 's', opts: [['6', '6 · Olağan kendiliğinden hareket'], ['5', '5 · Dokunmaya çeker'], ['4', '4 · Ağrıya çeker'], ['3', '3 · Anormal fleksiyon'], ['2', '2 · Ekstansiyon'], ['1', '1 · Yok']] }],
    calc(v) { const s = +v.e + +v.vv + +v.m; return { v: s, u: '/ 15', ...khBand(s, [[9, 'danger', '≤ 8: ağır.'], [13, 'warn', '9–12: orta.'], [null, 'ok', '13–15: hafif.']]) }; },
    formula: 'E + V + M', ref: 'James HE, Pediatr Ann 1986; PECARN.' },
  { key: 'nihss', name: 'NIHSS', cat: 'Nöroloji', kw: 'nihss inme stroke', desc: 'İnme şiddeti (0–42); 15 madde.',
    f: [['1a', 'Bilinç düzeyi', [['0', '0 · Uyanık'], ['1', '1 · Hafif uyaranla uyanıyor'], ['2', '2 · Tekrarlı / ağrılı uyaran gerekiyor'], ['3', '3 · Yanıtsız / yalnız refleks']]],
      ['1b', 'Ay ve yaş soruları', [['0', '0 · İkisi doğru'], ['1', '1 · Biri doğru'], ['2', '2 · İkisi yanlış']]],
      ['1c', 'Göz aç-kapa, el sık-bırak', [['0', '0 · İkisini yapıyor'], ['1', '1 · Birini yapıyor'], ['2', '2 · Hiçbiri']]],
      ['2', 'Bakış', [['0', '0 · Olağan'], ['1', '1 · Kısmi bakış felci'], ['2', '2 · Zorlu deviasyon']]],
      ['3', 'Görme alanı', [['0', '0 · Kayıp yok'], ['1', '1 · Kısmi hemianopsi'], ['2', '2 · Tam hemianopsi'], ['3', '3 · İki taraflı (körlük)']]],
      ['4', 'Yüz felci', [['0', '0 · Olağan'], ['1', '1 · Hafif'], ['2', '2 · Kısmi'], ['3', '3 · Tam']]],
      ['5a', 'Sol kol motor', [['0', '0 · Düşme yok'], ['1', '1 · Düşüyor'], ['2', '2 · Yer çekimine karşı biraz çaba'], ['3', '3 · Yer çekimine karşı çaba yok'], ['4', '4 · Hareket yok'], ['0n', 'UN · Amputasyon / füzyon (0)']]],
      ['5b', 'Sağ kol motor', [['0', '0 · Düşme yok'], ['1', '1 · Düşüyor'], ['2', '2 · Yer çekimine karşı biraz çaba'], ['3', '3 · Yer çekimine karşı çaba yok'], ['4', '4 · Hareket yok'], ['0n', 'UN · Amputasyon / füzyon (0)']]],
      ['6a', 'Sol bacak motor', [['0', '0 · Düşme yok'], ['1', '1 · Düşüyor'], ['2', '2 · Yer çekimine karşı biraz çaba'], ['3', '3 · Yer çekimine karşı çaba yok'], ['4', '4 · Hareket yok'], ['0n', 'UN · Amputasyon / füzyon (0)']]],
      ['6b', 'Sağ bacak motor', [['0', '0 · Düşme yok'], ['1', '1 · Düşüyor'], ['2', '2 · Yer çekimine karşı biraz çaba'], ['3', '3 · Yer çekimine karşı çaba yok'], ['4', '4 · Hareket yok'], ['0n', 'UN · Amputasyon / füzyon (0)']]],
      ['7', 'Ekstremite ataksisi', [['0', '0 · Yok'], ['1', '1 · Bir ekstremitede'], ['2', '2 · İki ekstremitede']]],
      ['8', 'Duyu', [['0', '0 · Olağan'], ['1', '1 · Hafif-orta kayıp'], ['2', '2 · Ağır / tam kayıp']]],
      ['9', 'Dil (afazi)', [['0', '0 · Olağan'], ['1', '1 · Hafif-orta'], ['2', '2 · Ağır'], ['3', '3 · Global / sessiz']]],
      ['10', 'Dizartri', [['0', '0 · Olağan'], ['1', '1 · Hafif-orta'], ['2', '2 · Ağır / anlaşılmaz'], ['0n', 'UN · Entübe (0)']]],
      ['11', 'İhmal (sönme)', [['0', '0 · Yok'], ['1', '1 · Bir duyu türünde'], ['2', '2 · Birden çok duyu türünde']]]].map(([id, l, opts]) => ({ id: 'n' + id, l: id + '. ' + l, t: 's', opts })),
    calc(v) {
      const keys = Object.keys(v).filter((k) => k[0] === 'n'), s = keys.reduce((a, k) => a + (parseInt(v[k], 10) || 0), 0);
      return { v: s, u: '/ 42', ...khBand(s, [[1, 'ok', '0: belirgin inme bulgusu yok.'], [5, 'warn', '1–4: hafif inme.'], [16, 'danger', '5–15: orta inme.'], [21, 'danger', '16–20: orta-ağır inme.'], [null, 'danger', '21–42: ağır inme.']]) };
    }, formula: '15 madde puan toplamı', ref: 'Brott T et al., Stroke 1989; NIH Stroke Scale.' },
  { key: 'abcd2', name: 'ABCD² (GİA sonrası inme riski)', cat: 'Nöroloji', kw: 'abcd2 tia gecici iskemik atak', desc: 'Geçici iskemik atak sonrası kısa dönem inme riski.',
    f: [{ id: 'a', l: 'Yaş ≥ 60', t: 'c', p: 1 }, { id: 'b', l: 'İlk ölçümde KB ≥ 140/90', t: 'c', p: 1 },
      { id: 'c', l: 'Klinik', t: 's', opts: [['0', 'Diğer'], ['1', 'Güçsüzlük olmadan konuşma bozukluğu'], ['2', 'Tek taraflı güçsüzlük']] },
      { id: 'd', l: 'Süre', t: 's', opts: [['0', '< 10 dk'], ['1', '10–59 dk'], ['2', '≥ 60 dk']] }, { id: 'dm', l: 'Diyabet', t: 'c', p: 1 }],
    calc(v) {
      const s = khSum(v, ['a', 'b', 'c', 'd', 'dm']);
      return { v: s, u: '/ 7', ...khBand(s, [[4, 'ok', '0–3: düşük risk (2 günlük inme riski ~%1).'], [6, 'warn', '4–5: orta risk (~%4).'], [null, 'danger', '6–7: yüksek risk (~%8).']]),
        notes: ['Güncel kılavuzlar (ESO, AHA) tüm GİA hastalarının skor ne olursa olsun hızla değerlendirilmesini önerir; skor tek başına karar ölçütü değildir.'] };
    }, formula: 'Yaş + KB + klinik + süre + diyabet', ref: 'Johnston SC et al., Lancet 2007.' },
  { key: 'ich_score', name: 'ICH skoru', cat: 'Nöroloji', kw: 'intraserebral kanama ich', desc: 'İntraserebral kanamada 30 günlük mortalite.',
    f: [{ id: 'gcs', l: 'GKS', t: 's', opts: [['0', '13–15'], ['1', '5–12'], ['2', '3–4']] }, { id: 'vol', l: 'Hematom ≥ 30 mL', t: 'c', p: 1, hint: 'ABC/2 ile' },
      { id: 'ivh', l: 'İntraventriküler yayılım', t: 'c', p: 1 }, { id: 'inf', l: 'İnfratentoryal köken', t: 'c', p: 1 }, { id: 'age', l: 'Yaş ≥ 80', t: 'c', p: 1 },
      { id: 'a', l: 'Hacim yardımcısı · A (en büyük çap)', t: 'n', u: 'cm', min: 0.1, max: 20, opt: true }, { id: 'b', l: 'B (A’ya dik)', t: 'n', u: 'cm', min: 0.1, max: 20, opt: true }, { id: 'c', l: 'C (kesit sayısı × kalınlık)', t: 'n', u: 'cm', min: 0.1, max: 20, opt: true }],
    calc(v) {
      let vol = null;
      if (v.a != null && v.b != null && v.c != null) vol = v.a * v.b * v.c / 2;
      const s = khSum(v, ['gcs', 'ivh', 'inf', 'age']) + (vol != null ? (vol >= 30 ? 1 : 0) : v.vol);
      const m = [0, 13, 26, 72, 97, 100, 100][s];
      const r = { v: s, u: '/ 6', band: s >= 3 ? 'danger' : s >= 1 ? 'warn' : 'ok', txt: '30 günlük mortalite yaklaşık %' + m + ' (Hemphill 2001). Erken “tedavi etmeme” kararı için tek başına kullanılmamalıdır.' };
      if (vol != null) r.rows = [['ABC/2 hacim', khF(vol, 1) + ' mL' + (vol >= 30 ? ' (≥ 30: 1 puan)' : '')]];
      return r;
    }, formula: 'GKS + hacim + İVK + infratentoryal + yaş · hacim = A × B × C / 2', ref: 'Hemphill JC et al., Stroke 2001; Kothari 1996 (ABC/2).' },
  { key: 'cchr', name: 'Kanada BT baş kuralı', cat: 'Acil ve servis', kw: 'kanada bt bas travmasi minor kafa canadian ct head', desc: 'Hafif kafa travmasında (GKS 13–15, bilinç kaybı / amnezi / dezoryantasyon) BT gereksinimi.',
    f: [{ id: 'h1', l: 'Travmadan 2 saat sonra GKS < 15', t: 'c', p: 1 }, { id: 'h2', l: 'Açık ya da çökme kafatası kırığı şüphesi', t: 'c', p: 1 },
      { id: 'h3', l: 'Kafa tabanı kırığı belirtisi (hemotimpan, rakun gözü, BOS kaçağı, Battle)', t: 'c', p: 1 }, { id: 'h4', l: '≥ 2 kusma', t: 'c', p: 1 }, { id: 'h5', l: 'Yaş ≥ 65', t: 'c', p: 1 },
      { id: 'm1', l: 'Travma öncesine ≥ 30 dk amnezi', t: 'c', p: 1 }, { id: 'm2', l: 'Tehlikeli mekanizma (araç dışına fırlama, aracın çarptığı yaya, > 1 m / 5 basamaktan düşme)', t: 'c', p: 1 },
      { id: 'ex', l: 'Dışlama: < 16 yaş, antikoagülan, nöbet, belirgin olmayan travma', t: 'c', p: 1 }],
    calc(v) {
      if (v.ex) return { v: 'Uygulanmaz', u: '', band: 'info', txt: 'Kural bu hastada geçerli değil; klinik karar ve kurum protokolü uygulanır (antikoagülan kullananda düşük eşikle BT).' };
      const hi = khSum(v, ['h1', 'h2', 'h3', 'h4', 'h5']), md = khSum(v, ['m1', 'm2']);
      if (hi) return { v: 'BT gerekli', u: '', band: 'danger', txt: 'Yüksek risk ölçütü var: nöroşirürji gerektiren lezyon açısından BT çekilmeli.' };
      if (md) return { v: 'BT gerekli', u: '', band: 'warn', txt: 'Orta risk ölçütü var: BT’de anlamlı beyin hasarı açısından BT önerilir.' };
      return { v: 'BT gerekmez', u: '', band: 'ok', txt: 'Ölçüt yok: kurala göre BT gerekmez (klinik değerlendirme sürdürülür).' };
    }, formula: '5 yüksek + 2 orta risk ölçütü', ref: 'Stiell IG et al., Lancet 2001.' },
  { key: 'mannitol', name: 'Mannitol dozu ve hacmi', cat: 'Nöroloji', kw: 'mannitol kafa ici basinc osmoterapi', desc: 'g/kg dozdan verilecek mannitol hacmi.',
    f: [{ id: 'wt', l: 'Kilo', t: 'n', u: 'kg', min: 2, max: 300 }, { id: 'dose', l: 'Doz', t: 'n', u: 'g/kg', min: 0.1, max: 2, def: '0,5', hint: 'Genellikle 0,25–1 g/kg' },
      { id: 'conc', l: 'Konsantrasyon', t: 's', opts: [['20', '%20 (20 g / 100 mL)'], ['10', '%10 (10 g / 100 mL)'], ['15', '%15']] }, { id: 'min', l: 'Süre', t: 'n', u: 'dk', min: 5, max: 120, def: '20' }],
    calc(v) {
      const g = v.dose * v.wt, ml = g / (+v.conc / 100);
      const r = { v: khF(ml, 0), u: 'mL', band: v.dose > 1 ? 'warn' : 'info', txt: khF(g, 1) + ' g mannitol · ' + khF(ml / v.min * 60, 0) + ' mL/saat hızla ' + khF(v.min, 0) + ' dakikada.' };
      r.notes = ['Serum osmolalitesi ve osmolar açık izlenmeli; osmolar açık > 20 (ya da osmolalite > 320) ise ek doz önerilmez. Kristalleşmeye karşı filtreli set kullanın.'];
      if (v.dose > 1) r.notes.unshift('Doz 1 g/kg’ın üstünde.');
      return r;
    }, formula: 'Hacim (mL) = doz × kilo / (konsantrasyon / 100)', ref: 'Brain Trauma Foundation 2016; ürün bilgisi.' },

  /* ===== Sedasyon ===== */
  { key: 'rass', name: 'RASS', cat: 'Sedasyon', kw: 'richmond ajitasyon sedasyon', desc: 'Richmond ajitasyon-sedasyon ölçeği.',
    f: [{ id: 's', l: 'Gözlenen durum', t: 's', opts: [['4', '+4 · Saldırgan: personel için tehlike'], ['3', '+3 · Çok ajite: tüp / kateter çekiyor'], ['2', '+2 · Ajite: amaçsız hareket, ventilatörle uyumsuz'], ['1', '+1 · Huzursuz: kaygılı, saldırgan değil'], ['0', '0 · Uyanık ve sakin'],
      ['-1', '−1 · Uykulu: sese ≥ 10 sn göz teması'], ['-2', '−2 · Hafif sedasyon: sese < 10 sn göz teması'], ['-3', '−3 · Orta sedasyon: sese hareket, göz teması yok'], ['-4', '−4 · Derin sedasyon: sese yanıt yok, fiziksel uyarana hareket'], ['-5', '−5 · Uyandırılamıyor']], def: '0' }],
    calc(v) {
      const s = +v.s;
      return { v: (s > 0 ? '+' : '') + s, u: '', band: s >= 2 || s <= -4 ? 'danger' : s === 0 || s === -1 ? 'ok' : 'warn',
        txt: s >= 2 ? 'Ajitasyon: nedeni (ağrı, deliryum, hipoksi…) araştırın.' : s <= -4 ? 'Derin sedasyon: hedef değilse sedasyonu azaltın.' : s >= -2 && s <= 0 ? 'Çoğu hastada hafif sedasyon hedefi (0 ile −2) içinde.' : 'Hedefinizle karşılaştırın.',
        notes: ['RASS −3 ve üstünde deliryum değerlendirmesi (CAM-ICU) yapılabilir.'] };
    }, formula: '+4 ile −5 arası tek ölçüm', ref: 'Sessler CN et al., Am J Respir Crit Care Med 2002; PADIS 2018.' },
  { key: 'ramsay', name: 'Ramsay sedasyon skalası', cat: 'Sedasyon', kw: 'ramsay sedasyon', desc: 'Sedasyon derinliği (1–6).',
    f: [{ id: 's', l: 'Düzey', t: 's', opts: [['1', '1 · Kaygılı, ajite ya da huzursuz'], ['2', '2 · İşbirlikli, oryante, sakin'], ['3', '3 · Yalnız emirlere yanıt'], ['4', '4 · Glabellaya / yüksek sese hızlı yanıt'], ['5', '5 · Yavaş yanıt'], ['6', '6 · Yanıt yok']], def: '2' }],
    calc(v) { const s = +v.s; return { v: s, u: '/ 6', band: s === 1 || s === 6 ? 'danger' : s <= 4 ? 'ok' : 'warn', txt: s === 1 ? 'Yetersiz sedasyon / ajitasyon.' : s === 6 ? 'Aşırı derin sedasyon.' : s <= 3 ? 'Hafif sedasyon.' : 'Derin sedasyon.' }; },
    formula: '1–6 tek ölçüm', ref: 'Ramsay MA et al., BMJ 1974.' },

  /* ===== Kardiyoloji ===== */
  { key: 'qtc', name: 'Düzeltilmiş QT (QTc)', cat: 'Kardiyoloji', kw: 'qtc qt bazett fridericia framingham ekg', desc: 'Kalp hızına göre düzeltilmiş QT; dört formül.',
    f: [{ id: 'qt', l: 'QT', t: 'n', u: 'ms', min: 150, max: 800 }, { id: 'hr', l: 'Kalp hızı', t: 'n', u: '/dk', min: 20, max: 250 }, { id: 'sex', l: 'Cinsiyet', t: 's', opts: SEX }],
    calc(v) {
      const rr = 60 / v.hr, baz = v.qt / Math.sqrt(rr), fri = v.qt / Math.cbrt(rr), fra = v.qt + 154 * (1 - rr), hod = v.qt + 1.75 * (v.hr - 60);
      const lim = v.sex === 'f' ? 470 : 450, use = v.hr > 90 || v.hr < 60 ? fri : baz;
      return { v: khF(use, 0), u: 'ms · ' + (use === fri ? 'Fridericia' : 'Bazett'), ...khBand(khR(use, 0), [[lim, 'ok', 'Olağan (' + (v.sex === 'f' ? 'kadın < 470' : 'erkek < 450') + ' ms).'], [500, 'warn', 'Uzamış QTc; QT uzatan ilaçları ve elektrolitleri gözden geçirin.'], [null, 'danger', '≥ 500 ms: torsades riski belirgin artmış.']]),
        rows: [['Bazett', khF(baz, 0) + ' ms'], ['Fridericia', khF(fri, 0) + ' ms'], ['Framingham', khF(fra, 0) + ' ms'], ['Hodges', khF(hod, 0) + ' ms'], ['RR', khF(rr * 1000, 0) + ' ms']],
        notes: ['Nabız 60–90 dışında Bazett yanıltıcıdır; burada Fridericia esas alındı.'] };
    }, formula: 'Bazett QT/√RR · Fridericia QT/∛RR · Framingham QT + 154 × (1 − RR) · Hodges QT + 1,75 × (KH − 60)', ref: 'Rautaharju PM et al., AHA/ACCF/HRS 2009.' },
  { key: 'chadsvasc', name: 'CHA₂DS₂-VASc / CHA₂DS₂-VA', cat: 'Kardiyoloji', kw: 'chads vasc atriyal fibrilasyon inme antikoagulan', desc: 'Atriyal fibrilasyonda inme riski.',
    f: [{ id: 'chf', l: 'Kalp yetmezliği / sol ventrikül disfonksiyonu', t: 'c', p: 1 }, { id: 'htn', l: 'Hipertansiyon', t: 'c', p: 1 },
      { id: 'age', l: 'Yaş', t: 's', opts: [['0', '< 65'], ['1', '65–74'], ['2', '≥ 75']] }, { id: 'dm', l: 'Diyabet', t: 'c', p: 1 }, { id: 'st', l: 'İnme / GİA / tromboemboli öyküsü', t: 'c', p: 2 },
      { id: 'vasc', l: 'Vasküler hastalık (MI, periferik arter, aort plağı)', t: 'c', p: 1 }, { id: 'sex', l: 'Cinsiyet', t: 's', opts: SEX }],
    calc(v) {
      const va = khSum(v, ['chf', 'htn', 'age', 'dm', 'st', 'vasc']), vasc = va + (v.sex === 'f' ? 1 : 0);
      return { v: va, u: 'CHA₂DS₂-VA', band: va >= 2 ? 'danger' : va === 1 ? 'warn' : 'ok',
        txt: va >= 2 ? '≥ 2: oral antikoagülan önerilir (ESC 2024).' : va === 1 ? '1: oral antikoagülan düşünülmeli (bireysel karar).' : '0: antikoagülan önerilmez.',
        rows: [['CHA₂DS₂-VASc (kadın +1)', vasc]], notes: ['ESC 2024 kılavuzu cinsiyet puanı olmayan CHA₂DS₂-VA’yı kullanır; kanama riski ayrıca değerlendirilmeli.'] };
    }, formula: 'C 1 · H 1 · A₂ 2 · D 1 · S₂ 2 · V 1 · A 1 (· Sc kadın 1)', ref: 'Lip GYH et al., Chest 2010; Van Gelder IC et al., ESC AF Guidelines 2024.' },
  { key: 'hasbled', name: 'HAS-BLED', cat: 'Kardiyoloji', kw: 'hasbled kanama riski antikoagulan', desc: 'Antikoagülan altında majör kanama riski.',
    f: [{ id: 'h', l: 'Kontrolsüz HT (sistolik > 160)', t: 'c', p: 1 }, { id: 'r', l: 'Böbrek işlev bozukluğu (diyaliz, nakil, Cr > 2,26 mg/dL)', t: 'c', p: 1 },
      { id: 'l', l: 'Karaciğer işlev bozukluğu (siroz, bilirubin > 2 × ÜSD + AST/ALT > 3 × ÜSD)', t: 'c', p: 1 }, { id: 's', l: 'İnme öyküsü', t: 'c', p: 1 },
      { id: 'b', l: 'Kanama öyküsü / yatkınlık', t: 'c', p: 1 }, { id: 'i', l: 'Labil INR (TTR < %60)', t: 'c', p: 1 }, { id: 'e', l: 'Yaş > 65', t: 'c', p: 1 },
      { id: 'd', l: 'Antiagregan / NSAİİ kullanımı', t: 'c', p: 1 }, { id: 'a', l: 'Alkol (≥ 8 birim / hafta)', t: 'c', p: 1 }],
    calc(v) {
      const s = khSum(v, ['h', 'r', 'l', 's', 'b', 'i', 'e', 'd', 'a']);
      return { v: s, u: '/ 9', ...(s >= 3 ? { band: 'danger', txt: '≥ 3: yüksek kanama riski; değiştirilebilir risk etkenlerini düzeltin ve sık izleyin (tek başına antikoagülanı bırakma nedeni değildir).' } : { band: s === 2 ? 'warn' : 'ok', txt: s === 2 ? '2: orta risk.' : '0–1: düşük risk.' }) };
    }, formula: 'Her ölçüt 1 puan', ref: 'Pisters R et al., Chest 2010.' },
  { key: 'heart', name: 'HEART skoru', cat: 'Kardiyoloji', kw: 'heart gogus agrisi acs', desc: 'Acilde göğüs ağrısında 6 haftalık majör kardiyak olay riski.',
    f: [{ id: 'h', l: 'Öykü', t: 's', opts: [['0', '0 · Hafif şüpheli'], ['1', '1 · Orta şüpheli'], ['2', '2 · Yüksek şüpheli']] },
      { id: 'e', l: 'EKG', t: 's', opts: [['0', '0 · Olağan'], ['1', '1 · Özgül olmayan repolarizasyon bozukluğu'], ['2', '2 · Belirgin ST deviasyonu']] },
      { id: 'a', l: 'Yaş', t: 's', opts: [['0', '< 45'], ['1', '45–64'], ['2', '≥ 65']] },
      { id: 'r', l: 'Risk etkenleri', t: 's', opts: [['0', 'Yok'], ['1', '1–2 etken'], ['2', '≥ 3 etken ya da bilinen aterosklerotik hastalık']] },
      { id: 't', l: 'Troponin', t: 's', opts: [['0', '≤ üst sınır'], ['1', '1–3 × üst sınır'], ['2', '> 3 × üst sınır']] }],
    calc(v) {
      const s = khSum(v, ['h', 'e', 'a', 'r', 't']);
      return { v: s, u: '/ 10', ...khBand(s, [[4, 'ok', '0–3: düşük risk (MACE ~%1,7); erken taburculuk düşünülebilir.'], [7, 'warn', '4–6: orta risk (~%16,6); gözlem ve ileri tetkik.'], [null, 'danger', '7–10: yüksek risk (~%50–65); erken girişimsel strateji.']]) };
    }, formula: 'Öykü + EKG + yaş + risk etkenleri + troponin', ref: 'Six AJ et al., Neth Heart J 2008; Backus BE et al., Int J Cardiol 2013.' },
  { key: 'timi_uanstemi', name: 'TIMI (UA / NSTEMI)', cat: 'Kardiyoloji', kw: 'timi nstemi kararsiz angina', desc: '14 günlük ölüm, MI ya da acil revaskülarizasyon riski.',
    f: [{ id: 'a', l: 'Yaş ≥ 65', t: 'c', p: 1 }, { id: 'b', l: '≥ 3 KAH risk etkeni', t: 'c', p: 1 }, { id: 'c', l: 'Bilinen KAH (darlık ≥ %50)', t: 'c', p: 1 },
      { id: 'd', l: 'Son 7 günde aspirin', t: 'c', p: 1 }, { id: 'e', l: '24 saatte ≥ 2 anjina atağı', t: 'c', p: 1 }, { id: 'f', l: 'ST sapması ≥ 0,5 mm', t: 'c', p: 1 }, { id: 'g', l: 'Pozitif kardiyak belirteç', t: 'c', p: 1 }],
    calc(v) {
      const s = khSum(v, ['a', 'b', 'c', 'd', 'e', 'f', 'g']), risk = [4.7, 4.7, 8.3, 13.2, 19.9, 26.2, 40.9, 40.9][s];
      return { v: s, u: '/ 7', band: s >= 5 ? 'danger' : s >= 3 ? 'warn' : 'ok', txt: '14 günlük olay riski ~%' + khF(risk, 1) + '.' };
    }, formula: '7 ölçüt × 1 puan', ref: 'Antman EM et al., JAMA 2000.' },
  { key: 'timi_stemi', name: 'TIMI (STEMI)', cat: 'Kardiyoloji', kw: 'timi stemi mortalite', desc: 'STEMI’de 30 günlük mortalite.',
    f: [{ id: 'age', l: 'Yaş', t: 's', opts: [['0', '< 65'], ['2', '65–74'], ['3', '≥ 75']] }, { id: 'dm', l: 'Diyabet, HT ya da anjina öyküsü', t: 'c', p: 1 },
      { id: 'sbp', l: 'Sistolik < 100', t: 'c', p: 3 }, { id: 'hr', l: 'Nabız > 100', t: 'c', p: 2 }, { id: 'k', l: 'Killip II–IV', t: 'c', p: 2 },
      { id: 'w', l: 'Kilo < 67 kg', t: 'c', p: 1 }, { id: 'ant', l: 'Anterior ST yükselmesi ya da sol dal bloğu', t: 'c', p: 1 }, { id: 't', l: 'Tedaviye kadar > 4 saat', t: 'c', p: 1 }],
    calc(v) {
      const s = khSum(v, ['age', 'dm', 'sbp', 'hr', 'k', 'w', 'ant', 't']), m = [0.8, 1.6, 2.2, 4.4, 7.3, 12.4, 16.1, 23.4, 26.8][Math.min(s, 9)] ?? 35.9;
      return { v: s, u: '/ 14', band: s >= 5 ? 'danger' : s >= 3 ? 'warn' : 'ok', txt: '30 günlük mortalite ~%' + khF(s > 8 ? 35.9 : m, 1) + '.' };
    }, formula: '0–14 puan', ref: 'Morrow DA et al., Circulation 2000.' },

  /* ===== Acil: karar kuralları ===== */
  { key: 'wells_pe', name: 'Wells (pulmoner emboli)', cat: 'Acil ve servis', kw: 'wells pe pulmoner emboli', desc: 'Pulmoner emboli için klinik olasılık.',
    f: [{ id: 'a', l: 'DVT klinik bulgusu', t: 'c', p: 3 }, { id: 'b', l: 'PE en olası tanı', t: 'c', p: 3 }, { id: 'c', l: 'Nabız > 100', t: 'c', p: 1.5 },
      { id: 'd', l: '≥ 3 gün immobilizasyon ya da son 4 haftada ameliyat', t: 'c', p: 1.5 }, { id: 'e', l: 'Önceki DVT / PE', t: 'c', p: 1.5 }, { id: 'f', l: 'Hemoptizi', t: 'c', p: 1 }, { id: 'g', l: 'Malignite (son 6 ayda tedavi)', t: 'c', p: 1 }],
    calc(v) {
      const s = khSum(v, ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
      return { v: khF(s, 1), u: 'puan', band: s > 4 ? 'danger' : s >= 2 ? 'warn' : 'ok', txt: s > 4 ? '> 4: PE olası; BT anjiyografi.' : '≤ 4: PE olası değil; D-dimer ile değerlendirin (yaşa göre eşik > 50 yaş: yaş × 10 µg/L).',
        rows: [['Üç düzeyli', s > 6 ? 'Yüksek (> 6)' : s >= 2 ? 'Orta (2–6)' : 'Düşük (< 2)']] };
    }, formula: 'Toplam puan', ref: 'Wells PS et al., Thromb Haemost 2000; ESC PE 2019.' },
  { key: 'wells_dvt', name: 'Wells (DVT)', cat: 'Acil ve servis', kw: 'wells dvt derin ven trombozu', desc: 'Derin ven trombozu için klinik olasılık.',
    f: [{ id: 'a', l: 'Aktif kanser', t: 'c', p: 1 }, { id: 'b', l: 'Bacakta felç, parezi ya da alçı', t: 'c', p: 1 }, { id: 'c', l: '> 3 gün yatak istirahati ya da 12 hafta içinde büyük ameliyat', t: 'c', p: 1 },
      { id: 'd', l: 'Derin ven boyunca lokal hassasiyet', t: 'c', p: 1 }, { id: 'e', l: 'Tüm bacakta şişlik', t: 'c', p: 1 }, { id: 'f', l: 'Baldır çevresi diğerinden > 3 cm', t: 'c', p: 1 },
      { id: 'g', l: 'Gode bırakan ödem (yalnız semptomlu bacak)', t: 'c', p: 1 }, { id: 'h', l: 'Kollateral yüzeyel venler (varis değil)', t: 'c', p: 1 }, { id: 'i', l: 'Önceki DVT', t: 'c', p: 1 },
      { id: 'j', l: 'En az DVT kadar olası başka tanı', t: 'c', p: -2 }],
    calc(v) {
      const s = khSum(v, ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']);
      return { v: s, u: 'puan', band: s >= 2 ? 'danger' : 'ok', txt: s >= 2 ? '≥ 2: DVT olası; kompresyon ultrasonografi.' : '< 2: DVT olası değil; D-dimer negatifse dışlanır.',
        rows: [['Üç düzeyli', s >= 3 ? 'Yüksek (≥ 3)' : s >= 1 ? 'Orta (1–2)' : 'Düşük (≤ 0)']] };
    }, formula: 'Toplam puan (alternatif tanı −2)', ref: 'Wells PS et al., N Engl J Med 2003.' },
  { key: 'pesi', name: 'PESI ve sPESI', cat: 'Acil ve servis', kw: 'pesi spesi pulmoner emboli siddet', desc: 'Pulmoner embolide 30 günlük mortalite riski.',
    f: [{ id: 'age', l: 'Yaş', t: 'n', u: 'yıl', min: 16, max: 120 }, { id: 'male', l: 'Erkek', t: 'c', p: 10 }, { id: 'ca', l: 'Kanser', t: 'c', p: 30 }, { id: 'chf', l: 'Kronik kalp yetmezliği', t: 'c', p: 10 },
      { id: 'lung', l: 'Kronik akciğer hastalığı', t: 'c', p: 10 }, { id: 'hr', l: 'Nabız ≥ 110', t: 'c', p: 20 }, { id: 'sbp', l: 'Sistolik < 100', t: 'c', p: 30 }, { id: 'rr', l: 'Solunum ≥ 30', t: 'c', p: 20 },
      { id: 't', l: 'Ateş < 36 °C', t: 'c', p: 20 }, { id: 'ms', l: 'Bilinç değişikliği', t: 'c', p: 60 }, { id: 'sat', l: 'SpO₂ < %90', t: 'c', p: 20 }],
    calc(v) {
      const s = v.age + khSum(v, ['male', 'ca', 'chf', 'lung', 'hr', 'sbp', 'rr', 't', 'ms', 'sat']);
      const cls = s <= 65 ? ['I', 'çok düşük (%0–1,6)'] : s <= 85 ? ['II', 'düşük (%1,7–3,5)'] : s <= 105 ? ['III', 'orta (%3,2–7,1)'] : s <= 125 ? ['IV', 'yüksek (%4,0–11,4)'] : ['V', 'çok yüksek (%10,0–24,5)'];
      const sp = (v.age > 80 ? 1 : 0) + (v.ca ? 1 : 0) + (v.chf || v.lung ? 1 : 0) + (v.hr ? 1 : 0) + (v.sbp ? 1 : 0) + (v.sat ? 1 : 0);
      return { v: s, u: 'puan · sınıf ' + cls[0], band: s > 105 ? 'danger' : s > 85 ? 'warn' : 'ok', txt: '30 günlük mortalite ' + cls[1] + '.',
        rows: [['sPESI', sp + (sp ? ' · yüksek risk (%10,9)' : ' · düşük risk (%1,0)')]] };
    }, formula: 'Yaş + ölçüt puanları · sPESI: yaş > 80, kanser, kronik kalp-akciğer, nabız ≥ 110, sistolik < 100, SpO₂ < 90', ref: 'Aujesky D et al., Am J Respir Crit Care Med 2005; Jiménez D et al., Arch Intern Med 2010.' },
  { key: 'curb65', name: 'CURB-65', cat: 'Enfeksiyon', kw: 'curb65 pnomoni toplum kokenli', desc: 'Toplum kökenli pnömonide 30 günlük mortalite ve bakım yeri.',
    f: [{ id: 'c', l: 'Yeni konfüzyon', t: 'c', p: 1 }, { id: 'urea', l: 'Üre / BUN', t: 'u' }, { id: 'rr', l: 'Solunum ≥ 30/dk', t: 'c', p: 1 },
      { id: 'bp', l: 'Sistolik < 90 ya da diyastolik ≤ 60', t: 'c', p: 1 }, { id: 'age', l: 'Yaş ≥ 65', t: 'c', p: 1 }],
    calc(v) {
      const u = v.urea.mmol > 7 ? 1 : 0, s = khSum(v, ['c', 'rr', 'bp', 'age']) + u;
      return { v: s, u: '/ 5', ...khBand(s, [[2, 'ok', '0–1: düşük risk (mortalite < %3); ayaktan tedavi düşünülebilir.'], [3, 'warn', '2: orta risk (~%9); hastanede tedavi.'], [null, 'danger', '3–5: ağır pnömoni (%15–40); yoğun bakım değerlendirmesi.']]),
        rows: [['Üre > 7 mmol/L (BUN > 19 mg/dL)', u ? 'Evet' : 'Hayır']] };
    }, formula: 'C + U (üre > 7 mmol/L) + R + B + 65', ref: 'Lim WS et al., Thorax 2003.' },
  { key: 'mcisaac', name: 'Centor / McIsaac', cat: 'Enfeksiyon', kw: 'centor mcisaac farenjit strep bogaz', desc: 'Farenjitte A grubu streptokok olasılığı.',
    f: [{ id: 't', l: 'Ateş > 38 °C', t: 'c', p: 1 }, { id: 'c', l: 'Öksürük yok', t: 'c', p: 1 }, { id: 'n', l: 'Hassas ön servikal lenfadenopati', t: 'c', p: 1 },
      { id: 'x', l: 'Tonsiller şişlik / eksüda', t: 'c', p: 1 }, { id: 'age', l: 'Yaş', t: 's', opts: [['1', '3–14'], ['0', '15–44'], ['-1', '≥ 45']], def: '0' }],
    calc(v) {
      const s = khSum(v, ['t', 'c', 'n', 'x', 'age']), p = s <= 0 ? '%1–2,5' : s === 1 ? '%5–10' : s === 2 ? '%11–17' : s === 3 ? '%28–35' : '%51–53';
      return { v: s, u: 'puan', band: s >= 4 ? 'danger' : s >= 2 ? 'warn' : 'ok', txt: 'GAS olasılığı ' + p + '. ' + (s <= 1 ? 'Test ve antibiyotik önerilmez.' : 'Hızlı antijen testi / kültür; sonuca göre tedavi.') };
    }, formula: 'Centor 4 ölçüt + yaş düzeltmesi', ref: 'McIsaac WJ et al., JAMA 2004.' },
  { key: 'lrinec', name: 'LRINEC', cat: 'Enfeksiyon', kw: 'lrinec nekrotizan fasiit', desc: 'Nekrotizan yumuşak doku enfeksiyonu riski (laboratuvar).',
    f: [{ id: 'crp', l: 'CRP', t: 'n', u: 'mg/L', min: 0, max: 1000, zero: true, hint: 'mg/dL ise 10 ile çarpın' }, { id: 'wbc', l: 'Lökosit', t: 'n', u: '×10³/µL', min: 0, max: 300, zero: true },
      { id: 'hb', l: 'Hemoglobin', t: 'n', u: 'g/dL', min: 2, max: 25 }, { id: 'na', l: 'Na', t: 'n', u: 'mmol/L', min: 90, max: 200 }, { id: 'cr', l: 'Kreatinin', t: 'n', u: 'mg/dL', min: 0.1, max: 25 }, { id: 'glu', l: 'Glukoz', t: 'n', u: 'mg/dL', min: 20, max: 3000 }],
    calc(v) {
      const p = [v.crp >= 150 ? 4 : 0, v.wbc > 25 ? 2 : v.wbc >= 15 ? 1 : 0, v.hb < 11 ? 2 : v.hb <= 13.5 ? 1 : 0, v.na < 135 ? 2 : 0, v.cr > 1.6 ? 2 : 0, v.glu > 180 ? 1 : 0];
      const s = p.reduce((a, b) => a + b, 0);
      return { v: s, u: '/ 13', ...khBand(s, [[6, 'ok', '≤ 5: düşük risk (< %50).'], [8, 'warn', '6–7: orta risk (%50–75).'], [null, 'danger', '≥ 8: yüksek risk (> %75).']]),
        notes: ['Duyarlılığı sınırlıdır: klinik şüphe varsa düşük skor cerrahi değerlendirmeyi geciktirmemeli.'] };
    }, formula: 'CRP ≥ 150 mg/L 4 · lökosit 15–25 1, > 25 2 · Hb 11–13,5 1, < 11 2 · Na < 135 2 · Cr > 1,6 2 · glukoz > 180 1', ref: 'Wong CH et al., Crit Care Med 2004.' },
  { key: 'nexus_cspine', name: 'NEXUS servikal omurga', cat: 'Acil ve servis', kw: 'nexus servikal boyun travma goruntuleme', desc: 'Künt travmada servikal görüntüleme gereksinimi.',
    f: [{ id: 'a', l: 'Orta hat servikal hassasiyet', t: 'c', p: 1 }, { id: 'b', l: 'Fokal nörolojik defisit', t: 'c', p: 1 }, { id: 'c', l: 'Bilinç değişikliği', t: 'c', p: 1 },
      { id: 'd', l: 'İntoksikasyon', t: 'c', p: 1 }, { id: 'e', l: 'Dikkat dağıtıcı ağrılı yaralanma', t: 'c', p: 1 }],
    calc(v) {
      const s = khSum(v, ['a', 'b', 'c', 'd', 'e']);
      return s ? { v: 'Görüntüleme gerekli', u: '', band: 'danger', txt: 'En az bir ölçüt var.' } : { v: 'Görüntüleme gerekmez', u: '', band: 'ok', txt: 'Beş ölçütün hiçbiri yok: klinik olarak serbestlenebilir.' };
    }, formula: '5 ölçütün hiçbiri yoksa düşük risk', ref: 'Hoffman JR et al., N Engl J Med 2000.' },
  { key: 'canadian_cspine', name: 'Kanada servikal omurga kuralı', cat: 'Acil ve servis', kw: 'kanada servikal boyun canadian c spine', desc: 'Uyanık (GKS 15), stabil travma hastasında servikal görüntüleme.',
    f: [{ id: 'h1', l: 'Yüksek risk: yaş ≥ 65', t: 'c', p: 1 }, { id: 'h2', l: 'Yüksek risk: tehlikeli mekanizma (≥ 1 m / 5 basamak düşme, aksiyel yük, yüksek hızlı kaza, devrilme, fırlama, motorlu araç / bisiklet)', t: 'c', p: 1 },
      { id: 'h3', l: 'Yüksek risk: ekstremitelerde parestezi', t: 'c', p: 1 },
      { id: 'l1', l: 'Düşük risk: basit arkadan çarpma', t: 'c', p: 1 }, { id: 'l2', l: 'Düşük risk: acilde oturur pozisyonda', t: 'c', p: 1 }, { id: 'l3', l: 'Düşük risk: herhangi bir zaman yürüyebildi', t: 'c', p: 1 },
      { id: 'l4', l: 'Düşük risk: boyun ağrısı gecikmeli başladı', t: 'c', p: 1 }, { id: 'l5', l: 'Düşük risk: orta hat hassasiyeti yok', t: 'c', p: 1 },
      { id: 'rot', l: 'Boynunu sağa ve sola 45° aktif çevirebiliyor', t: 's', opts: [['', 'Denenmedi'], ['1', 'Evet'], ['0', 'Hayır']] }],
    calc(v) {
      if (khSum(v, ['h1', 'h2', 'h3'])) return { v: 'Görüntüleme gerekli', u: '', band: 'danger', txt: 'Yüksek risk ölçütü var.' };
      if (!khSum(v, ['l1', 'l2', 'l3', 'l4', 'l5'])) return { v: 'Görüntüleme gerekli', u: '', band: 'danger', txt: 'Hareket açıklığını güvenle değerlendirmeye izin veren düşük risk ölçütü yok.' };
      if (v.rot === '') return { v: 'Rotasyonu değerlendirin', u: '', band: 'warn', txt: 'Düşük risk ölçütü var: boyun rotasyonunu deneyin.' };
      return v.rot === '1' ? { v: 'Görüntüleme gerekmez', u: '', band: 'ok', txt: '45° aktif rotasyon yapabiliyor.' } : { v: 'Görüntüleme gerekli', u: '', band: 'danger', txt: 'Aktif rotasyon yapamıyor.' };
    }, formula: 'Yüksek risk → görüntüle · düşük risk yoksa → görüntüle · rotasyon yoksa → görüntüle', ref: 'Stiell IG et al., JAMA 2001.' },
  { key: 'pecarn_head', name: 'PECARN çocuk kafa travması', cat: 'Pediatri', kw: 'pecarn cocuk kafa travmasi bt', desc: 'GKS 14–15 çocukta klinik önemli beyin hasarı riski ve BT kararı.',
    f: [{ id: 'age', l: 'Yaş', t: 's', opts: [['lt2', '< 2 yaş'], ['ge2', '≥ 2 yaş']] },
      { id: 'a1', l: 'GKS 14 ya da bilinç değişikliği (ajitasyon, uyku hali, yavaş yanıt, tekrarlayan soru)', t: 'c', p: 1 },
      { id: 'a2', l: '< 2 yaş: ele gelen kafatası kırığı · ≥ 2 yaş: kafa tabanı kırığı belirtisi', t: 'c', p: 1 },
      { id: 'b1', l: '< 2 yaş: frontal dışı skalp hematomu · ≥ 2 yaş: kusma', t: 'c', p: 1 }, { id: 'b2', l: 'Bilinç kaybı (< 2 yaş: ≥ 5 sn)', t: 'c', p: 1 },
      { id: 'b3', l: 'Ağır mekanizma (araç dışına fırlama, devrilme, yaya / kasksız bisiklet çarpması, < 2 yaş > 0,9 m, ≥ 2 yaş > 1,5 m düşme, yüksek hızlı cisim)', t: 'c', p: 1 },
      { id: 'b4', l: '< 2 yaş: ebeveyne göre olağan davranmıyor · ≥ 2 yaş: şiddetli baş ağrısı', t: 'c', p: 1 }],
    calc(v) {
      const kid = v.age === 'lt2';
      if (khSum(v, ['a1', 'a2'])) return { v: 'BT önerilir', u: '', band: 'danger', txt: 'Klinik önemli beyin hasarı riski ~%' + (kid ? '4,4' : '4,3') + '.' };
      if (khSum(v, ['b1', 'b2', 'b3', 'b4'])) return { v: 'Gözlem ya da BT', u: '', band: 'warn', txt: 'Risk ~%0,9. Karar: hekim deneyimi, birden çok bulgu, kötüleşme, < 3 ay yaş ve ebeveyn tercihi.' };
      return { v: 'BT önerilmez', u: '', band: 'ok', txt: 'Risk < %' + (kid ? '0,02' : '0,05') + '.' };
    }, formula: 'Yaşa göre iki aşamalı kural', ref: 'Kuppermann N et al., Lancet 2009.' },
  { key: 'alvarado', name: 'Alvarado', cat: 'Acil ve servis', kw: 'alvarado apandisit', desc: 'Akut apandisit olasılığı.',
    f: [{ id: 'a', l: 'Sağ alt kadrana göç eden ağrı', t: 'c', p: 1 }, { id: 'b', l: 'İştahsızlık', t: 'c', p: 1 }, { id: 'c', l: 'Bulantı / kusma', t: 'c', p: 1 },
      { id: 'd', l: 'Sağ alt kadran hassasiyeti', t: 'c', p: 2 }, { id: 'e', l: 'Rebound', t: 'c', p: 1 }, { id: 'f', l: 'Ateş ≥ 37,3 °C', t: 'c', p: 1 },
      { id: 'g', l: 'Lökositoz > 10 000', t: 'c', p: 2 }, { id: 'h', l: 'Sola kayma (nötrofil > %75)', t: 'c', p: 1 }],
    calc(v) {
      const s = khSum(v, ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
      return { v: s, u: '/ 10', ...khBand(s, [[5, 'ok', '1–4: apandisit olası değil.'], [7, 'warn', '5–6: olası; görüntüleme / gözlem.'], [9, 'danger', '7–8: büyük olasılıkla.'], [null, 'danger', '9–10: çok büyük olasılıkla.']]) };
    }, formula: 'MANTRELS', ref: 'Alvarado A, Ann Emerg Med 1986.' },

  /* ===== Gastroenteroloji / karaciğer ===== */
  { key: 'meld_na', name: 'MELD-Na', cat: 'Karaciğer', kw: 'meld na siroz karaciger nakil', desc: 'Sirozda 90 günlük mortalite (UNOS 2016).',
    f: [{ id: 'cr', l: 'Kreatinin', t: 'n', u: 'mg/dL', min: 0.1, max: 25 }, { id: 'bili', l: 'Bilirubin', t: 'n', u: 'mg/dL', min: 0.1, max: 80 }, { id: 'inr', l: 'INR', t: 'n', u: '', min: 0.5, max: 15 },
      { id: 'na', l: 'Na', t: 'n', u: 'mmol/L', min: 100, max: 180 }, { id: 'hd', l: 'Son 1 haftada ≥ 2 diyaliz ya da 24 saat CVVHD', t: 's', opts: YN }],
    calc(v) {
      const cr = v.hd === '1' ? 4 : Math.min(Math.max(v.cr, 1), 4), bi = Math.max(v.bili, 1), inr = Math.max(v.inr, 1), na = Math.min(Math.max(v.na, 125), 137);
      const mi = Math.round((0.957 * Math.log(cr) + 0.378 * Math.log(bi) + 1.120 * Math.log(inr) + 0.643) * 10) / 10 * 10;
      let m = mi > 11 ? mi + 1.32 * (137 - na) - 0.033 * mi * (137 - na) : mi;
      m = Math.min(40, Math.round(m));
      const mort = m <= 9 ? '%1,9' : m <= 19 ? '%6,0' : m <= 29 ? '%19,6' : m <= 39 ? '%52,6' : '%71,3';
      return { v: m, u: 'puan', band: m >= 30 ? 'danger' : m >= 20 ? 'warn' : 'ok', txt: '90 günlük mortalite yaklaşık ' + mort + '.', rows: [['MELD (Na öncesi)', Math.round(mi)]] };
    }, formula: 'MELD = 10 × (0,957 ln Cr + 0,378 ln bil + 1,120 ln INR + 0,643) · MELD > 11 ise + 1,32 × (137 − Na) − 0,033 × MELD × (137 − Na)', ref: 'Kim WR et al., N Engl J Med 2008; OPTN/UNOS 2016.' },
  { key: 'child_pugh', name: 'Child-Pugh', cat: 'Karaciğer', kw: 'child pugh siroz', desc: 'Sirozda hastalık ağırlığı.',
    f: [{ id: 'bili', l: 'Bilirubin', t: 'n', u: 'mg/dL', min: 0.1, max: 80 }, { id: 'alb', l: 'Albümin', t: 'n', u: 'g/dL', min: 0.5, max: 7 }, { id: 'inr', l: 'INR', t: 'n', u: '', min: 0.5, max: 15 },
      { id: 'asc', l: 'Asit', t: 's', opts: [['1', 'Yok'], ['2', 'Hafif (tedaviyle kontrol)'], ['3', 'Orta-ağır (dirençli)']] }, { id: 'enc', l: 'Ensefalopati', t: 's', opts: [['1', 'Yok'], ['2', 'Evre 1–2'], ['3', 'Evre 3–4']] }],
    calc(v) {
      const s = (v.bili < 2 ? 1 : v.bili <= 3 ? 2 : 3) + (v.alb > 3.5 ? 1 : v.alb >= 2.8 ? 2 : 3) + (v.inr < 1.7 ? 1 : v.inr <= 2.3 ? 2 : 3) + +v.asc + +v.enc;
      const c = s <= 6 ? ['A', 'ok', '1 yıllık sağkalım ~%100, 2 yıllık ~%85.'] : s <= 9 ? ['B', 'warn', '1 yıllık ~%80, 2 yıllık ~%60.'] : ['C', 'danger', '1 yıllık ~%45, 2 yıllık ~%35.'];
      return { v: c[0], u: '(' + s + ' puan)', band: c[1], txt: 'Sınıf ' + c[0] + ': ' + c[2] };
    }, formula: '5 ölçüt × 1–3 puan · A 5–6 · B 7–9 · C 10–15', ref: 'Pugh RN et al., Br J Surg 1973.' },
  { key: 'gb_score', name: 'Glasgow-Blatchford', cat: 'Gastroenteroloji', kw: 'glasgow blatchford ust gis kanama gbs', desc: 'Üst GİS kanamada girişim gereksinimi riski.',
    f: [{ id: 'urea', l: 'Üre / BUN', t: 'u' }, { id: 'hb', l: 'Hemoglobin', t: 'n', u: 'g/dL', min: 2, max: 25 }, { id: 'sex', l: 'Cinsiyet', t: 's', opts: SEX },
      { id: 'sbp', l: 'Sistolik', t: 'n', u: 'mmHg', min: 30, max: 300 }, { id: 'hr', l: 'Nabız ≥ 100', t: 'c', p: 1 }, { id: 'mel', l: 'Melena', t: 'c', p: 1 },
      { id: 'syn', l: 'Senkop', t: 'c', p: 2 }, { id: 'liv', l: 'Karaciğer hastalığı', t: 'c', p: 2 }, { id: 'cf', l: 'Kalp yetmezliği', t: 'c', p: 2 }],
    calc(v) {
      const u = v.urea.mmol, pu = u >= 25 ? 6 : u >= 10 ? 4 : u >= 8 ? 3 : u >= 6.5 ? 2 : 0;
      const ph = v.sex === 'f' ? (v.hb < 10 ? 6 : v.hb < 12 ? 1 : 0) : (v.hb < 10 ? 6 : v.hb < 12 ? 3 : v.hb < 13 ? 1 : 0);
      const ps = v.sbp < 90 ? 3 : v.sbp < 100 ? 2 : v.sbp < 110 ? 1 : 0;
      const s = pu + ph + ps + khSum(v, ['hr', 'mel', 'syn', 'liv', 'cf']);
      return { v: s, u: '/ 23', band: s <= 1 ? 'ok' : s >= 7 ? 'danger' : 'warn', txt: s <= 1 ? '0–1: düşük risk; ayaktan izlem düşünülebilir (ESGE 2021).' : '≥ 2: hastanede değerlendirme ve endoskopi; skor arttıkça girişim gereksinimi artar.',
        rows: [['Üre puanı', pu + ' (' + khF(u, 1) + ' mmol/L)'], ['Hemoglobin puanı', ph], ['Sistolik puanı', ps]] };
    }, formula: 'Üre (mmol/L) + Hb + sistolik + diğer ölçütler', ref: 'Blatchford O et al., Lancet 2000; ESGE 2021.' },
  { key: 'aims65', name: 'AIMS65', cat: 'Gastroenteroloji', kw: 'aims65 ust gis kanama mortalite', desc: 'Üst GİS kanamada hastane içi mortalite.',
    f: [{ id: 'a', l: 'Albümin < 3,0 g/dL', t: 'c', p: 1 }, { id: 'i', l: 'INR > 1,5', t: 'c', p: 1 }, { id: 'm', l: 'Bilinç değişikliği', t: 'c', p: 1 }, { id: 's', l: 'Sistolik ≤ 90', t: 'c', p: 1 }, { id: 'age', l: 'Yaş ≥ 65', t: 'c', p: 1 }],
    calc(v) { const s = khSum(v, ['a', 'i', 'm', 's', 'age']), m = ['0,3', '1,2', '5,3', '10,3', '16,5', '24,5'][s]; return { v: s, u: '/ 5', band: s >= 2 ? 'danger' : s === 1 ? 'warn' : 'ok', txt: 'Hastane içi mortalite ~%' + m + '.' }; },
    formula: '5 ölçüt × 1 puan', ref: 'Saltzman JR et al., Gastrointest Endosc 2011.' },
  { key: 'fib4', name: 'FIB-4', cat: 'Karaciğer', kw: 'fib4 fibrozis karaciger yaglanma', desc: 'Karaciğer fibrozisi için invaziv olmayan skor.',
    f: [{ id: 'age', l: 'Yaş', t: 'n', u: 'yıl', min: 18, max: 120 }, { id: 'ast', l: 'AST', t: 'n', u: 'U/L', min: 1, max: 10000 }, { id: 'alt', l: 'ALT', t: 'n', u: 'U/L', min: 1, max: 10000 }, { id: 'plt', l: 'Trombosit', t: 'n', u: '×10³/µL', min: 1, max: 2000 }],
    calc(v) {
      const x = v.age * v.ast / (v.plt * Math.sqrt(v.alt)), lo = v.age >= 65 ? 2.0 : 1.3;
      return { v: khF(x, 2), u: '', ...khBand(khR(x, 2), [[lo, 'ok', '< ' + khF(lo, 2) + ': ileri fibrozis olasılığı düşük.'], [2.67, 'warn', 'Ara bölge: elastografi ile değerlendirin.'], [null, 'danger', '> 2,67: ileri fibrozis olasılığı yüksek; hepatoloji.']]) };
    }, formula: 'FIB-4 = yaş × AST / (trombosit × √ALT)', ref: 'Sterling RK et al., Hepatology 2006; McPherson 2017 (≥ 65 yaş eşiği).' },
  { key: 'apri', name: 'APRI', cat: 'Karaciğer', kw: 'apri ast trombosit orani fibrozis', desc: 'AST / trombosit oranı indeksi.',
    f: [{ id: 'ast', l: 'AST', t: 'n', u: 'U/L', min: 1, max: 10000 }, { id: 'uln', l: 'AST üst sınırı', t: 'n', u: 'U/L', min: 10, max: 100, def: '40' }, { id: 'plt', l: 'Trombosit', t: 'n', u: '×10³/µL', min: 1, max: 2000 }],
    calc(v) {
      const x = (v.ast / v.uln) * 100 / v.plt;
      return { v: khF(x, 2), u: '', ...khBand(khR(x, 2), [[0.5, 'ok', '< 0,5: anlamlı fibrozis olasılığı düşük.'], [1.5000001, 'warn', '0,5–1,5: ara bölge; elastografi ile değerlendirin.'], [2, 'danger', '> 1,5: anlamlı fibrozis olasılığı yüksek.'], [null, 'danger', '≥ 2,0: siroz olasılığı yüksek (WHO).']]) };
    }, formula: 'APRI = (AST / üst sınır) × 100 / trombosit', ref: 'Wai CT et al., Hepatology 2003; WHO 2015.' },

  /* ===== Hematoloji ===== */
  { key: 'anc', name: 'Mutlak nötrofil sayısı (ANC)', cat: 'Hematoloji', kw: 'anc notropeni notrofil', desc: 'Nötropeni derecesi.',
    f: [{ id: 'wbc', l: 'Lökosit', t: 'n', u: '×10³/µL', min: 0, max: 300, zero: true }, { id: 'neu', l: 'Nötrofil (segmentli)', t: 'n', u: '%', min: 0, max: 100, zero: true }, { id: 'band', l: 'Çomak', t: 'n', u: '%', min: 0, max: 100, opt: true, zero: true }],
    calc(v) {
      if ((v.neu + (v.band || 0)) > 100) throw new Error('Yüzdelerin toplamı 100’ü geçemez.');
      const a = v.wbc * 1000 * (v.neu + (v.band || 0)) / 100;
      return { v: khF(a, 0), u: '/µL', ...khBand(khR(a, 0), [[100, 'danger', '< 100: derin nötropeni.'], [500, 'danger', '< 500: ağır nötropeni; ateşte febril nötropeni protokolü.'], [1000, 'warn', '500–999: orta nötropeni.'], [1500, 'warn', '1000–1499: hafif nötropeni.'], [null, 'ok', '≥ 1500: olağan.']]) };
    }, formula: 'ANC = lökosit × (nötrofil % + çomak %) / 100', ref: 'Standart tanım; IDSA febril nötropeni 2010.' },
  { key: 'corrected_retic', name: 'Düzeltilmiş retikülosit ve RPI', cat: 'Hematoloji', kw: 'retikulosit indeksi rpi', desc: 'Aneminin kemik iliği yanıtını değerlendirir.',
    f: [{ id: 'ret', l: 'Retikülosit', t: 'n', u: '%', min: 0, max: 50, zero: true }, { id: 'hct', l: 'Hematokrit', t: 'n', u: '%', min: 5, max: 70 }, { id: 'nhct', l: 'Olağan hematokrit', t: 'n', u: '%', min: 30, max: 55, def: '45' }],
    calc(v) {
      const cr = v.ret * v.hct / v.nhct, mf = v.hct >= 40 ? 1 : v.hct >= 30 ? 1.5 : v.hct >= 20 ? 2 : 2.5, rpi = cr / mf;
      return { v: khF(rpi, 2), u: 'RPI', ...khBand(khR(rpi, 2), [[2, 'warn', '< 2: yetersiz kemik iliği yanıtı (hipoproliferatif).'], [null, 'ok', '≥ 2: uygun yanıt (kan kaybı / hemoliz).']]),
        rows: [['Düzeltilmiş retikülosit', khF(cr, 2) + ' %'], ['Olgunlaşma katsayısı', khF(mf, 1)]] };
    }, formula: 'Düzeltilmiş = ret % × Hct / 45 · RPI = düzeltilmiş / olgunlaşma katsayısı (1; 1,5; 2; 2,5)', ref: 'Hillman RS, Finch CA, Red Cell Manual.' },
  { key: 'isth_dic', name: 'ISTH aşikâr DİK', cat: 'Hematoloji', kw: 'dik dic isth koagulopati', desc: 'Aşikâr dissemine intravasküler koagülasyon skoru.',
    f: [{ id: 'plt', l: 'Trombosit', t: 's', opts: [['0', '≥ 100 ×10³/µL'], ['1', '50–99'], ['2', '< 50']] },
      { id: 'dd', l: 'Fibrin belirteci (D-dimer)', t: 's', opts: [['0', 'Artış yok'], ['2', 'Orta artış'], ['3', 'Belirgin artış']] },
      { id: 'pt', l: 'PT uzaması', t: 's', opts: [['0', '< 3 sn'], ['1', '3–6 sn'], ['2', '> 6 sn']] }, { id: 'fib', l: 'Fibrinojen', t: 's', opts: [['0', '≥ 100 mg/dL'], ['1', '< 100 mg/dL']] }],
    calc(v) { const s = khSum(v, ['plt', 'dd', 'pt', 'fib']); return { v: s, u: '/ 8', band: s >= 5 ? 'danger' : 'warn', txt: s >= 5 ? '≥ 5: aşikâr DİK ile uyumlu; skoru günlük tekrarlayın.' : '< 5: aşikâr DİK düşündürmüyor; 1–2 günde tekrarlayın.', notes: ['Yalnız DİK ile ilişkili olabilecek altta yatan bir hastalık varsa kullanılır.'] }; },
    formula: '4 ölçüt toplamı', ref: 'Taylor FB et al., Thromb Haemost 2001 (ISTH).' },
  { key: 'pediatric_rbc', name: 'Çocukta eritrosit süspansiyonu hacmi', cat: 'Pediatri', kw: 'cocuk eritrosit transfuzyon hacim es', desc: 'Hedef hematokrit için gereken eritrosit süspansiyonu.',
    f: [{ id: 'wt', l: 'Kilo', t: 'n', u: 'kg', min: 0.4, max: 120 }, { id: 'ebv', l: 'Kan hacmi', t: 's', opts: [['85', 'Term yenidoğan (85 mL/kg)'], ['100', 'Prematüre (100 mL/kg)'], ['80', 'Süt çocuğu (80 mL/kg)'], ['75', 'Çocuk (75 mL/kg)'], ['70', 'Ergen / erişkin (70 mL/kg)']] },
      { id: 'hct', l: 'Mevcut Hct', t: 'n', u: '%', min: 5, max: 60 }, { id: 'tgt', l: 'Hedef Hct', t: 'n', u: '%', min: 10, max: 60 }, { id: 'phct', l: 'Ürün Hct', t: 'n', u: '%', min: 50, max: 85, def: '60' }],
    calc(v) {
      if (v.tgt <= v.hct) throw new Error('Hedef hematokrit mevcut değerden yüksek olmalı.');
      const ml = v.wt * +v.ebv * (v.tgt - v.hct) / v.phct, perKg = ml / v.wt;
      return { v: khF(ml, 0), u: 'mL', band: perKg > 20 ? 'warn' : 'info', txt: khF(perKg, 1) + ' mL/kg.' + (perKg > 20 ? ' 20 mL/kg’ı aşıyor: bölerek verin.' : ''), notes: ['Genellikle 10–15 mL/kg, 3–4 saatte verilir; hacim yüklenmesine dikkat.'] };
    }, formula: 'Hacim = kilo × kan hacmi (mL/kg) × (hedef − mevcut Hct) / ürün Hct', ref: 'Roseff SD et al., Transfusion 2002.' },

  /* ===== Endokrin ve metabolik ===== */
  { key: 'dka_check', name: 'DKA: anyon açığı ve potasyum güvenliği', cat: 'Endokrin', kw: 'dka diyabetik ketoasidoz insulin potasyum', desc: 'İnsülin başlamadan önce potasyum kontrolü ve anyon açığı.',
    f: [{ id: 'na', l: 'Na', t: 'n', u: 'mmol/L', min: 90, max: 200 }, { id: 'cl', l: 'Cl', t: 'n', u: 'mmol/L', min: 50, max: 160 }, { id: 'hco3', l: 'HCO₃', t: 'n', u: 'mmol/L', min: 1, max: 60 },
      { id: 'k', l: 'K', t: 'n', u: 'mmol/L', min: 1, max: 10 }, { id: 'glu', l: 'Glukoz', t: 'n', u: 'mg/dL', min: 20, max: 3000 }, { id: 'ph', l: 'pH (isteğe bağlı)', t: 'n', u: '', min: 6.5, max: 7.8, opt: true },
      { id: 'ket', l: 'Kan ketonu (isteğe bağlı)', t: 'n', u: 'mmol/L', min: 0, max: 15, opt: true, zero: true }],
    calc(v) {
      const ag = v.na - v.cl - v.hco3, cna = v.na + 1.6 * (v.glu - 100) / 100;
      const r = { rows: [['Anyon açığı', khF(ag, 1) + ' mmol/L' + (ag > 12 ? ' (yüksek)' : '')], ['Düzeltilmiş Na (Katz)', khF(cna, 1) + ' mmol/L']] };
      if (v.k < 3.5) Object.assign(r, { v: 'İnsülini ertele', u: '', band: 'danger', txt: 'K < 3,5 mmol/L: önce potasyum (10–20 mmol/saat), K ≥ 3,5 olunca insülin.' });
      else if (v.k <= 5) Object.assign(r, { v: 'İnsülin + K', u: '', band: 'warn', txt: 'K 3,5–5,0: insülinle birlikte her litre sıvıya 20–30 mmol K ekleyin; K 3,5–5,0 aralığında tutun.' });
      else Object.assign(r, { v: 'K ekleme', u: '', band: 'ok', txt: 'K > 5,0: potasyum eklemeyin; 2 saatte bir ölçün.' });
      const resolved = v.ph != null && v.ket != null ? v.ph >= 7.3 && v.ket < 0.6 : null;
      if (resolved != null) r.rows.push(['Düzelme (pH ≥ 7,3 ve keton < 0,6)', resolved ? 'Evet' : 'Hayır']);
      r.notes = ['2024 uzlaşı raporu insülin için K eşiğini 3,5 mmol/L olarak verir (2009 ADA kılavuzunda 3,3). Kurum protokolünüzü izleyin.'];
      return r;
    }, formula: 'AG = Na − Cl − HCO₃ · K eşikleri 3,5 / 5,0', ref: 'Umpierrez GE et al., Diabetes Care 2024 (ADA/EASD/JBDS/AACE/DTS uzlaşısı).' },
  { key: 'homa_ir', name: 'HOMA-IR', cat: 'Endokrin', kw: 'homa insulin direnci', desc: 'Açlık glukoz ve insülininden insülin direnci.',
    f: [{ id: 'glu', l: 'Açlık glukozu', t: 'n', u: 'mg/dL', min: 30, max: 600 }, { id: 'ins', l: 'Açlık insülini', t: 'n', u: 'µU/mL', min: 0.5, max: 500 }],
    calc(v) { const x = v.glu * v.ins / 405; return { v: khF(x, 2), u: '', ...khBand(khR(x, 2), [[2.5, 'ok', '< 2,5: insülin direnci olası değil (eşik topluma göre değişir).'], [null, 'warn', '≥ 2,5: insülin direnci ile uyumlu.']]) }; },
    formula: 'HOMA-IR = glukoz (mg/dL) × insülin / 405', ref: 'Matthews DR et al., Diabetologia 1985.' },
  { key: 'steroid_equiv', name: 'Kortikosteroid eşdeğer dozu', cat: 'Farmakoloji', kw: 'steroid esdeger prednizolon metilprednizolon deksametazon hidrokortizon', desc: 'Glukokortikoid etkiye göre eşdeğer dozlar.',
    f: [{ id: 'drug', l: 'Verilen ilaç', t: 's', opts: [['20', 'Hidrokortizon'], ['25', 'Kortizon'], ['5', 'Prednizon'], ['5p', 'Prednizolon'], ['4', 'Metilprednizolon'], ['4t', 'Triamsinolon'], ['6', 'Deflazakort'], ['0.75', 'Deksametazon'], ['0.6', 'Betametazon']] },
      { id: 'dose', l: 'Doz', t: 'n', u: 'mg', min: 0.01, max: 5000 }],
    calc(v) {
      const L = [['Hidrokortizon', 20, 'Mineralokortikoid etkisi belirgin'], ['Kortizon', 25, ''], ['Prednizon', 5, ''], ['Prednizolon', 5, ''], ['Metilprednizolon', 4, ''], ['Triamsinolon', 4, ''], ['Deflazakort', 6, ''], ['Deksametazon', 0.75, 'Mineralokortikoid etkisi yok'], ['Betametazon', 0.6, 'Mineralokortikoid etkisi yok']];
      const eq = parseFloat(v.drug), pred = v.dose / eq * 5;
      return { v: khF(pred, 2), u: 'mg prednizolon', band: 'info', txt: 'Glukokortikoid etkiye göre eşdeğer (mineralokortikoid etki farklıdır).',
        rows: L.map(([n, e, c]) => [n, khF(v.dose / eq * e, 2) + ' mg' + (c ? ' · ' + c : '')]),
        notes: ['Eşdeğerlik yaklaşıktır; etki süresi (hidrokortizon kısa, deksametazon uzun) ve uygulama yolu farklıdır. Fludrokortizon glukokortikoid eşdeğeri olarak kullanılmaz.'] };
    }, formula: 'Eşdeğer mg: hidrokortizon 20 · kortizon 25 · prednizon / prednizolon 5 · metilprednizolon / triamsinolon 4 · deflazakort 6 · deksametazon 0,75 · betametazon 0,6', ref: 'Liu D et al., Allergy Asthma Clin Immunol 2013; ürün bilgileri.' },

  /* ===== Toksikoloji ===== */
  { key: 'acetaminophen_nac', name: 'Parasetamol: nomogram ve NAC dozu', cat: 'Toksikoloji', kw: 'parasetamol asetaminofen nac asetilsistein rumack', desc: 'Tek akut alımda 150 tedavi çizgisi ve IV N-asetilsistein dozları.',
    f: [{ id: 'wt', l: 'Kilo', t: 'n', u: 'kg', min: 2, max: 300 }, { id: 'reg', l: 'Rejim', t: 's', opts: [['21', '21 saatlik (3 torba)'], ['snap', 'SNAP 12 saatlik (2 torba)']] },
      { id: 'cap', l: 'Kilo sınırı', t: 's', opts: [['100', '100 kg (ürün bilgisi)'], ['110', '110 kg (UK / Avustralya)']] },
      { id: 'h', l: 'Alımdan sonra geçen süre (isteğe bağlı)', t: 'n', u: 'saat', min: 4, max: 24, opt: true }, { id: 'lvl', l: 'Parasetamol düzeyi (isteğe bağlı)', t: 'n', u: 'mg/L (= µg/mL)', min: 0, max: 2000, opt: true, zero: true }],
    calc(v) {
      const w = Math.min(v.wt, +v.cap), r = { band: 'info', rows: [] };
      if (v.reg === '21') {
        r.v = khF(w * 300, 0); r.u = 'mg NAC toplam'; r.txt = 'Hesaplanan kilo ' + khF(w, 1) + ' kg.';
        r.rows.push(['1. torba · 150 mg/kg · 1 saat', khF(w * 150, 0) + ' mg (200 mL %5 dekstroz)'], ['2. torba · 50 mg/kg · 4 saat', khF(w * 50, 0) + ' mg (500 mL)'], ['3. torba · 100 mg/kg · 16 saat', khF(w * 100, 0) + ' mg (1000 mL)']);
      } else {
        r.v = khF(w * 300, 0); r.u = 'mg NAC toplam'; r.txt = 'Hesaplanan kilo ' + khF(w, 1) + ' kg.';
        r.rows.push(['1. torba · 100 mg/kg · 2 saat', khF(w * 100, 0) + ' mg (200 mL)'], ['2. torba · 200 mg/kg · 10 saat', khF(w * 200, 0) + ' mg (1000 mL)']);
      }
      if (v.h != null && v.lvl != null) {
        const line = 150 * Math.pow(2, -(v.h - 4) / 4), line100 = line * 100 / 150;
        r.rows.unshift(['150 çizgisi (' + khF(v.h, 1) + '. saat)', khF(line, 0) + ' mg/L'], ['100 çizgisi (UK)', khF(line100, 0) + ' mg/L']);
        if (v.lvl >= line) Object.assign(r, { band: 'danger', txt: 'Düzey 150 tedavi çizgisinin üstünde: NAC başlayın. ' + r.txt });
        else if (v.lvl >= line100) Object.assign(r, { band: 'warn', txt: 'Düzey 100 ile 150 çizgileri arasında: UK eşiğine göre tedavi gerekir. ' + r.txt });
        else Object.assign(r, { band: 'ok', txt: 'Düzey tedavi çizgilerinin altında (tek akut alım, zamanı kesinse). ' + r.txt });
      }
      r.notes = ['Nomogram yalnız zamanı bilinen tek akut alımda, 4–24. saatler arasında geçerlidir; tekrarlı / zamanı belirsiz alımda, uzatılmış salımlı ürünlerde kullanılmaz. Ulusal Zehir Danışma Merkezi: 114.'];
      return r;
    }, formula: '150 çizgisi = 150 × 2^−((saat − 4) / 4) mg/L · NAC 150 + 50 + 100 mg/kg (21 saat) ya da 100 + 200 mg/kg (SNAP)', ref: 'Rumack & Matthew, Pediatrics 1975; Bateman DN et al., Lancet 2014 (SNAP).' },

  /* ===== Sıvı ve beslenme ===== */
  { key: 'ivflow', name: 'İnfüzyon hızı (mL/saat, damla/dk)', cat: 'Sıvı', kw: 'damla hiz serum infuzyon', desc: 'Hacim ve süreden hız.',
    f: [{ id: 'vol', l: 'Hacim', t: 'n', u: 'mL', min: 1, max: 10000 }, { id: 'h', l: 'Süre', t: 'n', u: 'saat', min: 0.05, max: 72 }, { id: 'df', l: 'Set', t: 's', opts: [['20', 'Standart set (20 damla/mL)'], ['15', '15 damla/mL'], ['10', '10 damla/mL'], ['60', 'Mikro set (60 damla/mL)']] }],
    calc(v) { const mlh = v.vol / v.h; return { v: khF(mlh, 1), u: 'mL/saat', band: 'info', txt: khF(mlh * +v.df / 60, 0) + ' damla/dk (' + v.df + ' damla/mL set).', rows: [['mL/dk', khF(mlh / 60, 2)]] }; },
    formula: 'mL/saat = hacim / süre · damla/dk = mL/saat × set / 60', ref: 'Standart formül.' },
  { key: 'holliday_segar', name: 'İdame sıvı · Holliday-Segar (4-2-1)', cat: 'Pediatri', kw: 'holliday segar 4 2 1 idame sivi cocuk', desc: 'Kiloya göre günlük ve saatlik idame sıvı.',
    f: [{ id: 'wt', l: 'Kilo', t: 'n', u: 'kg', min: 0.5, max: 200 }],
    calc(v) {
      const w = v.wt, d = w <= 10 ? 100 * w : w <= 20 ? 1000 + 50 * (w - 10) : 1500 + 20 * (w - 20), h = w <= 10 ? 4 * w : w <= 20 ? 40 + 2 * (w - 10) : 60 + (w - 20);
      return { v: khF(h, 0), u: 'mL/saat', band: 'info', txt: khF(d, 0) + ' mL/gün.', notes: ['AAP 2018: 28 gün–18 yaş hastanede yatan çocukta idame sıvı izotonik (dengeli) olmalıdır. Erişkinde 4-2-1 kural üst sınırı (~100–120 mL/saat) aşmamalı.', ...(w < 3 ? ['Yenidoğanda bu formül geçerli değildir.'] : [])] };
    }, formula: 'İlk 10 kg 100, sonraki 10 kg 50, üstü 20 mL/kg/gün · saatlik 4-2-1', ref: 'Holliday & Segar, Pediatrics 1957; Feld LG et al., Pediatrics 2018.' },
  { key: 'maintenance_adult', name: 'Erişkin idame sıvı (NICE)', cat: 'Sıvı', kw: 'eriskin idame sivi nice 25 30 ml/kg', desc: 'Erişkinde günlük idame su, elektrolit ve glukoz.',
    f: [{ id: 'wt', l: 'Kilo', t: 'n', u: 'kg', min: 30, max: 300 }, { id: 'mlkg', l: 'Su', t: 's', opts: [['25', '25 mL/kg/gün'], ['30', '30 mL/kg/gün'], ['20', '20 mL/kg/gün (yaşlı, kalp / böbrek yetmezliği)']] }],
    calc(v) {
      const w = Math.min(v.wt, 120), ml = w * +v.mlkg;
      return { v: khF(ml / 24, 0), u: 'mL/saat', band: 'info', txt: khF(ml, 0) + ' mL/gün su.', rows: [['Na, K, Cl', khF(w, 0) + ' mmol/gün (≈ 1 mmol/kg)'], ['Glukoz', '50–100 g/gün']],
        notes: ['Obezde ideal kiloya göre hesaplayın (burada en fazla 120 kg alındı). Süregiden kayıplar ayrıca eklenir.'] };
    }, formula: 'Su 25–30 mL/kg/gün · Na, K, Cl 1 mmol/kg/gün · glukoz 50–100 g/gün', ref: 'NICE CG174 (2013, güncelleme 2017).' },
  { key: 'parkland', name: 'Yanıkta sıvı · Parkland', cat: 'Sıvı', kw: 'parkland yanik sivi resusitasyon', desc: 'İkinci-üçüncü derece yanıkta ilk 24 saat sıvısı.',
    f: [{ id: 'wt', l: 'Kilo', t: 'n', u: 'kg', min: 2, max: 300 }, { id: 'tbsa', l: 'Yanık yüzey alanı (2. ve 3. derece)', t: 'n', u: '%', min: 1, max: 100 },
      { id: 'k', l: 'Katsayı', t: 's', opts: [['4', '4 mL/kg/% (Parkland)'], ['2', '2 mL/kg/% (ABA erişkin başlangıç)'], ['3', '3 mL/kg/% (ABA çocuk)']] },
      { id: 'el', l: 'Yanıktan bu yana geçen süre', t: 'n', u: 'saat', min: 0, max: 8, def: '0', zero: true }],
    calc(v) {
      const tot = +v.k * v.wt * v.tbsa, first = tot / 2, left8 = 8 - v.el;
      const r = { v: khF(tot, 0), u: 'mL / 24 saat', band: 'info', txt: 'Laktatlı Ringer; ilk yarısı yanık anından itibaren 8 saatte.',
        rows: [['İlk 8 saat', khF(first, 0) + ' mL'], ['Kalan 8 saatte hız', left8 > 0 ? khF(first / left8, 0) + ' mL/saat' : '—'], ['Sonraki 16 saat', khF(first, 0) + ' mL (' + khF(first / 16, 0) + ' mL/saat)']],
        notes: ['Hızı idrar çıkışına göre ayarlayın: erişkin 0,5 mL/kg/saat (30–50 mL/saat), çocuk 1 mL/kg/saat. Çocukta (< 30 kg) idame sıvı ayrıca eklenir.'] };
      if (v.tbsa < 20 && v.wt >= 30) r.notes.unshift('Erişkinde %20’nin altındaki yanıkta formül sıvı resüsitasyonu genellikle gerekmez.');
      return r;
    }, formula: 'Toplam = katsayı × kilo × %TBSA · yarısı ilk 8 saatte', ref: 'Baxter & Shires 1968; ABA Advanced Burn Life Support 2018.' },
  { key: 'bmi', name: 'Beden kitle indeksi (BKİ)', cat: 'Beslenme', kw: 'bki bmi vucut kitle obezite', desc: 'Kilo / boy².',
    f: [{ id: 'wt', l: 'Kilo', t: 'n', u: 'kg', min: 2, max: 400 }, { id: 'cm', l: 'Boy', t: 'n', u: 'cm', min: 40, max: 250 }],
    calc(v) {
      const b = v.wt / Math.pow(v.cm / 100, 2);
      return { v: khF(b, 1), u: 'kg/m²', ...khBand(khR(b, 1), [[18.5, 'warn', 'Zayıf.'], [25, 'ok', 'Olağan.'], [30, 'warn', 'Fazla kilolu.'], [35, 'danger', 'Obez sınıf I.'], [40, 'danger', 'Obez sınıf II.'], [null, 'danger', 'Obez sınıf III.']]), notes: ['Çocukta yaşa göre persentil kullanılır.'] };
    }, formula: 'BKİ = kilo / boy (m)²', ref: 'WHO.' },
  { key: 'bsa', name: 'Vücut yüzey alanı', cat: 'Beslenme', kw: 'vya bsa mosteller dubois yuzey alani', desc: 'Mosteller ve DuBois formülleri.',
    f: [{ id: 'wt', l: 'Kilo', t: 'n', u: 'kg', min: 0.4, max: 400 }, { id: 'cm', l: 'Boy', t: 'n', u: 'cm', min: 30, max: 250 }],
    calc(v) { const m = Math.sqrt(v.cm * v.wt / 3600), d = 0.007184 * Math.pow(v.wt, 0.425) * Math.pow(v.cm, 0.725); return { v: khF(m, 2), u: 'm² (Mosteller)', band: 'info', txt: 'DuBois: ' + khF(d, 2) + ' m².' }; },
    formula: 'Mosteller √(boy × kilo / 3600) · DuBois 0,007184 × kilo^0,425 × boy^0,725', ref: 'Mosteller RD, NEJM 1987; DuBois 1916.' },
  { key: 'ibw', name: 'İdeal ve düzeltilmiş vücut ağırlığı', cat: 'Beslenme', kw: 'ideal kilo devine duzeltilmis kilo ibw abw', desc: 'İlaç dozu ve beslenme için ideal / düzeltilmiş kilo.',
    f: [{ id: 'sex', l: 'Cinsiyet', t: 's', opts: SEX }, { id: 'cm', l: 'Boy', t: 'n', u: 'cm', min: 120, max: 230 }, { id: 'wt', l: 'Gerçek kilo (isteğe bağlı)', t: 'n', u: 'kg', min: 25, max: 400, opt: true }],
    calc(v) {
      const ibw = khPbw(v.sex, v.cm), r = { v: khF(ibw, 1), u: 'kg (ideal)', band: 'info', txt: 'Devine formülü.' };
      if (v.wt != null) {
        r.rows = [['Düzeltilmiş kilo', khF(ibw + 0.4 * (v.wt - ibw), 1) + ' kg'], ['Gerçek / ideal', '%' + khF(v.wt / ibw * 100, 0)]];
        if (v.wt > 1.3 * ibw) r.txt = 'Gerçek kilo idealin %130’undan fazla: düzeltilmiş kilo kullanımı düşünülebilir.';
      }
      return r;
    }, formula: 'Erkek 50 + 0,91 × (boy − 152,4) · kadın 45,5 + 0,91 × (boy − 152,4) · düzeltilmiş = ideal + 0,4 × (gerçek − ideal)', ref: 'Devine BJ, Drug Intell Clin Pharm 1974.' },
  { key: 'mifflin', name: 'Enerji gereksinimi · Mifflin-St Jeor', cat: 'Beslenme', kw: 'mifflin bazal metabolizma kalori enerji', desc: 'Dinlenme enerji harcaması ve aktiviteyle günlük gereksinim.',
    f: [{ id: 'sex', l: 'Cinsiyet', t: 's', opts: SEX }, { id: 'wt', l: 'Kilo', t: 'n', u: 'kg', min: 25, max: 400 }, { id: 'cm', l: 'Boy', t: 'n', u: 'cm', min: 120, max: 230 }, { id: 'age', l: 'Yaş', t: 'n', u: 'yıl', min: 18, max: 120 },
      { id: 'af', l: 'Etkinlik / stres katsayısı', t: 's', opts: [['1.2', '1,2 · Yatağa bağlı / hareketsiz'], ['1.375', '1,375 · Hafif aktif'], ['1.55', '1,55 · Orta aktif'], ['1.725', '1,725 · Çok aktif']] }],
    calc(v) {
      const ree = 10 * v.wt + 6.25 * v.cm - 5 * v.age + (v.sex === 'f' ? -161 : 5);
      return { v: khF(ree, 0), u: 'kcal/gün (dinlenme)', band: 'info', txt: 'Etkinlikle: ' + khF(ree * +v.af, 0) + ' kcal/gün.', notes: ['Yoğun bakımda indirekt kalorimetri yoksa ESPEN 2023 20–25 kcal/kg/gün ile başlamayı önerir.'] };
    }, formula: 'Erkek 10 × kilo + 6,25 × boy − 5 × yaş + 5 · kadın … − 161', ref: 'Mifflin MD et al., Am J Clin Nutr 1990.' },
  { key: 'ldl', name: 'LDL kolesterol (Friedewald / Sampson)', cat: 'Biyokimya', kw: 'ldl friedewald sampson kolesterol', desc: 'Total, HDL ve trigliseritten LDL.',
    f: [{ id: 'tc', l: 'Total kolesterol', t: 'n', u: 'mg/dL', min: 30, max: 1000 }, { id: 'hdl', l: 'HDL', t: 'n', u: 'mg/dL', min: 5, max: 200 }, { id: 'tg', l: 'Trigliserit', t: 'n', u: 'mg/dL', min: 10, max: 5000 }],
    calc(v) {
      const nh = v.tc - v.hdl, fr = v.tc - v.hdl - v.tg / 5, sa = v.tc / 0.948 - v.hdl / 0.971 - (v.tg / 8.56 + v.tg * nh / 2140 - v.tg * v.tg / 16100) - 9.44;
      const r = { v: khF(sa, 0), u: 'mg/dL (Sampson)', band: 'info', txt: 'Hedef kişinin risk düzeyine göre değişir.', rows: [['Friedewald', v.tg >= 400 ? 'Geçersiz (TG ≥ 400)' : khF(fr, 0) + ' mg/dL'], ['HDL dışı kolesterol', khF(nh, 0) + ' mg/dL']] };
      if (v.tg > 800) r.notes = ['TG > 800 mg/dL: hesap güvenilmez, doğrudan LDL ölçün.'];
      return r;
    }, formula: 'Friedewald = TK − HDL − TG / 5 · Sampson (NIH 2020)', ref: 'Friedewald WT, Clin Chem 1972; Sampson M et al., JAMA Cardiol 2020.' },

  /* ===== Kadın doğum ===== */
  { key: 'edd', name: 'Tahmini doğum tarihi (Naegele)', cat: 'Kadın doğum', kw: 'tahmini dogum tarihi tdt son adet naegele', desc: 'Son adet tarihinden doğum tarihi ve bugünkü gebelik haftası.',
    f: [{ id: 'lmp', l: 'Son adet tarihinin ilk günü', t: 'd' }, { id: 'cyc', l: 'Döngü süresi', t: 'n', u: 'gün', min: 20, max: 45, def: '28' }, { id: 'on', l: 'Hangi gün için', t: 'd', def: 'today' }],
    calc(v) {
      const edd = khDay(v.lmp) + (280 + (v.cyc - 28)) * 864e5, ga = Math.round((khDay(v.on) - khDay(v.lmp)) / 864e5) - (v.cyc - 28);
      if (ga < 0) throw new Error('Son adet tarihi seçilen günden sonra olamaz.');
      const tri = ga < 14 * 7 ? '1. trimester' : ga < 28 * 7 ? '2. trimester' : '3. trimester';
      return { v: khDateTxt(edd), u: '', band: ga > 42 * 7 ? 'danger' : ga >= 41 * 7 ? 'warn' : 'info', txt: 'Gebelik haftası: ' + khGa(ga) + ' (' + tri + ').' + (ga >= 41 * 7 ? ' 41 haftayı geçti.' : ''), copy: 'TDT ' + khDateTxt(edd) + ' · ' + khGa(ga) };
    }, formula: 'TDT = SAT + 280 gün (+ döngü − 28)', ref: 'Naegele; ACOG Committee Opinion 700 (2017): ilk trimester USG ile tarihleme.' },
  { key: 'gestational_age', name: 'Gebelik haftası (tahmini doğum tarihinden)', cat: 'Kadın doğum', kw: 'gebelik haftasi tdt usg', desc: 'Bilinen tahmini doğum tarihinden herhangi bir gündeki gebelik haftası.',
    f: [{ id: 'edd', l: 'Tahmini doğum tarihi', t: 'd' }, { id: 'on', l: 'Hangi gün için', t: 'd', def: 'today' }],
    calc(v) {
      const ga = 280 - Math.round((khDay(v.edd) - khDay(v.on)) / 864e5);
      if (ga < 0 || ga > 320) throw new Error('Tarihler gebelik süresiyle uyumlu değil.');
      return { v: khGa(ga), u: '', band: ga >= 41 * 7 ? 'warn' : 'info', txt: 'Son adet eşdeğeri: ' + khDateTxt(khDay(v.edd) - 280 * 864e5) + '.' };
    }, formula: 'GH = 280 − (TDT − gün)', ref: 'ACOG 2017.' },
  { key: 'bishop', name: 'Bishop skoru', cat: 'Kadın doğum', kw: 'bishop serviks indüksiyon', desc: 'Doğum indüksiyonunda serviks olgunluğu.',
    f: [{ id: 'dil', l: 'Açıklık', t: 's', opts: [['0', 'Kapalı'], ['1', '1–2 cm'], ['2', '3–4 cm'], ['3', '≥ 5 cm']] }, { id: 'eff', l: 'Silinme', t: 's', opts: [['0', '%0–30'], ['1', '%40–50'], ['2', '%60–70'], ['3', '≥ %80']] },
      { id: 'st', l: 'Baş seviyesi', t: 's', opts: [['0', '−3'], ['1', '−2'], ['2', '−1 / 0'], ['3', '+1 / +2']] }, { id: 'con', l: 'Kıvam', t: 's', opts: [['0', 'Sert'], ['1', 'Orta'], ['2', 'Yumuşak']] },
      { id: 'pos', l: 'Pozisyon', t: 's', opts: [['0', 'Arka'], ['1', 'Orta'], ['2', 'Ön']] }],
    calc(v) { const s = khSum(v, ['dil', 'eff', 'st', 'con', 'pos']); return { v: s, u: '/ 13', band: s >= 8 ? 'ok' : s <= 6 ? 'warn' : 'info', txt: s >= 8 ? '≥ 8: serviks olgun; indüksiyon başarısı spontan doğuma yakın.' : s <= 6 ? '≤ 6: olgun değil; serviks olgunlaştırma düşünülür.' : '7: ara.' }; },
    formula: '5 ölçüt toplamı', ref: 'Bishop EH, Obstet Gynecol 1964; ACOG Practice Bulletin 107.' },

  /* ===== Genel ===== */
  { key: 'charlson', name: 'Charlson komorbidite indeksi', cat: 'Genel', kw: 'charlson komorbidite', desc: 'Eşlik eden hastalıklara göre 10 yıllık sağkalım.',
    f: [{ id: 'age', l: 'Yaş', t: 's', opts: [['0', '< 50'], ['1', '50–59'], ['2', '60–69'], ['3', '70–79'], ['4', '≥ 80']] },
      ...[['mi', 'Miyokart enfarktüsü'], ['chf', 'Kalp yetmezliği'], ['pvd', 'Periferik damar hastalığı'], ['cva', 'İnme / GİA'], ['dem', 'Demans'], ['copd', 'Kronik akciğer hastalığı'],
        ['ctd', 'Bağ dokusu hastalığı'], ['pud', 'Peptik ülser']].map(([id, l]) => ({ id, l, t: 'c', p: 1 })),
      { id: 'liv', l: 'Karaciğer hastalığı', t: 's', opts: [['0', 'Yok'], ['1', 'Hafif'], ['3', 'Orta-ağır']] }, { id: 'dm', l: 'Diyabet', t: 's', opts: [['0', 'Yok ya da diyetle'], ['1', 'Komplikasyonsuz'], ['2', 'Organ hasarlı']] },
      { id: 'hemi', l: 'Hemipleji', t: 'c', p: 2 }, { id: 'ckd', l: 'Orta-ağır kronik böbrek hastalığı', t: 'c', p: 2 },
      { id: 'tum', l: 'Solid tümör', t: 's', opts: [['0', 'Yok'], ['2', 'Lokal'], ['6', 'Metastatik']] }, { id: 'leuk', l: 'Lösemi', t: 'c', p: 2 }, { id: 'lym', l: 'Lenfoma', t: 'c', p: 2 }, { id: 'aids', l: 'AIDS', t: 'c', p: 6 }],
    calc(v) {
      const s = khSum(v, ['age', 'mi', 'chf', 'pvd', 'cva', 'dem', 'copd', 'ctd', 'pud', 'liv', 'dm', 'hemi', 'ckd', 'tum', 'leuk', 'lym', 'aids']), surv = Math.pow(0.983, Math.exp(s * 0.9)) * 100;
      return { v: s, u: 'puan', band: s >= 5 ? 'danger' : s >= 3 ? 'warn' : 'ok', txt: 'Tahmini 10 yıllık sağkalım %' + khF(surv, 0) + '.' };
    }, formula: 'Hastalık ağırlıkları + yaş · 10 yıllık sağkalım = 0,983^(e^(0,9 × puan))', ref: 'Charlson ME et al., J Chronic Dis 1987.' },
  { key: 'cage', name: 'CAGE', cat: 'Genel', kw: 'cage alkol', desc: 'Alkol kullanım bozukluğu taraması.',
    f: [{ id: 'c', l: 'İçmeyi azaltmanız gerektiğini hiç düşündünüz mü?', t: 'c', p: 1 }, { id: 'a', l: 'İçmeniz eleştirildiğinde rahatsız oldunuz mu?', t: 'c', p: 1 },
      { id: 'g', l: 'İçtiğiniz için suçluluk duydunuz mu?', t: 'c', p: 1 }, { id: 'e', l: 'Sabah ilk iş içtiğiniz oldu mu?', t: 'c', p: 1 }],
    calc(v) { const s = khSum(v, ['c', 'a', 'g', 'e']); return { v: s, u: '/ 4', band: s >= 2 ? 'warn' : 'ok', txt: s >= 2 ? '≥ 2: klinik olarak anlamlı; ayrıntılı değerlendirme (AUDIT).' : '< 2: tarama negatif.' }; },
    formula: '4 soru × 1 puan', ref: 'Ewing JA, JAMA 1984.' },
  { key: 'fagerstrom', name: 'Fagerström nikotin bağımlılığı', cat: 'Genel', kw: 'fagerstrom sigara nikotin', desc: 'Sigara bağımlılığının derecesi.',
    f: [{ id: 'a', l: 'Uyandıktan ne kadar sonra ilk sigara?', t: 's', opts: [['3', '≤ 5 dk'], ['2', '6–30 dk'], ['1', '31–60 dk'], ['0', '> 60 dk']] },
      { id: 'b', l: 'Yasak yerlerde içmemek zor mu?', t: 's', opts: YN }, { id: 'c', l: 'Vazgeçmesi en zor olan sigara', t: 's', opts: [['1', 'Sabah ilk sigara'], ['0', 'Diğerleri']] },
      { id: 'd', l: 'Günde kaç sigara?', t: 's', opts: [['0', '≤ 10'], ['1', '11–20'], ['2', '21–30'], ['3', '≥ 31']] }, { id: 'e', l: 'Sabah saatlerinde daha mı çok içiyor?', t: 's', opts: YN },
      { id: 'f', l: 'Hastayken yatakta olsa da içiyor mu?', t: 's', opts: YN }],
    calc(v) { const s = khSum(v, ['a', 'b', 'c', 'd', 'e', 'f']); return { v: s, u: '/ 10', ...khBand(s, [[3, 'ok', '0–2: çok düşük bağımlılık.'], [5, 'ok', '3–4: düşük.'], [6, 'warn', '5: orta.'], [8, 'danger', '6–7: yüksek.'], [null, 'danger', '8–10: çok yüksek.']]) }; },
    formula: '6 soru toplamı', ref: 'Heatherton TF et al., Br J Addict 1991.' },
  { key: 'sample_size', name: 'Örneklem büyüklüğü (oran)', cat: 'Genel', kw: 'orneklem buyuklugu istatistik cochran', desc: 'Bir oranı belirli hata payıyla tahmin etmek için gereken kişi sayısı.',
    f: [{ id: 'cl', l: 'Güven düzeyi', t: 's', opts: [['1.96', '%95'], ['1.645', '%90'], ['2.576', '%99']] }, { id: 'p', l: 'Beklenen oran', t: 'n', u: '%', min: 1, max: 99, def: '50' },
      { id: 'e', l: 'Hata payı', t: 'n', u: '± %', min: 0.5, max: 30, def: '5' }, { id: 'N', l: 'Evren büyüklüğü (isteğe bağlı)', t: 'n', u: 'kişi', min: 10, max: 1e9, opt: true }, { id: 'drop', l: 'Kayıp payı', t: 'n', u: '%', min: 0, max: 80, def: '0', zero: true }],
    calc(v) {
      const z = +v.cl, p = v.p / 100, e = v.e / 100, n0 = z * z * p * (1 - p) / (e * e), n = v.N != null ? n0 / (1 + (n0 - 1) / v.N) : n0, nf = Math.ceil(n / (1 - v.drop / 100));
      return { v: nf, u: 'kişi', band: 'info', txt: 'Kayıp payıyla birlikte gereken en az örneklem.', rows: [['Sonsuz evren', Math.ceil(n0)], ...(v.N != null ? [['Sonlu evren düzeltmesi', Math.ceil(n)]] : [])] };
    }, formula: 'n₀ = Z² × p × (1 − p) / e² · n = n₀ / (1 + (n₀ − 1) / N) · kayıp: n / (1 − kayıp)', ref: 'Cochran WG, Sampling Techniques, 1977.' },
];

/** eGFR evresi (KDIGO) */
function khGfrBand(g) {
  return khBand(g, [[15, 'danger', 'G5 (< 15): böbrek yetmezliği.'], [30, 'danger', 'G4 (15–29): ağır azalma.'], [45, 'warn', 'G3b (30–44): orta-ağır azalma.'], [60, 'warn', 'G3a (45–59): hafif-orta azalma.'], [90, 'ok', 'G2 (60–89): hafif azalma (böbrek hasarı belirteci yoksa KBH değil).'], [null, 'ok', 'G1 (≥ 90): olağan.']]);
}

const KH_BY = {};
KH_CALCS.forEach((c) => { KH_BY[c.key] = c; });
/** Hazır paketler: birlikte bakılan hesaplayıcılar */
const KH_PACKS = [
  ['Şok', ['map', 'shockindex', 'qsofa', 'sofa', 'news2']],
  ['Solunum / ventilatör', ['pfratio', 'pbw_tv', 'driving_pressure', 'static_compliance', 'rsbi', 'rox', 'aa_gradient']],
  ['Asit-baz / elektrolit', ['aniongap', 'delta_ratio', 'winters', 'corrected_na', 'serum_osm', 'osm_gap', 'sodium_deficit', 'hypertonic_na', 'free_water', 'dka_check']],
  ['Sedasyon', ['rass', 'ramsay', 'gcs']],
  ['Böbrek', ['ckdepi2021', 'crcl', 'kdigo_aki', 'urine_output', 'crrt_dose']],
  ['Travma', ['gcs', 'cchr', 'nexus_cspine', 'canadian_cspine', 'pecarn_head', 'parkland', 'shockindex']],
];
const KH_CATS = [...new Set(KH_CALCS.map((c) => c.cat))].sort((a, b) => a.localeCompare(b, 'tr'));

/* ---------------- Durum ve yerel tercihler ---------------- */
const KH = { q: '', filter: '', list: null, result: null, doz: null };
const khLs = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
const khLsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* */ } };
const khFavs = () => khLs('nm-kh-fav', []);
const khRecent = () => khLs('nm-kh-recent', []);
const khNorm = (s) => String(s || '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
/** Ana sayfa aramasından: en iyi eşleşen hesaplayıcı */
function khFind(q) {
  const n = khNorm(q).trim();
  if (n.length < 2) return null;
  return KH_CALCS.find((c) => khNorm(c.name).startsWith(n)) || KH_CALCS.find((c) => khNorm(c.name + ' ' + c.kw + ' ' + c.key).split(/[^a-z0-9]+/).some((w) => w && w.startsWith(n)) ) || null;
}
function khMatches() {
  const q = khNorm(KH.q).trim(), f = KH.filter;
  let L = KH_CALCS;
  if (f === 'fav') { const s = khFavs(); L = s.map((k) => KH_BY[k]).filter(Boolean); }
  else if (f === 'recent') { L = khRecent().map((k) => KH_BY[k]).filter(Boolean); }
  else if (f.startsWith('p:')) { const p = KH_PACKS.find((x) => x[0] === f.slice(2)); L = p ? p[1].map((k) => KH_BY[k]).filter(Boolean) : []; }
  else if (f.startsWith('c:')) L = L.filter((c) => c.cat === f.slice(2));
  if (q) L = L.filter((c) => q.split(/\s+/).every((w) => khNorm(c.name + ' ' + c.kw + ' ' + c.cat + ' ' + c.key).includes(w)));
  return L;
}

/* ---------------- Ekran ---------------- */
async function kxHesapMount(box, key) {
  if (key && KH_BY[key]) KH.sel = key; else if (key) KH.sel = null;
  setHTML(box, html`<div class="kx-grid kh-grid">
    <section class="card card-pad kx-calc" id="khMain"></section>
    <aside class="stack kx-side" id="khSide"></aside></div>`);
  khSideRender();
  khMainRender();
  khNotesLoad();
  khDozLoad();
}
/** İlaç doz hesapları: Doz Hesaplama'daki hazır ilaçlar burada da listelenir, tıklayınca o ilaçla Doz Hesaplama açılır */
async function khDozLoad() {
  if (!kxTools().some((t) => t.key === 'doz')) { KH.doz = null; return; }
  try { const L = await api('kx.list', { tool: 'doz' }); KH.doz = L.items.filter((x) => (x.data.dose_format && x.data.mix_amount != null) || (x.data.pro && x.data.pro.doses && x.data.pro.doses.length)); } catch (e) { KH.doz = null; }
  khSideRender();
}
ACT['kh-doz'] = (el) => { KX.pick = +el.dataset.id; KX.q = ''; KX.sel = null; KX.prep = null; location.hash = '#/klinik/doz'; };
function khSideRender() {
  const el = $('#khSide');
  if (!el) return;
  const L = khMatches(), favs = khFavs(), f = KH.filter;
  const chip = (v, l) => html`<button type="button" class="kx-chip ${f === v ? 'on' : ''}" data-act="kh-filter" data-f="${v}">${l}</button>`;
  const appr = KH.list && KH.list.sa ? KH.list.approvals : [];
  setHTML(el, html`${appr.length ? html`<div class="card"><div class="card-head"><h3 class="row" style="gap:6px">${icon('checkCircle', 'sm')}<span>Onay bekleyen notlar</span><span class="badge warn">${appr.length}</span></h3></div>
      <div class="list">${appr.map((p) => kxApprovalRow(p, 'kh-decide'))}</div></div>` : ''}
    <div class="card"><div class="card-head"><h3>${icon('calc', 'sm')} Hesaplayıcılar <span class="tiny faint">${KH_CALCS.length}</span></h3></div>
    <div class="card-pad stack" style="padding-top:0;gap:10px"><div class="kx-search">${icon('search', 'sm')}<input class="input" type="search" data-input="kh-q" value="${KH.q}" placeholder="Ara: SOFA, eGFR, sodyum…" aria-label="Hesaplayıcılarda ara" autocomplete="off"></div>
      <div class="kx-chips">${chip('', 'Tümü')}${chip('fav', '★ Favoriler')}${chip('recent', 'Son kullanılan')}
        <select class="select sm kh-catsel" data-change="kh-cat" aria-label="Paket ya da kategori"><option value="">Paket / kategori…</option>
          <optgroup label="Paketler">${KH_PACKS.map(([n]) => html`<option value="p:${n}" ${f === 'p:' + n ? 'selected' : ''}>${n}</option>`)}</optgroup>
          <optgroup label="Kategoriler">${KH_CATS.map((c) => html`<option value="c:${c}" ${f === 'c:' + c ? 'selected' : ''}>${c}</option>`)}</optgroup></select></div></div>
    <div class="list kx-lib kh-list" role="list">${L.length ? L.map((c) => html`<div class="list-row kx-row ${KH.sel === c.key ? 'on' : ''}" role="listitem">
        <button type="button" class="kh-pick grow" data-act="kh-pick" data-k="${c.key}"><span class="lr-t ellipsis">${c.name}</span><span class="lr-s ellipsis">${c.cat}${khNoteCount(c.key) ? html` · <span class="tone-txt-sky">${khNoteCount(c.key)} kurum notu</span>` : ''}</span></button>
        <button type="button" class="icon-btn sm kh-star ${favs.includes(c.key) ? 'on' : ''}" data-act="kh-fav" data-k="${c.key}" aria-label="${favs.includes(c.key) ? 'Favorilerden çıkar' : 'Favorilere ekle'}" aria-pressed="${favs.includes(c.key) ? 'true' : 'false'}">${favs.includes(c.key) ? '★' : '☆'}</button></div>`)
      : html`<div class="list-row small muted">${f === 'fav' ? 'Henüz favori yok: yıldıza basarak ekleyin.' : f === 'recent' ? 'Henüz kullanılan yok.' : 'Eşleşen hesaplayıcı yok.'}</div>`}</div></div>
    ${khDozHtml()}`);
}
function khDozHtml() {
  if (!KH.doz || !KH.doz.length || KH.filter === 'fav' || KH.filter === 'recent') return '';
  const q = khNorm(KH.q).trim();
  const L = KH.doz.filter((x) => !q || q.split(/\s+/).every((w) => khNorm(x.title + ' ' + (x.data.group || '') + ' ilaç doz infüzyon pompa tek doz bolus').includes(w)));
  if (!L.length) return '';
  return html`<div class="card"><div class="card-head"><h3>${icon('flask', 'sm')} İlaç doz hesapları <span class="tiny faint">${L.length}</span></h3></div>
    <p class="tiny faint" style="margin:-4px 16px 8px">Pompa hızı, tek doz ve günlük doz; Doz Hesaplama'da açılır.</p>
    <div class="list kx-lib kh-list" role="list">${L.map((x) => html`<div class="list-row kx-row" role="listitem"><button type="button" class="kh-pick grow" data-act="kh-doz" data-id="${x.id}"><span class="lr-t ellipsis">${x.title}</span><span class="lr-s ellipsis">${[x.data.group, x.data.dose_format && x.data.mix_amount != null ? kxFmtLabel(x.data.dose_format) : '', x.data.pro && x.data.pro.doses && x.data.pro.doses.length ? 'tek doz' : ''].filter(Boolean).join(' · ')}</span></button>${kxSrcBadge(x)}</div>`)}</div></div>`;
}
const khNoteCount = (k) => (KH.list ? KH.list.items.filter((x) => x.data && x.data.calc === k).length : 0);
CHANGE['kh-q'] = (el) => { KH.q = el.value; const pos = el.selectionStart; khSideRender(); const n = $('[data-input=kh-q]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* */ } } };
CHANGE['kh-cat'] = (el) => { KH.filter = el.value; khSideRender(); };
ACT['kh-filter'] = (el) => { KH.filter = el.dataset.f; khSideRender(); };
ACT['kh-fav'] = (el) => { const k = el.dataset.k, s = khFavs(), i = s.indexOf(k); if (i >= 0) s.splice(i, 1); else s.unshift(k); khLsSet('nm-kh-fav', s.slice(0, 40)); khSideRender(); if (KH.sel === k) khMainRender(true); };
ACT['kh-pick'] = (el) => {
  KH.sel = el.dataset.k;
  try { history.replaceState(null, '', '#/klinik/hesap/' + KH.sel); } catch (e) { /* */ }
  khMainRender(); khSideRender();
  if (window.innerWidth <= 900) { const m = $('#khMain'); if (m) m.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
};

function khField(f) {
  const id = 'kh_' + f.id, req = !f.opt && f.t !== 'c' && f.t !== 's';
  const def = f.def === 'today' ? khToday() : f.def || '';
  const lab = html`<span class="small">${f.l}${f.u ? html` <span class="faint">(${f.u})</span>` : ''}${req ? '' : f.t === 'n' ? html` <span class="faint">· isteğe bağlı</span>` : ''}</span>`;
  if (f.t === 'c') return html`<label class="kh-chk"><input type="checkbox" name="${f.id}"><span>${f.l}${f.hint ? html` <span class="tiny faint">${f.hint}</span>` : ''}</span>${f.p != null ? html`<em class="tiny">${f.p > 0 ? '+' : ''}${String(f.p).replace('.', ',')}</em>` : ''}</label>`;
  if (f.t === 's') return html`<label class="field kx-f" for="${id}">${lab}<select class="select" id="${id}" name="${f.id}">${f.opts.map(([k, l]) => html`<option value="${k}" ${String(def) === k ? 'selected' : ''}>${l}</option>`)}</select>${f.hint ? html`<span class="tiny faint">${f.hint}</span>` : ''}</label>`;
  if (f.t === 'd') return html`<label class="field kx-f" for="${id}">${lab}<input class="input" type="date" id="${id}" name="${f.id}" value="${def}"></label>`;
  if (f.t === 'u') return html`<div class="field kx-f"><label class="small" for="${id}">${f.l}</label><div class="kh-uin"><input class="input" id="${id}" name="${f.id}" inputmode="decimal" autocomplete="off">
      <select class="select" name="${f.id}_u" aria-label="Üre birimi"><option value="ure">Üre mg/dL</option><option value="bun">BUN mg/dL</option><option value="mmol">Üre mmol/L</option></select></div>
      <span class="tiny faint">Türkiye’de raporlanan “üre” BUN’un yaklaşık 2,14 katıdır</span></div>`;
  return html`<label class="field kx-f" for="${id}">${lab}<input class="input" id="${id}" name="${f.id}" inputmode="decimal" autocomplete="off" value="${String(def).replace('.', ',')}">${f.hint ? html`<span class="tiny faint">${f.hint}</span>` : ''}</label>`;
}

function khMainRender(keep) {
  const el = $('#khMain');
  if (!el) return;
  const c = KH_BY[KH.sel];
  if (!c) {
    kxPicked('khMain', false); kxFloat(null); el.classList.add('kx-home');
    const rec = khRecent().map((k) => KH_BY[k]).filter(Boolean).slice(0, 6), fav = khFavs().map((k) => KH_BY[k]).filter(Boolean).slice(0, 6);
    const tiles = (L) => html`<div class="kh-tiles">${L.map((x) => html`<button type="button" class="kh-tile" data-act="kh-pick" data-k="${x.key}"><b>${x.name}</b><span class="tiny faint">${x.cat}</span></button>`)}</div>`;
    setHTML(el, html`<h2 class="kh-title">Hesaplayıcılar</h2><p class="small muted">${KH_CALCS.length} skor ve formül. Listeden seçin ya da arayın. Hesaplar cihazınızda yapılır; girilen değerler kaydedilmez ve gönderilmez.</p>
      ${fav.length ? html`<h3 class="kh-sub">★ Favoriler</h3>${tiles(fav)}` : ''}${rec.length ? html`<h3 class="kh-sub">Son kullanılan</h3>${tiles(rec)}` : ''}
      <h3 class="kh-sub">Paketler</h3><div class="kx-chips">${KH_PACKS.map(([n, ks]) => html`<button type="button" class="kx-chip" data-act="kh-filter" data-f="p:${n}">${n} <span class="faint">${ks.length}</span></button>`)}</div>`);
    return;
  }
  const prev = keep && $('#khForm') ? formData($('#khForm')) : null;
  const fav = khFavs().includes(c.key);
  kxPicked('khMain', true); el.classList.remove('kx-home');
  setHTML(el, html`${kxBackHtml('hesap', 'Tüm hesaplayıcılar')}<div class="kh-head"><div class="grow" style="min-width:0"><div class="kx-kicker">${c.cat}</div><h2 class="kh-title">${c.name}</h2></div>
      <button type="button" class="btn sm ghost kh-star ${fav ? 'on' : ''}" data-act="kh-fav" data-k="${c.key}" aria-pressed="${fav ? 'true' : 'false'}">${fav ? '★ Favoride' : '☆ Favori'}</button></div>
    <p class="small muted" style="margin:4px 0 12px">${c.desc}</p>
    <form id="khForm" class="kx-form kh-form" autocomplete="off" data-nodirty data-input="kh-calc" data-change="kh-calc" data-form="kh-calc">${c.f.map(khField)}
      <div class="kx-actions"><button class="btn" type="button" data-act="kh-reset">Temizle</button></div></form>
    <div id="khOut" aria-live="polite"></div>
    <details class="kx-formula small"><summary><b>Formül ve kaynak</b></summary><div class="muted" style="margin-top:6px">${c.formula}</div><b style="display:block;margin-top:6px">Kaynak</b><div class="muted">${c.ref}</div></details>
    <p class="tiny faint" style="margin-top:10px">Hesap sonucu klinik kararın yerine geçmez; değerleri ve birimleri kontrol edin. Girilen değerler kaydedilmez.</p>
    <div id="khNotes"></div>`);
  if (prev) { const f = $('#khForm'); for (const [k, x] of Object.entries(prev)) { const n = f.elements[k]; if (!n) continue; if (n.type === 'checkbox') n.checked = x; else n.value = x; } }
  khCompute();
  khNotesRender();
}
FORMS['kh-calc'] = () => khCompute(true);
CHANGE['kh-calc'] = () => khCompute();
ACT['kh-reset'] = () => { KH.result = null; khMainRender(); };

/** Alanları oku ve doğrula: { v, missing[] } ya da Error */
function khRead(c, form) {
  const raw = formData(form), v = {}, missing = [];
  for (const f of c.f) {
    const x = raw[f.id];
    if (f.t === 'c') { v[f.id] = x ? f.p : 0; continue; }
    if (f.t === 's') { v[f.id] = x; continue; }
    if (f.t === 'd') { if (!x) { if (!f.opt) missing.push(f.l); v[f.id] = null; } else v[f.id] = x; continue; }
    const s = String(x == null ? '' : x).replace(/\s/g, '').replace(',', '.');
    if (s === '') { v[f.id] = null; if (!f.opt) missing.push(f.l); continue; }
    const n = Number(s);
    if (!isFinite(n)) throw new Error(f.l + ' sayı olmalı.');
    if (f.t === 'u') {
      const u = raw[f.id + '_u'], bun = u === 'bun' ? n : u === 'mmol' ? n / 0.357 : n / 2.14;
      if (bun < 1 || bun > 300) throw new Error('Üre / BUN değeri olağan dışı; birimi kontrol edin.');
      v[f.id] = { bun, mmol: bun * 0.357 };
      continue;
    }
    let val = n;
    if (f.fio2) { if (n > 1) val = n / 100; if (val < 0.21 || val > 1) throw new Error('FiO₂ %21–100 (ya da 0,21–1) olmalı.'); v[f.id] = val; continue; }
    if (n === 0 && !f.zero && f.min > 0) throw new Error(f.l + ' 0 olamaz.');
    if ((f.min != null && n < f.min) || (f.max != null && n > f.max)) throw new Error(`${f.l} olağan aralığın dışında (${kxFmt(f.min, 3)}–${kxFmt(f.max, 3)}${f.u ? ' ' + f.u : ''}). Değeri ve birimini kontrol edin.`);
    v[f.id] = val;
  }
  return { v, missing };
}
function khCompute(submit) {
  const c = KH_BY[KH.sel], form = $('#khForm'), out = $('#khOut');
  if (!c || !form || !out) return;
  let r;
  try {
    const { v, missing } = khRead(c, form);
    if (missing.length) { KH.result = null; kxFloat(null); setHTML(out, html`<div class="kh-wait small muted">${icon('info', 'sm')}<span>Sonuç için girin: ${missing.join(', ')}</span></div>`); return; }
    r = c.calc(v);
  } catch (e) {
    KH.result = null; kxFloat(null);
    setHTML(out, html`<div class="kx-err" role="alert">${e.message || 'Hesaplanamadı.'}</div>`);
    return;
  }
  KH.result = r;
  const copy = r.copy || `${c.name}: ${r.v}${r.u ? ' ' + r.u : ''}${r.txt ? ' — ' + r.txt : ''}`;
  setHTML(out, html`<div class="kh-res band-${r.band || 'info'}"><div class="kh-val"><strong>${String(r.v)}</strong>${r.u ? html`<span>${r.u}</span>` : ''}</div>${r.txt ? html`<div class="kh-txt">${r.txt}</div>` : ''}</div>
    ${r.rows && r.rows.length ? html`<dl class="kx-dl kh-rows">${r.rows.map(([l, x]) => html`<dt>${l}</dt><dd>${String(x)}</dd>`)}</dl>` : ''}
    ${(r.notes || []).map((t) => html`<div class="kx-note">${icon('info', 'sm')}<span>${t}</span></div>`)}
    <div class="kx-copy"><span class="small grow">${copy}</span><button type="button" class="btn sm" data-act="kx-copy" data-t="${copy}">${icon('copy', 'sm')}<span>Kopyala</span></button></div>`);
  // Kullanım: hesaplayıcı başına 5 sn'de bir; son kullanılanlar listesi
  kxFloat('#khOut', `${r.v}${r.u ? ' ' + r.u : ''}${r.txt ? ' · ' + r.txt : ''}`, r.band);
  kxHit('hesap', 'c:' + c.key);
  const rec = khRecent().filter((k) => k !== c.key); rec.unshift(c.key); khLsSet('nm-kh-recent', rec.slice(0, 12));
  if (submit) toast('Hesaplandı');
}

/* ---------------- Kurum notları (Genel / Hastane / Birim) ---------------- */
async function khNotesLoad() {
  try { KH.list = await api('kx.list', { tool: 'hesap' }); } catch (e) { KH.list = null; }
  khSideRender(); khNotesRender();
}
function khNotesRender() {
  const el = $('#khNotes'), c = KH_BY[KH.sel];
  if (!el || !c) return;
  const L = KH.list;
  if (!L || !L.shared) { setHTML(el, ''); return; }
  const items = L.items.filter((x) => x.data && x.data.calc === c.key).sort((a, b) => KX_RANK_JS[a.scope] - KX_RANK_JS[b.scope]);
  const mine = (L.mine || []).filter((x) => x.data && x.data.calc === c.key);
  if (!items.length && !mine.length && !L.add.length) { setHTML(el, ''); return; }
  setHTML(el, html`<div class="kh-notes"><div class="row" style="justify-content:space-between;gap:8px"><h3 class="kh-sub" style="margin:0">Kurum notları</h3>
      ${L.add.length ? html`<button type="button" class="btn sm" data-act="kh-note-new">${icon('plus', 'sm')}<span>Not ekle</span></button>` : ''}</div>
    ${items.length ? items.map((it) => html`<div class="kh-note tone-${KX_TONE[it.scope]}"><div class="row" style="gap:6px;flex-wrap:wrap">${kxSrcBadge(it)}<span class="tiny faint">${it.by_unit || ''} · sürüm ${it.version} · ${fmtRel(it.updated_at)}</span>${it.pending_id ? html`<span class="badge warn tiny">Değişiklik onay bekliyor</span>` : ''}</div>
        <div class="kh-note-t">${it.data.note}</div>
        ${it.can_edit ? html`<div class="row" style="gap:6px"><button type="button" class="btn sm ghost" data-act="kx-hist" data-id="${it.id}">${icon('clock', 'sm')}<span>Geçmiş</span></button><button type="button" class="btn sm ghost" data-act="kh-note-edit" data-id="${it.id}">${icon('edit', 'sm')}<span>Düzenle</span></button><button type="button" class="btn sm ghost danger" data-act="kh-note-del" data-id="${it.id}">${icon('trash', 'sm')}<span>Kaldır</span></button></div>` : ''}</div>`)
      : html`<p class="small muted" style="margin:6px 0 0">Bu hesaplayıcı için kurum notu yok. Eşik değer, protokol ya da uyarı ekleyebilirsiniz.</p>`}
    ${mine.length ? html`<div class="kh-mine">${mine.map((p) => html`<div class="kh-note"><div class="row" style="gap:6px"><span class="badge ${p.status === 'rejected' ? 'danger' : 'warn'}">${p.status === 'rejected' ? 'Reddedildi' : 'Onay bekliyor'}</span><span class="badge tone-${KX_TONE[p.scope]}">${KX_SCOPE[p.scope]}</span></div>
        <div class="kh-note-t">${p.data.note}</div>${p.reason ? html`<div class="tiny" style="color:var(--danger)">Ret nedeni: ${p.reason}</div>` : ''}
        <div class="row" style="gap:6px"><button type="button" class="btn sm ghost" data-act="kh-note-editp" data-id="${p.id}">${icon('edit', 'sm')}<span>Düzelt</span></button><button type="button" class="btn sm ghost danger" data-act="kh-note-wd" data-id="${p.id}">${icon('trash', 'sm')}<span>Geri çek</span></button></div></div>`)}</div>` : ''}
    ${L.add.length ? html`<p class="tiny faint" style="margin:8px 0 0">Not ekleyebildiğiniz düzey: ${L.add.map((s) => KX_SCOPE[s]).join(', ')}.${L.approval && !L.sa ? ' Notlar sistem yöneticisi onaylayınca yayınlanır.' : ''}</p>` : ''}</div>`);
}
const KX_RANK_JS = { g: 0, h: 1, t: 2 };
function khNoteForm({ title, item = null, scopes = [], onSave }) {
  const L = KH.list, c = KH_BY[KH.sel];
  const scopeName = (s) => (s === 'g' ? 'Genel · tüm hastaneler' : s === 'h' ? 'Hastane · ' + (L.hospital || 'bu hastane') : 'Birim · ' + (L.unit || 'bu birim'));
  const m = openModal({ title, body: html`<form id="khNoteF" class="stack">
      ${scopes.length ? html`<div class="field"><label>Yayın düzeyi</label><div class="kx-scopes">${scopes.map((s, i) => html`<label class="kx-scope"><input type="radio" name="scope" value="${s}" ${i === scopes.length - 1 ? 'checked' : ''}><span><b>${KX_SCOPE[s]}</b><em class="tiny">${scopeName(s)}</em></span></label>`)}</div></div>` : ''}
      <label class="field"><span>Not · ${c.name}</span><textarea class="textarea" name="note" maxlength="1500" rows="6" required placeholder="Ör. Birimimizde eşik değer, protokol adımı, kimi arayacağınız…">${item ? item.data.note : ''}</textarea></label>
      <p class="tiny faint" style="margin:0">Hasta bilgisi yazmayın. ${L.approval && !L.sa ? 'Kaydettiğinizde sistem yöneticisinin onayına gider.' : ''}</p>
      <div class="small err hidden" data-err></div></form>`,
  foot: html`<button class="btn" data-close>Vazgeç</button><button class="btn primary" type="submit" form="khNoteF">${L.approval && !L.sa ? 'Onaya gönder' : 'Yayımla'}</button>` });
  $('#khNoteF', m.el).addEventListener('submit', (ev) => {
    ev.preventDefault();
    submitForm(ev.currentTarget, async (fd) => {
      const r = await onSave({ calc: c.key, name: c.name, note: fd.note }, fd.scope);
      m.close();
      toast(r && r.status === 'pending' ? 'Sistem yöneticisinin onayına gönderildi' : 'Yayımlandı');
      await khNotesLoad();
    });
  });
}
ACT['kh-note-new'] = () => khNoteForm({ title: 'Kurum notu ekle', scopes: KH.list.add, onSave: (data, scope) => api('kx.save', { tool: 'hesap', scope, data }) });
ACT['kh-note-edit'] = (el) => { const it = KH.list.items.find((x) => x.id === +el.dataset.id); if (it) khNoteForm({ title: 'Kurum notunu düzenle', item: it, onSave: (data) => api('kx.save', { tool: 'hesap', id: it.id, data }) }); };
ACT['kh-note-editp'] = (el) => { const p = KH.list.mine.find((x) => x.id === +el.dataset.id); if (p) khNoteForm({ title: 'Öneriyi düzelt', item: p, onSave: (data) => api('kx.save', { tool: 'hesap', id: p.id, data }) }); };
ACT['kh-note-del'] = async (el) => {
  if (!(await confirmDialog({ title: 'Notu kaldır', text: 'Bu kurum notu kaldırılsın mı? Geçmişi saklanır.', ok: 'Kaldır', danger: true }))) return;
  try { await api('kx.delete', { tool: 'hesap', id: +el.dataset.id }); toast('Kaldırıldı'); await khNotesLoad(); } catch (e) { toast(e.message, 'err'); }
};
ACT['kh-note-wd'] = async (el) => {
  if (!(await confirmDialog({ title: 'Öneriyi geri çek', text: 'Bu öneri silinsin mi?', ok: 'Geri çek', danger: true }))) return;
  try { await api('kx.delete', { tool: 'hesap', id: +el.dataset.id }); toast('Öneri geri çekildi'); await khNotesLoad(); } catch (e) { toast(e.message, 'err'); }
};
ACT['kh-decide'] = async (el) => {
  const d = await kxDecideAsk(el); if (!d) return;
  try { await api('kx.decide', Object.assign({ tool: 'hesap' }, d)); toast(d.ok ? 'Onaylandı ve yayımlandı' : 'Reddedildi'); await khNotesLoad(); } catch (e) { toast(e.message, 'err'); }
};
