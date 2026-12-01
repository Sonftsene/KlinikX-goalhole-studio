<?php
/**
 * Otomatik çizelgede nöbet aralıklarının dengelenmesi (4.60.0).
 * Amaç: kişinin nöbetleri ay boyunca olabildiğince eşit aralıkla gelsin (gün aşırı + ardından 4–5 gün boş gibi
 * dağılımlar olmasın). İstekler ve elle yazılan hücreler değişmez; yalnız otomatik yazılan nöbetler kullanılır.
 *
 * İdeal aralık = kişinin çalışabileceği gün / beklenen nöbet sayısı. Seçimde “nöbetine en çok gün kalmış / en geride
 * kalan” öne geçer, ideal aralığın %60’ından erken gelecek olan geriye düşer. Dağıtımdan sonra aynı kod ve aynı gün
 * türündeki (hafta içi / hafta sonu) iki otomatik nöbet kişiler arasında takas edilerek aralıklar düzeltilir:
 * saatler, hafta sonu sayısı ve günün kapsaması değişmez, her takas birim kurallarıyla denetlenir.
 */

/** Yalnız nöbet günleri (izin / boşluk kodları hariç), sıralı */
function sp_shift_dates(array $days): array
{
    $o = [];
    foreach ($days as $d => $r) if (($r['kind'] ?? '') === 'shift') $o[] = (string)$d;
    sort($o);
    return $o;
}

function sp_diff(string $a, string $b): int
{
    return (int)round((strtotime($b . ' 12:00') - strtotime($a . ' 12:00')) / 86400);
}

/** $d gününe en yakın nöbetin uzaklığı (gün; 1 = ardışık, 2 = gün aşırı). Nöbet yoksa 99 */
function sp_dist(array $days, string $d): int
{
    $best = 99;
    foreach ($days as $k => $r) {
        if ((string)$k === $d || ($r['kind'] ?? '') !== 'shift') continue;
        $best = min($best, abs(sp_diff((string)$k, $d)));
    }
    return $best;
}

/** İdeal aralık (gün) */
function sp_ideal(float $availDays, float $targetHours, float $avgShiftH): float
{
    if ($avgShiftH <= 0 || $targetHours <= 0) return max(1.0, $availDays);
    $k = max(0.5, $targetHours / $avgShiftH);
    return max(1.0, min($availDays, $availDays / $k));
}

/** Seçimde “çok erken” sınırı: ideal aralığın %60’ı (sıkı dengede %75; en az 2 gün = ardışık değil) */
function sp_soon_limit(float $I, float $f = 0.6): int
{
    return max(2, (int)ceil($I * $f));
}

/**
 * Aralık cezası: ayın içine düşen her iki nöbet arası boşluğun ideal aralıktan sapması.
 * Kısa aralık (sıkıştırma) uzun aralıktan iki kat ağır sayılır. Önceki ayın son nöbeti de hesaba girer.
 */
function sp_pen(array $dates, string $first, float $I): float
{
    $p = 0.0;
    $n = count($dates);
    for ($i = 1; $i < $n; $i++) {
        if ($dates[$i] < $first) continue;
        $g = sp_diff($dates[$i - 1], $dates[$i]);
        $x = $g - $I;
        $p += $x < 0 ? 2 * $x * $x : $x * $x;
    }
    return $p;
}

/**
 * Aralık düzeltme (takas). $days: [kişi => [tarih => satır]] (değişir), $auto: [kişi => [tarih => 1]] otomatik yazılanlar,
 * $ideal: [kişi => gün], $free(kişi, gün): o gün boş ve isteği yok mu, $group(kişi): takasın serbest olduğu grup (taraf),
 * $ruleOk(kişi, günler, eklenen, çıkan): kurala uyar mı, $apply(a, d1, b, d2): hücreleri yazar. Dönen: takas sayısı.
 */
