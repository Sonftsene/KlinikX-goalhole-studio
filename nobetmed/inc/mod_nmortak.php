<?php
/**
 * dupcii ↔ NöbetMatik PRO ortak çalışma (5.13.0). Sözleşme: nobetmed-dev/NOBETMATIK-ORTAK.md. Adres ve anahtar hesapla geçişinkiyle aynı.
 *
 * 1) Liste gönderimi (nmo_*, birim veritabanı): sorumlu listede açar; bu ay ve sonraki aylar her değişiklikten sonra kendiliğinden NöbetMatik'e gider.
 *    Kaynak (E-Tablolar, Excel, canlı tablo, çizelge) fark etmez: okunmuş nöbet kayıtları + kabul edilmiş değişimler gönderilir, dosyaya dokunulmaz.
 *    Ayın tek kaynağı olur: NöbetMatik'ten gelen ay geri gönderilmez; dupcii'den giden ay NöbetMatik'ten kabul edilmez. Boş / yarım okunan ay gönderilmez.
 * 2) Birim eşleme (nmb_*, merkez): iki taraftaki birimler karşılaştırılır; bağlama ve karşıda açma sistem yöneticisinin tek onayıyla
 *    (isterse yeni birimler için otomatik) olur. Şüpheli durumda (benzer ad, çift kayıt) hiçbir şey yapılmaz, haber verilir.
 */
declare(strict_types=1);

const NMO_GAP = 60;        // aynı ay art arda en erken (sn): canlı tabloda her tuşta gönderim olmasın
const NMO_MIN_DAYS = 10;   // ayın listesi sayılması için en az gün (komşu ayın birkaç günü ay sanılmasın)

/* ================= 1) Liste gönderimi ================= */

function nmo_ensure(): void
{
    static $ok = false;
    if ($ok) return;
    $ok = true;
    if (setting('nmo_schema', '') === '1') return;
    $end = DB_DRIVER === 'mysql' ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    db()->exec("CREATE TABLE IF NOT EXISTS nmo_lists (roster_id INT NOT NULL PRIMARY KEY, peer_unit VARCHAR(100) NOT NULL, by_name VARCHAR(120) NOT NULL, at VARCHAR(19) NOT NULL)$end");
    db()->exec("CREATE TABLE IF NOT EXISTS nmo_months (roster_id INT NOT NULL, ym VARCHAR(7) NOT NULL, peer_unit VARCHAR(100) NOT NULL, h VARCHAR(64) NOT NULL DEFAULT '', people INT NOT NULL DEFAULT 0, sent_at VARCHAR(19) NULL,
        try_at INT NOT NULL DEFAULT 0, fails INT NOT NULL DEFAULT 0, hold VARCHAR(10) NOT NULL DEFAULT '', msg VARCHAR(200) NOT NULL DEFAULT '', PRIMARY KEY (roster_id, ym, peer_unit))$end");
    set_setting('nmo_schema', '1');
}
function nmo_ready(): bool { return setting('nmo_schema', '') === '1'; }

/** Bu birime eşlenmiş NöbetMatik servisleri */
function nmo_peers(): array
{
    if (!nmg_on()) return [];
    nmg_ensure();
    return m_all('SELECT peer_unit AS id, peer_name AS name, peer_hospital AS hospital FROM nmg_unit WHERE tkey = ? ORDER BY at', [(string)nm_tenant()['tkey']]);
}
/** Bu ay dupcii'den NöbetMatik'e gidiyor mu (gönderim açık ve en az bir kez ulaştı) */
function nmo_sent(int $rid, string $ym): bool
{
    return nmo_ready() && (bool)val('SELECT COUNT(*) FROM nmo_months m JOIN nmo_lists l ON l.roster_id = m.roster_id AND l.peer_unit = m.peer_unit WHERE m.roster_id = ? AND m.ym = ? AND m.sent_at IS NOT NULL', [$rid, $ym]);
}

/** NöbetMatik'ten gelen ayın dosyası işaretlenir; ay sonra dupcii'de yeniden yüklenir / düzenlenirse son dosya değişir ve ay dupcii'nin olur */
function nmo_mark_from(int $rid, string $ym, int $attId): void
{
    $j = json_decode((string)setting('nmx_orig', ''), true);
    $j = is_array($j) ? $j : [];
    $j[(string)$rid][$ym] = $attId;
    if (count($j[(string)$rid]) > 24) { ksort($j[(string)$rid]); $j[(string)$rid] = array_slice($j[(string)$rid], -24, null, true); }
    set_setting('nmx_orig', json_encode($j, JSON_UNESCAPED_UNICODE));
}
/** Kaynağı NöbetMatik olan aylar (geri gönderilmez) */
function nmo_from(array $r): array
{
    if ((int)$r['src_on'] === 1) return array_map('strval', array_keys(nmx_months((int)$r['id'])));
    $j = json_decode((string)setting('nmx_orig', ''), true);
    $o = [];
    if (is_array($j) && function_exists('rm_on') && rm_on()) foreach ((array)($j[(string)(int)$r['id']] ?? []) as $ym => $att)
        if ((int)(val('SELECT attachment_id FROM roster_files WHERE roster_id = ? AND ym = ? ORDER BY id DESC LIMIT 1', [(int)$r['id'], $ym]) ?? 0) === (int)$att) $o[] = (string)$ym;
    return $o;
}

