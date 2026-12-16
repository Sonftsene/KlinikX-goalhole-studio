<?php
/**
 * Kullanım istatistiği (5.9.12): hangi bölümün kim tarafından ne kadar kullanıldığı.
 *  - Sayım çevrimiçi yoklamasından (pr_touch) gelir: bölüme her girişte "açılış" +1, sayfa öndeyken geçen süre bölüme eklenir.
 *    Yalnız bölüm adı saklanır (ör. "Birim sorunları", "Mesajlar"); içerik, kayıt numarası ya da yazılan hiçbir şey saklanmaz.
 *  - Tablo ku_day: gün × kişi × bölüm (açılış, saniye). 400 günden eskiler silinir; kişi silinince satırları da silinir.
 *  - Birim yöneticisi kendi biriminin kişi kişi istatistiğini görür; sistem yöneticisi hastane / birim toplamlarını ve
 *    istediği birimin kişi listesini (salt-okur) görür.
 */
declare(strict_types=1);

const KU_DAYS = [7, 30, 90, 365];

function ku_ensure(): void
{
    static $done = false;
    if ($done) return;
    $done = true;
    if (setting('ku_schema', '') === '1') return;
    $end = DB_DRIVER === 'mysql' ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : '';
    db()->exec("CREATE TABLE IF NOT EXISTS ku_day (day VARCHAR(10) NOT NULL, user_id INT NOT NULL, sec VARCHAR(80) NOT NULL, opens INT NOT NULL DEFAULT 0, secs INT NOT NULL DEFAULT 0, PRIMARY KEY (day, user_id, sec))$end");
    try { db()->exec('CREATE INDEX ku_day_u ON ku_day (user_id, day)'); } catch (Throwable $e) { /* var */ }
    set_setting('ku_schema', '1');
}

/** Bölüm anahtarı: ekrandaki ad (ör. "Nöbet › Takvimim"), yoksa adresin bölümü */
function ku_sec(string $page, string $label): string
{
    $l = trim($label);
    if ($l === '' || $l === 'dupcii') $l = $page === '#/' ? 'Ana sayfa' : $page;
    return mb_substr($l, 0, 80);
}

/** Çevrimiçi yoklamasından: bölüme giriş ve öndeki süre */
function ku_count(array $me, string $page, string $label, int $vis): void
{
    if (!empty($me['sa_virtual']) || (int)($me['id'] ?? 0) <= 0) return;
    $k = ku_sec($page, $label);
    $now = time();
    $last = $_SESSION['ku'] ?? null;
    $add = []; // sec => [opens, secs]
    if (is_array($last) && $last[2] && $now - $last[1] > 0 && $now - $last[1] <= 150) $add[$last[0]] = [0, $now - $last[1]]; // önceki bölümde geçen süre
    if ($vis && (!is_array($last) || $last[0] !== $k || $now - $last[1] > 1800)) $add[$k] = [($add[$k][0] ?? 0) + 1, $add[$k][1] ?? 0];
    $_SESSION['ku'] = [$k, $now, $vis];
    if (!$add) return;
    try {
        ku_ensure();
        $day = date('Y-m-d');
        foreach ($add as $sec => [$o, $s]) {
            $sec = (string)$sec;
            $n = q('UPDATE ku_day SET opens = opens + ?, secs = secs + ? WHERE day = ? AND user_id = ? AND sec = ?', [$o, $s, $day, (int)$me['id'], $sec])->rowCount();
            if ($n === 0) { try { q('INSERT INTO ku_day (day, user_id, sec, opens, secs) VALUES (?, ?, ?, ?, ?)', [$day, (int)$me['id'], $sec, $o, $s]); } catch (Throwable $e) { /* aynı anda yazıldı */ } }
        }
    } catch (Throwable $e) { error_log('[dupcii] kullanım: ' . $e->getMessage()); }
}

function ku_days(): int { $d = (int)i('days'); return in_array($d, KU_DAYS, true) ? $d : 30; }

/**
 * Bir birimin istatistiği (kendi veritabanı ya da sistem yöneticisi için salt-okur bağlantı).
 * @param callable $rows fn(string $sql, array $par): array
 */
