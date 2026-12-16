<?php
/**
 * Resmî tatillerin otomatik hesabı (5.9.13).
 *  - Sabit günler: 2429 sayılı Kanun (1 Ocak, 23 Nisan, 1 Mayıs, 19 Mayıs, 15 Temmuz, 30 Ağustos, 28 Ekim yarım gün, 29 Ekim).
 *  - Ramazan ve Kurban bayramları: Diyanet'in uyguladığı Uluslararası Hicri Takvim Birliği Kongresi (İstanbul 2016) ölçütü.
 *    Kavuşum (yeni ay) anından sonraki akşam, dünyanın herhangi bir yerinde 00:00 UTC'den önce güneş batarken Ay–Güneş açısı
 *    en az 8°, Ay'ın ufuktan yüksekliği en az 5° ise yeni ay ertesi gün başlar. İstisna: koşul yalnız Amerika kıtasında
 *    00:00 UTC'den sonra sağlanıyorsa, kavuşum Yeni Zelanda'da imsaktan önce olduysa yine ertesi gün başlar.
 *    Gök konumları Meeus "Astronomical Algorithms" (kavuşum: bölüm 49, Ay: bölüm 47 kısaltılmış, Güneş: bölüm 25).
 *  - Diyanet'in yayımladığı tarihlerle (2017–2030) bire bir aynı çıktığı denetlendi; yönetici yine de her tarihi düzeltebilir.
 */
declare(strict_types=1);

const HOL_FIXED = [
    '01-01' => ['Yılbaşı', 0], '04-23' => ['Ulusal Egemenlik ve Çocuk Bayramı', 0], '05-01' => ['Emek ve Dayanışma Günü', 0],
    '05-19' => ['Atatürk’ü Anma, Gençlik ve Spor Bayramı', 0], '07-15' => ['Demokrasi ve Millî Birlik Günü', 0],
    '08-30' => ['Zafer Bayramı', 0], '10-28' => ['Cumhuriyet Bayramı arifesi', 1], '10-29' => ['Cumhuriyet Bayramı', 0],
];

/** Julian gün (UT) → Unix zaman damgası ve tersi */
function hc_jd2ts(float $jd): int { return (int)round(($jd - 2440587.5) * 86400); }
function hc_ts2jd(float $ts): float { return $ts / 86400 + 2440587.5; }
function hc_n360(float $x): float { $x = fmod($x, 360.0); return $x < 0 ? $x + 360 : $x; }

/** k. yeni ay (kavuşum) anı, JDE (Meeus 49) */
function hc_new_moon(float $k): float
{
    $T = $k / 1236.85;
    $jde = 2451550.09766 + 29.530588861 * $k + 0.00015437 * $T * $T - 0.00000015 * $T ** 3 + 0.00000000073 * $T ** 4;
    $E = 1 - 0.002516 * $T - 0.0000074 * $T * $T;
    $M = deg2rad(hc_n360(2.5534 + 29.10535670 * $k - 0.0000014 * $T * $T));
    $Mp = deg2rad(hc_n360(201.5643 + 385.81693528 * $k + 0.0107582 * $T * $T + 0.00001238 * $T ** 3));
    $F = deg2rad(hc_n360(160.7108 + 390.67050284 * $k - 0.0016118 * $T * $T - 0.00000227 * $T ** 3));
    $Om = deg2rad(hc_n360(124.7746 - 1.56375588 * $k + 0.0020672 * $T * $T));
    $c = -0.40720 * sin($Mp) + 0.17241 * $E * sin($M) + 0.01608 * sin(2 * $Mp) + 0.01039 * sin(2 * $F) + 0.00739 * $E * sin($Mp - $M)
        - 0.00514 * $E * sin($Mp + $M) + 0.00208 * $E * $E * sin(2 * $M) - 0.00111 * sin($Mp - 2 * $F) - 0.00057 * sin($Mp + 2 * $F)
        + 0.00056 * $E * sin(2 * $Mp + $M) - 0.00042 * sin(3 * $Mp) + 0.00042 * $E * sin($M + 2 * $F) + 0.00038 * $E * sin($M - 2 * $F)
        - 0.00024 * $E * sin(2 * $Mp - $M) - 0.00017 * sin($Om) - 0.00007 * sin($Mp + 2 * $M) + 0.00004 * sin(2 * $Mp - 2 * $F)
        + 0.00004 * sin(3 * $M) + 0.00003 * sin($Mp + $M - 2 * $F) + 0.00003 * sin(2 * $Mp + 2 * $F) - 0.00003 * sin($Mp + $M + 2 * $F)
        + 0.00003 * sin($Mp - $M + 2 * $F) - 0.00002 * sin($Mp - $M - 2 * $F) - 0.00002 * sin(3 * $Mp + $M) + 0.00002 * sin(4 * $Mp);
    $A = [299.77 + 0.107408 * $k - 0.009173 * $T * $T, 251.88 + 0.016321 * $k, 251.83 + 26.651886 * $k, 349.42 + 36.412478 * $k, 84.66 + 18.206239 * $k,
        141.74 + 53.303771 * $k, 207.14 + 2.453732 * $k, 154.84 + 7.306860 * $k, 34.52 + 27.261239 * $k, 207.19 + 0.121824 * $k, 291.34 + 1.844379 * $k,
        161.72 + 24.198154 * $k, 239.56 + 25.513099 * $k, 331.55 + 3.592518 * $k];
    $Ac = [0.000325, 0.000165, 0.000164, 0.000126, 0.000110, 0.000062, 0.000060, 0.000056, 0.000047, 0.000042, 0.000040, 0.000037, 0.000035, 0.000023];
    $add = 0.0;
    foreach ($A as $i => $a) $add += $Ac[$i] * sin(deg2rad(hc_n360($a)));
    return $jde + $c + $add;
}