/** Gönderilecek aylar: bu ay ve sonrası; geçen ay yalnız daha önce gönderildiyse (kesinleşen değişimler) */
function nmo_yms(array $r): array
{
    $cur = date('Y-m'); $prev = date('Y-m', strtotime('first day of -1 month'));
    $o = [];
    foreach (all('SELECT SUBSTR(s.date, 1, 7) AS ym, COUNT(DISTINCT s.date) AS n FROM roster_shifts s JOIN rosters r ON r.id = s.roster_id AND r.parsed_file_id = s.file_id WHERE s.roster_id = ? AND s.date >= ? GROUP BY SUBSTR(s.date, 1, 7) ORDER BY ym', [(int)$r['id'], $prev . '-01']) as $x)
        if ((int)$x['n'] >= NMO_MIN_DAYS && ($x['ym'] >= $cur || nmo_sent((int)$r['id'], (string)$x['ym']))) $o[] = (string)$x['ym'];
    return array_values(array_diff($o, nmo_from($r)));
}

/** Ayın kişileri: okunmuş kayıtlar + kabul edilmiş, listeye henüz işlenmemiş değişimler. E-posta gönderilmez; bağlı hesabın NöbetMatik numarası gider */
function nmo_people(int $rid, string $ym): array
{
    $from = $ym . '-01'; $to = date('Y-m-t', strtotime($from));
    $tl = [];
    foreach (all('SELECT s.* FROM roster_shifts s JOIN rosters r ON r.id = s.roster_id AND r.parsed_file_id = s.file_id WHERE s.roster_id = ? AND s.date >= ? AND s.date <= ? ORDER BY s.id', [$rid, $from, $to]) as $x) {
        $k = swap_key((string)$x['name']);
        if (!isset($tl[$k])) $tl[$k] = ['name' => $x['name'], 'title' => $x['title'], 'days' => []];
        if (!isset($tl[$k]['days'][$x['date']]) || $x['kind'] === 'shift') $tl[$k]['days'][$x['date']] = $x;
    }
    if (!$tl) return [];
    $tl = swap_pending_overlay($tl, $from, $to, $rid);
    $acc = [];
    foreach (m_all('SELECT uid, peer_sub FROM nmg_acc WHERE tkey = ? AND peer_sub IS NOT NULL', [(string)nm_tenant()['tkey']]) as $a) $acc[(int)$a['uid']] = (string)$a['peer_sub'];
    $names = $acc && function_exists('nl_map') ? nl_map() : [];
    $o = [];
    foreach ($tl as $p) {
        $g = [];
        foreach ($p['days'] as $d => $x) {
            if (substr((string)$d, 0, 7) !== $ym || trim((string)($x['code'] ?? '')) === '') continue;
            $g[] = ['g' => (int)substr((string)$d, 8, 2), 'kod' => (string)$x['code'], 'ad' => (string)($x['label'] ?? ''), 'tur' => (string)($x['kind'] ?? 'shift'),
                'saat' => isset($x['hours']) ? (float)$x['hours'] : null, 'bas' => (string)($x['start_time'] ?? ''), 'bit' => (string)($x['end_time'] ?? '')];
        }
        $uid = $names ? (int)($names[nl_key((string)$p['name'])] ?? 0) : 0;
        $o[] = ['ad' => (string)$p['name'], 'unvan' => (string)($p['title'] ?? ''), 'hesap' => $acc[$uid] ?? '', 'gunler' => $g];
    }
    return $o;
}

/** Bir ayı gerekiyorsa gönder. $user: kişi bekliyor (ara verme beklenmez), $force: “yine de gönder” */
function nmo_send(array $r, array $L, string $ym, bool $user = false, bool $force = false): void
{
    $rid = (int)$r['id']; $pu = (string)$L['peer_unit'];
    $m = one('SELECT * FROM nmo_months WHERE roster_id = ? AND ym = ? AND peer_unit = ?', [$rid, $ym, $pu]);
    if (!$m) {
        try { q('INSERT INTO nmo_months (roster_id, ym, peer_unit) VALUES (?, ?, ?)', [$rid, $ym, $pu]); } catch (Throwable $e) { return; } // aynı anda başka istek
        $m = one('SELECT * FROM nmo_months WHERE roster_id = ? AND ym = ? AND peer_unit = ?', [$rid, $ym, $pu]);
    }
    $set = function (array $f) use ($rid, $ym, $pu): void {
        q('UPDATE nmo_months SET ' . implode(', ', array_map(fn($k) => "$k = ?", array_keys($f))) . ' WHERE roster_id = ? AND ym = ? AND peer_unit = ?', array_merge(array_values($f), [$rid, $ym, $pu]));
    };
    $wait = (int)$m['fails'] ? min(6 * 3600, 60 * (2 ** min((int)$m['fails'], 8))) : NMO_GAP;
    if (!$user && !$force && (int)$m['try_at'] > time() - $wait) return;
    if ($m['hold'] === 'dolu' && !$force) return;
    $people = nmo_people($rid, $ym);
    $n = count(array_filter($people, fn($p) => (bool)$p['gunler']));
    $h = hash('sha256', json_encode([$r['name'], $people], JSON_UNESCAPED_UNICODE));
    if ($m['sent_at'] && $m['h'] === $h && !$force) { if ($m['hold'] !== '') $set(['hold' => '', 'msg' => 'Güncel']); return; }
    if (!$n) { if ($m['hold'] !== 'bos') $set(['hold' => 'bos', 'msg' => 'Bu ay boş okundu; gönderilmedi. NöbetMatik’te son sağlam liste duruyor.']); return; }
    if (!$force && $m['sent_at'] && $n * 2 < (int)$m['people']) { if ($m['hold'] !== 'azaldi') $set(['hold' => 'azaldi', 'msg' => 'Kişi sayısı ' . $m['people'] . ' iken ' . $n . ' oldu; yanlış okuma olabileceği için gönderilmedi.']); return; }
    // Aynı ayı iki istek birden göndermesin
    if (q('UPDATE nmo_months SET try_at = ? WHERE roster_id = ? AND ym = ? AND peer_unit = ? AND try_at = ?', [max(time(), (int)$m['try_at'] + 1), $rid, $ym, $pu, (int)$m['try_at']])->rowCount() !== 1) return;
    [$ok, $e] = nmg_call('liste', ['birim' => $pu, 'liste' => nmo_list_id($rid), 'ad' => (string)$r['name'], 'ym' => $ym, 'surum' => (int)(microtime(true) * 1000), 'uzerine' => $force || $m['sent_at'], 'kisiler' => $people]);
    if ($ok) $set(['h' => $h, 'people' => $n, 'sent_at' => now(), 'fails' => 0, 'hold' => '', 'msg' => mb_substr((string)($ok['message'] ?? 'Gönderildi'), 0, 200)]);
    elseif (($GLOBALS['NMG_LAST']['kod'] ?? '') === 'dolu') $set(['hold' => 'dolu', 'fails' => 0, 'msg' => 'NöbetMatik’te bu ay için hazırlanmış bir çizelge var; üstüne yazılmadı.']);
    else $set(['fails' => (int)$m['fails'] + 1, 'msg' => mb_substr($e, 0, 200)]);
}
function nmo_list_id(int $rid): string { return (string)nm_tenant()['tkey'] . '-' . $rid; }

