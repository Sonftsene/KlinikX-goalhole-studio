<?php
/**
 * NöbetMatik PRO tarafı: dupcii ↔ NöbetMatik hesapla geçiş (sözleşme v1).
 * Bu dosyadaki kurallara dokunmayın; NöbetMatik'e bağlanan yerler gecis-baglanti.php içindeki gc_* işlevleridir (KURULUM: NOBETMATIK-GECIS.md).
 * PHP 7.4+, SQLite ve MySQL / MariaDB ile çalışır. Giriş noktası: gecis_calistir()
 */
declare(strict_types=1);

// dupcii ortak işlemleri (birim, liste, e-posta kodu): dosyalar yüklüyse kendiliğinden açılır
if (is_file(__DIR__ . '/ortak.php') && is_file(__DIR__ . '/ortak-baglanti.php')) { require_once __DIR__ . '/ortak-baglanti.php'; require_once __DIR__ . '/ortak.php'; }

const GC_V = 1;
const GC_KOD_SN = 60;      // geçiş kodu
const GC_KOD_TEKRAR_SN = 30; // kullanılmış kod bu süre içinde yinelenirse aynı yanıt (telefon adresi iki kez açabiliyor)
const GC_BAG_SN = 1800;    // bağlama ekranı ve bağ anahtarı
const GC_DURUM_SN = 900;   // karşı sitede giriş yapma süresi

/* ---------------- Kayıtlar ---------------- */

function gc_q(string $sql, array $p = []): PDOStatement
{
    static $hazir = false;
    $db = gc_db();
    if (!$hazir) {
        $hazir = true;
        $db->exec('CREATE TABLE IF NOT EXISTS gecis_hesap (uid VARCHAR(64) NOT NULL PRIMARY KEY, damga VARCHAR(40) NOT NULL, sub VARCHAR(80) NOT NULL UNIQUE, karsi_sub VARCHAR(100) NULL UNIQUE,
            karsi_ad VARCHAR(160) NULL, onay_at VARCHAR(19) NULL, bag_at VARCHAR(19) NULL)');
        $db->exec('CREATE TABLE IF NOT EXISTS gecis_kod (h VARCHAR(64) NOT NULL PRIMARY KEY, tur VARCHAR(10) NOT NULL, sub VARCHAR(80) NOT NULL, veri TEXT NOT NULL, bitis INT NOT NULL)');
    }
    $st = $db->prepare($sql);
    $st->execute($p);
    return $st;
}
function gc_bir(string $sql, array $p = []): ?array { $r = gc_q($sql, $p)->fetch(PDO::FETCH_ASSOC); return $r === false ? null : $r; }

/** Kişinin karşı siteye verilen değişmez, tahmin edilemez numarası */
function gc_hesap(array $u, bool $ac = false): ?array
{
    $a = gc_bir('SELECT * FROM gecis_hesap WHERE uid = ?', [(string)$u['id']]);
    if ($a && $a['damga'] !== (string)$u['created_at']) { gc_q('DELETE FROM gecis_hesap WHERE uid = ?', [(string)$u['id']]); $a = null; } // numara başka hesaba geçmiş
    if (!$a && $ac) {
        gc_q('INSERT INTO gecis_hesap (uid, damga, sub) VALUES (?, ?, ?)', [(string)$u['id'], (string)$u['created_at'], 'n_' . bin2hex(random_bytes(16))]);
        $a = gc_bir('SELECT * FROM gecis_hesap WHERE uid = ?', [(string)$u['id']]);
    }
    return $a;
}
/** Bire bir bağ */
function gc_bagla(array $a, string $karsi, string $ad): void
{
    gc_q('UPDATE gecis_hesap SET karsi_sub = NULL, karsi_ad = NULL, bag_at = NULL WHERE karsi_sub = ? AND sub <> ?', [$karsi, $a['sub']]);
    gc_q('UPDATE gecis_hesap SET karsi_sub = ?, karsi_ad = ?, bag_at = ?, onay_at = COALESCE(onay_at, ?) WHERE sub = ?', [$karsi, mb_substr($ad, 0, 120), date('Y-m-d H:i:s'), date('Y-m-d H:i:s'), $a['sub']]);
}
/** Hesap silinirken çağırın */
function gecis_hesap_silindi(string $uid): void { gc_q('DELETE FROM gecis_hesap WHERE uid = ?', [$uid]); }

