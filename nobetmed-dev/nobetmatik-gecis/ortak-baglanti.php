<?php
/**
 * dupcii ortak işlemlerinin NöbetMatik'e bağlandığı yerler. BU DOSYA ÖRNEKTİR (deneme-site.php'ye göre yazıldı):
 * işlevlerin yalnız İÇİNİ NöbetMatik'in koduna göre yazın; adları, parametreleri ve dönüş biçimleri aynı kalsın.
 */
declare(strict_types=1);

/** Etkin servislerin hepsi. id: gecis-baglanti.php'deki unit.id ile aynı metin. sorumlular: servisi yöneten etkin kişiler (sistem yöneticisi hariç) */
function ort_servisler(): array
{
    $o = [];
    foreach (deneme_veri()['servis'] as $s) {
        $k = [];
        foreach (deneme_veri()['uye'] as $u) if ($u[2] && in_array($s['id'], $u[3], true)) $k[] = ['name' => $u[0], 'email' => $u[1]];
        $o[] = $s + ['sorumlular' => $k];
    }
    return $o;
}

/** Yeni servis aç (hastane yoksa o da açılır; aynı adlı hastane varsa o kullanılır). Dönen: servis numarası */
function ort_servis_ac(string $ad, string $hastane): string
{
    $id = 's' . bin2hex(random_bytes(4));
    deneme_yaz(function (array $v) use ($id, $ad, $hastane): array { $v['servis'][$id] = ['id' => $id, 'name' => $ad, 'hospital' => $hastane]; return $v; });
    return $id;
}

/**
 * Kişiyi bu servisin sorumlusu yap. E-posta kayıtlıysa o hesaba yalnız BU servisin sorumluluğu eklenir (sistem yöneticiliği asla verilmez);
 * değilse yeni hesap açılır (rastgele şifre). $davet doğruysa kişiye şifre belirleme / davet e-postası gönderilir. Dönen: kişi numarası
 */
function ort_sorumlu_ekle(string $servis, string $ad, string $eposta, string $unvan, bool $davet): string
{
    $id = ort_eposta_bul($eposta) ?? 'm' . bin2hex(random_bytes(4));
    deneme_yaz(function (array $v) use ($id, $servis, $ad, $eposta): array {
        $u = $v['uye'][$id] ?? [$ad, $eposta, true, []];
        $u[2] = true; $u[3] = array_values(array_unique(array_merge($u[3], [$servis])));
        $v['uye'][$id] = $u;
        return $v;
    });
    if ($davet) ort_eposta_gonder($eposta, 'NöbetMatik daveti', 'Servisinizin sorumlusu olarak eklendiniz.');
    return $id;
}

/** Bu e-postayla kayıtlı ETKİN kişi (tam eşleşme, büyük/küçük harf ayrımsız) ya da null. Sistem yöneticisi hesabı için null döndürün */
function ort_eposta_bul(string $eposta): ?string
{
    foreach (deneme_veri()['uye'] as $id => $u) if (mb_strtolower($u[1]) === mb_strtolower($eposta)) return (string)$id;
    return null;
}

/** Bu kişi e-posta kutusunun kendisinde olduğunu GERÇEKTEN kanıtladı mı (Google ile giriş, doğrulama bağlantısı)? Emin değilseniz false */
function ort_eposta_kanitli(string $id): bool { return $id === 'm7'; }

/** Düz metin e-posta gönder. Gönderilemezse false */
function ort_eposta_gonder(string $eposta, string $konu, string $metin): bool
{
    return (bool)file_put_contents(deneme_klasor() . '/posta.txt', $eposta . ' | ' . $konu . ' | ' . str_replace("\n", ' ', $metin) . "\n", FILE_APPEND);
}

/** NöbetMatik'te bu servis ve ay için elle / otomatik hazırlanmış çizelge var mı? (dupcii sessizce üstüne geçmesin diye) */
function ort_ay_dolu(string $servis, string $ym): bool { return is_file(deneme_klasor() . '/dolu-' . $servis . '-' . $ym); }

/** dupcii'den bu ayın listesi geldi, değişti ya da kaldırıldı: önbellek temizleme gibi işler. Kendi çizelgenizi SİLMEYİN. Boş kalabilir */
function ort_liste_geldi(string $servis, string $ym): void {}
