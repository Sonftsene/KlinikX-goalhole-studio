<?php
/**
 * Birim sorunları (5.9.4): arıza, eksik malzeme ve diğer sorun bildirimi; ana sayfada durum panosu, takip ve tarihli arşiv.
 *  - Birimdeki herkes bildirir ve görür. Aynı sorunu yaşayan "Ben de" ile bildirime ortak olur (kim ortak, görünür).
 *  - Bildiren kişi, sorumlu (modülde Yönetir yetkisi) ve yönetici: durumu değiştirir, kapatır (çözüldü / temin edildi) ya da siler.
 *  - Durum: open (bildirildi) → wait (arıza: serviste · malzeme: temin bekliyor · sorun: ilgileniliyor) → done (kapandı).
 *    Kapanan bildirim arşive geçer; kim, ne zaman kapattığı yazılır. Her adım geçmiş satırı olarak kalır.
 *  - Yönetenler bildiren kişiyi atayabilir (sözlü iletilen sorun) ve sonradan değiştirebilir.
 *  - Bildirim: yönetici belirler (is_ntf_new: none | staff | all, varsayılan staff = yönetici ve sorumlular; is_ntf_close: kapanınca bildirene ve
 *    ortak olanlara, varsayılan açık). Kişi de Hesabım › Bildirimler › "Birim sorunları" kategorisinden telefon / ekran bildirimini kapatabilir.
 *  - Fotoğraf: bildirime en çok 3 görsel (kamera ya da galeri; tarayıcıda küçültülür). Birimin veri klasöründe (data/…/sorun, dışarıdan erişilemez)
 *    saklanır, yalnız giriş yapmış birim kişilerine issue.photo ile gösterilir; bildirim silinince ya da görsel çıkarılınca dosya da silinir.
 * Şema: issues (+ photos JSON), issue_joins, issue_log (SQLite ve MySQL).
 */
declare(strict_types=1);

const IS_KINDS = ['ariza' => 'Arıza', 'malzeme' => 'Eksik malzeme', 'sorun' => 'Sorun'];
const IS_PHOTO_MAX = 3;
const IS_PHOTO_BYTES = 3000000;

function is_ensure(): void
{
    static $done = false;
    if ($done) return;
    $done = true;
    if (setting('is_schema', '') === '2') return;
    $my = DB_DRIVER === 'mysql';
    $pk = $my ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $end = $my ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : '';
    db()->exec("CREATE TABLE IF NOT EXISTS issues (id $pk, kind VARCHAR(10) NOT NULL, status VARCHAR(8) NOT NULL DEFAULT 'open', title VARCHAR(140) NOT NULL,
        place VARCHAR(60) NOT NULL DEFAULT '', note TEXT NULL, by_id INT NULL, by_name VARCHAR(120) NOT NULL DEFAULT '', created_at VARCHAR(19) NOT NULL,
        updated_at VARCHAR(19) NOT NULL, closed_at VARCHAR(19) NULL, closed_by INT NULL, closed_name VARCHAR(120) NULL, close_note VARCHAR(300) NULL, photos TEXT NULL)$end");
    try { db()->exec('ALTER TABLE issues ADD COLUMN photos TEXT NULL'); } catch (Throwable $e) { /* var */ }
    db()->exec("CREATE TABLE IF NOT EXISTS issue_joins (issue_id INT NOT NULL, user_id INT NOT NULL, name VARCHAR(120) NOT NULL DEFAULT '', at VARCHAR(19) NOT NULL, PRIMARY KEY (issue_id, user_id))$end");
    db()->exec("CREATE TABLE IF NOT EXISTS issue_log (id $pk, issue_id INT NOT NULL, at VARCHAR(19) NOT NULL, by_name VARCHAR(120) NOT NULL DEFAULT '', what VARCHAR(300) NOT NULL)$end");
    try { db()->exec('CREATE INDEX issues_st ON issues (status, updated_at)'); } catch (Throwable $e) { /* var */ }
    try { db()->exec('CREATE INDEX issue_log_i ON issue_log (issue_id)'); } catch (Throwable $e) { /* var */ }
    set_setting('is_schema', '2');
}