function sp_smooth(array &$days, array &$auto, array $ideal, string $first, callable $free, callable $group, callable $ruleOk, callable $apply, float $budget = 6.0, bool $cycles = false): int
{
    $t0 = microtime(true);
    $keys = array_map('strval', array_keys($ideal)); // “12” gibi yalnız rakam adlar int anahtara dönmesin (strict_types)
    $pen = [];
    $dates = [];
    foreach ($keys as $k) { $dates[$k] = sp_shift_dates($days[$k] ?? []); $pen[$k] = sp_pen($dates[$k], $first, $ideal[$k]); }
    // Hafta sonu / tatil nöbeti sayısı: farklı gün türleri arasında takas, bu sayılar adil kaldıkça serbest
    $isWe = fn(string $d): bool => day_type($d) !== 'weekday';
    $wec = [];
    foreach ($keys as $k) $wec[$k] = count(array_filter($dates[$k], fn($d) => $d >= $first && $isWe($d)));
    $swap = function (array $ds, string $out, string $in): array {
        $o = array_values(array_filter($ds, fn($x) => $x !== $out));
        $o[] = $in;
        sort($o);
        return $o;
    };
    $done = 0;
    for ($pass = 0; $pass < 40; $pass++) {
        $improved = false;
        // En kötü aralıklı kişiden başla
        $order = $keys;
        usort($order, fn($a, $b) => $pen[$b] <=> $pen[$a]);
        foreach ($order as $a) {
            if ($pen[$a] < 0.5 || empty($auto[$a])) continue;
            $best = null;
            foreach (array_keys($auto[$a]) as $d1) {
                $r1 = $days[$a][$d1] ?? null;
                if (!$r1 || ($r1['kind'] ?? '') !== 'shift') continue;
                foreach ($keys as $b) {
                    if ($b === $a || empty($auto[$b]) || $group($a) !== $group($b)) continue;
                    if (microtime(true) - $t0 > $budget) break 4;
                    foreach (array_keys($auto[$b]) as $d2) {
                        if ($d2 === $d1) continue;
                        $r2 = $days[$b][$d2] ?? null;
                        if (!$r2 || ($r2['code'] ?? '') !== ($r1['code'] ?? '')) continue;
                        // Gün türü farklıysa (ör. tatil ↔ hafta içi) iki kişinin hafta sonu sayısı aradaki farkı büyütmemeli
                        $w1 = $isWe($d1); $w2 = $isWe($d2);
                        if ($w1 !== $w2) {
                            $wa = $wec[$a] - (int)$w1 + (int)$w2; $wb = $wec[$b] - (int)$w2 + (int)$w1;
                            if (abs($wa - $wb) > max(1, abs($wec[$a] - $wec[$b]))) continue;
                        }
                        if (!$free($a, $d2) || !$free($b, $d1)) continue;
                        $na = $swap($dates[$a], $d1, $d2);
                        $nb = $swap($dates[$b], $d2, $d1);
                        $pa = sp_pen($na, $first, $ideal[$a]);
                        $pb = sp_pen($nb, $first, $ideal[$b]);
                        $gain = $pen[$a] + $pen[$b] - $pa - $pb;
                        if ($gain < 0.5 || ($best && $gain <= $best['gain'])) continue;
                        $ta = $days[$a]; unset($ta[$d1]); $ta[$d2] = $r2; ksort($ta);
                        $tb = $days[$b]; unset($tb[$d2]); $tb[$d1] = $r1; ksort($tb);
                        if (!$ruleOk($a, $ta, $d2, $d1) || !$ruleOk($b, $tb, $d1, $d2)) continue;
                        $best = ['gain' => $gain, 'b' => $b, 'd1' => $d1, 'd2' => $d2, 'ta' => $ta, 'tb' => $tb, 'na' => $na, 'nb' => $nb, 'pa' => $pa, 'pb' => $pb];
                    }
                }
            }
            if (!$best) {
                // İkili takas yetmedi: üç kişi arasında döngü (a → b → c → a). Ay başında üst üste tatil / hafta sonu
                // gibi durumlarda ikili takasla çözülemeyen gün aşırı nöbetler böyle açılır.
                $cyc = $cycles && $pen[$a] >= 2 ? sp_cycle($a, $keys, $days, $auto, $dates, $pen, $wec, $ideal, $first, $free, $group, $ruleOk, $isWe, $t0, $budget) : null;
                if (!$cyc) continue;
                [$b, $c, $d1, $d2, $d3] = $cyc['m'];
                foreach ([$a, $b, $c] as $k) { $days[$k] = $cyc['days'][$k]; $dates[$k] = $cyc['dates'][$k]; $pen[$k] = $cyc['pen'][$k]; $wec[$k] = $cyc['wec'][$k]; }
                unset($auto[$a][$d1], $auto[$b][$d2], $auto[$c][$d3]);
                $auto[$a][$d3] = 1; $auto[$b][$d1] = 1; $auto[$c][$d2] = 1;
                $apply($a, $d1, $b, $d2); // a ← d2, b ← d1
                $apply($a, $d2, $c, $d3); // a ← d3, c ← d2
                $done++;
                $improved = true;
                continue;
            }
            ['b' => $b, 'd1' => $d1, 'd2' => $d2] = $best;
            $days[$a] = $best['ta']; $days[$b] = $best['tb'];
            unset($auto[$a][$d1], $auto[$b][$d2]);
            $auto[$a][$d2] = 1; $auto[$b][$d1] = 1;
            $dates[$a] = $best['na']; $dates[$b] = $best['nb'];
            $wec[$a] += (int)$isWe($d2) - (int)$isWe($d1); $wec[$b] += (int)$isWe($d1) - (int)$isWe($d2);
            $pen[$a] = $best['pa']; $pen[$b] = $best['pb'];
            $apply($a, $d1, $b, $d2);
            $done++;
            $improved = true;
        }
        if (!$improved) break;
    }
    return $done;
}

