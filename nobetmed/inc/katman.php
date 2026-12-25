<?php
/**
 * Birim ayarı katmanları (4.62.0) — sistem yöneticisi ayarları üç seviyede yönetir:
 *   g  Tüm birimler · h  Hastane (o hastanenin birimleri) · t  Tek birim
 * Ayarlar gruplar hâlinde uygulanır (Genel, Bildirimler, Nöbet kuralları, Vardiya kodları, Ana sayfa düzeni …).
 * Özel olan genelin üstündedir: hastane ayarı tüm birimler ayarını, birim ayarı hastane ayarını geçersiz kılar.
 * Uygulanınca değerler birimlerin kendi veritabanına yazılır; kilitli grubun anahtarlarını birim yöneticisi değiştiremez.
 * Yeni açılan birim, veritabanı ilk açıldığında geçerli katmanları kendiliğinden alır.
 *
 * Şablon birimler: “Tüm birimler” (zzsg) ve her hastane (zzsh<id>) için, birim yöneticisinin ayar ekranının aynısını
 * gösteren gizli birim. Yalnız sistem yöneticisi girer; birim listesinde, istatistikte ve kişilerde yoktur.
 */
declare(strict_types=1);

/** Ayar grupları: anahtar => [ad, açıklama, ayar anahtarları]. '@events' = bildirim olayları (MAIL_EVENTS) */
function nm_cfg_groups(): array
{
    return [
        'genel' => ['Genel', 'Kayıt biçimi, misafir bağlantısı, liste yüklenince duyuru, gözden geçirme uyarısı, haftalık yedek',
            ['registration', 'allow_guest', 'auto_post_roster', 'auto_post_required', 'review_warn_days', 'backup_weekly']],
        'bildirim' => ['Bildirimler', 'Anlık bildirim, sabah özeti, nöbet hatırlatması, bildirim türleri ve kuralları',
            ['mail_on', 'push_enabled', 'digest_on', 'digest_hour', 'shift_remind_on', 'shift_remind_hour', 'auto_remind_days', 'default_notify_mode', 'notif_policy', 'mail_design', '@events']],
        'eposta' => ['E-posta sunucusu', 'SMTP sunucusu, kullanıcı, şifre ve gönderen adresi',
            ['mail_host', 'mail_port', 'mail_secure', 'mail_user', 'mail_pass', 'mail_from', 'mail_from_name']],
        'kurallar' => ['Nöbet kuralları', 'Üst üste saat, en fazla boş gün, dinlenme, izin bitişiği hafta sonu, ay sonu bölme, taraf aylık sıfırlama, istek seçenekleri',
            ['swap_max_cont', 'swap_max_gap', 'rule_rest', 'rule_leave_wknd', 'month_split', 'side_month_reset', 'plan_rq', 'req_merge_default']],
        'kodlar' => ['Vardiya kodları', 'Kod sözlüğü (8, 16, 24, Yİ …) ve saatleri', ['shift_codes']],
        'anasayfa' => ['Ana sayfa düzeni', 'Herkes için ana sayfa: kısayollar, kartlar, kilit, sorumlulara ayrı düzen', ['ui_layout', 'home_default']],
        'adlar' => ['Sayfa ve menü adları', 'Yöneticinin verdiği sayfa, menü ve sekme adları', ['ui_labels']],
        'bant' => ['Duyuru bandı', 'Sayfanın üstündeki duyuru bandı',
            ['banner_on', 'banner_text', 'banner_tone', 'banner_from', 'banner_until', 'banner_aud', 'banner_close', 'banner_btn_text', 'banner_btn_url']],
        'resmi' => ['Resmî liste şablonu', 'Resmî liste türleri, doküman kutusu, sütunlar, liste logosu', ['plan_tpl', 'plan_tpl_logo']],
        // 4.66.0: ilk kurulumdaki yöneticinin genel ayarları da merkezden
        'marka' => ['Logo ve marka', 'Logo (açık / koyu tema), uygulama simgesi, e-posta logosu ve logo boyutu', ['brand_logo', 'brand_logo_dark', 'brand_icon', 'brand_icon192', 'brand_icon512', 'brand_mail_logo', 'brand_logo_h', '@brandfiles']],
        'arama' => ['Sesli / görüntülü arama', 'Aramalar açık mı, TURN sunucusu (adres, kullanıcı, şifre)', ['calls_on', 'turn_url', 'turn_user', 'turn_pass']],
        'gorunurluk' => ['Çevrimiçi görünürlük', 'Yönetimde kişilerin açık sayfasının görünmesi', ['presence_pages']],
    ];
}

