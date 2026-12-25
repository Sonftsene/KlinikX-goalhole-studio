<?php
/**
 * Birim değiştirme (4.63.0) — bir kişinin hesabı birimden birime / hastaneden hastaneye taşınır.
 *
 *  - Kişi Hesabım › Birim değiştir'den yeni birimin davet bağlantısını ya da birim kodunu girer; eski hesabı bu sırada
 *    normal çalışır (boşluk yok). İstek merkezde durur (mv_requests); yeni birimin yöneticisi onaylar ya da reddeder.
 *  - Onayda hesap yeni birime kopyalanır (ad, e-posta, şifre, Google bağı, telefon, fotoğraf, bildirim ve görünüm tercihleri),
 *    e-posta dizini yeni birimi gösterir, abonelik taşınır. Eski birimde kişi silinmez: "Ayrıldı → X birimi" diye arşivlenir
 *    (status 'left'; yalnız ad kalır — geçmiş nöbetler, sayımlar, kayıtlar ada bağlı olduğu için). Kişisel alanlar silinir.
 *  - Eski birimdeki geçmiş yeni hesaptan GÖRÜNMEZ (KVKK: veri birimde kalır).
 *  - Yönetici kişiyi "birimden çıkarırsa" hesap silinmez: 'waiting' (birim bekleniyor) olur. Kişi giriş yapar ama yalnız sade
 *    bir ekran görür (yeni birim kodu, şifre, verilerimi indir, hesabı sil). 180 gün içinde bir birime geçmezse hesap silinir.
 *  - Sistem yöneticisi kişiyi elle taşıyabilir (onay beklemeden).
 *  - Yalnız çok birimli (SQLite) kurulumda.
 */
declare(strict_types=1);

const TM_WAIT_DAYS = 180;     // birim bekleyen hesap bu süre sonunda silinir
const TM_REQ_DAYS = 30;       // yanıtlanmayan istek bu süre sonunda düşer
const TM_ROLES = ['admin', 'editor', 'member'];

function tm_on(): bool { return function_exists('nm_multi') && nm_multi(); }

/** Merkez tabloları */
function tm_ensure(): void
{
    static $done = false;
    if ($done || !tm_on()) return;
    $done = true;
    $p = merkez();
    $p->exec("CREATE TABLE IF NOT EXISTS mv_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, src_tkey TEXT NOT NULL, src_uid INTEGER NOT NULL, dst_tkey TEXT NOT NULL,
        name TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', invite TEXT NULL, status TEXT NOT NULL DEFAULT 'pending',
        via TEXT NOT NULL DEFAULT 'kisi', reason TEXT NOT NULL DEFAULT '', decided_by TEXT NOT NULL DEFAULT '', dst_uid INTEGER NULL,
        created_at TEXT NOT NULL, decided_at TEXT NULL)");
    $p->exec('CREATE INDEX IF NOT EXISTS mv_req_src ON mv_requests (src_tkey, src_uid, status)');
    $p->exec('CREATE INDEX IF NOT EXISTS mv_req_dst ON mv_requests (dst_tkey, status)');
    // Başka birime gidecek bildirimler: o birimin isteği / görevi teslim eder (bir istek yalnız kendi birim veritabanını açar)
    $p->exec("CREATE TABLE IF NOT EXISTS mv_outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, tkey TEXT NOT NULL, uid INTEGER NULL, title TEXT NOT NULL, body TEXT NOT NULL,
        url TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'move', mail INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, sent_at TEXT NULL)");
    $p->exec('CREATE INDEX IF NOT EXISTS mv_out_t ON mv_outbox (tkey, sent_at)');
}

function tm_x(PDO $p, string $sql, array $a = []): PDOStatement { $st = $p->prepare($sql); $st->execute($a); return $st; }
function tm_cols(PDO $p, string $table): array { return array_column(tm_x($p, 'PRAGMA table_info(' . $table . ')')->fetchAll(PDO::FETCH_ASSOC), 'name'); }

/** Eski sürümden kalmış (henüz hiç açılmamış) birim veritabanında arşiv sütunları */
function tm_cols_ensure(PDO $p): void
{
    $c = tm_cols($p, 'users');
    foreach (['left_at' => 'left_at VARCHAR(19) NULL', 'left_to' => 'left_to VARCHAR(160) NULL'] as $k => $def) {
        if (!in_array($k, $c, true)) { try { $p->exec('ALTER TABLE users ADD COLUMN ' . $def); } catch (Throwable $e) { /* aynı anda eklendi */ } }
    }
}

function tm_unit_label(array $t): string
{
    $h = (string)($t['hospital_name'] ?? '');
    return (string)$t['name'] . ($h !== '' && $h !== (string)$t['name'] ? ' · ' . $h : '');
}

/** Giriş yapmış kişi: etkin hesap ya da birim bekleyen hesap (sistem yöneticisi değil) */
function tm_me(): array
{
    if (!tm_on()) fail('Birim değiştirme bu kurulumda yok (tek birimli kurulum).', 404);
    $me = current_user() ?: nm_waiting_user();
    if (!$me) fail('Bu işlem için giriş yapmalısınız.', 401);
    if (!empty($me['sa_virtual'])) fail('Sistem yöneticisi bu işlemi birimde yapamaz (birimin bir kişisi değildir).', 403);
    return $me;
}

/* ---------------- Birim kodu / davet bağlantısı ---------------- */

/** @return array{0: array, 1: ?string} [hedef birim, davet anahtarı] */
function tm_resolve(string $in): array
{
    $in = trim($in);
    if ($in === '') fail('Yeni biriminizin davet bağlantısını ya da birim kodunu yazın.');
    $key = ''; $inv = null;
    if (preg_match('~[?&#]~', $in) || stripos($in, 'http') === 0 || strpos($in, '/') !== false) {
        $q = (string)(parse_url(strpos($in, '://') === false ? 'https://x/' . ltrim($in, '/') : $in, PHP_URL_QUERY) ?? '');
        parse_str($q, $pv);
        $key = mb_strtolower(trim((string)($pv['b'] ?? '')));
        $inv = trim((string)($pv['davet'] ?? ($pv['invite'] ?? '')));
        if ($inv === '' || !preg_match('/^[A-Za-z0-9_-]{8,40}$/', $inv)) $inv = null;
        if ($key === '' && $inv !== null) $key = (string)nm_tenant_default()['tkey']; // varsayılan birimin bağlantısında birim ipucu yok
    } else {
        $key = mb_strtolower(preg_replace('/[\s-]+/', '', $in));
    }
    $t = $key !== '' ? nm_tenant_by_key($key) : null;
    if (!$t) fail('Bu kodla bir birim bulunamadı. Kodu ya da bağlantıyı yeni biriminizin yöneticisinden alın.', 404);
    return [$t, $inv];
}

