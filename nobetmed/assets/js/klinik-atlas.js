/* dupcii — Klinik Araçlar › Damar & Enjeksiyon (5.14.0)
   Tüm vücut 3B model üzerinde damar yolu, kas içi (IM) ve deri altı (SC) bölgeleri. Yaş, yapı ve amaca göre bölge sırası, iğne, açı ve
   hacim değişir; yalnız bölge sırası ve sayılar değişir: 3B kaynakta çocuk anatomisi yoktur, model erişkindir ve ekranda böyle yazar.
   Hiçbir seçim sunucuya gönderilmez ve cihazda saklanmaz (önceki hastanın yaşı yeni hastada kalmasın). Açılışta Erişkin gelir.
   Tıbbi veri: DE_ROWS (deRows). 3B veri: assets/vendor/atlas3d-1.js (Z-Anatomy; oranları ve biçimi değiştirilmedi; CC BY-SA 4.0), three.min.js — ilk açılışta yüklenir.
   Bu dosya yalnız araç açılınca yüklenir (klinik.js → kxLoadAtlas). */
'use strict';

Object.assign(VENDOR, { three: 'assets/vendor/three.min.js', atlas3d: 'assets/vendor/atlas3d-1.js' }, window.NM_VENDOR || {});

/* ================= Seçenekler ================= */
const DE_MODES = [['iv', 'Damar yolu'], ['im', 'Kas içi (IM)'], ['sc', 'Deri altı (SC)']];
const DE_AGES = [
  { k: 'yd', n: 'Yenidoğan', s: '0–28 gün' }, { k: 'be', n: 'Bebek', s: '1–12 ay' }, { k: 'to', n: 'Küçük çocuk', s: '1–2 yaş' },
  { k: 'co', n: 'Çocuk', s: '3–10 yaş' }, { k: 'er', n: 'Ergen', s: '11–18 yaş' }, { k: 'ye', n: 'Erişkin', s: '19–64' }, { k: 'ya', n: 'Yaşlı', s: '65+' }];
const DE_BUILDS = [['z', 'Zayıf'], ['n', 'Normal'], ['k', 'Kilolu']];
const DE_USES = {
  iv: [['std', 'Rutin'], ['acil', 'Acil'], ['vez', 'Vezikan ilaç'], ['bob', 'Böbrek hastası']],
  im: [['ilac', 'İlaç'], ['asi', 'Aşı']],
  sc: [['ins', 'İnsülin'], ['hep', 'Heparin'], ['asi', 'Aşı / diğer'], ['sivi', 'SC sıvı']],
};
/** 1 önerilen · 2 uygun · 3 son seçenek · 0 kaçının */
const DE_ST = { 1: ['Önerilen', 'ok', '#1fc77e'], 2: ['Uygun', 'alt', '#3b9dff'], 3: ['Son seçenek', 'last', '#f5a524'], 0: ['Kaçının', 'no', '#f0386b'] };
const DE = { mode: 'iv', age: 'ye', build: 'n', use: { iv: 'std', im: 'ilac', sc: 'ins' }, sel: null, v: null, rows: [], layers: { mus: true, bone: true, art: true, nrv: true, skin: true } };

/* ================= Bölgeler ================= */
/* Yerler erişkin modelin kendi kemik noktalarından ölçülür (m; x < 0 sağ yan, y yukarı, z ön) deriye en yakın noktaya oturur:
   akromiyon (-.173, 1.411, .011) · olekranon (-.215, 1.110, .002) · trokanter (-.149, .835, .042) · lateral kondil (-.116, .458, .022) · SİAS (-.121, .949, .109)
   iliak krest (-.096, 1.012, .026) · SİPS (-.046, .960, -.033) · göbek (0, 1.018, .17) · 10. kot (-.120, 1.073, .071) · simfiz (-.015, .850, .109)
   kürek alt ucu (-.093, 1.255, -.049) · iç malleol (-.047, .082, .017) · patella üstü (-.085, .465, .06).
   Damar: g (damar grubu) + y aralığı + c (işaretin yüksekliği). Kas / deri: p işaret noktası, d bakış yönü, q bölgenin köşeleri, arm kolda. */
