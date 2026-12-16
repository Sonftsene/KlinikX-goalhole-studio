<?php
/**
 * Birim sorunları (5.9.4 → 5.9.12): arıza, eksik malzeme ve diğer sorun bildirimi; ana sayfada durum panosu, takip ve tarihli arşiv.
 *  - Kategoriler tek düz liste (5.9.12): sistem yöneticisi tüm birimler için (merkez m_settings is_cats), birim yöneticisi kendi birimi için
 *    (settings is_cats_u: kendi kategorileri, genel olanları gizleme, ad/ikon/renk değiştirme, sıra) düzenler. Kategori silinse de
 *    eski bildirimler adıyla görünür (kayıt "kaldırıldı" olarak saklanır). Her kategorinin tipi (arıza / malzeme / genel) durum adlarını belirler.
 *  - Durum: open (bildirildi) · wait (serviste / temin bekliyor / ilgileniliyor) · part (parça bekleniyor / sipariş verildi) ·
 *    fail (giderilemedi) — açık; done (çözüldü / temin edildi) · cancel (iptal) — arşiv. Her adım geçmiş satırı olarak kalır.
 *  - Birimdeki herkes bildirir ve görür; aynı sorunu gören "Doğrula" ile katılır. Herkes bildirene tek dokunuşla geri bildirim verir
 *    ("Düzelmiş" / "Hâlâ var"). Durumu, düzenlemeyi ve silmeyi bildiren kişi, sorumlu (modülde Yönetir) ve yönetici yapar.
 *  - Geçmiş satırlarını birim yöneticisi tek tek ya da topluca siler. Kullanıcı silinse de bildirimleri silinmez (adı bildirimde yazılı kalır).
 *  - Bildirim: yönetici belirler (is_ntf_new: none | staff | all; is_ntf_close: durum değişince bildirene ve doğrulayanlara). Acil bildirim
 *    en az yönetici ve sorumlulara gider.
 *  - Fotoğraf (en çok 3) ve video (en çok 2): birimin veri klasöründe (data/…/sorun, dışarıdan erişilemez) saklanır.
 * Şema: issues (+ photos, videos JSON, urgent), issue_joins, issue_log (+ by_id) (SQLite ve MySQL).
 */
declare(strict_types=1);

const IS_KINDS = ['ariza' => 'Arıza', 'malzeme' => 'Eksik malzeme', 'sorun' => 'Sorun'];
const IS_TYPES = ['ariza', 'malzeme', 'sorun'];
const IS_STS = ['open', 'wait', 'part', 'fail', 'done', 'cancel'];
const IS_CLOSED = ['done', 'cancel'];
const IS_LBL = [
    'ariza' => ['open' => 'Arızada', 'wait' => 'Serviste', 'part' => 'Parça bekleniyor', 'fail' => 'Giderilemedi', 'done' => 'Çözüldü', 'cancel' => 'İptal edildi'],
    'malzeme' => ['open' => 'Eksik', 'wait' => 'Temin bekliyor', 'part' => 'Sipariş verildi', 'fail' => 'Temin edilemedi', 'done' => 'Temin edildi', 'cancel' => 'İptal edildi'],
    'sorun' => ['open' => 'Bildirildi', 'wait' => 'İlgileniliyor', 'part' => 'Dışarıdan bekleniyor', 'fail' => 'Çözülemedi', 'done' => 'Çözüldü', 'cancel' => 'İptal edildi'],
];
const IS_CAT_ICONS = ['alert', 'clipboard', 'building', 'printer', 'chat', 'heart', 'pill', 'stethoscope', 'wifiOff', 'phone', 'lock', 'key', 'clock', 'users', 'bell', 'camera', 'star', 'layers', 'table', 'checkCircle'];
const IS_CAT_COLORS = ['red', 'orange', 'amber', 'green', 'teal', 'blue', 'purple', 'pink', 'gray'];
const IS_CAT_MAX = 24;
// Varsayılan kategoriler (sistem yöneticisi değiştirmediyse); ariza / malzeme / sorun eski bildirimlerin anahtarlarıdır
const IS_CATS_DEF = [
    ['k' => 'ariza', 'n' => 'Cihaz arızası', 'h' => 'Monitör, pompa, yatak, tıbbi cihaz', 't' => 'ariza', 'ic' => 'alert', 'c' => 'red'],
    ['k' => 'malzeme', 'n' => 'Eksik malzeme', 'h' => 'Serum seti, eldiven, ilaç, sarf', 't' => 'malzeme', 'ic' => 'clipboard', 'c' => 'orange'],
    ['k' => 'teknik', 'n' => 'Bina ve tesisat', 'h' => 'Elektrik, su, klima, kapı, aydınlatma', 't' => 'ariza', 'ic' => 'building', 'c' => 'blue'],
    ['k' => 'bilgi', 'n' => 'Bilgisayar ve yazıcı', 'h' => 'Bilgisayar, yazıcı, internet, telefon', 't' => 'ariza', 'ic' => 'printer', 'c' => 'teal'],
    ['k' => 'temiz', 'n' => 'Temizlik', 'h' => 'Temizlik, hijyen, çöp, çamaşır', 't' => 'sorun', 'ic' => 'checkCircle', 'c' => 'pink'],
    ['k' => 'sorun', 'n' => 'Diğer', 'h' => 'Başka bir sorun', 't' => 'sorun', 'ic' => 'chat', 'c' => 'purple'],
];
const IS_PHOTO_MAX = 3;
const IS_PHOTO_BYTES = 3000000;
// Video (5.9.10): galeriden, kalitesi bozulmadan parça parça yüklenir (upload.init/chunk/finish), bildirime bağlanınca sorun klasörüne taşınır
const IS_VIDEO_MAX = 2;
const IS_VIDEO_RE = '/^[a-f0-9]{32}\.(mp4|mov|m4v|webm|3gp)$/';
const IS_VIDEO_MB_OPTS = [0, 50, 100, 200, 300, 500];

function is_ensure(): void
{
    static $done = false;
    if ($done) return;
    $done = true;
    if (setting('is_schema', '') === '4') return;
    $my = DB_DRIVER === 'mysql';
    $pk = $my ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $end = $my ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : '';
    db()->exec("CREATE TABLE IF NOT EXISTS issues (id $pk, kind VARCHAR(10) NOT NULL, status VARCHAR(8) NOT NULL DEFAULT 'open', title VARCHAR(140) NOT NULL,
        place VARCHAR(60) NOT NULL DEFAULT '', note TEXT NULL, by_id INT NULL, by_name VARCHAR(120) NOT NULL DEFAULT '', created_at VARCHAR(19) NOT NULL,
        updated_at VARCHAR(19) NOT NULL, closed_at VARCHAR(19) NULL, closed_by INT NULL, closed_name VARCHAR(120) NULL, close_note VARCHAR(300) NULL, photos TEXT NULL, videos TEXT NULL,
        urgent INT NOT NULL DEFAULT 0)$end");
    // Eski kurulumlarda yalnız sütun eklenir; var olan bildirimlere dokunulmaz
    try { db()->exec('ALTER TABLE issues ADD COLUMN photos TEXT NULL'); } catch (Throwable $e) { /* var */ }
    try { db()->exec('ALTER TABLE issues ADD COLUMN videos TEXT NULL'); } catch (Throwable $e) { /* var */ }
    try { db()->exec('ALTER TABLE issues ADD COLUMN urgent INT NOT NULL DEFAULT 0'); } catch (Throwable $e) { /* var */ }
    db()->exec("CREATE TABLE IF NOT EXISTS issue_joins (issue_id INT NOT NULL, user_id INT NOT NULL, name VARCHAR(120) NOT NULL DEFAULT '', at VARCHAR(19) NOT NULL, PRIMARY KEY (issue_id, user_id))$end");
    db()->exec("CREATE TABLE IF NOT EXISTS issue_log (id $pk, issue_id INT NOT NULL, at VARCHAR(19) NOT NULL, by_name VARCHAR(120) NOT NULL DEFAULT '', what VARCHAR(300) NOT NULL, by_id INT NULL)$end");
    try { db()->exec('ALTER TABLE issue_log ADD COLUMN by_id INT NULL'); } catch (Throwable $e) { /* var */ }
    try { db()->exec('CREATE INDEX issues_st ON issues (status, updated_at)'); } catch (Throwable $e) { /* var */ }
    try { db()->exec('CREATE INDEX issue_log_i ON issue_log (issue_id)'); } catch (Throwable $e) { /* var */ }
    set_setting('is_schema', '4');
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
        $GLOBALS['IS_NEWF'][] = $f;
        $out[] = $f;
    }
    foreach (array_diff($old, $keep) as $f) $GLOBALS['IS_DELF'][] = $f;
    return $out;
}
/* Dosya işlemleri bir bütün (5.9.10): fail() işlemi hemen bitirdiği için yeni dosyalar kayıt tamamlanmadan silinir,
   çıkarılan eski dosyalar yalnız kayıt başarılı olunca silinir; böylece yarım kayıt ya da kayıtta olup diskte olmayan dosya kalmaz. */