/** Hedef birimde davet geçerli mi (yalnız okunur) */
function tm_peek_invite(PDO $p, ?string $token): ?array
{
    if (!$token) return null;
    try { $r = tm_x($p, 'SELECT * FROM invites WHERE token = ? AND revoked = 0', [$token])->fetch(PDO::FETCH_ASSOC); } catch (Throwable $e) { return null; }
    if (!$r || ($r['expires'] && $r['expires'] < now()) || (int)$r['uses'] >= (int)$r['max_uses']) return null;
    return $r;
}

/** Hedef birim istek alabilir mi; [birim, davet satırı, veritabanı] */
function tm_target(string $code, array $me): array
{
    [$t, $tok] = tm_resolve($code);
    $here = nm_tenant();
    if ((string)$t['tkey'] === (string)$here['tkey']) fail('Bu zaten şu anki biriminiz.');
    if (nm_tenant_frozen($t)) fail('Bu birim şu anda kullanıma kapalı. Yöneticisiyle görüşün.', 423);
    $p = nm_tenant_peek($t);
    if (!$p) fail('Bu birim henüz kullanıma açılmamış.', 409);
    $inv = tm_peek_invite($p, $tok);
    if ($tok && !$inv) fail('Bu davet bağlantısı geçersiz, kullanılmış ya da süresi dolmuş. Yeni biriminizin yöneticisinden yeni bağlantı isteyin.', 409);
    if ($inv && $inv['kind'] === 'personal' && !empty($inv['email']) && mb_strtolower((string)$inv['email']) !== mb_strtolower((string)$me['email']))
        fail('Bu kişisel davet başka bir e-posta adresi için hazırlanmış.', 409);
    $reg = 'approval';
    try { $st = $p->prepare("SELECT v FROM settings WHERE k = 'registration'"); $st->execute(); $reg = (string)($st->fetchColumn() ?: 'approval'); } catch (Throwable $e) { /* */ }
    if ($reg === 'closed' && !$inv) fail('Bu birim yeni üyeye kapalı. Yöneticisinden davet bağlantısı isteyip bağlantıyı buraya yapıştırın.', 403);
    return [$t, $inv, $p];
}

/* ---------------- İstekler (merkez) ---------------- */

function tm_req(int $id): ?array { tm_ensure(); return m_one('SELECT * FROM mv_requests WHERE id = ?', [$id]); }

function tm_req_out(array $r, bool $forDst = false): array
{
    $dst = nm_tenant_by_key((string)$r['dst_tkey']);
    $src = nm_tenant_by_key((string)$r['src_tkey']);
    $o = ['id' => (int)$r['id'], 'status' => (string)$r['status'], 'created_at' => (string)$r['created_at'], 'decided_at' => $r['decided_at'],
        'reason' => (string)$r['reason'], 'to' => $dst ? tm_unit_label($dst) : 'Kapatılmış birim', 'via' => (string)$r['via'],
        'expires' => date('Y-m-d H:i:s', strtotime((string)$r['created_at']) + TM_REQ_DAYS * 86400)];
    if ($forDst) $o += ['name' => (string)$r['name'], 'email' => (string)$r['email'], 'title' => (string)$r['title'], 'from' => $src ? tm_unit_label($src) : 'Kapatılmış birim',
        'invite' => $r['invite'] ? true : false];
    return $o;
}

/** Süresi geçen istekleri düşür; sonuçlanmış eski kayıtları (90 gün) sil */
function tm_req_tidy(): void
{
    tm_ensure();
    m_q("UPDATE mv_requests SET status = 'expired', decided_at = ? WHERE status = 'pending' AND created_at < ?", [now(), date('Y-m-d H:i:s', time() - TM_REQ_DAYS * 86400)]);
    m_q("DELETE FROM mv_requests WHERE status <> 'pending' AND COALESCE(decided_at, created_at) < ?", [date('Y-m-d H:i:s', time() - 90 * 86400)]);
    m_q('DELETE FROM mv_outbox WHERE sent_at IS NOT NULL AND sent_at < ?', [date('Y-m-d H:i:s', time() - 30 * 86400)]);
}

/** Kişinin bekleyen isteği (bu birimden) */
function tm_pending_of(array $me): ?array
{
    tm_ensure();
    return m_one("SELECT * FROM mv_requests WHERE src_tkey = ? AND src_uid = ? AND status = 'pending' ORDER BY id DESC LIMIT 1", [(string)nm_tenant()['tkey'], (int)$me['id']]);
}

/** Hesap silinince / kişi çıkınca bekleyen istekleri kapat */
function tm_on_delete(int $uid, string $why = 'Hesap silindi'): void
{
    if (!tm_on()) return;
    try { tm_ensure(); m_q("UPDATE mv_requests SET status = 'cancelled', reason = ?, decided_at = ? WHERE src_tkey = ? AND src_uid = ? AND status = 'pending'", [$why, now(), (string)nm_tenant()['tkey'], $uid]); }
    catch (Throwable $e) { error_log('[dupcii] birim değiştirme isteği kapatma: ' . $e->getMessage()); }
}

/* ---------------- Birimler arası bildirim kutusu ---------------- */

