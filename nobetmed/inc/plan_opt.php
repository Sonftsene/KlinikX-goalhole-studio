<?php
/**
 * Otomatik çizelgenin iyileştirilmesi (5.9.13): yerel arama + benzetilmiş tavlama (simulated annealing).
 *
 * İlk yerleşim (gün gün adalet sırası) bittikten sonra yalnız otomatik yazılan nöbetler hamlelerle yeniden dağıtılır.
 * Her hamle günlerin kapsamasını (kaç gündüz / gece kişisi) aynen korur; birim kuralları (üst üste çalışma, dinlenme,
 * 24 saat çıkışı) her hamlede denetlenir; istek (izin / boşluk) günlerine ve elle yazılan hücrelere dokunulmaz.
 *
 * Hamleler: devret (A'nın nöbeti o gün boş olan B'ye), takas (A'nın bir günü ↔ B'nin başka bir günü),
 * aynı gün kod değişimi (A gündüz ↔ B gece), 24 saati böl (A 08-16 kalır, B 16-08 alır) ve birleştir (tersi).
 *
 * Kişi başı ceza (küçük = iyi), hedefler kişinin çalışabileceği güne göre orantılı:
 *  saat sapması² · hafta sonu / tatil nöbeti sapması² · bayram / resmî tatil nöbeti sapması² (son 12 ayın bayramları da sayılır)
 *  · gece sayısı sapması² · uzun boşluk (birim kuralı) · nöbet aralığının idealden sapması · art arda hafta sonu
 *  · dağıtım seçeneklerine aykırılık · gereksiz bölünmüş 24 saat.
 */
declare(strict_types=1);

/**
 * $P: [anahtar => ['name' => ad, 'days' => [tarih => satır] (önceki ayın son günleri dahil), 'req' => [tarih => tür],
 *                   'auto' => [tarih => 1], 'grp' => grup, 'T' => hedef saat, 'TW' => hedef hafta sonu, 'TH' => hedef bayram,
 *                   'TN' => hedef gece, 'I' => ideal aralık]]  — değişir (days, auto)
 * $o: first, last, cfg (birim kuralları), dist (dağıtım seçenekleri), full (24 saat satırı|null), partD, partN (bölme parçaları|null),
 *     budget (sn), we [tarih => bool], hol [tarih => bool]
 * Dönen: ['moves' => kabul edilen hamle, 'before' => ceza, 'after' => ceza, 'iters' => deneme]
 */
