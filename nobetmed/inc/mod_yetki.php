<?php
/**
 * Modüller ve yetkiler (4.1).
 *  - Modül aç/kapat: sistem yöneticisi hastane ve birim düzeyinde (merkez module_cfg). Birim kaydı yoksa hastaneye uyar.
 *    Kapalı modülün uçları sunucuda kapanır, istemcide gizlenir. Çekirdek (duyurular, belgeler, okuma, kullanıcılar) hep açık.
 *  - Roller: birim yöneticisi birime özel rol tanımlar; her modül için 'off' (göremez) | 'use' (kullanır) | 'manage' (yönetir).
 *    Rolü olmayan kişide temel yetki geçerlidir: yönetici her şeyi, yayıncı 'manage', üye 'use'. Yönetici her zaman tam yetkilidir.
 *  - Bir eylem bir modüle bağlıysa is_publisher() o modüldeki yetkiye göre karar verir (ör. üyeye "Eksik personel: Yönetir").
 */
declare(strict_types=1);

/** Modül kataloğu: anahtar => [ad, açıklama, bağlı olduğu modül] */
const NM_MODULES = [
    'nobet' => ['Nöbet listeleri ve takvim', 'Excel / Google E-Tablolar listeleri, Takvimim, Kim nöbette, hatırlatmalar, kurallar', null],
    'taraf' => ['Taraf / blok yerleşimi', 'Günlük blok yerleşimi, Sorumlular ekibi, blok kurası, WhatsApp görseli', 'nobet'],
    'kura' => ['Kura', 'Menüdeki Kura sayfası: serbest çekiliş, şablonlar, geçmiş kuralar (Taraf’taki blok kurası ayrı)', null],
    'istekler' => ['Nöbet istekleri', 'Boşluk ve yıllık izin istekleri, dönemler, onay paneli', 'nobet'],
    'ilan' => ['Nöbet ilanı ve değişim', 'Nöbet devretme / değiştirme ilanları ve kişiler arası değişim teklifleri', 'nobet'],
    'eksik' => ['Eksik personel çağrısı', 'Eksik vardiya için uygun kişilere sorma, gönüllü seçme', 'nobet'],
    'gecmis' => ['Değişim geçmişi', 'Değişim, devir, ilan ve çağrı kayıtları (yönetenler)', 'nobet'],
    'rehber' => ['Telefon rehberi', 'Dahili numaralar, santral, acil numaralar (birim + hastane ortak rehberi)', null],
    'mesaj' => ['Mesajlaşma', 'Birim grubu, özel gruplar (birimler arası olabilir), birebir sohbet, dosya ve fotoğraf', null],
    'hbelge' => ['Hastane belgeleri', 'Hastane geneli protokol, talimat, form ve duyurular; birimler arası ortak, okundu onayı', null],
    'cizelge' => ['Nöbet çizelgesi hazırlama', 'Excel kullanmayan birimler için çizelgeyi portalda hazırlama: kural denetimi, otomatik doldurma, yayımlama', 'nobet'],
    'sorun' => ['Birim sorunları', 'Arıza, eksik malzeme ve sorun bildirimi: ana sayfada durum panosu, “Doğrula” ve geri bildirim, kategoriler, takip ve tarihli arşiv. Yönetir: her bildirimi düzenler, kategorisini ve durumunu değiştirir, kapatır, siler', null],
    'yemek' => ['Yemek listesi', 'Hastane yemek menüsü: aylık listeyi PDF / Excel’den yükleme, gün gün menü, saate göre sıradaki öğün, nöbetteki öğünler', null],
    // Temel özellik (modül olarak kapatılmaz): yalnız rol yetkisi — Yönetir: yayımlar · Kullanır: öneri gönderir (onaya düşer) · Kapalı: ekleyemez (4.62.0)
    'icerik' => ['İçerik ekleme', 'Duyuru ve içerik ekleme. Yönetir: doğrudan yayımlar · Kullanır: öneri gönderir, onaya düşer · Kapalı: ekleyemez. Üyelerde başlangıçta kapalı.', null],
    'nmgecis' => ['NöbetMatik geçişi', 'NöbetMatik PRO ile dupcii arasında şifre girmeden hesapla geçiş. Site ve yedek sayfasında açılmadıysa görünmez.', null],
    'ucret' => ['Fazla mesai ücreti', 'Kişinin kendi ücretini girip tahmini tutarı görmesi (yalnız kendisi görür)', 'nobet'],
    // Klinik Araçlar (5.0): başlangıçta kapalı; sistem yöneticisi genel / hastane / birim düzeyinde açar
    'doz' => ['Doz Hesaplama', 'Klinik Araçlar: ilaç hazırlama, seyreltme, infüzyon ve pompa hızı hesabı; genel / hastane / birim ilaç listesi', null],
    'hesap' => ['Hesaplayıcılar', 'Klinik Araçlar: skorlar ve klinik formüller (SOFA, GKS, eGFR, Wells…); genel / hastane / birim kurum notları', null],
    'karar' => ['Karar Rehberi', 'Klinik Araçlar: ilaç ve akış kayıtları (ne zaman, kaçının, hazırlama, dikkat, izlem); genel / hastane / birim içerik, kurum notu ve değişikliği', null],
    'akademi' => ['Akademi', 'Klinik Araçlar: eğitim videoları (YouTube bağlantısı) alan › oynatma listesi › video; genel / hastane / birim içerik, izleme takibi bu cihazda', null],
    'kangazi' => ['Kan Gazı', 'Klinik Araçlar: kan gazı yorumu (asit-baz, kompanzasyon, anyon gap, oksijenasyon, DKA / HHS); hesap tarayıcıda, kaydedilmez. Görüntüden okumayı yalnız sistem yöneticisi açar', null],
    'atlas' => ['Damar & Enjeksiyon', 'Klinik Araçlar: 3B vücut üzerinde damar yolu, IM ve SC bölgeleri; yaşa göre iğne, açı ve hacim. Seçimler kaydedilmez', null],
];