function is_files_begin(): void
{
    $GLOBALS['IS_NEWF'] = []; $GLOBALS['IS_DELF'] = [];
    register_shutdown_function(function () {
        foreach ($GLOBALS['IS_NEWF'] ?? [] as $f) if (preg_match('/^[a-f0-9]{32}\.[a-z0-9]{3,4}$/', (string)$f)) @unlink(is_photo_dir() . '/' . $f);
    });
}
function is_files_commit(): void
{
    $GLOBALS['IS_NEWF'] = [];
    foreach ($GLOBALS['IS_DELF'] ?? [] as $f) { is_photo_del([$f]); is_video_del([$f]); }
    $GLOBALS['IS_DELF'] = [];
}
/* ---------------- Videolar (5.9.10) ---------------- */

/** Video boyut sınırı (MB): sistem yöneticisi belirler (merkez m_settings is_video_mb; 0 = video kapalı, en çok 500). Tek birimli kurulumda 200. */
function is_video_mb(): int
{
    static $v = null;
    if ($v !== null) return $v;
    $d = 200;
    if (function_exists('nm_multi') && nm_multi()) { try { $d = (int)m_setting('is_video_mb', '200'); } catch (Throwable $e) { $d = 200; } }
    return $v = max(0, min(500, $d));
}
function is_videos_of(array $r): array
{
    $a = json_decode((string)($r['videos'] ?? ''), true);
    return array_values(array_filter(is_array($a) ? $a : [], fn($v) => is_array($v) && is_string($v['f'] ?? null) && preg_match(IS_VIDEO_RE, $v['f'])));
}
function is_video_del(array $files): void
{
    foreach ($files as $f) if (preg_match(IS_VIDEO_RE, (string)$f) && is_file(is_photo_dir() . '/' . $f)) @unlink(is_photo_dir() . '/' . $f);
}
/** İstekteki videolar: keep_v (var olan dosya adları) + videos (kişinin az önce yüklediği ek kimlikleri) → [{f, s}]; çıkarılanları siler */
function is_videos_take(array $old): array
{
    global $IN;
    $me = current_user();
    $keepF = array_map('strval', (array)($IN['keep_v'] ?? []));
    $keep = array_values(array_filter($old, fn($v) => in_array($v['f'], $keepF, true)));
    $ids = array_slice(array_values(array_unique(array_filter(array_map('intval', (array)($IN['videos'] ?? []))))), 0, IS_VIDEO_MAX + 1);
    $mb = is_video_mb();
    if ($ids && $mb === 0) fail('Video ekleme sistem yöneticisince kapatıldı.');
    if (count($keep) + count($ids) > IS_VIDEO_MAX) fail('En çok ' . IS_VIDEO_MAX . ' video eklenebilir.');
    $out = $keep;
    foreach ($ids as $aid) {
        $a = one('SELECT * FROM attachments WHERE id = ? AND post_id IS NULL AND roster_id IS NULL', [$aid]);
        if (!$a || !$me || (int)$a['user_id'] !== (int)$me['id']) fail('Video bulunamadı; yeniden ekleyin.', 409);
        $src = nm_upload_dir() . '/' . $a['stored_name'];
        if (!is_file($src)) fail('Video bulunamadı; yeniden ekleyin.', 409);
        $size = (int)filesize($src);
        if ($size > $mb * 1048576) fail('Video çok büyük (en fazla ' . $mb . ' MB).');
        $h = (string)file_get_contents($src, false, null, 0, 16);
        $isMp4 = substr($h, 4, 4) === 'ftyp';
        $isWebm = strncmp($h, "\x1A\x45\xDF\xA3", 4) === 0;
        if (!$isMp4 && !$isWebm) fail('Video MP4, MOV ya da WEBM olmalı.');
        $ext = strtolower(pathinfo((string)$a['orig_name'], PATHINFO_EXTENSION));
        $e = $isWebm ? 'webm' : (in_array($ext, ['mov', 'm4v', '3gp'], true) ? $ext : 'mp4');
        $f = bin2hex(random_bytes(16)) . '.' . $e;
        $dst = is_photo_dir() . '/' . $f;
        if (!@rename($src, $dst)) { if (!@copy($src, $dst)) fail('Video kaydedilemedi.', 500); @unlink($src); }
        q('DELETE FROM attachments WHERE id = ?', [$aid]);
        $GLOBALS['IS_NEWF'][] = $f;
        $out[] = ['f' => $f, 's' => $size];
    }
    foreach (array_diff(array_column($old, 'f'), array_column($keep, 'f')) as $f) $GLOBALS['IS_DELF'][] = $f;
    return $out;
}
/** GET: video (parça istekleriyle; iPhone videoyu yalnız böyle oynatır). Yetki fotoğraftaki gibi. */
function a_issue_video_get(): void
{
    nm_session();
    $me = current_user();
    $f = (string)($_GET['f'] ?? '');
    if (!$me || !preg_match(IS_VIDEO_RE, $f, $m) || (function_exists('user_perm') && user_perm($me, 'sorun') === 'off')) { http_response_code(404); exit; }
    is_ensure();
    if (!val('SELECT id FROM issues WHERE videos LIKE ?', ['%"' . $f . '"%'])) { http_response_code(404); exit; }
    $path = is_photo_dir() . '/' . $f;
    if (!is_file($path)) { http_response_code(404); exit; }
    session_write_close();
    $size = (int)filesize($path);
    header('Content-Type: ' . ($m[1] === 'webm' ? 'video/webm' : ($m[1] === '3gp' ? 'video/3gpp' : 'video/mp4')));
    header('Accept-Ranges: bytes');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, max-age=31536000, immutable');
    header("Content-Security-Policy: default-src 'none'; media-src 'self'; sandbox");
    $start = 0; $end = $size - 1;
    if (preg_match('/^bytes=(\d*)-(\d*)$/', (string)($_SERVER['HTTP_RANGE'] ?? ''), $rm) && $size > 0) {
        if ($rm[1] === '' && $rm[2] !== '') { $start = max(0, $size - (int)$rm[2]); }
        else { $start = (int)$rm[1]; if ($rm[2] !== '') $end = min((int)$rm[2], $size - 1); }
        if ($start > $end || $start >= $size) { http_response_code(416); header('Content-Range: bytes */' . $size); exit; }
        http_response_code(206);
        header('Content-Range: bytes ' . $start . '-' . $end . '/' . $size);
    }
    $len = $end - $start + 1;
    header('Content-Length: ' . $len);
    if ($start === 0 && $len === $size) { readfile($path); exit; }
    $fh = fopen($path, 'rb');
    fseek($fh, $start);
    while ($len > 0 && !feof($fh)) { $chunk = fread($fh, (int)min(262144, $len)); if ($chunk === false) break; echo $chunk; $len -= strlen($chunk); flush(); }
    fclose($fh);
    exit;
}
$GLOBALS['NM_GET']['issue.video'] = 'a_issue_video_get';

