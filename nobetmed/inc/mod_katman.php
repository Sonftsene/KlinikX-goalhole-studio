<?php
/**
 * Sistem yöneticisi: birim ayarı katmanları ve birimler arası geçiş (4.62.0). Çekirdek: inc/katman.php
 *  sa.cfg.state  — bulunduğu birimin / şablonun kapsamı, grupların bu kapsamdaki ve devralınan durumu
 *  sa.cfg.apply  — seçilen grupları bu kapsamın değerleriyle kaydet, kilitle / kilidi aç, katmanı kaldır; birimlere yaz
 *  sa.cfg.units  — birim seçici (hastaneler, birimler, şablonlar)
 */
declare(strict_types=1);

/** Sistem yöneticisi bir birimin / şablonun içinde mi: kapsam [scope, sid, ad] */
function kt_scope(): array
{
    need_sa();
    if (empty($_SESSION['sa_in'])) fail('Önce bir birime ya da şablona girin.', 400);
    $t = nm_tenant();
    if (($t['tpl'] ?? '') === 'g') return ['g', 0, 'Tüm birimler', $t];
    if (($t['tpl'] ?? '') === 'h') return ['h', (int)$t['hospital_id'], (string)$t['hospital_name'] . ' (tüm birimleri)', $t];
    return ['t', (int)$t['id'], (string)$t['name'], $t];
}

function a_sa_cfg_state(): void
{
    [$sc, $sid, $label, $t] = kt_scope();
    $eff = nm_cfg_effective($t);
    $mine = [];
    foreach (m_all('SELECT * FROM cfg_layer WHERE scope = ? AND sid = ?', [$sc, $sid]) as $r) $mine[$r['grp']] = $r;
    $groups = [];
    foreach (nm_cfg_groups() as $k => [$name, $desc]) {
        $m = $mine[$k] ?? null;
        $e = $eff[$k] ?? null;
        $groups[] = ['key' => $k, 'name' => $name, 'desc' => $desc,
            'set' => (bool)$m, 'locked' => $m ? (int)$m['locked'] === 1 : false, 'updated_at' => $m['updated_at'] ?? null, 'by' => $m['by_name'] ?? null,
            'inherited' => $e && !$m ? ['from' => $e['by'], 'locked' => $e['locked']] : null,
            'targets' => count(array_filter(nm_cfg_targets($sc, $sid, $k), fn($x) => (int)$x['id'] > 0))];
    }
    out(['scope' => $sc, 'label' => $label, 'tpl' => $sc !== 't', 'groups' => $groups] + kt_diff($sc, $t));
}

/**
 * Ayar ayar durum (5.12.0): birimde own = ortak ayardan farklı olanlar, common = ortak ayar tanımlı mı;
 * şablonda diff = {anahtar: [farklı değeri olan birimler]}
 */
function kt_diff(string $sc, array $t): array
{
    $keys = array_keys(nm_cfg_keymap());
    if ($sc === 't') {
        $c = nm_cfg_common($t);
        if ($c === null) return ['common' => false, 'own' => []];
        $me = nm_cfg_read(db());
        return ['common' => true, 'own' => array_values(array_filter($keys, fn($k) => nm_cfg_norm($k, $me[$k] ?? null) !== nm_cfg_norm($k, $c[$k] ?? null)))];
    }
    $me = nm_cfg_read(db());
    $o = [];
    foreach (nm_cfg_scope_units($t) as $u) {
        if ((int)$u['id'] <= 0 || !($pdo = nm_tenant_peek($u))) continue;
        try { $x = nm_cfg_read($pdo); } catch (Throwable $e) { continue; }
        foreach ($keys as $k) if (nm_cfg_norm($k, $x[$k] ?? null) !== nm_cfg_norm($k, $me[$k] ?? null)) $o[$k][] = $u['name'];
    }
    return ['diff' => (object)$o];
}

