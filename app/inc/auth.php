<?php
declare(strict_types=1);

const REMEMBER_COOKIE = 'packliste_rm';
const REMEMBER_DAYS = 365;
const VAULT_MINUTES = 15;

function current_user(): ?array
{
    static $user = false;
    if ($user !== false) {
        return $user;
    }
    start_session();
    $user = null;
    if (empty($_SESSION['uid'])) {
        remember_login();
    }
    if (!empty($_SESSION['uid'])) {
        $row = q('SELECT id, username, display_name, is_admin, pin_hash, last_family_id FROM {users} WHERE id = ?', [$_SESSION['uid']])->fetch();
        if ($row) {
            // A session is bound to the PIN it was opened with: after a PIN change all other devices are signed out.
            $mark = pin_mark($row['pin_hash']);
            if (!hash_equals($_SESSION['pin_mark'] ??= $mark, $mark)) {
                unset($_SESSION['uid'], $_SESSION['pin_mark'], $_SESSION['vault_until'], $_SESSION['fid']);
                return null;
            }
            $row['has_pin'] = $row['pin_hash'] !== null;
            unset($row['pin_hash']);
            $user = $row;
        } else {
            unset($_SESSION['uid'], $_SESSION['pin_mark']);
        }
    }
    return $user;
}

function pin_mark(?string $pinHash): string
{
    return substr(hash('sha256', (string) $pinHash), 0, 32);
}

/** Stores a new PIN, signs out all other devices of the user and unlocks the account. $own = this session stays signed in (needs a writable session). */
function set_pin(int $uid, string $pin, bool $own): void
{
    $hash = password_hash($pin, PASSWORD_DEFAULT);
    q('UPDATE {users} SET pin_hash = ?, login_fails = 0, locked_until = NULL WHERE id = ?', [$hash, $uid]);
    if ($own) {
        remember_revoke_others($uid);
        session_regenerate_id(true);
        $_SESSION['pin_mark'] = pin_mark($hash);
        unset($_SESSION['must_set_pin']);
    } else {
        q('DELETE FROM {auth_tokens} WHERE user_id = ?', [$uid]);
    }
}

/** Runs $fn while no other request does so for the same $name. Attempts at a secret are counted one by one this way. */
function one_at_a_time(string $name, callable $fn): mixed
{
    $lock = substr(sha1(__DIR__ . (config()['db_prefix'] ?? '') . $name), 0, 40);
    if (!q('SELECT GET_LOCK(?, 10)', [$lock])->fetchColumn()) {
        throw new RuntimeException('Gerade laufen zu viele Anfragen. Bitte versuche es gleich noch einmal.');
    }
    try {
        return $fn();
    } finally {
        q('SELECT RELEASE_LOCK(?)', [$lock])->fetchColumn();
    }
}

/** Counts a failed attempt; returns the seconds the account is locked now (5 → 5 min, 10 → 1 h, 15+ → 24 h), or 0. */
function count_login_fail(int $uid, int $before): int
{
    $n = $before + 1;
    $lock = $n >= 15 ? 86400 : ($n >= 10 ? 3600 : ($n % 5 === 0 ? 300 : 0));
    q('UPDATE {users} SET login_fails = ?, locked_until = ? WHERE id = ?', [$n, $lock ? date('Y-m-d H:i:s', time() + $lock) : null, $uid]);
    return $lock;
}

/** Checks the current PIN of a signed-in user (same limit as signing in). Returns null or an error message. */
function confirm_pin(int $uid, string $pin): ?string
{
    return one_at_a_time('login:' . $uid, function () use ($uid, $pin) {
        $row = q('SELECT pin_hash, login_fails, locked_until FROM {users} WHERE id = ?', [$uid])->fetch();
        if ($wait = user_lock_seconds($row ?: null)) {
            return 'Zu viele Fehlversuche. Das Konto ist noch ' . lock_text($wait) . ' gesperrt.';
        }
        if (!$row || $row['pin_hash'] === null || !is_valid_pin($pin) || !password_verify($pin, $row['pin_hash'])) {
            $lock = $row ? count_login_fail($uid, (int) $row['login_fails']) : 0;
            return $lock ? 'Zu viele Fehlversuche. Das Konto ist jetzt ' . lock_text($lock) . ' gesperrt.' : 'Die aktuelle PIN stimmt nicht.';
        }
        return null;
    });
}

function require_installed(): void
{
    if (!is_installed()) {
        redirect('setup.php');
    }
}

function require_login(): array
{
    require_installed();
    $u = current_user();
    if (!$u) {
        redirect('login.php');
    }
    return $u;
}

function is_valid_pin(string $pin): bool
{
    return (bool) preg_match('/^\d{6}$/D', $pin);
}

