<?php
/**
 * Klinik Araçlar (5.0.0) — Doz Hesaplama; 5.1.0 Hesaplayıcılar (skor ve formüller tarayıcıda; içerik = hesaplayıcıya kurum notu);
 * 5.2.0 Karar Rehberi (ilaç / akış / konu kayıtları: ne zaman, kaçının, hazırlama, uygulama, dikkat, izlem; kayda kurum notu ve kurum değişikliği).
 * 5.3.0 Akademi (eğitim videoları: alan › oynatma listesi › video; video YouTube bağlantısıdır, dosya saklanmaz; her düzey kendi alanını, listesini ve videosunu ekler).
 * 5.4.0 Doz Hesaplama hazır ilaçlar (data.pro: hazırlama seçenekleri + ilaç bilgi kartı; mcg/dk, mg/dk, ünite/dk; doz içe aktarma).
 * 5.5.0 Kan Gazı (yorum tarayıcıda; kg.ocr: sistem yöneticisi açarsa cihaz çıktısı fotoğrafından okuma, görüntü saklanmaz).
 * 5.6.0 Doz Hesaplama: ilaç başına doz önerileri (pro.doses), açılış hesabı (pro.start), tablet (pro.solid); mEq ve mL birimleri.
 *  - Hesaplamalar tarayıcıda yapılır; hasta bilgisi sunucuya gitmez, kaydedilmez.
 *  - İçerik (ör. ilaç hazırlama kayıtları) üç düzeyde tutulur: g genel (tüm hastaneler) | h hastane | t birim. Merkez veritabanında
 *    (kx_items) durur; bir birim kendi hastanesinin ve kendi biriminin kayıtlarını görür. Alt düzey bir üst kaydı “kurum değişikliği”
 *    olarak geçersiz kılabilir (base_id); kişi en yakın düzeyi görür, üst değer de yanında gösterilir.
 *  - Kim ekler: genel yalnız sistem yöneticisi; hastane düzeyi sistem yöneticisi ve onun yetkilendirdiği birimler (ör. eczane);
 *    birim düzeyi ayara göre (yalnız sistem yöneticisi | birim yöneticisi | birim yöneticisi + yayıncı). Ayarlar genel > hastane > birim.
 *  - Onay: açıksa (varsayılan) hastane / birim değişiklikleri sistem yöneticisi onaylayınca yayınlanır. Her yayın sürüm geçmişine yazılır.
 *  - Kullanım sayaçları (kx_usage): gün, hastane, birim, kişi ve araç başına açılış / hesaplama sayısı; yalnız sistem yöneticisi görür.
 */
declare(strict_types=1);

/** Araçlar: anahtar = modül anahtarı (NM_MODULES) */
const KX_TOOLS = ['doz' => 'Doz Hesaplama', 'hesap' => 'Hesaplayıcılar', 'karar' => 'Karar Rehberi', 'akademi' => 'Akademi', 'kangazi' => 'Kan Gazı', 'atlas' => 'Damar & Enjeksiyon'];
/** İçerik kaydı almayan araçlar (yalnız hesap / yorum) */
const KX_NO_ITEMS = ['kangazi', 'atlas'];
/** Akademi kayıt türleri: alan (ör. Yoğun bakım) › oynatma listesi › video */
const KX_AK_KINDS = ['area' => 'Alan', 'list' => 'Oynatma listesi', 'video' => 'Video'];
/** Karar Rehberi kaydının bölümleri: anahtar => başlık (her biri satır listesi) */
const KX_RB_SECTIONS = ['when' => 'Ne zaman', 'avoid' => 'Kaçının / kontrendikasyon', 'steps' => 'Akış adımları', 'admin' => 'Uygulama ve doz', 'prep' => 'Hazırlama',
    'dil' => 'Seyreltme / uyumlu sıvılar', 'mix' => 'Etkileşim / geçimsizlik', 'safety' => 'Dikkat', 'mon' => 'İzlem', 'antidote' => 'Antidot / geri çevirme'];
const KX_RB_TYPES = ['ilac' => 'İlaç', 'akis' => 'Akış', 'konu' => 'Konu'];
const KX_SCOPES = ['g' => 'Genel', 'h' => 'Hastane', 't' => 'Birim'];
const KX_RANK = ['g' => 0, 'h' => 1, 't' => 2];
const KX_AUTHORS = ['sa' => 'Yalnız sistem yöneticisi', 'admin' => 'Birim yöneticisi', 'editor' => 'Birim yöneticisi ve sorumlu'];
const KX_EVENTS = ['open', 'calc'];
const KX_UNITS = ['mg', 'mcg', 'g', 'unit', 'meq', 'ml'];
/** Tek doz önerilerinde uygulama yolları (istemcideki KX_ROUTES ile aynı) */
const KX_ROUTES = ['IV', 'IM', 'SC', 'IO', 'PO', 'IN', 'INH'];
const KX_DOSE_FORMATS = ['mcgkgmin' => 'mcg/kg/dk', 'mcgkgh' => 'mcg/kg/saat', 'mgkgmin' => 'mg/kg/dk', 'mgkgh' => 'mg/kg/saat', 'unitkgmin' => 'ünite/kg/dk',
    'unitkgh' => 'ünite/kg/saat', 'mcgmin' => 'mcg/dk', 'mgmin' => 'mg/dk', 'unitmin' => 'ünite/dk', 'mgh' => 'mg/saat', 'mcgh' => 'mcg/saat', 'unith' => 'ünite/saat',
    'meqh' => 'mEq/saat', 'meqkgh' => 'mEq/kg/saat', 'mlh' => 'mL/saat', 'mlkgh' => 'mL/kg/saat', 'mlkgmin' => 'mL/kg/dk', 'mgkg' => 'mg/kg (tek doz)', 'mcgkg' => 'mcg/kg (tek doz)', 'mg' => 'mg (sabit doz)'];

/* ---------------- Bağlam ve ayarlar ---------------- */

/** İçerik ve sayaçlar merkez veritabanını kullanır (çok birimli kurulum) */
function kx_on(): bool { return nm_multi(); }

function kx_tool(): string
{
    $tool = s('tool', 20);
    if (!isset(KX_TOOLS[$tool])) fail('Araç bulunamadı.', 404);
    return $tool;
}

/** Aracı kullanabilen kişi ve birimi */
function kx_need(string $tool): array
{
    $me = need_user();
    if (!nm_mod_on($tool)) fail('“' . KX_TOOLS[$tool] . '” bu birimde kapalı.', 403);
    if (user_perm($me, $tool) === 'off') fail('“' . KX_TOOLS[$tool] . '” için yetkiniz yok. Birim yöneticinize başvurun.', 403);
    $t = nm_tenant();
    return [$me, $t];
}

function kx_is_sa(array $me): bool { return !empty($me['sa_virtual']); }

/** Ayar: birim > hastane > genel; yoksa $def */
function kx_cfg(string $tool, string $k, array $t, string $def): string
{
    $tid = (int)($t['id'] ?? 0); $hid = (int)($t['hospital_id'] ?? 0);
    $rows = m_all("SELECT scope, v FROM kx_cfg WHERE tool = ? AND k = ? AND ((scope = 'g' AND sid = 0) OR (scope = 'h' AND sid = ?) OR (scope = 't' AND sid = ?))", [$tool, $k, $hid, $tid]);
    $by = [];
    foreach ($rows as $r) $by[$r['scope']] = (string)$r['v'];
    return $by['t'] ?? $by['h'] ?? $by['g'] ?? $def;
}

/** Hastane düzeyinde içerik ekleyebilen birimler */
function kx_hosp_units(string $tool, int $hid): array
{
    $v = m_val("SELECT v FROM kx_cfg WHERE scope = 'h' AND sid = ? AND tool = ? AND k = 'hosp_units'", [$hid, $tool]);
    $a = $v ? json_decode((string)$v, true) : [];
    return is_array($a) ? array_values(array_map('intval', $a)) : [];
}

/** Kişinin içerik ekleyebildiği düzeyler */
function kx_add_scopes(array $me, array $t, string $tool): array
{
    if (!kx_on() || (int)($t['id'] ?? 0) <= 0) return [];
    if (kx_is_sa($me)) return ['g', 'h', 't'];
    $author = kx_cfg($tool, 'unit_author', $t, 'admin');
    $isAdmin = ($me['role'] ?? '') === 'admin';
    $ok = $author === 'admin' ? $isAdmin : ($author === 'editor' ? ($isAdmin || user_perm($me, $tool) === 'manage') : false);
    $o = [];
    if (in_array((int)$t['id'], kx_hosp_units($tool, (int)$t['hospital_id']), true) && ($isAdmin || ($author === 'editor' && user_perm($me, $tool) === 'manage'))) $o[] = 'h';
    if ($ok) $o[] = 't';
    return $o;
}

/** Hastane / birim değişikliği sistem yöneticisi onayına mı düşer */
function kx_needs_approval(array $me, array $t, string $tool): bool
{
    if (kx_is_sa($me)) return false;
    return kx_cfg($tool, 'approval', $t, '1') === '1';
}

/** Kaydın düzeyi bu birime ait mi (düzenleme için) */
function kx_owns(array $row, array $t): bool
{
    if ($row['scope'] === 'g') return (int)$row['sid'] === 0;
    if ($row['scope'] === 'h') return (int)$row['sid'] === (int)$t['hospital_id'];
    return (int)$row['sid'] === (int)$t['id'];
}

/** Birimin gördüğü kayıtlar (yayında) */
function kx_visible(string $tool, array $t): array
{
    return m_all("SELECT * FROM kx_items WHERE tool = ? AND status = 'live' AND ((scope = 'g' AND sid = 0) OR (scope = 'h' AND sid = ?) OR (scope = 't' AND sid = ?)) ORDER BY title COLLATE NOCASE, id",
        [$tool, (int)$t['hospital_id'], (int)$t['id']]);
}

function kx_data(array $row): array
{
    $d = json_decode((string)$row['data'], true);
    return is_array($d) ? $d : [];
}

/* ---------------- Doz kaydı doğrulama ---------------- */

function kx_num($v, string $label, bool $req, float $min = 0.0): ?float
{
    if ($v === null || $v === '') { if ($req) kx_fail($label . ' girilmeli.'); return null; }
    $x = str_replace(',', '.', trim((string)$v));
    if (!is_numeric($x)) kx_fail($label . ' sayı olmalı.');
    $f = (float)$x;
    if ($f < $min || $f > 1000000) kx_fail($label . ' geçerli bir değer olmalı.');
    return $f;
}

/** İçe aktarmada satır hatası yakalanabilsin diye: kx_throw açıkken istisna, değilse fail */
class KxErr extends Exception {}
function kx_fail(string $m): void { if (!empty($GLOBALS['kx_throw'])) throw new KxErr($m); fail($m); }

/** Birim ailesi: mg / mcg / g birbirine çevrilir; ünite, mEq ve mL ayrı ailedir */
function kx_unit_family(string $u): string { return in_array($u, ['unit', 'meq', 'ml'], true) ? $u : 'mass'; }
/** Doz biçiminin birim ailesi (ör. unitkgh → unit, meqh → meq, mlkgmin → ml) */
function kx_fmt_family(string $f): string { return preg_match('/^(unit|meq|ml)/', $f, $m) ? $m[1] : 'mass'; }

function kx_txt($v, int $max): string
{
    $s = trim(preg_replace('/\s+/u', ' ', (string)$v) ?? '');
    return mb_substr($s, 0, $max);
}