/** Bir ayar grubunu bu kapsamda kilitle / aç (değerlere dokunmaz) */
function a_sa_cfg_lock(): void
{
    $sa = need_sa();
    [$sc, $sid, $label] = kt_scope();
    $g = s('grp', 20);
    if (!isset(nm_cfg_groups()[$g])) fail('Ayar grubu bulunamadı.', 404);
    $r = m_one('SELECT data FROM cfg_layer WHERE scope = ? AND sid = ? AND grp = ?', [$sc, $sid, $g]);
    nm_cfg_layer_put($sc, $sid, $g, $r ? (json_decode((string)$r['data'], true) ?: []) : [], b('on') ? 1 : 0, (string)$sa['name']);
    sa_audit($sa, 'cfg.lock', $label, nm_cfg_groups()[$g][0] . (b('on') ? ': kilitlendi' : ': kilit açıldı'));
    out(['ok' => true]);
}

/** Seçilen ayarları istek listesinden süz */
function kt_keys(): array
{
    global $IN;
    $k = array_values(array_intersect(array_filter((array)($IN['keys'] ?? []), 'is_string'), array_keys(nm_cfg_keymap())));
    if (!$k) fail('Ayar bulunamadı. Sayfayı yenileyin.', 404);
    return $k;
}

/** Birim: seçilen ayarlar ortak değere döner */
function a_sa_cfg_reset(): void
{
    $sa = need_sa();
    [$sc, , $label, $t] = kt_scope();
    if ($sc !== 't') fail('Bu işlem yalnız tek birim için yapılır.');
    $keys = kt_keys();
    $c = nm_cfg_common($t);
    if ($c === null) fail('Henüz ortak ayar yok.');
    $data = [];
    foreach ($keys as $k) $data[$k] = $c[$k] ?? null;
    $marka = false;
    foreach ($keys as $k) if (nm_cfg_keymap()[$k] === 'marka') $marka = true;
    if ($marka) foreach (['zzsh' . (int)$t['hospital_id'], 'zzsg'] as $tk) { $x = nm_cfg_tpl_tenant($tk); if ($x && nm_tenant_peek($x)) { kt_copy_brand($x, $t, $data); break; } }
    nm_cfg_write(db(), $data);
    // Eski “bu birimde sabitle” kaydı bu ayarları artık tutmaz
    foreach (m_all("SELECT grp, data, locked FROM cfg_layer WHERE scope = 't' AND sid = ?", [(int)$t['id']]) as $r) {
        $d = json_decode((string)$r['data'], true) ?: [];
        if (array_intersect_key($d, $data)) nm_cfg_layer_put('t', (int)$t['id'], (string)$r['grp'], array_diff_key($d, $data), (int)$r['locked'], (string)$sa['name']);
    }
    setting('', '', true);
    $names = array_values(array_unique(array_map(fn($k) => nm_cfg_groups()[nm_cfg_keymap()[$k]][0], $keys)));
    audit(['id' => null, 'name' => 'Sistem yöneticisi (' . $sa['name'] . ')'], 'settings.save', 'Ortak ayara döndü', implode(', ', $names));
    sa_audit($sa, 'cfg.reset', $label, implode(', ', $names));
    out(['ok' => true]);
}
function kt_copy_brand(array $from, array $to, array $data): void
{
    $a = nm_upload_dir($from) . '/brand'; $b = nm_upload_dir($to) . '/brand';
    if (!is_dir($b)) @mkdir($b, 0775, true);
    foreach ($data as $k => $v) { $f = basename((string)$v); if (strncmp($k, 'brand_', 6) === 0 && $f !== '' && is_file($a . '/' . $f) && !is_file($b . '/' . $f)) @copy($a . '/' . $f, $b . '/' . $f); }
}

/** Şablon: kendi ayarını koruyan birimlere de uygula */
function a_sa_cfg_force(): void
{
    need_sa();
    [$sc] = kt_scope();
    if ($sc === 't') fail('Önce kapsam olarak tüm birimleri ya da bir hastaneyi seçin.');
    $me = nm_cfg_read(db());
    $ch = [];
    foreach (kt_keys() as $k) $ch[$k] = [$me[$k] ?? null, $me[$k] ?? null];
    out(['ortak' => nm_cfg_push($ch, [], true)]);
}