const DE_SITES = {
  // Damar yolu
  sef: { m: 'iv', n: 'Ön kol sefalik ven', g: 'sef', y: [.955, 1.06], c: 1.0, f: 'Ön kolun başparmak tarafı. Bilekten en az 4 parmak yukarısı.', fk: 'Ön kolun başparmak tarafı, bileğin yukarısı.', w: 'Bilek radial tarafında yüzeyel radial sinir var; oradan girme.' },
  baz: { m: 'iv', n: 'Ön kol bazilik ven', g: 'baz', y: [.955, 1.06], c: 1.0, f: 'Ön kolun serçe parmak tarafı. Kolu içe çevirip bak.', w: 'Kolay kayar; cildi iyi ger.' },
  mav: { m: 'iv', n: 'Ön kol orta ven', g: 'mav', y: [.94, 1.05], c: .99, f: 'Ön kol iç yüzünün ortası, dirseğin altı.', w: 'Bilek iç yüzüne inme: median sinir ve tendonlar.' },
  dvn: { m: 'iv', n: 'El sırtı venleri', g: 'dvn', y: [.74, .845], c: .80, f: 'Yumruk yaptır; el sırtındaki düz parçayı seç.', fk: 'Bileği hafif bük; el sırtındaki düz parçayı seç.', w: 'Küçük ve hareketli; ince kateter kullan, iyi sabitle.' },
  mcv: { m: 'iv', n: 'Dirsek içi ven', g: 'mcv', y: [1.05, 1.15], c: 1.105, f: 'Dirsek kıvrımında, elle dolgun hissedilen ven.', w: 'Nabzı kontrol et: brakiyal arter hemen altında. Kol bükülünce tıkanır.' },
  sefu: { m: 'iv', n: 'Üst kol sefalik ven', g: 'sef', y: [1.18, 1.31], c: 1.25, f: 'Pazının dış kenarı. Ultrasonla.', w: 'Derindir; uzun kateter gerekir.' },
  bazu: { m: 'iv', n: 'Üst kol bazilik ven', g: 'baz', y: [1.16, 1.28], c: 1.22, f: 'Pazının iç kenarı. Yalnız ultrasonla.', w: 'Brakiyal arter ve median sinir bitişik.' },
  ej: { m: 'iv', n: 'Dış juguler ven', g: 'ej', y: [1.42, 1.53], c: 1.47, f: 'Boynun yanı: çene köşesinden köprücük kemiği ortasına. Baş aşağı, yüz karşı tarafa.', w: 'Yalnız deneyimli kişi. Hava embolisi ve karotis riski.' },
  gsv: { m: 'iv', n: 'Ayak bileği safen ven', g: 'gsv', y: [.085, .15], c: .1, f: 'İç malleolün hemen önü ve üstü.', w: 'Safen sinir venle yan yana seyreder.' },
  fa: { m: 'iv', n: 'Ayak sırtı venleri', g: 'fa', y: [.02, .08], c: .055, f: 'Ayak sırtındaki yay şeklindeki venler.', w: 'Yürüyen çocukta ve erişkinde kısa süreli kullan.' },
  tmp: { m: 'iv', n: 'Saçlı deri veni', g: 'tmp', y: [1.6, 1.68], c: 1.64, f: 'Kulak önü ve üstü. Dokun: nabız varsa arterdir.', w: 'Bıngıldak ve dikiş hattından, göz çevresinden uzak dur.' },
  // Kas içi
  vg: { m: 'im', n: 'Ventrogluteal', g: 'vg', p: [-0.17, 0.925, 0.06], d: [-1, 0.05, 0.12], q: [[-0.149, 0.862, 0.045], [-0.121, 0.945, 0.105], [-0.12, 0.988, 0.035]], f: 'Avuç büyük trokanterde, işaret parmağı ön üst dikende (SİAS), orta parmak iliak kreste. İki parmak arasındaki V’nin ortası.', w: 'Büyük sinir ve damardan uzaktır. Karşı elini kullan: sağ kalçaya sol el.' },
  vl: { m: 'im', n: 'Uyluk dış yanı', g: 'vl', p: [-0.165, 0.647, 0.08], d: [-1, 0, 0.8], q: [[-0.155, 0.71, 0.03], [-0.11, 0.71, 0.12], [-0.105, 0.584, 0.11], [-0.145, 0.584, 0.03]], f: 'Büyük trokanter ile diz arasını üçe böl; orta üçte bir, ön-dış yüz.', w: 'Uyluğun iç yüzüne kayma: femoral damar ve sinir.' },
  del: { m: 'im', n: 'Deltoid (omuz)', g: 'del', p: [-0.24, 1.358, 0.02], d: [-1, 0.1, 0.05], q: [[-0.2, 1.374, -0.014], [-0.2, 1.374, 0.05], [-0.22, 1.312, 0.022]], arm: 1, f: 'Akromiyonun 2–3 parmak altı, koltuk altı hizasının üstü. Ters üçgenin ortası.', fk: 'Akromiyonun 1–2 parmak altı, koltuk altı hizasının üstü.', w: 'Çok yukarı: omuz eklemi. Çok aşağı / arka: aksiller ve radial sinir.' },
  rf: { m: 'im', n: 'Uyluk önü', g: 'rf', p: [-0.1, 0.68, 0.14], d: [-0.12, 0, 1], q: [[-0.125, 0.745, 0.12], [-0.075, 0.745, 0.12], [-0.075, 0.615, 0.12], [-0.12, 0.615, 0.12]], f: 'Uyluk ön yüzünün tam ortası.', w: 'Daha ağrılıdır; diğer bölgeler uygun değilse.' },
  dg: { m: 'im', n: 'Dorsogluteal (kalça arkası)', p: [-0.105, 0.925, -0.09], d: [-0.35, 0, -1], q: [[-0.055, 0.955, -0.05], [-0.13, 0.955, -0.03], [-0.14, 0.875, -0.04], [-0.06, 0.875, -0.09]], f: 'Kullanma; yerine ventrogluteal bölgeyi seç.', w: 'Siyatik sinir ve üst gluteal arter hasarı riski.' },
  // Deri altı
  kar: { m: 'sc', n: 'Karın', p: [-0.088, 1.005, 0.16], d: [-0.25, 0, 1], q: [[-0.112, 1.055, 0.12], [-0.05, 1.055, 0.16], [-0.05, 0.945, 0.15], [-0.118, 0.965, 0.12]], f: 'Göbeğin yanı. Göbek çevresinde 5 cm boş bırak.', fk: 'Göbeğin yanı. Göbeğe yakın yapma.', w: 'Yara izi, morluk ve sert bölgeye yapma.' },
  uyl: { m: 'sc', n: 'Uyluk ön-dış', p: [-0.14, 0.7, 0.12], d: [-0.6, 0, 1], q: [[-0.15, 0.775, 0.08], [-0.085, 0.775, 0.13], [-0.085, 0.61, 0.12], [-0.14, 0.61, 0.07]], f: 'Uyluğun üst yarısı, ön-dış yüz.', w: 'İç yüz ve diz çevresinden uzak dur.' },
  kol: { m: 'sc', n: 'Üst kol arkası', p: [-0.24, 1.262, -0.05], d: [-0.55, 0, -1], q: [[-0.225, 1.305, -0.03], [-0.185, 1.305, -0.04], [-0.2, 1.212, -0.04], [-0.245, 1.212, -0.02]], arm: 1, f: 'Omuz ile dirsek arasının orta üçte biri, arka-dış yüz.', w: 'Yağ incedir; kasa girme riski yüksek.' },
  kal: { m: 'sc', n: 'Kalça üst-dış', p: [-0.12, 0.948, -0.05], d: [-0.6, 0, -1], q: [[-0.08, 0.985, -0.05], [-0.15, 0.98, 0.0], [-0.16, 0.915, -0.01], [-0.09, 0.915, -0.08]], f: 'Kalçanın üst-dış bölümü.', w: 'Alt-iç bölüme yapma.' },
  sir: { m: 'sc', n: 'Kürek kemiği altı', p: [-0.1, 1.212, -0.08], d: [-0.25, 0, -1], q: [[-0.06, 1.242, -0.07], [-0.135, 1.242, -0.05], [-0.13, 1.175, -0.05], [-0.06, 1.175, -0.07]], f: 'Kürek kemiğinin alt ucunun altı.', w: 'Çok zayıf hastada göğüs duvarı yakın; cildi kıvır.' },
  gog: { m: 'sc', n: 'Köprücük altı', p: [-0.09, 1.362, 0.12], d: [-0.1, 0.25, 1], q: [[-0.13, 1.385, 0.08], [-0.05, 1.385, 0.1], [-0.055, 1.335, 0.13], [-0.125, 1.335, 0.1]], f: 'Köprücük kemiğinin altı, göğüs ön yüzü.', w: 'Zayıf hastada akciğer riski; iğneyi yatık tut.' },
};

