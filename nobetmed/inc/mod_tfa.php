<?php
/**
 * İki adımlı doğrulama (5.9.4): birimdeki kişi için uygulama kodu (TOTP, RFC 6238, 6 hane, 30 sn).
 * Kişi Hesabım › Güvenlik'ten açar. Birim yöneticisi Ayarlar › Güvenlik'ten "yönetici ve sorumlularda zorunlu" yapabilir:
 * o zaman bu kişiler girişten sonra kodu kurmadan başka işlem yapamaz (sunucu kapısı api.php, tfa_gate_action).
 * Kod girişte şifreden (ve Google ile girişten) sonra istenir; parmak izi / Face ID ve QR ile giriş zaten ikinci bir cihaz gerektirdiği için kod istemez.
 * Saklama: settings 'tfa_s_<id>' (gizli anahtar), 'tfa_last_<id>' (son kullanılan adım; aynı kod iki kez geçmez). Veritabanı şeması değişmez (SQLite ve MySQL).
 * TOTP hesapları mod_sistem.php'deki sa_totp_* işlevleriyle ortaktır.
 * Sistem yöneticisi (çok birimli kurulum, merkez m_settings 'tfa_mode') özelliği yönetir; tek birimli kurulumda (sistem yöneticisi yok) 'unit':
 *   off = kapalı (varsayılan, 5.9.6; kimse açamaz, açık olanlardan da kod istenmez) · optional = isteğe bağlı (birim yöneticisi zorunlu yapamaz)
 *   unit = isteğe bağlı, birim yöneticisi kendi biriminde zorunlu yapabilir · required = tüm birimlerde yönetici ve sorumlulara zorunlu
 */
declare(strict_types=1);

const TFA_MODES = ['off', 'optional', 'unit', 'required'];
function tfa_mode(): string
{
    static $m = null;
    if ($m !== null) return $m;
    if (!nm_multi()) return $m = 'unit';
    try { $v = m_setting('tfa_mode', 'off'); } catch (Throwable $e) { $v = 'off'; }
    return $m = in_array($v, TFA_MODES, true) ? $v : 'off';
}
function tfa_secret(int $uid): string { return $uid > 0 ? (string)setting('tfa_s_' . $uid, '') : ''; }
function tfa_on(int $uid): bool { return tfa_mode() !== 'off' && tfa_secret($uid) !== ''; }
function tfa_policy(): bool { $m = tfa_mode(); return $m === 'required' || ($m === 'unit' && setting('tfa_staff', '0') === '1'); }

/** Kişi kodu kurmak zorunda mı (birimde zorunluluk açık, yönetici ya da sorumlu, henüz kurmamış) */
function tfa_need(array $u): bool
{
    if (!empty($u['sa_virtual']) || !empty($u['view_as'])) return false;
    $role = (string)($u['real_role'] ?? $u['role'] ?? '');
    return tfa_policy() && in_array($role, ['admin', 'editor'], true) && !tfa_on((int)$u['id']);
}

/** Zorunluluk varken kodu kurmamış kişinin yapabileceği işlemler */
function tfa_gate_action(string $action): void
{
    if (in_array($action, ['boot', 'auth.logout', 'live', 'me.tfa.start', 'me.tfa.confirm', 'me.password'], true) || strncmp($action, 'push.', 5) === 0 || strncmp($action, 'sa.', 3) === 0) return;
    $u = current_user();
    if ($u && tfa_need($u)) fail('Devam etmek için önce iki adımlı doğrulamayı açın (Hesabım › Güvenlik).', 403);
}

/**
 * Şifre / Google doğrulandıktan sonra çağrılır: kişinin kodu açıksa oturum açılmaz, kod istenir ve istek burada biter.
 * Kod doğrulanınca auth.totp oturumu açar.
 */
function tfa_login_gate(array $u, string $how): void
{
    if (!tfa_on((int)$u['id'])) return;
    $_SESSION['tfa_pending'] = ['uid' => (int)$u['id'], 't' => time(), 'n' => 0, 'tk' => (string)nm_tenant()['tkey'], 'how' => $how];
    out(['totp' => true]);
}