/** Güneş: görünen ekliptik boylamı (derece), uzaklık önemsiz */
function hc_sun(float $jd): array
{
    $T = ($jd - 2451545.0) / 36525;
    $L0 = hc_n360(280.46646 + 36000.76983 * $T + 0.0003032 * $T * $T);
    $M = deg2rad(hc_n360(357.52911 + 35999.05029 * $T - 0.0001537 * $T * $T));
    $C = (1.914602 - 0.004817 * $T - 0.000014 * $T * $T) * sin($M) + (0.019993 - 0.000101 * $T) * sin(2 * $M) + 0.000289 * sin(3 * $M);
    $om = deg2rad(125.04 - 1934.136 * $T);
    $lam = $L0 + $C - 0.00569 - 0.00478 * sin($om);
    return ['lon' => hc_n360($lam), 'lat' => 0.0, 'T' => $T];
}

/** Ay: görünen ekliptik boylamı / enlemi (derece) ve yer merkezli uzaklığı (km) — Meeus 47, başlıca terimler */
function hc_moon(float $jd): array
{
    $T = ($jd - 2451545.0) / 36525;
    $Lp = hc_n360(218.3164477 + 481267.88123421 * $T - 0.0015786 * $T * $T);
    $D = deg2rad(hc_n360(297.8501921 + 445267.1114034 * $T - 0.0018819 * $T * $T));
    $M = deg2rad(hc_n360(357.5291092 + 35999.0502909 * $T - 0.0001536 * $T * $T));
    $Mp = deg2rad(hc_n360(134.9633964 + 477198.8675055 * $T + 0.0087414 * $T * $T));
    $F = deg2rad(hc_n360(93.2720950 + 483202.0175233 * $T - 0.0036539 * $T * $T));
    $E = 1 - 0.002516 * $T - 0.0000074 * $T * $T;
    // [D, M, M', F, Σl (1e-6 °), Σr (1e-3 km)]
    static $LR = [[0,0,1,0,6288774,-20905355],[2,0,-1,0,1274027,-3699111],[2,0,0,0,658314,-2955968],[0,0,2,0,213618,-569925],[0,1,0,0,-185116,48888],
        [0,0,0,2,-114332,-3149],[2,0,-2,0,58793,246158],[2,-1,-1,0,57066,-152138],[2,0,1,0,53322,-170733],[2,-1,0,0,45758,-204586],[0,1,-1,0,-40923,-129620],
        [1,0,0,0,-34720,108743],[0,1,1,0,-30383,104755],[2,0,0,-2,15327,10321],[0,0,1,2,-12528,0],[0,0,1,-2,10980,79661],[4,0,-1,0,10675,-34782],
        [0,0,3,0,10034,-23210],[4,0,-2,0,8548,-21636],[2,1,-1,0,-7888,24208],[2,1,0,0,-6766,30824],[1,0,-1,0,-5163,-8379],[1,1,0,0,4987,-16675],
        [2,-1,1,0,4036,-12831],[2,0,2,0,3994,-10445],[4,0,0,0,3861,-11650],[2,0,-3,0,3665,14403],[0,1,-2,0,-2689,-7003],[2,0,-1,2,-2602,0],
        [2,-1,-2,0,2390,10056],[1,0,1,0,-2348,6322],[2,-2,0,0,2236,-9884],[0,1,2,0,-2120,5751],[0,2,0,0,-2069,0],[2,-2,-1,0,2048,-4950],
        [2,0,1,-2,-1773,4130],[2,0,0,2,-1595,0],[4,-1,-1,0,1215,-3958],[0,0,2,2,-1110,0],[3,0,-1,0,-892,3258],[2,1,1,0,-810,2616],
        [4,-1,-2,0,759,-1897],[0,2,-1,0,-713,-2117],[2,2,-1,0,-700,2354],[2,1,-2,0,691,0],[2,-1,0,-2,596,0],[4,0,1,0,549,-1423],
        [0,0,4,0,537,-1117],[4,-1,0,0,520,-1571],[1,0,-2,0,-487,-1739],[2,1,0,-2,-399,0],[0,0,2,-2,-381,-4421],[1,1,1,0,351,0],
        [3,0,-2,0,-340,0],[4,0,-3,0,330,0],[2,-1,2,0,327,0],[0,2,1,0,-323,1165],[1,1,-1,0,299,0],[2,0,3,0,294,0],[2,0,-1,-2,0,8752]];
    static $B = [[0,0,0,1,5128122],[0,0,1,1,280602],[0,0,1,-1,277693],[2,0,0,-1,173237],[2,0,-1,1,55413],[2,0,-1,-1,46271],[2,0,0,1,32573],
        [0,0,2,1,17198],[2,0,1,-1,9266],[0,0,2,-1,8822],[2,-1,0,-1,8216],[2,0,-2,-1,4324],[2,0,1,1,4200],[2,1,0,-1,-3359],[2,-1,-1,1,2463],
        [2,-1,0,1,2211],[2,-1,-1,-1,2065],[0,1,-1,-1,-1870],[4,0,-1,-1,1828],[0,1,0,1,-1794],[0,0,0,3,-1749],[0,1,-1,1,-1565],[1,0,0,1,-1491],
        [0,1,1,1,-1475],[0,1,1,-1,-1410],[0,1,0,-1,-1344],[1,0,0,-1,-1335],[0,0,3,1,1107],[4,0,0,-1,1021],[4,0,-1,1,833]];
    $sl = 0.0; $sr = 0.0; $sb = 0.0;
    foreach ($LR as [$d, $m, $mp, $f, $l, $r]) {
        $arg = $d * $D + $m * $M + $mp * $Mp + $f * $F;
        $e = abs($m) === 1 ? $E : (abs($m) === 2 ? $E * $E : 1.0);
        $sl += $l * $e * sin($arg);
        $sr += $r * $e * cos($arg);
    }
    foreach ($B as [$d, $m, $mp, $f, $b]) {
        $e = abs($m) === 1 ? $E : (abs($m) === 2 ? $E * $E : 1.0);
        $sb += $b * $e * sin($d * $D + $m * $M + $mp * $Mp + $f * $F);
    }
    $A1 = deg2rad(hc_n360(119.75 + 131.849 * $T)); $A2 = deg2rad(hc_n360(53.09 + 479264.290 * $T)); $A3 = deg2rad(hc_n360(313.45 + 481266.484 * $T));
    $Lr = deg2rad($Lp);
    $sl += 3958 * sin($A1) + 1962 * sin($Lr - $F) + 318 * sin($A2);
    $sb += -2235 * sin($Lr) + 382 * sin($A3) + 175 * sin($A1 - $F) + 175 * sin($A1 + $F) + 127 * sin($Lr - $Mp) - 115 * sin($Lr + $Mp);
    $om = deg2rad(125.04 - 1934.136 * $T);
    $lon = $Lp + $sl / 1e6 - 0.00478 * sin($om); // boylamda nütasyon (yaklaşık)
    return ['lon' => hc_n360($lon), 'lat' => $sb / 1e6, 'dist' => 385000.56 + $sr / 1000, 'T' => $T];
}