/** [başlık, veri] — hatalıysa fail */
function kx_clean_doz(array $d): array
{
    $name = kx_txt($d['name'] ?? '', 80);
    if ($name === '') kx_fail('İlaç adı girilmeli.');
    $o = ['name' => $name, 'group' => kx_txt($d['group'] ?? '', 40)];
    $su = (string)($d['stock_unit'] ?? 'mg');
    if (!in_array($su, KX_UNITS, true)) kx_fail('Stok birimi geçersiz.');
    $o['stock_amount'] = kx_num($d['stock_amount'] ?? null, 'Ampul / flakon içeriği', true, 0.000001);
    $o['stock_unit'] = $su;
    $o['stock_vol'] = kx_num($d['stock_vol'] ?? null, 'Ampul / flakon hacmi', true, 0.001);
    $ma = kx_num($d['mix_amount'] ?? null, 'Hazırlamadaki ilaç miktarı', false, 0.000001);
    $mv = kx_num($d['mix_vol'] ?? null, 'Hazırlama son hacmi', false, 0.1);
    if (($ma === null) !== ($mv === null)) kx_fail('Standart hazırlama için ilaç miktarı ve son hacim birlikte girilmeli.');
    if ($ma !== null) {
        $mu = (string)($d['mix_unit'] ?? $su);
        if (!in_array($mu, KX_UNITS, true)) kx_fail('Hazırlama birimi geçersiz.');
        if (kx_unit_family($mu) !== kx_unit_family($su)) kx_fail('Hazırlama birimi stok birimiyle uyumlu olmalı (ünite ile mg karıştırılamaz).');
        $o += ['mix_amount' => $ma, 'mix_unit' => $mu, 'mix_vol' => $mv];
    }
    $df = (string)($d['dose_format'] ?? '');
    if ($df !== '') {
        if (!isset(KX_DOSE_FORMATS[$df])) kx_fail('Doz biçimi geçersiz.');
        if (kx_fmt_family($df) !== kx_unit_family($su)) kx_fail('Doz biçimi stok birimiyle uyumlu olmalı.');
        $dmin = kx_num($d['dose_min'] ?? null, 'En düşük doz', false);
        $dmax = kx_num($d['dose_max'] ?? null, 'En yüksek doz', false);
        if ($dmin !== null && $dmax !== null && $dmin > $dmax) kx_fail('En düşük doz en yüksekten büyük olamaz.');
        $o += ['dose_format' => $df, 'dose_min' => $dmin, 'dose_max' => $dmax];
    }
    $o['route'] = kx_txt($d['route'] ?? '', 60);
    $o['note'] = mb_substr(trim((string)($d['note'] ?? '')), 0, 800);
    $pro = kx_doz_pro($d['pro'] ?? null, $su);
    if ($pro) $o['pro'] = $pro;
    return [$name, $o];
}

/**
 * Hazır ilaç kartı (5.4.0, eski sitenin ilaç hesaplayıcılarından): hazırlama seçenekleri ve bilgi kartı.
 * forms: [{label, premix, count, finals[], def_final, strengths[{label, amount, unit, vol}]}]; hesap istemcide yapılır.
 */
function kx_doz_pro($p, string $stockUnit): ?array
{
    if (!is_array($p) || !$p) return null;
    $list = function ($v, int $max, int $len): array {
        $o = [];
        foreach (is_array($v) ? $v : [] as $x) {
            if (!is_scalar($x)) continue;
            $s = kx_txt($x, $len);
            if ($s !== '') $o[] = $s;
            if (count($o) >= $max) break;
        }
        return $o;
    };
    $pos = fn($v, float $max) => is_numeric($v) && (float)$v > 0 && (float)$v <= $max ? (float)$v : null;
    $o = ['sub' => kx_txt($p['sub'] ?? '', 120), 'weight' => !empty($p['weight']), 'dose_def' => $pos($p['dose_def'] ?? null, 1000000), 'dose_step' => $pos($p['dose_step'] ?? null, 100000)];
    $forms = [];
    foreach (is_array($p['forms'] ?? null) ? $p['forms'] : [] as $f) {
        if (!is_array($f) || count($forms) >= 6) continue;
        $st = [];
        foreach (is_array($f['strengths'] ?? null) ? $f['strengths'] : [] as $s) {
            if (!is_array($s) || count($st) >= 12) continue;
            $u = (string)($s['unit'] ?? '');
            $a = $pos($s['amount'] ?? null, 1000000); $v = $pos($s['vol'] ?? null, 5000);
            if (!in_array($u, KX_UNITS, true) || $a === null || $v === null) kx_fail('Hazırlama seçeneğinde ilaç miktarı, birimi ve hacmi geçerli olmalı.');
            if (kx_unit_family($u) !== kx_unit_family($stockUnit)) kx_fail('Hazırlama seçeneğinin birimi stok birimiyle uyumlu olmalı (ünite ile mg karıştırılamaz).');
            $st[] = ['label' => kx_txt($s['label'] ?? '', 60), 'amount' => $a, 'unit' => $u, 'vol' => $v];
        }
        if (!$st) continue;
        $premix = !empty($f['premix']);
        $finals = [];
        if (!$premix) foreach (is_array($f['finals'] ?? null) ? $f['finals'] : [] as $x) { $x = $pos($x, 5000); if ($x !== null && !in_array($x, $finals, true) && count($finals) < 12) $finals[] = $x; }
        sort($finals);
        $cnt = is_numeric($f['count'] ?? null) ? (int)$f['count'] : 1;
        $def = $pos($f['def_final'] ?? null, 5000);
        $forms[] = ['label' => kx_txt($f['label'] ?? '', 60) ?: ($premix ? 'Hazır karışım' : 'Ampul / flakondan'), 'premix' => $premix,
            'count' => $premix ? 1 : max(1, min(50, $cnt)), 'finals' => $finals, 'def_final' => $premix ? null : $def, 'neat' => !$premix && !empty($f['neat']),
            'dil_max' => $premix ? null : $pos($f['dil_max'] ?? null, 1000), 'strengths' => $st];
    }
    if ($forms) $o['forms'] = $forms;
    $info = [];
    foreach (['onset', 'peak', 'duration', 'half', 'elim', 'line', 'push', 'stab'] as $k) { $s = kx_txt($p['info'][$k] ?? '', 400); if ($s !== '') $info[$k] = $s; }
    if ($info) $o['info'] = $info;
    $lists = [];
    foreach (['compat_yes', 'compat_no', 'warn', 'quick', 'checks', 'unit_safety'] as $k) { $l = $list($p['lists'][$k] ?? null, 20, 300); if ($l) $lists[$k] = $l; }
    if ($lists) $o['lists'] = $lists;
    $prot = [];
    foreach (is_array($p['protocols'] ?? null) ? $p['protocols'] : [] as $x) {
        if (!is_array($x) || count($prot) >= 8) continue;
        $n = kx_txt($x['name'] ?? '', 100);
        if ($n !== '') $prot[] = ['name' => $n, 'summary' => kx_txt($x['summary'] ?? '', 300), 'steps' => $list($x['steps'] ?? null, 15, 300)];
    }
    if ($prot) $o['protocols'] = $prot;
    $mix = [];
    foreach (is_array($p['mixes'] ?? null) ? $p['mixes'] : [] as $x) {
        if (!is_array($x) || count($mix) >= 12) continue;
        $l = kx_txt($x['label'] ?? '', 60);
        if ($l !== '') $mix[] = ['label' => $l, 'summary' => kx_txt($x['summary'] ?? '', 200)];
    }
    if ($mix) $o['mixes'] = $mix;
    // 5.6.0: açılış hesabı, katı form (tablet) ve tek doz / günlük doz önerileri
    $start = (string)($p['start'] ?? '');
    if (in_array($start, ['wizard', 'daily', 'pump'], true)) $o['start'] = $start;
    if (!empty($p['solid'])) $o['solid'] = true;
    $doses = [];
    foreach (is_array($p['doses'] ?? null) ? $p['doses'] : [] as $x) {
        if (!is_array($x) || count($doses) >= 10) continue;
        $label = kx_txt($x['label'] ?? '', 80);
        if ($label === '') kx_fail('Doz önerisinin adı girilmeli.');
        $mode = (string)($x['mode'] ?? 'wizard');
        if (!in_array($mode, ['wizard', 'daily'], true)) kx_fail('Doz önerisinde hesap türü geçersiz: ' . $label);
        $u = (string)($x['unit'] ?? '');
        if (!in_array($u, KX_UNITS, true) || kx_unit_family($u) !== kx_unit_family($stockUnit)) kx_fail('Doz önerisinin birimi stok birimiyle uyumlu olmalı: ' . $label);
        $mn = $pos($x['min'] ?? null, 1000000); $mx = $pos($x['max'] ?? null, 1000000); $def = $pos($x['def'] ?? null, 1000000);
        if ($def === null) kx_fail('Doz önerisinde varsayılan doz girilmeli: ' . $label);
        if ($mn !== null && $mx !== null && $mn > $mx) kx_fail('Doz önerisinde en düşük doz en yüksekten büyük: ' . $label);
        if (($mn !== null && $def < $mn - 1e-9) || ($mx !== null && $def > $mx + 1e-9)) kx_fail('Doz önerisinde varsayılan doz aralığın dışında: ' . $label);
        $route = (string)($x['route'] ?? 'IV');
        if (!in_array($route, KX_ROUTES, true)) kx_fail('Doz önerisinde uygulama yolu geçersiz: ' . $label);
        $per = null;
        if ($mode === 'daily') { $per = is_numeric($x['per_day'] ?? null) ? (int)$x['per_day'] : 0; if ($per < 1 || $per > 24) kx_fail('Günlük doz önerisinde günde doz sayısı 1–24 olmalı: ' . $label); }
        $cap = $pos($x['cap'] ?? null, 1000000); $floor = $pos($x['floor'] ?? null, 1000000);
        $stk = null; // bu öneride farklı ampul (ör. adrenalin arrest 1 mg / 10 mL, IM 1 mg / 1 mL)
        if (is_array($x['stock'] ?? null)) {
            $su2 = (string)($x['stock']['unit'] ?? ''); $sa = $pos($x['stock']['amount'] ?? null, 1000000); $sv = $pos($x['stock']['vol'] ?? null, 5000);
            if (!in_array($su2, KX_UNITS, true) || kx_unit_family($su2) !== kx_unit_family($stockUnit) || $sa === null || $sv === null) kx_fail('Doz önerisinin ampul bilgisi geçersiz: ' . $label);
            $stk = ['amount' => $sa, 'unit' => $su2, 'vol' => $sv];
        }
        if ($cap !== null && $floor !== null && $floor > $cap) kx_fail('Doz önerisinde en düşük tek doz en yüksekten büyük: ' . $label);
        $doses[] = ['label' => $label, 'mode' => $mode, 'unit' => $u, 'kg' => $mode === 'daily' ? true : !empty($x['kg']), 'min' => $mn, 'max' => $mx, 'def' => $def,
            'cap' => $cap, 'floor' => $floor, 'route' => $route, 'time' => $pos($x['time'] ?? null, 1440), 'rate_max' => $pos($x['rate_max'] ?? null, 1000000),
            'per_day' => $per, 'note' => kx_txt($x['note'] ?? '', 240), 'stock' => $stk];
    }
    if ($doses) $o['doses'] = $doses;
    return $o;
}

/** Hesaplayıcı kurum notu: hangi hesaplayıcıya, ne not (ör. birimin eşik değeri, protokol) */
function kx_clean_hesap(array $d): array
{
    $calc = (string)($d['calc'] ?? '');
    if (!preg_match('/^[a-z0-9_]{2,32}$/', $calc)) fail('Hesaplayıcı seçilmeli.');
    $name = kx_txt($d['name'] ?? '', 80);
    if ($name === '') fail('Hesaplayıcı adı eksik.');
    $note = trim(str_replace("\r", '', (string)($d['note'] ?? '')));
    if ($note === '') fail('Not yazılmalı.');
    if (mb_strlen($note) > 1500) fail('Not en çok 1500 karakter olabilir.');
    return [$name, ['calc' => $calc, 'name' => $name, 'note' => $note]];
}

/** Hesaplayıcı notu: aynı düzeyde aynı hesaplayıcıya ikinci not açılmaz */
function kx_hesap_dup(string $scope, int $sid, string $calc): void
{
    foreach (m_all("SELECT data FROM kx_items WHERE tool = 'hesap' AND scope = ? AND sid = ? AND status IN ('live', 'pending')", [$scope, $sid]) as $x) {
        if ((json_decode((string)$x['data'], true)['calc'] ?? '') === $calc) fail('Bu hesaplayıcının bu düzeyde notu zaten var (ya da onay bekliyor); onu düzenleyin.', 409);
    }
}