/** Gönderim kapanınca / liste silinince ay NöbetMatik'te serbest kalır; ulaşılamazsa görev yeniden dener */
function nmo_release(int $limit = 12): void
{
    foreach (all('SELECT m.* FROM nmo_months m LEFT JOIN nmo_lists l ON l.roster_id = m.roster_id AND l.peer_unit = m.peer_unit WHERE l.roster_id IS NULL ORDER BY m.try_at LIMIT ' . $limit) as $m) {
        $k = [(int)$m['roster_id'], $m['ym'], $m['peer_unit']];
        if (!$m['sent_at'] && !(int)$m['try_at']) { q('DELETE FROM nmo_months WHERE roster_id = ? AND ym = ? AND peer_unit = ?', $k); continue; }
        if ((int)$m['fails'] && (int)$m['try_at'] > time() - min(6 * 3600, 60 * (2 ** min((int)$m['fails'], 8)))) continue;
        [$ok] = nmg_call('liste_sil', ['birim' => $m['peer_unit'], 'liste' => nmo_list_id((int)$m['roster_id']), 'ym' => $m['ym']]);
        if ($ok || ($GLOBALS['NMG_LAST']['kod'] ?? '') === 'birim_yok') q('DELETE FROM nmo_months WHERE roster_id = ? AND ym = ? AND peer_unit = ?', $k);
        else q('UPDATE nmo_months SET fails = 1, try_at = ? WHERE roster_id = ? AND ym = ? AND peer_unit = ?', array_merge([time()], $k));
    }
}

/** Açık listelerin değişen aylarını gönder */
function nmo_run(): ?int
{
    if (!nm_multi() || !nmo_ready() || !nmg_on()) return null;
    q('DELETE FROM nmo_lists WHERE roster_id NOT IN (SELECT id FROM rosters)');
    $ok = array_column(nmo_peers(), 'id');
    $n = 0;
    foreach (all('SELECT * FROM nmo_lists') as $L) {
        if (!in_array($L['peer_unit'], $ok, true)) continue; // eşleme kaldırılmış
        $r = one('SELECT * FROM rosters WHERE id = ?', [(int)$L['roster_id']]);
        foreach (nmo_yms($r) as $ym) { nmo_send($r, $L, $ym); $n++; }
        // Yayından kalkan / silinen ay: NöbetMatik'teki son hâli durur, sorumlu görür
        $yms = nmo_yms($r);
        foreach (all("SELECT ym FROM nmo_months WHERE roster_id = ? AND peer_unit = ? AND sent_at IS NOT NULL AND ym >= ? AND hold = ''", [(int)$r['id'], $L['peer_unit'], date('Y-m')]) as $x)
            if (!in_array($x['ym'], $yms, true)) q("UPDATE nmo_months SET hold = 'bos', msg = ? WHERE roster_id = ? AND ym = ? AND peer_unit = ?", ['Bu ay artık listede yok ya da NöbetMatik’ten geliyor; gönderim durdu.', (int)$r['id'], $x['ym'], $L['peer_unit']]);
    }
    nmo_release();
    return $n ?: null;
}