function gc_kod_ver(string $tur, string $sub, array $veri, int $sn): string
{
    gc_q('DELETE FROM gecis_kod WHERE bitis < ?', [time()]);
    $k = bin2hex(random_bytes(32));
    gc_q('INSERT INTO gecis_kod (h, tur, sub, veri, bitis) VALUES (?, ?, ?, ?, ?)', [hash('sha256', $k), $tur, $sub, json_encode($veri, JSON_UNESCAPED_UNICODE), time() + $sn]);
    return $k;
}
function gc_kod_al(string $tur, string $k): ?array
{
    if (!preg_match('/^[a-f0-9]{64}$/', $k)) return null;
    $h = hash('sha256', $k);
    $r = gc_bir('SELECT * FROM gecis_kod WHERE h = ? AND tur = ? AND bitis >= ?', [$h, $tur, time()]);
    if ($tur === 'code') { // yalnız ortak anahtarı olan karşı sunucu sorabilir; ömrü 60 sn'yi hiç aşmaz
        if ($r) gc_q("UPDATE gecis_kod SET tur = 'code2', bitis = ? WHERE h = ? AND tur = 'code'", [min((int)$r['bitis'], time() + GC_KOD_TEKRAR_SN), $h]);
        return $r ?: gc_bir("SELECT * FROM gecis_kod WHERE h = ? AND tur = 'code2' AND bitis >= ?", [$h, time()]);
    }
    return $r && gc_q('DELETE FROM gecis_kod WHERE h = ?', [$h])->rowCount() === 1 ? $r : null; // tek kullanımlık
}

/* ---------------- Yardımcılar ---------------- */

