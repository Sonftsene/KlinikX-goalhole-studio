<?php
/**
 * NöbetMatik PRO ↔ dupcii hesapla geçiş (5.11.0). Sözleşme: nobetmed-dev/NOBETMATIK-GECIS.md (iki taraf aynı kurallara uyar).
 *
 * Tarayıcı adresi (iki sitede de tek adres):  api.php?action=gecis&op=…
 *   GET  op=basla            bu siteye karşı sitenin hesabıyla gir: state üretilir, kişi karşı sitenin op=izin adresine gider
 *   GET  op=izin&state=…     karşı site bu sitedeki oturumu soruyor: kişi girişliyse (ve bir kez onay verdiyse) tek kullanımlık kodla geri döner
 *   GET  op=don&code&state   karşı siteden dönüş: kod sunucudan sunucuya kimliğe çevrilir
 *   POST op=token|bagla|coz|ping   sunucudan sunucuya (Authorization: Bearer ortak anahtar)
 *
 * Kurallar: hesaplar e-postayla kendiliğinden BİRLEŞTİRİLMEZ; bağ, kişi iki tarafta da girişliyken kurulur ve iki yönlü çalışır.
 * Yetki taşınmaz. Birim ada bakılarak eşlenmez; iki tarafta da yönetici / sorumlu olan kişi bir kez eşler. Şifre gönderilmez.
 * Kayıtlar merkez veritabanında (kişinin birimi girişten önce bilinmez); tek birimli kurulumda özellik kapalıdır.
 */
declare(strict_types=1);

const NMG_V = 1;
const NMG_CODE_TTL = 60;        // geçiş kodu (sn)
const NMG_CODE_AGAIN = 30;      // kullanılmış kod bu süre içinde yinelenirse aynı yanıt (telefon adresi hem tarayıcıda hem yüklü uygulamada açabiliyor; 5.12.3)
const NMG_LINK_TTL = 1800;      // bağlama ekranı ve bağ anahtarı (sn)
const NMG_STATE_TTL = 900;      // karşı sitede giriş yapmak için süre (sn)
const NMG_PEER_DEFAULT = 'https://uzmanhemsire.com.tr/api.php?action=gecis';

function nmg_ensure(): void
{
    static $ok = false;
    if ($ok) return;
    $ok = true;
    $p = merkez();
    $p->exec('CREATE TABLE IF NOT EXISTS nmg_acc (tkey TEXT NOT NULL, uid INTEGER NOT NULL, stamp TEXT NOT NULL, sub TEXT NOT NULL UNIQUE, peer_sub TEXT UNIQUE,
        peer_name TEXT, consent_at TEXT, linked_at TEXT, PRIMARY KEY (tkey, uid))');
    $p->exec('CREATE TABLE IF NOT EXISTS nmg_code (h TEXT PRIMARY KEY, kind TEXT NOT NULL, sub TEXT NOT NULL, data TEXT NOT NULL, exp INTEGER NOT NULL)');
    $p->exec('CREATE TABLE IF NOT EXISTS nmg_unit (peer_unit TEXT PRIMARY KEY, tkey TEXT NOT NULL, peer_name TEXT NOT NULL, peer_hospital TEXT NOT NULL, by_name TEXT NOT NULL, at TEXT NOT NULL)');
    // leads: sistem yöneticisi onayladı, sorumluluk iki tarafta eşlenir (5.13.0)
    if (!in_array('leads', array_column($p->query('PRAGMA table_info(nmg_unit)')->fetchAll(PDO::FETCH_ASSOC), 'name'), true)) { try { $p->exec('ALTER TABLE nmg_unit ADD COLUMN leads INTEGER NOT NULL DEFAULT 0'); } catch (Throwable $e) { /* aynı anda eklendi */ } }
}

/* ---------------- Ayar (sistem yöneticisi) ---------------- */

function nmg_cfg(): array
{
    if (!nm_multi()) return ['on' => false, 'url' => '', 'key' => '', 'who' => 'yonetim'];
    try { $c = json_decode(m_setting('nmg_cfg'), true) ?: []; } catch (Throwable $e) { $c = []; }
    return $c + ['on' => false, 'url' => NMG_PEER_DEFAULT, 'key' => '', 'who' => 'yonetim'];
}
function nmg_on(): bool { $c = nmg_cfg(); return !empty($c['on']) && $c['url'] !== '' && $c['key'] !== ''; }

function nmg_peer(string $op, array $q = []): string
{
    $u = (string)nmg_cfg()['url'];
    return $u . (strpos($u, '?') === false ? '?' : '&') . http_build_query(['op' => $op] + $q);
}

/** Kişi buradan karşıya geçebilir mi: gerçek hesap, modül açık; “yalnız yönetici ve sorumlular” seçiliyse o yetki */
function nmg_can(?array $me): bool
{
    if (!$me || !nmg_on() || !empty($me['sa_virtual']) || !empty($me['view_as'])) return false;
    if (user_perm($me, 'nmgecis') === 'off') return false;
    return nmg_cfg()['who'] === 'herkes' || nmg_is_manager($me);
}
function nmg_is_manager(array $me): bool { return in_array($me['role'] ?? '', ['admin', 'editor'], true) || user_perm($me, 'nobet') === 'manage'; }

/* ---------------- Hesap kaydı ---------------- */

/** Kişinin karşı siteye verilen değişmez numarası (hesap no'su dışarı verilmez) */
function nmg_acc(array $u, bool $make = false): ?array
{
    nmg_ensure();
    $tk = (string)nm_tenant()['tkey']; $uid = (int)$u['id']; $st = (string)$u['created_at'];
    $a = m_one('SELECT * FROM nmg_acc WHERE tkey = ? AND uid = ?', [$tk, $uid]);
    if ($a && $a['stamp'] !== $st) { m_q('DELETE FROM nmg_acc WHERE tkey = ? AND uid = ?', [$tk, $uid]); $a = null; } // numara başka bir hesaba geçmiş
    if (!$a && $make) {
        m_q('INSERT OR IGNORE INTO nmg_acc (tkey, uid, stamp, sub) VALUES (?, ?, ?, ?)', [$tk, $uid, $st, 'd_' . bin2hex(random_bytes(16))]);
        $a = m_one('SELECT * FROM nmg_acc WHERE tkey = ? AND uid = ?', [$tk, $uid]);
    }
    return $a;
}

