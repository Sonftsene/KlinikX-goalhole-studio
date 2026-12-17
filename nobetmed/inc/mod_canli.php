<?php
/**
 * dupcii — Canlı nöbet tablosu (5.10.0)
 *
 * Bir listenin aylık Excel’i portalda E-Tablolar gibi düzenlenir; Excel yeniden üretilmez:
 *  - Taban dosya (yüklenen .xlsx’in kopyası) korumalı data/canli/ klasöründe durur; değişen hücreler lv_cells’te tutulur.
 *    İndirirken ve ekibe yayınlarken yalnız değişen hücrelerin değeri sayfa XML’ine yazılır: stil, logo, birleştirme, yazdırma
 *    ayarı, imza alanları aynen kalır.
 *  - Yalnız nöbet hücreleri (kişi satırı × ayın günü) değişir. Ad, unvan, başlık, saat sütunları elle değiştirilemez; saat
 *    sütunları (gereken / çalışılan / fazla) vardiya sözlüğü ve Ayarlar › Tatiller’e göre yeniden hesaplanır.
 *  - Taslak ay (Ay ekle) kimseye görünmez, nöbetleri takvime işlenmez. Yayına alınınca listenin o ayının yeni sürümü olur
 *    (duyuru + bildirim); yayındaki ayda her değişiklik birkaç saniyede listeye, Takvimim’e, Kim nöbette’ye işlenir
 *    (roster_shifts_apply), nöbeti değişen kişiye toplu bildirim gider. Geçmiş aylar yalnız görüntülenir.
 *  - Aynı aya yeni Excel yüklenirse canlı tablo o dosyaya geçer (lv_rebase).
 */
declare(strict_types=1);

const LV_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const LV_MAXLEN = 20;
const LV_MONTHS_UP = ['OCAK', 'ŞUBAT', 'MART', 'NİSAN', 'MAYIS', 'HAZİRAN', 'TEMMUZ', 'AĞUSTOS', 'EYLÜL', 'EKİM', 'KASIM', 'ARALIK'];
const LV_MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const LV_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const LV_DAYS_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

function lv_ensure(): void
{
    static $done = false;
    if ($done) return;
    $done = true;
    if (setting('lv_schema', '') === '1') return;
    $my = DB_DRIVER === 'mysql';
    $pk = $my ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $end = $my ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : '';
    $txt = $my ? 'MEDIUMTEXT' : 'TEXT';
    db()->exec("CREATE TABLE IF NOT EXISTS lv_sheets (id $pk, roster_id INT NOT NULL, ym VARCHAR(7) NOT NULL, status VARCHAR(10) NOT NULL DEFAULT 'draft',
        base VARCHAR(80) NOT NULL, base_rev INT NOT NULL DEFAULT 1, src_att INT NULL, out_att INT NULL, rev INT NOT NULL DEFAULT 0, synced INT NOT NULL DEFAULT 0,
        sync_lock INT NULL, notified INT NOT NULL DEFAULT 0, snap $txt NULL, layout $txt NOT NULL, created_by INT NULL, by_name VARCHAR(120) NOT NULL DEFAULT '',
        created_at VARCHAR(19) NOT NULL, updated_at VARCHAR(19) NOT NULL, published_at VARCHAR(19) NULL)$end");
    db()->exec("CREATE TABLE IF NOT EXISTS lv_cells (id $pk, sheet_id INT NOT NULL, ref VARCHAR(12) NOT NULL, val VARCHAR(40) NOT NULL DEFAULT '', rev INT NOT NULL DEFAULT 0)$end");
    db()->exec("CREATE TABLE IF NOT EXISTS lv_log (id $pk, sheet_id INT NOT NULL, rev INT NOT NULL, ref VARCHAR(12) NULL, old_v VARCHAR(40) NULL, new_v VARCHAR(40) NULL,
        person VARCHAR(120) NULL, day INT NULL, ev VARCHAR(200) NULL, is_undo INT NOT NULL DEFAULT 0, user_id INT NULL, user_name VARCHAR(120) NOT NULL DEFAULT '', at VARCHAR(19) NOT NULL)$end");
    db()->exec("CREATE TABLE IF NOT EXISTS lv_seen (id $pk, sheet_id INT NOT NULL, user_id INT NOT NULL, name VARCHAR(120) NOT NULL DEFAULT '', ref VARCHAR(12) NULL, editor INT NOT NULL DEFAULT 0, at INT NOT NULL)$end");
    foreach (['CREATE INDEX idx_lv_sheets ON lv_sheets (roster_id, ym)', 'CREATE INDEX idx_lv_cells ON lv_cells (sheet_id, ref)', 'CREATE INDEX idx_lv_log ON lv_log (sheet_id, rev)', 'CREATE INDEX idx_lv_seen ON lv_seen (sheet_id, user_id)'] as $x) {
        try { db()->exec($x); } catch (Throwable $e) { /* var */ }
    }
    set_setting('lv_schema', '1');
}

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                         */
/* ------------------------------------------------------------------ */

function lv_dir(): string
{
    $d = nm_data_dir() . '/canli';
    if (!is_dir($d)) @mkdir($d, 0700, true);
    if (!is_file($d . '/.htaccess')) @file_put_contents($d . '/.htaccess', "Require all denied\nDeny from all\n");
    return $d;
}
function lv_path(array $s): string { return lv_dir() . '/' . basename((string)$s['base']); }
function lv_ym_ok(string $ym): bool { return (bool)preg_match('/^20\d\d-(0[1-9]|1[0-2])$/', $ym); }
function lv_label(string $ym): string { return LV_MONTHS[(int)substr($ym, 5, 2) - 1] . ' ' . substr($ym, 0, 4); }
function lv_dim(string $ym): int { return (int)date('t', strtotime($ym . '-01')); }
function lv_dow(string $ym, int $d): int { return (int)date('w', strtotime($ym . '-' . str_pad((string)$d, 2, '0', STR_PAD_LEFT))); }
function lv_kind(string $ym): string { $c = date('Y-m'); return $ym < $c ? 'past' : ($ym === $c ? 'current' : 'future'); }
function lv_col_n(string $c): int { $n = 0; foreach (str_split($c) as $ch) $n = $n * 26 + ord($ch) - 64; return $n; }
function lv_col_s(int $n): string { $s = ''; while ($n > 0) { $m = ($n - 1) % 26; $s = chr(65 + $m) . $s; $n = intdiv($n - 1, 26); } return $s; }
function lv_ref(string $r): ?array { return preg_match('/^([A-Z]{1,3})(\d{1,5})$/', $r, $m) ? [$m[1], (int)$m[2]] : null; }
function lv_upper(string $s): string { return mb_strtoupper(strtr($s, ['i' => 'İ', 'ı' => 'I'])); }
function lv_lower(string $s): string { return mb_strtolower(strtr($s, ['İ' => 'i', 'I' => 'ı'])); }
function lv_val(string $v): string { return mb_substr(trim(preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $v)), 0, LV_MAXLEN); }
function lv_tmp(): string { return lv_dir() . '/t_' . bin2hex(random_bytes(8)) . '.xlsx'; }
function lv_parser(): void { if (!gs_load_parser()) fail('Sunucuda Excel okuyucu eksik.', 500); }

/** Çalışma kitabındaki sayfa dosyaları (grafik sayfaları hariç, xlsx_read sırasıyla) */
function lv_sheet_paths(ZipArchive $z): array
{
    $wbPath = 'xl/workbook.xml';
    $root = $z->getFromName('_rels/.rels');
    if ($root !== false) foreach (xlsx_rels($root, '') as $rel) if (preg_match('~/officeDocument$~', $rel['type'])) { $wbPath = $rel['target']; break; }
    $wb = (string)$z->getFromName($wbPath);
    $dir = str_contains($wbPath, '/') ? substr($wbPath, 0, strrpos($wbPath, '/') + 1) : '';
    $relsXml = $z->getFromName($dir . '_rels/' . basename($wbPath) . '.rels');
    $rels = [];
    if ($relsXml !== false) foreach (xlsx_rels($relsXml, $dir) as $rel) $rels[$rel['id']] = $rel;
    $o = [];
    if (preg_match_all('/<(?:\w+:)?sheet\b[^>]*>/', $wb, $mm)) {
        foreach ($mm[0] as $tag) {
            if (!preg_match('/\br:id="([^"]+)"/', $tag, $id) && !preg_match('/\bid="([^"]+)"/', $tag, $id)) continue;
            $rel = $rels[$id[1]] ?? null;
            if (!$rel || !preg_match('~/worksheet$~', $rel['type'])) continue;
            $o[] = ltrim($rel['target'], '/');
        }
    }
    return [$wbPath, $o];
}

