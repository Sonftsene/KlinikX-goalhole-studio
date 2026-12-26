<?php
/**
 * NöbetMatik PRO → dupcii liste gönderimi (4.66.9; canlı güncelleme 5.15.0).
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
/** Büyük kayıtlar sıkıştırılır: settings.v MySQL'de 64 KB (5.15.0) */
function nmx_pack($x): string
{
    $j = json_encode($x, JSON_UNESCAPED_UNICODE);
    return strlen($j) > 40000 ? 'gz:' . base64_encode(gzdeflate($j, 9)) : $j;
}
function nmx_unpack(string $v)
{
    return json_decode(strncmp($v, 'gz:', 3) === 0 ? (string)@gzinflate((string)base64_decode(substr($v, 3))) : $v, true);
}
function nmx_links_put(array $l): void { set_setting('nmx_links', json_encode((object)$l, JSON_UNESCAPED_UNICODE)); }
function nmx_url(): string { return base_url() . 'api.php?action=nmx.push' . nm_link_param(); }

function nmx_link_out(array $x): array
{
    return ['last4' => (string)($x['l4'] ?? ''), 'created_at' => $x['at'] ?? null, 'created_by' => $x['by_name'] ?? null,
        'last_at' => $x['last_at'] ?? null, 'last_ok' => isset($x['last_ok']) ? (bool)$x['last_ok'] : null, 'last_msg' => $x['last_msg'] ?? null,
        'service' => $x['service'] ?? null, 'count' => (int)($x['count'] ?? 0),
        'back' => !empty($x['bk_url']) ? ['url' => $x['bk_url'], 'pend' => !empty($x['bk_pend']), 'last4' => (string)($x['bk_l4'] ?? ''), 'last_at' => $x['bk_last_at'] ?? null,
            'last_ok' => isset($x['bk_last_ok']) ? (bool)$x['bk_last_ok'] : null, 'last_msg' => $x['bk_last_msg'] ?? null] : null, 'back_default' => NMX_BACK_DEFAULT];
}

