<?php
/**
 * Ortak ayarlar (5.12.0): şablonda (Tüm birimler / Hastane) kaydedilen her değişiklik o anda birimlere işlenir.
 *  - Yalnız gerçekten değişen ayar yazılır; ekrandaki öbür ayarlar birimlere dokunmaz.
 *  - Birimin değeri eski ortak değerle aynıysa yenisini alır; birim kendi değerini vermişse korunur ve adı bildirilir.
 *  - Bölüm, servis, unvan, rol ve resmî tatil listeleri ada (tatilde tarihe) göre eşlenir; kullanılan kayıt silinmez.
 *  - Sonradan açılan birim değişiklikleri cfg_layer kaydından alır (nm_cfg_seed).
 */
declare(strict_types=1);

/** Hiç kaydedilmemiş ayarın yerleşik değeri: “kaydedilmemiş” ile “varsayılan kaydedilmiş” aynı sayılır */
const NM_CFG_DEF = [
    'registration' => 'approval', 'allow_guest' => '0', 'auto_post_roster' => '1', 'auto_post_required' => '0', 'review_warn_days' => '14', 'backup_weekly' => '1',
    'mail_on' => '0', 'push_enabled' => '1', 'digest_on' => '0', 'digest_hour' => '7', 'shift_remind_on' => '1', 'shift_remind_hour' => '18', 'auto_remind_days' => '3', 'default_notify_mode' => 'instant',
    'mail_port' => '465', 'mail_secure' => 'ssl', 'month_split' => '0', 'side_month_reset' => '0', 'swap_max_cont' => '24', 'swap_max_gap' => '4', 'rule_rest' => '16', 'rule_leave_wknd' => '5',
    'req_merge_default' => '0', 'brand_logo_h' => '36', 'presence_pages' => '1', 'calls_on' => '1', 'banner_on' => '0', 'banner_tone' => 'danger', 'banner_aud' => 'all', 'banner_close' => 'session',
];
/** Adla eşlenen listeler: tablo => [ad, eşleme sütunu, değer sütunları, kullanıldığı yerler] */
const NM_CFG_LISTS = [
    'categories' => ['Bölüm', 'name', ['icon', 'color'], [['posts', 'category_id'], ['templates', 'category_id']]],
    'units' => ['Servis', 'name', [], [['posts', 'unit_id'], ['users', 'unit_id'], ['invites', 'unit_id']]],
    'titles' => ['Unvan', 'name', [], [['users', 'title_id']]],
    'roles' => ['Rol', 'name', ['perms'], [['users', 'role_id']]],
    'holidays' => ['Tatil', 'date', ['name', 'half', 'custom'], []],
];

function nm_cfg_norm(string $k, ?string $v): string
{
    $v = $v ?? (NM_CFG_DEF[$k] ?? (defined('MAIL_EVENTS') && isset(MAIL_EVENTS[$k]) ? '1' : ''));
    return trim($v);
}

/** @return array<string, string> ayar anahtarı => grup */
function nm_cfg_keymap(): array
{
    static $m = null;
    if ($m === null) { $m = []; foreach (array_keys(nm_cfg_groups()) as $g) foreach (nm_cfg_keys($g) as $k) $m[$k] = $g; }
    return $m;
}

function nm_cfg_read(PDO $pdo): array
{
    $o = [];
    foreach ($pdo->query('SELECT k, v FROM settings')->fetchAll(PDO::FETCH_ASSOC) as $r) $o[(string)$r['k']] = (string)$r['v'];
    return array_intersect_key($o, nm_cfg_keymap());
}

function nm_cfg_lists_read(PDO $pdo): array
{
    $o = [];
    foreach (NM_CFG_LISTS as $t => [, $key, $cols]) {
        $o[$t] = [];
        foreach ($pdo->query('SELECT id, ' . implode(', ', array_merge([$key], $cols)) . " FROM $t")->fetchAll(PDO::FETCH_ASSOC) as $r) {
            // Tatil kaydı her kayıtta silinip yeniden eklenir: kimlik yerine tarihle izlenir
            $o[$t][$t === 'holidays' ? (string)$r['date'] : 'i' . $r['id']] = array_map(fn($x) => $x === null ? '' : (string)$x, array_diff_key($r, ['id' => 1]));
        }
    }
    return $o;
}