/** Ekliptik → ekvatoral (sağ açıklık, dik açıklık; derece) */
function hc_eq(float $lon, float $lat, float $T): array
{
    $eps = deg2rad(23.4392911 - 0.0130042 * $T);
    $l = deg2rad($lon); $b = deg2rad($lat);
    $ra = atan2(sin($l) * cos($eps) - tan($b) * sin($eps), cos($l));
    $dec = asin(sin($b) * cos($eps) + cos($b) * sin($eps) * sin($l));
    return [hc_n360(rad2deg($ra)), rad2deg($dec)];
}

/** Greenwich ortalama yıldız zamanı (derece) */
function hc_gmst(float $jd): float
{
    $T = ($jd - 2451545.0) / 36525;
    return hc_n360(280.46061837 + 360.98564736629 * ($jd - 2451545.0) + 0.000387933 * $T * $T);
}

/** Yükseklik (derece): ekvatoral koordinatlar, yer, an */
function hc_alt(float $ra, float $dec, float $lat, float $lon, float $jd): float
{
    $H = deg2rad(hc_n360(hc_gmst($jd) + $lon - $ra));
    $p = deg2rad($lat); $d = deg2rad($dec);
    return rad2deg(asin(sin($p) * sin($d) + cos($p) * cos($d) * cos($H)));
}