/** Sistem yöneticisi: video boyut sınırı (tüm birimler) */
function a_sa_issue_video(): void
{
    $sa = need_sa();
    if (array_key_exists('mb', $GLOBALS['IN'] ?? [])) {
        $mb = (int)i('mb');
        if (!in_array($mb, IS_VIDEO_MB_OPTS, true)) fail('Geçersiz seçim.');
        m_q('INSERT OR REPLACE INTO m_settings (k, v) VALUES (?, ?)', ['is_video_mb', (string)$mb]);
        sa_audit($sa, 'issue.video', 'Birim sorunları videosu', $mb ? 'en fazla ' . $mb . ' MB' : 'kapalı');
    }
    out(['mb' => max(0, min(500, (int)m_setting('is_video_mb', '200'))), 'opts' => IS_VIDEO_MB_OPTS, 'server_mb' => MAX_UPLOAD_MB]);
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

/* ---------------- Kategoriler (5.9.12) ---------------- */

/** Kategori kaydını temizler; geçersizse null */
function is_cat_clean($c): ?array
{
    if (!is_array($c)) return null;
    $k = (string)($c['k'] ?? '');
    if (!preg_match('/^[a-z][a-z0-9]{1,9}$/', $k)) return null;
    $n = trim(preg_replace('/\s+/u', ' ', (string)($c['n'] ?? '')));
    if (mb_strlen($n) < 2) return null;
    return [
        'k' => $k, 'n' => mb_substr($n, 0, 40), 'h' => mb_substr(trim(preg_replace('/\s+/u', ' ', (string)($c['h'] ?? ''))), 0, 80),
        't' => in_array($c['t'] ?? '', IS_TYPES, true) ? $c['t'] : 'sorun',
        'ic' => in_array($c['ic'] ?? '', IS_CAT_ICONS, true) ? $c['ic'] : 'alert',
        'c' => in_array($c['c'] ?? '', IS_CAT_COLORS, true) ? $c['c'] : 'gray',
        'off' => !empty($c['off']),
    ];
}
function is_cats_def(): array { return array_map(fn($c) => $c + ['off' => false], IS_CATS_DEF); }

/** Genel kategoriler: çok birimli kurulumda sistem yöneticisinin listesi, yoksa varsayılanlar */
function is_cats_global(bool $fresh = false): array
{
    static $g = null;
    if ($g !== null && !$fresh) return $g;
    $raw = null;
    if (function_exists('nm_multi') && nm_multi()) { try { $raw = json_decode((string)m_setting('is_cats', ''), true); } catch (Throwable $e) { $raw = null; } }
    $list = is_array($raw) && $raw ? array_values(array_filter(array_map('is_cat_clean', $raw))) : [];
    return $g = $list ?: is_cats_def();
}
/** Birimin kategori ayarı: kendi kategorileri (add), gizlenen genel kategoriler (hide), genelin birimdeki adı/ikonu/rengi (ov), sıra (ord) */
function is_cats_unit(): array
{
    $u = json_decode((string)setting('is_cats_u', ''), true);
    $u = is_array($u) ? $u : [];
    $ov = [];
    foreach ((array)($u['ov'] ?? []) as $k => $o) if (is_string($k) && is_array($o)) $ov[$k] = $o;
    return [
        'add' => array_values(array_filter(array_map('is_cat_clean', (array)($u['add'] ?? [])))),
        'hide' => array_values(array_filter((array)($u['hide'] ?? []), 'is_string')),
        'ov' => $ov,
        'ord' => array_values(array_filter((array)($u['ord'] ?? []), 'is_string')),
    ];
}
function is_cats_unit_save(array $u): void { set_setting('is_cats_u', json_encode($u, JSON_UNESCAPED_UNICODE)); }

/** Birimde geçerli tüm kategoriler (kaldırılanlar dahil; eski bildirimler adıyla görünsün): g = genel, hid = birimde gizli */
function is_cats(): array
{
    static $memo = null;
    if ($memo !== null) return $memo;
    $u = is_cats_unit();
    $out = [];
    foreach (is_cats_global() as $c) {
        $o = $u['ov'][$c['k']] ?? null;
        if ($o && ($oc = is_cat_clean(['k' => $c['k'], 'n' => $o['n'] ?? $c['n'], 'h' => $o['h'] ?? $c['h'], 't' => $c['t'], 'ic' => $o['ic'] ?? $c['ic'], 'c' => $o['c'] ?? $c['c']]))) {
            foreach (['n', 'h', 'ic', 'c'] as $f) $c[$f] = $oc[$f];
        }
        $out[] = $c + ['g' => true, 'hid' => in_array($c['k'], $u['hide'], true)];
    }
    foreach ($u['add'] as $c) $out[] = $c + ['g' => false, 'hid' => false];
    if ($u['ord']) {
        $pos = array_flip($u['ord']);
        $i = 0; foreach ($out as &$c) $c['_i'] = $i++; unset($c);
        usort($out, fn($a, $b) => [$pos[$a['k']] ?? 999, $a['_i']] <=> [$pos[$b['k']] ?? 999, $b['_i']]);
        foreach ($out as &$c) unset($c['_i']); unset($c);
    }
    return $memo = $out;
}
/** Bildirimde seçilebilen (kaldırılmamış, gizlenmemiş) kategoriler */
function is_cats_active(): array { return array_values(array_filter(is_cats(), fn($c) => !$c['off'] && !$c['hid'])); }
/** Anahtardan kategori; bilinmiyorsa (çok eski kayıt) türüne göre yedek */
function is_cat(string $k): array
{
    foreach (is_cats() as $c) if ($c['k'] === $k) return $c;
    $t = in_array($k, IS_TYPES, true) ? $k : 'sorun';
    return ['k' => $k, 'n' => IS_KINDS[$k] ?? 'Diğer', 'h' => '', 't' => $t, 'ic' => $t === 'malzeme' ? 'clipboard' : 'alert', 'c' => 'gray', 'off' => true, 'g' => false, 'hid' => false];
}
function is_cat_out(array $c): array { return ['k' => $c['k'], 'n' => $c['n'], 'h' => $c['h'], 't' => $c['t'], 'ic' => $c['ic'], 'c' => $c['c']]; }

/** Durum adı kategorinin tipine göre */
function is_status_label(string $kind, string $st): string
{
    $t = is_cat($kind)['t'];
    return IS_LBL[$t][$st] ?? IS_LBL['sorun'][$st] ?? 'Bildirildi';
}

/** Yönetici, sorumlu (modülde Yönetir) ya da birimdeki sistem yöneticisi */
function is_manager(array $me): bool
{
    return !empty($me['sa_virtual']) || ($me['role'] ?? '') === 'admin' || is_publisher($me);
}
/** Birim yöneticisi (ya da birimdeki sistem yöneticisi): geçmişi siler, kategorileri ve ayarları düzenler */
function is_admin_of(array $me): bool { return !empty($me['sa_virtual']) || ($me['role'] ?? '') === 'admin'; }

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
    q('INSERT INTO issue_log (issue_id, at, by_name, what, by_id) VALUES (?, ?, ?, ?, ?)', [$id, now(), (string)$me['name'], mb_substr($what, 0, 300), (int)($me['id'] ?? 0) ?: null]);
}