/** Bağlantı kurulabilecek liste: nöbet listesi (Google E-Tablolar'a bağlı olabilir, 5.12.3: gönderilen ay NöbetMatik'ten yönetilir) */
function nmx_roster(int $rid): array
{
    $r = one('SELECT * FROM rosters WHERE id = ?', [$rid]) ?? fail('Liste bulunamadı.', 404);
    if (($r['kind'] ?? 'nobet') === 'tablo') fail('Bu bir tablo; NöbetMatik bağlantısı yalnız nöbet listelerine kurulur.');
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

/** E-Tablolar'a bağlı listede NöbetMatik'ten gelen ayı yeniden tablodan al: o ayın NöbetMatik dosyaları kalkar, son tablo verisi yeniden işlenir */
function a_nmx_release(): void
{
    $me = need_publisher();
    $rid = (int)i('id');
    $ym = s('ym', 7);
    $r = nmx_roster($rid);
    $m = nmx_months($rid);
    if ((int)$r['src_on'] !== 1 || !isset($m[$ym])) fail('Bu ay NöbetMatik’ten gelmiyor.', 404);
    $files = all('SELECT id, attachment_id FROM roster_files WHERE roster_id = ? AND ym = ?', [$rid, $ym]);
    unset($m[$ym]);
    nmx_months_set($rid, $m);
    foreach ($files as $f) { q('DELETE FROM roster_files WHERE id = ?', [(int)$f['id']]); delete_attachment_if_unused((int)$f['attachment_id']); }
    audit($me, 'settings.save', 'NöbetMatik ayı', $r['name'] . ' · ' . rm_label($ym) . ' yeniden E-Tablolar’dan');
    $res = null;
    if ($src = gs_source((int)$r['src_source'])) {
        gs_src_set((int)$src['id'], ['hash' => null]); // tablo değişmemiş olsa da sıradaki veri işlensin
        try { $res = gs_reprocess(gs_source((int)$src['id']), $rid); } catch (Throwable $e) { error_log('[dupcii] NöbetMatik ayı geri: ' . $e->getMessage()); }
    }
    out(['roster' => roster_out(one('SELECT * FROM rosters WHERE id = ?', [$rid])), 'done' => !empty($res['changed'])]);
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
        + array_intersect_key($old, array_flip(['last_at', 'last_ok', 'last_msg', 'service', 'count', 'em', 'bk_url', 'bk_key', 'bk_l4', 'bk_pend', 'bk_at', 'bk_last_at', 'bk_last_ok', 'bk_last_msg']));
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
        if (($r['kind'] ?? 'nobet') === 'tablo') $err(409, 'Bu dupcii listesi yalnız görüntülenen bir tablo; NöbetMatik gönderimi kabul edilmez.');
        $gs = (int)$r['src_on'] === 1; // E-Tablolar'a bağlı: gönderilen ay bundan sonra NöbetMatik'ten yönetilir, diğer aylar tablodan gelir
        $me = one('SELECT * FROM users WHERE id = ?', [(int)($link['by'] ?? 0)]);
        if (!$me || ($me['status'] ?? 'active') !== 'active') $err(409, 'Bağlantıyı kuran dupcii hesabı artık etkin değil. Listenin sorumlusu bağlantıyı yeniden oluşturmalı.');
        $period = trim((string)($_POST['period'] ?? ''));
        if (function_exists('rm_ensure')) rm_ensure();
        if (!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $period)) $err(400, 'Dönem (period) YYYY-AA biçiminde olmalı, ör. 2026-12.');
        if (nm_multi() && nmo_sent($rid, $period)) $err(409, rm_label($period) . ' listesi dupcii’den NöbetMatik’e gönderiliyor; aynı ay iki yerden yönetilemez. Önce dupcii’de “NöbetMatik’e gönder”i kapatın.');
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

        // Bağlı listede komşu ayın günleri (ör. Aralık dosyasındaki 30 Kasım) tablodan gelir; yalnız gönderilen ay yazılır
        if ($gs) {
            $px['entries'] = array_values(array_filter($px['entries'], fn($e) => substr((string)($e['date'] ?? ''), 0, 7) === $period));
            if (!$px['entries']) { @unlink($tmp); $err(422, 'Dosyada ' . rm_label($period) . ' için nöbet bulunamadı.'); }
        }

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
        $primary = !$gs && ($per === '' || $period === $cur || ($per < $cur && $period > $per)); // bağlı listede güncel ayı gs_linked_months belirler
        $nmM = $gs ? nmx_months($rid) : [];
        // Bağlanmadan önce elle yüklenmiş aynı ayın eski dosyaları NöbetMatik sürümü sayılmaz
        if ($gs && !isset($nmM[$period])) q('UPDATE roster_files SET ym = NULL, parsed = 0 WHERE roster_id = ? AND ym = ?', [$rid, $period]);
        // Ay zaten NöbetMatik'ten geliyorsa bu bir güncellemedir (5.15.0): herkese yeni duyuru gitmez, yalnız nöbeti değişen kişilere, değişiklikler durulunca
        $upd = in_array($period, nmo_from($r), true);
        // Kendiliğinden gelen gönderim (dosya adında “canli”) yalnız NöbetMatik'ten gelen ayı günceller: dupcii'de elle yüklenmiş / düzenlenmiş ayın üstüne sessizce yazılmaz
        if (!$upd && preg_match('/_canli\.xlsx$/i', $orig)) { @unlink($dir . '/' . $stored); q('DELETE FROM attachments WHERE id = ?', [$attId]); $err(409, rm_label($period) . ' dupcii’de henüz NöbetMatik’ten gelmiyor ya da orada değiştirildi. Canlı güncelleme için NöbetMatik’te bir kez “dupcii’ye aktar”a basın.'); }
        $old = $upd ? all('SELECT name, date, code FROM roster_shifts WHERE roster_id = ? AND date LIKE ?', [$rid, $period . '-%']) : [];
        $up = roster_upload_apply($rid, $attId, $me, $period, $primary, $upd);
        $people = count(array_unique(array_map(fn($e) => (string)$e['name'], $px['entries'])));
        if (!empty($up['dup'])) {
            $msg = rm_label($period) . ' listesi dupcii’de zaten güncel; değişiklik yok.';
            $done(true, $msg, ['service' => $service]);
            $res(200, ['ok' => true, 'message' => $msg, 'changed' => false]);
        }
        $n = roster_shifts_apply($rid, $attId, $period, $px['entries'], $primary, $me);
        nmo_mark_from($rid, $period, $attId);
        if ($upd) { nmx_change_note($rid, $period, $old); nmx_thin_versions($rid, $period); }
        if ($gs) { $nmM = nmx_months($rid); $nmM[$period] = ['at' => now()]; ksort($nmM); nmx_months_set($rid, $nmM); }
        // Kişi eşleşmesi: NöbetMatik e-posta gönderdiyse, aynı e-postalı hesap listedeki adına bağlanır (bağsız ad ve hesapsa)
        $bound = nmx_bind_emails($_POST['people'] ?? '', (int)$me['id']);
        $msg = rm_label($period) . ' listesi dupcii’ye aktarıldı: ' . $people . ' kişi, ' . $n . ' nöbet kaydı (“' . $r['name'] . '”' . ($primary || $gs ? '' : ', sıradaki ay') . ').' . ($gs ? ' Bu ay artık NöbetMatik’ten geliyor; Google E-Tablolar’daki aynı ay kullanılmaz.' : '') . ($bound ? ' ' . $bound . ' kişi e-postasıyla hesabına bağlandı.' : '');
        foreach (array_slice((array)($px['warnings'] ?? []), 0, 2) as $w) if (!preg_match('/sayfa adından/u', (string)$w)) $msg .= ' Not: ' . $w;
        // NöbetMatik e-posta gönderiyorsa (kişi eşleşmesi açık) geri bildirimlerde de e-posta gider
        $em = (bool)preg_match('/"email"\s*:\s*"[^"]+@/', (string)($_POST['people'] ?? ''));
        $done(true, $msg, ['service' => $service, 'count' => (int)(nmx_links()[(string)$rid]['count'] ?? 0) + 1, 'em' => $em]);
        if (!$upd) audit($me, 'roster.upload', $r['name'], 'NöbetMatik' . ($service !== '' ? ' (' . $service . ')' : '') . ' · ' . rm_label($period) . ' · ' . $n . ' kayıt');
        $res(200, ['ok' => true, 'message' => $msg, 'changed' => true, 'saved' => $n, 'people' => $people, 'period' => $period]);
    } catch (Throwable $e) {
        error_log('[dupcii] NöbetMatik gönderimi: ' . $e->getMessage());
        $err(500, 'dupcii sunucusunda beklenmeyen hata; liste alınamadı.');
    }
}