/**
 * Yerel tarihin (UTC tarih + boylam) gün batımı, JD. $jd0 = o tarihin 00:00 UTC'si. Güneş merkezi −0,833°.
 * Kutup gecesi / gündüzünde null.
 */
function hc_sunset(float $jd0, float $lat, float $lon): ?float
{
    $t = $jd0 + 0.5 - $lon / 360; // yerel öğle (yaklaşık)
    for ($i = 0; $i < 3; $i++) {
        $s = hc_sun($t);
        [$ra, $dec] = hc_eq($s['lon'], 0.0, $s['T']);
        $noon = $jd0 + 0.5 - $lon / 360 - (hc_n360(hc_gmst($jd0 + 0.5 - $lon / 360) + $lon - $ra + 180) - 180) / 360.98564736629;
        $cosH = (sin(deg2rad(-0.833)) - sin(deg2rad($lat)) * sin(deg2rad($dec))) / (cos(deg2rad($lat)) * cos(deg2rad($dec)));
        if ($cosH < -1 || $cosH > 1) return null;
        $set = $noon + rad2deg(acos($cosH)) / 360.98564736629;
        if (abs($set - $t) < 1e-5) return $set;
        $t = $set;
    }
    return $t;
}

/** Gün batımında Ay: [uzanım (°), yer yüzeyinden yükseklik (°)] */
function hc_moon_at(float $jd, float $lat, float $lon): array
{
    $m = hc_moon($jd);
    $s = hc_sun($jd);
    $lb = deg2rad($m['lat']); $dl = deg2rad($m['lon'] - $s['lon']);
    $elong = rad2deg(acos(max(-1.0, min(1.0, cos($lb) * cos($dl)))));
    [$ra, $dec] = hc_eq($m['lon'], $m['lat'], $m['T']);
    $alt = hc_alt($ra, $dec, $lat, $lon, $jd);
    $par = rad2deg(asin(6378.14 / $m['dist']));
    return [$elong, $alt - $par * cos(deg2rad($alt))];
}

/**
 * Kavuşumdan sonra yeni ayın ilk günü (Y-m-d). $conj: kavuşum JD (UT).
 * Kavuşumun olduğu UTC gününden başlayarak her akşam İstanbul 2016 ölçütüyle denenir.
 */
function hc_month_start(float $conj): string
{
    $jd0 = floor($conj - 0.5) + 0.5; // kavuşum gününün 00:00 UTC'si
    for ($day = 0; $day < 3; $day++) {
        $d0 = $jd0 + $day;
        $ok = false; $amer = false;
        for ($lat = -60; $lat <= 60 && !$ok; $lat += 4) {
            for ($lon = -180; $lon < 180; $lon += 4) {
                $set = hc_sunset($d0, (float)$lat, (float)$lon);
                if ($set === null || $set < $conj) continue;
                [$el, $alt] = hc_moon_at($set, (float)$lat, (float)$lon);
                if ($el < 8 || $alt < 5) continue;
                if ($set < $d0 + 1) { $ok = true; break; }
                // 00:00 UTC'den sonra: yalnız Amerika anakarası (istisna)
                if ($lon <= -30 && $lon >= -170) $amer = true;
            }
        }
        if (!$ok && $amer) {
            // Kavuşum Yeni Zelanda'da (Wellington ~ −41°, 175°) imsaktan önce mi: güneş −18°'ye yükselmeden
            $fajr = hc_fajr_nz($d0 + 1);
            if ($conj < $fajr) $ok = true;
        }
        if ($ok) return gmdate('Y-m-d', hc_jd2ts($d0 + 1));
    }
    return gmdate('Y-m-d', hc_jd2ts($jd0 + 3));
}