function is_out(array $r, array $me, array $joins, ?array $log = null): array
{
    $mine = false;
    $names = [];
    foreach ($joins as $j) { $names[] = $j['name']; if ((int)$j['user_id'] === (int)$me['id']) $mine = true; }
    $cat = is_cat((string)$r['kind']);
    $own = (int)($r['by_id'] ?? 0) === (int)$me['id'] && (int)$me['id'] > 0;
    $o = [
        'id' => (int)$r['id'], 'kind' => $r['kind'], 'cat' => is_cat_out($cat), 'status' => $r['status'], 'label' => is_status_label((string)$r['kind'], (string)$r['status']),
        'closed' => in_array($r['status'], IS_CLOSED, true), 'urgent' => (int)($r['urgent'] ?? 0) === 1,
        'title' => $r['title'], 'place' => $r['place'], 'note' => $r['note'] ?? '',
        'by_name' => $r['by_name'], 'mine' => $own,
        'created_at' => $r['created_at'], 'updated_at' => $r['updated_at'],
        'closed_at' => $r['closed_at'], 'closed_name' => $r['closed_name'], 'close_note' => $r['close_note'] ?? '',
        'joins' => count($joins), 'join_names' => $names, 'joined' => $mine, 'can' => is_can_edit($me, $r),
        // Geri bildirim: bildiren dışındaki herkes (sistem yöneticisi değil)
        'fb' => !$own && empty($me['sa_virtual']) && (int)($r['by_id'] ?? 0) > 0,
        'photos' => array_map(fn($f) => ['f' => $f, 'url' => 'api.php?action=issue.photo&f=' . $f], is_photos_of($r)),
        'videos' => array_map(fn($v) => ['f' => $v['f'], 'size' => (int)($v['s'] ?? 0), 'url' => 'api.php?action=issue.video&f=' . $v['f']], is_videos_of($r)),
    ];
    if ($log !== null) {
        $o['log'] = array_map(fn($l) => ['id' => (int)$l['id'], 'at' => $l['at'], 'by' => $l['by_name'], 'what' => $l['what']], $log);
        $o['log_del'] = is_admin_of($me);
    }
    return $o;
}

/** Satırların doğrulayanlarını tek sorguda getirir */
function is_joins_for(array $ids): array
{
    $by = [];
    if (!$ids) return $by;
    $ph = implode(',', array_fill(0, count($ids), '?'));
    foreach (all("SELECT issue_id, user_id, name FROM issue_joins WHERE issue_id IN ($ph) ORDER BY at", array_values($ids)) as $j) $by[(int)$j['issue_id']][] = $j;
    return $by;
}

const IS_OPEN_SQL = "status NOT IN ('done', 'cancel')";
const IS_CLOSED_SQL = "status IN ('done', 'cancel')";

function is_counts(): array
{
    $c = ['open' => 0, 'st' => ['open' => 0, 'wait' => 0, 'part' => 0, 'fail' => 0], 'cats' => [], 'urgent' => 0, 'done_month' => 0];
    foreach (all('SELECT kind, status, urgent, COUNT(*) n FROM issues WHERE ' . IS_OPEN_SQL . ' GROUP BY kind, status, urgent') as $r) {
        $n = (int)$r['n'];
        $c['open'] += $n;
        $st = isset($c['st'][$r['status']]) ? $r['status'] : 'open';
        $c['st'][$st] += $n;
        $c['cats'][$r['kind']] = ($c['cats'][$r['kind']] ?? 0) + $n;
        if ((int)$r['urgent'] === 1) $c['urgent'] += $n;
    }
    $c['cats'] = (object)$c['cats'];
    $c['done_month'] = (int)val('SELECT COUNT(*) FROM issues WHERE ' . IS_CLOSED_SQL . ' AND closed_at >= ?', [date('Y-m-01 00:00:00')]);
    return $c;
}

/** Acil olanlar önce, sonra giderilemeyenler, arıza tipi, en çok doğrulanan, en eski */
function is_sort_urgent(array &$rows, array $jb): void
{
    usort($rows, function ($a, $b) use ($jb) {
        $ua = (int)($a['urgent'] ?? 0); $ub = (int)($b['urgent'] ?? 0);
        if ($ua !== $ub) return $ub <=> $ua;
        $fa = $a['status'] === 'fail' ? 0 : 1; $fb = $b['status'] === 'fail' ? 0 : 1;
        if ($fa !== $fb) return $fa <=> $fb;
        $ka = is_cat((string)$a['kind'])['t'] === 'ariza' ? 0 : 1; $kb = is_cat((string)$b['kind'])['t'] === 'ariza' ? 0 : 1;
        if ($ka !== $kb) return $ka <=> $kb;
        $ja = count($jb[(int)$a['id']] ?? []); $jbn = count($jb[(int)$b['id']] ?? []);
        if ($ja !== $jbn) return $jbn <=> $ja;
        return strcmp((string)$a['created_at'], (string)$b['created_at']);
    });
}

/** Ana sayfa panosu: sayılar + en acil kayıtlar */
function a_issue_summary(): void
{
    $me = need_user();
    is_ensure();
    $tops = [];
    $hn = is_ntf()['home'];
    $rows = all('SELECT * FROM issues WHERE ' . IS_OPEN_SQL . ' ORDER BY updated_at DESC LIMIT 200');
    if ($rows) {
        $jb = is_joins_for(array_map(fn($r) => (int)$r['id'], $rows));
        is_sort_urgent($rows, $jb);
        foreach (array_slice($rows, 0, $hn) as $r) $tops[] = is_out($r, $me, $jb[(int)$r['id']] ?? []);
    }
    out(['counts' => is_counts(), 'tops' => $tops, 'top' => $tops[0] ?? null, 'home_n' => $hn, 'video_mb' => is_video_mb(),
        'cats' => array_map(fn($c) => is_cat_out($c) + ['on' => !$c['off'] && !$c['hid']], is_cats()), 'cfg' => is_admin_of($me)]);
}

/** Takip listesi: açık olanlar (hepsi) ya da arşiv (ay ya da tüm aylar + kategori + durum + arama) */
function a_issue_list(): void
{
    $me = need_user();
    is_ensure();
    $view = s('view', 10) === 'done' ? 'done' : 'open';
    if ($view === 'open') {
        $rows = all('SELECT * FROM issues WHERE ' . IS_OPEN_SQL . ' ORDER BY created_at DESC LIMIT 500');
        $jb0 = is_joins_for(array_map(fn($r) => (int)$r['id'], $rows));
        $months = [];
    } else {
        $sql = 'SELECT * FROM issues WHERE ' . IS_CLOSED_SQL;
        $par = [];
        $m = s('month', 7);
        if ($m !== 'all') {
            $m = preg_match('/^\d{4}-\d{2}$/', $m) ? $m : date('Y-m');
            $from = $m . '-01 00:00:00';
            $sql .= ' AND closed_at >= ? AND closed_at < ?';
            array_push($par, $from, date('Y-m-01 00:00:00', strtotime($from . ' +1 month')));
        }
        $cat = s('cat', 10);
        if ($cat !== '' && preg_match('/^[a-z][a-z0-9]{1,9}$/', $cat)) { $sql .= ' AND kind = ?'; $par[] = $cat; }
        $st = s('st', 8);
        if (in_array($st, IS_CLOSED, true)) { $sql .= ' AND status = ?'; $par[] = $st; }
        $qs = trim(s('q', 80));
        if ($qs !== '') { $sql .= ' AND (title LIKE ? OR place LIKE ? OR by_name LIKE ? OR closed_name LIKE ? OR note LIKE ?)'; $l = '%' . str_replace(['%', '_'], '', $qs) . '%'; array_push($par, $l, $l, $l, $l, $l); }
        $rows = all($sql . ' ORDER BY closed_at DESC LIMIT 1000', $par);
        // Arşivde kayıt olan aylar (seçici için)
        $months = array_values(array_unique(array_map(fn($r) => substr((string)$r['closed_at'], 0, 7), all('SELECT closed_at FROM issues WHERE ' . IS_CLOSED_SQL . ' AND closed_at IS NOT NULL ORDER BY closed_at DESC LIMIT 5000'))));
        if (!in_array(date('Y-m'), $months, true)) array_unshift($months, date('Y-m'));
    }
    $jb = $jb0 ?? is_joins_for(array_map(fn($r) => (int)$r['id'], $rows));
    // Sık kullanılan yerler (hızlı seçim için)
    $places = array_map(fn($r) => $r['place'], all("SELECT place, COUNT(*) n FROM issues WHERE place <> '' GROUP BY place ORDER BY n DESC LIMIT 8"));
    out([
        'items' => array_map(fn($r) => is_out($r, $me, $jb[(int)$r['id']] ?? []), $rows),
        'counts' => is_counts(), 'months' => $months, 'places' => $places, 'video_mb' => is_video_mb(),
        'cats' => array_map(fn($c) => is_cat_out($c) + ['on' => !$c['off'] && !$c['hid']], is_cats()),
        'manage' => is_manager($me), 'admin' => is_admin_of($me),
        'ntf' => is_admin_of($me) ? is_ntf() : null,
    ]);
}