function po_optimize(array &$P, array $o): array
{
    $keys = array_map('strval', array_keys($P));
    if (count($keys) < 2) return ['moves' => 0, 'before' => 0, 'after' => 0, 'iters' => 0];
    $first = $o['first']; $last = $o['last'];
    $cfg = $o['cfg']; $dist = $o['dist'];
    $we = $o['we']; $hol = $o['hol'];
    $maxGap = (int)$cfg['max_gap'];
    $spread = ($dist['spread'] ?? 'normal') !== 'off';
    $optAny = function_exists('sp_opts_any') && sp_opts_any($dist);
    $full = $o['full'] ?? null; $pD = $o['partD'] ?? null; $pN = $o['partN'] ?? null;
    $fullCode = $full['code'] ?? null;
    $partCodes = [];
    if ($full && $pD && $pN) { $partCodes[$pD['code']] = 1; $partCodes[$pN['code']] = 1; }
    $isNight = [];
    $nightOf = function (array $r) use (&$isNight): bool {
        $c = (string)($r['code'] ?? '');
        if (!isset($isNight[$c])) $isNight[$c] = shift_cover($r)['night'] >= 0.5;
        return $isNight[$c];
    };
    $mondayOf = [];
    $wk = function (string $d) use (&$mondayOf): string { return $mondayOf[$d] ??= date('Y-m-d', strtotime($d . ' monday this week')); };

    // Kişinin cezası (tam hesap; ay ~31 gün olduğundan hızlı)
    $cost = function (string $k, array $dd) use (&$P, $first, $last, $we, $hol, $maxGap, $spread, $optAny, $dist, $partCodes, $nightOf, $wk): float {
        $p = $P[$k];
        $H = 0.0; $W = 0; $HO = 0; $N = 0; $S = 0;
        $dates = []; $occ = []; $weeks = [];
        foreach ($dd as $d => $r) {
            $d = (string)$d;
            $occ[] = $d;
            if (($r['kind'] ?? '') !== 'shift') continue;
            $dates[] = $d;
            if ($d < $first || $d > $last) continue;
            $H += (float)($r['hours'] ?? 0);
            if ($we[$d] ?? false) { $W++; $w = (int)date('w', strtotime($d)); if ($w === 0 || $w === 6) $weeks[$wk($d)] = 1; }
            if ($hol[$d] ?? false) $HO++;
            if ($nightOf($r)) $N++;
            if (isset($partCodes[$r['code'] ?? ''])) $S++;
        }
        $c = 4.0 * (($H - $p['T']) / 8) ** 2 + 6.0 * ($W - $p['TW']) ** 2 + 5.0 * ($HO - $p['TH']) ** 2 + 1.5 * ($N - $p['TN']) ** 2 + 0.5 * $S;
        // Uzun boşluk (dolu günler arası; izin / rapor dolu sayılır) ve ay sonuna kalan boşluk
        $n = count($occ);
        for ($i = 1; $i < $n; $i++) {
            if ($occ[$i] < $first) continue;
            $g = sp_diff($occ[$i - 1], $occ[$i]) - 1;
            if ($g > $maxGap) $c += 300.0 * ($g - $maxGap);
        }
        if ($n && $occ[$n - 1] < $last) { $g = sp_diff($occ[$n - 1], $last); if ($g > $maxGap) $c += 300.0 * ($g - $maxGap); }
        if ($spread) {
            $c += 0.6 * sp_pen($dates, $first, $p['I']);
            // Sıkıştırma: ideal aralığı 3+ gün olana gün aşırı, 2+ gün olana ardışık nöbet ayrıca cezalı
            $nd = count($dates);
            for ($i = 1; $i < $nd; $i++) {
                if ($dates[$i] < $first) continue;
                $g = sp_diff($dates[$i - 1], $dates[$i]);
                if ($g <= 2 && $p['I'] >= 3) $c += 12.0;
                if ($g <= 1 && $p['I'] >= 2) $c += 20.0;
            }
        }
        // Art arda iki hafta sonu
        if ($weeks) { $ws = array_keys($weeks); sort($ws); for ($i = 1; $i < count($ws); $i++) if (sp_diff($ws[$i - 1], $ws[$i]) === 7) $c += 3.0; }
        if ($optAny) $c += 40.0 * sp_viol($dd, $first, $dist);
        return $c;
    };
    $ok = function (string $k, array $dd, array $added) use (&$P, $cfg): bool {
        return !$added || swap_check($dd, $added, [], $cfg, $P[$k]['name']) === null;
    };
    $free = function (string $k, string $d) use (&$P): bool { return !isset($P[$k]['days'][$d]) && !isset($P[$k]['req'][$d]); };

    $C = [];
    foreach ($keys as $k) { ksort($P[$k]['days']); $C[$k] = $cost($k, $P[$k]['days']); }
    $total = array_sum($C);
    $before = $total;
    $best = $total;
    $snap = function () use (&$P, $keys) { $s = []; foreach ($keys as $k) $s[$k] = [$P[$k]['days'], $P[$k]['auto']]; return $s; };
    $bestSnap = $snap();
    $byGrp = [];
    foreach ($keys as $k) $byGrp[(string)$P[$k]['grp']][] = $k;
    $budget = (float)($o['budget'] ?? 6.0);
    $t0 = microtime(true);
    $T0 = 4.0; $T1 = 0.03;
    $temp = $T0;
    $moves = 0; $it = 0;
    $lastImp = $t0;
    $set = function (array $dd, string $d, ?array $r): array { if ($r === null) unset($dd[$d]); else { $dd[$d] = $r; ksort($dd); } return $dd; };
    while (true) {
        $it++;
        if (($it & 63) === 0) {
            $el = microtime(true) - $t0;
            if ($el > $budget) break;
            // Bir süredir daha iyisi bulunmuyorsa erken bitir (kullanıcı beklemesin)
            if ($el > 0.6 * $budget && microtime(true) - $lastImp > max(1.2, 0.2 * $budget)) break;
            $temp = $T0 * ($T1 / $T0) ** ($el / $budget);
        }
        $a = $keys[mt_rand(0, count($keys) - 1)];
        if (empty($P[$a]['auto'])) continue;
        $ad = array_keys($P[$a]['auto']);
        $d1 = (string)$ad[mt_rand(0, count($ad) - 1)];
        $r1 = $P[$a]['days'][$d1] ?? null;
        if (!$r1) { unset($P[$a]['auto'][$d1]); continue; }
        $grp = $byGrp[(string)$P[$a]['grp']];
        if (count($grp) < 2) continue;
        $b = $grp[mt_rand(0, count($grp) - 1)];
        if ($b === $a) continue;
        $x = mt_rand(0, 99);
        $na = null; $nb = null; $addA = []; $addB = []; $autoA = null; $autoB = null;
        if ($x < 40) {
            // Devret
            if (!$free($b, $d1)) continue;
            $na = $set($P[$a]['days'], $d1, null); $nb = $set($P[$b]['days'], $d1, $r1); $addB = [$d1];
            $autoA = [$d1 => null]; $autoB = [$d1 => 1];
        } elseif ($x < 75) {
            // Takas: B'nin başka bir otomatik günü
            if (empty($P[$b]['auto'])) continue;
            $bd = array_keys($P[$b]['auto']);
            $d2 = (string)$bd[mt_rand(0, count($bd) - 1)];
            $r2 = $P[$b]['days'][$d2] ?? null;
            if (!$r2 || $d2 === $d1 || !$free($a, $d2) || !$free($b, $d1)) continue;
            $na = $set($set($P[$a]['days'], $d1, null), $d2, $r2); $nb = $set($set($P[$b]['days'], $d2, null), $d1, $r1);
            $addA = [$d2]; $addB = [$d1];
            $autoA = [$d1 => null, $d2 => 1]; $autoB = [$d2 => null, $d1 => 1];
        } elseif ($x < 88) {
            // Aynı gün kod değişimi (A gündüz ↔ B gece gibi)
            $r2 = $P[$b]['days'][$d1] ?? null;
            if (!$r2 || !isset($P[$b]['auto'][$d1]) || ($r2['code'] ?? '') === ($r1['code'] ?? '')) continue;
            $na = $set($P[$a]['days'], $d1, $r2); $nb = $set($P[$b]['days'], $d1, $r1);
            $addA = [$d1]; $addB = [$d1];
            $autoA = []; $autoB = [];
        } else {
            if (!$partCodes) continue;
            $c1 = (string)($r1['code'] ?? '');
            if ($c1 === $fullCode) {
                // 24 saati böl: A bir parçayı tutar, B diğerini alır
                if (!$free($b, $d1)) continue;
                [$keep, $give] = mt_rand(0, 1) ? [$pD, $pN] : [$pN, $pD];
                $na = $set($P[$a]['days'], $d1, $keep); $nb = $set($P[$b]['days'], $d1, $give);
                $addA = [$d1]; $addB = [$d1];
                $autoA = []; $autoB = [$d1 => 1];
            } elseif (isset($partCodes[$c1])) {
                // Birleştir: B'de o günün öbür parçası varsa A 24 saat olur, B boşalır
                $r2 = $P[$b]['days'][$d1] ?? null;
                if (!$r2 || !isset($P[$b]['auto'][$d1]) || !isset($partCodes[$r2['code'] ?? '']) || $r2['code'] === $c1) continue;
                $na = $set($P[$a]['days'], $d1, $full); $nb = $set($P[$b]['days'], $d1, null);
                $addA = [$d1];
                $autoA = []; $autoB = [$d1 => null];
            } else continue;
        }
        $ca = $cost($a, $na); $cb = $cost($b, $nb);
        $delta = $ca + $cb - $C[$a] - $C[$b];
        if ($delta > 0 && mt_rand() / mt_getrandmax() >= exp(-$delta / $temp)) continue;
        if (!$ok($a, $na, $addA) || !$ok($b, $nb, $addB)) continue;
        $P[$a]['days'] = $na; $P[$b]['days'] = $nb;
        foreach ($autoA as $d => $v) { if ($v) $P[$a]['auto'][$d] = 1; else unset($P[$a]['auto'][$d]); }
        foreach ($autoB as $d => $v) { if ($v) $P[$b]['auto'][$d] = 1; else unset($P[$b]['auto'][$d]); }
        $C[$a] = $ca; $C[$b] = $cb;
        $total += $delta;
        $moves++;
        if ($total < $best - 1e-9) { $best = $total; $bestSnap = $snap(); $lastImp = microtime(true); }
    }
    foreach ($bestSnap as $k => [$dd, $au]) { $P[$k]['days'] = $dd; $P[$k]['auto'] = $au; }
    return ['moves' => $moves, 'before' => round($before, 1), 'after' => round($best, 1), 'iters' => $it];
}

