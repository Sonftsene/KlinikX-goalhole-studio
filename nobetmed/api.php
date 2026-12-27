<?php
declare(strict_types=1);

/*
 * Güncelleme sırasında işler yarıda kalmasın (4.24):
 *  - data/.guncelleniyor kilidi varken (uygulama içi güncellemede birkaç saniye, elle güncellemede "Bakım modu") istek işlenmez;
 *    503 + "updating" yanıtı döner ve istemci (assets/js/core.js api()) bekleyip AYNI isteği yeniden gönderir.
 *  - Dosyalar o an karışıksa (eski + yeni) ve hata işlem başlamadan önce oluştuysa yine 503 "updating" döner (hiçbir şey yazılmadı,
 *    yeniden göndermek güvenli). İşlem başladıktan sonraki hatalar normal 500'dür (yeniden gönderilmez).
 */
$nmUp = @file_get_contents(__DIR__ . '/data/.guncelleniyor');
if ($nmUp !== false) {
    $nmUpD = json_decode($nmUp, true) ?: [];
    $nmA = (string)($_GET['action'] ?? '');
    // Elle güncellemede (bakım modu) yönetim uçları ve açılış serbest: bakım modunu kapatabilmek için
    if ((int)($nmUpD['until'] ?? 0) > time() && !(($nmUpD['kind'] ?? '') === 'manual' && preg_match('/^(boot$|auth\.|sa\.|update\.)/', $nmA))) {
        http_response_code(503);
        header('Retry-After: 3');
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode(['ok' => false, 'updating' => true, 'manual' => ($nmUpD['kind'] ?? '') === 'manual', 'until' => (int)$nmUpD['until'],
            'error' => 'Site güncelleniyor. İşleminiz kaybolmadı; güncelleme bitince kendiliğinden tamamlanacak.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
}
ini_set('display_errors', '0');
ini_set('log_errors', '1');
$GLOBALS['NM_RUN'] = false;
/** İşlem başlamadan oluşan hata: dosyalar güncelleniyor olabilir → istemci yeniden denesin */
function nm_not_started_reply(): void
{
    if (!headers_sent()) { http_response_code(503); header('Retry-After: 3'); header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); }
    echo json_encode(['ok' => false, 'updating' => true, 'error' => 'Sunucu şu an yanıt veremedi (güncelleniyor olabilir). İşleminiz kendiliğinden yeniden denenecek.'], JSON_UNESCAPED_UNICODE);
}
register_shutdown_function(function () {
    $e = error_get_last();
    if (!$e || !in_array($e['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true) || !empty($GLOBALS['NM_RUN'])) return;
    nm_not_started_reply();
});
set_exception_handler(function (Throwable $e) {
    error_log('[dupcii] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    if (empty($GLOBALS['NM_RUN'])) { nm_not_started_reply(); return; }
    if (!headers_sent()) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode(['ok' => false, 'error' => 'Sunucu hatası oluştu. Lütfen tekrar deneyin.']);
});

require __DIR__ . '/inc/bootstrap.php';
require __DIR__ . '/inc/mail.php';
require __DIR__ . '/inc/notify.php';
require __DIR__ . '/inc/api_extra.php';
if (is_file(__DIR__ . '/inc/push.php')) require __DIR__ . '/inc/push.php';
if (is_file(__DIR__ . '/inc/webauthn.php')) require __DIR__ . '/inc/webauthn.php';
require __DIR__ . '/inc/gsync.php';
require __DIR__ . '/inc/swaps.php';
require __DIR__ . '/inc/api_sync.php';
require __DIR__ . '/inc/rules.php';
// Özellik modülleri: inc/mod_*.php her biri kendi işlevlerini tanımlar ve ['eylem' => 'işlev'] dizisi döndürür
$NM_MOD_ROUTES = [];
foreach (glob(__DIR__ . '/inc/mod_*.php') ?: [] as $nmMod) { $nmR = require $nmMod; if (is_array($nmR)) $NM_MOD_ROUTES += $nmR; }

nm_session();

/** Bilinen uzantılar için MIME türü. Listede olmayan her dosya da yüklenebilir (application/octet-stream). */
const MIME_MAP = [
    'pdf' => 'application/pdf',
    'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'gif' => 'image/gif',
    'bmp' => 'image/bmp', 'avif' => 'image/avif', 'heic' => 'image/heic', 'heif' => 'image/heif', 'svg' => 'image/svg+xml',
    'tif' => 'image/tiff', 'tiff' => 'image/tiff',
    'mp4' => 'video/mp4', 'm4v' => 'video/mp4', 'webm' => 'video/webm', 'weba' => 'audio/webm', 'mov' => 'video/quicktime', 'ogv' => 'video/ogg',
    'avi' => 'video/x-msvideo', 'mkv' => 'video/x-matroska', '3gp' => 'video/3gpp',
    'mp3' => 'audio/mpeg', 'm4a' => 'audio/mp4', 'wav' => 'audio/wav', 'ogg' => 'audio/ogg', 'aac' => 'audio/aac', 'opus' => 'audio/ogg',
    'doc' => 'application/msword',
    'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'xls' => 'application/vnd.ms-excel',
    'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'xlsm' => 'application/vnd.ms-excel.sheet.macroEnabled.12',
    'ods' => 'application/vnd.oasis.opendocument.spreadsheet',
    'odt' => 'application/vnd.oasis.opendocument.text',
    'ppt' => 'application/vnd.ms-powerpoint',
    'pptx' => 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'csv' => 'text/csv', 'txt' => 'text/plain', 'md' => 'text/plain', 'log' => 'text/plain', 'json' => 'application/json',
    'xml' => 'text/plain', 'rtf' => 'application/rtf', 'zip' => 'application/zip', 'rar' => 'application/vnd.rar', '7z' => 'application/x-7z-compressed',
];
/** Tarayıcıda doğrudan (inline) açılmasında sakınca olmayan türler. Diğerleri her zaman indirme olarak gönderilir. */
const INLINE_SAFE = [
    'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif',
    'video/mp4', 'video/webm', 'video/quicktime', 'video/ogg', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg', 'audio/aac', 'audio/webm',
];
const ROLES = ['admin', 'editor', 'member'];
const ROSTER_KEEP_VERSIONS = 15;
const COLORS = ['teal', 'sky', 'indigo', 'violet', 'rose', 'amber', 'emerald', 'slate'];
const ICONS = ['megaphone', 'play', 'stethoscope', 'file', 'users', 'book', 'pill', 'shield', 'clipboard', 'heart', 'folder', 'bell'];
const POST_SELECT = "SELECT p.*, u.name AS author_name, u.title_id AS author_title_id,
    (SELECT COUNT(*) FROM attachments a WHERE a.post_id = p.id) AS att_count,
    (SELECT COUNT(*) FROM acks k WHERE k.post_id = p.id) AS ack_count,
    CASE WHEN v.user_id IS NULL THEN 0 ELSE 1 END AS viewed,
    CASE WHEN sv.user_id IS NULL THEN 0 ELSE 1 END AS saved,
    CASE WHEN mk.user_id IS NULL THEN 0 ELSE 1 END AS acked
  FROM posts p
  LEFT JOIN users u ON u.id = p.author_id
  LEFT JOIN views v ON v.post_id = p.id AND v.user_id = :me1
  LEFT JOIN saves sv ON sv.post_id = p.id AND sv.user_id = :me2
  LEFT JOIN acks mk ON mk.post_id = p.id AND mk.user_id = :me3";

$action = (string)($_GET['action'] ?? '');
// Dondurulmuş birimin dosyaları, Google eşitlemesi ve bildirimleri de kapalı
if (nm_multi() && in_array($action, ['file', 'hfile', 'cfile', 'push.pending', 'avatar', 'backup.download', 'gsync.push', 'gsync.tables'], true) && nm_tenant_frozen() && !nm_sa_in()) { http_response_code(423); exit; }

if ($action === 'file') {
    serve_file();
    exit;
}
if ($action === 'push.pending') { a_push_pending_get(); exit; }
if ($action === 'avatar') { a_avatar_get(); exit; }
if ($action === 'brand') { a_brand_get(); exit; }
if ($action === 'backup.download') { a_backup_download_get(); exit; }
if ($action === 'gsync.push') { a_gsync_push(); exit; }
if ($action === 'gsync.tables') { a_gsync_tables(); exit; }
// Modüllerin oturumsuz/GET uçları: $GLOBALS['NM_GET'][eylem] = işlev
if (isset($GLOBALS['NM_GET'][$action])) { $GLOBALS['NM_RUN'] = true; ($GLOBALS['NM_GET'][$action])(); exit; }

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Geçersiz istek.', 405);
if (!hash_equals((string)$_SESSION['csrf'], (string)($_SERVER['HTTP_X_CSRF'] ?? ''))) {
    fail('Oturum süresi doldu. Sayfayı yenileyin.', 419);
}

$IN = [];
if (stripos((string)($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') !== false) {
    $IN = json_decode((string)file_get_contents('php://input'), true) ?: [];
    if (!is_array($IN)) $IN = [];
} else {
    $IN = $_POST;
}

$routes = [
    'boot' => 'a_boot',
    'auth.setup' => 'a_setup',
    'auth.login' => 'a_login',
    'auth.register' => 'a_register',
    'auth.verify' => 'a_verify_email',
    'auth.google' => 'a_google',
    'auth.logout' => 'a_logout',
    'auth.forgot' => 'a_forgot',
    'auth.reset' => 'a_reset',
    'me.update' => 'a_me_update',
    'me.password' => 'a_me_password',
    'me.avatar' => 'a_me_avatar',
    'me.email' => 'a_me_email',
    'counts' => 'a_counts',
    'posts.list' => 'a_posts_list',
    'posts.get' => 'a_posts_get',
    'posts.save' => 'a_posts_save',
    'posts.delete' => 'a_posts_delete',
    'posts.approve' => 'a_posts_approve',
    'posts.reject' => 'a_posts_reject',
    'posts.pin' => 'a_posts_pin',
    'posts.ack' => 'a_posts_ack',
    'posts.bookmark' => 'a_posts_bookmark',
    'posts.share' => 'a_posts_share',
    'posts.remind' => 'a_posts_remind',
    'upload.init' => 'a_upload_init',
    'upload.chunk' => 'a_upload_chunk',
    'upload.finish' => 'a_upload_finish',
    'guest.get' => 'a_guest_get',
    'rosters.list' => 'a_rosters_list',
    'rosters.save' => 'a_rosters_save',
    'rosters.delete' => 'a_rosters_delete',
    'rosters.upload' => 'a_rosters_upload',
    'rosters.versions' => 'a_rosters_versions',
    'rosters.restore' => 'a_rosters_restore',
    'rosters.cfg.get' => 'a_rosters_cfg_get',
    'rosters.cfg.save' => 'a_rosters_cfg_save',
    'admin.users' => 'a_admin_users',
    'admin.user.save' => 'a_admin_user_save',
    'admin.user.resetpw' => 'a_admin_user_resetpw',
    'admin.user.delete' => 'a_admin_user_delete',
    'tax.save' => 'a_tax_save',
    'tax.delete' => 'a_tax_delete',
    'settings.save' => 'a_settings_save',
    'banner.save' => 'a_banner_save',
    'notif.list' => 'a_notif_list2', // inc/mod_bildirim.php (kategori süzgeci, sayfalama)
    'notif.read' => 'a_notif_read',
    'push.key' => 'a_push_key',
    'push.subscribe' => 'a_push_subscribe',
    'push.unsubscribe' => 'a_push_unsubscribe',
    'push.test' => 'a_push_test',
    'people.list' => 'a_people_list',
    'phonebook.list' => 'a_phonebook_list',
    'gsync.get' => 'a_gsync_get',
    'gsync.save' => 'a_gsync_save',
    'gsync.pull' => 'a_gsync_pull',
    'gsync.bind' => 'a_gsync_bind',
    'gsync.create' => 'a_gsync_create',
    'gsync.source.save' => 'a_gsync_source_save',
    'gsync.source.delete' => 'a_gsync_source_delete',
    'gsync.source.mask' => 'a_gsync_source_mask',
    'gsync.source.tabs' => 'a_gsync_source_tabs',
    'side.get' => 'a_side_get',
    'side.day' => 'a_side_day',
    'side.draw' => 'a_side_draw',
    'side.save' => 'a_side_save',
    'side.delete' => 'a_side_delete',
    'side.settings' => 'a_side_settings',
    'swap.options' => 'a_swap_options',
    'swap.request' => 'a_swap_request',
    'swap.list' => 'a_swap_list',
    'swap.respond' => 'a_swap_respond',
    'swap.cancel' => 'a_swap_cancel',
    'swap.hide' => 'a_swap_hide',
    'rules.excluded.save' => 'a_rules_excluded_save',
    'swap.done' => 'a_swap_done',
    'swap.delete' => 'a_swap_delete',
    'swap.rules' => 'a_swap_rules',
    'rules.get' => 'a_rules_get',
    'rules.needs.save' => 'a_rules_needs_save',
    'rules.exempt.save' => 'a_rules_exempt_save',
    'rules.exempt.delete' => 'a_rules_exempt_delete',
    'holidays.save' => 'a_holidays_save',
    'phonebook.save' => 'a_phonebook_save',
    'phonebook.delete' => 'a_phonebook_delete',
    'phonebook.import' => 'a_phonebook_import',
    'phonebook.santral' => 'a_phonebook_santral',
    'shifts.day' => 'a_shifts_day',
    'shifts.my' => 'a_shifts_mine2',
    'rosters.shifts' => 'a_rosters_shifts_save',
    'rosters.period' => 'a_rosters_period',
    'report.reads' => 'a_report_reads',
    'report.reviews' => 'a_report_reviews',
    'backup.list' => 'a_backup_list',
    'backup.create' => 'a_backup_create',
    'backup.delete' => 'a_backup_delete',
    'audit.list' => 'a_audit_list',
    'shiftcodes.save' => 'a_shiftcodes_save',
    'brand.save' => 'a_brand_save',
    'setup.status' => 'a_setup_status',
    'templates.list' => 'a_templates_list',
    'templates.save' => 'a_templates_save',
    'templates.delete' => 'a_templates_delete',
    'invites.list' => 'a_invites_list',
    'invites.general' => 'a_invites_general',
    'invites.candidates' => 'a_invites_candidates',
    'invites.personal' => 'a_invites_personal',
    'invites.revoke' => 'a_invites_revoke',
    'staff.pending' => 'a_staff_pending',
    'staff.decide' => 'a_staff_decide',
    'staff.title' => 'a_staff_title',
    'invite.get' => 'a_invite_get',
    'attachments.text' => 'a_attachments_text',
    'passkey.reg.begin' => 'a_passkey_reg_begin',
    'passkey.reg.finish' => 'a_passkey_reg_finish',
    'passkey.list' => 'a_passkey_list',
    'passkey.delete' => 'a_passkey_delete',
    'passkey.login.begin' => 'a_passkey_login_begin',
    'passkey.login.finish' => 'a_passkey_login_finish',
    'settings.get' => 'a_settings_get',
    'mail.test' => 'a_mail_test',
    'mail.log' => 'a_mail_log',
];

$routes += $NM_MOD_ROUTES;
if (!isset($routes[$action])) fail('Bilinmeyen işlem.', 404);
// Süper yönetici uçları birim veritabanı açmaz
if (strncmp($action, 'sa.', 3) === 0) { $GLOBALS['NM_RUN'] = true; $routes[$action](); exit; }
// Birim açma başvurusu: giriş gerektirmez, birim veritabanı açmaz (e-posta için yalnız e-posta ayarı olan birim)
if (strncmp($action, 'apply.', 6) === 0) { $GLOBALS['NM_RUN'] = true; $routes[$action](); exit; }
// Giriş yapamayanın destek talebi: oturum gerektirmez (çok birimlide talep merkeze yazılır)
if (strncmp($action, 'help.', 5) === 0) { $GLOBALS['NM_RUN'] = true; $routes[$action](); exit; }
// Giriş: e-postanın / parmak izinin birimi bulunur ve bu istek yalnız o birimin veritabanını açar
nm_route_tenant($action);
// Birimdeki sistem yöneticisi kişi değildir: kişisel hesap işlemleri ve birim adına mesaj kapalı
if (!empty($_SESSION['sa_in']) && preg_match('/^(me\.|passkey\.|push\.(subscribe|unsubscribe)|chat\.|call\.(?!cfg$))/', $action) && ($vu = current_user()) && !empty($vu['sa_virtual'])) fail('Sistem yöneticisi bu işlemi birimde yapamaz (birimin bir kişisi değildir).', 403);
if (nm_multi() && nm_tenant_frozen() && !nm_sa_in() && !in_array($action, ['boot', 'auth.logout'], true)) fail('Bu birim geçici olarak kullanıma kapatıldı. Yöneticinizle görüşün.', 423);
// Geçici şifreyle giren kişi şifresini değiştirene kadar yalnız şifre değiştirebilir (istemciye güvenilmez)
if (!in_array($action, ['boot', 'me.password', 'auth.logout', 'live'], true) && strncmp($action, 'push.', 5) !== 0 && strncmp($action, 'sa.', 3) !== 0
    && ($fu = current_user()) && (int)($fu['must_change'] ?? 0) === 1 && empty($fu['sa_virtual'])) fail('Devam etmek için önce geçici şifrenizi değiştirin.', 403);
// Birimde iki adımlı doğrulama zorunluysa (yönetici ve sorumlu) kodu kurmadan başka işlem yok (5.9.4)
if (function_exists('tfa_gate_action')) tfa_gate_action($action);
// Abonelik: süresi dolmuş ve ücretsiz paketi olmayan birim salt okunur (zorunluluk açıksa)
if (function_exists('bl_gate')) bl_gate($action);
// Yönetici başka bir rolün gözünden bakıyorsa önizleme salt okunur
if (function_exists('vw_gate')) vw_gate($action);
// Modül kapalıysa / kişinin bu modülde yetkisi yoksa dur; is_publisher() bu modülün yetkisine göre karar verir
if (function_exists('nm_perm_gate')) nm_perm_gate($action);
// Şablon birim (Tüm birimler / hastane ayarları): yalnız ayarlar değişir; kişi, belge, liste vb. yazılamaz (4.62.0)
if (nm_multi() && !empty(nm_tenant()['tpl']) && !nm_read_action($action) && !preg_match('/^(settings\.|sa\.|tax\.|roles\.(save|delete)|holidays\.save|banner\.save|ui\.|home\.default|shiftcodes|rules\.|swap\.rules|plan\.rules|mail\.test|mail\.design\.|notif\.policy\.|plan\.tpl\.save|plan\.rqopts|brand\.save|call\.cfg|presence\.cfg|auth\.logout)/', $action))
    fail('Bu bir ayar şablonu: burada yalnız ayarlar değiştirilir. Kişi, liste ya da içerik için bir birime geçin.', 403);
// İçerik (duyuru) işlemlerinde yayıncılık rolün “İçerik ekleme” yetkisine göre: Yönetir = onaylar, düzenler, yayımlar (4.62.0)
if (strncmp($action, 'posts.', 6) === 0 && !isset($GLOBALS['NM_MOD']) && function_exists('user_perm')) $GLOBALS['NM_MOD'] = 'icerik';
if (mail_ready() && (int)val('SELECT COUNT(*) FROM mail_queue WHERE sent_at IS NULL AND attempts < 3') > 0) mail_flush_after_response();
jobs_after_response();
// Hız: yalnız okuyan istekte oturum dosyasının kilidi hemen bırakılır. PHP oturum kilidi yüzünden aynı kişinin
// paralel istekleri (ana sayfa ~10 istek, sohbet açılışı 3 istek) sunucuda tek tek sırayla bekliyordu.
// Oturuma yazan uçlar (giriş, QR, parmak izi, canlı yoklama, hesap) kilidi tutmaya devam eder.
if (nm_read_action($action) && $action !== 'live' && !preg_match('/^(auth\.|me\.|qr\.|passkey\.|push\.|billing\.|sa\.|nmg\.)/', $action)) {
    current_user(); // oturum düzeltmeleri (geçersiz hesap, birim) kilit bırakılmadan yazılsın
    if (session_status() === PHP_SESSION_ACTIVE) session_write_close();
}
$GLOBALS['NM_RUN'] = true;
if (function_exists('nm_cfg_watch')) nm_cfg_watch($action); // ortak ayar değişikliği birimlere işlenir (5.12.0)
$routes[$action]();

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                         */
/* ------------------------------------------------------------------ */

function out(array $data = [], int $code = 200): void
{
    if (!empty($GLOBALS['NM_CFG_WATCH'])) $data += nm_cfg_flush();
    http_response_code($code);
    echo json_encode(['ok' => true] + $data + ['csrf' => $_SESSION['csrf'] ?? '', 'v' => NM_VERSION], JSON_UNESCAPED_UNICODE);
    exit;
}

function fail(string $msg, int $code = 400): void
{
    if (!empty($GLOBALS['NM_CFG_WATCH'])) nm_cfg_abort();
    http_response_code($code);
    echo json_encode(['ok' => false, 'error' => $msg], JSON_UNESCAPED_UNICODE);
    exit;
}

function s(string $k, int $max = 255): string
{
    global $IN;
    $v = $IN[$k] ?? '';
    if (!is_scalar($v)) return '';
    $v = trim(str_replace("\0", '', (string)$v));
    return mb_substr($v, 0, $max);
}

function i(string $k): ?int
{
    global $IN;
    $v = $IN[$k] ?? null;
    if ($v === null || $v === '' || !is_numeric($v)) return null;
    return (int)$v;
}

function b(string $k): bool
{
    global $IN;
    $v = $IN[$k] ?? false;
    return $v === true || $v === 1 || $v === '1' || $v === 'true';
}

function arr(string $k): array
{
    global $IN;
    $v = $IN[$k] ?? [];
    return is_array($v) ? $v : [];
}

function need_user(): array
{
    $u = current_user();
    if (!$u) fail('Bu işlem için giriş yapmalısınız.', 401);
    return $u;
}

function is_admin(?array $u): bool
{
    return $u && $u['role'] === 'admin';
}

function is_publisher(?array $u): bool
{
    if (!$u) return false;
    // Modüle bağlı eylemde: kişinin (rolüne ve sistem yöneticisi ayarına göre) o modüldeki yetkisi "Yönetir" mi — yönetici dahil (4.64.0)
    $m = $GLOBALS['NM_MOD'] ?? null;
    if ($m !== null && function_exists('user_perm')) return user_perm($u, $m) === 'manage';
    if ($u['role'] === 'admin') return true;
    return $u['role'] === 'editor';
}

/** İçerikleri yöneten (onaylar, düzenler): yönetici ya da rolünde “İçerik ekleme: Yönetir” */
function is_post_manager(?array $u): bool
{
    if (!$u) return false;
    if (function_exists('user_perm')) return user_perm($u, 'icerik') === 'manage';
    return in_array($u['role'], ['admin', 'editor'], true);
}

function need_admin(): array
{
    $u = need_user();
    if (!is_admin($u)) fail('Bu işlem yalnızca yöneticiler içindir.', 403);
    // Modüle bağlı yönetici işlemi: sistem yöneticisi bu modülde yönetiminizi kısıtladıysa (4.64.0)
    $m = $GLOBALS['NM_MOD'] ?? null;
    if ($m !== null && function_exists('user_perm') && user_perm($u, $m) !== 'manage') fail('“' . (NM_MODULES[$m][0] ?? $m) . '” bölümünü yönetme yetkiniz sistem yöneticisince kapatıldı.', 403);
    return $u;
}

/**
 * Nöbet listesini yöneten: birim yöneticisi ya da sorumlu (yayıncı). Nöbet kodları, kurallar, tatiller, taraflar, E-Tablolar bağlantısı,
 * liste adı ↔ hesap (5.10.1). Sistem yöneticisi birimde “Birim ayarları” yetkisini kapattıysa sorumlu da değiştiremez.
 */
function can_roster_admin(?array $u): bool
{
    if (!$u) return false;
    if (is_admin($u)) return true;
    if (($u['role'] ?? '') !== 'editor' || !is_publisher($u)) return false;
    return !function_exists('nm_perm_default') || nm_perm_default('admin', 'y_ayar') !== 'off';
}

function need_roster_admin(): array
{
    $u = need_user();
    if (is_admin($u)) return need_admin();
    if (!can_roster_admin($u)) fail('Bu işlem için sorumlu yetkisi gerekir. Gerekirse birim yöneticinize başvurun.', 403);
    return $u;
}

function need_publisher(): array
{
    $u = need_user();
    if (!is_publisher($u)) fail('Bu işlem için sorumlu yetkisi gerekir. Gerekirse birim yöneticinize başvurun.', 403);
    return $u;
}

function tr_lower(string $s): string
{
    return mb_strtolower(str_replace(['İ', 'I'], ['i', 'ı'], $s), 'UTF-8');
}
/** Aramada Türkçe harf farkı yok sayılır: "insulin" → "İnsülin" (karakter sayısı korunur) */
function tr_fold(string $s): string
{
    return strtr(tr_lower($s), ['ı' => 'i', 'ç' => 'c', 'ğ' => 'g', 'ö' => 'o', 'ş' => 's', 'ü' => 'u', 'â' => 'a', 'î' => 'i', 'û' => 'u']);
}

function like_expr(string $col): string
{
    static $registered = false;
    if (DB_DRIVER !== 'mysql') {
        if (!$registered) {
            db()->sqliteCreateFunction('nm_lower', fn($v) => tr_fold((string)$v), 1);
            $registered = true;
        }
        return "nm_lower($col)";
    }
    // MySQL'de I/ı sorunu: hem sütunda hem aranan metinde ı → i
    return "REPLACE($col, 'ı', 'i')";
}
function like_pattern(string $term): string
{
    return '%' . tr_fold($term) . '%';
}

function user_out(array $u): array
{
    return [
        'id' => (int)$u['id'],
        'name' => $u['name'],
        'email' => $u['email'],
        'role' => $u['role'],
        'status' => $u['status'],
        'title_id' => $u['title_id'] !== null ? (int)$u['title_id'] : null,
        'unit_id' => $u['unit_id'] !== null ? (int)$u['unit_id'] : null,
        'created_at' => $u['created_at'],
        'last_seen_at' => $u['last_seen_at'],
        'has_password' => !empty($u['password_hash']),
        'avatar_full' => !empty($u['avatar']) && function_exists('avatar_orig_path') && is_file(avatar_orig_path((string)$u['avatar'])),
        'no_duty' => !empty($u['no_duty']),
        'email_notify' => (int)($u['email_notify'] ?? 1) === 1,
        'notify_mode' => $u['notify_mode'] ?? 'instant',
        'push_on' => (int)($u['push_on'] ?? 1) === 1,
        'notif' => function_exists('nb_prefs_out') && empty($u['sa_virtual']) ? nb_prefs_out($u) : null,
        'phone' => $u['phone'] ?? null,
        'extension' => $u['extension'] ?? null,
        'avatar' => avatar_url($u),
        'must_change' => (int)($u['must_change'] ?? 0) === 1,
        'tfa' => function_exists('tfa_on') && empty($u['sa_virtual']) ? tfa_on((int)$u['id']) : false,
        'tfa_need' => function_exists('tfa_need') ? tfa_need($u) : false,
        'tfa_mode' => function_exists('tfa_mode') ? tfa_mode() : 'unit',
        'ephemeral' => !empty($_SESSION['eph']), // tarayıcı kapanınca biten oturum: çevrimdışı önbellek bu cihazda kalıcı tutulmaz
        'role_id' => isset($u['role_id']) && $u['role_id'] !== null ? (int)$u['role_id'] : null,
        'view_as' => !empty($u['view_as']),
        'sa_virtual' => !empty($u['sa_virtual']), // birimdeki sistem yöneticisi: kişi değildir (sohbet, bildirim, birim değiştirme gösterilmez)
        'left_at' => $u['left_at'] ?? null,
        'left_to' => $u['left_to'] ?? null,
    ];
}

function login_user(array $u, array $opt = []): void
{
    session_regenerate_id(true);
    unset($_SESSION['sa'], $_SESSION['sa_ok'], $_SESSION['sa_in'], $_SESSION['sa_panel'], $_SESSION['sa_enter_log'], $_SESSION['tb'], $_SESSION['sk']);
    $_SESSION['uid'] = (int)$u['id'];
    $_SESSION['t'] = (string)nm_tenant()['tkey'];
    $_SESSION['csrf'] = bin2hex(random_bytes(24));
    $_SESSION['login_at'] = time();
    if (function_exists('us_start')) us_start($u, $opt); // bağlı cihazlar kaydı
    q('UPDATE users SET last_seen_at = ? WHERE id = ?', [now(), $u['id']]);
}

function valid_id(string $table, ?int $id): bool
{
    if ($id === null) return false;
    return (bool)one("SELECT id FROM $table WHERE id = ?", [$id]);
}

function lists(): array
{
    return [
        'categories' => array_map(fn($r) => ['id' => (int)$r['id'], 'name' => $r['name'], 'icon' => $r['icon'], 'color' => $r['color']], all('SELECT * FROM categories ORDER BY sort, id')),
        'units' => array_map(fn($r) => ['id' => (int)$r['id'], 'name' => $r['name']], all('SELECT * FROM units ORDER BY sort, id')),
        'titles' => array_map(fn($r) => ['id' => (int)$r['id'], 'name' => $r['name']], all('SELECT * FROM titles ORDER BY sort, id')),
    ];
}

/** Üyenin görebileceği yayınlanmış içerik koşulu */
function vis_sql(array $me, array &$p): string
{
    if (is_post_manager($me)) return '1=1';
    $p[':vis_unit'] = (int)($me['unit_id'] ?? 0);
    return '(p.unit_id IS NULL OR p.unit_id = :vis_unit)';
}

function audience_counts(): array
{
    $total = 0;
    $byUnit = [];
    foreach (all("SELECT unit_id, COUNT(*) c FROM users WHERE status = 'active' GROUP BY unit_id") as $r) {
        $total += (int)$r['c'];
        if ($r['unit_id'] !== null) $byUnit[(int)$r['unit_id']] = (int)$r['c'];
    }
    return [$total, $byUnit];
}

function can_view_post(array $me, array $p): bool
{
    // İçerikleri yönetenler (yönetici ya da rolünde “İçerik ekleme: Yönetir”) her içeriği görür; dosya indirme de buradan geçer (4.64.0)
    if (is_post_manager($me)) return true;
    if ((int)$p['author_id'] === (int)$me['id']) return true;
    if ($p['status'] !== 'published') return false;
    return $p['unit_id'] === null || (int)$p['unit_id'] === (int)($me['unit_id'] ?? 0);
}

function attachments_for(int $postId, string $guestToken = ''): array
{
    $rows = all('SELECT id, orig_name, mime, size, text_done FROM attachments WHERE post_id = ? ORDER BY id', [$postId]);
    return array_map(fn($a) => [
        'id' => (int)$a['id'],
        'name' => $a['orig_name'],
        'mime' => $a['mime'],
        'size' => (int)$a['size'],
        'url' => 'api.php?action=file&id=' . (int)$a['id'] . ($guestToken !== '' ? '&t=' . rawurlencode($guestToken) : ''),
        'has_text' => (int)($a['text_done'] ?? 0) === 1,
    ], $rows);
}

function post_out(array $r, array $aud): array
{
    [$total, $byUnit] = $aud;
    $audience = $r['unit_id'] === null ? $total : ($byUnit[(int)$r['unit_id']] ?? 0);
    $body = (string)$r['body'];
    return [
        'id' => (int)$r['id'],
        'title' => $r['title'],
        'excerpt' => mb_substr(preg_replace('/\s+/u', ' ', $body), 0, 220),
        'category_id' => (int)$r['category_id'],
        'unit_id' => $r['unit_id'] !== null ? (int)$r['unit_id'] : null,
        'author_id' => (int)$r['author_id'],
        'author_name' => $r['author_name'] ?? 'Silinmiş kullanıcı',
        'author_title_id' => isset($r['author_title_id']) ? (int)$r['author_title_id'] : null,
        'status' => $r['status'],
        'pinned' => (bool)$r['pinned'],
        'required' => (bool)$r['required'],
        'reject_reason' => $r['reject_reason'],
        'created_at' => $r['created_at'],
        'updated_at' => $r['updated_at'],
        'published_at' => $r['published_at'],
        'att_count' => (int)($r['att_count'] ?? 0),
        'ack_count' => (int)($r['ack_count'] ?? 0),
        'audience' => $audience,
        'viewed' => (bool)($r['viewed'] ?? false),
        'saved' => (bool)($r['saved'] ?? false),
        'acked' => (bool)($r['acked'] ?? false),
        'review_at' => $r['review_at'] ?? null,
    ];
}



function counts_for(array $me): array
{
    $p = [':me' => (int)$me['id']];
    $vis = vis_sql($me, $p);
    $unreadRows = all("SELECT p.category_id, COUNT(*) c FROM posts p
        LEFT JOIN views v ON v.post_id = p.id AND v.user_id = :me
        WHERE p.status = 'published' AND v.user_id IS NULL AND $vis GROUP BY p.category_id", $p);
    $byCat = [];
    $unread = 0;
    foreach ($unreadRows as $r) {
        $byCat[(int)$r['category_id']] = (int)$r['c'];
        $unread += (int)$r['c'];
    }
    $p2 = [':me' => (int)$me['id']];
    $vis2 = vis_sql($me, $p2);
    $todo = (int)val("SELECT COUNT(*) FROM posts p
        LEFT JOIN acks k ON k.post_id = p.id AND k.user_id = :me
        WHERE p.status = 'published' AND p.required = 1 AND k.user_id IS NULL AND $vis2", $p2);
    return [
        'unread' => $unread,
        'unread_by_cat' => (object)$byCat,
        'todo' => $todo,
        'saved' => (int)val('SELECT COUNT(*) FROM saves WHERE user_id = ?', [$me['id']]),
        'pending_posts' => is_post_manager($me) ? (int)val("SELECT COUNT(*) FROM posts WHERE status = 'pending'") : 0,
        'pending_users' => is_admin($me) ? (int)val("SELECT COUNT(*) FROM users WHERE status = 'pending'") + (function_exists('tm_incoming_count') ? tm_incoming_count() : 0) : 0,
        'staff_pending' => ($me['role'] ?? '') === 'editor' && function_exists('staff_pending_count') ? staff_pending_count($me) : 0,
        'notif_unread' => (int)val('SELECT COUNT(*) FROM notifications WHERE user_id = ? AND read_at IS NULL', [$me['id']]),
    ];
}

/* ------------------------------------------------------------------ */
/* Açılış & Kimlik Doğrulama                                           */
/* ------------------------------------------------------------------ */

function a_boot(): void
{
    ensure_initial_admin();
    $me = current_user();
    // Cron e-postalarındaki bağlantılar için sitenin adresini yöneticinin kendi isteğinden öğren
    if ($me && $me['role'] === 'admin' && PHP_SAPI !== 'cli') {
        $u = request_base_url();
        if ($u !== setting('site_url')) set_setting('site_url', $u);
    }
    $setup = nm_setup_allowed();
    // Merkezdeki site adresini (tüm birimlerin QR / yeni birim bağlantıları) yalnız ana birimin yöneticisi günceller; APP_URL tanımlıysa hiç
    if ($me && PHP_SAPI !== 'cli' && $me['role'] === 'admin' && nm_multi() && (string)APP_URL === '' && (int)(nm_tenant()['is_default'] ?? 0) === 1 && m_setting('site_url_fixed') !== '1' && m_setting('site_url') !== request_base_url()) m_q("INSERT OR REPLACE INTO m_settings (k, v) VALUES ('site_url', ?)", [request_base_url()]);
    $listName = null;
    if ($me && empty($me['sa_virtual']) && function_exists('nl_links_of')) {
        try {
            $ln = nl_links_of((int)$me['id']);
            if (!$ln && (int)($_SESSION['nl_try'] ?? 0) < time() - 3600) { $_SESSION['nl_try'] = time(); if (nl_autobind((int)$me['id'])) $ln = nl_links_of((int)$me['id']); }
            $listName = $ln ? (string)$ln[0]['name'] : null;
        } catch (Throwable $e) { error_log('[dupcii] ad bağı: ' . $e->getMessage()); }
    }
    // Son bildirilen telefon bildirimi durumu: güncellemede düşen aboneliğin sessizce onarılması için (pwa.js pushHeal)
    $pushPrev = null;
    if ($me && empty($me['sa_virtual']) && function_exists('nb_ps_ensure')) {
        try { nb_ps_ensure(); $r = one('SELECT state, platform FROM push_state WHERE user_id = ?', [(int)$me['id']]); if ($r) $pushPrev = ['state' => (string)$r['state'], 'platform' => (string)$r['platform']]; } catch (Throwable $e) { /* */ }
    }
    $data = [
        'csrf' => $_SESSION['csrf'],
        'setup_needed' => $setup,
        'me' => $me ? user_out($me) + ['list_name' => $listName, 'push_prev' => $pushPrev] : null,
        'settings' => [
            'org_name' => setting('org_name', 'Klinik Portalı'),
            'registration' => setting('registration', 'approval'),
            'brand' => brand_out(),
            // Ay sınırındaki 24 saatlik nöbet gece yarısında bölünür (birim ayarı; saat / fazla mesai hesabı) — 4.57.0
            'month_split' => setting('month_split', '0') === '1',
        ],
        'tenant' => nm_boot_tenant($me),
        'apply' => !$me && function_exists('ap_open') && ap_open(),
        'nmg_login' => !$me && function_exists('nmg_on') && nmg_on(),
        'legal' => !$me && function_exists('lg_on') && lg_on() ? ['on' => true] : null,
        'mods' => function_exists('nm_mods') ? nm_mods() : null,
        'perm' => $me && function_exists('user_perms') ? user_perms($me) : null,
        'sa' => function_exists('sa_boot') ? sa_boot() : null,
        'google_client_id' => GOOGLE_CLIENT_ID,
        'upload_max_mb' => MAX_UPLOAD_MB,
        'chunk_size' => chunk_size(),
        'mail_ready' => mail_ready(),
    ] + lists();
    // Birim bekleyen kişi (4.63.0): uygulama yerine yalnız birim değiştirme ekranı
    if (!$me && function_exists('nm_waiting_user') && ($wu = nm_waiting_user()) && function_exists('tm_state_out')) $data['waiting'] = tm_state_out($wu);
    if (!$me && !empty($_SESSION['moved_to'])) { $data['moved_to'] = (string)$_SESSION['moved_to']; unset($_SESSION['moved_to']); }
    // Birden çok birim varken giriş ekranı hiçbir birimin adını/ayarını göstermez (bağlantı ipucu yoksa)
    if (!$me && !nm_tenant_hinted()) {
        $data['settings'] = ['org_name' => 'dupcii', 'registration' => 'closed', 'brand' => brand_out_neutral()];
        $data['titles'] = []; $data['units'] = [];
    }
    if ($me) {
        $data['settings'] += [
            // Duyuru bandı: yalnız görünmesi gerekiyorsa (zaman aralığı, hedef kitle); yöneticiye ayrıca ham ayarlar
            'banner' => banner_out($me),
            'banner_cfg' => banner_can($me) ? banner_cfg() : null,
            'allow_guest' => setting('allow_guest', '0') === '1',
            'mail_ready' => mail_ready(),
            'notify_post' => mail_event_on('notify_post') || (push_ready() && event_on('notify_post')),
            'push_ready' => push_ready(),
            'notify_roster' => event_on('notify_roster'),
            'shift_codes' => shift_codes(),
        ];
        // Modüllerin açılış verisi: $GLOBALS['NM_BOOT'][] = fn(array $me): array
        foreach ($GLOBALS['NM_BOOT'] ?? [] as $fn) { try { $data = array_merge($data, (array)$fn($me)); } catch (Throwable $e) { error_log('[dupcii] boot modülü: ' . $e->getMessage()); } }
        $data['counts'] = counts_for($me);
        if (function_exists('rm_ensure')) { try { rm_ensure(); } catch (Throwable $e) { error_log('[dupcii] liste ayları: ' . $e->getMessage()); } }
        $data['rosters'] = array_map('roster_out', all('SELECT * FROM rosters ORDER BY sort, id'));
        $data['people'] = array_map(fn($r) => [
            'id' => (int)$r['id'], 'name' => $r['name'], 'avatar' => avatar_url($r),
            'title_id' => $r['title_id'] !== null ? (int)$r['title_id'] : null,
            'unit_id' => $r['unit_id'] !== null ? (int)$r['unit_id'] : null,
        ], all("SELECT id, name, title_id, unit_id, avatar FROM users WHERE status = 'active' ORDER BY name"));
    }
    out($data);
}

/** Parça boyutu: sunucunun PHP yükleme sınırının altında kalır, böylece dosya boyutu sınırsız olur. */
function chunk_size(): int
{
    $toBytes = function (string $v): int {
        $v = trim($v);
        if ($v === '' || $v === '0' || $v === '-1') return PHP_INT_MAX;
        $n = (float)$v;
        switch (strtolower(substr($v, -1))) {
            case 'g': $n *= 1024;
            // no break
            case 'm': $n *= 1024;
            // no break
            case 'k': $n *= 1024;
        }
        return $n > 0 ? (int)$n : PHP_INT_MAX;
    };
    $limit = min($toBytes((string)ini_get('upload_max_filesize')), $toBytes((string)ini_get('post_max_size')) - 65536);
    return (int)max(262144, min(8 * 1048576, $limit - 65536));
}

function a_counts(): void
{
    out(['counts' => counts_for(need_user())]);
}

function validate_password(string $pw): void
{
    if (mb_strlen($pw) < 8) fail('Şifre en az 8 karakter olmalıdır.');
}

function validate_email(string $email): string
{
    $email = mb_strtolower(trim($email));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Geçerli bir e-posta adresi girin.');
    return $email;
}

function a_setup(): void
{
    if (!nm_setup_allowed()) fail('Kurulum zaten tamamlanmış.', 409);
    $name = s('name', 120);
    $email = validate_email(s('email', 190));
    global $IN;
    $pw = (string)($IN['password'] ?? '');
    $org = s('org_name', 120);
    if (mb_strlen($name) < 3) fail('Ad soyad girin.');
    validate_password($pw);
    nm_email_guard($email);
    if ($org !== '') set_setting('org_name', $org);
    $titleId = val('SELECT id FROM titles ORDER BY sort, id LIMIT 1');
    $unitId = val('SELECT id FROM units ORDER BY sort, id LIMIT 1');
    q('INSERT INTO users (name, email, password_hash, title_id, unit_id, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [$name, $email, password_hash($pw, PASSWORD_DEFAULT), $titleId, $unitId, 'admin', 'active', now()]);
    $nid = insert_id();
    nm_dir_put($email);
    if (!nm_base_url_known()) set_setting('site_url', request_base_url()); // kurulumu yapan yöneticinin adresi
    login_user(one('SELECT * FROM users WHERE id = ?', [$nid]));
    out();
}

function a_login(): void
{
    global $IN;
    ensure_initial_admin();
    $email = mb_strtolower(s('email', 190));
    $pw = (string)($IN['password'] ?? '');
    $ip = client_ip();
    $since = time() - 900;
    q('DELETE FROM login_attempts WHERE at < ?', [time() - 86400]);
    // Kilit kişi+cihaz bazında: aynı ağdaki (hastane NAT) başkaları etkilenmesin
    $fails = (int)val('SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND email = ? AND at > ?', [$ip, $email, $since]);
    $ipFails = (int)val('SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND at > ?', [$ip, $since]);
    $acctFails = (int)val('SELECT COUNT(*) FROM login_attempts WHERE email = ? AND at > ?', [$email, $since]);
    if ($fails >= 8 || $ipFails >= 60 || $acctFails >= 30) fail('Çok fazla hatalı deneme. Lütfen 15 dakika sonra tekrar deneyin.', 429);

    $u = one('SELECT * FROM users WHERE email = ?', [$email]);
    // Hesap yoksa da aynı sürede yanıt ver (e-postanın kayıtlı olup olmadığı süreden anlaşılmasın)
    $okPw = password_verify($pw, ($u && !empty($u['password_hash'])) ? $u['password_hash'] : '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG');
    if (!$u || empty($u['password_hash']) || !$okPw) {
        q('INSERT INTO login_attempts (ip, email, at) VALUES (?, ?, ?)', [$ip, $email, time()]);
        fail('E-posta veya şifre hatalı.', 401);
    }
    // E-postası doğrulanmamış kayıt (4.65.0): bağlantı süresi geçtiyse yenisi gönderilir
    if (!empty($u['ev_hash']) && empty($u['ev_email'])) {
        if ((int)($u['ev_exp'] ?? 0) < time()) ev_send($u, false);
        fail('E-posta adresinizi doğrulamadınız. ' . $u['email'] . ' adresine gönderdiğimiz bağlantıyı açın (gelen kutusu ve gereksiz klasörüne bakın).', 403);
    }
    if ($u['status'] === 'pending') fail('Hesabınız yönetici onayı bekliyor. Onaylandığında giriş yapabilirsiniz.', 403);
    if ($u['status'] === 'waiting' && !nm_multi()) fail('Hesabınız devre dışı bırakılmış. Yöneticinizle iletişime geçin.', 403);
    if ($u['status'] !== 'active' && $u['status'] !== 'waiting') fail('Hesabınız devre dışı bırakılmış. Yöneticinizle iletişime geçin.', 403);
    if (password_needs_rehash($u['password_hash'], PASSWORD_DEFAULT)) {
        q('UPDATE users SET password_hash = ? WHERE id = ?', [password_hash($pw, PASSWORD_DEFAULT), $u['id']]);
    }
    q('DELETE FROM login_attempts WHERE email = ? AND ip = ?', [$email, $ip]);
    if (function_exists('tfa_login_gate')) tfa_login_gate($u, 'şifre'); // iki adımlı doğrulama açıksa burada kod istenir (5.9.4)
    login_user($u);
    audit($u, 'login', 'Şifre ile giriş');
    out(['must_change' => (int)($u['must_change'] ?? 0) === 1]);
}

function a_forgot(): void
{
    $email = mb_strtolower(s('email', 180));
    if (!mail_ready()) fail('E-posta gönderimi henüz ayarlanmamış. Yöneticinizden geçici şifre isteyin.', 400);
    $ip = client_ip();
    $recent = (int)val('SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND at > ?', ['reset:' . $ip, time() - 3600]);
    if ($recent >= 10) fail('Çok fazla deneme. Lütfen bir saat sonra tekrar deneyin.', 429);
    $perMail = (int)val('SELECT COUNT(*) FROM login_attempts WHERE email = ? AND at > ?', ['reset:' . $email, time() - 3600]);
    q('INSERT INTO login_attempts (ip, email, at) VALUES (?, ?, ?)', ['reset:' . $ip, 'reset:' . $email, time()]);
    $u = $perMail < 3 ? one("SELECT * FROM users WHERE email = ? AND status IN ('active', 'waiting')", [$email]) : null;
    // Sitenin adresi henüz bilinmiyorsa (APP_URL yok, yönetici hiç girmedi) bağlantı isteğin Host başlığından kurulurdu:
    // sahte Host ile sıfırlama bağlantısı başka alan adına gitmesin — sunucunun kendi adıyla eşleşmiyorsa gönderme
    if ($u && !nm_base_url_known()) {
        $h = strtolower(preg_replace('/:\d+$/', '', (string)($_SERVER['HTTP_HOST'] ?? '')));
        $sn = strtolower((string)($_SERVER['SERVER_NAME'] ?? ''));
        if ($sn === '' || $h !== $sn) $u = null;
    }
    if ($u) {
        $token = bin2hex(random_bytes(24));
        q('DELETE FROM password_resets WHERE user_id = ? OR expires < ?', [$u['id'], time()]);
        q('INSERT INTO password_resets (user_id, token_hash, expires) VALUES (?, ?, ?)', [$u['id'], hash('sha256', $token), time() + 3600]);
        mail_queue_to([$u], 'Şifre sıfırlama', 'Şifrenizi sıfırlayın',
            ['Portal şifrenizi sıfırlamak için aşağıdaki düğmeye dokunun. Bağlantı 1 saat geçerlidir.', 'Bu isteği siz yapmadıysanız bu e-postayı yok sayabilirsiniz; şifreniz değişmez.'],
            'Yeni şifre belirle', base_url() . '?reset=' . $token . nm_link_param(), 'reset', false);
    }
    // Hesabın var olup olmadığını belli etmemek için her durumda aynı yanıt
    out(['message' => 'Bu e-posta ile kayıtlı bir hesap varsa şifre sıfırlama bağlantısı gönderildi. Gelen kutunuzu (ve gereksiz klasörünü) kontrol edin.']);
}

function a_reset(): void
{
    global $IN;
    $token = s('token', 100);
    $pw = (string)($IN['password'] ?? '');
    $r = $token !== '' ? one('SELECT * FROM password_resets WHERE token_hash = ? AND used = 0 AND expires > ?', [hash('sha256', $token), time()]) : null;
    if (!$r) fail('Bağlantı geçersiz veya süresi dolmuş. Yeniden “Şifremi unuttum” deyin.', 400);
    validate_password($pw);
    $u = one("SELECT * FROM users WHERE id = ? AND status IN ('active', 'waiting')", [$r['user_id']]);
    if (!$u) fail('Hesap bulunamadı veya devre dışı.', 404);
    // Bağlantı tek kullanımlık: aynı anda iki istek gelirse yalnız biri geçer
    if (q('UPDATE password_resets SET used = 1 WHERE token_hash = ? AND used = 0', [$r['token_hash']])->rowCount() !== 1) fail('Bağlantı geçersiz veya süresi dolmuş. Yeniden “Şifremi unuttum” deyin.', 400);
    q('UPDATE users SET password_hash = ?, must_change = 0 WHERE id = ?', [password_hash($pw, PASSWORD_DEFAULT), $u['id']]);
    q('UPDATE users SET ev_hash = NULL, ev_exp = NULL WHERE id = ? AND ev_email IS NULL', [$u['id']]); // bağlantı e-postaya geldi: adres doğrulandı
    if (function_exists('c_hold_release')) { try { c_hold_release((int)$u['id'], (string)$u['email']); } catch (Throwable $e) { /* sohbet veritabanı yok */ } }
    q('UPDATE password_resets SET used = 1 WHERE user_id = ?', [$u['id']]);
    if (function_exists('us_revoke_user')) us_revoke_user((int)$u['id'], 'password'); // şifre sıfırlanınca tüm cihazlardan çıkış
    // Hesabı geri alan kişi: başkasının eklediği parmak izi / Face ID ile girişler de kapanır (4.64.0)
    q('DELETE FROM passkeys WHERE user_id = ?', [$u['id']]);
    login_user($u);
    out();
}

function a_register(): void
{
    global $IN;
    $mode = setting('registration', 'approval');
    $inv = invite_valid(s('invite', 40));
    if ($mode === 'closed' && !$inv) fail('Yeni üye kaydı şu anda kapalı. Hesap için yöneticinize başvurun.', 403);
    $name = s('name', 120);
    $email = validate_email(s('email', 190));
    $pw = (string)($IN['password'] ?? '');
    $titleId = i('title_id');
    $unitId = i('unit_id');
    if (mb_strlen($name) < 3) fail('Ad soyad girin.');
    validate_password($pw);
    if (!valid_id('titles', $titleId)) $titleId = null;
    if (!valid_id('units', $unitId)) $unitId = null;
    $ip = client_ip();
    // Davetsiz kayıt IP başına saatte 20 (hastane ağı tek IP'den çıkabilir; davetle kayıt sınırsız)
    if (!$inv) {
        if ((int)val('SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND at > ?', ['reg:' . $ip, time() - 3600]) >= 20) fail('Çok fazla kayıt denemesi. Lütfen bir saat sonra tekrar deneyin.', 429);
        q('INSERT INTO login_attempts (ip, email, at) VALUES (?, ?, ?)', ['reg:' . $ip, 'reg:', time()]);
    }
    if (one('SELECT id FROM users WHERE email = ?', [$email]) || (function_exists('nm_email_in_other_tenant') && nm_email_in_other_tenant($email)))
        fail('Bu e-posta ile kayıt yapılamıyor. Hesabınız varsa giriş yapın ya da “Şifremi unuttum” deyin; bir kişi yalnız bir birimde hesap açabilir. Birim değiştiriyorsanız mevcut hesabınızla girip Hesabım › Birim değiştir’i kullanın.', 409);
    $status = $mode === 'open' ? 'active' : 'pending';
    $role = 'member';
    if ($inv) {
        // E-postayla gönderilmiş kişisel davet yalnız o adresle kullanılır: iletilen bağlantıyla başkası o kişi olarak giremez (4.64.0)
        if ($inv['kind'] === 'personal' && !empty($inv['email']) && mb_strtolower((string)$inv['email']) !== mb_strtolower($email)) fail('Bu davet ' . $inv['email'] . ' adresi için gönderildi; hesap bu adresle açılır.', 403);
        if ($inv['kind'] === 'personal') { $name = $inv['name'] ?: $name; $titleId = $inv['title_id'] !== null ? (int)$inv['title_id'] : $titleId; }
        if ($inv['unit_id'] !== null) $unitId = (int)$inv['unit_id'];
        if ((int)$inv['auto_approve'] === 1) $status = 'active';
        $role = in_array($inv['role'], ROLES, true) ? $inv['role'] : 'member';
    }
    if (!($inv && $inv['kind'] === 'personal' && $inv['name']) && name_taken_by_user($name))
        fail('Bu ad zaten kayıtlı bir kullanıcıya ait. Hesabınız varsa giriş yapın; adınız aynıysa ikinci adınızı da yazın ya da yöneticinize başvurun.', 409);
    if ($status === 'active' && function_exists('bl_user_room') && bl_user_room()) $status = 'pending'; // paketin kişi sınırı dolu: yönetici onayına
    // Listede / isteklerde adı olan ama hesabı olmayan biri adına açılan hesap kendiliğinden açılmaz: yönetici onaylar (4.62.0)
    if ($status === 'active' && !($inv && $inv['kind'] === 'personal' && $inv['name']) && roster_name_unclaimed($name)) $status = 'pending';
    // Davetin kullanımı önce ayrılır: aynı bağlantıyla aynı anda iki kayıt sınırı aşmasın
    if ($inv && q('UPDATE invites SET uses = uses + 1 WHERE id = ? AND uses < max_uses AND revoked = 0', [$inv['id']])->rowCount() !== 1)
        fail('Bu davet bağlantısı az önce kullanıldı. Yöneticinizden yeni bağlantı isteyin.', 409);
    try {
        q('INSERT INTO users (name, email, password_hash, title_id, unit_id, role, status, created_at, notify_mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [$name, $email, password_hash($pw, PASSWORD_DEFAULT), $titleId, $unitId, $role, $status, now(), setting('default_notify_mode', 'instant')]);
    } catch (Throwable $e) {
        if ($inv) q('UPDATE invites SET uses = uses - 1 WHERE id = ? AND uses > 0', [$inv['id']]);
        throw $e;
    }
    $newId = insert_id();
    nm_dir_put($email);
    if ($inv) {
        if ($inv['kind'] === 'personal') q('UPDATE invites SET used_by = ? WHERE id = ?', [$newId, $inv['id']]);
        audit(['id' => $newId, 'name' => $name], 'invite.use', $name, $inv['kind'] === 'personal' ? 'Kişisel davet' : 'QR davet');
    }
    // E-posta sahipliği (4.65.0): kişiye özel davet dışında kayıt, adrese giden bağlantı açılınca geçerli olur.
    // Başkasının e-postasıyla hesap açılıp onun adına giriş yapılamaz.
    if (mail_ready() && !($inv && $inv['kind'] === 'personal')) {
        ev_send(one('SELECT * FROM users WHERE id = ?', [$newId]), false);
        out(['pending' => $status !== 'active', 'verify' => true, 'email' => $email]);
    }
    if ($status === 'active') {
        login_user(one('SELECT * FROM users WHERE id = ?', [$newId]));
        out(['pending' => false]);
    }
    notify_pending_user(['name' => $name, 'email' => $email]);
    out(['pending' => true]);
}

/* ---------------- E-posta doğrulaması (4.65.0) ---------------- */

/** Doğrulama bağlantısı gönder: yeni kayıt ($u['email']) ya da e-posta değişikliği ($newEmail) */
function ev_send(array $u, bool $change, string $newEmail = ''): void
{
    $tok = bin2hex(random_bytes(24));
    q('UPDATE users SET ev_hash = ?, ev_exp = ?, ev_email = ? WHERE id = ?', [hash('sha256', $tok), time() + 48 * 3600, $change ? $newEmail : null, (int)$u['id']]);
    $to = ['id' => (int)$u['id'], 'name' => (string)$u['name'], 'email' => $change ? $newEmail : (string)$u['email']];
    mail_queue_to([$to], $change ? 'Yeni e-posta adresinizi doğrulayın' : 'E-posta adresinizi doğrulayın', $change ? 'E-posta değişikliği' : 'Hoş geldiniz, ' . $u['name'],
        [$change ? 'Portal hesabınızın e-posta adresini bu adresle değiştirmek istediniz. Değişiklik, aşağıdaki bağlantıyı açınca geçerli olur.' : 'Hesabınızı etkinleştirmek için aşağıdaki bağlantıyı açın. Bağlantı 48 saat geçerlidir.',
         'Bu isteği siz yapmadıysanız bu e-postayı dikkate almayın; hesap bu adresle açılmaz.'],
        'E-postamı doğrula', base_url() . '?eposta=' . $tok . nm_link_param(), 'credentials', false);
}

function a_verify_email(): void
{
    $tok = preg_replace('/[^a-f0-9]/', '', s('token', 100));
    $u = $tok !== '' ? one('SELECT * FROM users WHERE ev_hash = ? AND ev_exp > ?', [hash('sha256', $tok), time()]) : null;
    if (!$u) fail('Doğrulama bağlantısı geçersiz ya da süresi dolmuş. Giriş yapmayı deneyin; gerekirse yeni bağlantı gönderilir.', 400);
    if (!empty($u['ev_email'])) {
        // E-posta değişikliği: yeni adres hâlâ boşta mı
        $new = (string)$u['ev_email'];
        if (one('SELECT id FROM users WHERE email = ? AND id <> ?', [$new, $u['id']]) || (function_exists('nm_email_in_other_tenant') && nm_email_in_other_tenant($new))) fail('Bu e-posta artık başka bir hesapta kullanılıyor.', 409);
        q('UPDATE users SET email = ?, ev_hash = NULL, ev_exp = NULL, ev_email = NULL WHERE id = ?', [$new, $u['id']]);
        q('UPDATE password_resets SET used = 1 WHERE user_id = ?', [$u['id']]);
        nm_dir_del((string)$u['email']); nm_dir_put($new);
        if (mail_ready()) mail_queue_to([['id' => (int)$u['id'], 'name' => (string)$u['name'], 'email' => (string)$u['email']]], 'E-posta adresiniz değiştirildi', 'E-posta adresiniz değiştirildi',
            ['Hesabınızın e-posta adresi ' . $new . ' olarak değiştirildi.', 'Bu değişikliği siz yapmadıysanız hemen yöneticinize haber verin.'], null, null, 'credentials', false);
        audit(['id' => (int)$u['id'], 'name' => $u['name']], 'user.email', $u['name'], 'Yeni adres doğrulandı');
        out(['changed' => true, 'email' => $new]);
    }
    q('UPDATE users SET ev_hash = NULL, ev_exp = NULL WHERE id = ?', [$u['id']]);
    if ($u['status'] === 'active') { login_user(one('SELECT * FROM users WHERE id = ?', [$u['id']])); out(['pending' => false]); }
    if ($u['status'] === 'pending') notify_pending_user(['name' => $u['name'], 'email' => $u['email']]);
    out(['pending' => true]);
}

function a_google(): void
{
    if (GOOGLE_CLIENT_ID === '') fail('Google ile giriş etkin değil.', 400);
    $cred = s('credential', 4096);
    if ($cred === '') fail('Google doğrulaması alınamadı.');
    $url = 'https://oauth2.googleapis.com/tokeninfo?id_token=' . rawurlencode($cred);
    $raw = false;
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10]);
        $raw = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($code !== 200) $raw = false;
    } else {
        $raw = @file_get_contents($url, false, stream_context_create(['http' => ['timeout' => 10]]));
    }
    $info = $raw ? json_decode((string)$raw, true) : null;
    if (!is_array($info) || ($info['aud'] ?? '') !== GOOGLE_CLIENT_ID
        || !in_array($info['iss'] ?? '', ['accounts.google.com', 'https://accounts.google.com'], true)
        || (int)($info['exp'] ?? 0) < time()
        || !in_array($info['email_verified'] ?? '', ['true', true], true)) {
        fail('Google hesabı doğrulanamadı.', 401);
    }
    $sub = (string)$info['sub'];
    $email = mb_strtolower((string)$info['email']);
    if (($gt = nm_dir_find($email)) !== null) nm_tenant_use($gt);
    elseif (!nm_tenant_hinted()) fail('Bu Google hesabıyla kayıtlı bir üye yok. Kayıt için biriminizin davet bağlantısını veya QR kodunu kullanın.', 403);
    $u = one('SELECT * FROM users WHERE google_sub = ?', [$sub]);
    if (!$u && ($byMail = one('SELECT * FROM users WHERE email = ?', [$email]))) {
        // Şifreli hesap Google'a kendiliğinden bağlanmasın (başkası o e-postayla önceden hesap açmış olabilir)
        if (!empty($byMail['password_hash'])) fail('Bu e-postayla şifreli bir hesap var. Lütfen e-posta ve şifrenizle giriş yapın.', 409);
        // Hesap başka bir Google hesabına bağlıysa, aynı e-postayı taşıyan farklı Google hesabı giremez (4.64.0)
        if (!empty($byMail['google_sub']) && !hash_equals((string)$byMail['google_sub'], $sub)) fail('Bu hesap başka bir Google hesabına bağlı. E-posta ve şifrenizle ya da “Şifremi unuttum” ile girin.', 409);
        $u = $byMail;
    }
    if (!$u) {
        $mode = setting('registration', 'approval');
        if ($mode === 'closed') fail('Bu Google hesabıyla kayıtlı bir üye yok ve yeni kayıt kapalı.', 403);
        $status = $mode === 'open' ? 'active' : 'pending';
        if ($status === 'active' && function_exists('bl_user_room') && bl_user_room()) $status = 'pending'; // paketin kişi sınırı dolu
        $name = mb_substr((string)($info['name'] ?? explode('@', $email)[0]), 0, 120);
        if ($status === 'active' && (name_taken_by_user($name) || roster_name_unclaimed($name))) $status = 'pending'; // aynı adlı hesap ya da listedeki hesapsız kişi: yönetici baksın
        q('INSERT INTO users (name, email, google_sub, role, status, created_at, notify_mode) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [$name, $email, $sub, 'member', $status, now(), default_notify_mode()]);
        $u = one('SELECT * FROM users WHERE id = ?', [insert_id()]);
        nm_dir_put($email);
        if ($status === 'pending') notify_pending_user(['name' => $name, 'email' => $email]);
    } elseif (empty($u['google_sub'])) {
        q('UPDATE users SET google_sub = ? WHERE id = ?', [$sub, $u['id']]);
    }
    if ($u['status'] === 'pending') out(['pending' => true]);
    if ($u['status'] !== 'active' && !($u['status'] === 'waiting' && nm_multi())) fail('Hesabınız devre dışı bırakılmış.', 403);
    $_SESSION['g_mail'] = $email; // bu oturumda Google'ın doğruladığı adres (NöbetMatik'e “e-posta kanıtlı” bilgisi; 5.13.0)
    if (function_exists('tfa_login_gate')) tfa_login_gate($u, 'google');
    login_user($u);
    out(['pending' => false]);
}

function a_logout(): void
{
    if (function_exists('pr_clear') && ($lu = current_user()) && empty($lu['sa_virtual'])) pr_clear((int)$lu['id']);
    if (function_exists('us_end')) us_end();
    $_SESSION = [];
    unset($GLOBALS['NM_T']);
    session_regenerate_id(true);
    $_SESSION['csrf'] = bin2hex(random_bytes(24));
    out(['csrf' => $_SESSION['csrf']]);
}

/** Nöbetler ada göre eşleştiği için bir ad iki hesapta olamaz: bu ad başka bir (etkin / bekleyen) kullanıcıya mı ait? */
function name_taken_by_user(string $name, int $exceptId = 0): bool
{
    if (function_exists('nl_bound_to_other') && nl_bound_to_other($name, $exceptId)) return true;
    foreach (all("SELECT id, name FROM users WHERE status IN ('active', 'pending') AND id <> ?", [$exceptId]) as $o) {
        if (names_match((string)$o['name'], $name)) return true;
    }
    return false;
}

/** Ad nöbet listesinde ya da istek kayıtlarında var ve henüz bir hesaba ait değil mi (kayıtta kimliğe bürünmeye karşı) */
function roster_name_unclaimed(string $name): bool
{
    $names = array_column(all('SELECT DISTINCT name FROM roster_shifts'), 'name');
    foreach (all('SELECT DISTINCT name FROM shift_requests WHERE user_id IS NULL') as $r) $names[] = $r['name'];
    foreach ($names as $n) if (names_match((string)$n, $name)) return true;
    return false;
}

/** Kişi kendi unvanını değiştiremez mi: üyede unvan bir kez belirlendiyse kilitlidir */
function title_locked(array $u): bool
{
    if (($u['role'] ?? '') === 'admin' || is_staff_mgr($u)) return false;
    return !empty($u['title_id']) && valid_id('titles', (int)$u['title_id']);
}

function a_me_update(): void
{
    $me = need_user();
    global $IN;
    $only = !array_key_exists('name', $IN);
    if (array_key_exists('email_notify', $IN)) {
        q('UPDATE users SET email_notify = ?, notify_mode = ? WHERE id = ?', [b('email_notify') ? 1 : 0, b('email_notify') ? 'instant' : 'off', $me['id']]);
    }
    if (array_key_exists('notify_mode', $IN)) {
        $mode = in_array(s('notify_mode', 10), ['instant', 'digest', 'off'], true) ? s('notify_mode', 10) : 'instant';
        q('UPDATE users SET notify_mode = ?, email_notify = ? WHERE id = ?', [$mode, $mode === 'off' ? 0 : 1, $me['id']]);
    }
    if (array_key_exists('push_on', $IN)) q('UPDATE users SET push_on = ? WHERE id = ?', [b('push_on') ? 1 : 0, $me['id']]);
    if (array_key_exists('phone', $IN) || array_key_exists('extension', $IN)) {
        $rawPhone = trim(s('phone', 30));
        $phone = trim((string)preg_replace('/[^0-9+ ()-]/', '', $rawPhone));
        if ($rawPhone !== '' && (preg_match('/\p{L}/u', $rawPhone) || strlen((string)preg_replace('/\D/', '', $phone)) < 7)) fail('Telefon numarası geçersiz. Örnek: 0532 123 45 67');
        $ext = preg_replace('/[^0-9A-Za-z -]/', '', s('extension', 12));
        q('UPDATE users SET phone = ?, extension = ? WHERE id = ?', [$phone ?: null, $ext ?: null, $me['id']]);
    }
    if (array_key_exists('title_id', $IN)) {
        $tid = (int)i('title_id');
        $tid = $tid && valid_id('titles', $tid) ? $tid : null;
        // Unvanı kişi yalnız bir kez seçer; sonra sorumlusu ya da yöneticisi değiştirir (5.16.0, staff.title)
        if ($tid !== ($me['title_id'] !== null ? (int)$me['title_id'] : null)) {
            if (title_locked($me)) fail('Unvanınız kayıtlı. Değişiklik için sorumlunuza başvurun.', 403);
            q('UPDATE users SET title_id = ? WHERE id = ?', [$tid, $me['id']]);
            audit($me, 'user.title', (string)$me['name'], (string)val('SELECT name FROM titles WHERE id = ?', [(int)$tid]) . ' (kendisi)');
        }
    }
    if ($only) out();
    $name = s('name', 120);
    if (mb_strlen($name) < 3) fail('Ad soyad en az 3 karakter olmalıdır.');
    if ($name !== (string)$me['name']) {
        if (function_exists('nl_links_of') && ($bl = nl_links_of((int)$me['id']))) fail('Adınız nöbet listesindeki “' . $bl[0]['name'] . '” adına bağlı. Listedeki adınız düzeltilirse hesabınız da güncellenir; değişiklik için yöneticinize başvurun.', 409);
        // Nöbetler ada göre eşleştiği için başka bir kişinin adı alınamaz
        if (name_taken_by_user($name, (int)$me['id'])) fail('Bu ad başka bir kullanıcıya ait. Adınız farklıysa yöneticinize başvurun.');
        // Hesabı olmayan birinin nöbet listesindeki / istek kayıtlarındaki adı da alınamaz (o kişinin nöbetleri ve istekleri bu hesaba geçerdi)
        if ($me['role'] !== 'admin') {
            $names = array_column(all('SELECT DISTINCT name FROM roster_shifts'), 'name');
            foreach (all('SELECT DISTINCT name FROM shift_requests WHERE user_id IS NULL OR user_id <> ?', [$me['id']]) as $r) $names[] = $r['name'];
            foreach ($names as $n) {
                if (names_match((string)$n, $name) && !names_match((string)$n, (string)$me['name'])) fail('Bu ad nöbet listesinde başka bir kişiye ait. Adınız listede farklı yazılmışsa yöneticiniz düzeltebilir.');
            }
        }
        q('UPDATE users SET name = ? WHERE id = ?', [$name, $me['id']]);
        audit($me, 'user.edit', $me['name'] . ' → ' . $name, 'Ad değişikliği (kendisi)');
    }
    out();
}

function a_me_password(): void
{
    global $IN;
    $me = need_user();
    $cur = (string)($IN['current'] ?? '');
    $new = (string)($IN['password'] ?? '');
    $forced = (int)($me['must_change'] ?? 0) === 1;
    if (!$forced && !empty($me['password_hash']) && !password_verify($cur, $me['password_hash'])) fail('Mevcut şifre hatalı.');
    // Şifresiz (Google ile açılmış) hesapta ilk şifre: oturum yeni açılmış olmalı (çalınmış eski bir oturumla şifre konamasın)
    if (!$forced && empty($me['password_hash']) && time() - (int)($_SESSION['login_at'] ?? 0) > 900) fail('Güvenlik için çıkış yapıp yeniden giriş yapın; sonra şifrenizi belirleyin.', 403);
    validate_password($new);
    if (!empty($me['password_hash']) && password_verify($new, $me['password_hash'])) fail($forced ? 'Yeni şifre geçici şifreden farklı olmalıdır.' : 'Yeni şifre mevcut şifrenizden farklı olmalıdır.');
    q('UPDATE users SET password_hash = ?, must_change = 0 WHERE id = ?', [password_hash($new, PASSWORD_DEFAULT), $me['id']]);
    q('UPDATE password_resets SET used = 1 WHERE user_id = ?', [$me['id']]);
    if (function_exists('us_revoke_user')) us_revoke_user((int)$me['id'], 'password', true); // diğer cihazlardaki oturumlar kapanır
    out();
}

/* ------------------------------------------------------------------ */
/* İçerikler                                                           */
/* ------------------------------------------------------------------ */

function a_posts_list(): void
{
    $me = need_user();
    $filter = s('filter', 20) ?: 'all';
    $cat = i('category_id');
    $term = s('q', 100);
    $offset = max(0, (int)i('offset'));
    $limit = 20;

    $p = [':me1' => $me['id'], ':me2' => $me['id'], ':me3' => $me['id']];
    $where = [];
    if ($filter === 'mine') {
        $p[':author'] = $me['id'];
        $where[] = 'p.author_id = :author';
    } elseif ($filter === 'pending') {
        if (!is_post_manager($me)) fail('Bu işlem için yetkiniz yok. Gerekirse birim yöneticinize başvurun.', 403);
        $where[] = "p.status = 'pending'";
    } else {
        $where[] = "p.status = 'published'";
        $where[] = vis_sql($me, $p);
        if ($filter === 'unread') $where[] = 'v.user_id IS NULL';
        if ($filter === 'todo') $where[] = 'p.required = 1 AND mk.user_id IS NULL';
        if ($filter === 'saved') $where[] = 'sv.user_id IS NOT NULL';
    }
    if ($cat) {
        $p[':cat'] = $cat;
        $where[] = 'p.category_id = :cat';
    }
    if ($term !== '') {
        $p[':q1'] = like_pattern($term);
        $p[':q2'] = $p[':q1'];
        $p[':q3'] = $p[':q1'];
        $where[] = '(' . like_expr('p.title') . ' LIKE :q1 OR ' . like_expr('p.body') . ' LIKE :q2 OR EXISTS (SELECT 1 FROM attachments ax WHERE ax.post_id = p.id AND ' . like_expr('ax.text_content') . ' LIKE :q3))';
    }
    $order = ($filter === 'all' && $term === '') ? 'p.pinned DESC, ' : '';
    $sql = POST_SELECT . ' WHERE ' . implode(' AND ', $where)
        . " ORDER BY {$order}COALESCE(p.published_at, p.created_at) DESC, p.id DESC LIMIT " . ($limit + 1) . " OFFSET $offset";
    $rows = all($sql, $p);
    $more = count($rows) > $limit;
    $aud = audience_counts();
    $items = array_map(fn($r) => post_out($r, $aud), array_slice($rows, 0, $limit));
    if ($term !== '') foreach ($items as &$it) $it['match'] = search_snippet($it['id'], $term);
    unset($it);
    out(['items' => $items, 'has_more' => $more]);
}

/** Arama sonucunda kelimenin geçtiği yer: içerik metni veya ekli belge */
function search_snippet(int $postId, string $term): ?array
{
    $t = tr_fold($term);
    $cut = function (string $text) use ($t): ?string {
        $low = tr_fold($text);
        $pos = mb_strpos($low, $t);
        if ($pos === false) return null;
        $start = max(0, $pos - 70);
        return ($start > 0 ? '…' : '') . trim(mb_substr(preg_replace('/\s+/u', ' ', $text), $start, 170)) . '…';
    };
    $body = (string)val('SELECT body FROM posts WHERE id = ?', [$postId]);
    if (($x = $cut($body)) !== null && mb_stripos(tr_fold((string)val('SELECT title FROM posts WHERE id = ?', [$postId])), $t) === false) return ['where' => 'body', 'text' => $x];
    foreach (all('SELECT orig_name, text_content FROM attachments WHERE post_id = ? AND text_content IS NOT NULL', [$postId]) as $a) {
        if (($x = $cut((string)$a['text_content'])) !== null) return ['where' => 'file', 'file' => $a['orig_name'], 'text' => $x];
    }
    return null;
}

function load_post(int $id, array $me): array
{
    $r = one(POST_SELECT . ' WHERE p.id = :id', [':me1' => $me['id'], ':me2' => $me['id'], ':me3' => $me['id'], ':id' => $id]);
    if (!$r || !can_view_post($me, $r)) fail('İçerik bulunamadı veya erişim yetkiniz yok.', 404);
    return $r;
}

function a_posts_get(): void
{
    $me = need_user();
    $id = (int)i('id');
    $r = load_post($id, $me);
    if ($r['status'] === 'published' && !$r['viewed']) {
        if (!one('SELECT post_id FROM views WHERE post_id = ? AND user_id = ?', [$id, $me['id']])) {
            q('INSERT INTO views (post_id, user_id) VALUES (?, ?)', [$id, $me['id']]);
        }
        $r['viewed'] = 1;
    }
    $post = post_out($r, audience_counts());
    $post['body'] = $r['body'];
    $post['attachments'] = attachments_for($id);
    $canManage = is_post_manager($me) || (int)$r['author_id'] === (int)$me['id'];
    $post['share'] = $canManage && setting('allow_guest', '0') === '1' && $r['share_token'] && (!$r['share_expires'] || $r['share_expires'] > now())
        ? ['token' => $r['share_token'], 'expires' => $r['share_expires']] : null;
    if ($canManage && $r['required'] && $r['status'] === 'published') {
        $readers = all('SELECT u.id, u.name, u.title_id, k.created_at AS at FROM acks k JOIN users u ON u.id = k.user_id WHERE k.post_id = ? ORDER BY k.created_at DESC', [$id]);
        $ap = [':pid' => $id];
        $unitCond = '';
        if ($r['unit_id'] !== null) {
            $unitCond = ' AND u.unit_id = :unit';
            $ap[':unit'] = (int)$r['unit_id'];
        }
        $missing = all("SELECT u.id, u.name, u.title_id FROM users u WHERE u.status = 'active'$unitCond
            AND NOT EXISTS (SELECT 1 FROM acks k WHERE k.post_id = :pid AND k.user_id = u.id) ORDER BY u.name", $ap);
        $post['readers'] = array_map(fn($x) => ['id' => (int)$x['id'], 'name' => $x['name'], 'title_id' => $x['title_id'] !== null ? (int)$x['title_id'] : null, 'at' => $x['at'] ?? null], $readers);
        $post['missing'] = array_map(fn($x) => ['id' => (int)$x['id'], 'name' => $x['name'], 'title_id' => $x['title_id'] !== null ? (int)$x['title_id'] : null], $missing);
    }
    out(['post' => $post]);
}

function a_posts_save(): void
{
    $me = need_user();
    $id = i('id');
    $title = s('title', 200);
    $body = s('body', 20000);
    $catId = i('category_id');
    $unitId = i('unit_id');
    $required = b('required');
    $pinned = b('pinned');
    $review = s('review_at', 10);
    if ($review !== '' && !valid_ymd($review)) fail('Geçerlilik tarihi hatalı.');
    $review = $review !== '' ? $review : null;
    if (mb_strlen($title) < 3) fail('Başlık en az 3 karakter olmalıdır.');
    if ($body === '') fail('İçerik metni boş olamaz.');
    if (!valid_id('categories', $catId)) fail('Geçerli bir bölüm seçin.');
    if ($unitId !== null && !valid_id('units', $unitId)) $unitId = null;
    // İçerik ekleme rol yetkisi (4.62.0): Yönetir yayımlar, Kullanır onaya gönderir, Kapalı ekleyemez (üyelerin başlangıcı)
    $ip = function_exists('user_perm') ? user_perm($me, 'icerik') : 'use';
    $pub = is_post_manager($me);
    if (!$pub && $ip === 'off') fail('İçerik ekleme yetkiniz yok. Birim yöneticiniz rolünüze bu yetkiyi verebilir.', 403);
    if (!$pub) $pinned = false;

    if ($id) {
        $post = one('SELECT * FROM posts WHERE id = ?', [$id]);
        if (!$post) fail('İçerik bulunamadı.', 404);
        $own = (int)$post['author_id'] === (int)$me['id'];
        if (!$pub && !($own && $post['status'] !== 'published')) fail('Bu içeriği düzenleme yetkiniz yok.', 403);
        $status = $post['status'];
        $publishedAt = $post['published_at'];
        if (!$pub) $status = 'pending';
        if (!$pub && $post['status'] === 'rejected') $publishedAt = null;
        if (!$pub) $pinned = (bool)$post['pinned'];
        q('UPDATE posts SET title = ?, body = ?, category_id = ?, unit_id = ?, required = ?, pinned = ?, status = ?, reject_reason = NULL, published_at = ?, updated_at = ? WHERE id = ?',
            [$title, $body, $catId, $unitId, (int)$required, (int)$pinned, $status, $publishedAt, now(), $id]);
        if (!$pub && $post['status'] !== 'pending') notify_pending_post((int)$id);
        q('UPDATE posts SET review_at = ?, review_notified = CASE WHEN review_at = ? THEN review_notified ELSE NULL END WHERE id = ?', [$review, $review, $id]);
        audit($me, 'post.edit', $title);
    } else {
        $status = $pub ? 'published' : 'pending';
        q('INSERT INTO posts (title, body, category_id, unit_id, author_id, status, pinned, required, created_at, updated_at, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [$title, $body, $catId, $unitId, $me['id'], $status, (int)$pinned, (int)$required, now(), now(), $pub ? now() : null]);
        $id = insert_id();
        if ($review) q('UPDATE posts SET review_at = ? WHERE id = ?', [$review, $id]);
        audit($me, $pub ? 'post.publish' : 'post.submit', $title);
        // Yazar kendi içeriğini okumuş sayılır
        q('INSERT INTO views (post_id, user_id) VALUES (?, ?)', [$id, $me['id']]);
        $created = true;
    }

    foreach (arr('remove_attachment_ids') as $aid) {
        $a = one('SELECT * FROM attachments WHERE id = ? AND post_id = ?', [(int)$aid, $id]);
        if ($a) {
            @unlink(nm_upload_dir() . '/' . $a['stored_name']);
            q('DELETE FROM attachments WHERE id = ?', [$a['id']]);
        }
    }
    foreach (arr('attachment_ids') as $aid) {
        q('UPDATE attachments SET post_id = ? WHERE id = ? AND user_id = ? AND post_id IS NULL AND roster_id IS NULL', [$id, (int)$aid, $me['id']]);
    }
    $mailed = 0;
    if (!empty($created)) {
        global $IN;
        if ($status === 'published' && (!array_key_exists('notify', $IN) || b('notify'))) $mailed = notify_post_published((int)$id, (int)$me['id']);
        if ($status === 'pending') notify_pending_post((int)$id);
    }
    out(['id' => $id, 'status' => $status, 'mailed' => $mailed]);
}

function delete_post_files(int $id): void
{
    foreach (all('SELECT stored_name FROM attachments WHERE post_id = ?', [$id]) as $a) {
        @unlink(nm_upload_dir() . '/' . $a['stored_name']);
    }
    q('DELETE FROM attachments WHERE post_id = ?', [$id]);
}

function a_posts_delete(): void
{
    $me = need_user();
    $id = (int)i('id');
    $post = one('SELECT * FROM posts WHERE id = ?', [$id]);
    if (!$post) fail('İçerik bulunamadı.', 404);
    $own = (int)$post['author_id'] === (int)$me['id'];
    if (!is_post_manager($me) && !($own && $post['status'] !== 'published')) fail('Bu içeriği silme yetkiniz yok.', 403);
    delete_post_files($id);
    foreach (['acks', 'views', 'saves'] as $t) q("DELETE FROM $t WHERE post_id = ?", [$id]);
    q('DELETE FROM posts WHERE id = ?', [$id]);
    audit($me, 'post.delete', $post['title']);
    out();
}

function a_posts_approve(): void
{
    $me = need_publisher();
    $id = (int)i('id');
    $post = one("SELECT * FROM posts WHERE id = ? AND status = 'pending'", [$id]);
    if (!$post) fail('Onay bekleyen içerik bulunamadı.', 404);
    // Aynı anda iki onay (çift dokunuş / iki sorumlu) iki bildirim dalgası göndermesin; onaylayana “yeni duyuru” gitmez (4.66.13)
    if (q("UPDATE posts SET status = 'published', reject_reason = NULL, published_at = ?, updated_at = ? WHERE id = ? AND status = 'pending'", [now(), now(), $id])->rowCount() !== 1) fail('Bu içerik az önce onaylandı ya da değişti.', 409);
    audit($me, 'post.approve', $post['title']);
    $mailed = notify_post_published($id, (int)$me['id']);
    out(['mailed' => $mailed]);
}

function a_posts_reject(): void
{
    need_publisher();
    $id = (int)i('id');
    $reason = s('reason', 255);
    $post = one("SELECT * FROM posts WHERE id = ? AND status = 'pending'", [$id]);
    if (!$post) fail('Onay bekleyen içerik bulunamadı.', 404);
    q("UPDATE posts SET status = 'rejected', reject_reason = ?, updated_at = ? WHERE id = ?", [$reason !== '' ? $reason : null, now(), $id]);
    audit(current_user(), 'post.reject', $post['title'], $reason);
    // Gönderen öğrensin: içeriği geri çevrildi (sebebiyle)
    if ($post['author_id'] && (int)$post['author_id'] !== (int)(current_user()['id'] ?? 0)) {
        try { notify_users(active_users_sql('AND id = ' . (int)$post['author_id']), 'post_rejected', 'İçeriğiniz yayımlanmadı: ' . $post['title'], $reason !== '' ? 'Sebep: ' . $reason : 'Düzenleyip yeniden gönderebilirsiniz.', '#/p/' . $id); } catch (Throwable $e) { error_log('[dupcii] red bildirimi: ' . $e->getMessage()); }
    }
    out();
}

function a_posts_pin(): void
{
    need_publisher();
    q('UPDATE posts SET pinned = ? WHERE id = ?', [(int)b('pinned'), (int)i('id')]);
    out();
}

function a_posts_ack(): void
{
    $me = need_user();
    $id = (int)i('id');
    $r = load_post($id, $me);
    if ($r['status'] !== 'published') fail('Yayımlanmamış içerik onaylanamaz.');
    if (!one('SELECT post_id FROM acks WHERE post_id = ? AND user_id = ?', [$id, $me['id']])) {
        q('INSERT INTO acks (post_id, user_id, created_at) VALUES (?, ?, ?)', [$id, $me['id'], now()]);
    }
    out(['ack_count' => (int)val('SELECT COUNT(*) FROM acks WHERE post_id = ?', [$id])]);
}

function a_posts_bookmark(): void
{
    $me = need_user();
    $id = (int)i('id');
    load_post($id, $me);
    if (b('saved')) {
        if (!one('SELECT post_id FROM saves WHERE post_id = ? AND user_id = ?', [$id, $me['id']])) {
            q('INSERT INTO saves (post_id, user_id) VALUES (?, ?)', [$id, $me['id']]);
        }
    } else {
        q('DELETE FROM saves WHERE post_id = ? AND user_id = ?', [$id, $me['id']]);
    }
    out();
}

function a_posts_remind(): void
{
    $me = need_user();
    $id = (int)i('id');
    $p = one('SELECT * FROM posts WHERE id = ?', [$id]);
    if (!$p || $p['status'] !== 'published' || !(int)$p['required']) fail('Yalnızca yayımlanmış zorunlu okumalar için hatırlatma gönderilebilir.');
    if (!is_post_manager($me) && (int)$p['author_id'] !== (int)$me['id']) fail('Hatırlatma gönderme yetkiniz yok.', 403);
    $last = (int)setting('remind_' . $id, '0');
    if ($last > time() - 600) fail('Bu içerik için az önce hatırlatma gönderildi. Lütfen birkaç dakika sonra tekrar deneyin.', 429);
    $params = [':pid' => $id];
    $unitCond = '';
    if ($p['unit_id'] !== null) { $unitCond = ' AND u.unit_id = :unit'; $params[':unit'] = (int)$p['unit_id']; }
    $missing = all("SELECT u.id, u.name, u.email, u.email_notify, u.notify_mode, u.push_on FROM users u WHERE u.status = 'active'$unitCond AND u.id <> :author AND NOT EXISTS (SELECT 1 FROM acks k WHERE k.post_id = :pid AND k.user_id = u.id)", $params + [':author' => (int)$p['author_id']]); // paylaşana hatırlatma gitmez (4.66.13)
    if (!$missing) fail('Herkes okumuş, hatırlatılacak kimse yok.');
    // Uygulama içi + telefon bildirimi herkese; e-posta yalnız bildirimleri kapatmamış olanlara
    $n = notify_users($missing, 'remind', 'Hatırlatma: ' . $p['title'], 'Zorunlu okuma henüz onaylanmadı. Lütfen okuyup “Okudum, anladım” ile onaylayın.', '#/p/' . $id, [
        'subject' => 'Hatırlatma: ' . $p['title'], 'heading' => 'Okumanızı bekleyen bir içerik var',
        'lines' => ['“' . $p['title'] . '” zorunlu okuma olarak paylaşıldı ve henüz onayınızı almadık. Lütfen okuyup “Okudum, anladım” ile onaylayın.'],
        'button' => 'Şimdi oku',
    ], 'notoff');
    set_setting('remind_' . $id, (string)time());
    out(['sent' => $n, 'notified' => count($missing)]);
}

function a_posts_share(): void
{
    $me = need_user();
    if (setting('allow_guest', '0') !== '1') fail('Misafir bağlantıları yönetici tarafından kapatıldı.', 403);
    $id = (int)i('id');
    $post = one('SELECT * FROM posts WHERE id = ?', [$id]);
    if (!$post || $post['status'] !== 'published') fail('Yalnızca yayımlanmış içerikler paylaşılabilir.');
    if (!is_post_manager($me) && (int)$post['author_id'] !== (int)$me['id']) fail('Paylaşım bağlantısı oluşturma yetkiniz yok.', 403);
    $days = (int)i('days');
    if ($days <= 0) {
        q('UPDATE posts SET share_token = NULL, share_expires = NULL WHERE id = ?', [$id]);
        out(['share' => null]);
    }
    $days = min($days, 365);
    $token = random_token(12);
    $expires = date('Y-m-d H:i:s', time() + $days * 86400);
    q('UPDATE posts SET share_token = ?, share_expires = ? WHERE id = ?', [$token, $expires, $id]);
    out(['share' => ['token' => $token, 'expires' => $expires]]);
}

function a_guest_get(): void
{
    $token = s('token', 40);
    if (setting('allow_guest', '0') !== '1') fail('Bu içerik yalnızca üyelere açıktır. Görmek için giriş yapın.', 403);
    $r = $token === '' ? null : one("SELECT p.*, u.name AS author_name, u.title_id AS author_title_id FROM posts p LEFT JOIN users u ON u.id = p.author_id WHERE p.share_token = ? AND p.status = 'published'", [$token]);
    if (!$r || ($r['share_expires'] && $r['share_expires'] < now())) {
        fail('Bu paylaşım bağlantısı geçersiz veya süresi dolmuş.', 404);
    }
    $post = post_out($r, [0, []]);
    $post['body'] = $r['body'];
    $post['attachments'] = attachments_for((int)$r['id'], $token);
    $post['share_expires'] = $r['share_expires'];
    $cat = one('SELECT name, icon, color FROM categories WHERE id = ?', [$r['category_id']]);
    $title = one('SELECT name FROM titles WHERE id = ?', [$r['author_title_id']]);
    out([
        'post' => $post,
        'category' => $cat,
        'author_title' => $title['name'] ?? null,
        'org_name' => setting('org_name', 'Klinik Portalı'),
    ]);
}

/* ------------------------------------------------------------------ */
/* Dosyalar                                                            */
/* ------------------------------------------------------------------ */

function mime_for(string $name): string
{
    $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
    return MIME_MAP[$ext] ?? 'application/octet-stream';
}

function upload_dir(): string
{
    $dir = nm_upload_dir();
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    return $dir;
}

/** Kişinin bugün yüklediği bayt (settings: upq_<id> = "Y-m-d|bayt") */
function upload_quota_used(int $uid): int
{
    $v = (string)(val('SELECT v FROM settings WHERE k = ?', ['upq_' . $uid]) ?? '');
    [$d, $n] = array_pad(explode('|', $v, 2), 2, '0');
    return $d === date('Y-m-d') ? (int)$n : 0;
}

function upload_quota_add(int $uid, int $bytes): void
{
    try { set_setting('upq_' . $uid, date('Y-m-d') . '|' . (upload_quota_used($uid) + max(0, $bytes))); } catch (Throwable $e) { /* sayaç yazılamazsa yükleme engellenmez */ }
}

function a_upload_init(): void
{
    need_user();
    global $IN;
    $name = mb_substr(basename(str_replace('\\', '/', s('name', 255))), 0, 200);
    $size = isset($IN['size']) && is_numeric($IN['size']) ? (int)$IN['size'] : -1;
    if ($name === '' || $size < 0) fail('Dosya bilgisi eksik.');
    if (MAX_UPLOAD_MB > 0 && $size > MAX_UPLOAD_MB * 1048576) fail('Dosya çok büyük. En fazla ' . MAX_UPLOAD_MB . ' MB yükleyebilirsiniz.');
    // Tek kişi sunucunun diskini dolduramasın (tüm birimler aynı diski kullanır)
    $me = current_user();
    // Günlük toplam ayrı sayaçta tutulur (sohbete gönderilen dosyanın eki silinse de sayılır — 4.55.0)
    $loose = upload_quota_used((int)$me['id']);
    if ($loose + $size > 2048 * 1048576) fail('Bugün çok fazla dosya yüklediniz (2 GB sınırı). Yarın tekrar deneyin ya da yöneticinize başvurun.', 429);
    $dir = upload_dir();
    $free = function_exists('disk_free_space') ? @disk_free_space($dir) : false;
    if ($free !== false && $size + 200 * 1048576 > $free) fail('Sunucuda yeterli disk alanı yok.', 507);
    // Bir oturumda aynı anda en çok 20 yarım yükleme (diski doldurmaya karşı); en eskisi bırakılır
    $up = $_SESSION['uploads'] ?? [];
    while (count($up) >= 20) { $k = array_key_first($up); @unlink($dir . '/' . preg_replace('/[^a-f0-9]/', '', (string)$k) . '.part'); unset($up[$k]); }
    $_SESSION['uploads'] = $up;
    // Yarım kalmış eski yüklemeleri temizle
    foreach (glob($dir . '/*.part') ?: [] as $old) {
        if (filemtime($old) < time() - 86400) @unlink($old);
    }
    $token = bin2hex(random_bytes(12));
    if (file_put_contents($dir . '/' . $token . '.part', '') === false) fail('Yükleme klasörüne yazılamıyor. Klasör izinlerini kontrol edin.', 500);
    $_SESSION['uploads'][$token] = ['name' => $name, 'size' => $size];
    out(['token' => $token, 'chunk_size' => chunk_size()]);
}

function upload_meta(): array
{
    $token = s('token', 40);
    if (!preg_match('/^[a-f0-9]{24}$/', $token) || empty($_SESSION['uploads'][$token])) fail('Yükleme oturumu bulunamadı. Lütfen tekrar deneyin.', 409);
    $path = upload_dir() . '/' . $token . '.part';
    if (!is_file($path)) fail('Yükleme oturumu sona erdi. Lütfen tekrar deneyin.', 409);
    return [$token, $path, $_SESSION['uploads'][$token]];
}

function a_upload_chunk(): void
{
    need_user();
    [, $path, $meta] = upload_meta();
    $offset = (int)i('offset');
    if ($offset < 0) fail('Geçersiz yükleme konumu.');
    $f = $_FILES['chunk'] ?? null;
    if (!$f || !is_array($f) || is_array($f['error']) || $f['error'] !== UPLOAD_ERR_OK) fail('Dosya parçası alınamadı (kod ' . (int)($f['error'] ?? -1) . ').');
    clearstatcache(true, $path);
    $have = filesize($path);
    if ($offset > $have) fail('Yükleme sırası bozuldu. Lütfen tekrar deneyin.', 409);
    if ($offset + (int)$f['size'] > $meta['size']) fail('Dosya beklenenden büyük.');
    $in = fopen($f['tmp_name'], 'rb');
    $outF = fopen($path, 'c');
    if (!$in || !$outF) fail('Dosya parçası kaydedilemedi.', 500);
    ftruncate($outF, $offset);
    fseek($outF, $offset);
    $written = stream_copy_to_stream($in, $outF);
    fclose($in);
    fclose($outF);
    if ($written !== (int)$f['size']) fail('Sunucuda yer kalmamış olabilir; parça yazılamadı.', 507);
    out(['received' => $offset + $written]);
}

function a_upload_finish(): void
{
    $me = need_user();
    [$token, $path, $meta] = upload_meta();
    clearstatcache(true, $path);
    if (filesize($path) !== $meta['size']) fail('Dosya eksik yüklendi. Lütfen tekrar deneyin.', 409);
    $stored = date('Ym') . '_' . bin2hex(random_bytes(10)) . '.bin';
    if (!rename($path, upload_dir() . '/' . $stored)) fail('Dosya kaydedilemedi.', 500);
    unset($_SESSION['uploads'][$token]);
    $mime = mime_for($meta['name']);
    q('INSERT INTO attachments (post_id, roster_id, user_id, orig_name, stored_name, mime, size, created_at) VALUES (NULL, NULL, ?, ?, ?, ?, ?, ?)',
        [$me['id'], $meta['name'], $stored, $mime, $meta['size'], now()]);
    $id = insert_id();
    upload_quota_add((int)$me['id'], (int)$meta['size']);
    // Bir günden eski, hiçbir yere bağlanmamış dosyaları temizle
    foreach (all('SELECT id, stored_name FROM attachments WHERE post_id IS NULL AND roster_id IS NULL AND created_at < ?', [date('Y-m-d H:i:s', time() - 86400)]) as $o) {
        @unlink(upload_dir() . '/' . $o['stored_name']);
        q('DELETE FROM attachments WHERE id = ?', [$o['id']]);
    }
    out(['attachment' => ['id' => $id, 'name' => $meta['name'], 'mime' => $mime, 'size' => $meta['size'], 'url' => 'api.php?action=file&id=' . $id]]);
}

function serve_file(): void
{
    $id = (int)($_GET['id'] ?? 0);
    $token = (string)($_GET['t'] ?? '');
    $a = one('SELECT * FROM attachments WHERE id = ?', [$id]);
    $allowed = false;
    if ($a) {
        $me = current_user();
        if ($a['roster_id'] !== null) {
            $allowed = $me && function_exists('user_perm') && user_perm($me, 'nobet') !== 'off'; // nöbet listesi dosyası: modül ve rol yetkisi
        } elseif ($a['post_id'] === null) {
            $allowed = $me && (int)$a['user_id'] === (int)$me['id'];
        } else {
            $post = one('SELECT * FROM posts WHERE id = ?', [$a['post_id']]);
            if ($post) {
                if ($me && can_view_post($me, $post)) $allowed = true;
                elseif ($token !== '' && setting('allow_guest', '0') === '1' && $post['share_token'] && hash_equals($post['share_token'], $token)
                    && $post['status'] === 'published' && (!$post['share_expires'] || $post['share_expires'] > now())) $allowed = true;
            }
        }
    }
    $path = $a ? nm_upload_dir() . '/' . $a['stored_name'] : '';
    if (!$allowed || !is_file($path)) {
        http_response_code(404);
        header('Content-Type: text/plain; charset=utf-8');
        echo 'Dosya bulunamadı veya erişim yetkiniz yok.';
        return;
    }
    session_write_close();

    $mime = $a['mime'];
    $inline = empty($_GET['dl']);
    $canInline = in_array($mime, INLINE_SAFE, true);
    $disp = ($inline && $canInline) ? 'inline' : 'attachment';
    $name = $a['orig_name'];
    $ascii = preg_replace('/[^A-Za-z0-9._-]+/', '_', iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $name) ?: 'dosya');

    $size = filesize($path);
    $start = 0;
    $end = $size - 1;
    header('Content-Type: ' . $mime);
    header('Content-Disposition: ' . $disp . '; filename="' . $ascii . '"; filename*=UTF-8\'\'' . rawurlencode($name));
    header('Accept-Ranges: bytes');
    // Ek kimliği değişmez (yeni yükleme = yeni kimlik), bu yüzden tarayıcı önbelleği uzun tutulabilir
    header('Cache-Control: private, max-age=31536000, immutable');
    if ($mime !== 'application/pdf') header("Content-Security-Policy: default-src 'none'; media-src 'self'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
    else header("Content-Security-Policy: default-src 'none'; object-src 'none'; script-src 'none'; frame-ancestors 'self'"); // PDF görüntüleyici çalışır, sayfa betiği çalışmaz (4.55.0)

    if (isset($_SERVER['HTTP_RANGE']) && preg_match('/bytes=(\d*)-(\d*)/', (string)$_SERVER['HTTP_RANGE'], $m)) {
        if ($m[1] === '' && $m[2] !== '') {
            $start = max(0, $size - (int)$m[2]);
        } else {
            $start = (int)$m[1];
            if ($m[2] !== '') $end = min((int)$m[2], $size - 1);
        }
        if ($start > $end || $start >= $size) {
            http_response_code(416);
            header("Content-Range: bytes */$size");
            return;
        }
        http_response_code(206);
        header("Content-Range: bytes $start-$end/$size");
    }
    $length = $end - $start + 1;
    header('Content-Length: ' . $length);
    if ($_SERVER['REQUEST_METHOD'] === 'HEAD') return;

    while (ob_get_level()) ob_end_clean();
    $fp = fopen($path, 'rb');
    fseek($fp, $start);
    $left = $length;
    while ($left > 0 && !feof($fp)) {
        $chunk = fread($fp, (int)min(1048576, $left));
        if ($chunk === false) break;
        echo $chunk;
        flush();
        $left -= strlen($chunk);
    }
    fclose($fp);
}

/* ------------------------------------------------------------------ */
/* Nöbet Listeleri (Excel)                                             */
/* ------------------------------------------------------------------ */

function roster_out(array $r): array
{
    // Google’a bağlı liste: güncel ay bugüne göre (eşitleme beklenmez); değiştiyse kayda da yazılır (Takvimim, Kim nöbette aynı ayı görür)
    $lm = function_exists('gs_linked_months') ? gs_linked_months($r) : null;
    if ($lm && ($lm['period'] !== ($r['period'] ?? null) || $lm['tab'] !== ($r['src_tabname'] ?? null))) {
        try { q('UPDATE rosters SET period = ?, src_tabname = ? WHERE id = ?', [$lm['period'], $lm['tab'], (int)$r['id']]); } catch (Throwable $e) { /* salt okunur anda sonraki istekte */ }
        $r['period'] = $lm['period']; $r['src_tabname'] = $lm['tab'];
    }
    // Liste birden çok ay tutar (inc/mod_listeay.php): görünen dosya güncel ayın son dosyası; ay bilgisi yoksa son yüklenen
    $months = empty($r['src_on']) && function_exists('rm_months') ? rm_months((int)$r['id']) : [];
    // E-Tablolar'a bağlı listede NöbetMatik'ten gönderilen aylar kendi dosyalarıyla ayrı durur (5.12.3)
    $nmM = []; $nmF = [];
    if (!empty($r['src_on']) && function_exists('rm_months') && ($nmY = nmx_months((int)$r['id']))) {
        $nmM = array_values(array_filter(rm_months((int)$r['id']), fn($mo) => isset($nmY[$mo['ym']])));
        $nmF = nmx_file_ids((int)$r['id']);
    }
    $notNm = $nmF ? ' AND id NOT IN (' . implode(',', $nmF) . ')' : '';
    $pm = null;
    foreach ($months as $mo) if ($mo['ym'] === ($r['period'] ?? null)) $pm = $mo;
    $cur = $pm ? null : one('SELECT f.id AS fid, f.created_at, u.name AS user_name, a.id, a.orig_name, a.mime, a.size
        FROM roster_files f JOIN attachments a ON a.id = f.attachment_id LEFT JOIN users u ON u.id = f.user_id
        WHERE f.roster_id = ?' . str_replace(' id ', ' f.id ', $notNm) . ' ORDER BY f.id DESC LIMIT 1', [$r['id']]);
    if ($pm) $cur = ['id' => $pm['file']['id'], 'orig_name' => $pm['file']['name'], 'mime' => $pm['file']['mime'], 'size' => $pm['file']['size'], 'created_at' => $pm['file']['updated_at'], 'user_name' => $pm['file']['user_name']];
    return [
        'months' => $months,
        'nmx_months' => $nmM,
        'id' => (int)$r['id'],
        'name' => $r['name'],
        'file' => $cur ? [
            'id' => (int)$cur['id'], 'name' => $cur['orig_name'], 'mime' => $cur['mime'], 'size' => (int)$cur['size'],
            'url' => 'api.php?action=file&id=' . (int)$cur['id'], 'updated_at' => $cur['created_at'], 'user_name' => $cur['user_name'],
        ] : null,
        'versions' => (int)val('SELECT COUNT(*) FROM roster_files WHERE roster_id = ?' . $notNm, [$r['id']]),
        'period' => $r['period'] ?? null,
        'parsed_file_id' => isset($r['parsed_file_id']) ? (int)$r['parsed_file_id'] : null,
        'kind' => $r['kind'] ?? 'nobet',
        'tabs' => $lm ? $lm['tabs'] : (!empty($r['src_on']) && !empty($r['src_tabs']) ? (json_decode((string)$r['src_tabs'], true) ?: null) : null),
        'tab_months' => $lm ? $lm['months'] : null, // bağlı listede ay sekmeleri (güncel ay ilk)
        'tab_pinned' => $lm ? $lm['pinned'] : false,
        'linked' => !empty($r['src_on']),
        'live_in' => function_exists('nmo_from') && (bool)array_filter(nmo_from($r), fn($m) => $m >= date('Y-m')), // NöbetMatik'ten geliyor: açık ekranlar kendini yeniler
        'tab' => !empty($r['src_on']) ? ($r['src_tabname'] ?? null) : null,
        'sync_at' => !empty($r['src_on']) ? ($r['src_sync_at'] ?? null) : null,
        'sync_status' => !empty($r['src_on']) ? ($r['src_status'] ?? null) : null,
        'parsed_count' => $pm ? (int)$pm['count'] : ($cur && isset($r['parsed_file_id']) && (int)$r['parsed_file_id'] === (int)$cur['id'] ? (int)val('SELECT COUNT(*) FROM roster_shifts WHERE roster_id = ? AND date LIKE ?', [$r['id'], ($r['period'] ?? '') . '%']) : 0),
        // Islak imzalı resmi liste (çizelge › Resmi liste; inc/mod_resmi.php)
        'signed' => !empty($r['period']) && function_exists('plan_signed_get') ? plan_signed_get((int)$r['id'], (string)$r['period']) : null,
    ];
}

/** Google E-Tablolar'a bağlı liste yalnızca oradan güncellenir */
function roster_not_linked(int $id): void
{
    if ((int)val('SELECT src_on FROM rosters WHERE id = ?', [$id]) === 1) fail('Bu liste Google E-Tablolar’a bağlı; yalnızca Excel’de yapılan değişikliklerle güncellenir.', 409);
}

function a_rosters_list(): void
{
    need_user();
    out(['rosters' => array_map('roster_out', all('SELECT * FROM rosters ORDER BY sort, id'))]);
}

function a_rosters_save(): void
{
    $me = need_publisher();
    $id = i('id');
    $name = s('name', 120);
    if (mb_strlen($name) < 2) fail('Liste adı en az 2 karakter olmalıdır.');
    if ($id) {
        if (!valid_id('rosters', $id)) fail('Liste bulunamadı.', 404);
        q('UPDATE rosters SET name = ? WHERE id = ?', [$name, $id]);
        audit($me, 'roster.rename', $name);
    } else {
        q('INSERT INTO rosters (name, sort, created_at) VALUES (?, ?, ?)', [$name, (int)val('SELECT COALESCE(MAX(sort), 0) + 1 FROM rosters'), now()]);
        $id = insert_id();
        audit($me, 'roster.create', $name);
    }
    out(['id' => $id, 'rosters' => array_map('roster_out', all('SELECT * FROM rosters ORDER BY sort, id'))]);
}

function delete_attachment_if_unused(int $attId): void
{
    if ((int)val('SELECT COUNT(*) FROM roster_files WHERE attachment_id = ?', [$attId]) > 0) return;
    $a = one('SELECT * FROM attachments WHERE id = ?', [$attId]);
    if (!$a || $a['post_id'] !== null) return;
    @unlink(nm_upload_dir() . '/' . $a['stored_name']);
    q('DELETE FROM attachments WHERE id = ?', [$attId]);
}

function a_rosters_delete(): void
{
    $me = need_publisher();
    $id = (int)i('id');
    if (!valid_id('rosters', $id)) fail('Liste bulunamadı.', 404);
    audit($me, 'roster.delete', (string)val('SELECT name FROM rosters WHERE id = ?', [$id]));
    q('DELETE FROM roster_shifts WHERE roster_id = ?', [$id]);
    $atts = array_column(all('SELECT attachment_id FROM roster_files WHERE roster_id = ?', [$id]), 'attachment_id');
    q('DELETE FROM roster_files WHERE roster_id = ?', [$id]);
    q('DELETE FROM rosters WHERE id = ?', [$id]);
    nmx_months_set($id, []);
    foreach (array_unique($atts) as $aid) delete_attachment_if_unused((int)$aid);
    out(['rosters' => array_map('roster_out', all('SELECT * FROM rosters ORDER BY sort, id'))]);
}

function add_roster_version(int $rosterId, int $attId, array $me): void
{
    q('UPDATE attachments SET roster_id = ? WHERE id = ?', [$rosterId, $attId]);
    q('INSERT INTO roster_files (roster_id, attachment_id, user_id, created_at) VALUES (?, ?, ?, ?)', [$rosterId, $attId, $me['id'], now()]);
    // Aya bağlı dosyalar ay ay budanır (rm_tag_file); burada yalnız ay bilgisi olmayan eski sürümler
    $old = all('SELECT id, attachment_id FROM roster_files WHERE roster_id = ?' . (function_exists('rm_on') && rm_on() ? ' AND ym IS NULL' : '') . ' ORDER BY id DESC LIMIT 1000 OFFSET ' . ROSTER_KEEP_VERSIONS, [$rosterId]);
    foreach ($old as $o) {
        q('DELETE FROM roster_files WHERE id = ?', [$o['id']]);
        delete_attachment_if_unused((int)$o['attachment_id']);
    }
}

function a_rosters_upload(): void
{
    $me = need_publisher();
    $id = (int)i('id');
    $attId = (int)i('attachment_id');
    if (!valid_id('rosters', $id)) fail('Liste bulunamadı.', 404);
    roster_not_linked($id);
    if (!one('SELECT id FROM attachments WHERE id = ? AND user_id = ? AND post_id IS NULL AND roster_id IS NULL', [$attId, $me['id']])) fail('Yüklenen dosya bulunamadı.', 404);
    // Hangi ayın listesi (isteğe bağlı; inc/mod_listeay.php). primary: güncel ay yapılsın mı
    $ym = s('ym', 7);
    if ($ym !== '' && function_exists('rm_ensure')) { rm_ensure(); if (!rm_valid_ym($ym)) fail('Geçersiz ay.'); }
    else $ym = '';
    $r = roster_upload_apply($id, $attId, $me, $ym, b('primary'));
    if (!empty($r['dup'])) fail('Bu dosya listenin zaten güncel sürümü; değişiklik yok.', 409);
    out($r);
}

/**
 * Yüklenmiş dosyayı listenin yeni sürümü yapar (duyuru ve e-posta dahil). Elle yükleme ve NöbetMatik gönderimi (inc/mod_nobetmatik.php)
 * aynı yolu kullanır (4.66.9). Aynı dosya zaten güncel sürümse ['dup' => true] döner, dosya silinir.
 */
/** $update: canlı gelen güncelleme (NöbetMatik) — duyuru ve herkese bildirim yenilenmez, günlüğe yazılmaz */
function roster_upload_apply(int $id, int $attId, array $me, string $ym, bool $primary, bool $update = false): array
{
    // Aynı dosya tekrar yüklendiyse yeni sürüm, duyuru ve bildirim oluşturma
    $new = one('SELECT stored_name, size FROM attachments WHERE id = ?', [$attId]);
    $cur = $ym !== ''
        ? one('SELECT a.id, a.stored_name, a.size FROM roster_files f JOIN attachments a ON a.id = f.attachment_id WHERE f.roster_id = ? AND f.ym = ? ORDER BY f.id DESC LIMIT 1', [$id, $ym])
        : one('SELECT a.id, a.stored_name, a.size FROM roster_files f JOIN attachments a ON a.id = f.attachment_id WHERE f.roster_id = ? ORDER BY f.id DESC LIMIT 1', [$id]);
    if ($cur && $new && (int)$cur['size'] === (int)$new['size']) {
        $pa = nm_upload_dir() . '/' . $new['stored_name'];
        $pb = nm_upload_dir() . '/' . $cur['stored_name'];
        if (is_file($pa) && is_file($pb) && hash_file('sha256', $pa) === hash_file('sha256', $pb)) {
            @unlink($pa);
            q('DELETE FROM attachments WHERE id = ?', [$attId]);
            return ['dup' => true];
        }
    }
    add_roster_version($id, $attId, $me);
    if ($ym !== '') {
        rm_tag_file($id, $attId, $ym);
        $per = (string)(val('SELECT period FROM rosters WHERE id = ?', [$id]) ?? '');
        if ($primary || $per === '') q('UPDATE rosters SET period = ? WHERE id = ?', [$ym, $id]);
    }
    $roster = one('SELECT * FROM rosters WHERE id = ?', [$id]);
    if ($update) return ['roster' => roster_out($roster), 'post_id' => null, 'mailed' => 0];
    audit($me, 'roster.upload', $roster['name'], ($ym !== '' ? rm_label($ym) . ' · ' : '') . (string)val('SELECT orig_name FROM attachments WHERE id = ?', [$attId]));
    $postId = null;
    if (setting('auto_post_roster', '1') === '1') {
        $file = one('SELECT orig_name FROM attachments WHERE id = ?', [$attId]);
        $cat = val("SELECT id FROM categories WHERE icon = 'megaphone' ORDER BY sort, id LIMIT 1") ?: val('SELECT id FROM categories ORDER BY sort, id LIMIT 1');
        $required = setting('auto_post_required', '0') === '1' ? 1 : 0;
        $ptitle = '“' . $roster['name'] . '”' . ($ym !== '' ? ' · ' . rm_label($ym) : '') . ' nöbet listesi güncellendi';
        $pbody = $me['name'] . ' güncel nöbet listesini yükledi.' . ($file ? "\nDosya: " . $file['orig_name'] : '') . "\n\nListeyi açmak için: " . base_url() . '#/nobet/' . $id;
        // Aynı liste / ay için son 45 günde açılmış duyuru varsa yenisi açılmaz: o duyuru güncellenip başa gelir ve herkese
        // yeniden okunmamış görünür (ana sayfa art arda “… güncellendi” kartlarıyla dolmasın — 4.56.0)
        $old = one("SELECT id FROM posts WHERE title = ? AND status = 'published' AND created_at >= ? ORDER BY id DESC LIMIT 1", [$ptitle, date('Y-m-d H:i:s', time() - 45 * 86400)]);
        if ($old) {
            $postId = (int)$old['id'];
            q('UPDATE posts SET body = ?, author_id = ?, required = ?, updated_at = ?, published_at = ? WHERE id = ?', [$pbody, $me['id'], $required, now(), now(), $postId]);
            q('DELETE FROM views WHERE post_id = ? AND user_id <> ?', [$postId, $me['id']]);
            if ($required) q('DELETE FROM acks WHERE post_id = ? AND user_id <> ?', [$postId, $me['id']]); // zorunlu okumada yeni sürüm yeniden onaylanır
            if (!val('SELECT 1 FROM views WHERE post_id = ? AND user_id = ?', [$postId, $me['id']])) q('INSERT INTO views (post_id, user_id) VALUES (?, ?)', [$postId, $me['id']]);
        } else {
            q('INSERT INTO posts (title, body, category_id, unit_id, author_id, status, pinned, required, created_at, updated_at, published_at) VALUES (?, ?, ?, NULL, ?, ?, 0, ?, ?, ?, ?)',
                [$ptitle, $pbody, $cat, $me['id'], 'published', $required, now(), now(), now()]);
            $postId = insert_id();
            q('INSERT INTO views (post_id, user_id) VALUES (?, ?)', [$postId, $me['id']]);
        }
    }
    $mailed = notify_roster_updated($roster, $me);
    return ['roster' => roster_out($roster), 'post_id' => $postId, 'mailed' => $mailed, 'notified' => count($GLOBALS['NM_NTF_TO'] ?? [])];
}

function a_rosters_versions(): void
{
    need_user();
    $id = (int)i('id');
    $rm = function_exists('rm_on') && rm_on();
    $vym = $rm ? s('ym', 7) : '';
    $byMonth = $vym !== '' && rm_valid_ym($vym); // yalnız o ayın sürümleri
    $rows = all('SELECT f.id AS fid, f.created_at, u.name AS user_name, a.id, a.orig_name, a.mime, a.size' . ($rm ? ', f.ym' : '') . '
        FROM roster_files f JOIN attachments a ON a.id = f.attachment_id LEFT JOIN users u ON u.id = f.user_id
        WHERE f.roster_id = ?' . ($byMonth ? ' AND f.ym = ?' : '') . ' ORDER BY f.id DESC', $byMonth ? [$id, $vym] : [$id]);
    if (!$byMonth && ($nmF = nmx_file_ids($id))) $rows = array_values(array_filter($rows, fn($x) => !in_array((int)$x['fid'], $nmF, true)));
    out(['versions' => array_map(fn($r) => [
        'version_id' => (int)$r['fid'], 'ym' => $r['ym'] ?? null, 'id' => (int)$r['id'], 'name' => $r['orig_name'], 'mime' => $r['mime'], 'size' => (int)$r['size'],
        'url' => 'api.php?action=file&id=' . (int)$r['id'], 'updated_at' => $r['created_at'], 'user_name' => $r['user_name'],
    ], $rows)]);
}

function a_rosters_restore(): void
{
    $me = need_publisher();
    $id = (int)i('id');
    roster_not_linked($id);
    $f = one('SELECT * FROM roster_files WHERE id = ? AND roster_id = ?', [(int)i('version_id'), $id]);
    if (!$f) fail('Sürüm bulunamadı.', 404);
    add_roster_version($id, (int)$f['attachment_id'], $me);
    if (!empty($f['ym']) && function_exists('rm_tag_file')) rm_tag_file($id, (int)$f['attachment_id'], (string)$f['ym']);
    $r = one('SELECT * FROM rosters WHERE id = ?', [$id]);
    audit($me, 'roster.restore', $r['name'], 'Sürüm #' . (int)i('version_id'));
    out(['roster' => roster_out($r)]);
}

/* ------------------------------------------------------------------ */
/* Yönetim                                                             */
/* ------------------------------------------------------------------ */

/** Yöneticinin seçtiği varsayılan e-posta bildirimi (yeni hesaplar için) */
function default_notify_mode(): string
{
    $m = setting('default_notify_mode', 'instant');
    return in_array($m, ['instant', 'digest', 'off'], true) ? $m : 'instant';
}

function a_admin_users(): void
{
    need_admin();
    $rows = all('SELECT u.*, (SELECT COUNT(*) FROM posts p WHERE p.author_id = u.id) AS post_count FROM users u ORDER BY CASE WHEN u.status = \'pending\' THEN 0 ELSE 1 END, u.name');
    // Kişinin göremediği bölümler (birimde açık olduğu hâlde rolü yüzünden): yönetici "neden görmüyor?" sorusunu buradan yanıtlar
    $hidden = function (array $r): array {
        if (!function_exists('user_perm') || !defined('NM_MODULES') || $r['role'] === 'admin') return [];
        $o = [];
        $rn = !empty($r['role_id']) ? (string)(val('SELECT name FROM roles WHERE id = ?', [(int)$r['role_id']]) ?: '') : '';
        foreach (NM_MODULES as $m => $def) if ($m !== 'icerik' && nm_mod_on($m) && user_perm($r, $m) === 'off') $o[] = ['key' => $m, 'name' => $def[0], 'why' => $rn !== '' ? '“' . $rn . '” rolünde “Göremez”' : 'yetkisi kapalı'];
        return $o;
    };
    out(['users' => array_map(fn($r) => user_out($r) + ['post_count' => (int)$r['post_count'], 'del_req' => $r['del_req'] ?? null, 'hidden' => $hidden($r),
        'unverified' => !empty($r['ev_hash']) && empty($r['ev_email'])], $rows)]);
}

function admin_count(): int
{
    return (int)val("SELECT COUNT(*) FROM users WHERE role = 'admin' AND status = 'active'");
}

function a_admin_user_save(): void
{
    global $IN;
    $me = need_admin();
    $id = i('id');
    $name = s('name', 120);
    $email = validate_email(s('email', 190));
    $role = s('role', 10);
    $status = s('status', 10);
    $titleId = i('title_id');
    $unitId = i('unit_id');
    if (mb_strlen($name) < 3) fail('Ad soyad girin.');
    if (!in_array($role, ROLES, true)) $role = 'member';
    $prev = $id ? one('SELECT status FROM users WHERE id = ?', [$id]) : null;
    if ($prev && $prev['status'] === 'left') fail('Birimden ayrılmış kişinin kaydı düzenlenemez (yalnız geçmiş için adı tutulur).', 409);
    // Birim bekleyen kişi formda aynı durumda kalabilir; "Etkin" seçilirse birime geri alınır
    if (!in_array($status, ['active', 'pending', 'disabled'], true) && !($status === 'waiting' && $prev && $prev['status'] === 'waiting')) $status = 'active';
    if (!valid_id('titles', $titleId)) $titleId = null;
    if (!valid_id('units', $unitId)) $unitId = null;
    $dupe = one('SELECT id FROM users WHERE email = ?', [$email]);
    if ($dupe && (int)$dupe['id'] !== (int)$id) fail('Bu e-posta başka bir hesapta kullanılıyor.', 409);
    nm_email_guard($email);

    // Yetki verme sistem yöneticisince kapatıldıysa: yönetici / yayıncı yapamaz, birim rolü değiştiremez (4.64.0)
    if (function_exists('nm_admin_cap') && !nm_admin_cap($me, 'y_rol')) {
        $was = $id ? one('SELECT role, role_id FROM users WHERE id = ?', [$id]) : null;
        if ($role !== ($was['role'] ?? 'member')) fail('“Yetki ve rol verme” yetkiniz sistem yöneticisince kapatıldı: kişinin yetkisini değiştiremezsiniz.', 403);
        if (array_key_exists('role_id', $IN) && (int)(i('role_id') ?? 0) !== (int)($was['role_id'] ?? 0)) fail('“Yetki ve rol verme” yetkiniz sistem yöneticisince kapatıldı: rol atayamazsınız.', 403);
    }
    if (function_exists('nl_bound_to_other') && nl_bound_to_other($name, (int)$id)) fail('Bu ad nöbet listesinde başka bir hesaba bağlı. Önce Ayarlar › Nöbet › Liste adları’ndan bağı değiştirin.', 409);
    if ($id) {
        $u = one('SELECT * FROM users WHERE id = ?', [$id]);
        if (!$u) fail('Kullanıcı bulunamadı.', 404);
        $mailChanged = mb_strtolower((string)$u['email']) !== $email;
        // E-posta değişikliği hesabı “Şifremi unuttum” ile ele geçirmenin yolu olmasın (4.64.0)
        if ($mailChanged && !empty($me['sa_virtual'])) fail('Sistem yöneticisi birim içinde kişinin e-postasını değiştirmez.', 403);
        if ($mailChanged && $u['role'] === 'admin' && (int)$u['id'] !== (int)$me['id']) fail('Başka bir yöneticinin e-postası değiştirilemez; kişi kendi Hesabım sayfasından değiştirir.', 403);
        if ($status === 'active' && $u['status'] !== 'active' && function_exists('bl_user_room') && ($e = bl_user_room())) fail($e, 402);
        $approved = $u['status'] === 'pending' && $status === 'active';
        $losingAdmin = $u['role'] === 'admin' && $u['status'] === 'active' && ($role !== 'admin' || $status !== 'active');
        if ($losingAdmin && nm_last_admin_locked(admin_count())) fail('Sistemde en az bir aktif yönetici kalmalıdır.');
        // Başka bir yöneticiyi önce üyeye düşürüp sonra şifresini sıfırlayarak hesabına geçilmesin: işaret 30 gün kalır (4.66.13)
        if ($losingAdmin && (int)$u['id'] !== (int)$me['id']) set_setting('was_admin_' . (int)$u['id'], (string)time());
        q('UPDATE users SET name = ?, email = ?, role = ?, status = ?, title_id = ?, unit_id = ? WHERE id = ?',
            [$name, $email, $role, $status, $titleId, $unitId, $id]);
        if ($u['status'] === 'waiting' && $status !== 'waiting') q('UPDATE users SET left_at = NULL WHERE id = ?', [$id]);
        if (function_exists('bl_acct_mark') && $status !== $u['status']) bl_acct_mark($id, $status === 'disabled' ? 'disabled' : '');
        // Devre dışı bırakılan hesabın cihazlarına bildirim gitmez; yeniden açılınca kişi cihazda bildirimi yeniden açar (4.66.13)
        if ($status === 'disabled' && $u['status'] !== 'disabled') q('DELETE FROM push_subscriptions WHERE user_id = ?', [$id]);
        if ($mailChanged) {
            nm_dir_del((string)$u['email']); nm_dir_put($email);
            // Eski adrese giden sıfırlama bağlantıları geçersiz; eski adrese haber verilir
            q('UPDATE password_resets SET used = 1 WHERE user_id = ?', [$id]);
            // Yeni adresle “Şifremi unuttum” denip hesaba girilirse eski sohbetler görünmesin (KVKK); eski adresle kanıtlanınca geri gelir
            if ((int)$id !== (int)$me['id'] && function_exists('c_hold_history')) c_hold_history((int)$id, (string)$u['email']);
            if (mail_ready()) mail_queue_to([['id' => (int)$u['id'], 'name' => (string)$u['name'], 'email' => (string)$u['email']]], 'E-posta adresiniz değiştirildi', 'E-posta adresiniz değiştirildi',
                ['Yöneticiniz portal hesabınızın e-posta adresini ' . $email . ' olarak değiştirdi. Bundan sonra girişte bu adres kullanılır.', 'Bu değişikliği siz istemediyseniz hemen biriminizin yöneticisine ya da sistem yöneticisine haber verin.'],
                null, null, 'credentials', false);
        }
        if (array_key_exists('phone', $IN)) q('UPDATE users SET phone = ?, extension = ? WHERE id = ?', [preg_replace('/[^0-9+ ()-]/', '', s('phone', 30)) ?: null, preg_replace('/[^0-9A-Za-z -]/', '', s('extension', 12)) ?: null, $id]);
        user_save_role($id);
        audit($me, $approved ? 'user.approve' : 'user.edit', $name, 'Yetki: ' . $role . ', durum: ' . $status);
        if ($approved) notify_user_approved(['name' => $name, 'email' => $email, 'password_hash' => $u['password_hash'] ?? null, 'google_sub' => $u['google_sub'] ?? null]);
        out(['id' => $id]);
    }
    $pw = (string)($IN['password'] ?? '');
    $generated = null;
    if ($pw === '') {
        $generated = random_token(6);
        $pw = $generated;
    }
    validate_password($pw);
    if ($status === 'active' && function_exists('bl_user_room') && ($e = bl_user_room())) fail($e, 402);
    q('INSERT INTO users (name, email, password_hash, title_id, unit_id, role, status, created_at, must_change) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)',
        [$name, $email, password_hash($pw, PASSWORD_DEFAULT), $titleId, $unitId, $role, $status, now()]);
    $newId = insert_id();
    nm_dir_put($email);
    q('UPDATE users SET notify_mode = ? WHERE id = ?', [default_notify_mode(), $newId]);
    if (array_key_exists('phone', $IN)) q('UPDATE users SET phone = ?, extension = ? WHERE id = ?', [preg_replace('/[^0-9+ ()-]/', '', s('phone', 30)) ?: null, preg_replace('/[^0-9A-Za-z -]/', '', s('extension', 12)) ?: null, $newId]);
    user_save_role($newId);
    audit($me, 'user.create', $name, $email);
    $mailed = b('send_email') ? send_credentials(['name' => $name, 'email' => $email], $pw, true) : 0;
    out(['id' => $newId, 'password' => $generated, 'mailed' => $mailed]);
}

/** Kullanıcı formundaki birime özel rol (boş = temel yetki) */
function user_save_role(int $id): void
{
    global $IN;
    if (!array_key_exists('role_id', $IN)) return;
    $rid = i('role_id');
    if ($rid && !one('SELECT id FROM roles WHERE id = ?', [$rid])) $rid = null;
    q('UPDATE users SET role_id = ? WHERE id = ?', [$rid ?: null, $id]);
}

function send_credentials(array $u, string $pw, bool $new): int
{
    if (!mail_ready()) return 0;
    return mail_queue_to([$u], $new ? 'Portal hesabınız oluşturuldu' : 'Geçici şifreniz',
        $new ? 'Hoş geldiniz, ' . $u['name'] : 'Şifreniz sıfırlandı',
        [($new ? 'Sizin için bir portal hesabı oluşturuldu.' : 'Yöneticiniz sizin için geçici bir şifre oluşturdu.') . "\n\nE-posta: " . $u['email'] . "\nGeçici şifre: " . $pw,
         'İlk girişte kendi şifrenizi belirlemeniz istenecek.'],
        'Giriş yap', base_url(), 'credentials', false);
}

function a_admin_user_resetpw(): void
{
    $me = need_admin();
    $id = (int)i('id');
    $t = one('SELECT id, role, status FROM users WHERE id = ?', [$id]) ?? fail('Kullanıcı bulunamadı.', 404);
    // Başka bir hesaba geçilmesin (4.64.0): yönetici başka yöneticinin şifresini, birime giren sistem yöneticisi kimsenin şifresini sıfırlayamaz
    if (!empty($me['sa_virtual'])) fail('Sistem yöneticisi birim içinde şifre sıfırlamaz. Kişi “Şifremi unuttum” ile kendi şifresini alır; birime yönetici gerekiyorsa sistem panelinde “Yönetici ekle”yi kullanın.', 403);
    if ($t['role'] === 'admin' && (int)$t['id'] !== (int)$me['id']) fail('Başka bir yöneticinin şifresi sıfırlanamaz. Kişi “Şifremi unuttum” ile kendi şifresini alır.', 403);
    if ((int)$t['id'] !== (int)$me['id'] && (int)setting('was_admin_' . (int)$t['id'], '0') > time() - 30 * 86400) fail('Bu kişi yakın zamanda yöneticiydi; şifresi sıfırlanamaz. Kişi “Şifremi unuttum” ile kendi şifresini alır.', 403);
    $pw = random_token(6);
    q('UPDATE users SET password_hash = ?, must_change = 1 WHERE id = ?', [password_hash($pw, PASSWORD_DEFAULT), $id]);
    q('UPDATE password_resets SET used = 1 WHERE user_id = ?', [$id]);
    if (function_exists('us_revoke_user')) us_revoke_user($id, 'password');
    q('DELETE FROM passkeys WHERE user_id = ?', [$id]); // eski parmak izi girişleri de kapanır
    $u = one('SELECT name, email FROM users WHERE id = ?', [$id]);
    audit($me, 'user.resetpw', $u['name']);
    $mailed = b('send_email') ? send_credentials($u, $pw, false) : 0;
    // E-postayla gittiyse geçici şifre yöneticiye gösterilmez: yönetici kişinin hesabına (sohbetlerine) giremez (KVKK)
    // E-posta yoksa şifre gösterilir; bu şifreyle açılan hesapta eski sohbetler gizlenir (kişi e-postasından şifre alınca geri gelir)
    $held = !$mailed && function_exists('c_hold_history') ? c_hold_history($id, (string)$u['email']) : 0;
    out(['password' => $mailed ? null : $pw, 'mailed' => $mailed, 'chat_hidden' => $held > 0]);
}

function a_admin_user_delete(): void
{
    $me = need_admin();
    $id = (int)i('id');
    if ($id === (int)$me['id']) fail('Kendi hesabınızı silemezsiniz.');
    $u = one('SELECT * FROM users WHERE id = ?', [$id]);
    if (!$u) fail('Kullanıcı bulunamadı.', 404);
    if ($u['role'] === 'admin' && $u['status'] === 'active' && nm_last_admin_locked(admin_count())) fail('Son yönetici silinemez.');
    foreach (['acks', 'views', 'saves'] as $t) q("DELETE FROM $t WHERE user_id = ?", [$id]);
    foreach (['passkeys', 'push_subscriptions', 'notifications'] as $t) q("DELETE FROM $t WHERE user_id = ?", [$id]);
    try { q('DELETE FROM presence WHERE user_id = ?', [$id]); } catch (Throwable $e) { /* çevrimiçi tablosu yok */ }
    try { q('DELETE FROM ku_day WHERE user_id = ?', [$id]); } catch (Throwable $e) { /* kullanım tablosu yok */ }
    if (function_exists('is_user_gone')) is_user_gone($id); // birim sorunları silinmez, yalnız hesap bağı kopar (5.9.12)
    avatar_delete_file($u);
    q('DELETE FROM users WHERE id = ?', [$id]);
    nm_dir_del((string)$u['email']);
    if (function_exists('bl_acct_mark')) bl_acct_mark($id, 'deleted');
    if (function_exists('tm_on_delete')) tm_on_delete($id);
    if (function_exists('nmg_on_delete')) nmg_on_delete($id); // NöbetMatik hesap bağı (5.11.0)
    audit($me, 'user.delete', $u['name'], $u['status'] === 'left' ? 'Ayrılan kişinin arşiv kaydı' : $u['email']);
    out();
}

function a_tax_save(): void
{
    $me = need_admin();
    $kind = s('kind', 20);
    $id = i('id');
    $name = s('name', 100);
    if (mb_strlen($name) < 2) fail('Ad en az 2 karakter olmalıdır.');
    switch ($kind) {
        case 'categories':
            $icon = in_array(s('icon', 30), ICONS, true) ? s('icon', 30) : 'folder';
            $color = in_array(s('color', 20), COLORS, true) ? s('color', 20) : 'teal';
            $cols = ['name' => $name, 'icon' => $icon, 'color' => $color];
            break;
        case 'units':
        case 'titles':
            $cols = ['name' => $name];
            break;
        default:
            fail('Geçersiz tür.');
    }
    if ($id) {
        if (!valid_id($kind, $id)) fail('Bu kayıt silinmiş ya da değişmiş olabilir. Sayfayı yenileyin.', 404);
        $set = implode(', ', array_map(fn($c) => "$c = ?", array_keys($cols)));
        q("UPDATE $kind SET $set WHERE id = ?", array_merge(array_values($cols), [$id]));
    } else {
        $cols['sort'] = (int)val("SELECT COALESCE(MAX(sort), 0) + 1 FROM $kind");
        $names = implode(', ', array_keys($cols));
        $marks = implode(', ', array_fill(0, count($cols), '?'));
        q("INSERT INTO $kind ($names) VALUES ($marks)", array_values($cols));
        $id = insert_id();
    }
    audit($me, 'structure.save', $name, $kind);
    out(['id' => $id] + lists());
}

function a_tax_delete(): void
{
    $me = need_admin();
    $kind = s('kind', 20);
    $id = (int)i('id');
    if (!in_array($kind, ['categories', 'units', 'titles'], true) || !valid_id($kind, $id)) fail('Bu kayıt silinmiş ya da değişmiş olabilir. Sayfayı yenileyin.', 404);
    if ((int)val("SELECT COUNT(*) FROM $kind") <= 1) fail('En az bir kayıt kalmalıdır.');
    switch ($kind) {
        case 'categories':
            $n = (int)val('SELECT COUNT(*) FROM posts WHERE category_id = ?', [$id]);
            if ($n > 0) fail("Bu bölümde $n içerik var. Önce içerikleri başka bölüme taşıyın veya silin.");
            break;
        case 'units':
            // Birime özel içerikler herkese açılmasın
            $n = (int)val('SELECT COUNT(*) FROM posts WHERE unit_id = ?', [$id]);
            if ($n > 0) fail("Bu birime özel $n içerik var. Önce içerikleri başka birime taşıyın veya silin.");
            q('UPDATE users SET unit_id = NULL WHERE unit_id = ?', [$id]);
            q('UPDATE invites SET unit_id = NULL WHERE unit_id = ?', [$id]);
            break;
        case 'titles':
            q('UPDATE users SET title_id = NULL WHERE title_id = ?', [$id]);
            break;
    }
    audit($me, 'structure.delete', (string)val("SELECT name FROM $kind WHERE id = ?", [$id]), ['categories' => 'Bölüm', 'units' => 'Birim', 'titles' => 'Unvan'][$kind] ?? '');
    q("DELETE FROM $kind WHERE id = ?", [$id]);
    out(lists());
}

function a_settings_save(): void
{
    global $IN;
    $me = need_admin();
    $has = fn($k) => array_key_exists($k, $IN);
    $org = s('org_name', 120);
    if ($org !== '' && $org !== setting('org_name')) {
        set_setting('org_name', $org);
        // Sistem panelindeki ad da aynı kalsın (5.12.0)
        if (nm_multi() && (int)nm_tenant()['id'] > 0) m_q('UPDATE tenants SET name = ? WHERE id = ?', [$org, (int)nm_tenant()['id']]);
    }
    $reg = s('registration', 10);
    if (in_array($reg, ['open', 'approval', 'closed'], true)) set_setting('registration', $reg);
    banner_save_input();
    foreach (['allow_guest', 'auto_post_roster', 'auto_post_required', 'mail_on', 'push_enabled', 'digest_on', 'shift_remind_on', 'backup_weekly', 'month_split', 'side_month_reset'] as $k) {
        if ($has($k)) set_setting($k, b($k) ? '1' : '0');
    }
    foreach (['digest_hour' => [0, 23], 'shift_remind_hour' => [0, 23], 'auto_remind_days' => [0, 60], 'review_warn_days' => [1, 120]] as $k => [$lo, $hi]) {
        if ($has($k)) set_setting($k, (string)max($lo, min($hi, (int)i($k))));
    }
    if ($has('default_notify_mode') && in_array(s('default_notify_mode', 10), ['instant', 'digest'], true)) set_setting('default_notify_mode', s('default_notify_mode', 10));
    if (b('apply_mode_all') && in_array(s('default_notify_mode', 10), ['instant', 'digest'], true)) {
        q("UPDATE users SET notify_mode = ? WHERE notify_mode <> 'off'", [s('default_notify_mode', 10)]);
    }
    foreach (array_keys(MAIL_EVENTS) as $k) {
        if ($has($k)) set_setting($k, b($k) ? '1' : '0');
    }
    if ($has('mail_host')) set_setting('mail_host', preg_replace('/[^A-Za-z0-9.\-]/', '', s('mail_host', 120)));
    if ($has('mail_port')) set_setting('mail_port', (string)max(1, min(65535, (int)i('mail_port') ?: 465)));
    if ($has('mail_secure')) set_setting('mail_secure', in_array(s('mail_secure', 5), ['ssl', 'tls', 'none'], true) ? s('mail_secure', 5) : 'ssl');
    if ($has('mail_user')) set_setting('mail_user', s('mail_user', 190));
    if ($has('mail_pass') && (string)$IN['mail_pass'] !== '') set_setting('mail_pass', (string)$IN['mail_pass']);
    if ($has('mail_from')) {
        $from = mb_strtolower(s('mail_from', 190));
        if ($from !== '' && !filter_var($from, FILTER_VALIDATE_EMAIL)) fail('Gönderen e-posta adresi geçersiz.');
        set_setting('mail_from', $from);
    }
    if ($has('mail_from_name')) set_setting('mail_from_name', s('mail_from_name', 120));
    if (setting('mail_on') === '1' && !filter_var(setting('mail_from'), FILTER_VALIDATE_EMAIL)) fail('E-posta bildirimleri için gönderen e-posta adresini girin.');
    audit($me, 'settings.save', 'Ayarlar');
    out(['admin' => admin_settings(), 'banner' => banner_out($me), 'banner_cfg' => banner_cfg()]);
}

function admin_settings(): array
{
    $events = [];
    foreach (MAIL_EVENTS as $k => $label) $events[] = ['key' => $k, 'label' => $label, 'on' => setting($k, '1') === '1'];
    return [
        'allow_guest' => setting('allow_guest', '0') === '1',
        'auto_post_roster' => setting('auto_post_roster', '1') === '1',
        'auto_post_required' => setting('auto_post_required', '0') === '1',
        'month_split' => setting('month_split', '0') === '1',
        'side_month_reset' => setting('side_month_reset', '0') === '1',
        'push_enabled' => setting('push_enabled', '1') === '1',
        'push_ready' => push_ready(),
        'digest_on' => setting('digest_on', '0') === '1',
        'digest_hour' => (int)setting('digest_hour', '7'),
        'shift_remind_on' => setting('shift_remind_on', '1') === '1',
        'shift_remind_hour' => (int)setting('shift_remind_hour', '18'),
        'auto_remind_days' => (int)setting('auto_remind_days', '3'),
        'review_warn_days' => (int)setting('review_warn_days', '14'),
        'backup_weekly' => setting('backup_weekly', '1') === '1',
        'swap_max_cont' => swap_rules()['max_cont'], 'swap_max_gap' => swap_rules()['max_gap'], 'swap_rest' => swap_rules()['rest'], 'swap_leave_wknd' => swap_rules()['leave_wknd'],
        'default_notify_mode' => setting('default_notify_mode', 'instant'),
        'mail_on' => setting('mail_on') === '1',
        'mail_host' => setting('mail_host'),
        'mail_port' => (int)setting('mail_port', '465'),
        'mail_secure' => setting('mail_secure', 'ssl'),
        'mail_user' => setting('mail_user'),
        'mail_has_pass' => setting('mail_pass') !== '',
        'mail_from' => setting('mail_from'),
        'mail_from_name' => setting('mail_from_name'),
        'mail_ready' => mail_ready(),
        'events' => $events,
        'queue' => [
            'pending' => (int)val('SELECT COUNT(*) FROM mail_queue WHERE sent_at IS NULL AND attempts < 3'),
            'failed' => (int)val('SELECT COUNT(*) FROM mail_queue WHERE sent_at IS NULL AND attempts >= 3'),
            'sent_today' => (int)val('SELECT COUNT(*) FROM mail_queue WHERE sent_at >= ?', [date('Y-m-d 00:00:00')]),
        ],
    ];
}

/* ---------------- Duyuru bandı ---------------- */
/** Band renkleri (api.php'de sabit yerine işlev: dağıtıcı dosyanın ortasındaki sabite ulaşamaz) */
/** Duyuru bandını kim düzenler (5.9.4): birim yöneticisi, yayıncı (sorumlu) ve rolünde "İçerik ekleme: Yönetir" olan */
function banner_can(?array $u): bool
{
    if (!$u) return false;
    return is_admin($u) || !empty($u['sa_virtual']) || is_post_manager($u); // sorumlu: “İçerik ekleme” yetkisi Yönetir ise (5.12.2)
}

/** Duyuru bandı alanları (Ayarlar ve Yönetim › Duyuru bandı ortak) */
function banner_save_input(): void
{
    global $IN;
    $has = fn($k) => array_key_exists($k, $IN);
    if ($has('banner_on')) set_setting('banner_on', b('banner_on') ? '1' : '0');
    if ($has('banner_text')) set_setting('banner_text', s('banner_text', 600));
    $tone = s('banner_tone', 10);
    if (in_array($tone, banner_tones(), true)) set_setting('banner_tone', $tone);
    foreach (['banner_from', 'banner_until'] as $k) if ($has($k)) {
        $v = str_replace('T', ' ', s($k, 19));
        if ($v !== '' && !preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/', substr($v, 0, 16))) fail('Tarih ve saat geçersiz.');
        set_setting($k, $v === '' ? '' : substr($v, 0, 16));
    }
    if (setting('banner_from') !== '' && setting('banner_until') !== '' && setting('banner_until') <= setting('banner_from')) fail('Bitiş zamanı başlangıçtan sonra olmalı.');
    if ($has('banner_aud')) set_setting('banner_aud', s('banner_aud', 10) === 'staff' ? 'staff' : 'all');
    if ($has('banner_close')) set_setting('banner_close', in_array(s('banner_close', 10), ['none', 'session', 'until'], true) ? s('banner_close', 10) : 'session');
    if ($has('banner_btn_text')) set_setting('banner_btn_text', s('banner_btn_text', 40));
    if ($has('banner_btn_url')) {
        $u = s('banner_btn_url', 500);
        if ($u !== '' && !banner_url_ok($u)) fail('Düğme bağlantısı site içi bir sayfa (#/…) ya da https:// ile başlayan bir adres olmalı.');
        set_setting('banner_btn_url', $u);
    }
}

function a_banner_save(): void
{
    $me = need_user();
    if (!banner_can($me)) fail('Duyuru bandını birim yöneticisi ve içerik yayımlama yetkisi olan sorumlular düzenler.', 403);
    banner_save_input();
    audit($me, 'settings.save', 'Duyuru bandı', setting('banner_on') === '1' ? mb_substr((string)setting('banner_text'), 0, 120) : 'Kapalı');
    out(['banner' => banner_out($me), 'banner_cfg' => banner_cfg()]);
}

function banner_tones(): array { return ['danger', 'amber', 'info', 'success', 'violet']; }
/** Bağlantı güvenli mi: site içi sayfa, https, tel, mailto */
function banner_url_ok(string $u): bool
{
    return (bool)preg_match('~^(#/[^\s<>"]*|https?://[^\s<>"]+|tel:[0-9+ ]{3,20}|mailto:[^\s<>"]+@[^\s<>"]+)$~i', $u);
}
function banner_cfg(): array
{
    return ['on' => setting('banner_on') === '1', 'text' => setting('banner_text'), 'tone' => setting('banner_tone', 'danger'),
        'from' => setting('banner_from'), 'until' => setting('banner_until'), 'aud' => setting('banner_aud', 'all'), 'close' => setting('banner_close', 'session'),
        'btn_text' => setting('banner_btn_text'), 'btn_url' => setting('banner_btn_url')];
}
/** Kişiye şu an gösterilecek band (yoksa null) */
function banner_out(array $me): ?array
{
    $c = banner_cfg();
    if (!$c['on'] || trim($c['text']) === '') return null;
    $now = date('Y-m-d H:i');
    if ($c['from'] !== '' && $now < $c['from']) return null;
    if ($c['until'] !== '' && $now >= $c['until']) return null;
    if ($c['aud'] === 'staff' && !in_array($me['role'], ['admin', 'editor'], true)) return null;
    return ['text' => $c['text'], 'tone' => in_array($c['tone'], banner_tones(), true) ? $c['tone'] : 'danger', 'close' => $c['close'],
        'btn_text' => $c['btn_text'], 'btn_url' => $c['btn_url'] !== '' && banner_url_ok($c['btn_url']) ? $c['btn_url'] : '',
        'ver' => substr(sha1($c['text'] . '|' . $c['tone'] . '|' . $c['btn_text'] . '|' . $c['btn_url']), 0, 10)];
}

/** Sorumlunun da değiştirebildiği nöbet ayarları (genel Ayarlar sayfası yalnız yöneticide) — 5.10.1 */
function roster_setting_keys(): array { return ['auto_post_roster', 'auto_post_required', 'month_split', 'side_month_reset']; }

function a_rosters_cfg_get(): void
{
    need_roster_admin();
    $r = swap_rules();
    out(['admin' => array_intersect_key(admin_settings(), array_flip(roster_setting_keys()))
        + ['swap_max_cont' => $r['max_cont'], 'swap_max_gap' => $r['max_gap'], 'swap_rest' => $r['rest'], 'swap_leave_wknd' => $r['leave_wknd']]]);
}

function a_rosters_cfg_save(): void
{
    global $IN;
    $me = need_roster_admin();
    foreach (roster_setting_keys() as $k) if (array_key_exists($k, $IN)) set_setting($k, b($k) ? '1' : '0');
    audit($me, 'settings.save', 'Nöbet ayarları');
    a_rosters_cfg_get();
}

function a_settings_get(): void
{
    need_admin();
    out(['admin' => admin_settings()]);
}

function a_mail_test(): void
{
    $me = need_admin();
    if (!mail_ready()) fail('Önce e-posta bildirimlerini açıp gönderen adresini kaydedin.');
    [$html, $text] = mail_template('Test e-postası', ['Bu bir deneme e-postasıdır. Bunu görüyorsanız portalın e-posta ayarları doğru çalışıyor.'], 'Portala git', base_url());
    q('INSERT INTO mail_queue (to_email, to_name, subject, html, text_body, kind, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [$me['email'], $me['name'], 'dupcii test e-postası', $html, $text, 'test', now()]);
    $id = insert_id();
    $row = one('SELECT * FROM mail_queue WHERE id = ?', [$id]);
    q('UPDATE mail_queue SET locked_at = ? WHERE id = ?', [time(), $id]);
    $res = mail_send_batch([$row]);
    if (($res[$id] ?? null) === true) {
        q('UPDATE mail_queue SET sent_at = ?, locked_at = NULL WHERE id = ?', [now(), $id]);
        out(['message' => 'Test e-postası ' . $me['email'] . ' adresine gönderildi.']);
    }
    q('UPDATE mail_queue SET attempts = 3, error = ?, locked_at = NULL WHERE id = ?', [mb_substr((string)($res[$id] ?? 'Hata'), 0, 250), $id]);
    fail('Gönderilemedi: ' . ($res[$id] ?? 'bilinmeyen hata'));
}

function a_mail_log(): void
{
    need_admin();
    $rows = all('SELECT id, to_email, to_name, subject, kind, created_at, sent_at, attempts, error FROM mail_queue ORDER BY id DESC LIMIT 40');
    out(['log' => array_map(fn($r) => [
        'id' => (int)$r['id'], 'to' => $r['to_name'] . ' <' . $r['to_email'] . '>', 'subject' => $r['subject'], 'kind' => $r['kind'],
        'created_at' => $r['created_at'], 'sent_at' => $r['sent_at'],
        'status' => $r['sent_at'] ? 'sent' : ((int)$r['attempts'] >= 3 ? 'failed' : 'pending'), 'error' => $r['error'],
    ], $rows)]);
}