/** Yerleşik olarak kapalı başlayan modüller (çok birimli kurulumda sistem yöneticisi açar) */
const NM_MODULES_OFF = ['doz', 'hesap', 'karar', 'akademi', 'kangazi', 'atlas'];
/** Abonelik paketinden bağımsız modüller: ücretli üyelik kararı verilene kadar Klinik Araçlar pakete bağlı değil */
const NM_MODULES_FREE = ['doz', 'hesap', 'karar', 'akademi', 'kangazi', 'atlas', 'sorun', 'nmgecis'];

/** Modülün yerleşik durumu (hiç ayar yokken) */
function nm_mod_builtin(string $m): bool
{
    return !(nm_multi() && in_array($m, NM_MODULES_OFF, true));
}

/** Bir birim için modül durumu (genel > hastane > birim; abonelik ve bağlı modül hariç) */
function nm_mods_for(array $t): array
{
    $c = [];
    foreach (array_keys(NM_MODULES) as $k) $c[$k] = nm_mod_builtin($k);
    if (!nm_multi()) return $c;
    try {
        foreach (m_all("SELECT module, on_ FROM module_cfg WHERE scope = 'g' AND sid = 0") as $r) if (isset($c[$r['module']])) $c[$r['module']] = (int)$r['on_'] === 1;
        foreach (m_all("SELECT module, on_ FROM module_cfg WHERE scope = 'h' AND sid = ?", [(int)($t['hospital_id'] ?? 0)]) as $r) if (isset($c[$r['module']])) $c[$r['module']] = (int)$r['on_'] === 1;
        foreach (m_all("SELECT module, on_ FROM module_cfg WHERE scope = 't' AND sid = ?", [(int)($t['id'] ?? 0)]) as $r) if (isset($c[$r['module']])) $c[$r['module']] = (int)$r['on_'] === 1;
    } catch (Throwable $e) { /* merkez okunamadıysa yerleşik değerler */ }
    return $c;
}

/** Eylem → modül (önek eşleşmesi; en uzun önek kazanır) */
const NM_ACTION_MODULE = [
    'rosters.' => 'nobet', 'shifts.' => 'nobet', 'gsync.' => 'nobet', 'shiftcodes.' => 'nobet', 'rules.' => 'nobet', 'holidays.' => 'nobet', 'canli.' => 'nobet',
    'side.' => 'taraf', 'placement.' => 'taraf',
    'req.' => 'istekler',
    'listing.' => 'ilan', 'swap.' => 'ilan',
    'callout.' => 'eksik',
    'extra.' => 'eksik',
    'extra.take' => 'ilan',
    'history.' => 'gecmis',
    'phonebook.' => 'rehber',
    'hdoc.' => 'hbelge',
    'chat.' => 'mesaj',
    'call.' => 'mesaj',
    'plan.' => 'cizelge',
    'names.' => 'nobet',
    'meal.' => 'yemek',
    'issue.' => 'sorun', // birim sorunları (5.9.4)
    'kura.' => 'kura', // ayrı modül (5.10.1; önce taraf modülünün parçasıydı)
];

function nm_action_module(string $action): ?string
{
    $best = null; $len = 0;
    foreach (NM_ACTION_MODULE as $p => $m) if (strncmp($action, $p, strlen($p)) === 0 && strlen($p) > $len) { $best = $m; $len = strlen($p); }
    return $best;
}

/* ---------------- Modül aç/kapat (merkez) ---------------- */

/** Bu birimde açık modüller: [modül => bool] */
function nm_mods(): array
{
    static $c = null;
    if ($c !== null) return $c;
    $c = nm_mods_for(nm_multi() ? nm_tenant() : []);
    // Abonelik paketi (zorunluluk açıksa): pakette olmayan modüller kapalı
    if (function_exists('bl_state_cur')) {
        $bs = bl_state_cur();
        if (is_array($bs['modules'] ?? null)) foreach ($c as $k => $v) if (!in_array($k, $bs['modules'], true) && !in_array($k, NM_MODULES_FREE, true)) $c[$k] = false;
    }
    foreach (NM_MODULES as $k => [, , $dep]) if ($dep && empty($c[$dep])) $c[$k] = false; // bağlı olduğu modül kapalıysa
    $c['icerik'] = true; // duyurular temel özellik: yalnız rol yetkisiyle sınırlanır
    return $c;
}

function nm_mod_on(string $m): bool
{
    return nm_mods()[$m] ?? true;
}

/* ---------------- Roller ve izinler ---------------- */

const NM_PERM_LEVELS = ['off', 'use', 'manage'];

/** 5.10.1 öncesi kaydedilen rollerde Kura yok: Taraf düzeyi geçerlidir (rol yeniden kaydedilince kendi değerini alır) */
function role_kura(array $p): array
{
    if (!isset($p['kura']) && isset($p['taraf'])) $p['kura'] = $p['taraf'];
    return $p;
}