/** Hesap silinince (api.php) */
function nmg_on_delete(int $uid): void
{
    if (!nm_multi()) return;
    try { nmg_ensure(); m_q('DELETE FROM nmg_acc WHERE tkey = ? AND uid = ?', [(string)nm_tenant()['tkey'], $uid]); } catch (Throwable $e) { error_log('[dupcii] geçiş kaydı: ' . $e->getMessage()); }
}
/** Kişi başka birime taşınınca bağ yeni hesaba geçer (mod_tasima.php) */
function nmg_on_move(string $from, int $uid, string $to, int $newId, string $stamp): void
{
    try { nmg_ensure(); m_q('DELETE FROM nmg_acc WHERE tkey = ? AND uid = ?', [$to, $newId]); m_q('UPDATE nmg_acc SET tkey = ?, uid = ?, stamp = ? WHERE tkey = ? AND uid = ?', [$to, $newId, $stamp, $from, $uid]); }
    catch (Throwable $e) { error_log('[dupcii] geçiş kaydı: ' . $e->getMessage()); }
}

/* ---------------- Tek kullanımlık kodlar ---------------- */

function nmg_code_put(string $kind, string $sub, array $data, int $ttl): string
{
    nmg_ensure();
    m_q('DELETE FROM nmg_code WHERE exp < ?', [time()]);
    $c = bin2hex(random_bytes(32));
    m_q('INSERT INTO nmg_code (h, kind, sub, data, exp) VALUES (?, ?, ?, ?, ?)', [hash('sha256', $c), $kind, $sub, json_encode($data, JSON_UNESCAPED_UNICODE), time() + $ttl]);
    return $c;
}
function nmg_code_take(string $kind, string $code): ?array
{
    if (!preg_match('/^[a-f0-9]{64}$/', $code)) return null;
    nmg_ensure();
    $h = hash('sha256', $code);
    $r = m_one('SELECT * FROM nmg_code WHERE h = ? AND kind = ? AND exp >= ?', [$h, $kind, time()]);
    if ($kind === 'code') { // yalnız ortak anahtarı olan karşı sunucu sorabilir; ömrü 60 sn'yi hiç aşmaz
        if ($r) m_q("UPDATE nmg_code SET kind = 'code2', exp = ? WHERE h = ? AND kind = 'code'", [min((int)$r['exp'], time() + NMG_CODE_AGAIN), $h]);
        return $r ?: m_one("SELECT * FROM nmg_code WHERE h = ? AND kind = 'code2' AND exp >= ?", [$h, time()]);
    }
    if (!$r || m_q('DELETE FROM nmg_code WHERE h = ?', [$h])->rowCount() !== 1) return null; // aynı anda iki istek: yalnız biri
    return $r;
}

/** Karşı siteye verilecek kimlik özeti ve kodu */
function nmg_issue(array $me, array $a, string $to): string
{
    $t = nm_tenant();
    $title = !empty($me['title_id']) ? (string)(val('SELECT name FROM titles WHERE id = ?', [(int)$me['title_id']]) ?? '') : '';
    $d = ['v' => NMG_V, 'iss' => 'dupcii', 'sub' => $a['sub'], 'peer_sub' => $a['peer_sub'], 'name' => (string)$me['name'], 'email' => mb_strtolower((string)$me['email']),
        'email_verified' => empty($me['ev_hash']) || !empty($me['ev_email']), 'email_kanit' => (string)($_SESSION['g_mail'] ?? '') !== '' && $_SESSION['g_mail'] === mb_strtolower((string)$me['email']), 'title' => $title, 'manager' => nmg_is_manager($me),
        'lead_units' => in_array($me['role'], ['admin', 'editor'], true) ? array_column(m_all('SELECT peer_unit FROM nmg_unit WHERE tkey = ? AND leads = 1 ORDER BY at', [(string)$t['tkey']]), 'peer_unit') : [],
        'unit' => ['id' => (string)$t['tkey'], 'name' => (string)$t['name'], 'hospital' => (string)($t['hospital_name'] ?? '')],
        'peer_units' => array_column(m_all('SELECT peer_unit FROM nmg_unit WHERE tkey = ? ORDER BY at', [(string)$t['tkey']]), 'peer_unit'), 'to' => $to];
    return nmg_code_put('code', (string)$a['sub'], $d, NMG_CODE_TTL);
}
function nmg_to(string $to): string { return in_array($to, ['ana', 'liste'], true) ? $to : 'ana'; }

/* ---------------- Sunucudan sunucuya ---------------- */

/** Dönen: [yanıt dizisi | null, hata iletisi] */
function nmg_call(string $op, array $body): array
{
    $GLOBALS['NMG_LAST'] = ['code' => 0, 'kod' => ''];
    $c = nmg_cfg(); $key = nmx_dec((string)$c['key']);
    if ($c['url'] === '' || $key === '') return [null, 'NöbetMatik geçiş ayarı eksik.'];
    if (!function_exists('curl_init')) return [null, 'Sunucuda bağlantı modülü (cURL) yok.'];
    $url = nmg_peer($op);
    [$bad, $ip] = nmx_check_url($url);
    if ($bad) return [null, $bad];
    $u = parse_url($url);
    $port = (int)($u['port'] ?? (($u['scheme'] ?? '') === 'https' ? 443 : 80));
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => json_encode(['v' => NMG_V] + $body, JSON_UNESCAPED_UNICODE), CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 10, CURLOPT_FOLLOWLOCATION => false, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS | CURLPROTO_HTTP,
        CURLOPT_RESOLVE => [strtolower((string)$u['host']) . ':' . $port . ':' . $ip],
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json', 'Authorization: Bearer ' . $key, 'User-Agent: dupcii/' . NM_VERSION, 'Expect:']]);
    $raw = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($raw === false) return [null, 'NöbetMatik’e şu an ulaşılamıyor. Biraz sonra yeniden deneyin.'];
    $j = json_decode((string)$raw, true);
    $GLOBALS['NMG_LAST'] = ['code' => $code, 'kod' => is_array($j) && is_string($j['kod'] ?? null) ? $j['kod'] : ''];
    if ($code === 200 && is_array($j) && !empty($j['ok'])) return [$j, ''];
    if ($code === 401) return [null, 'NöbetMatik ortak anahtarı kabul etmedi.'];
    // 419 / 404: karşı sitede geçiş kurulumu yok; istek genel form korumasına takılıyor
    if (in_array($code, [404, 405, 419], true) && $GLOBALS['NMG_LAST']['kod'] === '') return [null, 'NöbetMatik’te dupcii bağlantısının kurulumu yapılmamış ya da tamamlanmamış (' . $code . '). NöbetMatik yöneticisi kurulumu bitirince yeniden deneyin.'];
    return [null, is_array($j) && is_string($j['error'] ?? null) ? mb_substr($j['error'], 0, 200) : 'NöbetMatik beklenmeyen yanıt verdi (' . $code . ').'];
}