/** Üçlü döngü takası: a d1’i b’ye, b d2’yi c’ye, c d3’ü a’ya verir (aynı kod; saatler değişmez). En iyi kazanç ya da null */
function sp_cycle(string $a, array $keys, array $days, array $auto, array $dates, array $pen, array $wec, array $ideal, string $first, callable $free, callable $group, callable $ruleOk, callable $isWe, float $t0, float $budget): ?array
{
    $swap = function (array $ds, string $out, string $in): array {
        $o = array_values(array_filter($ds, fn($x) => $x !== $out));
        $o[] = $in;
        sort($o);
        return $o;
    };
    $best = null;
    foreach (array_keys($auto[$a] ?? []) as $d1) {
        $d1 = (string)$d1;
        $r1 = $days[$a][$d1] ?? null;
        if (!$r1 || ($r1['kind'] ?? '') !== 'shift') continue;
        foreach ($keys as $b) {
            if ($b === $a || empty($auto[$b]) || $group($a) !== $group($b) || !$free($b, $d1)) continue;
            if (microtime(true) - $t0 > $budget) return $best;
            foreach (array_keys($auto[$b]) as $d2) {
                $d2 = (string)$d2;
                $r2 = $days[$b][$d2] ?? null;
                if ($d2 === $d1 || !$r2 || ($r2['code'] ?? '') !== ($r1['code'] ?? '')) continue;
                // Takas iki adımda yazılır (a önce d2’yi alır, sonra c’ye verir): a’nın d2’de başka nöbeti olmamalı, yoksa üstüne yazılır
                if (isset($days[$a][$d2])) continue;
                $nb = $swap($dates[$b], $d2, $d1);
                $pb = sp_pen($nb, $first, $ideal[$b]);
                foreach ($keys as $c) {
                    if ($c === $a || $c === $b || empty($auto[$c]) || $group($c) !== $group($a) || !$free($c, $d2)) continue;
                    foreach (array_keys($auto[$c]) as $d3) {
                        $d3 = (string)$d3;
                        $r3 = $days[$c][$d3] ?? null;
                        if ($d3 === $d1 || $d3 === $d2 || !$r3 || ($r3['code'] ?? '') !== ($r1['code'] ?? '') || !$free($a, $d3)) continue;
                        $na = $swap($dates[$a], $d1, $d3);
                        $nc = $swap($dates[$c], $d3, $d2);
                        $pa = sp_pen($na, $first, $ideal[$a]);
                        $pc = sp_pen($nc, $first, $ideal[$c]);
                        $gain = $pen[$a] + $pen[$b] + $pen[$c] - $pa - $pb - $pc;
                        if ($gain < 0.5 || ($best && $gain <= $best['gain'])) continue;
                        // hafta sonu / tatil sayıları: üç kişinin arasındaki fark büyümemeli
                        $w = [$a => $wec[$a] - (int)$isWe($d1) + (int)$isWe($d3), $b => $wec[$b] - (int)$isWe($d2) + (int)$isWe($d1), $c => $wec[$c] - (int)$isWe($d3) + (int)$isWe($d2)];
                        $w0 = [$wec[$a], $wec[$b], $wec[$c]];
                        if (max($w) - min($w) > max(1, max($w0) - min($w0))) continue;
                        $ta = $days[$a]; unset($ta[$d1]); $ta[$d3] = $r3; ksort($ta);
                        $tb = $days[$b]; unset($tb[$d2]); $tb[$d1] = $r1; ksort($tb);
                        $tc = $days[$c]; unset($tc[$d3]); $tc[$d2] = $r2; ksort($tc);
                        if (!$ruleOk($a, $ta, $d3, $d1) || !$ruleOk($b, $tb, $d1, $d2) || !$ruleOk($c, $tc, $d2, $d3)) continue;
                        $best = ['gain' => $gain, 'm' => [$b, $c, $d1, $d2, $d3], 'days' => [$a => $ta, $b => $tb, $c => $tc],
                            'dates' => [$a => $na, $b => $nb, $c => $nc], 'pen' => [$a => $pa, $b => $pb, $c => $pc], 'wec' => $w];
                    }
                }
            }
        }
    }
    return $best;
}