function role_perms(?int $roleId): ?array
{
    static $c = [];
    if (!$roleId) return null;
    if (!array_key_exists($roleId, $c)) {
        $r = one('SELECT perms FROM roles WHERE id = ?', [$roleId]);
        $c[$roleId] = $r ? role_kura(json_decode((string)$r['perms'], true) ?: []) : null;
    }
    return $c[$roleId];
}

/* ---------------- Sistem yöneticisi yetki katmanları (4.64.0) ----------------
 * Merkez perm_cfg: scope 'g' (tüm birimler, sid 0) | 'h' (hastane) | 't' (birim) için sınıf başına (admin | editor | member)
 * modül düzeyi; scope 'u' (sid = birim, uid = kişi) kişiye özel. Özel olan genelin üstündedir: kişi > birim > hastane > tüm birimler.
 * Kayıt yoksa yerleşik varsayılan: yönetici ve yayıncı “Yönetir”, üye “Kullanır” (içerik eklemede “Kapalı”).
 * Birim yöneticisinin tanımladığı roller, sistem yöneticisinin yayıncılara izin verdiği düzeyi aşamaz (tavan).
 * Yönetim yetkileri (yalnız birim yöneticisi): kişi yönetimi, yetki / rol verme, birim ayarları — açık | kapalı.
 */
const NM_PERM_CLASSES = ['admin' => 'Birim yöneticisi', 'editor' => 'Sorumlu', 'member' => 'Üye'];
const NM_ADMIN_CAPS = [
    'y_kisi' => ['Kişi yönetimi', 'Kişi ekleme, düzenleme, onaylama, şifre sıfırlama, silme; davet bağlantıları; birimden çıkarma / geri alma'],
    'y_rol' => ['Yetki ve rol verme', 'Kişiyi yönetici / sorumlu yapma, birim rolleri tanımlama ve atama'],
    'y_ayar' => ['Birim ayarları', 'Ayarlar sayfasındaki birim ayarları, marka, vardiya kodları, kategoriler'],
];
/** Eylem → yönetim yetkisi (tam ad ya da "." ile biten önek) */
const NM_ADMIN_CAP_ACTIONS = [
    'admin.user.' => 'y_kisi', 'invites.general' => 'y_kisi', 'invites.personal' => 'y_kisi', 'invites.revoke' => 'y_kisi', 'staff.decide' => 'y_kisi',
    'move.release' => 'y_kisi', 'move.restore' => 'y_kisi', 'move.decide' => 'y_kisi',
    'roles.save' => 'y_rol', 'roles.delete' => 'y_rol', 'roles.assign' => 'y_rol',
    'settings.save' => 'y_ayar', 'brand.save' => 'y_ayar', 'shiftcodes.save' => 'y_ayar', 'tax.save' => 'y_ayar', 'tax.delete' => 'y_ayar',
    'ui.layout.save' => 'y_ayar', 'ui.labels.save' => 'y_ayar', 'home.default.save' => 'y_ayar', 'notif.policy.save' => 'y_ayar', 'mail.design.save' => 'y_ayar',
    'presence.cfg' => 'y_ayar', 'call.cfg' => 'y_ayar', 'side.settings' => 'y_ayar', 'swap.rules' => 'y_ayar', 'holidays.save' => 'y_ayar',
];

function nm_admin_cap_of(string $action): ?string
{
    foreach (NM_ADMIN_CAP_ACTIONS as $p => $c) if ($action === $p || (substr($p, -1) === '.' && strncmp($action, $p, strlen($p)) === 0)) return $c;
    return null;
}

/** Bu birim için geçerli katmanlar: ['g' => [cls][m], 'h' => …, 't' => …, 'u' => [uid][m]] */
function nm_perm_layers(): array
{
    static $c = null;
    if ($c !== null) return $c;
    $c = ['g' => [], 'h' => [], 't' => [], 'u' => []];
    if (!nm_multi()) return $c;
    try {
        $t = nm_tenant();
        $tid = (int)($t['id'] ?? 0);
        if ($tid <= 0) return $c; // ayar şablonu: yalnız sistem yöneticisi
        $rows = m_all("SELECT scope, uid, cls, module, lvl FROM perm_cfg WHERE (scope = 'g' AND sid = 0) OR (scope = 'h' AND sid = ?) OR (scope IN ('t', 'u') AND sid = ?)", [(int)$t['hospital_id'], $tid]);
        foreach ($rows as $r) {
            if ($r['scope'] === 'u') $c['u'][(int)$r['uid']][$r['module']] = $r['lvl'];
            else $c[$r['scope']][$r['cls']][$r['module']] = $r['lvl'];
        }
    } catch (Throwable $e) { /* merkez okunamadıysa yerleşik varsayılanlar */ }
    return $c;
}

/** Sınıfın varsayılanı (kayıt yoksa null): birim > hastane > tüm birimler */
function nm_perm_default(string $cls, string $m, ?array $L = null): ?string
{
    $L = $L ?? nm_perm_layers();
    foreach (['t', 'h', 'g'] as $sc) if (isset($L[$sc][$cls][$m])) return $L[$sc][$cls][$m];
    return null;
}

function nm_perm_builtin(string $cls, string $m): string
{
    if ($cls === 'admin' || $cls === 'editor') return 'manage';
    return $m === 'icerik' ? 'off' : 'use';
}

function nm_perm_min(string $a, string $b): string
{
    $o = array_flip(NM_PERM_LEVELS);
    return ($o[$a] ?? 0) <= ($o[$b] ?? 0) ? $a : $b;
}

