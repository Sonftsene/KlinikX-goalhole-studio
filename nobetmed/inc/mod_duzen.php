<?php
/**
 * dupcii — Ana sayfa düzeni (4.50.0; 5.16.0'da tek düzen)
 *
 * Bütün hastane ve birimlerde tek düzen vardır; sistem yöneticisi şablonunda durur (merkez m_settings: ui_layout = {base, ver}).
 * Ana sayfa bölümleri (gizli / açık / sıra), kısayollar, üst çubuk simgeleri ve alt menü sekmeleri bu düzenden gelir.
 * Yalnız sistem yöneticisi değiştirir (Sistem › Ortak ayarlar › Görünüm). Rol başına ayrı düzen, hazır düzenler ve kişisel
 * ana sayfa düzeni 5.16.0'da kaldırıldı; kişinin yetkisi olmayan sayfanın kısayolu zaten görünmez.
 * İlk çalıştırmada varsayılan (ilk) birimin düzeni şablona taşınır. Tek birimli kurulumda setting ui_layout, yönetici düzenler.
 * Liste kısayolu birime göre çözülür: l1…l9 = birimin 1.–9. nöbet listesi, t1…t9 = 1.–9. ek tablosu.
 */

const UL_TOP = ['phone', 'search', 'chat', 'compose', 'theme'];      // gizlenebilir üst simgeler (zil ve profil her zaman görünür)
const UL_BOTTOM = ['nobet', 'compose', 'todo'];                       // gizlenebilir alt sekmeler (Ana sayfa ve Menü her zaman)
const UL_CHIPS_MAX = 20;

function ul_clean(?array $L): ?array
{
    if (!is_array($L)) return null;
    $ids = fn($a, int $max) => array_slice(array_values(array_unique(array_filter(array_map('strval', is_array($a) ? $a : []), fn($x) => preg_match('/^[a-z0-9_-]{1,30}$/', $x)))), 0, $max);
    $home = null;
    if (isset($L['home']) && is_array($L['home'])) $home = prefs_clean_home($L['home']);
    $chips = null;
    if (isset($L['chips']) && is_array($L['chips'])) {
        $chips = [];
        foreach ($L['chips'] as $x) {
            $x = (string)$x === 'p:#/klinik/atlas' ? 'p:#/atlas' : (string)$x; // 5.16.0: kendi sayfası
            if ((preg_match('/^([a-z]{2,12}|[lt][1-9])$/', $x) || preg_match('~^p:#/[A-Za-z0-9/_-]{1,60}$~', $x)) && !in_array($x, $chips, true)) $chips[] = $x;
        }
        $chips = array_slice($chips, 0, UL_CHIPS_MAX);
    }
    return [
        'home' => $home,
        'top_hide' => array_values(array_intersect($ids($L['top_hide'] ?? [], 10), UL_TOP)),
        'bottom_hide' => array_values(array_intersect($ids($L['bottom_hide'] ?? [], 10), UL_BOTTOM)),
        'chips' => $chips,
        'chips_big' => !empty($L['chips_big']),
        // Büyük kısayol kutularının boyutu ve telefonda yan yana kaç kutu (0 = kendiliğinden) (4.56.0)
        'chips_size' => in_array($L['chips_size'] ?? '', ['s', 'm', 'l', 'xl'], true) ? $L['chips_size'] : 'm',
        'chips_cols' => in_array((int)($L['chips_cols'] ?? 0), [0, 1, 2, 3, 4], true) ? (int)($L['chips_cols'] ?? 0) : 0,
        // Birim durumu kartının yazı boyutu, yüzde (5.17.0)
        'board_size' => max(80, min(140, (int)round((int)($L['board_size'] ?? 100) / 5) * 5)),
    ];
}

/** Bu kurulumda düzeni ve logoyu kim değiştirir: sistem yöneticisi varsa yalnız o, yoksa birim yöneticisi */
function nm_look_central(): bool { return nm_multi() && nm_sa_exists(); }

function ul_get(): array
{
    if (!nm_multi()) { $j = json_decode((string)setting('ui_layout', ''), true); return is_array($j) ? $j : []; }
    static $c = null;
    if ($c !== null) return $c;
    try {
        $raw = m_setting('ui_layout');
        if ($raw === '') { $raw = ul_from_first(); ul_put($raw); }
        $j = json_decode($raw, true);
        return $c = is_array($j) ? $j : [];
    } catch (Throwable $e) { return $c = []; } // merkez okunamadı: yerleşik düzen
}
function ul_put(string $json): void { m_q('INSERT INTO m_settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', ['ui_layout', $json]); }