function nmo_out(int $rid): array
{
    $r = nmx_roster($rid);
    $peers = nmo_peers();
    $L = nmo_ready() ? one('SELECT * FROM nmo_lists WHERE roster_id = ?', [$rid]) : null;
    $ms = $L ? all('SELECT ym, people, sent_at, hold, fails, msg FROM nmo_months WHERE roster_id = ? AND peer_unit = ? AND ym >= ? ORDER BY ym', [$rid, $L['peer_unit'], date('Y-m')]) : [];
    return ['on' => (bool)$L, 'ready' => nmg_on(), 'multi' => nm_multi(), 'peers' => $peers, 'peer' => $L['peer_unit'] ?? null, 'gone' => $L && !in_array($L['peer_unit'], array_column($peers, 'id'), true),
        'by' => $L['by_name'] ?? null, 'months' => $ms, 'from' => nmo_from($r)];
}
function a_nmo_get(): void { need_publisher(); out(nmo_out((int)i('id'))); }
function a_nmo_set(): void
{
    $me = need_publisher();
    $rid = (int)i('id');
    $r = nmx_roster($rid);
    nmo_ensure();
    if (b('on')) {
        $p = nmo_peers();
        if (!$p) fail('Biriminiz henüz bir NöbetMatik servisiyle eşlenmemiş.', 409);
        $pu = s('peer', 100) ?: (count($p) === 1 ? $p[0]['id'] : '');
        if (!in_array($pu, array_column($p, 'id'), true)) fail('Listenin gideceği NöbetMatik servisini seçin.');
        q('DELETE FROM nmo_lists WHERE roster_id = ?', [$rid]);
        q('INSERT INTO nmo_lists (roster_id, peer_unit, by_name, at) VALUES (?, ?, ?, ?)', [$rid, $pu, $me['name'], now()]);
        audit($me, 'settings.save', 'NöbetMatik’e gönderim', $r['name'] . ' · açıldı');
        $L = one('SELECT * FROM nmo_lists WHERE roster_id = ?', [$rid]);
        foreach (nmo_yms($r) as $ym) nmo_send($r, $L, $ym, true);
    } else {
        q('DELETE FROM nmo_lists WHERE roster_id = ?', [$rid]);
        audit($me, 'settings.save', 'NöbetMatik’e gönderim', $r['name'] . ' · kapatıldı');
    }
    nmo_release();
    out(nmo_out($rid));
}
/** Şimdi dene / bekletilen ayı yine de gönder */
function a_nmo_now(): void
{
    $me = need_publisher();
    $rid = (int)i('id');
    $r = nmx_roster($rid);
    $L = nmo_ready() ? one('SELECT * FROM nmo_lists WHERE roster_id = ?', [$rid]) : null;
    if (!$L || !in_array($L['peer_unit'], array_column(nmo_peers(), 'id'), true)) fail('Bu listede NöbetMatik’e gönderim açık değil.', 409);
    $ym = s('ym', 7);
    $yms = nmo_yms($r);
    if ($ym !== '' && !in_array($ym, $yms, true)) fail('Bu ay listede yok ya da NöbetMatik’ten geliyor.', 409);
    foreach ($ym !== '' ? [$ym] : $yms as $x) nmo_send($r, $L, $x, true, b('force') && $ym !== '');
    if (b('force')) audit($me, 'settings.save', 'NöbetMatik’e gönderim', $r['name'] . ' · ' . $ym . ' yine de gönderildi');
    out(nmo_out($rid));
}

/* ================= 2) Birim eşleme (sistem yöneticisi) ================= */

function nmb_ensure(): void
{
    static $ok = false;
    if ($ok) return;
    $ok = true;
    nmg_ensure();
    merkez()->exec("CREATE TABLE IF NOT EXISTS nmb_peer (id TEXT PRIMARY KEY, name TEXT NOT NULL, hospital TEXT NOT NULL, leads TEXT NOT NULL DEFAULT '[]', first_at TEXT NOT NULL, live INTEGER NOT NULL DEFAULT 1)");
    merkez()->exec('CREATE TABLE IF NOT EXISTS nmb_skip (k TEXT PRIMARY KEY, at TEXT NOT NULL)'); // p:<servis> | u:<birim> gizlenen öneri
}
function nmb_set(string $k, string $v): void { m_q('INSERT OR REPLACE INTO m_settings (k, v) VALUES (?, ?)', [$k, $v]); }
function nmb_uname(array $x): string { return trim($x['hospital'] . ' · ' . $x['name'], ' ·'); }

/** NöbetMatik servislerini al. Dönen: hata iletisi ya da '' */
function nmb_refresh(): string
{
    nmb_ensure();
    [$r, $e] = nmg_call('birimler', []);
    nmb_set('nmb_at', (string)time());
    if ($r && !is_array($r['birimler'] ?? null)) { $r = null; $e = 'NöbetMatik’in birim yanıtı eksik.'; }
    if (!$r && in_array($GLOBALS['NMG_LAST']['code'] ?? 0, [200, 400, 404, 419], true)) $e = 'NöbetMatik’te ortak çalışma dosyaları henüz kurulmamış.';
    nmb_set('nmb_err', $r ? '' : $e);
    if (!$r) return $e;
    $str = fn($v, int $n): string => is_string($v) ? mb_substr(trim(preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $v) ?? ''), 0, $n) : '';
    $p = merkez(); $p->beginTransaction();
    try {
        m_q('UPDATE nmb_peer SET live = 0');
        foreach (array_slice($r['birimler'], 0, 2000) as $x) {
            if (!is_array($x) || !is_string($x['id'] ?? null) || !preg_match('/^[A-Za-z0-9_.:-]{1,100}$/', $x['id']) || $str($x['name'] ?? '', 120) === '') continue;
            $ls = [];
            foreach (array_slice((array)($x['sorumlular'] ?? []), 0, 50) as $l) {
                $em = is_array($l) ? mb_strtolower($str($l['email'] ?? '', 190)) : '';
                if (filter_var($em, FILTER_VALIDATE_EMAIL) && $str($l['name'] ?? '', 120) !== '') $ls[] = ['name' => $str($l['name'], 120), 'email' => $em];
            }
            m_q('INSERT OR IGNORE INTO nmb_peer (id, name, hospital, first_at) VALUES (?, ?, ?, ?)', [$x['id'], '', '', now()]);
            m_q('UPDATE nmb_peer SET name = ?, hospital = ?, leads = ?, live = 1 WHERE id = ?', [$str($x['name'], 120), $str($x['hospital'] ?? '', 160), json_encode($ls, JSON_UNESCAPED_UNICODE), $x['id']]);
        }
        m_q('UPDATE nmg_unit SET peer_name = (SELECT name FROM nmb_peer WHERE id = peer_unit), peer_hospital = (SELECT hospital FROM nmb_peer WHERE id = peer_unit) WHERE peer_unit IN (SELECT id FROM nmb_peer WHERE live = 1)');
        $p->commit();
    } catch (Throwable $ex) { $p->rollBack(); throw $ex; }
    return '';
}

