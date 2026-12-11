// Hesaplayıcılar: her hesaplayıcının formülünü bilinen değerlerle sınar (tarayıcısız). Çalıştırma: node nobetmed-dev/test-hesap.mjs
// Beklenen değerler kaynak makale / elle bağımsız hesaptan alınmıştır; tolerans gösterilen basamak kadardır.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'nobetmed', 'assets', 'js');
const src = fs.readFileSync(path.join(root, 'klinik-hesap.js'), 'utf8');
const kx = fs.readFileSync(path.join(root, 'klinik.js'), 'utf8');
const fmt = kx.match(/function kxFmt\(x, d = 2\) \{[\s\S]*?\n\}/)[0];
const store = {};
const ctx = {
  ACT: {}, CHANGE: {}, FORMS: {}, html: () => '', icon: () => '', $: () => null, setHTML: () => {}, toast: () => {},
  localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
  formData: (o) => o, console,
};
vm.createContext(ctx);
vm.runInContext(fmt + '\n' + src + '\nthis.KH_CALCS = KH_CALCS; this.KH_BY = KH_BY; this.khRead = khRead; this.khFind = khFind;', ctx);
const { KH_BY, KH_CALCS, khRead } = ctx;

let fail = 0, n = 0;
const used = new Set();
function t(key, raw, want) {
  n++; used.add(key);
  const c = KH_BY[key];
  if (!c) { fail++; console.log('✗ yok:', key); return; }
  // Seçim alanında değer verilmediyse ilk seçenek (ekrandaki varsayılan)
  const full = {};
  for (const f of c.f) {
    if (f.t === 's') full[f.id] = raw[f.id] ?? (f.def && f.def !== 'today' ? f.def : f.opts[0][0]);
    else if (f.t === 'c') full[f.id] = !!raw[f.id];
    else if (f.t === 'u') { full[f.id] = raw[f.id] ?? ''; full[f.id + '_u'] = raw[f.id + '_u'] ?? 'ure'; }
    else full[f.id] = raw[f.id] ?? (f.def && f.def !== 'today' ? f.def : '');
  }
  let r, err = null;
  try {
    const { v, missing } = khRead(c, full);
    if (missing.length) throw new Error('eksik: ' + missing.join(', '));
    r = c.calc(v);
  } catch (e) { err = e.message; }
  const bad = [];
  if (want.err) { if (!err || !err.includes(want.err)) bad.push('hata bekleniyordu: ' + want.err + ' · gelen: ' + (err || JSON.stringify(r && r.v))); }
  else if (err) bad.push('hata: ' + err);
  else {
    if (want.v !== undefined && String(r.v) !== String(want.v)) bad.push(`değer ${r.v} ≠ ${want.v}`);
    if (want.band && r.band !== want.band) bad.push(`band ${r.band} ≠ ${want.band}`);
    if (want.txt && !String(r.txt).includes(want.txt)) bad.push(`metin “${r.txt}” içinde “${want.txt}” yok`);
    for (const [l, x] of want.rows || []) { const row = (r.rows || []).find((q) => q[0].includes(l)); if (!row || !String(row[1]).includes(x)) bad.push(`satır ${l}: ${row ? row[1] : 'yok'} ≠ ${x}`); }
  }
  if (bad.length) { fail++; console.log('✗', key, JSON.stringify(raw), '→', bad.join(' | ')); }
}