/**
 * Tablo düzeni (Excel koordinatları): ad / unvan sütunu, gün numaraları satırı, gün adları satırı, gün sütunları, kişi satırları,
 * saat sütunları; ayrıca kişi satırlarındaki taban değerler (saat hesabı ve değişiklik kaydı için)
 */
function lv_layout(string $file): array
{
    lv_parser();
    $model = xlsx_read($file);
    $sheets = $model['sheets'];
    $order = array_unique(array_merge([(int)($model['active'] ?? 0)], array_keys($sheets)));
    $idx = sp_dict_index(gs_dict());
    $g = null; $V = null; $si = 0;
    foreach ($order as $i) {
        if (!isset($sheets[$i]) || !empty($sheets[$i]['hidden'])) continue;
        $V = sp_sheet_view($sheets[$i]);
        try { $g = sp_grid($V, $idx); } catch (Throwable $e) { $g = null; }
        if ($g) { $si = $i; break; }
    }
    if (!$g) fail('Bu Excel’de kişi satırları ve gün sütunları bulunamadı. Canlı tablo “adlar alt alta, günler yan yana” biçimindeki listelerde çalışır.', 422);
    $z = new ZipArchive();
    if ($z->open($file, ZipArchive::RDONLY) !== true) fail('Excel dosyası açılamadı.', 422);
    [$wbPath, $paths] = lv_sheet_paths($z);
    if (!isset($paths[$si])) { $z->close(); fail('Excel sayfası bulunamadı.', 422); }
    $txt = fn(int $r, int $c): string => (string)($V['ct'][$r * 100000 + $c] ?? '');
    $raw = fn(int $r, int $c): string => (string)($V['raw'][$r * 100000 + $c] ?? '');
    $hr = (int)$g['hdr']['r'];
    $days = [];
    foreach ($g['hdr']['colDay'] as $c => $d) if (!isset($days[(int)$d])) $days[(int)$d] = lv_col_s((int)$c + 1);
    ksort($days);
    $rows = [];
    foreach (array_keys($g['dataRows']) as $r) if ((int)$r !== $hr) $rows[] = (int)$r + 1;
    sort($rows);
    $wd = !empty($g['wdRow']) ? (int)$g['wdRow']['r'] + 1 : null;
    $dayRow = $hr + 1;
    // Başlık satırı (yapışkan sütunların başladığı yer): gün satırlarının üstünde ad sütununda yazı olan ilk satır
    $head = min($dayRow, $wd ?? $dayRow);
    // Saat sütunları: son günün sağında başlığında “gereken / çalışılan / fazla” geçen sütunlar
    $lastC = max(array_map('lv_col_n', $days));
    $need = $work = $over = null;
    for ($r = max(0, $head - 3); $r <= $dayRow; $r++) {
        for ($c = $lastC; $c < $lastC + 12; $c++) {
            $t = lv_lower($txt($r, $c));
            if ($t === '') continue;
            $col = lv_col_s($c + 1);
            if ($need === null && str_contains($t, 'gereken')) $need = $col;
            elseif ($work === null && (str_contains($t, 'çalışılan') || str_contains($t, 'calisilan') || str_contains($t, 'çalıştığı'))) $work = $col;
            elseif ($over === null && str_contains($t, 'fazla')) $over = $col;
        }
    }
    $base = [];
    $cols = array_values($days);
    foreach ([$need, $work, $over] as $x) if ($x) $cols[] = $x;
    $nameCol = lv_col_s((int)$g['nameCol'] + 1);
    $titleCol = (int)$g['titleCol'] >= 0 ? lv_col_s((int)$g['titleCol'] + 1) : null;
    foreach ($rows as $rn) {
        foreach (array_merge($cols, array_filter([$nameCol, $titleCol])) as $col) {
            $v = $raw($rn - 1, lv_col_n($col) - 1);
            if ($v !== '') $base[$col . $rn] = $v;
        }
    }
    try { $sty = lv_style_map($z, $paths[$si], $rows, $days, $raw); } catch (Throwable $e) { $sty = null; }
    $z->close();
    foreach ($days as $d => $col) {
        $v = $raw($hr, lv_col_n($col) - 1);
        if ($v !== '') $base[$col . $dayRow] = $v;
        if ($wd) { $v = $raw($wd - 1, lv_col_n($col) - 1); if ($v !== '') $base[$col . $wd] = $v; }
    }
    return ['sheet' => $si, 'path' => $paths[$si], 'wb' => $wbPath, 'sheetName' => (string)$sheets[$si]['name'], 'nameCol' => $nameCol, 'titleCol' => $titleCol,
        'headRow' => $head, 'dayRow' => $dayRow, 'wdRow' => $wd && $wd !== $dayRow ? $wd : null, 'days' => $days, 'rows' => $rows,
        'need' => $need, 'work' => $work, 'over' => $over, 'base' => $base, 'sty' => $sty];
}

function lv_L(array $s): array { $L = json_decode((string)$s['layout'], true); return is_array($L) ? $L : []; }
/** Değişen hücreler (taban dosyadan farklı olanlar) */
function lv_cells(int $sid): array { $o = []; foreach (all('SELECT ref, val FROM lv_cells WHERE sheet_id = ?', [$sid]) as $c) $o[$c['ref']] = (string)$c['val']; return $o; }
/** Kişi satırlarının güncel değerleri: taban + değişenler */
function lv_vals(array $L, array $cells): array { return array_merge((array)($L['base'] ?? []), $cells); }
function lv_day_of(array $L, string $col): ?int { $d = array_search($col, (array)$L['days'], true); return $d === false ? null : (int)$d; }
/** Bu hücre düzenlenebilir mi: kişi satırı × ayın günü */
function lv_editable(array $L, string $ym, string $ref): bool
{
    $p = lv_ref($ref);
    if (!$p || !in_array($p[1], (array)$L['rows'], true)) return false;
    $d = lv_day_of($L, $p[0]);
    return $d !== null && $d >= 1 && $d <= lv_dim($ym);
}

/** Vardiya kodunun sınıfı (sözlük + “07:30-19:30” gibi saat aralıkları) */
function lv_classify(string $v): ?array
{
    static $idx = null;
    $v = trim($v);
    if ($v === '') return null;
    lv_parser();
    $idx ??= sp_dict_index(gs_dict());
    $k = sp_classify_idx($v, $idx);
    if ($k && ($k['kind'] ?? '') === 'shift' && empty($k['hours']) && preg_match('/^(\d{1,2})(?:[:.](\d\d))?\s*-\s*(\d{1,2})(?:[:.](\d\d))?$/', $v, $m)) {
        $s = (int)$m[1] + (int)($m[2] ?? 0) / 60; $e = (int)$m[3] + (int)($m[4] ?? 0) / 60;
        if ($e <= $s) $e += 24;
        $k['hours'] = $e - $s;
    }
    return $k;
}

/** Kişi satırının saat sütunları: gereken = (iş günü − tatil − hafta içi izin) × 8; çalışılan = vardiya saatleri; fazla = fark */
function lv_row_hours(string $ym, array $L, array $vals, int $row): array
{
    if (!$L['need'] && !$L['work'] && !$L['over']) return [];
    $len = lv_dim($ym); $need = 0.0; $work = 0.0;
    for ($d = 1; $d <= $len; $d++) {
        $c = $L['days'][$d] ?? $L['days'][(string)$d] ?? null;
        $v = $c ? trim((string)($vals[$c . $row] ?? '')) : '';
        $k = $v !== '' ? lv_classify($v) : null;
        $w = lv_dow($ym, $d);
        if ($w !== 0 && $w !== 6) {
            $date = $ym . '-' . str_pad((string)$d, 2, '0', STR_PAD_LEFT);
            $h = function_exists('holiday_on') ? holiday_on($date) : null;
            $dayNeed = $h ? ($h['half'] ? 4 : 0) : 8;
            if ($k && ($k['kind'] ?? '') === 'leave') $dayNeed = 0;
            $need += $dayNeed;
        }
        if ($k && ($k['kind'] ?? '') === 'shift' && is_numeric($k['hours'] ?? null)) $work += (float)$k['hours'];
    }
    $fmt = fn(float $x): string => (string)(floor($x) == $x ? (int)$x : round($x, 1));
    $o = [];
    if ($L['need']) $o[$L['need'] . $row] = $fmt($need);
    if ($L['work']) $o[$L['work'] . $row] = $work ? $fmt($work) : '';
    if ($L['over']) $o[$L['over'] . $row] = $work && $work - $need ? $fmt($work - $need) : '';
    return $o;
}

/* ------------------------------------------------------------------ */
/* xlsx yazma: yalnız değer yaması                                     */
/* ------------------------------------------------------------------ */