/* ---- Canlı güncelleme (5.15.0): NöbetMatik her değişiklikte gönderir; bildirimler birikir, son değişiklikten 5 dk sonra tek seferde gider ---- */
const NMX_CALM = 300;      // son değişiklikten sonra beklenen (sn)
const NMX_CALM_MAX = 1800; // aralıksız düzenlemede en geç (sn)

/** Değişen günlerin İLK hâli saklanır (yalnız fark: ayar küçük kalır). Eski hâline dönen gün bildirilmez */
function nmx_change_note(int $rid, string $ym, array $old): void
{
    $k = 'nmx_ch_' . $rid . '_' . $ym;
    $j = nmx_unpack((string)setting($k, ''));
    $j = is_array($j) ? $j : ['f' => time(), 'o' => []];
    $a = []; $b = [];
    foreach ($old as $x) $a[$x['name'] . '|' . (int)substr((string)$x['date'], 8, 2)] = (string)$x['code'];
    foreach (all('SELECT name, date, code FROM roster_shifts WHERE roster_id = ? AND date LIKE ?', [$rid, $ym . '-%']) as $x) $b[$x['name'] . '|' . (int)substr((string)$x['date'], 8, 2)] = (string)$x['code'];
    foreach (array_keys($a + $b) as $c) if (($a[$c] ?? null) !== ($b[$c] ?? null) && !array_key_exists($c, $j['o'])) $j['o'][$c] = $a[$c] ?? null;
    $j['t'] = time();
    set_setting($k, nmx_pack($j));
}

/** Durulan değişiklikleri kişilere bildir. Dönen: bildirilen kişi sayısı */
function nmx_change_flush(bool $force = false): ?int
{
    $n = 0;
    foreach (all("SELECT k, v FROM settings WHERE k LIKE 'nmx!_ch!_%' ESCAPE '!'") as $s) {
        $j = nmx_unpack((string)$s['v']);
        if (!preg_match('/^nmx_ch_(\d+)_(\d{4}-\d{2})$/', (string)$s['k'], $m) || !is_array($j)) { q('DELETE FROM settings WHERE k = ?', [$s['k']]); continue; }
        if (!$force && time() - (int)$j['t'] < NMX_CALM && time() - (int)$j['f'] < NMX_CALM_MAX) continue;
        // Aynı anda iki görev aynı değişikliği bildirmesin
        if (q('DELETE FROM settings WHERE k = ? AND v = ?', [$s['k'], $s['v']])->rowCount() !== 1) continue;
        setting('', '', true);
        $r = one('SELECT * FROM rosters WHERE id = ?', [(int)$m[1]]);
        if (!$r || !$j['o'] || !event_on('notify_roster')) continue;
        $new = all('SELECT name, date, code FROM roster_shifts WHERE roster_id = ? AND date LIKE ?', [(int)$m[1], $m[2] . '-%']);
        $was = [];
        foreach ($new as $x) $was[$x['name'] . '|' . (int)substr((string)$x['date'], 8, 2)] = (string)$x['code'];
        foreach ($j['o'] as $c => $code) { if ($code === null) unset($was[$c]); else $was[$c] = (string)$code; }
        $old = [['name' => '#', 'date' => $m[2] . '-01', 'code' => '']]; // ay önceden vardı: “yeni liste yayımlandı” denmesin
        foreach ($was as $c => $code) { $p = strrpos((string)$c, '|'); $old[] = ['name' => substr((string)$c, 0, $p), 'date' => $m[2] . sprintf('-%02d', (int)substr((string)$c, $p + 1)), 'code' => $code]; }
        $n += gs_notify_changes($r, $old, $new, true);
    }
    return $n ?: null;
}