/** Düzenlemede notun hangi hesaplayıcıya ait olduğu değişmez */
function kx_hesap_same(array $row, array $data): void
{
    if ($row['tool'] === 'hesap' && (json_decode((string)$row['data'], true)['calc'] ?? '') !== ($data['calc'] ?? '')) fail('Notun ait olduğu hesaplayıcı değiştirilemez.');
    if ($row['tool'] === 'akademi') {
        $o = json_decode((string)$row['data'], true) ?: [];
        if (($o['kind'] ?? '') !== $data['kind']) fail('Kayıt türü (alan / liste / video) değiştirilemez.');
        // Liste ve alan anahtarı altındaki kayıtları bağlar; video anahtarı YouTube kimliğinden gelir
        if ($data['kind'] !== 'video' && ($o['key'] ?? '') !== $data['key']) fail('Kaydın anahtarı değiştirilemez.');
    }
    if ($row['tool'] === 'karar') {
        $o = json_decode((string)$row['data'], true) ?: [];
        if (($o['kind'] ?? 'entry') !== $data['kind']) fail('Kayıt türü (kayıt / not) değiştirilemez.');
        // Not başka kayda taşınmaz; kurum değişikliği üst kaydın anahtarını korur
        if (($data['kind'] === 'note' || $row['base_id'] !== null) && ($o['key'] ?? '') !== $data['key']) fail($data['kind'] === 'note' ? 'Notun ait olduğu kayıt değiştirilemez.' : 'Kurum değişikliğinde kaydın anahtarı değiştirilemez.');
    }
}

/** Türkçe başlıktan kayıt anahtarı: noradrenalin, anafilaksi-akisi */
function kx_slug(string $s): string
{
    $s = strtr(mb_strtolower($s, 'UTF-8'), ['ç' => 'c', 'ğ' => 'g', 'ı' => 'i', 'İ' => 'i', 'i̇' => 'i', 'ö' => 'o', 'ş' => 's', 'ü' => 'u', 'â' => 'a', 'î' => 'i', 'û' => 'u']);
    $s = trim((string)preg_replace('/[^a-z0-9]+/', '-', $s), '-');
    return substr($s, 0, 60);
}

/** Çok satırlı metin → boş olmayan satırlar (madde işaretleri temizlenir) */
function kx_lines($v, int $maxLines, int $maxLen, string $label)
{
    if (is_array($v)) $v = implode("\n", array_map('strval', $v));
    $out = [];
    foreach (preg_split('/\R/u', (string)$v) as $l) {
        $l = trim((string)preg_replace('/^\s*(?:[-•*·]|\d+[.)])\s+/u', '', $l));
        $l = trim((string)preg_replace('/[ \t]+/u', ' ', $l));
        if ($l === '') continue;
        if (mb_strlen($l) > $maxLen) return $label . ': satır en çok ' . $maxLen . ' karakter olabilir.';
        $out[] = $l;
    }
    if (count($out) > $maxLines) return $label . ': en çok ' . $maxLines . ' satır olabilir.';
    return $out;
}

/** Karar Rehberi: kayıt (entry) ya da kayda kurum notu (note). Hatalıysa metin döner (içe aktarmada satır atlanır). */
function kx_rb_check(array $d)
{
    $kind = ($d['kind'] ?? 'entry') === 'note' ? 'note' : 'entry';
    $name = kx_txt($d['name'] ?? '', 80);
    if ($name === '') return 'Başlık girilmeli.';
    $key = (string)($d['key'] ?? '');
    if ($key === '') $key = kx_slug($name);
    if (!preg_match('/^[a-z0-9][a-z0-9-]{1,59}$/', $key)) return 'Kayıt anahtarı geçersiz (küçük harf, rakam ve tire).';
    if ($kind === 'note') {
        $note = trim(str_replace("\r", '', (string)($d['note'] ?? '')));
        if ($note === '') return 'Not yazılmalı.';
        if (mb_strlen($note) > 1500) return 'Not en çok 1500 karakter olabilir.';
        return [$name, ['kind' => 'note', 'key' => $key, 'name' => $name, 'note' => $note]];
    }
    $type = (string)($d['type'] ?? 'ilac');
    if (!isset(KX_RB_TYPES[$type])) return 'Kayıt türü geçersiz.';
    $o = ['kind' => 'entry', 'key' => $key, 'name' => $name, 'type' => $type, 'cat' => kx_txt($d['cat'] ?? '', 40), 'sub' => kx_txt($d['sub'] ?? '', 120),
        'summary' => mb_substr(trim(str_replace("\r", '', (string)($d['summary'] ?? ''))), 0, 800), 'sec' => []];
    if ($o['cat'] === '') return 'Kategori girilmeli.';
    $sec = is_array($d['sec'] ?? null) ? $d['sec'] : [];
    $n = 0;
    foreach (KX_RB_SECTIONS as $k => $label) {
        $x = kx_lines($sec[$k] ?? '', 40, 400, $label);
        if (is_string($x)) return $x;
        if ($x) { $o['sec'][$k] = $x; $n += count($x); }
    }
    if ($n === 0 && $o['summary'] === '') return 'En az bir bölüm ya da özet yazılmalı.';
    $tags = [];
    foreach (is_array($d['tags'] ?? null) ? $d['tags'] : explode(',', (string)($d['tags'] ?? '')) as $tg) {
        $tg = kx_txt($tg, 30);
        if ($tg !== '' && !in_array($tg, $tags, true)) $tags[] = $tg;
    }
    $o['tags'] = array_slice($tags, 0, 12);
    $o['ref'] = kx_txt($d['ref'] ?? '', 400);
    // Bağlantılı kaynaklar: [{label, url, note}] — yalnız http(s)
    $refs = [];
    foreach (is_array($d['refs'] ?? null) ? $d['refs'] : [] as $r) {
        if (!is_array($r)) continue;
        $label = kx_txt($r['label'] ?? '', 150);
        $url = trim((string)($r['url'] ?? ''));
        if ($url !== '' && (!preg_match('~^https?://[^\s<>"]+$~i', $url) || strlen($url) > 500)) return 'Kaynak bağlantısı geçersiz: ' . ($label ?: $url);
        if ($label === '' && $url === '') continue;
        $refs[] = ['label' => $label !== '' ? $label : $url, 'url' => $url, 'note' => kx_txt($r['note'] ?? '', 200)];
    }
    if (count($refs) > 12) return 'En çok 12 kaynak eklenebilir.';
    if ($refs) $o['refs'] = $refs;
    $ev = kx_txt($d['evidence'] ?? '', 200);
    if ($ev !== '') $o['evidence'] = $ev;
    $rv = (string)($d['reviewed'] ?? '');
    if ($rv !== '') { if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $rv)) return 'Gözden geçirme tarihi YYYY-AA-GG olmalı.'; $o['reviewed'] = $rv; }
    return [$name, $o];
}

function kx_clean_rehber(array $d): array
{
    $r = kx_rb_check($d);
    if (is_string($r)) fail($r);
    return $r;
}

/** Karar Rehberi: aynı düzeyde aynı anahtarla ikinci kayıt / not açılmaz */
function kx_rb_dup(string $scope, int $sid, array $data, int $skip = 0): void
{
    foreach (m_all("SELECT id, data FROM kx_items WHERE tool = 'karar' AND scope = ? AND sid = ? AND status IN ('live', 'pending') AND id <> ? AND (replaces IS NULL OR replaces <> ?)", [$scope, $sid, $skip, $skip]) as $x) {
        $o = json_decode((string)$x['data'], true) ?: [];
        if (($o['key'] ?? '') !== $data['key'] || ($o['kind'] ?? 'entry') !== $data['kind']) continue;
        fail($data['kind'] === 'note' ? 'Bu kaydın bu düzeyde notu zaten var (ya da onay bekliyor); onu düzenleyin.'
            : 'Bu adla bu düzeyde bir kayıt zaten var (ya da onay bekliyor). Üst düzeydeki kaydı değiştirmek için “Kurum değişikliği” kullanın.', 409);
    }
}

/** YouTube bağlantısından video kimliği (11 karakter) ve kısa video (shorts) bilgisi; geçersizse null */
function kx_yt(string $u): ?array
{
    $u = trim($u);
    if (preg_match('/^[A-Za-z0-9_-]{11}$/', $u)) return ['id' => $u, 'short' => false];
    if (!preg_match('~^https?://(?:www\.|m\.|music\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)(/[^\s<>"]*)?$~i', $u, $m)) return null;
    $path = (string)parse_url($u, PHP_URL_PATH);
    $id = null; $short = false;
    if (strtolower($m[1]) === 'youtu.be') $id = explode('/', ltrim($path, '/'))[0] ?? '';
    elseif (preg_match('~^/(shorts|embed|live|v)/([^/?#]+)~', $path, $p)) { $id = $p[2]; $short = $p[1] === 'shorts'; }
    else { parse_str((string)parse_url($u, PHP_URL_QUERY), $q); $id = is_string($q['v'] ?? null) ? $q['v'] : ''; }
    return preg_match('/^[A-Za-z0-9_-]{11}$/', (string)$id) ? ['id' => $id, 'short' => $short] : null;
}

/** Akademi: alan, oynatma listesi ya da video. Hatalıysa metin döner (içe aktarmada satır atlanır). */
function kx_ak_check(array $d)
{
    $kind = (string)($d['kind'] ?? '');
    if (!isset(KX_AK_KINDS[$kind])) return 'Kayıt türü geçersiz (alan / liste / video).';
    $name = kx_txt($d['name'] ?? '', $kind === 'area' ? 60 : 150);
    if ($name === '') return 'Başlık girilmeli.';
    $order = (int)($d['order'] ?? 0);
    if ($order < 0 || $order > 100000) return 'Sıra 0 ile 100000 arasında olmalı.';
    $desc = mb_substr(trim(str_replace("\r", '', (string)($d['desc'] ?? ''))), 0, $kind === 'video' ? 3000 : 800);
    $keyOk = fn(string $k): bool => (bool)preg_match('/^[a-z0-9][a-z0-9-]{1,59}$/', $k);
    if ($kind === 'video') {
        $yt = kx_yt((string)($d['url'] ?? $d['yt'] ?? ''));
        if (!$yt) return 'Geçerli bir YouTube bağlantısı girin (youtube.com/watch?v=…, youtu.be/… ya da youtube.com/shorts/…).';
        $list = (string)($d['list'] ?? '');
        if (!$keyOk($list)) return 'Oynatma listesi seçilmeli.';
        $tags = [];
        foreach (is_array($d['tags'] ?? null) ? $d['tags'] : explode(',', (string)($d['tags'] ?? '')) as $tg) {
            $tg = kx_txt(ltrim((string)$tg, "# \t"), 30);
            if ($tg !== '' && !in_array($tg, $tags, true)) $tags[] = $tg;
        }
        $o = ['kind' => 'video', 'key' => 'v-' . substr(sha1($yt['id']), 0, 10), 'name' => $name, 'list' => $list, 'yt' => $yt['id'],
            'short' => !empty($d['short']) || $yt['short'], 'desc' => $desc, 'tags' => array_slice($tags, 0, 12), 'order' => $order];
        $dt = (string)($d['date'] ?? '');
        if ($dt !== '') { if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dt)) return 'Yayın tarihi YYYY-AA-GG olmalı.'; $o['date'] = $dt; }
        return [$name, $o];
    }
    $key = (string)($d['key'] ?? '');
    if ($key === '') $key = kx_slug($name);
    if (!$keyOk($key)) return 'Kayıt anahtarı geçersiz (küçük harf, rakam ve tire).';
    if ($kind === 'list') {
        $area = (string)($d['area'] ?? '');
        if (!$keyOk($area)) return 'Alan seçilmeli.';
        return [$name, ['kind' => 'list', 'key' => $key, 'name' => $name, 'area' => $area, 'desc' => $desc, 'order' => $order]];
    }
    $ic = kx_txt($d['icon'] ?? '', 8);
    if (preg_match('/[<>&"\']/', $ic)) $ic = '';
    return [$name, ['kind' => 'area', 'key' => $key, 'name' => $name, 'desc' => $desc, 'icon' => $ic, 'order' => $order]];
}

