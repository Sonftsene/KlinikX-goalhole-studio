<?php
/**
 * NöbetMatik PRO tarafı: dupcii ortak işlemleri (sözleşme v1, ek: NOBETMATIK-ORTAK.md).
 *   - birim (servis) listesi, birim açma, sorumlu ekleme
 *   - dupcii'den gelen aylık nöbet listesi (salt okunur; ay NöbetMatik'te kilitlenir)
 *   - aynı e-postalı hesabı bağlamak için 6 haneli kod
 * Kuralları dupcii belirler; burada yeni birim için ayar YAPILMAZ. Bu dosyaya dokunmayın; NöbetMatik'e bağlanan yerler ortak-baglanti.php içindeki ort_* işlevleridir.
 * gecis.php bu dosyayı kendiliğinden yükler; ayrı adres ya da anahtar yoktur. PHP 7.4+
 */
declare(strict_types=1);

const ORT_OP = ['birimler', 'birim_ac', 'sorumlu', 'liste', 'liste_sil'];
const ORT_KOD_SN = 600;

function ort_q(string $sql, array $p = []): PDOStatement
{
    static $hazir = false;
    if (!$hazir) {
        $hazir = true;
        $my = gc_db()->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
        gc_db()->exec('CREATE TABLE IF NOT EXISTS ortak_liste (servis VARCHAR(100) NOT NULL, liste VARCHAR(60) NOT NULL, ym VARCHAR(7) NOT NULL, ad VARCHAR(160) NOT NULL, surum BIGINT NOT NULL, veri ' . ($my ? 'MEDIUMTEXT' : 'TEXT')
            . ' NOT NULL, geldi_at VARCHAR(19) NOT NULL, PRIMARY KEY (servis, liste, ym))');
        gc_db()->exec('CREATE TABLE IF NOT EXISTS ortak_istek (istek VARCHAR(100) NOT NULL PRIMARY KEY, servis VARCHAR(100) NULL, at INT NOT NULL)');
    }
    return gc_q($sql, $p);
}

/* ---------------- NöbetMatik ekranlarının kullanacağı işlevler ---------------- */

/** Bu servisin bu ayı dupcii'den mi geliyor? Doğruysa çizelgede düzenleme, otomatik dağıtım, silme ve "dupcii'ye aktar" kapalı olmalı */
function ort_ay_dupciiden(string $servis, string $ym): bool
{
    return (bool)ort_q('SELECT COUNT(*) FROM ortak_liste WHERE servis = ? AND ym = ?', [$servis, $ym])->fetchColumn();
}
/** Servisin dupcii'den gelen ayları: ['2026-12', …] */
function ort_aylar(string $servis): array { return ort_q('SELECT DISTINCT ym FROM ortak_liste WHERE servis = ? ORDER BY ym', [$servis])->fetchAll(PDO::FETCH_COLUMN); }
/** Gelen liste(ler): [['liste','ad','ym','geldi_at','kisiler' => [['ad','unvan','hesap','gunler' => [['g','kod','ad','tur','saat','bas','bit']]]]]] */
function ort_liste_al(string $servis, string $ym): array
{
    $o = [];
    foreach (ort_q('SELECT * FROM ortak_liste WHERE servis = ? AND ym = ? ORDER BY ad', [$servis, $ym])->fetchAll(PDO::FETCH_ASSOC) as $r)
        $o[] = ['liste' => $r['liste'], 'ad' => $r['ad'], 'ym' => $r['ym'], 'geldi_at' => $r['geldi_at'], 'kisiler' => json_decode($r['veri'], true) ?: []];
    return $o;
}
/** Hazır salt okunur tablo (NöbetMatik'in kendi görünümüne aktarana kadar olduğu gibi kullanılabilir) */
function ort_liste_html(string $servis, string $ym): string
{
    $h = '';
    foreach (ort_liste_al($servis, $ym) as $L) {
        $n = (int)date('t', (int)strtotime($ym . '-01'));
        $h .= '<div class="ort-liste"><p><b>' . gc_e($L['ad']) . '</b> · ' . gc_e($ym) . ' · dupcii’den geliyor, burada değiştirilemez. Son güncelleme: ' . gc_e($L['geldi_at']) . '</p><div style="overflow-x:auto"><table border="1" style="border-collapse:collapse;font-size:12px"><tr><th>Ad Soyad</th><th>Unvan</th>';
        for ($g = 1; $g <= $n; $g++) $h .= '<th>' . $g . '</th>';
        $h .= '<th>Saat</th></tr>';
        foreach ($L['kisiler'] as $k) {
            $s = []; $t = 0.0;
            foreach ($k['gunler'] as $x) { $s[(int)$x['g']] = $x['kod']; $t += (float)($x['saat'] ?? 0); }
            $h .= '<tr><td style="white-space:nowrap">' . gc_e($k['ad']) . '</td><td>' . gc_e($k['unvan']) . '</td>';
            for ($g = 1; $g <= $n; $g++) $h .= '<td style="text-align:center">' . gc_e((string)($s[$g] ?? '')) . '</td>';
            $h .= '<td>' . rtrim(rtrim(number_format($t, 1, ',', ''), '0'), ',') . '</td></tr>';
        }
        $h .= '</table></div></div>';
    }
    return $h;
}