/**
 * Kişi başı hedefler: çalışılabilir güne göre orantılı saat, hafta sonu / tatil, bayram ve gece sayısı.
 * $P: po_optimize biçimi (T/TW/TH/TN/I yazılır). $past: [anahtar => ['hol' => n, 'we' => n]] önceki aylar (adalet geçmişi).
 */
function po_targets(array &$P, array $days, array $we, array $hol, array $past = []): void
{
    $first = $days[0]; $last = end($days);
    $tot = ['H' => [], 'W' => [], 'HO' => [], 'N' => []];
    $av = []; $avW = []; $avH = [];
    $sum = ['H' => 0.0, 'W' => 0, 'HO' => 0, 'N' => 0];
    foreach ($P as $k => $p) {
        $a = 0; $aw = 0; $ah = 0;
        foreach ($days as $d) {
            $r = $p['days'][$d] ?? null;
            if (isset($p['req'][$d]) || ($r && ($r['kind'] ?? '') !== 'shift')) continue;
            $a++;
            if ($we[$d]) $aw++;
            if ($hol[$d]) $ah++;
        }
        $av[$k] = $a; $avW[$k] = $aw; $avH[$k] = $ah;
        foreach ($p['days'] as $d => $r) {
            $d = (string)$d;
            if ($d < $first || $d > $last || ($r['kind'] ?? '') !== 'shift') continue;
            $sum['H'] += (float)($r['hours'] ?? 0);
            if ($we[$d]) $sum['W']++;
            if ($hol[$d]) $sum['HO']++;
            if (shift_cover($r)['night'] >= 0.5) $sum['N']++;
        }
    }
    $sa = max(1, array_sum($av)); $sw = max(1, array_sum($avW)); $sh = max(1, array_sum($avH));
    // Bayram adaleti yıl boyunca: geçmişte çok bayram tutan bu ay daha az hedef alır (eksiye düşmez)
    $pastH = 0; foreach ($P as $k => $_) $pastH += (int)($past[$k]['hol'] ?? 0);
    $pastW = 0; foreach ($P as $k => $_) $pastW += (int)($past[$k]['we'] ?? 0);
    $nShifts = 0;
    foreach ($P as $k => $p) {
        $P[$k]['T'] = $sum['H'] * $av[$k] / $sa;
        $P[$k]['TN'] = $sum['N'] * $av[$k] / $sa;
        $th = $sum['HO'] * $avH[$k] / $sh;
        if ($pastH > 0 && $avH[$k] > 0) $th = max(0.0, ($sum['HO'] + $pastH) * $avH[$k] / $sh - (int)($past[$k]['hol'] ?? 0));
        $P[$k]['TH'] = $th;
        $tw = $sum['W'] * $avW[$k] / $sw;
        if ($pastW > 0 && $avW[$k] > 0) $tw = 0.5 * $tw + 0.5 * max(0.0, ($sum['W'] + $pastW) * $avW[$k] / $sw - (int)($past[$k]['we'] ?? 0));
        $P[$k]['TW'] = $tw;
    }
    // Hedef toplamları gerçek toplamlara eşitle (geçmiş düzeltmesi toplamı kaydırmasın)
    foreach (['TH' => 'HO', 'TW' => 'W'] as $tk => $sk) {
        $s = 0.0; foreach ($P as $k => $p) $s += $p[$tk];
        if ($s > 0) foreach ($P as $k => $p) $P[$k][$tk] = $p[$tk] * $sum[$sk] / $s;
    }
    // İdeal aralık: çalışılabilir gün / beklenen nöbet sayısı
    $cnt = 0; $hs = 0.0;
    foreach ($P as $p) foreach ($p['days'] as $d => $r) if ((string)$d >= $first && (string)$d <= $last && ($r['kind'] ?? '') === 'shift') { $cnt++; $hs += (float)($r['hours'] ?? 0); }
    $avg = $cnt ? max(1.0, $hs / $cnt) : 12.0;
    foreach ($P as $k => $p) $P[$k]['I'] = sp_ideal((float)max(1, $av[$k]), $P[$k]['T'], $avg);
}