function lv_cell_el(DOMDocument $d, DOMXPath $xp, string $ref): DOMElement
{
    $c = $xp->query('//m:sheetData/m:row/m:c[@r="' . $ref . '"]')->item(0);
    if ($c instanceof DOMElement) return $c;
    [$col, $rn] = lv_ref($ref);
    $row = $xp->query('//m:sheetData/m:row[@r="' . $rn . '"]')->item(0);
    if (!$row instanceof DOMElement) {
        $row = $d->createElementNS(LV_NS, 'row');
        $row->setAttribute('r', (string)$rn);
        $after = null;
        foreach ($xp->query('//m:sheetData/m:row') as $r) if ((int)$r->getAttribute('r') > $rn) { $after = $r; break; }
        $sd = $xp->query('//m:sheetData')->item(0);
        $after ? $sd->insertBefore($row, $after) : $sd->appendChild($row);
    }
    $c = $d->createElementNS(LV_NS, 'c');
    $c->setAttribute('r', $ref);
    $next = null;
    foreach ($xp->query('m:c', $row) as $o) { $p = lv_ref($o->getAttribute('r')); if ($p && lv_col_n($p[0]) > lv_col_n($col)) { $next = $o; break; } }
    // Yeni hücre satırın stilini alır (satır biçimi varsa)
    if ($row->getAttribute('customFormat') === '1' && $row->getAttribute('s') !== '') $c->setAttribute('s', $row->getAttribute('s'));
    $next ? $row->insertBefore($c, $next) : $row->appendChild($c);
    return $c;
}
/** Hücre değeri; formüllü hücrede formül kalır, yalnız görünen sonuç güncellenir */
function lv_set_val(DOMDocument $d, DOMElement $c, string $v): void
{
    $f = null;
    foreach (iterator_to_array($c->childNodes) as $e) {
        if (!$e instanceof DOMElement) continue;
        if ($e->localName === 'f') { $f = $e; continue; }
        if (in_array($e->localName, ['v', 'is'], true)) $c->removeChild($e);
    }
    $c->removeAttribute('t');
    $num = preg_match('/^-?\d+(\.\d+)?$/', $v) === 1;
    if ($f) {
        if ($v === '') return;
        if (!$num) $c->setAttribute('t', 'str');
        $c->appendChild($d->createElementNS(LV_NS, 'v', htmlspecialchars($v, ENT_XML1)));
        return;
    }
    if ($v === '') return;
    if ($num) { $c->appendChild($d->createElementNS(LV_NS, 'v', $v)); return; }
    $c->setAttribute('t', 'inlineStr');
    $is = $d->createElementNS(LV_NS, 'is');
    $t = $d->createElementNS(LV_NS, 't');
    $t->setAttribute('xml:space', 'preserve');
    $t->appendChild($d->createTextNode($v));
    $is->appendChild($t);
    $c->appendChild($is);
}
/** Taban dosyanın kopyasına değişen hücreleri yazar; diğer tüm parçalar dokunulmadan kalır */
/** styles.xml: biçim no → dolgu rengi, yazı rengi, kalın (ExcelJS renk nesnesi biçiminde; istemci aynı yardımcıyla boyar) */
function lv_xf_props(ZipArchive $z): array
{
    $x = $z->getFromName('xl/styles.xml');
    if (!is_string($x) || $x === '') return [];
    $prev = libxml_use_internal_errors(true);
    $d = new DOMDocument();
    $ok = $d->loadXML($x, LIBXML_NONET | LIBXML_PARSEHUGE);
    libxml_use_internal_errors($prev);
    if (!$ok) return [];
    $xp = new DOMXPath($d); $xp->registerNamespace('m', LV_NS);
    $col = function ($e): ?array {
        if (!$e instanceof DOMElement) return null;
        if ($e->hasAttribute('rgb')) return ['argb' => strtoupper($e->getAttribute('rgb'))];
        if ($e->hasAttribute('theme')) { $o = ['theme' => (int)$e->getAttribute('theme')]; if ($e->hasAttribute('tint')) $o['tint'] = (float)$e->getAttribute('tint'); return $o; }
        return null;
    };
    $fills = [];
    foreach ($xp->query('/m:styleSheet/m:fills/m:fill') as $f) {
        $pf = $xp->query('m:patternFill', $f)->item(0);
        $fills[] = $pf instanceof DOMElement && $pf->getAttribute('patternType') === 'solid' ? $col($xp->query('m:fgColor', $pf)->item(0)) : null;
    }
    $fonts = [];
    foreach ($xp->query('/m:styleSheet/m:fonts/m:font') as $f) {
        $b = $xp->query('m:b', $f)->item(0);
        $fonts[] = ['color' => $col($xp->query('m:color', $f)->item(0)), 'bold' => $b instanceof DOMElement && !in_array($b->getAttribute('val'), ['0', 'false'], true)];
    }
    $out = [];
    foreach ($xp->query('/m:styleSheet/m:cellXfs/m:xf') as $i => $xf) {
        $fn = $fonts[(int)$xf->getAttribute('fontId')] ?? ['color' => null, 'bold' => false];
        $out[(string)$i] = ['fill' => $fills[(int)$xf->getAttribute('fillId')] ?? null, 'color' => $fn['color'], 'bold' => $fn['bold']];
    }
    return $out;
}

/**
 * Nöbet hücrelerinin görünüşü: Excel’de kodlar çoğu zaman elle boyanmıştır (G sarı, N mavi…). Hücrenin kodu değişince rengi
 * de aynı kodun Excel’deki rengine, boşaltılınca o sütunun boş hücre görünüşüne geçer; yoksa eski kodun rengi kalırdı.
 */
function lv_style_map(ZipArchive $z, string $sheetPath, array $rows, array $days, callable $raw): ?array
{
    $sx = $z->getFromName($sheetPath);
    if (!is_string($sx) || $sx === '') return null;
    $sOf = [];
    if (preg_match_all('~<(?:\w+:)?c\b([^>]*)>~', $sx, $mm)) {
        foreach ($mm[1] as $a) {
            if (!preg_match('~\br="([A-Z]{1,3}\d{1,7})"~', $a, $r)) continue;
            $sOf[$r[1]] = preg_match('~\bs="(\d+)"~', $a, $sm) ? $sm[1] : '0';
        }
    }
    $code = $cc = $emp = $emp0 = [];
    foreach ($rows as $rn) foreach ($days as $col) {
        $s = $sOf[$col . $rn] ?? '0';
        $v = trim($raw($rn - 1, lv_col_n($col) - 1));
        if ($v === '') { $emp[$col][$s] = ($emp[$col][$s] ?? 0) + 1; $emp0[$s] = ($emp0[$s] ?? 0) + 1; }
        else { $code[$v][$s] = ($code[$v][$s] ?? 0) + 1; $cc[$col][$v][$s] = ($cc[$col][$v][$s] ?? 0) + 1; }
    }
    $top = function (array $a): string { arsort($a); return (string)array_key_first($a); };
    $o = ['code' => [], 'col' => [], 'emp' => [], 'emp0' => $emp0 ? $top($emp0) : null, 'xf' => []];
    foreach ($code as $v => $a) $o['code'][(string)$v] = $top($a);
    foreach ($cc as $c => $byV) foreach ($byV as $v => $a) $o['col'][$c][(string)$v] = $top($a);
    foreach ($emp as $c => $a) $o['emp'][$c] = $top($a);
    $used = [];
    array_walk_recursive($o, function ($v) use (&$used) { if (is_string($v)) $used[$v] = true; });
    $xf = lv_xf_props($z);
    foreach (array_keys($used) as $sv) if (isset($xf[(string)$sv])) $o['xf'][(string)$sv] = $xf[(string)$sv];
    return $o;
}

/** Bir nöbet hücresinin yeni değerine göre biçim no; değer tabandakiyle aynıysa null (hücrenin kendi biçimi kalır) */
function lv_style_for(array $L, string $col, int $row, string $v): ?string
{
    $S = $L['sty'] ?? null;
    if (!is_array($S)) return null;
    $v = trim($v);
    if ($v === trim((string)($L['base'][$col . $row] ?? ''))) return null;
    if ($v !== '') {
        $s = $S['col'][$col][$v] ?? $S['code'][$v] ?? null;
        // “08-16” gibi saat yazıldıysa Excel’de aynı saatli kodun (ör. G) biçimi
        if ($s === null) {
            $k = lv_classify($v);
            if ($k && !empty($k['start']) && !empty($k['end'])) {
                foreach ([(array)($S['col'][$col] ?? []), (array)($S['code'] ?? [])] as $map) {
                    foreach ($map as $code => $sv) {
                        $k2 = lv_classify((string)$code);
                        if ($k2 && ($k2['start'] ?? '') === $k['start'] && ($k2['end'] ?? '') === $k['end']) { $s = $sv; break 2; }
                    }
                }
            }
        }
        if ($s !== null) return (string)$s;
    }
    $s = $S['emp'][$col] ?? $S['emp0'] ?? null;
    return $s === null ? null : (string)$s;
}