/** api.php?action=gecis */
function a_gecis(): void
{
    header('Cache-Control: no-store');
    header('Referrer-Policy: no-referrer');
    $op = (string)($_GET['op'] ?? '');
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') { nmg_api($op); return; }
    $go = function (string $u): void { header('Location: ' . $u, true, 302); exit; };
    if (!nmg_on()) $go('./#/nmgecis/hata/kapali');
    $g = fn(string $k): string => is_string($_GET[$k] ?? null) ? $_GET[$k] : '';
    if ($op === 'basla') {
        $st = bin2hex(random_bytes(24));
        $_SESSION['nmg_st'] = ['s' => $st, 't' => time(), 'to' => nmg_to($g('to'))];
        $go(nmg_peer('izin', ['state' => $st, 'v' => NMG_V]));
    }
    if ($op === 'izin') {
        $st = $g('state');
        if (!preg_match('/^[A-Za-z0-9_-]{16,128}$/', $st)) $go('./#/nmgecis/hata/gecersiz');
        $me = current_user();
        // Hazırsa (girişli, yetkili, daha önce onaylamış) hiçbir ekran görmeden geri döner
        if (nmg_can($me) && empty($me['must_change']) && !(function_exists('tfa_need') && tfa_need($me)) && ($a = nmg_acc($me)) && $a['consent_at'])
            $go(nmg_peer('don', ['code' => nmg_issue($me, $a, 'ana'), 'state' => $st]));
        $_SESSION['nmg_out'] = ['s' => $st, 't' => time()];
        $go('./#/nmgecis/izin');
    }
    if ($op === 'don') {
        // Aynı dönüş adresi bu oturumda ikinci kez açıldı (yüklü uygulama + tarayıcı, uygulamanın yeniden açılması): kaldığı yerden sürer
        $ch = $g('code') !== '' ? hash('sha256', $g('code')) : '';
        if ($ch !== '' && hash_equals((string)($_SESSION['nmg_done'] ?? ''), $ch)) $go(isset($_SESSION['nmg_in']) ? './#/nmgecis/gir' : './');
        $s = $_SESSION['nmg_st'] ?? null; unset($_SESSION['nmg_st'], $_SESSION['nmg_in']);
        $st = $g('state');
        // Durum anahtarı varsa bu tarayıcının başlattığı olmalı. Hiç yoksa (telefon uygulamasından açılış) geçiş ekranda onaylanır.
        if ($st !== '' && (!is_array($s) || (int)$s['t'] < time() - NMG_STATE_TTL || !hash_equals((string)$s['s'], $st))) $go('./#/nmgecis/hata/sure');
        if ($g('hata') !== '') $go('./#/nmgecis/hata/' . (in_array($g('hata'), ['vazgecti', 'yetki', 'kapali'], true) ? $g('hata') : 'genel'));
        [$r, $e] = nmg_call('token', ['code' => mb_substr($g('code'), 0, 200)]);
        $c = $r ? nmg_claims($r['kimlik'] ?? null) : null;
        // Uygulamadan gelen eski / kullanılmış kod: girişliyse ana sayfa, değilse geçiş bu tarayıcıda kendiliğinden baştan başlar
        if (!$r && $st === '') $go(!empty($_SESSION['uid']) ? './' : 'api.php?action=gecis&op=basla');
        if (!$c) { error_log('[dupcii] NöbetMatik geçişi: ' . ($e ?: 'kimlik yanıtı eksik')); $go('./#/nmgecis/hata/' . ($r ? 'genel' : 'kod')); }
        if ($st !== '' && ($s['to'] ?? 'ana') !== 'ana') $c['to'] = $s['to'];
        $_SESSION['nmg_done'] = $ch;
        $_SESSION['nmg_in'] = ['c' => $c, 't' => time(), 'ask' => $st === ''];
        $go('./#/nmgecis/gir');
    }
    $go('./');
}

/** Karşı taraftan gelen kimlik: yalnız beklenen alanlar, sınırlı uzunlukta */
function nmg_claims($k): ?array
{
    if (!is_array($k) || (int)($k['v'] ?? 0) !== NMG_V || ($k['iss'] ?? '') !== 'nobetmatik') return null;
    $str = fn($v, int $n): string => is_string($v) ? mb_substr(trim(preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $v) ?? ''), 0, $n) : '';
    $id = fn($v): string => is_string($v) && preg_match('/^[A-Za-z0-9_.:-]{1,100}$/', $v) ? $v : '';
    $lt = is_string($k['link_token'] ?? null) && strlen($k['link_token']) <= 200 ? $k['link_token'] : '';
    $o = ['sub' => $id($k['sub'] ?? null), 'peer_sub' => $id($k['peer_sub'] ?? null), 'name' => $str($k['name'] ?? '', 120), 'email' => mb_strtolower($str($k['email'] ?? '', 190)),
        'email_verified' => ($k['email_verified'] ?? false) === true, 'email_kanit' => ($k['email_kanit'] ?? false) === true, 'manager' => ($k['manager'] ?? false) === true, 'title' => $str($k['title'] ?? '', 80),
        'unit' => null, 'to' => nmg_to($str($k['to'] ?? '', 20)), 'link_token' => $lt];
    if (is_array($k['unit'] ?? null) && ($x = $id($k['unit']['id'] ?? null)) !== '') $o['unit'] = ['id' => $x, 'name' => $str($k['unit']['name'] ?? '', 120), 'hospital' => $str($k['unit']['hospital'] ?? '', 160)];
    return strlen($o['sub']) >= 8 && $o['name'] !== '' ? $o : null;
}