function is_row(int $id): array
{
    return one('SELECT * FROM issues WHERE id = ?', [$id]) ?? fail('Bildirim bulunamadı ya da silinmiş.', 404);
}
function is_item(array $me, int $id, bool $withLog = false): array
{
    $r = is_row($id);
    $log = $withLog ? all('SELECT * FROM issue_log WHERE issue_id = ? ORDER BY id', [$id]) : null;
    return is_out($r, $me, is_joins_for([$id])[$id] ?? [], $log);
}

function a_issue_get(): void
{
    $me = need_user();
    is_ensure();
    out(['item' => is_item($me, (int)i('id'), true), 'cats' => array_map(fn($c) => is_cat_out($c) + ['on' => !$c['off'] && !$c['hid']], is_cats()),
        'manage' => is_manager($me), 'admin' => is_admin_of($me), 'video_mb' => is_video_mb()]);
}

/** Yazarken benzer açık bildirim (aynı sorun iki kez açılmasın) */
function a_issue_similar(): void
{
    $me = need_user();
    is_ensure();
    $t = mb_strtolower(trim(s('title', 140)));
    $words = array_values(array_filter(preg_split('/[^\p{L}\p{N}]+/u', $t) ?: [], fn($w) => mb_strlen($w) >= 3));
    if (!$words) out(['items' => []]);
    $rows = all('SELECT * FROM issues WHERE ' . IS_OPEN_SQL . ' ORDER BY created_at DESC LIMIT 300');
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

/** Kategori seçimi: bildirirken yalnız etkin kategoriler; düzenlemede kaydın mevcut kategorisi de kabul edilir */
function is_pick_kind(?string $cur = null): string
{
    $k = s('kind', 10);
    if ($cur !== null && $k === $cur) return $k;
    foreach (is_cats_active() as $c) if ($c['k'] === $k) return $k;
    if ($cur !== null && $k === '') return $cur;
    fail('Kategori seçin.');
}

function is_notify(array $to, string $title, string $body, int $id): void
{
    if ($to && function_exists('notify_users')) notify_users($to, 'issue', $title, $body, '#/sorun/' . $id);
}
/** Etkin kullanıcılar (kimlikle) */
function is_users(array $ids): array
{
    $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));
    if (!$ids) return [];
    $ph = implode(',', array_fill(0, count($ids), '?'));
    return all("SELECT * FROM users WHERE status = 'active' AND id IN ($ph)", $ids);
}