/* ---------------- dupcii sunucusundan gelen işlemler (anahtar gecis.php'de denetlendi) ---------------- */

function ort_metin($v, int $n): string { return is_string($v) ? mb_substr(trim((string)preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $v)), 0, $n) : ''; }

function ort_sunucu(string $op, array $in, callable $yanit): void
{
    $servisler = [];
    foreach (ort_servisler() as $s) $servisler[(string)$s['id']] = $s;
    $hata = function (int $kod, string $m, string $tur = '') use ($yanit): void { $yanit($kod, ['ok' => false, 'error' => $m] + ($tur !== '' ? ['kod' => $tur] : [])); };
    $kisi = function ($k) use ($hata): ?array {
        if (!is_array($k)) return null;
        $o = ['name' => ort_metin($k['name'] ?? '', 120), 'email' => mb_strtolower(ort_metin($k['email'] ?? '', 190)), 'title' => ort_metin($k['title'] ?? '', 80)];
        if ($o['name'] === '' || !filter_var($o['email'], FILTER_VALIDATE_EMAIL)) $hata(400, 'Sorumlunun adı ya da e-postası geçersiz.');
        return $o;
    };
    if ($op === 'birimler') {
        $o = [];
        foreach ($servisler as $s) $o[] = ['id' => (string)$s['id'], 'name' => (string)$s['name'], 'hospital' => (string)$s['hospital'],
            'sorumlular' => array_map(function ($k) { return ['name' => (string)$k['name'], 'email' => mb_strtolower((string)$k['email'])]; }, array_values($s['sorumlular'] ?? []))];
        $yanit(200, ['ok' => true, 'birimler' => $o]);
    }
    if ($op === 'birim_ac') { // aynı istek numarası ikinci kez gelirse ikinci servis AÇILMAZ
        $ist = ort_metin($in['istek'] ?? '', 100); $ad = ort_metin($in['name'] ?? '', 120); $hst = ort_metin($in['hospital'] ?? '', 160); $sor = $kisi($in['sorumlu'] ?? null);
        if (!preg_match('/^[A-Za-z0-9_.:-]{4,100}$/', $ist) || mb_strlen($ad) < 2 || mb_strlen($hst) < 2) $hata(400, 'Hastane, birim adı ya da istek numarası eksik.');
        $v = ort_q('SELECT * FROM ortak_istek WHERE istek = ?', [$ist])->fetch(PDO::FETCH_ASSOC);
        if ($v && $v['servis'] !== null && isset($servisler[$v['servis']])) $yanit(200, ['ok' => true, 'id' => (string)$v['servis'], 'yeni' => false]);
        if ($v && $v['servis'] === null && (int)$v['at'] > time() - 120) $hata(409, 'Bu birim şu an açılıyor. Biraz sonra yeniden deneyin.', 'suruyor');
        if ($v) ort_q('DELETE FROM ortak_istek WHERE istek = ?', [$ist]);
        try { ort_q('INSERT INTO ortak_istek (istek, servis, at) VALUES (?, NULL, ?)', [$ist, time()]); } catch (PDOException $e) { $hata(409, 'Bu birim şu an açılıyor. Biraz sonra yeniden deneyin.', 'suruyor'); }
        $id = '';
        try { $id = ort_servis_ac($ad, $hst); }
        catch (Throwable $e) { error_log('[ortak] servis açma: ' . $e->getMessage()); }
        if ($id === '') { ort_q('DELETE FROM ortak_istek WHERE istek = ?', [$ist]); $hata(500, 'NöbetMatik servisi açamadı.'); }
        ort_q('UPDATE ortak_istek SET servis = ? WHERE istek = ?', [$id, $ist]);
        $not = '';
        if ($sor) { try { ort_sorumlu_ekle($id, $sor['name'], $sor['email'], $sor['title'], true); } catch (Throwable $e) { error_log('[ortak] sorumlu: ' . $e->getMessage()); $not = 'Servis açıldı ama sorumlu eklenemedi.'; } }
        $yanit(200, ['ok' => true, 'id' => $id, 'yeni' => true, 'not' => $not]);
    }
    $sid = is_string($in['birim'] ?? null) ? $in['birim'] : '';
    if (!isset($servisler[$sid])) $hata(404, 'NöbetMatik’te bu servis yok ya da kapalı.', 'birim_yok');
    if ($op === 'sorumlu') {
        $k = $kisi($in['sorumlu'] ?? null);
        if (!$k) $hata(400, 'Sorumlu bilgisi eksik.');
        try { ort_sorumlu_ekle($sid, $k['name'], $k['email'], $k['title'], true); } catch (Throwable $e) { error_log('[ortak] sorumlu: ' . $e->getMessage()); $hata(500, 'NöbetMatik sorumluyu ekleyemedi.'); }
        $yanit(200, ['ok' => true]);
    }
    $lid = ort_metin($in['liste'] ?? '', 60); $ym = ort_metin($in['ym'] ?? '', 7);
    if (!preg_match('/^[A-Za-z0-9_.:-]{1,60}$/', $lid) || !preg_match('/^20\d\d-(0[1-9]|1[0-2])$/', $ym)) $hata(400, 'Liste numarası ya da ay hatalı.');
    if ($op === 'liste_sil') {
        ort_q('DELETE FROM ortak_liste WHERE servis = ? AND liste = ? AND ym = ?', [$sid, $lid, $ym]);
        try { ort_liste_geldi($sid, $ym); } catch (Throwable $e) { error_log('[ortak] liste_sil: ' . $e->getMessage()); }
        $yanit(200, ['ok' => true]);
    }
    // liste: ayın tamamı her seferinde gelir ve öncekinin yerine geçer
    $surum = (int)($in['surum'] ?? 0); $gun = (int)date('t', (int)strtotime($ym . '-01')); $k2 = []; $n = 0;
    foreach ((array)($in['kisiler'] ?? []) as $k) {
        if (!is_array($k) || ($ad = ort_metin($k['ad'] ?? '', 120)) === '') $hata(400, 'Kişi adı eksik.');
        $g2 = [];
        foreach ((array)($k['gunler'] ?? []) as $g) {
            $d = is_array($g) ? (int)($g['g'] ?? 0) : 0; $kod = is_array($g) ? ort_metin($g['kod'] ?? '', 20) : '';
            if ($d < 1 || $d > $gun || $kod === '') $hata(400, 'Gün ya da nöbet kodu hatalı (' . $ad . ').');
            $g2[] = ['g' => $d, 'kod' => $kod, 'ad' => ort_metin($g['ad'] ?? '', 60), 'tur' => in_array($g['tur'] ?? '', ['shift', 'leave', 'off', 'role'], true) ? $g['tur'] : 'shift',
                'saat' => isset($g['saat']) && is_numeric($g['saat']) ? (float)$g['saat'] : null, 'bas' => ort_metin($g['bas'] ?? '', 5), 'bit' => ort_metin($g['bit'] ?? '', 5)];
            $n++;
        }
        $k2[] = ['ad' => $ad, 'unvan' => ort_metin($k['unvan'] ?? '', 80), 'hesap' => ort_metin($k['hesap'] ?? '', 100), 'gunler' => $g2];
    }
    if (!$k2 || !$n || $surum < 1) $hata(400, 'Liste boş geldi; kaydedilmedi.');
    $eski = ort_q('SELECT surum FROM ortak_liste WHERE servis = ? AND liste = ? AND ym = ?', [$sid, $lid, $ym])->fetchColumn();
    if ($eski !== false && (int)$eski >= $surum) $yanit(200, ['ok' => true, 'message' => 'Daha yeni liste zaten kayıtlı.', 'degisti' => false]); // geç gelen eski gönderim
    if ($eski === false && empty($in['uzerine']) && !ort_ay_dupciiden($sid, $ym) && ort_ay_dolu($sid, $ym)) $hata(409, 'NöbetMatik’te bu ay için hazırlanmış bir çizelge var.', 'dolu');
    $veri = json_encode($k2, JSON_UNESCAPED_UNICODE);
    $lad = ort_metin($in['ad'] ?? '', 160) ?: 'Nöbet listesi';
    if ($eski === false) {
        try { ort_q('INSERT INTO ortak_liste (servis, liste, ym, ad, surum, veri, geldi_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [$sid, $lid, $ym, $lad, $surum, $veri, date('Y-m-d H:i:s')]); }
        catch (PDOException $e) { $hata(409, 'Aynı anda iki gönderim geldi; yeniden denenecek.', 'suruyor'); }
    } else ort_q('UPDATE ortak_liste SET ad = ?, surum = ?, veri = ?, geldi_at = ? WHERE servis = ? AND liste = ? AND ym = ? AND surum < ?', [$lad, $surum, $veri, date('Y-m-d H:i:s'), $sid, $lid, $ym, $surum]);
    try { ort_liste_geldi($sid, $ym); } catch (Throwable $e) { error_log('[ortak] liste_geldi: ' . $e->getMessage()); }
    $yanit(200, ['ok' => true, 'message' => count($k2) . ' kişi, ' . $n . ' kayıt alındı.', 'degisti' => true]);
}

/* ---------------- Aynı e-posta: tek tıkla bağla / sorumlu hesabı aç (gecis.php › gc_gir) ---------------- */

/** dupcii'den gelen kişi için kısa yol: ['tur' => 'bagla'|'ac', 'uid', 'servis'] | null */
function ort_kisa_yol(array $k): ?array
{
    $e = mb_strtolower((string)($k['email'] ?? ''));
    if (!filter_var($e, FILTER_VALIDATE_EMAIL)) return null;
    $uid = ort_eposta_bul($e);
    if ($uid !== null) {
        $u = gc_kullanici_bul($uid);
        if (!$u) return null;
        $a = gc_hesap($u);
        return $a && $a['karsi_sub'] && $a['karsi_sub'] !== $k['sub'] ? null : ['tur' => 'bagla', 'uid' => $uid, 'servis' => null];
    }
    // Hesabı yok: yalnız dupcii sistem yöneticisinin onayladığı eşlemede, o birimin sorumlusu
    $var = array_map(function ($s) { return (string)$s['id']; }, ort_servisler());
    foreach ((array)($k['lead_units'] ?? []) as $s) if (is_string($s) && in_array($s, $var, true)) return ['tur' => 'ac', 'uid' => null, 'servis' => $s];
    return null;
}
/** E-posta kutusunun gerçekten bu kişide olduğu kanıtlanana kadar bağ kurulmaz. Dönen: true (tamam) | ekran çizildi ve false */
function ort_kod_adimi(array $k, bool $post): bool
{
    if (($k['email_kanit'] ?? false) === true) return true; // dupcii kanıtladı (ör. Google ile giriş)
    $e = mb_strtolower((string)$k['email']);
    $x = $_SESSION['ort_kod'] ?? null; $hata = '';
    if (is_array($x) && ($x['e'] !== $e || $x['t'] < time() - ORT_KOD_SN)) $x = null;
    if ($post && isset($_POST['kod']) && $x) {
        if (hash_equals($x['h'], hash('sha256', $e . '|' . preg_replace('/\D/', '', (string)$_POST['kod'])))) { unset($_SESSION['ort_kod']); return true; }
        if (++$_SESSION['ort_kod']['n'] >= 5) { unset($_SESSION['ort_kod']); $x = null; }
        $hata = '<p><b>Kod hatalı.</b></p>';
    } elseif (!$x) {
        // kişi (e-posta) başına saatte en çok 5 kod
        $kr = 'k:' . hash('sha256', $e);
        if ((int)ort_q('SELECT COUNT(*) FROM ortak_istek WHERE istek LIKE ? AND at > ?', [$kr . ':%', time() - 3600])->fetchColumn() >= 5) gc_hata('Bu e-postaya çok fazla kod gönderildi. Bir saat sonra yeniden deneyin.');
        $kod = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        if (!ort_eposta_gonder($e, 'NöbetMatik doğrulama kodu', 'Kodunuz: ' . $kod . "\nHesabınızı dupcii hesabınıza bağlamak için kullanılır, 10 dakika geçerlidir. Siz istemediyseniz dikkate almayın.")) gc_hata('Doğrulama e-postası gönderilemedi. NöbetMatik’e şifrenizle girip yeniden deneyin.');
        ort_q('DELETE FROM ortak_istek WHERE istek LIKE ? AND at < ?', ['k:%', time() - 3600]);
        ort_q('INSERT INTO ortak_istek (istek, servis, at) VALUES (?, NULL, ?)', [$kr . ':' . bin2hex(random_bytes(6)), time()]);
        $_SESSION['ort_kod'] = ['e' => $e, 'h' => hash('sha256', $e . '|' . $kod), 't' => time(), 'n' => 0];
        $x = $_SESSION['ort_kod'];
    }
    gc_sayfa('E-postanızı doğrulayın', $hata . '<p><b>' . gc_e($e) . '</b> adresine gönderilen 6 haneli kodu yazın.</p>'
        . str_replace('<button', '<input name="kod" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required style="display:block;box-sizing:border-box;width:100%;padding:12px;font:inherit"><button', gc_form('gir', 'Doğrula ve devam et', ['hizli' => '1'])));
    return false;
}