/** Birimin sorumlu ve yöneticileri (yalnız etkin hesaplar) */
function nmb_team(array $t): array
{
    $p = nm_tenant_peek($t);
    if (!$p) return [];
    try { return $p->query("SELECT id, name, LOWER(email) AS email, role, title_id FROM users WHERE status = 'active' AND email IS NOT NULL AND email <> '' ORDER BY CASE role WHEN 'editor' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, id")->fetchAll(); } catch (Throwable $e) { return []; }
}

/**
 * İki tarafın karşılaştırması.
 * peers: eşlenmemiş NöbetMatik servisleri · units: eşlenmemiş dupcii birimleri (öneri: exact = hastane ve birim adı aynı, tek ve boşta)
 * roles: eşlenmiş birimlerde sorumluluğu iki tarafta aynı olmayan kişiler · warn: çakışmalar
 */
function nmb_state(): array
{
    nmb_ensure();
    $skip = array_flip(array_column(m_all('SELECT k FROM nmb_skip'), 'k'));
    $map = []; foreach (m_all('SELECT * FROM nmg_unit') as $m) $map[(string)$m['peer_unit']] = $m;
    $used = array_flip(array_column($map, 'tkey'));
    $T = array_values(array_filter(nm_tenants(), fn($t) => !nm_tenant_frozen($t)));
    $P = array_map(fn($p) => ['leads' => json_decode((string)$p['leads'], true) ?: []] + $p, m_all('SELECT * FROM nmb_peer WHERE live = 1 ORDER BY hospital, name'));
    $eq = fn(string $a, string $b): bool => ap_norm($a) !== '' && ap_norm($a) === ap_norm($b);
    $cmp = function (array $p, array $t) use ($eq): int { // 2 aynı, 1 benzer, 0 ilgisiz
        $h = (string)$t['hospital_name']; $n = (string)$t['name'];
        if ($eq($p['hospital'], $h) && $eq($p['name'], $n)) return 2;
        return ap_same($p['hospital'], $h) && ap_same($p['name'], $n) ? 1 : 0;
    };
    $peers = []; $units = []; $roles = []; $warn = [];
    foreach ($P as $p) {
        if (isset($map[(string)$p['id']])) continue;
        $sug = []; $taken = null;
        foreach ($T as $t) if ($c = $cmp($p, $t)) { if (isset($used[$t['tkey']])) { if ($c === 2) $taken = $t; } else $sug[] = ['key' => $t['tkey'], 'name' => $t['name'], 'hospital' => $t['hospital_name'], 'c' => $c]; }
        $twins = count(array_filter($P, fn($q) => $eq($q['hospital'], $p['hospital']) && $eq($q['name'], $p['name'])));
        $ex = array_values(array_filter($sug, fn($s) => $s['c'] === 2));
        $peers[] = ['id' => (string)$p['id'], 'name' => $p['name'], 'hospital' => $p['hospital'], 'leads' => $p['leads'], 'first_at' => $p['first_at'], 'sug' => $sug, 'exact' => count($ex) === 1 && $twins === 1 && !$taken ? $ex[0]['key'] : null,
            'clash' => $twins > 1 ? 'NöbetMatik’te aynı adda ' . $twins . ' servis var.' : ($taken ? 'dupcii’deki “' . $taken['name'] . '” başka bir NöbetMatik servisine bağlı.' : (count($ex) > 1 ? 'dupcii’de aynı adda ' . count($ex) . ' birim var.' : null)), 'skip' => isset($skip['p:' . $p['id']])];
    }
    foreach ($T as $t) {
        $k = (string)$t['tkey'];
        if (isset($used[$k])) continue;
        $team = nmb_team($t); $sug = 0;
        foreach ($P as $p) if ($cmp($p, $t)) $sug++;
        $lead = $team && in_array($team[0]['role'], ['editor', 'admin'], true) ? $team[0] : null;
        $units[] = ['key' => $k, 'name' => $t['name'], 'hospital' => (string)$t['hospital_name'], 'created_at' => $t['created_at'], 'sug' => $sug, 'lead' => $lead ? ['name' => $lead['name'], 'email' => $lead['email']] : null, 'skip' => isset($skip['u:' . $k])];
    }
    $byP = array_column($P, null, 'id'); $byT = array_column($T, null, 'tkey');
    if ($P) foreach ($map as $pid => $m) {
        $p = $byP[$pid] ?? null; $t = $byT[$m['tkey']] ?? null;
        if (!$p || !$t) { $warn[] = ['k' => 'g:' . $pid, 'id' => $pid, 't' => trim($m['peer_hospital'] . ' · ' . $m['peer_name'], ' ·') . ': ' . (!$t ? 'eşlendiği dupcii birimi kapalı ya da silinmiş.' : 'NöbetMatik’te artık yok ya da kapalı.')]; continue; }
        if (!(int)$m['leads']) continue;
        $team = array_column(nmb_team($t), null, 'email'); $pl = array_column($p['leads'], null, 'email'); $n = nmb_uname(['hospital' => (string)$t['hospital_name'], 'name' => (string)$t['name']]);
        foreach ($pl as $em => $l) {
            $u = $team[$em] ?? null;
            if ($u && in_array($u['role'], ['editor', 'admin'], true)) continue;
            $o = $u ? null : nm_dir_find((string)$em);
            if ($o && (string)$o['tkey'] !== (string)$t['tkey']) $warn[] = ['k' => 'e:' . $pid . ':' . $em, 'id' => $pid, 't' => $l['name'] . ' NöbetMatik’te “' . $n . '” sorumlusu, ama dupcii hesabı “' . $o['name'] . '” biriminde. Bir kişi dupcii’de tek birimde olabilir.'];
            elseif ($u) $roles[] = ['side' => 'dupcii', 'peer' => $pid, 'unit' => $n, 'name' => $l['name'], 'email' => $em];
        }
        foreach ($team as $em => $u) if ($u['role'] === 'editor' && !isset($pl[$em])) $roles[] = ['side' => 'nobetmatik', 'peer' => $pid, 'unit' => $n, 'name' => $u['name'], 'email' => (string)$em];
    }
    foreach ($roles as &$x) $x['skip'] = isset($skip['r:' . $x['side'] . ':' . $x['peer'] . ':' . $x['email']]);
    unset($x);
    return ['peers' => $peers, 'units' => $units, 'roles' => $roles, 'warn' => $warn];
}
/** Karar bekleyen kayıtların anahtarları */
function nmb_open_keys(array $s): array
{
    $o = [];
    foreach ($s['peers'] as $p) if (!$p['skip']) $o['p:' . $p['id']] = nmb_uname($p) . ' (NöbetMatik)' . ($p['clash'] ? ': ' . $p['clash'] : ($p['exact'] ? ': dupcii’de aynı adda birim var, bağlanabilir.' : ($p['sug'] ? ': dupcii’de benzer adda birim var.' : ': dupcii’de yok.')));
    foreach ($s['units'] as $u) if (!$u['skip'] && !$u['sug']) $o['u:' . $u['key']] = nmb_uname($u) . ' (dupcii): NöbetMatik’te yok.';
    foreach ($s['roles'] as $r) if (!$r['skip']) $o['r:' . $r['side'] . ':' . $r['peer'] . ':' . $r['email']] = $r['name'] . ' · ' . $r['unit'] . ': ' . ($r['side'] === 'dupcii' ? 'NöbetMatik’te sorumlu, dupcii’de üye.' : 'dupcii’de sorumlu, NöbetMatik’te değil.');
    foreach ($s['warn'] as $w) $o[$w['k']] = $w['t'];
    return $o;
}