/**
 * Yetki hesabı (modülün açık olduğu varsayılır): kişiye özel > sınıf varsayılanı (katmanlar ya da yerleşik);
 * üye / yayıncının birim rolü varsa rol değeri, yayıncı tavanını aşmadan. Dönen: [düzey, kaynak]
 */
function nm_perm_eff(array $L, array $u, ?array $rp, string $m): array
{
    $uid = (int)($u['id'] ?? 0);
    if ($uid && isset($L['u'][$uid][$m]) && in_array($L['u'][$uid][$m], NM_PERM_LEVELS, true)) return [$L['u'][$uid][$m], 'kisi'];
    $cls = ($u['role'] ?? '') === 'admin' ? 'admin' : (($u['role'] ?? '') === 'editor' ? 'editor' : 'member');
    $d = nm_perm_default($cls, $m, $L);
    if ($cls === 'admin') return [$d ?? nm_perm_builtin($cls, $m), $d !== null ? 'varsayilan' : 'yerlesik'];
    // Tavan: sistem yöneticisinin yayıncılara izin verdiği düzey; yayıncılar için ayar yoksa yöneticilere izin verilen düzey.
    // Böylece birim yöneticisi, kendisine kapatılan bir yetkiyi bir rol ya da yayıncı hesabıyla başkasına (ya da ikinci hesabına) veremez.
    $ceil = nm_perm_default('editor', $m, $L) ?? nm_perm_default('admin', $m, $L);
    $lim = function (string $v, string $src) use ($ceil): array { return $ceil !== null && nm_perm_min($v, $ceil) !== $v ? [$ceil, 'tavan'] : [$v, $src]; };
    if ($rp !== null && isset($rp[$m]) && in_array($rp[$m], NM_PERM_LEVELS, true)) return $lim($rp[$m], 'rol');
    if ($d !== null) return [$d, 'varsayilan']; // sistem yöneticisinin bu sınıf için açıkça verdiği düzey
    return $lim(nm_perm_builtin($cls, $m), 'yerlesik');
}

/** Kişinin modüldeki yetkisi: 'off' | 'use' | 'manage' */
function user_perm(?array $u, string $m): string
{
    if (!$u || !nm_mod_on($m)) return 'off';
    if (!empty($u['sa_virtual'])) return 'manage';
    $rp = ($u['role'] ?? '') === 'admin' ? null : role_perms(isset($u['role_id']) ? (int)$u['role_id'] : null);
    return nm_perm_eff(nm_perm_layers(), $u, $rp, $m)[0];
}

/** Birim yöneticisinin yönetim yetkisi açık mı (sistem yöneticisi her zaman) */
function nm_admin_cap(?array $u, string $cap): bool
{
    if (!$u) return false;
    if (!empty($u['sa_virtual'])) return true;
    if (($u['role'] ?? '') !== 'admin') return false;
    $L = nm_perm_layers();
    $uid = (int)($u['id'] ?? 0);
    if ($uid && isset($L['u'][$uid][$cap])) return $L['u'][$uid][$cap] !== 'off';
    return (nm_perm_default('admin', $cap, $L) ?? 'manage') !== 'off';
}

/** Kişinin tüm modüllerdeki yetkisi (açılış verisi için) */
function user_perms(array $u): array
{
    $o = [];
    foreach (array_keys(NM_MODULES) as $m) $o[$m] = user_perm($u, $m);
    return $o;
}

/**
 * Dağıtıcıdan (api.php) önce: eylem bir modüle bağlıysa modül açık mı, kişi görebiliyor mu?
 * Ayrıca is_publisher() bu modülün yetkisine göre karar versin diye bağlamı ayarlar.
 */
function nm_perm_gate(string $action): void
{
    nm_admin_cap_gate($action);
    $m = nm_action_module($action);
    if ($m === null) return;
    $GLOBALS['NM_MOD'] = $m;
    if (!nm_mod_on($m)) fail('“' . NM_MODULES[$m][0] . '” bu birimde kapalı.', 403);
    $u = current_user();
    if ($u && user_perm($u, $m) === 'off') fail('“' . NM_MODULES[$m][0] . '” için yetkiniz yok. Birim yöneticinize başvurun.', 403);
}

/** Yönetim yetkisi kapalı birim yöneticisi o işlemleri yapamaz (dağıtıcıdan önce) */
function nm_admin_cap_gate(string $action): void
{
    $c = nm_admin_cap_of($action);
    if ($c === null) return;
    $u = current_user();
    if ($u && ($u['role'] ?? '') === 'admin' && !nm_admin_cap($u, $c)) fail('“' . NM_ADMIN_CAPS[$c][0] . '” yetkiniz sistem yöneticisince kapatıldı.', 403);
}

/* ---------------- Roller: birim yöneticisi ---------------- */

function role_out(array $r): array
{
    $p = role_kura(json_decode((string)$r['perms'], true) ?: []);
    $o = [];
    foreach (array_keys(NM_MODULES) as $m) $o[$m] = in_array($p[$m] ?? '', NM_PERM_LEVELS, true) ? $p[$m] : null;
    return ['id' => (int)$r['id'], 'name' => $r['name'], 'perms' => $o,
        'users' => (int)val('SELECT COUNT(*) FROM users WHERE role_id = ?', [(int)$r['id']])];
}

function a_roles_list(): void
{
    need_admin();
    out(['roles' => array_map('role_out', all('SELECT * FROM roles ORDER BY sort, name, id')), 'modules' => nm_modules_out()]);
}