/* ---------------- Bir birimin ayarlarını diğer birimlere uygula (5.16.0) ----------------
 * Kaynak birimin seçilen ayar grupları ortak ayara (tüm birimler / hastane) ya da yalnız seçilen birimlere yazılır.
 * Kişiler, listeler, E-Tablolar / NöbetMatik bağlantıları, birim adı, logo ve e-posta sunucusu hiç kopyalanmaz.
 */
const KT_COPY = ['kurallar', 'kodlar', 'bildirim', 'genel', 'adlar', 'gorunurluk'];

function a_sa_cfg_copy(): void
{
    $sa = need_sa();
    unset($GLOBALS['NM_CFG_WATCH']); // birimlere yazmayı bu işlem kendisi yapar
    global $IN;
    $all = nm_tenants();
    $src = null;
    foreach ($all as $t) if ((int)$t['id'] === (int)(i('from') ?? 0)) $src = $t;
    $sp = $src ? nm_tenant_peek($src) : null;
    if (!$sp) fail('Kaynak birim bulunamadı ya da henüz hiç açılmadı.', 404);
    $grps = array_values(array_intersect(array_filter((array)($IN['groups'] ?? []), 'is_string'), array_merge(KT_COPY, ['moduller'])));
    if (!$grps) fail('En az bir ayar grubu seçin.');
    $to = s('to', 4); $hid = (int)(i('hid') ?? 0);
    $force = b('force'); $dry = b('dry');
    $tpl = null;
    if ($to === 'g' || $to === 'h') {
        [$sc, $sid] = kt_scope();
        if ($sc !== $to || ($to === 'h' && $sid !== $hid)) fail('Sayfayı yenileyip yeniden deneyin.', 409);
        $tpl = nm_tenant();
        $targets = nm_cfg_scope_units($tpl);
    } elseif ($to === 't') {
        $ids = array_map('intval', (array)($IN['units'] ?? []));
        $targets = array_values(array_filter($all, fn($t) => in_array((int)$t['id'], $ids, true)));
        if (!$targets) fail('En az bir birim seçin.');
    } else fail('Nereye uygulanacağını seçin.');
    $targets = array_values(array_filter($targets, fn($t) => (string)$t['tkey'] !== (string)$src['tkey']));

    // Kaynağın değerleri: e-posta açık mı bilgisi sunucu ayarına bağlı olduğu için kopyalanmaz
    $val = nm_cfg_read($sp);
    $keys = [];
    foreach ($grps as $g) foreach ($g === 'moduller' ? [] : nm_cfg_keys($g) as $k) if ($k !== 'mail_on') $keys[$k] = $g;
    $old = $tpl ? nm_cfg_read(db()) : [];
    $own = $tpl ? nm_cfg_own_layers($to) : [];
    $undo = ['at' => now(), 'by' => (string)$sa['name'], 'src' => (string)$src['name'], 'set' => [], 'layers' => null, 'mods' => null];
    $res = []; $plan = [];
    foreach ($targets as $t) {
        $pdo = nm_tenant_peek($t);
        $real = (int)$t['id'] > 0;
        $row = ['id' => (int)$t['id'], 'name' => (string)$t['name'], 'hospital' => (string)$t['hospital_name'], 'write' => [], 'keep' => [], 'new' => !$pdo];
        if ($pdo && $keys) {
            $cur = nm_cfg_read($pdo); $put = [];
            $k1 = $real ? 't:' . (int)$t['id'] : 'h:' . (int)$t['hospital_id']; $k2 = $real ? 'h:' . (int)$t['hospital_id'] : '';
            foreach ($keys as $k => $g) {
                $c = nm_cfg_norm($k, $cur[$k] ?? null);
                if ($c === nm_cfg_norm($k, $val[$k] ?? null)) continue;
                if ($to === 't' || $force || ($c === nm_cfg_norm($k, $old[$k] ?? null) && !isset($own[$k1][$k]) && !isset($own[$k2][$k]))) { $put[$k] = $val[$k] ?? null; $row['write'][$g] = 1; }
                else $row['keep'][$g] = 1;
            }
            if ($put) { $plan[] = [$t, $pdo, $put]; foreach ($put as $k => $_) $undo['set'][$t['tkey']][$k] = $cur[$k] ?? null; }
        }
        $res[] = $row;
    }
    // Modüller: merkezdeki kayıtlar; önizlemede işlem geri alınır
    $mk = merkez();
    if (in_array('moduller', $grps, true)) {
        $undo['mods'] = m_all('SELECT * FROM module_cfg');
        $before = []; foreach ($targets as $t) if ((int)$t['id'] > 0) $before[(int)$t['id']] = nm_mods_for($t);
        $want = nm_mods_for($src);
        $mk->beginTransaction();
        $put = fn(string $s, int $i, string $m, bool $on) => m_q('INSERT INTO module_cfg (scope, sid, module, on_) VALUES (?, ?, ?, ?) ON CONFLICT(scope, sid, module) DO UPDATE SET on_ = excluded.on_', [$s, $i, $m, $on ? 1 : 0]);
        foreach ($want as $m => $on) {
            if ($tpl) {
                $put($to, $to === 'g' ? 0 : $hid, $m, $on);
                if ($force) foreach ($targets as $t) {
                    if ((int)$t['id'] > 0) m_q("DELETE FROM module_cfg WHERE scope = 't' AND sid = ? AND module = ?", [(int)$t['id'], $m]);
                    if ($to === 'g' && (int)$t['hospital_id'] !== (int)$src['hospital_id']) m_q("DELETE FROM module_cfg WHERE scope = 'h' AND sid = ? AND module = ?", [(int)$t['hospital_id'], $m]);
                }
            } else foreach ($targets as $t) if ($before[(int)$t['id']][$m] !== $on) $put('t', (int)$t['id'], $m, $on);
        }
        foreach ($res as &$row) {
            if ($row['id'] <= 0) continue;
            $t = array_values(array_filter($targets, fn($x) => (int)$x['id'] === $row['id']))[0];
            $af = nm_mods_for($t);
            if ($af !== $before[$row['id']]) $row['write']['moduller'] = 1;
            if ($af !== $want) $row['keep']['moduller'] = 1;
        }
        unset($row);
        if ($dry) $mk->rollBack(); else $mk->commit();
    }
    $names = fn(array $a) => array_map(fn($g) => $g === 'moduller' ? 'Modüller' : nm_cfg_groups()[$g][0], array_keys($a));
    $o = [];
    foreach ($res as $r) if ($r['id'] > 0) $o[] = ['name' => $r['name'], 'hospital' => $r['hospital'], 'write' => $names($r['write']), 'keep' => $names($r['keep']), 'new' => $r['new']];
    if ($dry) out(['dry' => true, 'units' => $o]);

    if ($tpl && $keys) {
        $undo['layers'] = m_all('SELECT * FROM cfg_layer WHERE scope = ? AND sid = ?', [$to, $to === 'g' ? 0 : $hid]);
        $new = [];
        foreach ($keys as $k => $_) { $new[$k] = $val[$k] ?? null; $undo['set'][$tpl['tkey']][$k] = $old[$k] ?? null; }
        nm_cfg_write(db(), $new);
        foreach (array_unique(array_values($keys)) as $g) {
            $r = m_one('SELECT data, locked FROM cfg_layer WHERE scope = ? AND sid = ? AND grp = ?', [$to, $to === 'g' ? 0 : $hid, $g]);
            $vals = array_intersect_key($new, array_filter($keys, fn($x) => $x === $g));
            nm_cfg_layer_put($to, $to === 'g' ? 0 : $hid, $g, $vals + ($r ? (json_decode((string)$r['data'], true) ?: []) : []), $r ? (int)$r['locked'] : 0, (string)$sa['name']);
        }
    }
    $fail = [];
    foreach ($plan as [$t, $pdo, $put]) {
        try { $pdo->beginTransaction(); nm_cfg_write($pdo, $put); $pdo->commit(); }
        catch (Throwable $e) { if ($pdo->inTransaction()) $pdo->rollBack(); $fail[] = (string)$t['name']; error_log('[dupcii] ayar kopyalanamadı ' . $t['tkey'] . ': ' . $e->getMessage()); }
    }
    m_q("INSERT INTO m_settings (k, v) VALUES ('cfg_undo', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", [json_encode($undo, JSON_UNESCAPED_UNICODE)]);
    $n = count(array_filter($o, fn($r) => $r['write'] || $r['new']));
    sa_audit($sa, 'cfg.apply', (string)$src['name'] . ' → ' . ($to === 'g' ? 'Tüm birimler' : ($to === 'h' ? (string)$tpl['hospital_name'] : implode(', ', array_column($o, 'name')))),
        implode(', ', $names(array_flip($grps))) . " · $n birim" . ($force ? ' · özel ayarlar dahil' : '') . ($fail ? ' · yazılamayan: ' . implode(', ', $fail) : ''));
    out(['units' => $o, 'n' => $n, 'fail' => $fail]);
}

