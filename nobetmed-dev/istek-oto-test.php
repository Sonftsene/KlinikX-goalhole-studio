<?php
/**
 * Listede karşılanan isteklerin kendiliğinden onayı (4.66.19) — uydurma verilerle, kurulu bir test sitesinde:
 *   php istek-oto-test.php <site klasörü>
 * Geçici bir liste, dönem ve istekler ekler, rq_auto_approve'u çalıştırır, sonra eklediklerini siler.
 */
declare(strict_types=1);
$site = rtrim((string)($argv[1] ?? ''), '/\\');
if ($site === '' || !is_file($site . '/inc/bootstrap.php')) { fwrite(STDERR, "Kullanım: php istek-oto-test.php <site klasörü>\n"); exit(2); }
require $site . '/inc/bootstrap.php';
if (nm_multi()) { $t = nm_tenants(); if (!$t) { fwrite(STDERR, "birim yok\n"); exit(2); } nm_tenant_use($t[0]); }
require_once $site . '/inc/mail.php';
require_once $site . '/inc/notify.php';
foreach (['push.php', 'webauthn.php', 'gsync.php', 'swaps.php', 'rules.php'] as $f) if (is_file($site . '/inc/' . $f)) require_once $site . '/inc/' . $f;
foreach (glob($site . '/inc/mod_*.php') ?: [] as $f) require_once $f;

$fail = 0;
function check(bool $ok, string $msg): void { global $fail; echo ($ok ? 'OK   ' : 'HATA ') . $msg . "\n"; if (!$ok) $fail++; }

$ym = date('Y-m', strtotime(date('Y-m-01') . ' +2 months')); // başka testlerin ayına dokunmaz
$d = fn(int $n) => sprintf('%s-%02d', $ym, $n);
$FILE = 990001;
$now = now();
q('INSERT INTO rosters (name, sort, created_at) VALUES (?, ?, ?)', ['Oto Test Listesi', 99, $now]);
$rid = (int)db()->lastInsertId();
q('UPDATE rosters SET parsed_file_id = ? WHERE id = ?', [$FILE, $rid]);
// Liste yalnız ayın 1–20'sini kapsar. Zeynep: 3 ve 10'da nöbet; Kerem: 5'te nöbet; diğer günler nöbetsiz satır
foreach (['Zeynep Testoğlu' => [3, 10], 'Kerem Örnekçi' => [5]] as $name => $duty) {
    for ($i = 1; $i <= 20; $i++) {
        $on = in_array($i, $duty, true);
        q('INSERT INTO roster_shifts (roster_id, file_id, name, date, code, kind) VALUES (?, ?, ?, ?, ?, ?)', [$rid, $FILE, $name, $d($i), $on ? 'N' : '', $on ? 'shift' : 'off']);
    }
}
q('INSERT INTO req_periods (ym, roster_id, deadline, status, created_at) VALUES (?, ?, ?, ?, ?)', [$ym, $rid, $d(1), 'closed', $now]);
$pid = (int)db()->lastInsertId();
$ins = function (string $name, int $day, string $kind, string $status) use ($pid, $rid, $d, $now): int {
    q('INSERT INTO shift_requests (period_id, user_id, name, roster_id, date, kind, status, created_at) VALUES (?, 0, ?, ?, ?, ?, ?, ?)', [$pid, $name, $rid, $d($day), $kind, $status, $now]);
    return (int)db()->lastInsertId();
};
$r = [
    'bos_ok' => $ins('Zeynep Testoğlu', 4, 'bosluk', 'pending'),      // nöbetsiz gün → onaylanır
    'bos_nobet' => $ins('Zeynep Testoğlu', 3, 'bosluk', 'pending'),   // o gün nöbeti var → bekler
    'kapsam_disi' => $ins('Zeynep Testoğlu', 25, 'izin', 'pending'),  // liste 25'i kapsamıyor → bekler
    'reddedilmis' => $ins('Kerem Örnekçi', 6, 'bosluk', 'rejected'),  // sorumlu reddetmiş → dokunulmaz
    'listede_yok' => $ins('Hiç Yok Kişi', 6, 'bosluk', 'pending'),    // listede değil → bekler
    'izin_ok' => $ins('Kerem Örnekçi', 7, 'izin', 'pending'),         // nöbetsiz gün → onaylanır
];
try {
    $n = rq_auto_approve([rq_period($pid)]);
    $st = fn(string $k) => (string)val('SELECT status FROM shift_requests WHERE id = ?', [$r[$k]]);
    check($n === 2, "2 istek kendiliğinden onaylandı (sonuç: $n)");
    check($st('bos_ok') === 'approved' && $st('izin_ok') === 'approved', 'listede nöbetsiz görünen boşluk ve yıllık izin istekleri onaylandı');
    check($st('bos_nobet') === 'pending', 'o gün nöbeti olan istek beklemede kaldı');
    check($st('kapsam_disi') === 'pending', 'listenin kapsamadığı gün beklemede kaldı');
    check($st('reddedilmis') === 'rejected', 'sorumlunun reddettiği istek değişmedi');
    check($st('listede_yok') === 'pending', 'listede adı olmayan kişinin isteği beklemede kaldı');
    $m = json_decode((string)val('SELECT meta FROM shift_requests WHERE id = ?', [$r['bos_ok']]), true);
    check(!empty($m['auto_ok']), 'kendiliğinden onay kaydı (meta.auto_ok) var');
    check(rq_auto_approve([rq_period($pid)]) === 0, 'ikinci çalıştırma yeni bir şey onaylamadı');
    check((bool)val("SELECT COUNT(*) FROM audit_log WHERE action = 'req.auto'"), 'işlem günlüğüne yazıldı');
} finally {
    q('DELETE FROM shift_requests WHERE period_id = ?', [$pid]);
    q('DELETE FROM req_periods WHERE id = ?', [$pid]);
    q('DELETE FROM roster_shifts WHERE file_id = ?', [$FILE]);
    q('DELETE FROM rosters WHERE id = ?', [$rid]);
}
echo $fail ? "\n$fail HATA\n" : "\nTümü geçti.\n";
exit($fail ? 1 : 0);