function nm_modules_out(): array
{
    $on = nm_mods();
    $o = [];
    foreach (NM_MODULES as $k => [$name, $desc, $dep]) $o[] = ['key' => $k, 'name' => $name, 'desc' => $desc, 'dep' => $dep, 'on' => $on[$k]];
    return $o;
}

function a_roles_save(): void
{
    $me = need_admin();
    global $IN;
    $name = s('name', 80);
    if (mb_strlen($name) < 2) fail('Rol adını girin.');
    $in = is_array($IN['perms'] ?? null) ? $IN['perms'] : [];
    $perms = [];
    foreach (array_keys(NM_MODULES) as $m) if (in_array($in[$m] ?? null, NM_PERM_LEVELS, true)) $perms[$m] = $in[$m];
    $id = (int)(i('id') ?? 0);
    if ($id) {
        $r = one('SELECT * FROM roles WHERE id = ?', [$id]) ?? fail('Rol bulunamadı.', 404);
        q('UPDATE roles SET name = ?, perms = ? WHERE id = ?', [$name, json_encode($perms), $id]);
        audit($me, 'role.save', $name, $r['name'] !== $name ? 'Eski ad: ' . $r['name'] : '');
    } else {
        if ((int)val('SELECT COUNT(*) FROM roles') >= 30) fail('En fazla 30 rol tanımlanabilir.');
        q('INSERT INTO roles (name, perms, sort, created_at) VALUES (?, ?, ?, ?)', [$name, json_encode($perms), (int)val('SELECT COALESCE(MAX(sort), 0) + 1 FROM roles'), now()]);
        $id = insert_id();
        audit($me, 'role.create', $name);
    }
    out(['role' => role_out(one('SELECT * FROM roles WHERE id = ?', [$id]))]);
}

function a_roles_delete(): void
{
    $me = need_admin();
    $r = one('SELECT * FROM roles WHERE id = ?', [(int)i('id')]) ?? fail('Rol bulunamadı.', 404);
    q('UPDATE users SET role_id = NULL WHERE role_id = ?', [$r['id']]);
    q('DELETE FROM roles WHERE id = ?', [$r['id']]);
    audit($me, 'role.delete', $r['name']);
    out();
}

/** Yönetici: kişiye rol ata (boş = temel yetki) */
function a_roles_assign(): void
{
    $me = need_admin();
    $u = one('SELECT * FROM users WHERE id = ?', [(int)i('user_id')]) ?? fail('Kullanıcı bulunamadı.', 404);
    $rid = i('role_id');
    if ($rid && !one('SELECT id FROM roles WHERE id = ?', [$rid])) fail('Rol bulunamadı.', 404);
    q('UPDATE users SET role_id = ? WHERE id = ?', [$rid ?: null, $u['id']]);
    $rn = $rid ? (string)val('SELECT name FROM roles WHERE id = ?', [$rid]) : 'Temel yetki';
    audit($me, 'role.assign', $u['name'], $rn);
    out();
}

/* ---------------- Sistem yöneticisi: modül aç/kapat ---------------- */

function a_sa_modules_get(): void
{
    need_sa();
    [$kind, $id, $row] = sa_modules_scope();
    $own = [];
    foreach (m_all('SELECT module, on_ FROM module_cfg WHERE scope = ? AND sid = ?', [$kind, $id]) as $r) $own[$r['module']] = (int)$r['on_'] === 1;
    // Üst düzeyin geçerli değeri: birim için hastane (o da genel), hastane için genel
    $up = $kind === 't' ? nm_mods_for(['hospital_id' => (int)$row['hospital_id'], 'id' => 0]) : ($kind === 'h' ? nm_mods_for(['hospital_id' => 0, 'id' => 0]) : null);
    $o = [];
    foreach (NM_MODULES as $k => [$name, $desc, $dep]) {
        if ($k === 'icerik') continue; // modül değil, rol yetkisi
        $o[] = ['key' => $k, 'name' => $name, 'desc' => $desc, 'dep' => $dep,
            'value' => array_key_exists($k, $own) ? ($own[$k] ? 'on' : 'off') : ($kind === 'g' ? (nm_mod_builtin($k) ? 'on' : 'off') : 'inherit'),
            'hospital' => $up !== null ? ($up[$k] ?? true) : null];
    }
    out(['modules' => $o, 'core' => ['Duyurular ve belgeler', 'Okuma takibi', 'Bildirimler', 'Kullanıcılar ve davetler']]);
}

function a_sa_modules_save(): void
{
    $sa = need_sa();
    global $IN;
    [$kind, $id, $row] = sa_modules_scope();
    $vals = is_array($IN['modules'] ?? null) ? $IN['modules'] : [];
    $changed = [];
    foreach (array_keys(NM_MODULES) as $m) {
        $v = (string)($vals[$m] ?? '');
        if (!in_array($v, ['on', 'off', 'inherit'], true)) continue;
        $cur = m_val('SELECT on_ FROM module_cfg WHERE scope = ? AND sid = ? AND module = ?', [$kind, $id, $m]);
        $curV = $cur === null || $cur === false ? ($kind === 'g' ? (nm_mod_builtin($m) ? 'on' : 'off') : 'inherit') : ((int)$cur === 1 ? 'on' : 'off');
        // Genelde yerleşik değer kayıt tutmaz; hastane ve birimde açık / kapalı açıkça saklanır (genel ayar değişse de geçerli kalır)
        if ($v === 'inherit' || ($kind === 'g' && ($v === 'on') === nm_mod_builtin($m))) m_q('DELETE FROM module_cfg WHERE scope = ? AND sid = ? AND module = ?', [$kind, $id, $m]);
        else m_q('INSERT OR REPLACE INTO module_cfg (scope, sid, module, on_) VALUES (?, ?, ?, ?)', [$kind, $id, $m, $v === 'on' ? 1 : 0]);
        if ($v !== $curV) $changed[] = NM_MODULES[$m][0] . ': ' . ['on' => 'açık', 'off' => 'kapalı', 'inherit' => $kind === 'h' ? 'genele uy' : 'hastaneye uy'][$v];
    }
    sa_audit($sa, 'modules', ['g' => 'Tüm birimler', 'h' => 'Hastane: ', 't' => 'Birim: '][$kind] . ($row['name'] ?? ''), $changed ? implode(', ', $changed) : 'değişiklik yok');
    out();
}