/** Akademi: aynı düzeyde aynı anahtarla ikinci alan / liste / video (aynı YouTube videosu) açılmaz */
function kx_ak_dup(string $scope, int $sid, array $data, int $skip = 0): void
{
    foreach (m_all("SELECT id, data FROM kx_items WHERE tool = 'akademi' AND scope = ? AND sid = ? AND status IN ('live', 'pending') AND id <> ? AND (replaces IS NULL OR replaces <> ?)", [$scope, $sid, $skip, $skip]) as $x) {
        $o = json_decode((string)$x['data'], true) ?: [];
        if (($o['key'] ?? '') !== $data['key'] || ($o['kind'] ?? '') !== $data['kind']) continue;
        fail($data['kind'] === 'video' ? 'Bu video bu düzeyde zaten ekli (ya da onay bekliyor).' : 'Bu adla bu düzeyde bir ' . mb_strtolower(KX_AK_KINDS[$data['kind']], 'UTF-8') . ' zaten var (ya da onay bekliyor).', 409);
    }
}

/** Akademi: listenin alanı, videonun listesi görünür kayıtlar arasında olmalı ($rows = birimin gördüğü ya da genel kayıtlar) */
function kx_ak_refs(array $data, array $rows): void
{
    if ($data['kind'] === 'area') return;
    $want = $data['kind'] === 'list' ? ['area', $data['area']] : ['list', $data['list']];
    foreach ($rows as $r) { $o = kx_data($r); if (($o['kind'] ?? '') === $want[0] && ($o['key'] ?? '') === $want[1]) return; }
    fail($data['kind'] === 'list' ? 'Seçilen alan bulunamadı. Sayfayı yenileyin.' : 'Seçilen oynatma listesi bulunamadı. Sayfayı yenileyin.', 404);
}

/** Akademi: içinde yayında liste / video olan alan ya da liste kaldırılmaz (aynı ya da alt düzeyde) */
function kx_ak_children(array $row): void
{
    $o = kx_data($row);
    if (!in_array($o['kind'] ?? '', ['area', 'list'], true)) return;
    $field = $o['kind'] === 'area' ? 'area' : 'list';
    $n = 0;
    foreach (m_all("SELECT data FROM kx_items WHERE tool = 'akademi' AND status = 'live' AND data LIKE ?", ['%"' . $field . '":"' . $o['key'] . '"%']) as $x) {
        if ((json_decode((string)$x['data'], true)[$field] ?? '') === $o['key']) $n++;
    }
    if ($n) fail($o['kind'] === 'area' ? "Bu alanda $n oynatma listesi var; önce listeleri kaldırın ya da başka alana taşıyın." : "Bu listede $n video var; önce videoları kaldırın ya da başka listeye taşıyın.", 409);
}

function kx_clean(string $tool, array $d): array
{
    if (in_array($tool, KX_NO_ITEMS, true)) fail('“' . KX_TOOLS[$tool] . '” içerik kaydı almaz.');
    if ($tool === 'karar') return kx_clean_rehber($d);
    if ($tool === 'akademi') { $r = kx_ak_check($d); if (is_string($r)) fail($r); return $r; }
    return $tool === 'hesap' ? kx_clean_hesap($d) : kx_clean_doz($d);
}

/* ---------------- Çıktı ---------------- */

function kx_scope_label(array $row, array $names = []): string
{
    if ($row['scope'] === 'g') return 'Genel';
    if ($row['scope'] === 'h') return 'Hastane';
    return $names['t'][(int)$row['sid']] ?? 'Birim';
}

function kx_item_out(array $r): array
{
    return ['id' => (int)$r['id'], 'tool' => $r['tool'], 'scope' => $r['scope'], 'title' => $r['title'], 'data' => kx_data($r), 'version' => (int)$r['version'],
        'status' => $r['status'], 'base_id' => $r['base_id'] !== null ? (int)$r['base_id'] : null, 'replaces' => $r['replaces'] !== null ? (int)$r['replaces'] : null,
        'by_name' => $r['by_name'], 'by_unit' => $r['by_unit'], 'updated_at' => $r['updated_at'], 'decided_at' => $r['decided_at'], 'reason' => $r['reason']];
}

/* ---------------- Uçlar (birim) ---------------- */

function a_kx_list(): void
{
    $tool = kx_tool();
    [$me, $t] = kx_need($tool);
    $base = ['items' => [], 'mine' => [], 'approvals' => [], 'add' => [], 'approval' => true, 'sa' => kx_is_sa($me),
        'unit' => (string)($t['name'] ?? ''), 'hospital' => (string)($t['hospital_name'] ?? ''), 'formats' => KX_DOSE_FORMATS, 'shared' => kx_on()];
    if (!kx_on() || (int)($t['id'] ?? 0) <= 0) out($base);
    $rows = kx_visible($tool, $t);
    $byId = [];
    foreach ($rows as $r) $byId[(int)$r['id']] = $r;
    $hidden = [];
    foreach ($rows as $r) if ($r['base_id'] !== null && isset($byId[(int)$r['base_id']])) $hidden[(int)$r['base_id']] = true;
    $add = kx_add_scopes($me, $t, $tool);
    $isSa = kx_is_sa($me);
    // Bu birimin onay bekleyen değişiklikleri (yayındaki kaydın üstünde gösterilir)
    $pend = [];
    foreach (m_all("SELECT * FROM kx_items WHERE tool = ? AND status IN ('pending', 'rejected') AND by_tid = ? ORDER BY updated_at DESC", [$tool, (int)$t['id']]) as $p) {
        if ($add) $base['mine'][] = kx_item_out($p); // öneriler yalnız içerik ekleyebilenlere
        if ($p['status'] === 'pending' && $p['replaces'] !== null) $pend[(int)$p['replaces']] = (int)$p['id'];
    }
    foreach ($rows as $r) {
        $id = (int)$r['id'];
        if (isset($hidden[$id])) continue;
        $o = kx_item_out($r);
        if ($r['base_id'] !== null && isset($byId[(int)$r['base_id']])) {
            $b = $byId[(int)$r['base_id']];
            $o['base'] = ['id' => (int)$b['id'], 'scope' => $b['scope'], 'title' => $b['title'], 'data' => kx_data($b), 'version' => (int)$b['version']];
        }
        $o['can_edit'] = $isSa || in_array($r['scope'], $add, true) && kx_owns($r, $t);
        // Kurum değişikliği: kaydın düzeyinden daha alt bir düzeye eklenebiliyorsa
        $o['can_override'] = $tool === 'akademi' ? [] : array_values(array_filter($add, fn($s) => KX_RANK[$s] > KX_RANK[$r['scope']]));
        $o['pending_id'] = $pend[$id] ?? null;
        $base['items'][] = $o;
    }
    if ($isSa) foreach (m_all("SELECT * FROM kx_items WHERE tool = ? AND status = 'pending' ORDER BY updated_at", [$tool]) as $p) $base['approvals'][] = kx_approval_out($p);
    $base['add'] = $add;
    $base['approval'] = kx_needs_approval($me, $t, $tool);
    out($base);
}

/** Onay listesi satırı: hangi hastane / birim, neyi değiştiriyor */
function kx_approval_out(array $p): array
{
    $o = kx_item_out($p);
    $o['hospital'] = '';
    if ($p['scope'] === 'h') $o['hospital'] = (string)(m_val('SELECT name FROM hospitals WHERE id = ?', [(int)$p['sid']]) ?? '');
    elseif ($p['scope'] === 't') $o['hospital'] = (string)(m_val('SELECT h.name FROM tenants t JOIN hospitals h ON h.id = t.hospital_id WHERE t.id = ?', [(int)$p['sid']]) ?? '');
    $ref = $p['replaces'] ?? $p['base_id'];
    if ($ref !== null && ($b = m_one('SELECT * FROM kx_items WHERE id = ?', [(int)$ref]))) {
        $o['before'] = ['id' => (int)$b['id'], 'scope' => $b['scope'], 'title' => $b['title'], 'data' => kx_data($b), 'version' => (int)$b['version'], 'kind' => $p['replaces'] !== null ? 'edit' : 'override'];
    }
    return $o;
}