function a_auth_totp(): void
{
    $p = $_SESSION['tfa_pending'] ?? null;
    if (!is_array($p) || (int)$p['t'] < time() - 300 || (string)$p['tk'] !== (string)nm_tenant()['tkey']) { unset($_SESSION['tfa_pending']); fail('Süre doldu. Yeniden giriş yapın.', 401); }
    $uid = (int)$p['uid'];
    $key = 'tfa:' . $uid;
    // Hatalı kodlar hesap başına (tüm cihazlardan) sayılır; bir şifre girişiyle en çok 5 kod denenir
    $fails = (int)val('SELECT COUNT(*) FROM login_attempts WHERE email = ? AND at > ?', [$key, time() - 900]);
    if ($fails >= 10 || (int)($p['n'] ?? 0) >= 5) { unset($_SESSION['tfa_pending']); fail('Çok fazla hatalı kod. Yeniden giriş yapın; çok sayıda denemede 15 dakika beklemeniz gerekir.', 429); }
    $u = one('SELECT * FROM users WHERE id = ?', [$uid]);
    if (!$u || !($u['status'] === 'active' || ($u['status'] === 'waiting' && nm_multi()))) { unset($_SESSION['tfa_pending']); fail('Hesabınız etkin değil.', 403); }
    $st = sa_totp_check(tfa_secret($uid), s('code', 10), (int)setting('tfa_last_' . $uid, '0'));
    if ($st === null) {
        q('INSERT INTO login_attempts (ip, email, at) VALUES (?, ?, ?)', [client_ip(), $key, time()]);
        $_SESSION['tfa_pending']['n'] = (int)($p['n'] ?? 0) + 1;
        fail('Kod hatalı ya da kullanılmış. Uygulamadaki güncel 6 haneli kodu girin.', 401);
    }
    set_setting('tfa_last_' . $uid, (string)$st);
    q('DELETE FROM login_attempts WHERE email = ?', [$key]);
    $how = (string)($p['how'] ?? 'şifre');
    unset($_SESSION['tfa_pending']);
    login_user($u);
    audit($u, 'login', ($how === 'google' ? 'Google' : ($how === 'NöbetMatik' ? 'NöbetMatik' : 'Şifre')) . ' + iki adımlı kod ile giriş');
    out(['must_change' => (int)($u['must_change'] ?? 0) === 1]);
}

/** Kurulum: yeni anahtar üretilir (henüz geçerli değil); uygulamadaki ilk kod doğrulanınca açılır */
function a_me_tfa_start(): void
{
    $me = need_user();
    if (!empty($me['sa_virtual'])) fail('Sistem yöneticisi bu işlemi birimde yapamaz.', 403);
    if (tfa_mode() === 'off') fail('İki adımlı doğrulama sistem yöneticisince kapatıldı.', 403);
    $secret = sa_b32_encode(random_bytes(20));
    $_SESSION['tfa_new'] = ['s' => $secret, 'uid' => (int)$me['id'], 't' => time()];
    $issuer = 'dupcii';
    $label = rawurlencode($issuer . ':' . $me['email']);
    out(['secret' => $secret, 'uri' => 'otpauth://totp/' . $label . '?secret=' . $secret . '&issuer=' . $issuer . '&digits=6&period=30']);
}

function a_me_tfa_confirm(): void
{
    $me = need_user();
    $n = $_SESSION['tfa_new'] ?? null;
    if (!is_array($n) || (int)$n['uid'] !== (int)$me['id'] || (int)$n['t'] < time() - 900) fail('Kurulum süresi doldu. Baştan başlayın.', 409);
    $st = sa_totp_check((string)$n['s'], s('code', 10));
    if ($st === null) fail('Kod hatalı. Uygulamadaki güncel 6 haneli kodu girin (telefon saatinin doğru olduğundan emin olun).');
    set_setting('tfa_s_' . (int)$me['id'], (string)$n['s']);
    set_setting('tfa_last_' . (int)$me['id'], (string)$st);
    unset($_SESSION['tfa_new']);
    audit($me, 'tfa.on', $me['name'], 'İki adımlı doğrulama açıldı');
    out(['ok' => true]);
}