/** Modül ayarının kapsamı: all → genel | hospital → hastane | tenant → birim */
function sa_modules_scope(): array
{
    $k = s('kind', 10);
    $id = (int)(i('id') ?? 0);
    if ($k === 'all') return ['g', 0, ['name' => '']];
    $kind = $k === 'hospital' ? 'h' : 't';
    $row = $kind === 'h' ? m_one('SELECT * FROM hospitals WHERE id = ?', [$id]) : m_one('SELECT * FROM tenants WHERE id = ?', [$id]);
    if (!$row) fail('Bu kayıt silinmiş ya da değişmiş olabilir. Sayfayı yenileyin.', 404);
    return [$kind, $id, $row];
}

/* ---------------- Sistem yöneticisi: yetki katmanları (4.64.0) ---------------- */

/** Kapsam çözümü: g (tüm birimler) | h (hastane) | t (birim) → [scope, sid, kayıt, ad] */
function sa_perm_scope(): array
{
    $sc = s('scope', 2);
    $id = (int)(i('id') ?? 0);
    if ($sc === 'g') return ['g', 0, null, 'Tüm birimler'];
    if ($sc === 'h') { $h = m_one('SELECT * FROM hospitals WHERE id = ?', [$id]) ?? fail('Hastane bulunamadı. Sayfayı yenileyin.', 404); return ['h', $id, $h, (string)$h['name']]; }
    if ($sc === 't') { $t = m_one('SELECT * FROM tenants WHERE id = ?', [$id]) ?? fail('Birim bulunamadı. Sayfayı yenileyin.', 404); return ['t', $id, $t, (string)$t['name']]; }
    fail('Geçersiz kapsam.');
}

/** Bir birimin katmanları (o birime girmeden) */
function sa_perm_layers_for(array $t): array
{
    $L = ['g' => [], 'h' => [], 't' => [], 'u' => []];
    foreach (m_all("SELECT scope, uid, cls, module, lvl FROM perm_cfg WHERE (scope = 'g' AND sid = 0) OR (scope = 'h' AND sid = ?) OR (scope IN ('t', 'u') AND sid = ?)", [(int)$t['hospital_id'], (int)$t['id']]) as $r) {
        if ($r['scope'] === 'u') $L['u'][(int)$r['uid']][$r['module']] = $r['lvl'];
        else $L[$r['scope']][$r['cls']][$r['module']] = $r['lvl'];
    }
    return $L;
}

function sa_perm_catalog(): array
{
    $mods = [];
    foreach (NM_MODULES as $k => [$name, $desc, $dep]) $mods[] = ['key' => $k, 'name' => $name, 'desc' => $desc];
    $caps = [];
    foreach (NM_ADMIN_CAPS as $k => [$name, $desc]) $caps[] = ['key' => $k, 'name' => $name, 'desc' => $desc];
    return ['modules' => $mods, 'caps' => $caps, 'classes' => NM_PERM_CLASSES];
}

function a_sa_perms_get(): void
{
    need_sa();
    [$sc, $sid, $row] = sa_perm_scope();
    $own = [];
    foreach (m_all("SELECT cls, module, lvl FROM perm_cfg WHERE scope = ? AND sid = ? AND uid = 0", [$sc, $sid]) as $r) $own[$r['cls']][$r['module']] = $r['lvl'];
    // Üst katmanın değeri (bu kapsamda kayıt yoksa geçerli olan)
    $up = ['g' => [], 'h' => []];
    if ($sc !== 'g') foreach (m_all("SELECT cls, module, lvl FROM perm_cfg WHERE scope = 'g' AND sid = 0", []) as $r) $up['g'][$r['cls']][$r['module']] = $r['lvl'];
    if ($sc === 't') foreach (m_all("SELECT cls, module, lvl FROM perm_cfg WHERE scope = 'h' AND sid = ?", [(int)$row['hospital_id']]) as $r) $up['h'][$r['cls']][$r['module']] = $r['lvl'];
    $inh = [];
    foreach (array_keys(NM_PERM_CLASSES) as $cls) {
        foreach (array_merge(array_keys(NM_MODULES), array_keys(NM_ADMIN_CAPS)) as $m) {
            $v = $up['h'][$cls][$m] ?? $up['g'][$cls][$m] ?? null;
            $from = isset($up['h'][$cls][$m]) ? 'hastane' : (isset($up['g'][$cls][$m]) ? 'genel' : 'yerlesik');
            $inh[$cls][$m] = ['v' => $v ?? (isset(NM_ADMIN_CAPS[$m]) ? 'manage' : nm_perm_builtin($cls, $m)), 'from' => $from];
        }
    }
    out(sa_perm_catalog() + ['own' => (object)$own, 'inherit' => $inh]);
}