function a_kx_save(): void
{
    global $IN;
    $tool = kx_tool();
    [$me, $t] = kx_need($tool);
    if (!kx_on() || (int)($t['id'] ?? 0) <= 0) fail('Kurum içerikleri bu kurulumda kullanılamıyor.');
    [$title, $data] = kx_clean($tool, is_array($IN['data'] ?? null) ? $IN['data'] : []);
    $add = kx_add_scopes($me, $t, $tool);
    $isSa = kx_is_sa($me);
    $needOk = kx_needs_approval($me, $t, $tool);
    $who = $isSa ? 'Sistem yöneticisi' : (string)$me['name'];
    $unit = $isSa ? 'Sistem yöneticisi' : (string)$t['name'];
    $now = now();
    $json = json_encode($data, JSON_UNESCAPED_UNICODE);
    $id = (int)(i('id') ?? 0);
    if ($id > 0) {
        $row = m_one('SELECT * FROM kx_items WHERE id = ? AND tool = ?', [$id, $tool]) ?? fail('Kayıt bulunamadı. Sayfayı yenileyin.', 404);
        kx_hesap_same($row, $data);
        if ($row['status'] === 'pending' || $row['status'] === 'rejected') {
            // Kendi bekleyen önerisini düzeltir (reddedilen yeniden onaya gider)
            if (!$isSa && (int)$row['by_tid'] !== (int)$t['id']) fail('Bu öneriyi yalnız gönderen birim düzeltebilir.', 403);
            if (!$isSa && !in_array($row['scope'], $add, true)) fail('Bu düzeyde içerik ekleme yetkiniz yok.', 403);
            if ($tool === 'karar' && $row['base_id'] === null) kx_rb_dup($row['scope'], (int)$row['sid'], $data, (int)($row['replaces'] ?? $id));
            if ($tool === 'akademi') { kx_ak_dup($row['scope'], (int)$row['sid'], $data, (int)($row['replaces'] ?? $id)); kx_ak_refs($data, kx_visible($tool, $t)); }
            if ($isSa) { m_q('UPDATE kx_items SET title = ?, data = ?, updated_at = ? WHERE id = ?', [$title, $json, $now, $id]); kx_decide($id, true, '', $who); out(['id' => $id, 'status' => 'live']); }
            m_q("UPDATE kx_items SET title = ?, data = ?, status = 'pending', reason = NULL, decided_by = NULL, decided_at = NULL, by_name = ?, updated_at = ? WHERE id = ?", [$title, $json, $who, $now, $id]);
            audit($me, 'kx.suggest', $title, KX_TOOLS[$tool]);
            out(['id' => $id, 'status' => 'pending']);
        }
        if ($row['status'] !== 'live') fail('Bu kayıt artık yayında değil. Sayfayı yenileyin.', 409);
        if (!$isSa && !(in_array($row['scope'], $add, true) && kx_owns($row, $t))) fail('Bu kaydı düzenleme yetkiniz yok.', 403);
        if ($tool === 'karar' && $row['base_id'] === null) kx_rb_dup($row['scope'], (int)$row['sid'], $data, $id);
        if ($tool === 'akademi') { kx_ak_dup($row['scope'], (int)$row['sid'], $data, $id); kx_ak_refs($data, kx_visible($tool, $t)); }
        if ($needOk) {
            m_q("DELETE FROM kx_items WHERE replaces = ? AND status IN ('pending', 'rejected') AND by_tid = ?", [$id, (int)$t['id']]);
            m_q("INSERT INTO kx_items (tool, scope, sid, base_id, replaces, title, data, status, version, by_name, by_tid, by_unit, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, ?, ?, ?)",
                [$tool, $row['scope'], (int)$row['sid'], $row['base_id'], $id, $title, $json, $who, (int)$t['id'], $unit, $now, $now]);
            audit($me, 'kx.suggest', $title, KX_TOOLS[$tool] . ' · değişiklik onaya gönderildi');
            out(['id' => (int)merkez()->lastInsertId(), 'status' => 'pending']);
        }
        $ver = (int)$row['version'] + 1;
        m_q('UPDATE kx_items SET title = ?, data = ?, version = ?, by_name = ?, by_tid = ?, by_unit = ?, updated_at = ? WHERE id = ?', [$title, $json, $ver, $who, (int)$t['id'], $unit, $now, $id]);
        kx_rev($id, $ver, $title, $json, 'edit', $who, $unit, null);
        audit($me, 'kx.save', $title, KX_TOOLS[$tool]);
        out(['id' => $id, 'status' => 'live']);
    }
    $scope = s('scope', 2);
    if (!isset(KX_SCOPES[$scope])) fail('Yayın düzeyini seçin.');
    if (!in_array($scope, $add, true)) fail('Bu düzeyde içerik ekleme yetkiniz yok.', 403);
    $sid = $scope === 'g' ? 0 : ($scope === 'h' ? (int)$t['hospital_id'] : (int)$t['id']);
    $baseId = (int)(i('base_id') ?? 0) ?: null;
    if ($baseId !== null) {
        $b = null;
        foreach (kx_visible($tool, $t) as $r) if ((int)$r['id'] === $baseId) $b = $r;
        if (!$b) fail('Değiştirilecek kayıt bulunamadı. Sayfayı yenileyin.', 404);
        if (KX_RANK[$scope] <= KX_RANK[$b['scope']]) fail('Kurum değişikliği yalnız daha alt bir düzeyde yapılır (genel → hastane → birim).');
        if (m_val("SELECT id FROM kx_items WHERE base_id = ? AND scope = ? AND sid = ? AND status = 'live'", [$baseId, $scope, $sid])) fail('Bu kaydın bu düzeyde değişikliği zaten var; onu düzenleyin.', 409);
    }
    // Hesaplayıcı notu: her düzeyde hesaplayıcı başına tek not (alt düzey notu üsttekinin yerine geçmez, yanında gösterilir)
    if ($tool === 'hesap') {
        if ($baseId !== null) fail('Hesaplayıcı notunda kurum değişikliği yok; kendi düzeyinize not ekleyin.');
        kx_hesap_dup($scope, $sid, $data['calc']);
    }
    if ($tool === 'karar') {
        if ($baseId !== null) {
            $bd = kx_data($b);
            if (($bd['kind'] ?? 'entry') !== 'entry' || $data['kind'] !== 'entry') fail('Kurum değişikliği yalnız rehber kaydı için yapılır; nota not ekleyin.');
            $data['key'] = (string)$bd['key'];
            $json = json_encode($data, JSON_UNESCAPED_UNICODE);
        } else kx_rb_dup($scope, $sid, $data);
    }
    if ($tool === 'akademi') {
        if ($baseId !== null) fail('Akademi\'de kurum değişikliği yok; kendi düzeyinize alan, liste ya da video ekleyin.');
        kx_ak_dup($scope, $sid, $data);
        kx_ak_refs($data, kx_visible($tool, $t));
    }
    $live = !$needOk || $scope === 'g';
    m_q('INSERT INTO kx_items (tool, scope, sid, base_id, replaces, title, data, status, version, by_name, by_tid, by_unit, created_at, updated_at) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$tool, $scope, $sid, $baseId, $title, $json, $live ? 'live' : 'pending', $live ? 1 : 0, $who, (int)$t['id'], $unit, $now, $now]);
    $nid = (int)merkez()->lastInsertId();
    if ($live) kx_rev($nid, 1, $title, $json, $baseId ? 'override' : 'create', $who, $unit, null);
    audit($me, $live ? 'kx.save' : 'kx.suggest', $title, KX_TOOLS[$tool] . ' · ' . KX_SCOPES[$scope]);
    out(['id' => $nid, 'status' => $live ? 'live' : 'pending']);
}

function kx_rev(int $id, int $ver, string $title, string $json, string $action, string $by, string $unit, ?string $approver): void
{
    m_q('INSERT INTO kx_rev (item_id, version, title, data, action, by_name, by_unit, approved_by, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [$id, $ver, $title, $json, $action, $by, $unit, $approver, now()]);
}

function a_kx_delete(): void
{
    $tool = kx_tool();
    [$me, $t] = kx_need($tool);
    if (!kx_on()) fail('Kurum içerikleri bu kurulumda kullanılamıyor.');
    $row = m_one('SELECT * FROM kx_items WHERE id = ? AND tool = ?', [(int)(i('id') ?? 0), $tool]) ?? fail('Kayıt bulunamadı. Sayfayı yenileyin.', 404);
    $isSa = kx_is_sa($me);
    if ($row['status'] === 'pending' || $row['status'] === 'rejected') {
        if (!$isSa && ((int)$row['by_tid'] !== (int)$t['id'] || !in_array($row['scope'], kx_add_scopes($me, $t, $tool), true))) fail('Bu öneriyi yalnız gönderen birimin içerik ekleyebilen sorumlusu geri çekebilir.', 403);
        m_q('DELETE FROM kx_items WHERE id = ?', [(int)$row['id']]);
        audit($me, 'kx.withdraw', $row['title'], KX_TOOLS[$tool]);
        out();
    }
    if ($row['status'] !== 'live') fail('Bu kayıt artık yayında değil.', 409);
    if (!$isSa && !(in_array($row['scope'], kx_add_scopes($me, $t, $tool), true) && kx_owns($row, $t))) fail('Bu kaydı kaldırma yetkiniz yok.', 403);
    if ($tool === 'akademi') kx_ak_children($row);
    $who = $isSa ? 'Sistem yöneticisi' : (string)$me['name'];
    m_q("UPDATE kx_items SET status = 'archived', updated_at = ? WHERE id = ?", [now(), (int)$row['id']]);
    m_q("DELETE FROM kx_items WHERE replaces = ? AND status IN ('pending', 'rejected')", [(int)$row['id']]);
    kx_rev((int)$row['id'], (int)$row['version'], $row['title'], (string)$row['data'], 'archive', $who, $isSa ? 'Sistem yöneticisi' : (string)$t['name'], null);
    audit($me, 'kx.delete', $row['title'], KX_TOOLS[$tool] . ' · ' . KX_SCOPES[$row['scope']]);
    out();
}

function a_kx_history(): void
{
    $tool = kx_tool();
    [$me, $t] = kx_need($tool);
    if (!kx_on()) out(['items' => []]);
    $id = (int)(i('id') ?? 0);
    $ok = kx_is_sa($me);
    if (!$ok) foreach (kx_visible($tool, $t) as $r) if ((int)$r['id'] === $id) $ok = true;
    if (!$ok) fail('Kayıt bulunamadı.', 404);
    $o = [];
    foreach (m_all('SELECT * FROM kx_rev WHERE item_id = ? ORDER BY id DESC LIMIT 50', [$id]) as $r) {
        $d = json_decode((string)$r['data'], true);
        $o[] = ['version' => (int)$r['version'], 'title' => $r['title'], 'data' => is_array($d) ? $d : [], 'action' => $r['action'], 'by_name' => $r['by_name'], 'by_unit' => $r['by_unit'], 'approved_by' => $r['approved_by'], 'at' => $r['at']];
    }
    out(['items' => $o]);
}

/** Onay / ret (sistem yöneticisi) */
function kx_decide(int $id, bool $ok, string $reason, string $by): array
{
    $p = m_one("SELECT * FROM kx_items WHERE id = ? AND status = 'pending'", [$id]) ?? fail('Bu öneri artık beklemede değil. Sayfayı yenileyin.', 409);
    $now = now();
    if (!$ok) {
        if ($reason === '') fail('Ret nedenini yazın; öneriyi gönderen birim görür.');
        m_q("UPDATE kx_items SET status = 'rejected', reason = ?, decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ?", [$reason, $by, $now, $now, $id]);
        return $p;
    }
    if ($p['replaces'] !== null) {
        $live = m_one("SELECT * FROM kx_items WHERE id = ? AND status = 'live'", [(int)$p['replaces']]);
        if (!$live) { m_q('DELETE FROM kx_items WHERE id = ?', [$id]); fail('Değiştirilmek istenen kayıt artık yayında değil; öneri kaldırıldı.', 409); }
        $ver = (int)$live['version'] + 1;
        m_q('UPDATE kx_items SET title = ?, data = ?, version = ?, by_name = ?, by_tid = ?, by_unit = ?, updated_at = ?, decided_by = ?, decided_at = ? WHERE id = ?',
            [$p['title'], $p['data'], $ver, $p['by_name'], (int)$p['by_tid'], $p['by_unit'], $now, $by, $now, (int)$live['id']]);
        kx_rev((int)$live['id'], $ver, $p['title'], (string)$p['data'], 'edit', $p['by_name'], $p['by_unit'], $by);
        m_q('DELETE FROM kx_items WHERE id = ?', [$id]);
        return $p;
    }
    if ($p['base_id'] !== null && m_val("SELECT id FROM kx_items WHERE base_id = ? AND scope = ? AND sid = ? AND status = 'live'", [(int)$p['base_id'], $p['scope'], (int)$p['sid']])) {
        fail('Bu kaydın bu düzeyde onaylı bir değişikliği zaten var. Öneriyi reddedin ya da var olanı düzenleyin.', 409);
    }
    m_q("UPDATE kx_items SET status = 'live', version = 1, reason = NULL, decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ?", [$by, $now, $now, $id]);
    kx_rev($id, 1, $p['title'], (string)$p['data'], $p['base_id'] !== null ? 'override' : 'create', $p['by_name'], $p['by_unit'], $by);
    return $p;
}

function a_kx_decide(): void
{
    $tool = kx_tool();
    [$me] = kx_need($tool);
    if (!kx_is_sa($me)) fail('Onay yalnız sistem yöneticisindedir.', 403);
    $p = kx_decide((int)(i('id') ?? 0), b('ok'), kx_txt(s('reason', 400), 400), 'Sistem yöneticisi');
    audit($me, b('ok') ? 'kx.approve' : 'kx.reject', $p['title'], KX_TOOLS[$tool]);
    if (function_exists('sa_current') && ($sa = sa_current())) sa_audit($sa, b('ok') ? 'kx.approve' : 'kx.reject', $p['title'], $p['by_unit']);
    out();
}

/** Kullanım sayacı: açılış / hesaplama (sistem yöneticisi sayılmaz; hasta bilgisi yok) */
function a_kx_hit(): void
{
    $tool = kx_tool();
    [$me, $t] = kx_need($tool);
    $ev = s('ev', 40);
    // Hesaplayıcılarda hesaplama olayı hangi hesaplayıcı olduğunu taşır: c:<anahtar>
    // Karar Rehberi'nde kaydın açılması: r:<anahtar>
    // Akademi'de videonun oynatılması: v:<anahtar>
    if (!in_array($ev, KX_EVENTS, true) && !($tool === 'hesap' && preg_match('/^c:[a-z0-9_]{2,32}$/', $ev)) && !($tool === 'karar' && preg_match('/^r:[a-z0-9][a-z0-9-]{1,59}$/', $ev))
        && !($tool === 'akademi' && preg_match('/^v:v-[a-f0-9]{10}$/', $ev))) fail('Geçersiz olay.');
    if (!kx_on() || kx_is_sa($me) || (int)($t['id'] ?? 0) <= 0) out();
    m_q('INSERT INTO kx_usage (day, hid, tid, uid, tool, ev, n) VALUES (?, ?, ?, ?, ?, ?, 1) ON CONFLICT (day, tid, uid, tool, ev) DO UPDATE SET n = n + 1',
        [date('Y-m-d'), (int)$t['hospital_id'], (int)$t['id'], (int)$me['id'], $tool, $ev]);
    out();
}

/* ---------------- Sistem yöneticisi paneli ---------------- */

function a_sa_kx_get(): void
{
    need_sa();
    $tools = [];
    $g = nm_mods_for(['hospital_id' => 0, 'id' => 0]);
    foreach (KX_TOOLS as $k => $name) $tools[] = ['key' => $k, 'name' => $name, 'on_all' => !empty($g[$k])];
    $cfg = [];
    foreach (m_all("SELECT scope, sid, tool, k, v FROM kx_cfg WHERE tool <> 'kangazi'") as $r) $cfg[] = ['scope' => $r['scope'], 'sid' => (int)$r['sid'], 'tool' => $r['tool'], 'k' => $r['k'], 'v' => $r['k'] === 'hosp_units' ? (json_decode((string)$r['v'], true) ?: []) : $r['v']];
    $hs = [];
    foreach (m_all('SELECT id, name FROM hospitals ORDER BY name') as $h) $hs[(int)$h['id']] = ['id' => (int)$h['id'], 'name' => $h['name'], 'tenants' => []];
    foreach (m_all("SELECT id, hospital_id, name FROM tenants WHERE tkey NOT LIKE 'zz%' ORDER BY name") as $t) if (isset($hs[(int)$t['hospital_id']])) $hs[(int)$t['hospital_id']]['tenants'][] = ['id' => (int)$t['id'], 'name' => $t['name']];
    $pend = array_map('kx_approval_out', m_all("SELECT * FROM kx_items WHERE status = 'pending' ORDER BY updated_at"));
    $counts = [];
    foreach (m_all("SELECT tool, scope, COUNT(*) AS n FROM kx_items WHERE status = 'live' GROUP BY tool, scope") as $r) $counts[$r['tool']][$r['scope']] = (int)$r['n'];
    out(['tools' => $tools, 'cfg' => $cfg, 'hospitals' => array_values($hs), 'pending' => $pend, 'counts' => (object)$counts, 'authors' => KX_AUTHORS, 'formats' => KX_DOSE_FORMATS, 'kg' => kg_cfg_out()]);
}

function a_sa_kx_cfg(): void
{
    $sa = need_sa();
    global $IN;
    $tool = kx_tool();
    $sc = s('scope', 2);
    $sid = (int)(i('sid') ?? 0);
    if ($sc === 'g') $sid = 0;
    elseif ($sc === 'h') { m_one('SELECT id FROM hospitals WHERE id = ?', [$sid]) ?? fail('Hastane bulunamadı.', 404); }
    elseif ($sc === 't') { m_one('SELECT id FROM tenants WHERE id = ?', [$sid]) ?? fail('Birim bulunamadı.', 404); }
    else fail('Geçersiz kapsam.');
    $set = function (string $k, ?string $v) use ($sc, $sid, $tool): void {
        if ($v === null) m_q('DELETE FROM kx_cfg WHERE scope = ? AND sid = ? AND tool = ? AND k = ?', [$sc, $sid, $tool, $k]);
        else m_q('INSERT OR REPLACE INTO kx_cfg (scope, sid, tool, k, v) VALUES (?, ?, ?, ?, ?)', [$sc, $sid, $tool, $k, $v]);
    };
    $log = [];
    if (array_key_exists('unit_author', $IN)) {
        $v = (string)$IN['unit_author'];
        if ($v === 'inherit' || $v === '') $set('unit_author', null); elseif (isset(KX_AUTHORS[$v])) $set('unit_author', $v); else fail('Geçersiz seçim.');
        $log[] = 'Birim içeriğini ekleyen: ' . (KX_AUTHORS[$v] ?? 'üst düzeye uy');
    }
    if (array_key_exists('approval', $IN)) {
        $v = (string)$IN['approval'];
        if ($v === 'inherit' || $v === '') $set('approval', null); elseif ($v === '1' || $v === '0') $set('approval', $v); else fail('Geçersiz seçim.');
        $log[] = 'Onay: ' . ($v === '1' ? 'gerekli' : ($v === '0' ? 'gerekmez' : 'üst düzeye uy'));
    }
    if (array_key_exists('hosp_units', $IN)) {
        if ($sc !== 'h') fail('Hastane içeriği ekleyen birimler hastane düzeyinde seçilir.');
        $ids = [];
        foreach ((array)$IN['hosp_units'] as $x) if (m_val('SELECT id FROM tenants WHERE id = ? AND hospital_id = ?', [(int)$x, $sid])) $ids[] = (int)$x;
        $ids = array_values(array_unique($ids));
        $set('hosp_units', $ids ? json_encode($ids) : null);
        $log[] = count($ids) . ' birim hastane içeriği ekleyebilir';
    }
    $label = $sc === 'g' ? 'Genel' : ($sc === 'h' ? 'Hastane: ' . m_val('SELECT name FROM hospitals WHERE id = ?', [$sid]) : 'Birim: ' . m_val('SELECT name FROM tenants WHERE id = ?', [$sid]));
    sa_audit($sa, 'kx.cfg', KX_TOOLS[$tool] . ' · ' . $label, implode(', ', $log));
    out();
}

function a_sa_kx_decide(): void
{
    $sa = need_sa();
    $ok = b('ok');
    $p = kx_decide((int)(i('id') ?? 0), $ok, kx_txt(s('reason', 400), 400), 'Sistem yöneticisi (' . $sa['name'] . ')');
    sa_audit($sa, $ok ? 'kx.approve' : 'kx.reject', $p['title'], $p['by_unit']);
    out();
}

/** Genel içerik listesi ve ekleme (panelden, birime girmeden) */
function a_sa_kx_items(): void
{
    need_sa();
    $tool = kx_tool();
    $sc = s('scope', 2) ?: 'g';
    $sid = $sc === 'g' ? 0 : (int)(i('sid') ?? 0);
    out(['items' => array_map('kx_item_out', m_all("SELECT * FROM kx_items WHERE tool = ? AND scope = ? AND sid = ? AND status = 'live' ORDER BY title COLLATE NOCASE", [$tool, $sc, $sid]))]);
}

function a_sa_kx_save(): void
{
    $sa = need_sa();
    global $IN;
    $tool = kx_tool();
    [$title, $data] = kx_clean($tool, is_array($IN['data'] ?? null) ? $IN['data'] : []);
    $json = json_encode($data, JSON_UNESCAPED_UNICODE);
    $who = 'Sistem yöneticisi';
    $now = now();
    $id = (int)(i('id') ?? 0);
    if ($id > 0) {
        $row = m_one("SELECT * FROM kx_items WHERE id = ? AND tool = ? AND status = 'live'", [$id, $tool]) ?? fail('Kayıt bulunamadı. Sayfayı yenileyin.', 404);
        kx_hesap_same($row, $data);
        if ($tool === 'karar') kx_rb_dup('g', 0, $data, $id);
        if ($tool === 'akademi') { kx_ak_dup('g', 0, $data, $id); kx_ak_refs($data, kx_ak_general()); }
        $ver = (int)$row['version'] + 1;
        m_q('UPDATE kx_items SET title = ?, data = ?, version = ?, by_name = ?, by_tid = 0, by_unit = ?, updated_at = ? WHERE id = ?', [$title, $json, $ver, $who, $who, $now, $id]);
        kx_rev($id, $ver, $title, $json, 'edit', $who, $who, null);
    } else {
        if ($tool === 'hesap') kx_hesap_dup('g', 0, $data['calc']);
        if ($tool === 'karar') kx_rb_dup('g', 0, $data);
        if ($tool === 'akademi') { kx_ak_dup('g', 0, $data); kx_ak_refs($data, kx_ak_general()); }
        m_q("INSERT INTO kx_items (tool, scope, sid, base_id, replaces, title, data, status, version, by_name, by_tid, by_unit, created_at, updated_at) VALUES (?, 'g', 0, NULL, NULL, ?, ?, 'live', 1, ?, 0, ?, ?, ?)",
            [$tool, $title, $json, $who, $who, $now, $now]);
        $id = (int)merkez()->lastInsertId();
        kx_rev($id, 1, $title, $json, 'create', $who, $who, null);
    }
    sa_audit($sa, 'kx.save', KX_TOOLS[$tool] . ' · ' . $title, 'Genel');
    out(['id' => $id]);
}

/** Akademi: genel düzeydeki yayında kayıtlar */
function kx_ak_general(): array
{
    return m_all("SELECT * FROM kx_items WHERE tool = 'akademi' AND scope = 'g' AND sid = 0 AND status = 'live'");
}

/**
 * Genel kayıtları dosyadan içe aktar (JSON dizi). Karar Rehberi: rehber kayıtları. Akademi: alan, oynatma listesi, video
 * (alanlar önce, videolar sonra işlenir; listenin alanı / videonun listesi dosyada ya da yayında olmalı).
 * Aynı anahtarlı genel kayıt varsa atlanır ya da (replace) güncellenir.
 */
function a_sa_kx_import(): void
{
    $sa = need_sa();
    global $IN;
    $tool = s('tool', 20);
    if (!in_array($tool, ['doz', 'karar', 'akademi'], true)) fail('İçe aktarma yalnız Doz Hesaplama, Karar Rehberi ve Akademi için.');
    $rows = $IN['items'] ?? null;
    if (!is_array($rows) || !$rows) fail('Dosyada kayıt bulunamadı.');
    if (count($rows) > 2000) fail('Bir seferde en çok 2000 kayıt aktarılır.');
    $replace = !empty($IN['replace']);
    $ak = $tool === 'akademi';
    $dz = $tool === 'doz';
    $have = [];
    foreach (m_all("SELECT id, title, data, version FROM kx_items WHERE tool = ? AND scope = 'g' AND sid = 0 AND status = 'live'", [$tool]) as $x) {
        $o = json_decode((string)$x['data'], true) ?: [];
        if ($dz) $have[mb_strtolower((string)$x['title'], 'UTF-8')] = $x;
        elseif ($ak) $have[($o['kind'] ?? '') . ':' . ($o['key'] ?? '')] = $x;
        elseif (($o['kind'] ?? 'entry') === 'entry') $have[(string)($o['key'] ?? '')] = $x;
    }
    $rows = array_values($rows);
    $idx = array_keys($rows);
    if ($ak) {
        $rank = ['area' => 0, 'list' => 1, 'video' => 2];
        usort($idx, fn($a, $b) => (($rank[is_array($rows[$a]) ? ($rows[$a]['kind'] ?? '') : ''] ?? 3) <=> ($rank[is_array($rows[$b]) ? ($rows[$b]['kind'] ?? '') : ''] ?? 3)) ?: $a <=> $b);
    }
    $who = 'Sistem yöneticisi';
    $now = now();
    $added = 0; $updated = 0; $skipped = 0; $errors = []; $errn = 0; $seen = [];
    $pdo = merkez();
    $pdo->beginTransaction();
    try {
        foreach ($idx as $i) {
            $d = $rows[$i];
            if (!is_array($d)) $r = 'Kayıt nesne olmalı.';
            elseif ($dz) { $GLOBALS['kx_throw'] = true; try { $r = kx_clean_doz($d); } catch (KxErr $e) { $r = $e->getMessage(); } finally { $GLOBALS['kx_throw'] = false; } }
            else $r = $ak ? kx_ak_check($d) : kx_rb_check(array_merge($d, ['kind' => 'entry']));
            if (!is_string($r) && $ak && $r[1]['kind'] !== 'area') {
                $ref = $r[1]['kind'] === 'list' ? 'area:' . $r[1]['area'] : 'list:' . $r[1]['list'];
                if (!isset($have[$ref]) && !isset($seen[$ref])) $r = $r[1]['kind'] === 'list' ? 'Alan bulunamadı: ' . $r[1]['area'] : 'Oynatma listesi bulunamadı: ' . $r[1]['list'];
            }
            if (is_string($r)) { $errn++; if (count($errors) < 50) $errors[] = ['row' => $i + 1, 'name' => is_array($d) ? mb_substr((string)($d['name'] ?? ''), 0, 80) : '', 'error' => $r]; continue; }
            [$title, $data] = $r;
            $hk = $dz ? mb_strtolower($title, 'UTF-8') : ($ak ? $data['kind'] . ':' . $data['key'] : $data['key']);
            if (isset($seen[$hk])) { $skipped++; continue; }
            $seen[$hk] = true;
            $json = json_encode($data, JSON_UNESCAPED_UNICODE);
            if (isset($have[$hk])) {
                if (!$replace) { $skipped++; continue; }
                $h = $have[$hk];
                $ver = (int)$h['version'] + 1;
                m_q('UPDATE kx_items SET title = ?, data = ?, version = ?, by_name = ?, by_tid = 0, by_unit = ?, updated_at = ? WHERE id = ?', [$title, $json, $ver, $who, $who, $now, (int)$h['id']]);
                kx_rev((int)$h['id'], $ver, $title, $json, 'edit', $who, $who, null);
                $updated++;
                continue;
            }
            m_q("INSERT INTO kx_items (tool, scope, sid, base_id, replaces, title, data, status, version, by_name, by_tid, by_unit, created_at, updated_at) VALUES (?, 'g', 0, NULL, NULL, ?, ?, 'live', 1, ?, 0, ?, ?, ?)",
                [$tool, $title, $json, $who, $who, $now, $now]);
            kx_rev((int)$pdo->lastInsertId(), 1, $title, $json, 'create', $who, $who, null);
            $added++;
        }
        $pdo->commit();
    } catch (Throwable $e) { $pdo->rollBack(); throw $e; }
    sa_audit($sa, 'kx.import', KX_TOOLS[$tool], $added . ' eklendi, ' . $updated . ' güncellendi, ' . $skipped . ' atlandı, ' . $errn . ' hatalı');
    out(['added' => $added, 'updated' => $updated, 'skipped' => $skipped, 'errors' => $errors, 'error_count' => $errn]);
}

function a_sa_kx_delete(): void
{
    $sa = need_sa();
    $row = m_one("SELECT * FROM kx_items WHERE id = ? AND status = 'live'", [(int)(i('id') ?? 0)]) ?? fail('Kayıt bulunamadı. Sayfayı yenileyin.', 404);
    if ($row['tool'] === 'akademi') kx_ak_children($row);
    m_q("UPDATE kx_items SET status = 'archived', updated_at = ? WHERE id = ?", [now(), (int)$row['id']]);
    m_q("DELETE FROM kx_items WHERE replaces = ? AND status IN ('pending', 'rejected')", [(int)$row['id']]);
    kx_rev((int)$row['id'], (int)$row['version'], $row['title'], (string)$row['data'], 'archive', 'Sistem yöneticisi', 'Sistem yöneticisi', null);
    sa_audit($sa, 'kx.delete', $row['title'], KX_SCOPES[$row['scope']] ?? '');
    out();
}

/**
 * Kullanım istatistikleri: level g (hastaneler) | h (hastanenin birimleri) | t (birimin kişileri); son N gün; isteğe bağlı araç.
 * Kişi adları birimin veritabanından okunur (yalnız ad; içerik değil).
 */
function a_sa_kx_stats(): void
{
    need_sa();
    $days = (int)(i('days') ?? 30);
    if (!in_array($days, [7, 30, 90, 365], true)) $days = 30;
    $from = date('Y-m-d', time() - ($days - 1) * 86400);
    $level = s('level', 2) ?: 'g';
    $id = (int)(i('id') ?? 0);
    $tool = s('tool', 20);
    $w = 'day >= ?'; $p = [$from];
    if ($tool !== '') { if (!isset(KX_TOOLS[$tool])) fail('Araç bulunamadı.'); $w .= ' AND tool = ?'; $p[] = $tool; }
    $title = 'Tüm hastaneler';
    if ($level === 'h') { $h = m_one('SELECT * FROM hospitals WHERE id = ?', [$id]) ?? fail('Hastane bulunamadı.', 404); $w .= ' AND hid = ?'; $p[] = $id; $title = (string)$h['name']; }
    elseif ($level === 't') { $t = m_one('SELECT * FROM tenants WHERE id = ?', [$id]) ?? fail('Birim bulunamadı.', 404); $w .= ' AND tid = ?'; $p[] = $id; $title = (string)$t['name']; }
    else $level = 'g';
    $sum = function (string $extra = '', array $ep = [], string $group = '') use ($w, $p): array {
        $sel = $group !== '' ? $group . ' AS k, ' : '';
        return m_all("SELECT {$sel}SUM(CASE WHEN ev = 'open' THEN n ELSE 0 END) AS opens, SUM(CASE WHEN ev = 'calc' OR ev LIKE 'c:%' OR ev LIKE 'r:%' OR ev LIKE 'v:%' THEN n ELSE 0 END) AS calcs,
            COUNT(DISTINCT tid || ':' || uid) AS users, COUNT(DISTINCT tid) AS units, MAX(day) AS last FROM kx_usage WHERE $w$extra" . ($group !== '' ? " GROUP BY $group" : ''), array_merge($p, $ep));
    };
    $num = fn(array $r): array => ['opens' => (int)($r['opens'] ?? 0), 'calcs' => (int)($r['calcs'] ?? 0), 'users' => (int)($r['users'] ?? 0), 'units' => (int)($r['units'] ?? 0), 'last' => $r['last'] ?? null];
    $total = $num($sum()[0] ?? []);
    $series = [];
    foreach ($sum('', [], 'day') as $r) $series[$r['k']] = $num($r);
    $byTool = [];
    foreach ($sum('', [], 'tool') as $r) $byTool[] = ['key' => $r['k'], 'name' => KX_TOOLS[$r['k']] ?? $r['k']] + $num($r);
    $rows = [];
    if ($level === 'g') {
        $names = [];
        foreach (m_all('SELECT id, name FROM hospitals') as $h) $names[(int)$h['id']] = $h['name'];
        foreach ($sum('', [], 'hid') as $r) $rows[] = ['id' => (int)$r['k'], 'name' => $names[(int)$r['k']] ?? 'Silinmiş hastane', 'kind' => 'h'] + $num($r);
    } elseif ($level === 'h') {
        $names = [];
        foreach (m_all('SELECT id, name FROM tenants WHERE hospital_id = ?', [$id]) as $t) $names[(int)$t['id']] = $t['name'];
        foreach ($sum('', [], 'tid') as $r) $rows[] = ['id' => (int)$r['k'], 'name' => $names[(int)$r['k']] ?? 'Silinmiş birim', 'kind' => 't'] + $num($r);
    } else {
        $names = [];
        $pdo = isset($t) ? nm_tenant_peek($t) : null;
        if ($pdo) { try { foreach ($pdo->query('SELECT id, name FROM users')->fetchAll() as $u) $names[(int)$u['id']] = (string)$u['name']; } catch (Throwable $e) { /* yeni birim */ } }
        foreach ($sum('', [], 'uid') as $r) $rows[] = ['id' => (int)$r['k'], 'name' => $names[(int)$r['k']] ?? 'Silinmiş kişi', 'kind' => 'u'] + $num($r);
    }
    usort($rows, fn($a, $b) => ($b['opens'] + $b['calcs']) <=> ($a['opens'] + $a['calcs']));
    // En çok kullanılan hesaplayıcılar (aynı süzgeçle)
    $calcs = [];
    if ($tool === '' || $tool === 'hesap') {
        foreach (m_all("SELECT ev, SUM(n) AS n, COUNT(DISTINCT tid || ':' || uid) AS users FROM kx_usage WHERE $w AND tool = 'hesap' AND ev LIKE 'c:%' GROUP BY ev ORDER BY SUM(n) DESC LIMIT 30", $p) as $r) {
            $calcs[] = ['key' => substr((string)$r['ev'], 2), 'n' => (int)$r['n'], 'users' => (int)$r['users']];
        }
    }
    // En çok açılan rehber kayıtları
    $guides = [];
    if ($tool === '' || $tool === 'karar') {
        foreach (m_all("SELECT ev, SUM(n) AS n, COUNT(DISTINCT tid || ':' || uid) AS users FROM kx_usage WHERE $w AND tool = 'karar' AND ev LIKE 'r:%' GROUP BY ev ORDER BY SUM(n) DESC LIMIT 30", $p) as $r) {
            $k = substr((string)$r['ev'], 2);
            $nm = null;
            foreach (m_all("SELECT title, data FROM kx_items WHERE tool = 'karar' AND status = 'live' AND data LIKE ? LIMIT 20", ['%"key":"' . $k . '"%']) as $x) {
                $o = json_decode((string)$x['data'], true) ?: [];
                if (($o['key'] ?? '') === $k && ($o['kind'] ?? '') === 'entry') { $nm = (string)$x['title']; break; }
            }
            $guides[] = ['key' => $k, 'name' => $nm ?? $k, 'n' => (int)$r['n'], 'users' => (int)$r['users']];
        }
    }
    // En çok izlenen Akademi videoları
    $videos = [];
    if ($tool === '' || $tool === 'akademi') {
        $vn = [];
        foreach (m_all("SELECT title, data FROM kx_items WHERE tool = 'akademi' AND status = 'live' AND data LIKE '%\"kind\":\"video\"%'") as $x) {
            $o = json_decode((string)$x['data'], true) ?: [];
            if (($o['kind'] ?? '') === 'video' && !isset($vn[$o['key'] ?? ''])) $vn[(string)$o['key']] = (string)$x['title'];
        }
        foreach (m_all("SELECT ev, SUM(n) AS n, COUNT(DISTINCT tid || ':' || uid) AS users FROM kx_usage WHERE $w AND tool = 'akademi' AND ev LIKE 'v:%' GROUP BY ev ORDER BY SUM(n) DESC LIMIT 30", $p) as $r) {
            $k = substr((string)$r['ev'], 2);
            $videos[] = ['key' => $k, 'name' => $vn[$k] ?? 'Kaldırılmış video', 'n' => (int)$r['n'], 'users' => (int)$r['users']];
        }
    }
    out(['level' => $level, 'id' => $id, 'title' => $title, 'from' => $from, 'to' => date('Y-m-d'), 'days' => $days, 'total' => $total, 'series' => (object)$series, 'tools' => $byTool, 'rows' => $rows, 'calcs' => $calcs, 'guides' => $guides, 'videos' => $videos]);
}

/* ---------------- Kan Gazı: görüntüden okuma (5.5.0) ----------------
   Yorum ve hesaplar tarayıcıda yapılır; sunucu yalnız sistem yöneticisi açtıysa cihaz çıktısının fotoğrafını
   görüntü okuma servisiyle okuyup sayıları döndürür. Görüntü diske yazılmaz, kaydedilmez, günlüğe konmaz. */
const KG_ENDPOINT = 'https://api.openai.com/v1/responses';
const KG_FIELDS = ['ph' => [6.5, 8.0], 'pco2' => [5, 180], 'po2' => [5, 700], 'hco3' => [1, 60], 'be' => [-40, 40], 'so2' => [0, 100], 'cthb' => [1, 30],
    'hct' => [1, 80], 'fcohb' => [0, 100], 'fmethb' => [0, 100], 'na' => [80, 220], 'k' => [1, 12], 'ca' => [0.1, 5], 'cl' => [50, 180],
    'glucose' => [5, 1500], 'lactate' => [0, 30], 'anion_gap' => [-10, 60], 'mosmc' => [100, 500]];
const KG_MODEL_DEF = 'gpt-4.1-mini';
const KG_LIMIT_DEF = 30;

function kg_key(): string
{
    return hash('sha256', 'kg|' . (function_exists('nm_multi') && nm_multi() ? m_setting('secret') : '') . '|' . (defined('DB_PASS') ? DB_PASS : '') . '|' . NM_ROOT, true);
}
function kg_enc(string $v): string { $iv = random_bytes(12); $c = openssl_encrypt($v, 'aes-256-gcm', kg_key(), OPENSSL_RAW_DATA, $iv, $tag); return base64_encode($iv . $tag . $c); }
function kg_dec(string $v): string
{
    $b = base64_decode($v, true);
    if ($b === false || strlen($b) < 29) return '';
    $p = openssl_decrypt(substr($b, 28), 'aes-256-gcm', kg_key(), OPENSSL_RAW_DATA, substr($b, 0, 12), substr($b, 12, 16));
    return $p === false ? '' : $p;
}
function kg_g(string $k, string $def = ''): string
{
    $v = m_val("SELECT v FROM kx_cfg WHERE scope = 'g' AND sid = 0 AND tool = 'kangazi' AND k = ?", [$k]);
    return $v === null ? $def : (string)$v;
}
function kg_g_set(string $k, ?string $v): void
{
    if ($v === null) m_q("DELETE FROM kx_cfg WHERE scope = 'g' AND sid = 0 AND tool = 'kangazi' AND k = ?", [$k]);
    else m_q("INSERT OR REPLACE INTO kx_cfg (scope, sid, tool, k, v) VALUES ('g', 0, 'kangazi', ?, ?)", [$k, $v]);
}
function kg_cfg_out(): array
{
    return ['ocr_on' => kg_g('ocr_on') === '1', 'key_set' => kg_g('ocr_key') !== '', 'model' => kg_g('ocr_model', KG_MODEL_DEF),
        'limit' => (int)kg_g('ocr_limit', (string)KG_LIMIT_DEF), 'curl' => function_exists('curl_init'), 'openssl' => function_exists('openssl_encrypt')];
}
/** Görüntüden okuma bu kullanıcıya açık mı (araç ekranı sorar) */
function kg_ocr_ready(): bool
{
    return kx_on() && kg_g('ocr_on') === '1' && kg_g('ocr_key') !== '' && function_exists('curl_init');
}

function a_sa_kg_cfg(): void
{
    $sa = need_sa();
    global $IN;
    $log = [];
    if (array_key_exists('ocr_on', $IN)) { $on = b('ocr_on'); kg_g_set('ocr_on', $on ? '1' : null); $log[] = $on ? 'okuma açık' : 'okuma kapalı'; }
    if (array_key_exists('model', $IN)) {
        $m = trim((string)$IN['model']);
        if ($m !== '' && !preg_match('/^[A-Za-z0-9][A-Za-z0-9._:-]{1,59}$/', $m)) fail('Model adı geçersiz.');
        kg_g_set('ocr_model', $m === '' || $m === KG_MODEL_DEF ? null : $m); $log[] = 'model ' . ($m ?: KG_MODEL_DEF);
    }
    if (array_key_exists('limit', $IN)) {
        $l = (int)$IN['limit'];
        if ($l < 1 || $l > 500) fail('Günlük sınır 1–500 arasında olmalı.');
        kg_g_set('ocr_limit', $l === KG_LIMIT_DEF ? null : (string)$l); $log[] = 'kişi başı günde ' . $l;
    }
    if (array_key_exists('key', $IN)) {
        $k = trim((string)$IN['key']);
        if ($k === '') { kg_g_set('ocr_key', null); $log[] = 'API anahtarı silindi'; }
        else {
            if (!function_exists('openssl_encrypt')) fail('Sunucuda OpenSSL yok; anahtar şifrelenemez.');
            if (strlen($k) < 20 || strlen($k) > 300 || preg_match('/\s/', $k)) fail('API anahtarı geçersiz görünüyor.');
            kg_g_set('ocr_key', kg_enc($k)); $log[] = 'API anahtarı değişti';
        }
    }
    if (kg_g('ocr_on') === '1' && kg_g('ocr_key') === '') { kg_g_set('ocr_on', null); $log[] = 'anahtar olmadığından okuma kapalı'; }
    sa_audit($sa, 'kx.cfg', 'Kan Gazı · görüntüden okuma', implode(', ', $log));
    out(['kg' => kg_cfg_out()]);
}

/** Araç ekranı: görüntüden okuma açık mı, bugün kaç hak kaldı */
function a_kg_info(): void
{
    [$me, $t] = kx_need('kangazi');
    $ready = kg_ocr_ready();
    $limit = max(1, (int)kg_g('ocr_limit', (string)KG_LIMIT_DEF));
    $used = $ready ? (int)m_val("SELECT SUM(n) FROM kx_usage WHERE day = ? AND tid = ? AND uid = ? AND tool = 'kangazi' AND ev = 'ocr'", [date('Y-m-d'), (int)($t['id'] ?? 0), (int)$me['id']]) : 0;
    out(['ocr' => $ready, 'left' => $ready && !kx_is_sa($me) ? max(0, $limit - $used) : null]);
}

/** Cihaz çıktısının fotoğrafından değerleri okur. Görüntü yalnız bu istekte bellekte durur. */
function a_kg_ocr(): void
{
    [$me, $t] = kx_need('kangazi');
    if (!kg_ocr_ready()) fail('Görüntüden okuma kapalı. Değerleri elle girin.', 403);
    $img = (string)($GLOBALS['IN']['img'] ?? '');
    if (!preg_match('#^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$#', $img, $mm)) fail('Görüntü okunamadı. JPEG ya da PNG fotoğraf seçin.');
    if (strlen($mm[2]) > 4200000) fail('Görüntü çok büyük.');
    $bin = base64_decode($mm[2], true);
    if ($bin === false || strlen($bin) < 2000) fail('Görüntü okunamadı.');
    $limit = max(1, (int)kg_g('ocr_limit', (string)KG_LIMIT_DEF));
    $tid = (int)($t['id'] ?? 0);
    $used = (int)m_val("SELECT SUM(n) FROM kx_usage WHERE day = ? AND tid = ? AND uid = ? AND tool = 'kangazi' AND ev = 'ocr'", [date('Y-m-d'), $tid, (int)$me['id']]);
    if (!kx_is_sa($me) && $used >= $limit) fail('Bugünkü görüntüden okuma sınırınız (' . $limit . ') doldu. Değerleri elle girin.', 429);
    $key = kg_dec(kg_g('ocr_key'));
    if ($key === '') fail('Görüntüden okuma şu an kullanılamıyor (anahtar çözülemedi). Sistem yöneticisine bildirin.', 503);
    $num = ['type' => ['number', 'null']];
    $props = [];
    foreach (array_keys(KG_FIELDS) as $f) $props[$f] = $num;
    $schema = ['type' => 'object', 'additionalProperties' => false, 'properties' => [
        'fields' => ['type' => 'object', 'additionalProperties' => false, 'properties' => $props, 'required' => array_keys(KG_FIELDS)],
        'pressure_unit' => ['type' => ['string', 'null'], 'enum' => ['mmHg', 'kPa', null]],
        'glucose_unit' => ['type' => ['string', 'null'], 'enum' => ['mg/dL', 'mmol/L', null]],
        'notes' => ['type' => 'array', 'items' => ['type' => 'string']]],
        'required' => ['fields', 'pressure_unit', 'glucose_unit', 'notes']];
    $prompt = 'Bu görsel bir kan gazı cihazının çıktısıdır. Yalnız gerçekten okunabilen sayıları çıkar; tahmin etme, uydurma. Görünmeyen ya da emin olmadığın değeri null bırak. '
        . 'Ondalık ayırıcı olarak nokta kullan. Eksi / artı işaretini koru (özellikle BE / cBase). Hastanın sıcaklığına göre düzeltilmiş (T) değerler değil, 37 °C değerlerini al. '
        . 'Alanlar: ph, pco2, po2, hco3 (aktüel / cHCO3-), be (cBase(B) ya da BE(B); yoksa BE(ecf)), so2, cthb (g/dL), hct (%), fcohb, fmethb (%), na, k, ca (iyonize, mmol/L), cl, glucose, lactate (mmol/L), anion_gap, mosmc. '
        . 'pressure_unit: pCO2 / pO2 birimi (mmHg ya da kPa). glucose_unit: mg/dL ya da mmol/L. Birim çevirme yapma; sayıyı cihazda yazdığı gibi ver. '
        . 'Hasta adı, kimlik numarası, protokol numarası gibi kişisel bilgileri hiçbir alana ya da nota yazma. notes kısa olsun.';
    $payload = ['model' => kg_g('ocr_model', KG_MODEL_DEF), 'temperature' => 0, 'max_output_tokens' => 800, 'store' => false,
        'input' => [['role' => 'user', 'content' => [['type' => 'input_text', 'text' => $prompt], ['type' => 'input_image', 'image_url' => $img, 'detail' => 'high']]]],
        'text' => ['format' => ['type' => 'json_schema', 'name' => 'abg_values', 'schema' => $schema, 'strict' => true]]];
    unset($img, $bin, $GLOBALS['IN']['img']);
    $body = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    unset($payload);
    $ch = curl_init(KG_ENDPOINT);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_POSTFIELDS => $body, CURLOPT_TIMEOUT => 60, CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $key, 'Content-Type: application/json'], CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2]);
    $raw = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    unset($body);
    // Sınır başarılı ya da başarısız her denemede sayılır (maliyet denetimi); SA sayılmaz
    if ($tid > 0 && !kx_is_sa($me)) m_q('INSERT INTO kx_usage (day, hid, tid, uid, tool, ev, n) VALUES (?, ?, ?, ?, ?, ?, 1) ON CONFLICT (day, tid, uid, tool, ev) DO UPDATE SET n = n + 1',
        [date('Y-m-d'), (int)$t['hospital_id'], $tid, (int)$me['id'], 'kangazi', 'ocr']);
    if ($raw === false) fail('Okuma servisine bağlanılamadı. Değerleri elle girin.', 502);
    $dec = json_decode((string)$raw, true);
    if ($code < 200 || $code >= 300) {
        $m = is_array($dec) ? (string)($dec['error']['message'] ?? '') : '';
        error_log('kg.ocr HTTP ' . $code . ' ' . mb_substr($m, 0, 200));
        fail($code === 401 ? 'Okuma servisi anahtarı geçersiz. Sistem yöneticisine bildirin.' : ($code === 429 ? 'Okuma servisi şu an yoğun ya da kota doldu. Biraz sonra deneyin ya da elle girin.' : 'Okuma servisi hata verdi (' . $code . '). Değerleri elle girin.'), 502);
    }
    $txt = null;
    if (is_array($dec)) {
        if (!empty($dec['output_text']) && is_string($dec['output_text'])) $txt = $dec['output_text'];
        else foreach ((array)($dec['output'] ?? []) as $it) foreach ((array)($it['content'] ?? []) as $c) if ($txt === null && is_string($c['text'] ?? null) && $c['text'] !== '') $txt = $c['text'];
    }
    $res = $txt !== null ? json_decode($txt, true) : null;
    if (!is_array($res) || !is_array($res['fields'] ?? null)) fail('Görüntüdeki değerler okunamadı. Daha net, düz bir fotoğraf deneyin ya da elle girin.', 422);
    $fields = [];
    foreach (KG_FIELDS as $f => [$lo, $hi]) {
        $v = $res['fields'][$f] ?? null;
        if (is_string($v)) $v = str_replace(',', '.', trim($v));
        if ($v === null || $v === '' || !is_numeric($v)) continue;
        $v = (float)$v;
        if ($f === 'pco2' || $f === 'po2') { if (($res['pressure_unit'] ?? '') === 'kPa') $v *= 7.50062; }
        if ($f === 'glucose' && ($res['glucose_unit'] ?? '') === 'mmol/L') $v *= 18.016;
        if ($v < $lo || $v > $hi) continue;
        $fields[$f] = round($v, $f === 'ph' ? 3 : 2);
    }
    $notes = [];
    foreach (array_slice((array)($res['notes'] ?? []), 0, 4) as $n) if (is_string($n) && trim($n) !== '') $notes[] = mb_substr(trim($n), 0, 160);
    if (!$fields) fail('Görüntüde kan gazı değeri bulunamadı. Daha net bir fotoğraf deneyin ya da elle girin.', 422);
    out(['fields' => (object)$fields, 'pressure_unit' => $res['pressure_unit'] ?? null, 'glucose_unit' => $res['glucose_unit'] ?? null, 'notes' => $notes,
        'left' => kx_is_sa($me) ? null : max(0, $limit - $used - 1)]);
}

return [
    'kx.list' => 'a_kx_list',
    'kx.save' => 'a_kx_save',
    'kx.delete' => 'a_kx_delete',
    'kx.history' => 'a_kx_history',
    'kx.decide' => 'a_kx_decide',
    'kx.hit' => 'a_kx_hit',
    'sa.kx.get' => 'a_sa_kx_get',
    'sa.kx.cfg' => 'a_sa_kx_cfg',
    'sa.kx.decide' => 'a_sa_kx_decide',
    'sa.kx.items' => 'a_sa_kx_items',
    'sa.kx.save' => 'a_sa_kx_save',
    'sa.kx.delete' => 'a_sa_kx_delete',
    'sa.kx.import' => 'a_sa_kx_import',
    'sa.kx.stats' => 'a_sa_kx_stats',
    'kg.info' => 'a_kg_info',
    'kg.ocr' => 'a_kg_ocr',
    'sa.kg.cfg' => 'a_sa_kg_cfg',
];