/* ---------------- Fotoğraflar ---------------- */

function is_photo_dir(): string
{
    $d = nm_data_dir() . '/sorun';
    if (!is_dir($d)) @mkdir($d, 0700, true);
    if (!is_file($d . '/.htaccess')) @file_put_contents($d . '/.htaccess', "Require all denied\n");
    return $d;
}
function is_photos_of(array $r): array
{
    $a = json_decode((string)($r['photos'] ?? ''), true);
    return array_values(array_filter(is_array($a) ? $a : [], fn($f) => is_string($f) && preg_match('/^[a-f0-9]{32}\.(jpg|png|webp)$/', $f)));
}
function is_photo_del(array $files): void
{
    foreach ($files as $f) if (preg_match('/^[a-f0-9]{32}\.(jpg|png|webp)$/', (string)$f) && is_file(is_photo_dir() . '/' . $f)) @unlink(is_photo_dir() . '/' . $f);
}
/** İstekteki görseller: keep (var olan dosya adları) + photos (yeni veri adresleri) → dosya adları; çıkarılanları siler */
function is_photos_take(array $old): array
{
    global $IN;
    $keep = array_values(array_intersect($old, array_map('strval', (array)($IN['keep'] ?? []))));
    $new = array_slice(array_values(array_filter((array)($IN['photos'] ?? []), 'is_string')), 0, IS_PHOTO_MAX);
    if (count($keep) + count($new) > IS_PHOTO_MAX) fail('En çok ' . IS_PHOTO_MAX . ' fotoğraf eklenebilir.');
    $out = $keep;
    foreach ($new as $data) {
        if (!preg_match('#^data:image/[a-z+.-]+;base64,(.+)$#s', $data, $m)) fail('Fotoğraf okunamadı.');
        $bin = base64_decode($m[1], true);
        if ($bin === false || $bin === '') fail('Fotoğraf okunamadı.');
        if (strlen($bin) > IS_PHOTO_BYTES) fail('Fotoğraf çok büyük (en fazla 3 MB).');
        $ext = strncmp($bin, "\xFF\xD8\xFF", 3) === 0 ? 'jpg' : (strncmp($bin, "\x89PNG", 4) === 0 ? 'png' : (substr($bin, 0, 4) === 'RIFF' && substr($bin, 8, 4) === 'WEBP' ? 'webp' : ''));
        if ($ext === '') fail('Fotoğraf JPG, PNG ya da WEBP olmalı.');
        $f = bin2hex(random_bytes(16)) . '.' . $ext;
        if (file_put_contents(is_photo_dir() . '/' . $f, $bin, LOCK_EX) === false) fail('Fotoğraf kaydedilemedi.', 500);
        $out[] = $f;
    }
    is_photo_del(array_diff($old, $keep));
    return $out;
}
/** GET: görsel (yalnız giriş yapmış, modülü görebilen birim kişisi; dosya o birimin bir bildirimine ait olmalı) */
function a_issue_photo_get(): void
{
    nm_session();
    $me = current_user();
    $f = (string)($_GET['f'] ?? '');
    if (!$me || !preg_match('/^[a-f0-9]{32}\.(jpg|png|webp)$/', $f, $m) || (function_exists('user_perm') && user_perm($me, 'sorun') === 'off')) { http_response_code(404); exit; }
    is_ensure();
    if (!val('SELECT id FROM issues WHERE photos LIKE ?', ['%"' . $f . '"%'])) { http_response_code(404); exit; }
    $path = is_photo_dir() . '/' . $f;
    if (!is_file($path)) { http_response_code(404); exit; }
    session_write_close();
    header('Content-Type: ' . ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'][$m[1]]);
    header('Content-Length: ' . filesize($path));
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, max-age=31536000, immutable');
    header("Content-Security-Policy: sandbox; default-src 'none'");
    readfile($path);
}
$GLOBALS['NM_GET']['issue.photo'] = 'a_issue_photo_get';

/** Durum adı türe göre */
function is_status_label(string $kind, string $st): string
{
    if ($st === 'done') return $kind === 'malzeme' ? 'Temin edildi' : 'Çözüldü';
    if ($st === 'wait') return ['ariza' => 'Serviste', 'malzeme' => 'Temin bekliyor', 'sorun' => 'İlgileniliyor'][$kind] ?? 'Bekliyor';
    return ['ariza' => 'Arızada', 'malzeme' => 'Eksik', 'sorun' => 'Bildirildi'][$kind] ?? 'Bildirildi';
}

/** Yönetici, sorumlu (modülde Yönetir) ya da birimdeki sistem yöneticisi */
function is_manager(array $me): bool
{
    return !empty($me['sa_virtual']) || ($me['role'] ?? '') === 'admin' || is_publisher($me);
}

/** Yönetenler bildireni atayabilir (ör. sözlü iletilen sorun): seçilen kişi birimde etkin olmalı */
function is_pick_reporter(array $me): ?array
{
    $bid = i('by_id');
    if (!$bid || (int)$bid === (int)$me['id']) return null;
    if (!is_manager($me)) fail('Bildiren kişiyi yalnız sorumlu ya da yönetici atar.', 403);
    return one("SELECT id, name FROM users WHERE id = ? AND status = 'active'", [(int)$bid]) ?? fail('Seçilen kişi birimde bulunamadı.', 404);
}

/** Bildirim ayarı (yönetici) */
function is_ntf(): array
{
    $n = (string)setting('is_ntf_new', 'staff');
    // home: ana sayfa panosunda kaç bildirim (yer ve notuyla) görünür; 0 = yalnız sayaçlar (5.9.9, varsayılan 3)
    return ['new' => in_array($n, ['none', 'staff', 'all'], true) ? $n : 'staff', 'close' => setting('is_ntf_close', '1') !== '0', 'home' => max(0, min(10, (int)setting('is_home_n', '3')))];
}

function is_can_edit(array $me, array $r): bool
{
    if ((int)($r['by_id'] ?? 0) === (int)$me['id'] && (int)$me['id'] > 0) return true;
    return is_manager($me);
}

function is_log(int $id, array $me, string $what): void
{
    q('INSERT INTO issue_log (issue_id, at, by_name, what) VALUES (?, ?, ?, ?)', [$id, now(), (string)$me['name'], mb_substr($what, 0, 300)]);
}

function is_out(array $r, array $me, array $joins, ?array $log = null): array
{
    $mine = false;
    $names = [];
    foreach ($joins as $j) { $names[] = $j['name']; if ((int)$j['user_id'] === (int)$me['id']) $mine = true; }
    $o = [
        'id' => (int)$r['id'], 'kind' => $r['kind'], 'status' => $r['status'], 'label' => is_status_label($r['kind'], $r['status']),
        'title' => $r['title'], 'place' => $r['place'], 'note' => $r['note'] ?? '',
        'by_name' => $r['by_name'], 'mine' => (int)($r['by_id'] ?? 0) === (int)$me['id'] && (int)$me['id'] > 0,
        'created_at' => $r['created_at'], 'updated_at' => $r['updated_at'],
        'closed_at' => $r['closed_at'], 'closed_name' => $r['closed_name'], 'close_note' => $r['close_note'] ?? '',
        'joins' => count($joins), 'join_names' => $names, 'joined' => $mine, 'can' => is_can_edit($me, $r),
        'photos' => array_map(fn($f) => ['f' => $f, 'url' => 'api.php?action=issue.photo&f=' . $f], is_photos_of($r)),
    ];
    if ($log !== null) $o['log'] = array_map(fn($l) => ['at' => $l['at'], 'by' => $l['by_name'], 'what' => $l['what']], $log);
    return $o;
}

/** Satırların ortaklarını tek sorguda getirir */
function is_joins_for(array $ids): array
{
    $by = [];
    if (!$ids) return $by;
    $ph = implode(',', array_fill(0, count($ids), '?'));
    foreach (all("SELECT issue_id, user_id, name FROM issue_joins WHERE issue_id IN ($ph) ORDER BY at", array_values($ids)) as $j) $by[(int)$j['issue_id']][] = $j;
    return $by;
}

function is_counts(): array
{
    $c = ['ariza' => 0, 'malzeme' => 0, 'temin' => 0, 'sorun' => 0, 'open' => 0, 'done_month' => 0];
    foreach (all("SELECT kind, status, COUNT(*) n FROM issues WHERE status <> 'done' GROUP BY kind, status") as $r) {
        $n = (int)$r['n'];
        $c['open'] += $n;
        if ($r['kind'] === 'malzeme') $c[$r['status'] === 'wait' ? 'temin' : 'malzeme'] += $n;
        elseif (isset($c[$r['kind']])) $c[$r['kind']] += $n;
    }
    $c['done_month'] = (int)val("SELECT COUNT(*) FROM issues WHERE status = 'done' AND closed_at >= ?", [date('Y-m-01 00:00:00')]);
    return $c;
}

/** Ana sayfa panosu: sayılar + en acil tek kayıt (önce arıza, sonra en çok ortak olan, sonra en eski) */
function a_issue_summary(): void
{
    $me = need_user();
    is_ensure();
    $tops = [];
    $hn = is_ntf()['home'];
    $rows = all("SELECT * FROM issues WHERE status <> 'done' ORDER BY updated_at DESC LIMIT 200");
    if ($rows) {
        $jb = is_joins_for(array_map(fn($r) => (int)$r['id'], $rows));
        usort($rows, function ($a, $b) use ($jb) {
            $ka = $a['kind'] === 'ariza' ? 0 : 1; $kb = $b['kind'] === 'ariza' ? 0 : 1;
            if ($ka !== $kb) return $ka <=> $kb;
            $ja = count($jb[(int)$a['id']] ?? []); $jbn = count($jb[(int)$b['id']] ?? []);
            if ($ja !== $jbn) return $jbn <=> $ja;
            return strcmp((string)$a['created_at'], (string)$b['created_at']);
        });
        foreach (array_slice($rows, 0, $hn) as $r) $tops[] = is_out($r, $me, $jb[(int)$r['id']] ?? []);
    }
    out(['counts' => is_counts(), 'tops' => $tops, 'top' => $tops[0] ?? null, 'home_n' => $hn, 'cfg' => is_manager($me) && ($me['role'] === 'admin' || !empty($me['sa_virtual']))]);
}

/** Takip listesi: açık olanlar (hepsi) ya da arşiv (ay + arama) */
function a_issue_list(): void
{
    $me = need_user();
    is_ensure();
    $view = s('view', 10) === 'done' ? 'done' : 'open';
    if ($view === 'open') {
        $rows = all("SELECT * FROM issues WHERE status <> 'done' ORDER BY created_at DESC LIMIT 500");
        $months = [];
    } else {
        $m = preg_match('/^\d{4}-\d{2}$/', s('month', 7)) ? s('month', 7) : date('Y-m');
        $from = $m . '-01 00:00:00';
        $to = date('Y-m-01 00:00:00', strtotime($from . ' +1 month'));
        $qs = trim(s('q', 80));
        $sql = "SELECT * FROM issues WHERE status = 'done' AND closed_at >= ? AND closed_at < ?";
        $par = [$from, $to];
        if ($qs !== '') { $sql .= ' AND (title LIKE ? OR place LIKE ? OR by_name LIKE ? OR closed_name LIKE ?)'; $l = '%' . str_replace(['%', '_'], '', $qs) . '%'; array_push($par, $l, $l, $l, $l); }
        $rows = all($sql . ' ORDER BY closed_at DESC LIMIT 1000', $par);
        // Arşivde kayıt olan aylar (seçici için)
        $months = array_values(array_unique(array_map(fn($r) => substr((string)$r['closed_at'], 0, 7), all("SELECT closed_at FROM issues WHERE status = 'done' AND closed_at IS NOT NULL ORDER BY closed_at DESC LIMIT 5000"))));
        if (!in_array(date('Y-m'), $months, true)) array_unshift($months, date('Y-m'));
    }
    $jb = is_joins_for(array_map(fn($r) => (int)$r['id'], $rows));
    // Sık kullanılan yerler (hızlı seçim için)
    $places = array_map(fn($r) => $r['place'], all("SELECT place, COUNT(*) n FROM issues WHERE place <> '' GROUP BY place ORDER BY n DESC LIMIT 8"));
    out([
        'items' => array_map(fn($r) => is_out($r, $me, $jb[(int)$r['id']] ?? []), $rows),
        'counts' => is_counts(), 'months' => $months, 'places' => $places,
        'manage' => is_manager($me),
        'ntf' => (($me['role'] ?? '') === 'admin' || !empty($me['sa_virtual'])) ? is_ntf() : null,
    ]);
}

function a_issue_get(): void
{
    $me = need_user();
    is_ensure();
    $r = one('SELECT * FROM issues WHERE id = ?', [(int)i('id')]) ?? fail('Bildirim bulunamadı ya da silinmiş.', 404);
    $log = all('SELECT * FROM issue_log WHERE issue_id = ? ORDER BY id', [(int)$r['id']]);
    out(['item' => is_out($r, $me, is_joins_for([(int)$r['id']])[(int)$r['id']] ?? [], $log)]);
}

/** Yazarken benzer açık bildirim (aynı sorun iki kez açılmasın) */
function a_issue_similar(): void
{
    $me = need_user();
    is_ensure();
    $t = mb_strtolower(trim(s('title', 140)));
    $words = array_values(array_filter(preg_split('/[^\p{L}\p{N}]+/u', $t) ?: [], fn($w) => mb_strlen($w) >= 3));
    if (!$words) out(['items' => []]);
    $rows = all("SELECT * FROM issues WHERE status <> 'done' ORDER BY created_at DESC LIMIT 300");
    $hit = [];
    foreach ($rows as $r) {
        $hay = mb_strtolower($r['title'] . ' ' . $r['place']);
        $score = 0;
        foreach ($words as $w) if (mb_strpos($hay, $w) !== false) $score++;
        if ($score > 0) $hit[] = [$score, $r];
    }
    usort($hit, fn($a, $b) => $b[0] <=> $a[0]);
    $hit = array_slice($hit, 0, 3);
    $jb = is_joins_for(array_map(fn($h) => (int)$h[1]['id'], $hit));
    out(['items' => array_map(fn($h) => is_out($h[1], $me, $jb[(int)$h[1]['id']] ?? []), $hit)]);
}

function a_issue_add(): void
{
    $me = need_user();
    is_ensure();
    $rep = is_pick_reporter($me);
    if (!empty($me['sa_virtual']) && !$rep) fail('Sistem yöneticisi birimde ancak bildiren kişiyi seçerek bildirim açar.', 403);
    $kind = s('kind', 10);
    if (!isset(IS_KINDS[$kind])) fail('Bildirim türünü seçin.');
    $title = trim(preg_replace('/\s+/u', ' ', s('title', 140)));
    if (mb_strlen($title) < 3) fail('Ne olduğunu kısaca yazın.');
    $place = trim(preg_replace('/\s+/u', ' ', s('place', 60)));
    $note = trim(s('note', 1000));
    // Bildirirken durum: açık (varsayılan), bekliyor (Serviste / Temin bekliyor / İlgileniliyor) ya da kapandı (doğrudan arşive) — 5.9.8
    $st = s('status', 8) ?: 'open';
    if (!in_array($st, ['open', 'wait', 'done'], true)) fail('Geçersiz durum.');
    // Sık bildirimde yığılma olmasın: kişi başına dakikada en çok 5
    if ((int)val('SELECT COUNT(*) FROM issues WHERE by_id = ? AND created_at >= ?', [(int)$me['id'], date('Y-m-d H:i:s', time() - 60)]) >= 5) fail('Çok hızlı bildirim. Biraz sonra tekrar deneyin.', 429);
    $t = now();
    q('INSERT INTO issues (kind, status, title, place, note, by_id, by_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$kind, $st, $title, $place, $note !== '' ? $note : null, $rep ? (int)$rep['id'] : (int)$me['id'], $rep ? (string)$rep['name'] : (string)$me['name'], $t, $t]);
    $id = (int)db()->lastInsertId();
    if ($st === 'done') q('UPDATE issues SET closed_at = ?, closed_by = ?, closed_name = ? WHERE id = ?', [$t, (int)$me['id'] ?: null, (string)$me['name'], $id]);
    try { $ph = is_photos_take([]); } catch (Throwable $e) { q('DELETE FROM issues WHERE id = ?', [$id]); throw $e; }
    if ($ph) q('UPDATE issues SET photos = ? WHERE id = ?', [json_encode($ph), $id]);
    is_log($id, $me, ($rep ? IS_KINDS[$kind] . ' kaydetti · bildiren: ' . $rep['name'] : IS_KINDS[$kind] . ' bildirdi') . ($st !== 'open' ? ' · ' . is_status_label($kind, $st) : ''));
    audit($me, 'issue.add', $title, IS_KINDS[$kind] . ($place !== '' ? ' · ' . $place : ''));
    // Yöneticinin seçtiği kişilere (bildiren hariç): kimseye / yönetici ve sorumlulara / herkese
    $nt = $st === 'done' ? 'none' : is_ntf()['new']; // kapanmış olarak (arşive) kaydedilen için kimseye haber gitmez
    $to = $nt === 'none' ? [] : all('SELECT * FROM users WHERE ' . ($nt === 'staff' ? "role IN ('admin', 'editor') AND " : '') . "status = 'active' AND id <> ?", [(int)$me['id']]);
    if ($st !== 'done' && $rep && (int)$rep['id'] !== (int)$me['id']) { $ru = one('SELECT * FROM users WHERE id = ?', [(int)$rep['id']]); if ($ru) $to[] = $ru; } // atanan bildiren adına açıldığını bilsin
    if ($to && function_exists('notify_users')) notify_users($to, 'issue', IS_KINDS[$kind] . ' bildirildi', $title . ($place !== '' ? ' · ' . $place : '') . ' — ' . $me['name'], '#/sorun/' . $id);
    out(['id' => $id, 'counts' => is_counts()]);
}

/** Ben de yaşadım (aç / kapat) */
function a_issue_join(): void
{
    $me = need_user();
    is_ensure();
    if (!empty($me['sa_virtual'])) fail('Sistem yöneticisi bildirime ortak olamaz.', 403);
    $r = one('SELECT * FROM issues WHERE id = ?', [(int)i('id')]) ?? fail('Bildirim bulunamadı ya da silinmiş.', 404);
    if ($r['status'] === 'done') fail('Bu bildirim kapandı. Sorun sürüyorsa yeni bildirim açın.', 409);
    if ((int)$r['by_id'] === (int)$me['id']) fail('Bu bildirimi siz açtınız.', 409);
    $has = one('SELECT user_id FROM issue_joins WHERE issue_id = ? AND user_id = ?', [(int)$r['id'], (int)$me['id']]);
    if ($has) {
        q('DELETE FROM issue_joins WHERE issue_id = ? AND user_id = ?', [(int)$r['id'], (int)$me['id']]);
    } else {
        try { q('INSERT INTO issue_joins (issue_id, user_id, name, at) VALUES (?, ?, ?, ?)', [(int)$r['id'], (int)$me['id'], (string)$me['name'], now()]); } catch (Throwable $e) { /* aynı anda iki dokunuş */ }
        is_log((int)$r['id'], $me, 'Ben de yaşadım');
    }
    $j = is_joins_for([(int)$r['id']])[(int)$r['id']] ?? [];
    out(['item' => is_out($r, $me, $j)]);
}

/** Durum: open | wait | done (kapat) — ya da yeniden aç */
function a_issue_status(): void
{
    $me = need_user();
    is_ensure();
    $r = one('SELECT * FROM issues WHERE id = ?', [(int)i('id')]) ?? fail('Bildirim bulunamadı ya da silinmiş.', 404);
    if (!is_can_edit($me, $r)) fail('Durumu yalnız bildiren kişi, sorumlu ya da yönetici değiştirir.', 403);
    $st = s('status', 8);
    if (!in_array($st, ['open', 'wait', 'done'], true)) fail('Geçersiz durum.');
    if ($st === $r['status']) out(['item' => is_out($r, $me, is_joins_for([(int)$r['id']])[(int)$r['id']] ?? [])]);
    $note = trim(s('note', 300));
    $t = now();
    if ($st === 'done') {
        q('UPDATE issues SET status = ?, updated_at = ?, closed_at = ?, closed_by = ?, closed_name = ?, close_note = ? WHERE id = ?',
            ['done', $t, $t, (int)$me['id'] ?: null, (string)$me['name'], $note !== '' ? $note : null, (int)$r['id']]);
    } else {
        q('UPDATE issues SET status = ?, updated_at = ?, closed_at = NULL, closed_by = NULL, closed_name = NULL, close_note = NULL WHERE id = ?', [$st, $t, (int)$r['id']]);
    }
    $label = is_status_label($r['kind'], $st);
    is_log((int)$r['id'], $me, ($r['status'] === 'done' ? 'Yeniden açtı: ' : '') . $label . ($note !== '' ? ' — ' . $note : ''));
    audit($me, 'issue.status', (string)$r['title'], $label);
    if ($st === 'done' && is_ntf()['close'] && function_exists('notify_users')) {
        $ids = array_map(fn($j) => (int)$j['user_id'], all('SELECT user_id FROM issue_joins WHERE issue_id = ?', [(int)$r['id']]));
        if ((int)$r['by_id']) $ids[] = (int)$r['by_id'];
        $ids = array_values(array_diff(array_unique($ids), [(int)$me['id']]));
        if ($ids) {
            $ph = implode(',', array_fill(0, count($ids), '?'));
            $to = all("SELECT * FROM users WHERE status = 'active' AND id IN ($ph)", $ids);
            if ($to) notify_users($to, 'issue', $label . ': ' . $r['title'], 'Kapatan: ' . $me['name'] . ($note !== '' ? ' — ' . $note : ''), '#/sorun/' . (int)$r['id']);
        }
    }
    $r = one('SELECT * FROM issues WHERE id = ?', [(int)$r['id']]);
    out(['item' => is_out($r, $me, is_joins_for([(int)$r['id']])[(int)$r['id']] ?? []), 'counts' => is_counts()]);
}

/** Başlık / yer / not düzeltme */
function a_issue_edit(): void
{
    $me = need_user();
    is_ensure();
    $r = one('SELECT * FROM issues WHERE id = ?', [(int)i('id')]) ?? fail('Bildirim bulunamadı ya da silinmiş.', 404);
    if (!is_can_edit($me, $r)) fail('Yalnız bildiren kişi, sorumlu ya da yönetici düzenler.', 403);
    $title = trim(preg_replace('/\s+/u', ' ', s('title', 140)));
    if (mb_strlen($title) < 3) fail('Ne olduğunu kısaca yazın.');
    $kind = isset(IS_KINDS[s('kind', 10)]) ? s('kind', 10) : $r['kind'];
    $note = trim(s('note', 1000));
    $rep = is_pick_reporter($me);
    if ($rep && (int)$rep['id'] === (int)$r['by_id']) $rep = null;
    q('UPDATE issues SET title = ?, kind = ?, place = ?, note = ?, updated_at = ? WHERE id = ?', [$title, $kind, trim(s('place', 60)), $note !== '' ? $note : null, now(), (int)$r['id']]);
    if ($rep) q('UPDATE issues SET by_id = ?, by_name = ? WHERE id = ?', [(int)$rep['id'], (string)$rep['name'], (int)$r['id']]);
    $old = is_photos_of($r);
    $ph = is_photos_take($old);
    if ($ph !== $old) q('UPDATE issues SET photos = ? WHERE id = ?', [$ph ? json_encode($ph) : null, (int)$r['id']]);
    is_log((int)$r['id'], $me, 'Düzenledi' . ($rep ? ' · bildiren: ' . $rep['name'] : ''));
    $r = one('SELECT * FROM issues WHERE id = ?', [(int)$r['id']]);
    out(['item' => is_out($r, $me, is_joins_for([(int)$r['id']])[(int)$r['id']] ?? [])]);
}

function a_issue_delete(): void
{
    $me = need_user();
    is_ensure();
    $r = one('SELECT * FROM issues WHERE id = ?', [(int)i('id')]) ?? fail('Bildirim bulunamadı ya da silinmiş.', 404);
    if (!is_can_edit($me, $r)) fail('Yalnız bildiren kişi, sorumlu ya da yönetici siler.', 403);
    q('DELETE FROM issue_joins WHERE issue_id = ?', [(int)$r['id']]);
    q('DELETE FROM issue_log WHERE issue_id = ?', [(int)$r['id']]);
    q('DELETE FROM issues WHERE id = ?', [(int)$r['id']]);
    is_photo_del(is_photos_of($r));
    audit($me, 'issue.delete', (string)$r['title'], IS_KINDS[$r['kind']] ?? '');
    out(['counts' => is_counts()]);
}

/** Yönetici: bildirimler kime gitsin */
function a_issue_cfg(): void
{
    $me = need_admin();
    $n = s('new', 6);
    if (!in_array($n, ['none', 'staff', 'all'], true)) fail('Geçersiz seçim.');
    set_setting('is_ntf_new', $n);
    set_setting('is_ntf_close', b('close') ? '1' : '0');
    if (array_key_exists('home', $GLOBALS['IN'] ?? [])) set_setting('is_home_n', (string)max(0, min(10, (int)i('home'))));
    audit($me, 'settings', 'Birim sorunları bildirimleri', ['none' => 'Yeni bildirim: kimseye', 'staff' => 'Yeni bildirim: yönetici ve sorumlulara', 'all' => 'Yeni bildirim: herkese'][$n] . ' · ana sayfada ' . is_ntf()['home'] . ' bildirim' . (b('close') ? ' · kapanış: bildiren ve ortaklar' : ' · kapanış: kimseye'));
    out(['ntf' => is_ntf()]);
}

// Açılış verisi: menüdeki açık bildirim sayısı (S.issues_open)
$GLOBALS['NM_BOOT'][] = function (array $me): array {
    if (!function_exists('nm_mod_on') || !nm_mod_on('sorun') || (function_exists('user_perm') && user_perm($me, 'sorun') === 'off')) return [];
    is_ensure();
    return ['issues_open' => (int)val("SELECT COUNT(*) FROM issues WHERE status <> 'done'")];
};

return [
    'issue.summary' => 'a_issue_summary',
    'issue.list' => 'a_issue_list',
    'issue.get' => 'a_issue_get',
    'issue.similar' => 'a_issue_similar',
    'issue.add' => 'a_issue_add',
    'issue.join' => 'a_issue_join',
    'issue.status' => 'a_issue_status',
    'issue.edit' => 'a_issue_edit',
    'issue.delete' => 'a_issue_delete',
    'issue.cfg' => 'a_issue_cfg',
];