function gc_ortak(): bool { return function_exists('ort_sunucu'); }
function gc_acik(): bool { $c = gc_ayar(); return !empty($c['acik']) && $c['karsi_adres'] !== '' && $c['anahtar'] !== ''; }
function gc_adres(string $taban, string $op, array $q = []): string { return $taban . (strpos($taban, '?') === false ? '?' : '&') . http_build_query(['op' => $op] + $q); }
function gc_karsi(string $op, array $q = []): string { return gc_adres((string)gc_ayar()['karsi_adres'], $op, $q); }
function gc_bizim(string $op, array $q = []): string { return gc_adres((string)gc_ayar()['adres'], $op, $q); }
function gc_git(string $u): void { header('Location: ' . $u, true, 302); exit; }
function gc_e(?string $s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function gc_izinli(?array $u): bool { return $u && gc_acik() && ((gc_ayar()['kim'] ?? 'yonetim') === 'herkes' || !empty($u['manager'])); }
function gc_hedef(string $t): string { return in_array($t, ['ana', 'liste'], true) ? $t : 'ana'; }
function gc_birim_ad(?array $b): string { return $b ? implode(' · ', array_filter([$b['hospital'] ?? '', $b['name'] ?? ''])) : ''; }

/** Sayfa içi form (CSRF korumalı) */
function gc_form(string $op, string $dugme, array $alan = [], string $sinif = 'birincil'): string
{
    if (empty($_SESSION['gc_csrf'])) $_SESSION['gc_csrf'] = bin2hex(random_bytes(16));
    $h = '<form method="post" action="' . gc_e(gc_bizim($op)) . '"><input type="hidden" name="gc_csrf" value="' . $_SESSION['gc_csrf'] . '">';
    foreach ($alan as $k => $v) $h .= '<input type="hidden" name="' . gc_e($k) . '" value="' . gc_e($v) . '">';
    return $h . '<button type="submit" class="' . $sinif . '">' . gc_e($dugme) . '</button></form>';
}
function gc_csrf(): void
{
    if (empty($_SESSION['gc_csrf']) || !hash_equals((string)$_SESSION['gc_csrf'], (string)($_POST['gc_csrf'] ?? ''))) { http_response_code(419); gc_sayfa('Süre doldu', '<p>Sayfayı yenileyip yeniden deneyin.</p>'); exit; }
}
function gc_hata(string $m): void { gc_sayfa('Geçiş yapılamadı', '<p>' . gc_e($m) . '</p><p><a href="' . gc_e(gc_ana_adres('ana')) . '">NöbetMatik’e dön</a></p>'); exit; }

/** dupcii sunucusuna istek. Dönen: [yanıt | null, hata] */
function gc_iste(string $op, array $govde): array
{
    $c = gc_ayar();
    $ch = curl_init(gc_karsi($op));
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => json_encode(['v' => GC_V] + $govde, JSON_UNESCAPED_UNICODE), CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 10,
        CURLOPT_FOLLOWLOCATION => false, CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json', 'Authorization: Bearer ' . $c['anahtar'], 'Expect:']]);
    $raw = curl_exec($ch); $kod = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    if ($raw === false) return [null, 'dupcii’ye şu an ulaşılamıyor. Biraz sonra yeniden deneyin.'];
    $j = json_decode((string)$raw, true);
    if ($kod === 200 && is_array($j) && !empty($j['ok'])) return [$j, ''];
    return [null, is_array($j) && is_string($j['error'] ?? null) ? $j['error'] : 'dupcii beklenmeyen yanıt verdi (' . $kod . ').'];
}

/** Karşıya verilecek kimlik ve kodu */
function gc_kimlik_kodu(array $u, array $a, string $hedef): string
{
    return gc_kod_ver('code', $a['sub'], ['v' => GC_V, 'iss' => 'nobetmatik', 'sub' => $a['sub'], 'peer_sub' => $a['karsi_sub'], 'name' => (string)$u['name'], 'email' => mb_strtolower((string)$u['email']),
        'email_verified' => !empty($u['email_verified']), 'email_kanit' => gc_ortak() && ort_eposta_kanitli((string)$u['id']), 'title' => (string)($u['title'] ?? ''), 'manager' => !empty($u['manager']), 'unit' => $u['unit'] ?? null, 'peer_units' => [], 'to' => $hedef], GC_KOD_SN);
}
function gc_onay_metni(array $u): string
{
    return '<p><b>' . gc_e((string)parse_url((string)gc_ayar()['karsi_adres'], PHP_URL_HOST)) . '</b> adresine şunlar gönderilir: adınız (' . gc_e($u['name']) . '), e-postanız (' . gc_e($u['email']) . '), unvanınız ve servisiniz ('
        . gc_e(gc_birim_ad($u['unit'] ?? null)) . '). Şifreniz ve yetkileriniz gönderilmez. Bir kez sorulur.</p>';
}
function gc_onayla(array $a): void { gc_q('UPDATE gecis_hesap SET onay_at = ? WHERE sub = ?', [date('Y-m-d H:i:s'), $a['sub']]); }

/* ---------------- Giriş noktası ---------------- */

function gecis_calistir(): void
{
    header('Cache-Control: no-store');
    header('Referrer-Policy: no-referrer');
    $op = is_string($_GET['op'] ?? null) ? $_GET['op'] : '';
    $post = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST';
    if ($post && in_array($op, array_merge(['token', 'bagla', 'coz', 'ping'], gc_ortak() ? ORT_OP : []), true)) { gc_sunucu($op); return; }
    if (session_status() !== PHP_SESSION_ACTIVE) session_start();
    if (!gc_acik()) gc_hata('dupcii geçişi şu an kapalı.');
    if ($post) gc_csrf();
    $g = function (string $k): string { return is_string($_GET[$k] ?? null) ? $_GET[$k] : ''; };

    if ($op === 'git') { // NöbetMatik'teki “dupcii'ye geç” düğmesi
        $u = gc_kullanici();
        if (!$u) gc_git(gc_giris_adresi(gc_bizim('git', ['to' => gc_hedef($g('to'))])));
        if (!gc_izinli($u)) gc_hata('dupcii geçişi hesabınıza açık değil.');
        $a = gc_hesap($u, true);
        if (!$a['onay_at'] && $post) { gc_onayla($a); $a['onay_at'] = '1'; }
        $to = gc_hedef($post ? (string)($_POST['to'] ?? '') : $g('to'));
        if (!$a['onay_at']) { gc_sayfa('dupcii’ye geçin', gc_onay_metni($u) . gc_form('git', 'Onayla ve geç', ['to' => $to])); return; }
        gc_git(gc_karsi('basla', ['to' => $to]));
    }
    if ($op === 'basla') { // dupcii'deki “NöbetMatik'e geç” buraya gelir
        $st = bin2hex(random_bytes(24));
        $_SESSION['gc_durum'] = ['s' => $st, 't' => time(), 'to' => gc_hedef($g('to'))];
        gc_git(gc_karsi('izin', ['state' => $st, 'v' => GC_V]));
    }
    if ($op === 'izin') { // dupcii bu sitedeki oturumu soruyor
        $st = $post ? (string)($_SESSION['gc_izin'] ?? '') : $g('state');
        if (!preg_match('/^[A-Za-z0-9_-]{16,128}$/', $st)) gc_hata('Geçiş bağlantısı eksik. dupcii’den yeniden deneyin.');
        $_SESSION['gc_izin'] = $st;
        if ($post && !empty($_POST['vazgec'])) { unset($_SESSION['gc_izin']); gc_git(gc_karsi('don', ['hata' => 'vazgecti', 'state' => $st])); }
        $u = gc_kullanici();
        if (!$u) gc_git(gc_giris_adresi(gc_bizim('izin', ['state' => $st])));
        if (!gc_izinli($u)) { unset($_SESSION['gc_izin']); gc_git(gc_karsi('don', ['hata' => 'yetki', 'state' => $st])); }
        $a = gc_hesap($u, true);
        if (!$a['onay_at'] && $post) { gc_onayla($a); $a['onay_at'] = '1'; }
        if (!$a['onay_at']) { gc_sayfa('dupcii’ye geçin', gc_onay_metni($u) . gc_form('izin', 'Onayla ve geç') . gc_form('izin', 'Vazgeç', ['vazgec' => '1'], 'ikincil')); return; }
        unset($_SESSION['gc_izin']);
        gc_git(gc_karsi('don', ['code' => gc_kimlik_kodu($u, $a, 'ana'), 'state' => $st]));
    }
    if ($op === 'don') { // dupcii'den dönüş
        // Aynı dönüş adresi bu oturumda ikinci kez açıldı (yüklü uygulama + tarayıcı, uygulamanın yeniden açılması): kaldığı yerden sürer
        $kh = $g('code') !== '' ? hash('sha256', $g('code')) : '';
        if ($kh !== '' && hash_equals((string)($_SESSION['gc_bitti'] ?? ''), $kh)) gc_git(isset($_SESSION['gc_gelen']) ? gc_bizim('gir') : gc_ana_adres('ana'));
        $d = $_SESSION['gc_durum'] ?? null; unset($_SESSION['gc_durum'], $_SESSION['gc_gelen']);
        $st = $g('state');
        if ($st !== '' && (!is_array($d) || $d['t'] < time() - GC_DURUM_SN || !hash_equals($d['s'], $st))) gc_hata('Geçişin süresi doldu. Yeniden deneyin.');
        if ($g('hata') !== '') gc_hata(['vazgecti' => 'Geçişten vazgeçtiniz.', 'yetki' => 'dupcii’deki hesabınız bu geçişi kullanamıyor.', 'kapali' => 'dupcii’de geçiş kapalı.'][$g('hata')] ?? 'Geçiş tamamlanamadı.');
        [$r, $e] = gc_iste('token', ['code' => $g('code')]);
        // Uygulamadan gelen eski / kullanılmış kod: girişliyse ana sayfa, değilse geçiş bu tarayıcıda kendiliğinden baştan başlar
        if (!$r && $st === '') gc_git(gc_kullanici() ? gc_ana_adres('ana') : gc_bizim('basla'));
        $k = $r['kimlik'] ?? null;
        if (!is_array($k) || (int)($k['v'] ?? 0) !== GC_V || ($k['iss'] ?? '') !== 'dupcii' || !preg_match('/^[A-Za-z0-9_.:-]{8,100}$/', (string)($k['sub'] ?? ''))) gc_hata($e ?: 'dupcii kimlik yanıtı eksik.');
        if ($st !== '' && $d['to'] !== 'ana') $k['to'] = $d['to'];
        $_SESSION['gc_bitti'] = $kh;
        $_SESSION['gc_gelen'] = ['k' => $k, 't' => time(), 'sor' => $st === ''];
        gc_git(gc_bizim('gir'));
    }
    if ($op === 'gir') { gc_gir($post); return; }
    if ($op === 'kaldir' && $post) { // Hesap ayarlarındaki “Bağı kaldır”
        $u = gc_kullanici(); $a = $u ? gc_hesap($u) : null;
        if ($a) { gc_q('UPDATE gecis_hesap SET karsi_sub = NULL, karsi_ad = NULL, bag_at = NULL, onay_at = NULL WHERE sub = ?', [$a['sub']]); gc_iste('coz', ['sub' => $a['sub']]); }
        gc_git(gc_ana_adres('ana'));
    }
    http_response_code(404);
    gc_hata('Sayfa bulunamadı.');
}

/** dupcii'den gelen kişi: bağlıysa oturum açılır, değilse bağlama ekranı */
function gc_gir(bool $post): void
{
    $x = $_SESSION['gc_gelen'] ?? null;
    if (!is_array($x) || $x['t'] < time() - GC_BAG_SN) { unset($_SESSION['gc_gelen']); gc_hata('Geçişin süresi doldu. dupcii’den yeniden deneyin.'); }
    $k = $x['k']; $ben = gc_kullanici();
    $hedef = gc_hedef((string)($k['to'] ?? ''));
    $bitir = function (array $u) use ($k, $hedef): void {
        unset($_SESSION['gc_gelen']);
        // Açılacak servis: dupcii birimine eşlenmiş VE kişinin NöbetMatik'te zaten erişebildiği servis. Erişim asla genişletilmez.
        $servis = null;
        foreach ((array)($k['peer_units'] ?? []) as $s) if (is_string($s) && in_array($s, gc_servisleri((string)$u['id']), true)) { $servis = $s; break; }
        $kh = $_SESSION['gc_bitti'] ?? null;
        gc_oturum_ac((string)$u['id'], $servis);
        if ($kh !== null) $_SESSION['gc_bitti'] = $kh; // oturum açılırken temizlenmiş olabilir
        gc_git(gc_ana_adres($hedef));
    };
    // Bağ ancak iki taraf da aynı bağı söylüyorsa geçerlidir
    $a = gc_bir('SELECT * FROM gecis_hesap WHERE karsi_sub = ?', [(string)$k['sub']]);
    if ($a && (!is_string($k['peer_sub'] ?? null) || !hash_equals($a['sub'], $k['peer_sub']))) $a = null;
    if ($a) {
        $u = gc_kullanici_bul((string)$a['uid']);
        if (!$u || (string)$u['created_at'] !== $a['damga']) { gc_q('DELETE FROM gecis_hesap WHERE sub = ?', [$a['sub']]); $a = null; }
        else {
            $ayni = $ben && (string)$ben['id'] === (string)$u['id'];
            if (!$ayni && ($ben || $x['sor']) && !$post) { gc_sayfa(gc_e($u['name']) . ' olarak devam edin', ($ben ? '<p>Bu tarayıcıda açık olan diğer NöbetMatik hesabından çıkılır.</p>' : '') . gc_form('gir', 'Devam et')); return; }
            $bitir($u);
        }
    }
    // Durum anahtarı olmadan gelen kod hesap BAĞLATAMAZ: akış bu tarayıcıda baştan başlar
    if ($x['sor']) { unset($_SESSION['gc_gelen']); gc_git(gc_bizim('basla')); }
    $kim = '<p>dupcii: <b>' . gc_e((string)$k['name']) . '</b><br>' . gc_e((string)$k['email']) . '<br>' . gc_e(gc_birim_ad(is_array($k['unit'] ?? null) ? $k['unit'] : null)) . '</p>';
    // Aynı e-posta: şifre girmeden, tek tıkla. Kutunun bu kişide olduğu kanıtlanmadan bağ kurulmaz
    $kisa = !$ben && gc_ortak() ? ort_kisa_yol($k) : null;
    if ($kisa && $post && !empty($_POST['hizli'])) {
        if (!ort_kod_adimi($k, $post)) return;
        $uid = $kisa['uid'] ?? ort_sorumlu_ekle((string)$kisa['servis'], (string)$k['name'], mb_strtolower((string)$k['email']), (string)($k['title'] ?? ''), false);
        $u = gc_kullanici_bul($uid);
        if (!$u) gc_hata('NöbetMatik hesabı açılamadı.');
        $a = gc_hesap($u, true);
        [$r, $e] = gc_iste('bagla', ['link_token' => (string)($k['link_token'] ?? ''), 'sub' => $a['sub'], 'name' => (string)$u['name']]);
        if (!$r) gc_hata('Bağlantı kurulamadı: ' . $e);
        gc_bagla($a, (string)$k['sub'], (string)$k['name']);
        $bitir($u);
    }
    if (!$ben) {
        $kayit = gc_kayit_adresi(gc_bizim('gir'));
        gc_sayfa('NöbetMatik’e hoş geldiniz', '<p>dupcii hesabınız henüz bir NöbetMatik hesabına bağlı değil.</p>' . $kim . ($kisa ? '<p>' . ($kisa['tur'] === 'bagla' ? 'Bu e-postayla bir NöbetMatik hesabınız var.' : 'Biriminizin sorumlusu olarak hesabınız aynı bilgilerle açılır.') . '</p>' . gc_form('gir', $kisa['tur'] === 'bagla' ? 'Hesabımı bağla ve devam et' : 'Hesabımı aç ve devam et', ['hizli' => '1']) : '') . '<p><a class="' . ($kisa ? 'ikincil' : 'birincil') . '" href="' . gc_e(gc_giris_adresi(gc_bizim('gir'))) . '">NöbetMatik hesabım var, giriş yapıp bağla</a></p>'
            . ($kayit ? '<p><a href="' . gc_e($kayit) . '">Hesabım yok, kayıt ol</a></p>' : ''));
        return;
    }
    if ($post) {
        $a = gc_hesap($ben, true);
        if ($a['karsi_sub'] && $a['karsi_sub'] !== $k['sub']) gc_hata('Bu NöbetMatik hesabı başka bir dupcii hesabına bağlı. Önce hesap ayarlarından o bağı kaldırın.');
        [$r, $e] = gc_iste('bagla', ['link_token' => (string)($k['link_token'] ?? ''), 'sub' => $a['sub'], 'name' => (string)$ben['name']]);
        if (!$r) gc_hata('Bağlantı kurulamadı: ' . $e);
        gc_bagla($a, (string)$k['sub'], (string)$k['name']);
        $bitir($ben);
    }
    gc_sayfa('Hesaplarınızı bağlayın', '<p>Bir kez onaylayın; bundan sonra iki uygulama arasında şifre girmeden geçersiniz.</p>' . $kim . '<p>NöbetMatik: <b>' . gc_e($ben['name']) . '</b><br>' . gc_e($ben['email']) . '</p>'
        . '<p><small>Geçişte ad, e-posta, unvan ve birim bilginiz iki uygulama arasında paylaşılır. Şifreniz ve yetkileriniz paylaşılmaz.</small></p>' . gc_form('gir', 'İkisi de benim, bağla'));
}

/** dupcii sunucusundan gelen istekler (tarayıcı değil; çerez ve CSRF yok, ortak anahtar var) */
function gc_sunucu(string $op): void
{
    header('Content-Type: application/json; charset=utf-8');
    $yanit = function (int $kod, array $b): void { http_response_code($kod); echo json_encode($b, JSON_UNESCAPED_UNICODE); exit; };
    $h = (string)($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if ($h === '' && function_exists('getallheaders')) foreach ((array)getallheaders() as $ad => $v) if (strcasecmp((string)$ad, 'Authorization') === 0) $h = (string)$v;
    $gelen = preg_match('/^\s*Bearer\s+(\S+)\s*$/i', $h, $m) ? $m[1] : '';
    $anahtar = (string)gc_ayar()['anahtar'];
    if ($anahtar === '' || !hash_equals(hash('sha256', $anahtar), hash('sha256', $gelen))) { usleep(400000); $yanit(401, ['ok' => false, 'error' => 'Anahtar geçersiz.']); }
    $ham = (string)file_get_contents('php://input', false, null, 0, 4 * 1024 * 1024 + 1);
    if (strlen($ham) > 4 * 1024 * 1024) $yanit(413, ['ok' => false, 'error' => 'İstek çok büyük.']);
    $in = json_decode($ham, true);
    if (!is_array($in)) $yanit(400, ['ok' => false, 'error' => 'JSON gövde bekleniyor.']);
    if ($op === 'ping') $yanit(200, ['ok' => true, 'v' => GC_V, 'site' => 'nobetmatik', 'acik' => gc_acik(), 'ozellik' => gc_ortak() ? ORT_OP : []]);
    if (!gc_acik()) $yanit(503, ['ok' => false, 'error' => 'NöbetMatik’te geçiş kapalı.']);
    if (gc_ortak() && in_array($op, ORT_OP, true)) { ort_sunucu($op, $in, $yanit); return; }
    $s = function (string $k) use ($in): string { return is_string($in[$k] ?? null) ? $in[$k] : ''; };
    if ($op === 'token') {
        $r = gc_kod_al('code', $s('code'));
        if (!$r) $yanit(400, ['ok' => false, 'error' => 'Kod geçersiz, kullanılmış ya da süresi dolmuş.']);
        $yanit(200, ['ok' => true, 'kimlik' => json_decode($r['veri'], true) + ['link_token' => gc_kod_ver('link', $r['sub'], [], GC_BAG_SN)]]);
    }
    if ($op === 'bagla') {
        if (!preg_match('/^[A-Za-z0-9_.:-]{8,100}$/', $s('sub'))) $yanit(400, ['ok' => false, 'error' => 'sub eksik ya da biçimi hatalı.']);
        $r = gc_kod_al('link', $s('link_token'));
        if (!$r) $yanit(400, ['ok' => false, 'error' => 'Bağ anahtarı geçersiz ya da süresi dolmuş.']);
        $a = gc_bir('SELECT * FROM gecis_hesap WHERE sub = ?', [$r['sub']]);
        if (!$a) $yanit(404, ['ok' => false, 'error' => 'NöbetMatik hesabı bulunamadı.']);
        gc_bagla($a, $s('sub'), $s('name'));
        $yanit(200, ['ok' => true]);
    }
    gc_q('UPDATE gecis_hesap SET karsi_sub = NULL, karsi_ad = NULL, bag_at = NULL, onay_at = NULL WHERE karsi_sub = ?', [$s('sub')]); // coz
    $yanit(200, ['ok' => true]);
}