function lv_patch(string $base, array $L, array $edits, string $out, ?callable $more = null): void
{
    if (!@copy($base, $out)) throw new RuntimeException('Dosya kopyalanamadı.');
    $z = new ZipArchive();
    if ($z->open($out) !== true) throw new RuntimeException('Excel dosyası açılamadı.');
    try {
        $sp = (string)$L['path'];
        $xml = $z->getFromName($sp);
        if ($xml === false) throw new RuntimeException('Excel sayfası bulunamadı.');
        $prev = libxml_use_internal_errors(true);
        $d = new DOMDocument();
        $d->preserveWhiteSpace = true;
        if (!$d->loadXML($xml, LIBXML_NONET | LIBXML_PARSEHUGE)) throw new RuntimeException('Excel sayfası okunamadı.');
        libxml_use_internal_errors($prev);
        $xp = new DOMXPath($d);
        $xp->registerNamespace('m', LV_NS);
        $dayCols = array_flip(array_map('strval', array_values((array)($L['days'] ?? []))));
        $rowSet = array_flip(array_map('intval', (array)($L['rows'] ?? [])));
        foreach ($edits as $ref => $v) {
            $p = lv_ref((string)$ref);
            if (!$p) continue;
            $el = lv_cell_el($d, $xp, (string)$ref);
            lv_set_val($d, $el, (string)$v);
            if (isset($dayCols[$p[0]], $rowSet[$p[1]])) {
                $ns = lv_style_for($L, $p[0], $p[1], (string)$v);
                if ($ns === '0') $el->removeAttribute('s'); elseif ($ns !== null) $el->setAttribute('s', $ns);
            }
        }
        // Diğer parçalardaki değişiklikler (ör. başlıktaki ay adı) önce toplanır, sonda tek kez yazılır: aynı oturumda
        // addFromString ile yazılan parça getFromName ile geri okunamıyor (boş dönüp çalışma kitabını siliyordu)
        $files = [];
        if ($more) $more($z, $d, $xp, $files);
        $outXml = $d->saveXML();
        $z->addFromString($sp, $outXml);
        // Formül varsa Excel açılışta yeniden hesaplasın
        $wbName = (string)$L['wb'];
        if (str_contains($outXml, '<f') || str_contains($outXml, ':f>')) {
            $wb = $files[$wbName] ?? $z->getFromName($wbName);
            if ($wb !== false && !preg_match('/fullCalcOnLoad="1"/', $wb)) {
                $wb2 = preg_match('/<(\w+:)?calcPr\b/', $wb) ? preg_replace('/<((?:\w+:)?calcPr)\b/', '<$1 fullCalcOnLoad="1"', $wb, 1) : preg_replace('~</((?:\w+:)?workbook)>~', '<calcPr fullCalcOnLoad="1"/></$1>', $wb, 1);
                if (is_string($wb2) && $wb2 !== '') $files[$wbName] = $wb2;
            }
        }
        foreach ($files as $p => $x) if ($p !== $sp && is_string($x) && $x !== '') $z->addFromString($p, $x);
    } finally { $z->close(); }
}

/* ------------------------------------------------------------------ */
/* Sayfalar                                                            */
/* ------------------------------------------------------------------ */

function lv_sheet(int $id): ?array { lv_ensure(); return one('SELECT * FROM lv_sheets WHERE id = ?', [$id]); }
function lv_roster(int $rid): array
{
    $r = one('SELECT * FROM rosters WHERE id = ?', [$rid]);
    if (!$r) fail('Liste bulunamadı.', 404);
    if (!empty($r['src_on'])) fail('Bu liste Google E-Tablolar’a bağlı; canlı tablo yalnız portala yüklenen Excel listelerinde çalışır.', 409);
    if (($r['kind'] ?? 'nobet') === 'tablo') fail('Bu bir nöbet listesi değil.', 409);
    return $r;
}
/** Kişi görebilir mi: taslak yalnız yönetenlere */
function lv_visible(array $s, array $me): bool { return $s['status'] === 'published' || is_publisher($me); }
function lv_get(int $id, array $me): array
{
    $s = lv_sheet($id);
    if (!$s || !lv_visible($s, $me)) fail('Bu ay görüntülenemez (taslak ya da kaldırılmış).', 404);
    return lv_rebase_if_needed($s);
}
/** Ayın listedeki son dosyası (mod_listeay) */
function lv_month_file(int $rid, string $ym): ?array
{
    if (!function_exists('rm_on') || !rm_on()) return null;
    return one('SELECT a.id, a.stored_name, a.orig_name, a.mime FROM roster_files f JOIN attachments a ON a.id = f.attachment_id WHERE f.roster_id = ? AND f.ym = ? ORDER BY f.id DESC LIMIT 1', [$rid, $ym]);
}
function lv_is_xlsx(?array $a): bool { return $a && (preg_match('/\.(xlsx|xlsm)$/i', (string)$a['orig_name']) || str_contains((string)$a['mime'], 'spreadsheetml')); }

function lv_log_ev(int $sid, int $rev, string $ev, ?array $me): void
{
    q('INSERT INTO lv_log (sheet_id, rev, ev, user_id, user_name, at) VALUES (?, ?, ?, ?, ?, ?)', [$sid, $rev, mb_substr($ev, 0, 200), $me ? (int)$me['id'] : null, $me ? (string)$me['name'] : 'dupcii', now()]);
}

/** Listeye yüklenmiş bir ayın Excel’inden canlı tablo açar (ay zaten ekibe açık: yayında başlar) */
function lv_create_from_file(array $r, string $ym, array $att, ?array $me): array
{
    $src = nm_upload_dir() . '/' . $att['stored_name'];
    if (!is_file($src)) fail('Ayın Excel dosyası bulunamadı.', 404);
    $name = 'b_' . bin2hex(random_bytes(10)) . '.xlsx';
    $dst = lv_dir() . '/' . $name;
    if (!@copy($src, $dst)) fail('Dosya kopyalanamadı (disk dolu olabilir).', 500);
    try { $L = lv_layout($dst); } catch (Throwable $e) { @unlink($dst); throw $e; }
    q('INSERT INTO lv_sheets (roster_id, ym, status, base, src_att, out_att, rev, synced, layout, created_by, by_name, created_at, updated_at, published_at, snap) VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?, ?, ?)',
        [(int)$r['id'], $ym, 'published', $name, (int)$att['id'], (int)$att['id'], json_encode($L, JSON_UNESCAPED_UNICODE), $me ? (int)$me['id'] : null, $me ? (string)$me['name'] : '', now(), now(), now(), json_encode(lv_snapshot($L, []), JSON_UNESCAPED_UNICODE)]);
    $id = insert_id();
    lv_log_ev($id, 1, 'Yüklenen Excel’den canlı tablo açıldı', $me);
    return lv_sheet($id);
}

/** Aynı aya portaldan yeni Excel yüklendiyse canlı tablo o dosyaya geçer */
function lv_rebase_if_needed(array $s): array
{
    if ((int)($s['sync_lock'] ?? 0) > time() - 60) return $s; // eşitleme sürüyor: yeni sürüm bizim
    $f = lv_month_file((int)$s['roster_id'], (string)$s['ym']);
    if (!$f || !lv_is_xlsx($f)) return $s;
    $fid = (int)$f['id'];
    if ($fid === (int)$s['out_att'] || $fid === (int)$s['src_att'] || $fid < max((int)$s['out_att'], (int)$s['src_att'])) return $s;
    $src = nm_upload_dir() . '/' . $f['stored_name'];
    $name = 'b_' . bin2hex(random_bytes(10)) . '.xlsx';
    if (!is_file($src) || !@copy($src, lv_dir() . '/' . $name)) return $s;
    try { $L = lv_layout(lv_dir() . '/' . $name); } catch (Throwable $e) { @unlink(lv_dir() . '/' . $name); return $s; }
    $old = lv_path($s);
    $rev = (int)$s['rev'] + 1;
    // Taslak aya portaldan Excel yüklendiyse ay artık ekibe açık: canlı tablo da yayında
    q("UPDATE lv_sheets SET status = 'published', published_at = COALESCE(published_at, ?), base = ?, base_rev = base_rev + 1, src_att = ?, out_att = ?, rev = ?, synced = ?, layout = ?, snap = ?, notified = ?, updated_at = ? WHERE id = ?",
        [now(), $name, $fid, $fid, $rev, $rev, json_encode($L, JSON_UNESCAPED_UNICODE), json_encode(lv_snapshot($L, []), JSON_UNESCAPED_UNICODE), $rev, now(), (int)$s['id']]);
    q('DELETE FROM lv_cells WHERE sheet_id = ?', [(int)$s['id']]);
    lv_log_ev((int)$s['id'], $rev, 'Bu aya yeni Excel yüklendi; canlı tablo yeni dosyaya geçti', null);
    @unlink($old);
    return lv_sheet((int)$s['id']);
}