/** Returns an error message for a weak or malformed PIN, or null. */
function pin_problem(string $pin): ?string
{
    if (!is_valid_pin($pin)) {
        return 'Die PIN muss aus genau 6 Ziffern bestehen.';
    }
    if (preg_match('/^(\d)\1{5}$/', $pin) || in_array($pin, ['123456', '654321', '012345', '543210', '123123', '121212'], true)) {
        return 'Diese PIN ist zu leicht zu erraten. Bitte wähle eine andere.';
    }
    return null;
}

/** Seconds the account is still locked, 0 if not. */
function user_lock_seconds(?array $row): int
{
    if (!$row || empty($row['locked_until'])) {
        return 0;
    }
    return max(0, strtotime($row['locked_until']) - time());
}

/**
 * Login with username and PIN. Users without a PIN yet may log in with their old password once
 * (then they are asked to set a PIN). Failed attempts lock the account: 5 → 5 min, 10 → 1 h, 15+ → 24 h.
 * Returns ['ok' => bool, 'error' => ?string].
 */
function attempt_login(string $username, string $secret, bool $remember): array
{
    start_session();
    try {
        return one_at_a_time('login:' . (q('SELECT id FROM {users} WHERE username = ?', [$username])->fetchColumn() ?: 'unknown:' . session_id()),
            fn() => attempt_login_now($username, $secret, $remember));
    } catch (PDOException $e) {
        throw $e;
    } catch (RuntimeException $e) {
        return ['ok' => false, 'error' => $e->getMessage()];
    }
}

function attempt_login_now(string $username, string $secret, bool $remember): array
{
    $row = q('SELECT id, password_hash, pin_hash, login_fails, locked_until FROM {users} WHERE username = ?', [$username])->fetch();
    $wait = user_lock_seconds($row ?: null);
    if ($wait > 0) {
        return ['ok' => false, 'error' => 'Zu viele Fehlversuche. Das Konto ist noch ' . lock_text($wait) . ' gesperrt.'];
    }
    // Per-session brake, also for unknown usernames.
    $fails = $_SESSION['login_fails'] ?? 0;
    if ($fails >= 5 && (time() - ($_SESSION['login_last_fail'] ?? 0)) < 60) {
        return ['ok' => false, 'error' => 'Zu viele Fehlversuche. Bitte warte eine Minute.'];
    }

    $ok = false;
    $needsPin = false;
    if ($row) {
        if ($row['pin_hash'] !== null) {
            $ok = password_verify($secret, $row['pin_hash']) && is_valid_pin($secret);
        } else {
            $ok = password_verify($secret, $row['password_hash']);
            $needsPin = $ok;
        }
    } else {
        password_hash('000000', PASSWORD_DEFAULT); // takes as long as checking a PIN: does not reveal whether the name exists
    }

    if (!$ok) {
        $_SESSION['login_fails'] = $fails + 1;
        $_SESSION['login_last_fail'] = time();
        if ($row) {
            if ($lock = count_login_fail((int) $row['id'], (int) $row['login_fails'])) {
                return ['ok' => false, 'error' => 'Zu viele Fehlversuche. Das Konto ist jetzt ' . lock_text($lock) . ' gesperrt.'];
            }
        }
        return ['ok' => false, 'error' => 'Benutzername oder PIN stimmen nicht.'];
    }

    session_regenerate_id(true);
    $_SESSION['uid'] = (int) $row['id'];
    $_SESSION['pin_mark'] = pin_mark($row['pin_hash']);
    $_SESSION['login_fails'] = 0;
    unset($_SESSION['vault_until'], $_SESSION['fid'], $_SESSION['must_set_pin']);
    q('UPDATE {users} SET login_fails = 0, locked_until = NULL WHERE id = ?', [$row['id']]);
    if ($needsPin) {
        $_SESSION['must_set_pin'] = true;
    }
    if ($remember) {
        remember_issue((int) $row['id']);
    }
    return ['ok' => true, 'error' => null];
}

function lock_text(int $sec): string
{
    if ($sec >= 3600) {
        $h = (int) ceil($sec / 3600);
        return $h === 1 ? 'eine Stunde' : $h . ' Stunden';
    }
    $m = (int) ceil($sec / 60);
    return $m === 1 ? 'eine Minute' : $m . ' Minuten';
}

