<?php
/**
 * PRO rozeti (4.66.0) — ücretli aboneliği etkin olan kişiye, yalnız kendi ekranında.
 * Başkalarına (kişi kartı, mesaj, listeler, yönetici ekranları) hiçbir zaman gösterilmez.
 * Varsayılan: grafit + gümüş metalik kapsül, içinde EKG ritmi ve PRO; profil resminin köşesinde, küçük boy.
 * Sistem yöneticisi Abonelik sekmesinden boyutu, yerleşim yerlerini değiştirir, kendi görselini yükler; “Varsayılana dön” her zaman vardır.
 * Ayar merkez veritabanında (m_settings 'pro_badge', görsel 'pro_badge_img'); tek birimli (MySQL) kurulumda abonelik yoktur.
 */
declare(strict_types=1);

const PRO_PLACES = ['corner' => 'Profil resminin köşesi (üst çubuk)', 'greet' => 'Ana sayfa selamlamasının yanı', 'menu' => 'Menüdeki adın yanı (bilgisayar)', 'profil' => 'Hesabım sayfası (“Pro üyesiniz”)'];
const PRO_DEFAULT = ['on' => true, 'size' => 0.5, 'places' => ['corner', 'profil'], 'img_v' => 0, 'img_mime' => ''];
const PRO_IMG_MAX = 300 * 1024;

function pro_cfg(): array
{
    $c = PRO_DEFAULT;
    if (!function_exists('nm_multi') || !nm_multi()) return $c;
    try { $j = json_decode(m_setting('pro_badge', ''), true); } catch (Throwable $e) { $j = null; }
    if (is_array($j)) {
        if (array_key_exists('on', $j)) $c['on'] = (bool)$j['on'];
        if (isset($j['size'])) $c['size'] = max(0.3, min(1.2, round((float)$j['size'], 2)));
        if (isset($j['places']) && is_array($j['places'])) $c['places'] = array_values(array_intersect(array_keys(PRO_PLACES), $j['places']));
        $c['img_v'] = (int)($j['img_v'] ?? 0);
        $c['img_mime'] = (string)($j['img_mime'] ?? '');
    }
    return $c;
}
function pro_cfg_put(array $c): void
{
    m_q('INSERT OR REPLACE INTO m_settings (k, v) VALUES (?, ?)', ['pro_badge', json_encode($c, JSON_UNESCAPED_UNICODE)]);
}
/** Kişinin kendi ücretli aboneliği etkin mi (ek süre dahil). Deneme, ücretsiz tanımlı, birimce ödenmiş ya da yönetici olduğu için ücretsiz olan PRO sayılmaz. */
function pro_is(array $me): bool
{
    if (!empty($me['sa_virtual']) || !empty($me['view_as']) || !function_exists('bl_on') || !bl_on() || !function_exists('bl_state_cur')) return false;
    $s = bl_state_cur();
    $m = $s['enforce'] ? (string)$s['mode'] : (string)($s['real_mode'] ?? '');
    // Birimin tamamı kurumca ödendiyse (sponsor) kişi kendisi abone olmamıştır
    return in_array($m, ['active', 'grace'], true) && ($s['status'] ?? '') === 'active' && empty($s['sponsor']);
}
function pro_out(array $c): array
{
    return ['size' => $c['size'], 'places' => $c['places'], 'img' => $c['img_v'] ? 'api.php?action=probadge&v=' . $c['img_v'] : null];
}

$GLOBALS['NM_BOOT'][] = function (array $me): array {
    try { $c = pro_cfg(); } catch (Throwable $e) { return []; }
    if (!$c['on'] || !$c['places'] || !pro_is($me)) return [];
    $o = pro_out($c);
    try { $s = bl_state_cur(); $o['ends'] = $s['ends'] ?? null; $o['plan'] = $s['plan']['name'] ?? null; } catch (Throwable $e) { /* */ }
    return ['pro' => $o];
};