/** Canlı gönderimde sürüm geçmişi dolmasın: bir saat içindeki ara sürümlerden yalnız ilki ve sonuncusu kalır */
function nmx_thin_versions(int $rid, string $ym): void
{
    $f = all('SELECT id, attachment_id, created_at FROM roster_files WHERE roster_id = ? AND ym = ? ORDER BY id DESC LIMIT 3', [$rid, $ym]);
    if (count($f) < 3 || strtotime((string)$f[1]['created_at']) - strtotime((string)$f[2]['created_at']) > 3600) return;
    q('DELETE FROM roster_files WHERE id = ?', [(int)$f[1]['id']]);
    delete_attachment_if_unused((int)$f[1]['attachment_id']);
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

/* ================================================================== */
/* Geri yön (4.66.10): dupcii'de kabul edilen / iptal edilen değişim ve devirler NöbetMatik'e                                  */
/*   POST {NöbetMatik adresi}  Authorization: Bearer {NöbetMatik anahtarı}  Content-Type: application/json                     */
/*   {"action":"accepted|cancelled","externalId","kind":"swap|give","period":"YYYY-AA","from":{"name","email?"},             */
/*    "to":{"name","email?"},"fromDay","toDay|null","fromDate","toDate|null","fromCode","toCode|null","part":"all|day|night"} */
/* Gönderilemeyen bildirim zamanlanmış görevde yeniden denenir; aynı bildirim (externalId + action) bir kez gider.            */
/* ================================================================== */
const NMX_BACK_DEFAULT = 'https://uzmanhemsire.com.tr/api.php?action=ext_swap';

function nmx_key(): string
{
    return hash('sha256', 'nmx|' . (function_exists('nm_multi') && nm_multi() ? m_setting('secret') : '') . '|' . (defined('DB_PASS') ? DB_PASS : '') . '|' . NM_ROOT, true);
}
function nmx_enc(string $v): string { $iv = random_bytes(12); $c = openssl_encrypt($v, 'aes-256-gcm', nmx_key(), OPENSSL_RAW_DATA, $iv, $tag); return base64_encode($iv . $tag . $c); }
function nmx_dec(string $v): string
{
    $b = base64_decode($v, true);
    if ($b === false || strlen($b) < 29) return '';
    $p = openssl_decrypt(substr($b, 28), 'aes-256-gcm', nmx_key(), OPENSSL_RAW_DATA, substr($b, 0, 12), substr($b, 12, 16));
    return $p === false ? '' : $p;
}

/** Sitenin kendisi yerel geliştirme adresindeyse (localhost) yerel alıcıya izin verilir; gerçek sitede yalnız https ve dış internet */
function nmx_dev_site(): bool
{
    // Merkez işlerinde birim veritabanını açma (sonra başka birime geçilebilsin)
    $b = nm_multi() && empty($GLOBALS['NM_DB_OPEN']) ? (m_setting('site_url') ?: (PHP_SAPI === 'cli' ? 'http://localhost/' : request_base_url())) : base_url();
    $h = strtolower((string)parse_url($b, PHP_URL_HOST));
    return in_array($h, ['localhost', '127.0.0.1'], true);
}
/** Adres denetimi: https (yerelde http), iç ağ adresi yok. Dönen: [hata | null, sabitlenen IP] */
function nmx_check_url(string $url): array
{
    $u = parse_url($url);
    if (!$u || empty($u['host']) || !in_array($u['scheme'] ?? '', ['https', 'http'], true)) return ['Geçerli bir adres girin (https://…).', null];
    $host = strtolower((string)$u['host']);
    $dev = nmx_dev_site() && in_array($host, ['localhost', '127.0.0.1'], true);
    if (($u['scheme'] ?? '') !== 'https' && !$dev) return ['Adres https:// ile başlamalı.', null];
    if ($dev) return [null, '127.0.0.1'];
    $ip = filter_var($host, FILTER_VALIDATE_IP) ? $host : (gethostbyname($host) ?: '');
    if ($ip === '' || $ip === $host && !filter_var($host, FILTER_VALIDATE_IP)) return ['Adres bulunamadı (' . $host . ').', null];
    if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) return ['İç ağ adreslerine gönderim yapılmaz.', null];
    return [null, $ip];
}