function nmb_link(?array $sa, string $pid, string $tkey, int $leads = 1): void
{
    $p = m_one('SELECT * FROM nmb_peer WHERE id = ? AND live = 1', [$pid]) ?? fail('NöbetMatik servisi bulunamadı. Listeyi yenileyin.', 404);
    $t = nm_tenant_by_key($tkey) ?? fail('Birim bulunamadı.', 404);
    if (m_q('INSERT OR IGNORE INTO nmg_unit (peer_unit, tkey, peer_name, peer_hospital, by_name, at, leads) VALUES (?, ?, ?, ?, ?, ?, ?)', [$pid, $tkey, $p['name'], $p['hospital'], $sa['name'] ?? 'Otomatik eşleme', now(), $leads])->rowCount() !== 1) fail('Bu servis zaten bir birime bağlı.', 409);
    sa_audit($sa, 'nmg.cfg', 'NöbetMatik birim eşlemesi', nmb_uname($p) . ' ↔ ' . $t['name']);
}
/** NöbetMatik servisini dupcii'de aç (hastane adı aynıysa var olan hastaneye) + sorumlusunun hesabı */
function nmb_create_here(array $sa, string $pid): array
{
    $p = m_one('SELECT * FROM nmb_peer WHERE id = ? AND live = 1', [$pid]) ?? fail('NöbetMatik servisi bulunamadı. Listeyi yenileyin.', 404);
    if (m_val('SELECT 1 FROM nmg_unit WHERE peer_unit = ?', [$pid])) fail('Bu servis zaten bir birime bağlı.', 409);
    $h = null;
    nm_tenants();
    foreach (m_all('SELECT * FROM hospitals ORDER BY id') as $x) if (ap_norm($x['name']) !== '' && ap_norm($x['name']) === ap_norm($p['hospital'])) { $h = $x; break; }
    if ($h && $h['status'] !== 'active') fail('Hastane dupcii’de dondurulmuş.', 409);
    if ($h && ($d = m_one('SELECT name FROM tenants WHERE hospital_id = ? AND name = ?', [(int)$h['id'], $p['name']]))) fail('Bu hastanede “' . $d['name'] . '” birimi zaten var; bağlamayı deneyin.', 409);
    if (!$h) {
        if (mb_strlen($p['hospital']) < 2) fail('NöbetMatik’te hastane adı boş; önce orada düzeltin.', 409);
        m_q('INSERT INTO hospitals (name, created_at) VALUES (?, ?)', [$p['hospital'], now()]);
        $h = ['id' => (int)merkez()->lastInsertId(), 'name' => $p['hospital']];
        sa_audit($sa, 'hospital.create', $h['name'], 'NöbetMatik’ten');
    }
    $key = nm_new_key();
    m_q('INSERT INTO tenants (tkey, hospital_id, name, dir, status, is_default, created_at, note) VALUES (?, ?, ?, ?, ?, 0, ?, ?)', [$key, (int)$h['id'], $p['name'], 'b', 'active', now(), 'NöbetMatik’ten açıldı']);
    sa_audit($sa, 'tenant.create', $h['name'] . ' › ' . $p['name'], $key . ' · NöbetMatik’ten');
    nmb_link($sa, $pid, $key);
    foreach (json_decode((string)$p['leads'], true) ?: [] as $l) {
        if (nm_dir_find($l['email'])) continue; // başka birimde: uyarılarda görünür
        $src = ap_mail_src();
        $r = sa_make_admin($sa, nm_tenant_by_key($key), $l['name'], $l['email'], $src ? (string)$src['tkey'] : '', true, 'editor');
        return ['key' => $key, 'lead' => $l['name'], 'mailed' => $r['mailed'], 'password' => $r['mailed'] ? null : $r['password']]; // diğer sorumluların hesabı ilk geçişlerinde açılır
    }
    return ['key' => $key, 'lead' => null, 'mailed' => 0, 'password' => null];
}
function nmb_create_there(?array $sa, string $tkey): void
{
    $t = nm_tenant_by_key($tkey) ?? fail('Birim bulunamadı.', 404);
    if (m_val('SELECT 1 FROM nmg_unit WHERE tkey = ?', [$tkey])) fail('Bu birim zaten bir NöbetMatik servisine bağlı.', 409);
    $l = nmb_team($t)[0] ?? null;
    if ($l && !in_array($l['role'], ['editor', 'admin'], true)) $l = null;
    [$r, $e] = nmg_call('birim_ac', ['istek' => 'dupcii-' . $tkey, 'name' => (string)$t['name'], 'hospital' => (string)$t['hospital_name'], 'sorumlu' => $l ? ['name' => $l['name'], 'email' => $l['email']] : null]);
    if (!$r || !is_string($r['id'] ?? null) || !preg_match('/^[A-Za-z0-9_.:-]{1,100}$/', $r['id'])) fail('NöbetMatik’te açılamadı: ' . ($e ?: 'yanıt eksik'), 502);
    $er = nmb_refresh();
    if ($er) fail('NöbetMatik’te açıldı ama liste yenilenemedi: ' . $er, 502);
    nmb_link($sa, $r['id'], $tkey);
}