/** Kişi satırı × gün değerleri (bildirim farkı için) */
function lv_snapshot(array $L, array $cells): array
{
    $vals = lv_vals($L, $cells);
    $o = [];
    foreach ((array)$L['rows'] as $rn) {
        $nm = trim((string)($vals[$L['nameCol'] . $rn] ?? ''));
        if ($nm === '') continue;
        foreach ((array)$L['days'] as $d => $c) { $v = trim((string)($vals[$c . $rn] ?? '')); if ($v !== '') $o[$rn . '|' . $d] = $v; }
    }
    return $o;
}

/* ------------------------------------------------------------------ */
/* Ekibe yansıtma: listenin o ayının dosyası + nöbet kayıtları          */
/* ------------------------------------------------------------------ */

/**
 * Yayındaki canlı tabloyu listeye yazar: değişen hücreler Excel’e işlenir, ayın dosyası güncellenir, nöbetler okunup Takvimim /
 * Kim nöbette’ye yazılır. $announce: ilk yayın (yeni sürüm, duyuru, “liste güncellendi” bildirimi)
 */
function lv_sync(array $s, bool $announce = false, ?array $me = null): bool
{
    if ($s['status'] !== 'published') return false;
    if (!$announce && (int)$s['synced'] >= (int)$s['rev']) return false;
    $t = time();
    $st = db()->prepare('UPDATE lv_sheets SET sync_lock = ? WHERE id = ? AND (sync_lock IS NULL OR sync_lock < ?)');
    $st->execute([$t, (int)$s['id'], $t - 60]);
    if ($st->rowCount() !== 1) return false;
    try {
        $s = lv_sheet((int)$s['id']);
        $rev = (int)$s['rev'];
        $L = lv_L($s);
        $r = one('SELECT * FROM rosters WHERE id = ?', [(int)$s['roster_id']]);
        if (!$r) return false;
        $by = $me ?? (one('SELECT * FROM users WHERE id = ?', [(int)$s['created_by']]) ?: one("SELECT * FROM users WHERE role = 'admin' AND status = 'active' ORDER BY id LIMIT 1"));
        if (!$by) return false;
        $tmp = lv_tmp();
        lv_patch(lv_path($s), $L, lv_cells((int)$s['id']), $tmp);
        $dir = nm_upload_dir();
        if (!is_dir($dir)) @mkdir($dir, 0755, true);
        $stored = date('Ym') . '_' . bin2hex(random_bytes(10)) . '.bin';
        if (!@rename($tmp, $dir . '/' . $stored)) { @unlink($tmp); throw new RuntimeException('Dosya kaydedilemedi.'); }
        $size = (int)filesize($dir . '/' . $stored);
        $fname = $r['name'] . ' ' . lv_label((string)$s['ym']) . '.xlsx';
        $mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        $out = (int)$s['out_att'];
        $cur = $out && !$announce ? one('SELECT a.id, a.stored_name FROM roster_files f JOIN attachments a ON a.id = f.attachment_id WHERE f.roster_id = ? AND f.ym = ? ORDER BY f.id DESC LIMIT 1', [(int)$r['id'], $s['ym']]) : null;
        if ($cur && (int)$cur['id'] === $out && $out !== (int)$s['src_att']) {
            // Canlı tablonun kendi sürümü: yerinde güncellenir (her değişiklik yeni sürüm ve duyuru açmasın)
            q('UPDATE attachments SET stored_name = ?, size = ? WHERE id = ?', [$stored, $size, $out]);
            @unlink($dir . '/' . $cur['stored_name']);
            $attId = $out;
        } else {
            q('INSERT INTO attachments (post_id, roster_id, user_id, orig_name, stored_name, mime, size, created_at) VALUES (NULL, NULL, ?, ?, ?, ?, ?, ?)', [(int)$by['id'], $fname, $stored, $mime, $size, now()]);
            $attId = insert_id();
            if ($announce) roster_upload_apply((int)$r['id'], $attId, $by, (string)$s['ym'], false);
            else { add_roster_version((int)$r['id'], $attId, $by); rm_tag_file((int)$r['id'], $attId, (string)$s['ym']); }
        }
        // Nöbetler: sunucuda okunur ve listenin o ayına yazılır
        lv_parser();
        $model = xlsx_read($dir . '/' . $stored);
        $y = (int)substr((string)$s['ym'], 0, 4); $mo = (int)substr((string)$s['ym'], 5, 2);
        $opts = ['uploadedAt' => now(), 'month' => $mo, 'year' => $y, 'fileName' => $fname];
        if ($d = gs_dict()) $opts['dict'] = $d;
        $res = sp_extract_sheet($model, (int)$L['sheet'], $opts);
        if (!empty($res['ok'])) roster_shifts_apply((int)$r['id'], $attId, (string)$s['ym'], (array)$res['entries'], false, $by, true);
        q('UPDATE lv_sheets SET out_att = ?, synced = ?, sync_lock = NULL WHERE id = ?', [$attId, $rev, (int)$s['id']]);
        return true;
    } catch (Throwable $e) {
        error_log('[dupcii] canlı tablo eşitleme: ' . $e->getMessage());
        q('UPDATE lv_sheets SET sync_lock = NULL WHERE id = ?', [(int)$s['id']]);
        return false;
    }
}

/** Ay yayından kalkınca: o ayın dosyaları ve nöbet kayıtları listeden çıkar (canlı tabloda içerik kalır) */
function lv_unsync(array $s): void
{
    $rid = (int)$s['roster_id']; $ym = (string)$s['ym'];
    $atts = array_column(all('SELECT attachment_id FROM roster_files WHERE roster_id = ? AND ym = ?', [$rid, $ym]), 'attachment_id');
    db()->beginTransaction();
    try {
        q('DELETE FROM roster_files WHERE roster_id = ? AND ym = ?', [$rid, $ym]);
        q('DELETE FROM roster_shifts WHERE roster_id = ? AND date LIKE ?', [$rid, $ym . '-%']);
        $per = (string)(val('SELECT period FROM rosters WHERE id = ?', [$rid]) ?? '');
        if ($per === $ym) {
            $alt = val("SELECT ym FROM roster_files WHERE roster_id = ? AND ym IS NOT NULL AND ym < ? ORDER BY ym DESC LIMIT 1", [$rid, $ym])
                ?: val("SELECT ym FROM roster_files WHERE roster_id = ? AND ym IS NOT NULL ORDER BY ym LIMIT 1", [$rid]);
            q('UPDATE rosters SET period = ? WHERE id = ?', [$alt ?: null, $rid]);
        }
        db()->commit();
    } catch (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); throw $e; }
    foreach (array_unique($atts) as $a) delete_attachment_if_unused((int)$a);
    q('UPDATE lv_sheets SET out_att = NULL, src_att = NULL WHERE id = ?', [(int)$s['id']]);
}

/** Yayındaki ayda nöbeti değişen kişilere toplu bildirim (son değişiklikten ≥ 1 dk sonra) */
function lv_notify(array $s, bool $force = false): void
{
    if ($s['status'] !== 'published' || (int)$s['notified'] >= (int)$s['rev']) return;
    if (!$force && strtotime((string)$s['updated_at']) > time() - 60) return;
    $L = lv_L($s);
    $old = json_decode((string)$s['snap'], true) ?: [];
    $new = lv_snapshot($L, lv_cells((int)$s['id']));
    q('UPDATE lv_sheets SET notified = ?, snap = ? WHERE id = ?', [(int)$s['rev'], json_encode($new, JSON_UNESCAPED_UNICODE), (int)$s['id']]);
    if (!event_on('notify_roster')) return;
    $vals = lv_vals($L, lv_cells((int)$s['id']));
    $by = [];
    foreach (array_unique(array_merge(array_keys($old), array_keys($new))) as $k) {
        $a = $old[$k] ?? ''; $b = $new[$k] ?? '';
        if ($a === $b) continue;
        [$rn, $d] = array_map('intval', explode('|', $k));
        $by[$rn][$d] = [$a, $b];
    }
    if (!$by) return;
    $mon = mb_substr(LV_MONTHS[(int)substr((string)$s['ym'], 5, 2) - 1], 0, 3);
    $users = all("SELECT id, name, email, email_notify, notify_mode, push_on, role, role_id, unit_id, phone, status FROM users WHERE status = 'active'");
    foreach ($by as $rn => $days) {
        $u = swap_user_for((string)($vals[$L['nameCol'] . $rn] ?? ''), $users);
        if (!$u) continue;
        ksort($days);
        $parts = [];
        foreach ($days as $d => [$a, $b]) $parts[] = "$d $mon: " . ($a !== '' ? $a : 'boş') . ' → ' . ($b !== '' ? $b : 'boş');
        $body = implode(' · ', array_slice($parts, 0, 6)) . (count($parts) > 6 ? ' · +' . (count($parts) - 6) . ' gün' : '');
        notify_users([$u], 'shift', 'Nöbetiniz değişti · ' . lv_label((string)$s['ym']), $body, '#/canli/' . (int)$s['roster_id'] . '/' . $s['ym']);
    }
}