/** Sunucu uçları: NöbetMatik sunucusundan gelen istekler */
function nmg_api(string $op): void
{
    header('Content-Type: application/json; charset=utf-8');
    $res = function (int $code, array $b): void { http_response_code($code); echo json_encode($b, JSON_UNESCAPED_UNICODE); exit; };
    $c = nmg_cfg(); $key = $c['key'] !== '' ? nmx_dec((string)$c['key']) : '';
    if ($key === '' || !hash_equals(hash('sha256', $key), hash('sha256', nmx_bearer()))) { usleep(400000); $res(401, ['ok' => false, 'error' => 'Anahtar geçersiz.']); }
    $in = json_decode((string)file_get_contents('php://input', false, null, 0, 20000), true);
    if (!is_array($in)) $res(400, ['ok' => false, 'error' => 'JSON gövde bekleniyor.']);
    if ($op === 'ping') $res(200, ['ok' => true, 'v' => NMG_V, 'site' => 'dupcii', 'acik' => nmg_on()]);
    if (!nmg_on()) $res(503, ['ok' => false, 'error' => 'dupcii’de geçiş kapalı.']);
    $str = fn(string $k): string => is_string($in[$k] ?? null) ? $in[$k] : '';
    if ($op === 'token') {
        $r = nmg_code_take('code', $str('code')) ?? $res(400, ['ok' => false, 'error' => 'Kod geçersiz, kullanılmış ya da süresi dolmuş.']);
        $d = json_decode((string)$r['data'], true);
        $d['link_token'] = nmg_code_put('link', (string)$r['sub'], [], NMG_LINK_TTL);
        $res(200, ['ok' => true, 'kimlik' => $d]);
    }
    nmg_ensure();
    if ($op === 'bagla') {
        $ps = $str('sub');
        if (!preg_match('/^[A-Za-z0-9_.:-]{8,100}$/', $ps)) $res(400, ['ok' => false, 'error' => 'sub eksik ya da biçimi hatalı.']);
        $r = nmg_code_take('link', $str('link_token')) ?? $res(400, ['ok' => false, 'error' => 'Bağ anahtarı geçersiz ya da süresi dolmuş.']);
        $a = m_one('SELECT * FROM nmg_acc WHERE sub = ?', [(string)$r['sub']]) ?? $res(404, ['ok' => false, 'error' => 'dupcii hesabı bulunamadı.']);
        nmg_bind($a, $ps, mb_substr($str('name'), 0, 120));
        $res(200, ['ok' => true]);
    }
    if ($op === 'coz') { // sub: bağını kaldıran NöbetMatik hesabı
        m_q('UPDATE nmg_acc SET peer_sub = NULL, peer_name = NULL, linked_at = NULL, consent_at = NULL WHERE peer_sub = ?', [$str('sub')]);
        $res(200, ['ok' => true]);
    }
    $res(404, ['ok' => false, 'error' => 'Bilinmeyen işlem.']);
}

/** Bire bir bağ: karşı hesap başka bir dupcii hesabındaysa oradan kalkar */
function nmg_bind(array $a, string $peerSub, string $peerName): void
{
    m_q('UPDATE nmg_acc SET peer_sub = NULL, peer_name = NULL, linked_at = NULL WHERE peer_sub = ? AND sub <> ?', [$peerSub, $a['sub']]);
    m_q('UPDATE nmg_acc SET peer_sub = ?, peer_name = ?, linked_at = ?, consent_at = COALESCE(consent_at, ?) WHERE sub = ?', [$peerSub, $peerName, now(), now(), $a['sub']]);
}

/* ---------------- Ekran uçları ---------------- */

function nmg_in(): array
{
    $x = $_SESSION['nmg_in'] ?? null;
    if (!is_array($x) || (int)$x['t'] < time() - NMG_LINK_TTL) { unset($_SESSION['nmg_in']); fail('Geçişin süresi doldu. NöbetMatik’ten yeniden deneyin.', 410); }
    if (!nmg_on()) fail('NöbetMatik geçişi şu an kapalı.', 403);
    return $x;
}
/** Bağ ancak iki taraf da aynı bağı söylüyorsa geçerlidir (birinde kaldırıldıysa yeniden bağlanır) */
function nmg_linked(array $c): ?array
{
    nmg_ensure();
    $a = m_one('SELECT * FROM nmg_acc WHERE peer_sub = ?', [$c['sub']]);
    return $a && $c['peer_sub'] !== '' && hash_equals((string)$a['sub'], $c['peer_sub']) ? $a : null;
}
function nmg_unit_of(array $c): ?array
{
    if (!$c['unit']) return null;
    nmg_ensure();
    $k = m_val('SELECT tkey FROM nmg_unit WHERE peer_unit = ?', [$c['unit']['id']]);
    return $k ? nm_tenant_by_key((string)$k) : null;
}
/** nm_route_tenant: bu isteğin birimi, veritabanı açılmadan önce */
function nmg_route(string $action): ?array
{
    $x = $_SESSION['nmg_in'] ?? null;
    if (!is_array($x)) return null;
    if ($action === 'nmg.join') return nmg_unit_of($x['c']);
    if ($action === 'nmg.fast') { $f = nmg_fast($x['c']); return $f ? nm_tenant_by_key($f['tkey']) : null; }
    $a = nmg_linked($x['c']);
    return $a ? nm_tenant_by_key((string)$a['tkey']) : null;
}