/* ================= Kurallar ================= */
const deKid = (a) => ['yd', 'be', 'to'].includes(a);
/** Seçime göre bölgeler: [{ k, st, box: [[etiket, değer]], note }] sıralı */
function deRows(S0 = DE) {
  const a = S0.age, b = S0.build, u = S0.use[S0.mode], R = [];
  const add = (k, st, box, note) => R.push({ k, st, box, note: note || '' });
  if (S0.mode === 'iv') {
    const base = {
      //     sef baz mav dvn mcv sefu bazu ej gsv fa tmp   (– = bu yaşta gösterilmez)
      yd: { sef: 2, dvn: 1, gsv: 2, fa: 2, mcv: 3, tmp: 3, ej: 3 },
      be: { sef: 1, dvn: 1, gsv: 2, fa: 2, mcv: 3, tmp: 3, ej: 3 },
      to: { sef: 1, dvn: 1, gsv: 2, baz: 2, fa: 3, mcv: 3, ej: 3 },
      co: { sef: 1, baz: 2, mav: 2, dvn: 2, mcv: 3, gsv: 3, fa: 3, ej: 3 },
      er: { sef: 1, baz: 2, mav: 2, dvn: 2, mcv: 3, sefu: 3, bazu: 3, ej: 3, fa: 3 },
      ye: { sef: 1, baz: 2, mav: 2, dvn: 2, mcv: 3, sefu: 3, bazu: 3, ej: 3, fa: 0 },
      ya: { sef: 1, baz: 2, mav: 2, dvn: 3, mcv: 3, sefu: 3, bazu: 3, ej: 3, fa: 0 },
    }[a];
    const g = u === 'acil' ? { yd: '24G', be: '22–24G', to: '22G', co: '20–22G', er: '18–20G', ye: '14–18G', ya: '16–18G' }[a]
      : { yd: '24–26G', be: '24G', to: '22–24G', co: '22–24G', er: '20–22G', ye: '20–22G', ya: '22G' }[a];
    const ang = ['yd', 'be', 'to', 'ya'].includes(a) ? '10–15°' : '15–30°';
    for (const k in base) {
      let st = base[k], note = '';
      if (k === 'mcv' && (a === 'yd' || a === 'be')) note = 'PICC gerekebilecek bebekte bu veni koru.';
      if (k === 'dvn' && a === 'ya') note = 'Cilt ince: turnikeyi gevşek bağla ya da bağlama.';
      if (k === 'tmp') note = 'Yalnız kurumun izin veriyorsa.';
      if (k === 'fa' && st === 0) note = 'Erişkinde tromboflebit riski. Kol mümkün değilse hekimle karar ver.';
      if (u === 'acil') { if (k === 'mcv') { st = 1; note = 'Acilde ilk seçenek: geniş ve hızlı.'; } else if (k === 'dvn' && !deKid(a)) st = 3; else if (k === 'gsv' && deKid(a)) st = 1; }
      if (u === 'vez') {
        if (['mcv', 'dvn', 'fa', 'gsv', 'tmp'].includes(k)) { st = 0; note = 'Vezikan ilaçta eklem, el, ayak ve saçlı deri uygun değil.'; }
        else if (k === 'sef') { st = 2; note = 'Santral yol yoksa ve kısa süreli. Kan dönüşünü sık kontrol et.'; } else st = 3;
      }
      if (u === 'bob') {
        if (k === 'dvn') { st = 1; note = 'Fistül için ön kol ve üst kol venleri korunur.'; }
        else if (['sef', 'baz', 'mav', 'mcv', 'sefu', 'bazu'].includes(k)) { st = 0; note = 'Fistül için koru.'; }
      }
      const deep = k === 'sefu' || k === 'bazu';
      add(k, st, [['Kateter', k === 'dvn' && !deKid(a) && u !== 'acil' ? '22–24G' : g], ['Açı', deep ? 'Ultrasonla' : k === 'dvn' && !deKid(a) ? '10–15°' : ang], ['Turnike', k === 'ej' || k === 'tmp' ? 'Yok' : '8–10 cm üstü'.replace('8–10', deKid(a) ? '3–5' : '8–10')]], note);
    }
  } else if (S0.mode === 'im') {
    const asi = u === 'asi', gg = '22–25G';
    const L = {
      yd: { vl: '16 mm' }, be: { vl: '25 mm' }, to: { vl: '25–32 mm', del: '16–25 mm', vg: '25 mm' },
      co: { vl: '25–32 mm', del: '16–25 mm', vg: '25 mm' }, er: { vl: '25–38 mm', del: '16–25 mm', vg: '25–38 mm' },
      ye: { vl: '25–38 mm', del: { z: '25 mm', n: '25 mm', k: '38 mm' }[b], vg: b === 'z' ? '25–38 mm' : '38 mm' },
      ya: { vl: '25–38 mm', del: { z: '25 mm', n: '25 mm', k: '38 mm' }[b], vg: b === 'z' ? '25–38 mm' : '38 mm' },
    }[a];
    const V = { yd: { vl: '0,5 mL' }, be: { vl: '0,5–1 mL' }, to: { vl: '1 mL', del: '0,5 mL', vg: '1 mL' }, co: { vl: '1,5 mL', del: '0,5–1 mL', vg: '1,5 mL' },
      er: { vl: '2 mL', del: '1 mL', vg: '2 mL' }, ye: { vl: '3 mL', del: '1 mL', vg: '3 mL' }, ya: { vl: '2 mL', del: '1 mL', vg: '2 mL' } }[a];
    const st = { yd: { vl: 1 }, be: { vl: 1 }, to: { vl: 1, del: asi ? 2 : 3, vg: 2 }, co: { del: asi ? 1 : 2, vl: asi ? 2 : 1, vg: asi ? 3 : 1 },
      er: { del: asi ? 1 : 2, vg: asi ? 3 : 1, vl: 2 }, ye: { del: asi ? 1 : 2, vg: asi ? 3 : 1, vl: 2, rf: 3 }, ya: { del: asi ? 1 : 2, vg: asi ? 3 : 1, vl: 2, rf: 3 } }[a];
    for (const k in st) {
      let s = st[k], note = '', v = V[k] || V.vl;
      if (b === 'z' && !deKid(a)) {
        if (k === 'del') { s = asi ? 2 : 3; note = 'Kas az: önce elle kontrol et, küçük hacim ver.'; if (asi && s === 2) st.vl = 1; }
        if (a === 'ye') v = k === 'del' ? '0,5–1 mL' : '2 mL';
        else if (a === 'ya') v = k === 'del' ? '0,5 mL' : '1–2 mL';
      }
      if (k === 'vg' && b === 'k') note = 'Yağ tabakası kalın olabilir; uzun iğne gerekir.';
      if (k === 'vg' && a === 'to') note = 'Yürüyen çocukta kas gelişmiştir; yürümüyorsa uyluğu seç.';
      if (k === 'del' && a === 'to') note = 'Yalnız kas yeterliyse.';
      if (k === 'vl' && (a === 'yd' || a === 'be')) note = 'Bu yaşta tek uygun bölge. Bacağı sabit tut.';
      add(k, s, [['İğne', k === 'rf' ? L.vl : L[k]], ['Kalınlık', gg], ['Açı', '90°'], ['En çok', v]], note);
    }
    if (b === 'z' && asi && !deKid(a)) R.forEach((r) => { if (r.k === 'vl') r.st = 1; });
    add('dg', 0, [], deKid(a) ? 'Çocukta siyatik sinir hasarı riski yüksektir.' : '');
  } else {
    if (u === 'sivi') {
      if (!['ye', 'ya'].includes(a)) return [];
      const bx = [['İğne', '22–24G kelebek'], ['Açı', '30–45°'], ['Hız', '≤ 60 mL/saat'], ['Günlük', '≤ 1500 mL / bölge']];
      add('kar', 1, bx, 'Şok ve acil sıvı ihtiyacında kullanılmaz.');
      add('uyl', 2, bx);
      add('sir', a === 'ya' ? 1 : 2, bx, 'Hattı çekme riski olan (huzursuz) hastada iyi seçenek.');
      add('gog', b === 'z' ? 0 : 2, bx, b === 'z' ? 'Zayıf hastada akciğer riski.' : '');
    } else if (u === 'ins') {
      const kid = deKid(a) || a === 'co', fold = kid || b === 'z';
      const bx = [['İğne', '4 mm kalem'], ['Açı', '90°'], ['Cilt kıvrımı', fold ? 'Gerekli' : 'Gerekmez'], ['Nokta arası', '≥ 1 cm']];
      const st = deKid(a) ? { kal: 1, uyl: 1, kar: 2, kol: 3 } : { kar: 1, uyl: 2, kal: 2, kol: fold ? 3 : 2 };
      if (a === 'yd') { st.kar = 0; }
      for (const k in st) add(k, st[k], bx, k === 'kar' ? (a === 'yd' ? 'Yenidoğanda deri altı yağ çok az.' : 'Emilim en hızlı bölge.') : k === 'kal' || k === 'uyl' ? 'Emilim daha yavaş.' : fold ? 'Yağ ince: kasa kaçabilir.' : '');
    } else if (u === 'hep') {
      const bx = [['İğne', deKid(a) ? '8 mm ve altı' : 'Hazır enjektör'], ['Açı', '90°'], ['Cilt kıvrımı', 'Bitene kadar tut'], ['Sonra', 'Ovma']];
      const st = a === 'yd' || a === 'be' ? { uyl: 1, kar: 0 } : { kar: 1, uyl: 2 };
      for (const k in st) add(k, st[k], bx, st[k] === 0 ? 'Bu yaşta yağ tabakası ince; uyluğu seç.' : k === 'kar' ? 'Sağ ve sol yanı sırayla kullan. Hava kabarcığını çıkarma.' : '');
    } else {
      const bx = [['İğne', '16 mm'], ['Kalınlık', '23–25G'], ['Açı', '45°'], ['En çok', { yd: '0,5 mL', be: '0,5 mL', to: '0,5–1 mL', co: '1 mL', er: '1–1,5 mL', ye: '1,5 mL', ya: '1–1,5 mL' }[a]]];
      const st = a === 'yd' || a === 'be' ? { uyl: 1 } : a === 'to' ? { uyl: 1, kol: 1 } : { kol: 1, uyl: 2, kar: 2, kal: 3, sir: 3 };
      if (b === 'z' && st.kol === 1 && a !== 'to') { st.kol = 2; st.uyl = 1; }
      for (const k in st) add(k, st[k], bx, 'Cildi kıvır.');
    }
  }
  return R.map((r, i) => Object.assign(r, { i })).sort((x, y) => (x.st || 9) - (y.st || 9) || x.i - y.i);
}
/** Seçimin tek satırlık uyarısı */
function deAlert() {
  const u = DE.use[DE.mode], k = deKid(DE.age);
  if (DE.mode === 'iv') return u === 'acil' ? ['danger', 'Damar yolu gecikiyorsa kemik içi (IO) yolu hekimle değerlendir.'] : u === 'vez' ? ['danger', 'İlk seçenek santral damar yoludur. Bu bölgeler geçici çözümdür.'] : u === 'bob' ? ['warn', 'Fistüllü ya da fistül planlanan kolu kullanma.'] : k ? ['info', 'Önce bak, sonra dokun: nabız veren damar arterdir.'] : ['info', 'Mastektomi, lenfödem, fistül, felç ya da enfeksiyon olan kolu kullanma.'];
  if (DE.mode === 'im') return ['warn', 'Kanama riski ya da antikoagülan varsa IM öncesi hekime danış.'];
  if (u === 'sivi') return ['ye', 'ya'].includes(DE.age) ? ['warn', 'Yalnız hafif sıvı açığı için. Ödem ve kanama bozukluğunda uygun değil.'] : ['warn', 'Çocukta SC sıvı rutin değildir; hekim ve kurum protokolüyle karar ver.'];
  return k ? ['info', 'Bebek ve küçük çocukta yağ tabakası incedir: kasa girmemek için cildi kıvır.'] : ['info', 'Her uygulamada noktayı değiştir.'];
}