function nm_cfg_keys(string $grp): array
{
    $g = nm_cfg_groups()[$grp] ?? null;
    if (!$g) return [];
    $o = [];
    foreach ($g[2] as $k) {
        if ($k === '@events') { if (defined('MAIL_EVENTS')) foreach (array_keys(MAIL_EVENTS) as $e) $o[] = $e; }
        elseif ($k[0] === '@') continue; // dosya gibi özel içerik: nm_cfg_files
        else $o[] = $k;
    }
    return $o;
}

/* ---------------- Şablon birimler ---------------- */

function nm_cfg_tpl_key(string $scope, int $sid = 0): string { return $scope === 'g' ? 'zzsg' : 'zzsh' . $sid; }

/** Şablon birim (yalnız sistem yöneticisi oturumunda çözülür) */
function nm_cfg_tpl_tenant(string $k): ?array
{
    if (!nm_multi()) return null;
    if ($k === 'zzsg') return ['id' => -1, 'tkey' => 'zzsg', 'hospital_id' => 0, 'name' => 'Şablon: Tüm birimler', 'dir' => 'sablon', 'status' => 'active',
        'is_default' => 0, 'hospital_name' => 'Tüm birimler', 'hospital_status' => 'active', 'tpl' => 'g', 'created_at' => '', 'note' => null];
    if (preg_match('/^zzsh(\d{1,9})$/', $k, $m)) {
        $h = m_one('SELECT * FROM hospitals WHERE id = ?', [(int)$m[1]]);
        if (!$h) return null;
        return ['id' => -1000 - (int)$h['id'], 'tkey' => $k, 'hospital_id' => (int)$h['id'], 'name' => 'Şablon: ' . $h['name'], 'dir' => 'sablon', 'status' => 'active',
            'is_default' => 0, 'hospital_name' => (string)$h['name'], 'hospital_status' => 'active', 'tpl' => 'h', 'created_at' => '', 'note' => null];
    }
    return null;
}

/** Birimin (ya da şablonun) kapsamı: hangi katmanlar ona uyar, en genelden en özele */
function nm_cfg_chain(array $t): array
{
    $o = [['g', 0]];
    $hid = (int)($t['hospital_id'] ?? 0);
    if ($hid > 0) $o[] = ['h', $hid];
    if ((int)($t['id'] ?? 0) > 0) $o[] = ['t', (int)$t['id']];
    return $o;
}

/** Bir birime uyan katmanlar: [grp => [scope, sid, data, locked]] — en özel kazanır; kilit herhangi bir seviyede kilitliyse */
function nm_cfg_effective(array $t): array
{
    static $cache = [];
    $ck = (string)$t['tkey'];
    if (isset($cache[$ck])) return $cache[$ck];
    $o = [];
    try {
        foreach (nm_cfg_chain($t) as [$sc, $sid]) {
            foreach (m_all('SELECT * FROM cfg_layer WHERE scope = ? AND sid = ?', [$sc, $sid]) as $r) {
                $prevLock = !empty($o[$r['grp']]['locked']);
                // Katman yalnız değişen ayarları taşıyabilir (5.12.0): üstteki katmanın öbür değerleri geçerli kalır
                $o[$r['grp']] = ['scope' => $sc, 'sid' => $sid, 'data' => (json_decode((string)$r['data'], true) ?: []) + ($o[$r['grp']]['data'] ?? []), 'locked' => $prevLock || (int)$r['locked'] === 1,
                    'by' => $sc === 'g' ? 'Tüm birimler' : ($sc === 'h' ? 'Hastane' : 'Bu birim'), 'updated_at' => $r['updated_at']];
            }
        }
    } catch (Throwable $e) { /* merkez okunamadı: katman yok */ }
    return $cache[$ck] = $o;
}

/** Bu birimde birim yöneticisinin değiştiremeyeceği anahtarlar */
function nm_cfg_locked_keys(?array $t = null): array
{
    if (!nm_multi()) return [];
    $t = $t ?: nm_tenant();
    $o = [];
    foreach (nm_cfg_effective($t) as $grp => $x) if ($x['locked']) foreach (array_merge(nm_cfg_keys($grp), array_keys($x['data'])) as $k) $o[$k] = $grp;
    return $o;
}

/** set_setting kapısı: kilitli anahtarı yalnız sistem yöneticisi (birime girmiş) ve katman uygulaması yazar */
function nm_cfg_blocked(string $k): bool
{
    if (!nm_multi() || !empty($GLOBALS['NM_CFG_WRITING']) || PHP_SAPI === 'cli') return false;
    if (nm_sa_in()) return false;
    return isset(nm_cfg_locked_keys()[$k]);
}