/** NöbetMatik'ten gelen kişi: bağlıysa oturum açılır, değilse ne yapılacağı döner */
function a_nmg_in(): void
{
    $x = nmg_in(); $c = $x['c'];
    $a = nmg_linked($c);
    if ($a) {
        $u = (string)$a['tkey'] === (string)nm_tenant()['tkey'] ? one('SELECT * FROM users WHERE id = ?', [(int)$a['uid']]) : null;
        if (!$u || (string)$u['created_at'] !== (string)$a['stamp']) { m_q('DELETE FROM nmg_acc WHERE sub = ?', [$a['sub']]); $a = null; }
    }
    if ($a) {
        if ($u['status'] === 'pending') { unset($_SESSION['nmg_in']); out(['state' => 'pending']); }
        if ($u['status'] !== 'active') { unset($_SESSION['nmg_in']); fail('dupcii hesabınız etkin değil. Birim yöneticinizle görüşün.', 403); }
        if (user_perm($u, 'nmgecis') === 'off') { unset($_SESSION['nmg_in']); fail('NöbetMatik geçişi biriminizde kapalı. dupcii’ye e-posta ve şifrenizle girebilirsiniz.', 403); }
        $same = (int)($_SESSION['uid'] ?? 0) === (int)$u['id'] && (string)($_SESSION['t'] ?? '') === (string)$a['tkey'];
        $other = !$same && (!empty($_SESSION['uid']) || !empty($_SESSION['sa_in']));
        if (($other || (!$same && !empty($x['ask']))) && !b('ok')) out(['state' => 'ask', 'name' => $u['name'], 'unit' => (string)nm_tenant()['name'], 'other' => $other]);
        // Kişinin birimi, geldiği servisin eşlendiği birimden farklıysa söylenir (başka birime sokulmaz)
        $m = nmg_unit_of($c);
        $o = ['state' => 'in', 'to' => $c['to'], 'note' => $m && (string)$m['tkey'] !== (string)$a['tkey'] ? $c['unit']['name'] . ' servisi dupcii’de ' . $m['name'] . ' birimine bağlı; sizin hesabınız ' . nm_tenant()['name'] . ' biriminde.' : ''];
        unset($_SESSION['nmg_in']);
        if (!$same) {
            if (function_exists('tfa_login_gate')) tfa_login_gate($u, 'NöbetMatik');
            login_user($u, ['via' => 'NöbetMatik']);
            audit($u, 'login', 'NöbetMatik hesabıyla giriş');
        }
        out($o + ['map' => nmg_map_offer($c, $u)]);
    }
    // Durum anahtarı olmadan gelen kod yalnız bağlı hesabı açar; bağlama, bu tarayıcıda baştan başlatılır (başkasının koduyla hesap bağlatılamasın)
    if (!empty($x['ask'])) { unset($_SESSION['nmg_in']); out(['state' => 'restart']); }
    $me = current_user();
    $real = $me && empty($me['sa_virtual']) && empty($me['view_as']);
    $m = nmg_unit_of($c);
    $f = $me ? null : nmg_fast($c);
    out(['state' => 'link', 'fast' => $f ? ['kind' => $f['kind'], 'unit' => $f['unit'], 'proof' => $c['email_kanit']] : null, 'peer' => ['name' => $c['name'], 'email' => $c['email'], 'unit' => $c['unit']],
        'me' => $real ? ['name' => $me['name'], 'email' => $me['email'], 'unit' => (string)nm_tenant()['name']] : null, 'blocked' => $me && !$real,
        'unit' => $m ? ['name' => $m['name'], 'hospital' => (string)($m['hospital_name'] ?? '')] : null,
        'join' => !$me && $m && $c['email_verified'] && filter_var($c['email'], FILTER_VALIDATE_EMAIL) && ($c['manager'] || nmg_cfg()['who'] === 'herkes'), 'apply' => function_exists('ap_open') && ap_open()]);
}

/**
 * Aynı e-postayla kısa yol (5.13.0): dupcii hesabı varsa bağlama, yoksa (sistem yöneticisinin onayladığı eşlemede) sorumlu hesabı açma.
 * Tek başına e-posta eşitliği yetmez: kutunun bu kişide olduğu kanıtlanır (NöbetMatik'in kesin kanıtı ya da e-postaya giden kod).
 */