/* Hemodinami */
t('map', { sbp: '120', dbp: '80' }, { v: '93', band: 'ok' });
t('map', { sbp: '80', dbp: '45' }, { v: '57', band: 'danger' });
t('map', { sbp: '80', dbp: '90' }, { err: 'Diyastolik' });
t('shockindex', { hr: '110', sbp: '100' }, { v: '1,1', band: 'danger' });
t('shockindex', { hr: '70', sbp: '120', age: '70' }, { v: '0,58', band: 'ok', rows: [['Yaşla', '40,8']] });
/* Solunum */
t('pfratio', { pao2: '80', fio2: '40' }, { v: '200', band: 'danger', txt: '101–200' });
t('pfratio', { pao2: '60', fio2: '0,6' }, { v: '100', txt: 'ağır' });
t('pfratio', { pao2: '90', fio2: '0,21' }, { v: '429', band: 'ok' });
t('pfratio', { pao2: '90', fio2: '0,1' }, { err: 'FiO₂' });
t('aa_gradient', { pao2: '90', paco2: '40', fio2: '21', age: '40' }, { v: '10', band: 'ok', rows: [['Alveoler', '100'], ['Yaşa göre', '14']] });
t('oxygenation_index', { fio2: '0,6', paw: '15', pao2: '60' }, { v: '15', txt: 'orta' });
t('rox', { spo2: '95', fio2: '0,4', rr: '25' }, { v: '9,5', band: 'ok' });
t('rox', { spo2: '88', fio2: '0,9', rr: '30' }, { v: '3,26', band: 'danger' });
t('pbw_tv', { sex: 'm', cm: '175', mlkg: '6' }, { v: '423', rows: [['PBW', '70,6']] });
t('pbw_tv', { sex: 'f', cm: '160', mlkg: '6' }, { v: '314' });
t('driving_pressure', { pplat: '28', peep: '10' }, { v: '18', band: 'danger' });
t('static_compliance', { vt: '450', pplat: '28', peep: '10' }, { v: '25', band: 'danger' });
t('rsbi', { rr: '30', vt: '300' }, { v: '100', band: 'ok' });
t('rsbi', { rr: '35', vt: '250' }, { v: '140', band: 'danger' });
/* Böbrek */
t('ckdepi2021', { scr: '1', age: '60', sex: 'm' }, { v: '86', txt: 'G2' });
t('ckdepi2021', { scr: '0,8', age: '50', sex: 'f' }, { v: '90', txt: 'G1' });
t('ckdepi2021', { scr: '2,5', age: '70', sex: 'm' }, { v: '27', txt: 'G4' });
t('ckdepi2021', { scr: '1', age: '60', sex: 'm', }, { v: '86' });
t('egfr_mdrd', { scr: '1', age: '60', sex: 'm' }, { v: '76' });
t('crcl', { age: '60', wt: '70', scr: '1', sex: 'm', w: 'actual' }, { v: '78' });
t('crcl', { age: '60', wt: '70', scr: '1', sex: 'f', w: 'actual' }, { v: '66' });
t('crcl', { age: '50', wt: '120', scr: '1', sex: 'm', cm: '175', w: 'auto' }, { v: '113', rows: [['Kullanılan', 'düzeltilmiş']] });
t('crcl', { age: '50', wt: '120', scr: '1', sex: 'm', w: 'ibw' }, { err: 'boy' });
t('schwartz_egfr', { cm: '120', scr: '0,5' }, { v: '99', band: 'ok' });
t('kdigo_aki', { base: '1', now: '2,2' }, { v: 'Evre 2', band: 'danger' });
t('kdigo_aki', { base: '1', now: '1,2', d48: '1' }, { v: 'Evre 1' });
t('kdigo_aki', { base: '1,5', now: '4,1' }, { v: 'Evre 3' });
t('kdigo_aki', { base: '1', now: '1,1', uo: '2' }, { v: 'Evre 2' });
t('kdigo_aki', { base: '1', now: '1,1' }, { v: 'ABH yok', band: 'ok' });
t('urine_output', { ml: '300', h: '8', wt: '75' }, { v: '0,5', band: 'ok' });
t('urine_output', { ml: '150', h: '8', wt: '75' }, { v: '0,25', band: 'danger' });
t('crrt_dose', { wt: '70', dial: '1000', pre: '500', post: '200', uf: '100' }, { v: '25,7', band: 'ok' });
t('crrt_dose', { wt: '70', dial: '1000', pre: '500', post: '200', uf: '100', qb: '150', hct: '30' }, { v: '23,8', rows: [['katsayısı', '0,93']] });
/* Asit-baz */
t('aniongap', { na: '140', cl: '100', hco3: '24' }, { v: '16', band: 'danger' });
t('aniongap', { na: '140', cl: '104', hco3: '24', alb: '2' }, { v: '17', rows: [['Ham', '12']] });
t('aniongap', { na: '140', cl: '106', hco3: '24', k: '4' }, { v: '10', band: 'ok', rows: [['K dahil', '14']] });
t('delta_ratio', { ag: '22', hco3: '14' }, { v: '1', band: 'ok' });
t('delta_ratio', { ag: '14', hco3: '14' }, { v: '0,2', txt: 'hiperkloremik' });
t('delta_ratio', { ag: '30', hco3: '20' }, { v: '4,5', txt: 'alkaloz' });
t('delta_ratio', { ag: '20', hco3: '26' }, { err: 'HCO₃ < 24' });
t('winters', { hco3: '12' }, { v: '24–28' });
t('winters', { hco3: '12', paco2: '35' }, { band: 'danger', txt: 'solunumsal asidoz' });
t('winters', { hco3: '12', paco2: '20' }, { band: 'warn', txt: 'alkaloz' });
t('corrected_na', { na: '130', glu: '600' }, { v: '142', rows: [['Katz', '138']] });
t('corrected_ca', { ca: '8', alb: '2' }, { v: '9,6', band: 'ok' });
t('serum_osm', { na: '140', glu: '180', urea: '28', urea_u: 'bun' }, { v: '300', band: 'danger' });
t('serum_osm', { na: '140', glu: '90', urea: '30', urea_u: 'ure' }, { v: '290', band: 'ok' });
t('osm_gap', { meas: '320', na: '140', glu: '180', urea: '28', urea_u: 'bun' }, { v: '20', band: 'danger' });
t('sodium_deficit', { na: '120', target: '128', wt: '70', age: '40', sex: 'm' }, { v: '336', band: 'info', rows: [['%3 NaCl', '655']] });
t('sodium_deficit', { na: '110', target: '122', wt: '70', age: '40', sex: 'm' }, { band: 'danger', txt: 'üst sınırı' });
t('sodium_deficit', { na: '120', target: '118', wt: '70', age: '40', sex: 'm' }, { err: 'Hedef' });
t('hypertonic_na', { na: '120', fluid: '513', wt: '70', age: '40', sex: 'm' }, { v: '+9,14' });
t('hypertonic_na', { na: '120', fluid: '513', wt: '70', age: '40', sex: 'm', want: '6' }, { rows: [['İstenen 6', '656']] });
t('hypertonic_na', { na: '150', fluid: '0', wt: '70', age: '70', sex: 'f' }, { v: '-4,62' });
t('free_water', { na: '160', target: '140', wt: '70', age: '40', sex: 'm' }, { v: '6', rows: [['En az süre', '48']] });
/* Sepsis / yoğun bakım */
t('qsofa', { rr: true, sbp: true }, { v: '2', band: 'danger' });
t('qsofa', { ms: true }, { v: '1', band: 'ok' });
t('sofa', { pf: '250', vent: '0', plt: '120', bili: '1,5', cv: '3', gcs: '13', cr: '2,5', uo: '9' }, { v: '10', rows: [['Solunum', '2'], ['Böbrek', '2']] });
t('sofa', { pf: '90', vent: '1', plt: '15', bili: '13', cv: '4', gcs: '5', cr: '1', uo: '4' }, { v: '24' });
t('sofa', { pf: '150', vent: '0', plt: '200', bili: '0,8', cv: '0', gcs: '15', cr: '0,9', uo: '9' }, { v: '2', rows: [['Solunum', '2']] });
t('news2', { rr: '22', spo2: '95', scale: '1', o2: '1', sbp: '105', hr: '115', cons: '0', t: '38,5' }, { v: '9', band: 'danger' });
t('news2', { rr: '16', spo2: '97', scale: '1', o2: '0', sbp: '120', hr: '70', cons: '0', t: '37' }, { v: '0', band: 'ok' });
t('news2', { rr: '16', spo2: '97', scale: '1', o2: '0', sbp: '120', hr: '70', cons: '3', t: '37' }, { v: '3', band: 'warn', txt: '3 puan' });
t('news2', { rr: '16', spo2: '90', scale: '2', o2: '0', sbp: '120', hr: '70', cons: '0', t: '37' }, { v: '0' });
t('news2', { rr: '16', spo2: '97', scale: '2', o2: '1', sbp: '120', hr: '70', cons: '0', t: '37' }, { v: '5' });
t('apache2', { age: '40', t: '37', map: '90', hr: '80', rr: '16', fio2: '0,21', pao2: '90', ph: '7,4', na: '140', k: '4', cr: '1', arf: '0', hct: '40', wbc: '8', gcs: '15', chr: '0' }, { v: '0' });
t('apache2', { age: '70', t: '39,5', map: '60', hr: '130', rr: '30', fio2: '0,6', pao2: '80', paco2: '40', ph: '7,28', na: '128', k: '3,2', cr: '2,2', arf: '1', hct: '28', wbc: '18', gcs: '12', chr: '5' }, { v: '37' });
t('apache2', { age: '40', t: '37', map: '90', hr: '80', rr: '16', fio2: '0,6', pao2: '90', ph: '7,4', na: '140', k: '2,95', cr: '1', arf: '0', hct: '40', wbc: '2,95', gcs: '15', chr: '0' }, { err: 'PaCO₂' });
t('apache2', { age: '40', t: '37', map: '90', hr: '80', rr: '16', fio2: '0,21', pao2: '90', ph: '7,4', na: '140', k: '2,95', cr: '1', arf: '0', hct: '40', wbc: '2,95', gcs: '15', chr: '0' }, { v: '4' });
/* Nöroloji */
t('gcs', { e: '4', vv: '5', m: '6' }, { v: '15', band: 'ok' });
t('gcs', { e: '2', vv: '2', m: '4' }, { v: '8', band: 'danger' });
t('gcs', { e: '3', vv: 'T', m: '5' }, { v: '8T' });
t('pediatric_gcs', { e: '4', vv: '5', m: '6' }, { v: '15' });
t('nihss', { n1a: '1', n4: '2', n5a: '3', n6a: '2', n9: '1', n10: '0n' }, { v: '9', band: 'danger', txt: 'orta' });
t('nihss', {}, { v: '0', band: 'ok' });
t('abcd2', { a: true, b: true, c: '2', d: '2', dm: true }, { v: '7', band: 'danger' });
t('abcd2', { a: true, c: '1', d: '1' }, { v: '3', band: 'ok' });
t('ich_score', { gcs: '1', ivh: true, age: true }, { v: '3', txt: '72' });
t('ich_score', { gcs: '1', ivh: true, age: true, a: '4', b: '3', c: '5' }, { v: '4', rows: [['ABC/2', '30']] });
t('cchr', { m1: true }, { v: 'BT gerekli', band: 'warn' });
t('cchr', { h5: true }, { v: 'BT gerekli', band: 'danger' });
t('cchr', {}, { v: 'BT gerekmez' });
t('cchr', { h1: true, ex: true }, { v: 'Uygulanmaz' });
t('mannitol', { wt: '70', dose: '0,5', conc: '20', min: '20' }, { v: '175', txt: '35 g' });
t('rass', { s: '-2' }, { v: '-2', band: 'warn' });
t('rass', { s: '0' }, { v: '0', band: 'ok' });
t('ramsay', { s: '2' }, { v: '2', band: 'ok' });
/* Kardiyoloji */
t('qtc', { qt: '400', hr: '75', sex: 'm' }, { v: '447', band: 'ok', rows: [['Fridericia', '431'], ['Framingham', '431'], ['Hodges', '426']] });
t('qtc', { qt: '400', hr: '110', sex: 'f' }, { v: '490', band: 'warn', rows: [['Bazett', '542']] });
t('chadsvasc', { htn: true, age: '1', dm: true, sex: 'f' }, { v: '3', band: 'danger', rows: [['VASc', '4']] });
t('chadsvasc', { sex: 'f' }, { v: '0', band: 'ok', rows: [['VASc', '1']] });
t('hasbled', { h: true, e: true, d: true }, { v: '3', band: 'danger' });
t('heart', { h: '2', e: '1', a: '2', r: '1', t: '0' }, { v: '6', band: 'warn' });
t('timi_uanstemi', { a: true, b: true, g: true }, { v: '3', txt: '13,2' });
t('timi_stemi', { age: '2', sbp: true }, { v: '5', txt: '12,4' });
t('timi_stemi', { age: '3', sbp: true, hr: true, k: true, w: true, ant: true }, { v: '12', txt: '35,9' });
/* Acil */
t('wells_pe', { a: true, c: true }, { v: '4,5', band: 'danger', rows: [['Üç', 'Orta']] });
t('wells_pe', { c: true, f: true }, { v: '2,5', band: 'warn' });
t('wells_dvt', { a: true, d: true, j: true }, { v: '0', band: 'ok', rows: [['Üç', 'Düşük']] });
t('wells_dvt', { a: true, d: true, e: true }, { v: '3', band: 'danger', rows: [['Üç', 'Yüksek']] });
t('pesi', { age: '70', male: true, hr: true }, { v: '100', txt: 'orta', rows: [['sPESI', '1']] });
t('pesi', { age: '50' }, { v: '50', rows: [['sPESI', '0']] });
t('curb65', { urea: '50', urea_u: 'ure', age: true }, { v: '2', band: 'warn' });
t('curb65', { urea: '15', urea_u: 'bun' }, { v: '0', band: 'ok' });
t('curb65', { urea: '7,5', urea_u: 'mmol', c: true, rr: true }, { v: '3', band: 'danger' });
t('mcisaac', { t: true, c: true, n: true, x: true, age: '1' }, { v: '5', band: 'danger' });
t('mcisaac', { t: true, age: '-1' }, { v: '0', band: 'ok' });
t('lrinec', { crp: '160', wbc: '20', hb: '12', na: '133', cr: '1,2', glu: '200' }, { v: '9', band: 'danger' });
t('nexus_cspine', {}, { v: 'Görüntüleme gerekmez' });
t('nexus_cspine', { d: true }, { v: 'Görüntüleme gerekli' });
t('canadian_cspine', { l2: true, rot: '1' }, { v: 'Görüntüleme gerekmez' });
t('canadian_cspine', { l2: true, rot: '0' }, { v: 'Görüntüleme gerekli' });
t('canadian_cspine', { rot: '1' }, { v: 'Görüntüleme gerekli' });
t('canadian_cspine', { h1: true, l2: true, rot: '1' }, { v: 'Görüntüleme gerekli' });
t('pecarn_head', { age: 'lt2', b2: true }, { v: 'Gözlem ya da BT' });
t('pecarn_head', { age: 'ge2', a2: true }, { v: 'BT önerilir', txt: '4,3' });
t('pecarn_head', { age: 'ge2' }, { v: 'BT önerilmez', txt: '0,05' });
t('alvarado', { a: true, b: true, c: true, d: true, e: true, f: true, g: true, h: true }, { v: '10' });
/* Karaciğer / GİS */
t('meld_na', { cr: '1,5', bili: '3', inr: '1,8', na: '130', hd: '0' }, { v: '25', rows: [['MELD', '21']] });
t('meld_na', { cr: '0,7', bili: '0,8', inr: '1', na: '140', hd: '0' }, { v: '6' });
t('meld_na', { cr: '1', bili: '1', inr: '1', na: '120', hd: '1' }, { v: '28' });
t('child_pugh', { bili: '2,5', alb: '3', inr: '1,5', asc: '2', enc: '1' }, { v: 'B', u: '(8 puan)', band: 'warn' });
t('child_pugh', { bili: '1', alb: '4', inr: '1', asc: '1', enc: '1' }, { v: 'A' });
t('gb_score', { urea: '30', urea_u: 'bun', hb: '11', sex: 'm', sbp: '95', hr: true }, { v: '10' });
t('gb_score', { urea: '20', urea_u: 'ure', hb: '13,5', sex: 'm', sbp: '120' }, { v: '0', band: 'ok' });
t('gb_score', { urea: '20', urea_u: 'ure', hb: '11', sex: 'f', sbp: '120' }, { v: '1', band: 'ok' });
t('aims65', { a: true, age: true }, { v: '2', txt: '5,3' });
t('fib4', { age: '50', ast: '40', alt: '36', plt: '200' }, { v: '1,67', band: 'warn' });
t('fib4', { age: '70', ast: '40', alt: '36', plt: '200' }, { v: '2,33', band: 'warn' });
t('fib4', { age: '70', ast: '30', alt: '36', plt: '250' }, { v: '1,4', band: 'ok' });
t('apri', { ast: '80', uln: '40', plt: '150' }, { v: '1,33', band: 'warn' });
t('apri', { ast: '120', uln: '40', plt: '100' }, { v: '3', txt: 'siroz' });
/* Hematoloji */
t('anc', { wbc: '5', neu: '60', band: '5' }, { v: '3.250', band: 'ok' });
t('anc', { wbc: '1,2', neu: '30' }, { v: '360', band: 'danger' });
t('corrected_retic', { ret: '3', hct: '30' }, { v: '1,33', band: 'warn', rows: [['Düzeltilmiş', '2']] });
t('isth_dic', { plt: '1', dd: '2', pt: '1', fib: '0' }, { v: '4', band: 'warn' });
t('isth_dic', { plt: '2', dd: '3', pt: '1', fib: '0' }, { v: '6', band: 'danger' });
t('pediatric_rbc', { wt: '10', ebv: '80', hct: '25', tgt: '35', phct: '60' }, { v: '133', txt: '13,3' });
/* Endokrin / farmakoloji / toksikoloji */
t('dka_check', { na: '135', cl: '100', hco3: '10', k: '3,2', glu: '450' }, { v: 'İnsülini ertele', rows: [['Anyon', '25']] });
t('dka_check', { na: '135', cl: '100', hco3: '10', k: '4,2', glu: '450' }, { v: 'İnsülin + K' });
t('dka_check', { na: '135', cl: '100', hco3: '10', k: '5,5', glu: '450', ph: '7,32', ket: '0,4' }, { v: 'K ekleme', rows: [['Düzelme', 'Evet']] });
t('homa_ir', { glu: '100', ins: '10' }, { v: '2,47', band: 'ok' });
t('steroid_equiv', { drug: '5p', dose: '50' }, { v: '50', rows: [['Deksametazon', '7,5 mg'], ['Metilprednizolon', '40 mg'], ['Hidrokortizon', '200 mg']] });
t('steroid_equiv', { drug: '0.75', dose: '4' }, { v: '26,67' });
t('acetaminophen_nac', { wt: '70', reg: '21', cap: '100' }, { v: '21.000', rows: [['1. torba', '10.500'], ['2. torba', '3.500'], ['3. torba', '7.000']] });
t('acetaminophen_nac', { wt: '130', reg: '21', cap: '100' }, { v: '30.000' });
t('acetaminophen_nac', { wt: '70', reg: 'snap', cap: '100' }, { rows: [['1. torba', '7.000'], ['2. torba', '14.000']] });
t('acetaminophen_nac', { wt: '70', reg: '21', cap: '100', h: '8', lvl: '100' }, { band: 'danger', rows: [['150 çizgisi', '75']] });
t('acetaminophen_nac', { wt: '70', reg: '21', cap: '100', h: '4', lvl: '120' }, { band: 'warn' });
t('acetaminophen_nac', { wt: '70', reg: '21', cap: '100', h: '4', lvl: '90' }, { band: 'ok' });
/* Sıvı / beslenme */
t('ivflow', { vol: '1000', h: '8', df: '20' }, { v: '125', txt: '42 damla' });
t('holliday_segar', { wt: '25' }, { v: '65', txt: '1.600' });
t('holliday_segar', { wt: '8' }, { v: '32', txt: '800' });
t('holliday_segar', { wt: '15' }, { v: '50', txt: '1.250' });
t('maintenance_adult', { wt: '70', mlkg: '25' }, { v: '73', txt: '1.750' });
t('parkland', { wt: '70', tbsa: '30', k: '4', el: '2' }, { v: '8.400', rows: [['İlk 8', '4.200'], ['Kalan 8', '700']] });
t('bmi', { wt: '70', cm: '175' }, { v: '22,9', band: 'ok' });
t('bmi', { wt: '120', cm: '170' }, { v: '41,5', txt: 'III' });
t('bsa', { wt: '70', cm: '175' }, { v: '1,84', txt: '1,85' });
t('ibw', { sex: 'f', cm: '165' }, { v: '57' });
t('ibw', { sex: 'm', cm: '180', wt: '110' }, { v: '75,1', rows: [['Düzeltilmiş', '89']] });
t('mifflin', { sex: 'm', wt: '70', cm: '175', age: '40', af: '1.2' }, { v: '1.599', txt: '1.919' });
t('mifflin', { sex: 'f', wt: '60', cm: '165', age: '30', af: '1.2' }, { v: '1.320' });
t('ldl', { tc: '200', hdl: '50', tg: '150' }, { v: '123', rows: [['Friedewald', '120']] });
t('ldl', { tc: '250', hdl: '40', tg: '450' }, { rows: [['Friedewald', 'Geçersiz']] });
/* Kadın doğum */
t('edd', { lmp: '2026-01-01', cyc: '28', on: '2026-03-12' }, { v: '8 Ekim 2026 Perşembe', txt: '10 hafta 0 gün' });
t('edd', { lmp: '2026-01-01', cyc: '35', on: '2026-03-12' }, { v: '15 Ekim 2026 Perşembe', txt: '9 hafta 0 gün' });
t('edd', { lmp: '2026-05-01', cyc: '28', on: '2026-03-12' }, { err: 'sonra' });
t('gestational_age', { edd: '2026-10-08', on: '2026-03-12' }, { v: '10 hafta 0 gün' });
t('bishop', { dil: '2', eff: '2', st: '2', con: '2', pos: '1' }, { v: '9', band: 'ok' });
/* Genel */
t('charlson', { age: '3', mi: true, dm: '2' }, { v: '6', txt: '%2' });
t('charlson', { age: '0' }, { v: '0', txt: '%98' });
t('cage', { c: true, g: true }, { v: '2', band: 'warn' });
t('fagerstrom', { a: '3', b: '1', c: '1', d: '2', e: '1', f: '1' }, { v: '9', band: 'danger' });
t('sample_size', { cl: '1.96', p: '50', e: '5', drop: '0' }, { v: '385' });
t('sample_size', { cl: '1.96', p: '50', e: '5', N: '1000', drop: '0' }, { v: '278' });
t('sample_size', { cl: '1.96', p: '50', e: '5', drop: '10' }, { v: '427' });
/* Sınır: yorum ekranda görünen yuvarlanmış değere göre */
t('map', { sbp: '84', dbp: '55' }, { v: '65', band: 'ok' });
t('pfratio', { pao2: '120,4', fio2: '0,4' }, { v: '301', band: 'ok' });
t('pfratio', { pao2: '120,1', fio2: '0,4' }, { v: '300', band: 'warn' });
/* Ortak doğrulama */
t('bmi', { wt: '70', cm: '1,75' }, { err: 'olağan aralığın dışında' });
t('ckdepi2021', { scr: '88', age: '60', sex: 'm' }, { err: 'birimini kontrol' });
t('serum_osm', { na: '140', glu: '90', urea: '900', urea_u: 'bun' }, { err: 'Üre / BUN' });
t('bmi', { wt: 'abc', cm: '170' }, { err: 'sayı olmalı' });
t('bmi', { wt: '70' }, { err: 'eksik' });

// Her hesaplayıcı en az bir kez sınanmalı
const untested = KH_CALCS.map((c) => c.key).filter((k) => !used.has(k));
if (untested.length) { fail++; console.log('✗ sınanmayan hesaplayıcı:', untested.join(', ')); }
// Paketlerdeki ve aramadaki anahtarlar geçerli olmalı
const packs = vm.runInContext('KH_PACKS', ctx);
for (const [nme, ks] of packs) for (const k of ks) if (!KH_BY[k]) { fail++; console.log('✗ paket', nme, 'bilinmeyen', k); }
for (const [q, k] of [['sofa', 'sofa'], ['egfr', 'ckdepi2021'], ['glasgow', 'gcs'], ['wells', 'wells_pe'], ['sodyum', 'corrected_na']]) {
  const c = ctx.khFind(q); n++;
  if (!c || c.key !== k) { fail++; console.log('✗ arama', q, '→', c && c.key, '≠', k); }
}
const keys = KH_CALCS.map((c) => c.key);
if (new Set(keys).size !== keys.length) { fail++; console.log('✗ yinelenen anahtar'); }
console.log(`${KH_CALCS.length} hesaplayıcı, ${n} denetim, ${fail} hata`);
process.exit(fail ? 1 : 0);