/** Kişi kendi kodunu kapatır: şifresi (ya da güncel kod) gerekir; zorunlu rolde kapatılamaz */
function a_me_tfa_off(): void
{
    $me = need_user();
    global $IN;
    if (!tfa_on((int)$me['id'])) out(['ok' => true]);
    if (tfa_policy() && in_array((string)($me['real_role'] ?? $me['role']), ['admin', 'editor'], true)) fail(tfa_mode() === 'required' ? 'Sistem yöneticisi yönetici ve sorumlular için iki adımlı doğrulamayı zorunlu yaptı; kapatılamaz.' : 'Biriminizde yönetici ve sorumlular için iki adımlı doğrulama zorunlu; kapatılamaz.', 403);
    $okPw = !empty($me['password_hash']) && password_verify((string)($IN['password'] ?? ''), (string)$me['password_hash']);
    $okCode = sa_totp_check(tfa_secret((int)$me['id']), s('code', 10), (int)setting('tfa_last_' . (int)$me['id'], '0')) !== null;
    if (!$okPw && !$okCode) fail('Şifre ya da kod hatalı.', 401);
    set_setting('tfa_s_' . (int)$me['id'], '');
    audit($me, 'tfa.off', $me['name'], 'İki adımlı doğrulama kapatıldı');
    out(['ok' => true]);
}

/** Yönetici: telefonunu kaybeden kişinin kodunu sıfırlar (kişi yeniden kurar) */
function a_admin_tfa_reset(): void
{
    $me = need_admin();
    $u = one('SELECT * FROM users WHERE id = ?', [(int)i('id')]) ?? fail('Kullanıcı bulunamadı.', 404);
    set_setting('tfa_s_' . (int)$u['id'], '');
    if (function_exists('us_revoke_user')) us_revoke_user((int)$u['id'], 'password'); // açık oturumlar da kapanır
    audit($me, 'tfa.reset', (string)$u['name'], 'İki adımlı doğrulama sıfırlandı');
    out(['ok' => true]);
}

/** Ayarlar › Güvenlik: yönetici ve sorumlularda zorunlu */
function a_tfa_policy(): void
{
    $me = need_admin();
    if (array_key_exists('on', $GLOBALS['IN'] ?? [])) {
        if (tfa_mode() !== 'unit') fail(['off' => 'İki adımlı doğrulama sistem yöneticisince kapatıldı.', 'optional' => 'Sistem yöneticisi zorunlu yapılmasına izin vermiyor; isteyen kendi hesabında açar.', 'required' => 'Sistem yöneticisi tüm birimlerde zorunlu yaptı; buradan değiştirilemez.'][tfa_mode()], 403);
        $on = b('on');
        if ($on && empty($me['sa_virtual']) && !tfa_on((int)$me['id'])) fail('Önce kendi hesabınızda iki adımlı doğrulamayı açın (Hesabım › Güvenlik); yoksa siz de kilitlenirsiniz.', 409);
        set_setting('tfa_staff', $on ? '1' : '0');
        audit($me, 'settings', 'İki adımlı doğrulama', $on ? 'Yönetici ve sorumlularda zorunlu' : 'İsteğe bağlı');
    }
    $staff = all("SELECT id FROM users WHERE role IN ('admin', 'editor') AND status = 'active'");
    $without = count(array_filter($staff, fn($r) => !tfa_on((int)$r['id'])));
    out(['on' => tfa_policy(), 'mode' => tfa_mode(), 'staff' => count($staff), 'without' => $without]);
}

/** Sistem yöneticisi: iki adımlı doğrulama tüm birimlerde kapalı / isteğe bağlı / birime bırakılmış / zorunlu */
function a_sa_tfa(): void
{
    $sa = need_sa();
    $m = s('mode', 10);
    if ($m !== '') {
        if (!in_array($m, TFA_MODES, true)) fail('Geçersiz seçim.');
        m_q('INSERT OR REPLACE INTO m_settings (k, v) VALUES (?, ?)', ['tfa_mode', $m]);
        sa_audit($sa, 'tfa.mode', 'İki adımlı doğrulama', ['off' => 'Kapalı', 'optional' => 'İsteğe bağlı', 'unit' => 'İsteğe bağlı, birim zorunlu yapabilir', 'required' => 'Yönetici ve sorumlulara zorunlu'][$m]);
    }
    $v = m_setting('tfa_mode', 'off');
    out(['mode' => in_array($v, TFA_MODES, true) ? $v : 'off']);
}

return [
    'auth.totp' => 'a_auth_totp',
    'me.tfa.start' => 'a_me_tfa_start',
    'me.tfa.confirm' => 'a_me_tfa_confirm',
    'me.tfa.off' => 'a_me_tfa_off',
    'admin.tfa.reset' => 'a_admin_tfa_reset',
    'tfa.policy' => 'a_tfa_policy',
    'sa.tfa' => 'a_sa_tfa',
];