function a_sa_perms_save(): void
{
    $sa = need_sa();
    global $IN;
    [$sc, $sid, , $label] = sa_perm_scope();
    $vals = is_array($IN['values'] ?? null) ? $IN['values'] : [];
    $n = 0;
    foreach (array_keys(NM_PERM_CLASSES) as $cls) {
        foreach (array_merge(array_keys(NM_MODULES), array_keys(NM_ADMIN_CAPS)) as $m) {
            if (!isset($vals[$cls]) || !is_array($vals[$cls]) || !array_key_exists($m, $vals[$cls])) continue;
            if (isset(NM_ADMIN_CAPS[$m]) && $cls !== 'admin') continue; // yönetim yetkileri yalnız yöneticide
            $v = (string)$vals[$cls][$m];
            if ($v === 'inherit' || $v === '') { m_q('DELETE FROM perm_cfg WHERE scope = ? AND sid = ? AND uid = 0 AND cls = ? AND module = ?', [$sc, $sid, $cls, $m]); continue; }
            if (isset(NM_ADMIN_CAPS[$m]) ? !in_array($v, ['manage', 'off'], true) : !in_array($v, NM_PERM_LEVELS, true)) continue;
            m_q('INSERT OR REPLACE INTO perm_cfg (scope, sid, uid, cls, module, lvl) VALUES (?, ?, 0, ?, ?, ?)', [$sc, $sid, $cls, $m, $v]);
            $n++;
        }
    }
    sa_audit($sa, 'perms', ['g' => 'Genel', 'h' => 'Hastane', 't' => 'Birim'][$sc] . ': ' . $label, $n . ' özel ayar');
    out();
}

/** Birimin sorumluları (yönetici, yayıncı, birim rolü olanlar) ve etkin yetkileri — içerik değil, yalnız ad / yetki */
function a_sa_perms_people(): void
{
    need_sa();
    $t = m_one('SELECT * FROM tenants WHERE id = ?', [(int)(i('id') ?? 0)]) ?? fail('Birim bulunamadı. Sayfayı yenileyin.', 404);
    $p = nm_tenant_peek($t);
    $L = sa_perm_layers_for($t);
    $people = [];
    if ($p) {
        try {
            $roles = [];
            foreach ($p->query('SELECT id, name, perms FROM roles')->fetchAll() as $r) $roles[(int)$r['id']] = ['name' => (string)$r['name'], 'perms' => json_decode((string)$r['perms'], true) ?: []];
            $rows = $p->query("SELECT id, name, email, role, role_id, status FROM users WHERE status IN ('active', 'pending', 'disabled') AND (role IN ('admin', 'editor') OR role_id IS NOT NULL) ORDER BY CASE role WHEN 'admin' THEN 0 WHEN 'editor' THEN 1 ELSE 2 END, name")->fetchAll();
            $modOn = nm_mods_for($t);
            foreach (NM_MODULES as $k => [, , $dep]) if ($dep && empty($modOn[$dep])) $modOn[$k] = false;
            $modOn['icerik'] = true;
            foreach ($rows as $u) {
                $rp = $u['role'] !== 'admin' && $u['role_id'] && isset($roles[(int)$u['role_id']]) ? $roles[(int)$u['role_id']]['perms'] : null;
                $eff = [];
                foreach (array_keys(NM_MODULES) as $m) { [$v, $src] = $modOn[$m] ? nm_perm_eff($L, $u, $rp, $m) : ['off', 'modul']; $eff[$m] = ['v' => $v, 'src' => $src]; }
                if ($u['role'] === 'admin') foreach (array_keys(NM_ADMIN_CAPS) as $c) {
                    $uo = $L['u'][(int)$u['id']][$c] ?? null;
                    $eff[$c] = ['v' => $uo ?? nm_perm_default('admin', $c, $L) ?? 'manage', 'src' => $uo !== null ? 'kisi' : (nm_perm_default('admin', $c, $L) !== null ? 'varsayilan' : 'yerlesik')];
                }
                $people[] = ['id' => (int)$u['id'], 'name' => (string)$u['name'], 'email' => (string)$u['email'], 'role' => (string)$u['role'], 'status' => (string)$u['status'],
                    'role_name' => $rp !== null ? $roles[(int)$u['role_id']]['name'] : null, 'own' => (object)($L['u'][(int)$u['id']] ?? []), 'eff' => $eff];
            }
        } catch (Throwable $e) { /* yeni birim: tablo henüz yok */ }
    }
    out(sa_perm_catalog() + ['people' => $people, 'mod_on' => isset($modOn) ? $modOn : null]);
}