/** Tek gönderim. Dönen: [ok, http kodu, mesaj] */
function nmx_post(array $link, array $body): array
{
    $url = (string)($link['bk_url'] ?? ''); $key = nmx_dec((string)($link['bk_key'] ?? ''));
    if ($url === '' || $key === '') return [false, 0, 'NöbetMatik adresi ya da anahtarı girilmemiş.'];
    if (!function_exists('curl_init')) return [false, 0, 'Sunucuda bağlantı modülü (cURL) yok.'];
    [$bad, $ip] = nmx_check_url($url);
    if ($bad) return [false, 0, $bad];
    $u = parse_url($url);
    $port = (int)($u['port'] ?? (($u['scheme'] ?? '') === 'https' ? 443 : 80));
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => json_encode($body, JSON_UNESCAPED_UNICODE), CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 12, CURLOPT_FOLLOWLOCATION => false, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS | CURLPROTO_HTTP,
        CURLOPT_RESOLVE => [strtolower((string)$u['host']) . ':' . $port . ':' . $ip], // DNS yeniden bağlama olmasın: denetlenen IP'ye
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json', 'Authorization: Bearer ' . $key, 'User-Agent: dupcii/' . NM_VERSION, 'Expect:']]);
    $raw = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $cerr = curl_error($ch);
    curl_close($ch);
    if ($raw === false) return [false, 0, 'NöbetMatik’e bağlanılamadı' . ($cerr ? ' (' . mb_substr($cerr, 0, 80) . ')' : '') . '.'];
    $j = json_decode((string)$raw, true);
    $msg = is_array($j) ? (string)($j['message'] ?? $j['error'] ?? '') : '';
    // Barındırma sağlayıcısının “bir dakika” doğrulama sayfası 200 ile HTML döndürür: JSON onayı yoksa ulaşmadı sayılır (5.15.0)
    if ($code >= 200 && $code < 300) return is_array($j) && ($j['ok'] ?? true) !== false ? [true, $code, $msg ?: 'Alındı'] : [false, $code, $msg ?: 'NöbetMatik onay vermedi (sunucusu araya doğrulama sayfası koymuş olabilir); yeniden denenecek.'];
    if ($code === 401 || $code === 403) return [false, $code, 'NöbetMatik anahtarı kabul edilmedi' . ($msg ? ': ' . $msg : '.')];
    return [false, $code, ($msg ?: 'NöbetMatik yanıtı ' . $code) . '.'];
}

function nmx_person(string $name, ?int $uid, bool $email): array
{
    $o = ['name' => $name];
    if ($email && $uid && ($e = (string)(val('SELECT email FROM users WHERE id = ?', [$uid]) ?? '')) !== '') $o['email'] = $e;
    return $o;
}
/** Değişim kaydı → NöbetMatik bildirimi */
function nmx_swap_body(array $q, string $action, bool $email): array
{
    $fd = (string)$q['from_date']; $td = (string)($q['to_date'] ?? '');
    $period = substr($fd, 0, 7);
    $part = swap_part($q['part'] ?? null);
    $tk = function_exists('nm_tenant') ? (string)(nm_tenant()['tkey'] ?? '') : '';
    return ['action' => $action, 'externalId' => 'dupcii-' . ($tk !== '' ? $tk . '-' : '') . (int)$q['id'], 'kind' => $q['kind'] === 'swap' ? 'swap' : 'give',
        'period' => $period, 'from' => nmx_person((string)$q['from_name'], (int)$q['from_user'] ?: null, $email), 'to' => nmx_person((string)$q['to_name'], (int)($q['to_user'] ?? 0) ?: null, $email),
        'fromDay' => (int)substr($fd, 8, 2), 'toDay' => $td !== '' && substr($td, 0, 7) === $period ? (int)substr($td, 8, 2) : null,
        'fromDate' => $fd, 'toDate' => $td !== '' ? $td : null, 'fromCode' => (string)$q['from_code'], 'toCode' => $q['to_code'] !== null ? (string)$q['to_code'] : null,
        'part' => $part !== '' ? $part : 'all', 'source' => 'dupcii'];
}

/** Aynı anda tek gönderim (kullanıcı işlemi + zamanlanmış görev aynı bildirimi iki kez göndermesin). Dönen: kilit | null */
function nmx_lock()
{
    $h = @fopen(NM_ROOT . '/data/.nmx-' . preg_replace('/[^A-Za-z0-9_-]/', '', nm_multi() ? (string)nm_tenant()['tkey'] : 'tek') . '.lock', 'c');
    if (!$h) return null;
    for ($i = 0; $i < 60; $i++) { if (flock($h, LOCK_EX | LOCK_NB)) return $h; usleep(500000); }
    fclose($h);
    return null;
}

/**
 * Gönderilecekleri gönder. Yalnız geri yönü kurulmuş listeler, yalnız bağlantı kurulduktan sonra karar verilen değişimler.
 * accepted / applied → “accepted”; daha önce “accepted” gitmiş ve sonra iptal edilmiş → “cancelled”. Dönen: gönderilen sayısı
 */