function tm_outbox(string $tkey, ?int $uid, string $title, string $body, string $url = '', string $kind = 'move', bool $mail = true): void
{
    try {
        tm_ensure();
        m_q('INSERT INTO mv_outbox (tkey, uid, title, body, url, kind, mail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [$tkey, $uid, mb_substr($title, 0, 200), mb_substr($body, 0, 1000), $url, $kind, $mail ? 1 : 0, now()]);
        if (!empty($GLOBALS['NM_DB_OPEN']) && (string)(($GLOBALS['NM_T'] ?? [])['tkey'] ?? '') === $tkey) tm_outbox_flush();
    } catch (Throwable $e) { error_log('[dupcii] birim değiştirme bildirimi: ' . $e->getMessage()); }
}

function tm_outbox_flush(): void
{
    if (!tm_on() || !function_exists('notify_users')) return;
    tm_ensure();
    $tk = (string)nm_tenant()['tkey'];
    $rows = m_all('SELECT * FROM mv_outbox WHERE tkey = ? AND sent_at IS NULL ORDER BY id LIMIT 30', [$tk]);
    $admins = null;
    foreach ($rows as $r) {
        if (m_q('UPDATE mv_outbox SET sent_at = ? WHERE id = ? AND sent_at IS NULL', [now(), $r['id']])->rowCount() !== 1) continue;
        $to = $r['uid'] !== null ? all("SELECT * FROM users WHERE id = ? AND status IN ('active', 'waiting')", [(int)$r['uid']]) : ($admins ??= all("SELECT * FROM users WHERE role = 'admin' AND status = 'active'"));
        if (!$to && $r['uid'] === null) $to = nm_sa_mail_rows(); // yöneticisiz birim: sistem yöneticisine e-posta
        if (!$to) continue;
        try {
            notify_users($to, (string)$r['kind'], (string)$r['title'], (string)$r['body'], (string)$r['url'],
                (int)$r['mail'] === 1 ? ['subject' => (string)$r['title'], 'heading' => (string)$r['title'], 'lines' => [(string)$r['body']], 'button' => 'Uygulamayı aç'] : null, 'notoff');
        } catch (Throwable $e) { error_log('[dupcii] birim değiştirme bildirimi teslim: ' . $e->getMessage()); }
    }
}

/* ---------------- Kişi: istek, durum, iptal ---------------- */

function tm_state_out(array $me): array
{
    tm_ensure();
    $t = nm_tenant();
    $pend = tm_pending_of($me);
    $last = $pend ? null : m_one("SELECT * FROM mv_requests WHERE src_tkey = ? AND src_uid = ? AND status IN ('rejected', 'expired') AND decided_at > ? ORDER BY id DESC LIMIT 1",
        [(string)$t['tkey'], (int)$me['id'], date('Y-m-d H:i:s', time() - 30 * 86400)]);
    $o = ['unit' => tm_unit_label($t), 'pending' => $pend ? tm_req_out($pend) : null, 'last' => $last ? tm_req_out($last) : null,
        'waiting' => ($me['status'] ?? '') === 'waiting', 'is_admin' => ($me['role'] ?? '') === 'admin' && ($me['status'] ?? '') === 'active',
        'last_admin' => ($me['role'] ?? '') === 'admin' && ($me['status'] ?? '') === 'active' && nm_last_admin_locked((int)val("SELECT COUNT(*) FROM users WHERE role = 'admin' AND status = 'active'"))];
    if ($o['waiting']) {
        $since = (string)($me['left_at'] ?? '') ?: now();
        $o['since'] = $since;
        $o['delete_at'] = date('Y-m-d', strtotime($since) + TM_WAIT_DAYS * 86400);
        $o['name'] = (string)$me['name'];
        $o['email'] = (string)$me['email'];
        $o['has_password'] = !empty($me['password_hash']);
        if (function_exists('bl_sub') && bl_on()) {
            $s = bl_sub(bl_pkey((string)$t['tkey'], (int)$me['id']));
            $o['sub'] = $s['updated_at'] === null ? null : ['status' => (string)$s['status'], 'txt' => BL_STATUS_TXT[$s['status']] ?? (string)$s['status'],
                'ends' => $s['status'] === 'trial' ? $s['trial_ends'] : ($s['status'] === 'active' ? $s['current_end'] : null)];
        }
    }
    return $o;
}

function a_move_state(): void { $me = tm_me(); out(tm_state_out($me)); }

/** Kodu / bağlantıyı çöz: kişi hangi birime istek göndereceğini görsün */
function a_move_check(): void
{
    $me = tm_me();
    tm_rate($me);
    [$t, $inv] = tm_target(s('code', 600), $me);
    out(['unit' => (string)$t['name'], 'hospital' => (string)($t['hospital_name'] ?? ''), 'same_hospital' => (int)$t['hospital_id'] === (int)nm_tenant()['hospital_id'],
        'invite' => $inv ? ($inv['kind'] === 'personal' ? 'personal' : 'general') : null]);
}

/** Kod denemesi sınırı: kişi başına saatte 20 */
function tm_rate(array $me): void
{
    $k = 'mv:' . (int)$me['id'];
    if ((int)val('SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND at > ?', [$k, time() - 3600]) >= 20) fail('Çok fazla deneme. Lütfen bir saat sonra tekrar deneyin.', 429);
    q('INSERT INTO login_attempts (ip, email, at) VALUES (?, ?, ?)', [$k, 'mv:', time()]);
}

function a_move_request(): void
{
    $me = tm_me();
    if (!in_array($me['status'], ['active', 'waiting'], true)) fail('Hesabınız bu işlem için uygun değil.', 403);
    tm_rate($me);
    if ($me['role'] === 'admin' && $me['status'] === 'active' && nm_last_admin_locked((int)val("SELECT COUNT(*) FROM users WHERE role = 'admin' AND status = 'active'")))
        fail('Bu birimin tek yöneticisisiniz. Önce Kullanıcılar sayfasından başka birini yönetici yapın; sonra birim değiştirebilirsiniz.', 409);
    [$t, $inv] = tm_target(s('code', 600), $me);
    $title = $me['title_id'] ? (string)(val('SELECT name FROM titles WHERE id = ?', [(int)$me['title_id']]) ?: '') : '';
    tm_ensure();
    $here = (string)nm_tenant()['tkey'];
    // Tek bekleyen istek: yenisi eskisinin yerine geçer
    m_q("UPDATE mv_requests SET status = 'cancelled', reason = 'Yeni istek gönderildi', decided_at = ? WHERE src_tkey = ? AND src_uid = ? AND status = 'pending'", [now(), $here, (int)$me['id']]);
    m_q('INSERT INTO mv_requests (src_tkey, src_uid, dst_tkey, name, email, title, invite, status, via, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [$here, (int)$me['id'], (string)$t['tkey'], (string)$me['name'], mb_strtolower((string)$me['email']), $title, $inv ? (string)$inv['token'] : null, 'pending', 'kisi', now()]);
    tm_outbox((string)$t['tkey'], null, 'Birim geçiş isteği: ' . $me['name'], $me['name'] . ' (' . tm_unit_label(nm_tenant()) . ') biriminize geçmek istiyor. Kullanıcılar sayfasından onaylayın ya da reddedin.', '#/yonetim/kullanicilar', 'pending_user');
    audit($me, 'move.request', (string)$t['name'], tm_unit_label($t));
    out(tm_state_out($me));
}

function a_move_cancel(): void
{
    $me = tm_me();
    tm_ensure();
    $n = m_q("UPDATE mv_requests SET status = 'cancelled', reason = 'Kişi vazgeçti', decided_at = ? WHERE src_tkey = ? AND src_uid = ? AND status = 'pending'", [now(), (string)nm_tenant()['tkey'], (int)$me['id']])->rowCount();
    if ($n) audit($me, 'move.cancel', $me['name']);
    out(tm_state_out($me));
}

/* ---------------- Birim bekleyen kişi: şifre, hesabı sil ---------------- */

function tm_need_waiting(): array
{
    $w = tm_on() ? nm_waiting_user() : null;
    if (!$w) fail('Bu işlem için giriş yapmalısınız.', 401);
    return $w;
}

function a_move_password(): void
{
    global $IN;
    $w = tm_need_waiting();
    $cur = (string)($IN['current'] ?? '');
    $new = (string)($IN['password'] ?? '');
    if (!empty($w['password_hash']) && !password_verify($cur, (string)$w['password_hash'])) fail('Mevcut şifre hatalı.');
    if (empty($w['password_hash']) && time() - (int)($_SESSION['login_at'] ?? 0) > 900) fail('Güvenlik için çıkış yapıp yeniden giriş yapın; sonra şifrenizi belirleyin.', 403);
    if (mb_strlen($new) < 8) fail('Şifre en az 8 karakter olmalıdır.');
    if (!empty($w['password_hash']) && password_verify($new, (string)$w['password_hash'])) fail('Yeni şifre mevcut şifrenizden farklı olmalıdır.');
    q('UPDATE users SET password_hash = ?, must_change = 0 WHERE id = ?', [password_hash($new, PASSWORD_DEFAULT), $w['id']]);
    q('UPDATE password_resets SET used = 1 WHERE user_id = ?', [$w['id']]);
    if (function_exists('us_revoke_user')) us_revoke_user((int)$w['id'], 'password', true);
    out();
}

/** Birim bekleyen kişi hesabını kendisi silebilir (artık bir birimin kişisi değil; silme talebini onaylayacak yönetici yok) */
function a_move_delete(): void
{
    global $IN;
    $w = tm_need_waiting();
    $pw = (string)($IN['password'] ?? '');
    if (!empty($w['password_hash']) ? !password_verify($pw, (string)$w['password_hash']) : time() - (int)($_SESSION['login_at'] ?? 0) > 900)
        fail(!empty($w['password_hash']) ? 'Şifre hatalı.' : 'Güvenlik için çıkış yapıp yeniden giriş yapın; sonra hesabınızı silin.', 403);
    tm_delete_account($w, 'Kişi kendi hesabını sildi (birim bekleniyordu)');
    $_SESSION = ['csrf' => bin2hex(random_bytes(24))];
    session_regenerate_id(true);
    out(['csrf' => $_SESSION['csrf']]);
}

/** Hesabı ve kişisel kayıtlarını sil (yönetici silmesiyle aynı) */
function tm_delete_account(array $u, string $why): void
{
    $id = (int)$u['id'];
    foreach (['acks', 'views', 'saves', 'passkeys', 'push_subscriptions', 'notifications', 'password_resets', 'push_state', 'presence', 'ku_day'] as $t) { try { q("DELETE FROM $t WHERE user_id = ?", [$id]); } catch (Throwable $e) { /* tablo yok */ } }
    try { q('UPDATE user_sessions SET revoked_at = ?, reason = ? WHERE user_id = ? AND revoked_at IS NULL', [now(), 'deleted', $id]); } catch (Throwable $e) { /* */ }
    if (function_exists('is_user_gone')) is_user_gone((int)$id); // birim sorunları silinmez, yalnız hesap bağı kopar (5.9.12)
    if (function_exists('avatar_delete_file')) avatar_delete_file($u);
    q('DELETE FROM users WHERE id = ?', [$id]);
    nm_dir_del((string)$u['email']);
    if (function_exists('bl_acct_mark')) bl_acct_mark($id, 'deleted');
    tm_on_delete($id, $why);
    audit(null, 'user.delete', (string)$u['name'], $why);
}

/* ---------------- Yönetici: birimden çıkar / geri al ---------------- */

/** Kişiyi birimden çıkar: hesap silinmez, "birim bekleniyor" olur (kişi başka birime geçebilir) */
function a_move_release(): void
{
    $me = need_admin();
    if (!tm_on()) fail('Bu işlem çok birimli kurulumda kullanılır.', 404);
    $id = (int)i('id');
    if ($id === (int)$me['id']) fail('Kendinizi birimden çıkaramazsınız.');
    $u = one('SELECT * FROM users WHERE id = ?', [$id]) ?? fail('Kullanıcı bulunamadı.', 404);
    if (!in_array($u['status'], ['active', 'disabled'], true)) fail('Yalnız etkin ya da devre dışı hesap birimden çıkarılabilir.');
    if ($u['role'] === 'admin' && $u['status'] === 'active' && nm_last_admin_locked((int)val("SELECT COUNT(*) FROM users WHERE role = 'admin' AND status = 'active'"))) fail('Son yönetici birimden çıkarılamaz.');
    q('UPDATE users SET status = ?, left_at = ?, left_to = NULL WHERE id = ?', ['waiting', now(), $id]);
    tm_close_items(db(), $id);
    if (function_exists('pr_clear')) { try { q('DELETE FROM presence WHERE user_id = ?', [$id]); } catch (Throwable $e) { /* tablo yok */ } }
    audit($me, 'move.release', (string)$u['name'], 'Birimden çıkarıldı (hesap korunuyor)');
    if (function_exists('mail_queue_to') && mail_ready()) {
        mail_queue_to([$u], 'Birimden çıkarıldınız', 'Hesabınız korunuyor',
            [setting('org_name', 'Birim') . ' yöneticisi sizi birimden çıkardı. Hesabınız silinmedi: aynı e-posta ve şifreyle giriş yapıp yeni biriminizin davet bağlantısını ya da birim kodunu girerek geçebilirsiniz.',
             TM_WAIT_DAYS . ' gün içinde bir birime geçmezseniz hesabınız silinir. Hesabınızı dilediğiniz an kendiniz de silebilirsiniz.'],
            'Giriş yap', base_url() . nm_link_param('?'), 'move', false);
    }
    out(['ok' => true]);
}

/** Birimden çıkarılan (henüz başka birime geçmemiş) kişiyi geri al */
function a_move_restore(): void
{
    $me = need_admin();
    $id = (int)i('id');
    $u = one("SELECT * FROM users WHERE id = ? AND status = 'waiting'", [$id]) ?? fail('Birim bekleyen böyle bir kişi yok.', 404);
    if (function_exists('nm_dir_find') && ($dt = nm_dir_find((string)$u['email'])) && (string)$dt['tkey'] !== (string)nm_tenant()['tkey']) fail('Kişi bu arada başka bir birime geçmiş.', 409);
    if (function_exists('name_taken_by_user') && name_taken_by_user((string)$u['name'], $id)) fail('Birimde bu adla başka bir hesap var; önce onu düzenleyin.', 409);
    q('UPDATE users SET status = ?, left_at = NULL WHERE id = ?', ['active', $id]);
    audit($me, 'move.restore', (string)$u['name'], 'Birime geri alındı');
    out(['ok' => true]);
}

/** Kişinin birimdeki açık işleri kapanır (değişim / devir teklifleri, ilanlar, gönüllülük) */
function tm_close_items(PDO $p, int $uid): void
{
    $now = date('Y-m-d H:i:s');
    $try = function (string $sql, array $a) use ($p) { try { tm_x($p, $sql, $a); } catch (Throwable $e) { /* tablo / sütun yok */ } };
    $try("UPDATE swap_requests SET status = 'cancelled', decided_at = ? WHERE status = 'pending' AND (from_user = ? OR to_user = ?)", [$now, $uid, $uid]);
    $try("UPDATE take_requests SET status = 'cancelled', decided_at = ? WHERE status = 'pending' AND (giver_user = ? OR taker_user = ?)", [$now, $uid, $uid]);
    $try("UPDATE listings SET status = 'cancelled', closed_at = ? WHERE status = 'open' AND user_id = ?", [$now, $uid]);
    $try("UPDATE listing_apps SET status = 'withdrawn' WHERE status = 'applied' AND user_id = ?", [$uid]);
    $try('DELETE FROM extra_pool WHERE user_id = ?', [$uid]);
    // Açık eksik çağrılarındaki (seçilmemiş) yanıtı da geri çekilir; arşivlenen kişi aday görünmesin — 4.66.13
    $try("UPDATE callout_resp SET answer = 'no' WHERE user_id = ? AND chosen = 0 AND callout_id IN (SELECT id FROM callouts WHERE status = 'open')", [$uid]);
}

/* ---------------- Yeni birimin yöneticisi: gelen istekler ---------------- */

function tm_incoming(): array
{
    if (!tm_on()) return [];
    tm_ensure();
    return m_all("SELECT * FROM mv_requests WHERE dst_tkey = ? AND status = 'pending' AND created_at > ? ORDER BY id", [(string)nm_tenant()['tkey'], date('Y-m-d H:i:s', time() - TM_REQ_DAYS * 86400)]);
}
function tm_incoming_count(): int
{
    if (!tm_on()) return 0;
    try { return count(tm_incoming()); } catch (Throwable $e) { return 0; }
}

function a_move_incoming(): void
{
    need_admin();
    $rows = tm_incoming();
    $titles = [];
    foreach (all('SELECT id, name FROM titles') as $t) $titles[tr_fold((string)$t['name'])] = (int)$t['id'];
    out(['items' => array_map(fn($r) => tm_req_out($r, true) + ['title_id' => $titles[tr_fold((string)$r['title'])] ?? null], $rows)]);
}

function a_move_decide(): void
{
    $me = need_admin();
    if (!tm_on()) fail('Bu işlem çok birimli kurulumda kullanılır.', 404);
    tm_ensure();
    $r = tm_req((int)i('id'));
    if (!$r || (string)$r['dst_tkey'] !== (string)nm_tenant()['tkey']) fail('İstek bulunamadı.', 404);
    if ($r['status'] !== 'pending') fail('Bu istek artık beklemede değil.', 409);
    $who = (string)$me['name'];
    if (!b('ok')) {
        $reason = s('reason', 300);
        if (m_q("UPDATE mv_requests SET status = 'rejected', reason = ?, decided_by = ?, decided_at = ? WHERE id = ? AND status = 'pending'", [$reason, $who, now(), $r['id']])->rowCount() !== 1) fail('Bu istek artık beklemede değil.', 409);
        tm_outbox((string)$r['src_tkey'], (int)$r['src_uid'], 'Birim geçiş isteğiniz reddedildi', tm_unit_label(nm_tenant()) . ' yöneticisi isteğinizi reddetti.' . ($reason !== '' ? ' Gerekçe: ' . $reason : ''), '#/profil');
        audit($me, 'move.reject', (string)$r['name'], $reason);
        out(['ok' => true]);
    }
    if ($r['created_at'] < date('Y-m-d H:i:s', time() - TM_REQ_DAYS * 86400)) fail('İsteğin süresi dolmuş. Kişi yeniden istek göndersin.', 409);
    $srcT = nm_tenant_by_key((string)$r['src_tkey']) ?? fail('Kişinin eski birimi artık yok.', 409);
    $src = nm_tenant_peek($srcT) ?? fail('Kişinin eski birimine şu an ulaşılamıyor. Biraz sonra tekrar deneyin.', 503);
    $opt = ['title_id' => i('title_id'), 'unit_id' => i('unit_id'), 'role' => s('role', 10)];
    // “Yetki ve rol verme” sistem yöneticisince kapatıldıysa gelen kişi üye olarak alınır (4.64.0)
    if (function_exists('nm_admin_cap') && !nm_admin_cap($me, 'y_rol')) $opt['role'] = 'member';
    try { $res = tm_execute($r, $srcT, nm_tenant(), $src, db(), $opt, $who, (int)$me['id']); }
    catch (TmError $e) { fail($e->getMessage(), 409); }
    out(['ok' => true, 'id' => $res['uid'], 'name' => $res['name']]);
}

final class TmError extends RuntimeException {}

/**
 * Hesabı kaynak birimden hedef birime taşır (iki veritabanı; hedef yeni birimin açık veritabanı ya da sistem yöneticisinde ikisi de dışarıdan).
 * Sıra: hedefe yeni hesap → e-posta dizini → kaynakta arşiv. Kaynak yazılamazsa hedefteki hesap geri alınır.
 * @return array{uid: int, name: string}
 */
function tm_execute(array $req, array $srcT, array $dstT, PDO $src, PDO $dst, array $opt, string $by, ?int $byUid = null): array
{
    $suid = (int)$req['src_uid'];
    $u = tm_x($src, 'SELECT * FROM users WHERE id = ?', [$suid])->fetch(PDO::FETCH_ASSOC);
    if (!$u || !in_array((string)$u['status'], ['active', 'waiting'], true)) { tm_req_close($req, 'cancelled', 'Kişinin eski hesabı artık yok'); throw new TmError('Kişinin eski birimdeki hesabı artık yok ya da kapalı; istek kapatıldı.'); }
    $email = mb_strtolower(trim((string)$u['email']));
    $dirT = nm_dir_find($email);
    if (!$dirT || (string)$dirT['tkey'] !== (string)$srcT['tkey']) throw new TmError('Kişinin hesabı eski biriminde görünmüyor (başka birime geçmiş olabilir).');
    if (tm_x($dst, 'SELECT id FROM users WHERE email = ?', [$email])->fetch()) throw new TmError('Bu e-posta yeni birimde zaten kayıtlı.');
    if ($u['role'] === 'admin' && $u['status'] === 'active' && nm_last_admin_locked((int)tm_x($src, "SELECT COUNT(*) FROM users WHERE role = 'admin' AND status = 'active'")->fetchColumn()))
        throw new TmError('Kişi eski biriminin tek yöneticisi. Önce orada başka bir yönetici atanmalı.');
    $inv = tm_peek_invite($dst, $req['invite'] ?? null);
    $name = ($inv && $inv['kind'] === 'personal' && trim((string)$inv['name']) !== '') ? trim((string)$inv['name']) : (string)$u['name'];
    foreach (tm_x($dst, "SELECT name FROM users WHERE status IN ('active', 'pending', 'waiting', 'disabled')")->fetchAll(PDO::FETCH_COLUMN) as $n)
        if (names_match((string)$n, $name)) throw new TmError('Yeni birimde aynı adla bir hesap var (“' . $n . '”). Önce o hesabı düzenleyin ya da silin.');
    // Ünvan: aynı adlı ünvan; birim (bölüm): seçilen ya da davetteki
    $titleId = null;
    if (!empty($opt['title_id']) && tm_x($dst, 'SELECT id FROM titles WHERE id = ?', [(int)$opt['title_id']])->fetch()) $titleId = (int)$opt['title_id'];
    elseif ($inv && $inv['title_id'] !== null && tm_x($dst, 'SELECT id FROM titles WHERE id = ?', [(int)$inv['title_id']])->fetch()) $titleId = (int)$inv['title_id'];
    elseif (!empty($u['title_id'])) {
        $tn = (string)(tm_x($src, 'SELECT name FROM titles WHERE id = ?', [(int)$u['title_id']])->fetchColumn() ?: '');
        if ($tn !== '') foreach (tm_x($dst, 'SELECT id, name FROM titles')->fetchAll(PDO::FETCH_ASSOC) as $t) if (tr_fold((string)$t['name']) === tr_fold($tn)) { $titleId = (int)$t['id']; break; }
    }
    $unitId = null;
    if (!empty($opt['unit_id']) && tm_x($dst, 'SELECT id FROM units WHERE id = ?', [(int)$opt['unit_id']])->fetch()) $unitId = (int)$opt['unit_id'];
    elseif ($inv && $inv['unit_id'] !== null && tm_x($dst, 'SELECT id FROM units WHERE id = ?', [(int)$inv['unit_id']])->fetch()) $unitId = (int)$inv['unit_id'];
    $role = in_array((string)($opt['role'] ?? ''), TM_ROLES, true) ? (string)$opt['role'] : ($inv && in_array((string)$inv['role'], TM_ROLES, true) ? (string)$inv['role'] : 'member');

    // Taşınan alanlar (hedefte olan sütunlar); birime özgü olanlar (rol, özel rol, bölüm, nöbet dışı, silme talebi) yeni birimde baştan
    $dcols = tm_cols($dst, 'users');
    $carry = ['email_notify', 'notify_mode', 'push_on', 'pay_rates', 'remind_prefs', 'ui_prefs', 'notif_prefs', 'kvkk_ack', 'must_change', 'phone', 'extension', 'password_hash', 'google_sub'];
    $row = ['name' => $name, 'email' => $email, 'role' => $role, 'status' => 'active', 'title_id' => $titleId, 'unit_id' => $unitId, 'created_at' => date('Y-m-d H:i:s')];
    foreach ($carry as $c) if (array_key_exists($c, $u) && in_array($c, $dcols, true)) $row[$c] = $u[$c];
    // Profil fotoğrafı: dosya yeni birimin klasörüne kopyalanır
    $newAv = null; $copied = [];
    $av = basename((string)($u['avatar'] ?? ''));
    if ($av !== '' && in_array('avatar', $dcols, true)) {
        $sd = nm_upload_dir($srcT) . '/avatars'; $dd = nm_upload_dir($dstT) . '/avatars';
        if (!is_dir($dd)) @mkdir($dd, 0700, true);
        if (is_file($sd . '/' . $av)) {
            $ext = pathinfo($av, PATHINFO_EXTENSION) ?: 'jpg';
            $nm = bin2hex(random_bytes(8)) . '.' . $ext;
            if (@copy($sd . '/' . $av, $dd . '/' . $nm)) {
                $newAv = $nm; $copied[] = $dd . '/' . $nm;
                $so = $sd . '/' . pathinfo($av, PATHINFO_FILENAME) . '-o.jpg';
                if (is_file($so) && @copy($so, $dd . '/' . pathinfo($nm, PATHINFO_FILENAME) . '-o.jpg')) $copied[] = $dd . '/' . pathinfo($nm, PATHINFO_FILENAME) . '-o.jpg';
            }
        }
    }
    if ($newAv) $row['avatar'] = $newAv;

    $dst->beginTransaction();
    try {
        tm_x($dst, 'INSERT INTO users (' . implode(', ', array_keys($row)) . ') VALUES (' . implode(', ', array_fill(0, count($row), '?')) . ')', array_values($row));
        $newId = (int)$dst->lastInsertId();
        if ($inv) tm_x($dst, 'UPDATE invites SET uses = uses + 1' . ($inv['kind'] === 'personal' ? ', used_by = ' . $newId : '') . ' WHERE id = ?', [(int)$inv['id']]);
        tm_x($dst, 'INSERT INTO audit_log (user_id, user_name, action, target, detail, ip, at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [$byUid, $by, 'move.in', $name, 'Birim değişikliği: ' . tm_unit_label($srcT) . ' biriminden', client_ip(), date('Y-m-d H:i:s')]);
        $dst->commit();
    } catch (Throwable $e) {
        if ($dst->inTransaction()) $dst->rollBack();
        foreach ($copied as $f) @unlink($f);
        throw $e;
    }
    // Kaynakta arşiv: yalnız ad kalır (geçmiş nöbetler, sayımlar ada bağlı); kişisel alanlar, cihazlar, oturumlar silinir
    try {
        tm_cols_ensure($src);
        $scols = tm_cols($src, 'users');
        $set = ['status' => 'left', 'email' => 'ayrildi-' . $suid . '-' . bin2hex(random_bytes(4)) . '@ayrildi.invalid', 'role' => 'member', 'left_to' => mb_substr(tm_unit_label($dstT), 0, 160), 'left_at' => date('Y-m-d H:i:s')];
        foreach (['password_hash', 'google_sub', 'phone', 'extension', 'avatar', 'pay_rates', 'remind_prefs', 'ui_prefs', 'notif_prefs', 'del_req', 'role_id', 'kvkk_ack'] as $c) if (in_array($c, $scols, true)) $set[$c] = null;
        $src->beginTransaction();
        $n = tm_x($src, 'UPDATE users SET ' . implode(', ', array_map(fn($k) => "$k = ?", array_keys($set))) . " WHERE id = ? AND status IN ('active', 'waiting')", array_merge(array_values($set), [$suid]))->rowCount();
        if ($n !== 1) throw new TmError('Kişinin eski hesabı bu arada değişti. Tekrar deneyin.');
        foreach (['passkeys', 'push_subscriptions', 'password_resets', 'notifications', 'push_state', 'presence', 'ku_day'] as $t) { try { tm_x($src, "DELETE FROM $t WHERE user_id = ?", [$suid]); } catch (Throwable $e) { /* tablo yok */ } }
        try { tm_x($src, 'UPDATE user_sessions SET revoked_at = ?, reason = ? WHERE user_id = ? AND revoked_at IS NULL', [date('Y-m-d H:i:s'), 'moved', $suid]); } catch (Throwable $e) { /* */ }
        tm_close_items($src, $suid);
        tm_x($src, 'INSERT INTO audit_log (user_id, user_name, action, target, detail, ip, at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [null, $by, 'move.out', (string)$u['name'], 'Birimden ayrıldı → ' . tm_unit_label($dstT), client_ip(), date('Y-m-d H:i:s')]);
        $src->commit();
    } catch (Throwable $e) {
        if ($src->inTransaction()) $src->rollBack();
        try { tm_x($dst, 'DELETE FROM users WHERE id = ?', [$newId]); if ($inv) tm_x($dst, 'UPDATE invites SET uses = uses - 1 WHERE id = ? AND uses > 0', [(int)$inv['id']]); } catch (Throwable $e2) { error_log('[dupcii] birim değiştirme geri alma: ' . $e2->getMessage()); }
        foreach ($copied as $f) @unlink($f);
        if ($e instanceof TmError) throw $e;
        error_log('[dupcii] birim değiştirme (eski birim): ' . $e->getMessage());
        throw new TmError('Kişinin eski birimine şu an yazılamadı. Biraz sonra tekrar deneyin.');
    }
    if (function_exists('nmg_on_move')) nmg_on_move((string)$srcT['tkey'], $suid, (string)$dstT['tkey'], $newId, (string)$row['created_at']);
    // E-posta dizini artık yeni birimi gösterir (girişler oraya gider)
    nm_dir_put($email, (string)$dstT['tkey']);
    if ($av !== '') { $sd = nm_upload_dir($srcT) . '/avatars'; @unlink($sd . '/' . $av); @unlink($sd . '/' . pathinfo($av, PATHINFO_FILENAME) . '-o.jpg'); }
    tm_move_sub(bl_pkey_safe((string)$srcT['tkey'], $suid), bl_pkey_safe((string)$dstT['tkey'], $newId), $name, $email, tm_unit_label($srcT), tm_unit_label($dstT), $by);
    tm_req_close($req, 'done', '', $by, $newId);
    // Bildirimler: kişiye (yeni birimde) ve eski birimin yöneticilerine
    tm_outbox((string)$dstT['tkey'], $newId, 'Yeni biriminize hoş geldiniz', 'Hesabınız ' . tm_unit_label($dstT) . ' birimine taşındı. Aynı e-posta ve şifreyle giriş yaparsınız. Parmak izi / yüz tanıma girişini ve telefon bildirimlerini bu birimde yeniden açın.', '#/profil');
    tm_outbox((string)$srcT['tkey'], null, 'Birimden ayrıldı: ' . $u['name'], $u['name'] . ' başka bir birime (' . tm_unit_label($dstT) . ') geçti. Geçmiş nöbet ve kayıtları biriminizde kalır; Kullanıcılar › Ayrılanlar’da görünür.', '#/yonetim/kullanicilar', 'move', false);
    return ['uid' => $newId, 'name' => $name];
}

function bl_pkey_safe(string $tkey, int $uid): string { return function_exists('bl_pkey') ? bl_pkey($tkey, $uid) : $tkey . '#u' . $uid; }

function tm_req_close(array $req, string $status, string $reason = '', string $by = '', ?int $dstUid = null): void
{
    tm_ensure();
    m_q('UPDATE mv_requests SET status = ?, reason = ?, decided_by = ?, decided_at = ?, dst_uid = ? WHERE id = ?', [$status, $reason, $by, now(), $dstUid, (int)$req['id']]);
}

/** Kişi aboneliği (ödemeler, fatura bilgisi, bitiş tarihi) yeni hesaba geçer; eski kayıt boşalır */
function tm_move_sub(string $from, string $to, string $name, string $email, string $fromLabel, string $toLabel, string $by): void
{
    if (!function_exists('bl_sub') || !function_exists('bl_on') || !bl_on()) return;
    try {
        $s = bl_sub($from);
        if ($s['updated_at'] === null) return;
        bl_sub_put($to, ['plan_id' => $s['plan_id'], 'status' => $s['status'], 'period' => $s['period'], 'trial_ends' => $s['trial_ends'], 'current_end' => $s['current_end'],
            'started_at' => $s['started_at'], 'note' => (string)$s['note'], 'reminded' => (string)$s['reminded'], 'name' => $name, 'email' => $email, 'role' => '', 'acct' => ''],
            'move_in', 'Birim değişikliği: ' . $fromLabel . ' hesabından', $by);
        m_q('UPDATE bl_payments SET tkey = ? WHERE tkey = ?', [$to, $from]);
        if (m_one('SELECT 1 FROM bl_billing WHERE tkey = ?', [$from])) { m_q('DELETE FROM bl_billing WHERE tkey = ?', [$to]); m_q('UPDATE bl_billing SET tkey = ? WHERE tkey = ?', [$to, $from]); }
        m_q("UPDATE bl_outbox SET tkey = ? WHERE tkey = ? AND sent_at IS NULL", [$to, $from]);
        bl_sub_put($from, ['status' => 'none', 'plan_id' => null, 'period' => null, 'trial_ends' => null, 'current_end' => null, 'reminded' => '', 'acct' => 'moved'],
            'move_out', 'Birim değişikliği: ' . $toLabel . ' hesabına', $by);
    } catch (Throwable $e) {
        error_log('[dupcii] birim değiştirme aboneliği: ' . $e->getMessage());
        if (function_exists('bl_notify_sa')) bl_notify_sa('Birim değiştiren kişinin aboneliği taşınamadı', $name . ' · ' . $fromLabel . ' → ' . $toLabel . '. Abonelik › Kişiler › Taşı ile elle taşıyın.');
    }
}

/* ---------------- Sistem yöneticisi ---------------- */

function a_sa_move_list(): void
{
    need_sa();
    tm_ensure();
    tm_req_tidy();
    $rows = m_all('SELECT * FROM mv_requests ORDER BY id DESC LIMIT 200');
    $units = [];
    foreach (nm_tenants() as $t) $units[] = ['key' => (string)$t['tkey'], 'name' => tm_unit_label($t)];
    out(['items' => array_map(fn($r) => tm_req_out($r, true), $rows), 'units' => $units]);
}

/** Sistem yöneticisi kişiyi doğrudan taşır (yeni birimin onayı beklenmez) */
function a_sa_move_run(): void
{
    $sa = need_sa();
    tm_ensure();
    $email = mb_strtolower(trim(s('email', 190)));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Geçerli bir e-posta adresi girin.');
    $srcT = nm_dir_find($email) ?? fail('Bu e-postayla kayıtlı bir hesap bulunamadı.', 404);
    $dstT = nm_tenant_by_key(s('to', 16)) ?? fail('Hedef birimi seçin.');
    if ((string)$dstT['tkey'] === (string)$srcT['tkey']) fail('Kişi zaten bu birimde.');
    $src = nm_tenant_peek($srcT) ?? fail('Kişinin birimine şu an ulaşılamıyor.', 503);
    $dst = nm_tenant_peek($dstT) ?? fail('Hedef birim henüz kullanıma açılmamış (veritabanı yok).', 409);
    $u = tm_x($src, 'SELECT id, name, title_id FROM users WHERE email = ?', [$email])->fetch(PDO::FETCH_ASSOC) ?: fail('Hesap bulunamadı.', 404);
    m_q("UPDATE mv_requests SET status = 'cancelled', reason = 'Sistem yöneticisi taşıdı', decided_at = ? WHERE src_tkey = ? AND src_uid = ? AND status = 'pending'", [now(), (string)$srcT['tkey'], (int)$u['id']]);
    m_q('INSERT INTO mv_requests (src_tkey, src_uid, dst_tkey, name, email, title, status, via, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [(string)$srcT['tkey'], (int)$u['id'], (string)$dstT['tkey'], (string)$u['name'], $email, '', 'pending', 'sa', now()]);
    $req = tm_req((int)merkez()->lastInsertId());
    try { $res = tm_execute($req, $srcT, $dstT, $src, $dst, ['role' => 'member'], 'Sistem yöneticisi', null); }
    catch (TmError $e) { tm_req_close($req, 'failed', $e->getMessage(), 'SA:' . $sa['name']); fail($e->getMessage(), 409); }
    sa_audit($sa, 'move.run', (string)$u['name'], tm_unit_label($srcT) . ' → ' . tm_unit_label($dstT));
    out(['ok' => true, 'name' => $res['name'], 'to' => tm_unit_label($dstT)]);
}

/* ---------------- Görevler ---------------- */

$GLOBALS['NM_JOBS']['move_tasks'] = function (bool $force) {
    if (!tm_on()) return;
    try { tm_ensure(); tm_outbox_flush(); tm_req_tidy(); } catch (Throwable $e) { error_log('[dupcii] birim değiştirme görevi: ' . $e->getMessage()); }
    // Birim bekleyen hesaplar: 14 gün kala bir uyarı, süre dolunca silinir
    try { $rows = all("SELECT * FROM users WHERE status = 'waiting'"); } catch (Throwable $e) { return; }
    foreach ($rows as $u) {
        $since = strtotime((string)($u['left_at'] ?? '') ?: 'now');
        $end = $since + TM_WAIT_DAYS * 86400;
        if ($end <= time()) { tm_delete_account($u, 'Birim bekleme süresi (' . TM_WAIT_DAYS . ' gün) doldu'); continue; }
        $tag = 'mvw_' . $u['id'] . '_' . date('Ymd', $since);
        if ($end - time() <= 14 * 86400 && setting($tag) !== '1' && function_exists('mail_ready') && mail_ready()) {
            set_setting($tag, '1');
            mail_queue_to([$u], 'Hesabınız silinecek', 'Yeni biriminize geçmeyi unutmayın',
                ['Hesabınız ' . date('d.m.Y', $since) . ' tarihinden beri bir birim bekliyor. ' . date('d.m.Y', $end) . ' tarihine kadar yeni biriminizin kodunu girmezseniz hesabınız silinecek.'],
                'Giriş yap', base_url() . nm_link_param('?'), 'move', false);
        }
    }
};

/** Açılış: yönetici için gelen istek sayısı (Kullanıcılar rozeti) */
$GLOBALS['NM_BOOT'][] = function (array $me): array {
    if (!tm_on() || ($me['role'] ?? '') !== 'admin' || !empty($me['view_as'])) return [];
    try { tm_outbox_flush(); } catch (Throwable $e) { /* */ }
    return ['move_code' => (string)nm_tenant()['tkey']];
};

return [
    'move.state' => 'a_move_state',
    'move.check' => 'a_move_check',
    'move.request' => 'a_move_request',
    'move.cancel' => 'a_move_cancel',
    'move.password' => 'a_move_password',
    'move.delete' => 'a_move_delete',
    'move.release' => 'a_move_release',
    'move.restore' => 'a_move_restore',
    'move.incoming' => 'a_move_incoming',
    'move.decide' => 'a_move_decide',
    'sa.move.list' => 'a_sa_move_list',
    'sa.move.run' => 'a_sa_move_run',
];