/** 5.16.0 geçişi: ilk birimin düzeni ortak şablona taşınır (liste kısayolları sıraya göre) */
function ul_from_first(): string
{
    $pdo = nm_tenant_peek(nm_tenant_default());
    if (!$pdo) return '{}';
    $get = function (string $k) use ($pdo): ?array { $st = $pdo->prepare('SELECT v FROM settings WHERE k = ?'); $st->execute([$k]); $j = json_decode((string)$st->fetchColumn(), true); return is_array($j) ? $j : null; };
    $j = $get('ui_layout');
    $base = $j['base'] ?? null;
    if (!is_array($base)) { $h = $get('home_default'); if (!$h) return '{}'; $base = ['home' => $h, 'chips_big' => true]; }
    $pos = []; $n = ['l' => 0, 't' => 0];
    foreach ($pdo->query('SELECT id, kind FROM rosters ORDER BY sort, id')->fetchAll(PDO::FETCH_ASSOC) as $r) { $g = $r['kind'] === 'tablo' ? 't' : 'l'; $pos['p:#/nobet/' . $r['id']] = $g . ++$n[$g]; }
    if (is_array($base['chips'] ?? null)) {
        $base['chips'] = array_map(fn($x) => $pos[(string)$x] ?? $x, $base['chips']);
        // Eksik personel çağrısı kısayolu (5.16.0): yetkisi olmayanda görünmez
        if (!in_array('p:#/eksik', $base['chips'], true)) $base['chips'][] = 'p:#/eksik';
    }
    return (string)json_encode(['base' => ul_clean($base), 'ver' => (string)($j['ver'] ?? now())], JSON_UNESCAPED_UNICODE);
}

/** Kişinin göreceği düzen (herkeste aynı) */
function ul_for(array $me): ?array
{
    $j = ul_get();
    return empty($j['base']) ? null : $j['base'] + ['ver' => (string)($j['ver'] ?? '')];
}

function ul_need(): array
{
    if (!nm_look_central()) return need_admin();
    // nm_sa_in() burada kullanılmaz: okuyan istekte oturum kilidi bırakıldığı için hep kapalı görünür
    if (empty($_SESSION['sa_in']) || !sa_current() || (nm_tenant()['tpl'] ?? '') !== 'g') fail('Ana sayfa düzeni bütün birimlerde ortaktır; sistem yöneticisi Ortak ayarlar › Görünüm’den değiştirir.', 403);
    return ['id' => null, 'name' => 'Sistem yöneticisi (' . need_sa()['name'] . ')'];
}

function a_ui_layout_get(): void
{
    ul_need();
    $j = ul_get();
    out(['base' => $j['base'] ?? null, 'ver' => $j['ver'] ?? null]);
}

/** {base: L|null} — null: yerleşik düzene döner */
function a_ui_layout_save(): void
{
    $me = ul_need();
    global $IN;
    $base = ul_clean(is_array($IN['base'] ?? null) ? $IN['base'] : null);
    $j = $base ? ['base' => $base, 'ver' => now()] : [];
    $json = $j ? (string)json_encode($j, JSON_UNESCAPED_UNICODE) : '';
    if (nm_multi()) ul_put($json ?: '{}'); else set_setting('ui_layout', $json);
    audit($me, 'settings.save', 'Ana sayfa düzeni', $base ? '' : 'yerleşik düzene döndü');
    if (nm_look_central()) sa_audit(need_sa(), 'cfg.apply', 'Tüm birimler', 'Ana sayfa düzeni' . ($base ? '' : ': yerleşik düzen'));
    out(['base' => $j['base'] ?? null, 'ver' => $j['ver'] ?? null, 'mine' => $base ? $base + ['ver' => $j['ver']] : null]);
}

/* ---------------- Sayfa ve menü adları (yönetici; veritabanında durur, güncellemede değişmez) ---------------- */
function ul_labels(): array
{
    $j = json_decode((string)setting('ui_labels', ''), true);
    if (is_array($j) && isset($j['#/klinik/atlas'])) { $j += ['#/atlas' => $j['#/klinik/atlas']]; unset($j['#/klinik/atlas']); } // 5.16.0: kendi sayfası
    return is_array($j) ? $j : [];
}
/** {labels: {anahtar: ad}} — anahtar: sayfa adresi (#/…) ya da menü başlığı (@nobet, bn:menu…); boş ad varsayılana döner */
function a_ui_labels_save(): void
{
    $me = need_admin();
    global $IN;
    $in = is_array($IN['labels'] ?? null) ? $IN['labels'] : [];
    $o = [];
    foreach (array_slice($in, 0, 200, true) as $k => $v) {
        $k = (string)$k;
        if (!preg_match('~^(#/[A-Za-z0-9/_-]{0,60}|@[a-z]{2,20}|bn:[a-z]{2,10})$~', $k)) continue;
        $v = trim(preg_replace('/\s+/u', ' ', strip_tags((string)$v)));
        if ($v === '') continue;
        $o[$k] = mb_substr($v, 0, 40);
    }
    set_setting('ui_labels', $o ? json_encode($o, JSON_UNESCAPED_UNICODE) : '');
    audit($me, 'settings.save', 'Sayfa ve menü adları', count($o) . ' özel ad');
    out(['labels' => (object)$o]);
}

$GLOBALS['NM_BOOT'][] = fn(array $me): array => ['ui_layout' => ul_for($me), 'ui_labels' => (object)ul_labels(), 'look_central' => nm_look_central()];

return [
    'ui.labels.save' => 'a_ui_labels_save',
    'ui.layout.get' => 'a_ui_layout_get',
    'ui.layout.save' => 'a_ui_layout_save',
];