/* ------------------------------------------------------------------ */
/* Uçlar                                                               */
/* ------------------------------------------------------------------ */

function lv_out(array $s, bool $withLayout = true): array
{
    $L = lv_L($s);
    if (!$withLayout) $L = null;
    elseif (isset($L['base'])) unset($L['base']);
    return ['id' => (int)$s['id'], 'roster_id' => (int)$s['roster_id'], 'ym' => $s['ym'], 'label' => lv_label((string)$s['ym']), 'status' => $s['status'], 'kind' => lv_kind((string)$s['ym']),
        'rev' => (int)$s['rev'], 'base_rev' => (int)$s['base_rev'], 'layout' => $L, 'by_name' => $s['by_name'], 'created_at' => $s['created_at'], 'published_at' => $s['published_at']];
}

/** Listenin ayları: yüklenmiş aylar (ekibe açık) + canlı tablolar (taslaklar yalnız yönetenlere) */
function a_canli_months(): void
{
    $me = need_user();
    lv_ensure();
    $r = lv_roster((int)i('roster_id'));
    $rid = (int)$r['id'];
    $pub = is_publisher($me);
    $o = [];
    if (function_exists('rm_months')) {
        foreach (rm_months($rid) as $m) $o[$m['ym']] = ['ym' => $m['ym'], 'label' => lv_label($m['ym']), 'status' => 'published', 'kind' => lv_kind($m['ym']), 'live' => null, 'xlsx' => lv_is_xlsx(['orig_name' => $m['file']['name'], 'mime' => $m['file']['mime']])];
    }
    foreach (all('SELECT * FROM lv_sheets WHERE roster_id = ?', [$rid]) as $s) {
        if (!lv_visible($s, $me)) continue;
        $o[$s['ym']] = ['ym' => $s['ym'], 'label' => lv_label((string)$s['ym']), 'status' => $s['status'], 'kind' => lv_kind((string)$s['ym']), 'live' => (int)$s['id'], 'xlsx' => true];
    }
    ksort($o);
    out(['roster' => ['id' => $rid, 'name' => $r['name'], 'period' => $r['period']], 'months' => array_values($o), 'can_edit' => $pub, 'today' => date('Y-m-d')]);
}

/** Ayın canlı tablosunu açar; yoksa listedeki Excel’inden oluşturur */
function a_canli_open(): void
{
    $me = need_user();
    lv_ensure();
    $r = lv_roster((int)i('roster_id'));
    $ym = s('ym', 7);
    if (!lv_ym_ok($ym)) fail('Ay geçersiz.');
    $s = one('SELECT * FROM lv_sheets WHERE roster_id = ? AND ym = ?', [(int)$r['id'], $ym]);
    if ($s) { if (!lv_visible($s, $me)) fail('Bu ay henüz yayında değil.', 404); $s = lv_rebase_if_needed($s); }
    else {
        $f = lv_month_file((int)$r['id'], $ym);
        if (!$f) fail('Bu ayın listesi yok.', 404);
        if (!lv_is_xlsx($f)) fail('Bu ayın listesi Excel (.xlsx) değil; canlı tablo yalnız Excel dosyalarında çalışır.', 409);
        $s = lv_create_from_file($r, $ym, $f, $me);
    }
    out(['sheet' => lv_out($s)]);
}

/** Taban Excel (tarayıcı çizer) */
function a_canli_file(): void
{
    $me = need_user();
    $s = lv_get((int)i('id'), $me);
    $p = lv_path($s);
    if (!is_file($p)) fail('Dosya bulunamadı.', 404);
    out(['b64' => base64_encode((string)file_get_contents($p)), 'base_rev' => (int)$s['base_rev']]);
}

function lv_presence(array $s, array $me, ?string $ref, bool $touchRef): array
{
    $t = time();
    $row = one('SELECT id, at FROM lv_seen WHERE sheet_id = ? AND user_id = ?', [(int)$s['id'], (int)$me['id']]);
    $ed = is_publisher($me) ? 1 : 0;
    if ($row) {
        if ($touchRef) q('UPDATE lv_seen SET at = ?, ref = ?, editor = ? WHERE id = ?', [$t, $ref, $ed, (int)$row['id']]);
        elseif ((int)$row['at'] < $t - 4) q('UPDATE lv_seen SET at = ?, editor = ? WHERE id = ?', [$t, $ed, (int)$row['id']]); // her yoklamada yazılmasın
    } else q('INSERT INTO lv_seen (sheet_id, user_id, name, ref, editor, at) VALUES (?, ?, ?, ?, ?, ?)', [(int)$s['id'], (int)$me['id'], (string)$me['name'], $touchRef ? $ref : null, $ed, $t]);
    if (random_int(1, 50) === 1) q('DELETE FROM lv_seen WHERE at < ?', [$t - 3600]);
    $o = [];
    foreach (all('SELECT user_id, name, ref, editor FROM lv_seen WHERE sheet_id = ? AND user_id <> ? AND at >= ? ORDER BY user_id', [(int)$s['id'], (int)$me['id'], $t - 10]) as $p) {
        // Üye yalnız düzenleyenleri görür (kimin listeye baktığı üyelere gösterilmez)
        if (!$ed && !(int)$p['editor']) continue;
        $o[] = ['id' => (int)$p['user_id'], 'name' => $p['name'], 'ref' => (int)$p['editor'] ? $p['ref'] : null, 'editor' => (bool)(int)$p['editor']];
    }
    return $o;
}

function lv_log_out(array $s, int $n = 60): array
{
    $o = [];
    foreach (all('SELECT * FROM lv_log WHERE sheet_id = ? ORDER BY id DESC LIMIT ' . (int)$n, [(int)$s['id']]) as $x) {
        $o[] = ['rev' => (int)$x['rev'], 'ref' => $x['ref'], 'old' => $x['old_v'], 'new' => $x['new_v'], 'person' => $x['person'], 'day' => $x['day'] !== null ? (int)$x['day'] : null,
            'ev' => $x['ev'], 'undo' => (bool)(int)$x['is_undo'], 'uid' => $x['user_id'] !== null ? (int)$x['user_id'] : null, 'who' => $x['user_name'], 'at' => $x['at']];
    }
    return $o;
}

/** Canlı durum: değişen hücreler, son değişiklikler, kimler burada. since = istemcinin bildiği sürüm */
function a_canli_state(): void
{
    $me = need_user();
    $s = lv_get((int)i('id'), $me);
    $pres = lv_presence($s, $me, null, false);
    // Yayındaki ayda son değişiklikten 3 sn sonra listeye ve takvime yansıt (açık sayfalar tetikler; ayrıca 5 dk’lık görev)
    if ($s['status'] === 'published' && (int)$s['synced'] < (int)$s['rev'] && strtotime((string)$s['updated_at']) <= time() - 3) {
        session_write_close();
        if (lv_sync($s)) $s = lv_sheet((int)$s['id']);
    }
    $since = i('since');
    $base = ['rev' => (int)$s['rev'], 'base_rev' => (int)$s['base_rev'], 'status' => $s['status'], 'kind' => lv_kind((string)$s['ym']), 'presence' => $pres,
        'synced' => (int)$s['synced'] >= (int)$s['rev']];
    if ($since !== null && (int)$since === (int)$s['rev']) out($base + ['same' => true]);
    out($base + ['cells' => (object)lv_cells((int)$s['id']), 'log' => lv_log_out($s), 'layout' => lv_out($s)['layout']]);
}

function a_canli_presence(): void
{
    $me = need_user();
    $s = lv_get((int)i('id'), $me);
    $ref = strtoupper(s('ref', 12));
    lv_presence($s, $me, lv_ref($ref) ? $ref : null, true);
    out([]);
}