function ku_unit_stats(callable $rows, int $days, ?int $uid = null): array
{
    $from = date('Y-m-d', strtotime('-' . ($days - 1) . ' days'));
    $users = [];
    foreach ($rows('SELECT id, name, status, role FROM users', []) as $u) $users[(int)$u['id']] = $u;
    $people = [];
    foreach ($rows('SELECT user_id, SUM(opens) o, SUM(secs) s, COUNT(DISTINCT day) d, MAX(day) last FROM ku_day WHERE day >= ? GROUP BY user_id', [$from]) as $r) {
        $id = (int)$r['user_id'];
        $u = $users[$id] ?? null;
        $people[$id] = ['id' => $id, 'name' => $u ? (string)$u['name'] : 'Silinmiş kişi', 'left' => $u && $u['status'] === 'left', 'opens' => (int)$r['o'], 'secs' => (int)$r['s'], 'days' => (int)$r['d'], 'last' => $r['last'], 'top' => []];
    }
    $secs = [];
    foreach ($rows('SELECT user_id, sec, SUM(opens) o, SUM(secs) s FROM ku_day WHERE day >= ? GROUP BY user_id, sec', [$from]) as $r) {
        $id = (int)$r['user_id'];
        if (isset($people[$id])) $people[$id]['top'][] = ['sec' => $r['sec'], 'opens' => (int)$r['o'], 'secs' => (int)$r['s']];
        $k = (string)$r['sec'];
        $secs[$k] = $secs[$k] ?? ['sec' => $k, 'opens' => 0, 'secs' => 0, 'people' => 0];
        $secs[$k]['opens'] += (int)$r['o']; $secs[$k]['secs'] += (int)$r['s']; $secs[$k]['people']++;
    }
    foreach ($people as &$p) { usort($p['top'], fn($a, $b) => [$b['secs'], $b['opens']] <=> [$a['secs'], $a['opens']]); $p['top'] = array_slice($p['top'], 0, $uid === $p['id'] ? 50 : 3); }
    unset($p);
    $people = array_values($people);
    usort($people, fn($a, $b) => [$b['secs'], $b['opens']] <=> [$a['secs'], $a['opens']]);
    $secs = array_values($secs);
    usort($secs, fn($a, $b) => [$b['secs'], $b['opens']] <=> [$a['secs'], $a['opens']]);
    $daily = [];
    foreach ($rows('SELECT day, COUNT(DISTINCT user_id) u, SUM(opens) o, SUM(secs) s FROM ku_day WHERE day >= ?' . ($uid ? ' AND user_id = ?' : '') . ' GROUP BY day ORDER BY day', $uid ? [$from, $uid] : [$from]) as $r) $daily[] = ['day' => $r['day'], 'users' => (int)$r['u'], 'opens' => (int)$r['o'], 'secs' => (int)$r['s']];
    $active = count(array_filter($users, fn($u) => $u['status'] === 'active'));
    // Hiç kullanmayan etkin kişiler (yönetici kimin uygulamayı açmadığını görsün)
    $seen = array_flip(array_column($people, 'id'));
    $never = array_values(array_map(fn($u) => (string)$u['name'], array_filter($users, fn($u) => $u['status'] === 'active' && !isset($seen[(int)$u['id']]))));
    sort($never);
    return [
        'days' => $days, 'from' => $from,
        'total' => ['people' => count($people), 'users' => $active, 'opens' => array_sum(array_column($people, 'opens')), 'secs' => array_sum(array_column($people, 'secs'))],
        'people' => $uid ? array_values(array_filter($people, fn($p) => $p['id'] === $uid)) : $people,
        'sections' => array_slice($secs, 0, 40), 'daily' => $daily, 'never' => $uid ? [] : $never,
    ];
}

/** Birim yöneticisi: kendi biriminin istatistiği */
function a_ku_stats(): void
{
    need_admin();
    ku_ensure();
    $uid = (int)i('uid') ?: null;
    out(ku_unit_stats(fn($sql, $par) => all($sql, $par), ku_days(), $uid) + ['since' => (string)setting('ku_since', '')]);
}