function nmb_out(array $x = []): array
{
    $s = nmb_state();
    return $x + $s + ['ready' => nmg_on(), 'auto' => m_setting('nmb_auto') !== '', 'at' => ($a = (int)m_setting('nmb_at')) ? date('Y-m-d H:i:s', $a) : null, 'err' => m_setting('nmb_err'), 'open' => count(nmb_open_keys($s)),
        'maps' => m_all('SELECT u.peer_unit AS id, u.peer_name, u.peer_hospital, u.leads, u.by_name, u.at, t.name AS unit, h.name AS hospital FROM nmg_unit u LEFT JOIN tenants t ON t.tkey = u.tkey LEFT JOIN hospitals h ON h.id = t.hospital_id ORDER BY u.at DESC LIMIT 500')];
}
function a_sa_nmb(): void
{
    $sa = need_sa();
    nmb_ensure();
    $do = s('do', 20); $id = s('id', 100); $key = s('key', 16); $x = [];
    if ($do !== '' && $do !== 'skip' && $do !== 'unlink' && $do !== 'leads' && !nmg_on()) fail('Önce NöbetMatik geçişini açın.', 409);
    if ($do === 'refresh') nmb_refresh();
    elseif ($do === 'link') nmb_link($sa, $id, $key); // bir dupcii birimine birden çok NöbetMatik servisi bağlanabilir
    elseif ($do === 'link_all') { $n = 0; foreach (nmb_state()['peers'] as $p) if ($p['exact'] && !$p['skip']) { nmb_link($sa, $p['id'], $p['exact']); $n++; } $x['linked'] = $n; }
    elseif ($do === 'here') $x['made'] = nmb_create_here($sa, $id);
    elseif ($do === 'there') nmb_create_there($sa, $key);
    elseif ($do === 'unlink') { m_q('DELETE FROM nmg_unit WHERE peer_unit = ?', [$id]); sa_audit($sa, 'nmg.cfg', 'NöbetMatik birim eşlemesi', 'kaldırıldı: ' . $id); }
    elseif ($do === 'leads') { m_q('UPDATE nmg_unit SET leads = ? WHERE peer_unit = ?', [b('on') ? 1 : 0, $id]); sa_audit($sa, 'nmg.cfg', 'NöbetMatik sorumlu eşlemesi', $id . (b('on') ? ' · açık' : ' · kapalı')); }
    elseif ($do === 'skip') { $k = s('k', 400); if (!preg_match('/^[pur]:./', $k)) fail('Kayıt bulunamadı.'); if (b('on')) m_q('INSERT OR REPLACE INTO nmb_skip (k, at) VALUES (?, ?)', [$k, now()]); else m_q('DELETE FROM nmb_skip WHERE k = ?', [$k]); }
    elseif ($do === 'auto') { nmb_set('nmb_auto', b('on') ? now() : ''); sa_audit($sa, 'nmg.cfg', 'NöbetMatik otomatik birim açma', b('on') ? 'açık' : 'kapalı'); }
    elseif ($do === 'role') {
        // Yalnız şu an gerçekten görünen fark düzeltilir (istekteki e-posta tek başına yeterli değil)
        $em = mb_strtolower(s('email', 190)); $side = s('side', 12); $f = null;
        foreach (nmb_state()['roles'] as $r) if ($r['peer'] === $id && $r['email'] === $em && $r['side'] === $side) $f = $r;
        if (!$f) fail('Bu fark artık yok. Sayfayı yenileyin.', 409);
        if ($side === 'nobetmatik') {
            [$r, $e] = nmg_call('sorumlu', ['birim' => $id, 'sorumlu' => ['name' => $f['name'], 'email' => $em]]);
            if (!$r) fail('NöbetMatik’te yapılamadı: ' . $e, 502);
            nmb_refresh();
        } else {
            $t = nm_tenant_by_key((string)m_val('SELECT tkey FROM nmg_unit WHERE peer_unit = ?', [$id])) ?? fail('Birim bulunamadı.', 404);
            nm_tenant_use($t); db();
            q("UPDATE users SET role = 'editor' WHERE LOWER(email) = ? AND role = 'member' AND status = 'active'", [$em]);
            audit(['id' => null, 'name' => 'Sistem yöneticisi (' . $sa['name'] . ')'], 'user.update', $f['name'], 'Sorumlu yapıldı (NöbetMatik eşlemesi)');
        }
        sa_audit($sa, 'nmg.cfg', 'Sorumlu eşitlendi', $f['unit'] . ' · ' . $f['name'] . ' · ' . $side);
    } elseif (nmg_on() && (int)m_setting('nmb_at') < time() - 600) nmb_refresh();
    out(nmb_out($x));
}
/** Genel bakıştaki sayı (karşıya sorulmaz) */
function nmb_count(): int
{
    if (!nmg_on() || m_setting('nmb_at') === '') return 0;
    try { return count(nmb_open_keys(nmb_state())); } catch (Throwable $e) { error_log('[dupcii] birim eşleme: ' . $e->getMessage()); return 0; }
}