function a_sa_perms_person(): void
{
    $sa = need_sa();
    global $IN;
    $t = m_one('SELECT * FROM tenants WHERE id = ?', [(int)(i('tenant_id') ?? 0)]) ?? fail('Birim bulunamadı. Sayfayı yenileyin.', 404);
    $uid = (int)(i('user_id') ?? 0);
    $p = nm_tenant_peek($t);
    $u = null;
    if ($p) { try { $st = $p->prepare('SELECT id, name, role FROM users WHERE id = ?'); $st->execute([$uid]); $u = $st->fetch() ?: null; } catch (Throwable $e) { $u = null; } }
    if (!$u) fail('Kişi bulunamadı. Sayfayı yenileyin.', 404);
    $vals = is_array($IN['values'] ?? null) ? $IN['values'] : [];
    $n = 0;
    foreach (array_merge(array_keys(NM_MODULES), array_keys(NM_ADMIN_CAPS)) as $m) {
        if (!array_key_exists($m, $vals)) continue;
        $v = (string)$vals[$m];
        if ($v === 'inherit' || $v === '' || (isset(NM_ADMIN_CAPS[$m]) && $u['role'] !== 'admin')) { m_q("DELETE FROM perm_cfg WHERE scope = 'u' AND sid = ? AND uid = ? AND module = ?", [(int)$t['id'], $uid, $m]); continue; }
        if (isset(NM_ADMIN_CAPS[$m]) ? !in_array($v, ['manage', 'off'], true) : !in_array($v, NM_PERM_LEVELS, true)) continue;
        m_q("INSERT OR REPLACE INTO perm_cfg (scope, sid, uid, cls, module, lvl) VALUES ('u', ?, ?, '', ?, ?)", [(int)$t['id'], $uid, $m, $v]);
        $n++;
    }
    sa_audit($sa, 'perms.person', $t['name'] . ' · ' . $u['name'], $n ? $n . ' kişiye özel ayar' : 'varsayılana döndü');
    out();
}

// Yöneticiye rol listesi (kullanıcı formunda seçim için)
/** Bir bölüm bu kişiye neden görünmüyor (görünüyorsa null): birim / hastane ayarı, abonelik paketi, bağlı modül ya da rol */
function nm_mod_why(string $m, array $u): ?string
{
    if (!isset(NM_MODULES[$m])) return null;
    if (!nm_mod_on($m)) {
        if (nm_multi()) {
            try {
                $t = nm_tenant();
                $tv = m_val("SELECT on_ FROM module_cfg WHERE scope = 't' AND sid = ? AND module = ?", [(int)$t['id'], $m]);
                if ($tv !== null && $tv !== false && (int)$tv === 0) return 'biriminizde kapalı (sistem yöneticisi ayarı)';
                $hv = m_val("SELECT on_ FROM module_cfg WHERE scope = 'h' AND sid = ? AND module = ?", [(int)$t['hospital_id'], $m]);
                if (($tv === null || $tv === false) && $hv !== null && $hv !== false && (int)$hv === 0) return 'hastanenizde kapalı (sistem yöneticisi ayarı)';
                if (($tv === null || $tv === false) && ($hv === null || $hv === false)) return 'henüz açılmadı (sistem yöneticisi açar)';
            } catch (Throwable $e) { /* */ }
        }
        if (function_exists('bl_state_cur')) {
            $bs = bl_state_cur();
            if (is_array($bs['modules'] ?? null) && !in_array($m, $bs['modules'], true) && !in_array($m, NM_MODULES_FREE, true)) return 'abonelik paketinizde yok';
        }
        $dep = NM_MODULES[$m][2];
        if ($dep && !nm_mod_on($dep)) return '“' . NM_MODULES[$dep][0] . '” kapalı olduğu için';
        return 'biriminizde kapalı';
    }
    if (user_perm($u, $m) === 'off') {
        $rn = !empty($u['role_id']) ? (string)(val('SELECT name FROM roles WHERE id = ?', [(int)$u['role_id']]) ?: '') : '';
        return $rn !== '' ? '“' . $rn . '” rolünüzde kapalı (birim yöneticisi ayarı)' : 'yetkiniz kapalı';
    }
    return null;
}
$GLOBALS['NM_BOOT'][] = function (array $me): array {
    $o = [];
    foreach (NM_MODULES as $m => $def) { if ($m === 'icerik') continue; /* bölüm değil, ekleme yetkisi */ $w = nm_mod_why($m, $me); if ($w !== null) $o[$m] = ['name' => $def[0], 'why' => $w]; }
    return ['mods_why' => (object)$o];
};
$GLOBALS['NM_BOOT'][] = function (array $me): array {
    if (($me['role'] ?? '') === 'editor') return ['acaps' => ['y_kisi' => is_staff_mgr($me)]]; // “Ekibiniz” kartı
    if (($me['role'] ?? '') !== 'admin') return [];
    $o = [];
    foreach (array_keys(NM_ADMIN_CAPS) as $c) $o[$c] = nm_admin_cap($me, $c);
    return ['acaps' => $o];
};
$GLOBALS['NM_BOOT'][] = fn(array $me): array => $me['role'] === 'admin' ? ['roles' => array_map(fn($r) => ['id' => (int)$r['id'], 'name' => $r['name']], all('SELECT id, name FROM roles ORDER BY sort, name, id'))] : [];

/* ---------------- Görevler: kapalı modülün zamanlanmış işleri çalışmaz ---------------- */
$GLOBALS['NM_JOB_MODULE'] = ($GLOBALS['NM_JOB_MODULE'] ?? []) + ['requests' => 'istekler', 'remind_personal' => 'nobet']; // market: süresi geçen ilan/çağrıları kapatır, her zaman çalışır

return [
    'roles.list' => 'a_roles_list',
    'roles.save' => 'a_roles_save',
    'roles.delete' => 'a_roles_delete',
    'roles.assign' => 'a_roles_assign',
    'sa.modules.get' => 'a_sa_modules_get',
    'sa.modules.save' => 'a_sa_modules_save',
    'sa.perms.get' => 'a_sa_perms_get',
    'sa.perms.save' => 'a_sa_perms_save',
    'sa.perms.people' => 'a_sa_perms_people',
    'sa.perms.person' => 'a_sa_perms_person',
];
