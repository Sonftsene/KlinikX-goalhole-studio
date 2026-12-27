<?php
/**
 * dupcii — bildirim merkezi, işlem günlüğü, nöbet eşleştirme, zamanlanmış görevler ve yedekleme
 */
declare(strict_types=1);

/* =================================================================== */
/* Bildirimler                                                          */
/* =================================================================== */

/**
 * Liste kaydedilirken / yayımlanırken sorulan seçim (5.18.0): istekteki ntf {push, mail}; sonradan gelen tablo için NM_NTF.
 * null: sorulmadı (kendiliğinden eşitleme, NöbetMatik) — “Nöbet listesi güncellendiğinde” ayarı geçerlidir.
 */
function ntf_choice(): ?array
{
    global $IN;
    $c = $GLOBALS['NM_NTF'] ?? (is_array($IN) ? ($IN['ntf'] ?? null) : null);
    return is_array($c) ? ['push' => !empty($c['push']), 'mail' => !empty($c['mail'])] : null;
}
/** Liste bildirimi gitsin mi: sorulduysa seçim, sorulmadıysa ayar */
function ntf_roster_on(): bool
{
    $c = ntf_choice();
    return $c ? $c['push'] || $c['mail'] : event_on('notify_roster');
}

/**
 * Kişilere bildirim gönderir: uygulama içi kayıt (her zaman) + telefon bildirimi + e-posta.
 * $emailPolicy: 'instant' (yalnızca anlık bildirim seçenler), 'notoff' (bildirimi kapatmayanlar), 'always'
 */