/** Son kopyalamayı geri al (bir kez) */
function a_sa_cfg_copy_undo(): void
{
    $sa = need_sa();
    unset($GLOBALS['NM_CFG_WATCH']);
    $u = json_decode(m_setting('cfg_undo'), true);
    if (!is_array($u) || empty($u['at'])) fail('Geri alınacak işlem yok.');
    $by = [];
    foreach (nm_tenants() as $t) $by[$t['tkey']] = $t;
    foreach ((array)$u['set'] as $k => $vals) {
        $t = $by[$k] ?? nm_cfg_tpl_tenant((string)$k);
        if ($t && ($pdo = nm_tenant_peek($t))) nm_cfg_write($pdo, $vals);
    }
    if (is_array($u['layers'] ?? null)) {
        $tk = array_values(array_filter(array_keys((array)$u['set']), fn($k) => strncmp((string)$k, 'zzs', 3) === 0));
        $t = $tk ? nm_cfg_tpl_tenant((string)(in_array('zzsg', $tk, true) ? 'zzsg' : $tk[0])) : null;
        if ($t) {
            $sc = $t['tpl']; $sid = $sc === 'g' ? 0 : (int)$t['hospital_id'];
            m_q('DELETE FROM cfg_layer WHERE scope = ? AND sid = ?', [$sc, $sid]);
            foreach ($u['layers'] as $r) nm_cfg_layer_put($sc, $sid, (string)$r['grp'], json_decode((string)$r['data'], true) ?: [], (int)$r['locked'], (string)$r['by_name']);
        }
    }
    if (is_array($u['mods'] ?? null)) {
        $mk = merkez(); $mk->beginTransaction();
        m_q('DELETE FROM module_cfg');
        foreach ($u['mods'] as $r) m_q('INSERT INTO module_cfg (scope, sid, module, on_) VALUES (?, ?, ?, ?)', [$r['scope'], (int)$r['sid'], $r['module'], (int)$r['on_']]);
        $mk->commit();
    }
    m_q("DELETE FROM m_settings WHERE k = 'cfg_undo'");
    sa_audit($sa, 'cfg.apply', 'Geri alındı', (string)$u['src'] . ' ayarlarının kopyalanması (' . $u['at'] . ')');
    out(['ok' => true]);
}