/** cron.php --ortak: ayrı süreç (hiçbir birimin veritabanı açık değilken): yenile, otomatik işler, haber */
function nmb_cron(bool $force = false): void
{
    if (!nm_multi() || !nmg_on() || (!$force && (int)m_setting('nmb_at') > time() - 600)) return;
    if (nmb_refresh() !== '') return;
    $since = m_setting('nmb_auto');
    if ($since !== '') {
        $sa = ['id' => null, 'name' => 'Otomatik eşleme'];
        $s = nmb_state();
        foreach ($s['peers'] as $p) if ($p['exact'] && !$p['skip'] && $p['first_at'] >= $since) nmb_link($sa, $p['id'], $p['exact']);
        // Yeni açılanlar: çalıştırma başına bir birim (bir süreçte tek birim veritabanı açılır). Benzer ad ya da çakışma varsa karar insana kalır
        foreach ($s['units'] as $u) if (!$u['skip'] && !$u['sug'] && $u['lead'] && (string)$u['created_at'] >= $since) { nmb_create_there($sa, $u['key']); break; }
        foreach ($s['peers'] as $p) if (!$p['skip'] && !$p['sug'] && !$p['clash'] && $p['leads'] && $p['first_at'] >= $since && !array_filter($p['leads'], fn($l) => nm_dir_find($l['email']))) { nmb_create_here($sa, $p['id']); return; }
    }
    $open = nmb_open_keys(nmb_state());
    $seen = json_decode(m_setting('nmb_seen'), true) ?: [];
    $new = array_diff_key($open, array_flip($seen));
    if ($new) {
        $L = array_slice(array_values($new), 0, 15);
        if (count($new) > 15) $L[] = 've ' . (count($new) - 15) . ' kayıt daha';
        ap_mail_sa('NöbetMatik birim eşlemesi: ' . count($new) . ' kayıt kararınızı bekliyor', array_merge($L, ['Sistem › Site ve yedek › NöbetMatik birimleri bölümünden tek tıkla bağlayabilir ya da açabilirsiniz.']));
        if (!empty($GLOBALS['NM_DB_OPEN'])) mail_flush(20);
    }
    if (array_keys($open) !== $seen) nmb_set('nmb_seen', json_encode(array_keys($open), JSON_UNESCAPED_UNICODE));
}

$GLOBALS['NM_JOBS']['nmo'] = function () { return nmo_run(); };
// Nöbetleri değiştirebilen işlemlerden sonra, yanıt gittikten sonra hemen dene
if (PHP_SAPI !== 'cli' && preg_match('/^(gsync\.|rosters\.(shifts|upload|restore|period|month|save|delete|nmx\.release)|canli\.|plan\.|swap\.|extra\.|market\.|listing\.|callout\.|names\.)/', (string)($_GET['action'] ?? ''))) {
    register_shutdown_function(function () {
        try {
            if (empty($GLOBALS['NM_DB_OPEN']) || !nm_multi() || !nmo_ready() || nm_tenant_frozen() || !val('SELECT COUNT(*) FROM nmo_lists')) return;
            nm_after_response();
            nmo_run();
        } catch (Throwable $e) { error_log('[dupcii] NöbetMatik gönderimi: ' . $e->getMessage()); }
    });
}

return ['rosters.nmo.get' => 'a_nmo_get', 'rosters.nmo.set' => 'a_nmo_set', 'rosters.nmo.now' => 'a_nmo_now', 'sa.nmb' => 'a_sa_nmb'];