/** Yüklenen rozet görseli (giriş yapmış herkes alabilir; yalnız PRO olana gösterilir) */
function a_pro_badge_get(): void
{
    $ok = (current_user() || (function_exists('sa_current') && sa_current())) && nm_multi();
    $b64 = $ok ? m_setting('pro_badge_img', '') : '';
    $c = $ok ? pro_cfg() : PRO_DEFAULT;
    if ($b64 === '' || !in_array($c['img_mime'], ['image/png', 'image/webp', 'image/svg+xml', 'image/jpeg'], true)) { http_response_code(404); exit; }
    header('Content-Type: ' . $c['img_mime']);
    header('X-Content-Type-Options: nosniff');
    header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox");
    header('Cache-Control: private, max-age=31536000, immutable');
    echo base64_decode($b64);
}
$GLOBALS['NM_GET']['probadge'] = 'a_pro_badge_get';

function a_sa_pro_get(): void
{
    need_sa();
    $c = pro_cfg();
    out(['cfg' => ['on' => $c['on']] + pro_out($c), 'places' => PRO_PLACES, 'default' => ['size' => PRO_DEFAULT['size'], 'places' => PRO_DEFAULT['places']]]);
}

/** {on, size, places[], img: dataURL | '' (varsayılan görsele dön) | yok (değişmez), reset: true (her şey varsayılan)} */
function a_sa_pro_save(): void
{
    $sa = need_sa();
    global $IN;
    if (!empty($IN['reset'])) {
        pro_cfg_put(PRO_DEFAULT);
        m_q("DELETE FROM m_settings WHERE k = 'pro_badge_img'");
        sa_audit($sa, 'pro.badge', 'PRO rozeti', 'varsayılana döndü');
        a_sa_pro_get();
    }
    $c = pro_cfg();
    if (array_key_exists('on', $IN)) $c['on'] = (bool)$IN['on'];
    if (isset($IN['size'])) $c['size'] = max(0.3, min(1.2, round((float)$IN['size'], 2)));
    if (isset($IN['places']) && is_array($IN['places'])) $c['places'] = array_values(array_intersect(array_keys(PRO_PLACES), array_map('strval', $IN['places'])));
    if (array_key_exists('img', $IN)) {
        $img = (string)$IN['img'];
        if ($img === '') { m_q("DELETE FROM m_settings WHERE k = 'pro_badge_img'"); $c['img_v'] = 0; $c['img_mime'] = ''; }
        else {
            if (!preg_match('#^data:(image/(?:png|webp|svg\+xml|jpeg));base64,([A-Za-z0-9+/=]+)$#', $img, $m)) fail('Görsel PNG, WebP, JPG ya da SVG olmalı.');
            $bin = base64_decode($m[2], true);
            if ($bin === false || strlen($bin) > PRO_IMG_MAX) fail('Görsel en fazla 300 KB olabilir.');
            if ($m[1] === 'image/svg+xml' && preg_match('/<script|on[a-z]+\s*=|javascript:|<foreignObject|xlink:href\s*=\s*["\'](?!#)|href\s*=\s*["\'](?!#)/i', $bin)) fail('SVG’de betik ya da dış bağlantı olamaz.');
            if ($m[1] !== 'image/svg+xml' && @getimagesizefromstring($bin) === false) fail('Görsel okunamadı.');
            m_q('INSERT OR REPLACE INTO m_settings (k, v) VALUES (?, ?)', ['pro_badge_img', base64_encode($bin)]);
            $c['img_v'] = time(); $c['img_mime'] = $m[1];
        }
    }
    pro_cfg_put($c);
    sa_audit($sa, 'pro.badge', 'PRO rozeti', ($c['on'] ? 'açık' : 'kapalı') . ' · boyut ' . $c['size'] . ' · ' . implode(', ', $c['places']) . ($c['img_v'] ? ' · özel görsel' : ''));
    a_sa_pro_get();
}

return [
    'sa.pro.get' => 'a_sa_pro_get',
    'sa.pro.save' => 'a_sa_pro_save',
];