/** Tüm birimlerin kişileri: ad, e-posta, yetki, durum (içerik yok) */
function a_sa_people(): void
{
    need_sa();
    $o = [];
    foreach (nm_tenants() as $t) {
        if (!($pdo = nm_tenant_peek($t))) continue;
        try {
            foreach ($pdo->query("SELECT u.id, u.name, u.email, u.role, u.status, u.last_seen_at, t.name AS title FROM users u LEFT JOIN titles t ON t.id = u.title_id WHERE u.status <> 'left' ORDER BY u.name")->fetchAll(PDO::FETCH_ASSOC) as $r)
                $o[] = ['id' => (int)$r['id'], 'tid' => (int)$t['id'], 'unit' => $t['name'], 'hospital' => $t['hospital_name'], 'hid' => (int)$t['hospital_id'], 'name' => $r['name'], 'email' => $r['email'], 'role' => $r['role'], 'status' => $r['status'], 'title' => $r['title'], 'seen' => $r['last_seen_at']];
        } catch (Throwable $e) { error_log('[dupcii] kişiler okunamadı ' . $t['tkey'] . ': ' . $e->getMessage()); }
    }
    out(['people' => $o]);
}

function a_sa_cfg_apply(): void
{
    $sa = need_sa();
    [$sc, $sid, $label, $t] = kt_scope();
    global $IN;
    $all = nm_cfg_groups();
    $apply = array_values(array_filter((array)($IN['apply'] ?? []), fn($g) => is_string($g) && isset($all[$g])));
    $clear = array_values(array_filter((array)($IN['clear'] ?? []), fn($g) => is_string($g) && isset($all[$g])));
    $lock = (array)($IN['lock'] ?? []);
    if (!$apply && !$clear) fail('Uygulanacak ya da kaldırılacak bir grup seçin.');
    $GLOBALS['NM_CFG_WRITING'] = true;
    $units = 0; $skipped = 0;
    foreach ($apply as $g) {
        // Bu kapsamın (şablonun ya da birimin) şu anki değerleri; ayarlanmamış anahtar null (kod varsayılanı)
        $data = [];
        foreach (nm_cfg_keys($g) as $k) { $v = one('SELECT v FROM settings WHERE k = ?', [$k]); $data[$k] = $v ? (string)$v['v'] : null; }
        if (($files = nm_cfg_files_collect($g))) $data['@files'] = $files;
        $locked = !empty($lock[$g]) ? 1 : 0;
        m_q('INSERT INTO cfg_layer (scope, sid, grp, data, locked, updated_at, by_name) VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(scope, sid, grp) DO UPDATE SET data = excluded.data, locked = excluded.locked, updated_at = excluded.updated_at, by_name = excluded.by_name',
            [$sc, $sid, $g, json_encode($data, JSON_UNESCAPED_UNICODE), $locked, now(), $sa['name']]);
        foreach (nm_cfg_targets($sc, $sid, $g) as $x) {
            if ((string)$x['tkey'] === (string)$t['tkey']) continue; // değerler zaten burada
            $pdo = nm_tenant_peek($x);
            if (!$pdo) { $skipped++; continue; } // henüz açılmamış birim: ilk açılışta alır
            try {
                nm_cfg_write($pdo, $data);
                nm_cfg_files_write($x, $data);
                $pdo->prepare("INSERT INTO settings (k, v) VALUES ('cfg_seeded', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v")->execute([now()]);
                if ((int)$x['id'] > 0) $units++;
            } catch (Throwable $e) { error_log('[dupcii] katman yazılamadı ' . $x['tkey'] . ': ' . $e->getMessage()); }
        }
    }
    foreach ($clear as $g) {
        // Bu katmanın yazdığı birimler bir üst katmana (hastane → tüm birimler) döner; üst katman yoksa mevcut değerlerini korur
        $targets = nm_cfg_targets($sc, $sid, $g);
        m_q('DELETE FROM cfg_layer WHERE scope = ? AND sid = ? AND grp = ?', [$sc, $sid, $g]);
        $wider = null;
        if ($sc === 't' && (int)($t['hospital_id'] ?? 0) > 0) $wider = m_one("SELECT data FROM cfg_layer WHERE scope = 'h' AND sid = ? AND grp = ?", [(int)$t['hospital_id'], $g]);
        if (!$wider && $sc !== 'g') $wider = m_one("SELECT data FROM cfg_layer WHERE scope = 'g' AND sid = 0 AND grp = ?", [$g]);
        if (!$wider) continue;
        $data = json_decode((string)$wider['data'], true) ?: [];
        foreach ($targets as $x) {
            if ($sc === 'h' && (int)$x['id'] <= 0) continue; // hastane şablonunun kendi değerleri kalır
            $pdo = (string)$x['tkey'] === (string)$t['tkey'] ? db() : nm_tenant_peek($x);
            if (!$pdo) continue;
            try { nm_cfg_write($pdo, $data); nm_cfg_files_write($x, $data); if ((int)$x['id'] > 0) $units++; } catch (Throwable $e) { error_log('[dupcii] katman geri alınamadı ' . $x['tkey'] . ': ' . $e->getMessage()); }
        }
    }
    if ($clear) setting('', '', true);
    $names = array_map(fn($g) => $all[$g][0] . (!empty($lock[$g]) ? ' (kilitli)' : ''), $apply);
    sa_audit($sa, 'cfg.apply', $label, ($names ? 'uygulandı: ' . implode(', ', $names) : '') . ($clear ? ' · kaldırıldı: ' . implode(', ', array_map(fn($g) => $all[$g][0], $clear)) : '') . " · $units birime yazıldı");
    out(['ok' => true, 'units' => $units, 'pending' => $skipped]);
}