/** İstek başında: sistem yöneticisi şablondaysa şu anki değerleri tut (api.php) */
function nm_cfg_watch(string $action): void
{
    if (!nm_multi() || !nm_sa_in() || nm_read_action($action)) return;
    $t = nm_tenant();
    if (empty($t['tpl'])) return;
    $GLOBALS['NM_CFG_WATCH'] = ['s' => nm_cfg_read(db()), 'l' => nm_cfg_lists_read(db())];
}

/** Yanıt yazılırken: farkı birimlere işle; sonuç yanıta 'ortak' olarak eklenir */
function nm_cfg_flush(): array
{
    $w = $GLOBALS['NM_CFG_WATCH'] ?? null;
    if (!$w) return [];
    unset($GLOBALS['NM_CFG_WATCH']);
    $now = nm_cfg_read(db());
    $ch = [];
    foreach (array_unique(array_merge(array_keys($w['s']), array_keys($now))) as $k) {
        $a = $w['s'][$k] ?? null; $b = $now[$k] ?? null;
        if (nm_cfg_norm($k, $a) !== nm_cfg_norm($k, $b)) $ch[$k] = [$a, $b];
    }
    $li = nm_cfg_lists_diff($w['l'], nm_cfg_lists_read(db()));
    if (!$ch && !$li) return [];
    return ['ortak' => nm_cfg_push($ch, $li)];
}

/** Kayıt hata verdiyse şablon eski hâline döner (yarım kalan değer birimlerden farklı görünmesin) */
function nm_cfg_abort(): void
{
    $w = $GLOBALS['NM_CFG_WATCH'];
    unset($GLOBALS['NM_CFG_WATCH']);
    try {
        if (db()->inTransaction()) return; // işlem zaten geri alınacak
        $back = $w['s'];
        foreach (array_keys(nm_cfg_read(db())) as $k) if (!array_key_exists($k, $back)) $back[$k] = null;
        nm_cfg_write(db(), $back);
    } catch (Throwable $e) { error_log('[dupcii] şablon geri alınamadı: ' . $e->getMessage()); }
}

/** @return array<int, array{t: string, op: string, old: ?array, new: ?array}> */
function nm_cfg_lists_diff(array $a, array $b): array
{
    $o = [];
    foreach (NM_CFG_LISTS as $t => $_) {
        foreach ($b[$t] as $id => $r) {
            if (!isset($a[$t][$id])) $o[] = ['t' => $t, 'op' => 'add', 'old' => null, 'new' => $r];
            elseif ($a[$t][$id] !== $r) $o[] = ['t' => $t, 'op' => 'set', 'old' => $a[$t][$id], 'new' => $r];
        }
        foreach ($a[$t] as $id => $r) if (!isset($b[$t][$id])) $o[] = ['t' => $t, 'op' => 'del', 'old' => $r, 'new' => null];
    }
    return $o;
}

/** Bu kapsamın birimleri: [birim, aradaki hastane kaydının kendi değerleri]; hastane şablonları da “tüm birimler”i izler */
function nm_cfg_scope_units(array $tpl): array
{
    $g = ($tpl['tpl'] ?? '') === 'g';
    $o = [];
    if ($g) foreach (m_all('SELECT id FROM hospitals') as $h) if ($x = nm_cfg_tpl_tenant('zzsh' . (int)$h['id'])) $o[] = $x;
    foreach (nm_tenants() as $t) if ($g || (int)$t['hospital_id'] === (int)$tpl['hospital_id']) $o[] = $t;
    return $o;
}