/** Nöbet hücrelerini değiştirir (yalnız yönetenler; geçmiş ay kapalı) */
function a_canli_set(): void
{
    $me = need_publisher();
    lv_ensure();
    $id = (int)i('id');
    $undo = b('undo');
    $changes = array_slice(arr('changes'), 0, 1200);
    db()->beginTransaction();
    try {
        $s = one('SELECT * FROM lv_sheets WHERE id = ?', [$id]);
        if (!$s) fail('Ay bulunamadı.', 404);
        if (lv_kind((string)$s['ym']) === 'past') fail('Geçmiş ay değiştirilemez.', 409);
        $L = lv_L($s);
        $ym = (string)$s['ym'];
        $cells = lv_cells($id);
        $vals = lv_vals($L, $cells);
        $base = (array)($L['base'] ?? []);
        $rev = (int)$s['rev'] + 1;
        $set = []; $rows = []; $logs = [];
        foreach ($changes as $c) {
            if (!is_array($c)) continue;
            $ref = strtoupper((string)($c['ref'] ?? ''));
            if (!lv_editable($L, $ym, $ref)) continue; // yalnız nöbet hücreleri: ad, unvan, başlık, saat sütunları korunur
            $new = lv_val((string)($c['val'] ?? ''));
            $old = (string)($vals[$ref] ?? '');
            if ($new === $old) continue;
            $vals[$ref] = $new; $set[$ref] = $new;
            [$col, $rn] = lv_ref($ref);
            $rows[$rn] = true;
            $logs[] = [$ref, $old, $new, mb_substr((string)($vals[$L['nameCol'] . $rn] ?? ''), 0, 120), lv_day_of($L, $col)];
        }
        if (!$set) { db()->commit(); out(['rev' => (int)$s['rev'], 'cells' => (object)$cells, 'changed' => 0]); }
        foreach (array_keys($rows) as $rn) foreach (lv_row_hours($ym, $L, $vals, $rn) as $ref => $v) { if ((string)($vals[$ref] ?? '') !== $v) { $vals[$ref] = $v; $set[$ref] = $v; } }
        $del = db()->prepare('DELETE FROM lv_cells WHERE sheet_id = ? AND ref = ?');
        $ins = db()->prepare('INSERT INTO lv_cells (sheet_id, ref, val, rev) VALUES (?, ?, ?, ?)');
        foreach ($set as $ref => $v) {
            $del->execute([$id, $ref]);
            if ($v !== (string)($base[$ref] ?? '')) $ins->execute([$id, $ref, $v, $rev]);
        }
        $lg = db()->prepare('INSERT INTO lv_log (sheet_id, rev, ref, old_v, new_v, person, day, is_undo, user_id, user_name, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        foreach ($logs as [$ref, $old, $new, $person, $day]) $lg->execute([$id, $rev, $ref, $old, $new, $person, $day, $undo ? 1 : 0, (int)$me['id'], (string)$me['name'], now()]);
        q('UPDATE lv_sheets SET rev = ?, updated_at = ? WHERE id = ?', [$rev, now(), $id]);
        db()->commit();
    } catch (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); throw $e; }
    if (random_int(1, 40) === 1) { $mx = (int)val('SELECT MAX(id) FROM lv_log WHERE sheet_id = ?', [$id]); q('DELETE FROM lv_log WHERE sheet_id = ? AND id < ?', [$id, $mx - 3000]); }
    lv_presence($s, $me, array_key_last($set) ?: null, false);
    out(['rev' => $rev, 'cells' => (object)lv_cells($id), 'changed' => count($logs)]);
}

/** Yayına al / yayından kaldır */
function a_canli_status(): void
{
    $me = need_publisher();
    $s = lv_sheet((int)i('id')) ?? fail('Ay bulunamadı.', 404);
    lv_roster((int)$s['roster_id']);
    $st = s('status', 10) === 'published' ? 'published' : 'draft';
    if ($st === $s['status']) out(['sheet' => lv_out($s, false)]);
    if (lv_kind((string)$s['ym']) === 'past') fail('Geçmiş ayın durumu değiştirilemez.', 409);
    $rev = (int)$s['rev'] + 1;
    if ($st === 'published') {
        q("UPDATE lv_sheets SET status = 'published', rev = ?, published_at = ?, updated_at = ?, out_att = NULL WHERE id = ?", [$rev, now(), now(), (int)$s['id']]);
        lv_log_ev((int)$s['id'], $rev, 'Yayına alındı', $me);
        $s = lv_sheet((int)$s['id']);
        if (!lv_sync($s, true, $me)) {
            q("UPDATE lv_sheets SET status = 'draft' WHERE id = ?", [(int)$s['id']]);
            fail('Liste yayına alınamadı; lütfen yeniden deneyin.', 500);
        }
        // Yayındaki ilk hâl: sonraki değişiklikler buna göre bildirilir
        q('UPDATE lv_sheets SET notified = ?, snap = ? WHERE id = ?', [$rev, json_encode(lv_snapshot(lv_L($s), lv_cells((int)$s['id'])), JSON_UNESCAPED_UNICODE), (int)$s['id']]);
        $r = one('SELECT name FROM rosters WHERE id = ?', [(int)$s['roster_id']]);
        audit($me, 'canli.publish', (string)($r['name'] ?? ''), lv_label((string)$s['ym']));
    } else {
        lv_unsync($s);
        q("UPDATE lv_sheets SET status = 'draft', rev = ?, updated_at = ?, synced = ? WHERE id = ?", [$rev, now(), $rev, (int)$s['id']]);
        lv_log_ev((int)$s['id'], $rev, 'Yayından kaldırıldı', $me);
        $r = one('SELECT name FROM rosters WHERE id = ?', [(int)$s['roster_id']]);
        audit($me, 'canli.unpublish', (string)($r['name'] ?? ''), lv_label((string)$s['ym']));
    }
    out(['sheet' => lv_out(lv_sheet((int)$s['id']), false)]);
}