function notify_users(array $users, string $kind, string $title, string $body, string $url, ?array $mail = null, string $emailPolicy = 'instant'): int
{
    $ch = in_array($kind, ['roster', 'shift'], true) ? ntf_choice() : null;
    if ($ch && !$ch['push'] && !$ch['mail']) return 0;
    if ($ch && !$ch['mail']) $mail = null;
    $pushIds = [];
    $mailTo = [];
    $seen = [];
    // Geri alınabilsin diye: aynı işlemde (istekte) giden bildirimler tek gönderim sayılır; gönderen kişi kaydedilir
    $nb = function_exists('nb_batch_on') && nb_batch_on();
    $by = null;
    if ($nb) {
        $GLOBALS['NM_NB_BATCH'] ??= bin2hex(random_bytes(6));
        $cu = function_exists('current_user') ? current_user() : null;
        $by = $cu && empty($cu['sa_virtual']) ? (int)$cu['id'] : null;
    }
    foreach ($users as $u) {
        $id = (int)$u['id'];
        if (isset($seen[$id])) continue;
        $seen[$id] = true;
        if ($nb) q('INSERT INTO notifications (user_id, title, body, url, kind, created_at, batch, by_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [$id, mb_substr($title, 0, 200), mb_substr($body, 0, 400), mb_substr($url, 0, 200), $kind, now(), $GLOBALS['NM_NB_BATCH'], $by]);
        else q('INSERT INTO notifications (user_id, title, body, url, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            [$id, mb_substr($title, 0, 200), mb_substr($body, 0, 400), mb_substr($url, 0, 200), $kind, now()]);
        $mode = $u['notify_mode'] ?? 'instant';
        $pushIds[] = $id; // telefon bildirimi: kişinin kategori tercihleri ve birim politikası (nb_push_filter); e-posta tercihinden bağımsız
        $okMail = $emailPolicy === 'always' || ($emailPolicy === 'notoff' && $mode !== 'off') || ($emailPolicy === 'instant' && $mode === 'instant');
        if ($okMail) $mailTo[] = $u;
    }
    if ($ch) foreach ($seen as $sid => $_) $GLOBALS['NM_NTF_TO'][$sid] = true; // kaç kişiye haber verildi
    if ($ch && !$ch['push']) $pushIds = [];
    $n = 0;
    if ($mail && $mailTo && mail_ready()) {
        $n = mail_queue_to($mailTo, $mail['subject'], $mail['heading'] ?? $title, $mail['lines'] ?? [$body], $mail['button'] ?? 'Portalda aç', base_url() . $url, $kind, false);
    }
    if ($pushIds && function_exists('nb_push_filter')) $pushIds = nb_push_filter($pushIds, $kind);
    if ($pushIds) push_after_response($pushIds);
    return $n; // kuyruğa alınan e-posta sayısı (uygulama içi bildirim sayısı değil)
}

function push_ready(): bool
{
    return setting('push_enabled', '1') === '1' && function_exists('push_send') && extension_loaded('openssl');
}

/** VAPID anahtarlarını (ilk kullanımda) üretir */
function push_keys(): ?array
{
    if (!function_exists('push_generate_vapid')) return null;
    $pub = setting('vapid_public');
    $priv = setting('vapid_private');
    if ($pub === '' || $priv === '') {
        try { $k = push_generate_vapid(); } catch (Throwable $e) { error_log('[dupcii] VAPID: ' . $e->getMessage()); return null; }
        set_setting('vapid_public', $k['public']);
        set_setting('vapid_private', $k['private_pem']);
        return $k;
    }
    return ['public' => $pub, 'private_pem' => $priv];
}

function push_after_response(array $userIds): void
{
    static $pending = [];
    static $registered = false;
    if (!push_ready()) return;
    // Kişi başına "şu andan beri" oluşan bildirimler telefona gider (aynı istekte birden çok bildirim tek push'ta)
    $since = date('Y-m-d H:i:s', time() - 2);
    foreach ($userIds as $id) $pending[(int)$id] = isset($pending[(int)$id]) ? min($pending[(int)$id], $since) : $since;
    if ($registered) return;
    $registered = true;
    register_shutdown_function(function () use (&$pending) {
        nm_after_response();
        try { function_exists('nb_dispatch') ? nb_dispatch($pending) : push_dispatch(array_keys($pending)); } catch (Throwable $e) { error_log('[dupcii] push: ' . $e->getMessage()); }
    });
}

function push_dispatch(array $userIds): int
{
    if (!$userIds || !push_ready()) return 0;
    $keys = push_keys();
    if (!$keys) return 0;
    $in = implode(',', array_map('intval', $userIds));
    $subs = all("SELECT p.id, p.endpoint FROM push_subscriptions p JOIN users u ON u.id = p.user_id AND u.status = 'active' WHERE p.user_id IN ($in)");
    if (!$subs) return 0;
    $from = setting('mail_from');
    $subject = filter_var($from, FILTER_VALIDATE_EMAIL) ? 'mailto:' . $from : base_url();
    $res = push_send(array_map(fn($s) => ['id' => (int)$s['id'], 'endpoint' => $s['endpoint']], $subs), $keys['public'], $keys['private_pem'], $subject);
    $ok = 0;
    foreach ($res as $id => $r) {
        if ($r === 'ok') { $ok++; q('UPDATE push_subscriptions SET last_ok = ? WHERE id = ?', [now(), $id]); }
        elseif ($r === 'gone') q('DELETE FROM push_subscriptions WHERE id = ?', [$id]);
    }
    return $ok;
}

/* =================================================================== */
/* İşlem günlüğü                                                        */
/* =================================================================== */

function audit(?array $me, string $action, string $target = '', string $detail = ''): void
{
    try {
        q('INSERT INTO audit_log (user_id, user_name, action, target, detail, ip, at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [$me['id'] ?? null, $me['name'] ?? null, $action, mb_substr($target, 0, 200), mb_substr($detail, 0, 255), client_ip(), now()]);
    } catch (Throwable $e) { /* günlük yazılamazsa işlem durmasın */ }
}

/* =================================================================== */
/* Nöbet listesindeki ad ↔ portal hesabı                               */
/* =================================================================== */

function name_tokens(string $s): array
{
    // Türkçe harf ve aksan farkları yok sayılır: 'DEMIR' = 'Demir', 'OZTURK' = 'Öztürk'
    $s = mb_strtolower(str_replace(['İ', 'I'], ['i', 'i'], $s), 'UTF-8');
    $s = strtr($s, ['ı' => 'i', 'ç' => 'c', 'ğ' => 'g', 'ö' => 'o', 'ş' => 's', 'ü' => 'u', 'â' => 'a', 'î' => 'i', 'û' => 'u', 'ê' => 'e', 'é' => 'e', "i\u{307}" => 'i']);
    $s = preg_replace('/[^\p{L}\s]+/u', ' ', $s);
    return array_values(array_filter(preg_split('/\s+/u', trim((string)$s)) ?: [], fn($t) => mb_strlen($t) >= 2));
}

/** Excel'deki ad ile hesap adı aynı kişi mi? (Türkçe harf duyarsız; ikinci adlar esnek) */
function names_match(string $a, string $b): bool
{
    $ta = name_tokens($a);
    $tb = name_tokens($b);
    if (!$ta || !$tb) return false;
    $ka = implode(' ', $ta); $kb = implode(' ', $tb);
    if ($ka === $kb) return true;
    // Kalıcı bağ (inc/mod_adbag.php): iki ad da bir hesaba bağlıysa yalnız aynı hesapsa eşleşir — ad değişse de bağ kopmaz,
    // benzer adlı iki farklı kişi de karışmaz
    if (function_exists('nl_map')) { $m = nl_map(); if ($m) { $ua = $m[$ka] ?? null; $ub = $m[$kb] ?? null; if ($ua !== null && $ub !== null) return $ua === $ub; } }
    if (count($ta) < 2 || count($tb) < 2) return false;
    [$short, $long] = count($ta) <= count($tb) ? [$ta, $tb] : [$tb, $ta];
    // ilk ve son adlar eşleşmeli, kısa addaki her parça uzun adda bulunmalı
    if ($short[0] !== $long[0] || end($short) !== end($long)) return false;
    foreach ($short as $t) if (!in_array($t, $long, true)) return false;
    return true;
}

/**
 * İletişim bilgisi gizliliği (KVKK): kişi cep telefonunu ekipten gizleyebilir (varsayılan görünür);
 * e-posta yalnız kişi izin verdiyse görünür (varsayılan gizli). Yöneticiler, sorumlular (editor) ve kişinin kendisi hep görür.
 * $u: users satırı (ui_prefs sütunu dahil), $viewer: isteği yapan
 */
function contact_vis(array $u, ?array $viewer): array
{
    if ($viewer && (in_array($viewer['role'] ?? '', ['admin', 'editor'], true) || (int)$viewer['id'] === (int)($u['id'] ?? 0))) return ['phone' => true, 'email' => true];
    $c = (json_decode((string)($u['ui_prefs'] ?? ''), true) ?: [])['contact'] ?? [];
    return ['phone' => !array_key_exists('phone', $c) || (bool)$c['phone'], 'email' => !empty($c['email'])];
}

/** Hesabın nöbet kayıtları (tarih aralığında) */
function shifts_for_user(array $u, string $from, string $to): array
{
    $rows = all('SELECT s.*, r.name AS roster_name FROM roster_shifts s JOIN rosters r ON r.id = s.roster_id AND r.parsed_file_id = s.file_id WHERE s.date >= ? AND s.date <= ? ORDER BY s.date, s.start_time', [$from, $to]);
    return array_values(array_filter($rows, fn($r) => names_match((string)$r['name'], (string)$u['name'])));
}

function shift_row_out(array $r): array
{
    return [
        'roster_id' => (int)$r['roster_id'], 'roster' => $r['roster_name'] ?? null, 'name' => $r['name'], 'title' => $r['title'],
        'date' => $r['date'], 'code' => $r['code'], 'label' => $r['label'], 'kind' => $r['kind'],
        'hours' => nm_hours($r['hours']), 'start' => $r['start_time'], 'end' => $r['end_time'],
    ];
}

/* =================================================================== */
/* Zamanlanmış görevler                                                 */
/* =================================================================== */

/** Görevleri en fazla 5 dakikada bir, sayfa yanıtından sonra çalıştır */
function jobs_after_response(): void
{
    static $registered = false;
    if ($registered) return;
    if ((int)setting('jobs_last', '0') > time() - 300) return;
    $registered = true;
    register_shutdown_function(function () {
        nm_after_response();
        try { run_jobs(); } catch (Throwable $e) { error_log('[dupcii] görev: ' . $e->getMessage()); }
    });
}

function run_jobs(bool $force = false): array
{
    // Aynı anda iki kez çalışmasın
    $lastRaw = (string)setting('jobs_last', '0');
    if (!$force && (int)$lastRaw > time() - 280) return [];
    // Aynı anda iki istek görevleri başlatmasın: zamanı yalnızca biri güncelleyebilir
    if (!one("SELECT k FROM settings WHERE k = 'jobs_last'")) set_setting('jobs_last', '0');
    $claimed = q("UPDATE settings SET v = ? WHERE k = 'jobs_last' AND v = ?", [(string)time(), $lastRaw === '' ? '0' : $lastRaw])->rowCount();
    setting('', '', true);
    if (!$force && $claimed !== 1) return [];
    if ($force && $claimed !== 1) set_setting('jobs_last', (string)time());
    $done = [];
    $today = date('Y-m-d');
    $hour = (int)date('G');
    if (setting('digest_on', '0') === '1' && $hour >= (int)setting('digest_hour', '7') && setting('digest_last') !== $today) {
        set_setting('digest_last', $today);
        $done['digest'] = job_digest();
    }
    if (setting('shift_remind_on', '1') === '1' && (!function_exists('nm_mod_on') || nm_mod_on('nobet')) && $hour >= (int)setting('shift_remind_hour', '18') && setting('shift_remind_last') !== $today) {
        set_setting('shift_remind_last', $today);
        $done['shift_remind'] = job_shift_remind();
    }
    // Günlük hatırlatmalar gece yarısı gitmesin: sabah özet saatinden (en erken 08:00) sonra
    if (setting('jobs_daily_last') !== $today && $hour >= max(8, (int)setting('digest_hour', '7'))) {
        set_setting('jobs_daily_last', $today);
        $done['auto_remind'] = job_auto_remind();
        $done['review'] = job_review();
    }
    if (setting('jobs_clean_last') !== $today) {
        set_setting('jobs_clean_last', $today);
        q('DELETE FROM notifications WHERE created_at < ?', [date('Y-m-d H:i:s', time() - 90 * 86400)]);
        q('DELETE FROM audit_log WHERE at < ?', [date('Y-m-d H:i:s', time() - 400 * 86400)]);
    }
    if (setting('backup_weekly', '1') === '1' && (int)setting('backup_last', '0') < time() - 7 * 86400) {
        set_setting('backup_last', (string)time());
        try { $done['backup'] = basename(backup_create(false, true, true)); } catch (Throwable $e) { error_log('[dupcii] yedek: ' . $e->getMessage()); }
    }
    if (function_exists('gs_job') && (!function_exists('nm_mod_on') || nm_mod_on('nobet'))) { try { $g = gs_job(); if ($g !== null) $done['gsync'] = $g; } catch (Throwable $e) { error_log('[dupcii] gsync: ' . $e->getMessage()); } }
    if (function_exists('swap_expire')) { try { swap_expire(); } catch (Throwable $e) { error_log('[dupcii] swap: ' . $e->getMessage()); } }
    // Modül görevleri: $GLOBALS['NM_JOBS'][ad] = işlev (dönen değer kayda yazılır)
    foreach ($GLOBALS['NM_JOBS'] ?? [] as $jn => $jf) {
        // Kapalı modülün görevi çalışmaz (ör. istekler kapalıysa dönem hatırlatması gitmez)
        if (($jm = $GLOBALS['NM_JOB_MODULE'][$jn] ?? null) && function_exists('nm_mod_on') && !nm_mod_on($jm)) continue;
        try { $r = $jf($force); if ($r !== null) $done[$jn] = $r; } catch (Throwable $e) { error_log('[dupcii] görev ' . $jn . ': ' . $e->getMessage()); } }
    if (mail_ready()) $done['mail'] = mail_flush(60);
    return $done;
}

/** Sabah özeti: "günlük özet" seçenlere tek e-posta + telefon bildirimi */
function job_digest(): int
{
    $users = active_users_sql("AND notify_mode = 'digest'");
    if (!$users) return 0;
    $today = date('Y-m-d');
    $tomorrow = date('Y-m-d', strtotime('+1 day'));
    $since = date('Y-m-d H:i:s', time() - 86400);
    $sent = 0;
    foreach ($users as $u) {
        $lines = [];
        $shifts = shifts_for_user($u, $today, $tomorrow);
        foreach ($shifts as $s) {
            if ($s['kind'] !== 'shift') continue;
            $lines[] = ($s['date'] === $today ? 'Bugün' : 'Yarın') . ' nöbetiniz: ' . $s['code'] . ($s['label'] ? ' (' . $s['label'] . ($s['start_time'] ? ', ' . $s['start_time'] . '–' . $s['end_time'] : '') . ')' : '');
        }
        $me = one('SELECT * FROM users WHERE id = ?', [$u['id']]);
        $p = [':me' => $u['id'], ':since' => $since];
        $vis = '';
        if (!in_array($u['role'], ['admin', 'editor'], true)) { $vis = ' AND (p.unit_id IS NULL OR p.unit_id = :vu)'; $p[':vu'] = (int)($me['unit_id'] ?? 0); }
        $new = all("SELECT p.title FROM posts p LEFT JOIN views v ON v.post_id = p.id AND v.user_id = :me WHERE p.status = 'published' AND v.user_id IS NULL AND p.published_at >= :since$vis ORDER BY p.published_at DESC LIMIT 6", $p);
        if ($new) $lines[] = 'Yeni duyurular: ' . implode(' · ', array_column($new, 'title'));
        $p2 = [':me' => $u['id']];
        $vis2 = '';
        if (!in_array($u['role'], ['admin', 'editor'], true)) { $vis2 = ' AND (p.unit_id IS NULL OR p.unit_id = :vu)'; $p2[':vu'] = (int)($me['unit_id'] ?? 0); }
        $todo = (int)val("SELECT COUNT(*) FROM posts p LEFT JOIN acks k ON k.post_id = p.id AND k.user_id = :me WHERE p.status = 'published' AND p.required = 1 AND k.user_id IS NULL$vis2", $p2);
        if ($todo) $lines[] = "Okumanızı bekleyen $todo zorunlu içerik var.";
        if (in_array($u['role'], ['admin', 'editor'], true)) {
            $pp = (int)val("SELECT COUNT(*) FROM posts WHERE status = 'pending'");
            if ($pp) $lines[] = "Onay bekleyen $pp içerik var.";
        }
        if ($u['role'] === 'admin') {
            $pu = (int)val("SELECT COUNT(*) FROM users WHERE status = 'pending'");
            if ($pu) $lines[] = "$pu yeni üyelik başvurusu var.";
        }
        if (!$lines) continue;
        $first = explode(' ', trim($u['name']))[0];
        notify_users([$u], 'digest', 'Günaydın ' . $first, $lines[0], '#/', [
            'subject' => 'Günlük özet · ' . date('d.m.Y'),
            'heading' => 'Günaydın ' . $first,
            'lines' => $lines,
            'button' => 'Portalı aç',
        ], 'notoff');
        $sent++;
    }
    return $sent;
}

/** Yarın nöbeti olanlara hatırlatma */
function job_shift_remind(): int
{
    $tomorrow = date('Y-m-d', strtotime('+1 day'));
    $rows = all("SELECT s.*, r.name AS roster_name FROM roster_shifts s JOIN rosters r ON r.id = s.roster_id AND r.parsed_file_id = s.file_id WHERE s.date = ? AND s.kind IN ('shift', 'role')", [$tomorrow]);
    if (!$rows) return 0;
    $users = active_users_sql();
    $sent = 0;
    foreach ($users as $u) {
        // Kendi hatırlatma saatini seçen kişiye kişisel görev (mod_prefs) gönderir
        if (function_exists('remind_skip_default') && remind_skip_default((int)$u['id'])) continue;
        $mine = array_values(array_filter($rows, fn($r) => names_match((string)$r['name'], (string)$u['name'])));
        if (!$mine) continue;
        $s = $mine[0];
        $what = $s['code'] . ($s['label'] ? ' · ' . $s['label'] : '') . ($s['start_time'] ? ' · ' . $s['start_time'] . '–' . $s['end_time'] : '');
        notify_users([$u], 'shift', 'Yarın nöbetiniz var', $what . ' (' . $s['roster_name'] . ')', '#/nobetim', [
            'subject' => 'Hatırlatma: yarın nöbetiniz var (' . $s['code'] . ')',
            'heading' => 'Yarın nöbetiniz var',
            'lines' => [date('d.m.Y', strtotime($tomorrow)) . ': ' . $what, 'Liste: ' . $s['roster_name']],
            'button' => 'Nöbetlerimi gör',
        ], 'notoff');
        $sent++;
    }
    return $sent;
}

/** Zorunlu okumayı N gün içinde okumayanlara bir kez otomatik hatırlatma */
function job_auto_remind(): int
{
    $days = (int)setting('auto_remind_days', '3');
    if ($days <= 0) return 0;
    $posts = all("SELECT * FROM posts WHERE status = 'published' AND required = 1 AND auto_reminded = 0 AND published_at <= ?", [date('Y-m-d H:i:s', time() - $days * 86400)]);
    $sent = 0;
    foreach ($posts as $p) {
        q('UPDATE posts SET auto_reminded = 1 WHERE id = ?', [$p['id']]);
        $params = [':pid' => $p['id']];
        $unitCond = '';
        if ($p['unit_id'] !== null) { $unitCond = ' AND u.unit_id = :unit'; $params[':unit'] = (int)$p['unit_id']; }
        $missing = all("SELECT u.id, u.name, u.email, u.email_notify, u.notify_mode, u.push_on, u.role, u.unit_id FROM users u WHERE u.status = 'active'$unitCond AND u.id <> :author AND NOT EXISTS (SELECT 1 FROM acks k WHERE k.post_id = :pid AND k.user_id = u.id)", $params + [':author' => (int)$p['author_id']]); // paylaşana hatırlatma gitmez (4.66.13)
        if (!$missing) continue;
        notify_users($missing, 'remind', 'Hatırlatma: ' . $p['title'], 'Zorunlu okuma — henüz onaylamadınız.', '#/p/' . $p['id'], [
            'subject' => 'Hatırlatma: ' . $p['title'],
            'heading' => 'Okumanızı bekleyen bir içerik var',
            'lines' => ['“' . $p['title'] . '” zorunlu okuma olarak paylaşıldı ve henüz onayınızı almadık. Lütfen okuyup “Okudum, anladım” ile onaylayın.'],
            'button' => 'Şimdi oku',
        ], 'notoff');
        $sent += count($missing);
    }
    return $sent;
}

/** Belge geçerlilik / gözden geçirme tarihi uyarıları */
function job_review(): int
{
    $warn = max(1, (int)setting('review_warn_days', '14'));
    $today = date('Y-m-d');
    $limit = date('Y-m-d', strtotime("+$warn days"));
    $posts = all("SELECT * FROM posts WHERE status = 'published' AND review_at IS NOT NULL AND review_at <= ?", [$limit]);
    $sent = 0;
    foreach ($posts as $p) {
        $expired = $p['review_at'] <= $today;
        $tag = ($expired ? 'expired:' : 'warn:') . $p['review_at'];
        if ($p['review_notified'] === $tag) continue;
        q('UPDATE posts SET review_notified = ? WHERE id = ?', [$tag, $p['id']]);
        $to = active_users_sql("AND (role = 'admin' OR id = " . (int)$p['author_id'] . ')');
        $when = date('d.m.Y', strtotime($p['review_at']));
        $t = $expired ? 'Gözden geçirme tarihi geçti: ' . $p['title'] : 'Gözden geçirme yaklaşıyor: ' . $p['title'];
        notify_users($to, 'review', $t, 'Geçerlilik tarihi: ' . $when, '#/p/' . $p['id'], [
            'subject' => $t,
            'heading' => $expired ? 'Belgenin gözden geçirme tarihi geçti' : 'Belgenin gözden geçirme tarihi yaklaşıyor',
            'lines' => ['“' . $p['title'] . '” için belirlenen tarih: ' . $when . '.', 'Belgeyi güncelleyip yeni tarih girebilir veya geçerliliğini uzatabilirsiniz.'],
            'button' => 'Belgeyi aç',
        ], 'notoff');
        $sent++;
    }
    return $sent;
}

/* =================================================================== */
/* Yedekleme                                                            */
/* =================================================================== */

function backup_dir(): string
{
    $d = nm_data_dir() . '/backups';
    if (!is_dir($d)) mkdir($d, 0755, true);
    if (!is_file($d . '/.htaccess')) file_put_contents($d . '/.htaccess', "<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n    Deny from all\n</IfModule>\n");
    return $d;
}

/** Veritabanının tutarlı bir kopyasını (SQLite dosyası veya MySQL SQL dökümü) üretir */
function backup_database_file(string $tmpDir): string
{
    if (DB_DRIVER === 'mysql') {
        $path = $tmpDir . '/dupcii-veritabani.sql';
        $fh = fopen($path, 'w');
        fwrite($fh, "-- dupcii MySQL yedeği " . now() . "\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\n\n");
        foreach (db()->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN) as $t) {
            $create = db()->query("SHOW CREATE TABLE `$t`")->fetch(PDO::FETCH_NUM)[1];
            fwrite($fh, "DROP TABLE IF EXISTS `$t`;\n$create;\n");
            // Büyük tablolar belleği doldurmasın: satırları tamponlamadan oku
            db()->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, false);
            $st = db()->query("SELECT * FROM `$t`");
            while ($row = $st->fetch(PDO::FETCH_ASSOC)) {
                if ($t === 'users' && array_key_exists('pay_rates', $row)) $row['pay_rates'] = null; // kişiye özel ücretler yedeğe girmez
                if ($t === 'notifications' && in_array($row['kind'] ?? '', ['chat', 'call'], true)) $row['body'] = ''; // KVKK: mesaj önizlemesi yedeğe girmez
                $vals = array_map(fn($v) => $v === null ? 'NULL' : db()->quote((string)$v), $row);
                fwrite($fh, "INSERT INTO `$t` (`" . implode('`,`', array_keys($row)) . '`) VALUES (' . implode(',', $vals) . ");\n");
            }
            $st->closeCursor();
            db()->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, true);
            fwrite($fh, "\n");
        }
        fclose($fh);
        return $path;
    }
    $path = $tmpDir . '/dupcii-veritabani.sqlite';
    @unlink($path);
    try {
        db()->exec('VACUUM INTO ' . db()->quote($path));
    } catch (Throwable $e) {
        db()->exec('PRAGMA wal_checkpoint(FULL)');
        copy(sqlite_path(), $path);
    }
    // Kişiye özel ücretler yöneticinin indirdiği yedekte bulunmasın (silinen değerler dosyada kalmasın diye VACUUM)
    try {
        $c = new PDO('sqlite:' . $path);
        $c->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $c->exec('UPDATE users SET pay_rates = NULL');
        // KVKK: sohbet / arama bildirimlerindeki mesaj önizlemesi yöneticinin indirdiği yedeğe girmez (4.62.0)
        $c->exec("UPDATE notifications SET body = '' WHERE kind IN ('chat', 'call')");
        $c->exec('VACUUM');
        $c = null;
    } catch (Throwable $e) { error_log('[dupcii] yedek ücret temizliği: ' . $e->getMessage()); }
    return $path;
}

