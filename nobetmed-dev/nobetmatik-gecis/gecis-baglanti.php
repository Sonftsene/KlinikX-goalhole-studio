<?php
/**
 * NöbetMatik'e bağlanan yerler. BU DOSYA ÖRNEKTİR: aşağıdaki işlevlerin içi, sahte üyeli küçük bir deneme sitesine göre yazılmıştır.
 * NöbetMatik'te her işlevin yalnız içini kendi oturum, üye ve servis kodunuza bağlayın; adları ve dönüş biçimleri aynı kalsın.
 */
declare(strict_types=1);

/** Geçiş tablolarının duracağı veritabanı bağlantısı (NöbetMatik'in kendi PDO bağlantısı) */
function gc_db(): PDO
{
    static $db = null;
    if (!$db) {
        $db = new PDO('sqlite:' . deneme_klasor() . '/deneme.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        $db->exec('PRAGMA busy_timeout = 5000');
    }
    return $db;
}

/**
 * acik: geçiş açık mı · adres: bu sitenin geçiş adresi · karsi_adres: dupcii geçiş adresi · anahtar: ortak anahtar · kim: 'yonetim' | 'herkes'
 * Anahtar kaynak koda / depoya yazılmaz; yönetim ayarında ya da sunucudaki gizli yapılandırmada durur.
 */
function gc_ayar(): array { return deneme_ayar(); }

/** Girişli kişi ya da null. Alanlar: id, created_at (hesabın açılış anı), name, email, email_verified, title, manager (yönetici / sorumlu mu), unit: seçili servis {id, name, hospital} | null */
function gc_kullanici(): ?array { return isset($_SESSION['uye']) ? gc_kullanici_bul((string)$_SESSION['uye']) : null; }

/** Etkin üyeyi numarasıyla bul (askıya alınmış / silinmişse null) */
function gc_kullanici_bul(string $id): ?array { return deneme_uye($id); }

/** Kişinin NöbetMatik'te zaten erişebildiği servislerin numaraları */
function gc_servisleri(string $id): array { return array_column(deneme_servisler($id), 'id'); }

/**
 * Bu kişi için oturum aç (normal girişteki işlevin aynısı: oturum numarası yenilenir, giriş günlüğü yazılır).
 * $servis doluysa o servis seçili açılır. İki adımlı doğrulama açıksa burada kod ekranına yönlendirip exit yapın.
 */
function gc_oturum_ac(string $id, ?string $servis): void
{
    $gelen = $_SESSION['gc_csrf'] ?? null;
    session_regenerate_id(true);
    $_SESSION = ['uye' => $id, 'gc_csrf' => $gelen];
    if ($servis !== null) $_SESSION['servis'] = $servis;
}

/** Giriş sayfası; giriş bitince $don adresine dönmeli (yalnız kendi sitenizin adresini kabul edin) */
function gc_giris_adresi(string $don): string { return '/giris?don=' . rawurlencode($don); }
/** Kayıt sayfası (aynı biçimde geri döner) ya da null */
function gc_kayit_adresi(string $don): ?string { return null; }
/** Geçiş bitince açılacak sayfa: 'ana' | 'liste' (nöbet listesi) */
function gc_ana_adres(string $hedef): string { return $hedef === 'liste' ? '/liste' : '/'; }

/** Kısa ekran (onay, bağlama, hata). $icerik güvenli HTML; NöbetMatik'in kendi sayfa kalıbıyla çizin */
function gc_sayfa(string $baslik, string $icerik): void
{
    header('Content-Type: text/html; charset=utf-8');
    echo '<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' . $baslik . '</title>'
        . '<style>body{font:16px system-ui;max-width:420px;margin:40px auto;padding:0 20px;color:#0f1b21}h1{font-size:22px}button,.birincil{display:block;box-sizing:border-box;width:100%;padding:12px;border:0;border-radius:10px;background:#1f6feb;color:#fff;font:inherit;text-align:center;text-decoration:none;margin-top:10px}.ikincil{background:#e8edf2;color:#0f1b21}</style>'
        . '<h1>' . $baslik . '</h1>' . $icerik;
}