/** Birim seçici: hastaneler → birimler; şablonlar */
function a_sa_cfg_units(): void
{
    need_sa();
    $o = [];
    foreach (m_all('SELECT * FROM hospitals ORDER BY name') as $h) {
        $us = [];
        foreach (m_all('SELECT tkey, name, status FROM tenants WHERE hospital_id = ? ORDER BY name', [(int)$h['id']]) as $u) $us[] = ['key' => $u['tkey'], 'name' => $u['name'], 'off' => $u['status'] !== 'active'];
        $o[] = ['id' => (int)$h['id'], 'name' => $h['name'], 'tpl' => nm_cfg_tpl_key('h', (int)$h['id']), 'units' => $us];
    }
    out(['all' => nm_cfg_tpl_key('g'), 'hospitals' => $o, 'cur' => (string)($_SESSION['sa_in'] ?? '')]);
}

/** Şablon birimde yönetici olmayan işler kapalı: şablon yalnız ayar içindir */
$GLOBALS['NM_BOOT'][] = function (array $me): array {
    if (empty($me['sa_virtual'])) return [];
    $t = nm_tenant();
    $sc = ($t['tpl'] ?? '') === 'g' ? 'g' : (($t['tpl'] ?? '') === 'h' ? 'h' : 't');
    return ['sa_cfg' => ['scope' => $sc, 'label' => $sc === 'g' ? 'Tüm birimler' : ($sc === 'h' ? (string)$t['hospital_name'] : (string)$t['name']),
        'hospital' => (string)($t['hospital_name'] ?? ''), 'tpl' => $sc !== 't']];
};
/** Birim yöneticisi: kilitli ayar grupları (ekranda “Sistem yöneticisi belirledi”) */
$GLOBALS['NM_BOOT'][] = function (array $me): array {
    if (!nm_multi() || $me['role'] !== 'admin' || !empty($me['sa_virtual'])) return [];
    $g = nm_cfg_groups();
    $o = [];
    foreach (nm_cfg_effective(nm_tenant()) as $k => $x) if ($x['locked'] && isset($g[$k])) $o[] = ['key' => $k, 'name' => $g[$k][0], 'by' => $x['by'], 'keys' => array_values(array_unique(array_merge(nm_cfg_keys((string)$k), array_keys($x['data']))))];
    return $o ? ['cfg_locks' => $o] : [];
};

return [
    'sa.cfg.state' => 'a_sa_cfg_state',
    'sa.cfg.apply' => 'a_sa_cfg_apply',
    'sa.cfg.units' => 'a_sa_cfg_units',
    'sa.cfg.lock' => 'a_sa_cfg_lock',
    'sa.cfg.reset' => 'a_sa_cfg_reset',
    'sa.cfg.force' => 'a_sa_cfg_force',
    'sa.cfg.copy' => 'a_sa_cfg_copy',
    'sa.cfg.copy.undo' => 'a_sa_cfg_copy_undo',
    'sa.people' => 'a_sa_people',
];
