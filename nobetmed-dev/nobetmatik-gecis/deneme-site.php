<?php
/**
 * Sahte NöbetMatik: gecis.php'yi denemek ve dupcii testinde karşı taraf olmak için. Gerçek siteye YÜKLENMEZ.
 *   GECIS_KLASOR=<boş klasör> php -S 127.0.0.1:8290 deneme-site.php
 */
declare(strict_types=1);
if (PHP_SAPI !== 'cli-server') { http_response_code(404); exit; }
function deneme_klasor(): string { return rtrim((string)getenv('GECIS_KLASOR'), '/\\') ?: sys_get_temp_dir(); }
function deneme_ayar(): array
{
    $f = deneme_klasor() . '/ayar.json';
    return (is_file($f) ? json_decode((string)file_get_contents($f), true) : []) + ['acik' => false, 'adres' => 'http://' . $_SERVER['HTTP_HOST'] . '/api.php?action=gecis', 'karsi_adres' => '', 'anahtar' => '', 'kim' => 'yonetim'];
}
const SERVISLER = ['s1' => ['id' => 's1', 'name' => 'Yoğun Bakım', 'hospital' => 'Örnek Hastanesi'], 's2' => ['id' => 's2', 'name' => 'Acil Servis', 'hospital' => 'Örnek Hastanesi']];
const UYELER = [ // şifre hepsinde: Deneme1234
    'm1' => ['Selin Sorumlu', 'selin@nm.test', true, ['s1', 's2']], 'm2' => ['Yeni Kişi', 'yeni.kisi@nm.test', true, ['s1']],
    'm3' => ['Eşsiz Servis', 'essiz@nm.test', true, ['s2']], 'm4' => ['Uğur Üye', 'ugur@nm.test', false, ['s1']], 'm5' => ['Aynı Posta', 'umay@test.com', true, ['s1']],
    'm6' => ['Kemal Kodlu', 'kemal@test.com', true, ['s2']], 'm7' => ['Pelin Kanıtlı', 'pelin@test.com', true, ['s2']], 'm8' => ['Oya Sorumlu', 'oya@nm.test', true, ['s2']], 'm9' => ['Can Kanıtsız', 'can@nm.test', true, ['s2']],
];
/** Sabit örnek + dupcii'nin açtıkları (veri.json) */
function deneme_veri(): array
{
    $f = deneme_klasor() . '/veri.json';
    return is_file($f) ? json_decode((string)file_get_contents($f), true) : ['servis' => SERVISLER, 'uye' => UYELER];
}
function deneme_yaz(callable $f): void { file_put_contents(deneme_klasor() . '/veri.json', json_encode($f(deneme_veri()), JSON_UNESCAPED_UNICODE), LOCK_EX); }
function deneme_servisler(string $id): array { $v = deneme_veri(); return array_values(array_intersect_key($v['servis'], array_flip($v['uye'][$id][3] ?? []))); }
function deneme_uye(string $id): ?array
{
    $v = deneme_veri();
    if (!isset($v['uye'][$id])) return null;
    $x = $v['uye'][$id];
    $s = $_SESSION['servis'] ?? $x[3][0];
    return ['id' => $id, 'created_at' => '2026-01-01 00:00:00', 'name' => $x[0], 'email' => $x[1], 'email_verified' => true, 'title' => 'Hemşire', 'manager' => $x[2], 'unit' => $v['servis'][in_array($s, $x[3], true) ? $s : $x[3][0]]];
}
require __DIR__ . '/gecis-baglanti.php';
require __DIR__ . '/gecis.php';
session_name('nm_deneme');
$yol = (string)parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($yol === '/api.php' && ($_GET['action'] ?? '') === 'gecis') { gecis_calistir(); exit; }
session_start();
if ($yol === '/giris') {
    $don = (string)($_GET['don'] ?? '/');
    if (strncmp($don, 'http://' . $_SERVER['HTTP_HOST'] . '/', strlen('http://' . $_SERVER['HTTP_HOST'] . '/')) !== 0) $don = '/';
    if ($_SERVER['REQUEST_METHOD'] === 'POST') foreach (deneme_veri()['uye'] as $id => $x) if ($x[1] === ($_POST['email'] ?? '') && ($_POST['sifre'] ?? '') === 'Deneme1234') { session_regenerate_id(true); $_SESSION['uye'] = $id; header('Location: ' . $don); exit; }
    gc_sayfa('NöbetMatik deneme girişi', '<form method="post"><input name="email" placeholder="e-posta"><input name="sifre" type="password"><button>Giriş</button></form>');
    exit;
}
if ($yol === '/cikis') { $_SESSION = []; header('Location: /'); exit; }
if ($yol === '/ay') { gc_sayfa('Çizelge', '<p id="kilit">' . (ort_ay_dupciiden((string)$_GET['s'], (string)$_GET['ym']) ? 'kilitli' : 'serbest') . '</p>' . ort_liste_html((string)$_GET['s'], (string)$_GET['ym'])); exit; }
$u = gc_kullanici(); $a = $u ? gc_hesap($u) : null;
gc_sayfa($yol === '/liste' ? 'NöbetMatik listesi' : 'NöbetMatik', $u ? '<p id="ben" data-id="' . $u['id'] . '" data-servis="' . $u['unit']['id'] . '" data-bag="' . gc_e($a['karsi_ad'] ?? '') . '">' . gc_e($u['name']) . ' · ' . gc_e(gc_birim_ad($u['unit'])) . '</p><p><a id="gec" href="' . gc_e(gc_bizim('git')) . '">dupcii’ye geç</a></p>' . gc_form('kaldir', 'Bağı kaldır', [], 'ikincil') : '<p id="yok"><a href="/giris">Giriş</a></p>');