function nmx_outbox(int $limit = 60, bool $now = false): int
{
    if (!array_filter(nmx_links(), fn($x) => is_array($x) && !empty($x['bk_key']))) return 0;
    if (!($lock = nmx_lock())) return 0;
    setting('', '', true); // beklerken başka istek yazmış olabilir
    try { return nmx_outbox_run($limit, $now); } finally { flock($lock, LOCK_UN); fclose($lock); }
}
function nmx_outbox_run(int $limit, bool $now): int
{
    $t0 = time();
    // Silinmiş listelerin bağlantıları temizlenir
    $all = nmx_links();
    $gone = array_filter(array_keys($all), fn($k) => !val('SELECT 1 FROM rosters WHERE id = ?', [(int)$k]));
    if ($gone) { foreach ($gone as $k) unset($all[$k]); nmx_links_put($all); }
    $links = array_filter($all, fn($x) => is_array($x) && !empty($x['bk_url']) && !empty($x['bk_key']));
    if (!$links) return 0;
    $sent = nmx_unpack((string)setting('nmx_sent', ''));
    $sent = is_array($sent) ? $sent : [];
    $n = 0; $tried = 0; $dirty = false;
    $save = function () use (&$sent): void { 
        foreach ($sent as &$st) if (($st['b']['date'] ?? '9') < date('Y-m-01')) unset($st['b']); // geçmiş günün özeti gerekmez
        unset($st);
        set_setting('nmx_sent', nmx_pack((object)$sent));
    };
    // Tek olay: $key gönderim kaydı (değişim: id, istek: r{id}); $want eylem; 422 (veri hatalı) kalıcı ret sayılır, aynı eylem yeniden denenmez
    $send = function (string $rid, array $L, string $key, string $want, array $body, string $label) use (&$sent, &$n, &$tried, &$dirty, $limit, $now, $t0, $save): bool {
        $st = $sent[$key] ?? [];
        $prev = (string)($st['a'] ?? '');
        if ($want === $prev) return true;
        if (($st['x'] ?? '') === $want) return true; // NöbetMatik kalıcı olarak reddetti
        $f = (int)($st['f'] ?? 0);
        // Başarısızsa artan bekleme (en çok 15 dk); kişi işlem yaptıysa 20 sn sonra yeniden denenir
        if ($f && time() - (int)($st['t'] ?? 0) < ($now ? 20 : min(900, 60 * (2 ** min($f, 4))))) return true;
        if (++$tried > $limit || time() - $t0 > 45) return false;
        // Geri çekilip yeniden gönderilen istek yeni numarayla gider (NöbetMatik aynı numarayı bir kez işler)
        $v = max(1, (int)($st['v'] ?? 1)) + ($want === 'request' && $prev === 'request_cancelled' ? 1 : 0);
        if ($v > 1) $body['externalId'] .= '-' . $v;
        [$ok, $code, $msg] = nmx_post($L, $body);
        $dirty = true;
        $keep = array_intersect_key($st, ['b' => 1, 'l' => 1, 'v' => 1]); // silinen isteğin özeti başarısız denemede kaybolmasın
        $sent[$key] = $ok ? ['a' => $want, 't' => time()] + ($v > 1 ? ['v' => $v] : []) + ($key[0] === 'r' ? ['l' => $rid] : [])
            : ($code === 422 ? ['a' => $prev, 'x' => $want, 't' => time(), 'e' => mb_substr($msg, 0, 160)] : ['a' => $prev, 'f' => $f + 1, 't' => time(), 'e' => mb_substr($msg, 0, 160)]) + $keep;
        $l = nmx_links();
        if (isset($l[$rid])) { $l[$rid] = array_merge($l[$rid], ['bk_last_at' => now(), 'bk_last_ok' => $ok, 'bk_last_msg' => mb_substr($label . ': ' . $msg, 0, 300)]); nmx_links_put($l); }
        if ($ok) $n++;
        if ($tried % 10 === 0) $save();
        return true;
    };
    $tk = function_exists('nm_tenant') ? (string)(nm_tenant()['tkey'] ?? '') : '';
    foreach ($links as $rid => $L) {
        $rid = (string)$rid;
        $since = (string)($L['bk_at'] ?? now());
        // Gönderilmiş kayıtlar da sorguya uyar (kabul / onay son durum); sabit LIMIT en eski kayıtlarda takılıyordu. Pencere: son 120 gün (4.66.13)
        $win = date('Y-m-d H:i:s', strtotime('-120 days'));
        if ($since < $win) $since = $win;
        $em = !empty($L['em']);
        // 1) Nöbet değişimleri ve devirler
        $rows = all("SELECT * FROM swap_requests WHERE (roster_id = ? OR to_roster_id = ?) AND status IN ('accepted', 'applied', 'cancelled') AND decided_at >= ? ORDER BY id", [(int)$rid, (int)$rid, $since]);
        foreach ($rows as $q) {
            $key = (string)(int)$q['id'];
            $prev = (string)($sent[$key]['a'] ?? '');
            $want = $q['status'] === 'cancelled' ? ($prev === 'accepted' ? 'cancelled' : '') : 'accepted';
            if ($want === '') continue;
            if (nm_multi() && nmo_sent((int)$q['roster_id'], substr((string)$q['from_date'], 0, 7))) continue; // değişim, giden listenin içinde
            if (!$send($rid, $L, $key, $want, nmx_swap_body($q, $want, $em), ($want === 'cancelled' ? 'İptal' : 'Değişim') . ' · ' . $q['from_name'] . ' – ' . $q['to_name'])) break 2;
        }
        // 2) Onaylanan nöbet istekleri (Boşluk = nöbet istemiyor, Yıllık izin); onay geri alınır ya da istek silinirse iptali (4.66.11)
        if (!nmx_has_requests()) continue;
        // Bu ay ve sonrasının istekleri bağlantıdan önce onaylanmış olsa da gider; “onay beklemeden” açıksa bekleyenler de (5.15.0)
        $one = count($links) === 1;
        $pend = !empty($L['bk_pend']);
        $okSt = $pend ? ['approved', 'pending'] : ['approved'];
        $rq = all("SELECT s.*, p.roster_id AS p_roster, p.ym FROM shift_requests s JOIN req_periods p ON p.id = s.period_id
            WHERE ((s.status = 'approved' AND s.decided_at >= ?) OR (s.date >= ? AND s.status IN ('" . implode("', '", $okSt) . "'))) AND (s.roster_id = ? OR (s.roster_id IS NULL AND p.roster_id = ?) OR (s.roster_id IS NULL AND p.roster_id IS NULL)) ORDER BY s.id", [$since, date('Y-m-01'), (int)$rid, (int)$rid]);
        $live = [];
        foreach ($rq as $x) {
            // Listesi yazılmamış istek (ör. birleşik dönem): birden çok bağlantı varsa kişinin adının geçtiği liste
            if (!$one && !$x['roster_id'] && !$x['p_roster'] && nmx_req_roster($x) !== (int)$rid) continue;
            $key = 'r' . (int)$x['id'];
            $live[$key] = true;
            // Türü değişen istek (boşluk → yıllık izin): önce eskisi geri çekilir
            $b = $sent[$key]['b'] ?? null;
            if (($sent[$key]['a'] ?? '') === 'request' && is_array($b) && ($b['kind'] ?? '') !== $x['kind']
                && !$send($rid, $L, $key, 'request_cancelled', nmx_req_body($b, 'request_cancelled', $em, $tk), 'İstek geri çekildi · ' . $b['name'])) break 2;
            if (!$send($rid, $L, $key, 'request', nmx_req_body($x, 'request', $em, $tk), 'İstek · ' . $x['name'] . ' ' . swap_fmt_date((string)$x['date']))) break 2;
            if (($sent[$key]['a'] ?? '') === 'request' && empty($sent[$key]['b'])) $sent[$key]['b'] = array_intersect_key($x, ['id' => 1, 'name' => 1, 'date' => 1, 'kind' => 1, 'user_id' => 1]);
        }
        // Gönderilmiş ama artık onaylı olmayan (reddedilen, beklemeye alınan, silinen) istekler
        foreach ($sent as $key => $st) {
            if (!is_string($key) || $key[0] !== 'r' || ($st['a'] ?? '') !== 'request' || isset($live[$key]) || ($st['l'] ?? $rid) !== $rid) continue;
            $x = one('SELECT s.*, p.roster_id AS p_roster, p.ym FROM shift_requests s JOIN req_periods p ON p.id = s.period_id WHERE s.id = ?', [(int)substr($key, 1)]);
            if ($x && in_array($x['status'], $okSt, true)) continue;
            $x = $x ?: ($st['b'] ?? null); // silinmişse gönderilirken saklanan özet
            if (!$x) continue;
            if (!$send($rid, $L, $key, 'request_cancelled', nmx_req_body($x, 'request_cancelled', $em, $tk), 'İstek geri çekildi · ' . ($x['name'] ?? ''))) break 2;
        }
    }
    if ($dirty) {
        // Penceresi (120 gün) geçmiş kayıtlar budanır
        $sent = array_filter($sent, fn($x) => (int)($x['t'] ?? 0) > time() - 130 * 86400);
        if (count($sent) > 3000) $sent = array_slice($sent, -2500, null, true);
        $save();
    }
    return $n;
}

function nmx_has_requests(): bool
{
    static $h = null;
    if ($h === null) { try { val('SELECT 1 FROM shift_requests LIMIT 1'); $h = true; } catch (Throwable $e) { $h = false; } }
    return $h;
}
function nmx_req_roster(array $x): int
{
    static $c = [];
    if (!function_exists('rq_detect_roster')) return 0;
    $c[$x['ym']] ??= rq_roster_people(array_keys(rq_nobet_rosters()), (string)$x['ym']);
    return (int)(rq_detect_roster((string)$x['name'], $c[$x['ym']])[0] ?? 0);
}
/** Nöbet isteği → NöbetMatik bildirimi (gerekçe / not gönderilmez: sağlık gibi kişisel bilgi içerebilir) */
function nmx_req_body(array $x, string $action, bool $email, string $tk): array
{
    $d = (string)$x['date'];
    return ['action' => $action, 'externalId' => 'dupcii-' . ($tk !== '' ? $tk . '-' : '') . 'r' . (int)$x['id'], 'period' => substr($d, 0, 7),
        'person' => nmx_person((string)$x['name'], (int)($x['user_id'] ?? 0) ?: null, $email), 'day' => (int)substr($d, 8, 2), 'date' => $d,
        'type' => ($x['kind'] ?? '') === 'izin' ? 'leave' : 'off', 'source' => 'dupcii'];
}

/** Değişimle ilgili bir işlemden sonra (yanıt gittikten sonra) hemen gönder */
function nmx_kick(): void
{
    static $reg = false;
    if ($reg) return;
    $reg = true;
    register_shutdown_function(function () {
        if (function_exists('nm_after_response')) nm_after_response();
        try { nmx_outbox(60, true); } catch (Throwable $e) { error_log('[dupcii] NöbetMatik geri bildirim: ' . $e->getMessage()); }
    });
}

function a_nmx_back_save(): void
{
    $me = need_publisher();
    $rid = (int)i('id');
    $r = nmx_roster($rid);
    $l = nmx_links();
    if (!isset($l[(string)$rid])) fail('Önce bu liste için NöbetMatik bağlantısını oluşturun.');
    $L = $l[(string)$rid];
    if (b('clear')) {
        unset($L['bk_url'], $L['bk_key'], $L['bk_l4'], $L['bk_pend'], $L['bk_at'], $L['bk_last_at'], $L['bk_last_ok'], $L['bk_last_msg']);
        audit($me, 'settings.save', 'NöbetMatik geri bildirim', $r['name'] . ' · kapatıldı');
    } else {
        $url = trim(s('url', 300)) ?: NMX_BACK_DEFAULT;
        [$bad] = nmx_check_url($url);
        if ($bad) fail($bad);
        $key = trim(s('key', 300));
        if ($key === '' && empty($L['bk_key'])) fail('NöbetMatik’in verdiği anahtarı girin.');
        if ($key !== '' && (strlen($key) < 16 || preg_match('/\s/', $key))) fail('Anahtar geçersiz görünüyor (en az 16 karakter, boşluksuz).');
        $L['bk_url'] = $url;
        if ($key !== '') { $L['bk_key'] = nmx_enc($key); $L['bk_l4'] = substr($key, -4); }
        $L['bk_pend'] = b('pend') ? 1 : 0; // onay bekleyen istekler de gitsin mi (5.15.0)
        if (empty($L['bk_at'])) $L['bk_at'] = now(); // yalnız bundan sonraki değişimler gider
        audit($me, 'settings.save', 'NöbetMatik geri bildirim', $r['name'] . ' · ' . (string)parse_url($url, PHP_URL_HOST));
    }
    $l[(string)$rid] = $L;
    nmx_links_put($l);
    out(['url' => nmx_url(), 'link' => nmx_link_out($L)]);
}

/** Deneme bildirimi: NöbetMatik'e “ping” */
function a_nmx_back_test(): void
{
    need_publisher();
    $rid = (int)i('id');
    nmx_roster($rid);
    $L = nmx_links()[(string)$rid] ?? null;
    if (!$L || empty($L['bk_url'])) fail('Önce NöbetMatik adresini ve anahtarını kaydedin.');
    [$ok, $code, $msg] = nmx_post($L, ['action' => 'ping', 'source' => 'dupcii', 'at' => date('c')]);
    $l = nmx_links();
    $l[(string)$rid] = array_merge($l[(string)$rid], ['bk_last_at' => now(), 'bk_last_ok' => $ok, 'bk_last_msg' => 'Deneme: ' . $msg]);
    nmx_links_put($l);
    out(['ok_send' => $ok, 'code' => $code, 'message' => $msg, 'link' => nmx_link_out($l[(string)$rid])]);
}

$GLOBALS['NM_GET']['nmx.push'] = 'a_nmx_push';
$GLOBALS['NM_JOBS']['nmx_outbox'] = function () { return nmx_outbox() ?: null; };
$GLOBALS['NM_JOBS']['nmx_changes'] = function (bool $force) { return nmx_change_flush($force); };
// Değişim / devir / ekstra nöbet / ilan işlemlerinden ve liste güncellemesinden (listeye işlendi) sonra hemen dene
if (preg_match('/^(swap\.|extra\.|market\.|listing\.|callout\.|req\.|rosters\.(shifts|upload)|plan\.)/', (string)($_GET['action'] ?? '')) && PHP_SAPI !== 'cli') {
    foreach (nmx_links() as $x) if (is_array($x) && !empty($x['bk_key'])) { nmx_kick(); break; }
}

return [
    'rosters.nmx.get' => 'a_nmx_get',
    'rosters.nmx.create' => 'a_nmx_create',
    'rosters.nmx.release' => 'a_nmx_release',
    'rosters.nmx.delete' => 'a_nmx_delete',
    'rosters.nmx.back' => 'a_nmx_back_save',
    'rosters.nmx.test' => 'a_nmx_back_test',
];
