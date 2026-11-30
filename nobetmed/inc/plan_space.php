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

/** Seçimde “çok erken” sınırı: ideal aralığın %60’ı (en az 2 gün = ardışık değil) */
function sp_soon_limit(float $I): int
{
    return max(2, (int)ceil($I * 0.6));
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
function sp_smooth(array &$days, array &$auto, array $ideal, string $first, callable $free, callable $group, callable $ruleOk, callable $apply, float $budget = 6.0): int
{
    $t0 = microtime(true);
    $keys = array_keys($ideal);
    $pen = [];
    $dates = [];
    foreach ($keys as $k) { $dates[$k] = sp_shift_dates($days[$k] ?? []); $pen[$k] = sp_pen($dates[$k], $first, $ideal[$k]); }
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
                        if (!$r2 || ($r2['code'] ?? '') !== ($r1['code'] ?? '') || day_type($d1) !== day_type($d2)) continue;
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
            if (!$best) continue;
            ['b' => $b, 'd1' => $d1, 'd2' => $d2] = $best;
            $days[$a] = $best['ta']; $days[$b] = $best['tb'];
            unset($auto[$a][$d1], $auto[$b][$d2]);
            $auto[$a][$d2] = 1; $auto[$b][$d1] = 1;
            $dates[$a] = $best['na']; $dates[$b] = $best['nb'];
            $pen[$a] = $best['pa']; $pen[$b] = $best['pb'];
            $apply($a, $d1, $b, $d2);
            $done++;
            $improved = true;
        }
        if (!$improved) break;
    }
    return $done;
}