/** Daha özel katmanın verdiği anahtarlar: hastane (tüm birimler uygulanırken) ve birim */
function nm_cfg_own_layers(string $scope): array
{
    $o = [];
    foreach (m_all('SELECT scope, sid, data FROM cfg_layer') as $r) {
        if ($r['scope'] === 'g' || ($scope === 'h' && $r['scope'] === 'h')) continue;
        foreach (array_keys(json_decode((string)$r['data'], true) ?: []) as $k) $o[$r['scope'] . ':' . (int)$r['sid']][$k] = true;
    }
    return $o;
}

/**
 * Değişiklikleri kapsamın birimlerine işle ve katmana kaydet.
 * $force: birimin kendi değeri olsa da yaz (“O birimlere de uygula”).
 */
function nm_cfg_push(array $ch, array $li, bool $force = false): array
{
    $tpl = nm_tenant();
    $sc = ($tpl['tpl'] ?? '') === 'g' ? 'g' : 'h';
    $sid = $sc === 'g' ? 0 : (int)$tpl['hospital_id'];
    $map = nm_cfg_keymap(); $groups = nm_cfg_groups();
    $sa = need_sa();
    $brand = (bool)array_filter(array_keys($ch), fn($k) => ($map[$k] ?? '') === 'marka');
    $files = $brand ? nm_cfg_files_collect('marka') : [];
    // Sonradan açılacak birimler için katman kaydı
    $byG = [];
    foreach ($ch as $k => [, $new]) $byG[$map[$k]][$k] = $new;
    foreach ($byG as $g => $vals) {
        $r = m_one('SELECT data, locked FROM cfg_layer WHERE scope = ? AND sid = ? AND grp = ?', [$sc, $sid, $g]);
        $data = $vals + ($r ? (json_decode((string)$r['data'], true) ?: []) : []);
        if ($g === 'marka') { if ($files) $data['@files'] = $files; else unset($data['@files']); }
        nm_cfg_layer_put($sc, $sid, $g, $data, $r ? (int)$r['locked'] : 0, (string)$sa['name']);
    }
    if ($li) nm_cfg_layer_put($sc, $sid, 'listeler', nm_cfg_lists_named(db()), 0, (string)$sa['name']);

    $own = nm_cfg_own_layers($sc);
    $units = 0; $pending = 0; $kept = [];
    foreach (nm_cfg_scope_units($tpl) as $t) {
        $pdo = nm_tenant_peek($t);
        $real = (int)$t['id'] > 0;
        if (!$pdo) { if ($real) $pending++; continue; } // veritabanı ilk açılışta katmandan alır
        $k1 = $real ? 't:' . (int)$t['id'] : 'h:' . (int)$t['hospital_id'];
        $k2 = $real ? 'h:' . (int)$t['hospital_id'] : '';
        $why = []; $wrote = false;
        try {
            $cur = nm_cfg_read($pdo);
            $put = [];
            foreach ($ch as $k => [$old, $new]) {
                $c = nm_cfg_norm($k, $cur[$k] ?? null);
                if ($c === nm_cfg_norm($k, $new)) { $wrote = true; continue; }
                if ($force || ($c === nm_cfg_norm($k, $old) && !isset($own[$k1][$k]) && !isset($own[$k2][$k]))) $put[$k] = $new;
                else $why[$groups[$map[$k]][0]] = $k;
            }
            $pdo->beginTransaction();
            if ($put) { nm_cfg_write($pdo, $put); $wrote = true; }
            foreach ($li as $x) { $m = nm_cfg_list_apply($pdo, $x, $force); if ($m === '') $wrote = true; else $why[$m] = ''; }
            $pdo->commit();
            if ($put && $files) nm_cfg_files_write($t, ['@files' => $files]);
            // Hastane şablonu listeyi izledi: kendi kaydı varsa tazelensin
            if (!$real && $li && m_one("SELECT 1 AS x FROM cfg_layer WHERE scope = 'h' AND sid = ? AND grp = 'listeler'", [(int)$t['hospital_id']])) nm_cfg_layer_put('h', (int)$t['hospital_id'], 'listeler', nm_cfg_lists_named($pdo), 0, (string)$sa['name']);
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            error_log('[dupcii] ortak ayar yazılamadı ' . $t['tkey'] . ': ' . $e->getMessage());
            if ($real) $kept[] = ['key' => $t['tkey'], 'name' => $t['name'], 'hospital' => $t['hospital_name'], 'why' => ['Yazılamadı, yeniden deneyin'], 'keys' => array_keys($ch)];
            continue;
        }
        if (!$real) continue;
        if ($why) $kept[] = ['key' => $t['tkey'], 'name' => $t['name'], 'hospital' => $t['hospital_name'], 'why' => array_keys($why), 'keys' => array_values(array_filter($why))];
        if ($wrote) $units++;
    }
    $what = array_map(fn($g) => $groups[$g][0], array_keys($byG));
    foreach ($li as $x) $what[] = NM_CFG_LISTS[$x['t']][0] . ': ' . ($x['new'] ?? $x['old'])['name'];
    sa_audit($sa, 'cfg.apply', $sc === 'g' ? 'Tüm birimler' : (string)$tpl['hospital_name'], implode(', ', $what) . " · $units birim" . ($kept ? ' · kendi ayarını koruyan: ' . implode(', ', array_column($kept, 'name')) : ''));
    return ['units' => $units, 'pending' => $pending, 'kept' => $kept];
}