function nmg_fast(array $c): ?array
{
    if (!filter_var($c['email'], FILTER_VALIDATE_EMAIL) || !($c['manager'] || nmg_cfg()['who'] === 'herkes')) return null;
    if ($t = nm_dir_find($c['email'])) {
        if (nm_tenant_frozen($t) || !($p = nm_tenant_peek($t))) return null;
        $st = $p->prepare('SELECT id, status FROM users WHERE email = ?'); $st->execute([$c['email']]); $u = $st->fetch();
        if (!$u || $u['status'] !== 'active') return null;
        $o = m_val('SELECT peer_sub FROM nmg_acc WHERE tkey = ? AND uid = ?', [(string)$t['tkey'], (int)$u['id']]);
        return $o && $o !== $c['sub'] ? null : ['kind' => 'link', 'tkey' => (string)$t['tkey'], 'unit' => (string)$t['name']];
    }
    $m = $c['manager'] ? nmg_unit_of($c) : null;
    return $m && !nm_tenant_frozen($m) && (int)m_val('SELECT leads FROM nmg_unit WHERE peer_unit = ?', [$c['unit']['id']]) ? ['kind' => 'lead', 'tkey' => (string)$m['tkey'], 'unit' => (string)$m['name']] : null;
}
/** Kutuya 6 haneli kod */
function a_nmg_mail(): void
{
    $x = nmg_in(); $c = $x['c'];
    if (!empty($x['ask']) || !nmg_fast($c)) fail('Bu geçişte kısa yol kullanılamaz.', 409);
    ap_ensure();
    ap_hit('nmg:' . hash('sha256', $c['email']), 5, 3600, 'Bu e-postaya çok fazla kod gönderildi. Bir saat sonra yeniden deneyin.');
    $kod = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    if (!ap_mail([['name' => $c['name'], 'email' => $c['email']]], 'dupcii doğrulama kodunuz', 'Doğrulama kodunuz: ' . $kod, ['NöbetMatik hesabınızı dupcii hesabınıza bağlamak için bu kodu girin. Kod 10 dakika geçerlidir.', 'Siz istemediyseniz bu e-postayı dikkate almayın.'])) fail('Doğrulama e-postası gönderilemedi. dupcii’ye şifrenizle girip bağlayın.', 503);
    $_SESSION['nmg_kod'] = ['e' => $c['email'], 'h' => hash('sha256', $c['email'] . '|' . $kod), 't' => time(), 'n' => 0];
    out(['sent' => true]);
}
function a_nmg_fast(): void
{
    $x = nmg_in(); $c = $x['c'];
    if (!empty($x['ask'])) fail('Geçişi NöbetMatik’ten yeniden başlatın.', 409);
    if (!empty($_SESSION['uid']) || !empty($_SESSION['sa_in'])) fail('Bu tarayıcıda açık bir dupcii hesabı var. Onu bağlayabilirsiniz.', 409);
    $f = nmg_fast($c);
    if (!$f || $f['tkey'] !== (string)nm_tenant()['tkey']) fail('Bu geçişte kısa yol kullanılamaz. dupcii’ye giriş yapıp bağlayın.', 409);
    if (!nm_mod_on('nmgecis')) fail('NöbetMatik geçişi bu birimde kapalı.', 403);
    if (!$c['email_kanit']) {
        $k = $_SESSION['nmg_kod'] ?? null;
        if (!is_array($k) || $k['e'] !== $c['email'] || $k['t'] < time() - 600 || $k['n'] >= 5) fail('Kodun süresi doldu. Yeni kod isteyin.', 410);
        if (!hash_equals($k['h'], hash('sha256', $c['email'] . '|' . preg_replace('/\D/', '', s('code', 12))))) { $_SESSION['nmg_kod']['n']++; fail('Kod hatalı.', 400); }
    }
    if ($f['kind'] === 'link') {
        $u = one("SELECT * FROM users WHERE email = ? AND status = 'active'", [$c['email']]) ?? fail('Hesap bulunamadı.', 404);
        if (user_perm($u, 'nmgecis') === 'off') fail('NöbetMatik geçişi biriminizde kapalı.', 403);
    } else {
        if (nm_dir_find($c['email']) || one('SELECT id FROM users WHERE email = ?', [$c['email']])) fail('Bu e-postayla bir dupcii hesabı zaten var.', 409);
        $tid = null;
        foreach (all('SELECT id, name FROM titles') as $t) if ($c['title'] !== '' && tr_lower((string)$t['name']) === tr_lower($c['title'])) { $tid = (int)$t['id']; break; }
        q('INSERT INTO users (name, email, title_id, role, status, created_at, notify_mode) VALUES (?, ?, ?, ?, ?, ?, ?)', [$c['name'], $c['email'], $tid, 'editor', 'active', now(), setting('default_notify_mode', 'instant')]);
        $u = one('SELECT * FROM users WHERE id = ?', [insert_id()]);
        nm_dir_put($c['email']);
        audit(['id' => null, 'name' => 'Sistem'], 'user.create', $u['name'], 'Sorumlu (sistem yöneticisinin onayladığı NöbetMatik eşlemesinden)');
    }
    $a = nmg_acc($u, true);
    [$r, $e] = nmg_call('bagla', ['link_token' => $c['link_token'], 'sub' => $a['sub'], 'name' => (string)$u['name']]);
    if (!$r) fail('Bağlantı kurulamadı: ' . $e, 502);
    nmg_bind($a, $c['sub'], $c['name']);
    audit($u, 'settings.save', 'NöbetMatik hesabı', 'bağlandı: ' . $c['name'] . ($c['email_kanit'] ? '' : ' (e-posta koduyla)'));
    unset($_SESSION['nmg_in'], $_SESSION['nmg_kod']);
    if (function_exists('tfa_login_gate')) tfa_login_gate($u, 'NöbetMatik');
    login_user($u, ['via' => 'NöbetMatik']);
    audit($u, 'login', 'NöbetMatik hesabıyla giriş');
    out(['state' => 'in', 'to' => $c['to'], 'map' => null]);
}

/** Servis ↔ birim eşlemesi önerilsin mi: iki tarafta da yönetici / sorumlu ve servis henüz eşlenmemiş */
function nmg_map_offer(array $c, array $u): ?array
{
    if (!$c['unit'] || !$c['manager'] || !in_array($u['role'], ['admin', 'editor'], true)) return null;
    if (m_val('SELECT 1 FROM nmg_unit WHERE peer_unit = ?', [$c['unit']['id']])) return null;
    $no = $_SESSION['nmg_nomap'] ?? [];
    if (in_array($c['unit']['id'], $no, true)) return null;
    $_SESSION['nmg_map'] = $c['unit'] + ['uid' => (int)$u['id'], 't' => time()];
    return $c['unit'] + ['here' => (string)nm_tenant()['name'], 'here_hospital' => (string)(nm_tenant()['hospital_name'] ?? '')];
}
function a_nmg_map(): void
{
    $me = need_user();
    $m = $_SESSION['nmg_map'] ?? null; unset($_SESSION['nmg_map']);
    if (!is_array($m) || (int)$m['uid'] !== (int)$me['id'] || (int)$m['t'] < time() - NMG_LINK_TTL || !in_array($me['role'], ['admin', 'editor'], true)) fail('Eşlemenin süresi doldu. Bir sonraki geçişte yeniden sorulur.', 410);
    if (!b('ok')) { $_SESSION['nmg_nomap'][] = $m['id']; out(); }
    nmg_ensure();
    if (m_q('INSERT OR IGNORE INTO nmg_unit (peer_unit, tkey, peer_name, peer_hospital, by_name, at) VALUES (?, ?, ?, ?, ?, ?)', [$m['id'], (string)nm_tenant()['tkey'], $m['name'], $m['hospital'], $me['name'], now()])->rowCount() !== 1)
        fail('Bu servis bu arada başka bir birimle eşlendi.', 409);
    audit($me, 'settings.save', 'NöbetMatik birim eşlemesi', trim($m['hospital'] . ' · ' . $m['name'], ' ·'));
    out();
}