function set_remember_cookie(string $value, int $expires): void
{
    setcookie(REMEMBER_COOKIE, $value, [
        'expires' => $expires,
        'path' => '/',
        'secure' => is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

/** Create a long-lived login token (selector:validator; only a hash of the validator is stored). */
function remember_issue(int $uid): void
{
    $selector = bin2hex(random_bytes(12));
    $validator = bin2hex(random_bytes(32));
    $expires = time() + REMEMBER_DAYS * 86400;
    q('INSERT INTO {auth_tokens} (selector, validator_hash, user_id, expires_at) VALUES (?,?,?,?)',
        [$selector, hash('sha256', $validator), $uid, date('Y-m-d H:i:s', $expires)]);
    q('DELETE FROM {auth_tokens} WHERE expires_at < NOW()');
    set_remember_cookie($selector . ':' . $validator, $expires);
}

/** Log in from the remember-me cookie. */
function remember_login(): void
{
    $c = $_COOKIE[REMEMBER_COOKIE] ?? '';
    if (!is_string($c) || !preg_match('/^([a-f0-9]{24}):([a-f0-9]{64})$/', $c, $m)) {
        return;
    }
    try {
        $row = q('SELECT * FROM {auth_tokens} WHERE selector = ?', [$m[1]])->fetch();
    } catch (Throwable) {
        return; // e.g. before the migration ran
    }
    if (!$row || strtotime($row['expires_at']) < time() || !hash_equals($row['validator_hash'], hash('sha256', $m[2]))) {
        if ($row) {
            q('DELETE FROM {auth_tokens} WHERE selector = ?', [$m[1]]);
        }
        set_remember_cookie('', time() - 3600);
        return;
    }
    session_regenerate_id(true);
    unset($_SESSION['pin_mark'], $_SESSION['vault_until'], $_SESSION['fid']);
    $_SESSION['uid'] = (int) $row['user_id'];
    // Not rotated on every use (parallel requests of the home-screen app would log each other out);
    // a fresh token is issued once the current one gets close to its end.
    if (strtotime($row['expires_at']) - time() < 30 * 86400) {
        remember_issue((int) $row['user_id']);
    }
}

/** Remove the token of this device (logout). */
function remember_forget(): void
{
    $c = $_COOKIE[REMEMBER_COOKIE] ?? '';
    if (is_string($c) && preg_match('/^([a-f0-9]{24}):/', $c, $m)) {
        try {
            q('DELETE FROM {auth_tokens} WHERE selector = ?', [$m[1]]);
        } catch (Throwable) {
        }
    }
    set_remember_cookie('', time() - 3600);
}

/** Sign out every other device of a user (after a PIN change). */
function remember_revoke_others(int $uid): void
{
    $c = $_COOKIE[REMEMBER_COOKIE] ?? '';
    $keep = is_string($c) && preg_match('/^([a-f0-9]{24}):/', $c, $m) ? $m[1] : '';
    q('DELETE FROM {auth_tokens} WHERE user_id = ? AND selector <> ?', [$uid, $keep]);
}

// ---------- Vault: the emergency folder is protected by an extra password ----------

// Each family has its own password; settings are stored as "vault_hash:<family id>" etc.
function vkey(string $k): string
{
    return $k . ':' . (int) current_family_id();
}

function vault_is_set(): bool
{
    return current_family_id() !== null && setting(vkey('vault_hash')) !== null;
}

function vault_unlocked(): bool
{
    start_session();
    $until = $_SESSION['vault_until'] ?? [];
    if (!vault_is_set() || !is_array($until)) {
        return false;
    }
    $open = $until[current_family_id()] ?? null; // [time, mark of the password it was opened with]
    return is_array($open) && $open[0] > time() && hash_equals($open[1], pin_mark(setting(vkey('vault_hash'))));
}

function vault_until(): ?int
{
    return vault_unlocked() ? (int) $_SESSION['vault_until'][current_family_id()][0] : null;
}

function vault_open_session(): void
{
    $until = is_array($_SESSION['vault_until'] ?? null) ? $_SESSION['vault_until'] : [];
    $until[current_family_id()] = [time() + VAULT_MINUTES * 60, pin_mark(setting(vkey('vault_hash')))];
    $_SESSION['vault_until'] = $until;
}

function vault_close_session(): void
{
    if (is_array($_SESSION['vault_until'] ?? null)) {
        unset($_SESSION['vault_until'][current_family_id()]);
    }
}

function vault_lock_seconds(): int
{
    return max(0, (int) (setting(vkey('vault_locked_until')) ?? 0) - time());
}

/** Returns null on success or an error message. Needs a writable session. */
function vault_unlock(string $password): ?string
{
    return one_at_a_time('vault:' . (int) current_family_id(), fn() => vault_unlock_now($password));
}

function vault_unlock_now(string $password): ?string
{
    $wait = vault_lock_seconds();
    if ($wait > 0) {
        return 'Zu viele Fehlversuche. Die Notfallmappe ist noch ' . lock_text($wait) . ' gesperrt.';
    }
    $hash = setting(vkey('vault_hash'));
    if ($hash === null) {
        return 'Es ist noch kein Passwort für die Notfallmappe festgelegt.';
    }
    if (!password_verify($password, $hash)) {
        $n = (int) (setting(vkey('vault_fails')) ?? 0) + 1;
        set_setting(vkey('vault_fails'), (string) $n);
        if ($n % 5 === 0) {
            $lock = $n >= 15 ? 86400 : ($n >= 10 ? 3600 : 300);
            set_setting(vkey('vault_locked_until'), (string) (time() + $lock));
            return 'Zu viele Fehlversuche. Die Notfallmappe ist jetzt ' . lock_text($lock) . ' gesperrt.';
        }
        return 'Das Passwort der Notfallmappe stimmt nicht.';
    }
    set_setting(vkey('vault_fails'), '0');
    vault_open_session();
    return null;
}

// ---------- Families ----------

/** All families of a user with role. */
function user_families(int $uid): array
{
    return array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'role' => $r['role']],
        q('SELECT f.id, f.name, m.role FROM {family_members} m JOIN {families} f ON f.id = m.family_id WHERE m.user_id = ? ORDER BY f.name', [$uid])->fetchAll());
}

/** The family the current user is working in (null = member of none). */
function current_family_id(): ?int
{
    static $cache = [];
    $u = current_user();
    if (!$u) {
        return null;
    }
    $uid = (int) $u['id'];
    $want = (int) ($_SESSION['fid'] ?? 0);
    if (array_key_exists($uid . ':' . $want, $cache)) {
        return $cache[$uid . ':' . $want];
    }
    $fams = array_column(user_families($uid), 'id');
    $fid = null;
    foreach ([$want, (int) ($u['last_family_id'] ?? 0)] as $cand) {
        if ($cand && in_array($cand, $fams, true)) { $fid = $cand; break; }
    }
    $fid ??= $fams[0] ?? null;
    if ($fid !== null && session_status() === PHP_SESSION_ACTIVE) {
        $_SESSION['fid'] = $fid;
    }
    return $cache[$uid . ':' . $want] = $fid;
}

function family_role(): ?string
{
    $fid = current_family_id();
    if ($fid === null) {
        return null;
    }
    $r = q('SELECT role FROM {family_members} WHERE family_id = ? AND user_id = ?', [$fid, current_user()['id']])->fetchColumn();
    return $r === false ? null : $r;
}

function switch_family(int $fid): bool
{
    $u = current_user();
    if (!$u || !q('SELECT 1 FROM {family_members} WHERE family_id = ? AND user_id = ?', [$fid, $u['id']])->fetchColumn()) {
        return false;
    }
    $_SESSION['fid'] = $fid;
    q('UPDATE {users} SET last_family_id = ? WHERE id = ?', [$fid, $u['id']]);
    return true;
}

// ---------- Invitations ----------

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I

function invite_code(): string
{
    $c = '';
    for ($i = 0; $i < 12; $i++) {
        $c .= INVITE_ALPHABET[random_int(0, strlen(INVITE_ALPHABET) - 1)];
    }
    return $c;
}

function normalize_code(string $code): string
{
    return substr(preg_replace('/[^A-Z0-9]/', '', strtoupper($code)), 0, 12);
}

/** A still valid invitation or null. family_id NULL = invitation to found a new family. */
function find_invite(string $code): ?array
{
    $code = normalize_code($code);
    if (strlen($code) !== 12) {
        return null;
    }
    $row = q('SELECT i.*, f.name AS family_name FROM {invites} i LEFT JOIN {families} f ON f.id = i.family_id
              WHERE i.code = ? AND i.expires_at > NOW() AND i.uses < i.max_uses', [$code])->fetch();
    if (!$row || ($row['family_id'] !== null && $row['family_name'] === null)) {
        return null;
    }
    return $row;
}

/** Redeem an invitation for a user. Returns the family id. */
function redeem_invite(array $inv, int $uid, ?string $newFamilyName): int
{
    db()->beginTransaction();
    try {
        $ok = q('UPDATE {invites} SET uses = uses + 1 WHERE code = ? AND uses < max_uses AND expires_at > NOW()', [$inv['code']])->rowCount();
        if (!$ok) {
            throw new RuntimeException('Diese Einladung ist nicht mehr gültig.');
        }
        if ($inv['family_id'] === null) {
            $name = trim((string) $newFamilyName);
            if ($name === '' || mb_strlen($name) > 100) {
                throw new RuntimeException('Bitte gib einen Namen für die Familie an (max. 100 Zeichen).');
            }
            q('INSERT INTO {families} (name) VALUES (?)', [$name]);
            $fid = (int) db()->lastInsertId();
            q('INSERT INTO {family_members} (family_id, user_id, role) VALUES (?,?,\'admin\')', [$fid, $uid]);
        } else {
            $fid = (int) $inv['family_id'];
            q('INSERT IGNORE INTO {family_members} (family_id, user_id, role) VALUES (?,?,\'member\')', [$fid, $uid]);
        }
        db()->commit();
    } catch (Throwable $e) {
        if (db()->inTransaction()) db()->rollBack();
        throw $e;
    }
    return $fid;
}