/** Sonraki ayı (taslak) önceki ayın Excel’inden açar: kişiler kalır, nöbetler boşalır, günler ve hafta sonları yeni aya göre */
function a_canli_addmonth(): void
{
    $me = need_publisher();
    lv_ensure();
    $r = lv_roster((int)i('roster_id'));
    $rid = (int)$r['id'];
    $ym = s('ym', 7); $from = s('from', 7);
    if (!lv_ym_ok($ym) || !lv_ym_ok($from)) fail('Ay geçersiz.');
    if ($ym < date('Y-m')) fail('Geçmiş bir ay eklenemez.');
    if (one('SELECT id FROM lv_sheets WHERE roster_id = ? AND ym = ?', [$rid, $ym]) || lv_month_file($rid, $ym)) fail(lv_label($ym) . ' bu listede zaten var.', 409);
    $src = one('SELECT * FROM lv_sheets WHERE roster_id = ? AND ym = ?', [$rid, $from]);
    if (!$src) {
        $f = lv_month_file($rid, $from);
        if (!$f || !lv_is_xlsx($f)) fail('Şablon ayın Excel listesi bulunamadı.', 404);
        $src = lv_create_from_file($r, $from, $f, $me);
    }
    $L = lv_L($src);
    if (!$L['days'] || !$L['rows']) fail('Şablon ayda gün sütunları ya da kişi satırları bulunamadı.', 422);
    $len = lv_dim($ym); $fromLen = lv_dim($from);
    $days = [];
    foreach ((array)$L['days'] as $d => $c) $days[(int)$d] = (string)$c;
    if (count($days) < $len) fail('Şablon Excel’de ' . count($days) . ' gün sütunu var; ' . lv_label($ym) . ' ' . $len . ' gün. Excel’e gün sütunu ekleyip yeniden yükleyin.', 422);
    $vals = lv_vals($L, lv_cells((int)$src['id']));
    $edits = lv_cells((int)$src['id']);
    foreach ($L['rows'] as $rn) foreach ($days as $c) $edits[$c . $rn] = '';
    $tmpVals = $vals;
    foreach ($L['rows'] as $rn) foreach ($days as $c) $tmpVals[$c . $rn] = '';
    foreach ($L['rows'] as $rn) foreach (lv_row_hours($ym, $L, $tmpVals, $rn) as $ref => $v) $edits[$ref] = $v;
    // Gün adları satırının yazımı (alt alta harf / kısa / uzun, büyük harf) şablondan
    $wdSample = $L['wdRow'] ? (string)($L['base'][$days[1] . $L['wdRow']] ?? '') : '';
    // Şablonda yazılmış haftanın günü adları (ör. “Sa”, “Ça”) aynen kullanılır
    $tplWd = [];
    if ($L['wdRow']) foreach ($days as $dd => $c) { if ($dd > lv_dim($from)) continue; $t = (string)($L['base'][$c . $L['wdRow']] ?? ''); if (trim($t) !== '') $tplWd[lv_dow($from, $dd)] = $t; }
    $dayName = function (int $w) use ($wdSample, $tplWd): string {
        if (count($tplWd) === 7) return $tplWd[$w];
        $t = trim($wdSample);
        $upper = $t !== '' && lv_upper($t) === $t;
        if (str_contains($t, "\n")) return implode("\n", mb_str_split(lv_upper(LV_DAYS[$w])));
        $n = mb_strlen(preg_replace('/[^\p{L}]/u', '', $t)) <= 3 && $t !== '' ? LV_DAYS_SHORT[$w] : LV_DAYS[$w];
        return $upper ? lv_upper($n) : $n;
    };
    $name = 'b_' . bin2hex(random_bytes(10)) . '.xlsx';
    $dst = lv_dir() . '/' . $name;
    [$y, $mo] = array_map('intval', explode('-', $ym));
    [$oy, $om] = array_map('intval', explode('-', $from));
    try {
        lv_patch(lv_path($src), $L, $edits, $dst, function (ZipArchive $z, DOMDocument $d, DOMXPath $xp, array &$files) use ($L, $days, $len, $ym, $from, $fromLen, $y, $mo, $oy, $om, $dayName) {
            $cell = fn(string $ref) => $xp->query('//m:sheetData/m:row/m:c[@r="' . $ref . '"]')->item(0);
            // Gün numaraları (tarih biçimli hücrede tarih) ve gün adları
            foreach ($days as $dd => $c) {
                $el = $cell($c . $L['dayRow']);
                $isSerial = false;
                if ($el instanceof DOMElement && $el->getAttribute('t') === '') { $v = $el->getElementsByTagNameNS(LV_NS, 'v')->item(0); $isSerial = $v && is_numeric($v->textContent) && (float)$v->textContent > 31; }
                $nv = $dd <= $len ? ($isSerial ? (string)(int)((mktime(12, 0, 0, $mo, $dd, $y) - mktime(12, 0, 0, 12, 30, 1899)) / 86400) : (string)$dd) : '';
                lv_set_val($d, lv_cell_el($d, $xp, $c . $L['dayRow']), $nv);
                if ($L['wdRow']) lv_set_val($d, lv_cell_el($d, $xp, $c . $L['wdRow']), $dd <= $len ? $dayName(lv_dow($ym, $dd)) : '');
            }
            // Hafta sonu gölgesi: her satırda şablon ayın en sık hafta içi / hafta sonu stili yeni ayın günlerine
            $rowsAll = array_values(array_unique(array_merge(range((int)$L['headRow'], (int)$L['dayRow']), $L['rows'])));
            foreach ($rowsAll as $rn) {
                $cnt = ['wd' => [], 'we' => []];
                foreach ($days as $dd => $c) {
                    if ($dd > $fromLen) continue;
                    $el = $cell($c . $rn);
                    if (!$el instanceof DOMElement) continue;
                    $k = in_array(lv_dow($from, $dd), [0, 6], true) ? 'we' : 'wd';
                    $sv = $el->getAttribute('s');
                    $cnt[$k][$sv] = ($cnt[$k][$sv] ?? 0) + 1;
                }
                if (!$cnt['wd'] || !$cnt['we']) continue;
                arsort($cnt['wd']); arsort($cnt['we']);
                $wd = (string)array_key_first($cnt['wd']); $we = (string)array_key_first($cnt['we']);
                if ($wd === $we) continue;
                foreach ($days as $dd => $c) {
                    $el = lv_cell_el($d, $xp, $c . $rn);
                    $s2 = $dd <= $len && in_array(lv_dow($ym, $dd), [0, 6], true) ? $we : $wd;
                    if ($s2 === '') $el->removeAttribute('s'); else $el->setAttribute('s', $s2);
                }
            }
            // Başlıktaki ay adı ve sayfa adı
            $pairs = [];
            foreach ([[LV_MONTHS_UP[$om - 1], LV_MONTHS_UP[$mo - 1]], [LV_MONTHS[$om - 1], LV_MONTHS[$mo - 1]]] as [$a, $b]) {
                $pairs["$oy $a"] = "$y $b"; $pairs["$a $oy"] = "$b $y"; $pairs["$a-$oy"] = "$b-$y"; $pairs["$a/$oy"] = "$b/$y";
            }
            for ($i = 0; $i < $z->numFiles; $i++) {
                $p = (string)$z->getNameIndex($i);
                if (!preg_match('~^xl/(sharedStrings\.xml|workbook\.xml|worksheets/sheet\d+\.xml)$~', $p) || $p === $L['path']) continue;
                $x = $z->getFromName($p);
                if ($x === false) continue;
                $x2 = strtr($x, $pairs);
                if ($x2 !== $x) $files[$p] = $x2;
            }
            foreach ($xp->query('//m:sheetData//m:is/m:t') as $t) { $v = $t->textContent; $v2 = strtr($v, $pairs); if ($v2 !== $v) $t->textContent = $v2; }
        });
        $L2 = lv_layout($dst);
        // Yeni ayda bütün nöbet hücreleri boş: kodların renkleri şablon aydan gelir (styles.xml aynı kaldığından biçim numaraları geçerli)
        if (is_array($L['sty'] ?? null)) {
            $L2['sty'] = is_array($L2['sty'] ?? null) ? $L2['sty'] : ['code' => [], 'col' => [], 'emp' => [], 'emp0' => null, 'xf' => []];
            $L2['sty']['code'] = (array)$L['sty']['code'];
            $L2['sty']['xf'] = (array)($L2['sty']['xf'] ?? []) + (array)($L['sty']['xf'] ?? []);
        }
    } catch (Throwable $e) { @unlink($dst); if ($e instanceof RuntimeException) fail('Yeni ay oluşturulamadı: ' . $e->getMessage(), 500); throw $e; }
    q('INSERT INTO lv_sheets (roster_id, ym, status, base, rev, synced, layout, created_by, by_name, created_at, updated_at) VALUES (?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?)',
        [$rid, $ym, 'draft', $name, json_encode($L2, JSON_UNESCAPED_UNICODE), (int)$me['id'], (string)$me['name'], now(), now()]);
    $id = insert_id();
    lv_log_ev($id, 1, lv_label($from) . ' listesinden oluşturuldu (taslak)', $me);
    audit($me, 'canli.addmonth', (string)$r['name'], lv_label($ym) . ' (taslak)');
    out(['sheet' => lv_out(lv_sheet($id))]);
}

/** Taslak ayı siler (yayındaki ay silinmez; önce yayından kaldırılır) */
function a_canli_delete(): void
{
    $me = need_publisher();
    $s = lv_sheet((int)i('id')) ?? fail('Ay bulunamadı.', 404);
    if ($s['status'] !== 'draft') fail('Yayındaki ay silinemez; önce yayından kaldırın.', 409);
    q('DELETE FROM lv_cells WHERE sheet_id = ?', [(int)$s['id']]);
    q('DELETE FROM lv_log WHERE sheet_id = ?', [(int)$s['id']]);
    q('DELETE FROM lv_seen WHERE sheet_id = ?', [(int)$s['id']]);
    q('DELETE FROM lv_sheets WHERE id = ?', [(int)$s['id']]);
    @unlink(lv_path($s));
    audit($me, 'canli.delete', lv_label((string)$s['ym']), 'Taslak silindi');
    out([]);
}

/** Excel olarak indir: yüklenen dosyanın aynısı, yalnız değişen hücreler yazılmış */
function a_canli_download(): void
{
    $me = need_user();
    $s = lv_get((int)i('id'), $me);
    $r = one('SELECT name FROM rosters WHERE id = ?', [(int)$s['roster_id']]);
    $tmp = lv_tmp();
    try { lv_patch(lv_path($s), lv_L($s), lv_cells((int)$s['id']), $tmp); $b = (string)file_get_contents($tmp); }
    finally { @unlink($tmp); }
    out(['b64' => base64_encode($b), 'name' => ($r['name'] ?? 'Nöbet listesi') . ' ' . lv_label((string)$s['ym']) . '.xlsx']);
}

// 5 dakikada bir: açık sayfası kalmamış değişiklikleri listeye yansıt, nöbeti değişenlere bildir, yarım kalmış geçici dosyaları sil
$GLOBALS['NM_JOBS']['canli'] = function (bool $force): void {
    if (setting('lv_schema', '') !== '1') return;
    foreach (all("SELECT * FROM lv_sheets WHERE status = 'published' AND (synced < rev OR notified < rev)") as $s) {
        if ((int)$s['synced'] < (int)$s['rev']) { lv_sync($s); $s = lv_sheet((int)$s['id']) ?? $s; }
        try { lv_notify($s, $force); } catch (Throwable $e) { error_log('[dupcii] canlı tablo bildirimi: ' . $e->getMessage()); }
    }
    foreach (glob(lv_dir() . '/t_*.xlsx') ?: [] as $f) if (filemtime($f) < time() - 3600) @unlink($f);
};
$GLOBALS['NM_JOB_MODULE']['canli'] = 'nobet';

return [
    'canli.months' => 'a_canli_months',
    'canli.open' => 'a_canli_open',
    'canli.file' => 'a_canli_file',
    'canli.state' => 'a_canli_state',
    'canli.presence' => 'a_canli_presence',
    'canli.set' => 'a_canli_set',
    'canli.status' => 'a_canli_status',
    'canli.addmonth' => 'a_canli_addmonth',
    'canli.delete' => 'a_canli_delete',
    'canli.download' => 'a_canli_download',
];
