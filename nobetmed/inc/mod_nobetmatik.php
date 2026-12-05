<?php
/**
 * NöbetMatik PRO → dupcii liste gönderimi (4.66.9).
 *
 * NöbetMatik (uzmanhemsire.com.tr) “⇪ dupcii'ye aktar” düğmesiyle KY.LS.20 Excel'ini, kendi sunucusundan bu birimin adresine gönderir:
 *   POST {adres}  Authorization: Bearer {anahtar}  multipart/form-data
 *     file    : .xlsx (KY.LS.20 düzeni)        period : "YYYY-AA"
 *     service : NöbetMatik'teki servis adı      people : JSON [{"name","title","email?"}] (T.C. yok)
 *     source  : "nobetmatik"
 *   Yanıt: 2xx {"message"} · 401 anahtar geçersiz · diğer 4xx/5xx {"error"}
 *
 * Her nöbet listesinin kendi bağlantısı (adres + anahtar) vardır; sorumlu listenin menüsünden oluşturur. Anahtar yalnız oluşturulduğunda
 * bir kez gösterilir, sunucuda özeti (SHA-256) saklanır. Gelen dosya elle “yeni sürüm” yüklemeyle aynı yoldan işlenir: listenin o ayının
 * yeni sürümü olur, nöbetler sunucuda okunur (inc/shiftparse.php), duyuru ve e-posta aynı kurallarla çıkar. Anahtar, bağlantıyı
 * kuran sorumlunun adına çalışır; sorumlu silinirse bağlantı durur.
 */
declare(strict_types=1);

const NMX_MAX_BYTES = 15 * 1024 * 1024;

function nmx_links(): array
{
    $j = json_decode((string)setting('nmx_links', ''), true);
    return is_array($j) ? $j : [];
}
function nmx_links_put(array $l): void { set_setting('nmx_links', json_encode((object)$l, JSON_UNESCAPED_UNICODE)); }
function nmx_url(): string { return base_url() . 'api.php?action=nmx.push' . nm_link_param(); }

function nmx_link_out(array $x): array
{
    return ['last4' => (string)($x['l4'] ?? ''), 'created_at' => $x['at'] ?? null, 'created_by' => $x['by_name'] ?? null,
        'last_at' => $x['last_at'] ?? null, 'last_ok' => isset($x['last_ok']) ? (bool)$x['last_ok'] : null, 'last_msg' => $x['last_msg'] ?? null,
        'service' => $x['service'] ?? null, 'count' => (int)($x['count'] ?? 0)];
}

/** Bağlantı kurulabilecek liste: nöbet listesi, Google'a bağlı değil */
function nmx_roster(int $rid): array
{
    $r = one('SELECT * FROM rosters WHERE id = ?', [$rid]) ?? fail('Liste bulunamadı.', 404);
    if (($r['kind'] ?? 'nobet') === 'tablo') fail('Bu bir tablo; NöbetMatik bağlantısı yalnız nöbet listelerine kurulur.');
    roster_not_linked($rid);
    return $r;
}

function a_nmx_get(): void
{
    need_publisher();
    $rid = (int)i('id');
    nmx_roster($rid);
    $x = nmx_links()[(string)$rid] ?? null;
    out(['url' => nmx_url(), 'link' => $x ? nmx_link_out($x) : null]);
}

/** Bağlantı oluştur ya da anahtarı yenile: yeni anahtar yalnız bu yanıtta görünür */
function a_nmx_create(): void
{
    $me = need_publisher();
    $rid = (int)i('id');
    $r = nmx_roster($rid);
    $tok = 'nmx_' . bin2hex(random_bytes(20));
    $l = nmx_links();
    $old = $l[(string)$rid] ?? [];
    $l[(string)$rid] = ['h' => hash('sha256', $tok), 'l4' => substr($tok, -4), 'by' => (int)$me['id'], 'by_name' => $me['name'], 'at' => now()]
        + array_intersect_key($old, array_flip(['last_at', 'last_ok', 'last_msg', 'service', 'count']));
    nmx_links_put($l);
    audit($me, 'settings.save', 'NöbetMatik bağlantısı', $r['name'] . ($old ? ' · anahtar yenilendi' : ' · oluşturuldu'));
    out(['url' => nmx_url(), 'token' => $tok, 'link' => nmx_link_out($l[(string)$rid])]);
}