function nm_cfg_layer_put(string $sc, int $sid, string $g, array $data, int $locked, string $by): void
{
    m_q('INSERT INTO cfg_layer (scope, sid, grp, data, locked, updated_at, by_name) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(scope, sid, grp) DO UPDATE SET data = excluded.data, locked = excluded.locked, updated_at = excluded.updated_at, by_name = excluded.by_name',
        [$sc, $sid, $g, json_encode((object)$data, JSON_UNESCAPED_UNICODE), $locked, now(), $by]);
}

/** Listelerin adlı görüntüsü (yeni birim bununla başlar); tatil dahil */
function nm_cfg_lists_named(PDO $pdo): array { return array_map('array_values', nm_cfg_lists_read($pdo)); }

function nm_cfg_lc(string $s): string { return mb_strtolower(strtr(trim($s), ['I' => 'ı', 'İ' => 'i'])); }

/** Birimdeki aynı adlı kayıt */
function nm_cfg_list_find(PDO $pdo, string $t, string $v): ?array
{
    $key = NM_CFG_LISTS[$t][1];
    foreach ($pdo->query("SELECT * FROM $t ORDER BY id")->fetchAll(PDO::FETCH_ASSOC) as $r) if (nm_cfg_lc((string)$r[$key]) === nm_cfg_lc($v)) return $r;
    return null;
}