function a_issue_add(): void
{
    $me = need_user();
    is_ensure();
    $rep = is_pick_reporter($me);
    if (!empty($me['sa_virtual']) && !$rep) fail('Sistem yöneticisi birimde ancak bildiren kişiyi seçerek bildirim açar.', 403);
    $kind = is_pick_kind();
    $cat = is_cat($kind);
    $title = trim(preg_replace('/\s+/u', ' ', s('title', 140)));
    if (mb_strlen($title) < 3) fail('Ne olduğunu kısaca yazın.');
    $place = trim(preg_replace('/\s+/u', ' ', s('place', 60)));
    $note = trim(s('note', 1000));
    $urgent = b('urgent') ? 1 : 0;
    // Bildirirken durum: açık (varsayılan) ya da "zaten giderildi" (doğrudan arşive); eski istemcinin wait'i de kabul edilir
    $st = s('status', 8) ?: 'open';
    if (!in_array($st, ['open', 'wait', 'done'], true)) fail('Geçersiz durum.');
    if ($st === 'done') $urgent = 0;
    // Sık bildirimde yığılma olmasın: kişi başına dakikada en çok 5
    if ((int)val('SELECT COUNT(*) FROM issues WHERE by_id = ? AND created_at >= ?', [(int)$me['id'], date('Y-m-d H:i:s', time() - 60)]) >= 5) fail('Çok hızlı bildirim. Biraz sonra tekrar deneyin.', 429);
    // Fotoğraf ve videolar kayıttan ÖNCE alınır: biri reddedilirse bildirim hiç kaydedilmez (5.9.10)
    is_files_begin();
    $ph = is_photos_take([]);
    $vd = is_videos_take([]);
    $t = now();
    q('INSERT INTO issues (kind, status, title, place, note, by_id, by_name, created_at, updated_at, urgent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$kind, $st, $title, $place, $note !== '' ? $note : null, $rep ? (int)$rep['id'] : (int)$me['id'], $rep ? (string)$rep['name'] : (string)$me['name'], $t, $t, $urgent]);
    $id = (int)db()->lastInsertId();
    if ($st === 'done') q('UPDATE issues SET closed_at = ?, closed_by = ?, closed_name = ? WHERE id = ?', [$t, (int)$me['id'] ?: null, (string)$me['name'], $id]);
    if ($ph) q('UPDATE issues SET photos = ? WHERE id = ?', [json_encode($ph), $id]);
    if ($vd) q('UPDATE issues SET videos = ? WHERE id = ?', [json_encode($vd), $id]);
    is_files_commit();
    is_log($id, $me, ($rep ? $cat['n'] . ' kaydetti · bildiren: ' . $rep['name'] : $cat['n'] . ' bildirdi') . ($urgent ? ' · ACİL' : '') . ($st !== 'open' ? ' · ' . is_status_label($kind, $st) : ''));
    audit($me, 'issue.add', $title, $cat['n'] . ($place !== '' ? ' · ' . $place : '') . ($urgent ? ' · acil' : ''));
    // Yöneticinin seçtiği kişilere (bildiren hariç): kimseye / yönetici ve sorumlulara / herkese; acil olan en az yönetici ve sorumlulara
    $nt = $st === 'done' ? 'none' : is_ntf()['new']; // kapanmış olarak (arşive) kaydedilen için kimseye haber gitmez
    if ($urgent && $nt === 'none') $nt = 'staff';
    $to = $nt === 'none' ? [] : all('SELECT * FROM users WHERE ' . ($nt === 'staff' ? "role IN ('admin', 'editor') AND " : '') . "status = 'active' AND id <> ?", [(int)$me['id']]);
    if ($st !== 'done' && $rep && (int)$rep['id'] !== (int)$me['id']) { $ru = one('SELECT * FROM users WHERE id = ?', [(int)$rep['id']]); if ($ru) $to[] = $ru; } // atanan bildiren adına açıldığını bilsin
    is_notify($to, ($urgent ? 'ACİL · ' : '') . $cat['n'] . ' bildirildi', $title . ($place !== '' ? ' · ' . $place : '') . ' — ' . $me['name'], $id);
    out(['id' => $id, 'counts' => is_counts()]);
}

/** Doğrula: aynı sorunu ben de gördüm (aç / kapat) */
function a_issue_join(): void
{
    $me = need_user();
    is_ensure();
    if (!empty($me['sa_virtual'])) fail('Sistem yöneticisi bildirimi doğrulayamaz.', 403);
    $r = is_row((int)i('id'));
    if (in_array($r['status'], IS_CLOSED, true)) fail('Bu bildirim kapandı. Sorun sürüyorsa “Hâlâ var” deyin ya da yeni bildirim açın.', 409);
    if ((int)$r['by_id'] === (int)$me['id']) fail('Bu bildirimi siz açtınız.', 409);
    $has = one('SELECT user_id FROM issue_joins WHERE issue_id = ? AND user_id = ?', [(int)$r['id'], (int)$me['id']]);
    if ($has) {
        q('DELETE FROM issue_joins WHERE issue_id = ? AND user_id = ?', [(int)$r['id'], (int)$me['id']]);
    } else {
        try { q('INSERT INTO issue_joins (issue_id, user_id, name, at) VALUES (?, ?, ?, ?)', [(int)$r['id'], (int)$me['id'], (string)$me['name'], now()]); } catch (Throwable $e) { /* aynı anda iki dokunuş */ }
        is_log((int)$r['id'], $me, 'Doğruladı (aynı sorunu gördü)');
    }
    out(['item' => is_item($me, (int)$r['id'])]);
}

/** Durumu uygular (durum düğmeleri ve düzenleme ortak yolu); kaydın yeni hâlini döndürür */
function is_apply_status(array $me, array $r, string $st, string $note): array
{
    if (!in_array($st, IS_STS, true)) fail('Geçersiz durum.');
    if ($st === $r['status'] && $note === '') return $r;
    $t = now();
    $was = in_array($r['status'], IS_CLOSED, true);
    $closed = in_array($st, IS_CLOSED, true);
    if ($closed) {
        q('UPDATE issues SET status = ?, updated_at = ?, closed_at = ?, closed_by = ?, closed_name = ?, close_note = ?, urgent = 0 WHERE id = ?',
            [$st, $t, $was && $r['closed_at'] ? $r['closed_at'] : $t, (int)$me['id'] ?: null, (string)$me['name'], $note !== '' ? $note : null, (int)$r['id']]);
    } else {
        q('UPDATE issues SET status = ?, updated_at = ?, closed_at = NULL, closed_by = NULL, closed_name = NULL, close_note = ? WHERE id = ?', [$st, $t, $note !== '' ? $note : null, (int)$r['id']]);
    }
    $label = is_status_label((string)$r['kind'], $st);
    is_log((int)$r['id'], $me, ($was && !$closed ? 'Yeniden açtı: ' : '') . $label . ($note !== '' ? ' — ' . $note : ''));
    audit($me, 'issue.status', (string)$r['title'], $label);
    // Durum değişince bildirene ve doğrulayanlara (yönetici kapatmadıysa)
    if ($st !== $r['status'] && is_ntf()['close']) {
        $ids = array_map(fn($j) => (int)$j['user_id'], all('SELECT user_id FROM issue_joins WHERE issue_id = ?', [(int)$r['id']]));
        if ((int)$r['by_id']) $ids[] = (int)$r['by_id'];
        $ids = array_values(array_diff($ids, [(int)$me['id']]));
        is_notify(is_users($ids), $label . ': ' . $r['title'], ($closed ? 'Kapatan: ' : 'Güncelleyen: ') . $me['name'] . ($note !== '' ? ' — ' . $note : ''), (int)$r['id']);
    }
    return is_row((int)$r['id']);
}

/** Durum: open | wait | part | fail | done | cancel */
function a_issue_status(): void
{
    $me = need_user();
    is_ensure();
    $r = is_row((int)i('id'));
    if (!is_can_edit($me, $r)) fail('Durumu yalnız bildiren kişi, sorumlu ya da yönetici değiştirir.', 403);
    $r = is_apply_status($me, $r, s('status', 8), trim(s('note', 300)));
    out(['item' => is_out($r, $me, is_joins_for([(int)$r['id']])[(int)$r['id']] ?? []), 'counts' => is_counts()]);
}

/** Düzenleme: kategori, başlık, yer, not, acil, durum, fotoğraf, video, bildiren */
function a_issue_edit(): void
{
    $me = need_user();
    is_ensure();
    $r = is_row((int)i('id'));
    if (!is_can_edit($me, $r)) fail('Yalnız bildiren kişi, sorumlu ya da yönetici düzenler.', 403);
    $title = trim(preg_replace('/\s+/u', ' ', s('title', 140)));
    if (mb_strlen($title) < 3) fail('Ne olduğunu kısaca yazın.');
    $kind = is_pick_kind((string)$r['kind']);
    $note = trim(s('note', 1000));
    $rep = is_pick_reporter($me);
    if ($rep && (int)$rep['id'] === (int)$r['by_id']) $rep = null;
    $st = s('status', 8);
    if ($st !== '' && !in_array($st, IS_STS, true)) fail('Geçersiz durum.');
    $urgent = array_key_exists('urgent', $GLOBALS['IN'] ?? []) ? (b('urgent') ? 1 : 0) : (int)($r['urgent'] ?? 0);
    is_files_begin();
    $old = is_photos_of($r);
    $ph = is_photos_take($old);
    $oldV = is_videos_of($r);
    $vd = is_videos_take($oldV);
    q('UPDATE issues SET title = ?, kind = ?, place = ?, note = ?, urgent = ?, updated_at = ? WHERE id = ?', [$title, $kind, trim(s('place', 60)), $note !== '' ? $note : null, $urgent, now(), (int)$r['id']]);
    if ($rep) q('UPDATE issues SET by_id = ?, by_name = ? WHERE id = ?', [(int)$rep['id'], (string)$rep['name'], (int)$r['id']]);
    if ($ph !== $old) q('UPDATE issues SET photos = ? WHERE id = ?', [$ph ? json_encode($ph) : null, (int)$r['id']]);
    if ($vd !== $oldV) q('UPDATE issues SET videos = ? WHERE id = ?', [$vd ? json_encode($vd) : null, (int)$r['id']]);
    is_files_commit();
    $what = [];
    if ($kind !== $r['kind']) $what[] = 'kategori: ' . is_cat($kind)['n'];
    if ($rep) $what[] = 'bildiren: ' . $rep['name'];
    if ($urgent !== (int)($r['urgent'] ?? 0)) $what[] = $urgent ? 'acil' : 'acil değil';
    is_log((int)$r['id'], $me, 'Düzenledi' . ($what ? ' · ' . implode(' · ', $what) : ''));
    $r = is_row((int)$r['id']);
    if ($st !== '' && $st !== $r['status']) $r = is_apply_status($me, $r, $st, trim(s('st_note', 300)));
    out(['item' => is_out($r, $me, is_joins_for([(int)$r['id']])[(int)$r['id']] ?? []), 'counts' => is_counts()]);
}

function a_issue_delete(): void
{
    $me = need_user();
    is_ensure();
    $r = is_row((int)i('id'));
    if (!is_can_edit($me, $r)) fail('Yalnız bildiren kişi, sorumlu ya da yönetici siler.', 403);
    q('DELETE FROM issue_joins WHERE issue_id = ?', [(int)$r['id']]);
    q('DELETE FROM issue_log WHERE issue_id = ?', [(int)$r['id']]);
    q('DELETE FROM issues WHERE id = ?', [(int)$r['id']]);
    is_photo_del(is_photos_of($r));
    is_video_del(array_column(is_videos_of($r), 'f'));
    audit($me, 'issue.delete', (string)$r['title'], is_cat((string)$r['kind'])['n']);
    out(['counts' => is_counts()]);
}

/** Geri bildirim (herkes, tek dokunuş): bildirene "düzelmiş görünüyor" ya da "sorun hâlâ var" iletir */
function a_issue_fb(): void
{
    $me = need_user();
    is_ensure();
    if (!empty($me['sa_virtual'])) fail('Sistem yöneticisi geri bildirim veremez.', 403);
    $r = is_row((int)i('id'));
    $v = s('v', 6) === 'fixed' ? 'fixed' : 'still';
    if ((int)$r['by_id'] === (int)$me['id']) fail('Bu bildirimi siz açtınız; durumunu kendiniz değiştirebilirsiniz.', 409);
    if (!(int)$r['by_id']) fail('Bildiren kişi artık birimde değil.', 409);
    $closed = in_array($r['status'], IS_CLOSED, true);
    if ($v === 'fixed' && $closed) fail('Bu bildirim zaten kapandı.', 409);
    // Aynı kişi aynı bildirime 10 dakikada bir
    if ((int)val("SELECT COUNT(*) FROM issue_log WHERE issue_id = ? AND by_id = ? AND what LIKE 'Geri bildirim%' AND at >= ?", [(int)$r['id'], (int)$me['id'], date('Y-m-d H:i:s', time() - 600)])) fail('Geri bildiriminiz az önce iletildi.', 429);
    $what = $v === 'fixed' ? 'Geri bildirim: düzelmiş görünüyor' : ($closed ? 'Geri bildirim: sorun tekrar etti' : 'Geri bildirim: sorun hâlâ var');
    $note = trim(s('note', 200));
    is_log((int)$r['id'], $me, $what . ($note !== '' ? ' — ' . $note : ''));
    $ids = [(int)$r['by_id']];
    if ($closed && (int)($r['closed_by'] ?? 0)) $ids[] = (int)$r['closed_by']; // tekrar ettiyse kapatan da bilsin
    $ids = array_values(array_diff($ids, [(int)$me['id']]));
    $head = $v === 'fixed' ? 'Düzelmiş görünüyor' : ($closed ? 'Sorun tekrar etti' : 'Sorun hâlâ var');
    is_notify(is_users($ids), $head . ': ' . $r['title'], $me['name'] . ($note !== '' ? ' — ' . $note : ($v === 'fixed' ? ' düzeldiğini söylüyor. Uygunsa bildirimi kapatın.' : ' sorunun sürdüğünü söylüyor.')), (int)$r['id']);
    audit($me, 'issue.fb', (string)$r['title'], $head);
    out(['item' => is_item($me, (int)$r['id'], true)]);
}

/** Geçmiş: birim yöneticisi tek satırı ya da tüm geçmişi siler (bildirimin kendisi kalır) */
function a_issue_log_del(): void
{
    $me = need_user();
    is_ensure();
    if (!is_admin_of($me)) fail('Geçmişi yalnız birim yöneticisi siler.', 403);
    $r = is_row((int)i('id'));
    if (b('all')) {
        $n = (int)val('SELECT COUNT(*) FROM issue_log WHERE issue_id = ?', [(int)$r['id']]);
        q('DELETE FROM issue_log WHERE issue_id = ?', [(int)$r['id']]);
        audit($me, 'issue.log', (string)$r['title'], 'Geçmiş temizlendi (' . $n . ' satır)');
    } else {
        $l = one('SELECT * FROM issue_log WHERE id = ? AND issue_id = ?', [(int)i('log'), (int)$r['id']]) ?? fail('Geçmiş satırı bulunamadı.', 404);
        q('DELETE FROM issue_log WHERE id = ?', [(int)$l['id']]);
        audit($me, 'issue.log', (string)$r['title'], 'Geçmiş satırı silindi: ' . $l['by_name'] . ' — ' . mb_substr((string)$l['what'], 0, 120));
    }
    out(['item' => is_item($me, (int)$r['id'], true)]);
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
    audit($me, 'settings', 'Birim sorunları bildirimleri', ['none' => 'Yeni bildirim: kimseye', 'staff' => 'Yeni bildirim: yönetici ve sorumlulara', 'all' => 'Yeni bildirim: herkese'][$n] . ' · ana sayfada ' . is_ntf()['home'] . ' bildirim' . (b('close') ? ' · durum değişince: bildiren ve doğrulayanlar' : ' · durum değişince: kimseye'));
    out(['ntf' => is_ntf()]);
}

/* ---------------- Kategori yönetimi ---------------- */

/** Formdan kategori alanları */
function is_cat_from_input(string $k, ?string $type = null): array
{
    $c = is_cat_clean(['k' => $k, 'n' => s('n', 60), 'h' => s('h', 120), 't' => $type ?? s('t', 10), 'ic' => s('ic', 20), 'c' => s('c', 10)]);
    if (!$c) fail('Kategori adı en az 2 harf olmalı.');
    return $c;
}
function is_cats_mgmt_out(bool $global): array
{
    $list = $global ? array_map(fn($c) => $c + ['g' => true, 'hid' => false], array_values(array_filter(is_cats_global(true), fn($c) => !$c['off'])))
        : array_values(array_filter(is_cats(), fn($c) => !$c['off']));
    $n = [];
    foreach (all('SELECT kind, COUNT(*) n FROM issues GROUP BY kind') as $r) $n[$r['kind']] = (int)$r['n'];
    return ['cats' => array_map(fn($c) => is_cat_out($c) + ['g' => $c['g'], 'hid' => $c['hid'], 'used' => $global ? null : ($n[$c['k']] ?? 0)], $list),
        'icons' => IS_CAT_ICONS, 'colors' => IS_CAT_COLORS, 'multi' => function_exists('nm_multi') && nm_multi()];
}

/** Birim yöneticisi: birimin kategorileri (kendi kategorisi ekle/düzenle/kaldır, genel olanı gizle/göster/birimde yeniden adlandır, sıra) */
function a_issue_cats(): void
{
    $me = need_admin();
    is_ensure();
    $op = s('op', 8);
    if ($op === '') out(is_cats_mgmt_out(false));
    $u = is_cats_unit();
    $k = s('k', 10);
    $isG = false;
    foreach (is_cats_global() as $g) if ($g['k'] === $k) $isG = true;
    $own = null;
    foreach ($u['add'] as $i => $c) if ($c['k'] === $k) $own = $i;
    if ($op === 'save') {
        if ($k === '') {
            if (count(array_filter($u['add'], fn($c) => !$c['off'])) >= IS_CAT_MAX) fail('En çok ' . IS_CAT_MAX . ' birim kategorisi eklenebilir.');
            do { $k = 'u' . bin2hex(random_bytes(3)); } while (in_array($k, array_column(is_cats(), 'k'), true));
            $c = is_cat_from_input($k);
            $u['add'][] = $c;
            $msg = 'Kategori eklendi: ' . $c['n'];
        } elseif ($own !== null) {
            $c = is_cat_from_input($k);
            $u['add'][$own] = $c;
            $msg = 'Kategori düzenlendi: ' . $c['n'];
        } elseif ($isG) {
            $c = is_cat_from_input($k, is_cat($k)['t']); // genel kategorinin tipi birimde değişmez
            $u['ov'][$k] = ['n' => $c['n'], 'h' => $c['h'], 'ic' => $c['ic'], 'c' => $c['c']];
            $msg = 'Kategori birimde düzenlendi: ' . $c['n'];
        } else fail('Kategori bulunamadı.', 404);
    } elseif ($op === 'del') {
        if ($own !== null) { $u['add'][$own]['off'] = true; $msg = 'Kategori kaldırıldı: ' . $u['add'][$own]['n']; }
        elseif ($isG) { $u['hide'] = array_values(array_unique(array_merge($u['hide'], [$k]))); $msg = 'Kategori birimde gizlendi: ' . is_cat($k)['n']; }
        else fail('Kategori bulunamadı.', 404);
    } elseif ($op === 'show') {
        $u['hide'] = array_values(array_diff($u['hide'], [$k]));
        if ($isG && isset($u['ov'][$k]) && b('reset')) unset($u['ov'][$k]);
        $msg = 'Kategori birimde gösterildi: ' . is_cat($k)['n'];
    } elseif ($op === 'move') {
        $keys = array_column(array_values(array_filter(is_cats(), fn($c) => !$c['off'])), 'k');
        $i = array_search($k, $keys, true);
        $j = $i === false ? false : $i + (i('dir') < 0 ? -1 : 1);
        if ($i === false || $j < 0 || $j >= count($keys)) out(is_cats_mgmt_out(false));
        [$keys[$i], $keys[$j]] = [$keys[$j], $keys[$i]];
        $u['ord'] = $keys;
        $msg = '';
    } else fail('Geçersiz işlem.');
    is_cats_unit_save($u);
    // Hiç açık kategori kalmasın: son kategori gizlenemez
    $after = is_cats_unit();
    $active = 0;
    foreach (is_cats_global() as $g) if (!$g['off'] && !in_array($g['k'], $after['hide'], true)) $active++;
    foreach ($after['add'] as $c) if (!$c['off']) $active++;
    if ($active === 0) { is_cats_unit_save(is_cats_unit_prev($u, $op, $k)); fail('En az bir kategori açık kalmalı.'); }
    if ($msg !== '') audit($me, 'settings', 'Birim sorunları kategorileri', $msg);
    out(is_cats_mgmt_out_fresh(false));
}
/** Kaydetmeden önceki hâle döner (son kategoriyi gizleme girişimi) */
function is_cats_unit_prev(array $u, string $op, string $k): array
{
    if ($op === 'del') {
        $u['hide'] = array_values(array_diff($u['hide'], [$k]));
        foreach ($u['add'] as &$c) if ($c['k'] === $k) $c['off'] = false;
        unset($c);
    }
    return $u;
}
/** Önbelleği atlayarak yönetim çıktısı (aynı istekte kaydedilen değişiklik görünsün) */
function is_cats_mgmt_out_fresh(bool $global): array
{
    if ($global) return is_cats_mgmt_out(true);
    // is_cats() istek içinde önbellekli: yeniden hesapla
    $u = is_cats_unit();
    $list = [];
    foreach (is_cats_global() as $c) {
        if ($c['off']) continue;
        $o = $u['ov'][$c['k']] ?? null;
        if ($o) foreach (['n', 'h', 'ic', 'c'] as $f) if (isset($o[$f]) && $o[$f] !== '') $c[$f] = $o[$f];
        $list[] = $c + ['g' => true, 'hid' => in_array($c['k'], $u['hide'], true)];
    }
    foreach ($u['add'] as $c) if (!$c['off']) $list[] = $c + ['g' => false, 'hid' => false];
    if ($u['ord']) { $pos = array_flip($u['ord']); $i = 0; foreach ($list as &$c) $c['_i'] = $i++; unset($c); usort($list, fn($a, $b) => [$pos[$a['k']] ?? 999, $a['_i']] <=> [$pos[$b['k']] ?? 999, $b['_i']]); }
    $n = [];
    foreach (all('SELECT kind, COUNT(*) n FROM issues GROUP BY kind') as $r) $n[$r['kind']] = (int)$r['n'];
    return ['cats' => array_map(fn($c) => is_cat_out($c) + ['g' => $c['g'], 'hid' => $c['hid'], 'used' => $n[$c['k']] ?? 0], $list),
        'icons' => IS_CAT_ICONS, 'colors' => IS_CAT_COLORS, 'multi' => function_exists('nm_multi') && nm_multi()];
}

/** Sistem yöneticisi: tüm birimlerin genel kategorileri */
function a_sa_issue_cats(): void
{
    $sa = need_sa();
    $op = s('op', 8);
    if ($op === '') out(is_cats_mgmt_out(true));
    $g = is_cats_global(true);
    $k = s('k', 10);
    $idx = null;
    foreach ($g as $i => $c) if ($c['k'] === $k) $idx = $i;
    if ($op === 'save') {
        if ($k === '') {
            if (count(array_filter($g, fn($c) => !$c['off'])) >= IS_CAT_MAX) fail('En çok ' . IS_CAT_MAX . ' genel kategori eklenebilir.');
            do { $k = 'c' . bin2hex(random_bytes(3)); } while (in_array($k, array_column($g, 'k'), true));
            $g[] = is_cat_from_input($k);
            $msg = 'eklendi: ' . end($g)['n'];
        } elseif ($idx !== null) { $g[$idx] = is_cat_from_input($k); $msg = 'düzenlendi: ' . $g[$idx]['n']; }
        else fail('Kategori bulunamadı.', 404);
    } elseif ($op === 'del') {
        if ($idx === null) fail('Kategori bulunamadı.', 404);
        if (count(array_filter($g, fn($c) => !$c['off'])) <= 1) fail('En az bir kategori kalmalı.');
        $g[$idx]['off'] = true; // eski bildirimler adıyla görünsün diye kayıt saklanır
        $msg = 'kaldırıldı: ' . $g[$idx]['n'];
    } elseif ($op === 'move') {
        $vis = array_keys(array_filter($g, fn($c) => !$c['off']));
        $p = array_search($idx, $vis, true);
        $q2 = $p === false ? false : $p + (i('dir') < 0 ? -1 : 1);
        if ($p !== false && $q2 >= 0 && $q2 < count($vis)) { [$g[$vis[$p]], $g[$vis[$q2]]] = [$g[$vis[$q2]], $g[$vis[$p]]]; }
        $msg = '';
    } elseif ($op === 'reset') {
        $g = is_cats_def();
        $msg = 'varsayılanlara döndü';
    } else fail('Geçersiz işlem.');
    m_q('INSERT OR REPLACE INTO m_settings (k, v) VALUES (?, ?)', ['is_cats', json_encode(array_values($g), JSON_UNESCAPED_UNICODE)]);
    if ($msg !== '') sa_audit($sa, 'issue.cats', 'Birim sorunları kategorileri', $msg);
    out(is_cats_mgmt_out(true));
}

/** Kullanıcı silinince: bildirimleri ve geçmişi kalır (ad yazılı), yalnız hesap bağı kopar — numara yeni kişiye geçse de sahiplik geçmez */
function is_user_gone(int $uid): void
{
    if ($uid <= 0) return;
    try {
        is_ensure();
        q('UPDATE issues SET by_id = NULL WHERE by_id = ?', [$uid]);
        q('UPDATE issues SET closed_by = NULL WHERE closed_by = ?', [$uid]);
        q('UPDATE issue_log SET by_id = NULL WHERE by_id = ?', [$uid]);
        q('UPDATE issue_joins SET user_id = ? WHERE user_id = ?', [-$uid, $uid]);
    } catch (Throwable $e) { error_log('[dupcii] sorun kullanıcı bağı: ' . $e->getMessage()); }
}

// Açılış verisi: menüdeki açık bildirim sayısı (S.issues_open)
$GLOBALS['NM_BOOT'][] = function (array $me): array {
    if (!function_exists('nm_mod_on') || !nm_mod_on('sorun') || (function_exists('user_perm') && user_perm($me, 'sorun') === 'off')) return [];
    is_ensure();
    return ['issues_open' => (int)val('SELECT COUNT(*) FROM issues WHERE ' . IS_OPEN_SQL)];
};

return [
    'issue.summary' => 'a_issue_summary',
    'sa.issue.video' => 'a_sa_issue_video',
    'sa.issue.cats' => 'a_sa_issue_cats',
    'issue.list' => 'a_issue_list',
    'issue.get' => 'a_issue_get',
    'issue.similar' => 'a_issue_similar',
    'issue.add' => 'a_issue_add',
    'issue.join' => 'a_issue_join',
    'issue.status' => 'a_issue_status',
    'issue.edit' => 'a_issue_edit',
    'issue.delete' => 'a_issue_delete',
    'issue.fb' => 'a_issue_fb',
    'issue.log.del' => 'a_issue_log_del',
    'issue.cfg' => 'a_issue_cfg',
    'issue.cats' => 'a_issue_cats',
];