/** Yedek ZIP'i oluşturur. $withFiles: yüklenen dosyalar da eklensin mi. Döner: zip yolu */
function backup_create(bool $withFiles, bool $keep, bool $auto = false): string
{
    if (!class_exists('ZipArchive')) throw new RuntimeException('Sunucuda ZIP desteği yok; yalnızca veritabanı indirilebilir.');
    if (function_exists('set_time_limit')) @set_time_limit(0);
    $dir = backup_dir();
    $tmp = $dir . '/tmp-' . bin2hex(random_bytes(4));
    mkdir($tmp);
    $dbFile = backup_database_file($tmp);
    // Ad tahmin edilemesin (sunucu .htaccess'i yok sayarsa bile yedek indirilemesin)
    $name = 'dupcii-yedek-' . date('Y-m-d-His') . '-' . bin2hex(random_bytes(6)) . ($withFiles ? '-tam' : '') . ($auto ? '-oto' : '') . '.zip';
    $zipPath = ($keep ? $dir : $tmp) . '/' . $name;
    $zip = new ZipArchive();
    if ($zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) throw new RuntimeException('Yedek dosyası oluşturulamadı.');
    $zip->addFile($dbFile, basename($dbFile));
    $zip->addFromString('BENIOKU.txt', "dupcii yedeği — " . now() . "\n\nGeri yüklemek için:\n- SQLite: data/.dbname.php dosyasında yazan adı bulun (ör. nm-....sqlite). Bu yedekteki dupcii-veritabani.sqlite dosyasını o adla yeniden adlandırıp data/ klasöründeki dosyanın yerine koyun; varsa aynı adlı -wal ve -shm dosyalarını silin.\n- MySQL: phpMyAdmin > İçe aktar ile .sql dosyasını yükleyin.\n" . ($withFiles ? "- uploads/ klasörünü sitenizdeki uploads/ klasörünün yerine koyun.\n" : "- Bu yedek yalnızca veritabanını içerir; dosyalar için 'Dosyalar dahil' yedeği alın.\n"));
    if ($withFiles) {
        foreach (glob(nm_upload_dir() . '/*.bin') ?: [] as $f) $zip->addFile($f, 'uploads/' . basename($f));
        foreach (glob(nm_upload_dir() . '/2*') ?: [] as $f) if (is_file($f) && !str_ends_with($f, '.bin')) $zip->addFile($f, 'uploads/' . basename($f));
        foreach (glob(nm_upload_dir() . '/avatars/*') ?: [] as $f) if (is_file($f)) $zip->addFile($f, 'uploads/avatars/' . basename($f));
        foreach (glob(nm_upload_dir() . '/brand/*') ?: [] as $f) if (is_file($f)) $zip->addFile($f, 'uploads/brand/' . basename($f));
    }
    $zip->close();
    @unlink($dbFile);
    if ($keep) {
        @rmdir($tmp);
        // Son 4 otomatik ve son 8 elle alınmış yedek saklanır (elle alınanlar otomatikleri silmez)
        $all = array_merge(glob($dir . '/dupcii-yedek-*.zip') ?: [], glob($dir . '/nobetmed-yedek-*.zip') ?: []);
        usort($all, fn($a, $b) => filemtime($b) <=> filemtime($a));
        $autos = array_values(array_filter($all, fn($f) => str_ends_with($f, '-oto.zip')));
        $manual = array_values(array_filter($all, fn($f) => !str_ends_with($f, '-oto.zip')));
        foreach (array_merge(array_slice($autos, 4), array_slice($manual, 8)) as $old) @unlink($old);
    }
    return $zipPath;
}

function backup_list(): array
{
    $out = [];
    foreach (array_merge(glob(backup_dir() . '/dupcii-yedek-*.zip') ?: [], glob(backup_dir() . '/nobetmed-yedek-*.zip') ?: []) as $f) {
        $out[] = ['name' => basename($f), 'size' => filesize($f), 'at' => date('Y-m-d H:i:s', filemtime($f))];
    }
    usort($out, fn($a, $b) => strcmp($b['name'], $a['name']));
    return $out;
}