function a_nmx_delete(): void
{
    $me = need_publisher();
    $rid = (int)i('id');
    $l = nmx_links();
    if (isset($l[(string)$rid])) {
        unset($l[(string)$rid]);
        nmx_links_put($l);
        $n = (string)(val('SELECT name FROM rosters WHERE id = ?', [$rid]) ?? ('#' . $rid));
        audit($me, 'settings.save', 'NöbetMatik bağlantısı', $n . ' · kaldırıldı');
    }
    out(['link' => null]);
}

/** Authorization: Bearer … (Apache / LiteSpeed başlığı farklı yerlere koyabilir; .htaccess de aktarır) */
function nmx_bearer(): string
{
    $h = (string)($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if ($h === '' && function_exists('getallheaders')) {
        foreach ((array)getallheaders() as $k => $v) if (strcasecmp((string)$k, 'Authorization') === 0) { $h = (string)$v; break; }
    }
    return preg_match('/^\s*Bearer\s+(\S+)\s*$/i', $h, $m) ? $m[1] : '';
}

/** Oturumsuz uç: NöbetMatik sunucusundan gelen liste */
function a_nmx_push(): void
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    $res = function (int $code, array $body): void { http_response_code($code); echo json_encode($body, JSON_UNESCAPED_UNICODE); exit; };
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') $res(405, ['ok' => false, 'error' => 'POST gerekli']);
    if (nm_multi() && nm_tenant_frozen() && !nm_sa_in()) $res(423, ['ok' => false, 'error' => 'Bu birim şu an kapalı (dondurulmuş).']);
    $tok = nmx_bearer();
    $rid = 0; $link = null;
    if ($tok !== '') {
        $h = hash('sha256', $tok);
        foreach (nmx_links() as $k => $x) if (is_array($x) && hash_equals((string)($x['h'] ?? ''), $h)) { $rid = (int)$k; $link = $x; break; }
    }
    if (!$link) { usleep(400000); $res(401, ['ok' => false, 'error' => 'dupcii anahtarı geçersiz. dupcii’de listenin menüsünden “NöbetMatik bağlantısı”nı açıp adresi ve anahtarı yeniden kopyalayın.']); }

    $done = function (bool $ok, string $msg, array $extra = []) use ($rid): void {
        $l = nmx_links();
        if (isset($l[(string)$rid])) { $l[(string)$rid] = array_merge($l[(string)$rid], ['last_at' => now(), 'last_ok' => $ok, 'last_msg' => mb_substr($msg, 0, 300)], $extra); nmx_links_put($l); }
    };
    $err = function (int $code, string $msg) use ($res, $done): void { $done(false, $msg); $res($code, ['ok' => false, 'error' => $msg]); };
    try {
        $r = one('SELECT * FROM rosters WHERE id = ?', [$rid]);
        if (!$r) $err(404, 'dupcii’deki liste silinmiş. Yeni listede “NöbetMatik bağlantısı”nı kurup anahtarı güncelleyin.');
        if ((int)$r['src_on'] === 1) $err(409, 'Bu dupcii listesi Google E-Tablolar’a bağlı; NöbetMatik gönderimi kabul edilmez.');
        $me = one('SELECT * FROM users WHERE id = ?', [(int)($link['by'] ?? 0)]);
        if (!$me || ($me['status'] ?? 'active') !== 'active') $err(409, 'Bağlantıyı kuran dupcii hesabı artık etkin değil. Listenin sorumlusu bağlantıyı yeniden oluşturmalı.');
        $period = trim((string)($_POST['period'] ?? ''));
        if (function_exists('rm_ensure')) rm_ensure();
        if (!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $period)) $err(400, 'Dönem (period) YYYY-AA biçiminde olmalı, ör. 2026-12.');
        $service = mb_substr(trim((string)($_POST['service'] ?? '')), 0, 80);
        $f = $_FILES['file'] ?? null;
        if (!is_array($f) || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_uploaded_file((string)$f['tmp_name'])) {
            $e = is_array($f) ? (int)($f['error'] ?? 0) : UPLOAD_ERR_NO_FILE;
            $err(in_array($e, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) ? 413 : 400, $e === UPLOAD_ERR_NO_FILE ? 'Excel dosyası (file) gelmedi.' : 'Excel dosyası alınamadı (hata ' . $e . ').');
        }
        if ((int)$f['size'] > NMX_MAX_BYTES) $err(413, 'Dosya çok büyük (en çok 15 MB).');
        $fh = @fopen((string)$f['tmp_name'], 'rb'); $sig = $fh ? (string)fread($fh, 4) : ''; if ($fh) fclose($fh);
        if ($sig !== "PK\x03\x04") $err(400, 'Gelen dosya Excel (.xlsx) değil.');
        if (!gs_load_parser()) $err(500, 'dupcii sunucusunda Excel okuyucu eksik.');
        $tmp = gs_tmp();
        if (!@move_uploaded_file((string)$f['tmp_name'], $tmp)) $err(500, 'Dosya geçici klasöre alınamadı.');
        // Sunucuda oku (elle yüklemede tarayıcının yaptığını); ay gönderilen dönemle tutmalı
        [$y, $m] = array_map('intval', explode('-', $period));
        $orig = mb_substr(preg_replace('/[^\p{L}\p{N} ._()-]+/u', '', (string)($f['name'] ?? '')) ?: ('NöbetMatik ' . $period . '.xlsx'), 0, 120);
        try {
            $model = xlsx_read($tmp);
            $opts = ['uploadedAt' => now(), 'fileName' => $orig];
            if ($d = gs_dict()) $opts['dict'] = $d;
            // Önce dosyanın kendi ayı (başlıktaki “… AYI ÇALIŞMA LİSTESİ 01.MM.YYYY”); bulunamazsa gönderilen dönemle
            $p0 = sp_extract($model, $opts);
            $weak = ['', 'opts', 'uploadedAt', 'weekdays', 'file-name', 'sheet-name'];
            $fym = '';
            if (!empty($p0['ok']) && !in_array((string)($p0['monthSource'] ?? ''), $weak, true)) {
                $fy = in_array((string)($p0['yearSource'] ?? ''), $weak, true) ? $y : (int)$p0['year'];
                $fym = sprintf('%04d-%02d', $fy, (int)$p0['month']);
            }
            $px = sp_extract($model, $opts + ['year' => $y, 'month' => $m]);
        } catch (Throwable $e) { @unlink($tmp); $err(422, 'Excel dosyası okunamadı: ' . mb_substr($e->getMessage(), 0, 120)); }
        if (empty($px['ok']) || empty($px['entries'])) { @unlink($tmp); $err(422, 'Dosyada nöbet listesi bulunamadı' . (!empty($px['warnings'][0]) ? ': ' . $px['warnings'][0] : '.')); }
        if ($fym !== '' && $fym !== $period) { @unlink($tmp); $err(422, 'Dosyadaki ay (' . rm_label($fym) . ') gönderilen dönemle (' . rm_label($period) . ') tutmuyor.'); }

        // Kalıcı ek (elle yüklenen dosya gibi)
        $stored = date('Ym') . '_' . bin2hex(random_bytes(10)) . '.bin';
        $dir = nm_upload_dir();
        if (!is_dir($dir)) @mkdir($dir, 0755, true);
        if (!@rename($tmp, $dir . '/' . $stored)) { $ok = @copy($tmp, $dir . '/' . $stored); @unlink($tmp); if (!$ok) $err(507, 'Dosya kaydedilemedi (disk dolu olabilir).'); }
        q('INSERT INTO attachments (post_id, roster_id, user_id, orig_name, stored_name, mime, size, created_at) VALUES (NULL, NULL, ?, ?, ?, ?, ?, ?)',
            [(int)$me['id'], $orig, $stored, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', (int)filesize($dir . '/' . $stored), now()]);
        $attId = insert_id();
        // Güncel ay: listenin ayı yoksa, gönderilen ay bu takvim ayıysa ya da listenin ayı geçmişte kaldıysa ve daha yeni bir ay geldiyse
        $per = (string)($r['period'] ?? ''); $cur = date('Y-m');
        $primary = $per === '' || $period === $cur || ($per < $cur && $period > $per);
        $up = roster_upload_apply($rid, $attId, $me, $period, $primary);
        $people = count(array_unique(array_map(fn($e) => (string)$e['name'], $px['entries'])));
        if (!empty($up['dup'])) {
            $msg = rm_label($period) . ' listesi dupcii’de zaten güncel; değişiklik yok.';
            $done(true, $msg, ['service' => $service]);
            $res(200, ['ok' => true, 'message' => $msg, 'changed' => false]);
        }
        $n = roster_shifts_apply($rid, $attId, $period, $px['entries'], $primary, $me);
        // Kişi eşleşmesi: NöbetMatik e-posta gönderdiyse, aynı e-postalı hesap listedeki adına bağlanır (bağsız ad ve hesapsa)
        $bound = nmx_bind_emails($_POST['people'] ?? '', (int)$me['id']);
        $msg = rm_label($period) . ' listesi dupcii’ye aktarıldı: ' . $people . ' kişi, ' . $n . ' nöbet kaydı (“' . $r['name'] . '”' . ($primary ? '' : ', sıradaki ay') . ').' . ($bound ? ' ' . $bound . ' kişi e-postasıyla hesabına bağlandı.' : '');
        foreach (array_slice((array)($px['warnings'] ?? []), 0, 2) as $w) if (!preg_match('/sayfa adından/u', (string)$w)) $msg .= ' Not: ' . $w;
        $done(true, $msg, ['service' => $service, 'count' => (int)(nmx_links()[(string)$rid]['count'] ?? 0) + 1]);
        audit($me, 'roster.upload', $r['name'], 'NöbetMatik' . ($service !== '' ? ' (' . $service . ')' : '') . ' · ' . rm_label($period) . ' · ' . $n . ' kayıt');
        $res(200, ['ok' => true, 'message' => $msg, 'changed' => true, 'saved' => $n, 'people' => $people, 'period' => $period]);
    } catch (Throwable $e) {
        error_log('[dupcii] NöbetMatik gönderimi: ' . $e->getMessage());
        $err(500, 'dupcii sunucusunda beklenmeyen hata; liste alınamadı.');
    }
}

/** people: JSON [{name, title, email}] — e-postası bir hesapla birebir tutan, bağı olmayan ad o hesaba bağlanır. Dönen: bağlanan sayısı */
function nmx_bind_emails($raw, int $byId): int
{
    if (!function_exists('nl_link') || !is_string($raw) || $raw === '' || strlen($raw) > 200000) return 0;
    $arr = json_decode($raw, true);
    if (!is_array($arr)) return 0;
    $n = 0;
    try {
        nl_ensure();
        foreach (array_slice($arr, 0, 500) as $p) {
            if (!is_array($p)) continue;
            $name = trim(mb_substr((string)($p['name'] ?? ''), 0, 160));
            $email = mb_strtolower(trim((string)($p['email'] ?? '')));
            if ($name === '' || $email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) continue;
            $k = nl_key($name);
            if ($k === '' || count(explode(' ', $k)) < 2 || one('SELECT id FROM name_links WHERE nkey = ?', [$k])) continue;
            $us = all("SELECT id FROM users WHERE LOWER(email) = ? AND status = 'active'", [$email]);
            if (count($us) !== 1) continue;
            $uid = (int)$us[0]['id'];
            if (one('SELECT id FROM name_links WHERE user_id = ?', [$uid])) continue; // hesabın zaten bir liste adı var
            nl_link($uid, $name, 'auto', false, $byId);
            $n++;
        }
    } catch (Throwable $e) { error_log('[dupcii] NöbetMatik e-posta bağı: ' . $e->getMessage()); }
    return $n;
}

$GLOBALS['NM_GET']['nmx.push'] = 'a_nmx_push';

return [
    'rosters.nmx.get' => 'a_nmx_get',
    'rosters.nmx.create' => 'a_nmx_create',
    'rosters.nmx.delete' => 'a_nmx_delete',
];