/** Girişli dupcii hesabını gelen NöbetMatik hesabına bağla */
function a_nmg_link(): void
{
    $me = need_user();
    if (!empty($me['sa_virtual']) || !empty($me['view_as'])) fail('Bağlama kişinin kendi hesabıyla yapılır.', 403);
    if (user_perm($me, 'nmgecis') === 'off') fail('NöbetMatik geçişi biriminizde kapalı.', 403);
    $x = nmg_in(); $c = $x['c'];
    if (!empty($x['ask'])) fail('Geçişi NöbetMatik’ten yeniden başlatın.', 409);
    $a = nmg_acc($me, true);
    if ($a['peer_sub'] && $a['peer_sub'] !== $c['sub']) fail('Bu dupcii hesabı başka bir NöbetMatik hesabına (' . ($a['peer_name'] ?: '?') . ') bağlı. Önce Hesabım › Güvenlik’ten o bağı kaldırın.', 409);
    if (nmg_linked($c) && $a['peer_sub'] !== $c['sub']) fail('Bu NöbetMatik hesabı başka bir dupcii hesabına bağlı. Önce o hesabın Hesabım › Güvenlik bölümünden bağı kaldırın.', 409);
    [$r, $e] = nmg_call('bagla', ['link_token' => $c['link_token'], 'sub' => $a['sub'], 'name' => (string)$me['name']]);
    if (!$r) fail('Bağlantı kurulamadı: ' . $e, 502);
    nmg_bind($a, $c['sub'], $c['name']);
    audit($me, 'settings.save', 'NöbetMatik hesabı', 'bağlandı: ' . $c['name']);
    unset($_SESSION['nmg_in']);
    out(['state' => 'in', 'to' => $c['to'], 'map' => nmg_map_offer($c, $me)]);
}

/** dupcii hesabı yok, birim eşli: tek onayla üyelik isteği (her zaman yönetici onayına düşer) */
function a_nmg_join(): void
{
    $x = nmg_in(); $c = $x['c'];
    if (!empty($x['ask'])) fail('Geçişi NöbetMatik’ten yeniden başlatın.', 409);
    $m = nmg_unit_of($c);
    if (!empty($_SESSION['uid']) || !empty($_SESSION['sa_in'])) fail('Bu tarayıcıda açık bir dupcii hesabı var. Onu bağlayabilirsiniz.', 409);
    if (!$m || (string)$m['tkey'] !== (string)nm_tenant()['tkey']) fail('Birim bulunamadı.', 404);
    if (!$c['email_verified'] || !filter_var($c['email'], FILTER_VALIDATE_EMAIL)) fail('NöbetMatik e-postanız doğrulanmamış. dupcii’ye kayıt olup hesabınızı bağlayın.', 403);
    if (!nm_mod_on('nmgecis') || !($c['manager'] || nmg_cfg()['who'] === 'herkes')) fail('Bu yolla üyelik şu an kapalı.', 403);
    if (setting('registration', 'approval') === 'closed') fail('Bu birim yeni üye kaydına kapalı. Yöneticinizden davet isteyin.', 403);
    if (nm_dir_find($c['email']) || one('SELECT id FROM users WHERE email = ?', [$c['email']])) fail('Bu e-postayla bir dupcii hesabınız zaten var. “Giriş yapıp bağla” deyin.', 409);
    $ip = client_ip();
    if ((int)val('SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND at > ?', ['reg:' . $ip, time() - 3600]) >= 20) fail('Çok fazla kayıt denemesi. Lütfen bir saat sonra tekrar deneyin.', 429);
    q('INSERT INTO login_attempts (ip, email, at) VALUES (?, ?, ?)', ['reg:' . $ip, 'reg:', time()]);
    $tid = null;
    foreach (all('SELECT id, name FROM titles') as $t) if ($c['title'] !== '' && tr_lower((string)$t['name']) === tr_lower($c['title'])) { $tid = (int)$t['id']; break; }
    q('INSERT INTO users (name, email, title_id, role, status, created_at, notify_mode) VALUES (?, ?, ?, ?, ?, ?, ?)', [$c['name'], $c['email'], $tid, 'member', 'pending', now(), setting('default_notify_mode', 'instant')]);
    $u = one('SELECT * FROM users WHERE id = ?', [insert_id()]);
    nm_dir_put($c['email']);
    $a = nmg_acc($u, true);
    [$r, $e] = nmg_call('bagla', ['link_token' => $c['link_token'], 'sub' => $a['sub'], 'name' => (string)$u['name']]);
    if ($r) nmg_bind($a, $c['sub'], $c['name']); // olmazsa hesap yine açılır; sonraki geçişte bağlanır
    else error_log('[dupcii] NöbetMatik bağı: ' . $e);
    audit(['id' => (int)$u['id'], 'name' => $u['name']], 'user.register', $u['name'], 'NöbetMatik hesabıyla');
    notify_pending_user(['name' => $u['name'], 'email' => $u['email']]);
    unset($_SESSION['nmg_in']);
    out(['state' => 'pending']);
}

/** Karşı siteye geç: adres döner. app = telefona yüklü uygulama (tarayıcı oturumu ortak değil): kod baştan verilir, karşıda onaylanır */
function a_nmg_go(): void
{
    $me = need_user();
    if (!nmg_can($me)) fail('NöbetMatik geçişi hesabınıza açık değil.', 403);
    $a = nmg_acc($me, true);
    if (!$a['consent_at']) {
        if (!b('ok')) out(['ask' => true, 'name' => $me['name'], 'email' => $me['email'], 'unit' => (string)nm_tenant()['name'], 'host' => (string)parse_url((string)nmg_cfg()['url'], PHP_URL_HOST)]);
        m_q('UPDATE nmg_acc SET consent_at = ? WHERE sub = ?', [now(), $a['sub']]);
        audit($me, 'settings.save', 'NöbetMatik geçişi', 'Ad, e-posta, unvan ve birim bilgisinin paylaşılması onaylandı');
    }
    $to = nmg_to(s('to', 20));
    out(['url' => b('app') ? nmg_peer('don', ['code' => nmg_issue($me, $a, $to)]) : nmg_peer('basla', ['to' => $to])]);
}