/** Yeni Zelanda'da (Wellington) $jd0 UTC gününe denk gelen yerel sabahın imsak vakti (güneş −18°) — JD */
function hc_fajr_nz(float $jd0): float
{
    $lat = -41.29; $lon = 174.78;
    // Yerel tarih jd0 gününün sabahı: yerel öğle ≈ jd0 + 0.5 − lon/360 (önceki UTC gününün 12:20'si sonrası)
    $noon = $jd0 + 0.5 - $lon / 360;
    $s = hc_sun($noon);
    [, $dec] = hc_eq($s['lon'], 0.0, $s['T']);
    $cosH = (sin(deg2rad(-18)) - sin(deg2rad($lat)) * sin(deg2rad($dec))) / (cos(deg2rad($lat)) * cos(deg2rad($dec)));
    $H = rad2deg(acos(max(-1.0, min(1.0, $cosH))));
    return $noon - $H / 360.98564736629;
}

/** Hicri ay başlangıcı: verilen Miladi tarihe en yakın kavuşumdan hesaplanır */
function hc_conj_near(string $ymd): float
{
    $jd = hc_ts2jd((float)strtotime($ymd . ' 12:00:00 UTC'));
    $k = round(($jd - 2451550.09766) / 29.530588861);
    $best = null;
    foreach ([$k - 1, $k, $k + 1] as $kk) { $c = hc_new_moon($kk); if ($best === null || abs($c - $jd) < abs($best - $jd)) $best = $c; }
    // JDE → UT (ΔT ≈ 70 sn; yaklaşık)
    return $best - 70 / 86400;
}

/** Tablolu (aritmetik) Hicri takvimle yaklaşık Miladi tarih — yalnız doğru kavuşumu bulmak için */
function hc_hijri_approx(int $hy, int $hm, int $hd): string
{
    $jd = $hd + (int)ceil(29.5 * ($hm - 1)) + ($hy - 1) * 354 + intdiv(3 + 11 * $hy, 30) + 1948439.5 - 1;
    return gmdate('Y-m-d', hc_jd2ts($jd));
}

/**
 * Yılın bayramları: [['first' => Y-m-d (1. gün), 'days' => 3|4, 'name']]
 */
function hc_religious(int $y): array
{
    $out = [];
    // Bu Miladi yıla düşen Hicri yıl(lar)
    $hy0 = (int)floor(($y - 622) * 33 / 32);
    foreach ([$hy0 - 1, $hy0, $hy0 + 1] as $hy) {
        foreach ([[10, 'Ramazan Bayramı', 3, 0], [12, 'Kurban Bayramı', 4, 9]] as [$hm, $name, $days, $off]) {
            $approx = hc_hijri_approx($hy, $hm, 1);
            $start = hc_month_start(hc_conj_near(date('Y-m-d', strtotime($approx . ' -1 day'))));
            $first = date('Y-m-d', strtotime($start . " +$off day"));
            if ((int)substr($first, 0, 4) === $y) $out[$first] = ['first' => $first, 'days' => $days, 'name' => $name];
        }
    }
    ksort($out);
    return array_values($out);
}

/** Yılın bütün resmî tatilleri: [Y-m-d => ['name', 'half']] */
function hc_year(int $y): array
{
    $o = [];
    foreach (HOL_FIXED as $md => [$n, $half]) {
        if ($md === '07-15' && $y < 2017) continue;
        $o["$y-$md"] = ['name' => $n, 'half' => $half];
    }
    foreach (hc_religious($y) as $r) {
        $o[date('Y-m-d', strtotime($r['first'] . ' -1 day'))] = ['name' => $r['name'] . ' arifesi', 'half' => 1];
        for ($i = 0; $i < $r['days']; $i++) $o[date('Y-m-d', strtotime($r['first'] . " +$i day"))] = ['name' => $r['name'] . ' ' . ($i + 1) . '. gün', 'half' => 0];
    }
    ksort($o);
    return $o;
}