/** Tek liste değişikliğini bir birime işle. '' = tamam, dolu = birimde neden olduğu gibi kaldığı */
function nm_cfg_list_apply(PDO $pdo, array $x, bool $force = false): string
{
    [$lbl, $key, $cols, $uses] = NM_CFG_LISTS[$x['t']];
    $t = $x['t'];
    $say = fn(array $r) => $lbl . ' “' . $r['name'] . '”';
    if ($x['op'] === 'add') {
        if (nm_cfg_list_find($pdo, $t, $x['new'][$key])) return ''; // birimde zaten var
        $row = $x['new'];
        if ($t !== 'holidays') $row['sort'] = (int)$pdo->query("SELECT COALESCE(MAX(sort), 0) + 1 FROM $t")->fetchColumn();
        if ($t === 'roles') $row['created_at'] = now();
        $pdo->prepare("INSERT INTO $t (" . implode(', ', array_keys($row)) . ') VALUES (' . implode(', ', array_fill(0, count($row), '?')) . ')')->execute(array_values($row));
        return '';
    }
    $r = nm_cfg_list_find($pdo, $t, $x['old'][$key]);
    if ($x['op'] === 'set') {
        if (!$r) return nm_cfg_list_find($pdo, $t, $x['new'][$key]) ? '' : $say($x['old']) . ' bu birimde yok';
        $set = [];
        foreach (array_merge([$key], $cols) as $c) {
            if ($x['old'][$c] === $x['new'][$c]) continue;
            if (!$force && $c !== $key && (string)$r[$c] !== $x['old'][$c]) return $say($x['old']) . ' birimde farklı';
            $set[$c] = $x['new'][$c];
        }
        if (isset($set[$key]) && ($o = nm_cfg_list_find($pdo, $t, $x['new'][$key])) && $o['id'] !== $r['id']) return $say($x['new']) . ' birimde zaten var';
        if ($set) $pdo->prepare("UPDATE $t SET " . implode(', ', array_map(fn($c) => "$c = ?", array_keys($set))) . ' WHERE id = ?')->execute(array_merge(array_values($set), [$r['id']]));
        return '';
    }
    if (!$r) return '';
    if ($t === 'holidays' && (string)$r['name'] !== $x['old']['name']) return $say($r) . ' birimde farklı';
    foreach ($uses as [$ut, $uc]) {
        $q = $pdo->prepare("SELECT COUNT(*) FROM $ut WHERE $uc = ?"); $q->execute([$r['id']]);
        if ((int)$q->fetchColumn() > 0) return $say($r) . ' kullanılıyor, silinmedi';
    }
    if (!in_array($t, ['holidays', 'roles'], true) && (int)$pdo->query("SELECT COUNT(*) FROM $t")->fetchColumn() <= 1) return $say($r) . ' tek kayıt, silinmedi';
    $pdo->prepare("DELETE FROM $t WHERE id = ?")->execute([$r['id']]);
    return '';
}

/** Yeni birim (henüz kişisi ve içeriği yok): ortak listelerle başlar */
function nm_cfg_lists_seed(PDO $pdo, array $lists): void
{
    if ((int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn() > 0 || (int)$pdo->query('SELECT COUNT(*) FROM posts')->fetchColumn() > 0) return;
    foreach (NM_CFG_LISTS as $t => [, $key]) {
        if (empty($lists[$t]) || !is_array($lists[$t])) continue;
        $want = array_map(fn($r) => nm_cfg_lc((string)$r[$key]), $lists[$t]);
        foreach ($lists[$t] as $r) {
            $x = nm_cfg_list_find($pdo, $t, (string)$r[$key]);
            // Aynı ad / tarih varsa değerleri (renk, yetki, tatil adı) ortak listedeki gibi olur
            $old = $x ? array_map(fn($v) => $v === null ? '' : (string)$v, array_intersect_key($x, $r)) : null;
            nm_cfg_list_apply($pdo, ['t' => $t, 'op' => $x ? 'set' : 'add', 'old' => $old, 'new' => $r], true);
        }
        // Şablonda olmayanlar silinir; tatilde yalnız şablonun kapsadığı yıllar (sonraki yıllar birimde hesaplanmış olabilir)
        $last = $t === 'holidays' ? substr(max($want), 0, 4) . '-12-31' : '';
        foreach ($pdo->query("SELECT id, $key AS k FROM $t")->fetchAll(PDO::FETCH_ASSOC) as $r) if (($last === '' || (string)$r['k'] <= $last) && !in_array(nm_cfg_lc((string)$r['k']), $want, true)) $pdo->prepare("DELETE FROM $t WHERE id = ?")->execute([$r['id']]);
    }
}

/** Birimin izlediği ortak değerler: hastane şablonu, yoksa tüm birimler şablonu (hiç açılmadıysa null) */
function nm_cfg_common(array $t): ?array
{
    foreach (array_merge((int)$t['hospital_id'] > 0 ? ['zzsh' . (int)$t['hospital_id']] : [], ['zzsg']) as $k) {
        if (($x = nm_cfg_tpl_tenant($k)) && ($pdo = nm_tenant_peek($x))) { try { return nm_cfg_read($pdo); } catch (Throwable $e) { /* */ } }
    }
    return null;
}