/** Sistem yöneticisi: hastane ve birim toplamları; tkey verilirse o birimin kişi kişi istatistiği */
function a_sa_ku(): void
{
    need_sa();
    $days = ku_days();
    $from = date('Y-m-d', strtotime('-' . ($days - 1) . ' days'));
    $key = s('tkey', 16);
    $tenants = function_exists('nm_tenants') ? nm_tenants() : [];
    if ($key !== '') {
        $t = null;
        foreach ($tenants as $x) if ((string)$x['tkey'] === $key) $t = $x;
        if (!$t) fail('Birim bulunamadı.', 404);
        $p = nm_tenant_peek($t) ?? fail('Birimin verisi okunamadı.', 500);
        $run = function ($sql, $par) use ($p) { try { $st = $p->prepare($sql); $st->execute($par); return $st->fetchAll(); } catch (Throwable $e) { return []; } };
        $uid = (int)i('uid') ?: null;
        out(ku_unit_stats($run, $days, $uid) + ['unit' => ['tkey' => $t['tkey'], 'name' => $t['name'], 'hospital' => $t['hospital_name']]]);
    }
    $hs = [];
    $all = ['people' => 0, 'users' => 0, 'opens' => 0, 'secs' => 0];
    $secAll = [];
    foreach ($tenants as $t) {
        $row = ['tkey' => $t['tkey'], 'name' => $t['name'], 'people' => 0, 'users' => 0, 'opens' => 0, 'secs' => 0, 'last' => null];
        $p = nm_tenant_peek($t);
        if ($p) {
            try { $row['users'] = (int)$p->query("SELECT COUNT(*) FROM users WHERE status = 'active'")->fetchColumn(); } catch (Throwable $e) { /* */ }
            try {
                $st = $p->prepare('SELECT COUNT(DISTINCT user_id) u, SUM(opens) o, SUM(secs) s, MAX(day) l FROM ku_day WHERE day >= ?');
                $st->execute([$from]);
                $r = $st->fetch();
                if ($r) { $row['people'] = (int)$r['u']; $row['opens'] = (int)$r['o']; $row['secs'] = (int)$r['s']; $row['last'] = $r['l']; }
                $st = $p->prepare('SELECT sec, SUM(opens) o, SUM(secs) s FROM ku_day WHERE day >= ? GROUP BY sec');
                $st->execute([$from]);
                foreach ($st->fetchAll() as $x) { $k = (string)$x['sec']; $secAll[$k] = $secAll[$k] ?? ['sec' => $k, 'opens' => 0, 'secs' => 0, 'units' => 0]; $secAll[$k]['opens'] += (int)$x['o']; $secAll[$k]['secs'] += (int)$x['s']; $secAll[$k]['units']++; }
            } catch (Throwable $e) { /* ku_day henüz yok: kimse girmedi */ }
        }
        $hk = (string)($t['hospital_name'] ?? '');
        $hs[$hk] = $hs[$hk] ?? ['name' => $hk, 'people' => 0, 'users' => 0, 'opens' => 0, 'secs' => 0, 'units' => []];
        foreach (['people', 'users', 'opens', 'secs'] as $f) { $hs[$hk][$f] += $row[$f]; $all[$f] += $row[$f]; }
        $hs[$hk]['units'][] = $row;
    }
    $secAll = array_values($secAll);
    usort($secAll, fn($a, $b) => [$b['secs'], $b['opens']] <=> [$a['secs'], $a['opens']]);
    out(['days' => $days, 'from' => $from, 'total' => $all, 'hospitals' => array_values($hs), 'sections' => array_slice($secAll, 0, 30)]);
}

$GLOBALS['NM_JOBS']['ku_gc'] = function (bool $force): void {
    try { ku_ensure(); q('DELETE FROM ku_day WHERE day < ?', [date('Y-m-d', strtotime('-400 days'))]); } catch (Throwable $e) { /* */ }
};
// Sayımın başladığı gün (istatistikte "bu tarihten beri" yazar)
$GLOBALS['NM_BOOT'][] = function (array $me): array {
    try { if (setting('ku_since', '') === '') set_setting('ku_since', date('Y-m-d')); } catch (Throwable $e) { /* */ }
    return [];
};

return [
    'ku.stats' => 'a_ku_stats',
    'sa.ku' => 'a_sa_ku',
];
