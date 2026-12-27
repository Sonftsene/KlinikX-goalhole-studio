<?php
/**
 * dupcii — eski ana sayfa varsayılanı (4.50.0 öncesi kayıt). Yalnız okunur: ortak düzen (inc/mod_duzen.php) hiç kaydedilmediyse kullanılır.
 */
declare(strict_types=1);

function home_default_get(): ?array
{
    $j = json_decode((string)setting('home_default', ''), true);
    return is_array($j) ? $j : null;
}

$GLOBALS['NM_BOOT'][] = fn(array $me): array => ['home_default' => nm_multi() ? null : home_default_get()];

return [];