/* ================= Görünüm ================= */
const deSeg = (list, cur, act, cls) => html`<div class="seg de-seg ${cls || ''}" role="group">${list.map(([k, n]) => html`<button type="button" class="${k === cur ? 'on' : ''}" aria-pressed="${String(k === cur)}" data-act="${act}" data-v="${k}">${n}</button>`)}</div>`;
function kxAtlasMount(box) {
  if (DE.v) { DE.v.dispose(); DE.v = null; }
  // Her açılış Erişkin / Rutin ile başlar: önceki hastanın seçimi yeni hastada kalmasın
  Object.assign(DE, { age: 'ye', build: 'n', use: { iv: 'std', im: 'ilac', sc: 'ins' }, layers: { mus: true, bone: true, art: true, nrv: true, skin: true } });
  setHTML(box, html`<div class="de">
    <div class="de-ctl" id="deCtl"></div>
    <div class="de-main">
      <div class="de-view" id="deView">
        <div class="de-load" id="deLoad"><div class="spinner"></div><span>3B model hazırlanıyor…</span></div>
        <div class="de-legend" aria-hidden="true">${[1, 2, 3, 0].map((s) => html`<span><i class="de-${DE_ST[s][1]}"></i>${DE_ST[s][0]}</span>`)}</div>
        <div class="de-tools">
          <button type="button" class="de-tb" data-act="de-turn" aria-label="Önü ya da arkayı göster">${icon('rotR', 'sm')}<span>Çevir</span></button>
          <button type="button" class="de-tb" data-act="de-full" aria-label="Tüm vücudu göster">${icon('user', 'sm')}<span>Tümü</span></button>
          <button type="button" class="de-tb" data-act="de-layers" aria-label="Katmanlar" aria-expanded="false">${icon('layers', 'sm')}<span>Katman</span></button>
        </div>
        <div class="de-lay" id="deLay" hidden></div>
        <div class="de-model" id="deModel"></div>
      </div>
      <div class="de-side"><div id="deAlert"></div><div class="de-list" id="deList" role="group" aria-label="Bölgeler"></div><div id="deCard" aria-live="polite"></div></div>
    </div>
    <details class="de-src"><summary>Kaynak ve sınırlar</summary>
      <p>Kurum protokolü, hekim istemi ve ilaç bilgisi önceliklidir. En çok hacimler kaynaklar arasında değişir; burada düşük tarafı yazılıdır.</p>
      <p>İğne boyları: CDC / ACIP aşı uygulama kılavuzu. İnsülin: FITTER ve FIT UK önerileri. Çocuk damar yolu: RCH Melbourne ve Starship kılavuzları. SC sıvı: hipodermokliz bakım kılavuzları.</p>
      <p>3B model erişkin anatomisidir; kaynakta çocuk modeli yoktur. Çocukta bölge sırası, iğne, açı ve hacim yaşa göre değişir, görüntü değişmez. Damar yerleşimi kişiden kişiye değişir: elle ve gözle doğrula.</p>
      <p>3B model: <a href="https://www.z-anatomy.com" target="_blank" rel="noopener">Z-Anatomy</a> / BodyParts3D (© DBCLS), uyarlandı, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.tr" target="_blank" rel="noopener">CC BY-SA 4.0</a>.</p></details>
  </div>`);
  DE.sel = null; deUpdate(true);
  Promise.all([window.THREE ? 0 : loadVendor('three'), window.KX_ATLAS3D ? 0 : loadVendor('atlas3d')]).then(() => {
    if (!box.isConnected || !$('#deView')) return;
    DE.v = deView($('#deView')); const l = $('#deLoad'); if (l) l.remove(); dePaint(false);
  }).catch((e) => { console.warn('atlas3d', e); const l = $('#deLoad'); if (l) setHTML(l, html`<p>3B model bu cihazda açılamadı. Bölge listesi ve bilgiler çalışır.</p>`); });
}
function deUpdate(reset) {
  DE.rows = deRows();
  if (reset || !DE.rows.some((r) => r.k === DE.sel)) DE.sel = (DE.rows[0] || {}).k || null;
  const al = deAlert();
  setHTML($('#deCtl'), html`${deSeg(DE_MODES, DE.mode, 'de-mode', 'de-modes')}
    <div class="de-ages" role="group" aria-label="Yaş">${DE_AGES.map((x) => html`<button type="button" class="de-age ${x.k === DE.age ? 'on' : ''}" aria-pressed="${String(x.k === DE.age)}" data-act="de-age" data-v="${x.k}"><b>${x.n}</b><span>${x.s}</span></button>`)}</div>
    <div class="de-row">${deSeg(DE_USES[DE.mode], DE.use[DE.mode], 'de-use')}${DE.mode === 'iv' || deKid(DE.age) ? '' : deSeg(DE_BUILDS, DE.build, 'de-build')}</div>`);
  setHTML($('#deAlert'), html`<div class="de-alert ${al[0]}">${icon(al[0] === 'info' ? 'info' : 'alert', 'sm')}<span>${al[1]}</span></div>`);
  { const on = $('.de-age.on'), bar = $('.de-ages'); if (on && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2; }
  deSide();
}
function deSide() {
  let n = 0;
  setHTML($('#deList'), html`${DE.rows.map((r) => html`<button type="button" class="de-it ${r.k === DE.sel ? 'on' : ''}" data-act="de-sel" data-v="${r.k}" aria-pressed="${String(r.k === DE.sel)}"><i class="de-${DE_ST[r.st][1]}">${r.st ? ++n : '×'}</i><span>${DE_SITES[r.k].n}</span></button>`)}`);
  const bar = $('#deList'), on = $('.de-it.on'); if (on && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2;
  const r = DE.rows.find((x) => x.k === DE.sel);
  if (!r) { setHTML($('#deCard'), html`<div class="card card-pad small muted">Bu seçim için bölge gösterilmez.</div>`); return; }
  const z = DE_SITES[r.k], st = DE_ST[r.st];
  setHTML($('#deCard'), html`<section class="card de-card de-b-${st[1]}">
    <div class="de-ch"><h2>${z.n}</h2><span class="de-badge de-${st[1]}">${st[0]}</span></div>
    ${r.box.length ? html`<div class="de-top"><dl class="de-nums">${r.box.map(([l, v]) => html`<div><dt>${l}</dt><dd>${v}</dd></div>`)}</dl>${raw(deDepth(r))}</div>` : ''}
    <p class="de-f">${icon('mapPin', 'sm')}<span>${(deKid(DE.age) || DE.age === 'co') && z.fk ? z.fk : z.f}</span></p>
    <p class="de-w">${icon('alert', 'sm')}<span>${z.w}</span></p>
    ${r.note ? html`<p class="de-n">${icon('info', 'sm')}<span>${r.note}</span></p>` : ''}</section>`);
}
/** Kesit çizimi: iğnenin hangi katmana, hangi açıyla girdiği (şematik) */
function deDepth(r) {
  const m = DE.mode, fat = m === 'iv' ? 22 : { z: 14, n: 24, k: 38 }[deKid(DE.age) ? 'z' : DE.build], a = m === 'im' ? 90 : m === 'iv' ? 20 : /45/.test(r.box[1][1] + (r.box[2] || [])[1]) ? 45 : 90;
  const y0 = 34, yf = y0 + 8, ym = yf + fat, x = m === 'iv' ? 46 : 60, ty = m === 'im' ? ym + 20 : m === 'iv' ? yf + 13 : yf + fat * .55, rad = a * Math.PI / 180, len = (ty - y0) / Math.sin(rad) + 34;
  const ex = m === 'iv' ? x + (ty - y0) / Math.tan(rad) : a === 90 ? x : x + (ty - y0) / Math.tan(rad), sx = ex - Math.cos(rad) * len, sy = ty - Math.sin(rad) * len;
  return `<svg class="de-depth" viewBox="0 0 120 112" role="img" aria-label="${m === 'im' ? 'İğne kasa 90 derece girer' : m === 'iv' ? 'Kateter vene yatık açıyla girer' : 'İğne deri altı yağa ' + a + ' derece girer'}"><g clip-path="inset(0 round 10px)"><rect x="0" y="${y0}" width="120" height="8" fill="#e2a988"/><rect x="0" y="${yf}" width="120" height="${fat}" fill="#f6d98b"/><rect x="0" y="${ym}" width="120" height="${112 - ym}" fill="#b4564c"/>${m === 'iv' ? `<rect x="0" y="${yf + 8}" width="120" height="11" fill="#3f6fd8"/>` : ''}</g>
    <line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ty}" stroke="#1d2b33" stroke-width="4.4" stroke-linecap="round" opacity=".25"/><line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ty}" stroke="#f4f8fa" stroke-width="2.6" stroke-linecap="round"/><line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ty}" stroke="#52636d" stroke-width="1" stroke-linecap="round"/>
    ${m === 'iv' ? '' : `<text x="5" y="${yf + fat - 5}" class="de-tx">yağ</text>`}<text x="5" y="106" class="de-tx w">kas</text>${m === 'iv' ? `<text x="5" y="${yf + 17}" class="de-tx w">ven</text>` : ''}</svg>`;
}
Object.assign(ACT, {
  'de-mode': (el) => { DE.mode = el.dataset.v; deUpdate(true); dePaint(false); },
  'de-age': (el) => { DE.age = el.dataset.v; if (deKid(DE.age)) DE.build = 'n'; deUpdate(true); dePaint(false); },
  'de-use': (el) => { DE.use[DE.mode] = el.dataset.v; deUpdate(true); dePaint(false); },
  'de-build': (el) => { DE.build = el.dataset.v; deUpdate(false); dePaint(false); },
  'de-sel': (el) => { DE.sel = el.dataset.v; deSide(); dePaint(true); },
  'de-turn': () => { if (DE.v) DE.v.turn(); },
  'de-full': () => { if (DE.v) DE.v.full(); },
  'de-layers': (el) => {
    const b = $('#deLay'); b.hidden = !b.hidden; el.setAttribute('aria-expanded', String(!b.hidden));
    if (!b.hidden) setHTML(b, html`${[['skin', 'Deri'], ['mus', 'Kas'], ['bone', 'Kemik'], ['art', 'Atardamar'], ['nrv', 'Sinir']].map(([k, n]) => html`<label><input type="checkbox" data-change="de-layer" data-k="${k}" ${DE.layers[k] ? 'checked' : ''}><i class="de-l-${k}"></i>${n}</label>`)}`);
  },
});
CHANGE['de-layer'] = (el) => { DE.layers[el.dataset.k] = el.checked; dePaint(null); };
/** fly: true seçilen bölgeye git · false tüm vücut · null yalnız boya */
function dePaint(fly) { if (DE.v) DE.v.paint(fly); }

/* ================= 3B görünüm ================= */
/** Deri noktası kolda mı (0–1): kol gövdeye omuzda bağlanır */
function deArm(x, y) {
  const cut = Math.max(.163, .2 - Math.max(0, y - .87) * .145); // parmak ile uyluk arasındaki boşluktan geçer
  return y > 1.25 ? deSm(.125, .185, -x) * (1 - deSm(1.36, 1.46, y) * .35) : deSm(cut - .0015, cut + .0015, -x);
}
const deSm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const DE_VEIN = (g) => !['skin', 'nail', 'eye', 'iris', 'mus', 'del', 'vg', 'vl', 'rf', 'bone', 'art', 'nrv'].includes(g);
/** Sıkıştırılmış model dosyası: başlık (JSON) + ikili veri */
function deBin(b64) {
  const b = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer, hl = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, hl)));
  return { h, idx: (p, n) => new Uint16Array(b, 4 + hl + p, n), by: (p, n) => new Uint8Array(b, 4 + hl + p, n), pos: (p, n) => { const q = new Uint16Array(b, 4 + hl + p, n * 3), o = new Float32Array(n * 3); for (let i = 0; i < o.length; i++) o[i] = q[i] / 65535 * h.sc + h.lo[i % 3]; return o; } };
}
function deView(box) {
  const T = window.THREE, ren = new T.WebGLRenderer({ antialias: true, alpha: true });
  ren.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const cv = ren.domElement; cv.className = 'de-cv'; box.prepend(cv);
  const cam = new T.PerspectiveCamera(22, 1, .02, 20), sc = new T.Scene(), piv = new T.Group(), R = new T.Group(), L = new T.Group();
  L.scale.x = -1; piv.add(R, L); sc.add(piv);
  const COL = { skin: '#e8b899', nail: '#f3d3c4', eye: '#efe9e2', iris: '#5b4030', mus: '#a5564c', del: '#a5564c', vg: '#a5564c', vl: '#a5564c', rf: '#a5564c', bone: '#e6dcc2', art: '#ff4b3e', nrv: '#ffe35c' };
  const NP = 6, col = (c) => new T.Color(c).convertLinearToSRGB();
  const vs = 'attribute vec3 o;attribute float aw;uniform float th,pu;uniform vec2 r0,r1,r2;varying vec3 n,e,q;varying float w;void main(){q=o;w=aw;float k=(o.y>r0.x&&o.y<r0.y)||(o.y>r1.x&&o.y<r1.y)||(o.y>r2.x&&o.y<r2.y)?1.7:1.;vec4 p=modelViewMatrix*vec4(position+normal*th*k,1.);p.z+=pu;e=-p.xyz;n=normalMatrix*normal;gl_Position=projectionMatrix*p;}';
  // Bölge: erişkin deri koordinatında dışbükey çokgen (pl: kenarlar). Aynı deri noktası her yaşta aynı koordinatı taşır.
  const fs = `uniform vec3 col,c0,c1,c2,pc[${NP}],pn[${NP}],pu1[${NP}],pv[${NP}],pl[${NP * 4}];uniform vec4 pp[${NP}];uniform float pa[${NP}];uniform vec2 r0,r1,r2;uniform float al,rim,sk,nav,ah;varying vec3 n,e,q;varying float w;
    void main(){vec3 N=normalize(n),E=normalize(e);if(dot(N,E)<0.)N=-N;vec3 c=col;float A=al;if(sk>.5&&(ah>1.5?w<.5:ah>.5&&w>.45))discard;
    if(q.y>r0.x&&q.y<r0.y)c=c0;if(q.y>r1.x&&q.y<r1.y)c=c1;if(q.y>r2.x&&q.y<r2.y)c=c2;
    vec3 K=normalize(vec3(-.35,.6,.9));float d=max(dot(N,K),0.),f=1.-abs(dot(N,E)),s=pow(max(dot(N,normalize(E+K)),0.),40.),gl=0.;A=mix(al,1.,rim*f*f*(1.-al));
    if(sk>.5)for(int i=0;i<${NP};i++){if(pp[i].w<=0.||abs(w-pa[i])>.55)continue;vec3 v=q-pp[i].xyz;if(dot(v,pn[i])<-.075)continue;vec2 t=vec2(dot(v,pu1[i]),dot(v,pv[i]));
      float g=-1.;for(int j=0;j<4;j++){vec3 h=pl[i*4+j];g=max(g,dot(t,h.xy)-h.z);}
      if(nav>.5)g=max(g,.05-length(vec2(q.x,q.y-1.018)));
      float m=1.-smoothstep(-.0012,.0012,g),ring=m*smoothstep(-.0062,-.0042,g);c=mix(c,pc[i],m*.5+ring*.5);A=max(A,m*.6+ring*.4);gl=max(gl,ring);}
    c=c*(.42+.68*d)+s*.16+gl*.08;gl_FragColor=vec4(pow(c,vec3(1./1.1)),A);}`;
  /* veri */
  const D = deBin(window.KX_ATLAS3D), M = {}, all = [];
  for (const h of D.h.g) {
    const o = D.pos(h.p, h.n), g = new T.BufferGeometry(), skin = h.g === 'skin', flesh = skin || h.g === 'nail';
    g.setAttribute('o', new T.BufferAttribute(o, 3)); g.setAttribute('position', new T.BufferAttribute(o.slice(), 3));
const aw = new Float32Array(h.n); if (skin) for (let i = 0; i < h.n; i++) aw[i] = deArm(o[i * 3], o[i * 3 + 1]); g.setAttribute('aw', new T.BufferAttribute(aw, 1));
    g.setIndex(new T.BufferAttribute(D.idx(h.i, h.m).slice(), 1));
    const V3 = (n) => ({ value: Array.from({ length: n }, () => new T.Vector3()) });
    const u = { al: { value: 1 }, rim: { value: 0 }, sk: { value: skin ? 1 : 0 }, ah: { value: 0 }, th: { value: 0 }, pu: { value: 0 }, nav: { value: 0 }, col: { value: col(COL[h.g] || '#8296c4') }, pp: { value: Array.from({ length: NP }, () => new T.Vector4()) }, pn: V3(NP), pu1: V3(NP), pv: V3(NP), pl: V3(NP * 4), pa: { value: new Array(NP).fill(0) }, pc: { value: Array.from({ length: NP }, () => new T.Color()) } };
    for (const i of [0, 1, 2]) { u['c' + i] = { value: new T.Color() }; u['r' + i] = { value: new T.Vector2(9, 9) }; }
    const m = new T.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, side: T.DoubleSide, transparent: flesh });
    const it = { g: h.g, n: h.n, arm: h.arm || h.g === 'del' ? 1 : 0, vein: DE_VEIN(h.g), geo: g, o, u, m, skin, flesh, aw, meshes: [] };
    for (const P of h.mid ? [R] : [R, L]) { const x = new T.Mesh(g, m); x.frustumCulled = false; x.renderOrder = flesh ? 5 : 0; P.add(x); it.meshes.push(x); }
    (M[h.g] = M[h.g] || []).push(it); all.push(it);
  }
  const SK = M.skin[0], ix = SK.geo.index.array, nF = ix.length / 3;
  /* işaret yerleri: deri üçgeninde bir nokta (erişkinde bulunur, her yaşta aynı yerde kalır) */
  const V = (a, i) => new T.Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]), tri = new T.Triangle(), tmp = new T.Vector3();
  const onSkin = (p, arm) => {
    let bd = 9, r = null;
    for (let f = 0; f < nF; f++) {
      const a = ix[f * 3], b = ix[f * 3 + 1], c = ix[f * 3 + 2], o = SK.o; if (Math.abs(o[a * 3 + 1] - p.y) > .06 || Math.abs(o[a * 3] - p.x) > .09) continue;
      if (arm !== undefined && Math.abs(SK.aw[a] - arm) > .5) continue;
      tri.set(V(o, a), V(o, b), V(o, c)); tri.closestPointToPoint(p, tmp); const d = tmp.distanceToSquared(p); if (d < bd) { bd = d; const w = new T.Vector3(); tri.getBarycoord(tmp, w); r = { i: [a, b, c], w: [w.x, w.y, w.z], a0: tri.getArea() }; }
    }
    return r;
  };
  const PT = {}, ZN = {};
  for (const k in DE_SITES) {
    const z = DE_SITES[k];
    if (z.m === 'iv') {
      const it = M[z.g][0], o = it.o; let s = [0, 0, 0], n = 0, h = .012;
      while (!n && h < .2) { for (let i = 0; i < o.length; i += 3) if (Math.abs(o[i + 1] - z.c) < h) { s[0] += o[i]; s[1] += o[i + 1]; s[2] += o[i + 2]; n++; } h *= 1.6; }
      const c = new T.Vector3(s[0] / n, s[1] / n, s[2] / n); let b = 0, bd = 9; for (let i = 0; i < o.length; i += 3) { const d = (o[i] - c.x) ** 2 + (o[i + 1] - c.y) ** 2 + (o[i + 2] - c.z) ** 2; if (d < bd) { bd = d; b = i / 3; } }
      PT[k] = onSkin(V(o, b));
    } else {
      PT[k] = onSkin(new T.Vector3(...z.p), z.arm ? 1 : 0);
      const n = new T.Vector3(...z.d).normalize(), v = new T.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(), u = new T.Vector3().crossVectors(v, n), c = z.q.reduce((s, p) => s.add(new T.Vector3(...p)), new T.Vector3()).divideScalar(z.q.length);
      const Q = z.q.map((p) => { const d = new T.Vector3(...p).sub(c); return [d.dot(u), d.dot(v)]; }).sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
      const pl = Q.map((a, i) => { const b = Q[(i + 1) % Q.length], x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y); return new T.Vector3(x / l, y / l, (x * a[0] + y * a[1]) / l + .004); }); while (pl.length < 4) pl.push(pl[0]);
      // derinlik sınırı işaret noktasına göre
      ZN[k] = { n, u, v, c, pl };
    }
  }
  const Hh = 1.744; all.forEach((x) => {
    x.geo.computeVertexNormals(); if (!x.vein) return;
    // Damar kalınlaştırma yönü: kaynakta bazı parçaların üçgen sırası ters; her parçada hacmin işareti söyler
    const o = x.o, t = x.geo.index.array, nm = x.geo.attributes.normal.array, pr = Int32Array.from({ length: x.n }, (_, i) => i), vol = new Float64Array(x.n);
    const fd = (i) => { while (pr[i] !== i) i = pr[i] = pr[pr[i]]; return i; };
    for (let i = 0; i < t.length; i += 3) { pr[fd(t[i])] = fd(t[i + 1]); pr[fd(t[i + 1])] = fd(t[i + 2]); }
    for (let i = 0; i < t.length; i += 3) { const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3, r = fd(t[i]) * 3, A = [0, 1, 2].map((q) => o[a + q] - o[r + q]), B = [0, 1, 2].map((q) => o[b + q] - o[r + q]), C = [0, 1, 2].map((q) => o[c + q] - o[r + q]); vol[r / 3] += A[0] * (B[1] * C[2] - B[2] * C[1]) + A[1] * (B[2] * C[0] - B[0] * C[2]) + A[2] * (B[0] * C[1] - B[1] * C[0]); }
    for (let i = 0; i < x.n; i++) if (vol[fd(i)] < 0) for (let q = 0; q < 3; q++) nm[i * 3 + q] *= -1;
  });
  const mixV = (k, a) => { const p = PT[k], v = new T.Vector3(); for (let j = 0; j < 3; j++) v.addScaledVector(V(a, p.i[j]), p.w[j]); return v; };
  const pt = (k) => mixV(k, SK.geo.attributes.position.array), nr = (k) => mixV(k, SK.geo.attributes.normal.array).normalize();

  /* kamera */
  const cur = { yaw: .35, pit: 0, d: 5, cx: 0, cy: .87, cz: 0 }, to = { ...cur }; let raf = 0, dead = false;
  const mk = document.createElement('div'); mk.className = 'de-mks'; box.appendChild(mk);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fit = () => { const a = Math.max(.2, box.clientWidth / Math.max(1, box.clientHeight)), t = Math.tan(cam.fov * Math.PI / 360); return Math.max(Hh * .56 / t, Hh * .3 / t / a); };
  const draw = () => {
    raf = 0; if (dead) return; if (!box.isConnected) { api3.dispose(); return; }
    let mv = 0; for (const k in cur) { const d = to[k] - cur[k]; if (Math.abs(d) > .0004 && !still) { cur[k] += d * .17; mv = 1; } else cur[k] = to[k]; }
    const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    cam.aspect = w / h; cam.position.set(0, 0, cur.d); cam.near = cur.d * .05; cam.far = cur.d * 4 + 3; cam.updateProjectionMatrix();
    piv.rotation.set(cur.pit, cur.yaw, 0); piv.position.set(0, 0, 0); piv.updateMatrixWorld(true);
    const c = new T.Vector3(cur.cx, cur.cy, cur.cz).applyEuler(piv.rotation); piv.position.copy(c.negate()); piv.updateMatrixWorld(true);
    ren.render(sc, cam);
    /* etiketler: nokta tam yerinde durur, numara yana alınır ve çizgiyle bağlanır */
    const midX = (() => { const v = piv.localToWorld(new T.Vector3(0, cur.cy, 0)).project(cam); return (v.x + 1) / 2 * w; })();
    const it = [...mk.children].filter((b) => { const h = part && (part === 2) !== armSite(b.dataset.k); b.hidden = h; return !h; }).map((b) => {
      const k = b.dataset.k, P0 = piv.localToWorld(pt(k)), N0 = nr(k).applyEuler(piv.rotation), back = N0.dot(cam.position.clone().sub(P0).normalize()) < -.05;
      P0.project(cam); return { b, k, back, x: (P0.x + 1) / 2 * w, y: (1 - P0.y) / 2 * h };
    });
    const gap = w < 560 ? 28 : 30, off = w < 560 ? 30 : 44;
    for (const sd of [-1, 1]) {
      const g = it.filter((q) => (q.x < midX ? -1 : 1) === sd).sort((a, b) => a.y - b.y);
      g.forEach((q, i) => { q.sd = sd; q.ly = i ? Math.max(q.y, g[i - 1].ly + gap) : q.y; });
      for (let t = 0; t < 12; t++) for (let i = 0; i < g.length; i++) { const a = g[i], p = g[i - 1], n = g[i + 1]; a.ly += (a.y - a.ly) * .3; if (p && a.ly - p.ly < gap) { const d = (gap - a.ly + p.ly) / 2; a.ly += d; p.ly -= d; } if (n && n.ly - a.ly < gap) { const d = (gap - n.ly + a.ly) / 2; n.ly += d; a.ly -= d; } }
    }
    for (const q of it) {
      const lx = Math.max(20, Math.min(w - 20, q.x + q.sd * off)), ly = Math.max(18, Math.min(h - 18, q.ly)), dx = lx - q.x, dy = ly - q.y, st = q.b.style;
      st.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`; st.setProperty('--bx', dx.toFixed(1) + 'px'); st.setProperty('--by', dy.toFixed(1) + 'px'); st.setProperty('--ln', Math.hypot(dx, dy).toFixed(1) + 'px'); st.setProperty('--an', Math.atan2(dy, dx).toFixed(3) + 'rad');
      const sp = q.b.lastElementChild; q.w = q.w || sp.offsetWidth; sp.style.visibility = (q.sd < 0 ? lx - q.w - 18 < 4 : lx + q.w + 18 > w - 76) ? 'hidden' : ''; q.b.classList.toggle('l', q.sd < 0); q.b.classList.toggle('back', q.back && q.k !== DE.sel); st.visibility = q.x < -5 || q.x > w + 5 || q.y < -5 || q.y > h + 5 ? 'hidden' : 'visible';
    }
    if (mv) ask();
  };
  const ask = () => { raf = raf || requestAnimationFrame(draw); };
  const turnTo = (y) => { while (y - cur.yaw > Math.PI) y -= 2 * Math.PI; while (y - cur.yaw < -Math.PI) y += 2 * Math.PI; to.yaw = y; };
  // İlk kol sürümündeki gibi: bakılan bölge ayrılır. 0 tüm vücut · 1 kol dışı · 2 yalnız kol
  const armSite = (k) => (DE_SITES[k].m === 'iv' ? ['sef', 'baz', 'mav', 'dvn', 'mcv', 'sefu', 'bazu'].includes(k) : !!DE_SITES[k].arm);
  let part = 0;
  const only = (p) => { part = p; L.visible = p !== 2; all.forEach((x) => { x.u.ah.value = p; x.meshes.forEach((q) => { q.visible = x.vis && (!p || x.skin || (p === 2) === !!x.arm); }); }); };
  const full = () => { only(0); to.d = fit(); to.cx = to.cz = 0; to.cy = Hh * .5; to.pit = 0; };
  const look = (k) => { const z = DE_SITES[k], n = z.d ? new T.Vector3(...z.d).normalize() : nr(k); turnTo(-Math.atan2(n.x, n.z) + (z.m === 'im' ? .2 : 0)); return n; };
  const fly = (k) => { only(armSite(k) ? 2 : 1); const p = pt(k), n = look(k), z = DE_SITES[k]; to.pit = Math.max(-.15, Math.min(.4, n.y * .6)); to.cx = p.x; to.cy = p.y; to.cz = p.z; to.d = z.m === 'iv' && !['sefu', 'bazu', 'ej', 'tmp'].includes(k) ? .95 : z.arm ? 1.1 : 1.5; };
  /** Bölgenin tamamı: kol, bacak, gövde ya da baş–boyun */
  const area = (k) => { const a = armSite(k); only(a ? 2 : 1); look(k); const p = pt(k), t = Math.tan(cam.fov * Math.PI / 360), as = Math.max(.2, box.clientWidth / Math.max(1, box.clientHeight)); to.pit = 0;
    const [cx, cy, h, w] = a ? [-.23, 1.08, .76, .34] : p.y > 1.4 ? [0, 1.52, .5, .5] : p.y > .88 ? [p.x * .5, p.y, .72, .5] : p.y > .3 ? [-.09, .66, .8, .42] : [-.06, .2, .48, .34];
    to.cx = cx; to.cy = cy; to.cz = a ? .03 : p.y > .88 ? 0 : p.z * .5; to.d = Math.max(h * .54 / t, w * .56 / t / as); };

  const paint = (go) => {
    const m = DE.mode, ly = DE.layers;
    for (const it of all) {
      for (const i of [0, 1, 2]) it.u['r' + i].value.set(9, 9);
      if (it.vein) { it.u.th.value = m === 'iv' ? .0008 : 0; it.u.pu.value = m === 'iv' ? .008 : 0; }
      it.vis = it.vein ? true : it.flesh ? ly.skin : ['del', 'vg', 'vl', 'rf'].includes(it.g) ? ly.mus : it.g === 'eye' || it.g === 'iris' ? true : ly[it.g];
      if (it.flesh) { const al = m === 'sc' ? .62 : .24; it.u.al.value = al; it.u.rim.value = .55; it.m.depthWrite = al > .5; it.u.pp.value.forEach((v) => { v.w = 0; }); }
      if (COL[it.g]) it.u.col.value = col(COL[it.g]);
    }
    only(part);
    const cn = {}, U = SK.u; let j = 0; U.nav.value = m === 'sc' ? 1 : 0;
    [...DE.rows].reverse().forEach((r) => {
      const z = DE_SITES[r.k], c = col(DE_ST[r.st][2]);
      if (z.m === 'iv') { const u = M[z.g][0].u, q = cn[z.g] || 0; if (q < 3) { u['r' + q].value.set(z.y[0], z.y[1]); u['c' + q].value.copy(c); cn[z.g] = q + 1; } return; }
      if (z.g) M[z.g].forEach((it) => { it.u.col.value = c.clone().lerp(col(COL.mus), .35); });
      if (j < NP) { const q = ZN[r.k]; U.pp.value[j].set(q.c.x, q.c.y, q.c.z, 1); U.pn.value[j].copy(q.n); U.pu1.value[j].copy(q.u); U.pv.value[j].copy(q.v); q.pl.forEach((l, i) => U.pl.value[j * 4 + i].copy(l)); U.pa.value[j] = z.arm ? 1 : 0; U.pc.value[j].copy(c); j++; }
    });
    let n = 0;
    setHTML(mk, html`${DE.rows.map((r) => html`<button type="button" class="de-mk ${r.k === DE.sel ? 'on' : ''}" data-act="de-sel" data-v="${r.k}" data-k="${r.k}" aria-label="${DE_SITES[r.k].n}"><s></s><i class="de-${DE_ST[r.st][1]}">${r.st ? ++n : '×'}</i><em class="de-${DE_ST[r.st][1]}"></em><span>${DE_SITES[r.k].n}</span></button>`)}`);
    const ag = DE_AGES.find((x) => x.k === DE.age);
    setHTML($('#deModel'), html`<b>${ag.n}</b>${deKid(DE.age) || DE.age === 'co' ? html`<span>Değerler yaşa göre · model erişkin</span>` : ''}`);
    if (go === true) fly(DE.sel); else if (go === false && DE.sel) { area(DE.sel); if (cur.d === 5) Object.assign(cur, to); }
    ask();
  };

  /* dokunma: tek parmak çevirir, iki parmak yakınlaştırır */
  const ps = new Map(); let pd = 0;
  const lim = (d) => Math.min(fit() * 1.05, Math.max(.4, d));
  cv.addEventListener('pointerdown', (e) => { ps.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); pd = 0; });
  cv.addEventListener('pointermove', (e) => {
    const p = ps.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ps.set(e.pointerId, [e.clientX, e.clientY]);
    if (ps.size === 1) { to.yaw += dx * .009; cur.yaw = to.yaw; if (e.pointerType === 'mouse' || to.d < fit() * .9) { to.cy = Math.max(0, Math.min(Hh, to.cy + dy * cur.d * .00075)); cur.cy = to.cy; } } else if (ps.size === 2) {
      const [a, b] = [...ps.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd) { to.d = lim(to.d * pd / d); cur.d = to.d; } pd = d; to.cy = Math.max(0, Math.min(Hh, to.cy + dy / 2 * cur.d * .00075)); cur.cy = to.cy;
    }
    ask();
  });
  const up = (e) => { ps.delete(e.pointerId); pd = 0; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); to.d = lim(to.d * (e.deltaY > 0 ? 1.12 : .89)); if (to.d > fit() * .95) { to.cx = to.cz = 0; } ask(); }, { passive: false });
  const size = () => { if (box.clientWidth) { ren.setSize(box.clientWidth, box.clientHeight, false); ask(); } }, ro = new ResizeObserver(size); ro.observe(box); size();
  const api3 = {
    look: (y) => { turnTo(y); ask(); },
    paint, full: () => { full(); ask(); }, turn: () => { to.yaw += Math.PI; full(); ask(); }, get cur() { return cur; },
    dispose: () => { if (dead) return; dead = true; ro.disconnect(); all.forEach((x) => { x.geo.dispose(); x.m.dispose(); }); ren.dispose(); if (ren.forceContextLoss) ren.forceContextLoss(); if (DE.v === api3) DE.v = null; },
  };
  return api3;
}