/**
 * Dağıtım seçenekleri (4.60.0) — otomatik doldurmada kişiyi sıkmamak için yöneticinin seçtiği sınırlar.
 * spread: off | normal | strict (aralık dengesi) · max_alt: gün aşırı (ya da daha sık) en fazla N kez, -1 sınırsız
 * no_consec: ardışık gün yok · min_off: iki nöbet arası en az N boş gün · max_week: 7 günde en fazla N nöbet (0 sınırsız)
 * we_max: ayda en fazla N hafta sonu / tatil nöbeti (0 sınırsız) · we_consec: art arda iki hafta sonu yok
 * we_pair: aynı hafta sonunda Cumartesi + Pazar yok · strict: uyan kimse yoksa vardiya boş kalır (yoksa seçenek esnetilir)
 */
function sp_opts($in): array
{
    $j = is_array($in) ? $in : (is_object($in) ? (array)$in : []);
    $n = fn(string $k, int $lo, int $hi, int $def) => array_key_exists($k, $j) && is_numeric($j[$k]) ? max($lo, min($hi, (int)$j[$k])) : $def;
    $sp = (string)($j['spread'] ?? '');
    return [
        'spread' => in_array($sp, ['off', 'normal', 'strict'], true) ? $sp : 'normal',
        'max_alt' => $n('max_alt', -1, 10, -1), 'no_consec' => !empty($j['no_consec']), 'min_off' => $n('min_off', 0, 6, 0),
        'max_week' => $n('max_week', 0, 7, 0), 'we_max' => $n('we_max', 0, 15, 0),
        'we_consec' => !empty($j['we_consec']), 'we_pair' => !empty($j['we_pair']), 'strict' => !empty($j['strict']),
    ];
}

/** Herhangi bir sınır seçili mi */
function sp_opts_any(array $o): bool
{
    return $o['max_alt'] >= 0 || $o['no_consec'] || $o['min_off'] > 0 || $o['max_week'] > 0 || $o['we_max'] > 0 || $o['we_consec'] || $o['we_pair'];
}

/** Seçeneklere aykırılık sayısı (yalnız ayın içi; önceki ayın son nöbetleri aralıkta hesaba girer) */
function sp_viol(array $days, string $first, array $o): int
{
    if (!sp_opts_any($o)) return 0;
    $ds = sp_shift_dates($days);
    $v = 0;
    $alt = 0;
    $n = count($ds);
    for ($i = 1; $i < $n; $i++) {
        if ($ds[$i] < $first) continue;
        $g = sp_diff($ds[$i - 1], $ds[$i]);
        if ($o['no_consec'] && $g <= 1) $v++;
        if ($o['min_off'] > 0 && $g - 1 < $o['min_off']) $v++;
        if ($g <= 2) $alt++;
    }
    if ($o['max_alt'] >= 0 && $alt > $o['max_alt']) $v += $alt - $o['max_alt'];
    if ($o['max_week'] > 0) {
        for ($i = 0; $i < $n; $i++) {
            if ($ds[$i] < $first) continue;
            $c = 0;
            for ($j = $i; $j >= 0 && sp_diff($ds[$j], $ds[$i]) <= 6; $j--) $c++;
            if ($c > $o['max_week']) $v++;
        }
    }
    if ($o['we_max'] > 0 || $o['we_consec'] || $o['we_pair']) {
        $we = 0; $weeks = [];
        foreach ($ds as $d) {
            if (day_type($d) === 'weekday') continue;
            $wk = date('o-W', strtotime($d));
            if ($d >= $first) $we++;
            $weeks[$wk][] = $d;
        }
        if ($o['we_max'] > 0 && $we > $o['we_max']) $v += $we - $o['we_max'];
        if ($o['we_pair']) foreach ($weeks as $list) if (count($list) >= 2 && max($list) >= $first) $v++;
        if ($o['we_consec']) {
            $mon = array_map(fn($l) => date('Y-m-d', strtotime(min($l) . ' monday this week')), $weeks);
            sort($mon);
            for ($i = 1; $i < count($mon); $i++) if (sp_diff($mon[$i - 1], $mon[$i]) === 7 && $mon[$i] >= date('Y-m-d', strtotime($first . ' monday this week'))) $v++;
        }
    }
    return $v;
}

/** Ayın içindeki en uzun nöbet aralığı (gün) */
function sp_maxgap(array $days, string $first): int
{
    $ds = sp_shift_dates($days);
    $m = 0;
    for ($i = 1; $i < count($ds); $i++) if ($ds[$i] >= $first) $m = max($m, sp_diff($ds[$i - 1], $ds[$i]));
    return $m;
}

/** Hamle sonrası aralık uzamıyor mu: en uzun aralık eskisini ve ideal aralığın 1,6 katını aşmasın */
function sp_gap_ok(array $old, array $new, string $first, float $I): bool
{
    return sp_maxgap($new, $first) <= max(sp_maxgap($old, $first), (int)ceil($I * 1.6));
}