/**
 * Adalet geçmişi: önceki ayların yayınlanmış listelerinden kişi başı bayram / resmî tatil (son 12 ay) ve
 * hafta sonu nöbeti (son 2 ay). Anahtar swap_key(ad).
 */
function po_history(string $ym): array
{
    $first = $ym . '-01';
    $from12 = date('Y-m-d', strtotime($first . ' -12 month'));
    $from2 = date('Y-m-d', strtotime($first . ' -2 month'));
    $o = [];
    try {
        $hol = [];
        foreach (holidays_between($from12, date('Y-m-d', strtotime($first . ' -1 day'))) as $d => $h) if (!$h['half']) $hol[$d] = 1;
        $rows = all("SELECT s.name, s.date FROM roster_shifts s JOIN rosters r ON r.id = s.roster_id AND r.parsed_file_id = s.file_id WHERE s.kind = 'shift' AND s.date >= ? AND s.date < ?", [$from12, $first]);
        $seen = [];
        foreach ($rows as $x) {
            $k = swap_key((string)$x['name']); $d = (string)$x['date'];
            if (isset($seen[$k . '|' . $d])) continue;
            $seen[$k . '|' . $d] = 1;
            if (isset($hol[$d])) $o[$k]['hol'] = ($o[$k]['hol'] ?? 0) + 1;
            if ($d >= $from2 && day_type($d) === 'weekend') $o[$k]['we'] = ($o[$k]['we'] ?? 0) + 1;
        }
    } catch (Throwable $e) { error_log('[dupcii] çizelge geçmişi: ' . $e->getMessage()); }
    return $o;
}