/** Değerleri bir birim veritabanına yaz (null = anahtarı sil → kod varsayılanı) */
function nm_cfg_write(PDO $pdo, array $data): void
{
    $up = $pdo->prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v');
    $del = $pdo->prepare('DELETE FROM settings WHERE k = ?');
    foreach ($data as $k => $v) {
        if (!is_string($k) || $k === '' || strlen($k) > 50 || $k[0] === '@' || is_array($v)) continue;
        if ($v === null) $del->execute([$k]); else $up->execute([$k, (string)$v]);
    }
}

/** Logo dosyaları (4.66.0): katmandaki '@files' {dosya adı: base64} birimin marka klasörüne yazılır */
function nm_cfg_files_collect(string $grp): array
{
    if ($grp !== 'marka' || !function_exists('brand_dir')) return [];
    $o = []; $total = 0;
    foreach (['logo', 'logo_dark', 'icon', 'icon192', 'icon512', 'mail_logo'] as $kind) {
        $f = basename((string)setting('brand_' . $kind, ''));
        if ($f === '' || !is_file(brand_dir() . '/' . $f)) continue;
        $bin = (string)file_get_contents(brand_dir() . '/' . $f);
        $total += strlen($bin);
        if ($total > 4 * 1048576) fail('Logo dosyaları toplam 4 MB’ı geçiyor; daha küçük görseller yükleyin.');
        $o[$f] = base64_encode($bin);
    }
    return $o;
}
function nm_cfg_files_write(array $t, array $data): void
{
    if (empty($data['@files']) || !is_array($data['@files'])) return;
    $d = nm_upload_dir($t) . '/brand';
    if (!is_dir($d)) @mkdir($d, 0775, true);
    foreach ($data['@files'] as $name => $b64) {
        $name = basename((string)$name);
        if (!preg_match('/^[a-z_0-9]+-[a-f0-9]{12}\.(png|jpg|webp|svg|ico)$/', $name) || is_file($d . '/' . $name)) continue;
        @file_put_contents($d . '/' . $name, base64_decode((string)$b64));
    }
}

/** Yeni (ya da 4.62.0’dan sonra ilk açılan) birim: geçerli katmanları al. db() açılışında çağrılır. */
function nm_cfg_seed(PDO $pdo): void
{
    if (!nm_multi()) return;
    try {
        if ($pdo->query("SELECT 1 FROM settings WHERE k = 'cfg_seeded'")->fetchColumn()) return;
        $t = nm_tenant();
        foreach (nm_cfg_effective($t) as $x) { nm_cfg_write($pdo, $x['data']); nm_cfg_files_write($t, $x['data']); }
        if (!empty(nm_cfg_effective($t)['listeler'])) nm_cfg_lists_seed($pdo, nm_cfg_effective($t)['listeler']['data']);
        $pdo->prepare("INSERT INTO settings (k, v) VALUES ('cfg_seeded', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v")->execute([date('Y-m-d H:i:s')]);
        if (function_exists('setting')) setting('', '', true);
    } catch (Throwable $e) { error_log('[dupcii] ayar katmanı uygulanamadı: ' . $e->getMessage()); }
}

/** Katmanın yazılacağı birimler (ve şablonlar): daha özel bir katmanı olanlar hariç */
function nm_cfg_targets(string $scope, int $sid, string $grp): array
{
    $own = [];
    foreach (m_all('SELECT scope, sid FROM cfg_layer WHERE grp = ? AND data NOT IN (\'{}\', \'[]\')', [$grp]) as $r) $own[$r['scope'] . ':' . (int)$r['sid']] = true;
    $out = [];
    foreach (nm_tenants() as $t) {
        $hid = (int)$t['hospital_id'];
        if ($scope === 't' && (int)$t['id'] !== $sid) continue;
        if ($scope === 'h' && ($hid !== $sid || isset($own['t:' . (int)$t['id']]))) continue;
        if ($scope === 'g' && (isset($own['h:' . $hid]) || isset($own['t:' . (int)$t['id']]))) continue;
        $out[] = $t;
    }
    // Hastane şablonları da “tüm birimler” ayarını izler (kendi hastane katmanı yoksa)
    if ($scope === 'g') foreach (m_all('SELECT id FROM hospitals') as $h) if (!isset($own['h:' . (int)$h['id']]) && ($x = nm_cfg_tpl_tenant('zzsh' . (int)$h['id']))) $out[] = $x;
    return $out;
}