/** NöbetMatik bu oturumu sordu (op=izin): onay ekranı */
function a_nmg_izin(): void
{
    $x = $_SESSION['nmg_out'] ?? null;
    if (!is_array($x) || (int)$x['t'] < time() - NMG_STATE_TTL || !nmg_on()) { unset($_SESSION['nmg_out']); fail('Geçişin süresi doldu. NöbetMatik’ten yeniden deneyin.', 410); }
    $back = function (array $q) use ($x): void { unset($_SESSION['nmg_out']); out(['url' => nmg_peer('don', $q + ['state' => $x['s']])]); };
    if (b('no')) $back(['hata' => 'vazgecti']);
    $me = need_user();
    if (!nmg_can($me)) $back(['hata' => 'yetki']);
    $a = nmg_acc($me, true);
    if (!$a['consent_at']) {
        if (!b('ok')) out(['ask' => true, 'name' => $me['name'], 'email' => $me['email'], 'unit' => (string)nm_tenant()['name'], 'host' => (string)parse_url((string)nmg_cfg()['url'], PHP_URL_HOST)]);
        m_q('UPDATE nmg_acc SET consent_at = ? WHERE sub = ?', [now(), $a['sub']]);
        audit($me, 'settings.save', 'NöbetMatik geçişi', 'Ad, e-posta, unvan ve birim bilgisinin paylaşılması onaylandı');
    }
    $back(['code' => nmg_issue($me, $a, 'ana')]);
}

function a_nmg_me(): void
{
    $me = need_user();
    $a = nmg_on() && empty($me['sa_virtual']) ? nmg_acc($me) : null;
    out(['on' => nmg_can($me), 'linked' => $a && $a['peer_sub'] ? ['name' => $a['peer_name'], 'at' => $a['linked_at']] : null, 'consent' => (bool)($a['consent_at'] ?? null)]);
}
function a_nmg_unlink(): void
{
    $me = need_user();
    if (!empty($me['sa_virtual']) || !($a = nmg_acc($me))) fail('Bağlı NöbetMatik hesabı yok.', 404);
    m_q('UPDATE nmg_acc SET peer_sub = NULL, peer_name = NULL, linked_at = NULL, consent_at = NULL WHERE sub = ?', [$a['sub']]);
    nmg_call('coz', ['sub' => $a['sub']]); // ulaşmasa da bağ geçersizdir: iki taraf aynı bağı söylemeli
    audit($me, 'settings.save', 'NöbetMatik hesabı', 'bağ kaldırıldı');
    out();
}

/* ---------------- Sistem yöneticisi ---------------- */

function a_sa_nmg(): void
{
    global $IN;
    $sa = need_sa();
    nmg_ensure();
    $c = nmg_cfg(); $new = null; $test = null;
    $do = s('do', 20);
    if ($do === 'save') {
        $url = rtrim(s('url', 300), '&?');
        if (!preg_match('#^https?://[^\s"\'<>\#]+$#', $url)) fail('NöbetMatik geçiş adresini girin (https://…).');
        [$bad] = nmx_check_url($url);
        if ($bad) fail($bad);
        if (b('on') && $c['key'] === '') fail('Önce ortak anahtarı oluşturun.');
        $c = ['on' => b('on'), 'url' => $url, 'who' => s('who', 10) === 'herkes' ? 'herkes' : 'yonetim'] + $c;
    } elseif ($do === 'key') {
        $new = 'gcs_' . bin2hex(random_bytes(24));
        $c['key'] = nmx_enc($new);
    } elseif ($do === 'test') {
        [$r, $e] = nmg_call('ping', []);
        $ok = $r && (int)($r['v'] ?? 0) === NMG_V && ($r['site'] ?? '') === 'nobetmatik';
        $test = ['ok' => $ok, 'message' => $ok ? (!empty($r['acik']) ? 'NöbetMatik yanıt verdi, geçiş iki tarafta da hazır.' : 'NöbetMatik yanıt verdi ama orada geçiş kapalı.') : ($e ?: 'Adresteki site NöbetMatik geçiş yanıtı vermedi.')];
    } elseif ($do === 'unit.del') {
        m_q('DELETE FROM nmg_unit WHERE peer_unit = ?', [s('id', 100)]);
    }
    if (in_array($do, ['save', 'key'], true)) m_q('INSERT OR REPLACE INTO m_settings (k, v) VALUES (?, ?)', ['nmg_cfg', json_encode($c, JSON_UNESCAPED_UNICODE)]);
    if (in_array($do, ['save', 'key', 'unit.del'], true)) sa_audit($sa, 'nmg.cfg', 'NöbetMatik geçişi', $do === 'key' ? 'ortak anahtar yenilendi' : ($do === 'save' ? ($c['on'] ? 'açık' : 'kapalı') . ' · ' . $c['who'] : 'birim eşlemesi silindi'));
    $units = m_all('SELECT u.peer_unit AS id, u.peer_name, u.peer_hospital, u.by_name, u.at, t.name AS unit, h.name AS hospital FROM nmg_unit u LEFT JOIN tenants t ON t.tkey = u.tkey LEFT JOIN hospitals h ON h.id = t.hospital_id ORDER BY u.at DESC LIMIT 500');
    out(['on' => !empty($c['on']), 'url' => $c['url'], 'who' => $c['who'], 'has_key' => $c['key'] !== '', 'new_key' => $new, 'test' => $test, 'units' => $units,
        'linked' => (int)m_val('SELECT COUNT(*) FROM nmg_acc WHERE peer_sub IS NOT NULL'), 'mine' => (m_setting('site_url') ?: request_base_url()) . 'api.php?action=gecis']);
}

$GLOBALS['NM_GET']['gecis'] = 'a_gecis';
$GLOBALS['NM_BOOT'][] = fn(array $me): array => ['nmg' => nmg_can($me)];

return [
    'nmg.in' => 'a_nmg_in',
    'nmg.link' => 'a_nmg_link',
    'nmg.join' => 'a_nmg_join',
    'nmg.mail' => 'a_nmg_mail',
    'nmg.fast' => 'a_nmg_fast',
    'nmg.map' => 'a_nmg_map',
    'nmg.go' => 'a_nmg_go',
    'nmg.izin' => 'a_nmg_izin',
    'nmg.me' => 'a_nmg_me',
    'nmg.unlink' => 'a_nmg_unlink',
    'sa.nmg' => 'a_sa_nmg',
];
